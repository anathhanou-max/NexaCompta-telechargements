/* NexaCompta — démarrage : charge les modules de l'application dans l'ordre.
   Si une mise à jour plus récente a été téléchargée et vérifiée en arrière-plan (cache « nexa-maj-<version> »,
   voir js/majauto.js), ses fichiers sont utilisés à la place de ceux installés : l'application est à jour sans
   réinstallation, sur le navigateur, Windows et Android. En cas de problème, retour aux fichiers installés. */
(function () {
  var VERSION = "3.41.1";
  var ORDRE = ["i18n_en", "i18n_en_plus", "i18n_en_38", "i18n_en_plan", "i18n", "seed", "textes_syscohada", "textes_complements", "textes_integraux", "textes", "regles", "regles_cgi", "regles_syscohada", "regles_sycebnl", "regles_inventaire", "smt", "fiscal_pays", "engine", "secteurs", "analytique", "bailleurs", "store", "natif", "sauvegarde", "essai", "releves", "lecteurs", "ui", "app", "config", "sync", "acces",
    "p_compta", "p_gestion", "p_ref", "p_v2", "p_projets", "liasse_spec", "liasse", "xlsx", "liasse_dgi", "liasse_dgi_spec", "liasse_dgi_calc", "p_liasse", "p_liasse_dgi", "import_hypersoft", "p_outils", "editions", "p_editions", "fiscal", "edi", "autres_impots", "p_decla",
    "modele_dgi", "releve_photo", "p_autres_impots", "p_ran", "p_cloture", "cabinet", "p_analytique", "pdf", "envoi", "maj", "p_rapide", "demo", "qr", "emecef", "commerce", "p_commerce", "p_inventaire", "portail", "portail_docs", "scan", "prestations", "zxing", "codebarre", "p_plus", "metier", "m_sante", "m_ong", "m_ecole", "m_mutuelle", "m_secteurs", "majauto"];
  var cmp = function (a, b) { var x = String(a).split("."), y = String(b).split("."); for (var i = 0; i < 3; i++) { var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0); if (d) return d; } return 0; };
  var C = window.__NEXA_CHARGEUR = { version: VERSION, installee: VERSION, ordre: ORDRE, source: {}, cmp: cmp };
  var maj = null; try { maj = JSON.parse(localStorage.getItem("nexaMaj") || "null"); } catch (e) {}
  var ota = maj && maj.prete && cmp(maj.version, VERSION) > 0 && "caches" in window && Array.isArray(maj.ordre) && maj.ordre.indexOf("app") >= 0;
  var fin = function () { C.pret = true; try { window.dispatchEvent(new Event("nexa:charge")); } catch (e) {} };
  var charger = function (liste, i, url) {
    if (i >= liste.length) return fin();
    var s = document.createElement("script"); s.async = false; s.src = url(liste[i]);
    s.onload = function () { charger(liste, i + 1, url); };
    s.onerror = function () { if (s.src.indexOf("blob:") === 0) { var t = document.createElement("script"); t.async = false; t.src = "js/" + liste[i] + ".js?v=" + VERSION; t.onload = t.onerror = function () { charger(liste, i + 1, url); }; document.body.appendChild(t); } else charger(liste, i + 1, url); };
    document.body.appendChild(s);
  };
  var local = function () { C.version = VERSION; charger(ORDRE, 0, function (m) { C.source[m] = "installee"; return "js/" + m + ".js?v=" + VERSION; }); };
  // garde-fou : une mise à jour qui n'a jamais démarré correctement après 2 essais est abandonnée (retour à la version installée)
  if (ota && !maj.ok) { maj.essais = (maj.essais || 0) + 1; if (maj.essais > 2) { ota = false; try { localStorage.removeItem("nexaMaj"); } catch (e) {} } else try { localStorage.setItem("nexaMaj", JSON.stringify(maj)); } catch (e) {} }
  if (!ota) return local();
  caches.open("nexa-maj-" + maj.version).then(function (c) {
    var blobs = {}; var liste = maj.ordre.slice();
    return Promise.all(liste.concat(["css:app"]).map(function (m) {
      var cle = m === "css:app" ? "css/app.css" : "js/" + m + ".js";
      return c.match(cle).then(function (r) { return r ? r.blob() : null; }).then(function (b) { if (b) blobs[m] = URL.createObjectURL(b); });
    })).then(function () {
      if (!blobs.app || !blobs.store) throw new Error("mise à jour incomplète");
      if (blobs["css:app"]) { var l = document.querySelector('link[href^="css/app.css"]'); if (l) l.href = blobs["css:app"]; }
      C.version = maj.version; C.blobs = blobs;
      charger(liste, 0, function (m) { var b = m === "config" ? null : blobs[m]; C.source[m] = b ? "maj" : "installee"; return b || "js/" + m + ".js?v=" + VERSION; }); // config.js : toujours celui de l'installation
    });
  }).catch(function (e) { try { localStorage.removeItem("nexaMaj"); } catch (x) {} console.warn("Mise à jour ignorée :", e && e.message); local(); });
})();
// application hors connexion (navigateur) ; ici et non dans index.html : la politique de sécurité n'autorise aucun script écrit dans la page
if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (r) { r.update(); }).catch(function () {});

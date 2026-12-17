/* NexaCompta — mise à jour automatique et silencieuse de l'application (navigateur, Windows, Android).
   - Vérifie la dernière version publiée au démarrage, toutes les 30 minutes, au retour du réseau et quand la fenêtre revient au premier plan.
   - Télécharge en arrière-plan les seuls fichiers qui ont changé, vérifie leur empreinte SHA-256 (et la signature du manifeste
     si une clé est configurée), puis les range dans le cache « nexa-maj-<version> ».
   - Applique la mise à jour sans fermer l'application, dès que l'utilisateur ne tape rien (aucune fenêtre ouverte, aucun champ
     modifié) : les écrans, le scanner, les calculs et les styles sont remplacés à chaud et la page courante est redessinée.
     Si le cœur (stockage, synchronisation, démarrage) a changé, l'écran se recharge à l'identique au même endroit, sans repasser
     par la connexion, au moment où l'utilisateur ne travaille pas.
   - Affiche ensuite « Nouveautés » : ce que l'utilisateur peut faire maintenant.
   Les données ne sont jamais touchées : elles restent dans la base de l'appareil et sur le serveur. */
(function () {
  const C = window.__NEXA_CHARGEUR || { version: (window.APP || {}).version, ordre: [], source: {} };
  const CFG = window.NEXA_CONFIG || {};
  const DEPOT = CFG.depotVersions || "anathhanou-max/NexaCompta-telechargements";
  const BASE = CFG.majUrl || ("https://" + DEPOT.split("/")[0] + ".github.io/" + DEPOT.split("/")[1] + "/app/");
  const COEUR = new Set(["store", "sync", "acces", "app", "natif", "sauvegarde", "essai", "config", "i18n", "emecef", "maj", "p_rapide", "majauto"]);
  const cmp = C.cmp || ((a, b) => { const x = String(a).split("."), y = String(b).split("."); for (let i = 0; i < 3; i++) { const d = (+x[i] || 0) - (+y[i] || 0); if (d) return d; } return 0; });
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  const sha = async blob => hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
  const lireMaj = () => { try { return JSON.parse(localStorage.getItem("nexaMaj") || "null"); } catch (e) { return null; } };
  const ecrireMaj = m => { try { localStorage.setItem("nexaMaj", JSON.stringify(m)); } catch (e) {} };
  const M = window.MAJAUTO = { base: BASE, etat: "", enCours: false };

  // Microsoft Store : les mises à jour passent par le Store (règle 10.2.2) ; développement local (file://) : rien à faire
  M.active = () => !(window.nexaNatif && nexaNatif.store) && !/^file:/.test(location.protocol) && "caches" in window && !!(window.crypto && crypto.subtle) && CFG.majAuto !== false;

  // signature ECDSA P-256 du manifeste (clés publiques dans js/config.js : majCle, et majCleSecours si la principale est perdue ou volée) — facultative tant qu'aucune clé n'est configurée
  const verifierSignature = async (man) => {
    const cles = [CFG.majCle, CFG.majCleSecours].filter(Boolean); if (!cles.length) return true; if (!man.signature) return false;
    for (const c of cles) if (await verifierAvec(c, man)) return true; return false;
  };
  const verifierAvec = async (pub, man) => {
    const cle = await crypto.subtle.importKey("spki", Uint8Array.from(atob(pub), c => c.charCodeAt(0)), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const corps = JSON.stringify({ version: man.version, date: man.date, ordre: man.ordre, fichiers: man.fichiers, notes: man.notes });
    return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, cle, Uint8Array.from(atob(man.signature), c => c.charCodeAt(0)), new TextEncoder().encode(corps));
  };
  // contenu actuellement exécuté d'un fichier (mise à jour précédente ou version installée)
  const actuel = async (chemin) => {
    const m = chemin.match(/^js\/(.+)\.js$/); const b = C.blobs && (chemin === "css/app.css" ? C.blobs["css:app"] : m && C.blobs[m[1]]);
    try { const r = await fetch(b || (chemin + "?v=" + C.installee)); return r.ok ? await r.blob() : null; } catch (e) { return null; }
  };

  // 1. vérifier et télécharger
  M.verifier = async () => {
    if (!M.active() || M.enCours || !navigator.onLine) return null; M.enCours = true;
    try {
      const r = await fetch(M.base + "maj.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return null; const man = await r.json();
      const courante = (window.APP && APP.version) || C.version; const deja = lireMaj();
      if (!man.version || cmp(man.version, courante) <= 0) return null;
      if (deja && deja.prete && deja.version === man.version) return M.planifier(deja);
      if (!(await verifierSignature(man))) { console.warn("Mise à jour refusée : signature du manifeste invalide."); return null; }
      const cache = await caches.open("nexa-maj-" + man.version); const changes = [];
      for (const [chemin, empreinte] of Object.entries(man.fichiers || {})) {
        if (!/^(js\/[a-z0-9_]+\.js|css\/app\.css)$/.test(chemin) || chemin === "js/config.js") continue;
        const ici = await actuel(chemin); const memeQueIci = ici && (await sha(ici)) === empreinte;
        let blob = memeQueIci ? ici : null;
        if (!blob) { const f = await fetch(M.base + chemin + "?v=" + man.version, { cache: "no-store" }); if (!f.ok) throw new Error("fichier " + chemin + " introuvable"); blob = await f.blob(); if ((await sha(blob)) !== empreinte) throw new Error("empreinte de " + chemin + " incorrecte"); changes.push(chemin); }
        await cache.put(chemin, new Response(blob, { headers: { "Content-Type": chemin.endsWith(".css") ? "text/css" : "text/javascript" } }));
      }
      for (const k of await caches.keys()) if (/^nexa-maj-/.test(k) && k !== "nexa-maj-" + man.version) await caches.delete(k);
      const pret = { version: man.version, ordre: man.ordre, prete: true, ok: false, changes, notes: man.notes || [], depuis: courante, le: Date.now() };
      ecrireMaj(pret); return M.planifier(pret);
    } catch (e) { console.warn("Mise à jour : ", e.message); return null; } finally { M.enCours = false; }
  };

  // 2. appliquer quand l'utilisateur ne travaille pas
  let derniereAction = Date.now(); ["keydown", "pointerdown", "input"].forEach(t => document.addEventListener(t, () => { derniereAction = Date.now(); }, true));
  M.libre = () => {
    if (Date.now() - derniereAction < 20000) return false;
    if (document.querySelector(".modal, .ov, dialog[open]")) return false;
    const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
    if ([...document.querySelectorAll("#root input, #root textarea")].some(x => x.type !== "checkbox" && x.type !== "radio" && x.value !== x.defaultValue && !x.closest(".no-garde"))) return false;
    if (window.SCAN && SCAN._etat && SCAN._etat.analyse) return false; // pièce scannée en cours de traitement
    if (window.APP && APP._occupe) return false;
    return true;
  };
  M.planifier = (m) => { clearTimeout(M._t); const essai = () => { if (M.libre()) M.appliquer(m); else M._t = setTimeout(essai, 15000); }; M._t = setTimeout(essai, 3000); return m; };
  M.appliquer = async (m) => {
    const ordre = (m.ordre || []).filter(x => m.changes.includes("js/" + x + ".js"));
    const coeur = ordre.some(x => COEUR.has(x)) || ordre.some(x => !(C.ordre || []).includes(x));
    const etat = { hash: location.hash, y: window.scrollY, notes: m.version, depuis: m.depuis };
    if (coeur) { try { sessionStorage.setItem("nexaApresMaj", JSON.stringify(etat)); } catch (e) {} location.reload(); return; }
    try {
      const cache = await caches.open("nexa-maj-" + m.version); C.blobs = C.blobs || {};
      if (m.changes.includes("css/app.css")) { const r = await cache.match("css/app.css"); if (r) { const u = URL.createObjectURL(await r.blob()); const l = document.querySelector('link[rel=stylesheet][href*="app.css"]'); if (l) l.href = u; C.blobs["css:app"] = u; } }
      for (const x of ordre) {
        const r = await cache.match("js/" + x + ".js"); if (!r) continue; const u = URL.createObjectURL(await r.blob()); C.blobs[x] = u;
        await new Promise((ok, ko) => { const s = document.createElement("script"); s.src = u; s.onload = ok; s.onerror = () => ko(new Error("chargement de " + x)); document.body.appendChild(s); });
      }
      // modules non rechargés : les fichiers de la mise à jour seront utilisés au prochain démarrage (cache vérifié)
      if (window.APP) APP.version = m.version; C.version = m.version; m.ok = true; ecrireMaj(m);
      if (window.APP && APP.route && window.STORE && STORE.cur) APP.route();
      M.nouveautes(m.version, m.depuis, m.notes);
    } catch (e) { console.warn("Mise à jour à chaud impossible, rechargement :", e.message); try { sessionStorage.setItem("nexaApresMaj", JSON.stringify(etat)); } catch (x) {} location.reload(); }
  };

  // 3. « Nouveautés » : ce qui a changé entre la version précédente et celle-ci
  const md = t => { const U = window.UI; const esc = U ? U.esc : (x => x); return esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`(.+?)`/g, "<code>$1</code>").split("\n").map(l => /^\s*- /.test(l) ? "<li>" + l.replace(/^\s*- /, "") + "</li>" : l.trim() ? "<p>" + l + "</p>" : "").join("").replace(/(<li>.*?<\/li>)+/g, x => "<ul>" + x + "</ul>"); };
  M.nouveautes = (v, depuis, notes) => {
    const U = window.UI; if (!U) return; const N = (notes || []).filter(n => cmp(n.version, depuis || "0") > 0 && cmp(n.version, v) <= 0);
    const html = `<p>NexaCompta vient de passer de la version ${U.esc(depuis || "")} à la <b>${U.esc(v)}</b>, sans interrompre votre travail. Vos dossiers sont intacts.</p>` +
      (N.length ? N.map(n => `<h4 style="margin:12px 0 4px">Version ${U.esc(n.version)}</h4>${md(n.texte)}`).join("") : "<p>Améliorations et corrections.</p>");
    U.toast("NexaCompta est à jour : version " + v + ".");
    setTimeout(() => { if (!document.querySelector(".modal")) U.alert("Nouveautés de NexaCompta " + v, `<div class="notesmaj" style="max-height:60vh;overflow:auto">${html}</div>`); }, 800);
  };

  // après un rechargement de mise à jour : même page, même position, nouveautés
  M.reprendre = () => {
    let e = null; try { e = JSON.parse(sessionStorage.getItem("nexaApresMaj") || "null"); sessionStorage.removeItem("nexaApresMaj"); } catch (x) {}
    const m = lireMaj(); if (m && m.prete && m.version === C.version && !m.ok) { m.ok = true; ecrireMaj(m); }
    if (!e) return; const fin = () => { if (e.hash && location.hash !== e.hash) location.hash = e.hash; setTimeout(() => window.scrollTo(0, e.y || 0), 300); if (m && m.version === C.version) M.nouveautes(m.version, e.depuis, m.notes); };
    setTimeout(fin, 1200);
  };

  M.demarrer = () => {
    M.reprendre(); if (!M.active()) return;
    setTimeout(M.verifier, 5000); setInterval(M.verifier, 30 * 60000);
    window.addEventListener("online", () => setTimeout(M.verifier, 3000));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") M.verifier(); });
    const m = lireMaj(); if (m && m.prete && cmp(m.version, (window.APP && APP.version) || C.version) > 0) M.planifier(m);
  };
  if (window.__NEXA_CHARGEUR && !window.__NEXA_CHARGEUR.pret) window.addEventListener("nexa:charge", () => setTimeout(M.demarrer, 1500), { once: true }); else setTimeout(M.demarrer, 1500);
})();

/* NexaCompta — sauvegardes automatiques HORS du stockage de l'application.
   Le stockage interne (IndexedDB) disparaît si l'on vide le navigateur ou désinstalle l'application : une copie est donc écrite
   - Android : Documents/NexaCompta/Sauvegardes (conservé après désinstallation)
   - Windows : Documents\NexaCompta\Sauvegardes
   - navigateur Chrome / Edge : dans un dossier choisi une fois par l'utilisateur
   Sinon (Firefox, Safari, iPhone) : rappel régulier pour télécharger une sauvegarde ou activer la sauvegarde en ligne. */
(function () {
  const S = () => window.STORE, E = () => window.ENGINE;
  const GARDER = 15, RAPPEL_JOURS = 7;
  const cap = () => window.NATIF && NATIF.estNatif();
  const elec = () => !!window.nexaNatif;
  const fsa = () => typeof window.showDirectoryPicker === "function";
  const nomFichier = (D, date) => "NexaCompta_" + String(D.nom || "dossier").replace(/[^\wÀ-ſ-]+/g, "_").slice(0, 40) + "_" + D.id.slice(0, 6) + "_" + date + ".json";
  const prefixe = D => "NexaCompta_" + String(D.nom || "dossier").replace(/[^\wÀ-ſ-]+/g, "_").slice(0, 40) + "_" + D.id.slice(0, 6) + "_";
  const plug = n => (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins[n]) || null;

  // clics sur les boutons du bandeau, où qu'il soit affiché
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-act^='sv-']"); if (!b) return; e.stopPropagation(); window.APP.action(() => SV.actionBandeau(b.dataset.act)); }, true);
  const SV = window.SAUV = {
    // où la copie automatique est écrite sur ce poste
    mode: () => cap() ? "android" : elec() ? "windows" : fsa() ? (S().app.dossierSauvegarde ? "dossier" : "a-choisir") : "manuel",
    libelle: () => ({ android: (window.NATIF && NATIF.plateforme() === "ios" ? "Fichiers › Sur mon iPhone › NexaCompta" : "Documents/NexaCompta/Sauvegardes du téléphone"), windows: "Documents\\NexaCompta\\Sauvegardes de l'ordinateur", dossier: "le dossier choisi sur cet ordinateur", "a-choisir": "aucun dossier choisi", manuel: "aucune copie automatique possible dans ce navigateur" })[SV.mode()],
    derniere: () => (S().app.sauvegardesExternes || {})[S().cur && S().cur.id] || null,
    // vrai quand les données ne sont protégées ni en ligne ni par une copie récente hors de l'application
    aRisque: () => { if (!S().cur) return false; if (window.SYNC && SYNC.actif && SYNC.actif()) return false; const d = SV.derniere(); return !d || E().days(d.date, E().today()) > RAPPEL_JOURS; },
    noter: async (lieu, dos = S().cur.id) => { const a = S().app; a.sauvegardesExternes = a.sauvegardesExternes || {}; a.sauvegardesExternes[dos] = { date: E().today(), t: new Date().toISOString(), lieu }; await S().saveApp(); },

    // écrit la copie du jour (une par jour et par dossier), garde les 15 plus récentes
    auto: async (force) => {
      const st = S(); if (!st.cur) return false; const D = st.cur; const d = SV.derniere();
      if (!force && d && d.date === E().today()) return true;
      const txt = st.exporter(D); const nom = nomFichier(D, E().today());
      try {
        if (cap()) {
          const FS = plug("Filesystem"); if (!FS) return false;
          await FS.writeFile({ path: "NexaCompta/Sauvegardes/" + nom, data: txt, directory: "DOCUMENTS", encoding: "utf8", recursive: true });
          try { const r = await FS.readdir({ path: "NexaCompta/Sauvegardes", directory: "DOCUMENTS" }); const L = (r.files || []).map(f => typeof f === "string" ? f : f.name).filter(n => n.startsWith(prefixe(D))).sort(); for (const n of L.slice(0, Math.max(0, L.length - GARDER))) await FS.deleteFile({ path: "NexaCompta/Sauvegardes/" + n, directory: "DOCUMENTS" }); } catch (e) {}
          await SV.noter("android", D.id); return true;
        }
        if (elec()) { await window.nexaNatif.sauvegarder(nom, txt, prefixe(D), GARDER); await SV.noter("windows", D.id); return true; }
        if (fsa() && st.app.dossierSauvegarde) {
          const h = await st.lireCle("dossierSauvegarde"); if (!h) return false;
          const perm = await h.queryPermission({ mode: "readwrite" }); if (perm !== "granted") return false; // une autorisation demande un clic de l'utilisateur
          const f = await h.getFileHandle(nom, { create: true }); const w = await f.createWritable(); await w.write(txt); await w.close();
          try { const L = []; for await (const [n] of h.entries()) if (n.startsWith(prefixe(D))) L.push(n); L.sort(); for (const n of L.slice(0, Math.max(0, L.length - GARDER))) await h.removeEntry(n); } catch (e) {}
          await SV.noter("dossier", D.id); return true;
        }
      } catch (e) { console.warn("Sauvegarde externe impossible :", e); }
      return false;
    },
    // navigateur : choisir (ou ré-autoriser) le dossier de sauvegarde — doit partir d'un clic
    choisirDossier: async () => {
      if (!fsa()) throw new Error("Ce navigateur ne permet pas d'écrire dans un dossier : utilisez Chrome ou Edge, ou téléchargez les sauvegardes.");
      let h = await S().lireCle("dossierSauvegarde");
      if (h) { const p = await h.requestPermission({ mode: "readwrite" }); if (p === "granted") { S().app.dossierSauvegarde = true; await S().saveApp(); return SV.auto(true); } }
      h = await window.showDirectoryPicker({ id: "nexacompta-sauvegardes", mode: "readwrite", startIn: "documents" });
      await S().ecrireCle("dossierSauvegarde", h); S().app.dossierSauvegarde = true; await S().saveApp();
      return SV.auto(true);
    },
    reautoriser: async () => { const h = await S().lireCle("dossierSauvegarde"); return !!h && (await h.queryPermission({ mode: "readwrite" })) !== "granted"; },
    telecharger: async () => { const D = S().cur; await window.UI.download(nomFichier(D, E().today()), S().exporter(D), "application/json"); await SV.noter("téléchargement", D.id); },
    // bandeau d'alerte (tableau de bord, page sauvegardes)
    bandeau: async () => {
      if (!SV.aRisque()) return "";
      const U = window.UI; const re = SV.mode() === "dossier" && await SV.reautoriser().catch(() => false);
      const d = SV.derniere();
      return `<div class="banner warn bsauv"><b>Vos données ne sont que sur cet appareil.</b> ${d ? "Dernière copie hors de l'application : " + U.d(d.date) + "." : "Aucune copie n'a encore été faite."} Si le navigateur est vidé ou l'application désinstallée, tout serait perdu.
        <div class="btl" style="margin-top:8px">${window.SYNC && SYNC.actif && !SYNC.actif() ? U.btn(S().session && S().session.compte ? "Activer la sauvegarde en ligne" : "Créer un compte (sauvegarde en ligne)", "pri sm", "sv-ligne") : ""}
        ${SV.mode() === "a-choisir" || re ? U.btn(re ? "Autoriser la sauvegarde automatique" : "Choisir un dossier de sauvegarde automatique", "sec sm", "sv-dossier") : ""}${U.btn("Télécharger une sauvegarde", "sec sm", "sv-tel")}</div></div>`;
    },
    actionBandeau: async (a) => {
      if (a === "sv-ligne") { if (S().session && S().session.compte) return window.APP.activerSauvegarde(); return window.APP.creerCompteDepuisLocal(); }
      if (a === "sv-dossier") { await SV.choisirDossier(); window.UI.toast("Sauvegarde automatique activée : " + SV.libelle() + "."); }
      if (a === "sv-tel") await SV.telecharger();
      window.APP.route();
    },
    demarrer: () => {
      SV.auto().catch(() => {});
      clearInterval(SV._t); SV._t = setInterval(() => SV.auto().catch(() => {}), 30 * 60 * 1000);
      if (!SV._v) { SV._v = 1; document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") SV.auto().catch(() => {}); }); }
    },
  };
})();

/* NexaCompta — période d'essai difficile à remettre à zéro.
   La date de début est gardée en plusieurs endroits indépendants ; au démarrage, la PLUS ANCIENNE l'emporte :
   base interne, localStorage, cookie, fichier Documents/NexaCompta (Android, conservé après désinstallation),
   fichier hors du dossier de l'application (Windows), chaque sauvegarde exportée, et le compte en ligne.
   Reculer l'horloge ne rallonge pas l'essai : la date la plus récente déjà vue est mémorisée. */
(function () {
  const S = () => window.STORE, E = () => window.ENGINE;
  const K = "nexacompta.essai", FICHIER = "NexaCompta/.nexacompta-essai.json";
  const ok = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= "2024-01-01";
  const minD = L => L.filter(ok).sort()[0] || null, maxD = L => L.filter(ok).sort().pop() || null;
  const plug = n => (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins[n]) || null;
  const cap = () => window.NATIF && NATIF.estNatif();
  const lireLS = () => { try { return JSON.parse(localStorage.getItem(K) || "{}"); } catch (e) { return {}; } };
  const lireCookie = () => { try { const m = document.cookie.match(/(?:^|;\s*)nx_essai=([^;]+)/); return m ? JSON.parse(decodeURIComponent(m[1])) : {}; } catch (e) { return {}; } };

  const ES = window.ESSAI = {
    // date du jour qui ne recule jamais (protection contre le changement d'horloge)
    aujourdhui: () => { const a = S().app || {}; const t = E().today(); return a.derniereVue && a.derniereVue > t ? a.derniereVue : t; },
    joursRestants: (debut, aujourd, duree = 30) => duree - E().days(debut, aujourd),
    debut: () => (S().app || {}).premierLancement,
    // lit toutes les sources, retient la date de début la plus ancienne et la date vue la plus récente, puis réécrit partout
    consolider: async () => {
      const a = S().app; const dbt = [a.premierLancement], vue = [a.derniereVue, E().today()];
      const ls = lireLS(), ck = lireCookie(); dbt.push(ls.d, ck.d); vue.push(ls.v, ck.v);
      try { const c = await S().lireCle("essai"); if (c) { dbt.push(c.d); vue.push(c.v); } } catch (e) {}
      if (cap()) { try { const FS = plug("Filesystem"); const r = await FS.readFile({ path: FICHIER, directory: "DOCUMENTS", encoding: "utf8" }); const o = JSON.parse(r.data); dbt.push(o.d); vue.push(o.v); } catch (e) {} }
      if (window.nexaNatif && nexaNatif.essai) { try { const o = await nexaNatif.essai(); if (o) { dbt.push(o.d); vue.push(o.v); } } catch (e) {} }
      a.premierLancement = minD(dbt) || E().today(); a.derniereVue = maxD(vue);
      await S().saveApp(); await ES.ecrire(); return a.premierLancement;
    },
    // chaque écriture fusionne avec ce qui existe déjà : on ne remplace jamais une date de début plus ancienne
    ecrire: async () => {
      const a = S().app; const fu = x => ({ d: minD([a.premierLancement, x && x.d]), v: maxD([a.derniereVue, x && x.v]) }); const js = o => JSON.stringify(o);
      try { localStorage.setItem(K, js(fu(lireLS()))); } catch (e) {}
      try { document.cookie = "nx_essai=" + encodeURIComponent(js(fu(lireCookie()))) + ";max-age=" + 60 * 60 * 24 * 800 + ";path=/;SameSite=Lax"; } catch (e) {}
      try { await S().ecrireCle("essai", fu(await S().lireCle("essai"))); } catch (e) {}
      if (cap()) { const FS = plug("Filesystem"); let x = null; try { x = JSON.parse((await FS.readFile({ path: FICHIER, directory: "DOCUMENTS", encoding: "utf8" })).data); } catch (e) {}
        try { await FS.writeFile({ path: FICHIER, data: js(fu(x)), directory: "DOCUMENTS", encoding: "utf8", recursive: true }); } catch (e) {} }
      if (window.nexaNatif && nexaNatif.essai) { try { await nexaNatif.essai(fu(null)); } catch (e) {} }
    },
    // une sauvegarde importée peut porter une date de début plus ancienne
    integrer: async (d) => { if (!ok(d) || (S().app.premierLancement && S().app.premierLancement <= d)) return; S().app.premierLancement = d; await S().saveApp(); await ES.ecrire(); },
    // compte en ligne : la date la plus ancienne connue pour ce compte l'emporte (un nouveau téléphone ne relance pas l'essai)
    serveur: async () => {
      if (!window.SYNC || !SYNC.essaiEnLigne || !navigator.onLine) return;
      const d = await SYNC.essaiEnLigne(S().app.premierLancement);
      if (ok(d) && d < S().app.premierLancement) { S().app.premierLancement = d; await S().saveApp(); await ES.ecrire(); }
    },
    // à appeler régulièrement : mémorise la date vue (une heure par jour suffit)
    vu: async () => { const a = S().app; const t = E().today(); if (!a.derniereVue || t > a.derniereVue) { a.derniereVue = t; await S().saveApp(); await ES.ecrire(); } },
  };
})();

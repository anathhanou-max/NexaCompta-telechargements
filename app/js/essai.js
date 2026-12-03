/* NexaCompta — période d'essai, isolée par compte en ligne. */
(function () {
  const S = () => window.STORE, E = () => window.ENGINE;
  const K = "nexacompta.essai", FICHIER = "NexaCompta/.nexacompta-essai.json";
  const ok = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= "2024-01-01";
  const minD = L => L.filter(ok).sort()[0] || null, maxD = L => L.filter(ok).sort().pop() || null;
  const plug = n => (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins[n]) || null;
  const cap = () => window.NATIF && NATIF.estNatif();
  const lireLS = k => { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) { return {}; } };
  const lireCookie = () => { try { const m = document.cookie.match(/(?:^|;\s*)nx_essai=([^;]+)/); return m ? JSON.parse(decodeURIComponent(m[1])) : {}; } catch (e) { return {}; } };
  const emailSession = () => {
    const s = S().session || S().app.session;
    return s && s.compte && s.email ? String(s.email).trim().toLowerCase() : "";
  };
  const profiles = () => S().app.essaisParCompte || (S().app.essaisParCompte = {});
  const accountKey = email => K + "." + encodeURIComponent(email);
  let profilActif = "", modeLocalForce = false;
  const compteActif = () => modeLocalForce ? "" : (profilActif || emailSession());

  const ES = window.ESSAI = {
    aujourdhui: () => {
      const a = S().app || {}, email = compteActif();
      const vu = email ? (profiles()[email] || {}).v : a.derniereVue;
      const t = E().today();
      return vu && vu > t ? vu : t;
    },
    joursRestants: (debut, aujourd, duree = 30) => duree - E().days(debut, aujourd),
    debut: () => (S().app || {}).premierLancement,

    // Capture l'ancien essai local avant d'activer le profil propre à un compte.
    async compte(email, debut) {
      email = String(email || "").trim().toLowerCase();
      if (!email) return;
      const a = S().app;
      if (!a.essaiLocal) a.essaiLocal = { d: a.premierLancement, v: a.derniereVue };
      const p = profiles();
      const local = p[email] || lireLS(accountKey(email));
      const d = minD([local.d, debut]) || E().today();
      p[email] = { d, v: maxD([local.v, E().today()]) };
      profilActif = email;
      modeLocalForce = false;
      a.essaiCompteActif = email;
      a.premierLancement = p[email].d;
      a.derniereVue = p[email].v;
      await S().saveApp();
      await ES.ecrire();
    },

    async local() {
      profilActif = "";
      modeLocalForce = true;
      const a = S().app;
      a.essaiCompteActif = null;
      if (a.essaiLocal) {
        a.premierLancement = a.essaiLocal.d || E().today();
        a.derniereVue = a.essaiLocal.v || E().today();
      }
      await S().saveApp();
      await ES.ecrire();
    },

    // Le profil d'un compte ne lit ni n'écrit les marqueurs du mode sans compte.
    consolider: async () => {
      const email = emailSession();
      if (email) {
        profilActif = email;
        modeLocalForce = false;
        const a = S().app, p = profiles();
        if (!a.essaiLocal) a.essaiLocal = { d: a.premierLancement, v: a.derniereVue };
        const local = p[email] || lireLS(accountKey(email));
        p[email] = { d: minD([local.d]) || E().today(), v: maxD([local.v, E().today()]) };
        a.essaiCompteActif = email;
        a.premierLancement = p[email].d;
        a.derniereVue = p[email].v;
        await S().saveApp();
        await ES.ecrire();
        return p[email].d;
      }

      profilActif = "";
      modeLocalForce = true;
      const a = S().app, dbt = [a.premierLancement], vue = [a.derniereVue, E().today()];
      const ls = lireLS(K), ck = lireCookie(); dbt.push(ls.d, ck.d); vue.push(ls.v, ck.v);
      try { const c = await S().lireCle("essai"); if (c) { dbt.push(c.d); vue.push(c.v); } } catch (e) {}
      if (cap()) { try { const FS = plug("Filesystem"); const r = await FS.readFile({ path: FICHIER, directory: "DOCUMENTS", encoding: "utf8" }); const o = JSON.parse(r.data); dbt.push(o.d); vue.push(o.v); } catch (e) {} }
      if (window.nexaNatif && nexaNatif.essai) { try { const o = await nexaNatif.essai(); if (o) { dbt.push(o.d); vue.push(o.v); } } catch (e) {} }
      a.premierLancement = minD(dbt) || E().today(); a.derniereVue = maxD(vue);
      a.essaiLocal = { d: a.premierLancement, v: a.derniereVue };
      a.essaiCompteActif = null;
      await S().saveApp(); await ES.ecrire(); return a.premierLancement;
    },

    ecrire: async () => {
      const a = S().app, email = compteActif();
      if (email) {
        const p = profiles();
        p[email] = { d: a.premierLancement, v: a.derniereVue };
        await S().saveApp();
        try { localStorage.setItem(accountKey(email), JSON.stringify(p[email])); } catch (e) {}
        return;
      }
      const fu = x => ({ d: minD([a.premierLancement, x && x.d]), v: maxD([a.derniereVue, x && x.v]) });
      const js = o => JSON.stringify(o);
      try { localStorage.setItem(K, js(fu(lireLS(K)))); } catch (e) {}
      try { document.cookie = "nx_essai=" + encodeURIComponent(js(fu(lireCookie()))) + ";max-age=" + 60 * 60 * 24 * 800 + ";path=/;SameSite=Lax"; } catch (e) {}
      try { await S().ecrireCle("essai", fu(await S().lireCle("essai"))); } catch (e) {}
      if (cap()) { const FS = plug("Filesystem"); let x = null; try { x = JSON.parse((await FS.readFile({ path: FICHIER, directory: "DOCUMENTS", encoding: "utf8" })).data); } catch (e) {}
        try { await FS.writeFile({ path: FICHIER, data: js(fu(x)), directory: "DOCUMENTS", encoding: "utf8", recursive: true }); } catch (e) {} }
      if (window.nexaNatif && nexaNatif.essai) { try { await nexaNatif.essai(fu(null)); } catch (e) {} }
    },

    // Les sauvegardes peuvent raccourcir l'essai local, jamais celui d'un compte.
    integrer: async d => {
      if (compteActif() || !ok(d) || (S().app.premierLancement && S().app.premierLancement <= d)) return;
      S().app.premierLancement = d; S().app.essaiLocal = { d, v: S().app.derniereVue };
      await S().saveApp(); await ES.ecrire();
    },

    serveur: async () => {
      const email = compteActif();
      if (!email || !window.SYNC || !SYNC.essaiEnLigne || !navigator.onLine) return;
      const a = S().app;
      const d = await SYNC.essaiEnLigne();
      if (!ok(d)) return;
      const p = profiles();
      p[email] = { ...(p[email] || {}), d, v: maxD([p[email] && p[email].v, E().today()]) };
      a.essaiCompteActif = email; a.premierLancement = d; a.derniereVue = p[email].v;
      await S().saveApp(); await ES.ecrire();
    },

    vu: async () => {
      const a = S().app, t = E().today(), email = compteActif();
      if (email) {
        const p = profiles(), u = p[email] || { d: a.premierLancement };
        if (!u.v || t > u.v) { u.v = t; p[email] = u; a.derniereVue = t; await S().saveApp(); await ES.ecrire(); }
        return;
      }
      if (!a.derniereVue || t > a.derniereVue) { a.derniereVue = t; a.essaiLocal = { d: a.premierLancement, v: t }; await S().saveApp(); await ES.ecrire(); }
    },
  };
})();

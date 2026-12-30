/* NexaCompta — synchronisation avec le serveur et licence */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI;
  const Y = { erreur: "", conflits: [], enCours: false };

  // ---------- emplacement des données de CE poste (choisi à l'installation) ----------
  // "local" : la comptabilité ne quitte jamais ce poste (le compte sert seulement à la licence et à la sécurité)
  // "ligne" : sauvegarde en ligne NexaCompta (valeur des installations faites avant ce choix)
  // "serveur" : synchronisation sur le serveur interne installé dans les locaux du client (option de la licence)
  Y.EMPLACEMENTS = { local: "Données uniquement sur ce poste", ligne: "Sauvegarde en ligne NexaCompta", serveur: "Serveur interne de l'entreprise" };
  Y.emplacement = () => (S.app && Y.EMPLACEMENTS[S.app.donnees]) ? S.app.donnees : "ligne";
  Y.donneesLocales = () => Y.emplacement() === "local";
  Y.donneesServeur = () => Y.emplacement() === "serveur";
  Y.donneesEnLigne = () => Y.emplacement() === "ligne";          // service en ligne NexaCompta
  // lecture en ligne des photos par le scanner : toujours permise avec la sauvegarde en ligne ; sinon seulement si autorisée sur ce poste
  Y.lectureEnLigne = () => Y.donneesEnLigne() || S.app.lectureEnLigne === true;
  // serveur interne : adresse, session (jeton propre à ce serveur) et état
  const IC = () => S.app.interne || (S.app.interne = {});
  Y.interne = () => IC();
  Y.optionServeur = () => !!(window.LICENCE && LICENCE.optionServeur && LICENCE.optionServeur());
  Y.MSG_OPTION = "L'option « Serveur interne » n'est pas incluse dans la licence de ce compte : la comptabilité reste sur ce poste. Contactez l'éditeur pour l'ajouter.";
  Y.interneActif = () => Y.donneesServeur() && Y.optionServeur() && !!IC().url && !!IC().token && !!S.session && IC().email === S.session.email;
  // la synchronisation est-elle possible, et vers quelle cible ?
  Y.cible = () => Y.donneesServeur() ? "serveur" : Y.donneesEnLigne() ? "ligne" : "";
  Y.actifDonnees = () => Y.donneesServeur() ? Y.interneActif() : Y.donneesEnLigne() && Y.actif();
  // un dossier est « partagé » avec la cible de CE poste (un dossier mis en ligne avant un passage au serveur interne ne l'est pas sur ce serveur)
  Y.partageActif = (m) => !!(m && m.partage && Y.cible() && (m.cible || "ligne") === Y.cible());
  Y.MSG_LOCAL = "Ce poste garde les données uniquement sur cet ordinateur : rien n'est envoyé en ligne. Pour changer, Paramètres › Synchronisation › Emplacement des données.";
  Y.MSG_LECTURE = "Lecture en ligne des photos non activée sur ce poste (données uniquement sur ce poste). Vous pouvez l'autoriser dans Paramètres › Synchronisation, ou saisir la pièce à la main.";
  Y.choisirEmplacement = async (choix, opts = {}) => {
    if (!Y.EMPLACEMENTS[choix]) throw new Error("Emplacement inconnu.");
    if (choix === "serveur") { const url = String(opts.url || IC().url || "").trim().replace(/\/$/, ""); if (!/^https?:\/\/[^\s/]+/i.test(url)) throw new Error("Adresse du serveur interne invalide (exemple : http://192.168.1.10:8080)."); if (IC().url !== url) Object.assign(IC(), { url, token: "", email: "" }); }
    S.app.donnees = choix; if (choix !== "ligne" && opts.lecture != null) S.app.lectureEnLigne = !!opts.lecture; if (choix === "ligne") delete S.app.lectureEnLigne;
    if (choix === "local") clearInterval(Y._iv);
    await S.saveApp();
  };
  Y.enAttente = () => { if (!S.cur || !Y.cible()) return 0; const m = S.app.dossiers[S.cur.id] || {}; return Y.partageActif(m) ? S.oplog.length : 0; };
  const cfg = () => S.app.sync;
  const C = window.NEXA_CONFIG || {};
  Y.cloud = () => !!C.supabaseUrl;                          // service en ligne NexaCompta (Supabase)
  Y.urlDefaut = () => Y.cloud() ? C.supabaseUrl : (cfg().url || (location.origin.startsWith("http") ? location.origin : ""));
  Y.nomService = () => Y.cloud() ? "NexaCompta en ligne" : (cfg().url || "serveur");

  const appel = async (url, opts) => {
    let r; try { r = await fetch(url, opts); } catch (e) {
      // poste du réseau de l'entreprise sans Internet : le serveur interne relaie le scanner, e-MECeF et la licence
      const rel = await viaRelais(url, opts).catch(() => null); if (rel) return rel;
      const x = new Error("Service en ligne injoignable. Vérifiez la connexion Internet."); x.reseau = true; throw x; }
    let j = {}; try { j = await r.json(); } catch (e) {}
    return { r, j };
  };
  const RELAIS = /^(functions\/v1\/(scan|emecef|licence)|auth\/v1\/token\?grant_type=refresh_token)$/;
  const viaRelais = async (url, opts = {}) => {
    if (!Y.donneesServeur || !Y.donneesServeur() || !Y.interneActif() || !C.supabaseUrl || !String(url).startsWith(C.supabaseUrl + "/")) return null;
    const chemin = String(url).slice(C.supabaseUrl.length + 1); if (!RELAIS.test(chemin) || (opts.method || "GET") !== "POST") return null;
    const h = opts.headers || {}; const jeton = String(h.Authorization || "").replace(/^Bearer /, "");
    let corps = {}; try { corps = JSON.parse(opts.body || "{}"); } catch (e) { return null; }
    const x = await InterneB.req("/api/relais", { chemin, jeton: jeton && jeton !== C.supabaseKey ? jeton : "", emecef: h["x-emecef-jeton"] || "", corps });
    Y.parRelais = Date.now(); return { r: { ok: x.status >= 200 && x.status < 300, status: x.status }, j: x.json || {} };
  };

  // ----- serveur Node (server/server.js) -----
  const NodeB = {
    async req(path, body, url) {
      const base = (url || cfg().url || "").replace(/\/$/, ""); if (!base) throw new Error("Aucun serveur configuré.");
      const { r, j } = await appel(base + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(cfg().token ? { Authorization: "Bearer " + cfg().token } : {}) }, body: body ? JSON.stringify(body) : undefined });
      if (!r.ok) { if (r.status === 401 && cfg().token) { cfg().token = ""; S.saveApp(); } throw new Error(j.erreur || ("Erreur serveur " + r.status)); }
      return j;
    },
    async auth(url, mode, email, mdp, nom, opts = {}) {
      try { const j = await this.req("/api/auth/" + (mode === "register" ? "register" : "login"), { email, mdp, nom: nom || (S.session && S.session.nom) }, url); Object.assign(cfg(), { mode: "serveur", url, token: j.token, email: j.email }); return { user: { email: j.email, user_metadata: { nom: j.nom } } }; }
      catch (e) { if (!e.reseau) e.code = mode === "register" && /existe|exist/i.test(e.message) ? "existe" : /incorrect|invalide|inconnu/i.test(e.message) ? "invalide" : e.code; throw e; }
    },
    creerDossier: b => NodeB.req("/api/dossiers", b),
    mesDossiers: async () => (await NodeB.req("/api/dossiers")).dossiers || [],
    sync: b => NodeB.req("/api/sync", b),
    licence: (action, b, url) => NodeB.req("/api/licence/" + action, b, url),
  };

  // ----- serveur interne (server/server.js installé chez le client) : uniquement les dossiers, jamais les licences -----
  // PC Windows : par le programme (la page sécurisée ne peut pas appeler une adresse http du réseau) ; ailleurs (tests, poste local) : fetch direct
  const appelInterne = async (url, body) => {
    if (window.nexaNatif && nexaNatif.interne) { const x = await nexaNatif.interne(url, body ? "POST" : "GET", IC().token || "", body ? JSON.stringify(body) : ""); return { r: { ok: x.ok, status: x.status }, j: x.json || {} }; }
    if (location.protocol === "https:" && /^http:/i.test(url)) throw new Error("Le serveur interne fonctionne avec le logiciel pour Windows : cet appareil garde ses données sur place.");
    return appel(url, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(IC().token ? { Authorization: "Bearer " + IC().token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  };
  const InterneB = {
    async req(path, body) {
      const base = (IC().url || "").replace(/\/$/, ""); if (!base) throw new Error("Adresse du serveur interne non réglée.");
      let res; try { res = await appelInterne(base + path, body); }
      catch (e) { if (/réseau local|trop volumineux|ouvrez l'adresse|invalide/i.test(e.message || "")) throw new Error(String(e.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")); const x = new Error("Serveur interne injoignable (" + base + ") : vérifiez que ce poste est sur le réseau de l'entreprise et que le serveur est allumé."); x.reseau = true; throw x; }
      const { r, j } = res;
      if (!r.ok) { if (r.status === 401 && IC().token) { IC().token = ""; S.saveApp(); } const x = new Error(j.erreur || ("Erreur du serveur interne " + r.status)); x.status = r.status; throw x; }
      return j;
    },
    creerDossier: b => InterneB.req("/api/dossiers", b),
    mesDossiers: async () => (await InterneB.req("/api/dossiers")).dossiers || [],
    sync: b => InterneB.req("/api/sync", b),
  };
  Y.testerInterne = async (url) => { const base = String(url || "").trim().replace(/\/$/, ""); if (!/^https?:\/\/[^\s/]+/i.test(base)) throw new Error("Adresse du serveur interne invalide (exemple : http://192.168.1.10:8080)."); let res; try { res = await appelInterne(base + "/api/sante"); } catch (e) { throw new Error("Serveur interne injoignable à l'adresse " + base + "."); } if (!res.r.ok || !res.j || !res.j.ok) throw new Error("Cette adresse ne répond pas comme un serveur NexaCompta."); return res.j; };
  // ouvre la session sur le serveur interne avec l'e-mail et le mot de passe du compte (compte créé sur ce serveur à la première connexion)
  Y.relierInterne = async (email, mdp, nom) => {
    email = String(email || "").toLowerCase().trim(); let j;
    try { j = await InterneB.req("/api/auth/login", { email, mdp }); }
    catch (e) { if (e.status !== 401) throw e; try { j = await InterneB.req("/api/auth/register", { email, mdp, nom }); } catch (e2) { if (e2.status === 409) throw new Error("Un compte existe déjà sur le serveur interne avec cet e-mail et un autre mot de passe."); throw e2; } }
    Object.assign(IC(), { token: j.token, email: j.email || email, erreur: "" }); await S.saveApp(); return true;
  };
  const relierInterneDiscret = async (email, mdp, nom) => { if (!Y.donneesServeur() || !IC().url) return; try { await Y.relierInterne(email, mdp, nom); } catch (e) { IC().erreur = e.message; await S.saveApp(); } };
  const Bd = () => Y.donneesServeur() ? InterneB : B();

  // ----- Supabase -----
  const SupaB = {
    h(auth) { const h = { apikey: C.supabaseKey, "Content-Type": "application/json" }; if (auth && cfg().token) h.Authorization = "Bearer " + cfg().token; return h; },
    brut(j, r) { return String(j.msg || j.error_description || j.message || j.error_code || j.error || ("Erreur " + r.status)) + " " + (j.error_code || j.code || ""); },
    erreur(j, r) { const m = j.msg || j.error_description || j.message || j.erreur || j.error || ("Erreur " + r.status); return SupaB.fr(m, r.status); },
    // messages du service d'authentification traduits
    fr(m, st) { const t = String(m || "");
      if (/banned/i.test(t)) return "Ce compte est bloqué par l'éditeur de NexaCompta : contactez SOLTIE SARL (sodetaisarl@gmail.com · +229 01 63 15 78 94).";
      if (/rate limit|too many|over_email_send_rate|429/i.test(t) || st === 429) return "Trop d'e-mails envoyés à cette adresse pour le moment (limite du service). Si vous avez déjà confirmé votre adresse, reconnectez-vous simplement ; sinon réessayez dans une heure.";
      if (/security purposes.*after (\d+) seconds/i.test(t)) return "Par sécurité, attendez " + t.match(/after (\d+) seconds/i)[1] + " secondes avant de redemander un e-mail.";
      if (/invalid login|invalid credentials/i.test(t)) return "E-mail ou mot de passe incorrect.";
      if (/email not confirmed/i.test(t)) return "Adresse e-mail pas encore confirmée.";
      if (/token has expired|otp.*expired|invalid.*otp|token.*invalid/i.test(t)) return "Code invalide ou expiré : demandez un nouvel e-mail.";
      if (/password should be at least/i.test(t)) return "Le mot de passe doit contenir au moins 6 caractères.";
      if (/already registered|already exists/i.test(t)) return "Ce compte existe déjà en ligne.";
      if (/signups not allowed/i.test(t)) return "Les inscriptions sont fermées sur le service en ligne.";
      return t; },
    // page affichée après le clic sur le lien de confirmation (au lieu d'une page d'erreur)
    urlConfirmation: () => C.supabaseUrl + "/functions/v1/confirmation",
    async verifierCode(email, code) {
      const { r, j } = await appel(C.supabaseUrl + "/auth/v1/verify", { method: "POST", headers: this.h(false), body: JSON.stringify({ type: "signup", email, token: String(code).replace(/\D/g, "") }) });
      if (!r.ok) throw new Error(this.erreur(j, r)); if (j.access_token) await this.garder(j); return j;
    },
    async renvoyer(email) {
      const { r, j } = await appel(C.supabaseUrl + "/auth/v1/resend?redirect_to=" + encodeURIComponent(this.urlConfirmation()), { method: "POST", headers: this.h(false), body: JSON.stringify({ type: "signup", email, options: { emailRedirectTo: this.urlConfirmation() } }) });
      if (!r.ok) throw new Error(this.erreur(j, r)); return true;
    },
    async demanderReset(email) {
      const { r, j } = await appel(C.supabaseUrl + "/auth/v1/recover", { method: "POST", headers: this.h(false), body: JSON.stringify({ email }) });
      if (!r.ok) throw new Error(this.erreur(j, r)); return true;
    },
    async reinitialiser(email, code, mdp) {
      const { r, j } = await appel(C.supabaseUrl + "/auth/v1/verify", { method: "POST", headers: this.h(false), body: JSON.stringify({ type: "recovery", email, token: String(code).replace(/\D/g, "") }) });
      if (!r.ok) throw new Error(this.erreur(j, r));
      const f = this.facteur(j.user); if (f) { const j2 = await Y.demanderCode2FA(f.id, j.access_token); if (!j2) throw new Error("Le code de votre application d'authentification est nécessaire pour changer le mot de passe."); j.access_token = j2.access_token; }
      const maj = await appel(C.supabaseUrl + "/auth/v1/user", { method: "PUT", headers: { apikey: C.supabaseKey, Authorization: "Bearer " + j.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ password: mdp }) });
      if (!maj.r.ok) throw new Error(this.erreur(maj.j, maj.r));
      return true;
    },
    garder(j) { Object.assign(cfg(), { mode: "supabase", url: C.supabaseUrl, token: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: ((j.user && j.user.email) || cfg().email || "").toLowerCase() }); return S.saveApp(); },
    async rafraichir() {
      if (!cfg().refresh) throw new Error("Session expirée : reconnectez-vous.");
      const { r, j } = await appel(C.supabaseUrl + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: this.h(false), body: JSON.stringify({ refresh_token: cfg().refresh }) });
      if (!r.ok) { cfg().token = ""; cfg().refresh = ""; await S.saveApp(); throw new Error("Session expirée : reconnectez-vous."); }
      await this.garder(j);
    },
    async auth(url, mode, email, mdp, nom, opts = {}) {
      const err = (m, code) => { const x = new Error(m); x.code = code; return x; };
      if (mode === "register") {
        const { r, j } = await appel(C.supabaseUrl + "/auth/v1/signup?redirect_to=" + encodeURIComponent(this.urlConfirmation()), { method: "POST", headers: this.h(false), body: JSON.stringify({ email, password: mdp, data: { nom: nom || (S.session && S.session.nom) || "" }, options: { emailRedirectTo: this.urlConfirmation() } }) });
        if (!r.ok) { const m = this.erreur(j, r), b = this.brut(j, r); throw /already|registered|exists/i.test(b) && !/rate/i.test(b) ? err("Ce compte existe déjà en ligne.", "existe") : err(m); }
        if (!j.access_token) { // confirmation demandée : code à 6 chiffres ou lien de l'e-mail
          if (!opts.silencieux && await Y.confirmerEmail(email, mdp)) return j; throw err("Compte en ligne créé : confirmez votre adresse (code ou lien reçu par e-mail), puis reconnectez-vous.", "confirmer"); }
        await this.garder(j); return j;
      }
      const { r, j } = await appel(C.supabaseUrl + "/auth/v1/token?grant_type=password", { method: "POST", headers: this.h(false), body: JSON.stringify({ email, password: mdp }) });
      if (!r.ok) { const m = this.erreur(j, r), b = this.brut(j, r); throw /invalid/i.test(b) ? err("E-mail ou mot de passe incorrect.", "invalide") : /not.?confirmed|confirm/i.test(b) ? err("Confirmez d'abord votre adresse e-mail (lien reçu par e-mail), puis reconnectez-vous.", "confirmer") : err(m); }
      // double authentification activée sur ce compte : le mot de passe seul n'ouvre pas la session (le serveur refuserait aussi l'accès aux dossiers)
      const f = this.facteur(j.user);
      if (f) { if (opts.silencieux) throw err("Double authentification : reconnectez-vous avec votre code pour reprendre la synchronisation.", "code2fa"); const j2 = await Y.demanderCode2FA(f.id, j.access_token); if (!j2) throw err("Connexion annulée : le code de votre application d'authentification est nécessaire.", "code2fa"); await this.garder(j2); return { ...j2, user: j2.user || j.user }; }
      // 3.38 : compte créé par le propriétaire ou un administrateur avec un mot de passe provisoire : l'utilisateur choisit le sien avant d'entrer
      if (j.user && j.user.user_metadata && j.user.user_metadata.mdp_provisoire) { if (opts.silencieux) throw err("Choisissez votre mot de passe : reconnectez-vous.", "provisoire");
        await Y.changerMdpProvisoire(j, mdp); }
      await this.garder(j); return j;
    },
    // ----- double authentification (application d'authentification, codes à 6 chiffres TOTP) -----
    facteur: u => ((u && u.factors) || []).find(f => f.status === "verified" && (f.factor_type || "totp") === "totp") || null,
    async mfa(chemin, methode, corps, jeton) {
      if (!jeton && cfg().exp && Date.now() > cfg().exp - 60000) await this.rafraichir();
      const { r, j } = await appel(C.supabaseUrl + "/auth/v1/" + chemin, { method: methode, headers: { apikey: C.supabaseKey, Authorization: "Bearer " + (jeton || cfg().token), "Content-Type": "application/json" }, body: corps ? JSON.stringify(corps) : undefined });
      if (!r.ok) { const b = this.brut(j, r); throw new Error(/mfa.*(disabled|not enabled)|not.?found/i.test(b) && methode === "POST" && chemin === "factors" ? "La double authentification n'est pas encore activée sur le service en ligne (Supabase › Authentication › Multi-Factor)." : /invalid.*(totp|code)|mfa_verification_failed/i.test(b) ? "Code incorrect ou expiré : attendez le code suivant et réessayez." : this.erreur(j, r)); }
      return j;
    },
    async verifier2FA(id, code, jeton) { const c = await this.mfa("factors/" + encodeURIComponent(id) + "/challenge", "POST", {}, jeton); return this.mfa("factors/" + encodeURIComponent(id) + "/verify", "POST", { challenge_id: c.id, code: String(code).replace(/\D/g, "") }, jeton); },
    async rpc(fn, args) {
      if (!cfg().token) throw new Error("Connectez-vous d'abord à votre compte en ligne.");
      if (cfg().exp && Date.now() > cfg().exp - 60000) await this.rafraichir();
      let { r, j } = await appel(C.supabaseUrl + "/rest/v1/rpc/" + fn, { method: "POST", headers: this.h(true), body: JSON.stringify(args) });
      if (r.status === 401) { await this.rafraichir(); ({ r, j } = await appel(C.supabaseUrl + "/rest/v1/rpc/" + fn, { method: "POST", headers: this.h(true), body: JSON.stringify(args) })); }
      if (!r.ok) throw new Error(this.erreur(j, r));
      return j;
    },
    creerDossier: b => SupaB.rpc("nexa_creer_dossier", { p_id: b.id, p_nom: b.nom || null, p_pays: b.pays || null, p_ref: b.ref || null, p_device: b.device, p_rejoindre: !!b.rejoindre }),
    mesDossiers: () => SupaB.rpc("nexa_mes_dossiers", {}),
    empreinte: id => SupaB.rpc("nexa_empreinte", { p_dossier: id }),
    sync: b => SupaB.rpc("nexa_sync", { p_dossier: b.dossier, p_cursor: b.cursor || 0, p_ops: b.ops || [], p_device: b.device, p_push_only: !!b.pushOnly }),
    licence: (action, b) => SupaB.fonction("licence", { action, ...b }),
    essai: d => SupaB.rpc("nexa_essai", { p_debut: d }),
  };
  // appel d'une fonction Edge ; si elle ne répond pas alors qu'Internet et Supabase répondent, on le dit clairement
  SupaB.fonction = async (nom, body, auth = false) => {
    let res;
    try { res = await appel(C.supabaseUrl + "/functions/v1/" + nom, { method: "POST", headers: SupaB.h(auth), body: JSON.stringify(body) }); }
    catch (e) {
      if (!navigator.onLine) throw new Error("Pas de connexion Internet : connectez ce poste pour payer ou activer une licence.");
      let supaOk = false; try { supaOk = (await fetch(C.supabaseUrl + "/auth/v1/health", { headers: { apikey: C.supabaseKey } })).ok; } catch (x) {}
      console.error("Fonction Edge « " + nom + " » injoignable", e);
      const service = { paiement: "paiement", admin: "gestion des comptes", compte: "gestion des comptes" }[nom] || "licence";
      const ct = [C.contactEmail, C.contactTel].filter(Boolean).join(" · ");
      throw new Error(supaOk ? "Le service de " + service + " est momentanément indisponible. Réessayez dans quelques minutes" + (ct ? " ou contactez-nous : " + ct : "") + "." : "Service en ligne injoignable. Vérifiez la connexion Internet.");
    }
    const { r, j } = res;
    if (r.status === 401 && nom === "admin") throw new Error("Session expirée : reconnectez-vous au compte administrateur.");
    if (r.status === 401 || r.status === 404) { console.error("Fonction Edge « " + nom + " » :", r.status, j); const service = { paiement: "paiement", admin: "gestion des comptes", compte: "gestion des comptes" }[nom] || "licence"; throw new Error("Le service de " + service + " n'est pas encore activé sur le serveur (erreur " + r.status + ")."); }
    if (!r.ok) throw new Error(SupaB.erreur(j, r)); return j;
  };
  const B = () => Y.cloud() ? SupaB : NodeB;
  const ancrerEssai = async j => {
    if (!window.ESSAI) return;
    const email = String((j && j.user && j.user.email) || cfg().email || "").trim().toLowerCase();
    const dateCompte = j && j.user && String(j.user.created_at || "").slice(0, 10);
    const dateLocale = Y.comptes()[email] && String(Y.comptes()[email].creeLe || "").slice(0, 10);
    if (email) await ESSAI.compte(email, /^\d{4}-\d{2}-\d{2}$/.test(dateCompte) ? dateCompte : dateLocale);
    try { await ESSAI.serveur(); S.app.essaiErreur = ""; }
    catch (e) { S.app.essaiErreur = e.message; console.error("Vérification de l'essai en ligne impossible", e); }
  };

  // ---------- achat de licence (FedaPay) ----------
  Y.achatPossible = () => Y.cloud() && !(window.MAJ && MAJ.play());
  Y.prixLicence = async (email, offre, serveur) => {
    if (!Y.achatPossible()) throw new Error("L'achat en ligne n'est pas disponible sur ce canal.");
    if (!navigator.onLine) throw new Error("Connexion Internet requise pour vérifier le tarif.");
    return SupaB.fonction("paiement", { action: "prix", offre: offre || "Entreprise", serveur: serveur === true, email: email.toLowerCase().trim(), devise: window.UI.deviseCourante() });
  };
  Y.admin = async (action, data = {}) => {
    if (!Y.cloud() || !cfg().token) throw new Error("Connectez-vous au compte administrateur.");
    if (!navigator.onLine) throw new Error("Connexion Internet requise pour la gestion des comptes.");
    if (cfg().exp && Date.now() > cfg().exp - 60000) await SupaB.rafraichir();
    return SupaB.fonction("admin", { action, ...data }, true);
  };
  Y.demanderSuppressionDossier = async (id, nom, mdp) => {
    const s = S.session;
    if (!Y.cloud() || !s || !s.compte || !cfg().token) throw new Error("Connectez-vous à un compte en ligne pour demander la suppression.");
    if (!navigator.onLine) throw new Error("Connexion Internet requise pour envoyer la demande.");
    if (!mdp) throw new Error("Saisissez le mot de passe de votre compte en ligne.");
    await SupaB.auth(C.supabaseUrl, "login", s.email, mdp, s.nom);
    const meta = S.app.dossiers[id];
    if (!meta || !meta.partage || meta.compte !== s.email) throw new Error("Ce dossier n'est pas synchronisé avec le compte en ligne connecté.");
    const pending = (await S.rawGet("oplog", id)) || [];
    if (pending.length) {
      if (!Y.actif()) throw new Error("Des modifications locales ne sont pas synchronisées. Activez la sauvegarde en ligne et synchronisez le dossier avant de demander sa suppression.");
      if (S.cur && S.cur.id !== id) await S.fermer();
      try {
        if (!S.cur) await S.ouvrir(id);
        await Y.synchroniser(true);
      } finally {
        if (S.cur && S.cur.id === id) await S.fermer();
      }
    }
    const result = await SupaB.rpc("nexa_demander_suppression_dossier", { p_dossier: id, p_nom: nom });
    await Y.majDemandesSuppression();
    return result;
  };
  Y.majDemandesSuppression = async () => {
    const s = S.session;
    if (!Y.cloud() || !navigator.onLine || !cfg().token || !s || !s.compte || cfg().email !== s.email) return {};
    const demandes = await SupaB.rpc("nexa_mes_demandes_suppression", {});
    if (!Array.isArray(demandes)) throw new Error("Réponse invalide du service des demandes de suppression.");
    S.app.demandesSuppression = S.app.demandesSuppression || {};
    S.app.demandesSuppression[s.email] = Object.fromEntries(demandes.map(d => [d.dossier_id, d]));
    await S.saveApp();
    return S.app.demandesSuppression[s.email];
  };
  Y.appliquerSuppressionsApprouvees = async () => {
    const s = S.session;
    if (!Y.cloud() || !navigator.onLine || !cfg().token || !s || !s.compte || cfg().email !== s.email) return [];
    const ids = await SupaB.rpc("nexa_dossiers_supprimes", {});
    if (!Array.isArray(ids) || ids.some(id => typeof id !== "string")) throw new Error("Réponse invalide des suppressions approuvées.");
    const retires = [];
    for (const id of ids) {
      const meta = S.app.dossiers[id];
      if (meta && meta.compte === s.email) {
        await S.appliquerSuppressionApprouvee(id);
        retires.push(id);
      }
    }
    return retires;
  };
  Y.demanderReset = async email => {
    if (!Y.cloud() || !navigator.onLine) throw new Error("Connectez-vous à Internet pour réinitialiser le mot de passe.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || ""))) throw new Error("E-mail invalide.");
    return SupaB.demanderReset(email.toLowerCase().trim());
  };
  Y.reinitialiserMotDePasse = async (email, code, mdp) => {
    if (!Y.cloud() || !navigator.onLine) throw new Error("Connectez-vous à Internet pour réinitialiser le mot de passe.");
    if (String(mdp || "").length < 6) throw new Error("Le mot de passe doit contenir au moins 6 caractères.");
    return SupaB.reinitialiser(email.toLowerCase().trim(), code, mdp);
  };
  Y.acheter = async (email, offre, serveur) => {
    if (!Y.cloud()) throw new Error("L'achat en ligne nécessite le service NexaCompta en ligne.");
    if (!navigator.onLine) throw new Error("Connexion Internet requise pour payer.");
    const retour = location.protocol.startsWith("http") ? location.origin + location.pathname + "#/par/lic" : undefined;
    const j = await SupaB.fonction("paiement", { action: "creer", offre: offre || "Entreprise", serveur: serveur === true, email: email.toLowerCase().trim(), poste: S.app.device.id, retour });
    S.app.achatEnCours = { id: j.achat, offre: j.offre, email: email.toLowerCase().trim(), le: new Date().toISOString(), url: j.url }; await S.saveApp();
    return j;
  };
  // vérifie l'achat en cours ; si payé, active automatiquement la licence sur ce poste
  Y.verifierAchat = async () => {
    const a = S.app.achatEnCours; if (!a) return null;
    const j = await SupaB.fonction("paiement", { action: "statut", achat: a.id });
    if (j.statut === "approved" && j.cle) { await Y.activerLicence("", j.email, j.cle); S.app.derniereCle = j.cle; S.app.achatEnCours = null; await S.saveApp(); }
    else if (["declined", "canceled", "refunded", "expired"].includes(j.statut)) { S.app.achatEnCours = null; await S.saveApp(); }
    return j;
  };

  // date de début d'essai la plus ancienne connue pour ce compte (Supabase uniquement)
  // IFU (Bénin) : 13 chiffres, une seule entreprise par IFU dans NexaCompta (vérifié sur le serveur quand il est joignable)
  Y.IFU_DEMO = ["3202600000001", "1201900000001"];
  Y.ifuFormat = (pays, ifu) => { ifu = String(ifu || "").replace(/\s+/g, ""); if (pays !== "BJ") return ""; if (!ifu) return "L'IFU est obligatoire pour une entreprise du Bénin."; if (!/^\d{13}$/.test(ifu)) return "L'IFU doit comporter exactement 13 chiffres (" + ifu.replace(/\D/g, "").length + " saisi(s))."; return ""; };
  Y.ifuEnLigne = () => Y.cloud() && !!cfg().token && navigator.onLine && !!(S.session && S.session.compte);
  Y.ifuLibre = async (ifu, dossier) => { if (!Y.ifuEnLigne() || Y.IFU_DEMO.includes(ifu)) return true; return await SupaB.rpc("nexa_ifu_libre", { p_ifu: ifu, p_dossier: dossier || null }) === true; };
  Y.ifuReserver = async (dossier, ifu) => { if (!Y.ifuEnLigne()) return null; return SupaB.rpc("nexa_dossier_ifu", { p_dossier: dossier, p_ifu: ifu || null }); };
  // offre de lancement (−30 % sur les premières licences, jusqu'à une date) : places restantes, lues sur le serveur
  Y.lancement = async () => { if (!Y.cloud() || !navigator.onLine) return null; const r = await SupaB.fonction("paiement", { action: "lancement" }); return r && typeof r.active === "boolean" ? { active: r.active, restant: +r.restant || 0, places: +r.places || 30, fin: String(r.fin || "").slice(0, 10), le: new Date().toISOString() } : null; };
  Y.essaiEnLigne = async () => { if (!Y.cloud() || !cfg().token || !B().essai) return null; const r = await B().essai(null); return typeof r === "string" ? r.slice(0, 10) : null; };
  // adresse à confirmer : saisie du code à 6 chiffres, ou clic sur le lien puis « J'ai confirmé » ; renvoi de l'e-mail
  Y.confirmerEmail = async (email, mdp) => {
    if (!Y.cloud()) return false; let ok = false;
    await U.modal({ title: "Confirmez votre adresse e-mail", sub: email, w: 520,
      html: `<p>Un e-mail de confirmation a été envoyé à <b>${U.esc(email)}</b> (pensez à regarder dans les courriers indésirables).</p><p>Saisissez le <b>code à 6 chiffres</b> qu'il contient, ou cliquez sur le lien de l'e-mail puis revenez ici et touchez « J'ai cliqué sur le lien ».</p>`,
      fields: [{ k: "code", l: "Code reçu par e-mail", ph: "123456", w: "full" }],
      left: U.btn("Renvoyer l'e-mail", "ghost", "renv"),
      btns: [["Plus tard", "sec", "cancel"], ["J'ai cliqué sur le lien", "sec", "oklien"], ["Valider le code", "pri", "ok"]],
      onAction: async (a, md) => { if (a !== "renv") return; const z = md.querySelector(".merr"); try { await SupaB.renvoyer(email); z.textContent = ""; U.toast("E-mail de confirmation renvoyé à " + email + "."); } catch (e) { z.textContent = e.message; } },
      onSave: async (v, act) => {
        if (act === "oklien") { try { const j = await B().auth(C.supabaseUrl, "login", email, mdp); ok = !!j; return true; } catch (e) { return e.code === "confirmer" ? "L'adresse n'est pas encore confirmée : ouvrez le lien de l'e-mail, ou saisissez le code." : e.message; } }
        if (!/^\d{6,8}$/.test(String(v.code).replace(/\s/g, ""))) return "Saisissez le code à 6 chiffres reçu par e-mail.";
        try { const j = await SupaB.verifierCode(email, v.code); await ancrerEssai(j); ok = true; return true; } catch (e) { return e.message; }
      } });
    if (ok) U.toast("Adresse e-mail confirmée.");
    return ok;
  };
  Y.demanderCode2FA = async (id, jeton) => { let rep = null;
    await U.modal({ title: "Double authentification", sub: "Ce compte est protégé par un second code", w: 440, confirmClose: false, fields: [{ k: "code", l: "Code à 6 chiffres de votre application d'authentification", ph: "123456", req: 1, w: "full" }], ok: "Valider",
      onSave: async v => { if (!/^\d{6}$/.test(String(v.code).replace(/\s/g, ""))) return "Saisissez les 6 chiffres affichés par votre application d'authentification."; try { rep = await SupaB.verifier2FA(id, v.code, jeton); return true; } catch (e) { return e.message; } } });
    return rep; };
  Y.etat2FA = async () => { if (!Y.cloud() || !cfg().token || !navigator.onLine) return null; return !!SupaB.facteur(await SupaB.mfa("user", "GET")); };
  // activation : le compte n'est protégé qu'après un premier code correct (une inscription abandonnée ne bloque personne)
  Y.activer2FA = async () => {
    for (const f of ((await SupaB.mfa("user", "GET")).factors || [])) if (f.status !== "verified") await SupaB.mfa("factors/" + encodeURIComponent(f.id), "DELETE").catch(() => {});
    const f = await SupaB.mfa("factors", "POST", { factor_type: "totp", friendly_name: "NexaCompta " + Date.now().toString(36), issuer: "NexaCompta" }); let ok = false;
    await U.modal({ title: "Activer la double authentification", w: 560, confirmClose: false, ok: "Activer",
      html: `<ol><li>Installez une application d'authentification sur votre téléphone (Google Authenticator, Microsoft Authenticator…).</li><li>Scannez ce code :</li></ol><div style="text-align:center;margin:8px 0">${QR.svg(f.totp.uri, 190)}</div><p class="sm">Ou saisissez cette clé : <b class="mono" style="word-break:break-all">${U.esc(f.totp.secret)}</b></p><div class="banner warn">Notez cette clé sur papier et rangez-la en lieu sûr : sans votre téléphone ni cette clé, vous ne pourrez plus vous connecter en ligne.</div>`,
      fields: [{ k: "code", l: "Code à 6 chiffres affiché par l'application d'authentification", ph: "123456", req: 1, w: "full" }],
      onSave: async v => { try { const j = await SupaB.verifier2FA(f.id, v.code); await SupaB.garder(j); ok = true; return true; } catch (e) { return e.message; } } });
    if (!ok) await SupaB.mfa("factors/" + encodeURIComponent(f.id), "DELETE").catch(() => {});
    return ok; };
  Y.desactiver2FA = async () => { const f = SupaB.facteur(await SupaB.mfa("user", "GET")); if (!f) return true; const j = await Y.demanderCode2FA(f.id); if (!j) return false; await SupaB.garder(j); await SupaB.mfa("factors/" + encodeURIComponent(f.id), "DELETE"); await SupaB.rafraichir().catch(() => {}); return true; };
  // ----- connexions suspectes : le serveur compare chaque nouvelle session aux précédentes ; le titulaire répond « c'était moi » ou non -----
  Y.connexions = async () => (Y.cloud() && cfg().token && navigator.onLine ? SupaB.rpc("nexa_connexions", {}) : []);
  Y.repondreConnexion = async (id, moi) => { const r = await SupaB.rpc("nexa_connexion_repondre", { p_id: id, p_moi: !!moi });
    if (!moi) { await SupaB.mfa("logout?scope=others", "POST", {}).catch(() => {}); // ferme aussi toutes les autres sessions, par le service d'authentification lui-même
      await U.alert("Connexion signalée", `<p>Les autres appareils connectés à ce compte ont été déconnectés${r && r.fermee ? "" : " (ils perdront l'accès dans l'heure)"}.</p><p>Faites maintenant ces deux choses :</p><ol><li>changez votre mot de passe : déconnectez-vous, puis « Mot de passe oublié » ;</li><li>activez la double authentification dans Paramètres › Synchronisation.</li></ol>`); }
    return r; };
  Y.controlerConnexions = async () => {
    if (Y._cxEnCours || !Y.actif() || !navigator.onLine || (Y._cxLe && Date.now() - Y._cxLe < 25 * 60000)) return; Y._cxEnCours = true;
    try { const L = await Y.connexions(); Y._cxLe = Date.now(); if (L.some(c => c.actuelle && c.etat !== "normale" && c.etat !== "reconnue")) return; // cet appareil est lui-même en attente : la question se pose ailleurs
      for (const c of L.filter(x => x.etat === "a_verifier").slice(0, 3)) { if (document.querySelector(".modal")) { Y._cxLe = 0; return; }
        let choix = ""; await U.modal({ title: "Était-ce vous ?", sub: "Connexion inhabituelle à votre compte " + cfg().email, w: 520, confirmClose: false, btns: [["Décider plus tard", "ghost", "cancel"], ["Ce n'était pas moi", "dan", "non"], ["C'était moi", "pri", "ok"]],
          html: `<dl><dt>Le</dt><dd>${U.esc(new Date(c.debut).toLocaleString("fr-FR"))}</dd><dt>Appareil</dt><dd>${U.esc(c.appareil)}</dd><dt>Adresse IP</dt><dd class="mono">${U.esc(c.ip || "inconnue")}</dd><dt>Motif</dt><dd>${U.esc((c.raisons || []).join(" · "))}</dd></dl>`, onSave: (x, act) => { choix = act; return true; } });
        if (choix === "non") { await Y.repondreConnexion(c.id, false); return; } if (choix !== "ok") return; await Y.repondreConnexion(c.id, true); }
    } catch (e) { console.warn("Contrôle des connexions", e.message); } finally { Y._cxEnCours = false; } };
  // corrections d'enregistrements définitifs gardées par le serveur (version remplacée, auteur, poste, heure)
  Y.historique = async (dossier) => { if (Y.donneesLocales()) throw new Error(Y.MSG_LOCAL); if (Y.donneesServeur()) throw new Error("L'historique des corrections n'est disponible qu'avec la sauvegarde en ligne NexaCompta."); if (!Y.cloud() || !Y.actif() || !navigator.onLine) throw new Error("Connectez ce poste à la sauvegarde en ligne pour lire l'historique."); return SupaB.rpc("nexa_historique", { p_dossier: dossier }); };
  Y.auth = async (url, mode, email, mdp) => { email = email.toLowerCase().trim(); const j = await B().auth(Y.cloud() ? C.supabaseUrl : url, mode, email, mdp); await ancrerEssai(j); await S.saveApp(); return { email: cfg().email, nom: (S.session && S.session.nom) || email }; };
  Y.connecte = () => !!cfg().token && (Y.cloud() ? cfg().mode === "supabase" : cfg().mode !== "supabase");
  Y.actif = () => Y.connecte() && cfg().actif !== false && !!S.session && (!S.session.compte || cfg().email === S.session.email);      // sauvegarde en ligne activée sur ce poste

  // ---------- comptes : le même compte fonctionne hors ligne (sur ce poste) et en ligne (sur tous les postes) ----------
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  const hacher = async (mdp, sel) => {
    if (window.crypto && crypto.subtle) { const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(mdp), "PBKDF2", false, ["deriveBits"]); return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(sel), iterations: 150000, hash: "SHA-256" }, k, 256)); }
    let h1 = 0x811c9dc5, h2 = 0x01000193; const t = sel + ":" + mdp; for (let r = 0; r < 30000; r++) for (let i = 0; i < t.length; i++) { h1 = Math.imul(h1 ^ t.charCodeAt(i), 16777619); h2 = Math.imul(h2 ^ (h1 >>> 7), 2246822519); } return "w" + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  };
  const nouveauSel = () => { const a = new Uint8Array(16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => a[i] = Math.random() * 256); return hex(a); };
  Y.comptes = () => S.app.comptes || (S.app.comptes = {});
  const memoriser = async (email, mdp, nom, extra = {}) => { const sel = nouveauSel(); const c = Y.comptes()[email] || { email, creeLe: new Date().toISOString() }; Object.assign(c, { nom: nom || c.nom || email.split("@")[0], sel, hash: await hacher(mdp, sel) }, extra); Y.comptes()[email] = c; return c; };
  const bonMdp = async (c, mdp) => !!c && c.hash === await hacher(mdp, c.sel);
  const nomEnLigne = j => (j && j.user && j.user.user_metadata && j.user.user_metadata.nom) || "";
  const enLigneDispo = () => navigator.onLine && (Y.cloud() || !!cfg().url);
  // ouvre la session en ligne ; un compte créé hors ligne est créé en ligne à la première connexion avec Internet
  const relier = async (email, mdp, nom, creer, url, opts = {}) => {
    const base = Y.cloud() ? C.supabaseUrl : (url || cfg().url);
    let j; const c0 = Y.comptes()[email];
    // toujours essayer de se connecter d'abord : une inscription inutile renvoie un e-mail et épuise la limite d'envoi
    try { j = await B().auth(base, "login", email, mdp, nom, opts); }
    catch (e) {
      if (e.code === "confirmer" && Y.cloud()) { if (c0) c0.aConfirmer = true; if (!opts.silencieux && await Y.confirmerEmail(email, mdp)) j = await B().auth(base, "login", email, mdp, nom); else throw e; }
      else if (e.code === "invalide" && !(c0 && c0.aConfirmer) && (creer || (c0 && !c0.enLigne && await bonMdp(c0, mdp)))) {
        try { j = await B().auth(base, "register", email, mdp, nom, opts); if (c0) c0.aConfirmer = false; }
        catch (e2) { if (e2.code === "confirmer" && c0) c0.aConfirmer = true; if (e2.code === "existe") throw Object.assign(new Error("Ce compte existe déjà en ligne avec un autre mot de passe : utilisez le mot de passe de votre compte en ligne."), { code: "invalide" }); throw e2; }
      }
      else throw e;
    }
    if (c0) c0.aConfirmer = false;
    cfg().actif = true; cfg().email = email; await ancrerEssai(j); return j;
  };
  Y.creerCompte = async ({ nom, email, mdp, enLigne, url }) => {
    if (!(window.ACCES && await ACCES.cleEditeur())) throw new Error(ACCES.MSG_COMPTE);
    email = (email || "").toLowerCase().trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("E-mail invalide.");
    if ((mdp || "").length < 6) throw new Error("Le mot de passe doit contenir au moins 6 caractères.");
    if (Y.comptes()[email]) throw new Error("Ce compte existe déjà sur ce poste : utilisez « Se connecter ».");
    let info = "", c = await memoriser(email, mdp, nom, { enLigne: false, synchro: !!enLigne });
    if (window.ESSAI) await ESSAI.compte(email, String(c.creeLe || "").slice(0, 10));
    if (enLigne) {
      if (!enLigneDispo()) { info = "Compte créé sur ce poste. Il sera créé en ligne automatiquement dès que l'appareil sera connecté à Internet."; await garderSecret(email, mdp); }
      else try { await relier(email, mdp, nom, true, url); c.enLigne = true; } catch (e) { info = e.code === "invalide" ? "Ce compte existe déjà en ligne avec un autre mot de passe : connectez-vous avec le mot de passe de votre compte en ligne." : e.code === "confirmer" ? "Compte créé en ligne : confirmez votre adresse (lien ou code reçu par e-mail). La sauvegarde en ligne démarrera toute seule ensuite." : e.reseau ? "Service en ligne injoignable : le compte sera créé en ligne automatiquement dès que possible." : e.message; if (e.code === "invalide") { delete Y.comptes()[email]; await S.saveApp(); throw new Error(info); } await garderSecret(email, mdp); }
    }
    await S.saveApp(); if (c.attenteEnLigne) Y.planifier(); return { email, nom: c.nom, mode: Y.connecte() && cfg().email === email ? "cloud" : "local", compte: true, info };
  };
  // vrai seulement sur une réponse claire du serveur (fonction absente, autre serveur ou panne : faux, rien n'est bloqué)
  Y.logicielSuspendu = async () => { try { return cfg().mode === "supabase" && (await SupaB.rpc("nexa_moi_suspendu", {})) === true; } catch (e) { return false; } };
  Y.connecter = async ({ email, mdp, url }) => {
    email = (email || "").toLowerCase().trim(); if (!email || !mdp) throw new Error("Renseignez l'e-mail et le mot de passe.");
    const c = Y.comptes()[email]; let info = "";
    if (enLigneDispo() && (!c || c.synchro !== false)) {
      try {
        const j = await relier(email, mdp, c && c.nom, false, url);
        // 3.33 : accès au logiciel suspendu par l'éditeur (le portail clients reste ouvert) : la session est refermée, rien n'est ouvert
        if (await Y.logicielSuspendu()) { Object.assign(cfg(), { token: "", refresh: "", exp: 0 }); await S.saveApp(); const x = new Error("Votre accès au logiciel NexaCompta est suspendu par l'éditeur. Si une entreprise vous a invité à son portail clients, il reste ouvert : https://nexacompta.app/portail"); x.code = "suspendu"; throw x; }
        const cc = await memoriser(email, mdp, (c && c.nom) || nomEnLigne(j), { enLigne: true, synchro: true }); await oublierSecret(email); delete cc.erreurEnLigne;
        await S.saveApp(); return { email, nom: cc.nom, mode: "cloud", compte: true };
      } catch (e) {
        if (e.code === "suspendu") throw e;
        const localOk = await bonMdp(c, mdp);
        if (e.reseau && localOk) { info = "Service en ligne injoignable : vous travaillez hors ligne, la sauvegarde reprendra quand la connexion reviendra."; if (!c.enLigne) await garderSecret(email, mdp); }
        else if (localOk && (e.code === "confirmer" || !c.enLigne)) { info = e.message; if (e.code === "confirmer" || !c.enLigne) await garderSecret(email, mdp); }
        else if (e.reseau && !c) throw new Error("Pas de connexion au service en ligne : la toute première connexion d'un compte sur ce poste demande Internet.");
        else throw e;
      }
    } else {
      if (!c) throw new Error(navigator.onLine ? "Aucun compte avec cet e-mail sur ce poste. Créez-le, ou activez la connexion en ligne." : "Ce compte n'a jamais été utilisé sur ce poste : la première connexion demande Internet.");
      if (!(await bonMdp(c, mdp))) throw new Error("E-mail ou mot de passe incorrect.");
      if (c.synchro !== false && !c.enLigne) await garderSecret(email, mdp);
    }
    if (!(await bonMdp(c, mdp))) throw new Error("E-mail ou mot de passe incorrect.");
    if (window.ESSAI) await ESSAI.compte(email, String(c.creeLe || "").slice(0, 10));
    return { email, nom: c.nom, mode: Y.connecte() && cfg().actif !== false && cfg().email === email ? "cloud" : "local", compte: true, info };
  };
  // poste réglé sur le serveur interne : la même connexion ouvre aussi la session sur ce serveur (sans bloquer si le réseau manque)
  { const connecter0 = Y.connecter; Y.connecter = async (o) => { const r = await connecter0(o); if (r && r.compte) await relierInterneDiscret(o.email, o.mdp, r.nom); return r; }; }
  // activer / désactiver la sauvegarde en ligne sur ce poste
  Y.activerEnLigne = async (mdp, url) => {
    const s = S.session; if (!s || !s.compte) throw new Error("Créez d'abord un compte.");
    if (!enLigneDispo()) throw new Error("Pas de connexion Internet : réessayez quand le poste est connecté.");
    const c = Y.comptes()[s.email]; if (c && !(await bonMdp(c, mdp))) throw new Error("Mot de passe incorrect.");
    await relier(s.email, mdp, s.nom, !(c && c.enLigne), url);
    Object.assign(Y.comptes()[s.email] || {}, { enLigne: true, synchro: true }); if (Y.comptes()[s.email]) delete Y.comptes()[s.email].erreurEnLigne; await oublierSecret(s.email); s.mode = "cloud"; S.app.session = s; await S.saveApp();
  };
  Y.desactiverEnLigne = async () => {
    const s = S.session; Object.assign(cfg(), { actif: false, token: "", refresh: "", exp: 0 });
    if (s && Y.comptes()[s.email]) { Y.comptes()[s.email].synchro = false; await oublierSecret(s.email); } if (s) { s.mode = "local"; S.app.session = s; } clearInterval(Y._iv); await S.saveApp();
  };
  // ---------- suppression du compte en ligne par son titulaire (exigence Google Play) ----------
  // Supprime le compte (e-mail, mot de passe) et ses dossiers en ligne ; les dossiers de CET appareil sont conservés, en local.
  Y.supprimerCompte = async (confirmation) => {
    if (!Y.cloud()) throw new Error("La suppression en ligne n'est disponible qu'avec le service en ligne NexaCompta.");
    if (!navigator.onLine) throw new Error("Pas de connexion Internet : connectez cet appareil pour supprimer le compte en ligne.");
    if (!cfg().token) throw new Error("Connectez-vous d'abord à votre compte en ligne.");
    if (cfg().exp && Date.now() > cfg().exp - 60000) await SupaB.rafraichir();
    const { r, j } = await appel(C.supabaseUrl + "/functions/v1/compte", { method: "POST", headers: SupaB.h(true), body: JSON.stringify({ action: "supprimer", confirmation: String(confirmation || "").trim().toLowerCase() }) });
    if (!r.ok) throw new Error((j && j.erreur) || (r.status === 404 ? "Le service de suppression n'est pas encore activé sur le serveur." : SupaB.erreur(j, r)));
    for (const id of Object.keys(S.app.dossiers || {})) S.app.dossiers[id].partage = false;
    await Y.desactiverEnLigne(); return j;
  };
  // ---------- compte créé hors ligne (ou en attente de confirmation) : création en ligne automatique ----------
  // Le mot de passe est gardé chiffré sur cet appareil (clé WebCrypto non exportable) uniquement jusqu'à la mise en ligne du compte.
  const cleCoffre = async () => { if (!(window.crypto && crypto.subtle)) return null; let k = await S.lireCle("coffre"); if (!k) { k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); await S.ecrireCle("coffre", k); } return k; };
  // petit coffre local (clé AES non exportable de ce poste) : mot de passe des copies automatiques protégées
  Y.coffreGarder = async (nom, texte) => { const k = await cleCoffre(); if (!k) throw new Error("Ce navigateur ne permet pas de garder un secret chiffré."); if (texte == null) return S.ecrireCle("coffre_" + nom, null); const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(texte)); await S.ecrireCle("coffre_" + nom, { iv, ct }); };
  Y.coffreLire = async (nom) => { try { const x = await S.lireCle("coffre_" + nom), k = x && await cleCoffre(); if (!k) return null; return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv }, k, x.ct)); } catch (e) { return null; } };
  const garderSecret = async (email, mdp) => {
    Y._mdp = Y._mdp || {}; Y._mdp[email] = mdp; const c = Y.comptes()[email]; if (c) c.attenteEnLigne = true;
    try { const k = await cleCoffre(); if (k) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(mdp)); await S.ecrireCle("attente_" + email, { iv, ct }); } } catch (e) {}
    await S.saveApp(); Y.planifier();
  };
  const lireSecret = async (email) => { if (Y._mdp && Y._mdp[email]) return Y._mdp[email]; try { const x = await S.lireCle("attente_" + email), k = x && await cleCoffre(); if (!k) return null; return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv }, k, x.ct)); } catch (e) { return null; } };
  const oublierSecret = async (email) => { if (Y._mdp) delete Y._mdp[email]; try { await S.ecrireCle("attente_" + email, null); } catch (e) {} const c = Y.comptes()[email]; if (c) delete c.attenteEnLigne; };
  Y.compteEnAttente = () => { const s = S.session; const c = s && s.compte && Y.comptes()[s.email]; return !!(c && c.attenteEnLigne && c.synchro !== false && !Y.actif()); };
  Y.etatAttente = () => { const s = S.session; const c = s && Y.comptes()[s.email]; return c ? (c.erreurEnLigne || (c.aConfirmer ? "confirmer" : "")) : ""; };
  // essaie de créer / ouvrir le compte en ligne sans rien demander ; renvoie true quand c'est fait
  Y.finaliserEnLigne = async () => {
    if (Y._fin || !Y.compteEnAttente() || !enLigneDispo()) return false; const s = S.session, c = Y.comptes()[s.email];
    const mdp = await lireSecret(s.email); if (!mdp) return false;
    Y._fin = true;
    try {
      await relier(s.email, mdp, c.nom, !c.aConfirmer, "", { silencieux: true });
      Object.assign(c, { enLigne: true, synchro: true }); delete c.erreurEnLigne; await oublierSecret(s.email);
      s.mode = "cloud"; S.app.session = s; await S.saveApp(); if (window.ESSAI) ESSAI.serveur();
      U.toast("Votre compte est maintenant en ligne : vos dossiers seront sauvegardés et accessibles sur vos autres appareils.");
      if (S.cur) { Y.demarrer(); APP.refresh(); } else if (window.APP && APP.ecranDossiers && !document.querySelector(".modal")) APP.ecranDossiers();
      return true;
    } catch (e) {
      if (e.code === "invalide") { c.erreurEnLigne = "Un compte en ligne existe déjà avec cette adresse et un autre mot de passe : utilisez « Activer maintenant » avec le mot de passe du compte en ligne."; await oublierSecret(s.email); }
      await S.saveApp(); if (window.APP && APP.majSync) APP.majSync(); return false;
    } finally { Y._fin = false; }
  };
  Y.planifier = () => {
    if (!Y._planif) { Y._planif = true; window.addEventListener("online", () => Y.finaliserEnLigne()); setInterval(() => { if (Y.compteEnAttente()) Y.finaliserEnLigne(); }, 20000); }
    setTimeout(() => Y.finaliserEnLigne(), 1500);
  };
  Y.confirmerParCode = async (email) => { const mdp = await lireSecret(email); if (!mdp) { U.toast("Reconnectez-vous avec votre mot de passe pour terminer.", "info"); return false; } return Y.confirmerEmail(email, mdp); };
  Y.aActiver = () => { const s = S.session; const c = s && Y.comptes()[s.email]; return !!(c && c.synchro && !Y.actif()); };
  // met en ligne automatiquement les dossiers de ce compte quand la sauvegarde est activée
  Y.auto = async () => {
    const D = S.cur; if (!D || !Y.actifDonnees() || !navigator.onLine) return; const m = S.app.dossiers[D.id] || {};
    if (Y.partageActif(m) || m.autoRefus || !["Propriétaire", "Administrateur"].includes(APP.role())) return;
    if (m.compte && m.compte !== (Y.donneesServeur() ? IC().email : cfg().email)) return;
    try { await Y.partager(); U.toast(Y.donneesServeur() ? "Dossier enregistré sur le serveur interne : il est disponible sur les autres postes de l'entreprise." : "Dossier sauvegardé en ligne : il est disponible sur vos autres postes."); APP.refresh(); } catch (e) { Y.erreur = e.message; APP.majSync(); }
  };

  // mise en ligne d'un dossier local : envoi d'un instantané complet
  Y.partager = async () => {
    const D = S.cur; if (Y.donneesLocales()) throw new Error(Y.MSG_LOCAL);
    const srv = Y.donneesServeur();
    if (srv && !Y.optionServeur()) throw new Error(Y.MSG_OPTION);
    if (srv && !Y.interneActif()) throw new Error("Connectez ce poste au serveur interne (Paramètres › Synchronisation).");
    if (!srv && !Y.connecte()) throw new Error("Connectez-vous d'abord à votre compte en ligne.");
    const me = srv ? IC().email : cfg().email;
    if (!Object.values(D.users).some(u => !u._del && u.email === me)) { const owner = Object.values(D.users).find(u => u.role === "Propriétaire" && !u._del); if (owner && owner.email === "local") S.del("users", owner.id); S.put("users", { id: me, email: me, nom: S.session.nom, role: "Propriétaire", actif: true }, { silent: true }); }
    const j = await Bd().creerDossier({ id: D.id, nom: D.nom, pays: D.pays, ref: D.ref, device: S.app.device.id });
    if (!srv && D.pays === "BJ" && D.ifu) await Y.ifuReserver(D.id, D.ifu); // refus si l'IFU appartient déjà à une autre entreprise
    const deja = S.oplog.length;
    const ops = [{ col: "meta", id: "meta", rec: Object.fromEntries([["id", "meta"], ["_u", Date.now()], ...S.META_KEYS.map(k => [k, D[k]])]), dev: S.app.device.id, dos: D.id }];
    for (const c of S.COLS) for (const id in D[c]) ops.push({ col: c, id, rec: D[c][id], dev: S.app.device.id, dos: D.id });
    for (let i = 0; i < ops.length; i += 800) await Bd().sync({ dossier: D.id, cursor: 0, ops: ops.slice(i, i + 800), device: S.app.device.id, pushOnly: true });
    if (S.cur === D) S.oplog.splice(0, deja); // les saisies faites pendant l'envoi restent à envoyer
    Object.assign(S.app.dossiers[D.id], { partage: true, cible: srv ? "serveur" : "ligne", codePoste: j.codePoste, cursor: 0 }); await S.saveApp(); if (S.cur !== D) return; S.dirty = true; await S.flush();
    await Y.synchroniser(true);
  };

  Y.synchroniser = async (force) => {
    const D = S.cur; if (!D || Y.enCours || !Y.cible()) return; const m = S.app.dossiers[D.id]; if (!m || !Y.partageActif(m) || !Y.actifDonnees()) return;
    if (!navigator.onLine && !force) return;
    Y.enCours = true;
    // l'utilisateur peut changer d'entreprise pendant un échange : on s'arrête alors sans rien envoyer ni retirer. Les modifications
    // restent dans le journal de LEUR dossier et repartent à sa prochaine ouverture (jamais dans celui qui vient d'être ouvert).
    const memeDossier = () => S.cur === D;
    // n'envoyer que ce que le rôle autorise (sinon le serveur refuserait tout le lot)
    const role = APP.role();
    if (role === "Auditeur") S.oplog = [];
    else if (!["Propriétaire", "Administrateur"].includes(role)) S.oplog = S.oplog.filter(o => o.col !== "users");
    try {
      let recu = 0;
      if (S.oplog.some(o => o.dos && o.dos !== D.id)) { const J = await S.ecarterEtrangers(D.id, S.oplog.slice()); if (!memeDossier()) return; S.oplog = J; S.dirty = true; }
      do {
        const lot = S.oplog.slice(0, 500);
        const j = await Bd().sync({ dossier: D.id, cursor: m.cursor || 0, ops: lot, device: S.app.device.id });
        if (!memeDossier()) return;
        if (j && j.refuses && window.UI) window.UI.toast(j.refuses + " modification(s) refusée(s) par le serveur : votre rôle (" + (j.role || "?") + ") ne permet pas de les enregistrer dans ce dossier.", "err");
        S.oplog.splice(0, lot.length);
        if (j.ops && j.ops.length) { const c = S.appliquerDistant(D, j.ops); recu += j.ops.filter(o => o.dev !== S.app.device.id).length; if (c.length) Y.conflits = Y.conflits.concat(c).slice(-50); }
        if (j && j.role && m.roleServeur !== j.role) { m.roleServeur = j.role; if (window.APP && APP.majEntete) setTimeout(() => APP.majEntete(), 0); } // 3.37 : rôle d'expert-comptable du cabinet
        m.cursor = j.cursor; if (j.membre === false) throw new Error((await Y.logicielSuspendu()) ? "Votre accès au logiciel NexaCompta est suspendu par l'éditeur : la synchronisation est arrêtée. Vos données restent sur cet appareil." : "Vous n'avez plus accès à ce dossier.");
        if (!j.plus && !S.oplog.length) break;
      } while (true);
      m.derniereSynchro = new Date().toISOString(); Y.erreur = ""; S.dirty = true; await S.flush(); await S.saveApp(); // les données d'abord, le repère de synchronisation ensuite
      if (!memeDossier()) return;
      if (recu) m.activiteAutres = Date.now();
      setTimeout(() => Y.verifierCoherence(D).catch(() => {}), 1500);
      if (window.CABINET) setTimeout(() => { CABINET.publierResume(D).catch(() => {}); CABINET.mes().catch(() => {}); }, 3000); // résumé du dossier pour le portefeuille du cabinet
      if (recu && !document.querySelector(".modal") && !location.hash.startsWith("#/sai")) { U.majDatalists(); APP.refresh(); }
      else APP.majSync();
    } catch (e) { Y.erreur = e.message; APP.majSync(); if (force) throw e; }
    finally { Y.enCours = false; }
  };

  setInterval(() => { try { Y.synchroniserJustifs(); } catch (e) {} }, 120000);
  setInterval(() => { try { Y.controlerConnexions(); } catch (e) {} }, 30 * 60000);
  Y.demarrer = () => { setTimeout(() => Y.catalogue(), 2500); setTimeout(() => window.ACCES && ACCES.declarer().catch(e => console.warn("Déclaration du PC", e.message)), 6000); setTimeout(() => window.ACCES && ACCES.suivreCle && ACCES.suivreCle(), 9000); setTimeout(() => Y.synchroniserJustifs(), 4000); setTimeout(() => Y.controlerConnexions(), 7000); if (!Y._aid) { Y._aid = true; setTimeout(() => window.PAGES && PAGES.aidNouveau && PAGES.aidNouveau(), 9000); setInterval(() => PAGES.aidNouveau && PAGES.aidNouveau(), 30 * 60000); } Y.planifier(); Y.licenceDuCompte().then(ok => { if (ok) { U.toast("Licence " + ((S.app.licence || {}).payload || {}).offre + " activée sur cet appareil."); APP.refresh(); } });
    // rythme adaptatif : toutes les 10 s quand d'autres postes travaillent sur le dossier, 30 s sinon, rien quand la fenêtre est cachée
    clearInterval(Y._iv); Y._tic = 0; Y._iv = setInterval(() => { Y._tic++; const m = S.cur && S.app.dossiers[S.cur.id] || {}; const actif = m.activiteAutres && Date.now() - m.activiteAutres < 5 * 60000;
      if (typeof document !== "undefined" && document.hidden) return; if (actif || Y._tic % 3 === 0) Y.synchroniser(); }, 10000);
    if (!Y._visible && typeof document !== "undefined") { Y._visible = true; document.addEventListener("visibilitychange", () => { if (!document.hidden) Y.synchroniser(); }); }
    Y.auto().then(() => Y.synchroniser()); if (!Y._enLigneEcoute) { Y._enLigneEcoute = true; window.addEventListener("online", () => Y.auto().then(() => Y.synchroniser())); }
    S.listeners.push(() => { clearTimeout(Y._deb); Y._deb = setTimeout(() => Y.synchroniser(), 4000); });
    if (S.app.achatEnCours && navigator.onLine && Y.cloud()) Y.verifierAchat().then(j => { if (j && j.statut === "approved") { U.toast("Paiement confirmé : licence " + j.offre + " activée."); APP.refresh(); } }).catch(() => {});
    if (S.app.licence && navigator.onLine) { const l = S.app.licence; if (!l.verifieLe || E.days(l.verifieLe.slice(0, 10), E.today()) >= 7) Y.revaliderLicence().catch(() => {}); }
  };

  // récupérer un dossier en ligne sur ce poste
  // ---------- cohérence avec le serveur : les mêmes informations sur tous les postes ----------
  // Empreinte du dossier : chaque enregistrement (collection, identifiant, heure de version), trié, puis SHA-256. Le serveur
  // calcule la même. Si elles diffèrent alors que tout est synchronisé, le poste recharge le dossier depuis le serveur, qui
  // fait foi (modification refusée, version écrasée, interruption pendant un envoi…).
  Y.empreinteLocale = async (D) => {
    const L = []; for (const c of S.COLS) for (const [id, r] of Object.entries(D[c] || {})) if (r) L.push([c, id, String(Math.trunc(+r._u || 0))]);
    L.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
    const txt = L.map(x => x.join("/")).join("\n"); const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
    return { n: L.length, h: [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, "0")).join("") };
  };
  Y.reparer = async (D) => {
    const D2 = { id: D.id, nom: D.nom, _u: 0 }; S.COLS.forEach(c => D2[c] = {});
    let cursor = 0; do { const r = await Bd().sync({ dossier: D.id, cursor, ops: [], device: "__verification__" }); S.appliquerDistant(D2, r.ops.map(o => ({ ...o, dev: "__distant__" })), []); cursor = r.cursor; if (!r.plus) break; } while (true);
    if (!D2.exoDebut) throw new Error("Dossier incomplet sur le serveur : réparation annulée.");
    if (S.cur !== D || S.oplog.length) return false; // une saisie a eu lieu pendant le rechargement : on réessaiera
    // saisies de ce poste que le serveur n'a pas acceptées (période verrouillée entre-temps, droits retirés…) : elles ne
    // disparaissent pas sans trace, elles sont mises de côté pour être revues ou ressaisies
    const rejets = []; for (const c of S.COLS) for (const [id, r] of Object.entries(D[c] || {})) { if (!r || r._del) continue; const sv = D2[c][id]; if (!sv || (+r._u || 0) > (+sv._u || 0)) rejets.push({ col: c, id, rec: r, serveur: sv || null, le: new Date().toISOString() }); }
    if (rejets.length) { const k = "rejets_" + D.id; const anc = (await S.rawGet("app", k)) || []; await S.rawPut("app", k, anc.concat(rejets).slice(-500)); Y.nbRejets = (anc.length + rejets.length); } S.META_KEYS.forEach(k => { if (k in D2) D[k] = D2[k]; }); D._u = D2._u; D.__rev = (D.__rev || 0) + 1;
    const m = S.app.dossiers[D.id]; S.dirty = true; await S.flush(); m.cursor = cursor; await S.saveApp(); return true;
  };
  Y.verifierCoherence = async (D, force) => {
    const m = S.app.dossiers[D.id] || {}; if (S.cur !== D || !Y.partageActif(m) || !Y.donneesEnLigne() || S.oplog.length || !navigator.onLine) return null; // contrôle d'empreinte : service en ligne seulement
    if (!force && m.derniereVerif && Date.now() - m.derniereVerif < 10 * 60000) return null;
    let srv; try { srv = await B().empreinte(D.id); } catch (e) { return null; } // serveur pas encore à jour (migration) : sans effet
    m.derniereVerif = Date.now();
    if (!srv || +srv.seq > +(m.cursor || 0)) { await S.saveApp(); return null; } // d'autres modifications arrivent : la prochaine synchronisation vérifiera
    const loc = await Y.empreinteLocale(D); if (S.cur !== D) return null;
    if (loc.n === +srv.n && loc.h === srv.h) { m.coherent = new Date().toISOString(); await S.saveApp(); return true; }
    const ok = await Y.reparer(D); if (ok) { m.repare = new Date().toISOString(); await S.saveApp(); U.toast("Dossier remis à jour depuis le serveur : ce poste a maintenant exactement les mêmes informations que les autres." + (Y.nbRejets ? " Des saisies non acceptées par le serveur sont à revoir dans Paramètres › Synchronisation." : ""), "info"); APP.refresh(); }
    return false;
  };
  Y.rejets = async (id) => (await S.rawGet("app", "rejets_" + id)) || [];
  Y.majRejets = async (id, L) => S.rawPut("app", "rejets_" + id, L);
  Y.enLigneNonLocaux = async () => { if (!Y.actifDonnees() || !navigator.onLine) return []; try { return (await Bd().mesDossiers()).filter(x => !S.app.dossiers[x.id]); } catch (e) { return []; } };
  Y.telecharger = async (info) => {
    {
      const D = { id: info.id, nom: info.nom, _u: 0 }; S.COLS.forEach(c => D[c] = {});
      const jj = await Bd().creerDossier({ id: info.id, rejoindre: true, device: S.app.device.id });
      let cursor = 0; do { const r = await Bd().sync({ dossier: info.id, cursor, ops: [], device: "__nouveau__" }); S.appliquerDistant(D, r.ops.map(o => ({ ...o, dev: "__distant__" })), []); cursor = r.cursor; if (!r.plus) break; } while (true);
      if (!D.exoDebut) throw new Error("Dossier incomplet sur le serveur.");
      await S.rawPut("dossiers", D.id, D); await S.rawPut("oplog", D.id, []);
      S.app.dossiers[D.id] = { id: D.id, nom: D.nom, pays: D.pays, ref: D.ref, devise: D.devise, exo: D.exoDebut.slice(0, 4), creeLe: E.today(), ouvertLe: new Date().toISOString(), partage: true, cible: Y.cible() || "ligne", codePoste: jj.codePoste, cursor, ...(info.role ? { roleServeur: info.role } : {}), ...(S.proprio() ? { compte: S.proprio() } : {}) };
      await S.saveApp(); U.toast("Dossier « " + D.nom + " » récupéré."); APP._attentes.clear(); APP.ouvrirDossier(D.id);
    }
  };

  // ---------- licence ----------
  const garderLicence = async (j) => {
    const lic = { payload: j.payload, sig: j.sig, pub: j.pub, verifieLe: new Date().toISOString() };
    const ok = await LICENCE.verifierSignature(lic);
    if (ok === false) throw new Error("Signature de licence invalide.");
    if (j.payload.poste !== S.app.device.id) throw new Error("Licence émise pour un autre poste.");
    S.app.licence = lic; await S.saveApp();
  };
  // licence de l'e-mail du compte (achetée ou créée par l'administrateur) : activée automatiquement sur cet appareil
  Y.licenceDuCompte = async () => {
    if (!Y.cloud() || !cfg().token || !navigator.onLine || !S.session || !S.session.compte) return false;
    const l = S.app.licence; if (l && l.payload && l.payload.email === S.session.email && (!l.payload.exp || l.payload.exp >= E.today())) return false;
    try { if (cfg().exp && Date.now() > cfg().exp - 60000) await SupaB.rafraichir();
      const j = await SupaB.fonction("licence", { action: "compte", poste: S.app.device.id, nomPoste: S.app.device.nom }, true);
      if (j && j.payload) { await garderLicence(j); return true; } } catch (e) { console.warn("Licence du compte", e.message); }
    return false;
  };
  // licence vendue à l'installation par l'éditeur (« déjà payé ») : la clé USB signe la vente, le serveur crée la licence du compte connecté
  Y.vendreInstallation = async (o) => {
    const pont = window.nexaNatif && nexaNatif.acces; if (!pont || !pont.vente) throw new Error("La vente à l'installation se fait sur le PC du client, avec la clé USB de l'éditeur.");
    if (!navigator.onLine) throw new Error("Connectez ce PC à Internet pour enregistrer la licence.");
    if (!Y.cloud() || !cfg().token || !S.session || cfg().email !== S.session.email) throw new Error("Le compte du client n'est pas encore connecté en ligne : confirmez son adresse e-mail (code reçu par e-mail), puis recommencez dans Paramètres › Licence.");
    let vente; try { vente = await pont.vente({ code: o.code, email: S.session.email, offre: o.offre, serveur: o.serveur === true, montant: o.montant, reference: o.reference }); }
    catch (e) { throw new Error(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")); }
    if (cfg().exp && Date.now() > cfg().exp - 60000) await SupaB.rafraichir();
    const j = await SupaB.fonction("licence", { action: "vente", vente }, true);
    if (!j || j.refuse || !j.cle) throw new Error((j && j.motif) || "Vente refusée par le serveur.");
    if (S.app.licence && S.app.licence.payload && S.app.licence.payload.email !== S.session.email) S.app.licence = null;
    await Y.licenceDuCompte(); return j;
  };
  // catalogue des prestations : droit du compte et modifications de l'administrateur (gardés pour le travail hors ligne)
  Y.catalogue = async () => {
    const appl = () => { const c = S.app.catalogue || {}; if (window.PRESTATIONS) PRESTATIONS.appliquer(S.session && c.email === S.session.email ? c.items || [] : []); };
    appl(); if (!Y.cloud() || !cfg().token || !navigator.onLine || !S.session || !S.session.compte) return;
    try { if (cfg().exp && Date.now() > cfg().exp - 60000) await SupaB.rafraichir();
      const j = await SupaB.fonction("licence", { action: "catalogue" }, true);
      if (j && typeof j.droit === "boolean") { S.app.catalogue = { droit: j.droit, items: j.droit && Array.isArray(j.catalogue) ? j.catalogue : [], le: new Date().toISOString(), email: S.session.email }; await S.saveApp(); appl(); if (window.APP && APP.majEntete) APP.majEntete(); } }
    catch (e) { console.warn("Catalogue", e.message); }
  };
  // appareils de ma licence ; avec un identifiant : libère celui-ci (et lui seul)
  // PC et téléphones autorisés (js/acces.js)
  Y.installation = async (action, data = {}) => { if (cfg().exp && Date.now() > cfg().exp - 60000) await SupaB.rafraichir(); return SupaB.fonction("licence", { action, ...data }, true); };
  Y.appareils = async (poste) => { if (cfg().exp && Date.now() > cfg().exp - 60000) await SupaB.rafraichir(); return SupaB.fonction("licence", poste ? { action: "liberer_appareil", poste } : { action: "appareils" }, true); };
  Y.assistance = async (action, b = {}) => { if (cfg().exp && Date.now() > cfg().exp - 60000) await SupaB.rafraichir(); return SupaB.fonction("compte", { action, ...b }, true); };
  Y.activerLicence = async (url, email, cle) => { const j = await B().licence("activer", { email: email.toLowerCase().trim(), cle: cle.trim().toUpperCase(), poste: S.app.device.id, nomPoste: S.app.device.nom }, url); if (!Y.cloud()) S.app.licenceUrl = url; await garderLicence(j); };
  Y.revaliderLicence = async () => { const l = S.app.licence; if (!l) throw new Error("Aucune licence."); let j; try { j = await B().licence("verifier", { cle: l.payload.cle, poste: S.app.device.id }, S.app.licenceUrl || S.app.sync.url); } catch (e) { if (/révoquée|inconnu|expirée/i.test(e.message)) { S.app.licence = null; await S.saveApp(); if (window.APP) APP.refresh(); } throw e; } await garderLicence(j); };

  // analyse en ligne d'une pièce scannée (compte connecté requis)
  Y.analyserPiece = async (b) => { if (!Y.lectureEnLigne()) throw new Error(Y.MSG_LECTURE); if (!Y.cloud() || !cfg().token || !S.session || !S.session.compte) return null; if (cfg().exp && Date.now() > cfg().exp - 60000) { try { await SupaB.rafraichir(); } catch (e) {} } return SupaB.fonction("scan", b, true); };
  // ----- pièces justificatives en ligne (stockage privé « justificatifs », <dossier>/<pièce>, sans suppression) -----
  // où vont les pièces jointes d'un dossier : service en ligne, serveur interne, ou nulle part (poste « local »)
  const cibleJ = (dossier) => { const m = S.app.dossiers[dossier] || {}; if (!Y.partageActif(m) || !navigator.onLine) return ""; if (Y.donneesServeur()) return Y.interneActif() ? "serveur" : ""; return enLigne(dossier) ? "ligne" : ""; };
  const enLigne = (dossier) => { const m = S.app.dossiers[dossier] || {}; return !!(m.partage && Y.donneesEnLigne() && Y.cloud() && cfg() && cfg().token && navigator.onLine); };
  const urlJ = (dossier, piece) => C.supabaseUrl + "/storage/v1/object/justificatifs/" + encodeURIComponent(dossier) + "/" + encodeURIComponent(piece);
  const jeton = async () => { if (cfg().exp && Date.now() > cfg().exp - 60000) { try { await SupaB.rafraichir(); } catch (e) {} } return { apikey: C.supabaseKey, Authorization: "Bearer " + cfg().token }; };
  Y.envoyerJustif = async (dossier, piece, dataUrl) => {
    const cj = cibleJ(dossier); if (!cj) return false;
    if (cj === "serveur") { await InterneB.req("/api/justif/deposer", { dossier, piece, data: dataUrl }); return true; } const blob = await (await fetch(dataUrl)).blob();
    const r = await fetch(urlJ(dossier, piece), { method: "POST", headers: { ...(await jeton()), "Content-Type": blob.type || "application/octet-stream", "x-upsert": "false" }, body: blob });
    if (r.ok) return true; const t = await r.text().catch(() => ""); if (r.status === 409 || /exist/i.test(t)) return true; // déjà déposée (une pièce ne se remplace pas)
    throw new Error("Dépôt de la pièce justificative refusé (" + r.status + ").");
  };
  Y.lireJustif = async (dossier, piece) => {
    const cj = cibleJ(dossier); if (!cj) return null;
    if (cj === "serveur") { try { return (await InterneB.req("/api/justif/lire", { dossier, piece })).data || null; } catch (e) { return null; } } const r = await fetch(C.supabaseUrl + "/storage/v1/object/authenticated/justificatifs/" + encodeURIComponent(dossier) + "/" + encodeURIComponent(piece), { headers: await jeton() });
    if (!r.ok) return null; const b = await r.blob(); return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
  };
  Y.listeJustifs = async (dossier) => {
    const cj = cibleJ(dossier); if (!cj) return null;
    if (cj === "serveur") { try { return (await InterneB.req("/api/justif/liste", { dossier })).pieces || []; } catch (e) { return null; } } const r = await fetch(C.supabaseUrl + "/storage/v1/object/list/justificatifs", { method: "POST", headers: { ...(await jeton()), "Content-Type": "application/json" }, body: JSON.stringify({ prefix: dossier + "/", limit: 10000, offset: 0 }) });
    if (!r.ok) return null; const j = await r.json().catch(() => []); return (Array.isArray(j) ? j : []).map(x => x.name).filter(Boolean);
  };
  // envoie les pièces jointes sur l'appareil qui ne sont pas encore en ligne, et apprend celles déposées depuis d'autres postes
  Y.synchroniserJustifs = async () => {
    const D = S.cur; if (!D || !cibleJ(D.id) || Y._justifsEnCours) return; Y._justifsEnCours = true;
    try { const idx = await S.indexJustifs(D.id); let n = 0;
      for (const [pid, e] of Object.entries(idx)) if (!e.enLigne) { const v = await S.lireCle("justif_" + pid); if (v && await Y.envoyerJustif(D.id, pid, v)) { e.enLigne = true; n++; } }
      const distants = await Y.listeJustifs(D.id); if (distants) for (const pid of distants) if (!idx[pid]) idx[pid] = { enLigne: true, distant: true };
      await S.ecrireIndexJustifs({ ...(await S.indexJustifs(D.id)), ...idx }, D.id); return n;
    } catch (e) { console.warn("justificatifs", e.message); } finally { Y._justifsEnCours = false; }
  };
  // existence d'une facture normalisée e-MECeF auprès du service public de la DGI (code MECeF/DGI + NIM) ; null si pas de compte en ligne
  // suite d'une lecture rapide : consultation des textes et écriture de l'IA, sans renvoyer la photo
  Y.consulterPiece = async (b) => { if (!Y.lectureEnLigne()) return null; if (!Y.cloud() || !cfg().token || !S.session || !S.session.compte) return null; if (cfg().exp && Date.now() > cfg().exp - 60000) { try { await SupaB.rafraichir(); } catch (e) {} } return SupaB.fonction("scan", { action: "consulter", ...b }, true); };
  Y.preciserPiece = async (b) => { if (!Y.lectureEnLigne()) throw new Error(Y.MSG_LECTURE); if (!Y.cloud() || !cfg().token || !S.session || !S.session.compte) return null; if (cfg().exp && Date.now() > cfg().exp - 60000) { try { await SupaB.rafraichir(); } catch (e) {} } return SupaB.fonction("scan", { action: "preciser", ...b }, true); };
  Y.verifierMecef = async (b) => { if (!Y.lectureEnLigne()) return null; if (!navigator.onLine || !Y.cloud() || !cfg().token || !S.session || !S.session.compte) return null; if (cfg().exp && Date.now() > cfg().exp - 60000) { try { await SupaB.rafraichir(); } catch (e) {} } return SupaB.fonction("scan", { action: "verifier_mecef", ...b }, true); };
  // portail des clients : appels aux fonctions nexa_portail_* du compte en ligne (dossier partagé en ligne)
  // 3.37 : fonctions de l'espace des cabinets (le serveur vérifie les droits de chaque appel)
  // 3.38 : mot de passe provisoire → nouveau mot de passe choisi par l'utilisateur (obligatoire), et marque retirée du compte
  Y.changerMdpProvisoire = async (j, ancien) => { const U = window.UI;
    for (;;) { const v = await U.modal({ title: "Choisissez votre mot de passe", sub: "Votre compte a été créé avec un mot de passe provisoire : remplacez-le par le vôtre pour continuer.", w: 480,
        fields: [{ k: "n1", l: "Nouveau mot de passe (8 caractères au moins, lettres et chiffres)", t: "pwd", req: 1, w: "full" }, { k: "n2", l: "Confirmez le mot de passe", t: "pwd", req: 1, w: "full" }], ok: "Enregistrer mon mot de passe",
        onSave: x => x.n1.length < 8 || !/[A-Za-z]/.test(x.n1) || !/\d/.test(x.n1) ? "8 caractères au moins, avec des lettres et des chiffres." : x.n1 !== x.n2 ? "Les deux mots de passe sont différents." : x.n1 === ancien ? "Choisissez un mot de passe différent du mot de passe provisoire." : x });
      if (!v) throw Object.assign(new Error("Connexion annulée : choisissez votre mot de passe pour utiliser NexaCompta."), { code: "provisoire" });
      const r = await fetch(C.supabaseUrl + "/auth/v1/user", { method: "PUT", headers: { apikey: C.supabaseKey, Authorization: "Bearer " + j.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ password: v.n1, data: { mdp_provisoire: false } }) });
      const jj = await r.json().catch(() => ({})); if (r.ok) { if (j.user) j.user.user_metadata = { ...(j.user.user_metadata || {}), mdp_provisoire: false }; U.toast("Mot de passe enregistré."); return true; }
      U.toast(SupaB.erreur(jj, r), "err"); } };
  // 3.38 : création du compte d'un utilisateur ajouté au dossier (propriétaire ou administrateur), via la fonction Edge « compte »
  Y.creerCompteUtilisateur = async (dossier, email, mdp) => { if (!Y.cloud() || !Y.connecte()) throw new Error("Connectez-vous à votre compte en ligne pour créer le compte de l'utilisateur.");
    if (cfg().exp && Date.now() > cfg().exp - 60000) await SupaB.rafraichir(); return SupaB.fonction("compte", { action: "creer_utilisateur", dossier, email, mdp }, true); };
  Y.cabinet = async (fn, args) => { if (!/^nexa_(cabinet_[a-z_]+|mes_cabinets|dossier_(confier|retirer_cabinet|cabinet)|resume_publier)$/.test(fn)) throw new Error("Fonction inconnue."); if (!Y.cloud() || !Y.connecte()) throw new Error("Connectez-vous à votre compte en ligne pour utiliser l'espace cabinet."); return SupaB.rpc(fn, args || {}); };
  Y.portail = async (fn, args) => { if (!/^nexa_portail_[a-z_]+$/.test(fn)) throw new Error("Fonction inconnue."); if (!Y.cloud() || !Y.connecte()) throw new Error("Connectez-vous à votre compte en ligne pour utiliser le portail des clients."); return SupaB.rpc(fn, args || {}); };
  Y.peutAnalyser = () => Y.lectureEnLigne() && !!(Y.cloud() && cfg().token && S.session && S.session.compte);
  // relais e-MECeF (API de la DGI du Bénin)
  Y.emecef = async (env, methode, chemin, corps, jeton) => {
    if (!navigator.onLine) { const x = new Error("Pas de connexion Internet."); x.horsLigne = true; throw x; }
    const { r, j } = await appel(C.supabaseUrl + "/functions/v1/emecef", { method: "POST", headers: { ...SupaB.h(false), "x-emecef-jeton": jeton }, body: JSON.stringify({ env, methode, chemin, corps }) });
    if (!r.ok) throw new Error((j && j.erreur) || "Relais e-MECeF indisponible (" + r.status + ").");
    return j;
  };
  window.SYNC = Y;
})();

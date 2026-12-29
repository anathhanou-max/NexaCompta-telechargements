/* NexaCompta — application : navigation, session, licence, droits */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI;
  const APP = { nom: "NexaCompta", version: (window.__NEXA_CHARGEUR && window.__NEXA_CHARGEUR.version) || "3.9.12", // version réellement chargée (installée ou mise à jour)
    slogan: "Comptabilité & gestion · avec ou sans Internet" };
  window.APP = APP;
  window.PAGES = window.PAGES || {};

  const I = {
    acc: "M3 12l9-9 9 9M5 10v10h14V10",
    cpt: "M4 6h16M4 12h16M4 18h10",
    com: "M3 6h18l-2 9H6zM8 20a1 1 0 100-2 1 1 0 000 2M17 20a1 1 0 100-2 1 1 0 000 2",
    ach: "M3 3h2l2.4 12.2a2 2 0 002 1.6h8.2a2 2 0 002-1.6L21 8H6M12 3v7M9 7l3 3 3-3",
    mag: "M3 9l2-5h14l2 5M4 9h16v11H4zM9 20v-6h6v6",
    tre: "M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18",
    ges: "M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7",
    prj: "M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6M9 11h.01M15 11h.01",
    fsc: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
    par: "M12 15a3 3 0 100-6 3 3 0 000 6M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-2.9 1.2V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-2.9-1.2l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00-1.2-2.9H3a2 2 0 110-4h.1a1.7 1.7 0 001.2-2.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 002.9-1.2V3a2 2 0 114 0v.1a1.7 1.7 0 002.9 1.2l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 001.2 2.9H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
  };
  // menus principaux et leurs sous-menus
  const GROUPES = [
    ["acc", "Tableau de bord", I.acc, null],
    // une entrée ["#", titre] ouvre une rubrique : les pages qui suivent s'y rangent (repliable)
    ["cpt", "Comptabilité", I.cpt, [["#", "Traitement"], ["scan", "Scanner une pièce"], ["qs", "Saisie rapide"], ["ecr", "Écritures"], ["bro", "Brouillons"], ["rep", "Opérations mensuelles"],
      ["#", "Consultation"], ["jrn", "Journaux"], ["gl", "Grand livre"], ["bal", "Balance"], ["edt", "Éditions"], ["txt", "Textes de référence"],
      ["#", "États et contrôles"], ["eta", "États financiers"], ["eqv", "Vérification des équilibres"], ["cso", "Consolidation"],
      ["#", "Fin d'exercice"], ["ran", "Reports à nouveau"], ["clo", "Clôture"], ["rev", "Révision et questions"],
      ["#", "Modules spécialisés"], ["pai", "Paie"], ["imm", "Immobilisations"], ["ana", "Comptabilité analytique"], ["bud", "Budget annuel"]]],
    ["gven", "Ventes", I.com, [["pos", "Vente au comptoir"], ["cse", "Sessions de comptoir"], ["vnn", "Ventes à normaliser"], ["ven", "Factures de vente"], ["vcc", "Commandes clients"], ["pcl", "Portail clients"], ["ctd", "Tableau de bord commercial"], ["tkt", "Anciens tickets de caisse"], ["cmd", "Anciennes commandes et acomptes"]]],
    ["gach", "Achats", I.ach, [["acf", "Commandes fournisseurs"], ["ach", "Factures fournisseurs"]]],
    ["gmag", "Magasin", I.mag, [["stk", "Articles et stock"], ["mag", "Magasins et transferts"], ["inv", "Inventaires"]]],
    ["tre", "Trésorerie", I.tre, [["reg", "Règlements"], ["bnq", "Banque et rapprochement"]]],
    ["ges", "Gestion", I.ges, [["cli", "Clients"], ["frn", "Fournisseurs"], ["fne", "Factures normalisées (e-MECeF)"]]],
    ["prj", "Projets", I.prj, [["prj", "Projets et budgets"], ["pbl", "Bailleurs"], ["pbu", "Suivi budgétaire"], ["pdp", "Dépenses imputées"], ["pfo", "Fonds reçus"]]],
    ["fsc", "Fiscalité", I.fsc, [["dec", "Déclarations fiscales"], ["ait", "Autres impôts et taxes"], ["isc", "Résultat fiscal et IS"], ["lia", "Liasse fiscale"], ["pst", "Postes des états financiers"], ["fis", "Taxes et barèmes"]]],
    ["par", "Paramètres", I.par, [["par", "Société et licence"], ["cmc", "Activité commerciale"], ["pln", "Plan comptable"], ["syn", "Synchronisation"], ["tel", "Mon téléphone"], ["prs", "Catalogue des prestations"], ["dgi", "Liaison DGI"], ["cab", "Cabinet comptable"], ["cor", "Corbeille"]]],
    // 3.37 : espace des cabinets comptables (visible pour les membres d'un cabinet)
    ["gcab", "Cabinet", I.ges, [["cpf", "Portefeuille"], ["cec", "Échéancier fiscal"], ["cmi", "Missions et honoraires"], ["ctp", "Temps passés"], ["ceq", "Équipe du cabinet"]]],
    ["aid", "Assistance", "M12 21a9 9 0 1 0-8-4.9L3 21l4.9-1A9 9 0 0 0 12 21zM9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4M12 16.2v.1", null],
  ];
  const MENU = []; GROUPES.forEach(g => g[3] ? g[3].forEach(s => s[0] !== "#" && MENU.push([s[0], s[1], g[2]])) : MENU.push([g[0], g[1], g[2]]));
  APP.GROUPES = GROUPES;
  // groupes du menu : ceux du logiciel, plus l'espace métier du type d'entreprise (clinique, ONG, école…) juste après le tableau de bord
  const groupes = () => window.METIER ? METIER.groupes(GROUPES) : GROUPES;
  APP.MENU = MENU;
  APP.GROUPES = GROUPES;

  APP.marque = (grand, sous) => `<div class="brand ${grand ? "big" : ""}"><img src="icons/logo-mark.svg" alt="NexaCompta"><div><b>Nexa<span>Compta</span></b><small>${sous || ""}</small></div></div>`;
  APP.estAdmin = () => (window.NEXA_CONFIG && NEXA_CONFIG.adminEmails || []).some(email => String(email).trim().toLowerCase() === String(S.session && S.session.email || "").trim().toLowerCase());

  // ---------- droits ----------
  const ROLES = ["Propriétaire", "Administrateur", "Comptable", "Aide-comptable", "Responsable de magasin", "Caissier", "Vendeur", "Magasinier", "Gestionnaire paie", "Responsable projets", "Auditeur"];
  APP.ROLES = ROLES;
  const DROITS = {
    "Propriétaire": "*", "Administrateur": "*",
    "Comptable": ["acc", "rev", "cab", "prs", "rep", "cor", "txt", "scan", "fne", "qs", "ecr", "eqv", "isc", "pst", "cso", "bro", "jrn", "rap", "gl", "bal", "edt", "eta", "ven", "ach", "reg", "bnq", "stk", "imm", "tie", "pln", "fis", "clo", "ran", "syn", "par", "sai", "prj", "pbl", "pbu", "pdp", "pfo", "dec", "ait", "lia", "ana", "bud", "pos", "vcc", "acf", "mag", "cmc", "cse", "ctd"],
    "Aide-comptable": ["acc", "rev", "prs", "txt", "scan", "qs", "ecr", "eqv", "bro", "jrn", "gl", "bal", "edt", "ven", "ach", "reg", "stk", "tie", "syn", "sai", "pbu", "pdp", "pos", "vcc", "acf", "mag"],
    "Responsable projets": ["acc", "txt", "prj", "pbl", "pbu", "pdp", "pfo", "gl", "syn", "bud", "ana"],
    "Caissier": ["acc", "txt", "scan", "fne", "qs", "ven", "reg", "bnq", "rap", "tie", "syn", "pos", "cse"],
    "Responsable de magasin": ["acc", "txt", "scan", "fne", "qs", "ven", "reg", "tie", "syn", "stk", "pos", "vcc", "acf", "mag", "cse", "ctd"],
    "Vendeur": ["acc", "txt", "tie", "syn", "stk", "pos", "vcc"],
    "Magasinier": ["acc", "txt", "syn", "stk", "mag", "vcc", "acf"],
    "Gestionnaire paie": ["acc", "txt", "pai", "tie", "syn", "dec"],
    // 3.37 : cabinet comptable affecté au dossier (rôle donné par le serveur) : comptabilité, fiscalité, paie, clôture, révision ;
    // ventes, achats, caisse, stock et règlements en consultation seulement
    "Expert-comptable": ["acc", "txt", "scan", "qs", "ecr", "bro", "rep", "jrn", "gl", "bal", "edt", "eta", "eqv", "cso", "ran", "clo", "rev", "pai", "imm", "ana", "bud", "dec", "ait", "isc", "lia", "pst", "fis", "pln", "fne", "reg", "bnq", "rap", "ven", "ach", "vnn", "cse", "vcc", "acf", "stk", "inv", "tie", "cli", "frn", "prj", "pbu", "pdp", "syn", "cab"],
    "Auditeur": ["acc", "prs", "rep", "txt", "fne", "ecr", "eqv", "isc", "pst", "jrn", "rap", "gl", "bal", "edt", "eta", "ven", "ach", "reg", "bnq", "stk", "pai", "imm", "tie", "pln", "fis", "par", "prj", "pbl", "pbu", "pdp", "pfo", "dec", "ait", "lia", "ran", "ana", "bud", "vcc", "acf", "mag", "cse", "ctd"],
  };
  APP.DROITS = DROITS;
  APP.role = () => { const d = S.cur; const s = S.session || {}; const u = d && d.users && (d.users[s.email] || (s.email === "local" ? Object.values(d.users).find(x => x.role === "Propriétaire") : null)); if (u && !u._del && u.role) return u.role; if (s.email === "local") return "Propriétaire";
    // 3.37 : membre d'un cabinet à qui l'entreprise a confié le dossier : rôle renvoyé par le serveur (il n'est pas un utilisateur de l'entreprise)
    const m = d && S.app && S.app.dossiers && S.app.dossiers[d.id]; return m && m.roleServeur === "Expert-comptable" ? "Expert-comptable" : "Auditeur"; };
  // pages de la 3.26 : mêmes droits que la page dont elles viennent ; anciens tickets visibles seulement s'il y en a
  const ALIAS = { cli: "tie", frn: "tie", inv: "stk", pcl: "vcc", vnn: "cse" };
  const ancien = type => !!(S.cur && Object.values(S.cur.opsmetier || {}).some(o => o && !o._del && o.type === type));
  APP.peut = page => { if ((page === "tkt" || page === "cmd") && !(window.PAGES && PAGES[page] && ancien(page))) return false; if (ALIAS[page]) page = ALIAS[page]; if (page === "aid" || page === "tel" || page === "dgi") return true; if (window.CABINET && CABINET.PAGES.includes(page)) return CABINET.membre(); if (page === "prs" && !(window.PRESTATIONS && PRESTATIONS.visible())) return false; const a = DROITS[APP.role()]; if (window.COMMERCE && S.cur && !COMMERCE.pageVisible(page)) return false; if (APP._toutesPages) return true; return a === "*" || (a || []).includes(page); };
  // 3.39 : accès personnalisés : le propriétaire ou un administrateur choisit, pour chaque utilisateur, les menus et sous-menus qu'il voit.
  // Sans choix, l'utilisateur voit les pages de son rôle. Une page cochée hors de son rôle s'ouvre en consultation seulement
  // (le serveur n'accepte de toute façon que les écritures permises par le rôle).
  APP.utilisateurCourant = () => { const D = S.cur, s = S.session || {}; const u = D && D.users && D.users[String(s.email || "").toLowerCase()]; return u && !u._del ? u : null; };
  APP.accesPerso = () => { const u = APP.utilisateurCourant(); return u && u.role !== "Propriétaire" && Array.isArray(u.acces) ? u.acces : null; };
  APP.peutParRole = APP.peut;
  APP.pageExiste = page => { APP._toutesPages = true; try { return APP.peutParRole(page); } finally { APP._toutesPages = false; } };
  APP.droitsDuRole = role => { const a = DROITS[role]; return a === "*" ? "*" : (a || []); };
  APP.peut = page => { const acc = APP.accesPerso(); const k = ALIAS[page] || page;
    if (!acc || ["aid", "tel", "acc"].includes(k) || (window.CABINET && CABINET.PAGES.includes(k))) return APP.peutParRole(page);
    return (acc.includes(page) || acc.includes(k)) && APP.pageExiste(page); };
  APP.horsRole = page => { const acc = APP.accesPerso(); if (!acc) return false; const k = ALIAS[page] || page; return (acc.includes(page) || acc.includes(k)) && !APP.peutParRole(page); };
  APP.peutValider = () => !["Aide-comptable", "Auditeur", "Caissier", "Vendeur", "Magasinier"].includes(APP.role());
  APP.DUREE_ESSAI = 30; // ancien essai gratuit : seuls les comptes créés avant le 18/12/2026 le gardent jusqu'à son terme
  APP.FIN_ESSAIS = "2026-12-19"; // les comptes créés depuis le 18/12/2026 16 h (vérifié sur le serveur) ou à partir de cette date, aucun essai : une licence est nécessaire
  // rôle Auditeur, ou exercice clos ouvert en consultation
  // l'expert-comptable du cabinet consulte les pages commerciales sans pouvoir vendre, acheter, encaisser ni toucher au stock (le serveur refuse aussi)
  APP.PAGES_COMMERCIALES = ["pos", "cse", "vnn", "ven", "vcc", "pcl", "ctd", "tkt", "cmd", "acf", "ach", "stk", "mag", "inv", "reg", "cli", "frn", "tie", "prj", "pbu", "pdp"];
  APP.lectureSeule = () => APP.role() === "Auditeur" || !!S.consultation || (APP.role() === "Expert-comptable" && APP.PAGES_COMMERCIALES.includes(APP.pageCourante ? APP.pageCourante() : "")) || (APP.horsRole ? APP.horsRole(APP.pageCourante ? APP.pageCourante() : "") : false);
  // avant d'enregistrer un document ouvert : avertit s'il a été modifié ailleurs entre-temps (synchronisation)
  APP.controlerConflit = async (col, id, u0, quoi) => {
    const m = S.modifieDepuis(col, id, u0); if (!m) return true;
    if (m.supprime) throw new Error(quoi + " a été supprimé(e) par " + m.par + " pendant que vous le (la) modifiiez.");
    return UI.confirm(quoi + " a été modifié(e) par " + m.par + " à " + new Date(m.le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + " pendant que vous le (la) modifiiez. Enregistrer quand même vos changements (les siens seront remplacés) ?", "Remplacer par ma version", true);
  };

  // ---------- licence ----------
  const L = window.LICENCE = {};
  L.etat = () => {
    if (APP.controle && APP.controle()) return { type: "active", texte: APP.libelleControle() + " · sans licence", offre: "Expert" };
    if (APP.estAdmin()) return { type: "active", texte: "Accès administrateur du logiciel · illimité", offre: "Administrateur du logiciel" };
    // NexaCompta ne s'utilise qu'avec un compte (e-mail + mot de passe) ; l'essai gratuit y est attaché
    const s = S.session || S.app.session;
    if (!(s && s.compte && s.email && s.email !== "local")) return { type: "compte_requis", texte: "Connectez-vous ou créez votre compte (e-mail et mot de passe)" };
    const lic = S.app.licence;
    if (lic && lic.payload) {
      const p = lic.payload;
      if (p.exp && p.exp < (window.ESSAI ? ESSAI.aujourdhui() : E.today())) return { type: "expiree", texte: "Licence expirée le " + E.fdate(p.exp), offre: p.offre };
      const reval = lic.verifieLe ? E.days(lic.verifieLe.slice(0, 10), E.today()) : 0;
      if (reval > 45) return { type: "revalider", texte: "Licence à revalider en ligne (dernière vérification il y a " + reval + " jours)", offre: p.offre };
      return { type: "active", texte: "Licence " + p.offre + " · " + p.postes + " poste(s)" + (p.exp ? " · jusqu'au " + E.fdate(p.exp) : " · illimitée"), offre: p.offre };
    }
    const d0 = S.app.premierLancement || E.today();
    const j = d0 >= APP.FIN_ESSAIS ? 0 : window.ESSAI ? ESSAI.joursRestants(d0, ESSAI.aujourdhui(), APP.DUREE_ESSAI) : APP.DUREE_ESSAI - E.days(d0, E.today());
    return j > 0 ? { type: "essai", jours: j, texte: "Accès d'essai · " + j + " jour(s) restant(s)" } : { type: "fin_essai", texte: "Licence requise : choisissez votre licence pour utiliser NexaCompta" };
  };
  L.estActive = () => L.etat().type === "active";
  L.bloquant = () => ["fin_essai", "compte_requis"].includes(L.etat().type);
  // module Projets : pendant l'essai, ou avec une licence Projets ou Cabinet
  // trois offres : tout le logiciel, seuls le nombre d'entités et d'appareils changent (prix hors taxes)
  L.OFFRES = {
    Essentiel: { prix: 100000, serveur: 70000, entites: 1, appareils: 1, pages: [], resume: "1 entité, 1 appareil · tout le logiciel" },
    Entreprise: { prix: 360000, serveur: 160000, entites: 5, appareils: 3, pages: [], resume: "5 entités, 3 appareils · tout le logiciel" },
    Expert: { prix: 700000, serveur: 500000, entites: Infinity, appareils: 10, pages: [], resume: "Entités illimitées, 10 appareils · tout le logiciel" },
  };
  // option « Serveur interne » : achetée avec la licence ou ouverte par l'éditeur (signée avec la licence)
  L.optionServeur = () => !!(S.app.licence && S.app.licence.payload && S.app.licence.payload.serveur === true) && ["active", "revalider"].includes(L.etat().type);
  L.offre = () => { const e = L.etat(); return ["active", "revalider"].includes(e.type) ? e.offre : null; };
  // limites : celles de l'offre, remplacées par celles que l'éditeur a fixées pour le compte (signées avec la licence)
  L.limites = () => { const base = L.OFFRES[L.offre()] || null; const p = (S.app.licence && S.app.licence.payload) || {}; if (!base && p.entites == null && p.utilisateurs == null) return base;
    return { ...(base || { entites: Infinity, appareils: p.postes || Infinity, pages: [] }), ...(p.entites != null ? { entites: p.entites } : {}), ...(p.postes ? { appareils: p.postes } : {}), utilisateurs: p.utilisateurs != null ? p.utilisateurs : Infinity }; };
  L.pageAutorisee = page => { const l = L.limites(); return !l || !l.pages.includes(page); };
  L.offreMini = page => ["Essentiel", "Entreprise", "Expert"].find(o => !L.OFFRES[o].pages.includes(page));
  L.projets = () => { const e = L.etat(); return APP.estAdmin() || e.type === "essai" || (["active", "revalider"].includes(e.type) && ["Projets", "Cabinet", "Illimitée", "Essentiel", "Entreprise", "Expert"].includes(e.offre)); };
  L.peutCreerEntite = () => { const l = L.limites(); return !l || S.listeDossiers().length < l.entites; };
  L.ecritureAutorisee = () => ["active", "essai", "revalider"].includes(L.etat().type);
  L.verifierSignature = async (lic) => {
    try {
      if (!crypto.subtle || !lic.pub) return null;
      // la clé jointe à la licence ne prouve rien à elle seule : elle doit être l'une des clés de l'éditeur, fixées dans js/config.js
      const fixees = (window.NEXA_CONFIG && NEXA_CONFIG.licenceCles) || []; if (fixees.length && !fixees.includes(lic.pub)) return false;
      const key = await crypto.subtle.importKey("raw", b64(lic.pub), { name: "Ed25519" }, false, ["verify"]);
      return await crypto.subtle.verify({ name: "Ed25519" }, key, b64(lic.sig), new TextEncoder().encode(JSON.stringify(lic.payload)));
    } catch (e) { return null; }
  };
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  // au démarrage : une licence enregistrée dont la signature n'est pas celle de l'éditeur (fichier modifié, ancienne clé) est redemandée au serveur, sinon écartée
  L.controler = async () => { const l = S.app.licence; if (!l || !l.payload || (await L.verifierSignature(l)) !== false) return;
    if (navigator.onLine) { try { await Promise.race([SYNC.revaliderLicence(), new Promise((_, ko) => setTimeout(() => ko(new Error("délai dépassé")), 6000))]); if (S.app.licence && (await L.verifierSignature(S.app.licence)) !== false) return; } catch (e) { console.warn("Licence à vérifier", e.message); } }
    S.app.licence = null; await S.saveApp(); };
  // garde centrale : aucune écriture hors licence / en lecture seule
  const rawPut = S.put, rawDel = S.del, rawMeta = S.setMeta;
  APP._systeme = false; // écritures internes (rattachement du propriétaire) : pas soumises à la garde
  const garde = () => { if (APP._systeme) return; if (S.consultation) throw new Error("Exercice clos ouvert en consultation : consultez et exportez, mais aucune modification n'est possible."); if (APP.lectureSeule()) throw new Error(APP.role() === "Expert-comptable" ? "Le cabinet consulte cette page : ventes, achats, caisse, stock et règlements restent à l'entreprise." : "Accès en lecture seule (rôle Auditeur)."); if (!L.ecritureAutorisee()) throw new Error(L.etat().type === "compte_requis" ? "Connectez-vous à votre compte, puis activez une licence." : "Licence requise : activez votre licence dans Paramètres › Licence. Vos données restent consultables et exportables."); };
  S.put = (...a) => { garde(); return rawPut(...a); };
  S.del = (...a) => { garde(); return rawDel(...a); };
  S.setMeta = (...a) => { garde(); return rawMeta(...a); };

  // ---------- démarrage ----------
  APP.finSplash = () => { const sp = document.getElementById("splash"); if (!sp || sp.classList.contains("out")) return; const reste = Math.max(0, 1300 - (performance.now() - (window.__t0 || 0))); setTimeout(() => { sp.classList.add("out"); setTimeout(() => sp.remove(), 500); }, reste); };
  // raccourci « Scanner une pièce » (Windows, Android, application web installée)
  APP.allerScanner = () => { if (S.cur && !S.consultation) location.hash = "#/scan"; else { APP._ouvrirSur = "scan"; if (S.cur) APP.ouvrirDossier(S.cur.id); } };
  // ---------- NexaCompta s'utilise installé (Windows, Android) ----------
  // La version publiée en ligne ne sert plus qu'aux mises à jour des logiciels installés : un navigateur vidé ou une fenêtre privée
  // comptait comme un nouvel appareil. Les données déjà saisies dans un navigateur restent récupérables (connexion, puis sauvegarde).
  // accès de contrôle de la DGI : la version en ligne (nexacompta.app/app/?controle=1, ou nexacompta.app/controle), sans licence,
  // données fictives gardées dans le navigateur, rien n'est envoyé ; tout document imprimé porte la mention « Accès de contrôle »
  APP.controle = () => /[?&]controle=1(&|$)/.test(location.search) && /^\/app\//.test(location.pathname) && /^(nexacompta\.app|www\.nexacompta\.app|localhost|127\.0\.0\.1)$/.test(location.hostname);
  APP.PUBLICS = { dgi: { nom: "Contrôle DGI", email: "controle-dgi@nexacompta.app", libelle: "Accès de contrôle de la DGI" }, expert: { nom: "Évaluation", email: "evaluation@nexacompta.app", libelle: "Accès d'évaluation (experts-comptables)" } };
  APP.publicControle = () => { const s = S.session || S.app.session; return s && APP.PUBLICS[s.controle] ? s.controle : "dgi"; };
  APP.libelleControle = () => APP.PUBLICS[APP.publicControle()].libelle;
  APP.ecranControle = (erreur) => {
    document.body.className = "login-mode";
    U.$("#root").innerHTML = `<div class="login"><div class="lgl">${APP.marque(true, APP.slogan)}<h2>Accès de contrôle et d'évaluation</h2><p>Réservé à la Direction Générale des Impôts du Bénin et aux experts-comptables invités, pour examiner NexaCompta sans licence.</p>
      <ul class="sm mut" style="margin:0 0 12px 18px;padding:0"><li>Les données saisies restent dans ce navigateur et ne sont envoyées nulle part.</li><li>Utilisez l'entreprise de démonstration ou créez une entreprise fictive.</li><li>Tout document imprimé porte la mention de cet accès et « document sans valeur ».</li></ul>
      <form data-p="ctl"><div class="fg">${U.field({ k: "code", l: "Code d'accès reçu avec le dossier", w: "full", ph: "XXXX-XXXX-XXXX" })}</div>${U.btn("Entrer", "pri wide", "ctl")}<div class="merr" id="cerr">${U.esc(erreur || "")}</div></form></div>
      <div class="lgr"><h3>NexaCompta · contrôle et évaluation</h3><ul><li>Comptabilité SYSCOHADA, contrôles et intangibilité</li><li>Déclarations et annexes au format de la DGI</li><li>Facture normalisée e-MECeF (environnement de test)</li><li>Liasse dans le modèle officiel</li></ul><div class="badge2">Paramètres › Liaison DGI : l'état de chaque liaison</div></div></div>`;
    const entrer = async () => { const v = U.formVals(U.$("#root")); const t = "nexacompta-controle|" + String(v.code || "").trim().toUpperCase();
      const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, "0")).join("");
      const qui = ((window.NEXA_CONFIG || {}).controleCodes || {})[h]; if (!APP.PUBLICS[qui]) return APP.ecranControle("Code d'accès incorrect.");
      S.app.donnees = "local"; S.app.lectureEnLigne = false; S.session = { email: APP.PUBLICS[qui].email, nom: APP.PUBLICS[qui].nom, compte: true, mode: "local", controle: qui }; document.documentElement.dataset.public = qui; S.app.session = S.session; S.app.controleOuvert = new Date().toISOString(); await S.saveApp(); APP.ecranDossiers(); };
    U.$("#root").onclick = e => { if (e.target.closest("[data-act=ctl]")) { e.preventDefault(); entrer(); } };
    U.$("#root").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); entrer(); } };
  };
  APP.webFerme = () => !APP.controle() && /^https?:$/.test(location.protocol) && !(window.NATIF && NATIF.installee()) && !window.nexaNatif && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
    || !!(window.NEXA_CONFIG || {}).publie && !window.nexaNatif && !(window.NATIF && NATIF.installee()); // fichiers publiés : jamais utilisables hors d'une installation, même copiés sur un disque
  const boutonsInstaller = () => `<div class="row" style="display:flex;gap:10px;flex-wrap:wrap;margin:16px 0"><a class="b pri" href="https://wa.me/2290163157894?text=Bonjour%2C%20je%20veux%20faire%20installer%20NexaCompta." target="_blank" rel="noopener">Demander une installation (WhatsApp)</a></div>`;
  const cadreWeb = corps => { document.body.className = "login-mode"; U.$("#root").innerHTML = `<div class="login"><div class="lgl">${APP.marque(true, APP.slogan)}${corps}</div><div class="lgr"><h3>Installé sur votre appareil</h3><ul><li>Vos données restent sur votre ordinateur ou votre téléphone</li><li>Vous travaillez avec ou sans Internet</li><li>Les mises à jour s'installent toutes seules</li><li>Chaque appareil est compté dans votre licence</li></ul></div></div>`; };
  APP.ecranInstaller = () => {
    APP._recup = false; const n = Object.keys(S.app.dossiers || {}).length;
    cadreWeb(`<h2>NexaCompta s'utilise installé</h2><p>NexaCompta ne s'utilise plus dans le navigateur. Il est installé sur votre PC par son éditeur, puis sur votre téléphone depuis ce PC.</p>${boutonsInstaller()}<p class="mut sm">Windows 10 et plus · Android 7 et plus</p>
      ${n ? `<div class="banner warn" style="display:block"><b>Des données se trouvent dans ce navigateur.</b><br>Récupérez-les avant de le vider : connectez-vous, puis téléchargez une sauvegarde de chaque dossier.<div style="margin-top:10px">${U.btn("Récupérer mes données", "sec", "recup")}</div></div>` : ""}`);
    U.$("#root").onclick = e => { if (!e.target.closest("[data-act=recup]")) return; e.preventDefault(); APP._recup = true; if (S.session && S.session.compte) APP.ecranRecuperation(); else APP.ecranConnexion("in"); };
  };
  APP.ecranRecuperation = () => {
    const L = S.listeDossiers();
    cadreWeb(`<h2>Récupérer mes données</h2><ol class="etapes"><li>Téléchargez la sauvegarde de chaque dossier.</li><li>Sur un PC où NexaCompta est installé, connectez-vous avec le même compte.</li><li>Cliquez sur <b>Restaurer une sauvegarde</b>. Un dossier déjà sauvegardé en ligne revient tout seul.</li></ol>
      ${L.map(m => `<div class="row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--bd,#dde5ef)"><b>${U.esc(m.nom)}</b><button class="b sec sm" data-exp="${U.esc(m.id)}">Télécharger la sauvegarde</button></div>`).join("") || `<p class="empty">Aucun dossier de ce compte dans ce navigateur.</p>`}${boutonsInstaller()}<p class="mut sm"><a href="#" data-act="quitter">Utiliser un autre compte</a></p>`);
    U.$("#root").onclick = async e => {
      if (e.target.closest("[data-act=quitter]")) { e.preventDefault(); S.session = null; S.app.session = null; await S.saveApp(); return APP.ecranConnexion("in"); }
      const b = e.target.closest("[data-exp]"); if (!b) return; b.disabled = true;
      try {
        await S.ouvrir(b.dataset.exp); const nom = "NexaCompta_" + S.cur.nom + "_" + E.today() + ".json"; const txt = S.exporter(); await S.fermer();
        await NATIF.enregistrer(new Blob([txt], { type: "application/json" }), nom); b.textContent = "Sauvegarde téléchargée";
      } catch (ex) { U.toast("Sauvegarde impossible : " + ex.message, "err"); }
      b.disabled = false;
    };
  };
  APP.boot = async () => {
    if (location.hash.startsWith("#/scan")) APP._ouvrirSur = "scan";
    window.__t0 = performance.now();
    await S.init();
    if (APP.webFerme()) { document.addEventListener("submit", e => e.preventDefault()); S.session = S.app.session || null; return APP.ecranInstaller(); }
    if (APP.controle()) { document.documentElement.classList.add("mode-controle"); document.addEventListener("submit", e => e.preventDefault()); window.addEventListener("hashchange", () => APP.route());
      const s = S.app.session; if (!(s && APP.PUBLICS[s.controle])) return APP.ecranControle(); S.session = s; S.app.donnees = "local"; document.documentElement.dataset.public = s.controle;
      if (S.app.dernierDossier && S.app.dossiers[S.app.dernierDossier]) { try { await APP.ouvrirDossier(S.app.dernierDossier, true); return; } catch (e) {} } return APP.ecranDossiers(); }
    await L.controler().catch(e => console.warn("Contrôle de la licence", e.message));
    await ACCES.demarrer();
    if (window.ESSAI) {
      await ESSAI.consolider().catch(e => console.error("Consolidation de l'essai impossible", e));
      try { await ESSAI.serveur(); S.app.essaiErreur = ""; }
      catch (e) { S.app.essaiErreur = e.message; console.error("Vérification de l'essai en ligne impossible", e); }
      if (!APP._essaiTimer) { APP._essaiJour = ESSAI.aujourdhui(); APP._essaiTimer = setInterval(async () => {
        await ESSAI.vu();
        const jour = ESSAI.aujourdhui();
        if (LICENCE.bloquant() && S.session) { if (!APP._surLicence) APP.ecranBlocageLicence(); }
        else if (jour !== APP._essaiJour) { APP._essaiJour = jour; if (S.cur) APP.majEntete(); else APP.ecranDossiers(); }
      }, 60000); }
    }
    if (window.MAJ) MAJ.demarrer();
    document.addEventListener("submit", e => e.preventDefault()); // aucun formulaire n'est envoyé par le navigateur : tout passe par l'application
    window.addEventListener("hashchange", () => { document.body.classList.remove("menu-ouvert"); APP.route(); });
    window.addEventListener("online", () => APP.majSync()); window.addEventListener("offline", () => APP.majSync());
    try { if (window.nexaNatif && nexaNatif.deconnexionDemandee && await nexaNatif.deconnexionDemandee()) { S.app.session = null; if (S.app.sync) { S.app.sync.actif = false; S.app.sync.token = ""; S.app.sync.refresh = ""; } await S.saveApp(); await ESSAI.local(); } } catch (e) {}
    S.session = S.app.session || null; if (S.session && S.session.compte) setTimeout(() => SYNC.planifier(), 500);
    if (S.session && S.session.compte) {
      try { await SYNC.appliquerSuppressionsApprouvees(); }
      catch (e) { S.app.suppressionErreur = e.message; console.error("Vérification des suppressions approuvées impossible", e); }
    }
    if (!S.session || !S.session.compte || S.session.email === "local") { S.session = null; S.app.session = null; await S.saveApp(); return APP.ecranConnexion(); }
    if (S.session.compte && LICENCE.etat().type !== "active") { try { await Promise.race([SYNC.licenceDuCompte(), new Promise(r => setTimeout(r, 4000))]); } catch (e) {} }
    if (!(await ACCES.garde())) return;
    if (S.app.dernierDossier && S.app.dossiers[S.app.dernierDossier]) { try { await APP.ouvrirDossier(S.app.dernierDossier, true); return; } catch (e) { console.error(e); } }
    APP.ecranDossiers();
  };

  // ---------- écran de connexion ----------
  APP.ecranConnexion = (onglet) => {
    document.body.className = "login-mode";
    const comptes = Object.values(SYNC.comptes()); const dernier = S.app.dernierEmail || (comptes[0] && comptes[0].email) || "";
    const ancien = S.app.dernierNomLocal;
    onglet = ACCES.surTelephone() ? "in" : onglet || "in"; // le compte se crée sur le PC, à l'installation, avec la clé de l'éditeur
    const srv = SYNC.cloud() ? "" : U.field({ k: "url", l: "Serveur en ligne (facultatif)", v: SYNC.urlDefaut(), w: "full", ph: "https://votre-serveur.com" });
    U.$("#root").innerHTML = `<div class="login"><div class="lgl">
      <div class="langsel" data-noi18n><button data-lang="fr" class="${window.I18N && I18N.langue() === "fr" ? "on" : ""}">Français</button><button data-lang="en" class="${window.I18N && I18N.langue() === "en" ? "on" : ""}">English</button></div>
      ${APP.marque(true, APP.slogan)}
      <h2>Bienvenue</h2><p class="mut">Un seul compte, avec ou sans Internet. Avec la sauvegarde en ligne activée, retrouvez vos dossiers sur tous vos postes.</p>
      <div class="ltabs"><button data-t="in">Se connecter</button>${APP.webFerme() || ACCES.surTelephone() ? "" : `<button data-t="new" id="tabnew" style="display:none">Créer un compte</button>`}</div>
      <form data-p="in" autocomplete="on">${comptes.length > 1 ? `<div class="lcpt">${comptes.map(c => `<button type="button" class="${c.email === dernier ? "on" : ""}" data-em="${U.esc(c.email)}"><span class="av">${U.esc((c.nom || c.email).split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase())}</span><span><b>${U.esc(c.nom || c.email)}</b><small>${U.esc(c.email)}</small></span></button>`).join("")}</div>` : ""}
        <div class="fg">${U.field({ k: "email", l: "E-mail", v: dernier, w: "full" })}${U.field({ k: "mdp", l: "Mot de passe", t: "pwd", w: "full" })}${srv}</div><p class="mut sm"><a href="#" data-act="forgot">Mot de passe oublié ?</a></p>
        ${U.btn("Se connecter", "pri wide", "in")}<div class="merr" id="lerr"></div>
        <p class="mut sm">${navigator.onLine ? "Connecté à Internet : vos dossiers en ligne seront synchronisés." : "Hors connexion : vous pouvez vous connecter avec un compte déjà utilisé sur ce poste."}</p></form>
      <form data-p="new" autocomplete="on"><div class="fg">${U.field({ k: "nom", l: "Nom et prénom", w: "full", ph: "ex. HANOU Anath Esaï" })}${U.field({ k: "email", l: "E-mail", w: "full" })}${U.field({ k: "mdp", l: "Mot de passe (6 caractères minimum)", t: "pwd", w: "half" })}${U.field({ k: "mdp2", l: "Confirmer", t: "pwd", w: "half" })}${srv}</div>
        ${APP.choixEmplacement()}
        <p class="mut sm">En créant un compte, vous acceptez les <a href="${U.esc((window.NEXA_CONFIG || {}).cgu || "#")}" target="_blank" rel="noopener">conditions d'utilisation</a> et la <a href="${U.esc((window.NEXA_CONFIG || {}).confidentialite || "#")}" target="_blank" rel="noopener">politique de confidentialité</a>.</p>
        ${U.btn("Créer mon compte", "pri wide", "new")}<div class="merr" id="nerr"></div></form>
      <p class="mut sm lsans">Un compte (e-mail et mot de passe) et une licence à vie (Essentiel, Entreprise ou Expert) sont nécessaires pour utiliser NexaCompta. Le compte est créé lors de l'installation, par l'éditeur, avec sa clé USB.</p></div>
      <div class="lgr"><h3>Une seule application, avec ou sans Internet</h3><ul><li>Saisie, états, factures et paie même sans connexion</li><li>Le même compte sur tous vos postes</li><li>Vos données uniquement sur votre poste, ou sauvegardées en ligne : vous choisissez</li><li>23 pays · SYSCOHADA, PCG, IFRS, US/CA GAAP, CGNC</li></ul><div class="badge2">Vos données restent sur votre appareil et vous appartiennent</div></div></div>`;
    ACCES.cleEditeur().then(ok => { const t = U.$("#tabnew"); if (t && ok) t.style.display = ""; });
    const root = U.$("#root");
    const voir = t => { U.$$(".ltabs button").forEach(b => b.classList.toggle("on", b.dataset.t === t)); U.$$("[data-p]").forEach(p => p.hidden = p.dataset.p !== t); };
    voir(onglet);
    // la lecture en ligne des photos ne se règle que pour un poste « données uniquement sur ce poste »
    const majLect = () => { const f = root.querySelector('form[data-p="new"]'); const l = f && f.querySelector("[data-lect]"); if (!l) return; const ch = (f.querySelector('input[name="donnees"]:checked') || {}).value; const loc = ch !== "ligne"; l.hidden = !loc; if (!loc) l.querySelector("input").checked = false; const u = f.querySelector("[data-srvurl]"); if (u) u.hidden = ch !== "serveur"; };
    root.addEventListener("change", e => { if (e.target.name === "donnees") majLect(); }); majLect();
    const entrer = async (sess) => {
      if (sess.compte && sess.email !== "local") await ESSAI.compte(sess.email);
      else await ESSAI.local();
      S.session = sess; S.app.session = sess; S.app.dernierEmail = sess.email; await S.saveApp();
      // dossiers créés sur ce poste quand le mode sans compte existait : on propose de les rattacher au compte
      const orphelins = Object.values(S.app.dossiers).filter(m => !m.compte);
      if (orphelins.length && await U.confirm(orphelins.length + " dossier(s) créé(s) sans compte sur ce poste (" + orphelins.map(m => m.nom).slice(0, 3).join(", ") + (orphelins.length > 3 ? "…" : "") + "). Les rattacher à votre compte " + sess.email + " ?", "Rattacher")) { orphelins.forEach(m => m.compte = sess.email); await S.saveApp(); }
      if (sess.compte) { try { await Promise.race([SYNC.licenceDuCompte(), new Promise(r => setTimeout(r, 5000))]); } catch (e) {} }
      ACCES.declarer().catch(e => console.warn("Déclaration du PC", e.message)); ACCES.suivreCle();
      if (!(await ACCES.garde())) return;
      await APP.ecranDossiers(); if (sess.info) U.toast(sess.info, "info");
    };
    const occupe = (b, oui) => { b.disabled = oui; b.dataset.txt = b.dataset.txt || b.textContent; b.textContent = oui ? "Patientez…" : b.dataset.txt; };
    root.onkeydown = e => { if (e.key === "Enter" && e.target.closest("[data-p]")) { e.preventDefault(); const f = e.target.closest("[data-p]"); f.querySelector("button.pri[data-act]").click(); } }; // pas le lien « Mot de passe oublié », placé avant
    root.onclick = async e => {
      const t = e.target.closest("[data-t]"); if (t) return voir(t.dataset.t);
      const em = e.target.closest("[data-em]"); if (em) { U.$$("[data-em]").forEach(x => x.classList.toggle("on", x === em)); U.$('[data-p=in] [name=email]').value = em.dataset.em; U.$('[data-p=in] [name=mdp]').focus(); return; }
      const b = e.target.closest("[data-act]"); if (!b) return; e.preventDefault();
      if (b.dataset.act === "forgot") {
        await U.modal({ title: "Réinitialiser le mot de passe", w: 520, fields: [
          { k: "email", l: "E-mail du compte", v: dernier, req: 1, w: "full" },
          { k: "code", l: "Code de récupération reçu par e-mail", w: "full" },
          { k: "mdp", l: "Nouveau mot de passe (6 caractères minimum)", t: "pwd", w: "full" },
        ], left: U.btn("Envoyer le code", "sec", "sendreset"), ok: "Changer le mot de passe",
        onAction: async (act, md) => {
          if (act !== "sendreset") return;
          const v = U.formVals(md), err = md.querySelector(".merr"); err.textContent = "";
          try { await SYNC.demanderReset(v.email); err.textContent = "Code envoyé. Consultez votre boîte e-mail."; }
          catch (ex) { err.textContent = ex.message; }
        },
        onSave: async v => {
          try { await SYNC.reinitialiserMotDePasse(v.email, v.code, v.mdp); U.toast("Mot de passe modifié. Connectez-vous avec le nouveau mot de passe."); return true; }
          catch (ex) { return ex.message; }
        } });
        return;
      }
      if (b.dataset.act === "sans") {
        const v = ancien ? { nom: ancien } : await U.modal({ title: "Utiliser sans compte", sub: "Vos dossiers resteront uniquement sur ce poste, sans sauvegarde en ligne.", w: 480, fields: [{ k: "nom", l: "Votre nom", req: 1, w: "full" }], ok: "Continuer" });
        if (!v) return; S.app.dernierNomLocal = v.nom; return entrer({ email: "local", nom: v.nom, mode: "local" });
      }
      const f = b.closest("[data-p]"); const v = U.formVals(f); const err = f.querySelector(".merr"); err.textContent = "";
      occupe(b, true);
      try {
        if (b.dataset.act === "in") await entrer(await SYNC.connecter({ email: v.email, mdp: v.mdp, url: (v.url || "").replace(/\/$/, "") }));
        if (b.dataset.act === "new") {
          if (!v.nom) throw new Error("Indiquez votre nom.");
          if (v.mdp !== v.mdp2) throw new Error("Les deux mots de passe sont différents.");
          if (!SYNC.EMPLACEMENTS[v.donnees]) throw new Error("Choisissez où garder les données de ce poste.");
          // le compte est toujours créé en ligne (licence, double authentification) ; seul l'emplacement de la comptabilité change
          if (v.donnees === "serveur") await SYNC.testerInterne(v.urlInterne); // adresse vérifiée avant de créer le compte
          const r = await SYNC.creerCompte({ nom: v.nom, email: v.email, mdp: v.mdp, enLigne: true, url: (v.url || "").replace(/\/$/, "") });
          await SYNC.choisirEmplacement(v.donnees, { lecture: !!v.lecture, url: v.urlInterne });
          if (v.donnees === "serveur") { try { await SYNC.relierInterne(v.email, v.mdp, v.nom); } catch (e) { r.info = [r.info, "Serveur interne : " + e.message].filter(Boolean).join(" "); } }
          await entrer(r);
          setTimeout(() => { if (L.bloquant()) APP.licenceInstallation().catch(e => U.toast(e.message, "err")); }, 600); // compte sans licence : l'éditeur la règle tout de suite
        }
      } catch (ex) { err.textContent = ex.message; occupe(b, false); }
    };
  };

  // ---------- écran des dossiers ----------
  // bandeau du compte pas encore en ligne : ce qui se passe et ce qu'il reste à faire
  APP.bandeauEnLigne = () => {
    const e = SYNC.etatAttente(), att = SYNC.compteEnAttente();
    if (e && e !== "confirmer") return `<div class="banner warn">${U.esc(e)} <a href="#" data-act="activer">Activer maintenant</a></div>`;
    if (e === "confirmer") return `<div class="banner info"><b>Confirmez votre adresse e-mail</b> (lien ou code à 6 chiffres reçu par e-mail) : votre compte passera en ligne tout seul ensuite. <a href="#" data-act="confcode">Saisir le code</a> · <a href="#" data-act="activer">Réessayer</a></div>`;
    if (att) return `<div class="banner info">${navigator.onLine ? "Création de votre compte en ligne en cours…" : "Pas de connexion Internet : votre compte sera créé en ligne automatiquement dès que l'appareil sera connecté."} Vos dossiers seront alors sauvegardés et accessibles sur vos autres appareils.</div>`;
    return `<div class="banner info">La sauvegarde en ligne de votre compte n'est pas encore active sur ce poste${navigator.onLine ? "" : " (pas de connexion Internet)"}. ${navigator.onLine ? `<a href="#" data-act="activer">Activer maintenant</a>` : ""}</div>`;
  };
  APP.ecranDossiers = async () => {
    if (APP.webFerme()) return APP._recup ? APP.ecranRecuperation() : APP.ecranInstaller();
    document.body.className = "login-mode"; APP._surLicence = false;
    try { await SYNC.appliquerSuppressionsApprouvees(); S.app.suppressionErreur = ""; }
    catch (e) { S.app.suppressionErreur = e.message; console.error("Vérification des suppressions approuvées impossible", e); }
    if (S.cur) await S.fermer();
    const L = S.listeDossiers();
    const etat = LICENCE.etat();
    const folders = await Promise.all(L.map(async d => ({ ...d, contientDonnees: S.dossierContientDonnees(await S.rawGet("dossiers", d.id)) })));
    let demandes = (S.app.demandesSuppression || {})[S.session.email] || {};
    if (S.session.compte && SYNC.cloud() && navigator.onLine) {
      try { demandes = await SYNC.majDemandesSuppression(); S.app.suppressionErreur = ""; }
      catch (e) { S.app.suppressionErreur = e.message; console.error("Chargement des demandes de suppression impossible", e); }
    }
    if (LICENCE.bloquant()) return APP.ecranBlocageLicence();
    const sousTitre = U.esc(S.session.nom) + (S.session.compte ? " · " + U.esc(S.session.email) : "") + " · " + (SYNC.actif() ? "sauvegarde en ligne activée" : S.session.compte ? "sauvegarde en ligne désactivée" : "sans compte (ce poste uniquement)");
    U.$("#root").innerHTML = `<div class="dossiers"><div class="ph"><div>${APP.marque(true, sousTitre)}<h1 style="margin-top:18px">Mes entités</h1><p>Ouvrez une entité pour voir ses exercices (en cours et clos), puis entrez dans le dossier de l'exercice</p></div>
      <div class="tbtns">${APP.estAdmin() ? U.btn("Gestion des comptes", "sec", "admin") : ""}${!S.session.compte ? U.btn("Créer un compte", "sec", "creer") : ""}${U.btn("Restaurer une sauvegarde", "sec", "restore")}${U.btn("Dossier de démonstration", "sec", "demo")}${U.btn("+ Nouvelle entité", "pri", "new")}${U.btn("Licence", "ghost", "licence")}${U.btn("Se déconnecter", "ghost", "logout")}</div></div>
      ${S.app.essaiErreur ? `<div class="banner warn">${U.esc(S.app.essaiErreur)}. Reconnectez-vous pour vérifier votre accès.</div>` : ""}
      ${S.app.suppressionErreur ? `<div class="banner warn">${U.esc(S.app.suppressionErreur)}. La vérification des demandes de suppression sera réessayée à la prochaine actualisation en ligne.</div>` : ""}
      ${etat.type !== "active" ? `<div class="banner ${etat.type === "essai" ? "info" : "warn"}">${U.esc(etat.texte)}${etat.type !== "essai" ? " — " : " · "}<a href="#" data-act="licence">Acheter une licence</a></div>` : ""}
      ${SYNC.aActiver() ? APP.bandeauEnLigne() : ""}
      ${!S.persistant ? `<div class="banner warn">Le stockage local est indisponible dans ce navigateur : vos données seront perdues à la fermeture. Utilisez Chrome, Edge ou Firefox récents.</div>` : ""}
      <div class="grid3">${folders.length ? folders.map(d => { const statut = demandes[d.id] && demandes[d.id].statut; const action = d.partage && (d.cible || "ligne") === "ligne" ? (statut === "en_attente" ? `<span class="mut sm">Demande envoyée · en attente d'approbation</span>` : statut === "approuvee" ? `<span class="mut sm">Suppression approuvée · synchronisation requise</span>` : `<button class="b dan sm" data-demande-del="${U.esc(d.id)}">Demander la suppression</button>`) : d.contientDonnees ? `<button class="b ghost sm" data-protect="${U.esc(d.id)}">Suppression protégée</button>` : `<button class="b ghost sm" data-del="${U.esc(d.id)}">Supprimer</button>`; return `<div class="card dc" data-id="${U.esc(d.id)}"><div class="dch"><div class="dav">${U.esc((d.nom || "?").slice(0, 2).toUpperCase())}</div><div><b>${U.esc(d.nom)}</b><small>${U.esc(U.paysInfo(d.pays)[1])} · ${U.esc(d.ref)} · ${U.esc(d.devise)}</small></div></div><div class="dcm"><span>Exercice en cours ${U.esc(d.exo)}</span>${d.partage ? U.pill(d.cible === "serveur" ? "Serveur interne" : "Synchronisé") : U.pill("Local")}</div><div class="dcf">${action}${U.btn("Exercices", "sec sm", "", `data-ent="${U.esc(d.id)}"`)}${U.btn("Ouvrir l'exercice en cours", "pri sm", "", `data-open="${U.esc(d.id)}"`)}</div></div>`; }).join("") : `<div class="card empty-big" id="vide">Aucune entité sur cet appareil pour l'instant. Créez votre première entité ou chargez le dossier de démonstration.</div>`}</div><div id="enligne"></div></div>`;
    SYNC.enLigneNonLocaux().then(R => { const h = U.$("#enligne"); if (!h || !R.length) return; APP._distants = R; h.innerHTML = `<h3 style="margin:26px 0 10px">Vos dossiers en ligne, pas encore sur ce poste</h3><div class="grid3">${R.map(d => `<div class="card dc"><div class="dch"><div class="dav">${U.esc((d.nom || "?").slice(0, 2).toUpperCase())}</div><div><b>${U.esc(d.nom)}</b><small>${U.esc(d.pays || "")} · ${U.esc(d.ref || "")} · ${U.esc(d.role || "")}</small></div></div><div class="dcm"><span>Sauvegardé en ligne</span>${U.pill("En ligne")}</div><div class="dcf"><span></span>${U.btn("Télécharger et ouvrir", "pri sm", "", `data-dl="${U.esc(d.id)}"`)}</div></div>`).join("")}</div>`; });
    const root = U.$("#root");
    root.onclick = async e => {
      const o = e.target.closest("[data-open]"); if (o) return APP.ouvrirDossier(o.dataset.open);
      const en = e.target.closest("[data-ent]"); if (en) return APP.ecranExercices(en.dataset.ent);
      const cd = e.target.closest(".dc[data-id]"); if (cd && !e.target.closest("button,a")) return APP.ecranExercices(cd.dataset.id);
      const g = e.target.closest("[data-dl]"); if (g) { g.disabled = true; g.textContent = "Téléchargement…"; try { await SYNC.telecharger(APP._distants.find(x => x.id === g.dataset.dl)); } catch (ex) { U.toast(ex.message, "err"); g.disabled = false; g.textContent = "Télécharger et ouvrir"; } return; }
      const dl = e.target.closest("[data-del]"); if (dl) { const m = S.app.dossiers[dl.dataset.del]; if (await U.confirm(`Supprimer le dossier vide « ${m.nom} » de cet ordinateur ?`, "Supprimer", true)) { await S.supprimerDossier(dl.dataset.del); APP.ecranDossiers(); } return; }
      const protect = e.target.closest("[data-protect]"); if (protect) { U.toast("Ce dossier contient des informations. Activez sa sauvegarde en ligne, puis envoyez une demande avec le mot de passe de son compte. Le propriétaire du logiciel devra l'approuver.", "err"); return; }
      const demande = e.target.closest("[data-demande-del]");
      if (demande) {
        const id = demande.dataset.demandeDel, m = S.app.dossiers[id];
        if (!m) throw new Error("Dossier introuvable. Actualisez la liste.");
        await U.modal({ title: "Demander la suppression du dossier", sub: "Le propriétaire du logiciel devra approuver la demande. Le mot de passe sert uniquement à confirmer votre identité et n'est pas enregistré.", w: 520,
          fields: [{ k: "mdp", l: "Mot de passe de votre compte en ligne", t: "pwd", req: 1, w: "full" }],
          ok: "Vérifier et envoyer la demande",
          onSave: async v => {
            try { await SYNC.demanderSuppressionDossier(id, m.nom, v.mdp); return true; }
            catch (ex) { return ex.message; }
          } });
        await APP.ecranDossiers();
        return;
      }
      const b = e.target.closest("[data-act]"); if (!b) return; e.preventDefault();
      const a = b.dataset.act;
      if (a === "new") { if (!LICENCE.peutCreerEntite()) return U.toast("Votre licence " + LICENCE.offre() + " permet " + LICENCE.limites().entites + " entité(s). Passez à l'offre supérieure dans Licence pour en créer davantage.", "err"); const d = await APP.assistantDossier(); if (d) APP.ouvrirDossier(d.id); }
      if (a === "demo") { try { const d = await window.DEMO.creer(); await APP.ouvrirDossier(d.id); U.toast("Dossier de démonstration : l'exercice précédent est clôturé, ses soldes sont reportés au 1er janvier (pièce AN), et l'exercice en cours contient des opérations fictives pour montrer chaque module.", "info"); } catch (ex) { console.error(ex); U.toast("Création de la démonstration impossible : " + ex.message, "err"); } }
      if (a === "restore") { const f = await U.lireFichier(".json"); if (!f) return; try { const d = await S.importer(f.texte); U.toast("Dossier restauré : " + d.nom); APP.ecranDossiers(); } catch (ex) { U.toast(ex.message, "err"); } }
      if (a === "logout") APP.deconnecter();
      if (a === "admin") APP.ecranAdmin();
      if (a === "licence") APP.ecranLicence();
      if (a === "creer") APP.creerCompteDepuisLocal();
      if (a === "activer") APP.activerSauvegarde();
      if (a === "confcode") { const em = S.session.email; const ok = await SYNC.confirmerParCode(em); if (ok) { await SYNC.finaliserEnLigne(); APP.ecranDossiers(); } }
    };

  };

  APP.ecranAdmin = async () => {
    if (!APP.estAdmin()) throw new Error("Accès réservé à l'administrateur autorisé.");
    document.body.className = "login-mode";
    const root = U.$("#root");
    root.innerHTML = `<div class="dossiers"><div class="ph"><div>${APP.marque(true, "Administration")}<h1 style="margin-top:18px">Gestion des comptes et sauvegardes</h1><p>Comptes en ligne, dossiers et restauration</p></div><div class="tbtns">${U.btn("← Mes dossiers", "sec", "retour")}${U.btn("Sauvegarder tous les dossiers", "pri", "backup")}</div></div><div id="admin-status" class="mut">Chargement…</div><div id="admin-content"></div></div>`;
    const status = root.querySelector("#admin-status"), content = root.querySelector("#admin-content");
    let users = [], licences = [], fils = []; const nav = { q: "", page: 0, taille: 50 };
    const afficher = async () => {
      status.textContent = "Chargement…";
      const data = await SYNC.admin("liste", { q: nav.q, page: nav.page, taille: nav.taille });
      users = data.users || []; const LIM = data.limites || {}; const totU = data.total_users ?? users.length, totD = data.total_dossiers ?? (data.dossiers || []).length;
      const pages = Math.max(1, Math.ceil(Math.max(totU, totD) / nav.taille));
      const lim = u => { const l = LIM[u.email] || {}; const f = (v, d) => v == null ? d : v; return `<small>${l.appareils ?? 0}/${f(l.postes, l.licence_postes ?? "—")} appareils · ${l.nb_utilisateurs ?? 0}/${f(l.utilisateurs, "∞")} utilisateurs · ${l.nb_entites ?? 0}/${f(l.entites, "offre")} entités</small>`; };
      const dossiers = data.dossiers || [], backups = data.sauvegardes || [];
      const demandes = data.demandes_suppression || [];
      licences = []; try { licences = (await SYNC.admin("licences")).licences || []; } catch (e) { console.warn("Licences", e.message); }
      let cx = null; try { cx = (await SYNC.admin("connexions")).connexions || []; } catch (e) { console.warn("Connexions", e.message); }
      let inst = null; try { inst = await SYNC.admin("installations"); } catch (e) { console.warn("Installations", e.message); }
      fils = []; try { fils = (await SYNC.admin("assistance")).liste || []; } catch (e) { console.warn("Assistance", e.message); }
      let ventes = []; try { ventes = (await SYNC.admin("ventes_installation")).ventes || []; } catch (e) { console.warn("Ventes", e.message); }
      const carteVentes = `<div class="card"><div class="ch">Ventes à l'installation (${ventes.length})</div><p class="mut sm">Licences « déjà payé à l'éditeur », signées par une clé USB. Total reçu : <b>${E.fmt(ventes.reduce((t, x) => t + (+x.montant || 0), 0))} F CFA</b>.</p><div style="overflow-x:auto"><table class="t"><thead><tr><th>Le</th><th>Compte</th><th>Offre</th><th class="r">Montant reçu</th><th>Référence</th><th>Clé USB</th><th>Licence</th></tr></thead><tbody>${ventes.map(x => `<tr><td>${U.esc(new Date(x.le).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }))}</td><td>${U.esc(x.email)}</td><td>${U.esc(x.offre)}${x.serveur ? " + serveur interne" : ""}</td><td class="r">${E.fmt(x.montant)}</td><td>${U.esc(x.reference || "—")}</td><td>${U.esc(x.nom_cle || x.cle_installation || "")}</td><td class="mono">${U.esc(x.cle || "")}</td></tr>`).join("") || `<tr><td colspan="7" class="empty">Aucune vente à l'installation.</td></tr>`}</tbody></table></div></div>`;
      const attente = fils.filter(x => x.etat === "humain").length, LE = { ia: "Réponse IA", humain: "À traiter", repondu: "Répondu", regle: "Réglé" };
      content.innerHTML = (fils.length ? `<div class="card"><div class="ch">Assistance (${attente} à traiter)</div><div style="overflow-x:auto"><table class="t"><thead><tr><th>Reçu le</th><th>Compte</th><th>Dernier message</th><th>État</th><th></th></tr></thead><tbody>${fils.slice(0, 30).map(x => { const m = x.messages.filter(y => y.de === "client").pop() || {}; return `<tr style="${x.etat === "humain" ? "" : "opacity:.6"}"><td>${new Date(x.maj_le).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</td><td>${U.esc(x.email)}</td><td style="white-space:normal;min-width:240px">${U.esc(String(m.t || "").slice(0, 160))}</td><td>${U.pill(LE[x.etat])}</td><td class="r"><button class="b ${x.etat === "humain" ? "pri" : "sec"} sm" data-fil="${+x.id}">${x.etat === "humain" ? "Répondre" : "Ouvrir"}</button></td></tr>`; }).join("")}</tbody></table></div></div>` : "") + (cx && cx.length ? `<div class="card"><div class="ch">Connexions suspectes des 30 derniers jours (${cx.length})</div><p class="mut sm">Le titulaire du compte est averti dans le logiciel. « Signalée » : il a répondu que ce n'était pas lui ; proposez-lui un nouveau mot de passe et la double authentification.</p><div style="overflow-x:auto"><table class="t"><thead><tr><th>Compte</th><th>Le</th><th>Appareil</th><th>Adresse IP</th><th>Motif</th><th>État</th></tr></thead><tbody>${cx.map(c => `<tr><td>${U.esc(c.email)}</td><td>${U.esc(new Date(c.debut).toLocaleString("fr-FR"))}</td><td>${U.esc(c.appareil)}</td><td class="mono">${U.esc(c.ip || "—")}</td><td>${U.esc((c.raisons || []).join(" · "))}</td><td>${U.pill(c.etat === "signalee" ? "Signalée" : "À vérifier")}</td></tr>`).join("")}</tbody></table></div></div>` : "") + `<div class="card"><div class="fg" style="align-items:end">${U.field({ k: "q", l: "Rechercher un compte ou un dossier (e-mail, nom)", v: nav.q, w: "half" })}<div class="actions" style="grid-column:span 2">${U.btn("Rechercher", "pri", "chercher")}${U.btn("← Page précédente", "sec", "precedente")}<span class="mut sm" style="align-self:center">Page ${nav.page + 1} / ${pages} · ${totU} compte(s), ${totD} dossier(s)</span>${U.btn("Page suivante →", "sec", "suivante")}</div></div></div>
        <div class="card"><div class="ch">Utilisateurs (${totU})</div><div style="overflow-x:auto"><table class="t"><thead><tr><th>E-mail</th><th>Nom affiché</th><th>Créé le</th><th>Dernière connexion</th><th>E-mail confirmé</th><th>Accès</th><th>Dossiers</th><th>Actions</th></tr></thead><tbody>${users.map(u => { const pc = (u.portail || []).filter(x => x.actif !== false); const clientSeul = pc.length && !Number(u.dossiers); return `<tr><td>${U.esc(u.email)}${pc.length ? `<br><span class="pill pb" title="${U.esc("Invité au portail de : " + pc.map(x => x.nom).join(", "))}">Client du portail${clientSeul ? " seulement" : ""}</span>` : ""}</td><td>${U.esc(u.nom || "—")}</td><td>${U.esc(String(u.cree_le || "").slice(0, 10))}</td><td>${U.esc(String(u.derniere_connexion || "—").replace("T", " ").slice(0, 16))}</td><td>${u.email_confirme ? "Oui" : "Non"}</td><td>${u.bloque ? `<span class="pill pr">Bloqué (logiciel et portail)</span>` : u.logiciel_suspendu ? `<span class="pill po">Logiciel suspendu</span>${pc.length ? "<br><small class=\"mut\">portail ouvert</small>" : ""}` : "Actif"}</td><td class="r">${u.dossiers}<br>${lim(u)}</td><td class="r"><details class="kebab"><summary class="b sec sm" title="Actions" aria-label="Actions du compte">⋮</summary><div class="kmenu"><button class="b pri sm" data-limites="${U.esc(u.email)}">Appareils, utilisateurs, entités</button> <button class="b sec sm" data-edit-user="${U.esc(u.email)}">Modifier le nom</button> ${u.bloque ? "" : `<button class="b sec sm" data-susplog="${U.esc(u.email)}" data-etat="${u.logiciel_suspendu ? "1" : "0"}" data-portail="${U.esc(pc.map(x => x.nom).join(", "))}">${u.logiciel_suspendu ? "Rétablir l'accès au logiciel" : "Suspendre l'accès au logiciel"}</button>`} <button class="b ${u.bloque ? "sec" : "dan"} sm" data-ban="${U.esc(u.email)}" data-bloque="${u.bloque ? "1" : "0"}" data-portail="${U.esc(pc.map(x => x.nom).join(", "))}">${u.bloque ? "Débloquer le compte" : "Bloquer complètement"}</button> <button class="b sec sm" data-reset="${U.esc(u.email)}">Envoyer un lien de réinitialisation</button> <button class="b sec sm" data-prest="${U.esc(u.email)}" data-ok="${(LIM[u.email] || {}).prestations ? "0" : "1"}">${(LIM[u.email] || {}).prestations ? "Retirer le catalogue des prestations" : "Ouvrir le catalogue des prestations"}</button> <button class="b sec sm" data-srv="${U.esc(u.email)}" data-ok="${(LIM[u.email] || {}).serveur ? "0" : "1"}">${(LIM[u.email] || {}).serveur ? "Retirer l'option serveur interne" : "Ouvrir l'option serveur interne"}</button> <button class="b pri sm" data-lic="${U.esc(u.email)}">Créer une licence</button>${(window.NEXA_CONFIG.adminEmails || []).includes(String(u.email).toLowerCase()) ? "" : ` <button class="b dan sm" data-suppr-user="${U.esc(u.email)}" data-nb="${+u.dossiers || 0}">Supprimer le compte</button>`}</div></details></td></tr>`; }).join("") || `<tr><td colspan="8" class="empty">Aucun utilisateur.</td></tr>`}</tbody></table></div><p class="mut sm">Les mots de passe ne sont ni consultables ni sauvegardés. Le titulaire reçoit un lien sécurisé pour en définir un nouveau. L'accès admin ne peut pas être suspendu depuis cet écran.</p></div>
        ${ACCES.carteAdmin(inst)}
        ${carteVentes}
        <div class="card"><div class="ch">Licences (${licences.length})</div><p class="mut sm">Une licence créée ici s'active toute seule sur chaque appareil où l'utilisateur se connecte avec cet e-mail (ou avec la clé, sur un poste sans compte).</p><div style="overflow-x:auto"><table class="t"><thead><tr><th>Clé</th><th>Titulaire</th><th>Offre</th><th class="r">Appareils</th><th>Fin</th><th>État</th><th></th></tr></thead><tbody>${licences.map(l => `<tr><td class="mono">${U.esc(l.cle)}</td><td>${U.esc(l.email)}</td><td>${U.esc(l.offre)}</td><td class="r">${l.appareils}/${l.postes}</td><td>${l.exp ? U.esc(E.fdate(l.exp)) : "Illimitée"}</td><td>${l.revoquee ? U.pill("Révoquée") : l.exp && l.exp < E.today() ? U.pill("Expiré") : U.pill("Actif")}</td><td class="r">${(l.liste || []).length ? `<button class="b sec sm" data-licapp="${U.esc(l.cle)}">Voir les appareils</button> ` : ""}${l.revoquee ? `<button class="b sec sm" data-licop="retablir" data-cle="${U.esc(l.cle)}">Rétablir</button>` : `<button class="b sec sm" data-licop="liberer" data-cle="${U.esc(l.cle)}">Libérer les appareils</button> <button class="b dan sm" data-licop="revoquer" data-cle="${U.esc(l.cle)}">Révoquer</button>`}</td></tr>`).join("") || `<tr><td colspan="7" class="empty">Aucune licence.</td></tr>`}</tbody></table></div></div>
        <div class="card"><div class="ch">Demandes de suppression (${demandes.filter(d => d.statut === "en_attente").length} en attente)</div><p class="mut sm">L'approbation sauvegarde le dossier, puis le supprime du serveur. Les appareils synchronisés effaceront leur copie lors de leur prochaine connexion.</p><div style="overflow-x:auto"><table class="t"><thead><tr><th>Dossier</th><th>Propriétaire</th><th>Demandeur</th><th>Demandée le</th><th>État</th><th>Décision</th></tr></thead><tbody>${demandes.map(d => { const statut = { en_attente: "En attente", approuvee: "Approuvée", refusee: "Refusée" }[d.statut] || d.statut; return `<tr><td>${U.esc(d.nom_dossier || d.dossier_id)}</td><td>${U.esc(d.owner_email)}</td><td>${U.esc(d.demandeur_email)}</td><td>${U.esc(String(d.demande_le || "").replace("T", " ").slice(0, 16))}</td><td>${U.esc(statut)}</td><td class="r">${d.statut === "en_attente" ? `<button class="b dan sm" data-suppression-decision="refuser" data-id="${U.esc(d.id)}">Refuser</button> <button class="b dan solid sm" data-suppression-decision="approuver" data-id="${U.esc(d.id)}">Approuver et supprimer</button>` : "—"}</td></tr>`; }).join("") || `<tr><td colspan="6" class="empty">Aucune demande.</td></tr>`}</tbody></table></div></div>
        <div class="card"><div class="ch">Dossiers supprimés conservés (${backups.filter(b => b.motif === "suppression").length})</div><p class="mut sm">Chaque dossier supprimé à la demande d'un utilisateur est conservé ici sans limite de durée, avec toutes ses écritures. « Restaurer » le remet en ligne pour son propriétaire, et il revient sur ses appareils.</p><div style="overflow-x:auto"><table class="t"><thead><tr><th>Dossier</th><th>Propriétaire</th><th>Supprimé le</th><th class="r">Opérations</th><th>État</th><th></th></tr></thead><tbody>${backups.filter(b => b.motif === "suppression").map(b => `<tr><td>${U.esc(b.nom || b.dossier_id)}</td><td>${U.esc(b.owner_email)}</td><td>${U.esc(String(b.created_at || "").replace("T", " ").slice(0, 16))}</td><td class="r">${b.operations ?? ""}</td><td>${b.existe ? U.pill("Restauré") : U.pill("Supprimé")}</td><td class="r"><button class="b sec sm" data-restore="${U.esc(b.id)}">Restaurer</button></td></tr>`).join("") || `<tr><td colspan="6" class="empty">Aucun dossier supprimé.</td></tr>`}</tbody></table></div></div>
        <div class="card"><div class="ch">Dossiers en ligne (${totD})</div><div style="overflow-x:auto"><table class="t"><thead><tr><th>Dossier</th><th>Propriétaire</th><th>Pays</th><th>Créé le</th><th class="r">Opérations</th></tr></thead><tbody>${dossiers.map(d => `<tr><td>${U.esc(d.nom)}</td><td>${U.esc(d.owner_email)}</td><td>${U.esc(d.pays || "—")}</td><td>${U.esc(String(d.cree_le || "").slice(0, 10))}</td><td class="r">${d.operations}</td></tr>`).join("") || `<tr><td colspan="5" class="empty">Aucun dossier en ligne.</td></tr>`}</tbody></table></div></div>
        <div class="card"><div class="ch">Sauvegardes de routine (${backups.filter(b => b.motif !== "suppression").length})</div><p class="mut sm">Une sauvegarde par dossier modifié ; celles de plus de 30 jours sont retirées, sauf la dernière de chaque dossier.</p><p class="mut sm">Les restaurations remplacent les données en ligne du dossier par l'état sauvegardé. Les appareils synchronisés récupèrent ensuite cet état.</p><div style="overflow-x:auto"><table class="t"><thead><tr><th>Dossier</th><th>Propriétaire</th><th>Date</th><th></th></tr></thead><tbody>${backups.filter(b => b.motif !== "suppression").map(b => `<tr><td>${U.esc(b.nom || b.dossier_id)}</td><td>${U.esc(b.owner_email)}</td><td>${U.esc(String(b.created_at || "").replace("T", " ").slice(0, 16))}</td><td class="r"><button class="b dan sm" data-restore="${U.esc(b.id)}">Restaurer</button></td></tr>`).join("") || `<tr><td colspan="4" class="empty">Aucune sauvegarde disponible.</td></tr>`}</tbody></table></div></div>`;
      status.textContent = "";
    };
    root.onclick = e => APP.action(async () => {
      const b = e.target.closest("[data-act]");
      if (b && b.dataset.act === "retour") return APP.ecranDossiers();
      if (b && ["chercher", "precedente", "suivante"].includes(b.dataset.act)) { const q = (content.querySelector("[name=q]") || {}).value || ""; if (b.dataset.act === "chercher") { nav.q = q.trim(); nav.page = 0; } else nav.page = Math.max(0, nav.page + (b.dataset.act === "suivante" ? 1 : -1)); return afficher(); }
      if (await ACCES.clicAdmin(e, afficher)) return;
      const srvB = e.target.closest("[data-srv]");
      if (srvB) { const em = srvB.dataset.srv, ok = srvB.dataset.ok === "1";
        if (!(await U.confirm(ok ? "Ouvrir l'option « Serveur interne » au compte " + em + " ? Ses postes pourront synchroniser la comptabilité sur le serveur installé dans ses locaux (prise en compte à la prochaine vérification de la licence)." : "Retirer l'option « Serveur interne » au compte " + em + " ? Ses postes réglés sur le serveur interne arrêteront de s'y synchroniser ; leurs données restent sur chaque poste et sur son serveur.", ok ? "Ouvrir" : "Retirer", !ok))) return;
        await SYNC.admin("option_serveur", { email: em, ok }); U.toast(ok ? "Option serveur interne ouverte pour " + em + "." : "Option serveur interne retirée pour " + em + "."); await afficher(); return; }
      const prB = e.target.closest("[data-prest]");
      if (prB) { const em = prB.dataset.prest, ok = prB.dataset.ok === "1";
        if (!(await U.confirm(ok ? "Ouvrir le catalogue des prestations au compte " + em + " ? Il le verra dans Paramètres à sa prochaine connexion." : "Retirer le catalogue des prestations au compte " + em + " ?"))) return;
        await SYNC.admin("droit_prestations", { email: em, ok }); U.toast(ok ? "Catalogue ouvert pour " + em + "." : "Catalogue retiré pour " + em + "."); await afficher(); return; }
      const limB = e.target.closest("[data-limites]");
      if (limB) { const em = limB.dataset.limites; const cur = (await SYNC.admin("liste", { q: em, page: 0, taille: 10 })).limites || {}; const l = cur[em] || {}; let ok = false;
        await U.modal({ title: "Limites du compte " + em, sub: "Laissez vide pour garder la limite de l'offre. Les appareils s'appliquent tout de suite aux licences du compte ; utilisateurs et entités sont contrôlés par le serveur.", w: 560,
          fields: [{ k: "postes", l: "Appareils (postes) autorisés", t: "num", v: l.postes ?? "", ph: "offre : " + (l.licence_postes ?? "—"), w: "q" }, { k: "utilisateurs", l: "Utilisateurs invités autorisés", t: "num", v: l.utilisateurs ?? "", ph: "illimité", w: "q" }, { k: "entites", l: "Entités (dossiers) autorisées", t: "num", v: l.entites ?? "", ph: "offre", w: "q" },
            { k: "illimite", l: "Tout illimité (entités, utilisateurs et postes sans limite pratique)", t: "chk", v: l.postes >= 100000 && l.entites >= 1000000, w: "full" },
            { k: "note", l: "Note (motif, facture…)", v: l.note || "", w: "full" }],
          onChange: (k, x, md) => { if (k === "illimite" && x) { md.querySelector("[name=postes]").value = 100000; md.querySelector("[name=utilisateurs]").value = 100000; md.querySelector("[name=entites]").value = 1000000; } },
          ok: "Enregistrer", onSave: async v => { if (v.illimite) { v.postes = 100000; v.utilisateurs = 100000; v.entites = 1000000; } try { await SYNC.admin("definir_limites", { email: em, postes: v.postes, utilisateurs: v.utilisateurs, entites: v.entites, note: v.note }); ok = true; return true; } catch (ex) { return ex.message; } } });
        if (ok) { U.toast("Limites enregistrées. Elles s'appliquent à la prochaine vérification de licence des appareils."); await afficher(); } return; }
      if (b && b.dataset.act === "backup") {
        b.disabled = true;
        try { await SYNC.admin("sauvegarder"); U.toast("Sauvegarde créée."); await afficher(); }
        finally { b.disabled = false; }
        return;
      }
      const lic = e.target.closest("[data-lic]");
      if (lic) {
        let cree = null; const actives = licences.filter(l => l.email === lic.dataset.lic && !l.revoquee && !(l.exp && l.exp < E.today()));
        await U.modal({ title: "Créer une licence pour " + lic.dataset.lic, sub: "Elle s'active automatiquement sur les appareils de ce compte dès leur prochaine connexion", w: 560,
          fields: [{ k: "offre", l: "Offre", t: "sel", o: ["Illimitée", "Essentiel", "Entreprise", "Expert", "Solo", "Pro", "Cabinet", "Projets"].map(v => ({ v, t: v })), v: "Illimitée", w: "half" },
            { k: "postes", l: "Nombre d'appareils (vide = celui de l'offre)", t: "num", v: "", w: "half" },
            { k: "duree", l: "Durée", t: "sel", o: [{ v: "", t: "Illimitée (sans fin)" }, { v: "30", t: "1 mois" }, { v: "90", t: "3 mois" }, { v: "182", t: "6 mois" }, { v: "365", t: "1 an" }, { v: "730", t: "2 ans" }], v: "", w: "half" },
            ...(actives.length ? [{ k: "remplacer", l: "Ce compte a déjà " + actives.length + " licence(s) active(s) : " + actives.map(l => l.offre + " (" + l.cle + ")").join(", "), t: "sel", o: [{ v: "oui", t: "Remplacer : révoquer l'ancienne" }, { v: "non", t: "Garder les deux" }], v: "oui", w: "full" }] : [])],
          ok: "Créer et activer",
          onSave: async v => { try { cree = await SYNC.admin("creer_licence", { email: lic.dataset.lic, offre: v.offre, postes: v.postes || null, jours: v.duree || null }); if (v.remplacer === "oui") for (const l of actives) await SYNC.admin("licence_action", { cle: l.cle, op: "revoquer" }); return true; } catch (ex) { return ex.message; } } });
        if (cree) { await U.alert("Licence créée", `<p>Licence <b>${U.esc(cree.offre)}</b> pour <b>${U.esc(cree.email)}</b> :</p><p class="mono" style="font-size:18px">${U.esc(cree.cle)}</p><p class="mut sm">Elle s'active toute seule quand l'utilisateur se connecte avec cet e-mail. Sur un poste sans compte, il saisit l'e-mail et cette clé dans Licence.</p>`); await afficher(); }
        return;
      }
      const licapp = e.target.closest("[data-licapp]");
      if (licapp) {
        const lister = () => licences.find(l => l.cle === licapp.dataset.licapp) || { liste: [] }; const l0 = lister();
        await U.modal({ title: "Appareils de " + l0.email, sub: l0.offre + " · " + l0.cle, w: 640, html: `<div id="licapp">${PAGES.tableAppareils(l0.liste)}</div>`, btns: [["Fermer", "sec", "cancel"]],
          onOpen: md => md.querySelector("#licapp").onclick = ev => APP.action(async () => { const b = ev.target.closest("[data-liberer]"); if (!b) return; if (!(await U.confirm("Libérer « " + b.dataset.nom + " » ? Les autres appareils restent actifs.", "Libérer"))) return; await SYNC.admin("liberer_appareil", { cle: l0.cle, poste: b.dataset.liberer }); await afficher(); md.querySelector("#licapp").innerHTML = PAGES.tableAppareils(lister().liste); U.toast("Appareil libéré."); }) });
        return;
      }
      const fl = e.target.closest("[data-fil]");
      if (fl) {
        const x = fils.find(y => y.id === +fl.dataset.fil); const repondre = async (md, regle) => { await SYNC.admin("assistance_repondre", { id: x.id, reponse: md.querySelector("[name=reponse]").value.trim(), regle }); };
        const v = await U.modal({ title: "Question de " + x.email, sub: [x.version, x.plateforme, x.page].filter(Boolean).join(" · "), w: 680, html: `<div class="aidm" style="max-height:44vh">${PAGES.bulles(x.messages, true)}</div>${(x.erreurs || []).length ? `<details class="sm"><summary>Erreurs techniques jointes</summary><p class="mut sm">${x.erreurs.map(y => U.esc((y.page || "") + " : " + (y.m || ""))).join("<br>")}</p></details>` : ""}`,
          fields: [{ k: "reponse", l: "Votre réponse", t: "area", w: "full", ph: "Le client la verra dans NexaCompta, menu Assistance." }], btns: [["Fermer", "sec", "cancel"], ["Marquer comme réglé", "sec", "ok_regle"], ["Répondre", "pri", "ok"]], confirmClose: false,
          onSave: async (y, act, md) => { try { await repondre(md, act === "ok_regle"); return true; } catch (ex) { return ex.message; } } });
        if (v) await afficher(); return;
      }
      const licop = e.target.closest("[data-licop]");
      if (licop) {
        const op = licop.dataset.licop; const txt = { revoquer: "Révoquer la licence " + licop.dataset.cle + " ? Elle sera retirée des appareils à leur prochaine vérification.", retablir: "Rétablir la licence " + licop.dataset.cle + " ?", liberer: "Libérer tous les appareils de la licence " + licop.dataset.cle + " ? L'utilisateur pourra l'activer sur d'autres appareils." }[op];
        if (!(await U.confirm(txt, { revoquer: "Révoquer", retablir: "Rétablir", liberer: "Libérer" }[op], op === "revoquer"))) return;
        await SYNC.admin("licence_action", { cle: licop.dataset.cle, op }); U.toast("Licence mise à jour."); await afficher(); return;
      }
      const reset = e.target.closest("[data-reset]");
      if (reset) {
        if (!(await U.confirm("Envoyer un lien de réinitialisation du mot de passe à " + reset.dataset.reset + " ?", "Envoyer le lien"))) return;
        await SYNC.admin("reinitialiser_mot_de_passe", { email: reset.dataset.reset });
        U.toast("Lien de réinitialisation envoyé.");
        return;
      }
      const editUser = e.target.closest("[data-edit-user]");
      if (editUser) {
        const user = users.find(u => u.email === editUser.dataset.editUser);
        if (!user) throw new Error("Utilisateur introuvable. Actualisez la liste.");
        const v = await U.modal({ title: "Modifier le nom affiché", sub: "Le nom n'est pas un identifiant de connexion.", w: 480,
          fields: [{ k: "nom", l: "Nom affiché", v: user.nom || "", req: 1, w: "full" }], ok: "Enregistrer",
          onSave: async values => {
            const nom = String(values.nom || "").trim();
            if (!nom || nom.length > 100 || /[\u0000-\u001f\u007f]/.test(nom)) return "Saisissez un nom de 1 à 100 caractères.";
            try { await SYNC.admin("modifier_utilisateur", { email: user.email, nom }); return true; }
            catch (ex) { return ex.message; }
          } });
        if (v) { U.toast("Nom affiché modifié."); await afficher(); }
        return;
      }
      // 3.33 : suspendre le logiciel seul (le portail clients reste ouvert) ou bloquer tout le compte (logiciel et portail)
      const sl = e.target.closest("[data-susplog]");
      if (sl) {
        const suspendre = sl.dataset.etat !== "1", cible = sl.dataset.susplog;
        if (!(await U.confirm(suspendre ? "Suspendre l'accès au logiciel de " + cible + " ? Il ne pourra plus ouvrir NexaCompta ni ses dossiers (le serveur refuse aussi)." + (sl.dataset.portail ? " Le portail clients de " + sl.dataset.portail + " reste ouvert." : "") : "Rétablir l'accès au logiciel de " + cible + " ?", suspendre ? "Suspendre le logiciel" : "Rétablir l'accès", suspendre))) return;
        await SYNC.admin("suspendre_logiciel", { email: cible, suspendu: suspendre });
        U.toast(suspendre ? "Accès au logiciel suspendu" + (sl.dataset.portail ? " ; le portail reste ouvert." : ".") : "Accès au logiciel rétabli.");
        await afficher();
        return;
      }
      const ban = e.target.closest("[data-ban]");
      if (ban) {
        const suspendre = ban.dataset.bloque !== "1", cible = ban.dataset.ban;
        if (!(await U.confirm(suspendre ? "Bloquer complètement le compte " + cible + " ? Il ne pourra plus se connecter nulle part : ni au logiciel, ni au portail clients" + (ban.dataset.portail ? " de " + ban.dataset.portail : "") + ". Pour couper seulement le logiciel, utilisez « Suspendre l'accès au logiciel »." : "Débloquer le compte " + cible + " ?", suspendre ? "Bloquer complètement" : "Débloquer le compte", suspendre))) return;
        await SYNC.admin("suspendre_utilisateur", { email: cible, suspendu: suspendre });
        U.toast(suspendre ? "Compte bloqué (logiciel et portail)." : "Compte débloqué.");
        await afficher();
        return;
      }
      const decision = e.target.closest("[data-suppression-decision]");
      if (decision) {
        const approuver = decision.dataset.suppressionDecision === "approuver";
        const message = approuver
          ? "Approuver la demande et supprimer le dossier en ligne ? Une sauvegarde de récupération sera conservée 30 jours."
          : "Refuser la demande de suppression ?";
        if (!(await U.confirm(message, approuver ? "Approuver et supprimer" : "Refuser", approuver))) return;
        await SYNC.admin("decider_suppression_dossier", { id: decision.dataset.id, approuver });
        U.toast(approuver ? "Demande approuvée. Le dossier a été sauvegardé puis supprimé du serveur." : "Demande refusée.");
        await afficher();
        return;
      }
      const restore = e.target.closest("[data-restore]");
      if (restore) {
        if (!(await U.confirm("Remplacer le dossier en ligne par cette sauvegarde ? Les modifications plus récentes seront remplacées.", "Restaurer", true))) return;
        const r = await SYNC.admin("restaurer", { id: restore.dataset.restore });
        U.toast("Dossier « " + r.nom + " » restauré.");
        await afficher();
      }
    });
    try { await afficher(); } catch (e) { status.textContent = e.message; status.className = "banner warn"; }
  };

  // ---------- exercices d'une entité ----------
  // chaque exercice est un dossier : l'exercice en cours se travaille ; un exercice clos s'ouvre en consultation (lecture et exports)
  APP.ecranExercices = async (id) => {
    if (LICENCE.bloquant()) return APP.ecranBlocageLicence();
    document.body.className = "login-mode"; if (S.cur) await S.fermer();
    const m = S.app.dossiers[id]; const d = await S.rawGet("dossiers", id); if (!m || !d || !S.estAMoi(m)) return APP.ecranDossiers();
    const clos = (d.exercicesClos || []).slice().reverse();
    const statut = x => d.arrete && d.arrete >= x.fin ? U.pill("Arrêté définitivement") : U.pill("Clôturé");
    const ligne = (titre, sous, etiquette, bouton) => `<div class="exo-l"><div class="dav">${U.ico("M7 3h7l5 5v13H7zM14 3v5h5", 18)}</div><div class="grow"><b>${titre}</b><small>${sous}</small></div>${etiquette}${bouton}</div>`;
    U.$("#root").innerHTML = `<div class="dossiers"><div class="ph"><div>${APP.marque(true, U.esc(d.nom))}<h1 style="margin-top:18px">${U.esc(d.nom)} — exercices</h1><p>${U.esc(U.paysInfo(d.pays)[1])} · ${U.esc(d.ref)} · ${U.esc(d.devise)}${d.ifu ? " · IFU " + U.esc(d.ifu) : ""}</p></div>
      <div class="tbtns">${U.btn("← Mes entités", "sec", "retour")}${U.btn("Ouvrir l'exercice suivant", "sec", "suivant")}</div></div>
      <div class="exo-liste">
        ${ligne("Exercice " + U.esc(E.fdate(d.exoDebut)) + " – " + U.esc(E.fdate(d.exoFin)), "Exercice en cours : saisie, factures, paie, déclarations…", U.pill(d.verrou && d.verrou >= d.exoFin ? "Verrouillé" : "En cours"), U.btn("Ouvrir", "pri sm", "", `data-exo="courant"`))}
        ${clos.map((x, i) => ligne("Exercice " + U.esc(E.fdate(x.debut)) + " – " + U.esc(E.fdate(x.fin)), "Consultation et export des documents (journaux, grand livre, balance, états financiers, liasse) — aucune modification possible", statut(x), U.btn("Consulter", "sec sm", "", `data-exo="${clos.length - 1 - i}"`))).join("")}
      </div>
      <p class="mut sm" style="margin-top:14px">« Ouvrir l'exercice suivant » se fait depuis la clôture de l'exercice en cours (Comptabilité › Clôture) : elle calcule le résultat, génère les à-nouveaux et crée le dossier du nouvel exercice ; l'exercice clos reste consultable ici.</p></div>`;
    U.$("#root").onclick = async e => {
      const b = e.target.closest("[data-act],[data-exo]"); if (!b) return; e.preventDefault();
      if (b.dataset.act === "retour") return APP.ecranDossiers();
      if (b.dataset.act === "suivant") { await APP.ouvrirDossier(id); location.hash = "#/clo"; return; }
      if (b.dataset.exo === "courant") return APP.ouvrirDossier(id);
      const x = (d.exercicesClos || [])[+b.dataset.exo]; if (x) return APP.ouvrirDossier(id, false, x);
    };
  };

  APP.ecranBlocageLicence = () => {
    if (APP.webFerme()) return APP._recup ? APP.ecranRecuperation() : APP.ecranInstaller();
    if (LICENCE.etat().type === "compte_requis") { S.session = null; S.app.session = null; APP._surLicence = false; return APP.ecranConnexion(); }
    document.body.className = "login-mode";
    APP._surLicence = true;
    const root = U.$("#root");
    root.innerHTML = `<div class="dossiers"><div class="ph"><div>${APP.marque(true, "Licence")}<h1 style="margin-top:18px">Choisissez votre licence</h1><p>Pour utiliser NexaCompta, choisissez votre licence à vie : Essentiel, Entreprise ou Expert. Vos dossiers restent enregistrés.</p></div>${APP.estAdmin() ? `<div class="tbtns">${U.btn("Gestion des comptes", "sec", "admin")}</div>` : ""}</div><div id="licpc"></div></div>`;
    root.onclick = async e => { if (e.target.closest("[data-act=admin]")) return APP.ecranAdmin(); const a = e.target.closest("[data-act=creercpt],[data-act=cnx]"); if (!a) return; e.preventDefault(); e.stopPropagation();
      if (S.cur) await S.fermer(); S.session = null; S.app.session = null; await S.saveApp(); APP._surLicence = false; APP.ecranConnexion(a.dataset.act === "cnx" ? "in" : "new"); };
    window.PAGES.par.lic(U.$("#licpc"));
  };

  // ---------- licence sans dossier ouvert (achat possible dès qu'il y a Internet) ----------
  APP.ecranLicence = () => {
    document.body.className = "login-mode"; APP._surLicence = true;
    U.$("#root").innerHTML = `<div class="dossiers"><div class="ph"><div>${APP.marque(true, "Licence")}<h1 style="margin-top:18px">Licence NexaCompta</h1><p>${window.MAJ && MAJ.play() ? "Activer" : "Acheter, activer"} ou vérifier la licence de ce poste</p></div><div class="tbtns">${U.btn("← Mes dossiers", "sec", "retour")}</div></div><div id="licpc"></div></div>`;
    U.$(".dossiers .tbtns").onclick = e => { if (e.target.closest("[data-act=retour]")) { APP._surLicence = false; APP.ecranDossiers(); } };
    window.PAGES.par.lic(U.$("#licpc"));
  };

  // ---------- licence du client à l'installation (clé USB de l'éditeur) ----------
  // trois façons : payer tout de suite par FedaPay, « déjà payé à l'éditeur » (vente signée par la clé), ou plus tard (le client achète lui-même)
  APP.licenceInstallation = async () => {
    const s = S.session; if (!s || !s.compte || !(await ACCES.cleEditeur())) return;
    const O = L.OFFRES; let lanc = false; try { lanc = !!((await SYNC.lancement()) || {}).active; } catch (e) {}
    const ttc = (o, srv) => Math.round(((O[o].prix * (lanc ? 0.7 : 1)) + (srv ? O[o].serveur : 0)) * 1.18);
    let fait = null, choix = null;
    await U.modal({ title: "Licence du client", sub: "Compte " + s.email + " · clé de l'éditeur branchée", w: 600, confirmClose: false,
      fields: [{ k: "offre", l: "Offre", t: "sel", o: Object.keys(O).map(o => ({ v: o, t: o + " · " + E.fmt(O[o].prix * (lanc ? 0.7 : 1)) + " F HT" + (lanc ? " (lancement −30 %)" : "") })), v: "Entreprise", w: "half" },
        { k: "serveur", l: "Avec l'option serveur interne", t: "chk", v: S.app.donnees === "serveur", w: "half" },
        { k: "paie", l: "Paiement", t: "sel", o: [{ v: "deja", t: "Déjà payé à l'éditeur (espèces, Mobile Money)" }, { v: "fedapay", t: "Payer maintenant par FedaPay" }, { v: "plus", t: "Plus tard : le client achètera lui-même" }], v: "deja", w: "full" },
        { k: "montant", l: "Montant reçu (F CFA TTC)", t: "num", v: ttc("Entreprise", S.app.donnees === "serveur"), w: "half" },
        { k: "reference", l: "Référence du paiement (reçu, n° Mobile Money)", w: "half" },
        { k: "code", l: "Code secret de votre clé USB", t: "pwd", w: "full" }],
      ok: "Valider",
      onOpen: md => { const f = k => md.querySelector(`[name=${k}]`), bloc = k => f(k).closest(".f");
        const maj = () => { const deja = f("paie").value === "deja"; ["montant", "reference", "code"].forEach(k => bloc(k).hidden = !deja); if (deja && !md._montantTouche) f("montant").value = ttc(f("offre").value, f("serveur").checked); };
        f("montant").addEventListener("input", () => md._montantTouche = true); md.addEventListener("change", maj); maj(); },
      onSave: async v => { choix = v;
        if (v.paie !== "deja") return true;
        if (!String(v.code || "").trim()) return "Saisissez le code secret de votre clé USB.";
        if (!String(v.reference || "").trim()) return "Indiquez la référence du paiement reçu.";
        try { fait = await SYNC.vendreInstallation({ code: v.code, offre: v.offre, serveur: !!v.serveur, montant: E.num(v.montant), reference: v.reference }); return true; } catch (e) { return e.message; } } });
    if (!choix) return;
    if (choix.paie === "deja" && fait) { U.toast("Licence " + choix.offre + (choix.serveur ? " + serveur interne" : "") + " activée pour " + s.email + "."); return APP.ecranDossiers(); }
    if (choix.paie === "fedapay") return window.PAGES.par.acheter(null, choix.offre, { email: s.email, serveur: !!choix.serveur });
    U.toast("Le client pourra acheter sa licence dans Paramètres › Licence.", "info");
  };

  // ---------- emplacement des données (installation) ----------
  APP.choixEmplacement = (actuel) => { const a = actuel || "local"; const opt = (v, titre, texte) => `<label class="lchk"><input type="radio" name="donnees" value="${v}" ${a === v ? "checked" : ""}><span><b>${titre}</b><small>${texte}</small></span></label>`;
    return `<p class="lq"><b>Où garder la comptabilité de ce poste ?</b></p>` +
      opt("local", "Données uniquement sur ce poste", "La comptabilité reste sur cet ordinateur et n'est envoyée sur aucun serveur. Faites vos sauvegardes sur une clé USB ou un disque. Le compte sert seulement à la licence et à la sécurité.") +
      opt("ligne", "Sauvegarde en ligne NexaCompta", "Les dossiers sont copiés en ligne et disponibles sur vos autres postes. Sans Internet, tout fonctionne et l'envoi se fait au retour de la connexion.") +
      opt("serveur", "Serveur interne de l'entreprise (option de la licence)", "Les postes de l'entreprise se synchronisent sur un serveur installé dans vos locaux : la comptabilité ne passe pas par Internet.") +
      `<div class="lsub" data-srvurl hidden>${U.field({ k: "urlInterne", l: "Adresse du serveur interne", ph: "http://192.168.1.10:8080", w: "full" })}</div>` +
      `<label class="lchk lsub" data-lect><input type="checkbox" name="lecture"><span><b>Autoriser la lecture en ligne des photos par le scanner</b><small>Sans sauvegarde en ligne : la photo d'une pièce est envoyée au service de lecture quand vous scannez. Sans cette autorisation, le scanner lit le QR code et le texte sur le poste, et vous complétez la saisie.</small></span></label>`;
  };

  // ---------- compte et sauvegarde en ligne ----------
  APP.activerSauvegarde = async () => {
    let ok = false;
    await U.modal({ title: "Activer la sauvegarde en ligne", sub: "Compte " + S.session.email, w: 480, fields: [{ k: "mdp", l: "Mot de passe de votre compte", t: "pwd", req: 1, w: "full" }, ...(SYNC.cloud() ? [] : [{ k: "url", l: "Serveur en ligne", v: SYNC.urlDefaut(), req: 1, w: "full" }])], ok: "Activer",
      onSave: async v => { try { await SYNC.activerEnLigne(v.mdp, (v.url || "").replace(/\/$/, "")); ok = true; return true; } catch (e) { return e.message; } } });
    if (!ok) return;
    U.toast("Sauvegarde en ligne activée."); if (S.cur) { SYNC.demarrer(); APP.refresh(); } else APP.ecranDossiers();
  };
  APP.creerCompteDepuisLocal = async () => {
    let r = null;
    await U.modal({ title: "Créer un compte", sub: "Vos dossiers de ce poste seront rattachés à ce compte", w: 560, fields: [{ k: "nom", l: "Nom et prénom", v: S.session.nom || "", req: 1, w: "full" }, { k: "email", l: "E-mail", req: 1, w: "full" }, { k: "mdp", l: "Mot de passe (6 caractères minimum)", t: "pwd", req: 1, w: "half" }, { k: "mdp2", l: "Confirmer", t: "pwd", req: 1, w: "half" }, { k: "donnees", l: "Où garder la comptabilité de ce poste ?", t: "sel", o: Object.entries(SYNC.EMPLACEMENTS).filter(([v]) => v !== "serveur").map(([v, t]) => ({ v, t })), v: "local", w: "full" }], ok: "Créer mon compte",
      onSave: async v => { if (v.mdp !== v.mdp2) return "Les deux mots de passe sont différents."; try { r = await SYNC.creerCompte({ ...v, enLigne: true }); await SYNC.choisirEmplacement(v.donnees); return true; } catch (e) { return e.message; } } });
    if (!r) return;
    // les dossiers de l'espace « sans compte » de ce poste deviennent ceux du nouveau compte (c'est la même personne qui les a créés)
    for (const m of Object.values(S.app.dossiers)) if (!m.compte) m.compte = r.email;
    S.session = r; S.app.session = r; S.app.dernierEmail = r.email; await S.saveApp();
    if (S.cur) { APP.migrerProprietaire(); SYNC.demarrer(); APP.refresh(); } else APP.ecranDossiers();
    U.toast(r.info || "Compte créé.", r.info ? "info" : undefined);
  };
  // un dossier local créé sans compte (propriétaire « local ») passe au compte connecté
  APP.migrerProprietaire = () => {
    const D = S.cur, s = S.session; if (!D || !s || !s.compte || (D.users[s.email] && !D.users[s.email]._del)) return;
    const m = S.app.dossiers[D.id] || {}; if (m.partage || (m.compte && m.compte !== s.email)) return;
    const loc = D.users.local;
    if (!(loc && !loc._del) && Object.values(D.users).some(u => !u._del && u.role === "Propriétaire")) return;
    APP._systeme = true;
    try { if (loc && !loc._del) S.del("users", "local"); S.put("users", { id: s.email, email: s.email, nom: s.nom, role: "Propriétaire", actif: true }, { silent: true }); } finally { APP._systeme = false; }
    m.compte = s.email; S.saveApp();
  };

  // ---------- déconnexion ----------
  APP.deconnecter = async () => {
    const cloud = S.session && S.session.mode === "cloud";
    const n = S.cur && cloud ? SYNC.enAttente() : 0;
    const msg = n ? `${n} modification(s) n'ont pas encore été envoyées au serveur. Elles restent enregistrées sur cet ordinateur et partiront à votre prochaine connexion.<br><br>Se déconnecter maintenant ?` : "Se déconnecter de NexaCompta ? Vos dossiers restent enregistrés sur cet ordinateur" + (S.session && S.session.compte ? " : reconnectez-vous avec votre e-mail et votre mot de passe, même sans Internet." : ".");
    if (!(await U.confirm(msg, "Se déconnecter", true))) return;
    try {
      if (n && navigator.onLine) await SYNC.synchroniser().catch(() => {});
      clearInterval(SYNC._iv); clearTimeout(SYNC._deb);
      if (S.cur) await S.fermer();
      // la session en ligne reste attachée au compte : à la reconnexion (même hors ligne), la sauvegarde reprend toute seule
      S.session = null; S.app.session = null; await S.saveApp(); await ESSAI.local();
      try { APP.canal && APP.canal.postMessage({ type: "deconnexion", tab: APP.tabId }); } catch (e) {}
    } catch (e) { console.error(e); }
    history.replaceState(null, "", location.pathname + location.search);
    APP.ecranConnexion(); U.toast("Vous êtes déconnecté.");
  };

  APP.assistantDossier = async () => {
    const pays = window.SEED.pays.map(p => ({ v: p[0], t: p[1] + " (" + p[3] + ", " + p[2] + ")" })).sort((a, b) => a.t.localeCompare(b.t, "fr"));
    const y = new Date().getFullYear();
    let cree = null;
    const SE = window.SECTEURS; const opt = SE ? SE.options() : { secteurs: [], formes: [] };
    const libRef = r => r === "SYCEBNL" ? "SYCEBNL (association, fondation, ONG, projet de développement)" : SE && ["CIMA", "SFD"].includes(r) ? SE.libRef(r) : r;
    await U.modal({ title: "Nouveau dossier", sub: "Le plan comptable, les taxes et les états du pays sont chargés automatiquement, adaptés au type d'entreprise", w: 760,
      fields: [{ k: "nom", l: "Raison sociale", req: 1, w: "full" },
        ...(SE ? [{ k: "secteur", l: "Type d'activité", t: "sel", o: [{ v: "", t: "— Choisir l'activité —" }, ...opt.secteurs], v: "", w: "half" }, { k: "forme", l: "Forme juridique", t: "sel", o: [{ v: "", t: "— Choisir la forme —" }, ...opt.formes], v: "", w: "half" }] : []),
        ...(window.COMMERCE ? [{ k: "profilCom", l: "Activité commerciale (facultatif)", t: "sel", o: [{ v: "", t: "— À régler plus tard (Paramètres › Activité commerciale) —" }, ...Object.entries(COMMERCE.PROFILS).map(([k, p]) => ({ v: k, t: p.lib + " (" + p.ex + ")" }))], v: "", w: "full" }] : []),
        { k: "pays", l: "Pays", t: "sel", o: pays, v: "BJ" }, { k: "ref", l: "Référentiel comptable", t: "sel", o: [{ v: "", t: SE ? "Selon l'activité et le pays (conseillé)" : "Celui du pays" }, ...Object.keys(window.SEED.plans).map(r => ({ v: r, t: libRef(r) }))] }, { k: "exoDebut", l: "Début d'exercice", t: "date", v: y + "-01-01" }, { k: "exoFin", l: "Fin d'exercice", t: "date", v: y + "-12-31" }, { k: "ifu", l: "IFU / identifiant fiscal (Bénin : 13 chiffres, obligatoire)", w: "half", ph: "13 chiffres" }, { k: "tel", l: "Téléphone" }, { k: "adresse", l: "Adresse", w: "full" }],
      after: SE ? `<div class="card secteur-box" id="secRes" hidden></div>` : "",
      onChange: (n, val, md) => { const pc = md.querySelector("[name=profilCom]"); if (pc) { const v0 = U.formVals(md); const sc = SE && SE.secteur ? SE.secteur(v0.secteur) : null; const montrer = !!(sc && (sc.id === "commerce" || (sc.modules || []).includes("stocks"))); pc.closest(".f").hidden = !montrer; if (!montrer) pc.value = ""; }
        if (!SE) return; const v = U.formVals(md); const box = md.querySelector("#secRes"); if (!box) return;
        const ref = SE.referentiel({ ref: v.ref, secteur: v.secteur, forme: v.forme }, (window.SEED.pays.find(p => p[0] === v.pays) || [])[3]);
        const h = SE.resume(v.secteur, v.forme, ref, v.pays); box.hidden = !h; box.innerHTML = h; },
      ok: "Créer le dossier",
      onSave: async v => { v.ifu = String(v.ifu || "").replace(/\s+/g, ""); const fi = SYNC.ifuFormat(v.pays, v.ifu); if (fi) return fi; if (v.pays === "BJ") { try { if (!(await SYNC.ifuLibre(v.ifu))) return "Cet IFU est déjà utilisé par une autre entreprise dans NexaCompta. Un IFU n'appartient qu'à une seule entreprise."; } catch (e) { return "Vérification de l'IFU impossible : " + e.message; } } if (v.exoFin <= v.exoDebut) return "La fin d'exercice doit être après le début."; if (E.days(v.exoDebut, v.exoFin) > 550) return "Un exercice ne peut pas dépasser 18 mois."; cree = await S.nouveauDossier({ ...v, ownerNom: S.session.nom, owner: { email: S.session.email, nom: S.session.nom } }); if (S.session.compte) { S.app.dossiers[cree.id].compte = S.session.email; await S.saveApp(); } return true; } });
    return cree;
  };

  APP._attentes = new Set(); // opérations en cours, avec l'entreprise où elles ont commencé
  APP.ouvrirDossier = async (id, silencieux, exo) => {
    if (APP.webFerme()) return APP._recup ? APP.ecranRecuperation() : APP.ecranInstaller();
    if (!S.estAMoi(S.app.dossiers[id])) { if (!silencieux) U.toast("Ce dossier n'appartient pas à votre compte.", "err"); return APP.ecranDossiers(); }
    // rien d'une entreprise ne reste à l'écran d'une autre : périodes, compte consulté, onglets, pièce scannée en cours
    if (APP._dossierVu !== id) { APP._dossierVu = id; for (const k of ["_per", "_gl", "_eta", "_bnq", "_rap", "_ana", "_bud", "_qs", "_pln", "_facTab", "_stkTab"]) delete PAGES[k]; if (window.SCAN && SCAN._etat) SCAN._etat = null; if (window.RECUR) RECUR._err = ""; }
    U.fermerTout(); await new Promise(r => setTimeout(r, 0));
    // une opération commencée dans une autre entreprise se termine avant l'ouverture de celle-ci (20 secondes au plus)
    { const reste = () => [...APP._attentes].some(x => x.dossier !== id && Date.now() - x.le < 20000); if (reste()) { U.toast("Une opération se termine dans l'entreprise précédente. Celle-ci s'ouvre juste après.", "info"); while (reste()) await new Promise(r => setTimeout(r, 150)); } APP._attentes.clear(); }
    if (S.cur) await S.fermer();
    try { await S.ouvrirExercice(id, exo); } catch (e) { if (!silencieux) U.toast(e.message, "err"); return APP.ecranDossiers(); }
    if (LICENCE.bloquant()) return APP.ecranBlocageLicence();
    if (window.I18N && I18N.suivrePays(S.cur.pays)) return; // la langue du pays est différente : rechargement, le dossier se rouvre
    document.body.className = "";
    APP.migrerProprietaire();
    APP.shell(); U.majDatalists();
    // chaque ouverture de dossier commence sur le tableau de bord (ou sur le scanner, depuis son raccourci)
    const cible = APP._ouvrirSur && !S.consultation ? "#/" + APP._ouvrirSur : "#/acc"; APP._ouvrirSur = null;
    if (location.hash !== cible) location.hash = cible; else APP.route();
    if (S.consultation) return; // exercice clos : ni sauvegarde automatique ni synchronisation (rien ne change)
    S.sauvegardeAuto().catch(() => {});
    if (window.SAUV) SAUV.demarrer();
    SYNC.demarrer();
    // opérations mensuelles : à l'ouverture (après la première synchronisation), puis toutes les heures si le logiciel reste ouvert
    if (window.RECUR) { setTimeout(() => { if (S.cur && S.cur.id === id) RECUR.preparer(); }, 5000); clearInterval(APP._repTimer); APP._repTimer = setInterval(() => { if (S.cur) RECUR.preparer(); }, 36e5); }
    if (window.EMECEF) setTimeout(() => EMECEF.reprendre().catch(() => {}), 4000);
    try { APP.canal && APP.canal.postMessage({ type: "ouvert", id, tab: APP.tabId }); } catch (e) {}
  };

  // ---------- coque ----------
  APP.shell = () => {
    const d = S.cur;
    // 3.28 : bandeau (dossier, recherche, compte), barre de navigation arrondie (un menu = une liste déroulante de ses pages), page, barre d'état ;
    // téléphone : la même navigation s'ouvre par le bouton ☰
    U.$("#root").innerHTML = `<div class="app sage"><header>${APP.marque(false, "v" + APP.version)}<button class="burger" data-act="burger" title="Menu" aria-label="Ouvrir le menu">${U.ico("M4 6h16M4 12h16M4 18h16", 20)}</button><button class="dossier" data-act="dossiers" title="Changer de dossier">${U.ico("M3 7h7l2 2h9v11H3z", 16, "#64748b")}<div><small>Dossier</small><b id="hdNom"></b></div><span class="chev">▾</span></button>
      <div class="exo" id="hdExo"></div><span class="grow"></span>
      <button class="sync" id="hdSync" data-act="sync"></button><div class="umenu"><button class="user" data-act="umenu" title="Mon compte"><div class="av" id="hdAv"></div><div><b id="hdUser"></b><small id="hdRole"></small></div><span class="chev">▾</span></button>
      <div class="udrop" id="udrop" hidden><div class="udh"><b id="udNom"></b><small id="udMail"></small></div>
      <button data-act="dossiers">${U.ico("M3 7h7l2 2h9v11H3z", 16)}<span>Changer de dossier</span></button>
      <button data-act="sync">${U.ico("M4 4v6h6M20 20v-6h-6M5 15a7 7 0 0 0 12 3M19 9A7 7 0 0 0 7 6", 16)}<span id="udSync">Sauvegarde en ligne</span></button>
      <button data-majm="1">${U.ico("M12 3v12M7 10l5 5 5-5M5 21h14", 16)}<span>Mettre à jour le logiciel</span></button>
      <button data-act="signaler">${U.ico("M12 8v5M12 16.5v.5M10.3 3.9L2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", 16)}<span>Assistance</span></button>
      <button data-act="logout" class="dan">${U.ico("M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l-5-5 5-5M5 12h12", 16)}<span>Se déconnecter</span></button></div></div></header>
      <div class="navbar" id="navbar"><nav class="menu" id="menu" aria-label="Menus"></nav><div class="foot" id="foot"></div></div>
      <div class="mvoile" data-act="fermermenu"></div>
      <div class="corps"><main><div id="banner"></div><section class="page" id="page"></section></main></div>
      <footer class="statusbar" id="statusbar"></footer></div>`;
    APP.majEntete();
    U.$("#root").onclick = e => {
      if (!e.target.closest("#menu .grp") && APP._grpOuvert && !APP.mobile()) APP.fermerMenus();
      const ed = e.target.closest("[data-edition]"); if (ed) return PAGES.ouvrirEdition(ed.dataset.edition); // clic hors de la liste déroulante : elle se ferme
      const rt = e.target.closest("[data-rubt]"); if (rt) { APP._rubs = APP._rubs || {}; const k = rt.dataset.rubt; APP._rubs[k] = !APP._rubs[k]; rt.closest(".rub").classList.toggle("open", APP._rubs[k]); return; }
      const gr = e.target.closest("[data-grp]"); if (gr) { APP._grpOuvert = APP._grpOuvert === gr.dataset.grp ? null : gr.dataset.grp; U.$$(".grp").forEach(el => el.classList.toggle("open", el.dataset.g === APP._grpOuvert)); return; }
      if (e.target.closest("[data-act=burger]")) { document.body.classList.toggle("menu-ouvert"); return; }
      if (e.target.closest("[data-act=fermermenu]")) { document.body.classList.remove("menu-ouvert"); return; }
      const m = e.target.closest("[data-nav]"); if (m) { document.body.classList.remove("menu-ouvert"); if (!APP.mobile()) APP.fermerMenus(); location.hash = "#/" + m.dataset.nav; return; }
      const dd = U.$("#udrop");
      const b = e.target.closest("header [data-act], #banner [data-act]"); if (dd && (!b || b.dataset.act !== "umenu")) dd.hidden = true;
      if (!b) return;
      if (b.dataset.act === "umenu") { dd.hidden = !dd.hidden; return; }
      if (b.dataset.act === "dossiers") { e.preventDefault(); const id = S.cur && S.cur.id; id ? APP.ecranExercices(id) : APP.ecranDossiers(); }
      if (b.dataset.act === "sync") { if (b.closest(".udrop") && !S.session.compte) return APP.creerCompteDepuisLocal(); location.hash = "#/syn"; }
      if (b.dataset.act === "signaler") { PAGES._aidDe = location.hash.split("/").slice(0, 2).join("/"); if (PAGES._aid) PAGES._aid.charge = false; location.hash = "#/aid"; return; }
      if (b.dataset.act === "logout") APP.deconnecter();
    };
    document.onkeydown = e => { if (e.key === "Escape" && APP._grpOuvert && !APP.mobile()) APP.fermerMenus(); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); const g = U.$("#page .fsearch, #page input[type=search], #page .pos-q"); g && (g.focus(), g.select && g.select()); } };
  };
  APP.majEntete = () => {
    const d = S.cur; if (!d || !U.$("#hdNom")) return;
    U.$("#hdNom").textContent = d.nom; U.$("#hdExo").textContent = "Exercice " + E.fdate(d.exoDebut) + " – " + E.fdate(d.exoFin) + (S.consultation ? " · consultation (exercice clos)" : d.cloture && d.cloture >= d.exoFin ? " · clôturé" : "");
    U.$("#hdUser").textContent = S.session.nom; U.$("#hdRole").textContent = APP.role(); U.$("#udNom").textContent = S.session.nom; U.$("#udMail").textContent = (S.session.compte ? S.session.email : "Sans compte") + " · " + APP.role(); U.$("#udSync").textContent = !S.session.compte ? "Créer un compte" : SYNC.actif() ? "Sauvegarde en ligne : activée" : "Sauvegarde en ligne : désactivée"; U.$("#hdAv").textContent = (S.session.nom || "?").split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase();
    const nb = S.vals("pieces").filter(p => p.statut !== "valide").length;
    const cnt = k => k === "bro" && nb ? `<b class="cnt">${nb}</b>` : "";
    U.$("#menu").innerHTML = groupes().map(g => {
      if (!g[3]) return APP.peut(g[0]) ? `<button class="mi" data-nav="${g[0]}" data-k="${g[0]}">${U.ico(g[2])}<span>${g[1]}</span></button>` : "";
      const subs = g[3].filter(s => s[0] === "#" || APP.peut(s[0])).filter((s, i, L) => s[0] !== "#" || (L[i + 1] && L[i + 1][0] !== "#")); if (!subs.some(s => s[0] !== "#")) return "";
      // rubriques : titre repliable, puis ses pages
      let html = "", rub = null; const fermer = () => rub ? "</div></div>" : "";
      for (const s of subs) { if (s[0] === "#") { html += fermer(); rub = s[1]; html += `<div class="rub" data-rub="${U.esc(g[0] + ":" + s[1])}"><button class="rh" data-rubt="${U.esc(g[0] + ":" + s[1])}">${U.esc(s[1])}<i class="car">▸</i></button><div class="rubs">`; }
        else html += `<button class="si" data-nav="${s[0]}" data-k="${s[0]}">${s[1]}${cnt(s[0])}</button>`; }
      html += fermer();
      return `<div class="grp" data-g="${g[0]}"><button class="mi gh" data-grp="${g[0]}">${U.ico(g[2])}<span>${g[1]}</span>${g[3].some(s => s[0] === "bro") ? cnt("bro") : ""}<i class="car">▸</i></button><div class="subs">${html}</div></div>`;
    }).join("");
    const et = LICENCE.etat();
    U.$("#foot").innerHTML = `${U.esc(et.texte)}<br>${U.esc(U.paysInfo(d.pays)[1])} · ${U.esc(d.ref)} · ${U.esc(d.devise)}`;
    U.$("#banner").innerHTML = (et.type === "fin_essai" || et.type === "expiree" || et.type === "compte_requis") ? `<div class="banner warn">${U.esc(et.texte)}. Vos données restent consultables et exportables. <a href="#/par/licence">Activer une licence</a></div>` : S.consultation ? `<div class="banner warn">Exercice clos du ${U.esc(E.fdate(S.consultation.debut))} au ${U.esc(E.fdate(S.consultation.fin))} ouvert en consultation : vous pouvez consulter, imprimer et exporter les documents, mais rien ne peut être modifié. <a href="#" data-act="dossiers">Revenir aux exercices</a></div>` : APP.lectureSeule() ? `<div class="banner info">Accès en lecture seule (rôle Auditeur).</div>` : "";
    APP.majSync(); APP.majMenu(); APP.majBarreEtat();
  };
  // ---------- 3.28 : barre de navigation arrondie (listes déroulantes), barre d'état ----------
  // pages d'états : leurs boutons Imprimer / PDF / Excel sont cachés (ils restent utilisés par Éditions en arrière-plan) ;
  // pages de listes : seul l'export de la liste est caché ; les documents (facture, devis, bulletin…) gardent leur impression
  // 3.35 : les pages de consultation ne montrent aucun bouton Imprimer, PDF ou Excel : tout se fait dans Comptabilité › Éditions
  // (les documents d'une opération gardent « Imprimer » dans leur fenêtre et leur menu ⋮, qui ne sont pas dans la page)
  APP.SORTIES_PERMISES = ["edt", "pos"];
  APP.SELECTEUR_SORTIES = "#page .sortie:not(.doc),#page [data-csv],#page [data-pdf]:not(.doc),#page [data-act=xlsx],#page [data-act=zip],#page [data-act=edix],#page [data-act=fec],#page [data-act=archive],#page [data-act=exp],#page [data-act=csv],#page [data-act=print]:not(.doc)";
  APP.masquerSorties = k => { let el = document.getElementById("sorties-ed"); if (!el) { el = document.createElement("style"); el.id = "sorties-ed"; document.head.appendChild(el); }
    el.textContent = APP.SORTIES_PERMISES.includes(k) ? "" : APP.SELECTEUR_SORTIES + "{display:none!important}"; };
  APP.mobile = () => !!(window.matchMedia && window.matchMedia("(max-width:760px)").matches);
  APP.fermerMenus = () => { APP._grpOuvert = null; U.$$("#menu .grp").forEach(el => el.classList.remove("open")); };
  // état de la sauvegarde : dans le bandeau et dans la barre d'état
  APP.majSync = () => { APP._majSync(); const sb = U.$("#sbSync"), h = U.$("#hdSync"); if (sb && h) sb.textContent = h.textContent; };
  // barre d'état : exercice, verrou, référentiel, sauvegarde, utilisateur, version
  APP.majBarreEtat = () => {
    const el = U.$("#statusbar"), d = S.cur; if (!el || !d) return;
    const v = E.verrou(d); const sy = U.$("#hdSync");
    el.innerHTML = [`<span><i class="pt"></i>${U.esc(S.consultation ? "Exercice clos (consultation)" : "Exercice " + d.exoFin.slice(0, 4) + " ouvert")}</span>`, v ? `<span>Période verrouillée au ${U.esc(E.fdate(v))}</span>` : "",
      `<span>${U.esc((d.ref || "") + " · " + U.paysInfo(d.pays)[1] + " · " + (d.devise || ""))}</span>`, `<span>${U.esc(LICENCE.etat().texte || "")}</span>`, `<span class="grow"></span>`,
      `<span id="sbSync">${U.esc(sy ? sy.textContent : "")}</span>`, `<span>${U.esc((S.session && S.session.nom) || "")} · ${U.esc(APP.role())}</span>`, `<span>Version ${U.esc(APP.version)}</span>`].filter(Boolean).join("");
  };
  APP.majMenu = () => {
    let k = (location.hash.split("/")[1] || "acc"); if (k === "sai") k = "ecr";
    U.$$("[data-k]").forEach(b => b.classList.toggle("on", b.dataset.k === k));
    const g = groupes().find(x => x[3] && x[3].some(s => s[0] === k));
    // téléphone : le menu de la page ouverte est déplié ; ordinateur : les listes déroulantes restent fermées après le choix d'une page
    if (APP._dernierePage !== k) { if (APP.mobile()) { if (g) APP._grpOuvert = g[0]; } else APP._grpOuvert = null; }
    APP._dernierePage = k;
    U.$$(".grp").forEach(el => { el.classList.toggle("open", el.dataset.g === APP._grpOuvert); el.classList.toggle("act", !!g && el.dataset.g === g[0]); });
    // rubrique de la page ouverte : dépliée ; les autres gardent l'état choisi par l'utilisateur
    APP._rubs = APP._rubs || {}; const r = U.$(`.si[data-k="${k}"]`)?.closest(".rub"); if (r) APP._rubs[r.dataset.rub] = true;
    U.$$(".rub").forEach(el => el.classList.toggle("open", !!APP._rubs[el.dataset.rub]));
  };
  APP._majSync = () => {
    const el = U.$("#hdSync"); if (!el || !S.cur) return;
    const m = S.app.dossiers[S.cur.id] || {}; const n = SYNC.enAttente();
    if (SYNC.donneesLocales()) { el.className = "sync loc"; el.title = SYNC.EMPLACEMENTS.local; el.innerHTML = `<i></i>Sur ce poste · ${S.app.derniereSauvegarde ? "sauvegardé" : "local"}`; return; }
    if (!SYNC.partageActif(m)) { el.className = "sync loc"; el.innerHTML = `<i></i>Local · ${S.app.derniereSauvegarde ? "sauvegardé" : "non synchronisé"}`; return; }
    if (!navigator.onLine) { el.className = "sync off"; el.innerHTML = `<i></i>Hors ligne · ${n} en attente`; return; }
    if (SYNC.donneesServeur()) { el.className = "sync " + (SYNC.erreur ? "off" : "ok"); el.title = SYNC.EMPLACEMENTS.serveur; el.innerHTML = `<i></i>${SYNC.erreur ? "Serveur interne injoignable" : n ? n + " en attente" : "Serveur interne · à jour"}`; return; }
    el.className = "sync " + (SYNC.erreur ? "off" : "ok"); el.innerHTML = `<i></i>${SYNC.erreur ? "Erreur de synchro" : n ? n + " en attente" : "Synchronisé" + (m.derniereSynchro ? " à " + new Date(m.derniereSynchro).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "")}`;
  };

  // ---------- routeur ----------
  APP.route = () => {
    if (!S.cur) return;
    const parts = location.hash.replace(/^#\//, "").split("/"); const k = parts[0] || "acc";
    const p = window.PAGES[k];
    APP.majMenu();
    const host = U.$("#page"); if (!host) return;
    if (!p) { host.innerHTML = `<div class="card empty-big">Page introuvable.</div>`; return; }
    if (!LICENCE.pageAutorisee(k)) { const o = LICENCE.offreMini(k); host.innerHTML = `<div class="card empty-big"><b>Ce module n'est pas compris dans votre licence ${U.esc(LICENCE.offre())}.</b><p class="mut">Il est inclus dans l'offre ${U.esc(o)}. Changez d'offre dans Paramètres › Licence (vos données sont conservées).</p><a class="b pri" href="#/par/lic">Voir les offres</a></div>`; return; }
    if (!APP.peut(k)) { host.innerHTML = `<div class="card empty-big">Votre rôle (${U.esc(APP.role())}) ne donne pas accès à cette page.</div>`; return; }
    // chaque page repart d'une zone vierge : aucun gestionnaire d'événement d'une page précédente ne survit
    host.onclick = host.ondblclick = host.oninput = host.onchange = host.onkeydown = null;
    APP.masquerSorties(k);
    try { p.render(host, parts.slice(1)); if (window.METIER) METIER.apresRendu(k, host); } catch (e) { console.error(e); host.innerHTML = `<div class="card empty-big">Erreur d'affichage : ${U.esc(e.message)}</div>`; }
    host.scrollTop = 0;
  };
  APP.refresh = () => { if (!S.cur) { if (APP._surLicence && U.$("#licpc")) APP.ecranLicence(); return; } APP.majEntete(); APP.route(); };
  // 3.30 : sur une page d'états, les impressions et exports sont regroupés dans Éditions : un seul bouton y mène
  APP.pageCourante = () => (location.hash.replace(/^#\/?/, "").split("/")[0] || "acc");
  APP.lienEdition = () => { const k = APP.pageCourante(); const id = (!APP.peut || APP.peut("edt")) && window.PAGES && PAGES.EDITION_DE_PAGE && (PAGES.EDITION_DE_PAGE[k] || (PAGES.trouverEdition && PAGES.trouverEdition("pg-" + k) ? "pg-" + k : "")); return id ? `<button class="b sec ed-lien" data-edition="${U.esc(id)}" title="Imprimer, enregistrer en PDF ou exporter en Excel : Comptabilité › Éditions">Ouvrir dans Éditions</button>` : ""; };
  APP.entete = (titre, sous, droite = "") => `<div class="ph"><div><h1>${U.esc(titre)}</h1>${sous ? `<p>${sous}</p>` : ""}</div><div class="tbtns">${droite}${APP.lienEdition()}</div></div>` + APP.avisBrouillons();
  // journaux, balance, états financiers et déclarations ne reprennent que les écritures validées : les brouillons de l'exercice
  // (saisies et écritures générées par les opérations) sont signalés, avec le lien pour les valider
  APP.PAGES_VALIDEES = ["jrn", "gl", "bal", "eta", "dec", "ait", "isc", "lia", "ldg", "pst", "cso"];
  APP.avisBrouillons = () => { try {
    const D = S.cur; const k = (location.hash || "").replace(/^#\/?/, "").split("/")[0]; if (!D || !APP.PAGES_VALIDEES.includes(k)) return "";
    const B = Object.values(D.pieces || {}).filter(p => p && !p._del && p.statut !== "valide" && p.date >= D.exoDebut && p.date <= D.exoFin); if (!B.length) return "";
    const auto = B.filter(p => p.origine).length;
    return `<div class="banner warn avis-brouillons">${B.length} écriture(s) de l'exercice en brouillon${auto ? ", dont " + auto + " générée(s) par les opérations (factures, règlements, paie, espaces métier…)" : ""} : elles ne sont pas encore reprises ici. <a href="#/bro">Validez-les dans Comptabilité › Brouillons</a> pour qu'elles entrent dans la balance, les états financiers et les déclarations.</div>`;
  } catch (e) { return ""; } };
  // 3.32 : message d'erreur clair : une erreur technique est traduite en phrase qui dit quoi faire ; les messages du logiciel restent tels quels
  APP.messageErreur = e => { const m = String((e && e.message) || e || "");
    if (/Failed to fetch|NetworkError|Load failed|ERR_INTERNET|réseau indisponible/i.test(m)) return "Pas de connexion Internet : vos données restent enregistrées sur cet appareil. Réessayez quand le réseau revient.";
    if (/QuotaExceeded|quota/i.test(m)) return "La mémoire de l'appareil est pleine : faites une sauvegarde (Paramètres › Société et licence), puis libérez de la place.";
    if (/^(TypeError|ReferenceError|RangeError|SyntaxError)/.test((e && e.name) || "") || /Cannot read propert|is not a function|is not defined|undefined|null/.test(m))
      return "Une erreur inattendue s'est produite. Vos données ne sont pas touchées. Réessayez ; si elle revient, utilisez Assistance › Signaler un problème (détail : " + m.slice(0, 120) + ").";
    return m || "L'opération n'a pas abouti. Réessayez."; };
  APP.action = async (fn) => { const t = S.cur ? { dossier: S.cur.id, le: Date.now() } : null; if (t) APP._attentes.add(t); try { const r = await fn(); return r; } catch (e) { console.error(e); U.toast(APP.messageErreur(e), "err"); } finally { APP._attentes.delete(t); } };

  // ---------- recherche globale ----------
  APP.rechercher = q => {
    q = (q || "").trim().toLowerCase(); if (!q) return; const d = S.cur; const res = [];
    for (const p of S.vals("pieces")) if ((p.num || "").toLowerCase().includes(q) || (p.lib || "").toLowerCase().includes(q)) res.push(["Pièce", p.num, p.lib, "#/sai/" + p.id]);
    for (const f of S.vals("factures")) if ((f.num || "").toLowerCase().includes(q) || (f.objet || "").toLowerCase().includes(q)) res.push([f.type === "V" ? "Vente" : "Achat", f.num, f.objet || "", "#/" + (f.type === "V" ? "ven" : "ach") + "/" + f.id]);
    for (const t of S.vals("tiers")) if ((t.nom || "").toLowerCase().includes(q) || t.id.toLowerCase().includes(q)) res.push(["Tiers", t.id, t.nom, "#/tie/" + t.id]);
    for (const c of Object.values(d.plan)) if (!c._del && (c.id.startsWith(q) || (q.length > 3 && c.lib.toLowerCase().includes(q)))) res.push(["Compte", c.id, c.lib, "#/gl/" + c.id]);
    U.modal({ title: "Résultats pour « " + q + " »", w: 760, html: res.length ? `<table class="t"><tbody>${res.slice(0, 80).map(r => `<tr class="lnk" data-go="${r[3]}"><td>${U.pill(r[0])}</td><td class="mono">${U.esc(r[1])}</td><td>${U.esc(r[2])}</td></tr>`).join("")}</tbody></table>` : `<p class="mut">Aucun résultat.</p>`, btns: [["Fermer", "sec", "cancel"]],
      onOpen: (md, close) => md.addEventListener("click", e => { const t = e.target.closest("[data-go]"); if (t) { close(null); location.hash = t.dataset.go; } }) });
  };

  // ---------- robustesse ----------
  const journalErreur = (msg) => { try { S.app.erreurs = (S.app.erreurs || []).concat([{ t: new Date().toISOString(), msg: String(msg).slice(0, 400), page: location.hash }]).slice(-50); S.saveApp(); } catch (e) {} };
  let derniereErr = 0;
  const signaler = (msg) => { console.error(msg); journalErreur(msg); if (Date.now() - derniereErr > 1500) { derniereErr = Date.now(); U.toast("Une erreur est survenue, l'action a été interrompue : " + String(msg).replace(/^Error:\s*/, "").slice(0, 160), "err"); } };
  window.addEventListener("error", e => { if (e && e.message && !/ResizeObserver/.test(e.message)) signaler(e.message); });
  window.addEventListener("unhandledrejection", e => { const r = e.reason; signaler(r && r.message ? r.message : r); });
  // même dossier ouvert dans plusieurs onglets : rechargement des changements de l'autre onglet
  try {
    APP.canal = new BroadcastChannel("nexacompta");
    APP.canal.onmessage = async ev => {
      const m = ev.data || {};
      if (m.type === "deconnexion" && m.tab !== APP.tabId && S.session) { clearInterval(SYNC._iv); if (S.cur) await S.fermer(); S.session = null; S.app.session = null; await ESSAI.local(); history.replaceState(null, "", location.pathname); APP.ecranConnexion(); U.toast("Vous avez été déconnecté depuis un autre onglet."); return; }
      if (!S.cur || m.id !== S.cur.id || m.tab === APP.tabId) return;
      if (m.type === "ouvert") APP.canal.postMessage({ type: "deja", id: S.cur.id, tab: APP.tabId });
      if (m.type === "deja") { const b = U.$("#banner"); if (b) b.innerHTML = `<div class="banner warn">Ce dossier est aussi ouvert dans un autre onglet ou une autre fenêtre. Les changements sont partagés automatiquement ; évitez de modifier la même pièce aux deux endroits.</div>`; }
      if (m.type === "maj" && !S.dirty && !document.querySelector(".modal") && !location.hash.startsWith("#/sai")) { await S.ouvrir(S.cur.id); U.majDatalists(); APP.refresh(); }
    };
  } catch (e) {}
  APP.tabId = Math.random().toString(36).slice(2);
  const flush0 = S.flush; S.flush = async () => { const avait = S.dirty && S.cur; await flush0(); if (avait && APP.canal) try { APP.canal.postMessage({ type: "maj", id: S.cur.id, tab: APP.tabId }); } catch (e) {} };
  // nouvelle version installée
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener && navigator.serviceWorker.addEventListener("controllerchange", () => { APP._swPret = true; });

  S.listeners.push(() => { clearTimeout(APP._mt); APP._mt = setTimeout(() => { APP.majSync(); }, 200); });
  // démarrage quand tous les modules sont chargés (js/demarrage.js), une seule fois
  const lancer = () => { if (APP._lance) return; APP._lance = true; APP.boot().then(APP.finSplash, e => { APP.finSplash(); throw e; }).catch(e => { console.error(e); document.body.innerHTML = "<pre style='padding:30px'>Erreur au démarrage : " + U.esc(e.stack || e.message) + "</pre>"; }); };
  if (window.__NEXA_CHARGEUR) { if (window.__NEXA_CHARGEUR.pret) lancer(); else window.addEventListener("nexa:charge", lancer, { once: true }); }
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", lancer); else if (document.readyState) lancer();
})();

// Menu « ⋮ » des comptes : un seul ouvert, placé au-dessus du tableau (non coupé par le défilement), fermé après un choix
document.addEventListener("click", e => { document.querySelectorAll("details.kebab[open]").forEach(d => { if (!d.contains(e.target) || e.target.closest(".kmenu button")) d.open = false; }); });
document.addEventListener("toggle", e => { const d = e.target; if (!d.classList || !d.classList.contains("kebab") || !d.open) return;
  const r = d.querySelector("summary").getBoundingClientRect(), m = d.querySelector(".kmenu"); m.style.position = "fixed"; m.style.right = Math.max(8, innerWidth - r.right) + "px";
  const h = m.offsetHeight; m.style.top = (r.bottom + 4 + h > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + "px"; }, true);
addEventListener("scroll", () => document.querySelectorAll("details.kebab[open]").forEach(d => d.open = false), true);

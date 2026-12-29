/* NexaCompta — stockage local (IndexedDB), journal des modifications, numérotation */
(function () {
  const E = window.ENGINE;
  const COLS = ["plan", "journaux", "rapprochements", "projets", "versements", "liasses", "declarations", "tiers", "pieces", "factures", "reglements", "articles", "mouvements", "immos", "employes", "bulletins", "releves", "pointages", "taxes", "users", "sections", "budgets", "patients", "praticiens", "tarifs", "lits", "rdv", "visites", "beneficiaires", "activites", "membres", "dons", "missions", "classes", "eleves", "notes", "absences", "comptesmb", "operations", "credits", "collectes", "fiches", "opsmetier", "commerce", "revision"];
  const META_KEYS = ["nom", "sigle", "pays", "ref", "devise", "decimales", "exoDebut", "exoFin", "ifu", "rccm", "adresse", "tel", "email", "cloture", "verrou", "arrete", "liaison", "liaisonsOperation", "liaisonIndividuels", "bareme", "notesFacture", "mode", "soldesReleve", "seq", "exercicesClos", "jrnDefaut", "fiscal", "activite", "extournes", "repartitions", "emecef", "numerosLiberes", "correctionsAnterieures", "prevTreso", "recurrences", "comptesNature", "secteur", "formeCode", "forme", "typeEntite", "depots", "caisse", "commercial", "caisses", "clotures", "expertNom", "expertEmail"];
  const DONNEES = ["rapprochements", "projets", "versements", "liasses", "declarations", "tiers", "pieces", "factures", "reglements", "articles", "mouvements", "immos", "employes", "bulletins", "releves", "pointages", "sections", "budgets", "patients", "praticiens", "tarifs", "lits", "rdv", "visites", "beneficiaires", "activites", "membres", "dons", "missions", "classes", "eleves", "notes", "absences", "comptesmb", "operations", "credits", "collectes", "fiches", "opsmetier", "commerce"];
  let idb = null;
  const S = { cur: null, app: null, listeners: [], dirty: false, saving: null };

  // ---------- IndexedDB (repli mémoire si indisponible) ----------
  const mem = { dossiers: {}, app: {}, oplog: {} };
  function openDB() {
    return new Promise(res => {
      try {
        const rq = indexedDB.open("nexacompta", 1);
        rq.onupgradeneeded = () => { const db = rq.result; ["dossiers", "app", "oplog"].forEach(n => db.objectStoreNames.contains(n) || db.createObjectStore(n)); };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  function tx(store, mode, fn) {
    if (!idb) return Promise.resolve(fn(null));
    return new Promise((res, rej) => { const t = idb.transaction(store, mode); const st = t.objectStore(store); let out; const r = fn(st); if (r && "onsuccess" in r) r.onsuccess = () => out = r.result; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); });
  }
  const get = (store, key) => idb ? tx(store, "readonly", st => st.get(key)) : Promise.resolve(mem[store][key]);
  const put = (store, key, val) => idb ? tx(store, "readwrite", st => st.put(val, key)) : Promise.resolve(mem[store][key] = val);
  const del = (store, key) => idb ? tx(store, "readwrite", st => st.delete(key)) : Promise.resolve(delete mem[store][key]);
  const keys = store => idb ? tx(store, "readonly", st => st.getAllKeys()) : Promise.resolve(Object.keys(mem[store]));

  // nom lisible de l'appareil (liste des appareils d'une licence) : « Samsung SM-A125F (Android) », « PC Windows »
  S.nomAppareil = (ua = navigator.userAgent || "") => { const m = /Android [\d.]+; ([^;)]+?)(?: Build|\)|;)/.exec(ua); return m ? m[1].trim() + " (Android)" : /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Windows/.test(ua) ? "PC Windows" : /Mac/.test(ua) ? "Mac" : "Poste"; };
  S.init = async () => {
    idb = await openDB();
    S.persistant = !!idb;
    S.app = (await get("app", "app")) || {};
    // sur PC : identité stable (une réinstallation ne compte pas un appareil de plus) et nom du PC
    let natif = null; try { if (window.nexaNatif && window.nexaNatif.poste) natif = await Promise.race([window.nexaNatif.poste(), new Promise(r => setTimeout(r, 4000))]); } catch (e) { natif = null; }
    if (!S.app.device) S.app.device = { id: natif && natif.id || E.uid(), nom: S.nomAppareil(), creeLe: E.today() };
    if (natif && natif.nom && /^PC Windows$/.test(S.app.device.nom || "")) S.app.device.nom = natif.nom + " (Windows)";
    if (/^(Win32|Win64|Linux.*|Poste|MacIntel|iPhone|iPad)$/.test(S.app.device.nom || "")) S.app.device.nom = S.nomAppareil(); // anciens noms techniques
    if (!S.app.premierLancement) S.app.premierLancement = E.today();
    if (!S.app.dossiers) S.app.dossiers = {};
    if (!S.app.sync) S.app.sync = { url: "", token: "", email: "" };
    await S.saveApp();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  };
  S.saveApp = () => put("app", "app", S.app);

  // ---------- dossiers ----------
  // chaque compte ne voit que ses dossiers ; sans compte, on ne voit que les dossiers sans compte de ce poste
  S.proprio = () => S.session && S.session.compte ? S.session.email : undefined;
  S.estAMoi = m => !!m && (S.proprio() ? m.compte === S.proprio() : !m.compte);
  S.listeDossiers = () => Object.values(S.app.dossiers).filter(S.estAMoi).sort((a, b) => (b.ouvertLe || "").localeCompare(a.ouvertLe || ""));
  S.dossierContientDonnees = d => {
    if (!d) return false;
    if (DONNEES.some(col => Object.values(d[col] || {}).some(Boolean))) return true;
    if (["ifu", "rccm", "adresse", "tel", "email", "notesFacture", "activite"].some(k => String(d[k] || "").trim())) return true;
    if (d.cloture || d.verrou || d.arrete || Object.keys(d.soldesReleve || {}).length || (d.exercicesClos || []).length || Object.values(d.seq || {}).some(Boolean)) return true;
    if (d.liaison && JSON.stringify(d.liaison) !== JSON.stringify(E.liaisonDefaut(d.ref))) return true;
    if (d.liaisonsOperation && E.liaisonsOperationDefaut && JSON.stringify({ ...d.liaisonsOperation, achats: E.liaisonsOperation(d, "achats") }) !== JSON.stringify(E.liaisonsOperationDefaut(d.ref))) return true;
    if (d.liaisonIndividuels === false || (d.mode && d.mode !== "entreprise")) return true;
    if (d.bareme && E.baremeDefaut && JSON.stringify(d.bareme) !== JSON.stringify(E.baremeDefaut(d.pays))) return true;
    if (["fiscal", "extournes", "repartitions", "jrnDefaut", "comptesNature"].some(k => d[k] && (Array.isArray(d[k]) ? d[k].length : Object.keys(d[k]).length))) return true;
    if (Object.values(d.plan || {}).some(x => x && (x._del || x.perso || x._u))) return true;
    if (Object.values(d.taxes || {}).some(x => x && (x._del || x._u))) return true;
    const userRows = Object.values(d.users || {}).filter(x => x && !x._del);
    if (userRows.length > 1 || userRows.some(x => x._u)) return true;
    const journauxDefaut = new Map((E.journauxDefaut ? E.journauxDefaut(d) : []).map(x => [x.id, JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k]) => k !== "_u")))]));
    if (Object.entries(d.journaux || {}).some(([id, x]) => !x || x._del || !journauxDefaut.has(id) || JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k]) => k !== "_u"))) !== journauxDefaut.get(id))) return true;
    return false;
  };
  S.nouveauDossier = async (p) => {
    const seed = window.SEED;
    const paysRow = seed.pays.find(r => r[0] === p.pays) || seed.pays[0];
    const ref = window.SECTEURS ? window.SECTEURS.referentiel(p, paysRow[3]) : (p.ref || paysRow[3]);
    const d = { id: E.uid(), nom: p.nom, sigle: p.sigle || "", pays: paysRow[0], ref, devise: p.devise || paysRow[2], exoDebut: p.exoDebut, exoFin: p.exoFin, ifu: p.ifu || "", rccm: "", adresse: p.adresse || "", tel: p.tel || "", email: p.email || "", cloture: "", liaison: E.liaisonDefaut(ref), liaisonsOperation: E.liaisonsOperationDefaut(ref), liaisonIndividuels: true, bareme: E.baremeDefaut(paysRow[0]), notesFacture: "", mode: "entreprise", seq: {}, soldesReleve: {}, exercicesClos: [], _u: Date.now() };
    d.decimales = E.dec(d);
    COLS.forEach(c => d[c] = {});
    for (const r of (seed.plans[ref] || seed.plans.SYSCOHADA)) d.plan[r[0]] = { id: r[0], lib: r[1], classe: r[2], sens: r[3], lettrable: !!r[4] || E.lettrableDefaut(ref, r[0]), perso: false }; d.lettrDefaut = 1;
    for (const t of seed.taxes.filter(t => t[0] === d.pays)) { const id = t[1]; d.taxes[id] = { id, code: t[1], lib: t[2], taux: t[3], type: t[4], sens: t[5], compte: E.equiv ? E.equiv(ref, t[6]) : t[6], statut: "Actif", verif: t[7], source: t[8] }; }
    const owner = p.owner || { email: S.app.sync.email || "local", nom: p.ownerNom || "Propriétaire" };
    for (const j of E.journauxDefaut(d)) d.journaux[j.id] = { ...j, _u: Date.now() };
    // type d'entreprise (secteur, forme juridique) : comptes de détail, journaux, sections, taxes et réglages fiscaux
    if (window.SECTEURS && (p.secteur || p.forme)) window.SECTEURS.preparer(d, p);
    // activité commerciale choisie à la création (facultatif) : profil principal et fonctions pré-cochées
    if (p.profilCom && window.COMMERCE) { const c = window.COMMERCE.configInitiale(p.profilCom); if (c) d.commercial = c; }
    d.users[owner.email] = { id: owner.email, email: owner.email, nom: owner.nom, role: "Propriétaire", actif: true };
    S.app.dossiers[d.id] = { id: d.id, nom: d.nom, pays: d.pays, ref: d.ref, devise: d.devise, exo: d.exoDebut.slice(0, 4), creeLe: E.today(), ouvertLe: new Date().toISOString(), partage: false, ...(S.proprio() ? { compte: S.proprio() } : {}) };
    await put("dossiers", d.id, d); await put("oplog", d.id, []); await S.saveApp();
    return d;
  };
  S.ouvrir = async (id) => {
    // un dossier de ce poste n'est ouvert que par son compte (sans compte : seulement les dossiers sans compte) ; la liste le
    // filtre déjà, ce contrôle protège aussi les autres chemins (lien direct, autre onglet, synchronisation)
    const meta = S.app.dossiers && S.app.dossiers[id]; if (meta && !S.estAMoi(meta)) throw new Error("Ce dossier appartient à un autre compte de cet appareil : connectez-vous avec ce compte pour l'ouvrir.");
    const d = await get("dossiers", id); if (!d) throw new Error("Dossier introuvable");
    if (d.id !== id) throw new Error("Ce dossier est endommagé : son identifiant ne correspond pas à l'entreprise demandée. Restaurez une sauvegarde.");
    const journal = await S.ecarterEtrangers(id, (await get("oplog", id)) || []); // lu avant de changer de dossier : jamais « nouveau dossier + modifications de l'ancien »
    COLS.forEach(c => d[c] = d[c] || {});
    S.cur = d; S.oplog = journal;
    d.__rev = 0; S.purgerCorbeille(d);
    const liaisonDefauts = E.liaisonDefaut(d.ref);
    if (!Array.isArray(d.liaison) || d.liaison.length < liaisonDefauts.length) {
      d.liaison = liaisonDefauts.map((c, i) => (d.liaison || [])[i] || c); S.dirty = true;
    }
    if (!d.liaisonsOperation) { d.liaisonsOperation = E.liaisonsOperationDefaut(d.ref); S.dirty = true; }
    // même calcul sur chaque poste : rien à envoyer au serveur
    if (E.baremeBJAncien(d)) { d.bareme = E.baremeDefaut("BJ"); if (Object.values(d.employes || {}).some(x => x && !x._del)) d.baremeNote = 1; S.dirty = true; }
    // comptes de tiers lettrables par défaut (une seule fois par dossier ; l'utilisateur peut ensuite décocher)
    if (!d.baremePays) { const pb = E.baremeDefaut(d.pays); if (!((d.bareme || {}).tranches || []).length && (pb.tranches || []).length) d.bareme = pb; d.baremePays = 1; S.dirty = true; }
    if (!d.baremeDefaut) { if (d.pays === "BJ" && !((d.bareme || {}).tranches || []).length) d.bareme = E.BAREME_BJ(); d.baremeDefaut = 1; S.dirty = true; }
    if (!d.lettrDefaut) { for (const c of Object.values(d.plan)) if (c && !c._del && !c.lettrable && E.lettrableDefaut(d.ref, c.id)) { c.lettrable = true; c._u = Date.now(); logOp("plan", c); } d.lettrDefaut = 1; S.dirty = true; }
    // dossiers créés avant la gestion des journaux : journaux par défaut + ceux déjà utilisés
    if (!Object.keys(d.journaux).length) { for (const j of E.journauxDefaut(d)) { d.journaux[j.id] = { ...j, _u: Date.now() }; logOp("journaux", d.journaux[j.id]); } for (const p of Object.values(d.pieces)) if (p && !p._del && p.jrn && !d.journaux[p.jrn]) { d.journaux[p.jrn] = { id: p.jrn, code: p.jrn, lib: p.jrn, type: "Opérations diverses", compte: "", actif: true, _u: Date.now() }; logOp("journaux", d.journaux[p.jrn]); } S.dirty = true; }
    if (!d.brouillonsBR) { const lib = (d.numerosLiberes || []).slice();
      for (const p of Object.values(d.pieces)) if (p && !p._del && p.statut !== "valide" && p.num && !/^BR-/.test(p.num)) { lib.push(p.num); p.num = S.prochainNumero("BR", "BR-"); p._u = Date.now(); logOp("pieces", p); }
      if (lib.length) d.numerosLiberes = [...new Set(lib)]; d.brouillonsBR = 1; S.dirty = true; }
    S._justifs = (await get("app", "justifidx_" + id)) || {};
    if (!d.justifsIndexes) { for (const p of Object.values(d.pieces)) if (p && !p._del && !S._justifs[p.id] && (p.justif || p.scan)) { const v = await get("app", "cle_justif_" + p.id).catch(() => null); if (v) S._justifs[p.id] = { ...(p.justif || { nom: "photo scannée" }), enLigne: false }; }
      await put("app", "justifidx_" + id, S._justifs); d.justifsIndexes = 1; S.dirty = true; }
    const manq = (d.liaison || liaisonDefauts).filter(c => c && !E.compte(d, c));
    for (const c of manq) { if (!S.creerSousCompte(c)) { d.plan[c] = { id: c, lib: (E.LIAISON_NOMS[(d.liaison || liaisonDefauts).indexOf(c)] || "Compte " + c), classe: +c[0] || 0, sens: "D", lettrable: false, perso: true, _u: Date.now() }; logOp("plan", d.plan[c]); } }
    if (manq.length) S.dirty = true;
    for (const type of ["achats", "immobilisations"]) for (const mapping of E.liaisonsOperation(d, type)) {
      const c = String(mapping.compte || "").trim();
      if (!c || E.compte(d, c)) continue;
      if (!S.creerSousCompte(c)) { d.plan[c] = { id: c, lib: mapping.nom || ("Compte " + c), classe: +c[0] || 0, sens: "D", lettrable: false, perso: true, _u: Date.now() }; logOp("plan", d.plan[c]); }
      S.dirty = true;
    }
    if (!d.liaisonIndividuels) {
      const liaisonTiers = type => E.liaison(d, ({ Client: 1, Fournisseur: 4, Salarié: 11, Organisme: 10 })[type] || 1);
      for (const t of Object.values(d.tiers)) if (t && !t._del && (!t.compte || t.compte === liaisonTiers(t.type))) {
        S.put("tiers", { ...t, compte: S.nouveauSousCompte(liaisonTiers(t.type), t.nom) }, { silent: true });
      }
      for (const emp of Object.values(d.employes)) if (emp && !emp._del) {
        const t = d.tiers[emp.id]; const base = E.liaison(d, 11);
        if (!t || !t.compte || t.compte === base) S.put("tiers", { ...(t || {}), id: emp.id, nom: emp.nom, type: "Salarié", compte: S.nouveauSousCompte(base, emp.nom) }, { silent: true });
      }
      d.liaisonIndividuels = true; S.setMetaSilencieux();
    }
    S.nommerComptesTiers();
    if (S.app.dossiers[id]) { S.app.dossiers[id].ouvertLe = new Date().toISOString(); S.app.dossiers[id].ifu = d.ifu || ""; await S.saveApp(); }
    S.app.dernierDossier = id; await S.saveApp();
    return d;
  };
  S.fermer = async () => { if (!S.consultation) await S.flush(); S.cur = null; S.oplog = []; S.consultation = null; S.dirty = false; };
  // exercice clos ouvert en consultation : mêmes données, bornées à cet exercice, sans aucun enregistrement
  S.ouvrirExercice = async (id, exo) => {
    const d = await S.ouvrir(id);
    if (exo && exo.debut && exo.fin && exo.fin < d.exoDebut) {
      S.consultation = { debut: exo.debut, fin: exo.fin, courant: { debut: d.exoDebut, fin: d.exoFin } };
      d.exoDebut = exo.debut; d.exoFin = exo.fin; S.dirty = false;
      d.exercicesClos = (d.exercicesClos || []).filter(x => x.fin < exo.debut); // les exercices postérieurs n'existent pas encore pour celui-ci
    } else S.consultation = null;
    return d;
  };
  const retirerDossierLocal = async id => {
    if (S.cur && S.cur.id === id) { S.cur = null; S.oplog = []; S.dirty = false; }
    await del("dossiers", id); await del("oplog", id);
    delete S.app.dossiers[id];
    if (S.app.dernierDossier === id) S.app.dernierDossier = null;
    await S.saveApp();
  };
  S.supprimerDossier = async id => {
    const d = await get("dossiers", id);
    if (S.dossierContientDonnees(d)) throw new Error("Ce dossier contient des informations. Sa suppression est protégée et nécessite une demande approuvée par le propriétaire du logiciel.");
    await retirerDossierLocal(id);
  };
  S.appliquerSuppressionApprouvee = retirerDossierLocal;

  // ---------- corbeille : ce qui a été supprimé depuis 30 jours ----------
  // Gardée dans le dossier de cet appareil (et dans ses sauvegardes), jamais envoyée au serveur. Un « lot » réunit ce qu'une même action a supprimé.
  // Les écritures générées (facture, paie…) supprimées seules ne sont pas proposées : elles se recréent depuis leur module.
  const HORS_CORBEILLE = ["plan", "users", "liasses"], JOURS_CORBEILLE = 30;
  const versCorbeille = (d, col, rec, lot, par) => { if (!rec || rec._del || HORS_CORBEILLE.includes(col)) return; (d.corbeille = d.corbeille || []).push({ lot, t: Date.now(), par, col, rec: JSON.parse(JSON.stringify(rec)) }); if (d.corbeille.length > 3000) d.corbeille.splice(0, d.corbeille.length - 3000); };
  const genere = x => (x.col === "pieces" && (x.rec.origine || x.rec.jrn === "AN")) || (x.col === "mouvements" && x.rec.origine);
  const lotsCorbeille = d => { const m = new Map(); for (const x of d.corbeille || []) { if (!m.has(x.lot)) m.set(x.lot, []); m.get(x.lot).push(x); } return m; };
  S.purgerCorbeille = (d, maintenant = Date.now()) => { if (!d.corbeille) return; const lim = maintenant - JOURS_CORBEILLE * 864e5; const ok = new Set(); for (const [lot, L] of lotsCorbeille(d)) if (L.some(x => !genere(x)) && L.some(x => x.t >= lim)) ok.add(lot); d.corbeille = d.corbeille.filter(x => ok.has(x.lot)); };
  // [{ lot, t, par, col, rec, n }] : l'élément principal de chaque suppression, du plus récent au plus ancien
  S.corbeille = (d = S.cur) => { const R = []; for (const [lot, L] of lotsCorbeille(d)) { const p = L.filter(x => !genere(x)); if (!p.length) continue; const vivants = p.filter(x => { const c = (d[x.col] || {})[x.rec.id]; return c && !c._del; }); if (vivants.length) continue; R.push({ lot, t: p[0].t, par: p[0].par, col: p[0].col, rec: p[0].rec, n: p.length, jours: Math.max(0, Math.ceil((p[0].t + JOURS_CORBEILLE * 864e5 - Date.now()) / 864e5)) }); } return R.sort((a, b) => b.t - a.t); };
  S.restaurer = lot => {
    const d = S.cur; const L = (d.corbeille || []).filter(x => x.lot === lot); if (!L.length) throw new Error("Élément introuvable dans la corbeille.");
    const la = (col, id) => { const r = (d[col] || {})[id]; return r && !r._del ? r : L.some(x => x.col === col && x.rec.id === id); };
    const exige = (col, id, quoi) => { if (id && !la(col, id)) throw new Error("Restaurez d'abord " + quoi + " : il a aussi été supprimé."); };
    for (const { col, rec } of L) {
      const c = (d[col] || {})[rec.id]; if (c && !c._del) throw new Error("Cet élément existe déjà : il n'est plus à restaurer.");
      if (col === "pieces") S.verifierEcriture(rec, null);
      if (["factures", "reglements"].includes(col)) exige("tiers", rec.tiers, "le client ou le fournisseur");
      if (col === "factures") for (const l of rec.lignes || []) exige("articles", l.article, "l'article « " + (l.des || "") + " »");
      if (col === "mouvements") { exige("articles", rec.article, "l'article"); const q = rec.type === "Sortie" ? E.num(rec.qte) : -E.num(rec.qte); if ((rec.type === "Sortie" || rec.type === "Ajustement") && q > 0 && E.stockDisponible(d, rec.article, rec.date) < q - 1e-9) throw new Error("Stock insuffisant pour remettre cette sortie."); }
      if (col === "reglements" && rec.facture) { exige("factures", rec.facture, "la facture"); const f = d.factures[rec.facture]; if (f && !f._del) { if (f.statut !== "Comptabilisée") throw new Error("La facture " + f.num + " n'est plus comptabilisée : comptabilisez-la d'abord."); if ((E.facEnDevise(d, f) ? E.regDev(d, rec) : E.num(rec.montant)) > E.facReste(d, f) + 0.005) throw new Error("La facture " + f.num + " a été réglée entre-temps : ce règlement dépasserait le reste dû."); } }
      if (col === "bulletins") { exige("employes", rec.employe, "l'employé"); if (S.vals("bulletins").some(b => b.employe === rec.employe && b.periode === rec.periode)) throw new Error("Un bulletin existe déjà pour cet employé et cette période."); }
      if (col === "articles" && S.vals("articles").some(a => a.code === rec.code)) throw new Error("Un autre article porte déjà le code " + rec.code + ".");
      if (col === "budgets" || col === "declarations") { /* même identifiant : déjà contrôlé ci-dessus */ }
    }
    const ordre = { tiers: 0, articles: 0, employes: 0, pieces: 1 }; let n = 0;
    for (const { col, rec } of L.slice().sort((a, b) => (ordre[a.col] ?? 2) - (ordre[b.col] ?? 2))) {
      const r = JSON.parse(JSON.stringify(rec));
      if (["pieces", "factures"].includes(col) && r.num && S.vals(col).some(x => x.num === r.num)) { const s = S.cleSerie(col, r); if (s) { r.num = S.prochainNumero(s[0], /^(.*-)\d+$/.exec(r.num)[1]); r.numLe = Date.now(); } } // numéro repris entre-temps
      S.put(col, r, { silent: true }); n++;
    }
    const p = L.find(x => !genere(x)) || L[0]; d.corbeille = d.corbeille.filter(x => x.lot !== lot); S.audit("Restauration", p.col, p.rec); S.touch(); return { n, col: p.col, rec: d[p.col][p.rec.id] };
  };
  S.viderCorbeille = lot => { const d = S.cur; d.corbeille = lot ? (d.corbeille || []).filter(x => x.lot !== lot) : []; S.touch(); };

  // ---------- écriture des données ----------
  const user = () => (S.session && S.session.email) || "local";
  function logOp(col, rec) {
    S.oplog.push({ col, id: rec.id, rec: JSON.parse(JSON.stringify(rec)), u: rec._u, dev: S.app.device.id, dos: S.cur.id }); // dos : sceau de l'entreprise, vérifié à l'ouverture, à l'envoi et par le serveur
    if (S.oplog.length > 200000) S.oplog = S.oplog.slice(-200000);
  }
  S.put = (col, rec, opt = {}) => {
    const d = S.cur; if (!d) throw new Error("Aucun dossier ouvert");
    if (!rec.id) rec.id = E.uid();
    const old = d[col][rec.id];
    rec._u = Date.now(); rec._by = user(); rec._dev = S.app.device.id; if (!rec._c) rec._c = (old && old._c) || rec._u;
    d[col][rec.id] = rec; logOp(col, rec);
    if (!opt.silent) S.audit(old ? "Modification" : "Création", col, rec);
    S.touch(); return rec;
  };
  // enregistrement en lot (reprise de données) : une seule notification et une seule trace d'audit
  // sceau d'entreprise : une modification qui porte le sceau d'un autre dossier est mise de côté (jamais appliquée, jamais envoyée, jamais perdue)
  S.ecarterEtrangers = async (id, L) => {
    const autres = L.filter(o => o && o.dos && o.dos !== id); if (!autres.length) return L;
    const k = "quarantaine_" + id; await put("app", k, ((await get("app", k)) || []).concat(autres.map(o => ({ ...o, le: new Date().toISOString() }))).slice(-500));
    console.error("Sceau d'entreprise : " + autres.length + " modification(s) d'un autre dossier mise(s) de côté."); return L.filter(o => !autres.includes(o));
  };
  // corrige un enregistrement DANS l'entreprise voulue, même si l'utilisateur en a ouvert une autre pendant une attente (réponse de la DGI, envoi…)
  S.corrigerDans = async (dossier, col, id, champs, audit) => {
    if (S.cur && S.cur.id === dossier) { const r = S.put(col, { ...S.cur[col][id], ...champs, id }); if (audit) S.audit(audit.a, col, { id, lib: audit.lib }); return r; }
    const d = await get("dossiers", dossier), J = (await get("oplog", dossier)) || []; if (!d || d.id !== dossier) throw new Error("Dossier introuvable.");
    if (S.cur && S.cur.id === dossier) return S.corrigerDans(dossier, col, id, champs, audit); // rouvert entre-temps
    const t = Date.now(); const r = { ...((d[col] || {})[id] || {}), ...champs, id, _u: t, _by: user(), _dev: S.app.device.id }; if (!r._c) r._c = t;
    (d[col] = d[col] || {})[id] = r; J.push({ col, id, rec: JSON.parse(JSON.stringify(r)), u: t, dev: S.app.device.id, dos: dossier });
    await put("dossiers", dossier, d); await put("oplog", dossier, J); return r;
  };
  S.putMany = (col, recs, libAudit) => {
    const d = S.cur; if (!d) throw new Error("Aucun dossier ouvert"); const t = Date.now();
    if (col === "pieces") for (const rec of recs) S.verifierEcriture(rec, d.pieces[rec.id]);
    for (const rec of recs) { if (!rec.id) rec.id = E.uid(); const old = d[col][rec.id]; rec._u = t; rec._by = user(); rec._dev = S.app.device.id; if (!rec._c) rec._c = (old && old._c) || t; d[col][rec.id] = rec; logOp(col, rec); }
    if (recs.length) S.audit("Import", col, { id: "lot", lib: (libAudit || "Import") + " : " + recs.length }); S.touch(); return recs.length;
  };
  S.del = (col, id, opt = {}) => {
    const d = S.cur; const old = d[col][id]; if (!old) return;
    if (col === "pieces" && S.intangible(old) && !opt.systeme) throw new Error("La pièce " + old.num + " est validée : elle ne peut pas être supprimée. Utilisez la contre-passation.");
    if (col === "pieces") S.verifierEcriture(null, old);
    versCorbeille(d, col, old, S._lot || (setTimeout(() => S._lot = null, 0), S._lot = E.uid()), user());
    const rec = { id, _del: true, _u: Date.now(), _by: user(), _dev: S.app.device.id };
    d[col][id] = rec; logOp(col, rec); S.audit("Suppression", col, old); S.touch();
  };
  S.setMeta = (fields) => {
    const d = S.cur; Object.assign(d, fields); d._u = Date.now();
    const rec = { id: "meta", _u: d._u }; META_KEYS.forEach(k => rec[k] = d[k]);
    logOp("meta", rec); S.audit("Paramètres", "meta", { id: "meta" }); S.touch();
    if (S.app.dossiers[d.id]) Object.assign(S.app.dossiers[d.id], { nom: d.nom, pays: d.pays, ref: d.ref, devise: d.devise, exo: d.exoDebut.slice(0, 4), ifu: d.ifu || "" }), S.saveApp();
  };
  // modification simultanée : l'enregistrement a-t-il été changé (par un autre poste ou utilisateur) depuis son ouverture ?
  S.modifieDepuis = (col, id, u0) => { const r = S.cur && S.cur[col] && S.cur[col][id]; if (!r || !u0 || !r._u || r._u <= u0) return null; if (r._dev === S.app.device.id && r._by === user()) return null; return { par: r._by || "un autre poste", le: r._u, supprime: !!r._del }; };
  // piste d'audit chaînée : chaque entrée porte l'empreinte de la précédente (une entrée modifiée ou retirée casse la chaîne)
  S.audit = (action, col, rec) => {
    const d = S.cur; d.journal = d.journal || [];
    const prec = d.journal.length ? d.journal[d.journal.length - 1].h || "" : (d.journalAncre || "");
    const e = { t: new Date().toISOString(), u: user(), dev: S.app.device.id, a: action, col, id: rec.id, lib: rec.num || rec.nom || rec.lib || rec.code || rec.id };
    e.h = E.sha256(prec + "|" + JSON.stringify([e.t, e.u, e.dev, e.a, e.col, e.id, e.lib])).slice(0, 32);
    d.journal.push(e);
    if (d.journal.length > 20000) { const ret = d.journal.splice(0, d.journal.length - 20000); d.journalAncre = ret[ret.length - 1].h || ""; }
  };
  // contrôle de la chaîne : index de la première entrée altérée, ou -1
  S.verifierAudit = (d = S.cur) => { const J = d.journal || []; let prec = d.journalAncre || "";
    for (let i = 0; i < J.length; i++) { const e = J[i]; if (!e.h) { prec = ""; continue; } const h = E.sha256(prec + "|" + JSON.stringify([e.t, e.u, e.dev, e.a, e.col, e.id, e.lib])).slice(0, 32); if (h !== e.h) return i; prec = e.h; } return -1; };
  S.vals = col => Object.values(S.cur[col] || {}).filter(r => r && !r._del);
  S.touch = () => { if (S.cur) S.cur.__rev = (S.cur.__rev || 0) + 1; S.dirty = true; clearTimeout(S._t); S._t = setTimeout(S.flush, 300); S.listeners.forEach(f => { try { f(); } catch (e) {} }); };
  S.flush = async () => {
    if (!S.cur || !S.dirty) return; S.dirty = false;
    if (S.consultation) return; // exercice clos en consultation : rien n'est enregistré
    const D = S.cur, J = S.oplog; // le dossier peut changer pendant l'écriture : chaque journal reste avec son entreprise
    try { await put("dossiers", D.id, D); await put("oplog", D.id, J); }
    catch (e) { S.dirty = true; console.error(e); if (window.UI) UI.toast("Échec d'enregistrement local : " + e.message, "err"); }
  };
  window.addEventListener("beforeunload", () => { if (S.dirty) S.flush(); });

  // ---------- numérotation ----------
  // numérotation : pièces (journaux, brouillons) et factures ont une suite unique pour tout le dossier (VE-000012), quel que
  // soit le poste ; si deux postes proposent le même numéro, le serveur le laisse au premier validé et donne le suivant à
  // l'autre. Les codes qui servent d'identifiant d'enregistrement (employés, articles, immobilisations) gardent le code du
  // poste, car un identifiant ne peut pas être renuméroté après coup.
  const SERIES_GLOBALES = /^(P.+|BR|FV|AVV|DV|FA|AVA)$/;
  const COL_SERIE = c => /^(FV|AVV|DV|FA|AVA)$/.test(c) ? "factures" : "pieces";
  const maxSerie = (d, col, prefixe) => { let m = 0; const L = prefixe.length; for (const r of Object.values(d[col] || {})) { if (!r || r._del || !r.num || !r.num.startsWith(prefixe)) continue; const x = r.num.slice(L); if (/^\d+$/.test(x) && +x > m) m = +x; } return m; };
  // clé de compteur d'un numéro reçu d'un autre poste (pour que la suite locale reparte au-delà)
  const PREF_FAC = { "FV-": "FV", "AV-": "AVV", "DV-": "DV", "FA-": "FA", "AF-": "AVA" };
  S.cleSerie = (col, rec) => { const m = /^(.*-)(\d+)$/.exec((rec && rec.num) || ""); if (!m) return null; const k = col === "factures" ? PREF_FAC[m[1]] : m[1] === "BR-" ? "BR" : rec.jrn && m[1] === rec.jrn + "-" ? "P" + rec.jrn : null; return k ? [k, +m[2]] : null; };
  S.prochainNumero = (cle, prefixe, largeur = 6) => {
    const d = S.cur; const seq = Object.assign({}, d.seq || {});
    const globale = SERIES_GLOBALES.test(cle);
    const dev = !globale && S.app.dossiers[d.id] && S.app.dossiers[d.id].partage ? (S.app.dossiers[d.id].codePoste || "") : "";
    const k = cle + (dev ? "-" + dev : "");
    // la suite repart du plus grand numéro connu (reçus des autres postes compris), jamais en arrière
    const n = (k in seq || !globale ? seq[k] || 0 : maxSerie(d, COL_SERIE(cle), prefixe)) + 1;
    seq[k] = n; d.seq = seq; S.setMetaSilencieux();
    return prefixe + (dev ? dev + "-" : "") + String(n).padStart(largeur, "0");
  };
  S.setMetaSilencieux = () => { const d = S.cur; const rec = { id: "meta", _u: Date.now() }; META_KEYS.forEach(k => rec[k] = d[k]); logOp("meta", rec); S.touch(); };

  // ---------- comptes ----------
  S.creerSousCompte = (c, lib) => { const d = S.cur; if (E.compte(d, c) || !E.parentConnu(d, c)) return false; let par = null; for (let i = c.length - 1; i > 0 && !par; i--) par = E.compte(d, c.slice(0, i)); d.plan[c] = { id: c, lib: String(lib || "").trim() || E.libCompte(d, c), classe: +c[0], sens: par ? par.sens : "D", lettrable: (par ? !!par.lettrable : false) || E.lettrableDefaut(d.ref, c), perso: true, _u: Date.now() }; logOp("plan", d.plan[c]); return true; };
  S.nouveauSousCompte = (parent, lib) => {
    const d = S.cur; parent = String(parent || "").trim();
    if (!E.compte(d, parent)) throw new Error("Compte collectif inconnu : " + parent);
    const maxLargeur = Math.min(5, 12 - parent.length), depart = Math.min(3, maxLargeur);
    if (maxLargeur < 1) throw new Error("Le compte " + parent + " est trop long pour créer un sous-compte.");
    const existants = new Set(Object.keys(d.plan));
    for (let largeur = depart; largeur <= maxLargeur; largeur++) for (let n = 1; n < 10 ** largeur; n++) {
      const c = parent + String(n).padStart(largeur, "0");
      if (!existants.has(c) && S.creerSousCompte(c, lib)) return c;
    }
    throw new Error("Aucun sous-compte disponible sous " + parent + ".");
  };
  // les comptes individuels portaient l'intitulé du compte collectif (« Clients », « Fournisseurs… ») : ils prennent le nom de leur tiers.
  // Un intitulé choisi par l'utilisateur n'est jamais remplacé.
  S.nommerComptesTiers = () => { const d = S.cur; const u = S.session && d.users[S.session.email]; if (u && !["Propriétaire", "Administrateur", "Comptable"].includes(u.role)) return 0; let n = 0; const qui = {}; for (const t of Object.values(d.tiers)) if (t && !t._del && t.compte && t.nom) (qui[t.compte] = qui[t.compte] || []).push(t);
    for (const [c, L] of Object.entries(qui)) { const k = E.compte(d, c); if (!k || !k.perso || L.length !== 1) continue; let par = null; for (let i = c.length - 1; i > 0 && !par; i--) par = E.compte(d, c.slice(0, i)); if (!par || k.lib !== par.lib || k.lib === L[0].nom) continue; k.lib = L[0].nom; k._u = Date.now(); logOp("plan", k); n++; }
    if (n) S.touch(); return n; };
  S.assurerComptes = (comptes) => { let n = 0; for (const c of comptes) if (S.creerSousCompte(String(c || "").trim())) n++; if (n) S.touch(); return n; };

  // ---------- pièces comptables ----------
  // garde commune : période verrouillée et comptes interdits (le serveur applique les mêmes règles)
  S.verifierEcriture = (p, old) => { const d = S.cur; const v = E.verrou(d);
    if (v && ((p && p.date && p.date <= v) || (old && old.date && old.date <= v))) throw new Error("Période verrouillée jusqu'au " + E.fdate(v) + " : écriture non modifiable.");
    const ci = [p, old].filter(Boolean).flatMap(x => (x.lignes || []).map(l => l.compte)).filter(c => c && E.compteInterdit(d, c));
    if (ci.length) throw new Error("Compte(s) interdit(s) pour votre accès : " + [...new Set(ci)].join(", ") + "."); };
  // une écriture validée saisie à la main est intangible (SYSCOHADA, AUDCIF art. 19) : on la corrige par contre-passation.
  // Les écritures générées par un module (facture, paie, clôture…) restent gérées par leur module ; les à-nouveaux par le Report à nouveau.
  S.intangible = old => !!(old && !old._del && old.statut === "valide" && !old.origine && old.jrn !== "AN");
  S.enregistrerPiece = (p, statut, opt = {}) => {
    const d = S.cur; const old = p.id && d.pieces[p.id];
    if (S.intangible(old) && !opt.systeme && E.empreintePiece(old) !== E.empreintePiece({ ...p, num: old.num })) throw new Error("La pièce " + old.num + " est validée : elle ne peut plus être modifiée. Corrigez-la par une contre-passation.");
    // AUDCIF art. 22 : une opération dont la date de valeur tombe dans une période close est enregistrée au premier jour
    // de la période ouverte, sa date de valeur étant mentionnée à part
    const v = E.verrou(d); if (!old && v && p.date && p.date <= v && !opt.sansReport) { p.dateValeur = p.dateValeur || p.date; p.date = E.addDays(v, 1); }
    S.verifierEcriture(p, old);
    p.statut = statut || p.statut || "valide";
    // AUDCIF art. 17 et 22 : toute écriture cite la pièce justificative qui l'appuie
    if (opt.exigerRef && p.statut === "valide" && !p.origine && p.jrn !== "AN" && !String(p.ref || "").trim() && !p.justif && !p.scan) throw new Error("Indiquez la référence de la pièce justificative (n° de facture, de reçu, de relevé…) ou joignez-la : chaque écriture doit la citer (AUDCIF art. 17 et 22).");
    // numérotation : le brouillon a un numéro provisoire ; le numéro définitif, continu par journal, est donné à la validation
    // (AUDCIF art. 20 et 22 : ni blanc ni insertion intercalaire dans la suite des écritures validées)
    // une écriture ne peut être validée que si elle est équilibrée, quel que soit le module qui la produit (le serveur applique la même règle)
    if (p.statut === "valide" && !(old && old.statut === "valide")) { const ec = E.pieceTotaux({ lignes: p.lignes || [] }).ecart; if (Math.abs(ec) > 0.01) throw new Error("Pièce déséquilibrée (écart " + E.fmt(ec, 2) + ") : elle ne peut pas être validée."); }
    const definitif = n => n && !/^BR-/.test(n);
    if (p.statut === "valide" && (!definitif(p.num) || (old && old.jrn !== p.jrn))) { p.num = S.prochainNumero("P" + p.jrn, p.jrn + "-"); p.numLe = Date.now(); }
    else if (p.statut !== "valide" && !p.num) { p.num = S.prochainNumero("BR", "BR-"); p.numLe = Date.now(); }
    if (p.statut === "valide" && !p.valideLe) { p.valideLe = new Date().toISOString(); p.validePar = user(); }
    p.lignes = p.lignes.filter(l => l.compte || E.num(l.d) || E.num(l.c)).map(l => ({ compte: String(l.compte || "").trim(), tiers: l.tiers || "", lib: l.lib || "", d: E.round(E.num(l.d), 6), c: E.round(E.num(l.c), 6), lettre: l.lettre || "", ...(l.proj ? { proj: l.proj, lb: l.lb || "" } : {}), ...(l.proj && l.act ? { act: String(l.act) } : {}), ...(l.ana ? { ana: String(l.ana).trim().toUpperCase() } : {}) }));
    if (p.statut === "valide") p.empreinte = E.empreintePiece(p).slice(0, 32);
    const r = S.put("pieces", p); if (p.statut === "valide" && (!old || old.statut !== "valide")) S.audit("Validation", "pieces", r); return r;
  };
  // toute écriture produite par une opération (facture, règlement, paie, espace métier, déclaration…) naît en brouillon :
  // le comptable la contrôle puis la valide (Comptabilité › Brouillons) ; validée, elle entre dans les journaux, la balance,
  // les états financiers et les déclarations. Les à-nouveaux et les contre-passations de la clôture restent validés par la clôture.
  S.STATUT_AUTO = "brouillon";
  S.posterAuto = (ecr, origine) => (S.assurerComptes(ecr.lignes.map(l => l.compte)), S.enregistrerPiece({ jrn: ecr.jrn, date: ecr.date, lib: ecr.lib, lignes: ecr.lignes, origine, ref: origine && origine.num, ...(ecr.dateValeur ? { dateValeur: ecr.dateValeur } : {}) }, S.STATUT_AUTO));

  // ---------- sauvegarde / restauration ----------
  S.exporter = (D = S.cur) => JSON.stringify({ format: "nexacompta", version: 1, exporteLe: new Date().toISOString(), essai: S.app.premierLancement, dossier: D }, null, 0);
  // tous les dossiers du compte en un fichier (droit à la portabilité)
  // pièces justificatives (photos, PDF) des écritures d'un dossier, pour les sauvegardes (conservation 10 ans, AUDCIF art. 24)
  S.justificatifs = async (d) => { const J = {}; for (const p of Object.values((d || S.cur).pieces || {})) { if (!p || p._del) continue; const v = await get("app", "cle_justif_" + p.id).catch(() => null); if (v) J[p.id] = v; } return J; };
  S.exporterComplet = async () => { const D = S.cur; const o = JSON.parse(S.exporter(D)); o.justificatifs = await S.justificatifs(D); return JSON.stringify(o); };
  S.exporterTout = async () => {
    const L = [], J = {}; for (const m of S.listeDossiers()) { const d = await get("dossiers", m.id); if (d) { L.push(d); Object.assign(J, await S.justificatifs(d)); } }
    const txt = JSON.stringify({ format: "nexacompta-lot", version: 1, exporteLe: new Date().toISOString(), dossiers: L, justificatifs: J });
    if (window.UI) UI.download("NexaCompta_tous_mes_dossiers_" + E.today() + ".json", txt, "application/json"); return L.length;
  };
  // sauvegarde chiffrée (AES-256-GCM, clé dérivée du mot de passe par PBKDF2-SHA-256, 310 000 itérations)
  // par tranches : un dossier entier passé en une fois dépassait la limite du navigateur et la sauvegarde chiffrée échouait
  const b64e = u => { const t = new Uint8Array(u); let s = ""; for (let i = 0; i < t.length; i += 32768) s += String.fromCharCode.apply(null, t.subarray(i, i + 32768)); return btoa(s); }, b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const cleMdp = async (mdp, sel) => crypto.subtle.deriveKey({ name: "PBKDF2", salt: sel, iterations: 310000, hash: "SHA-256" }, await crypto.subtle.importKey("raw", new TextEncoder().encode(mdp), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  S.chiffrer = async (txt, mdp) => {
    if (!mdp || mdp.length < 8) throw new Error("Mot de passe de la sauvegarde : 8 caractères minimum.");
    const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cleMdp(mdp, sel), new TextEncoder().encode(txt));
    return JSON.stringify({ format: "nexacompta-chiffre", version: 1, algo: "AES-256-GCM/PBKDF2-SHA256-310000", sel: b64e(sel), iv: b64e(iv), data: b64e(ct) });
  };
  S.dechiffrer = async (o, mdp) => {
    try { const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(o.iv) }, await cleMdp(mdp || "", b64d(o.sel)), b64d(o.data)); return new TextDecoder().decode(pt); }
    catch (e) { throw new Error("Mot de passe incorrect ou fichier endommagé."); }
  };
  S.importer = async (txt, mdp) => {
    let o = JSON.parse(txt);
    if (o && o.format === "nexacompta-chiffre") { if (mdp == null && window.UI) { const v = await UI.modal({ title: "Sauvegarde chiffrée", w: 440, fields: [{ k: "mdp", l: "Mot de passe de la sauvegarde", t: "pwd", req: 1, w: "full" }], ok: "Déchiffrer" }); if (!v) throw new Error("Restauration annulée."); mdp = v.mdp; } o = JSON.parse(await S.dechiffrer(o, mdp)); }
    if (o && o.format === "nexacompta-lot") { let dern = null; for (const dd of o.dossiers || []) dern = await S.importer(JSON.stringify({ format: "nexacompta", version: 1, dossier: dd, justificatifs: o.justificatifs || {} })); if (!dern) throw new Error("Aucun dossier dans ce fichier."); return dern; }
    if (!o || o.format !== "nexacompta" || !o.dossier) throw new Error("Fichier de sauvegarde NexaCompta invalide.");
    if (o.essai && window.ESSAI && !S.proprio()) await ESSAI.integrer(o.essai);
    const d = o.dossier; const exists = !!S.app.dossiers[d.id];
    if (exists) d.id = E.uid(), d.nom = d.nom + " (restauré)";
    COLS.forEach(c => d[c] = d[c] || {});
    await put("dossiers", d.id, d); await put("oplog", d.id, []);
    const ji = {}; for (const [pid, v] of Object.entries(o.justificatifs || {})) if (d.pieces && d.pieces[pid]) { await put("app", "cle_justif_" + pid, v); ji[pid] = { nom: "restaurée", enLigne: false }; }
    if (Object.keys(ji).length) await put("app", "justifidx_" + d.id, ji);
    S.app.dossiers[d.id] = { id: d.id, nom: d.nom, pays: d.pays, ref: d.ref, devise: d.devise, exo: (d.exoDebut || "").slice(0, 4), creeLe: E.today(), ouvertLe: new Date().toISOString(), partage: false, ...(S.proprio() ? { compte: S.proprio() } : {}) };
    await S.saveApp(); return d;
  };
  S.sauvegardeAuto = async () => {
    const D = S.cur; if (!D) return; const k = "bk_" + D.id; const list = (await get("app", k)) || []; // D : la copie d'une entreprise ne contient qu'elle, même si l'on en change entre-temps
    const today = E.today(); if (list.length && list[list.length - 1].date === today) list.pop();
    list.push({ date: today, t: new Date().toISOString(), data: S.exporter(D) }); while (list.length > 30) list.shift();
    await put("app", k, list); S.app.derniereSauvegarde = new Date().toISOString(); await S.saveApp();
  };
  S.sauvegardes = async () => (await get("app", "bk_" + S.cur.id)) || [];
  // petites valeurs persistantes (poignée du dossier de sauvegarde, marqueurs d'essai…)
  S.lireCle = k => get("app", "cle_" + k);
  // index des pièces justificatives du dossier ouvert (sur l'appareil et en ligne) : { pièce: { nom, type, le, enLigne } }
  // chaque lecture et chaque écriture nomme son entreprise : l'index d'un dossier n'est jamais écrit dans celui d'un autre
  S._justifs = {}; S.indexJustifs = async (dos = S.cur && S.cur.id) => { const x = (dos && (await get("app", "justifidx_" + dos))) || {}; if (S.cur && S.cur.id === dos) S._justifs = x; return x; };
  S.ecrireIndexJustifs = async (idx, dos = S.cur && S.cur.id) => { if (!dos) return; if (S.cur && S.cur.id === dos) S._justifs = idx; await put("app", "justifidx_" + dos, idx); };
  S.aJustif = pid => !!(S._justifs && S._justifs[pid]);
  // joindre une pièce : gardée sur l'appareil, puis déposée en ligne (sans remplacement ni suppression possible)
  S.joindreJustif = async (pid, data, info) => {
    const dos = S.cur.id; await put("app", "cle_justif_" + pid, data); const idx = await S.indexJustifs(dos); idx[pid] = { ...(info || {}), enLigne: false }; await S.ecrireIndexJustifs(idx, dos);
    if (window.SYNC && SYNC.envoyerJustif) { try { if (await SYNC.envoyerJustif(dos, pid, data)) { const i2 = await S.indexJustifs(dos); i2[pid] = { ...(i2[pid] || info || {}), enLigne: true }; await S.ecrireIndexJustifs(i2, dos); } } catch (e) {} }
  };
  S.lireJustif = async pid => { let v = await get("app", "cle_justif_" + pid); if (v) return v; if (window.SYNC && SYNC.lireJustif) { v = await SYNC.lireJustif(S.cur.id, pid); if (v) await put("app", "cle_justif_" + pid, v); } return v || null; };
  S.ecrireCle = (k, v) => put("app", "cle_" + k, v);

  // ---------- application des opérations distantes (synchro) ----------
  S.appliquerDistant = (d, ops, enAttente) => {
    const conflits = []; const pendants = new Map(); for (const o of (enAttente || S.oplog || [])) pendants.set(o.col + "/" + o.id, o);
    for (const op of ops) {
      if (op.dev === S.app.device.id) continue;
      if (op.col === "meta") {
        // les compteurs de numérotation ne reculent jamais : chaque poste garde le plus grand numéro connu pour chaque clé
        // (sinon deux postes travaillant en même temps pourraient se renvoyer un compteur ancien et produire un doublon)
        const seq = { ...(d.seq || {}) }; for (const [k, v] of Object.entries(op.rec.seq || {})) seq[k] = Math.max(+seq[k] || 0, +v || 0);
        // contre-passations prévues : réunion des deux listes (une régularisation créée sur un autre poste n'efface pas les nôtres)
        const cle = x => (x.source || "") + "|" + x.date + "|" + x.lib; const ext = new Map(); for (const x of [...(d.extournes || []), ...(op.rec.extournes || [])]) if (x) ext.set(cle(x), x);
        // répétitions mensuelles : réunion des deux listes, la version la plus récente de chacune gagne
        const rep = new Map(); for (const x of [...(d.recurrences || []), ...(op.rec.recurrences || [])]) if (x && (!rep.has(x.id) || (x._u || 0) > (rep.get(x.id)._u || 0))) rep.set(x.id, x);
        if ((op.rec._u || 0) > (d._u || 0)) { META_KEYS.forEach(k => { if (k in op.rec) d[k] = op.rec[k]; }); d._u = op.rec._u; }
        if (rep.size) d.recurrences = [...rep.values()];
        d.seq = seq; if (ext.size || d.extournes) d.extournes = [...ext.values()].filter(x => !x.source || !d.pieces || !d.pieces[x.source] || !d.pieces[x.source]._del);
        continue; }
      if (!d[op.col]) d[op.col] = {};
      if (op.col === "pieces" || op.col === "factures") { const ks = S.cleSerie(op.col, op.rec); if (ks && !op.rec._del && (d.seq || {})[ks[0]] < ks[1]) d.seq = { ...d.seq, [ks[0]]: ks[1] }; }
      const loc = d[op.col][op.id]; const pend = pendants.get(op.col + "/" + op.id);
      if (!loc || (op.rec._u || 0) >= (loc._u || 0)) {
        if (pend && loc && !loc._del && !op.rec._del) conflits.push({ col: op.col, id: op.id, local: loc, distant: op.rec, gagnant: "distant" });
        if (op.rec._del && loc) versCorbeille(d, op.col, loc, "d" + Math.round((op.rec._u || 0) / 1000) + (op.dev || ""), op.rec._by || "");
        d[op.col][op.id] = op.rec;
      } else if (pend) conflits.push({ col: op.col, id: op.id, local: loc, distant: op.rec, gagnant: "local" });
    }
    d.__rev = (d.__rev || 0) + 1;
    return conflits;
  };
  S.COLS = COLS; S.META_KEYS = META_KEYS;
  S.rawPut = put; S.rawGet = get;
  window.STORE = S;
})();

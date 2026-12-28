/* NexaCompta — gestion commerciale : magasins, commandes, livraisons, réceptions, caisse (vente au comptoir).
   Ce module ne comptabilise rien lui-même. Il prépare les documents et appelle les mécanismes existants :
   - facture : PAGES.facPoster (écriture par ENGINE.facEcriture, mouvements de stock) et PAGES.facValider (e-MECeF puis comptabilisation) ;
   - règlement : METIER.encaisser (écriture par ENGINE.regEcriture) ;
   - stock : collection « mouvements » (coût moyen pondéré d'ENGINE.stockEtat).
   Événements distincts : la commande ne touche ni le stock ni la comptabilité ; la livraison et la réception font le mouvement
   de stock ; la facture fait l'écriture (sans refaire le mouvement) ; le règlement fait l'écriture de trésorerie. */
(function () {
  const S = window.STORE, E = window.ENGINE;
  const P = () => window.PAGES, U = () => window.UI;
  const CM = window.COMMERCE = {};
  const PRINC = "PRINC";
  const PREFIXE = { DA: "DA-", DP: "DP-", CF: "CF-", BR: "BR-", CC: "CC-", BL: "BL-", TR: "TR-", SC: "CS-", IN: "INV-", PA: "PA-" };
  CM.NOMS = { DA: "Demande d'achat", DP: "Demande de prix", CF: "Commande fournisseur", BR: "Bon de réception", CC: "Commande client", BL: "Bon de livraison", TR: "Transfert", SC: "Session de caisse", IN: "Inventaire", PA: "Panier en attente" };
  const D0 = () => S.cur;
  const utilisateur = () => (S.session && S.session.email) || "local";
  const docs = (D = D0()) => Object.values(D.commerce || {}).filter(x => x && !x._del);
  CM.docs = (type, D = D0()) => docs(D).filter(x => !type || x.type === type);
  CM.doc = (id, D = D0()) => { const x = (D.commerce || {})[id]; return x && !x._del ? x : null; };
  const histo = (doc, act, detail) => [...(doc.historique || []), { t: Date.now(), u: utilisateur(), act, ...(detail ? { detail } : {}) }];
  const sauver = (doc, act, detail) => S.put("commerce", { ...doc, historique: histo(doc, act, detail) });
  const num = type => S.prochainNumero("CM_" + type, PREFIXE[type]);
  const art = (id, D = D0()) => { const a = (D.articles || {})[id]; return a && !a._del ? a : null; };
  const stocke = a => !!a && !a.service;
  const r6 = x => E.round(x, 6);

  // ---------- magasins et entrepôts ----------
  CM.depots = (D = D0()) => (D.depots && D.depots.length ? D.depots : [{ id: PRINC, nom: "Magasin principal" }]).filter(x => !x.ferme);
  CM.depotDefaut = (D = D0()) => CM.depots(D)[0].id;
  CM.nomDepot = (id, D = D0()) => ((D.depots || []).find(x => x.id === id) || (id === PRINC || !id ? { nom: "Magasin principal" } : { nom: id })).nom;
  CM.depotDe = m => (m && m.depot) || PRINC;
  // un magasin désigné doit exister (et être ouvert) : jamais de stock rangé dans un magasin fantôme
  const verifDepot = (id, D = D0()) => { if (!CM.depots(D).some(x => x.id === id)) throw new Error("Magasin inconnu ou fermé : " + id + "."); return id; };
  CM.verifDepot = verifDepot;
  CM.ajouterDepot = (nom, adresse) => {
    nom = String(nom || "").trim(); if (!nom) throw new Error("Nom du magasin obligatoire.");
    const L = (S.cur.depots && S.cur.depots.length ? S.cur.depots : [{ id: PRINC, nom: "Magasin principal" }]).slice();
    if (L.some(x => x.nom.toLowerCase() === nom.toLowerCase())) throw new Error("Un magasin porte déjà ce nom.");
    let id = nom.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8) || "MAG"; while (L.some(x => x.id === id)) id += "1";
    L.push({ id, nom, adresse: adresse || "" }); S.setMeta({ depots: L }); return id;
  };
  // quantité en stock d'un article dans un magasin (unités de vente), à une date
  CM.stockDepot = (D, artId, depot, date) => {
    let q = 0; for (const m of Object.values(D.mouvements || {})) { if (!m || m._del || m.article !== artId || CM.depotDe(m) !== depot || (date && m.date > date)) continue; const x = E.num(m.qte); q += m.type === "Sortie" ? -x : x; }
    return r6(q);
  };
  CM.stockParDepot = (D, artId) => { const o = {}; for (const d of CM.depots(D)) o[d.id] = CM.stockDepot(D, artId, d.id); return o; };
  // quantités réservées : commandes clients validées, pas encore livrées
  CM.reserve = (D, artId, depot) => { let q = 0;
    for (const c of CM.docs("CC", D)) { if (c.statut !== "Validée" || (depot && (c.depot || PRINC) !== depot)) continue; const s = CM.suivi(c, D); c.lignes.forEach((l, i) => { if (l.article === artId) q += Math.max(0, s[i].reste); }); }
    return r6(q); };
  CM.disponible = (D, artId, depot) => r6(CM.stockDepot(D, artId, depot) - CM.reserve(D, artId, depot));
  // sortie possible dans un magasin : jamais plus que le stock du magasin ce jour-là (ni plus tard : sortie antidatée)
  const controleSortie = (D, artId, depot, qte, date) => { const a = art(artId, D); if (!stocke(a)) return;
    let min = CM.stockDepot(D, artId, depot, date); for (const m of Object.values(D.mouvements || {})) if (m && !m._del && m.article === artId && CM.depotDe(m) === depot && m.date > date) min = Math.min(min, CM.stockDepot(D, artId, depot, m.date));
    if (min + 1e-9 < qte) throw new Error("Stock insuffisant de " + a.code + " dans « " + CM.nomDepot(depot, D) + " » (disponible " + E.fmt(min, 2) + ", demandé " + E.fmt(qte, 2) + ")."); };
  CM.controleSortie = controleSortie;

  // ---------- lignes ----------
  // achat : quantité en unités d'achat, coefficient figé à la date du document (conv) ; vente : unités de vente (conv 1)
  CM.ligne = (artId, o = {}, achat = false) => { const a = art(artId); if (!a) throw new Error("Article introuvable.");
    const conv = achat ? E.conversionAchat(a) : 1;
    return { article: a.id, des: o.des || a.des, qte: E.num(o.qte) || 1, pu: o.pu !== undefined && o.pu !== "" ? E.num(o.pu) : achat ? E.num(a.coutAchat || a.cout) : E.num(a.prix), remise: E.num(o.remise), tva: o.tva !== undefined ? String(o.tva) : (a.tva === "" || a.tva == null ? "" : String(a.tva)), conv, unite: achat ? (a.uniteAchat || a.unite || "") : (a.unite || ""), ...(achat ? { qteStock: 0 } : {}) }; };
  const qteStock = l => r6(E.num(l.qte) * (E.num(l.conv) || 1));

  // ---------- documents (demandes, commandes) ----------
  CM.creer = (type, o) => { if (!PREFIXE[type]) throw new Error("Type de document inconnu.");
    if (["CF", "CC", "DP"].includes(type) && (!o.tiers || !(S.cur.tiers[o.tiers]))) throw new Error("Choisissez " + (type === "CC" ? "le client." : "le fournisseur."));
    const lignes = (o.lignes || []).map(l => ({ ...l, qte: E.num(l.qte), pu: E.num(l.pu), remise: E.num(l.remise) })); if (["CF", "CC", "DA", "DP"].includes(type) && !lignes.length) throw new Error("Ajoutez au moins une ligne.");
    for (const l of lignes) if (!(l.qte > 0)) throw new Error("Quantité invalide sur « " + (l.des || "") + " ».");
    const doc = { type, num: num(type), date: o.date || E.today(), tiers: o.tiers || "", depot: verifDepot(o.depot || CM.depotDefaut()), objet: o.objet || "", lignes, statut: "Brouillon", ...(o.source ? { source: o.source } : {}), ...(o.livraisonPrevue ? { livraisonPrevue: o.livraisonPrevue } : {}), historique: [] };
    return sauver(doc, "Création");
  };
  CM.valider = id => { const d = CM.doc(id); if (!d) throw new Error("Document introuvable."); if (d.statut !== "Brouillon") throw new Error("Seul un brouillon se valide.");
    return sauver({ ...d, statut: "Validée" }, "Validation"); };
  // transformer : demande d'achat → demande de prix → commande fournisseur ; devis ou commande → …
  CM.transformer = (id, type, o = {}) => { const d = CM.doc(id); if (!d) throw new Error("Document introuvable.");
    const n = CM.creer(type, { date: o.date || E.today(), tiers: o.tiers || d.tiers, depot: d.depot, objet: d.objet, lignes: d.lignes.map(l => ({ ...l })), source: { id: d.id, num: d.num, type: d.type } });
    sauver({ ...CM.doc(id), statut: d.statut === "Brouillon" ? "Validée" : d.statut, suite: [...(d.suite || []), n.id] }, "Transformation en " + CM.NOMS[type], n.num); return n; };
  // une opération validée n'est jamais supprimée : on l'annule, avec un motif, et seulement si rien n'en dépend
  CM.annuler = (id, motif) => { const d = CM.doc(id); if (!d) throw new Error("Document introuvable."); if (!String(motif || "").trim()) throw new Error("Indiquez le motif de l'annulation.");
    if (d.statut === "Annulée") throw new Error("Déjà annulé.");
    if (["CC", "CF"].includes(d.type)) { const s = CM.suivi(d); if (s.some(x => x.fait > 0 || x.facture > 0)) throw new Error("Des livraisons, réceptions ou factures dépendent de cette commande : annulez-les d'abord (avoir, retour)."); }
    if (["BL", "BR", "TR"].includes(d.type)) { if (factureLiees(d).length) throw new Error("Ce document est déjà facturé : faites un avoir ou un retour.");
      for (const m of Object.values(S.cur.mouvements)) if (m && !m._del && m.origine === d.id && m.type === "Entrée" && E.stockDisponible(S.cur, m.article, m.date, x => x.origine === d.id) < -1e-9) throw new Error("Des unités entrées par " + d.num + " sont déjà sorties.");
      Object.values(S.cur.mouvements).filter(m => m && !m._del && m.origine === d.id).forEach(m => S.del("mouvements", m.id)); }
    return sauver({ ...d, statut: "Annulée", motif }, "Annulation", motif); };

  // ---------- suivi : commandé, livré ou reçu, facturé, reste ----------
  const factureLiees = d => Object.values(S.cur.factures || {}).filter(f => f && !f._del && (f.lignes || []).some(l => l.cmd === d.id || l.bl === d.id || l.br === d.id));
  CM.facturesDe = d => factureLiees(d);
  CM.suivi = (d, D = D0()) => {
    const fils = docs(D).filter(x => x.source && x.source.id === d.id && ["BL", "BR"].includes(x.type) && x.statut === "Validée");
    const fac = Object.values(D.factures || {}).filter(f => f && !f._del && f.nature === "FAC");
    return d.lignes.map((l, i) => { const fait = fils.reduce((s, x) => s + x.lignes.filter(y => y.src === i).reduce((t, y) => t + E.num(y.qte), 0), 0);
      const facture = fac.reduce((s, f) => s + f.lignes.filter(y => y.cmd === d.id && y.cmdl === i).reduce((t, y) => t + E.num(y.qte), 0), 0);
      const a = art(l.article, D); const aLivrer = stocke(a) ? r6(E.num(l.qte) - fait) : 0;
      return { cmd: E.num(l.qte), fait: r6(fait), facture: r6(facture), reste: d.statut === "Annulée" ? 0 : aLivrer, resteFacture: r6(E.num(l.qte) - facture), service: !stocke(a) }; });
  };
  CM.etatCommande = d => { if (d.statut !== "Validée") return d.statut; const s = CM.suivi(d); const L = d.type === "CC" ? "livrée" : "reçue";
    const fait = s.every(x => x.service || x.reste <= 0), rien = s.every(x => x.service || x.fait <= 0), fac = s.every(x => x.resteFacture <= 0);
    if (fait && fac) return "Soldée"; if (fait) return (d.type === "CC" ? "Livrée" : "Reçue") + ", à facturer"; return rien ? "En attente" : "Partiellement " + L; };

  // ---------- livraison (sortie) et réception (entrée) ----------
  CM.livrer = (ccId, o = {}) => { const c = CM.doc(ccId); if (!c || c.type !== "CC") throw new Error("Commande client introuvable."); if (c.statut !== "Validée") throw new Error("Validez d'abord la commande.");
    const D = S.cur, date = o.date || E.today(), depot = verifDepot(o.depot || c.depot || PRINC); const s = CM.suivi(c); const L = [];
    c.lignes.forEach((l, i) => { const q = E.num(o.qtes ? o.qtes[i] : s[i].reste); if (!(q > 0) || s[i].service) return; if (q > s[i].reste + 1e-9) throw new Error("« " + l.des + " » : " + E.fmt(q, 2) + " à livrer pour " + E.fmt(s[i].reste, 2) + " restant."); L.push({ ...l, qte: q, src: i }); });
    if (!L.length) throw new Error("Rien à livrer.");
    const need = {}; L.forEach(l => need[l.article] = (need[l.article] || 0) + E.num(l.qte)); for (const a in need) controleSortie(D, a, depot, need[a], date);
    const bl = sauver({ type: "BL", num: num("BL"), date, tiers: c.tiers, depot, lignes: L, statut: "Validée", source: { id: c.id, num: c.num, type: "CC" }, historique: [] }, "Livraison validée", c.num);
    for (const l of L) { const st = E.stockEtat(D, l.article, date); S.put("mouvements", { date, article: l.article, type: "Sortie", qte: E.num(l.qte), cout: st.cmup, ref: bl.num, origine: bl.id, depot, ligne: L.indexOf(l), _t: Date.now() }); }
    return bl; };
  CM.receptionner = (cfId, o = {}) => { const c = CM.doc(cfId); if (!c || c.type !== "CF") throw new Error("Commande fournisseur introuvable."); if (c.statut !== "Validée") throw new Error("Validez d'abord la commande.");
    const D = S.cur, date = o.date || E.today(), depot = verifDepot(o.depot || c.depot || PRINC); const s = CM.suivi(c); const L = [], ecarts = [];
    c.lignes.forEach((l, i) => { const q = E.num(o.qtes ? o.qtes[i] : s[i].reste); if (!(q > 0) || s[i].service) return;
      if (q > s[i].reste + 1e-9) { if (!o.accepterExcedent) throw new Error("« " + l.des + " » : " + E.fmt(q, 2) + " reçu(s) pour " + E.fmt(s[i].reste, 2) + " restant à recevoir. Cochez « accepter l'excédent » si c'est voulu."); ecarts.push({ ligne: i, commande: s[i].reste, recu: q }); }
      L.push({ ...l, qte: q, src: i, ...(o.lots && o.lots[i] ? { lot: o.lots[i] } : {}), ...(o.peremptions && o.peremptions[i] ? { peremption: o.peremptions[i] } : {}) }); });
    if (!L.length) throw new Error("Rien à réceptionner.");
    const br = sauver({ type: "BR", num: num("BR"), date, tiers: c.tiers, depot, lignes: L, statut: "Validée", source: { id: c.id, num: c.num, type: "CF" }, ...(ecarts.length ? { ecarts } : {}), ...(o.bonFournisseur ? { bonFournisseur: o.bonFournisseur } : {}), historique: [] }, "Réception validée", c.num + (ecarts.length ? " · écart de quantité" : ""));
    L.forEach((l, k) => { const qs = qteStock(l); const cout = r6(E.num(l.pu) * (1 - E.num(l.remise) / 100) / (E.num(l.conv) || 1));
      S.put("mouvements", { date, article: l.article, type: "Entrée", qte: qs, cout, coutReception: cout, conv: E.num(l.conv) || 1, ref: br.num, origine: br.id, depot, ligne: k, ...(l.lot ? { lot: l.lot } : {}), ...(l.peremption ? { peremption: l.peremption } : {}), _t: Date.now() }); });
    return br; };

  // ---------- facturation depuis les livraisons ou réceptions (même facture, pas de nouveau mouvement de stock) ----------
  // lignes candidates : lignes de BL/BR pas encore facturées, et lignes de service de la commande pas encore facturées
  CM.aFacturer = (cmdId, D = D0()) => { const c = CM.doc(cmdId, D); if (!c) return []; const R = [];
    const fac = Object.values(D.factures || {}).filter(f => f && !f._del && f.nature === "FAC");
    const factureLigne = (k, id, i) => fac.reduce((s, f) => s + f.lignes.filter(y => y[k] === id && y[k + "l"] === i).reduce((t, y) => t + E.num(y.qte), 0), 0);
    for (const b of docs(D).filter(x => x.source && x.source.id === c.id && ["BL", "BR"].includes(x.type) && x.statut === "Validée")) {
      const k = b.type === "BL" ? "bl" : "br"; b.lignes.forEach((l, i) => { const reste = r6(E.num(l.qte) - factureLigne(k, b.id, i)); if (reste > 0) R.push({ cle: b.id + ":" + i, doc: b.num, ...l, qte: reste, max: reste, mvt: true, [k]: b.id, [k + "l"]: i, cmd: c.id, cmdl: l.src }); }); }
    const s = CM.suivi(c, D); c.lignes.forEach((l, i) => { if (s[i].service && s[i].resteFacture > 0) R.push({ cle: c.id + ":" + i, doc: c.num, ...l, qte: s[i].resteFacture, max: s[i].resteFacture, cmd: c.id, cmdl: i }); });
    return R; };
  CM.facturer = (cmdId, o = {}) => { const c = CM.doc(cmdId); if (!c) throw new Error("Commande introuvable."); const D = S.cur; const achat = c.type === "CF";
    const cand = CM.aFacturer(cmdId); const L = [];
    for (const x of cand) { const q = o.qtes && o.qtes[x.cle] !== undefined ? E.num(o.qtes[x.cle]) : x.max; if (!(q > 0)) continue; if (q > x.max + 1e-9) throw new Error("« " + x.des + " » : " + E.fmt(q, 2) + " à facturer pour " + E.fmt(x.max, 2) + " restant.");
      const { cle, doc, max, src, ...l } = x; L.push({ ...l, qte: q, pu: o.prix && o.prix[cle] !== undefined ? E.num(o.prix[cle]) : E.num(l.pu), compte: "" }); }
    for (const fr of o.frais || []) if (E.num(fr.montant) > 0) L.push({ article: "", des: fr.des || "Frais sur achats", qte: 1, pu: E.num(fr.montant), remise: 0, tva: String(fr.tva ?? ""), compte: fr.compte || (E.compte(D, "6015") ? "6015" : E.compte(D, "601") ? "601" : E.liaison(D, 5)), fraisAccessoires: true });
    if (!L.length) throw new Error("Rien à facturer : livrez ou réceptionnez d'abord, ou tout est déjà facturé.");
    const t = D.tiers[c.tiers] || {}; const date = o.date || E.today();
    const f = S.put("factures", { type: achat ? "A" : "V", nature: "FAC", num: P().facNumero(achat ? "A" : "V", "FAC"), date, echeance: E.addDays(date, E.num(t.delai) || 0), tiers: c.tiers, objet: (achat ? "Réception " : "Livraison ") + "· " + c.num, tvaDef: E.tvaDefaut(D), aib: 0, depot: c.depot || PRINC,
      lignes: L, statut: "Brouillon", notes: o.notes || "", ...(o.refFournisseur ? { refFournisseur: o.refFournisseur } : {}), commande: c.id });
    sauver({ ...CM.doc(cmdId) }, "Facture créée", f.num); return f; };

  // contrôle avant comptabilisation : une ligne rattachée à un bon ne peut pas dépasser ce que le bon a livré ou reçu (sinon une partie échapperait au stock)
  CM.verifierFacture = (f, D = D0()) => { for (const l of f.lignes || []) { if (!l.mvt) continue; const k = l.bl ? "bl" : "br"; const b = CM.doc(l[k], D); const bl = b && b.lignes[l[k + "l"]];
      if (!b || b.statut !== "Validée" || !bl) throw new Error("« " + l.des + " » : le bon d'origine n'existe plus ou est annulé.");
      if (bl.article !== l.article) throw new Error("« " + l.des + " » : l'article ne correspond plus à celui du bon " + b.num + ".");
      const autres = Object.values(D.factures).filter(x => x && !x._del && x.id !== f.id && x.nature === "FAC").reduce((s2, x) => s2 + x.lignes.filter(y => y[k] === b.id && y[k + "l"] === l[k + "l"]).reduce((t, y) => t + E.num(y.qte), 0), 0);
      if (E.num(l.qte) > E.num(bl.qte) - autres + 1e-9) throw new Error("« " + l.des + " » : " + E.fmt(E.num(l.qte), 2) + " facturé(s) pour " + E.fmt(E.num(bl.qte) - autres, 2) + " sur le bon " + b.num + ". Pour facturer plus, livrez ou réceptionnez d'abord le complément."); } };

  // ---------- transferts entre magasins (sortie + entrée au même coût : la valeur globale du stock ne bouge pas) ----------
  CM.transferer = (o) => { const D = S.cur, date = o.date || E.today(); if (!o.de || !o.vers || o.de === o.vers) throw new Error("Choisissez deux magasins différents."); verifDepot(o.de, D); verifDepot(o.vers, D);
    const L = (o.lignes || []).filter(l => E.num(l.qte) > 0); if (!L.length) throw new Error("Ajoutez au moins un article.");
    for (const l of L) { const a = art(l.article, D); if (!stocke(a)) throw new Error("« " + ((a || {}).des || "?") + " » n'est pas un article stocké."); }
    const need = {}; L.forEach(l => need[l.article] = (need[l.article] || 0) + E.num(l.qte)); for (const a in need) controleSortie(D, a, o.de, need[a], date);
    const tr = sauver({ type: "TR", num: num("TR"), date, depot: o.de, vers: o.vers, lignes: L.map(l => ({ article: l.article, des: art(l.article, D).des, qte: E.num(l.qte) })), motif: o.motif || "", statut: "Validée", historique: [] }, "Transfert validé", CM.nomDepot(o.de) + " → " + CM.nomDepot(o.vers));
    L.forEach((l, i) => { const cm = E.stockEtat(D, l.article, date).cmup; const t = Date.now();
      S.put("mouvements", { date, article: l.article, type: "Sortie", qte: E.num(l.qte), cout: cm, ref: tr.num, origine: tr.id, depot: o.de, ligne: i, transfert: true, _t: t });
      S.put("mouvements", { date, article: l.article, type: "Entrée", qte: E.num(l.qte), cout: cm, ref: tr.num, origine: tr.id, depot: o.vers, ligne: i, transfert: true, _t: t + 1 }); });
    return tr; };

  // ---------- inventaire d'un magasin : un ajustement justifié par article compté ----------
  CM.inventaire = (o) => { const D = S.cur, date = o.date || E.today(), depot = verifDepot(o.depot || PRINC); if (!String(o.motif || "").trim()) throw new Error("Indiquez le motif ou la référence de l'inventaire.");
    const L = []; for (const c of o.comptes || []) { if (c.compte === "" || c.compte == null) continue; const a = art(c.article, D); if (!stocke(a)) continue; const theo = CM.stockDepot(D, a.id, depot, date); const ecart = r6(E.num(c.compte) - theo); L.push({ article: a.id, des: a.des, theorique: theo, compte: E.num(c.compte), ecart }); }
    if (!L.length) throw new Error("Aucune quantité comptée.");
    const inv = sauver({ type: "IN", num: num("IN"), date, depot, lignes: L, motif: o.motif, statut: "Validée", historique: [] }, "Inventaire validé", o.motif);
    L.forEach((l, i) => { if (Math.abs(l.ecart) < 1e-9) return; if (l.ecart < 0) controleSortie(D, l.article, depot, -l.ecart, date); const cm = E.stockEtat(D, l.article, date).cmup;
      S.put("mouvements", { date, article: l.article, type: "Ajustement", qte: l.ecart, cout: cm, ref: "Inventaire " + inv.num, origine: inv.id, depot, ligne: i, motif: o.motif, _t: Date.now() }); });
    return inv; };

  // ---------- retours : avoir rattaché à la facture d'origine (le mécanisme existant fait l'entrée ou la sortie de stock) ----------
  CM.retour = (factureId, o = {}) => { const D = S.cur; const f = D.factures[factureId]; if (!f || f._del || f.nature !== "FAC") throw new Error("Facture d'origine introuvable.");
    if (f.statut !== "Comptabilisée") throw new Error("La facture d'origine n'est pas comptabilisée.");
    const deja = {}; Object.values(D.factures).filter(x => x && !x._del && x.nature === "AV" && x.factureOrigine === f.id).forEach(x => x.lignes.forEach(l => { if (l.ligneOrigine !== undefined) deja[l.ligneOrigine] = (deja[l.ligneOrigine] || 0) + E.num(l.qte); }));
    const L = []; f.lignes.forEach((l, i) => { const q = E.num(o.qtes ? o.qtes[i] : 0); if (!(q > 0)) return; const reste = r6(E.num(l.qte) - (deja[i] || 0)); if (q > reste + 1e-9) throw new Error("« " + l.des + " » : retour de " + E.fmt(q, 2) + " pour " + E.fmt(reste, 2) + " encore retournable.");
      const { mvt, bl, bll, br, brl, cmd, cmdl, ...x } = l; L.push({ ...x, qte: q, ligneOrigine: i }); });
    if (!L.length) throw new Error("Indiquez les quantités retournées.");
    return S.put("factures", { type: f.type, nature: "AV", num: P().facNumero(f.type, "AV"), date: o.date || E.today(), echeance: o.date || E.today(), tiers: f.tiers, objet: "Retour · " + f.num + (o.motif ? " · " + o.motif : ""), tvaDef: f.tvaDef, aib: f.aib, depot: o.depot || f.depot || PRINC, lignes: L, statut: "Brouillon", notes: o.motif || "", origine: f.id, factureOrigine: f.id, ...(f.mecef && f.mecef.code ? { refOrigine: f.mecef.code } : {}) }); };

  // ---------- caisse ----------
  CM.peutCredit = () => ["Propriétaire", "Administrateur", "Comptable"].includes(window.APP && APP.role ? APP.role() : "Propriétaire");
  // réglages de la caisse (Paramètres de la caisse, réservés aux responsables) : compte de trésorerie de chaque mode de paiement,
  // remise maximale accordée par un caissier, vente sous le coût de revient autorisée ou non
  CM.parametres = (D = D0()) => ({ especes: "", mobile: "", banque: "", remiseMax: 10, venteSousCout: false, ...(D.caisse || {}) });
  CM.remiseMax = (D = D0()) => { if (CM.peutCredit()) return 100; const r = CM.parametres(D).remiseMax; return r === "" || r == null ? 10 : Math.min(100, Math.max(0, E.num(r))); };
  CM.comptesTreso = (D = D0()) => Object.values(D.plan).filter(c => !c._del && c.actif !== false && /^5[2-8]/.test(c.id) && c.id.length >= 3).sort((a, b) => a.id < b.id ? -1 : 1);
  CM.enregistrerParametres = (p) => { if (!CM.peutCredit()) throw new Error("Seul un responsable (propriétaire, administrateur, comptable) règle la caisse.");
    const D = S.cur; const ok = CM.comptesTreso(D).map(c => c.id);
    for (const [k, l] of [["especes", "Espèces"], ["mobile", "Mobile Money"], ["banque", "Banque"]]) if (p[k] && !ok.includes(p[k])) throw new Error("Compte de trésorerie invalide pour « " + l + " » : " + p[k] + ".");
    const r = E.num(p.remiseMax); if (!(r >= 0 && r <= 100)) throw new Error("La remise maximale doit être comprise entre 0 et 100 %.");
    S.setMeta({ caisse: { especes: p.especes || "", mobile: p.mobile || "", banque: p.banque || "", remiseMax: r, venteSousCout: !!p.venteSousCout } }); return CM.parametres(); };
  CM.compteMode = (mode, D = D0()) => { const p = CM.parametres(D); const T = CM.comptesTreso(D).map(c => c.id);
    const pick = (cfg, re) => (cfg && D.plan[cfg] ? cfg : T.find(c => re.test(c))) || T[0];
    return mode === "Espèces" ? pick(p.especes, /^57/) : mode === "Mobile Money" ? pick(p.mobile, /^55|^585|^58/) || pick(p.banque, /^52/) : pick(p.banque, /^52/); };
  CM.clientPassage = () => window.METIER.tiers("COMPTOIR", "Client de passage", { parent: E.compte(S.cur, "41111") ? "41111" : undefined });
  CM.sessionOuverte = (D = D0()) => CM.docs("SC", D).find(x => x.statut === "Ouverte" && x.caissier === utilisateur()) || null;
  CM.ouvrirCaisse = (o = {}) => { if (CM.sessionOuverte()) throw new Error("Une caisse est déjà ouverte pour vous : fermez-la d'abord.");
    return sauver({ type: "SC", num: num("SC"), date: o.date || E.today(), depot: verifDepot(o.depot || CM.depotDefaut()), caissier: utilisateur(), fonds: E.num(o.fonds), statut: "Ouverte", ouverture: Date.now(), historique: [] }, "Ouverture de caisse", "fonds " + E.fmt(E.num(o.fonds))); };
  CM.mettreEnAttente = (sessionId, panier) => { if (!(panier.lignes || []).length) throw new Error("Panier vide.");
    return sauver({ type: "PA", num: num("PA"), date: E.today(), session: sessionId, depot: (CM.doc(sessionId) || {}).depot, tiers: panier.client || "", lignes: panier.lignes, note: panier.note || "", statut: "En attente", historique: [] }, "Panier mis en attente"); };
  CM.reprendre = id => { const p = CM.doc(id); if (!p || p.statut !== "En attente") throw new Error("Panier introuvable ou déjà repris."); sauver({ ...p, statut: "Repris" }, "Panier repris"); return { client: p.tiers, lignes: p.lignes }; };
  CM.totauxPanier = (lignes, D = D0()) => E.facTotaux(D, { tvaDef: E.tvaDefaut(D), aib: 0, lignes: lignes.map(l => ({ ...l })) });
  const PAIE_MECEF = { "Espèces": "ESPECES", "Mobile Money": "MOBILEMONEY", "Banque": "VIREMENT", "Carte": "CARTEBANCAIRE", "Chèque": "CHEQUES" };
  // vente au comptoir : une seule facture, normalisée (si demandé) puis comptabilisée, puis encaissée ; jamais deux fois
  CM.vendre = async (o) => {
    const D = S.cur; const sess = CM.doc(o.session); if (!sess || sess.type !== "SC" || sess.statut !== "Ouverte") throw new Error("Ouvrez la caisse avant de vendre.");
    if (o.posId) { const ex = Object.values(D.factures).find(f => f && !f._del && f.pos === o.posId); if (ex) return { facture: ex, deja: true }; }
    // lignes complétées depuis l'article (prix, TVA) avant tout calcul : le total contrôlé est celui de la facture
    const lignes = (o.lignes || []).filter(l => E.num(l.qte) > 0).map(l => { const a = art(l.article, D); if (!a) throw new Error("Article introuvable."); return { article: a.id, des: a.des, qte: E.num(l.qte), pu: E.round(E.num(l.pu !== undefined && l.pu !== "" ? l.pu : a.prix), 6), remise: E.num(l.remise), tva: a.tva === "" || a.tva == null ? "" : String(a.tva) }; });
    if (!lignes.length) throw new Error("Panier vide.");
    const rmax = CM.remiseMax(D); const par = CM.parametres(D);
    for (const l of lignes) { const a = art(l.article, D); if (!a) throw new Error("Article introuvable.");
      if (E.num(l.remise) < 0 || E.num(l.remise) > rmax) throw new Error("Remise de " + E.num(l.remise) + " % sur « " + a.des + " » : maximum autorisé " + rmax + " %.");
      if (stocke(a) && !par.venteSousCout && E.num(a.cout || 0) > 0 && E.num(l.pu) * (1 - E.num(l.remise) / 100) < E.stockEtat(D, a.id, o.date || E.today()).cmup - 1e-6 && !CM.peutCredit()) throw new Error("Prix de « " + a.des + " » sous le coût de revient : validation d'un responsable nécessaire."); }
    const date = o.date || E.today(), depot = sess.depot; const need = {}; lignes.forEach(l => { if (stocke(art(l.article, D))) need[l.article] = (need[l.article] || 0) + E.num(l.qte); });
    for (const a in need) { controleSortie(D, a, depot, need[a], date); const dispo = CM.disponible(D, a, depot); if (dispo + 1e-9 < need[a]) throw new Error("« " + art(a, D).des + " » : " + E.fmt(dispo, 2) + " disponible(s) hors quantités réservées pour des commandes."); }
    const passage = !o.client; const tiers = passage ? CM.clientPassage().id : o.client;
    const tot = CM.totauxPanier(lignes, D); const pay = (o.paiements || []).filter(p => E.num(p.montant) > 0);
    const recu = pay.reduce((s, p) => s + E.num(p.montant), 0); const especes = pay.filter(p => p.mode === "Espèces").reduce((s, p) => s + E.num(p.montant), 0);
    let rendu = E.round(Math.max(0, recu - tot.net), E.dec(D)); if (rendu > especes + 0.005) throw new Error("Le trop-perçu ne peut être rendu qu'en espèces.");
    const du = E.round(Math.min(recu, tot.net), E.dec(D)); const credit = E.round(tot.net - du, E.dec(D));
    if (credit > 0.005) { if (!o.credit) throw new Error("Paiement incomplet : il manque " + E.fmt(credit) + ". Cochez « vente à crédit » si c'est voulu."); if (passage) throw new Error("Une vente à crédit exige un client identifié."); if (!CM.peutCredit()) throw new Error("Votre rôle ne permet pas la vente à crédit."); }
    const normalisee = o.document === "normalisee";
    if (normalisee && !(window.EMECEF && EMECEF.actif(D))) throw new Error("La facture normalisée n'est pas activée pour ce dossier (page Facture normalisée).");
    const t = D.tiers[tiers] || {};
    let f = S.put("factures", { type: "V", nature: "FAC", num: P().facNumero("V", "FAC"), date, echeance: E.addDays(date, credit > 0 ? E.num(t.delai) || 30 : 0), tiers, objet: "Vente au comptoir", tvaDef: E.tvaDefaut(D), aib: 0, depot, canal: "comptoir", session: sess.id, pos: o.posId || E.uid(), documentFiscal: normalisee ? "normalisee" : "simple",
      lignes: lignes.map(l => ({ ...l, compte: "" })),
      statut: "Brouillon", notes: "" });
    if (window.REGLES) { const R = REGLES.controler({ D, lignes: E.facEcriture(D, f).lignes, date, lib: "Vente au comptoir", source: "caisse" }); const ko = R.find(m => m.niveau === "ko"); if (ko) { S.del("factures", f.id); throw new Error(ko.message); } }
    if (normalisee) { const modes = [...new Set(pay.map(p => p.mode))]; const m = credit > 0 ? "CREDIT" : modes.length === 1 ? (PAIE_MECEF[modes[0]] || "AUTRE") : "AUTRE";
      try { const r = await EMECEF.normaliserOuAttendre(f, m, D); f = D.factures[f.id]; if (!r.ok) U().toast(r.message, "info"); }
      catch (e) { throw Object.assign(new Error("Normalisation refusée : " + e.message + " Le ticket " + f.num + " reste en brouillon : corrigez puis reprenez-le (rien n'est comptabilisé ni sorti du stock)."), { facture: f.id }); } }
    P().facPoster(D.factures[f.id]);
    let reste = du; for (const p of pay) { const m = E.round(Math.min(E.num(p.montant) - (p.mode === "Espèces" ? rendu : 0), reste), E.dec(D)); if (m <= 0) continue; reste = E.round(reste - m, E.dec(D));
      const r = window.METIER.encaisser({ facture: f.id, date, montant: m, mode: p.mode, compteTreso: p.compte || CM.compteMode(p.mode, D), ref: p.ref || "" }); S.put("reglements", { ...D.reglements[r.id], session: sess.id }, { silent: true }); }
    sauver({ ...CM.doc(sess.id) }, "Ticket " + f.num, E.fmt(tot.net) + (credit > 0 ? " dont crédit " + E.fmt(credit) : ""));
    return { facture: D.factures[f.id], rendu, credit };
  };
  // reprise d'un ticket resté en brouillon après un refus de normalisation : la même facture, jamais une nouvelle
  CM.reprendreTicket = async (factureId, paiements, o = {}) => { const D = S.cur; const f = D.factures[factureId]; if (!f || f.canal !== "comptoir") throw new Error("Ticket introuvable.");
    if (f.statut === "Comptabilisée") throw new Error("Ce ticket est déjà validé.");
    if (f.documentFiscal === "normalisee" && !(window.EMECEF && EMECEF.normalisee(f))) { const r = await EMECEF.normaliserOuAttendre(f, f.mecefPaiement || "ESPECES", D); if (!r.ok) U().toast(r.message, "info"); }
    P().facPoster(D.factures[f.id]); let reste = E.facReste(D, D.factures[f.id]);
    for (const p of paiements || []) { const m = Math.min(E.num(p.montant), reste); if (m <= 0) continue; reste -= m; const r = window.METIER.encaisser({ facture: f.id, date: f.date, montant: m, mode: p.mode, compteTreso: p.compte || CM.compteMode(p.mode, D) }); S.put("reglements", { ...D.reglements[r.id], session: f.session }, { silent: true }); }
    return D.factures[f.id]; };
  // contrôle et fermeture : théorique par mode (fonds + encaissements de la session), compté, écart ; l'écart d'espèces est comptabilisé
  CM.etatCaisse = (sessionId, D = D0()) => { const s = CM.doc(sessionId, D); const R = Object.values(D.reglements || {}).filter(r => r && !r._del && r.session === sessionId);
    const par = { "Espèces": E.num(s.fonds) }; for (const r of R) par[r.mode] = E.round((par[r.mode] || 0) + E.num(r.montant), 6);
    const tickets = Object.values(D.factures || {}).filter(f => f && !f._del && f.session === sessionId);
    return { session: s, theorique: par, tickets, ventes: tickets.filter(f => f.statut === "Comptabilisée").reduce((x, f) => x + E.facTotaux(D, f).net, 0), credit: tickets.filter(f => f.statut === "Comptabilisée").reduce((x, f) => x + E.facReste(D, f), 0) }; };
  CM.fermerCaisse = (sessionId, o = {}) => { const D = S.cur; const s = CM.doc(sessionId); if (!s || s.statut !== "Ouverte") throw new Error("Caisse déjà fermée.");
    const st = CM.etatCaisse(sessionId); const compte = o.compte || {}; const ecarts = {}; for (const m of Object.keys({ ...st.theorique, ...compte })) ecarts[m] = E.round(E.num(compte[m] ?? st.theorique[m]) - E.num(st.theorique[m]), E.dec(D));
    const brouillons = st.tickets.filter(f => f.statut !== "Comptabilisée"); if (brouillons.length && !o.forcer) throw new Error(brouillons.length + " ticket(s) non validé(s) : reprenez-les ou annulez-les avant la fermeture.");
    let piece = ""; const e = ecarts["Espèces"] || 0;
    if (Math.abs(e) >= 0.5) { const caisse = CM.compteMode("Espèces", D); const charge = E.compte(D, "6588") ? "6588" : E.compte(D, "658") ? "658" : "658", produit = E.compte(D, "7588") ? "7588" : E.compte(D, "758") ? "758" : "758";
      const lib = (e < 0 ? "Manquant" : "Excédent") + " de caisse · " + s.num;
      const pc = S.posterAuto({ jrn: E.journalTreso(D, caisse), date: o.date || E.today(), lib, lignes: e < 0 ? [{ compte: charge, d: -e, c: 0, lib }, { compte: caisse, d: 0, c: -e, lib }] : [{ compte: caisse, d: e, c: 0, lib }, { compte: produit, d: 0, c: e, lib }] }, { type: "Écart de caisse", id: s.id, num: s.num }); piece = pc.id; }
    return sauver({ ...s, statut: "Fermée", fermeture: Date.now(), compte, theorique: st.theorique, ecarts, pieceEcart: piece, motifEcart: o.motif || "" }, "Fermeture de caisse", Object.entries(ecarts).filter(([, v]) => v).map(([m, v]) => m + " " + E.fmt(v)).join(", ") || "sans écart"); };

  // ---------- statuts séparés d'une facture ----------
  CM.statuts = (f, D = D0()) => { const tot = E.facTotaux(D, f), reste = f.statut === "Comptabilisée" ? E.facReste(D, f) : tot.net;
    const stock = (f.lignes || []).filter(l => stocke(art(l.article, D))); const mv = Object.values(D.mouvements || {}).filter(m => m && !m._del && (m.origine === f.id));
    const pc = f.piece && D.pieces[f.piece]; const vente = f.type === "V" && ["FAC", "AV"].includes(f.nature);
    const nrm = !vente ? "Sans objet" : window.EMECEF && EMECEF.normalisee(f) ? "Normalisée" : f.mecefEtat === "en_attente" ? "En attente" : f.mecefEtat === "erreur" ? "Erreur" : f.documentFiscal === "simple" ? "Non normalisée (choix)" : window.EMECEF && EMECEF.actif(D) ? "À normaliser" : "Non requise";
    return { commercial: f.nature === "DV" ? "Devis" : f.statut === "Comptabilisée" ? "Validée" : "Brouillon",
      livraison: !stock.length ? "Sans objet" : stock.every(l => l.mvt) ? "Livrée par bon" : f.statut === "Comptabilisée" ? "Livrée à la facture" : "À livrer",
      paiement: f.nature === "DV" ? "Sans objet" : reste <= 0.005 ? "Réglée" : reste < tot.net - 0.005 ? "Partielle" : "Non réglée",
      normalisation: nrm, stock: !stock.length ? "Aucun mouvement" : stock.every(l => l.mvt) ? "Mouvement du bon" : mv.length ? mv.length + " mouvement(s)" : "Pas encore",
      comptabilite: !pc || pc._del ? "Non comptabilisée" : pc.statut === "valide" ? "Écriture validée " + pc.num : "Écriture en brouillon " + pc.num }; };
})();

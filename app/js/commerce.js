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
  const PREFIXE = { DA: "DA-", DP: "DP-", CF: "CF-", BR: "BR-", CC: "CC-", BL: "BL-", TR: "TR-", SC: "CS-", IN: "INV-", PA: "PA-", MC: "MC-", PR: "PR-", CI: "CI-" };
  CM.NOMS = { DA: "Demande d'achat", DP: "Demande de prix", CF: "Commande fournisseur", BR: "Bon de réception", CC: "Commande client", BL: "Bon de livraison", TR: "Transfert", SC: "Session de comptoir", IN: "Inventaire", PA: "Panier en attente", MC: "Mouvement de caisse", PR: "Bon de préparation", CI: "Campagne d'inventaire" };
  const D0 = () => S.cur;
  const utilisateur = () => (S.session && S.session.email) || "local";
  const docs = (D = D0()) => Object.values(D.commerce || {}).filter(x => x && !x._del);
  CM.docs = (type, D = D0()) => docs(D).filter(x => !type || x.type === type);
  CM.doc = (id, D = D0()) => { const x = (D.commerce || {})[id]; return x && !x._del ? x : null; };
  const histo = (doc, act, detail) => [...(doc.historique || []), { t: Date.now(), u: utilisateur(), act, ...(detail ? { detail } : {}) }];
  const sauver = (doc, act, detail) => S.put("commerce", { ...doc, historique: histo(doc, act, detail) });
  const num = type => S.prochainNumero("CM_" + type, PREFIXE[type]);
  const art = (id, D = D0()) => { const a = (D.articles || {})[id]; return a && !a._del ? a : null; };
  const stocke = a => !!a && !a.service && !a.kit; // un kit (lot de vente) n'a pas de stock propre : ses composants en ont
  const r6 = x => E.round(x, 6);

  // ---------- magasins et entrepôts ----------
  CM.depots = (D = D0()) => (D.depots && D.depots.length ? D.depots : [{ id: PRINC, nom: "Magasin principal" }]).filter(x => !x.ferme);
  CM.depotDefaut = (D = D0()) => CM.depots(D)[0].id;
  CM.nomDepot = (id, D = D0()) => ((D.depots || []).find(x => x.id === id) || (id === PRINC || !id ? { nom: "Magasin principal" } : { nom: id })).nom;
  CM.depotDe = m => (m && m.depot) || PRINC;
  // caisses nommées (plusieurs caisses par magasin) ; sans caisse déclarée, chaque caissier ouvre sa propre session comme avant
  CM.caisses = (D = D0()) => ((D && D.caisses) || []).filter(x => x && !x.ferme);
  CM.caisse = (id, D = D0()) => CM.caisses(D).find(x => x.id === id) || null;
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
  CM.reserveActive = (c, D = D0()) => c.statut === "Validée" && !c.reservationLiberee && (!c.reserveJusqu || c.reserveJusqu >= E.today()) && CM.actif("reservation", D);
  CM.reserve = (D, artId, depot) => { let q = 0;
    for (const c of CM.docs("CC", D)) { if (!CM.reserveActive(c, D) || (depot && (c.depot || PRINC) !== depot)) continue; const s = CM.suivi(c, D); c.lignes.forEach((l, i) => { if (l.article === artId) q += Math.max(0, s[i].reste) * (E.num(l.coef) || 1); }); }
    for (const f of CM.ticketsANormaliser(D)) { if (f.stockSorti || (depot && (f.depot || PRINC) !== depot)) continue; for (const l of f.lignes || []) { const a = art(l.article, D); if (!a) continue;
      if (a.kit) { for (const c of a.composants || []) if (c.article === artId) q += CM.qteStock(l) * E.num(c.qte); } else if (l.article === artId) q += CM.qteStock(l); } }
    return r6(q); };
  // ventes validées en caisse, en attente de normalisation : le stock est sorti à la validation, l'écriture attend la normalisation
  CM.ticketsANormaliser = (D = D0()) => Object.values(D.factures || {}).filter(f => f && !f._del && f.valideCaisse && f.statut !== "Comptabilisée" && !f.annule);
  CM.disponible = (D, artId, depot) => r6(CM.stockDepot(D, artId, depot) - CM.reserve(D, artId, depot));
  // sortie possible dans un magasin : jamais plus que le stock du magasin ce jour-là (ni plus tard : sortie antidatée)
  const controleSortie = (D, artId, depot, qte, date) => { const a = art(artId, D); if (!stocke(a)) return;
    let min = CM.stockDepot(D, artId, depot, date); for (const m of Object.values(D.mouvements || {})) if (m && !m._del && m.article === artId && CM.depotDe(m) === depot && m.date > date) min = Math.min(min, CM.stockDepot(D, artId, depot, m.date));
    if (min + 1e-9 < qte) throw new Error("Stock insuffisant de " + a.code + " dans « " + CM.nomDepot(depot, D) + " » (disponible " + E.fmt(min, 2) + ", demandé " + E.fmt(qte, 2) + ")."); };
  CM.controleSortie = controleSortie;

  // ---------- lots, péremptions, numéros de série, kits, retours endommagés ----------
  const ABIME = "ABIME";
  CM.depotAbime = () => { const D = S.cur; const L = (D.depots && D.depots.length ? D.depots : [{ id: PRINC, nom: "Magasin principal" }]).slice(); if (!L.some(x => x.id === ABIME)) { L.push({ id: ABIME, nom: "Retours endommagés", horsVente: true }); S.setMeta({ depots: L }); } return ABIME; };
  const mvtsArticle = (D, artId, depot, date) => Object.values(D.mouvements || {}).filter(m => m && !m._del && m.article === artId && (!depot || CM.depotDe(m) === depot) && (!date || m.date <= date));
  // quantité par lot (lot vide = stock sans numéro de lot), avec sa date de péremption, dans un magasin
  CM.lots = (D, artId, depot, date) => { const par = {};
    for (const m of mvtsArticle(D, artId, depot, date)) { const k = m.lot || ""; const x = par[k] = par[k] || { lot: k, peremption: "", qte: 0 }; const q = E.num(m.qte);
      x.qte = r6(x.qte + (m.type === "Sortie" ? -q : q)); if (m.peremption && (!x.peremption || m.type === "Entrée")) x.peremption = m.peremption; }
    return Object.values(par).filter(x => x.qte > 1e-9).sort((a, b) => (a.peremption || "9999") < (b.peremption || "9999") ? -1 : (a.peremption || "9999") > (b.peremption || "9999") ? 1 : a.lot < b.lot ? -1 : 1); };
  CM.suitLots = (a, D = D0()) => !!a && (!!a.suiviLot || mvtsArticle(D, a.id).some(m => m.lot));
  // premier périmé, premier sorti ; un lot périmé à la date de la vente n'est jamais vendu
  CM.repartirLots = (D, artId, depot, qte, date) => { const a = art(artId, D); if (!CM.suitLots(a, D)) return [{ lot: "", peremption: "", qte: r6(qte) }];
    const L = CM.lots(D, artId, depot, date); const perimes = L.filter(x => x.peremption && x.peremption < date); let reste = r6(qte); const out = [];
    for (const x of L) { if (reste <= 1e-9) break; if (x.peremption && x.peremption < date) continue; const q = r6(Math.min(reste, x.qte)); out.push({ lot: x.lot, peremption: x.peremption, qte: q }); reste = r6(reste - q); }
    if (reste > 1e-9) { const p = perimes.reduce((t, x) => t + x.qte, 0); if (p > 0) throw new Error("« " + a.des + " » : " + E.fmt(p, 2) + " unité(s) en stock sont périmées (lot " + perimes.map(x => x.lot || "sans numéro").join(", ") + ") et ne peuvent pas être vendues ; non périmé disponible : " + E.fmt(qte - reste, 2) + ".");
      out.push({ lot: "", peremption: "", qte: reste }); }
    return out; };
  CM.alertesPeremption = (D = D0(), jours = 30) => { const lim = E.addDays(E.today(), jours); const out = [];
    for (const a of Object.values(D.articles || {})) { if (!a || a._del || !stocke(a)) continue; for (const dp of CM.depots(D)) for (const x of CM.lots(D, a.id, dp.id)) if (x.peremption && x.peremption <= lim) out.push({ article: a.id, des: a.des, depot: dp.id, lot: x.lot, peremption: x.peremption, qte: x.qte, perime: x.peremption < E.today() }); }
    return out.sort((x, y) => x.peremption < y.peremption ? -1 : 1); };
  // numéros de série en stock (entrés et pas encore sortis), dans un magasin ou partout
  CM.seriesEnStock = (D, artId, depot) => { const st = new Map(); for (const m of mvtsArticle(D, artId, depot).sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : (x._t || 0) - (y._t || 0))) for (const n of m.series || []) { if (m.type === "Sortie") st.delete(n); else st.set(n, m.depot || PRINC); } return [...st.keys()]; };
  const normSeries = L => (Array.isArray(L) ? L : String(L || "").split(/[\s,;]+/)).map(x => String(x || "").trim()).filter(Boolean);
  const verifSeries = (a, series, q, ok, quoi) => { if (!a.suiviSerie) return []; const L = normSeries(series);
    if (Math.abs(L.length - q) > 1e-9) throw new Error("« " + a.des + " » : " + E.fmt(q, 0) + " numéro(s) de série attendu(s), " + L.length + " saisi(s).");
    if (new Set(L).size !== L.length) throw new Error("« " + a.des + " » : un numéro de série est saisi deux fois."); for (const n of L) if (!ok(n)) throw new Error("« " + a.des + " » : le numéro de série " + n + " " + quoi + "."); return L; };
  CM.serie = (numero, D = D0()) => { const n = String(numero || "").trim(); const mv = Object.values(D.mouvements || {}).filter(m => m && !m._del && (m.series || []).includes(n)).sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : (x._t || 0) - (y._t || 0));
    if (!mv.length) return null; const a = art(mv[0].article, D) || {}; const vente = [...mv].reverse().find(m => m.type === "Sortie" && !m.transfert); const enStock = mv[mv.length - 1].type !== "Sortie";
    const f = vente && D.factures[vente.origine]; const fin = vente && E.num(a.garantieMois) > 0 ? E.addDays(vente.date, Math.round(E.num(a.garantieMois) * 30.44)) : "";
    return { numero: n, article: a.id, des: a.des, enStock, depot: enStock ? CM.depotDe(mv[mv.length - 1]) : "", vente: vente ? { date: vente.date, ref: vente.ref, client: f ? f.tiers : "" } : null, finGarantie: fin, sousGarantie: !!fin && !enStock && fin >= E.today(), historique: mv.map(m => ({ date: m.date, type: m.type, ref: m.ref, depot: CM.depotDe(m) })) }; };
  // kits disponibles dans un magasin : autant que le composant le plus rare le permet
  CM.disponibleKit = (D, a, depot) => { const c = (a.composants || []).filter(x => E.num(x.qte) > 0); if (!c.length) return 0; return Math.max(0, Math.floor(Math.min(...c.map(x => CM.disponible(D, x.article, depot) / E.num(x.qte))) + 1e-9)); };
  CM.enregistrerKit = (artId, composants) => { if (!CM.peutConfigurer() && !CM.responsable()) throw new Error("Votre rôle ne permet pas de composer un kit."); const a = art(artId); if (!a) throw new Error("Article introuvable.");
    const L = (composants || []).filter(c => c.article && E.num(c.qte) > 0).map(c => { const x = art(c.article); if (!x || x.id === a.id) throw new Error("Composant invalide."); if (x.kit) throw new Error("Un kit ne contient pas un autre kit."); if (!stocke(x)) throw new Error("« " + x.des + " » n'est pas un article stocké."); return { article: x.id, qte: E.num(c.qte) }; });
    if (!L.length) { const { kit, composants: c0, ...b } = a; return S.put("articles", b); }
    if (mvtsArticle(S.cur, a.id).length) throw new Error("« " + a.des + " » a déjà des mouvements de stock : créez un nouvel article pour le kit."); return S.put("articles", { ...a, kit: true, service: false, composants: L }); };
  // sorties (facture de vente) ou entrées (avoir) de stock d'une facture de vente : unités converties, kits éclatés, lots en FEFO, séries contrôlées.
  // Calculé et contrôlé AVANT l'écriture : si quelque chose manque, rien n'est comptabilisé.
  CM.mouvementsVente = (f, D = D0()) => { const sortie = f.nature !== "AV"; const depot = f.depot || ""; const out = [], need = {};
    const orig = !sortie && f.factureOrigine ? Object.values(D.mouvements || {}).filter(m => m && !m._del && m.origine === f.factureOrigine) : [];
    f.lignes.forEach((l, i) => { if (l.mvt) return; const a = art(l.article, D); if (!a || a.service) return; const q = CM.qteStock(l); if (!(q > 0)) return;
      const comps = a.kit ? (a.composants || []).map(c => ({ a: art(c.article, D), q: r6(q * E.num(c.qte)) })) : [{ a, q }];
      for (const c of comps) { if (!stocke(c.a)) continue;
        if (sortie) { need[c.a.id] = r6((need[c.a.id] || 0) + c.q);
          const ser = c.a.id === a.id ? verifSeries(c.a, l.series, c.q, n => CM.seriesEnStock(D, c.a.id, depot || undefined).includes(n), "n'est pas en stock" + (depot ? " dans « " + CM.nomDepot(depot, D) + " »" : "")) : (c.a.suiviSerie ? (() => { throw new Error("« " + c.a.des + " » est suivi par numéro de série : vendez-le hors kit."); })() : []);
          const parts = ser.length ? [{ lot: "", peremption: "", qte: c.q }] : CM.repartirLots(D, c.a.id, depot || undefined, c.q, f.date);
          for (const p of parts) out.push({ article: c.a.id, type: "Sortie", qte: p.qte, ligne: i, ...(p.lot ? { lot: p.lot } : {}), ...(p.peremption ? { peremption: p.peremption } : {}), ...(ser.length ? { series: ser } : {}), ...(a.kit ? { kit: a.id } : {}) }); }
        else { const iO = l.ligneOrigine; const src = orig.filter(m => m.article === c.a.id && (iO === undefined || m.ligne === iO));
          const vendues = src.flatMap(m => m.series || []); const ser = c.a.id === a.id && c.a.suiviSerie ? verifSeries(c.a, l.series, c.q, n => !vendues.length || vendues.includes(n), "ne figure pas sur la facture d'origine") : [];
          let reste = c.q; for (const m of src.filter(x => x.lot)) { if (reste <= 1e-9) break; const x = r6(Math.min(reste, E.num(m.qte))); out.push({ article: c.a.id, type: "Entrée", qte: x, ligne: i, lot: m.lot, ...(m.peremption ? { peremption: m.peremption } : {}), ...(a.kit ? { kit: a.id } : {}) }); reste = r6(reste - x); }
          if (reste > 1e-9) out.push({ article: c.a.id, type: "Entrée", qte: reste, ligne: i, ...(ser.length ? { series: ser } : {}), ...(a.kit ? { kit: a.id } : {}) }); } } });
    for (const id in need) { const dispo = E.stockDisponible(D, id, f.date); if (dispo + 1e-9 < need[id]) throw new Error("Stock insuffisant pour " + art(id, D).code + " au " + E.fdate(f.date) + " (disponible " + E.fmt(dispo, 2) + ", demandé " + E.fmt(need[id], 2) + ")."); if (depot) controleSortie(D, id, depot, need[id], f.date); }
    return out; };

  // ---------- unités de vente et tarifs ----------
  // Une seule fiche article ; l'unité de stock est l'unité de base de l'article (a.unite, coefficient 1). Les autres unités de vente
  // (a.unites : carton, pack, kg…) portent leur coefficient vers l'unité de stock et, si besoin, leur propre prix.
  // Sur une ligne de vente : qte et pu sont exprimés dans l'unité vendue (uv) ; coef (figé) convertit vers l'unité de stock.
  CM.unitesVente = a => !a ? [] : [{ u: a.unite || "unité", coef: 1, prix: E.num(a.prix), codeBarres: a.codeBarres || "", base: true },
    ...(a.unites || []).filter(x => x && String(x.u || "").trim() && E.num(x.coef) > 0).map(x => ({ u: String(x.u).trim(), coef: E.num(x.coef), prix: x.prix === "" || x.prix == null ? null : E.num(x.prix), codeBarres: x.codeBarres || "" }))];
  CM.unite = (a, u) => { const L = CM.unitesVente(a); return L.find(x => x.u === u) || L[0]; };
  CM.qteStock = l => r6(E.num(l.qte) * (E.num(l.coef) || 1));
  // lecture d'un code-barres : celui de l'article (unité de base) ou celui d'une unité (carton, pack…)
  // 3.41.1 : code lu par un lecteur réglé en QWERTY sur un PC AZERTY, ou UPC-A avec un 0 devant : même article (CODEBARRE.normal)
  const nCode = c => { c = String(c || "").trim(); const C = typeof window !== "undefined" && window.CODEBARRE; return C && C.normal ? C.normal(c) : c; };
  CM.parCode = (code, D = D0()) => { code = nCode(code); if (!code) return null;
    for (const a of Object.values(D.articles || {})) { if (!a || a._del) continue; const u = CM.unitesVente(a).find(x => x.codeBarres && (x.codeBarres === code || nCode(x.codeBarres) === code)); if (u) return { article: a.id, uv: u.u }; }
    const a = Object.values(D.articles || {}).find(x => x && !x._del && (x.code || "").toLowerCase() === code.toLowerCase()); return a ? { article: a.id, uv: CM.unite(a).u } : null; };
  CM.categories = (D = D0()) => ((D.commercial && D.commercial.categories) || []).length ? D.commercial.categories : [{ id: "DETAIL", lib: "Détaillant" }, { id: "GROS", lib: "Grossiste" }, { id: "PART", lib: "Particulier" }];
  CM.enregistrerCategories = L => { if (!CM.peutConfigurer()) throw new Error("Seul le propriétaire, un administrateur ou le comptable règle les tarifs.");
    const out = []; for (const x of L || []) { const lib = String(x.lib || "").trim(); if (!lib) continue; let id = String(x.id || lib.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8) || "CAT"); while (out.some(y => y.id === id)) id += "1"; out.push({ id, lib }); }
    if (!out.length) throw new Error("Gardez au moins une catégorie."); S.setMeta({ commercial: { ...(S.cur.commercial || {}), categories: out } }); return out; };
  CM.libCategorie = id => (CM.categories().find(x => x.id === id) || { lib: id }).lib;
  // prix proposé pour une vente : prix particulier du client, sinon promotion en cours, sinon tarif de sa catégorie, sinon prix de base ;
  // remise par quantité selon la quantité en unités de stock. Le caissier ou le vendeur peut ensuite le modifier dans ses limites.
  CM.prix = (artId, o = {}, D = D0()) => { const a = art(artId, D); if (!a) throw new Error("Article introuvable."); const un = CM.unite(a, o.uv); const date = o.date || E.today();
    const t = o.client ? (D.tiers || {})[o.client] : null; let base = E.num(a.prix), source = "Prix de base";
    const cat = t && t.categorieTarif; if (cat && a.tarifs && a.tarifs[cat] !== undefined && a.tarifs[cat] !== "" && E.num(a.tarifs[cat]) > 0) { base = E.num(a.tarifs[cat]); source = "Tarif " + CM.libCategorie(cat); }
    const promo = (a.promos || []).find(p => p && E.num(p.prix) > 0 && (!p.du || p.du <= date) && (!p.au || p.au >= date)); if (promo && E.num(promo.prix) < base) { base = E.num(promo.prix); source = "Promotion" + (promo.au ? " jusqu'au " + promo.au.split("-").reverse().join("/") : ""); }
    const pc = t && t.prixArticles ? t.prixArticles[a.id] : undefined; if (pc !== undefined && pc !== "" && E.num(pc) > 0) { base = E.num(pc); source = "Prix particulier du client"; }
    const pu = un.base ? base : un.prix != null && source === "Prix de base" ? un.prix : base * un.coef;
    const qs = E.num(o.qte || 1) * un.coef; const rq = (a.remisesQte || []).filter(x => E.num(x.min) > 0 && qs + 1e-9 >= E.num(x.min)).sort((x, y) => E.num(y.min) - E.num(x.min))[0];
    return { pu: E.round(pu, 6), remise: rq ? E.num(rq.taux) : 0, coef: un.coef, uv: un.u, source: rq ? source + " · remise de " + E.num(rq.taux) + " % dès " + E.num(rq.min) + " " + (a.unite || "unités") : source }; };
  CM.enregistrerTarifs = (artId, o = {}) => { if (!CM.peutConfigurer() && !CM.responsable()) throw new Error("Votre rôle ne permet pas de modifier les tarifs."); const a = art(artId); if (!a) throw new Error("Article introuvable.");
    const unites = (o.unites || []).filter(x => String(x.u || "").trim()).map(x => { if (!(E.num(x.coef) > 0)) throw new Error("Unité « " + x.u + " » : le coefficient doit être positif."); if (String(x.u).trim() === (a.unite || "unité")) throw new Error("« " + x.u + " » est déjà l'unité de stock de l'article."); return { u: String(x.u).trim(), coef: E.num(x.coef), prix: x.prix === "" || x.prix == null ? "" : E.num(x.prix), codeBarres: String(x.codeBarres || "").trim() }; });
    if (new Set(unites.map(x => x.u)).size !== unites.length) throw new Error("Deux unités portent le même nom.");
    const codes = unites.map(x => x.codeBarres).filter(Boolean); for (const c of codes) { const autre = CM.parCode(c); if (autre && autre.article !== a.id) throw new Error("Le code-barres " + c + " appartient déjà à un autre article."); }
    const tarifs = {}; for (const [k, v] of Object.entries(o.tarifs || {})) if (v !== "" && v != null && E.num(v) > 0) tarifs[k] = E.num(v);
    const promos = (o.promos || []).filter(p => E.num(p.prix) > 0).map(p => { if (p.du && p.au && p.au < p.du) throw new Error("Promotion : la fin est avant le début."); return { prix: E.num(p.prix), du: p.du || "", au: p.au || "" }; });
    const remisesQte = (o.remisesQte || []).filter(x => E.num(x.min) > 0 && E.num(x.taux) > 0).map(x => { if (E.num(x.taux) > 100) throw new Error("Remise par quantité supérieure à 100 %."); return { min: E.num(x.min), taux: E.num(x.taux) }; });
    const suivi = {}; if (o.suiviLot !== undefined) suivi.suiviLot = !!o.suiviLot; if (o.suiviSerie !== undefined) { if (!!o.suiviSerie !== !!a.suiviSerie && E.stockEtat(S.cur, a.id).qte > 1e-9) throw new Error("Le suivi par numéro de série se change quand l'article n'est plus en stock."); suivi.suiviSerie = !!o.suiviSerie; }
    if (o.garantieMois !== undefined) suivi.garantieMois = E.num(o.garantieMois) > 0 ? E.num(o.garantieMois) : "";
    return S.put("articles", { ...a, unites, tarifs, promos, remisesQte, ...suivi, ...(o.categorie !== undefined ? { categorie: String(o.categorie || "").trim() } : {}) }); };
  CM.categorieClient = (tiersId, cat) => { const t = S.cur.tiers[tiersId]; if (!t) throw new Error("Client inconnu."); if (cat && !CM.categories().some(x => x.id === cat)) throw new Error("Catégorie inconnue."); return S.put("tiers", { ...t, categorieTarif: cat || "" }); };
  CM.prixClient = (tiersId, artId, prix) => { const t = S.cur.tiers[tiersId]; if (!t) throw new Error("Client inconnu."); const p = { ...(t.prixArticles || {}) }; if (prix === "" || prix == null || !(E.num(prix) > 0)) delete p[artId]; else p[artId] = E.num(prix); return S.put("tiers", { ...t, prixArticles: p }); };

  // ---------- lignes ----------
  // achat : quantité en unités d'achat, coefficient figé à la date du document (conv) ; vente : unités de vente (conv 1)
  CM.ligne = (artId, o = {}, achat = false) => { const a = art(artId); if (!a) throw new Error("Article introuvable.");
    const conv = achat ? E.conversionAchat(a) : 1; const tva = o.tva !== undefined ? String(o.tva) : (a.tva === "" || a.tva == null ? "" : String(a.tva));
    if (achat) return { article: a.id, des: o.des || a.des, qte: E.num(o.qte) || 1, pu: o.pu !== undefined && o.pu !== "" ? E.num(o.pu) : E.num(a.coutAchat || a.cout), remise: E.num(o.remise), tva, conv, unite: a.uniteAchat || a.unite || "", qteStock: 0 };
    const pr = CM.prix(a.id, { uv: o.uv, client: o.client, qte: E.num(o.qte) || 1, date: o.date });
    return { article: a.id, des: o.des || a.des, qte: E.num(o.qte) || 1, pu: o.pu !== undefined && o.pu !== "" ? E.num(o.pu) : pr.pu, remise: o.remise !== undefined && o.remise !== "" ? E.num(o.remise) : pr.remise, tva, conv: 1, unite: pr.uv, uv: pr.uv, coef: pr.coef }; };
  const qteStock = l => r6(E.num(l.qte) * (E.num(l.conv) || 1));

  // ---------- documents (demandes, commandes) ----------
  CM.creer = (type, o) => { if (!PREFIXE[type]) throw new Error("Type de document inconnu.");
    if (["CF", "CC", "DP"].includes(type) && (!o.tiers || !(S.cur.tiers[o.tiers]))) throw new Error("Choisissez " + (type === "CC" ? "le client." : "le fournisseur."));
    const lignes = (o.lignes || []).map(l => ({ ...l, qte: E.num(l.qte), pu: E.num(l.pu), remise: E.num(l.remise) })); if (["CF", "CC", "DA", "DP"].includes(type) && !lignes.length) throw new Error("Ajoutez au moins une ligne.");
    for (const l of lignes) if (!(l.qte > 0)) throw new Error("Quantité invalide sur « " + (l.des || "") + " ».");
    const doc = { type, num: num(type), date: o.date || E.today(), tiers: o.tiers || "", depot: verifDepot(o.depot || CM.depotDefaut()), objet: o.objet || "", lignes, statut: "Brouillon", ...(o.source ? { source: o.source } : {}), ...(o.livraisonPrevue ? { livraisonPrevue: o.livraisonPrevue } : {}), ...(o.reserveJusqu ? { reserveJusqu: o.reserveJusqu } : {}), ...(o.portail ? { portail: o.portail } : {}), historique: [] };
    return sauver(doc, o.portail ? "Création depuis le portail clients" : "Création");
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
    if (d.type === "CC" && CM.acompteDisponible(d.id) > 0.005) throw new Error("Un acompte de " + E.fmt(CM.acompteDisponible(d.id)) + " a été reçu sur cette commande : remboursez-le au client (Trésorerie) avant d'annuler.");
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
      const prs = d.type === "CC" ? docs(D).filter(x => x.type === "PR" && x.source && x.source.id === d.id && x.statut !== "Annulée") : [];
      const sumPr = st => prs.filter(x => st.includes(x.statut)).reduce((t, x) => t + x.lignes.filter(y => y.src === i).reduce((u, y) => u + E.num(x.statut === "À préparer" ? y.qte : y.prepare ?? y.qte), 0), 0);
      return { cmd: E.num(l.qte), fait: r6(fait), facture: r6(facture), reste: d.statut === "Annulée" ? 0 : aLivrer, resteFacture: r6(E.num(l.qte) - facture), service: !stocke(a), prepare: r6(sumPr(["Contrôlé", "Livré"])), enPreparation: r6(sumPr(["À préparer", "Préparé"])) }; });
  };
  CM.etatCommande = d => { if (d.statut !== "Validée") return d.statut; const s = CM.suivi(d); const L = d.type === "CC" ? "livrée" : "reçue";
    const fait = s.every(x => x.service || x.reste <= 0), rien = s.every(x => x.service || x.fait <= 0), fac = s.every(x => x.resteFacture <= 0);
    if (fait && fac) return "Soldée"; if (fait) return (d.type === "CC" ? "Livrée" : "Reçue") + ", à facturer";
    if (rien && d.type === "CC" && s.some(x => x.enPreparation > 0)) return "En préparation"; if (rien && d.type === "CC" && s.some(x => x.prepare > 0)) return "Préparée";
    return rien ? "En attente" : "Partiellement " + L; };

  // ---------- livraison (sortie) et réception (entrée) ----------
  CM.livrer = (ccId, o = {}) => { const c = CM.doc(ccId); if (!c || c.type !== "CC") throw new Error("Commande client introuvable."); if (c.statut !== "Validée") throw new Error("Validez d'abord la commande.");
    const D = S.cur, date = o.date || E.today(), depot = verifDepot(o.depot || c.depot || PRINC); const s = CM.suivi(c); const L = [];
    const avecPrep = CM.preparationRequise(D);
    c.lignes.forEach((l, i) => { const max = avecPrep ? r6(Math.min(s[i].reste, s[i].prepare - s[i].fait)) : s[i].reste; const q = E.num(o.qtes ? o.qtes[i] : max); if (!(q > 0) || s[i].service) return;
      if (q > s[i].reste + 1e-9) throw new Error("« " + l.des + " » : " + E.fmt(q, 2) + " à livrer pour " + E.fmt(s[i].reste, 2) + " restant.");
      if (avecPrep && q > max + 1e-9) throw new Error("« " + l.des + " » : seules " + E.fmt(Math.max(0, max), 2) + " unité(s) ont été préparées et contrôlées."); L.push({ ...l, qte: q, src: i }); });
    if (!L.length) throw new Error("Rien à livrer.");
    const need = {}; L.forEach(l => need[l.article] = (need[l.article] || 0) + CM.qteStock(l)); for (const a in need) controleSortie(D, a, depot, need[a], date);
    const plans = L.map((l, k) => { const a = art(l.article, D); const qs = CM.qteStock(l); const ser = a && a.suiviSerie ? verifSeries(a, o.series && o.series[l.src], qs, n => CM.seriesEnStock(D, a.id, depot).includes(n), "n'est pas en stock dans « " + CM.nomDepot(depot, D) + " »") : [];
      return ser.length ? [{ lot: "", qte: qs, series: ser }] : CM.repartirLots(D, l.article, depot, qs, date); }); // calculés avant tout enregistrement
    L.forEach((l, k) => { if (plans[k].some(p => p.series)) L[k] = { ...l, series: plans[k][0].series }; });
    const bl = sauver({ type: "BL", num: num("BL"), date, tiers: c.tiers, depot, lignes: L, statut: "Validée", source: { id: c.id, num: c.num, type: "CC" }, historique: [] }, "Livraison validée", c.num);
    for (const l of L) { const st = E.stockEtat(D, l.article, date); for (const p of plans[L.indexOf(l)]) S.put("mouvements", { date, article: l.article, type: "Sortie", qte: p.qte, cout: st.cmup, ref: bl.num, origine: bl.id, depot, ligne: L.indexOf(l), ...(p.lot ? { lot: p.lot } : {}), ...(p.peremption ? { peremption: p.peremption } : {}), ...(p.series ? { series: p.series } : {}), _t: Date.now() }); }
    // préparations entièrement livrées : marquées « Livré »
    if (avecPrep) { const s2 = CM.suivi(CM.doc(c.id)); if (s2.every(x => x.service || x.fait + 1e-9 >= x.prepare)) docs(D).filter(x => x.type === "PR" && x.source && x.source.id === c.id && x.statut === "Contrôlé").forEach(x => sauver({ ...x, statut: "Livré" }, "Livré", bl.num)); }
    return bl; };

  // ---------- préparation des commandes (bon de préparation, contrôle) ----------
  CM.preparationRequise = (D = D0()) => !!CM.config(D) && CM.actif("preparation", D);
  CM.preparer = (ccId, o = {}) => { const c = CM.doc(ccId); if (!c || c.type !== "CC") throw new Error("Commande client introuvable."); if (c.statut !== "Validée") throw new Error("Validez d'abord la commande.");
    const s = CM.suivi(c); const L = []; c.lignes.forEach((l, i) => { if (s[i].service) return; const max = r6(s[i].reste - Math.max(0, s[i].prepare - s[i].fait) - s[i].enPreparation); const q = E.num(o.qtes ? o.qtes[i] : max); if (!(q > 0)) return;
      if (q > max + 1e-9) throw new Error("« " + l.des + " » : " + E.fmt(q, 2) + " à préparer pour " + E.fmt(Math.max(0, max), 2) + " restant."); L.push({ article: l.article, des: l.des, qte: q, unite: l.unite || "", uv: l.uv, coef: l.coef, src: i }); });
    if (!L.length) throw new Error("Rien à préparer.");
    return sauver({ type: "PR", num: num("PR"), date: o.date || E.today(), tiers: c.tiers, depot: c.depot || PRINC, lignes: L, statut: "À préparer", source: { id: c.id, num: c.num, type: "CC" }, ...(o.preparateur ? { preparateur: o.preparateur } : {}), historique: [] }, "Bon de préparation émis", c.num); };
  CM.marquerPrepare = (prId, o = {}) => { const p = CM.doc(prId); if (!p || p.type !== "PR") throw new Error("Bon de préparation introuvable."); if (p.statut !== "À préparer") throw new Error("Ce bon n'est plus « à préparer ».");
    const L = p.lignes.map((l, i) => { const q = o.qtes ? E.num(o.qtes[i]) : E.num(l.qte); if (q < 0 || q > E.num(l.qte) + 1e-9) throw new Error("« " + l.des + " » : quantité préparée invalide."); return { ...l, prepare: q }; });
    return sauver({ ...p, lignes: L, statut: "Préparé", preparePar: utilisateur(), prepareLe: Date.now() }, "Préparé", L.filter(l => l.prepare < l.qte).length ? "avec manquants" : "complet"); };
  CM.controlerPreparation = (prId, o = {}) => { if (!CM.responsable()) throw new Error("Seul un responsable contrôle une préparation."); const p = CM.doc(prId); if (!p || p.type !== "PR") throw new Error("Bon de préparation introuvable."); if (p.statut !== "Préparé") throw new Error("Le bon doit d'abord être marqué « préparé ».");
    const ecarts = p.lignes.filter(l => E.num(l.prepare) < E.num(l.qte)); if (ecarts.length && !String(o.motif || "").trim()) throw new Error("Préparation incomplète : indiquez le motif (rupture, casse…).");
    return sauver({ ...p, statut: "Contrôlé", controlePar: utilisateur(), controleLe: Date.now(), ...(ecarts.length ? { motifEcart: o.motif } : {}) }, "Contrôlé", o.motif || ""); };
  CM.reserverJusqu = (ccId, date) => { const c = CM.doc(ccId); if (!c || c.type !== "CC") throw new Error("Commande client introuvable."); return sauver({ ...c, reserveJusqu: date || "", reservationLiberee: false }, "Réservation", date ? "jusqu'au " + date.split("-").reverse().join("/") : "sans limite"); };
  CM.libererReservation = (ccId, motif) => { if (!CM.responsable()) throw new Error("Seul un responsable libère une réservation."); const c = CM.doc(ccId); if (!c || c.type !== "CC") throw new Error("Commande client introuvable.");
    if (!String(motif || "").trim()) throw new Error("Indiquez le motif."); return sauver({ ...c, reservationLiberee: true }, "Réservation libérée", motif); };

  // ---------- acomptes sur commande client (4191), imputés sur la facture ----------
  const compteAcompte = (D = D0()) => E.compte(D, "4191") || E.parentConnu(D, "4191") ? "4191" : E.compte(D, "419") ? "419" : "4191";
  CM.totalCommande = (c, D = D0()) => E.facTotaux(D, { tvaDef: E.tvaDefaut(D), aib: 0, lignes: c.lignes.map(l => ({ ...l })) }).net;
  CM.acomptesDe = (ccId, D = D0()) => Object.values(D.reglements || {}).filter(r => r && !r._del && r.acompte && r.commande === ccId);
  CM.acompteDisponible = (ccId, D = D0()) => r6(CM.acomptesDe(ccId, D).reduce((t, r) => t + E.num(r.montant), 0) - Object.values(D.reglements || {}).filter(r => r && !r._del && r.imputationAcompte === ccId).reduce((t, r) => t + E.num(r.montant), 0));
  CM.acompte = (ccId, o = {}) => { const D = S.cur; const c = CM.doc(ccId); if (!c || c.type !== "CC") throw new Error("Commande client introuvable."); if (!["Brouillon", "Validée"].includes(c.statut)) throw new Error("Commande annulée.");
    if (!CM.peutEncaisser()) throw new Error("Votre rôle ne permet pas d'encaisser."); const m = E.round(E.num(o.montant), E.dec(D)); if (!(m > 0)) throw new Error("Montant invalide.");
    const deja = CM.acomptesDe(ccId).reduce((t, r) => t + E.num(r.montant), 0); const tot = CM.totalCommande(c, D); if (deja + m > tot + 0.005) throw new Error("Les acomptes (" + E.fmt(deja + m) + ") dépasseraient le montant de la commande (" + E.fmt(tot) + ").");
    const mo = CM.moyen(o.mode || "ESP", D); if (!mo) throw new Error("Moyen de paiement inconnu."); if (o.ref && refPrise(mo, o.ref)) throw new Error("La référence " + o.ref + " est déjà utilisée.");
    const sess = o.session ? CM.doc(o.session) : CM.sessionOuverte(); const ca = compteAcompte(D);
    const r = S.put("reglements", { sens: "Encaissement", date: o.date || E.today(), tiers: c.tiers, mode: mo.lib, moyen: mo.id, famille: mo.famille, compteTreso: o.compte || CM.compteMoyen(mo, sess, D), montant: m, lib: "Acompte sur commande " + c.num, ref: o.ref || "", ...(o.ref ? { refTransaction: o.ref } : {}),
      commande: c.id, acompte: true, imputations: [{ compte: ca, montant: m, num: c.num, lib: "Acompte " + c.num }], ...(sess && sess.statut === "Ouverte" ? { session: sess.id } : {}), ...(mo.aConfirmer ? { aConfirmer: true } : {}) });
    const pc = S.posterAuto(E.regEcriture(D, r), { type: "Règlement", id: r.id, num: c.num }); S.put("reglements", { ...D.reglements[r.id], piece: pc.id }, { silent: true });
    // CGI : la TVA des prestations de services est exigible à l'encaissement, acomptes compris ; celle des biens à la livraison
    const tv = CM.tvaAcompte(c, m, D); if (tv > 0) { const lib = "TVA exigible sur l'acompte " + c.num + " (prestations de services)";
      const po = S.posterAuto({ jrn: E.jrnDefaut(D, "od"), date: r.date, lib, lignes: [{ compte: CM.compteTVAAttente(D), d: tv, c: 0, lib }, { compte: E.liaison(D, 3), d: 0, c: tv, lib }] }, { type: "TVA sur acompte", id: r.id, num: c.num });
      S.put("reglements", { ...D.reglements[r.id], tvaExigible: tv, pieceTva: po.id }, { silent: true }); }
    sauver({ ...CM.doc(c.id) }, "Acompte reçu", E.fmt(m) + " · " + mo.lib); return D.reglements[r.id]; };
  CM.compteTVAAttente = () => "4458"; // SYSCOHADA : taxes sur le chiffre d'affaires à régulariser ou en attente
  // part de TVA des prestations de services contenue dans un acompte (au prorata du TTC de la commande)
  CM.tvaAcompte = (c, m, D = D0()) => { if ((D.fiscal || {}).assujettiTVA === false) return 0; const t = E.facTotaux(D, { tvaDef: E.tvaDefaut(D), aib: 0, lignes: c.lignes.map(l => ({ ...l })) });
    const serv = E.facTotaux(D, { tvaDef: E.tvaDefaut(D), aib: 0, lignes: c.lignes.filter(l => { const a = D.articles[l.article]; return a ? !!a.service : !l.article; }).map(l => ({ ...l })) });
    const tvaS = serv.vent.reduce((x, v) => x + E.num(v.montant), 0); if (!(tvaS > 0) || !(t.ttc > 0)) return 0; return E.round(m * tvaS / t.ttc, E.dec(D)); };
  // imputation : D 4191 / C 411 du client, en opérations diverses, rattachée à la facture (elle diminue son reste à payer)
  CM.imputerAcompte = (factureId, o = {}) => { const D = S.cur; const f = D.factures[factureId]; if (!f || f._del || f.type !== "V" || f.nature !== "FAC") throw new Error("Facture de vente introuvable.");
    if (f.statut !== "Comptabilisée") throw new Error("Comptabilisez d'abord la facture."); const ccId = o.commande || f.commande; if (!ccId) throw new Error("Cette facture ne vient pas d'une commande.");
    const m = E.round(Math.min(CM.acompteDisponible(ccId, D), E.facReste(D, f), o.montant ? E.num(o.montant) : Infinity), E.dec(D)); if (!(m > 0)) return null;
    const c = CM.doc(ccId, D) || { num: "" }; const ca = compteAcompte(D); const ct = E.tiersCompte(D, f.tiers, E.liaison(D, 1)); const lib = "Imputation de l'acompte " + c.num + " sur " + f.num;
    const r = S.put("reglements", { sens: "Encaissement", date: f.date, tiers: f.tiers, facture: f.id, mode: "Acompte", compteTreso: ca, montant: m, lib, imputationAcompte: ccId });
    const pc = S.posterAuto({ jrn: E.jrnDefaut(D, "od"), date: f.date, lib, lignes: [{ compte: ca, tiers: f.tiers, d: m, c: 0, lib }, { compte: ct, tiers: f.tiers, d: 0, c: m, lib }] }, { type: "Règlement", id: r.id, num: f.num });
    S.put("reglements", { ...D.reglements[r.id], piece: pc.id }, { silent: true });
    // TVA déjà déclarée sur l'acompte : la facture la reprend en entier, on solde donc la TVA en attente au prorata de l'acompte imputé
    const acs = CM.acomptesDe(ccId); const totA = acs.reduce((t, x) => t + E.num(x.montant), 0); const tvA = acs.reduce((t, x) => t + E.num(x.tvaExigible), 0);
    const dejaR = S.vals("reglements").filter(x => x.imputationAcompte === ccId && x.id !== r.id).reduce((t, x) => t + E.num(x.tvaRegularisee), 0);
    const tvR = totA > 0 ? E.round(Math.min(tvA - dejaR, tvA * m / totA), E.dec(D)) : 0;
    if (tvR > 0) { const l2 = "Régularisation de la TVA de l'acompte " + c.num + " sur " + f.num;
      const po = S.posterAuto({ jrn: E.jrnDefaut(D, "od"), date: f.date, lib: l2, lignes: [{ compte: E.liaison(D, 3), d: tvR, c: 0, lib: l2 }, { compte: CM.compteTVAAttente(D), d: 0, c: tvR, lib: l2 }] }, { type: "TVA sur acompte", id: r.id + "-tva", num: f.num });
      S.put("reglements", { ...D.reglements[r.id], tvaRegularisee: tvR, pieceTva: po.id }, { silent: true }); }
    return D.reglements[r.id]; };
  // appelé par la comptabilisation d'une facture : l'acompte de sa commande s'impute tout seul
  CM.apresFacture = f => { try { if (f && f.type === "V" && f.nature === "FAC" && f.commande && CM.acompteDisponible(f.commande) > 0) CM.imputerAcompte(f.id); } catch (e) { console.warn(e); } };
  CM.receptionner = (cfId, o = {}) => { const c = CM.doc(cfId); if (!c || c.type !== "CF") throw new Error("Commande fournisseur introuvable."); if (c.statut !== "Validée") throw new Error("Validez d'abord la commande.");
    const D = S.cur, date = o.date || E.today(), depot = verifDepot(o.depot || c.depot || PRINC); const s = CM.suivi(c); const L = [], ecarts = [];
    c.lignes.forEach((l, i) => { const q = E.num(o.qtes ? o.qtes[i] : s[i].reste); if (!(q > 0) || s[i].service) return;
      if (q > s[i].reste + 1e-9) { if (!o.accepterExcedent) throw new Error("« " + l.des + " » : " + E.fmt(q, 2) + " reçu(s) pour " + E.fmt(s[i].reste, 2) + " restant à recevoir. Cochez « accepter l'excédent » si c'est voulu."); ecarts.push({ ligne: i, commande: s[i].reste, recu: q }); }
      const a = art(l.article); const enStock = new Set(Object.values(S.cur.mouvements || {}).filter(m => m && !m._del && m.article === l.article).length ? CM.seriesEnStock(S.cur, l.article) : []);
      const ser = a && a.suiviSerie ? verifSeries(a, o.series && o.series[i], r6(q * (E.num(l.conv) || 1)), n => !enStock.has(n), "est déjà en stock") : [];
      if (a && a.suiviLot && !(o.lots && o.lots[i])) throw new Error("« " + l.des + " » est suivi par lot : indiquez le numéro de lot.");
      L.push({ ...l, qte: q, src: i, ...(o.lots && o.lots[i] ? { lot: o.lots[i] } : {}), ...(o.peremptions && o.peremptions[i] ? { peremption: o.peremptions[i] } : {}), ...(ser.length ? { series: ser } : {}) }); });
    if (!L.length) throw new Error("Rien à réceptionner.");
    const br = sauver({ type: "BR", num: num("BR"), date, tiers: c.tiers, depot, lignes: L, statut: "Validée", source: { id: c.id, num: c.num, type: "CF" }, ...(ecarts.length ? { ecarts } : {}), ...(o.bonFournisseur ? { bonFournisseur: o.bonFournisseur } : {}), historique: [] }, "Réception validée", c.num + (ecarts.length ? " · écart de quantité" : ""));
    L.forEach((l, k) => { const qs = qteStock(l); const cout = r6(E.num(l.pu) * (1 - E.num(l.remise) / 100) / (E.num(l.conv) || 1));
      S.put("mouvements", { date, article: l.article, type: "Entrée", qte: qs, cout, coutReception: cout, conv: E.num(l.conv) || 1, ref: br.num, origine: br.id, depot, ligne: k, ...(l.lot ? { lot: l.lot } : {}), ...(l.peremption ? { peremption: l.peremption } : {}), ...(l.series ? { series: l.series } : {}), _t: Date.now() }); });
    Object.values(D.factures || {}).filter(f => f && !f._del && f.commande === c.id && f.attenteBL && f.statut !== "Comptabilisée").forEach(f => CM.completerAttenteBL(f.id)); // facture qui attendait ce BL
    return br; };

  // ---------- circuit d'achat : commande → bon de commande envoyé → proforma reçue et validée → BL du fournisseur comparé → facture comparée ----------
  CM.ETAPES_ACHAT = ["Brouillon", "Envoyée", "Proforma reçue", "Validée", "Partiellement reçue", "Reçue", "Facturée"];
  CM.etapeAchat = (c, D = D0()) => { if (c.statut === "Annulée") return "Annulée"; if (c.statut === "Brouillon") return c.proforma ? "Proforma reçue" : c.envoyee ? "Envoyée" : "Brouillon";
    const s = CM.suivi(c, D); const st = s.filter(x => !x.service); const recu = st.some(x => x.fait > 0); const tout = st.every(x => x.reste <= 1e-9);
    const fac = s.every(x => (x.resteFacture || 0) <= 1e-9) && Object.values(D.factures || {}).some(f => f && !f._del && f.commande === c.id && f.statut === "Comptabilisée");
    return fac ? "Facturée" : tout && st.length ? "Reçue" : recu ? "Partiellement reçue" : "Validée"; };
  const peutAcheter = () => ["Propriétaire", "Administrateur", "Comptable", "Responsable de magasin", "Magasinier"].includes(role());
  const valideAchat = () => ["Propriétaire", "Administrateur", "Comptable", "Responsable de magasin"].includes(role());
  // tous les documents du circuit d'achat sont joints : bon de commande (produit par le logiciel), proforma, BL et facture du fournisseur
  const joindre = async (pid, fic, nom) => { if (!fic || !fic.data) return false; await S.joindreJustif(pid, fic.data, { nom: fic.nom || nom, type: fic.type || "", le: Date.now() }); return true; };
  const exigerPiece = (fic, quoi) => { if (!fic || !fic.data) throw new Error("Joignez " + quoi + " (photo ou PDF) : tous les documents d'achat sont gardés avec la commande."); };
  CM.envoyerCommande = async (cfId, o = {}) => { const c = CM.doc(cfId); if (!c || c.type !== "CF") throw new Error("Commande fournisseur introuvable."); if (c.statut !== "Brouillon") throw new Error("Seule une commande en brouillon s'envoie au fournisseur.");
    if (!peutAcheter()) throw new Error("Votre rôle ne permet pas d'envoyer une commande."); if (!c.lignes.length) throw new Error("La commande est vide.");
    const pid = "bc-" + c.id; const bc = await joindre(pid, o.document, "Bon de commande " + c.num);
    return sauver({ ...CM.doc(c.id), envoyee: { le: o.date || E.today(), par: utilisateur(), mode: o.mode || "impression", ...(o.email ? { email: o.email } : {}), ...(bc ? { piece: pid } : {}) } }, "Bon de commande envoyé", (o.mode === "email" ? "par e-mail" : "imprimé") + (bc ? " · joint" : "")); };
  // proforma du fournisseur : prix et TVA proposés, comparés à la commande ; la pièce est jointe (gardée sur l'appareil et déposée en ligne)
  CM.recevoirProforma = async (cfId, o = {}) => { const c = CM.doc(cfId); if (!c || c.type !== "CF") throw new Error("Commande fournisseur introuvable."); if (c.statut !== "Brouillon") throw new Error("La commande est déjà validée.");
    if (!c.envoyee) throw new Error("Envoyez d'abord le bon de commande au fournisseur."); if (!String(o.ref || "").trim()) throw new Error("Indiquez la référence de la proforma.");
    const lignes = c.lignes.map((l, i) => { const x = (o.lignes || [])[i] || {}; const pu = x.pu === undefined || x.pu === "" ? E.num(l.pu) : E.num(x.pu); const qte = x.qte === undefined || x.qte === "" ? E.num(l.qte) : E.num(x.qte);
      return { pu, qte, ...(x.tva !== undefined && x.tva !== "" ? { tva: String(x.tva) } : {}), ecartPrix: E.round(pu - E.num(l.pu), 6), ecartQte: E.round(qte - E.num(l.qte), 6) }; });
    exigerPiece(o.fichier, "la proforma"); const n = ((c.proformas || []).length) + 1; const pid = "proforma-" + c.id + "-" + n; await joindre(pid, o.fichier, "proforma");
    const pf = { ref: String(o.ref).trim(), date: o.date || E.today(), lignes, validite: o.validite || "", ...(o.fichier && o.fichier.data ? { piece: pid, nomFichier: o.fichier.nom || "" } : {}), recuPar: utilisateur(), recuLe: Date.now() };
    const ec = lignes.filter(l => l.ecartPrix || l.ecartQte).length;
    return sauver({ ...CM.doc(c.id), proforma: pf, proformas: [...(c.proformas || []), pf] }, "Proforma reçue", pf.ref + (ec ? " · " + ec + " écart(s) avec la commande" : " · conforme à la commande")); };
  // validation de la proforma : ses prix et quantités deviennent ceux de la commande, qui est alors validée (elle peut être réceptionnée)
  CM.validerProforma = (cfId, o = {}) => { const c = CM.doc(cfId); if (!c || c.type !== "CF" || !c.proforma) throw new Error("Aucune proforma à valider."); if (c.statut !== "Brouillon") throw new Error("La commande est déjà validée.");
    if (!valideAchat()) throw new Error("Seul un responsable valide la proforma.");
    const L = c.lignes.map((l, i) => { const x = c.proforma.lignes[i] || {}; return { ...l, pu: x.pu, qte: x.qte, ...(x.tva !== undefined ? { tva: x.tva } : {}) }; }).filter(l => E.num(l.qte) > 0);
    if (!L.length) throw new Error("La proforma ne contient aucune quantité.");
    sauver({ ...c, lignes: L, proforma: { ...c.proforma, validee: true, valideePar: utilisateur(), valideeLe: Date.now() } }, "Proforma validée", c.proforma.ref + (o.motif ? " · " + o.motif : ""));
    return CM.valider(c.id); };
  // BL du fournisseur comparé à la commande : quantité livrée par ligne, écarts (manquant, excédent, article hors commande)
  CM.comparerBL = (cfId, bl = {}, D = D0()) => { const c = CM.doc(cfId, D); if (!c || c.type !== "CF") throw new Error("Commande fournisseur introuvable."); const s = CM.suivi(c, D);
    const lignes = c.lignes.map((l, i) => { if (s[i].service) return null; const blq = bl.qtes && bl.qtes[i] !== undefined && bl.qtes[i] !== "" ? E.num(bl.qtes[i]) : 0;
      const reste = s[i].reste; const ecart = E.round(blq - reste, 6); return { ligne: i, article: l.article, des: l.des, commande: E.num(l.qte), dejaRecu: E.round(E.num(l.qte) - reste, 6), reste, bl: blq, ecart, etat: Math.abs(ecart) < 1e-9 ? "conforme" : ecart < 0 ? (blq ? "manquant" : "non livré") : "excédent" }; }).filter(Boolean);
    const hors = (bl.horsCommande || []).filter(x => E.num(x.qte) > 0).map(x => ({ des: x.des, qte: E.num(x.qte), etat: "hors commande" }));
    const ecarts = lignes.filter(l => l.etat !== "conforme" && !(l.etat === "non livré" && bl.partiel)).concat(hors);
    return { lignes, hors, ecarts, conforme: !ecarts.length }; };
  // réception à partir du BL : l'utilisateur valide les quantités réellement reçues (par défaut celles du BL) ; les écarts sont notifiés et gardés
  CM.receptionnerBL = async (cfId, o = {}) => { const c = CM.doc(cfId); const D = S.cur; if (!String(o.refBL || "").trim()) throw new Error("Indiquez le numéro du BL du fournisseur."); exigerPiece(o.fichier, "le BL du fournisseur");
    const cmp = CM.comparerBL(cfId, { qtes: o.qtesBL, horsCommande: o.horsCommande, partiel: o.partiel }, D);
    const qtes = c.lignes.map((l, i) => o.qtesRecues && o.qtesRecues[i] !== undefined && o.qtesRecues[i] !== "" ? E.num(o.qtesRecues[i]) : E.num((o.qtesBL || [])[i] || 0));
    for (const l of cmp.lignes) if (qtes[l.ligne] > l.bl + 1e-9) throw new Error("« " + l.des + " » : " + E.fmt(qtes[l.ligne], 2) + " reçu(s) pour " + E.fmt(l.bl, 2) + " sur le BL. Corrigez le BL ou la quantité reçue.");
    const br = CM.receptionner(cfId, { ...o, qtes, bonFournisseur: String(o.refBL).trim(), accepterExcedent: !!o.accepterExcedent });
    const ecR = cmp.lignes.filter(l => Math.abs(qtes[l.ligne] - l.bl) > 1e-9).map(l => ({ des: l.des, bl: l.bl, recu: qtes[l.ligne], etat: "écart BL / reçu" }));
    const pid = "blf-" + br.id; if (o.fichier && o.fichier.data) await S.joindreJustif(pid, o.fichier.data, { nom: o.fichier.nom || "BL fournisseur", type: o.fichier.type || "", le: Date.now() });
    const ecarts = [...cmp.ecarts.map(x => ({ des: x.des, commande: x.reste, bl: x.bl !== undefined ? x.bl : x.qte, etat: x.etat })), ...ecR];
    const out = sauver({ ...CM.doc(br.id), blFournisseur: { ref: String(o.refBL).trim(), date: o.dateBL || br.date, lignes: cmp.lignes.map(l => ({ ligne: l.ligne, qte: l.bl })), ...(o.fichier && o.fichier.data ? { piece: pid } : {}) }, ...(ecarts.length ? { ecartsBL: ecarts } : {}) }, "BL fournisseur rapproché", ecarts.length ? ecarts.length + " écart(s)" : "conforme");
    if (ecarts.length) sauver({ ...CM.doc(cfId) }, "Écarts à la réception", br.num + " : " + ecarts.map(x => x.des + " (" + x.etat + ")").join(", "));
    return { br: out, ecarts }; };
  // facture du fournisseur (lue par le scanner ou saisie) comparée à ce qui a été reçu et pas encore facturé
  CM.comparerFactureAchat = (cfId, fa = {}, D = D0()) => { const c = CM.doc(cfId, D); if (!c || c.type !== "CF") throw new Error("Commande fournisseur introuvable.");
    const cand = CM.aFacturer(cfId, D); const parLigne = {}; cand.forEach(x => { const i = x.cmdl; (parLigne[i] = parLigne[i] || { recu: 0, pu: E.num(x.pu), cands: [] }); parLigne[i].recu = E.round(parLigne[i].recu + x.max, 6); parLigne[i].cands.push(x); });
    const s = CM.suivi(c, D);
    const lignes = c.lignes.map((l, i) => { const x = (fa.lignes || [])[i] || {}; const q = E.num(x.qte); const pu = x.pu === undefined || x.pu === "" ? E.num(l.pu) : E.num(x.pu); const pl = parLigne[i] || { recu: 0, cands: [] };
      const attenduRestant = s[i].service ? 0 : E.round(s[i].reste, 6); const ecQ = E.round(q - pl.recu, 6); const ecP = E.round(pu - E.num(l.pu), 6);
      const etat = !q && !pl.recu ? "" : Math.abs(ecQ) < 1e-9 ? (Math.abs(ecP) < 1e-6 ? "conforme" : "écart de prix") : ecQ < 0 ? "facture partielle" : ecQ <= attenduRestant + 1e-9 ? "en attente de BL" : "facturé non commandé";
      return { ligne: i, des: l.des, recuNonFacture: pl.recu, facture: q, pu, puCommande: E.num(l.pu), ecartQte: ecQ, ecartPrix: ecP, etat, attenduRestant }; }).filter(l => l.etat);
    const attente = lignes.filter(l => l.etat === "en attente de BL"), alertes = lignes.filter(l => ["facturé non commandé", "écart de prix"].includes(l.etat));
    return { lignes, partielle: lignes.some(l => l.etat === "facture partielle"), attente, alertes, conforme: lignes.every(l => l.etat === "conforme") }; };
  // création de la facture d'achat rattachée aux réceptions : quantités et prix de la facture du fournisseur, pièce jointe, règles du scanner pour la TVA et l'AIB
  CM.facturerAchat = async (cfId, o = {}) => { const D = S.cur; const c = CM.doc(cfId); if (!String(o.refFournisseur || "").trim()) throw new Error("Indiquez le numéro de la facture du fournisseur."); exigerPiece(o.fichier, "la facture du fournisseur");
    if (Object.values(D.factures).some(f => f && !f._del && f.type === "A" && f.tiers === c.tiers && String(f.refFournisseur || "").trim().toLowerCase() === String(o.refFournisseur).trim().toLowerCase())) throw new Error("La facture " + o.refFournisseur + " de ce fournisseur est déjà enregistrée.");
    const cmp = CM.comparerFactureAchat(cfId, o, D);
    if (cmp.alertes.length && !o.accepterEcarts) throw new Error("Écarts avec la commande : " + cmp.alertes.map(l => l.des + " (" + l.etat + ")").join(", ") + ". Faites corriger la facture par le fournisseur, ou acceptez les écarts.");
    if (cmp.attente.length && !o.marchandiseAttendue) throw new Error("La facture compte plus que ce qui a été reçu : " + cmp.attente.map(l => l.des).join(", ") + ". Si le reste de la marchandise doit encore arriver, cochez « marchandise attendue » : la facture attendra le BL.");
    const qtes = {}, prix = {}; const cand = CM.aFacturer(cfId, D);
    for (const l of cmp.lignes) { let q = Math.min(l.facture, l.recuNonFacture); for (const x of cand.filter(y => y.cmdl === l.ligne)) { const k = Math.min(q, x.max); qtes[x.cle] = k; prix[x.cle] = l.pu; q = E.round(q - k, 6); } }
    cand.forEach(x => { if (qtes[x.cle] === undefined) qtes[x.cle] = 0; });
    const f = CM.facturer(cfId, { qtes, prix, refFournisseur: String(o.refFournisseur).trim(), date: o.date, frais: o.frais, notes: o.notes });
    // règles du scanner : TVA déductible seulement sur facture normalisée au nom de l'entreprise, sinon dans le coût ; AIB facturé par le fournisseur
    const motifs = CM.motifsTVAAchat(D, o.scan || { codeMecef: o.codeMecef || "" }); const aib = o.aib !== undefined ? E.num(o.aib) : 0;
    const extra = { ...(motifs.length ? { tvaNonDeductible: true, motifTVA: motifs.join(" ") } : {}), ...(aib ? { aib } : {}), ...(o.codeMecef ? { codeMecefFournisseur: o.codeMecef } : {}), comparaison: { lignes: cmp.lignes.map(l => ({ des: l.des, recu: l.recuNonFacture, facture: l.facture, etat: l.etat })), partielle: cmp.partielle } };
    if (cmp.attente.length) extra.attenteBL = cmp.attente.map(l => ({ ligne: l.ligne, des: l.des, qte: E.round(l.facture - l.recuNonFacture, 6), pu: l.pu }));
    S.put("factures", { ...D.factures[f.id], ...extra });
    if (o.fichier && o.fichier.data) { await S.joindreJustif(f.id, o.fichier.data, { nom: o.fichier.nom || "Facture fournisseur", type: o.fichier.type || "", le: Date.now() }); }
    sauver({ ...CM.doc(cfId) }, "Facture fournisseur rapprochée", o.refFournisseur + (cmp.partielle ? " · partielle" : "") + (cmp.attente.length ? " · en attente de BL" : ""));
    return { facture: D.factures[f.id], comparaison: cmp }; };
  // après une nouvelle réception, une facture en attente de BL reçoit les lignes enfin livrées
  CM.completerAttenteBL = (factureId) => { const D = S.cur; const f = D.factures[factureId]; if (!f || !f.attenteBL || f.statut === "Comptabilisée") return f; const cand = CM.aFacturer(f.commande, D); const L = f.lignes.slice(); const reste = [];
    for (const a of f.attenteBL) { let q = a.qte; for (const x of cand.filter(y => y.cmdl === a.ligne)) { if (q <= 1e-9) break; const k = Math.min(q, x.max); const { cle, doc, max, src, ...l } = x; L.push({ ...l, qte: k, pu: a.pu, compte: "" }); q = E.round(q - k, 6); } if (q > 1e-9) reste.push({ ...a, qte: q }); }
    const g = { ...f, lignes: L }; if (reste.length) g.attenteBL = reste; else delete g.attenteBL; S.put("factures", g); return D.factures[factureId]; };
  // lignes lues par le scanner (désignation, quantité, montant) rapprochées des lignes de la commande par les mots de la désignation
  CM.lignesDepuisScan = (cfId, a = {}, D = D0()) => { const c = CM.doc(cfId, D); const mots = x => new Set(String(x || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(w => w.length > 2));
    const out = c.lignes.map(() => ({})); const pris = new Set();
    for (const ld of a.lignesDetail || []) { const m = mots(ld.des); let best = -1, sc = 0;
      c.lignes.forEach((l, i) => { if (pris.has(i)) return; const ar = D.articles[l.article] || {}; const ref = mots(l.des + " " + (ar.code || "")); let n = 0; m.forEach(w => { if (ref.has(w)) n++; }); if (n > sc) { sc = n; best = i; } });
      if (best >= 0) { pris.add(best); const q = E.num(ld.qte) || 1; out[best] = { qte: q, pu: ld.montant ? E.round(E.num(ld.montant) / q, 6) : "" }; } }
    return out; };
  // ---------- lecture directe des documents du fournisseur (scanner) et traitement sans saisie ----------
  CM.typeDocumentAchat = (a = {}) => { const t = [a.typeDocument, a.texte, a.libelle, a.numero].filter(Boolean).join(" ");
    if (/pro.?forma|devis|cotation|offre de prix/i.test(t)) return "proforma";
    if (/bon de livraison|bordereau de livraison|\bBL\b|delivery note|bon de r[ée]ception/i.test(t) && !a.codeMecef) return "bl";
    return "facture"; };
  CM.lireDocumentAchat = async (fichier, D = D0()) => { if (!window.SCAN || !SCAN.analyser) throw new Error("Le scanner n'est pas disponible sur ce poste.");
    const x = await SCAN.analyser(D, fichier.brut || fichier, { sens: "achat" }); const a = (x && (x.analyse || x)) || {};
    const tiers = SCAN.trouverTiers ? SCAN.trouverTiers(D, a) : ""; const ref = String(a.numero || "").trim();
    const aibPct = E.num(a.aib) && E.num(a.ht) ? E.round(E.num(a.aib) / E.num(a.ht) * 100, 0) : 0;
    return { type: CM.typeDocumentAchat(a), ref, date: a.date || "", codeMecef: a.codeMecef || "", tiers, aib: E.tauxAIB(D).includes(aibPct) ? aibPct : 0, lignesDetail: a.lignesDetail || [], numCommande: ((a.texte || "").match(/CF-\d{6}/) || [])[0] || "", analyse: a }; };
  // commande concernée : le numéro CF lu sur le document, sinon la seule commande du fournisseur qui attend ce document
  CM.commandePourDocument = (doc, D = D0()) => { const L = CM.docs("CF", D).filter(c => c.statut !== "Annulée");
    if (doc.numCommande) { const c = L.find(x => x.num === doc.numCommande); if (c) return c; }
    const attend = c => doc.type === "proforma" ? c.statut === "Brouillon" && !!c.envoyee : doc.type === "bl" ? c.statut === "Validée" && CM.suivi(c, D).some(x => !x.service && x.reste > 1e-9) : c.statut === "Validée" && (CM.aFacturer(c.id, D).length > 0);
    const cand = L.filter(c => (!doc.tiers || c.tiers === doc.tiers) && attend(c)); return cand.length === 1 ? cand[0] : null; };
  CM.autoAchats = (D = D0()) => !!((D.commercial || {}).achatsAuto);
  CM.reglerAutoAchats = v => { if (!CM.peutConfigurer()) throw new Error("Seul le propriétaire, un administrateur ou le comptable règle le traitement automatique des documents d'achat."); S.setMeta({ commercial: { ...(S.cur.commercial || {}), achatsAuto: !!v } }); };
  // un document déposé : lu, rattaché à sa commande, appliqué ; appliqué tout seul s'il est conforme et que le traitement automatique est activé,
  // sinon renvoyé prérempli pour que l'utilisateur valide (écarts, lot à indiquer, commande introuvable)
  CM.traiterDocumentAchat = async (fichier, o = {}) => { const D = S.cur; const doc = o.lu || await CM.lireDocumentAchat(fichier, D);
    const c = o.commande ? CM.doc(o.commande) : CM.commandePourDocument(doc, D); const res = { doc, commande: c ? c.id : null, num: c ? c.num : "", type: doc.type };
    if (!c) return { ...res, aValider: true, raison: "Commande non trouvée : choisissez la commande concernée." };
    const lignes = CM.lignesDepuisScan(c.id, doc.analyse, D); const auto = o.auto !== undefined ? o.auto : CM.autoAchats(D); res.lignes = lignes;
    if (!doc.ref) return { ...res, aValider: true, raison: "Numéro du document non lu : complétez-le." };
    if (doc.type === "proforma") { if (c.statut !== "Brouillon" || !c.envoyee) return { ...res, aValider: true, raison: "La commande n'attend pas de proforma." };
      const x = await CM.recevoirProforma(c.id, { ref: doc.ref, date: doc.date, lignes, fichier }); const ec = x.proforma.lignes.filter(l => l.ecartPrix || l.ecartQte).length;
      if (auto && !ec && valideAchat()) { CM.validerProforma(c.id, { motif: "Proforma conforme, validée automatiquement" }); return { ...res, fait: "Proforma " + doc.ref + " jointe, conforme : commande validée" }; }
      return { ...res, fait: "Proforma " + doc.ref + " jointe" + (ec ? " · " + ec + " écart(s) à valider" : " · à valider"), aValiderEtape: "val" }; }
    if (doc.type === "bl") { const qtes = c.lignes.map((l, i) => lignes[i] && lignes[i].qte !== undefined ? lignes[i].qte : 0); const cmp = CM.comparerBL(c.id, { qtes }, D);
      const lot = c.lignes.some((l, i) => qtes[i] > 0 && (art(l.article, D) || {}).suiviLot || (art(l.article, D) || {}).suiviSerie);
      if (auto && cmp.conforme && !lot) { const r = await CM.receptionnerBL(c.id, { refBL: doc.ref, dateBL: doc.date, qtesBL: qtes, fichier }); return { ...res, fait: "BL " + doc.ref + " joint, conforme : réception " + r.br.num + " validée, stock entré" }; }
      return { ...res, aValider: true, qtesBL: qtes, raison: lot ? "Articles suivis par lot ou numéro de série : indiquez-les." : cmp.conforme ? "Réception à valider." : cmp.ecarts.length + " écart(s) avec la commande : validez ce qui a été reçu." }; }
    const fl = c.lignes.map((l, i) => lignes[i] || {}); const cmp = CM.comparerFactureAchat(c.id, { lignes: fl }, D);
    if (auto && cmp.conforme) { const r = await CM.facturerAchat(c.id, { refFournisseur: doc.ref, date: doc.date, codeMecef: doc.codeMecef, aib: doc.aib, lignes: fl, fichier, scan: doc.analyse });
      P().facPoster(S.cur.factures[r.facture.id]); return { ...res, fait: "Facture " + doc.ref + " jointe, conforme : " + r.facture.num + " comptabilisée" + (S.cur.factures[r.facture.id].tvaNonDeductible ? " (TVA non déductible : pas de facture normalisée)" : "") }; }
    return { ...res, aValider: true, raison: cmp.conforme ? "Facture conforme, à enregistrer." : "Écarts avec les réceptions : " + cmp.lignes.filter(l => l.etat !== "conforme").map(l => l.des + " (" + l.etat + ")").join(", ") }; };
  // documents joints d'une commande fournisseur, dans l'ordre du circuit
  CM.piecesAchat = (c, D = D0()) => { const L = []; if (c.envoyee && c.envoyee.piece) L.push({ pid: c.envoyee.piece, lib: "Bon de commande " + c.num });
    (c.proformas || []).forEach(p => { if (p.piece) L.push({ pid: p.piece, lib: "Proforma " + p.ref }); });
    CM.docs("BR", D).filter(b => b.source && b.source.id === c.id && b.blFournisseur && b.blFournisseur.piece).forEach(b => L.push({ pid: b.blFournisseur.piece, lib: "BL " + b.blFournisseur.ref + " (" + b.num + ")" }));
    Object.values(D.factures || {}).filter(f => f && !f._del && f.type === "A" && f.commande === c.id && S.aJustif(f.id)).forEach(f => L.push({ pid: f.id, lib: "Facture " + (f.refFournisseur || f.num) }));
    return L; };
  CM.motifsTVAAchat = (D, a = {}) => { const m = []; if ((D.fiscal || {}).assujettiTVA === false) return m; // non assujetti : déjà traité par la comptabilisation
    if (window.SCAN && SCAN.regle && SCAN.regle(D).facture && !a.codeMecef && !(a.douane && a.douane.justifie !== false)) m.push("Pas de facture normalisée : la TVA n'est pas déductible (CGI).");
    if (a.derogations && a.derogations.ifu) m.push("Facture sans l'IFU de l'entreprise : TVA non déductible.");
    return m; };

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
      const { cle, doc, max, src, ...l } = x; L.push({ ...l, qte: q, pu: o.prix && o.prix[cle] !== undefined ? E.num(o.prix[cle]) : E.num(l.pu), compte: l.frais ? l.compte || E.compteFrais(D, achat ? "A" : "V", l.frais, !!l.fraisAccessoires) : "" }); } // 3.35 : une ligne de frais garde son compte (7071, 6015…)
    for (const fr of o.frais || []) if (E.num(fr.montant) > 0) L.push({ article: "", des: fr.des || "Frais sur achats", qte: 1, pu: E.num(fr.montant), remise: 0, tva: String(fr.tva ?? ""), compte: fr.compte || (E.compte(D, "6015") ? "6015" : E.compte(D, "601") ? "601" : E.liaison(D, 5)), fraisAccessoires: true });
    if (!L.length) throw new Error("Rien à facturer : livrez ou réceptionnez d'abord, ou tout est déjà facturé.");
    const t = D.tiers[c.tiers] || {}; const date = o.date || E.today();
    const f = S.put("factures", { type: achat ? "A" : "V", nature: "FAC", num: P().facNumero(achat ? "A" : "V", "FAC"), date, echeance: E.addDays(date, E.num(t.delai) || 0), tiers: c.tiers, objet: (achat ? "Réception " : "Livraison ") + "· " + c.num, tvaDef: E.tvaDefaut(D), aib: 0, depot: c.depot || PRINC,
      lignes: L, statut: "Brouillon", notes: o.notes || "", ...(o.refFournisseur ? { refFournisseur: o.refFournisseur } : {}), commande: c.id });
    sauver({ ...CM.doc(cmdId) }, "Facture créée", f.num); return f; };

  // contrôle avant comptabilisation : une ligne rattachée à un bon ne peut pas dépasser ce que le bon a livré ou reçu (sinon une partie échapperait au stock)
  CM.verifierFacture = (f, D = D0()) => { if (f.type === "A" && f.attenteBL && f.attenteBL.length) throw new Error("Facture en attente de BL : " + f.attenteBL.map(l => l.des + " (" + E.fmt(l.qte, 2) + ")").join(", ") + " pas encore reçu(s). Réceptionnez le BL, ou retirez ces lignes."); for (const l of f.lignes || []) { if (!l.mvt) continue; const k = l.bl ? "bl" : "br"; const b = CM.doc(l[k], D); const bl = b && b.lignes[l[k + "l"]];
      if (!b || b.statut !== "Validée" || !bl) throw new Error("« " + l.des + " » : le bon d'origine n'existe plus ou est annulé.");
      if (bl.article !== l.article) throw new Error("« " + l.des + " » : l'article ne correspond plus à celui du bon " + b.num + ".");
      const autres = Object.values(D.factures).filter(x => x && !x._del && x.id !== f.id && x.nature === "FAC").reduce((s2, x) => s2 + x.lignes.filter(y => y[k] === b.id && y[k + "l"] === l[k + "l"]).reduce((t, y) => t + E.num(y.qte), 0), 0);
      if (E.num(l.qte) > E.num(bl.qte) - autres + 1e-9) throw new Error("« " + l.des + " » : " + E.fmt(E.num(l.qte), 2) + " facturé(s) pour " + E.fmt(E.num(bl.qte) - autres, 2) + " sur le bon " + b.num + ". Pour facturer plus, livrez ou réceptionnez d'abord le complément."); } };

  // ---------- transferts entre magasins (sortie + entrée au même coût : la valeur globale du stock ne bouge pas) ----------
  CM.transferer = (o) => { if (["Caissier", "Vendeur", "Auditeur"].includes(role())) throw new Error("Votre rôle ne permet pas de transférer du stock : demandez au magasinier ou à un responsable."); const D = S.cur, date = o.date || E.today(); if (!o.de || !o.vers || o.de === o.vers) throw new Error("Choisissez deux magasins différents."); verifDepot(o.de, D); verifDepot(o.vers, D);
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
    const L = []; for (const c of o.comptes || []) { if (c.compte === "" || c.compte == null) continue; const a = art(c.article, D); if (!stocke(a)) continue;
      // comptage d'un lot précis (lot périmé détruit, lot abîmé) : l'écart porte sur ce lot seulement
      const lot = c.lot !== undefined && c.lot !== null ? String(c.lot) : null; const theo = lot !== null ? ((CM.lots(D, a.id, depot, date).find(x => x.lot === lot) || { qte: 0 }).qte) : CM.stockDepot(D, a.id, depot, date);
      const ecart = r6(E.num(c.compte) - theo); L.push({ article: a.id, des: a.des + (lot ? " · lot " + lot : ""), theorique: theo, compte: E.num(c.compte), ecart, ...(lot !== null ? { lot } : {}) }); }
    if (!L.length) throw new Error("Aucune quantité comptée.");
    const inv = sauver({ type: "IN", num: num("IN"), date, depot, lignes: L, motif: o.motif, statut: "Validée", historique: [] }, "Inventaire validé", o.motif);
    L.forEach((l, i) => { if (Math.abs(l.ecart) < 1e-9) return; if (l.ecart < 0) controleSortie(D, l.article, depot, -l.ecart, date); const cm = E.stockEtat(D, l.article, date).cmup;
      S.put("mouvements", { date, article: l.article, type: "Ajustement", qte: l.ecart, cout: cm, ref: "Inventaire " + inv.num, origine: inv.id, depot, ligne: i, motif: o.motif, ...(l.lot ? { lot: l.lot } : {}), _t: Date.now() }); });
    return inv; };

  // ---------- campagnes d'inventaire (inventaire physique) ----------
  // AUDCIF (droit comptable OHADA) : inventaire physique au moins une fois par exercice, à reporter au livre d'inventaire ; SYSCOHADA révisé :
  // stocks évalués au coût (ici le CMUP), dépréciation (compte 39 par 659) quand la valeur actuelle est inférieure au coût (produit abîmé,
  // périmé) ; avec l'inventaire intermittent, la variation de stock (603) est passée à la clôture à partir de cet inventaire.
  // Étapes : Préparée → En comptage (stock théorique figé à la date du comptage) → Comptage terminé → Validée (ajustements et dépréciations).
  CM.NATURES_INV = { annuel: "Inventaire annuel (fin d'exercice)", tournant: "Inventaire tournant", ponctuel: "Contrôle ponctuel" };
  CM.ETATS_ART = { bon: "Bon état", abime: "Abîmé", perime: "Périmé" };
  CM.campagne = (o = {}) => { if (!CM.peutInventaire()) throw new Error("Votre rôle ne permet pas d'organiser un inventaire.");
    const depot = verifDepot(o.depot || PRINC); const date = o.date || E.today(); if (!CM.NATURES_INV[o.nature || "tournant"]) throw new Error("Nature d'inventaire inconnue.");
    if (CM.docs("CI").some(x => x.depot === depot && ["Préparée", "En comptage", "Comptage terminé"].includes(x.statut))) throw new Error("Un inventaire est déjà en cours dans « " + CM.nomDepot(depot) + " » : terminez-le d'abord.");
    return sauver({ type: "CI", num: num("CI"), date, depot, nature: o.nature || "tournant", categories: o.categories || [], articles: o.articles || [], doubleComptage: !!o.doubleComptage, aveugle: o.aveugle !== false,
      equipe: String(o.equipe || "").trim(), responsable: utilisateur(), lignes: [], statut: "Préparée", historique: [] }, "Campagne préparée", CM.NATURES_INV[o.nature || "tournant"]); };
  CM.peutInventaire = () => CM.responsable() || role() === "Magasinier";
  const ciDoc = id => { const c = CM.doc(id); if (!c || c.type !== "CI") throw new Error("Campagne d'inventaire introuvable."); return c; };
  // ouverture du comptage : liste des articles (et de leurs lots) avec le stock théorique et le coût moyen à la date, figés
  CM.ouvrirComptage = id => { const c = ciDoc(id); if (c.statut !== "Préparée") throw new Error("Le comptage est déjà ouvert."); const D = S.cur;
    const arts = Object.values(D.articles || {}).filter(a => a && !a._del && stocke(a) && (!c.articles.length || c.articles.includes(a.id)) && (!c.categories.length || c.categories.includes(a.categorie || ""))).sort((a, b) => (a.categorie || "").localeCompare(b.categorie || "") || (a.des || "").localeCompare(b.des || ""));
    const L = []; for (const a of arts) { const cm = E.round(E.stockEtat(D, a.id, c.date).cmup, 6); const lots = CM.suitLots(a, D) ? CM.lots(D, a.id, c.depot, c.date) : [];
      if (lots.length) for (const x of lots) L.push({ article: a.id, code: a.code || "", des: a.des, unite: a.unite || "", categorie: a.categorie || "", lot: x.lot, peremption: x.peremption, theo: x.qte, cmup: cm, c1: null, c2: null, c3: null, etat: x.peremption && x.peremption < c.date ? "perime" : "bon" });
      else L.push({ article: a.id, code: a.code || "", des: a.des, unite: a.unite || "", categorie: a.categorie || "", lot: null, theo: CM.stockDepot(D, a.id, c.depot, c.date), cmup: cm, c1: null, c2: null, c3: null, etat: "bon" }); }
    if (!L.length) throw new Error("Aucun article stocké dans le périmètre de l'inventaire.");
    return sauver({ ...c, lignes: L, statut: "En comptage", ouvertLe: Date.now(), valeurTheorique: E.round(L.reduce((t, l) => t + l.theo * l.cmup, 0), 2) }, "Comptage ouvert", L.length + " ligne(s) · stock théorique figé au " + c.date.split("-").reverse().join("/")); };
  CM.retenu = (l, c) => c.doubleComptage ? (l.c3 != null ? l.c3 : l.c1 != null && l.c2 != null && Math.abs(l.c1 - l.c2) < 1e-9 ? l.c1 : null) : (l.c3 != null ? l.c3 : l.c1);
  CM.aRecompter = (l, c) => c.doubleComptage && l.c1 != null && l.c2 != null && Math.abs(l.c1 - l.c2) > 1e-9 && l.c3 == null;
  CM.saisirComptage = (id, i, o = {}) => { const c = ciDoc(id); if (c.statut !== "En comptage") throw new Error("Le comptage n'est pas ouvert."); const l = c.lignes[i]; if (!l) throw new Error("Ligne introuvable.");
    const n = { ...l }; for (const k of ["c1", "c2", "c3"]) if (o[k] !== undefined) { if (o[k] === "" || o[k] === null) n[k] = null; else { const q = E.num(o[k]); if (!(q >= 0)) throw new Error("Quantité comptée invalide."); n[k] = r6(q); } }
    if (o.c2 !== undefined && !c.doubleComptage) throw new Error("Cet inventaire n'a pas de second comptage.");
    if (o.etat !== undefined) { if (!CM.ETATS_ART[o.etat]) throw new Error("État inconnu."); n.etat = o.etat; } if (o.motif !== undefined) n.motif = String(o.motif || "");
    if (o.deprec !== undefined) { const p = E.num(o.deprec); if (p < 0 || p > 100) throw new Error("Dépréciation entre 0 et 100 %."); n.deprec = p; }
    if (o.compteur !== undefined) n.compteur = o.compteur; const L = c.lignes.slice(); L[i] = n; return S.put("commerce", { ...c, lignes: L }); };
  // lecture d'un code-barres pendant le comptage : ajoute la quantité (unité du code : carton = 24) au comptage choisi
  CM.compterParCode = (id, code, qte = 1, passage = "c1") => { const c = ciDoc(id); const pc = CM.parCode(code); if (!pc) throw new Error("Code-barres inconnu : " + code + ".");
    const i = c.lignes.findIndex(l => l.article === pc.article); if (i < 0) throw new Error("Cet article n'est pas dans le périmètre de l'inventaire.");
    if (c.lignes.filter(l => l.article === pc.article).length > 1) throw new Error("Article suivi par lot : saisissez la quantité sur la ligne du lot.");
    const coef = CM.unite(art(pc.article), pc.uv).coef; const l = c.lignes[i]; return CM.saisirComptage(id, i, { [passage]: r6(E.num(l[passage]) + E.num(qte) * coef) }); };
  CM.ecartsInventaire = (c) => c.lignes.map(l => { const q = CM.retenu(l, c); const ec = q == null ? null : r6(q - l.theo); return { ...l, retenu: q, ecart: ec, valeurEcart: ec == null ? null : E.round(ec * l.cmup, 2), valeurReelle: q == null ? null : E.round(q * l.cmup, 2),
    depreciation: q == null ? 0 : E.round(q * l.cmup * (l.etat === "perime" ? (l.deprec ?? 100) : l.etat === "abime" ? (l.deprec ?? 50) : 0) / 100, 2) }; });
  CM.terminerComptage = id => { const c = ciDoc(id); if (c.statut !== "En comptage") throw new Error("Le comptage n'est pas ouvert."); const L = CM.ecartsInventaire(c);
    const non = L.filter(l => l.retenu == null && !CM.aRecompter(l, c)), rec = L.filter(l => CM.aRecompter(l, c));
    if (rec.length) throw new Error(rec.length + " ligne(s) avec deux comptages différents : faites un recomptage (" + rec.slice(0, 3).map(l => l.des).join(", ") + ").");
    if (non.length) throw new Error(non.length + " ligne(s) non comptée(s) (" + non.slice(0, 3).map(l => l.des).join(", ") + ") : saisissez 0 si l'article est absent.");
    return sauver({ ...c, statut: "Comptage terminé", termineLe: Date.now() }, "Comptage terminé", L.filter(l => Math.abs(l.ecart) > 1e-9).length + " écart(s)"); };
  CM.rouvrirComptage = id => { const c = ciDoc(id); if (c.statut !== "Comptage terminé") throw new Error("Seul un comptage terminé se rouvre."); return sauver({ ...c, statut: "En comptage" }, "Comptage rouvert"); };
  // validation (responsable) : un ajustement de stock par écart (au CMUP, daté du comptage) ; dépréciation des articles abîmés ou périmés.
  // Écarts importants : motif obligatoire. Le tout une seule fois.
  CM.validerInventaire = (id, o = {}) => { if (!CM.responsable()) throw new Error("Seul un responsable valide un inventaire."); const c = ciDoc(id); if (c.statut !== "Comptage terminé") throw new Error("Terminez d'abord le comptage."); const D = S.cur;
    const L = CM.ecartsInventaire(c); const seuil = E.num(o.seuil ?? 0); const sansMotif = L.filter(l => Math.abs(l.ecart) > 1e-9 && Math.abs(l.valeurEcart) >= seuil && !String(l.motif || o.motif || "").trim());
    if (sansMotif.length) throw new Error(sansMotif.length + " écart(s) sans explication : indiquez un motif sur chaque ligne ou un motif général.");
    if (S.vals("mouvements").some(m => m.origine === c.id)) throw new Error("Cet inventaire a déjà ses ajustements.");
    const t0 = Date.now(); let k = 0; for (const l of L) { if (Math.abs(l.ecart) < 1e-9) continue; if (l.ecart < 0) controleSortie(D, l.article, c.depot, -l.ecart, c.date);
      S.put("mouvements", { date: c.date, article: l.article, type: "Ajustement", qte: l.ecart, cout: l.cmup, ref: "Inventaire " + c.num, origine: c.id, depot: c.depot, ligne: k++, motif: l.motif || o.motif || "", ...(l.lot ? { lot: l.lot } : {}), ...(l.peremption ? { peremption: l.peremption } : {}), _t: t0 + k }); }
    const dep = E.round(L.reduce((t, l) => t + l.depreciation, 0), 2); let piece = "";
    if (dep > 0.5) { const dot = E.compte(D, "6593") || E.parentConnu(D, "6593") ? "6593" : "659", prov = E.compte(D, "391") || E.parentConnu(D, "391") ? "391" : "39"; const lib = "Dépréciation des stocks · inventaire " + c.num;
      piece = S.posterAuto({ jrn: E.jrnDefaut(D, "od"), date: c.date, lib, lignes: [{ compte: dot, d: dep, c: 0, lib }, { compte: prov, d: 0, c: dep, lib }] }, { type: "Dépréciation des stocks", id: c.id, num: c.num }).id; }
    const ecPos = L.filter(l => l.ecart > 0).reduce((t, l) => t + l.valeurEcart, 0), ecNeg = L.filter(l => l.ecart < 0).reduce((t, l) => t + l.valeurEcart, 0);
    return sauver({ ...c, lignes: L.map(({ retenu, ecart, valeurEcart, valeurReelle, depreciation, ...l }) => ({ ...l, retenu, ecart, valeurEcart, depreciation })), statut: "Validée", valideLe: Date.now(), validePar: utilisateur(), motif: o.motif || "", observations: o.observations || "",
      valeurReelle: E.round(L.reduce((t, l) => t + (l.valeurReelle || 0), 0), 2), excedents: E.round(ecPos, 2), manquants: E.round(ecNeg, 2), depreciation: dep, pieceDepreciation: piece }, "Inventaire validé", "écart net " + E.fmt(ecPos + ecNeg) + (dep ? " · dépréciation " + E.fmt(dep) : "")); };
  CM.annulerCampagne = (id, motif) => { const c = ciDoc(id); if (c.statut === "Validée") throw new Error("Un inventaire validé ne s'annule pas : faites un nouvel inventaire."); if (!String(motif || "").trim()) throw new Error("Indiquez le motif."); return sauver({ ...c, statut: "Annulée", motifAnnulation: motif }, "Annulation", motif); };

  // ---------- retours : avoir rattaché à la facture d'origine (le mécanisme existant fait l'entrée ou la sortie de stock) ----------
  CM.retour = (factureId, o = {}) => { const D = S.cur; const f = D.factures[factureId]; if (!f || f._del || f.nature !== "FAC") throw new Error("Facture d'origine introuvable.");
    if (f.statut !== "Comptabilisée") throw new Error("La facture d'origine n'est pas comptabilisée.");
    const deja = {}; Object.values(D.factures).filter(x => x && !x._del && x.nature === "AV" && x.factureOrigine === f.id).forEach(x => x.lignes.forEach(l => { if (l.ligneOrigine !== undefined) deja[l.ligneOrigine] = (deja[l.ligneOrigine] || 0) + E.num(l.qte); }));
    const L = []; f.lignes.forEach((l, i) => { const q = E.num(o.qtes ? o.qtes[i] : 0); if (!(q > 0)) return; const reste = r6(E.num(l.qte) - (deja[i] || 0)); if (q > reste + 1e-9) throw new Error("« " + l.des + " » : retour de " + E.fmt(q, 2) + " pour " + E.fmt(reste, 2) + " encore retournable.");
      const { mvt, bl, bll, br, brl, cmd, cmdl, series, ...x } = l; const ser = o.series && o.series[i] ? normSeries(o.series[i]) : [];
      L.push({ ...x, qte: q, ligneOrigine: i, ...(ser.length ? { series: ser } : {}) }); });
    if (!L.length) throw new Error("Indiquez les quantités retournées.");
    // produit rendu en mauvais état : il revient dans le magasin « Retours endommagés », hors vente (jamais revendu par erreur)
    const abime = o.etat === "endommage"; const dep = abime ? CM.depotAbime() : o.depot || f.depot || PRINC;
    return S.put("factures", { type: f.type, nature: "AV", num: P().facNumero(f.type, "AV"), date: o.date || E.today(), echeance: o.date || E.today(), tiers: f.tiers, objet: "Retour · " + f.num + (o.motif ? " · " + o.motif : "") + (abime ? " · produit endommagé" : ""), tvaDef: f.tvaDef, aib: f.aib, depot: dep, etatRetour: abime ? "endommage" : "vendable", lignes: L, statut: "Brouillon", notes: o.motif || "", origine: f.id, factureOrigine: f.id, ...(f.mecef && f.mecef.code ? { refOrigine: f.mecef.code } : {}) }); };

  // ---------- configuration commerciale du dossier (profils et fonctions activables) ----------
  // Le profil commercial ne remplace ni le secteur, ni la forme juridique, ni le référentiel : il pré-coche des fonctions.
  // Un dossier sans configuration (tous les anciens dossiers) garde toutes les fonctions, comme en 3.24.0.
  const role = () => (window.APP && APP.role ? APP.role() : "Propriétaire");
  CM.FONCTIONS = [["comptoir", "Vente au comptoir"], ["libre", "Vente en libre-service (scan rapide)"], ["facture", "Vente classique par facture"], ["gros", "Vente en gros (tarif grossiste)"],
    ["commandes", "Commandes clients"], ["reservation", "Réservation des marchandises"], ["preparation", "Préparation des commandes"], ["livraison", "Livraison"],
    ["multiCaisses", "Plusieurs caisses"], ["multiMagasins", "Plusieurs magasins"], ["tarifs", "Tarifs par catégorie de clients"], ["lots", "Gestion des lots"],
    ["peremptions", "Gestion des péremptions"], ["series", "Numéros de série et garanties"], ["unites", "Unités multiples (carton, kg, mètre…)"]];
  CM.PROFILS = {
    detail: { lib: "Commerce de détail et vente assistée", ex: "boutique, vêtements, cosmétiques, pièces détachées", f: ["comptoir", "facture"] },
    libre: { lib: "Grande distribution et libre-service", ex: "supermarché, supérette", f: ["libre", "multiCaisses", "lots", "peremptions"] },
    gros: { lib: "Commerce de gros et demi-gros", ex: "grossiste, semi-grossiste", f: ["comptoir", "facture", "gros", "commandes", "reservation", "livraison", "tarifs", "unites"] },
    distribution: { lib: "Distribution et livraison", ex: "distributeur, importateur, négoce", f: ["facture", "gros", "commandes", "reservation", "preparation", "livraison", "multiMagasins", "tarifs", "lots", "peremptions", "unites"] },
    technique: { lib: "Commerce spécialisé et vente technique", ex: "quincaillerie, matériaux, équipements", f: ["comptoir", "facture", "commandes", "livraison", "series", "unites"] } };
  CM.fonctionsDe = profils => { const s = new Set(); for (const p of profils || []) for (const f of (CM.PROFILS[p] || { f: [] }).f) s.add(f); const o = {}; CM.FONCTIONS.forEach(([k]) => o[k] = s.has(k)); return o; };
  CM.config = (D = D0()) => (D && D.commercial && Array.isArray(D.commercial.profils) && D.commercial.profils.length ? D.commercial : null);
  CM.actif = (k, D = D0()) => { const c = CM.config(D); return !c || !!(c.fonctions || {})[k]; };
  // pages masquées quand la fonction n'est pas retenue (jamais de données supprimées)
  CM.pageVisible = (page, D = D0()) => { if (!CM.config(D)) return true;
    if (page === "pos" || page === "cse" || page === "vnn") return CM.actif("comptoir", D) || CM.actif("libre", D);
    if (page === "vcc") return CM.actif("commandes", D) || CM.actif("livraison", D);
    return true; };
  // une fonction ne se désactive pas tant qu'une opération qui en dépend est en cours
  const blocage = (k, nf, D) => {
    const ouvertes = CM.docs("SC", D).filter(x => x.statut === "Ouverte");
    const cc = CM.docs("CC", D).filter(c => c.statut === "Validée" && CM.suivi(c, D).some(s => !s.service && s.reste > 0));
    const stockAvec = test => S.vals("articles").some(a => stocke(a) && test(a) && E.stockEtat(D, a.id).qte > 1e-9);
    if ((k === "comptoir" || k === "libre") && !nf.comptoir && !nf.libre && ouvertes.length) return ouvertes.length + " caisse(s) ouverte(s) : fermez-les d'abord.";
    if (k === "multiCaisses" && ouvertes.length > 1) return ouvertes.length + " caisses sont ouvertes en même temps.";
    if (["commandes", "livraison", "reservation"].includes(k) && cc.length) return cc.length + " commande(s) client encore à livrer.";
    if (k === "preparation") { const n = CM.docs("PR", D).filter(x => !["Contrôlé", "Annulée", "Livré"].includes(x.statut)).length; if (n) return n + " préparation(s) en cours."; }
    if (k === "multiMagasins") { const autres = CM.depots(D).slice(1).filter(dp => !dp.horsVente); if (autres.some(dp => S.vals("articles").some(a => stocke(a) && Math.abs(CM.stockDepot(D, a.id, dp.id)) > 1e-9))) return "du stock se trouve dans un autre magasin que « " + CM.depots(D)[0].nom + " » : transférez-le d'abord."; }
    if (k === "lots" && stockAvec(a => a.suiviLot || S.vals("mouvements").some(m => m.article === a.id && m.lot))) return "des articles suivis par lot sont encore en stock.";
    if (k === "peremptions" && stockAvec(a => S.vals("mouvements").some(m => m.article === a.id && m.peremption))) return "des articles avec une date de péremption sont encore en stock.";
    if (k === "series" && stockAvec(a => a.suiviSerie)) return "des articles suivis par numéro de série sont encore en stock.";
    return ""; };
  CM.peutConfigurer = () => ["Propriétaire", "Administrateur", "Comptable"].includes(role());
  CM.enregistrerConfig = (o = {}) => { if (!CM.peutConfigurer()) throw new Error("Seul le propriétaire, un administrateur ou le comptable règle l'activité commerciale.");
    const D = S.cur; const profils = [...new Set([o.principal, ...(o.profils || [])].filter(p => CM.PROFILS[p]))]; if (!profils.length) throw new Error("Choisissez au moins un profil commercial.");
    const nf = { ...CM.fonctionsDe(profils), ...(o.fonctions || {}) }; CM.FONCTIONS.forEach(([k]) => nf[k] = !!nf[k]);
    const af = CM.config(D) ? CM.config(D).fonctions : Object.fromEntries(CM.FONCTIONS.map(([k]) => [k, true]));
    for (const [k, lib] of CM.FONCTIONS) if (af[k] && !nf[k]) { const m = blocage(k, nf, D); if (m) throw new Error("Impossible de désactiver « " + lib + " » : " + m); }
    S.setMeta({ commercial: { ...(D.commercial || {}), principal: CM.PROFILS[o.principal] ? o.principal : profils[0], profils, fonctions: nf, le: Date.now(), par: utilisateur() } });
    S.audit("Configuration commerciale", "meta", { id: "commercial", lib: profils.map(p => CM.PROFILS[p].lib).join(", ") }); return CM.config(); };
  // préparation d'un nouveau dossier (assistant de création) : profil principal seulement, fonctions pré-cochées
  CM.configInitiale = profil => (CM.PROFILS[profil] ? { principal: profil, profils: [profil], fonctions: CM.fonctionsDe([profil]), le: Date.now() } : null);

  // ---------- rattachement des utilisateurs aux magasins et aux caisses ----------
  CM.utilisateur = utilisateur;
  CM.voitCouts = () => role() !== "Magasinier"; // le magasinier ne voit ni les coûts d'achat ni la valeur du stock
  CM.responsable = () => ["Propriétaire", "Administrateur", "Comptable", "Responsable de magasin"].includes(role());
  CM.affectation = (email = utilisateur(), D = D0()) => { const u = ((D && D.users) || {})[email] || {}; return { depots: u.depots || [], caisses: u.caisses || [] }; };
  CM.depotsVente = (D = D0()) => CM.depots(D).filter(x => !x.horsVente);
  CM.depotsAutorises = (D = D0()) => { const a = CM.affectation(undefined, D).depots; const L = CM.depotsVente(D); return a.length && !CM.peutConfigurer() ? L.filter(x => a.includes(x.id)) : L; };
  CM.peutAffecter = () => ["Propriétaire", "Administrateur"].includes(role()); // le serveur n'accepte les fiches utilisateurs que de ces deux rôles
  CM.affecter = (email, o = {}) => { if (!CM.peutAffecter()) throw new Error("Seul le propriétaire ou un administrateur affecte les utilisateurs.");
    const u = S.cur.users[email]; if (!u || u._del) throw new Error("Utilisateur inconnu.");
    const deps = (o.depots || []).filter(id => CM.depots().some(x => x.id === id)); const cs = (o.caisses || []).filter(id => CM.caisses().some(x => x.id === id));
    S.put("users", { ...u, depots: deps, caisses: cs }); S.audit("Affectation", "users", { id: email, lib: email + " : " + (deps.map(x => CM.nomDepot(x)).join(", ") || "tous les magasins") }); return S.cur.users[email]; };

  // ---------- caisse ----------
  CM.peutCredit = () => CM.responsable();
  // réglages de la caisse (Paramètres de la caisse, réservés aux responsables) : compte de trésorerie de chaque mode de paiement,
  // remise maximale accordée par un caissier, vente sous le coût de revient autorisée ou non
  CM.parametres = (D = D0()) => ({ especes: "", mobile: "", banque: "", remiseMax: 10, venteSousCout: false, ...(D.caisse || {}) });
  CM.remiseMax = (D = D0()) => { if (CM.peutCredit()) return 100; const r = CM.parametres(D).remiseMax; return r === "" || r == null ? 10 : Math.min(100, Math.max(0, E.num(r))); };
  CM.comptesTreso = (D = D0()) => Object.values(D.plan).filter(c => !c._del && c.actif !== false && /^5[1-8]/.test(c.id) && c.id.length >= 3).sort((a, b) => a.id < b.id ? -1 : 1);
  CM.enregistrerParametres = (p) => { if (!CM.peutCredit()) throw new Error("Seul un responsable (propriétaire, administrateur, comptable) règle la caisse.");
    const D = S.cur; const ok = CM.comptesTreso(D).map(c => c.id);
    for (const [k, l] of [["especes", "Espèces"], ["mobile", "Mobile Money"], ["banque", "Banque"]]) if (p[k] && !ok.includes(p[k])) throw new Error("Compte de trésorerie invalide pour « " + l + " » : " + p[k] + ".");
    const r = E.num(p.remiseMax); if (!(r >= 0 && r <= 100)) throw new Error("La remise maximale doit être comprise entre 0 et 100 %.");
    S.setMeta({ caisse: { especes: p.especes || "", mobile: p.mobile || "", banque: p.banque || "", remiseMax: r, venteSousCout: !!p.venteSousCout } }); return CM.parametres(); };
  // ---------- caisses nommées et moyens de paiement ----------
  CM.ajouterCaisse = (nom, depot, compte) => { if (!CM.peutConfigurer()) throw new Error("Seul le propriétaire, un administrateur ou le comptable déclare les caisses.");
    const D = S.cur; nom = String(nom || "").trim(); if (!nom) throw new Error("Nom de la caisse obligatoire."); verifDepot(depot || PRINC);
    const L = (D.caisses || []).slice(); if (L.some(x => !x.ferme && x.nom.toLowerCase() === nom.toLowerCase())) throw new Error("Une caisse porte déjà ce nom.");
    compte = String(compte || "").trim(); if (compte) { if (!/^57/.test(compte)) throw new Error("Le compte d'espèces d'une caisse commence par 57."); S.creerSousCompte(compte, "Caisse " + nom); if (!E.compte(D, compte)) throw new Error("Compte " + compte + " inconnu du plan comptable."); }
    let id = "C" + nom.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 7); while (L.some(x => x.id === id)) id += "1";
    L.push({ id, nom, depot: depot || PRINC, compte }); S.setMeta({ caisses: L }); S.audit("Caisse", "meta", { id, lib: nom }); return id; };
  CM.compteEspeces = (sess, D = D0()) => { const c = sess && CM.caisse(sess.caisse, D); return (c && c.compte && E.compte(D, c.compte)) ? c.compte : CM.compteMode("Espèces", D); };
  const MOYENS0 = [{ id: "ESP", lib: "Espèces", famille: "especes" }, { id: "MTN", lib: "MTN Mobile Money", famille: "mobile", compteDefaut: "5521", aConfirmer: true },
    { id: "MOOV", lib: "Moov Money", famille: "mobile", compteDefaut: "5522", aConfirmer: true }, { id: "CELTIIS", lib: "Celtiis Money", famille: "mobile", compteDefaut: "5523", aConfirmer: true },
    { id: "CARTE", lib: "Carte bancaire", famille: "carte", compteDefaut: "515" }, { id: "CHQ", lib: "Chèque", famille: "cheque", compteDefaut: "513" }, { id: "VIR", lib: "Virement", famille: "virement" }];
  CM.FAMILLES = { especes: "Espèces", mobile: "Mobile Money", carte: "Carte bancaire", cheque: "Chèque", virement: "Virement" };
  const LEGACY = { "Mobile Money": { id: "MM", lib: "Mobile Money", famille: "mobile", legacy: true }, "Banque": { id: "BQ", lib: "Banque", famille: "virement", legacy: true }, "Carte": { id: "CB", lib: "Carte", famille: "carte", legacy: true }, "Chèque": { id: "CH", lib: "Chèque", famille: "cheque", legacy: true } };
  CM.moyens = (D = D0(), tous) => { const L = ((D.caisse || {}).moyens || []).length ? D.caisse.moyens : MOYENS0; return tous ? L : L.filter(m => m.actif !== false); };
  CM.moyen = (mode, D = D0()) => CM.moyens(D, true).find(m => m.id === mode || m.lib === mode) || LEGACY[mode] || null;
  // compte d'un moyen : compte choisi pour ce moyen > réglage de sa famille (Réglages de la caisse) > sous-compte par défaut du plan > compte automatique
  CM.compteMoyen = (m, sess, D = D0()) => { const p = CM.parametres(D);
    if (m.famille === "especes") return CM.compteEspeces(sess, D);
    if (m.compte && E.compte(D, m.compte)) return m.compte;
    const fam = m.famille === "mobile" ? p.mobile : p.banque; if (!m.legacy && fam && E.compte(D, fam) && !m.compteDefaut) return fam;
    if (m.legacy) return CM.compteMode(m.famille === "mobile" ? "Mobile Money" : "Banque", D);
    if (m.famille === "mobile" && p.mobile && E.compte(D, p.mobile)) return p.mobile;
    if (m.compteDefaut && (E.compte(D, m.compteDefaut) || E.parentConnu(D, m.compteDefaut))) return m.compteDefaut;
    return CM.compteMode(m.famille === "mobile" ? "Mobile Money" : "Banque", D); };
  CM.enregistrerMoyens = (L) => { if (!CM.peutConfigurer()) throw new Error("Seul le propriétaire, un administrateur ou le comptable règle les moyens de paiement.");
    const D = S.cur; const out = []; for (const m of L || []) { const lib = String(m.lib || "").trim(); if (!lib) continue; if (!CM.FAMILLES[m.famille]) throw new Error("Famille inconnue pour « " + lib + " ».");
      const compte = String(m.compte || "").trim(); if (compte) { if (!/^5[1-8]/.test(compte)) throw new Error("« " + lib + " » : le compte " + compte + " n'est pas un compte de trésorerie (classe 5)."); S.creerSousCompte(compte, lib); if (!E.compte(D, compte)) throw new Error("« " + lib + " » : compte " + compte + " inconnu du plan."); }
      let id = m.id || lib.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8) || "MOY"; while (out.some(x => x.id === id)) id += "1";
      out.push({ id, lib, famille: m.famille, compte, ...(m.compteDefaut ? { compteDefaut: m.compteDefaut } : {}), aConfirmer: !!m.aConfirmer && m.famille !== "especes", actif: m.actif !== false }); }
    if (!out.some(m => m.famille === "especes" && m.actif)) throw new Error("Gardez au moins un moyen « Espèces » actif.");
    S.setMeta({ caisse: { ...CM.parametres(D), moyens: out } }); S.audit("Moyens de paiement", "meta", { id: "moyens", lib: out.filter(m => m.actif).map(m => m.lib).join(", ") }); return out; };
  const PAIE_FAM = { especes: "ESPECES", mobile: "MOBILEMONEY", carte: "CARTEBANCAIRE", cheque: "CHEQUES", virement: "VIREMENT" };
  const refPrise = (m, ref, sauf) => ref && Object.values(S.cur.reglements || {}).some(r => r && !r._del && r.id !== sauf && r.moyen === m.id && String(r.refTransaction || "").trim().toLowerCase() === String(ref).trim().toLowerCase());

  // ---------- mouvements de caisse : entrées, sorties, dépenses, versements en banque ----------
  CM.NATURES_MC = { entree: "Entrée de fonds", sortie: "Sortie de fonds", depense: "Dépense payée en espèces", versement: "Versement en banque" };
  const posterMC = (mc) => { const D = S.cur; if (mc.piece || S.vals("pieces").some(p => p.origine && p.origine.id === mc.id)) throw new Error("Ce mouvement de caisse est déjà comptabilisé.");
    const sess = CM.doc(mc.session); const caisse = CM.compteEspeces(sess, D); const lib = CM.NATURES_MC[mc.nature] + " · " + mc.motif + " · " + mc.num; const m = E.num(mc.montant);
    const tva = mc.nature === "depense" ? E.num(mc.tva) : 0;
    const L = mc.nature === "entree" ? [{ compte: caisse, d: m, c: 0, lib }, { compte: mc.compte, d: 0, c: m, lib }]
      : tva > 0 ? [{ compte: mc.compte, d: E.round(m - tva, E.dec(D)), c: 0, lib }, { compte: CM.compteTVADeductible(D, mc.compte), d: tva, c: 0, lib: "TVA déductible · facture normalisée " + mc.refNormalisee }, { compte: caisse, d: 0, c: m, lib }]
      : [{ compte: mc.compte, d: m, c: 0, lib }, { compte: caisse, d: 0, c: m, lib }];
    const pc = S.posterAuto({ jrn: E.journalTreso(D, caisse), date: mc.date, lib, lignes: L }, { type: "Mouvement de caisse", id: mc.id, num: mc.num });
    return sauver({ ...CM.doc(mc.id), statut: "Autorisé", piece: pc.id, autorisePar: utilisateur(), autoriseLe: Date.now() }, "Autorisation et comptabilisation", pc.num); };
  // SYSCOHADA : 4452 TVA récupérable sur achats (comptes 60), 4454 sur services extérieurs (61 à 63)
  CM.compteTVADeductible = (D = D0(), charge = "") => { const pref = /^6[1-3]/.test(String(charge)) ? ["4454", "4452", "445"] : ["4452", "445"]; for (const c of pref) if (E.compte(D, c)) return c; return pref[0]; };
  CM.mouvementCaisse = (o = {}) => { const D = S.cur; const sess = CM.doc(o.session); if (!sess || sess.type !== "SC" || sess.statut !== "Ouverte") throw new Error("Aucune session de comptoir ouverte.");
    if (!CM.NATURES_MC[o.nature]) throw new Error("Nature du mouvement inconnue."); const m = E.round(E.num(o.montant), E.dec(D)); if (!(m > 0)) throw new Error("Montant invalide.");
    if (!String(o.motif || "").trim()) throw new Error("Indiquez le motif du mouvement de caisse.");
    const virement = E.compte(D, "585") || E.parentConnu(D, "585") ? "585" : E.compte(D, "58") ? "58" : "585";
    let compte = String(o.compte || "").trim() || (o.nature === "depense" ? "" : virement);
    if (o.nature === "depense" && !/^6/.test(compte)) throw new Error("Une dépense se passe dans un compte de charge (classe 6).");
    if (compte !== virement && !E.compte(D, compte) && !E.parentConnu(D, compte)) throw new Error("Compte " + compte + " inconnu du plan.");
    if (o.nature !== "entree") { const dispo = CM.etatCaisse(sess.id, D).theorique["Espèces"] || 0; if (m > dispo + 0.005) throw new Error("Espèces insuffisantes dans la caisse (" + E.fmt(dispo) + ")."); }
    // CGI : la TVA d'une dépense n'est déductible que sur facture normalisée (code MECeF) au nom de l'entreprise ; sinon elle reste en charge
    let tva = 0; if (o.nature === "depense" && E.num(o.tva) > 0) { if (!String(o.refNormalisee || "").trim()) throw new Error("TVA déductible : indiquez le code MECeF de la facture normalisée du fournisseur. Sans facture normalisée, la TVA reste dans la charge.");
      if ((D.fiscal || {}).assujettiTVA === false) throw new Error("Le dossier n'est pas assujetti à la TVA : la TVA reste dans la charge.");
      tva = E.round(E.num(o.tva), E.dec(D)); if (tva >= m) throw new Error("La TVA doit être inférieure au montant payé."); }
    const mc = sauver({ type: "MC", num: num("MC"), ...(tva ? { tva, refNormalisee: String(o.refNormalisee).trim() } : {}), date: o.date || E.today(), session: sess.id, depot: sess.depot, caisse: sess.caisse || "", nature: o.nature, montant: m, compte, motif: String(o.motif).trim(), justificatif: o.justificatif || "", par: utilisateur(), statut: "En attente", historique: [] }, "Demande : " + CM.NATURES_MC[o.nature], E.fmt(m));
    return CM.responsable() ? posterMC(mc) : mc; };
  CM.autoriserMouvement = id => { if (!CM.responsable()) throw new Error("Seul un responsable autorise un mouvement de caisse."); const mc = CM.doc(id); if (!mc || mc.type !== "MC") throw new Error("Mouvement introuvable."); if (mc.statut !== "En attente") throw new Error("Ce mouvement n'est plus en attente.");
    const sess = CM.doc(mc.session); if (mc.nature !== "entree" && sess.statut === "Ouverte") { const dispo = CM.etatCaisse(sess.id).theorique["Espèces"] || 0; if (E.num(mc.montant) > dispo + 0.005) throw new Error("Espèces insuffisantes dans la caisse (" + E.fmt(dispo) + ")."); }
    return posterMC(mc); };
  CM.refuserMouvement = (id, motif) => { if (!CM.responsable()) throw new Error("Seul un responsable refuse un mouvement de caisse."); const mc = CM.doc(id); if (!mc || mc.statut !== "En attente") throw new Error("Ce mouvement n'est plus en attente."); if (!String(motif || "").trim()) throw new Error("Indiquez le motif du refus.");
    return sauver({ ...mc, statut: "Refusé", motifRefus: motif }, "Refus", motif); };

  // ---------- rapprochement des paiements électroniques ----------
  CM.aConfirmer = (D = D0()) => Object.values(D.reglements || {}).filter(r => r && !r._del && r.aConfirmer);
  CM.confirmerPaiement = (regId, ref) => { if (!CM.responsable()) throw new Error("Seul un responsable confirme un paiement."); const r = S.cur.reglements[regId]; if (!r || r._del || !r.aConfirmer) throw new Error("Paiement introuvable ou déjà confirmé.");
    const m = CM.moyen(r.moyen) || { id: r.moyen }; const ref2 = String(ref || r.refTransaction || "").trim(); if (!ref2) throw new Error("Indiquez la référence de la transaction reçue."); if (refPrise(m, ref2, r.id)) throw new Error("La référence " + ref2 + " est déjà rapprochée d'un autre paiement.");
    return S.put("reglements", { ...r, aConfirmer: false, refTransaction: ref2, confirmePar: utilisateur(), confirmeLe: Date.now() }); };
  CM.rejeterPaiement = (regId, motif) => { if (!CM.responsable()) throw new Error("Seul un responsable rejette un paiement."); const D = S.cur; const r = D.reglements[regId]; if (!r || r._del || !r.aConfirmer) throw new Error("Paiement introuvable ou déjà confirmé.");
    if (!String(motif || "").trim()) throw new Error("Indiquez le motif du rejet."); const pc = r.piece && D.pieces[r.piece]; if (pc && E.verrou(D) && pc.date <= E.verrou(D)) throw new Error("Période clôturée.");
    if (pc && !pc._del) S.del("pieces", pc.id); S.del("reglements", r.id); const f = D.factures[r.facture];
    if (r.session && CM.doc(r.session)) sauver({ ...CM.doc(r.session) }, "Paiement rejeté", (r.mode || "") + " " + E.fmt(r.montant) + (f ? " · " + f.num : "") + " · " + motif);
    return f ? { facture: f.id, reste: E.facReste(D, f) } : {}; };

  CM.compteMode = (mode, D = D0()) => { const p = CM.parametres(D); const T = CM.comptesTreso(D).map(c => c.id);
    const pick = (cfg, re) => (cfg && D.plan[cfg] ? cfg : T.find(c => re.test(c))) || T[0];
    return mode === "Espèces" ? pick(p.especes, /^57/) : mode === "Mobile Money" ? pick(p.mobile, /^55|^585|^58/) || pick(p.banque, /^52/) : pick(p.banque, /^52/); };
  CM.clientPassage = () => window.METIER.tiers("COMPTOIR", "Client de passage", { parent: E.compte(S.cur, "41111") ? "41111" : undefined });
  CM.sessionOuverte = (D = D0()) => CM.docs("SC", D).find(x => x.statut === "Ouverte" && x.caissier === utilisateur()) || null;
  CM.ouvrirCaisse = (o = {}) => { if (CM.sessionOuverte()) throw new Error("Vous avez déjà une session de comptoir ouverte : fermez-la d'abord.");
    const dep = o.depot || (CM.depotsAutorises()[0] || {}).id || CM.depotDefaut(); verifDepot(dep);
    if (!CM.depotsAutorises().some(x => x.id === dep)) throw new Error("Vous n'êtes pas affecté au magasin « " + CM.nomDepot(dep) + " ».");
    let caisse = "";
    if (o.caisse || CM.caisses().some(c => c.depot === dep)) { const c = CM.caisse(o.caisse); if (!c) throw new Error("Choisissez la caisse."); if (c.depot !== dep) throw new Error("La caisse « " + c.nom + " » appartient à un autre magasin.");
      const occ = CM.docs("SC").find(x => x.statut === "Ouverte" && x.caisse === c.id); if (occ) throw new Error("La caisse « " + c.nom + " » est déjà ouverte par " + occ.caissier + ".");
      const aff = CM.affectation().caisses; if (aff.length && !CM.peutConfigurer() && !aff.includes(c.id)) throw new Error("Vous n'êtes pas affecté à la caisse « " + c.nom + " ».");
      if (!CM.actif("multiCaisses") && CM.docs("SC").some(x => x.statut === "Ouverte" && x.depot === dep)) throw new Error("La fonction « Plusieurs caisses » n'est pas activée : une seule caisse ouverte par magasin.");
      caisse = c.id; }
    return sauver({ type: "SC", num: num("SC"), date: o.date || E.today(), depot: dep, caisse, caissier: utilisateur(), fonds: E.num(o.fonds), statut: "Ouverte", ouverture: Date.now(), historique: [] }, "Ouverture de caisse", "fonds " + E.fmt(E.num(o.fonds))); };
  CM.mettreEnAttente = (sessionId, panier) => { if (!(panier.lignes || []).length) throw new Error("Panier vide.");
    return sauver({ type: "PA", num: num("PA"), date: E.today(), session: sessionId, depot: (CM.doc(sessionId) || {}).depot, tiers: panier.client || "", lignes: panier.lignes, note: panier.note || "", statut: "En attente", historique: [] }, "Panier mis en attente"); };
  // le vendeur constitue le panier sans encaisser : il l'envoie à la caisse de son magasin, où un caissier le reprend
  CM.peutEncaisser = () => !["Vendeur", "Magasinier", "Auditeur"].includes(role());
  CM.envoyerCaisse = (panier, depot) => { if (!(panier.lignes || []).length) throw new Error("Panier vide.");
    const dep = depot || (CM.depotsAutorises()[0] || {}).id || CM.depotDefaut(); verifDepot(dep);
    return sauver({ type: "PA", num: num("PA"), date: E.today(), session: "", depot: dep, vendeur: utilisateur(), tiers: panier.client || "", lignes: panier.lignes, note: panier.note || "", statut: "En attente", historique: [] }, "Panier envoyé à la caisse", CM.nomDepot(dep)); };
  CM.paniersAttente = (sess, D = D0()) => CM.docs("PA", D).filter(x => x.statut === "En attente" && (x.session === sess.id || (!x.session && (x.depot || PRINC) === sess.depot)));
  CM.reprendre = id => { const p = CM.doc(id); if (!p || p.statut !== "En attente") throw new Error("Panier introuvable ou déjà repris."); sauver({ ...p, statut: "Repris" }, "Panier repris"); return { client: p.tiers, lignes: p.lignes, vendeur: p.vendeur || "" }; };
  CM.totauxPanier = (lignes, D = D0(), aib = 0) => E.facTotaux(D, { tvaDef: E.tvaDefaut(D), aib: E.num(aib), lignes: lignes.map(l => ({ ...l })) });
  const PAIE_MECEF = { "Espèces": "ESPECES", "Mobile Money": "MOBILEMONEY", "Banque": "VIREMENT", "Carte": "CARTEBANCAIRE", "Chèque": "CHEQUES" };
  // vente au comptoir : une seule facture, normalisée (si demandé) puis comptabilisée, puis encaissée ; jamais deux fois
  CM.vendre = async (o) => {
    if (!CM.peutEncaisser()) throw new Error("Votre rôle (" + role() + ") ne permet pas d'encaisser : envoyez le panier à la caisse.");
    const D = S.cur; const sess = CM.doc(o.session); if (!sess || sess.type !== "SC" || sess.statut !== "Ouverte") throw new Error("Ouvrez une session de comptoir avant de vendre.");
    if (o.posId) { const ex = Object.values(D.factures).find(f => f && !f._del && f.pos === o.posId); if (ex) return { facture: ex, deja: true }; }
    // lignes complétées depuis l'article (prix, TVA) avant tout calcul : le total contrôlé est celui de la facture
    // coefficient de l'unité toujours relu sur la fiche article (jamais celui envoyé par l'écran) ; prix du tarif du client si non saisi
    const lignes = (o.lignes || []).filter(l => E.num(l.qte) > 0).map(l => { const a = art(l.article, D); if (!a) throw new Error("Article introuvable."); const un = CM.unite(a, l.uv); const pr = CM.prix(a.id, { uv: un.u, client: o.client, qte: l.qte, date: o.date }, D);
      return { article: a.id, des: a.des, qte: E.num(l.qte), pu: E.round(E.num(l.pu !== undefined && l.pu !== "" ? l.pu : pr.pu), 6), remise: l.remise !== undefined && l.remise !== "" ? E.num(l.remise) : pr.remise, tva: a.tva === "" || a.tva == null ? "" : String(a.tva), ...(un.base ? {} : { uv: un.u, unite: un.u, coef: un.coef }), ...(l.series ? { series: l.series } : {}) }; });
    if (!lignes.length) throw new Error("Panier vide.");
    const rmax = CM.remiseMax(D); const par = CM.parametres(D);
    for (const l of lignes) { const a = art(l.article, D); if (!a) throw new Error("Article introuvable.");
      if (E.num(l.remise) < 0 || E.num(l.remise) > rmax) throw new Error("Remise de " + E.num(l.remise) + " % sur « " + a.des + " » : maximum autorisé " + rmax + " %.");
      if (stocke(a) && !par.venteSousCout && E.num(a.cout || 0) > 0 && E.num(l.pu) * (1 - E.num(l.remise) / 100) / (E.num(l.coef) || 1) < E.stockEtat(D, a.id, o.date || E.today()).cmup - 1e-6 && !CM.peutCredit()) throw new Error("Prix de « " + a.des + " » sous le coût de revient : validation d'un responsable nécessaire."); }
    // 3.35 : frais facturés au client (livraison, emballage…) : relus et recalculés ici, compte 7071, sans mouvement de stock
    for (const x of (o.frais || [])) if (E.num(x.pu ?? x.montant) > 0) lignes.push(E.ligneFrais(D, "V", { type: x.frais || x.type, montant: x.pu ?? x.montant, tva: x.tva === "" ? undefined : x.tva, des: x.des }));
    const date = o.date || E.today(), depot = sess.depot; const need = {}; lignes.forEach(l => { if (stocke(art(l.article, D))) need[l.article] = (need[l.article] || 0) + CM.qteStock(l); });
    for (const a in need) { controleSortie(D, a, depot, need[a], date); const dispo = CM.disponible(D, a, depot); if (dispo + 1e-9 < need[a]) throw new Error("« " + art(a, D).des + " » : " + E.fmt(dispo, 2) + " disponible(s) hors quantités réservées pour des commandes."); }
    const passage = !o.client; const tiers = passage ? CM.clientPassage().id : o.client;
    // AIB à la vente au comptoir (CGI) : 1 % client avec IFU, 5 % client sans IFU ; seulement pour un client identifié
    const aib = E.num(o.aib || 0); if (aib) { if (passage) throw new Error("L'AIB se retient sur un client identifié : choisissez le client (ou « + Nouveau client ») avant d'appliquer l'AIB."); if (!(aib > 0) || !E.tauxAIB(D).includes(aib)) throw new Error("Taux d'AIB non prévu par le paramétrage fiscal : " + aib + " %."); }
    const tot = CM.totauxPanier(lignes, D, aib); const pay = (o.paiements || []).filter(p => E.num(p.montant) > 0).map(p => { const m = CM.moyen(p.mode, D); if (!m) throw new Error("Moyen de paiement inconnu : " + p.mode + "."); return { ...p, m }; });
    for (const p of pay) { if (p.ref && refPrise(p.m, p.ref)) throw new Error("La référence " + p.ref + " (" + p.m.lib + ") est déjà utilisée par un autre paiement."); }
    { const refs = pay.filter(p => p.ref).map(p => p.m.id + "|" + String(p.ref).trim().toLowerCase()); if (new Set(refs).size !== refs.length) throw new Error("La même référence de transaction est saisie deux fois."); }
    const recu = pay.reduce((s, p) => s + E.num(p.montant), 0); const especes = pay.filter(p => p.m.famille === "especes").reduce((s, p) => s + E.num(p.montant), 0);
    let rendu = E.round(Math.max(0, recu - tot.net), E.dec(D)); if (rendu > especes + 0.005) throw new Error("Le trop-perçu ne peut être rendu qu'en espèces.");
    const du = E.round(Math.min(recu, tot.net), E.dec(D)); const credit = E.round(tot.net - du, E.dec(D));
    if (credit > 0.005) { if (!o.credit) throw new Error("Paiement incomplet : il manque " + E.fmt(credit) + ". Cochez « vente à crédit » si c'est voulu."); if (passage) throw new Error("Une vente à crédit exige un client identifié."); if (!CM.peutCredit()) throw new Error("Votre rôle ne permet pas la vente à crédit."); }
    // CGI : un assujetti équipé de l'e-MECeF émet toujours une facture normalisée ; sans e-MECeF, la facture ordinaire est la seule possible
    const mecefActif = !!(window.EMECEF && EMECEF.actif(D)); const normalisee = mecefActif;
    if (o.document === "normalisee" && !mecefActif) throw new Error("La facture normalisée n'est pas activée pour ce dossier (page Facture normalisée).");
    const t = D.tiers[tiers] || {};
    let f = S.put("factures", { type: "V", nature: "FAC", num: P().facNumero("V", "FAC"), date, echeance: E.addDays(date, credit > 0 ? E.num(t.delai) || 30 : 0), tiers, objet: "Vente au comptoir", tvaDef: E.tvaDefaut(D), aib, depot, canal: "comptoir", session: sess.id, vendeur: o.vendeur || sess.caissier, pos: o.posId || E.uid(), documentFiscal: normalisee ? "normalisee" : "simple",
      lignes: lignes.map(l => ({ ...l, compte: l.frais ? l.compte : "" })),
      statut: "Brouillon", notes: "" });
    if (window.REGLES) { const R = REGLES.controler({ D, lignes: E.facEcriture(D, f).lignes, date, lib: "Vente au comptoir", source: "caisse" }); const ko = R.find(m => m.niveau === "ko"); if (ko) { S.del("factures", f.id); throw new Error(ko.message); } }
    // stock, kits, lots et séries contrôlés avant la normalisation : jamais de facture normalisée qui ne pourrait pas sortir du stock
    try { CM.mouvementsVente(D.factures[f.id], D); } catch (e) { S.del("factures", f.id); throw e; }
    // montant réellement imputé à chaque moyen (le rendu de monnaie est retiré des espèces) : il sert aux règlements et à la DGI
    const imputes = []; { let reste = du; for (const p of pay) { const m = E.round(Math.min(E.num(p.montant) - (p.m.famille === "especes" ? Math.min(rendu, E.num(p.montant)) : 0), reste), E.dec(D)); if (m <= 0) continue; reste = E.round(reste - m, E.dec(D)); imputes.push({ ...p, applique: m }); if (p.m.famille === "especes") rendu = E.round(rendu - Math.min(rendu, E.num(p.montant)), E.dec(D)); } }
    rendu = E.round(Math.max(0, recu - tot.net), E.dec(D));
    // vente validée : avec l'e-MECeF, la marchandise sort du stock tout de suite (le client l'emporte) ; ni normalisation ni écriture à ce stade.
    // La normalisation (bouton « Normaliser ») passe ensuite l'écriture seulement (CM.apresNormalisation) ; les modes de paiement sont gardés pour la DGI.
    if (normalisee) { const par = {}; for (const p of imputes) { const k = PAIE_FAM[p.m.famille] || "AUTRE"; par[k] = E.round((par[k] || 0) + p.applique, E.dec(D)); } if (credit > 0.005) par.CREDIT = E.round((par.CREDIT || 0) + credit, E.dec(D));
      const m = Object.entries(par).map(([name, amount]) => ({ name, amount })); const m1 = m.length === 1 ? m[0].name : m.length ? m : "ESPECES";
      f = S.put("factures", { ...D.factures[f.id], valideCaisse: true, valideLe: Date.now(), validePar: utilisateur(), mecefPaiement: m1 });
      CM.sortieCaisse(D.factures[f.id], D); f = D.factures[f.id]; }
    else P().facPoster(D.factures[f.id]);
    for (const p of imputes) { const r = window.METIER.encaisser({ facture: f.id, date, montant: p.applique, mode: p.m.lib, compteTreso: p.compte || CM.compteMoyen(p.m, sess, D), ref: p.ref || "" });
      S.put("reglements", { ...D.reglements[r.id], session: sess.id, moyen: p.m.id, famille: p.m.famille, ...(p.ref ? { refTransaction: String(p.ref).trim() } : {}), ...(p.m.aConfirmer ? { aConfirmer: true } : {}) }, { silent: true }); }
    sauver({ ...CM.doc(sess.id) }, "Ticket " + f.num + (normalisee ? " validé, à normaliser" : ""), E.fmt(tot.net) + (credit > 0 ? " dont crédit " + E.fmt(credit) : ""));
    return { facture: D.factures[f.id], rendu, credit, aNormaliser: normalisee };
  };
  // sortie de stock d'une vente validée (unités, kits, lots FEFO, séries), au coût moyen, une seule fois
  CM.sortieCaisse = (f, D = D0()) => { if (f.stockSorti || S.vals("mouvements").some(m => m.origine === f.id)) return; const L = CM.mouvementsVente(f, D); let t = Date.now();
    for (const sp of L) S.put("mouvements", { date: f.date, ...sp, cout: E.stockEtat(D, sp.article, f.date).cmup, ref: f.num + " (vente validée)", origine: f.id, sortieCaisse: true, depot: f.depot || PRINC, _t: t++ });
    S.put("factures", { ...D.factures[f.id], stockSorti: true }); };
  // ---------- ventes validées non normalisées : stock sorti sans pièce fiscale ; règles de fin d'exercice ----------
  // CGI art. 224-2 et 235-1-d : la livraison transfère la propriété et rend la TVA exigible ; art. 481-482 : toute vente donne lieu à une facture normalisée (amende art. 502).
  // SYSCOHADA révisé, chap. 6 § 6.3 et 6.5 : marchandise livrée non facturée à la clôture = produit à recevoir (4181 / 70x / 4435), contrepassé au premier jour de l'exercice suivant.
  // Conséquence pour le stock : une marchandise livrée n'est plus dans le stock de l'entreprise (elle n'y rentre pas à l'inventaire) ; elle n'y revient que si la vente n'a pas eu lieu (annulation).
  CM.estNormalisee = f => !!(f && ((f.mecef && f.mecef.code) || (f.statut === "Comptabilisée" && !f.valideCaisse) || (f.statut === "Comptabilisée" && window.EMECEF && EMECEF.normalisee(f))));
  CM.etatFiscalSortie = (m, D = D0()) => { const f = (D.factures || {})[m.origine]; if (!f || f.type !== "V") return ""; if (m.sortieCaisse && !CM.estNormalisee(f) && !f._del) return f.regulCloture ? "non normalisée · facture à établir" : "non normalisée"; return f.mecef && f.mecef.code ? "normalisée" : f.statut === "Comptabilisée" ? "facture" : ""; };
  const sortiesDe = (f, D) => S.vals("mouvements").filter(m => m.origine === f.id && m.sortieCaisse);
  CM.ventesNonNormalisees = (D = D0(), o = {}) => CM.ticketsANormaliser(D).filter(f => f.stockSorti && (!o.jusqu || f.date <= o.jusqu) && (!o.depuis || f.date >= o.depuis)).map(f => { const t = E.facTotaux(D, f); const M = sortiesDe(f, D);
    return { id: f.id, num: f.num, date: f.date, tiers: f.tiers, client: ((D.tiers || {})[f.tiers] || {}).nom || "", depot: f.depot || PRINC, ht: t.ht, tva: E.round(t.ttc - t.ht, E.dec(D)), ttc: t.ttc, net: t.net, aib: t.aib,
      encaisse: Object.values(D.reglements || {}).filter(r => r && !r._del && r.facture === f.id).reduce((x, r) => x + E.num(r.montant), 0), qte: M.reduce((x, m) => x + E.num(m.qte), 0), cout: E.round(M.reduce((x, m) => x + E.num(m.qte) * E.num(m.cout), 0), E.dec(D)),
      age: Math.round((Date.parse(E.today()) - Date.parse(f.date)) / 864e5), etat: f.mecef && f.mecef.code ? "normalisée, comptabilisée à l'ouverture du nouvel exercice" : f.mecefEtat === "erreur" ? "refusée par la DGI" : f.mecefEtat === "en_attente" ? "en attente du réseau" : "à normaliser", regul: f.regulCloture || null }; });
  // valorisation à une date : stock en magasin (au CMUP) et, à part, marchandises sorties par des ventes non normalisées
  CM.valorisationStock = (D = D0(), date = E.today()) => S.vals("articles").filter(a => !a._del && stocke(a)).map(a => { const st = E.stockEtat(D, a.id, date);
    const M = S.vals("mouvements").filter(m => m.article === a.id && m.sortieCaisse && m.date <= date && CM.ticketsANormaliser(D).some(f => f.id === m.origine && f.stockSorti));
    return { article: a.id, code: a.code || "", des: a.des, qte: st.qte, cmup: st.cmup, valeur: E.round(st.qte * st.cmup, E.dec(D)), qteNN: M.reduce((x, m) => x + E.num(m.qte), 0), valeurNN: E.round(M.reduce((x, m) => x + E.num(m.qte) * E.num(m.cout), 0), E.dec(D)) }; });
  // fin d'exercice : une vente livrée qui ne peut pas être normalisée avant l'arrêté des comptes est constatée en facture à établir, contrepassée à l'ouverture
  CM.regulariserCloture = (ids, o = {}) => { const D = S.cur; if (!CM.peutConfigurer()) throw new Error("Seul le propriétaire, un administrateur ou le comptable passe les écritures de clôture.");
    const fin = o.date || D.exoFin; if (!fin) throw new Error("Exercice inconnu."); if (E.verrou(D) && fin <= E.verrou(D)) throw new Error("L'exercice est déjà clôturé au " + E.fdate(E.verrou(D)) + ".");
    const L = CM.ventesNonNormalisees(D, { jusqu: fin }).filter(x => !x.regul && (!ids || ids.includes(x.id))); if (!L.length) throw new Error("Aucune vente non normalisée à régulariser au " + E.fdate(fin) + ".");
    const cf = E.compte(D, "4181") || E.parentConnu(D, "4181") ? "4181" : "418", ctva = E.compte(D, "4435") || E.parentConnu(D, "4435") ? "4435" : "443"; const ouv = E.addDays(fin, 1); const out = [];
    for (const x of L) { const f = D.factures[x.id]; const ecr = E.facEcriture(D, f); const cli = E.tiersCompte(D, f.tiers, E.liaison(D, 1)); const tvaC = new Set(E.facTotaux(D, f).vent.map(v => E.compteTVA(D, "V", v.taux)));
      const lib = "Facture à établir · vente " + f.num + " livrée le " + E.fdate(f.date) + ", non normalisée";
      // la TVA sur facture à établir va en 4435 ; l'AIB n'est pas constaté (il naît avec la facture normalisée)
      let lignes = ecr.lignes.filter(l => !/^447/.test(l.compte)).map(l => ({ ...l, lib, compte: l.compte === cli ? cf : tvaC.has(l.compte) ? ctva : l.compte }));
      const aib = E.num(x.aib); if (aib) lignes = lignes.map(l => l.compte === cf ? { ...l, d: E.round(l.d - Math.max(aib, 0), 6), c: E.round(l.c + Math.max(-aib, 0), 6) } : l);
      const pc = S.posterAuto({ jrn: E.jrnDefaut(D, "od"), date: fin, lib, lignes }, { type: "Facture à établir", id: f.id + "-fae", num: f.num });
      const inv = S.posterAuto({ jrn: E.jrnDefaut(D, "od"), date: ouv, lib: "Contrepassation · " + lib, lignes: lignes.map(l => ({ ...l, d: l.c, c: l.d, lib: "Contrepassation · " + lib })) }, { type: "Contrepassation facture à établir", id: f.id + "-faec", num: f.num });
      S.put("factures", { ...D.factures[f.id], regulCloture: { date: fin, piece: pc.id, contrepassation: inv.id, le: Date.now(), par: utilisateur() } }); out.push(f.num); }
    S.audit("Ventes non normalisées constatées en factures à établir", "factures", { id: "fae-" + fin, lib: out.join(", ") }); return out; };
  // normalisation d'un ticket validé : la DGI attribue le code MECeF, puis l'écriture est passée (une seule fois) ; le stock est déjà sorti
  CM.normaliserTicket = async (factureId) => { const D = S.cur; const f = D.factures[factureId]; if (!f || f._del || !f.valideCaisse) throw new Error("Ticket introuvable.");
    if (f.statut === "Comptabilisée") return { ok: true, facture: f, deja: true };
    if (window.EMECEF && EMECEF.normalisee(f)) { CM.apresNormalisation(f, D); return { ok: true, facture: D.factures[f.id] }; }
    if (!f.stockSorti) CM.mouvementsVente(f, D); // ancien ticket sans sortie : stock, lots et séries contrôlés avant d'envoyer à la DGI
    const r = await EMECEF.normaliserOuAttendre(f, f.mecefPaiement || "ESPECES", D); return { ...r, facture: D.factures[f.id] }; };
  CM.normaliserTout = async (sessionId) => { const L = CM.ticketsANormaliser().filter(f => !sessionId || f.session === sessionId); let ok = 0, attente = 0; const err = [];
    for (const f of L) { try { const r = await CM.normaliserTicket(f.id); if (r.ok) ok++; else if (r.attente) attente++; } catch (e) { err.push(f.num + " : " + e.message); } } return { ok, attente, erreurs: err }; };
  // ventes constatées en factures à établir puis normalisées avant l'ouverture du nouvel exercice : comptabilisées dès qu'il est ouvert
  CM.comptabiliserEnAttente = (D = D0()) => { let n = 0; for (const f of Object.values(D.factures || {})) { if (!f || f._del || !f.valideCaisse || f.statut === "Comptabilisée" || !f.regulCloture || !(f.mecef && f.mecef.code)) continue;
      if (!E.dansExo(D, E.addDays(f.regulCloture.date, 1))) continue; try { CM.apresNormalisation(f, D); n++; } catch (e) { S.put("factures", { ...D.factures[f.id], erreurComptabilisation: e.message }); } } return n; };
  CM.apresNormalisation = (f, D = D0()) => { if (!f || !f.valideCaisse || f.statut === "Comptabilisée" || !(window.EMECEF && EMECEF.normalisee(f))) return null; const g = D.factures[f.id];
    // constatée en facture à établir à la clôture : la vente est comptabilisée dans l'exercice suivant, après la contrepassation
    P().facPoster(g.regulCloture ? { ...g, date: g.date > g.regulCloture.date ? g.date : E.addDays(g.regulCloture.date, 1) } : g); S.put("factures", { ...D.factures[f.id], erreurComptabilisation: "" }); return D.factures[f.id]; };
  // ticket validé mais pas encore normalisé : il n'a rien de fiscal ni de comptable ; un responsable peut l'annuler, les paiements sont rendus
  CM.annulerTicket = (factureId, motif) => { if (!CM.responsable()) throw new Error("Seul un responsable annule un ticket."); const D = S.cur; const f = D.factures[factureId];
    if (!f || f._del || !f.valideCaisse) throw new Error("Ticket introuvable."); if (f.statut === "Comptabilisée" || (window.EMECEF && EMECEF.normalisee(f))) throw new Error("Ce ticket est normalisé : annulez la vente par un avoir.");
    if (!String(motif || "").trim()) throw new Error("Indiquez le motif."); const R = Object.values(D.reglements || {}).filter(r => r && !r._del && r.facture === f.id);
    for (const r of R) { const pc = r.piece && D.pieces[r.piece]; if (pc && E.verrou(D) && pc.date <= E.verrou(D)) throw new Error("Période clôturée."); }
    for (const r of R) { if (r.piece && D.pieces[r.piece] && !D.pieces[r.piece]._del) S.del("pieces", r.piece); S.del("reglements", r.id); }
    // la marchandise revient en stock par des mouvements inverses (les sorties restent visibles dans l'historique)
    { let t = Date.now(); S.vals("mouvements").filter(m => m.origine === f.id && m.sortieCaisse && !S.vals("mouvements").some(x => x.annulationDe === m.id)).forEach(m => { const { id, _u, _c, ...x } = m;
      S.put("mouvements", { ...x, type: "Entrée", ref: f.num + " annulé · " + motif, origine: "annul-" + f.id, annulationDe: m.id, sortieCaisse: false, date: E.today() < m.date ? m.date : E.today(), _t: t++ }); }); }
    S.put("factures", { ...f, annule: true, motifAnnulation: motif, annulePar: utilisateur() }); S.del("factures", f.id);
    if (f.session && CM.doc(f.session)) sauver({ ...CM.doc(f.session) }, "Ticket annulé avant normalisation", f.num + " · " + motif); return R.reduce((t, r) => t + E.num(r.montant), 0); };
  // reprise d'un ticket resté en brouillon après un refus de normalisation : la même facture, jamais une nouvelle
  CM.reprendreTicket = async (factureId, paiements, o = {}) => { const D = S.cur; const f = D.factures[factureId]; if (!f || f.canal !== "comptoir") throw new Error("Ticket introuvable.");
    if (f.statut === "Comptabilisée") throw new Error("Ce ticket est déjà validé.");
    if (f.valideCaisse) { const r = await CM.normaliserTicket(f.id); if (!r.ok) U().toast(r.message, "info"); return D.factures[f.id]; }
    if (f.documentFiscal === "normalisee" && !(window.EMECEF && EMECEF.normalisee(f))) { const r = await EMECEF.normaliserOuAttendre(f, f.mecefPaiement || "ESPECES", D); if (!r.ok) U().toast(r.message, "info"); }
    P().facPoster(D.factures[f.id]); let reste = E.facReste(D, D.factures[f.id]);
    for (const p of paiements || []) { const m = Math.min(E.num(p.montant), reste); if (m <= 0) continue; reste -= m; const mo = CM.moyen(p.mode, D) || CM.moyen("ESP", D); const r = window.METIER.encaisser({ facture: f.id, date: f.date, montant: m, mode: mo.lib, compteTreso: p.compte || CM.compteMoyen(mo, CM.doc(f.session), D) }); S.put("reglements", { ...D.reglements[r.id], session: f.session, moyen: mo.id, famille: mo.famille }, { silent: true }); }
    return D.factures[f.id]; };
  // contrôle et fermeture : théorique par mode (fonds + encaissements de la session), compté, écart ; l'écart d'espèces est comptabilisé
  CM.etatCaisse = (sessionId, D = D0()) => { const s = CM.doc(sessionId, D); const R = Object.values(D.reglements || {}).filter(r => r && !r._del && r.session === sessionId);
    const par = { "Espèces": E.num(s.fonds) }, attente = {}; for (const r of R) { const k = r.famille === "especes" ? "Espèces" : r.mode; const m = (r.sens === "Décaissement" ? -1 : 1) * E.num(r.montant); if (r.aConfirmer) attente[k] = E.round((attente[k] || 0) + m, 6); else par[k] = E.round((par[k] || 0) + m, 6); }
    const MC = CM.docs("MC", D).filter(x => x.session === sessionId); for (const x of MC) if (x.statut === "Autorisé") par["Espèces"] = E.round(par["Espèces"] + (x.nature === "entree" ? 1 : -1) * E.num(x.montant), 6);
    const tickets = Object.values(D.factures || {}).filter(f => f && !f._del && f.session === sessionId);
    return { session: s, theorique: par, attente, mouvements: MC, mcEnAttente: MC.filter(x => x.statut === "En attente").length, tickets, ventes: tickets.filter(f => f.statut === "Comptabilisée").reduce((x, f) => x + E.facTotaux(D, f).net, 0), credit: tickets.filter(f => f.statut === "Comptabilisée").reduce((x, f) => x + E.facReste(D, f), 0) }; };
  // écart d'espèces comptabilisé une seule fois (658x manquant, 758x excédent), sur le compte d'espèces de la caisse
  const posterEcart = (s, e, date) => { const D = S.cur; if (s.pieceEcart && D.pieces[s.pieceEcart] && !D.pieces[s.pieceEcart]._del) throw new Error("L'écart de cette caisse est déjà comptabilisé.");
    const caisse = CM.compteEspeces(s, D); const charge = E.compte(D, "6588") ? "6588" : "658", produit = E.compte(D, "7588") ? "7588" : "758"; const lib = (e < 0 ? "Manquant" : "Excédent") + " de caisse · " + s.num;
    return S.posterAuto({ jrn: E.journalTreso(D, caisse), date, lib, lignes: e < 0 ? [{ compte: charge, d: -e, c: 0, lib }, { compte: caisse, d: 0, c: -e, lib }] : [{ compte: caisse, d: e, c: 0, lib }, { compte: produit, d: 0, c: e, lib }] }, { type: "Écart de caisse", id: s.id, num: s.num }).id; };
  CM.validerEcart = (sessionId, motif) => { if (!CM.responsable()) throw new Error("Seul un responsable valide un écart de caisse."); const s = CM.doc(sessionId); if (!s || s.type !== "SC") throw new Error("Session introuvable.");
    if (!s.ecartAValider) throw new Error("Aucun écart à valider sur cette session."); if (s.caissier === utilisateur() && !CM.peutConfigurer()) throw new Error("Un écart est validé par un autre responsable que le caissier.");
    if (!String(motif || s.motifEcart || "").trim()) throw new Error("Indiquez la justification de l'écart.");
    const piece = posterEcart(s, E.num((s.ecarts || {})["Espèces"]), E.today());
    return sauver({ ...CM.doc(sessionId), ecartAValider: false, ecartValide: true, pieceEcart: piece, validePar: utilisateur(), motifValidation: motif || "" }, "Écart validé", E.fmt((s.ecarts || {})["Espèces"]) + (motif ? " · " + motif : "")); };
  CM.fermerCaisse = (sessionId, o = {}) => { const D = S.cur; const s = CM.doc(sessionId); if (!s || s.statut !== "Ouverte") throw new Error("Caisse déjà fermée.");
    if (s.caissier !== utilisateur() && !CM.responsable()) throw new Error("Seul le caissier de la session ou un responsable ferme cette caisse.");
    if (CM.docs("MC", D).some(x => x.session === sessionId && x.statut === "En attente")) throw new Error("Des mouvements de caisse attendent l'autorisation d'un responsable.");
    const st = CM.etatCaisse(sessionId); const compte = o.compte || {}; const ecarts = {}; for (const m of Object.keys({ ...st.theorique, ...compte })) ecarts[m] = E.round(E.num(compte[m] ?? st.theorique[m]) - E.num(st.theorique[m]), E.dec(D));
    const brouillons = st.tickets.filter(f => f.statut !== "Comptabilisée"); if (brouillons.length && !o.forcer) throw new Error(brouillons.length + " ticket(s) pas encore normalisé(s) ni comptabilisé(s) : normalisez-les (ou un responsable les annule) avant la fermeture.");
    let piece = "", aValider = false; const e = ecarts["Espèces"] || 0;
    // un responsable qui ferme valide l'écart en même temps ; fermé par un caissier, l'écart attend la validation d'un responsable
    if (Math.abs(e) >= 0.5) { if (CM.responsable()) piece = posterEcart(s, e, o.date || E.today()); else aValider = true; }
    return sauver({ ...s, statut: "Fermée", fermeture: Date.now(), fermePar: utilisateur(), compte, theorique: st.theorique, attente: st.attente, ecarts, pieceEcart: piece, motifEcart: o.motif || "", ...(aValider ? { ecartAValider: true } : piece ? { ecartValide: true } : {}) }, "Fermeture de caisse", Object.entries(ecarts).filter(([, v]) => v).map(([m, v]) => m + " " + E.fmt(v)).join(", ") || "sans écart"); };

  // ---------- stock d'un article dans les autres magasins (proposition de transfert) ; stocks négatifs après synchronisation ----------
  CM.stockAilleurs = (D, artId, depot) => CM.depotsVente(D).filter(x => x.id !== depot).map(x => ({ depot: x.id, nom: x.nom, qte: CM.disponible(D, artId, x.id) })).filter(x => x.qte > 1e-9);
  CM.peutTransferer = () => CM.responsable() || role() === "Magasinier";
  // deux caisses hors ligne peuvent vendre la même dernière unité : après fusion, le stock d'un magasin peut devenir négatif.
  // Il n'est jamais corrigé automatiquement : le responsable le régularise par un inventaire (Magasin › Inventaires).
  CM.stocksNegatifs = (D = D0()) => { const out = []; for (const a of Object.values(D.articles || {})) { if (!a || a._del || !stocke(a)) continue; for (const dp of CM.depots(D)) { const q = CM.stockDepot(D, a.id, dp.id); if (q < -1e-9) out.push({ article: a.id, des: a.des, depot: dp.id, nom: dp.nom, qte: q }); } } return out; };

  // ---------- annulation d'une vente : avoir total rattaché au ticket, remboursement de ce qui a été payé ----------
  CM.annulerVente = async (factureId, o = {}) => { if (!CM.responsable()) throw new Error("Seul un responsable annule une vente validée."); const D = S.cur; const f = D.factures[factureId];
    if (!f || f._del || f.type !== "V" || f.nature !== "FAC" || f.statut !== "Comptabilisée") throw new Error("Vente introuvable ou non validée."); if (!String(o.motif || "").trim()) throw new Error("Indiquez le motif de l'annulation.");
    const deja = {}; Object.values(D.factures).filter(x => x && !x._del && x.nature === "AV" && x.factureOrigine === f.id).forEach(x => x.lignes.forEach(l => { if (l.ligneOrigine !== undefined) deja[l.ligneOrigine] = (deja[l.ligneOrigine] || 0) + E.num(l.qte); }));
    const qtes = f.lignes.map((l, i) => r6(E.num(l.qte) - (deja[i] || 0))); if (!qtes.some(q => q > 0)) throw new Error("Cette vente est déjà entièrement retournée.");
    const paye = E.facPaye(D, f) - Object.values(D.reglements || {}).filter(r => r && !r._del && r.sens === "Décaissement" && r.factureOrigine === f.id).reduce((t, r) => t + E.num(r.montant), 0);
    const av = CM.retour(f.id, { qtes, motif: "Annulation · " + o.motif, series: f.lignes.map(l => l.series || "") });
    if (window.EMECEF && EMECEF.normalisee(f)) { const r = await EMECEF.normaliserOuAttendre(D.factures[av.id], "ESPECES", D); if (!r.ok) throw new Error("Avoir " + av.num + " en attente de normalisation : " + r.message); }
    P().facPoster(D.factures[av.id]); const g = D.factures[av.id];
    // remboursement : ce que le client a payé lui est rendu (espèces de la caisse ou autre moyen) ; le reste de la créance est soldé par l'avoir
    const rend = E.round(Math.min(Math.max(0, paye), E.facTotaux(D, g).net), E.dec(D)); let remb = null;
    if (rend > 0.005 && o.rembourser !== false) { const sess = o.session ? CM.doc(o.session) : CM.sessionOuverte(); const mo = CM.moyen(o.mode || "ESP", D) || CM.moyen("ESP", D);
      if (mo.famille === "especes" && sess && sess.statut === "Ouverte") { const dispo = CM.etatCaisse(sess.id, D).theorique["Espèces"] || 0; if (rend > dispo + 0.005) throw new Error("Avoir " + av.num + " validé, mais les espèces de la caisse (" + E.fmt(dispo) + ") ne suffisent pas pour rembourser " + E.fmt(rend) + " : remboursez par un autre moyen."); }
      const r = S.put("reglements", { sens: "Décaissement", date: g.date, tiers: g.tiers, facture: g.id, factureOrigine: f.id, mode: mo.lib, moyen: mo.id, famille: mo.famille, compteTreso: CM.compteMoyen(mo, sess, D), montant: rend, lib: "Remboursement · annulation " + f.num, ...(sess && sess.statut === "Ouverte" ? { session: sess.id, remboursement: true } : {}) });
      const pc = S.posterAuto(E.regEcriture(D, r), { type: "Règlement", id: r.id, num: g.num }); remb = S.put("reglements", { ...D.reglements[r.id], piece: pc.id }, { silent: true }); }
    return { avoir: D.factures[av.id], rembourse: remb ? remb.montant : 0 }; };

  // ---------- tableau de bord commercial : tout vient des factures comptabilisées, des mouvements et des règlements ----------
  CM.indicateurs = (o = {}, D = D0()) => { const du = o.du || E.today(), au = o.au || E.today(), depot = o.depot || ""; const dans = d => d >= du && d <= au;
    // un avoir compte dans le magasin de la vente d'origine (un retour rangé dans « Retours endommagés » n'est pas une vente de ce magasin)
    const depVente = f => { const o2 = f.nature === "AV" && f.factureOrigine && D.factures[f.factureOrigine]; return (o2 ? o2.depot : f.depot) || PRINC; };
    const F = Object.values(D.factures || {}).filter(f => f && !f._del && f.type === "V" && ["FAC", "AV"].includes(f.nature) && f.statut === "Comptabilisée" && (!depot || depVente(f) === depot));
    const sg = f => f.nature === "AV" ? -1 : 1; const P2 = F.filter(f => dans(f.date)); const ht = f => sg(f) * E.facTotaux(D, f).ht;
    const add = (o2, k, v) => { o2[k] = E.round((o2[k] || 0) + v, 2); };
    const parJour = {}, parMag = {}, parCaisse = {}, parVendeur = {}, prod = {}; let remises = 0, cout = 0;
    const coutDe = {}; for (const m of Object.values(D.mouvements || {})) if (m && !m._del && m.origine) { const k = m.origine; const v = E.num(m.qte) * E.num(m.cout) * (m.type === "Sortie" ? 1 : -1); (coutDe[k] = coutDe[k] || {}); add(coutDe[k], m.kit || m.article, v); }
    for (const f of P2) { const h = ht(f); add(parJour, f.date, h); add(parMag, CM.nomDepot(depVente(f), D), h);
      const ss = f.session && CM.doc(f.session, D); add(parCaisse, ss ? (ss.caisse ? (CM.caisse(ss.caisse, D) || { nom: ss.caisse }).nom : "Caisse de " + ss.caissier) : "Ventes par facture", h);
      add(parVendeur, f.vendeur || (ss ? ss.caissier : "") || "Ventes par facture", h);
      for (const l of f.lignes || []) { const brut = E.num(l.qte) * E.num(l.pu); remises += sg(f) * brut * E.num(l.remise) / 100; if (!l.article) continue; const x = prod[l.article] = prod[l.article] || { article: l.article, qte: 0, ht: 0, cout: 0 };
        x.qte = r6(x.qte + sg(f) * CM.qteStock(l)); x.ht = E.round(x.ht + sg(f) * E.ligneHT(l, 6), 2); }
      for (const [k, v] of Object.entries(coutDe[f.id] || {})) { if (prod[k]) prod[k].cout = E.round(prod[k].cout + v, 2); cout += v; } }
    // ventes livrées par bon : le coût est celui du bon de livraison (même période)
    for (const b of CM.docs("BL", D).filter(x => x.statut === "Validée" && dans(x.date) && (!depot || x.depot === depot))) for (const [k, v] of Object.entries(coutDe[b.id] || {})) { if (prod[k]) prod[k].cout = E.round(prod[k].cout + v, 2); cout += v; }
    const L = Object.values(prod).map(x => ({ ...x, des: (art(x.article, D) || {}).des || x.article, marge: E.round(x.ht - x.cout, 2) }));
    const ca = E.round(P2.reduce((t, f) => t + ht(f), 0), 2);
    const R = Object.values(D.reglements || {}).filter(r => r && !r._del && r.sens === "Encaissement" && !r.imputationAcompte && dans(r.date) && (!depot || !r.session || (CM.doc(r.session, D) || {}).depot === depot)); const moyens = {}; for (const r of R) add(moyens, r.mode || "?", E.num(r.montant));
    const sess = CM.docs("SC", D).filter(x => x.statut === "Fermée" && dans(x.date) && (!depot || x.depot === depot)); const ecarts = sess.map(x => ({ num: x.num, caissier: x.caissier, ecart: (x.ecarts || {})["Espèces"] || 0, etat: x.ecartAValider ? "à valider" : x.ecartValide ? "validé" : "" })).filter(x => Math.abs(x.ecart) >= 0.5);
    const cmd = {}; for (const c of CM.docs("CC", D).filter(x => x.statut !== "Annulée" && (!depot || x.depot === depot))) add(cmd, CM.etatCommande(c), 1);
    const aLivrer = CM.docs("CC", D).filter(x => x.statut === "Validée" && (!depot || x.depot === depot)).reduce((t, c) => t + CM.suivi(c, D).reduce((u, s2, i) => u + Math.max(0, s2.reste) * (E.num(c.lignes[i].coef) || 1), 0), 0);
    const arts = Object.values(D.articles || {}).filter(a => a && !a._del && stocke(a)).map(a => { const q = depot ? CM.stockDepot(D, a.id, depot) : E.stockEtat(D, a.id).qte; return { article: a.id, des: a.des, qte: q, valeur: q * E.stockEtat(D, a.id).cmup, seuil: E.num(a.seuil) }; });
    const creances = E.encoursTiers(D, "C", au).reduce((t, x) => t + Math.max(0, x.solde), 0);
    return { du, au, depot, ca, caJour: E.round(F.filter(f => f.date === E.today()).reduce((t, f) => t + ht(f), 0), 2), caMois: E.round(F.filter(f => f.date.slice(0, 7) === E.today().slice(0, 7)).reduce((t, f) => t + ht(f), 0), 2),
      nbVentes: P2.filter(f => f.nature === "FAC").length, panierMoyen: P2.filter(f => f.nature === "FAC").length ? E.round(ca / P2.filter(f => f.nature === "FAC").length, 0) : 0,
      parJour, parMagasin: parMag, parCaisse, parVendeur, produits: L.sort((a, b) => b.ht - a.ht), top: L.slice().sort((a, b) => b.ht - a.ht).slice(0, 10),
      flop: [...arts.filter(a => !prod[a.article]).map(a => ({ article: a.article, des: a.des, qte: 0, ht: 0, marge: 0 })), ...L.slice().sort((a, b) => a.ht - b.ht)].slice(0, 10),
      marge: E.round(ca - cout, 2), cout: E.round(cout, 2), tauxMarge: ca ? E.round((ca - cout) / ca * 100, 1) : 0, remises: E.round(remises, 2), creances: E.round(creances, 2), encaissements: moyens,
      ecarts, ecartTotal: E.round(ecarts.reduce((t, x) => t + x.ecart, 0), 2), commandes: cmd, bl: CM.docs("BL", D).filter(x => x.statut === "Validée" && dans(x.date) && (!depot || x.depot === depot)).length, aLivrer: r6(aLivrer),
      stockValeur: E.round(arts.reduce((t, a) => t + a.valeur, 0), 2), ruptures: arts.filter(a => a.qte <= 1e-9), sousSeuil: arts.filter(a => a.qte > 1e-9 && a.seuil > 0 && a.qte <= a.seuil), peremptions: CM.alertesPeremption(D, 30).filter(x => !depot || x.depot === depot) }; };

  // ---------- statuts séparés d'une facture ----------
  CM.statuts = (f, D = D0()) => { const tot = E.facTotaux(D, f), reste = f.statut === "Comptabilisée" ? E.facReste(D, f) : tot.net;
    const stock = (f.lignes || []).filter(l => stocke(art(l.article, D))); const mv = Object.values(D.mouvements || {}).filter(m => m && !m._del && (m.origine === f.id));
    const pc = f.piece && D.pieces[f.piece]; const vente = f.type === "V" && ["FAC", "AV"].includes(f.nature);
    const nrm = !vente ? "Sans objet" : window.EMECEF && EMECEF.normalisee(f) ? "Normalisée" : f.mecefEtat === "en_attente" ? "En attente" : f.mecefEtat === "erreur" ? "Erreur" : f.documentFiscal === "simple" ? "Non normalisée (choix)" : window.EMECEF && EMECEF.actif(D) ? "À normaliser" : "Non requise";
    return { commercial: f.nature === "DV" ? "Devis" : f.statut === "Comptabilisée" || f.valideCaisse ? "Validée" : "Brouillon",
      livraison: !stock.length ? "Sans objet" : stock.every(l => l.mvt) ? "Livrée par bon" : f.statut === "Comptabilisée" ? "Livrée à la facture" : "À livrer",
      paiement: f.nature === "DV" ? "Sans objet" : reste <= 0.005 ? "Réglée" : reste < tot.net - 0.005 ? "Partielle" : "Non réglée",
      normalisation: nrm, stock: !stock.length ? "Aucun mouvement" : stock.every(l => l.mvt) ? "Mouvement du bon" : mv.length ? mv.length + " mouvement(s)" : "Pas encore",
      comptabilite: !pc || pc._del ? "Non comptabilisée" : pc.statut === "valide" ? "Écriture validée " + pc.num : "Écriture en brouillon " + pc.num }; };
})();

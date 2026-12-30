/* NexaCompta — modules de gestion : ventes, achats, règlements, banque, stock, paie, immobilisations */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES;
  const d = () => S.cur;
  const dateDefaut = () => { const D = d(), t = E.today(); return t > D.exoFin ? D.exoFin : t < D.exoDebut ? D.exoDebut : t; };
  const tiersOpts = (type) => [{ v: "", t: "— Choisir —" }, ...S.vals("tiers").filter(t => !type || t.type === type).sort((a, b) => a.nom.localeCompare(b.nom)).map(t => ({ v: t.id, t: t.nom + " (" + t.id + ")" }))];
  // comptes de trésorerie utiles : banque et caisse principales, comptes des journaux de trésorerie,
  // comptes de classe 5 personnalisés ou déjà mouvementés (pas tout le plan)
  const comptesTreso = () => { const D = d(); const set = new Set([E.liaison(D, 7), E.liaison(D, 8)]); for (const j of E.journaux(D)) if (j.type === "Trésorerie" && j.compte) set.add(j.compte); for (const c of Object.values(D.plan)) if (c && !c._del && c.perso && c.id[0] === "5") set.add(c.id); for (const l of E.lignes(D)) if (l.compte[0] === "5") set.add(l.compte); return [...set].filter(c => E.compte(D, c) || E.libCompte(D, c)).sort().map(c => ({ v: c, t: c + " – " + E.libCompte(D, c) })); };
  P.comptesTreso = comptesTreso; P.tiersOpts = tiersOpts;

  // ================= VENTES / ACHATS =================
  const NATURE = { FAC: "Facture", AV: "Avoir", DV: "Devis" };
  const facPage = (type) => ({ render(host, args) {
    const D = d(); P._facTab = P._facTab || {}; const tab = P._facTab[type] || 0;
    const tabs = type === "V" ? [["Factures", f => f.nature === "FAC"], ["Avoirs", f => f.nature === "AV"], ["Devis", f => f.nature === "DV"]] : [["Factures", f => f.nature === "FAC"], ["Avoirs", f => f.nature === "AV"]];
    // documents de l'exercice affiché, plus les factures des exercices précédents qui ne sont pas encore soldées
    const all = S.vals("factures").filter(f => f.type === type && (E.dansExo(D, f.date, S.consultation) || (!S.consultation && f.date < D.exoDebut && f.nature !== "DV" && f.statut === "Comptabilisée" && Math.abs(E.facReste(D, f)) > 0.005)));
    const resteL = f => E.round(E.facReste(D, f) * E.facTaux(D, f), E.dec(D));
    const rows = all.filter(tabs[tab][1]).map(f => { const t = E.facLocal(D, f); return { id: f.id, num: f.num, date: f.date, tiers: (D.tiers[f.tiers] || {}).nom || f.tiers, objet: f.objet, ht: t.ht, tva: t.tva, net: t.net, dev: E.facEnDevise(D, f) ? E.fmt(t.dev.net, E.decDevise(f.devise)) + " " + f.devise : "", reste: f.nature === "DV" ? null : resteL(f), st: E.facStatut(D, f) }; });
    const mois = dateDefaut().slice(0, 7); const ca = all.filter(f => f.nature !== "DV" && f.statut === "Comptabilisée" && f.date.startsWith(mois)).reduce((s, f) => s + E.facLocal(D, f).ht * (f.nature === "AV" ? -1 : 1), 0);
    const ouverts = all.filter(f => f.nature === "FAC" && f.statut === "Comptabilisée"); const reste = ouverts.reduce((s, f) => s + resteL(f), 0); const retard = ouverts.filter(f => E.facStatut(D, f) === "En retard");
    const lib = type === "V" ? "Ventes" : "Achats";
    // 3.31 : en haut, seulement la création ; toutes les actions d'un document sont dans son menu ⋮ (sur la ligne)
    const btns = tab === 2 ? [U.btn("+ Nouveau devis", "pri", "new")]
      : [...(type === "A" ? [U.btn(tab === 1 ? "Lire un avoir reçu (scanner)" : "Lire une facture reçue (scanner)", "pri", "lire"), ...(window.COMMERCE ? [U.btn("Facture d'une commande", "sec", "cmdf")] : [])] : [U.btn(tab === 1 ? "+ Nouvel avoir" : "+ Nouvelle facture", "pri", "new")]), ...(all.some(f => E.facEnDevise(D, f)) ? [U.btn("Écarts de conversion", "sec", "conv")] : [])];
    host.innerHTML = A.entete(lib, type === "V" ? "Factures, avoirs et devis clients" : "Factures et avoirs fournisseurs", "") +
      `<div class="tabs">${tabs.map((t, i) => `<button class="${i === tab ? "on" : ""}" data-tab="${i}">${t[0]} (${all.filter(t[1]).length})</button>`).join("")}</div>
      <div class="kpis"><div class="card kpi"><small>${type === "V" ? "Chiffre d'affaires du mois" : "Achats du mois"}</small><b>${U.m(ca)}</b><span>HT, ${mois}</span></div><div class="card kpi"><small>${type === "V" ? "Reste à encaisser" : "Reste à payer"}</small><b class="o">${U.m(reste)}</b><span>${ouverts.filter(f => E.facReste(D, f) > 0.005).length} facture(s)</span></div><div class="card kpi"><small>En retard</small><b class="r">${U.m(retard.reduce((s, f) => s + resteL(f), 0))}</b><span>${retard.length} facture(s) échue(s)</span></div><div class="card kpi"><small>À comptabiliser</small><b>${all.filter(f => f.nature !== "DV" && ["Brouillon", "Validée"].includes(f.statut)).length}</b><span>menu ⋮ › Comptabiliser</span></div></div>
      <div class="tbtns left">${btns.join("")}</div><div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: lib, searchPh: type === "V" ? "Rechercher une facture de vente (n°, client, objet)…" : "Rechercher une facture fournisseur (n°, fournisseur, objet)…", rows, sort: 0, dir: -1,
      chips: tab === 2 ? null : [{ t: "Toutes" }, { t: "À comptabiliser", f: r => ["Brouillon", "Validée"].includes(r.st) }, { t: "Non réglées", f: r => ["Non réglée", "Partielle", "En retard"].includes(r.st) }, { t: "En retard", f: r => r.st === "En retard" }],
      cols: [{ k: "num", t: "N°", mono: 1 }, { k: "date", t: "Date", f: r => U.d(r.date) }, { k: "tiers", t: type === "V" ? "Client" : "Fournisseur" }, { k: "objet", t: "Objet" }, { k: "ht", t: "HT", al: "r", f: r => U.m(r.ht) }, { k: "tva", t: "TVA", al: "r", f: r => U.m(r.tva) }, { k: "net", t: "Net à payer", al: "r", f: r => U.m(r.net) }, ...(all.some(f => E.facEnDevise(D, f)) ? [{ k: "dev", t: "En devise", al: "r" }] : []), { k: "reste", t: "Reste dû", al: "r", f: r => r.reste == null ? "" : U.m(r.reste) }, { k: "st", t: "Statut", al: "c", f: r => U.pill(r.st) }],
      foot: rs => ["", "", "", "Total", U.m(rs.reduce((s, r) => s + r.ht, 0)), U.m(rs.reduce((s, r) => s + r.tva, 0)), U.m(rs.reduce((s, r) => s + r.net, 0)), ...(all.some(f => E.facEnDevise(D, f)) ? [""] : []), U.m(rs.reduce((s, r) => s + (r.reste || 0), 0)), ""],
      onOpen: id => P.facForm(type, id), sel: args[0],
      menu: r => { const f = D.factures[r.id]; if (!f) return []; const fne = type === "V" && window.EMECEF && ["FAC", "AV"].includes(f.nature); const norm = fne && EMECEF.normalisee(f);
        const cpt = f.statut === "Comptabilisée", dv = f.nature === "DV", doc = { FAC: "la facture", AV: "l'avoir", DV: "le devis" }[f.nature] || "le document";
        return [["Afficher", "voir"], [norm || cpt ? "Consulter" : "Modifier", "edit"],
          !dv && f.statut === "Brouillon" && A.peutValider() ? ["Valider", "valider"] : null,
          !dv && !cpt && A.peutValider() ? ["Comptabiliser", "post"] : null,
          fne && !norm && EMECEF.actif(D) ? ["Normaliser (DGI)", "fne"] : null,
          !dv && cpt && !norm ? ["Décomptabiliser", "unpost"] : null,
          !dv && cpt ? [type === "V" ? (f.nature === "AV" ? "Rembourser" : "Encaisser") : (f.nature === "AV" ? "Encaisser le remboursement" : "Payer"), "pay"] : null,
          dv && f.statut !== "Transformé" ? ["Transformer en facture", "tofac"] : null,
          type === "V" ? ["Envoyer (WhatsApp / e-mail)", "send"] : null,
          type === "V" && f.nature === "FAC" && cpt && E.facReste(D, f) > 0.005 ? ["Relancer", "relance"] : null,
          type === "V" && f.nature === "FAC" ? ["Répéter chaque mois", "rep"] : null,
          ["Imprimer " + doc, "print"], ["Enregistrer en PDF", "pdf"],
          !norm && !cpt ? ["Supprimer", "del", "danger"] : null]; },
      onMenu: (a, id) => { T.st.sel = new Set([id]); T.render(); agir(a); } });
    host.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { P._facTab[type] = +b.dataset.tab; A.route(); });
    if (args[0] && D.factures[args[0]]) setTimeout(() => P.facForm(type, args[0]), 50);
    const agir = a => A.action(async () => {
      if (!a) return;
      if (a === "new") { if (type === "A") throw new Error("Une facture d'achat vient du fournisseur : lisez-la avec le scanner, ou déposez-la sur sa commande."); return P.facForm(type, null, ["FAC", "AV", "DV"][tab]); }
      // achats : la facture du fournisseur n'est jamais créée ici, elle est lue (scanner) ou rapprochée de sa commande
      if (a === "lire") { location.hash = "#/scan"; return; }
      if (a === "cmdf") { location.hash = "#/acf"; return; }
      if (a === "conv") return P.ecartsConversion();
      if (a === "agee") return P.balanceAgee(type === "V" ? "C" : "F");
      const id = T.one(); if (!id) throw new Error("Sélectionnez un document."); const f = D.factures[id];
      if (a === "edit") { if (window.EMECEF && EMECEF.normalisee(f)) U.toast("Facture normalisée : consultation seule. Corrigez-la par un avoir.", "info"); return P.facForm(type, id); }
      // 3.31 : valider, comptabiliser et normaliser sont trois actions séparées
      if (a === "valider") { if (f.statut !== "Brouillon") throw new Error("Document déjà validé."); S.put("factures", { ...f, statut: "Validée" }); U.toast(NATURE[f.nature] + " " + f.num + " validé(e) : à comptabiliser" + (type === "V" && window.EMECEF && EMECEF.actif(D) ? " et à normaliser." : ".")); A.refresh(); }
      if (a === "post") { if (f.statut === "Comptabilisée") throw new Error("Déjà comptabilisée."); P.facPoster(f); A.refresh(); }
      if (a === "fne") { if (!(window.EMECEF && EMECEF.actif(D))) throw new Error("Facture normalisée non activée (Ventes et achats › Facture normalisée)."); if (EMECEF.normalisee(f)) throw new Error("Facture déjà normalisée."); await P.facNormaliser(f); A.refresh(); }
      if (a === "pdf") { const nom = (NATURE[f.nature || "FAC"] + " " + (f.num || "brouillon")).replace(/[^\w\- ]+/g, "_") + ".pdf"; return U.enregistrerBlob(ENVOI.facPDF(f), nom); }
      if (a === "unpost") { if (window.EMECEF && EMECEF.normalisee(f)) throw new Error("Facture normalisée par la DGI : elle ne peut plus être décomptabilisée. Établissez une facture d'avoir."); await P.facDepost(f); A.refresh(); }
      if (a === "pay") { if (f.statut !== "Comptabilisée") throw new Error("Comptabilisez d'abord la facture."); P.regForm(type === "V" ? (f.nature === "AV" ? "Décaissement" : "Encaissement") : (f.nature === "AV" ? "Encaissement" : "Décaissement"), null, f); }
      if (a === "rep") return P.repForm("facture", f);
      if (a === "print") P.facImprimer(f);
      if (a === "voir") { const ids = [...host.querySelectorAll("#tb tr[data-id]")].map(tr => tr.dataset.id).filter(x => D.factures[x]); return P.facApercu(ids.length ? ids : [id], Math.max(0, ids.indexOf(id))); }
      if (a === "send") { if (f.nature !== "DV" && f.statut === "Brouillon" && !(await U.confirm("Ce document est encore en brouillon. L'envoyer quand même ?", "Envoyer"))) return; return ENVOI.envoyer("facture", f); }
      if (a === "relance") { if (f.statut !== "Comptabilisée" || f.nature !== "FAC") throw new Error("Seule une facture comptabilisée peut être relancée."); if (E.facReste(D, f) <= 0.005) throw new Error("Cette facture est entièrement payée."); return ENVOI.envoyer("relance", f); }
      if (a === "tofac") { if (f.statut === "Transformé") throw new Error("Devis déjà transformé."); const nf = JSON.parse(JSON.stringify(f)); delete nf.id; delete nf._u; delete nf._c; nf.nature = "FAC"; nf.num = S.prochainNumero("FV", "FV-"); nf.numLe = Date.now(); nf.statut = "Brouillon"; nf.date = dateDefaut(); nf.echeance = E.addDays(nf.date, 30); nf.devis = f.id; S.put("factures", nf); S.put("factures", { ...f, statut: "Transformé" }); U.toast("Facture " + nf.num + " créée depuis le devis."); P._facTab.V = 0; A.refresh(); }
      if (a === "del") { if (window.EMECEF && EMECEF.normalisee(f)) throw new Error("Facture normalisée : elle ne peut pas être supprimée (archivage légal). Établissez un avoir."); if (f.statut === "Comptabilisée") throw new Error("Document comptabilisé : décomptabilisez-le avant de le supprimer."); if (!(await U.confirm("Supprimer " + NATURE[f.nature].toLowerCase() + " " + f.num + " ?", "Supprimer", true))) return; S.del("factures", id); A.refresh(); }
    });
    host.querySelector(".tbtns.left").onclick = e => agir(e.target.closest("[data-act]")?.dataset.act);
  } });
  P.ven = facPage("V"); P.ach = facPage("A");

  P.facNumero = (type, nature) => { const k = { "V-FAC": ["FV", "FV-"], "V-AV": ["AVV", "AV-"], "V-DV": ["DV", "DV-"], "A-FAC": ["FA", "FA-"], "A-AV": ["AVA", "AF-"] }[type + "-" + nature]; return S.prochainNumero(k[0], k[1]); };

  // 3.35 : saisie d'un frais (livraison, transport, emballage…) ; renvoie la ligne prête à ajouter (E.ligneFrais)
  P.saisirFrais = async (sens, D = d(), o = {}) => {
    const taux = [...new Set([E.tvaDefaut(D), 18, 0].map(x => String(E.num(x))))];
    const v = await U.modal({ title: sens === "V" ? "Ajouter des frais facturés au client" : "Ajouter des frais d'achat", w: 560,
      sub: sens === "V" ? "Livraison, emballage, installation… : produit accessoire (compte 7071), soumis à la TVA comme la vente" : "Transport, douane, manutention… : par défaut ajoutés au coût des marchandises (compte 6015) et répartis sur le coût des articles",
      fields: [{ k: "type", l: "Nature des frais", t: "sel", o: Object.entries(E.FRAIS).filter(([k]) => sens === "A" || k !== "douane").map(([k, t]) => ({ v: k, t })), v: o.type || (sens === "V" ? "livraison" : "transport"), w: "half" },
        { k: "montant", l: "Montant hors taxes", t: "num", req: 1, v: o.montant || "", w: "q" }, { k: "tva", l: "TVA (%)", t: "sel", o: [{ v: "", t: "Taux du document" }, ...taux.map(x => ({ v: x, t: x + " %" }))], v: "", w: "q" },
        { k: "des", l: "Libellé sur le document (facultatif)", ph: "ex. Livraison à Akpakpa", w: "full" },
        ...(sens === "A" ? [{ k: "incorpore", l: "Ajouter au coût des marchandises achetées (6015, réparti sur le coût des articles stockés)", t: "chk", v: true, w: "full" }] : [])], ok: "Ajouter" });
    if (!v) return null; return E.ligneFrais(D, sens, { type: v.type, montant: v.montant, tva: v.tva === "" ? undefined : v.tva, des: v.des, incorpore: sens === "A" ? !!v.incorpore : undefined }); };
  P.facForm = async (type, id, nature) => {
    const D = d(); const old = id ? D.factures[id] : null;
    const f = old ? JSON.parse(JSON.stringify(old)) : { type, nature: nature || "FAC", date: dateDefaut(), echeance: E.addDays(dateDefaut(), 30), tiers: "", objet: "", tvaDef: E.tvaDefaut(D), aib: 0, lignes: [{ article: "", des: "", qte: 1, pu: "", remise: 0, tva: "" }], statut: nature === "DV" ? "Envoyé" : "Brouillon", notes: D.notesFacture || "" };
    const ro = old && (old.statut === "Comptabilisée" || old.statut === "Transformé");
    let arts = S.vals("articles").sort((a, b) => a.code.localeCompare(b.code));
    const aibs = E.tauxAIB(D); const aibOpts = [{ v: 0, t: "Aucun" }, ...aibs.map(r => ({ v: r, t: r + " % ajouté (HT + TVA + AIB)" })), ...aibs.map(r => ({ v: -r, t: r + " % retenu (HT + TVA − AIB)" }))];
    const tvas = [...new Set([E.num(f.tvaDef), ...E.tauxTVA(D), 0])];
    const tierType = type === "V" ? "Client" : "Fournisseur";
    const head = [{ k: "nature", l: "Type de pièce", t: "sel", o: (type === "V" ? ["FAC", "AV", "DV"] : ["FAC", "AV"]).map(n => ({ v: n, t: NATURE[n] + (type === "V" ? " de vente" : " d'achat") })), v: f.nature, w: "q", ro: !!old },
      { k: "num", l: "N°", v: f.num || "(automatique)", w: "q", ro: true }, { k: "date", l: "Date", t: "date", v: f.date, w: "q", req: 1, ro }, { k: "echeance", l: f.nature === "DV" ? "Validité" : "Échéance", t: "date", v: f.echeance, w: "q", ro },
      { k: "tiers", l: tierType, t: "sel", o: tiersOpts(tierType), v: f.tiers, req: 1, ro, add: { label: "Créer", create: () => P.tiersForm(null, { type: tierType, keepParent: true }), options: () => tiersOpts(tierType) } }, { k: "objet", l: "Objet / référence", v: f.objet, ro }, ...(type === "A" ? [{ k: "refFour", l: "N° de la facture du fournisseur", v: f.refFour || "", ro }] : []),
      { k: "devise", l: "Devise", t: "sel", o: P.devisesOpts(D, f.devise), v: f.devise || D.devise, w: "q", ro }, { k: "taux", l: "Taux (1 devise = … " + D.devise + ")", t: "num", v: f.devise && f.devise !== D.devise ? f.taux : "", w: "q", ro, ph: "Taux du jour" },
      { k: "section", l: "Section analytique", t: "sel", o: [{ v: "", t: "— Aucune —" }, ...E.sections(D).map(x => ({ v: x.id, t: x.id + " · " + x.lib }))], v: f.section || "", w: "q", ro, add: { label: "Créer", create: () => P.secForm(null, { keepParent: true }), options: () => [{ v: "", t: "— Aucune —" }, ...E.sections(D).map(x => ({ v: x.id, t: x.id + " · " + x.lib }))] } },
      { k: "tvaDef", l: "TVA par défaut %", t: "sel", o: tvas.map(t => ({ v: t, t: t + " %" })), v: E.num(f.tvaDef), w: "q", ro }, { k: "aib", l: "AIB", t: "sel", o: aibOpts, v: E.num(f.aib), w: "q", ro: ro || !aibs.length },
      ...(type === "A" && (D.fiscal || {}).assujettiTVA !== false ? [{ k: "tvaNonDeductible", l: "TVA non déductible (facture non normalisée, dépense exclue du droit à déduction) : elle s'ajoute au coût", t: "chk", v: !!f.tvaNonDeductible, w: "full", ro }] : []),
      ...(type === "V" && D.pays === "BJ" && (D.fiscal || {}).regime !== "TPS" ? [{ k: "regimeException", l: "TVA prise en charge par l'État (régime d'exception, groupe D de la facture normalisée)", t: "chk", v: !!f.regimeException, w: "full", ro }] : []),
      ...(type === "A" && ((window.LICENCE && LICENCE.projets()) || E.projets(D).length || f.projet) ? [{ k: "projet", l: "Projet (dépense imputée)", t: "sel", o: [{ v: "", t: "— Aucun —" }, ...E.projets(D, true).map(p => ({ v: p.id, t: p.id + " · " + p.nom }))], v: f.projet || "", ro, add: window.LICENCE && LICENCE.projets() ? { label: "Créer", create: () => P.prjForm(null, { keepParent: true }), options: () => [{ v: "", t: "— Aucun —" }, ...E.projets(D, true).map(p => ({ v: p.id, t: p.id + " · " + p.nom }))] } : null },
        { k: "lb", l: "Ligne budgétaire", t: "sel", o: [{ v: "", t: "Automatique (selon le compte)" }, ...(f.projet && E.projet(D, f.projet) ? E.projet(D, f.projet).lignes || [] : []).map(l => ({ v: l.code, t: l.code + " · " + l.lib }))], v: f.lb || "", ro }] : []),
      ...(f.nature === "AV" ? [{ k: "origine", l: "Facture d'origine", t: "sel", o: [{ v: "", t: "—" }, ...S.vals("factures").filter(x => x.type === type && x.nature === "FAC").map(x => ({ v: x.id, t: x.num + " · " + ((D.tiers[x.tiers] || {}).nom || "") }))], v: f.origine || "", ro }] : [])];
    const artOpts = selected => `<option value="" ${!selected ? "selected" : ""}>— Libre —</option>` + arts.map(a => `<option value="${U.esc(a.id)}" ${a.id === selected ? "selected" : ""}>${U.esc(a.code + " · " + a.des)}</option>`).join("");
    const comptesAchats = type === "A" ? E.liaisonsOperation(D, "achats") : [];
    const linesHtml = () => f.lignes.map((l, i) => `<tr data-i="${i}"><td><div class="ref-input"><select class="cell" data-f="article" ${ro ? "disabled" : ""}>${artOpts(l.article)}</select>${ro ? "" : `<button type="button" class="ref-add" data-act="createArticle:${i}" title="Créer un article sans fermer la facture">+</button>`}</div></td><td><input class="cell w" data-f="des" value="${U.esc(l.des)}" ${ro ? "readonly" : ""}></td>${type === "A" ? `<td><div class="ref-input"><select class="cell" data-f="liaison" ${ro ? "disabled" : ""}><option value="">Article / compte par défaut</option>${l.compte && !comptesAchats.some(x => x.id === l.liaison) ? `<option value="${U.esc(l.liaison || "cpt")}" selected>${U.esc("Compte " + l.compte + " · " + (E.libCompte(D, l.compte) || ""))}</option>` : ""}${comptesAchats.map(x => `<option value="${U.esc(x.id)}" ${l.liaison === x.id ? "selected" : ""}>${U.esc(x.nom + " · " + x.compte)}</option>`).join("")}</select>${!ro && window.PRESTATIONS && PRESTATIONS.disponible(D) ? `<button type="button" class="ref-add" data-act="prestation:${i}" title="Chercher le compte dans le catalogue des prestations">Chercher</button>` : ""}</div></td>` : ""}<td><input class="cell r s" data-f="qte" value="${U.esc(l.qte)}" ${ro ? "readonly" : ""}></td><td><input class="cell r" data-f="pu" value="${U.esc(l.pu)}" ${ro ? "readonly" : ""}></td><td><input class="cell r s" data-f="remise" value="${U.esc(l.remise || "")}" ${ro ? "readonly" : ""}></td><td><input class="cell r s" data-f="tva" placeholder="déf." value="${U.esc(l.tva)}" ${ro ? "readonly" : ""}></td><td class="r ht">${E.fmt(E.ligneHT(l, E.facDec(D, f)), E.facDec(D, f))}</td><td>${ro ? "" : `<button class="xbtn" data-rm="${i}">✕</button>`}</td></tr>`).join("");
    const totHtml = () => { const t = E.facTotaux(D, f); const fd = E.facDec(D, f), Um = x => E.fmt(x, fd), enDev = E.facEnDevise(D, f); return `<dl><dt>Total HT</dt><dd>${Um(t.ht)}</dd>${t.vent.filter(v => v.montant).map(v => `<dt>TVA ${v.taux} %</dt><dd>${Um(v.montant)}</dd>`).join("") || `<dt>TVA</dt><dd>0</dd>`}<dt>Total TTC</dt><dd>${Um(t.ttc)}</dd>${t.aib ? `<dt>AIB ${Math.abs(E.num(f.aib))} % ${t.aib < 0 ? "(retenu)" : "(ajouté)"}</dt><dd>${Um(t.aib)}</dd>` : ""}<dt><b>Net à payer</b></dt><dd><b>${Um(t.net)} ${U.esc(enDev ? f.devise : D.devise)}</b></dd>${enDev ? `<dt>Contre-valeur</dt><dd>${U.m(E.facLocal(D, f).net)} ${U.esc(D.devise)}</dd>` : ""}</dl>${conseilAib()}`; };
    // Bénin, CGI 2026 (art. 130, 132, 134) : retenue d'AIB sur les prestations de services (3 %) et les travaux (1 %) achetées ; le client entreprise retient sur nos prestations
    const conseilAib = () => { if (D.pays !== "BJ" || E.num(f.aib) || ((D.fiscal || {}).aibRetenue === false && f.type === "A")) return "";
      const cpts = (f.lignes || []).map(l => String(l.compte || (l.article && D.articles[l.article] && (f.type === "V" ? D.articles[l.article].cVente : D.articles[l.article].cAchat)) || ""));
      const serv = f.type === "A" ? cpts.some(c => /^(61|62[0-1,3-9]|63)/.test(c) && !/^(622|625)/.test(c)) : cpts.some(c => /^70[56]/.test(c));
      return serv ? `<p class="mut sm" style="margin-top:6px">${f.type === "A" ? "Prestation de services ou travaux : le CGI impose de retenir l'AIB (3 % services, 1 % travaux, 5 % sans IFU ; art. 130, 132 et 134). Choisissez le taux « retenu » dans le champ AIB." : "Client entreprise : il retiendra l'AIB sur vos prestations (3 %) ou travaux (1 %) (art. 130 et 134). Choisissez le taux « retenu » dans le champ AIB."}</p>` : ""; };
    const html = `<div class="ch2">Lignes</div>${ro || !arts.some(a => a.codeBarres) ? "" : `<div class="cbzone"><input class="cbchamp" placeholder="Code-barres : scannez ou saisissez, puis Entrée" aria-label="Code-barres" autocomplete="off">${U.btn("Appareil photo", "sec sm", "cbphoto")}<small class="mut cbmsg"></small></div>`}<div class="tscroll"><table class="t ed"><thead><tr><th style="width:190px">Article (stock)</th><th>Désignation</th>${type === "A" ? "<th>Catégorie d'achat / compte</th>" : ""}<th class="r" style="width:70px">Qté (${type === "A" ? "achat" : "vente"})</th><th class="r" style="width:120px">Prix unit. HT</th><th class="r" style="width:70px">Rem. %</th><th class="r" style="width:70px">TVA %</th><th class="r" style="width:120px">Montant HT</th><th></th></tr></thead><tbody id="fl">${linesHtml()}</tbody></table></div>
      ${ro ? "" : U.btn("+ Ajouter une ligne", "ghost sm", "addl") + U.btn(type === "V" ? "+ Frais (livraison, emballage…)" : "+ Frais (transport, douane, manutention…)", "ghost sm", "addfrais")}<div class="ftot"><div class="f full"><label>Notes imprimées sur le document</label><textarea name="notes" rows="3" ${ro ? "readonly" : ""}>${U.esc(f.notes || "")}</textarea><small id="stk" class="mut"></small></div><div id="tot">${totHtml()}</div></div>`;
    const nouv = { FAC: "Nouvelle ", AV: "Nouvel ", DV: "Nouveau " }[f.nature];
    const titre = (old ? "" : nouv) + NATURE[f.nature].toLowerCase() + (type === "V" ? " de vente" : " d'achat");
    await U.modal({ title: titre.charAt(0).toUpperCase() + titre.slice(1) + (old ? " " + old.num : ""), sub: old ? E.facStatut(D, old) + (old.piece && D.pieces[old.piece] ? " · pièce " + D.pieces[old.piece].num : "") : "Brouillon", w: 1100, fields: head, after: html,
      left: U.btn("Imprimer " + ({ FAC: "la facture", AV: "l'avoir", DV: "le devis" }[f.nature] || "le document"), "ghost", "print") + (old && type === "V" ? U.btn("Envoyer", "ghost", "send") : ""),
      // 3.31 : « Enregistrer » valide le document (numéro définitif) ; comptabiliser et normaliser se font ensuite depuis le menu ⋮
      btns: ro ? [["Fermer", "pri", "cancel"]] : [["Annuler", "sec", "cancel"], [f.nature === "DV" || !A.peutValider() ? "Enregistrer" : "Enregistrer et valider", "pri", "ok"]],
      onOpen: md => {
        const tb = md.querySelector("#fl");
        const redraw = () => { tb.innerHTML = linesHtml(); md.querySelector("#tot").innerHTML = totHtml(); };
        md._redessiner = redraw;
        md._selectArticle = (i, id) => {
          const a = D.articles[id], l = f.lignes[i]; l.article = id || "";
          if (a) {
            l.des = a.des; l.pu = type === "V" ? a.prix : (a.coutAchat == null || a.coutAchat === "" ? a.cout : a.coutAchat);
            if (type === "V" && window.COMMERCE && f.tiers) { const pr = COMMERCE.prix(a.id, { client: f.tiers, qte: l.qte || 1, date: f.date }, D); l.pu = pr.pu; if (pr.remise) l.remise = pr.remise; }
            if (a.tva !== "" && a.tva != null) l.tva = a.tva;
            const s = E.stockEtat(D, a.id);
            md.querySelector("#stk").textContent = `Stock disponible ${a.code} : ${E.fmt(s.qte, 2)} ${a.unite || ""}${a.uniteAchat && E.conversionAchat(a) > 1 ? ` · achat en ${a.uniteAchat}, ${E.conversionAchat(a)} unité(s) vendue(s) par unité d'achat` : ""}`;
          } else md.querySelector("#stk").textContent = "";
          redraw();
        };
        const champ = md.querySelector(".cbchamp"), dire = t => { const z = md.querySelector(".cbmsg"); if (z) z.textContent = t; };
        // chaque passage du lecteur ajoute une unité : même article, même ligne
        md._code = c => { const a = CODEBARRE.trouver(arts, c); if (!a) return dire("Code inconnu : " + c + ". Ajoutez-le dans la fiche de l'article."); let i = f.lignes.findIndex(l => l.article === a.id);
          if (i >= 0) { f.lignes[i].qte = E.num(f.lignes[i].qte) + 1; redraw(); } else { i = f.lignes.findIndex(l => !l.article && !(l.des || "").trim() && !E.num(l.pu)); if (i < 0) i = f.lignes.push({ article: "", des: "", qte: 1, pu: "", remise: 0, tva: "" }) - 1; md._selectArticle(i, a.id); }
          dire(a.des + " : " + E.fmt(f.lignes[i].qte, 2).replace(/,00$/, "")); };
        if (champ) champ.addEventListener("keydown", e => { if (e.key !== "Enter" || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopPropagation(); const c = champ.value; champ.value = ""; if (c.trim()) md._code(c); });
        const sync = () => { const v = U.formVals(md); f.tvaDef = E.num(v.tvaDef); f.aib = E.num(v.aib); f.devise = v.devise; const tx = md.querySelector("[name=taux]"); const pf = E.pariteFixe(f.devise, D.devise); if (tx && pf && !E.num(tx.value)) tx.value = pf; f.taux = E.num(tx ? tx.value : v.taux); if (tx) tx.closest(".f").style.display = f.devise === D.devise ? "none" : "";
          tb.querySelectorAll("tr[data-i]").forEach(tr => { const l = f.lignes[+tr.dataset.i]; const c = tr.querySelector(".ht"); if (l && c) c.textContent = E.fmt(E.ligneHT(l, E.facDec(D, f)), E.facDec(D, f)); }); md.querySelector("#tot").innerHTML = totHtml(); };
        sync();
        md.addEventListener("change", e => { if (["tvaDef", "aib", "devise", "taux"].includes(e.target.name)) sync(); if (e.target.dataset.f === "liaison") { const l = f.lignes[+e.target.closest("tr").dataset.i]; l.liaison = e.target.value; const m = comptesAchats.find(x => x.id === l.liaison); if (m) l.compte = m.compte; else if (l.liaison !== "cpt") delete l.compte; redraw(); } if (e.target.dataset.f === "article") md._selectArticle(+e.target.closest("tr").dataset.i, e.target.value); });
        tb.addEventListener("input", e => { const k = e.target.dataset.f; if (!k || k === "article") return; const tr = e.target.closest("tr"); const i = +tr.dataset.i; f.lignes[i][k] = e.target.value; tr.querySelector(".ht").textContent = E.fmt(E.ligneHT(f.lignes[i], E.facDec(D, f)), E.facDec(D, f)); md.querySelector("#tot").innerHTML = totHtml(); });
        md.addEventListener("click", e => { const r = e.target.closest("[data-rm]"); if (r) { f.lignes.splice(+r.dataset.rm, 1); if (!f.lignes.length) f.lignes.push({ article: "", des: "", qte: 1, pu: "", remise: 0, tva: "" }); redraw(); } });
      },
      onChange: (k, v, md) => { if (k === "origine" && v && !ro) return P.remplirAvoir(D, f, v, md); if (k !== "projet") return; const sel = md.querySelector("[name=lb]"); if (!sel) return; const pr = E.projet(D, v); sel.innerHTML = `<option value="">Automatique (selon le compte)</option>` + (pr ? pr.lignes || [] : []).map(l => `<option value="${U.esc(l.code)}">${U.esc(l.code + " · " + l.lib)}</option>`).join(""); },
      onAction: async (a, md) => { if (a === "addfrais") { const l = await P.saisirFrais(type, D); if (!l) return; f.lignes = f.lignes.filter(x => (x.des || "").trim() || x.article || E.num(x.pu)); f.lignes.push(l); md._redessiner(); return; } if (a === "cbphoto") { try { const c = await CODEBARRE.camera(); if (c) md._code(c); } catch (x) { md.querySelector(".cbmsg").textContent = x.message; } return; } if (a.startsWith("prestation:")) { const i = +a.split(":")[1], l = f.lignes[i]; const x = await P.prestationChoisir((l.des || "").trim()); if (!x) return; l.compte = x.compte; l.liaison = "cpt"; if (!(l.des || "").trim()) l.des = x.lib; md._redessiner(); return; } if (a.startsWith("createArticle:")) { const i = +a.split(":")[1], id = await P.artForm(null, { keepParent: true }); if (!id) return; arts = S.vals("articles").sort((x, y) => x.code.localeCompare(y.code)); md._selectArticle(i, id); md.querySelector(`#fl tr[data-i="${i}"] [data-f=article]`).focus(); } if (a === "addl") { f.lignes.push({ article: "", des: "", qte: 1, pu: "", remise: 0, tva: "" }); md.querySelector("#fl").innerHTML = linesHtml(); md.querySelector("#fl tr:last-child [data-f=des]").focus(); } if (a === "print") { const v = U.formVals(md); P.facImprimer({ ...f, ...v, num: f.num || "(brouillon)" }); } if (a === "send") ENVOI.envoyer("facture", D.factures[old.id]); },
      onSave: async (v, act) => {
        if (ro) return true;
        if (old && !(await A.controlerConflit("factures", old.id, old._u, NATURE[old.nature || "FAC"] + " " + old.num))) return false;
        const dv = v.devise || D.devise; if (dv !== D.devise && !(E.num(v.taux) > 0)) return "Indiquez le taux de change (1 " + dv + " = combien de " + D.devise + " ?).";
        Object.assign(f, { devise: dv === D.devise ? "" : dv, taux: dv === D.devise ? "" : E.num(v.taux), nature: old ? f.nature : v.nature, date: v.date, echeance: v.echeance, tiers: v.tiers, objet: v.objet, tvaDef: E.num(v.tvaDef), aib: E.num(v.aib || 0), regimeException: !!v.regimeException, tvaNonDeductible: type === "A" && !!v.tvaNonDeductible, notes: v.notes, section: v.section || "", origine: v.origine || "", projet: v.projet || "", lb: v.projet ? v.lb || "" : "" });
        if (!E.validIso(f.date)) return "Date invalide.";
        f.lignes = f.lignes.filter(l => (l.des || "").trim() || l.article || E.num(l.pu));
        if (!f.lignes.length) return "Ajoutez au moins une ligne.";
        for (const [i, l] of f.lignes.entries()) { if (!(l.des || "").trim()) return "Ligne " + (i + 1) + " : désignation manquante."; if (!(E.num(l.qte) > 0)) return "Ligne " + (i + 1) + " : quantité invalide (nombre supérieur à 0)."; if (E.num(l.pu) < 0) return "Ligne " + (i + 1) + " : prix invalide."; if (E.num(l.remise) < 0 || E.num(l.remise) > 100) return "Ligne " + (i + 1) + " : remise entre 0 et 100."; if (l.tva !== "" && l.tva != null && (E.num(l.tva) < 0 || E.num(l.tva) > 100)) return "Ligne " + (i + 1) + " : TVA entre 0 et 100."; }
        if (!f.num) { f.num = P.facNumero(type, f.nature); f.numLe = Date.now(); }
        const valide = f.nature !== "DV" && (!f.statut || f.statut === "Brouillon") && A.peutValider(); if (valide) f.statut = "Validée";
        const saved = S.put("factures", f);
        U.toast(NATURE[f.nature] + " " + f.num + (valide || f.statut === "Validée" ? " enregistré(e) et validé(e) : comptabilisez-le" + (type === "V" && window.EMECEF && EMECEF.actif(D) && f.nature !== "DV" ? " et normalisez-le" : "") + " depuis le menu ⋮ de la ligne." : " enregistré(e)" + (f.nature !== "DV" && f.statut === "Brouillon" ? " en brouillon : un comptable doit le valider." : ".")));
        setTimeout(A.refresh, 10); return true;
      } });
  };

  // devises proposées : celle du dossier, les plus courantes, et celles déjà utilisées
  P.devisesOpts = (D, cur) => { const L = [D.devise, "EUR", "USD", "XOF", "XAF", "GBP", "CNY", "NGN", "GHS", "MAD", "CAD", "CHF", "AED", "JPY", "ZAR", "KES", "GNF", "CDF", "MGA", "DJF", "KMF"]; for (const f of Object.values(D.factures || {})) if (f.devise) L.push(f.devise); if (cur) L.push(cur); return [...new Set(L.filter(Boolean))].map(v => ({ v, t: v + (v === D.devise ? " (dossier)" : "") })); };
  // écarts de conversion à la clôture
  P.ecartsConversion = async () => {
    const D = d(); const devs = [...new Set(Object.values(D.factures).filter(f => !f._del && f.statut === "Comptabilisée" && E.facEnDevise(D, f) && E.facReste(D, f) > 0.005).map(f => f.devise))];
    if (!devs.length) return U.alert("Écarts de conversion", "<p>Aucune facture en devise non réglée : rien à réévaluer.</p>");
    const cc = E.comptesChange(D); let X = null;
    const apercu = (md) => { const v = U.formVals(md); const cours = {}; devs.forEach(dv => cours[dv] = E.num(v["c_" + dv])); X = E.validIso(v.date) ? E.ecartsConversion(D, v.date, cours) : null; const z = md.querySelector("#apc"); if (!z) return;
      z.innerHTML = !X || !X.detail.length ? `<p class="mut">Indiquez le cours de clôture de chaque devise.</p>` : `<table class="t"><thead><tr><th>Facture</th><th>Tiers</th><th class="r">Reste en devise</th><th class="r">Taux facture</th><th class="r">Cours clôture</th><th class="r">Écart</th></tr></thead><tbody>${X.detail.map(x => `<tr><td class="mono">${U.esc(x.facture)}</td><td>${U.esc((D.tiers[x.tiers] || {}).nom || x.tiers)}</td><td class="r">${E.fmt(x.resteDev, E.decDevise(x.devise))} ${x.devise}</td><td class="r">${x.tauxFacture}</td><td class="r">${x.cours}</td><td class="r ${x.ecart < 0 ? "neg" : ""}">${U.m(x.ecart)}</td></tr>`).join("")}</tbody></table>
        <p class="mut sm">Pertes latentes : ${U.m(X.perteLatente)} en ${U.esc(cc.ecaActif)}${X.perteLatente && cc.provision ? " avec une provision en " + U.esc(cc.provision) : ""} · gains latents en ${U.esc(cc.ecaPassif)} (sans effet sur le résultat). Contre-passation automatique au lendemain.</p>`; };
    const v = await U.modal({ title: "Écarts de conversion à la clôture", sub: "Créances et dettes en devises non réglées, réévaluées au cours du jour de clôture", w: 900,
      fields: [{ k: "date", l: "Date de clôture", t: "date", v: D.exoFin || E.today(), req: 1 }, ...devs.map(dv => ({ k: "c_" + dv, l: "Cours de clôture : 1 " + dv + " = … " + D.devise, t: "num", req: 1 }))], after: `<div id="apc" style="margin-top:12px"></div>`,
      onOpen: md => { md.addEventListener("input", () => apercu(md)); apercu(md); }, ok: "Comptabiliser les écarts",
      onSave: (_v, _a, md) => { apercu(md); if (!X || !X.pieces.length) return "Aucun écart à comptabiliser."; const err = E.verifierPiece(D, X.pieces[0]); if (err.length) return err[0]; return true; } });
    if (!v || !X) return;
    // l'écriture est passée à la date de clôture ; la contre-passation (1er jour de l'exercice suivant) est passée à l'ouverture
    const [od, inv] = X.pieces; const pc = S.posterAuto(od, { type: "Écarts de conversion", id: "conv-" + od.date, num: od.date });
    if (inv) { if (inv.date <= D.exoFin) S.posterAuto(inv, { type: "Contre-passation", id: "conv-inv-" + inv.date, num: inv.date });
      else S.setMeta({ extournes: (D.extournes || []).filter(x => x.lib !== inv.lib).concat([{ ...inv, origine: { type: "Contre-passation", num: pc.num } }]) }); }
    U.toast("Écarts de conversion comptabilisés (pièce " + pc.num + ")" + (inv && inv.date > D.exoFin ? " ; la contre-passation sera passée automatiquement à l'ouverture de l'exercice suivant." : ".")); A.refresh();
  };

  P.facPoster = (f) => {
    const D = d(); if (f.nature === "DV") throw new Error("Un devis ne se comptabilise pas : transformez-le en facture.");
    if (f.statut === "Comptabilisée") throw new Error("Déjà comptabilisée.");
    // second verrou : une écriture ou des mouvements de stock déjà rattachés à ce document ne sont jamais refaits
    if (S.vals("pieces").some(p => p.origine && p.origine.id === f.id && ["Vente", "Achat"].includes(p.origine.type))) throw new Error("Une écriture existe déjà pour " + f.num + " : elle n'est pas refaite.");
    // vente validée en caisse : sa sortie de stock est déjà faite à la validation (stockSorti) ; la normalisation ne passe que l'écriture
    if (S.vals("mouvements").some(m => m.origine === f.id && !(f.stockSorti && m.sortieCaisse))) throw new Error("Des mouvements de stock existent déjà pour " + f.num + " : ils ne sont pas refaits.");
    if (!f.tiers || !D.tiers[f.tiers]) throw new Error("Choisissez un tiers.");
    const sortie = (f.type === "V") !== (f.nature === "AV");
    // quantité en unités de stock : coefficient d'achat figé sur la ligne quand il y est (document commercial), sinon celui de l'article
    // vente : unité vendue × coefficient figé sur la ligne (carton de 24 → 24 unités de stock) ; ancienne ligne sans coefficient : 1
    const venteCM = f.type === "V" && !!window.COMMERCE; // vente : unités, kits, lots (FEFO) et séries calculés par la gestion commerciale
        const qteSt = (a, l) => f.type === "A" ? E.num(l.qte) * (E.num(l.conv) || E.conversionAchat(a)) : E.num(l.qte) * (E.num(l.coef) || 1);
    // ligne déjà livrée ou réceptionnée par un bon (l.mvt) : le mouvement de stock existe, la facture ne le refait pas
    if (sortie && !venteCM) { const need = {}; f.lignes.filter(l => !l.mvt && l.article && D.articles[l.article] && !D.articles[l.article].service).forEach(l => { const a = D.articles[l.article], q = qteSt(a, l); need[l.article] = (need[l.article] || 0) + q; }); for (const a in need) { const dispo = E.stockDisponible(D, a, f.date); if (dispo + 1e-9 < need[a]) throw new Error("Stock insuffisant pour " + D.articles[a].code + " au " + E.fdate(f.date) + " (disponible " + E.fmt(dispo, 2) + ", demandé " + E.fmt(need[a], 2) + ")."); if (f.depot && window.COMMERCE) COMMERCE.controleSortie(D, a, f.depot, need[a], f.date); } }
    if (window.COMMERCE) COMMERCE.verifierFacture(f, D);
    const mvV = venteCM && !f.stockSorti ? COMMERCE.mouvementsVente(f, D) : null; // contrôles de stock, lots et séries avant l'écriture
    const ecr = E.facEcriture(D, f);
    // CGI : TVA d'achat non récupérable (dossier non assujetti, ou facture marquée « TVA non déductible ») → incorporée au coût de la charge ou du stock (SYSCOHADA : coût d'acquisition)
    const tvaNR = f.type === "A" && ((D.fiscal || {}).assujettiTVA === false || !!f.tvaNonDeductible);
    if (tvaNR) { const t = E.facLocal(D, f); const ctva = new Set(t.vent.filter(v => v.montant).map(v => E.compteTVA(D, "A", v.taux))); const ttva = ecr.lignes.filter(l => ctva.has(l.compte)).reduce((x, l) => x + l.d - l.c, 0);
      if (Math.abs(ttva) > 1e-9) { const ch = ecr.lignes.filter(l => !ctva.has(l.compte) && /^[2-6]/.test(l.compte) && !/^4/.test(l.compte)); const tot = ch.reduce((x, l) => x + l.d - l.c, 0) || 1; let reste = ttva;
        ch.forEach((l, i) => { const part = i === ch.length - 1 ? reste : E.round(ttva * (l.d - l.c) / tot, E.dec(D)); reste = E.round(reste - part, 6); if (l.d) l.d = E.round(l.d + part, 6); else l.c = E.round(l.c - part, 6); });
        ecr.lignes = ecr.lignes.filter(l => !ctva.has(l.compte)); } }
    const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(err[0]);
    if (f.projet) E.imputer(D, ecr, f.projet, f.lb);
    const pc = S.posterAuto(ecr, { type: f.type === "V" ? "Vente" : "Achat", id: f.id, num: f.num });
    // frais accessoires d'achat (transport, manutention… ligne fraisAccessoires) : répartis sur le coût des articles stockés, au prorata du montant HT
    const stockees = f.lignes.filter(l => D.articles[l.article] && !D.articles[l.article].service), baseFrais = stockees.reduce((x, l) => x + E.ligneHT(l, 6), 0);
    const frais = f.type === "A" && f.nature === "FAC" ? f.lignes.filter(l => l.fraisAccessoires).reduce((x, l) => x + E.ligneHT(l, 6), 0) * E.facTaux(D, f) : 0;
    const tauxL = l => { const v = l.tva === "" || l.tva == null ? E.num(f.tvaDef) : E.num(l.tva); return tvaNR ? 1 + v / 100 : 1; }; // TVA non récupérable : dans le coût d'entrée en stock
    const coutAchat = (l, q) => (E.ligneHT(l, 6) * tauxL(l) * E.facTaux(D, f) + (baseFrais > 0 ? frais * E.ligneHT(l, 6) / baseFrais : 0)) / q;
    if (f.stockSorti) { /* sortie déjà faite à la validation de la vente */ }
    else if (mvV) { let t = Date.now(); for (const sp of mvV) S.put("mouvements", { date: f.date, ...sp, cout: E.stockEtat(D, sp.article, f.date).cmup /* vente et retour client : au coût moyen, jamais au prix de vente */, ref: f.num, origine: f.id, ...(f.depot ? { depot: f.depot } : {}), _t: t++ }); }
    else for (const l of f.lignes) { const a = D.articles[l.article]; if (!a || a.service) continue; const st = E.stockEtat(D, a.id, f.date), qteStock = qteSt(a, l); if (!qteStock) continue;
      // achat facturé après réception : le coût réel de la facture remplace celui de la commande sur le mouvement de la réception
      if (l.mvt) { if (f.type === "A" && f.nature === "FAC" && l.br) { const m = S.vals("mouvements").find(x => x.origine === l.br && x.ligne === l.brl && x.article === a.id); if (m) S.put("mouvements", { ...m, cout: E.round(coutAchat(l, qteStock), 6), factureCout: f.id }); } continue; }
      S.put("mouvements", { date: f.date, article: a.id, type: sortie ? "Sortie" : "Entrée", qte: qteStock, cout: sortie || f.type === "V" ? st.cmup /* retour d'un client : au coût moyen, jamais au prix de vente */ : coutAchat(l, qteStock), ref: f.num, origine: f.id, ...(f.depot ? { depot: f.depot } : {}), ...(f.type === "A" ? { conv: qteStock / (E.num(l.qte) || 1) } : {}), _t: Date.now() }); }
    S.put("factures", { ...D.factures[f.id], statut: "Comptabilisée", piece: pc.id });
    if (window.COMMERCE && COMMERCE.apresFacture) COMMERCE.apresFacture(D.factures[f.id]); // acompte reçu sur la commande : imputé sur la facture
    U.toast(NATURE[f.nature] + " " + f.num + " comptabilisée : écriture " + pc.num + (pc.statut === "valide" ? "." : " en brouillon, à valider dans Comptabilité › Brouillons."));
  };
  P.facDepost = async (f) => {
    const D = d(); if (f.statut !== "Comptabilisée") throw new Error("Ce document n'est pas comptabilisé.");
    if (E.facPaye(D, f) > 0) throw new Error("Des règlements sont rattachés : supprimez-les d'abord (menu Règlements).");
    const pc = D.pieces[f.piece]; if (pc && E.verrou(D) && pc.date <= E.verrou(D)) throw new Error("Période clôturée.");
    { const par = {}; S.vals("mouvements").filter(m => m.origine === f.id && m.type === "Entrée").forEach(m => par[m.article] = m.date); for (const a in par) if (E.stockDisponible(D, a, par[a], m => m.origine === f.id) < -1e-9) throw new Error("Article " + (D.articles[a] || {}).code + " : des unités de ce document sont déjà sorties. Annulez d'abord les ventes correspondantes."); }
    if (!(await U.confirm("Supprimer l'écriture " + (pc ? pc.num : "") + " et remettre le document en brouillon ?"))) return;
    if (pc) S.del("pieces", pc.id);
    S.vals("mouvements").filter(m => m.origine === f.id).forEach(m => S.del("mouvements", m.id));
    // coût des réceptions remis à celui de la commande (la facture qui l'avait fixé n'est plus comptabilisée)
    S.vals("mouvements").filter(m => m.factureCout === f.id).forEach(m => { const { factureCout, ...x } = m; S.put("mouvements", { ...x, cout: E.num(m.coutReception) }); });
    S.put("factures", { ...f, statut: "Validée", piece: "" }); U.toast("Écriture retirée : le document reste validé, à comptabiliser.");
  };
  // valider une facture : au Bénin, une facture de vente ou un avoir est normalisé par la DGI (e-MECeF) au moment où il est émis, puis comptabilisé
  // 3.31 : normaliser (e-MECeF) sans comptabiliser : la comptabilisation est une action à part
  P.facNormaliser = async (f) => {
    const D = d(); if (!f.tiers || !D.tiers[f.tiers]) throw new Error("Choisissez un client.");
    const v = await U.modal({ title: "Normaliser " + f.num + " (e-MECeF)", sub: "La facture est transmise à la DGI, qui attribue le code MECeF et le QR code", w: 460, fields: [{ k: "pay", l: "Mode de paiement", t: "sel", o: EMECEF.PAIEMENTS.map(x => ({ v: x[0], t: x[1] })), v: f.mecefPaiement || "ESPECES", w: "full" }], ok: "Normaliser" });
    if (!v) return false;
    if (f.statut === "Brouillon") S.put("factures", { ...D.factures[f.id], statut: "Validée" });
    const r = await EMECEF.normaliserOuAttendre(D.factures[f.id], v.pay); U.toast(r.ok ? "Facture normalisée : " + r.f.mecef.code + (D.factures[f.id].statut !== "Comptabilisée" ? " · reste à la comptabiliser (menu ⋮ › Comptabiliser)." : "") : r.message, r.ok ? undefined : "info");
    return r.ok;
  };
  P.facValider = async (f) => {
    const D = d(); const type = f.type;
    if (window.EMECEF && EMECEF.actif(D) && type === "V" && ["FAC", "AV"].includes(f.nature) && !EMECEF.normalisee(f)) {
      if (!f.tiers || !D.tiers[f.tiers]) throw new Error("Choisissez un client.");
      const v = await U.modal({ title: "Normaliser " + f.num + " (e-MECeF)", sub: "La facture est transmise à la DGI, qui attribue le code MECeF et le QR code", w: 460, fields: [{ k: "pay", l: "Mode de paiement", t: "sel", o: EMECEF.PAIEMENTS.map(x => ({ v: x[0], t: x[1] })), v: f.mecefPaiement || "ESPECES", w: "full" }], ok: "Normaliser" + (f.statut !== "Comptabilisée" ? " et comptabiliser" : "") });
      if (!v) return false;
      const r = await EMECEF.normaliserOuAttendre(f, v.pay); U.toast(r.ok ? "Facture normalisée : " + r.f.mecef.code : r.message, r.ok ? undefined : "info");
    }
    if (D.factures[f.id] && D.factures[f.id].statut !== "Comptabilisée" && f.nature !== "DV") P.facPoster(D.factures[f.id]);
    return true;
  };
  // aperçu plein écran des factures d'une liste (même rendu que l'impression, avec la facture normalisée), précédent / suivant
  P.facApercu = (ids, i = 0) => U.apercu(ids, i, id => { const f = d().factures[id]; if (!f) return null; let html = ""; P.facImprimer(f, { apercu: h => { html = h; } });
      return { titre: NATURE[f.nature || "FAC"] + " " + (f.num || "brouillon") + (window.EMECEF && EMECEF.normalisee(f) ? " · normalisée" : ""), html }; },
    [["Imprimer", id => P.facImprimer(d().factures[id])], ["Enregistrer en PDF", id => { const f = d().factures[id]; return U.enregistrerBlob(ENVOI.facPDF(f), (NATURE[f.nature || "FAC"] + " " + (f.num || "brouillon")).replace(/[^\w\- ]+/g, "_") + ".pdf"); }]]);
  P.facImprimer = (f, opt = {}) => {
    const D = d(); const t = E.facTotaux(D, f); const ti = D.tiers[f.tiers] || {}; const pi = U.paysInfo(D.pays);
    const enDev = E.facEnDevise(D, f), fd = E.facDec(D, f), mU = { m: U.m }; const Um = x => E.fmt(x, fd); const devL = enDev ? f.devise : D.devise; const loc = enDev ? E.facLocal(D, f) : null;
    const titre = NATURE[f.nature || "FAC"] + (f.type === "A" ? " fournisseur" : "") + " " + (f.num || "");
    U.imprimer(titre, `<div class="grid2"><div class="box"><b>${f.type === "V" ? "Client" : "Fournisseur"}</b><br>${U.esc(ti.nom || "")}<br>${U.esc(ti.adresse || "")}<br>${ti.nif ? U.esc(pi[5] + " : " + ti.nif) : ""}<br>${U.esc(ti.tel || "")}</div><div class="box">Date : <b>${U.d(f.date)}</b><br>${f.nature === "DV" ? "Valable jusqu'au" : "Échéance"} : <b>${U.d(f.echeance)}</b><br>Objet : ${U.esc(f.objet || "")}</div></div>
      <table><thead><tr><th>Désignation</th><th class="r">Qté</th><th class="r">Prix unit. HT</th><th class="r">Rem.</th><th class="r">TVA</th><th class="r">Montant HT</th></tr></thead><tbody>${f.lignes.map(l => `<tr><td>${U.esc(l.des)}${window.EMECEF && EMECEF.normalisee(f) && !EMECEF.ligneTaxe(D, f, l) ? " (" + EMECEF.groupe(D, f, l) + ")" : ""}</td><td class="r">${E.fmt(E.num(l.qte), 2).replace(/,00$/, "")}</td><td class="r">${Um(E.num(l.pu))}</td><td class="r">${E.num(l.remise) ? E.num(l.remise) + " %" : ""}</td><td class="r">${(l.tva === "" || l.tva == null ? E.num(f.tvaDef) : E.num(l.tva))} %</td><td class="r">${Um(E.ligneHT(l, fd))}</td></tr>`).join("")}</tbody></table>
      <div style="display:flex;justify-content:flex-end;margin-top:10px"><table style="width:320px"><tr><td>Total HT</td><td class="r">${Um(t.ht)}</td></tr>${t.vent.filter(v => v.montant).map(v => `<tr><td>TVA ${v.taux} %</td><td class="r">${Um(v.montant)}</td></tr>`).join("")}<tr><td>Total TTC</td><td class="r">${Um(t.ttc)}</td></tr>${t.aib ? `<tr><td>AIB ${Math.abs(E.num(f.aib))} % ${t.aib < 0 ? "(retenu)" : ""}</td><td class="r">${Um(t.aib)}</td></tr>` : ""}<tr class="tot"><td>Net à payer</td><td class="r">${Um(t.net)} ${U.esc(devL)}</td></tr></table></div>
      ${enDev ? `<p class="mut" style="text-align:right;margin-top:6px">Contre-valeur : ${U.m(loc.net)} ${U.esc(D.devise)} (1 ${U.esc(f.devise)} = ${E.fmt(E.facTaux(D, f), 6).replace(/[.,]?0+$/, "")} ${U.esc(D.devise)})</p>` : ""}
      ${f.notes ? `<p class="box" style="margin-top:14px">${U.esc(f.notes).replace(/\n/g, "<br>")}</p>` : ""}${window.EMECEF ? EMECEF.blocImpression(f) : ""}`, { sous: f.nature === "DV" ? "Devis" : "", apercu: opt.apercu });
  };

  // ================= RÈGLEMENTS =================
  P.reg = { render(host) {
    const D = d(); const rows = S.vals("reglements").filter(r => E.dansExo(D, r.date, S.consultation)).map(r => ({ ...r, tnom: (D.tiers[r.tiers] || {}).nom || r.tiers, fnum: (D.factures[r.facture] || {}).num || (r.imputations || []).map(x => x.num).join(", "), pnum: (D.pieces[r.piece] || {}).num || "", pt: P.estPointe(D, r.piece) ? "Pointé" : "Non pointé" }));
    host.innerHTML = A.entete("Règlements", "Encaissements et décaissements · chaque règlement génère son écriture", [U.btn("+ Encaissement", "pri", "enc"), U.btn("+ Décaissement", "pri", "dec"), U.btn("Modifier", "sec", "edit"), U.btn("Reçu", "sec", "print"), U.btn("Envoyer le reçu", "sec", "sendr"), U.btn("Supprimer", "dan", "del")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "reglements", rows, sort: 0, dir: -1, chips: [{ t: "Tous" }, { t: "Encaissements", f: r => r.sens === "Encaissement" }, { t: "Décaissements", f: r => r.sens === "Décaissement" }, { t: "Acomptes (sans facture)", f: r => !r.facture && !(r.imputations || []).length }],
      cols: [{ k: "date", t: "Date", f: r => U.d(r.date) }, { k: "sens", t: "Sens" }, { k: "tnom", t: "Tiers" }, { k: "fnum", t: "Facture", mono: 1 }, { k: "mode", t: "Mode" }, { k: "montant", t: "Montant", al: "r", f: r => U.m(r.montant) }, { k: "lib", t: "Libellé" }, { k: "pnum", t: "Pièce", mono: 1 }, { k: "pt", t: "Banque", al: "c", f: r => U.pill(r.pt) }],
      onOpen: id => P.regForm(null, id) });
    host.querySelector(".tbtns").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "enc") return P.regForm("Encaissement"); if (a === "dec") return P.regForm("Décaissement");
      const id = T.one(); if (!id) throw new Error("Sélectionnez un règlement."); const r = D.reglements[id];
      if (a === "edit") return P.regForm(null, id);
      if (a === "sendr") return ENVOI.envoyer("recu", r);
      if (a === "print") { const t = D.tiers[r.tiers] || {}; U.imprimer(r.sens === "Encaissement" ? "Reçu de paiement" : "Bon de décaissement", `<div class="box"><p>${r.sens === "Encaissement" ? "Reçu de" : "Payé à"} : <b>${U.esc(t.nom || "")}</b></p><p>La somme de : <b>${U.m(r.montant)} ${U.esc(D.devise)}</b></p><p>Mode : ${U.esc(r.mode)} ${r.ref ? "· Réf. " + U.esc(r.ref) : ""}</p><p>Date : ${U.d(r.date)}</p><p>Objet : ${U.esc(r.lib || "")} ${r.facture && D.factures[r.facture] ? "· Facture " + U.esc(D.factures[r.facture].num) : ""}</p></div><p style="margin-top:40px">Signature</p>`); }
      if (a === "del") { if (!(await U.confirm("Supprimer ce règlement et son écriture ?", "Supprimer", true))) return; const pc = D.pieces[r.piece]; if (pc && E.verrou(D) && pc.date <= E.verrou(D)) throw new Error("Période clôturée."); if (P.estPointe(D, r.piece)) throw new Error("Règlement pointé en banque : dépointez-le d'abord."); if (pc) { P.delettrerPiece(D, pc); S.del("pieces", pc.id); } S.del("reglements", id); A.refresh(); }
    });
  } };
  P.estPointe = (D, pid) => !!pid && Object.values(D.releves || {}).some(r => !r._del && r.ligne && r.ligne.startsWith(pid + ":"));
  // retire le lettrage des lignes d'une pièce et de leurs contreparties (règlement supprimé ou modifié : la facture redevient due)
  P.delettrerPiece = (D, pc) => {
    const codes = new Set(pc.lignes.filter(l => l.lettre).map(l => l.compte + "|" + l.lettre)); if (!codes.size) return;
    for (const p of S.vals("pieces")) if (p.lignes.some(l => l.lettre && codes.has(l.compte + "|" + l.lettre))) { const n = JSON.parse(JSON.stringify(p)); n.lignes.forEach(l => { if (l.lettre && codes.has(l.compte + "|" + l.lettre)) l.lettre = ""; }); S.put("pieces", n, { silent: true }); }
  };
  // lettre une pièce avec tous ses règlements dès qu'ils la soldent exactement (en une ou plusieurs fois)
  P.lettrerPoste = (D, tiers, y) => {
    const src = D.pieces[y.pid], li = src && !src._del && src.lignes[y.i]; if (!li || li.lettre) return false;
    const L = [[y.pid, y.i]];
    for (const r of S.vals("reglements")) { if (r.tiers !== tiers) continue; const pc = D.pieces[r.piece]; if (!pc || pc._del) continue;
      if (r.facture) { if (r.facture === y.facture) pc.lignes.forEach((l, i) => { if (l.tiers === tiers) L.push([pc.id, i]); }); }
      else (r.imputations || []).forEach((x, k) => { if ((y.facture && x.facture === y.facture) || (x.pid === y.pid && x.i === y.i)) L.push([pc.id, k + (r.sens === "Encaissement" ? 1 : 0)]); }); }
    const ls = L.map(([p, i]) => D.pieces[p].lignes[i]); if (L.length < 2 || ls.some(l => !l || l.lettre || l.compte !== li.compte) || Math.abs(ls.reduce((s, l) => s + E.num(l.d) - E.num(l.c), 0)) >= 0.005) return false;
    const code = P.prochaineLettre(D); const maj = {}; for (const [p, i] of L) (maj[p] = maj[p] || JSON.parse(JSON.stringify(D.pieces[p]))).lignes[i].lettre = code;
    for (const p in maj) S.put("pieces", maj[p], { silent: true }); return true;
  };
  // Régler un tiers depuis son solde : toutes ses pièces ouvertes (factures, écritures saisies ou scannées, à-nouveaux),
  // en une fois ou en partie ; chaque pièce soldée est lettrée avec sa ligne de règlement.
  P.regler = async (id, opt = {}) => {
    const D = d(); const t = D.tiers[id]; if (!t || t._del) throw new Error("Tiers introuvable.");
    const O = E.postesOuverts(D, id);
    if (!O.postes.length) throw new Error(t.nom + " : le compte est soldé, il n'y a rien à régler.");
    const enc = O.sens === "Encaissement"; const dec = E.dec(D); const L = O.postes; const auj = dateDefaut();
    const retard = p => p.echeance && p.echeance < auj;
    const ligne = (p, i) => `<tr><td class="c">${p.devise ? "" : `<input type="checkbox" data-ck="${i}" checked aria-label="Régler ${U.esc(p.num)}">`}</td><td>${U.d(p.date)}</td><td class="mono">${U.esc(p.num)}</td><td class="ell">${U.esc(p.lib)}</td><td class="${retard(p) ? "neg" : ""}">${U.d(p.echeance)}</td><td class="r">${U.m(p.reste)}</td><td class="r">${p.devise ? U.btn("Régler en " + p.devise, "sec sm", "dev" + i) : `<input class="num" data-mt="${i}" inputmode="decimal" style="width:120px;text-align:right" value="${E.fmt(p.reste, dec)}" aria-label="Montant réglé sur ${U.esc(p.num)}">`}</td></tr>`;
    const total0 = E.round(L.reduce((s, p) => s + (p.devise ? 0 : p.reste), 0), 2);
    const lire = md => L.map((p, i) => { const c = md.querySelector(`[data-ck="${i}"]`); return c && c.checked ? E.round(E.num(md.querySelector(`[data-mt="${i}"]`).value), 2) : 0; });
    const recap = md => { const tot = E.round(lire(md).reduce((a, b) => a + b, 0), 2), m = E.round(E.num(md.querySelector("[name=montant]").value), 2), ac = E.round(m - tot, 2);
      md.querySelector("#rgrec").innerHTML = `Reste dû après ce règlement : <b>${U.m(E.round(Math.abs(O.solde) - m, 2))}</b>${ac > 0.004 ? ` · dont <b>${U.m(ac)}</b> en acompte, au-delà des pièces cochées` : ""}`; };
    let fait = null;
    const v = await U.modal({ title: (enc ? "Encaisser : " : "Payer : ") + t.nom, sub: (enc ? "Vous doit " : "Vous lui devez ") + U.m(Math.abs(O.solde)) + " " + D.devise + " · " + L.length + " pièce(s) à régler", w: 900, confirmClose: false, ok: enc ? "Enregistrer l'encaissement" : "Enregistrer le paiement",
      fields: [{ k: "montant", l: enc ? "Montant reçu" : "Montant payé", t: "num", v: opt.montant || E.fmt(total0, dec), req: 1, w: "q" }, { k: "date", l: "Date", t: "date", v: auj, req: 1, w: "q" }, { k: "mode", l: "Mode", t: "sel", o: ["Virement", "Chèque", "Espèces", "Mobile Money", "Carte"], v: "Virement", w: "q" }, { k: "ref", l: "Référence", v: "", w: "q", ph: "n° chèque, transaction…" },
        { k: "compteTreso", l: "Compte de trésorerie", t: "sel", o: comptesTreso(), v: E.liaison(D, 7), w: "half" }, { k: "lib", l: "Libellé (facultatif)", v: "", w: "half" }],
      after: `<div class="tcard" style="overflow:auto;margin-top:12px;max-height:340px"><table class="t"><thead><tr><th class="c"><input type="checkbox" id="rgall" checked aria-label="Tout cocher"></th><th>Date</th><th>Pièce</th><th>Libellé</th><th>Échéance</th><th class="r">Reste dû</th><th class="r">Réglé</th></tr></thead><tbody>${L.map(ligne).join("")}</tbody></table></div><p class="sm" id="rgrec"></p>`,
      onOpen: md => {
        const mt = md.querySelector("[name=montant]");
        const repartir = () => { const R = E.repartirReglement(L, mt.value); L.forEach((p, i) => { if (p.devise) return; md.querySelector(`[data-ck="${i}"]`).checked = R.parts[i] > 0; md.querySelector(`[data-mt="${i}"]`).value = R.parts[i] ? E.fmt(R.parts[i], dec) : ""; }); recap(md); };
        const totaliser = () => { mt.value = E.fmt(lire(md).reduce((a, b) => a + b, 0), dec); recap(md); };
        md.addEventListener("input", e => { if (e.target.name === "montant") repartir(); else if (e.target.dataset.mt) { const i = e.target.dataset.mt; md.querySelector(`[data-ck="${i}"]`).checked = E.num(e.target.value) > 0; totaliser(); } });
        md.addEventListener("change", e => { const i = e.target.dataset.ck;
          if (i != null) { md.querySelector(`[data-mt="${i}"]`).value = e.target.checked ? E.fmt(L[i].reste, dec) : ""; totaliser(); }
          if (e.target.id === "rgall") { L.forEach((p, j) => { if (p.devise) return; md.querySelector(`[data-ck="${j}"]`).checked = e.target.checked; md.querySelector(`[data-mt="${j}"]`).value = e.target.checked ? E.fmt(p.reste, dec) : ""; }); totaliser(); }
          if (e.target.name === "mode") md.querySelector("[name=compteTreso]").value = e.target.value === "Espèces" ? E.liaison(D, 8) : E.liaison(D, 7); });
        if (opt.montant) repartir(); else recap(md);
      },
      onAction: async (a, md, close) => { if (a.startsWith("dev")) { close(null); await P.regForm(O.sens, null, D.factures[L[+a.slice(3)].facture]); } },
      onSave: (x, _a, md) => {
        if (!E.validIso(x.date)) return "Date invalide.";
        const m = E.round(E.num(x.montant), 2); if (!(m > 0)) return "Indiquez le montant réglé.";
        const parts = lire(md); for (let i = 0; i < L.length; i++) { if (parts[i] < 0) return "Montant négatif sur " + L[i].num + "."; if (parts[i] > L[i].reste + 0.004) return "Le montant réglé sur " + L[i].num + " dépasse son reste dû (" + U.m(L[i].reste) + ")."; }
        const imp = L.map((p, i) => ({ pid: p.pid, i: p.i, facture: p.facture, compte: p.compte, num: p.num, montant: parts[i] })).filter(y => y.montant > 0);
        const tot = E.round(imp.reduce((s, y) => s + y.montant, 0), 2); if (tot > m + 0.004) return "Les pièces cochées totalisent " + U.m(tot) + ", plus que le montant réglé (" + U.m(m) + ").";
        const r = { sens: O.sens, date: x.date, tiers: id, facture: "", imputations: imp, mode: x.mode, compteTreso: x.compteTreso, ref: x.ref, montant: m, lib: x.lib || "Règlement " + (imp.length ? imp.slice(0, 3).map(y => y.num).join(", ") + (imp.length > 3 ? "… (" + imp.length + " pièces)" : "") : t.nom) };
        const ecr = E.regEcriture(D, r); const err = E.verifierPiece(D, ecr); if (err.length) return err[0];
        const saved = S.put("reglements", r); const pc = S.posterAuto(ecr, { type: "Règlement", id: saved.id, num: imp.length === 1 ? imp[0].num : "" });
        S.put("reglements", { ...D.reglements[saved.id], piece: pc.id }, { silent: true });
        for (const y of imp) P.lettrerPoste(D, id, y);
        fait = { pc, n: imp.length }; return true;
      } });
    if (v && fait) { U.toast((enc ? "Encaissement" : "Paiement") + " enregistré (pièce " + fait.pc.num + ", " + fait.n + " pièce(s) réglée(s))."); setTimeout(A.refresh, 10); }
    return v;
  };
  P.regForm = async (sens, id, fac) => {
    const D = d(); const old = id ? D.reglements[id] : null; sens = old ? old.sens : sens;
    if (old && (old.imputations || []).length) throw new Error("Ce règlement solde " + old.imputations.length + " pièce(s) : pour le corriger, supprimez-le puis enregistrez-le à nouveau (les pièces redeviennent dues).");
    const tType = (fac ? (fac.type === "V" ? "Client" : "Fournisseur") : (sens === "Encaissement" ? "Client" : "Fournisseur"));
    const r = old ? { ...old } : { sens, date: dateDefaut(), tiers: fac ? fac.tiers : "", facture: fac ? fac.id : "", mode: "Virement", compteTreso: E.liaison(D, 7), montant: fac ? E.facReste(D, fac) : "", lib: fac ? "Règlement " + fac.num : "", ref: "" };
    if (!old && E.facEnDevise(D, fac)) { r.montantDev = E.facReste(D, fac); r.taux = E.facTaux(D, fac); r.montant = E.round(r.montantDev * r.taux, E.dec(D)); }
    // facture en devise : montant dans la devise + taux du jour ; le montant en monnaie du dossier est calculé
    const devHtml = () => `<div id="regdev" class="fg" style="margin-top:10px;display:none"><div class="f q"><label id="rdl">Montant en devise</label><input name="montantDev" class="num" value="${r.montantDev ?? ""}"></div><div class="f q"><label id="rtl">Taux du jour</label><input name="tauxJ" class="num" value="${r.taux ?? ""}"></div><div class="f full"><small id="rdi" class="mut"></small></div></div>`;
    const majDev = md => { const f = D.factures[md.querySelector("[name=facture]").value]; const z = md.querySelector("#regdev"); const en = E.facEnDevise(D, f); z.style.display = en ? "" : "none"; const mt = md.querySelector("[name=montant]"); mt.readOnly = en; if (!en) return;
      md.querySelector("#rdl").textContent = "Montant en " + f.devise; md.querySelector("#rtl").textContent = "Taux du jour (1 " + f.devise + " = … " + D.devise + ")";
      const md_ = E.num(md.querySelector("[name=montantDev]").value), tx = E.num(md.querySelector("[name=tauxJ]").value); mt.value = md_ && tx ? E.round(md_ * tx, E.dec(D)) : "";
      const ec = md_ && tx ? E.round((tx - E.facTaux(D, f)) * md_ * (f.type === "V" ? 1 : -1) * (f.nature === "AV" ? -1 : 1), E.dec(D)) : 0;
      md.querySelector("#rdi").textContent = "Facture au taux de " + E.facTaux(D, f) + " · reste " + E.fmt(E.facReste(D, f) + (old && old.facture === f.id ? E.regDev(D, old) : 0), E.decDevise(f.devise)) + " " + f.devise + (ec ? " · " + (ec > 0 ? "gain" : "perte") + " de change estimé : " + U.m(Math.abs(ec)) : ""); };
    const facOpts = t => [{ v: "", t: "— Aucune (acompte) —" }, ...S.vals("factures").filter(f => f.tiers === t && f.nature !== "DV" && f.statut === "Comptabilisée" && (E.facReste(D, f) > 0.005 || f.id === r.facture)).map(f => ({ v: f.id, t: f.num + " · reste " + (E.facEnDevise(D, f) ? E.fmt(E.facReste(D, f), E.decDevise(f.devise)) + " " + f.devise : U.m(E.facReste(D, f))) }))];
    const optsTiers = () => [{ v: "", t: "— Choisir —" }, ...S.vals("tiers").filter(t => t.type === tType || t.type === "Autre" || t.type === "Salarié" || t.type === "Organisme" || t.id === r.tiers).map(t => ({ v: t.id, t: t.nom + " (" + t.type + ")" }))];
    const fields = () => [{ k: "tiers", l: "Tiers", t: "sel", o: optsTiers(), v: r.tiers, req: 1, w: "full", add: { label: "Créer", create: () => P.tiersForm(null, { type: tType, keepParent: true }), options: optsTiers } },
      { k: "facture", l: "Facture à régler", t: "sel", o: facOpts(r.tiers), v: r.facture, w: "full" }, { k: "date", l: "Date", t: "date", v: r.date, req: 1 }, { k: "mode", l: "Mode", t: "sel", o: ["Virement", "Chèque", "Espèces", "Mobile Money", "Carte"], v: r.mode },
      { k: "compteTreso", l: "Compte de trésorerie", t: "sel", o: comptesTreso(), v: r.compteTreso, add: { label: "Créer un compte", create: () => P.compteForm(null, { prefixe: "5", keepParent: true }), options: comptesTreso } }, { k: "ref", l: "Référence (n° chèque, transaction…)", v: r.ref }, { k: "montant", l: "Montant", t: "num", v: r.montant, req: 1 }, { k: "lib", l: "Libellé", v: r.lib }];
    const lienPostes = md => { const z = md.querySelector("#regpostes"); if (!z) return; const O = !old && r.tiers && !fac ? E.postesOuverts(D, r.tiers) : null; const n = O && O.sens === sens ? O.postes.length : 0; z.innerHTML = n ? `${n} pièce(s) à régler pour ${U.m(Math.abs(O.solde))} (factures, écritures et reports à nouveau). ${U.btn("Choisir les pièces à régler", "sec sm", "postes")}` : ""; };
    await U.modal({ title: (old ? "Modifier l'" : "Nouvel ") + (sens === "Encaissement" ? "encaissement" : "décaissement"), sub: "L'écriture de trésorerie est générée automatiquement", w: 720, fields: fields(), after: `<div id="regpostes" class="sm" style="margin-top:10px"></div>` + devHtml(),
      onAction: async (a, md, close) => { if (a === "postes") { close(null); await P.regler(r.tiers); } },
      onOpen: md => { majDev(md); lienPostes(md); md.addEventListener("change", e => { if (e.target.name === "tiers") setTimeout(() => lienPostes(md), 0); }); md.addEventListener("input", e => { if (["montantDev", "tauxJ"].includes(e.target.name)) majDev(md); }); md.addEventListener("change", e => { if (e.target.name === "facture") { const f = D.factures[e.target.value]; if (E.facEnDevise(D, f)) { md.querySelector("[name=montantDev]").value = E.facReste(D, f); md.querySelector("[name=tauxJ]").value = md.querySelector("[name=tauxJ]").value || E.facTaux(D, f); } setTimeout(() => majDev(md), 0); } }); md.addEventListener("change", e => { if (e.target.name === "tiers") { r.tiers = e.target.value; md.querySelector("[name=facture]").innerHTML = facOpts(r.tiers).map(o => `<option value="${o.v}">${U.esc(o.t)}</option>`).join(""); } if (e.target.name === "facture" && e.target.value) { const f = D.factures[e.target.value]; md.querySelector("[name=montant]").value = E.facReste(D, f); if (!md.querySelector("[name=lib]").value) md.querySelector("[name=lib]").value = "Règlement " + f.num; } if (e.target.name === "mode") { md.querySelector("[name=compteTreso]").value = e.target.value === "Espèces" ? E.liaison(D, 8) : E.liaison(D, 7); } }); },
      onSave: v => {
        if (!E.validIso(v.date)) return "Date invalide.";
        const fdv = v.facture && D.factures[v.facture];
        if (E.facEnDevise(D, fdv)) { // règlement d'une facture en devise
          const md_ = E.num(v.montantDev), tx = E.num(v.tauxJ); if (!(md_ > 0)) return "Montant en " + fdv.devise + " invalide."; if (!(tx > 0)) return "Taux du jour invalide.";
          const resteD = E.facReste(D, fdv) + (old && old.facture === fdv.id ? E.regDev(D, old) : 0); if (md_ > resteD + 0.005) return "Le montant dépasse le reste dû (" + E.fmt(resteD, E.decDevise(fdv.devise)) + " " + fdv.devise + ").";
          v.montant = E.round(md_ * tx, E.dec(D)); r.montantDev = md_; r.taux = tx;
        } else { delete r.montantDev; delete r.taux; }
        delete v.montantDev; delete v.tauxJ;
        const m = E.num(v.montant); if (!(m > 0)) return "Montant invalide.";
        if (v.facture && !E.facEnDevise(D, fdv)) { const f = D.factures[v.facture]; const reste = E.facReste(D, f) + (old && old.facture === v.facture ? E.num(old.montant) : 0); if (m > reste + 0.005) return "Le montant dépasse le reste dû de la facture (" + U.m(reste) + "). Saisissez l'excédent comme acompte séparé."; }
        if (old && P.estPointe(D, old.piece)) return "Règlement pointé en banque : dépointez-le avant de le modifier.";
        Object.assign(r, v, { montant: m, sens });
        const ecr = E.regEcriture(D, r); ecr.lignes.forEach(l => { if (l.compte === r.compteTreso) return; }); const err = E.verifierPiece(D, ecr); if (err.length) return err[0];
        const poste = r.facture ? E.postesOuverts(D, r.tiers).postes.find(p => p.facture === r.facture) : null;
        if (old && old.piece && D.pieces[old.piece]) { P.delettrerPiece(D, D.pieces[old.piece]); S.del("pieces", old.piece); }
        const saved = S.put("reglements", r); const pc = S.posterAuto(ecr, { type: "Règlement", id: saved.id, num: (D.factures[r.facture] || {}).num || "" });
        S.put("reglements", { ...D.reglements[saved.id], piece: pc.id }, { silent: true });
        if (poste) P.lettrerPoste(D, r.tiers, poste);
        U.toast("Règlement enregistré (pièce " + pc.num + ")."); setTimeout(A.refresh, 10); return true;
      } });
  };

  // ================= BANQUE ET POINTAGE =================
  // balance âgée des clients (C) ou des fournisseurs (F), depuis la comptabilité (factures saisies ou issues de la facturation)
  // balance âgée : une seule, dans Éditions (js/editions.js, calcul E.balanceAgee)
  P.balanceAgee = (sens) => P.ouvrirEdition("agee", { tiers: sens === "F" ? "Fournisseur" : "Client" });
  // prévision de trésorerie sur six mois, avec des mouvements prévus saisis à la main (loyer, emprunt, investissement…)
  P.previsionTreso = async () => {
    const D = d(); const date = E.today() > D.exoFin ? D.exoFin : E.today(); const extra = (D.prevTreso || []).slice();
    const corps = () => { const R = E.previsionTresorerie(D, date, 6, extra);
      return `<table class="t"><thead><tr><th>Mois</th><th class="r">Trésorerie début</th><th class="r">Encaissements clients</th><th class="r">Paiements fournisseurs</th><th class="r">Impôts et cotisations</th><th class="r">Autres prévus</th><th class="r">Trésorerie fin</th></tr></thead><tbody>${R.mois.map(r => `<tr><td>${E.fdate(r.mois + "-01").slice(3)}</td><td class="r">${U.m(r.debut)}</td><td class="r">${U.m(r.clients)}</td><td class="r">${U.m(-r.fournisseurs)}</td><td class="r">${U.m(-r.fiscal)}</td><td class="r">${U.m(r.autres)}</td><td class="r ${r.fin < 0 ? "neg" : ""}"><b>${U.m(r.fin)}</b></td></tr>`).join("")}</tbody></table>
        ${R.tension ? `<div class="banner warn" style="margin-top:10px">Trésorerie négative prévue en ${E.fdate(R.tension.mois + "-01").slice(3)} (${U.m(R.tension.fin)}) : relancez les clients en retard, négociez un délai ou un découvert.</div>` : ""}
        <div class="ch2" style="margin-top:12px">Mouvements prévus</div><table class="t"><tbody>${extra.map((x, i) => `<tr><td>${U.d(x.date)}</td><td>${U.esc(x.lib || "")}</td><td class="r">${U.m(x.montant)}</td><td class="r"><button class="b ghost sm" data-rmx="${i}">Retirer</button></td></tr>`).join("") || `<tr><td class="mut">Aucun. Ajoutez un loyer, une échéance d'emprunt, un investissement (montant négatif pour une sortie).</td></tr>`}</tbody></table>
        <p class="mut sm">Départ : trésorerie au ${U.d(date)} (banques, caisses, moins concours bancaires). Clients et fournisseurs : encours à leur échéance, les retards étant attendus le premier mois. Impôts et cotisations : dettes fiscales et sociales et TVA du mois, payées le mois suivant.</p>`; };
    const v = await U.modal({ title: "Prévision de trésorerie", w: 1000, html: `<div id="pvz">${corps()}</div>`, fields: [{ k: "date", l: "Date", t: "date", v: date, w: "q" }, { k: "lib", l: "Libellé", w: "half" }, { k: "montant", l: "Montant (− pour une sortie)", t: "num", w: "q" }],
      btns: [["Fermer", "sec", "cancel"], ["Ajouter le mouvement", "pri", "ok"]],
      onChange: (k, x, md) => { if (k === "" && !md._pv) { md._pv = 1; md.addEventListener("click", e => { const b = e.target.closest("[data-rmx]"); if (b) { extra.splice(+b.dataset.rmx, 1); S.setMeta({ prevTreso: extra.slice() }); md.querySelector("#pvz").innerHTML = corps(); } }); } },
      onSave: x => { if (!x.date || !E.num(x.montant)) return "Indiquez la date et le montant."; extra.push({ date: x.date, lib: x.lib, montant: E.num(x.montant) }); S.setMeta({ prevTreso: extra.slice() }); document.querySelector("#pvz").innerHTML = corps(); ["lib", "montant"].forEach(k => document.querySelector(".modal [name=" + k + "]").value = ""); return false; } });
  };
  P.bnq = { render(host) {
    const D = d(); const comptes = comptesTreso(); P._bnq = P._bnq || { compte: E.liaison(D, 7) }; const st = P._bnq; const d2 = P.periode("bnq").d2;
    const R = E.rapprochement(D, st.compte, d2);
    host.innerHTML = A.entete("Banque et pointage", "Compte " + U.esc(st.compte) + " · " + U.esc(E.libCompte(D, st.compte)), `<select id="bcpt" class="inl">${comptes.map(c => `<option value="${c.v}" ${c.v === st.compte ? "selected" : ""}>${U.esc(c.t)}</option>`).join("")}</select><div class="per"><label>Au <input type="date" data-per="d2" value="${d2}"></label></div>`) +
      `<div class="tbtns left">${U.btn("Importer un relevé", "pri", "imp")}${U.btn("Rapprochements enregistrés", "sec", "rapp")}${U.btn("Photographier un relevé", "sec", "photo")}${U.btn("+ Ligne de relevé", "sec", "addr")}${U.btn("Pointage automatique", "sec", "auto")}${U.btn("Pointer la sélection", "sec", "pt")}${U.btn("Créer l'écriture manquante", "sec", "create")}${U.btn("Dépointer", "sec", "unpt")}${U.btn("Supprimer la ligne de relevé", "dan", "delr")}${U.btn("Solde initial du relevé", "ghost", "si")}${U.btn("Prévision de trésorerie", "ghost", "prev")}</div>
      <div class="g2e"><div><div class="ch2">Relevé bancaire</div><div id="t1"></div></div><div><div class="ch2">Écritures comptables non pointées</div><div id="t2"></div>
      <div class="card recap"><div class="ch">État de rapprochement au ${U.d(d2)}</div><dl><dt>Solde du relevé</dt><dd>${U.m(R.soldeReleve)}</dd><dt>Solde comptable</dt><dd>${U.m(R.soldeCompta)}</dd><dt>Relevé non pointé</dt><dd>${U.m(R.relNP.reduce((s, r) => s + E.num(r.credit) - E.num(r.debit), 0))}</dd><dt>Écritures non pointées</dt><dd>${U.m(R.nonPointees.reduce((s, l) => s + l.d - l.c, 0))}</dd><dt><b>Écart inexpliqué</b></dt><dd class="${Math.abs(R.ecart) > 0.005 ? "r" : "g"}">${U.m(R.ecart)}</dd></dl>${U.btn("Imprimer l'état de rapprochement", "sec sm", "printr")}</div></div></div>`;
    const t1 = U.table(host.querySelector("#t1"), { titre: "releve", rows: R.releve.map(r => ({ ...r, st: r.ligne ? "Pointé" : "Non pointé" })), sort: 0, pageSize: 100, multi: true, search: false,
      cols: [{ k: "date", t: "Date", f: r => U.d(r.date) }, { k: "lib", t: "Libellé banque" }, { k: "debit", t: "Débit", al: "r", f: r => U.mz(r.debit) }, { k: "credit", t: "Crédit", al: "r", f: r => U.mz(r.credit) }, { k: "st", t: "État", al: "c", f: r => U.pill(r.st) }], empty: "Aucune ligne : importez un relevé." });
    const t2 = U.table(host.querySelector("#t2"), { titre: "non_pointees", rows: R.nonPointees.map(l => ({ id: l.pid + ":" + l.i, ...l })), sort: 0, pageSize: 100, multi: true, search: false,
      cols: [{ k: "date", t: "Date", f: r => U.d(r.date) }, { k: "num", t: "Pièce", mono: 1 }, { k: "lib", t: "Libellé" }, { k: "d", t: "Débit", al: "r", f: r => U.mz(r.d) }, { k: "c", t: "Crédit", al: "r", f: r => U.mz(r.c) }], empty: "Toutes les écritures sont pointées." });
    host.querySelector("#bcpt").onchange = e => { st.compte = e.target.value; A.route(); };
    P.bindPeriode(host, "bnq", () => A.route());
    host.querySelector(".tbtns.left").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "prev") return P.previsionTreso();
      if (a === "rapp") { location.hash = "#/rap"; return; }
      if (a === "imp") return P.bnq.importer(st.compte);
      if (a === "photo") { const F = await P.bnq.choisir("image/*", true); if (F.length) return P.bnq.importerPhoto(st.compte, F); return; }
      if (a === "si") { const v = await U.modal({ title: "Solde initial du relevé", sub: "Solde du relevé bancaire avant la première ligne importée", fields: [{ k: "s", l: "Solde initial (créditeur = positif)", t: "num", v: E.num((D.soldesReleve || {})[st.compte]), w: "full" }], w: 460 }); if (v) { S.setMeta({ soldesReleve: { ...(D.soldesReleve || {}), [st.compte]: E.num(v.s) } }); A.route(); } }
      if (a === "addr") { const v = await U.modal({ title: "Ligne de relevé", fields: [{ k: "date", l: "Date", t: "date", v: dateDefaut(), req: 1 }, { k: "lib", l: "Libellé", req: 1 }, { k: "debit", l: "Débit (sortie)", t: "num" }, { k: "credit", l: "Crédit (entrée)", t: "num" }], w: 560 }); if (v) { S.put("releves", { compte: st.compte, date: v.date, lib: v.lib, debit: E.num(v.debit), credit: E.num(v.credit), ligne: "" }); A.route(); } }
      if (a === "auto") { let n = 0; const used = new Set(); const np = R.nonPointees.slice(); for (const r of R.relNP) { const m = E.num(r.credit) - E.num(r.debit); const k = np.findIndex(l => !used.has(l.pid + ":" + l.i) && Math.abs((l.d - l.c) - m) < 0.005 && Math.abs(E.days(l.date, r.date)) <= 5); if (k >= 0) { const l = np[k]; used.add(l.pid + ":" + l.i); S.put("releves", { ...r, ligne: l.pid + ":" + l.i }, { silent: true }); n++; } } U.toast(n + " ligne(s) pointée(s) automatiquement (montant identique, date ± 5 jours)."); A.route(); }
      if (a === "pt") { const r1 = t1.sel(), l2 = t2.sel(); if (r1.length !== 1 || l2.length !== 1) throw new Error("Cochez une ligne de relevé et une écriture."); const r = D.releves[r1[0]]; if (r.ligne) throw new Error("Ligne de relevé déjà pointée."); const l = R.nonPointees.find(x => x.pid + ":" + x.i === l2[0]); if (Math.abs((l.d - l.c) - (E.num(r.credit) - E.num(r.debit))) > 0.005 && !(await U.confirm("Les montants diffèrent. Pointer quand même ?"))) return; S.put("releves", { ...r, ligne: l2[0] }); A.route(); }
      if (a === "unpt") { const r1 = t1.sel(); if (!r1.length) throw new Error("Cochez les lignes de relevé à dépointer."); r1.forEach(id => S.put("releves", { ...D.releves[id], ligne: "" })); A.route(); }
      if (a === "delr") { const r1 = t1.sel(); if (!r1.length) throw new Error("Cochez les lignes de relevé."); if (!(await U.confirm(r1.length + " ligne(s) de relevé seront supprimées.", "Supprimer", true))) return; r1.forEach(id => S.del("releves", id)); A.route(); }
      if (a === "create") { const r1 = t1.sel(); if (r1.length !== 1) throw new Error("Cochez une ligne de relevé non pointée."); const r = D.releves[r1[0]]; if (r.ligne) throw new Error("Ligne déjà pointée."); const m = E.num(r.credit) - E.num(r.debit);
        const v = await U.modal({ title: "Créer l'écriture manquante", sub: U.d(r.date) + " · " + r.lib + " · " + U.m(m), fields: [{ k: "contre", l: "Compte de contrepartie", t: "compte", req: 1, v: m < 0 ? "631" : "", h: "ex. 631 frais bancaires, 6711 intérêts, 411 client…" }, { k: "lib", l: "Libellé", v: r.lib }], w: 560 }); if (!v) return;
        if (!(E.compteValide(D, v.contre) || S.creerSousCompte(v.contre))) throw new Error("Compte inconnu."); const ecr = { jrn: E.journalTreso(D, st.compte), date: r.date, lib: v.lib, lignes: m > 0 ? [{ compte: st.compte, d: m, c: 0, lib: v.lib }, { compte: v.contre, d: 0, c: m, lib: v.lib }] : [{ compte: v.contre, d: -m, c: 0, lib: v.lib }, { compte: st.compte, d: 0, c: -m, lib: v.lib }] };
        const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(err[0]); const pc = S.enregistrerPiece({ ...ecr, origine: { type: "Rapprochement", num: r.ref || "" } }, S.STATUT_AUTO); const i = pc.lignes.findIndex(l => l.compte === st.compte); S.put("releves", { ...r, ligne: pc.id + ":" + i }); U.toast("Écriture " + pc.num + " créée en brouillon et pointée : validez-la dans Comptabilité › Brouillons."); A.route(); }
    });
    host.querySelector("[data-act=printr]").onclick = () => U.imprimer("État de rapprochement bancaire", `<p>Compte ${U.esc(st.compte)} · ${U.esc(E.libCompte(D, st.compte))} · au ${U.d(d2)}</p><table><tr><td>Solde du relevé</td><td class="r">${U.m(R.soldeReleve)}</td></tr><tr><td>Solde comptable</td><td class="r">${U.m(R.soldeCompta)}</td></tr><tr class="tot"><td>Écart inexpliqué</td><td class="r">${U.m(R.ecart)}</td></tr></table><h2>Écritures non pointées</h2><table><thead><tr><th>Date</th><th>Pièce</th><th>Libellé</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${R.nonPointees.map(l => `<tr><td>${U.d(l.date)}</td><td>${U.esc(l.num)}</td><td>${U.esc(l.lib)}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td></tr>`).join("")}</tbody></table><h2>Lignes du relevé non pointées</h2><table><thead><tr><th>Date</th><th>Libellé</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${R.relNP.map(r => `<tr><td>${U.d(r.date)}</td><td>${U.esc(r.lib)}</td><td class="r">${U.mz(r.debit)}</td><td class="r">${U.mz(r.credit)}</td></tr>`).join("")}</tbody></table>`);
  },
  choisir: (accept, appareil) => new Promise(res => { const i = document.createElement("input"); i.type = "file"; i.accept = accept; if (appareil && window.NATIF && NATIF.estNatif && NATIF.estNatif()) i.setAttribute("capture", "environment"); else i.multiple = true; i.onchange = () => res([...i.files]); i.addEventListener("cancel", () => res([])); i.click(); }),
  // relevé en photo ou PDF scanné : lecture en ligne, vérification des soldes, correction à l'écran, puis même import que les autres formats
  async importerPhoto(compte, F) {
    const D = d(); F = F.slice().sort((a, b) => (a.name || "").localeCompare(b.name || "", "fr", { numeric: true })); U.toast("Lecture du relevé (" + F.length + " page" + (F.length > 1 ? "s" : "") + ")…", "info");
    const R = await RELEVE_PHOTO.lire(D, F, (n, t) => { if (t > 1 && n < t) U.toast("Page " + n + " sur " + t + " lue.", "info"); }); if (S.cur !== D) throw new Error("L'entreprise ouverte a changé pendant la lecture : recommencez l'import.");
    const ligne = (l, i) => `<tr data-l="${i}"${l.doutes.length ? ' style="background:#fffbeb"' : ""}><td><input class="cell" type="date" data-c="date" value="${U.esc(l.date)}" aria-label="Date"></td><td><input class="cell w" data-c="lib" value="${U.esc(l.lib)}" aria-label="Libellé">${l.doutes.length ? `<br><small style="color:#92400e">${U.esc(l.doutes.join(" ; "))}</small>` : ""}</td><td><input class="cell r" data-c="debit" value="${l.debit || ""}" aria-label="Débit"></td><td><input class="cell r" data-c="credit" value="${l.credit || ""}" aria-label="Crédit"></td><td><button type="button" class="xbtn" data-ret="${i}" title="Retirer la ligne">✕</button></td></tr>`;
    const soldes = () => R.ecartSoldes ? `<div class="banner warn">Solde de départ + opérations − solde final = ${U.m(R.ecartSoldes)}. Une ligne est mal lue ou une page manque.</div>` : R.soldeInitial != null && R.soldeFinal != null ? `<div class="banner ok">Les opérations retrouvent les soldes du relevé.</div>` : `<div class="banner info">Soldes non lus : comparez le total avec le relevé.</div>`;
    const lire = md => { md.querySelectorAll("tr[data-l]").forEach(tr => { const l = R.lignes[+tr.dataset.l]; for (const c of ["date", "lib"]) l[c] = tr.querySelector(`[data-c=${c}]`).value.trim(); for (const c of ["debit", "credit"]) l[c] = Math.abs(E.num(tr.querySelector(`[data-c=${c}]`).value)); }); RELEVE_PHOTO.controler(R); };
    const v = await U.modal({ title: "Vérifier le relevé lu", sub: R.lignes.length + " opération(s)" + (R.nbDoutes ? " · " + R.nbDoutes + " à vérifier, en jaune" : ""), w: 940, ok: "Continuer", html: `<div id="rpz">${soldes()}</div>${R.corriges ? `<p class="mut sm">${R.corriges} sens débit / crédit corrigé(s) grâce au solde.</p>` : ""}<div class="tscroll" style="max-height:52vh;margin-top:8px"><table class="t ed"><thead><tr><th style="width:150px">Date</th><th>Libellé</th><th class="r" style="width:130px">Débit (sortie)</th><th class="r" style="width:130px">Crédit (entrée)</th><th></th></tr></thead><tbody>${R.lignes.map(ligne).join("")}</tbody></table></div>`,
      onOpen: md => { md.querySelector("tbody").addEventListener("click", e => { const b = e.target.closest("[data-ret]"); if (!b) return; lire(md); R.lignes[+b.dataset.ret].retiree = true; b.closest("tr").remove(); const G = R.lignes; R.lignes = G.filter(l => !l.retiree); RELEVE_PHOTO.controler(R); md.querySelector("#rpz").innerHTML = soldes(); R.lignes = G; }); md.querySelector("tbody").addEventListener("change", () => { lire(md); const G = R.lignes; R.lignes = G.filter(l => !l.retiree); RELEVE_PHOTO.controler(R); md.querySelector("#rpz").innerHTML = soldes(); R.lignes = G; }); },
      onSave: () => { const G = R.lignes.filter(l => !l.retiree); const x = G.find(l => !/^\d{4}-\d{2}-\d{2}$/.test(l.date) || (!l.debit && !l.credit) || (l.debit && l.credit)); if (!G.length) return "Aucune opération à importer."; if (x) return "Ligne « " + (x.lib || "sans libellé") + " » : il faut une date, et un débit ou un crédit."; return true; } });
    if (!v) return; R.lignes = R.lignes.filter(l => !l.retiree).map(l => ({ date: l.date, lib: l.lib || "Opération", debit: l.debit, credit: l.credit, ref: l.ref })); R.ecartSoldes = RELEVE_PHOTO.controler({ ...R, lignes: R.lignes.map(l => ({ ...l, doutes: [] })) }).ecartSoldes; return P.bnq.importerFormat(compte, { nom: F.length > 1 ? F.length + " photos" : F[0].name || "Photo" }, R);
  },
  async importer(compte) {
    const L = window.LECTEURS;
    if (!L) { const f = await U.lireFichier(window.RELEVES ? RELEVES.accept : ".csv,.txt"); if (!f) return; const R = window.RELEVES && RELEVES.lire(f.texte, f.nom); if (R) return P.bnq.importerFormat(compte, f, R); return P.bnq.importerTableau(compte, f.nom, "CSV", L ? null : f.texte.replace(/^\uFEFF/, "").split(/\r?\n/).filter(x => x.trim()).map(l => l.split(/[;\t]/))); }
    const F = await P.bnq.choisir(L.accept + ",image/*"); if (!F.length) return; const img = x => /^image\//.test(x.type) || /\.(jpe?g|png|webp|heic)$/i.test(x.name);
    if (F.every(img) || F.length > 1) { if (!F.every(x => img(x) || /\.pdf$/i.test(x.name))) throw new Error("Choisissez un seul fichier, ou plusieurs photos du même relevé."); return P.bnq.importerPhoto(compte, F); }
    const f = { nom: F[0].name, buf: await F[0].arrayBuffer() };
    let res; try { res = await L.lire(f.buf, f.nom); } catch (ex) { if (/\.pdf$/i.test(f.nom) && /ne contient pas de texte|Aucune opération/.test(ex.message)) return P.bnq.importerPhoto(compte, F); throw new Error(ex.message || "Fichier illisible."); }
    if (res.type === "releve") { const R = RELEVES.lire(res.texte, f.nom); if (R) return P.bnq.importerFormat(compte, { nom: f.nom, texte: res.texte }, R); }
    return P.bnq.importerTableau(compte, f.nom, res.type, res.rows, res.pages);
  },
  // relevé sous forme de tableau (Excel, OpenDocument, PDF, HTML, CSV) : en-tête détecté, colonnes à confirmer
  async importerTableau(compte, nom, type, rows0, pages) {
    const L = window.LECTEURS; const txt = c => String(c == null ? "" : c).trim();
    const rows1 = (rows0 || []).map(r => (r || []).map(txt)).filter(r => r.some(Boolean)); if (rows1.length < 2) throw new Error("Aucune donnée trouvée dans ce fichier.");
    const lc = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const dateDe = c => { if (L && /^\d{5}(\.\d+)?$/.test(c) && +c > 20000 && +c < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(+c) * 86400000).toISOString().slice(0, 10); return (L && L.date(c)) || E.pdate(c) || ""; };
    const mt = c => { if (c === "") return 0; const v = L ? L.montant(c) : E.num(c); return v == null || isNaN(v) ? NaN : v; };
    // ligne d'en-tête : parmi les 40 premières, celle qui contient « date » et au moins deux autres titres
    let h = rows1.slice(0, 40).findIndex(r => r.some(c => /^date/.test(lc(c))) && r.filter(c => c && !dateDe(c) && isNaN(mt(c))).length >= 2);
    const sansTitre = h < 0; if (sansTitre) h = -1;
    const nc = Math.max(...rows1.map(r => r.length));
    const head = Array.from({ length: nc }, (_, i) => (!sansTitre && rows1[h][i]) || "Colonne " + (i + 1));
    const rows = rows1.slice(h + 1);
    const guess = (re, sauf) => { const i = head.findIndex((x, k) => re.test(lc(x)) && !(sauf || []).includes(k)); return i < 0 ? "" : String(i); };
    let gd = guess(/^date( op| d.?op|$| comptable| de l.?op)/); if (gd === "") gd = guess(/date/, [head.findIndex(x => /valeur/.test(lc(x)))]);
    if (gd === "" && sansTitre) { const i = head.findIndex((_, k) => rows.slice(0, 10).filter(r => dateDe(r[k] || "")).length >= 3); gd = i < 0 ? "" : String(i); }
    const opts = [{ v: "", t: "—" }, ...head.map((x, i) => ({ v: String(i), t: x }))];
    const cs = guess(/^(solde|balance)/);
    const v = await U.modal({ title: "Importer un relevé bancaire", sub: nom + " · " + type + (pages ? " · " + pages + " page(s)" : "") + " · " + rows.length + " ligne(s)", w: 860,
      fields: [{ k: "cd", l: "Colonne Date", t: "sel", o: opts, v: gd, w: "q" }, { k: "cl", l: "Colonne Libellé", t: "sel", o: opts, v: guess(/lib|desc|operation|detail|narration|motif|nature/), w: "q" }, { k: "cdb", l: "Colonne Débit", t: "sel", o: opts, v: guess(/d[e]bit|retrait|sortie|paiement|withdraw/), w: "q" }, { k: "ccr", l: "Colonne Crédit", t: "sel", o: opts, v: guess(/cr[e]dit|d[e]p[o]t|versement|entree|encaissement|deposit/), w: "q" },
        { k: "cm", l: "ou Colonne Montant (signé)", t: "sel", o: opts, v: guess(/montant|amount|somme/), w: "half", h: "Utilisée si débit/crédit ne sont pas renseignés" }, { k: "cs", l: "Colonne Solde (contrôle)", t: "sel", o: opts, v: cs, w: "half", h: "Facultatif : vérifie que chaque ligne est cohérente avec le solde" }],
      after: `${type === "PDF" ? `<div class="banner info">Relevé PDF lu : vérifiez l'aperçu (dates, débits, crédits) avant d'importer.</div>` : ""}<div class="ch2">Aperçu</div><div class="tscroll" style="max-height:260px"><table class="t"><thead><tr>${head.map(x => `<th>${U.esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 8).map(r => `<tr>${head.map((_, i) => { const c = r[i] || ""; return /^\d{4}-\d{2}-\d{2}$/.test(c) ? `<td>${U.d(c)}</td>` : /^-?\d+(\.\d+)?$/.test(c) && c.length > 2 ? `<td class="r">${U.m(+c)}</td>` : `<td>${U.esc(c)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`, ok: "Importer",
      onSave: x => x.cd === "" ? "Choisissez la colonne Date." : (x.cdb === "" && x.ccr === "" && x.cm === "") ? "Choisissez la colonne Débit/Crédit ou Montant." : true });
    if (!v) return;
    const exist = {}; for (const r of S.vals("releves").filter(r => r.compte === compte)) { const k = r.date + "|" + E.num(r.debit) + "|" + E.num(r.credit); exist[k] = (exist[k] || 0) + 1; }
    let n = 0, dbl = 0, bad = 0, incoh = 0, prec = null; const lus = [];
    for (const r of rows) {
      const date = dateDe(r[+v.cd] || ""); if (!date) { if (r.filter(Boolean).length > 1) bad++; continue; }
      let deb = v.cdb !== "" ? Math.abs(mt(r[+v.cdb] || "")) : 0, cre = v.ccr !== "" ? Math.abs(mt(r[+v.ccr] || "")) : 0;
      if (isNaN(deb)) deb = 0; if (isNaN(cre)) cre = 0;
      if (!deb && !cre && v.cm !== "") { const m = mt(r[+v.cm] || ""); if (m < 0) deb = -m; else if (m > 0) cre = m; }
      if (!deb && !cre) { bad++; continue; }
      if (v.cs !== "") { const so = mt(r[+v.cs] || ""); if (!isNaN(so) && r[+v.cs]) { if (prec != null && Math.abs(prec - deb + cre - so) > 0.5) incoh++; prec = so; } }
      lus.push({ date, lib: v.cl !== "" ? r[+v.cl] || "" : "", debit: Math.round(deb * 100) / 100, credit: Math.round(cre * 100) / 100 });
    }
    for (const l of lus) { const k = l.date + "|" + l.debit + "|" + l.credit; if (exist[k] > 0) { exist[k]--; dbl++; continue; } S.put("releves", { compte, ...l, ref: "", ligne: "" }, { silent: true }); n++; }
    const tD = lus.reduce((a, l) => a + l.debit, 0), tC = lus.reduce((a, l) => a + l.credit, 0);
    U.alert("Import du relevé", `<p>${n} ligne(s) importée(s)${lus.length ? ` · débits ${U.m(tD)} · crédits ${U.m(tC)}` : ""}.</p>${dbl ? `<p>${dbl} doublon(s) déjà importé(s), ignoré(s).</p>` : ""}${bad ? `<p class="err">${bad} ligne(s) sans date ou sans montant ignorée(s) (totaux, reports…).</p>` : ""}${incoh ? `<p class="err">${incoh} ligne(s) incohérente(s) avec la colonne solde : vérifiez les colonnes Débit et Crédit.</p>` : ""}<p class="mut sm">Lancez ensuite « Pointage automatique ».</p>`); A.route();
  },
  // relevé électronique (OFX, QIF, MT940, CAMT.053) : aperçu, contrôle des soldes, import sans doublon
  async importerFormat(compte, f, R) {
    const D = d(); if (!R.lignes.length) throw new Error("Aucune opération trouvée dans ce relevé " + R.format + ".");
    const dejaL = S.vals("releves").filter(r => r.compte === compte);
    // doublon : même référence bancaire, ou même date et même montant déjà présents (en comptant les occurrences :
    // deux paiements identiques le même jour restent deux lignes), quel que soit le format du premier import
    const refs = new Set(dejaL.map(r => r.ref).filter(Boolean)); const k = l => l.date + "|" + E.num(l.debit) + "|" + E.num(l.credit);
    const dispo = {}; for (const r of dejaL) dispo[k(r)] = (dispo[k(r)] || 0) + 1;
    const neuves = R.lignes.filter(l => { if (l.ref && refs.has(l.ref)) { if (dispo[k(l)]) dispo[k(l)]--; return false; } if (dispo[k(l)] > 0) { dispo[k(l)]--; return false; } return true; });
    const tD = R.lignes.reduce((a, l) => a + l.debit, 0), tC = R.lignes.reduce((a, l) => a + l.credit, 0);
    const html = `<dl class="dl2"><dt>Format</dt><dd>${R.format}</dd>${R.compte ? `<dt>Compte bancaire</dt><dd class="mono">${U.esc(R.compte)}</dd>` : ""}<dt>Période</dt><dd>${U.d(R.dateDebut)} – ${U.d(R.dateFin)}</dd>
      <dt>Opérations</dt><dd>${R.lignes.length} (${neuves.length} nouvelle(s)${R.lignes.length - neuves.length ? ", " + (R.lignes.length - neuves.length) + " déjà importée(s)" : ""})</dd><dt>Total débits / crédits</dt><dd>${U.m(tD)} / ${U.m(tC)}</dd>
      ${R.soldeInitial != null ? `<dt>Solde initial</dt><dd>${U.m(R.soldeInitial)}</dd>` : ""}${R.soldeFinal != null ? `<dt>Solde final</dt><dd>${U.m(R.soldeFinal)}</dd>` : ""}</dl>
      ${R.ecartSoldes ? `<div class="banner warn">Le relevé n'est pas cohérent : solde initial + opérations − solde final = ${U.m(R.ecartSoldes)}. Vérifiez que le fichier est complet.</div>` : R.soldeFinal != null && R.soldeInitial != null ? `<div class="banner ok">Soldes cohérents.</div>` : ""}
      ${R.devise && R.devise !== D.devise ? `<div class="banner warn">Relevé en ${U.esc(R.devise)} alors que le dossier est en ${U.esc(D.devise)} : les montants sont importés tels quels.</div>` : ""}
      ${!neuves.length ? `<p class="mut" style="margin-top:10px">Toutes les opérations de ce relevé sont déjà importées : rien à ajouter.</p>` : ""}<div class="tscroll" style="max-height:240px;margin-top:10px;${neuves.length ? "" : "display:none"}"><table class="t"><thead><tr><th>Date</th><th>Libellé</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${neuves.slice(0, 50).map(l => `<tr><td>${U.d(l.date)}</td><td>${U.esc(l.lib)}</td><td class="r">${U.mz(l.debit)}</td><td class="r">${U.mz(l.credit)}</td></tr>`).join("")}${neuves.length > 50 ? `<tr><td colspan="4" class="mut">… ${neuves.length - 50} autre(s)</td></tr>` : ""}</tbody></table></div>`;
    const proposerSI = R.soldeInitial != null && !dejaL.length;
    const v = await U.modal({ title: "Importer un relevé " + R.format, sub: f.nom, w: 820, html, fields: proposerSI ? [{ k: "si", l: "Reprendre le solde initial du relevé (" + U.m(R.soldeInitial) + ") comme solde de départ du rapprochement", t: "chk", v: true, w: "full" }] : null, ok: neuves.length ? "Importer " + neuves.length + " opération(s)" : "Fermer" });
    if (!v || !neuves.length) return;
    for (const l of neuves) S.put("releves", { compte, date: l.date, lib: l.lib, debit: l.debit, credit: l.credit, ref: l.ref || "", ligne: "" }, { silent: true });
    if (proposerSI && v.si) S.setMeta({ soldesReleve: { ...(D.soldesReleve || {}), [compte]: R.soldeInitial } });
    U.toast(neuves.length + " opération(s) importée(s). Lancez « Pointage automatique »."); A.route();
  } };

  // ================= STOCK =================
  P.stk = { render(host) {
    const D = d(); const tab = P._stkTab || 0;
    const arts = S.vals("articles").map(a => { const s = E.stockEtat(D, a.id); const al = a.service ? "Service" : s.qte <= 0 ? "Rupture" : E.num(a.seuil) > 0 && s.qte <= E.num(a.seuil) ? "Sous le seuil" : "Disponible"; return { ...a, qte: s.qte, cmup: s.cmup, valeur: s.valeur, al }; });
    const valeur = arts.reduce((s, a) => s + a.valeur, 0);
    host.innerHTML = A.entete("Articles et stock", "Fiches articles, mouvements, valorisation au coût moyen unitaire pondéré (CMUP)", "") + `<div class="tabs"><button class="${tab === 0 ? "on" : ""}" data-tab="0">Articles (${arts.length})</button><button class="${tab === 1 ? "on" : ""}" data-tab="1">Mouvements</button></div>` +
      `<div class="kpis"><div class="card kpi"><small>Valeur du stock</small><b>${U.m(valeur)}</b><span>${arts.filter(a => !a.service).length} article(s)</span></div><div class="card kpi"><small>Sous le seuil</small><b class="o">${arts.filter(a => a.al === "Sous le seuil").length}</b><span>à réapprovisionner</span></div><div class="card kpi"><small>En rupture</small><b class="r">${arts.filter(a => a.al === "Rupture").length}</b><span>stock nul</span></div><div class="card kpi"><small>Compte de stock</small><b>${U.m(E.solde(D, [E.liaison(D, 14).slice(0, 2)], D.exoFin))}</b><span>solde comptable ${U.esc(E.liaison(D, 14).slice(0, 2))}</span></div></div>`;
    if (tab === 0) {
      host.insertAdjacentHTML("beforeend", `<div class="tbtns left">${U.btn("+ Nouvel article", "pri", "new")}${U.btn("Modifier", "sec", "edit")}${U.btn("+ Mouvement", "sec", "mvt")}${window.COMMERCE ? "" : U.btn("Inventaire (ajuster)", "sec", "inv")}${window.COMMERCE ? U.btn("Unités et tarifs", "sec", "tar") : ""}${U.btn("Comptabiliser la variation de stock", "sec", "var")}${U.btn("Fiche de stock", "sec", "fiche")}${U.btn("Supprimer", "dan", "del")}</div><div class="cbzone"><input class="cbchamp" placeholder="Code-barres : scannez ou saisissez, puis Entrée" aria-label="Code-barres" autocomplete="off"><button class="b sec sm" data-cb>Appareil photo</button></div><div id="tb"></div>`);
      const champ = host.querySelector(".cbchamp"); champ.onkeydown = e => { if (e.key === "Enter" && champ.value.trim()) { e.preventDefault(); const c = champ.value; champ.value = ""; A.action(() => P.stk.code(c)); } };
      host.querySelector("[data-cb]").onclick = () => A.action(async () => { const c = await CODEBARRE.camera(); if (c) return P.stk.code(c); });
      CODEBARRE.ecoute(host, c => A.action(() => P.stk.code(c))); // 3.41.1 : lecteur utilisé sans cliquer dans le champ
      const T = U.table(host.querySelector("#tb"), { titre: "articles", rows: arts, cols: [{ k: "code", t: "Code", mono: 1 }, { k: "des", t: "Désignation" }, { k: "codeBarres", t: "Code-barres", mono: 1 }, { k: "unite", t: "Unité" }, { k: "qte", t: "En stock", al: "r", f: r => r.service ? "" : E.fmt(r.qte, 2).replace(/,00$/, "") }, { k: "cmup", t: "CMUP", al: "r", f: r => U.m(r.cmup) }, { k: "valeur", t: "Valeur", al: "r", f: r => U.m(r.valeur) }, { k: "prix", t: "Prix de vente", al: "r", f: r => U.mz(r.prix) }, { k: "seuil", t: "Seuil", al: "r" }, { k: "al", t: "Alerte", al: "c", f: r => U.pill(r.al) }].filter(c => !(window.COMMERCE && !COMMERCE.voitCouts() && ["cmup", "valeur"].includes(c.k))), onOpen: id => P.artForm(id), foot: rs => ["", "Total", "", "", "", "", U.m(rs.reduce((s, r) => s + r.valeur, 0)), "", "", ""] });
      host.querySelector(".tbtns.left").onclick = e => A.action(async () => {
        const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
        if (a === "new") return P.artForm(); if (a === "var") return P.stk.variation();
        const id = T.one(); if (!id) throw new Error("Sélectionnez un article.");
        if (a === "edit") return P.artForm(id); if (a === "tar") return P.artTarifs(id); if (a === "mvt") return P.mvtForm(null, id); if (a === "inv") return P.mvtForm(null, id, true);
        if (a === "fiche") { const ar = D.articles[id]; const mv = S.vals("mouvements").filter(m => m.article === id).sort((x, y) => x.date < y.date ? -1 : 1); let q = 0; U.imprimer("Fiche de stock " + ar.code, `<p>${U.esc(ar.des)} · unité : ${U.esc(ar.unite || "")}</p><table><thead><tr><th>Date</th><th>Type</th><th>Référence</th><th class="r">Quantité</th><th class="r">Coût unit.</th><th class="r">Stock</th></tr></thead><tbody>${mv.map(m => { q += m.type === "Sortie" ? -E.num(m.qte) : E.num(m.qte); return `<tr><td>${U.d(m.date)}</td><td>${m.type}</td><td>${U.esc(m.ref || "")}</td><td class="r">${E.fmt(m.qte, 2)}</td><td class="r">${U.m(m.cout)}</td><td class="r">${E.fmt(q, 2)}</td></tr>`; }).join("")}</tbody></table>`); }
        if (a === "del") { if (S.vals("mouvements").some(m => m.article === id)) throw new Error("Article mouvementé : impossible de le supprimer."); if (await U.confirm("Supprimer l'article ?", "Supprimer", true)) { S.del("articles", id); A.route(); } }
      });
    } else {
      const mv = S.vals("mouvements").filter(m => E.dansExo(D, m.date, S.consultation)).map(m => ({ ...m, art: (D.articles[m.article] || {}).code + " · " + ((D.articles[m.article] || {}).des || ""), val: E.num(m.qte) * E.num(m.cout), fiscal: window.COMMERCE && COMMERCE.etatFiscalSortie ? COMMERCE.etatFiscalSortie(m, D) : "" }));
      host.insertAdjacentHTML("beforeend", `<div class="tbtns left">${U.btn("+ Mouvement", "pri", "new")}${U.btn("Modifier", "sec", "edit")}${U.btn("Supprimer", "dan", "del")}</div><div id="tb"></div>`);
      const T = U.table(host.querySelector("#tb"), { titre: "mouvements", rows: mv, sort: 0, dir: -1, chips: [{ t: "Tous" }, { t: "Entrées", f: r => r.type === "Entrée" }, { t: "Sorties", f: r => r.type === "Sortie" }, { t: "Ajustements", f: r => r.type === "Ajustement" }, ...(window.COMMERCE ? [{ t: "Sorties de ventes non normalisées", f: r => /^non normalisée/.test(r.fiscal) }, { t: "Sorties de ventes normalisées", f: r => r.fiscal === "normalisée" }] : [])], cols: [{ k: "date", t: "Date", f: r => U.d(r.date) }, ...(window.COMMERCE ? [{ k: "depot", t: "Magasin", f: r => U.esc(COMMERCE.nomDepot(COMMERCE.depotDe(r))) }] : []), { k: "art", t: "Article" }, { k: "type", t: "Type", f: r => U.esc(r.type + (r.transfert ? " (transfert)" : "") + (r.lot ? " · lot " + r.lot : "")) }, { k: "qte", t: "Quantité", al: "r", f: r => E.fmt(r.qte, 2).replace(/,00$/, "") }, { k: "cout", t: "Coût unitaire", al: "r", f: r => U.m(r.cout) }, { k: "val", t: "Valeur", al: "r", f: r => U.m(r.val) }, { k: "ref", t: "Référence" }, ...(window.COMMERCE ? [{ k: "fiscal", t: "Vente", f: r => r.fiscal ? `<span class="pill ${/^non/.test(r.fiscal) ? "warn" : "ok"}">${U.esc(r.fiscal)}</span>` : "" }] : []), { k: "lot", t: "Lot" }, { k: "peremption", t: "Péremption", f: r => U.d(r.peremption) }], onOpen: id => P.mvtForm(id) });
      host.querySelector(".tbtns.left").onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (a === "new") return P.mvtForm(); const id = T.one(); if (!id) throw new Error("Sélectionnez un mouvement."); const m = D.mouvements[id]; if (m.origine) throw new Error("Mouvement généré par la facture " + ((D.factures[m.origine] || {}).num || "") + " : décomptabilisez la facture."); if (a === "edit") return P.mvtForm(id); if (a === "del" && m.type !== "Sortie" && E.num(m.qte) > 0 && E.stockDisponible(D, m.article, m.date) < E.num(m.qte) - 1e-9) throw new Error("Impossible : des unités de cette entrée sont déjà sorties, le stock deviendrait négatif."); if (a === "del" && await U.confirm("Supprimer ce mouvement ?", "Supprimer", true)) { S.del("mouvements", id); A.route(); } });
    }
    host.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { P._stkTab = +b.dataset.tab; A.route(); });
  },
  // article scanné : entrée, sortie, inventaire ou fiche ; code inconnu : nouvel article ou article existant à compléter
  async code(c) {
    const D = d(); c = CODEBARRE.normal(c); const a = CODEBARRE.trouver(S.vals("articles"), c);
    if (!a) { if (A.lectureSeule()) throw new Error("Aucun article avec le code " + c + "."); if (await U.confirm("Aucun article n'a le code " + c + ". Créer l'article ?", "Créer l'article")) return P.artForm(null, { codeBarres: c }); return; }
    const s = E.stockEtat(D, a.id); let choix = null;
    await U.modal({ title: a.des, sub: a.code + (a.codeBarres ? " · " + a.codeBarres : ""), w: 480, html: `<div class="kpis" style="margin:0">${a.service ? "" : `<div class="card kpi"><small>En stock</small><b>${E.fmt(s.qte, 2).replace(/,00$/, "")} ${U.esc(a.unite || "")}</b></div>`}<div class="card kpi"><small>Prix de vente</small><b>${U.m(a.prix)}</b></div></div>`,
      btns: [["Fiche", "sec", "fiche"], ...(a.service || A.lectureSeule() ? [] : [["Inventaire", "sec", "inv"], ["Mouvement", "pri", "mvt"]])], confirmClose: false, onAction: (x, md, fermer) => { choix = x; fermer(null); } });
    if (choix === "fiche") return P.artForm(a.id); if (choix === "mvt") return P.mvtForm(null, a.id); if (choix === "inv") return P.mvtForm(null, a.id, true);
  },
  async variation() {
    const D = d(); const val = S.vals("articles").filter(a => !a.service).reduce((s, a) => s + E.stockEtat(D, a.id, D.exoFin).valeur, 0);
    const cs = E.liaison(D, 14), cv = E.liaison(D, 15); const sc = E.lignes(D, { brouillons: true }).filter(l => l.date <= D.exoFin && l.compte.startsWith(cs)).reduce((s, l) => s + l.d - l.c, 0); const diff = E.round(val - sc, E.dec(D));
    if (Math.abs(diff) < 0.005) return U.toast("Le compte de stock correspond déjà à la valeur d'inventaire (" + U.m(val) + ").");
    if (!(await U.confirm(`Valeur d'inventaire au ${U.d(D.exoFin)} : ${U.m(val)}. Solde du compte ${cs} : ${U.m(sc)}. Comptabiliser une variation de ${U.m(diff)} (${cs} / ${cv}) ?`))) return;
    const ecr = { jrn: E.jrnDefaut(D, "od"), date: D.exoFin, lib: "Variation de stock au " + U.d(D.exoFin), lignes: diff > 0 ? [{ compte: cs, d: diff, c: 0 }, { compte: cv, d: 0, c: diff }] : [{ compte: cv, d: -diff, c: 0 }, { compte: cs, d: 0, c: -diff }] };
    const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(err[0]); const pc = S.enregistrerPiece({ ...ecr, origine: { type: "Variation de stock", num: D.exoFin } }, S.STATUT_AUTO); U.toast("Variation de stock enregistrée en brouillon : " + pc.num + ". Validez-la dans Comptabilité › Brouillons."); A.route();
  } };
  // 3.39 : avoir : en choisissant la facture d'origine, tout se remplit (client ou fournisseur, devise, TVA, AIB, section, lignes)
  // ; les quantités déjà reprises par d'autres avoirs sur cette facture sont déduites
  P.remplirAvoir = (D, f, idOrig, md) => { const o = D.factures[idOrig]; if (!o) return;
    const deja = {}; S.vals("factures").filter(x => x.nature === "AV" && x.origine === o.id && x.id !== f.id && !x._del).forEach(x => (x.lignes || []).forEach(l => { const k = (l.article || "") + "|" + (l.des || "") + "|" + E.num(l.pu); deja[k] = (deja[k] || 0) + E.num(l.qte); }));
    const lignes = (o.lignes || []).map(l => { const c = JSON.parse(JSON.stringify(l)); const k = (l.article || "") + "|" + (l.des || "") + "|" + E.num(l.pu); const pris = Math.min(deja[k] || 0, E.num(l.qte)); if (pris) deja[k] -= pris; c.qte = E.round(E.num(l.qte) - pris, 6); delete c.br; delete c.brl; delete c.mvt; return c; }).filter(l => E.num(l.qte) > 0);
    const champs = { tiers: o.tiers, objet: "Avoir sur " + o.num + (o.objet ? " · " + o.objet : ""), devise: o.devise || D.devise, taux: o.devise && o.devise !== D.devise ? o.taux : "", tvaDef: E.num(o.tvaDef), aib: E.num(o.aib), section: o.section || "", projet: o.projet || "", lb: o.lb || "", refFour: "" };
    for (const [k, x] of Object.entries(champs)) { const el = md.querySelector(`[name="${k}"]`); if (!el || el.readOnly || el.disabled) continue; if (el.tagName === "SELECT" && x !== "" && ![...el.options].some(op => op.value === String(x))) el.insertAdjacentHTML("beforeend", `<option value="${U.esc(String(x))}">${U.esc(String(x))}</option>`); el.value = String(x); }
    for (const k of ["regimeException", "tvaNonDeductible"]) { const el = md.querySelector(`[name="${k}"]`); if (el) el.checked = !!o[k]; }
    Object.assign(f, { tiers: o.tiers, devise: champs.devise === D.devise ? "" : champs.devise, taux: champs.taux, tvaDef: champs.tvaDef, aib: champs.aib, section: champs.section, projet: champs.projet, regimeException: !!o.regimeException, tvaNonDeductible: !!o.tvaNonDeductible, lignes: lignes.length ? lignes : [{ article: "", des: "", qte: 1, pu: "", remise: 0, tva: "" }] });
    if (md._redessiner) md._redessiner(); const tv = md.querySelector("[name=tvaDef]"); if (tv) tv.dispatchEvent(new Event("change", { bubbles: true }));
    const st = md.querySelector("#stk"); if (st) st.textContent = lignes.length ? `Repris de ${o.num} : ${lignes.length} ligne(s). Ajustez les quantités si l'avoir est partiel.` : `Tout ${o.num} a déjà été repris par des avoirs.`;
  };
  P.artForm = async (id, opt = {}) => {
    const D = d(); const old = id ? D.articles[id] : null; const a = old ? { ...old } : { codeBarres: opt.codeBarres || "", code: "", des: "", unite: "pièce", uniteAchat: "", conversionAchat: 1, coutAchat: "", cout: "", prix: "", tva: "", seuil: "", cVente: "", cAchat: "", service: false };
    const conversion = E.conversionAchat(a), coutLot = a.coutAchat == null || a.coutAchat === "" ? E.num(a.cout) * conversion : E.num(a.coutAchat);
    let cree = null;
    await U.modal({ title: old ? "Article " + old.code : "Nouvel article", sub: "Coût par unité vendue, prix et marge brute calculés depuis le lot d'achat", w: 760,
      fields: [{ k: "code", l: "Code", v: a.code, ph: "Automatique si vide" }, { k: "unite", l: "Unité vendue / stockée", v: a.unite, ph: "ex. portion de 100 g" }, { k: "codeBarres", l: "Code-barres (EAN)", v: a.codeBarres || "", ph: "Scannez le code : la désignation, la marque et la catégorie se remplissent", w: "full", add: { label: "Scanner", create: () => CODEBARRE.camera() } }, { k: "des", l: "Désignation", v: a.des, req: 1, w: "full" },
        { k: "categorie", l: "Catégorie (rayon)", v: a.categorie || "", ph: "ex. Boissons, Épicerie" }, { k: "marque", l: "Marque", v: a.marque || "" },
        { k: "uniteAchat", l: "Unité d'achat en gros", v: a.uniteAchat || "", ph: "ex. kg, sac, carton" }, { k: "conversionAchat", l: "Unités vendues par unité d'achat", t: "num", v: conversion, req: 1, h: "Ex. 10 portions vendables dans 1 kg" },
        { k: "coutAchat", l: "Coût du lot d'achat", t: "num", v: coutLot, h: "Montant payé pour une unité d'achat en gros" }, { k: "coutUnitaire", l: "Coût d'achat par unité vendue (calculé)", t: "num", v: E.coutUnitaireAchat(a), ro: true },
        { k: "prix", l: "Prix de vente par unité vendue HT", t: "num", v: a.prix }, { k: "tva", l: "TVA % (vide = taux par défaut)", t: "num", v: a.tva }, { k: "seuil", l: "Seuil d'alerte (unités vendues)", t: "num", v: a.seuil },
        { k: "cAchat", l: "Compte d'achat (vide = " + E.liaison(D, 5) + ")", t: "compte", v: a.cAchat, add: { label: "Créer un compte", create: () => P.compteForm(null, { keepParent: true }) } },
        { k: "cVente", l: "Compte de vente (vide = " + E.liaison(D, 2) + ")", t: "compte", v: a.cVente, add: { label: "Créer un compte", create: () => P.compteForm(null, { keepParent: true }) } }, { k: "service", l: "Service (non stocké)", t: "chk", v: a.service }, { k: "surCommande", l: "Vendu sur commande quand le stock est vide (portail client)", t: "chk", v: !!a.surCommande }],
      after: `<div id="artean" class="banner info" hidden></div><div id="artmarge" class="banner info"></div>`,
      onOpen: md => {
        // 3.39 : code EAN scanné ou saisi : les informations trouvées remplissent le formulaire (sans écraser ce qui a été saisi)
        const zEan = md.querySelector("#artean"), auto = {}; let dernier = "";
        const lireEan = async () => { const cbx = md.querySelector("[name=codeBarres]"), c = CODEBARRE.normal(cbx.value); if (c && cbx.value.trim() !== c) cbx.value = c; if (!c || c === dernier || CODEBARRE.erreur(c) || !/^\d{8}$|^\d{12,14}$/.test(c)) return; dernier = c;
          const b = S.vals("articles").find(y => y.id !== id && CODEBARRE.normal(y.codeBarres) === c); zEan.hidden = false; zEan.className = "banner " + (b ? "warn" : "info");
          if (b) { zEan.textContent = "Ce code-barres est déjà celui de « " + b.des + " » (" + b.code + ")."; return; }
          zEan.textContent = "Recherche du code " + c + "…"; const r = await CODEBARRE.infos(c); if (CODEBARRE.normal(md.querySelector("[name=codeBarres]").value) !== c) return;
          const mettre = (k, x) => { const el = md.querySelector(`[name="${k}"]`); if (!el || !x) return false; if (el.value.trim() && el.value !== auto[k]) return false; el.value = x; auto[k] = x; el.dispatchEvent(new Event("input", { bubbles: true })); return true; };
          const pays = r.pays ? ` · code enregistré : ${U.esc(r.pays)}` : "";
          if (r.trouve) { mettre("des", r.des); mettre("categorie", r.categorie); mettre("marque", r.marque);
            zEan.innerHTML = `${r.image ? `<img src="${U.esc(r.image)}" alt="" style="height:44px;float:left;margin-right:10px;border-radius:6px">` : ""}<b>${U.esc(r.des)}</b> trouvé sur ${U.esc(r.source)}${r.categorie ? " · " + U.esc(r.categorie) : ""}${pays}.<br><span class="sm">Vérifiez la désignation, puis indiquez le coût d'achat et le prix de vente (les bases publiques ne donnent pas les prix).</span>`; }
          else zEan.innerHTML = (r.horsLigne || r.erreurReseau ? "Hors connexion : les informations du produit ne peuvent pas être cherchées. " : "Produit inconnu des bases publiques : saisissez sa désignation. ") + (pays ? pays.slice(3).replace(/^./, x => x.toUpperCase()) + "." : ""); };
        const cb = md.querySelector("[name=codeBarres]"); cb.addEventListener("change", lireEan); cb.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); lireEan(); } });
        let tEan = null; cb.addEventListener("input", () => { clearTimeout(tEan); if (CODEBARRE.estCode(cb.value)) tEan = setTimeout(lireEan, 300); }); // lecteur réglé sans touche Entrée
        if (!old && a.codeBarres) setTimeout(lireEan, 0); if (!old) setTimeout(() => cb.focus(), 50);
        const maj = () => {
          const ratio = E.num(md.querySelector("[name=conversionAchat]").value), lot = E.num(md.querySelector("[name=coutAchat]").value), prix = E.num(md.querySelector("[name=prix]").value);
          const m = E.margeArticle({ coutAchat: lot, conversionAchat: ratio, prix });
          md.querySelector("[name=coutUnitaire]").value = E.fmt(m.cout, E.dec(D));
          md.querySelector("#artmarge").textContent = ratio > 0 ? `Marge brute par unité vendue : ${U.m(m.marge)}${m.taux == null ? "" : " (" + E.fmt(m.taux, 1) + " % du prix de vente)"}. Le stock sera compté en « ${md.querySelector("[name=unite]").value || "unité vendue"} ».` : "Indiquez un nombre d'unités vendues supérieur à zéro.";
          md.querySelector("#artmarge").className = "banner " + (m.marge < 0 ? "warn" : "info");
        };
        md.addEventListener("input", maj); md.addEventListener("change", maj); maj();
      },
      onSave: v => {
        for (const k of ["cAchat", "cVente"]) if (v[k] && !(E.compteValide(D, v[k]) || S.creerSousCompte(v[k]))) return "Compte inconnu : " + v[k];
        v.codeBarres = CODEBARRE.normal(v.codeBarres); { const x = CODEBARRE.erreur(v.codeBarres); if (x) return x; const b = v.codeBarres && S.vals("articles").find(y => y.id !== id && CODEBARRE.normal(y.codeBarres) === v.codeBarres); if (b) return "Ce code-barres est déjà celui de « " + b.des + " »."; }
        const ratio = E.num(v.conversionAchat), lot = E.num(v.coutAchat);
        if (!(ratio > 0)) return "Le nombre d'unités vendues par unité d'achat doit être supérieur à zéro.";
        if (lot < 0 || E.num(v.prix) < 0 || E.num(v.seuil) < 0) return "Valeurs négatives interdites.";
        if (!v.code && old) v.code = old.code;
        if (!v.code) do v.code = S.prochainNumero("ART", "ART-", 4); while (S.vals("articles").some(x => x.code === v.code)); // code automatique : le premier libre
        if (S.vals("articles").some(x => x.code === v.code && x.id !== id)) return "Ce code existe déjà.";
        const record = S.put("articles", { ...a, ...v, conversionAchat: ratio, coutAchat: lot, cout: E.coutUnitaireAchat({ coutAchat: lot, conversionAchat: ratio }), prix: E.num(v.prix), seuil: E.num(v.seuil), tva: v.tva === "" ? "" : E.num(v.tva), uniteAchat: v.uniteAchat.trim() });
        cree = record.id; if (!opt.keepParent) setTimeout(A.route, 10); return true;
      } });
    return cree;
  };
  P.mvtForm = async (id, artId, inventaire) => {
    const D = d(); const old = id ? D.mouvements[id] : null; let arts = S.vals("articles").filter(a => !a.service);
    const artOptions = () => arts.map(a => ({ v: a.id, t: a.code + " · " + a.des }));
    const m = old ? { ...old } : { date: dateDefaut(), article: artId || (arts[0] || {}).id || "", type: inventaire ? "Ajustement" : "Entrée", qte: "", cout: artId ? E.coutUnitaireAchat(D.articles[artId]) : "", ref: "", lot: "", peremption: "" };
    if (inventaire && !m.article) throw new Error("Créez d'abord un article à inventorier.");
    let qteInv = null;
    if (inventaire) { const ar = D.articles[m.article]; const theo = x => E.stockEtat(D, m.article, x || m.date);
      const v = await U.modal({ title: "Inventaire · " + ar.code, w: 480, ok: "Ajuster", fields: [{ k: "date", l: "Date de l'inventaire", t: "date", v: m.date, req: 1 }, { k: "q", l: "Quantité comptée", t: "num", req: 1 }], after: `<p class="sm" id="invth"></p>`,
        onChange: (k, x, md) => { const dt = md.querySelector("[name=date]").value; md.querySelector("#invth").textContent = "Stock théorique au " + E.fdate(dt) + " : " + E.fmt(theo(dt).qte, 2); },
        onSave: x => !E.validIso(x.date) ? "Date invalide." : E.num(x.q) < 0 ? "Une quantité comptée ne peut pas être négative." : true }); if (!v) return;
      // l'écart se mesure au stock du jour compté : les mouvements postérieurs ne sont pas des écarts
      const s = theo(v.date); qteInv = E.round(E.num(v.q) - s.qte, 6); if (Math.abs(qteInv) < 1e-9) return U.toast("Aucun écart."); S.put("mouvements", { ...m, date: v.date, qte: qteInv, cout: s.cmup, ref: "Inventaire", _t: Date.now() }); U.toast("Écart d'inventaire enregistré : " + E.fmt(qteInv, 2)); return A.route(); }
    await U.modal({ title: old ? "Modifier le mouvement" : "Mouvement de stock", w: 700, fields: [...(old ? [] : [{ k: "cbmvt", l: "Code-barres : scannez l'article (ou choisissez-le dans la liste)", v: "", ph: "Scannez ici, puis indiquez la quantité", w: "full" }]), { k: "date", l: "Date", t: "date", v: m.date, req: 1 }, { k: "type", l: "Type", t: "sel", o: ["Entrée", "Sortie", "Ajustement"], v: m.type }, { k: "article", l: "Article", t: "sel", o: artOptions(), v: m.article, w: "full", req: 1, add: { label: "Créer", create: () => P.artForm(null, { keepParent: true }), options: artOptions } }, { k: "qte", l: "Quantité (en unité de stock)", t: "num", v: m.qte, req: 1 }, { k: "cout", l: "Coût d'achat par unité de stock", t: "num", v: m.cout }, { k: "ref", l: "Référence (bon, pièce…)", v: m.ref }, { k: "lot", l: "Lot (facultatif)", v: m.lot }, { k: "peremption", l: "Date de péremption", t: "date", v: m.peremption }],
      // 3.41.1 : entrée par scan : le code choisit l'article (code inconnu : l'article se crée depuis son code), puis la quantité
      onOpen: md => { const cb = md.querySelector("[name=cbmvt]"); if (!cb) return; const sel = md.querySelector("[name=article]"), qte = md.querySelector("[name=qte]");
        const dire = t => { let z = md.querySelector("#cbmvtmsg"); if (!z) { cb.insertAdjacentHTML("afterend", `<small class="mut" id="cbmvtmsg"></small>`); z = md.querySelector("#cbmvtmsg"); } z.textContent = t; };
        const lire = async () => { const c = CODEBARRE.normal(cb.value); if (!c) return; cb.value = "";
          let a = CODEBARRE.trouver(S.vals("articles"), c);
          if (!a) { if (!(await U.confirm("Aucun article n'a le code " + c + ". Créer l'article ?", "Créer l'article"))) return dire("Code inconnu : " + c + ".");
            const nid = await P.artForm(null, { codeBarres: c, keepParent: true }); a = nid && d().articles[nid]; if (!a) return; arts = S.vals("articles").filter(x => !x.service);
            if (sel && ![...sel.options].some(o => o.value === a.id)) sel.insertAdjacentHTML("beforeend", `<option value="${U.esc(a.id)}">${U.esc(a.code + " · " + a.des)}</option>`); }
          if (a.service) return dire("« " + a.des + " » est un service : il n'a pas de stock.");
          if (sel) { sel.value = a.id; sel.dispatchEvent(new Event("change", { bubbles: true })); }
          const cu = md.querySelector("[name=cout]"); if (cu && !cu.value) cu.value = E.coutUnitaireAchat(a) || "";
          dire(a.des + " choisi : indiquez la quantité."); if (qte) { qte.focus(); qte.select && qte.select(); } };
        cb.addEventListener("keydown", e => { if (e.key !== "Enter") return; e.preventDefault(); e.stopPropagation(); A.action(lire); });
        let t = null; cb.addEventListener("input", () => { clearTimeout(t); if (CODEBARRE.estCode(cb.value)) t = setTimeout(() => A.action(lire), 300); });
        setTimeout(() => cb.focus(), 50); },
      onSave: v => { delete v.cbmvt; const q = E.num(v.qte); if (!D.articles[v.article] || D.articles[v.article].service) return "Choisissez un article stocké."; if (!q || (v.type !== "Ajustement" && q < 0)) return "Quantité invalide."; if (!E.validIso(v.date)) return "Date invalide."; const sauf = old ? (x => x.id === old.id) : null;
        if (v.type === "Sortie") { const dispo = E.stockDisponible(D, v.article, v.date, sauf); if (q > dispo + 1e-9) return "Stock insuffisant au " + E.fdate(v.date) + " (disponible " + E.fmt(Math.max(0, dispo), 2) + ")."; v.cout = E.stockEtat(D, v.article, v.date).cmup; }
        if (old && old.type !== "Sortie") { const avant = E.stockDisponible(D, old.article, "0001-01-01"), tot = { ...D, mouvements: { ...D.mouvements, [old.id]: { ...old, ...v, qte: q } } }; if (avant >= -1e-9 && E.stockDisponible(tot, old.article, "0001-01-01") < -1e-9) return "Impossible : le stock deviendrait négatif, des unités de cette entrée sont déjà sorties."; }
        if (v.type === "Entrée" && E.num(v.cout) < 0) return "Coût négatif interdit."; S.put("mouvements", { ...m, ...v, qte: q, cout: E.num(v.cout), _t: m._t || Date.now() }); setTimeout(A.route, 10); return true; } });
  };

  // ================= PAIE =================
  P.pai = { render(host) {
    const D = d(); const tab = P._paiTab || 0;
    host.innerHTML = A.entete("Paie", "Employés, bulletins et barème de l'impôt sur salaires", "") + (D.baremeNote ? `<div class="banner info">L'ITS se calcule maintenant sur le salaire brut, sans retirer la CNSS, base arrondie au millier inférieur (CGI 2026, art. 122 et 514). Les bulletins déjà établis ne changent pas ; les prochains auront un impôt un peu plus élevé. ${U.btn("Compris", "ghost sm", "baremeok")}</div>` : "") + `<div class="tabs">${["Employés", "Bulletins de paie", "Barème de l'impôt"].map((t, i) => `<button class="${i === tab ? "on" : ""}" data-tab="${i}">${t}</button>`).join("")}</div>`;
    host.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { P._paiTab = +b.dataset.tab; A.route(); });
    { const bo = host.querySelector("[data-act=baremeok]"); if (bo) bo.onclick = () => { delete D.baremeNote; S.dirty = true; S.flush(); A.route(); }; }
    if (tab === 0) {
      host.insertAdjacentHTML("beforeend", `<div class="tbtns left">${U.btn("+ Nouvel employé", "pri", "new")}${U.btn("Modifier", "sec", "edit")}${U.btn("Générer son bulletin", "sec", "bul")}${U.btn("Supprimer", "dan", "del")}</div><div id="tb"></div>`);
      const T = U.table(host.querySelector("#tb"), { titre: "employes", rows: S.vals("employes"), cols: [{ k: "id", t: "Matricule", mono: 1 }, { k: "nom", t: "Nom" }, { k: "poste", t: "Poste" }, { k: "brut", t: "Brut mensuel", al: "r", f: r => U.m(r.brut) }, { k: "tauxSal", t: "Cot. sal. %", al: "r" }, { k: "tauxPat", t: "Cot. pat. %", al: "r" }, { k: "embauche", t: "Embauche", f: r => U.d(r.embauche) }, { k: "actif", t: "Statut", al: "c", f: r => U.pill(r.actif === false ? "Inactif" : "Actif") }], onOpen: id => P.empForm(id) });
      host.querySelector(".tbtns.left").onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (a === "new") return P.empForm(); const id = T.one(); if (!id) throw new Error("Sélectionnez un employé."); if (a === "edit") return P.empForm(id); if (a === "bul") { if (D.employes[id].actif === false) throw new Error("Cet employé est inactif."); await P.bulGenerer(id); P._paiTab = 1; return A.route(); } if (a === "del") { if (S.vals("bulletins").some(b => b.employe === id)) throw new Error("Employé avec bulletins : passez-le en inactif."); if (await U.confirm("Supprimer l'employé ?", "Supprimer", true)) { S.del("employes", id); S.del("tiers", id); A.route(); } } });
    } else if (tab === 1) {
      const rows = S.vals("bulletins").filter(b => E.dansExo(D, b.date, S.consultation)).map(b => ({ ...b, nom: (D.employes[b.employe] || {}).nom || b.employe, st: b.piece && D.pieces[b.piece] ? "Comptabilisée" : "Brouillon" }));
      host.insertAdjacentHTML("beforeend", `<div class="tbtns left">${U.btn("Générer les bulletins", "pri", "gen")}${U.btn("Modifier", "sec", "edit")}${U.btn("Comptabiliser", "sec", "post")}${U.btn("Décomptabiliser", "sec", "unpost")}${U.btn("Imprimer le bulletin", "sec", "print")}${U.btn("Livre de paie", "sec", "livre")}${U.btn("Provision congés payés", "sec", "conges")}${U.btn("Supprimer", "dan", "del")}</div>${(() => { const n = rows.filter(r => (r.alertes || []).length).length; return n ? `<div class="banner warn">${n} bulletin(s) avec un point à vérifier : ${U.esc(rows.filter(r => (r.alertes || []).length).slice(0, 3).map(r => r.periode + " " + r.nom + " — " + r.alertes[0]).join(" · "))}</div>` : ""; })()}<div id="tb"></div>`);
      const T = U.table(host.querySelector("#tb"), { titre: "bulletins", rows, multi: true, sort: 0, dir: -1, cols: [{ k: "periode", t: "Période" }, { k: "employe", t: "Matricule", mono: 1 }, { k: "nom", t: "Nom" }, { k: "brut", t: "Brut", al: "r", f: r => U.m(r.brut) }, { k: "retenues", t: "Retenues", al: "r", f: r => U.m(r.retenues) }, { k: "cp", t: "Charges pat.", al: "r", f: r => U.m(r.cp) }, { k: "net", t: "Net à payer", al: "r", f: r => U.m(r.net) }, { k: "st", t: "Statut", al: "c", f: r => U.pill(r.st) }], foot: rs => ["", "", "Total", U.m(rs.reduce((s, r) => s + r.brut, 0)), U.m(rs.reduce((s, r) => s + r.retenues, 0)), U.m(rs.reduce((s, r) => s + r.cp, 0)), U.m(rs.reduce((s, r) => s + r.net, 0)), ""], onOpen: id => P.bulForm(id) });
      host.querySelector(".tbtns.left").onclick = e => A.action(async () => {
        const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
        if (a === "gen") return P.bulGenerer();
        if (a === "conges") return P.provisionConges();
        const ids = T.sel(); if (!ids.length) throw new Error("Sélectionnez au moins un bulletin.");
        if (a === "edit") return P.bulForm(ids[0]);
        if (a === "post") { let n = 0; for (const i of ids) { const b = D.bulletins[i]; if (b.piece && D.pieces[b.piece]) continue; const ecr = E.bulEcriture(D, b); const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(b.periode + " " + b.employe + " : " + err[0]); const emp = D.employes[b.employe]; if (emp && emp.projet) E.imputer(D, ecr, emp.projet); const pc = S.posterAuto(ecr, { type: "Paie", id: b.id, num: b.periode + " " + b.employe }); S.put("bulletins", { ...b, piece: pc.id }); n++; } U.toast(n + " bulletin(s) comptabilisé(s)."); A.route(); }
        if (a === "unpost") { for (const i of ids) { const b = D.bulletins[i]; if (b.piece && D.pieces[b.piece] && !D.pieces[b.piece]._del) { P.delettrerPiece(D, D.pieces[b.piece]); S.del("pieces", b.piece); } S.put("bulletins", { ...b, piece: "" }); } A.route(); }
        if (a === "print") P.bulImprimer(ids.map(i => D.bulletins[i]));
        if (a === "livre") { const bs = ids.map(i => D.bulletins[i]); U.imprimer("Livre de paie", `<table><thead><tr><th>Période</th><th>Matricule</th><th>Nom</th><th class="r">Brut</th><th class="r">Cot. sal.</th><th class="r">Impôt</th><th class="r">Autres</th><th class="r">Net</th><th class="r">Cot. pat.</th></tr></thead><tbody>${bs.map(b => `<tr><td>${b.periode}</td><td>${b.employe}</td><td>${U.esc((D.employes[b.employe] || {}).nom || "")}</td><td class="r">${U.m(b.brut)}</td><td class="r">${U.m(b.cs)}</td><td class="r">${U.m(b.imp)}</td><td class="r">${U.m(b.autres)}</td><td class="r">${U.m(b.net)}</td><td class="r">${U.m(b.cp)}</td></tr>`).join("")}</tbody></table>`, { paysage: true }); }
        if (a === "del") { if (ids.some(i => D.bulletins[i].piece && D.pieces[D.bulletins[i].piece])) throw new Error("Décomptabilisez d'abord les bulletins."); if (await U.confirm(ids.length + " bulletin(s) seront supprimés.", "Supprimer", true)) { ids.forEach(i => S.del("bulletins", i)); A.route(); } }
      });
    } else {
      const b = D.bareme || { periodicite: "Mensuel", tranches: [] }; const NT = 9; const tr = (b.tranches || []).concat(Array(NT).fill({})).slice(0, NT);
      const pr = E.profilPays(D); const FP = window.FISCAL_PAYS; const ab = b.abattement || {};
      host.insertAdjacentHTML("beforeend", `<div class="card form" id="barf">${pr ? `<div class="banner ${pr.statut === "cgi" ? "info" : "warn"}"><b>${U.esc(pr.nom)} · ${U.esc(pr.paie.impot)}</b> : ${U.esc(pr.paie.source || "")}<br><small>${U.esc(FP.LIB_STATUT[pr.statut] || "")} · ${U.esc(pr.maj || "")}</small></div>` : ""}
        <p class="mut">Barème progressif de l'impôt sur salaires (en vigueur à la date de paie). Laissez le plafond vide pour la dernière tranche (« au-delà »).${pr && !(pr.paie.bareme.tranches || []).length ? " Dans ce pays la retenue se fait au taux individuel de chaque salarié : renseignez-le dans la fiche employé." : ""}</p>
        <div class="fg">${U.field({ k: "periodicite", l: "Le barème s'applique au salaire", t: "sel", o: ["Mensuel", "Annuel"], v: b.periodicite || "Mensuel", w: "q" })}
          ${U.field({ k: "deduire", l: "Déduire les cotisations salariales de la base", t: "chk", v: b.deduireCotisations !== false, w: "q" })}
          ${U.field({ k: "quotient", l: "Quotient familial (base divisée par les parts)", t: "chk", v: b.quotient !== false, w: "q" })}
          ${U.field({ k: "centimes", l: "Centimes additionnels sur l'impôt (%)", t: "num", v: b.centimes || 0, w: "q" })}
          ${U.field({ k: "abTaux", l: "Abattement forfaitaire (%)", t: "num", v: ab.taux || 0, w: "q" })}
          ${U.field({ k: "abPlaf", l: "Plafond annuel de l'abattement (0 = aucun)", t: "num", v: ab.plafondAnnuel || 0, w: "q" })}
          ${U.field({ k: "abFixe", l: "Abattement fixe annuel", t: "num", v: b.abattementFixeAnnuel || 0, w: "q" })}
          ${U.field({ k: "exo", l: "Pas d'impôt si brut mensuel inférieur à", t: "num", v: b.exonereSousBrut || 0, w: "q" })}</div>
        ${Array.isArray(b.reductions) && b.reductions.length ? `<p class="mut sm">Réduction d'impôt pour charges de famille appliquée selon le nombre de parts du salarié : ${b.reductions.map(r => r[0] + " part(s) " + r[1] + " %").join(" · ")}.</p>` : ""}
        <table class="t ed" style="margin-top:12px"><thead><tr><th>Tranche</th><th class="r">Jusqu'à (plafond)</th><th class="r">Taux %</th></tr></thead><tbody>${tr.map((t, i) => `<tr><td>${i + 1}</td><td class="r"><input class="cell r" name="pl${i}" value="${U.esc(t.plafond ?? "")}"></td><td class="r"><input class="cell r s" name="tx${i}" value="${U.esc(t.taux ?? "")}"></td></tr>`).join("")}</tbody></table>
        <div class="btl">${pr ? U.btn("Recharger le barème officiel (" + U.esc(pr.nom) + ")", "sec", "officiel") : ""}${U.btn("Enregistrer", "pri", "save")}</div></div>`);
      host.querySelector("#barf").onclick = e => A.action(async () => {
        const act = e.target.closest("[data-act]")?.dataset.act; if (!act) return;
        if (act === "officiel") { if (!(await U.confirm("Remplacer le barème du dossier par celui du profil fiscal de " + pr.nom + " ?", "Remplacer"))) return; S.setMeta({ bareme: E.baremeDefaut(D.pays) }); U.toast("Barème officiel rechargé."); A.route(); return; }
        if (act !== "save") return;
        const v = U.formVals(host.querySelector("#barf")); const t = [];
        for (let i = 0; i < NT; i++) { if (v["tx" + i] === "") continue; const tx = E.num(v["tx" + i]); if (tx < 0 || tx > 100) throw new Error("Tranche " + (i + 1) + " : taux invalide."); t.push({ plafond: v["pl" + i] === "" ? 0 : E.num(v["pl" + i]), taux: tx }); }
        for (let i = 1; i < t.length; i++) { if (t[i - 1].plafond === 0) throw new Error("Seule la dernière tranche peut être sans plafond."); if (t[i].plafond && t[i].plafond <= t[i - 1].plafond) throw new Error("Les plafonds doivent être croissants (tranche " + (i + 1) + ")."); }
        for (const k of ["centimes", "abTaux", "abPlaf", "abFixe", "exo"]) if (E.num(v[k]) < 0) throw new Error("Valeurs positives uniquement.");
        S.setMeta({ bareme: { ...b, periodicite: v.periodicite, tranches: t, deduireCotisations: !!v.deduire, quotient: !!v.quotient, centimes: E.num(v.centimes), abattement: E.num(v.abTaux) ? { taux: E.num(v.abTaux), plafondAnnuel: E.num(v.abPlaf) } : null, abattementFixeAnnuel: E.num(v.abFixe), exonereSousBrut: E.num(v.exo) } });
        U.toast("Barème enregistré (" + t.length + " tranche(s)).");
      });
    }
  } };
  P.empForm = async (id, opt = {}) => {
    const D = d(); const old = id ? D.employes[id] : null;
    const e0 = old ? { ...old } : { id: "", nom: "", poste: "", embauche: dateDefaut(), contrat: "CDI", brut: "", primesFixes: 0, tauxSal: (E.profilPays(D) || { paie: { social: {} } }).paie.social.sal ?? "", tauxPat: (E.profilPays(D) || { paie: { social: {} } }).paie.social.pat ?? "", tauxAutres: 0, plafond: (E.profilPays(D) || { paie: { social: {} } }).paie.social.plafond || 0, bareme: true, parts: 1, abattement: 0, tauxIR: "", paiement: "Virement", rib: "", cnss: "", actif: true };
    let cree = null;
    await U.modal({ title: old ? "Employé " + old.id : "Nouvel employé", w: 760, fields: [{ k: "id", l: "Matricule", v: e0.id, ph: "Automatique si vide", ro: !!old }, { k: "cnss", l: "N° sécurité sociale", v: e0.cnss }, ...(D.pays === "BJ" ? [{ k: "ifu", l: "IFU du salarié (13 chiffres, demandé par la déclaration DGI-CNSS)", v: e0.ifu || "", w: "full" }] : []), { k: "nom", l: "Nom et prénoms", v: e0.nom, req: 1, w: "full" }, { k: "poste", l: "Poste", v: e0.poste }, ...(E.projets(D).length || e0.projet ? [{ k: "projet", l: "Projet d'affectation (salaire imputé)", t: "sel", o: [{ v: "", t: "— Aucun —" }, ...E.projets(D, true).map(p => ({ v: p.id, t: p.id + " · " + p.nom }))], v: e0.projet || "", add: window.LICENCE && LICENCE.projets() ? { label: "Créer", create: () => P.prjForm(null, { keepParent: true }), options: () => [{ v: "", t: "— Aucun —" }, ...E.projets(D, true).map(p => ({ v: p.id, t: p.id + " · " + p.nom }))] } : null }] : []), { k: "embauche", l: "Date d'embauche", t: "date", v: e0.embauche }, { k: "contrat", l: "Contrat", t: "sel", o: ["CDI", "CDD", "Stage", "Saisonnier", "Prestataire"], v: e0.contrat },
      { k: "categorie", l: "Catégorie (liasse, note 27B)", t: "sel", o: [{ v: "YA", t: "Cadres supérieurs" }, { v: "YB", t: "Techniciens supérieurs et cadres moyens" }, { v: "YC", t: "Techniciens, agents de maîtrise, ouvriers qualifiés" }, { v: "YD", t: "Employés, manœuvres, ouvriers et apprentis" }], v: e0.categorie || "YD" },
      { k: "sexe", l: "Sexe", t: "sel", o: [{ v: "M", t: "Masculin" }, { v: "F", t: "Féminin" }], v: e0.sexe || "M", w: "q" }, { k: "nationalite", l: "Nationalité", t: "sel", o: [{ v: "nat", t: "Nationale" }, { v: "ohada", t: "Autre État de l'OHADA" }, { v: "hors", t: "Hors OHADA" }], v: e0.nationalite || "nat", w: "q" }, { k: "brut", l: "Salaire brut mensuel", t: "num", v: e0.brut, req: 1 }, { k: "primesFixes", l: "Primes fixes mensuelles", t: "num", v: e0.primesFixes }, { k: "indemnites", l: "Indemnités non imposables (transport, panier…)", t: "num", v: e0.indemnites || 0 }, { k: "tempsPartiel", l: "Temps partiel (pas de contrôle du SMIG)", t: "chk", v: !!e0.tempsPartiel }, { k: "tauxSal", l: "Cotisations salariales (% du brut)", t: "num", v: e0.tauxSal }, { k: "tauxPat", l: "Cotisations patronales (% du brut)", t: "num", v: e0.tauxPat }, { k: "plafond", l: "Plafond de la base de cotisation (0 = aucun)", t: "num", v: e0.plafond }, { k: "tauxAutres", l: "Autres retenues (% du brut)", t: "num", v: e0.tauxAutres }, { k: "parts", l: "Nombre de parts (quotient familial)", t: "num", v: e0.parts }, { k: "abattement", l: "Abattement propre au salarié (%)", t: "num", v: e0.abattement }, { k: "tauxIR", l: "Taux individuel d'impôt (%) (remplace le barème)", t: "num", v: e0.tauxIR ?? "", h: "Ex. taux du prélèvement à la source transmis par l'administration" }, { k: "paiement", l: "Mode de paiement", t: "sel", o: ["Virement", "Mobile Money", "Chèque", "Espèces"], v: e0.paiement }, { k: "rib", l: "IBAN / n° Mobile Money", v: e0.rib }, { k: "bareme", l: "Soumis au barème de l'impôt", t: "chk", v: e0.bareme !== false }, { k: "actif", l: "Actif", t: "chk", v: e0.actif !== false }],
      onSave: v => { if (!(E.num(v.brut) > 0)) return "Le salaire brut doit être supérieur à 0."; for (const k of ["tauxSal", "tauxPat", "tauxAutres", "abattement", "tauxIR"]) if (E.num(v[k]) < 0 || E.num(v[k]) > 100) return "Les taux doivent être entre 0 et 100."; if (v.ifu && !/^\d{13}$/.test(v.ifu.replace(/\s/g, ""))) return "L'IFU comporte 13 chiffres."; if (v.ifu) v.ifu = v.ifu.replace(/\s/g, ""); if (old && old.nom !== v.nom) { delete e0.nomFamille; delete e0.prenoms; } const mid = old ? old.id : (v.id || S.prochainNumero("EMP", "EMP-", 3)); if (!old && D.employes[mid] && !D.employes[mid]._del) return "Ce matricule existe déjà.";
        const rec = { ...e0, ...v, id: mid, brut: E.num(v.brut), primesFixes: E.num(v.primesFixes), indemnites: E.num(v.indemnites), tempsPartiel: !!v.tempsPartiel, tauxSal: E.num(v.tauxSal), tauxPat: E.num(v.tauxPat), tauxAutres: E.num(v.tauxAutres), plafond: E.num(v.plafond), parts: E.num(v.parts) || 1, abattement: E.num(v.abattement), tauxIR: v.tauxIR === "" ? "" : E.num(v.tauxIR) };
        const t = D.tiers[mid]; let compte = t && !t._del ? t.compte : ""; if (!compte || compte === E.liaison(D, 11) || !E.compteValide(D, compte)) { try { compte = S.nouveauSousCompte(E.liaison(D, 11), rec.nom); } catch (ex) { return ex.message; } }
        S.put("employes", rec); S.put("tiers", { ...(t && !t._del ? t : {}), id: mid, nom: rec.nom, type: "Salarié", compte, tel: (t && t.tel) || "" }, { silent: true }); cree = mid; U.majDatalists(); if (!opt.keepParent) setTimeout(A.route, 10); return true; } });
    return cree;
  };
  P.bulGenerer = async (empChoisi) => {
    const D = d(); let emps = S.vals("employes").filter(e => e.actif !== false).sort((x, y) => (x.nom || "").localeCompare(y.nom || "")); const empsOpts = () => [...(emps.length > 1 ? [{ v: "", t: "Tous les employés actifs (" + emps.length + ")" }] : []), ...emps.map(e => ({ v: e.id, t: e.nom + " · " + e.id + (e.poste ? " · " + e.poste : "") }))]; if (!emps.length) throw new Error("Aucun employé actif. Ajoutez un employé dans l'onglet Employés.");
    const per0 = dateDefaut().slice(0, 7);
    const dateDe = per => { const d0 = E.addDays(per + "-01", 27); return d0 > D.exoFin ? D.exoFin : d0 < D.exoDebut ? D.exoDebut : d0; };
    const existe = (e, per) => S.vals("bulletins").some(b => b.employe === e && b.periode === per);
    let fait = null;
    await U.modal({ title: "Générer les bulletins de paie", sub: emps.length + " employé(s) actif(s)", w: 600,
      fields: [{ k: "employe", l: "Employé", t: "sel", w: "full", v: empChoisi || (emps.length === 1 ? emps[0].id : ""), o: empsOpts(), add: { label: "Créer", create: async () => { const id = await P.empForm(null, { keepParent: true }); emps = S.vals("employes").filter(e => e.actif !== false).sort((x, y) => (x.nom || "").localeCompare(y.nom || "")); return id; }, options: empsOpts } },
        { k: "periode", l: "Période (aaaa-mm)", v: per0, req: 1 }, { k: "date", l: "Date de paie", t: "date", v: dateDe(per0) },
        { k: "primes", l: "Primes variables du mois", t: "num", v: 0 }, { k: "absences", l: "Retenue pour absences (montant)", t: "num", v: 0 },
        { k: "heures", l: "Heures supplémentaires", t: "num", v: 0, w: "q" }, { k: "maj", l: "Majoration (%)", t: "num", v: 12, w: "q" }, { k: "exceptionnel", l: "13e mois, rémunération exceptionnelle", t: "num", v: 0, w: "q" }, { k: "indemnites", l: D.pays === "BJ" ? "Remboursements de frais (hors impôt)" : "Indemnités non imposables du mois", t: "num", v: 0, w: "q" }, { k: "avance", l: "Avance ou acompte à retenir", t: "num", v: 0, w: "q" }],
      ok: "Générer",
      onSave: v => {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.periode)) return "Période au format aaaa-mm (ex. " + per0 + ").";
        if (!v.date) return "Indiquez la date de paie.";
        if (v.date < D.exoDebut || v.date > D.exoFin) return "La date de paie doit être dans l'exercice (" + E.fdate(D.exoDebut) + " – " + E.fdate(D.exoFin) + ").";
        const cibles = v.employe ? emps.filter(e => e.id === v.employe) : emps;
        if (v.employe && existe(v.employe, v.periode)) return "Le bulletin " + v.periode + " de cet employé existe déjà : ouvrez-le pour le modifier.";
        let n = 0, skip = 0;
        const prets = [];
        for (const e of cibles) { if (existe(e.id, v.periode)) { skip++; continue; } const pr = v.employe ? E.num(v.primes) : 0, ab = v.employe ? E.num(v.absences) : 0; const x = v.employe ? { heures: E.num(v.heures), maj: v.maj, exceptionnel: E.num(v.exceptionnel), indemnites: E.num(v.indemnites), avance: E.num(v.avance) } : {}; const c = E.bulletin(D, e, pr, ab, v.periode, x);
          const al = E.alertesBulletin(D, e, c); const er = al.find(a => a.niveau === "erreur"); if (er) return e.nom + " : " + er.texte; prets.push({ employe: e.id, periode: v.periode, date: v.date, primes: pr, absences: ab, saisie: x, ...c, alertes: al.map(a => a.texte), piece: "" }); }
        for (const b of prets) { S.put("bulletins", b); n++; }
        if (!n) return "Tous les bulletins de " + v.periode + " existent déjà.";
        fait = { n, skip, nom: v.employe ? cibles[0].nom : "" }; return true;
      },
      onChange: (k, v, md) => {
        if (k === "periode" && /^\d{4}-\d{2}$/.test(v)) { const f = md.querySelector("[name=date]"); if (f) f.value = dateDe(v); }
        const un = !!md.querySelector("[name=employe]").value; ["primes", "absences", "heures", "maj", "exceptionnel", "indemnites", "avance"].forEach(n => { const f = md.querySelector(`[name=${n}]`).closest(".f"); f.style.display = un ? "" : "none"; });
      } });
    if (!fait) return;
    U.toast(fait.nom ? "Bulletin de " + fait.nom + " créé." : fait.n + " bulletin(s) créé(s)" + (fait.skip ? ", " + fait.skip + " existant(s) ignoré(s)" : "") + "."); A.route();
  };
  P.bulForm = async (id) => {
    const D = d(); const b = D.bulletins[id]; const e = D.employes[b.employe]; if (b.piece && D.pieces[b.piece]) return P.bulImprimer([b]);
    await U.modal({ title: "Bulletin " + b.periode + " · " + (e ? e.nom : b.employe), w: 620, fields: [{ k: "primes", l: "Primes variables du mois", t: "num", v: b.primes }, { k: "absences", l: "Retenue pour absences (montant)", t: "num", v: b.absences }, { k: "date", l: "Date de paie", t: "date", v: b.date },
        { k: "heures", l: "Heures supplémentaires", t: "num", v: (b.saisie || {}).heures || 0, w: "q" }, { k: "maj", l: "Majoration (%)", t: "num", v: (b.saisie || {}).maj ?? 12, w: "q" }, { k: "exceptionnel", l: "13e mois, rémunération exceptionnelle", t: "num", v: (b.saisie || {}).exceptionnel || 0, w: "q" }, { k: "indemnites", l: D.pays === "BJ" ? "Remboursements de frais (hors impôt)" : "Indemnités non imposables du mois", t: "num", v: (b.saisie || {}).indemnites || 0, w: "q" }, { k: "avance", l: "Avance ou acompte à retenir", t: "num", v: (b.saisie || {}).avance || 0, w: "q" }],
      after: `<p class="mut sm">Le bulletin est recalculé à partir de la fiche de l'employé et du barème.</p>`, onSave: v => { const x = { heures: E.num(v.heures), maj: v.maj, exceptionnel: E.num(v.exceptionnel), indemnites: E.num(v.indemnites), avance: E.num(v.avance) }; const c = E.bulletin(D, e, E.num(v.primes), E.num(v.absences), b.periode, x); const al = E.alertesBulletin(D, e, c); const er = al.find(a => a.niveau === "erreur"); if (er) return er.texte; S.put("bulletins", { ...b, ...c, saisie: x, alertes: al.map(a => a.texte), primes: E.num(v.primes), absences: E.num(v.absences), date: v.date }); setTimeout(A.route, 10); return true; } });
  };
  P.provisionConges = async () => {
    const D = d(); const pc = E.provisionConges(D); if (!pc.lignes.length) throw new Error("Aucun bulletin dans l'exercice : rien à provisionner.");
    const v = await U.modal({ title: "Provision pour congés payés au " + U.d(D.exoFin), sub: "Droits acquis : 1/12 de la rémunération brute de l'exercice, moins les congés déjà payés", w: 720,
      html: `<table class="t"><thead><tr><th>Employé</th><th class="r">Brut de l'exercice</th><th class="r">Congés acquis (1/12)</th><th class="r">Charges patronales</th></tr></thead><tbody>${pc.lignes.map(l => `<tr><td>${U.esc(l.nom)}</td><td class="r">${U.m(l.brut)}</td><td class="r">${U.m(l.conge)}</td><td class="r">${U.m(l.charges)}</td></tr>`).join("")}<tr class="bold"><td>Total</td><td></td><td class="r">${U.m(pc.conge)}</td><td class="r">${U.m(pc.charges)}</td></tr></tbody></table>`,
      fields: [{ k: "montant", l: "Congés acquis non pris à provisionner", t: "num", v: pc.conge, w: "half" }, { k: "charges", l: "Charges sociales correspondantes", t: "num", v: pc.charges, w: "half" }], ok: "Créer en brouillon" });
    if (!v) return; const r = E.regularisation(D, "conges", { compte: E.compte(D, "6611") ? "6611" : "661", montant: v.montant, lib: "Provision congés payés " + D.exoFin.slice(0, 4) });
    if (E.num(v.charges) > 0) { const lib = "Charges sociales sur congés payés " + D.exoFin.slice(0, 4); const ch = E.round(E.num(v.charges), E.dec(D)); const c1 = E.compte(D, "6641") ? "6641" : "664", c2 = E.compte(D, "4386") ? "4386" : "438"; r.piece.lignes.push({ compte: c1, d: ch, c: 0, lib }, { compte: c2, d: 0, c: ch, lib }); r.extourne.lignes.push({ compte: c1, d: 0, c: ch, lib: "Contre-passation · " + lib }, { compte: c2, d: ch, c: 0, lib: "Contre-passation · " + lib }); }
    S.assurerComptes(r.piece.lignes.map(l => l.compte)); const p = S.enregistrerPiece(r.piece, "brouillon"); S.setMeta({ extournes: (D.extournes || []).concat([{ ...r.extourne, source: p.id }]) });
    U.toast("Brouillon " + p.num + " créé (contre-passé à l'ouverture de l'exercice suivant)."); A.route();
  };
  P.bulImprimer = (bs) => {
    const D = d(); U.imprimer("Bulletin de paie", bs.map(b => { const e = D.employes[b.employe] || {}; return `<div style="page-break-after:always"><div class="grid2"><div class="box"><b>${U.esc(e.nom || "")}</b><br>Matricule : ${U.esc(b.employe)}<br>Poste : ${U.esc(e.poste || "")}<br>N° sécurité sociale : ${U.esc(e.cnss || "")}</div><div class="box">Période : <b>${b.periode}</b><br>Date de paie : ${U.d(b.date)}<br>Mode : ${U.esc(e.paiement || "")}</div></div><table><thead><tr><th>Rubrique</th><th class="r">Gains</th><th class="r">Retenues</th><th class="r">Part patronale</th></tr></thead><tbody><tr><td>Salaire de base</td><td class="r">${U.m(e.brut)}</td><td></td><td></td></tr>${E.num(e.primesFixes) ? `<tr><td>Primes fixes</td><td class="r">${U.m(e.primesFixes)}</td><td></td><td></td></tr>` : ""}${E.num(b.primes) ? `<tr><td>Primes variables</td><td class="r">${U.m(b.primes)}</td><td></td><td></td></tr>` : ""}${E.num(b.hs) ? `<tr><td>Heures supplémentaires (${b.heures} h, +${b.maj} %)</td><td class="r">${U.m(b.hs)}</td><td></td><td></td></tr>` : ""}${E.num(b.exceptionnel) ? `<tr><td>13e mois, rémunération exceptionnelle</td><td class="r">${U.m(b.exceptionnel)}</td><td></td><td></td></tr>` : ""}${E.num(b.absences) ? `<tr><td>Absences</td><td class="r">-${U.m(b.absences)}</td><td></td><td></td></tr>` : ""}<tr class="bold"><td>Salaire brut</td><td class="r">${U.m(b.brut)}</td><td></td><td></td></tr><tr><td>Cotisations sociales (${E.num(e.tauxSal)} % / ${E.num(e.tauxPat)} %)</td><td></td><td class="r">${U.m(b.cs)}</td><td class="r">${U.m(b.cp)}</td></tr><tr><td>Impôt sur salaire (${U.esc((E.profilPays(D) || { paie: { impot: "ITS" } }).paie.impot)})</td><td class="r">${b.base != null ? U.m(b.base) : ""}</td><td class="r">${U.m(b.imp)}</td><td></td></tr>${b.ortb ? `<tr><td>Redevance ORTB</td><td></td><td class="r">${U.m(b.ortb)}</td><td></td></tr>` : ""}${(b.taxes || []).map(t => `<tr><td>${U.esc(t.lib)}</td><td></td><td class="r">${U.m(t.montant)}</td><td></td></tr>`).join("")}${b.autres ? `<tr><td>Autres retenues</td><td></td><td class="r">${U.m(b.autres)}</td><td></td></tr>` : ""}${E.num(b.indemnites) ? `<tr><td>Indemnités non imposables</td><td class="r">${U.m(b.indemnites)}</td><td></td><td></td></tr>` : ""}${E.num(b.avance) ? `<tr><td>Avance ou acompte déjà versé</td><td></td><td class="r">${U.m(b.avance)}</td><td></td></tr>` : ""}<tr class="tot"><td>Net à payer</td><td class="r">${U.m(b.net)} ${U.esc(D.devise)}</td><td class="r">${U.m(b.retenues)}</td><td class="r">${U.m(b.cp)}</td></tr></tbody></table><p style="margin-top:30px">Signature de l'employeur</p></div>`; }).join(""));
  };

  // ================= IMMOBILISATIONS =================
  P.imm = { render(host) {
    const D = d(); const an = +D.exoFin.slice(0, 4);
    const rows = S.vals("immos").filter(i => !i.cession || i.cession.date >= D.exoDebut).filter(i => !S.consultation || (i.date || "") <= D.exoFin).map(i => { const a = E.amortExercice(i, an); return { ...i, dot: i.cession ? 0 : a.dot, cum: a.cum, vnc: a.vnc, st: i.cession ? "Cédée" : (i.dotations || {})[an] && D.pieces[(i.dotations || {})[an]] ? "Comptabilisée" : "À valider" }; });
    host.innerHTML = A.entete("Immobilisations", "Registre et amortissements · exercice " + an, [U.btn("+ Nouvelle immobilisation", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Plan d'amortissement", "sec", "plan"), U.btn("Comptabiliser les dotations " + an, "sec", "dot"), U.btn("Céder / sortir", "sec", "ced"), U.btn("Rapprocher du grand livre", "sec", "rap"), U.btn("Supprimer", "dan", "del")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "immobilisations", rows, cols: [{ k: "code", t: "Code", mono: 1 }, { k: "des", t: "Désignation" }, { k: "compte", t: "Compte", mono: 1 }, { k: "date", t: "Acquisition", f: r => U.d(r.date) }, { k: "valeur", t: "Valeur", al: "r", f: r => U.m(r.valeur) }, { k: "mode", t: "Mode" }, { k: "duree", t: "Durée", al: "r", f: r => r.duree + " ans" }, { k: "dot", t: "Dotation " + an, al: "r", f: r => U.m(r.dot) }, { k: "cum", t: "Cumul amort.", al: "r", f: r => U.m(r.cum) }, { k: "vnc", t: "VNC", al: "r", f: r => U.m(r.vnc) }, { k: "st", t: "Statut", al: "c", f: r => U.pill(r.st) }], foot: rs => ["", "Total", "", "", U.m(rs.reduce((s, r) => s + E.num(r.valeur), 0)), "", "", U.m(rs.reduce((s, r) => s + r.dot, 0)), U.m(rs.reduce((s, r) => s + r.cum, 0)), U.m(rs.reduce((s, r) => s + r.vnc, 0)), ""], onOpen: id => P.immForm(id) });
    host.querySelector(".tbtns").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") return P.immForm(); if (a === "dot") return P.imm.dotations(an);
      if (a === "rap") { const R = E.rapprochementImmos(D); return U.modal({ title: "Registre des immobilisations et grand livre au " + U.d(D.exoFin), w: 720, html: R.length ? `<table class="t"><thead><tr><th>Compte</th><th class="r">Registre</th><th class="r">Grand livre</th><th class="r">Écart</th></tr></thead><tbody>${R.map(r => `<tr><td class="mono">${U.esc(r.compte)}</td><td class="r">${U.m(r.registre)}</td><td class="r">${U.m(r.livre)}</td><td class="r ${Math.abs(r.ecart) >= 1 ? "neg" : ""}">${U.m(r.ecart)}</td></tr>`).join("")}</tbody></table><p class="mut sm">Les amortissements (28) incluent les dotations de l'exercice déjà comptabilisées. Un écart vient d'une acquisition saisie en comptabilité sans fiche au registre (ou l'inverse), d'une dotation saisie à la main, ou d'une sortie non enregistrée.</p>` : `<p class="mut">Aucune immobilisation.</p>`, btns: [["Fermer", "sec", "cancel"]] }); }
      const id = T.one(); if (!id) throw new Error("Sélectionnez une immobilisation."); const im = D.immos[id];
      if (a === "edit") return P.immForm(id);
      if (a === "plan") { const pl = E.planAmort(im); const html = `<table class="t"><thead><tr><th>Exercice</th><th class="r">Dotation</th><th class="r">Cumul</th><th class="r">VNC</th></tr></thead><tbody>${pl.map(r => `<tr><td>${r.annee}</td><td class="r">${U.m(r.dot)}</td><td class="r">${U.m(r.cum)}</td><td class="r">${U.m(r.vnc)}</td></tr>`).join("")}</tbody></table>`; U.modal({ title: "Plan d'amortissement · " + im.des, sub: im.mode + " sur " + im.duree + " ans · valeur " + U.m(im.valeur), html, w: 620, btns: [["Imprimer", "sec", "print"], ["Fermer", "pri", "cancel"]], onAction: x => x === "print" && U.imprimer("Plan d'amortissement", `<p>${U.esc(im.code + " · " + im.des)} · ${im.mode} · ${im.duree} ans · mise en service ${U.d(im.miseService || im.date)}</p>` + html.replace('class="t"', "")) }); }
      if (a === "ced") return P.immCeder(im);
      if (a === "del") { if (Object.values(im.dotations || {}).some(p => D.pieces[p])) throw new Error("Des dotations sont comptabilisées : supprimez-les d'abord (Écritures)."); if (await U.confirm("Supprimer l'immobilisation ?", "Supprimer", true)) { S.del("immos", id); A.route(); } }
    });
  },
  async dotations(an) {
    const D = d(); const L = []; const imms = [];
    for (const im of S.vals("immos")) { if (im.cession) continue; if ((im.dotations || {})[an] && D.pieces[im.dotations[an]]) continue; const a = E.amortExercice(im, an); const dot = E.round(a.dot, E.dec(D)); if (dot <= 0) continue; const K = E.comptesImmo(D, im); L.push({ compte: K.dot, d: dot, c: 0, lib: "Dotation " + an + " " + im.code }, { compte: K.amort, d: 0, c: dot, lib: "Dotation " + an + " " + im.code }); imms.push(im); }
    S.assurerComptes(L.map(l => l.compte));
    if (!L.length) return U.toast("Aucune dotation à comptabiliser pour " + an + ".");
    const tot = L.reduce((s, l) => s + l.d, 0); if (!(await U.confirm(`Comptabiliser ${imms.length} dotation(s) pour ${an}, total ${U.m(tot)}, au ${U.d(D.exoFin)} ?`))) return;
    const ecr = { jrn: E.jrnDefaut(D, "od"), date: D.exoFin, lib: "Dotations aux amortissements " + an, lignes: L }; const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(err[0]);
    const pc = S.posterAuto(ecr, { type: "Amortissements", num: String(an) }); imms.forEach(im => S.put("immos", { ...D.immos[im.id], dotations: { ...(im.dotations || {}), [an]: pc.id } }, { silent: true })); U.toast("Dotations comptabilisées : " + pc.num); A.route();
  } };
  P.immForm = async (id) => {
    const D = d(); const old = id ? D.immos[id] : null; const cats = E.liaisonsOperation(D, "immobilisations"); const i0 = old ? { ...old } : { code: "", des: "", date: dateDefaut(), miseService: dateDefaut(), valeur: "", duree: 5, mode: "Linéaire", compte: E.liaison(D, 12), compteAmort: "", compteDot: "", fournisseur: "", categorie: "" };
    await U.modal({ title: old ? "Immobilisation " + old.code : "Nouvelle immobilisation", sub: "Le plan d'amortissement est calculé automatiquement (prorata temporis)", w: 760, fields: [{ k: "code", l: "Code", v: i0.code, ph: "Automatique si vide" }, { k: "date", l: "Date d'acquisition", t: "date", v: i0.date, req: 1 }, { k: "des", l: "Désignation", v: i0.des, req: 1, w: "full" }, { k: "valeur", l: "Valeur d'acquisition HT (coût, frais accessoires inclus)", t: "num", v: i0.valeur, req: 1 }, { k: "residuelle", l: "Valeur résiduelle (non amortie)", t: "num", v: i0.residuelle || 0 }, { k: "categorie", l: "Catégorie d'immobilisation (compte automatique)", t: "sel", o: [{ v: "", t: "— Choisir une catégorie —" }, ...cats.map(x => ({ v: x.id, t: x.nom + " · " + x.compte }))], v: i0.categorie || "" }, { k: "duree", l: "Durée d'amortissement (années)", t: "num", v: i0.duree, req: 1 }, { k: "mode", l: "Mode", t: "sel", o: ["Linéaire", "Dégressif"], v: i0.mode }, { k: "miseService", l: "Mise en service", t: "date", v: i0.miseService }, { k: "compte", l: "Compte d'immobilisation", t: "compte", v: i0.compte, req: 1 }, { k: "compteAmort", l: "Compte d'amortissement (vide = automatique)", t: "compte", v: i0.compteAmort }, { k: "compteDot", l: "Compte de dotation (vide = 6812 incorporelles, 6813 corporelles)", t: "compte", v: i0.compteDot }, { k: "fournisseur", l: "Fournisseur", v: i0.fournisseur }],
      onChange: (k, v, md) => { if (k === "categorie") { const cat = cats.find(x => x.id === v); md.querySelector("[name=compte]").value = cat ? cat.compte : E.liaison(D, 12); } },
      onSave: v => { if (!(E.num(v.valeur) > 0)) return "Valeur invalide."; if (!(E.num(v.duree) > 0)) return "Durée invalide."; if (E.num(v.residuelle) < 0 || E.num(v.residuelle) >= E.num(v.valeur)) return "La valeur résiduelle doit être positive et inférieure à la valeur d'acquisition."; if (!/^2[1-7]/.test(String(v.compte))) return "Le compte d'immobilisation doit être en classe 2 (21 à 27)."; for (const k of ["compte", "compteAmort", "compteDot"]) if (v[k] && !(E.compteValide(D, v[k]) || S.creerSousCompte(v[k]))) return "Compte inconnu : " + v[k]; if (!v.code) v.code = old ? old.code : S.prochainNumero("IMO", "IMO-", 4); S.put("immos", { ...i0, ...v, valeur: E.num(v.valeur), residuelle: E.num(v.residuelle), duree: E.num(v.duree), miseService: v.miseService || v.date }); setTimeout(A.route, 10); return true; } });
  };
  P.immCeder = async (im) => {
    const D = d(); if (im.cession) throw new Error("Déjà cédée.");
    const K = E.comptesImmo(D, im);
    const v = await U.modal({ title: "Sortie de l'actif · " + im.des, sub: "Dotation complémentaire jusqu'à la date de sortie, puis sortie des amortissements et de la valeur comptable", w: 640, fields: [{ k: "type", l: "Nature", t: "sel", o: [{ v: "cession", t: "Cession (vente)" }, { v: "rebut", t: "Mise au rebut, vol, destruction" }], v: "cession", w: "half" }, { k: "date", l: "Date de sortie", t: "date", v: dateDefaut(), req: 1, w: "half" }, { k: "prix", l: "Prix de cession HT", t: "num", v: 0, w: "half" }, { k: "contre", l: "Compte de contrepartie du prix", t: "compte", v: K.creance, w: "half" }],
      onSave: v => { if (v.date < D.exoDebut || v.date > D.exoFin) return "La date de sortie doit être dans l'exercice ouvert."; if (v.date < (im.miseService || im.date)) return "Date antérieure à l'acquisition."; if (v.type === "cession" && !(E.num(v.prix) > 0)) return "Indiquez le prix de cession (ou choisissez la mise au rebut)."; return true; }, ok: "Comptabiliser la sortie" });
    if (!v) return; const r = E.cessionImmo(D, im, { date: v.date, prix: v.type === "rebut" ? 0 : v.prix, contre: v.contre, rebut: v.type === "rebut" });
    const err = E.verifierPiece(D, r.piece); if (err.length) throw new Error(err[0]); S.assurerComptes(r.piece.lignes.map(l => l.compte));
    const pc = S.posterAuto(r.piece, { type: "Cession", id: im.id, num: im.code }); S.put("immos", { ...im, cession: { date: v.date, prix: r.prix, piece: pc.id, rebut: v.type === "rebut", dotComplementaire: r.dotComplementaire } });
    U.toast("Sortie comptabilisée : " + pc.num + (r.dotComplementaire ? " · dotation complémentaire " + U.m(r.dotComplementaire) : "") + " · " + (r.plusValue >= 0 ? "plus-value " : "moins-value ") + U.m(Math.abs(r.plusValue)) + "."); A.route();
  };;
})();

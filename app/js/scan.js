/* NexaCompta — scanner de pièces : photo (appareil photo de l'appareil) ou fichier → analyse → écriture proposée en BROUILLON.
   Étapes : 1) lecture (QR code e-MECeF, texte des PDF, analyse en ligne si disponible) ; 2) la pièce est-elle comptabilisable et de quelle
   opération s'agit-il (achat et type d'achat, immobilisation, vente, salaire, impôt, frais bancaires…) ; 3) écriture conforme au référentiel
   du dossier (comptes du plan, TVA récupérable ou non selon la fiscalité du pays) enregistrée en brouillon : rien n'est validé sans contrôle humain. */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI;
  const SC = window.SCAN = {};

  // ---------- catégories d'opérations ----------
  // o : comptes SYSCOHADA (et référentiels OHADA) ; p : PCG (France, Madagascar) ; s : service (TVA sur services) ; i : immobilisation ; nd : TVA non récupérable (Bénin)
  SC.CAT = {
    marchandises: { l: "Achat de marchandises", o: ["6011", "601"], p: ["607"] },
    matieres: { l: "Matières premières", o: ["6021", "602"], p: ["601"] },
    consommables: { l: "Matières et fournitures consommables", o: ["6041", "604"], p: ["6022", "602", "606"] },
    fournitures_bureau: { l: "Fournitures de bureau", o: ["6047", "604"], p: ["6064", "606"] },
    carburant: { l: "Carburant et combustibles", o: ["6042", "604"], p: ["6061", "606"], nd: "TVA sur produits pétroliers non récupérable (sauf revente et cas prévus par la loi)" },
    eau: { l: "Eau", o: ["6051", "605"], p: ["6061", "606"] },
    electricite: { l: "Électricité", o: ["6052", "605"], p: ["6061", "606"] },
    loyer: { l: "Loyer de bâtiment", o: ["6222", "622"], p: ["6132", "613"], s: 1 },
    entretien: { l: "Entretien et réparations", o: ["624"], p: ["615"], s: 1 },
    assurance: { l: "Primes d'assurance", o: ["625"], p: ["616"], s: 1 },
    transport: { l: "Transport", o: ["618"], p: ["624"], s: 1 },
    deplacement: { l: "Voyages et déplacements", o: ["6181", "618"], p: ["6251", "625"], s: 1 },
    telecom: { l: "Téléphone et Internet", o: ["6281", "628"], p: ["626"], s: 1 },
    honoraires: { l: "Honoraires", o: ["6324", "632"], p: ["6226", "622"], s: 1 },
    publicite: { l: "Publicité", o: ["627"], p: ["623"], s: 1 },
    frais_bancaires: { l: "Frais bancaires", o: ["631"], p: ["627"], s: 1 },
    reception: { l: "Réceptions, restauration, hébergement", o: ["6383", "638"], p: ["6257", "625"], s: 1, nd: "TVA sur réceptions, restauration et hébergement non récupérable" },
    formation: { l: "Formation", o: ["633"], p: ["6333", "633"], s: 1 },
    logiciel: { l: "Logiciels et abonnements", o: ["634"], p: ["6516", "651"], s: 1 },
    autres_services: { l: "Autres services extérieurs", o: ["6327", "638"], p: ["6228", "622"], s: 1 },
    immo_informatique: { l: "Immobilisation : matériel informatique", o: ["2442", "244"], p: ["2183"], i: 1 },
    immo_bureau: { l: "Immobilisation : matériel de bureau", o: ["2441", "244"], p: ["2183"], i: 1 },
    immo_mobilier: { l: "Immobilisation : mobilier", o: ["2444", "244"], p: ["2184"], i: 1 },
    immo_vehicule: { l: "Immobilisation : véhicule", o: ["2451", "245"], p: ["2182"], i: 1, nd: "TVA sur véhicules de tourisme non récupérable" },
    immo_batiment: { l: "Immobilisation : construction", o: ["2313", "231"], p: ["213"], i: 1 },
  };
  SC.TYPES = [["auto", "Détecter automatiquement"], ["achat", "Achat / dépense"], ["immo", "Immobilisation"], ["vente", "Vente"], ["salaire", "Salaire (bulletin)"], ["impot", "Impôt ou déclaration payée"], ["banque", "Frais bancaires"], ["autre", "Autre"]];
  SC.PAIEMENTS = [["credit", "À crédit (fournisseur / client)"], ["caisse", "Payé en espèces"], ["banque", "Payé par banque"], ["mobile", "Payé par Mobile Money"]];

  const famille = D => ["PCG", "PCGMG"].includes(D.ref) ? "p" : ["SYSCOHADA"].includes(D.ref) || !D.ref ? "o" : "x";
  // premier compte du plan (ou sous-compte d'un compte du plan) parmi les candidats
  const choisir = (D, cands) => { for (const c of cands || []) if (E.compte(D, c)) return c; for (const c of cands || []) if (E.parentConnu(D, c)) return c; return null; };
  SC.compteCat = (D, cat) => { const c = SC.CAT[cat]; const f = famille(D); return (c && choisir(D, f === "p" ? c.p : f === "o" ? c.o : [])) || (c && c.i ? E.liaison(D, 12) : E.liaison(D, 5)); };
  const cpt = (D, o, p, liaison) => choisir(D, famille(D) === "p" ? p : famille(D) === "o" ? o : []) || (liaison ? E.liaison(D, liaison) : null);

  // ---------- lecture du QR code des factures normalisées (Bénin) : F;NIM;CODE MECeF;IFU vendeur;AAAAMMJJhhmmss ----------
  SC.lireQR = txt => {
    const m = String(txt || "").trim().split(";"); if (m.length < 4 || !/^F$/i.test(m[0])) return null;
    const dt = m[4] || ""; return { nim: m[1], codeMecef: m[2], ifuVendeur: m[3], date: /^\d{8}/.test(dt) ? dt.slice(0, 4) + "-" + dt.slice(4, 6) + "-" + dt.slice(6, 8) : "" };
  };

  // ---------- analyse du texte (PDF ou texte reconnu) ----------
  const nombre = s => { if (s == null) return null; let t = String(s).replace(/[\s  ]/g, "").replace(/(F|FCFA|XOF|CFA|€|\$)$/i, ""); if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", "."); else t = t.replace(/[.,](?=\d{3}(\D|$))/g, ""); const v = parseFloat(t); return isFinite(v) ? v : null; };
  const chercheMontant = (txt, motifs) => { for (const m of motifs) { const r = new RegExp(m + "[^0-9\\n]{0,40}([0-9][0-9 .,\\u00a0\\u202f]{0,18}[0-9])", "i"); const x = txt.match(r); if (x) { const v = nombre(x[1]); if (v != null) return v; } } return null; };
  SC.MOTS = [
    [/proforma|pro-forma|devis|bon de commande|bon de livraison|cotation/i, "non"],
    [/bulletin de (paie|salaire)|salaire brut|net à payer.*salari/i, "salaire"],
    [/d[ée]claration|quittance|direction g[ée]n[ée]rale des imp[ôo]ts|re[çc]u de paiement.*imp[ôo]t|tva due|patente/i, "impot"],
    [/frais (bancaires|de tenue)|agios|commission(s)? bancaire/i, "frais_bancaires"],
    [/ordinateur|laptop|portable hp|dell|lenovo|imprimante|serveur|onduleur/i, "immo_informatique"],
    [/v[ée]hicule|voiture|moto(cyclette)?|camion|pick-?up/i, "immo_vehicule"],
    [/bureau en bois|armoire|chaise|fauteuil|mobilier|table de r[ée]union/i, "immo_mobilier"],
    [/essence|gasoil|gas-oil|carburant|super sans plomb|station[- ]service/i, "carburant"],
    [/sbee|[ée]lectricit[ée]|kwh/i, "electricite"], [/soneb|eau potable|m3/i, "eau"],
    [/loyer|bail|location de (bureau|local|magasin)/i, "loyer"],
    [/mtn|moov|celtiis|internet|forfait|t[ée]l[ée]phon/i, "telecom"],
    [/h[ôo]tel|restaurant|r[ée]ception|traiteur|repas/i, "reception"],
    [/assurance|prime d'assurance/i, "assurance"], [/honoraires|cabinet|avocat|notaire|expert-comptable/i, "honoraires"],
    [/billet d'avion|transport a[ée]rien|voyage|mission/i, "deplacement"], [/transport|fret|livraison/i, "transport"],
    [/r[ée]paration|entretien|maintenance|vidange/i, "entretien"], [/publicit|affiche|spot|impression de banderole/i, "publicite"],
    [/formation|s[ée]minaire/i, "formation"], [/licence|abonnement|logiciel|saas|h[ée]bergement web/i, "logiciel"],
    [/papier|rame|stylo|cartouche|toner|fournitures de bureau/i, "fournitures_bureau"],
  ];
  SC.analyserTexte = (txt) => {
    const a = { source: "texte" }; const t = String(txt || "");
    for (const [re, cat] of SC.MOTS) if (re.test(t)) { if (cat === "non") { a.comptabilisable = false; a.raison = "Document préparatoire (devis, proforma, bon de commande ou de livraison) : il ne constate pas une opération à comptabiliser."; } else if (cat === "salaire") a.sens = "salaire"; else if (cat === "impot") a.sens = "impot"; else if (!a.categorie) a.categorie = cat; }
    const d = t.match(/\b(\d{2})[\/.-](\d{2})[\/.-](\d{4})\b/) || t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/); if (d) a.date = d[1].length === 4 ? d[1] + "-" + d[2] + "-" + d[3] : d[3] + "-" + d[2] + "-" + d[1];
    const ifu = t.match(/\b(?:IFU|NIF|N°\s*IFU)[^0-9]{0,10}(\d{13})\b/i) || t.match(/\b([0-3]\d{12})\b/); if (ifu) a.ifu = ifu[1];
    const mc = t.match(/code\s*mecef(?:\s*\/\s*dgi)?[^A-Z0-9]{0,15}([A-Z0-9-]{20,29})/i) || t.match(/(?:n[°o]|num[ée]ro|code)\s*(?:de\s*la\s*)?(?:fne|facture\s*normalis[ée]e)[^A-Z0-9]{0,15}([A-Z0-9-]{8,32})/i); if (mc) a.codeMecef = mc[1].replace(/-/g, "");
    const nim = t.match(/\bNIM[^A-Z0-9]{0,6}([A-Z]{2}\d{8})\b/i); if (nim) a.nim = nim[1];
    const num = t.match(/(?:facture|re[çc]u|ticket|invoice)\s*(?:n[°o]|num[ée]ro|#)\s*[:.]?\s*([A-Z0-9][A-Z0-9\/._-]{1,24})/i); if (num) a.numero = num[1];
    a.ttc = chercheMontant(t, ["total\\s*ttc", "montant\\s*ttc", "net\\s*[àa]\\s*payer", "total\\s*[àa]\\s*payer", "montant\\s*total", "total"]);
    a.tva = chercheMontant(t, ["total\\s*tva", "montant\\s*tva", "tva\\s*\\(?\\s*18\\s*%?\\)?", "tva"]);
    a.ht = chercheMontant(t, ["total\\s*h\\.?t", "montant\\s*h\\.?t", "sous-total", "base\\s*imposable"]);
    a.aib = chercheMontant(t, ["aib"]);
    if (/\bfacture\b|\bre[çc]u\b|\bticket\b|invoice/i.test(t) && a.comptabilisable !== false && (a.ttc || a.ht)) a.comptabilisable = true;
    const premiere = t.split(/\n/).map(x => x.trim()).find(x => /[A-Za-z]{3}/.test(x) && x.length < 60); if (premiere) a.tiersNom = premiere;
    return a;
  };

  // ---------- montants cohérents ----------
  SC.completer = (D, a) => {
    const taux = a.tauxTva != null ? a.tauxTva : (a.tva === 0 ? 0 : E.tvaDefaut(D) || 0);
    const r = x => E.round(x, E.dec(D));
    if (a.ttc != null && a.ht == null && a.tva == null) { a.ht = r(a.ttc / (1 + taux / 100)); a.tva = r(a.ttc - a.ht); }
    else if (a.ht != null && a.tva == null && a.ttc == null) { a.tva = r(a.ht * taux / 100); a.ttc = r(a.ht + a.tva); }
    else if (a.ht != null && a.tva != null && a.ttc == null) a.ttc = r(a.ht + a.tva);
    else if (a.ttc != null && a.tva != null && a.ht == null) a.ht = r(a.ttc - a.tva);
    else if (a.ttc != null && a.ht != null && a.tva == null) a.tva = r(a.ttc - a.ht);
    a.tauxTva = a.ht ? E.round(a.tva / a.ht * 100, 2) : taux;
    const alertes = [];
    if (a.ht != null && a.tva != null && a.ttc != null && Math.abs(a.ht + a.tva - a.ttc) > 1) alertes.push("Les montants lus ne sont pas cohérents (HT + TVA ≠ TTC) : vérifiez-les.");
    return alertes;
  };

  // ---------- écriture proposée ----------
  // ---------- règles fiscales par pays (Bénin d'abord, puis zones UEMOA / CEMAC et autres) ----------
  // ndZone : catégories dont la TVA n'est pas récupérable (directives TVA UEMOA et CEMAC : logement, restauration, réceptions,
  // spectacles ; véhicules de transport de personnes ; produits pétroliers non revendus) ; facture : facture électronique
  // exigée pour déduire la TVA ; alerte : obligation annoncée sans effet bloquant.
  SC.REGLES = {
    BJ: { facture: "facture normalisée e-MECeF (code MECeF et QR code)", source: "CGI Bénin" },
    CI: { facture: "facture normalisée électronique (FNE)", source: "annexe fiscale 2025, arrêté n° 0337 du 9 mai 2025" },
    CD: { facture: "facture normalisée (dispositif électronique fiscal homologué)", source: "décret n° 23/010, obligation au 1er décembre 2025" },
    TG: { alerte: "Togo : la facture électronique certifiée (loi de finances 2026) remplace progressivement la facture normalisée papier ; vérifiez que la pièce est normalisée.", source: "LF 2026" },
  };
  SC.zone = D => ((window.FISCAL_PAYS && FISCAL_PAYS.profil(D.pays)) || {}).zone || "";
  SC.regle = D => Object.assign({ nd: ["UEMOA", "CEMAC"].includes(SC.zone(D)) ? ["carburant", "reception", "immo_vehicule"] : D.pays === "FR" ? ["immo_vehicule", "reception_partielle"] : [] }, SC.REGLES[D.pays] || {});
  SC.tauxTva = D => { const t = E.tvaDefaut(D); if (t) return t; const p = window.FISCAL_PAYS && FISCAL_PAYS.profil(D.pays); return p && p.tva ? p.tva.taux : 0; };

  // ---------- écriture proposée ----------
  // Achats, immobilisations, frais et ventes passent par la même mécanique que les factures (E.facEcriture) : comptes de liaison
  // des Paramètres (fournisseur, client, achats, ventes, TVA, AIB), compte de TVA des taxes du dossier, compte du tiers s'il en a un.
  // Le règlement comptant passe par celle des règlements (E.regEcriture : banque ou caisse de liaison). Le scanner ajoute le compte
  // de charge ou d'immobilisation selon la nature de la dépense et les règles de TVA du pays.
  SC.proposer = (D, a) => {
    const al = []; const r = x => E.round(E.num(x), E.dec(D)); const R = SC.regle(D);
    if (a.comptabilisable === false) return { lignes: [], alertes: [a.raison || "Pièce non comptabilisable."], jrn: "" };
    if (a.tauxTva == null && a.tva == null && a.ht == null) a.tauxTva = SC.tauxTva(D);
    al.push(...SC.completer(D, a));
    const ht = r(a.ht), tva = r(a.tva), aib = r(a.aib || 0), taux = a.tauxTva != null ? a.tauxTva : SC.tauxTva(D);
    const tiersTrouve = SC.trouverTiers(D, a);
    const lib = (a.libelle || [SC.CAT[a.categorie] ? SC.CAT[a.categorie].l : "", a.tiersNom, a.numero ? "n° " + a.numero : ""].filter(Boolean).join(" · ")).slice(0, 120);
    const modeReg = { caisse: "Espèces", banque: "Virement", mobile: "Mobile Money" }[a.paiement];
    let L = [], jrn = "";
    if (a.sens === "vente" || a.sens === "achat" || a.sens === "immo" || a.sens === "banque") {
      const vente = a.sens === "vente";
      const cat = vente ? null : a.categorie || (a.sens === "immo" ? "immo_informatique" : a.sens === "banque" ? "frais_bancaires" : "marchandises"); const C = SC.CAT[cat] || {};
      let deductible = true; const motifs = [];
      if (!vente) {
        if (R.nd.includes(cat) && tva) motifs.push((C.nd || "TVA non récupérable sur cette dépense") + (R.source ? " (" + R.source + ")." : "."));
        if (R.facture && tva && !a.codeMecef) motifs.push("Pas de " + R.facture + " lue : la TVA n'est déductible que sur ce type de facture.");
        deductible = a.tvaDeductible != null ? a.tvaDeductible : !motifs.length;
        if (!deductible && tva) al.push("TVA incorporée au coût : " + (motifs.join(" ") || "choix de l'utilisateur."));
      } else if (R.facture && !a.codeMecef) al.push("Vente : la facture doit être émise en " + R.facture + ". Utilisez plutôt Ventes › Nouvelle facture pour l'émettre" + (D.pays === "BJ" ? " et la normaliser." : "."));
      if (R.alerte) al.push(R.alerte);
      const compteHT = vente ? (a.categorie === "services" ? SC.compteVente(D, true) : E.liaison(D, 2)) : SC.compteCat(D, cat);
      const pctAib = ht ? E.round(aib / ht * 100, 2) : 0;
      const f = { id: "scan", type: vente ? "V" : "A", nature: "FAC", num: a.numero || "scan", date: a.date, tiers: tiersTrouve, tvaDef: deductible || vente ? taux : 0, aib: pctAib,
        lignes: [{ des: lib, qte: 1, pu: deductible || vente ? ht : r(ht + tva), tva: deductible || vente ? taux : 0, remise: 0, compte: compteHT }] };
      const e = E.facEcriture(D, f); jrn = e.jrn; L = e.lignes.map(l => ({ ...l }));
      // immobilisation : TVA sur immobilisations et fournisseur d'investissements (si le tiers n'a pas son propre compte)
      if (C.i) { const ctva = SC.cpt(D, ["4451"], ["44562"]); const cfi = SC.cpt(D, ["481"], ["404"]);
        L.forEach(l => { if (ctva && l.compte === E.compteTVA(D, "A", taux) && l.d) l.compte = ctva; if (cfi && l.compte === E.liaison(D, 4) && l.c) l.compte = cfi; });
        al.push("Immobilisation : pensez à créer la fiche dans Gestion › Immobilisations (date de mise en service, durée) pour calculer les amortissements."); }
      else if (C.s && !vente) { const cs = SC.cpt(D, ["4454"], []); if (cs) L.forEach(l => { if (l.compte === E.compteTVA(D, "A", taux) && l.d) l.compte = cs; }); }
      // écart d'arrondi éventuel avec le TTC lu (la facture recalcule la TVA à partir du HT)
      const net = L.filter(l => vente ? l.d && l.compte !== E.liaison(D, 20) : l.c && l.compte !== E.liaison(D, 19)).reduce((s0, l) => s0 + (vente ? l.d : l.c), 0);
      if (a.ttc != null && Math.abs(net - r(a.ttc + aib)) > 1) al.push("Le total recalculé (" + E.fmt(net) + ") diffère du TTC lu (" + E.fmt(a.ttc) + ") : vérifiez le taux de TVA.");
      // payé comptant : règlement immédiat (banque ou caisse des comptes de liaison), le tiers est soldé
      if (modeReg) { const rg = E.regEcriture(D, { sens: vente ? "Encaissement" : "Décaissement", tiers: tiersTrouve, montant: net, mode: modeReg, date: a.date, lib: lib });
        L = L.concat(rg.lignes.map(l => ({ ...l }))); }
    } else if (a.sens === "salaire") {
      jrn = E.jrnDefaut(D, "paie"); const s0 = a.salaire || {}; const brut = r(s0.brut || ht || a.ttc), cnss = r(s0.cnssSalarie || 0), its = r(s0.its || 0), pat = r(s0.cnssPatronale || 0), net = r(s0.net || brut - cnss - its);
      // comptes de liaison de la paie (Paramètres) : salaires bruts, organismes sociaux, rémunérations dues, impôt sur salaires, charges patronales
      L.push({ compte: E.liaison(D, 9), d: brut, c: 0 });
      if (cnss) L.push({ compte: E.liaison(D, 10), d: 0, c: cnss }); if (its) L.push({ compte: E.liaison(D, 18), d: 0, c: its });
      L.push({ compte: E.liaison(D, 11), d: 0, c: net });
      if (pat) L.push({ compte: E.liaison(D, 21), d: pat, c: 0 }, { compte: E.liaison(D, 10), d: 0, c: pat });
      if (modeReg) L.push({ compte: E.liaison(D, 11), d: net, c: 0 }, { compte: E.liaison(D, modeReg === "Espèces" ? 8 : 7), d: 0, c: net });
      if (Math.abs(brut - cnss - its - net) > 1) al.push("Brut − retenues ≠ net : complétez les retenues (autres cotisations, avances).");
      al.push("Pour la paie, le module Gestion › Paie calcule et comptabilise les bulletins (barème du pays) : utilisez-le de préférence.");
    } else if (a.sens === "impot") {
      jrn = E.jrnDefaut(D, "od"); const nat = String(a.impotNature || "").toLowerCase();
      const c = /tva|iva|tps/.test(nat) ? SC.cpt(D, ["4441"], ["44551"]) || E.liaison(D, 3) : /its|irpp|ir\b|salaire|irsa/.test(nat) ? E.liaison(D, 18) : /cnss|social|ipres|cnps/.test(nat) ? E.liaison(D, 10) : /is\b|imp[ôo]t sur (les )?soci[ée]t[ée]s|bic|acompte|aib|imf|minimum/.test(nat) ? SC.cpt(D, ["441"], ["444"]) : SC.cpt(D, ["641", "64"], ["635"]);
      const m = r(a.ttc || ht); L.push({ compte: c, d: m, c: 0 }, { compte: E.liaison(D, modeReg === "Espèces" ? 8 : 7), d: 0, c: m });
      al.push("Paiement d'impôt : vérifiez le compte (dette fiscale soldée ou charge de l'exercice) selon la déclaration.");
    }
    L.forEach(l => { l.lib = lib || l.lib; l.d = r(l.d); l.c = r(l.c); });
    const td = L.reduce((x, l) => x + l.d, 0), tc = L.reduce((x, l) => x + l.c, 0); if (Math.abs(td - tc) > 0.005) al.push("Écriture déséquilibrée (" + E.fmt(td - tc) + ") : complétez les montants.");
    if (!tiersTrouve && ["achat", "immo", "vente", "banque"].includes(a.sens) && !modeReg) al.push("Tiers non reconnu" + (a.tiersNom ? " (« " + a.tiersNom + " »)" : "") + " : choisissez-le dans le brouillon ou créez-le dans Clients et fournisseurs.");
    const dbl = a.numero && S.vals("pieces").find(p => p.ref && p.ref === a.numero && Math.abs(E.pieceTotaux(p).td - td) < 1); if (dbl) al.push("Une pièce porte déjà cette référence et ce montant (" + dbl.num + ") : doublon possible.");
    if (a.date && (a.date < D.exoDebut || a.date > D.exoFin)) al.push("Date hors de l'exercice en cours (" + E.fdate(D.exoDebut) + " – " + E.fdate(D.exoFin) + ").");
    if (famille(D) === "x") al.push("Référentiel " + D.ref + " : comptes de liaison des Paramètres utilisés pour la nature de la dépense ; ajustez si besoin.");
    return { lignes: L, alertes: al, jrn, lib };
  };
  SC.cpt = (D, o, p) => choisir(D, famille(D) === "p" ? p : famille(D) === "o" ? o : []);
  SC.compteVente = (D, services) => SC.cpt(D, services ? ["706"] : ["701"], services ? ["706"] : ["707"]) || E.liaison(D, 2);
  SC.trouverTiers = (D, a) => {
    const T = S.vals("tiers"); if (a.ifu) { const t = T.find(x => String(x.nif || "").replace(/\D/g, "") === String(a.ifu)); if (t) return t.id; }
    if (a.tiersNom) { const n = a.tiersNom.toLowerCase().replace(/[^a-z0-9]/g, ""); const t = n.length > 3 && T.find(x => { const m = String(x.nom || "").toLowerCase().replace(/[^a-z0-9]/g, ""); return m.length > 3 && (m.includes(n) || n.includes(m)); }); if (t) return t.id; }
    return "";
  };

  // ---------- images : réduction pour l'analyse et la conservation du justificatif ----------
  const versImage = (blob, max = 1600, q = 0.8) => new Promise((res, rej) => { const img = new Image(); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); res({ canvas: c, dataUrl: c.toDataURL("image/jpeg", q) }); URL.revokeObjectURL(img.src); }; img.onerror = () => rej(new Error("Image illisible.")); img.src = URL.createObjectURL(blob); });
  const qrImage = async (source) => { try { if (!("BarcodeDetector" in window)) return null; const det = new BarcodeDetector({ formats: ["qr_code"] }); const r = await det.detect(source); for (const x of r) { const q = SC.lireQR(x.rawValue); if (q) return q; } } catch (e) {} return null; };
  // texte d'une photo sur l'appareil : OCR intégré à Windows (application installée), sinon détecteur de texte du navigateur s'il existe
  const texteImage = async (source, dataUrl) => {
    try { if (window.nexaNatif && nexaNatif.ocr && dataUrl) { const t = await nexaNatif.ocr(dataUrl); if (t && t.trim()) return t; } } catch (e) {}
    try { if (!("TextDetector" in window)) return ""; const r = await new TextDetector().detect(source); return r.map(x => x.rawValue).join("\n"); } catch (e) { return ""; } };
  const textePdf = async (buf) => { const pdf = await LECTEURS.pdf(buf); const lignes = new Map(); for (const it of pdf.items || []) { const k = it.p + ":" + Math.round(it.y); lignes.set(k, (lignes.get(k) || []).concat([it])); } return [...lignes.values()].map(l => l.sort((a, b) => a.x - b.x).map(i => i.t).join(" ")).join("\n"); };

  // ---------- analyse complète d'un fichier ----------
  SC.analyser = async (D, fichier, indices = {}) => {
    let a = {}; const traces = []; let image = null;
    const estPdf = !!fichier && (/pdf$/i.test(fichier.type) || /\.pdf$/i.test(fichier.name || ""));
    if (!fichier) traces.push("saisie manuelle");
    else if (estPdf) { const buf = await fichier.arrayBuffer(); const txt = await textePdf(buf).catch(() => ""); if (txt.trim()) { a = SC.analyserTexte(txt); a.texte = txt.slice(0, 4000); traces.push("texte du PDF lu"); } else traces.push("PDF sans texte (scanné)"); }
    else { image = await versImage(fichier); const q = await qrImage(image.canvas); if (q) { Object.assign(a, { codeMecef: q.codeMecef, nim: q.nim, ifu: q.ifuVendeur, date: q.date, comptabilisable: true }); traces.push("QR code e-MECeF lu"); } const txt = await texteImage(image.canvas, image.dataUrl); if (txt) { a = { ...SC.analyserTexte(txt), ...a }; a.texte = txt.slice(0, 4000); traces.push("texte de la photo lu sur l'appareil"); } }
    // analyse en ligne (lecture complète de la pièce) si le service est disponible
    if (fichier && navigator.onLine && window.SYNC && SYNC.analyserPiece) {
      try { const base64 = estPdf ? await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(fichier); }) : image.dataUrl.split(",")[1];
        const j = await SYNC.analyserPiece({ type: estPdf ? "application/pdf" : "image/jpeg", data: base64, pays: D.pays, ref: D.ref, devise: D.devise, ifuDossier: D.ifu || "", indices });
        if (j && j.analyse) { a = { ...a, ...SC.depuisServeur(j.analyse), ...(a.codeMecef ? { codeMecef: a.codeMecef, nim: a.nim } : {}) }; traces.push("pièce analysée en ligne"); } }
      catch (e) { traces.push("analyse en ligne indisponible (" + e.message + ")"); }
    }
    // indications de l'utilisateur : elles priment
    if (indices.type && indices.type !== "auto") { a.sens = { achat: "achat", immo: "immo", vente: "vente", salaire: "salaire", impot: "impot", banque: "banque", autre: "achat" }[indices.type]; if (indices.type === "banque") a.categorie = "frais_bancaires"; if (indices.type === "immo" && !(SC.CAT[a.categorie] || {}).i) a.categorie = "immo_informatique"; a.comptabilisable = true; }
    if (indices.ttc) { a.ttc = E.num(indices.ttc); a.ht = a.tva = null; }
    if (indices.tiers) a.tiersNom = indices.tiers;
    if (indices.paiement) a.paiement = indices.paiement;
    if (!a.sens) a.sens = a.ifu && D.ifu && String(a.ifu) === String(D.ifu).replace(/\D/g, "") ? "vente" : (SC.CAT[a.categorie] || {}).i ? "immo" : "achat";
    if (a.comptabilisable == null) a.comptabilisable = !!(a.ttc || a.ht);
    if (!a.date) a.date = E.today();
    if (!a.paiement) a.paiement = "credit";
    if (fichier && !estPdf && !a.ttc && !a.ht && !a.codeMecef && !(indices && indices.ttc)) { a.illisible = true; traces.push("photo non lue : indiquez le montant TTC (l'analyse en ligne lit les photos quand l'éditeur l'a activée)"); }
    a.traces = traces; a.image = image ? image.dataUrl : null;
    return a;
  };
  // réponse du service d'analyse en ligne → format interne
  SC.depuisServeur = (x) => {
    const n = v => v == null || v === "" ? null : E.num(v); const sens = { achat: "achat", vente: "vente", salaire: "salaire", impot: "impot", banque: "banque", immobilisation: "immo" }[x.sens] || null;
    return { comptabilisable: x.comptabilisable !== false, raison: x.raison || "", typeDocument: x.type_document || "", sens, categorie: SC.CAT[x.categorie] ? x.categorie : null, date: /^\d{4}-\d{2}-\d{2}$/.test(x.date || "") ? x.date : null,
      numero: x.numero || "", tiersNom: x.tiers_nom || "", ifu: x.tiers_ifu || "", ht: n(x.montant_ht), tva: n(x.montant_tva), tauxTva: n(x.taux_tva), ttc: n(x.montant_ttc), aib: n(x.aib), codeMecef: x.code_mecef || "", nim: x.nim || "",
      paiement: { especes: "caisse", banque: "banque", virement: "banque", cheque: "banque", mobile_money: "mobile", carte: "banque", credit: "credit" }[x.mode_paiement] || null,
      salaire: x.salaire ? { brut: n(x.salaire.brut), net: n(x.salaire.net), cnssSalarie: n(x.salaire.cnss_salarie), its: n(x.salaire.its), cnssPatronale: n(x.salaire.cnss_patronale) } : null,
      impotNature: x.impot && x.impot.nature || "", confiance: n(x.confiance), libelle: x.libelle || "" };
  };

  // ---------- page ----------
  const P = window.PAGES;
  P.scan = { render(host) {
    const D = S.cur; const A = window.APP; const st = SC._etat = SC._etat || {};
    const ro = A.lectureSeule();
    host.innerHTML = A.entete("Scanner une pièce", "Photographiez ou choisissez une facture, un reçu, un bulletin, une quittance : la pièce est analysée, puis une écriture est proposée en brouillon", "") +
      (ro ? `<div class="banner warn">Lecture seule : le scanner ne peut pas créer d'écriture ici.</div>` : "") +
      `<div class="scan-zone"><div class="card"><div class="ch">1. La pièce</div>
        <div class="actions" style="flex-wrap:wrap">${U.btn("Prendre une photo", "pri", "photo")}${U.btn("Caméra en direct", "sec", "camera")}${U.btn("Choisir un fichier (image ou PDF)", "sec", "fichier")}</div>
        <div id="scanvue" style="margin-top:10px">${st.apercu ? `<img src="${st.apercu}" alt="Pièce scannée">` : st.nomFichier ? `<p class="mut">${U.esc(st.nomFichier)}</p>` : `<p class="mut sm">Aucune pièce. Sur téléphone, « Prendre une photo » ouvre l'appareil photo.</p>`}</div></div>
      <div class="card form"><div class="ch">2. Indications (facultatives)</div><div class="fg">
        ${U.field({ k: "type", l: "Type d'opération", t: "sel", o: SC.TYPES.map(x => ({ v: x[0], t: x[1] })), v: st.indices && st.indices.type || "auto", w: "half" })}
        ${U.field({ k: "paiement", l: "Règlement", t: "sel", o: [{ v: "", t: "Détecter" }, ...SC.PAIEMENTS.map(x => ({ v: x[0], t: x[1] }))], v: st.indices && st.indices.paiement || "", w: "half" })}
        ${U.field({ k: "ttc", l: "Montant TTC (si la photo est peu lisible)", t: "num", v: st.indices && st.indices.ttc || "", w: "half" })}
        ${U.field({ k: "tiers", l: "Fournisseur ou client", v: st.indices && st.indices.tiers || "", w: "half" })}</div>
        <div class="actions"><span class="grow"></span>${U.btn("Analyser la pièce", "pri", "analyser")}</div><p class="mut sm" id="scanst"></p></div></div>
      <div id="scanres" style="margin-top:14px"></div>`;
    const vue = host.querySelector("#scanvue"); const etat = host.querySelector("#scanst");
    const prendre = (f) => { if (!f) return; st.fichier = f; st.nomFichier = f.name; st.analyse = null; if (/^image\//.test(f.type)) { const r = new FileReader(); r.onload = () => { st.apercu = r.result; vue.innerHTML = `<img src="${st.apercu}" alt="Pièce scannée">`; }; r.readAsDataURL(f); } else { st.apercu = null; vue.innerHTML = `<p>${U.esc(f.name)}</p>`; } host.querySelector("#scanres").innerHTML = ""; };
    const choisirFichier = (capture) => { const i = document.createElement("input"); i.type = "file"; i.accept = capture ? "image/*" : "image/*,application/pdf"; if (capture) i.setAttribute("capture", "environment"); i.onchange = () => prendre(i.files[0]); i.click(); };
    const stopper = () => { if (st.flux) { st.flux.getTracks().forEach(t => t.stop()); st.flux = null; } };
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "photo") return choisirFichier(true);
      if (a === "fichier") return choisirFichier(false);
      if (a === "camera") {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return choisirFichier(true);
        stopper(); st.flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 } }, audio: false });
        vue.innerHTML = `<video autoplay playsinline muted></video><div class="actions">${U.btn("Capturer", "pri", "capturer")}${U.btn("Fermer la caméra", "sec", "stop")}</div>`; const v = vue.querySelector("video"); v.srcObject = st.flux; return;
      }
      if (a === "stop") { stopper(); vue.innerHTML = `<p class="mut sm">Caméra fermée.</p>`; return; }
      if (a === "capturer") { const v = vue.querySelector("video"); const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0); stopper(); const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.9)); return prendre(new File([b], "photo_" + Date.now() + ".jpg", { type: "image/jpeg" })); }
      if (a === "analyser") {
        if (!st.fichier && !U.formVals(host).ttc) throw new Error("Prenez une photo ou choisissez un fichier (ou indiquez au moins le montant TTC).");
        st.indices = U.formVals(host); etat.textContent = "Analyse en cours…";
        st.analyse = await SC.analyser(D, st.fichier || null, st.indices);
        etat.textContent = st.analyse.traces && st.analyse.traces.length ? "Lecture : " + st.analyse.traces.join(", ") + "." : "";
        return SC.resultat(host.querySelector("#scanres"), D);
      }
    });
    if (st.analyse) SC.resultat(host.querySelector("#scanres"), D);
  } };

  SC.resultat = (h, D) => {
    const st = SC._etat; const a = st.analyse; const A = window.APP;
    const dessiner = () => {
      const pr = SC.proposer(D, a); st.prop = pr;
      if (a.comptabilisable === false) { h.innerHTML = `<div class="card"><div class="banner warn"><b>Pièce non comptabilisable.</b> ${U.esc(a.raison || "")}</div><p class="mut sm">Classez-la avec le dossier de l'opération ; l'écriture sera passée à réception de la facture définitive.</p><div class="actions">${U.btn("C'est bien une pièce comptable", "sec", "forcer")}</div></div>`; return; }
      const cats = Object.entries(SC.CAT).map(([k, v]) => ({ v: k, t: v.l }));
      h.innerHTML = `<div class="g2e"><div class="card form"><div class="ch">3. Ce qui a été lu (modifiable)</div><div class="fg">
        ${U.field({ k: "sens", l: "Opération", t: "sel", o: [["achat", "Achat / dépense"], ["immo", "Immobilisation"], ["vente", "Vente"], ["salaire", "Salaire"], ["impot", "Impôt / déclaration"], ["banque", "Frais bancaires"]].map(x => ({ v: x[0], t: x[1] })), v: a.sens, w: "half" })}
        ${["achat", "immo", "banque"].includes(a.sens) ? U.field({ k: "categorie", l: "Nature de la dépense", t: "sel", o: cats, v: a.categorie || (a.sens === "immo" ? "immo_informatique" : a.sens === "banque" ? "frais_bancaires" : "marchandises"), w: "half" }) : a.sens === "impot" ? U.field({ k: "impotNature", l: "Impôt (TVA, ITS, CNSS, IS, patente…)", v: a.impotNature || "", w: "half" }) : ""}
        ${U.field({ k: "date", l: "Date de la pièce", t: "date", v: a.date, w: "q" })}${U.field({ k: "numero", l: "N° de la pièce", v: a.numero || "", w: "q" })}
        ${U.field({ k: "tiersNom", l: "Tiers", v: a.tiersNom || "", w: "half" })}
        ${U.field({ k: "ht", l: "Montant HT", t: "num", v: a.ht ?? "", w: "q" })}${U.field({ k: "tva", l: "TVA", t: "num", v: a.tva ?? "", w: "q" })}${U.field({ k: "ttc", l: "TTC", t: "num", v: a.ttc ?? "", w: "q" })}${U.field({ k: "aib", l: "AIB", t: "num", v: a.aib || "", w: "q" })}
        ${U.field({ k: "paiement", l: "Règlement", t: "sel", o: SC.PAIEMENTS.map(x => ({ v: x[0], t: x[1] })), v: a.paiement, w: "half" })}
        ${["achat", "immo", "banque"].includes(a.sens) ? U.field({ k: "tvaDeductible", l: "TVA récupérable", t: "sel", o: [{ v: "", t: "Selon les règles fiscales" }, { v: "1", t: "Oui" }, { v: "0", t: "Non (incorporée au coût)" }], v: a.tvaDeductible == null ? "" : a.tvaDeductible ? "1" : "0", w: "half" }) : ""}
        ${U.field({ k: "codeMecef", l: "Code de la facture normalisée (MECeF, FNE…)", v: a.codeMecef || "", w: "full" })}</div>
        ${a.confiance != null ? `<p class="mut sm">Confiance de la lecture : ${Math.round(a.confiance * 100)} %</p><div class="scan-conf"><i style="width:${Math.round(a.confiance * 100)}%"></i></div>` : ""}</div>
        <div class="card"><div class="ch">4. Écriture proposée (brouillon)</div><p class="mut sm">Journal ${U.esc(pr.jrn)} · ${U.esc(pr.lib || "")}</p>
        <table class="t"><thead><tr><th>Compte</th><th>Intitulé</th><th>Tiers</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${pr.lignes.map(l => `<tr><td class="mono">${U.esc(l.compte || "?")}</td><td>${U.esc(E.libCompte(D, l.compte) || "")}</td><td>${U.esc(l.tiers || "")}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td></tr>`).join("")}</tbody></table>
        ${pr.alertes.map(x => `<div class="banner warn" style="margin-top:8px">${U.esc(x)}</div>`).join("")}
        <div class="actions" style="margin-top:10px"><span class="grow"></span>${A.lectureSeule() ? "" : U.btn("Créer l'écriture en brouillon", "pri", "creer")}</div>
        <p class="mut sm">L'écriture reste en brouillon : contrôlez-la (pièce, comptes, TVA) puis validez-la dans Comptabilité › Brouillons.</p></div></div>`;
    };
    dessiner();
    h.onchange = e => { if (!e.target.name) return; const v = U.formVals(h); const n = x => x === "" || x == null ? null : E.num(x);
      Object.assign(a, { sens: v.sens, categorie: v.categorie || a.categorie, impotNature: v.impotNature ?? a.impotNature, date: v.date, numero: v.numero, tiersNom: v.tiersNom, aib: n(v.aib), paiement: v.paiement, codeMecef: v.codeMecef, tvaDeductible: v.tvaDeductible === "" || v.tvaDeductible == null ? null : v.tvaDeductible === "1" });
      if (["ht", "tva", "ttc"].includes(e.target.name)) { a.ht = n(v.ht); a.tva = n(v.tva); a.ttc = n(v.ttc); if (e.target.name === "ttc") a.ht = a.tva = null; if (e.target.name === "ht") a.ttc = a.tva = null; }
      if (e.target.name === "sens" && v.sens === "immo" && !(SC.CAT[a.categorie] || {}).i) a.categorie = "immo_informatique";
      dessiner(); };
    h.onclick = e => A.action(async () => {
      const act = e.target.closest("[data-act]")?.dataset.act; if (!act) return;
      if (act === "forcer") { a.comptabilisable = true; return dessiner(); }
      if (act === "creer") {
        const pr = st.prop; if (!pr.lignes.length) throw new Error("Aucune écriture à créer.");
        if (pr.lignes.some(l => !l.compte)) throw new Error("Un compte manque dans l'écriture proposée.");
        S.assurerComptes(pr.lignes.map(l => l.compte));
        const pc = S.enregistrerPiece({ jrn: pr.jrn, date: a.date, lib: pr.lib, ref: a.numero || "", lignes: pr.lignes, scan: { mecef: a.codeMecef || "", nim: a.nim || "", sources: a.traces || [] } }, "brouillon");
        if (st.apercu || a.image) { try { await S.ecrireCle("justif_" + pc.id, a.image || st.apercu); } catch (x) {} }
        U.toast("Brouillon " + pc.num + " créé. Contrôlez-le puis validez-le.");
        SC._etat = {}; location.hash = "#/sai/" + pc.id;
      }
    });
  };
})();

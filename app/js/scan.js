/* NexaCompta — scanner de pièces : photo (appareil photo de l'appareil) ou fichier → analyse → écriture proposée en BROUILLON.
   Étapes : 1) lecture (QR code e-MECeF, texte des PDF, analyse en ligne si disponible) ; 2) la pièce est-elle comptabilisable et de quelle
   opération s'agit-il (achat et type d'achat, immobilisation, vente, salaire, impôt, frais bancaires…) ; 3) écriture conforme au référentiel
   du dossier (comptes du plan, TVA récupérable ou non selon la fiscalité du pays) enregistrée en brouillon : rien n'est validé sans contrôle humain. */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI;
  const SC = window.SCAN = {};

  // ---------- catégories d'opérations ----------
  // o : comptes SYSCOHADA (et référentiels OHADA) ; p : PCG (France, Madagascar) ; s : service (TVA sur services) ; i : immobilisation ; nd : TVA non récupérable (Bénin)
  // tr : transport (TVA sur transport) ; v : véhicule utilitaire ; nd : TVA non récupérable (règles du pays, SC.regle)
  SC.CAT = {
    marchandises: { l: "Achat de marchandises (revente)", o: ["6011", "601"], p: ["607"] },
    matieres: { l: "Matières premières", o: ["6021", "602"], p: ["601"] },
    frais_achat: { l: "Frais sur achats : droits de douane, fret, assurance import", o: ["6015", "601"], p: ["6087", "608"] },
    frais_transit: { l: "Frais sur achats : honoraires du transitaire, manutention", o: ["6015", "601"], p: ["6087", "608"], s: 1 },
    consommables: { l: "Matières et fournitures consommables", o: ["6041", "604"], p: ["6022", "602", "606"] },
    produits_entretien: { l: "Produits d'entretien", o: ["6043", "604"], p: ["6063", "606"] },
    fournitures_bureau: { l: "Fournitures de bureau", o: ["6047", "604"], p: ["6064", "606"] },
    petit_materiel: { l: "Petit matériel et outillage (sous le seuil d'immobilisation)", o: ["6056", "605"], p: ["6063", "606"] },
    carburant: { l: "Carburant des véhicules", o: ["6042", "604"], p: ["6061", "606"], nd: "TVA sur le carburant des véhicules non récupérable (CGI Bénin art. 247-2°)" },
    carburant_groupe: { l: "Carburant d'un groupe électrogène ou d'une machine", o: ["6042", "604"], p: ["6061", "606"] },
    eau: { l: "Eau", o: ["6051", "605"], p: ["6061", "606"] },
    electricite: { l: "Électricité", o: ["6052", "605"], p: ["6061", "606"] },
    transport: { l: "Transport sur achats", o: ["611"], p: ["6241", "624"], s: 1, tr: 1 },
    loyer: { l: "Loyer de bâtiment", o: ["6222", "622"], p: ["6132", "613"], s: 1 },
    entretien: { l: "Entretien et réparations (véhicules utilitaires, matériel), pièces comprises", o: ["6242", "624"], p: ["6155", "615"], s: 1 },
    entretien_tourisme: { l: "Entretien, pièces et accessoires de véhicules de tourisme", o: ["6242", "624"], p: ["6155", "615"], s: 1, nd: "TVA non récupérable sur les pièces, accessoires et services des véhicules de tourisme (CGI Bénin art. 247-1° et 7°)" },
    entretien_batiment: { l: "Entretien et réparations des locaux", o: ["6241", "624"], p: ["6152", "615"], s: 1 },
    assurance: { l: "Assurance multirisque, responsabilité", o: ["6251", "625"], p: ["616"] },
    assurance_vehicule: { l: "Assurance des véhicules", o: ["6252", "625"], p: ["6163", "616"] },
    deplacement: { l: "Voyages, déplacements et hébergement", o: ["6181", "618"], p: ["6251", "625"], s: 1, nd: "TVA non récupérable sur les dépenses de déplacement et d'hébergement (CGI Bénin art. 247-3°)" },
    telecom: { l: "Téléphone", o: ["6281", "628"], p: ["626"], s: 1 },
    internet: { l: "Internet et autres télécommunications", o: ["6288", "628"], p: ["626"], s: 1 },
    honoraires: { l: "Honoraires (expert-comptable, avocat, notaire)", o: ["6324", "632"], p: ["6226", "622"], s: 1 },
    publicite: { l: "Publicité", o: ["627"], p: ["623"], s: 1 },
    frais_bancaires: { l: "Frais bancaires", o: ["631"], p: ["627"], s: 1 },
    reception: { l: "Réceptions, restauration, hébergement", o: ["6383", "638"], p: ["6257", "625"], s: 1, nd: "TVA sur réceptions, restauration et hébergement non récupérable" },
    formation: { l: "Formation du personnel", o: ["633"], p: ["6333", "633"], s: 1 },
    logiciel: { l: "Abonnement ou maintenance de logiciel", o: ["6343", "634"], p: ["6516", "651"], s: 1 },
    travaux: { l: "Travaux (bâtiment, aménagement, génie civil) en charge", o: ["6241", "624"], p: ["6152", "615"], s: 1 },
    autres_services: { l: "Autres prestataires (gardiennage, nettoyage…)", o: ["6327", "638"], p: ["6228", "622"], s: 1 },
    immo_informatique: { l: "Immobilisation : matériel informatique", o: ["2442", "244"], p: ["2183"], i: 1 },
    immo_bureau: { l: "Immobilisation : matériel de bureau, climatisation", o: ["2441", "244"], p: ["2183"], i: 1 },
    immo_mobilier: { l: "Immobilisation : mobilier", o: ["2444", "244"], p: ["2184"], i: 1 },
    immo_materiel: { l: "Immobilisation : matériel et outillage industriel", o: ["2411", "241"], p: ["2154", "215"], i: 1 },
    immo_vehicule: { l: "Immobilisation : véhicule de tourisme", o: ["2451", "245"], p: ["2182"], i: 1, nd: "TVA sur véhicules de tourisme non récupérable (CGI Bénin art. 247-1°)" },
    immo_vehicule_utilitaire: { l: "Immobilisation : véhicule utilitaire (camion, pick-up, moto de livraison)", o: ["2451", "245"], p: ["2182"], i: 1, v: 1 },
    immo_logiciel: { l: "Immobilisation : logiciel (licence perpétuelle)", o: ["2131", "213"], p: ["2051", "205"], i: 1 },
    immo_batiment: { l: "Immobilisation : construction achevée", o: ["2313", "231"], p: ["213"], i: 1 },
    immo_en_cours: { l: "Immobilisation en cours (construction)", o: ["2391", "239"], p: ["231"], i: 1 },
  };

  // natures des ventes (lignes d'une facture émise par l'entreprise)
  SC.VCAT = {
    v_marchandises: { l: "Vente de marchandises", o: ["7011", "701"], p: ["707"] },
    v_produits: { l: "Vente de produits finis", o: ["7021", "702"], p: ["701"] },
    v_services: { l: "Prestations de services", o: ["706"], p: ["706"] },
    v_travaux: { l: "Travaux facturés", o: ["705"], p: ["704"] },
    v_accessoires: { l: "Produits accessoires (locations, refacturations, commissions)", o: ["707"], p: ["708"] },
  };
  SC.compteVenteCat = (D, cat) => { if (!SC.VCAT[cat] || cat === "v_marchandises") return E.liaison(D, 2); const c = SC.VCAT[cat]; return SC.cpt(D, c.o, c.p) || E.liaison(D, 2); }; // marchandises : compte « Ventes » des Paramètres
  // ---------- AIB (Bénin, CGI 2026, art. 131 et suivants ; note circulaire DGI du 3 mars 2022) ----------
  // Retenu par l'entreprise au réel sur ce qu'elle paie à ses prestataires : 3 % services, 1 % travaux (base HT de la facture, biens et main-d'œuvre
  // compris), 5 % si le prestataire n'a pas d'IFU. Facturé par le vendeur sur les achats de biens (1 %, 5 % sans IFU) : acompte supporté (4411).
  // Dispenses : eau et électricité, prestataires de la liste annuelle de la DGI, AIB déjà payé en ligne avec la facture normalisée.
  // L'AIB retenu (4478 ou compte de liaison « AIB perçu ») est déclaré et reversé le 10 du mois suivant, après imputation de l'AIB supporté (4411).
  SC.AIB = { services: 3, travaux: 1, sansIfu: 5, source: "CGI Bénin 2026, art. 130, 132 et 134" };
  SC.AIB_TRAVAUX = new Set(["entretien_batiment", "immo_batiment", "immo_en_cours", "travaux"]);
  SC.AIB_HORS = new Set(["eau", "electricite", "loyer", "assurance", "assurance_vehicule"]); // CGI 2026 art. 131 : eau, électricité, primes d'assurance, loyers (retenue de l'art. 106)
  SC.natureAIB = cat => { const c = SC.CAT[cat] || {}; if (SC.AIB_HORS.has(cat)) return null; if (SC.AIB_TRAVAUX.has(cat)) return "travaux"; if (c.s || cat === "frais_transit") return "services"; return null; };
  SC.aibRetenue = (D, a, parts) => {
    const r = x => E.round(E.num(x), E.dec(D)); const hors = m => ({ montant: 0, taux: 0, base: 0, motif: m });
    if (D.pays !== "BJ" || a.sens === "vente") return hors("");
    if (((D.fiscal || {}).aibRetenue) === false) return hors("Retenue d'AIB désactivée dans Paramètres › Fiscalité (entreprise hors régime réel).");
    if (a.typeDocument === "recu_avance") return hors("");
    if (a.aibDejaPaye) return hors("AIB déjà payé en ligne par le prestataire avec la facture normalisée : aucune retenue.");
    if (a.horsRegion || (a.devise && D.devise && a.devise !== D.devise)) return hors("Prestataire non-résident : retenue sur prestations de non-résidents (art. 141), pas d'AIB.");
    const t = (D.tiers || {})[SC.trouverTiers(D, a)]; if (t && t.aibDispense) return hors("Prestataire dispensé d'AIB selon sa fiche (CGI art. 131 : entreprise nouvelle à la TPS dans ses 12 premiers mois, ou exonérée).");
    const P = (parts || []).map(p => ({ ...p, n: SC.natureAIB(p.cat) })); const biens = P.some(p => !p.n && !["frais_achat"].includes(p.cat) && !SC.AIB_HORS.has(p.cat));
    const S0 = P.filter(p => p.n || (p.cat === "frais_achat" && !biens && P.some(q => q.n)));
    if (!S0.length) return hors(P.some(p => ["eau", "electricite"].includes(p.cat)) ? "Eau et électricité : dispensées d'AIB (CGI art. 131)." : P.some(p => /^assurance/.test(p.cat)) ? "Primes d'assurance : dispensées d'AIB (CGI art. 131)." : "");
    const nat = S0.some(p => p.n === "services") ? (S0.every(p => p.n !== "travaux") ? "services" : "mixte") : "travaux";
    const ifu = chiffres((a.vendeur || {}).ifu || a.tiersIfu || a.qrIfu); const avecIfu = /^\d{13}$/.test(ifu);
    let base = 0, m = 0; for (const p of S0) { const tx = !avecIfu ? SC.AIB.sansIfu : p.n === "travaux" ? SC.AIB.travaux : SC.AIB.services; base += p.base; m += p.base * tx / 100; }
    // facture entièrement de prestation : base = total hors TVA (taxes sans TVA comprises)
    if (S0.length === P.length && a.autresTaxes) { const k = base ? m / base : 0; base += E.num(a.autresTaxes); m = base * k; }
    const taux = base ? E.round(m / base * 100, 2) : 0;
    return { montant: r(m), base: r(base), taux, nature: nat, avecIfu, motif: taux + " % sur " + (nat === "travaux" ? "travaux" : "prestations de services") + " (" + (avecIfu ? "prestataire avec IFU" : "prestataire sans IFU : 5 %") + "), base " + E.fmt(r(base)) + " hors TVA — " + SC.AIB.source + "." };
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
    [/camion|pick-?up|fourgon|moto(cyclette)? de livraison/i, "immo_vehicule_utilitaire"], [/v[ée]hicule|voiture|berline/i, "immo_vehicule"],
    [/bureau en bois|armoire|chaise|fauteuil|mobilier|table de r[ée]union/i, "immo_mobilier"],
    [/groupe [ée]lectrog[èe]ne/i, "carburant_groupe"], [/essence|gasoil|gas-oil|carburant|super sans plomb|station[- ]service/i, "carburant"],
    [/sbee|[ée]lectricit[ée]|kwh/i, "electricite"], [/soneb|eau potable|m3/i, "eau"],
    [/loyer|bail|location de (bureau|local|magasin)/i, "loyer"],
    [/internet|fibre|wifi/i, "internet"], [/mtn|moov|celtiis|forfait|t[ée]l[ée]phon/i, "telecom"],
    [/h[ôo]tel|restaurant|r[ée]ception|traiteur|repas/i, "reception"],
    [/assurance|prime d'assurance/i, "assurance"], [/honoraires|cabinet|avocat|notaire|expert-comptable/i, "honoraires"],
    [/billet d'avion|transport a[ée]rien|voyage|mission/i, "deplacement"], [/transport|fret|livraison/i, "transport"],
    [/r[ée]paration|entretien|maintenance|vidange|pneu/i, "entretien"], [/publicit|affiche|spot|impression de banderole/i, "publicite"],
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
    a.ifusTexte = [...new Set((t.match(/\b\d{13}\b/g) || []))];
    const cl = t.match(/client[\s\S]{0,160}?\b(\d{13})\b/i); if (cl) a.client = { nom: "", ifu: cl[1] };
    const cp = t.match(/compteurs?[^0-9]{0,12}(\d+\s*\/\s*\d+\s*(?:FV|FA|EV|EA))/i); if (cp) a.compteurs = cp[1].replace(/\s+/g, " ");
    const rg = t.match(/(?:type de paiement|r[ée]partition des paiements|mode de (?:paiement|r[èe]glement)|pay[ée] par)[\s\S]{0,80}?(esp[eè]ces|mobile money|momo|virement|ch[eè]que|carte|cr[ée]dit)/i);
    if (rg) a.paiement = /esp/i.test(rg[1]) ? "caisse" : /mobile|momo/i.test(rg[1]) ? "mobile" : /cr[ée]dit/i.test(rg[1]) ? "credit" : "banque";
    if (/\bE\s*[-–]\s*TPS\b|\[E\]/i.test(t) && !/\bB\s*[-–]\s*TAXABLE\b|\[B\]/i.test(t)) { a.tva = 0; a.tauxTva = 0; a.ventilation = [{ groupe: "E", total: a.ttc }]; }
    if (/\bfacture\b|\bre[çc]u\b|\bticket\b|invoice/i.test(t) && a.comptabilisable !== false && (a.ttc || a.ht)) a.comptabilisable = true;
    const premiere = t.split(/\n/).map(x => x.trim()).find(x => /[A-Za-z]{3}/.test(x) && x.length < 60); if (premiere) a.tiersNom = premiere;
    return a;
  };

  // ---------- montants cohérents ----------
  SC.completer = (D, a) => {
    const V = (a.ventilation || []).filter(v => v && E.num(v.total));
    if (V.length) { const imp = v => ["B", "D"].includes(String(v.groupe).toUpperCase()) ? E.num(v.impot) : 0;
      if (a.ttc == null) a.ttc = V.reduce((x, v) => x + E.num(v.total), 0);
      if (a.tva == null) a.tva = V.reduce((x, v) => x + imp(v), 0);
      if (a.ht == null) a.ht = V.reduce((x, v) => x + (imp(v) ? E.num(v.imposable) || E.num(v.total) - imp(v) : E.num(v.total)), 0); }
    const taux = a.tauxTva != null ? a.tauxTva : (a.tva === 0 ? 0 : E.tvaDefaut(D) || 0);
    const r = x => E.round(x, E.dec(D)); const ax = E.num(a.autresTaxes || 0);
    if (ax && a.ttc != null && a.ht == null && a.tva == null) { a.ht = r((a.ttc - ax) / (1 + taux / 100)); a.tva = r(a.ttc - ax - a.ht); }
    else if (ax && a.ttc != null && a.ht != null && a.tva == null) a.tva = r(a.ttc - ax - a.ht);
    else if (ax && a.ttc != null && a.tva != null && a.ht == null) a.ht = r(a.ttc - ax - a.tva);
    else if (ax && a.ht != null && a.tva != null && a.ttc == null) a.ttc = r(a.ht + a.tva + ax);
    else if (a.ttc != null && a.ht == null && a.tva == null) { a.ht = r(a.ttc / (1 + taux / 100)); a.tva = r(a.ttc - a.ht); }
    else if (a.ht != null && a.tva == null && a.ttc == null) { a.tva = r(a.ht * taux / 100); a.ttc = r(a.ht + a.tva); }
    else if (a.ht != null && a.tva != null && a.ttc == null) a.ttc = r(a.ht + a.tva);
    else if (a.ttc != null && a.tva != null && a.ht == null) a.ht = r(a.ttc - a.tva);
    else if (a.ttc != null && a.ht != null && a.tva == null) a.tva = r(a.ttc - a.ht);
    a.tauxTva = a.ht ? E.round(a.tva / a.ht * 100, 2) : taux;
    const alertes = [];
    if (a.ht != null && a.tva != null && a.ttc != null && Math.abs(a.ht + a.tva - a.ttc) > 1 && Math.abs(a.ht + a.tva + ax - a.ttc) > 1 && !(a.douane && Math.abs(a.ht + a.tva + ax + E.num(a.douane.tva || 0) + E.num(a.douane.aib || 0) - a.ttc) <= 1)) alertes.push("Les montants lus ne sont pas cohérents (HT + TVA ≠ TTC) : vérifiez-les.");
    return alertes;
  };

  // ---------- contrôle de la pièce, comme un comptable : est-ce la pièce de l'entreprise ? est-elle authentique ? déjà comptabilisée ? ----------
  const chiffres = x => String(x || "").replace(/\D/g, "");
  const codeNet = x => String(x || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  SC.groupes4 = c => codeNet(c).replace(/(.{4})(?=.)/g, "$1-");
  const normNom = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\b(SARLU?|SUARL|SAS|SA|ETS|ETABLISSEMENTS?|STE|SOCIETE|GIE|SCI|ENTREPRISE)\b/g, " ").replace(/[^A-Z0-9]+/g, " ").trim();
  // nom proche de la raison sociale (ou du sigle) du dossier : inclusion, ou au moins 60 % des mots
  SC.nomProche = (x, D) => { const n = normNom(x); if (!n) return false; const c = n.replace(/ /g, ""); const mots = new Set(n.split(" ").filter(w => w.length > 2));
    for (const ref of [D.nom, D.sigle]) { const m = normNom(ref); if (!m) continue; const mc = m.replace(/ /g, ""); if (mc.length >= 3 && (c.includes(mc) || (c.length >= 4 && mc.includes(c)))) return true;
      const B = m.split(" ").filter(w => w.length > 2); if (B.length && B.filter(w => mots.has(w)).length / B.length >= 0.6) return true; } return false; };
  SC.controler = (D, a) => {
    const C = { items: [], bloquants: [], refus: null, role: null, derog: null };
    const ok = l => C.items.push(["ok", l]), av = l => C.items.push(["warn", l]);
    // autres pièces (relevé, emprunt, note de frais…) : le nom ou l'IFU de l'entreprise doit y figurer
    if (a.sens === "autre" && a.lu && a.luComplet && !(a.derogations || {}).nom) { const v = a.vendeur || {}, c = a.client || {}; const ifuD = chiffres(D.ifu);
      const vu = [v.ifu, c.ifu].map(chiffres).includes(ifuD) && ifuD || SC.nomProche(v.nom, D) || SC.nomProche(c.nom, D) || (a.texte && SC.nomProche(a.texte, D));
      if (!vu && (v.nom || c.nom)) { C.bloquants.push("Le nom de " + D.nom + " n'apparaît pas sur la pièce (" + [v.nom, c.nom].filter(Boolean).join(", ") + ") : vérifiez qu'elle concerne bien l'entreprise."); C.derog = "nom"; } }
    if (a.comptabilisable === false || !a.lu || !["achat", "immo", "vente", "banque"].includes(a.sens)) return C;
    const dg = a.derogations || {}; const ifuD = chiffres(D.ifu); const lib = D.pays === "BJ" ? "IFU" : "identifiant fiscal";
    const v = a.vendeur || {}, c = a.client || {}; const vI = chiffres(v.ifu || a.qrIfu), cI = chiffres(c.ifu);
    // 1. la pièce est-elle au nom de l'entreprise (côté vendeur = vente, côté client = achat) ?
    if (!ifuD) { const m = "Renseignez l'" + lib + " de l'entreprise (Paramètres › Société) : sans lui, impossible de vérifier que la pièce est au nom de " + D.nom + "."; if (D.pays === "BJ") C.bloquants.push(m); else av(m); }
    else {
      const tous = new Set([vI, cI, chiffres(a.ifu), ...(a.ifusTexte || []).map(chiffres)].filter(Boolean));
      let cote = vI === ifuD ? "vendeur" : cI === ifuD ? "client" : tous.has(ifuD) ? "?" : null;
      // IFU tronqué ou avec un chiffre mal imprimé, mais nom de l'entreprise exact : accepté avec un avertissement
      if (!cote) { const proche = x => x && x.length >= 10 && (ifuD.startsWith(x) || x.startsWith(ifuD) || (x.length === ifuD.length && [...x].filter((ch, i) => ch !== ifuD[i]).length === 1));
        if (proche(cI) && SC.nomProche(c.nom, D)) cote = "client"; else if (proche(vI) && SC.nomProche(v.nom, D)) cote = "vendeur";
        if (cote) av(lib + " imprimé « " + (cote === "client" ? cI : vI) + " » incomplet ou différent de " + ifuD + ", mais nom de l'entreprise exact : pièce rattachée (signalez l'erreur au " + (cote === "client" ? "fournisseur" : "client") + ")."); }
      const autres = [v.nom || vI ? "vendeur : " + (v.nom || "?") + (vI ? " (" + lib + " " + vI + ")" : "") : "", c.nom || cI ? "client : " + (c.nom || "?") + (cI ? " (" + lib + " " + cI + ")" : "") : ""].filter(Boolean).join(" ; ");
      if (cote) {
        C.role = cote === "vendeur" ? "vente" : cote === "client" ? "achat" : null;
        ok(lib + " de l'entreprise (" + ifuD + ") présent" + (cote === "vendeur" ? " côté vendeur : c'est une vente" : cote === "client" ? " côté client : c'est un achat" : " sur la pièce"));
        const nomLu = cote === "vendeur" ? v.nom : cote === "client" ? c.nom : "";
        if (nomLu ? SC.nomProche(nomLu, D) : a.texte && SC.nomProche(a.texte, D)) ok("Nom de l'entreprise reconnu" + (nomLu ? " (« " + nomLu + " »)" : ""));
        else if (nomLu && !dg.nom) { C.bloquants.push("Le nom sur la pièce (« " + nomLu + " ») ne correspond pas à la raison sociale « " + D.nom + " ». Corrigez la lecture, ou confirmez qu'il s'agit bien de l'entreprise."); C.derog = "nom"; }
        else if (nomLu) av("Nom « " + nomLu + " » accepté par l'utilisateur comme celui de l'entreprise.");
        else av("Nom de l'entreprise non lu sur la pièce : vérifiez qu'il y figure.");
        if (C.role === "achat" && a.sens === "vente") C.bloquants.push("L'entreprise est le client sur cette pièce : c'est un achat, pas une vente.");
        if (C.role === "vente" && a.sens !== "vente") C.bloquants.push("L'entreprise est le vendeur sur cette pièce : c'est une vente, pas un achat.");
      } else if (a.luComplet === false && !(c.nom || cI) && !dg.lecture) { C.bloquants.push("Lecture incomplète : seul " + (a.qrIfu ? "le QR code" : "une partie de la pièce") + " a été lu, l'" + lib + " de " + D.nom + " (" + ifuD + ") n'a donc pas pu être vérifié. Complétez le client et les montants, ou confirmez qu'il figure bien sur la pièce."); C.derog = "lecture"; }
      else if (a.luComplet === false && !(c.nom || cI)) av("L'utilisateur confirme que l'" + lib + " de l'entreprise figure sur la pièce (non lu automatiquement).");
      else if ((c.nom || cI) && a.sens !== "vente" && dg.ifu) av("Facture au nom de « " + (c.nom || cI) + " » acceptée comme dépense réelle de l'entreprise (locaux loués, compteur au nom du bailleur…) : TVA non récupérable, gardez le bail ou une attestation.");
      else if (c.nom || cI) { const utilite = a.auNomDe || ["eau", "electricite", "loyer", "telecom", "internet"].includes(a.categorie);
        C.refus = "Cette pièce n'est pas au nom de " + D.nom + " : son " + lib + " (" + ifuD + ") n'y figure ni côté vendeur ni côté client" + (autres ? " (" + autres + ")" : "") + "." + (utilite && a.sens !== "vente" ? " S'il s'agit d'une facture des locaux de l'entreprise au nom du propriétaire, confirmez-le ci-dessous." : " Aucune écriture n'est proposée.");
        if (utilite && a.sens !== "vente") C.derog = "tiers"; }
      else if (!dg.ifu || a.sens === "vente") { C.refus = "L'" + lib + " de " + D.nom + " (" + ifuD + ") ne figure pas sur la pièce" + (autres ? " (" + autres + ")" : "") + " : elle ne peut pas être rattachée à l'entreprise."; C.derog = a.sens === "vente" ? null : "ifu"; }
      else av("Pièce sans identification de l'entreprise acceptée par l'utilisateur : TVA non récupérable, charge à justifier en cas de contrôle.");
    }
    // 2. authenticité : facture normalisée (code MECeF/DGI, NIM, compteurs) et existence à la DGI
    const code = codeNet(a.codeMecef);
    if (code) {
      if (D.pays === "BJ" && code.length !== 24) av("Code MECeF lu sur " + code.length + " caractères (24 attendus) : vérifiez la lecture.");
      else ok("Facture normalisée : code " + SC.groupes4(code) + (a.nim ? " · NIM " + a.nim : "") + (a.compteurs ? " · compteurs " + a.compteurs : ""));
      if (a.nim && !/^[A-Z]{2}\d{8}$/i.test(a.nim)) av("NIM « " + a.nim + " » au format inattendu (2 lettres et 8 chiffres).");
      if (a.qrIfu && chiffres(v.ifu) && chiffres(v.ifu) !== chiffres(a.qrIfu)) C.bloquants.push("Le QR code porte l'" + lib + " " + a.qrIfu + " alors que le vendeur imprimé a l'" + lib + " " + chiffres(v.ifu) + " : pièce suspecte.");
      const vf = a.mecefVerif || {};
      if (vf.statut === "existe") { ok("Facture trouvée à la DGI (vérification code MECeF + NIM)"); if (vf.ifuConcorde === false || vf.totalConcorde === false) C.bloquants.push("La DGI connaît ce code mais " + (vf.ifuConcorde === false ? "l'" + lib + " du vendeur" : "le montant") + " ne concorde pas avec la pièce : pièce suspecte."); }
      else if (vf.statut === "introuvable" && !dg.mecef) { C.bloquants.push("La DGI ne trouve pas cette facture (code MECeF + NIM) : elle peut être fausse ou mal lue. Vérifiez le code et le NIM."); C.derog = C.derog || "mecef"; }
      else if (vf.statut === "introuvable") av("Facture introuvable à la DGI, acceptée par l'utilisateur.");
      else if (D.pays === "BJ") av("Existence à vérifier à la DGI" + (!a.nim ? " (NIM non lu)" : vf.statut === "hors_ligne" ? " (hors connexion : relancez la vérification une fois en ligne)" : vf.erreur ? " (" + vf.erreur + ")" : "") + ".");
    } else if (D.pays === "BJ" && a.sens !== "vente") av("Aucun code MECeF : facture non normalisée, la TVA n'est pas récupérable.");
    // 3. doublon : même code MECeF, ou même référence et même montant
    const dbl = (code && (S.vals("pieces").find(p => p.scan && codeNet(p.scan.mecef) === code) || S.vals("factures").find(f => f.mecef && codeNet(f.mecef.code) === code)))
      || (a.numero && a.ttc && S.vals("pieces").find(p => p.ref && p.ref === a.numero && Math.abs(E.pieceTotaux(p).td - a.ttc) <= 1));
    if (dbl) C.bloquants.push("Pièce déjà comptabilisée (" + (dbl.mecef ? "facture " : "pièce ") + (dbl.num || dbl.id) + (dbl.date ? " du " + E.fdate(dbl.date) : "") + ") : doublon.");
    else ok("Pas de doublon dans le dossier");
    // 4. totaux : somme des lignes, HT + TVA (+ AIB) = TTC
    const L = (a.lignesDetail || []).filter(l => E.num(l.montant)); if (L.length && (a.ht != null || a.ttc != null)) { const s0 = L.reduce((x, l) => x + E.num(l.montant), 0); if ([a.ht, a.ttc].some(x => x != null && Math.abs(s0 - x) <= 1)) ok("Somme des " + L.length + " ligne(s) conforme au total"); else av("Somme des lignes (" + E.fmt(s0) + ") différente du total lu : vérifiez les montants."); }
    return C;
  };
  // rôle de l'entreprise sur la pièce → opération et tiers (le fournisseur pour un achat, le client pour une vente)
  SC.appliquerRole = (D, a) => {
    if (!a.sens) a.sens = (SC.CAT[a.categorie] || {}).i ? "immo" : "achat";
    const C = SC.controler(D, a);
    if (C.role === "vente") a.sens = "vente"; else if (C.role === "achat" && (!a.sens || a.sens === "vente")) a.sens = (SC.CAT[a.categorie] || {}).i ? "immo" : "achat";
    const t = a.sens === "vente" ? a.client : a.vendeur; if (t && (t.nom || t.ifu)) { a.tiersNom = t.nom || a.tiersNom; a.tiersIfu = chiffres(t.ifu) || (a.sens === "vente" ? "" : chiffres(a.qrIfu)); }
  };

  // ---------- achats : une ligne par nature de dépense, la TVA dans son compte, la dette chez le bon fournisseur ----------
  // Lignes de la pièce réparties par groupe de taxe (e-MECeF) ; chaque ligne garde sa nature (charge, petit matériel, immobilisation,
  // prestation…) ; l'écriture regroupe par compte. Immobilisations : TVA 4451 et fournisseur d'investissements ; services : 4454 ;
  // transport : 4453 ; biens : TVA des achats. Règles du Bénin : TVA exclue (art. 247), facture normalisée (art. 244), paiement en
  // espèces d'un achat de 100 000 HT ou plus (art. 245), retenue de 12 % sur les loyers. Douane, acompte déduit, avoir, régularisation.
  const moisOuJours = (deb, fin, coupure) => { // part de la période située après la coupure (mois entiers si la période est en mois)
    const d0 = new Date(deb + "T00:00:00Z"), d1 = new Date(fin + "T00:00:00Z"), c = new Date(coupure + "T00:00:00Z"); if (!(d1 > c) || d0 > c) return 0;
    const finMois = x => new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate() === x.getUTCDate();
    if (d0.getUTCDate() === 1 && finMois(d1) && finMois(c)) { const m = x => x.getUTCFullYear() * 12 + x.getUTCMonth(); return (m(d1) - m(c)) / (m(d1) - m(d0) + 1); }
    return (d1 - c) / (d1 - d0 + 864e5);
  };
  SC.effCat = (a, c) => { const def = a.categorie || (a.sens === "immo" ? "immo_informatique" : a.sens === "banque" ? "frais_bancaires" : "marchandises"); c = SC.CAT[c] || SC.VCAT[c] ? c : def;
    if ((c === "frais_achat" || c === "frais_transit") && (a.douane || {}).nature === "immobilisation") return SC.CAT[a.categorieImmo] ? a.categorieImmo : "immo_materiel"; return c; };
  SC.compteLigne = (D, a, cat) => {
    if (cat === "marchandises" && a.horsRegion) return SC.cpt(D, ["6012", "601"], ["607"]) || SC.compteCat(D, cat);
    if (cat === "matieres" && a.horsRegion) return SC.cpt(D, ["6022", "602"], ["601"]) || SC.compteCat(D, cat);
    if (cat === "frais_achat" || cat === "frais_transit") { const n = (a.douane || {}).nature; if (n === "matieres") return SC.cpt(D, ["6025", "602"], ["601"]) || SC.compteCat(D, cat); if (n === "fournitures") return SC.compteCat(D, "fournitures_bureau"); }
    return SC.compteCat(D, cat);
  };
  SC.ventiler = (D, a, ht, tva) => {
    const r = x => E.round(E.num(x), E.dec(D)); const taxable = g => ["B", "D"].includes(String(g || "").toUpperCase());
    const V = (a.ventilation || []).filter(x => x && E.num(x.total));
    const G = V.length ? V.map(x => { const g = String(x.groupe || "").toUpperCase(); const im = taxable(g) ? r(E.num(x.impot)) : 0; return { g, base: im ? r(E.num(x.imposable) || E.num(x.total) - im) : r(E.num(x.total)), tva: im }; }) : [{ g: tva ? "B" : "E", base: r(ht), tva: r(tva) }];
    const LD = (a.lignesDetail || []).filter(l => E.num(l.montant)); const parts = []; const pris = new Set();
    G.forEach((X, gi) => {
      let ls = LD.filter(l => !pris.has(l) && (G.length === 1 || String(l.groupe || "").toUpperCase() === X.g));
      if (!ls.length && gi === 0) ls = LD.filter(l => !pris.has(l) && !G.some(y => y.g === String(l.groupe || "").toUpperCase()));
      ls.forEach(l => pris.add(l));
      if (!ls.length) { parts.push({ cat: SC.effCat(a, null), base: X.base, tva: X.tva }); return; }
      const W = ls.reduce((x, l) => x + Math.abs(E.num(l.montant)), 0) || 1; let rb = X.base, rt = X.tva;
      ls.forEach((l, i) => { const k = Math.abs(E.num(l.montant)) / W, der = i === ls.length - 1; const b = der ? rb : r(X.base * k), t = der ? rt : r(X.tva * k); rb -= b; rt -= t; parts.push({ cat: SC.effCat(a, l.categorie), base: b, tva: t, des: l.des }); });
    });
    return parts;
  };
  SC.ecritureAchat = (D, a, o) => {
    const r = x => E.round(E.num(x), E.dec(D)); const R = SC.regle(D); const al = [], motifs = [];
    const avance = SC.cpt(D, ["4091"], ["4091"]) || E.liaison(D, 4), avImmo = SC.cpt(D, ["252"], ["238"]) || avance;
    const treso = { caisse: E.liaison(D, 8), banque: E.liaison(D, 7), mobile: E.liaison(D, 7) }[a.paiement];
    const cTiers = E.tiersCompte(D, o.tiers, E.liaison(D, 4)), cImmo = SC.cpt(D, ["481"], ["404"]) || cTiers;
    const L = []; const add = (c, d, cr, t) => { if (r(d) || r(cr)) L.push({ compte: c, tiers: t || "", d: r(d), c: r(cr) }); };
    // reçu d'avance (bons de carburant prépayés, acompte à la commande) : une avance au fournisseur, pas une charge
    if (a.typeDocument === "recu_avance") {
      const m = r(a.ttc || o.ht + o.tva); const cAv = (SC.CAT[SC.effCat(a, null)] || {}).i ? avImmo : avance;
      add(cAv, m, 0, cAv === avance ? o.tiers : ""); add(treso || cTiers, 0, m, treso ? "" : o.tiers);
      al.push("Avance au fournisseur : la charge sera constatée à la facture ou au relevé de consommation (l'avance y sera imputée)."); return { L, al };
    }
    const parts = SC.ventiler(D, a, o.ht, o.tva); const dz = a.douane || null;
    const totHt = parts.reduce((x, p) => x + p.base, 0), totTva = parts.reduce((x, p) => x + p.tva, 0) + (dz ? r(dz.tva) : 0);
    if (R.facture && totTva && !a.codeMecef && !(dz && dz.justifie !== false)) motifs.push("Pas de " + R.facture + " lue : la TVA n'est déductible que sur ce type de facture (CGI art. 244).");
    if (totTva && a.derogations && a.derogations.ifu) motifs.push("Pièce sans l'identifiant fiscal de l'entreprise : TVA non déductible.");
    // CGI 2026 art. 245 : achat de 100 000 HT ou plus à payer par chèque, carte ou virement ; sanction (art. 503) : droit de timbre-quittance de 1 % du paiement en espèces (art. 423-4). La TVA reste déductible.
    if (D.pays === "BJ" && a.paiement === "caisse" && totHt >= 100000) al.push("Achat de " + E.fmt(totHt) + " HT payé en espèces : le CGI impose le paiement par chèque, carte ou virement à partir de 100 000 HT (art. 245) ; à défaut, droit de timbre-quittance de 1 % du paiement (" + E.fmt(r((E.num(a.ttc) || totHt) * 0.01)) + ", art. 503 et 423-4).");
    const global = !motifs.length; if (!global && a.tvaDeductible == null) al.push("TVA incorporée au coût : " + motifs.join(" "));
    const charges = {}, tvas = {}, dette = {}; const ordre = []; const nd = new Set(); let loyer = 0;
    const plus = (m, c, v) => { if (!(c in m)) { m[c] = 0; if (m === charges) ordre.push(c); } m[c] += v; };
    for (const p of parts) {
      const C = SC.CAT[p.cat] || {}; const exclu = R.nd.includes(p.cat); if (exclu && p.tva && a.tvaDeductible == null) nd.add(p.cat);
      const ded = a.tvaDeductible != null ? a.tvaDeductible : global && !exclu;
      plus(charges, SC.compteLigne(D, a, p.cat), p.base + (ded ? 0 : p.tva));
      if (ded && p.tva) { const ct = C.i ? SC.cpt(D, ["4451"], ["44562"]) : C.tr ? SC.cpt(D, ["4453"], ["44566"]) : C.s ? SC.cpt(D, ["4454"], ["44566"]) : null; plus(tvas, ct || E.compteTVA(D, "A", p.base ? E.round(p.tva / p.base * 100, 0) : o.taux), p.tva); }
      plus(dette, C.i ? cImmo : cTiers, p.base + p.tva); if (p.cat === "loyer") loyer += p.base;
    }
    for (const c of nd) al.push(SC.CAT[c].nd + (R.source ? " (" + R.source + ")." : "."));
    // taxes facturées sans TVA (surtaxe, électrification rurale, CVSCEROP, stock de sécurité…) : coût de la dépense, sans double compte
    let ax = r(a.autresTaxes || 0); if (ax && a.ttc != null) ax = Math.max(0, Math.min(ax, r(E.num(a.ttc) - totHt - parts.reduce((x, p) => x + p.tva, 0))));
    if (ax > 0) { const pp = parts.filter(p => !(SC.CAT[p.cat] || {}).i).sort((x, y) => y.base - x.base)[0] || parts[0]; if (pp) { plus(charges, SC.compteLigne(D, a, pp.cat), ax); plus(dette, (SC.CAT[pp.cat] || {}).i ? cImmo : cTiers, ax); al.push("Taxes facturées sans TVA (" + E.fmt(ax) + ") ajoutées au coût de la dépense."); } }
    // déclaration en douane payée par le transitaire : TVA (déductible sur la déclaration et sa quittance) et AIB d'importation
    if (dz) { const imm = dz.nature === "immobilisation"; const ded = global && dz.justifie !== false && a.tvaDeductible !== false;
      const cdz = imm ? cImmo : cTiers;
      if (r(dz.tva)) { if (ded) plus(tvas, imm ? SC.cpt(D, ["4451"], ["44562"]) || E.liaison(D, 6) : E.liaison(D, 6), r(dz.tva)); else { plus(charges, SC.compteLigne(D, a, SC.effCat(a, "frais_achat")), r(dz.tva)); if (dz.justifie === false) al.push("TVA d'importation sans déclaration en douane ni quittance : non déductible tant que le justificatif manque (CGI art. 244)."); } plus(dette, cdz, r(dz.tva)); }
      if (r(dz.aib)) { plus(tvas, E.liaison(D, 20), r(dz.aib)); plus(dette, cdz, r(dz.aib)); } }
    const princ = () => Object.keys(dette).sort((x, y) => dette[y] - dette[x])[0] || cTiers;
    if (o.aib > 0) { plus(tvas, E.liaison(D, 20), o.aib); plus(dette, princ(), o.aib); }
    // loyer : retenue de 12 % du loyer brut par le locataire, reversée aux impôts (Bénin)
    // CGI 2026 art. 106 : retenue de 12 % du loyer brut par le locataire, 10 % si le bailleur relève de l'IBA ou de l'IS ; reversée le 10 du mois suivant
    let ret = 0; if (D.pays === "BJ" && loyer && a.retenueLoyer !== false) { const ifuB = chiffres((a.vendeur || {}).ifu || a.tiersIfu); const pro = a.bailleurImpose != null ? a.bailleurImpose : /^3\d{12}$/.test(ifuB); const tx = pro ? 10 : 12;
      ret = r(loyer * tx / 100); al.push("Retenue de " + tx + " % sur le loyer brut (" + E.fmt(ret) + ", CGI art. 106" + (pro ? " : bailleur soumis à l'IBA ou à l'IS" : " : bailleur particulier") + ") à reverser le 10 du mois suivant ; le bailleur reçoit le net."); }
    // AIB retenu par l'entreprise sur le fournisseur (souvent noté à la main sur la facture) : dette envers l'État, le fournisseur reçoit le net
    const calc = SC.aibRetenue(D, a, parts); const saisi = a.aibRetenu != null && a.aibRetenu !== "";
    const aibR = a.aibDejaPaye ? 0 : saisi ? r(a.aibRetenu) : calc.montant;
    if (a.aibDejaPaye) al.push("AIB de " + E.fmt(a.aibDejaPaye) + " déjà payé en ligne par le fournisseur : aucune retenue à opérer sur cette facture.");
    else if (aibR) al.push("AIB retenu sur le prestataire : " + E.fmt(aibR) + (saisi ? " (montant indiqué)" : ", " + calc.motif.replace(/\.$/, "")) + ". À reverser le 10 du mois suivant ; le prestataire est payé net (" + E.fmt(Object.values(dette).reduce((x, v) => x + v, 0) - aibR - ret) + ").");
    else if (calc.motif) al.push(calc.motif);
    if (saisi && !a.aibDejaPaye && calc.montant && Math.abs(aibR - calc.montant) > 1) al.push("AIB indiqué (" + E.fmt(aibR) + ") différent du calcul du CGI (" + E.fmt(calc.montant) + " = " + calc.taux + " % de " + E.fmt(calc.base) + ") : vérifiez.");
    // AIB facturé par le vendeur sur un achat de biens : 1 % (5 % sans IFU de l'acheteur) du HT
    if (D.pays === "BJ" && o.aib > 0 && o.ht > 0) { const tx = o.aib / o.ht * 100; if (Math.abs(tx - 1) > 0.15 && Math.abs(tx - 5) > 0.3) al.push("AIB facturé de " + E.fmt(o.aib) + " (" + E.round(tx, 2) + " % du HT) : le taux légal est 1 % (5 % si l'entreprise n'est pas immatriculée). Vérifiez la facture."); }
    for (const c of ordre) add(c, charges[c], 0); for (const c in tvas) add(c, tvas[c], 0);
    if (aibR) { add(E.liaison(D, 19), 0, aibR); dette[cTiers in dette ? cTiers : princ()] -= aibR; }
    // retenue sur loyers (impôt sur les revenus fonciers du bailleur) : compte 4471, distinct de l'AIB (4478) pour ne pas fausser la déclaration d'AIB
    if (ret) { add(SC.cpt(D, ["4471", "447"], ["4471"]) || E.liaison(D, 19), 0, ret); dette[cTiers in dette ? cTiers : princ()] -= ret; }
    for (const c in dette) add(c, 0, dette[c], o.tiers);
    // acompte déjà versé, imputé sur la facture
    const reste = { ...dette }; const acp = r(a.acompteDeduit || 0);
    if (acp > 0) { const c = princ(); add(c, acp, 0, o.tiers); add(c === cImmo && c !== cTiers ? avImmo : avance, 0, acp, c === cImmo && c !== cTiers ? "" : o.tiers); reste[c] -= acp; al.push("Acompte de " + E.fmt(acp) + " imputé sur la facture."); }
    // payé comptant : le fournisseur est soldé par la caisse ou la banque
    if (treso) for (const c in reste) if (r(reste[c]) > 0) { add(c, reste[c], 0, o.tiers); add(treso, 0, reste[c]); }
    // avoir : écriture inverse de la facture
    if (a.typeDocument === "avoir") { L.forEach(l => { const x = l.d; l.d = l.c; l.c = x; }); al.push("Avoir : la charge et la TVA récupérée sont diminuées ; rapprochez-le de la facture d'origine."); }
    // charges couvrant une période après la clôture : régularisation en charges constatées d'avance au dernier jour de l'exercice
    let regul = null; const P = a.periode || {};
    if (P.debut && P.fin && D.exoFin && a.typeDocument !== "avoir") { const k = moisOuJours(P.debut, P.fin, D.exoFin);
      const ch = ordre.filter(c => /^6/.test(c)); if (k > 0 && ch.length) { const lignes = ch.map(c => ({ compte: c, d: 0, c: r(charges[c] * k) })).filter(l => l.c); const m = lignes.reduce((x, l) => x + l.c, 0);
        if (m) { regul = { date: D.exoFin, montant: m, lignes: [{ compte: SC.cpt(D, ["476"], ["486"]) || "476", d: m, c: 0 }, ...lignes] }; al.push("Période jusqu'au " + E.fdate(P.fin) + " : " + E.fmt(m) + " concernent l'exercice suivant (charges constatées d'avance au " + E.fdate(D.exoFin) + ")."); } } }
    if (parts.some(p => (SC.CAT[p.cat] || {}).i)) al.push("Immobilisation : créez la fiche dans Gestion › Immobilisations (mise en service, durée) pour calculer les amortissements.");
    return { L, al, regul, parts, aib: calc };
  };
  // questions à trancher plutôt que deviner
  SC.questions = (D, a, parts) => {
    const q = []; const cats = new Set((parts || []).map(p => p.cat));
    if (cats.has("immo_vehicule") || cats.has("immo_vehicule_utilitaire")) q.push("Véhicule de tourisme (TVA non récupérable) ou utilitaire (camion, pick-up, moto de livraison : TVA récupérable) ? Choisissez la nature de la ligne.");
    if (cats.has("entretien") && D.pays === "BJ") q.push("Entretien d'un véhicule de tourisme ou à usage mixte (TVA non récupérable, CGI art. 247) ou d'un utilitaire / du matériel (TVA récupérable) ? Choisissez la nature de la ligne.");
    if (cats.has("publicite") && D.pays === "BJ") q.push("Cadeaux ou objets publicitaires d'une valeur unitaire de plus de 10 000 F HT : TVA non récupérable (CGI art. 247-6°).");
    if (cats.has("carburant") || cats.has("carburant_groupe")) q.push("Carburant pour des véhicules (TVA non récupérable) ou pour un groupe électrogène ou une machine (TVA récupérable) ?");
    const tot = {}; for (const p of parts || []) tot[p.cat] = (tot[p.cat] || 0) + p.base;
    if ((tot.entretien || 0) >= 1000000) q.push("Entretien d'un montant élevé : s'agit-il du remplacement d'un composant significatif (moteur, boîte…) à immobiliser ?");
    if (Object.keys(tot).some(c => (SC.CAT[c] || {}).i && tot[c] < 100000)) q.push("Bien de faible valeur classé en immobilisation : petit matériel en charge plutôt ?");
    if (a.confiance != null && a.confiance < 0.8) q.push("Lecture peu sûre (" + Math.round(a.confiance * 100) + " %) : vérifiez chaque montant avant de créer l'écriture.");
    return q.concat((a.questionsLues || []).filter(Boolean));
  };
  // montants d'une pièce en devise convertis au cours du jour de la pièce
  // un acompte versé en devise garde sa contre-valeur historique : l'écart avec le cours de la facture s'ajoute au coût
  SC.convertir = (a, k) => { const m = x => x == null || x === "" ? x : E.num(x) * k; const b = { ...a, ht: m(a.ht), tva: m(a.tva), ttc: m(a.ttc), aib: m(a.aib), acompteDeduit: m(a.acompteDeduit) };
    if (a.ventilation) b.ventilation = a.ventilation.map(v => ({ ...v, total: m(v.total), imposable: m(v.imposable), impot: m(v.impot) })); if (a.lignesDetail) b.lignesDetail = a.lignesDetail.map(l => ({ ...l, montant: m(l.montant), pu: m(l.pu) }));
    const hist = E.num(a.acompteLocal); if (hist > 0 && b.acompteDeduit) { const ec = hist - b.acompteDeduit; b.acompteDeduit = hist;
      if (b.ventilation && b.ventilation[0]) { const v = b.ventilation[0]; v.total = E.num(v.total) + ec; if (v.imposable != null) v.imposable = E.num(v.imposable) + ec; } else { if (b.ht != null) b.ht += ec; if (b.ttc != null) b.ttc += ec; } }
    return b; };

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
  SC.regle = D => Object.assign({ nd: ["UEMOA", "CEMAC"].includes(SC.zone(D)) ? ["carburant", "reception", "immo_vehicule", ...(D.pays === "BJ" ? ["entretien_tourisme", "deplacement"] : [])] : D.pays === "FR" ? ["immo_vehicule", "reception_partielle"] : [] }, SC.REGLES[D.pays] || {});
  SC.tauxTva = D => { const t = E.tvaDefaut(D); if (t) return t; const p = window.FISCAL_PAYS && FISCAL_PAYS.profil(D.pays); return p && p.tva ? p.tva.taux : 0; };

  // ---------- écriture proposée ----------
  // Achats, immobilisations, frais et ventes passent par la même mécanique que les factures (E.facEcriture) : comptes de liaison
  // des Paramètres (fournisseur, client, achats, ventes, TVA, AIB), compte de TVA des taxes du dossier, compte du tiers s'il en a un.
  // Le règlement comptant passe par celle des règlements (E.regEcriture : banque ou caisse de liaison). Le scanner ajoute le compte
  // de charge ou d'immobilisation selon la nature de la dépense et les règles de TVA du pays.
  SC.proposer = (D, a) => {
    const al = []; const r = x => E.round(E.num(x), E.dec(D)); const R = SC.regle(D);
    if (a.comptabilisable === false) return { lignes: [], alertes: [a.raison || "Pièce non comptabilisable."], jrn: "" };
    const ctl = SC.controler(D, a); if (ctl.refus || ctl.bloquants.length) return { lignes: [], alertes: [], jrn: "", lib: "", controle: ctl };
    if (a.devise && D.devise && a.devise !== D.devise && !["salaire", "impot"].includes(a.sens)) { const k = E.num(a.tauxChange); if (!(k > 0)) return { lignes: [], alertes: ["Pièce en " + a.devise + " : indiquez le cours du jour de la pièce (1 " + a.devise + " = ? " + D.devise + ")."], jrn: "", lib: "", controle: ctl, questions: [] }; a = SC.convertir(a, k); }
    if (a.tauxTva == null && a.tva == null && a.ht == null) a.tauxTva = SC.tauxTva(D);
    al.push(...SC.completer(D, a));
    const ht = r(a.ht), tva = r(a.tva), aib = r(a.aib || 0), taux = a.tauxTva != null ? a.tauxTva : SC.tauxTva(D);
    const tiersTrouve = SC.trouverTiers(D, a);
    const lib = (a.libelle || [SC.CAT[a.categorie] ? SC.CAT[a.categorie].l : "", a.tiersNom, a.numero ? "n° " + a.numero : ""].filter(Boolean).join(" · ")).slice(0, 120);
    const modeReg = { caisse: "Espèces", banque: "Virement", mobile: "Mobile Money" }[a.paiement];
    let L = [], jrn = "", regul = null, parts = null;
    if (a.sens !== "vente" && ["achat", "immo", "banque"].includes(a.sens)) {
      if (R.alerte) al.push(R.alerte);
      const e = SC.ecritureAchat(D, a, { ht, tva, aib, taux, tiers: tiersTrouve }); jrn = E.jrnDefaut(D, "achats"); L = e.L; regul = e.regul; parts = e.parts; al.push(...e.al); a._aibCalc = e.aib;
      const net = L.filter(l => l.c && [E.liaison(D, 4), E.tiersCompte(D, tiersTrouve, E.liaison(D, 4)), SC.cpt(D, ["481"], ["404"])].includes(l.compte)).reduce((x, l) => x + l.c, 0);
      if (a.ttc != null && !a.douane && a.typeDocument !== "recu_avance" && a.typeDocument !== "avoir" && !a.paiement?.match(/caisse|banque|mobile/) && !a.acompteDeduit && Math.abs(net - r(a.ttc + aib) + (L.find(l => /^447/.test(l.compte) && l.c) || { c: 0 }).c) > 1) al.push("Le total recalculé (" + E.fmt(net) + ") diffère du TTC lu (" + E.fmt(a.ttc) + ") : vérifiez les montants.");
    } else if (a.sens === "vente" && a.categorie === "cession_immo") {
      al.push("Cession d'immobilisation : enregistrez-la dans Gestion › Immobilisations › Céder (sortie de l'actif, valeur nette et prix de cession). Le scanner ne crée pas d'écriture pour éviter un doublon.");
    } else if (a.sens === "vente") {
      // vente ligne par ligne : chaque ligne dans le compte de produit de sa nature, TVA collectée par taux, AIB facturé au client
      if (R.facture && !a.codeMecef) al.push("Vente : la facture doit être émise en " + R.facture + ". Utilisez plutôt Ventes › Nouvelle facture pour l'émettre" + (D.pays === "BJ" ? " et la normaliser." : "."));
      if (R.alerte) al.push(R.alerte);
      const parts = SC.ventiler(D, { ...a, categorie: SC.VCAT[a.categorie] ? a.categorie : null }, ht, tva).map(p => ({ ...p, cat: SC.VCAT[p.cat] ? p.cat : SC.VCAT[a.categorie] ? a.categorie : "v_marchandises" }));
      // AIB retenu par le client sur nos prestations (3 %) ou travaux (1 %) : client entreprise (IFU de personne morale) ou organisme public
      let pctAibCli = 0; const ifuCli = chiffres((a.client || {}).ifu || a.tiersIfu);
      if (D.pays === "BJ" && !aib && a.aibClientRetient !== false) { const sv = parts.filter(p => p.cat === "v_services" || p.cat === "v_travaux"); const baseSv = sv.reduce((x, p) => x + p.base, 0);
        if (baseSv && (a.aibClientRetient === true || /^3\d{12}$/.test(ifuCli))) { const m = sv.reduce((x, p) => x + p.base * (p.cat === "v_travaux" ? SC.AIB.travaux : SC.AIB.services) / 100, 0); pctAibCli = ht ? -E.round(m / ht * 100, 6) : 0;
          al.push("Le client retient l'AIB sur nos " + (sv.every(p => p.cat === "v_travaux") ? "travaux (1 %)" : "prestations (3 %)") + " : " + E.fmt(r(m)) + " en AIB supporté (" + E.liaison(D, 20) + "), imputable sur l'AIB à reverser puis sur l'impôt sur les bénéfices. Exigez l'attestation de retenue."); } }
      const f = { id: "scan", type: "V", nature: a.typeDocument === "avoir" ? "AV" : "FAC", num: a.numero || "scan", date: a.date, tiers: tiersTrouve, tvaDef: 0, aib: pctAibCli || (ht ? E.round(aib / ht * 100, 4) : 0),
        lignes: parts.map(p => ({ des: lib + (p.des ? " · " + p.des : ""), qte: 1, pu: p.base, tva: p.tva && p.base ? E.round(p.tva / p.base * 100, 2) : 0, remise: 0, compte: SC.compteVenteCat(D, p.cat) })) };
      const e = E.facEcriture(D, f); jrn = e.jrn; L = e.lignes.map(l => ({ ...l }));
      const cCli = E.tiersCompte(D, tiersTrouve, E.liaison(D, 1)); const net = L.filter(l => l.compte === cCli).reduce((s0, l) => s0 + (f.nature === "AV" ? l.c : l.d), 0);
      if (a.ttc != null && Math.abs(net - r(a.ttc + aib)) > 1 && Math.abs(net - r(a.ttc)) > 1) al.push("Le total recalculé (" + E.fmt(net) + ") diffère du TTC lu (" + E.fmt(a.ttc) + ") : vérifiez les montants et la TVA.");
      if (a.typeDocument === "avoir") al.push("Avoir client : ventes et TVA collectée diminuées ; rapprochez-le de la facture d'origine.");
      if (modeReg && f.nature !== "AV") { const rg = E.regEcriture(D, { sens: "Encaissement", tiers: tiersTrouve, montant: net, mode: modeReg, date: a.date, lib }); L = L.concat(rg.lignes.map(l => ({ ...l }))); }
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
      const c = /patente|licence/.test(nat) ? SC.cpt(D, ["6412", "641"], ["635"]) : /foncier|fonci[èe]re|tfu/.test(nat) ? SC.cpt(D, ["6411", "641"], ["635"]) : /enregistrement|timbre/.test(nat) ? SC.cpt(D, ["646", "64"], ["635"]) : /voirie|mairie|publicit|enseigne|tdl|taxe locale|d[ée]veloppement local/.test(nat) ? SC.cpt(D, ["6418", "641"], ["635"]) : /tva|iva|tps/.test(nat) ? SC.cpt(D, ["4441"], ["44551"]) || E.liaison(D, 3) : /its|irpp|ir\b|salaire|irsa/.test(nat) ? E.liaison(D, 18) : /cnss|social|ipres|cnps/.test(nat) ? E.liaison(D, 10) : /is\b|imp[ôo]t sur (les )?soci[ée]t[ée]s|bic|acompte|aib|imf|minimum/.test(nat) ? SC.cpt(D, ["441"], ["444"]) : SC.cpt(D, ["641", "64"], ["635"]);
      const m = r(a.ttc || ht); L.push({ compte: c, d: m, c: 0 }, { compte: E.liaison(D, modeReg === "Espèces" ? 8 : 7), d: 0, c: m });
      al.push("Paiement d'impôt : vérifiez le compte (dette fiscale soldée ou charge de l'exercice) selon la déclaration.");
    }
    L.forEach(l => { l.lib = lib || l.lib; l.d = r(l.d); l.c = r(l.c); });
    const td = L.reduce((x, l) => x + l.d, 0), tc = L.reduce((x, l) => x + l.c, 0); if (Math.abs(td - tc) > 0.005) al.push("Écriture déséquilibrée (" + E.fmt(td - tc) + ") : complétez les montants.");
    if (!tiersTrouve && ["achat", "immo", "vente", "banque"].includes(a.sens)) al.push(a.tiersNom ? "Nouveau " + (a.sens === "vente" ? "client" : "fournisseur") + " « " + a.tiersNom + " »" + (a.tiersIfu ? " (IFU " + a.tiersIfu + ")" : "") + " : il sera créé dans Clients et fournisseurs avec l'écriture." : "Tiers non lu : indiquez son nom, il sera créé avec l'écriture.");
    if (!a.lu) { const dbl = a.numero && S.vals("pieces").find(p => p.ref && p.ref === a.numero && Math.abs(E.pieceTotaux(p).td - td) < 1); if (dbl) al.push("Une pièce porte déjà cette référence et ce montant (" + dbl.num + ") : doublon possible."); }
    if (a.date && (a.date < D.exoDebut || a.date > D.exoFin)) al.push("Date hors de l'exercice en cours (" + E.fdate(D.exoDebut) + " – " + E.fdate(D.exoFin) + ").");
    if (famille(D) === "x" && !a.ecritureIA) al.push("Référentiel " + D.ref + " : comptes de liaison des Paramètres utilisés pour la nature de la dépense ; ajustez si besoin.");
    if (a.sens === "autre" && !a.ecritureIA) al.push("Pièce sans modèle d'écriture automatique (relevé, emprunt, note de frais…) : l'écriture vient de la lecture par l'IA ; sans elle, saisissez-la avec « Modifier l'écriture ».");
    if (a.noteHabitude) al.unshift(a.noteHabitude);
    const pr = { lignes: L, alertes: al, jrn, lib, controle: ctl, regul, questions: SC.questions(D, a, parts), source: "moteur" };
    // proposition de l'IA (lue avec le plan comptable du dossier) : contrôlée ici, jamais appliquée sans ce contrôle
    const ia = a.ecritureIA ? SC.ecritureIA(D, a, tiersTrouve, lib) : null;
    if (ia) { pr.ia = ia; const okM = L.length && Math.abs(td - tc) <= 0.005; const okIA = !ia.erreurs.length;
      const textes = (a.references || []).length > 0;
      pr.source = a.sourceEcriture === "ia" && okIA ? "ia" : a.sourceEcriture === "moteur" && okM ? "moteur" : !okM && okIA ? "ia" : (famille(D) === "x" || textes) && okIA ? "ia" : "moteur";
      const cle = X => { const m = {}; X.forEach(l => { const k = String(l.compte).slice(0, 3); m[k] = Math.round((m[k] || 0) + E.num(l.d) - E.num(l.c)); }); return Object.keys(m).filter(k => m[k]).sort().map(k => k + ":" + m[k]).join("|"); }; pr.differe = okM && okIA && cle(L) !== cle(ia.lignes);
      if (pr.source === "ia") { pr.lignes = ia.lignes; pr.regul = null; if (!jrn) pr.jrn = a.sens === "vente" ? E.jrnDefaut(D, "ventes") : E.jrnDefaut(D, "achats");
        pr.alertes = [...(a.explicationIA ? ["Écriture proposée par l'IA" + ((a.references || []).length ? " après consultation des textes" : "") + " : " + a.explicationIA] : []), ...(a.corrections ? ["Corrigé à la lecture des textes : " + a.corrections] : []), ...al.filter(x => /Nouveau (client|fournisseur)|Tiers non lu|Date hors|doublon|AIB de .* déjà payé/.test(x))]; } }
    // écriture corrigée à la main : elle prime, mêmes contrôles
    if (a.lignesManuelles) { const m = SC.ecritureIA(D, a, tiersTrouve, lib, a.lignesManuelles); pr.manuel = m; pr.source = "manuel"; pr.lignes = m.lignes; pr.regul = null; if (!pr.jrn) pr.jrn = a.sens === "vente" ? E.jrnDefaut(D, "ventes") : E.jrnDefaut(D, "achats"); }
    if (!pr.jrn) pr.jrn = a.sens === "vente" ? E.jrnDefaut(D, "ventes") : a.sens === "autre" ? E.jrnDefaut(D, "od") : E.jrnDefaut(D, "achats");
    pr.verif = SC.verifierEcriture(D, a, pr);
    pr.textes = pr.source === "ia" && (a.references || []).length ? a.references : SC.textesAppliques(D, pr);
    return pr;
  };
  // textes de référence d'une écriture (règles NexaCompta ou saisie) : pages du guide SYSCOHADA pour chaque compte, articles du CGI des règles appliquées
  SC.textesAppliques = (D, pr) => {
    const out = []; const T = window.TEXTES_SYSCOHADA || {};
    if (!D.ref || /SYSCOHADA/i.test(D.ref)) for (const c of [...new Set((pr.lignes || []).map(l => String(l.compte || "")))]) {
      let k = c.slice(0, 4); while (k.length >= 2 && !T[k]) k = k.slice(0, -1); const p = T[k]; if (!p) continue;
      out.push({ source: "SYSCOHADA", ref: p.slice(0, 2).map(x => x[0]).join(", "), objet: "Compte " + c + " (" + (E.libCompte(D, c) || "") + ") : " + p[0][1].split(" › ").slice(-1)[0] });
    }
    if (D.pays === "BJ") { const arts = new Set(); for (const x of pr.alertes || []) for (const m of String(x).matchAll(/art(?:icles?|\.)\s*([0-9]{2,3}(?:[-‑][0-9]°?)?(?:(?:,|\s+et)\s*[0-9]{2,3})*)/g)) m[1].split(/,|\s+et\s*/).forEach(n => n.trim() && arts.add(n.trim().replace(/[-‑].*$/, "")));
      for (const n of arts) out.push({ source: "CGI", ref: "art. " + n, objet: "Règle fiscale appliquée (voir le message ci-dessus)" }); }
    return out;
  };
  // ---------- contrôle de l'écriture, quelle que soit son origine (règles, IA, saisie) : ce qui est faux ne peut pas être créé ----------
  SC.verifierEcriture = (D, a, pr) => {
    const L = pr.lignes || []; const out = []; const ko = m => out.push(["ko", m]), av = m => out.push(["warn", m]), ok = m => out.push(["ok", m]); const r = x => E.round(E.num(x), E.dec(D));
    if (!L.length) return out;
    const td = L.reduce((x, l) => x + r(l.d), 0), tc = L.reduce((x, l) => x + r(l.c), 0);
    if (Math.abs(td - tc) > 0.005) ko("Écriture déséquilibrée : débit " + E.fmt(td) + ", crédit " + E.fmt(tc) + "."); else ok("Écriture équilibrée (" + E.fmt(td) + ")");
    const parent3 = c => { for (let i = c.length - 1; i >= 2; i--) if (E.compte(D, c.slice(0, i))) return true; return false; };
    const inconnus = [...new Set(L.map(l => String(l.compte || "")).filter(c => !c || !(E.compte(D, c) || parent3(c))))];
    if (inconnus.length) ko("Compte(s) absent(s) du plan du dossier : " + inconnus.map(c => c || "(vide)").join(", ") + "."); else ok("Tous les comptes existent dans le plan " + (D.ref || ""));
    if (L.some(l => r(l.d) < 0 || r(l.c) < 0 || (r(l.d) && r(l.c)))) ko("Une ligne porte un montant négatif ou à la fois un débit et un crédit.");
    const cl = c => String(c || "")[0]; const tvaDed = c => /^445/.test(c) || (famille(D) === "p" && /^4456/.test(c)); const tvaCol = c => /^443/.test(c) || (famille(D) === "p" && /^4457/.test(c));
    const solde = f => L.filter(l => f(String(l.compte))).reduce((x, l) => x + r(l.d) - r(l.c), 0);
    const aib = r(a.aib || 0), dz = a.douane || {}, ttc = a.ttc != null ? r(a.ttc) : null, av_ = a.typeDocument === "avoir" ? -1 : 1;
    if (["achat", "immo", "banque"].includes(a.sens)) {
      const avance = c => /^(25|238|409)/.test(c);
      const dep = solde(c => (["2", "3", "6"].includes(cl(c)) && !avance(c)) || tvaDed(c) || c === E.liaison(D, 20));
      if (ttc != null && a.typeDocument !== "recu_avance") { const att0 = r(ttc + aib), att1 = r(att0 + E.num(dz.tva || 0) + E.num(dz.aib || 0)); const att = Math.abs(av_ * dep - att1) <= 1 ? att1 : att0; if (Math.abs(av_ * dep - att) > 1) ko("Montant de la dépense dans l'écriture (" + E.fmt(av_ * dep) + ") ≠ total de la pièce (" + E.fmt(att) + (aib ? ", AIB compris" : "") + ")."); else ok("Total de la pièce retrouvé dans l'écriture (" + E.fmt(att) + ")"); }
      const tv = av_ * solde(tvaDed), lue = r(a.tva || 0) + r(dz.tva || 0); if (tv > lue + 1) ko("TVA récupérée (" + E.fmt(tv) + ") supérieure à la TVA de la pièce (" + E.fmt(lue) + ")."); else if (tv && !a.codeMecef && !a.douane && D.pays === "BJ") av("TVA récupérée sans code MECeF : à justifier.");
      if (L.some(l => cl(l.compte) === "7" && r(l.c))) av("Un compte de produit (classe 7) est crédité sur un achat : vérifiez le sens de l'opération.");
      const ca = a._aibCalc || {}; const retenu = -solde(c => c === E.liaison(D, 19)) * av_;
      if (ca.montant && !a.aibDejaPaye && !(a.aibRetenu != null && a.aibRetenu !== "")) { if (retenu + 1 < ca.montant) ko("AIB à retenir sur le prestataire (" + E.fmt(ca.montant) + ", " + ca.taux + " % de " + E.fmt(ca.base) + ", CGI) absent de l'écriture (compte " + E.liaison(D, 19) + ")."); else ok("AIB retenu conforme au CGI (" + E.fmt(ca.montant) + ")"); }
    } else if (a.sens === "vente") {
      const pdt = -solde(c => cl(c) === "7" || tvaCol(c) || c === E.liaison(D, 19));
      if (ttc != null) { if (Math.abs(av_ * pdt - r(ttc + aib)) > 1 && Math.abs(av_ * pdt - ttc) > 1) ko("Montant de la vente dans l'écriture (" + E.fmt(av_ * pdt) + ") ≠ total de la pièce (" + E.fmt(ttc) + ")."); else ok("Total de la facture retrouvé dans l'écriture (" + E.fmt(ttc) + ")"); }
      const tv = -av_ * solde(tvaCol); if (a.tva != null && Math.abs(tv - r(a.tva)) > 1) ko("TVA collectée (" + E.fmt(tv) + ") ≠ TVA de la facture (" + E.fmt(a.tva) + ").");
      if (L.some(l => cl(l.compte) === "6" && r(l.d))) av("Un compte de charge (classe 6) est débité sur une vente : vérifiez le sens de l'opération.");
    }
    const tiersL = L.filter(l => /^4[01]/.test(String(l.compte))); if (tiersL.length && tiersL.some(l => !l.tiers) && !a.tiersNom) av("Ligne de tiers sans fournisseur ou client : indiquez son nom.");
    if (a.date && D.exoDebut && (a.date < D.exoDebut || a.date > D.exoFin)) av("Date " + E.fdate(a.date) + " hors de l'exercice ouvert.");
    if (pr.ia && pr.ia.lignes.length && pr.source !== "ia" && !pr.ia.erreurs.length && pr.differe) { const g = X => { const m = {}; X.forEach(l => { const k = String(l.compte).slice(0, 3); m[k] = r((m[k] || 0) + r(l.d) - r(l.c)); }); return m; };
      const A = g(L), B = g(pr.ia.lignes); const diff = [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(k => Math.abs((A[k] || 0) - (B[k] || 0)) > 1).map(k => k + " : " + E.fmt(A[k] || 0) + " ici, " + E.fmt(B[k] || 0) + " selon l'IA");
      if (diff.length) av("Deuxième avis de l'IA différent — " + diff.slice(0, 4).join(" ; ") + "."); }
    else if (pr.ia && !pr.ia.erreurs.length && pr.source !== "ia" && !pr.differe) ok("Deuxième avis de l'IA identique");
    return out;
  };
  // écriture proposée par l'IA : comptes du plan du dossier (ou sous-comptes d'un compte connu), équilibre, tiers sur son compte individuel
  SC.ecritureIA = (D, a, tiers, lib, source) => {
    const r = x => E.round(E.num(x), E.dec(D)); const erreurs = []; const coll = [E.liaison(D, 4), E.liaison(D, 1), SC.cpt(D, ["481"], ["404"])].filter(Boolean);
    const lignes = (source || a.ecritureIA || []).filter(l => r(l.d) || r(l.c)).map(l => {
      let compte = String(l.compte || "").replace(/\D/g, "");
      const parent3 = c => { for (let i = c.length - 1; i >= 2; i--) if (E.compte(D, c.slice(0, i))) return true; return false; };
      if (!compte || !(E.compte(D, compte) || parent3(compte))) erreurs.push("Compte " + (l.compte || "vide") + " absent du plan du dossier.");
      let t = ""; if (coll.some(c => compte === c || (compte.length > c.length && compte.startsWith(c))) || /^4[01]1?$/.test(compte)) { t = tiers || ""; if (tiers) compte = E.tiersCompte(D, tiers, compte); }
      return { compte, tiers: t, d: r(l.d), c: r(l.c), lib: lib || l.lib };
    });
    if (!lignes.length) erreurs.push(source ? "Écriture vide." : "L'IA n'a pas proposé d'écriture.");
    const td = lignes.reduce((x, l) => x + l.d, 0), tc = lignes.reduce((x, l) => x + l.c, 0); if (Math.abs(td - tc) > 0.005) erreurs.push("Écriture de l'IA déséquilibrée (" + E.fmt(td - tc) + ").");
    return { lignes, erreurs, explication: a.explicationIA || "" };
  };
  SC.cpt = (D, o, p) => choisir(D, famille(D) === "p" ? p : famille(D) === "o" ? o : []);
  SC.compteVente = (D, services) => SC.compteVenteCat(D, services ? "v_services" : "v_marchandises");
  SC.trouverTiers = (D, a) => {
    const T = S.vals("tiers"); const ifu = chiffres(a.tiersIfu || (a.lu ? "" : a.ifu)); if (ifu) { const t = T.find(x => chiffres(x.nif) === ifu); if (t) return t.id; }
    if (a.tiersNom) { const n = a.tiersNom.toLowerCase().replace(/[^a-z0-9]/g, ""); const t = n.length > 3 && T.find(x => { const m = String(x.nom || "").toLowerCase().replace(/[^a-z0-9]/g, ""); return m.length > 3 && (m.includes(n) || n.includes(m)); }); if (t) return t.id; }
    return "";
  };

  // tiers absent du dossier : créé avec son nom et son identifiant fiscal, compte individuel sous le compte collectif de liaison
  SC.creerTiers = (D, nom, ifu, vente) => {
    const type = vente ? "Client" : "Fournisseur"; const parent = E.liaison(D, vente ? 1 : 4); let compte = parent; try { compte = S.nouveauSousCompte(parent); } catch (e) {}
    const id = window.PAGES && PAGES.nouveauCodeTiers ? PAGES.nouveauCodeTiers(nom) : E.uid();
    S.put("tiers", { id, nom: String(nom).trim().slice(0, 80), type, compte, nif: chiffres(ifu), tel: "", email: "", adresse: "", delai: 30 }); return id;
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
    else if (estPdf) { const buf = await fichier.arrayBuffer(); const txt = await textePdf(buf).catch(() => ""); if (txt.trim()) { a = SC.analyserTexte(txt); a.texte = txt.slice(0, 4000); a.luComplet = txt.length > 80; traces.push("texte du PDF lu"); } else traces.push("PDF sans texte (scanné)"); }
    else { image = await versImage(fichier, 2000, 0.85); const q = await qrImage(image.canvas); if (q) { Object.assign(a, { codeMecef: q.codeMecef, nim: q.nim, ifu: q.ifuVendeur, qrIfu: q.ifuVendeur, date: q.date, comptabilisable: true }); traces.push("QR code e-MECeF lu"); } const txt = await texteImage(image.canvas, image.dataUrl); if (txt) { a = { ...SC.analyserTexte(txt), ...a }; a.texte = txt.slice(0, 4000); a.luComplet = txt.length > 80; traces.push("texte de la photo lu sur l'appareil"); } }
    // analyse en ligne (lecture complète de la pièce) si le service est disponible
    if (fichier && !navigator.onLine) { traces.push("hors connexion : photo non analysée en ligne"); a.erreurLecture = "Pas de connexion Internet : la photo n'a pas été lue en ligne."; }
    else if (fichier && window.SYNC && SYNC.peutAnalyser && !SYNC.peutAnalyser()) { traces.push("compte non connecté au service en ligne"); a.erreurLecture = "Votre compte n'est pas connecté au service en ligne : déconnectez-vous puis reconnectez-vous pour faire lire les photos."; }
    else if (fichier && navigator.onLine && window.SYNC && SYNC.analyserPiece) {
      try { const base64 = estPdf ? await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(fichier); }) : image.dataUrl.split(",")[1];
        const j = await SYNC.analyserPiece({ type: estPdf ? "application/pdf" : "image/jpeg", data: base64, pays: D.pays, ref: D.ref, devise: D.devise, ifuDossier: D.ifu || "", nomDossier: D.nom || "", indices, plan: SC.planPourIA(D), liaisons: SC.liaisonsPourIA(D), activite: D.activite || "", habitudes: SC.habitudes(D), precision: indices.precision || "" });
        if (j && j.analyse) { const sv = SC.depuisServeur(j.analyse); for (const k in sv) if (sv[k] == null || sv[k] === "") delete sv[k];
          // le QR code ne l'emporte que s'il décrit la même pièce (une photo peut en contenir plusieurs)
          const memeQR = a.codeMecef && (!sv.codeMecef || codeNet(sv.codeMecef) === codeNet(a.codeMecef));
          if (a.codeMecef && !memeQR) { delete a.codeMecef; delete a.qrIfu; delete a.ifu; }
          a = { ...a, ...sv, ...(memeQR ? { codeMecef: a.codeMecef, nim: a.nim || sv.nim } : {}) }; a.luComplet = true; traces.push("pièce lue par l'IA en ligne");
          a.consultation = j.consultation || null; a._lecture = j.lecture || j.analyse; if (j.consultation && j.consultation.extraits) traces.push("textes consultés avant l'écriture : " + j.consultation.extraits.map(e => (/CGI/.test(e.source) ? "CGI " : "SYSCOHADA ") + e.ref).join(", ")); else if (j.consultation && j.consultation.echec) traces.push("consultation des textes indisponible"); }
        else { traces.push("analyse en ligne sans réponse"); a.erreurLecture = "Le service en ligne n'a pas répondu."; } }
      catch (e) { traces.push("analyse en ligne indisponible"); a.erreurLecture = e.message; }
    }
    if (fichier && a.luComplet !== true) a.luComplet = false;
    a.lu = !!fichier;
    return SC.finaliser(D, a, indices, { fichier, estPdf, image, traces });
  };
  // suite commune à la pièce principale et aux autres pièces de la même photo
  SC.finaliser = async (D, a, indices, { fichier, estPdf, image, traces }) => {
    // facture normalisée : existence vérifiée auprès de la DGI (code MECeF/DGI + NIM), sans rien conserver d'autre que le statut
    if (a.lu && D.pays === "BJ") await SC.verifierExistence(D, a);
    // indications de l'utilisateur : elles priment
    if (indices.type && indices.type !== "auto") { a.sens = { achat: "achat", immo: "immo", vente: "vente", salaire: "salaire", impot: "impot", banque: "banque", autre: "achat" }[indices.type]; if (indices.type === "banque") a.categorie = "frais_bancaires"; if (indices.type === "immo" && !(SC.CAT[a.categorie] || {}).i) a.categorie = "immo_informatique"; a.comptabilisable = true; }
    if (indices.ttc) { a.ttc = E.num(indices.ttc); a.ht = a.tva = null; }
    if (indices.tiers) a.tiersNom = indices.tiers;
    if (indices.paiement) a.paiement = indices.paiement;
    if (!a.sens) a.sens = !a.lu && a.ifu && D.ifu && String(a.ifu) === String(D.ifu).replace(/\D/g, "") ? "vente" : (SC.CAT[a.categorie] || {}).i ? "immo" : "achat";
    if (a.lu && !(indices.type && indices.type !== "auto")) SC.appliquerRole(D, a);
    // nature habituelle du fournisseur (retenue lors des écritures précédentes) : appliquée si la pièce ne détaille pas ses lignes
    const tH = ["achat", "immo"].includes(a.sens) && (D.tiers || {})[SC.trouverTiers(D, a)];
    if (tH && SC.CAT[tH.scanCat] && tH.scanCat !== a.categorie) { if (!a.categorie && !(a.lignesDetail || []).some(l => l.categorie)) { a.noteHabitude = "Nature habituelle de " + tH.nom + " appliquée : " + SC.CAT[tH.scanCat].l + "."; a.categorie = tH.scanCat; } else a.noteHabitude = "Pour information, " + tH.nom + " est habituellement classé en : " + SC.CAT[tH.scanCat].l + " (nature lue sur cette pièce : " + ((SC.CAT[a.categorie] || {}).l || "par ligne") + ")."; }
    // photo non lue (service en ligne en échec) : la pièce reste à traiter, on ne la déclare pas « non comptabilisable »
    if (a.comptabilisable == null) a.comptabilisable = !!(a.ttc || a.ht) || !!(a.erreurLecture && fichier);
    if (!a.date) a.date = E.today();
    if (!a.paiement) a.paiement = "credit";
    if (fichier && !estPdf && !a.ttc && !a.ht && !a.codeMecef && !(indices && indices.ttc)) { a.illisible = true; traces.push("photo non lue : indiquez le montant TTC (l'analyse en ligne lit les photos quand l'éditeur l'a activée)"); }
    a.traces = traces; a.image = image ? image.dataUrl : null;
    return a;
  };
  // autre pièce distincte trouvée sur la même photo (deux tickets côte à côte…)
  SC.autrePiece = async (D, a0, i) => {
    const raw = (a0.autresPieces || [])[i]; if (!raw) return null; const sv = SC.depuisServeur(raw); for (const k in sv) if (sv[k] == null || sv[k] === "") delete sv[k];
    const a = { ...sv, lu: true, luComplet: true, autresPieces: [] };
    return SC.finaliser(D, a, {}, { fichier: true, estPdf: false, image: a0.image ? { dataUrl: a0.image } : null, traces: ["pièce " + (i + 2) + " de la même photo, lue par l'IA en ligne"] });
  };
  SC.verifierExistence = async (D, a) => {
    const code = codeNet(a.codeMecef); if (!code || !a.nim) return; if (!window.SYNC || !SYNC.verifierMecef) return;
    try { const j = await SYNC.verifierMecef({ code, nim: a.nim, ifu: chiffres((a.vendeur || {}).ifu || a.qrIfu), total: a.ttc }); a.mecefVerif = j ? { statut: j.statut, ifuConcorde: j.ifuConcorde, totalConcorde: j.totalConcorde, erreur: j.erreur || "", le: new Date().toISOString() } : { statut: "hors_ligne" }; }
    catch (e) { a.mecefVerif = { statut: "indetermine", erreur: e.message }; }
  };
  // réponse du service d'analyse en ligne → format interne
  SC.depuisServeur = (x) => {
    const n = v => v == null || v === "" ? null : E.num(v); const sens = { achat: "achat", vente: "vente", salaire: "salaire", impot: "impot", banque: "banque", immobilisation: "immo", tresorerie: "autre", emprunt: "autre", social: "autre", note_frais: "autre", autre: "autre" }[x.sens] || null;
    return { comptabilisable: x.comptabilisable !== false, raison: x.raison || "", typeDocument: x.type_document || "", sens, categorie: x.vehicule === "utilitaire" && x.categorie === "immo_vehicule" ? "immo_vehicule_utilitaire" : SC.CAT[x.categorie] || SC.VCAT[x.categorie] || x.categorie === "cession_immo" ? x.categorie : null, sousType: String(x.sens || ""), date: /^\d{4}-\d{2}-\d{2}$/.test(x.date || "") ? x.date : null,
      numero: x.numero || "", tiersNom: x.tiers_nom || "", ifu: x.tiers_ifu || "", ht: n(x.montant_ht), tva: n(x.montant_tva), tauxTva: n(x.taux_tva), ttc: n(x.montant_ttc), aib: n(x.aib), codeMecef: x.code_mecef || "", nim: x.nim || "",
      paiement: { especes: "caisse", banque: "banque", virement: "banque", cheque: "banque", mobile_money: "mobile", carte: "banque", credit: "credit" }[x.mode_paiement] || null,
      salaire: x.salaire ? { brut: n(x.salaire.brut), net: n(x.salaire.net), cnssSalarie: n(x.salaire.cnss_salarie), its: n(x.salaire.its), cnssPatronale: n(x.salaire.cnss_patronale) } : null,
      impotNature: x.impot && x.impot.nature || "", confiance: n(x.confiance), libelle: x.libelle || "",
      typeDocument: { avoir: "avoir", recu_avance: "recu_avance" }[x.type_document] || x.type_document || "", vendeur: x.vendeur && (x.vendeur.nom || x.vendeur.ifu) ? { nom: x.vendeur.nom || "", ifu: chiffres(x.vendeur.ifu) } : null,
      client: x.client && (x.client.nom || x.client.ifu) ? { nom: x.client.nom || "", ifu: chiffres(x.client.ifu) } : null, compteurs: x.compteurs || "",
      lignesDetail: Array.isArray(x.lignes) ? x.lignes.slice(0, 200).map(l => ({ des: l.designation || "", qte: n(l.quantite), pu: n(l.prix_unitaire), montant: n(l.montant), groupe: l.groupe_taxe || "", categorie: SC.CAT[l.categorie] || SC.VCAT[l.categorie] ? l.categorie : (x.vehicule === "utilitaire" && l.categorie === "immo_vehicule" ? "immo_vehicule_utilitaire" : null) })) : null,
      ventilation: Array.isArray(x.ventilation) && x.ventilation.length ? x.ventilation.map(v => ({ groupe: String(v.groupe || "").toUpperCase(), total: n(v.total), imposable: n(v.imposable), impot: n(v.impot) })) : null,
      devise: /^[A-Z]{3}$/.test(x.devise || "") ? x.devise : null, horsRegion: x.fournisseur_hors_zone === true ? true : null, acompteDeduit: n(x.acompte_deduit),
      periode: x.periode && /^\d{4}-\d{2}-\d{2}$/.test(x.periode.debut || "") && /^\d{4}-\d{2}-\d{2}$/.test(x.periode.fin || "") ? { debut: x.periode.debut, fin: x.periode.fin } : null,
      douane: x.douane && (n(x.douane.tva) || n(x.douane.droits_et_taxes)) ? { droits: n(x.douane.droits_et_taxes), tva: n(x.douane.tva), aib: n(x.douane.aib), caf: n(x.douane.valeur_caf), nature: ["marchandises", "matieres", "fournitures", "immobilisation"].includes(x.douane.nature) ? x.douane.nature : "marchandises", justifie: x.douane.declaration_jointe !== false } : null,
      questionsLues: Array.isArray(x.questions) ? x.questions.slice(0, 5).map(String) : null,
      autresTaxes: n(x.autres_taxes), aibRetenu: n(x.aib_retenu), aibDejaPaye: n(x.aib_deja_paye), annotations: String(x.annotations || "").slice(0, 300),
      auNomDe: ["bailleur", "proprietaire", "salarie", "autre"].includes(x.au_nom_de) ? x.au_nom_de : null,
      ecritureIA: Array.isArray(x.ecriture) ? x.ecriture.slice(0, 40).map(l => ({ compte: String(l.compte || "").replace(/\s/g, ""), lib: String(l.libelle || "").slice(0, 120), d: n(l.debit) || 0, c: n(l.credit) || 0 })) : null,
      explicationIA: String(x.ecriture_explication || "").slice(0, 400),
      references: Array.isArray(x.references) ? x.references.slice(0, 12).map(r => ({ source: String(r.source || "").slice(0, 20), ref: String(r.ref || "").slice(0, 30), objet: String(r.objet || "").slice(0, 300) })).filter(r => r.ref) : null,
      corrections: String(x.corrections || "").slice(0, 500),
      autresPieces: Array.isArray(x.autres_pieces) ? x.autres_pieces.slice(0, 8).filter(y => y && typeof y === "object") : [] };
  };
  // ce que l'IA reçoit du dossier : référentiel, plan comptable (numéros et intitulés, sans les comptes de tiers) et comptes de liaison
  SC.planPourIA = D => Object.values(D.plan || {}).filter(c => c && !c._del && /^\d{2,8}$/.test(c.id) && (c.id.length <= (/^[46]/.test(c.id) ? 4 : 3) || (c.perso && !/^4[01]/.test(c.id)))).sort((x, y) => x.id < y.id ? -1 : 1).slice(0, 900).map(c => c.id + " " + String(c.lib || "").slice(0, 45));
  // habitudes du dossier : comptes retenus pour chaque tiers lors des écritures précédentes (IFU → comptes), pour que l'IA reprenne les choix du comptable
  SC.habitudes = D => { const o = {}; for (const t of Object.values(D.tiers || {})) { const i = chiffres(t && t.nif); if (t && !t._del && i && Array.isArray(t.scanComptes) && t.scanComptes.length) o[i] = { nom: t.nom, comptes: t.scanComptes.slice(0, 6) }; } return o; };
  SC.liaisonsPourIA = D => { const o = {}; E.LIAISON_NOMS.forEach((nm, i) => { if (i < 22) o[nm] = E.liaison(D, i + 1); }); return o; };

  // ---------- page ----------
  const P = window.PAGES;
  P.scan = { render(host) {
    const D = S.cur; const A = window.APP; const st = SC._etat = SC._etat || {};
    const ro = A.lectureSeule();
    host.innerHTML = A.entete("Scanner une pièce", "Photographiez ou choisissez une facture, un reçu, un bulletin, une quittance : la pièce est analysée, puis une écriture est proposée en brouillon", "") +
      (ro ? `<div class="banner warn">Lecture seule : le scanner ne peut pas créer d'écriture ici.</div>` : "") +
      `<div class="scan-zone"><div class="card"><div class="ch">1. La pièce</div>
        <div class="actions" style="flex-wrap:wrap">${U.btn("Prendre une photo", "pri", "photo")}${U.btn("Caméra en direct", "sec", "camera")}${U.btn("Choisir un ou plusieurs fichiers (images, PDF)", "sec", "fichier")}</div>
        <div id="scanvue" style="margin-top:10px">${st.apercu ? `<img src="${st.apercu}" alt="Pièce scannée">` : st.nomFichier ? `<p class="mut">${U.esc(st.nomFichier)}</p>` : `<p class="mut sm">Aucune pièce. Sur téléphone, « Prendre une photo » ouvre l'appareil photo.</p>`}</div></div>
      <div class="card form"><div class="ch">2. Indications (facultatives)</div><div class="fg">
        ${U.field({ k: "type", l: "Type d'opération", t: "sel", o: SC.TYPES.map(x => ({ v: x[0], t: x[1] })), v: st.indices && st.indices.type || "auto", w: "half" })}
        ${U.field({ k: "paiement", l: "Règlement", t: "sel", o: [{ v: "", t: "Détecter" }, ...SC.PAIEMENTS.map(x => ({ v: x[0], t: x[1] }))], v: st.indices && st.indices.paiement || "", w: "half" })}
        ${U.field({ k: "ttc", l: "Montant TTC (si la photo est peu lisible)", t: "num", v: st.indices && st.indices.ttc || "", w: "half" })}
        ${U.field({ k: "tiers", l: "Fournisseur ou client", v: st.indices && st.indices.tiers || "", w: "half" })}
        ${U.field({ k: "precision", l: "Précision sur la pièce (facultatif) : ex. « rémunération de la promotrice Pierre Fabre en pharmacie »", v: st.indices && st.indices.precision || "", w: "full" })}</div>
        <div class="actions"><span class="grow"></span>${U.btn("Analyser la pièce", "pri", "analyser")}</div><p class="mut sm" id="scanst"></p></div></div>
      <div id="scanres" style="margin-top:14px"></div>`;
    const vue = host.querySelector("#scanvue"); const etat = host.querySelector("#scanst");
    const prendre = (f) => { if (!f) return; st.fichier = f; st.nomFichier = f.name; st.analyse = null; if (/^image\//.test(f.type)) { const r = new FileReader(); r.onload = () => { st.apercu = r.result; vue.innerHTML = `<img src="${st.apercu}" alt="Pièce scannée">`; }; r.readAsDataURL(f); } else { st.apercu = null; vue.innerHTML = `<p>${U.esc(f.name)}</p>`; } host.querySelector("#scanres").innerHTML = ""; };
    const choisirFichier = (capture) => { const i = document.createElement("input"); i.type = "file"; i.accept = capture ? "image/*" : "image/*,application/pdf"; if (capture) i.setAttribute("capture", "environment"); else i.multiple = true;
      i.onchange = () => { const F = [...i.files]; if (!F.length) return; st.file = F.slice(1); st.faits = []; st.total = F.length; prendre(F[0]); if (F.length > 1) { etat.textContent = F.length + " pièces choisies : elles seront analysées l'une après l'autre."; lancer(); } }; i.click(); };
    const lancer = async () => { st.indices = U.formVals(host); const rang = (st.total || 1) - (st.file || []).length; etat.textContent = (st.total > 1 ? "Pièce " + rang + " sur " + st.total + " : " : "") + "lecture de la pièce puis consultation du SYSCOHADA" + (D.pays === "BJ" ? " et du CGI" : "") + "…";
      st.analyse = await SC.analyser(D, st.fichier || null, st.indices); st.edition = false;
      etat.textContent = (st.total > 1 ? "Pièce " + rang + " sur " + st.total + ". " : "") + (st.analyse.traces && st.analyse.traces.length ? "Lecture : " + st.analyse.traces.join(", ") + "." : "");
      return SC.resultat(host.querySelector("#scanres"), D); };
    st.suivantFichier = async () => { const f = (st.file || []).shift(); if (!f) { SC._etat = {}; location.hash = "#/bro"; return; } prendre(f); return A.action(lancer); };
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
        return lancer();
      }
    });
    if (st.analyse) SC.resultat(host.querySelector("#scanres"), D);
  } };

  SC.resultat = (h, D) => {
    const st = SC._etat; const a = st.analyse; const A = window.APP;
    const ico = { ok: "✔", warn: "⚠", ko: "✖" };
    const dessiner = () => {
      const pr = SC.proposer(D, a); st.prop = pr; const ctl = pr.controle || { items: [], bloquants: [] };
      const lecture = a.erreurLecture ? `<div class="banner warn" style="margin-bottom:12px"><b>Lecture incomplète.</b> ${U.esc(a.erreurLecture)} Complétez les champs à la main ou réessayez.</div>` : "";
      if (a.comptabilisable === false) { h.innerHTML = lecture + `<div class="card"><div class="banner warn"><b>Pièce non comptabilisable.</b> ${U.esc(a.raison || "")}</div><p class="mut sm">Classez-la avec le dossier de l'opération ; l'écriture sera passée à réception de la facture définitive.</p><div class="actions">${U.btn("C'est bien une pièce comptable", "sec", "forcer")}</div></div>`; return; }
      const bloque = !!(ctl.refus || ctl.bloquants.length); const code = String(a.codeMecef || "").replace(/[^A-Z0-9]/gi, "");
      const derog = { nom: "C'est bien l'entreprise (variante du nom)", ifu: "Dépense réelle de l'entreprise sans son IFU (TVA non récupérable)", tiers: "Dépense des locaux de l'entreprise, facture au nom du bailleur (TVA non récupérable)", lecture: "L'IFU de l'entreprise figure bien sur la pièce", mecef: "Je confirme la facture malgré tout" }[ctl.derog];
      const controles = a.lu ? `<div class="card" style="margin-bottom:14px"><div class="ch">Contrôles de la pièce</div>
        ${ctl.refus ? `<div class="banner err"><b>Pièce refusée.</b> ${U.esc(ctl.refus)}</div>` : ""}
        ${ctl.bloquants.map(x => `<div class="banner err" style="margin-top:6px">✖ ${U.esc(x)}</div>`).join("")}
        <ul class="scan-ctl">${ctl.items.map(([k, l]) => `<li class="${k}"><span>${ico[k]}</span>${U.esc(l)}</li>`).join("")}</ul>
        <div class="actions" style="flex-wrap:wrap">${derog && !A.lectureSeule() ? U.btn(derog, "sec", "derog") : ""}${code && a.nim && D.pays === "BJ" && (a.mecefVerif || {}).statut !== "existe" ? U.btn("Vérifier à la DGI", "sec", "verifier") : ""}${code && D.pays === "BJ" ? `<a class="btn ghost" href="https://sygmef.impots.bj/verification" target="_blank" rel="noopener">Vérifier sur le site de la DGI</a>` : ""}</div></div>` : "";
      const cats = Object.entries(SC.CAT).map(([k, v]) => ({ v: k, t: v.l })); const vd = a.vendeur || {}, cl = a.client || {};
      const natures = Object.entries(SC.CAT).map(([k, v]) => `<option value="${k}">${U.esc(v.l)}</option>`).join("");
      const detail = (a.lignesDetail || []).length && ["achat", "immo", "banque"].includes(a.sens) ? `<div class="card" style="margin-top:14px"><div class="ch">Lignes de la pièce : nature de chacune</div><p class="mut sm">Chaque ligne va dans le compte de sa nature ; l'écriture regroupe par compte. Corrigez une nature si besoin.</p>
        <table class="t scan-lignes"><thead><tr><th>Désignation</th><th class="r">Qté</th><th class="r">Montant</th><th>Gr.</th><th>Nature</th></tr></thead><tbody>${a.lignesDetail.map((l, i) => `<tr><td>${U.esc(l.des)}</td><td class="r">${U.mz(l.qte)}</td><td class="r">${U.mz(l.montant)}</td><td>${U.esc(l.groupe || "")}</td><td><select name="lc_${i}">${natures.replace(`value="${SC.effCat(a, l.categorie)}"`, `value="${SC.effCat(a, l.categorie)}" selected`)}</select></td></tr>`).join("")}</tbody></table></div>` : "";
      const quest = (pr.questions || []).length && !bloque ? `<div class="card" style="margin-bottom:14px"><div class="ch">À trancher</div><ul class="scan-ctl">${pr.questions.map(x => `<li class="warn"><span>?</span>${U.esc(x)}</li>`).join("")}</ul><p class="mut sm">Répondez en corrigeant la nature des lignes ou les champs ci-dessous${a._lecture ? ", ou en l'écrivant ici : l'IA reprend l'écriture avec votre précision, sans relire la photo (quelques secondes)." : "."}</p>
        ${a._lecture && !A.lectureSeule() ? `<div class="fg">${U.field({ k: "precisionIA", l: "Votre précision", v: a.precision || "", w: "full" })}</div><div class="actions">${U.btn("Relancer avec cette précision", "sec", "preciser")}</div>` : ""}</div>` : "";
      const achat = ["achat", "immo", "banque"].includes(a.sens); const dz = a.douane || {}; const etr = a.devise && D.devise && a.devise !== D.devise;
      const aLoyer = achat && D.pays === "BJ" && (a.categorie === "loyer" || (a.lignesDetail || []).some(l => l.categorie === "loyer"));
      const nAutres = (a.autresPieces || []).length; const autres = nAutres ? `<div class="banner" style="margin-bottom:12px"><b>Cette photo contient ${nAutres + 1} pièces distinctes.</b> Vous traitez la première ; ${nAutres > 1 ? "les " + nAutres + " autres seront proposées" : "l'autre sera proposée"} juste après la création de l'écriture. ${U.btn("Passer à la pièce suivante", "sec", "suivante")}</div>` : "";
      const notes = a.annotations ? `<p class="mut sm" style="margin-bottom:10px">Mentions manuscrites lues : ${U.esc(a.annotations)}</p>` : "";
      h.innerHTML = lecture + autres + notes + controles + quest + `<div class="g2e"><div class="card form"><div class="ch">3. Ce qui a été lu (modifiable)</div><div class="fg">
        ${U.field({ k: "sens", l: "Opération", t: "sel", o: [["achat", "Achat / dépense"], ["immo", "Immobilisation"], ["vente", "Vente"], ["salaire", "Salaire"], ["impot", "Impôt / déclaration"], ["banque", "Frais bancaires"], ["autre", "Autre pièce (relevé, emprunt, note de frais…)"]].map(x => ({ v: x[0], t: x[1] })), v: a.sens, w: "half" })}
        ${["achat", "immo", "banque"].includes(a.sens) ? U.field({ k: "categorie", l: "Nature de la dépense", t: "sel", o: cats, v: a.categorie || (a.sens === "immo" ? "immo_informatique" : a.sens === "banque" ? "frais_bancaires" : "marchandises"), w: "half" }) : a.sens === "vente" ? U.field({ k: "categorie", l: "Nature de la vente", t: "sel", o: Object.entries(SC.VCAT).map(([k, v]) => ({ v: k, t: v.l })), v: SC.VCAT[a.categorie] ? a.categorie : "v_marchandises", w: "half" }) : a.sens === "impot" ? U.field({ k: "impotNature", l: "Impôt (TVA, ITS, CNSS, IS, patente…)", v: a.impotNature || "", w: "half" }) : ""}
        ${a.lu && ["achat", "immo", "vente", "banque"].includes(a.sens) ? U.field({ k: "vNom", l: "Vendeur (émetteur)", v: vd.nom || "", w: "half" }) + U.field({ k: "vIfu", l: "IFU du vendeur", v: vd.ifu || a.qrIfu || "", w: "half" }) + U.field({ k: "cNom", l: "Client (destinataire)", v: cl.nom || "", w: "half" }) + U.field({ k: "cIfu", l: "IFU du client", v: cl.ifu || "", w: "half" }) : ""}
        ${U.field({ k: "date", l: "Date de la pièce", t: "date", v: a.date, w: "q" })}${U.field({ k: "numero", l: "N° de la pièce", v: a.numero || "", w: "q" })}
        ${U.field({ k: "tiersNom", l: a.sens === "vente" ? "Client (tiers)" : "Fournisseur (tiers)", v: a.tiersNom || "", w: "q" })}${U.field({ k: "tiersIfu", l: "IFU du tiers", v: a.tiersIfu || "", w: "q" })}
        ${U.field({ k: "ht", l: "Montant HT", t: "num", v: a.ht ?? "", w: "q" })}${U.field({ k: "tva", l: "TVA", t: "num", v: a.tva ?? "", w: "q" })}${U.field({ k: "ttc", l: "TTC", t: "num", v: a.ttc ?? "", w: "q" })}${U.field({ k: "aib", l: "AIB", t: "num", v: a.aib || "", w: "q" })}
        ${a.sens === "vente" && D.pays === "BJ" ? U.field({ k: "aibCli", l: "AIB retenu par le client (3 % services, 1 % travaux)", t: "sel", o: [{ v: "", t: "Selon le client (entreprise : oui)" }, { v: "1", t: "Oui" }, { v: "0", t: "Non" }], v: a.aibClientRetient == null ? "" : a.aibClientRetient ? "1" : "0", w: "half" }) : ""}
        ${achat ? U.field({ k: "autresTaxes", l: "Taxes sans TVA (surtaxe, CVSCEROP…)", t: "num", v: a.autresTaxes || "", w: "half" }) + U.field({ k: "aibRetenu", l: "AIB à retenir sur le prestataire" + ((a._aibCalc || {}).montant ? " (CGI : " + E.fmt(a._aibCalc.montant) + " = " + a._aibCalc.taux + " %)" : ""), t: "num", v: a.aibRetenu ?? "", ph: (a._aibCalc || {}).montant ? String(a._aibCalc.montant) + " (calcul automatique)" : "Aucune retenue", w: "half" }) : ""}
        ${U.field({ k: "paiement", l: "Règlement", t: "sel", o: SC.PAIEMENTS.map(x => ({ v: x[0], t: x[1] })), v: a.paiement, w: "half" })}
        ${["achat", "immo", "banque"].includes(a.sens) ? U.field({ k: "tvaDeductible", l: "TVA récupérable", t: "sel", o: [{ v: "", t: "Selon les règles fiscales" }, { v: "1", t: "Oui" }, { v: "0", t: "Non (incorporée au coût)" }], v: a.tvaDeductible == null ? "" : a.tvaDeductible ? "1" : "0", w: "half" }) : ""}
        ${U.field({ k: "codeMecef", l: "Code de la facture normalisée (MECeF, FNE…)", v: a.codeMecef || "", w: "half" })}${U.field({ k: "nim", l: "NIM", v: a.nim || "", w: "q" })}${U.field({ k: "compteurs", l: "Compteurs", v: a.compteurs || "", w: "q" })}
        ${achat ? U.field({ k: "typeDocument", l: "Type de pièce", t: "sel", o: [{ v: "", t: "Facture" }, { v: "avoir", t: "Avoir (annule tout ou partie d'une facture)" }, { v: "recu_avance", t: "Reçu d'acompte ou bons prépayés (avance)" }], v: ["avoir", "recu_avance"].includes(a.typeDocument) ? a.typeDocument : "", w: "half" }) + U.field({ k: "acompteDeduit", l: "Acompte déjà versé, déduit sur la facture", t: "num", v: a.acompteDeduit || "", w: "half" }) : ""}
        ${achat ? U.field({ k: "devise", l: "Devise de la pièce", v: a.devise || D.devise || "", w: "q" }) + (etr ? U.field({ k: "tauxChange", l: "Cours : 1 " + a.devise + " = ? " + D.devise, t: "num", v: a.tauxChange || "", w: "q" }) + U.field({ k: "acompteLocal", l: "Acompte : contre-valeur payée (" + D.devise + ")", t: "num", v: a.acompteLocal || "", w: "half" }) : "") + U.field({ k: "horsRegion", l: "Fournisseur hors zone (UEMOA/CEMAC)", t: "sel", o: [{ v: "", t: "Non" }, { v: "1", t: "Oui (achats hors Région)" }], v: a.horsRegion ? "1" : "", w: "half" }) : ""}
        ${achat ? U.field({ k: "pDebut", l: "Période couverte : du", t: "date", v: (a.periode || {}).debut || "", w: "q" }) + U.field({ k: "pFin", l: "au", t: "date", v: (a.periode || {}).fin || "", w: "q" }) : ""}
        ${aLoyer ? U.field({ k: "retenueLoyer", l: "Retenue de 12 % sur le loyer", t: "sel", o: [{ v: "", t: "Oui (locataire personne morale)" }, { v: "0", t: "Non" }], v: a.retenueLoyer === false ? "0" : "", w: "half" }) : ""}
        ${achat && (a.douane || a.categorie === "frais_achat") ? U.field({ k: "dTva", l: "TVA payée en douane", t: "num", v: dz.tva || "", w: "q" }) + U.field({ k: "dAib", l: "AIB payé en douane", t: "num", v: dz.aib || "", w: "q" }) + U.field({ k: "dNature", l: "Biens importés", t: "sel", o: [["marchandises", "Marchandises"], ["matieres", "Matières premières"], ["fournitures", "Fournitures"], ["immobilisation", "Immobilisation"]].map(x => ({ v: x[0], t: x[1] })), v: dz.nature || "marchandises", w: "q" }) + U.field({ k: "dJust", l: "Déclaration et quittance jointes", t: "sel", o: [{ v: "1", t: "Oui" }, { v: "0", t: "Non" }], v: dz.justifie === false ? "0" : "1", w: "q" }) : ""}</div>
        ${a.confiance != null ? `<p class="mut sm">Confiance de la lecture : ${Math.round(a.confiance * 100)} %</p><div class="scan-conf"><i style="width:${Math.round(a.confiance * 100)}%"></i></div>` : ""}</div>
        <div class="card" style="min-width:0;overflow-x:auto"><div class="ch">4. Écriture proposée (brouillon)</div>
        ${pr.ia && !bloque ? U.field({ k: "sourceEcriture", l: "Proposition", t: "sel", o: [{ v: "moteur", t: "Règles NexaCompta (fiscalité du pays, comptes de liaison)" }, { v: "ia", t: ((a.references || []).length ? "IA : conforme aux textes consultés (SYSCOHADA" + (D.pays === "BJ" ? ", CGI" : "") + ")" : "IA : lecture de la pièce avec le plan du dossier") + (pr.ia.erreurs.length ? " (incomplète)" : "") }], v: pr.source, w: "full" }) + (pr.differe ? `<p class="mut sm">Les deux propositions diffèrent : comparez-les avant de choisir.</p>` : "") + (pr.source === "moteur" && pr.ia.erreurs.length ? `<p class="mut sm">Proposition de l'IA écartée : ${U.esc(pr.ia.erreurs.join(" "))}</p>` : "") : ""}
        ${!bloque && !pr.lignes.length && !st.edition && !A.lectureSeule() ? `<div class="actions">${U.btn("Saisir l'écriture", "sec", "editer")}</div>` : ""}
        ${bloque ? `<div class="banner err">Aucune écriture : ${ctl.refus ? "la pièce est refusée." : "levez d'abord les points bloquants des contrôles (corrigez la lecture si elle est fausse)."}</div>` : `<p class="mut sm">Journal ${U.esc(pr.jrn)} · ${U.esc(pr.lib || "")}</p>
        ${st.edition ? `<div style="overflow-x:auto"><table class="t scan-ed"><thead><tr><th>Compte</th><th>Intitulé</th><th class="r">Débit</th><th class="r">Crédit</th><th></th></tr></thead><tbody>${(a.lignesManuelles || []).map((l, i) => `<tr><td><input name="ed_k_${i}" value="${U.esc(l.compte || "")}" inputmode="numeric" style="width:6.5em"></td><td>${U.esc(E.libCompte(D, l.compte) || "")}</td><td class="r"><input name="ed_d_${i}" value="${l.d || ""}" inputmode="decimal" style="width:6.5em;text-align:right"></td><td class="r"><input name="ed_c_${i}" value="${l.c || ""}" inputmode="decimal" style="width:6.5em;text-align:right"></td><td>${U.btn("✕", "ghost", "ligneMoins", ` data-i="${i}"`)}</td></tr>`).join("")}</tbody></table></div>
          <div class="actions">${U.btn("Ajouter une ligne", "sec", "lignePlus")}${U.btn("Revenir à la proposition", "ghost", "annulerEdition")}</div>`
        : `<table class="t"><thead><tr><th>Compte</th><th>Intitulé</th><th>Tiers</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${pr.lignes.map(l => `<tr><td class="mono">${U.esc(l.compte || "?")}</td><td>${U.esc(E.libCompte(D, l.compte) || "")}</td><td>${U.esc(l.tiers || "")}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td></tr>`).join("")}</tbody></table>`}
        ${(pr.textes || []).length ? `<div class="ch" style="margin-top:12px">Textes ${pr.source === "ia" && (a.references || []).length ? "consultés et appliqués" : "de référence de cette écriture"}</div><ul class="scan-ctl">${pr.textes.map(r => `<li class="ok"><span>§</span><b>${U.esc((/CGI/i.test(r.source) ? "CGI Bénin 2026 " : "Guide SYSCOHADA ") + r.ref)}</b>&nbsp;: ${U.esc(r.objet)}</li>`).join("")}</ul>` : a.consultation && a.consultation.echec ? `<div class="banner warn" style="margin-top:8px">Consultation des textes (SYSCOHADA, CGI) indisponible pour cette pièce : l'écriture de l'IA n'a pas été vérifiée sur les textes.</div>` : ""}
        ${(pr.verif || []).length ? `<div class="ch" style="margin-top:12px">Contrôle de l'écriture</div><ul class="scan-ctl">${pr.verif.map(([k, l]) => `<li class="${k}"><span>${ico[k]}</span>${U.esc(l)}</li>`).join("")}</ul>` : ""}
        ${pr.regul ? `<p class="mut sm" style="margin-top:10px"><b>Régularisation au ${E.fdate(pr.regul.date)}</b> (charges constatées d'avance)</p><table class="t"><tbody>${pr.regul.lignes.map(l => `<tr><td class="mono">${U.esc(l.compte)}</td><td>${U.esc(E.libCompte(D, l.compte) || "")}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td></tr>`).join("")}</tbody></table>${U.field({ k: "regulCloture", l: "Créer aussi cette régularisation (brouillon)", t: "sel", o: [{ v: "", t: "Oui" }, { v: "0", t: "Non" }], v: a.regulCloture === false ? "0" : "", w: "full" })}` : ""}
        ${pr.alertes.map(x => `<div class="banner warn" style="margin-top:8px">${U.esc(x)}</div>`).join("")}
        ${(pr.verif || []).some(x => x[0] === "ko") ? `<div class="banner err" style="margin-top:8px">Écriture non créée tant que les points en rouge ne sont pas corrigés : corrigez la lecture (montants, nature) ou modifiez l'écriture.</div>` : ""}
        ${a._lecture && !A.lectureSeule() && !(pr.questions || []).length && !st.edition ? `<details style="margin-top:10px"><summary>Le compte ne correspond pas ? Précisez la nature de l'opération à l'IA</summary><div class="fg">${U.field({ k: "precisionIA", l: "Ex. « rémunération mensuelle de la promotrice Pierre Fabre dans les pharmacies »", v: a.precision || "", w: "full" })}</div><div class="actions">${U.btn("Relancer avec cette précision", "sec", "preciser")}</div></details>` : ""}
        <div class="actions" style="margin-top:10px">${!A.lectureSeule() && !st.edition && pr.lignes.length ? U.btn("Modifier l'écriture", "sec", "editer") : ""}${(st.file || []).length ? U.btn("Ignorer cette pièce", "ghost", "ignorer") : ""}<span class="grow"></span>${A.lectureSeule() || (pr.verif || []).some(x => x[0] === "ko") ? "" : U.btn("Créer l'écriture en brouillon", "pri", "creer")}</div>
        <p class="mut sm">L'écriture reste en brouillon : contrôlez-la (pièce, comptes, TVA) puis validez-la dans Comptabilité › Brouillons.</p>`}</div></div>` + detail;
    };
    dessiner();
    h.onchange = e => { if (!e.target.name) return; const v = U.formVals(h); const n = x => x === "" || x == null ? null : E.num(x); const k = e.target.name;
      Object.assign(a, { sens: v.sens, categorie: v.categorie || a.categorie, impotNature: v.impotNature ?? a.impotNature, date: v.date, numero: v.numero, tiersNom: v.tiersNom, tiersIfu: chiffres(v.tiersIfu), aib: n(v.aib), paiement: v.paiement, codeMecef: v.codeMecef, nim: (v.nim || "").toUpperCase(), compteurs: v.compteurs, tvaDeductible: v.tvaDeductible === "" || v.tvaDeductible == null ? null : v.tvaDeductible === "1" });
      if (["vNom", "vIfu", "cNom", "cIfu"].includes(k)) { a.vendeur = { nom: v.vNom || "", ifu: chiffres(v.vIfu) }; a.client = { nom: v.cNom || "", ifu: chiffres(v.cIfu) }; if (k === "vIfu") a.qrIfu = a.qrIfu && chiffres(v.vIfu) === chiffres(a.qrIfu) ? a.qrIfu : a.qrIfu; SC.appliquerRole(D, a); }
      if (["codeMecef", "nim"].includes(k)) a.mecefVerif = null;
      if (/^lc_\d+$/.test(k)) { const l = (a.lignesDetail || [])[+k.slice(3)]; if (l) l.categorie = e.target.value; return dessiner(); }
      if ("typeDocument" in v) a.typeDocument = v.typeDocument || (["avoir", "recu_avance"].includes(a.typeDocument) ? "facture" : a.typeDocument);
      if ("acompteDeduit" in v) a.acompteDeduit = n(v.acompteDeduit); if ("acompteLocal" in v) a.acompteLocal = n(v.acompteLocal); if ("tauxChange" in v) a.tauxChange = n(v.tauxChange);
      if ("devise" in v) a.devise = (v.devise || "").toUpperCase().trim() || null; if ("horsRegion" in v) a.horsRegion = v.horsRegion === "1";
      if ("pDebut" in v) a.periode = v.pDebut && v.pFin ? { debut: v.pDebut, fin: v.pFin } : null; if ("retenueLoyer" in v) a.retenueLoyer = v.retenueLoyer !== "0"; if ("regulCloture" in v) a.regulCloture = v.regulCloture !== "0";
      if ("dTva" in v && (n(v.dTva) || n(v.dAib) || a.douane)) a.douane = { ...(a.douane || {}), tva: n(v.dTva), aib: n(v.dAib), nature: v.dNature || "marchandises", justifie: v.dJust !== "0" };
      if (["ht", "tva", "ttc"].includes(k)) { a.ht = n(v.ht); a.tva = n(v.tva); a.ttc = n(v.ttc); a.ventilation = null; if (k === "ttc") a.ht = a.tva = null; if (k === "ht") a.ttc = a.tva = null; }
      if (k === "sens" && v.sens === "immo" && !(SC.CAT[a.categorie] || {}).i) a.categorie = "immo_informatique";
      if (k === "precisionIA") { a.precision = e.target.value; return; }
      if (k === "sourceEcriture") { a.sourceEcriture = v.sourceEcriture; return dessiner(); }
      if (/^ed_[kdc]_\d+$/.test(k)) { const i = +k.split("_")[2], f = k.split("_")[1]; const l = a.lignesManuelles[i]; if (l) { if (f === "k") l.compte = String(e.target.value).replace(/\D/g, ""); else { l[f] = E.num(e.target.value) || 0; if (l[f]) l[f === "d" ? "c" : "d"] = 0; } } return dessiner(); }
      if (["aibRetenu", "autresTaxes"].includes(k)) { a[k] = n(v[k]); }
      if (k === "aibCli") a.aibClientRetient = v.aibCli === "" ? null : v.aibCli === "1";
      if (k === "sens") { const t = v.sens === "vente" ? a.client : a.vendeur; if (t && t.nom) { a.tiersNom = t.nom; a.tiersIfu = chiffres(t.ifu); } }
      dessiner(); };
    h.onclick = e => A.action(async () => {
      const act = e.target.closest("[data-act]")?.dataset.act; if (!act) return;
      if (act === "forcer") { a.comptabilisable = true; return dessiner(); }
      if (act === "preciser") { const v = (h.querySelector("[name=precisionIA]") || {}).value || ""; if (!v.trim()) throw new Error("Écrivez votre précision (ex. « honoraires de la promotrice, payés au mois »).");
        if (!navigator.onLine || !window.SYNC || !SYNC.preciserPiece) throw new Error("Connexion au service en ligne nécessaire.");
        U.toast("L'IA reprend l'écriture avec votre précision…", "info"); const j = await SYNC.preciserPiece({ lecture: a._lecture, precision: v, pays: D.pays, ref: D.ref, devise: D.devise, ifuDossier: D.ifu || "", nomDossier: D.nom || "", plan: SC.planPourIA(D), liaisons: SC.liaisonsPourIA(D), activite: D.activite || "", habitudes: SC.habitudes(D) });
        if (!j || !j.analyse) throw new Error("Le service en ligne n'a pas répondu.");
        const sv = SC.depuisServeur(j.analyse); for (const k in sv) if (sv[k] == null || sv[k] === "") delete sv[k];
        let b = { ...sv, lu: true, luComplet: true, image: a.image, _lecture: j.lecture || a._lecture, consultation: j.consultation || null, precision: v, paiement: a.paiement, derogations: a.derogations, autresPieces: a.autresPieces };
        b = await SC.finaliser(D, b, {}, { fichier: true, estPdf: false, image: a.image ? { dataUrl: a.image } : null, traces: (a.traces || []).concat(["écriture reprise avec la précision du comptable"]) });
        st.analyse = b; st.edition = false; return SC.resultat(h, D); }
      if (act === "editer") { const pr = st.prop; a.lignesManuelles = (pr.lignes.length ? pr.lignes : [{ compte: "", d: 0, c: 0 }, { compte: "", d: 0, c: 0 }]).map(l => ({ compte: l.compte, d: l.d, c: l.c })); st.edition = true; return dessiner(); }
      if (act === "lignePlus") { const L = a.lignesManuelles; const td = L.reduce((x, l) => x + E.num(l.d), 0), tc = L.reduce((x, l) => x + E.num(l.c), 0); L.push({ compte: "", d: tc > td ? E.round(tc - td, E.dec(D)) : 0, c: td > tc ? E.round(td - tc, E.dec(D)) : 0 }); return dessiner(); }
      if (act === "ligneMoins") { a.lignesManuelles.splice(+e.target.closest("[data-i]").dataset.i, 1); return dessiner(); }
      if (act === "annulerEdition") { delete a.lignesManuelles; st.edition = false; return dessiner(); }
      if (act === "ignorer") { st.edition = false; return st.suivantFichier && st.suivantFichier(); }
      if (act === "suivante") { const suite = await SC.autrePiece(D, a, 0); suite.autresPieces = a.autresPieces.slice(1); st.analyse = suite; return SC.resultat(h, D); }
      if (act === "derog") { let c = (st.prop.controle || {}).derog; if (c === "tiers") c = "ifu"; if (c) { a.derogations = { ...(a.derogations || {}), [c]: true }; if (c === "ifu") a.tvaDeductible = false; } return dessiner(); }
      if (act === "verifier") { if (!navigator.onLine) throw new Error("Pas de connexion Internet : la vérification se fera une fois en ligne."); await SC.verifierExistence(D, a); if ((a.mecefVerif || {}).statut === "hors_ligne") throw new Error("Connectez-vous à votre compte en ligne pour vérifier la facture."); U.toast({ existe: "Facture trouvée à la DGI.", introuvable: "La DGI ne trouve pas cette facture.", indetermine: "Réponse de la DGI non concluante : vérifiez sur son site." }[(a.mecefVerif || {}).statut] || "Vérification faite."); return dessiner(); }
      if (act === "creer") {
        let pr = st.prop; if (!pr.lignes.length) throw new Error("Aucune écriture à créer.");
        if (["achat", "immo", "vente", "banque"].includes(a.sens) && !SC.trouverTiers(D, a)) { if (!a.tiersNom) throw new Error("Indiquez le nom du " + (a.sens === "vente" ? "client" : "fournisseur") + " : il sera créé avec l'écriture."); const id = SC.creerTiers(D, a.tiersNom, a.tiersIfu, a.sens === "vente"); U.toast((a.sens === "vente" ? "Client" : "Fournisseur") + " « " + a.tiersNom + " » créé (" + id + ")."); pr = st.prop = SC.proposer(D, a); }
        if (pr.lignes.some(l => !l.compte)) throw new Error("Un compte manque dans l'écriture proposée.");
        if ((pr.verif || []).some(x => x[0] === "ko")) throw new Error("Corrigez d'abord les points en rouge du contrôle de l'écriture.");
        S.assurerComptes(pr.lignes.map(l => l.compte));
        const pc = S.enregistrerPiece({ jrn: pr.jrn, date: a.date, lib: pr.lib, ref: a.numero || "", lignes: pr.lignes, scan: { mecef: a.codeMecef || "", nim: a.nim || "", compteurs: a.compteurs || "", existenceDGI: (a.mecefVerif || {}).statut || "", sources: a.traces || [], lignes: (a.lignesDetail || []).slice(0, 200), derogations: a.derogations || null, textes: (pr.textes || []).map(r => r.source + " " + r.ref + " : " + r.objet).slice(0, 12), source: pr.source || "moteur" } }, "brouillon");
        if (st.apercu || a.image) { try { await S.joindreJustif(pc.id, a.image || st.apercu, { nom: st.nomFichier || "pièce scannée", type: "image/jpeg", le: new Date().toISOString() }); } catch (x) {} }
        let rg = null; if (pr.regul && a.regulCloture !== false) { S.assurerComptes(pr.regul.lignes.map(l => l.compte)); rg = S.enregistrerPiece({ jrn: E.jrnDefaut(D, "od"), date: pr.regul.date, lib: "Charges constatées d'avance · " + pr.lib, ref: a.numero || "", lignes: pr.regul.lignes.map(l => ({ ...l, lib: "CCA · " + pr.lib })) }, "brouillon"); }
        U.toast("Brouillon " + pc.num + " créé" + (rg ? " (et régularisation " + rg.num + ")" : "") + ". Contrôlez-le puis validez-le.");
        st.edition = false;
        const tid = SC.trouverTiers(D, a); const t = tid && (D.tiers || {})[tid];
        if (t) { const cs = [...new Set(pr.lignes.map(l => String(l.compte)).filter(c => /^[267]/.test(c)))].map(c => c + " " + (E.libCompte(D, c) || ""));
          const maj = { ...t }; if (SC.CAT[a.categorie] && ["achat", "immo"].includes(a.sens)) maj.scanCat = a.categorie; if (cs.length) maj.scanComptes = [...new Set(cs.concat(t.scanComptes || []))].slice(0, 6);
          if (maj.scanCat !== t.scanCat || JSON.stringify(maj.scanComptes) !== JSON.stringify(t.scanComptes)) { try { S.put("tiers", maj); } catch (x) {} } }
        if ((a.autresPieces || []).length) { const suite = await SC.autrePiece(D, a, 0); suite.autresPieces = a.autresPieces.slice(1); st.analyse = suite; U.toast("Brouillon " + pc.num + " créé. Pièce suivante de la même photo."); return SC.resultat(h, D); }
        if ((st.file || []).length && st.suivantFichier) { U.toast("Brouillon " + pc.num + " créé. Pièce suivante : " + st.file.length + " restante(s)."); st.faits = (st.faits || []).concat(pc.num); return st.suivantFichier(); }
        if ((st.faits || []).length) { U.toast("Lot terminé : " + (st.faits.length + 1) + " brouillons créés."); SC._etat = {}; location.hash = "#/bro"; return; }
        SC._etat = {}; location.hash = "#/sai/" + pc.id;
      }
    });
  };
})();

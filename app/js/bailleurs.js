/* NexaCompta — bailleurs de fonds par défaut et modèles de rapports financiers.
   Chaque bailleur a sa devise usuelle, sa périodicité, ses rubriques budgétaires (rattachées aux comptes) et son modèle de rapport :
   Banque mondiale : RFI (rapport financier intérimaire, IFR 1-A à 1-D) ; BAD, FIDA, BOAD, BID : RFI ; Union européenne : rapport
   financier par rubrique (coûts directs, coûts indirects, paiement demandé) ; AFD : tableau emplois-ressources ; agences des
   Nations unies : formulaire FACE ; USAID : SF-425 ; Fonds mondial : PU/DR ; autres : budget / réalisé.
   E.rapportBailleur(d, code, d1, d2) -> { titre, modele, entete, sections:[{ titre, cols, lignes:[{ c:[…], tot, sous }], note }], attestation } */
(function () {
  const E = window.ENGINE;
  const R = (code, lib, comptes) => ({ code, lib, comptes });
  const IFR = [R("CAT1", "Travaux", "23"), R("CAT2", "Biens et équipements", "2 24 60"), R("CAT3", "Services de consultants", "632 6324"), R("CAT4", "Formations et ateliers", "633 6181"), R("CAT5", "Coûts opérationnels", "6 61 62 63 64 65 66 67")];
  const UE = [R("1", "Ressources humaines", "66"), R("2", "Voyages", "618 6181"), R("3", "Équipements et fournitures", "2 24 60"), R("4", "Bureau local", "61 62 605 64"), R("5", "Autres coûts, services", "63 65 67"), R("6", "Autres", "6")];
  const GEN = [R("L1", "Personnel", "66"), R("L2", "Équipements", "2"), R("L3", "Formations et prestations", "63 62"), R("L4", "Déplacements", "618"), R("L5", "Fonctionnement", "6 60 61 64 65 67")];
  const B = (id, nom, sigle, type, devise, modele, periodicite, delai, lignes, note) => ({ id, nom, sigle, type, devise, modele, periodicite, delai, lignes, note });
  const BAILLEURS = [
    B("BM", "Banque mondiale (IDA / BIRD)", "BM", "Multilatéral", "USD", "BM_RFI", "Trimestriel", 45, IFR, "Rapport financier intérimaire (RFI / IFR) non audité, à transmettre dans les 45 jours suivant la fin du trimestre (ou du semestre selon l'accord de financement)."),
    B("BAD", "Banque africaine de développement (BAD / FAD)", "BAD", "Multilatéral", "USD", "BAD_RFI", "Trimestriel", 45, IFR, "Rapport financier intérimaire trimestriel ; état du compte spécial."),
    B("FIDA", "Fonds international de développement agricole (FIDA)", "FIDA", "Multilatéral", "USD", "BM_RFI", "Trimestriel", 45, IFR, "RFI au format IFR (sources et emplois, compte désigné, prévisions)."),
    B("BOAD", "Banque ouest-africaine de développement (BOAD)", "BOAD", "Multilatéral", "XOF", "BAD_RFI", "Trimestriel", 45, IFR, "Rapport financier intérimaire ; état du compte spécial."),
    B("BID", "Banque islamique de développement (BID)", "BID", "Multilatéral", "USD", "BAD_RFI", "Semestriel", 60, IFR, "Rapport financier intérimaire semestriel."),
    B("UE", "Union européenne (Commission européenne)", "UE", "Multilatéral", "EUR", "UE_FIN", "Annuel", 60, UE, "Rapport financier par rubrique du budget de l'action (coûts directs, coûts indirects plafonnés, ressources et paiement demandé)."),
    B("AFD", "Agence française de développement (AFD)", "AFD", "Bilatéral", "EUR", "AFD_RF", "Semestriel", 60, GEN, "Rapport d'exécution financière : tableau emplois-ressources, situation de trésorerie, prévisions du semestre suivant."),
    B("PNUD", "Programme des Nations unies pour le développement (PNUD)", "PNUD", "Nations unies", "USD", "ONU_FACE", "Trimestriel", 15, GEN, "Formulaire FACE (autorisation de financement et certificat de dépenses)."),
    B("UNICEF", "UNICEF", "UNICEF", "Nations unies", "USD", "ONU_FACE", "Trimestriel", 15, GEN, "Formulaire FACE."),
    B("UNFPA", "UNFPA", "UNFPA", "Nations unies", "USD", "ONU_FACE", "Trimestriel", 15, GEN, "Formulaire FACE."),
    B("PAM", "Programme alimentaire mondial (PAM)", "PAM", "Nations unies", "USD", "ONU_FACE", "Trimestriel", 30, GEN, "Rapport financier trimestriel (format FACE)."),
    B("USAID", "USAID (États-Unis)", "USAID", "Bilatéral", "USD", "USAID_SF425", "Trimestriel", 30, GEN, "Federal Financial Report SF-425, dans les 30 jours suivant le trimestre."),
    B("FM", "Fonds mondial (sida, tuberculose, paludisme)", "FM", "Multilatéral", "USD", "FM_PUDR", "Semestriel", 45, GEN, "Rapport sur les progrès et demande de décaissement (PU/DR) : dépenses par module et position de trésorerie."),
    B("GIZ", "GIZ / KfW (Allemagne)", "GIZ", "Bilatéral", "EUR", "GEN", "Semestriel", 30, GEN, "Rapport financier budget / réalisé."),
    B("ENABEL", "Enabel (Belgique)", "ENABEL", "Bilatéral", "EUR", "GEN", "Trimestriel", 30, GEN, "Rapport financier budget / réalisé."),
    B("SUISSE", "Coopération suisse (DDC)", "DDC", "Bilatéral", "CHF", "GEN", "Annuel", 60, GEN, "Rapport financier budget / réalisé."),
    B("PAYSBAS", "Ambassade des Pays-Bas", "NL", "Bilatéral", "EUR", "GEN", "Annuel", 60, GEN, "Rapport financier budget / réalisé."),
    B("FONDATION", "Fondation privée (Gates, Mastercard, Hewlett…)", "FOND", "Fondation", "USD", "GEN", "Semestriel", 30, GEN, "Rapport financier budget / réalisé."),
    B("ETAT", "État / budget national (contrepartie)", "ETAT", "Public", "XOF", "GEN", "Trimestriel", 30, GEN, "Rapport d'exécution budget / réalisé."),
  ];
  const MODELES = { BM_RFI: "RFI Banque mondiale (IFR 1-A à 1-D)", BAD_RFI: "RFI BAD (ressources, emplois, compte spécial, prévisions)", UE_FIN: "Rapport financier Union européenne", AFD_RF: "Rapport d'exécution financière AFD", ONU_FACE: "Formulaire FACE (Nations unies)", USAID_SF425: "SF-425 Federal Financial Report (USAID)", FM_PUDR: "PU/DR Fonds mondial", GEN: "Rapport budget / réalisé (standard)" };
  window.BAILLEURS = { liste: BAILLEURS, MODELES, trouver: (nom) => { if (!nom) return null; const n = String(nom).toLowerCase(); return BAILLEURS.find(b => b.id.toLowerCase() === n || b.nom.toLowerCase() === n || b.sigle.toLowerCase() === n) || BAILLEURS.find(b => n.includes(b.sigle.toLowerCase()) && b.sigle.length > 2) || null; } };

  // ---------- calculs communs ----------
  const r2 = x => E.round(x || 0, 2);
  const trimestres = (dfin, n) => { const out = []; let y = +dfin.slice(0, 4), q = Math.floor((+dfin.slice(5, 7) - 1) / 3) + 1; for (let i = 0; i < n; i++) { if (++q > 4) { q = 1; y++; } const m1 = (q - 1) * 3 + 1; out.push({ lib: "T" + q + " " + y, d1: y + "-" + String(m1).padStart(2, "0") + "-01", d2: new Date(Date.UTC(y, m1 + 2, 0)).toISOString().slice(0, 10) }); } return out; };
  // prévisions par ligne pour les trimestres suivants : budget découpé du projet, sinon reste à dépenser étalé sur les trimestres restants
  const previsions = (d, p, s, d2, n) => {
    const Q = trimestres(d2, n); const per = E.periodesProjet(p); const restants = Math.max(1, Math.ceil(Math.max(0, E.days(d2, p.fin || d2)) / 91.3));
    return { Q, lignes: s.lignes.filter(l => !l.hors).map(l => { const src = (p.lignes || []).find(x => x.code === l.code) || {}; return { code: l.code, lib: l.lib, v: Q.map(q => {
      if (q.d1 > (p.fin || q.d1)) return 0;
      if (per.length) { const x = per.find(z => q.d1 >= z.d1 && q.d1 <= z.d2); if (!x) return 0; const v = E.num((src.rep || {})[x.id]); return r2(p.decoupage === "annee" ? v / 4 : v); }
      return r2(Math.max(0, l.budgetDev - l.cumulDev) / restants); }) }; }) };
  };
  const soldeCompte = (d, compte, d2) => compte ? E.grandLivre(d, { compte, prefix: true }, "1900-01-01", d2).soldeFinal : null;

  E.rapportBailleur = (d, code, d1, d2) => {
    const s = E.suiviProjet(d, code, d1, d2); if (!s) return null; const p = s.projet;
    const bl = window.BAILLEURS.trouver(p.bailleurId || p.bailleur) || null; const modele = p.modeleRapport || (bl && bl.modele) || "GEN";
    const k = (o, x) => s.enDev ? o[x + "Dev"] : o[x]; const dv = s.devise; const tU = s.tauxUtilise || 1;
    const debAn = (d2.slice(0, 4) + "-01-01") < (p.debut || "") ? p.debut : d2.slice(0, 4) + "-01-01";
    const sAn = E.suiviProjet(d, code, debAn, d2);
    const recuAvant = r2(k(s, "recu") - k(s, "recuPer")), depAvant = r2(k(s, "cumul") - k(s, "periode")), ouverture = r2(recuAvant - depAvant);
    const cloture = r2(ouverture + k(s, "recuPer") - k(s, "periode"));
    const sc = soldeCompte(d, p.compteTreso, d2); const scDev = sc == null ? null : r2(s.enDev ? sc / tU : sc);
    const lignes = s.lignes; const nom = (bl && bl.sigle) || p.bailleur || "bailleur";
    const ent = [["Projet", p.nom + " (" + p.id + ")"], ["Bailleur", p.bailleur || (bl && bl.nom) || ""], ["Accord / convention n°", p.convention || ""], ["Période du rapport", E.fdate(d1) + " – " + E.fdate(d2)], ["Monnaie du rapport", dv + (s.enDev ? " (1 " + dv + " = " + E.fmt(s.tauxBudget, 3) + " " + d.devise + ")" : "")], ["Entité d'exécution", d.nom || ""]];
    const doc = { modele, nomModele: MODELES[modele], titre: MODELES[modele] || "Rapport financier", entete: ent, sections: [], devise: dv, bailleur: bl, projet: p };
    const sig = ["Établi par : Responsable administratif et financier", "Approuvé par : Coordonnateur du projet"];
    const attest = "Nous certifions que les dépenses présentées dans ce rapport ont été effectuées pour les besoins exclusifs du projet, conformément à l'accord de financement, et qu'elles sont justifiées par des pièces conservées à la disposition du bailleur et des auditeurs.";
    const ifr = (special) => {
      const L = lignes.map(l => ({ c: [l.code, l.lib, k(l, "periode"), r2(sAn.lignes.find(x => x.code === l.code) ? k(sAn.lignes.find(x => x.code === l.code), "periode") : 0), k(l, "cumul")] }));
      doc.sections.push({ titre: (modele === "BM_RFI" ? "RFI 1-A · " : "1. ") + "État des sources et emplois des fonds", cols: ["Réf.", "Rubrique", "Période", "Exercice (cumul de l'année)", "Cumul depuis le début"], num: [2, 3, 4], lignes: [
        { c: ["", "Solde de trésorerie d'ouverture", ouverture, r2(k(s, "recu") - k(sAn, "recuPer") - (k(s, "cumul") - k(sAn, "periode"))), 0], sous: 1 },
        { c: ["", "SOURCES", "", "", ""], sous: 1 },
        { c: ["S1", "Fonds reçus du bailleur (" + nom + ")", k(s, "recuPer"), k(sAn, "recuPer"), k(s, "recu")] },
        { c: ["S2", "Fonds de contrepartie et autres sources", 0, 0, 0] },
        { c: ["", "Total des sources", k(s, "recuPer"), k(sAn, "recuPer"), k(s, "recu")], tot: 1 },
        { c: ["", "EMPLOIS (par catégorie)", "", "", ""], sous: 1 }, ...L,
        { c: ["", "Total des emplois", k(s, "periode"), k(sAn, "periode"), k(s, "cumul")], tot: 1 },
        { c: ["", "Solde de trésorerie de clôture (ouverture + sources − emplois)", cloture, "", r2(k(s, "recu") - k(s, "cumul"))], tot: 1 },
        ...(scDev != null ? [{ c: ["", "Représenté par : solde du " + special + " (" + p.compteTreso + ")", scDev, "", ""] }, { c: ["", "Écart à expliquer", r2(cloture - scDev), "", ""] }] : []) ] });
      doc.sections.push({ titre: (modele === "BM_RFI" ? "RFI 1-B · " : "2. ") + "Emplois des fonds par catégorie / composante", cols: ["Réf.", "Catégorie", "Budget total", "Réalisé période", "Réalisé cumulé", "Solde du budget", "Taux d'exécution %"], num: [2, 3, 4, 5, 6],
        lignes: [...lignes.map(l => ({ c: [l.code, l.lib, k(l, "budget"), k(l, "periode"), k(l, "cumul"), k(l, "reste"), l.budgetDev ? r2(l.cumulDev / l.budgetDev * 100) : ""] })), { c: ["", "Total", k(s, "budget"), k(s, "periode"), k(s, "cumul"), k(s, "reste"), s.taux], tot: 1 }] });
      const avance = k(s, "recu"), justif = Math.min(k(s, "cumul"), avance);
      doc.sections.push({ titre: (modele === "BM_RFI" ? "RFI 1-C · État du compte désigné" : "3. État du compte spécial"), cols: ["N°", "Rubrique", "Montant"], num: [2], lignes: [
        { c: ["1", "Avances cumulées reçues du bailleur sur le " + special, avance] },
        { c: ["2", "Moins : dépenses justifiées / documentées cumulées", r2(justif)] },
        { c: ["3", "Solde à justifier (1 − 2)", r2(avance - justif)], tot: 1 },
        { c: ["4", "Solde du " + special + " selon le relevé bancaire au " + E.fdate(d2), scDev == null ? "(compte bancaire du projet à renseigner)" : scDev] },
        { c: ["5", "Dépenses payées non encore justifiées / en cours de justification", scDev == null ? "" : Math.max(0, r2(avance - justif - scDev))] },
        { c: ["6", "Écart à expliquer (3 − 4 − 5)", scDev == null ? "" : r2(avance - justif - scDev - Math.max(0, r2(avance - justif - scDev)))], tot: 1 } ] });
      const pv = previsions(d, p, s, d2, 2); const tp = pv.Q.map((_, i) => r2(pv.lignes.reduce((a, l) => a + l.v[i], 0))); const tt = r2(tp.reduce((a, x) => a + x, 0));
      doc.sections.push({ titre: (modele === "BM_RFI" ? "RFI 1-D · " : "4. ") + "Prévisions de dépenses des deux trimestres suivants", cols: ["Réf.", "Catégorie", ...pv.Q.map(q => q.lib), "Total"], num: [2, 3, 4],
        lignes: [...pv.lignes.map(l => ({ c: [l.code, l.lib, ...l.v, r2(l.v.reduce((a, x) => a + x, 0))] })), { c: ["", "Total des prévisions", ...tp, tt], tot: 1 },
          { c: ["", "Moins : solde disponible à la clôture", "", "", r2(k(s, "recu") - k(s, "cumul"))] }, { c: ["", "Montant de l'avance à demander", "", "", Math.max(0, r2(tt - (k(s, "recu") - k(s, "cumul"))))], tot: 1 }],
        note: "Prévisions établies à partir du budget découpé du projet, ou à défaut du reste à dépenser réparti sur les trimestres restants : ajustez-les au plan de travail et budget annuel (PTBA)." });
      doc.attestation = attest; doc.signatures = sig;
    };
    if (modele === "BM_RFI") ifr("compte désigné");
    else if (modele === "BAD_RFI") ifr("compte spécial");
    else if (modele === "UE_FIN") {
      const ti = E.num(p.tauxIndirect != null && p.tauxIndirect !== "" ? p.tauxIndirect : 7), tc = E.num(p.tauxCofin != null && p.tauxCofin !== "" ? p.tauxCofin : 100);
      const dirB = k(s, "budget"), dirP = k(s, "periode"), dirC = k(s, "cumul"); const ind = x => r2(x * ti / 100);
      doc.sections.push({ titre: "1. Dépenses par rubrique du budget de l'action", cols: ["Rubrique", "Intitulé", "Budget total", "Dépenses de la période", "Dépenses cumulées", "% du budget", "Solde du budget"], num: [2, 3, 4, 5, 6],
        lignes: [...lignes.map(l => ({ c: [l.code, l.lib, k(l, "budget"), k(l, "periode"), k(l, "cumul"), l.budgetDev ? r2(l.cumulDev / l.budgetDev * 100) : "", k(l, "reste")] })),
          { c: ["7", "Sous-total des coûts directs éligibles", dirB, dirP, dirC, dirB ? r2(dirC / dirB * 100) : "", r2(dirB - dirC)], tot: 1 },
          { c: ["8", "Coûts indirects (" + ti + " % des coûts directs)", ind(dirB), ind(dirP), ind(dirC), "", r2(ind(dirB) - ind(dirC))] },
          { c: ["9", "Total des coûts éligibles (7 + 8)", r2(dirB + ind(dirB)), r2(dirP + ind(dirP)), r2(dirC + ind(dirC)), dirB ? r2(dirC / dirB * 100) : "", r2(dirB + ind(dirB) - dirC - ind(dirC))], tot: 1 }] });
      const elig = r2(dirC + ind(dirC)), du = r2(elig * tc / 100);
      doc.sections.push({ titre: "2. Ressources et calcul du paiement demandé", cols: ["", "Rubrique", "Montant"], num: [2], lignes: [
        { c: ["A", "Total des coûts éligibles cumulés", elig] }, { c: ["B", "Taux de cofinancement de l'Union européenne", tc + " %"] },
        { c: ["C", "Contribution de l'Union européenne due (A × B)", du], tot: 1 }, { c: ["D", "Préfinancements déjà reçus de l'Union européenne", k(s, "recu")] },
        { c: ["E", "Contributions des autres sources (cofinancement)", r2(elig - du)] }, { c: ["F", "Montant du paiement demandé (C − D)", r2(du - k(s, "recu"))], tot: 1 } ],
        note: "Les coûts indirects sont plafonnés au taux prévu par la convention (7 % par défaut). Un montant négatif en F correspond à un préfinancement non encore utilisé." });
      doc.attestation = "Le bénéficiaire certifie que les informations figurant dans ce rapport financier sont complètes, fiables et sincères, que les coûts déclarés sont éligibles conformément au contrat et qu'ils sont justifiés par des pièces probantes."; doc.signatures = ["Le coordinateur de l'action", "Le responsable financier"];
    } else if (modele === "AFD_RF") {
      doc.sections.push({ titre: "1. Tableau emplois-ressources", cols: ["Réf.", "Rubrique", "Prévu (budget)", "Période", "Cumul", "% d'exécution"], num: [2, 3, 4, 5], lignes: [
        { c: ["", "RESSOURCES", "", "", "", ""], sous: 1 }, { c: ["R1", "Financement AFD", E.num(p.montant) || k(s, "budget"), k(s, "recuPer"), k(s, "recu"), (E.num(p.montant) || k(s, "budget")) ? r2(k(s, "recu") / (E.num(p.montant) || k(s, "budget")) * 100) : ""] },
        { c: ["R2", "Contrepartie nationale / autres", 0, 0, 0, ""] }, { c: ["", "Total ressources", E.num(p.montant) || k(s, "budget"), k(s, "recuPer"), k(s, "recu"), ""], tot: 1 },
        { c: ["", "EMPLOIS (par composante)", "", "", "", ""], sous: 1 }, ...lignes.map(l => ({ c: [l.code, l.lib, k(l, "budget"), k(l, "periode"), k(l, "cumul"), l.budgetDev ? r2(l.cumulDev / l.budgetDev * 100) : ""] })),
        { c: ["", "Total emplois", k(s, "budget"), k(s, "periode"), k(s, "cumul"), s.taux], tot: 1 } ] });
      doc.sections.push({ titre: "2. Situation de trésorerie", cols: ["", "Rubrique", "Montant"], num: [2], lignes: [{ c: ["", "Solde au début de la période", ouverture] }, { c: ["", "+ Fonds reçus sur la période", k(s, "recuPer")] }, { c: ["", "− Dépenses de la période", k(s, "periode")] }, { c: ["", "Solde à la fin de la période", cloture], tot: 1 }, ...(scDev != null ? [{ c: ["", "Solde bancaire du compte du projet", scDev] }] : [])] });
      const pv = previsions(d, p, s, d2, 2); doc.sections.push({ titre: "3. Prévisions du semestre suivant", cols: ["Réf.", "Composante", ...pv.Q.map(q => q.lib), "Total"], num: [2, 3, 4], lignes: [...pv.lignes.map(l => ({ c: [l.code, l.lib, ...l.v, r2(l.v[0] + l.v[1])] })), { c: ["", "Total", ...pv.Q.map((_, i) => r2(pv.lignes.reduce((a, l) => a + l.v[i], 0))), r2(pv.lignes.reduce((a, l) => a + l.v[0] + l.v[1], 0))], tot: 1 }] });
      doc.attestation = attest; doc.signatures = sig;
    } else if (modele === "ONU_FACE") {
      const pv = previsions(d, p, s, d2, 1); const bt = k(s, "budget") || 1;
      const L = lignes.map(l => { const aut = r2(k(s, "recuPer") * (k(l, "budget") || 0) / bt); const nv = (pv.lignes.find(x => x.code === l.code) || { v: [0] }).v[0]; return { c: [l.code + " " + l.lib, aut, k(l, "periode"), r2(aut - k(l, "periode")), "", nv] }; });
      const sum = i => r2(L.reduce((a, x) => a + (E.num(x.c[i]) || 0), 0));
      doc.sections.push({ titre: "FACE — Autorisation de financement et certificat de dépenses", cols: ["Activité (selon le plan de travail)", "A. Montant autorisé (avances de la période)", "B. Dépenses réelles de la période", "C. Solde (A − B)", "D. Dépenses acceptées (réservé à l'agence)", "E. Nouvelle demande (période suivante : " + pv.Q[0].lib + ")"], num: [1, 2, 3, 5],
        lignes: [...L, { c: ["Total", sum(1), sum(2), sum(3), "", sum(5)], tot: 1 }],
        note: "Répartition des avances entre activités au prorata du budget. Type de demande : remboursement, avance directe ou paiement direct, selon l'accord (HACT)." });
      doc.attestation = "Le partenaire de mise en œuvre certifie que les fonds ont été dépensés conformément au plan de travail approuvé, que les pièces justificatives seront conservées cinq ans et que le solde non utilisé sera remboursé ou reporté sur la période suivante."; doc.signatures = ["Nom et titre du responsable autorisé", "Date et signature"];
    } else if (modele === "USAID_SF425") {
      const ti = E.num(p.tauxIndirect || 0), base = k(s, "cumul"), indCum = r2(base * ti / (100 + ti)), autorise = E.num(p.montant) || k(s, "budget");
      doc.sections.push({ titre: "SF-425 — Federal Financial Report (rapport financier)", cols: ["Ligne", "Rubrique", "Cumul (" + dv + ")"], num: [2], lignes: [
        { c: ["10a", "Cash receipts — fonds fédéraux reçus", k(s, "recu")] }, { c: ["10b", "Cash disbursements — décaissements", k(s, "cumul")] }, { c: ["10c", "Cash on hand — trésorerie disponible (a − b)", r2(k(s, "recu") - k(s, "cumul"))], tot: 1 },
        { c: ["10d", "Total federal funds authorized — montant autorisé", autorise] }, { c: ["10e", "Federal share of expenditures — dépenses (part fédérale)", k(s, "cumul")] },
        { c: ["10f", "Federal share of unliquidated obligations — engagements non soldés", 0] }, { c: ["10g", "Total federal share (e + f)", k(s, "cumul")], tot: 1 }, { c: ["10h", "Unobligated balance of federal funds (d − g)", r2(autorise - k(s, "cumul"))] },
        { c: ["10i", "Total recipient share required — contrepartie requise", 0] }, { c: ["10j", "Recipient share of expenditures — contrepartie réalisée", 0] }, { c: ["10k", "Remaining recipient share (i − j)", 0] },
        { c: ["11", "Indirect expense — taux " + ti + " % (frais indirects inclus dans 10e)", indCum] } ],
        note: "Période couverte : " + E.fdate(d1) + " – " + E.fdate(d2) + ". Les lignes 10f et 10i–10k sont à compléter si l'accord prévoit des engagements ou une contrepartie." });
      doc.attestation = "By signing this report, I certify to the best of my knowledge and belief that the report is true, complete, and accurate, and the expenditures, disbursements and cash receipts are for the purposes and intent set forth in the award documents."; doc.signatures = ["Name and title of authorized certifying official", "Signature and date"];
    } else if (modele === "FM_PUDR") {
      doc.sections.push({ titre: "1. Dépenses par module (budget / réalisé)", cols: ["Code", "Module", "Budget de la période", "Dépenses de la période", "Écart", "Budget cumulé", "Dépenses cumulées", "Absorption %"], num: [2, 3, 4, 5, 6, 7],
        lignes: [...lignes.map(l => ({ c: [l.code, l.lib, "", k(l, "periode"), "", k(l, "budget"), k(l, "cumul"), l.budgetDev ? r2(l.cumulDev / l.budgetDev * 100) : ""] })), { c: ["", "Total", "", k(s, "periode"), "", k(s, "budget"), k(s, "cumul"), s.taux], tot: 1 }] });
      doc.sections.push({ titre: "2. Position de trésorerie", cols: ["", "Rubrique", "Montant"], num: [2], lignes: [{ c: ["", "Trésorerie au début de la période", ouverture] }, { c: ["", "+ Décaissements reçus du Fonds mondial", k(s, "recuPer")] }, { c: ["", "− Dépenses de la période", k(s, "periode")] }, { c: ["", "Trésorerie à la fin de la période", cloture], tot: 1 }] });
      const pv = previsions(d, p, s, d2, 2); const tt = r2(pv.lignes.reduce((a, l) => a + l.v[0] + l.v[1], 0));
      doc.sections.push({ titre: "3. Demande de décaissement (semestre suivant)", cols: ["", "Rubrique", "Montant"], num: [2], lignes: [{ c: ["", "Besoins prévus pour " + pv.Q.map(q => q.lib).join(" et "), tt] }, { c: ["", "Moins : trésorerie disponible", cloture] }, { c: ["", "Décaissement demandé", Math.max(0, r2(tt - cloture))], tot: 1 }] });
      doc.attestation = attest; doc.signatures = ["Récipiendaire principal : responsable financier", "Récipiendaire principal : coordonnateur"];
    } else { doc.generique = true; }
    return doc;
  };
})();

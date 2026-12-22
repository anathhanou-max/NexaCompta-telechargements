/* NexaCompta — dossier de démonstration (données fictives) */
(function () {
  const E = window.ENGINE, S = window.STORE;
  // la démonstration représente une comptabilité déjà tenue : ses opérations sont validées (seul le brouillon de provision reste à valider)
  window.DEMO = { async creer() { window.UI.silence = true; const st = S.STATUT_AUTO; S.STATUT_AUTO = "valide"; try { return await this._creer(); } finally { S.STATUT_AUTO = st; window.UI.silence = false; } },
  async _creer() {
    const y = new Date().getFullYear();
    const d = await S.nouveauDossier({ nom: "DÉMO SARL", pays: "BJ", exoDebut: (y - 1) + "-01-01", exoFin: (y - 1) + "-12-31", ifu: "3202600000001", adresse: "Haie Vive, Cotonou", tel: "+229 01 00 00 00 00", ownerNom: S.session.nom, owner: { email: S.session.email, nom: S.session.nom } }); S.app.dossiers[d.id].autoRefus = true;
    await S.ouvrir(d.id); const D = S.cur;
    S.assurerComptes(["1013", "2441", "6042", "6047", "6052", "6324", "4081", "706", "521", "571", "7011"]);
    const piece = S.enregistrerPiece; S.enregistrerPiece = (p, st) => { S.assurerComptes(p.lignes.map(l => l.compte)); return piece(p, st); };
    const mois = n => y + "-" + String(n).padStart(2, "0");
    const dt = (m, j) => mois(m) + "-" + String(j).padStart(2, "0");
    // tiers fictifs
    [["ALPHA", "Alpha Distribution", "Client"], ["BETA", "Béta Services", "Client"], ["GAMMA", "Gamma Hôtel", "Client"], ["DELTA", "Delta Équipements", "Fournisseur"], ["OMEGA", "Oméga Fournitures", "Fournisseur"], ["ENERGIE", "Société d'énergie", "Fournisseur"]]
      .forEach(([id, nom, type]) => S.put("tiers", { id, nom, type, compte: E.liaison(D, type === "Client" ? 1 : 4), delai: 30, nif: "", tel: "", email: "", adresse: "Cotonou" }, { silent: true }));
    // ===== exercice précédent (clôturé) : comparatifs N-1, TFT et notes =====
    const v = (date, jrn, lib, L) => S.enregistrerPiece({ jrn, date, lib, lignes: L.map(([compte, dd, cc, tiers]) => ({ compte, d: dd || 0, c: cc || 0, tiers: tiers || "" })) }, "valide");
    const p1 = (m, j) => (y - 1) + "-" + String(m).padStart(2, "0") + "-" + String(j).padStart(2, "0");
    v(p1(1, 3), "BQ", "Constitution : apport en capital et prime d'émission", [["521", 5500000], ["1013", 0, 5000000], ["1052", 0, 500000]]);
    v(p1(1, 20), "BQ", "Emprunt BOA Bénin sur 5 ans (hypothèque)", [["521", 10000000], ["1621", 0, 10000000]]);
    v(p1(2, 1), "BQ", "Achat terrain et bâtiment (siège)", [["2221", 3000000], ["2311", 6000000], ["521", 0, 9000000]]);
    v(p1(3, 1), "BQ", "Achat véhicule utilitaire", [["2451", 4000000], ["521", 0, 4000000]]);
    v(p1(3, 2), "BQ", "Achat machine d'atelier", [["2411", 2000000], ["521", 0, 2000000]]);
    for (let m = 2; m <= 12; m += 2) { v(p1(m, 12), "VE", "Ventes de la période " + m, [["4111", 3540000, 0, "ALPHA"], ["7011", 0, 3000000], ["4431", 0, 540000]]); v(p1(m, 28), "BQ", "Encaissement clients", [["521", 3540000], ["4111", 0, 3540000, "ALPHA"]]);
      v(p1(m, 5), "AC", "Achats de marchandises", [["6011", 1500000], ["4452", 270000], ["4011", 0, 1770000, "DELTA"]]); v(p1(m, 25), "BQ", "Règlement fournisseur", [["4011", 1770000, 0, "DELTA"], ["521", 0, 1770000]]);
      v(p1(m, 27), "BQ", "Salaires de la période", [["6611", 600000], ["521", 0, 600000]]); v(p1(m, 26), "BQ", "Loyer et services", [["6222", 200000], ["521", 0, 200000]]); }
    v(p1(12, 31), "OD", "TVA : solde de l'année", [["4431", 3240000], ["4452", 0, 1620000], ["4441", 0, 1620000]]);
    v(p1(12, 31), "BQ", "Paiement TVA", [["4441", 1620000], ["521", 0, 1620000]]);
    v(p1(12, 31), "OD", "Intérêts de l'emprunt", [["6712", 750000], ["521", 0, 750000]]);
    v(p1(12, 31), "OD", "Stock final de marchandises", [["311", 1200000], ["6031", 0, 1200000]]);
    v(p1(12, 31), "OD", "Dotations aux amortissements", [["6813", 1350000], ["2831", 0, 300000], ["2845", 0, 700000], ["2841", 0, 350000]]);
    v(p1(12, 31), "OD", "Impôt sur le résultat", [["891", 1200000], ["441", 0, 1200000]]);
    { const C = E.ecrituresCloture(D, "piece"); const fin = D.exoFin; const clos = [{ debut: D.exoDebut, fin, resultat: C.resultat, le: new Date().toISOString() }];
      S.setMeta({ cloture: fin, exoDebut: y + "-01-01", exoFin: y + "-12-31", exercicesClos: clos }); S.assurerComptes(C.anLignes.map(l => l.compte));
      const an = S.enregistrerPiece({ jrn: "AN", date: y + "-01-01", lib: "À-nouveaux au 01/01/" + y, lignes: C.anLignes, origine: { type: "Clôture", num: fin } }, "valide");
      clos[0].pieceAN = an.id; S.setMeta({ exercicesClos: clos }); D._resN1 = C.resultat; }
    // capital et banque d'ouverture
    S.enregistrerPiece({ jrn: "BQ", date: dt(1, 2), lib: "Augmentation de capital en numéraire", lignes: [{ compte: "521", d: 5000000, c: 0 }, { compte: "1013", d: 0, c: 5000000 }] }, "valide");
    // articles
    const arts = [["Ramette papier A4", 2500, 3500, 20], ["Cartouche d'encre", 9000, 13000, 5], ["Clé USB 64 Go", 4000, 6500, 10]].map((a, i) => S.put("articles", { code: "ART-000" + (i + 1), des: a[0], unite: "pièce", cout: a[1], prix: a[2], seuil: a[3], tva: "", cVente: "", cAchat: "", service: false }, { silent: true }));
    const P = window.PAGES;
    // achats de stock
    const fa = (m, j, tiers, lignes) => { const f = S.put("factures", { type: "A", nature: "FAC", num: P.facNumero("A", "FAC"), date: dt(m, j), echeance: E.addDays(dt(m, j), 30), tiers, objet: "Approvisionnement", tvaDef: 18, aib: 0, lignes, statut: "Brouillon", notes: "" }, { silent: true }); P.facPoster(f); return f; };
    fa(1, 10, "DELTA", [{ article: arts[0].id, des: arts[0].des, qte: 100, pu: 2500, remise: 0, tva: "" }, { article: arts[1].id, des: arts[1].des, qte: 60, pu: 9000, remise: 0, tva: "" }, { article: arts[2].id, des: arts[2].des, qte: 50, pu: 4000, remise: 0, tva: "" }]);
    fa(4, 8, "OMEGA", [{ article: arts[0].id, des: arts[0].des, qte: 80, pu: 2600, remise: 0, tva: "" }]);
    const fe = fa(3, 5, "ENERGIE", [{ article: "", des: "Électricité du trimestre", qte: 1, pu: 180000, remise: 0, tva: "", compte: "6052" }]);
    // ventes
    const clients = ["ALPHA", "BETA", "GAMMA"]; const ventes = [];
    const finM = Math.min(11, new Date().getMonth() + 1);
    for (let m = 1; m <= finM; m++) {
      const c = clients[m % 3]; const q = 5 + (m * 3) % 12;
      const f = S.put("factures", { type: "V", nature: "FAC", num: P.facNumero("V", "FAC"), date: dt(m, 15), echeance: E.addDays(dt(m, 15), 30), tiers: c, objet: "Fournitures et prestations " + mois(m), tvaDef: 18, aib: m % 4 === 0 ? 1 : 0, lignes: [{ article: arts[0].id, des: arts[0].des, qte: q, pu: 3500, remise: 0, tva: "" }, { article: arts[1].id, des: arts[1].des, qte: 2 + m % 3, pu: 13000, remise: 0, tva: "" }, { article: "", des: "Prestation de maintenance", qte: 1, pu: 950000 + m * 40000, remise: m % 2 ? 5 : 0, tva: "", compte: "706" }], statut: "Brouillon", notes: "Paiement par virement ou Mobile Money sous 30 jours." }, { silent: true });
      P.facPoster(f); ventes.push(f);
    }
    // règlements
    const reg = (sens, f, montant, j, mode) => { const r = S.put("reglements", { sens, date: E.addDays(f.date, j), tiers: f.tiers, facture: f.id, mode: mode || "Virement", compteTreso: mode === "Espèces" ? E.liaison(D, 8) : E.liaison(D, 7), montant, lib: "Règlement " + f.num, ref: "" }, { silent: true }); if (r.date > D.exoFin) return; const pc = S.posterAuto(E.regEcriture(D, r), { type: "Règlement", id: r.id, num: f.num }); S.put("reglements", { ...D.reglements[r.id], piece: pc.id }, { silent: true }); };
    ventes.forEach((f, i) => { const net = E.facTotaux(D, f).net; if (i < ventes.length - 3) reg("Encaissement", f, net, 20); else if (i === ventes.length - 3) reg("Encaissement", f, Math.round(net / 2), 25, "Mobile Money"); });
    S.vals("factures").filter(f => f.type === "A").forEach((f, i) => { if (i < 2) reg("Décaissement", f, E.facTotaux(D, f).net, 25); });
    // caisse
    S.enregistrerPiece({ jrn: "BQ", date: dt(2, 1), lib: "Alimentation caisse", lignes: [{ compte: "571", d: 300000, c: 0 }, { compte: "521", d: 0, c: 300000 }] }, "valide");
    for (let m = 2; m <= finM; m += 2) S.enregistrerPiece({ jrn: "CA", date: dt(m, 20), lib: "Carburant et déplacements", lignes: [{ compte: "6042", d: 45000, c: 0 }, { compte: "571", d: 0, c: 45000 }] }, "valide");
    // paie
    S.setMeta({ bareme: E.baremeDefaut("BJ") });
    [["EMP-001", "Koffi DOSSOU", "Comptable", 350000, "YB", "M"], ["EMP-002", "Rosine AGBANGLA", "Assistante commerciale", 220000, "YD", "F"]].forEach(e => { S.put("employes", { id: e[0], nom: e[1], poste: e[2], categorie: e[4], sexe: e[5], nationalite: "nat", embauche: dt(1, 1), contrat: "CDI", brut: e[3], primesFixes: 0, tauxSal: 3.6, tauxPat: 15.4, tauxAutres: 0, plafond: 0, bareme: true, parts: 1, abattement: 0, paiement: "Virement", rib: "", cnss: "", actif: true }, { silent: true }); S.put("tiers", { id: e[0], nom: e[1], type: "Salarié", compte: E.liaison(D, 11) }, { silent: true }); });
    for (let m = 1; m <= Math.min(finM, 10); m++) for (const e of S.vals("employes")) { const c = E.bulletin(D, e, 0, 0, mois(m)); const b = S.put("bulletins", { employe: e.id, periode: mois(m), date: dt(m, 28), primes: 0, absences: 0, ...c, piece: "" }, { silent: true }); const pc = S.posterAuto(E.bulEcriture(D, b), { type: "Paie", id: b.id, num: b.periode + " " + e.id }); S.put("bulletins", { ...D.bulletins[b.id], piece: pc.id }, { silent: true }); S.enregistrerPiece({ jrn: "BQ", date: dt(m, 30 > 28 ? 28 : 28), lib: "Virement salaire " + mois(m) + " " + e.nom, lignes: [{ compte: E.liaison(D, 11), tiers: e.id, d: c.net, c: 0 }, { compte: "521", d: 0, c: c.net }] }, "valide"); }
    // immobilisations
    S.put("immos", { code: "IMO-0001", des: "Ordinateurs portables (x3)", date: dt(2, 10), miseService: dt(2, 10), valeur: 1500000, duree: 3, mode: "Linéaire", compte: "2441", compteAmort: "", compteDot: "", fournisseur: "Delta Équipements" }, { silent: true });
    S.enregistrerPiece({ jrn: "BQ", date: dt(2, 10), lib: "Achat ordinateurs portables", lignes: [{ compte: "2441", d: 1500000, c: 0 }, { compte: "521", d: 0, c: 1500000 }] }, "valide");
    // relevé bancaire (quelques lignes, dont frais non comptabilisés)
    const bq = E.lignes(D).filter(l => l.compte === "521").slice(-6);
    bq.forEach(l => S.put("releves", { compte: "521", date: E.addDays(l.date, 1) > D.exoFin ? l.date : E.addDays(l.date, 1), lib: (l.lib || "").toUpperCase().slice(0, 30), debit: l.c, credit: l.d, ligne: "" }, { silent: true }));
    S.put("releves", { compte: "521", date: dt(finM, 25), lib: "FRAIS TENUE DE COMPTE", debit: 7500, credit: 0, ligne: "" }, { silent: true });
    // projet financé par un bailleur (module Projets) : budget, deux tranches reçues, dépenses imputées
    S.assurerComptes(["7188"]); S.put("plan", { ...D.plan["7188"], lib: "Subventions d'exploitation des partenaires" }, { silent: true });
    S.put("projets", { id: "PRJ01", nom: "Appui à l'entrepreneuriat des femmes", bailleur: "Fondation Horizon (fictive)", convention: "FH-2026-014", responsable: "Rosine AGBANGLA", debut: dt(1, 1), fin: D.exoFin, montant: 9000000, devise: D.devise, compteTreso: "521", compteFin: "7188", statut: "En cours",
      lignes: [{ code: "L1", lib: "Personnel du projet", comptes: "66", budget: 3000000 }, { code: "L2", lib: "Équipements", comptes: "2", budget: 1800000 }, { code: "L3", lib: "Formations et prestations", comptes: "63 62", budget: 2400000 }, { code: "L4", lib: "Fournitures et déplacements", comptes: "60 61", budget: 1200000 }, { code: "L5", lib: "Frais de gestion", comptes: "65 67", budget: 600000 }] });
    [[2, 5, 4500000, "Tranche 1"], [Math.min(finM, 7), 8, 3000000, "Tranche 2"]].forEach(([m, j, mt, lib]) => { const v = S.put("versements", { projet: "PRJ01", date: dt(m, j), montant: mt, ref: "FH-" + lib.slice(-1), lib }); const pc = S.posterAuto({ jrn: "BQ", date: dt(m, j), lib: lib + " · Appui à l'entrepreneuriat des femmes", lignes: [{ compte: "521", d: mt, c: 0 }, { compte: "7188", d: 0, c: mt }] }, { type: "Versement", id: v.id, num: v.ref }); S.put("versements", { ...D.versements[v.id], piece: pc.id }, { silent: true }); });
    // projet financé par la Banque mondiale (budget en USD, compte désigné, rapport RFI)
    S.assurerComptes(["5215", "7188", "2441", "6324", "6331", "6181", "6052"]); S.put("plan", { ...D.plan["5215"], lib: "Compte désigné Banque mondiale" }, { silent: true });
    const tri = { [y + "-T1"]: 1, [y + "-T2"]: 1, [y + "-T3"]: 1, [y + "-T4"]: 1 }; const rep = (tot) => { const o = {}; Object.keys(tri).forEach(k => o[k] = tot / 4); return o; };
    S.put("projets", { id: "PRJ02", nom: "Projet d'appui à la gouvernance locale (PAGL)", bailleur: "Banque mondiale (IDA / BIRD)", bailleurId: "BM", modeleRapport: "BM_RFI", convention: "IDA-7345-BJ", responsable: "Koffi DOSSOU", debut: dt(1, 1), fin: (y + 1) + "-12-31", montant: 120000, devise: "USD", taux: 600, methodeTaux: "budget", decoupage: "trimestre", compteTreso: "5215", compteFin: "7188", statut: "En cours",
      lignes: [{ code: "CAT1", lib: "Travaux", comptes: "23", budget: 0, rep: {} }, { code: "CAT2", lib: "Biens et équipements", comptes: "2 24 60", budget: 20000, rep: rep(20000) }, { code: "CAT3", lib: "Services de consultants", comptes: "632 6324", budget: 24000, rep: rep(24000) }, { code: "CAT4", lib: "Formations et ateliers", comptes: "633 6331", budget: 16000, rep: rep(16000) }, { code: "CAT5", lib: "Coûts opérationnels", comptes: "6 61 62 64 65 66 67", budget: 8000, rep: rep(8000) }] }, { silent: true });
    [[1, 20, 25000, "Avance initiale au compte désigné"], [Math.min(finM, 7), 15, 15000, "Reconstitution du compte désigné (DRF n° 2)"]].forEach(([m, j, usd, lib]) => { const mt = usd * 600; const v = S.put("versements", { projet: "PRJ02", date: dt(m, j), montant: mt, montantDev: usd, tauxR: 600, ref: "IDA-" + m, lib }); const pc = S.posterAuto({ jrn: "BQ", date: dt(m, j), lib: lib + " · PAGL", lignes: [{ compte: "5215", d: mt, c: 0 }, { compte: "7188", d: 0, c: mt }] }, { type: "Versement", id: v.id, num: v.ref }); S.put("versements", { ...D.versements[v.id], piece: pc.id }, { silent: true }); });
    [[2, 18, "2441", 2700000, "Ordinateurs et imprimantes des mairies", "CAT2"], [3, 10, "6324", 3600000, "Consultant : diagnostic des finances locales", "CAT3"], [4, 22, "6331", 2100000, "Atelier de formation des secrétaires généraux", "CAT4"], [Math.min(finM, 5), 15, "6181", 420000, "Missions de supervision", "CAT5"], [Math.min(finM, 8), 5, "6324", 3000000, "Consultant : manuel de procédures", "CAT3"], [Math.min(finM, 9), 25, "6331", 1500000, "Formation des élus locaux", "CAT4"]].forEach(([m, j, c, mt, lib, lb]) =>
      S.enregistrerPiece({ jrn: "BQ", date: dt(m, j), lib, lignes: [{ compte: c, d: mt, c: 0, proj: "PRJ02", lb }, { compte: "5215", d: 0, c: mt }] }, "valide"));
    S.assurerComptes(["6324", "6181"]);
    [[3, 12, "6324", 850000, "Formation en gestion, cohorte 1 (40 femmes)", "L3"], [Math.min(finM, 4), 18, "6181", 160000, "Déplacements terrain, suivi des bénéficiaires", "L4"], [Math.min(finM, 6), 9, "6324", 900000, "Formation en gestion, cohorte 2", "L3"], [Math.min(finM, 8), 21, "6181", 95000, "Mission de suivi Parakou", "L4"]].forEach(([m, j, c, mt, lib, lb]) =>
      S.enregistrerPiece({ jrn: "BQ", date: dt(m, j), lib, lignes: [{ compte: c, d: mt, c: 0, proj: "PRJ01", lb }, { compte: "521", d: 0, c: mt }] }, "valide"));
    for (const pc of S.vals("pieces")) { let ch = false; const n = JSON.parse(JSON.stringify(pc));
      n.lignes.forEach(l => { const paieRosine = pc.origine && pc.origine.type === "Paie" && /EMP-002/.test(pc.origine.num || ""); if (l.proj) return; if ((paieRosine && /^66/.test(l.compte)) || l.compte === "2441" || (/^605/.test(l.compte) && l.d > 0)) { l.proj = "PRJ01"; l.lb = E.ligneBudget(D, "PRJ01", l.compte); ch = true; } });
      if (ch) S.put("pieces", n, { silent: true }); }
    // ===== opérations complémentaires : toutes les notes annexes de la liasse sont renseignées =====
    const r1 = Math.round(D._resN1 || 0); delete D._resN1;
    if (r1 > 0) { const rl = Math.round(r1 * 0.1), div = Math.round(r1 * 0.3); v(dt(4, 30), "OD", "Affectation du résultat " + (y - 1) + " (AGO)", [["1301", r1], ["1111", 0, rl], ["4651", 0, div], ["1211", 0, r1 - rl - div]]); v(dt(6, 15), "BQ", "Paiement des dividendes", [["4651", Math.round(r1 * 0.3) * 0.5], ["521", 0, Math.round(r1 * 0.3) * 0.5]]); }
    v(dt(2, 15), "OD", "Véhicule en crédit-bail (location-acquisition)", [["2451", 6000000], ["1731", 0, 6000000]]);
    v(dt(12, 20), "OD", "Redevances de crédit-bail : part capital", [["1731", 1200000], ["521", 0, 1200000]]);
    v(dt(5, 10), "OD", "Cession de la machine d'atelier", [["4851", 1500000], ["822", 0, 1500000]]);
    v(dt(5, 10), "OD", "Sortie de la machine cédée", [["2841", 350000], ["812", 1650000], ["2411", 0, 2000000]]);
    v(dt(6, 30), "BQ", "Encaissement du prix de cession", [["521", 1000000], ["4851", 0, 1000000]]);
    v(dt(3, 1), "BQ", "Dépôt de garantie du loyer", [["2751", 600000], ["521", 0, 600000]]);
    v(dt(3, 5), "BQ", "Prise de participation (20 %) Sigma SA", [["2611", 2000000], ["521", 0, 2000000]]);
    v(dt(4, 2), "BQ", "Placement en bons du Trésor", [["5031", 1500000], ["521", 0, 1500000]]);
    v(dt(5, 20), "BQ", "Subvention d'équipement de l'État", [["521", 3000000], ["1411", 0, 3000000]]);
    v(dt(6, 1), "BQ", "Avance en compte courant de l'associé", [["521", 2500000], ["4621", 0, 2500000]]);
    v(dt(6, 5), "BQ", "Patente et taxe foncière", [["6411", 180000], ["6412", 95000], ["521", 0, 275000]]);
    v(dt(7, 1), "AC", "Achat de matières premières", [["6021", 900000], ["4452", 162000], ["4011", 0, 1062000, "OMEGA"]]);
    v(dt(7, 10), "OD", "Créance irrécouvrable (client en liquidation)", [["6511", 150000], ["4111", 0, 150000, "GAMMA"]]);
    v(dt(8, 31), "BQ", "Remboursement de formation (FDFP)", [["521", 120000], ["7811", 0, 120000]]);
    v(dt(10, 15), "BQ", "Crédit de trésorerie BOA (90 jours)", [["521", 2000000], ["5611", 0, 2000000]]);
    v(dt(12, 28), "OD", "Chèque client remis à l'encaissement", [["5131", 350000], ["4111", 0, 350000, "BETA"]]);
    v(dt(12, 31), "OD", "Intérêts de l'emprunt et agios", [["6712", 600000], ["6741", 45000], ["521", 0, 645000]]);
    v(dt(12, 31), "OD", "Remboursement de l'emprunt (échéance annuelle)", [["1621", 2000000], ["521", 0, 2000000]]);
    v(dt(12, 31), "OD", "Intérêts des bons du Trésor", [["521", 60000], ["7721", 0, 60000]]);
    v(dt(12, 31), "OD", "Dotations aux amortissements de l'exercice", [["6813", 1650000], ["2831", 0, 300000], ["2845", 0, 1350000]]);
    v(dt(12, 31), "OD", "Amortissement dérogatoire (provision réglementée)", [["851", 200000], ["151", 0, 200000]]);
    v(dt(12, 31), "OD", "Provision pour litige prud'homal", [["6911", 400000], ["1911", 0, 400000]]);
    v(dt(12, 31), "OD", "Dépréciation de stock et de créance douteuse", [["6593", 80000], ["6594", 120000], ["3911", 0, 80000], ["4911", 0, 120000]]);
    v(dt(12, 31), "OD", "Stock final : marchandises et matières premières", [["6031", 1200000], ["311", 0, 1200000]]);
    v(dt(12, 31), "OD", "Stock final (inventaire)", [["311", 1450000], ["3211", 300000], ["6031", 0, 1450000], ["6032", 0, 300000]]);
    v(dt(12, 31), "OD", "Quote-part de subvention virée au résultat", [["1491", 300000], ["865", 0, 300000]]);
    v(dt(12, 31), "OD", "Impôt sur le résultat (estimation)", [["891", 900000], ["441", 0, 900000]]);
    // fiche de liasse : informations hors comptabilité (sûretés, engagements de retraite, commentaires)
    S.put("liasses", { id: "L" + y, ov: { "NOTE 1.emp_etab.m": 8000000, "NOTE 1.emp_etab.h": 8000000, "NOTE 1.la_cbm.m": 4800000, "NOTE 1.la_cbm.g": 4800000, "NOTE 1.pc_fou.m": 1062000, "NOTE 1.pc_fou.n": 1062000,
        "NOTES 15B.ac.N": 0, "NOTE 16B.tsal.N": 3, "NOTE 16B.tact.N": 6, "NOTE 16B.tinf.N": 2, "NOTE 16B.ppres.N": 85, "NOTE 16B.pvie.N": 97, "NOTE 16B.oouv.N": 900000, "NOTE 16B.csr.N": 210000, "NOTE 16B.cfin.N": 54000, "NOTE 16B.ppay.N": 0,
        "NOTE 16B bis.vobl.N": 1164000, "NOTE 16B bis.vact.N": 0 },
      tx: { "com.NOTE 3E": "Aucune réévaluation des immobilisations n'a été pratiquée au cours de l'exercice.", "com.NOTE 3F": "Le véhicule de livraison est financé par un contrat de crédit-bail de 36 mois (Leasing Bénin) ; il figure à l'actif (location-acquisition).",
        "com.NOTE 16C": "Litige prud'homal en cours avec un ancien salarié : provision de 400 000 F CFA constituée sur la base de l'avis du conseil.", "com.NOTES 15B": "Néant : la société n'a émis ni titres participatifs ni avances conditionnées.", "com.NOTE 35": "Aucun événement significatif postérieur à la clôture susceptible de modifier les comptes.",
        "com.NOTE 2": "Comptes établis selon le SYSCOHADA révisé (système normal), principe des coûts historiques. Amortissements linéaires ; stocks évalués au coût moyen pondéré.",
        "r1.activite": "Commerce de fournitures de bureau et prestations de services", "r1.codeActivite": "4762" },
      activites: [{ des: "Vente de fournitures de bureau", code: "4762", ca: "" }, { des: "Prestations de services et formation", code: "8559", ca: "" }],
      dirigeants: [{ nom: "HOUNSOU", prenoms: "Marc", qualite: "Gérant", ifu: "1201900000001", adresse: "Cotonou" }] }, { silent: true });
    // un brouillon
    S.enregistrerPiece({ jrn: "OD", date: dt(finM, 26), lib: "Provision pour charges à payer", lignes: [{ compte: "6324", d: 120000, c: 0 }, { compte: "4081", d: 0, c: 120000 }] }, "brouillon");
    S.enregistrerPiece = piece; D.journal = []; await S.flush(); S.oplog = []; S.dirty = true; await S.flush();
    return D;
  } };
})();

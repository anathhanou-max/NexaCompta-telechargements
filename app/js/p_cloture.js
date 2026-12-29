/* NexaCompta 3.36 — Clôture de l'exercice pas à pas (Comptabilité › Fin d'exercice › Clôture).
   Un assistant suit l'ordre de travail d'un expert-comptable qui arrête les comptes selon le SYSCOHADA révisé (AUDCIF, Guide d'application,
   chapitre « opérations d'inventaire ») et le Code général des impôts du Bénin :
   préparation, exhaustivité des saisies, trésorerie (rapprochements, procès-verbal de caisse), tiers (soldes, créances douteuses,
   circularisation), stocks, immobilisations, régularisations, provisions, personnel, taxes, justification du solde de chaque compte,
   contrôles, résultat fiscal et impôt, états financiers, liasse et validation par l'expert, clôture définitive.
   Chaque étape montre ses contrôles automatiques (bloquant, à vérifier, information), les pages où agir, et se valide avec « Suivant ».
   Les contrôles bloquants empêchent de valider l'étape ; un point « à vérifier » demande une note qui reste dans le dossier de clôture.
   L'avancement, les justifications, la circularisation et les procès-verbaux de caisse sont gardés par exercice (D.clotures[fin d'exercice]). */
(function () {
  "use strict";
  const P = window.PAGES, U = window.UI, S = window.STORE, E = window.ENGINE, A = window.APP;
  const d = () => S.cur;
  const CM = () => window.COMMERCE;
  const cle = D => D.exoFin;
  const vide = () => ({ etapes: {}, justif: {}, circu: {}, pvCaisse: {}, etape: "prep" });
  P.dossierCloture = (D = d()) => ({ ...vide(), ...((D.clotures || {})[cle(D)] || {}) });
  const sauver = (maj, D = d()) => { const all = { ...(D.clotures || {}) }; all[cle(D)] = { ...P.dossierCloture(D), ...maj, majLe: Date.now() }; S.setMeta({ clotures: all }); };
  const qui = () => (CM() && CM().utilisateur && CM().utilisateur()) || A.role();
  const solde = (D, pref, au = D.exoFin) => E.round(E.solde(D, Array.isArray(pref) ? pref : [pref], au), E.dec(D));
  const dansExo = (D, x) => x >= D.exoDebut && x <= D.exoFin;
  const comptesMouvementes = (D, prefixe) => [...new Set(E.lignesPour(D, D.exoFin).filter(l => String(l.compte).startsWith(prefixe) && l.date <= D.exoFin).map(l => String(l.compte)))].sort();
  const compteExistant = (D, liste) => liste.find(c => !D.plan || D.plan[c] || Object.keys(D.plan).some(k => k.startsWith(c))) || liste[liste.length - 1];
  // un contrôle : [niveau, message, lien vers la page où agir] ; niveaux : "ok", "bloquant", "attention", "info"
  const ok = m => ["ok", m]; const bloq = (m, l) => ["bloquant", m, l]; const att = (m, l) => ["attention", m, l]; const inf = (m, l) => ["info", m, l];
  const nb = (n, un, plusieurs) => n + " " + (n > 1 ? plusieurs : un);

  // ---------- procès-verbal de caisse : comptage des espèces à la date de clôture ----------
  const caisses = D => comptesMouvementes(D, "57").filter(c => c.length >= 3);
  // ---------- comptes de bilan à justifier (classes 1 à 5, solde non nul à la clôture) ----------
  P.soldesAJustifier = (D = d()) => E.balance(D, D.exoDebut, D.exoFin).filter(r => /^[1-5]/.test(r.compte) && Math.abs((r.sd || 0) - (r.sc || 0)) > 0.004)
    .map(r => ({ compte: r.compte, lib: r.lib, solde: E.round((r.sd || 0) - (r.sc || 0), E.dec(D)) }));
  const PREUVE = c => /^52/.test(c) ? "État de rapprochement bancaire au " : /^57/.test(c) ? "Procès-verbal de caisse au " : /^3/.test(c) ? "Inventaire physique valorisé au " : /^2/.test(c) ? "Tableau des immobilisations et des amortissements au "
    : /^4[01]/.test(c) ? "Balance âgée lettrée et confirmations des tiers au " : /^44/.test(c) ? "Déclarations fiscales et avis de paiement au " : /^4[23]/.test(c) ? "Livre de paie, déclarations sociales au " : /^1[0-5]/.test(c) ? "Statuts, procès-verbal d'assemblée, tableau de variation des capitaux propres au "
    : /^16|^17/.test(c) ? "Tableau d'amortissement de l'emprunt au " : /^47/.test(c) ? "Analyse ligne par ligne (compte d'attente à solder) au " : "Pièces justificatives du solde au ";
  // ---------- tiers à circulariser : clients et fournisseurs avec un solde, banques ----------
  P.tiersACirculariser = (D = d()) => { const S0 = E.soldesTiers ? E.soldesTiers(D) : {}; const L = [];
    for (const t of Object.values(D.tiers || {})) { if (!t || t._del) continue; const c = String(t.compte || ""); if (!/^4[01]/.test(c)) continue; const s = E.round(typeof S0[t.id] === "number" ? S0[t.id] : (S0[t.id] && S0[t.id].solde) || 0, E.dec(D)); if (Math.abs(s) < 0.005) continue;
      L.push({ id: t.id, nom: t.nom, email: t.email || "", type: /^41/.test(c) ? "Client" : "Fournisseur", compte: c, solde: s }); }
    for (const c of comptesMouvementes(D, "52")) { const s = solde(D, c); L.push({ id: "banque:" + c, nom: E.libCompte(D, c), email: "", type: "Banque", compte: c, solde: s }); }
    return L.sort((a, b) => Math.abs(b.solde) - Math.abs(a.solde)); };

  // ---------- les étapes ----------
  const ETAPES = [
    { id: "prep", t: "Préparer la clôture", ref: "AUDCIF : états financiers arrêtés au plus tard dans les quatre mois qui suivent la clôture · CGI Bénin 2026, art. 49 : déclaration du résultat au plus tard le 30 avril · AUSCGIE : approbation des comptes par l'assemblée dans les six mois",
      aide: "Fixer le calendrier, désigner qui fait quoi, faire une sauvegarde complète avant toute écriture d'inventaire. Les opérations de l'exercice suivant peuvent continuer d'être saisies : elles sont datées après la clôture.",
      controles: (D, C) => { const an = +D.exoFin.slice(0, 4) + 1; return [
        C.sauvegardeLe ? ok("Sauvegarde faite le " + new Date(C.sauvegardeLe).toLocaleString("fr-FR")) : att("Aucune sauvegarde faite depuis l'assistant : cliquez sur « Faire une sauvegarde maintenant »."),
        inf("Arrêté des comptes au plus tard le " + U.d(E.addDays(D.exoFin, 120)) + " ; déclaration de résultat et liasse au plus tard le 30/04/" + an + " ; assemblée d'approbation au plus tard le " + U.d(E.addDays(D.exoFin, 182)) + "."),
        E.verrou && E.verrou(D) && E.verrou(D) >= D.exoFin ? inf("Les écritures sont déjà verrouillées jusqu'au " + U.d(E.verrou(D)) + ".") : ok("Exercice ouvert : les écritures d'inventaire peuvent être passées au " + U.d(D.exoFin) + ".")]; },
      actions: () => U.btn("Faire une sauvegarde maintenant", "pri", "sauvegarde") },
    { id: "saisie", t: "Exhaustivité des saisies", ref: "AUDCIF : comptabilité régulière, toute opération enregistrée sur pièce justificative · SYSCOHADA : séparation des exercices",
      aide: "Toutes les opérations de l'exercice doivent être enregistrées et validées : factures d'achat et de vente, tickets de caisse, règlements, relevés. Les comptes d'attente doivent être soldés.",
      controles: (D) => { const br = Object.values(D.pieces || {}).filter(p => p && !p._del && p.statut !== "valide" && dansExo(D, p.date)).length;
        const fac = Object.values(D.factures || {}).filter(f => f && !f._del && f.nature !== "DV" && dansExo(D, f.date) && f.statut !== "Comptabilisée" && !(f.valideCaisse && f.stockSorti) && !f.annule);
        const vnn = CM() && CM().ventesNonNormalisees ? CM().ventesNonNormalisees(D, { jusqu: D.exoFin }).filter(x => !x.regul).length : 0;
        const sess = CM() ? CM().docs("SC", D).filter(x => x.statut === "Ouverte" && x.date <= D.exoFin).length : 0;
        const att471 = solde(D, "47") - solde(D, "476") - solde(D, "477") - solde(D, "478") - solde(D, "479");
        return [br ? bloq(nb(br, "brouillon d'écriture", "brouillons d'écriture") + " daté(s) de l'exercice à valider ou supprimer.", "bro") : ok("Aucun brouillon d'écriture dans l'exercice."),
          fac.length ? att(nb(fac.length, "facture", "factures") + " de l'exercice non comptabilisée(s) (" + fac.slice(0, 3).map(f => f.num).join(", ") + (fac.length > 3 ? "…" : "") + ").", fac[0].type === "A" ? "ach" : "ven") : ok("Toutes les factures de l'exercice sont comptabilisées."),
          vnn ? att(nb(vnn, "vente validée en caisse", "ventes validées en caisse") + " sans facture normalisée : normalisez, annulez, ou constatez en factures à établir.", "vnn") : ok("Aucune vente livrée sans facture normalisée."),
          sess ? att(nb(sess, "session de caisse encore ouverte", "sessions de caisse encore ouvertes") + " : clôturez-les (comptage).", "cse") : ok("Aucune session de caisse ouverte sur l'exercice."),
          Math.abs(att471) > 0.004 ? att("Comptes d'attente (47 hors régularisations) non soldés : " + U.m(att471) + ". Analysez et reclassez chaque ligne.", "gl") : ok("Comptes d'attente soldés.")]; } },
    { id: "tresorerie", t: "Trésorerie : banques et caisse", ref: "SYSCOHADA, opérations d'inventaire : rapprochement de chaque compte bancaire avec le relevé, procès-verbal de comptage de caisse · un compte de caisse ne peut jamais être créditeur",
      aide: "Pour chaque banque, l'état de rapprochement au dernier jour doit être équilibré et les suspens expliqués. Pour chaque caisse, les espèces sont comptées le dernier jour en présence d'un responsable (procès-verbal) ; l'écart est régularisé. Le compte de virements internes (585) doit être soldé.",
      controles: (D, C) => { const out = []; const bq = comptesMouvementes(D, "52").filter(c => c.length >= 3);
        for (const c of bq) { let r; try { r = E.rapprochement(D, c, D.exoFin); } catch (e) { r = null; }
          const releves = Object.values(D.releves || {}).some(x => x && !x._del && x.compte === c);
          out.push(!releves ? att("Banque " + c + " (" + E.libCompte(D, c) + ") : aucun relevé importé ; rapprochement impossible.", "bnq") : r && Math.abs(r.ecart) > 0.004 ? att("Banque " + c + " : écart de rapprochement de " + U.m(r.ecart) + " au " + U.d(D.exoFin) + ".", "bnq") : ok("Banque " + c + " : rapprochement équilibré au " + U.d(D.exoFin) + ".")); }
        if (!bq.length) out.push(inf("Aucun compte bancaire mouvementé."));
        for (const c of caisses(D)) { const s = solde(D, c); const pv = C.pvCaisse[c];
          out.push(s < -0.004 ? bloq("Caisse " + c + " créditrice de " + U.m(-s) + " : impossible en réalité (dépense non justifiée ou recette oubliée). Corrigez avant de clôturer.", "gl")
            : !pv ? att("Caisse " + c + " (" + E.libCompte(D, c) + ", solde " + U.m(s) + ") : procès-verbal de comptage à établir ci-dessous.") : Math.abs(E.num(pv.solde) - s) > 0.004 ? att("Caisse " + c + " : le solde a changé depuis le procès-verbal (" + U.m(pv.solde) + " → " + U.m(s) + ") : refaites le comptage.")
            : ok("Caisse " + c + " : procès-verbal établi, " + (Math.abs(E.num(pv.ecart)) > 0.004 ? "écart de " + U.m(pv.ecart) + " régularisé" : "aucun écart") + ".")); }
        const vi = solde(D, "585"); if (Math.abs(vi) > 0.004) out.push(att("Virements de fonds (585) non soldé : " + U.m(vi) + ". Un virement interne a été enregistré d'un seul côté.", "gl"));
        return out; },
      corps: host => corpsCaisse(host) },
    { id: "tiers", t: "Clients, fournisseurs et circularisation", ref: "SYSCOHADA, opérations d'inventaire : créances douteuses (416) et dépréciation (491) · confirmation directe des soldes (circularisation) · lettrage des comptes de tiers",
      aide: "Lettrer les comptes, analyser la balance âgée, reclasser en douteux les créances litigieuses ou anciennes et les déprécier, vérifier les soldes anormaux (client créditeur, fournisseur débiteur). Demander aux principaux clients, fournisseurs et banques de confirmer leur solde (circularisation) et expliquer les écarts.",
      controles: (D, C) => { const out = []; const vieux = Object.values(D.factures || {}).filter(f => f && !f._del && f.type === "V" && f.nature === "FAC" && f.date <= E.addDays(D.exoFin, -365) && E.facReste(D, f) > 0.005);
        out.push(vieux.length ? att(nb(vieux.length, "facture client impayée", "factures clients impayées") + " depuis plus d'un an (" + U.m(vieux.reduce((x, f) => x + E.facReste(D, f), 0)) + ") : créances douteuses à constater et à déprécier (étape Régularisations).", "cli") : ok("Aucune créance client impayée depuis plus d'un an."));
        const T = P.tiersACirculariser(D); const anorm = T.filter(t => (t.type === "Client" && t.solde < 0) || (t.type === "Fournisseur" && t.solde > 0));
        out.push(anorm.length ? att(nb(anorm.length, "solde anormal", "soldes anormaux") + " : " + anorm.slice(0, 3).map(t => t.nom + " " + U.m(t.solde)).join(", ") + (anorm.length > 3 ? "…" : "") + " (avance, avoir non imputé, erreur de compte).", "cli") : ok("Aucun client créditeur ni fournisseur débiteur."));
        const env = Object.values(C.circu).filter(x => x.envoyeLe).length, rep = Object.values(C.circu).filter(x => x.reponseLe).length, ecarts = Object.values(C.circu).filter(x => x.reponseLe && Math.abs(E.num(x.ecart)) > 0.004 && !x.explique).length;
        out.push(!env ? att("Circularisation : aucune demande de confirmation envoyée (ci-dessous).") : ecarts ? att(nb(ecarts, "écart de circularisation", "écarts de circularisation") + " non expliqué(s).") : ok("Circularisation : " + env + " demande(s) envoyée(s), " + rep + " réponse(s) reçue(s)."));
        return out; },
      corps: host => corpsCircu(host) },
    { id: "stocks", t: "Stocks : inventaire physique", ref: "AUDCIF : inventaire au moins une fois par exercice · SYSCOHADA : stocks au coût d'acquisition ou de production (coût moyen pondéré ou premier entré, premier sorti), dépréciation (39) si la valeur actuelle est inférieure",
      aide: "Compter physiquement les stocks au dernier jour (ou à une date proche, avec les mouvements entre les deux), valoriser, comparer au stock théorique, régulariser les écarts, déprécier les articles abîmés, périmés ou invendables.",
      controles: (D) => { const arts = Object.values(D.articles || {}).filter(a => a && !a._del && !a.service && !a.kit); if (!arts.length) return [inf("Aucun article stocké : étape sans objet.")];
        const neg = arts.filter(a => { try { return E.stockEtat(D, a.id, D.exoFin).qte < -1e-9; } catch (e) { return false; } });
        const inv = CM() ? CM().docs("IN", D).filter(x => x.statut === "Validée" && x.date >= E.addDays(D.exoFin, -31) && x.date <= E.addDays(D.exoFin, 31)) : [];
        const peri = arts.filter(a => a.suiviLot).length;
        return [inv.length ? ok(nb(inv.length, "inventaire validé", "inventaires validés") + " autour du " + U.d(D.exoFin) + " (" + inv.map(x => x.num).join(", ") + ").") : att("Aucun inventaire physique validé autour du " + U.d(D.exoFin) + " : faites le comptage (Magasin › Inventaires).", "inv"),
          neg.length ? bloq(nb(neg.length, "article", "articles") + " en stock négatif au " + U.d(D.exoFin) + " (" + neg.slice(0, 3).map(a => a.des).join(", ") + ") : un stock ne peut pas être négatif ; régularisez par l'inventaire.", "stk") : ok("Aucun stock négatif à la clôture."),
          inf("Valeur du stock au " + U.d(D.exoFin) + " : " + U.m(solde(D, "3")) + " (classe 3)." + (peri ? " Contrôlez les lots périmés : ils se déprécient." : ""), "stk")]; } },
    { id: "immos", t: "Immobilisations et amortissements", ref: "SYSCOHADA : amortissement systématique sur la durée d'utilité, dotations de l'exercice (681, 691) · sorties d'actifs (812/822) · test de dépréciation",
      aide: "Vérifier l'existence physique des biens, enregistrer les acquisitions et cessions de l'exercice, calculer et passer les dotations aux amortissements, déprécier un bien dont la valeur a baissé durablement.",
      controles: (D) => { const im = Object.values(D.immos || {}).filter(i => i && !i._del && !(i.cession && i.cession.date < D.exoDebut)); if (!im.length) return [inf("Aucune immobilisation au registre : étape sans objet.")];
        const dot = solde(D, "681") + solde(D, "6911") + solde(D, "852");
        const ecartReg = E.rapprochementImmos ? E.rapprochementImmos(D).filter(x => Math.abs(E.num(x.ecart)) > 0.5) : [];
        return [dot > 0 ? ok("Dotations aux amortissements de l'exercice comptabilisées : " + U.m(dot) + ".") : bloq("Aucune dotation aux amortissements dans l'exercice alors que " + nb(im.length, "immobilisation est", "immobilisations sont") + " au registre : passez les dotations (Immobilisations).", "imm"),
          ecartReg.length ? att(nb(ecartReg.length, "écart", "écarts") + " entre le registre des immobilisations et le grand livre.", "imm") : ok("Registre des immobilisations concordant avec le grand livre.")]; } },
    { id: "regul", t: "Régularisations de fin d'exercice", ref: "SYSCOHADA, Guide d'application, opérations d'inventaire : rattachement des charges et des produits à l'exercice (charges et produits constatés d'avance 476/477, factures non parvenues 408, factures à établir 418, charges à payer 42-43-44, intérêts courus)",
      aide: "Rattacher à l'exercice tout ce qui le concerne et seulement cela : factures non parvenues, factures à établir, charges et produits constatés d'avance, charges à payer (personnel, organismes sociaux, État), produits à recevoir, intérêts courus, créances douteuses. Les écritures sont créées en brouillon au dernier jour et contre-passées à l'ouverture.",
      controles: (D) => { const R = Object.values(D.pieces || {}).filter(x => x && !x._del && x.inventaire && x.date === D.exoFin); const br = R.filter(x => x.statut !== "valide").length;
        return [R.length ? (br ? att(nb(br, "régularisation encore en brouillon", "régularisations encore en brouillon") + " : contrôlez et validez.", "bro") : ok(nb(R.length, "écriture de régularisation validée", "écritures de régularisation validées") + ".")) : att("Aucune écriture de régularisation : confirmez qu'il n'y a ni facture non parvenue, ni charge constatée d'avance, ni produit à recevoir."),
          solde(D, "6") > 0 && !solde(D, "476") && !solde(D, "4081") ? inf("Pensez aux contrats payés d'avance (assurances, loyers, abonnements) et aux factures de décembre reçues en janvier.") : ok("Comptes de régularisation utilisés.")]; },
      corps: host => P.cloFinal.render(host, ["regul"]) },
    { id: "provisions", t: "Provisions, dépréciations et devises", ref: "SYSCOHADA : provisions pour risques et charges (19), dépréciations (29, 39, 49, 59) · écarts de conversion des créances et dettes en devises (478/479) et provision pour perte de change",
      aide: "Recenser les litiges, garanties données, amendes probables (provision pour risques) ; déprécier les titres, stocks et créances dont la valeur a baissé ; réévaluer au cours de clôture les créances et dettes en devises.",
      controles: (D) => { const dev = Object.values(D.factures || {}).filter(f => f && !f._del && f.statut === "Comptabilisée" && E.facEnDevise(D, f) && E.facReste(D, f) > 0.005);
        return [dev.length ? att(nb(dev.length, "facture en devise non réglée", "factures en devises non réglées") + " : constatez les écarts de conversion au cours du " + U.d(D.exoFin) + " (bouton ci-dessous).") : ok("Aucune créance ni dette en devise à réévaluer."),
          inf("Provisions pour risques : litiges, garanties, amendes probables (étape Régularisations, « Provision pour risques et charges »).")]; },
      actions: () => U.btn("Écarts de conversion au cours de clôture", "sec", "conv") },
    { id: "social", t: "Personnel et organismes sociaux", ref: "SYSCOHADA : dettes provisionnées pour congés payés (4281), charges sociales à payer (438) · CGI Bénin : ITS et versement patronal sur salaires",
      aide: "Vérifier que les salaires de décembre, les cotisations sociales (CNSS) et les retenues (ITS) sont comptabilisés, et provisionner les congés acquis non pris.",
      controles: (D) => { const sal = solde(D, "66"); if (sal <= 0) return [inf("Aucune charge de personnel dans l'exercice : étape sans objet.")];
        const conges = solde(D, "4281"); return [conges ? ok("Congés payés provisionnés : " + U.m(-conges) + ".") : att("Aucune provision pour congés payés (4281) : vérifiez les congés acquis non pris au " + U.d(D.exoFin) + " (étape Régularisations)."),
          Math.abs(solde(D, "422")) > 0.004 ? inf("Rémunérations dues (422) au " + U.d(D.exoFin) + " : " + U.m(-solde(D, "422")) + " ; justifiez par le livre de paie.", "pai") : ok("Aucune rémunération restant due."),
          Math.abs(solde(D, "43")) > 0.004 ? inf("Organismes sociaux (43) : " + U.m(-solde(D, "43")) + " à payer ; rapprochez de la déclaration de décembre.") : ok("Organismes sociaux soldés.")]; } },
    { id: "fiscal", t: "Taxes et impôts de l'exercice", ref: "CGI Bénin 2026 : TVA (déclaration mensuelle), AIB (acomptes imputables sur l'impôt sur les bénéfices), patente, retenues à la source",
      aide: "Rapprocher le chiffre d'affaires comptabilisé du chiffre d'affaires déclaré à la TVA, vérifier que la TVA de décembre est calculée et que les comptes de TVA (443, 445, 4449) correspondent aux déclarations ; recenser les acomptes et l'AIB supportés, imputables sur l'impôt.",
      controles: (D) => { const ca = -solde(D, "70"); const tvac = -solde(D, "443"); const tvad = solde(D, "445"); const credit = solde(D, "4449");
        return [inf("Chiffre d'affaires comptabilisé (70) : " + U.m(ca) + " ; à rapprocher du total déclaré à la TVA sur l'année.", "dec"),
          inf("Soldes au " + U.d(D.exoFin) + " : TVA facturée " + U.m(tvac) + " · TVA récupérable " + U.m(tvad) + (credit ? " · crédit de TVA " + U.m(credit) : "") + ". Ils doivent correspondre à la déclaration de décembre.", "dec"),
          D.pays === "BJ" ? inf("AIB supporté et acomptes d'impôt de l'exercice : ils s'imputent sur l'impôt à l'étape « Résultat fiscal et impôt ».", "isc") : ok("")].filter(x => x[1]); } },
    { id: "justif", t: "Justification du solde de chaque compte", ref: "Révision des comptes : chaque solde du bilan est arrêté à la date de clôture et justifié par une pièce (rapprochement, inventaire, tableau, confirmation, déclaration)",
      aide: "Pour chaque compte de bilan ayant un solde au dernier jour, indiquer la pièce qui le justifie et le marquer « justifié ». Un solde qui change après sa justification est signalé à nouveau.",
      controles: (D, C) => { const L = P.soldesAJustifier(D); const nj = L.filter(x => !C.justif[x.compte] || C.justif[x.compte].etat !== "Justifié"); const chg = L.filter(x => C.justif[x.compte] && C.justif[x.compte].etat === "Justifié" && Math.abs(E.num(C.justif[x.compte].solde) - x.solde) > 0.004);
        return [nj.length ? att(nb(nj.length, "compte", "comptes") + " de bilan sur " + L.length + " restent à justifier (ci-dessous).") : ok("Les " + L.length + " comptes de bilan avec un solde sont justifiés."),
          chg.length ? att(nb(chg.length, "solde a changé", "soldes ont changé") + " depuis sa justification : " + chg.slice(0, 4).map(x => x.compte).join(", ") + ".") : ok("Aucun solde modifié depuis sa justification.")]; },
      corps: host => corpsJustif(host) },
    { id: "controles", t: "Contrôles de cohérence", ref: "AUDCIF : comptes réguliers et sincères, pièces équilibrées · SYSCOHADA : sens normal des soldes · textes de référence intégrés au logiciel",
      aide: "Dernière vérification mécanique : pièces équilibrées, comptes existants, soldes dans leur sens normal, alertes des textes de référence.",
      controles: (D) => E.controlesCloture(D).map(([b, m]) => b ? ok(m) : /déséquilibr|absent du plan|brouillon/i.test(m) ? bloq(m, "eqv") : att(m, "eqv")) },
    { id: "is", t: "Résultat fiscal et impôt sur les sociétés", ref: "CGI Bénin 2026 : impôt sur les sociétés (30 %, 25 % pour certaines activités), impôt minimum assis sur les produits encaissables (1 %, 3 % pour le BTP), avec un plancher de 250 000 F CFA ; déficits reportables sur cinq exercices ; acomptes et AIB imputables",
      aide: "Partir du résultat comptable avant impôt, réintégrer les charges non déductibles (amendes, dons au-delà des plafonds, charges sans pièce conforme, provisions non déductibles…), déduire les produits non imposables et les déficits antérieurs, calculer l'impôt, le comparer à l'impôt minimum, imputer les acomptes et l'AIB, puis comptabiliser l'impôt (891 / 441).",
      controles: (D) => { const is = solde(D, "89"); const res = -solde(D, ["6", "7", "8"]); const rec = (D.liasses || {})["IS" + D.exoFin.slice(0, 4)]; const pc = rec && rec.piece && D.pieces[rec.piece] && !D.pieces[rec.piece]._del ? D.pieces[rec.piece] : null;
        const etat = !(is > 0) ? (D.pays === "BJ" ? bloq("L'impôt de l'exercice n'est pas comptabilisé : même en perte, l'impôt minimum est dû (CGI Bénin). Calculez et comptabilisez ci-dessous.") : att("Impôt sur le résultat non comptabilisé."))
          : !rec || rec._del || rec.du == null ? att("Impôt comptabilisé (89) : " + U.m(is) + ", sans calcul du résultat fiscal enregistré : vérifiez-le ci-dessous et comptabilisez le complément.")
          : Math.abs(is - E.num(rec.du)) > 1 ? att("Impôt comptabilisé " + U.m(is) + " pour un impôt dû de " + U.m(rec.du) + " : comptabilisez le complément ci-dessous.")
          : pc && pc.statut !== "valide" ? att("Écriture d'impôt " + pc.num + " encore en brouillon : validez-la.", "bro") : ok("Impôt comptabilisé (89) égal à l'impôt dû : " + U.m(is) + ".");
        return [etat,
          inf("Résultat net comptable actuel : " + U.m(res) + (res >= 0 ? " (bénéfice)" : " (perte)") + ".")]; },
      corps: host => embarquer(host, "isc") },
    { id: "etats", t: "États financiers et notes annexes", ref: "SYSCOHADA révisé : bilan, compte de résultat, tableau des flux de trésorerie et notes annexes (système normal) ; système minimal de trésorerie pour les très petites entités",
      aide: "Produire les états, vérifier que le bilan est équilibré, que le résultat du bilan égale celui du compte de résultat, que le tableau des flux retrouve la variation de trésorerie, et rédiger les notes annexes (méthodes, engagements, événements postérieurs).",
      controles: (D) => { const res = -solde(D, ["6", "7", "8"]); const tot = solde(D, ["1", "2", "3", "4", "5"]);
        return [Math.abs(tot - res) < 1 ? ok("Bilan équilibré : le résultat du bilan égale celui du compte de résultat (" + U.m(res) + ").") : bloq("Le bilan et le compte de résultat ne concordent pas (écart " + U.m(tot - res) + ").", "eta"),
          inf("Contrôlez les états, le tableau des flux et les notes annexes avant de les envoyer à l'expert.", "eta")]; },
      actions: () => `<a class="b sec" href="#/eta">Ouvrir les états financiers</a> <a class="b sec" href="#/pst">Postes des états financiers</a> <a class="b sec" href="#/edt/eta">Imprimer ou PDF (Éditions)</a>` },
    { id: "liasse", t: "Liasse fiscale et validation par l'expert", ref: "CGI Bénin 2026, art. 49 : déclaration de résultat et liasse au plus tard le 30 avril · états financiers visés par un expert-comptable selon la taille de l'entité",
      aide: "Générer la liasse SYSCOHADA, la contrôler, puis l'envoyer à l'expert-comptable ou au cabinet pour validation. Sa réponse (validée ou corrections demandées) est notée ici avant la clôture définitive.",
      controles: (D, C) => { const x = C.expert || {}; return [x.statut === "Validée" ? ok("Liasse validée par " + (x.nom || "l'expert") + " le " + U.d(x.le) + ".") : x.statut === "Corrections demandées" ? att("L'expert demande des corrections : " + (x.note || "") + ".") : x.envoyeLe ? att("Liasse envoyée à l'expert le " + new Date(x.envoyeLe).toLocaleDateString("fr-FR") + " : en attente de sa réponse.") : att("Liasse pas encore envoyée à l'expert (facultatif si l'entité n'y est pas tenue).")]; },
      corps: host => corpsExpert(host) },
    { id: "cloture", t: "Clôture définitive", ref: "AUDCIF : intangibilité du bilan d'ouverture · écritures d'à-nouveaux · verrouillage des écritures · affectation du résultat après l'assemblée",
      aide: "Clôturer l'exercice : les écritures jusqu'au dernier jour sont verrouillées, les à-nouveaux sont créés au premier jour de l'exercice suivant (journal AN), le résultat reste en instance d'affectation jusqu'à la décision de l'assemblée. L'arrêté définitif est irréversible.",
      controles: (D, C) => { const restes = ETAPES.filter(e => e.id !== "cloture" && !(C.etapes[e.id] && C.etapes[e.id].fait)); return [restes.length ? att(nb(restes.length, "étape non validée", "étapes non validées") + " : " + restes.map(e => e.t).join(", ") + ".") : ok("Toutes les étapes précédentes sont validées.")]; },
      corps: host => P.cloFinal.render(host, ["final"]) }
  ];
  P.ETAPES_CLOTURE = ETAPES;
  P.controlesEtape = (id, D = d()) => { const e = ETAPES.find(x => x.id === id); return e ? e.controles(D, P.dossierCloture(D)) : []; };

  // une page existante intégrée dans l'étape, sans son en-tête
  const embarquer = async (host, page) => { if (!P[page] || (A.peut && !A.peut(page))) { host.innerHTML = `<p class="mut">Page « ${U.esc(page)} » non accessible avec votre rôle.</p>`; return; }
    await P[page].render(host, []); const h = host.querySelector(".ph"); if (h) h.remove(); };

  // ---------- corps : procès-verbal de caisse ----------
  const corpsCaisse = host => { const D = d(), C = P.dossierCloture(D); const L = caisses(D); if (!L.length) { host.innerHTML = ""; return; }
    host.innerHTML = `<div class="card"><div class="ch">Procès-verbal de comptage de caisse au ${U.d(D.exoFin)}</div><p class="mut sm">Comptez les espèces de chaque caisse le dernier jour, en présence d'un responsable. Un écart est régularisé : manquant en charge (658), excédent en produit (758), écriture en brouillon au ${U.d(D.exoFin)}.</p>
      <table class="t"><thead><tr><th>Caisse</th><th class="r">Solde comptable</th><th class="r">Espèces comptées</th><th class="r">Écart</th><th>Procès-verbal</th><th></th></tr></thead><tbody>${L.map(c => { const s = solde(D, c), pv = C.pvCaisse[c];
        return `<tr><td>${U.esc(c + " · " + E.libCompte(D, c))}</td><td class="r">${U.m(s)}</td><td class="r">${pv ? U.m(pv.compte) : ""}</td><td class="r ${pv && Math.abs(pv.ecart) > 0.004 ? "neg" : ""}">${pv ? U.m(pv.ecart) : ""}</td><td>${pv ? "Le " + new Date(pv.le).toLocaleDateString("fr-FR") + " · " + U.esc(pv.temoin || "") : "à établir"}</td>
        <td>${A.lectureSeule() ? "" : `<button class="b sec sm" data-act="pv" data-c="${U.esc(c)}">${pv ? "Refaire" : "Compter"}</button>`}${pv ? ` <button class="b ghost sm" data-act="pvprint" data-c="${U.esc(c)}">Imprimer le procès-verbal</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`;
    host.onclick = e => A.action(async () => { const b = e.target.closest("[data-act]"); if (!b) return; const c = b.dataset.c; const s = solde(D, c);
      if (b.dataset.act === "pvprint") { const pv = P.dossierCloture(D).pvCaisse[c]; return U.imprimer("Procès-verbal de caisse " + c, `<p>Caisse <b>${U.esc(c + " · " + E.libCompte(D, c))}</b> · comptage du ${U.d(D.exoFin)} (établi le ${new Date(pv.le).toLocaleString("fr-FR")})</p>
        <table><tbody>${(pv.billets || []).filter(x => E.num(x.n)).map(x => `<tr><td>${U.m(x.v)}</td><td class="r">× ${E.num(x.n)}</td><td class="r">${U.m(x.v * x.n)}</td></tr>`).join("")}<tr class="bold"><td colspan="2">Espèces comptées</td><td class="r">${U.m(pv.compte)}</td></tr><tr><td colspan="2">Solde comptable</td><td class="r">${U.m(pv.solde)}</td></tr><tr class="bold"><td colspan="2">Écart</td><td class="r">${U.m(pv.ecart)}</td></tr></tbody></table>
        ${pv.explication ? `<p>Explication : ${U.esc(pv.explication)}</p>` : ""}<div class="grid2" style="margin-top:40px"><div class="box">Le caissier<br><br>${U.esc(pv.caissier || "")}</div><div class="box">Le responsable (témoin)<br><br>${U.esc(pv.temoin || "")}</div></div>`); }
      const COUP = [10000, 5000, 2000, 1000, 500, 250, 200, 100, 50, 25, 10, 5];
      const v = await U.modal({ title: "Comptage de la caisse " + c + " au " + U.d(D.exoFin), sub: "Solde comptable : " + U.m(s), w: 620,
        html: `<table class="t"><thead><tr><th>Billets et pièces</th><th class="r">Nombre</th><th class="r">Montant</th></tr></thead><tbody>${COUP.map(x => `<tr><td>${U.m(x)}</td><td class="r"><input class="cell r" data-cp="${x}" inputmode="numeric" style="width:90px"></td><td class="r" data-mt="${x}"></td></tr>`).join("")}</tbody></table><p class="r"><b>Total compté : <span id="pvtot">0</span></b> · écart <span id="pvec">${U.m(-s)}</span></p>`,
        fields: [{ k: "caissier", l: "Caissier", w: "half", req: 1 }, { k: "temoin", l: "Responsable présent (témoin)", w: "half", req: 1 }, { k: "explication", l: "Explication de l'écart", w: "full" }], ok: "Enregistrer le procès-verbal",
        onOpen: md => { const maj = () => { let t = 0; md.querySelectorAll("[data-cp]").forEach(i => { const m = E.num(i.dataset.cp) * E.num(i.value); t += m; md.querySelector(`[data-mt="${i.dataset.cp}"]`).textContent = m ? U.m(m) : ""; }); md.querySelector("#pvtot").textContent = U.m(t); md.querySelector("#pvec").textContent = U.m(t - s); md._t = t; }; md.addEventListener("input", maj); maj(); },
        onSave: (vals, act, md) => { vals.total = md._t || 0; vals.billets = [...md.querySelectorAll("[data-cp]")].map(i => ({ v: E.num(i.dataset.cp), n: E.num(i.value) })); if (Math.abs(vals.total - s) > 0.004 && !String(vals.explication || "").trim()) return "Expliquez l'écart de " + U.m(vals.total - s) + "."; return vals; } });
      if (!v) return; const ecart = E.round(v.total - s, E.dec(D)); let piece = "";
      if (Math.abs(ecart) > 0.004) { const ch = compteExistant(D, ["6588", "658"]), pr = compteExistant(D, ["7588", "758"]); S.assurerComptes([ch, pr, c]);
        const pc = S.enregistrerPiece({ jrn: (E.journaux(D, true).find(j => j.compte && c.startsWith(j.compte)) || {}).code || "OD", date: D.exoFin, lib: "Écart de caisse " + c + " au " + U.d(D.exoFin) + " (procès-verbal)", inventaire: true,
          lignes: ecart < 0 ? [{ compte: ch, lib: "Manquant de caisse", d: -ecart, c: 0 }, { compte: c, lib: "Manquant de caisse", d: 0, c: -ecart }] : [{ compte: c, lib: "Excédent de caisse", d: ecart, c: 0 }, { compte: pr, lib: "Excédent de caisse", d: 0, c: ecart }] }, "brouillon"); piece = pc.id;
        U.toast("Écart de " + U.m(ecart) + " : brouillon " + pc.num + " créé, à valider."); }
      const C2 = P.dossierCloture(D); sauver({ pvCaisse: { ...C2.pvCaisse, [c]: { solde: s, compte: v.total, ecart, billets: v.billets, caissier: v.caissier, temoin: v.temoin, explication: v.explication || "", le: Date.now(), par: qui(), piece } } }); A.route(); }); };

  // ---------- corps : justification des soldes ----------
  const corpsJustif = host => { const D = d(), C = P.dossierCloture(D); const L = P.soldesAJustifier(D); const filtre = P._cloJf || "a";
    const etat = x => { const j = C.justif[x.compte]; if (!j || j.etat !== "Justifié") return "À justifier"; return Math.abs(E.num(j.solde) - x.solde) > 0.004 ? "Solde modifié" : "Justifié"; };
    const vis = L.filter(x => filtre === "t" || (filtre === "a" ? etat(x) !== "Justifié" : etat(x) === "Justifié"));
    host.innerHTML = `<div class="card"><div class="ch">Soldes arrêtés au ${U.d(D.exoFin)}</div><div class="chips">${[["a", "À justifier"], ["j", "Justifiés"], ["t", "Tous"]].map(([k, t]) => `<button class="chip ${k === filtre ? "on" : ""}" data-jf="${k}">${t}</button>`).join("")}</div>
      <table class="t"><thead><tr><th>Compte</th><th>Intitulé</th><th class="r">Solde au ${U.d(D.exoFin)}</th><th>Justification</th><th>État</th><th></th></tr></thead><tbody>${vis.map(x => { const j = C.justif[x.compte] || {}; const st = etat(x);
        return `<tr><td class="mono">${U.esc(x.compte)}</td><td>${U.esc(x.lib)}</td><td class="r">${U.m(x.solde)}</td><td class="sm">${U.esc(j.note || "")}${j.par ? `<br><span class="mut">${U.esc(j.par)} · ${new Date(j.le).toLocaleDateString("fr-FR")}</span>` : ""}</td><td>${U.pill(st === "Justifié" ? "Validé" : st === "Solde modifié" ? "Écart" : "À valider")} ${U.esc(st)}</td>
        <td>${A.lectureSeule() ? "" : `<button class="b sec sm" data-jc="${U.esc(x.compte)}">${st === "Justifié" ? "Modifier" : "Justifier"}</button>`}</td></tr>`; }).join("") || `<tr><td colspan="6" class="mut">Rien dans ce filtre.</td></tr>`}</tbody></table></div>`;
    host.onclick = e => A.action(async () => { const f = e.target.closest("[data-jf]"); if (f) { P._cloJf = f.dataset.jf; return A.route(); }
      const b = e.target.closest("[data-jc]"); if (!b) return; const x = L.find(y => y.compte === b.dataset.jc); const j = C.justif[x.compte] || {};
      const v = await U.modal({ title: "Justifier le compte " + x.compte, sub: x.lib + " · solde au " + U.d(D.exoFin) + " : " + U.m(x.solde), w: 560,
        fields: [{ k: "note", l: "Pièce ou document qui justifie le solde", t: "area", req: 1, v: j.note || PREUVE(x.compte) + U.d(D.exoFin), w: "full" }, { k: "etat", l: "Conclusion", t: "sel", o: [{ v: "Justifié", t: "Solde justifié" }, { v: "À corriger", t: "Écart à corriger" }], v: j.etat || "Justifié", w: "half" }], ok: "Enregistrer" });
      if (!v) return; sauver({ justif: { ...P.dossierCloture(D).justif, [x.compte]: { etat: v.etat, note: v.note, solde: x.solde, par: qui(), le: Date.now() } } }); A.route(); }); };

  // ---------- corps : circularisation ----------
  const lettreCircu = (D, t) => `<p style="text-align:right">${D.ville ? U.esc(D.ville) + ", " : ""}le ${U.d(E.today())}</p><p><b>${U.esc(t.nom)}</b></p><p><b>Objet : confirmation de solde au ${U.d(D.exoFin)}</b></p>
    <p>Madame, Monsieur,</p><p>Dans le cadre de l'arrêté de nos comptes au ${U.d(D.exoFin)}, nous vous prions de bien vouloir nous confirmer le solde de notre compte dans vos livres à cette date.</p>
    <p>D'après notre comptabilité, ${t.type === "Client" ? (t.solde >= 0 ? "vous nous restiez redevable de" : "nous vous restions redevables de") : t.type === "Fournisseur" ? (t.solde <= 0 ? "nous vous restions redevables de" : "vous nous restiez redevable de") : "le solde de notre compte chez vous s'élevait à"} <b>${U.m(Math.abs(t.solde))} ${U.esc(D.devise || "")}</b> (compte ${U.esc(t.compte)}).</p>
    <p>Si ce solde est exact, merci de signer ce document ; sinon, indiquez le solde de vos livres et le détail des différences (factures, avoirs, règlements en cours).</p>
    <table><tbody><tr><td>☐ Solde confirmé</td><td></td></tr><tr><td>☐ Solde de nos livres au ${U.d(D.exoFin)}</td><td>……………………</td></tr><tr><td>Détail des différences</td><td>……………………</td></tr></tbody></table>
    <p>Nous vous remercions de répondre directement ${D.expertEmail ? "à notre expert-comptable (" + U.esc(D.expertEmail) + ")" : "à notre service comptable"}.</p><div class="grid2" style="margin-top:30px"><div class="box">Pour ${U.esc(D.nom || "")}<br><br>Signature</div><div class="box">Pour ${U.esc(t.nom)}<br><br>Cachet et signature</div></div>`;
  const corpsCircu = host => { const D = d(), C = P.dossierCloture(D); const T = P.tiersACirculariser(D);
    host.innerHTML = `<div class="card"><div class="ch">Circularisation : confirmation des soldes au ${U.d(D.exoFin)}</div><p class="mut sm">Choisissez les tiers à interroger (en général les plus gros soldes, les comptes inhabituels et toutes les banques), imprimez les lettres, puis notez les réponses.</p>
      ${A.lectureSeule() ? "" : `<div class="tbtns left">${U.btn("Imprimer la lettre", "sec", "circlettres", "data-nopdf")}<button class="b ghost" data-act="circtout">Cocher les 10 plus gros soldes</button></div>`}
      <table class="t"><thead><tr><th style="width:30px"></th><th>Tiers</th><th>Type</th><th class="r">Solde au ${U.d(D.exoFin)}</th><th>Envoyée</th><th class="r">Solde confirmé</th><th class="r">Écart</th><th></th></tr></thead><tbody>${T.map(t => { const x = C.circu[t.id] || {};
        return `<tr><td><input type="checkbox" data-ct="${U.esc(t.id)}" ${x.choisi ? "checked" : ""}></td><td>${U.esc(t.nom)}</td><td>${U.esc(t.type)}</td><td class="r">${U.m(t.solde)}</td><td>${x.envoyeLe ? new Date(x.envoyeLe).toLocaleDateString("fr-FR") : ""}</td><td class="r">${x.reponseLe ? U.m(x.soldeConfirme) : ""}</td><td class="r ${x.reponseLe && Math.abs(E.num(x.ecart)) > 0.004 ? "neg" : ""}">${x.reponseLe ? U.m(x.ecart) + (x.explique ? " ✓" : "") : ""}</td>
        <td>${A.lectureSeule() ? "" : `<button class="b sec sm" data-rep="${U.esc(t.id)}">Réponse</button>`}</td></tr>`; }).join("") || `<tr><td colspan="8" class="mut">Aucun tiers avec un solde.</td></tr>`}</tbody></table></div>`;
    const lire = () => [...host.querySelectorAll("[data-ct]:checked")].map(i => i.dataset.ct);
    host.onchange = e => { const i = e.target.closest("[data-ct]"); if (!i) return; const C2 = P.dossierCloture(D); sauver({ circu: { ...C2.circu, [i.dataset.ct]: { ...(C2.circu[i.dataset.ct] || {}), choisi: i.checked } } }); };
    host.onclick = e => A.action(async () => { const b = e.target.closest("[data-act],[data-rep]"); if (!b) return;
      if (b.dataset.act === "circtout") { const C2 = P.dossierCloture(D); const circu = { ...C2.circu }; T.slice(0, 10).forEach(t => { circu[t.id] = { ...(circu[t.id] || {}), choisi: true }; }); sauver({ circu }); return A.route(); }
      if (b.dataset.act === "circlettres") { const ids = lire(); if (!ids.length) throw new Error("Cochez au moins un tiers.");
        U.imprimer("Demandes de confirmation de solde", ids.map(id => lettreCircu(D, T.find(t => t.id === id))).join(`<div style="page-break-after:always"></div>`));
        const C2 = P.dossierCloture(D); const circu = { ...C2.circu }; ids.forEach(id => { circu[id] = { ...(circu[id] || {}), choisi: true, envoyeLe: (circu[id] || {}).envoyeLe || Date.now(), soldeEnvoye: T.find(t => t.id === id).solde }; }); sauver({ circu }); return A.route(); }
      const id = b.dataset.rep; const t = T.find(x => x.id === id); const x = C.circu[id] || {};
      const v = await U.modal({ title: "Réponse de " + t.nom, sub: "Solde de nos livres au " + U.d(D.exoFin) + " : " + U.m(t.solde), w: 560,
        fields: [{ k: "solde", l: "Solde confirmé par le tiers (même sens que nos livres)", t: "num", v: x.reponseLe ? x.soldeConfirme : t.solde, w: "half" }, { k: "date", l: "Reçue le", t: "date", v: E.today(), w: "q" }, { k: "explication", l: "Explication de l'écart (facture en route, règlement croisé…)", t: "area", v: x.explication || "", w: "full" }], ok: "Enregistrer" });
      if (!v) return; const ecart = E.round(E.num(v.solde) - t.solde, E.dec(D)); const C2 = P.dossierCloture(D);
      sauver({ circu: { ...C2.circu, [id]: { ...(C2.circu[id] || {}), choisi: true, envoyeLe: (C2.circu[id] || {}).envoyeLe || Date.now(), reponseLe: v.date, soldeConfirme: E.num(v.solde), ecart, explication: v.explication, explique: Math.abs(ecart) < 0.005 || !!String(v.explication || "").trim() } } }); A.route(); }); };

  // ---------- corps : liasse et expert ----------
  const corpsExpert = host => { const D = d(), C = P.dossierCloture(D); const x = C.expert || {};
    // 3.37 : l'expert-comptable du cabinet (dossier confié) valide lui-même la liasse et la clôture, ou demande des corrections
    if (A.role() === "Expert-comptable") { const cab = window.CABINET && CABINET.courant ? CABINET.courant() : null;
      host.innerHTML = `<div class="card"><div class="ch">Validation par le cabinet</div><p class="mut sm">Contrôlez la liasse (<a href="#/lia">Liasse fiscale</a>) et les étapes de la clôture, puis validez, ou demandez des corrections : l'entreprise les voit ici et dans Révision et questions.</p>
        <dl><dt>État</dt><dd>${x.statut ? U.esc(x.statut) + (x.le ? " le " + U.d(x.le) : "") + (x.note ? " · « " + U.esc(x.note) + " »" : "") : "pas encore validée"}</dd></dl>
        <div class="tbtns left">${U.btn("Valider la liasse et la clôture", "pri", "xval")}${U.btn("Demander des corrections", "sec", "xcor")}</div></div>`;
      host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
        const v = await U.modal({ title: a === "xval" ? "Valider la liasse et la clôture" : "Demander des corrections", w: 520, fields: [{ k: "note", l: a === "xval" ? "Commentaire (facultatif)" : "Corrections à faire", t: "area", req: a === "xcor", w: "full" }], ok: a === "xval" ? "Valider" : "Envoyer" }); if (!v) return;
        const statut = a === "xval" ? "Validée" : "Corrections demandées"; sauver({ expert: { ...(P.dossierCloture(D).expert || {}), nom: (cab && cab.nom) || qui(), statut, le: E.today(), note: v.note || "", par: qui(), parCabinet: true } });
        if (a === "xcor") S.put("revision", { type: "Point de révision", cible: { type: "general", ref: "" }, texte: "Clôture " + D.exoFin.slice(0, 4) + " : corrections demandées. " + v.note, cote: "cabinet", auteur: qui(), le: Date.now(), statut: "Ouverte", reponses: [] });
        U.toast(a === "xval" ? "Liasse et clôture validées par le cabinet." : "Corrections demandées : l'entreprise les voit dans la clôture et dans Révision et questions."); A.route(); }); return; }
    host.innerHTML = `<div class="card"><div class="ch">Envoyer à l'expert-comptable ou au cabinet</div>
      <p class="mut sm">1. Téléchargez le dossier complet de la liasse (Excel et PDF). 2. Préparez l'e-mail : il s'ouvre dans votre messagerie, joignez le fichier téléchargé. 3. Notez la réponse de l'expert. Si votre dossier est confié à un cabinet (Paramètres › Cabinet comptable), l'expert valide directement ici, en ligne.</p>
      <div class="fg"><div class="f half"><label>Expert ou cabinet</label><input name="ex_nom" value="${U.esc(x.nom || D.expertNom || "")}"></div><div class="f half"><label>E-mail</label><input name="ex_email" type="email" value="${U.esc(x.email || D.expertEmail || "")}"></div></div>
      <div class="tbtns left"><a class="b sec" href="#/lia">Ouvrir la liasse fiscale</a><a class="b sec" href="#/edt/liasse">Télécharger le dossier complet (Éditions)</a>${A.lectureSeule() ? "" : U.btn("Préparer l'e-mail à l'expert", "pri", "mail")}</div>
      <dl style="margin-top:10px"><dt>Envoi</dt><dd>${x.envoyeLe ? new Date(x.envoyeLe).toLocaleString("fr-FR") + " à " + U.esc(x.email || "") : "pas encore"}</dd><dt>Réponse</dt><dd>${x.statut ? U.esc(x.statut) + (x.le ? " le " + U.d(x.le) : "") + (x.note ? " · « " + U.esc(x.note) + " »" : "") : "en attente"}</dd></dl>
      ${A.lectureSeule() ? "" : `<div class="tbtns left">${U.btn("Noter la réponse de l'expert", "sec", "reponse")}</div>`}</div>`;
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const nom = host.querySelector("[name=ex_nom]").value.trim(), email = host.querySelector("[name=ex_email]").value.trim();
      if (a === "mail") { if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Indiquez l'adresse e-mail de l'expert.");
        const corps = "Bonjour" + (nom ? " " + nom : "") + ",\n\nVeuillez trouver ci-joint le dossier de clôture de " + (D.nom || "") + " pour l'exercice du " + U.d(D.exoDebut) + " au " + U.d(D.exoFin) + " (liasse fiscale SYSCOHADA, états financiers).\n\nRésultat net : " + U.m(-solde(D, ["6", "7", "8"])) + ".\nMerci de nous faire part de votre validation ou de vos corrections.\n\nCordialement,\n" + (D.nom || "");
        S.setMeta({ expertNom: nom, expertEmail: email }); sauver({ expert: { ...(P.dossierCloture(D).expert || {}), nom, email, envoyeLe: Date.now() } });
        location.href = "mailto:" + encodeURIComponent(email) + "?subject=" + encodeURIComponent("Dossier de clôture " + D.exoFin.slice(0, 4) + " · " + (D.nom || "")) + "&body=" + encodeURIComponent(corps); setTimeout(() => A.route(), 300); return; }
      if (a === "reponse") { const v = await U.modal({ title: "Réponse de l'expert", w: 520, fields: [{ k: "statut", l: "Réponse", t: "sel", o: [{ v: "Validée", t: "Liasse validée" }, { v: "Corrections demandées", t: "Corrections demandées" }], w: "half" }, { k: "le", l: "Le", t: "date", v: E.today(), w: "q" }, { k: "note", l: "Commentaire de l'expert", t: "area", w: "full" }], ok: "Enregistrer",
          onSave: vals => vals.statut === "Corrections demandées" && !String(vals.note || "").trim() ? "Notez les corrections demandées." : vals });
        if (!v) return;
        sauver({ expert: { ...(P.dossierCloture(D).expert || {}), nom, email, statut: v.statut, le: v.le, note: v.note || "", par: qui() } }); A.route(); } }); };

  // ---------- page ----------
  const etatEtape = (e, D, C) => { const c = e.controles(D, C); const b = c.filter(x => x[0] === "bloquant").length, at = c.filter(x => x[0] === "attention").length; return { c, b, at, fait: !!(C.etapes[e.id] && C.etapes[e.id].fait) }; };
  P.clo = { render(host, args) { if (args && args[0] === "classique") return P.cloFinal.render(host, []);
    return rendu(host, args).catch(x => { console.error(x); host.innerHTML = `<div class="card"><p class="banner err">${U.esc(x.message)}</p></div>`; }); } };
  const rendu = async (host, args) => {
    const D = d(); const C = P.dossierCloture(D); const ids = ETAPES.map(e => e.id);
    let cur = P._cloEtape && ids.includes(P._cloEtape) ? P._cloEtape : ids.includes(C.etape) ? C.etape : "prep"; if (args && ids.includes(args[0])) cur = args[0]; P._cloEtape = cur;
    const i = ids.indexOf(cur), e = ETAPES[i]; const st = etatEtape(e, D, C); const faites = ETAPES.filter(x => C.etapes[x.id] && C.etapes[x.id].fait).length;
    const lien = l => l ? ` <a class="sm" href="#/${U.esc(l)}">Ouvrir →</a>` : "";
    host.innerHTML = A.entete("Clôture de l'exercice pas à pas", "Exercice du " + U.d(D.exoDebut) + " au " + U.d(D.exoFin) + " · " + faites + " étape(s) validée(s) sur " + ETAPES.length + (D.cloture ? " · dernière clôture au " + U.d(D.cloture) : ""), `<a class="b ghost" href="#/clo/classique">Vue d'ensemble</a>`) +
      `<div class="clo-pp"><nav class="clo-etapes" aria-label="Étapes de la clôture">${ETAPES.map((x, k) => { const fait = !!(C.etapes[x.id] && C.etapes[x.id].fait); return `<button class="clo-e ${x.id === cur ? "on" : ""} ${fait ? "fait" : ""}" data-etape="${x.id}"><span class="clo-n">${fait ? "✓" : k + 1}</span><span>${U.esc(x.t)}</span></button>`; }).join("")}<div class="clo-barre"><span style="width:${Math.round(faites * 100 / ETAPES.length)}%"></span></div></nav>
      <section class="clo-corps"><div class="card"><div class="clo-tete"><div><span class="mut sm">Étape ${i + 1} sur ${ETAPES.length}</span><h2>${U.esc(e.t)}</h2></div>${st.fait ? `<span class="pill ok">Étape validée${C.etapes[e.id].par ? " par " + U.esc(C.etapes[e.id].par) : ""}</span>` : ""}</div>
        <p>${U.esc(e.aide)}</p><p class="mut sm"><b>Références :</b> ${U.esc(e.ref)}</p>
        <div class="ch2">Contrôles automatiques</div><ul class="clo-ctl">${st.c.map(([n, m, l]) => `<li class="${n}"><span class="clo-pill ${n}">${{ ok: "OK", bloquant: "Bloquant", attention: "À vérifier", info: "Info" }[n]}</span> ${U.esc(m)}${lien(l)}</li>`).join("")}</ul>
        ${e.actions ? `<div class="tbtns left">${e.actions(D, C)}</div>` : ""}</div>
        <div id="clo-zone"></div>
        <div class="card clo-pied"><div class="f full"><label>Note de l'étape (gardée dans le dossier de clôture)</label><textarea id="clo-note" rows="2">${U.esc((C.etapes[e.id] || {}).note || "")}</textarea></div>
        ${st.b ? `<p class="err sm">${st.b} contrôle(s) bloquant(s) : corrigez-les avant de valider cette étape.</p>` : st.at ? `<p class="mut sm">${st.at} point(s) à vérifier : expliquez-les dans la note pour valider l'étape.</p>` : ""}
        <div class="btl">${i > 0 ? U.btn("← Précédent", "sec", "prec") : ""}${A.lectureSeule() ? "" : st.fait ? U.btn("Rouvrir l'étape", "ghost", "rouvrir") + (i < ETAPES.length - 1 ? U.btn("Suivant →", "pri", "suiv") : "") : e.id === "cloture" ? "" : U.btn("Valider l'étape et continuer →", "pri", "valider", st.b ? "disabled" : "")}</div></div></section></div>`;
    const zone = host.querySelector("#clo-zone"); if (e.corps) { try { await e.corps(zone); } catch (x) { zone.innerHTML = `<p class="banner err">${U.esc(x.message)}</p>`; } }
    host.querySelector(".clo-etapes").onclick = ev => { const b = ev.target.closest("[data-etape]"); if (!b) return; P._cloEtape = b.dataset.etape; sauver({ etape: b.dataset.etape }); A.route(); };
    host.querySelector(".clo-pied").onclick = ev => A.action(async () => { const a = ev.target.closest("[data-act]")?.dataset.act; if (!a) return; const note = host.querySelector("#clo-note").value.trim(); const C2 = P.dossierCloture(D);
      const aller = k => { P._cloEtape = ids[k]; sauver({ etape: ids[k] }); A.route(); window.scrollTo && window.scrollTo(0, 0); };
      if (a === "prec") return aller(i - 1);
      if (a === "suiv") return aller(i + 1);
      if (a === "rouvrir") { const et = { ...C2.etapes }; et[e.id] = { ...(et[e.id] || {}), fait: false, rouvertLe: Date.now() }; sauver({ etapes: et }); return A.route(); }
      if (a === "valider") { const s2 = etatEtape(e, D, C2); if (s2.b) throw new Error("Corrigez d'abord les contrôles bloquants de cette étape.");
        if (s2.at && !note) throw new Error(s2.at + " point(s) à vérifier : expliquez dans la note de l'étape ce qui a été vérifié ou pourquoi ce n'est pas nécessaire.");
        const et = { ...C2.etapes, [e.id]: { fait: true, par: qui(), le: Date.now(), note, alertes: s2.c.filter(x => x[0] === "attention").map(x => x[1]) } }; sauver({ etapes: et });
        U.toast("Étape « " + e.t + " » validée."); return aller(Math.min(i + 1, ids.length - 1)); } });
    const zn = host.querySelector("#clo-note"); zn.onchange = () => { const C2 = P.dossierCloture(D); sauver({ etapes: { ...C2.etapes, [e.id]: { ...(C2.etapes[e.id] || {}), note: zn.value.trim() } } }); };
    const head = host.querySelector(".clo-corps > .card"); head.onclick = ev => A.action(async () => { const a = ev.target.closest("[data-act]")?.dataset.act;
      if (a === "sauvegarde") { await S.sauvegardeAuto(); sauver({ sauvegardeLe: Date.now() }); U.toast("Sauvegarde faite."); return A.route(); }
      if (a === "conv") return P.ecartsConversion(); });
  };
})();

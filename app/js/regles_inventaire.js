/* NexaCompta — règles du manuel « Maîtrise de la comptabilité des opérations d'inventaire et élaboration des ETAFI selon le
   SYSCOHADA révisé » (extraits INVENTAIRE-xxxx de js/textes_integraux.js). */
(function () {
  "use strict";
  const RG = window.REGLES; if (!RG) return;
  const { R } = RG; const { fmt, pre, solde } = RG.outils;
  const SY = { ref: /SYSCOHADA|SYCEBNL/ };
  const J = (...r) => { const o = []; for (let k = 0; k < r.length; k += 2) for (let i = r[k]; i <= r[k + 1]; i++) o.push("INVENTAIRE-" + String(i).padStart(4, "0")); return o; };

  R("INV-PHY-001", "Inventaire", "Travaux d'inventaire physique : relevé contradictoire des stocks (comptage, fiches, écarts avec les comptes), procès-verbal de caisse, inventaire des immobilisations (étiquetage, existence, état), circularisation des tiers et rapprochement bancaire, sous la responsabilité de la direction et avec un calendrier", J(1, 31), { ...SY,
    moteur: "Pages Stock (inventaire et écarts), Immobilisations, Rapprochement bancaire, Banque et pointage et Clôture",
    cloture: (D, B) => { const o = []; const stk = solde(B, "31", "32", "33", "34", "35", "36", "37", "38"); const art = Object.values((D || {}).articles || {}).filter(x => x && !x._del);
      if (stk > 0 && art.length && art.every(x => !x.inventaire && !x.dernierInventaire)) o.push(["av", "Stocks au bilan (" + fmt(stk) + " F) sans inventaire physique enregistré dans le module Stock : comptez les articles et justifiez les écarts avant la clôture."]);
      return o; } });
  R("INV-EVA-032", "Évaluation", "Évaluation des actifs et passifs : coût historique à l'entrée, valeur actuelle à l'inventaire (valeur vénale ou d'usage), comparaison avec la valeur comptable pour les amortissements et dépréciations ; reprise de dépréciation des stocks limitée à la dépréciation initiale (6593 / 39, 7593)", J(32, 45), { ...SY,
    moteur: "Travaux d'inventaire du moteur (E.REGULS : dotations, dépréciation des stocks, créances douteuses)",
    cloture: (D, B) => { const dep = -solde(B, "39"), stk = solde(B, "31", "32", "33", "34", "35", "36", "37", "38"); return dep > stk && stk >= 0 ? ["ko", "Dépréciation des stocks (39 : " + fmt(dep) + " F) supérieure à la valeur des stocks (" + fmt(stk) + " F) : la reprise doit ramener la dépréciation au plus au coût des stocks restants."] : null; } });
  R("INV-DEV-046", "Devises", "Dettes et créances en monnaies étrangères à la clôture : conversion au dernier cours, écarts de conversion actif (478) et passif (479), provision pour perte de change, gains latents non constatés en produit", J(46, 49), { ...SY,
    cloture: (D, B) => { const eca = solde(B, "478"), ecp = -solde(B, "479"); return eca < 0 || ecp < 0 ? ["ko", "Écarts de conversion de sens anormal (478 doit être débiteur, 479 créditeur) : vérifiez les écritures de conversion de fin d'exercice."] : null; } });
  R("INV-PRV-050", "Provisions", "Provisions pour créances douteuses (dépréciation sur le montant hors taxes de la créance), indemnités de fin de contrat (IAS 19 : passif et charge dès que l'entité s'est engagée) et provisions pour risques et charges (obligation, sortie probable, estimation fiable)", J(50, 52), { ...SY,
    cloture: (D, B) => { const d = solde(B, "416"), p = -solde(B, "491"); return d > 0 && p > d ? ["ko", "Dépréciation des créances (491 : " + fmt(p) + " F) supérieure aux créances douteuses (416 : " + fmt(d) + " F) : la dépréciation se calcule sur le montant hors taxes de la créance."] : null; } });
  R("INV-RAT-053", "Rattachement", "Rattachement des charges et des produits à l'exercice : charges et produits constatés d'avance, charges à payer, produits à recevoir, factures non parvenues ou à établir, intérêts courus ; contre-passation à l'ouverture", J(53, 58), { ...SY,
    moteur: "Travaux d'inventaire du moteur (E.REGULS) : régularisations datées du dernier jour et contre-passées le premier jour de l'exercice suivant",
    cloture: (D, B) => { const pca = -solde(B, "477"), cca = solde(B, "476"); return pca < 0 || cca < 0 ? ["ko", "Comptes de régularisation de sens anormal (476 doit être débiteur, 477 créditeur)."] : null; } });
  R("INV-EPC-059", "Clôture", "Événements postérieurs à la date de clôture : ajustement des comptes s'ils confirment une situation existant à la clôture (faillite d'un client, issue d'un litige), information dans les notes sinon ; remise en cause de la continuité d'exploitation", J(59, 63), { ...SY });
  R("INV-ETA-064", "États financiers", "Élaboration des ETAFI selon le SYSCOHADA révisé : balance après inventaire, bilan, compte de résultat, tableau des flux de trésorerie et notes annexes ; réformes du révisé (suppression des charges immobilisées, location-acquisition à l'actif, approche par composants, notes plus détaillées) ; système normal ou minimal de trésorerie", J(64, 78), { ...SY,
    moteur: "Pages Balance, États financiers, Postes des états financiers et Liasse fiscale ; équilibre de la balance contrôlé par le moteur à la clôture" });
  R("INV-TFT-079", "États financiers", "Tableau des flux de trésorerie : capacité d'autofinancement globale, variation du besoin de financement lié aux activités ordinaires, flux d'investissement et de financement ; la variation de trésorerie du tableau égale la variation des comptes de trésorerie (5 nets des concours bancaires)", J(79, 82), { ...SY,
    moteur: "Page États financiers : tableau des flux de trésorerie calculé depuis la balance" });
})();

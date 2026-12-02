/* NexaCompta — états du Système Minimal de Trésorerie (SMT, SYSCOHADA révisé, art. 13 et 30 de l'AUDCIF) :
   bilan simplifié et compte de résultat recettes/dépenses pour les très petites entités.
   Les lignes suivent le format de SEED.etats : [réf, état, section, ordre, libellé, retrait, style, comptes, sens, code, amortissements]. */
(function () {
  const L = [
    // ----- ACTIF -----
    ["Actif", 1, "Immobilisations (valeur nette)", 0, "Ligne", "2;!28;!29", "D", "SA1", "28;29"],
    ["Actif", 2, "Stocks", 0, "Ligne", "3;!39", "D", "SA2", "39"],
    ["Actif", 3, "Clients", 0, "Ligne", "41;!419;!491", "D+", "SA3", "491"],
    ["Actif", 4, "Autres créances (personnel, État, débiteurs divers)", 0, "Ligne", "40;42;43;44;45;46;47;48;!4911;!478;!479", "D+", "SA4", "49;!491"],
    ["Actif", 5, "Trésorerie (caisse, banque, mobile money)", 0, "Ligne", "5;!56;!59", "D+", "SA5", "59"],
    ["Actif", 6, "TOTAL ACTIF", 0, "Total", "=SA1+SA2+SA3+SA4+SA5", "D", "SAZ", ""],
  ].map(r => ["SMT", "BILAN_ACTIF", r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8]]);
  const P = [
    ["Capitaux propres", 1, "Capital ou compte de l'exploitant", 0, "Ligne", "10", "C", "SP1"],
    ["Capitaux propres", 2, "Réserves et report à nouveau", 0, "Ligne", "11;12;13", "C", "SP2"],
    ["Capitaux propres", 3, "Résultat de l'exercice", 0, "Ligne", "@RESULTAT", "C", "SP3"],
    ["Capitaux propres", 4, "Subventions et provisions réglementées", 0, "Ligne", "14;15", "C", "SP4"],
    ["Capitaux propres", 5, "TOTAL CAPITAUX PROPRES", 0, "SousTotal", "=SP1+SP2+SP3+SP4", "C", "SPA"],
    ["Dettes", 6, "Emprunts et dettes financières", 0, "Ligne", "16;17;18;19", "C", "SP5"],
    ["Dettes", 7, "Fournisseurs", 0, "Ligne", "40;!409", "C+", "SP6"],
    ["Dettes", 8, "Autres dettes (personnel, organismes sociaux, État, divers)", 0, "Ligne", "41;42;43;44;45;46;47;48;!478;!479", "C+", "SP7"],
    ["Dettes", 9, "Trésorerie passif (découverts, crédits de trésorerie)", 0, "Ligne", "56;52;53;57;58", "C+", "SP8"],
    ["Dettes", 10, "TOTAL DETTES", 0, "SousTotal", "=SP5+SP6+SP7+SP8", "C", "SPB"],
    ["Total", 11, "TOTAL PASSIF", 0, "Total", "=SPA+SPB", "C", "SPZ"],
  ].map(r => ["SMT", "BILAN_PASSIF", r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], ""]);
  const R = [
    ["Recettes", 1, "Ventes de marchandises", 0, "Ligne", "701", "C", "SR1"],
    ["Recettes", 2, "Ventes de produits et prestations de services", 0, "Ligne", "70;!701", "C", "SR2"],
    ["Recettes", 3, "Autres recettes (subventions, produits divers, financiers)", 0, "Ligne", "71;72;73;75;77;78;79;82;84;86;88", "C", "SR3"],
    ["Recettes", 4, "TOTAL RECETTES", 0, "SousTotal", "=SR1+SR2+SR3", "C", "SRA"],
    ["Dépenses", 5, "− Achats de marchandises (variation de stock comprise)", 0, "Ligne", "601;6031", "-D", "SD1"],
    ["Dépenses", 6, "− Achats de matières, fournitures et emballages", 0, "Ligne", "602;604;605;608;6032;6033", "-D", "SD2"],
    ["Dépenses", 7, "− Transports", 0, "Ligne", "61", "-D", "SD3"],
    ["Dépenses", 8, "− Loyers et services extérieurs", 0, "Ligne", "62;63", "-D", "SD4"],
    ["Dépenses", 9, "− Impôts et taxes", 0, "Ligne", "64", "-D", "SD5"],
    ["Dépenses", 10, "− Charges de personnel", 0, "Ligne", "66", "-D", "SD6"],
    ["Dépenses", 11, "− Frais financiers", 0, "Ligne", "67", "-D", "SD7"],
    ["Dépenses", 12, "− Autres dépenses (dotations, charges diverses, HAO)", 0, "Ligne", "65;68;69;81;83;85;87", "-D", "SD8"],
    ["Dépenses", 13, "− Impôt sur le résultat", 0, "Ligne", "89", "-D", "SD9"],
    ["Dépenses", 14, "TOTAL DÉPENSES", 0, "SousTotal", "=SD1+SD2+SD3+SD4+SD5+SD6+SD7+SD8+SD9", "D", "SDA"],
    ["Résultat", 15, "RÉSULTAT DE L'EXERCICE (recettes − dépenses)", 0, "Total", "=SRA+SDA", "D", "SRZ"],
  ].map(r => ["SMT", "RESULTAT", r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], ""]);
  window.SEED.etats.push(...L, ...P, ...R);
  window.SMT = { eligible: d => d.ref === "SYSCOHADA" };
})();

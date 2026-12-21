/* NexaCompta — types d'entreprises : formes juridiques, secteurs d'activité et référentiels particuliers.

   Sources :
   - formes juridiques : Acte uniforme OHADA relatif au droit des sociétés commerciales et du GIE (révisé le 30 janvier 2014),
     Acte uniforme relatif au droit des sociétés coopératives (15 décembre 2010), Acte uniforme portant sur le droit commercial
     général (commerçant, entreprenant) ; codes de forme juridique de la liasse de la DGI (note 36) ;
   - fiscalité par secteur (Bénin) : Code général des impôts 2026, art. 4 (exonérations d'IS), art. 46 (taux d'IS), art. 47
     (impôt minimum), art. 229 (exonérations de TVA), art. 263 (retenue de TVA), art. 264 à 271 (TAFA) — js/textes_integraux.js ;
   - assurances : Code des assurances CIMA, livre IV, plan comptable particulier (art. 430 et 431) ;
   - microfinance : Référentiel comptable spécifique des systèmes financiers décentralisés de l'UMOA (BCEAO, instruction
     n° 025-02-2009).
   Les intitulés des comptes sont rédigés par NexaCompta ; les numéros suivent ces plans. Les subdivisions marquées « (NexaCompta) »
   dans le code sont des comptes de détail proposés par le logiciel, à l'intérieur des postes officiels. */
(function (root) {
  const E = root.ENGINE;

  // =====================================================================================================
  // 1. Plan comptable des assurances (Code CIMA, livre IV) — [compte, intitulé, classe, sens, lettrable]
  // =====================================================================================================
  const CIMA = [
    // classe 1 : capitaux permanents
    ["10", "Capital social ou fonds d'établissement", "C"], ["101", "Capital social", "C"], ["102", "Fonds d'établissement (sociétés mutuelles)", "C"], ["109", "Actionnaires, capital souscrit non appelé", "D"],
    ["11", "Réserves", "C"], ["111", "Réserve légale", "C"], ["112", "Réserves statutaires", "C"], ["118", "Autres réserves", "C"],
    ["12", "Report à nouveau", "C"], ["121", "Report à nouveau créditeur", "C"], ["129", "Report à nouveau débiteur", "D"],
    ["13", "Réserves réglementées", "C"], ["130", "Réserve pour remboursement de l'emprunt pour fonds d'établissement", "C"], ["131", "Réserve de capitalisation", "C"], ["134", "Réserve pour fluctuations de change", "C"], ["138", "Autres réserves réglementées", "C"],
    ["14", "Subventions d'équipement reçues", "C"], ["140", "Subventions d'équipement reçues", "C"],
    ["15", "Provisions pour pertes et charges", "C"], ["150", "Provision pour pertes garanties sur titres gérés", "C"], ["151", "Provisions pour litiges", "C"], ["155", "Provisions pour impôts", "C"], ["158", "Autres provisions pour pertes et charges", "C"],
    ["16", "Dettes à plus d'un an", "C"], ["161", "Emprunts", "C"], ["162", "Emprunt pour fonds d'établissement", "C"], ["168", "Autres dettes à plus d'un an", "C"],
    ["17", "Comptes de liaison des succursales et du siège", "C"], ["170", "Comptes de liaison", "C"],
    ["18", "Dépôts en espèces reçus des réassureurs", "C"], ["180", "Dépôts en espèces reçus des réassureurs", "C"],
    ["19", "Provisions pour dépréciation des immobilisations et des titres", "C"], ["192", "Dépréciation des immobilisations couvrant les provisions techniques et les cautionnements", "C"], ["195", "Dépréciation des titres de placement non admis en couverture", "C"], ["198", "Autres dépréciations d'immobilisations", "C"],
    // classe 2 : valeurs immobilisées
    ["20", "Frais d'établissement et de développement", "D"], ["201", "Frais de constitution", "D"], ["205", "Frais de développement", "D"], ["209", "Amortissements des frais d'établissement", "C"],
    ["21", "Immobilisations corporelles et incorporelles", "D"], ["211", "Terrains", "D"], ["212", "Immeubles", "D"], ["213", "Matériel de bureau et informatique", "D"], ["214", "Mobilier", "D"], ["215", "Matériel de transport", "D"], ["216", "Agencements et installations", "D"], ["217", "Logiciels et autres immobilisations incorporelles", "D"], ["219", "Amortissements des immobilisations corporelles et incorporelles", "C"],
    ["22", "Immobilisations en cours", "D"], ["220", "Immobilisations en cours", "D"],
    ["23", "Valeurs mobilières admises en représentation des engagements réglementés", "D"], ["230", "Valeurs de l'État cotées", "D"], ["231", "Valeurs publiques et parapubliques cotées", "D"], ["232", "Autres valeurs cotées : obligations et titres participatifs", "D"], ["233", "Autres valeurs cotées : actions et autres titres", "D"], ["234", "Actions de SICAV et parts de fonds communs de placement", "D"],
    ["24", "Prêts admis en représentation des engagements réglementés", "D"], ["240", "Prêts et effets assimilés", "D"],
    ["25", "Titres de participation", "D"], ["250", "Titres de participation", "D"],
    ["26", "Dépôts et cautionnements", "D"], ["260", "Dépôts auprès des entreprises cédantes", "D"], ["261", "Cautionnements versés", "D"],
    ["27", "Actifs affectés aux engagements des institutions de retraite", "D"], ["270", "Actifs affectés aux engagements de retraite", "D"],
    ["28", "Valeurs immobilisées à l'étranger", "D"], ["280", "Valeurs immobilisées à l'étranger", "D"],
    // classe 3 : provisions techniques
    ["31", "Provisions techniques : affaires directes vie", "C"], ["310", "Provisions mathématiques (primes) : vie", "C"], ["315", "Provisions pour sinistres et capitaux à payer : vie", "C"], ["318", "Provision pour participation aux bénéfices : vie", "C"],
    ["32", "Provisions techniques : affaires directes non-vie", "C"], ["320", "Provisions pour primes (risques en cours) : non-vie", "C"], ["325", "Provisions pour sinistres à payer : non-vie", "C"], ["328", "Autres provisions techniques non-vie (égalisation, risques croissants)", "C"],
    ["34", "Provisions techniques : acceptations vie", "C"], ["340", "Provisions pour primes : acceptations vie", "C"], ["345", "Provisions pour sinistres : acceptations vie", "C"],
    ["35", "Provisions techniques : acceptations non-vie", "C"], ["350", "Provisions pour primes : acceptations non-vie", "C"], ["355", "Provisions pour sinistres : acceptations non-vie", "C"],
    ["38", "Provisions techniques des opérations à l'étranger", "C"], ["380", "Provisions techniques à l'étranger", "C"],
    ["39", "Part des réassureurs dans les provisions techniques", "D"], ["391", "Part des réassureurs : affaires directes vie", "D"], ["392", "Part des réassureurs : affaires directes non-vie", "D"], ["394", "Part des rétrocessionnaires : acceptations vie", "D"], ["395", "Part des rétrocessionnaires : acceptations non-vie", "D"],
    // classe 4 : tiers
    ["40", "Réassureurs, cédants et coassureurs", "D", 1], ["400", "Réassureurs et rétrocessionnaires : comptes courants", "C", 1], ["401", "Cédants : comptes courants", "D", 1], ["402", "Coassureurs : comptes courants", "D", 1],
    ["41", "Assurés, agents et courtiers", "D", 1], ["410", "Agents généraux, courtiers et autres producteurs", "D", 1], ["411", "Créances et dettes envers les assurés et les intermédiaires", "D", 1], ["412", "Primes à encaisser", "D", 1], ["413", "Agents et courtiers : comptes divers", "D", 1], ["414", "Assurés : comptes divers", "D", 1],
    ["42", "Personnel", "C", 1], ["420", "Avances et acomptes au personnel", "D", 1], ["421", "Personnel, rémunérations dues", "C", 1], ["425", "Organismes sociaux", "C", 1],
    ["43", "État", "C", 1], ["431", "État, impôt sur les bénéfices", "C", 1], ["432", "État, avances sur prêts ou subventions", "D", 1], ["435", "État, taxes sur les contrats d'assurance (TAFA)", "C", 1], ["436", "État, impôts retenus à la source (salaires, AIB, dividendes)", "C", 1], ["438", "État, autres impôts et taxes", "C", 1],
    ["44", "Actionnaires", "C", 1], ["441", "Actionnaires, capital souscrit appelé non versé", "D", 1], ["445", "Actionnaires, dividendes à payer", "C", 1], ["446", "Actionnaires, comptes courants", "C", 1],
    ["45", "Filiales et société mère", "C", 1], ["450", "Filiales et société mère : comptes courants", "C", 1],
    ["46", "Débiteurs et créditeurs divers", "C", 1], ["460", "Obligataires et porteurs de parts bénéficiaires", "C", 1], ["461", "Fournisseurs et prestataires", "C", 1], ["462", "Fournisseurs d'immobilisations", "C", 1], ["468", "Autres débiteurs et créditeurs divers", "D", 1],
    ["47", "Comptes transitoires", "C"], ["470", "Charges à payer", "C"], ["471", "Produits à recevoir", "D"], ["476", "Écarts de conversion : actif", "D"], ["477", "Écarts de conversion : passif", "C"],
    ["48", "Comptes de régularisation", "D"], ["480", "Charges constatées d'avance", "D"], ["481", "Produits constatés d'avance", "C"],
    ["49", "Comptes d'attente et dépréciations des tiers", "D"], ["490", "Comptes d'attente", "D"], ["499", "Dépréciation des comptes de tiers", "C"],
    // classe 5 : financiers
    ["50", "Emprunts à court terme", "C"], ["500", "Emprunts à court terme", "C"],
    ["51", "Prêts non admis en représentation", "D"], ["510", "Prêts non admis en représentation", "D"],
    ["52", "Effets à payer", "C"], ["520", "Effets à payer", "C"], ["53", "Effets à recevoir", "D"], ["530", "Effets à recevoir", "D"],
    ["54", "Chèques et coupons à encaisser", "D"], ["540", "Chèques et coupons à encaisser", "D"],
    ["55", "Titres de placement à court terme", "D"], ["550", "Titres de placement à court terme", "D"],
    ["56", "Banques et établissements financiers", "D"], ["560", "Institut d'émission (BCEAO)", "D"], ["561", "Banques", "D"], ["562", "Chèques postaux", "D"], ["563", "Monnaie électronique (Mobile Money)", "D"],
    ["57", "Caisse", "D"], ["570", "Caisse du siège", "D"], ["571", "Caisses des agences", "D"],
    ["59", "Virements internes", "D"], ["590", "Virements de fonds", "D"],
    // classe 6 : charges par nature
    ["60", "Prestations et frais payés", "D"], ["601", "Prestations échues : affaires directes vie", "D"], ["602", "Prestations et frais payés : affaires directes non-vie", "D"], ["604", "Prestations échues : acceptations vie", "D"], ["605", "Prestations et frais payés : acceptations non-vie", "D"], ["609", "Part des réassureurs dans les prestations et frais", "C"],
    ["61", "Frais de personnel", "D"], ["610", "Salaires du personnel administratif", "D"], ["612", "Rémunérations du personnel de production", "D"], ["613", "Indemnités et avantages divers", "D"], ["614", "Charges sociales", "D"],
    ["62", "Impôts et taxes", "D"], ["620", "Impôts directs", "D"], ["621", "Taxes diverses", "D"], ["622", "Impôts sur salaires à la charge de l'employeur", "D"],
    ["63", "Travaux, fournitures et services extérieurs", "D"], ["630", "Loyers et charges locatives", "D"], ["631", "Eau, électricité et énergie", "D"], ["632", "Entretien et réparations", "D"], ["633", "Honoraires", "D"], ["634", "Télécommunications", "D"], ["635", "Fournitures de bureau", "D"], ["636", "Primes d'assurance", "D"], ["638", "Autres services extérieurs", "D"],
    ["64", "Transports et déplacements", "D"], ["640", "Transport du personnel", "D"], ["641", "Voyages et déplacements", "D"], ["642", "Carburant et lubrifiants", "D"],
    ["65", "Commissions", "D"], ["651", "Commissions des agents généraux", "D"], ["652", "Commissions des courtiers", "D"], ["653", "Commissions des autres producteurs", "D"], ["654", "Commissions sur acceptations", "D"],
    ["66", "Frais divers de gestion", "D"], ["660", "Publicité et propagande", "D"], ["661", "Réceptions et cadeaux", "D"], ["662", "Frais d'actes et de contentieux", "D"], ["663", "Frais bancaires", "D"], ["668", "Autres frais de gestion", "D"],
    ["67", "Frais financiers", "D"], ["670", "Intérêts des emprunts", "D"], ["671", "Charges des placements", "D"], ["676", "Pertes de change", "D"],
    ["68", "Dotations aux amortissements et aux provisions", "D"], ["680", "Dotations aux amortissements des frais d'établissement", "D"], ["681", "Dotations aux amortissements des immobilisations", "D"], ["685", "Dotations aux provisions pour pertes et charges d'exploitation", "D"], ["686", "Dotations aux provisions pour dépréciation", "D"],
    ["69", "Charges des opérations à l'étranger", "D"], ["690", "Charges des opérations à l'étranger", "D"],
    // classe 7 : produits par nature
    ["70", "Primes", "C"], ["701", "Primes : affaires directes vie", "C"], ["702", "Primes : affaires directes non-vie", "C"], ["704", "Primes : acceptations vie", "C"], ["705", "Primes : acceptations non-vie", "C"], ["709", "Primes cédées aux réassureurs", "D"],
    ["71", "Subventions d'exploitation", "C"], ["710", "Subventions d'exploitation", "C"],
    ["73", "Annulations et ristournes de primes", "D"], ["730", "Annulations et ristournes de primes", "D"],
    ["74", "Rabais et remises obtenus", "C"], ["740", "Rabais et remises obtenus", "C"],
    ["75", "Commissions reçues des réassureurs", "C"], ["751", "Commissions des réassureurs : vie", "C"], ["752", "Commissions des réassureurs : non-vie", "C"],
    ["76", "Produits accessoires", "C"], ["760", "Prestations fournies au personnel", "C"], ["761", "Autres produits accessoires", "C"],
    ["77", "Produits financiers", "C"], ["771", "Revenus des immeubles", "C"], ["773", "Revenus des titres de placement", "C"], ["774", "Intérêts des prêts", "C"], ["775", "Revenus des titres de participation", "C"], ["776", "Intérêts bancaires et des comptes courants", "C"], ["777", "Gains de change", "C"], ["779", "Reprises sur amortissements et provisions d'exploitation", "C"],
    ["78", "Travaux faits par l'entreprise pour elle-même", "C"], ["780", "Travaux faits par l'entreprise pour elle-même", "C"],
    ["79", "Produits des opérations à l'étranger", "C"], ["790", "Produits des opérations à l'étranger", "C"],
    // classe 8 : résultats (82 à 86 : charges et produits hors exploitation ; 88 : résultat en instance d'affectation)
    ["82", "Pertes et profits sur exercices antérieurs", "D"], ["820", "Pertes sur exercices antérieurs", "D"], ["825", "Profits sur exercices antérieurs", "C"],
    ["83", "Provisions et réserves hors exploitation", "D"], ["830", "Dotations aux provisions hors exploitation", "D"], ["835", "Reprises de provisions hors exploitation", "C"],
    ["84", "Pertes et profits exceptionnels", "D"], ["840", "Pertes sur cessions d'éléments d'actif", "D"], ["841", "Autres pertes exceptionnelles", "D"], ["845", "Profits sur cessions d'éléments d'actif", "C"], ["846", "Autres profits exceptionnels", "C"],
    ["85", "Impôt sur les bénéfices", "D"], ["850", "Impôt sur les bénéfices", "D"],
    ["88", "Résultat en instance d'affectation", "C"], ["881", "Résultat de l'exercice : bénéfice", "C"], ["889", "Résultat de l'exercice : perte", "D"],
    // classe 0 : comptes spéciaux (hors bilan)
    ["00", "Engagements reçus", "D"], ["000", "Engagements reçus", "D"], ["01", "Engagements donnés", "C"], ["010", "Engagements donnés", "C"],
    ["06", "Valeurs reçues en nantissement des réassureurs", "D"], ["060", "Valeurs reçues en nantissement des réassureurs", "D"],
  ].map(r => [r[0], r[1], +r[0][0], r[2], r[3] ? 1 : 0]);

  // =====================================================================================================
  // 2. Référentiel comptable spécifique des SFD de l'UMOA (BCEAO) — microfinance, mutuelles d'épargne et de crédit
  // =====================================================================================================
  const SFD = [
    // classe 1 : trésorerie et opérations avec les institutions financières
    ["10", "Valeurs en caisse", "D"], ["101", "Billets et monnaies", "D"], ["105", "Monnaie électronique (Mobile Money)", "D"],
    ["11", "Comptes ordinaires chez les institutions financières", "D"], ["110", "BCEAO", "D"], ["111", "Organe financier ou caisse centrale du réseau", "D"], ["112", "Trésor public", "D"], ["113", "Centres de chèques postaux", "D"], ["114", "Banques", "D"], ["115", "Établissements financiers", "D"], ["116", "Autres systèmes financiers décentralisés", "D"], ["117", "Autres institutions financières", "D"],
    ["12", "Autres dépôts chez les institutions financières", "D"], ["126", "Dépôts à terme", "D"], ["127", "Dépôts de garantie", "D"], ["128", "Autres dépôts", "D"],
    ["13", "Prêts aux institutions financières", "D"], ["131", "Prêts à moins d'un an", "D"], ["133", "Prêts à terme", "D"],
    ["15", "Comptes ordinaires des institutions financières (créditeurs)", "C"], ["151", "Organe financier ou caisse centrale : comptes créditeurs", "C"], ["154", "Banques : comptes créditeurs", "C"], ["157", "Autres institutions financières : comptes créditeurs", "C"],
    ["16", "Autres dépôts reçus des institutions financières", "C"], ["161", "Dépôts à terme reçus", "C"], ["162", "Dépôts de garantie reçus", "C"], ["165", "Autres dépôts reçus", "C"],
    ["17", "Emprunts et sommes dues aux institutions financières", "C"], ["175", "Emprunts à moins d'un an", "C"], ["178", "Emprunts à terme", "C"], ["179", "Autres sommes dues", "C"],
    ["18", "Ressources affectées", "C"], ["181", "Ressources affectées à court terme", "C"], ["182", "Ressources affectées à moyen terme", "C"], ["183", "Ressources affectées à long terme", "C"], ["184", "Intérêts capitalisés sur ressources affectées", "C"],
    ["19", "Prêts aux institutions financières en souffrance", "D"], ["191", "Prêts immobilisés", "D"], ["192", "Prêts en souffrance de 6 mois au plus", "D"], ["193", "Prêts en souffrance de 6 à 12 mois", "D"], ["194", "Prêts en souffrance de plus de 12 mois", "D"], ["199", "Provisions sur prêts en souffrance", "C"],
    // classe 2 : opérations avec les membres, bénéficiaires ou clients
    ["20", "Crédits aux membres, bénéficiaires ou clients", "D", 1], ["202", "Crédits à court terme", "D", 1], ["203", "Crédits à moyen terme", "D", 1], ["204", "Crédits à long terme", "D", 1],
    ["25", "Comptes des membres, bénéficiaires ou clients", "C", 1], ["251", "Comptes ordinaires (dépôts à vue)", "C", 1], ["252", "Dépôts à terme", "C", 1], ["253", "Épargne à régime spécial", "C", 1], ["254", "Dépôts de garantie", "C", 1], ["255", "Autres dépôts", "C", 1],
    ["27", "Emprunts et sommes dues aux membres", "C", 1], ["271", "Emprunts auprès des membres", "C", 1], ["272", "Autres sommes dues aux membres", "C", 1],
    ["29", "Crédits en souffrance", "D", 1], ["291", "Crédits immobilisés", "D", 1], ["292", "Crédits en souffrance de 6 mois au plus", "D", 1], ["293", "Crédits en souffrance de 6 à 12 mois", "D", 1], ["294", "Crédits en souffrance de plus de 12 mois", "D", 1], ["299", "Provisions sur crédits en souffrance", "C"],
    // classe 3 : titres et opérations diverses
    ["30", "Titres de placement", "D"], ["301", "Obligations", "D"], ["302", "Autres titres à revenu fixe", "D"], ["303", "Actions", "D"], ["304", "Autres titres à revenu variable", "D"], ["309", "Provisions pour dépréciation des titres de placement", "C"],
    ["32", "Stocks et emplois divers", "D"], ["321", "Biens meubles", "D"], ["322", "Marchandises", "D"], ["323", "Fournitures", "D"], ["324", "Autres stocks", "D"],
    ["33", "Débiteurs et créditeurs divers", "D", 1], ["331", "Débiteurs divers", "D", 1], ["3311", "Personnel, avances et acomptes", "D", 1], ["3312", "État, créances et TVA récupérable", "D", 1], ["3313", "Clients et autres débiteurs", "D", 1],
    ["332", "Créditeurs divers", "C", 1], ["3321", "Fournisseurs", "C", 1], ["3322", "État, impôts et taxes à payer", "C", 1], ["33221", "État, TVA facturée", "C", 1], ["3323", "Organismes sociaux", "C", 1], ["3324", "Personnel, rémunérations dues", "C", 1], ["3325", "Sociétaires et associés, excédents à distribuer", "C", 1],
    ["37", "Comptes transitoires et d'attente", "D"], ["371", "Valeurs à l'encaissement", "D"], ["372", "Valeurs à rejeter en compensation", "D"], ["374", "Écarts de conversion", "D"], ["375", "Réévaluation des positions de change", "D"], ["376", "Crédits consortiaux", "D"], ["378", "Autres comptes transitoires", "D"], ["379", "Comptes d'attente", "D"],
    ["38", "Comptes de régularisation", "D"], ["381", "Comptes de régularisation : actif (charges d'avance, produits à recevoir)", "D"], ["382", "Comptes de régularisation : passif (charges à payer, produits d'avance)", "C"],
    ["39", "Comptes de liaison", "D"], ["390", "Comptes de liaison", "D"],
    // classe 4 : valeurs immobilisées
    ["41", "Immobilisations financières", "D"], ["410", "Prêts et titres subordonnés", "D"], ["412", "Titres de participation", "D"], ["414", "Titres d'investissement", "D"],
    ["42", "Dépôts et cautionnements", "D"], ["421", "Dépôts et cautionnements versés", "D"],
    ["43", "Immobilisations en cours", "D"], ["431", "Immobilisations incorporelles en cours", "D"], ["432", "Immobilisations corporelles en cours", "D"],
    ["44", "Immobilisations d'exploitation", "D"], ["441", "Immobilisations incorporelles d'exploitation (logiciels)", "D"], ["442", "Immobilisations corporelles d'exploitation", "D"], ["4421", "Terrains", "D"], ["4422", "Bâtiments", "D"], ["4423", "Matériel et mobilier de bureau", "D"], ["4424", "Matériel informatique", "D"], ["4425", "Matériel de transport", "D"], ["4426", "Agencements et installations", "D"], ["449", "Amortissements des immobilisations d'exploitation", "C"],
    ["45", "Immobilisations hors exploitation", "D"], ["451", "Immobilisations incorporelles hors exploitation", "D"], ["452", "Immobilisations corporelles hors exploitation", "D"], ["453", "Immobilisations acquises par réalisation de garantie", "D"],
    ["46", "Crédit-bail et location avec option d'achat", "D"], ["461", "Biens donnés en crédit-bail", "D"], ["469", "Amortissements des biens donnés en crédit-bail", "C"],
    ["47", "Location-vente", "D"], ["471", "Biens donnés en location-vente", "D"],
    ["49", "Créances en souffrance sur crédit-bail et location", "D"], ["491", "Créances immobilisées", "D"], ["492", "Créances en souffrance", "D"], ["499", "Provisions sur créances en souffrance", "C"],
    // classe 5 : provisions, fonds propres et assimilés
    ["50", "Subventions et autres fonds reçus", "C"], ["501", "Subventions d'investissement", "C"], ["502", "Fonds affectés", "C"], ["503", "Fonds de crédit", "C"],
    ["51", "Provisions pour risques et charges", "C"], ["511", "Provisions pour risques", "C"], ["512", "Provisions pour charges", "C"], ["519", "Autres provisions", "C"],
    ["52", "Provisions réglementées", "C"], ["521", "Provisions réglementées pour crédits à moyen et long terme", "C"], ["522", "Provision spéciale de réévaluation", "C"],
    ["53", "Emprunts et titres émis subordonnés", "C"], ["532", "Emprunts subordonnés", "C"], ["536", "Titres subordonnés émis", "C"],
    ["54", "Fonds pour risques financiers généraux", "C"], ["540", "Fonds pour risques financiers généraux", "C"],
    ["55", "Primes et réserves", "C"], ["551", "Primes liées au capital", "C"], ["552", "Réserves", "C"], ["5521", "Réserve légale (réserve générale)", "C"], ["5522", "Réserves statutaires", "C"], ["5523", "Réserves facultatives", "C"], ["553", "Écarts de réévaluation", "C"],
    ["56", "Fonds de dotation", "C"], ["560", "Fonds de dotation", "C"],
    ["57", "Capital social", "C"], ["571", "Capital social (parts sociales)", "C"], ["573", "Sociétaires, capital souscrit non versé", "D"],
    ["58", "Report à nouveau", "C"], ["581", "Report à nouveau créditeur", "C"], ["589", "Report à nouveau débiteur", "D"],
    ["59", "Résultat", "C"], ["591", "Résultat de l'exercice : excédent", "C"], ["592", "Résultat de l'exercice : déficit", "D"], ["593", "Résultat en instance d'approbation", "C"],
    // classe 6 : charges
    ["60", "Charges d'exploitation financière", "D"], ["601", "Charges sur opérations avec les institutions financières", "D"], ["602", "Charges sur opérations avec les membres (intérêts sur dépôts et épargne)", "D"], ["603", "Charges sur titres et opérations diverses", "D"], ["604", "Charges sur valeurs immobilisées", "D"], ["605", "Charges sur fonds propres et assimilés", "D"], ["606", "Charges sur opérations de change", "D"], ["607", "Charges sur opérations de hors bilan", "D"], ["608", "Charges sur prestations de services financiers", "D"], ["609", "Autres charges d'exploitation financière", "D"],
    ["61", "Achats et variations de stocks", "D"], ["611", "Achats", "D"], ["612", "Variations de stocks", "D"],
    ["62", "Autres charges externes et charges diverses", "D"], ["621", "Services extérieurs", "D"], ["6211", "Loyers et charges locatives", "D"], ["6212", "Entretien et réparations", "D"], ["6213", "Eau et électricité", "D"], ["6214", "Télécommunications", "D"], ["6215", "Carburant et lubrifiants", "D"], ["622", "Autres services extérieurs", "D"], ["6221", "Honoraires", "D"], ["6222", "Transports et déplacements", "D"], ["6223", "Publicité et communication", "D"], ["6224", "Primes d'assurance", "D"], ["623", "Charges diverses", "D"],
    ["63", "Impôts, taxes et versements assimilés", "D"], ["631", "Impôts et taxes directs", "D"], ["632", "Impôts et taxes indirects", "D"], ["633", "Droits d'enregistrement et de timbre", "D"],
    ["64", "Charges de personnel", "D"], ["641", "Salaires et traitements", "D"], ["642", "Charges sociales", "D"], ["643", "Autres charges de personnel", "D"],
    ["65", "Dotation au fonds pour risques financiers généraux", "D"], ["650", "Dotation au fonds pour risques financiers généraux", "D"],
    ["66", "Dotations aux amortissements, aux provisions et pertes sur créances", "D"], ["661", "Dotations aux amortissements des immobilisations", "D"], ["662", "Dotations aux provisions sur créances en souffrance", "D"], ["663", "Pertes sur créances irrécouvrables", "D"], ["664", "Dotations aux autres provisions", "D"], ["669", "Autres dotations", "D"],
    ["67", "Charges exceptionnelles et pertes sur exercices antérieurs", "D"], ["671", "Charges exceptionnelles (dont valeur des immobilisations cédées)", "D"], ["672", "Pertes sur exercices antérieurs", "D"],
    ["69", "Impôts sur les excédents", "D"], ["691", "Impôt sur les excédents (bénéfices)", "D"], ["692", "Autres impôts sur le résultat", "D"],
    // classe 7 : produits
    ["70", "Produits d'exploitation financière", "C"], ["701", "Produits sur opérations avec les institutions financières", "C"], ["702", "Produits sur opérations avec les membres", "C"], ["7021", "Intérêts sur crédits aux membres", "C"], ["7022", "Commissions et frais de dossier sur crédits", "C"], ["703", "Produits sur titres et opérations diverses", "C"], ["704", "Produits sur valeurs immobilisées", "C"], ["706", "Produits sur opérations de change", "C"], ["707", "Produits sur opérations de hors bilan", "C"], ["708", "Produits sur prestations de services financiers", "C"], ["709", "Autres produits d'exploitation financière", "C"],
    ["71", "Ventes", "C"], ["711", "Ventes de biens et de fournitures", "C"],
    ["72", "Produits divers d'exploitation", "C"], ["721", "Produits accessoires", "C"], ["722", "Cotisations et droits d'adhésion des membres", "C"], ["729", "Autres produits divers", "C"],
    ["73", "Production immobilisée", "C"], ["731", "Immobilisations incorporelles produites", "C"], ["732", "Immobilisations corporelles produites", "C"],
    ["74", "Subventions d'exploitation", "C"], ["740", "Subventions d'exploitation", "C"],
    ["75", "Reprises du fonds pour risques financiers généraux", "C"], ["750", "Reprises du fonds pour risques financiers généraux", "C"],
    ["76", "Reprises d'amortissements, de provisions et récupérations", "C"], ["761", "Reprises d'amortissements", "C"], ["763", "Reprises de provisions sur créances en souffrance", "C"], ["764", "Récupérations sur créances amorties", "C"], ["769", "Autres reprises", "C"],
    ["77", "Produits exceptionnels et profits sur exercices antérieurs", "C"], ["771", "Produits exceptionnels (dont produits de cession d'immobilisations)", "C"], ["772", "Profits sur exercices antérieurs", "C"],
    // classe 9 : hors bilan
    ["90", "Engagements de financement et de garantie", "D"], ["903", "Engagements de financement donnés", "D"], ["913", "Engagements de garantie donnés", "D"],
  ].map(r => [r[0], r[1], +r[0][0], r[2], r[3] ? 1 : 0]);

  // =====================================================================================================
  // 3. États financiers (format de SEED.etats : [réf, état, section, ordre, libellé, retrait, style, comptes, sens, code, amortissements])
  // =====================================================================================================
  const etats = (ref, kind, L) => L.map((r, i) => [ref, kind, r[0], i + 1, r[1], r[2] || 0, r[3], r[4], r[5], r[6], r[7] || ""]);
  // assurances (présentation simplifiée des états CIMA : bilan et compte de résultat par nature)
  const CIMA_ACTIF = [
    ["Valeurs immobilisées", "Frais d'établissement et de développement", 0, "Ligne", "20;!209", "D", "IA1", "209"],
    ["Valeurs immobilisées", "Immobilisations corporelles et incorporelles", 0, "Ligne", "21;22;!219", "D", "IA2", "219;198"],
    ["Valeurs immobilisées", "Placements : valeurs mobilières admises", 0, "Ligne", "23", "D", "IA3", "192"],
    ["Valeurs immobilisées", "Placements : prêts admis", 0, "Ligne", "24", "D", "IA4", ""],
    ["Valeurs immobilisées", "Titres de participation", 0, "Ligne", "25", "D", "IA5", "195"],
    ["Valeurs immobilisées", "Dépôts, cautionnements et autres valeurs immobilisées", 0, "Ligne", "26;27;28", "D", "IA6", ""],
    ["Valeurs immobilisées", "TOTAL VALEURS IMMOBILISÉES", 0, "SousTotal", "=IA1+IA2+IA3+IA4+IA5+IA6", "D", "IAT"],
    ["Provisions techniques", "Part des réassureurs dans les provisions techniques", 0, "Ligne", "39", "D", "IR1"],
    ["Créances", "Réassureurs, cédants et coassureurs", 0, "Ligne", "40", "D+", "IC1"],
    ["Créances", "Assurés, agents et courtiers", 0, "Ligne", "41", "D+", "IC2", "499"],
    ["Créances", "Personnel, État, actionnaires, filiales", 0, "Ligne", "42;43;44;45", "D+", "IC3"],
    ["Créances", "Débiteurs divers et comptes de régularisation", 0, "Ligne", "46;47;48;490", "D+", "IC4"],
    ["Créances", "TOTAL CRÉANCES", 0, "SousTotal", "=IC1+IC2+IC3+IC4", "D", "ICT"],
    ["Valeurs disponibles", "Prêts non admis, effets et titres à court terme", 0, "Ligne", "51;53;54;55", "D", "ID1"],
    ["Valeurs disponibles", "Banques, chèques postaux et caisse", 0, "Ligne", "56;57;59", "D+", "ID2"],
    ["Valeurs disponibles", "TOTAL VALEURS DISPONIBLES", 0, "SousTotal", "=ID1+ID2", "D", "IDT"],
    ["Total", "TOTAL ACTIF", 0, "Total", "=IAT+IR1+ICT+IDT", "D", "IAZ"],
  ];
  const CIMA_PASSIF = [
    ["Capitaux propres", "Capital social ou fonds d'établissement", 0, "Ligne", "10", "C", "PC1"],
    ["Capitaux propres", "Réserves et réserves réglementées", 0, "Ligne", "11;13", "C", "PC2"],
    ["Capitaux propres", "Report à nouveau", 0, "Ligne", "12", "C", "PC3"],
    ["Capitaux propres", "Subventions d'équipement", 0, "Ligne", "14", "C", "PC4"],
    ["Capitaux propres", "Résultat de l'exercice", 0, "Ligne", "88;@RESULTAT", "C", "PC5"],
    ["Capitaux propres", "TOTAL CAPITAUX PROPRES", 0, "SousTotal", "=PC1+PC2+PC3+PC4+PC5", "C", "PCT"],
    ["Provisions et dettes à long terme", "Provisions pour pertes et charges", 0, "Ligne", "15", "C", "PL1"],
    ["Provisions et dettes à long terme", "Dettes à plus d'un an et comptes de liaison", 0, "Ligne", "16;17", "C", "PL2"],
    ["Provisions techniques", "Provisions techniques vie", 0, "Ligne", "31;34", "C", "PT1"],
    ["Provisions techniques", "Provisions techniques non-vie", 0, "Ligne", "32;35;38", "C", "PT2"],
    ["Provisions techniques", "TOTAL PROVISIONS TECHNIQUES", 0, "SousTotal", "=PT1+PT2", "C", "PTT"],
    ["Dettes", "Dépôts en espèces reçus des réassureurs", 0, "Ligne", "18", "C", "PD1"],
    ["Dettes", "Réassureurs, cédants et coassureurs", 0, "Ligne", "40", "C+", "PD2"],
    ["Dettes", "Assurés, agents et courtiers", 0, "Ligne", "41", "C+", "PD3"],
    ["Dettes", "Personnel, État, actionnaires, filiales", 0, "Ligne", "42;43;44;45", "C+", "PD4"],
    ["Dettes", "Créditeurs divers et comptes de régularisation", 0, "Ligne", "46;47;48", "C+", "PD5"],
    ["Dettes", "Emprunts à court terme, effets à payer, banques créditrices", 0, "Ligne", "50;52;56;57", "C+", "PD6"],
    ["Dettes", "TOTAL DETTES", 0, "SousTotal", "=PD1+PD2+PD3+PD4+PD5+PD6", "C", "PDT"],
    ["Total", "TOTAL PASSIF", 0, "Total", "=PCT+PL1+PL2+PTT+PDT", "C", "PAZ"],
  ];
  const CIMA_RES = [
    ["Produits techniques", "Primes émises nettes d'annulations", 0, "Ligne", "70;73", "C", "R1"],
    ["Produits techniques", "Commissions reçues des réassureurs", 0, "Ligne", "75", "C", "R2"],
    ["Produits techniques", "Produits des placements et produits financiers", 0, "Ligne", "77", "C", "R3"],
    ["Produits techniques", "Autres produits d'exploitation", 0, "Ligne", "71;74;76;78;79", "C", "R4"],
    ["Produits techniques", "TOTAL PRODUITS D'EXPLOITATION", 0, "SousTotal", "=R1+R2+R3+R4", "C", "RP"],
    ["Charges d'exploitation", "− Prestations et frais payés (nets de la part des réassureurs)", 0, "Ligne", "60", "-D", "C1"],
    ["Charges d'exploitation", "− Commissions versées", 0, "Ligne", "65", "-D", "C2"],
    ["Charges d'exploitation", "− Frais de personnel", 0, "Ligne", "61", "-D", "C3"],
    ["Charges d'exploitation", "− Impôts et taxes", 0, "Ligne", "62", "-D", "C4"],
    ["Charges d'exploitation", "− Services extérieurs, transports et frais de gestion", 0, "Ligne", "63;64;66;69", "-D", "C5"],
    ["Charges d'exploitation", "− Frais financiers", 0, "Ligne", "67", "-D", "C6"],
    ["Charges d'exploitation", "− Dotations aux amortissements et aux provisions", 0, "Ligne", "68", "-D", "C7"],
    ["Charges d'exploitation", "RÉSULTAT D'EXPLOITATION", 0, "SousTotal", "=RP+C1+C2+C3+C4+C5+C6+C7", "C", "RE"],
    ["Hors exploitation", "Profits hors exploitation", 0, "Ligne", "825;835;845;846", "C", "H1"],
    ["Hors exploitation", "− Pertes hors exploitation", 0, "Ligne", "820;830;840;841", "-D", "H2"],
    ["Hors exploitation", "− Impôt sur les bénéfices", 0, "Ligne", "85", "-D", "H3"],
    ["Résultat", "RÉSULTAT NET DE L'EXERCICE", 0, "Total", "=RE+H1+H2+H3", "C", "RN"],
  ];
  // microfinance (présentation simplifiée des états de la BCEAO pour les SFD)
  const SFD_ACTIF = [
    ["Actif", "Valeurs en caisse", 0, "Ligne", "10", "D", "SA1"],
    ["Actif", "Opérations avec les institutions financières", 0, "Ligne", "11;12;13;19;!199", "D+", "SA2", "199"],
    ["Actif", "Crédits aux membres, bénéficiaires ou clients", 0, "Ligne", "20;29;!299", "D", "SA3", "299"],
    ["Actif", "Titres de placement", 0, "Ligne", "30;!309", "D", "SA4", "309"],
    ["Actif", "Stocks et débiteurs divers", 0, "Ligne", "32;331", "D+", "SA5"],
    ["Actif", "Comptes transitoires, de régularisation et de liaison", 0, "Ligne", "37;381;39", "D+", "SA6"],
    ["Actif", "Immobilisations financières, dépôts et cautionnements", 0, "Ligne", "41;42", "D", "SA7"],
    ["Actif", "Immobilisations d'exploitation, hors exploitation et en cours", 0, "Ligne", "43;44;45;!449", "D", "SA8", "449"],
    ["Actif", "Crédit-bail, location-vente et créances en souffrance", 0, "Ligne", "46;47;49;!469;!499", "D", "SA9", "469;499"],
    ["Total", "TOTAL ACTIF", 0, "Total", "=SA1+SA2+SA3+SA4+SA5+SA6+SA7+SA8+SA9", "D", "SAZ"],
  ];
  const SFD_PASSIF = [
    ["Dettes", "Opérations avec les institutions financières", 0, "Ligne", "15;16;17;18", "C", "SP1"],
    ["Dettes", "Dépôts et emprunts des membres, bénéficiaires ou clients", 0, "Ligne", "25;27", "C", "SP2"],
    ["Dettes", "Créditeurs divers", 0, "Ligne", "332", "C+", "SP3"],
    ["Dettes", "Comptes transitoires et de régularisation", 0, "Ligne", "382;37", "C+", "SP4"],
    ["Dettes", "TOTAL DETTES", 0, "SousTotal", "=SP1+SP2+SP3+SP4", "C", "SPD"],
    ["Fonds propres", "Subventions, fonds affectés et fonds de crédit", 0, "Ligne", "50", "C", "SP5"],
    ["Fonds propres", "Provisions pour risques et charges, provisions réglementées", 0, "Ligne", "51;52", "C", "SP6"],
    ["Fonds propres", "Emprunts subordonnés et fonds pour risques financiers généraux", 0, "Ligne", "53;54", "C", "SP7"],
    ["Fonds propres", "Capital, fonds de dotation, primes et réserves", 0, "Ligne", "55;56;57", "C", "SP8"],
    ["Fonds propres", "Report à nouveau", 0, "Ligne", "58", "C", "SP9"],
    ["Fonds propres", "Résultat de l'exercice", 0, "Ligne", "59;@RESULTAT", "C", "SP10"],
    ["Fonds propres", "TOTAL FONDS PROPRES ET ASSIMILÉS", 0, "SousTotal", "=SP5+SP6+SP7+SP8+SP9+SP10", "C", "SPF"],
    ["Total", "TOTAL PASSIF", 0, "Total", "=SPD+SPF", "C", "SPZ"],
  ];
  const SFD_RES = [
    ["Produit financier net", "Produits d'exploitation financière", 0, "Ligne", "70", "C", "SR1"],
    ["Produit financier net", "− Charges d'exploitation financière", 0, "Ligne", "60", "-D", "SR2"],
    ["Produit financier net", "PRODUIT FINANCIER NET", 0, "SousTotal", "=SR1+SR2", "C", "SRA"],
    ["Exploitation", "Ventes, produits divers, production immobilisée et subventions", 0, "Ligne", "71;72;73;74", "C", "SR3"],
    ["Exploitation", "− Achats, services extérieurs et charges diverses", 0, "Ligne", "61;62", "-D", "SR4"],
    ["Exploitation", "− Impôts et taxes", 0, "Ligne", "63", "-D", "SR5"],
    ["Exploitation", "− Charges de personnel", 0, "Ligne", "64", "-D", "SR6"],
    ["Exploitation", "− Dotations aux amortissements, aux provisions et pertes sur créances (net des reprises)", 0, "Ligne", "65;66;75;76", "-D", "SR7"],
    ["Exploitation", "RÉSULTAT D'EXPLOITATION", 0, "SousTotal", "=SRA+SR3+SR4+SR5+SR6+SR7", "C", "SRB"],
    ["Exceptionnel", "Produits exceptionnels et profits antérieurs", 0, "Ligne", "77", "C", "SR8"],
    ["Exceptionnel", "− Charges exceptionnelles et pertes antérieures", 0, "Ligne", "67", "-D", "SR9"],
    ["Exceptionnel", "− Impôts sur les excédents", 0, "Ligne", "69", "-D", "SR10"],
    ["Résultat", "RÉSULTAT DE L'EXERCICE", 0, "Total", "=SRB+SR8+SR9+SR10", "C", "SRZ"],
  ];

  const SEED = root.SEED;
  if (SEED) {
    SEED.plans.CIMA = CIMA; SEED.plans.SFD = SFD;
    SEED.etats.push(...etats("CIMA", "BILAN_ACTIF", CIMA_ACTIF), ...etats("CIMA", "BILAN_PASSIF", CIMA_PASSIF), ...etats("CIMA", "RESULTAT", CIMA_RES),
      ...etats("SFD", "BILAN_ACTIF", SFD_ACTIF), ...etats("SFD", "BILAN_PASSIF", SFD_PASSIF), ...etats("SFD", "RESULTAT", SFD_RES));
  }

  // =====================================================================================================
  // 4. Raccordement au moteur : comptes de liaison (même ordre que E.LIAISON_NOMS), lettrage, affectation, TVA, impôts
  // =====================================================================================================
  if (E && E.ajouterReferentiel) {
    E.ajouterReferentiel("CIMA", {
      libelle: "CIMA (plan comptable des assurances)",
      liaison: ["412", "702", "435", "461", "635", "438", "561", "570", "610", "425", "421", "213", "681", "", "", "845", "840", "436", "436", "431", "614", "219",
        "642", "641", "850", "431", "676", "777", "881", "889", "121", "129", "111", "112", "118", "445", "436", "420", "476", "477", "686", "158", "835"],
      lettrage: { oui: ["40", "41", "42", "43", "44", "45", "46"], non: ["470", "471", "476", "477", "480", "481"] },
      affectation: { resB: ["881"], resP: ["889"], ranC: ["121"], ranD: ["129"], legale: ["111"], statut: ["112"], facult: ["118"], divid: ["445"], impot: ["436"], capital: ["101", "102"] },
      gestion: c => /^[67]/.test(c) || /^8[2-6]/.test(c),
      nature: c => c[0] === "7" || /^8[2-6][5-9]/.test(c) ? "P" : c[0] === "6" || /^8[2-6]/.test(c) ? "C" : "",
      familles: { ca: ["70", "73"], achats: ["635"], services: ["63", "64", "65", "66"], perso: ["61"], dot: ["68", "830"], rep: ["779", "835"], vnc: ["840"], ces: ["845"], tvaV: ["435"], tvaA: ["438"],
        stock: [], clients: ["41"], fourn: ["46"], tiers: ["40", "41", "42", "43", "44", "45", "46", "47", "48"], depr: ["19", "499"], cp: ["10", "11", "12", "13", "14", "15"], treso: ["56", "57"] },
      change: ["676", "777", "476", "477", "686", "158", "835"],
      tva: { coll: /^435/, ded: /^438/, immo: /^4389/, ca: /^70/, payer: "435", credit: "438", retenue: "436", lColl: "435", lImmo: "438" },
      impots: { patente: "620", foncier: "620", vehicule: "621", autre: "621", is: "850", detteIS: "431", dette: "438", local: "438" },
      rx: { ca: /^70/, is: /^85/ },
      recettes: [["Primes encaissées (non-vie)", "702"], ["Primes encaissées (vie)", "701"], ["Commissions des réassureurs", "752"], ["Produits financiers", "776"]],
      operations: {
        achats: ["635", "635", "635", "642", "641", "641", "630", "631", "631", "634", "632", "610", "621", "850", "663", "660", "633", "636", "634", "638"],
        immobilisations: ["217", "211", "211", "212", "216", "216", "213", "213", "213", "213", "213", "213", "214", "215", "215", "216", "216", "216", "216", "220"],
      },
    });
    E.ajouterReferentiel("SFD", {
      libelle: "SFD (référentiel comptable des systèmes financiers décentralisés de l'UMOA)",
      liaison: ["3313", "708", "33221", "3321", "611", "3312", "114", "101", "641", "3323", "3324", "4423", "661", "321", "612", "771", "671", "3322", "3322", "3312", "642", "449",
        "6215", "6222", "691", "3322", "606", "706", "591", "592", "581", "589", "5521", "5522", "5523", "3325", "3322", "3311", "374", "374", "664", "511", "769"],
      lettrage: { oui: ["20", "25", "27", "29", "331", "332"], non: [] },
      affectation: { resB: ["591"], resP: ["592"], ranC: ["581"], ranD: ["589"], legale: ["5521"], statut: ["5522"], facult: ["5523"], divid: ["3325"], impot: ["3322"], capital: ["571"] },
      gestion: c => /^[67]/.test(c),
      nature: c => c[0] === "7" ? "P" : c[0] === "6" ? "C" : "",
      familles: { ca: ["70"], achats: ["61"], services: ["62"], perso: ["64"], dot: ["65", "66"], rep: ["75", "76"], vnc: ["671"], ces: ["771"], tvaV: ["33221"], tvaA: ["3312"],
        stock: ["32"], clients: ["20", "29"], fourn: ["3321"], tiers: ["33"], depr: ["199", "299", "309", "499"], cp: ["50", "51", "52", "53", "54", "55", "56", "57", "58"], treso: ["10", "11"] },
      change: ["606", "706", "374", "374", "664", "511", "769"],
      tva: { coll: /^33221/, ded: /^3312/, immo: /^33129/, ca: /^70/, payer: "33221", credit: "3312", retenue: "3322", lColl: "33221", lImmo: "3312" },
      impots: { patente: "631", foncier: "631", vehicule: "632", autre: "632", is: "691", detteIS: "3322", dette: "3322", local: "3322" },
      rx: { ca: /^70/, is: /^69/ },
      recettes: [["Intérêts sur crédits aux membres", "7021"], ["Commissions et frais de dossier", "7022"], ["Cotisations et droits d'adhésion", "722"], ["Autres produits", "729"]],
      operations: {
        achats: ["611", "611", "611", "6215", "6222", "6222", "6211", "6213", "6213", "6214", "6212", "641", "632", "691", "608", "6223", "6221", "6224", "6214", "643"],
        immobilisations: ["441", "4421", "4421", "4422", "4426", "4426", "4423", "4423", "4423", "4423", "4424", "4423", "4423", "4425", "4425", "4426", "4426", "4426", "4426", "432"],
      },
    });
  }

  // =====================================================================================================
  // 5. Formes juridiques
  //    fj : code de la DGI (liasse, fiche R2) ; is : passible de l'IS de plein droit (CGI art. 2) ; nl : but non lucratif
  // =====================================================================================================
  const FORMES = [
    { id: "ENTREPRENANT", l: "Entreprenant (statut OHADA)", g: "Personne physique", fj: "09", is: false, pp: true, d: "Petit entrepreneur déclaré au RCCM, chiffre d'affaires modeste ; comptabilité de trésorerie possible (AUDCG, livre I)." },
    { id: "EI", l: "Entreprise individuelle (commerçant)", g: "Personne physique", fj: "09", is: false, pp: true, d: "Commerçant personne physique immatriculé au RCCM ; l'exploitant répond des dettes sur ses biens." },
    { id: "SARL", l: "SARL (société à responsabilité limitée)", g: "Société commerciale", fj: "03", is: true, d: "Au moins un associé ; responsabilité limitée aux apports (AUSCGIE)." },
    { id: "SARLU", l: "SARLU (SARL à associé unique)", g: "Société commerciale", fj: "03", is: true, d: "SARL constituée par une seule personne." },
    { id: "SA", l: "SA (société anonyme)", g: "Société commerciale", fj: "01", is: true, d: "Capital minimum de 10 000 000 F ; conseil d'administration ou administrateur général ; commissaire aux comptes obligatoire." },
    { id: "SAU", l: "SA unipersonnelle", g: "Société commerciale", fj: "01", is: true, d: "Société anonyme à actionnaire unique." },
    { id: "SAPP", l: "SA à participation publique", g: "Société commerciale", fj: "00", is: true, d: "Société anonyme dont l'État ou une personne publique détient une part du capital." },
    { id: "SAS", l: "SAS (société par actions simplifiée)", g: "Société commerciale", fj: "02", is: true, d: "Organisation libre fixée par les statuts ; capital librement fixé (AUSCGIE révisé de 2014)." },
    { id: "SASU", l: "SASU (SAS à associé unique)", g: "Société commerciale", fj: "02", is: true, d: "SAS constituée par un seul associé." },
    { id: "SNC", l: "SNC (société en nom collectif)", g: "Société commerciale", fj: "05", is: false, d: "Associés commerçants, responsables indéfiniment et solidairement ; option possible pour l'IS (CGI)." },
    { id: "SCS", l: "SCS (société en commandite simple)", g: "Société commerciale", fj: "04", is: true, d: "Commandités responsables indéfiniment, commanditaires limités à leurs apports." },
    { id: "SP", l: "Société en participation", g: "Société commerciale", fj: "06", is: false, d: "Société non immatriculée, sans personnalité morale." },
    { id: "GIE", l: "GIE (groupement d'intérêt économique)", g: "Groupement", fj: "07", is: false, d: "Groupement d'entreprises pour faciliter leur activité ; option possible pour l'IS." },
    { id: "SCOOPS", l: "Société coopérative simplifiée (SCOOPS)", g: "Coopérative", fj: "09", is: true, coop: true, d: "Coopérative à comité de gestion, peu de membres (Acte uniforme du 15 décembre 2010)." },
    { id: "COOPCA", l: "Coopérative avec conseil d'administration (COOP-CA)", g: "Coopérative", fj: "09", is: true, coop: true, d: "Coopérative de plus grande taille, dirigée par un conseil d'administration." },
    { id: "MUTUELLE", l: "Mutuelle ou institution mutualiste", g: "Coopérative", fj: "09", is: false, coop: true, d: "Mutuelle d'épargne et de crédit, mutuelle de santé, société de secours mutuels." },
    { id: "ASSOCIATION", l: "Association", g: "But non lucratif", fj: "08", is: false, nl: true, d: "Groupement de personnes sans partage de bénéfices (loi de 1901 applicable au Bénin)." },
    { id: "ONG", l: "ONG (organisation non gouvernementale)", g: "But non lucratif", fj: "08", is: false, nl: true, d: "Association reconnue comme ONG par l'administration." },
    { id: "FONDATION", l: "Fondation", g: "But non lucratif", fj: "08", is: false, nl: true, d: "Patrimoine affecté à une œuvre d'intérêt général." },
    { id: "PROJET", l: "Projet de développement", g: "But non lucratif", fj: "09", is: false, nl: true, d: "Projet ou programme financé par un ou plusieurs bailleurs." },
    { id: "SCIVILE", l: "Société civile (SCI, SCP…)", g: "Autre", fj: "09", is: false, d: "Société civile immobilière ou professionnelle ; option possible pour l'IS." },
    { id: "SUCCURSALE", l: "Succursale d'une société étrangère", g: "Autre", fj: "09", is: true, d: "Établissement sans personnalité morale distincte de la société mère." },
    { id: "EPIC", l: "Établissement ou entreprise publique", g: "Autre", fj: "09", is: true, d: "Établissement public industriel ou commercial, société d'État." },
    { id: "AUTRE", l: "Autre forme", g: "Autre", fj: "09", is: true, d: "" },
  ];

  // =====================================================================================================
  // 6. Secteurs d'activité
  //    ref : référentiel conseillé ; comptes : subdivisions proposées [compte, intitulé] (créées si le compte parent existe) ;
  //    journaux : [code, intitulé, type] ; sections : analytique [code, intitulé] ; fiscal : réglages proposés (Bénin) ;
  //    tva / is : explication avec l'article ; points : conseils pour la tenue
  // =====================================================================================================
  const S_ = (o) => o;
  const SECTEURS = [
    S_({ id: "commerce", l: "Commerce (achat-revente, boutique, distribution)", g: "Entreprises", ref: "SYSCOHADA", modules: ["stocks", "facturation"],
      comptes: [["70111", "Ventes au comptant (caisse)"], ["70112", "Ventes à crédit"], ["60111", "Achats de marchandises auprès des fournisseurs locaux"], ["60121", "Achats de marchandises importées"]],
      journaux: [["VC", "Ventes au comptant (caisse)", "Ventes"]],
      tva: "TVA 18 % sur les ventes ; TVA des achats récupérable si l'entreprise est au régime réel.",
      is: "IS 30 % (CGI art. 46) ; impôt minimum 1 % des produits encaissables (art. 47).",
      points: ["Inventaire des stocks obligatoire à la clôture (variation de stock 6031).", "Petite entreprise : le Système minimal de trésorerie est possible sous les seuils de l'AUDCIF (art. 13)."] }),
    S_({ id: "industrie", l: "Industrie et transformation (usine, agro-industrie)", g: "Entreprises", ref: "SYSCOHADA", modules: ["stocks", "analytique", "immobilisations"], fiscal: { tauxIS: 25 },
      comptes: [["60211", "Achats de matières premières locales"], ["60221", "Achats de matières premières importées"], ["70211", "Ventes de produits finis sur le marché local"], ["70221", "Ventes de produits finis à l'exportation"]],
      journaux: [["PR", "Production et sorties de stock", "Opérations diverses"]],
      sections: [["PROD", "Production"], ["COMM", "Commercial"], ["ADM", "Administration"]],
      tva: "TVA 18 % ; exportations exonérées avec droit à déduction (CGI art. 230).",
      is: "IS 25 % pour les activités industrielles hors industries extractives (CGI art. 46).",
      points: ["Suivez le coût de production par atelier avec l'analytique.", "Les stocks de matières, d'en-cours et de produits finis sont inventoriés à la clôture."] }),
    S_({ id: "artisanat", l: "Artisanat et petite production", g: "Entreprises", ref: "SYSCOHADA", modules: ["stocks"],
      comptes: [["70611", "Travaux et réparations facturés"], ["70211", "Ventes d'articles fabriqués"]],
      tva: "TVA 18 % au régime réel ; hors TVA sous le seuil d'assujettissement (CGI art. 228 et 229-1).",
      is: "IS 30 % (société) ou impôt sur le revenu (exploitant individuel) ; TPS possible pour les petits contribuables.",
      points: ["Sous les seuils de l'AUDCIF (art. 13), la comptabilité de trésorerie (SMT) suffit."] }),
    S_({ id: "services", l: "Services (conseil, informatique, nettoyage, sécurité…)", g: "Entreprises", ref: "SYSCOHADA", modules: ["facturation"],
      comptes: [["70611", "Prestations de services"], ["70612", "Maintenance et assistance"], ["70613", "Formations facturées"]],
      tva: "TVA 18 % sur les prestations.",
      is: "IS 30 % (CGI art. 46) ; vos clients au régime réel retiennent l'AIB de 3 % sur vos factures.",
      points: ["Les prestations en cours à la clôture se comptabilisent en 35 (services en cours) ou 4181 (factures à établir)."] }),
    S_({ id: "btp", l: "BTP et construction", g: "Entreprises", ref: "SYSCOHADA", modules: ["analytique", "immobilisations", "facturation"], fiscal: { activiteMinimum: "btp" },
      comptes: [["70511", "Travaux facturés : marchés publics"], ["70512", "Travaux facturés : marchés privés"], ["41111", "Maîtres d'ouvrage publics"], ["41112", "Maîtres d'ouvrage privés"], ["41113", "Retenues de garantie sur marchés"], ["6211", "Sous-traitance de travaux"]],
      journaux: [["ST", "Situations de travaux", "Ventes"]],
      sections: [["CH01", "Chantier 1"], ["SIEGE", "Siège et frais généraux"]],
      tva: "TVA 18 % ; sur les marchés publics, l'État retient 40 % de la TVA à la source (CGI art. 263).",
      is: "IS 30 % ; impôt minimum de 3 % pour le BTP (CGI art. 47) ; AIB de 1 % retenu par les clients sur les travaux.",
      points: ["Créez une section analytique par chantier pour suivre la marge.", "Travaux en cours à la clôture : compte 342 (méthode de l'avancement pour les contrats pluriannuels)."] }),
    S_({ id: "agricole", l: "Agriculture, élevage et pêche", g: "Entreprises", ref: "SYSCOHADA", modules: ["stocks", "analytique", "immobilisations"], fiscal: { assujettiTVA: false },
      comptes: [["70211", "Ventes de récoltes (produits végétaux)"], ["70212", "Ventes d'animaux et de produits animaux"], ["70213", "Ventes des produits de la pêche"], ["60211", "Semences et plants"], ["60212", "Engrais et produits phytosanitaires"], ["60213", "Aliments du bétail"], ["60214", "Produits vétérinaires"], ["60581", "Travaux agricoles réalisés par des tiers"]],
      journaux: [["RC", "Récoltes et ventes de produits", "Ventes"]],
      sections: [["CAMP", "Campagne en cours"], ["ELEV", "Élevage"], ["CULT", "Cultures"]],
      tva: "Activités agricoles et produits alimentaires non transformés exonérés de TVA (CGI art. 229-2 b et 229-16) : la TVA des achats n'est pas récupérable.",
      is: "IS 30 % pour une société ; coopératives agricoles exonérées d'IS (CGI art. 4-4).",
      points: ["Les animaux reproducteurs et les plantations sont des actifs biologiques (compte 246) amortis.", "Le bétail destiné à la vente et les récoltes en stock sont inventoriés à la clôture.", "Suivez chaque campagne ou parcelle avec l'analytique."] }),
    S_({ id: "sante", l: "Centre de santé, clinique, cabinet médical, laboratoire", g: "Santé et éducation", ref: "SYSCOHADA", modules: ["stocks", "analytique", "facturation"], fiscal: { assujettiTVA: false },
      comptes: [["70611", "Consultations"], ["70612", "Soins et actes infirmiers"], ["70613", "Hospitalisation"], ["70614", "Analyses de laboratoire"], ["70615", "Imagerie médicale"], ["70616", "Chirurgie et maternité"], ["70617", "Transport des malades (ambulance)"], ["70111", "Ventes de médicaments (pharmacie interne)"],
        ["60111", "Achats de médicaments"], ["60411", "Consommables médicaux (gants, seringues, pansements)"], ["60412", "Réactifs de laboratoire"], ["60413", "Films et produits d'imagerie"], ["60414", "Oxygène et gaz médicaux"], ["63241", "Honoraires des médecins vacataires"],
        ["41111", "Patients"], ["41112", "Assurances et mutuelles (tiers payant)"], ["41113", "Employeurs et organismes conventionnés"]],
      journaux: [["CS", "Recettes des soins (caisse)", "Ventes"], ["TP", "Factures du tiers payant", "Ventes"]],
      sections: [["CONS", "Consultations"], ["LABO", "Laboratoire"], ["IMAG", "Imagerie"], ["HOSP", "Hospitalisation"], ["MATER", "Maternité"], ["PHAR", "Pharmacie"]],
      tva: "Consultations, soins, hospitalisation et transport des malades exonérés de TVA (CGI art. 229-4) ; médicaments et produits médicaux exonérés (art. 229-2 a) : la TVA des achats n'est pas récupérable.",
      is: "IS 30 % (clinique privée en société) ; association ou centre confessionnel sans but lucratif : exonération d'IS possible (CGI art. 4-9).",
      points: ["Séparez la part du patient et celle de l'assurance : 41111 pour le patient, 41112 pour la facture au tiers payant.", "Le stock de médicaments et de consommables est inventorié à la clôture.", "L'analytique par service montre le résultat de chaque activité."] }),
    S_({ id: "pharmacie", l: "Pharmacie, dépôt pharmaceutique, grossiste répartiteur", g: "Santé et éducation", ref: "SYSCOHADA", modules: ["stocks", "facturation"],
      comptes: [["60111", "Achats de médicaments"], ["60112", "Achats de parapharmacie et produits de beauté"], ["70111", "Ventes de médicaments"], ["70112", "Ventes de parapharmacie et produits de beauté"], ["41111", "Clients au comptoir"], ["41112", "Assurances et mutuelles (tiers payant)"]],
      journaux: [["VC", "Ventes au comptoir (caisse)", "Ventes"], ["TP", "Factures du tiers payant", "Ventes"]],
      tva: "Médicaments exonérés de TVA (CGI art. 229-2 a) ; parapharmacie et produits de beauté taxables à 18 % : activité mixte, TVA des achats déductible au prorata.",
      is: "IS 30 % (société) ou impôt sur le revenu (pharmacien exploitant).",
      points: ["Gestion du stock indispensable : dates de péremption et inventaire de clôture.", "Distinguez les ventes exonérées (médicaments) des ventes taxables (parapharmacie) dans les articles."] }),
    S_({ id: "enseignement", l: "École privée, université, centre de formation", g: "Santé et éducation", ref: "SYSCOHADA", modules: ["analytique", "facturation"], fiscal: { tauxIS: 25, assujettiTVA: false },
      comptes: [["70611", "Frais de scolarité"], ["70612", "Frais d'inscription et de réinscription"], ["70613", "Frais d'examens et de dossiers"], ["70614", "Cantine et transport scolaire"], ["70111", "Ventes d'uniformes, de livres et de fournitures"], ["41111", "Élèves, étudiants et parents"], ["41112", "Bourses et prises en charge"], ["41911", "Frais de scolarité perçus d'avance"]],
      journaux: [["SC", "Scolarités encaissées", "Ventes"]],
      sections: [["MAT", "Maternelle"], ["PRIM", "Primaire"], ["SEC", "Secondaire"], ["SUP", "Supérieur et formation"]],
      tva: "Enseignement scolaire, universitaire, technique et professionnel exonéré de TVA (CGI art. 229-3) ; les ventes d'uniformes et de fournitures restent taxables.",
      is: "IS 25 % pour les écoles privées (CGI art. 46).",
      points: ["Les scolarités de l'année encaissées avant la rentrée vont en 41911 (produits perçus d'avance), puis en produits au fil de l'année scolaire.", "L'exercice comptable peut suivre l'année civile ; rattachez chaque mois de scolarité à sa période."] }),
    S_({ id: "hotel", l: "Hôtellerie, restauration, bar et événementiel", g: "Services aux personnes", ref: "SYSCOHADA", modules: ["stocks", "analytique", "facturation"],
      comptes: [["70611", "Hébergement (nuitées)"], ["70612", "Restauration"], ["70613", "Bar et boissons"], ["70614", "Location de salles et événements"], ["60111", "Achats de boissons"], ["60211", "Achats de denrées alimentaires"]],
      journaux: [["VC", "Recettes de caisse (restaurant, bar)", "Ventes"]],
      sections: [["HEB", "Hébergement"], ["REST", "Restaurant"], ["BAR", "Bar"], ["SALLE", "Salles et événements"]],
      tva: "TVA 18 % sur l'hébergement, la restauration et les boissons.",
      is: "IS 30 % (CGI art. 46).",
      points: ["Les boissons alcoolisées supportent une taxe spécifique (CGI art. 277) à l'achat.", "Inventaire des boissons et denrées en fin de mois conseillé."] }),
    S_({ id: "transport", l: "Transport et logistique", g: "Services aux personnes", ref: "SYSCOHADA", modules: ["analytique", "immobilisations", "facturation"],
      comptes: [["70611", "Transport de voyageurs"], ["70612", "Transport de marchandises"], ["70613", "Location de véhicules"], ["70614", "Transit et logistique"], ["60421", "Carburant et lubrifiants des véhicules"], ["62421", "Entretien et réparation des véhicules"]],
      journaux: [["RT", "Recettes de transport", "Ventes"]],
      sections: [["VEH1", "Véhicule 1"], ["LIGNE1", "Ligne 1"]],
      tva: "Transport public de voyageurs exonéré de TVA (CGI art. 229-11) ; transport de marchandises taxable à 18 % : activité mixte si vous faites les deux.",
      is: "IS 30 % (CGI art. 46) ; taxe sur les véhicules à moteur (TVM) chaque année.",
      points: ["Une section analytique par véhicule ou par ligne montre la rentabilité de chacun.", "Les véhicules sont amortis (compte 2451) ; tenez le registre des immobilisations."] }),
    S_({ id: "immobilier", l: "Immobilier (location, promotion, agence)", g: "Services aux personnes", ref: "SYSCOHADA", modules: ["immobilisations", "facturation"],
      comptes: [["70731", "Loyers d'habitation"], ["70732", "Loyers commerciaux et professionnels"], ["70733", "Charges refacturées aux locataires"], ["70211", "Ventes de logements et de terrains"], ["70721", "Commissions d'agence"], ["41111", "Locataires"], ["16511", "Dépôts de garantie reçus des locataires"]],
      journaux: [["LO", "Loyers", "Ventes"]],
      sections: [["IMM1", "Immeuble 1"]],
      tva: "Location d'immeubles nus à usage d'habitation exonérée de TVA (CGI art. 229-14) ; ventes d'immeubles soumises à l'enregistrement (art. 229-13) ; locations commerciales et meublées taxables.",
      is: "IS 30 % ; impôt minimum de 10 % pour une société à prépondérance immobilière (CGI art. 47) : réglez-le dans Fiscalité si c'est votre cas.",
      points: ["Les loyers versés par des locataires au régime réel peuvent faire l'objet d'une retenue à la source.", "Les dépôts de garantie reçus se remboursent : compte 1651, jamais en produits."] }),
    S_({ id: "edition", l: "Édition, presse, librairie et médias", g: "Services aux personnes", ref: "SYSCOHADA", modules: ["stocks", "facturation"],
      comptes: [["70111", "Ventes de livres"], ["70112", "Ventes de journaux et périodiques"], ["70611", "Recettes publicitaires et annonces"]],
      tva: "Livres et journaux exonérés de TVA (CGI art. 229-5 et 229-6) ; publicité, annonces et communiqués taxables à 18 % : activité mixte.",
      is: "IS 30 % (CGI art. 46).",
      points: ["Séparez les ventes exonérées et les recettes publicitaires taxables pour la déclaration de TVA."] }),
    S_({ id: "energie", l: "Énergie, hydrocarbures, mines et carrières", g: "Entreprises", ref: "SYSCOHADA", modules: ["stocks", "immobilisations"],
      comptes: [["70111", "Ventes de carburants"], ["70112", "Ventes de lubrifiants et de gaz"], ["70211", "Ventes de produits extraits"], ["70212", "Ventes d'énergie"]],
      tva: "TVA 18 % ; gaz à usage domestique et panneaux solaires exonérés (CGI art. 229-17 et 229-18).",
      is: "IS 30 % ; pour une convention minière ou pétrolière, le taux fixé par la convention (CGI art. 46-2).",
      points: ["Les stations-service suivent le stock de carburant par cuve (jaugeage).", "Les frais de recherche et de développement de gisement suivent les règles de l'AUDCIF."] }),
    S_({ id: "cooperative", l: "Coopérative (agricole, artisanale, de consommation)", g: "Économie sociale", ref: "SYSCOHADA", modules: ["stocks"], formes: ["SCOOPS", "COOPCA"],
      comptes: [["10131", "Parts sociales libérées des coopérateurs"], ["46211", "Coopérateurs, comptes courants"], ["4651", "Coopérateurs, ristournes à payer"], ["70611", "Services rendus aux coopérateurs"]],
      tva: "Selon l'activité : produits agricoles exonérés (CGI art. 229-16) ; services rendus aux adhérents au prix de revient exonérés (art. 229-9).",
      is: "Coopératives de consommation et coopératives agricoles exonérées d'IS (CGI art. 4-1 et 4-4) ; les autres coopératives sont soumises à l'IS.",
      points: ["Le capital d'une coopérative est variable : suivez les parts de chaque coopérateur.", "Les ristournes votées par l'assemblée générale se comptabilisent en 4651 avant leur paiement."] }),
    S_({ id: "ong", l: "ONG, association, fondation, mutuelle de santé", g: "Économie sociale", ref: "SYCEBNL", modules: ["projets", "analytique"], formes: ["ASSOCIATION", "ONG", "FONDATION", "MUTUELLE"], fiscal: { assujettiTVA: false, exonerationIS: true, baseExoneration: "CGI art. 4-9 (associations sans but lucratif à gestion désintéressée)" },
      tva: "Services rendus bénévolement ou au prix de revient exonérés de TVA (CGI art. 229-8).",
      is: "Exonération d'IS si la gestion est désintéressée (CGI art. 4-9) ; rapport d'activité moral et financier à déposer avant le 30 avril.",
      points: ["Le SYCEBNL est le référentiel des entités à but non lucratif : fonds dédiés, ressources des bailleurs, emplois.", "Créez un projet par financement dans Projets et bailleurs pour suivre les fonds reçus et dépensés."] }),
    S_({ id: "projet", l: "Projet de développement (financement de bailleurs)", g: "Économie sociale", ref: "SYCEBNL", modules: ["projets", "analytique"], formes: ["PROJET"], fiscal: { assujettiTVA: false },
      tva: "Selon la convention de financement : exonération ou prise en charge de la TVA par l'État ; à défaut, la TVA des achats n'est pas récupérable.",
      is: "Pas d'impôt sur les sociétés sans activité lucrative (organismes sans but lucratif à gestion désintéressée : CGI art. 4-9).",
      points: ["Chaque bailleur et chaque composante se suivent dans Projets et bailleurs et l'analytique.", "Les dépenses éligibles se justifient par les demandes de remboursement de fonds (DRF)."] }),
    S_({ id: "assurance", l: "Compagnie d'assurance ou de réassurance", g: "Finance", ref: "CIMA", modules: [], fiscal: { assujettiTVA: false, etablissementFinancier: true },
      taxes: [["TAFA10", "TAFA 10 % (assurances : cas général)", 0.1], ["TAFA20", "TAFA 20 % (assurances contre l'incendie)", 0.2], ["TAFA5", "TAFA 5 % (assurances de transport)", 0.05]],
      journaux: [["PR", "Primes émises", "Ventes"], ["SI", "Sinistres et prestations", "Achats"], ["RE", "Réassurance", "Opérations diverses"]],
      tva: "Opérations d'assurance hors TVA (CGI art. 229-12) : elles supportent la taxe sur les activités financières et assurances, 10 % en général, 20 % pour l'incendie, 5 % pour le transport (art. 269) ; assurances vie et maladie exonérées de TAFA (art. 265-10).",
      is: "IS 30 % ; sociétés d'assurance mutuelles agricoles exonérées (CGI art. 4-4).",
      points: ["Le plan comptable des assurances du Code CIMA s'applique (classes 1 à 8 et 0) : provisions techniques en classe 3.", "Les états réglementaires CIMA (C1 à C11) se préparent à partir de la balance : NexaCompta fournit le bilan et le compte de résultat."] }),
    S_({ id: "microfinance", l: "Microfinance (SFD, mutuelle d'épargne et de crédit)", g: "Finance", ref: "SFD", modules: [], formes: ["MUTUELLE", "SA", "ASSOCIATION"], fiscal: { assujettiTVA: false, etablissementFinancier: true },
      journaux: [["CR", "Décaissements et remboursements de crédits", "Opérations diverses"], ["EP", "Dépôts et retraits d'épargne", "Opérations diverses"]],
      tva: "Collecte de l'épargne et distribution du crédit par un SFD exonérées de la TAFA (CGI art. 265-8).",
      is: "Institutions mutualistes ou coopératives d'épargne et de crédit (loi n° 2012-14) exonérées d'IS pour la collecte et le crédit (CGI art. 4-3).",
      points: ["Le référentiel comptable spécifique des SFD de l'UMOA (BCEAO) s'applique : crédits aux membres en classe 2, fonds propres en classe 5.", "Classez les crédits impayés en créances en souffrance (29) et provisionnez-les selon l'instruction de la BCEAO."] }),
    S_({ id: "autre", l: "Autre activité", g: "Autre", ref: "SYSCOHADA", modules: [],
      tva: "TVA 18 % au régime réel, sauf exonération prévue par le CGI (art. 229).", is: "IS 30 % (CGI art. 46).", points: [] }),
  ];
  // l'exonération de l'IS demande un texte (règle CGI-IS-001) : elle n'est proposée qu'avec son article
  for (const s of SECTEURS) if (s.fiscal && s.fiscal.exonerationIS && !s.fiscal.baseExoneration) delete s.fiscal.exonerationIS;

  // =====================================================================================================
  // 7. Application à un dossier
  // =====================================================================================================
  const T = {
    FORMES, SECTEURS,
    forme: id => FORMES.find(f => f.id === id) || null,
    secteur: id => SECTEURS.find(s => s.id === id) || null,
    libRef: ref => ({ SYSCOHADA: "SYSCOHADA révisé", SYCEBNL: "SYCEBNL (entités à but non lucratif)", SMT: "Système minimal de trésorerie", CIMA: "Plan comptable des assurances (Code CIMA)", SFD: "Référentiel des SFD de l'UMOA (BCEAO)" })[ref] || ref,
  };
  // référentiel retenu : choix explicite, sinon celui du secteur, sinon celui du pays
  T.referentiel = (p, refPays) => {
    if (p.ref) return p.ref;
    const s = T.secteur(p.secteur), f = T.forme(p.forme);
    if (s && s.ref && (s.ref === "SYSCOHADA" || (root.SEED && root.SEED.plans[s.ref]))) {
      if (s.ref === "SYSCOHADA" && f && f.nl) return "SYCEBNL";
      return s.ref === "SYSCOHADA" ? (refPays || "SYSCOHADA") : s.ref;
    }
    if (f && f.nl) return "SYCEBNL";
    return refPays || "SYSCOHADA";
  };
  // le compte parent connu le plus long (le plan n'a pas toujours tous les niveaux)
  const parent = (plan, c) => { for (let i = c.length - 1; i >= 2; i--) if (plan[c.slice(0, i)] && !plan[c.slice(0, i)]._del) return plan[c.slice(0, i)]; return null; };
  // ce que le secteur ajoute au dossier, sans rien enregistrer : comptes, journaux, sections, taxes, réglages fiscaux
  T.ajouts = (D, sid, fid) => {
    const s = T.secteur(sid), f = T.forme(fid); const out = { comptes: [], journaux: [], sections: [], taxes: [], fiscal: {} };
    if (!s) return out;
    const sy = ["SYSCOHADA", "SMT", "SYCEBNL"].includes(D.ref || "SYSCOHADA");
    if (sy) for (const [c, lib] of s.comptes || []) { if (D.plan && D.plan[c] && !D.plan[c]._del) continue; const p = parent(D.plan || {}, c); if (!p) continue;
      out.comptes.push({ id: c, lib, classe: +c[0], sens: p.sens, lettrable: !!p.lettrable, perso: true }); }
    for (const [code, lib, type] of s.journaux || []) { if (D.journaux && Object.values(D.journaux).some(j => j && !j._del && (j.id === code || j.code === code))) continue; out.journaux.push({ id: code, code, lib, type, compte: "", actif: true }); }
    for (const [id, lib] of s.sections || []) { if (D.sections && D.sections[id] && !D.sections[id]._del) continue; out.sections.push({ id, lib, axe: "Activité", actif: true }); }
    if (D.pays === "BJ") for (const [code, lib, taux] of s.taxes || []) { if (D.taxes && D.taxes[code]) continue;
      out.taxes.push({ id: code, code, lib, taux, type: "TAFA", sens: "Collectée", compte: E && E.liaison ? E.liaison(D, 3) : "", statut: "Actif", verif: "VERIFIE_CGI", source: "CGI Bénin 2026, art. 264 à 271 (taxe sur les activités financières et assurances)" }); }
    if (D.pays === "BJ") {
      Object.assign(out.fiscal, s.fiscal || {});
      // mutuelles et coopératives d'épargne et de crédit : exonération d'IS pour la collecte et le crédit (CGI art. 4-3)
      if (s.id === "microfinance" && f && f.id === "MUTUELLE") Object.assign(out.fiscal, { exonerationIS: true, baseExoneration: "CGI art. 4-3 (institutions mutualistes ou coopératives d'épargne et de crédit)" });
      if (s.id === "agricole" && f && f.coop) Object.assign(out.fiscal, { exonerationIS: true, baseExoneration: "CGI art. 4-4 (sociétés coopératives agricoles)" });
    }
    return out;
  };
  // dossier en cours de création (avant le premier enregistrement) : écrit directement dans l'objet
  T.preparer = (d, p) => {
    const s = T.secteur(p.secteur), f = T.forme(p.forme);
    d.secteur = s ? s.id : ""; d.formeCode = f ? f.id : ""; d.forme = f ? f.l : (p.formeTexte || d.forme || "");
    if (s && s.id === "projet") d.typeEntite = "Projet de développement";
    const a = T.ajouts(d, d.secteur, d.formeCode);
    for (const c of a.comptes) d.plan[c.id] = c;
    for (const j of a.journaux) d.journaux[j.id] = { ...j, _u: Date.now() };
    d.sections = d.sections || {}; for (const x of a.sections) d.sections[x.id] = { ...x, _u: Date.now() };
    for (const t of a.taxes) d.taxes[t.id] = t;
    if (Object.keys(a.fiscal).length) d.fiscal = { ...(d.fiscal || {}), ...a.fiscal };
    return a;
  };
  // dossier existant : enregistre par le magasin (synchronisé, journal des opérations), sans changer le référentiel
  T.appliquer = (S, D, sid, fid) => {
    const s = T.secteur(sid), f = T.forme(fid); const a = T.ajouts(D, sid, fid);
    for (const c of a.comptes) S.put("plan", c, { silent: true });
    for (const j of a.journaux) S.put("journaux", j, { silent: true });
    for (const x of a.sections) S.put("sections", x, { silent: true });
    for (const t of a.taxes) S.put("taxes", t, { silent: true });
    const meta = { secteur: s ? s.id : "", formeCode: f ? f.id : "" };
    if (f) meta.forme = f.l;
    if (Object.keys(a.fiscal).length) meta.fiscal = { ...(D.fiscal || {}), ...a.fiscal };
    S.setMeta(meta);
    return a;
  };
  // résumé lisible des conséquences d'un choix (assistant de création, page Société)
  T.resume = (sid, fid, refChoisi, pays) => {
    const s = T.secteur(sid), f = T.forme(fid); if (!s && !f) return "";
    const ref = refChoisi || T.referentiel({ secteur: sid, forme: fid }, "SYSCOHADA");
    const li = []; const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    li.push(`<b>Référentiel :</b> ${esc(T.libRef(ref))}`);
    if (f && f.d) li.push(`<b>${esc(f.l)} :</b> ${esc(f.d)}`);
    if (s && pays === "BJ") { li.push(`<b>TVA :</b> ${esc(s.tva)}`); li.push(`<b>Impôt sur le résultat :</b> ${esc(s.is)}`); }
    if (s) { const n = (s.comptes || []).length, j = (s.journaux || []).length, x = (s.sections || []).length;
      const aj = [n && n + " compte(s) de détail", j && j + " journal(aux)", x && x + " section(s) analytique(s)", pays === "BJ" && (s.taxes || []).length && (s.taxes.length + " taux de TAFA")].filter(Boolean);
      if (aj.length) li.push(`<b>Ajouté au dossier :</b> ${esc(aj.join(", "))}`);
      for (const p of s.points || []) li.push(esc(p)); }
    if (f && s && s.formes && !s.formes.includes(f.id) && f.nl !== (s.ref === "SYCEBNL")) li.push(`<span style="color:#b45309">La forme ${esc(f.l)} est inhabituelle pour ce secteur : vérifiez votre choix.</span>`);
    return `<ul class="secteur-res">${li.map(x => `<li>${x}</li>`).join("")}</ul>`;
  };
  T.options = () => {
    const grp = (L) => { const o = []; let g = null; for (const x of L) { if (x.g !== g) { g = x.g; o.push({ groupe: g }); } o.push({ v: x.id, t: x.l }); } return o; };
    return { secteurs: grp(SECTEURS), formes: grp(FORMES) };
  };

  root.SECTEURS = T;
  if (typeof module !== "undefined") module.exports = T;
})(typeof window !== "undefined" ? window : globalThis);

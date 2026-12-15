/* NexaCompta — remplissage du modèle officiel DGI (liasse SYSCOHADA système normal, e-services).
   Pour chaque onglet : d'où vient chaque cellule de saisie. Les cellules de total ne figurent pas ici :
   elles restent calculées par les formules de la DGI.
   Règles de comptes (comme js/liasse_spec.js) :
     S: solde débiteur (D - C) · P: solde créditeur (C - D) · SD: soldes débiteurs seuls (par tiers) · SC: soldes créditeurs seuls
     MD: / MC: mouvements débit / crédit de l'exercice ; « -compte » exclut ; « - » devant la règle change le signe.
   Types d'onglets :
     soldes : lignes [ligne, règle] ; colonnes N et N1 (même règle sur l'exercice et l'exercice précédent) ;
              ech = colonnes d'échéances [≤ 1 an, 1 à 2 ans, > 2 ans], le montant N va dans ech[echDefaut]
     cles   : cellule -> clé calculée par le moteur de la liasse (js/liasse.js) ; « -clé » change le signe
     immo / amort / cession / prov : tableaux de mouvements (notes 3A, 3C, 3D, 28) */
window.LIASSE_DGI_SPEC = {
  // ---------------- identification ----------------
  "GARDE": { type: "cles", cellules: { D22: "id.nom", C26: "id.sigle", C28: "id.adresse", D30: "@ifu", E17: "@dateFin", C9: "id.centre", F44: "pg.pages", F45: "pg.exemplaires" } },
  "FICHE R1": { type: "cles", cellules: {
    U5: "@duree", N8: "@dateDebut", S8: "@dateFin", H10: "r1.arrete", H12: "r1.precClos", U12: "r1.precDuree",
    C14: "r1.greffe", D14: "r1.rccm", K14: "r1.repertoire", C17: "r1.caisse", F17: "r1.importateur", Q17: "r1.codeActivite",
    E23: "r1.email", K23: "r1.code", N23: "r1.bp", Q23: "r1.ville", C26: "r1.adresseGeo", P29: "r1.capacite",
    C32: "r1.contact", E32: "r1.contactAdresse", I32: "r1.contactTel", K32: "r1.contactEmail", S32: "r1.contactQualite",
    C35: "r1.professionnel", E35: "r1.professionnelAdresse", K35: "r1.professionnelTel", O35: "r1.professionnelEmail",
    Q47: "@r1.appro", C50: "r1.signataire", C53: "r1.qualite", C56: "r1.dateSignature" } },
  "FICHE R2": { type: "cles", cellules: { Q9: "@r2.fj", Q11: "@r2.rf", W11: "@r2.controle", Q13: "@r2.pays", Q15: "r2.etabPays", Q17: "r2.etabHors", Q20: "@r2.an" } },

  // ---------------- états financiers ----------------
  "BILAN": { type: "bilan" },
  "RESULTAT": { type: "resultat", N: "I", N1: "J", lignes: { TA: 11, RA: 12, RB: 13, TB: 15, TC: 16, TD: 17, TE: 19, TF: 20, TG: 21, TH: 22, TI: 23, RC: 24, RD: 25, RE: 26, RF: 27, RG: 28, RH: 29, RI: 30, RJ: 31, RK: 33, TJ: 35, RL: 36, TK: 38, TL: 39, TM: 40, RM: 41, RN: 42, TN: 45, TO: 46, RO: 47, RP: 48, RQ: 50, RS: 51 } },
  "TFT": { type: "tft", N: "I", N1: "J", lignes: { ZA: 10, FA: 12, FB: 13, FC: 14, FD: 15, FE: 16, BF: 17, FF: 21, FG: 22, FH: 23, FI: 24, FJ: 25, FK: 28, FL: 29, FM: 30, FN: 31, FO: 34, FP: 35, FQ: 36 } },

  // ---------------- notes ----------------
  "NOTE 1": { type: "cles", cellules: (() => { const c = {}; const dettes = { 11: "emp_conv", 12: "emp_obl", 13: "emp_etab", 14: "emp_aut", 17: "la_cbi", 18: "la_cbm", 19: "la_lv", 20: "la_aut", 23: "pc_fou", 24: "pc_cli", 25: "pc_per", 26: "pc_soc", 27: "pc_eta", 28: "pc_int", 29: "pc_ass", 30: "pc_div" };
      for (const r in dettes) { c["F" + r] = "NOTE 1." + dettes[r] + ".m"; c["G" + r] = "NOTE 1." + dettes[r] + ".h"; c["H" + r] = "NOTE 1." + dettes[r] + ".n"; c["I" + r] = "NOTE 1." + dettes[r] + ".g"; }
      const eng = { 34: "eng_lie", 35: "eng_prime", 36: "eng_aval", 37: "eng_hyp", 38: "eng_esc", 39: "eng_ced", 40: "eng_aband", 41: "eng_achm", 42: "eng_dev", 43: "eng_cmd", 44: "eng_rec" };
      for (const r in eng) { c["G" + r] = "NOTE 1." + eng[r] + ".r"; c["H" + r] = "NOTE 1." + eng[r] + ".n"; c["I" + r] = "NOTE 1." + eng[r] + ".g"; }
      return c; })() },
  "NOTE 2": { type: "cles", cellules: { A9: "com.NOTE 2", A11: "com.NOTE 2.B", A13: "com.NOTE 2.C", A15: "com.NOTE 2.D" } },
  "NOTE 3A": { type: "immo", cols: { o: "D", a: "E", v: "F", r: "G", c: "H", w: "I" }, lignes: [
    [12, "211,2181,2191"], [13, "212,213,214,2193"], [14, "215,216"], [15, "217,218,-2181,2198"],
    [17, "22,-2261,-2262"], [18, "2261,2262"], [19, "231,232,233,2391,-2318,-2328"], [20, "237,2318,2328"], [21, "234,235,238,2392,2393"], [22, "24,-245,-2495"], [23, "245,2495"],
    [25, "251"], [26, "252"], [28, "26"], [29, "27"]] },
  "NOTE 3B": { type: "locacq", natCol: "E", cols: { o: "F", a: "G", v: "H", r: "I", c: "J", w: "K" }, lignes: [[11, "22"], [12, "231,232,233,237"], [13, "24,-245"], [14, "245"]] },
  "NOTE 3C": { type: "amort", cols: { o: "D", d: "F", s: "H" }, lignes: [
    [11, "2811,2818"], [12, "2812,2813,2814,2819"], [13, "2815,2816"], [14, "2817"],
    [16, "282,-28261,-28262"], [17, "28261,28262"], [18, "2831,2832,2833"], [19, "2837"], [20, "2834,2835,2838"], [21, "284,-2845"], [22, "2845"]] },
  "NOTE 3D": { type: "cession", cols: { b: "D", am: "E", px: "G" }, lignes: [
    [10, "211,2181,2191"], [11, "212,213,214,2193"], [12, "215,216"], [13, "217,218,-2181,2198"],
    [15, "22"], [16, "231,232,233,237,2391"], [17, "234,235,238,2392,2393"], [18, "24,-245,-2495"], [19, "245,2495"], [21, "26"], [22, "27"]] },
  "NOTE 3E": { type: "cles", cellules: { A9: "com.NOTE 3E", A14: "com.NOTE 3E.methode", A16: "com.NOTE 3E.fiscal", A18: "n3e.incorpore" } },
  "NOTE 4": { type: "soldes", N: "F", N1: "G", ech: ["I", "J", "K"], echDefaut: 2, lignes: [
    [9, "SD:26"], [10, "SD:271"], [11, "SD:272"], [12, "SD:273"], [13, "SD:274"], [14, "SD:275"], [15, "SD:276"], [16, "SD:277"], [17, "SD:278"],
    [19, "-SC:296"], [20, "-SC:297"]], sansEch: [19, 20] },
  "NOTE 5": { type: "soldes", N: "E", N1: "G", lignes: [
    [10, "SD:485"], [11, "SD:488"], [13, "-SC:498"],
    [22, "SC:481"], [23, "SC:482"], [24, "SC:484"], [25, "SC:483,486,487,488"]] },
  "NOTE 6": { type: "soldes", N: "E", N1: "G", lignes: [
    [9, "SD:31"], [10, "SD:32"], [11, "SD:33"], [12, "SD:34"], [13, "SD:35"], [14, "SD:36"], [15, "SD:37"], [16, "SD:38"], [18, "-SC:39"]] },
  "NOTE 7": { type: "soldes", N: "E", N1: "F", ech: ["H", "I", "J"], echDefaut: 0, lignes: [
    [9, "SD:411,-4112,-4113,-4114,-4117"], [10, "SD:412,-4122"], [11, "SD:4113"], [12, "SD:4112,4122"], [13, "SD:414,4114"], [14, "SD:415"], [15, "SD:416"], [16, "SD:418,413,4117"],
    [18, "SC:491"], [20, "SC:4191"], [21, "SC:4192"], [22, "SC:41,-4191,-4192"]], sansEch: [18] },
  "NOTE 8": { type: "soldes", N: "E", N1: "F", ech: ["H", "I", "J"], echDefaut: 0, lignes: [
    [9, "SD:42"], [10, "SD:43"], [11, "SD:44"], [12, "SD:45"], [13, "SD:46"], [14, "SD:475"], [15, "SD:47,-475,-478,-479"], [16, "SD:185"], [17, "SD:186,187"], [18, "SD:188"],
    [20, "SC:492,493,494,495,496,497"]], sansEch: [20] },
  "NOTE 8A": { type: "cles", cellules: { E10: "n8a.fe.mt", G10: "n8a.cr.mt", I10: "n8a.pr.mt", E11: "n8a.fe.duree", G11: "n8a.cr.duree", I11: "n8a.pr.duree" } },
  "NOTE 8B": { type: "cles", cellules: { E10: "n8b.mt", E11: "n8b.duree" } },
  "NOTE 8C": { type: "cles", cellules: { E10: "n8c.mt", E11: "n8c.duree" } },
  "NOTE 9": { type: "soldes", N: "E", N1: "G", lignes: [[9, "SD:501"], [10, "SD:502"], [11, "SD:503"], [12, "SD:504"], [13, "SD:505"], [14, "SD:506"], [15, "SD:508"], [17, "SC:590"]] },
  "NOTE 10": { type: "soldes", N: "E", N1: "G", lignes: [[9, "SD:511"], [10, "SD:512"], [11, "SD:513"], [12, "SD:514"], [13, "SD:515"], [14, "SD:518"], [16, "SC:591"]] },
  "NOTE 11": { type: "soldes", N: "E", N1: "G", lignes: [
    [9, "SD:521"], [10, "SD:522"], [11, "SD:525"], [12, "SD:523,524,527,528"], [13, "SD:526"], [14, "SD:531"], [15, "SD:53,-531,-536"], [16, "SD:536"], [17, "SD:54"], [18, "SD:55"], [19, "SD:57"], [20, "SD:58"],
    [22, "SC:592,593,594"]] },
  "NOTE 13": { type: "cles", cellules: { L8: "n13.nominal" } },
  "NOTE 14": { type: "soldes", N: "F", N1: "G", lignes: [
    [9, "P:1051"], [10, "P:1052"], [11, "P:1053"], [12, "P:1054"], [13, "P:105,-1051,-1052,-1053,-1054"],
    [15, "P:111"], [16, "P:112"], [17, "P:1131"], [18, "P:1132"], [19, "P:113,-1131,-1132"], [21, "P:118"], [22, "P:12"]] },
  "NOTE 15A": { type: "soldes", N: "E", N1: "F", lignes: [
    [9, "P:1411"], [10, "P:1412"], [11, "P:1413"], [12, "P:1414"], [13, "P:1415"], [14, "P:1416"], [15, "P:1417"], [16, "P:1418,148,149"],
    [18, "P:151"], [19, "P:152"], [20, "P:154"], [21, "P:155"], [22, "P:156"], [23, "P:157"], [24, "P:153,158"]] },
  "NOTE 15B": { type: "soldes", N: "G", N1: "H", lignes: [[9, ""], [10, ""], [11, ""], [12, ""], [13, ""]] },
  "NOTE 16A": { type: "soldes", N: "E", N1: "F", ech: ["I", "J", "K"], echDefaut: 2, lignes: [
    [9, "P:161"], [10, "P:162"], [11, "P:163"], [12, "P:164"], [13, "P:165"], [14, "P:166"], [15, "P:167"], [16, "P:168"], [17, "P:181"], [18, "P:182,183,184"],
    [20, "P:172"], [21, "P:173"], [22, "P:174"], [23, "P:176"], [24, "P:17,-172,-173,-174,-176"],
    [26, "P:191"], [27, "P:192"], [28, "P:193"], [29, "P:194"], [30, "P:195"], [31, "P:196,-1962"], [32, "P:1962"], [33, "P:197"], [34, "P:1981"], [35, "P:1983"], [36, "P:1984"], [37, "P:1985"], [38, "P:198,-1981,-1983,-1984,-1985,199"]],
    sansEch: [26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38] },
  "NOTE 16B": { type: "cles", cellules: (() => { const c = {}; const h = { 10: "tsal", 11: "tact", 12: "tinf", 13: "ppres", 14: "pvie", 15: "trend", 21: "oouv", 22: "csr", 23: "cfin", 24: "pact", 25: "ppay", 26: "csp", 27: "oclo" };
      for (const r in h) { c["H" + r] = "NOTE 16B." + h[r] + ".N"; c["I" + r] = "NOTE 16B." + h[r] + ".N1"; }
      for (const [r, id] of [[34, "sact"], [35, "ssal"], [36, "sdep"]]) { c["F" + r] = "n16b." + id + ".augN"; c["G" + r] = "n16b." + id + ".dimN"; c["H" + r] = "n16b." + id + ".augN1"; c["I" + r] = "n16b." + id + ".dimN1"; }
      return c; })() },
  "NOTE 16B BIS": { type: "cles", cellules: (() => { const c = { H10: "NOTE 16B bis.vobl.N", I10: "NOTE 16B bis.vobl.N1", H11: "NOTE 16B bis.vact.N", I11: "NOTE 16B bis.vact.N1", H12: "NOTE 16B bis.exc.N", I12: "NOTE 16B bis.exc.N1" };
      for (const [r, id] of [[19, "act"], [20, "obl"], [21, "aut"]]) { c["F" + r] = "n16bb." + id + ".rendN"; c["G" + r] = "n16bb." + id + ".jvN"; c["H" + r] = "n16bb." + id + ".rendN1"; c["I" + r] = "n16bb." + id + ".jvN1"; }
      return c; })() },
  "NOTE 17": { type: "soldes", N: "F", N1: "G", ech: ["I", "J", "K"], echDefaut: 0, lignes: [
    [9, "SC:401,-4012,-4013,-4016,-4017"], [10, "SC:4013"], [11, "SC:4016"], [12, "SC:4017"], [13, "SC:402,-4022"], [14, "SC:4012,4022"], [15, "SC:404"], [16, "SC:408,-4082"], [17, "SC:4082"],
    [19, "SD:409,-4092"], [20, "SD:4092"], [21, "SD:40,-409"]] },
  "NOTE 18": { type: "soldes", N: "E", N1: "F", ech: ["I", "J", "K"], echDefaut: 0, lignes: [
    [9, "SC:422,421"], [10, "SC:4281"], [11, "SC:4382"], [12, "SC:42,-421,-422,-4281"], [13, "SC:431"], [14, "SC:432"], [15, ""], [16, ""], [17, "SC:438,-4382"], [18, "SC:43,-431,-432,-438"],
    [20, "SC:441"], [21, "SC:442,446"], [22, "SC:443,444,445"], [23, "SC:447"], [24, "SC:448,449"]] },
  "NOTE 19": { type: "soldes", N: "E", N1: "F", ech: ["I", "J", "K"], echDefaut: 0, lignes: [
    [9, "SC:45"], [10, "SC:461"], [11, "SC:462"], [12, "SC:465"], [13, "SC:466"], [14, "SC:46,-461,-462,-465,-466"],
    [16, "SC:471,472,473,474,477,-4726"], [17, "SC:4726"], [18, ""], [19, ""], [20, ""], [21, "SC:475"], [22, "SC:476"],
    [24, "SC:185"], [25, "SC:186,187"], [26, "SC:188"], [29, "SC:499,599"]] },
  "NOTE 20": { type: "soldes", N: "F", N1: "G", lignes: [[9, "SC:564"], [10, "SC:565"], [12, "SC:521"], [13, "SC:522"], [14, "SC:523,524,525,527,528,53,55,57,58"], [15, "SC:526"], [16, "SC:561,566"]] },
  "NOTE 21": { type: "soldes", N: "F", N1: "G", lignes: [
    [9, "P:7011,7019,701,-7012,-7013,-7014,-7015,7091"], [10, ""], [11, "P:7012"], [12, "P:7013,7014"], [13, "P:7015"],
    [15, "P:702,703,704,-7022,-7023,-7024,-7025,-7032,-7033,-7034,-7035,-7042,-7043,-7044,-7045,7092,7093,7094"], [16, ""], [17, "P:7022,7032,7042"], [18, "P:7023,7024,7033,7034,7043,7044"], [19, "P:7025,7035,7045"],
    [21, "P:705,706,-7052,-7053,-7054,-7055,-7062,-7063,-7064,-7065,7095,7096"], [22, ""], [23, "P:7052,7062"], [24, "P:7053,7054,7063,7064"], [25, "P:7055,7065"],
    [30, "P:72"], [31, "P:71"], [32, "P:75"]] },
  "NOTE 22": { type: "soldes", N: "F", N1: "G", lignes: [
    [9, "S:601,-6012,-6013,-6014,-6015"], [10, ""], [11, "S:6012,6015"], [12, "S:6013,6014"],
    [14, "S:602,-6022,-6023,-6024,-6025"], [15, ""], [16, "S:6022,6025"], [17, "S:6023,6024"],
    [19, "S:6041,604,-6042,-6043,-6044,-6045,-6046,-6047,-6049"], [20, "S:6042"], [21, "S:6043"], [22, "S:6044"], [23, "S:6051"], [24, "S:6052"], [25, "S:6053"], [26, "S:6054"], [27, "S:6055,6046,6047"], [28, "S:6056"], [29, "S:6057,6058,605,-6051,-6052,-6053,-6054,-6055,-6056,-6059"], [30, "S:608,-6089"], [31, "S:6045,6059"], [32, "S:6049,6089"]] },
  "NOTE 23": { type: "soldes", N: "F", N1: "G", lignes: [[9, "S:612"], [10, "S:613"], [11, "S:614"], [12, "S:616"], [13, "S:6181"], [14, "S:6182"], [15, "S:61,-612,-613,-614,-616,-6181,-6182"]] },
  "NOTE 24": { type: "soldes", N: "F", N1: "G", lignes: [
    [9, "S:621"], [10, "S:622"], [11, "S:623"], [12, "S:624"], [13, "S:625"], [14, "S:626"], [15, "S:627"], [16, "S:628"], [17, "S:631"], [18, "S:632"], [19, "S:633"], [20, "S:634"], [21, "S:635"], [22, "S:637"],
    [23, "S:62,63,-621,-622,-623,-624,-625,-626,-627,-628,-631,-632,-633,-634,-635,-637"]] },
  "NOTE 25": { type: "soldes", N: "F", N1: "G", lignes: [[9, "S:641,-6418"], [10, "S:645"], [11, "S:646"], [12, "S:647"], [13, "S:64,6418,-641,-645,-646,-647"]] },
  "NOTE 26": { type: "soldes", N: "F", N1: "G", lignes: [
    [9, "S:651,-6515"], [10, "S:6515"], [11, "S:652"], [12, "S:654"], [13, "S:656"], [14, "S:657"], [15, "S:6581"], [16, "S:6582,6583"], [17, "S:65,-651,-652,-654,-656,-657,-6581,-6582,-6583,-659"], [18, "S:659"]] },
  "NOTE 27A": { type: "soldes", N: "F", N1: "G", lignes: [
    [9, "S:661,662"], [10, ""], [11, "S:663"], [12, "S:664"], [13, ""], [14, "S:666"], [15, "S:667"], [16, "S:668,665,669"]] },
  "NOTE 27B": { type: "effectifs" },
  "NOTE 28": { type: "prov", cols: { o: "E", de: "F", df: "G", dh: "H", re: "I", rf: "J", rh: "K" }, lignes: [
    [11, "15"], [12, "19"], [13, "29"], [15, "39"], [16, "490"], [17, "491"], [18, "492,493,494,495,496,497"], [19, "498"], [20, "590"], [21, "591"], [22, "592"], [23, "593"], [24, "594"], [25, "499,-4998"], [26, "4998"], [27, "599"]] },
  "NOTE 29": { type: "soldes", N: "F", N1: "G", lignes: [
    [9, "S:671"], [10, "S:672"], [11, "S:673"], [12, "S:674"], [13, "S:675"], [14, "S:676"], [15, "S:677"], [16, "S:6781"], [17, "S:678,-6781"], [18, "S:679"],
    [20, "P:771"], [21, "P:772"], [22, "P:773"], [23, "P:774"], [24, "P:775"], [25, "P:776"], [26, "P:777"], [27, "P:778"], [28, "P:779"]] },
  "NOTE 30": { type: "soldes", N: "F", N1: "G", lignes: [
    [11, "S:832"], [12, "S:834"], [13, "S:835"], [14, "S:836"], [15, "S:839"], [16, "S:85"], [17, "S:87"],
    [21, "P:842"], [22, "P:843,844"], [23, "P:845"], [24, "P:846"], [25, "P:848"], [26, "P:849"], [27, "P:86"], [28, "P:88"]] },
  "NOTE 31": { type: "cinqans" },
  "NOTE 34": { type: "indicateurs" },
  "NOTE 35": { type: "cles", cellules: { A15: "n35.emploi", A19: "n35.relations", A23: "n35.sante", A27: "n35.formation", A31: "n35.egalite", A37: "n35.environnement", A42: "n35.pollution", A47: "n35.ressources", A50: "n35.climat", A53: "n35.biodiversite", A58: "n35.territoire", A62: "n35.parties", A65: "n35.soustraitance" } },
};

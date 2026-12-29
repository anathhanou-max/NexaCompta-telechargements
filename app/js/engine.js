/* NexaCompta — moteur de calcul (règles reprises d'ESXCOMPT WORLD v3) */
(function (root) {
  const E = {};
  const LIAISON = {
    // 1 Client, 2 Ventes, 3 TVA collectée, 4 Fournisseur, 5 Achats, 6 TVA déductible, 7 Banque, 8 Caisse,
    // 9 Salaires bruts, 10 Organismes sociaux, 11 Rémunérations dues, 12 Matériel, 13 Dotations,
    // 14 Stock, 15 Variation de stock, 16 Produits de cession, 17 VNC cédées, 18 Impôt sur salaires,
    // 19 AIB perçu (à reverser), 20 AIB supporté (acompte), 21 Charges sociales patronales, 22 Amortissements
    SYSCOHADA: ["411","701","4431","401","601","4452","521","571","661","431","422","245","681","311","6031","821","812","447","4478","4411","664","284"],
    PCG: ["411","707","44571","401","607","44566","512","530","641","431","421","2183","681","37","603","775","675","4421","4478","444","645","2818"],
    CGNC: ["3421","7111","4455","4411","6111","3455","5141","5161","6171","4441","4432","2355","6193","3111","6114","7513","6513","4452","4458","3453","6174","2835"],
    IFRS: ["411","707","44571","401","607","44566","512","531","641","431","421","2183","68111","37","6037","77","671","4421","447","444","645","28183"],
  };
  const LIAISON_COMPLEMENTS = {
    SYSCOHADA: ["6042","6181","891","441","676","776","1301","1309","121","129","111","112","1181","465","4478","4251","478","479","6971","194","7971"],
    PCG: ["6061","6251","695","444","656","756","120","129","110","119","1061","1063","1068","457","4423","425","476","477","6865","1515","7865"],
    CGNC: ["612","618","670","4457","633","733","118","119","116","116","114","115","115","4465","4457","343","370","470","639","450","739"],
    IFRS: ["606","625","695","447","666","766","120","129","110","119","106","106","106","455","447","467","476","477","686","153","781"],
  };
  Object.keys(LIAISON_COMPLEMENTS).forEach(ref => LIAISON[ref].push(...LIAISON_COMPLEMENTS[ref]));
  LIAISON.PCG = LIAISON.PCG.map((c, i) => ({ 7: "531", 15: "775", 16: "675", 18: "447" })[i] || c);
  LIAISON.PCGMG = LIAISON.PCG; LIAISON.USGAAP = LIAISON.IFRS; LIAISON.CAGAAP = LIAISON.IFRS;
  // SYCEBNL (entités à but non lucratif) : même codification que le SYSCOHADA sauf les comptes qui y changent de sens
  // (411 = adhérents, 701 = cotisations, 16 = fonds affectés, 13 = excédent ou déficit, pas d'impôt sur les bénéfices en classe 8)
  E.EQUIV_SYCEBNL = { "411": "412", "4111": "412", "701": "7051", "7011": "7051", "7012": "7051", "7013": "7051", "7014": "7051", "7015": "7051", "702": "7053", "7021": "7053", "7022": "7053", "704": "7053", "705": "7052", "706": "7052", "7061": "7052", "7062": "7052",
    "162": "182", "1621": "182", "164": "188", "4191": "4192", "1301": "131", "1309": "139", "111": "118", "1181": "118", "311": "321", "3111": "321", "6031": "6032", "6582": "652", "6588": "658", "891": "64", "8911": "64", "441": "4428", "4411": "4428", "465": "4478", "4431": "443", "4432": "443", "4451": "445", "4452": "445", "4453": "445", "4454": "445", "4455": "445", "4441": "444", "4449": "444", "6713": "6712", "775": "7748", "531": "53" };
  E.equiv = (ref, c) => ref === "SYCEBNL" && E.EQUIV_SYCEBNL[c] || c;
  LIAISON.SYCEBNL = LIAISON.SYSCOHADA.map(c => E.equiv("SYCEBNL", c));
  E.LIAISON_NOMS = ["Client","Ventes","TVA collectée","Fournisseur","Achats","TVA déductible","Banque","Caisse","Salaires bruts","Organismes sociaux","Rémunérations dues","Matériel (immobilisations)","Dotations aux amortissements","Stock de marchandises","Variation de stocks","Produits de cession d'immobilisations","VNC des immobilisations cédées","État - impôt sur salaires","État - AIB perçu (à reverser)","État - AIB supporté (acompte sur impôt)","Charges sociales patronales","Amortissements (cumul)",
    "Carburant","Péages et stationnement","Impôt sur les sociétés (charge)","Impôt sur les sociétés à payer","Pertes de change","Gains de change","Bénéfice de l'exercice","Perte de l'exercice","Report à nouveau créditeur","Report à nouveau débiteur","Réserve légale","Réserves statutaires","Réserves facultatives","Dividendes à payer","Impôt retenu sur dividendes","Avances au personnel","Écarts de conversion actif","Écarts de conversion passif","Dotation pour perte de change latente","Provision pour perte de change","Reprise de provision pour change"];
  const LIAISONS_OPERATION = {
    achats: {
      noms: ["Achats de marchandises","Matières premières","Fournitures de bureau","Carburant","Péages et stationnement","Transport et déplacements","Loyers et locations","Électricité et énergie","Eau","Téléphone et Internet","Entretien et réparations","Salaires","Impôts et taxes","Impôt sur les sociétés","Frais bancaires","Publicité et communication","Honoraires professionnels","Assurances","Frais postaux","Formation"],
      comptes: {
        SYSCOHADA: ["6011","6021","6055","6042","6181","6181","6222","6052","6051","6281","6241","6611","6411","891","6311","6271","6324","6251","616","633"],
        PCG: ["607","601","6064","6061","6251","6251","6132","6061","6061","626","615","641","635","695","627","623","6226","616","626","6333"],
        CGNC: ["6111","612","612","612","618","618","613","612","612","613","613","6171","616","670","614","614","613","613","614","613"],
        IFRS: ["607","601","606","606","625","625","613","606","606","626","615","641","635","695","627","623","622","616","626","658"],
      },
    },
    immobilisations: {
      noms: ["Logiciels et licences","Terrains","Aménagements de terrains","Bâtiments","Aménagements de bâtiments","Installations techniques","Matériel industriel","Outillage","Matériel agricole","Matériel d'emballage","Matériel informatique","Matériel de bureau","Mobilier","Véhicules","Autres matériels de transport","Matériel pris en location","Actifs biologiques","Droits d'utilisation","Autres immobilisations corporelles","Immobilisations en cours"],
      comptes: {
        SYSCOHADA: ["2131","2218","226","2313","2345","2341","2411","2412","2421","243","2442","2441","2444","2451","2452","2446","248","2471","248","2494"],
        PCG: ["205","211","212","2131","2135","2151","2154","2155","2154","2154","2183","2183","2184","2182","2182","2188","2188","216","2188","23"],
        CGNC: ["222","231","231","232","232","233","233","233","233","233","235","235","235","234","234","235","238","238","238","239"],
        IFRS: ["205","211","211","213","213","215","215","215","215","215","2183","2183","2184","2182","2182","2188","2188","216","2188","23"],
      },
    },
  };
  E.liaisonsOperationDefaut = ref => {
    const r = ref === "PCGMG" ? "PCG" : ["USGAAP","CAGAAP"].includes(ref) ? "IFRS" : ref === "SYCEBNL" ? "SYSCOHADA" : ref;
    return Object.fromEntries(Object.entries(LIAISONS_OPERATION).map(([type, group]) => [type, group.noms.map((nom, i) => ({ id: type + "-" + (i + 1), nom, compte: E.equiv(ref, group.comptes[r]?.[i] || E.liaisonDefaut(ref)[4]) }))]));
  };
  // anciens dossiers SYSCOHADA et SYCEBNL : « Formation » pointait sur 6057 (études et prestations) au lieu de 633, « Loyers et locations » sur 6226
  // (fermages, loyers du foncier) au lieu de 6222 (bâtiments). Corrigé à la lecture ; un choix enregistré ensuite dans les Paramètres (v) est respecté.
  const LIAISON_CORR = { "Formation|6057": "633", "Loyers et locations|6226": "6222" };
  E.liaisonsOperation = (d, type) => { const L = (d.liaisonsOperation && d.liaisonsOperation[type]) || E.liaisonsOperationDefaut(d.ref)[type] || [];
    return type === "achats" && ["SYSCOHADA", "SYCEBNL", undefined, ""].includes(d.ref) ? L.map(x => !x.v && LIAISON_CORR[x.nom + "|" + x.compte] ? { ...x, compte: LIAISON_CORR[x.nom + "|" + x.compte] } : x) : L; };
  // comptes lettrables par défaut : comptes de tiers (fournisseurs, clients, personnel, organismes sociaux, État,
  // associés, débiteurs et créditeurs divers) et virements internes ; jamais les dépréciations ni les régularisations
  const LETTR = {
    SYSCOHADA: { oui: ["40", "41", "42", "43", "44", "45", "46", "47", "481", "482", "484", "485", "585", "588"], non: ["476", "477", "478", "479"] },
    PCG: { oui: ["40", "41", "42", "43", "44", "45", "46", "47", "58"], non: ["476", "477", "478"] },
    CGNC: { oui: ["341", "342", "343", "345", "346", "348", "441", "442", "443", "444", "445", "446", "448", "5115"], non: [] },
  };
  LETTR.SYCEBNL = LETTR.SYSCOHADA; LETTR.PCGMG = LETTR.PCG; LETTR.USGAAP = LETTR.CAGAAP = LETTR.IFRS = { oui: ["40", "41", "42", "43", "44", "45", "46", "47"], non: ["476", "477", "478"] };
  E.lettrableDefaut = (ref, id) => { const r = LETTR[ref] || LETTR.SYSCOHADA; id = String(id || ""); return id.length >= 3 && r.oui.some(p => id.startsWith(p)) && !r.non.some(p => id.startsWith(p)); };
  E.liaisonDefaut = ref => (LIAISON[ref] || LIAISON.SYSCOHADA).slice();
  E.liaison = (d, k) => { const v = (d.liaison && d.liaison[k - 1]) || E.liaisonDefaut(d.ref)[k - 1];
    // anciens dossiers SYSCOHADA : l'IS à payer pointait sur 444 (TVA) ; le compte de l'État, impôt sur les bénéfices, est 441
    return k === 26 && (d.ref || "SYSCOHADA") === "SYSCOHADA" && v === "444" ? "441" : v; };

  // ---------- utilitaires ----------
  E.round = (n, dec = 0) => { const p = Math.pow(10, dec); return Math.round((Number(n) || 0) * p + (n >= 0 ? 1e-9 : -1e-9)) / p; };
  E.num = s => { if (typeof s === "number") return s; if (s == null) return 0; const t = String(s).replace(/\s| | /g, "").replace(",", "."); const v = parseFloat(t); return isNaN(v) ? 0 : v; };
  E.fmt = (n, dec = 0) => { n = E.round(n, dec); const neg = n < 0; let [i, f] = Math.abs(n).toFixed(dec).split("."); i = i.replace(/\B(?=(\d{3})+(?!\d))/g, " "); return (neg ? "-" : "") + i + (f ? "," + f : ""); };
  E.today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  E.fdate = iso => iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "";
  E.pdate = s => { if (!s) return ""; s = String(s).trim(); let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/); if (m) { let y = +m[3]; if (y < 100) y += 2000; const iso = y + "-" + String(+m[2]).padStart(2, "0") + "-" + String(+m[1]).padStart(2, "0"); return E.validIso(iso) ? iso : ""; } m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m && E.validIso(m[0])) return m[0]; return ""; };
  E.validIso = iso => { const d = new Date(iso + "T00:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === iso; };
  // SHA-256 synchrone (empreintes de la piste d'audit et des écritures validées)
  E.sha256 = (txt) => {
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const b = new TextEncoder().encode(String(txt)); const l = b.length; const n = ((l + 9 + 63) >> 6) << 6; const m = new Uint8Array(n); m.set(b); m[l] = 0x80;
    const dv = new DataView(m.buffer); dv.setUint32(n - 4, (l * 8) >>> 0); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]; const w = new Uint32Array(64); const r = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < n; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const s0 = r(w[i-15], 7) ^ r(w[i-15], 18) ^ (w[i-15] >>> 3), s1 = r(w[i-2], 17) ^ r(w[i-2], 19) ^ (w[i-2] >>> 10); w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0; }
      let [a, bb, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) >>> 0; h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0; }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + bb) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0; H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(x => x.toString(16).padStart(8, "0")).join("");
  };
  // empreinte d'une écriture : date, journal, numéro, comptes et montants (le lettrage n'en fait pas partie)
  E.empreintePiece = p => E.sha256(JSON.stringify([p.num || "", p.date || "", p.jrn || "", (p.lignes || []).filter(l => l.compte || E.num(l.d) || E.num(l.c)).map(l => [String(l.compte || "").trim(), E.round(E.num(l.d), 6), E.round(E.num(l.c), 6)])]));
  E.addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  E.days = (a, b) => (Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5;
  E.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  // devises sans centimes en pratique comptable (une seule liste pour les dossiers et les factures en devises)
  E.DEVISES_SANS_DEC = ["XOF", "XAF", "GNF", "KMF", "MGA", "CDF", "DJF", "JPY", "RWF", "BIF", "UGX", "VND", "KRW", "CLP", "PYG"];
  E.dec = d => d.decimales != null ? d.decimales : (E.DEVISES_SANS_DEC.includes(d.devise) ? 0 : 2);

  // ---------- journaux ----------
  E.TYPES_JOURNAL = ["Achats", "Ventes", "Trésorerie", "Opérations diverses", "Paie", "À-nouveaux"];
  E.journauxDefaut = d => [
    { id: "AC", code: "AC", lib: "Achats", type: "Achats", compte: "", actif: true, systeme: true },
    { id: "VE", code: "VE", lib: "Ventes", type: "Ventes", compte: "", actif: true, systeme: true },
    { id: "BQ", code: "BQ", lib: "Banque", type: "Trésorerie", compte: E.liaison(d, 7), actif: true, systeme: true },
    { id: "CA", code: "CA", lib: "Caisse", type: "Trésorerie", compte: E.liaison(d, 8), actif: true, systeme: true },
    { id: "OD", code: "OD", lib: "Opérations diverses", type: "Opérations diverses", compte: "", actif: true, systeme: true },
    { id: "AN", code: "AN", lib: "À-nouveaux", type: "À-nouveaux", compte: "", actif: true, systeme: true },
  ];
  E.journaux = (d, tous) => Object.values(d.journaux || {}).filter(j => j && !j._del && (tous || j.actif !== false)).sort((a, b) => a.code.localeCompare(b.code));
  E.journal = (d, code) => { const j = (d.journaux || {})[code]; return j && !j._del ? j : null; };
  E.jrnDefaut = (d, quoi) => {
    const def = { ventes: "VE", achats: "AC", paie: "OD", od: "OD", an: "AN" }; const type = { ventes: "Ventes", achats: "Achats", paie: "Opérations diverses", od: "Opérations diverses", an: "À-nouveaux" }[quoi];
    const ok = c => { const j = E.journal(d, c); return j && j.actif !== false; };
    const c = (d.jrnDefaut || {})[quoi]; if (c && ok(c)) return c; if (ok(def[quoi])) return def[quoi];
    const alt = E.journaux(d).find(j => j.type === type); return alt ? alt.code : def[quoi];
  };
  // journal de trésorerie correspondant à un compte (banque 2, Mobile Money…) ; sinon BQ / CA
  E.journalTreso = (d, compte) => { const js = E.journaux(d).filter(j => j.type === "Trésorerie" && j.compte); const j = js.find(x => x.compte === compte) || js.find(x => compte.startsWith(x.compte)); if (j) return j.code; return compte.startsWith(E.liaison(d, 8).slice(0, 2)) ? "CA" : "BQ"; };

  // ---------- plan comptable ----------
  E.compte = (d, c) => { const r = d.plan[c]; return r && !r._del ? r : null; };
  E.libCompte = (d, c) => { if (!c) return ""; const r = E.compte(d, c); if (r) return r.lib; for (let i = c.length - 1; i > 0; i--) { const p = E.compte(d, c.slice(0, i)); if (p) return p.lib; } return ""; };
  E.compteValide = (d, c) => !!c && !!E.compte(d, c);
  E.parentConnu = (d, c) => !!c && E.numeroCompte(c) && !E.compte(d, c) && !!E.libCompte(d, c);
  // numéro de compte : la classe, puis des chiffres ; des lettres majuscules sont admises à la fin d'un compte individuel (41112000AD)
  E.numeroCompte = c => /^[1-9][0-9]([0-9]{0,10}|[0-9]{1,9}[A-Z][0-9A-Z]*)$/.test(c) && c.length <= 12;
  E.classe = c => (c || "").charAt(0);

  // ---------- écritures ----------
  // retourne la liste à plat des lignes des pièces validées (option : brouillons)
  const CACHE = new WeakMap();
  E.lignes = (d, opt = {}) => {
    if (d.__rev !== undefined) { const c = CACHE.get(d); const k = opt.brouillons ? "b" : "v"; if (c && c.rev === d.__rev && c[k]) return c[k]; }
    const res = E._lignes(d, opt);
    if (d.__rev !== undefined) { let c = CACHE.get(d); if (!c || c.rev !== d.__rev) { c = { rev: d.__rev }; CACHE.set(d, c); } c[opt.brouillons ? "b" : "v"] = res; }
    return res;
  };
  E._lignes = (d, opt = {}) => {
    const out = [];
    for (const p of Object.values(d.pieces || {})) {
      if (p._del) continue;
      if (p.statut !== "valide" && !opt.brouillons) continue;
      p.lignes.forEach((l, i) => out.push({ piece: p, pid: p.id, num: p.num, jrn: p.jrn, date: p.date, compte: l.compte, tiers: l.tiers || "", lib: l.lib || p.lib, d: E.num(l.d), c: E.num(l.c), lettre: l.lettre || "", proj: l.proj || "", lb: l.lb || "", ana: l.ana || "", ...(l.act ? { act: l.act } : {}), i }));
    }
    out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.num < b.num ? -1 : a.num > b.num ? 1 : a.i - b.i));
    return out;
  };
  // après une clôture, les soldes de l'exercice clos sont portés par la pièce d'à-nouveaux :
  // pour une date postérieure à la clôture, on ignore les écritures antérieures (sauf AN).
  // date jusqu'à laquelle les écritures sont verrouillées : clôture d'exercice, validation des écritures ou arrêté définitif
  E.verrou = d => [d.cloture, d.verrou, d.arrete].filter(Boolean).sort().pop() || "";
  // comptes interdits à l'utilisateur connecté (préfixes de sa fiche ; propriétaire et administrateur n'en ont pas)
  E.interdits = d => { const s = (typeof window !== "undefined" && window.STORE && window.STORE.session) || {}; const u = d.users && d.users[s.email]; if (!u || u._del || ["Propriétaire", "Administrateur"].includes(u.role)) return []; return (u.comptesInterdits || []).map(x => String(x).trim()).filter(Boolean); };
  E.compteInterdit = (d, c) => { const I = E.interdits(d); return !!I.length && I.some(x => String(c || "").startsWith(x)); };
  E.clotureAvant = (d, d2) => { let c = ""; for (const x of d.exercicesClos || []) if (x.fin < d2 && x.fin > c) c = x.fin; return c; };
  // une date appartient à l'exercice affiché : à partir de son début (les pièces saisies d'avance sur l'exercice suivant
  // restent visibles tant qu'il n'est pas ouvert) ; en consultation d'un exercice clos, bornée à sa fin
  E.dansExo = (d, date, consultation) => !!date && date >= d.exoDebut && (!consultation || date <= d.exoFin);
  E.lignesPour = (d, d2) => { const c = E.clotureAvant(d, d2); const L = E.lignes(d); return c ? L.filter(l => l.date > c) : L; };
  E.pieceTotaux = p => { let td = 0, tc = 0; for (const l of p.lignes) { td += E.num(l.d); tc += E.num(l.c); } return { td, tc, ecart: E.round(td - tc, 2) }; };
  E.verifierPiece = (d, p) => {
    const err = [];
    if (!E.validIso(p.date || "")) err.push("Date invalide.");
    else if (p.date < d.exoDebut || p.date > d.exoFin) { if (!(p.jrn === "AN" && p.date === d.exoDebut)) err.push("La date doit être dans l'exercice ouvert (" + E.fdate(d.exoDebut) + " – " + E.fdate(d.exoFin) + ")."); }
    if (E.verrou(d) && p.date <= E.verrou(d)) err.push("Période verrouillée au " + E.fdate(E.verrou(d)) + ".");
    { const ci = (p.lignes || []).filter(l => l.compte && E.compteInterdit(d, l.compte)).map(l => l.compte); if (ci.length) err.push("Compte(s) interdit(s) pour votre accès : " + [...new Set(ci)].join(", ") + "."); }
    if (p.jrn === "AN") { if (p.date !== d.exoDebut) err.push("Les à-nouveaux se passent au premier jour de l'exercice (" + E.fdate(d.exoDebut) + ")."); for (const l of p.lignes || []) if ((E.num(l.d) || E.num(l.c)) && E.estGestion(l.compte, d)) { err.push("Compte " + l.compte + " : un compte de gestion (classes 6, 7, 8) ne se reporte pas à nouveau."); break; } }
    if (d.journaux && Object.keys(d.journaux).length) { const j = E.journal(d, p.jrn); if (!j) err.push("Journal « " + (p.jrn || "") + " » inexistant."); else if (j.actif === false) err.push("Journal « " + p.jrn + " » désactivé."); }
    const ls = p.lignes.filter(l => l.compte || E.num(l.d) || E.num(l.c));
    if (ls.length < 2) err.push("Une pièce doit avoir au moins deux lignes.");
    ls.forEach((l, i) => {
      if (!E.compteValide(d, l.compte)) err.push("Ligne " + (i + 1) + " : compte « " + (l.compte || "vide") + " » absent du plan comptable.");
      else if (E.compte(d, l.compte).actif === false) err.push("Ligne " + (i + 1) + " : compte « " + l.compte + " » désactivé.");
      if (E.num(l.d) < 0 || E.num(l.c) < 0) err.push("Ligne " + (i + 1) + " : montant négatif.");
      if (E.num(l.d) && E.num(l.c)) err.push("Ligne " + (i + 1) + " : débit et crédit sur la même ligne.");
      if (!E.num(l.d) && !E.num(l.c)) err.push("Ligne " + (i + 1) + " : montant nul.");
    });
    const t = E.pieceTotaux({ lignes: ls });
    if (Math.abs(t.ecart) > 0.004) err.push("Pièce déséquilibrée : débit " + E.fmt(t.td, 2) + " ≠ crédit " + E.fmt(t.tc, 2) + ".");
    return err;
  };

  // ---------- contrôles professionnels de la saisie (avertissements, la pièce reste enregistrable) ----------
  // Ce qu'un réviseur relève : compte collectif sans tiers, sens inhabituel, journal incohérent, caisse créditrice,
  // TVA sans base, doublon, date future, libellé absent. Chaque message dit pourquoi et quoi faire.
  E.controlesSaisie = (d, p, opts = {}) => {
    const av = []; const ls = (p.lignes || []).filter(l => l.compte && (E.num(l.d) || E.num(l.c)));
    const cl = c => String(c || "")[0], deb = l => E.num(l.d) > 0, cre = l => E.num(l.c) > 0;
    const liaisons = d.liaison || E.liaisonDefaut(d.ref);
    const collectifs = new Set([liaisons[0], liaisons[3]].filter(Boolean));
    if (!String(p.lib || "").trim()) av.push("Libellé de la pièce vide : l'AUDCIF (art. 17) demande un libellé qui explique l'opération.");
    ls.forEach((l, i) => {
      const c = String(l.compte); const n = i + 1;
      // compte collectif de tiers sans tiers : le compte auxiliaire (fournisseur, client) ne sera pas suivi
      if ((collectifs.has(c) || /^(40|41)\d?$/.test(c)) && !l.tiers) av.push("Ligne " + n + " : compte collectif " + c + " sans tiers. Choisissez le client ou le fournisseur, sinon son compte individuel et le lettrage ne seront pas suivis.");
      // sens inhabituel : charge au crédit, produit au débit (hors rabais, remises, ristournes x9 et variations de stocks)
      if (cl(c) === "6" && cre(l) && !/^6\d9|^603|^6\d{2}9/.test(c) && p.jrn !== "AN") av.push("Ligne " + n + " : charge " + c + " au crédit. Normal pour un avoir ou une annulation ; sinon, inversez le sens.");
      if (cl(c) === "7" && deb(l) && !/^7\d9|^73|^7\d{2}9/.test(c) && p.jrn !== "AN") av.push("Ligne " + n + " : produit " + c + " au débit. Normal pour un avoir accordé ; sinon, inversez le sens.");
    });
    const j = E.journal(d, p.jrn);
    if (j && j.type === "Trésorerie" && j.compte && ls.length && !ls.some(l => String(l.compte).startsWith(j.compte))) av.push("Journal de trésorerie " + j.code + " sans son compte " + j.compte + " : une pièce de ce journal mouvemente toujours sa banque ou sa caisse.");
    if (j && j.type === "Trésorerie" && j.compte) { const autres = ls.filter(l => /^5[2-7]/.test(l.compte) && !String(l.compte).startsWith(j.compte)); if (autres.length) av.push("Mouvement entre deux comptes de trésorerie dans le journal " + j.code + " : passez les virements internes par le compte 585 « Virements de fonds » (un journal pour chaque sortie et chaque entrée).");
    }
    if (j && j.type === "Achats" && ls.some(l => cl(l.compte) === "7")) av.push("Journal des achats avec un compte de produits (classe 7) : vérifiez le journal.");
    if (j && j.type === "Ventes" && ls.some(l => cl(l.compte) === "6")) av.push("Journal des ventes avec un compte de charges (classe 6) : vérifiez le journal.");
    // TVA récupérable ou collectée sans base imposable dans la pièce
    if (ls.some(l => /^445/.test(l.compte)) && !ls.some(l => /^[26]/.test(l.compte)) && !ls.some(l => /^(4[0-4][0-35-9]|44[0-46-9])/.test(l.compte) && !/^445/.test(l.compte)) && p.jrn !== "AN") av.push("TVA récupérable sans charge ni immobilisation dans la pièce : vérifiez la base taxable.");
    if (ls.some(l => /^443/.test(l.compte)) && !ls.some(l => /^7/.test(l.compte)) && !ls.some(l => /^4[01]/.test(l.compte)) && p.jrn !== "AN") av.push("TVA collectée sans vente dans la pièce : vérifiez la base taxable.");
    // date dans le futur
    const auj = opts.aujourdhui || (typeof E.today === "function" ? E.today() : ""); if (auj && p.date > auj) av.push("Date de la pièce (" + E.fdate(p.date) + ") postérieure à aujourd'hui.");
    // caisse créditrice après cette pièce (une caisse ne peut pas avoir un solde négatif)
    if (ls.some(l => /^57/.test(l.compte) && cre(l))) { const caisses = [...new Set(ls.filter(l => /^57/.test(l.compte)).map(l => l.compte))];
      for (const c of caisses) { let s0 = 0; for (const x of E.lignes(d, { brouillons: false })) if (x.compte === c && x.date <= p.date && x.pid !== p.id) s0 += E.num(x.d) - E.num(x.c);
        for (const l of ls) if (l.compte === c) s0 += E.num(l.d) - E.num(l.c);
        if (s0 < -0.005) av.push("Caisse " + c + " créditrice au " + E.fdate(p.date) + " (" + E.fmt(s0, 0) + ") : une caisse ne peut pas être négative. Une recette n'a pas été enregistrée, ou la date est erronée."); } }
    // doublon probable : même journal, même référence, même montant
    if (p.ref) { const t = E.pieceTotaux({ lignes: ls }).td; const dbl = Object.values(d.pieces || {}).find(x => x && !x._del && x.id !== p.id && x.jrn === p.jrn && x.ref && String(x.ref).trim().toUpperCase() === String(p.ref).trim().toUpperCase() && Math.abs(E.pieceTotaux(x).td - t) < 0.01);
      if (dbl) av.push("Doublon probable : la pièce " + (dbl.num || dbl.id) + " du " + E.fdate(dbl.date) + " a la même référence et le même montant."); }
    // règles tirées des textes de référence (CGI, SYSCOHADA, SYCEBNL, inventaire, fiches) : js/regles*.js
    if (typeof window !== "undefined" && window.REGLES && !opts.sansRegles) for (const m of window.REGLES.controler({ D: d, lignes: ls, date: p.date, lib: p.lib, piece: p.scan || null, source: opts.source || "saisie" })) if (m.niveau !== "info" && !av.includes(m.message)) av.push(m.message);
    return av;
  };

  // ---------- grand livre / balance ----------
  // référentiels ajoutés par js/secteurs.js (CIMA, SFD…) : classes de gestion et sens propres à leur plan
  const REF_X = {};
  E.estGestion = (c, d) => { const x = d && REF_X[d.ref]; if (x && x.gestion) return x.gestion(String(c || "")); const k = E.classe(c); return k === "6" || k === "7" || k === "8"; };
  // ---------- lettrage automatique ----------
  // Propose des groupes de lignes non lettrées qui se soldent, compte de tiers par compte de tiers et tiers par tiers :
  //  1. même référence (n° de facture repris dans le libellé du règlement, n° de pièce) ;
  //  2. même montant au débit et au crédit (le règlement le plus proche en date) ;
  //  3. un règlement qui couvre plusieurs factures (ou une facture réglée en plusieurs fois) ;
  //  4. reste du tiers soldé : toutes ses lignes restantes s'équilibrent.
  E.refsLigne = l => { const S = new Set(); if (l.num) S.add(String(l.num).toUpperCase()); const t = String(l.lib || "").toUpperCase().match(/\b[A-Z]{1,5}[-\/ ]?\d[\w\/-]{1,}|\b\d{3,}[\/-]\d{2,}[\w\/-]*/g) || []; t.forEach(x => S.add(x.replace(/\s+/g, ""))); return S; };
  E.lettrageAuto = (d, opt = {}) => {
    const r2 = x => Math.round(x * 100) / 100; const z = x => Math.abs(x) < 0.005;
    const veut = opt.filtre || (c => { const cpt = E.compte(d, c); return !!(cpt && cpt.lettrable); });
    const L = E._lignes(d).filter(l => !l.lettre && veut(l.compte) && (!opt.d2 || l.date <= opt.d2) && !z(l.d - l.c));
    const grp = {}; for (const l of L) { const k = l.compte + "|" + (l.tiers || ""); (grp[k] = grp[k] || []).push({ ...l, m: r2(l.d - l.c) }); }
    const out = []; let budget = opt.budget || 400000;
    for (const k in grp) {
      const ls = grp[k]; const pris = new Set(); const [compte, tiers] = k.split("|");
      const ajoute = (g, regle) => { g.forEach(l => pris.add(l)); out.push({ compte, tiers, regle, lignes: g.map(l => ({ pid: l.pid, i: l.i, date: l.date, num: l.num, lib: l.lib, m: l.m })), montant: r2(g.filter(l => l.m > 0).reduce((a, l) => a + l.m, 0)) }); };
      const libres = () => ls.filter(l => !pris.has(l));
      // 1. références communes
      const parRef = {}; for (const l of ls) for (const r of E.refsLigne(l)) (parRef[r] = parRef[r] || []).push(l);
      for (const r of Object.keys(parRef).sort((a, b) => parRef[a].length - parRef[b].length)) {
        const g = parRef[r].filter(l => !pris.has(l)); if (g.length < 2 || !g.some(l => l.m > 0) || !g.some(l => l.m < 0)) continue;
        if (z(g.reduce((a, l) => a + l.m, 0))) ajoute(g, "Référence " + r);
      }
      // 2. montants égaux et opposés : la ligne opposée la plus proche en date
      const deb = libres().filter(l => l.m > 0).sort((a, b) => a.date < b.date ? -1 : 1);
      for (const a of deb) { if (pris.has(a)) continue; let best = null, dist = 1e9; for (const b of ls) { if (pris.has(b) || b.m >= 0 || !z(a.m + b.m)) continue; const dd = Math.abs(E.days(a.date, b.date)); if (dd < dist) { dist = dd; best = b; } } if (best) ajoute([a, best], "Montant identique"); }
      // 3. une ligne = somme de plusieurs lignes opposées (recherche bornée, lignes les plus proches en date d'abord)
      const combine = (cible, cand) => { const C = cand.slice(0, 22); let sol = null; const dfs = (i, reste, pile) => { if (sol || --budget < 0) return; if (z(reste) && pile.length >= 2) { sol = pile.slice(); return; } if (pile.length >= 10 || i >= C.length) return; for (let j = i; j < C.length && !sol; j++) { const v = Math.abs(C[j].m); if (v - reste > 0.005) continue; pile.push(C[j]); dfs(j + 1, r2(reste - v), pile); pile.pop(); } }; dfs(0, Math.abs(cible.m), []); return sol; };
      for (const sens of [-1, 1]) for (const a of libres().filter(l => Math.sign(l.m) === sens).sort((x, y) => Math.abs(y.m) - Math.abs(x.m))) {
        if (pris.has(a) || budget < 0) continue; const cand = libres().filter(l => Math.sign(l.m) === -sens && Math.abs(l.m) < Math.abs(a.m) + 0.005).sort((x, y) => Math.abs(E.days(a.date, x.date)) - Math.abs(E.days(a.date, y.date)));
        const g = combine(a, cand); if (g) ajoute([a, ...g], g.length > 1 ? "Règlement de " + g.length + " lignes" : "Montant identique");
      }
      // 4. tout le reste du tiers s'équilibre
      const rs = libres(); if (rs.length >= 2 && z(rs.reduce((a, l) => a + l.m, 0)) && rs.some(l => l.m > 0) && rs.some(l => l.m < 0)) ajoute(rs, "Solde du tiers à zéro");
    }
    return out.sort((a, b) => a.compte < b.compte ? -1 : a.compte > b.compte ? 1 : (a.tiers < b.tiers ? -1 : 1));
  };
  E.grandLivre = (d, filtre, d1, d2) => {
    const L = E.lignesPour(d, d2); const out = []; let si = 0, sol = 0, td = 0, tc = 0;
    const ok = c => typeof filtre === "function" ? filtre(c) : (filtre.prefix ? c.startsWith(filtre.compte) : c === filtre.compte);
    for (const l of L) {
      if (!ok(l.compte) || l.date > d2) continue;
      const v = l.d - l.c;
      if (l.date < d1) { if (!E.estGestion(l.compte, d) || l.date >= d.exoDebut) si += v; continue; }
      if (E.estGestion(l.compte, d) && l.date < d.exoDebut) continue;
      sol = (out.length ? sol : si) + v; td += l.d; tc += l.c; out.push({ ...l, solde: sol });
    }
    return { lignes: out, soldeInitial: si, td, tc, soldeFinal: si + td - tc };
  };
  E.balance = (d, d1, d2, opt = {}) => {
    const map = {};
    for (const l of E.lignesPour(d, d2)) {
      if (l.date > d2) continue;
      const g = E.estGestion(l.compte, d);
      if (g && l.date < d.exoDebut) continue;
      const c = opt.niveau ? l.compte.slice(0, opt.niveau) : l.compte;
      const r = map[c] || (map[c] = { compte: c, ouv: 0, d: 0, c: 0 });
      if (l.date < d1 || (opt.ouverture && l.jrn === "AN" && l.date === d.exoDebut)) r.ouv += l.d - l.c; else { r.d += l.d; r.c += l.c; }
    }
    const rows = Object.values(map).map(r => { const s = r.ouv + r.d - r.c; return { ...r, lib: E.libCompte(d, r.compte), ouvD: r.ouv > 0 ? r.ouv : 0, ouvC: r.ouv < 0 ? -r.ouv : 0, sd: s > 0 ? s : 0, sc: s < 0 ? -s : 0 }; });
    rows.sort((a, b) => a.compte < b.compte ? -1 : 1);
    return rows;
  };
  E.totaux = (d, prefixes, d1, d2) => { let td = 0, tc = 0; for (const l of E.lignes(d)) { if (l.date < d1 || l.date > d2) continue; if (prefixes.some(p => l.compte.startsWith(p))) { td += l.d; tc += l.c; } } return { d: td, c: tc, s: td - tc }; };
  E.solde = (d, prefixes, d2, depuis) => { let s = 0; for (const l of E.lignesPour(d, d2)) { if (l.date > d2) continue; if (depuis && l.date < depuis) continue; if (prefixes.some(p => l.compte.startsWith(p))) s += l.d - l.c; } return s; };

  // ---------- états financiers (port de mEtat.bas) ----------
  E.etatsDisponibles = ref => { const s = new Set(); for (const r of root.SEED.etats) if (r[0] === ref) s.add(r[1]); return [...s]; };
  E.etat = (d, kind, d2, ref) => {
    ref = ref || d.ref;
    const soldes = {}; let res = 0;
    for (const l of E.lignesPour(d, d2)) {
      if (l.date > d2) continue;
      const v = l.d - l.c;
      if (E.estGestion(l.compte, d)) { if (l.date >= d.exoDebut) { res += v; soldes[l.compte] = (soldes[l.compte] || 0) + v; } }
      else soldes[l.compte] = (soldes[l.compte] || 0) + v;
    }
    const comptes = Object.keys(soldes);
    const signed = (n, sg) => { switch (sg) { case "D": return n; case "C": return -n; case "-D": return -n; case "C+": return n < 0 ? -n : 0; case "D+": return n > 0 ? n : 0; default: return n; } };
    const mapped = (mp, sg) => {
      if (!mp) return 0; const tk = mp.split(";").map(t => t.trim()).filter(Boolean); let s = 0;
      for (const a of comptes) { let pos = false, neg = false; for (const t of tk) { if (t[0] === "!") { if (a.startsWith(t.slice(1))) neg = true; } else if (t[0] !== "@") { if (a.startsWith(t)) pos = true; } } if (pos && !neg) s += signed(soldes[a], sg); }
      if (tk.includes("@RESULTAT")) s += signed(res, sg);
      return s;
    };
    const rows = root.SEED.etats.filter(r => r[0] === ref && r[1] === kind).sort((a, b) => a[3] - b[3]).map(r => ({ section: r[2], ordre: r[3], lib: r[4], ind: r[5], style: r[6], map: r[7], sg: r[8], code: r[9], amo: r[10], done: false, brut: 0, am: 0, net: 0 }));
    const idx = {}; rows.forEach((r, i) => idx[r.code] = i);
    const ev = i => {
      const r = rows[i]; if (r.done) return; r.done = true;
      if (r.map.startsWith("=")) {
        const f = r.map.slice(1); let sg = 1, tok = "";
        for (let p = 0; p <= f.length; p++) { const ch = p === f.length ? "+" : f[p]; if (ch === "+" || ch === "-") { if (tok && idx[tok] != null) { ev(idx[tok]); const k = rows[idx[tok]]; r.brut += sg * k.brut; r.am += sg * k.am; r.net += sg * k.net; } tok = ""; sg = ch === "-" ? -1 : 1; } else tok += ch; }
      } else { r.brut = mapped(r.map, r.sg); r.am = r.amo ? mapped(r.amo, "C") : 0; r.net = r.brut - r.am; }
    };
    rows.forEach((_, i) => ev(i));
    return { rows, resultat: -res };
  };
  E.ecartBilan = (d, d2, ref) => { const a = E.etat(d, "BILAN_ACTIF", d2, ref).rows, p = E.etat(d, "BILAN_PASSIF", d2, ref).rows; if (!a.length || !p.length) return 0; return E.round(a[a.length - 1].net - p[p.length - 1].net, 2); };

  // ---------- indicateurs ----------
  // familles de comptes selon le plan du dossier (les mêmes que dans les états financiers)
  const FAM_SY = { ca: ["70"], achats: ["60"], services: ["61", "62", "63"], perso: ["66"], dot: ["681", "691", "687", "697", "659", "85"], rep: ["791", "797", "798", "799", "759", "86"], vnc: ["81", "654"], ces: ["82", "754"], tvaV: ["443"], tvaA: ["445"],
    stock: ["3"], clients: ["41"], fourn: ["40"], tiers: ["40", "41", "42", "43", "44", "45", "46", "47", "48"], depr: ["39", "49"], cp: ["10", "11", "12", "13", "14", "15"], treso: ["5"] };
  const FAM_PCG = { ...FAM_SY, services: ["61", "62"], perso: ["64"], dot: ["68"], rep: ["78"], vnc: ["657", "675"], ces: ["757", "775"], tvaV: ["4457"], tvaA: ["4456"], cp: ["10", "11", "12", "13", "14"] };
  const FAM_CGNC = { ca: ["711", "712"], achats: ["611", "612"], services: ["613", "614"], perso: ["617"], dot: ["619", "639", "659"], rep: ["719", "739", "759"], vnc: ["651"], ces: ["751"], tvaV: ["4455"], tvaA: ["3455"],
    stock: ["31"], clients: ["342"], fourn: ["441"], tiers: ["34", "35", "44", "45"], depr: ["39"], cp: ["11", "13"], treso: ["51", "55", "59"] };
  E.familles = d => REF_X[d.ref] && REF_X[d.ref].familles ? REF_X[d.ref].familles : ["SYSCOHADA", "SYCEBNL", "SMT"].includes(d.ref || "SYSCOHADA") ? FAM_SY : d.ref === "CGNC" ? FAM_CGNC : FAM_PCG;
  // produit ou charge, activités hors exploitation (classe 8 du SYSCOHADA) comprises : même résultat que les états financiers
  E.natureGestion = (c, d) => { c = String(c); const x = d && REF_X[d.ref]; if (x && x.nature) return x.nature(c); return c[0] === "7" || /^8[2468]/.test(c) ? "P" : c[0] === "6" || /^8[135790]/.test(c) ? "C" : ""; };
  E.indicateurs = (d, d1, d2) => {
    const K = E.familles(d); const dans = (c, L) => L.some(p => c.startsWith(p));
    const per = E.lignesPour(d, d2).filter(l => l.date >= d1 && l.date <= d2 && l.jrn !== "AN");
    const mvt = L => per.filter(l => dans(l.compte, L)).reduce((s, l) => s + l.d - l.c, 0);
    let prod = 0, ch = 0, hao = false; for (const l of per) { const n = E.natureGestion(l.compte, d); if (!n) continue; if (l.compte[0] === "8") hao = true; if (n === "P") prod += l.c - l.d; else ch += l.d - l.c; }
    const res = prod - ch, ca = -mvt(K.ca), achats = mvt(K.achats), services = mvt(K.services);
    const dot = mvt(K.dot), caf = res + dot + mvt(K.rep) + mvt(K.vnc) + mvt(K.ces); // dotations et valeurs comptables cédées ajoutées ; reprises et prix de cession (créditeurs) retranchés
    const bal = E.balance(d, d.exoDebut < d1 ? d.exoDebut : d1, d2); const sB = (pref, sens) => bal.filter(r => dans(r.compte, pref)).reduce((s, r) => s + (sens === "D" ? r.sd : sens === "C" ? r.sc : r.sd - r.sc), 0);
    const treso = sB(K.treso), tresoActif = sB(K.treso, "D"), tresoPassif = sB(K.treso, "C");
    const stock = sB(K.stock), clients = sB(K.clients, "D"), fourn = sB(K.fourn, "C");
    const resExo = -bal.filter(r => E.estGestion(r.compte, d)).reduce((s, r) => s + r.sd - r.sc, 0); const cp = -sB(K.cp) + resExo;
    const depr = K.depr.filter(p => p !== "39" || !K.stock.includes("3")); const actifCirc = stock + sB(K.tiers, "D") + sB(depr), dettesCT = sB(K.tiers, "C") + tresoPassif;
    // délais : rapportés aux jours d'activité du dossier (un dossier commencé en octobre n'a pas 350 jours de ventes), TTC sur TTC
    const op = per.length ? per.reduce((m, l) => l.date < m ? l.date : m, per[0].date).slice(0, 7) + "-01" : d1; const aAN = E.lignesPour(d, d2).some(l => l.jrn === "AN" && l.date >= d.exoDebut);
    const jours = Math.max(1, E.days(aAN || op < d1 ? d1 : op, d2) + 1); const horsDecl = L => per.filter(l => dans(l.compte, L) && !/^Déclaration/.test(((l.piece || {}).origine || {}).type || "")).reduce((s, l) => s + l.d - l.c, 0);
    const caTTC = ca - horsDecl(K.tvaV), achatsTTC = achats + services + horsDecl(K.tvaA); const stockModule = Object.values(d.articles || {}).filter(a => a && !a._del && !a.service).reduce((s, a) => s + E.stockEtat(d, a.id, d2).valeur, 0);
    const masse = mvt(K.perso); const pos = (a, b) => b > 0 ? a / b : null;
    const nonCompta = stockModule > 1 && Math.abs(stock) < 1 ? "Stock de " + E.fmt(stockModule, 0) + " non comptabilisé : la marge et la rotation ne sont pas représentatives." : "";
    return {
      prod, ch, res, ca, treso, hao, caf, cp, jours, stockNonComptabilise: nonCompta ? stockModule : 0,
      ratios: [
        ["Rentabilité", [["Chiffre d'affaires", ca, "m"], ["Marge brute", pos(ca - achats, ca), "%", nonCompta || "Chiffre d'affaires moins achats consommés, sur le chiffre d'affaires"], ["Marge nette", pos(res, ca), "%", ca > 0 && res > ca ? "Marge nette supérieure à 100 % : le résultat vient surtout de subventions ou d'autres produits, pas des ventes." : "Résultat sur le chiffre d'affaires"], ["Capacité d'autofinancement", caf, "m", "Résultat, plus dotations, moins reprises, hors cessions"], ["Rentabilité financière", pos(res, cp), "%", cp > 0 ? "Résultat sur les capitaux propres" : "Non calculable : les capitaux propres sont nuls ou négatifs (" + E.fmt(cp, 0) + ")"]]],
        ["Liquidité", [["Trésorerie nette", treso, "m"], ["Liquidité générale", pos(actifCirc + tresoActif, dettesCT), "x", "Actif circulant et trésorerie, sur les dettes à court terme"], ["Liquidité immédiate", pos(tresoActif, dettesCT), "x", "Trésorerie, sur les dettes à court terme"], ["BFR (stocks + clients − fournisseurs)", stock + clients - fourn, "m"]]],
        ["Cycle d'exploitation", [["Délai clients (jours)", ca > 0 ? clients / caTTC * jours : null, "j", "Sur " + jours + " jours d'activité, toutes taxes comprises"], ["Délai fournisseurs (jours)", achatsTTC > 0 ? fourn / achatsTTC * jours : null, "j", "Sur les achats et services, toutes taxes comprises"], ["Rotation du stock (jours)", achats > 0 && stock > 0 ? stock / achats * jours : null, "j", nonCompta || "Stock comptable, sur les achats consommés"]]],
        ["Charges et productivité", [["Masse salariale", masse, "m"], ["Masse salariale / CA", pos(masse, ca), "%"], ["Dotations aux amortissements", dot, "m", "Amortissements, provisions et dépréciations"]]],
      ],
    };
  };
  E.mensuel = (d, d2, n = 12) => {
    const y = +d2.slice(0, 4), m = +d2.slice(5, 7); const lab = [], p = [], c = [], keys = [];
    for (let i = n - 1; i >= 0; i--) { let mm = m - i, yy = y; while (mm < 1) { mm += 12; yy--; } keys.push(yy + "-" + String(mm).padStart(2, "0")); lab.push(["Janv.","Févr.","Mars","Avr.","Mai","Juin","Juil.","Août","Sept.","Oct.","Nov.","Déc."][mm - 1]); p.push(0); c.push(0); }
    for (const l of E.lignes(d)) { const k = keys.indexOf(l.date.slice(0, 7)); if (k < 0) continue; const g = E.natureGestion(l.compte, d); if (g === "P") p[k] += l.c - l.d; else if (g === "C") c[k] += l.d - l.c; }
    return { lab, p, c };
  };

  // ---------- taxes ----------
  E.taxes = d => Object.values(d.taxes || {}).filter(t => !t._del && t.statut !== "Inactif");
  E.tauxTVA = (d, sens) => { const s = new Set(); for (const t of E.taxes(d)) if (t.type === "TVA" && (!sens || t.sens === sens)) s.add(E.round(t.taux * 100, 4)); return [...s].sort((a, b) => b - a); };
  E.tvaDefaut = d => { if (d && d.fiscal && d.fiscal.assujettiTVA === false) return 0; const r = E.tauxTVA(d, "Vente"); return r.length ? r[0] : 0; }; // entreprise non assujettie (TPS, exonérée) : pas de TVA facturée
  E.tauxAIB = d => { const s = new Set(); for (const t of E.taxes(d)) if (String(t.type).toUpperCase() === "AIB") s.add(E.round(t.taux * 100, 4)); return [...s].sort((a, b) => a - b); };
  E.compteTVA = (d, typ, rate) => { const sens = typ === "V" ? "Vente" : "Achat"; for (const t of E.taxes(d)) if (t.type === "TVA" && t.sens === sens && Math.abs(t.taux * 100 - rate) < 1e-4 && t.compte) return t.compte; return E.liaison(d, typ === "V" ? 3 : 6); };

  // ---------- factures ----------
  // 3.35 : frais ajoutés à une vente ou à un achat (livraison, transport, emballage, manutention, installation, autres)
  // vente : produit accessoire, SYSCOHADA 7071 « Ports, emballages perdus et autres frais facturés » (TVA comme la vente) ;
  // achat : frais accessoires incorporés au coût des marchandises (6015 « Frais sur achats »), répartis sur le coût des articles stockés,
  // ou, s'ils ne sont pas incorporés, charge de transport sur achats (611) ou autre compte choisi.
  E.FRAIS = { livraison: "Frais de livraison", transport: "Frais de transport", emballage: "Frais d'emballage", manutention: "Frais de manutention", installation: "Frais d'installation", douane: "Frais de douane et de transit", autre: "Autres frais" };
  E.compteFrais = (d, sens, type, incorpore = true) => { const ex = c => !d.plan || !!d.plan[c] || Object.keys(d.plan || {}).some(k => k.startsWith(c));
    if (sens === "V") return ["7071", "707"].find(ex) || E.liaison(d, 2);
    if (incorpore) return ["6015", "601"].find(ex) || E.liaison(d, 5);
    return (type === "douane" ? ["6014", "6015"] : ["611", "6181", "6015"]).find(ex) || E.liaison(d, 5); };
  E.ligneFrais = (d, sens, o = {}) => { const type = E.FRAIS[o.type] ? o.type : "autre"; const m = E.num(o.montant); if (!(m > 0)) throw new Error("Indiquez le montant des frais (hors taxes).");
    const inc = sens === "A" && o.incorpore !== false;
    return { article: "", des: String(o.des || "").trim() || E.FRAIS[type], qte: 1, pu: E.round(m, 6), remise: 0, tva: o.tva === undefined || o.tva === null ? "" : String(o.tva),
      compte: o.compte || E.compteFrais(d, sens, type, inc), liaison: "cpt", frais: type, ...(inc ? { fraisAccessoires: true } : {}) }; };
  E.ligneHT = (l, dec) => E.round(E.num(l.qte) * E.num(l.pu) * (1 - E.num(l.remise) / 100), dec);
  E.ligneTaxeEtat = (d, f, l) => { const c = String(l.compte || (l.article && d.articles && d.articles[l.article] && (f.type === "A" ? d.articles[l.article].cAchat : d.articles[l.article].cVente)) || ""); return /^44/.test(c) && !/^44[35]/.test(c); };
  E.facTotaux = (d, f) => {
    const dec = E.facEnDevise(d, f) ? E.decDevise(f.devise) : E.dec(d); let ht = 0; const tv = {};
    // taxe spécifique ou taxe de séjour (compte 44 hors TVA) : comme le calcule l'e-MCF de la DGI, elle suit l'article qui la précède
    // (le premier article si elle est en tête) : soumise à la TVA de cet article (CGI : la base de la TVA comprend les autres impôts et taxes)
    // et comprise dans la base de l'AIB (valeur hors TVA de l'opération)
    const L = f.lignes || []; const taux = l => l.exonere ? 0 : l.tva === "" || l.tva == null ? E.num(f.tvaDef) : E.num(l.tva);
    const art = L.find(l => !E.ligneTaxeEtat(d, f, l)); let prec = art ? taux(art) : null;
    for (const l of L) { const h = E.ligneHT(l, dec); ht += h; let r;
      if (E.ligneTaxeEtat(d, f, l)) r = prec == null ? taux(l) : prec; else { r = taux(l); prec = r; }
      tv[r] = (tv[r] || 0) + h; }
    const baseAib = ht;
    let tva = 0; const vent = [];
    for (const r of Object.keys(tv)) { const m = E.round(tv[r] * r / 100, dec); tva += m; vent.push({ taux: +r, base: tv[r], montant: m }); }
    const ttc = ht + tva; const aib = E.round(baseAib * E.num(f.aib) / 100, dec);
    return { ht: E.round(ht, dec), tva: E.round(tva, dec), ttc: E.round(ttc, dec), aib, net: E.round(ttc + aib, dec), vent };
  };
  // ---------- devises ----------
  // une facture peut être libellée dans une autre devise : 1 unité de devise = « taux » unités de la monnaie du dossier (taux du jour de la facture)
  E.facEnDevise = (d, f) => !!(f && f.devise && f.devise !== d.devise && E.num(f.taux) > 0);
  E.facTaux = (d, f) => E.facEnDevise(d, f) ? E.num(f.taux) : 1;
  // parités fixes officielles : 1 devise = … monnaie du dossier (null si le cours est flottant)
  const PARITES = { "EUR>XOF": 655.957, "EUR>XAF": 655.957, "EUR>KMF": 491.96775, "USD>DJF": 177.721, "XOF>XAF": 1, "XAF>XOF": 1 };
  E.pariteFixe = (dev, local) => { if (!dev || !local || dev === local) return null; if (PARITES[dev + ">" + local]) return PARITES[dev + ">" + local]; if (PARITES[local + ">" + dev]) return Math.round(1 / PARITES[local + ">" + dev] * 1e8) / 1e8;
    const viaEur = (a, b) => PARITES["EUR>" + a] && PARITES["EUR>" + b] ? PARITES["EUR>" + b] / PARITES["EUR>" + a] : null; return viaEur(dev, local) ? Math.round(viaEur(dev, local) * 1e8) / 1e8 : null; };
  E.decDevise = dev => E.DEVISES_SANS_DEC.includes(dev) ? 0 : 2;
  // comptes de change selon le référentiel (pris dans le plan du dossier quand ils existent)
  E.comptesChange = d => {
    let R = { SYSCOHADA: ["676", "776", "478", "479", "6971", "194", "7971"], SYCEBNL: ["676", "776", "478", "479", "6971", "194", "7971"], PCG: ["656", "756", "476", "477", "6865", "1515", "7865"], PCGMG: ["656", "756", "476", "477", "6865", "1515", "7865"], CGNC: ["633", "733", "370", "470", "", "", ""], CAGAAP: ["666", "766", "476", "477", "", "", ""], USGAAP: ["666", "766", "476", "477", "", "", ""], IFRS: ["666", "766", "476", "477", "", "", ""] }[d.ref] || ["676", "776", "478", "479", "", "", ""];
    if (REF_X[d.ref] && REF_X[d.ref].change) R = REF_X[d.ref].change;
    const ex = c => { if (!c) return ""; if (!d.plan || d.plan[c]) return c; const p = Object.keys(d.plan).filter(k => k.startsWith(c) || c.startsWith(k)).sort((a, b) => b.length - a.length)[0]; return p || ""; };
    const [perte, gain, ecaActif, ecaPassif, dotation, provision, reprise] = R.map(ex);
    return { perte: E.liaison(d, 27) || perte || "676", gain: E.liaison(d, 28) || gain || "776",
      ecaActif: E.liaison(d, 39) || ecaActif, ecaPassif: E.liaison(d, 40) || ecaPassif,
      dotation: E.liaison(d, 41) || dotation, provision: E.liaison(d, 42) || provision, reprise: E.liaison(d, 43) || reprise };
  };
  // montant d'un règlement dans la devise de sa facture
  E.regDev = (d, r) => { const f = r.facture && d.factures && d.factures[r.facture]; if (!E.facEnDevise(d, f)) return E.num(r.montant); return r.montantDev != null && r.montantDev !== "" ? E.num(r.montantDev) : E.num(r.montant) / E.facTaux(d, f); };
  // part d'un règlement imputée sur une facture : règlement d'une seule facture (r.facture) ou de plusieurs pièces à la fois (r.imputations)
  const PAIE = new WeakMap(); // total réglé par facture, recalculé quand le dossier change (liste des ventes rapide avec des milliers de factures)
  E.facPaye = (d, f) => {
    const calc = () => { const m = new Map(); const add = (k, v) => m.set(k, (m.get(k) || 0) + v);
      for (const r of Object.values(d.reglements || {})) { if (!r || r._del) continue; if (r.facture) add(r.facture, E.regDev(d, r)); else for (const x of r.imputations || []) if (x.facture) add(x.facture, E.num(x.montant)); } return m; };
    if (d.__rev === undefined) return calc().get(f.id) || 0;
    let c = PAIE.get(d); if (!c || c.rev !== d.__rev) { c = { rev: d.__rev, m: calc() }; PAIE.set(d, c); }
    return c.m.get(f.id) || 0;
  };
  E.facDec = (d, f) => E.facEnDevise(d, f) ? E.decDevise(f.devise) : E.dec(d);
  E.facReste = (d, f) => E.round(E.facTotaux(d, f).net - E.facPaye(d, f), E.facDec(d, f));
  // contre-valeur dans la monnaie du dossier au taux de la facture (lignes, TVA, AIB arrondies séparément ; le tiers reçoit le total)
  E.facLocal = (d, f) => {
    const t = E.facTotaux(d, f); if (!E.facEnDevise(d, f)) return { ...t, taux: 1, parCompte: null };
    const k = E.facTaux(d, f), dec = E.dec(d), R = x => E.round(x * k, dec);
    const vent = t.vent.map(v => ({ ...v, base: R(v.base), montant: R(v.montant) })); const tva = vent.reduce((a, v) => a + v.montant, 0);
    const ht = R(t.ht), aib = R(t.aib); return { ht, tva: E.round(tva, dec), ttc: E.round(ht + tva, dec), aib, net: E.round(ht + tva + aib, dec), vent, taux: k, dev: t };
  };
  E.facStatut = (d, f) => {
    if (f.nature === "DV") return f.statut || "Brouillon";
    if (f.statut === "Validée") return "Validée"; // 3.31 : enregistrée et validée, pas encore comptabilisée
    if (f.statut !== "Comptabilisée") return "Brouillon";
    const t = E.facTotaux(d, f).net, p = E.facPaye(d, f);
    if (p >= t - 0.005) return "Payée";
    if (p > 0) return "Partielle";
    if (f.echeance && f.echeance < E.today()) return "En retard";
    return "Non réglée";
  };
  E.tiersCompte = (d, code, def) => { const t = d.tiers[code]; return (t && t.compte) || def; };
  E.facEcriture = (d, f) => {
    const enDev = E.facEnDevise(d, f), k = E.facTaux(d, f);
    const t = E.facLocal(d, f), av = f.nature === "AV", L = [], tiers = d.tiers[f.tiers];
    const lib = (av ? "Avoir " : "Facture ") + f.num + " " + (tiers ? tiers.nom : "") + (enDev ? " · " + E.fmt(t.dev.net, E.decDevise(f.devise)) + " " + f.devise + " à " + E.fmt(k, 6).replace(/[.,]?0+$/, "") : "");
    const add = (compte, td, tc, tr, sec) => { const an = sec || f.section; if (E.round(td, 6) || E.round(tc, 6)) L.push({ compte, tiers: tr || "", lib, d: E.round(td, 6), c: E.round(tc, 6), ...(an && /^[678]/.test(compte) ? { ana: an } : {}) }); };
    const htCompte = l => (l.compte) || (l.article && d.articles[l.article] && (f.type === "V" ? d.articles[l.article].cVente : d.articles[l.article].cAchat)) || E.liaison(d, f.type === "V" ? 2 : 5);
    const htParCompte = {}; const dec = E.dec(d);
    for (const l of f.lignes) { const c = htCompte(l) + (l.section ? "|" + l.section : ""); htParCompte[c] = (htParCompte[c] || 0) + E.ligneHT(l, enDev ? 6 : dec); }
    if (enDev) { // conversion des montants HT par compte, l'écart d'arrondi est porté sur le plus gros compte pour retomber sur le HT converti
      const ks = Object.keys(htParCompte); let tot = 0; for (const c of ks) { htParCompte[c] = E.round(htParCompte[c] * k, dec); tot += htParCompte[c]; }
      const big = ks.sort((a, b) => htParCompte[b] - htParCompte[a])[0]; if (big) htParCompte[big] = E.round(htParCompte[big] + t.ht - tot, dec);
    }
    const ab = t.aib;
    if (f.type === "V") {
      const cc = E.tiersCompte(d, f.tiers, E.liaison(d, 1));
      av ? add(cc, 0, t.net, f.tiers) : add(cc, t.net, 0, f.tiers);
      for (const k in htParCompte) { const [c, sec] = k.split("|"); av ? add(c, htParCompte[k], 0, "", sec) : add(c, 0, htParCompte[k], "", sec); }
      for (const v of t.vent) if (v.montant) { const c = E.compteTVA(d, "V", v.taux); av ? add(c, v.montant, 0) : add(c, 0, v.montant); }
      if (ab > 0) av ? add(E.liaison(d, 19), ab, 0) : add(E.liaison(d, 19), 0, ab);
      else if (ab < 0) av ? add(E.liaison(d, 20), 0, -ab) : add(E.liaison(d, 20), -ab, 0);
    } else {
      for (const k in htParCompte) { const [c, sec] = k.split("|"); av ? add(c, 0, htParCompte[k], "", sec) : add(c, htParCompte[k], 0, "", sec); }
      for (const v of t.vent) if (v.montant) { const c = E.compteTVA(d, "A", v.taux); av ? add(c, 0, v.montant) : add(c, v.montant, 0); }
      if (ab > 0) av ? add(E.liaison(d, 20), 0, ab) : add(E.liaison(d, 20), ab, 0);
      else if (ab < 0) av ? add(E.liaison(d, 19), -ab, 0) : add(E.liaison(d, 19), 0, -ab);
      const cf = E.tiersCompte(d, f.tiers, E.liaison(d, 4));
      av ? add(cf, t.net, 0, f.tiers) : add(cf, 0, t.net, f.tiers);
    }
    return { jrn: E.jrnDefaut(d, f.type === "V" ? "ventes" : "achats"), date: f.date, lib, lignes: L };
  };
  E.regEcriture = (d, r) => {
    const tiers = d.tiers[r.tiers]; const enc = r.sens === "Encaissement";
    const ct = E.tiersCompte(d, r.tiers, E.liaison(d, enc ? 1 : 4));
    const tr = r.compteTreso || (r.mode === "Espèces" ? E.liaison(d, 8) : E.liaison(d, 7));
    const jrn = E.journalTreso(d, tr);
    const f = r.facture && d.factures && d.factures[r.facture];
    const lib = (r.lib || (enc ? "Encaissement " : "Décaissement ") + (tiers ? tiers.nom : ""));
    const m = E.num(r.montant);
    if (r.imputations && r.imputations.length) {
      // une seule ligne de trésorerie (elle se pointe avec le relevé) et une ligne de tiers par pièce réglée (elle se lettre avec sa pièce)
      const L = r.imputations.map(x => { const v = E.num(x.montant), l = { compte: x.compte || ct, tiers: r.tiers, lib: "Règlement " + (x.num || x.lib || "") }; return enc ? { ...l, d: 0, c: v } : { ...l, d: v, c: 0 }; });
      const reste = E.round(m - r.imputations.reduce((s, x) => s + E.num(x.montant), 0), 2);
      if (reste > 0.004) L.push({ compte: ct, tiers: r.tiers, lib: "Acompte · " + lib, d: enc ? 0 : reste, c: enc ? reste : 0 });
      return { jrn, date: r.date, lib, lignes: enc ? [{ compte: tr, d: m, c: 0, lib }, ...L] : [...L, { compte: tr, d: 0, c: m, lib }] };
    }
    if (!E.facEnDevise(d, f)) {
      const L = enc ? [{ compte: tr, d: m, c: 0, lib }, { compte: ct, tiers: r.tiers, d: 0, c: m, lib }] : [{ compte: ct, tiers: r.tiers, d: m, c: 0, lib }, { compte: tr, d: 0, c: m, lib }];
      return { jrn, date: r.date, lib, lignes: L };
    }
    // facture en devise : la trésorerie reçoit la contre-valeur au taux du jour ; le tiers est soldé à la valeur historique
    // (taux de la facture) ; la différence est un gain ou une perte de change réalisé
    const dec = E.dec(d), H = E.regHistorique(d, r), cc = E.comptesChange(d);
    const libD = lib + " · " + E.fmt(E.regDev(d, r), E.decDevise(f.devise)) + " " + f.devise;
    const L = enc ? [{ compte: tr, d: m, c: 0, lib: libD }, { compte: ct, tiers: r.tiers, d: 0, c: H, lib: libD }] : [{ compte: ct, tiers: r.tiers, d: H, c: 0, lib: libD }, { compte: tr, d: 0, c: m, lib: libD }];
    const ec = E.round(enc ? m - H : H - m, dec); // > 0 : gain
    if (ec > 0) L.push({ compte: cc.gain, d: 0, c: ec, lib: "Gain de change " + (f.num || "") });
    else if (ec < 0) L.push({ compte: cc.perte, d: -ec, c: 0, lib: "Perte de change " + (f.num || "") });
    return { jrn, date: r.date, lib, lignes: L };
  };
  // valeur historique (taux de la facture) de la part de facture réglée ; le dernier règlement solde exactement la créance ou la dette
  E.regHistorique = (d, r) => {
    const f = d.factures[r.facture]; const dec = E.dec(d), k = E.facTaux(d, f), dev = E.regDev(d, r);
    const autres = Object.values(d.reglements || {}).filter(x => !x._del && x.facture === f.id && x.id !== r.id);
    const resteDev = E.facTotaux(d, f).net - autres.reduce((a, x) => a + E.regDev(d, x), 0) - dev;
    if (Math.abs(resteDev) < 0.005) return E.round(E.facLocal(d, f).net - autres.reduce((a, x) => a + E.round(E.regDev(d, x) * k, dec), 0), dec);
    return E.round(dev * k, dec);
  };
  // écarts de conversion à la clôture : créances et dettes en devise non réglées, réévaluées au cours de clôture.
  // Perte latente → écart actif (+ provision pour risque de change si le plan la prévoit) ; gain latent → écart passif (non constaté en résultat).
  // L'écriture est contre-passée au 1er jour de l'exercice suivant.
  E.ecartsConversion = (d, date, cours) => {
    const dec = E.dec(d), cc = E.comptesChange(d); const L = []; const det = []; let perteLat = 0;
    for (const f of Object.values(d.factures || {})) {
      if (f._del || f.statut !== "Comptabilisée" || f.nature === "DV" || !E.facEnDevise(d, f) || f.date > date) continue;
      const c = E.num(cours[f.devise]); if (!(c > 0)) continue;
      const pay = Object.values(d.reglements || {}).filter(x => !x._del && x.facture === f.id && x.date <= date).reduce((a, x) => a + E.regDev(d, x), 0);
      const resteDev = E.facTotaux(d, f).net - pay; if (Math.abs(resteDev) < 0.005) continue;
      const sg = f.nature === "AV" ? -1 : 1; const histo = E.round(sg * resteDev * E.facTaux(d, f), dec), neuf = E.round(sg * resteDev * c, dec); const ec = E.round(neuf - histo, dec); if (!ec) continue;
      const vente = f.type === "V"; const ct = E.tiersCompte(d, f.tiers, E.liaison(d, vente ? 1 : 4));
      const perte = vente ? ec < 0 : ec > 0; const a = Math.abs(ec); const lib = "Écart de conversion " + f.num + " (" + E.fmt(resteDev, E.decDevise(f.devise)) + " " + f.devise + " à " + c + ")";
      if (vente) { if (perte) L.push({ compte: cc.ecaActif, d: a, c: 0, lib }, { compte: ct, tiers: f.tiers, d: 0, c: a, lib }); else L.push({ compte: ct, tiers: f.tiers, d: a, c: 0, lib }, { compte: cc.ecaPassif, d: 0, c: a, lib }); }
      else { if (perte) L.push({ compte: cc.ecaActif, d: a, c: 0, lib }, { compte: ct, tiers: f.tiers, d: 0, c: a, lib }); else L.push({ compte: ct, tiers: f.tiers, d: a, c: 0, lib }, { compte: cc.ecaPassif, d: 0, c: a, lib }); }
      if (perte) perteLat += a; det.push({ facture: f.num, tiers: f.tiers, devise: f.devise, resteDev, tauxFacture: E.facTaux(d, f), cours: c, ecart: perte ? -a : a });
    }
    if (perteLat && cc.dotation && cc.provision) L.push({ compte: cc.dotation, d: perteLat, c: 0, lib: "Provision pour perte de change" }, { compte: cc.provision, d: 0, c: perteLat, lib: "Provision pour perte de change" });
    const pieces = []; if (L.length) {
      pieces.push({ jrn: E.jrnDefaut ? E.jrnDefaut(d, "od") : "OD", date, lib: "Écarts de conversion au " + E.fdate(date), lignes: L });
      const lendemain = E.addDays(date, 1); const inv = L.filter(l => l.compte !== cc.dotation && l.compte !== cc.provision).map(l => ({ ...l, d: l.c, c: l.d, lib: "Contre-passation · " + l.lib }));
      if (perteLat && cc.reprise && cc.provision) inv.push({ compte: cc.provision, d: perteLat, c: 0, lib: "Reprise de provision pour perte de change" }, { compte: cc.reprise, d: 0, c: perteLat, lib: "Reprise de provision pour perte de change" });
      pieces.push({ jrn: E.jrnDefaut ? E.jrnDefaut(d, "od") : "OD", date: lendemain, lib: "Contre-passation des écarts de conversion au " + E.fdate(date), lignes: inv });
    }
    return { pieces, detail: det, perteLatente: perteLat };
  };

  // ---------- stock (CMUP) ----------
  E.conversionAchat = a => { const n = E.num(a && a.conversionAchat); return n > 0 ? n : 1; };
  E.qteStockAchat = (a, qte) => E.num(qte) * E.conversionAchat(a);
  E.coutUnitaireAchat = a => {
    if (!a) return 0;
    const cout = a.coutAchat == null || a.coutAchat === "" ? E.num(a.cout) : E.num(a.coutAchat);
    return cout / E.conversionAchat(a);
  };
  E.margeArticle = a => {
    const cout = E.coutUnitaireAchat(a), prix = E.num(a && a.prix);
    return { cout, marge: prix - cout, taux: prix > 0 ? (prix - cout) / prix * 100 : null };
  };
  // quantité qu'on peut sortir à une date sans rendre le stock négatif, ce jour-là ou plus tard (sortie antidatée avant d'autres ventes)
  E.stockDisponible = (d, artId, date, sauf) => {
    const par = {}; for (const m of Object.values(d.mouvements || {})) { if (!m || m._del || m.article !== artId || (sauf && sauf(m))) continue; const q = E.num(m.qte); par[m.date] = (par[m.date] || 0) + (m.type === "Sortie" ? -q : q); }
    let q = 0, min = null; for (const j of Object.keys(par).sort()) { if (date && j > date && min === null) min = q; q += par[j]; if (!date || j >= date) min = min === null ? q : Math.min(min, q); }
    return E.round(min === null ? q : min, 6);
  };
  E.stockEtat = (d, artId, jusquA) => {
    let q = 0, val = 0; const mv = Object.values(d.mouvements || {}).filter(m => !m._del && m.article === artId && (!jusquA || m.date <= jusquA)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a._t || 0) - (b._t || 0));
    for (const m of mv) {
      const qq = E.num(m.qte);
      if (m.type === "Entrée") { val += qq * E.num(m.cout); q += qq; }
      else if (m.type === "Sortie") { const cm = q ? val / q : 0; q -= qq; val -= qq * cm; }
      // ajustement : un manquant sort au coût moyen du moment, comme toute sortie ; un excédent entre à son coût, sinon au coût moyen
      else { const cm = q > 0 ? val / q : E.num(m.cout); q += qq; val += qq * (qq < 0 ? cm : E.num(m.cout) || cm); }
      if (Math.abs(q) < 1e-9) { q = 0; val = Math.max(0, val) < 1e-6 ? 0 : val; }
    }
    return { qte: q, valeur: val, cmup: q > 0 ? val / q : E.coutUnitaireAchat(d.articles[artId]) };
  };

  // ---------- encours tiers : balance âgée et prévision de trésorerie ----------
  // encours ouverts par tiers à une date : les règlements soldent d'abord les factures les plus anciennes (premier entré,
  // premier sorti) ; le reste dû correspond donc aux pièces les plus récentes. sens "C" : clients (411), "F" : fournisseurs (401).
  E.encoursTiers = (d, sens, date) => {
    date = date || E.today(); const pref = sens === "F" ? "401" : "411"; const sg = sens === "F" ? -1 : 1; const par = {};
    for (const l of E.lignesPour(d, date)) { if (l.date > date || !String(l.compte).startsWith(pref)) continue; const k = l.tiers || l.compte; (par[k] = par[k] || []).push(l); }
    const out = [];
    for (const [k, ls] of Object.entries(par)) {
      const solde = E.round(ls.reduce((x, l) => x + sg * (l.d - l.c), 0), 2); const t = (d.tiers || {})[k]; const delai = E.num((t || {}).delai) || 30;
      if (Math.abs(solde) < 0.5) continue;
      const pieces = []; if (solde > 0) { let reste = solde; for (const l of ls.slice().reverse()) { const m = sg * (l.d - l.c); if (m <= 0) continue; const x = Math.min(m, reste); const ech = l.piece.echeance || E.addDays(l.date, delai); pieces.push({ date: l.date, echeance: ech, num: l.num, lib: l.lib, montant: E.round(x, 2) }); reste = E.round(reste - x, 2); if (reste <= 0) break; } }
      out.push({ tiers: k, nom: t ? t.nom : k, compte: ls[0].compte, solde, avance: solde < 0 ? -solde : 0, pieces, delai });
    }
    return out.sort((a, b) => b.solde - a.solde);
  };
  // solde comptable de chaque tiers à la fin de l'exercice affiché. Après une clôture, les à-nouveaux portent déjà les soldes
  // antérieurs : additionner aussi les écritures de l'exercice clos compterait chaque solde deux fois.
  E.soldesTiers = (d, date) => { date = date || d.exoFin; const s = {}; for (const l of E.lignesPour(d, date)) if (l.tiers && l.date <= date) s[l.tiers] = (s[l.tiers] || 0) + l.d - l.c; for (const k in s) s[k] = E.round(s[k], 2); return s; };
  // pièces restant à régler d'un tiers, quelle que soit leur origine : facture du module Ventes et achats, écriture saisie,
  // pièce scannée ou à-nouveau. Leur total est toujours égal au solde du tiers.
  //  - lignes lettrées et soldées : écartées ; règlements rattachés à une facture : imputés sur elle ;
  //  - autres règlements non lettrés : même montant d'abord, puis pièces les plus anciennes.
  E.postesOuverts = (d, id, date) => {
    date = date || d.exoFin; const t = (d.tiers || {})[id] || {}; const r2 = x => E.round(x, 2);
    // gestion courante des tiers (règlements, lettrage) : les écritures en brouillon issues des opérations comptent déjà
    const cl = E.clotureAvant(d, date); const tout = E.lignes(d, { brouillons: true }).filter(l => (!cl || l.date > cl) && l.tiers === id && l.date <= date);
    const grp = {}; for (const l of tout) if (l.lettre) { const k = l.compte + "|" + l.lettre; grp[k] = (grp[k] || 0) + l.d - l.c; }
    const ls = tout.filter(l => !l.lettre || Math.abs(grp[l.compte + "|" + l.lettre]) >= 0.005).map(l => ({ l, m: r2(l.d - l.c) })).filter(x => x.m);
    const solde = r2(ls.reduce((s, x) => s + x.m, 0)); if (Math.abs(solde) < 0.005) return { solde: 0, sens: "", postes: [] };
    const sg = solde > 0 ? 1 : -1;
    const parNum = {}; for (const p of Object.values(d.pieces || {})) if (p && !p._del && p.origine && /^(Vente|Achat)$/.test(p.origine.type)) parNum[p.num] = p.origine.id;
    const facDe = l => { const o = l.piece.origine; if (o && /^(Vente|Achat)$/.test(o.type)) return o.id; const a = l.jrn === "AN" && /^AN (\S+) du /.exec(l.lib || ""); return (a && parNum[a[1]]) || ""; };
    const P = ls.filter(x => x.m * sg > 0).map(x => ({ x: x.l, reste: r2(x.m * sg), fac: facDe(x.l) })), C = ls.filter(x => x.m * sg < 0).map(x => ({ x: x.l, reste: r2(-x.m * sg) }));
    const impute = (c, p, max) => { const v = r2(Math.min(c.reste, p.reste, max == null ? Infinity : max)); if (v > 0) { c.reste = r2(c.reste - v); p.reste = r2(p.reste - v); } };
    for (const c of C) { const o = c.x.piece.origine; const r = o && o.type === "Règlement" && (d.reglements || {})[o.id]; if (!r || r._del) continue;
      if (r.facture) for (const p of P) { if (p.fac === r.facture) impute(c, p); }
      for (const y of r.imputations || []) for (const p of P) if ((y.facture && p.fac === y.facture) || (p.x.pid === y.pid && p.x.i === y.i)) { impute(c, p, E.num(y.montant)); break; } }
    const memeCompte = (a, b) => a.x.compte === b.x.compte ? 0 : 1;
    for (const c of C) if (c.reste > 0) { const e = P.filter(p => p.reste > 0 && Math.abs(p.reste - c.reste) < 0.005).sort((a, b) => memeCompte(a, c) - memeCompte(b, c) || Math.abs(E.days(a.x.date, c.x.date)) - Math.abs(E.days(b.x.date, c.x.date)))[0]; if (e) impute(c, e); }
    for (const c of C) for (const p of P.slice().sort((a, b) => memeCompte(a, c) - memeCompte(b, c))) { if (c.reste <= 0) break; impute(c, p); }
    const postes = P.filter(p => p.reste > 0.004).map(p => { const l = p.x, f = p.fac && d.factures && d.factures[p.fac]; const fo = f && !f._del ? f : null;
      const a = l.jrn === "AN" && /^AN (\S+) du (\d{2})\/(\d{2})\/(\d{4}) · /.exec(l.lib || ""); const origDate = a ? a[4] + "-" + a[3] + "-" + a[2] : l.date;
      return { pid: l.pid, i: l.i, compte: l.compte, facture: fo ? fo.id : "", devise: fo && E.facEnDevise(d, fo) ? fo.devise : "", num: fo ? fo.num : a ? a[1] : (l.piece.origine && l.piece.origine.type === "Règlement") ? l.num : l.piece.ref || l.num, lib: a ? l.lib.slice(a[0].length) : l.lib || "", date: fo ? fo.date : origDate,
        echeance: (fo && fo.echeance) || l.piece.echeance || E.addDays(origDate, E.num(t.delai) || 30), montant: r2(Math.abs(l.d - l.c)), reste: p.reste }; })
      .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    return { solde, sens: solde > 0 ? "Encaissement" : "Décaissement", postes };
  };
  // répartit un montant reçu ou payé sur les pièces, de la plus ancienne à la plus récente ; l'excédent est un acompte
  E.repartirReglement = (postes, montant) => { let m = E.round(E.num(montant), 2); const parts = postes.map(p => { const v = p.devise ? 0 : Math.max(0, Math.min(m, p.reste)); m = E.round(m - v, 2); return E.round(v, 2); }); return { parts, acompte: m }; };
  E.TRANCHES_AGE = [[0, "Non échu"], [30, "1 à 30 j"], [60, "31 à 60 j"], [90, "61 à 90 j"], [180, "91 à 180 j"], [Infinity, "Plus de 180 j"]];
  E.balanceAgee = (d, sens, date) => {
    date = date || E.today(); const T = E.TRANCHES_AGE; const tot = T.map(() => 0); let avances = 0;
    const lignes = E.encoursTiers(d, sens, date).map(e => { const b = T.map(() => 0); for (const p of e.pieces) { const retard = E.days(p.echeance, date); const i = retard <= 0 ? 0 : T.findIndex((x, j) => j > 0 && retard <= x[0]); b[i] += p.montant; }
      b.forEach((v, i) => tot[i] += v); avances += e.avance; return { ...e, tranches: b.map(v => E.round(v, 2)), echu: E.round(b.slice(1).reduce((x, v) => x + v, 0), 2) }; });
    return { date, sens, tranches: T.map(x => x[1]), lignes, totaux: tot.map(v => E.round(v, 2)), total: E.round(tot.reduce((x, v) => x + v, 0), 2), echu: E.round(tot.slice(1).reduce((x, v) => x + v, 0), 2), avances: E.round(avances, 2) };
  };
  // prévision de trésorerie mois par mois : trésorerie disponible (52, 53, 57 moins concours bancaires 56), encaissements
  // clients et décaissements fournisseurs à leur échéance (les retards sont attendus le premier mois), dettes fiscales et
  // sociales du dernier mois (TVA, AIB, impôt sur salaires, CNSS) au mois suivant, mouvements prévus saisis à la main
  E.previsionTresorerie = (d, date, nbMois = 6, extra = []) => {
    date = date || E.today(); const S0 = {}; for (const l of E.lignesPour(d, date)) if (l.date <= date) S0[l.compte] = (S0[l.compte] || 0) + l.d - l.c;
    const somme = re => Object.entries(S0).filter(([c]) => re.test(c)).reduce((x, [, v]) => x + v, 0);
    const depart = E.round(somme(/^5[237]/) + somme(/^56/), 2);
    const mois = []; let m = date.slice(0, 7); for (let i = 0; i < nbMois; i++) { mois.push(m); let [y, mm] = m.split("-").map(Number); mm++; if (mm > 12) { mm = 1; y++; } m = y + "-" + String(mm).padStart(2, "0"); }
    const idx = dt => { const k = String(dt).slice(0, 7); if (k < mois[0]) return 0; const i = mois.indexOf(k); return i; };
    const R = mois.map(x => ({ mois: x, clients: 0, fournisseurs: 0, fiscal: 0, autres: 0 }));
    for (const e of E.encoursTiers(d, "C", date)) for (const p of e.pieces) { const i = idx(p.echeance); if (i >= 0) R[i].clients += p.montant; }
    for (const e of E.encoursTiers(d, "F", date)) for (const p of e.pieces) { const i = idx(p.echeance); if (i >= 0) R[i].fournisseurs += p.montant; }
    const tvaNette = Math.max(0, -(somme(/^443/) + somme(/^445/))); // TVA collectée non encore liquidée, nette de la TVA déductible
    const dettes = Math.max(0, -(somme(/^444/) + somme(/^447/) + somme(/^43/) + somme(/^441/))) + tvaNette;
    if (dettes > 0 && R[1]) R[1].fiscal += dettes; else if (dettes > 0) R[0].fiscal += dettes;
    for (const x of extra || []) { const i = idx(x.date); if (i >= 0) R[i].autres += E.num(x.montant); }
    let solde = depart; for (const r of R) { for (const k of ["clients", "fournisseurs", "fiscal", "autres"]) r[k] = E.round(r[k], 2); r.debut = E.round(solde, 2); solde = solde + r.clients - r.fournisseurs - r.fiscal + r.autres; r.fin = E.round(solde, 2); }
    return { date, depart, mois: R, minimum: R.reduce((x, r) => Math.min(x, r.fin), depart), tension: R.find(r => r.fin < 0) || null };
  };

  // ---------- immobilisations ----------
  E.coefDegressif = n => n <= 2 ? 1 : n <= 4 ? 1.5 : n <= 6 ? 2 : 2.5;
  E.planAmort = (im) => {
    // base amortissable = coût d'acquisition − valeur résiduelle (SYSCOHADA révisé)
    const V = Math.max(0, E.num(im.valeur) - E.num(im.residuelle)), n = Math.max(1, E.num(im.duree)), start = im.miseService || im.date; const rows = [];
    if (!start || !V) return rows;
    const y0 = +start.slice(0, 4); let vnc = V, cum = 0;
    const prorata = E.days(start, y0 + "-12-31") + 1; const frac0 = Math.min(1, prorata / 365);
    if (im.mode === "Dégressif") {
      const taux = (1 / n) * E.coefDegressif(n);
      for (let k = 0; k <= n + 1 && vnc > 0.5; k++) {
        const restantes = n - k + (k === 0 ? 0 : (1 - frac0));
        let dot = vnc * taux * (k === 0 ? frac0 : 1); const lin = restantes > 0 ? vnc / Math.max(restantes, 1e-9) : vnc;
        if (k > 0 && lin > dot) dot = lin; if (dot > vnc) dot = vnc;
        cum += dot; vnc -= dot; rows.push({ annee: y0 + k, dot, cum, vnc });
      }
    } else {
      const an = V / n;
      for (let k = 0; vnc > 0.5 && k <= n + 1; k++) { let dot = k === 0 ? an * frac0 : an; if (dot > vnc) dot = vnc; cum += dot; vnc -= dot; rows.push({ annee: y0 + k, dot, cum, vnc }); }
    }
    const res = Math.min(E.num(im.valeur), E.num(im.residuelle)); if (res > 0) for (const r of rows) r.vnc += res;
    return rows;
  };
  // comptes d'une immobilisation selon sa nature (SYSCOHADA) : 21 incorporelles, 22 à 24 corporelles, 26-27 financières
  E.comptesImmo = (d, im) => {
    const c = String(im.compte || ""); const nat = /^21/.test(c) ? "inc" : /^2[67]/.test(c) ? "fin" : "cor";
    const pick = L => L.find(x => E.compte(d, x)) || L[L.length - 1];
    const amortAuto = "28" + c.slice(1); const amort = im.compteAmort || (E.compte(d, amortAuto) ? amortAuto : E.compte(d, "28" + c.slice(1, 3)) ? "28" + c.slice(1, 3) : E.liaison(d, 22));
    return { nature: nat, amort, dot: im.compteDot || pick(nat === "inc" ? ["6812", "681"] : ["6813", "681"]), vnc: pick(nat === "inc" ? ["811", "81"] : nat === "fin" ? ["816", "81"] : ["812", "81"]), prod: pick(nat === "inc" ? ["821", "82"] : nat === "fin" ? ["826", "82"] : ["822", "82"]), creance: pick(["4851", "485"]) };
  };
  // cession ou mise au rebut : dotation complémentaire jusqu'à la date de sortie (prorata temporis), puis sortie
  // de l'actif (amortissements cumulés, valeur comptable en 81x) et prix de cession en 82x / créance 485
  E.cessionImmo = (d, im, o) => {
    const dec = E.dec(d); const date = o.date; const an = +date.slice(0, 4); const K = E.comptesImmo(d, im); const prix = E.round(E.num(o.prix), dec);
    const p = E.planAmort(im); const avant = p.filter(x => x.annee < an); const cumAvant = avant.length ? avant[avant.length - 1].cum : 0; const r = p.find(x => x.annee === an);
    const deja = !!((im.dotations || {})[an] && d.pieces && d.pieces[im.dotations[an]] && !d.pieces[im.dotations[an]]._del);
    let comp = 0;
    if (r && !deja) { const debut = [im.miseService || im.date, an + "-01-01"].sort()[1]; const jours = Math.max(0, E.days(debut, date) + 1), joursAn = Math.max(1, E.days(debut, an + "-12-31") + 1); comp = E.round(r.dot * Math.min(1, jours / joursAn), dec); }
    const cum = E.round(cumAvant + (deja && r ? r.dot : 0) + comp, dec); const valeur = E.round(E.num(im.valeur), dec); const vnc = E.round(valeur - cum, dec);
    const lib = (o.rebut ? "Mise au rebut " : "Cession ") + (im.code || "") + " " + (im.des || ""); const L = [];
    if (comp > 0) L.push({ compte: K.dot, d: comp, c: 0, lib: "Dotation complémentaire " + an + " · " + lib }, { compte: K.amort, d: 0, c: comp, lib: "Dotation complémentaire " + an + " · " + lib });
    if (cum > 0) L.push({ compte: K.amort, d: cum, c: 0, lib });
    if (vnc > 0) L.push({ compte: K.vnc, d: vnc, c: 0, lib });
    L.push({ compte: im.compte, d: 0, c: valeur, lib });
    if (prix > 0) L.push({ compte: o.contre || K.creance, d: prix, c: 0, lib, tiers: o.tiers || "" }, { compte: K.prod, d: 0, c: prix, lib });
    return { piece: { jrn: E.jrnDefaut(d, "od"), date, lib, lignes: L.filter(l => l.d || l.c) }, dotComplementaire: comp, cum, vnc, prix, plusValue: E.round(prix - vnc, dec) };
  };
  // registre des immobilisations rapproché du grand livre (comptes 21 à 24 et amortissements 28)
  E.rapprochementImmos = (d, d2) => {
    d2 = d2 || d.exoFin; const an = +d2.slice(0, 4); const reg = {}; const amo = {};
    for (const im of Object.values(d.immos || {})) { if (!im || im._del || (im.cession && im.cession.date <= d2) || (im.date || "") > d2) continue; const k = String(im.compte || "").slice(0, 3); reg[k] = (reg[k] || 0) + E.num(im.valeur);
      const deja = (im.dotations || {})[an] && d.pieces && d.pieces[im.dotations[an]] && !d.pieces[im.dotations[an]]._del; const a = E.amortExercice(im, an); const cum = deja ? a.cum : a.cum - a.dot; const ka = String(E.comptesImmo(d, im).amort).slice(0, 3); amo[ka] = (amo[ka] || 0) + cum; }
    const gl = {}; for (const l of E.lignesPour(d, d2)) if (l.date <= d2 && /^2[1-4]|^28[1-4]/.test(l.compte)) { const k = l.compte.slice(0, 3); gl[k] = (gl[k] || 0) + E.num(l.d) - E.num(l.c); }
    const cles = [...new Set([...Object.keys(reg), ...Object.keys(amo), ...Object.keys(gl)])].sort();
    return cles.map(k => { const registre = E.round(/^28/.test(k) ? -(amo[k] || 0) : (reg[k] || 0), 0); const livre = E.round(gl[k] || 0, 0); return { compte: k, registre, livre, ecart: E.round(livre - registre, 0) }; }).filter(r => r.registre || r.livre);
  };
  E.amortExercice = (im, annee) => { const p = E.planAmort(im); const r = p.find(x => x.annee === annee); const prev = p.filter(x => x.annee < annee); const cumAvant = prev.length ? prev[prev.length - 1].cum : 0; return { dot: r ? r.dot : 0, cum: r ? r.cum : cumAvant, vnc: E.num(im.valeur) - (r ? r.cum : cumAvant) }; };

  // ---------- paie ----------
  // barème ITS mensuel du Bénin (CGI 2026, art. 125), proposé par défaut aux dossiers béninois ; les autres pays prennent le barème de leur profil fiscal
  E.BAREME_BJ = () => ({ periodicite: "Mensuel", deduireCotisations: false, arrondiBase: 1000, arrondiImpot: 10, quotient: false, tranches: [{ plafond: 60000, taux: 0 }, { plafond: 150000, taux: 10 }, { plafond: 250000, taux: 15 }, { plafond: 500000, taux: 19 }, { plafond: 0, taux: 30 }] });
  E.profilPays = d => (root.FISCAL_PAYS && root.FISCAL_PAYS.profil(d && d.pays)) || null;
  E.baremeDefaut = pays => { if (root.FISCAL_PAYS && root.FISCAL_PAYS.profil(pays)) return root.FISCAL_PAYS.bareme(pays); return pays === "BJ" ? E.BAREME_BJ() : { periodicite: "Mensuel", tranches: [] }; };
  // barème progressif appliqué à une base mensuelle ; annuel : la base est annualisée puis l'impôt ramené au mois.
  // quotient familial : la base est divisée par le nombre de parts (sauf « quotient: false »).
  E.impotBareme = (d, base, parts) => {
    const b = d.bareme || {}; const tr = (b.tranches || []).filter(t => t && (t.taux || t.taux === 0));
    if (!tr.length || base <= 0) return 0; parts = b.quotient === false ? 1 : Math.max(1, E.num(parts) || 1);
    const f = B => { let imp = 0, prev = 0; for (const t of tr) { const pl = E.num(t.plafond); if (!pl || B <= pl) { imp += (B - prev) * E.num(t.taux) / 100; prev = B; break; } imp += (pl - prev) * E.num(t.taux) / 100; prev = pl; } return Math.max(0, imp); };
    return b.periodicite === "Annuel" ? parts * f(base * 12 / parts) / 12 : parts * f(base / parts);
  };
  // impôt sur salaire d'un mois : assiette (déduction des cotisations, abattement plafonné, abattement fixe, abattement propre au salarié),
  // barème, réduction pour charges de famille (table par nombre de parts), centimes additionnels, seuil d'exonération, taux individuel
  E.impotSalaire = (d, e, brut, cs) => {
    const b = d.bareme || {}; const dec = E.dec(d);
    let base = brut - (b.deduireCotisations === false ? 0 : cs);
    if (b.abattement && E.num(b.abattement.taux)) { let ab = base * E.num(b.abattement.taux) / 100; const pl = E.num(b.abattement.plafondAnnuel); if (pl > 0) ab = Math.min(ab, pl / 12); base -= ab; }
    if (E.num(b.abattementFixeAnnuel)) base -= E.num(b.abattementFixeAnnuel) / 12;
    base = Math.max(0, base) * (1 - E.num(e.abattement) / 100); base = E.round(base, dec);
    // arrondi de l'assiette à la tranche inférieure (Djibouti : multiple de 5 000 DJF)
    if (E.num(b.arrondiBase) > 0) base = Math.floor(base / E.num(b.arrondiBase)) * E.num(b.arrondiBase);
    if (e.bareme === false) return { base, imp: 0 };
    if (E.num(b.exonereSousBrut) && brut < E.num(b.exonereSousBrut)) return { base, imp: 0 };
    if (E.num(b.exonereSousBase) && base <= E.num(b.exonereSousBase)) return { base, imp: 0 };
    let imp;
    if (E.num(e.tauxIR) > 0 || (b.tauxIndividuel && !(b.tranches || []).length)) imp = base * E.num(e.tauxIR) / 100;
    else {
      imp = E.impotBareme(d, base, e.parts);
      if (Array.isArray(b.reductions) && b.reductions.length) {
        const parts = Math.max(1, Math.floor((E.num(e.parts) || 1) * 2) / 2); const r = b.reductions.filter(x => x[0] <= parts).pop() || b.reductions[0];
        const an = imp * 12; const red = Math.min(an, Math.max(E.num(r[2]), Math.min(E.num(r[3]) || Infinity, an * E.num(r[1]) / 100)));
        imp = Math.max(0, an - (r[1] ? red : 0)) / 12;
      }
    }
    if (E.num(b.centimes)) imp *= 1 + E.num(b.centimes) / 100;
    // Bénin : montant arrondi à la dizaine de francs la plus proche (CGI art. 514)
    if (E.num(b.arrondiImpot) > 0) imp = Math.round(imp / E.num(b.arrondiImpot)) * E.num(b.arrondiImpot);
    return { base, imp: E.round(imp, dec) };
  };
  // dossiers béninois créés avant la version 3.16 : leur barème par défaut retirait la CNSS de la base et n'arrondissait pas. Un barème modifié à la
  // main n'est pas touché ; les bulletins déjà établis non plus.
  E.baremeBJAncien = d => { const b = d.bareme || {}, n = E.BAREME_BJ(); return d.pays === "BJ" && b.arrondiBase == null && !b.abattement && !E.num(b.centimes) && !E.num(b.abattementFixeAnnuel) && JSON.stringify((b.tranches || []).map(t => [E.num(t.plafond), E.num(t.taux)])) === JSON.stringify(n.tranches.map(t => [t.plafond, t.taux])); };
  // treizième mois, départ, préavis… (Bénin, CGI art. 126) : impôt du salaire moyen des douze derniers mois × (total perçu dans le mois ÷ salaire moyen).
  // Sans bulletin antérieur, le salaire du mois sert de moyenne.
  E.impotExceptionnel = (d, e, brutMois, exceptionnel, periode) => {
    const av = Object.values(d.bulletins || {}).filter(b => b && !b._del && b.employe === e.id && b.periode < periode && b.periode >= (+periode.slice(0, 4) - 1) + periode.slice(4)).map(b => E.num(b.brut));
    const moyen = av.length ? av.reduce((s, x) => s + x, 0) / av.length : brutMois; if (!(moyen > 0)) return null;
    const im = E.impotSalaire(d, e, moyen, 0).imp; let imp = im * (brutMois + exceptionnel) / moyen; const ar = E.num((d.bareme || {}).arrondiImpot);
    if (ar > 0) imp = Math.round(imp / ar) * ar; return { imp: E.round(imp, E.dec(d)), moyen: E.round(moyen, E.dec(d)), impotMoyen: im, mois: av.length };
  };
  // redevance ORTB (Bénin) : 1 000 F sur la paie de mars, 3 000 F sur celle de juin (sauf assiette dans la 1re tranche du barème)
  E.ortb = (d, periode, base) => { if ((d.pays || "BJ") !== "BJ" || !periode) return 0; const f = d.fiscal || {}; const mm = String(periode).slice(5, 7); if (mm === "03") return E.num(f.ortbMars ?? 1000); if (mm === "06") return base > E.num(f.seuilOrtb ?? 60000) ? E.num(f.ortbJuin ?? 3000) : 0; return 0; };
  // retenues salariales du pays (hors ORTB) : taux sur le brut ou la base, ou forfait par tranche de salaire (mensuel ou annuel)
  E.retenuesSalariales = (d) => { const f = d.fiscal || {}; if (Array.isArray(f.retenues)) return f.retenues; const p = E.profilPays(d); return p ? p.paie.retenues || [] : []; };
  E.taxesSalarie = (d, brut, base) => {
    const dec = E.dec(d); const out = [];
    for (const r of E.retenuesSalariales(d)) {
      if (!r || r.type === "ortb" || r.actif === false) continue;
      const assiette = r.assiette === "base" ? base : brut; let m = 0;
      if (r.type === "forfait") { const an = r.periodicite === "Annuel"; const x = an ? assiette * 12 : assiette; const t = (r.tranches || []).find(t => !E.num(t[0]) || x <= E.num(t[0])); m = t ? E.num(t[1]) : 0; if (an) m = m / 12; }
      else m = assiette * E.num(r.taux) / 100;
      m = E.round(m, dec); if (m) out.push({ code: r.code, lib: r.lib, montant: m });
    }
    return out;
  };
  // x : { heures (heures supplémentaires du mois), maj (majoration %, 12 par défaut), indemnites (indemnités non imposables :
  //       transport, panier, représentation de frais), avance (avance ou acompte déjà versé, retenu sur le net) }
  E.HEURES_MOIS = 173.33; // durée légale de 40 h par semaine : 40 × 52 / 12
  E.bulletin = (d, e, primes = 0, absences = 0, periode = "", x = {}) => {
    const dec = E.dec(d); x = x || {};
    const hsH = Math.max(0, E.num(x.heures)), maj = x.maj === undefined || x.maj === "" ? 12 : E.num(x.maj);
    const hs = hsH ? E.round(hsH * E.num(e.brut) / E.HEURES_MOIS * (1 + maj / 100), dec) : 0;
    const indemnites = E.round(Math.max(0, E.num(e.indemnites) + E.num(x.indemnites)), dec), avance = E.round(Math.max(0, E.num(x.avance)), dec);
    const exc = E.round(Math.max(0, E.num(x.exceptionnel)), dec);
    const brut = E.round(E.num(e.brut) + E.num(e.primesFixes) + E.num(primes) + hs + exc - E.num(absences), dec);
    const plaf = E.num(e.plafond); const baseCot = plaf > 0 ? Math.min(brut, plaf) : brut;
    const cs = E.round(baseCot * E.num(e.tauxSal) / 100, dec), cp = E.round(baseCot * E.num(e.tauxPat) / 100, dec), autres = E.round(brut * E.num(e.tauxAutres) / 100, dec);
    let { base, imp } = E.impotSalaire(d, e, brut, cs);
    const ex = exc > 0 && (d.pays || "BJ") === "BJ" && periode && e.bareme !== false && !E.num(e.tauxIR) ? E.impotExceptionnel(d, e, brut - exc, exc, periode) : null; if (ex) imp = ex.imp;
    const ortb = e.bareme === false ? 0 : E.round(E.ortb(d, periode, base), dec);
    const taxes = e.bareme === false ? [] : E.taxesSalarie(d, brut, base); const tx = E.round(taxes.reduce((s, t) => s + t.montant, 0), dec);
    const net = E.round(brut - cs - autres - imp - ortb - tx + indemnites - avance, dec);
    return { brut, cs, cp, autres, base, imp, ortb, taxes, taxesTot: tx, heures: hsH, maj: hsH ? maj : 0, hs, exceptionnel: exc, ...(ex ? { itsMoyen: ex } : {}), indemnites, avance, retenues: E.round(cs + autres + imp + ortb + tx, dec), net };
  };
  // points à vérifier sur un bulletin (Code du travail, CGI) : renvoie [{ niveau: "erreur" | "attention", texte }]
  E.SMIG = { BJ: 52000 }; // Bénin : décret n° 2022-724 ; paramétrable dans Paramètres › fiscalité (smig)
  E.alertesBulletin = (d, e, b) => {
    const R = []; const f = d.fiscal || {}; const smig = E.num(f.smig != null ? f.smig : E.SMIG[d.pays || "BJ"] || 0);
    if (b.brut <= 0) R.push({ niveau: "erreur", texte: "Salaire brut nul ou négatif : vérifiez les absences." });
    if (b.net < 0) R.push({ niveau: "erreur", texte: "Net à payer négatif : l'avance ou les retenues dépassent le salaire." });
    if (smig && !e.tempsPartiel && E.num(e.brut) > 0 && E.num(e.brut) + E.num(e.primesFixes) < smig) R.push({ niveau: "attention", texte: "Salaire de base inférieur au SMIG (" + E.fmt(smig, 0) + ") pour un temps plein." });
    if (b.brut > 0 && b.avance > b.brut * 0.5) R.push({ niveau: "attention", texte: "Avance supérieure à la moitié du brut : vérifiez la quotité saisissable." });
    if ((d.pays || "BJ") === "BJ" && E.num(b.indemnites) > 0) R.push({ niveau: "attention", texte: "Indemnités hors impôt : au Bénin, les indemnités de toute sorte, transport compris, sont imposables (CGI art. 122). Réservez cette case aux remboursements de frais justifiés ; saisissez les autres en primes." });
    if (b.heures > 0 && b.heures > 4 * 20) R.push({ niveau: "attention", texte: "Plus de 80 heures supplémentaires dans le mois : vérifiez le contingent autorisé." });
    return R;
  };
  // provision pour congés payés (droits acquis non pris à la clôture) : 2 jours ouvrables par mois de service, soit 1/12
  // de la rémunération brute de la période d'acquisition, diminué des congés déjà payés ; charges patronales en sus
  E.provisionConges = (d, opts = {}) => {
    const dec = E.dec(d); const bul = Object.values(d.bulletins || {}).filter(b => b && !b._del && b.date >= d.exoDebut && b.date <= d.exoFin);
    const par = {}; for (const b of bul) { const p = par[b.employe] || (par[b.employe] = { brut: 0, cp: 0 }); p.brut += E.num(b.brut); p.cp += E.num(b.cp); }
    const pris = opts.pris || {}; const lignes = Object.entries(par).map(([id, p]) => { const e = (d.employes || {})[id] || {}; const conge = Math.max(0, E.round(p.brut / 12 - E.num(pris[id]), dec)); const taux = p.brut ? p.cp / p.brut : 0; return { employe: id, nom: e.nom || id, brut: E.round(p.brut, dec), conge, charges: E.round(conge * taux, dec) }; });
    return { lignes, conge: E.round(lignes.reduce((s, l) => s + l.conge, 0), dec), charges: E.round(lignes.reduce((s, l) => s + l.charges, 0), dec) };
  };
  E.bulEcriture = (d, b) => {
    const e = d.employes[b.employe]; const lib = "Salaire " + b.periode + " " + (e ? e.nom : "");
    const L = [{ compte: E.liaison(d, 9), d: b.brut, c: 0, lib }];
    if (b.cp) L.push({ compte: E.liaison(d, 21), d: b.cp, c: 0, lib });
    if (b.cs + b.cp) L.push({ compte: E.liaison(d, 10), d: 0, c: b.cs + b.cp, lib });
    const etat = E.round(E.num(b.imp) + E.num(b.ortb) + E.num(b.taxesTot), 6);
    if (etat) L.push({ compte: E.liaison(d, 18), d: 0, c: etat, lib: b.ortb || b.taxesTot ? lib + " (impôt et taxes sur salaire)" : lib });
    if (b.autres) L.push({ compte: E.liaison(d, 11), d: 0, c: b.autres, lib: lib + " (autres retenues)" });
    const netCompte = d.tiers && d.tiers[b.employe] && d.tiers[b.employe].compte || E.liaison(d, 11);
    const cpt = (L0) => L0.find(c => E.compte(d, c)) || L0[L0.length - 1];
    if (E.num(b.indemnites)) L.push({ compte: cpt(["6638", "663"]), d: E.num(b.indemnites), c: 0, lib: lib + " (indemnités non imposables)" });
    if (E.num(b.avance)) L.push({ compte: cpt(["4211", "421"]), d: 0, c: E.num(b.avance), lib: lib + " (avance retenue)", tiers: b.employe });
    L.push({ compte: netCompte, d: 0, c: b.net, lib, tiers: b.employe });
    return { jrn: E.jrnDefaut(d, "paie"), date: b.date, lib, lignes: L.filter(l => l.d || l.c) };
  };

  // ---------- rapprochement ----------
  E.rapprochement = (d, compte, d2, soldeSaisi) => {
    const releve = Object.values(d.releves || {}).filter(r => !r._del && r.compte === compte && r.date <= d2);
    const soldeCalcule = releve.reduce((s, r) => s + E.num(r.credit) - E.num(r.debit), E.num((d.soldesReleve || {})[compte]));
    const soldeReleve = soldeSaisi === undefined || soldeSaisi === null || soldeSaisi === "" ? soldeCalcule : E.num(soldeSaisi);
    const sc = E.solde(d, [compte], d2);
    const pointes = new Set(Object.values(d.releves || {}).filter(r => !r._del && r.ligne).map(r => r.ligne));
    const nonPointees = E.lignesPour(d, d2).filter(l => l.compte.startsWith(compte) && l.date <= d2 && !pointes.has(l.pid + ":" + l.i));
    const relNP = releve.filter(r => !r.ligne);
    const ecart = E.round(soldeReleve - sc - relNP.reduce((s, r) => s + E.num(r.credit) - E.num(r.debit), 0) + nonPointees.reduce((s, l) => s + l.d - l.c, 0), 2);
    const dep = nonPointees.reduce((s, l) => s + l.d, 0), chq = nonPointees.reduce((s, l) => s + l.c, 0);
    const relC = relNP.reduce((s, r) => s + E.num(r.credit), 0), relD = relNP.reduce((s, r) => s + E.num(r.debit), 0);
    const banqueRect = soldeReleve + dep - chq, comptaRect = sc + relC - relD;
    return { soldeReleve, soldeCalcule, soldeCompta: sc, nonPointees, relNP, releve, ecart, dep, chq, relC, relD, banqueRect, comptaRect, ecartRect: E.round(banqueRect - comptaRect, 2) };
  };

  // ---------- clôture ----------
  // ---------- vérification des équilibres (comme « Vérification des équilibres » d'Hypersoft) ----------
  // renvoie [{ ok, niveau: "bloquant" | "attention", titre, detail: [texte…] }]
  // ---------- conformité de la tenue (Acte uniforme OHADA relatif au droit comptable, AUDCIF 2017) ----------
  // art. 17 : chaque écriture cite sa pièce justificative ; art. 20 et 22 : ni blanc ni insertion intercalaire, validation au
  // moins mensuelle, clôture informatique au moins trimestrielle (au plus tard à la fin du trimestre suivant) ; art. 24 : 10 ans.
  E.conformite = (d, auj) => {
    const R = []; const add = (ok, niveau, titre, detail) => R.push({ ok, niveau, titre, detail: (detail || []).slice(0, 50), n: (detail || []).length, regle: true });
    auj = auj || E.today(); const debutMois = auj.slice(0, 8) + "01";
    const pieces = Object.values(d.pieces || {}).filter(p => p && !p._del); const val = pieces.filter(p => p.statut === "valide");
    const vieux = pieces.filter(p => p.statut !== "valide" && p.date < debutMois && p.date >= d.exoDebut);
    add(!vieux.length, "attention", "Écritures validées au moins chaque mois (AUDCIF art. 22)", vieux.map(p => (p.num || "brouillon") + " · " + E.fdate(p.date) + " : brouillon d'un mois révolu"));
    // trimestre T : clôture exigée au plus tard à la fin du trimestre T+1 → aujourd'hui, tout trimestre terminé avant le trimestre précédent doit être clos
    const y = +auj.slice(0, 4), q = Math.floor((+auj.slice(5, 7) - 1) / 3); const finTrim = (yy, qq) => { while (qq < 0) { qq += 4; yy--; } const m = qq * 3 + 3; return E.addDays(yy + "-" + String(m === 12 ? 12 : m + 1).padStart(2, "0") + "-01", m === 12 ? 30 : -1); };
    let exige = finTrim(y, q - 2); if (exige > d.exoFin) exige = d.exoFin; const v = E.verrou(d);
    const aClore = exige >= d.exoDebut && (!v || v < exige) && val.concat(pieces).some(p => p.date <= exige && p.date >= d.exoDebut);
    add(!aClore, "attention", "Clôture informatique au moins trimestrielle (AUDCIF art. 22)", aClore ? ["Les écritures jusqu'au " + E.fdate(exige) + " doivent être verrouillées (Clôture › Verrouiller jusqu'au) ; verrou actuel : " + (v ? E.fdate(v) : "aucun")] : []);
    const aJ = id => typeof window !== "undefined" && window.STORE && window.STORE.aJustif && window.STORE.aJustif(id);
    const sansRef = val.filter(p => (!p.origine || p.origine.type === "Saisie rapide") && p.jrn !== "AN" && !String(p.ref || "").trim() && !p.justif && !p.scan && !aJ(p.id) && p.date >= d.exoDebut);
    add(!sansRef.length, "attention", "Chaque écriture cite sa pièce justificative (AUDCIF art. 17)", sansRef.map(p => p.num + " · " + E.fdate(p.date) + " · " + (p.lib || "")));
    // numérotation continue des pièces validées, par journal (les numéros attribués à des brouillons en attente ne sont pas des trous)
    const trous = []; const parJ = {}; for (const p of Object.values(d.pieces || {})) { if (!p) continue; const m = /^([A-Z0-9]+)-(?:[A-Z0-9]+-)?(\d+)$/.exec(p.num || ""); if (!m || m[1] === "BR") continue; (parJ[p.num.replace(/\d+$/, "")] = parJ[p.num.replace(/\d+$/, "")] || []).push({ n: +m[2], del: !!p._del, val: p.statut === "valide", num: p.num }); }
    const liberes = new Set(d.numerosLiberes || []); const justifies = [];
    for (const [pre, L] of Object.entries(parJ)) { const vus = new Set(L.filter(x => !x.del).map(x => x.n)); const brSup = new Set(L.filter(x => x.del && !x.val).map(x => x.n)); const max = Math.max(0, ...L.filter(x => x.val && !x.del).map(x => x.n));
      for (let n = 1; n <= max && trous.length < 50; n++) { if (vus.has(n)) continue; const num = pre + String(n).padStart(6, "0"); if (liberes.has(num) || brSup.has(n)) justifies.push(num); else trous.push(num); } }
    add(!trous.length, "attention", "Numérotation des pièces validées sans rupture (AUDCIF art. 20 et 22)" + (justifies.length ? " · " + justifies.length + " numéro(s) d'anciens brouillons justifié(s)" : ""), trous.map(x => x + " : numéro absent, sans brouillon d'origine retrouvé"));
    return R;
  };
  // pièces d'à-nouveaux validées qui reprennent la même clôture (clôture refaite, ou faite sur deux postes)
  E.anEnDouble = d => { const g = {}; for (const p of Object.values(d.pieces || {})) if (p && !p._del && p.statut === "valide" && p.jrn === "AN" && p.origine && p.origine.type === "Clôture" && p.date === d.exoDebut) (g[p.origine.num] = g[p.origine.num] || []).push(p); return Object.values(g).filter(x => x.length > 1); };
  E.verifEquilibres = (d) => {
    const R = []; const add = (ok, niveau, titre, detail) => R.push({ ok, niveau, titre, detail: (detail || []).slice(0, 50), n: (detail || []).length });
    const pieces = Object.values(d.pieces || {}).filter(p => p && !p._del); const val = pieces.filter(p => p.statut === "valide");
    const d1 = E.clotureAvant(d, d.exoFin) ? E.addDays(E.clotureAvant(d, d.exoFin), 1) : "0000"; const exo = val.filter(p => p.date >= d1 && p.date <= d.exoFin);
    const ecart = p => p.lignes.reduce((s, l) => s + E.num(l.d) - E.num(l.c), 0);
    const deseq = exo.filter(p => Math.abs(ecart(p)) > 0.004);
    add(!deseq.length, "bloquant", "Chaque pièce est équilibrée (débit = crédit)", deseq.map(p => p.num + " · " + E.fdate(p.date) + " : écart " + E.fmt(ecart(p))));
    const parJ = {}; for (const p of exo) { const j = parJ[p.jrn] || (parJ[p.jrn] = [0, 0, 0]); for (const l of p.lignes) { j[0] += E.num(l.d); j[1] += E.num(l.c); } j[2]++; }
    const jko = Object.entries(parJ).filter(([, v]) => Math.abs(v[0] - v[1]) > 0.004);
    add(!jko.length, "bloquant", "Chaque journal est équilibré", jko.map(([k, v]) => k + " : débit " + E.fmt(v[0]) + ", crédit " + E.fmt(v[1])));
    const B = E.balance(d, d.exoDebut, d.exoFin); const t = B.reduce((a, r) => [a[0] + r.d, a[1] + r.c, a[2] + r.sd, a[3] + r.sc], [0, 0, 0, 0]);
    add(Math.abs(t[0] - t[1]) < 0.01 && Math.abs(t[2] - t[3]) < 0.01, "bloquant", "La balance est équilibrée (mouvements et soldes)", Math.abs(t[0] - t[1]) < 0.01 && Math.abs(t[2] - t[3]) < 0.01 ? [] : ["Mouvements : " + E.fmt(t[0]) + " / " + E.fmt(t[1]), "Soldes : " + E.fmt(t[2]) + " / " + E.fmt(t[3])]);
    const inconnus = [...new Set(exo.flatMap(p => p.lignes.map(l => l.compte)).filter(c => !E.compteValide(d, c)))];
    add(!inconnus.length, "bloquant", "Tous les comptes mouvementés existent au plan comptable", inconnus);
    const vides = exo.filter(p => !p.lignes.length || p.lignes.some(l => (E.num(l.d) && E.num(l.c)) || (!E.num(l.d) && !E.num(l.c)) || E.num(l.d) < 0 || E.num(l.c) < 0));
    add(!vides.length, "attention", "Aucune ligne vide, négative ou à la fois au débit et au crédit", vides.map(p => p.num + " · " + E.fdate(p.date)));
    const hors = val.filter(p => p.date > d.exoFin || p.date < d.exoDebut && p.date >= d1);
    add(!hors.length, "attention", "Aucune pièce hors de l'exercice ouvert", hors.map(p => p.num + " · " + E.fdate(p.date)));
    const br = pieces.filter(p => p.statut !== "valide");
    add(!br.length, "attention", "Aucun brouillon en attente de validation", br.map(p => (p.num || "brouillon") + " · " + E.fdate(p.date)));
    // comptes de trésorerie et de stocks dont le solde est anormal
    const anorm = B.filter(r => (/^5[7]/.test(r.compte) && r.sc - r.sd > 0.004) || (/^3[1-8]/.test(r.compte) && r.sc - r.sd > 0.004) || (/^2[1-7]/.test(r.compte) && r.sc - r.sd > 0.004) || (/^28/.test(r.compte) && r.sd - r.sc > 0.004));
    add(!anorm.length, "attention", "Soldes de sens normal (caisse, stocks, immobilisations débiteurs ; amortissements créditeurs)", anorm.map(r => r.compte + " " + (E.libCompte(d, r.compte) || "") + " : solde " + (r.sd > r.sc ? "débiteur " + E.fmt(r.sd - r.sc) : "créditeur " + E.fmt(r.sc - r.sd))));
    // tiers de sens anormal : client créditeur (avance non imputée, avoir) ou fournisseur débiteur (avance, double paiement)
    const tAn = B.filter(r => (/^411/.test(r.compte) && r.sc - r.sd > 0.004) || (/^401/.test(r.compte) && r.sd - r.sc > 0.004));
    add(!tAn.length, "attention", "Clients débiteurs et fournisseurs créditeurs (sinon : avance à reclasser en 4191 / 4091, avoir ou double règlement)", tAn.map(r => r.compte + " " + (E.libCompte(d, r.compte) || "") + " : solde " + (r.sd > r.sc ? "débiteur " + E.fmt(r.sd - r.sc) : "créditeur " + E.fmt(r.sc - r.sd))));
    // deux pièces d'à-nouveaux issues de la même clôture doublent tous les soldes d'ouverture
    { const dAN = E.anEnDouble(d).map(g => g.map(p => p.num).join(" et ") + " reprennent la même clôture (" + E.fdate(g[0].origine.num) + ") : supprimez-en une dans Reports à nouveau");
      add(!dAN.length, "bloquant", "Une seule reprise des à-nouveaux par clôture", dAN); }
    // états financiers : le bilan doit être équilibré
    try { const eb = E.ecartBilan(d, d.exoFin, d.ref); add(Math.abs(eb) < 0.01, "bloquant", "Bilan équilibré (total actif = total passif, résultat inclus)", Math.abs(eb) < 0.01 ? [] : ["Écart actif − passif : " + E.fmt(eb) + " (compte non affecté dans les états ou plan incomplet)"]); } catch (e) { }
    // doublons probables : même journal, même date, même montant, même référence
    const vu = {}; const dbl = []; for (const p of exo) { const tot = p.lignes.reduce((s, l) => s + E.num(l.d), 0); const k = [p.jrn, p.date, E.round(tot, 2), p.ref || "", p.lignes.map(l => l.compte).sort().join(",")].join("|"); if (vu[k]) dbl.push(vu[k] + " et " + p.num + " (" + E.fdate(p.date) + ", " + E.fmt(tot) + ")"); else vu[k] = p.num; }
    add(!dbl.length, "attention", "Aucun doublon probable", dbl);
    // bulletins de paie de l'exercice comptabilisés
    const bulNC = Object.values(d.bulletins || {}).filter(b => b && !b._del && b.date >= d.exoDebut && b.date <= d.exoFin && !(b.piece && d.pieces[b.piece] && !d.pieces[b.piece]._del));
    add(!bulNC.length, "attention", "Bulletins de paie de l'exercice comptabilisés", bulNC.map(b => b.periode + " · " + ((d.employes || {})[b.employe] || {}).nom + " : net " + E.fmt(b.net)));
    // bulletins en double (même salarié, même période), par exemple générés sur deux postes à la fois
    { const vu = {}; const dbl = []; for (const b of Object.values(d.bulletins || {})) { if (!b || b._del) continue; const k = b.employe + "|" + b.periode; if (vu[k]) dbl.push(b.periode + " · " + (((d.employes || {})[b.employe] || {}).nom || b.employe)); vu[k] = 1; }
      add(!dbl.length, "attention", "Un seul bulletin par salarié et par mois", dbl); }
    // stocks : une quantité négative révèle une sortie sans stock (ventes saisies en même temps sur plusieurs postes, entrée oubliée)
    { const neg = Object.values(d.articles || {}).filter(a => a && !a._del && !a.service).map(a => [a, E.stockEtat(d, a.id)]).filter(([, st]) => st.qte < -1e-9);
      add(!neg.length, "attention", "Aucun stock négatif", neg.map(([a, st]) => (a.code || "") + " " + (a.des || "") + " : " + E.fmt(st.qte, 2))); }
    // dotations du registre des immobilisations comptabilisées
    const an = +d.exoFin.slice(0, 4); const immos = Object.values(d.immos || {}).filter(i => i && !i._del && !i.cession);
    const sansDot = immos.filter(i => { const a = E.amortExercice(i, an); return a.dot > 0.5 && !((i.dotations || {})[an] && d.pieces[i.dotations[an]] && !d.pieces[i.dotations[an]]._del); });
    if (immos.length) { const ri = E.rapprochementImmos(d).filter(r => Math.abs(r.ecart) >= 1); add(!ri.length, "attention", "Registre des immobilisations conforme au grand livre (comptes 21 à 24 et 28)", ri.map(r => r.compte + " : registre " + E.fmt(r.registre) + ", grand livre " + E.fmt(r.livre) + ", écart " + E.fmt(r.ecart))); }
    add(!sansDot.length, "attention", "Dotations aux amortissements de l'exercice comptabilisées", sansDot.map(i => (i.code || "") + " " + (i.des || "") + " : " + E.fmt(E.amortExercice(i, an).dot)));
    R.push(...E.conformite(d));
    return R;
  };

  // ---------- résultat fiscal et impôt sur les sociétés ----------
  // p : { resultat (avant impôt), reintegrations: [{ lib, montant }], deductions: [{ lib, montant }], deficits (antérieurs imputés),
  //       taux (%), arrondi (1000 par défaut, au millier inférieur), ca, tauxMin (% du CA), minimum (montant), credits (acomptes et retenues) }
  E.calculIS = (p) => {
    const sum = a => (a || []).reduce((s, x) => s + (+x.montant || 0), 0);
    const R = +p.resultat || 0, rei = sum(p.reintegrations), ded = sum(p.deductions);
    const avantDef = R + rei - ded; const deficits = Math.max(0, Math.min(+p.deficits || 0, Math.max(0, avantDef)));
    const fiscal = avantDef - deficits; const arr = +p.arrondi || 1000;
    const base = fiscal > 0 ? Math.floor(fiscal / arr) * arr : 0;
    const isTaux = Math.round(base * (+p.taux || 0) / 100);
    const minimum = Math.max(Math.round((+p.ca || 0) * (+p.tauxMin || 0) / 100), +p.minimum || 0);
    const du = Math.max(isTaux, minimum);
    return { resultat: R, reintegrations: rei, deductions: ded, avantDeficits: avantDef, deficitsImputes: deficits, resultatFiscal: fiscal, base, isTaux, minimum, du, minimumApplique: minimum > isTaux, reste: du - (+p.credits || 0), deficitReportable: fiscal < 0 ? -fiscal : 0 };
  };

  // ---------- consolidation : cumul des balances de plusieurs entités, éliminations par comptes ----------
  // entites : [{ nom, pct (100 = intégration globale), lignes: [{ compte, lib, d, c }] (soldes) }], elim : préfixes de comptes réciproques à éliminer
  E.consolider = (entites, elim) => {
    const P = (elim || []).map(x => String(x).trim()).filter(Boolean); const out = {}; const elimine = [];
    for (const e of entites) { const k = (+e.pct || 100) / 100;
      for (const l of e.lignes) { const c = String(l.compte); const v = (E.num(l.d) - E.num(l.c)) * k; if (!v) continue;
        if (P.some(x => c.startsWith(x))) { elimine.push({ entite: e.nom, compte: c, solde: v }); continue; }
        const o = out[c] || (out[c] = { compte: c, lib: l.lib || "", solde: 0, parEntite: {} }); o.solde += v; o.parEntite[e.nom] = (o.parEntite[e.nom] || 0) + v; } }
    const lignes = Object.values(out).filter(o => Math.abs(o.solde) > 0.004).sort((a, b) => a.compte.localeCompare(b.compte)).map(o => ({ ...o, d: o.solde > 0 ? o.solde : 0, c: o.solde < 0 ? -o.solde : 0 }));
    const ecartElim = elimine.reduce((s, x) => s + x.solde, 0);
    return { lignes, elimine, ecartElim, total: lignes.reduce((s, l) => s + l.d - l.c, 0) };
  };
  // soldes qui doivent être nuls ou de sens normal à la clôture (SYSCOHADA) : comptes d'attente, virements de fonds, caisse
  E.controlesSoldesCloture = d => {
    const S0 = {}; for (const l of E.lignesPour(d, d.exoFin)) if (l.date <= d.exoFin) S0[l.compte] = (S0[l.compte] || 0) + E.num(l.d) - E.num(l.c);
    const somme = re => Object.entries(S0).filter(([c]) => re.test(c)).reduce((x, [, v]) => x + v, 0);
    const att = somme(/^47[1-5]/), vir = somme(/^585/); const caisses = Object.entries(S0).filter(([c, v]) => /^57/.test(c) && v < -0.004);
    const f = v => E.fmt(Math.abs(v), 0);
    return [
      [Math.abs(att) < 0.01, Math.abs(att) < 0.01 ? "Comptes d'attente (471 à 475) soldés" : "Comptes d'attente non soldés (" + f(att) + ") : imputez ces montants sur les bons comptes avant la clôture"],
      [Math.abs(vir) < 0.01, Math.abs(vir) < 0.01 ? "Virements de fonds (585) soldés" : "Virements de fonds (585) non soldés (" + f(vir) + ") : une sortie ou une entrée de trésorerie manque"],
      [!caisses.length, !caisses.length ? "Aucune caisse créditrice" : "Caisse créditrice : " + caisses.map(([c, v]) => c + " (" + f(v) + ")").join(", ")],
    ];
  };
  // ---------- travaux d'inventaire (SYSCOHADA révisé, Guide d'application, chapitre 6 « Régularisations périodiques ») ----------
  // Chaque régularisation est datée du dernier jour de l'exercice ; celles qui le demandent sont contre-passées au premier jour de l'exercice suivant.
  E.REGULS = {
    fnp: { l: "Facture non parvenue (charge à payer au fournisseur)", sens: "charge", contre: ["4081", "408"], extourne: true },
    cap: { l: "Charge à payer (personnel, organismes sociaux, État)", sens: "charge", contre: ["4286", "4386", "4486"], extourne: true },
    cca: { l: "Charge constatée d'avance", sens: "charge-", contre: ["476"], extourne: true },
    fae: { l: "Facture à établir (produit à recevoir du client)", sens: "produit", contre: ["4181", "418"], extourne: true },
    par: { l: "Produit à recevoir (État, organismes, divers)", sens: "produit", contre: ["4487", "4387", "4287"], extourne: true },
    pca: { l: "Produit constaté d'avance", sens: "produit-", contre: ["477"], extourne: true },
    conges: { l: "Provision pour congés payés", sens: "charge", contre: ["4281", "428"], extourne: true },
    douteux: { l: "Créance douteuse et dépréciation", sens: "douteux" },
    is: { l: "Impôt sur les bénéfices de l'exercice", sens: "is" },
    // opérations d'inventaire complémentaires (manuel « Opérations d'inventaire et élaboration des ETAFI » ; fiches de comptabilité approfondie)
    rrr_obtenir: { l: "Rabais, remises, ristournes à obtenir (4098)", sens: "charge-", contre: ["4098", "409"], extourne: true, aide: "Compte de RRR obtenus de la nature d'achat (6019, 6029, 6049…)" },
    rrr_accorder: { l: "Rabais, remises, ristournes à accorder (4198)", sens: "produit-", contre: ["4198", "419"], extourne: true, aide: "Compte de ventes concerné (701, 706…)" },
    icne: { l: "Intérêts courus non échus sur emprunts", sens: "charge", contre: ["1662", "166"], extourne: true, aide: "Compte d'intérêts (6712)" },
    provision_risque: { l: "Provision pour risques et charges (litige, amende…)", sens: "charge", contre: ["198", "191", "19"], aide: "Dotation (6911 exploitation, 6971 financière, 8511 HAO)" },
    depreciation_stock: { l: "Dépréciation des stocks", sens: "charge", contre: ["391", "39"], aide: "Charge pour dépréciation des stocks (6593)" },
    interim: { l: "Personnel intérimaire et détaché : transfert en charges de personnel (637 → 667)", sens: "interim" },
    lac: { l: "Location-acquisition (crédit-bail) : éclatement des loyers de l'exercice", sens: "lac" },
    fonds_dedies: { l: "Fonds non consommés destinés à un projet (165)", sens: "charge", contre: ["165"], ref: "SYCEBNL", aide: "Dotation de fonds affectés non consommés (692)" },
  };
  E.reguls = d => Object.entries(E.REGULS).filter(([, r]) => !r.ref || r.ref === (d.ref || "SYSCOHADA"));
  E.regularisation = (d, type, o) => {
    const R = E.REGULS[type]; if (!R) throw new Error("Régularisation inconnue.");
    if (type === "interim") { // les rémunérations de personnel extérieur (637) sont virées, pour solde, en charges de personnel (667) à la clôture
      const s = p => E.round(E.lignesPour(d, d.exoFin).filter(l => l.date >= d.exoDebut && l.date <= d.exoFin && String(l.compte).startsWith(p)).reduce((x, l) => x + l.d - l.c, 0), E.dec(d));
      const i1 = s("6371"), i2 = s("6372"); if (!(i1 > 0 || i2 > 0)) throw new Error("Aucune rémunération de personnel intérimaire ou détaché (6371, 6372) dans l'exercice.");
      o = { ...o, montant: i1 + i2 }; o._interim = [i1, i2]; }
    if (type === "lac") o = { ...o, montant: E.num(o.capital) + E.num(o.interets) };
    const m = E.round(E.num(o.montant), E.dec(d)); if (!(m > 0)) throw new Error("Montant de la régularisation obligatoire.");
    const choisir = L => L.find(c => E.compte(d, c)) || L[0]; const date = d.exoFin; const lib = (o.lib || R.l).slice(0, 120); const L = [];
    if (type === "interim") { const [i1, i2] = o._interim;
      if (i1) L.push({ compte: choisir(["6671", "667"]), d: i1, c: 0, lib }, { compte: "6371", d: 0, c: i1, lib }); if (i2) L.push({ compte: choisir(["6672", "667"]), d: i2, c: 0, lib }, { compte: "6372", d: 0, c: i2, lib });
    } else if (type === "lac") { // loyers payés en cours d'exercice (623) éclatés : remboursement de la dette (17) et intérêts (672)
      const cap = E.round(E.num(o.capital), E.dec(d)), it = E.round(E.num(o.interets), E.dec(d)); const loyer = String(o.compte || "6233"); if (!/^623/.test(loyer)) throw new Error("Le compte des loyers doit être un compte 623 (redevances de location-acquisition).");
      const dette = o.contre || choisir(loyer.startsWith("6232") ? ["172", "17"] : loyer.startsWith("6234") ? ["174", "17"] : ["173", "17"]);
      if (cap) L.push({ compte: dette, d: cap, c: 0, lib: "Remboursement de la dette · " + lib }); if (it) L.push({ compte: choisir(loyer.startsWith("6232") ? ["6721", "672"] : loyer.startsWith("6234") ? ["6723", "672"] : ["6722", "672"]), d: it, c: 0, lib: "Intérêts · " + lib });
      L.push({ compte: loyer, d: 0, c: cap + it, lib });
    } else if (["fnp", "cap", "cca", "fae", "par", "pca", "conges", "rrr_obtenir", "rrr_accorder", "icne", "provision_risque", "depreciation_stock", "fonds_dedies"].includes(type)) {
      const c = String(o.compte || "").trim(); if (!c) throw new Error("Compte de " + (R.sens.startsWith("charge") ? "charge" : "produit") + " obligatoire.");
      if (R.sens.startsWith("charge") && !/^6/.test(c)) throw new Error("Le compte doit être un compte de charges (classe 6).");
      if (R.sens.startsWith("produit") && !/^7/.test(c)) throw new Error("Le compte doit être un compte de produits (classe 7).");
      const ct = o.contre || choisir(R.contre); const t = /^40|^41/.test(ct) ? (o.tiers || "") : "";
      if (R.sens === "charge") L.push({ compte: c, d: m, c: 0, lib }, { compte: ct, d: 0, c: m, lib, tiers: t });
      if (R.sens === "charge-") L.push({ compte: ct, d: m, c: 0, lib }, { compte: c, d: 0, c: m, lib });
      if (R.sens === "produit") L.push({ compte: ct, d: m, c: 0, lib, tiers: t }, { compte: c, d: 0, c: m, lib });
      if (R.sens === "produit-") L.push({ compte: c, d: m, c: 0, lib }, { compte: ct, d: 0, c: m, lib });
    } else if (type === "douteux") {
      // reclassement TTC du client en créance douteuse (416), dépréciation du montant HT jugé irrécouvrable (6594 / 491)
      const taux = Math.min(100, Math.max(0, E.num(o.taux))); const tva = E.num(o.tauxTva || 0); const ht = E.round(m / (1 + tva / 100), E.dec(d)); const dep = E.round(ht * taux / 100, E.dec(d));
      const cCli = o.compteClient || "411"; L.push({ compte: choisir(["4161", "416"]), d: m, c: 0, lib, tiers: o.tiers || "" }, { compte: cCli, d: 0, c: m, lib, tiers: o.tiers || "" });
      if (dep > 0) L.push({ compte: choisir(["6594", "659"]), d: dep, c: 0, lib: "Dépréciation " + taux + " % · " + lib }, { compte: choisir(["4911", "491"]), d: 0, c: dep, lib: "Dépréciation " + taux + " % · " + lib });
    } else if (type === "is") L.push({ compte: choisir(["8911", "891"]), d: m, c: 0, lib }, { compte: choisir(["441"]), d: 0, c: m, lib });
    const piece = { jrn: E.jrnDefaut ? E.jrnDefaut(d, "od") : "OD", date, lib, ref: "INV-" + type.toUpperCase(), lignes: L, inventaire: type };
    const extourne = R.extourne ? { jrn: piece.jrn, date: E.addDays(date, 1), lib: "Contre-passation · " + lib, lignes: L.map(l => ({ ...l, d: l.c, c: l.d, lib: "Contre-passation · " + l.lib })) } : null;
    return { piece, extourne };
  };
  // soldes de tous les comptes du dossier (débit positif), pour les règles de clôture et de résultat fiscal
  E.soldesComptes = d => { const B = {}; for (const l of E.lignes(d)) { const c = String(l.compte || ""); if (c) B[c] = (B[c] || 0) + E.num(l.d) - E.num(l.c); } return B; };
  E.controlesCloture = d => {
    const pieces = Object.values(d.pieces).filter(p => !p._del);
    const deseq = pieces.filter(p => p.statut === "valide" && Math.abs(E.pieceTotaux(p).ecart) > 0.004).length;
    const brouillons = pieces.filter(p => p.statut !== "valide").length;
    const inconnus = new Set(); for (const l of E.lignes(d)) if (!E.compteValide(d, l.compte)) inconnus.add(l.compte);
    const facBr = Object.values(d.factures || {}).filter(f => !f._del && f.nature !== "DV" && f.statut !== "Comptabilisée" && !(f.valideCaisse && f.stockSorti)).length;
    // ventes validées en caisse (stock sorti) non normalisées dans l'exercice : normaliser, annuler, ou constater en facture à établir (SYSCOHADA chap. 6 § 6.3)
    const vnn = typeof window !== "undefined" && window.COMMERCE && COMMERCE.ventesNonNormalisees ? COMMERCE.ventesNonNormalisees(d, { jusqu: d.exoFin }).filter(x => !x.regul).length : 0;
    return [
      [deseq === 0, deseq === 0 ? "Toutes les pièces sont équilibrées" : deseq + " pièce(s) déséquilibrée(s)"],
      [inconnus.size === 0, inconnus.size === 0 ? "Tous les comptes utilisés existent au plan" : inconnus.size + " compte(s) absent(s) du plan"],
      [brouillons === 0, brouillons === 0 ? "Aucun brouillon de saisie en attente" : brouillons + " brouillon(s) de saisie en attente"],
      [facBr === 0, facBr === 0 ? "Toutes les factures sont comptabilisées" : facBr + " facture(s) non comptabilisée(s)"],
      [vnn === 0, vnn === 0 ? "Aucune vente de l'exercice livrée sans facture normalisée" : vnn + " vente(s) validée(s) en caisse, marchandise sortie, non normalisée(s) : normalisez-les, annulez celles qui n'ont pas eu lieu (le stock revient), ou constatez-les en factures à établir (Ventes › Ventes à normaliser)"],
      ...E.controlesSoldesCloture(d),
      // contrôles de clôture tirés des textes de référence (js/regles*.js) : un point « à vérifier » demande confirmation, une information n'arrête rien
      ...(typeof window !== "undefined" && window.REGLES ? window.REGLES.cloture(d, E.soldesComptes(d)).map(m => [m.niveau === "info", m.message]) : []),
      ...(typeof window !== "undefined" && window.REGLES ? window.REGLES.dossier(d).map(m => [m.niveau === "info", m.message]) : []),
    ];
  };
  // ---------- comptes de résultat, de report à nouveau et d'affectation selon le référentiel ----------
  const CPT_AFF = {
    SYCEBNL: { resB: ["131", "13"], resP: ["139", "13"], ranC: ["121", "12"], ranD: ["129", "12"], legale: ["118"], statut: ["112"], facult: ["118"], divid: ["4478", "447"], impot: ["4478", "447"], capital: ["101", "10"] },
    SYSCOHADA: { resB: ["1301", "130", "131"], resP: ["1309", "130", "139"], ranC: ["121", "12"], ranD: ["129", "12"], legale: ["111"], statut: ["112"], facult: ["1181", "118"], divid: ["465"], impot: ["4478", "447"], capital: ["101", "10"] },
    PCG: { resB: ["120", "12"], resP: ["129", "12"], ranC: ["110", "11"], ranD: ["119", "11"], legale: ["1061", "106"], statut: ["1063", "106"], facult: ["1068", "106"], divid: ["457"], impot: ["4423", "442"], capital: ["101", "10"] },
    CGNC: { resB: ["118", "119"], resP: ["118", "119"], ranC: ["116"], ranD: ["116"], legale: ["114"], statut: ["115"], facult: ["115"], divid: ["4465", "446", "4463"], impot: ["4457", "445"], capital: ["111"] },
  };
  CPT_AFF.PCGMG = CPT_AFF.PCG;
  const CPT_AFF_ANGLO = { resB: ["120", "12"], resP: ["129", "12"], ranC: ["110", "11"], ranD: ["119", "11"], legale: ["106"], statut: ["106"], facult: ["106"], divid: ["457", "455", "46"], impot: ["447", "44"], capital: ["101", "10"] };
  // enregistre un référentiel complet (plan dans SEED.plans, états dans SEED.etats) : comptes de liaison, lettrage,
  // affectation du résultat, familles des indicateurs, comptes de change et classes de gestion
  E.ajouterReferentiel = (ref, o) => {
    if (o.liaison) LIAISON[ref] = o.liaison.slice();
    if (o.lettrage) LETTR[ref] = o.lettrage;
    if (o.affectation) CPT_AFF[ref] = o.affectation;
    if (o.operations) for (const type in o.operations) if (LIAISONS_OPERATION[type]) LIAISONS_OPERATION[type].comptes[ref] = o.operations[type];
    REF_X[ref] = { ...o, base: o.base || ref };
    return ref;
  };
  E.referentielsAjoutes = () => Object.keys(REF_X);
  E.refInfo = ref => REF_X[ref] || null;
  E.comptesAffectation = (d) => {
    const m = CPT_AFF[d.ref] || CPT_AFF_ANGLO; const o = {};
    const liaison = { resB: 29, resP: 30, ranC: 31, ranD: 32, legale: 33, statut: 34, facult: 35, divid: 36, impot: 37 };
    for (const k in m) o[k] = E.liaison(d, liaison[k]) || m[k].find(c => E.compteValide(d, c)) || m[k][0];
    return o;
  };
  // ---------- à-nouveaux ----------
  // Procédure : les comptes de gestion (classes 6, 7, 8) sont soldés dans le résultat ; les comptes de bilan (classes 1 à 5)
  // sont repris au 1er jour de l'exercice suivant, au journal AN. Les comptes lettrables (tiers) sont repris pièce par pièce
  // pour les seules opérations non soldées (non lettrées), afin de pouvoir les lettrer avec les règlements de l'exercice suivant ;
  // les autres comptes sont repris pour leur solde (par tiers lorsqu'il y en a). Le résultat est repris en « résultat en instance
  // d'affectation » (1301 bénéfice / 1309 perte en SYSCOHADA) jusqu'à la décision d'affectation de l'assemblée.
  E.reportANouveau = (d, opt = {}) => {
    const detail = opt.detail || "piece"; const fin = opt.fin || d.exoFin, deb = opt.debut || d.exoDebut;
    const L = E.lignesPour(d, fin).filter(l => l.date <= fin && !(E.estGestion(l.compte, d) && l.date < deb));
    let res = 0; const parCompte = {};
    for (const l of L) { if (E.estGestion(l.compte, d)) { res += l.d - l.c; continue; } (parCompte[l.compte] = parCompte[l.compte] || []).push(l); }
    const lignes = []; const lib0 = "À-nouveau";
    const push = (compte, tiers, s, lib, ref) => { s = E.round(s, 2); if (Math.abs(s) < 0.005) return; lignes.push({ compte, tiers: tiers || "", d: s > 0 ? s : 0, c: s < 0 ? -s : 0, lib, ...(ref ? { ref } : {}) }); };
    for (const compte of Object.keys(parCompte).sort()) {
      const ls = parCompte[compte]; const solde = E.round(ls.reduce((t, l) => t + l.d - l.c, 0), 2);
      const cpt = E.compte(d, compte); const lettrable = !!(cpt && cpt.lettrable);
      if (detail === "piece" && lettrable) {
        // groupes lettrés soldés : réglés, non repris ; le reste (non lettré ou lettrage partiel) est repris ligne à ligne
        const grp = {}; for (const l of ls) if (l.lettre) grp[l.lettre] = (grp[l.lettre] || 0) + l.d - l.c;
        const ouverts = ls.filter(l => !l.lettre || Math.abs(grp[l.lettre]) >= 0.005);
        const somme = E.round(ouverts.reduce((t, l) => t + l.d - l.c, 0), 2);
        if (Math.abs(somme - solde) >= 0.005) { // lettrage incohérent : on reprend le solde par tiers pour rester juste
          const pt = {}; for (const l of ls) pt[l.tiers] = (pt[l.tiers] || 0) + l.d - l.c; for (const t in pt) push(compte, t, pt[t], lib0 + (t ? " " + t : "")); continue;
        }
        // un tiers dont le compte est soldé n'a rien à reprendre, même si ses opérations ne sont pas lettrées ;
        // pour les autres, une facture et un règlement non lettrés de montants opposés égaux se compensent (rapprochement automatique)
        const netTiers = {}; for (const l of ouverts) netTiers[l.tiers] = (netTiers[l.tiers] || 0) + l.d - l.c;
        const solde_ = new Set(); const parT = {}; for (const l of ouverts) if (!l.lettre) (parT[l.tiers] = parT[l.tiers] || []).push(l);
        for (const t in parT) { const xs = parT[t]; for (let i = 0; i < xs.length; i++) { if (solde_.has(xs[i])) continue; const m = E.round(xs[i].d - xs[i].c, 2); const j = xs.findIndex((y, k) => k > i && !solde_.has(y) && Math.abs(E.round(y.d - y.c, 2) + m) < 0.005); if (j > 0) { solde_.add(xs[i]); solde_.add(xs[j]); } } }
        for (const l of ouverts) if (Math.abs(netTiers[l.tiers]) >= 0.005 && !solde_.has(l)) push(compte, l.tiers, l.d - l.c, (l.jrn === "AN" ? "" : "AN " + l.num + " du " + E.fdate(l.date) + " · ") + (l.lib || ""), l.jrn === "AN" ? l.ref || "" : l.num);
        continue;
      }
      if (detail !== "compte") { const pt = {}; for (const l of ls) pt[l.tiers || ""] = (pt[l.tiers || ""] || 0) + l.d - l.c; for (const t of Object.keys(pt).sort()) push(compte, t, pt[t], lib0 + (t ? " " + t : "")); }
      else push(compte, "", solde, lib0);
    }
    const ca = E.comptesAffectation(d); const resultat = E.round(-res, 2);
    if (Math.abs(resultat) >= 0.005) push(resultat > 0 ? ca.resB : ca.resP, "", res, "Résultat de l'exercice " + E.fdate(deb) + " – " + E.fdate(fin) + " en instance d'affectation");
    const td = E.round(lignes.reduce((t, l) => t + l.d, 0), 2), tc = E.round(lignes.reduce((t, l) => t + l.c, 0), 2);
    return { resultat, lignes, td, tc, equilibre: Math.abs(td - tc) < 0.01, comptes: Object.keys(parCompte).length, date: E.addDays(fin, 1) };
  };
  E.ecrituresCloture = (d, detail) => { const r = E.reportANouveau(d, { detail }); return { resultat: r.resultat, anLignes: r.lignes, td: r.td, tc: r.tc, equilibre: r.equilibre }; };
  // contrôle d'une pièce d'à-nouveaux saisie à la main
  E.verifierAN = (d, lignes) => {
    const err = []; const ls = lignes.filter(l => l.compte || E.num(l.d) || E.num(l.c));
    ls.forEach((l, i) => { if (E.estGestion(l.compte, d)) err.push("Ligne " + (i + 1) + " : le compte " + l.compte + " est un compte de gestion (classes 6, 7, 8) : il ne se reporte pas, il est soldé dans le résultat (compte 13)."); if (E.num(l.d) && E.num(l.c)) err.push("Ligne " + (i + 1) + " : débit et crédit à la fois."); });
    const td = E.round(ls.reduce((t, l) => t + E.num(l.d), 0), 2), tc = E.round(ls.reduce((t, l) => t + E.num(l.c), 0), 2);
    if (Math.abs(td - tc) >= 0.01) err.push("Les à-nouveaux ne sont pas équilibrés : débit " + E.fmt(td, 2) + " ≠ crédit " + E.fmt(tc, 2) + " (écart " + E.fmt(td - tc, 2) + "). Le bilan d'ouverture doit être équilibré : vérifiez le résultat (130) et les capitaux propres.");
    return err;
  };
  // ---------- affectation du résultat (décision de l'assemblée générale) ----------
  // p = { date, resultat (>0 bénéfice, <0 perte), ranAnterieur (>0 créditeur), legale, statut, facult, dividendes, tauxImpotDiv, ran (reste en report à nouveau, calculé) }
  E.reserveLegaleSuggeree = (d, benefice, ranAnt, taux = 10, plafond = 20) => {
    const ca = E.comptesAffectation(d); const date = d.exoFin;
    const capital = -E.solde(d, [ca.capital], date), legaleAct = -E.solde(d, [ca.legale], date);
    const base = Math.max(0, benefice + Math.min(0, ranAnt)); // le bénéfice diminué des pertes antérieures
    const max = capital > 0 ? Math.max(0, capital * plafond / 100 - legaleAct) : Infinity;
    return E.round(Math.min(base * taux / 100, max), E.dec(d));
  };
  E.affectationResultat = (d, p) => {
    const ca = E.comptesAffectation(d); const lib = "Affectation du résultat " + (p.exercice || "") + (p.ref ? " · " + p.ref : "");
    const r = E.round(E.num(p.resultat), 2), ranA = E.round(E.num(p.ranAnterieur), 2);
    const legale = E.num(p.legale), statut = E.num(p.statut), facult = E.num(p.facult), divid = E.num(p.dividendes);
    const impot = E.round(divid * E.num(p.tauxImpotDiv) / 100, E.dec(d));
    const L = []; const add = (compte, dd, c, l) => { dd = E.round(dd, 2); c = E.round(c, 2); if (dd > 0.004 || c > 0.004) L.push({ compte, d: dd > 0 ? dd : 0, c: c > 0 ? c : 0, lib: l || lib }); };
    const err = [];
    if ([legale, statut, facult, divid].some(x => x < 0)) err.push("Les montants affectés doivent être positifs.");
    if (r > 0) {
      const distribuable = r + ranA; // bénéfice + report à nouveau antérieur (créditeur ou débiteur)
      const affecte = legale + statut + facult + divid;
      if (affecte - distribuable > 0.005) err.push("Les affectations (" + E.fmt(affecte, 2) + ") dépassent le bénéfice distribuable (" + E.fmt(distribuable, 2) + ").");
      const nouveauRan = E.round(distribuable - affecte, 2);
      add(ca.resB, r, 0, lib + " · solde du résultat");
      if (ranA > 0) add(ca.ranC, ranA, 0, lib + " · reprise du report à nouveau"); else if (ranA < 0) add(ca.ranD, 0, -ranA, lib + " · apurement du report à nouveau débiteur");
      add(ca.legale, 0, legale, "Réserve légale"); add(ca.statut, 0, statut, "Réserves statutaires"); add(ca.facult, 0, facult, "Réserves facultatives");
      if (divid) { add(ca.divid, 0, divid - impot, "Dividendes nets à payer"); if (impot) add(ca.impot, 0, impot, "Impôt retenu sur les dividendes"); }
      if (nouveauRan > 0) add(ca.ranC, 0, nouveauRan, "Nouveau report à nouveau créditeur"); else if (nouveauRan < 0) add(ca.ranD, -nouveauRan, 0, "Nouveau report à nouveau débiteur");
      return { lignes: L, err, nouveauRan, impot, net: E.round(divid - impot, 2), lib };
    }
    if (r < 0) {
      // perte : imputée sur le report à nouveau créditeur puis portée en report à nouveau débiteur (ou imputée sur des réserves)
      const imputReserves = E.num(p.imputReserves); if (imputReserves < 0) err.push("Montant imputé sur les réserves négatif.");
      if (divid) { if (divid - (ranA > 0 ? ranA : 0) > 0.005) err.push("Avec une perte, seuls le report à nouveau créditeur ou des réserves peuvent être distribués."); }
      add(ca.resP, 0, -r, lib + " · solde de la perte");
      if (ranA > 0) add(ca.ranC, ranA, 0, lib + " · reprise du report à nouveau");
      if (imputReserves) add(ca.facult, imputReserves, 0, "Imputation de la perte sur les réserves");
      if (divid) { add(ca.divid, 0, divid - impot, "Dividendes nets à payer"); if (impot) add(ca.impot, 0, impot, "Impôt retenu sur les dividendes"); }
      const nouveauRan = E.round(ranA + r + imputReserves - divid, 2);
      if (ranA < 0) add(ca.ranD, 0, -ranA, lib + " · reprise du report à nouveau débiteur");
      if (nouveauRan > 0) add(ca.ranC, 0, nouveauRan, "Nouveau report à nouveau créditeur"); else if (nouveauRan < 0) add(ca.ranD, -nouveauRan, 0, "Nouveau report à nouveau débiteur");
      return { lignes: L, err, nouveauRan, impot, net: E.round(divid - impot, 2), lib };
    }
    err.push("Aucun résultat à affecter.");
    return { lignes: L, err, nouveauRan: ranA, impot: 0, net: 0, lib };
  };

  // ================= PROJETS ET BAILLEURS =================
  // Une dépense de projet : immobilisation (classe 2 hors amortissements et dépréciations), charge (classe 6) ou charge HAO.
  E.estDepense = (compte) => { const c = String(compte || ""); return (/^2/.test(c) && !/^2[89]/.test(c)) || /^6/.test(c) || /^8[1357]/.test(c); };
  E.projets = (d, tous) => Object.values(d.projets || {}).filter(p => p && !p._del && (tous || p.statut !== "Clôturé")).sort((a, b) => a.id < b.id ? -1 : 1);
  E.projet = (d, code) => { const p = (d.projets || {})[code]; return p && !p._del ? p : null; };
  // ligne budgétaire d'un compte : celle dont un préfixe de compte est le plus long
  E.ligneBudget = (d, code, compte) => {
    const p = E.projet(d, code); if (!p) return ""; let best = "", lg = -1; const c = String(compte || "");
    for (const l of p.lignes || []) for (const pre of String(l.comptes || "").split(/[\s,;]+/).filter(Boolean)) if (c.startsWith(pre) && pre.length > lg) { best = l.code; lg = pre.length; }
    return best;
  };
  // impute les lignes de dépense d'une écriture à un projet (sans écraser une imputation déjà faite)
  E.imputer = (d, ecr, proj, lb) => {
    if (!proj || !E.projet(d, proj)) return ecr;
    for (const l of ecr.lignes || []) if (E.estDepense(l.compte) && !l.proj) { l.proj = proj; l.lb = lb && (E.projet(d, proj).lignes || []).some(x => x.code === lb) ? lb : E.ligneBudget(d, proj, l.compte); }
    return ecr;
  };
  // dépenses imputées (montant = débit - crédit), éventuellement limitées à une période
  E.depensesProjet = (d, code, d1, d2) => E.lignes(d).filter(l => l.proj === code && E.estDepense(l.compte) && (!d1 || l.date >= d1) && (!d2 || l.date <= d2)).map(l => ({ ...l, montant: E.round(l.d - l.c, 2) }));
  E.versementsProjet = (d, code, d1, d2) => Object.values(d.versements || {}).filter(v => v && !v._del && v.projet === code && (!d1 || v.date >= d1) && (!d2 || v.date <= d2));
  // ---------- devise du projet ----------
  // un projet peut être budgété dans la devise du bailleur (EUR, USD…) : 1 unité de devise = « taux » unités de la monnaie du dossier.
  // Les dépenses sont comptabilisées en monnaie locale et converties au taux du budget, ou au taux moyen pondéré des fonds reçus.
  E.projetEnDevise = (d, p) => !!(p && p.devise && p.devise !== d.devise && E.num(p.taux) > 0);
  E.tauxProjet = (d, p, d2) => {
    if (!E.projetEnDevise(d, p)) return 1;
    if (p.methodeTaux === "moyen") {
      const V = E.versementsProjet(d, p.id, null, d2).filter(v => E.num(v.montantDev) > 0);
      const loc = V.reduce((s, v) => s + E.num(v.montant), 0), dev = V.reduce((s, v) => s + E.num(v.montantDev), 0);
      if (dev > 0) return loc / dev;
    }
    return E.num(p.taux);
  };
  // ---------- découpage du budget par année ou par trimestre ----------
  E.periodesProjet = (p) => {
    const dec = p && p.decoupage; if (!p || !p.debut || !p.fin || (dec !== "annee" && dec !== "trimestre")) return [];
    const o = []; let y = +p.debut.slice(0, 4), q = dec === "trimestre" ? Math.floor((+p.debut.slice(5, 7) - 1) / 3) : 0;
    while (o.length < 80) {
      let d1, d2, id, lib;
      if (dec === "annee") { d1 = y + "-01-01"; d2 = y + "-12-31"; id = String(y); lib = "Année " + y; }
      else { const m1 = q * 3 + 1; d1 = y + "-" + String(m1).padStart(2, "0") + "-01"; const fm = new Date(Date.UTC(y, m1 + 2, 0)); d2 = fm.toISOString().slice(0, 10); id = y + "-T" + (q + 1); lib = "T" + (q + 1) + " " + y; }
      if (d1 > p.fin) break;
      o.push({ id, lib, d1: d1 < p.debut ? p.debut : d1, d2: d2 > p.fin ? p.fin : d2 });
      if (dec === "annee") y++; else if (++q > 3) { q = 0; y++; }
    }
    return o;
  };
  // budget d'une ligne (devise du projet) : total des périodes si le budget est découpé
  E.budgetLigne = (p, l) => { const per = E.periodesProjet(p); if (!per.length) return E.num(l.budget); return E.round(per.reduce((s, x) => s + E.num((l.rep || {})[x.id]), 0), 2); };
  // suivi budgétaire : budget, réalisé sur la période, réalisé cumulé depuis le début du projet jusqu'à d2 (monnaie du dossier, et devise du projet)
  E.suiviProjet = (d, code, d1, d2) => {
    const p = E.projet(d, code); if (!p) return null;
    const enDev = E.projetEnDevise(d, p), tB = enDev ? E.num(p.taux) : 1, tU = E.tauxProjet(d, p, d2);
    const per = E.depensesProjet(d, code, d1, d2), cum = E.depensesProjet(d, code, null, d2);
    const lignes = (p.lignes || []).map(l => { const bd = E.budgetLigne(p, l); return { code: l.code, lib: l.lib, budgetDev: bd, budget: E.round(bd * tB, 2), periode: 0, cumul: 0 }; });
    const parCode = Object.fromEntries(lignes.map(l => [l.code, l])); let hors = null;
    const ajoute = (l, k) => { let x = parCode[l.lb]; if (!x) { hors = hors || { code: "", lib: "Dépenses sans ligne budgétaire", budgetDev: 0, budget: 0, periode: 0, cumul: 0, hors: true }; x = hors; } x[k] = E.round(x[k] + l.montant, 2); };
    per.forEach(l => ajoute(l, "periode")); cum.forEach(l => ajoute(l, "cumul"));
    if (hors) lignes.push(hors);
    // taux d'exécution calculé dans la devise du budget (le réalisé est converti au taux retenu)
    lignes.forEach(l => { l.periodeDev = E.round(l.periode / tU, 2); l.cumulDev = E.round(l.cumul / tU, 2); l.resteDev = E.round(l.budgetDev - l.cumulDev, 2); l.reste = enDev ? E.round(l.resteDev * tB, 2) : E.round(l.budget - l.cumul, 2); l.taux = l.budgetDev ? E.round(l.cumulDev / l.budgetDev * 100, 1) : (l.cumul ? null : 0); });
    const tot = k => E.round(lignes.reduce((s, l) => s + l[k], 0), 2);
    const VP = E.versementsProjet(d, code, d1, d2), VC = E.versementsProjet(d, code, null, d2);
    const recuPer = E.round(VP.reduce((s, v) => s + E.num(v.montant), 0), 2), recu = E.round(VC.reduce((s, v) => s + E.num(v.montant), 0), 2);
    const devDe = v => E.num(v.montantDev) > 0 ? E.num(v.montantDev) : E.num(v.montant) / tB;
    const recuDevBrut = VC.reduce((s, v) => s + devDe(v), 0), recuDev = E.round(recuDevBrut, 2), recuPerDev = E.round(VP.reduce((s, v) => s + devDe(v), 0), 2);
    const budget = tot("budget"), cumul = tot("cumul"), budgetDev = tot("budgetDev"), cumulDev = tot("cumulDev");
    const conventionDev = E.num(p.montant) || budgetDev;
    return { projet: p, lignes, budget, periode: tot("periode"), cumul, reste: tot("reste"), taux: budgetDev ? E.round(cumulDev / budgetDev * 100, 1) : 0,
      recu, recuPer, solde: E.round(recu - cumul, 2), aRecevoir: E.round(Math.max(0, conventionDev - recuDev) * (enDev ? tB : 1), 2),
      enDev, devise: enDev ? p.devise : d.devise, tauxBudget: tB, tauxUtilise: tU, methodeTaux: enDev ? (p.methodeTaux || "budget") : "",
      budgetDev, periodeDev: tot("periodeDev"), cumulDev, resteDev: tot("resteDev"), recuDev, recuPerDev, soldeDev: E.round(recuDev - cumulDev, 2), aRecevoirDev: E.round(Math.max(0, conventionDev - recuDev), 2),
      // écart de change : fonds reçus valorisés au taux réel moins leur valeur au taux du budget
      ecartChange: enDev ? E.round(recu - recuDevBrut * tB, 2) : 0,
      tempsEcoule: p.debut && p.fin ? Math.max(0, Math.min(100, E.round(E.days(p.debut, d2 < p.fin ? d2 : p.fin) / Math.max(1, E.days(p.debut, p.fin)) * 100, 1))) : null };
  };
  // exécution par période budgétaire (années ou trimestres du projet) : budget de la période, réalisé, écart
  E.suiviPeriodes = (d, code, d2) => {
    const p = E.projet(d, code); if (!p) return null; const per = E.periodesProjet(p); if (!per.length) return null;
    const enDev = E.projetEnDevise(d, p), tU = E.tauxProjet(d, p, d2 || p.fin);
    const deps = E.depensesProjet(d, code, null, d2 || null);
    const mk = () => per.map(() => ({ budget: 0, reel: 0 }));
    const lignes = (p.lignes || []).map(l => ({ code: l.code, lib: l.lib, cells: per.map(x => ({ budget: E.num((l.rep || {})[x.id]), reel: 0 })) }));
    const parCode = Object.fromEntries(lignes.map(l => [l.code, l])); let hors = null;
    for (const l of deps) { const k = per.findIndex(x => l.date >= x.d1 && l.date <= x.d2); if (k < 0) continue; let x = parCode[l.lb]; if (!x) { hors = hors || { code: "", lib: "Dépenses sans ligne budgétaire", cells: mk(), hors: true }; x = hors; } x.cells[k].reel += l.montant / tU; }
    if (hors) lignes.push(hors);
    const fin = c => { c.reel = E.round(c.reel, 2); c.ecart = E.round(c.budget - c.reel, 2); c.taux = c.budget ? E.round(c.reel / c.budget * 100, 1) : (c.reel ? null : 0); return c; };
    lignes.forEach(l => { l.cells.forEach(fin); l.total = fin({ budget: E.round(l.cells.reduce((s, c) => s + c.budget, 0), 2), reel: l.cells.reduce((s, c) => s + c.reel, 0) }); });
    const totaux = per.map((_, k) => fin({ budget: E.round(lignes.reduce((s, l) => s + l.cells[k].budget, 0), 2), reel: lignes.reduce((s, l) => s + l.cells[k].reel, 0) }));
    const total = fin({ budget: E.round(totaux.reduce((s, c) => s + c.budget, 0), 2), reel: totaux.reduce((s, c) => s + c.reel, 0) });
    return { periodes: per, lignes, totaux, total, devise: enDev ? p.devise : d.devise, taux: tU };
  };
  // lignes budgétaires types (préfixes SYSCOHADA) proposées à la création d'un projet
  E.LIGNES_TYPES = [
    { code: "L1", lib: "Personnel", comptes: "66" }, { code: "L2", lib: "Fournitures et consommables", comptes: "60" },
    { code: "L3", lib: "Transports et déplacements", comptes: "61" }, { code: "L4", lib: "Services extérieurs (loyers, entretien, assurances, communication)", comptes: "62" },
    { code: "L5", lib: "Prestations, honoraires et formations", comptes: "63" }, { code: "L6", lib: "Impôts et taxes", comptes: "64" },
    { code: "L7", lib: "Équipements et investissements", comptes: "2" }, { code: "L8", lib: "Frais financiers et divers", comptes: "65 67 8" },
  ];

  root.ENGINE = E;
  if (typeof module !== "undefined") module.exports = E;
})(typeof window !== "undefined" ? window : globalThis);

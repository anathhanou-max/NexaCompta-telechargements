/* NexaCompta — valeurs de la liasse au format DGI, calculées depuis la comptabilité.
   DGI.produire(D, rec, modele) -> { modele (tableaux agrandis), saisies {"FEUILLE!A1": valeur}, lignes, R (calcul de la liasse), avert }
   Les cellules de total ne sont jamais écrites : les formules de la DGI les calculent. */
(function (root) {
  "use strict";
  const DGI = root.DGI;
  const num = v => (v === "" || v == null || isNaN(+v)) ? 0 : +v;
  const r2 = v => Math.round(num(v) * 100) / 100;
  const serie = (iso) => { // date « AAAA-MM-JJ » ou « JJ/MM/AAAA » -> numéro de série Excel
    if (!iso) return ""; let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(iso))) { d = +m[1]; mo = +m[2]; y = +m[3]; } else return iso;
    return Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(1899, 11, 30)) / 86400000);
  };
  DGI.serie = serie;

  // ---------- tableaux de mouvements (mêmes méthodes que js/liasse.js, appliquées à chaque ligne du modèle DGI) ----------
  const estImmo = c => /^2/.test(c) && !/^2[89]/.test(c);
  const mouvementsImmo = (L, N, N1, regle) => {
    const vD = {}, vC = {}, rv = {};
    for (const lignes of N.pieces) {
      const deb = lignes.filter(l => estImmo(l.compte) && l.d > 0), cre = lignes.filter(l => estImmo(l.compte) && l.c > 0);
      const reeval = lignes.some(l => /^106/.test(l.compte) && l.c > 0); const cession = lignes.some(l => /^(81|654)/.test(l.compte));
      if (reeval) deb.forEach(l => rv[l.compte] = (rv[l.compte] || 0) + l.d);
      else if (deb.length && cre.length && !cession) { deb.forEach(l => vD[l.compte] = (vD[l.compte] || 0) + l.d); cre.forEach(l => vC[l.compte] = (vC[l.compte] || 0) + l.c); }
    }
    const g = L.regleComptes(regle); const somme = src => { let t = 0; for (const c in src) if (L.dansRegle(c, g)) t += src[c]; return t; };
    const o = N1.dispo ? L.evalRegle(N1, "S:" + regle) : 0, f = L.evalRegle(N, "S:" + regle);
    let a, c, v = somme(vD), w = somme(vC), r = somme(rv);
    if (N.importe) { a = Math.max(0, f - o); c = Math.max(0, o - f); v = w = r = 0; if (L.evalRegle(N, "MD:" + regle) || L.evalRegle(N, "MC:" + regle)) { a = L.evalRegle(N, "MD:" + regle); c = L.evalRegle(N, "MC:" + regle); } }
    else { a = L.evalRegle(N, "MD:" + regle) - v - r; c = L.evalRegle(N, "MC:" + regle) - w; }
    return { o: N1.dispo ? o : f - a - v - r + c + w, a, v, r, c, w, f };
  };
  const amortissements = (L, N, N1, regle) => {
    const f = L.evalRegle(N, "P:" + regle); let d = L.evalRegle(N, "MC:" + regle), s = L.evalRegle(N, "MD:" + regle);
    if (N.importe && !d && !s) { const o1 = N1.dispo ? L.evalRegle(N1, "P:" + regle) : 0; d = Math.max(0, f - o1); s = Math.max(0, o1 - f); }
    return { o: N1.dispo ? L.evalRegle(N1, "P:" + regle) : f - d + s, d, s, f };
  };
  const cessions = (L, N, lignesSpec) => {
    const R = {}; for (const [r] of lignesSpec) R[r] = { b: 0, am: 0, px: 0 };
    const regles = lignesSpec.map(([r, rg]) => [r, L.regleComptes(rg)]);
    const ligneDe = c => { for (const [r, g] of regles) if (L.dansRegle(c, g)) return r; return null; };
    for (const lignes of N.pieces) {
      if (!lignes.some(l => /^(81|654)/.test(l.compte))) continue;
      const cr = lignes.filter(l => estImmo(l.compte) && l.c > 0); if (!cr.length) continue;
      const tot = cr.reduce((s, l) => s + l.c, 0);
      const am = lignes.filter(l => /^28/.test(l.compte)).reduce((s, l) => s + l.d - l.c, 0);
      const px = lignes.filter(l => /^(82|754)/.test(l.compte)).reduce((s, l) => s + l.c - l.d, 0);
      for (const l of cr) { const r = ligneDe(l.compte); if (!r) continue; const q = l.c / tot; R[r].b += l.c; R[r].am += am * q; R[r].px += px * q; }
    }
    return R;
  };
  const provisions = (L, N, N1, regle) => {
    const x = { o: 0, de: 0, df: 0, dh: 0, re: 0, rf: 0, rh: 0 }; const g = L.regleComptes(regle);
    const nature = (lignes, sens) => { const cp = lignes.map(l => l.compte);
      if (sens === "D") return cp.some(c => /^(697|679)/.test(c)) ? "df" : cp.some(c => /^(85|839)/.test(c)) ? "dh" : "de";
      return cp.some(c => /^(797|779)/.test(c)) ? "rf" : cp.some(c => /^(86|849)/.test(c)) ? "rh" : "re"; };
    x.o = N1.dispo ? L.evalRegle(N1, "P:" + regle) : 0;
    for (const lignes of N.pieces) { let c = 0, dd = 0; for (const l of lignes) if (L.dansRegle(l.compte, g)) { c += l.c; dd += l.d; } if (c) x[nature(lignes, "D")] += c; if (dd) x[nature(lignes, "R")] += dd; }
    const f = L.evalRegle(N, "P:" + regle); if (!N1.dispo) x.o = f - (x.de + x.df + x.dh) + (x.re + x.rf + x.rh);
    if (N.importe) { const d0 = f - x.o; x.de = x.df = x.dh = x.re = x.rf = x.rh = 0; if (d0 > 0) x[/^15/.test(regle) ? "dh" : "de"] = d0; else x.re = -d0; }
    return x;
  };
  // détail d'un compte par sous-comptes (libellé, N, N-1)
  const detailComptes = (L, D, N, N1, prefixe, sens) => {
    const tous = {}; for (const c in N.soldes) if (c.startsWith(prefixe) && c.length > prefixe.length) tous[c] = 1; for (const c in N1.soldes) if (c.startsWith(prefixe) && c.length > prefixe.length) tous[c] = 1;
    const v = (j, c) => j.dispo ? sens * num(j.soldes[c]) : 0;
    return Object.keys(tous).sort().map(c => ({ lib: (root.ENGINE && root.ENGINE.libCompte ? root.ENGINE.libCompte(D, c) : "") || c, N: v(N, c), N1: N1.dispo ? v(N1, c) : "" })).filter(x => Math.abs(x.N) > 0.5 || Math.abs(num(x.N1)) > 0.5);
  };

  DGI.produire = (D, rec, modele) => {
    const L = root.LIASSE, SP = root.LIASSE_DGI_SPEC; rec = rec || {}; const tx = rec.tx || {}, ov = rec.ovDGI || {};
    const R = L.calculer(D, rec); const V = R.V; const { N, N1, p } = R.ctx;
    const avert = [];
    const k = (c) => { if (c in V && V[c] !== undefined && V[c] !== null) return V[c]; if (c in tx) return tx[c]; return ""; };
    const S = {}; // valeurs, adresses du modèle d'origine
    const fmt = (f, a) => modele.formats[f + "!" + a];
    // "" = cellule vide (comme une case non remplie : ISBLANK vrai, champ non exporté)
    const met = (f, a, v) => { if (v === undefined) return; if (v === "" || (typeof v === "number" && !isFinite(v))) v = null; if (fmt(f, a) === "date" && typeof v === "string" && v) v = serie(v); S[f + "!" + a] = v; };
    const regle = (j, rg) => { if (!rg) return 0; const neg = rg.startsWith("-"); const v = L.evalRegle(j, neg ? rg.slice(1) : rg); return neg ? -v : v; };
    // valeurs converties au format des listes de la DGI (onglet Referentiels)
    const deux = v => v === "" || v == null ? "" : String(v).padStart(2, "0");
    const special = { "@dateDebut": serie(p.deb), "@dateFin": serie(p.fin), "@duree": L.dureeMois(p.deb, p.fin),
      "@ifu": String(k("id.ifu") || "").replace(/\s/g, ""),
      "@r1.appro": { oui: "Oui", non: "Non" }[tx["r1.appro"]] || "",
      "@r2.fj": deux(tx["r2.fj"]), "@r2.rf": tx["r2.rf"] ? String(tx["r2.rf"]) : "", "@r2.pays": deux(tx["r2.pays"] || "01"), "@r2.an": tx["r2.an"] ? +tx["r2.an"] : "",
      "@r2.controle": { public: "Entité sous contrôle public", national: "Entité sous contrôle privé national", etranger: "Entité sous contrôle privé étranger" }[tx["r2.controle"] || "national"] };

    for (const f in SP) {
      const s = SP[f];
      if (s.type === "cles") for (const a in s.cellules) { const c = s.cellules[a]; let v = c in special ? special[c] : c.startsWith("-") ? -num(k(c.slice(1))) : k(c); if (typeof v === "number") v = r2(v); met(f, a, v); }
      else if (s.type === "soldes") for (const [r, rg] of s.lignes) {
        const vN = r2(regle(N, rg)); met(f, s.N + r, vN); met(f, s.N1 + r, N1.dispo ? r2(regle(N1, rg)) : "");
        if (s.ech && !(s.sansEch || []).includes(r)) s.ech.forEach((c, i) => met(f, c + r, i === s.echDefaut ? vN : 0));
      }
      else if (s.type === "immo" || s.type === "amort") for (const [r, rg] of s.lignes) {
        const x = s.type === "immo" ? mouvementsImmo(L, N, N1, rg) : amortissements(L, N, N1, rg);
        for (const c in s.cols) met(f, s.cols[c] + r, r2(x[c]));
      }
      else if (s.type === "cession") { const x = cessions(L, N, s.lignes); for (const [r] of s.lignes) for (const c in s.cols) met(f, s.cols[c] + r, r2(x[r][c])); }
      else if (s.type === "prov") for (const [r, rg] of s.lignes) { const x = provisions(L, N, N1, rg); for (const c in s.cols) met(f, s.cols[c] + r, r2(x[c])); }
      else if (s.type === "locacq") { // biens pris en location-acquisition : acquisitions passées en contrepartie d'un compte 17
        const acq = {}; for (const lignes of N.pieces) if (lignes.some(l => /^17/.test(l.compte) && l.c > 0)) lignes.filter(l => estImmo(l.compte) && l.d > 0).forEach(l => acq[l.compte] = (acq[l.compte] || 0) + l.d);
        for (const [r, rg] of s.lignes) { const g = L.regleComptes(rg); let a = 0; for (const c in acq) if (L.dansRegle(c, g)) a += acq[c];
          const nat = tx["n3b." + r + ".nat"] || (a ? (r <= 12 ? "I" : "M") : ""); met(f, s.natCol + r, nat);
          for (const c in s.cols) met(f, s.cols[c] + r, c === "a" ? r2(a) : 0); }
      }
      else if (s.type === "bilan") {
        const act = { AE: 12, AF: 13, AG: 14, AH: 15, AJ: 17, AK: 18, AL: 19, AM: 20, AN: 21, AP: 22, AR: 24, AS: 25, BA: 27, BB: 28, BH: 30, BI: 31, BJ: 32, BQ: 34, BR: 35, BS: 36, BU: 38 };
        for (const ref in act) { met(f, "F" + act[ref], r2(V["A." + ref + ".b"])); met(f, "G" + act[ref], r2(V["A." + ref + ".a"])); met(f, "I" + act[ref], N1.dispo ? r2(V["A." + ref + ".n1"]) : 0); }
        const pas = { CA: 11, CB: 12, CD: 13, CE: 14, CF: 15, CG: 16, CH: 17, CJ: 18, CL: 19, CM: 20, DA: 22, DB: 23, DC: 24, DH: 27, DI: 28, DJ: 29, DK: 30, DM: 31, DN: 32, DQ: 35, DR: 36, DV: 38 };
        for (const ref in pas) { met(f, "M" + pas[ref], r2(V["P." + ref + ".N"])); met(f, "N" + pas[ref], N1.dispo ? r2(V["P." + ref + ".N1"]) : 0); }
        // « dont placement net » (terrains et bâtiments immeubles de placement)
        const pl = (j, b, a) => j.dispo ? r2(L.evalRegle(j, "S:" + b) - L.evalRegle(j, "P:" + a)) : "";
        met(f, "C17", pl(N, "2261,2262", "28261,28262")); met(f, "D17", pl(N1, "2261,2262", "28261,28262"));
        met(f, "C18", pl(N, "237,2318,2328", "2837")); met(f, "D18", pl(N1, "237,2318,2328", "2837"));
      }
      else if (s.type === "resultat") { // le modèle DGI attend des montants signés : charges en négatif
        const sens = {}; for (const [ref, , rg] of root.LIASSE_SPEC.resultat) sens[ref] = String(rg).startsWith("S:") ? -1 : 1;
        for (const ref in s.lignes) { met(f, s.N + s.lignes[ref], r2(sens[ref] * num(V["R." + ref + ".N"]))); met(f, s.N1 + s.lignes[ref], N1.dispo ? r2(sens[ref] * num(V["R." + ref + ".N1"])) : 0); }
      }
      else if (s.type === "tft") for (const ref in s.lignes) { const a = V["T." + ref + ".N"], b = V["T." + ref + ".N1"]; met(f, s.N + s.lignes[ref], a === "" ? 0 : r2(a)); met(f, s.N1 + s.lignes[ref], b === "" ? 0 : r2(b)); }
      else if (s.type === "effectifs") { // NOTE 27B : effectifs et masse salariale par qualification, nationalité et sexe
        const cE = { C: "E", D: "F", E: "G", F: "H", G: "I", H: "J" }, cM = { J: "L", K: "M", L: "O", M: "P", N: "Q", O: "R" };
        for (const [y, r] of [["YA", 12], ["YB", 13], ["YC", 14], ["YD", 15], ["YF", 17], ["YG", 18]]) { for (const c in cE) met(f, cE[c] + r, num(V[`n27b.${y}.${c}`])); for (const c in cM) met(f, cM[c] + r, r2(V[`n27b.${y}.${c}`])); }
        for (const [y, r] of [["YH", 22], ["YI", 23], ["YJ", 24], ["YK", 25], ["YM", 27], ["YN", 28]]) for (const c in cE) met(f, cE[c] + r, num(V[`n27b.${y}.${c}`]));
        met(f, "L25", r2(V["n27b.YL.K"]));
      }
      else if (s.type === "cinqans") { // NOTE 31
        const lig = { 11: "capsoc", 12: "ao", 13: "adp", 15: "conv", 16: "sous", 18: "ca", 19: "rao", 20: "part", 21: "is", 22: "rn", 24: "rdist", 25: "divact", 27: "eff", 28: "effext", 29: "masse", 30: "avs", 31: "pext" };
        const cols = { G: "N", H: "N1", I: "N2", J: "N3", K: "N4" };
        for (const r in lig) for (const c in cols) { const v = V[`n31.${lig[r]}.${cols[c]}`]; met(f, c + r, v === "" || v == null ? "" : r2(v)); }
      }
      else if (s.type === "indicateurs") { // NOTE 34 : les montants à déduire sont saisis en négatif (les totaux de la DGI les additionnent)
        const lig = { 11: "ca", 12: "mc", 13: "va", 14: "ebe", 15: "re", 16: "rf", 17: "rao", 18: "rhao", 19: "rn", 22: "vcc", 23: "pcc", 25: "rfin", 26: "gch", 27: "tcf", 29: "tchao", 30: "-ff", 31: "-pch", 33: "-part", 34: "-is", 36: "-div", 39: "reco", 40: "rfi", 42: "cp", 43: "df", 45: "-ai", 47: "ace", 48: "-pce", 50: "ach", 51: "-pch2", 55: "ctl", 57: "fop", 58: "fin", 59: "ffi", 62: "endb", 63: "-ta" };
        for (const [col, suf, j] of [["F", "N", N], ["G", "N1", N1]]) {
          for (const r in lig) { const id = lig[r].replace("-", ""), neg = lig[r].startsWith("-"); const v = V[`n34.${id}.${suf}`]; met(f, col + r, v === "" || v == null ? "" : r2((neg ? -1 : 1) * num(v))); }
          // produits et charges HAO séparés (le moteur les donne nets)
          met(f, col + 28, j.dispo ? r2(L.evalRegle(j, "P:84,88,-848")) : ""); met(f, col + 32, j.dispo ? r2(-L.evalRegle(j, "S:83")) : "");
        }
      }
    }

    // ---------- tableaux à nombre de lignes variable ----------
    const T = {}; // code -> [ { position colonne: valeur } ]
    const banques = []; for (let i = 1; i <= 20; i++) if (tx["r1.banque" + i] || tx["r1.compte" + i]) banques.push({ 1: tx["r1.banque" + i] || "", 8: tx["r1.compte" + i] || "" });
    if (!banques.length) { const vus = new Set(); for (const c in N.soldes) if (/^52/.test(c) && !vus.has(c)) { vus.add(c); const lib = (root.ENGINE.libCompte && root.ENGINE.libCompte(D, c)) || ""; if (lib) banques.push({ 1: lib, 8: (D.plan && D.plan[c] && D.plan[c].numero) || "" }); } }
    T.NO_FR1B = banques.slice(0, 11);
    const acts = []; for (let i = 0; i < 30 && (`r2.act${i}.des` in V); i++) { if (!V[`r2.act${i}.des`] && !num(V[`r2.act${i}.ca`])) continue; acts.push({ 1: V[`r2.act${i}.des`], 16: V[`r2.act${i}.code`], 25: r2(V[`r2.act${i}.ca`]), 34: V[`r2.act${i}.pct`] === "" ? "" : num(V[`r2.act${i}.pct`]) / 100 }); }
    T.NO_FR2B = acts.length ? acts : [{}];
    const pers = (pre, n, cols) => { const o = []; for (let i = 0; i < n; i++) { const g = c => V[`${pre}${i}.${c}`] || ""; if (!g("nom") && !g("prenoms")) continue; o.push(cols(g)); } return o; };
    T.NO_FR3A = pers("r3.dir", 6, g => ({ 1: (g("nom") + " " + g("prenoms")).trim(), 3: tx["r3.dir.nat"] || "", 5: g("qualite"), 6: g("ifu"), 8: g("adresse") }));
    T.NO_FR3B = pers("r3.ca", 6, g => ({ 1: (g("nom") + " " + g("prenoms")).trim(), 3: g("structure"), 5: g("qualite"), 7: g("adresse") }));
    T.NO_NOTE4B = []; for (let i = 0; i < 5; i++) { const g = c => V[`n4.fil${i}.${c}`]; if (!g("nom")) continue; T.NO_NOTE4B.push({ 1: g("nom"), 5: g("loc"), 6: num(g("val")), 7: g("pct") === "" ? "" : num(g("pct")) / 100, 8: num(g("cp")), 9: g("res") === "" ? "" : String(g("res")) }); }
    for (const [code, g] of [["NO_NOTE12A1", "eca"], ["NO_NOTE12A2", "ecp"]]) { T[code] = []; for (let i = 0; i < 4; i++) { const v = c => V[`n12.${g}${i}.${c}`]; if (!v("lib")) continue; T[code].push({ 1: v("lib"), 5: v("dev"), 6: num(v("mt")), 7: num(v("c1")), 8: num(v("c2")), 9: num(v("var")) }); } }
    const detail = (code, prefixe, sens) => { T[code] = detailComptes(L, D, N, N1, prefixe, sens).map(x => ({ 1: x.lib, 7: r2(x.N), 8: x.N1 === "" ? "" : r2(x.N1) })); };
    detail("NO_NOTE12B1", "781", 1); detail("NO_NOTE12B2", "787", 1);
    T.NO_NOTE13B = []; for (let i = 0; i < 8; i++) { const v = c => V[`n13.a${i}.${c}`]; if (!v("nom")) continue; T.NO_NOTE13B.push({ 1: v("nom"), 5: tx[`n13.a${i}.ifu`] || "", 6: v("nat") || "", 8: tx[`n13.a${i}.pays`] || "", 9: v("nature") || "Ordinaires", 10: v("nb") === "" ? "" : num(v("nb")), 12: num(v("cess")) }); }
    if (!T.NO_NOTE13B.length) T.NO_NOTE13B = [{}];
    // valeur nominale (NOTE 13 L8) : saisie, sinon capital / nombre total d'actions ou parts (la DGI calcule montant = nominal × nombre)
    { const nb = T.NO_NOTE13B.reduce((s, x) => s + num(x[10]), 0); const nominal = num(V["n13.nominal"]) || (nb ? r2(num(V["P.CA.N"]) / nb) : 0); if (nominal) S["NOTE 13!L8"] = nominal; }
    const det2 = (code, prefixe, sens) => { T[code] = detailComptes(L, D, N, N1, prefixe, sens).map(x => ({ 1: x.lib, 6: r2(x.N), 7: x.N1 === "" ? "" : r2(x.N1) })); };
    det2("NO_NOTE21B", "707", -1); det2("NO_NOTE30B", "831", 1); det2("NO_NOTE30C", "841", -1);
    for (const code of ["NO_NOTE3E3", "NO_NOTE16C1", "NO_NOTE16C2", "NO_NOTE8A2", "NO_NOTE8A3"]) T[code] = (rec.tableaux && rec.tableaux[code]) || [];
    for (const code of ["NO_NOTE32", "NO_NOTE33"]) T[code] = (rec.tableaux && rec.tableaux[code]) || [{}];
    // saisies faites dans l'écran pour un tableau variable : elles remplacent le calcul
    if (rec.tableaux) for (const code in rec.tableaux) if (Array.isArray(rec.tableaux[code]) && rec.tableaux[code].length) T[code] = rec.tableaux[code];

    // dernière ligne fixe : capital non appelé (13B), divers (R2), non ventilé (32, 33)
    const fixeFin = { NO_NOTE13B: { 11: r2(-num(V["P.CB.N"])) }, NO_FR2B: { 25: r2(V["r2.divers.ca"]), 34: V["r2.divers.pct"] === "" ? "" : num(V["r2.divers.pct"]) / 100 },
      NO_NOTE32: (() => { const o = {}; const cols = { C: 5, D: 6, E: 7, F: 8, G: 9, H: 10, I: 11, J: 12, K: 13, L: 14, M: 15, N: 16 }; for (const c in cols) { const v = V[`n32.nv.${c}`]; if (v !== "" && v != null) o[cols[c]] = r2(v); } return o; })(),
      NO_NOTE33: (() => { const o = {}; const cols = { C: 6, D: 7, E: 8, F: 9, G: 10, H: 11, I: 12 }; for (const c in cols) { const v = V[`n33.nv.${c}`]; if (v !== "" && v != null) o[cols[c]] = r2(v); } return o; })() };

    // agrandissement du modèle selon le nombre de lignes, puis adresses définitives
    const lignes = {}; for (const code in T) lignes[code] = Math.max(1, T[code].length);
    const m = DGI.copieModele(modele); const ops = DGI.agrandir(m, lignes, null);
    const deplace = (f, a) => { let x = DGI.decoupe(a); for (const o of ops) if (o.feuille === f && x.r >= o.R) x = { c: x.c, r: x.r + o.k }; return DGI.colL(x.c) + x.r; };
    const saisies = {};
    for (const key in S) { const i = key.lastIndexOf("!"); const f = key.slice(0, i); saisies[f + "!" + deplace(f, key.slice(i + 1))] = S[key]; }
    for (const code in T) {
      const t = m.tableaux[code]; if (!t) continue; const d = DGI.decoupe(t.debut), fin = DGI.decoupe(t.fin);
      T[code].forEach((ligne, i) => { for (const pos in ligne) { const v = ligne[pos]; if (v === "" || v == null) continue; saisies[t.feuille + "!" + DGI.colL(d.c + +pos - 1) + (d.r + i)] = typeof v === "number" ? r2(v) : v; } });
      if (fixeFin[code]) for (const pos in fixeFin[code]) { const v = fixeFin[code][pos]; if (v === "" || v == null) continue; saisies[t.feuille + "!" + DGI.colL(d.c + +pos - 1) + fin.r] = v; }
    }
    // compléments saisis dans l'écran « Compléments DGI » (adresses du modèle d'origine, décalées si des lignes ont été ajoutées)
    for (const key in ov) { const v = ov[key]; if (v === "" || v == null) continue; const i = key.lastIndexOf("!"); const f = key.slice(0, i);
      saisies[f + "!" + deplace(f, key.slice(i + 1))] = typeof v === "number" ? v : (/^-?\d+([.,]\d+)?$/.test(String(v).trim()) ? +String(v).replace(",", ".") : v); }
    // une cellule de formule de la DGI n'est jamais écrasée
    for (const a in saisies) if (a in m.formules) { avert.push("Cellule calculée par la DGI ignorée : " + a); delete saisies[a]; }
    return { modele: m, saisies, lignes, ops, R, avert, ifu: String(k("id.ifu") || "").replace(/\s/g, ""), exercice: p.fin.slice(0, 4) };
  };
})(typeof window !== "undefined" ? window : globalThis);

/* ---------- contrôles de cohérence avant dépôt ----------
   Égalités entre états et notes (comme les contrôles d'e-services), codes des listes officielles,
   format de l'IFU et de l'exercice, valeurs non numériques, « non ventilé » ≤ 1 %. */
(function (root) {
  "use strict";
  const DGI = root.DGI;
  const num = v => (typeof v === "number" && isFinite(v)) ? v : 0;
  // [libellé, cellule A, cellule B, signe de B] — adresses du modèle d'origine (décalées si des lignes ont été ajoutées)
  const EGALITES = [
    ["Bilan équilibré : total actif net = total passif (N)", "BILAN!H39", "BILAN!M39"],
    ["Bilan équilibré : total actif net = total passif (N-1)", "BILAN!I39", "BILAN!N39"],
    ["Résultat net du compte de résultat = résultat du bilan (N)", "RESULTAT!I52", "BILAN!M18"],
    ["Résultat net du compte de résultat = résultat du bilan (N-1)", "RESULTAT!J52", "BILAN!N18"],
    ["TFT : trésorerie au 31/12 (ZH) = trésorerie actif - trésorerie passif du bilan", "TFT!I40", "=BILAN!H37-BILAN!M37"],
    ["TFT : trésorerie au 1er janvier (ZA) = trésorerie nette N-1 du bilan", "TFT!I10", "=BILAN!I37-BILAN!N37"],
    ["Note 3A : immobilisations brutes à la clôture = bilan (brut)", "'NOTE 3A'!J30", "BILAN!F26"],
    ["Note 4 : immobilisations financières nettes = bilan (AQ)", "'NOTE 4'!F21", "BILAN!H23"],
    ["Note 5 : actif circulant HAO net = bilan (BA)", "'NOTE 5'!E14", "BILAN!H27"],
    ["Note 5 : dettes circulantes HAO = bilan (DH)", "'NOTE 5'!E26", "BILAN!M27"],
    ["Note 6 : stocks nets = bilan (BB)", "'NOTE 6'!E19", "BILAN!H28"],
    ["Note 7 : clients nets = bilan (BI)", "'NOTE 7'!E19", "BILAN!H31"],
    ["Note 7 : clients créditeurs = bilan (DI)", "'NOTE 7'!E23", "BILAN!M28"],
    ["Note 8 : autres créances nettes = bilan (BJ)", "'NOTE 8'!E21", "BILAN!H32"],
    ["Note 9 : titres de placement nets = bilan (BQ)", "'NOTE 9'!E18", "BILAN!H34"],
    ["Note 10 : valeurs à encaisser nettes = bilan (BR)", "'NOTE 10'!E17", "BILAN!H35"],
    ["Note 11 : disponibilités nettes = bilan (BS)", "'NOTE 11'!E23", "BILAN!H36"],
    ["Note 13 : répartition du capital = capital du bilan (CA)", "'NOTE 13'!K12", "BILAN!M11"],
    ["Note 14 : primes = bilan (CD)", "'NOTE 14'!F14", "BILAN!M13"],
    ["Note 14 : réserves indisponibles = bilan (CF)", "'NOTE 14'!F20", "BILAN!M15"],
    ["Note 15A : subventions d'investissement = bilan (CL)", "'NOTE 15A'!E17", "BILAN!M19"],
    ["Note 15A : provisions réglementées = bilan (CM)", "'NOTE 15A'!E25", "BILAN!M20"],
    ["Note 16A : emprunts et dettes financières = bilan (DA)", "'NOTE 16A'!E19", "BILAN!M22"],
    ["Note 16A : dettes de location-acquisition = bilan (DB)", "'NOTE 16A'!E25", "BILAN!M23"],
    ["Note 16A : provisions pour risques et charges = bilan (DC)", "'NOTE 16A'!E39", "BILAN!M24"],
    ["Note 17 : fournisseurs = bilan (DJ)", "'NOTE 17'!F18", "BILAN!M29"],
    ["Note 17 : fournisseurs débiteurs = bilan (BH)", "'NOTE 17'!F22", "BILAN!H30"],
    ["Note 18 : dettes fiscales et sociales = bilan (DK)", "'NOTE 18'!E26", "BILAN!M30"],
    ["Note 19 : autres dettes = bilan (DM)", "'NOTE 19'!E28", "BILAN!M31"],
    ["Note 19 : provisions pour risques à court terme = bilan (DN)", "'NOTE 19'!E29", "BILAN!M32"],
    ["Note 20 : banques, crédits d'escompte et de trésorerie = bilan (DQ + DR)", "'NOTE 20'!F18", "=BILAN!M35+BILAN!M36"],
    ["Note 21 : chiffre d'affaires = compte de résultat (XB)", "'NOTE 21'!F29", "RESULTAT!I18"],
    ["Note 21 : production immobilisée = compte de résultat (TF)", "'NOTE 21'!F30", "RESULTAT!I20"],
    ["Note 21 : subventions d'exploitation = compte de résultat (TG)", "'NOTE 21'!F31", "RESULTAT!I21"],
    ["Note 21 : autres produits = compte de résultat (TH)", "'NOTE 21'!F32", "RESULTAT!I22"],
    ["Note 22 : achats = compte de résultat (RA + RC + RE)", "=('NOTE 22'!F13+'NOTE 22'!F18+'NOTE 22'!F33)", "=-(RESULTAT!I12+RESULTAT!I24+RESULTAT!I26)"],
    ["Note 23 : transports = compte de résultat (RG)", "'NOTE 23'!F16", "=-RESULTAT!I28"],
    ["Note 24 : services extérieurs = compte de résultat (RH)", "'NOTE 24'!F24", "=-RESULTAT!I29"],
    ["Note 25 : impôts et taxes = compte de résultat (RI)", "'NOTE 25'!F14", "=-RESULTAT!I30"],
    ["Note 26 : autres charges = compte de résultat (RJ)", "'NOTE 26'!F19", "=-RESULTAT!I31"],
    ["Note 27A : charges de personnel = compte de résultat (RK)", "'NOTE 27A'!F17", "=-RESULTAT!I33"],
    ["Note 29 : frais financiers = compte de résultat (RM)", "'NOTE 29'!F19", "=-RESULTAT!I41"],
    ["Note 29 : revenus financiers = compte de résultat (TK)", "'NOTE 29'!F29", "RESULTAT!I38"],
    ["Note 30 : autres produits HAO = compte de résultat (TO)", "'NOTE 30'!F29", "RESULTAT!I46"],
    ["Note 30 : participation des travailleurs = compte de résultat (RQ)", "'NOTE 30'!F17", "=-RESULTAT!I50"],
    ["Note 34 : trésorerie nette = contrôle (trésorerie actif - passif)", "'NOTE 34'!F54", "'NOTE 34'!F55"],
  ];
  const LISTES = [ // [feuille, cellule, liste, libellé]
    ["FICHE R1", "Q47", "FR1 ZS", "Fiche R1 : états financiers approuvés (Oui / Non)"],
    ["FICHE R1", "Q17", "FR1 & FR2B Code nomenclature d'activité", "Fiche R1 : code activité principale (nomenclature DGI)"],
    ["FICHE R2", "Q9", "FR2A ZX", "Fiche R2 : code forme juridique"],
    ["FICHE R2", "Q11", "ZY", "Fiche R2 : code régime fiscal"],
    ["FICHE R2", "Q13", "ZZ1", "Fiche R2 : code pays du siège"],
    ["FICHE R2", "W11", "Contrôle de l'Entité", "Fiche R2 : contrôle de l'entité"],
  ];
  DGI.controles = (P, xmlChamps) => {
    const m = P.modele, cl = DGI.Classeur(m, P.saisies), C = [];
    const deplace = (f, a) => { let x = DGI.decoupe(a); for (const o of P.ops) if (o.feuille === f && x.r >= o.R) x = { c: x.c, r: x.r + o.k }; return DGI.colL(x.c) + x.r; };
    const expr = (e) => { // « =formule » ou référence ; les références suivent les lignes ajoutées
      const f = e.startsWith("=") ? e.slice(1) : e;
      const g = DGI.transformeRefs(f, "", (fe, r) => { for (const o of P.ops) if (o.feuille === fe && r >= o.R) r += o.k; return r; });
      return cl.evaluer(g);
    };
    const ok = (t, cond, det, bloquant) => C.push({ t, ok: !!cond, det: det || "", bloquant: bloquant !== false });
    const fmt = v => (Math.round(num(v))).toLocaleString("fr-FR");
    for (const [t, a, b] of EGALITES) {
      const x = expr(a), y = expr(b); if (x && x.err || y && y.err) { ok(t, false, "valeur en erreur"); continue; }
      const e = Math.abs(num(x) - num(y)); ok(t, e < 1, e < 1 ? fmt(x) : "écart " + fmt(num(x) - num(y)) + " (" + fmt(x) + " / " + fmt(y) + ")");
    }
    // répartition du chiffre d'affaires (fiche R2) : la somme fait 100 %
    { const t = m.tableaux.NO_FR2B; const d = DGI.decoupe(t.debut), f = DGI.decoupe(t.fin); let ca = 0, pct = 0;
      for (let r = d.r; r <= f.r; r++) { ca += num(cl.valeur(t.feuille, DGI.colL(d.c + 24) + r)); pct += num(cl.valeur(t.feuille, DGI.colL(d.c + 33) + r)); }
      const xb = num(cl.valeur("RESULTAT", "I18")); if (xb) { ok("Fiche R2 : répartition du chiffre d'affaires = CA du compte de résultat", Math.abs(ca - xb) < 1, fmt(ca) + " / " + fmt(xb)); ok("Fiche R2 : total des pourcentages d'activité = 100 %", Math.abs(pct - 1) < 0.0002, (pct * 100).toFixed(2) + " %"); } }
    // non ventilé ≤ 1 % (notes 32 et 33)
    { const tot = num(cl.valeur("RESULTAT", "I18")) + num(cl.valeur("RESULTAT", "I19")) + num(cl.valeur("RESULTAT", "I20")); const t = m.tableaux.NO_NOTE32; const fin = DGI.decoupe(t.fin);
      let nv = 0; for (const c of ["F", "H", "J"]) nv += num(cl.valeur("NOTE 32", c + fin.r)); if (nv) ok("Note 32 : « non ventilé » ≤ 1 % du total des produits", nv <= tot * 0.01 + 0.5, fmt(nv) + " pour " + fmt(tot) + " : détaillez la production par produit", false); }
    // codes des listes officielles
    for (const [f, a, l, t] of LISTES) { const v = cl.valeur(f, deplace(f, a)); if (v === null || v === "") continue; const liste = m.listes[l] || []; ok(t, liste.includes(String(v)), "« " + v + " » n'est pas dans la liste de la DGI"); }
    { const t = m.tableaux.NO_FR2B, d = DGI.decoupe(t.debut), f = DGI.decoupe(t.fin); for (let r = d.r; r < f.r; r++) { const v = cl.valeur(t.feuille, DGI.colL(d.c + 15) + r); if (v && !m.listes["FR1 & FR2B Code nomenclature d'activité"].includes(String(v))) ok("Fiche R2 : code nomenclature de l'activité (ligne " + (r - d.r + 1) + ")", false, "« " + v + " » n'est pas dans la nomenclature de la DGI"); } }
    for (const r of [11, 12, 13, 14]) { const v = cl.valeur("NOTE 3B", "E" + r); if (v) ok("Note 3B : nature du contrat (I, M ou A)", ["I", "M", "A"].includes(String(v)), "« " + v + " »"); }
    // identification
    ok("IFU : 13 chiffres, sans espace", /^\d{13}$/.test(P.ifu || ""), P.ifu ? "« " + P.ifu + " »" : "IFU manquant : renseignez-le dans l'onglet Identification");
    ok("Exercice : année sur 4 chiffres", /^\d{4}$/.test(P.exercice || ""), P.exercice);
    // valeurs refusées par l'export XML (montant non numérique, texte de plus de 500 caractères)
    for (const e of (xmlChamps && xmlChamps.erreurs) || []) ok("Export XML : " + e.feuille + " " + e.cellule, false, e.message);
    return C;
  };
})(typeof window !== "undefined" ? window : globalThis);

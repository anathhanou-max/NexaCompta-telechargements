/* NexaCompta — moteur de la liasse fiscale SYSCOHADA révisé (système normal, modèle DGI Bénin).
   Calcule toutes les cellules du gabarit (bilan, compte de résultat, TFT, notes 1 à 36, fiches R1 à R4)
   à partir de la comptabilité (ou d'une balance importée), applique les saisies de l'utilisateur et produit les contrôles. */
(function (root) {
  "use strict";
  const E = root.ENGINE, SPEC = root.LIASSE_SPEC;
  const L = {};
  const num = v => (v === "" || v == null || isNaN(+v)) ? 0 : +v;
  const r0 = v => Math.round(num(v));
  const iso = (y, m, d) => y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  const anMoins = (d, n) => { const y = +d.slice(0, 4) - n; const md = d.slice(5); return md === "02-29" ? y + "-02-28" : y + "-" + md; };
  const fdate = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "";

  // ---------- règles de comptes ----------
  const parseRegle = (txt) => { const inc = [], exc = []; String(txt || "").split(/[,;\s]+/).filter(Boolean).forEach(p => p.startsWith("-") ? exc.push(p.slice(1)) : inc.push(p)); return { inc, exc }; };
  const cache = new Map();
  const regle = txt => { if (!cache.has(txt)) cache.set(txt, parseRegle(txt)); return cache.get(txt); };
  // le préfixe le plus long l'emporte : « 64,-641,6418 » prend 6418 tout en excluant le reste de 641
  const dans = (compte, rg) => { const c = String(compte); let i = -1, e = -1; for (const p of rg.inc) if (p.length > i && c.startsWith(p)) i = p.length; if (i < 0) return false; for (const p of rg.exc) if (p.length > e && c.startsWith(p)) e = p.length; return i > e; };

  // ---------- jeux de soldes ----------
  // un « jeu » = { soldes: {compte: solde D-C}, tiers: {compte|tiers: solde}, md: {compte: mvt débit}, mc: {compte: mvt crédit}, pieces: [...] }
  const vide = () => ({ soldes: {}, tiers: {}, md: {}, mc: {}, pieces: [], dispo: false });
  const ajoute = (j, compte, tiers, sd) => { j.soldes[compte] = (j.soldes[compte] || 0) + sd; const k = compte + "|" + (tiers || ""); j.tiers[k] = (j.tiers[k] || 0) + sd; };
  // soldes à une date (lignes depuis la dernière clôture) + mouvements de la période [deb, fin] hors à-nouveaux
  L.jeuCompta = (D, deb, fin) => {
    const j = vide(); const lignes = E.lignesPour(D, fin).filter(l => l.date <= fin);
    if (!lignes.length) return j;
    j.dispo = lignes.some(l => l.date >= deb || l.jrn === "AN");
    const pieces = {};
    for (const l of lignes) {
      ajoute(j, l.compte, l.tiers, l.d - l.c);
      if (l.date >= deb && l.jrn !== "AN") { j.md[l.compte] = (j.md[l.compte] || 0) + l.d; j.mc[l.compte] = (j.mc[l.compte] || 0) + l.c; (pieces[l.pid] = pieces[l.pid] || []).push(l); }
    }
    j.pieces = Object.values(pieces);
    return j;
  };
  // balance importée : lignes {compte, d, c, md, mc} (soldes et mouvements)
  L.jeuBalance = (bal) => {
    const j = vide(); if (!bal || !bal.length) return j; j.dispo = true; j.importe = true;
    for (const b of bal) { ajoute(j, String(b.compte), "", num(b.d) - num(b.c)); if (num(b.md)) j.md[b.compte] = num(b.md); if (num(b.mc)) j.mc[b.compte] = num(b.mc); }
    return j;
  };
  // résultat d'une période : on reprend les soldes des classes 6, 7, 8 sur la période seule
  const evalRegle = (j, txt) => {
    if (!j || !j.dispo) return 0;
    const m = /^(SD|SC|S|P|MD|MC):(.*)$/.exec(txt); if (!m) return 0;
    const rg = regle(m[2]); let t = 0;
    if (m[1] === "S" || m[1] === "P") { for (const c in j.soldes) if (dans(c, rg)) t += j.soldes[c]; return m[1] === "S" ? t : -t; }
    if (m[1] === "SD" || m[1] === "SC") { for (const k in j.tiers) { const c = k.slice(0, k.indexOf("|")); if (!dans(c, rg)) continue; const s = j.tiers[k]; if (m[1] === "SD" && s > 0.0001) t += s; if (m[1] === "SC" && s < -0.0001) t -= s; } return t; }
    const src = m[1] === "MD" ? j.md : j.mc; for (const c in src) if (dans(c, rg)) t += src[c]; return t;
  };
  L.evalRegle = evalRegle;
  // comptes absents des états ou comptés deux fois : un compte au sens inhabituel (immobilisation créditrice, avance client débitrice…) n'entre dans aucun poste
  L.comptesHorsEtats = (D, j) => { const PO = (((D.liasses || {}).POSTES || {}).regles) || {}; const R = [];
    for (const [ref, , rb, ra] of SPEC.bilan_actif) if (!rb.startsWith("=")) { R.push([1, PO["A." + ref + ".b"] || rb]); if (ra) R.push([-1, PO["A." + ref + ".a"] || ra]); }
    for (const [ref, , rg] of SPEC.bilan_passif) if (!/^[=F]/.test(rg)) R.push([-1, PO["P." + ref] || rg]); R.push([-1, "P:13"]);
    for (const [ref, , rg, sg] of SPEC.resultat) if (!rg.startsWith("=")) { const x = PO["R." + ref] || rg; R.push([x[0] === "P" ? -1 : 1, x]); }
    const out = []; for (const k in j.tiers) { const s = j.tiers[k]; if (Math.abs(s) < 0.5) continue; const [c, ti] = k.split("|"); const u = { dispo: true, soldes: { [c]: s }, tiers: { [k]: s }, md: {}, mc: {} };
      const v = R.reduce((t, [g, x]) => t + g * evalRegle(u, x), 0); if (Math.abs(v - s) > 0.5) out.push({ compte: c, tiers: ti, solde: s }); }
    return out.sort((a, b) => Math.abs(b.solde) - Math.abs(a.solde)); };
  const texteHors = (D, j) => { const h = L.comptesHorsEtats(D, j); return h.length ? " · à vérifier : " + h.slice(0, 5).map(x => x.compte + (x.tiers ? " " + (((D.tiers || {})[x.tiers] || {}).nom || x.tiers) : "") + " (" + E.fmt(Math.abs(x.solde), 0) + (x.solde > 0 ? " débiteur" : " créditeur") + ")").join(", ") + (h.length > 5 ? " et " + (h.length - 5) + " autre(s)" : "") : ""; };
  // contrôle d'un paramétrage des postes : chaque compte doit rester compté une seule fois (résultat net = soldes des classes 6 à 8, bilan équilibré)
  L.verifierPostes = (D, regles, rec) => { const D2 = Object.assign({}, D, { liasses: Object.assign({}, D.liasses || {}, { POSTES: { id: "POSTES", regles } }) });
    const V = L.calculer(D2, rec || {}).V; const err = []; const n = x => +x || 0;
    let res = 0; for (const p of Object.values(D.pieces || {})) if (p && !p._del && p.statut === "valide" && p.date >= D.exoDebut && p.date <= D.exoFin) for (const l of p.lignes) if (/^[678]/.test(l.compte)) res += (+l.c || 0) - (+l.d || 0);
    if (Math.abs(n(V["R.XI.N"]) - res) > 1) err.push("Le résultat net des états (" + Math.round(n(V["R.XI.N"])) + ") ne correspond plus aux soldes des comptes de charges et de produits (" + Math.round(res) + ") : un compte est compté deux fois ou oublié.");
    if (Math.abs(n(V["A.BZ.n"]) - n(V["P.DZ.N"])) > 1) err.push("Le bilan n'est plus équilibré (actif " + Math.round(n(V["A.BZ.n"])) + ", passif " + Math.round(n(V["P.DZ.N"])) + ") : un compte est compté deux fois ou oublié.");
    return err; };
  L.regleComptes = regle; L.postes = () => SPEC; L.dansRegle = dans;

  // ---------- formules « =A+B-C » ----------
  const formule = (txt, get) => { let t = 0; const re = /([+-]?)([A-Za-z0-9_]+)/g; let m; const s = txt.replace(/^=/, ""); while ((m = re.exec(s))) t += (m[1] === "-" ? -1 : 1) * num(get(m[2])); return t; };

  // ---------- données de la liasse ----------
  L.periodes = (D) => {
    const fin = D.exoFin, deb = D.exoDebut; const fin1 = E.addDays(deb, -1), deb1 = anMoins(deb, 1); const fin2 = E.addDays(deb1, -1), deb2 = anMoins(deb1, 1);
    return { deb, fin, deb1, fin1, deb2, fin2 };
  };
  L.dureeMois = (deb, fin) => Math.max(1, Math.round(E.days(deb, fin) / 30.44));
  L.contexte = (D, rec) => {
    rec = rec || {}; const p = L.periodes(D);
    const N = rec.source === "balance" && rec.balN && rec.balN.length ? L.jeuBalance(rec.balN) : L.jeuCompta(D, p.deb, p.fin);
    let N1 = L.jeuCompta(D, p.deb1, p.fin1);
    if (!N1.dispo && rec.balN1 && rec.balN1.length) N1 = L.jeuBalance(rec.balN1);
    let N2 = L.jeuCompta(D, p.deb2, p.fin2);
    if (!N2.dispo && rec.balN2 && rec.balN2.length) N2 = L.jeuBalance(rec.balN2);
    return { D, rec, p, N, N1, N2 };
  };

  // ---------- calcul complet ----------
  L.calculer = (D, rec) => {
    const ctx = L.contexte(D, rec); const ov = (rec && rec.ov) || {}; const tx = (rec && rec.tx) || {};
    const V = {}; const set = (k, v) => { V[k] = v; };
    // paramétrage des postes (dossier) : règle de comptes propre à l'entité pour un poste du bilan ou du résultat
    const PO = (((D.liasses || {}).POSTES || {}).regles) || {}; const po = (k, def) => (PO[k] && !String(def).startsWith("=") && !String(def).startsWith("F:")) ? PO[k] : def;
    const val = (k, def) => (k in ov && ov[k] !== "" && ov[k] != null) ? num(ov[k]) : def;
    const { N, N1, N2, p } = ctx;

    // ===== compte de résultat (N et N-1) =====
    const CR = (j, col) => {
      const out = {};
      for (const [ref, , rg] of SPEC.resultat) if (!rg.startsWith("=")) out[ref] = val("R." + ref + "." + col, evalRegle(j, po("R." + ref, rg)));
      for (const [ref, , rg] of SPEC.resultat) if (rg.startsWith("=")) out[ref] = val("R." + ref + "." + col, formule(rg, x => out[x]));
      return out;
    };
    const crN = CR(N, "N"), crN1 = CR(N1, "N1"), crN2 = N2.dispo ? CR(N2, "N2") : null;
    for (const [ref] of SPEC.resultat) { set("R." + ref + ".N", crN[ref]); set("R." + ref + ".N1", N1.dispo ? crN1[ref] : ""); }

    // ===== bilan actif =====
    const actif = (j, colB, colA) => {
      const b = {}, a = {};
      for (const [ref, , rb, ra] of SPEC.bilan_actif) if (!rb.startsWith("=")) { b[ref] = evalRegle(j, po("A." + ref + ".b", rb)); a[ref] = ra ? evalRegle(j, po("A." + ref + ".a", ra)) : 0; }
      return { b, a };
    };
    const aN = actif(N), aN1 = actif(N1), aN2 = N2.dispo ? actif(N2) : null;
    const A = {};
    for (const [ref, , rb] of SPEC.bilan_actif) {
      if (rb.startsWith("=")) continue;
      const b = val("A." + ref + ".b", aN.b[ref]), a = val("A." + ref + ".a", aN.a[ref]);
      A[ref] = { b, a, n: val("A." + ref + ".n", b - a), n1: val("A." + ref + ".n1", aN1.b[ref] - aN1.a[ref]), n2: aN2 ? aN2.b[ref] - aN2.a[ref] : 0 };
    }
    for (const [ref, , rb] of SPEC.bilan_actif) if (rb.startsWith("=")) { A[ref] = {}; for (const c of ["b", "a", "n", "n1", "n2"]) A[ref][c] = val("A." + ref + "." + c, formule(rb, x => A[x][c])); }
    for (const [ref] of SPEC.bilan_actif) { set("A." + ref + ".b", A[ref].b); set("A." + ref + ".a", A[ref].a); set("A." + ref + ".n", A[ref].n); set("A." + ref + ".n1", N1.dispo ? A[ref].n1 : ""); }

    // ===== bilan passif =====
    const passif = (j, cr, col) => {
      const o = {};
      for (const [ref, , rg] of SPEC.bilan_passif) {
        if (rg.startsWith("=")) continue;
        let v = rg === "F:resultat" ? cr.XI : evalRegle(j, po("P." + ref, rg));
        if (ref === "CH") v += evalRegle(j, "P:13"); // résultat antérieur non encore affecté : présenté avec le report à nouveau
        o[ref] = val("P." + ref + "." + col, v);
      }
      for (const [ref, , rg] of SPEC.bilan_passif) if (rg.startsWith("=")) o[ref] = val("P." + ref + "." + col, formule(rg, x => o[x]));
      return o;
    };
    const pN = passif(N, crN, "N"), pN1 = passif(N1, crN1, "N1"), pN2 = N2.dispo ? passif(N2, crN2, "N2") : null;
    for (const [ref] of SPEC.bilan_passif) { set("P." + ref + ".N", pN[ref]); set("P." + ref + ".N1", N1.dispo ? pN1[ref] : ""); }

    // ===== notes « bilan » et « résultat » génériques =====
    const notes = SPEC.notes;
    const vp = (a, b) => b ? E.round((a - b) / Math.abs(b) * 100, 2) : 0;
    for (const code in notes) {
      const sp = notes[code]; if (!["bilan", "resultat", "manuel"].includes(sp.type) && code !== "NOTE 12") continue;
      if (!sp.rows.length) continue;
      const rows = [...sp.rows, ...(sp.hidden || []).map(h => h.length === 2 ? [h[0], "", h[1]] : h)]; // lignes cachées : [id, règle]
      const cols = Object.keys(sp.cols || {});
      const R = {};
      for (const [id, , rg] of rows) {
        if (String(rg).startsWith("=")) continue;
        const k = (c) => code + "." + id + "." + c;
        const nv = rg === "IN" ? 0 : evalRegle(N, rg), n1 = rg === "IN" ? 0 : evalRegle(N1, rg);
        R[id] = { N: val(k("N"), nv), N1: val(k("N1"), n1) };
      }
      for (const [id, , rg] of rows) if (String(rg).startsWith("=")) R[id] = { N: val(code + "." + id + ".N", formule(rg, x => (R[x] || {}).N)), N1: val(code + "." + id + ".N1", formule(rg, x => (R[x] || {}).N1)) };
      // échéances : par défaut tout le montant dans la colonne d'échéance naturelle
      const ech = sp.ech; const noech = new Set(sp.noech || []);
      for (const [id, , rg] of rows) {
        const r = R[id]; if (!r) continue;
        for (const e of ["E1", "E2", "E3"]) if (cols.includes(e)) r[e] = noech.has(id) ? "" : (String(rg).startsWith("=") ? null : val(code + "." + id + "." + e, e === ech ? r.N : 0));
      }
      for (const [id, , rg] of rows) if (String(rg).startsWith("=")) for (const e of ["E1", "E2", "E3"]) if (cols.includes(e) && !noech.has(id)) R[id][e] = formule(rg, x => num((R[x] || {})[e]));
      for (const [id] of sp.rows) {
        const r = R[id]; if (!r) continue;
        for (const c of cols) {
          let v;
          if (c === "N") v = r.N; else if (c === "N1") v = N1.dispo || sp.type === "manuel" ? r.N1 : "";
          else if (c === "VP") v = N1.dispo ? vp(r.N, r.N1) : ""; else if (c === "VA") v = N1.dispo ? r.N - r.N1 : "";
          else v = r[c];
          set(code + "." + id + "." + c, v);
        }
      }
      sp._R = R;
    }

    // ===== NOTE 1 (sûretés) : saisies =====
    { const sp = notes["NOTE 1"]; const R = {};
      for (const [id, , rg] of sp.rows) { const cols = rg["*"] ? ["m", "h", "n", "g"] : Object.keys(rg); R[id] = {}; for (const c of cols) R[id][c] = String(rg[c] || rg["*"]).startsWith("=") ? null : val("NOTE 1." + id + "." + c, 0); }
      for (const [id, , rg] of sp.rows) { const cols = rg["*"] ? ["m", "h", "n", "g"] : Object.keys(rg); for (const c of cols) { const f = rg[c] || rg["*"]; if (String(f).startsWith("=")) R[id][c] = formule(f, x => (R[x] || {})[c]); set("NOTE 1." + id + "." + c, R[id][c]); } } }

    // ===== NOTE 3A : immobilisations brutes (mouvements) =====
    const estImmo = c => /^2/.test(c) && !/^2[89]/.test(c);
    const mvtImmo = () => {
      // par compte : virements (pièce avec débit ET crédit sur immobilisations), réévaluations (crédit 106), le reste en acquisitions/cessions
      const vD = {}, vC = {}, rv = {};
      for (const lignes of N.pieces) {
        const deb = lignes.filter(l => estImmo(l.compte) && l.d > 0), cre = lignes.filter(l => estImmo(l.compte) && l.c > 0);
        const reeval = lignes.some(l => /^106/.test(l.compte) && l.c > 0);
        const cession = lignes.some(l => /^(81|654)/.test(l.compte));
        if (reeval) deb.forEach(l => rv[l.compte] = (rv[l.compte] || 0) + l.d);
        else if (deb.length && cre.length && !cession) { deb.forEach(l => vD[l.compte] = (vD[l.compte] || 0) + l.d); cre.forEach(l => vC[l.compte] = (vC[l.compte] || 0) + l.c); }
      }
      return { vD, vC, rv };
    };
    { const sp = notes["NOTE 3A"]; const R = {}; const mv = mvtImmo(); const somme = (src, rg) => { let t = 0; for (const c in src) if (dans(c, rg)) t += src[c]; return t; };
      for (const [id, , rg] of sp.rows) {
        if (rg.startsWith("=")) continue; const g = regle(rg);
        const o = N1.dispo ? evalRegle(N1, "S:" + rg) : 0, f = evalRegle(N, "S:" + rg);
        let a, c, v = somme(mv.vD, g), w = somme(mv.vC, g), r = somme(mv.rv, g);
        if (N.importe) { a = Math.max(0, f - o); c = Math.max(0, o - f); v = w = r = 0; if (evalRegle(N, "MD:" + rg) || evalRegle(N, "MC:" + rg)) { a = evalRegle(N, "MD:" + rg); c = evalRegle(N, "MC:" + rg); } }
        else { a = evalRegle(N, "MD:" + rg) - v - r; c = evalRegle(N, "MC:" + rg) - w; }
        // l'ouverture est déduite si l'exercice précédent n'est pas disponible : f = o + a + v + r - c - w
        const oo = N1.dispo ? o : f - a - v - r + c + w;
        const k = x => "NOTE 3A." + id + "." + x;
        R[id] = { o: val(k("o"), oo), a: val(k("a"), a), v: val(k("v"), v), r: val(k("r"), r), c: val(k("c"), c), w: val(k("w"), w) };
        R[id].f = val(k("f"), R[id].o + R[id].a + R[id].v + R[id].r - R[id].c - R[id].w);
      }
      for (const [id, , rg] of sp.rows) if (rg.startsWith("=")) { R[id] = {}; for (const c of ["o", "a", "v", "r", "c", "w", "f"]) R[id][c] = formule(rg, x => R[x][c]); }
      for (const [id] of sp.rows) for (const c of ["o", "a", "v", "r", "c", "w", "f"]) set("NOTE 3A." + id + "." + c, R[id][c]);
      sp._R = R; }

    // ===== NOTE 3B : biens en location-acquisition (acquisitions détectées : débit immobilisation / crédit 17) =====
    { const sp = notes["NOTE 3B"]; const R = {}; const acq = {};
      for (const lignes of N.pieces) if (lignes.some(l => /^17/.test(l.compte) && l.c > 0)) lignes.filter(l => estImmo(l.compte) && l.d > 0).forEach(l => acq[l.compte] = (acq[l.compte] || 0) + l.d);
      const map = { inc_brev: "212,213,214", inc_fc: "215,216", inc_aut: "217,218", cor_ter: "22", cor_bat: "231,232,233,237", cor_amg: "234,235,238", cor_mat: "24,-245", cor_tra: "245" };
      for (const [id, , rg] of sp.rows) {
        if (String(rg).startsWith("=")) continue; const g = regle(map[id] || "x"); let a = 0; for (const c in acq) if (dans(c, g)) a += acq[c];
        const k = x => "NOTE 3B." + id + "." + x;
        R[id] = { o: val(k("o"), 0), a: val(k("a"), a), v: val(k("v"), 0), r: val(k("r"), 0), c: val(k("c"), 0), w: val(k("w"), 0) }; R[id].f = val(k("f"), R[id].o + R[id].a + R[id].v + R[id].r - R[id].c - R[id].w);
        set(k("nat"), tx[k("nat")] || (a ? (id.startsWith("cor_bat") || id === "cor_ter" ? "I" : "M") : ""));
      }
      for (const [id, , rg] of sp.rows) if (String(rg).startsWith("=")) { R[id] = {}; for (const c of ["o", "a", "v", "r", "c", "w", "f"]) R[id][c] = formule(rg, x => R[x][c]); }
      for (const [id] of sp.rows) for (const c of ["o", "a", "v", "r", "c", "w", "f"]) set("NOTE 3B." + id + "." + c, R[id][c]); }

    // ===== NOTE 3C : amortissements =====
    { const sp = notes["NOTE 3C"]; const R = {};
      for (const [id, , rg] of sp.rows) {
        if (rg.startsWith("=")) continue;
        const f = evalRegle(N, "P:" + rg); let d = evalRegle(N, "MC:" + rg), s = evalRegle(N, "MD:" + rg);
        if (N.importe && !d && !s) { const o1 = N1.dispo ? evalRegle(N1, "P:" + rg) : 0; d = Math.max(0, f - o1); s = Math.max(0, o1 - f); }
        const o = N1.dispo ? evalRegle(N1, "P:" + rg) : f - d + s;
        const k = x => "NOTE 3C." + id + "." + x;
        R[id] = { o: val(k("o"), o), d: val(k("d"), d), s: val(k("s"), s) }; R[id].f = val(k("f"), R[id].o + R[id].d - R[id].s);
      }
      for (const [id, , rg] of sp.rows) if (rg.startsWith("=")) { R[id] = {}; for (const c of ["o", "d", "s", "f"]) R[id][c] = formule(rg, x => R[x][c]); }
      for (const [id] of sp.rows) for (const c of ["o", "d", "s", "f"]) set("NOTE 3C." + id + "." + c, R[id][c]); }

    // ===== NOTE 3D : plus-values et moins-values de cession =====
    { const sp = notes["NOTE 3D"]; const R = {}; for (const [id] of sp.rows) R[id] = { b: 0, am: 0, px: 0 };
      const ligneDe = c => { for (const [id, , rg] of sp.rows) if (!rg.startsWith("=") && dans(c, regle(rg))) return id; return null; };
      for (const lignes of N.pieces) {
        if (!lignes.some(l => /^(81|654)/.test(l.compte))) continue;
        const cr = lignes.filter(l => estImmo(l.compte) && l.c > 0); if (!cr.length) continue;
        const tot = cr.reduce((s, l) => s + l.c, 0);
        const am = lignes.filter(l => /^28/.test(l.compte)).reduce((s, l) => s + l.d - l.c, 0);
        const px = lignes.filter(l => /^(82|754)/.test(l.compte)).reduce((s, l) => s + l.c - l.d, 0);
        for (const l of cr) { const id = ligneDe(l.compte); if (!id) continue; const q = l.c / tot; R[id].b += l.c; R[id].am += am * q; R[id].px += px * q; }
      }
      for (const [id, , rg] of sp.rows) if (!rg.startsWith("=")) { const k = x => "NOTE 3D." + id + "." + x; R[id] = { b: val(k("b"), R[id].b), am: val(k("am"), R[id].am), px: val(k("px"), R[id].px) }; R[id].vnc = val(k("vnc"), R[id].b - R[id].am); R[id].pv = val(k("pv"), R[id].px - R[id].vnc); }
      for (const [id, , rg] of sp.rows) if (rg.startsWith("=")) { R[id] = {}; for (const c of ["b", "am", "vnc", "px", "pv"]) R[id][c] = formule(rg, x => R[x][c]); }
      for (const [id] of sp.rows) for (const c of ["b", "am", "vnc", "px", "pv"]) set("NOTE 3D." + id + "." + c, R[id][c]); }

    // ===== NOTE 4 : filiales (saisie) =====
    for (let i = 0; i < 5; i++) for (const c of ["nom", "loc", "val", "pct", "cp", "res"]) set(`n4.fil${i}.${c}`, tx[`n4.fil${i}.${c}`] ?? "");

    // ===== NOTE 12 : écarts de conversion (saisie) et transferts de charges détaillés =====
    for (const g of ["eca", "ecp"]) for (let i = 0; i < 4; i++) for (const c of ["lib", "dev", "mt", "c1", "c2", "var"]) set(`n12.${g}${i}.${c}`, tx[`n12.${g}${i}.${c}`] ?? "");
    { const detail = (pre, n) => { const o = []; const lib = c => E.libCompte(D, c) || c; const all = {}; for (const c in N.soldes) if (c.startsWith(pre) && c.length > pre.length) all[c] = -N.soldes[c]; for (const c in N1.soldes) if (c.startsWith(pre) && c.length > pre.length && !(c in all)) all[c] = 0; Object.keys(all).sort().slice(0, n).forEach(c => o.push({ c, lib: lib(c), N: all[c], N1: N1.dispo ? -(N1.soldes[c] || 0) : "" })); return o; };
      const te = detail("781", 2), tf = detail("787", 4);
      te.forEach((x, i) => { set(`n12.te${i}.lib`, tx[`n12.te${i}.lib`] || x.lib); set(`n12.te${i}.N`, val(`n12.te${i}.N`, x.N)); set(`n12.te${i}.N1`, x.N1); set(`n12.te${i}.VP`, N1.dispo ? vp(x.N, x.N1) : ""); });
      tf.forEach((x, i) => { set(`n12.tf${i}.lib`, tx[`n12.tf${i}.lib`] || x.lib); set(`n12.tf${i}.N`, val(`n12.tf${i}.N`, x.N)); set(`n12.tf${i}.N1`, x.N1); set(`n12.tf${i}.VP`, N1.dispo ? vp(x.N, x.N1) : ""); }); }

    // ===== NOTE 13 : capital (répartition saisie, contrôlée avec le capital comptable) =====
    { let nb = 0, mt = 0, cess = 0;
      for (let i = 0; i < 8; i++) { for (const c of ["nom", "nat", "nature"]) set(`n13.a${i}.${c}`, tx[`n13.a${i}.${c}`] ?? ""); for (const c of ["nb", "mt", "cess"]) { const v = tx[`n13.a${i}.${c}`]; set(`n13.a${i}.${c}`, v ?? ""); if (c === "nb") nb += num(v); if (c === "mt") mt += num(v); if (c === "cess") cess += num(v); } }
      set("n13.nominal", tx["n13.nominal"] ?? ""); set("n13.nonAppele", val("n13.nonAppele", -pN.CB)); set("n13.total.nb", nb || ""); set("n13.total.mt", mt || pN.CA); set("n13.total.cess", cess);
      V._capitalSaisi = mt; }

    // ===== NOTE 27B : effectifs et masse salariale =====
    { const cat = { YA: "Cadres supérieurs", YB: "Techniciens supérieurs et cadres moyens", YC: "Techniciens, agents de maîtrise et ouvriers qualifiés", YD: "Employés, manœuvres, ouvriers et apprentis" };
      const g = {}; for (const y of ["YA", "YB", "YC", "YD", "YE", "YF", "YG"]) g[y] = {};
      const colE = { nat: { M: "C", F: "D" }, ohada: { M: "E", F: "F" }, hors: { M: "G", F: "H" } }, colM = { nat: { M: "J", F: "K" }, ohada: { M: "L", F: "M" }, hors: { M: "N", F: "O" } };
      const bul = Object.values(D.bulletins || {}).filter(b => b && !b._del && b.date >= p.deb && b.date <= p.fin);
      const parEmp = {}; bul.forEach(b => { parEmp[b.employe] = (parEmp[b.employe] || 0) + num(b.brut); });
      for (const id in parEmp) {
        const e = (D.employes || {})[id] || {}; const y = ["YA", "YB", "YC", "YD"].includes(e.categorie) ? e.categorie : "YD";
        const n = ["nat", "ohada", "hors"].includes(e.nationalite) ? e.nationalite : "nat"; const s = e.sexe === "F" ? "F" : "M";
        const perm = e.contrat !== "Saisonnier";
        for (const yy of [y, "YE", perm ? "YF" : "YG"]) { g[yy][colE[n][s]] = (g[yy][colE[n][s]] || 0) + 1; g[yy][colM[n][s]] = (g[yy][colM[n][s]] || 0) + parEmp[id]; }
      }
      const cols = ["C", "D", "E", "F", "G", "H", "J", "K", "L", "M", "N", "O"];
      for (const y in g) { for (const c of cols) set(`n27b.${y}.${c}`, val(`n27b.${y}.${c}`, g[y][c] || 0)); set(`n27b.${y}.I`, cols.slice(0, 6).reduce((s, c) => s + num(V[`n27b.${y}.${c}`]), 0)); set(`n27b.${y}.P`, cols.slice(6).reduce((s, c) => s + num(V[`n27b.${y}.${c}`]), 0)); }
      // sans bulletins ni saisie : la masse salariale totale reprend les comptes 661 à 663 (comme Hypersoft)
      if (!num(V["n27b.YE.P"])) { const ms = evalRegle(N, "S:661,662,663"); if (ms) { set("n27b.YE.P", val("n27b.YE.P", ms)); set("n27b.YF.P", val("n27b.YF.P", ms)); } }
      // personnel extérieur : saisie (effectifs) ; facturation = comptes 667 et 637
      for (const y of ["YH", "YI", "YJ", "YK", "YL", "YM", "YN", "YO"]) for (const c of ["C", "D", "E", "F", "G", "H"]) set(`n27b.${y}.${c}`, val(`n27b.${y}.${c}`, 0));
      for (const y of ["YH", "YI", "YJ", "YK", "YM", "YN"]) set(`n27b.${y}.I`, ["C", "D", "E", "F", "G", "H"].reduce((s, c) => s + num(V[`n27b.${y}.${c}`]), 0));
      for (const c of ["C", "D", "E", "F", "G", "H"]) set(`n27b.YL.${c}`, ["YH", "YI", "YJ", "YK"].reduce((s, y) => s + num(V[`n27b.${y}.${c}`]), 0));
      set("n27b.YL.I", ["C", "D", "E", "F", "G", "H"].reduce((s, c) => s + num(V[`n27b.YL.${c}`]), 0));
      set("n27b.YL.K", val("n27b.YL.K", evalRegle(N, "S:667,637")));
      for (const c of ["C", "D", "E", "F", "G", "H", "I"]) set(`n27b.YO.${c}`, num(V[`n27b.YE.${c}`]) + num(V[`n27b.YL.${c}`]));
      V._effectif = num(V["n27b.YE.I"]); }

    // ===== NOTE 28 : provisions et dépréciations (dotations et reprises classées par nature) =====
    { const sp = notes["NOTE 28"]; const R = {}; const cl = ["o", "de", "df", "dh", "re", "rf", "rh", "f"];
      const nature = (lignes, sens) => { // sens D = dotation (crédit de la provision), R = reprise
        const cp = lignes.map(l => l.compte);
        if (sens === "D") return cp.some(c => /^(697|679)/.test(c)) ? "df" : cp.some(c => /^(85|839)/.test(c)) ? "dh" : "de";
        return cp.some(c => /^(797|779)/.test(c)) ? "rf" : cp.some(c => /^(86|849)/.test(c)) ? "rh" : "re"; };
      for (const [id, , rg] of sp.rows) {
        if (String(rg).startsWith("=")) continue; const k = x => "NOTE 28." + id + "." + x;
        const x = { o: 0, de: 0, df: 0, dh: 0, re: 0, rf: 0, rh: 0 };
        if (rg) { const g = regle(rg);
          x.o = N1.dispo ? evalRegle(N1, "P:" + rg) : 0;
          for (const lignes of N.pieces) { let c = 0, dd = 0; for (const l of lignes) if (dans(l.compte, g)) { c += l.c; dd += l.d; } if (c) x[nature(lignes, "D")] += c; if (dd) x[nature(lignes, "R")] += dd; }
          const f = evalRegle(N, "P:" + rg); if (!N1.dispo) x.o = f - (x.de + x.df + x.dh) + (x.re + x.rf + x.rh);
          if (N.importe) { const d0 = f - x.o; if (d0 > 0) x[id === "preg" ? "dh" : "de"] = d0; else x.re = -d0; } }
        R[id] = {}; for (const c of cl.slice(0, 7)) R[id][c] = val(k(c), x[c]);
        R[id].f = val(k("f"), R[id].o + R[id].de + R[id].df + R[id].dh - R[id].re - R[id].rf - R[id].rh);
      }
      for (const [id, , rg] of sp.rows) if (String(rg).startsWith("=")) { R[id] = {}; for (const c of cl) R[id][c] = formule(rg, x => R[x][c]); }
      for (const [id] of sp.rows) for (const c of cl) set("NOTE 28." + id + "." + c, R[id][c]); }

    // ===== TFT =====
    const tft = (j0, j1, cr, A0, P0, A1, P1) => {
      // j0 = exercice, j1 = exercice précédent ; A0/P0 bilan de l'exercice, A1/P1 bilan précédent (valeurs nettes)
      const T = {}; const d = (x, y) => num(x) - num(y);
      const S = (j, r) => evalRegle(j, r);
      T.ZA = num(A1.BT) - num(P1.DT);
      T.FA = num(cr.XD) + S(j0, "S:654") - S(j0, "P:754") + S(j0, "P:77") + S(j0, "P:787") + S(j0, "P:84,88") - S(j0, "S:67") - S(j0, "S:83") - S(j0, "S:87") - S(j0, "S:89");
      const baH = j => S(j, "SD:486,487,488") - S(j, "SC:498");
      T.FB = -(baH(j0) - baH(j1));
      T.FC = -d(A0.BB, A1.BB);
      T.FD = -d(num(A0.BH) + num(A0.BI) + num(A0.BJ), num(A1.BH) + num(A1.BI) + num(A1.BJ));
      const pc = (P, j) => num(P.DI) + num(P.DJ) + num(P.DK) + num(P.DM) + num(P.DN) - S(j, "SC:465") + S(j, "SC:486,487,488") - S(j, "SC:404,481,482");
      T.FE = pc(P0, j0) - pc(P1, j1);
      T.BF = T.FB + T.FC + T.FD + T.FE; T.ZB = T.FA + T.BF;
      // flux d'investissement et de financement : analyse des pièces de l'exercice (ou des mouvements de la balance importée)
      let neutre = 0, ff = 0, fg = 0, fh = 0, fi = 0, fj = 0, fk = 0, fl = 0, fm = 0, fn = 0, fo = 0, fp = 0, fq = 0;
      if (!j0.importe) {
        for (const lignes of j0.pieces) {
          const deb5 = lignes.some(l => /^5/.test(l.compte) && l.d > 0), cre5 = lignes.some(l => /^5/.test(l.compte) && l.c > 0);
          const immD = lignes.filter(l => estImmo(l.compte) && l.d > 0), immC = lignes.filter(l => estImmo(l.compte) && l.c > 0);
          const virement = immD.length && immC.length && !lignes.some(l => /^(81|654)/.test(l.compte));
          const reeval = lignes.some(l => /^106/.test(l.compte));
          const viaLA = lignes.some(l => /^17/.test(l.compte) && l.c > 0);
          // réintégration d'une immobilisation par un compte de charges ou produits HAO (remise à la valeur nette, mise au rebut annulée) : aucun décaissement
          const horsTreso = lignes.some(l => /^8/.test(l.compte) && l.c > 0);
          if (!virement && !reeval && !viaLA && !horsTreso) for (const l of immD) { if (/^21/.test(l.compte) || /^251/.test(l.compte)) ff += l.d; else if (/^2[2-5]/.test(l.compte)) fg += l.d; else if (/^2[67]/.test(l.compte)) fh += l.d; }
          if (!lignes.some(l => /^(81|654)/.test(l.compte))) for (const l of immC) if (/^27/.test(l.compte)) fj += l.c;
          // immobilisation sortie contre un compte de tiers (cession à un associé, compensation de dette) : traitée comme une cession compensée
          if (immC.length && !immD.length && !lignes.some(l => /^(5|81|654|485)/.test(l.compte))) for (const l of lignes) if (/^4/.test(l.compte) && l.d > 0) { if (immC.some(x => /^27/.test(x.compte))) fj += l.d; else fi += l.d; }
          // correction imputée directement sur les capitaux propres (report à nouveau, réserves) contre un compte de tiers : sans effet de trésorerie
          if (lignes.some(l => /^1[123]/.test(l.compte)) && !lignes.some(l => /^5/.test(l.compte)) && !lignes.every(l => /^1/.test(l.compte) || !(l.d || l.c))) for (const l of lignes) if (/^4/.test(l.compte)) neutre += l.c - l.d;
          const deb5ou46 = lignes.some(l => /^(5|46)/.test(l.compte) && l.d > 0);
          for (const l of lignes) {
            if (/^10[1-5]/.test(l.compte) && l.c > 0 && deb5ou46) fk += l.c;
            if (/^10[1-4]/.test(l.compte) && l.d > 0 && lignes.some(x => /^(5|46)/.test(x.compte) && x.c > 0)) fm += l.d;
            if (/^14/.test(l.compte) && l.c > 0 && lignes.some(x => /^(5|44)/.test(x.compte) && x.d > 0)) fl += l.c;
            if (/^465/.test(l.compte) && l.d > 0 && cre5) fn += l.d;
            if (/^16[12]/.test(l.compte) && l.c > 0 && deb5) fo += l.c;
            // autres dettes financières : mouvements de l'exercice (dépôts et cautionnements reçus, avances…), hors reclassements internes et contrats de location-acquisition
            const dette = c => (/^16/.test(c) && !/^166/.test(c)) || /^17/.test(c) || /^18[1-4]/.test(c);
            const interne = lignes.every(x => dette(x.compte) || !(x.d || x.c));
            if (!interne && dette(l.compte) && l.c > 0 && !(/^16[12]/.test(l.compte) && deb5) && !(/^17/.test(l.compte) && immD.length)) fp += l.c;
            if (!interne && dette(l.compte) && l.d > 0) fq += l.d;
          }
        }
      } else {
        ff = S(j0, "MD:21,251"); fg = S(j0, "MD:22,23,24,252"); fh = S(j0, "MD:26,27"); fj = S(j0, "MC:27");
        fk = Math.max(0, d(num(P0.CA) + num(P0.CD), num(P1.CA) + num(P1.CD))); fl = Math.max(0, d(S(j0, "P:14"), S(j1, "P:14")));
        fo = S(j0, "MC:161,162"); fp = S(j0, "MC:163,164,165,167,168,17,181,182,183,184"); fq = S(j0, "MD:161,162,163,164,165,167,168,17,181,182,183,184");
      }
      if (neutre) { T.FE -= neutre; T.BF = T.FB + T.FC + T.FD + T.FE; T.ZB = T.FA + T.BF; }
      const dfi = S(j0, "SC:404,481,482") - S(j1, "SC:404,481,482");
      T.FF = -ff; T.FG = -(fg - dfi); T.FH = -fh;
      T.FI = S(j0, "P:82") + S(j0, "P:754") - (S(j0, "SD:485") - S(j1, "SD:485")) + fi; T.FJ = fj;
      T.ZC = T.FF + T.FG + T.FH + T.FI + T.FJ;
      T.FK = fk; T.FL = fl; T.FM = -fm; T.FN = -fn; T.ZD = T.FK + T.FL + T.FM + T.FN;
      T.FO = fo; T.FP = fp; T.FQ = -fq; T.ZE = T.FO + T.FP + T.FQ; T.ZF = T.ZD + T.ZE;
      T.ZG = T.ZB + T.ZC + T.ZF; T.ZH = T.ZG + T.ZA; T.ctrl = num(A0.BT) - num(P0.DT);
      return T;
    };
    const nA = c => { const o = {}; for (const k in A) o[k] = A[k][c]; return o; };
    const TN = N1.dispo ? tft(N, N1, crN, nA("n"), pN, nA("n1"), pN1) : null;
    const TN1 = N1.dispo && N2.dispo ? tft(N1, N2, crN1, nA("n1"), pN1, nA("n2"), pN2) : null;
    const TFTK = ["ZA", "FA", "FB", "FC", "FD", "FE", "BF", "ZB", "FF", "FG", "FH", "FI", "FJ", "ZC", "FK", "FL", "FM", "FN", "ZD", "FO", "FP", "FQ", "ZE", "ZF", "ZG", "ZH"];
    for (const k of TFTK) { set("T." + k + ".N", TN ? val("T." + k + ".N", TN[k]) : val("T." + k + ".N", "")); set("T." + k + ".N1", TN1 ? val("T." + k + ".N1", TN1[k]) : val("T." + k + ".N1", "")); }
    V["T.ctrl"] = "Contrôle : Trésorerie actif N - Trésorerie passif N = " + E.fmt(num(A.BT.n) - num(pN.DT), 0) + (TN && Math.abs(TN.ZH - TN.ctrl) > 1 ? "  (écart : " + E.fmt(TN.ZH - TN.ctrl, 0) + ")" : "");

    // ===== NOTE 31 : cinq derniers exercices =====
    { const ans = [["N", N, crN, pN], ["N1", N1, crN1, pN1], ["N2", N2, crN2, pN2]];
      const effectifAn = (deb, fin) => { const b = Object.values(D.bulletins || {}).filter(x => x && !x._del && x.date >= deb && x.date <= fin); const mois = new Set(b.map(x => x.periode)); return mois.size ? E.round(b.length / mois.size, 1) : 0; };
      const bornes = { N: [p.deb, p.fin], N1: [p.deb1, p.fin1], N2: [p.deb2, p.fin2] };
      for (const [c, j, cr, pp] of ans) {
        const ok = j && j.dispo && cr; const k = id => `n31.${id}.${c}`;
        const g = (id, v) => set(k(id), ok || tx[k(id)] ? val(k(id), ok ? v : 0) : val(k(id), ""));
        g("cap", ok ? pp.CA : 0); g("capsoc", ok ? pp.CA : 0); g("ao", ok ? (c === "N" && num(V["n13.total.nb"]) ? num(V["n13.total.nb"]) : "") : ""); g("adp", 0); g("conv", 0); g("sous", 0);
        g("ca", ok ? cr.XB : 0); g("rao", ok ? cr.XG + cr.RL - cr.TJ + cr.RN - cr.TL : 0); g("part", ok ? cr.RQ : 0); g("is", ok ? cr.RS : 0); g("rn", ok ? cr.XI : 0);
        set(k("rdist"), tx[k("rdist")] ?? ""); set(k("divact"), tx[k("divact")] ?? "");
        g("eff", ok ? effectifAn(...bornes[c]) : 0); g("effext", 0);
        g("masse", ok ? evalRegle(j, "S:661,662,663") : 0); g("avs", ok ? evalRegle(j, "S:664,668") : 0); g("pext", ok ? evalRegle(j, "S:667") : 0);
      }
      for (const c of ["N3", "N4"]) for (const id of ["cap", "capsoc", "ao", "adp", "conv", "sous", "ca", "rao", "part", "is", "rn", "rdist", "divact", "eff", "effext", "masse", "avs", "pext"]) set(`n31.${id}.${c}`, tx[`n31.${id}.${c}`] ?? ""); }

    // ===== NOTE 32 / 33 : production et achats destinés à la production (non ventilés) =====
    { const n21 = notes["NOTE 21"]._R, n22 = notes["NOTE 22"]._R;
      const stock = j => j && j.dispo ? evalRegle(j, "SD:34,35,36,37") : 0;
      const v32 = { C: "", D: n21.p_reg.N + n21.s_reg.N, E: "", F: n21.p_hors.N + n21.s_hors.N + n21.p_grp.N + n21.s_grp.N, G: "", H: n21.p_web.N + n21.s_web.N, I: "", J: n21.pimm.N, K: "", L: stock(N1), M: "", N: stock(N) };
      for (const c in v32) { set(`n32.nv.${c}`, c in { C: 1, E: 1, G: 1, I: 1, K: 1, M: 1 } ? (tx[`n32.nv.${c}`] ?? "") : val(`n32.nv.${c}`, v32[c])); set(`n32.tot.${c}`, V[`n32.nv.${c}`]); }
      const v33 = { C: "", D: n22.p_reg.N + n22.p_grp.N, E: "", F: 0, G: "", H: n22.p_hors.N, I: crN.RD };
      for (const c in v33) { set(`n33.nv.${c}`, c in { C: 1, E: 1, G: 1 } ? (tx[`n33.nv.${c}`] ?? "") : val(`n33.nv.${c}`, v33[c])); set(`n33.tot.${c}`, V[`n33.nv.${c}`]); } }

    // ===== NOTE 34 : synthèse des indicateurs =====
    { const syn = (j, cr, pp, a, T) => {
        if (!j || !j.dispo || !cr) return null; const S = r => evalRegle(j, r); const o = {};
        Object.assign(o, { ca: cr.XB, mc: cr.XA, va: cr.XC, ebe: cr.XD, re: cr.XE, rf: cr.XF, rao: cr.XG, rhao: cr.XH, rn: cr.XI, ebe2: cr.XD, vcc: S("S:654"), pcc: S("P:754") });
        o.cafe = o.ebe2 + o.vcc - o.pcc; o.rfin = S("P:77,-776"); o.gch = S("P:776"); o.tcf = S("P:787"); o.phao = S("P:84,88,-848") - S("S:83"); o.tchao = S("P:848");
        o.ff = S("S:67,-676"); o.pch = S("S:676"); o.part = S("S:87"); o.is = S("S:89");
        o.cafg = o.cafe + o.rfin + o.gch + o.tcf + o.phao + o.tchao - o.ff - o.pch - o.part - o.is;
        o.div = T ? -num(T.FN) : 0; o.auto = o.cafg - o.div;
        o.cp = pp.CP; o.df = pp.DD; o.rs = pp.DF; o.ai = a.AZ; o.fr = o.rs - o.ai;
        o.reco = (o.cp + o.df) ? E.round(cr.XE * 0.7 / (o.cp + o.df) * 100, 2) : 0; o.rfi = o.cp ? E.round(cr.XI / o.cp * 100, 2) : 0;
        o.ace = num(a.BK) - num(a.BA); o.pce = num(pp.DP) - num(pp.DH); o.bfe = o.ace - o.pce; o.ach = a.BA; o.pch2 = pp.DH; o.bfh = o.ach - o.pch2; o.bfg = o.bfe + o.bfh;
        o.tn = o.fr - o.bfg; o.ctl = num(a.BT) - num(pp.DT);
        o.fop = T ? T.ZB : ""; o.fin = T ? T.ZC : ""; o.ffi = T ? T.ZF : ""; o.vtn = T ? T.ZG : "";
        o.endb = num(pp.DA) + num(pp.DB) + num(pp.DT); o.ta = a.BT; o.endn = o.endb - o.ta;
        return o; };
      const sN = syn(N, crN, pN, nA("n"), TN), sN1 = syn(N1, crN1, pN1, nA("n1"), TN1);
      const ids = ["ca", "mc", "va", "ebe", "re", "rf", "rao", "rhao", "rn", "ebe2", "vcc", "pcc", "cafe", "rfin", "gch", "tcf", "phao", "tchao", "ff", "pch", "part", "is", "cafg", "div", "auto", "reco", "rfi", "cp", "df", "rs", "ai", "fr", "ace", "pce", "bfe", "ach", "pch2", "bfh", "bfg", "tn", "ctl", "fop", "fin", "ffi", "vtn", "endb", "ta", "endn"];
      for (const id of ids) { const a = sN ? sN[id] : "", b = sN1 ? sN1[id] : ""; set(`n34.${id}.N`, val(`n34.${id}.N`, a)); set(`n34.${id}.N1`, val(`n34.${id}.N1`, b)); set(`n34.${id}.VP`, a !== "" && b !== "" && num(b) ? E.round((num(a) - num(b)) / Math.abs(num(b)) * 100, 2) : ""); }
      V._syn = sN; }

    // ===== identification, fiches R1 à R4, page de garde =====
    const id = L.identite(D, rec, p);
    for (const k in id) set(k, id[k]);
    // R2 : activités (par défaut une activité principale = chiffre d'affaires total)
    { const acts = (rec && rec.activites && rec.activites.length) ? rec.activites : [{ des: tx["r1.activite"] || D.activite || "", code: tx["r1.codeActivite"] || "", ca: "" }];
      const ca = num(crN.XB); let reste = ca, tot = 0;
      acts.slice(0, 10).forEach((a, i) => { const v = a.ca === "" || a.ca == null ? (i === 0 ? ca - acts.slice(1).reduce((s, x) => s + num(x.ca), 0) : 0) : num(a.ca); reste -= v; tot += v;
        set(`r2.act${i}.des`, a.des || ""); set(`r2.act${i}.code`, a.code || ""); set(`r2.act${i}.ca`, v); set(`r2.act${i}.pct`, ca ? E.round(v / ca * 100, 2) : ""); });
      const div = Math.max(0, E.round(reste, 0)); set("r2.divers.ca", div || ""); set("r2.divers.pct", ca && div ? E.round(div / ca * 100, 2) : "");
      set("r2.total.ca", tot + div); set("r2.total.pct", ca ? 100 : ""); }
    for (let i = 0; i < 6; i++) { for (const c of ["nom", "prenoms", "qualite", "ifu", "adresse"]) set(`r3.dir${i}.${c}`, ((rec && rec.dirigeants) || [])[i]?.[c] ?? ""); for (const c of ["nom", "prenoms", "qualite", "adresse"]) set(`r3.ca${i}.${c}`, ((rec && rec.conseil) || [])[i]?.[c] ?? ""); }
    // commentaires
    for (const code of Object.keys(notes).concat(["NOTE 2", "NOTE 3E", "NOTE 8A", "NOTE 16C", "NOTE 35", "TFT", "ACTIF", "PASSIF", "RESULTAT"])) set("com." + code, tx["com." + code] ?? "");

    // R4 : notes applicables (A) ou non (N/A) selon leur contenu, modifiable
    const contenu = {};
    for (const k in V) { const m = /^(NOTES? [0-9A-Za-z ]+?)\./.exec(k); if (m && typeof V[k] === "number" && Math.abs(V[k]) > 0.5) contenu[m[1]] = true; }
    const alias = { "NOTE 12": ["n12."], "NOTE 13": ["n13."], "NOTE 27B": ["n27b."], "NOTE 31": ["n31."], "NOTE 32": ["n32."], "NOTE 33": ["n33."], "NOTE 34": ["n34."], "NOTE 4": ["n4."] };
    for (const code in alias) for (const k in V) if (alias[code].some(a => k.startsWith(a)) && ((typeof V[k] === "number" && Math.abs(V[k]) > 0.5) || (typeof V[k] === "string" && V[k].trim() && !k.endsWith(".pct")))) contenu[code] = true;
    for (const code of ["NOTE 2", "NOTE 34", "NOTE 36"]) contenu[code] = true;
    for (const k in tx) if (k.startsWith("com.") && String(tx[k]).trim()) contenu[k.slice(4)] = true;
    const listeR4 = ["NOTE 1", "NOTE 2", "NOTE 3A", "NOTE 3B", "NOTE 3C", "NOTE 3D", "NOTE 3E", "NOTE 3F", "NOTE 4", "NOTE 5", "NOTE 6", "NOTE 7", "NOTE 8", "NOTE 9", "NOTE 10", "NOTE 11", "NOTE 12", "NOTE 13", "NOTE 14", "NOTE 15A", "NOTE 15B", "NOTE 16A", "NOTE 16B", "NOTE 16B bis", "NOTE 16C", "NOTE 17", "NOTE 18", "NOTE 19", "NOTE 20", "NOTE 21", "NOTE 22", "NOTE 23", "NOTE 24", "NOTE 25", "NOTE 26", "NOTE 27A", "NOTE 27B", "NOTE 28", "NOTE 29", "NOTE 30", "NOTE 31", "NOTE 32", "NOTE 33", "NOTE 34", "NOTE 35", "NOTE 36"];
    const appl = {};
    for (const code of listeR4) { const key = code === "NOTE 15B" ? "NOTES 15B" : code; const ch = (rec && rec.r4 || {})[code]; const a = ch ? ch === "A" : !!(contenu[key] || contenu[code]); appl[code] = a; set(`r4.${code}.A`, a ? "X" : ""); set(`r4.${code}.NA`, a ? "" : "X"); }
    V._applicables = appl;

    // ===== contrôles =====
    const C = []; const ok = (t, cond, det) => C.push({ t, ok: !!cond, det: det || "" });
    const ecart = (a, b) => Math.abs(num(a) - num(b));
    ok("Bilan équilibré (actif net = passif)", ecart(A.BZ.n, pN.DZ) < 1, "Actif " + E.fmt(A.BZ.n, 0) + " · Passif " + E.fmt(pN.DZ, 0) + (ecart(A.BZ.n, pN.DZ) < 1 ? "" : texteHors(D, N)));
    if (N1.dispo) ok("Bilan N-1 équilibré", ecart(A.BZ.n1, pN1.DZ) < 1, "Actif " + E.fmt(A.BZ.n1, 0) + " · Passif " + E.fmt(pN1.DZ, 0));
    ok("Résultat du bilan = résultat du compte de résultat", ecart(pN.CJ, crN.XI) < 1, E.fmt(crN.XI, 0));
    ok("Note 3A : immobilisations brutes = bilan", ecart(V["NOTE 3A.tot.f"], num(A.AD.b) + num(A.AI.b) + num(A.AP.b) + num(A.AQ.b)) < 1, "Note " + E.fmt(V["NOTE 3A.tot.f"], 0) + " · Bilan " + E.fmt(num(A.AD.b) + num(A.AI.b) + num(A.AP.b) + num(A.AQ.b), 0));
    ok("Note 3C : amortissements = bilan", ecart(V["NOTE 3C.tot.f"], evalRegle(N, "P:28")) < 1, E.fmt(V["NOTE 3C.tot.f"], 0));
    ok("Note 6 : stocks = bilan (BB)", ecart(V["NOTE 6.tn.N"], A.BB.n) < 1);
    ok("Note 7 : clients = bilan (BI)", ecart(V["NOTE 7.tn.N"], A.BI.n) < 1);
    ok("Note 8 : autres créances = bilan (BJ)", ecart(V["NOTE 8.tn.N"], A.BJ.n) < 1);
    ok("Note 11 : disponibilités = bilan (BS)", ecart(V["NOTE 11.tn.N"], A.BS.n) < 1);
    ok("Note 17 : fournisseurs = bilan (DJ)", ecart(V["NOTE 17.tf.N"], pN.DJ) < 1);
    ok("Note 18 : dettes fiscales et sociales = bilan (DK)", ecart(V["NOTE 18.tot.N"], pN.DK) < 1);
    ok("Note 19 : autres dettes = bilan (DM)", ecart(V["NOTE 19.tad.N"], pN.DM) < 1);
    ok("Note 21 : chiffre d'affaires = compte de résultat (XB)", ecart(V["NOTE 21.ca.N"], crN.XB) < 1);
    ok("Note 22 : achats de marchandises = compte de résultat (RA)", ecart(V["NOTE 22.m_tot.N"], crN.RA) < 1);
    ok("Note 27A : charges de personnel = compte de résultat (RK)", ecart(V["NOTE 27A.tot.N"], crN.RK) < 1);
    if (TN) ok("TFT : trésorerie finale = trésorerie du bilan", Math.abs(TN.ZH - TN.ctrl) < 1, "TFT " + E.fmt(TN.ZH, 0) + " · Bilan " + E.fmt(TN.ctrl, 0));
    else ok("TFT : exercice précédent disponible", false, "Sans le bilan N-1, le TFT ne peut pas être calculé : importez la balance N-1 ou saisissez les montants.");
    if (V._capitalSaisi) ok("Note 13 : répartition du capital = capital du bilan", ecart(V._capitalSaisi, pN.CA) < 1, E.fmt(V._capitalSaisi, 0) + " · " + E.fmt(pN.CA, 0));
    for (const code of ["NOTE 4", "NOTE 7", "NOTE 8", "NOTE 16A", "NOTE 17", "NOTE 18", "NOTE 19"]) {
      const sp = notes[code]; if (!sp || !sp._R) continue; let bad = [];
      for (const [rid, , rg] of sp.rows) { if ((sp.noech || []).includes(rid) || String(rg).startsWith("=")) continue; const r = sp._R[rid]; if (!r) continue; const s = num(r.E1) + num(r.E2) + num(r.E3); if (Math.abs(s - num(r.N)) > 1) bad.push(rid); }
      if (bad.length) ok(code + " : échéances = montants", false, bad.length + " ligne(s) dont la répartition par échéance ne correspond pas au montant");
    }
    if (!id["id.ifu"]) ok("Identification : IFU renseigné", false, "Renseignez l'IFU dans l'onglet Identification.");
    // rapprochements avec les déclarations de l'exercice (contrôles de cohérence du vérificateur DGI)
    if (!(rec && rec.source === "balance")) { const R = L.rapprochementsFiscaux(D, p, crN); for (const x of R) ok(x.t, x.ok, x.det); }
    return { V, C, ctx, crN, A, pN, TN };
  };

  // ---------- identité (en-têtes des feuilles) ----------
  // chiffre d'affaires de la liasse et chiffre d'affaires déclaré en TVA ; charges de personnel et paie ; impôt sur le résultat et IS calculé
  L.rapprochementsFiscaux = (D, p, crN) => {
    const F = root.FISCAL; const out = []; if (!F) return out; const f0 = v => E.fmt(v, 0);
    const mois = []; let m = p.deb.slice(0, 7); while (m <= p.fin.slice(0, 7) && mois.length < 24) { mois.push(m); m = F.moisSuivant(m); }
    let caTva = 0; for (const x of mois) { const t = F.tva(D, x); caTva += t.caTaxable + t.caExo; }
    const xb = num(crN.XB); const ec = Math.round(xb - caTva);
    if (xb || caTva) out.push({ t: "Chiffre d'affaires de la liasse = chiffre d'affaires des déclarations de TVA (comptes 70)", ok: Math.abs(ec) <= Math.max(1, Math.abs(xb) * 0.005), det: "Liasse (XB) " + f0(xb) + " · TVA " + f0(caTva) + (Math.abs(ec) > 1 ? " · écart " + f0(ec) + " : produits accessoires (75), rabais (709) ou ventes hors comptes 70 à expliquer" : "") });
    const bul = Object.values(D.bulletins || {}).filter(b => b && !b._del && b.date >= p.deb && b.date <= p.fin);
    if (bul.length) { const brut = bul.reduce((s, b) => s + num(b.brut) + num(b.indemnites), 0); const ch = num(crN.RK); const ecp = Math.round(ch - brut - bul.reduce((s, b) => s + num(b.cp), 0));
      out.push({ t: "Charges de personnel (RK) ≥ brut et charges patronales des bulletins", ok: ecp >= -1, det: "RK " + f0(ch) + " · bulletins " + f0(ch - ecp) + (ecp < -1 ? " · des bulletins ne sont pas comptabilisés" : ecp > 1 ? " · dont " + f0(ecp) + " hors bulletins (congés provisionnés, taxes, indemnités…)" : "") }); }
    const is = (D.liasses || {})["IS" + p.fin.slice(0, 4)]; const rs = num(crN.RS);
    if (is && !is._del && is.du != null) out.push({ t: "Impôt sur le résultat (RS) = IS calculé (Fiscalité › Résultat fiscal et IS)", ok: Math.abs(rs - num(is.du)) < 1, det: "RS " + f0(rs) + " · IS dû " + f0(is.du) });
    else if (rs || xb) out.push({ t: "Impôt sur le résultat calculé et comptabilisé", ok: rs > 0, det: rs > 0 ? "RS " + f0(rs) : "Aucun impôt sur le résultat (89) : calculez l'IS ou le minimum d'imposition dans Fiscalité › Résultat fiscal et IS" });
    return out;
  };
  L.identite = (D, rec, p) => {
    const tx = (rec && rec.tx) || {}; p = p || L.periodes(D);
    const mois = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
    const jm = d => (+d.slice(8, 10) === 1 ? "1er" : String(+d.slice(8, 10))) + " " + mois[+d.slice(5, 7) - 1];
    const duree = L.dureeMois(p.deb, p.fin);
    const o = {
      "id.nom": tx["id.nom"] || D.nom || "", "id.sigle": tx["id.sigle"] ?? (D.sigle || ""), "id.ifu": tx["id.ifu"] ?? (D.ifu || ""), "id.adresse": tx["id.adresse"] ?? (D.adresse || ""),
      "id.exo": "Exercice clos le " + fdate(p.fin), "id.duree": "Durée (en mois) " + duree, "id.dateN": " " + fdate(p.fin), "id.dateN1": " " + fdate(p.fin1),
      "id.centre": tx["id.centre"] ?? "", "id.nom2": tx["id.nom2"] ?? "",
      "r1.du": jm(p.deb), "r1.au": jm(p.fin), "r1.arrete": tx["r1.arrete"] ?? "", "r1.precClos": fdate(p.fin1), "r1.precDuree": tx["r1.precDuree"] ?? 12,
      "pg.r": tx["pg.r"] ?? "X", "pg.bilan": tx["pg.bilan"] ?? "X", "pg.cr": tx["pg.cr"] ?? "X", "pg.tft": tx["pg.tft"] ?? "X", "pg.notes": tx["pg.notes"] ?? "X", "pg.pages": tx["pg.pages"] ?? "", "pg.exemplaires": tx["pg.exemplaires"] ?? "",
    };
    for (const k of ["r1.greffe", "r1.rccm", "r1.repertoire", "r1.caisse", "r1.importateur", "r1.codeActivite", "r1.tel", "r1.email", "r1.code", "r1.bp", "r1.ville", "r1.adresseGeo", "r1.activite", "r1.contact", "r1.professionnel", "r1.cabinet", "r1.signataire", "r1.qualite", "r1.dateSignature", "r1.banque1", "r1.compte1", "r1.banque2", "r1.compte2"]) o[k] = tx[k] ?? "";
    if (!o["r1.rccm"] && D.rccm) o["r1.rccm"] = D.rccm; if (!o["r1.tel"] && D.tel) o["r1.tel"] = D.tel; if (!o["r1.email"] && D.email) o["r1.email"] = D.email;
    if (!o["r1.adresseGeo"] && D.adresse) o["r1.adresseGeo"] = D.adresse; if (!o["r1.activite"] && D.activite) o["r1.activite"] = D.activite;
    const appro = tx["r1.appro"]; o["r1.approOui"] = appro === "oui" ? "X" : ""; o["r1.approNon"] = appro === "non" ? "X" : "";
    // R2 : codes (forme juridique sur 2 chiffres, régime fiscal, pays sur 2 chiffres, établissements, première année)
    const fj = String(tx["r2.fj"] ?? "").padStart(2, "0"); o["r2.fj1"] = tx["r2.fj"] ? fj[0] : ""; o["r2.fj2"] = tx["r2.fj"] ? fj[1] : "";
    o["r2.rf"] = tx["r2.rf"] ?? ""; const py = String(tx["r2.pays"] ?? "01").padStart(2, "0"); o["r2.pays1"] = py[0]; o["r2.pays2"] = py[1];
    o["r2.etabPays"] = tx["r2.etabPays"] ?? 1; o["r2.etabHors"] = tx["r2.etabHors"] ?? 0;
    const an = String(tx["r2.an"] ?? ""); ["r2.an1", "r2.an2", "r2.an3", "r2.an4"].forEach((k, i) => o[k] = an[i] || "");
    const ctl = tx["r2.controle"] || "national"; o["r2.ctrlPublic"] = ctl === "public" ? "X" : ""; o["r2.ctrlNational"] = ctl === "national" ? "X" : ""; o["r2.ctrlEtranger"] = ctl === "etranger" ? "X" : "";
    return o;
  };

  // ---------- nom du fichier, comme le modèle : NOM_ANNEE ----------
  L.nomFichier = (D, rec) => {
    const base = ((rec && rec.tx && rec.tx["id.nom"]) || D.nom || "LIASSE").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").trim().split(/\s+/)[0] || "LIASSE";
    return base + "_" + D.exoFin.slice(0, 4);
  };

  // ---------- import d'une balance (CSV / texte collé) ----------
  // formats acceptés : Compte;Intitulé;Débit;Crédit (soldes) ou Compte;Intitulé;Mvt débit;Mvt crédit;Solde débit;Solde crédit (ou 8 colonnes avec ouverture)
  L.lireBalance = (texte) => {
    const lignes = String(texte || "").replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
    if (!lignes.length) throw new Error("Fichier vide.");
    const sep = [";", "\t", ","].map(s => [s, (lignes[0].match(new RegExp(s === "\t" ? "\t" : "\\" + s, "g")) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
    const nb = s => { s = String(s || "").replace(/\s| /g, "").replace(/[^\d,.\-]/g, ""); if (!s) return 0; if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(",", "."); return +s || 0; };
    const out = []; let ignore = 0;
    for (const l of lignes) {
      const c = l.split(sep).map(x => x.replace(/^"|"$/g, "").trim());
      const compte = (c[0] || "").replace(/\s/g, "");
      if (!/^\d{2,}/.test(compte)) { ignore++; continue; }
      const nums = c.slice(1).filter(x => /^[\s\d.,\- ]+$/.test(x) && /\d/.test(x)).map(nb);
      const lib = c.slice(1).find(x => !/^[\s\d.,\- ]*$/.test(x)) || "";
      let d = 0, cr = 0, md = 0, mc = 0;
      if (nums.length >= 6) { md = nums[nums.length - 4]; mc = nums[nums.length - 3]; d = nums[nums.length - 2]; cr = nums[nums.length - 1]; }
      else if (nums.length >= 4) { md = nums[0]; mc = nums[1]; d = nums[2]; cr = nums[3]; }
      else if (nums.length >= 2) { d = nums[0]; cr = nums[1]; }
      else if (nums.length === 1) { if (nums[0] >= 0) d = nums[0]; else cr = -nums[0]; }
      const s = d - cr; out.push({ compte: compte.replace(/[^0-9A-Za-z+]/g, ""), lib, d: s > 0 ? s : 0, c: s < 0 ? -s : 0, md, mc });
    }
    if (!out.length) throw new Error("Aucune ligne de compte reconnue (la première colonne doit contenir le numéro de compte).");
    return { lignes: out, ignore };
  };

  // ---------- classeur rempli : gabarit + valeurs ----------
  // orientation des feuilles, comme le modèle de la DGI
  const PAYSAGE = new Set(["BILAN", "NOTE 3A", "NOTE 3B", "NOTE 3C", "NOTE 3E", "NOTE 7", "NOTE 8", "NOTE 8A", "NOTE 15A", "NOTES 15B", "NOTE 16A", "NOTE 16B", "NOTE 17", "NOTE 18", "NOTE 19", "NOTE 27B", "NOTE 28", "NOTE 31", "NOTE 32", "NOTE 33"]);
  L.remplir = (gab, V) => ({ titre: "Liasse SYSCOHADA", styles: gab.styles, sheets: gab.sheets.map(sh => ({ name: sh.name, cols: sh.cols, rows: sh.rows, merges: sh.merges, landscape: PAYSAGE.has(sh.name.trim()),
    cells: sh.cells.map(c => { if (c.length < 5) return c; let v = V[c[4]]; if (v === undefined || v === null) v = ""; if (typeof v === "number") v = Math.abs(v) < 0.005 ? 0 : Math.round(v * 100) / 100; return [c[0], c[1], v, c[3]]; }) })) });

  root.LIASSE = L;
  if (typeof module !== "undefined") module.exports = L;
})(typeof window !== "undefined" ? window : globalThis);

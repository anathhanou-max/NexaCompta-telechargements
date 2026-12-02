/* NexaCompta — comptabilité analytique (sections, clés de répartition) et budget annuel.
   Sections : collection « sections » { id (code), lib, axe, actif }.
   Une ligne de charge ou de produit porte une section (l.ana) ; sinon elle est répartie par la clé du compte
   (règle au préfixe le plus long, meta « repartitions » : [{ prefixe, cles: { SECTION: pourcentage } }]) ; sinon « non affecté ».
   Budget : collection « budgets » { id: année de début d'exercice, lignes: [{ compte, section, m: [12 montants] }] }. */
(function () {
  const E = window.ENGINE;
  const NA = "—";
  E.estAnalytique = c => /^[678]/.test(String(c || ""));
  E.estProduit = c => /^7/.test(String(c || "")) || /^8[2468]/.test(String(c || ""));
  E.sections = d => Object.values(d.sections || {}).filter(s => !s._del && s.actif !== false).sort((a, b) => a.id.localeCompare(b.id));
  // clé applicable à un compte : règle au préfixe le plus long
  E.cleCompte = (d, compte) => { let best = null; for (const r of d.repartitions || []) if (r && r.prefixe && String(compte).startsWith(r.prefixe) && (!best || r.prefixe.length > best.prefixe.length)) best = r; return best; };
  E.verifierCle = cles => { const t = Object.values(cles || {}).reduce((a, v) => a + E.num(v), 0); return Math.abs(t - 100) < 0.01 ? "" : "Les pourcentages doivent totaliser 100 % (actuellement " + E.round(t, 2) + " %)."; };
  // répartition d'un montant entre sections : { SECTION: montant }
  E.ventilerLigne = (d, l, montant) => {
    const sec = d.sections || {};
    if (l.ana && sec[l.ana] && !sec[l.ana]._del) return { [l.ana]: montant };
    const r = E.cleCompte(d, l.compte); if (!r) return { [NA]: montant };
    const out = {}; let reste = montant; const ks = Object.keys(r.cles || {}).filter(k => sec[k] && !sec[k]._del && E.num(r.cles[k]));
    if (!ks.length) return { [NA]: montant };
    ks.forEach((k, i) => { const v = i === ks.length - 1 ? reste : E.round(montant * E.num(r.cles[k]) / 100, 2); out[k] = (out[k] || 0) + v; reste = E.round(reste - v, 2); });
    return out;
  };
  // résultat analytique : produits, charges et résultat par section sur la période
  E.analytique = (d, d1, d2, opt = {}) => {
    const cols = {}; const col = id => cols[id] = cols[id] || { id, lib: id === NA ? "Non affecté" : ((d.sections || {})[id] || {}).lib || id, produits: 0, charges: 0, comptes: {} };
    E.sections(d).forEach(s => col(s.id));
    for (const l of E.lignesPour(d, d2)) {
      if (l.date < d1 || l.date > d2 || !E.estAnalytique(l.compte)) continue;
      if (opt.exclureCloture && l.jrn === "AN") continue;
      const prod = E.estProduit(l.compte); const m = prod ? l.c - l.d : l.d - l.c; if (Math.abs(m) < 0.005) continue;
      const v = E.ventilerLigne(d, l, m); const g = l.compte.slice(0, opt.niveau || 2);
      for (const s in v) { const c = col(s); if (prod) c.produits += v[s]; else c.charges += v[s]; c.comptes[g] = (c.comptes[g] || 0) + (prod ? v[s] : -v[s]); }
    }
    const L = Object.values(cols).filter(c => c.id !== NA || c.produits || c.charges);
    L.forEach(c => { c.produits = E.round(c.produits, 2); c.charges = E.round(c.charges, 2); c.resultat = E.round(c.produits - c.charges, 2); c.marge = c.produits ? E.round(c.resultat / c.produits * 100, 1) : null; });
    const groupes = [...new Set(L.flatMap(c => Object.keys(c.comptes)))].sort();
    const total = { produits: E.round(L.reduce((a, c) => a + c.produits, 0), 2), charges: E.round(L.reduce((a, c) => a + c.charges, 0), 2) }; total.resultat = E.round(total.produits - total.charges, 2);
    return { sections: L, groupes, total, nonAffecte: cols[NA] ? cols[NA].produits + cols[NA].charges : 0 };
  };

  // ---------- budget annuel ----------
  E.anneeExo = d => String(d.exoDebut || E.today()).slice(0, 4);
  E.moisExo = d => { const out = []; let x = (d.exoDebut || E.today().slice(0, 4) + "-01-01").slice(0, 7); for (let i = 0; i < 12; i++) { out.push(x); const [y, m] = x.split("-").map(Number); x = m === 12 ? (y + 1) + "-01" : y + "-" + String(m + 1).padStart(2, "0"); } return out; };
  E.budget = (d, an) => (d.budgets || {})[an || E.anneeExo(d)] || null;
  E.repartirAnnuel = (total, saison) => { const w = saison && saison.length === 12 && saison.some(x => E.num(x) > 0) ? saison.map(E.num) : Array(12).fill(1); const s = w.reduce((a, x) => a + x, 0); const m = w.map(x => E.round(total * x / s, 2)); m[11] = E.round(m[11] + total - m.reduce((a, x) => a + x, 0), 2); return m; };
  // réalisé d'un compte (préfixe) et éventuellement d'une section, mois par mois de l'exercice
  E.realiseMensuel = (d, compte, section, mois) => {
    const out = mois.map(() => 0); const idx = {}; mois.forEach((m, i) => idx[m] = i); const prod = E.estProduit(compte);
    for (const l of E.lignesPour(d, mois[11] + "-31")) {
      if (!l.compte.startsWith(compte) || l.jrn === "AN") continue; const i = idx[l.date.slice(0, 7)]; if (i == null) continue;
      let m = prod ? l.c - l.d : l.d - l.c; if (section) { const v = E.ventilerLigne(d, l, m); m = v[section] || 0; }
      out[i] += m;
    }
    return out.map(x => E.round(x, 2));
  };
  // suivi : budget et réalisé cumulés jusqu'au mois de d2, écarts et taux ; résultat budgété et réel
  E.suiviBudget = (d, an, d2) => {
    const B = E.budget(d, an); const mois = E.moisExo(d); const m2 = (d2 || E.today()).slice(0, 7);
    let jusqua = mois.indexOf(m2); if (jusqua < 0) jusqua = m2 > mois[11] ? 11 : -1;
    const lignes = (B ? B.lignes : []).map(l => {
      const m = (l.m || []).map(E.num); const r = E.realiseMensuel(d, l.compte, l.section || "", mois);
      const bA = E.round(m.reduce((a, x) => a + x, 0), 2), bC = E.round(m.slice(0, jusqua + 1).reduce((a, x) => a + x, 0), 2), rC = E.round(r.slice(0, jusqua + 1).reduce((a, x) => a + x, 0), 2);
      const prod = E.estProduit(l.compte); const ecart = E.round(prod ? rC - bC : bC - rC, 2); // > 0 : favorable
      return { compte: l.compte, lib: E.libCompte(d, l.compte) || "", section: l.section || "", produit: prod, budgetAnnuel: bA, budgetCumul: bC, realiseCumul: rC, ecart, taux: bC ? E.round(rC / bC * 100, 1) : null, mois: m.map((b, i) => ({ b, r: r[i] })) };
    });
    lignes.sort((a, b) => a.compte.localeCompare(b.compte) || a.section.localeCompare(b.section));
    const tot = (f, p) => E.round(lignes.filter(l => l.produit === p).reduce((a, l) => a + l[f], 0), 2);
    const totaux = {}; for (const f of ["budgetAnnuel", "budgetCumul", "realiseCumul"]) totaux[f] = { produits: tot(f, true), charges: tot(f, false), resultat: E.round(tot(f, true) - tot(f, false), 2) };
    // recouvrements : un compte budgété inclus dans un autre (ex. 60 et 601) serait compté deux fois
    const cles = lignes.map(l => l.compte + "|" + l.section); const chev = [];
    lignes.forEach((a, i) => lignes.forEach((b, j) => { if (i !== j && a.section === b.section && b.compte !== a.compte && b.compte.startsWith(a.compte)) chev.push(a.compte + " ⊃ " + b.compte); }));
    return { an: an || E.anneeExo(d), mois, jusqua, lignes, totaux, recouvrements: [...new Set(chev)], doublons: cles.filter((c, i) => cles.indexOf(c) !== i) };
  };
  // budget prérempli avec le réalisé de l'exercice précédent (classes 6 et 7, comptes à 2 ou 3 chiffres), ajusté de x %
  E.budgetDepuisRealise = (d, niveau, pct) => {
    const fin = E.addDays(d.exoDebut, -1); const debut = (Number(d.exoDebut.slice(0, 4)) - 1) + d.exoDebut.slice(4);
    const moisP = []; let x = debut.slice(0, 7); for (let i = 0; i < 12; i++) { moisP.push(x); const [y, m] = x.split("-").map(Number); x = m === 12 ? (y + 1) + "-01" : y + "-" + String(m + 1).padStart(2, "0"); }
    const idx = {}; moisP.forEach((m, i) => idx[m] = i); const acc = {};
    for (const l of E.lignesPour(d, fin)) { if (l.date < debut || l.date > fin || !/^[67]/.test(l.compte) || l.jrn === "AN") continue; const i = idx[l.date.slice(0, 7)]; if (i == null) continue; const g = l.compte.slice(0, niveau || 2); const prod = E.estProduit(l.compte); (acc[g] = acc[g] || Array(12).fill(0))[i] += prod ? l.c - l.d : l.d - l.c; }
    const k = 1 + E.num(pct) / 100;
    return Object.keys(acc).sort().filter(g => acc[g].some(v => Math.abs(v) > 0.005)).map(g => ({ compte: g, section: "", m: acc[g].map(v => E.round(v * k, 0)) }));
  };
})();

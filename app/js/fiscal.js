/* NexaCompta — déclarations fiscales et sociales mensuelles (Bénin, CGI 2026) :
   TVA (18 %), AIB (1 % / 5 %), impôt sur traitements et salaires (ITS, art. 125) + redevance ORTB, versement patronal sur salaires (VPS 4 %, art. 191-195), CNSS.
   Les montants viennent de la comptabilité (TVA, AIB) et des bulletins de paie (ITS, VPS, CNSS). */
(function (root) {
  "use strict";
  const E = root.ENGINE;
  const F = {};
  const r2 = v => Math.round((+v || 0) * 100) / 100;
  const finMois = m => { const [y, mm] = m.split("-").map(Number); return m + "-" + String(new Date(Date.UTC(y, mm, 0)).getUTCDate()).padStart(2, "0"); };
  F.finMois = finMois;
  F.moisSuivant = m => { let [y, mm] = m.split("-").map(Number); mm++; if (mm > 12) { mm = 1; y++; } return y + "-" + String(mm).padStart(2, "0"); };
  F.libMois = m => ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][+m.slice(5, 7) - 1] + " " + m.slice(0, 4);
  // paramètres (modifiables dans Fiscalité › Taxes et barèmes)
  // paramètres : profil fiscal du pays, puis réglages du dossier (d.fiscal) qui priment
  F.profil = d => (root.FISCAL_PAYS && root.FISCAL_PAYS.profil(d.pays)) || null;
  F.params = d => { const pr = F.profil(d) || {}; const ech = pr.echeances || {}; const vpsP = ((pr.paie || {}).employeur || []).find(x => x.code === "VPS");
    return { vps: vpsP ? vpsP.taux : 0, ortbMars: 1000, ortbJuin: 3000, seuilOrtb: 60000, echeanceTVA: ech.TVA || 10, echeanceITS: ech.ITS || 10, echeanceCNSS: ech.CNSS || 15, compteVPS: "4421", chargeVPS: "6413", ...(d.fiscal || {}) }; };
  // taxes patronales sur salaires (VPS, CFCE, TPA, FDFP, CFC…) : profil du pays ou liste propre au dossier
  F.taxesPatronales = d => { const p = F.params(d); const pr = F.profil(d); const L = Array.isArray((d.fiscal || {}).employeur) ? d.fiscal.employeur : ((pr && pr.paie.employeur) || []);
    // comptes du profil exprimés en SYSCOHADA : dans un autre plan, on prend les comptes de liaison du dossier (charges sociales patronales, État impôts sur salaires)
    const adapter = x => ["SYSCOHADA", "SYCEBNL"].includes(d.ref || "SYSCOHADA") && d.plan && d.plan[x.compteCharge] || (d.ref || "SYSCOHADA") === "SYSCOHADA" || !d.plan ? x : { ...x, compteCharge: d.plan[x.compteCharge] ? x.compteCharge : E.liaison(d, 21), compteDette: d.plan[x.compteDette] ? x.compteDette : E.liaison(d, 18) };
    // entreprise à la TPS (Bénin) : la TPS est libératoire du versement patronal sur salaires (CGI art. 178 et 191)
    const tps = d.pays === "BJ" && /TPS/i.test((d.fiscal || {}).regime || "");
    return L.filter(x => x && x.actif !== false && !(tps && x.code === "VPS")).map(x => x.code === "VPS" ? { ...x, taux: p.vps, compteCharge: p.chargeVPS || x.compteCharge, compteDette: p.compteVPS || x.compteDette } : x).map(adapter).filter(x => E.num(x.taux) > 0); };
  // libellés des déclarations selon le pays
  F.libelles = d => { const pr = F.profil(d) || {}; const pa = pr.paie || {}; const pat = F.taxesPatronales(d).map(x => x.code);
    return { TVA: (pr.tva && pr.tva.lib) || "TVA", AIB: pr.retenueAchats === null ? "" : ((pr.retenueAchats && pr.retenueAchats.lib) || "AIB").split(/[ (]/)[0], SAL: [pa.impot || "ITS", ...((E.retenuesSalariales(d) || []).filter(r => r.actif !== false).map(r => r.code)), ...pat].join(" · "), CNSS: ((pa.social || {}).org) || "CNSS", impot: pa.impot || "ITS" }; };
  const estLiquidation = l => l.piece && l.piece.origine && /^(Déclaration|Paiement (AIB|IRF))/.test(l.piece.origine.type || ""); // la liquidation et le reversement ne sont pas des opérations du mois
  const lignesMois = (d, m) => { const fin = finMois(m); return E.lignesPour(d, fin).filter(l => l.date >= m + "-01" && l.date <= fin && l.jrn !== "AN"); };
  F.lignesMois = (d, m) => lignesMois(d, m).filter(l => !estLiquidation(l)); // opérations du mois, sans les écritures de déclaration
  const solde = (d, prefixes, date) => E.lignesPour(d, date).filter(l => l.date <= date && prefixes.some(p => l.compte.startsWith(p))).reduce((s, l) => s + l.d - l.c, 0);

  // ---------- TVA ----------
  // comptes de TVA selon le plan du dossier (SYSCOHADA 443/445/4441/4449, PCG 44571/4456x/44551/44567, CGNC 4455/3455…)
  F.cptTVA = d => {
    const ref = d.ref || "SYSCOHADA"; const X = E.refInfo && E.refInfo(ref); if (X && X.tva) return X.tva;
    // SYCEBNL : comptes de TVA à 3 chiffres (443 facturée, 445 récupérable, 444 due ou crédit) ; chiffre d'affaires taxable : ventes et revenus 705 à 708
    if (ref === "SYCEBNL") return { coll: /^443/, ded: /^445/, immo: /^4451/, ca: /^70[5-8]/, payer: "444", credit: "444", retenue: "4478", lColl: "443", lImmo: "445" };
    if (ref === "SYSCOHADA") return { coll: /^443/, ded: /^445/, immo: /^4451/, ca: /^70/, payer: "4441", credit: "4449", retenue: "4458", lColl: "443", lImmo: "4451" };
    if (ref === "CGNC") return { coll: /^4455/, ded: /^3455/, immo: /^34551/, ca: /^71[12]/, payer: "4456", credit: "3456", retenue: "3458", lColl: "4455", lImmo: "34551" };
    return { coll: /^4457/, ded: /^4456/, immo: /^44562/, ca: /^70/, payer: "44551", credit: "44567", retenue: "44584", lColl: "44571", lImmo: "44562" };
  };
  F.tva = (d, m, opts = {}) => { const K = F.cptTVA(d);
    const L = lignesMois(d, m).filter(l => !estLiquidation(l));
    const parPiece = {}; for (const l of L) (parPiece[l.pid] = parPiece[l.pid] || []).push(l);
    let caTaxable = 0, caExo = 0, collectee = 0, dedImmo = 0, dedBS = 0;
    const parTaux = {};
    for (const pid in parPiece) {
      const ls = parPiece[pid]; const tva = ls.filter(l => K.coll.test(l.compte)).reduce((s, l) => s + l.c - l.d, 0);
      const ca = ls.filter(l => K.ca.test(l.compte)).reduce((s, l) => s + l.c - l.d, 0);
      collectee += tva;
      if (Math.abs(tva) > 0.004) { caTaxable += ca; const t = ca ? Math.round(tva / ca * 1000) / 10 : 0; parTaux[t] = parTaux[t] || { base: 0, tva: 0 }; parTaux[t].base += ca; parTaux[t].tva += tva; } else caExo += ca;
      for (const l of ls) if (K.ded.test(l.compte)) { if (K.immo.test(l.compte)) dedImmo += l.d - l.c; else dedBS += l.d - l.c; }
    }
    const debut = E.addDays(m + "-01", -1);
    const creditAnt = opts.creditAnterieur != null ? +opts.creditAnterieur : Math.max(0, solde(d, [K.credit], debut));
    const retenue = +opts.retenue || 0;
    const deductible = dedImmo + dedBS;
    const net = collectee - deductible - creditAnt - retenue;
    return { mois: m, caTaxable: r2(caTaxable), caExo: r2(caExo), parTaux: Object.entries(parTaux).map(([t, v]) => ({ taux: +t, base: r2(v.base), tva: r2(v.tva) })).sort((a, b) => b.taux - a.taux),
      collectee: r2(collectee), dedImmo: r2(dedImmo), dedBS: r2(dedBS), deductible: r2(deductible), creditAnt: r2(creditAnt), retenue: r2(retenue),
      aPayer: r2(Math.max(0, net)), creditReporter: r2(Math.max(0, -net)) };
  };
  // écriture de liquidation : solde les comptes de TVA du mois vers 4441 (à payer) ou 4449 (crédit à reporter)
  F.tvaEcriture = (d, t, jrn) => { const K = F.cptTVA(d);
    const lib = "Déclaration TVA " + F.libMois(t.mois); const L = [];
    const add = (compte, dd, c) => { dd = r2(dd); c = r2(c); if (dd || c) L.push({ compte, d: dd > 0 ? dd : 0, c: c > 0 ? c : 0, lib }); };
    // TVA collectée du mois, compte par compte
    const lignes = lignesMois(d, t.mois).filter(l => !estLiquidation(l));
    const par = {}; for (const l of lignes) if (K.coll.test(l.compte) || K.ded.test(l.compte)) par[l.compte] = (par[l.compte] || 0) + l.d - l.c;
    for (const c in par) { const s = par[c]; if (Math.abs(s) < 0.005) continue; if (s < 0) add(c, -s, 0); else add(c, 0, s); }
    if (t.creditAnt) add(K.credit, 0, t.creditAnt);
    if (t.retenue) add(K.retenue, 0, t.retenue);
    if (t.aPayer) add(K.payer, 0, t.aPayer);
    if (t.creditReporter) add(K.credit, t.creditReporter, 0);
    return { jrn: jrn || E.jrnDefaut(d, "od"), date: finMois(t.mois), lib, lignes: L };
  };

  // ---------- AIB ----------
  // AIB du mois (Bénin, CGI 2026, art. 130 à 134) : AIB perçu = facturé aux clients + retenu sur les prestataires (compte « AIB perçu ») ; l'AIB supporté
  // (facturé par les fournisseurs, payé en douane, retenu par les clients : compte « AIB supporté ») s'impute directement sur l'AIB perçu
  // du mois ; seul le solde est reversé le 10 du mois suivant. Le crédit restant se reporte ; celui de décembre s'impute sur l'impôt sur les bénéfices.
  F.aib = (d, m) => {
    const L = lignesMois(d, m).filter(l => !estLiquidation(l));
    const cP = E.liaison(d, 19), cS = E.liaison(d, 20);
    const percu = L.filter(l => l.compte.startsWith(cP)).reduce((s, l) => s + l.c - l.d, 0);
    const supporte = L.filter(l => l.compte.startsWith(cS)).reduce((s, l) => s + l.d - l.c, 0);
    const parTiers = {};
    for (const l of L) if (l.compte.startsWith(cP)) { const p = l.piece; const t = (p.lignes.find(x => x.tiers) || {}).tiers || ""; const vente = p.lignes.some(x => /^7/.test(x.compte));
      const k = t + (vente ? "|V" : "|A"); parTiers[k] = parTiers[k] || { tiers: t, nature: vente ? "Facturé au client" : "Retenu sur le prestataire", base: 0, aib: 0, pieces: [] }; parTiers[k].aib += l.c - l.d; parTiers[k].pieces.push(l.num);
      parTiers[k].base += vente ? p.lignes.filter(x => /^70/.test(x.compte)).reduce((s, x) => s + x.c - x.d, 0) : p.lignes.filter(x => /^[26]/.test(x.compte)).reduce((s, x) => s + x.d - x.c, 0); }
    // AIB supporté disponible à la fin du mois (solde débiteur du compte, mois antérieurs et report à nouveau compris)
    // CGI 2026 art. 133-3 et 4 : l'excédent se reporte sur les déclarations suivantes jusqu'au 31 décembre de la même année ; le reliquat s'impute ensuite sur l'impôt sur les bénéfices (pas sur l'AIB de l'année suivante)
    const fin = finMois(m), deb = m.slice(0, 4) + "-01-01"; const dispo = Math.max(0, E.lignesPour(d, fin).filter(l => l.date >= deb && l.date <= fin && l.jrn !== "AN" && l.compte.startsWith(cS)).reduce((s, l) => s + l.d - l.c, 0));
    const imputation = r2(Math.min(Math.max(0, percu), dispo)); const aPayer = r2(Math.max(0, percu - imputation));
    return { mois: m, percu: r2(percu), supporte: r2(supporte), dispo: r2(dispo), imputation, aPayer, creditReporter: r2(dispo - imputation), decembre: m.slice(5, 7) === "12",
      detail: Object.values(parTiers).map(x => ({ ...x, base: r2(x.base), aib: r2(x.aib) })), comptePercu: cP, compteSupporte: cS };
  };

  // ---------- retenue sur les loyers (Bénin, CGI 2026 art. 106) ----------
  // loyers payés dans le mois (compte 622x) et retenue de 12 % ou 10 % portée au crédit d'un compte 447x autre que celui de l'AIB
  F.irf = (d, m) => { const cP = E.liaison(d, 19); const par = {}; for (const l of F.lignesMois(d, m)) (par[l.pid] = par[l.pid] || []).push(l); const lignes = [], sans = [], comptes = {};
    for (const L of Object.values(par)) { const loyer = r2(L.filter(l => /^622(?!3)/.test(l.compte)).reduce((s, l) => s + l.d - l.c, 0)); if (Math.abs(loyer) < 0.5) continue;
      const R = L.filter(l => /^447/.test(l.compte) && !l.compte.startsWith(cP)); const retenue = r2(R.reduce((s, l) => s + l.c - l.d, 0));
      if (Math.abs(retenue) < 0.5) { sans.push({ piece: L[0].piece, loyer }); continue; } for (const l of R) comptes[l.compte] = r2((comptes[l.compte] || 0) + l.c - l.d); lignes.push({ piece: L[0].piece, loyer, retenue }); }
    const t = k => r2(lignes.reduce((s, x) => s + x[k], 0)); return { mois: m, lignes, sans, loyers: t("loyer"), retenue: t("retenue"), aPayer: Math.max(0, t("retenue")), comptes }; };

  // ---------- salaires : ITS + ORTB, VPS, CNSS ----------
  F.ortb = (d, periode, base) => { const p = F.params(d); const mm = (periode || "").slice(5, 7); if (d.pays && d.pays !== "BJ") return 0; if (mm === "03") return p.ortbMars; if (mm === "06") return base > p.seuilOrtb ? p.ortbJuin : 0; return 0; };
  F.salaires = (d, m) => {
    const p = F.params(d); const TP = F.taxesPatronales(d);
    const bul = Object.values(d.bulletins || {}).filter(b => b && !b._del && b.periode === m);
    const codesSal = new Set();
    const lignes = bul.map(b => {
      const e = (d.employes || {})[b.employe] || {};
      const base = r2(b.base != null ? b.base : (b.brut - (b.cs || 0)) * (1 - (+e.abattement || 0) / 100));
      const ortb = b.ortb != null ? +b.ortb : F.ortb(d, m, base);
      const taxes = {}; for (const t of b.taxes || []) { taxes[t.code] = r2((taxes[t.code] || 0) + t.montant); codesSal.add(t.code); }
      const pat = {}; for (const t of TP) pat[t.code] = r2((t.base === "base" ? base : b.brut) * E.num(t.taux) / 100);
      return { employe: b.employe, nom: e.nom || b.employe, cnss: e.cnss || "", brut: r2(b.brut), base, its: r2(b.imp), ortb: r2(ortb), taxes, taxesSal: r2(Object.values(taxes).reduce((s, x) => s + x, 0)), pat, patTot: r2(Object.values(pat).reduce((s, x) => s + x, 0)), vps: pat.VPS || 0, cs: r2(b.cs), cp: r2(b.cp), net: r2(b.net), piece: b.piece || "" };
    }).sort((a, b) => a.nom.localeCompare(b.nom));
    const tot = k => r2(lignes.reduce((s, x) => s + x[k], 0));
    const totPar = (k, c) => r2(lignes.reduce((s, x) => s + (x[k][c] || 0), 0));
    const patronales = TP.map(t => ({ code: t.code, lib: t.lib, taux: E.num(t.taux), compteCharge: t.compteCharge || "6413", compteDette: t.compteDette || "4421", montant: totPar("pat", t.code) }));
    const salariales = [...codesSal].map(c => ({ code: c, lib: ((E.retenuesSalariales(d) || []).find(r => r.code === c) || {}).lib || c, montant: totPar("taxes", c) }));
    const dgi = r2(tot("its") + tot("ortb") + tot("taxesSal") + tot("patTot"));
    return { mois: m, lignes, brut: tot("brut"), base: tot("base"), its: tot("its"), ortb: tot("ortb"), taxesSal: tot("taxesSal"), salariales, patronales, patTot: tot("patTot"), vps: tot("vps"), cs: tot("cs"), cp: tot("cp"), dgi, cnss: r2(tot("cs") + tot("cp")), effectif: lignes.length, tauxVps: p.vps };
  };
  // écriture des taxes patronales du mois : charge (641x) / dette envers l'État (442x)
  F.patronalesEcriture = (d, s) => { const lib = "Taxes patronales sur salaires " + F.libMois(s.mois); const L = [];
    for (const t of s.patronales) if (t.montant) { L.push({ compte: t.compteCharge, d: t.montant, c: 0, lib: t.lib + " " + F.libMois(s.mois) }); L.push({ compte: t.compteDette, d: 0, c: t.montant, lib: t.lib + " " + F.libMois(s.mois) }); }
    return { jrn: E.jrnDefaut(d, "od"), date: finMois(s.mois), lib, lignes: L }; };
  F.vpsEcriture = F.patronalesEcriture;

  // ---------- échéances ----------
  F.echeance = (d, type, m) => { const p = F.params(d); const j = type === "CNSS" ? p.echeanceCNSS : type === "TVA" || type === "AIB" ? p.echeanceTVA : p.echeanceITS; const ms = F.moisSuivant(m); const fin = +finMois(ms).slice(8); return ms + "-" + String(Math.min(Math.max(1, +j || 10), fin)).padStart(2, "0"); };
  // pénalités et intérêts de retard (Bénin, CGI 2026) :
  //  - dépôt tardif (art. 485) : 20 % des droits, 40 % après mise en demeure restée sans effet 30 jours ; intérêts de retard inclus ;
  //  - paiement tardif (art. 487) : 10 % de la portion non payée à l'échéance ;
  //  - intérêt de retard (art. 488) : 0,25 % par mois ou fraction de mois à compter du 1er jour du mois suivant l'exigibilité,
  //    plafonné aux droits simples (non cumulé avec la pénalité de dépôt tardif, qui l'intègre).
  // Ne concerne pas la CNSS (majorations propres à la sécurité sociale).
  F.penalites = (d, type, m, droits, o = {}) => {
    const R = { droits: r2(+droits || 0), depotTardif: 0, paiementTardif: 0, interets: 0, mois: 0, total: 0, detail: [] };
    if ((d.pays || "BJ") !== "BJ" || type === "CNSS" || !(R.droits > 0)) return R;
    const ech = F.echeance(d, type === "SAL" ? "ITS" : type, m); const dep = o.depot || "", pay = o.paiement || "";
    const enRetardDepot = dep && dep > ech, enRetardPaie = pay && pay > ech;
    if (enRetardDepot) { const t = o.miseEnDemeure ? 40 : 20; R.depotTardif = r2(R.droits * t / 100); R.detail.push("Dépôt tardif (art. 485) : " + t + " %"); }
    if (enRetardPaie) {
      R.paiementTardif = r2(R.droits * 10 / 100); R.detail.push("Paiement tardif (art. 487) : 10 %");
      if (!enRetardDepot) { const debut = F.moisSuivant(ech.slice(0, 7)) + "-01"; if (pay >= debut) { const [y1, m1] = debut.split("-").map(Number), [y2, m2] = pay.split("-").map(Number); R.mois = (y2 - y1) * 12 + (m2 - m1) + 1; R.interets = r2(Math.min(R.droits, R.droits * 0.0025 * R.mois)); R.detail.push("Intérêt de retard (art. 488) : 0,25 % × " + R.mois + " mois"); } }
    }
    R.total = r2(R.depotTardif + R.paiementTardif + R.interets); R.echeance = ech; return R;
  };
  // compte de pénalités (SYSCOHADA 647) : assiette (dépôt) ou recouvrement (paiement), impôts directs (ITS, IS) ou indirects (TVA, AIB)
  F.comptePenalite = (d, type, nature) => { const ind = type === "TVA" || type === "AIB"; const c = nature === "depot" ? (ind ? "6472" : "6471") : (ind ? "6474" : "6473"); return (d.plan || {})[c] ? c : "647"; };
  F.moisExercice = d => { const o = []; let m = d.exoDebut.slice(0, 7); const fin = d.exoFin.slice(0, 7); while (m <= fin && o.length < 24) { o.push(m); m = F.moisSuivant(m); } return o; };

  root.FISCAL = F;
  if (typeof module !== "undefined") module.exports = F;
})(typeof window !== "undefined" ? window : globalThis);

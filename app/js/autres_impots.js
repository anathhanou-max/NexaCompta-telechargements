/* NexaCompta — « autres impôts et taxes » : impôts annuels ou périodiques hors déclarations mensuelles
   (TVA, retenues, impôt sur salaires, cotisations sociales). Chaque impôt donne : les champs à renseigner, le calcul
   selon le texte (article cité), les échéances, et les comptes de charge et de dette selon le plan du dossier.
   Bénin : CGI 2026 (loi n° 2021-15 mise à jour par la loi de finances n° 2025-22).
   Djibouti : CGI (IMF art. 57-61, patente, contribution foncière) ; montants de barème à saisir quand le texte renvoie à un tarif annexe. */
(function (root) {
  "use strict";
  const E = root.ENGINE;
  const num = v => (E ? E.num(v) : +v || 0);
  const arr = (v, dec) => Math.round(v * Math.pow(10, dec || 0)) / Math.pow(10, dec || 0);
  const MRD = 1e9;

  // comptes selon le plan du dossier
  const CPT = d => {
    const ref = d.ref || "SYSCOHADA"; const X = E.refInfo && E.refInfo(ref); if (X && X.impots) return X.impots;
    if (ref === "SYCEBNL") return { patente: "6412", foncier: "6411", vehicule: "6418", autre: "6418", is: "6418", detteIS: "4428", dette: "4421", local: "4422" };
    if (ref === "SYSCOHADA") return { patente: "6412", foncier: "6411", vehicule: "6463", autre: "6418", is: "891", detteIS: "441", dette: "4421", local: "4422" };
    if (ref === "CGNC") return { patente: "6161", foncier: "6161", vehicule: "6167", autre: "6167", is: "6701", detteIS: "4453", dette: "4458", local: "4458" };
    return { patente: "63511", foncier: "63512", vehicule: "63514", autre: "6358", is: "695", detteIS: "444", dette: "447", local: "447" };
  };
  // regex des comptes : chiffre d'affaires, impôt sur le résultat
  const RX = d => { const ref = d.ref || "SYSCOHADA"; const X = E.refInfo && E.refInfo(ref); if (X && X.rx) return X.rx; return ref === "SYCEBNL" ? { ca: /^70[5-8]/, is: /^$/ } : ref === "SYSCOHADA" ? { ca: /^70/, is: /^89/ } : ref === "CGNC" ? { ca: /^71[12]/, is: /^67/ } : { ca: /^70/, is: /^69[5-9]/ }; };
  const an = d => +String(d.exoDebut || E.today()).slice(0, 4);
  const date = (y, m, j) => y + "-" + String(m).padStart(2, "0") + "-" + String(j).padStart(2, "0");

  // montants tirés de la comptabilité
  const chiffreAffaires = (d, d1, d2) => E.lignes(d).filter(l => l.date >= d1 && l.date <= d2 && l.jrn !== "AN" && RX(d).ca.test(l.compte)).reduce((s, l) => s + l.c - l.d, 0);
  const exoPrec = d => { const y = an(d) - 1; return [date(y, 1, 1), date(y, 12, 31)]; };
  const AI = {};
  AI.caN = d => arr(chiffreAffaires(d, d.exoDebut, d.exoFin), E.dec(d));
  AI.caN1 = d => { const [a, b] = exoPrec(d); return arr(chiffreAffaires(d, a, b), E.dec(d)); };
  // résultat comptable de l'exercice avant impôt sur le résultat
  AI.resultatAvantImpot = d => { const r = RX(d); let s = 0; for (const l of E.lignesPour(d, d.exoFin)) if (l.date >= d.exoDebut && l.date <= d.exoFin && l.jrn !== "AN" && E.estGestion(l.compte, d) && !r.is.test(l.compte)) s += l.c - l.d; return arr(s, E.dec(d)); };
  AI.impotN1 = d => { const [a, b] = exoPrec(d); const r = RX(d); return arr(E.lignes(d).filter(l => l.date >= a && l.date <= b && r.is.test(l.compte)).reduce((s, l) => s + l.d - l.c, 0), E.dec(d)); };

  // ---------- Bénin ----------
  const COMMUNES_BJ = [["Cotonou", 17], ["Porto-Novo", 17], ["Autres communes de l'Ouémé et du Plateau", 13], ["Ouidah", 18], ["Autres communes de l'Atlantique", 13], ["Abomey", 14], ["Autres communes du Zou et des Collines", 13.5], ["Parakou", 25], ["Autres communes du Borgou et de l'Alibori", 15], ["Communes de l'Atacora et de la Donga", 15], ["Communes du Mono et du Couffo", 12]];
  const tauxCommune = c => (COMMUNES_BJ.find(x => x[0] === c) || [0, 0])[1];
  const optCommunes = [{ v: "", t: "—" }, ...COMMUNES_BJ.map(([c, t]) => ({ v: c, t: c + " (" + String(t).replace(".", ",") + " %)" }))];
  const zoneDe = v => String(v) === "2" ? 2 : 1;
  const OPT_ZONE = [{ v: "1", t: "1re zone : Atlantique, Collines, Couffo, Littoral, Mono, Ouémé, Plateau, Zou" }, { v: "2", t: "2e zone : Alibori, Atacora, Borgou, Donga" }];
  // art. 202 : droit fixe ; art. 203 : importateurs / exportateurs
  const droitFixeBJ = (zone, ca) => (zone === 2 ? 60000 : 70000) + (ca > MRD ? Math.ceil((ca - MRD) / MRD) * 10000 : 0);
  const droitFixeImportBJ = m => m <= 80e6 ? 150000 : m <= 200e6 ? 337500 : m <= 500e6 ? 525000 : m <= 1e9 ? 675000 : m <= 2e9 ? 900000 : m <= 10e9 ? 1125000 : 1125000 + Math.ceil((m - 10e9) / MRD) * 10000;
  const moitieFevAvril = (y, total, dec) => { const a = arr(total / 2, dec); return [{ date: date(y, 2, 10), montant: a, lib: "Acompte de 50 %" }, { date: date(y, 4, 30), montant: arr(total - a, dec), lib: "Solde (avec la déclaration)" }]; };
  const quatreTermes = (y, total, dec) => { const q = arr(total / 4, dec); return [3, 6, 9, 12].map((m, i) => ({ date: date(y, m, 10), montant: i < 3 ? q : arr(total - 3 * q, dec), lib: (i + 1) + (i ? "e" : "er") + " terme" })); };
  const TVM = [["socP", "Véhicules de société (transport privé de personnes) ≤ 7 CV", 150000], ["socG", "Véhicules de société (transport privé de personnes) > 7 CV", 200000],
    ["p7", "Transport privé ≤ 7 CV", 20000], ["p10", "Transport privé 8 à 10 CV", 30000], ["p15", "Transport privé 11 à 15 CV", 40000], ["p16", "Transport privé > 15 CV", 60000],
    ["tp9", "Transport public de personnes 0 à 9 places", 38000], ["tp20", "Transport public de personnes 10 à 20 places", 57000], ["tp21", "Transport public de personnes > 20 places", 86800],
    ["tm25", "Transport public de marchandises 0 à 2,5 t", 49500], ["tm5", "Transport public de marchandises 2,6 à 5 t", 57000], ["tm10", "Transport public de marchandises 5,01 à 10 t", 86800], ["tm11", "Transport public de marchandises > 10 t", 136400], ["r3", "Véhicules à trois roues", 15000]];

  const BJ = [
    { code: "PATENTE", lib: "Contribution des patentes", art: "CGI art. 196 à 212", type: "charge", cpt: "patente", dette: "local", per: "Annuelle · acompte 50 % au 10 février, solde au 30 avril",
      champs: (d, v) => [{ k: "zone", l: "Zone", t: "sel", o: OPT_ZONE, v: v.zone || "1", w: "full" }, { k: "ca", l: "Chiffre d'affaires de l'exercice précédent", t: "num", v: v.ca ?? AI.caN1(d), w: "half", h: "Repris de la comptabilité N-1 (art. 202-2) ; modifiable" },
        { k: "imports", l: "Importateur / exportateur : montant des importations et exportations", t: "num", v: v.imports || 0, w: "half", h: "Laisser 0 si non concerné (tarif de l'art. 203)" },
        { k: "vl1", l: "Valeur locative des locaux professionnels", t: "num", v: v.vl1 || 0, w: "half" }, { k: "c1", l: "Commune", t: "sel", o: optCommunes, v: v.c1 || "Cotonou", w: "half" },
        { k: "vl2", l: "Autre établissement : valeur locative", t: "num", v: v.vl2 || 0, w: "half" }, { k: "c2", l: "Commune", t: "sel", o: optCommunes, v: v.c2 || "", w: "half" },
        { k: "nouvelle", l: "Entreprise nouvelle exonérée (art. 198)", t: "chk", v: !!v.nouvelle, w: "full" }],
      calc: (d, v) => { if (v.nouvelle) return { total: 0, detail: [["Exonération des entreprises nouvelles (art. 198)", 0]] };
        const imp = num(v.imports); const fixe = imp > 0 ? droitFixeImportBJ(imp) : droitFixeBJ(zoneDe(v.zone), num(v.ca));
        const p1 = num(v.vl1) * tauxCommune(v.c1) / 100, p2 = num(v.vl2) * tauxCommune(v.c2) / 100; let prop = p1 + p2; const mini = fixe / 3; const relev = prop < mini;
        if (relev) prop = mini; const total = arr(fixe + prop, 0);
        return { total, detail: [[imp > 0 ? "Droit fixe importateur / exportateur (art. 203)" : "Droit fixe, zone " + zoneDe(v.zone) + " (art. 202)", fixe], ["Droit proportionnel " + (v.c1 || "") + " (" + tauxCommune(v.c1) + " % × " + E.fmt(num(v.vl1), 0) + ")", arr(p1, 0)], ...(num(v.vl2) ? [["Droit proportionnel " + (v.c2 || "") + " (" + tauxCommune(v.c2) + " %)", arr(p2, 0)]] : []), ...(relev ? [["Relevé au tiers du droit fixe (art. 205-2)", arr(prop - p1 - p2, 0)]] : [])] }; },
      echeances: (d, t) => moitieFevAvril(an(d), t, 0) },
    { code: "LICENCE", lib: "Contribution des licences (vente de boissons)", art: "CGI art. 213 à 216", type: "charge", cpt: "patente", dette: "local", per: "Annuelle · acompte 50 % au 10 février, solde au 30 avril", optionnel: true,
      champs: (d, v) => [{ k: "zone", l: "Zone", t: "sel", o: OPT_ZONE, v: v.zone || "1", w: "full" }, { k: "ca", l: "Chiffre d'affaires de l'exercice précédent", t: "num", v: v.ca ?? AI.caN1(d), w: "half" }, { k: "nb", l: "Nombre d'établissements de vente", t: "num", v: v.nb || 1, w: "half" }],
      calc: (d, v) => { const z = zoneDe(v.zone), ca = num(v.ca); const u = ca <= 500e6 ? (z === 1 ? 50000 : 30000) : ca <= MRD ? (z === 1 ? 80000 : 60000) : 100000; const n = Math.max(1, num(v.nb)); return { total: u * n, detail: [["Tarif par établissement (art. 215)", u], ["Nombre d'établissements", n]] }; },
      echeances: (d, t) => moitieFevAvril(an(d), t, 0) },
    { code: "TFU", lib: "Taxe foncière unique (TFU)", art: "CGI art. 150 à 165", type: "charge", cpt: "foncier", dette: "local", per: "Annuelle · 50 % au 10 février, solde au 30 avril",
      champs: (d, v) => [{ k: "vlb", l: "Propriétés bâties : valeur locative", t: "num", v: v.vlb || 0, w: "half" }, { k: "tb", l: "Taux voté par la commune (4 à 8 %)", t: "num", v: v.tb ?? 6, w: "half", h: "6 % si la commune n'a pas voté de taux" },
        { k: "vlnb", l: "Propriétés non bâties : valeur administrative", t: "num", v: v.vlnb || 0, w: "half" }, { k: "tnb", l: "Taux voté par la commune (3 à 7 %)", t: "num", v: v.tnb ?? 5, w: "half", h: "5 % par défaut" }],
      calc: (d, v) => { const b = num(v.vlb) * num(v.tb) / 100, nb = num(v.vlnb) * num(v.tnb) / 100; return { total: arr(b + nb, 0), detail: [["Bâti (" + num(v.tb) + " %)", arr(b, 0)], ["Non bâti (" + num(v.tnb) + " %)", arr(nb, 0)]] }; },
      echeances: (d, t) => moitieFevAvril(an(d), t, 0) },
    { code: "TVM", lib: "Taxe sur les véhicules à moteur (TVM)", art: "CGI art. 166 à 172", type: "charge", cpt: "vehicule", dette: "dette", per: "Annuelle · au plus tard le 30 avril (véhicule mis en circulation en cours d'année : 10 jours après l'immatriculation, au prorata)",
      champs: (d, v) => TVM.map(([k, l, m]) => ({ k, l: l + " — " + E.fmt(m, 0) + " F", t: "num", v: v[k] || 0, w: "half" })),
      calc: (d, v) => { const det = TVM.filter(([k]) => num(v[k]) > 0).map(([k, l, m]) => [l + " × " + num(v[k]), m * num(v[k])]); return { total: det.reduce((s, x) => s + x[1], 0), detail: det.length ? det : [["Aucun véhicule déclaré", 0]] }; },
      echeances: (d, t) => [{ date: date(an(d), 4, 30), montant: t, lib: "Paiement annuel" }] },
    { code: "SPORT", lib: "Taxe de développement du sport", art: "CGI art. 217 à 220", type: "charge", cpt: "autre", dette: "dette", per: "Entreprises dont le CA est d'au moins 1 milliard · 4 termes : 10 mars, 10 juin, 10 septembre, 10 décembre",
      champs: (d, v) => [{ k: "ca", l: "Chiffre d'affaires HT de l'exercice précédent", t: "num", v: v.ca ?? AI.caN1(d), w: "half" }, { k: "invest", l: "Dépenses déjà investies dans un club ou le sport (à déduire)", t: "num", v: v.invest || 0, w: "half" }],
      calc: (d, v) => { const ca = num(v.ca); if (ca < MRD) return { total: 0, detail: [["Chiffre d'affaires inférieur à 1 milliard : non redevable", 0]] }; const t = ca * 0.001; const net = Math.max(0, t - num(v.invest)); return { total: arr(net, 0), detail: [["0,1 % du chiffre d'affaires HT N-1 (art. 220)", arr(t, 0)], ...(num(v.invest) ? [["Montant investi déduit", -num(v.invest)]] : [])] }; },
      echeances: (d, t) => quatreTermes(an(d), t, 0) },
    { code: "TEOM", lib: "Taxe d'enlèvement des ordures ménagères (TEOM)", art: "CGI art. 221 à 222", type: "charge", cpt: "foncier", dette: "local", per: "Annuelle · tarif fixé par la commune (avis d'imposition)",
      champs: (d, v) => [{ k: "montant", l: "Montant de l'avis de la commune", t: "num", v: v.montant || 0, w: "half" }, { k: "ech", l: "Date limite de paiement", t: "date", v: v.ech || date(an(d), 4, 30), w: "half" }],
      calc: (d, v) => ({ total: arr(num(v.montant), 0), detail: [["Montant fixé par la commune", arr(num(v.montant), 0)]] }), echeances: (d, t, v) => [{ date: v.ech || date(an(d), 4, 30), montant: t, lib: "Paiement" }] },
    { code: "ACOMPTE_IS", lib: "Acomptes d'impôt sur les sociétés", art: "CGI art. 51", type: "acompte", per: "4 acomptes du quart de l'impôt N-1 : 10 mars, 10 juin, 10 septembre, 10 décembre ; solde avec la déclaration",
      champs: (d, v) => [{ k: "base", l: "Impôt sur le résultat de l'exercice précédent", t: "num", v: v.base ?? AI.impotN1(d), w: "half", h: "Repris de la comptabilité N-1 ; modifiable" }],
      calc: (d, v) => ({ total: arr(num(v.base), 0), detail: [["Impôt N-1 (4 acomptes de 25 %)", arr(num(v.base), 0)]] }), echeances: (d, t) => quatreTermes(an(d), t, 0) },
  ];

  // ---------- Djibouti ----------
  const DJ = [
    { code: "PATENTE", lib: "Patente", art: "CGI de Djibouti, livre des impôts directs (patente)", type: "charge", cpt: "patente", dette: "dette", per: "Annuelle · droit fixe ou proportionnel selon le tarif annexé au CGI",
      champs: (d, v) => [{ k: "fixe", l: "Droit fixe (tarif de votre activité)", t: "num", v: v.fixe || 0, w: "half" }, { k: "prop", l: "Droit proportionnel", t: "num", v: v.prop || 0, w: "half" }, { k: "ech", l: "Date limite de paiement", t: "date", v: v.ech || date(an(d), 3, 31), w: "half", h: "À confirmer avec la Direction des impôts" }],
      calc: (d, v) => ({ total: arr(num(v.fixe) + num(v.prop), 0), detail: [["Droit fixe", num(v.fixe)], ["Droit proportionnel", num(v.prop)]] }), echeances: (d, t, v) => [{ date: v.ech || date(an(d), 3, 31), montant: t, lib: "Paiement annuel" }] },
    { code: "FONCIER", lib: "Contribution foncière des propriétés bâties et non bâties", art: "CGI de Djibouti", type: "charge", cpt: "foncier", dette: "dette", per: "Annuelle · selon l'avis d'imposition",
      champs: (d, v) => [{ k: "montant", l: "Montant de l'avis d'imposition", t: "num", v: v.montant || 0, w: "half" }, { k: "ech", l: "Date limite de paiement", t: "date", v: v.ech || date(an(d), 6, 30), w: "half" }],
      calc: (d, v) => ({ total: arr(num(v.montant), 0), detail: [["Montant de l'avis", num(v.montant)]] }), echeances: (d, t, v) => [{ date: v.ech || date(an(d), 6, 30), montant: t, lib: "Paiement" }] },
  ];

  // ---------- impôt sur le résultat (tous pays) : taux du pays, minimum d'imposition et plancher ----------
  const IS = { code: "IS", lib: "Impôt sur le résultat de l'exercice", art: "", type: "charge", cpt: "is", dette: "detteIS", per: "Annuel · à comptabiliser à la clôture ; solde payé avec la déclaration de résultat",
    champs: (d, v) => { const pr = (root.FISCAL_PAYS && FISCAL_PAYS.profil(d.pays)) || {}; const mi = pr.minimum || {};
      return [{ k: "res", l: "Résultat comptable avant impôt", t: "num", v: v.res ?? AI.resultatAvantImpot(d), w: "half", h: "Calculé depuis la comptabilité de l'exercice" },
        { k: "reint", l: "Réintégrations (charges non déductibles)", t: "num", v: v.reint || 0, w: "half" }, { k: "ded", l: "Déductions", t: "num", v: v.ded || 0, w: "half" }, { k: "def", l: "Déficits antérieurs imputés", t: "num", v: v.def || 0, w: "half" },
        { k: "taux", l: ((pr.is || {}).lib || "Impôt sur les sociétés") + " : taux (%)", t: "num", v: v.taux ?? ((pr.is || {}).taux || 0), w: "half" },
        { k: "tmin", l: (mi.lib || "Minimum d'imposition") + " : taux (%)", t: "num", v: v.tmin ?? (mi.taux || 0), w: "half", h: mi.note || "" },
        { k: "bmin", l: "Base du minimum (chiffre d'affaires ou produits encaissables)", t: "num", v: v.bmin ?? AI.caN(d), w: "half" }, { k: "plancher", l: "Montant minimum absolu", t: "num", v: v.plancher ?? (mi.plancher || 0), w: "half" }]; },
    calc: (d, v) => { const dec = E.dec(d); const rf = num(v.res) + num(v.reint) - num(v.ded) - num(v.def); const is = Math.max(0, rf) * num(v.taux) / 100;
      let mini = num(v.bmin) * num(v.tmin) / 100; if (num(v.tmin) || num(v.plancher)) mini = Math.max(mini, num(v.plancher)); const du = Math.max(is, mini);
      return { total: arr(du, dec), detail: [["Résultat fiscal", arr(rf, dec)], ["Impôt au taux de " + num(v.taux) + " %", arr(is, dec)], ["Minimum d'imposition", arr(mini, dec)], [mini > is ? "Le minimum s'applique" : "L'impôt au taux normal s'applique", arr(du, dec)]] }; },
    echeances: (d, t) => [] };

  const LIBRE = { code: "LIBRE", lib: "Autre impôt ou taxe", type: "charge", cpt: "autre", dette: "dette", per: "Montant et échéances libres", libre: true,
    champs: (d, v) => [{ k: "nom", l: "Nom de l'impôt ou de la taxe", v: v.nom || "", req: 1, w: "full" }, { k: "montant", l: "Montant", t: "num", v: v.montant || 0, w: "half" }, { k: "ech", l: "Échéance", t: "date", v: v.ech || date(an(d), 4, 30), w: "half" },
      { k: "nb", l: "Nombre de versements", t: "num", v: v.nb || 1, w: "half", h: "Versements égaux, à un mois d'intervalle" }, { k: "compte", l: "Compte de charge", v: v.compte || CPT(d).autre, w: "half" }],
    calc: (d, v) => ({ total: arr(num(v.montant), E.dec(d)), detail: [[v.nom || "Montant", num(v.montant)]] }),
    echeances: (d, t, v) => { const n = Math.max(1, Math.min(12, Math.round(num(v.nb) || 1))); const q = arr(t / n, E.dec(d)); const out = []; let dt = v.ech || date(an(d), 4, 30);
      for (let i = 0; i < n; i++) { out.push({ date: dt, montant: i < n - 1 ? q : arr(t - q * (n - 1), E.dec(d)), lib: n > 1 ? "Versement " + (i + 1) + "/" + n : "Paiement" }); const [y, m, j] = dt.split("-").map(Number); const nm = m === 12 ? [y + 1, 1] : [y, m + 1]; dt = date(nm[0], nm[1], Math.min(j, 28)); } return out; } };

  // entreprise à la TPS (Bénin) : la TPS est libératoire de l'IBA, de la patente et de la licence (CGI art. 178) ; elle se calcule dans Résultat fiscal et TPS
  const TPS_HORS = ["PATENTE", "LICENCE", "ACOMPTE_IS", "IS"];
  AI.liste = d => AI.listeComplete(d).filter(x => !(d.pays === "BJ" && /TPS/i.test((d.fiscal || {}).regime || "") && TPS_HORS.includes(x.code)));
  AI.listeComplete = d => [...({ BJ, DJ }[d.pays] || []), { ...IS, art: d.pays === "BJ" ? "CGI art. 1 à 51 (IS 30 %, minimum de perception art. 64)" : d.pays === "DJ" ? "CGI de Djibouti : IBP 25 %, IMF 1 % (min. 120 000 DJF), art. 57-61" : "" }];
  AI.libre = LIBRE;
  AI.def = (d, code) => code === "LIBRE" ? LIBRE : AI.listeComplete(d).find(x => x.code === code);
  AI.comptes = CPT;
  AI.droitFixeBJ = droitFixeBJ; AI.droitFixeImportBJ = droitFixeImportBJ; AI.tauxCommune = tauxCommune;
  // calcule un impôt : montant, détail, échéances et comptes
  AI.calculer = (d, code, vals) => { const def = AI.def(d, code); const c = def.calc(d, vals || {}); const K = CPT(d);
    return { ...c, echeances: def.echeances(d, c.total, vals || {}).filter(x => x.montant > 0), compteCharge: def.libre ? (vals.compte || K.autre) : K[def.cpt] || K.autre, compteDette: K[def.dette] || K.dette, compteAcompte: K.detteIS, type: def.type }; };
  root.AUTRES_IMPOTS = AI;
})(typeof window !== "undefined" ? window : globalThis);

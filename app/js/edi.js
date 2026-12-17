/* NexaCompta — annexes détaillées des déclarations mensuelles au format EDI XML de la DGI du Bénin (portail e-services) :
   TVA déductible, AIB, retenue sur loyers (RIRF) et déclaration commune DGI-CNSS.
   Format repris des modèles Excel officiels « edi-annexe-… » (feuille TradXML, référentiel et macro « Génération du XML »). La DGI permet de
   produire ce fichier « par un autre moyen » s'il respecte le format et les référentiels : mêmes champs, même ordre, mêmes arrondis.
   Tout est calculé à partir du dossier reçu en paramètre (D), jamais du dossier « ouvert » : une annexe ne peut contenir qu'une entreprise. */
(function (root) {
  "use strict";
  const E = root.ENGINE, F = root.FISCAL;
  const X = {};
  const ent = v => { v = +v || 0; return (v < 0 ? -1 : 1) * Math.floor(Math.abs(v) + 0.5 + 1e-9) || 0; }; // ARRONDI d'Excel
  const chiffres = s => String(s == null ? "" : s).replace(/\D/g, "");
  const r2 = v => Math.round((+v || 0) * 100) / 100;

  // ---------- référentiels de la DGI (feuille « Referentiel » des modèles) ----------
  X.NATURES = {
    TVA: [["TVA0190", "Déductions sur bien ne constituant pas des immobilisations et sur services"], ["TVA0200", "Déductions sur biens constituant des immobilisations"]],
    AIB: [["AIB0030", "AIB collecté sur les ventes en gros"], ["AIB0040", "AIB collecté sur les prestations de service reçues"], ["AIB0060", "AIB acquitté lors des achats de biens corporels"],
      ["AIB0070", "AIB acquitté sur les paiements des prestations de services fournies"], ["AIB0080", "AIB acquitté lors des importations"]],
    RIRF: [["RIRF0021", "12 %"], ["RIRF0023", "10 %"]],
  };
  const TAUX_RIRF = { RIRF0021: 0.12, RIRF0023: 0.1 };
  X.CONTRATS = ["Régime Général/Employés domestiques", "Gérant majoritaire / APE en détachement", "Agent en détachement / Travailleur à statut particulier",
    "Stagiaire / Apprentis / Elèves des Ecoles de formation professionnelles et techniques", "Assuré Volontaire / Expatrié béninois"];
  const [REGIME, , AGENT, STAGE, VOLONTAIRE] = X.CONTRATS;
  // colonnes : [identifiant DGI, clé, libellé, obligatoire]
  X.MODELES = {
    TVA: { code: "TVA", lib: "TVA déductible", cols: [["texte_2", "ifu", "IFU du fournisseur", 1], ["texte_1", "nom", "Nom ou raison sociale", 1], ["texte_5", "ref", "Référence de la facture", 1], ["date_1", "date", "Date de la facture", 1],
      ["id_impot_detail_nature", "nature", "Nature de la déduction", 1], ["texte_7", "bien", "Nature du bien ou service", 0], ["montant_7", "ht", "Prix d'achat hors TVA", 1], ["montant_8", "tvaFacturee", "TVA facturée", 1], ["montant_4", "tvaDeductible", "TVA déductible", 1],
      ["montant_6", "prorata", "Prorata (0 à 1)", 1], ["montant_1", "montant", "TVA déduite", 1]] },
    AIB: { code: "AIB", lib: "AIB", cols: [["texte_2", "ifu", "IFU du tiers", 0], ["texte_1", "nom", "Nom ou raison sociale", 1], ["texte_5", "ref", "Référence de la facture", 1], ["date_1", "date", "Date de la facture", 1],
      ["id_impot_detail_nature", "nature", "Nature de la retenue", 1], ["montant_2", "ht", "Montant HT", 1], ["montant_6", "taux", "Taux AIB", 1], ["montant_3", "montant", "Montant AIB", 1], ["date_2", "regul", "Période (régularisation)", 0]] },
    IRF: { code: "RIRF", lib: "Retenue sur les loyers", cols: [["texte_2", "ifu", "IFU du propriétaire", 1], ["texte_10", "nom", "Nom du propriétaire", 1], ["texte_4", "adresse", "Adresse de l'immeuble", 1], ["texte_11", "bail", "Référence du bail", 1],
      ["montant_6", "ht", "Loyers versés", 1], ["id_impot_detail_nature", "nature", "Taux", 1], ["date_2", "du", "Période : du", 1], ["date_3", "au", "Période : au", 1], ["montant_7", "montant", "Retenue à verser", 1]] },
    SAL: { code: "DGICNSS", lib: "Déclaration commune DGI-CNSS", cols: [["texte_10", "employeur", "N° employeur", 1], ["texte_14", "nss", "N° sécurité sociale", 0], ["texte_2", "ifu", "IFU du salarié", 1], ["texte_11", "nom", "Nom", 1], ["texte_12", "prenoms", "Prénoms", 1],
      ["texte_13", "contrat", "Type de contrat", 1], ["montant_1", "risque", "Taux de risque", 1], ["date_1", "embauche", "Date d'embauche", 0], ["date_2", "debauche", "Date de départ", 0], ["montant_2", "duree", "Durée de travail", 0], ["montant_3", "jours", "Jours assimilés", 1],
      ["montant_4", "remuneration", "Rémunération (1)", 1], ["montant_5", "rappel", "Rappels, primes (2)", 0], ["texte_15", "rappelPeriode", "Période des rappels", 0], ["montant_7", "idr", "Départ à la retraite (3)", 0], ["montant_8", "licenciement", "Licenciement (4)", 0],
      ["montant_9", "autres", "Autres primes (5)", 0], ["montant_10", "nature10", "Avantages en nature (6)", 0], ["montant_11", "total", "Total des rémunérations", 1], ["montant_13", "its", "ITS", 1], ["montant_17", "pf", "Prestations familiales 9 %", 1],
      ["montant_18", "rp", "Risques professionnels", 1], ["montant_19", "avp", "Vieillesse, part patronale 6,4 %", 1], ["montant_20", "avo", "Vieillesse, part ouvrière 3,6 %", 1], ["montant_21", "montant", "Cotisations CNSS", 1], ["montant_22", "maladie", "Assurance maladie", 1]] },
  };
  X.type = t => t === "CNSS" ? "SAL" : t; // une seule annexe pour les impôts sur salaires et la CNSS
  X.possible = (D, type) => (D.pays || "BJ") === "BJ" && !!X.MODELES[X.type(type)];
  X.complements = (D, type, mois) => { const r = (D.declarations || {})[X.type(type) + "-" + mois]; return (r && !r._del && r.annexe) || {}; };

  // ---------- lignes ----------
  const pieces = L => { const o = new Map(); for (const l of L) { if (!o.has(l.pid)) o.set(l.pid, { p: l.piece, L: [] }); o.get(l.pid).L.push(l); } return [...o.values()]; };
  const tiersDe = (D, p) => { const id = (p.lignes.find(x => x.tiers) || {}).tiers || ""; return { id, t: (D.tiers || {})[id] || {} }; };
  const factureDe = (D, p) => { const f = p.origine && p.origine.id && (D.factures || {})[p.origine.id]; return f && !f._del ? f : null; };
  const refDe = (D, p) => { const f = factureDe(D, p); return f ? (f.type === "A" ? f.refFour || "" : f.num) : (p.ref || (p.scan || {}).mecef || ""); };
  const base = (D, p, cle, C) => { const { id, t } = tiersDe(D, p); const c = C[cle] || {}; const f = factureDe(D, p);
    return { cle, pid: p.id, num: p.num || "", tiers: id, ifu: chiffres(t.nif || c.ifu), nom: (id && t.nom) || c.nom || "", ref: c.ref || refDe(D, p), date: c.date || (f && f.date) || p.dateValeur || p.date, c, alertes: [] }; };

  const lignesTVA = (D, m, C) => { const K = F.cptTVA(D), R = [];
    for (const { p, L } of pieces(F.lignesMois(D, m))) for (const immo of [false, true]) {
      const tva = r2(L.filter(l => K.ded.test(l.compte) && K.immo.test(l.compte) === immo).reduce((s, l) => s + l.d - l.c, 0)); if (Math.abs(tva) < 0.5) continue;
      const o = base(D, p, p.id + (immo ? "|I" : "|B"), C); const c = o.c; const prorata = E.num(c.prorata) > 0 && E.num(c.prorata) <= 1 ? E.num(c.prorata) : 1;
      const htPiece = r2(p.lignes.filter(l => (immo ? /^2/ : /^[36]/).test(l.compte)).reduce((s, l) => s + l.d - l.c, 0));
      const attendu = tva / 0.18 / prorata; o.ht = Math.abs(htPiece * 0.18 * prorata - tva) <= 2 ? htPiece : Math.round(attendu);
      if (o.ht !== htPiece && Math.abs(htPiece) > 0) o.alertes.push("Base taxable calculée d'après la TVA : la pièce porte " + E.fmt(htPiece, 0) + " hors taxes, dont une partie sans TVA.");
      Object.assign(o, { nature: immo ? "TVA0200" : "TVA0190", bien: c.bien || "", tvaFacturee: r2(tva / prorata), tvaDeductible: r2(tva / prorata), prorata, montant: tva });
      if (tva < 0) o.alertes.push("Avoir ou correction : montant négatif. Vérifiez que le portail l'accepte."); R.push(o);
    }
    return R; };

  const lignesAIB = (D, m, C) => { const cP = E.liaison(D, 19), cS = E.liaison(D, 20), R = [];
    for (const { p, L } of pieces(F.lignesMois(D, m))) {
      const vente = p.lignes.some(x => /^7/.test(x.compte));
      for (const [cpt, sens] of [[cP, -1], [cS, 1]]) {
        const aib = r2(sens * L.filter(l => l.compte.startsWith(cpt)).reduce((s, l) => s + l.d - l.c, 0)); if (Math.abs(aib) < 0.5) continue;
        const o = base(D, p, p.id + (sens < 0 ? "|P" : "|S"), C); const c = o.c;
        const ht = r2(vente ? p.lignes.filter(x => /^70/.test(x.compte)).reduce((s, x) => s + x.c - x.d, 0) : p.lignes.filter(x => /^[236]/.test(x.compte)).reduce((s, x) => s + x.d - x.c, 0));
        const brut = ht ? aib / ht : 0; const taux = [0.01, 0.03, 0.05].find(t => Math.abs(ht * t - aib) <= 2) || 0;
        const nature = sens < 0 ? (vente ? "AIB0030" : "AIB0040") : vente ? "AIB0070" : /douane|import/i.test(o.nom + " " + (p.lib || "")) ? "AIB0080" : "AIB0060";
        Object.assign(o, { ht: taux ? ht : 0, taux, nature: X.NATURES.AIB.some(n => n[0] === c.nature) ? c.nature : nature, regul: c.regul || "", montant: aib, supporte: sens > 0 });
        if (!taux) { const tc = E.num(c.taux) / 100; if ([0.01, 0.03, 0.05].includes(r2(tc))) { o.taux = r2(tc); o.ht = Math.round(aib / o.taux); o.alertes.push("Base calculée d'après le taux choisi (" + E.num(c.taux) + " %)."); } else { o.tauxInconnu = true; o.ht = ht; o.taux = brut; } }
        if (aib < 0) o.alertes.push("Avoir ou correction : montant négatif. Vérifiez que le portail l'accepte."); R.push(o);
      }
    }
    return R; };

  const lignesIRF = (D, m, C) => F.irf(D, m).lignes.map(x => { const o = base(D, x.piece, x.piece.id + "|L", C); const c = o.c, t = (D.tiers || {})[o.tiers] || {};
    const nature = Math.abs(x.loyer * 0.12 - x.retenue) <= 2 ? "RIRF0021" : Math.abs(x.loyer * 0.1 - x.retenue) <= 2 ? "RIRF0023" : "";
    return Object.assign(o, { ht: x.loyer, nature, montant: x.retenue, adresse: t.immeuble || t.adresse || c.adresse || "", bail: t.bail || c.bail || "", du: c.du || m + "-01", au: c.au || F.finMois(m) }); });

  // « Koffi Jean DOSSOU » ou « DOSSOU Koffi Jean » : le nom est en capitales ; sinon, le premier mot
  X.nomPrenoms = s => { const M = String(s || "").trim().split(/\s+/).filter(Boolean); const cap = M.filter(x => x.length > 1 && x === x.toUpperCase() && /[A-ZÀ-Ý]/.test(x));
    return cap.length && cap.length < M.length ? { nom: cap.join(" "), prenoms: M.filter(x => !cap.includes(x)).join(" "), sur: true } : { nom: M[0] || "", prenoms: M.slice(1).join(" "), sur: false }; };
  const lignesSAL = (D, m, C) => F.salaires(D, m).lignes.map(b => { const e = (D.employes || {})[b.employe] || {}; const c = C[b.employe] || {}; const np = X.nomPrenoms(e.nom || b.nom);
    const o = { cle: b.employe, pid: b.piece, num: b.employe, employe: b.employe, c, alertes: [] }; const contrat = X.CONTRATS.includes(e.contratCnss) ? e.contratCnss : e.contrat === "Stage" ? STAGE : REGIME;
    const deduit = r2((E.num(e.tauxPat) - 15.4) / 100); const risque = e.risqueCnss !== undefined && e.risqueCnss !== "" && e.risqueCnss !== null ? E.num(e.risqueCnss) / 100 : [0.01, 0.02, 0.03, 0.04].includes(deduit) ? deduit : null;
    const K = ["rappel", "idr", "licenciement", "autres", "nature10"]; const v = {}; for (const k of K) v[k] = E.num(c[k]); const autresTot = K.reduce((s, k) => s + v[k], 0);
    const total = r2(b.brut); const pf = contrat === REGIME || contrat === AGENT ? total * 0.09 : 0; const rp = total * (risque || 0); const av = contrat === REGIME || contrat === VOLONTAIRE; const avp = av ? total * 0.064 : 0, avo = av ? total * 0.036 : 0;
    const exo = ((D.fiscal || {}));
    Object.assign(o, { employeur: exo.cnssEmployeur || "", nss: chiffres(e.cnss), ifu: chiffres(e.ifu), nom: e.nomFamille || np.nom, prenoms: e.prenoms || np.prenoms, contrat, risque, embauche: e.embauche || "", debauche: e.sortie || "",
      duree: c.duree !== undefined ? E.num(c.duree) : E.num(exo.cnssDuree != null ? exo.cnssDuree : 8), jours: c.jours !== undefined ? E.num(c.jours) : E.num(exo.cnssJours != null ? exo.cnssJours : 24),
      remuneration: r2(total - autresTot), ...v, rappelPeriode: c.rappelPeriode || "", total, its: b.its, pf, rp, avp, avo, montant: pf + rp + avp + avo, maladie: c.maladie !== undefined ? E.num(c.maladie) : E.num(e.assuranceMaladie) });
    if (!e.prenoms && !np.sur) o.alertes.push("Nom et prénoms séparés automatiquement : vérifiez."); const bul = r2(b.cs + b.cp); if (risque !== null && Math.abs(bul - o.montant) > 3) o.alertes.push("Cotisations du bulletin : " + E.fmt(bul, 0) + " ; annexe au barème CNSS : " + E.fmt(o.montant, 0) + ". Vérifiez les taux de la fiche employé.");
    if (o.remuneration < 0) o.montantsFaux = true; return o; });

  // ---------- contrôles : ceux du modèle officiel (champs obligatoires, IFU de 13 chiffres, listes) et ceux de NexaCompta ----------
  const controler = (D, type, o, vus) => { const M = X.MODELES[type], err = []; const moi = chiffres(D.ifu);
    for (const [, k, l, oblig] of M.cols) if (oblig && (o[k] === "" || o[k] === null || o[k] === undefined)) err.push(k === "ifu" ? "IFU à renseigner" : k === "employeur" ? "N° employeur CNSS à renseigner (Réglages de l'annexe)" : k === "risque" ? "Taux de risque professionnel à choisir" : k === "nature" ? (type === "IRF" ? "Retenue différente de 12 % et de 10 % du loyer : corrigez l'écriture" : "Nature à choisir") : l + " à renseigner");
    if (o.ifu && !/^\d{13}$/.test(o.ifu)) err.push("IFU : 13 chiffres attendus, " + o.ifu.length + " saisis");
    if (type !== "SAL" && o.ifu && moi && o.ifu === moi) err.push("Cet IFU est celui de votre entreprise, pas celui du tiers");
    if (o.tauxInconnu) err.push("Taux d'AIB non reconnu (" + E.fmt(o.taux * 100, 2) + " %) : 1, 3 ou 5 % attendus");
    if (o.montantsFaux) err.push("Les montants détaillés dépassent le salaire brut");
    for (const k of ["date", "du", "au", "regul", "embauche", "debauche"]) if (o[k] && !/^\d{4}-\d{2}-\d{2}$/.test(o[k])) err.push("Date invalide");
    if (o.du && o.au && o.au < o.du) err.push("La fin de période est avant le début");
    if (["TVA", "AIB"].includes(type) && o.ref && o.montant > 0) { const k = [o.ifu || o.nom, o.ref.toUpperCase(), o.nature, Math.round(o.montant)].join("|"); if (vus.has(k)) o.alertes.push("Même facture déjà présente dans l'annexe (pièce " + vus.get(k) + ") : doublon ?"); else vus.set(k, o.num); }
    o.erreurs = [...new Set(err)]; return o; };

  X.calculer = (D, type0, mois) => { const type = X.type(type0), M = X.MODELES[type]; const C = X.complements(D, type, mois); const vus = new Map();
    const lignes = ({ TVA: lignesTVA, AIB: lignesAIB, IRF: lignesIRF, SAL: lignesSAL })[type](D, mois, C).map(o => controler(D, type, o, vus)).sort((a, b) => (a.date || "").localeCompare(b.date || "") || String(a.num).localeCompare(String(b.num)));
    // l'annexe doit retrouver les montants de la déclaration
    const som = f => r2(lignes.reduce((s, o) => s + f(o), 0)); const controles = []; const ajoute = (lib, annexe, decl, tol) => controles.push({ lib, annexe: r2(annexe), declaration: r2(decl), ok: Math.abs(annexe - decl) <= (tol || 1) });
    if (type === "TVA") ajoute("TVA déduite", som(o => o.montant), F.tva(D, mois).deductible, 1 + lignes.length * 0.5);
    if (type === "AIB") { const a = F.aib(D, mois); ajoute("AIB perçu", som(o => o.supporte ? 0 : o.montant), a.percu, 1 + lignes.length * 0.5); ajoute("AIB supporté", som(o => o.supporte ? o.montant : 0), a.supporte, 1 + lignes.length * 0.5); }
    if (type === "IRF") ajoute("Retenues sur loyers", som(o => o.montant), F.irf(D, mois).retenue);
    if (type === "SAL") { const s = F.salaires(D, mois); ajoute("ITS", som(o => o.its), s.its); ajoute("Cotisations CNSS", som(o => o.montant), s.cnss, 3 + lignes.length * 2); }
    const generales = []; if (!/^\d{13}$/.test(chiffres(D.ifu))) generales.push("IFU de l'entreprise manquant ou invalide (13 chiffres) : Paramètres › Société."); if (!lignes.length) generales.push("Aucune ligne à déclarer pour ce mois.");
    return { dossier: D.id, entreprise: D.nom, ifu: chiffres(D.ifu), type, code: M.code, mois, lignes, controles, generales, erreurs: lignes.filter(o => o.erreurs.length).length, alertes: lignes.filter(o => o.alertes.length).length, total: som(o => o.montant) }; };

  // ---------- fichier XML ----------
  // texte : mêmes remplacements que la macro (accents, &, °, parenthèses…), puis les caractères que la DGI demande d'éviter ( / * , ' ) et tout ce qui casserait le XML
  X.texte = s => String(s == null ? "" : s).replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/æ/g, "ae").replace(/Æ/g, "AE").replace(/€/g, "EUR").replace(/&/g, " ET ").replace(/%/g, " pourcentage").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[/\\|_]/g, "-").replace(/[^A-Za-z0-9 .:;+-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  const contratXml = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const dateFr = s => s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : "";
  const valeur = (id, k, v) => id.startsWith("montant") ? String(ent(v)) : id.startsWith("date") ? dateFr(v) : id === "id_impot_detail_nature" ? String(v) : k === "contrat" ? contratXml(v) : ["ifu", "nss"].includes(k) ? chiffres(v) : X.texte(v);
  X.LOT = 2000; // au-delà, fichiers complémentaires (le portail les ajoute sans écraser les précédents)
  X.xml = (D, type, mois) => {
    const A = X.calculer(D, type, mois), M = X.MODELES[A.type];
    if (A.generales.length) throw new Error(A.generales[0]); if (A.erreurs) throw new Error(A.erreurs + " ligne(s) à compléter avant de générer le fichier.");
    if (A.dossier !== D.id || A.lignes.some(o => A.type === "SAL" ? !D.employes[o.employe] : !D.pieces[o.pid])) throw new Error("Contrôle d'étanchéité : une ligne n'appartient pas à cette entreprise. Aucun fichier n'a été créé.");
    const tete = '<?xml version="1.0" encoding="UTF-8"?><EDI><infos><idEdiType>' + M.code + "</idEdiType><rContribuable>" + A.ifu + "</rContribuable><idImpotNature>" + M.code + "</idImpotNature><idMois>" + (+mois.slice(5, 7)) + "</idMois><idExercice>" + mois.slice(0, 4) + "</idExercice></infos><tabs><tab><data>";
    const L = A.lignes.map(o => "<line>" + M.cols.map(([id, k]) => "<k><id>" + id + "</id><o>" + valeur(id, k, o[k]) + "</o></k>").join("") + "</line>");
    const fichiers = []; for (let i = 0; i < L.length; i += X.LOT) fichiers.push([tete, ...L.slice(i, i + X.LOT), "</data></tab></tabs></EDI>"].join("\r\n") + "\r\n");
    return { annexe: A, fichiers, empreinte: E.sha256(D.id + "|" + fichiers.join("|")).slice(0, 32) }; };
  X.nomFichier = (A, i, n, d) => { d = d || new Date(); const p = x => String(x).padStart(2, "0"); return A.ifu + "-EDI-" + A.code + "-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + (n > 1 ? "-" + (i + 1) : "") + ".xml"; };
  // relecture indépendante du fichier produit : bonne entreprise, bon mois, bon nombre de lignes, bon total
  X.relire = (txt) => { const un = t => (new RegExp("<" + t + ">([^<]*)</" + t + ">").exec(txt) || [])[1]; const L = txt.match(/<line>.*?<\/line>/g) || [];
    return { ifu: un("rContribuable"), code: un("idEdiType"), mois: un("idExercice") + "-" + String(un("idMois")).padStart(2, "0"), lignes: L.map(x => Object.fromEntries([...x.matchAll(/<k><id>([^<]*)<\/id><o>([^<]*)<\/o><\/k>/g)].map(m => [m[1], m[2]]))) }; };
  X.verifier = (D, type, mois, fichiers) => { const M = X.MODELES[X.type(type)]; let n = 0; for (const f of fichiers) { const r = X.relire(f); if (r.ifu !== chiffres(D.ifu) || r.code !== M.code || r.mois !== mois) throw new Error("Le fichier ne correspond pas à " + D.nom + " : il n'a pas été enregistré."); if (r.lignes.some(l => Object.keys(l).join() !== M.cols.map(c => c[0]).join())) throw new Error("Fichier incomplet : il n'a pas été enregistré."); n += r.lignes.length; } return n; };
  // mêmes colonnes que la feuille SAISIE du modèle officiel (à coller en B17 si le portail refusait le fichier)
  X.tableau = (A) => { const M = X.MODELES[A.type]; return [M.cols.map(c => c[2]), ...A.lignes.map(o => M.cols.map(([id, k]) => k === "nature" ? (A.type === "IRF" ? TAUX_RIRF[o.nature] : (X.NATURES[M.code].find(n => n[0] === o.nature) || [])[1] || "") : id.startsWith("date") ? dateFr(o[k]) : id.startsWith("montant") && !["prorata", "taux", "risque"].includes(k) ? ent(o[k]) : o[k] == null ? "" : o[k]))]; };
  root.EDI = X;
  if (typeof module !== "undefined" && module.exports) module.exports = X;
})(typeof window !== "undefined" ? window : globalThis);

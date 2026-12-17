/* NexaCompta — remplir un fichier Excel de la DGI fourni par l'utilisateur (nouvelle version d'une annexe mensuelle ou de la liasse).
   Le fichier choisi n'est jamais modifié : NexaCompta en rend une copie remplie, avec ses onglets, couleurs, formules, listes, protections et
   macros. La structure est lue dans le fichier lui-même : une colonne déplacée ou ajoutée par la DGI est retrouvée par son code.
   Les données d'une autre entreprise éventuellement présentes dans le fichier sont effacées de la copie avant le remplissage. */
(function (root) {
  "use strict";
  const DGI = root.DGI, EDI = root.EDI, E = root.ENGINE; const X = {}; const dec = new TextDecoder(), enc = new TextEncoder();
  const ent = s => String(s || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&");
  const plat = s => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();
  const serie = iso => Math.round((Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 86400000);

  // ---------- lecture d'un classeur ----------
  X.ouvrir = async (u8) => {
    u8 = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8); if (u8[0] === 0xD0 && u8[1] === 0xCF) throw new Error("Ce fichier est à l'ancien format Excel (.xls) ou protégé par un mot de passe d'ouverture. Utilisez le fichier .xlsm téléchargé sur le site des impôts.");
    if (u8[0] !== 0x50 || u8[1] !== 0x4B) throw new Error("Ce fichier n'est pas un classeur Excel (.xlsm ou .xlsx)."); const fichiers = await DGI.dezipper(u8); const z = Object.fromEntries(fichiers.map(f => [f.nom, f]));
    const wb = z["xl/workbook.xml"] && dec.decode(z["xl/workbook.xml"].donnees), rels = z["xl/_rels/workbook.xml.rels"] && dec.decode(z["xl/_rels/workbook.xml.rels"].donnees); if (!wb || !rels) throw new Error("Classeur Excel illisible.");
    const cible = {}; for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = /\bId="([^"]+)"/.exec(m[0]), t = /\bTarget="([^"]+)"/.exec(m[0]); if (id && t) cible[id[1]] = t[1].startsWith("/") ? t[1].slice(1) : "xl/" + t[1]; }
    const feuilles = {}; for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) feuilles[ent(/\bname="([^"]+)"/.exec(m[0])[1])] = cible[/\br:id="([^"]+)"/.exec(m[0])[1]];
    const noms = {}; for (const m of wb.matchAll(/<definedName\b([^>]*)>([^<]*)<\/definedName>/g)) { const n = /\bname="([^"]+)"/.exec(m[1])[1]; const r = /^(?:'([^']+)'|([^!']+))!(.+)$/.exec(ent(m[2])); if (r && !/localSheetId/.test(m[1])) noms[n] = { f: r[1] || r[2], a: r[3].replace(/\$/g, "") }; }
    let sst = null; const textes = () => sst || (sst = z["xl/sharedStrings.xml"] ? [...dec.decode(z["xl/sharedStrings.xml"].donnees).matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m => [...(m[1] || "").replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(t => ent(t[1])).join("")) : []);
    const cache = {}; const cellules = f => { if (cache[f]) return cache[f]; const fi = z[feuilles[f]]; if (!fi) return cache[f] = new Map(); const M = new Map();
      for (const m of dec.decode(fi.donnees).matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const a = /\br="([A-Z]+\d+)"/.exec(m[1]); if (!a) continue; const c = m[2] || ""; const t = (/\bt="([^"]+)"/.exec(m[1]) || [])[1]; const fo = /<f\b[^>]*?(?:\/>|>([\s\S]*?)<\/f>)/.exec(c); const v = /<v>([\s\S]*?)<\/v>/.exec(c);
        M.set(a[1], { f: fo ? ent(fo[1] || "") || "partagée" : "", v: t === "inlineStr" ? [...c.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => ent(x[1])).join("") : !v ? "" : t === "s" ? textes()[+v[1]] : t === "str" || t === "e" ? ent(v[1]) : t === "b" ? v[1] === "1" : +v[1] }); } return cache[f] = M; };
    // numéros des textes partagés utilisés par des cases données
    const partages = (f, ok) => { const R = new Set(); for (const m of dec.decode(z[feuilles[f]].donnees).matchAll(/<c\b([^>]*?)\bt="s"([^>]*)>\s*<v>(\d+)<\/v>/g)) { const a = /\br="([A-Z]+\d+)"/.exec(m[1] + m[2]); if (a && ok(a[1])) R.add(+m[3]); } return R; };
    const val = (f, a) => (cellules(f).get(a) || {}).v; const plage = n => { const r = noms[n]; if (!r) return []; const [a, b] = r.a.split(":"); const x = DGI.decoupe(a), y = DGI.decoupe(b || a); const L = []; for (let i = x.r; i <= y.r; i++) L.push(Array.from({ length: y.c - x.c + 1 }, (_, k) => val(r.f, DGI.colL(x.c + k) + i))); return L; };
    return { fichiers, feuilles, noms, cellules, partages, val, plage, nom: n => noms[n] && val(noms[n].f, noms[n].a) }; };
  X.recalculer = fichiers => { for (const fi of fichiers) if (fi.nom === "xl/workbook.xml") { let x = dec.decode(fi.donnees); x = /<calcPr\b/.test(x) ? x.replace(/<calcPr\b([^>]*?)\/>/, (t, a) => "<calcPr" + a.replace(/\s+fullCalcOnLoad="[^"]*"/, "") + ' fullCalcOnLoad="1"/>') : x.replace("</workbook>", '<calcPr fullCalcOnLoad="1"/></workbook>'); fi.donnees = enc.encode(x); } };
  // ce qu'Excel garde en coulisses d'un usage précédent : textes des cases effacées, valeurs en mémoire des formules, dossier d'enregistrement
  X.purger = (W, effacees, sansCache) => { const dv = W.fichiers.find(f => f.nom === "xl/sharedStrings.xml");
    if (dv && effacees.size) { const garde = new Set(); for (const f of Object.keys(W.feuilles)) { const fi = W.fichiers.find(x => x.nom === W.feuilles[f]); if (fi) for (const m of dec.decode(fi.donnees).matchAll(/<c\b[^>]*\bt="s"[^>]*>[\s\S]*?<v>(\d+)<\/v>/g)) garde.add(+m[1]); }
      let i = -1; dv.donnees = enc.encode(dec.decode(dv.donnees).replace(/<si>[\s\S]*?<\/si>|<si\/>/g, t => { i++; return effacees.has(i) && !garde.has(i) ? "<si><t></t></si>" : t; })); }
    for (const f of sansCache) { const fi = W.fichiers.find(x => x.nom === W.feuilles[f]); if (fi) fi.donnees = enc.encode(dec.decode(fi.donnees).replace(/(<c\b[^>]*>\s*<f\b(?:[^>]*\/>|[^>]*>[\s\S]*?<\/f>))<v>[\s\S]*?<\/v>/g, "$1")); }
    const wb = W.fichiers.find(f => f.nom === "xl/workbook.xml"); if (wb) wb.donnees = enc.encode(dec.decode(wb.donnees).replace(/<mc:AlternateContent[^>]*>\s*<mc:Choice[^>]*>\s*<x15ac:absPath[\s\S]*?<\/mc:AlternateContent>/, "")); };
  const emballer = async fichiers => new Blob([await root.ZIP.creer(fichiers.map(f => ({ nom: f.nom, donnees: f.donnees })))], { type: "application/vnd.ms-excel.sheet.macroEnabled.12" });

  // ---------- annexes mensuelles (TVA, AIB, loyers, DGI-CNSS) ----------
  // structure lue dans le fichier : TradXML donne, pour chaque code de la DGI, la colonne de SAISIE et la première ligne
  X.analyserAnnexe = W => {
    const trouve = re => Object.keys(W.feuilles).find(f => re.test(plat(f))); const fS = trouve(/^saisie/), fT = trouve(/^trad ?xml/); if (!fS || !fT) throw new Error("Ce fichier n'est pas une annexe de la DGI : les onglets SAISIE et TradXML sont absents.");
    const code = String(W.nom("idImpotNature") || "").trim(); const cols = []; let ligne1 = 0;
    for (const [a, c] of W.cellules(fT)) { const d = DGI.decoupe(a); if (d.r !== 1 || typeof c.v !== "string" || !/^(texte|montant|date|taux|id)_/.test(c.v)) continue; const f = (W.cellules(fT).get(DGI.colL(d.c) + "2") || {}).f || ""; const m = new RegExp("(?:'" + fS + "'|" + fS + ")!\\$?([A-Z]+)\\$?(\\d+)").exec(f); if (!m) continue; ligne1 = ligne1 || +m[2]; cols.push({ id: c.v, col: m[1] }); }
    if (!cols.length) throw new Error("Structure du fichier non reconnue : aucune colonne de la DGI trouvée.");
    const der = W.noms.derniereLigneSaisie ? DGI.decoupe(W.noms.derniereLigneSaisie.a).r - 1 : ligne1 + 1999; const S = W.cellules(fS);
    for (const c of cols) { c.titre = String((S.get(c.col + (ligne1 - 1)) || {}).v || "").replace(/\s+/g, " ").trim(); c.etat = plat((S.get(c.col + (ligne1 - 2)) || {}).v || ""); c.formule = !!(S.get(c.col + ligne1) || {}).f; }
    return { code, fS, fT, ligne1, der, cols, capacite: der - ligne1 + 1 }; };
  // compare le fichier au format connu de NexaCompta
  X.comparer = (type, S) => { const M = EDI.MODELES[type]; const connus = new Set(M.cols.map(c => c[0])), ici = new Set(S.cols.map(c => c.id)); return { inconnues: S.cols.filter(c => !connus.has(c.id)), absentes: M.cols.filter(c => !ici.has(c[0])).map(c => c[2]), ordre: S.cols.filter(c => connus.has(c.id)).map(c => c.id).join() !== M.cols.filter(c => ici.has(c[0])).map(c => c[0]).join() }; };
  X.remplirAnnexe = async (D, type0, mois, u8) => {
    const type = EDI.type(type0), M = EDI.MODELES[type]; const A = EDI.calculer(D, type, mois); if (A.generales.length) throw new Error(A.generales[0]); if (A.erreurs) throw new Error(A.erreurs + " ligne(s) à compléter avant de remplir le fichier.");
    if (A.dossier !== D.id) throw new Error("Contrôle d'étanchéité : annexe d'une autre entreprise."); const W0 = await X.ouvrir(u8), S = X.analyserAnnexe(W0); if (S.code !== M.code) throw new Error("Ce fichier sert à une autre déclaration (" + (S.code || "code absent") + "). Choisissez celui de : " + M.lib + " (" + M.code + ").");
    const cmp = X.comparer(type, S); const cle = Object.fromEntries(M.cols.map(c => [c[0], c[1]]));
    const natures = {}; for (const [l, c] of W0.plage("listeImpotDetailNaturePourId")) if (c) natures[String(c).trim()] = l; const contrats = {}; for (const f of Object.keys(W0.feuilles)) if (/^referentiel/.test(plat(f))) for (const c of W0.cellules(f).values()) if (typeof c.v === "string") contrats[plat(c.v)] = c.v;
    const moisL = W0.plage("listeMois").map(r => r[0]), mo = moisL[+mois.slice(5, 7) - 1] || E.moisNom || ""; if (!mo) throw new Error("Liste des mois introuvable dans ce fichier."); if (!W0.noms.rContribuable || !W0.noms.idExercice || !W0.noms.moisLettre) throw new Error("Cases IFU, année ou mois introuvables dans ce fichier.");
    const excel = (c, o) => { const k = cle[c.id], v = o[k]; if (k === "nature") { if (!(v in natures)) throw new Error("La nature " + v + " n'existe plus dans ce fichier de la DGI : vérifiez avec votre centre des impôts."); return natures[v]; } if (k === "contrat") { const x = contrats[plat(v)]; if (!x) throw new Error("Le type de contrat « " + v + " » n'existe pas dans ce fichier de la DGI."); return x; }
      if (c.id.startsWith("date")) return v ? serie(v) : ""; if (c.id.startsWith("montant") || c.id.startsWith("taux")) return ["prorata", "taux", "risque"].includes(k) ? Math.round((+v || 0) * 1e6) / 1e6 : Math.round((+v || 0) * 100) / 100 || (c.etat === "obligatoire" ? 0 : ""); return ["ifu", "nss"].includes(k) ? String(v || "") : EDI.texte(v); };
    const sorties = []; for (let i = 0; i < A.lignes.length; i += S.capacite) { const L = A.lignes.slice(i, i + S.capacite); const W = i ? await X.ouvrir(u8) : W0; const cs = W.cellules(S.fS), P = {};
      for (const [a, c] of cs) { const d = DGI.decoupe(a); if (d.r >= S.ligne1 && d.r <= S.der && !c.f && c.v !== "" && c.v !== undefined && S.cols.some(x => x.col === a.replace(/\d+/, ""))) P[a] = { v: "" }; } // saisies déjà présentes : effacées
      L.forEach((o, j) => { for (const c of S.cols) { const a = c.col + (S.ligne1 + j); const f = !!(cs.get(a) || {}).f; if (!cle[c.id]) continue; P[a] = { v: excel(c, o), formule: f }; } });
      for (const [n, v] of [["rContribuable", A.ifu], ["idExercice", +mois.slice(0, 4)], ["moisLettre", mo]]) P[W.noms[n].a] = { v };
      const eff = W.partages(S.fS, a => a in P); const fi = W.fichiers.find(f => f.nom === W.feuilles[S.fS]); fi.donnees = enc.encode(DGI.patchFeuille(dec.decode(fi.donnees), P)); X.purger(W, eff, [S.fT]); X.recalculer(W.fichiers); sorties.push(new Uint8Array(await (await emballer(W.fichiers)).arrayBuffer())); }
    // relecture indépendante : bonne entreprise, bon mois, bon nombre de lignes, aucune donnée restante
    let n = 0; for (const s of sorties) { const R = await X.ouvrir(s); if (String(R.nom("rContribuable")) !== A.ifu || String(R.nom("moisLettre")) !== String(mo) || +R.nom("idExercice") !== +mois.slice(0, 4)) throw new Error("Contrôle : le fichier rempli ne correspond pas à " + D.nom + ". Rien n'a été enregistré."); const c = R.cellules(S.fS), col = S.cols.find(x => cle[x.id] === "nom").col; for (let r = S.ligne1; r <= S.der; r++) if ((c.get(col + r) || {}).v) n++; }
    if (n !== A.lignes.length) throw new Error("Contrôle : " + n + " ligne(s) écrites au lieu de " + A.lignes.length + ". Rien n'a été enregistré."); return { annexe: A, fichiers: sorties, structure: S, comparaison: cmp }; };

  // ---------- liasse annuelle (DGI-Etats-Financiers) ----------
  // mapping officiel relu dans le fichier ; même structure : remplissage complet ; cases déplacées : retrouvées par leur code
  X.lireMapping = W => { const t = n => Object.keys(W.feuilles).find(f => plat(f) === n); const fT = t("tableaux"), fF = t("champs fixes"), fV = t("champs variables"); if (!fT || !fF || !fV) throw new Error("Ce fichier n'est pas la liasse e-services de la DGI : les onglets « tableaux » et « champs fixes » sont absents.");
    const lignes = (f, n) => { const M = W.cellules(f); const R = {}; for (const [a, c] of M) { const d = DGI.decoupe(a); if (d.c <= n) (R[d.r] = R[d.r] || [])[d.c - 1] = c.v; } const K = Object.keys(R).map(Number).sort((a, b) => a - b); const h = K.find(r => plat(R[r][0]) === "code tableau"); return K.filter(r => r > h && R[r][0]).map(r => R[r]); };
    const tableaux = {}; for (const r of lignes(fT, 6)) tableaux[r[0]] = { feuille: r[3], debut: String(r[4] || "").replace(/\$/g, ""), fin: r[5] ? String(r[5]).replace(/\$/g, "") : null };
    const fixes = {}; for (const r of lignes(fF, 7)) { const x = tableaux[r[0]], d = x && DGI.decoupe(x.debut); if (!d || isNaN(parseInt(r[5], 10)) || isNaN(parseInt(r[6], 10))) continue; fixes[[r[0], r[1], r[4]].join("|")] = x.feuille + "!" + DGI.colL(d.c + (+r[6]) - 1) + (d.r + (+r[5]) - 1); }
    return { tableaux, fixes, variables: lignes(fV, 4).map(r => [r[0], r[2], +r[3]].join("|")) }; };
  X.remplirLiasse = async (D, P0, u8) => {
    const M0 = root.DGI_MODELE; const W = await X.ouvrir(u8), N = X.lireMapping(W); const perdues = [], deplacees = []; const anc = {}; for (const x of M0.fixes) anc[x[3] + "!" + x[4]] = [x[0], x[1], x[2]].join("|");
    for (const f of Object.keys(M0.feuilles)) if (!W.feuilles[f]) perdues.push("onglet " + f); for (const k in anc) if (!N.fixes[anc[k]]) perdues.push(k); else if (N.fixes[anc[k]] !== k) deplacees.push(k);
    const tabEgaux = Object.keys(M0.tableaux).every(k => { const a = M0.tableaux[k], b = N.tableaux[k]; return b && a.feuille === b.feuille && a.debut.replace(/\$/g, "") === b.debut && (a.fin || null) === b.fin; }); const connues = new Set(M0.fixes.map(x => [x[0], x[1], x[2]].join("|"))); const nouvelles = Object.keys(N.fixes).filter(k => !connues.has(k)).length;
    const ident = { ifu: P0.ifu, exercice: P0.exercice }; const nettes = { ...P0.saisies }; // cases de saisie laissées par un autre usage du fichier : remises à l'état du modèle
    if (!P0.ops.length) for (const k in anc) if (!(k in M0.formules) && !(k in nettes)) nettes[k] = M0.valeurs[k] === undefined ? "" : M0.valeurs[k];
    if (!perdues.length && !deplacees.length && tabEgaux) { let b = ""; for (let i = 0; i < u8.length; i += 32768) b += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return { blob: await DGI.classeur({ ...M0, fichier: btoa(b), feuilles: W.feuilles }, nettes, ident, P0.lignes), identique: true, nouvelles, perdues, deplacees }; }
    if (P0.ops.length) throw new Error("Ce nouveau modèle a une structure différente et vos tableaux dépassent le nombre de lignes prévu : utilisez « Fichier DGI » de NexaCompta, ou envoyez-nous ce modèle par Assistance.");
    const vers = {}; let vides = 0; for (const k in nettes) { if (anc[k]) { if (N.fixes[anc[k]]) vers[N.fixes[anc[k]]] = nettes[k]; else if (nettes[k] !== "") vides++; continue; }
      const i = k.lastIndexOf("!"), f = k.slice(0, i), d = DGI.decoupe(k.slice(i + 1)); const t = Object.keys(M0.tableaux).find(c => { const x = M0.tableaux[c]; if (x.feuille !== f || !x.fin) return false; const a = DGI.decoupe(x.debut.replace(/\$/g, "")), b = DGI.decoupe(String(x.fin).replace(/\$/g, "")); return d.r >= a.r && d.r <= b.r; });
      if (t && N.tableaux[t]) { const a = DGI.decoupe(M0.tableaux[t].debut.replace(/\$/g, "")), b = DGI.decoupe(N.tableaux[t].debut); vers[N.tableaux[t].feuille + "!" + DGI.colL(d.c - a.c + b.c) + (d.r - a.r + b.r)] = nettes[k]; } else if (W.feuilles[f] && !deplacees.some(x => x.startsWith(f + "!"))) vers[k] = nettes[k]; else if (nettes[k] !== "") vides++; }
    if (W.feuilles["Export XML"]) { vers["Export XML!G11"] = String(ident.ifu || ""); vers["Export XML!G12"] = +ident.exercice; }
    const par = {}; for (const k in vers) { const i = k.lastIndexOf("!"); const f = k.slice(0, i), a = k.slice(i + 1); if ((W.cellules(f).get(a) || {}).f) continue; (par[f] = par[f] || {})[a] = { v: vers[k] }; }
    for (const f in par) { const fi = W.fichiers.find(x => x.nom === W.feuilles[f]); if (fi) fi.donnees = enc.encode(DGI.patchFeuille(dec.decode(fi.donnees), par[f])); } X.recalculer(W.fichiers);
    return { blob: await emballer(W.fichiers), identique: false, nouvelles, perdues, deplacees, vides }; };
  root.MODELE_DGI = X; if (typeof module !== "undefined" && module.exports) module.exports = X;
})(typeof window !== "undefined" ? window : globalThis);

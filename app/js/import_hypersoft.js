/* NexaCompta — reprise d'un dossier Hypersoft (et de tout logiciel qui imprime les mêmes états) :
   « Balance des comptes » et « Livre journal » imprimés en PDF, ou exportés en Excel / CSV.
   HYPERSOFT.balance(items) / HYPERSOFT.journal(items) lisent le texte positionné du PDF (LECTEURS.pdf) ;
   HYPERSOFT.depuisTable(rows) lit un export tableur ; HYPERSOFT.preparer(...) construit plan, journaux et pièces. */
(function (root) {
  "use strict";
  const NUM = /^-?\d{1,3}( \d{3})*(,\d+)?$|^-?\d+(,\d+)?$/;
  const DATE = /^\d\d\/\d\d\/\d{4}$/;
  const iso = d => d.slice(6) + "-" + d.slice(3, 5) + "-" + d.slice(0, 2);
  const nombre = t => { const v = String(t == null ? "" : t).replace(/[\s  ]/g, "").replace(",", "."); return v === "" ? 0 : Math.round(+v) || 0; };
  // lignes : éléments de même page et de même hauteur (à 2 points près), triés de gauche à droite
  const lignes = (items) => { const pages = {}; for (const it of items) (pages[it.p] = pages[it.p] || []).push(it); const out = [];
    for (const p of Object.keys(pages).map(Number).sort((a, b) => a - b)) { const L = []; for (const it of pages[p].sort((a, b) => b.y - a.y || a.x - b.x)) { const l = L.find(z => Math.abs(z.y - it.y) <= 2); if (l) l.c.push(it); else L.push({ p, y: it.y, c: [it] }); }
      for (const l of L) { l.c.sort((a, b) => a.x - b.x); out.push(l); } }
    return out; };
  const fin = it => it.x + (it.w || 0);

  // ---------- balance : Compte | Intitulé | Solde début D C | Mouvements D C | Solde fin D C ----------
  const balance = (items) => {
    const comptes = {}; let col = null, ecarts = [];
    for (const l of lignes(items)) {
      const ts = l.c.map(c => c.t);
      const k = ts.join(" ").search(/D[ée]bits?\s+Cr[ée]dits?\s+D[ée]bits?\s+Cr[ée]dits?\s+D[ée]bits?\s+Cr[ée]dits?/);
      if (k >= 0 && l.c.length >= 6) { const h = l.c.filter(c => /^(D[ée]bits?|Cr[ée]dits?)$/.test(c.t)); if (h.length >= 6) col = h.slice(-6).map(c => c.x); continue; }
      if (!col || !l.c.length) continue;
      const c0 = l.c[0].t; if (!/^[0-9][0-9A-Za-z+.\-_]*$/.test(c0) || /^total/i.test(c0)) continue;
      const v = [0, 0, 0, 0, 0, 0]; const lib = [];
      for (const it of l.c.slice(1)) { if (NUM.test(it.t) && fin(it) > col[0]) { let i = 0; for (let j = 0; j < 6; j++) if (col[j] < fin(it)) i = j; v[i] += nombre(it.t); } else lib.push(it.t); }
      if (v[0] - v[1] + v[2] - v[3] !== v[4] - v[5]) ecarts.push(c0);
      const o = comptes[c0] || (comptes[c0] = { compte: c0, lib: lib.join(" "), sd: 0, sc: 0, md: 0, mc: 0, fd: 0, fc: 0 });
      o.sd += v[0]; o.sc += v[1]; o.md += v[2]; o.mc += v[3]; o.fd += v[4]; o.fc += v[5];
    }
    return { comptes: Object.values(comptes), ecarts };
  };

  // ---------- livre journal : Date écriture | Date pièce | N° pièce | Compte | Référence | Débit | Crédit | Libellé ----------
  const journal = (items) => {
    const out = []; const journaux = {}; let H = null, jr = null; const douteuses = [];
    for (const l of lignes(items)) {
      const ts = l.c.map(c => c.t); const t0 = ts[0] || "";
      const mj = /^Journal\s*<([^>]+)>\s*(.*)$/.exec(ts.join(" ")); if (mj) { jr = mj[1].trim(); journaux[jr] = mj[2].replace(/\s+-?\s*P[ée]riode.*$/i, "").trim(); continue; }
      if (ts.includes("Compte") && ts.some(t => /^D[ée]bit$/.test(t)) && ts.some(t => /^Cr[ée]dit$/.test(t))) { H = {}; for (const c of l.c) { if (c.t === "Compte") H.compte = c.x; else if (/^R[ée]f[ée]rence$/.test(c.t)) H.ref = c.x; else if (/^D[ée]bit$/.test(c.t)) H.deb = c.x; else if (/^Cr[ée]dit$/.test(c.t)) H.cre = c.x; else if (/^Libell[ée]$/.test(c.t)) H.lib = c.x; else if (/^N°/.test(c.t)) H.num = c.x; } continue; }
      if (!H || !DATE.test(t0)) continue;
      const e = { j: jr, date: iso(t0), datePiece: "", piece: "", compte: "", ref: "", d: 0, c: 0, lib: "" }; const lib = [];
      for (const it of l.c.slice(1)) {
        if (H.lib != null && it.x >= H.lib - 2) lib.push(it.t);
        else if (NUM.test(it.t) && H.deb != null && fin(it) > H.deb + 8) { if (fin(it) < H.cre + 8) e.d += nombre(it.t); else e.c += nombre(it.t); }
        else if (H.ref != null && it.x >= H.ref - 2) e.ref += (e.ref ? " " : "") + it.t;
        else if (it.x >= H.compte - 2) e.compte += it.t;
        else if (DATE.test(it.t) && !e.datePiece && !e.piece) e.datePiece = iso(it.t);
        else e.piece += (e.piece ? " " : "") + it.t;
      }
      e.lib = lib.join(" ");
      if (!e.compte || (!e.d && !e.c)) douteuses.push(e); else out.push(e);
    }
    return { lignes: out, journaux, douteuses };
  };

  // ---------- export tableur : on repère la ligne d'en-tête ----------
  const depuisTable = (rows) => {
    const norm = s => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    for (let i = 0; i < Math.min(rows.length, 30); i++) {
      const h = rows[i].map(norm); const ix = re => h.findIndex(x => re.test(x));
      const ic = ix(/^(n°\s*)?compte|^account/), id = ix(/^debit/), icr = ix(/^credit/);
      if (ic < 0 || id < 0 || icr < 0) continue;
      const idate = ix(/^date/), ij = ix(/^(code\s*)?journal|^jnl/), ip = ix(/piece|^n°/), il = ix(/libelle|intitule/), ir = ix(/reference|^ref/);
      if (idate >= 0) { // journal
        const lignesJ = []; for (const r of rows.slice(i + 1)) { const dt = r[idate]; let d = ""; if (typeof dt === "number") { const o = new Date(Date.UTC(1899, 11, 30) + dt * 864e5); d = o.toISOString().slice(0, 10); } else if (DATE.test(String(dt || "").trim())) d = iso(String(dt).trim()); else if (/^\d{4}-\d\d-\d\d/.test(String(dt || ""))) d = String(dt).slice(0, 10);
          const compte = String(r[ic] == null ? "" : r[ic]).trim(); const de = nombre(r[id]), cr = nombre(r[icr]); if (!d || !compte || (!de && !cr)) continue;
          lignesJ.push({ j: ij >= 0 ? String(r[ij] || "OD").trim() : "OD", date: d, datePiece: "", piece: ip >= 0 ? String(r[ip] || "").trim() : "", compte, ref: ir >= 0 ? String(r[ir] || "") : "", d: de, c: cr, lib: il >= 0 ? String(r[il] || "") : "" }); }
        return { type: "journal", lignes: lignesJ, journaux: {}, douteuses: [] };
      }
      // balance : 6 colonnes débit / crédit dans l'ordre
      const cols = h.map((x, k) => /^debit|^credit/.test(x) ? k : -1).filter(k => k >= 0);
      const comptes = []; for (const r of rows.slice(i + 1)) { const compte = String(r[ic] == null ? "" : r[ic]).trim(); if (!/^[0-9]/.test(compte)) continue; const v = cols.map(k => nombre(r[k]));
        const o = cols.length >= 6 ? { sd: v[0], sc: v[1], md: v[2], mc: v[3], fd: v[4], fc: v[5] } : { sd: 0, sc: 0, md: 0, mc: 0, fd: v[0] || 0, fc: v[1] || 0 }; comptes.push({ compte, lib: il >= 0 ? String(r[il] || "") : "", ...o }); }
      return { type: "balance", comptes, ecarts: [] };
    }
    throw new Error("En-tête introuvable : le fichier doit contenir les colonnes Compte, Débit et Crédit (et Date pour un journal).");
  };

  // ---------- contrôle journal / balance : mouvements de chaque compte ----------
  const rapprocher = (bal, jr, exclus) => {
    const mv = {}; for (const l of jr.lignes) { if (exclus.includes(l.j)) continue; const m = mv[l.compte] || (mv[l.compte] = [0, 0]); m[0] += l.d; m[1] += l.c; }
    const ecarts = []; const vus = new Set();
    for (const b of bal.comptes) { vus.add(b.compte); const m = mv[b.compte] || [0, 0]; if (m[0] !== b.md || m[1] !== b.mc) ecarts.push({ compte: b.compte, balance: [b.md, b.mc], journal: m }); }
    for (const c in mv) if (!vus.has(c) && (mv[c][0] || mv[c][1])) ecarts.push({ compte: c, balance: [0, 0], journal: mv[c] });
    return ecarts;
  };

  // ---------- construction des données à enregistrer ----------
  const typeJournal = (code, lib) => { const s = (code + " " + lib).toUpperCase(); if (/^AN\b|NOUVEAU/.test(s)) return "À-nouveaux"; if (/ACH|FOURN/.test(s)) return "Achats"; if (/VEN|VTE|FACT/.test(s)) return "Ventes"; if (/BQ|BANQ|BANK|CAIS|CSE|MOMO|MOBILE|MTN|MOOV|CELTIIS/.test(s)) return "Trésorerie"; return "Opérations diverses"; };
  const codeJrn = c => String(c || "OD").toUpperCase().replace(/[^A-Z0-9\-_]/g, "").slice(0, 12) || "OD";
  const preparer = (D, { bal, jr, exclus = ["Z-RES"], anouveaux = true }) => {
    const plan = {}, journaux = {}, pieces = []; const lib = {};
    if (bal) for (const b of bal.comptes) lib[b.compte] = b.lib;
    if (jr) for (const l of jr.lignes) if (!lib[l.compte]) lib[l.compte] = l.lib;
    for (const c in lib) if (!(D.plan[c] && !D.plan[c]._del)) { const cl = +c[0] || 0; plan[c] = { id: c, lib: (lib[c] || "Compte " + c).slice(0, 80), classe: cl, sens: cl === 1 || cl === 7 ? "C" : "D", lettrable: /^4/.test(c), perso: true }; }
    const assurerJrn = (code, l) => { const c = codeJrn(code); if (!journaux[c] && !(D.journaux[c] && !D.journaux[c]._del)) journaux[c] = { id: c, code: c, lib: (l || c).slice(0, 60), type: typeJournal(c, l || ""), compte: "", actif: true }; return c; };
    if (bal && anouveaux) { const ls = bal.comptes.filter(b => b.sd || b.sc).map(b => ({ compte: b.compte, lib: "À-nouveau", d: b.sd, c: b.sc }));
      if (ls.length) pieces.push({ jrn: "AN", num: "AN-" + D.exoDebut.slice(0, 4), date: D.exoDebut, lib: "À-nouveaux repris d'Hypersoft", ref: "", lignes: ls }); }
    if (jr) { const g = new Map(); for (const l of jr.lignes) { if (exclus.includes(l.j)) continue; const k = l.j + "|" + l.piece + "|" + l.date; if (!g.has(k)) g.set(k, []); g.get(k).push(l); }
      for (const ls of g.values()) { const j = assurerJrn(ls[0].j, (jr.journaux || {})[ls[0].j]); pieces.push({ jrn: j, num: (j + "-" + (ls[0].piece || "")).slice(0, 40), date: ls[0].date, lib: (ls[0].lib || "").slice(0, 120), ref: ls[0].piece || "", lignes: ls.map(l => ({ compte: l.compte, lib: (l.lib || "").slice(0, 120), d: l.d, c: l.c, ref: l.ref || "" })) }); } }
    const desequilibres = pieces.filter(p => Math.abs(p.lignes.reduce((s, l) => s + l.d - l.c, 0)) > 0.5);
    const horsExo = pieces.filter(p => p.date < D.exoDebut || p.date > D.exoFin);
    return { plan, journaux, pieces, desequilibres, horsExo };
  };

  root.HYPERSOFT = { lignes, balance, journal, depuisTable, rapprocher, preparer, typeJournal };
  if (typeof module !== "undefined") module.exports = root.HYPERSOFT;
})(typeof window !== "undefined" ? window : globalThis);

/* ---------- écran de reprise (navigateur) ---------- */
(function () {
  "use strict";
  if (typeof window === "undefined" || !window.PAGES) return;
  const P = window.PAGES, U = window.UI, S = window.STORE, E = window.ENGINE, A = window.APP, H = window.HYPERSOFT;
  const fmt = n => U.m(n);
  // lit un fichier : PDF (texte positionné) ou tableur ; reconnaît balance ou journal
  const lireFichier = async (f) => {
    const debut = new TextDecoder("latin1").decode(new Uint8Array(f.buf).subarray(0, 5));
    if (debut.startsWith("%PDF")) { const pdf = await LECTEURS.pdf(f.buf); if (!pdf.items.length) throw new Error(f.nom + " : ce PDF ne contient pas de texte (document scanné). Imprimez à nouveau depuis Hypersoft vers PDF, ou exportez en Excel.");
      const tout = pdf.items.slice(0, 400).map(i => i.t).join(" ");
      if (/Journal\s*</.test(pdf.items.map(i => i.t).join(" ").slice(0, 20000)) || /livre\s+journal|brouillard/i.test(tout)) return { type: "journal", ...H.journal(pdf.items), pages: pdf.pages };
      if (/balance/i.test(tout)) return { type: "balance", ...H.balance(pdf.items), pages: pdf.pages };
      throw new Error(f.nom + " : ni balance ni livre journal reconnu."); }
    const r = await LECTEURS.lire(f.buf, f.nom); if (!r.rows) throw new Error(f.nom + " : format non reconnu."); return H.depuisTable(r.rows); };

  P.repriseHypersoft = async () => {
    if (!["Propriétaire", "Administrateur", "Comptable"].includes(A.role())) throw new Error("Seuls le propriétaire, l'administrateur et le comptable peuvent reprendre un dossier.");
    const D = S.cur; const fichiers = { balance: null, journal: null };
    const etat = () => `<ul class="sm">${["balance", "journal"].map(k => `<li><b>${k === "balance" ? "Balance des comptes" : "Livre journal"}</b> : ${fichiers[k] ? U.esc(fichiers[k].nom) + " · " + (k === "balance" ? fichiers[k].comptes.length + " comptes" : fichiers[k].lignes.length + " lignes, " + Object.keys(fichiers[k].journaux || {}).length + " journaux") : "<span class='mut'>non choisi</span>"}</li>`).join("")}</ul>`;
    const html = `<p>Reprenez un exercice tenu dans Hypersoft : imprimez la <b>Balance des comptes</b> et le <b>Livre journal</b> en PDF (ou exportez-les en Excel), puis choisissez-les ici.</p>
      <p class="mut sm">La balance donne les à-nouveaux ; le journal donne toutes les écritures. Les deux sont rapprochés compte par compte avant l'enregistrement. Un gros journal (plus de 1 000 pages) se lit en 20 à 60 secondes.</p>
      <div class="btl">${U.btn("Choisir un fichier…", "sec", "pick")}</div><div id="hypEtat">${etat()}</div>`;
    const prom = U.modal({ title: "Reprise d'un dossier Hypersoft", html, w: 640, btns: [["Annuler", "sec", "cancel"], ["Analyser", "pri", "ok"]] });
    const md = [...document.querySelectorAll(".modal")].pop();
    md.querySelector("[data-act=pick]").onclick = async (e) => { e.preventDefault(); e.stopPropagation(); const f = await U.lireFichierBin(".pdf,.xls,.xlsx,.csv,.txt"); if (!f) return;
      const zone = md.querySelector("#hypEtat"); zone.innerHTML = `<p class="mut">Lecture de ${U.esc(f.nom)}…</p>`;
      try { const r = await lireFichier(f); fichiers[r.type] = { nom: f.nom, ...r }; } catch (er) { U.toast(er.message, "err"); } zone.innerHTML = etat(); };
    const ok = await prom; if (!ok) return;
    if (!fichiers.balance && !fichiers.journal) throw new Error("Choisissez au moins la balance ou le livre journal.");
    const bal = fichiers.balance, jr = fichiers.journal;
    const exclus = jr && jr.lignes.some(l => l.j === "Z-RES") ? ["Z-RES"] : [];
    const ecarts = bal && jr ? H.rapprocher(bal, jr, exclus) : [];
    const anExiste = E.journal(D, "AN") && S.vals("pieces").some(p => p.jrn === "AN");
    const prep = H.preparer(D, { bal, jr, exclus, anouveaux: !!bal && !anExiste });
    const existantes = S.vals("pieces").length;
    const totD = prep.pieces.reduce((s, p) => s + p.lignes.reduce((a, l) => a + l.d, 0), 0);
    const bloquant = prep.desequilibres.length || prep.horsExo.length;
    const resume = `<ul>
      <li>${prep.pieces.length} pièce(s), ${prep.pieces.reduce((s, p) => s + p.lignes.length, 0)} ligne(s), total débit ${fmt(totD)}</li>
      <li>${Object.keys(prep.plan).length} compte(s) et ${Object.keys(prep.journaux).length} journal(aux) à créer</li>
      ${bal ? `<li>À-nouveaux : ${prep.pieces.some(p => p.jrn === "AN") ? "repris de la balance (solde début)" : "<b>non repris</b> : le dossier a déjà des à-nouveaux"}</li>` : ""}
      ${exclus.length ? `<li>Journal Z-RES (calcul du résultat par Hypersoft) non repris : NexaCompta calcule le résultat et l'impôt lui-même.</li>` : ""}
      ${bal && jr ? `<li>Rapprochement journal / balance : ${ecarts.length ? `<b class="err">${ecarts.length} compte(s) en écart</b> (${ecarts.slice(0, 5).map(e => U.esc(e.compte)).join(", ")}${ecarts.length > 5 ? "…" : ""})` : "<b>concordant pour tous les comptes</b>"}</li>` : ""}
      ${jr && jr.douteuses.length ? `<li class="err">${jr.douteuses.length} ligne(s) illisible(s) ignorée(s)</li>` : ""}
      ${prep.desequilibres.length ? `<li class="err">${prep.desequilibres.length} pièce(s) déséquilibrée(s) : ${prep.desequilibres.slice(0, 5).map(p => U.esc(p.num)).join(", ")}</li>` : ""}
      ${prep.horsExo.length ? `<li class="err">${prep.horsExo.length} pièce(s) hors de l'exercice ouvert (${U.esc(D.exoDebut)} – ${U.esc(D.exoFin)}) : ouvrez le bon exercice avant la reprise.</li>` : ""}
      ${existantes ? `<li class="err">Le dossier contient déjà ${existantes} pièce(s) : la reprise les complète, sans les remplacer. Utilisez de préférence un dossier vide.</li>` : ""}</ul>`;
    if (bloquant) return U.alert("Reprise impossible", resume + "<p>Corrigez ces points dans Hypersoft ou dans les fichiers, puis recommencez.</p>");
    const go = await U.modal({ title: "Confirmer la reprise", html: resume + `<p class="mut sm">Les pièces seront enregistrées comme validées, avec leur numéro Hypersoft en référence.</p>`, w: 640, btns: [["Annuler", "sec", "cancel"], ["Enregistrer la reprise", "pri", "ok"]] });
    if (!go) return;
    S.putMany("plan", Object.values(prep.plan), "Reprise Hypersoft : comptes");
    S.putMany("journaux", Object.values(prep.journaux), "Reprise Hypersoft : journaux");
    if (!E.journal(D, "AN") && prep.pieces.some(p => p.jrn === "AN")) S.putMany("journaux", [{ id: "AN", code: "AN", lib: "À-nouveaux", type: "À-nouveaux", compte: "", actif: true, systeme: true }]);
    S.putMany("pieces", prep.pieces.map(p => ({ ...p, id: E.uid(), statut: "valide", origineImport: "Hypersoft" })), "Reprise Hypersoft : pièces");
    // colonnes N-1 du bilan de la liasse : soldes de début de la balance (le compte de résultat N-1 demande la balance N-1 complète)
    if (bal) { const id = "L" + D.exoFin.slice(0, 4); const r = (D.liasses || {})[id]; if (!r || r._del || !(r.balN1 || []).length) S.put("liasses", { ...(r && !r._del ? r : { ov: {}, tx: {}, fjDGI: true }), id, balN1: bal.comptes.filter(b => b.sd || b.sc).map(b => ({ compte: b.compte, lib: b.lib, d: b.sd, c: b.sc, md: 0, mc: 0 })) }, { silent: true }); }
    await S.flush(); U.toast(prep.pieces.length + " pièce(s) reprises d'Hypersoft."); A.route();
  };
})();

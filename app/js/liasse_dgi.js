/* NexaCompta — liasse au format officiel DGI (modèle Excel e-services, SYSCOHADA système normal).
   - Classeur : on remplit le fichier .xlsm d'origine de la DGI (mêmes onglets, styles, couleurs, formules et macros) ;
     seules les cellules de saisie reçoivent des valeurs, les totaux restent calculés par les formules de la DGI.
   - Formules : recalculées ici comme Excel, pour écrire les valeurs dans le fichier et pour le XML.
   - XML : reproduit exactement la macro GenererXML de la DGI (v2.0 du 07/05/2024) : mêmes champs, même ordre,
     mêmes règles de valeurs (montants arrondis, taux × 100, textes et dates précédés d'une apostrophe).
   Le modèle (liasse/dgi_modele.js) est chargé à la demande : DGI.charger(). */
(function (root) {
  "use strict";
  const DGI = {};
  const M = () => root.DGI_MODELE;

  // ---------- adresses ----------
  const colN = s => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n; };
  const colL = n => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const decoupe = a => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(a); return m ? { c: colN(m[1]), r: +m[2] } : null; };
  const adr = (c, r) => colL(c) + r;
  DGI.colN = colN; DGI.colL = colL; DGI.decoupe = decoupe;

  // ---------- chargement du modèle (fichier JS de 1,6 Mo, chargé seulement quand on en a besoin) ----------
  DGI.charger = () => {
    if (M()) return Promise.resolve(M());
    if (typeof document === "undefined") return Promise.reject(new Error("Modèle DGI absent"));
    return new Promise((ok, ko) => {
      const s = document.createElement("script"); s.src = "liasse/dgi_modele.js?v=" + ((root.APP && root.APP.version) || "");
      s.onload = () => M() ? ok(M()) : ko(new Error("Modèle DGI illisible")); s.onerror = () => ko(new Error("Modèle DGI introuvable (liasse/dgi_modele.js)"));
      document.head.appendChild(s);
    });
  };

  // ======================================================================================
  // Évaluateur de formules Excel (sous-ensemble utilisé par le modèle DGI)
  // ======================================================================================
  const ERR = e => ({ err: e }); const estErr = v => v && typeof v === "object" && "err" in v;
  const nombre = v => { if (estErr(v)) throw v; if (v === null || v === undefined || v === "") return 0; if (typeof v === "boolean") return v ? 1 : 0; if (typeof v === "number") return v; const n = Number(String(v).replace(",", ".")); if (isNaN(n)) throw ERR("#VALUE!"); return n; };
  const texte = v => { if (estErr(v)) throw v; if (v === null || v === undefined) return ""; if (typeof v === "boolean") return v ? "VRAI" : "FAUX"; return String(v); };
  const vrai = v => { if (estErr(v)) throw v; if (v === null || v === undefined) return false; if (typeof v === "boolean") return v; if (typeof v === "number") return v !== 0; const s = String(v).toUpperCase(); if (s === "TRUE" || s === "VRAI") return true; if (s === "FALSE" || s === "FAUX") return false; throw ERR("#VALUE!"); };

  // analyse lexicale
  const lexer = (f) => {
    const t = []; let i = 0;
    while (i < f.length) {
      const ch = f[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"') { let s = ""; i++; while (i < f.length) { if (f[i] === '"') { if (f[i + 1] === '"') { s += '"'; i += 2; continue; } i++; break; } s += f[i++]; } t.push({ k: "s", v: s }); continue; }
      let m;
      const reste = f.slice(i);
      if ((m = /^(?:'((?:[^']|'')+)'|([A-Za-z_][\w.]*))!(\$?[A-Z]+\$?\d+)(?::(\$?[A-Z]+\$?\d+))?/.exec(reste))) { t.push({ k: "ref", f: (m[1] || m[2]).replace(/''/g, "'"), a: m[3].replace(/\$/g, ""), b: m[4] ? m[4].replace(/\$/g, "") : null }); i += m[0].length; continue; }
      if ((m = /^(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?(?![\w(])/.exec(reste))) { t.push({ k: "ref", f: null, a: m[1].replace(/\$/g, ""), b: m[2] ? m[2].replace(/\$/g, "") : null }); i += m[0].length; continue; }
      if ((m = /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(reste))) { t.push({ k: "n", v: +m[0] }); i += m[0].length; continue; }
      if ((m = /^([A-Za-z][A-Za-z0-9.]*)\s*\(/.exec(reste))) { t.push({ k: "fn", v: m[1].toUpperCase() }); i += m[0].length; continue; }
      if ((m = /^(TRUE|FALSE|VRAI|FAUX)\b/i.exec(reste))) { t.push({ k: "b", v: /^(TRUE|VRAI)$/i.test(m[1]) }); i += m[0].length; continue; }
      if ((m = /^(<>|<=|>=|[-+*\/&=<>(),:%^])/.exec(reste))) { t.push({ k: "op", v: m[1] }); i += m[0].length; continue; }
      throw new Error("Formule non reconnue : " + f);
    }
    return t;
  };
  // analyse syntaxique -> arbre
  const parser = (f) => {
    const t = lexer(f); let p = 0;
    const voir = () => t[p], prendre = () => t[p++];
    const attendu = v => { const x = prendre(); if (!x || x.v !== v) throw new Error("Formule : « " + v + " » attendu dans " + f); };
    const binaire = (suivant, ops) => () => { let g = suivant(); while (voir() && voir().k === "op" && ops.includes(voir().v)) { const o = prendre().v; g = { op: o, g, d: suivant() }; } return g; };
    const primaire = () => {
      const x = prendre(); if (!x) throw new Error("Formule incomplète : " + f);
      if (x.k === "n") return { n: x.v }; if (x.k === "s") return { s: x.v }; if (x.k === "b") return { b: x.v };
      if (x.k === "ref") return { ref: x };
      if (x.k === "fn") { const args = []; if (!(voir() && voir().v === ")")) { do { if (voir() && (voir().v === "," || voir().v === ")")) { args.push({ vide: true }); continue; } args.push(comp()); } while (voir() && voir().v === "," && prendre()); } attendu(")"); return { fn: x.v, args }; }
      if (x.k === "op" && x.v === "(") { const e = comp(); attendu(")"); return e; }
      if (x.k === "op" && (x.v === "-" || x.v === "+")) { const e = unaire(); return x.v === "-" ? { neg: e } : e; }
      throw new Error("Formule : élément inattendu « " + (x.v || "") + " » dans " + f);
    };
    const unaire = () => { if (voir() && voir().k === "op" && (voir().v === "-" || voir().v === "+")) { const o = prendre().v; const e = unaire(); return o === "-" ? { neg: e } : e; } const e = primaire(); if (voir() && voir().v === "%") { prendre(); return { op: "/", g: e, d: { n: 100 } }; } return e; };
    const puiss = binaire(unaire, ["^"]);
    const mult = binaire(puiss, ["*", "/"]);
    const add = binaire(mult, ["+", "-"]);
    const concat = binaire(add, ["&"]);
    const comp = binaire(concat, ["=", "<>", "<", ">", "<=", ">="]);
    const e = comp(); if (p < t.length) throw new Error("Formule : reste inattendu dans " + f); return e;
  };

  // Classeur en mémoire : valeurs saisies + formules du modèle, évaluées à la demande (avec mémoire)
  DGI.Classeur = function (modele, saisies) {
    const formules = modele.formules, consts = modele.valeurs;
    const cache = new Map(), enCours = new Set(), arbres = new Map();
    const brut = (k) => (k in saisies) ? saisies[k] : (k in consts ? consts[k] : null);
    const valeur = (feuille, a) => {
      const k = feuille + "!" + a;
      if (k in saisies) return saisies[k];
      if (!(k in formules)) return k in consts ? consts[k] : null;
      if (cache.has(k)) return cache.get(k);
      if (enCours.has(k)) return ERR("#REF!"); // référence circulaire
      enCours.add(k);
      let v; try { let arbre = arbres.get(k); if (!arbre) { arbre = parser(formules[k]); arbres.set(k, arbre); } v = ev(arbre, feuille, a); if (v === null || v === undefined) v = 0; } catch (e) { v = estErr(e) ? e : ERR("#NAME?"); if (!estErr(e)) console.warn("DGI formule", k, formules[k], e); }
      enCours.delete(k); cache.set(k, v); return v;
    };
    const plage = (r, feuille) => {
      const f = r.f || feuille; const a = decoupe(r.a), b = decoupe(r.b || r.a); const out = [];
      for (let rr = Math.min(a.r, b.r); rr <= Math.max(a.r, b.r); rr++) for (let cc = Math.min(a.c, b.c); cc <= Math.max(a.c, b.c); cc++) out.push([f, adr(cc, rr)]);
      return out;
    };
    const ev = (n, feuille, ici) => {
      if ("n" in n) return n.n; if ("s" in n) return n.s; if ("b" in n) return n.b; if (n.vide) return null;
      if (n.ref) { if (n.ref.b) return { plage: plage(n.ref, feuille) }; return valeur(n.ref.f || feuille, n.ref.a); }
      if (n.neg) return -nombre(ev(n.neg, feuille, ici));
      if (n.op) {
        const g = ev(n.g, feuille, ici), d = ev(n.d, feuille, ici);
        if (estErr(g)) return g; if (estErr(d)) return d;
        switch (n.op) {
          case "+": return nombre(g) + nombre(d);
          case "-": return nombre(g) - nombre(d);
          case "*": return nombre(g) * nombre(d);
          case "/": { const dd = nombre(d); if (dd === 0) return ERR("#DIV/0!"); return nombre(g) / dd; }
          case "^": return Math.pow(nombre(g), nombre(d));
          case "&": return texte(g) + texte(d);
          default: { // comparaisons : nombres < textes < booléens, textes sans casse
            const rang = v => v === null ? (typeof (n.op) && 0) : typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2;
            let x = g, y = d; if (x === null) x = typeof y === "string" ? "" : typeof y === "boolean" ? false : 0; if (y === null) y = typeof x === "string" ? "" : typeof x === "boolean" ? false : 0;
            let c; if (rang(x) !== rang(y)) c = rang(x) - rang(y); else if (typeof x === "string") { const a = x.toLowerCase(), b = y.toLowerCase(); c = a < b ? -1 : a > b ? 1 : 0; } else c = (x > y) - (x < y);
            return { "=": c === 0, "<>": c !== 0, "<": c < 0, ">": c > 0, "<=": c <= 0, ">=": c >= 0 }[n.op];
          }
        }
      }
      if (n.fn) {
        const A = n.args;
        switch (n.fn) {
          case "IF": { const c = ev(A[0], feuille, ici); if (estErr(c)) return c; return vrai(c) ? (A[1] ? ev(A[1], feuille, ici) : true) : (A[2] ? ev(A[2], feuille, ici) : false); }
          case "IFERROR": { let v; try { v = ev(A[0], feuille, ici); } catch (e) { v = estErr(e) ? e : ERR("#VALUE!"); } return estErr(v) ? ev(A[1], feuille, ici) : v; }
          case "ISBLANK": { const r = A[0].ref; if (!r) return false; const f = r.f || feuille; const k = f + "!" + r.a; if (k in formules) return false; const v = brut(k); return v === null || v === undefined || v === ""; }
          case "SUM": { let s = 0; for (const a of A) { const v = ev(a, feuille, ici); if (v && v.plage) { for (const [f, c] of v.plage) { const x = valeur(f, c); if (estErr(x)) return x; if (typeof x === "number") s += x; } } else s += nombre(v); } return s; }
          case "SUMPLAGE": { // somme d'une colonne, de la ligne du 1er argument jusqu'à la ligne du 2e (ou de la formule) - 1
            const a = A[0].ref, f = a.f || feuille, d = decoupe(a.a); const fin = A[1] && A[1].ref ? decoupe(A[1].ref.a).r : decoupe(ici).r; let s = 0;
            for (let r = d.r; r < fin; r++) { const x = valeur(f, adr(d.c, r)); if (estErr(x)) return x; if (typeof x === "number") s += x; } return s; }
          case "ABS": return Math.abs(nombre(ev(A[0], feuille, ici)));
          case "ROUND": { const p = Math.pow(10, nombre(ev(A[1], feuille, ici))); return Math.round(nombre(ev(A[0], feuille, ici)) * p) / p; }
          case "AND": return A.every(a => vrai(ev(a, feuille, ici)));
          case "OR": return A.some(a => vrai(ev(a, feuille, ici)));
          case "NOT": return !vrai(ev(A[0], feuille, ici));
          default: return ERR("#NAME?");
        }
      }
      return ERR("#VALUE!");
    };
    const wrap = (n, f, a) => { try { return ev(n, f, a); } catch (e) { if (estErr(e)) return e; throw e; } };
    return {
      valeur: (feuille, a) => { const v = valeur(feuille, a); return v && v.plage ? ERR("#VALUE!") : v; },
      estFormule: (feuille, a) => (feuille + "!" + a) in formules,
      evaluer: (texteFormule, feuille) => wrap(parser(texteFormule.replace(/^=/, "")), feuille || "", "A1"),
    };
  };
  DGI.parser = parser;

  // ======================================================================================
  // Export XML e-services (reprise exacte de la macro GenererXML de la DGI)
  // ======================================================================================
  // VBA Round : arrondi bancaire (au pair le plus proche)
  const arrondiVBA = (x, d) => { const p = Math.pow(10, d || 0); const y = x * p; const f = Math.floor(y); const r = y - f; let n; if (Math.abs(r - 0.5) < 1e-9) n = f % 2 === 0 ? f : f + 1; else n = Math.round(y); return n / p; };
  DGI.arrondiVBA = arrondiVBA;
  const nombreTexte = (x) => { if (Object.is(x, -0)) x = 0; let s = String(x); if (/e/i.test(s)) s = x.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 20 }); return s; };
  const dateFr = (s) => { // « AAAA-MM-JJ », numéro de série Excel ou « JJ/MM/AAAA »
    if (typeof s === "number") { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(s) * 86400000); return String(d.getUTCDate()).padStart(2, "0") + "/" + String(d.getUTCMonth() + 1).padStart(2, "0") + "/" + d.getUTCFullYear(); }
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return m[3] + "/" + m[2] + "/" + m[1];
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); if (m) return m[1].padStart(2, "0") + "/" + m[2].padStart(2, "0") + "/" + m[3];
    return null;
  };
  // GetValeur(valeur, idChamp) : null si la cellule est vide (champ non exporté)
  DGI.valeurXML = (v, idChamp, estDate) => {
    if (v === null || v === undefined || v === "" || estErr(v)) return estErr(v) ? { erreur: "valeur en erreur (" + v.err + ")" } : null;
    const champ = String(idChamp).toLowerCase(); const montant = champ.includes("montant") || champ.includes("taux");
    if (typeof v === "number") {
      if (estDate) return "'" + dateFr(v);
      if (champ.includes("taux")) return nombreTexte(arrondiVBA(v * 100, 2));
      return nombreTexte(arrondiVBA(v, 0));
    }
    if (typeof v === "boolean") v = v ? "VRAI" : "FAUX";
    const s = String(v); const t = s.trim();
    if (t === "") return null;
    const num = /^[+-]?(\d+[.,]?\d*|[.,]\d+)$/.test(t);
    if (montant && !num) return { erreur: "valeur non numérique : « " + t.slice(0, 40) + " »" };
    const d = !num && dateFr(t); if (d) return "'" + d;
    if (num) { if (/^0\d/.test(t)) return "'" + t; const x = Number(t.replace(",", ".")); return champ.includes("taux") ? nombreTexte(arrondiVBA(x * 100, 2)) : nombreTexte(arrondiVBA(x, 0)); }
    if (s.length > 500 && champ.includes("text")) return { erreur: "texte de plus de 500 caractères" };
    return "'" + t;
  };
  // ordre de tri d'Excel (texte) : ponctuation < chiffres < lettres, sans casse
  const cleExcel = s => String(s).toUpperCase().split("").map(ch => /[0-9]/.test(ch) ? "1" + ch : /[A-Z]/.test(ch) ? "2" + ch : "0" + ch).join("");
  const xmlEsc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // liste des champs exportés (comme les tables ExportChampsTableauxVariables / ExportChampsTableauxFixes)
  DGI.champs = (modele, cl) => {
    const erreurs = [], variables = [], fixes = [];
    const tab = modele.tableaux;
    const estDate = (f, a) => modele.formats[f + "!" + a] === "date";
    for (const [code, champ, pos] of modele.variables) {
      const t = tab[code]; const d = decoupe(t.debut), fin = decoupe(t.fin); const n = fin.r - d.r + 1;
      for (let i = 1; i <= n; i++) {
        const a = adr(d.c + pos - 1, d.r + i - 1); const v = DGI.valeurXML(cl.valeur(t.feuille, a), champ, estDate(t.feuille, a));
        if (v === null) continue; if (typeof v === "object") { erreurs.push({ feuille: t.feuille, cellule: a, message: v.erreur }); continue; }
        variables.push([code, i, champ, v]);
      }
    }
    // tri stable par type d'EDI puis numéro de ligne
    variables.forEach((x, i) => x.push(i));
    variables.sort((x, y) => { const a = cleExcel(x[0]), b = cleExcel(y[0]); return a < b ? -1 : a > b ? 1 : (x[1] - y[1]) || (x[4] - y[4]); });
    variables.forEach(x => x.pop());
    for (const [code, ligne, champ, feuille, a] of modele.fixes) {
      const v = DGI.valeurXML(cl.valeur(feuille, a), champ, estDate(feuille, a));
      if (v === null) continue; if (typeof v === "object") { erreurs.push({ feuille, cellule: a, message: v.erreur }); continue; }
      fixes.push([code, ligne, champ, v]);
    }
    return { variables, fixes, erreurs };
  };

  const blocs = (lignes, avecL) => {
    let x = "", type = null, ligne = null, ouvert = false;
    for (const [t, l, champ, v] of lignes) {
      if (t !== type) { if (ouvert) x += "</line>"; if (type !== null) x += "</data></tab>"; type = t; ligne = null; ouvert = false; x += "<tab><idEdiType>" + xmlEsc(t) + "</idEdiType><data>"; }
      if (String(l) !== String(ligne)) { if (ouvert) x += "</line>"; ligne = l; ouvert = true; x += "<line>" + (avecL ? "<l>" + xmlEsc(l) + "</l>" : ""); }
      x += "<k><id>" + xmlEsc(champ) + "</id><o>" + xmlEsc(String(v).replace(/,/g, ".")) + "</o></k>";
    }
    if (ouvert) x += "</line>"; if (type !== null) x += "</data></tab>";
    return x;
  };
  // texte du fichier XML ; ifu (13 chiffres) et exercice (AAAA) obligatoires
  DGI.xml = (modele, cl, ifu, exercice) => {
    const c = DGI.champs(modele, cl);
    const infos = "<infos><rContribuable>" + xmlEsc(ifu) + "</rContribuable><idImpotNature>" + xmlEsc(modele.typeLiasse) + "</idImpotNature><idExercice>" + xmlEsc(exercice) + "</idExercice></infos>";
    const texteXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<EDI>' + infos + "<tabs>" + blocs(c.variables, false) + blocs(c.fixes, true) + "</tabs></EDI>\r\n";
    return { texte: texteXml, champs: c };
  };
  DGI.nomXml = (modele, ifu, d) => { d = d || new Date(); const p = n => String(n).padStart(2, "0"); return "NO-" + String(modele.typeLiasse).replace(/ /g, "") + "-" + String(ifu).replace(/ /g, "") + "-" + p(d.getDate()) + p(d.getMonth() + 1) + d.getFullYear() + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + ".xml"; };

  // ======================================================================================
  // Classeur .xlsm : le fichier d'origine de la DGI, cellules de saisie remplies, valeurs des formules à jour
  // ======================================================================================
  const b64 = s => { if (typeof atob === "function") { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } return new Uint8Array(Buffer.from(s, "base64")); };
  const inflate = async (u8) => {
    if (DGI.inflate) return DGI.inflate(u8);
    if (typeof DecompressionStream === "undefined") throw new Error("Ce navigateur ne sait pas décompresser le modèle DGI : mettez-le à jour.");
    const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate-raw")); return new Uint8Array(await new Response(s).arrayBuffer());
  };
  // lecture d'un zip (répertoire central)
  DGI.dezipper = async (u8) => {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("Modèle DGI : archive illisible");
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const dec = new TextDecoder(); const out = [];
    for (let i = 0; i < n; i++) {
      const meth = dv.getUint16(p + 10, true), taille = dv.getUint32(p + 20, true), ln = dv.getUint16(p + 28, true), lx = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const nom = dec.decode(u8.subarray(p + 46, p + 46 + ln)); p += 46 + ln + lx + lc;
      const d0 = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true); const brut = u8.subarray(d0, d0 + taille);
      out.push({ nom, donnees: meth === 8 ? await inflate(brut) : meth === 0 ? brut.slice() : (() => { throw new Error("Compression non gérée : " + nom); })() });
    }
    return out;
  };
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  // modifie les cellules d'une feuille ; m : { "B5": { v, formule } }
  DGI.patchFeuille = (xml, m) => {
    const fait = new Set();
    const contenu = (a, attrs, interieur, e) => {
      let at = attrs.replace(/\s+t="[^"]*"/, "");
      const f = e.formule ? ((interieur || "").match(/<f\b[^>]*\/>|<f\b[^>]*>[\s\S]*?<\/f>/) || [""])[0] : "";
      const v = e.v;
      if (v === null || v === undefined || v === "") { if (e.formule) return "<c" + at + ' t="str">' + f + "<v></v></c>"; return "<c" + at + "/>"; }
      if (typeof v === "number") return "<c" + at + ">" + f + "<v>" + (Number.isFinite(v) ? nombreTexte(Math.round(v * 1e6) / 1e6) : 0) + "</v></c>";
      if (typeof v === "boolean") return "<c" + at + ' t="b">' + f + "<v>" + (v ? 1 : 0) + "</v></c>";
      if (estErr(v)) return "<c" + at + ' t="e">' + f + "<v>" + v.err + "</v></c>";
      if (e.formule) return "<c" + at + ' t="str">' + f + "<v>" + esc(v) + "</v></c>";
      return "<c" + at + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + "</t></is></c>";
    };
    xml = xml.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (tout, attrs, interieur) => {
      const r = (/\br="([A-Z]+\d+)"/.exec(attrs) || [])[1]; if (!r || !(r in m)) return tout;
      fait.add(r); return contenu(r, attrs, interieur, m[r]);
    });
    // cellules absentes du fichier : insertion dans la ligne (ou création de la ligne), dans l'ordre des colonnes
    const manquantes = Object.keys(m).filter(a => !fait.has(a) && !m[a].formule && !(m[a].v === null || m[a].v === undefined || m[a].v === ""));
    const parLigne = {}; for (const a of manquantes) { const d = decoupe(a); (parLigne[d.r] = parLigne[d.r] || []).push(a); }
    for (const r of Object.keys(parLigne).map(Number).sort((a, b) => a - b)) {
      const cellules = parLigne[r].sort((a, b) => decoupe(a).c - decoupe(b).c).map(a => contenu(a, ' r="' + a + '"', "", m[a]));
      const re = new RegExp('<row\\b[^>]*\\br="' + r + '"[^>]*?(?:/>|>([\\s\\S]*?)</row>)');
      const x = re.exec(xml);
      if (x) {
        const ouverture = x[0].replace(/\/>$/, ">").match(/^<row\b[^>]*>/)[0]; let corps = x[1] || "";
        for (const cel of cellules) {
          const c = decoupe(/r="([A-Z]+\d+)"/.exec(cel)[1]).c; let pos = corps.length; const reC = /<c\b[^>]*\br="([A-Z]+)\d+"/g; let y;
          while ((y = reC.exec(corps))) if (colN(y[1]) > c) { pos = y.index; break; }
          corps = corps.slice(0, pos) + cel + corps.slice(pos);
        }
        xml = xml.slice(0, x.index) + ouverture.replace(/\s+spans="[^"]*"/, "") + corps + "</row>" + xml.slice(x.index + x[0].length);
      } else {
        const nouvelle = '<row r="' + r + '">' + cellules.join("") + "</row>";
        let pos = -1; const reR = /<row\b[^>]*\br="(\d+)"/g; let y;
        while ((y = reR.exec(xml))) if (+y[1] > r) { pos = y.index; break; }
        if (pos < 0) { xml = xml.replace(/<sheetData\s*\/>/, "<sheetData></sheetData>"); pos = xml.indexOf("</sheetData>"); }
        xml = xml.slice(0, pos) + nouvelle + xml.slice(pos);
      }
    }
    return xml;
  };

  // ======================================================================================
  // Ajout de lignes dans un tableau variable (reprise de la macro AjouterLigne de la DGI)
  // ======================================================================================
  // tableaux dont la dernière ligne est une ligne fixe (« Divers », « Non ventilé », capital non appelé) : on insère avant elle
  DGI.LIGNE_FIXE_FIN = new Set(["NO_NOTE13B", "NO_FR2B", "NO_NOTE32", "NO_NOTE33"]);
  const unesc = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const escF = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const REF = /(?:(?:'((?:[^']|'')+)'|([A-Za-z_][\w.]*))(!))?(\$?)([A-Z]{1,3})(\$?)(\d+)(?::(\$?)([A-Z]{1,3})(\$?)(\d+))?(?![\w(!])/g;
  // applique f(feuilleCible, ligne, absolu) aux références d'une formule (hors chaînes) ; « ici » = feuille de la formule
  const transformeRefs = (formule, ici, f) => formule.split(/("(?:[^"]|"")*")/).map((morceau, i) => i % 2 ? morceau : morceau.replace(REF, (tout, q, n, ex, d1, c1, d2, r1, d3, c2, d4, r2, pos, chaine) => {
    const prev = pos > 0 ? chaine[pos - 1] : ""; if (!ex && /[A-Za-z0-9_.$'!]/.test(prev)) return tout;
    const feuille = ex ? (q ? q.replace(/''/g, "'") : n) : ici;
    const pre = ex ? (q ? "'" + q + "'!" : n + "!") : "";
    const a = d1 + c1 + d2 + f(feuille, +r1, !!d2);
    return pre + a + (c2 ? ":" + d3 + c2 + d4 + f(feuille, +r2, !!d4) : "");
  })).join("");
  DGI.transformeRefs = transformeRefs;
  const decaleFormule = (formule, ici, cible, R, k) => transformeRefs(formule, ici, (f, r) => f === cible && r >= R ? r + k : r);
  // recopie d'une formule de la ligne T vers la ligne T + delta (références relatives seulement)
  const recopieFormule = (formule, ici, delta) => transformeRefs(formule, ici, (f, r, abs) => abs ? r : r + delta);
  const decaleSqref = (sq, R, k, T) => sq.split(/\s+/).filter(Boolean).map(p => {
    const [a, b] = p.split(":"); const x = decoupe(a), y = decoupe(b || a); if (!x || !y) return p;
    let r1 = x.r, r2 = y.r;
    if (r1 >= R) { r1 += k; r2 += k; } else if (r2 >= R) r2 += k; else if (T && r2 === T && r1 <= T) r2 += k; // la ligne copiée garde ses validations
    return adr(x.c, r1) + (b || r2 !== r1 ? ":" + adr(y.c, r2) : "");
  }).join(" ");

  // modèle : copie profonde des parties modifiées par les insertions
  DGI.copieModele = (m) => Object.assign({}, m, { formules: Object.assign({}, m.formules), valeurs: Object.assign({}, m.valeurs), formats: Object.assign({}, m.formats), fixes: m.fixes.map(x => x.slice()), tableaux: JSON.parse(JSON.stringify(m.tableaux)) });

  // insère k lignes dans la feuille « feuille » avant la ligne R, en recopiant la ligne T (formats, formules) ;
  // xml (facultatif) : { chemin: texte } des fichiers du classeur, modifiés sur place
  DGI.insererLignes = (m, feuille, R, k, T, xml) => {
    if (k <= 0) return;
    const decK = (cle, f) => { const i = cle.lastIndexOf("!"); const fe = cle.slice(0, i), a = decoupe(cle.slice(i + 1)); return fe === f && a.r >= R ? fe + "!" + adr(a.c, a.r + k) : cle; };
    // formules du modèle : clés et références
    const nf = {};
    for (const c in m.formules) { const i = c.lastIndexOf("!"); nf[decK(c, feuille)] = decaleFormule(m.formules[c], c.slice(0, i), feuille, R, k); }
    // nouvelles lignes : formules de la ligne T recopiées
    for (const c in m.formules) { const i = c.lastIndexOf("!"); const a = decoupe(c.slice(i + 1)); if (c.slice(0, i) !== feuille || a.r !== T) continue;
      for (let j = 0; j < k; j++) nf[feuille + "!" + adr(a.c, R + j)] = recopieFormule(decaleFormule(m.formules[c], feuille, feuille, R, k), feuille, R + j - T); }
    m.formules = nf;
    const nv = {}; for (const c in m.valeurs) nv[decK(c, feuille)] = m.valeurs[c]; m.valeurs = nv;
    const nfm = {}; for (const c in m.formats) { nfm[decK(c, feuille)] = m.formats[c]; const i = c.lastIndexOf("!"); const a = decoupe(c.slice(i + 1)); if (c.slice(0, i) === feuille && a.r === T) for (let j = 0; j < k; j++) nfm[feuille + "!" + adr(a.c, R + j)] = m.formats[c]; } m.formats = nfm;
    for (const x of m.fixes) if (x[3] === feuille) { const a = decoupe(x[4]); if (a.r >= R) x[4] = adr(a.c, a.r + k); }
    for (const code in m.tableaux) { const t = m.tableaux[code]; if (t.feuille !== feuille) continue; for (const b of ["debut", "fin"]) { const a = t[b] && decoupe(t[b]); if (a && a.r >= R) t[b] = adr(a.c, a.r + k); } }
    if (!xml) return;
    // ----- fichiers du classeur -----
    const chemin = m.feuilles[feuille]; const nomFeuille = {}; for (const f in m.feuilles) nomFeuille[m.feuilles[f]] = f;
    for (const p in xml) {
      if (!nomFeuille[p]) continue; const ici = nomFeuille[p];
      xml[p] = xml[p].replace(/<f\b([^>]*?)(\/>|>([\s\S]*?)<\/f>)/g, (t, at, fin, txt) => {
        if (fin === "/>") return ici === feuille ? t.replace(/\bref="([^"]+)"/, (x, rf) => 'ref="' + decaleSqref(rf, R, k) + '"') : t;
        const nt = escF(decaleFormule(unesc(txt), ici, feuille, R, k));
        const nat = ici === feuille ? at.replace(/\bref="([^"]+)"/, (x, rf) => 'ref="' + decaleSqref(rf, R, k) + '"') : at;
        return "<f" + nat + ">" + nt + "</f>";
      });
    }
    let x = xml[chemin];
    // lignes et cellules en dessous
    x = x.replace(/<row\b([^>]*?)\br="(\d+)"/g, (t, a, r) => +r >= R ? "<row" + a + 'r="' + (+r + k) + '"' : t);
    x = x.replace(/<c\b([^>]*?)\br="([A-Z]+)(\d+)"/g, (t, a, c, r) => +r >= R ? "<c" + a + 'r="' + c + (+r + k) + '"' : t);
    // recopie de la ligne T (styles, hauteur, formules) sans les valeurs saisies
    const mT = new RegExp('<row\\b[^>]*\\br="' + T + '"[^>]*?(?:/>|>([\\s\\S]*?)</row>)').exec(x);
    if (mT) {
      const ouv = mT[0].match(/^<row\b[^>]*?\/?>/)[0].replace(/\/>$/, ">").replace(/\s+spans="[^"]*"/, "");
      let nouvelles = "";
      for (let j = 0; j < k; j++) {
        const r = R + j;
        const cellules = (mT[1] || "").replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (t, a, inner) => {
          const col = /\br="([A-Z]+)\d+"/.exec(a)[1]; const s = (/\bs="(\d+)"/.exec(a) || [])[1];
          const f = m.formules[feuille + "!" + col + r];
          return '<c r="' + col + r + '"' + (s ? ' s="' + s + '"' : "") + (f ? "><f>" + escF(f) + "</f></c>" : "/>");
        });
        nouvelles += ouv.replace(/\br="\d+"/, 'r="' + r + '"') + cellules + "</row>";
      }
      const pos = x.indexOf(mT[0]) + mT[0].length; x = x.slice(0, pos) + nouvelles + x.slice(pos);
    }
    // fusions : décalées, et celles de la ligne T recopiées
    x = x.replace(/<mergeCell ref="([^"]+)"\s*\/>/g, (t, rf) => { const [a, b] = rf.split(":"); const p = decoupe(a), q = decoupe(b || a);
      let out = '<mergeCell ref="' + decaleSqref(rf, R, k) + '"/>';
      if (p.r === T && q.r === T) for (let j = 0; j < k; j++) out += '<mergeCell ref="' + adr(p.c, R + j) + ":" + adr(q.c, R + j) + '"/>';
      return out; });
    x = x.replace(/<mergeCells count="\d+"/, () => '<mergeCells count="' + (x.match(/<mergeCell ref=/g) || []).length + '"');
    // validations et mises en forme conditionnelles
    x = x.replace(/\bsqref="([^"]+)"/g, (t, sq) => 'sqref="' + decaleSqref(sq, R, k, T) + '"');
    x = x.replace(/<xm:sqref>([^<]+)<\/xm:sqref>/g, (t, sq) => "<xm:sqref>" + decaleSqref(sq, R, k, T) + "</xm:sqref>");
    x = x.replace(/<dimension ref="([^"]+)"/, (t, rf) => '<dimension ref="' + decaleSqref(rf, R, k) + '"');
    xml[chemin] = x;
    // dessins (boutons) : ancrages sous la ligne d'insertion
    const rels = xml[chemin.replace("worksheets/", "worksheets/_rels/") + ".rels"] || "";
    for (const cible of (rels.match(/Target="[^"]*drawings\/[^"]+"/g) || [])) {
      const p = "xl/drawings/" + cible.match(/drawings\/([^"]+)"/)[1]; if (!xml[p]) continue;
      xml[p] = xml[p].replace(/<xdr:row>(\d+)<\/xdr:row>/g, (t, r) => +r >= R - 1 ? "<xdr:row>" + (+r + k) + "</xdr:row>" : t)
        .replace(/<x:Anchor>([^<]*)<\/x:Anchor>/g, (t, a) => { const v = a.split(",").map(s => s.trim()); [2, 6].forEach(i => { if (+v[i] >= R - 1) v[i] = String(+v[i] + k); }); return "<x:Anchor>" + v.join(", ") + "</x:Anchor>"; });
    }
    // zones d'impression
    if (xml["xl/workbook.xml"]) xml["xl/workbook.xml"] = xml["xl/workbook.xml"].replace(/(<definedName\b[^>]*>)([^<]*)(<\/definedName>)/g, (t, a, txt, b) => a + escF(decaleFormule(unesc(txt), "", feuille, R, k)) + b);
  };

  // tableaux variables : lignes nécessaires -> insertions (de bas en haut) ; lignes : { code: nombre de lignes voulues }
  DGI.agrandir = (m, lignes, xml) => {
    const ops = [];
    for (const code in lignes) {
      const t = m.tableaux[code]; if (!t) continue; const d = decoupe(t.debut), f = decoupe(t.fin);
      const fixe = DGI.LIGNE_FIXE_FIN.has(code); const capacite = f.r - d.r + 1 - (fixe ? 1 : 0); const k = lignes[code] - capacite;
      if (k > 0) ops.push({ code, feuille: t.feuille, R: fixe ? f.r : f.r + 1, T: fixe ? f.r - 1 : f.r, k, ajout: !fixe });
    }
    ops.sort((a, b) => b.R - a.R);
    for (const o of ops) {
      DGI.insererLignes(m, o.feuille, o.R, o.k, o.T, xml);
      if (o.ajout) { // la dernière cellule du tableau : comme la macro, on met à jour la formule de l'onglet « tableaux »
        const t = m.tableaux[o.code]; const fin = decoupe(t.fin); t.fin = adr(fin.c, fin.r + o.k);
        const p = xml && m.feuilles["tableaux"]; if (p && xml[p] && t.ligne) {
          const q = "'" + o.feuille.replace(/'/g, "''") + "'!" + t.fin; const cel = '<c r="F' + t.ligne + '"';
          xml[p] = xml[p].replace(new RegExp(cel + '[^>]*?(?:/>|>[\\s\\S]*?</c>)'), (tout) => { const s = (/\bs="(\d+)"/.exec(tout) || [])[1]; return cel + (s ? ' s="' + s + '"' : "") + ' t="str"><f>' + escF("ADDRESS(ROW(" + q + "),COLUMN(" + q + "),4)") + "</f><v>" + t.fin + "</v></c>"; });
        }
      }
    }
    return ops;
  };

  // saisies : { "FEUILLE!A1": valeur } ; ident : { ifu, exercice } (onglet « Export XML » pour la macro de la DGI)
  // lignes : { code tableau variable: nombre de lignes } (agrandit les tableaux avant de remplir)
  DGI.classeur = async (modele, saisies, ident, lignes) => {
    const fichiers = await DGI.dezipper(b64(modele.fichier));
    const dec = new TextDecoder(), enc = new TextEncoder();
    if (lignes && Object.keys(lignes).length) {
      const xml = {}; for (const fi of fichiers) if (/\.(xml|vml|rels)$/.test(fi.nom)) xml[fi.nom] = dec.decode(fi.donnees);
      modele = DGI.copieModele(modele); DGI.agrandir(modele, lignes, xml);
      for (const fi of fichiers) if (fi.nom in xml) fi.donnees = enc.encode(xml[fi.nom]);
    }
    const tout = Object.assign({}, saisies);
    if (ident) { if (ident.ifu) tout["Export XML!G11"] = String(ident.ifu); if (ident.exercice) tout["Export XML!G12"] = +ident.exercice || String(ident.exercice); }
    const cl = DGI.Classeur(modele, tout);
    const parFeuille = {};
    for (const k in tout) { const i = k.lastIndexOf("!"); const f = k.slice(0, i), a = k.slice(i + 1); (parFeuille[f] = parFeuille[f] || {})[a] = { v: tout[k] }; }
    for (const k in modele.formules) { const i = k.lastIndexOf("!"); const f = k.slice(0, i), a = k.slice(i + 1); (parFeuille[f] = parFeuille[f] || {})[a] = { v: cl.valeur(f, a), formule: true }; }
    const chemin = {}; for (const f in modele.feuilles) chemin[modele.feuilles[f]] = f;
    for (const fi of fichiers) {
      const f = chemin[fi.nom];
      if (f && parFeuille[f]) fi.donnees = enc.encode(DGI.patchFeuille(dec.decode(fi.donnees), parFeuille[f]));
      else if (fi.nom === "docProps/core.xml") { // propriétés du fichier : produit par NexaCompta, à la date du jour
        const iso = new Date().toISOString().replace(/\.\d+Z$/, "Z");
        fi.donnees = enc.encode(dec.decode(fi.donnees).replace(/<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/, "<cp:lastModifiedBy>NexaCompta</cp:lastModifiedBy>").replace(/(<dcterms:modified[^>]*>)[^<]*(<\/dcterms:modified>)/, "$1" + iso + "$2"));
      }
      else if (fi.nom === "xl/workbook.xml") { // Excel recalcule tout à l'ouverture
        let x = dec.decode(fi.donnees);
        x = /<calcPr\b/.test(x) ? x.replace(/<calcPr\b([^>]*?)\/>/, (t, a) => "<calcPr" + a.replace(/\s+fullCalcOnLoad="[^"]*"/, "") + ' fullCalcOnLoad="1"/>') : x.replace("</workbook>", '<calcPr fullCalcOnLoad="1"/></workbook>');
        fi.donnees = enc.encode(x);
      }
    }
    const blob = await root.ZIP.creer(fichiers.map(f => ({ nom: f.nom, donnees: f.donnees })));
    return new Blob([blob], { type: "application/vnd.ms-excel.sheet.macroEnabled.12" });
  };

  root.DGI = DGI;
  if (typeof module !== "undefined") module.exports = DGI;
})(typeof window !== "undefined" ? window : globalThis);

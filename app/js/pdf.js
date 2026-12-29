/* NexaCompta — génération de PDF sans dépendance (hors ligne) pour l'envoi des documents par e-mail ou WhatsApp.
   Polices standard Helvetica (accents français via WinAnsiEncoding), A4 portrait, texte, traits, rectangles, tableaux.
   const doc = PDF.nouveau(); doc.texte(x, y, "…", { taille, gras, align, couleur }); doc.trait(...); doc.page(); doc.blob() */
(function (root) {
  "use strict";
  const W0 = 595.28, H0 = 841.89; const W = W0, H = H0;
  // largeurs Helvetica / Helvetica-Bold (1/1000 em) pour les caractères 32..126 ; accents ≈ lettre de base
  const LW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const BW = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  // Unicode → WinAnsi (cp1252) pour les caractères hors ASCII courants
  const CP = { "€": 128, "‚": 130, "„": 132, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "™": 153, "œ": 156, "Œ": 140, "Ÿ": 159, "\u202f": 32, "\u00a0": 32 };
  const base = c => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const enc = s => { let o = ""; for (const ch of String(s == null ? "" : s)) { const k = ch.charCodeAt(0); if (CP[ch] != null) o += String.fromCharCode(CP[ch]); else if (k < 256) o += ch; else o += base(ch).replace(/[^\x20-\x7e]/g, "?"); } return o; };
  const esc = s => enc(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)").replace(/[\r\n]/g, " ");
  const largeur = (s, taille, gras) => { const T = gras ? BW : LW; let w = 0; for (const ch of enc(s)) { const k = ch.charCodeAt(0); w += k >= 32 && k <= 126 ? T[k - 32] : (k >= 192 ? T[base(String.fromCharCode(k)).charCodeAt(0) - 32] || 556 : 556); } return w * taille / 1000; };
  const rgb = c => { if (!c) return "0 0 0"; const m = String(c).replace("#", ""); const v = m.length === 3 ? m.split("").map(x => x + x) : [m.slice(0, 2), m.slice(2, 4), m.slice(4, 6)]; return v.map(x => (parseInt(x, 16) / 255).toFixed(3)).join(" "); };
  const n = x => (Math.round(x * 100) / 100).toString();

  const nouveau = (opt = {}) => {
    const W = opt.paysage ? H0 : W0, H = opt.paysage ? W0 : H0; // A4 portrait ou paysage
    const pages = [[]]; let p = pages[0];
    const D = {
      W, H, marge: 42,
      page: () => { p = []; pages.push(p); return D; },
      nbPages: () => pages.length,
      // y mesuré depuis le haut de la page
      texte: (x, y, s, o = {}) => { const t = o.taille || 10, g = !!o.gras; let xx = x; const w = largeur(s, t, g); if (o.align === "droite") xx = x - w; else if (o.align === "centre") xx = x - w / 2;
        p.push(`BT /${g ? "F2" : "F1"} ${n(t)} Tf ${rgb(o.couleur)} rg ${n(xx)} ${n(H - y)} Td (${esc(s)}) Tj ET`); return w; },
      trait: (x1, y1, x2, y2, o = {}) => { p.push(`${rgb(o.couleur || "#cfd6de")} RG ${n(o.epaisseur || 0.6)} w ${n(x1)} ${n(H - y1)} m ${n(x2)} ${n(H - y2)} l S`); },
      rect: (x, y, w, h, o = {}) => { p.push(`${rgb(o.fond || "#f2f5f8")} rg ${n(x)} ${n(H - y - h)} ${n(w)} ${n(h)} re f`); },
      largeur,
      // coupe un texte en lignes tenant dans une largeur
      couper: (s, w, taille, gras) => { const out = []; for (const para of String(s || "").split(/\n/)) { let cur = ""; for (const mot of para.split(/\s+/)) { const t = cur ? cur + " " + mot : mot; if (largeur(t, taille, gras) <= w || !cur) cur = t; else { out.push(cur); cur = mot; } } out.push(cur); } return out; },
      blob: () => {
        const objs = []; const add = s => { objs.push(s); return objs.length; };
        const cat = add(null), pagesId = add(null), f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"), f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
        const kids = [];
        for (const pg of pages) { const flux = pg.join("\n"); const c = add(`<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`); kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`)); }
        objs[cat - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`; objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
        let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"; const xref = [];
        objs.forEach((o, i) => { xref.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
        const xs = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + xref.map(x => String(x).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R >>\nstartxref\n${xs}\n%%EOF`;
        const u8 = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i) & 255;
        return new Blob([u8], { type: "application/pdf" });
      },
    };
    return D;
  };

  // document commercial standard : en-tête société, bloc tiers, tableau, totaux, notes, pied de page
  const document_ = (o) => {
    const d = nouveau(); const M = d.marge, R = W - M; let y = 50;
    if (o.filigrane) d.texte(W / 2, H / 2, o.filigrane, { taille: 90, gras: true, couleur: "#eef1f5", align: "centre" }); // dessiné en premier : sous le texte
    const pied = () => { d.trait(M, H - 46, R, H - 46); d.texte(M, H - 32, o.pied || "", { taille: 7.5, couleur: "#6b7480" }); d.texte(R, H - 32, "Page " + d.nbPages(), { taille: 7.5, couleur: "#6b7480", align: "droite" }); };
    // en-tête
    d.texte(M, y, o.societe || "", { taille: 15, gras: true, couleur: "#0f2a4a" }); y += 15;
    for (const l of (o.societeLignes || []).filter(Boolean)) { d.texte(M, y, l, { taille: 8.5, couleur: "#4a5561" }); y += 11; }
    d.texte(R, 52, o.titre || "", { taille: 17, gras: true, align: "droite", couleur: "#0f8f8a" });
    let yr = 70; for (const l of (o.infos || [])) { d.texte(R - 110, yr, l[0], { taille: 9, couleur: "#4a5561", align: "droite" }); d.texte(R, yr, l[1], { taille: 9, gras: true, align: "droite" }); yr += 13; }
    y = Math.max(y, yr) + 14;
    if (o.tiers) { const L = o.tiers.lignes.filter(Boolean); const h = 22 + L.length * 12; d.rect(W / 2, y, R - W / 2, h); d.texte(W / 2 + 10, y + 15, o.tiers.titre, { taille: 8, couleur: "#6b7480" }); let yy = y + 28; L.forEach((l, i) => { d.texte(W / 2 + 10, yy, l, { taille: i ? 9 : 10.5, gras: !i }); yy += 12; }); y += h + 18; }
    if (o.objet) { d.texte(M, y, o.objet, { taille: 9.5 }); y += 18; }
    // tableau
    const cols = o.colonnes; const tw = R - M; const ws = cols.map(c => c.l * tw);
    const enTete = () => { d.rect(M, y - 12, tw, 20, { fond: "#0f2a4a" }); let x = M; cols.forEach((c, i) => { d.texte(c.d ? x + ws[i] - 5 : x + 5, y + 1, c.t, { taille: 8.5, gras: true, couleur: "#ffffff", align: c.d ? "droite" : undefined }); x += ws[i]; }); y += 18; };
    enTete();
    for (const r of o.lignes) {
      const cell0 = d.couper(r[0], ws[0] - 10, 9); const h = Math.max(1, cell0.length) * 11 + 6;
      if (y + h > H - 160) { pied(); d.page(); y = 60; enTete(); }
      let x = M; cols.forEach((c, i) => { if (i === 0) cell0.forEach((t, k) => d.texte(x + 5, y + 2 + k * 11, t, { taille: 9 })); else d.texte(c.d ? x + ws[i] - 5 : x + 5, y + 2, r[i], { taille: 9, align: c.d ? "droite" : undefined }); x += ws[i]; });
      y += h; d.trait(M, y - 8, R, y - 8, { couleur: "#e3e8ee" });
    }
    // totaux
    y += 6; if (y > H - 150) { pied(); d.page(); y = 60; }
    for (const t of o.totaux || []) { if (t[2]) d.rect(R - 230, y - 12, 230, 20, { fond: "#e8effc" }); d.texte(R - 220, y + 1, t[0], { taille: t[2] ? 10.5 : 9.5, gras: !!t[2] }); d.texte(R - 8, y + 1, t[1], { taille: t[2] ? 10.5 : 9.5, gras: !!t[2], align: "droite" }); y += t[2] ? 22 : 15; }
    if (o.mention) { y += 6; for (const l of d.couper(o.mention, tw, 9)) { d.texte(M, y, l, { taille: 9, couleur: "#4a5561" }); y += 12; } }
    // facture normalisée : récapitulatif de l'e-MCF, QR code et éléments de sécurité de la DGI
    if (o.securite) { const S = o.securite; const Q = S.qr || []; const tq = Q.length ? Math.min(110, Q.length * 3) : 0; const hb = Math.max(tq + 20, 22 + (S.lignes || []).length * 13);
      if (S.recap && S.recap.length) { y += 8; if (y > H - 80 - S.recap.length * 14) { pied(); d.page(); y = 60; } d.texte(R - 300, y, "Récapitulatif de la facture normalisée", { taille: 9, gras: true }); y += 14;
        for (const r of S.recap) { d.texte(R - 300, y, r[0], { taille: 9, gras: !!r[2] }); d.texte(R - 8, y, r[1], { taille: 9, gras: !!r[2], align: "droite" }); y += 13; } }
      y += 10; if (y + hb > H - 50) { pied(); d.page(); y = 60; }
      d.rect(M, y, tw, hb, { fond: "#f5f7fa" });
      if (tq) { const m = tq / Q.length; for (let i = 0; i < Q.length; i++) for (let j = 0; j < Q.length; j++) if (Q[i][j]) d.rect(M + 10 + j * m, y + 10 + i * m, m + 0.05, m + 0.05, { fond: "#000000" }); }
      let yy = y + 18; for (const [k, l] of (S.lignes || []).entries()) { d.texte(M + 20 + tq, yy, l, { taille: k ? 9 : 10, gras: !k }); yy += 13; }
      y += hb + 6; }
    if (o.notes) { y += 10; for (const l of d.couper(o.notes, tw, 9)) { if (y > H - 70) { pied(); d.page(); y = 60; } d.texte(M, y, l, { taille: 9 }); y += 12; } }
    pied(); return d.blob();
  };

  // ---------- 3.30 : un état imprimable (le même HTML que l'impression) enregistré en vrai fichier PDF ----------
  // titres, paragraphes, tableaux (fusion de colonnes, en-tête répété à chaque page, lignes de total), portrait ou paysage
  const depuisHtml = (titre, corps, o = {}) => {
    const d = nouveau({ paysage: !!o.paysage }); const W = d.W, H = d.H, M = 36, R = W - M, tw = R - M; let y = 44;
    const BAS = H - 46; const CB = "#0f2442", CT = "#0f6f74", GR = "#4a5263";
    const pied = () => { d.trait(M, H - 30, R, H - 30, { couleur: "#cfd6de" }); d.texte(M, H - 19, o.pied || ("NexaCompta · " + titre), { taille: 7, couleur: GR }); d.texte(R, H - 19, "Page " + d.nbPages(), { taille: 7, couleur: GR, align: "droite" }); };
    const page = () => { pied(); d.page(); y = 40; if (o.filigrane) d.texte(W / 2, H / 2, o.filigrane, { taille: 90, gras: true, couleur: "#f6dcdc", align: "centre" }); };
    if (o.filigrane) d.texte(W / 2, H / 2, o.filigrane, { taille: 90, gras: true, couleur: "#f6dcdc", align: "centre" });
    // en-tête : société à gauche, titre de l'état à droite
    d.texte(M, y, o.societe || "", { taille: 13, gras: true, couleur: CB });
    d.texte(R, y, titre, { taille: 13, gras: true, couleur: CT, align: "droite" }); y += 13;
    for (const l of (o.societeLignes || []).filter(Boolean)) { d.texte(M, y, l, { taille: 7.5, couleur: GR }); y += 10; }
    if (o.sous) { d.texte(R, y - (o.societeLignes || []).filter(Boolean).length * 10, o.sous, { taille: 8, couleur: GR, align: "droite" }); }
    y += 4; d.trait(M, y, R, y, { couleur: CT, epaisseur: 1.4 }); y += 16;
    const txt = n => (n.textContent || "").replace(/\s+/g, " ").trim();
    const para = (s, t = 8.5, g = false, c) => { for (const l of d.couper(s, tw, t, g)) { if (y + t + 3 > BAS) page(); d.texte(M, y, l, { taille: t, gras: g, couleur: c }); y += t + 3.5; } };
    const nombre = s => /^[-+(]?[\d\s\u202f\u00a0.,]+%?\)?$/.test(s) && /\d/.test(s);
    const tableau = tb => {
      const lignes = [...tb.querySelectorAll("tr")].filter(r => r.closest("table") === tb);
      if (!lignes.length) return;
      const grille = lignes.map(r => [...r.children].filter(c => /^T[DH]$/.test(c.tagName)).map(c => ({ t: txt(c), n: Math.max(1, +c.getAttribute("colspan") || 1), th: c.tagName === "TH", al: /\br\b/.test(c.className) || (c.tagName === "TD" && nombre(txt(c))) ? "d" : /\bc\b/.test(c.className) ? "c" : "", g: c.tagName === "TH" || /\b(tot|bold)\b/.test(r.className) || /font-weight:\s*(700|bold)/.test(r.getAttribute("style") || "") || !!c.querySelector("b,strong") && txt(c) === txt(c.querySelector("b,strong")) })));
      const nc = Math.max(...grille.map(r => r.reduce((a, c) => a + c.n, 0)));
      const taille = nc > 9 ? 6.8 : nc > 6 ? 7.4 : 8.2;
      // largeur naturelle de chaque colonne (cellules simples), bornée, puis ramenée à la largeur de la page
      const nat = Array(nc).fill(24);
      for (const r of grille) { let i = 0; for (const c of r) { if (c.n === 1 && i < nc) nat[i] = Math.max(nat[i], Math.min(d.largeur(c.t, taille, c.g) + 8, tw * 0.45)); i += c.n; } }
      const k = tw / nat.reduce((a, b) => a + b, 0); const ws = nat.map(w => w * k);
      const entete = grille.filter((r, i) => r.length && r.every(c => c.th) && i < 3);
      const dessiner = (r, fond) => {
        const cells = []; let i = 0; for (const c of r) { const w = ws.slice(i, i + c.n).reduce((a, b) => a + b, 0); cells.push({ ...c, x: M + ws.slice(0, i).reduce((a, b) => a + b, 0), w, L: d.couper(c.t, w - 6, taille, c.g) }); i += c.n; }
        const h = Math.max(1, ...cells.map(c => c.L.length)) * (taille + 2.6) + 5;
        if (y + h > BAS) { page(); entete.forEach(e => dessiner(e, true)); }
        if (fond) d.rect(M, y, tw, h, { fond: "#e7eff1" }); else if (r.some(c => c.g) && !r.every(c => c.th)) d.rect(M, y, tw, h, { fond: "#f2f5f7" });
        for (const c of cells) c.L.forEach((l, j) => { const yy = y + taille + 1.5 + j * (taille + 2.6); const xx = c.al === "d" ? c.x + c.w - 3 : c.al === "c" ? c.x + c.w / 2 : c.x + 3; d.texte(xx, yy, l, { taille, gras: c.g, couleur: fond ? CB : undefined, align: c.al === "d" ? "droite" : c.al === "c" ? "centre" : undefined }); });
        y += h; d.trait(M, y, R, y, { couleur: "#e3e8ee", epaisseur: 0.4 });
      };
      for (const [i, r] of grille.entries()) { if (!r.length) continue; dessiner(r, entete.includes(r)); }
      y += 8;
    };
    const parcourir = n => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) { const t = c.textContent.replace(/\s+/g, " ").trim(); if (t) para(t); continue; }
        if (c.nodeType !== 1) continue; const tag = c.tagName;
        if (/^(STYLE|SCRIPT|SVG|IMG|BUTTON|INPUT|SELECT)$/.test(tag)) continue;
        if (tag === "TABLE") { tableau(c); continue; }
        if (/^H[1-4]$/.test(tag)) { const t = txt(c); if (!t) continue; const tt = { H1: 12.5, H2: 11, H3: 10, H4: 9.5 }[tag]; if (y + 40 > BAS) page(); y += 4; para(t, tt, true, CB); y += 2; continue; }
        if (tag === "BR") { y += 4; continue; }
        if (tag === "HR") { d.trait(M, y, R, y); y += 8; continue; }
        const blocs = c.querySelector("table,h1,h2,h3,h4,p,div,li,tr");
        if (blocs) { parcourir(c); if (/^(P|DIV|SECTION|UL|OL)$/.test(tag)) y += 2; continue; }
        const t = txt(c); if (!t) continue;
        const g = /^(B|STRONG)$/.test(tag) || /font-weight:\s*(700|bold)/.test(c.getAttribute("style") || "");
        para((tag === "LI" ? "• " : "") + t, /\b(mut|sm)\b/.test(c.className) || tag === "SMALL" ? 7.8 : 8.5, g, /\bmut\b/.test(c.className) ? GR : undefined); y += 2;
      }
    };
    const doc = new DOMParser().parseFromString(`<!doctype html><body>${corps}</body>`, "text/html");
    parcourir(doc.body);
    pied(); return d.blob();
  };

  root.PDF = { nouveau, document: document_, depuisHtml, largeur, W, H };
})(typeof window !== "undefined" ? window : globalThis);

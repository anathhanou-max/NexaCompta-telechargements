/* NexaCompta — générateur de QR code (norme ISO/IEC 18004, mode octets, correction M), sans bibliothèque externe.
   Sert au code QR des factures normalisées e-MECeF (DGI Bénin). QR.svg(texte, taille) renvoie une image SVG. */
(function () {
  const ECC_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  const BLK_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
  const rawModules = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
  const dataCodewords = v => Math.floor(rawModules(v) / 8) - ECC_M[v] * BLK_M[v];
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xFF; };
  const diviseur = deg => { const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1; for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = mul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; };
  const reste = (data, div) => { const r = div.map(() => 0); for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => r[i] ^= mul(c, f)); } return r; };
  const bit = (x, i) => ((x >>> i) & 1) !== 0;

  function encoder(texte) {
    const octets = Array.from(new TextEncoder().encode(String(texte)));
    let v = 1; for (; v <= 40; v++) { const cc = v < 10 ? 8 : 16; if (4 + cc + octets.length * 8 <= dataCodewords(v) * 8) break; }
    if (v > 40) throw new Error("Texte trop long pour un QR code.");
    // flux de bits : mode octets, longueur, données, terminaison, remplissage
    const bits = []; const ajouter = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    ajouter(4, 4); ajouter(octets.length, v < 10 ? 8 : 16); octets.forEach(b => ajouter(b, 8));
    const cap = dataCodewords(v) * 8; ajouter(0, Math.min(4, cap - bits.length)); ajouter(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) ajouter(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    // blocs et correction d'erreurs, entrelacement
    const nb = BLK_M[v], ecl = ECC_M[v], raw = Math.floor(rawModules(v) / 8), courts = nb - raw % nb, lc = Math.floor(raw / nb);
    const div = diviseur(ecl); const blocs = []; let k = 0;
    for (let i = 0; i < nb; i++) { const d = data.slice(k, k + lc - ecl + (i < courts ? 0 : 1)); k += d.length; const e = reste(d, div); if (i < courts) d.push(0); blocs.push(d.concat(e)); }
    const cw = []; for (let i = 0; i < blocs[0].length; i++) blocs.forEach((b, j) => { if (i !== lc - ecl || j >= courts) cw.push(b[i]); });
    // matrice
    const n = v * 4 + 17; const M = Array.from({ length: n }, () => new Array(n).fill(false)); const F = Array.from({ length: n }, () => new Array(n).fill(false));
    const fn = (x, y, d) => { M[y][x] = d; F[y][x] = true; };
    for (let i = 0; i < n; i++) { fn(6, i, i % 2 === 0); fn(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && x < n && y >= 0 && y < n) { const di = Math.max(Math.abs(dx), Math.abs(dy)); fn(x, y, di !== 2 && di !== 4); } }
    const pos = []; if (v > 1) { const na = Math.floor(v / 7) + 2; const step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2; pos.push(6); for (let p = n - 7; pos.length < na; p -= step) pos.splice(1, 0, p); }
    pos.forEach((a, i) => pos.forEach((b, j) => { if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fn(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const format = (masque) => { const d = (0 << 3) | masque; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((d << 10) | r) ^ 0x5412;
      for (let i = 0; i <= 5; i++) fn(8, i, bit(b, i)); fn(8, 7, bit(b, 6)); fn(8, 8, bit(b, 7)); fn(7, 8, bit(b, 8)); for (let i = 9; i < 15; i++) fn(14 - i, 8, bit(b, i));
      for (let i = 0; i < 8; i++) fn(n - 1 - i, 8, bit(b, i)); for (let i = 8; i < 15; i++) fn(8, n - 15 + i, bit(b, i)); fn(8, n - 8, true); };
    format(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, c = Math.floor(i / 3); fn(a, c, bit(b, i)); fn(c, a, bit(b, i)); } }
    let i = 0; for (let droite = n - 1; droite >= 1; droite -= 2) { if (droite === 6) droite = 5; for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) { const x = droite - j, haut = ((droite + 1) & 2) === 0, y = haut ? n - 1 - vert : vert; if (!F[y][x] && i < cw.length * 8) { M[y][x] = bit(cw[i >>> 3], 7 - (i & 7)); i++; } } }
    // masque : on garde celui de pénalité minimale
    const MASQ = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const appliquer = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && MASQ[m](x, y)) M[y][x] = !M[y][x]; };
    const penalite = () => { let p = 0, noirs = 0; const motif = (L) => { let q = 0; const s = L.map(b => b ? 1 : 0).join(""); for (const pat of ["10111010000", "00001011101"]) { let k2 = s.indexOf(pat); while (k2 >= 0) { q += 40; k2 = s.indexOf(pat, k2 + 1); } } return q; };
      for (let a = 0; a < n; a++) { for (const L of [M[a], M.map(r => r[a])]) { let run = 1; for (let b = 1; b < n; b++) { if (L[b] === L[b - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } p += motif(L); } }
      for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
      M.forEach(r => r.forEach(c => { if (c) noirs++; })); p += 10 * Math.max(0, Math.ceil(Math.abs(noirs * 20 - n * n * 10) / (n * n)) - 1); return p; };
    let meilleur = 0, min = Infinity;
    for (let m = 0; m < 8; m++) { appliquer(m); format(m); const p = penalite(); if (p < min) { min = p; meilleur = m; } appliquer(m); }
    appliquer(meilleur); format(meilleur);
    return M;
  }
  const QR = window.QR = {
    matrice: encoder,
    svg(texte, taille = 120, marge = 4) {
      const M = encoder(texte); const n = M.length + marge * 2; let d = "";
      M.forEach((r, y) => r.forEach((c, x) => { if (c) d += `M${x + marge},${y + marge}h1v1h-1z`; }));
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${taille}" height="${taille}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
    },
  };
  if (typeof module !== "undefined") module.exports = QR;
})();

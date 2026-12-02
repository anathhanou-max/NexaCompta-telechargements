/* NexaCompta — lecture de fichiers sans dépendance (hors ligne) pour l'import des relevés bancaires :
   Excel .xlsx / .xlsm, Excel 97-2003 .xls (BIFF8), OpenDocument .ods, HTML (« .xls » exportés par certaines banques),
   PDF texte (relevés générés par la banque ; un PDF scanné, sans texte, ne peut pas être lu), CSV et texte.
   LECTEURS.lire(ArrayBuffer, nom) -> Promise<{ type, rows: [[cellules]], texte?, pages? }> */
(function (root) {
  "use strict";
  const td = new TextDecoder("utf-8"), tl = new TextDecoder("latin1");
  const u16 = (b, o) => b[o] | (b[o + 1] << 8), u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  // décompression tolérante : conserve ce qui a été décompressé si le flux se termine par des octets parasites
  const inflate = async (u8, fmt) => { const rd = new Blob([u8]).stream().pipeThrough(new DecompressionStream(fmt)).getReader(); const parts = []; let n = 0;
    try { for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; } } catch (e) { if (!n) throw e; }
    const o = new Uint8Array(n); let p = 0; for (const x of parts) { o.set(x, p); p += x.length; } return o; };
  const inflateSouple = async (u8) => { try { return await inflate(u8, "deflate"); } catch (e) { try { return await inflate(u8, "deflate-raw"); } catch (e2) { return await inflate(u8.subarray(2), "deflate-raw"); } } };
  const xmlEnt = s => String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/g, "&");

  // ---------- ZIP (xlsx, ods) ----------
  const unzip = async (b) => {
    let e = b.length - 22; while (e >= 0 && u32(b, e) !== 0x06054b50) e--; if (e < 0) throw new Error("Archive illisible.");
    const n = u16(b, e + 10); let o = u32(b, e + 16); const out = {};
    for (let i = 0; i < n; i++) {
      const meth = u16(b, o + 10), cs = u32(b, o + 20), nl = u16(b, o + 28), xl = u16(b, o + 30), cl = u16(b, o + 32), lo = u32(b, o + 42);
      const nom = td.decode(b.subarray(o + 46, o + 46 + nl)); o += 46 + nl + xl + cl;
      const d0 = lo + 30 + u16(b, lo + 26) + u16(b, lo + 28); const data = b.subarray(d0, d0 + cs);
      out[nom] = { meth, data };
    }
    return { lire: async (nom) => { const f = out[nom]; if (!f) return null; return td.decode(f.meth === 8 ? await inflate(f.data, "deflate-raw") : f.data); }, noms: Object.keys(out) };
  };

  // ---------- Excel .xlsx ----------
  const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref); let n = 0; for (const c of m[1]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  const lireXlsx = async (b) => {
    const z = await unzip(b);
    const ss = []; const sst = await z.lire("xl/sharedStrings.xml");
    if (sst) for (const si of sst.split(/<si>|<si [^>]*>/).slice(1)) ss.push(xmlEnt([...si.split("</si>")[0].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => m[1]).join("")));
    // formats de date : styles dont le numFmt est une date
    const dates = new Set(); const sty = await z.lire("xl/styles.xml");
    if (sty) { const perso = {}; for (const m of sty.matchAll(/<numFmt numFmtId="(\d+)" formatCode="([^"]*)"/g)) perso[m[1]] = m[2];
      const xfs = (sty.split("<cellXfs")[1] || "").split("</cellXfs>")[0]; let i = 0;
      for (const m of xfs.matchAll(/<xf [^>]*numFmtId="(\d+)"/g)) { const id = +m[1]; if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (perso[id] && /[dy]/i.test(perso[id].replace(/\[[^\]]*\]|"[^"]*"/g, "")) && !/[h]/i.test(perso[id]))) dates.add(i); i++; } }
    const wb = await z.lire("xl/workbook.xml"); const rels = await z.lire("xl/_rels/workbook.xml.rels");
    const premier = (wb && rels) ? (() => { const rid = (/<sheet [^>]*r:id="([^"]+)"/.exec(wb) || [])[1]; const t = rid && new RegExp('Id="' + rid + '"[^>]*Target="([^"]+)"').exec(rels) || (rid && new RegExp('Target="([^"]+)"[^>]*Id="' + rid + '"').exec(rels)); return t ? "xl/" + t[1].replace(/^\/?xl\//, "") : null; })() : null;
    const xml = await z.lire(premier || "xl/worksheets/sheet1.xml"); if (!xml) throw new Error("Feuille Excel introuvable.");
    const rows = [];
    for (const rm of xml.matchAll(/<row([^>]*)>([\s\S]*?)<\/row>|<row([^>]*)\/>/g)) {
      const rn = +((/\br="(\d+)"/.exec(rm[1] || rm[3] || "") || [])[1] || rows.length + 1); while (rows.length < rn - 1 && rows.length < 100000) rows.push([]);
      if (rm[2] == null) { rows.push([]); continue; }
      const r = []; for (const cm of rm[2].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const at = cm[1], inner = cm[2] || ""; const ref = (/r="([A-Z]+\d+)"/.exec(at) || [])[1]; const t = (/t="(\w+)"/.exec(at) || [])[1]; const s = +((/s="(\d+)"/.exec(at) || [])[1] || 0);
        let v = (/<v>([\s\S]*?)<\/v>/.exec(inner) || [])[1]; if (t === "s") v = ss[+v]; else if (t === "inlineStr") v = xmlEnt([...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => m[1]).join("")); else if (t === "str" || t === "e") v = xmlEnt(v || ""); else if (v != null) { v = +v; if (dates.has(s) && v > 20000 && v < 80000) v = serialDate(v); }
        r[ref ? colIdx(ref) : r.length] = v == null ? "" : v;
      }
      rows.push(Array.from(r, x => x == null ? "" : x));
    }
    return rows;
  };
  const serialDate = n => { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000); return d.toISOString().slice(0, 10); };

  // ---------- OpenDocument .ods ----------
  const lireOds = async (b) => {
    const z = await unzip(b); const xml = await z.lire("content.xml"); if (!xml) throw new Error("Classeur OpenDocument illisible.");
    const table = (xml.split(/<table:table /)[1] || "").split("</table:table>")[0]; const rows = [];
    for (const rm of table.matchAll(/<table:table-row([^>]*)>([\s\S]*?)<\/table:table-row>/g)) {
      const rep = Math.min(+((/table:number-rows-repeated="(\d+)"/.exec(rm[1]) || [])[1] || 1), 5); const r = [];
      for (const cm of rm[2].matchAll(/<table:(?:covered-)?table-cell([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
        const at = cm[1]; const n = Math.min(+((/table:number-columns-repeated="(\d+)"/.exec(at) || [])[1] || 1), 50);
        let v = (/office:date-value="([\d-]+)/.exec(at) || [])[1] || (/office:value="([^"]+)"/.exec(at) || [])[1];
        if (v != null && /office:value-type="(float|currency|percentage)"/.test(at)) v = +v; else if (v == null) v = xmlEnt((cm[2] || "").replace(/<text:s[^>]*\/>/g, " ").replace(/<[^>]+>/g, ""));
        for (let i = 0; i < n; i++) r.push(v);
      }
      while (r.length && (r[r.length - 1] === "" || r[r.length - 1] == null)) r.pop();
      for (let i = 0; i < rep; i++) rows.push(r.slice());
    }
    return rows;
  };

  // ---------- Excel 97-2003 .xls (BIFF8 dans un conteneur OLE) ----------
  const lireXls = (b) => {
    const sec = 1 << u16(b, 30), mini = 1 << u16(b, 32), nFat = u32(b, 44), dir0 = u32(b, 48), miniCut = u32(b, 56), mfat0 = u32(b, 60), nDif = u32(b, 72), dif0 = u32(b, 68);
    const off = s => 512 + s * sec; const difs = []; for (let i = 0; i < 109; i++) difs.push(u32(b, 76 + i * 4));
    let d = dif0; for (let k = 0; k < nDif && d < 0xFFFFFFFA; k++) { for (let i = 0; i < sec / 4 - 1; i++) difs.push(u32(b, off(d) + i * 4)); d = u32(b, off(d) + sec - 4); }
    const fat = []; for (const s of difs.slice(0, nFat)) for (let i = 0; i < sec / 4; i++) fat.push(u32(b, off(s) + i * 4));
    const chaine = (s0) => { const out = []; let s = s0, g = 0; while (s < 0xFFFFFFFA && g++ < 1e6) { out.push(s); s = fat[s]; } return out; };
    const lireFlux = (s0, taille) => { const c = chaine(s0); const o = new Uint8Array(c.length * sec); c.forEach((s, i) => o.set(b.subarray(off(s), off(s) + sec), i * sec)); return taille != null ? o.subarray(0, taille) : o; };
    const dir = lireFlux(dir0); const entrees = [];
    for (let i = 0; i + 128 <= dir.length; i += 128) { const nl = u16(dir, i + 64); const nom = String.fromCharCode(...Array.from({ length: Math.max(0, nl / 2 - 1) }, (_, k) => u16(dir, i + k * 2))); entrees.push({ nom, type: dir[i + 66], start: u32(dir, i + 116), taille: u32(dir, i + 120) }); }
    const rootE = entrees[0]; const wbE = entrees.find(x => /^(Workbook|Book)$/i.test(x.nom)); if (!wbE) throw new Error("Classeur Excel 97-2003 illisible.");
    let w; if (wbE.taille < miniCut) { const ms = lireFlux(rootE.start); const mfat = []; chaine(mfat0).forEach(s => { for (let i = 0; i < sec / 4; i++) mfat.push(u32(b, off(s) + i * 4)); }); w = new Uint8Array(wbE.taille); let s = wbE.start, p = 0; while (s < 0xFFFFFFFA && p < wbE.taille) { w.set(ms.subarray(s * mini, s * mini + mini).subarray(0, Math.min(mini, wbE.taille - p)), p); p += mini; s = mfat[s]; } }
    else w = lireFlux(wbE.start, wbE.taille);
    // enregistrements BIFF8
    const sst = []; const cells = {}; const xfDate = new Set(); const fmtsDate = new Set([14, 15, 16, 17, 22]); const xfFmt = [];
    const recs = []; for (let p = 0; p + 4 <= w.length;) { const id = u16(w, p), len = u16(w, p + 2); recs.push({ id, data: w.subarray(p + 4, p + 4 + len) }); p += 4 + len; }
    const rk = v => { let n = v & 2 ? (v >> 2) : (() => { const bb = new ArrayBuffer(8), dv = new DataView(bb); dv.setUint32(4, v & 0xFFFFFFFC, true); return dv.getFloat64(0, true); })(); return v & 1 ? n / 100 : n; };
    const f64 = (d, o) => new DataView(d.buffer, d.byteOffset + o, 8).getFloat64(0, true);
    const lecteurSST = () => { // SST + CONTINUE
      let parts = []; let i = recs.findIndex(r => r.id === 0x00FC); if (i < 0) return; parts.push(recs[i].data); while (recs[i + 1] && recs[i + 1].id === 0x003C) parts.push(recs[++i].data);
      const n = u32(parts[0], 4); let pi = 0, p = 8, d = parts[0];
      const octet = () => { if (p >= d.length) { pi++; d = parts[pi]; p = 0; } return d[p++]; };
      for (let k = 0; k < n && d; k++) {
        if (p + 3 > d.length && d) { pi++; d = parts[pi]; p = 0; if (!d) break; }
        const cch = d[p] | (d[p + 1] << 8); p += 2; let fl = d[p++]; let rt = 0, sz = 0; if (fl & 8) { rt = d[p] | (d[p + 1] << 8); p += 2; } if (fl & 4) { sz = u32(d, p); p += 4; }
        let s = "", reste = cch, wide = fl & 1;
        while (reste > 0) { if (p >= d.length) { pi++; d = parts[pi]; p = 0; wide = d[p++] & 1; } const dispo = wide ? Math.floor((d.length - p) / 2) : d.length - p; const nb = Math.min(reste, dispo);
          for (let j = 0; j < nb; j++) { s += String.fromCharCode(wide ? (d[p] | (d[p + 1] << 8)) : d[p]); p += wide ? 2 : 1; } reste -= nb; }
        sst.push(s); let saut = rt * 4 + sz; while (saut > 0) { const x = Math.min(saut, d.length - p); p += x; saut -= x; if (saut > 0) { pi++; d = parts[pi]; p = 0; if (!d) break; } }
      }
    };
    lecteurSST();
    let premiereFeuille = true, dansFeuille = false;
    for (const r of recs) {
      const d = r.data;
      if (r.id === 0x041E) { const id = u16(d, 0); const cch = u16(d, 2), wide = d[4] & 1; let s = ""; for (let j = 0; j < cch; j++) s += String.fromCharCode(wide ? u16(d, 5 + j * 2) : d[5 + j]); if (/[dy]/i.test(s.replace(/\[[^\]]*\]|"[^"]*"/g, "")) && !/h/i.test(s)) fmtsDate.add(id); }
      else if (r.id === 0x00E0) xfFmt.push(u16(d, 2));
      else if (r.id === 0x0809) { const typ = u16(d, 2); if (typ === 0x10) { if (!premiereFeuille && dansFeuille) break; dansFeuille = true; premiereFeuille = false; } }
      if (!dansFeuille) continue;
      const set = (row, col, v, xf) => { if (typeof v === "number" && fmtsDate.has(xfFmt[xf]) && v > 20000 && v < 80000) v = serialDate(v); (cells[row] = cells[row] || [])[col] = v; };
      if (r.id === 0x00FD) set(u16(d, 0), u16(d, 2), sst[u32(d, 6)] ?? "", u16(d, 4));
      else if (r.id === 0x0203) set(u16(d, 0), u16(d, 2), f64(d, 6), u16(d, 4));
      else if (r.id === 0x027E) set(u16(d, 0), u16(d, 2), rk(u32(d, 6)), u16(d, 4));
      else if (r.id === 0x00BD) { const row = u16(d, 0), c0 = u16(d, 2); const n = (d.length - 6) / 6; for (let k = 0; k < n; k++) set(row, c0 + k, rk(u32(d, 4 + k * 6 + 2)), u16(d, 4 + k * 6)); }
      else if (r.id === 0x0204) { const cch = u16(d, 6), wide = d[8] & 1; let s = ""; for (let j = 0; j < cch; j++) s += String.fromCharCode(wide ? u16(d, 9 + j * 2) : d[9 + j]); set(u16(d, 0), u16(d, 2), s, u16(d, 4)); }
      else if (r.id === 0x0006) { const v = u16(d, 12) === 0xFFFF ? null : f64(d, 6); if (v != null) set(u16(d, 0), u16(d, 2), v, u16(d, 4)); }
      else if (r.id === 0x000A) break; // EOF de la feuille
    }
    const nums = Object.keys(cells).map(Number).sort((a, b) => a - b); return nums.map(n => Array.from(cells[n], x => x == null ? "" : x));
  };

  // ---------- HTML (tableau) ----------
  const lireHtml = (texte) => {
    const doc = new DOMParser().parseFromString(texte, "text/html"); const tabs = [...doc.querySelectorAll("table")]; if (!tabs.length) return null;
    const t = tabs.sort((a, b) => b.rows.length - a.rows.length)[0];
    return [...t.rows].map(r => [...r.cells].map(c => c.textContent.replace(/\s+/g, " ").trim()));
  };

  // ---------- CSV / texte ----------
  const lireCsv = (texte) => {
    const lines = texte.replace(/^﻿/, "").split(/\r?\n/).filter(x => x.trim()); if (!lines.length) return [];
    const ech = lines.slice(0, 20).join("\n"); const sep = [";", "\t", ",", "|"].sort((a, b) => ech.split(b).length - ech.split(a).length)[0];
    const split = l => { const out = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === sep && !q) { out.push(cur.trim()); cur = ""; } else cur += ch; } out.push(cur.trim()); return out; };
    return lines.map(split);
  };

  // ---------- PDF (texte) ----------
  const OPS_TEXTE = new Set(["BT", "Tf", "Tm", "Td", "TD", "TL", "T*", "Tj", "'", '"', "TJ", "Tc", "Tw", "Tz", "cm", "q", "Q"]);
  const DELIM = new Uint8Array(256); for (const ch of " \t\r\n\f\0/[]()<>%") DELIM[ch.charCodeAt(0)] = 1;
  const lirePdf = async (b) => {
    const s = tl.decode(b); const objs = {};
    // objets directs (avec leurs flux)
    const re = /(\d+)\s+(\d+)\s+obj\b/g; let m; const pos = [];
    while ((m = re.exec(s))) pos.push({ n: +m[1], i: m.index + m[0].length });
    for (let k = 0; k < pos.length; k++) {
      const deb = pos[k].i; let fin = s.indexOf("endobj", deb); if (fin < 0) fin = k + 1 < pos.length ? pos[k + 1].i : s.length;
      let corps = s.slice(deb, fin); let flux = null; const si = corps.search(/\bstream\r?\n/);
      if (si >= 0) { const dict = corps.slice(0, si); const d0 = deb + si + corps.slice(si).match(/^stream\r?\n/)[0].length; const L = /\/Length\s+(\d+)\b(?!\s+\d+\s+R)/.exec(dict); let d1 = L ? d0 + +L[1] : s.indexOf("endstream", d0); if (s.slice(d1, d1 + 20).indexOf("endstream") < 0) d1 = s.indexOf("endstream", d0); flux = b.subarray(d0, d1); corps = dict; }
      objs[pos[k].n] = { dict: corps, flux };
    }
    const a85 = (d) => { const t = tl.decode(d).replace(/\s/g, "").replace(/^<~/, "").replace(/~>.*$/, ""); const out = []; let g = [];
      const flush = (n) => { while (g.length < 5) g.push(84); let v = 0; for (const c of g) v = v * 85 + c; const by = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; for (let k = 0; k < n; k++) out.push(by[k]); g = []; };
      for (const ch of t) { if (ch === "z" && !g.length) { out.push(0, 0, 0, 0); continue; } const c = ch.charCodeAt(0) - 33; if (c < 0 || c > 84) continue; g.push(c); if (g.length === 5) flush(4); } if (g.length) flush(g.length - 1); return new Uint8Array(out); };
    const ahx = (d) => { const h = tl.decode(d).replace(/[^0-9a-fA-F]/g, ""); const o = new Uint8Array(Math.ceil(h.length / 2)); for (let k = 0; k < h.length; k += 2) o[k / 2] = parseInt((h.substr(k, 2) + "0").slice(0, 2), 16); return o; };
    const lzw = (d) => { const out = []; let dict = [], bits = 9, buf = 0, nb = 0, prev = null; const reset = () => { dict = []; for (let k = 0; k < 256; k++) dict.push([k]); dict.push(null, null); bits = 9; };
      reset(); for (let k = 0; k < d.length; k++) { buf = (buf << 8) | d[k]; nb += 8; while (nb >= bits) { const c = (buf >>> (nb - bits)) & ((1 << bits) - 1); nb -= bits; if (c === 256) { reset(); prev = null; continue; } if (c === 257) return new Uint8Array(out); let e = dict[c]; if (!e && prev) e = prev.concat(prev[0]); if (!e) return new Uint8Array(out); out.push(...e); if (prev) dict.push(prev.concat(e[0])); prev = e; if (dict.length + 1 >= (1 << bits) && bits < 12) bits++; } } return new Uint8Array(out); };
    const decoder = async (o) => { if (!o || !o.flux) return null; const fm = /\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(o.dict); if (!fm) return o.flux; let d = o.flux;
      for (const f of fm[1].match(/\/\w+/g) || []) { try { if (f === "/FlateDecode" || f === "/Fl") d = await inflateSouple(d); else if (f === "/ASCII85Decode" || f === "/A85") d = a85(d); else if (f === "/ASCIIHexDecode" || f === "/AHx") d = ahx(d); else if (f === "/LZWDecode" || f === "/LZW") d = lzw(d); else return null; } catch (e) { return null; } } return d; };
    // objets compressés (flux d'objets)
    for (const n of Object.keys(objs)) { const o = objs[n]; if (!/\/Type\s*\/ObjStm/.test(o.dict)) continue; const data = await decoder(o); if (!data) continue; const t = tl.decode(data); const N = +(/\/N\s+(\d+)/.exec(o.dict) || [])[1], F = +(/\/First\s+(\d+)/.exec(o.dict) || [])[1]; const nums = t.slice(0, F).trim().split(/\s+/).map(Number);
      for (let k = 0; k < N; k++) { const on = nums[2 * k], of = F + nums[2 * k + 1], nf = k + 1 < N ? F + nums[2 * k + 3] : t.length; if (!objs[on]) objs[on] = { dict: t.slice(of, nf), flux: null }; } }
    const ref = (txt, cle) => { const r = new RegExp("/" + cle + "\\s+(\\d+)\\s+\\d+\\s+R").exec(txt); return r ? objs[+r[1]] : null; };
    const dictDe = (txt, cle) => { const i = txt.indexOf("/" + cle); if (i < 0) return null; let j = txt.indexOf("<<", i); const rr = /^\s*(\d+)\s+\d+\s+R/.exec(txt.slice(i + cle.length + 1)); if (rr && (j < 0 || txt.indexOf(rr[0], i) < j)) return (objs[+rr[1]] || {}).dict || ""; if (j < 0) return null; let p = 0, k = j; do { if (txt.startsWith("<<", k)) { p++; k += 2; } else if (txt.startsWith(">>", k)) { p--; k += 2; } else k++; } while (p > 0 && k < txt.length); return txt.slice(j, k); };
    // CMap ToUnicode
    const cmaps = {};
    const cmapDe = async (fobj) => {
      if (!fobj) return null; const tu = ref(fobj.dict, "ToUnicode"); if (!tu) return null; const data = await decoder(tu); if (!data) return null; const t = tl.decode(data); const map = {}; let nb = 1;
      const cs = /<([0-9a-fA-F]+)>\s*<[0-9a-fA-F]+>\s*endcodespacerange/.exec(t); if (cs) nb = cs[1].length / 2;
      const hex = h => { let o = ""; for (let i = 0; i + 4 <= h.length; i += 4) o += String.fromCharCode(parseInt(h.substr(i, 4), 16)); return o || String.fromCharCode(parseInt(h, 16)); };
      for (const bl of t.split("beginbfchar").slice(1)) for (const mm of bl.split("endbfchar")[0].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) { map[parseInt(mm[1], 16)] = hex(mm[2]); nb = mm[1].length / 2; }
      for (const bl of t.split("beginbfrange").slice(1)) for (const mm of bl.split("endbfrange")[0].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<([0-9a-fA-F]+)>|\[([^\]]*)\])/g)) {
        const a = parseInt(mm[1], 16), z = parseInt(mm[2], 16); nb = mm[1].length / 2;
        if (mm[4] != null) { const base = parseInt(mm[4], 16); for (let c = a; c <= z && c - a < 65536; c++) map[c] = String.fromCharCode(base + c - a); }
        else { const L = [...mm[5].matchAll(/<([0-9a-fA-F]+)>/g)]; L.forEach((x, i) => map[a + i] = hex(x[1])); } }
      return { map, nb };
    };
    // pages dans l'ordre
    const cat = Object.values(objs).find(o => /\/Type\s*\/Catalog/.test(o.dict)); const pages = [];
    const parcours = (o, res, prof) => { if (!o || prof > 30) return; const r2 = dictDe(o.dict, "Resources") || res; if (/\/Type\s*\/Pages\b/.test(o.dict)) { const k = /\/Kids\s*\[([^\]]*)\]/.exec(o.dict); if (k) for (const mm of k[1].matchAll(/(\d+)\s+\d+\s+R/g)) parcours(objs[+mm[1]], r2, prof + 1); } else if (/\/Type\s*\/Page\b/.test(o.dict)) pages.push({ o, res: r2 || "" }); };
    if (cat) parcours(ref(cat.dict, "Pages"), "", 0); if (!pages.length) Object.values(objs).filter(o => /\/Type\s*\/Page\b/.test(o.dict)).forEach(o => pages.push({ o, res: dictDe(o.dict, "Resources") || "" }));
    // largeurs des glyphes (1/1000 d'em) : /Widths des polices simples, /W et /DW des polices CID ; sans elles, on estime une demi-em
    const tableau = (txt, cle) => { const i = txt.indexOf("/" + cle); if (i < 0) return null; const r = /^\s*(\d+)\s+\d+\s+R/.exec(txt.slice(i + cle.length + 1)); if (r) { const o = objs[+r[1]]; return o ? o.dict : null; } const j = txt.indexOf("[", i); if (j < 0) return null; let p = 0, k = j; for (; k < txt.length; k++) { if (txt[k] === "[") p++; else if (txt[k] === "]") { p--; if (!p) break; } } return txt.slice(j, k + 1); };
    const largeurs = (fo) => { try {
      let d = fo.dict; const desc = /\/DescendantFonts\s*(\[\s*<<|\[\s*(\d+)\s+\d+\s+R|(\d+)\s+\d+\s+R)/.exec(d);
      if (desc) { if (desc[1].endsWith("<<")) d = d.slice(desc.index + desc[0].length); else { let o = objs[+(desc[2] || desc[3])]; if (o && /^\s*\[/.test(o.dict)) { const r = /(\d+)\s+\d+\s+R/.exec(o.dict); o = r ? objs[+r[1]] : null; } if (!o) return null; d = o.dict; }
        const dw = +(/\/DW\s+(\d+)/.exec(d) || [0, 1000])[1]; const W = tableau(d, "W"); const m = {}; if (W) { const t = W.trim().replace(/^\[|\]$/g, "").match(/\[[^\]]*\]|[-\d.]+/g) || []; for (let k = 0; k < t.length;) { const c0 = +t[k]; if (t[k + 1] && t[k + 1][0] === "[") { t[k + 1].slice(1, -1).trim().split(/\s+/).forEach((w, n) => m[c0 + n] = +w); k += 2; } else { const c1 = +t[k + 1], w = +t[k + 2]; for (let c = c0; c <= c1 && c - c0 < 65536; c++) m[c] = w; k += 3; } } }
        return c => m[c] ?? dw; }
      const fc = +(/\/FirstChar\s+(\d+)/.exec(d) || [0, 0])[1]; const Wd = tableau(d, "Widths"); if (!Wd) return null; const w = (Wd.match(/[-\d.]+/g) || []).map(Number); return c => w[c - fc] ?? 500;
    } catch (e) { return null; } };
    const items = [];
    for (let pn = 0; pn < pages.length; pn++) {
      const { o, res } = pages[pn]; const fontsD = dictDe(res, "Font") || ""; const polices = {};
      for (const mm of fontsD.matchAll(/\/([^\s\/<>\[\]()]+)\s+(\d+)\s+\d+\s+R/g)) { const fo = objs[+mm[2]]; if (!fo) continue; if (!(mm[2] in cmaps)) cmaps[mm[2]] = await cmapDe(fo); polices[mm[1]] = { cm: cmaps[mm[2]], deux: /Identity-H|Type0/.test(fo.dict), larg: largeurs(fo) }; }
      let contenu = ""; const cRef = /\/Contents\s*(\[([^\]]*)\]|(\d+)\s+\d+\s+R)/.exec(o.dict);
      const ids = cRef ? (cRef[2] ? [...cRef[2].matchAll(/(\d+)\s+\d+\s+R/g)].map(x => +x[1]) : [+cRef[3]]) : [];
      for (const id of ids) { const dd = await decoder(objs[id]); if (dd) contenu += tl.decode(dd) + "\n"; }
      // interprétation des opérateurs de texte
      let font = null, fs = 10, tm = [1, 0, 0, 1, 0, 0], lm = [1, 0, 0, 1, 0, 0], TL = 0, ctm = [1, 0, 0, 1, 0, 0], Tc = 0, Tw = 0, Th = 1; const pile = [];
      const decode = (bytes) => { const pol = polices[font] || {}; const cm = pol.cm; let out = ""; if (cm && cm.map) { const nb = cm.nb || (pol.deux ? 2 : 1); for (let i = 0; i + nb <= bytes.length; i += nb) { const c = nb === 2 ? (bytes[i] << 8) | bytes[i + 1] : bytes[i]; out += cm.map[c] ?? (nb === 1 ? String.fromCharCode(c) : ""); } return out; } if (pol.deux) { for (let i = 0; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]); return out; } return String.fromCharCode(...bytes).replace(/\x92/g, "’").replace(/\x80/g, "€"); };
      const emettre = (str) => { if (!str) return; const x = tm[4] * ctm[0] + tm[5] * ctm[2] + ctm[4], y = tm[4] * ctm[1] + tm[5] * ctm[3] + ctm[5]; const taille = Math.abs(fs * (tm[3] || tm[0] || 1) * (ctm[3] || 1)); items.push({ p: pn, x, y, t: str, fs: taille, w: str.length * taille * 0.5 }); tm = [tm[0], tm[1], tm[2], tm[3], tm[4] + str.length * fs * 0.5 * tm[0], tm[5]]; };
      // texte avec largeurs connues : un élément par groupe de glyphes, coupé aux grands espacements (colonnes)
      const codes = (bytes) => { const pol = polices[font] || {}; const nb = (pol.cm && pol.cm.nb) || (pol.deux ? 2 : 1); const o = []; for (let k = 0; k + nb <= bytes.length; k += nb) o.push(nb === 2 ? (bytes[k] << 8) | bytes[k + 1] : bytes[k]); return { o, nb }; };
      const glyphe = (c, nb) => { const pol = polices[font] || {}; if (pol.cm && pol.cm.map) return pol.cm.map[c] ?? (nb === 1 ? String.fromCharCode(c) : ""); return nb === 2 ? String.fromCharCode(c) : String.fromCharCode(c).replace(/\x92/g, "’").replace(/\x80/g, "€"); };
      const pos = () => ({ x: tm[4] * ctm[0] + tm[5] * ctm[2] + ctm[4], y: tm[4] * ctm[1] + tm[5] * ctm[3] + ctm[5] });
      const avance = (tx) => { tm = [tm[0], tm[1], tm[2], tm[3], tm[4] + tx * tm[0], tm[5] + tx * tm[1]]; };
      const texteLarg = (parts) => { const pol = polices[font] || {}; const lg = pol.larg; const taille = Math.abs(fs * (tm[3] || tm[0] || 1) * (ctm[3] || 1));
        let seg = "", p0 = null; const fin = () => { if (seg.trim()) { const p1 = pos(); items.push({ p: pn, x: p0.x, y: p0.y, t: seg.trim(), fs: taille, w: Math.max(0, p1.x - p0.x) }); } seg = ""; p0 = null; };
        for (const a of parts) {
          if (a.s) { const { o, nb } = codes(a.s); for (const c of o) { const g = glyphe(c, nb); if (g === " " && !seg) { avance(((lg(c) / 1000) * fs + Tc + Tw) * Th); continue; } if (!p0) p0 = pos(); seg += g; avance(((lg(c) / 1000) * fs + Tc + (nb === 1 && c === 32 ? Tw : 0)) * Th); } }
          else if (a.v != null) { if (a.v < -180 || a.v > 180) fin(); avance((-a.v / 1000) * fs * Th); if (a.v < -180 && !p0) { /* écart de colonne */ } }
        }
        fin(); };
      const toks = []; let i = 0; const C = contenu; const L = C.length;
      while (i < L) {
        const ch = C[i];
        const cc = C.charCodeAt(i); if (cc === 32 || cc === 10 || cc === 13 || cc === 9 || cc === 12 || cc === 0) { i++; continue; }
        if (ch === "%") { while (i < L && C[i] !== "\n" && C[i] !== "\r") i++; continue; }
        if (ch === "(") { let p = 1, j = i + 1; const by = []; while (j < L && p > 0) { const c = C[j]; if (c === "\\") { const n = C[j + 1]; const esc = { n: 10, r: 13, t: 9, b: 8, f: 12, "(": 40, ")": 41, "\\": 92 }; if (n in esc) { by.push(esc[n]); j += 2; } else if (/[0-7]/.test(n)) { let o = ""; let k = j + 1; while (k < j + 4 && /[0-7]/.test(C[k])) o += C[k++]; by.push(parseInt(o, 8) & 255); j = k; } else { j += 2; } continue; } if (c === "(") p++; else if (c === ")") { p--; if (!p) break; } by.push(c.charCodeAt(0) & 255); j++; } toks.push({ s: by }); i = j + 1; continue; }
        if (ch === "<" && C[i + 1] !== "<") { const j = C.indexOf(">", i); const h = C.slice(i + 1, j).replace(/\s/g, ""); const by = []; for (let k = 0; k < h.length; k += 2) by.push(parseInt((h.substr(k, 2) + "0").slice(0, 2), 16)); toks.push({ s: by }); i = j + 1; continue; }
        if (ch === "[") { toks.push({ a: "[" }); i++; continue; } if (ch === "]") { toks.push({ a: "]" }); i++; continue; }
        if (ch === "<" || ch === ">") { i += 2; continue; }
        if (ch === "/") { let j = i + 1; while (j < L && !/[\s\/\[\]()<>]/.test(C[j])) j++; toks.push({ n: C.slice(i + 1, j) }); i = j; continue; }
        let j = i; while (j < L && !DELIM[C.charCodeAt(j)]) j++; const w = C.slice(i, j) || C[i]; i = Math.max(j, i + 1);
        const c0 = w.charCodeAt(0); if ((c0 >= 48 && c0 <= 57) || c0 === 45 || c0 === 43 || c0 === 46) { const v = +w; if (!isNaN(v)) { toks.push({ v }); continue; } }
        // opérateur
        if (!OPS_TEXTE.has(w)) { toks.length = 0; continue; } // tracés, couleurs… : sans effet sur le texte
        const args = toks.slice(); const num = k => (args[k] && args[k].v) || 0;
        switch (w) {
          case "BT": tm = [1, 0, 0, 1, 0, 0]; lm = [1, 0, 0, 1, 0, 0]; break;
          case "Tf": font = (args[0] || {}).n; fs = num(1) || fs; break;
          case "Tm": tm = [num(0), num(1), num(2), num(3), num(4), num(5)]; lm = tm.slice(); break;
          case "Td": lm = [lm[0], lm[1], lm[2], lm[3], lm[4] + num(0) * lm[0] + num(1) * lm[2], lm[5] + num(0) * lm[1] + num(1) * lm[3]]; tm = lm.slice(); break;
          case "TD": TL = -num(1); lm = [lm[0], lm[1], lm[2], lm[3], lm[4] + num(0) * lm[0] + num(1) * lm[2], lm[5] + num(0) * lm[1] + num(1) * lm[3]]; tm = lm.slice(); break;
          case "TL": TL = num(0); break;
          case "T*": lm = [lm[0], lm[1], lm[2], lm[3], lm[4] - TL * lm[2], lm[5] - TL * lm[3]]; tm = lm.slice(); break;
          case "Tj": if (args[0] && args[0].s) { if ((polices[font] || {}).larg) texteLarg([args[0]]); else emettre(decode(args[0].s)); } break;
          case "'": lm = [lm[0], lm[1], lm[2], lm[3], lm[4] - TL * lm[2], lm[5] - TL * lm[3]]; tm = lm.slice(); if (args[0] && args[0].s) emettre(decode(args[0].s)); break;
          case '"': lm = [lm[0], lm[1], lm[2], lm[3], lm[4] - TL * lm[2], lm[5] - TL * lm[3]]; tm = lm.slice(); if (args[2] && args[2].s) emettre(decode(args[2].s)); break;
          case "TJ": { if ((polices[font] || {}).larg) { texteLarg(args.filter(a => a.s || a.v != null)); break; } let str = ""; for (const a of args) { if (a.s) str += decode(a.s); else if (a.v != null && a.v < -180) str += " "; } emettre(str); break; }
          case "Tc": Tc = num(0); break; case "Tw": Tw = num(0); break; case "Tz": Th = (num(0) || 100) / 100; break;
          case "cm": ctm = [num(0) * ctm[0] + num(1) * ctm[2], num(0) * ctm[1] + num(1) * ctm[3], num(2) * ctm[0] + num(3) * ctm[2], num(2) * ctm[1] + num(3) * ctm[3], num(4) * ctm[0] + num(5) * ctm[2] + ctm[4], num(4) * ctm[1] + num(5) * ctm[3] + ctm[5]]; break;
          case "q": pile.push(ctm.slice()); break; case "Q": ctm = pile.pop() || [1, 0, 0, 1, 0, 0]; break;
          default: break;
        }
        toks.length = 0;
      }
    }
    return { items, pages: pages.length };
  };

  // ---------- reconstruction d'un relevé à partir du texte positionné du PDF ----------
  const MOIS = { janv: 1, jan: 1, janvier: 1, fevr: 2, fev: 2, feb: 2, fevrier: 2, mars: 3, mar: 3, avr: 4, apr: 4, avril: 4, mai: 5, may: 5, juin: 6, jun: 6, juil: 7, jul: 7, juillet: 7, aout: 8, aug: 8, sept: 9, sep: 9, septembre: 9, oct: 10, octobre: 10, nov: 11, novembre: 11, dec: 12, decembre: 12 };
  const date = (s) => { s = String(s || "").trim(); let m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/); if (m) { let y = +m[3]; if (y < 100) y += 2000; return iso(y, m[2], m[1]); }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return iso(m[1], m[2], m[3]);
    m = s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().match(/^(\d{1,2})[\s\-.]*([a-z]{3,9})\.?[\s\-.]*(\d{2,4})$/); if (m && MOIS[m[2]] || (m && MOIS[m[2].slice(0, 4)]) || (m && MOIS[m[2].slice(0, 3)])) { let y = +m[3]; if (y < 100) y += 2000; return iso(y, MOIS[m[2]] || MOIS[m[2].slice(0, 4)] || MOIS[m[2].slice(0, 3)], m[1]); }
    return ""; };
  const iso = (y, mo, d) => { y = +y; mo = +mo; d = +d; if (!(y > 1990 && y < 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return ""; return y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0"); };
  // montant au format français (1 234 567,89 ou 1.234.567,89), anglais (1,234,567.89) ou entier ; signe -, parenthèses, D/C, DB/CR
  const montant = (s) => { if (typeof s === "number") return s; let t = String(s || "").trim(); if (!t) return null; let neg = /^\(.*\)$/.test(t) || /^-|-$|\bD[BR]?$|\bdébit$/i.test(t); t = t.replace(/[()]|\b(XOF|XAF|FCFA|F CFA|CFA|EUR|USD|F)\b|[€$]|\s*(CR|DB|D|C)$/gi, "").replace(/[\s  ']/g, "").replace(/^[-+]|-$/g, "");
    if (!/^\d[\d.,]*$/.test(t)) return null; if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", "."); else if (/\.\d{1,2}$/.test(t) && /,/.test(t)) t = t.replace(/,/g, ""); else if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, ""); else t = t.replace(",", ".");
    const v = parseFloat(t); return isNaN(v) ? null : (neg ? -v : v); };
  const estMontant = s => /^[-+(]?\s*\d{1,3}([\s  .,']?\d{3})*([.,]\d{1,2})?\s*\)?\s*(-|CR|DB|D|C)?$/i.test(String(s).trim()) && montant(s) != null && !/^\d{1,2}[\/.]\d{1,2}([\/.]\d{2,4})?$/.test(String(s).trim());

  const tableDepuisPdf = ({ items }) => {
    if (!items.length) return null;
    // lignes : même page, même hauteur (tolérance proportionnelle à la taille du texte)
    const L = []; items.sort((a, b) => a.p - b.p || b.y - a.y || a.x - b.x);
    for (const it of items) { const l = L.length && L[L.length - 1]; if (l && l.p === it.p && Math.abs(l.y - it.y) <= Math.max(2, it.fs * 0.35)) l.its.push(it); else L.push({ p: it.p, y: it.y, its: [it] }); }
    // cellules : morceaux de texte proches fusionnés
    for (const l of L) { l.its.sort((a, b) => a.x - b.x); const cs = []; for (const it of l.its) { const c = cs[cs.length - 1]; const ecart = c ? it.x - (c.x + c.w) : 99; if (c && (ecart < it.fs * 0.2 || (ecart < it.fs * 0.9 && !estMontant(c.t) && !estMontant(it.t) && !date(c.t) && !date(it.t)))) { c.t += (ecart > it.fs * 0.15 ? " " : "") + it.t; c.w = it.x + it.w - c.x; } else cs.push({ x: it.x, w: it.w, t: it.t, fs: it.fs }); } l.cells = cs.map(c => ({ ...c, t: c.t.replace(/\s+/g, " ").trim(), xr: c.x + c.w })).filter(c => c.t); }
    // en-tête : positions des colonnes Débit / Crédit / Solde / Montant
    const H = { deb: /^(d[ée]bit|retraits?|sorties?|paiements?|withdrawals?|debit|montant d[ée]bit)$/i, cre: /^(cr[ée]dit|d[ée]p[ôo]ts?|versements?|entr[ée]es?|encaissements?|deposits?|credit|montant cr[ée]dit)$/i, sol: /^(solde|balance|nouveau solde|solde progressif)$/i, mt: /^(montant|amount|somme)$/i };
    let cols = null;
    for (const l of L) { const c = {}; for (const ce of l.cells) for (const k in H) if (H[k].test(ce.t.replace(/\s*\(.*\)$/, ""))) c[k] = (ce.x + ce.xr) / 2; if ((c.deb && c.cre) || c.mt || (c.sol && (c.deb || c.cre))) { cols = c; break; } }
    const rows = []; let der = null; let soldePrec = null;
    for (const l of L) {
      const cs = l.cells; if (!cs.length) continue; const d0 = date(cs[0].t) || (cs[0].t.split(" ").length > 1 && date(cs[0].t.split(" ")[0]));
      if (!d0) { // suite du libellé de l'opération précédente
        if (der && cs.length <= 3 && !cs.some(c => estMontant(c.t)) && Math.abs(l.y - der.y) < cs[0].fs * 3 && l.p === der.p) { der.lib += " " + cs.map(c => c.t).join(" "); der.y = l.y; }
        else { const t = cs.map(c => c.t).join(" "); const ms = /^(ancien solde|solde (au|d'ouverture|initial|pr[ée]c[ée]dent)|report|balance (brought|forward)|opening balance)/i.test(t) ? cs.filter(c => estMontant(c.t)) : []; if (ms.length) soldePrec = montant(ms[ms.length - 1].t); der = null; }
        continue; }
      let reste = cs.slice(1); if (cs[0].t.split(" ").length > 1 && !date(cs[0].t)) reste = [{ ...cs[0], t: cs[0].t.split(" ").slice(1).join(" ") }, ...reste];
      if (reste.length && date(reste[0].t)) reste = reste.slice(1); // date de valeur
      const mts = reste.filter(c => estMontant(c.t)); const txt = reste.filter(c => !estMontant(c.t) && !date(c.t));
      if (!mts.length) continue;
      const r = { date: d0, lib: txt.map(c => c.t).join(" "), deb: "", cre: "", solde: "", y: l.y, p: l.p };
      if (cols) {
        const ks = ["deb", "cre", "sol", "mt"].filter(k => cols[k] != null).sort((a, b) => cols[a] - cols[b]);
        const dist = (c, k) => Math.min(Math.abs((c.x + c.xr) / 2 - cols[k]), Math.abs(c.xr - cols[k]), Math.abs(c.x - cols[k]));
        // affectation croissante (montants de gauche à droite -> colonnes de gauche à droite), coût minimal
        let best = null; const essai = (i, k0, acc, cout) => { if (i === mts.length) { if (!best || cout < best.cout) best = { acc: acc.slice(), cout }; return; }
          { acc.push(null); essai(i + 1, k0, acc, cout + 70); acc.pop(); }
          for (let k = k0; k < ks.length; k++) { acc.push(ks[k]); essai(i + 1, k + 1, acc, cout + dist(mts[i], ks[k])); acc.pop(); } };
        essai(0, 0, [], 0);
        mts.forEach((c, i) => { const k = best.acc[i]; const v = montant(c.t);
          if (!k) { r.lib += (r.lib ? " " : "") + c.t; return; }
          if (k === "deb") r.deb = Math.abs(v); else if (k === "cre") r.cre = Math.abs(v); else if (k === "sol") r.solde = v; else if (k === "mt") { if (v < 0) r.deb = -v; else r.cre = v; } });
      }
      else { const v = mts.map(c => montant(c.t)); if (v.length >= 2) { r.solde = v[v.length - 1]; const a = v[v.length - 2]; if (soldePrec != null) { if (Math.abs(soldePrec + Math.abs(a) - r.solde) < 0.02) r.cre = Math.abs(a); else if (Math.abs(soldePrec - Math.abs(a) - r.solde) < 0.02) r.deb = Math.abs(a); else if (a < 0) r.deb = -a; else r.cre = a; } else if (a < 0) r.deb = -a; else r.cre = a; } else { if (v[0] < 0) r.deb = -v[0]; else r.cre = v[0]; } }
      // contrôle par le solde progressif : corrige le sens si débit et crédit sont inversés
      if (r.solde !== "" && soldePrec != null) { const m = r.deb || r.cre; if (m && Math.abs(soldePrec + m - r.solde) < 0.02) { r.cre = m; r.deb = ""; } else if (m && Math.abs(soldePrec - m - r.solde) < 0.02) { r.deb = m; r.cre = ""; } }
      if (r.solde !== "") soldePrec = r.solde;
      rows.push(r); der = r;
    }
    if (!rows.length) return null;
    return [["Date", "Libellé", "Débit", "Crédit", "Solde"], ...rows.map(r => [r.date, r.lib, r.deb, r.cre, r.solde])];
  };

  const ext = n => String(n || "").toLowerCase().split(".").pop();
  root.LECTEURS = {
    accept: ".csv,.txt,.tsv,.xlsx,.xlsm,.xls,.ods,.pdf,.html,.htm,.ofx,.qfx,.qif,.sta,.940,.mt940,.xml,.camt,.053,.prn,.dat",
    montant, date, estMontant,
    pdf: (buf) => lirePdf(new Uint8Array(buf)), // texte positionné : { items: [{ p, x, y, t, ... }], pages }
    // renvoie { type, rows } (tableau à mapper) ou { type: "releve", texte } (OFX, QIF, MT940, CAMT : lus par RELEVES)
    lire: async (buf, nom) => {
      const b = new Uint8Array(buf); const e = ext(nom); const debut = tl.decode(b.subarray(0, 8));
      if (debut.startsWith("%PDF")) { const pdf = await lirePdf(b); const rows = tableDepuisPdf(pdf);
        if (!rows) throw new Error(pdf.items.length ? "Aucune opération datée trouvée dans ce PDF. Essayez l'export Excel, CSV ou OFX de votre banque." : "Ce PDF ne contient pas de texte (relevé scanné ou photographié) : il ne peut pas être lu. Téléchargez le relevé au format PDF depuis votre banque en ligne, ou en Excel, CSV ou OFX.");
        return { type: "PDF", rows, pages: pdf.pages }; }
      if (b[0] === 0x50 && b[1] === 0x4B) { const z = await unzip(b); if (z.noms.includes("content.xml") && !z.noms.some(n => n.startsWith("xl/"))) return { type: "OpenDocument", rows: await lireOds(b) }; return { type: "Excel", rows: await lireXlsx(b) }; }
      if (b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0) return { type: "Excel 97-2003", rows: lireXls(b) };
      let texte = td.decode(b); if (/�/.test(texte.slice(0, 4000))) texte = tl.decode(b); // fichiers en Windows-1252
      if (root.RELEVES && RELEVES.detecter(texte, nom)) return { type: "releve", texte };
      if (/^\s*<(!doctype html|html|table|\?xml[^>]*>\s*<html)/i.test(texte) || /<table[\s>]/i.test(texte.slice(0, 5000))) { const r = lireHtml(texte); if (r) return { type: "HTML", rows: r }; }
      if (e === "xml" && /<Workbook[\s>]/.test(texte)) { const rows = [...texte.matchAll(/<Row[^>]*>([\s\S]*?)<\/Row>/g)].map(r => [...r[1].matchAll(/<Data[^>]*>([\s\S]*?)<\/Data>/g)].map(c => xmlEnt(c[1].replace(/<[^>]+>/g, "")))); return { type: "Excel XML", rows }; }
      return { type: "CSV", rows: lireCsv(texte) };
    },
    _tableDepuisPdf: tableDepuisPdf, _lirePdf: lirePdf,
  };
})(typeof window !== "undefined" ? window : globalThis);

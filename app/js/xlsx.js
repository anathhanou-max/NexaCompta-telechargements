/* NexaCompta — écriture de classeurs Excel (.xlsx) et d'archives .zip, sans dépendance (fonctionne hors ligne).
   XLSX.classeur({ styles, sheets }) -> Promise<Blob> ; ZIP.creer([{ nom, donnees: Uint8Array|string }]) -> Promise<Blob> */
(function (root) {
  "use strict";
  const enc = new TextEncoder();
  // ---------- ZIP ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const deflate = async (u8) => {
    if (typeof CompressionStream === "undefined") return null;
    try { const cs = new CompressionStream("deflate-raw"); const s = new Blob([u8]).stream().pipeThrough(cs); return new Uint8Array(await new Response(s).arrayBuffer()); } catch (e) { return null; }
  };
  const dosDate = (d) => { d = d || new Date(); return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() }; };
  const ZIP = {};
  ZIP.creer = async (fichiers) => {
    const parts = [], central = []; let offset = 0; const { time, date } = dosDate();
    for (const f of fichiers) {
      const nom = enc.encode(f.nom); const brut = typeof f.donnees === "string" ? enc.encode(f.donnees) : f.donnees;
      const crc = crc32(brut); let data = brut, methode = 0;
      if (brut.length > 256 && f.compresser !== false) { const z = await deflate(brut); if (z && z.length < brut.length) { data = z; methode = 8; } }
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, methode, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, brut.length, true); h.setUint16(26, nom.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nom, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, methode, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, brut.length, true); c.setUint16(28, nom.length, true); c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), nom);
      offset += 30 + nom.length + data.length;
    }
    const tailleC = central.reduce((s, p) => s + p.length, 0);
    const fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, fichiers.length, true); fin.setUint16(10, fichiers.length, true); fin.setUint32(12, tailleC, true); fin.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(fin.buffer)], { type: "application/zip" });
  };
  ZIP.crc32 = crc32;

  // ---------- XLSX ----------
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  const colL = (c) => { let s = ""; c++; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
  const XLSX = {};
  XLSX.colonne = colL;
  XLSX.classeur = async (wb) => {
    // styles : polices, remplissages, bordures, formats ; une « xf » par combinaison (style du modèle × format numérique)
    const fonts = [], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], numFmts = [], xfs = [];
    const idx = (arr, xml) => { let i = arr.indexOf(xml); if (i < 0) { arr.push(xml); i = arr.length - 1; } return i; };
    const fmtId = (f) => { if (!f || f === "General") return 0; const std = { "0": 1, "0.00": 2, "#,##0": 3, "#,##0.00": 4, "0%": 9, "0.00%": 10, "@": 49 }; if (f in std) return std[f]; let i = numFmts.findIndex(x => x.f === f); if (i < 0) { numFmts.push({ id: 164 + numFmts.length, f }); i = numFmts.length - 1; } return numFmts[i].id; };
    const xfCache = new Map();
    const xf = (si, numfmt) => {
      const key = si + "|" + (numfmt || ""); if (xfCache.has(key)) return xfCache.get(key);
      const st = (wb.styles || [])[si] || { font: { name: "Arial", sz: 9 }, border: {}, align: {} };
      const f = st.font || {};
      const fontXml = `<font>${f.b ? "<b/>" : ""}${f.i ? "<i/>" : ""}${f.u ? "<u/>" : ""}<sz val="${f.sz || 9}"/>${f.color ? `<color rgb="FF${f.color}"/>` : ""}<name val="${esc(f.name || "Arial")}"/></font>`;
      const fi = idx(fonts, fontXml);
      const fl = st.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${st.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
      const b = st.border || {}; const side = (n) => b[n] ? `<${n} style="${b[n]}"><color auto="1"/></${n}>` : `<${n}/>`;
      const bo = (b.left || b.right || b.top || b.bottom) ? idx(borders, `<border>${side("left")}${side("right")}${side("top")}${side("bottom")}<diagonal/></border>`) : 0;
      const a = st.align || {}; const nf = fmtId(numfmt || st.fmt);
      const al = (a.h || a.v || a.wrap) ? `<alignment${a.h ? ` horizontal="${a.h}"` : ""}${a.v ? ` vertical="${a.v}"` : ""}${a.wrap ? ' wrapText="1"' : ""}/>` : "";
      xfs.push(`<xf numFmtId="${nf}" fontId="${fi}" fillId="${fl}" borderId="${bo}" xfId="0"${nf ? ' applyNumberFormat="1"' : ""} applyFont="1"${fl ? ' applyFill="1"' : ""}${bo ? ' applyBorder="1"' : ""}${al ? ' applyAlignment="1">' + al + "</xf>" : "/>"}`);
      xfCache.set(key, xfs.length - 1); return xfs.length - 1;
    };
    xf(-1, null); // style 0 par défaut
    const feuilles = [];
    for (const sh of wb.sheets) {
      const lignes = {};
      for (const c of sh.cells) (lignes[c[0]] = lignes[c[0]] || []).push(c);
      const nums = Object.keys(lignes).map(Number).sort((a, b) => a - b);
      let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
      xml += `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${sh.zoom ? ` zoomScale="${sh.zoom}"` : ""} showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="12.75"/>`;
      const cols = Object.entries(sh.cols || {}).map(([c, w]) => [+c, w]).sort((a, b) => a[0] - b[0]);
      if (cols.length) xml += "<cols>" + cols.map(([c, w]) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join("") + "</cols>";
      xml += "<sheetData>";
      const hauteurs = sh.rows || {};
      const toutes = [...new Set([...nums, ...Object.keys(hauteurs).map(Number)])].sort((a, b) => a - b);
      for (const r of toutes) {
        const cs = (lignes[r] || []).sort((a, b) => a[1] - b[1]);
        const h = hauteurs[r];
        xml += `<row r="${r + 1}"${h ? ` ht="${h}" customHeight="1"` : ""}>`;
        for (const c of cs) {
          const ref = colL(c[1]) + (r + 1); const v = c[2];
          if (typeof v === "number" && isFinite(v)) { const entier = Math.abs(v - Math.round(v)) < 1e-9; xml += `<c r="${ref}" s="${xf(c[3], entier ? "#,##0" : "#,##0.00")}"><v>${entier ? Math.round(v) : Math.round(v * 100) / 100}</v></c>`; }
          else if (v !== "" && v != null) xml += `<c r="${ref}" s="${xf(c[3])}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
          else xml += `<c r="${ref}" s="${xf(c[3])}"/>`;
        }
        xml += "</row>";
      }
      xml += "</sheetData>";
      if (sh.merges && sh.merges.length) xml += `<mergeCells count="${sh.merges.length}">` + sh.merges.map(m => `<mergeCell ref="${colL(m[1])}${m[0] + 1}:${colL(m[3])}${m[2] + 1}"/>`).join("") + "</mergeCells>";
      xml += `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sh.landscape ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="1"/>`;
      xml += "</worksheet>";
      feuilles.push(xml);
    }
    const nomF = n => esc(String(n).replace(/[\\/?*\[\]:]/g, " ").slice(0, 31));
    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.map(n => `<numFmt numFmtId="${n.id}" formatCode="${esc(n.f)}"/>`).join("")}</numFmts>` : "") +
      `<fonts count="${fonts.length}">${fonts.join("")}</fonts><fills count="${fills.length}">${fills.join("")}</fills><borders count="${borders.length}">${borders.join("")}</borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    const fichiers = [
      { nom: "[Content_Types].xml", donnees: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + feuilles.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
      { nom: "_rels/.rels", donnees: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { nom: "docProps/core.xml", donnees: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(wb.titre || "Classeur")}</dc:title><dc:creator>NexaCompta</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>` },
      { nom: "xl/workbook.xml", donnees: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' + wb.sheets.map((s, i) => `<sheet name="${nomF(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets></workbook>" },
      { nom: "xl/_rels/workbook.xml.rels", donnees: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + wb.sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") + `<Relationship Id="rId${wb.sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { nom: "xl/styles.xml", donnees: styles },
      ...feuilles.map((x, i) => ({ nom: `xl/worksheets/sheet${i + 1}.xml`, donnees: x })),
    ];
    const blob = await ZIP.creer(fichiers);
    return new Blob([blob], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  };
  root.XLSX = XLSX; root.ZIP = ZIP;
  if (typeof module !== "undefined") module.exports = { XLSX, ZIP };
})(typeof window !== "undefined" ? window : globalThis);

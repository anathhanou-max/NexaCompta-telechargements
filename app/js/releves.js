/* NexaCompta — lecture des relevés bancaires électroniques.
   Formats : OFX / QFX (1.x SGML et 2.x XML), QIF, MT940 (SWIFT), CAMT.053 (ISO 20022, XML).
   RELEVES.lire(texte, nom) -> null (format non reconnu : CSV) ou
   { format, lignes: [{ date, lib, debit, credit, ref }], soldeInitial, soldeFinal, dateDebut, dateFin, devise, compte } */
(function (root) {
  "use strict";
  const iso = (y, m, d) => { y = +y; m = +m; d = +d; if (!(y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return ""; return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0"); };
  const num = s => { s = String(s == null ? "" : s).trim().replace(/\s/g, ""); if (!s) return NaN; if (/,\d{1,3}$/.test(s) && !/\.\d{1,3}$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(/,/g, ""); return parseFloat(s); };
  const r2 = x => Math.round(x * 100) / 100;
  const net = s => String(s || "").replace(/\s+/g, " ").trim();
  const ligne = (date, montant, lib, ref) => montant < 0 ? { date, lib: net(lib), debit: r2(-montant), credit: 0, ref: ref || "" } : { date, lib: net(lib), debit: 0, credit: r2(montant), ref: ref || "" };
  const bornes = o => { const ds = o.lignes.map(l => l.date).filter(Boolean).sort(); o.dateDebut = o.dateDebut || ds[0] || ""; o.dateFin = o.dateFin || ds[ds.length - 1] || ""; return o; };
  const ent = s => String(s || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

  // ---------- OFX / QFX ----------
  const ofx = t => {
    const tag = (b, n) => { const m = b.match(new RegExp("<" + n + ">([^<\\r\\n]*)", "i")); return m ? ent(m[1].trim()) : ""; };
    const d8 = s => { const m = String(s).match(/^(\d{4})(\d{2})(\d{2})/); return m ? iso(m[1], m[2], m[3]) : ""; };
    const o = { format: "OFX", lignes: [], devise: tag(t, "CURDEF"), compte: tag(t, "ACCTID") };
    const blocs = t.split(/<STMTTRN>/i).slice(1);
    for (const b0 of blocs) {
      const b = b0.split(/<\/STMTTRN>/i)[0]; const m = num(tag(b, "TRNAMT")); const date = d8(tag(b, "DTPOSTED") || tag(b, "DTUSER")); if (!date || isNaN(m) || !m) continue;
      const nom = tag(b, "NAME"), memo = tag(b, "MEMO"); const lib = nom && memo && !memo.includes(nom) ? nom + " · " + memo : (memo || nom || tag(b, "TRNTYPE"));
      o.lignes.push(ligne(date, m, lib, tag(b, "FITID") || tag(b, "CHECKNUM")));
    }
    const lb = (t.split(/<LEDGERBAL>/i)[1] || "").split(/<\/LEDGERBAL>/i)[0]; if (lb) { const s = num(tag(lb, "BALAMT")); if (!isNaN(s)) { o.soldeFinal = r2(s); o.dateFinSolde = d8(tag(lb, "DTASOF")); } }
    const bl = t.split(/<BANKTRANLIST>/i)[1] || ""; o.dateDebut = d8(tag(bl, "DTSTART")); o.dateFin = d8(tag(bl, "DTEND"));
    if (o.soldeFinal != null) o.soldeInitial = r2(o.soldeFinal - o.lignes.reduce((a, l) => a + l.credit - l.debit, 0));
    return bornes(o);
  };

  // ---------- QIF ----------
  const qif = t => {
    const o = { format: "QIF", lignes: [] }; let cur = {};
    const dq = s => { s = String(s).trim().replace(/'/g, "/").replace(/\s/g, ""); let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/); if (m) return iso(m[1], m[2], m[3]); m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/); if (!m) return ""; let y = +m[3]; if (y < 100) y += y < 70 ? 2000 : 1900;
      const a = +m[1], b = +m[2]; return a > 12 ? iso(y, b, a) : b > 12 ? iso(y, a, b) : (cur._us ? iso(y, a, b) : iso(y, b, a)); };
    const us = /^!Type/m.test(t) && /^D\d{1,2}\/\d{1,2}'\d{2}/m.test(t);
    for (const raw of t.split(/\r?\n/)) {
      const l = raw.trim(); if (!l) continue; const c = l[0], v = l.slice(1);
      if (c === "^") { if (cur.date && cur.m) o.lignes.push(ligne(cur.date, cur.m, [cur.p, cur.memo].filter(Boolean).join(" · "), cur.n)); cur = {}; continue; }
      cur._us = us; if (c === "D") cur.date = dq(v); else if (c === "T" || c === "U") { const m = num(v); if (!isNaN(m)) cur.m = m; } else if (c === "P") cur.p = v; else if (c === "M") cur.memo = v; else if (c === "N") cur.n = v;
    }
    if (cur.date && cur.m) o.lignes.push(ligne(cur.date, cur.m, [cur.p, cur.memo].filter(Boolean).join(" · "), cur.n));
    return bornes(o);
  };

  // ---------- MT940 ----------
  const mt940 = t => {
    const o = { format: "MT940", lignes: [] };
    // regroupe les champs :xx: (un champ peut tenir sur plusieurs lignes)
    const champs = []; for (const raw of t.replace(/\r/g, "").split("\n")) { const m = raw.match(/^:(\d{2}[A-Z]?):(.*)$/); if (m) champs.push([m[1], m[2]]); else if (champs.length && raw.trim() && !/^-\}?$/.test(raw.trim()) && !/^\{/.test(raw)) champs[champs.length - 1][1] += "\n" + raw; }
    const d6 = s => { const m = String(s).match(/^(\d{2})(\d{2})(\d{2})/); return m ? iso(2000 + +m[1], m[2], m[3]) : ""; };
    const solde = v => { const m = v.match(/^([CD])(\d{6})([A-Z]{3})([\d,\.]+)/); if (!m) return null; o.devise = o.devise || m[3]; return { date: d6(m[2]), s: r2((m[1] === "D" ? -1 : 1) * num(m[4])) }; };
    let enCours = null;
    for (const [k, v] of champs) {
      if (k === "25") o.compte = v.trim();
      else if (k === "60F" || k === "60M") { const s = solde(v); if (s && o.soldeInitial == null) { o.soldeInitial = s.s; o.dateDebut = s.date; } }
      else if (k === "62F" || k === "62M") { const s = solde(v); if (s) { o.soldeFinal = s.s; o.dateFin = s.date; } }
      else if (k === "61") {
        const m = v.match(/^(\d{6})(\d{4})?(R?[CD])([A-Z])?([\d,]+)([A-Z]\w{3})?([^\n/]*)(?:\/\/([^\n]*))?\n?([\s\S]*)$/);
        if (!m) { enCours = null; continue; }
        const sens = m[3] === "C" || m[3] === "RD" ? 1 : -1; const mt = num(m[5]); if (isNaN(mt)) { enCours = null; continue; }
        enCours = ligne(d6(m[1]), sens * mt, net(m[9] || ""), net(m[7] || m[8] || "")); if (enCours.ref === "NONREF") enCours.ref = ""; o.lignes.push(enCours);
      } else if (k === "86" && enCours) {
        // champ d'information : sous-champs ?20 à ?29 (libellé), ?32/?33 (nom) selon les banques ; sinon texte libre
        let s = v.replace(/\n/g, ""); if (/\?2\d/.test(s)) { const parts = []; s.replace(/\?(\d{2})([^?]*)/g, (_, c, x) => { if (/^2\d|^3[23]$/.test(c)) parts.push(x); return ""; }); s = parts.join(" "); }
        s = s.replace(/\/(EREF|KREF|MREF|CRED|SVWZ|ABWA|REMI|ORDP|BENM|NAME|ADDR|USTD)\//g, " ").replace(/^\d{3}~?/, "");
        enCours.lib = net([enCours.lib, s].filter(Boolean).join(" · ")); enCours = null;
      }
    }
    return bornes(o);
  };

  // ---------- CAMT.053 (ISO 20022) ----------
  const camt = t => {
    const o = { format: "CAMT.053", lignes: [] };
    const sansNs = t.replace(/<(\/?)[\w-]+:/g, "<$1");
    const tag = (b, n) => { const m = b.match(new RegExp("<" + n + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + n + ">")); return m ? m[1] : ""; };
    const txt = s => ent(String(s).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    const dt = b => { const s = txt(tag(b, "Dt") || tag(b, "DtTm")); const m = s.match(/(\d{4})-(\d{2})-(\d{2})/); return m ? iso(m[1], m[2], m[3]) : ""; };
    const iban = tag(tag(sansNs, "Acct"), "IBAN") || txt(tag(tag(tag(sansNs, "Acct"), "Othr"), "Id")); o.compte = txt(iban);
    for (const b of sansNs.split("<Bal>").slice(1).map(x => x.split("</Bal>")[0])) {
      const cd = txt(tag(tag(b, "CdOrPrtry"), "Cd")); const amt = tag(b, "Amt"); const v = num(txt(amt)); if (isNaN(v)) continue; const cur = (amt.match(/Ccy="(\w+)"/) || [])[1];
      const ccy = (b.match(/<Amt[^>]*Ccy="(\w+)"/) || [])[1]; o.devise = o.devise || ccy || cur;
      const s = r2((txt(tag(b, "CdtDbtInd")) === "DBIT" ? -1 : 1) * v);
      if (cd === "OPBD" || cd === "PRCD") { o.soldeInitial = s; o.dateDebut = dt(b); } if (cd === "CLBD") { o.soldeFinal = s; o.dateFin = dt(b); }
    }
    for (const b of sansNs.split("<Ntry>").slice(1).map(x => x.split("</Ntry>")[0])) {
      if (/<Sts>\s*(<Cd>)?\s*PDNG/.test(b)) continue; // écritures en attente : ignorées
      const amt = (b.match(/<Amt[^>]*>([^<]+)<\/Amt>/) || [])[1]; const v = num(amt); if (isNaN(v)) continue;
      const date = dt(tag(b, "BookgDt")) || dt(tag(b, "ValDt")); if (!date) continue;
      const sens = txt(tag(b, "CdtDbtInd")) === "DBIT" ? -1 : 1;
      const ustrd = [...b.matchAll(/<Ustrd>([\s\S]*?)<\/Ustrd>/g)].map(m => txt(m[1])).join(" ");
      const partie = sens > 0 ? tag(b, "Dbtr") : tag(b, "Cdtr"); const nom = txt(tag(partie, "Nm"));
      const lib = [nom, ustrd || txt(tag(b, "AddtlNtryInf")) || txt(tag(b, "AddtlTxInf"))].filter(Boolean).join(" · ");
      o.lignes.push(ligne(date, sens * v, lib, txt(tag(b, "AcctSvcrRef")) || txt(tag(b, "EndToEndId")).replace(/^NOTPROVIDED$/, "") || txt(tag(b, "NtryRef"))));
    }
    return bornes(o);
  };

  const R = root.RELEVES = {
    formats: "OFX, QFX, QIF, MT940, CAMT.053 (XML) ou CSV",
    accept: ".csv,.txt,.ofx,.qfx,.qif,.sta,.940,.mt940,.xml,.camt,.053",
    detecter: (t, nom) => {
      const s = String(t || "").slice(0, 4000); const n = String(nom || "").toLowerCase();
      if (/OFXHEADER|<OFX>/i.test(s) || /\.(ofx|qfx)$/.test(n)) return "OFX";
      if (/BkToCstmrStmt|camt\.05[234]/i.test(s)) return "CAMT";
      if (/^\s*!Type:/im.test(s) || /\.qif$/.test(n)) return "QIF";
      if (/:20:[\s\S]*:(25|60F|61):/.test(s) || /\.(sta|940|mt940)$/.test(n)) return "MT940";
      return "";
    },
    lire: (t, nom) => {
      t = String(t || "").replace(/^﻿/, ""); const f = R.detecter(t, nom); if (!f) return null;
      const o = f === "OFX" ? ofx(t) : f === "CAMT" ? camt(t) : f === "QIF" ? qif(t) : mt940(t);
      o.lignes = o.lignes.filter(l => l.date && (l.debit || l.credit));
      if (o.soldeInitial != null && o.soldeFinal != null) o.ecartSoldes = r2(o.soldeInitial + o.lignes.reduce((a, l) => a + l.credit - l.debit, 0) - o.soldeFinal);
      return o;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);

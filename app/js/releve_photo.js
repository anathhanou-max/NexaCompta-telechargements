/* NexaCompta — relevé bancaire en photo ou en PDF scanné : lu en ligne, page par page, puis contrôlé ici.
   RELEVE_PHOTO.assembler(pages) est pur : dates, montants, sens des opérations vérifiés avec le solde de chaque ligne et avec les soldes du relevé. */
(function (root) {
  "use strict";
  const RP = {}; const r2 = x => Math.round(x * 100) / 100;
  const num = v => { if (typeof v === "number") return isFinite(v) ? v : null; let s = String(v == null ? "" : v).replace(/[^\d,.()+-]/g, ""); if (!/\d/.test(s)) return null; const neg = /^\(|^-|-$/.test(s); s = s.replace(/[()+-]/g, "");
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else if (/\.\d{1,2}$/.test(s)) s = s.replace(/,/g, ""); else s = s.replace(/[.,]/g, ""); const n = parseFloat(s); return isNaN(n) ? null : neg ? -n : n; };
  const iso = s => { s = String(s || "").trim(); let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s), y, mo, j; if (m) [, y, mo, j] = m; else if ((m = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{2,4})$/.exec(s))) { [, j, mo, y] = m; if (y.length === 2) y = "20" + y; } else return ""; const d = new Date(Date.UTC(+y, +mo - 1, +j)); return d.getUTCMonth() === +mo - 1 && d.getUTCDate() === +j && +y > 1990 ? d.toISOString().slice(0, 10) : ""; };
  RP.num = num; RP.iso = iso;
  // pages : [{ solde_initial, solde_final, devise, compte, banque, lignes: [[date, libellé, référence, débit, crédit, solde]] }] dans l'ordre du relevé
  RP.assembler = pages => {
    const P = pages.filter(p => p && Array.isArray(p.lignes)); const R = { format: "photo", lignes: [], devise: "", compte: "", corriges: 0 }; const un = k => (P.find(p => p[k]) || {})[k] || "";
    R.devise = String(un("devise")).toUpperCase().replace("FCFA", "XOF").replace("CFA", "XOF").slice(0, 3); R.compte = String(un("compte")).slice(0, 40);
    const si = P.map(p => num(p.solde_initial)).find(x => x !== null), sf = P.map(p => num(p.solde_final)).filter(x => x !== null).pop(); if (si !== undefined) R.soldeInitial = si; if (sf !== undefined) R.soldeFinal = sf;
    let prec = si === undefined ? null : si; const vues = new Set();
    P.forEach((p, ip) => { for (const L of p.lignes) { if (!Array.isArray(L)) continue; const [da, li, re, de, cr, so] = L; let d = Math.abs(num(de) || 0), c = Math.abs(num(cr) || 0); const solde = num(so); if (!d && !c) continue; // reports, totaux, lignes de solde
        const o = { date: iso(da), lib: String(li || "").replace(/\s+/g, " ").trim().slice(0, 200), ref: String(re || "").trim().slice(0, 60), debit: r2(d), credit: r2(c), doutes: [], page: ip + 1 };
        const cle = [o.date, o.lib, o.debit, o.credit, solde].join("|"); if (solde !== null && vues.has(cle) && ip) continue; vues.add(cle); // même ligne photographiée sur deux pages qui se recouvrent
        if (d && c) o.doutes.push("débit et crédit sur la même ligne");
        if (solde !== null && prec !== null) { const ecart = r2(solde - prec); if (Math.abs(ecart - (c - d)) >= 0.02) { if (!(d && c) && Math.abs(ecart - (d - c)) < 0.02) { o.debit = r2(c); o.credit = r2(d); R.corriges++; } else o.doutes.push("ne correspond pas au solde (" + ecart.toLocaleString("fr-FR") + " attendu)"); } }
        if (solde !== null) prec = solde; else if (prec !== null) prec = r2(prec + o.credit - o.debit);
        if (!o.date) o.doutes.push("date illisible"); if (!o.lib) o.doutes.push("libellé illisible"); R.lignes.push(o); } });
    return RP.controler(R); };
  RP.controler = R => { const ds = R.lignes.map(l => l.date).filter(Boolean).sort(); R.dateDebut = ds[0] || ""; R.dateFin = ds[ds.length - 1] || ""; const mvt = R.lignes.reduce((s, l) => s + l.credit - l.debit, 0);
    delete R.ecartSoldes; if (R.soldeInitial != null && R.soldeFinal != null) { const e = r2(R.soldeInitial + mvt - R.soldeFinal); if (Math.abs(e) >= 0.02) R.ecartSoldes = e; } R.nbDoutes = R.lignes.filter(l => l.doutes.length).length; return R; };
  const base64 = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = () => ko(new Error("Fichier illisible.")); r.readAsDataURL(f); });
  RP.lire = async (D, fichiers, suivi) => {
    if (!navigator.onLine) throw new Error("La lecture d'une photo demande Internet. Réessayez une fois connecté."); if (window.SYNC && SYNC.lectureEnLigne && !SYNC.lectureEnLigne()) throw new Error(SYNC.MSG_LECTURE); if (!window.SYNC || !SYNC.peutAnalyser || !SYNC.peutAnalyser()) throw new Error("La lecture d'une photo demande un compte connecté : Paramètres › Synchronisation.");
    if (fichiers.length > 20) throw new Error("20 pages au plus à la fois."); const R = new Array(fichiers.length); let k = 0, faits = 0;
    const un = async () => { while (k < fichiers.length) { const i = k++, f = fichiers[i]; const pdf = /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name || ""); const data = pdf ? await base64(f) : (await SCAN.preparer(f)).dataUrl.split(",")[1];
      if (data.length > 9e6) throw new Error("La page " + (i + 1) + " est trop lourde (6 Mo au plus)."); const j = await SYNC.analyserPiece({ action: "releve", type: pdf ? "application/pdf" : "image/jpeg", data, pays: D.pays, devise: D.devise }); if (!j || !j.releve) throw new Error((j && j.erreur) || "La page " + (i + 1) + " n'a pas pu être lue.");
      R[i] = j.releve; suivi && suivi(++faits, fichiers.length); } };
    await Promise.all([un(), un(), un()].slice(0, Math.min(3, fichiers.length))); const A = RP.assembler(R); if (!A.lignes.length) throw new Error("Aucune opération trouvée. Reprenez la photo bien à plat, avec une page entière et nette."); return A; };
  root.RELEVE_PHOTO = RP; if (typeof module !== "undefined" && module.exports) module.exports = RP;
})(typeof window !== "undefined" ? window : globalThis);

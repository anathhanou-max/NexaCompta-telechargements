/* NexaCompta — écran « Autres impôts et taxes » : patente, licences, taxe foncière, taxe sur les véhicules, taxe du sport,
   acomptes et impôt sur le résultat, impôts libres. Calcul selon le texte, écriture de charge, paiements par échéance. */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES, AI = window.AUTRES_IMPOTS;
  const d = () => S.cur;
  const an = D => +String(D.exoDebut).slice(0, 4);
  const pieceOk = (D, id) => id && D.pieces[id] && !D.pieces[id]._del;
  const recs = D => Object.values(D.declarations || {}).filter(r => r && !r._del && r.type === "AIT" && r.annee === an(D));
  const recDe = (D, id) => { const r = (D.declarations || {})[id]; return r && !r._del ? r : null; };
  const sauver = (D, r) => S.put("declarations", r, { silent: true });
  const etatEch = (D, e) => pieceOk(D, e.paiement) ? ["Payée", "sg"] : E.today() > e.date ? ["En retard", "sr"] : ["À payer", "so"];
  const verifDate = (D, date) => { if (date < D.exoDebut || date > D.exoFin) throw new Error("Cette date est hors de l'exercice ouvert (" + U.d(D.exoDebut) + " – " + U.d(D.exoFin) + ") : comptabilisez-la dans le dossier de l'exercice concerné."); if (D.cloture && date <= D.cloture) throw new Error("Cette période est clôturée."); };

  P.ait = { render(host) {
    const D = d(); const y = an(D); const defs = AI.liste(D); const R = recs(D);
    const lignes = [...defs.map(def => ({ def, r: R.find(x => x.code === def.code) })), ...R.filter(x => x.code.startsWith("LIBRE")).map(r => ({ def: { ...AI.libre, lib: (r.vals || {}).nom || "Autre impôt" }, r }))];
    const tot = R.reduce((s, r) => s + (r.total || 0), 0), paye = R.reduce((s, r) => s + (r.echeances || []).filter(e => pieceOk(D, e.paiement)).reduce((a, e) => a + e.montant, 0), 0);
    const prochaines = R.flatMap(r => (r.echeances || []).filter(e => !pieceOk(D, e.paiement)).map(e => ({ ...e, lib2: r.lib }))).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 4);
    host.innerHTML = A.entete("Autres impôts et taxes", "Exercice " + y + " · impôts annuels et périodiques calculés selon le code des impôts du pays ; tous les montants restent modifiables", U.btn("+ Autre impôt ou taxe", "pri", "libre")) +
      `<div class="kpis"><div class="kpi"><small>Total calculé</small><b>${U.m(tot)}</b></div><div class="kpi"><small>Déjà payé</small><b>${U.m(paye)}</b></div><div class="kpi"><small>Reste à payer</small><b>${U.m(tot - paye)}</b></div>
        <div class="kpi"><small>Prochaines échéances</small>${prochaines.length ? prochaines.map(e => `<div class="sm" style="font-weight:400;font-size:12.5px;line-height:1.5">${U.d(e.date)} · ${U.esc(e.lib2)} · <span style="font-weight:600">${U.m(e.montant)}</span></div>`).join("") : `<div class="sm mut">Aucune</div>`}</div></div>` +
      lignes.map(({ def, r }) => carte(D, def, r)).join("") +
      `<p class="mut sm">Les impôts propres au pays sont proposés automatiquement ; utilisez « Autre impôt ou taxe » pour tout le reste (droits de timbre, taxe de séjour, taxes communales…). Les écritures sont passées au journal des opérations diverses et au journal de trésorerie choisi.</p>`;
    host.onclick = e => A.action(async () => {
      const b = e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act, code = b.dataset.code, id = b.dataset.id;
      if (a === "libre") return calculer(D, "LIBRE", null);
      if (a === "calc") return calculer(D, code, id ? recDe(D, id) : null);
      if (a === "charge") return comptabiliser(D, recDe(D, id));
      if (a === "payer") return payer(D, recDe(D, id), +b.dataset.i);
      if (a === "suppr") return supprimer(D, recDe(D, id));
    });
  } };

  const carte = (D, def, r) => {
    const ch = r && pieceOk(D, r.charge);
    const corps = r ? `<div class="g2e"><table class="t"><tbody>${(r.detail || []).map(([l, m]) => `<tr><td>${U.esc(l)}</td><td class="r">${U.m(m)}</td></tr>`).join("")}<tr class="tot"><td>Montant ${def.type === "acompte" ? "de référence" : "dû"}</td><td class="r">${U.m(r.total)}</td></tr></tbody></table>
        <table class="t"><thead><tr><th>Échéance</th><th></th><th class="r">Montant</th><th>État</th><th></th></tr></thead><tbody>${(r.echeances || []).map((e, i) => { const [s, k] = etatEch(D, e); return `<tr><td>${U.d(e.date)}</td><td class="sm">${U.esc(e.lib || "")}</td><td class="r">${U.m(e.montant)}</td><td><span class="decst ${k}">${s}</span></td><td class="r">${pieceOk(D, e.paiement) ? `<span class="mut sm">${U.esc(D.pieces[e.paiement].num)}</span>` : U.btn("Payer", "ghost sm", "payer", `data-id="${U.esc(r.id)}" data-i="${i}"`)}</td></tr>`; }).join("") || `<tr><td colspan="5" class="mut">${def.code === "IS" ? "Le solde se paie avec la déclaration de résultat (exercice suivant)." : "Aucune échéance."}</td></tr>`}</tbody></table></div>` : `<p class="mut sm">${U.esc(def.per || "")}</p>`;
    const btns = [U.btn(r ? "Modifier le calcul" : "Calculer", r ? "sec sm" : "pri sm", "calc", `data-code="${def.code === "LIBRE" || def.libre ? "LIBRE" : def.code}"${r ? ` data-id="${r.id}"` : ""}`)];
    if (r && def.type !== "acompte" && r.total > 0) btns.push(U.btn(ch ? "Charge comptabilisée ✓ (" + D.pieces[r.charge].num + ")" : "Comptabiliser la charge", ch ? "ghost sm" : "sec sm", "charge", `data-id="${r.id}"`));
    if (r) btns.push(U.btn("Supprimer", "ghost sm", "suppr", `data-id="${r.id}"`));
    return `<div class="card form" style="margin-bottom:12px"><div class="ch" style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap"><span>${U.esc(def.lib)}</span>${def.art ? `<small class="mut">${U.esc(def.art)}</small>` : ""}<span class="grow"></span>${r ? `<b>${U.m(r.total)}</b>` : ""}</div>${r ? `<p class="mut sm" style="margin:0 0 8px">${U.esc(def.per || "")}</p>` : ""}${corps}<div class="btl" style="margin-top:8px">${btns.join("")}</div></div>`;
  };

  const calculer = async (D, code, old) => {
    const def = AI.def(D, code); const vals0 = (old && old.vals) || {};
    let apercu = null;
    const v = await U.modal({ title: (old && old.lib) || def.lib, sub: (def.art ? def.art + " · " : "") + "exercice " + an(D), w: 760, fields: def.champs(D, vals0), ok: "Enregistrer le calcul",
      after: `<div id="aitap" class="card" style="margin-top:10px;padding:10px"></div>`,
      onChange: (k, x, md) => { try { const vals = U.formVals(md); apercu = AI.calculer(D, code, vals); md.querySelector("#aitap").innerHTML = `<b>Montant : ${U.m(apercu.total)}</b>${apercu.echeances.length ? " · " + apercu.echeances.map(e => U.d(e.date) + " : " + U.m(e.montant)).join(" · ") : ""}`; } catch (e) {} },
      onSave: vals => { if (def.libre && !String(vals.nom || "").trim()) return "Indiquez le nom de l'impôt."; return true; } });
    if (!v) return;
    const c = AI.calculer(D, code, v); const id = old ? old.id : "AIT-" + (code === "LIBRE" ? "LIBRE" + E.uid().slice(0, 6) : code) + "-" + an(D);
    // les paiements déjà faits sont conservés sur les échéances de même date
    const ancEch = (old && old.echeances) || []; const ech = c.echeances.map(e => { const o = ancEch.find(x => x.date === e.date && pieceOk(D, x.paiement)); return o ? { ...e, paiement: o.paiement } : { ...e, paiement: "" }; });
    sauver(D, { ...(old || {}), id, type: "AIT", code: code === "LIBRE" ? (old ? old.code : "LIBRE-" + id.slice(10)) : code, annee: an(D), lib: def.libre ? v.nom : def.lib, vals: v, total: c.total, detail: c.detail, echeances: ech, compteCharge: c.compteCharge, compteDette: c.compteDette, compteAcompte: c.compteAcompte, nature: c.type });
    if (old && pieceOk(D, old.charge) && old.total !== c.total) U.toast("Montant modifié : pensez à recomptabiliser la charge.", "info");
    A.route();
  };

  const comptabiliser = async (D, r) => {
    if (pieceOk(D, r.charge)) { if (!(await U.confirm("Supprimer l'écriture de charge " + D.pieces[r.charge].num + " ?", "Supprimer", true))) return; S.del("pieces", r.charge); sauver(D, { ...r, charge: "" }); A.route(); return; }
    const v = await U.modal({ title: "Comptabiliser · " + r.lib, w: 520, fields: [{ k: "date", l: "Date de l'écriture", t: "date", v: r.code === "IS" ? D.exoFin : (r.echeances[0] || {}).date && (r.echeances[0].date <= D.exoFin) ? D.exoDebut > r.echeances[0].date ? D.exoDebut : r.echeances[0].date : D.exoFin, req: 1 },
      { k: "charge", l: "Compte de charge", v: r.compteCharge, req: 1, w: "half" }, { k: "dette", l: "Compte de dette (État, commune)", v: r.compteDette, req: 1, w: "half" }], ok: "Comptabiliser" });
    if (!v) return; verifDate(D, v.date); const lib = r.lib + " " + r.annee;
    const ecr = { jrn: E.jrnDefaut(D, "od"), date: v.date, lib, lignes: [{ compte: v.charge, d: r.total, c: 0, lib }, { compte: v.dette, d: 0, c: r.total, lib }] };
    S.assurerComptes([v.charge, v.dette]); const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(err[0]);
    const pc = S.posterAuto(ecr, { type: "Impôt " + r.code, num: String(r.annee) }); sauver(D, { ...r, charge: pc.id, compteCharge: v.charge, compteDette: v.dette }); U.toast("Écriture " + pc.num + " passée."); A.route();
  };

  const payer = async (D, r, i) => {
    const e = r.echeances[i]; if (!e) return;
    const tresos = Object.values(D.plan).filter(x => !x._del && x.actif !== false && /^5[0-9]/.test(x.id) && x.id.length >= 3 && !/^5(0|9)/.test(x.id)).sort((a, b) => a.id < b.id ? -1 : 1);
    const acompte = r.nature === "acompte"; const contre = acompte ? r.compteAcompte : pieceOk(D, r.charge) ? r.compteDette : r.compteCharge;
    const v = await U.modal({ title: "Paiement · " + r.lib, sub: (e.lib || "") + " · échéance du " + U.d(e.date), w: 560, fields: [{ k: "date", l: "Date du paiement", t: "date", v: E.today() > D.exoFin ? D.exoFin : E.today() < D.exoDebut ? D.exoDebut : E.today(), req: 1 },
      { k: "treso", l: "Payé depuis", t: "sel", o: tresos.map(x => ({ v: x.id, t: x.id + " · " + x.lib })), w: "half" }, { k: "montant", l: "Montant", t: "num", v: e.montant, w: "half" },
      { k: "contre", l: acompte ? "Compte d'acompte d'impôt" : pieceOk(D, r.charge) ? "Compte de dette soldé" : "Compte de charge (la charge n'est pas encore comptabilisée)", v: contre, w: "full" }], ok: "Enregistrer le paiement" });
    if (!v) return; verifDate(D, v.date); const mt = E.round(E.num(v.montant), E.dec(D)); if (!(mt > 0)) throw new Error("Montant invalide.");
    const lib = "Paiement " + r.lib + (e.lib ? " · " + e.lib : "");
    const ecr = { jrn: E.journalTreso(D, v.treso), date: v.date, lib, lignes: [{ compte: v.contre, d: mt, c: 0, lib }, { compte: v.treso, d: 0, c: mt, lib }] };
    S.assurerComptes([v.contre]); const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(err[0]);
    const pc = S.posterAuto(ecr, { type: "Paiement impôt " + r.code, num: String(r.annee) });
    const ech = r.echeances.map((x, k) => k === i ? { ...x, paiement: pc.id } : x); sauver(D, { ...r, echeances: ech }); U.toast("Paiement comptabilisé : " + pc.num); A.route();
  };

  const supprimer = async (D, r) => {
    const lies = [r.charge, ...(r.echeances || []).map(e => e.paiement)].filter(id => pieceOk(D, id));
    if (!(await U.confirm("Supprimer le calcul « " + r.lib + " »" + (lies.length ? " et ses " + lies.length + " écriture(s) ?" : " ?"), "Supprimer", true))) return;
    for (const id of lies) S.del("pieces", id); S.del("declarations", r.id); A.route();
  };
})();

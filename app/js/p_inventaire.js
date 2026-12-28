/* NexaCompta — Magasin › Inventaires : campagnes d'inventaire physique, de la préparation au rapport d'inventaire.
   Préparation (magasin, date, nature, périmètre, double comptage) → fiches de comptage à l'aveugle → saisie des comptages (code-barres) →
   recomptage des écarts entre compteurs → comptage terminé → validation par un responsable (ajustements au CMUP, dépréciation des
   articles abîmés ou périmés) → rapport d'inventaire (procès-verbal, état valorisé, à reporter au livre d'inventaire). */
(function () {
  const S = window.STORE, E = window.ENGINE, U = window.UI, A = window.APP, P = window.PAGES, CM = window.COMMERCE;
  const d = () => S.cur;
  const qf = x => x == null ? "" : E.fmt(E.num(x), 2).replace(/,00$/, "");
  const ETAPES = ["Préparée", "En comptage", "Comptage terminé", "Validée"];

  P.inv = { render(host) {
    const id = P._invId && CM.doc(P._invId) ? P._invId : null;
    if (id) return fiche(host, CM.doc(id));
    const L = CM.docs("CI").map(c => ({ ...c, mag: CM.nomDepot(c.depot), nat: CM.NATURES_INV[c.nature] || c.nature, n: c.lignes.length, ecart: c.statut === "Validée" ? (c.excedents || 0) + (c.manquants || 0) : null }));
    const ann = CM.docs("CI").filter(c => c.statut === "Validée" && c.nature === "annuel" && c.date >= d().exoDebut && c.date <= d().exoFin);
    host.innerHTML = A.entete("Inventaires", "Inventaire physique des magasins : comptage, écarts, ajustements, dépréciations et rapport d'inventaire", CM.peutInventaire() ? U.btn("+ Nouvel inventaire", "pri", "new") : "") +
      (P.banniereNegatifs ? P.banniereNegatifs() : "") +
      `${ann.length ? "" : `<p class="banner info">Inventaire annuel de l'exercice : aucun n'est encore validé. Le droit comptable OHADA impose un inventaire physique au moins une fois par exercice ; il sert à la variation de stock de la clôture.</p>`}<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "inventaires", rows: L, sort: 0, dir: -1, onOpen: x => { P._invId = x; A.route(); },
      chips: [{ t: "Tous" }, { t: "En cours", f: r => ["Préparée", "En comptage", "Comptage terminé"].includes(r.statut) }, { t: "Validés", f: r => r.statut === "Validée" }],
      cols: [{ k: "num", t: "N°", mono: 1 }, { k: "date", t: "Date", f: r => U.d(r.date) }, { k: "mag", t: "Magasin" }, { k: "nat", t: "Nature" }, { k: "n", t: "Lignes", al: "r" }, { k: "ecart", t: "Écart net", al: "r", f: r => r.ecart == null ? "" : U.m(r.ecart) }, { k: "statut", t: "État", al: "c", f: r => U.pill(r.statut) }] });
    const nb = host.querySelector("[data-act=new]"); if (nb) nb.onclick = () => A.action(nouvelle);
  } };

  const nouvelle = async () => { const D = d(); const cats = [...new Set(S.vals("articles").map(a => a.categorie).filter(Boolean))].sort();
    const v = await U.modal({ title: "Nouvel inventaire", sub: "Le stock théorique est figé à la date du comptage quand vous ouvrez le comptage", w: 620,
      fields: [{ k: "depot", l: "Magasin", t: "sel", o: CM.depots().map(x => ({ v: x.id, t: x.nom })), w: "half" }, { k: "date", l: "Date du comptage", t: "date", v: E.today(), w: "q" },
        { k: "nature", l: "Nature", t: "sel", o: Object.entries(CM.NATURES_INV).map(([v2, t]) => ({ v: v2, t })), v: "tournant", w: "q" },
        ...(cats.length ? [{ k: "cat", l: "Périmètre", t: "sel", o: [{ v: "", t: "Tous les articles stockés" }, ...cats.map(c => ({ v: c, t: "Rayon : " + c }))], w: "half" }] : []),
        { k: "equipe", l: "Équipe de comptage", w: "half", ph: "ex. Awa, Koffi" }, { k: "double", l: "Double comptage (deux équipes, recomptage des différences)", t: "chk", w: "full" }], ok: "Préparer l'inventaire" });
    if (!v) return; const c = CM.campagne({ depot: v.depot, date: v.date, nature: v.nature, categories: v.cat ? [v.cat] : [], equipe: v.equipe, doubleComptage: !!v.double }); P._invId = c.id; A.route(); };

  const fiche = (host, c) => { const D = d(); const L = c.statut === "Validée" ? c.lignes : CM.ecartsInventaire(c); const ouvert = c.statut === "En comptage"; const dbl = c.doubleComptage;
    const etape = ETAPES.indexOf(c.statut); const resp = CM.responsable();
    const nbEcarts = L.filter(l => l.ecart != null && Math.abs(l.ecart) > 1e-9).length, nonCompte = L.filter(l => l.retenu == null).length, recompter = L.filter(l => CM.aRecompter(l, c)).length;
    const valEcart = L.reduce((t, l) => t + (l.valeurEcart || 0), 0), dep = L.reduce((t, l) => t + (l.depreciation || 0), 0);
    const btn = []; if (c.statut === "Préparée") btn.push(U.btn("Ouvrir le comptage", "pri", "ouv")); if (ouvert || c.statut === "Comptage terminé") btn.push(U.btn("Fiches de comptage", "sec", "fic"));
    if (ouvert) btn.push(U.btn("Terminer le comptage", "pri", "ter")); if (c.statut === "Comptage terminé") { btn.push(U.btn("Rouvrir le comptage", "sec", "rou")); if (resp) btn.push(U.btn("Valider l'inventaire", "pri", "val")); }
    if (c.statut === "Validée") { btn.push(U.btn("Rapport d'inventaire", "pri", "rap"), U.btn("État valorisé (CSV)", "sec", "csv")); if (c.nature === "annuel" && P.stk && P.stk.variation) btn.push(U.btn("Variation de stock de la clôture", "sec", "var")); }
    if (!["Validée", "Annulée"].includes(c.statut) && CM.peutInventaire()) btn.push(U.btn("Annuler", "dan", "ann"));
    host.innerHTML = A.entete("Inventaire " + c.num, CM.nomDepot(c.depot) + " · " + (CM.NATURES_INV[c.nature] || "") + " · comptage du " + U.d(c.date) + (c.equipe ? " · équipe : " + U.esc(c.equipe) : "") + (dbl ? " · double comptage" : "") + " · CMUP", `${U.btn("← Inventaires", "sec", "ret")}${btn.join("")}`) +
      `<div class="inv-etapes">${ETAPES.map((e, i) => `<span class="${i < etape ? "fait" : i === etape ? "on" : ""}">${i + 1}. ${e}</span>`).join("")}${c.statut === "Annulée" ? `<span class="on">Annulée</span>` : ""}</div>
      <div class="kpis"><div class="card kpi"><small>Lignes</small><b>${L.length}</b><span>${nonCompte} non comptée(s)${recompter ? " · " + recompter + " à recompter" : ""}</span></div>${CM.voitCouts() && !(c.aveugle && ouvert) ? `<div class="card kpi"><small>Valeur théorique</small><b>${U.m(c.valeurTheorique || 0)}</b><span>stock figé à l'ouverture</span></div><div class="card kpi"><small>Écart en valeur</small><b class="${valEcart < 0 ? "r" : ""}">${U.m(valEcart)}</b><span>${nbEcarts} écart(s)</span></div><div class="card kpi"><small>Dépréciation</small><b>${U.m(dep)}</b><span>articles abîmés ou périmés</span></div>` : ""}</div>
      ${ouvert ? `<div class="cbzone"><input class="cbchamp" id="invcb" style="width:min(520px,100%)" placeholder="Code-barres : scannez, la quantité s'ajoute au ${dbl ? "comptage choisi" : "comptage"}" autocomplete="off">${dbl ? `<select id="invpass"><option value="c1">1er comptage</option><option value="c2">2e comptage</option><option value="c3">Recomptage</option></select>` : ""}</div>` : ""}
      <div class="card"><table class="t inv-lignes"><thead><tr><th>Article</th><th>Lot</th>${c.aveugle && ouvert ? "" : `<th class="r">Théorique</th>`}<th class="r">${dbl ? "1er comptage" : "Compté"}</th>${dbl ? `<th class="r">2e comptage</th><th class="r">Recomptage</th>` : ""}<th class="r">Retenu</th>${c.aveugle && ouvert ? "" : `<th class="r">Écart</th>${CM.voitCouts() ? `<th class="r">Valeur écart</th>` : ""}`}<th>État</th><th>Motif</th></tr></thead><tbody>
      ${L.map((l, i) => { const ed = ouvert; const inp = (k) => ed ? `<input class="r" data-i="${i}" data-k="${k}" inputmode="decimal" value="${l[k] == null ? "" : qf(l[k]).replace(/\s/g, "")}" style="width:76px">` : qf(l[k]);
        return `<tr class="${CM.aRecompter(l, c) ? "inv-rec" : ""}"><td>${U.esc(l.des)}<br><span class="mut sm">${U.esc(l.code)} · ${U.esc(l.unite)}</span></td><td>${U.esc(l.lot || "")}${l.peremption ? `<br><span class="mut sm">${U.d(l.peremption)}</span>` : ""}</td>${c.aveugle && ouvert ? "" : `<td class="r">${qf(l.theo)}</td>`}<td class="r">${inp("c1")}</td>${dbl ? `<td class="r">${inp("c2")}</td><td class="r">${CM.aRecompter(l, c) || l.c3 != null ? inp("c3") : ""}</td>` : ""}<td class="r"><b>${qf(l.retenu)}</b></td>${c.aveugle && ouvert ? "" : `<td class="r ${l.ecart < 0 ? "r" : ""}">${qf(l.ecart)}</td>${CM.voitCouts() ? `<td class="r">${l.valeurEcart == null ? "" : U.m(l.valeurEcart)}</td>` : ""}`}
          <td>${ed || c.statut === "Comptage terminé" ? `<select data-i="${i}" data-k="etat">${Object.entries(CM.ETATS_ART).map(([k, t]) => `<option value="${k}" ${l.etat === k ? "selected" : ""}>${t}</option>`).join("")}</select>` : U.esc(CM.ETATS_ART[l.etat] || "")}</td>
          <td>${ed || c.statut === "Comptage terminé" ? `<input data-i="${i}" data-k="motif" value="${U.esc(l.motif || "")}" placeholder="${l.ecart ? "explication de l'écart" : ""}" style="width:100%">` : U.esc(l.motif || "")}</td></tr>`; }).join("") || `<tr><td colspan="9" class="mut">Ouvrez le comptage pour figer le stock théorique et lister les articles.</td></tr>`}</tbody></table></div>`;
    host.onchange = e => A.action(() => { const t = e.target; if (t.dataset.i === undefined) return; const i = +t.dataset.i, k = t.dataset.k;
      if (["c1", "c2", "c3"].includes(k)) CM.saisirComptage(c.id, i, { [k]: String(t.value).trim() === "" ? null : String(t.value).replace(",", ".") });
      else { if (c.statut === "Comptage terminé") { const x = CM.doc(c.id); const LL = x.lignes.slice(); LL[i] = { ...LL[i], [k]: t.value }; S.put("commerce", { ...x, lignes: LL }); } else CM.saisirComptage(c.id, i, { [k]: t.value }); }
      A.route(); });
    const cb = host.querySelector("#invcb"); if (cb) { cb.focus(); cb.onkeydown = e => { if (e.key !== "Enter" || !cb.value.trim()) return; e.preventDefault(); const v = cb.value.trim(); cb.value = ""; A.action(() => { CM.compterParCode(c.id, v, 1, (host.querySelector("#invpass") || {}).value || "c1"); A.route(); }); }; }
    host.querySelector(".ph").onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "ret") { P._invId = null; return A.route(); }
      if (a === "ouv") { CM.ouvrirComptage(c.id); U.toast("Comptage ouvert : stock théorique figé au " + U.d(c.date) + "."); return A.route(); }
      if (a === "fic") return fichesComptage(CM.doc(c.id));
      if (a === "ter") { CM.terminerComptage(c.id); U.toast("Comptage terminé : vérifiez les écarts, puis faites valider par un responsable."); return A.route(); }
      if (a === "rou") { CM.rouvrirComptage(c.id); return A.route(); }
      if (a === "val") { const v = await U.modal({ title: "Valider l'inventaire " + c.num, sub: nbEcarts + " écart(s) · " + E.fmt(valEcart) + " · dépréciation " + E.fmt(dep) + " : les ajustements de stock sont passés au coût moyen" + (dep ? ", la dépréciation en écriture (6593 / 391)" : ""), w: 560,
          fields: [{ k: "motif", l: "Motif général des écarts (si les lignes n'en ont pas)", w: "full" }, { k: "obs", l: "Observations pour le procès-verbal", t: "area", w: "full" }], ok: "Valider l'inventaire" });
        if (!v) return; CM.validerInventaire(c.id, { motif: v.motif, observations: v.obs }); U.toast("Inventaire validé : stock ajusté."); return A.route(); }
      if (a === "rap") return rapport(CM.doc(c.id));
      if (a === "csv") return U.csv ? U.csv("inventaire-" + c.num, [["Code", "Article", "Lot", "Théorique", "Retenu", "Écart", "CMUP", "Valeur réelle", "Écart en valeur", "État", "Dépréciation"], ...c.lignes.map(l => [l.code, l.des, l.lot || "", l.theo, l.retenu, l.ecart, l.cmup, E.round((l.retenu || 0) * l.cmup, 2), l.valeurEcart, CM.ETATS_ART[l.etat], l.depreciation || 0])]) : rapport(CM.doc(c.id));
      if (a === "var") return P.stk.variation();
      if (a === "ann") { const v = await U.modal({ title: "Annuler " + c.num, w: 460, fields: [{ k: "m", l: "Motif", req: 1, w: "full" }], ok: "Annuler l'inventaire" }); if (!v) return; CM.annulerCampagne(c.id, v.m); return A.route(); } });
  };

  // fiches de comptage : sans quantité théorique (comptage à l'aveugle), une colonne par comptage, signature du compteur
  const fichesComptage = c => { const D = d(); const par = {}; c.lignes.forEach(l => (par[l.categorie || "Sans rayon"] = par[l.categorie || "Sans rayon"] || []).push(l));
    U.imprimer("Fiches de comptage " + c.num, Object.entries(par).map(([cat, L]) => `<h3>${U.esc(cat)}</h3><p>${U.esc(D.nom || "")} · ${U.esc(CM.nomDepot(c.depot))} · inventaire ${U.esc(c.num)} du ${U.d(c.date)}</p>
      <table><thead><tr><th>Code</th><th>Article</th><th>Unité</th><th>Lot</th><th>1er comptage</th>${c.doubleComptage ? "<th>2e comptage</th>" : ""}<th>Observations</th></tr></thead><tbody>${L.map(l => `<tr><td>${U.esc(l.code)}</td><td>${U.esc(l.des)}</td><td>${U.esc(l.unite)}</td><td>${U.esc(l.lot || "")}</td><td style="width:90px"></td>${c.doubleComptage ? `<td style="width:90px"></td>` : ""}<td style="width:160px"></td></tr>`).join("")}</tbody></table>
      <div class="grid2" style="margin-top:24px"><p>Compteur (nom, signature)</p><p>Contrôleur (nom, signature)</p></div>`).join('<div style="page-break-after:always"></div>'), { sous: "Fiches de comptage (comptage à l'aveugle)" }); };

  // rapport d'inventaire : procès-verbal et état valorisé
  const rapport = c => { const D = d(); const L = c.lignes; const ex = L.filter(l => l.ecart > 1e-9), ma = L.filter(l => l.ecart < -1e-9), dp = L.filter(l => l.depreciation > 0);
    const tab = (titre, R, cols) => R.length ? `<h3>${titre}</h3><table><thead><tr>${cols.map(c2 => `<th${c2[2] ? ' class="r"' : ""}>${c2[0]}</th>`).join("")}</tr></thead><tbody>${R.map(l => `<tr>${cols.map(c2 => `<td${c2[2] ? ' class="r"' : ""}>${c2[1](l)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : "";
    U.imprimer("Rapport d'inventaire " + c.num, `<h2>Procès-verbal d'inventaire physique</h2>
      <div class="grid2"><div class="box"><b>${U.esc(D.nom || "")}</b><br>IFU ${U.esc(D.ifu || "")}${D.rccm ? "<br>RCCM " + U.esc(D.rccm) : ""}<br>${U.esc(D.adresse || "")}</div><div class="box">Inventaire <b>${U.esc(c.num)}</b><br>${U.esc(CM.NATURES_INV[c.nature] || "")}<br>Magasin : ${U.esc(CM.nomDepot(c.depot))}<br>Date du comptage : <b>${U.d(c.date)}</b><br>Exercice : ${U.d(D.exoDebut)} – ${U.d(D.exoFin)}</div></div>
      <p>Méthode : comptage physique ${c.doubleComptage ? "en double comptage (deux équipes, recomptage des différences)" : "en un comptage"}${c.aveugle ? ", à l'aveugle (les compteurs ne voient pas le stock théorique)" : ""}. Évaluation au coût moyen unitaire pondéré (SYSCOHADA révisé). Équipe : ${U.esc(c.equipe || "—")}. Responsable : ${U.esc(c.responsable || "")}. Validé par ${U.esc(c.validePar || "")} le ${c.valideLe ? new Date(c.valideLe).toLocaleString("fr-FR") : ""}.</p>
      <table><tbody><tr><td>Articles inventoriés</td><td class="r">${L.length}</td></tr><tr><td>Valeur théorique du stock</td><td class="r">${U.m(c.valeurTheorique || 0)}</td></tr><tr><td>Excédents constatés</td><td class="r">${U.m(c.excedents || 0)}</td></tr><tr><td>Manquants constatés</td><td class="r">${U.m(c.manquants || 0)}</td></tr><tr class="tot"><td>Valeur réelle du stock (inventaire)</td><td class="r"><b>${U.m(c.valeurReelle || 0)}</b></td></tr><tr><td>Dépréciation des articles abîmés ou périmés (6593 / 391)</td><td class="r">${U.m(c.depreciation || 0)}</td></tr><tr class="tot"><td>Valeur nette d'inventaire</td><td class="r"><b>${U.m((c.valeurReelle || 0) - (c.depreciation || 0))}</b></td></tr></tbody></table>
      ${tab("Manquants", ma, [["Article", l => U.esc(l.des)], ["Lot", l => U.esc(l.lot || "")], ["Théorique", l => qf(l.theo), 1], ["Compté", l => qf(l.retenu), 1], ["Écart", l => qf(l.ecart), 1], ["Valeur", l => U.m(l.valeurEcart), 1], ["Motif", l => U.esc(l.motif || c.motif || "")]])}
      ${tab("Excédents", ex, [["Article", l => U.esc(l.des)], ["Lot", l => U.esc(l.lot || "")], ["Théorique", l => qf(l.theo), 1], ["Compté", l => qf(l.retenu), 1], ["Écart", l => qf(l.ecart), 1], ["Valeur", l => U.m(l.valeurEcart), 1], ["Motif", l => U.esc(l.motif || c.motif || "")]])}
      ${tab("Dépréciations", dp, [["Article", l => U.esc(l.des)], ["État", l => U.esc(CM.ETATS_ART[l.etat] || "")], ["Quantité", l => qf(l.retenu), 1], ["Valeur au coût", l => U.m(l.retenu * l.cmup), 1], ["Dépréciation", l => U.m(l.depreciation), 1]])}
      <h3>État valorisé de l'inventaire</h3><table><thead><tr><th>Code</th><th>Article</th><th>Lot</th><th class="r">Quantité</th><th class="r">CMUP</th><th class="r">Valeur</th></tr></thead><tbody>${L.filter(l => l.retenu > 0).map(l => `<tr><td>${U.esc(l.code)}</td><td>${U.esc(l.des)}</td><td>${U.esc(l.lot || "")}</td><td class="r">${qf(l.retenu)} ${U.esc(l.unite)}</td><td class="r">${U.m(l.cmup)}</td><td class="r">${U.m(l.retenu * l.cmup)}</td></tr>`).join("")}</tbody></table>
      ${(() => { const nn = CM.valorisationStock(D, c.date).filter(x => x.qteNN && (c.lignes || []).some(l => l.article === x.article)); return nn.length ? `<h3>Marchandises sorties par des ventes non normalisées au ${U.d(c.date)}</h3><p>Elles ne sont pas dans le stock compté (livrées aux clients) ; leurs ventes doivent être normalisées, ou annulées si la marchandise est revenue, ou constatées en factures à établir à la clôture.</p><table><thead><tr><th>Article</th><th class="r">Quantité</th><th class="r">Valeur au coût</th></tr></thead><tbody>${nn.map(x => `<tr><td>${U.esc(x.des)}</td><td class="r">${qf(x.qteNN)}</td><td class="r">${U.m(x.valeurNN)}</td></tr>`).join("")}</tbody></table>` : ""; })()}
      ${c.observations ? `<h3>Observations</h3><p>${U.esc(c.observations)}</p>` : ""}
      <p class="sm">Avec l'inventaire intermittent, la variation de stock (compte 603) est comptabilisée à la clôture à partir de l'inventaire annuel. Cet état est à reporter au livre d'inventaire (Acte uniforme OHADA relatif au droit comptable et à l'information financière).</p>
      <div class="grid2" style="margin-top:30px"><p>Le responsable du magasin</p><p>Le comptable</p></div>`, { sous: "Rapport d'inventaire" }); };
})();

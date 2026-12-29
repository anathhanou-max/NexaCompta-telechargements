/* NexaCompta — pages Comptabilité analytique et Budget annuel */
(function () {
  const P = window.PAGES, E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP;
  const d = () => S.cur;
  const pc = (v) => v == null ? "—" : E.fmt(v, 1) + " %";

  // ================= ANALYTIQUE =================
  P.ana = { render(host) {
    const D = d(); P._ana = P._ana || { tab: 0, d1: D.exoDebut, d2: E.today() > D.exoFin ? D.exoFin : E.today() }; const st = P._ana;
    const secs = E.sections(D);
    const tabs = ["Résultat par section", "Sections (" + secs.length + ")", "Clés de répartition (" + (D.repartitions || []).length + ")"];
    let corps = "";
    if (st.tab === 0) {
      const R = E.analytique(D, st.d1, st.d2);
      corps = !secs.length ? `<div class="card empty-big"><p><b>Aucune section analytique.</b></p><p class="mut">Créez vos sections (boutique, atelier, chantier, activité, site…) dans l'onglet « Sections ». Indiquez ensuite la section sur les lignes de charges et de produits lors de la saisie ou sur les factures, ou définissez des clés de répartition par compte.</p>${U.btn("Créer une section", "pri", "newsec")}</div>` :
        `<div class="tbar2"><label class="lab">Du</label><input type="date" id="ad1" class="inl" value="${st.d1}"><label class="lab">au</label><input type="date" id="ad2" class="inl" value="${st.d2}">${U.btn("Afficher", "pri", "go")}<span class="grow"></span>${U.btn("Imprimer l'état analytique", "sec", "print")}${U.btn("Excel (CSV)", "sec", "csv")}</div>
        ${R.nonAffecte ? `<div class="banner warn">${U.m(Math.abs(R.sections.find(s => s.id === "—").charges) + Math.abs(R.sections.find(s => s.id === "—").produits))} de charges et produits ne sont rattachés à aucune section : renseignez la section sur les lignes ou ajoutez une clé de répartition.</div>` : ""}
        <div class="kpis">${R.sections.filter(s => s.id !== "—").map(s => `<div class="card kpi"><small>${U.esc(s.lib)}</small><b class="${s.resultat < 0 ? "r" : "g"}">${U.m(s.resultat)}</b><span>Produits ${U.m(s.produits)} · marge ${pc(s.marge)}</span></div>`).join("")}</div>
        <div class="card tcard"><div class="tscroll">${P.anaTable(D, R)}</div></div>`;
    } else if (st.tab === 1) {
      corps = `<div class="tbtns left">${U.btn("+ Nouvelle section", "pri", "newsec")}</div><div class="card tcard"><table class="t"><thead><tr><th>Code</th><th>Intitulé</th><th>Axe</th><th>État</th><th></th></tr></thead><tbody>${Object.values(D.sections || {}).filter(s => !s._del).sort((a, b) => a.id.localeCompare(b.id)).map(s => `<tr><td class="mono">${U.esc(s.id)}</td><td>${U.esc(s.lib)}</td><td>${U.esc(s.axe || "")}</td><td>${s.actif === false ? U.pill("Inactive") : U.pill("Active")}</td><td class="r">${U.btn("Modifier", "ghost sm", "edsec:" + s.id)}</td></tr>`).join("") || `<tr><td colspan="5" class="mut">Aucune section.</td></tr>`}</tbody></table></div>
        <p class="mut sm">Exemples : par activité (VENTE, ATELIER, TRANSPORT), par site (COTONOU, PARAKOU), par chantier ou par département. Le code s'indique dans la colonne « Section » de la saisie.</p>`;
    } else {
      corps = `<div class="tbtns left">${U.btn("+ Nouvelle clé", "pri", "newcle")}</div><div class="card tcard"><table class="t"><thead><tr><th>Comptes commençant par</th><th>Répartition</th><th></th></tr></thead><tbody>${(D.repartitions || []).map((r, i) => `<tr><td class="mono">${U.esc(r.prefixe)} · ${U.esc(E.libCompte(D, r.prefixe) || "")}</td><td>${Object.entries(r.cles || {}).map(([k, v]) => `<span class="chip">${U.esc(k)} ${v} %</span>`).join(" ")}</td><td class="r">${U.btn("Modifier", "ghost sm", "edcle:" + i)}</td></tr>`).join("") || `<tr><td colspan="3" class="mut">Aucune clé.</td></tr>`}</tbody></table></div>
        <p class="mut sm">Une clé répartit automatiquement les charges ou produits d'un compte qui n'ont pas de section (ex. loyer 622 : 50 % boutique, 30 % atelier, 20 % administration). La règle au préfixe le plus long l'emporte ; une section saisie sur la ligne prime toujours.</p>`;
    }
    host.innerHTML = A.entete("Comptabilité analytique", "Résultat par activité, site, chantier ou département", "") + `<div class="tabs">${tabs.map((t, i) => `<button class="${i === st.tab ? "on" : ""}" data-tab="${i}">${t}</button>`).join("")}</div>` + corps;
    host.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { st.tab = +b.dataset.tab; A.route(); });
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "go") { st.d1 = host.querySelector("#ad1").value; st.d2 = host.querySelector("#ad2").value; return A.route(); }
      if (a === "newsec") return P.secForm();
      if (a.startsWith("edsec:")) return P.secForm(a.slice(6));
      if (a === "newcle") return P.cleForm();
      if (a.startsWith("edcle:")) return P.cleForm(+a.slice(6));
      const R = E.analytique(D, st.d1, st.d2);
      if (a === "print") U.imprimer("Résultat analytique", `<p>Du ${U.d(st.d1)} au ${U.d(st.d2)}</p>` + P.anaTable(D, R), { paysage: true });
      if (a === "csv") U.csv("analytique_" + st.d1 + "_" + st.d2, [["Compte", "Intitulé", ...R.sections.map(s => s.lib), "Total"], ...R.groupes.map(g => [g, E.libCompte(D, g) || "", ...R.sections.map(s => E.round(s.comptes[g] || 0, 2)), E.round(R.sections.reduce((t, s) => t + (s.comptes[g] || 0), 0), 2)]), ["", "Résultat", ...R.sections.map(s => s.resultat), R.total.resultat]]);
    });
  } };
  P.anaTable = (D, R) => `<table class="t"><thead><tr><th>Compte</th><th>Intitulé</th>${R.sections.map(s => `<th class="r">${U.esc(s.lib)}</th>`).join("")}<th class="r">Total</th></tr></thead><tbody>
    ${R.groupes.map(g => `<tr><td class="mono">${g}</td><td>${U.esc(E.libCompte(D, g) || "")}</td>${R.sections.map(s => `<td class="r">${U.mz(s.comptes[g] || 0)}</td>`).join("")}<td class="r"><b>${U.m(R.sections.reduce((t, s) => t + (s.comptes[g] || 0), 0))}</b></td></tr>`).join("")}
    <tr class="tot"><td></td><td>Produits</td>${R.sections.map(s => `<td class="r">${U.m(s.produits)}</td>`).join("")}<td class="r">${U.m(R.total.produits)}</td></tr>
    <tr class="tot"><td></td><td>Charges</td>${R.sections.map(s => `<td class="r">${U.m(s.charges)}</td>`).join("")}<td class="r">${U.m(R.total.charges)}</td></tr>
    <tr class="tot"><td></td><td>Résultat</td>${R.sections.map(s => `<td class="r ${s.resultat < 0 ? "neg" : ""}">${U.m(s.resultat)}</td>`).join("")}<td class="r">${U.m(R.total.resultat)}</td></tr>
    <tr><td></td><td class="mut">Marge</td>${R.sections.map(s => `<td class="r mut">${pc(s.marge)}</td>`).join("")}<td class="r mut">${pc(R.total.produits ? E.round(R.total.resultat / R.total.produits * 100, 1) : null)}</td></tr></tbody></table>`;
  P.secForm = async (id, opt = {}) => {
    const D = d(); const old = id ? D.sections[id] : null;
    let cree = null;
    await U.modal({ title: old ? "Section " + old.id : "Nouvelle section analytique", w: 560, fields: [{ k: "id", l: "Code (2 à 10 lettres ou chiffres)", v: old ? old.id : "", req: 1, ro: !!old, w: "half" }, { k: "axe", l: "Axe", v: old ? old.axe : "Activité", w: "half", h: "Activité, Site, Chantier, Département…" }, { k: "lib", l: "Intitulé", v: old ? old.lib : "", req: 1, w: "full" }, { k: "actif", l: "Active", t: "chk", v: old ? old.actif !== false : true }],
      onSave: v => { const code = old ? old.id : v.id.trim().toUpperCase(); if (!/^[A-Z0-9_-]{2,10}$/.test(code)) return "Code : 2 à 10 lettres, chiffres ou tirets."; if (!old && D.sections && D.sections[code] && !D.sections[code]._del) return "Ce code existe déjà.";
        S.put("sections", { ...(old || {}), id: code, lib: v.lib.trim(), axe: v.axe.trim(), actif: !!v.actif }); cree = code; U.majDatalists(); if (!opt.keepParent) setTimeout(A.route, 10); return true; } });
    return cree;
  };
  P.cleForm = async (i) => {
    const D = d(); const L = (D.repartitions || []).slice(); const old = i != null ? L[i] : null; const secs = E.sections(D);
    if (!secs.length) throw new Error("Créez d'abord au moins une section.");
    const v = await U.modal({ title: old ? "Clé de répartition " + old.prefixe : "Nouvelle clé de répartition", w: 620, left: old ? U.btn("Supprimer", "dan", "del") : "",
      fields: [{ k: "prefixe", l: "Comptes commençant par", v: old ? old.prefixe : "", req: 1, list: "dl-comptes", w: "full", h: "ex. 622 (locations), 605 (eau, électricité), 66 (personnel)" }, ...secs.map(s => ({ k: "s_" + s.id, l: s.id + " · " + s.lib + " (%)", t: "num", v: old && old.cles[s.id] != null ? old.cles[s.id] : "", w: "q" }))],
      onAction: async (a, md, close) => { if (a === "del" && await U.confirm("Supprimer cette clé ?", "Supprimer", true)) { L.splice(i, 1); S.setMeta({ repartitions: L }); close(null); A.route(); } },
      onSave: v => { const pre = v.prefixe.trim(); if (!/^[678]\d*$/.test(pre)) return "Préfixe de compte de charges ou de produits (classes 6, 7 ou 8)."; const cles = {}; secs.forEach(s => { const x = E.num(v["s_" + s.id]); if (x) cles[s.id] = x; }); const err = E.verifierCle(cles); if (err) return err; if (L.some((r, k) => r.prefixe === pre && k !== i)) return "Une clé existe déjà pour ces comptes."; return { prefixe: pre, cles }; } });
    if (!v || !v.prefixe) return; if (old) L[i] = v; else L.push(v); S.setMeta({ repartitions: L }); U.toast("Clé enregistrée."); A.route();
  };

  // ================= BUDGET ANNUEL =================
  P.bud = { render(host) {
    const D = d(); const an = E.anneeExo(D); P._bud = P._bud || { tab: 0 }; const st = P._bud; st.d2 = st.d2 || (E.today() > D.exoFin ? D.exoFin : E.today());
    const B = E.budget(D, an); const mois = E.moisExo(D); const nomM = m => ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][+m.slice(5, 7) - 1];
    const tabs = ["Suivi budget / réalisé", "Saisie du budget"]; let corps = "";
    if (!B || !(B.lignes || []).length) corps = `<div class="card empty-big"><p><b>Aucun budget pour l'exercice ${U.d(D.exoDebut)} – ${U.d(D.exoFin)}.</b></p><p class="mut">Saisissez vos prévisions de ventes et de charges par compte (et par section si vous le souhaitez), réparties sur les 12 mois. Vous pouvez partir du réalisé de l'exercice précédent.</p><div class="btl" style="justify-content:center">${U.btn("Saisir le budget", "pri", "edit")}${U.btn("Partir du réalisé N-1", "sec", "prefill")}</div></div>`;
    else if (st.tab === 0) {
      const R = E.suiviBudget(D, an, st.d2); const T = R.totaux;
      corps = `<div class="tbar2"><label class="lab">Cumul jusqu'au</label><input type="date" id="bd2" class="inl" value="${st.d2}">${U.btn("Afficher", "pri", "go")}<span class="grow"></span>${U.btn("Imprimer le suivi budgétaire", "sec", "print")}${U.btn("Excel (CSV)", "sec", "csv")}</div>
        ${R.recouvrements.length ? `<div class="banner warn">Comptes budgétés en double (l'un inclut l'autre) : ${U.esc(R.recouvrements.join(", "))}. Le réalisé est compté dans les deux lignes.</div>` : ""}
        <div class="kpis"><div class="card kpi"><small>Produits cumulés</small><b>${U.m(T.realiseCumul.produits)}</b><span>budget ${U.m(T.budgetCumul.produits)} · ${pc(T.budgetCumul.produits ? E.round(T.realiseCumul.produits / T.budgetCumul.produits * 100, 1) : null)}</span></div>
        <div class="card kpi"><small>Charges cumulées</small><b>${U.m(T.realiseCumul.charges)}</b><span>budget ${U.m(T.budgetCumul.charges)} · ${pc(T.budgetCumul.charges ? E.round(T.realiseCumul.charges / T.budgetCumul.charges * 100, 1) : null)}</span></div>
        <div class="card kpi"><small>Résultat cumulé</small><b class="${T.realiseCumul.resultat < T.budgetCumul.resultat ? "r" : "g"}">${U.m(T.realiseCumul.resultat)}</b><span>budget ${U.m(T.budgetCumul.resultat)}</span></div>
        <div class="card kpi"><small>Résultat budgété de l'année</small><b>${U.m(T.budgetAnnuel.resultat)}</b><span>${R.jusqua + 1} mois sur 12 écoulés</span></div></div>
        <div class="card tcard"><div class="tscroll">${P.budTable(D, R)}</div></div><p class="mut sm">Écart positif = favorable (ventes au-dessus du budget, charges en dessous). Ligne rouge : charge dépassée de plus de 10 % ou ventes inférieures de plus de 10 %.</p>`;
    } else {
      corps = `<div class="tbtns left">${U.btn("Modifier le budget", "pri", "edit")}${U.btn("Partir du réalisé N-1", "sec", "prefill")}${U.btn("Supprimer le budget", "dan", "delb")}</div>
        <div class="card tcard"><div class="tscroll"><table class="t"><thead><tr><th>Compte</th><th>Section</th>${mois.map(m => `<th class="r">${nomM(m)}</th>`).join("")}<th class="r">Année</th></tr></thead><tbody>${B.lignes.map(l => `<tr><td class="mono">${U.esc(l.compte)} <span class="mut">${U.esc(E.libCompte(D, l.compte) || "")}</span></td><td>${U.esc(l.section || "")}</td>${l.m.map(x => `<td class="r">${U.mz(x)}</td>`).join("")}<td class="r"><b>${U.m(l.m.reduce((a, x) => a + E.num(x), 0))}</b></td></tr>`).join("")}</tbody></table></div></div>`;
    }
    host.innerHTML = A.entete("Budget annuel", "Exercice " + U.d(D.exoDebut) + " – " + U.d(D.exoFin), "") + (B && B.lignes && B.lignes.length ? `<div class="tabs">${tabs.map((t, i) => `<button class="${i === st.tab ? "on" : ""}" data-tab="${i}">${t}</button>`).join("")}</div>` : "") + corps;
    host.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { st.tab = +b.dataset.tab; A.route(); });
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "go") { st.d2 = host.querySelector("#bd2").value || st.d2; return A.route(); }
      if (a === "edit") return P.budForm();
      if (a === "prefill") { const v = await U.modal({ title: "Budget à partir du réalisé N-1", w: 520, fields: [{ k: "niv", l: "Niveau de détail", t: "sel", o: [{ v: 2, t: "Comptes à 2 chiffres (60, 61, 70…)" }, { v: 3, t: "Comptes à 3 chiffres (601, 605, 701…)" }], v: 2, w: "full" }, { k: "pct", l: "Ajustement (%)", t: "num", v: 0, w: "half", h: "ex. 10 pour +10 %" }], ok: "Préremplir" }); if (!v) return;
        const L = E.budgetDepuisRealise(D, +v.niv, E.num(v.pct)); if (!L.length) throw new Error("Aucune écriture de charges ou de produits sur l'exercice précédent.");
        if (B && B.lignes && B.lignes.length && !(await U.confirm("Remplacer le budget actuel ?", "Remplacer", true))) return;
        S.put("budgets", { id: an, lignes: L }); U.toast(L.length + " ligne(s) de budget créées : ajustez-les si besoin."); st.tab = 1; return A.route(); }
      if (a === "delb") { if (!(await U.confirm("Supprimer le budget de cet exercice ?", "Supprimer", true))) return; S.del("budgets", an); return A.route(); }
      const R = E.suiviBudget(D, an, st.d2);
      if (a === "print") U.imprimer("Suivi budgétaire", `<p>Exercice ${U.d(D.exoDebut)} – ${U.d(D.exoFin)} · cumul au ${U.d(st.d2)}</p>` + P.budTable(D, R), { paysage: true });
      if (a === "csv") U.csv("budget_" + an, [["Compte", "Intitulé", "Section", "Budget annuel", "Budget cumulé", "Réalisé cumulé", "Écart", "Taux %", ...R.mois.flatMap(m => [m + " budget", m + " réalisé"])], ...R.lignes.map(l => [l.compte, l.lib, l.section, l.budgetAnnuel, l.budgetCumul, l.realiseCumul, l.ecart, l.taux, ...l.mois.flatMap(x => [x.b, x.r])])]);
    });
  } };
  P.budTable = (D, R) => {
    const alerte = l => l.budgetCumul && (l.produit ? l.realiseCumul < l.budgetCumul * 0.9 : l.realiseCumul > l.budgetCumul * 1.1);
    const bloc = (prod) => R.lignes.filter(l => l.produit === prod).map(l => `<tr class="${alerte(l) ? "alerte" : ""}"><td class="mono">${U.esc(l.compte)}</td><td>${U.esc(l.lib)}</td><td>${U.esc(l.section)}</td><td class="r">${U.m(l.budgetAnnuel)}</td><td class="r">${U.m(l.budgetCumul)}</td><td class="r">${U.m(l.realiseCumul)}</td><td class="r ${l.ecart < 0 ? "neg" : ""}">${U.m(l.ecart)}</td><td class="r">${pc(l.taux)}</td></tr>`).join("");
    const T = R.totaux; const tl = (lib, k) => `<tr class="tot"><td></td><td>${lib}</td><td></td><td class="r">${U.m(T.budgetAnnuel[k])}</td><td class="r">${U.m(T.budgetCumul[k])}</td><td class="r">${U.m(T.realiseCumul[k])}</td><td class="r">${U.m(k === "charges" ? T.budgetCumul[k] - T.realiseCumul[k] : T.realiseCumul[k] - T.budgetCumul[k])}</td><td class="r">${pc(T.budgetCumul[k] ? E.round(T.realiseCumul[k] / T.budgetCumul[k] * 100, 1) : null)}</td></tr>`;
    return `<table class="t"><thead><tr><th>Compte</th><th>Intitulé</th><th>Section</th><th class="r">Budget annuel</th><th class="r">Budget cumulé</th><th class="r">Réalisé cumulé</th><th class="r">Écart</th><th class="r">Réalisation</th></tr></thead><tbody>
      <tr class="sub"><td colspan="8"><b>Produits</b></td></tr>${bloc(true)}${tl("Total produits", "produits")}<tr class="sub"><td colspan="8"><b>Charges</b></td></tr>${bloc(false)}${tl("Total charges", "charges")}${tl("Résultat", "resultat")}</tbody></table>`;
  };
  // saisie : une ligne par compte (et section), total annuel réparti également ou saisie mois par mois
  P.budForm = async () => {
    const D = d(); const an = E.anneeExo(D); const B = E.budget(D, an); const mois = E.moisExo(D);
    const L = B ? JSON.parse(JSON.stringify(B.lignes)) : []; if (!L.length) L.push({ compte: "", section: "", m: Array(12).fill(0) });
    const secOpts = selected => `<option value="">—</option>` + E.sections(D).map(s => `<option value="${U.esc(s.id)}" ${s.id === selected ? "selected" : ""}>${U.esc(s.id)}</option>`).join("");
    const row = (l, i) => `<tr data-i="${i}"><td><div class="ref-input"><input class="cell mono" data-f="compte" list="dl-comptes" value="${U.esc(l.compte)}" style="width:90px"><button type="button" class="ref-add" data-act="createBudgetAccount:${i}" title="Créer un compte sans fermer le budget">+</button></div></td><td><div class="ref-input"><select class="cell" data-f="section">${secOpts(l.section || "")}</select><button type="button" class="ref-add" data-act="createBudgetSection:${i}" title="Créer une section sans fermer le budget">+</button></div></td><td><input class="cell r" data-f="an" value="${E.round(l.m.reduce((a, x) => a + E.num(x), 0), 2) || ""}" style="width:110px" title="Total annuel : réparti à parts égales"></td>${l.m.map((x, k) => `<td><input class="cell r" data-m="${k}" value="${E.num(x) || ""}" style="width:84px"></td>`).join("")}<td><button class="x" data-rm="${i}">✕</button></td></tr>`;
    const html = `<p class="mut sm">Saisissez le total annuel (réparti à parts égales sur 12 mois) ou ajustez chaque mois. Compte : un compte de charges ou de produits, ou un regroupement (ex. 60 pour tous les achats).</p>
      <div class="tscroll"><table class="t ed"><thead><tr><th>Compte</th><th>Section</th><th class="r">Année</th>${mois.map(m => `<th class="r">${m.slice(5)}/${m.slice(2, 4)}</th>`).join("")}<th></th></tr></thead><tbody id="bl">${L.map(row).join("")}</tbody></table></div>${U.btn("+ Ajouter une ligne", "ghost sm", "addl")}`;
    await U.modal({ title: "Budget de l'exercice " + U.d(D.exoDebut) + " – " + U.d(D.exoFin), w: 1250, html,
      onOpen: md => {
        const tb = md.querySelector("#bl");
        tb.addEventListener("input", e => { const tr = e.target.closest("tr"); const i = +tr.dataset.i; const l = L[i];
          if (e.target.dataset.m != null) { l.m[+e.target.dataset.m] = E.num(e.target.value); tr.querySelector("[data-f=an]").value = E.round(l.m.reduce((a, x) => a + E.num(x), 0), 2) || ""; }
          else if (e.target.dataset.f === "an") { l.m = E.repartirAnnuel(E.num(e.target.value)); tr.querySelectorAll("[data-m]").forEach((x, k) => x.value = l.m[k] || ""); }
          else l[e.target.dataset.f] = e.target.value.trim(); });
        tb.addEventListener("change", e => { if (e.target.dataset.f === "section") L[+e.target.closest("tr").dataset.i].section = e.target.value; });
        md.addEventListener("click", e => { const r = e.target.closest("[data-rm]"); if (r) { L.splice(+r.dataset.rm, 1); tb.innerHTML = L.map(row).join(""); } });
      },
      onAction: async (a, md) => {
        if (a === "addl") { L.push({ compte: "", section: "", m: Array(12).fill(0) }); md.querySelector("#bl").innerHTML = L.map(row).join(""); md.querySelector("#bl tr:last-child [data-f=compte]").focus(); return; }
        const [action, index] = a.split(":"); const line = L[+index]; if (!line) return;
        if (action === "createBudgetAccount") { const id = await P.compteForm(null, { keepParent: true }); if (id) { line.compte = id; md.querySelector("#bl").innerHTML = L.map(row).join(""); md.querySelector(`#bl tr[data-i="${+index}"] [data-f=compte]`).focus(); } }
        if (action === "createBudgetSection") { const id = await P.secForm(null, { keepParent: true }); if (id) { line.section = id; md.querySelector("#bl").innerHTML = L.map(row).join(""); md.querySelector(`#bl tr[data-i="${+index}"] [data-f=section]`).focus(); } }
      },
      onSave: () => {
        const out = L.filter(l => l.compte || l.m.some(x => E.num(x)));
        for (const [i, l] of out.entries()) { if (!/^[678]\d*$/.test(l.compte)) return "Ligne " + (i + 1) + " : compte de charges ou de produits attendu (classes 6, 7 ou 8)."; if (l.m.some(x => E.num(x) < 0)) return "Ligne " + (i + 1) + " : montants négatifs interdits."; }
        const k = out.map(l => l.compte + "|" + (l.section || "")); const dbl = k.find((x, i) => k.indexOf(x) !== i); if (dbl) return "Le compte " + dbl.split("|")[0] + " est budgété deux fois" + (dbl.split("|")[1] ? " pour la section " + dbl.split("|")[1] : "") + ".";
        S.put("budgets", { id: an, lignes: out.map(l => ({ compte: l.compte, section: l.section || "", m: l.m.map(x => E.round(E.num(x), 2)) })) }); U.toast("Budget enregistré."); setTimeout(A.route, 10); return true;
      } });
  };
})();

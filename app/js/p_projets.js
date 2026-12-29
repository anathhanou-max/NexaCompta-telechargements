/* NexaCompta — module Projets : projets et bailleurs, budgets par ligne, imputation des dépenses,
   suivi budgétaire, fonds reçus et rapport financier pour le bailleur */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES;
  const d = () => S.cur;
  const st = P._prj || (P._prj = { projet: "", d1: "", d2: "", filtre: "tous", lb: "" });

  // ---------- accès au module (licence Projets ou Cabinet, ou période d'essai) ----------
  const bloque = (host) => {
    if (window.LICENCE.projets()) return false;
    host.innerHTML = A.entete("Projets et bailleurs", "Budgets par bailleur, imputation des dépenses, suivi budgétaire et rapports financiers") +
      `<div class="card form upsell"><h2>Le module Projets est inclus dans l'offre Projets</h2>
      <p class="mut">Suivez chaque projet financé : budget par ligne, dépenses imputées automatiquement depuis la saisie, les achats et la paie, fonds reçus des bailleurs, taux d'exécution et rapport financier prêt à envoyer.</p>
      <ul class="lst"><li>Plusieurs projets et plusieurs bailleurs par dossier</li><li>Budget par ligne budgétaire, rattaché aux comptes</li><li>Suivi budgétaire par période et cumulé</li><li>Rapport financier imprimable (ressources et emplois, exécution, détail des dépenses)</li></ul>
      <div class="btl">${U.btn("Passer à l'offre Projets (" + U.prix(50000) + " / an)", "pri", "lic")}</div></div>`;
    host.onclick = e => { if (e.target.closest("[data-act=lic]")) location.hash = "#/par/lic"; };
    return true;
  };
  const vide = (host, titre) => {
    host.innerHTML = A.entete(titre, "") + `<div class="card empty-big">Aucun projet pour l'instant.<br><br>${U.btn("+ Créer un projet", "pri", "newp")}</div>`;
    host.onclick = e => { if (e.target.closest("[data-act=newp]")) P.prjForm(); };
  };
  const choixProjet = (D) => { const L = E.projets(D, true); if (!L.length) return null; if (!st.projet || !E.projet(D, st.projet)) st.projet = (E.projets(D)[0] || L[0]).id; return E.projet(D, st.projet); };
  const optProjets = (D, v, tous) => E.projets(D, true).map(p => `<option value="${U.esc(p.id)}" ${p.id === v ? "selected" : ""}>${U.esc(p.id + " · " + p.nom)}${p.statut === "Clôturé" ? " (clôturé)" : ""}</option>`).join("") + (tous || "");
  const pct = (t) => t == null ? "—" : E.fmt(t, 1) + " %";
  const barre = (t) => { const v = t == null ? 0 : Math.min(100, t); const cl = t == null ? "" : t > 100 ? "rouge" : t >= 85 ? "orange" : "vert"; return `<div class="jauge ${cl}"><span style="width:${v}%"></span></div>`; };
  const periodeDefaut = (D, p) => { const d1 = p.debut || D.exoDebut; const fin = p.fin || D.exoFin; const auj = E.today(); return [d1, fin < auj ? fin : auj < d1 ? fin : auj]; };

  // ================= PROJETS ET BUDGETS =================
  P.prj = { render(host) {
    if (bloque(host)) return;
    const D = d(); const auj = E.today();
    const rows = E.projets(D, true).map(p => { const s = E.suiviProjet(D, p.id, null, auj); return { id: p.id, nom: p.nom, bailleur: p.bailleur || "", periode: (p.debut ? U.d(p.debut) : "") + " – " + (p.fin ? U.d(p.fin) : ""), budget: s.budget, cumul: s.cumul, taux: s.taux, recu: s.recu, solde: s.solde, statut: p.statut || "En cours" }; });
    host.innerHTML = A.entete("Projets et budgets", "Un projet = un financement (bailleur, convention) avec son budget par ligne", [U.btn("+ Nouveau projet", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Suivi budgétaire", "sec", "suivi"), U.btn("Clôturer / rouvrir", "sec", "tog"), U.btn("Supprimer", "dan", "del")].join("")) +
      (rows.length ? "" : `<div class="banner info">Créez votre premier projet : son budget est découpé en lignes budgétaires, chacune rattachée à des comptes (ex. 66 pour le personnel). Les dépenses saisies sur ces comptes et imputées au projet alimentent le suivi automatiquement.</div>`) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "projets", rows, cols: [
      { k: "id", t: "Code", mono: 1 }, { k: "nom", t: "Projet" }, { k: "bailleur", t: "Bailleur" }, { k: "periode", t: "Période" },
      { k: "budget", t: "Budget", al: "r", f: r => U.m(r.budget) }, { k: "cumul", t: "Dépensé", al: "r", f: r => U.m(r.cumul) },
      { k: "taux", t: "Exécution", f: r => `<div class="jx">${barre(r.taux)}<span>${pct(r.taux)}</span></div>`, csv: r => r.taux },
      { k: "recu", t: "Fonds reçus", al: "r", f: r => U.m(r.recu) }, { k: "solde", t: "Disponible", al: "r", f: r => `<span class="${r.solde < 0 ? "neg" : ""}">${U.m(r.solde)}</span>` },
      { k: "statut", t: "Statut", al: "c", f: r => U.pill(r.statut === "Clôturé" ? "Inactif" : "Actif").replace(/Inactif|Actif/, r.statut) }], onOpen: id => P.prjForm(id) });
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") return P.prjForm();
      const id = T.one(); if (!id) throw new Error("Sélectionnez un projet."); const p = D.projets[id];
      if (a === "edit") return P.prjForm(id);
      if (a === "suivi") { st.projet = id; st.d1 = ""; location.hash = "#/pbu"; return; }
      if (a === "tog") { const clos = p.statut !== "Clôturé"; if (clos && !(await U.confirm("Clôturer le projet " + id + " ? Il ne sera plus proposé pour imputer de nouvelles dépenses ; ses rapports restent consultables.", "Clôturer"))) return; S.put("projets", { ...p, statut: clos ? "Clôturé" : "En cours" }); U.majDatalists(); A.route(); return; }
      if (a === "del") {
        const nd = E.depensesProjet(D, id).length, nv = E.versementsProjet(D, id).length;
        if (nd || nv) throw new Error("Ce projet a " + nd + " dépense(s) imputée(s) et " + nv + " versement(s) : clôturez-le plutôt (ou réimputez ses dépenses d'abord).");
        if (S.vals("employes").some(x => x.projet === id) || S.vals("factures").some(x => x.projet === id && x.statut !== "Comptabilisée")) throw new Error("Des employés ou des factures en brouillon sont rattachés à ce projet : changez-les d'abord.");
        if (await U.confirm("Supprimer le projet " + id + " ?", "Supprimer", true)) { S.del("projets", id); U.majDatalists(); A.route(); }
      }
    });
  } };

  const DEVISES = ["XOF", "XAF", "EUR", "USD", "DJF", "GBP", "CHF", "CAD", "JPY", "CNY", "NGN", "GHS", "MAD", "GNF", "CDF", "KES", "ZAR"];
  P.prjForm = async (id, opt = {}) => {
    const D = d(); const old = id ? D.projets[id] : null;
    const p = old ? JSON.parse(JSON.stringify(old)) : { id: "", nom: "", bailleur: "", convention: "", debut: D.exoDebut, fin: D.exoFin, montant: "", devise: D.devise, taux: "", methodeTaux: "budget", decoupage: "aucun", compteTreso: "", compteFin: "", responsable: "", statut: "En cours", notes: "", lignes: [] };
    if (!old && P._nvBailleur) { const b = P._nvBailleur; P._nvBailleur = null; Object.assign(p, { bailleur: b.nom, bailleurId: b.id, modeleRapport: b.modele, lignes: b.lignes.map(t => ({ ...t, budget: "", rep: {} })), ...(b.modele === "UE_FIN" ? { tauxIndirect: 7 } : {}) }); }
    p.devise = p.devise || D.devise; p.decoupage = p.decoupage || "aucun"; p.lignes.forEach(l => { l.rep = l.rep || {}; });
    const tresos = () => Object.values(D.plan).filter(c => !c._del && c.actif !== false && /^5/.test(c.id) && c.id.length >= 3).sort((a, b) => a.id < b.id ? -1 : 1);
    const tresoOpts = () => [{ v: "", t: "— Banque principale —" }, ...tresos().map(c => ({ v: c.id, t: c.id + " · " + c.lib }))];
    const per = () => E.periodesProjet(p);
    const val = x => x === "" || x == null ? "" : String(x);
    const lignesHtml = () => { const P_ = per();
      return p.lignes.map((l, i) => `<tr data-i="${i}"><td><input class="cell mono" data-f="code" value="${U.esc(l.code)}"></td><td><input class="cell w" data-f="lib" value="${U.esc(l.lib)}"></td><td><div class="ref-input"><input class="cell mono" data-f="comptes" value="${U.esc(l.comptes || "")}" placeholder="ex. 60 61"><button type="button" class="ref-add" data-act="addBudgetAccount:${i}" title="Créer un compte sans fermer le projet">+</button></div></td>` +
        (P_.length ? P_.map(x => `<td><input class="cell r" data-rep="${U.esc(x.id)}" inputmode="decimal" value="${U.esc(val((l.rep || {})[x.id]))}"></td>`).join("") + `<td class="r lbt">${U.m(E.budgetLigne(p, l))}</td>`
          : `<td><input class="cell r" data-f="budget" inputmode="decimal" value="${U.esc(val(l.budget))}"></td>`) +
        `<td><button class="xbtn" data-rm="${i}" title="Retirer">✕</button></td></tr>`).join("") || `<tr><td colspan="${5 + P_.length}" class="mut c">Aucune ligne : ajoutez-en ou cliquez sur « Lignes types ».</td></tr>`; };
    const enteteHtml = () => { const P_ = per(); return `<tr><th style="width:70px">Code</th><th style="min-width:180px">Libellé</th><th style="width:110px">Comptes</th>${P_.length ? P_.map(x => `<th class="r" style="min-width:100px">${U.esc(x.lib)}</th>`).join("") + `<th class="r" style="min-width:110px">Total</th>` : `<th class="r" style="width:150px">Budget</th>`}<th></th></tr>`; };
    const total = () => E.round(p.lignes.reduce((s, l) => s + E.budgetLigne(p, l), 0), 2);
    const infoDev = () => { const t = E.num(p.taux); return p.devise !== D.devise ? (t > 0 ? ` · ≈ ${U.m(total() * t)} ${D.devise} au taux du budget` : ` · <span class="neg">indiquez le taux de change</span>`) : ""; };
    const majTot = md => { md.querySelector("#lbtot").innerHTML = "Total budget : " + U.m(total()) + " " + U.esc(p.devise) + infoDev(); md.querySelectorAll("#lbg tr[data-i]").forEach(tr => { const c = tr.querySelector(".lbt"); if (c) c.textContent = U.m(E.budgetLigne(p, p.lignes[+tr.dataset.i])); }); };
    const redessine = md => { md.querySelector("#lbh").innerHTML = enteteHtml(); md.querySelector("#lbg").innerHTML = lignesHtml(); majTot(md); };
    const html = `<div class="ch2">Budget par ligne budgétaire</div><p class="mut sm">Rattachez chaque ligne à des débuts de comptes (séparés par des espaces) : une dépense au compte 6052 imputée au projet va automatiquement sur la ligne qui a « 60 ». Le préfixe le plus long l'emporte. Les montants sont saisis dans la devise du projet.</p>
      <div class="tscroll"><table class="t ed"><thead id="lbh">${enteteHtml()}</thead><tbody id="lbg">${lignesHtml()}</tbody></table></div>
      <div class="btl">${U.btn("+ Ligne", "ghost sm", "addl")}${U.btn("Lignes types", "ghost sm", "types")}${U.btn("Rubriques du bailleur", "ghost sm", "lbail")}<span id="btrep" class="repb">Répartir <input id="repm" class="inl" inputmode="decimal" placeholder="montant total" style="width:120px"> sur la ligne <input id="repl" class="inl mono" placeholder="code ou *" style="width:80px"> ${U.btn("à parts égales", "ghost sm", "repart")}</span><span class="grow"></span><b id="lbtot"></b></div>`;
    const lireGrille = (md) => { md.querySelectorAll("#lbg tr[data-i]").forEach(tr => { const l = p.lignes[+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach(inp => l[inp.dataset.f] = inp.value); l.rep = l.rep || {}; tr.querySelectorAll("[data-rep]").forEach(inp => l.rep[inp.dataset.rep] = inp.value); }); };
    const lireEntete = md => { const g = n => md.querySelector(`[name=${n}]`); p.devise = g("devise").value; p.taux = g("taux").value; p.decoupage = g("decoupage").value; if (E.validIso(g("debut").value)) p.debut = g("debut").value; if (E.validIso(g("fin").value)) p.fin = g("fin").value; };
    const visDev = md => { const on = md.querySelector("[name=devise]").value !== D.devise; const tx = md.querySelector("[name=taux]"); const pf = E.pariteFixe(md.querySelector("[name=devise]").value, D.devise); if (on && pf && tx && !E.num(tx.value)) tx.value = pf; ["taux", "methodeTaux"].forEach(n => md.querySelector(`[name=${n}]`).closest(".f").style.display = on ? "" : "none"); md.querySelector("#btrep").style.display = per().length ? "" : "none"; };
    let cree = null;
    await U.modal({ title: old ? "Projet " + old.id : "Nouveau projet", sub: "Financement, devise, période, comptes et budget", w: 1000,
      fields: [{ k: "id", l: "Code du projet", v: p.id, req: 1, ro: !!old, ph: "ex. PRJ01", w: "q" }, { k: "nom", l: "Intitulé du projet", v: p.nom, req: 1, w: "tq" },
        { k: "bailleur", l: "Bailleur / partenaire", v: p.bailleur, req: 1, w: "half", list: "dl-bailleurs", ph: "Choisissez dans la liste ou saisissez un nom" }, { k: "convention", l: "N° de convention", v: p.convention, w: "q" }, { k: "responsable", l: "Responsable", v: p.responsable, w: "q" },
        { k: "debut", l: "Début", t: "date", v: p.debut, req: 1, w: "q" }, { k: "fin", l: "Fin", t: "date", v: p.fin, req: 1, w: "q" }, { k: "montant", l: "Montant de la convention (devise du projet)", t: "num", v: p.montant, w: "q", ph: "= total du budget si vide" }, { k: "statut", l: "Statut", t: "sel", o: ["En cours", "Clôturé"], v: p.statut, w: "q" },
        { k: "devise", l: "Devise du budget", t: "sel", o: [...new Set([D.devise, ...DEVISES, p.devise])].map(x => ({ v: x, t: x === D.devise ? x + " (monnaie du dossier)" : x })), v: p.devise, w: "q" },
        { k: "taux", l: "Taux du budget : 1 devise = … " + D.devise, t: "num", v: p.taux, w: "q", ph: "ex. 655,957", h: "Taux de la convention ou du budget approuvé" },
        { k: "methodeTaux", l: "Conversion des dépenses", t: "sel", o: [{ v: "budget", t: "Au taux du budget" }, { v: "moyen", t: "Au taux moyen des fonds reçus" }], v: p.methodeTaux || "budget", w: "q" },
        { k: "decoupage", l: "Budget découpé par", t: "sel", o: [{ v: "aucun", t: "Aucun (budget global)" }, { v: "annee", t: "Année" }, { v: "trimestre", t: "Trimestre" }], v: p.decoupage, w: "q" },
        { k: "compteTreso", l: "Compte bancaire du projet", t: "sel", o: tresoOpts(), v: p.compteTreso, w: "half", add: { label: "Créer un compte", create: () => P.compteForm(null, { prefixe: "5", keepParent: true }), options: tresoOpts } },
        { k: "compteFin", l: "Compte crédité à la réception des fonds", t: "compte", v: p.compteFin, w: "half", ph: "ex. 7181, 4495, 1411…", add: { label: "Créer un compte", create: () => P.compteForm(null, { keepParent: true }) } },
        { k: "modeleRapport", l: "Modèle de rapport du bailleur", t: "sel", o: Object.entries(BAILLEURS.MODELES).map(([v, t]) => ({ v, t })), v: p.modeleRapport || ((BAILLEURS.trouver(p.bailleur) || {}).modele) || "GEN", w: "half" },
        { k: "tauxIndirect", l: "Coûts indirects (%)", t: "num", v: p.tauxIndirect ?? "", w: "q", ph: "7 (UE)", h: "Union européenne, USAID" }, { k: "tauxCofin", l: "Cofinancement du bailleur (%)", t: "num", v: p.tauxCofin ?? "", w: "q", ph: "100", h: "Union européenne" }],
      after: html, ok: old ? "Enregistrer" : "Créer le projet",
      onChange: (k, v, md) => {
        if (k === "bailleur") { const bl = BAILLEURS.trouver(v); if (bl) { md.querySelector("[name=modeleRapport]").value = bl.modele; if (!old && !p.lignes.length) { p.lignes = bl.lignes.map(t => ({ ...t, budget: "", rep: {} })); } if (!old && bl.modele === "UE_FIN" && !md.querySelector("[name=tauxIndirect]").value) md.querySelector("[name=tauxIndirect]").value = 7; U.toast(bl.sigle + " : " + bl.periodicite.toLowerCase() + ", rapport « " + BAILLEURS.MODELES[bl.modele] + " »" + (bl.delai ? " dans les " + bl.delai + " jours" : "") + (bl.devise !== D.devise ? " · devise usuelle " + bl.devise + " (à choisir si le budget est en " + bl.devise + ")" : "") + "."); } }
        if (!k && !md._lbg) { md._lbg = 1; md.querySelector("#lbg").addEventListener("input", () => { lireGrille(md); majTot(md); }); }
        lireGrille(md); const avant = per().map(x => x.id).join(); lireEntete(md);
        if (per().map(x => x.id).join() !== avant) {
          // passage d'un budget global à un découpage : le budget global est réparti à parts égales ; retour au global : somme des périodes
          const P_ = per(); p.lignes.forEach(l => { if (P_.length && !Object.keys(l.rep || {}).some(x => P_.some(y => y.id === x) && E.num(l.rep[x]))) { const b = E.num(l.budget); if (b) { const part = E.round(b / P_.length, 2); l.rep = {}; P_.forEach((x, i) => l.rep[x.id] = i === P_.length - 1 ? E.round(b - part * (P_.length - 1), 2) : part); } } if (!P_.length && avant) l.budget = E.round(Object.values(l.rep || {}).reduce((s, x) => s + E.num(x), 0), 2); });
          redessine(md);
        } else majTot(md);
        visDev(md);
      },
      onAction: async (a, md) => {
        lireGrille(md); lireEntete(md);
        if (a.startsWith("addBudgetAccount:")) {
          const i = +a.split(":")[1], id = await P.compteForm(null, { keepParent: true });
          if (id) { const comptes = new Set(String(p.lignes[i].comptes || "").split(/[\s,;]+/).filter(Boolean)); comptes.add(id); p.lignes[i].comptes = [...comptes].join(" "); redessine(md); }
          return;
        }
        if (a === "addl") { p.lignes.push({ code: "L" + (p.lignes.length + 1), lib: "", comptes: "", budget: "", rep: {} }); }
        if (a === "lbail") { const bl = BAILLEURS.trouver(md.querySelector("[name=bailleur]").value); if (!bl) { U.toast("Choisissez d'abord un bailleur de la liste.", "err"); return; } const ex = new Set(p.lignes.map(l => l.code)); bl.lignes.forEach(t => { if (!ex.has(t.code)) p.lignes.push({ ...t, budget: "", rep: {} }); }); }
        if (a === "types") { const ex = new Set(p.lignes.map(l => l.code)); E.LIGNES_TYPES.forEach(t => { if (!ex.has(t.code)) p.lignes.push({ ...t, budget: "", rep: {} }); }); }
        if (a === "repart") {
          const P_ = per(); if (!P_.length || !p.lignes.length) return;

          const lc = (md.querySelector("#repl").value || "*").trim().toUpperCase(), mt = E.num(md.querySelector("#repm").value);
          if (!(mt > 0)) { U.toast("Indiquez le montant total à répartir.", "err"); return; }
          if (lc !== "*" && !p.lignes.some(l => String(l.code).toUpperCase() === lc)) { U.toast("Ligne « " + lc + " » introuvable.", "err"); return; }
          const part = E.round(mt / P_.length, 2);
          p.lignes.filter(l => lc === "*" || String(l.code).toUpperCase() === lc).forEach(l => { l.rep = {}; P_.forEach((x, i) => l.rep[x.id] = i === P_.length - 1 ? E.round(mt - part * (P_.length - 1), 2) : part); });
        }
        redessine(md); visDev(md);
      },
      onClick: (e, md) => { const b = e.target.closest("[data-rm]"); if (!b) return; lireGrille(md); p.lignes.splice(+b.dataset.rm, 1); redessine(md); },
      onSave: (v, act, md) => {
        lireGrille(md); lireEntete(md);
        const code = (old ? old.id : String(v.id || "")).trim().toUpperCase();
        if (!/^[A-Z0-9][A-Z0-9_-]{1,11}$/.test(code)) return "Code : 2 à 12 lettres, chiffres, tirets (ex. PRJ01).";
        if (!old && D.projets[code] && !D.projets[code]._del) return "Ce code de projet existe déjà.";
        if (v.fin < v.debut) return "La fin du projet est avant son début.";
        if (v.compteFin && !E.compte(D, v.compteFin)) return "Le compte « " + v.compteFin + " » n'existe pas dans le plan comptable.";
        const enDev = v.devise !== D.devise; const taux = E.num(v.taux);
        if (enDev && !(taux > 0)) return "Indiquez le taux de change du budget : 1 " + v.devise + " = combien de " + D.devise + " ?";
        const P_ = per(); const ids = new Set(P_.map(x => x.id));
        const lignes = p.lignes.map(l => { const rep = {}; for (const [k, x] of Object.entries(l.rep || {})) if (ids.has(k) && E.num(x)) rep[k] = E.round(E.num(x), 2);
          const r = { code: String(l.code || "").trim().toUpperCase(), lib: String(l.lib || "").trim(), comptes: String(l.comptes || "").replace(/[^0-9 ,;]/g, "").trim(), budget: P_.length ? E.round(Object.values(rep).reduce((s, x) => s + x, 0), 2) : E.round(E.num(l.budget), 2) };
          if (P_.length) r.rep = rep; return r; }).filter(l => l.code || l.lib || l.budget);
        const vus = new Set();
        for (const [i, l] of lignes.entries()) {
          if (!/^[A-Z0-9_-]{1,8}$/.test(l.code)) return "Ligne " + (i + 1) + " : code de 1 à 8 lettres ou chiffres.";
          if (vus.has(l.code)) return "Le code de ligne « " + l.code + " » est en double."; vus.add(l.code);
          if (!l.lib) return "Ligne " + l.code + " : libellé manquant.";
          if (l.budget < 0 || Object.values(l.rep || {}).some(x => x < 0)) return "Ligne " + l.code + " : budget négatif.";
        }
        if (old) { const util = new Set(E.depensesProjet(D, code).map(x => x.lb).filter(Boolean)); for (const c of util) if (!vus.has(c)) return "La ligne « " + c + " » a des dépenses imputées : elle ne peut pas être retirée (réimputez-les d'abord)."; }
        const rec = { ...(old || {}), id: code, nom: v.nom.trim(), bailleur: v.bailleur.trim(), convention: v.convention, responsable: v.responsable, debut: v.debut, fin: v.fin, montant: E.num(v.montant) ? E.round(E.num(v.montant), 2) : "",
          bailleurId: (BAILLEURS.trouver(v.bailleur) || {}).id || "", modeleRapport: v.modeleRapport || "GEN", tauxIndirect: v.tauxIndirect === "" ? "" : E.num(v.tauxIndirect), tauxCofin: v.tauxCofin === "" ? "" : E.num(v.tauxCofin),
          devise: v.devise, taux: enDev ? taux : "", methodeTaux: enDev ? v.methodeTaux : "budget", decoupage: P_.length ? v.decoupage : "aucun", compteTreso: v.compteTreso, compteFin: v.compteFin, statut: v.statut, lignes };
        S.put("projets", rec); cree = code; return true;
      } });
    if (cree) { U.majDatalists(); U.toast(old ? "Projet enregistré." : "Projet " + cree + " créé."); if (!opt.keepParent) A.route(); }
    return cree;
  };

  const cellPer = c => `<td class="r"><b class="${c.taux != null && c.taux > 100 ? "neg" : ""}">${U.mz(c.reel)}</b><br><small class="mut">${U.m(c.budget)}${c.budget ? " · " + pct(c.taux) : ""}</small></td>`;
  // ================= SUIVI BUDGÉTAIRE =================
  P.pbu = { render(host) {
    if (bloque(host)) return;
    const D = d(); const p = choixProjet(D); if (!p) return vide(host, "Suivi budgétaire");
    if (!st.d1 || st.pid !== p.id) { [st.d1, st.d2] = periodeDefaut(D, p); st.pid = p.id; }
    const s = E.suiviProjet(D, p.id, st.d1, st.d2);
    const depasse = s.lignes.filter(l => l.taux != null && l.taux > 100 && !l.hors);
    const loc = !s.enDev || st.mon === "loc"; const dv = loc ? D.devise : s.devise;
    const k = (o, x) => loc ? o[x] : o[x + "Dev"]; const mm = v => U.m(v);
    const tx = v => E.fmt(v, v < 10 ? 6 : 3);
    const sp = E.suiviPeriodes(D, p.id, st.d2);
    host.innerHTML = A.entete("Suivi budgétaire", U.esc(p.nom) + " · " + U.esc(p.bailleur || ""), [U.btn("Rapport du bailleur", "pri", "rbail"), U.btn("Rapport détaillé", "sec", "rapport"), U.btn("Excel (CSV)", "sec", "csv")].join("")) +
      `<div class="card form"><div class="tbar2"><label class="lab">Projet</label><select id="pj" class="inl">${optProjets(D, p.id)}</select>
        <label class="lab">Du</label><input id="d1" type="date" class="inl" value="${st.d1}"><label class="lab">au</label><input id="d2" type="date" class="inl" value="${st.d2}">
        <div class="perb">${[["tout", "Depuis le début"], ["exo", "Exercice"], ["tri", "Trimestre"], ["mois", "Mois"]].map(([k, t]) => `<button data-per="${k}">${t}</button>`).join("")}</div>
        ${s.enDev ? `<div class="perb">${[["dev", s.devise], ["loc", D.devise]].map(([x, t]) => `<button data-mon="${x}" class="${(x === "loc") === loc ? "on" : ""}">${t}</button>`).join("")}</div>` : ""}</div></div>
      ${s.enDev ? `<div class="banner info">Budget en <b>${U.esc(s.devise)}</b> · taux du budget 1 ${U.esc(s.devise)} = ${tx(s.tauxBudget)} ${U.esc(D.devise)} · dépenses converties ${s.methodeTaux === "moyen" ? "au taux moyen des fonds reçus : <b>" + tx(s.tauxUtilise) + "</b>" : "au taux du budget"}${s.ecartChange ? ` · écart de change sur les fonds reçus : <b class="${s.ecartChange < 0 ? "neg" : ""}">${U.m(s.ecartChange)} ${U.esc(D.devise)}</b> (${s.ecartChange > 0 ? "gain" : "perte"})` : ""}</div>` : ""}
      <div class="kpis">
        <div class="card kpi"><small>Budget</small><b>${mm(k(s, "budget"))}</b><span>${U.esc(dv)}${s.enDev ? " · " + (loc ? U.m(s.budgetDev) + " " + U.esc(s.devise) : U.m(s.budget) + " " + U.esc(D.devise)) : ""}</span></div>
        <div class="card kpi"><small>Dépensé (cumul au ${U.d(st.d2)})</small><b>${mm(k(s, "cumul"))}</b><span>${pct(s.taux)} du budget${s.tempsEcoule != null ? " · " + pct(s.tempsEcoule) + " du temps écoulé" : ""}</span></div>
        <div class="card kpi"><small>Dépensé sur la période</small><b>${mm(k(s, "periode"))}</b><span>${U.d(st.d1)} – ${U.d(st.d2)}</span></div>
        <div class="card kpi"><small>Fonds reçus (cumul)</small><b>${mm(k(s, "recu"))}</b><span>Reste à recevoir ${mm(k(s, "aRecevoir"))}</span></div>
        <div class="card kpi ${s.solde < 0 ? "alerte" : ""}"><small>Disponible (reçu − dépensé)</small><b>${mm(k(s, "solde"))}</b><span>${s.solde < 0 ? "Préfinancement par la structure" : "Trésorerie du projet"}</span></div>
      </div>
      ${depasse.length ? `<div class="banner warn">Dépassement budgétaire : ${depasse.map(l => U.esc(l.code + " " + l.lib) + " (" + pct(l.taux) + ")").join(", ")}.</div>` : ""}
      ${s.lignes.some(l => l.hors) ? `<div class="banner info">Certaines dépenses imputées au projet n'ont pas de ligne budgétaire (aucun préfixe de compte ne correspond). <a href="#/pdp">Les affecter à une ligne</a>.</div>` : ""}
      <div class="card tcard"><table class="t"><thead><tr><th>Code</th><th>Ligne budgétaire</th><th class="r">Budget</th><th class="r">Période</th><th class="r">Cumul</th><th class="r">Reste</th><th style="width:200px">Exécution</th></tr></thead><tbody>
      ${s.lignes.map(l => `<tr class="${l.hors ? "mut" : ""}" data-lb="${U.esc(l.code)}" style="cursor:pointer"><td class="mono">${U.esc(l.code)}</td><td>${U.esc(l.lib)}</td><td class="r">${mm(k(l, "budget"))}</td><td class="r">${U.mz(k(l, "periode"))}</td><td class="r">${U.mz(k(l, "cumul"))}</td><td class="r ${k(l, "reste") < 0 ? "neg" : ""}">${mm(k(l, "reste"))}</td><td><div class="jx">${barre(l.taux)}<span>${pct(l.taux)}</span></div></td></tr>`).join("")}
      <tr class="tot"><td></td><td>Total (${U.esc(dv)})</td><td class="r">${mm(k(s, "budget"))}</td><td class="r">${mm(k(s, "periode"))}</td><td class="r">${mm(k(s, "cumul"))}</td><td class="r">${mm(k(s, "reste"))}</td><td><div class="jx">${barre(s.taux)}<span>${pct(s.taux)}</span></div></td></tr></tbody></table></div>
      ${sp ? `<h3 class="h3s">Exécution par ${p.decoupage === "annee" ? "année" : "trimestre"} <small class="mut">(${U.esc(sp.devise)} · réalisé / budget de la période)</small></h3>
      <div class="card tcard tscroll"><table class="t perx"><thead><tr><th>Ligne</th>${sp.periodes.map(x => `<th class="r">${U.esc(x.lib)}</th>`).join("")}<th class="r">Total</th></tr></thead><tbody>
        ${sp.lignes.map(l => `<tr class="${l.hors ? "mut" : ""}"><td><span class="mono">${U.esc(l.code)}</span> ${U.esc(l.lib)}</td>${l.cells.concat([l.total]).map(c => cellPer(c)).join("")}</tr>`).join("")}
        <tr class="tot"><td>Total</td>${sp.totaux.concat([sp.total]).map(c => cellPer(c)).join("")}</tr></tbody></table></div>` : ""}
      <p class="mut sm">Cliquez sur une ligne pour voir ses dépenses. Le cumul part du début du projet, même sur plusieurs exercices.${s.enDev ? " Le taux d'exécution est calculé dans la devise du budget." : ""}</p>`;
    const go = () => { st.d1 = host.querySelector("#d1").value; st.d2 = host.querySelector("#d2").value; if (st.d1 > st.d2) { U.toast("La date de début est après la date de fin.", "err"); return; } A.route(); };
    host.querySelector("#pj").onchange = e => { st.projet = e.target.value; st.d1 = ""; A.route(); };
    host.querySelector("#d1").onchange = go; host.querySelector("#d2").onchange = go;
    host.onclick = e => A.action(async () => {
      const mo = e.target.closest("[data-mon]")?.dataset.mon; if (mo) { st.mon = mo; A.route(); return; }
      const per = e.target.closest("[data-per]")?.dataset.per;
      if (per) { const fin = st.d2 || E.today(); if (per === "tout") [st.d1, st.d2] = periodeDefaut(D, p); if (per === "exo") { st.d1 = D.exoDebut; st.d2 = D.exoFin; } if (per === "mois") st.d1 = fin.slice(0, 8) + "01"; if (per === "tri") { const m = +fin.slice(5, 7); st.d1 = fin.slice(0, 5) + String(m - ((m - 1) % 3)).padStart(2, "0") + "-01"; } A.route(); return; }
      const tr = e.target.closest("tr[data-lb]"); if (tr) { st.filtre = p.id; st.lb = tr.dataset.lb || "-"; location.hash = "#/pdp"; return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "csv") { const R = [["Code", "Ligne budgétaire", "Budget (" + dv + ")", "Période", "Cumul", "Reste", "Taux %"], ...s.lignes.map(l => [l.code, l.lib, k(l, "budget"), k(l, "periode"), k(l, "cumul"), k(l, "reste"), l.taux == null ? "" : l.taux]), ["", "Total", k(s, "budget"), k(s, "periode"), k(s, "cumul"), k(s, "reste"), s.taux]];
        if (sp) { R.push([], ["Exécution par période (" + sp.devise + ")"], ["Code", "Ligne", ...sp.periodes.flatMap(x => [x.lib + " budget", x.lib + " réalisé", x.lib + " écart"]), "Total budget", "Total réalisé", "Total écart"]); sp.lignes.forEach(l => R.push([l.code, l.lib, ...l.cells.concat([l.total]).flatMap(c => [c.budget, c.reel, c.ecart])])); R.push(["", "Total", ...sp.totaux.concat([sp.total]).flatMap(c => [c.budget, c.reel, c.ecart])]); }
        U.csv("suivi_" + p.id + "_" + st.d2, R); }
      if (a === "rapport") P.prjRapport(p.id, st.d1, st.d2);
      if (a === "rbail") return P.rapportBailleur(p.id, st.d1, st.d2);
    });
  } };

  // ---------- rapport au format du bailleur ----------
  const valR = (v, dec, pct) => typeof v === "number" ? (pct ? E.fmt(v, 1) : E.fmt(v, dec)) : U.esc(v == null ? "" : v);
  P.rapportBailleurHtml = (doc) => `<table class="ent">${doc.entete.map(([k, v]) => `<tr><td style="width:30%"><b>${U.esc(k)}</b></td><td>${U.esc(v)}</td></tr>`).join("")}</table>
    ${doc.sections.map(sec => `<h2>${U.esc(sec.titre)}</h2><table><thead><tr>${sec.cols.map((c, i) => `<th class="${(sec.num || []).includes(i) ? "r" : ""}">${U.esc(c)}</th>`).join("")}</tr></thead><tbody>
      ${sec.lignes.map(l => `<tr class="${l.tot ? "tot" : ""}">${l.c.map((v, i) => { const x = valR(v, E.decDevise(doc.devise), /%/.test(sec.cols[i] || "")); return `<td class="${(sec.num || []).includes(i) ? "r" : ""}">${l.sous && i === 1 ? "<b>" + x + "</b>" : x}</td>`; }).join("")}</tr>`).join("")}</tbody></table>${sec.note ? `<p class="mut" style="font-size:9pt">${U.esc(sec.note)}</p>` : ""}`).join("")}
    ${doc.attestation ? `<h2>Attestation</h2><p>${U.esc(doc.attestation)}</p>` : ""}
    <table style="margin-top:36px;border:0"><tr>${(doc.signatures || ["Établi par", "Approuvé par"]).map(x => `<td style="border:0;width:50%">${U.esc(x)}<br><br><br>Nom, date et signature</td>`).join("")}</tr></table>`;
  P.rapportBailleurXlsx = async (doc, nom) => {
    const styles = [{ font: { name: "Arial", sz: 9 }, border: { left: "thin", right: "thin", top: "thin", bottom: "thin" } }, { font: { name: "Arial", sz: 9, b: true }, fill: "DCE6F2", border: { left: "thin", right: "thin", top: "thin", bottom: "thin" }, align: { wrap: true, v: "center" } },
      { font: { name: "Arial", sz: 13, b: true, color: "0B2547" } }, { font: { name: "Arial", sz: 9, b: true }, fill: "F2F2F2", border: { left: "thin", right: "thin", top: "thin", bottom: "thin" } }, { font: { name: "Arial", sz: 9 } }];
    const sheets = doc.sections.map((sec, si) => { const cells = []; let r = 0; cells.push([r++, 0, doc.titre, 2]); cells.push([r++, 0, sec.titre, 2]); doc.entete.forEach(([k, v]) => cells.push([r, 0, k, 4], [r++, 1, v, 4])); r++;
      sec.cols.forEach((c, i) => cells.push([r, i, c, 1])); r++;
      sec.lignes.forEach(l => { l.c.forEach((v, i) => cells.push([r, i, typeof v === "number" ? E.round(v, 2) : (v == null ? "" : String(v)), l.tot || l.sous ? 3 : 0])); r++; });
      if (sec.note) { r++; cells.push([r++, 0, sec.note, 4]); }
      if (si === doc.sections.length - 1 && doc.attestation) { r++; cells.push([r++, 0, "Attestation : " + doc.attestation, 4]); r++; (doc.signatures || []).forEach((x, i) => cells.push([r, i * 2, x, 4])); }
      const cols = {}; sec.cols.forEach((c, i) => cols[i] = i === 1 || (i === 0 && sec.cols.length < 5) ? 48 : 18); cols[0] = Math.max(cols[0], 12);
      return { name: (sec.titre.split("·")[0].trim() || "Feuille " + (si + 1)).slice(0, 31), cols, cells, landscape: sec.cols.length > 5 }; });
    const blob = await XLSX.classeur({ styles, sheets }); await U.enregistrerBlob(blob, nom + ".xlsx");
  };
  P.rapportBailleur = async (code, d1, d2) => {
    const D = d(); const doc = E.rapportBailleur(D, code, d1, d2); if (!doc) return;
    if (doc.generique) return P.prjRapport(code, d1, d2);
    const nom = ("Rapport_" + (doc.bailleur ? doc.bailleur.sigle : "bailleur") + "_" + code + "_" + d2).replace(/[^\w-]+/g, "_");
    await U.modal({ title: doc.titre, sub: (doc.bailleur ? doc.bailleur.nom + " · " : "") + "période du " + U.d(d1) + " au " + U.d(d2), w: 1100,
      html: (doc.bailleur ? `<div class="banner info">${U.esc(doc.bailleur.note)}${doc.bailleur.delai ? ` Échéance : ${U.d(E.addDays(d2, doc.bailleur.delai))}.` : ""}</div>` : "") + `<div class="rapb">${P.rapportBailleurHtml(doc)}</div>`,
      btns: [["Fermer", "sec", "cancel"], ["Excel (format du bailleur)", "sec", "okx"], ["Imprimer le rapport", "pri", "ok"]],
      onSave: async (_v, act) => { if (act === "okx") await P.rapportBailleurXlsx(doc, nom); else U.imprimer(doc.titre + " · " + doc.projet.id, P.rapportBailleurHtml(doc), { paysage: true }); return false; } });
  };

  // ---------- bailleurs par défaut ----------
  P.pbl = { render(host) {
    const D = d(); const util = {}; E.projets(D, true).forEach(p => { const b = BAILLEURS.trouver(p.bailleurId || p.bailleur); if (b) (util[b.id] = util[b.id] || []).push(p.id); });
    host.innerHTML = A.entete("Bailleurs et modèles de rapport", "Bailleurs de fonds préconfigurés : devise, périodicité, rubriques budgétaires et format de rapport financier", "") +
      `<div class="card tcard"><table class="t"><thead><tr><th>Bailleur</th><th>Type</th><th>Devise</th><th>Rapport financier</th><th>Périodicité</th><th class="r">Délai</th><th>Projets</th><th></th></tr></thead><tbody>
      ${BAILLEURS.liste.map(b => `<tr><td><b>${U.esc(b.sigle)}</b> · ${U.esc(b.nom)}<br><span class="mut sm">${U.esc(b.note)}</span></td><td>${U.esc(b.type)}</td><td>${U.esc(b.devise)}</td><td>${U.esc(BAILLEURS.MODELES[b.modele])}</td><td>${U.esc(b.periodicite)}</td><td class="r">${b.delai} j</td><td class="mono">${(util[b.id] || []).join(", ")}</td><td class="r">${A.lectureSeule() ? "" : U.btn("Créer un projet", "ghost sm", "np:" + b.id)}</td></tr>`).join("")}</tbody></table></div>
      <p class="mut sm">Un bailleur absent de la liste peut être saisi librement dans la fiche du projet : choisissez alors son modèle de rapport (standard budget / réalisé par défaut). Le rapport du bailleur s'obtient dans « Suivi budgétaire » → « Rapport du bailleur », en aperçu, PDF ou Excel.</p>`;
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a || !a.startsWith("np:")) return; const b = BAILLEURS.liste.find(x => x.id === a.slice(3)); P._nvBailleur = b; await P.prjForm(); });
  } };

  // rapport financier imprimable pour le bailleur
  P.prjRapport = (code, d1, d2) => {
    const D = d(); const s = E.suiviProjet(D, code, d1, d2); const p = s.projet; const sp = E.suiviPeriodes(D, code, d2);
    const deps = E.depensesProjet(D, code, d1, d2).sort((a, b) => a.date < b.date ? -1 : 1);
    const vers = E.versementsProjet(D, code, d1, d2).sort((a, b) => a.date < b.date ? -1 : 1);
    const libLb = Object.fromEntries((p.lignes || []).map(l => [l.code, l.lib]));
    const dv = s.enDev ? s.devise : D.devise, k = (o, x) => s.enDev ? o[x + "Dev"] : o[x];
    const recuAvant = E.round(k(s, "recu") - k(s, "recuPer"), 2), depAvant = E.round(k(s, "cumul") - k(s, "periode"), 2);
    const tx = v => E.fmt(v, v < 10 ? 6 : 3);
    U.imprimer("Rapport financier " + p.id, `
      <p><b>${U.esc(p.nom)}</b> (${U.esc(p.id)})<br>Bailleur : ${U.esc(p.bailleur || "—")}${p.convention ? " · Convention n° " + U.esc(p.convention) : ""}<br>
      Durée du projet : ${U.d(p.debut)} – ${U.d(p.fin)} · Période du rapport : <b>${U.d(d1)} – ${U.d(d2)}</b> · Montants en <b>${U.esc(dv)}</b>
      ${s.enDev ? `<br>Taux du budget : 1 ${U.esc(s.devise)} = ${tx(s.tauxBudget)} ${U.esc(D.devise)} · dépenses converties ${s.methodeTaux === "moyen" ? "au taux moyen pondéré des fonds reçus (" + tx(s.tauxUtilise) + ")" : "au taux du budget"}` : ""}</p>
      <h2>1. Ressources et emplois</h2>
      <table><thead><tr><th></th><th class="r">Antérieur</th><th class="r">Période</th><th class="r">Cumul</th>${s.enDev ? `<th class="r">Cumul en ${U.esc(D.devise)}</th>` : ""}</tr></thead><tbody>
      <tr><td>Fonds reçus du bailleur</td><td class="r">${U.m(recuAvant)}</td><td class="r">${U.m(k(s, "recuPer"))}</td><td class="r">${U.m(k(s, "recu"))}</td>${s.enDev ? `<td class="r">${U.m(s.recu)}</td>` : ""}</tr>
      <tr><td>Dépenses du projet</td><td class="r">${U.m(depAvant)}</td><td class="r">${U.m(k(s, "periode"))}</td><td class="r">${U.m(k(s, "cumul"))}</td>${s.enDev ? `<td class="r">${U.m(s.cumul)}</td>` : ""}</tr>
      <tr class="tot"><td>Solde disponible</td><td class="r">${U.m(recuAvant - depAvant)}</td><td class="r">${U.m(k(s, "recuPer") - k(s, "periode"))}</td><td class="r">${U.m(k(s, "solde"))}</td>${s.enDev ? `<td class="r">${U.m(s.solde)}</td>` : ""}</tr></tbody></table>
      <p>Montant de la convention : ${U.m(E.num(p.montant) || s.budgetDev)} ${U.esc(dv)} · reste à recevoir : ${U.m(k(s, "aRecevoir"))} ${U.esc(dv)}${s.ecartChange ? ` · écart de change sur les fonds reçus : ${U.m(s.ecartChange)} ${U.esc(D.devise)}` : ""}</p>
      <h2>2. Exécution budgétaire</h2>
      <table><thead><tr><th>Code</th><th>Ligne budgétaire</th><th class="r">Budget</th><th class="r">Période</th><th class="r">Cumul</th><th class="r">Reste</th><th class="r">Taux</th></tr></thead><tbody>
      ${s.lignes.map(l => `<tr><td>${U.esc(l.code)}</td><td>${U.esc(l.lib)}</td><td class="r">${U.m(k(l, "budget"))}</td><td class="r">${U.m(k(l, "periode"))}</td><td class="r">${U.m(k(l, "cumul"))}</td><td class="r">${U.m(k(l, "reste"))}</td><td class="r">${pct(l.taux)}</td></tr>`).join("")}
      <tr class="tot"><td></td><td>Total</td><td class="r">${U.m(k(s, "budget"))}</td><td class="r">${U.m(k(s, "periode"))}</td><td class="r">${U.m(k(s, "cumul"))}</td><td class="r">${U.m(k(s, "reste"))}</td><td class="r">${pct(s.taux)}</td></tr></tbody></table>
      ${sp ? `<h2>3. Exécution par ${p.decoupage === "annee" ? "année" : "trimestre"}</h2>
      <table><thead><tr><th>Ligne</th>${sp.periodes.map(x => `<th class="r">${U.esc(x.lib)}<br>budget / réalisé</th>`).join("")}<th class="r">Total</th></tr></thead><tbody>
      ${sp.lignes.map(l => `<tr><td>${U.esc(l.code + " " + l.lib)}</td>${l.cells.concat([l.total]).map(c => `<td class="r">${U.m(c.budget)}<br>${U.m(c.reel)}${c.budget ? " (" + pct(c.taux) + ")" : ""}</td>`).join("")}</tr>`).join("")}
      <tr class="tot"><td>Total</td>${sp.totaux.concat([sp.total]).map(c => `<td class="r">${U.m(c.budget)}<br>${U.m(c.reel)}${c.budget ? " (" + pct(c.taux) + ")" : ""}</td>`).join("")}</tr></tbody></table>` : ""}
      <h2>${sp ? 4 : 3}. Fonds reçus sur la période</h2>
      <table><thead><tr><th>Date</th><th>Référence</th><th>Libellé</th>${s.enDev ? `<th class="r">Montant ${U.esc(s.devise)}</th><th class="r">Taux</th>` : ""}<th class="r">Montant ${U.esc(D.devise)}</th></tr></thead><tbody>
      ${vers.map(v => `<tr><td>${U.d(v.date)}</td><td>${U.esc(v.ref || "")}</td><td>${U.esc(v.lib || "")}</td>${s.enDev ? `<td class="r">${U.m(E.num(v.montantDev) || E.num(v.montant) / s.tauxBudget)}</td><td class="r">${tx(E.num(v.montantDev) ? E.num(v.montant) / E.num(v.montantDev) : s.tauxBudget)}</td>` : ""}<td class="r">${U.m(v.montant)}</td></tr>`).join("") || `<tr><td colspan="${s.enDev ? 6 : 4}">Aucun versement sur la période.</td></tr>`}</tbody></table>
      <h2>${sp ? 5 : 4}. Détail des dépenses de la période</h2>
      <table><thead><tr><th>Date</th><th>Pièce</th><th>Compte</th><th>Libellé</th><th>Ligne</th><th class="r">Montant ${U.esc(D.devise)}</th>${s.enDev ? `<th class="r">Montant ${U.esc(s.devise)}</th>` : ""}</tr></thead><tbody>
      ${deps.map(l => `<tr><td>${U.d(l.date)}</td><td>${U.esc(l.num)}</td><td>${U.esc(l.compte)}</td><td>${U.esc(l.lib || "")}</td><td>${U.esc(l.lb ? l.lb + " " + (libLb[l.lb] || "") : "—")}</td><td class="r">${U.m(l.montant)}</td>${s.enDev ? `<td class="r">${U.m(l.montant / s.tauxUtilise)}</td>` : ""}</tr>`).join("") || `<tr><td colspan="${s.enDev ? 7 : 6}">Aucune dépense sur la période.</td></tr>`}
      <tr class="tot"><td colspan="5">Total des dépenses</td><td class="r">${U.m(s.periode)}</td>${s.enDev ? `<td class="r">${U.m(s.periodeDev)}</td>` : ""}</tr></tbody></table>
      <table style="margin-top:40px;border:0"><tr><td style="border:0;width:50%">Établi par :<br><br><br>Nom, date et signature</td><td style="border:0">Approuvé par :<br><br><br>Nom, date et signature</td></tr></table>`, { paysage: !!sp && sp.periodes.length > 4 });
  };

  // ================= DÉPENSES IMPUTÉES =================
  P.pdp = { render(host) {
    if (bloque(host)) return;
    const D = d(); if (!E.projets(D, true).length) return vide(host, "Dépenses imputées");
    if (!st.dd1) { st.dd1 = D.exoDebut; st.dd2 = D.exoFin; }
    const f = st.filtre || "tous";
    const libProj = c => { const p = E.projet(D, c); return p ? p.nom : ""; };
    const libLb = (c, lb) => { const p = E.projet(D, c); const l = p && (p.lignes || []).find(x => x.code === lb); return l ? l.lib : ""; };
    const L = E.lignes(D).filter(l => E.estDepense(l.compte) && l.date >= st.dd1 && l.date <= st.dd2 && l.jrn !== "AN" && (f === "tous" ? true : f === "non" ? !l.proj : f === "imp" ? !!l.proj : l.proj === f) && (!st.lb || f === "tous" || f === "non" || f === "imp" ? true : st.lb === "-" ? !l.lb : l.lb === st.lb));
    const rows = L.map(l => ({ id: l.pid + ":" + l.i, pid: l.pid, date: l.date, num: l.num, compte: l.compte, lib: l.lib, tiers: l.tiers, proj: l.proj, lb: l.lb, montant: E.round(l.d - l.c, 2), clos: !!(E.verrou(D) && l.date <= E.verrou(D)) }));
    const projSel = E.projet(D, f);
    host.innerHTML = A.entete("Dépenses imputées", "Charges et investissements, imputés ou non à un projet", [U.btn("Imputer / réimputer", "pri", "imp"), U.btn("Retirer l'imputation", "sec", "rm"), U.btn("Voir la pièce", "sec", "voir")].join("")) +
      `<div class="card form"><div class="tbar2"><label class="lab">Afficher</label><select id="fp" class="inl"><option value="tous" ${f === "tous" ? "selected" : ""}>Toutes les dépenses</option><option value="non" ${f === "non" ? "selected" : ""}>Non imputées</option><option value="imp" ${f === "imp" ? "selected" : ""}>Imputées (tous projets)</option>${optProjets(D, f)}</select>
      ${projSel ? `<label class="lab">Ligne</label><select id="fl" class="inl"><option value="">Toutes</option>${(projSel.lignes || []).map(l => `<option value="${U.esc(l.code)}" ${st.lb === l.code ? "selected" : ""}>${U.esc(l.code + " · " + l.lib)}</option>`).join("")}<option value="-" ${st.lb === "-" ? "selected" : ""}>Sans ligne budgétaire</option></select>` : ""}
      <label class="lab">Du</label><input id="d1" type="date" class="inl" value="${st.dd1}"><label class="lab">au</label><input id="d2" type="date" class="inl" value="${st.dd2}"></div></div><div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "depenses_projets", rows, multi: true, cols: [
      { k: "date", t: "Date", f: r => U.d(r.date), csv: r => U.d(r.date) }, { k: "num", t: "Pièce", mono: 1 }, { k: "compte", t: "Compte", mono: 1 }, { k: "lib", t: "Libellé" }, { k: "tiers", t: "Tiers" },
      { k: "proj", t: "Projet", f: r => r.proj ? `<span class="mono">${U.esc(r.proj)}</span> <small class="mut">${U.esc(libProj(r.proj))}</small>` : `<span class="mut">—</span>`, csv: r => r.proj },
      { k: "lb", t: "Ligne budgétaire", f: r => r.proj ? (r.lb ? `<span class="mono">${U.esc(r.lb)}</span> <small class="mut">${U.esc(libLb(r.proj, r.lb))}</small>` : U.pill("À affecter")) : "", csv: r => r.lb },
      { k: "montant", t: "Montant", al: "r", f: r => U.m(r.montant) }], foot: R => ["Total", "", "", R.length + " ligne(s)", "", "", "", U.m(R.reduce((t, r) => t + r.montant, 0))], onOpen: id => location.hash = "#/sai/" + id.split(":")[0] });
    const go = () => { st.dd1 = host.querySelector("#d1").value; st.dd2 = host.querySelector("#d2").value; A.route(); };
    host.querySelector("#fp").onchange = e => { st.filtre = e.target.value; st.lb = ""; A.route(); };
    const fl = host.querySelector("#fl"); if (fl) fl.onchange = e => { st.lb = e.target.value; A.route(); };
    host.querySelector("#d1").onchange = go; host.querySelector("#d2").onchange = go;
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      const ids = T.sel(); if (!ids.length) throw new Error("Cochez les lignes de dépense concernées.");
      if (a === "voir") { location.hash = "#/sai/" + ids[0].split(":")[0]; return; }
      if (rows.some(r => ids.includes(r.id) && r.clos)) throw new Error("Certaines lignes sont dans une période clôturée : leur imputation ne peut plus être modifiée.");
      if (a === "rm") { if (!(await U.confirm("Retirer l'imputation de " + ids.length + " ligne(s) ?", "Retirer"))) return; P.prjImputer(ids, "", ""); U.toast(ids.length + " ligne(s) désimputée(s)."); A.route(); return; }
      if (a === "imp") {
        const actifs = E.projets(D); if (!actifs.length) throw new Error("Aucun projet en cours : créez ou rouvrez un projet.");
        const p0 = E.projet(D, f) && E.projet(D, f).statut !== "Clôturé" ? f : actifs[0].id;
        const v = await U.modal({ title: "Imputer " + ids.length + " ligne(s)", sub: "Total " + U.m(rows.filter(r => ids.includes(r.id)).reduce((s, r) => s + r.montant, 0)) + " " + D.devise, w: 560,
          fields: [{ k: "proj", l: "Projet", t: "sel", o: actifs.map(p => ({ v: p.id, t: p.id + " · " + p.nom })), v: p0, w: "full" }, { k: "lb", l: "Ligne budgétaire", t: "sel", o: [{ v: "", t: "Automatique (selon le compte)" }, ...(E.projet(D, p0).lignes || []).map(l => ({ v: l.code, t: l.code + " · " + l.lib }))], v: "", w: "full" }],
          onChange: (k, val, md) => { if (k !== "proj") return; md.querySelector("[name=lb]").innerHTML = `<option value="">Automatique (selon le compte)</option>` + (E.projet(D, val).lignes || []).map(l => `<option value="${U.esc(l.code)}">${U.esc(l.code + " · " + l.lib)}</option>`).join(""); }, ok: "Imputer" });
        if (!v) return; const n = P.prjImputer(ids, v.proj, v.lb); U.toast(n.ok + " ligne(s) imputée(s) au projet " + v.proj + (n.sans ? " · " + n.sans + " sans ligne budgétaire (aucun compte ne correspond)" : "") + "."); A.route();
      }
    });
  } };
  // modifie l'imputation de lignes « pid:index » (n'affecte ni les comptes ni les soldes)
  P.prjImputer = (ids, proj, lb) => {
    const D = d(); const parP = {}; ids.forEach(x => { const [pid, i] = x.split(":"); (parP[pid] = parP[pid] || []).push(+i); }); let ok = 0, sans = 0;
    for (const pid in parP) { const pc = JSON.parse(JSON.stringify(D.pieces[pid])); for (const i of parP[pid]) { const l = pc.lignes[i]; if (!l || !E.estDepense(l.compte)) continue; if (proj) { l.proj = proj; l.lb = lb || E.ligneBudget(D, proj, l.compte); if (!l.lb) sans++; } else { delete l.proj; delete l.lb; } ok++; } S.put("pieces", pc, { silent: true }); }
    return { ok, sans };
  };

  // ================= FONDS REÇUS =================
  P.pfo = { render(host) {
    if (bloque(host)) return;
    const D = d(); if (!E.projets(D, true).length) return vide(host, "Fonds reçus");
    const auj = E.today();
    const resume = E.projets(D, true).map(p => { const s = E.suiviProjet(D, p.id, null, auj); return `<tr><td class="mono">${U.esc(p.id)}</td><td>${U.esc(p.nom)}</td><td>${U.esc(p.bailleur || "")}</td><td class="r">${U.m(E.num(p.montant) ? E.num(p.montant) * s.tauxBudget : s.budget)}${s.enDev ? `<br><small class="mut">${U.m(E.num(p.montant) || s.budgetDev)} ${U.esc(s.devise)}</small>` : ""}</td><td class="r">${U.m(s.recu)}</td><td class="r">${U.m(s.aRecevoir)}</td><td class="r">${U.m(s.cumul)}</td><td class="r ${s.solde < 0 ? "neg" : ""}">${U.m(s.solde)}</td></tr>`; }).join("");
    const rows = S.vals("versements").map(v => ({ ...v, nomProj: (E.projet(D, v.projet) || {}).nom || v.projet, bailleur: (E.projet(D, v.projet) || {}).bailleur || "", pnum: v.piece && D.pieces[v.piece] && !D.pieces[v.piece]._del ? D.pieces[v.piece].num : "" }));
    host.innerHTML = A.entete("Fonds reçus", "Versements des bailleurs (tranches) et trésorerie des projets", [U.btn("+ Nouveau versement", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Supprimer", "dan", "del")].join("")) +
      `<div class="card tcard"><table class="t"><thead><tr><th>Projet</th><th></th><th>Bailleur</th><th class="r">Convention</th><th class="r">Reçu</th><th class="r">Reste à recevoir</th><th class="r">Dépensé</th><th class="r">Disponible</th></tr></thead><tbody>${resume}</tbody></table></div><div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "versements", rows, cols: [
      { k: "date", t: "Date", f: r => U.d(r.date), csv: r => U.d(r.date) }, { k: "projet", t: "Projet", mono: 1 }, { k: "nomProj", t: "Intitulé" }, { k: "bailleur", t: "Bailleur" }, { k: "ref", t: "Référence" }, { k: "lib", t: "Libellé" },
      { k: "montant", t: "Montant", al: "r", f: r => U.m(r.montant) }, { k: "pnum", t: "Écriture", mono: 1, f: r => r.pnum || `<span class="mut">non comptabilisé</span>` }], foot: R => ["Total", "", "", "", "", "", U.m(R.reduce((t, r) => t + E.num(r.montant), 0)), ""], onOpen: id => P.verForm(id) });
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") return P.verForm();
      const id = T.one(); if (!id) throw new Error("Sélectionnez un versement."); const v = D.versements[id];
      if (a === "edit") return P.verForm(id);
      if (a === "del") {
        const pc = v.piece && D.pieces[v.piece] && !D.pieces[v.piece]._del ? D.pieces[v.piece] : null;
        if (pc && E.verrou(D) && pc.date <= E.verrou(D)) throw new Error("Versement comptabilisé dans une période clôturée : il ne peut plus être supprimé.");
        if (!(await U.confirm("Supprimer ce versement" + (pc ? " et son écriture " + pc.num : "") + " ?", "Supprimer", true))) return;
        if (pc) S.del("pieces", pc.id); S.del("versements", id); U.toast("Versement supprimé."); A.route();
      }
    });
  } };
  P.verForm = async (id) => {
    const D = d(); const old = id ? D.versements[id] : null;
    const pcOld = old && old.piece && D.pieces[old.piece] && !D.pieces[old.piece]._del ? D.pieces[old.piece] : null;
    if (pcOld && E.verrou(D) && pcOld.date <= E.verrou(D)) throw new Error("Versement d'une période clôturée : lecture seule.");
    const actifs = E.projets(D).concat(old && !E.projets(D).some(p => p.id === old.projet) && E.projet(D, old.projet) ? [E.projet(D, old.projet)] : []);
    if (!actifs.length) throw new Error("Aucun projet en cours.");
    const p0 = old ? old.projet : (E.projet(D, st.projet) && E.projet(D, st.projet).statut !== "Clôturé" ? st.projet : actifs[0].id);
    const tresoDe = pid => (E.projet(D, pid) || {}).compteTreso || E.liaison(D, 7);
    const finDe = pid => (E.projet(D, pid) || {}).compteFin || "";
    const date0 = old ? old.date : (E.today() > D.exoFin ? D.exoFin : E.today() < D.exoDebut ? D.exoDebut : E.today());
    await U.modal({ title: old ? "Versement" : "Nouveau versement reçu", sub: "Tranche de financement reçue d'un bailleur", w: 640,
      fields: [{ k: "projet", l: "Projet", t: "sel", o: actifs.map(p => ({ v: p.id, t: p.id + " · " + p.nom + " (" + (p.bailleur || "") + ")" })), v: p0, w: "full", ro: !!old },
        { k: "date", l: "Date de réception", t: "date", v: date0, req: 1 },
        { k: "montantDev", l: "Montant reçu en devise du projet", t: "num", v: old ? old.montantDev || "" : "" }, { k: "tauxR", l: "Taux réel (1 devise = … " + D.devise + ")", t: "num", v: old && E.num(old.montantDev) ? E.round(old.montant / old.montantDev, 6) : "" },
        { k: "montant", l: "Montant reçu (" + D.devise + ", crédité en banque)", t: "num", v: old ? old.montant : "", req: 1 },
        { k: "ref", l: "Référence (avis de crédit, n° de tranche)", v: old ? old.ref : "" }, { k: "lib", l: "Libellé", v: old ? old.lib : "", ph: "ex. 1re tranche" },
        { k: "post", l: "Comptabiliser la réception", t: "chk", v: old ? !!pcOld : true, w: "full" },
        { k: "treso", l: "Compte de trésorerie débité", t: "compte", v: pcOld ? pcOld.lignes[0].compte : tresoDe(p0), add: { label: "Créer un compte", create: () => P.compteForm(null, { prefixe: "5", keepParent: true }) } }, { k: "fin", l: "Compte crédité", t: "compte", v: pcOld ? pcOld.lignes[1].compte : finDe(p0), ph: "ex. 7181, 4495", add: { label: "Créer un compte", create: () => P.compteForm(null, { keepParent: true }) } }],
      onChange: (k, v, md) => { if (k === "projet") { md.querySelector("[name=treso]").value = tresoDe(v); md.querySelector("[name=fin]").value = finDe(v); }
        const pr = E.projet(D, old ? old.projet : md.querySelector("[name=projet]").value) || {}; const dev = E.projetEnDevise(D, pr); const g = n => md.querySelector(`[name=${n}]`);
        ["montantDev", "tauxR"].forEach(n => g(n).closest(".f").style.display = dev ? "" : "none");
        if (dev) { g("montantDev").closest(".f").querySelector("label").textContent = "Montant reçu en " + pr.devise; if (!g("tauxR").value && (!k || k === "projet")) g("tauxR").value = pr.taux;
          if (k === "montantDev" || k === "tauxR" || k === "projet") { const m = E.num(g("montantDev").value) * E.num(g("tauxR").value); if (m > 0) g("montant").value = E.round(m, E.dec(D)); } } const on = md.querySelector("[name=post]").checked; ["treso", "fin"].forEach(n => md.querySelector(`[name=${n}]`).closest(".f").style.display = on ? "" : "none"); },
      onSave: v => {
        const m = E.round(E.num(v.montant), 2); if (!(m > 0)) return "Le montant doit être supérieur à 0.";
        if (!E.validIso(v.date)) return "Date invalide.";
        const pid = old ? old.projet : v.projet;
        if (v.post) {
          if (v.date < D.exoDebut || v.date > D.exoFin) return "Pour être comptabilisé, le versement doit être daté dans l'exercice (" + U.d(D.exoDebut) + " – " + U.d(D.exoFin) + ").";
          if (E.verrou(D) && v.date <= E.verrou(D)) return "Cette date est dans une période clôturée.";
          if (!E.compte(D, v.treso) || !/^5/.test(v.treso)) return "Choisissez un compte de trésorerie (classe 5) existant.";
          if (!E.compte(D, v.fin)) return "Le compte crédité « " + (v.fin || "") + " » n'existe pas dans le plan comptable.";
          if (v.fin === v.treso) return "Les deux comptes doivent être différents.";
        }
        const prj = E.projet(D, pid); const enDev = E.projetEnDevise(D, prj); const md_ = enDev ? E.round(E.num(v.montantDev), 2) : 0;
        if (enDev && !(md_ > 0)) return "Indiquez le montant reçu en " + prj.devise + " (avis de crédit) : il sert au suivi dans la devise du bailleur.";
        const rec = { ...(old || {}), projet: pid, date: v.date, montant: m, montantDev: enDev ? md_ : "", ref: v.ref, lib: v.lib };
        const saved = S.put("versements", rec);
        if (pcOld) S.del("pieces", pcOld.id);
        let piece = "";
        if (v.post) {
          const pr = E.projet(D, pid); const lib = (v.lib || "Fonds reçus") + " · " + pr.nom + (v.ref ? " · " + v.ref : "");
          const ecr = { jrn: E.journalTreso(D, v.treso), date: v.date, lib, lignes: [{ compte: v.treso, d: m, c: 0, lib }, { compte: v.fin, d: 0, c: m, lib }] };
          const err = E.verifierPiece(D, ecr); if (err.length) { S.put("versements", { ...saved, piece: "" }); return err[0]; }
          piece = S.posterAuto(ecr, { type: "Versement", id: saved.id, num: v.ref || pr.id }).id;
        }
        S.put("versements", { ...D.versements[saved.id], piece }, { silent: true });
        U.toast("Versement de " + U.m(m) + " " + D.devise + " enregistré" + (piece ? " et comptabilisé." : ".")); setTimeout(A.route, 10); return true;
      } });
  };
})();

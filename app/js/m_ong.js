/* NexaCompta — espace ONG, association, fondation et projet de développement.
   Bénéficiaires, plan de travail (activités, indicateurs, réalisation physique et financière), membres et cotisations,
   dons et donateurs (reçus), missions et avances au personnel, rapport d'activité pour le bailleur et l'assemblée générale.
   Liens avec la comptabilité (SYCEBNL) : la cotisation appelée est facturée à l'adhérent (701) ; le don est comptabilisé (7041,
   ou 754 et 34 pour un don en nature) ; l'avance de mission sort de la caisse ou de la banque (4211) et sa justification
   passe les charges imputées au projet, à la ligne budgétaire et à l'activité. */
(function () {
  const S = window.STORE, E = window.ENGINE, U = window.UI, A = window.APP, P = window.PAGES, M = window.METIER;
  const D = () => S.cur;
  const ICO = "M17 20h5v-2a4 4 0 0 0-5-3.9M9 20H2v-2a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v2M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm9 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6z";
  const projets = () => E.projets(D());
  const projOpts = vide => M.opts(projets().map(p => ({ v: p.id, t: p.id + " · " + p.nom })), vide);
  const lbOpts = (proj, vide) => M.opts(((E.projet(D(), proj) || {}).lignes || []).map(l => ({ v: l.code, t: l.code + " · " + l.lib })), vide);
  const cpt = (...L) => L.find(c => E.compte(D(), c)) || L[L.length - 1];
  const tresoDef = () => { const t = M.tresos(); return ((t.find(o => /^57/.test(o.v)) || t[0]) || {}).v || "571"; };
  const piece = (jrn, date, lib, ref, lignes, base) => M.ecrire(jrn, date, lib, ref, lignes, base);
  const jrnTreso = c => E.journalTreso(D(), c);
  const jrnOD = () => E.jrnDefaut(D(), "od");
  const CAT_BEN = ["Enfant (0-14 ans)", "Jeune (15-24 ans)", "Adulte (25-59 ans)", "Personne âgée (60 ans et plus)"];
  const trancheAge = a => a === "" ? "Âge inconnu" : a < 15 ? CAT_BEN[0] : a < 25 ? CAT_BEN[1] : a < 60 ? CAT_BEN[2] : CAT_BEN[3];

  // ================= ACCUEIL =================
  const accueil = () => {
    const d = D(); const auj = E.today(), an = auj.slice(0, 4);
    const ben = S.vals("beneficiaires"); const act = S.vals("activites");
    const enCours = act.filter(a => a.statut === "En cours").length, retard = act.filter(a => a.statut !== "Réalisée" && a.statut !== "Annulée" && a.fin && a.fin < auj).length;
    const cot = S.vals("factures").filter(f => f.origine && f.origine.type === "cotisation" && f.origine.annee === an);
    const cotDue = cot.reduce((s, f) => s + E.facReste(d, f), 0);
    const dons = S.vals("dons").filter(x => x.date.startsWith(an)).reduce((s, x) => s + E.num(x.montant), 0);
    const avances = S.vals("missions").filter(m => m.avance && !m.justifiee).reduce((s, m) => s + E.num(m.avance), 0);
    const P_ = projets(); const exe = P_.map(p => E.suiviProjet(d, p.id, null, auj)).filter(Boolean);
    const bud = exe.reduce((s, x) => s + E.num(x.budget), 0), dep = exe.reduce((s, x) => s + E.num(x.cumul), 0);
    return `<div class="card metier"><div class="ch">Association et projets · ${U.d(auj)}</div>
      ${M.kpis([["Projets en cours", P_.length, bud ? "exécution " + E.fmt(dep / bud * 100, 1) + " %" : "aucun budget", "g"], ["Activités", act.length, enCours + " en cours · " + retard + " en retard", retard ? "o" : ""], ["Bénéficiaires", ben.length, ben.filter(b => b.sexe === "F").length + " femmes et filles"], ["Cotisations " + an, U.m(cotDue), "restant à encaisser", cotDue ? "o" : ""], ["Dons " + an, U.m(dons), S.vals("dons").filter(x => x.date.startsWith(an)).length + " don(s)", "g"], ["Avances de mission", U.m(avances), "à justifier", avances ? "o" : ""]])}
      <div class="btl">${U.btn("+ Activité", "pri", "ong:act")}${U.btn("+ Bénéficiaire", "sec", "ong:ben")}${U.btn("+ Don", "sec", "ong:don")}${U.btn("+ Mission", "sec", "ong:mis")}${U.btn("Projets et budgets", "sec", "ong:prj")}${U.btn("Rapport d'activité", "sec", "ong:rpt")}</div></div>`;
  };
  const lier = host => host.addEventListener("click", e => { const b = e.target.closest("[data-act^='ong:']"); if (!b) return; const a = b.dataset.act.slice(4);
    A.action(async () => { if (a === "act") { if (await actForm()) location.hash = "#/act"; } else if (a === "ben") { if (await benForm()) location.hash = "#/ben"; } else if (a === "don") { if (await donForm()) location.hash = "#/don"; } else if (a === "mis") { if (await misForm()) location.hash = "#/mis"; } else location.hash = "#/" + a; }); });

  // ================= BÉNÉFICIAIRES =================
  const benForm = async id => {
    const old = id ? D().beneficiaires[id] : null; const b = old || {}; let cree = null;
    await U.modal({ title: old ? "Bénéficiaire " + old.num : "Nouveau bénéficiaire", sub: "Personne, ménage ou groupement touché par un projet", w: 860,
      fields: [{ k: "type", l: "Type", t: "sel", o: ["Personne", "Ménage", "Groupement", "École ou centre", "Communauté"], v: b.type || "Personne", w: "q" }, { k: "nom", l: "Nom", v: b.nom, req: 1, w: "q" }, { k: "prenoms", l: "Prénoms", v: b.prenoms, w: "q" }, { k: "sexe", l: "Sexe", t: "sel", o: [{ v: "", t: "—" }, { v: "F", t: "Féminin" }, { v: "M", t: "Masculin" }], v: b.sexe || "", w: "q" },
        { k: "naissance", l: "Date de naissance", t: "date", v: b.naissance, w: "q" }, { k: "tel", l: "Téléphone", v: b.tel, w: "q" }, { k: "localite", l: "Village ou quartier", v: b.localite, w: "q" }, { k: "commune", l: "Commune", v: b.commune, w: "q" },
        { k: "projet", l: "Projet", t: "sel", o: projOpts("— Aucun —"), v: b.projet || "", w: "half" }, { k: "categorie", l: "Catégorie (vulnérabilité, cible)", v: b.categorie, w: "half", ph: "ex. femme chef de ménage, orphelin, handicapé" },
        { k: "taille", l: "Personnes dans le ménage", t: "num", v: b.taille, w: "q" }, { k: "entree", l: "Date d'entrée au projet", t: "date", v: b.entree || E.today(), w: "q" }, { k: "statut", l: "Statut", t: "sel", o: ["Actif", "Sorti", "Transféré"], v: b.statut || "Actif", w: "q" }, { k: "piece", l: "Pièce d'identité", v: b.piece, w: "q" },
        { k: "notes", l: "Services reçus, observations", t: "area", v: b.notes, w: "full", rows: 2 }],
      onSave: v => { const rec = { ...(old || {}), ...v, nom: v.nom.toUpperCase() }; if (!old) rec.num = M.num("BEN", "BEN-"); cree = S.put("beneficiaires", rec).id; } });
    return cree;
  };
  P.ben = { render(host) {
    const st = P._ben || (P._ben = { projet: "" });
    const rows = S.vals("beneficiaires").filter(b => !st.projet || b.projet === st.projet).map(b => ({ id: b.id, num: b.num, nom: (b.nom + " " + (b.prenoms || "")).trim(), type: b.type || "", sexe: b.sexe || "", age: M.age(b.naissance), loc: [b.localite, b.commune].filter(Boolean).join(", "), projet: b.projet || "", cat: b.categorie || "", statut: b.statut || "Actif" }));
    const f = rows.filter(r => r.sexe === "F").length, m = rows.filter(r => r.sexe === "M").length;
    host.innerHTML = A.entete("Bénéficiaires", rows.length + " bénéficiaire(s) · " + f + " femmes et filles · " + m + " hommes et garçons", `<select id="bp" class="inl">${projOpts("Tous les projets").map(o => `<option value="${U.esc(o.v)}" ${o.v === st.projet ? "selected" : ""}>${U.esc(o.t)}</option>`).join("")}</select> ` + [U.btn("+ Bénéficiaire", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Importer (CSV)", "sec", "imp"), U.btn("Tableau par sexe et âge", "sec", "stat")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "beneficiaires", rows, sort: 1, chips: [{ t: "Tous" }, { t: "Femmes et filles", f: r => r.sexe === "F" }, { t: "Hommes et garçons", f: r => r.sexe === "M" }, { t: "Actifs", f: r => r.statut === "Actif" }],
      cols: [{ k: "num", t: "N°", mono: 1 }, { k: "nom", t: "Nom" }, { k: "type", t: "Type" }, { k: "sexe", t: "Sexe", al: "c" }, { k: "age", t: "Âge", al: "r" }, { k: "loc", t: "Localité" }, { k: "projet", t: "Projet", mono: 1 }, { k: "cat", t: "Catégorie" }, { k: "statut", t: "Statut" }], onOpen: id => benForm(id).then(x => x && A.route()), empty: "Aucun bénéficiaire." });
    host.querySelector("#bp").onchange = e => { st.projet = e.target.value; A.route(); };
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await benForm()) A.route(); return; }
      if (a === "stat") return statBen(st.projet);
      if (a === "imp") { const txt = await U.lireFichier(".csv,.txt"); if (!txt) return; const L = txt.split(/\r?\n/).filter(x => x.trim()); const sep = (L[0].match(/;/g) || []).length >= (L[0].match(/,/g) || []).length ? ";" : ",";
        let n = 0; for (const l of L.slice(1)) { const c = l.split(sep).map(x => x.replace(/^"|"$/g, "").trim()); if (!c[0]) continue; S.put("beneficiaires", { num: M.num("BEN", "BEN-"), nom: c[0].toUpperCase(), prenoms: c[1] || "", sexe: /^f/i.test(c[2] || "") ? "F" : /^m|^h/i.test(c[2] || "") ? "M" : "", naissance: E.validIso(c[3] || "") ? c[3] : "", localite: c[4] || "", commune: c[5] || "", tel: c[6] || "", projet: st.projet || "", type: "Personne", statut: "Actif", entree: E.today() }, { silent: true }); n++; }
        S.audit("Import", "beneficiaires", { id: "lot", lib: "Import : " + n }); U.toast(n + " bénéficiaire(s) importé(s). Colonnes attendues : nom ; prénoms ; sexe ; date de naissance ; localité ; commune ; téléphone."); return A.route(); }
      const id = T.one(); if (!id) throw new Error("Sélectionnez un bénéficiaire."); if (a === "edit" && await benForm(id)) A.route(); });
  } };
  const statBen = proj => { const B = S.vals("beneficiaires").filter(b => !proj || b.projet === proj); const cats = [...CAT_BEN, "Âge inconnu"];
    const n = (c, s) => B.filter(b => trancheAge(M.age(b.naissance)) === c && (s === "*" || (b.sexe || "") === s)).length;
    U.imprimer("Bénéficiaires par sexe et âge", `<h2>Bénéficiaires par sexe et tranche d'âge${proj ? " · projet " + U.esc(proj) : ""}</h2><table><tr><th>Tranche d'âge</th><th class="r">Femmes et filles</th><th class="r">Hommes et garçons</th><th class="r">Non précisé</th><th class="r">Total</th></tr>${cats.map(c => `<tr><td>${c}</td><td class="r">${n(c, "F")}</td><td class="r">${n(c, "M")}</td><td class="r">${n(c, "")}</td><td class="r">${n(c, "*")}</td></tr>`).join("")}<tr class="tot"><td>Total</td><td class="r">${B.filter(b => b.sexe === "F").length}</td><td class="r">${B.filter(b => b.sexe === "M").length}</td><td class="r">${B.filter(b => !b.sexe).length}</td><td class="r">${B.length}</td></tr></table>`); };

  // ================= ACTIVITÉS (plan de travail) =================
  const depAct = (actId) => E.lignes(D(), { brouillons: true }).filter(l => l.act === actId && E.estDepense(l.compte)).reduce((s, l) => s + l.d - l.c, 0);
  const actForm = async id => {
    const d = D(); const old = id ? d.activites[id] : null; const a = old ? JSON.parse(JSON.stringify(old)) : { projet: (projets()[0] || {}).id || "", statut: "Planifiée", debut: E.today(), fin: E.today(), indicateurs: [] };
    a.indicateurs = a.indicateurs || [];
    const ind = () => a.indicateurs.map((x, i) => `<tr data-i="${i}"><td><input class="cell w" data-f="lib" value="${U.esc(x.lib)}" placeholder="ex. Nombre de femmes formées"></td><td><input class="cell" data-f="unite" value="${U.esc(x.unite || "")}" placeholder="personnes"></td><td><input class="cell r" data-f="cible" value="${U.esc(x.cible ?? "")}"></td><td><input class="cell r" data-f="realise" value="${U.esc(x.realise ?? "")}"></td><td><button class="xbtn" data-rm="${i}">✕</button></td></tr>`).join("");
    const lire = md => md.querySelectorAll("#ig tr[data-i]").forEach(tr => { const x = a.indicateurs[+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach(i => x[i.dataset.f] = i.value.trim()); });
    let cree = null;
    await U.modal({ title: old ? "Activité " + old.code : "Nouvelle activité", sub: "Plan de travail : ce qui est prévu, par qui, quand, avec quel budget et quels résultats", w: 960,
      fields: [{ k: "code", l: "Code", v: a.code || "", w: "q", ph: "A1.1" }, { k: "lib", l: "Intitulé de l'activité", v: a.lib, req: 1, w: "tq" },
        { k: "projet", l: "Projet", t: "sel", o: projOpts("— Hors projet —"), v: a.projet, w: "half" }, { k: "lb", l: "Ligne budgétaire", t: "sel", o: lbOpts(a.projet, "— Choisir —"), v: a.lb || "", w: "half" },
        { k: "resultat", l: "Résultat attendu (cadre logique)", v: a.resultat, w: "half" }, { k: "responsable", l: "Responsable", v: a.responsable, w: "q" }, { k: "lieu", l: "Lieu", v: a.lieu, w: "q" },
        { k: "debut", l: "Début", t: "date", v: a.debut, req: 1, w: "q" }, { k: "fin", l: "Fin", t: "date", v: a.fin, req: 1, w: "q" }, { k: "budget", l: "Budget prévu", t: "num", v: a.budget ?? "", w: "q" }, { k: "statut", l: "Statut", t: "sel", o: ["Planifiée", "En cours", "Réalisée", "Reportée", "Annulée"], v: a.statut, w: "q" },
        { k: "physique", l: "Réalisation physique (%)", t: "num", v: a.physique ?? "", w: "q" }, { k: "commentaire", l: "Compte rendu, difficultés", t: "area", v: a.commentaire, w: "tq", rows: 2 }],
      after: `<div class="ch2">Indicateurs</div><div class="tscroll"><table class="t ed"><thead><tr><th>Indicateur</th><th style="width:120px">Unité</th><th style="width:100px">Cible</th><th style="width:100px">Réalisé</th><th></th></tr></thead><tbody id="ig">${ind()}</tbody></table></div><div class="btl">${U.btn("+ Indicateur", "ghost sm", "addi")}</div>`,
      onChange: (k, v, md) => { if (k === "projet") md.querySelector("[name=lb]").innerHTML = U.optionsHtml(lbOpts(v, "— Choisir —"), ""); },
      onClick: (e, md) => { lire(md); a.indicateurs.splice(+e.target.closest("[data-rm]").dataset.rm, 1); md.querySelector("#ig").innerHTML = ind(); },
      onAction: (x, md) => { lire(md); if (x === "addi") { a.indicateurs.push({ lib: "", unite: "", cible: "", realise: "" }); md.querySelector("#ig").innerHTML = ind(); } },
      onSave: (v, act, md) => { lire(md); if (v.fin < v.debut) return "La fin précède le début."; if (v.projet && !v.lb) return "Choisissez la ligne budgétaire du projet.";
        const ph = v.physique === "" ? "" : Math.min(100, Math.max(0, E.num(v.physique)));
        const rec = { ...a, ...v, budget: E.num(v.budget), physique: ph, indicateurs: a.indicateurs.filter(x => x.lib) }; if (!rec.code) rec.code = "A" + (S.vals("activites").length + 1);
        cree = S.put("activites", rec).id; } });
    return cree;
  };
  // dépense d'une activité : écriture imputée au projet, à la ligne budgétaire et à l'activité
  const depForm = async actId => {
    const d = D(); const a = d.activites[actId]; if (!a.projet) throw new Error("Rattachez d'abord l'activité à un projet.");
    const x = await U.modal({ title: "Dépense · " + a.code + " " + a.lib, sub: "Projet " + a.projet + " · ligne " + a.lb, w: 640,
      fields: [{ k: "date", l: "Date", t: "date", v: E.today(), req: 1, w: "q" }, { k: "ref", l: "N° de la pièce (facture, reçu)", v: "", req: 1, w: "q" }, { k: "montant", l: "Montant", t: "num", req: 1, w: "half" },
        { k: "compte", l: "Compte de charge", t: "compte", v: "", req: 1, w: "half", ph: "ex. 6058, 6181, 6324" }, { k: "treso", l: "Payé par", t: "sel", o: M.tresos(), v: tresoDef(), w: "half" }, { k: "lib", l: "Libellé", v: a.lib, req: 1, w: "full" }],
      ok: "Enregistrer la dépense", onSave: v => { if (!(E.num(v.montant) > 0)) return "Montant invalide."; if (!/^6/.test(v.compte) || !E.compte(d, v.compte)) return "Choisissez un compte de charge (classe 6) du plan."; } });
    if (!x) return;
    const m = E.num(x.montant);
    const pc = piece(jrnTreso(x.treso), x.date, x.lib, x.ref, [{ compte: x.compte, d: m, c: 0, lib: x.lib, proj: a.projet, lb: a.lb, act: a.id }, { compte: x.treso, d: 0, c: m, lib: x.lib }]);
    if (a.statut === "Planifiée") S.put("activites", { ...a, statut: "En cours" });
    U.toast("Dépense comptabilisée (pièce " + pc.num + "), imputée au projet " + a.projet + ", ligne " + a.lb + ".");
  };
  P.act = { render(host) {
    const d = D(); const st = P._act || (P._act = { projet: "" }); const auj = E.today();
    const rows = S.vals("activites").filter(a => !st.projet || a.projet === st.projet).map(a => { const dep = depAct(a.id); return { id: a.id, code: a.code, lib: a.lib, projet: a.projet || "", lb: a.lb || "", resp: a.responsable || "", per: U.d(a.debut) + " – " + U.d(a.fin), debut: a.debut, budget: E.num(a.budget), dep, fin: a.budget ? dep / E.num(a.budget) * 100 : null, phys: a.physique === "" || a.physique == null ? null : E.num(a.physique), statut: a.statut, retard: a.statut !== "Réalisée" && a.statut !== "Annulée" && a.fin < auj }; });
    const jauge = t => t == null ? "—" : `<div class="jx"><div class="jauge ${t > 100 ? "rouge" : t >= 85 ? "orange" : "vert"}"><span style="width:${Math.min(100, t)}%"></span></div><span>${E.fmt(t, 0)} %</span></div>`;
    host.innerHTML = A.entete("Activités et plan de travail", rows.length + " activité(s) · " + rows.filter(r => r.retard).length + " en retard", `<select id="ap" class="inl">${projOpts("Tous les projets").map(o => `<option value="${U.esc(o.v)}" ${o.v === st.projet ? "selected" : ""}>${U.esc(o.t)}</option>`).join("")}</select> ` + [U.btn("+ Activité", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("+ Dépense de l'activité", "sec", "dep"), U.btn("Marquer réalisée", "sec", "ok"), U.btn("Imprimer le plan", "sec", "print")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "activites", rows, sort: 0, chips: [{ t: "Toutes" }, { t: "En cours", f: r => r.statut === "En cours" }, { t: "En retard", f: r => r.retard }, { t: "Réalisées", f: r => r.statut === "Réalisée" }],
      cols: [{ k: "code", t: "Code", mono: 1 }, { k: "lib", t: "Activité" }, { k: "projet", t: "Projet", mono: 1 }, { k: "lb", t: "Ligne", mono: 1 }, { k: "resp", t: "Responsable" }, { k: "per", t: "Période", s: r => r.debut }, { k: "budget", t: "Budget", al: "r", f: r => U.m(r.budget) }, { k: "dep", t: "Dépensé", al: "r", f: r => U.m(r.dep) },
        { k: "fin", t: "Exécution financière", f: r => jauge(r.fin) }, { k: "phys", t: "Réalisation physique", f: r => jauge(r.phys) }, { k: "statut", t: "Statut", f: r => `<span class="pill p${r.statut === "Réalisée" ? "g" : r.retard ? "r" : r.statut === "En cours" ? "b" : "o"}">${U.esc(r.retard ? "En retard" : r.statut)}</span>` }],
      onOpen: id => actForm(id).then(x => x && A.route()), empty: "Aucune activité : cliquez sur « + Activité »." });
    host.querySelector("#ap").onchange = e => { st.projet = e.target.value; A.route(); };
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await actForm()) A.route(); return; }
      if (a === "print") return U.imprimer("Plan de travail", `<h2>Plan de travail${st.projet ? " · projet " + U.esc(st.projet) : ""}</h2><table><tr><th>Code</th><th>Activité</th><th>Responsable</th><th>Période</th><th class="r">Budget</th><th class="r">Dépensé</th><th class="r">Physique</th><th>Statut</th></tr>${rows.map(r => `<tr><td>${U.esc(r.code)}</td><td>${U.esc(r.lib)}</td><td>${U.esc(r.resp)}</td><td>${r.per}</td><td class="r">${U.m(r.budget)}</td><td class="r">${U.m(r.dep)}</td><td class="r">${r.phys == null ? "" : r.phys + " %"}</td><td>${U.esc(r.statut)}</td></tr>`).join("")}</table>`, { paysage: true });
      const id = T.one(); if (!id) throw new Error("Sélectionnez une activité."); const x = d.activites[id];
      if (a === "edit" && await actForm(id)) A.route(); if (a === "dep") { await depForm(id); A.route(); } if (a === "ok") { S.put("activites", { ...x, statut: "Réalisée", physique: 100, realiseeLe: E.today() }); A.route(); } });
  } };

  // ================= MEMBRES ET COTISATIONS =================
  const mbrForm = async id => { const old = id ? D().membres[id] : null; const m = old || {}; let cree = null;
    await U.modal({ title: old ? "Membre " + old.num : "Nouveau membre", w: 820, fields: [{ k: "nom", l: "Nom (ou raison sociale)", v: m.nom, req: 1, w: "half" }, { k: "prenoms", l: "Prénoms", v: m.prenoms, w: "half" }, { k: "categorie", l: "Catégorie", t: "sel", o: ["Membre actif", "Membre fondateur", "Membre d'honneur", "Membre bienfaiteur", "Membre associé"], v: m.categorie || "Membre actif", w: "q" },
      { k: "adhesion", l: "Date d'adhésion", t: "date", v: m.adhesion || E.today(), w: "q" }, { k: "cotisation", l: "Cotisation annuelle", t: "num", v: m.cotisation ?? "", w: "q" }, { k: "statut", l: "Statut", t: "sel", o: ["Actif", "Suspendu", "Démissionnaire", "Radié", "Décédé"], v: m.statut || "Actif", w: "q" },
      { k: "tel", l: "Téléphone", v: m.tel, w: "q" }, { k: "email", l: "E-mail", v: m.email, w: "q" }, { k: "adresse", l: "Adresse", v: m.adresse, w: "half" }, { k: "fonction", l: "Fonction au bureau (président, trésorier…)", v: m.fonction, w: "full" }],
      onSave: v => { const rec = { ...(old || {}), ...v, nom: v.nom.toUpperCase(), cotisation: E.num(v.cotisation) }; if (!old) rec.num = M.num("MBR", "MBR-"); cree = S.put("membres", rec).id; } }); return cree; };
  const tiersMembre = m => M.tiers("MBR-" + m.id, (m.nom + " " + (m.prenoms || "")).trim(), { parent: cpt("4111", "411"), tel: m.tel });
  P.mbr = { render(host) {
    const d = D(); const st = P._mbr || (P._mbr = { annee: E.today().slice(0, 4) });
    const cot = S.vals("factures").filter(f => f.origine && f.origine.type === "cotisation" && f.origine.annee === st.annee); const parM = {}; cot.forEach(f => parM[f.origine.membre] = f);
    const rows = S.vals("membres").map(m => { const f = parM[m.id]; const du = f ? E.facReste(d, f) : null; return { id: m.id, num: m.num, nom: (m.nom + " " + (m.prenoms || "")).trim(), cat: m.categorie, fonction: m.fonction || "", tel: m.tel || "", cot: E.num(m.cotisation), appel: f ? E.facTotaux(d, f).net : 0, paye: f ? E.facTotaux(d, f).net - du : 0, du: du || 0, etat: !f ? "Non appelée" : du <= 0 ? "Payée" : du < E.facTotaux(d, f).net ? "Partielle" : "Non réglée", statut: m.statut, fid: f && f.id }; });
    const tot = k => rows.reduce((s, r) => s + r[k], 0);
    host.innerHTML = A.entete("Membres et cotisations", rows.filter(r => r.statut === "Actif").length + " membre(s) actif(s) · cotisations " + st.annee + " : " + U.m(tot("paye")) + " encaissées sur " + U.m(tot("appel")), `<input id="ma" class="inl" value="${st.annee}" style="width:70px"> ` + [U.btn("+ Membre", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Appeler les cotisations " + st.annee, "sec", "appel"), U.btn("Encaisser", "sec", "enc"), U.btn("Carte et reçu", "sec", "recu"), U.btn("Liste des membres", "sec", "print")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "membres", rows, sort: 1, chips: [{ t: "Tous" }, { t: "À jour", f: r => r.etat === "Payée" }, { t: "En retard", f: r => r.etat === "Non réglée" || r.etat === "Partielle" }, { t: "Actifs", f: r => r.statut === "Actif" }],
      cols: [{ k: "num", t: "N°", mono: 1 }, { k: "nom", t: "Membre" }, { k: "cat", t: "Catégorie" }, { k: "fonction", t: "Fonction" }, { k: "tel", t: "Téléphone" }, { k: "appel", t: "Appelé " + st.annee, al: "r", f: r => U.m(r.appel) }, { k: "paye", t: "Payé", al: "r", f: r => U.m(r.paye) }, { k: "du", t: "Reste dû", al: "r", f: r => `<span class="${r.du > 0 ? "neg" : ""}">${U.m(r.du)}</span>` }, { k: "etat", t: "Cotisation", f: r => U.pill(r.etat === "Non appelée" ? "Brouillon" : r.etat) }],
      foot: R => ["", "Total", "", "", "", U.m(R.reduce((s, r) => s + r.appel, 0)), U.m(R.reduce((s, r) => s + r.paye, 0)), U.m(R.reduce((s, r) => s + r.du, 0)), ""], onOpen: id => mbrForm(id).then(x => x && A.route()), empty: "Aucun membre." });
    host.querySelector("#ma").onchange = e => { if (/^\d{4}$/.test(e.target.value)) { st.annee = e.target.value; A.route(); } };
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await mbrForm()) A.route(); return; }
      if (a === "print") return U.imprimer("Liste des membres", `<h2>Liste des membres · cotisations ${st.annee}</h2><table><tr><th>N°</th><th>Membre</th><th>Catégorie</th><th>Fonction</th><th>Téléphone</th><th class="r">Appelé</th><th class="r">Payé</th><th class="r">Reste</th></tr>${rows.map(r => `<tr><td>${U.esc(r.num)}</td><td>${U.esc(r.nom)}</td><td>${U.esc(r.cat)}</td><td>${U.esc(r.fonction)}</td><td>${U.esc(r.tel)}</td><td class="r">${U.m(r.appel)}</td><td class="r">${U.m(r.paye)}</td><td class="r">${U.m(r.du)}</td></tr>`).join("")}</table>`);
      if (a === "appel") { const L = S.vals("membres").filter(m => m.statut === "Actif" && E.num(m.cotisation) > 0 && !parM[m.id]); if (!L.length) throw new Error("Aucune cotisation à appeler pour " + st.annee + " (membres actifs avec un montant, pas encore appelés).");
        const x = await U.modal({ title: "Appeler les cotisations " + st.annee, sub: L.length + " membre(s) · " + U.m(L.reduce((s, m) => s + E.num(m.cotisation), 0)), w: 520, fields: [{ k: "date", l: "Date de l'appel", t: "date", v: E.validIso(st.annee + "-01-01") && st.annee === E.today().slice(0, 4) ? E.today() : st.annee + "-01-01", req: 1, w: "half" }, { k: "ech", l: "À payer avant le", t: "date", v: st.annee + "-03-31", w: "half" }], ok: "Appeler et comptabiliser" });
        if (!x) return; for (const m of L) { const t = tiersMembre(m); M.facturer({ tiers: t.id, date: x.date, echeance: x.ech, objet: "Cotisation " + st.annee + " · " + m.num, lignes: [{ des: "Cotisation annuelle " + st.annee + " (" + m.categorie + ")", qte: 1, pu: m.cotisation, compte: cpt("701", "706") }], origine: { type: "cotisation", annee: st.annee, membre: m.id } }); }
        U.toast(L.length + " cotisation(s) appelée(s) et comptabilisée(s) au compte 701."); return A.route(); }
      const id = T.one(); if (!id) throw new Error("Sélectionnez un membre."); const r = rows.find(x => x.id === id);
      if (a === "edit" && await mbrForm(id)) A.route();
      if (a === "enc") { if (!r.fid) throw new Error("La cotisation " + st.annee + " de ce membre n'est pas encore appelée."); if (r.du <= 0) throw new Error("Cotisation déjà payée."); const x = await encForm(r.du); if (!x) return; const rg = M.encaisser({ facture: r.fid, date: x.date, montant: x.montant, mode: x.mode, compteTreso: x.treso, ref: x.ref, lib: "Cotisation " + st.annee + " · " + r.nom }); U.toast("Cotisation encaissée."); recuCot(rg.id); A.route(); }
      if (a === "recu") { const rg = r.fid && S.vals("reglements").filter(x => x.facture === r.fid).pop(); if (!rg) throw new Error("Aucun paiement de cotisation à imprimer."); recuCot(rg.id); } });
  } };
  const encForm = (reste) => U.modal({ title: "Encaissement", w: 560, fields: [{ k: "date", l: "Date", t: "date", v: E.today(), req: 1, w: "half" }, { k: "montant", l: "Montant", t: "num", v: reste, req: 1, w: "half" }, { k: "mode", l: "Mode", t: "sel", o: ["Espèces", "Mobile Money", "Chèque", "Virement"], v: "Espèces", w: "half" }, { k: "treso", l: "Caisse ou banque", t: "sel", o: M.tresos(), v: tresoDef(), w: "half" }, { k: "ref", l: "Référence", v: "", w: "full" }],
    ok: "Encaisser", onSave: x => { if (!(E.num(x.montant) > 0) || E.num(x.montant) > reste + 0.5) return "Montant invalide (reste : " + U.m(reste) + ")."; } });
  const recuCot = rid => { const d = D(), r = d.reglements[rid], f = d.factures[r.facture], m = d.membres[f.origine.membre] || {};
    U.imprimer("Reçu de cotisation", `<h2>Reçu de cotisation ${U.esc(f.origine.annee)}</h2><p>Reçu de <b>${U.esc((m.nom || "") + " " + (m.prenoms || ""))}</b> (membre ${U.esc(m.num || "")}, ${U.esc(m.categorie || "")}) la somme de <b>${U.m(r.montant)}</b> le ${U.d(r.date)} (${U.esc(r.mode)}${r.ref ? " · " + U.esc(r.ref) : ""}).</p><p>Cotisation appelée : ${U.m(E.facTotaux(d, f).net)} · reste dû : ${U.m(E.facReste(d, f))}</p><p style="margin-top:40px">Le trésorier</p>`); };

  // ================= DONS ET DONATEURS =================
  const donForm = async () => {
    const d = D(); let cree = null;
    await U.modal({ title: "Nouveau don", sub: "Don en argent ou en nature, affecté ou non à un projet", w: 820,
      fields: [{ k: "donateur", l: "Donateur (personne, entreprise, église…)", v: "", req: 1, w: "half", list: "dl-donateurs" }, { k: "type", l: "Type de donateur", t: "sel", o: ["Particulier", "Entreprise", "Organisation", "Collecte publique", "Anonyme"], v: "Particulier", w: "q" }, { k: "date", l: "Date", t: "date", v: E.today(), req: 1, w: "q" },
        { k: "nature", l: "Nature du don", t: "sel", o: ["Argent", "Biens en nature (consommés)", "Biens en nature (stock à distribuer)", "Immobilisation (équipement, véhicule)"], v: "Argent", w: "half" }, { k: "montant", l: "Montant ou valeur", t: "num", req: 1, w: "q" }, { k: "mode", l: "Mode", t: "sel", o: ["Espèces", "Mobile Money", "Chèque", "Virement"], v: "Espèces", w: "q" },
        { k: "treso", l: "Reçu sur", t: "sel", o: M.tresos(), v: tresoDef(), w: "half" }, { k: "projet", l: "Affecté au projet", t: "sel", o: projOpts("— Non affecté —"), v: "", w: "half" },
        { k: "compteNature", l: "Compte du bien reçu (don en nature)", t: "compte", v: "", w: "half", ph: "ex. 6011, 345, 2441" }, { k: "objet", l: "Objet, description des biens", v: "", w: "half" }],
      after: `<datalist id="dl-donateurs">${[...new Set(S.vals("dons").map(x => x.donateur))].map(n => `<option value="${U.esc(n)}">`).join("")}</datalist>`,
      onChange: (k, v, md) => { if (k === "nature" || !k) { const argent = md.querySelector("[name=nature]").value === "Argent"; ["mode", "treso"].forEach(n => md.querySelector(`[name=${n}]`).closest(".f").style.display = argent ? "" : "none"); md.querySelector("[name=compteNature]").closest(".f").style.display = argent ? "none" : ""; } },
      ok: "Enregistrer et comptabiliser",
      onSave: v => { const m = E.num(v.montant); if (!(m > 0)) return "Montant invalide.";
        const argent = v.nature === "Argent"; const aff = !!v.projet;
        let L, jrn;
        if (argent) { jrn = jrnTreso(v.treso); L = [{ compte: v.treso, d: m, c: 0 }, { compte: cpt("7041", "704"), d: 0, c: m, ...(aff ? {} : {}) }]; }
        else if (v.nature.startsWith("Immobilisation")) { if (!/^2/.test(v.compteNature) || !E.compte(d, v.compteNature)) return "Indiquez le compte d'immobilisation (classe 2)."; jrn = jrnOD(); L = [{ compte: v.compteNature, d: m, c: 0 }, { compte: cpt(aff ? "1671" : "1672", "167"), d: 0, c: m }]; }
        else { const stock = v.nature.includes("stock"); const c = v.compteNature || (stock ? cpt(aff ? "345" : "341", "34") : ""); if (!c || !E.compte(d, c)) return "Indiquez le compte du bien reçu (" + (stock ? "34x" : "charge 6xx") + ")."; jrn = jrnOD(); L = [{ compte: c, d: m, c: 0, ...(aff && /^6/.test(c) ? { proj: v.projet } : {}) }, { compte: cpt(stock ? "7542" : "754", "754"), d: 0, c: m }]; }
        const lib = "Don " + (v.nature === "Argent" ? "" : "en nature ") + "de " + v.donateur + (v.objet ? " · " + v.objet : "");
        const pc = piece(jrn, v.date, lib, "DON", L.map(l => ({ ...l, lib })));
        const num = M.num("DON", "DON-"); S.put("pieces", { ...d.pieces[pc.id], ref: num }, { silent: true });
        cree = S.put("dons", { num, donateur: v.donateur, typeDonateur: v.type, date: v.date, nature: v.nature, montant: m, mode: argent ? v.mode : "", treso: argent ? v.treso : "", projet: v.projet, objet: v.objet, piece: pc.id }).id; } });
    return cree;
  };
  P.don = { render(host) {
    const st = P._don || (P._don = { annee: E.today().slice(0, 4) });
    const rows = S.vals("dons").filter(x => x.date.startsWith(st.annee)).map(x => ({ id: x.id, num: x.num, date: x.date, donateur: x.donateur, type: x.typeDonateur, nature: x.nature, projet: x.projet || "", montant: E.num(x.montant) })).sort((a, b) => a.date < b.date ? 1 : -1);
    const par = {}; rows.forEach(r => par[r.donateur] = (par[r.donateur] || 0) + r.montant);
    host.innerHTML = A.entete("Dons et donateurs", rows.length + " don(s) en " + st.annee + " · " + U.m(rows.reduce((s, r) => s + r.montant, 0)) + " · " + Object.keys(par).length + " donateur(s)", `<input id="da" class="inl" value="${st.annee}" style="width:70px"> ` + [U.btn("+ Don", "pri", "new"), U.btn("Reçu de don", "sec", "recu"), U.btn("Liste des donateurs", "sec", "print")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "dons", rows, chips: [{ t: "Tous" }, { t: "En argent", f: r => r.nature === "Argent" }, { t: "En nature", f: r => r.nature !== "Argent" }, { t: "Affectés", f: r => r.projet }],
      cols: [{ k: "num", t: "N°", mono: 1 }, { k: "date", t: "Date", f: r => U.d(r.date) }, { k: "donateur", t: "Donateur" }, { k: "type", t: "Type" }, { k: "nature", t: "Nature" }, { k: "projet", t: "Projet", mono: 1 }, { k: "montant", t: "Montant", al: "r", f: r => U.m(r.montant) }], foot: R => ["", "", "Total", "", "", "", U.m(R.reduce((s, r) => s + r.montant, 0))], empty: "Aucun don." });
    host.querySelector("#da").onchange = e => { if (/^\d{4}$/.test(e.target.value)) { st.annee = e.target.value; A.route(); } };
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await donForm()) A.route(); return; }
      if (a === "print") return U.imprimer("Donateurs " + st.annee, `<h2>Donateurs ${st.annee}</h2><table><tr><th>Donateur</th><th class="r">Total des dons</th></tr>${Object.entries(par).sort((x, y) => y[1] - x[1]).map(([n, v]) => `<tr><td>${U.esc(n)}</td><td class="r">${U.m(v)}</td></tr>`).join("")}</table>`);
      const id = T.one(); if (!id) throw new Error("Sélectionnez un don."); const x = D().dons[id];
      if (a === "recu") U.imprimer("Reçu de don " + x.num, `<h2>Reçu de don n° ${U.esc(x.num)}</h2><p>L'organisation ${U.esc(D().nom)} reconnaît avoir reçu de <b>${U.esc(x.donateur)}</b>, le ${U.d(x.date)}, un don ${x.nature === "Argent" ? "en argent (" + U.esc(x.mode) + ")" : "en nature (" + U.esc(x.objet || x.nature) + ")"} d'un montant${x.nature === "Argent" ? "" : " estimé"} de <b>${U.m(x.montant)}</b>${x.projet ? ", affecté au projet " + U.esc(x.projet) + " · " + U.esc((E.projet(D(), x.projet) || {}).nom || "") : ""}.</p><p>Nous vous remercions de votre générosité.</p><p style="margin-top:40px">Le trésorier</p>`); });
  } };

  // ================= MISSIONS ET AVANCES =================
  const misForm = async () => {
    const d = D(); let cree = null; const emp = S.vals("employes").filter(e => !e._del);
    await U.modal({ title: "Ordre de mission", sub: "Mission, frais prévus et avance versée à l'agent", w: 880,
      fields: [{ k: "agent", l: "Agent", t: "sel", o: emp.map(e => ({ v: e.id, t: e.nom })), v: (emp[0] || {}).id, req: 1, w: "half", h: emp.length ? "" : "Créez d'abord l'agent dans Gestion › Paie (employés)." }, { k: "destination", l: "Destination", v: "", req: 1, w: "half" },
        { k: "objet", l: "Objet de la mission", v: "", req: 1, w: "full" }, { k: "depart", l: "Départ", t: "date", v: E.today(), req: 1, w: "q" }, { k: "retour", l: "Retour", t: "date", v: E.today(), req: 1, w: "q" }, { k: "perdiem", l: "Per diem par jour", t: "num", v: "", w: "q" }, { k: "transport", l: "Transport prévu", t: "num", v: "", w: "q" },
        { k: "projet", l: "Projet", t: "sel", o: projOpts("— Hors projet —"), v: (projets()[0] || {}).id || "", w: "q" }, { k: "lb", l: "Ligne budgétaire", t: "sel", o: lbOpts((projets()[0] || {}).id, "— Choisir —"), v: "", w: "q" }, { k: "activite", l: "Activité", t: "sel", o: M.opts(S.vals("activites").map(a => ({ v: a.id, t: a.code + " · " + a.lib })), "— Aucune —"), v: "", w: "half" },
        { k: "avance", l: "Avance versée", t: "num", v: "", w: "q" }, { k: "treso", l: "Payée par", t: "sel", o: M.tresos(), v: tresoDef(), w: "q" }],
      onChange: (k, v, md) => { if (k === "projet") md.querySelector("[name=lb]").innerHTML = U.optionsHtml(lbOpts(v, "— Choisir —"), ""); if (k === "activite" && v) { const a = d.activites[v]; if (a && a.projet) { md.querySelector("[name=projet]").value = a.projet; md.querySelector("[name=lb]").innerHTML = U.optionsHtml(lbOpts(a.projet, "— Choisir —"), a.lb); } } if (["perdiem", "transport", "depart", "retour"].includes(k)) { const j = Math.max(1, Math.round((new Date(md.querySelector("[name=retour]").value) - new Date(md.querySelector("[name=depart]").value)) / 864e5) + 1); const t = j * E.num(md.querySelector("[name=perdiem]").value) + E.num(md.querySelector("[name=transport]").value); const av = md.querySelector("[name=avance]"); if (!av.dataset.touche) av.value = t || ""; } if (k === "avance") md.querySelector("[name=avance]").dataset.touche = 1; },
      ok: "Enregistrer la mission", onSave: v => { if (!v.agent) return "Choisissez l'agent."; if (v.retour < v.depart) return "Le retour précède le départ."; if (v.projet && !v.lb) return "Choisissez la ligne budgétaire.";
        const jours = Math.round((new Date(v.retour) - new Date(v.depart)) / 864e5) + 1; const av = E.num(v.avance); const num = M.num("OM", "OM-");
        let pc = null; if (av > 0) { const ag = d.employes[v.agent]; pc = piece(jrnTreso(v.treso), v.depart, "Avance de mission " + num + " · " + ag.nom, num, [{ compte: cpt("4211", "421"), tiers: v.agent, d: av, c: 0, lib: "Avance " + num }, { compte: v.treso, d: 0, c: av, lib: "Avance " + num }]); }
        cree = S.put("missions", { num, ...v, jours, perdiem: E.num(v.perdiem), transport: E.num(v.transport), avance: av, piece: pc ? pc.id : "", justifiee: false }).id; } });
    return cree;
  };
  const justifier = async id => {
    const d = D(); const m = d.missions[id]; if (m.justifiee) throw new Error("Mission déjà justifiée.");
    const x = await U.modal({ title: "Justifier la mission " + m.num, sub: (d.employes[m.agent] || {}).nom + " · avance " + U.m(m.avance), w: 720,
      fields: [{ k: "date", l: "Date", t: "date", v: E.today(), req: 1, w: "q" }, { k: "perdiem", l: "Per diem justifiés", t: "num", v: m.jours * m.perdiem || "", w: "q" }, { k: "transport", l: "Transport justifié", t: "num", v: m.transport || "", w: "q" }, { k: "autres", l: "Autres frais justifiés", t: "num", v: "", w: "q" },
        { k: "cPerdiem", l: "Compte des per diem", t: "compte", v: cpt("6384", "638"), w: "half" }, { k: "cTransport", l: "Compte du transport", t: "compte", v: cpt("6181", "618"), w: "half" }, { k: "treso", l: "Solde payé ou reçu par", t: "sel", o: M.tresos(), v: m.treso || tresoDef(), w: "half" }, { k: "rapport", l: "Rapport de mission reçu", t: "chk", v: true, w: "half" }],
      ok: "Comptabiliser la justification", onSave: v => { for (const k of ["cPerdiem", "cTransport"]) if (!E.compte(d, v[k])) return "Compte inconnu : " + v[k]; } });
    if (!x) return;
    const tot = E.num(x.perdiem) + E.num(x.transport) + E.num(x.autres); const av = E.num(m.avance); const imp = { proj: m.projet || "", lb: m.lb || "", ...(m.activite ? { act: m.activite } : {}) };
    const lib = "Mission " + m.num + " · " + m.destination; const L = [];
    if (E.num(x.perdiem)) L.push({ compte: x.cPerdiem, d: E.num(x.perdiem), c: 0, lib, ...(m.projet ? imp : {}) });
    if (E.num(x.transport) + E.num(x.autres)) L.push({ compte: x.cTransport, d: E.num(x.transport) + E.num(x.autres), c: 0, lib, ...(m.projet ? imp : {}) });
    if (av) L.push({ compte: cpt("4211", "421"), tiers: m.agent, d: 0, c: av, lib: "Justification avance " + m.num });
    const ecart = E.round(tot - av, 2); if (ecart > 0) L.push({ compte: x.treso, d: 0, c: ecart, lib: "Complément versé à l'agent" }); if (ecart < 0) L.push({ compte: x.treso, d: -ecart, c: 0, lib: "Reliquat rendu par l'agent" });
    const pc = piece(jrnOD(), x.date, lib, m.num, L);
    S.put("missions", { ...m, justifiee: true, justifLe: x.date, frais: tot, pieceJustif: pc.id, rapport: x.rapport });
    U.toast("Mission justifiée (pièce " + pc.num + ")" + (ecart ? " · " + (ecart > 0 ? "complément de " : "reliquat de ") + U.m(Math.abs(ecart)) : "") + ".");
  };
  P.mis = { render(host) {
    const d = D();
    const rows = S.vals("missions").map(m => ({ id: m.id, num: m.num, agent: (d.employes[m.agent] || {}).nom || "", dest: m.destination, objet: m.objet, per: U.d(m.depart) + " – " + U.d(m.retour), dep: m.depart, jours: m.jours, projet: m.projet || "", avance: E.num(m.avance), frais: E.num(m.frais), etat: m.justifiee ? "Justifiée" : "À justifier" })).sort((a, b) => a.dep < b.dep ? 1 : -1);
    host.innerHTML = A.entete("Missions et avances", rows.filter(r => r.etat === "À justifier").length + " avance(s) à justifier · " + U.m(rows.filter(r => r.etat === "À justifier").reduce((s, r) => s + r.avance, 0)), [U.btn("+ Ordre de mission", "pri", "new"), U.btn("Justifier", "sec", "just"), U.btn("Imprimer l'ordre de mission", "sec", "print")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "missions", rows, chips: [{ t: "Toutes" }, { t: "À justifier", f: r => r.etat === "À justifier" }, { t: "Justifiées", f: r => r.etat === "Justifiée" }],
      cols: [{ k: "num", t: "N°", mono: 1 }, { k: "agent", t: "Agent" }, { k: "dest", t: "Destination" }, { k: "objet", t: "Objet" }, { k: "per", t: "Période", s: r => r.dep }, { k: "jours", t: "Jours", al: "r" }, { k: "projet", t: "Projet", mono: 1 }, { k: "avance", t: "Avance", al: "r", f: r => U.m(r.avance) }, { k: "frais", t: "Frais justifiés", al: "r", f: r => r.frais ? U.m(r.frais) : "" }, { k: "etat", t: "État", f: r => `<span class="pill p${r.etat === "Justifiée" ? "g" : "o"}">${r.etat}</span>` }], empty: "Aucune mission." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await misForm()) A.route(); return; }
      const id = T.one(); if (!id) throw new Error("Sélectionnez une mission."); const m = d.missions[id];
      if (a === "just") { await justifier(id); A.route(); }
      if (a === "print") U.imprimer("Ordre de mission " + m.num, `<h2>Ordre de mission n° ${U.esc(m.num)}</h2><table><tr><td>Agent</td><td><b>${U.esc((d.employes[m.agent] || {}).nom || "")}</b></td></tr><tr><td>Destination</td><td>${U.esc(m.destination)}</td></tr><tr><td>Objet</td><td>${U.esc(m.objet)}</td></tr><tr><td>Période</td><td>du ${U.d(m.depart)} au ${U.d(m.retour)} (${m.jours} jour(s))</td></tr><tr><td>Projet</td><td>${U.esc(m.projet ? m.projet + " · ligne " + m.lb : "Hors projet")}</td></tr><tr><td>Per diem</td><td>${U.m(m.perdiem)} par jour</td></tr><tr><td>Transport</td><td>${U.m(m.transport)}</td></tr><tr class="bold"><td>Avance versée</td><td>${U.m(m.avance)}</td></tr></table><div class="grid2" style="margin-top:40px"><p>L'agent</p><p>Le coordonnateur</p></div>`); });
  } };

  // ================= RAPPORT D'ACTIVITÉ =================
  P.rpt = { render(host) {
    const d = D(); const st = P._rpt || (P._rpt = { projet: (projets()[0] || {}).id || "", d1: d.exoDebut, d2: E.today() < d.exoFin ? E.today() : d.exoFin });
    host.innerHTML = A.entete("Rapport d'activité", "Rapport narratif et financier : activités, indicateurs, bénéficiaires, exécution du budget", "") +
      `<div class="card form"><div class="fg">${U.field({ k: "projet", l: "Projet", t: "sel", o: projOpts("— Toute l'organisation —"), v: st.projet, w: "half" })}${U.field({ k: "d1", l: "Du", t: "date", v: st.d1, w: "q" })}${U.field({ k: "d2", l: "Au", t: "date", v: st.d2, w: "q" })}</div><div class="btl">${U.btn("Aperçu et impression", "pri", "go")}</div></div><div id="ap"></div>`;
    const html = () => {
      const Ac = S.vals("activites").filter(a => (!st.projet || a.projet === st.projet) && a.debut <= st.d2 && a.fin >= st.d1);
      const B = S.vals("beneficiaires").filter(b => (!st.projet || b.projet === st.projet) && (!b.entree || b.entree <= st.d2));
      const sp = st.projet ? E.suiviProjet(d, st.projet, st.d1, st.d2) : null; const p = st.projet ? E.projet(d, st.projet) : null;
      const dons = S.vals("dons").filter(x => (!st.projet || x.projet === st.projet) && x.date >= st.d1 && x.date <= st.d2);
      return `<h2>Rapport d'activité${p ? " · " + U.esc(p.id + " " + p.nom) : ""}</h2><p>Période du ${U.d(st.d1)} au ${U.d(st.d2)}${p ? " · bailleur : " + U.esc(p.bailleur || "") : ""}</p>
        <h2>1. Activités réalisées</h2><table><tr><th>Code</th><th>Activité</th><th>Période</th><th>Statut</th><th class="r">Physique</th><th class="r">Budget</th><th class="r">Dépensé</th></tr>${Ac.map(a => `<tr><td>${U.esc(a.code)}</td><td>${U.esc(a.lib)}${a.commentaire ? `<br><small>${U.esc(a.commentaire)}</small>` : ""}</td><td>${U.d(a.debut)} – ${U.d(a.fin)}</td><td>${U.esc(a.statut)}</td><td class="r">${a.physique === "" || a.physique == null ? "" : a.physique + " %"}</td><td class="r">${U.m(a.budget)}</td><td class="r">${U.m(depAct(a.id))}</td></tr>`).join("") || `<tr><td colspan="7">Aucune activité sur la période.</td></tr>`}</table>
        <h2>2. Indicateurs</h2><table><tr><th>Activité</th><th>Indicateur</th><th class="r">Cible</th><th class="r">Réalisé</th><th class="r">Taux</th></tr>${Ac.flatMap(a => (a.indicateurs || []).map(x => `<tr><td>${U.esc(a.code)}</td><td>${U.esc(x.lib)}${x.unite ? " (" + U.esc(x.unite) + ")" : ""}</td><td class="r">${U.esc(x.cible)}</td><td class="r">${U.esc(x.realise)}</td><td class="r">${E.num(x.cible) ? E.fmt(E.num(x.realise) / E.num(x.cible) * 100, 0) + " %" : ""}</td></tr>`)).join("") || `<tr><td colspan="5">Aucun indicateur renseigné.</td></tr>`}</table>
        <h2>3. Bénéficiaires</h2><table><tr><th>Tranche d'âge</th><th class="r">Femmes et filles</th><th class="r">Hommes et garçons</th><th class="r">Total</th></tr>${[...CAT_BEN, "Âge inconnu"].map(c => { const x = B.filter(b => trancheAge(M.age(b.naissance)) === c); return `<tr><td>${c}</td><td class="r">${x.filter(b => b.sexe === "F").length}</td><td class="r">${x.filter(b => b.sexe === "M").length}</td><td class="r">${x.length}</td></tr>`; }).join("")}<tr class="tot"><td>Total</td><td class="r">${B.filter(b => b.sexe === "F").length}</td><td class="r">${B.filter(b => b.sexe === "M").length}</td><td class="r">${B.length}</td></tr></table>
        ${sp ? `<h2>4. Exécution financière</h2><table><tr><th>Ligne budgétaire</th><th class="r">Budget</th><th class="r">Dépenses de la période</th><th class="r">Cumul</th><th class="r">Exécution</th></tr>${sp.lignes.map(l => `<tr><td>${U.esc((l.code ? l.code + " · " : "") + l.lib)}</td><td class="r">${U.m(l.budget)}</td><td class="r">${U.m(l.periode)}</td><td class="r">${U.m(l.cumul)}</td><td class="r">${l.budget ? E.fmt(l.cumul / l.budget * 100, 1) + " %" : ""}</td></tr>`).join("")}<tr class="tot"><td>Total</td><td class="r">${U.m(sp.lignes.reduce((s, l) => s + l.budget, 0))}</td><td class="r">${U.m(sp.lignes.reduce((s, l) => s + l.periode, 0))}</td><td class="r">${U.m(sp.lignes.reduce((s, l) => s + l.cumul, 0))}</td><td></td></tr></table>` : ""}
        <h2>${sp ? 5 : 4}. Dons reçus</h2><p>${dons.length} don(s) pour ${U.m(dons.reduce((s, x) => s + E.num(x.montant), 0))}.</p>`;
    };
    const go = () => { const z = host.querySelector("#ap"); z.innerHTML = `<div class="card rapport">${html()}</div>`; };
    host.onchange = e => { const n = e.target.name; if (n && n in st) { st[n] = e.target.value; go(); } };
    host.onclick = e => A.action(async () => { if (e.target.closest("[data-act=go]")) { go(); U.imprimer("Rapport d'activité", html()); } });
    go();
  } };

  M.reg({ id: "ong", secteurs: ["ong", "projet"],
    groupe: ["asso", "Association et ONG", ICO, [["#", "Programme"], ["act", "Activités et plan de travail"], ["ben", "Bénéficiaires"], ["rpt", "Rapport d'activité"], ["#", "Vie associative"], ["mbr", "Membres et cotisations"], ["don", "Dons et donateurs"], ["#", "Personnel"], ["mis", "Missions et avances"]]],
    roles: { "Chargé de programme": ["acc", "act", "ben", "rpt", "prj", "pbu", "pdp", "txt", "syn"], "Agent de terrain": ["acc", "ben", "act", "txt", "syn"], "Trésorier": ["acc", "mbr", "don", "mis", "reg", "bnq", "txt", "syn"],
      "Comptable": ["act", "ben", "rpt", "mbr", "don", "mis"], "Responsable projets": ["act", "ben", "rpt", "mis"], "Aide-comptable": ["mbr", "don", "mis"], "Caissier": ["mbr", "don"], "Auditeur": ["act", "ben", "rpt", "mbr", "don", "mis"] },
    bases: { act: ["SYCEBNL fonds affectés", "SYCEBNL projets bailleurs", "suivi budgétaire"], ben: ["SYCEBNL rapport d'activité"], rpt: ["SYCEBNL rapport d'activité", "SYCEBNL fonds affectés"], mbr: ["cotisations adhérents", "SYCEBNL 701 cotisations"], don: ["dons en nature", "SYCEBNL 704 générosité", "SYCEBNL 754 dons en nature"], mis: ["avances au personnel", "SYCEBNL 421 personnel avances"] },
    accueil, lier });
})();

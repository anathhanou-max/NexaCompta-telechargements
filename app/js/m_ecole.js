/* NexaCompta — espace École (école privée, collège, lycée, université, centre de formation).
   Classes et barème des frais, élèves et inscriptions, écolages et échéancier, encaissements et reçus, relances,
   notes et bulletins (moyennes, rangs), absences. Liens avec la comptabilité : l'inscription facture les frais de l'année
   à l'élève (70612 inscription, 70611 scolarité, 70614 cantine et transport, section analytique du cycle) ; chaque paiement
   est encaissé sur la facture (reçu numéroté). Enseignement exonéré de TVA (CGI art. 229-3). */
(function () {
  const S = window.STORE, E = window.ENGINE, U = window.UI, A = window.APP, P = window.PAGES, M = window.METIER;
  const D = () => S.cur;
  const ICO = "M22 10L12 5 2 10l10 5 10-5zM6 12v5c3 2 9 2 12 0v-5";
  const CYCLES = [["MAT", "Maternelle"], ["PRIM", "Primaire"], ["SEC", "Secondaire"], ["SUP", "Supérieur et formation"]];
  const anneeCourante = () => { const t = new Date(); const y = t.getFullYear(); return t.getMonth() >= 7 ? y + "-" + (y + 1) : (y - 1) + "-" + y; };
  const st = P._ecole || (P._ecole = { annee: anneeCourante() });
  const classes = () => S.vals("classes").sort((a, b) => (a.ordre || 0) - (b.ordre || 0) || a.lib.localeCompare(b.lib, "fr", { numeric: true }));
  const classe = id => { const c = D().classes[id]; return c && !c._del ? c : null; };
  const eleves = () => S.vals("eleves");
  const nomEl = e => e ? (e.nom + " " + (e.prenoms || "")).trim() : "";
  const facEl = (elId, annee) => S.vals("factures").find(f => f.origine && f.origine.type === "ecolage" && f.origine.eleve === elId && f.origine.annee === (annee || st.annee));
  const FRAIS = [["INS", "Frais d'inscription", 15000, "70612", true], ["SCO", "Frais de scolarité", 150000, "70611", true], ["EXA", "Frais d'examen et de dossier", 10000, "70613", false], ["CAN", "Cantine", 60000, "70614", false], ["TRA", "Transport scolaire", 75000, "70614", false]];
  const TRANCHES = an => { const y = +an.slice(0, 4); return [{ lib: "1re tranche (à l'inscription)", date: y + "-10-15", pct: 40 }, { lib: "2e tranche", date: (y + 1) + "-01-15", pct: 30 }, { lib: "3e tranche", date: (y + 1) + "-04-15", pct: 30 }]; };
  const preparer = () => { const d = D(); if (d.ecolePret || A.lectureSeule()) return; for (const [id, lib] of CYCLES) if (!d.sections[id] || d.sections[id]._del) S.put("sections", { id, lib, axe: "Cycles", actif: true }, { silent: true }); d.ecolePret = true; };

  // ---------- échéancier ----------
  const echeancier = (f, annee) => { const d = D(); const net = E.facTotaux(d, f).net; const paye = net - E.facReste(d, f); const T = (f.origine && f.origine.tranches) || TRANCHES(annee || st.annee); let cumul = 0, ok = paye;
    return T.map((t, i) => { const m = i === T.length - 1 ? E.round(net - cumul, 0) : E.round(net * t.pct / 100, 0); cumul += m; const reg = Math.min(m, Math.max(0, ok)); ok -= m; return { ...t, montant: m, regle: reg, reste: m - reg, retard: m - reg > 0 && t.date < E.today() }; }); };
  const enRetard = f => echeancier(f).reduce((s, t) => s + (t.retard ? t.reste : 0), 0);

  // ================= ACCUEIL =================
  const accueil = () => {
    preparer(); const d = D(); const E_ = eleves().filter(e => e.annee === st.annee && e.statut !== "Sorti");
    const F = E_.map(e => facEl(e.id)).filter(Boolean); const du = F.reduce((s, f) => s + E.facTotaux(d, f).net, 0), reste = F.reduce((s, f) => s + E.facReste(d, f), 0), ret = F.reduce((s, f) => s + enRetard(f), 0);
    const auj = E.today(); const abs = S.vals("absences").filter(a => a.date === auj).length;
    return `<div class="card metier"><div class="ch">École · année scolaire ${U.esc(st.annee)}</div>
      ${M.kpis([["Élèves inscrits", E_.length, E_.filter(e => e.sexe === "F").length + " filles · " + classes().length + " classes", "g"], ["Écolages attendus", U.m(du), F.length + " élève(s) facturé(s)"], ["Encaissé", U.m(du - reste), du ? E.fmt((du - reste) / du * 100, 0) + " % du total" : "", "g"], ["Reste à encaisser", U.m(reste), "sur l'année", reste ? "o" : ""], ["En retard", U.m(ret), "tranches échues non payées", ret ? "r" : ""], ["Absences du jour", abs, "élèves absents", abs ? "o" : ""]])}
      <div class="btl">${U.btn("+ Inscrire un élève", "pri", "eco:ins")}${U.btn("Encaisser un écolage", "sec", "eco:enc")}${U.btn("Relances", "sec", "eco:rel")}${U.btn("Notes et bulletins", "sec", "eco:not")}${U.btn("Classes et frais", "sec", "eco:cls")}</div></div>`;
  };
  const lier = host => host.addEventListener("click", e => { const b = e.target.closest("[data-act^='eco:']"); if (!b) return; const a = b.dataset.act.slice(4);
    A.action(async () => { if (a === "ins") { if (await elForm()) location.hash = "#/ins"; } else if (a === "enc") location.hash = "#/eco"; else if (a === "rel") { P._eco = { chip: 2 }; location.hash = "#/eco"; } else location.hash = "#/" + a; }); });

  // ================= CLASSES ET FRAIS =================
  const clsForm = async id => {
    preparer(); const old = id ? D().classes[id] : null; const c = old ? JSON.parse(JSON.stringify(old)) : { lib: "", cycle: "PRIM", frais: FRAIS.map(([code, lib, montant, compte, oblig]) => ({ code, lib, montant, compte, oblig })), matieres: [{ lib: "Français", coef: 2 }, { lib: "Mathématiques", coef: 2 }, { lib: "Sciences", coef: 1 }, { lib: "Histoire-géographie", coef: 1 }, { lib: "Anglais", coef: 1 }, { lib: "Éducation physique", coef: 1 }] };
    const gF = () => c.frais.map((x, i) => `<tr data-g="frais" data-i="${i}"><td><input class="cell mono" data-f="code" value="${U.esc(x.code)}"></td><td><input class="cell w" data-f="lib" value="${U.esc(x.lib)}"></td><td><input class="cell r" data-f="montant" value="${U.esc(x.montant)}"></td><td><input class="cell mono" data-f="compte" value="${U.esc(x.compte)}" list="dl-comptes"></td><td class="c"><input type="checkbox" data-f="oblig" ${x.oblig ? "checked" : ""}></td><td><button class="xbtn" data-rm="frais:${i}">✕</button></td></tr>`).join("");
    const gM = () => c.matieres.map((x, i) => `<tr data-g="matieres" data-i="${i}"><td><input class="cell w" data-f="lib" value="${U.esc(x.lib)}"></td><td><input class="cell r" data-f="coef" value="${U.esc(x.coef)}"></td><td><input class="cell w" data-f="prof" value="${U.esc(x.prof || "")}"></td><td><button class="xbtn" data-rm="matieres:${i}">✕</button></td></tr>`).join("");
    const lire = md => md.querySelectorAll("tr[data-g]").forEach(tr => { const x = c[tr.dataset.g][+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach(i => x[i.dataset.f] = i.type === "checkbox" ? i.checked : i.value.trim()); });
    const re = md => { md.querySelector("#gf").innerHTML = gF(); md.querySelector("#gm").innerHTML = gM(); };
    let cree = null;
    await U.modal({ title: old ? "Classe " + old.lib : "Nouvelle classe", sub: "Barème des frais de l'année, matières et coefficients", w: 980,
      fields: [{ k: "lib", l: "Classe", v: c.lib, req: 1, w: "q", ph: "ex. CM2 A, 6e B, Licence 1" }, { k: "cycle", l: "Cycle", t: "sel", o: CYCLES.map(([v, t]) => ({ v, t })), v: c.cycle, w: "q" }, { k: "titulaire", l: "Titulaire", v: c.titulaire, w: "q" }, { k: "capacite", l: "Effectif maximum", t: "num", v: c.capacite ?? "", w: "q" }, { k: "ordre", l: "Ordre d'affichage", t: "num", v: c.ordre ?? "", w: "q" }],
      after: `<div class="ch2">Frais de l'année</div><div class="tscroll"><table class="t ed"><thead><tr><th style="width:70px">Code</th><th>Libellé</th><th style="width:120px">Montant</th><th style="width:100px">Compte</th><th style="width:90px">Obligatoire</th><th></th></tr></thead><tbody id="gf">${gF()}</tbody></table></div><div class="btl">${U.btn("+ Frais", "ghost sm", "add:frais")}</div>
        <div class="ch2">Matières et coefficients</div><div class="tscroll"><table class="t ed"><thead><tr><th>Matière</th><th style="width:80px">Coef.</th><th>Enseignant</th><th></th></tr></thead><tbody id="gm">${gM()}</tbody></table></div><div class="btl">${U.btn("+ Matière", "ghost sm", "add:matieres")}</div>`,
      onClick: (e, md) => { lire(md); const [g, i] = e.target.closest("[data-rm]").dataset.rm.split(":"); c[g].splice(+i, 1); re(md); },
      onAction: (a, md) => { lire(md); if (a === "add:frais") c.frais.push({ code: "F" + (c.frais.length + 1), lib: "", montant: "", compte: "706", oblig: false }); if (a === "add:matieres") c.matieres.push({ lib: "", coef: 1 }); re(md); },
      onSave: (v, act, md) => { lire(md); for (const f of c.frais) { if (!f.lib) return "Chaque frais doit avoir un libellé."; if (!/^7/.test(f.compte) || !E.compte(D(), f.compte)) return "Compte de produit inconnu pour « " + f.lib + " » (classe 7)."; }
        cree = S.put("classes", { ...c, ...v, capacite: E.num(v.capacite), ordre: E.num(v.ordre), frais: c.frais.map(f => ({ ...f, montant: E.num(f.montant) })), matieres: c.matieres.filter(m => m.lib).map(m => ({ ...m, coef: E.num(m.coef) || 1 })) }).id; } });
    return cree;
  };
  P.cls = { render(host) {
    preparer(); const E_ = eleves().filter(e => e.annee === st.annee && e.statut !== "Sorti");
    const rows = classes().map(c => { const n = E_.filter(e => e.classe === c.id); return { id: c.id, lib: c.lib, cycle: (CYCLES.find(x => x[0] === c.cycle) || [])[1] || "", tit: c.titulaire || "", eff: n.length, cap: c.capacite || "", f: n.filter(e => e.sexe === "F").length, frais: c.frais.filter(f => f.oblig).reduce((s, f) => s + E.num(f.montant), 0), mat: c.matieres.length }; });
    host.innerHTML = A.entete("Classes et frais", rows.length + " classe(s) · année " + st.annee, [U.btn("+ Classe", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Dupliquer", "sec", "dup"), U.btn("Liste de la classe", "sec", "liste")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "classes", rows, search: false, cols: [{ k: "lib", t: "Classe" }, { k: "cycle", t: "Cycle" }, { k: "tit", t: "Titulaire" }, { k: "eff", t: "Effectif", al: "r", f: r => r.eff + (r.cap ? " / " + r.cap : "") }, { k: "f", t: "Filles", al: "r" }, { k: "frais", t: "Frais obligatoires", al: "r", f: r => U.m(r.frais) }, { k: "mat", t: "Matières", al: "r" }], onOpen: id => clsForm(id).then(x => x && A.route()), empty: "Aucune classe : créez vos classes et leur barème." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await clsForm()) A.route(); return; }
      const id = T.one(); if (!id) throw new Error("Sélectionnez une classe."); const c = D().classes[id];
      if (a === "edit" && await clsForm(id)) A.route();
      if (a === "dup") { const { id: _i, _u, _c, _by, _dev, ...r } = c; S.put("classes", { ...JSON.parse(JSON.stringify(r)), lib: c.lib + " (copie)" }); A.route(); }
      if (a === "liste") { const L = E_.filter(x => x.classe === id).sort((x, y) => nomEl(x).localeCompare(nomEl(y), "fr")); U.imprimer("Liste " + c.lib, `<h2>Liste de la classe ${U.esc(c.lib)} · ${U.esc(st.annee)}</h2><p>Titulaire : ${U.esc(c.titulaire || "")} · effectif ${L.length}</p><table><tr><th>N°</th><th>Matricule</th><th>Nom et prénoms</th><th>Sexe</th><th>Né(e) le</th><th>Parent</th><th>Téléphone</th></tr>${L.map((x, i) => `<tr><td>${i + 1}</td><td>${U.esc(x.num)}</td><td>${U.esc(nomEl(x))}</td><td>${U.esc(x.sexe || "")}</td><td>${x.naissance ? U.d(x.naissance) : ""}</td><td>${U.esc(x.parent || "")}</td><td>${U.esc(x.telParent || "")}</td></tr>`).join("")}</table>`); } });
  } };

  // ================= ÉLÈVES ET INSCRIPTIONS =================
  const elForm = async id => {
    preparer(); const d = D(); const old = id ? d.eleves[id] : null; const e = old || { annee: st.annee, statut: "Inscrit" };
    if (!classes().length) throw new Error("Créez d'abord les classes et leur barème (Classes et frais).");
    const c0 = classe(e.classe) || classes()[0]; const optsFrais = c => (c ? c.frais.filter(f => !f.oblig) : []);
    let cree = null; const fac = old && facEl(old.id, old.annee);
    await U.modal({ title: old ? "Élève " + old.num : "Inscrire un élève", sub: fac ? "Inscription facturée (" + fac.num + ") : la classe et les options ne changent plus la facture." : "Identité, classe, parent ; l'inscription facture les frais de l'année", w: 900,
      fields: [{ k: "nom", l: "Nom", v: e.nom, req: 1, w: "q" }, { k: "prenoms", l: "Prénoms", v: e.prenoms, req: 1, w: "q" }, { k: "sexe", l: "Sexe", t: "sel", o: [{ v: "F", t: "Fille" }, { v: "M", t: "Garçon" }], v: e.sexe || "F", w: "q" }, { k: "naissance", l: "Date de naissance", t: "date", v: e.naissance, w: "q" },
        { k: "lieu", l: "Lieu de naissance", v: e.lieu, w: "q" }, { k: "classe", l: "Classe", t: "sel", o: classes().map(c => ({ v: c.id, t: c.lib })), v: c0.id, req: 1, w: "q", ro: !!fac }, { k: "annee", l: "Année scolaire", v: e.annee, req: 1, w: "q", ro: !!old }, { k: "statut", l: "Statut", t: "sel", o: ["Inscrit", "Redoublant", "Transféré", "Sorti"], v: e.statut, w: "q" },
        { k: "parent", l: "Parent ou tuteur", v: e.parent, req: 1, w: "half" }, { k: "telParent", l: "Téléphone du parent", v: e.telParent, req: 1, w: "q" }, { k: "adresse", l: "Adresse", v: e.adresse, w: "q" },
        { k: "reduction", l: "Réduction sur la scolarité (%)", t: "num", v: e.reduction ?? "", w: "q", h: "Fratrie, enfant du personnel, bourse" }, { k: "motifRed", l: "Motif de la réduction", v: e.motifRed, w: "q" }, { k: "ancienne", l: "École précédente", v: e.ancienne, w: "half" }],
      after: fac ? "" : `<div class="ch2">Options</div><div id="opts">${optsFrais(c0).map(f => `<label class="chk"><input type="checkbox" data-opt="${U.esc(f.code)}" ${(e.options || []).includes(f.code) ? "checked" : ""}> ${U.esc(f.lib)} · ${U.m(f.montant)}</label>`).join(" ") || `<span class="mut">Aucune option pour cette classe.</span>`}</div>`,
      onChange: (k, v, md) => { if (k === "classe" && !fac) md.querySelector("#opts").innerHTML = optsFrais(classe(v)).map(f => `<label class="chk"><input type="checkbox" data-opt="${U.esc(f.code)}"> ${U.esc(f.lib)} · ${U.m(f.montant)}</label>`).join(" ") || `<span class="mut">Aucune option pour cette classe.</span>`; },
      ok: old ? "Enregistrer" : "Inscrire et facturer",
      onSave: (v, act, md) => { if (!/^\d{4}-\d{4}$/.test(v.annee)) return "Année scolaire au format 2026-2027."; const red = E.num(v.reduction); if (red < 0 || red > 100) return "Réduction entre 0 et 100 %.";
        const c = classe(v.classe); const opts = fac ? (e.options || []) : [...md.querySelectorAll("[data-opt]:checked")].map(i => i.dataset.opt);
        if (!old && c.capacite && eleves().filter(x => x.classe === c.id && x.annee === v.annee && x.statut !== "Sorti").length >= c.capacite) return "La classe " + c.lib + " est complète (" + c.capacite + " élèves).";
        const rec = { ...(old || {}), ...v, nom: v.nom.toUpperCase(), reduction: red, options: opts }; if (!old) rec.num = M.num("ELV", v.annee.slice(2, 4) + "-");
        const el = S.put("eleves", rec); cree = el.id;
        if (!fac && v.statut !== "Sorti") facturerInscription(el); } });
    return cree;
  };
  const facturerInscription = el => {
    const c = classe(el.classe); const t = M.tiers("ELV-" + el.id, nomEl(el) + " (" + el.num + ")", { parent: "41111", tel: el.telParent });
    const lignes = c.frais.filter(f => f.oblig || (el.options || []).includes(f.code)).map(f => { const red = f.code === "SCO" || /scolarit/i.test(f.lib) ? E.num(el.reduction) : 0; return { des: f.lib + " " + el.annee + (red ? " (réduction " + red + " %)" : ""), qte: 1, pu: E.round(E.num(f.montant) * (1 - red / 100), 0), compte: f.compte, section: c.cycle }; }).filter(l => l.pu > 0);
    if (!lignes.length) return null;
    const date = E.today() < D().exoDebut ? D().exoDebut : E.today();
    return M.facturer({ tiers: t.id, date, echeance: TRANCHES(el.annee).slice(-1)[0].date, objet: "Frais de l'année " + el.annee + " · " + c.lib + " · " + nomEl(el), lignes, origine: { type: "ecolage", eleve: el.id, annee: el.annee, tranches: TRANCHES(el.annee) }, notes: "Enseignement exonéré de TVA (CGI art. 229-3). Échéancier : " + TRANCHES(el.annee).map(x => x.pct + " % avant le " + U.d(x.date)).join(", ") + "." });
  };
  P.ins = { render(host) {
    preparer(); const d = D(); const s2 = P._ins || (P._ins = { classe: "" });
    const rows = eleves().filter(e => e.annee === st.annee && (!s2.classe || e.classe === s2.classe)).map(e => { const f = facEl(e.id); return { id: e.id, num: e.num, nom: nomEl(e), sexe: e.sexe, age: M.age(e.naissance), classe: (classe(e.classe) || {}).lib || "", parent: e.parent || "", tel: e.telParent || "", red: E.num(e.reduction), du: f ? E.facTotaux(d, f).net : 0, reste: f ? E.facReste(d, f) : 0, statut: e.statut }; });
    host.innerHTML = A.entete("Élèves et inscriptions", rows.length + " élève(s) · " + rows.filter(r => r.sexe === "F").length + " filles", `<input id="an" class="inl" value="${U.esc(st.annee)}" style="width:100px"> <select id="cl" class="inl"><option value="">Toutes les classes</option>${classes().map(c => `<option value="${c.id}" ${c.id === s2.classe ? "selected" : ""}>${U.esc(c.lib)}</option>`).join("")}</select> ` + [U.btn("+ Inscrire", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Réinscrire pour l'année suivante", "sec", "reins"), U.btn("Certificat de scolarité", "sec", "cert")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "eleves", rows, sort: 1, multi: true, chips: [{ t: "Tous" }, { t: "Filles", f: r => r.sexe === "F" }, { t: "Garçons", f: r => r.sexe === "M" }, { t: "Avec réduction", f: r => r.red > 0 }],
      cols: [{ k: "num", t: "Matricule", mono: 1 }, { k: "nom", t: "Nom et prénoms" }, { k: "sexe", t: "Sexe", al: "c" }, { k: "age", t: "Âge", al: "r" }, { k: "classe", t: "Classe" }, { k: "parent", t: "Parent" }, { k: "tel", t: "Téléphone" }, { k: "du", t: "Frais de l'année", al: "r", f: r => U.m(r.du) }, { k: "reste", t: "Reste à payer", al: "r", f: r => `<span class="${r.reste > 0 ? "neg" : ""}">${U.m(r.reste)}</span>` }, { k: "statut", t: "Statut" }],
      onOpen: id => elForm(id).then(x => x && A.route()), empty: "Aucun élève inscrit pour " + st.annee + "." });
    host.querySelector("#an").onchange = e => { if (/^\d{4}-\d{4}$/.test(e.target.value)) { st.annee = e.target.value; A.route(); } };
    host.querySelector("#cl").onchange = e => { s2.classe = e.target.value; A.route(); };
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await elForm()) A.route(); return; }
      const sel = T.sel(); if (!sel.length) throw new Error("Sélectionnez un ou plusieurs élèves.");
      if (a === "edit") { if (await elForm(sel[0])) A.route(); }
      if (a === "cert") { const x = d.eleves[sel[0]]; U.imprimer("Certificat de scolarité", `<h2>Certificat de scolarité</h2><p>Le directeur de ${U.esc(d.nom)} certifie que l'élève <b>${U.esc(nomEl(x))}</b>${x.naissance ? ", né(e) le " + U.d(x.naissance) + (x.lieu ? " à " + U.esc(x.lieu) : "") : ""}, matricule ${U.esc(x.num)}, est régulièrement inscrit(e) en classe de <b>${U.esc((classe(x.classe) || {}).lib || "")}</b> pour l'année scolaire ${U.esc(x.annee)}.</p><p>En foi de quoi le présent certificat lui est délivré pour servir et valoir ce que de droit.</p><p style="margin-top:40px;text-align:right">Le directeur</p>`); }
      if (a === "reins") { const [y1, y2] = st.annee.split("-").map(Number); const nv = (y1 + 1) + "-" + (y2 + 1);
        const x = await U.modal({ title: "Réinscrire " + sel.length + " élève(s) pour " + nv, w: 560, fields: [{ k: "classe", l: "Nouvelle classe", t: "sel", o: classes().map(c => ({ v: c.id, t: c.lib })), w: "full" }], ok: "Réinscrire et facturer" }); if (!x) return;
        let n = 0; for (const id of sel) { const o = d.eleves[id]; if (eleves().some(y => y.num === o.num && y.annee === nv)) continue; const { id: _i, _u, _c, _by, _dev, ...r } = o; const el = S.put("eleves", { ...r, annee: nv, classe: x.classe, statut: "Inscrit", options: [] }); facturerInscription(el); n++; }
        U.toast(n + " élève(s) réinscrit(s) pour " + nv + "."); } });
  } };

  // ================= ÉCOLAGES =================
  P.eco = { render(host) {
    preparer(); const d = D(); const s2 = P._eco || (P._eco = { chip: 0 });
    const rows = eleves().filter(e => e.annee === st.annee).map(e => { const f = facEl(e.id); if (!f) return null; const ec = echeancier(f); const net = E.facTotaux(d, f).net, reste = E.facReste(d, f); const proch = ec.find(t => t.reste > 0); return { id: e.id, fid: f.id, num: e.num, nom: nomEl(e), classe: (classe(e.classe) || {}).lib || "", tel: e.telParent || "", net, paye: net - reste, reste, retard: ec.reduce((s, t) => s + (t.retard ? t.reste : 0), 0), proch: proch ? U.d(proch.date) + " · " + U.m(proch.reste) : "Soldé" }; }).filter(Boolean);
    const tot = k => rows.reduce((s, r) => s + r[k], 0);
    host.innerHTML = A.entete("Écolages", "Année " + st.annee + " · encaissé " + U.m(tot("paye")) + " sur " + U.m(tot("net")), [U.btn("Encaisser", "pri", "enc"), U.btn("Échéancier et historique", "sec", "ech"), U.btn("Lettres de relance", "sec", "rel"), U.btn("État des impayés", "sec", "etat"), U.btn("Produits constatés d'avance (clôture)", "sec", "pca")].join("")) +
      M.kpis([["Attendu", U.m(tot("net")), rows.length + " élève(s)"], ["Encaissé", U.m(tot("paye")), tot("net") ? E.fmt(tot("paye") / tot("net") * 100, 0) + " %" : "", "g"], ["Reste", U.m(tot("reste")), rows.filter(r => r.reste > 0).length + " élève(s)", "o"], ["En retard", U.m(tot("retard")), rows.filter(r => r.retard > 0).length + " élève(s)", "r"]]) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "ecolages", rows, sort: 1, chip: s2.chip, multi: true, chips: [{ t: "Tous" }, { t: "Soldés", f: r => r.reste <= 0 }, { t: "En retard", f: r => r.retard > 0 }, { t: "Reste à payer", f: r => r.reste > 0 }],
      cols: [{ k: "num", t: "Matricule", mono: 1 }, { k: "nom", t: "Élève" }, { k: "classe", t: "Classe" }, { k: "tel", t: "Téléphone du parent" }, { k: "net", t: "Frais", al: "r", f: r => U.m(r.net) }, { k: "paye", t: "Payé", al: "r", f: r => U.m(r.paye) }, { k: "reste", t: "Reste", al: "r", f: r => U.m(r.reste) }, { k: "retard", t: "En retard", al: "r", f: r => `<span class="${r.retard > 0 ? "neg" : ""}">${U.m(r.retard)}</span>` }, { k: "proch", t: "Prochaine échéance" }],
      foot: R => ["", "Total", "", "", U.m(R.reduce((s, r) => s + r.net, 0)), U.m(R.reduce((s, r) => s + r.paye, 0)), U.m(R.reduce((s, r) => s + r.reste, 0)), U.m(R.reduce((s, r) => s + r.retard, 0)), ""], empty: "Aucun élève facturé pour " + st.annee + "." });
    host.querySelector("#tb").addEventListener("click", e => { const c = e.target.closest("[data-chip]"); if (c) s2.chip = +c.dataset.chip; });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "pca") return pcaCloture();
      if (a === "etat") { const L = rows.filter(r => r.reste > 0).sort((x, y) => x.classe.localeCompare(y.classe, "fr", { numeric: true }) || x.nom.localeCompare(y.nom, "fr")); return U.imprimer("Impayés " + st.annee, `<h2>État des impayés · ${U.esc(st.annee)} · au ${U.d(E.today())}</h2><table><tr><th>Classe</th><th>Élève</th><th>Téléphone</th><th class="r">Frais</th><th class="r">Payé</th><th class="r">Reste</th><th class="r">En retard</th></tr>${L.map(r => `<tr><td>${U.esc(r.classe)}</td><td>${U.esc(r.nom)}</td><td>${U.esc(r.tel)}</td><td class="r">${U.m(r.net)}</td><td class="r">${U.m(r.paye)}</td><td class="r">${U.m(r.reste)}</td><td class="r">${U.m(r.retard)}</td></tr>`).join("")}<tr class="tot"><td colspan="5">Total</td><td class="r">${U.m(L.reduce((s, r) => s + r.reste, 0))}</td><td class="r">${U.m(L.reduce((s, r) => s + r.retard, 0))}</td></tr></table>`, { paysage: true }); }
      const sel = T.sel(); if (!sel.length) throw new Error("Sélectionnez un ou plusieurs élèves.");
      if (a === "rel") { const L = rows.filter(r => sel.includes(r.id) && r.retard > 0); if (!L.length) throw new Error("Aucun retard de paiement chez les élèves choisis.");
        return U.imprimer("Relances", L.map(r => `<div style="page-break-after:always"><h2>Rappel de paiement des frais de scolarité</h2><p>Aux parents de <b>${U.esc(r.nom)}</b> (${U.esc(r.classe)}, matricule ${U.esc(r.num)})</p><p>Sauf erreur de notre part, la somme de <b>${U.m(r.retard)}</b> reste due sur les tranches échues de l'année ${U.esc(st.annee)} (reste total de l'année : ${U.m(r.reste)}).</p><p>Nous vous prions de bien vouloir régulariser cette situation auprès de la caisse de l'école. Si votre paiement a été effectué entre-temps, veuillez ne pas tenir compte de ce rappel.</p><p style="margin-top:30px;text-align:right">La direction, le ${U.d(E.today())}</p></div>`).join("")); }
      const r = rows.find(x => x.id === sel[0]);
      if (a === "ech") { const f = d.factures[r.fid]; const ec = echeancier(f); const regs = S.vals("reglements").filter(x => x.facture === f.id).sort((x, y) => x.date < y.date ? -1 : 1);
        return U.modal({ title: "Échéancier · " + r.nom, sub: r.classe + " · " + f.num, w: 760, html: `<table class="t"><thead><tr><th>Tranche</th><th>Échéance</th><th class="r">Montant</th><th class="r">Réglé</th><th class="r">Reste</th></tr></thead><tbody>${ec.map(t => `<tr><td>${U.esc(t.lib)}</td><td>${U.d(t.date)}</td><td class="r">${U.m(t.montant)}</td><td class="r">${U.m(t.regle)}</td><td class="r ${t.retard ? "neg" : ""}">${U.m(t.reste)}</td></tr>`).join("")}</tbody></table><div class="ch2">Paiements</div><table class="t"><thead><tr><th>Date</th><th>Mode</th><th>Référence</th><th class="r">Montant</th></tr></thead><tbody>${regs.map(x => `<tr><td>${U.d(x.date)}</td><td>${U.esc(x.mode)}</td><td>${U.esc(x.ref || "")}</td><td class="r">${U.m(x.montant)}</td></tr>`).join("") || `<tr><td colspan="4" class="empty">Aucun paiement.</td></tr>`}</tbody></table>`, btns: [["Fermer", "pri", "ok"]] }); }
      if (a === "enc") { if (r.reste <= 0) throw new Error("Frais de l'année soldés."); const ec = echeancier(d.factures[r.fid]); const proch = ec.find(t => t.reste > 0);
        const x = await U.modal({ title: "Encaisser · " + r.nom, sub: r.classe + " · reste " + U.m(r.reste) + (r.retard ? " · en retard " + U.m(r.retard) : ""), w: 560,
          fields: [{ k: "montant", l: "Montant reçu", t: "num", v: proch ? proch.reste : r.reste, req: 1, w: "half" }, { k: "date", l: "Date", t: "date", v: E.today(), req: 1, w: "half" }, { k: "mode", l: "Mode", t: "sel", o: ["Espèces", "Mobile Money", "Chèque", "Virement"], v: "Espèces", w: "half" }, { k: "treso", l: "Caisse ou banque", t: "sel", o: M.tresos(), v: ((M.tresos().find(o => /^57/.test(o.v)) || M.tresos()[0]) || {}).v, w: "half" }, { k: "ref", l: "Référence", v: "", w: "full" }],
          ok: "Encaisser et imprimer le reçu", onSave: v => { const m = E.num(v.montant); if (!(m > 0) || m > r.reste + 0.5) return "Montant invalide (reste : " + U.m(r.reste) + ")."; if (v.mode !== "Espèces" && !v.ref) return "Indiquez la référence de la transaction."; } });
        if (!x) return; const rg = M.encaisser({ facture: r.fid, date: x.date, montant: x.montant, mode: x.mode, compteTreso: x.treso, ref: x.ref, lib: "Écolage " + r.nom }); recu(rg.id); A.route(); } });
  } };
  // clôture : la part des frais de l'année scolaire qui rémunère l'enseignement de l'exercice suivant est retirée des produits
  // (principe d'indépendance des exercices, AUDCIF ; compte 477 « Produits constatés d'avance », SYSCOHADA révisé, chapitre des
  // régularisations) et contre-passée au premier jour de l'exercice suivant. Les frais d'inscription (70612) rémunèrent un service
  // rendu à l'inscription : ils restent acquis à l'exercice de l'inscription.
  const pcaCloture = async () => {
    const d = D(); const fin = d.exoFin; const y = +fin.slice(0, 4);
    const x = await U.modal({ title: "Produits constatés d'avance au " + U.d(fin), sub: "Part des frais de l'année scolaire qui se rapporte à l'exercice suivant", w: 640,
      fields: [{ k: "debut", l: "Début des cours", t: "date", v: y + "-10-01", req: 1, w: "half" }, { k: "fin", l: "Fin des cours", t: "date", v: (y + 1) + "-06-30", req: 1, w: "half" }],
      html: `<p class="mut sm">La période d'enseignement est répartie au prorata des jours. Exemple : cours du 1er octobre au 30 juin, clôture au 31 décembre : 6 mois sur 9 environ se rapportent à l'exercice suivant.</p>`, ok: "Calculer" });
    if (!x) return; if (x.fin <= x.debut) throw new Error("Dates des cours incohérentes.");
    if (!(x.debut <= fin && x.fin > fin)) throw new Error("L'année scolaire indiquée ne chevauche pas la clôture du " + U.d(fin) + " : rien à reporter.");
    const tot = (new Date(x.fin) - new Date(x.debut)) / 864e5 + 1, apres = (new Date(x.fin) - new Date(fin)) / 864e5; const k = apres / tot;
    const par = {}; for (const f of S.vals("factures").filter(f => f.origine && f.origine.type === "ecolage" && f.statut === "Comptabilisée" && f.date <= fin)) for (const l of f.lignes) { const c = l.compte || ""; if (!c || /^70612/.test(c)) continue; par[c] = (par[c] || 0) + E.ligneHT(l, E.dec(d)); }
    const L = Object.entries(par).map(([c, m]) => [c, E.round(m * k, 0)]).filter(([, m]) => m > 0); if (!L.length) throw new Error("Aucun frais de scolarité à reporter.");
    if (S.vals("pieces").some(p => p.ref === "INV-PCA" && /écolage/i.test(p.lib || "") && p.date === fin)) throw new Error("Les produits constatés d'avance des écolages sont déjà préparés pour cette clôture (voir Clôture › travaux d'inventaire).");
    if (!(await U.confirm(`Reporter ${E.fmt(k * 100, 1)} % des frais (${L.map(([c, m]) => c + " : " + U.m(m)).join(", ")}) en produits constatés d'avance (477) au ${U.d(fin)}, avec contre-passation au ${U.d(E.addDays(fin, 1))} ? Les écritures sont créées en brouillon dans les travaux d'inventaire.`, "Préparer"))) return;
    for (const [c, m] of L) { const r = E.regularisation(d, "pca", { compte: c, montant: m, lib: "Écolages " + (y) + "-" + (y + 1) + " : part de l'exercice suivant (" + c + ")" }); S.assurerComptes(r.piece.lignes.map(l => l.compte));
      const pc = S.enregistrerPiece({ ...r.piece, base: ["produits constatés d avance", "indépendance des exercices"] }, "brouillon"); if (r.extourne) S.setMeta({ extournes: (d.extournes || []).concat([{ ...r.extourne, source: pc.id }]) }); }
    U.toast(L.length + " écriture(s) de régularisation créée(s) en brouillon : contrôlez-les et validez-les dans Clôture."); A.route();
  };
  const recu = rid => { const d = D(), r = d.reglements[rid], f = d.factures[r.facture], el = d.eleves[f.origine.eleve] || {}; const n = M.num("RECU", "R-");
    S.put("reglements", { ...r, recu: n }, { silent: true });
    U.imprimer("Reçu " + n, `<h2>Reçu de paiement n° ${U.esc(n)}</h2><p>Reçu des parents de <b>${U.esc(nomEl(el))}</b> (matricule ${U.esc(el.num || "")}, classe ${U.esc((classe(el.classe) || {}).lib || "")}) la somme de <b>${U.m(r.montant)}</b> le ${U.d(r.date)}, ${U.esc(r.mode)}${r.ref ? " (" + U.esc(r.ref) + ")" : ""}, au titre des frais de l'année ${U.esc(f.origine.annee)}.</p><table><tr><td>Frais de l'année</td><td class="r">${U.m(E.facTotaux(d, f).net)}</td></tr><tr><td>Total payé à ce jour</td><td class="r">${U.m(E.facTotaux(d, f).net - E.facReste(d, f))}</td></tr><tr class="bold"><td>Reste à payer</td><td class="r">${U.m(E.facReste(d, f))}</td></tr></table><p style="margin-top:30px;text-align:right">Le caissier</p>`); };

  // ================= NOTES ET BULLETINS =================
  const PERIODES = ["1er trimestre", "2e trimestre", "3e trimestre"];
  const notesDe = (el, per) => S.vals("notes").find(n => n.eleve === el && n.periode === per && n.annee === st.annee);
  const moyenne = (c, n) => { if (!n) return null; let s = 0, k = 0; for (const m of c.matieres) { const v = n.notes[m.lib]; if (v === "" || v == null || isNaN(E.num(v))) continue; s += E.num(v) * m.coef; k += m.coef; } return k ? E.round(s / k, 2) : null; };
  const appreciation = m => m == null ? "" : m >= 16 ? "Très bien" : m >= 14 ? "Bien" : m >= 12 ? "Assez bien" : m >= 10 ? "Passable" : m >= 8 ? "Insuffisant" : "Faible";
  P.not = { render(host) {
    preparer(); const s2 = P._not || (P._not = { classe: (classes()[0] || {}).id || "", periode: PERIODES[0] }); const c = classe(s2.classe);
    const L = c ? eleves().filter(e => e.classe === c.id && e.annee === st.annee && e.statut !== "Sorti").sort((x, y) => nomEl(x).localeCompare(nomEl(y), "fr")) : [];
    const moy = L.map(e => ({ id: e.id, m: moyenne(c, notesDe(e.id, s2.periode)) })); const rang = id => { const m = moy.find(x => x.id === id).m; return m == null ? "" : 1 + moy.filter(x => x.m != null && x.m > m).length; };
    host.innerHTML = A.entete("Notes et bulletins", c ? c.lib + " · " + s2.periode + " · " + L.length + " élève(s)" : "Créez d'abord une classe", `<select id="ncl" class="inl">${classes().map(x => `<option value="${x.id}" ${x.id === s2.classe ? "selected" : ""}>${U.esc(x.lib)}</option>`).join("")}</select> <select id="npe" class="inl">${PERIODES.map(p => `<option ${p === s2.periode ? "selected" : ""}>${p}</option>`).join("")}</select> ` + [U.btn("Enregistrer les notes", "pri", "save"), U.btn("Imprimer les bulletins", "sec", "bul"), U.btn("Tableau d'honneur", "sec", "hon")].join("")) +
      (c ? `<p class="mut sm">Notes sur 20. Les moyennes et les rangs se recalculent à l'enregistrement.</p><div class="card tcard"><div class="tscroll"><table class="t ed" id="ng"><thead><tr><th>Élève</th>${c.matieres.map(m => `<th class="c">${U.esc(m.lib)}<br><small>coef. ${m.coef}</small></th>`).join("")}<th class="r">Moyenne</th><th class="r">Rang</th></tr></thead><tbody>${L.map(e => { const n = notesDe(e.id, s2.periode); const m = moy.find(x => x.id === e.id).m; return `<tr data-el="${e.id}"><td>${U.esc(nomEl(e))}</td>${c.matieres.map(mt => `<td><input class="cell r" data-mat="${U.esc(mt.lib)}" value="${U.esc(n ? n.notes[mt.lib] ?? "" : "")}" inputmode="decimal" style="width:60px"></td>`).join("")}<td class="r"><b>${m == null ? "" : E.fmt(m, 2)}</b></td><td class="r">${rang(e.id)}</td></tr>`; }).join("") || `<tr><td class="empty" colspan="${c.matieres.length + 3}">Aucun élève dans cette classe.</td></tr>`}</tbody></table></div></div>` : "");
    host.querySelector("#ncl").onchange = e => { s2.classe = e.target.value; A.route(); }; host.querySelector("#npe").onchange = e => { s2.periode = e.target.value; A.route(); };
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a || !c) return;
      if (a === "save") { let err = ""; host.querySelectorAll("#ng tr[data-el]").forEach(tr => { const notes = {}; tr.querySelectorAll("[data-mat]").forEach(i => { const v = i.value.trim().replace(",", "."); if (v !== "" && (isNaN(+v) || +v < 0 || +v > 20)) err = "Note invalide : " + i.value + " (de 0 à 20)."; notes[i.dataset.mat] = v; });
          const old = notesDe(tr.dataset.el, s2.periode); if (Object.values(notes).some(x => x !== "") || old) S.put("notes", { ...(old || {}), eleve: tr.dataset.el, classe: c.id, annee: st.annee, periode: s2.periode, notes }, { silent: true }); });
        if (err) throw new Error(err); S.audit("Modification", "notes", { id: c.id, lib: "Notes " + c.lib + " · " + s2.periode }); U.toast("Notes enregistrées."); return A.route(); }
      if (a === "hon") { const T = moy.filter(x => x.m != null).sort((x, y) => y.m - x.m).slice(0, 10); return U.imprimer("Tableau d'honneur", `<h2>Tableau d'honneur · ${U.esc(c.lib)} · ${U.esc(s2.periode)}</h2><table><tr><th>Rang</th><th>Élève</th><th class="r">Moyenne</th><th>Appréciation</th></tr>${T.map((x, i) => `<tr><td>${i + 1}</td><td>${U.esc(nomEl(D().eleves[x.id]))}</td><td class="r">${E.fmt(x.m, 2)}</td><td>${appreciation(x.m)}</td></tr>`).join("")}</table>`); }
      if (a === "bul") { const moyC = moy.filter(x => x.m != null); const mc = moyC.length ? moyC.reduce((s, x) => s + x.m, 0) / moyC.length : null;
        U.imprimer("Bulletins " + c.lib, L.map(e => { const n = notesDe(e.id, s2.periode); const m = moy.find(x => x.id === e.id).m; const abs = S.vals("absences").filter(a2 => a2.eleve === e.id && a2.annee === st.annee).length;
          return `<div style="page-break-after:always"><h2>Bulletin de notes · ${U.esc(s2.periode)} · ${U.esc(st.annee)}</h2><p>Élève : <b>${U.esc(nomEl(e))}</b> · matricule ${U.esc(e.num)} · classe ${U.esc(c.lib)} · effectif ${L.length}</p><table><tr><th>Matière</th><th class="r">Coef.</th><th class="r">Note /20</th><th class="r">Note × coef.</th><th>Enseignant</th></tr>${c.matieres.map(mt => { const v = n ? n.notes[mt.lib] : ""; return `<tr><td>${U.esc(mt.lib)}</td><td class="r">${mt.coef}</td><td class="r">${U.esc(v ?? "")}</td><td class="r">${v !== "" && v != null ? E.fmt(E.num(v) * mt.coef, 2) : ""}</td><td>${U.esc(mt.prof || "")}</td></tr>`; }).join("")}<tr class="tot"><td>Moyenne générale</td><td></td><td class="r">${m == null ? "" : E.fmt(m, 2)}</td><td colspan="2">Rang : ${rang(e.id)} / ${L.length}${mc != null ? " · moyenne de la classe : " + E.fmt(mc, 2) : ""}</td></tr></table><p>Appréciation : <b>${appreciation(m)}</b> · absences de l'année : ${abs}</p><div class="grid2" style="margin-top:30px"><p>Le titulaire${c.titulaire ? " : " + U.esc(c.titulaire) : ""}</p><p>Le directeur</p></div></div>`; }).join("")); } });
  } };

  // ================= ABSENCES =================
  P.abs = { render(host) {
    preparer(); const s2 = P._abs || (P._abs = { date: E.today(), classe: (classes()[0] || {}).id || "" }); const c = classe(s2.classe);
    const L = c ? eleves().filter(e => e.classe === c.id && e.annee === st.annee && e.statut !== "Sorti").sort((x, y) => nomEl(x).localeCompare(nomEl(y), "fr")) : [];
    const absDu = id => S.vals("absences").find(a => a.eleve === id && a.date === s2.date);
    host.innerHTML = A.entete("Absences", c ? c.lib + " · appel du " + U.d(s2.date) : "", `<input type="date" id="ad" class="inl" value="${s2.date}"> <select id="acl" class="inl">${classes().map(x => `<option value="${x.id}" ${x.id === s2.classe ? "selected" : ""}>${U.esc(x.lib)}</option>`).join("")}</select> ` + U.btn("Enregistrer l'appel", "pri", "save")) +
      `<div class="card tcard"><table class="t" id="ag"><thead><tr><th>Élève</th><th class="c">Absent</th><th>Motif</th><th class="c">Justifiée</th><th class="r">Absences de l'année</th></tr></thead><tbody>${L.map(e => { const a = absDu(e.id); return `<tr data-el="${e.id}"><td>${U.esc(nomEl(e))}</td><td class="c"><input type="checkbox" data-k="abs" ${a ? "checked" : ""}></td><td><input class="cell w" data-k="motif" value="${U.esc(a ? a.motif || "" : "")}"></td><td class="c"><input type="checkbox" data-k="just" ${a && a.justifiee ? "checked" : ""}></td><td class="r">${S.vals("absences").filter(x => x.eleve === e.id && x.annee === st.annee).length}</td></tr>`; }).join("") || `<tr><td colspan="5" class="empty">Aucun élève.</td></tr>`}</tbody></table></div>`;
    host.querySelector("#ad").onchange = e => { if (E.validIso(e.target.value)) { s2.date = e.target.value; A.route(); } }; host.querySelector("#acl").onchange = e => { s2.classe = e.target.value; A.route(); };
    host.onclick = e => A.action(async () => { if (!e.target.closest("[data-act=save]")) return; let n = 0;
      host.querySelectorAll("#ag tr[data-el]").forEach(tr => { const g = k => tr.querySelector(`[data-k=${k}]`); const a = absDu(tr.dataset.el); if (g("abs").checked) { n++; S.put("absences", { ...(a || {}), eleve: tr.dataset.el, classe: c.id, annee: st.annee, date: s2.date, motif: g("motif").value.trim(), justifiee: g("just").checked }, { silent: true }); } else if (a) S.del("absences", a.id); });
      U.toast("Appel enregistré : " + n + " absent(s)."); A.route(); });
  } };

  M.reg({ id: "ecole", secteurs: ["enseignement"],
    groupe: ["ecole", "École", ICO, [["#", "Scolarité"], ["ins", "Élèves et inscriptions"], ["eco", "Écolages"], ["cls", "Classes et frais"], ["#", "Vie scolaire"], ["not", "Notes et bulletins"], ["abs", "Absences"]]],
    roles: { "Directeur des études": ["acc", "ins", "cls", "not", "abs", "txt", "syn"], "Enseignant": ["acc", "not", "abs", "txt", "syn"], "Secrétariat et caisse": ["acc", "ins", "eco", "abs", "txt", "syn"],
      "Comptable": ["ins", "eco", "cls"], "Caissier": ["ins", "eco"], "Aide-comptable": ["eco"], "Auditeur": ["ins", "eco", "cls"] },
    bases: { ins: ["CGI art. 229", "SYSCOHADA 706 services vendus"], eco: ["CGI art. 229", "produits constatés d avance", "indépendance des exercices"], cls: ["CGI art. 229"] },
    accueil, lier });
})();

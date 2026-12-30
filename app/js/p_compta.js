/* NexaCompta — pages de comptabilité générale */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES;
  const d = () => S.cur;
  // journaux du dossier (gérés dans Comptabilité › Journaux)
  Object.defineProperty(P, "JRN", { configurable: true, get: () => Object.fromEntries(E.journaux(S.cur, true).map(j => [j.code, j.lib])) });
  const periode = (k) => { const x = (P._per = P._per || {})[k]; return x || { d1: d().exoDebut, d2: E.today() > d().exoFin ? d().exoFin : (E.today() < d().exoDebut ? d().exoFin : E.today()) }; };
  const setPeriode = (k, v) => { P._per[k] = v; };
  const barPeriode = (k) => { const p = periode(k); return `<div class="per"><label>Du <input type="date" data-per="d1" value="${p.d1}"></label><label>au <input type="date" data-per="d2" value="${p.d2}"></label></div>`; };
  const bindPeriode = (host, k, cb) => host.querySelectorAll("[data-per]").forEach(i => i.onchange = () => { const p = periode(k); p[i.dataset.per] = i.value; setPeriode(k, p); cb(); });
  P.periode = periode; P.barPeriode = barPeriode; P.bindPeriode = bindPeriode;

  // ================= TABLEAU DE BORD =================
  // 3.32 : accueil du jour : ventes du jour, caisse, factures à comptabiliser, échéances, brouillons à valider (chaque carte ouvre sa page)
  P.accueilDuJour = D => { try {
    const auj = E.today(); const F = Object.values(D.factures || {}).filter(f => f && !f._del);
    const vj = F.filter(f => f.type === "V" && f.nature === "FAC" && f.date === auj && f.statut !== "Brouillon"); const caj = vj.reduce((t, f) => t + E.facLocal(D, f).net, 0);
    const sess = window.COMMERCE && COMMERCE.sessionOuverte ? COMMERCE.sessionOuverte(D) : null;
    const acpt = F.filter(f => f.nature !== "DV" && ["Brouillon", "Validée"].includes(f.statut));
    const ech = F.filter(f => f.type === "V" && f.nature === "FAC" && f.statut === "Comptabilisée" && f.echeance && f.echeance <= auj && E.facReste(D, f) > 0.005);
    const ech2 = F.filter(f => f.type === "A" && f.nature === "FAC" && f.statut === "Comptabilisée" && f.echeance && f.echeance <= auj && E.facReste(D, f) > 0.005);
    const bro = S.vals("pieces").filter(x => x.statut !== "valide").length;
    const carte = (k, t, val, info, cls = "") => A.peut(k) ? `<a class="card jour-c ${cls}" href="#/${k}"><small>${t}</small><b>${val}</b><span>${info}</span></a>` : "";
    // 3.42 : clinique, ONG… (menus adaptés au métier) : ni « Ventes du jour » ni caisse du comptoir, l'encart du métier les remplace
    const metier = !!(window.METIER && METIER.menusAdaptes && METIER.menusAdaptes());
    const h = [metier ? "" : carte("ven", "Ventes du jour", U.m(caj), vj.length + " facture(s) ou ticket(s)"),
      !metier && window.COMMERCE && CM_ACTIF() ? carte("pos", "Caisse", sess ? "Ouverte" : "Fermée", sess ? "session " + U.esc(sess.num) + " · " + U.esc(sess.caissier || "") : "à ouvrir pour vendre au comptoir", sess ? "ok" : "") : "",
      carte("ven", "Factures à comptabiliser", acpt.length, acpt.length ? "menu ⋮ › Comptabiliser" : "tout est comptabilisé", acpt.length ? "warn" : "ok"),
      carte("reg", "Échéances dépassées", ech.length + ech2.length, ech.length + " client(s) à encaisser · " + ech2.length + " fournisseur(s) à payer", ech.length + ech2.length ? "warn" : "ok"),
      carte("bro", "Brouillons à valider", bro, bro ? "Comptabilité › Brouillons" : "aucun", bro ? "warn" : "ok")].filter(Boolean);
    return h.length ? `<div class="jour"><div class="jour-t">Aujourd'hui · ${U.esc(new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}</div><div class="jour-g">${h.join("")}</div></div>` : "";
  } catch (e) { console.error(e); return ""; } };
  const CM_ACTIF = () => { try { return !!(window.COMMERCE && (COMMERCE.actif ? COMMERCE.actif("caisse") || COMMERCE.actif("libre") || A.peut("pos") : A.peut("pos"))); } catch (e) { return false; } };
  P.acc = { render(host) {
    const D = d(), p = periode("acc"); const I = E.indicateurs(D, p.d1, p.d2); const M = E.mensuel(D, p.d2);
    const pieces = S.vals("pieces"); const bro = pieces.filter(x => x.statut !== "valide").length;
    const deseq = pieces.filter(x => x.statut === "valide" && Math.abs(E.pieceTotaux(x).ecart) > 0.004).length;
    const conf = E.conformite(D).filter(r => !r.ok).length;
    const facRet = S.vals("factures").filter(f => f.type === "V" && E.facStatut(D, f) === "En retard").length;
    const seuil = S.vals("articles").filter(a => E.num(a.seuil) > 0 && E.stockEtat(D, a.id).qte <= E.num(a.seuil)).length;
    const fmtR = (v, t) => v == null || !isFinite(v) ? "—" : t === "%" ? E.fmt(v * 100, 1) + " %" : t === "x" ? E.fmt(v, 2) : t === "j" ? E.fmt(v, 0) + " j" : U.m(v);
    const al = (ok, txt, n, alerte) => `<div class="al">${ok ? U.pill("OK") : `<span class="pill p${alerte ? "o" : "r"}">${n}</span>`} ${U.esc(txt)}</div>`;
    if (window.SAUV) SAUV.bandeau().then(h => { const z = host.querySelector("#bsauv"); if (z) z.innerHTML = h; }).catch(() => {});
    host.innerHTML = A.entete("Tableau de bord", "Période du " + U.d(p.d1) + " au " + U.d(p.d2), barPeriode("acc") + U.btn("Imprimer le tableau de bord", "sec", "print")) + `<div id="bmaj">${window.MAJ ? MAJ.bandeau() : ""}</div><div id="bsauv"></div>${P.accueilDuJour(D)}${window.METIER ? METIER.accueil(D) : ""}${window.GUIDE ? GUIDE.html() : ""}${A.peut("qs") && !A.lectureSeule() ? `<a class="qsfab" href="#/qs" title="Saisie rapide d'une dépense ou d'une recette">+ Dépense / recette</a>` : ""}` +
      `<div class="kpis"><div class="card kpi"><small>Produits</small><b class="g">${U.m(I.prod)}</b><span>${I.hao ? "classes 7 et 8" : "classe 7"}</span></div><div class="card kpi"><small>Charges</small><b class="o">${U.m(I.ch)}</b><span>${I.hao ? "classes 6 et 8" : "classe 6"}</span></div><div class="card kpi"><small>Résultat</small><b class="${I.res >= 0 ? "g" : "r"}">${U.m(I.res)}</b><span>produits − charges</span></div><div class="card kpi"><small>Trésorerie</small><b>${U.m(I.treso)}</b><span>comptes de classe 5</span></div></div>
      <div class="g2"><div class="card"><div class="ch">Évolution mensuelle (${U.esc(D.devise)})</div>${U.bars(M.lab, M.p, M.c)}<div class="leg"><span><i style="background:#0f8f8a"></i>Produits</span><span><i style="background:#f59e0b"></i>Charges</span></div></div>
      <div class="col"><div class="card"><div class="ch">Chiffres clés</div><dl>${(() => { const ex = S.vals("pieces").filter(x => x.date >= D.exoDebut && x.date <= D.exoFin); const an = ex.filter(x => x.jrn === "AN"); return `<dt>Pièces de l'exercice</dt><dd>${ex.length}</dd>${an.length ? `<dt>Reports à nouveau</dt><dd><a href="#/sai/${U.esc(an[0].id)}">${U.esc(an[0].num)} du ${U.d(an[0].date)}</a></dd>` : (D.exercicesClos || []).length ? `<dt>Reports à nouveau</dt><dd class="neg">absents</dd>` : ""}<dt>Factures de l'exercice</dt><dd>${S.vals("factures").filter(f => f.date >= D.exoDebut && f.date <= D.exoFin).length}</dd>`; })()}<dt>Tiers</dt><dd>${S.vals("tiers").length}</dd><dt>Comptes du plan</dt><dd>${Object.values(D.plan).filter(x => !x._del).length}</dd><dt>Pays / référentiel</dt><dd>${U.esc(D.pays)} / ${U.esc(D.ref)}</dd></dl></div>
      <div class="card"><div class="ch">Alertes</div>${al(!deseq, deseq ? "pièce(s) déséquilibrée(s)" : "Toutes les pièces sont équilibrées", deseq)}${al(!bro, bro ? "brouillon(s) à valider" : "Aucun brouillon en attente", bro, true)}${al(!conf, conf ? "point(s) de tenue à régulariser (AUDCIF : validation mensuelle, clôture trimestrielle, pièces justificatives) : voir Vérification des équilibres" : "Tenue conforme à l'AUDCIF (validation, clôture, pièces justificatives)", conf, true)}${al(!facRet, facRet ? "facture(s) client en retard" : "Aucune facture client en retard", facRet)}${al(!seuil, seuil ? "article(s) sous le seuil" : "Aucun article sous le seuil", seuil, true)}</div></div></div>
      <div class="card"><div class="ch">Indicateurs de performance (période choisie)</div><div class="ratios4">${I.ratios.map(g => `<div><h4>${U.esc(g[0])}</h4>${g[1].map(r => `<div class="rt"${r[3] ? ` title="${U.esc(r[3])}"` : ""}><span>${U.esc(r[0])}</span><b>${fmtR(r[1], r[2])}</b></div>`).join("")}</div>`).join("")}</div>${I.ratios.flatMap(g => g[1]).filter(r => r[3] && /^Non calculable|non comptabilisé|^Marge nette supérieure/.test(r[3])).map(r => r[3]).filter((x, i, L) => L.indexOf(x) === i).map(x => `<p class="mut sm" style="margin:10px 0 0">${U.esc(x)}</p>`).join("")}</div>`;
    bindPeriode(host, "acc", () => P.acc.render(host)); if (window.GUIDE) GUIDE.lier(host); if (window.METIER) METIER.lier(host);
    host.querySelector("[data-act=print]").onclick = () => U.imprimer("Tableau de bord", `<p>Période du ${U.d(p.d1)} au ${U.d(p.d2)}</p><table><tr><td>Produits</td><td class="r">${U.m(I.prod)}</td></tr><tr><td>Charges</td><td class="r">${U.m(I.ch)}</td></tr><tr class="tot"><td>Résultat</td><td class="r">${U.m(I.res)}</td></tr><tr><td>Trésorerie</td><td class="r">${U.m(I.treso)}</td></tr></table>${I.ratios.map(g => `<h2>${g[0]}</h2><table>${g[1].map(r => `<tr><td>${r[0]}</td><td class="r">${fmtR(r[1], r[2])}</td></tr>`).join("")}</table>`).join("")}`);
  } };

  // ================= ÉCRITURES =================
  P.ecr = { render(host) {
    const D = d(); const L = E.lignes(D).filter(l => !E.compteInterdit(D, l.compte) && E.dansExo(D, l.date, S.consultation));
    const rows = L.map((l, i) => ({ id: l.pid + ":" + l.i, pid: l.pid, date: l.date, jrn: l.jrn, num: l.num, compte: l.compte, lib: l.lib, tiers: l.tiers, d: l.d, c: l.c, orig: l.piece.origine ? 1 : 0 }));
    host.innerHTML = A.entete("Écritures comptables", `${S.vals("pieces").filter(p => p.statut === "valide" && E.dansExo(D, p.date, S.consultation)).length} pièces validées de l'exercice · ${rows.length} lignes${(D.exercicesClos || []).length ? " · exercices clos : Exercice › consultation" : ""}`, [U.btn("+ Nouvelle écriture", "pri", "new"), U.btn("Ouvrir", "sec", "open"), U.btn("Dupliquer", "sec", "dup"), U.btn("Répéter chaque mois", "sec", "rep"), U.btn("Contre-passer", "sec", "rev"), U.btn("Supprimer", "dan", "del"), U.btn("Importer (CSV)", "sec", "imp"), U.btn("Reprise Hypersoft", "sec", "hyp")].join("")) + `<div id="tb"></div>`;
    const JR = P.JRN; const jr = [...new Set(rows.map(r => r.jrn))].sort();
    const T = U.table(host.querySelector("#tb"), { titre: "ecritures", rows, sort: 0, dir: -1, chips: [{ t: "Tous" }, ...jr.map(j => ({ t: j + " · " + (JR[j] || j), f: r => r.jrn === j }))],
      cols: [{ k: "date", t: "Date", f: r => U.d(r.date), csv: r => U.d(r.date) }, { k: "jrn", t: "Jrn" }, { k: "num", t: "Pièce", mono: 1 }, { k: "compte", t: "Compte", mono: 1 }, { k: "lib", t: "Libellé" }, { k: "tiers", t: "Tiers" }, { k: "d", t: "Débit", al: "r", f: r => U.mz(r.d) }, { k: "c", t: "Crédit", al: "r", f: r => U.mz(r.c) }],
      foot: rs => ["", "", "", "", "Total", "", U.m(rs.reduce((s, r) => s + r.d, 0)), U.m(rs.reduce((s, r) => s + r.c, 0))],
      note: "double-clic = ouvrir la pièce", onOpen: id => location.hash = "#/sai/" + id.split(":")[0] });
    const pid = () => { const s = T.one(); if (!s) { U.toast("Sélectionnez une ligne.", "err"); return null; } return s.split(":")[0]; };
    host.querySelector(".tbtns").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") location.hash = "#/sai";
      if (a === "open") { const p = pid(); if (p) location.hash = "#/sai/" + p; }
      // dupliquer : nouvelle pièce en brouillon, mêmes lignes, sans lettrage ni numéro (écritures répétitives : loyer, abonnement…)
      if (a === "dup") { const p = pid(); if (!p) return; const pc = D.pieces[p]; const auj = E.today() > D.exoFin ? D.exoFin : E.today() < D.exoDebut ? D.exoDebut : E.today();
        const np = S.enregistrerPiece({ jrn: pc.jrn === "AN" ? E.jrnDefaut(D, "od") : pc.jrn, date: auj, lib: pc.lib, ref: "", lignes: pc.lignes.map(l => ({ compte: l.compte, tiers: l.tiers || "", lib: l.lib || "", d: l.d, c: l.c, ...(l.ana ? { ana: l.ana } : {}), ...(l.proj ? { proj: l.proj, lb: l.lb } : {}) })) }, "brouillon");
        U.toast("Copie " + np.num + " créée en brouillon : adaptez la date, la référence et les montants."); location.hash = "#/sai/" + np.id; return; }
      if (a === "rep") { const p = pid(); if (p) return P.repForm("ecriture", D.pieces[p]); return; }
      if (a === "rev") { const p = pid(); if (!p) return; const pc = D.pieces[p]; const dt = await U.modal({ title: "Contre-passer la pièce " + pc.num, sub: "Crée une pièce inverse (débit ↔ crédit)", fields: [{ k: "date", l: "Date de la contre-passation", t: "date", v: E.today() > D.exoFin ? D.exoFin : E.today(), req: 1 }], ok: "Contre-passer", w: 480 }); if (!dt) return;
        const np = { jrn: E.journal(D, pc.jrn) && E.journal(D, pc.jrn).actif !== false && pc.jrn !== "AN" ? pc.jrn : E.jrnDefaut(D, "od"), date: dt.date, lib: "Contre-passation " + pc.num, lignes: pc.lignes.map(l => ({ ...l, d: l.c, c: l.d })) }; const err = E.verifierPiece(D, np); if (err.length) throw new Error(err[0]); const r = S.enregistrerPiece(np, "valide"); U.toast("Pièce " + r.num + " créée."); A.refresh(); }
      if (a === "del") { const p = pid(); if (!p) return; const pc = D.pieces[p]; if (pc.origine) throw new Error("Pièce générée automatiquement (" + pc.origine.type + " " + (pc.origine.num || "") + ") : utilisez « Décomptabiliser » dans le module d'origine."); if (E.verrou(D) && pc.date <= E.verrou(D)) throw new Error("Pièce d'une période clôturée."); if (S.intangible(pc)) throw new Error("La pièce " + pc.num + " est validée : elle ne peut pas être supprimée. Utilisez « Contre-passer »."); if (!(await U.confirm("Supprimer la pièce " + pc.num + " ?", "Supprimer", true))) return; S.del("pieces", p); U.toast("Pièce supprimée."); A.refresh(); }
      if (a === "imp") P.ecr.importer();
      if (a === "hyp") return P.repriseHypersoft();
    });
  },
  async importer() {
    const D = d(); const f = await U.lireFichier(".csv,.txt"); if (!f) return;
    const lines = f.texte.replace(/^﻿/, "").split(/\r?\n/).filter(x => x.trim()); const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ";" : ",";
    const rows = lines.slice(1).map(l => l.split(sep).map(x => x.replace(/^"|"$/g, "").trim()));
    // format attendu : Date;Journal;Pièce;Compte;Libellé;Débit;Crédit
    const groups = {}; for (const r of rows) { const k = r[1] + "|" + r[2]; (groups[k] = groups[k] || []).push(r); }
    let ok = 0, ko = []; for (const k in groups) { const g = groups[k]; const p = { jrn: (g[0][1] || "OD").toUpperCase(), date: E.pdate(g[0][0]), lib: g[0][4], ref: g[0][2], lignes: g.map(r => ({ compte: r[3], lib: r[4], d: E.num(r[5]), c: E.num(r[6]) })) }; const err = E.verifierPiece(D, p); if (err.length) ko.push(g[0][2] + " : " + err[0]); else { S.enregistrerPiece(p, "brouillon"); ok++; } }
    U.alert("Import des écritures", `<p>${ok} pièce(s) importée(s) en brouillon.</p>${ko.length ? `<p class="err">${ko.length} pièce(s) rejetée(s) :</p><ul>${ko.slice(0, 20).map(x => `<li>${U.esc(x)}</li>`).join("")}</ul>` : ""}<p class="mut sm">Format attendu : Date;Journal;Pièce;Compte;Libellé;Débit;Crédit (une ligne par écriture, avec en-tête).</p>`); A.refresh();
  } };

  // ================= SAISIE =================
  P.sai = { render(host, args) {
    const D = d(); const id = args[0]; const old = id ? D.pieces[id] : null;
    if (id && (!old || old._del)) { host.innerHTML = `<div class="card empty-big">Pièce introuvable.</div>`; return; }
    const auto = old && old.origine; const clos = old && E.verrou(D) && old.date <= E.verrou(D);
    const fige = S.intangible(old); const ro = auto || clos || fige || A.lectureSeule();
    const p = old ? JSON.parse(JSON.stringify(old)) : { jrn: (P._dernierJrn && E.journal(D, P._dernierJrn) ? P._dernierJrn : E.jrnDefaut(D, "od")), date: E.today() > D.exoFin ? D.exoFin : E.today() < D.exoDebut ? D.exoDebut : E.today(), lib: "", ref: "", lignes: [] };
    if (!ro) { const cible = Math.max(4, p.lignes.length + 1); while (p.lignes.length < cible) p.lignes.push({ compte: "", tiers: "", lib: "", d: "", c: "" }); }
    const avecProj = (window.LICENCE && LICENCE.projets()) || E.projets(D).length > 0 || p.lignes.some(l => l.proj);
    const avecAna = true;
    const titre = old ? (ro ? "Pièce " + old.num : "Modifier la pièce " + old.num) : "Nouvelle écriture";
    host.innerHTML = A.entete(titre, old ? (P.JRN[old.jrn] || old.jrn) + " · " + (old.statut === "valide" ? "validée" : "brouillon") + (auto ? " · générée par " + old.origine.type + " " + (old.origine.num || "") : "") : "Saisie au clavier : Entrée = champ suivant, « = » dans Débit ou Crédit = solde de la pièce, les libellés de compte s'affichent seuls", "") +
      `${auto ? `<div class="banner info">Cette pièce a été générée automatiquement par ${U.esc(old.origine.type || "un module")}. ${old.statut !== "valide" ? "Elle est en brouillon : contrôlez-la puis validez-la ; validée, elle entre dans la balance, les états financiers et les déclarations. " : ""}Pour la modifier, décomptabilisez le document d'origine.</div>` : ""}${clos ? `<div class="banner warn">Pièce d'une période clôturée : lecture seule.</div>` : fige && !auto ? `<div class="banner info">Pièce validée le ${U.esc(old.valideLe ? new Date(old.valideLe).toLocaleString("fr-FR") : "—")}${old.validePar ? " par " + U.esc(old.validePar) : ""} : elle est intangible. Pour la corriger, contre-passez-la depuis la liste des écritures puis saisissez la bonne écriture.${old.empreinte ? ` <span class="mut sm mono">Empreinte ${U.esc(old.empreinte.slice(0, 16))}</span>` : ""}</div>` : ""}
      <div class="card form"><div class="fg">${U.field({ k: "date", l: "Date", t: "date", v: p.date, w: "q", ro })}${U.field({ k: "jrn", l: "Journal", t: "sel", o: E.journaux(D).filter(j => j.type !== "À-nouveaux" || p.jrn === j.code).concat(E.journal(D, p.jrn) && E.journal(D, p.jrn).actif === false ? [E.journal(D, p.jrn)] : []).map(j => ({ v: j.code, t: j.code + " – " + j.lib })), v: p.jrn, w: "q", ro })}${U.field({ k: "num", l: "N° de pièce", v: p.num || "(automatique)", w: "q", ro: true })}${U.field({ k: "ref", l: "Réf. de la pièce justificative", v: p.ref || "", w: "q", ro, ph: "n° de facture, reçu…" })}${U.field({ k: "lib", l: "Libellé général (repris sur les lignes sans libellé)", v: p.lib, w: avecProj && !ro ? "half" : "full", ro })}${avecProj && !ro ? U.field({ k: "projDef", l: "Projet des dépenses non imputées", t: "sel", o: [{ v: "", t: "— Aucun —" }, ...E.projets(D).map(x => ({ v: x.id, t: x.id + " · " + x.nom }))], v: "", w: "half" }) : ""}</div></div>
      <div class="card pj" style="margin-top:10px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>Pièce justificative</b><span class="mut sm" id="pjst">${old && (S.aJustif(old.id) || old.justif || old.scan) ? "jointe" + ((S._justifs[old.id] || old.justif || {}).nom ? " (" + U.esc((S._justifs[old.id] || old.justif).nom) + ")" : "") + ((S._justifs[old.id] || {}).enLigne ? " · conservée en ligne" : "") : "aucune pièce jointe : indiquez au moins sa référence (AUDCIF art. 17)"}</span><span class="grow"></span>${A.lectureSeule() ? "" : U.btn("Joindre une photo ou un PDF", "sec", "pjadd")}${U.btn("Voir", "ghost", "pjvoir")}</div>
        ${p.dateValeur ? `<p class="mut sm" style="margin:6px 0 0">Date de valeur ${U.d(p.dateValeur)} : l'opération relève d'une période close ; elle est enregistrée au premier jour de la période ouverte (AUDCIF art. 22).</p>` : ""}</div>
      <div class="card tcard"><table class="t ed" id="grid"><thead><tr><th>#</th><th style="width:120px">Compte</th><th>Intitulé du compte</th><th style="width:110px">Tiers</th><th>Libellé de la ligne</th>${avecAna ? `<th style="width:100px" title="Section analytique (charges et produits)">Section</th>` : ""}${avecProj ? `<th style="width:130px" title="Projet, ou projet/ligne budgétaire">Projet</th>` : ""}<th class="r" style="width:140px">Débit</th><th class="r" style="width:140px">Crédit</th><th></th></tr></thead><tbody></tbody></table>
      <div class="eq" id="eq"></div></div>
      <div class="actions">${U.btn("← Retour", "sec", "back")}<span class="grow"></span>${ro ? U.btn("Imprimer la pièce", "sec", "print") + (auto && !clos && old.statut !== "valide" && A.peutValider() && !A.lectureSeule() ? U.btn("Valider la pièce", "pri", "valauto") : "") : (U.btn("+ Ligne", "ghost", "add") + (window.PRESTATIONS && PRESTATIONS.ouvert(D) ? U.btn("Prestation…", "ghost", "prest", 'title="Trouver le compte d\'un service acheté"') : "") + U.btn("Équilibrer", "ghost", "bal") + U.btn("Enregistrer en brouillon", "sec", "draft") + (A.peutValider() ? U.btn("Enregistrer et nouvelle", "sec", "savenew") + U.btn("Valider la pièce", "pri", "save") : ""))}</div>`;
    const tb = host.querySelector("#grid tbody");
    const draw = () => {
      tb.innerHTML = p.lignes.map((l, i) => `<tr data-i="${i}"><td class="mut">${i + 1}</td><td><div class="ref-input"><input class="cell mono" data-f="compte" list="dl-comptes" value="${U.esc(l.compte)}" ${ro ? "readonly" : ""} autocomplete="off">${ro ? "" : `<button type="button" class="ref-add" data-create-ref="compte" title="Créer un compte sans quitter l'écriture">+</button>`}</div></td><td class="mut lc">${U.esc(E.libCompte(D, l.compte) || (l.compte ? "⚠ compte inconnu" : ""))}</td><td><div class="ref-input"><input class="cell" data-f="tiers" list="dl-tiers" value="${U.esc(l.tiers || "")}" ${ro ? "readonly" : ""} autocomplete="off">${ro ? "" : `<button type="button" class="ref-add" data-create-ref="tiers" title="Créer un tiers sans quitter l'écriture">+</button>`}</div></td><td><input class="cell w" data-f="lib" value="${U.esc(l.lib || "")}" ${ro ? "readonly" : ""}></td>${avecAna ? `<td><div class="ref-input"><input class="cell mono" data-f="ana" list="dl-sections" value="${U.esc(l.ana || "")}" ${ro ? "readonly" : ""} autocomplete="off" placeholder="—">${ro ? "" : `<button type="button" class="ref-add" data-create-ref="ana" title="Créer une section sans quitter l'écriture">+</button>`}</div></td>` : ""}${avecProj ? `<td><div class="ref-input"><input class="cell mono" data-f="imp" list="dl-projets" value="${U.esc(l.proj ? l.proj + (l.lb ? "/" + l.lb : "") : "")}" ${ro ? "readonly" : ""} autocomplete="off" placeholder="—">${ro || !(window.LICENCE && LICENCE.projets()) ? "" : `<button type="button" class="ref-add" data-create-ref="imp" title="Créer un projet sans quitter l'écriture">+</button>`}</div></td>` : ""}<td><input class="cell r" data-f="d" inputmode="decimal" value="${l.d === "" || !E.num(l.d) ? "" : U.esc(String(l.d))}" ${ro ? "readonly" : ""}></td><td><input class="cell r" data-f="c" inputmode="decimal" value="${l.c === "" || !E.num(l.c) ? "" : U.esc(String(l.c))}" ${ro ? "readonly" : ""}></td><td>${ro ? "" : `<button class="xbtn" data-rm="${i}" title="Retirer">✕</button>`}</td></tr>`).join("");
      majEq();
    };
    const majEq = () => { const t = E.pieceTotaux(p); host.querySelector("#eq").innerHTML = `${Math.abs(t.ecart) < 0.005 && t.td ? U.pill("Équilibré") : U.pill("Écart")} Débit ${U.m(t.td)} · Crédit ${U.m(t.tc)} · Écart ${U.m(t.ecart)}`; };
    draw();
    tb.addEventListener("input", e => { const tr = e.target.closest("tr"); const i = +tr.dataset.i, f = e.target.dataset.f; if (f === "imp") { const [pj, lb] = e.target.value.trim().toUpperCase().split("/"); p.lignes[i].proj = pj || ""; p.lignes[i].lb = lb || ""; return; } p.lignes[i][f] = e.target.value; if (f === "compte") { const cv = e.target.value.trim(); tr.querySelector(".lc").textContent = E.compte(D, cv) ? E.compte(D, cv).lib : E.parentConnu(D, cv) ? "Nouveau sous-compte de : " + E.libCompte(D, cv) : (cv ? "⚠ compte inconnu" : ""); } if (f === "d" && E.num(e.target.value)) { p.lignes[i].c = ""; tr.querySelector("[data-f=c]").value = ""; } if (f === "c" && E.num(e.target.value)) { p.lignes[i].d = ""; tr.querySelector("[data-f=d]").value = ""; } majEq(); });
    tb.addEventListener("click", e => {
      const b = e.target.closest("[data-create-ref]"); if (!b) return;
      A.action(async () => {
        const tr = b.closest("tr"), i = +tr.dataset.i, l = p.lignes[i], field = b.dataset.createRef;
        let value = null;
        if (field === "compte") { const current = tr.querySelector('[data-f="compte"]').value.trim(), parent = E.compte(D, current) ? current : null; value = await P.compteForm(null, { ...(parent ? { parent } : { prefixe: current }), keepParent: true }); }
        if (field === "tiers") value = await P.tiersForm(null, { type: "Autre", keepParent: true });
        if (field === "ana") value = await P.secForm(null, { keepParent: true });
        if (field === "imp") value = await P.prjForm(null, { keepParent: true });
        if (!value) return;
        if (field === "imp") { l.proj = value; l.lb = ""; } else l[field === "compte" ? "compte" : field === "ana" ? "ana" : "tiers"] = value;
        draw();
        const target = host.querySelector(`#grid tr[data-i="${i}"] [data-f="${field}"]`);
        if (target) target.focus();
      });
    });
    tb.addEventListener("keydown", e => { if (e.key === "=" && !ro && /^(d|c)$/.test(e.target.dataset.f || "")) { e.preventDefault(); const i = +e.target.closest("tr").dataset.i; const l = p.lignes[i]; l.d = ""; l.c = ""; const t = E.pieceTotaux(p); if (t.ecart > 0) l.c = E.round(t.ecart, 6); else if (t.ecart < 0) l.d = E.round(-t.ecart, 6); draw(); const nx = host.querySelector(`#grid tr[data-i="${i}"] [data-f="${t.ecart > 0 ? "c" : "d"}"]`); if (nx) nx.focus(); return; }
      if (e.key !== "Enter" || !e.target.matches("input")) return; e.preventDefault(); const ins = U.$$("input", tb); const k = ins.indexOf(e.target); if (k === ins.length - 1 && !ro) { p.lignes.push({ compte: "", tiers: "", lib: "", d: "", c: "" }); draw(); U.$$("input", tb)[k + 1].focus(); } else if (ins[k + 1]) ins[k + 1].focus(); });
    tb.addEventListener("click", e => { const b = e.target.closest("[data-rm]"); if (b) { p.lignes.splice(+b.dataset.rm, 1); if (!p.lignes.length) p.lignes.push({ compte: "", d: "", c: "" }); draw(); } });
    const lire = () => { const v = U.formVals(host.querySelector(".form")); p.date = v.date; p.jrn = v.jrn; p.lib = v.lib; p.ref = v.ref; P._dernierJrn = v.jrn;
      if (v.projDef) E.imputer(D, p, v.projDef);
      p.lignes.forEach((l, k) => { if (!l.ana) return; l.ana = String(l.ana).trim().toUpperCase(); if (!l.ana) return;
        if (!(D.sections || {})[l.ana] || D.sections[l.ana]._del) throw new Error("Ligne " + (k + 1) + " : section analytique « " + l.ana + " » inconnue.");
        if (!E.estAnalytique(l.compte)) throw new Error("Ligne " + (k + 1) + " : une section ne se met que sur un compte de charges ou de produits (classes 6, 7, 8)."); });
      p.lignes.forEach((l, k) => { if (!l.proj) { l.lb = ""; return; } const pr = E.projet(D, l.proj);
        if (!pr) throw new Error("Ligne " + (k + 1) + " : projet « " + l.proj + " » inconnu.");
        if (!E.estDepense(l.compte)) throw new Error("Ligne " + (k + 1) + " : seules les dépenses (classes 2, 6 et charges HAO) s'imputent à un projet.");
        if (l.lb && !(pr.lignes || []).some(x => x.code === l.lb)) throw new Error("Ligne " + (k + 1) + " : ligne budgétaire « " + l.lb + " » inconnue dans le projet " + pr.id + ".");
        if (!l.lb) l.lb = E.ligneBudget(D, l.proj, l.compte); });
      return p; };
    // pièce justificative : photo ou PDF conservé avec l'écriture (et dans les sauvegardes)
    let pj = null;
    host.querySelector(".pj").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "pjvoir") { const v = pj ? pj.data : old ? await S.lireJustif(old.id) : null; if (!v) throw new Error("Aucune pièce justificative jointe à cette écriture.");
        await U.voirPiece(v, (pj && pj.info.nom) || ((old && (S._justifs[old.id] || old.justif)) || {}).nom || ("piece-" + (p.num || ""))); return; }
      if (a === "pjadd") { const f = await new Promise(res => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*,application/pdf"; i.onchange = () => res(i.files[0]); i.click(); }); if (!f) return;
        if (f.size > 8e6) throw new Error("Fichier trop lourd (8 Mo au plus) : réduisez la photo ou le PDF.");
        const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(f); });
        const info = { nom: f.name, type: f.type, le: new Date().toISOString() };
        if (old) { await S.joindreJustif(old.id, data, info); U.toast("Pièce justificative jointe à " + old.num + ((S._justifs[old.id] || {}).enLigne ? " et conservée en ligne." : ".")); }
        else { pj = { data, info }; p.justif = info; }
        host.querySelector("#pjst").textContent = "jointe (" + f.name + ")"; }
    });
    host.querySelector(".actions").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "back") { history.length > 1 ? history.back() : location.hash = "#/ecr"; return; }
      if (a === "add") { p.lignes.push({ compte: "", tiers: "", lib: "", d: "", c: "" }); draw(); return; }
      if (a === "prest") { const x = await P.prestationChoisir(""); if (!x) return; let l = p.lignes.find(y => !y.compte && !E.num(y.d) && !E.num(y.c)); if (!l) p.lignes.push(l = { compte: "", tiers: "", lib: "", d: "", c: "" }); l.compte = x.compte; l.lib = l.lib || x.lib; draw(); const z = host.querySelector(`#grid tr[data-i="${p.lignes.indexOf(l)}"] [data-f=d]`); if (z) z.focus(); return; }
      if (a === "bal") { const t = E.pieceTotaux(p); const last = [...p.lignes].reverse().find(l => !l.compte && !E.num(l.d) && !E.num(l.c)) || (p.lignes.push({ compte: "", d: "", c: "" }), p.lignes[p.lignes.length - 1]); if (t.ecart > 0) last.c = E.round(t.ecart, 6); else last.d = E.round(-t.ecart, 6); draw(); return; }
      if (a === "valauto") { const pc = D.pieces[old.id]; const err = E.verifierPiece(D, pc); if (err.length) throw new Error(err[0]); const r = S.enregistrerPiece({ ...pc }, "valide"); U.toast("Pièce validée : " + r.num); return A.route(); }
      if (a === "print") { const t = E.pieceTotaux(p); U.imprimer("Pièce " + p.num, `<p>${U.esc(P.JRN[p.jrn] || p.jrn)} · ${U.d(p.date)} · ${U.esc(p.lib || "")}</p><table><thead><tr><th>Compte</th><th>Intitulé</th><th>Tiers</th><th>Libellé</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${p.lignes.map(l => `<tr><td>${U.esc(l.compte)}</td><td>${U.esc(E.libCompte(D, l.compte))}</td><td>${U.esc(l.tiers || "")}</td><td>${U.esc(l.lib || p.lib)}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td></tr>`).join("")}<tr class="tot"><td colspan="4">Total</td><td class="r">${U.m(t.td)}</td><td class="r">${U.m(t.tc)}</td></tr></tbody></table>`); return; }
      lire();
      if (old && !(await A.controlerConflit("pieces", old.id, old._u, "La pièce " + old.num))) return;
      const statut = a === "draft" ? "brouillon" : "valide";
      const aCreer = [...new Set(p.lignes.map(l => String(l.compte || "").trim()).filter(c => E.parentConnu(D, c)))];
      if (aCreer.length) { if (!(await U.confirm("Compte(s) absent(s) du plan : " + aCreer.map(c => c + " (sous-compte de « " + E.libCompte(D, c) + " »)").join(", ") + ". Les créer ?", "Créer et continuer"))) return; S.assurerComptes(aCreer); U.majDatalists(); }
      p.lignes.forEach(l => { if ((l.compte || E.num(l.d) || E.num(l.c)) && !String(l.lib || "").trim() && p.lib) l.lib = p.lib; }); // libellé de ligne repris du libellé de la pièce
      const err = E.verifierPiece(D, p);
      if (statut === "valide" && err.length) throw new Error(err.join(" "));
      // ce qu'un réviseur relèverait : affiché avant d'enregistrer, la décision reste au comptable
      const av = E.controlesSaisie(D, { ...p, id: old && old.id });
      if (av.length && (await U.modal({ title: "Points à vérifier", w: 620, html: "<ul class=\"ctl-av\">" + av.map(x => "<li>" + U.esc(x) + "</li>").join("") + "</ul><p class=\"mut sm\">Corrigez la pièce, ou enregistrez-la si ces points sont voulus.</p>", btns: [["Revenir à la saisie", "sec", "cancel"], [statut === "valide" ? "Valider quand même" : "Enregistrer quand même", "pri", "ok"]], confirmClose: false })) === null) return;
      if (statut === "brouillon") { if (!E.validIso(p.date || "")) throw new Error("Date invalide."); if (!p.lignes.some(l => l.compte)) throw new Error("Saisissez au moins une ligne."); }
      const r = S.enregistrerPiece(p, statut, { exigerRef: true }); U.majDatalists();
      if (pj) { try { await S.joindreJustif(r.id, pj.data, pj.info); } catch (x) {} }
      U.toast((statut === "valide" ? "Pièce validée : " : "Brouillon enregistré : ") + r.num + (r.dateValeur ? " (période close : enregistrée au " + U.d(r.date) + ", date de valeur " + U.d(r.dateValeur) + ")" : ""));
      if (a === "savenew") { location.hash = "#/sai"; if (!id) A.route(); } else location.hash = statut === "valide" ? "#/ecr" : "#/bro";
    });
    const first = host.querySelector("[data-f=compte]"); if (first && !ro) setTimeout(() => { const t = old ? first : host.querySelector("[name=lib]"); t && t.isConnected && t.focus(); }, 50);
  } };

  // ================= BROUILLONS =================
  P.bro = { render(host) {
    const D = d(); const rows = S.vals("pieces").filter(p => p.statut !== "valide").map(p => { const t = E.pieceTotaux(p); return { id: p.id, num: p.num, date: p.date, jrn: p.jrn, lib: p.lib, by: p._by, orig: p.origine ? [p.origine.type, p.origine.num].filter(Boolean).join(" ") : "Saisie", td: t.td, tc: t.tc, st: Math.abs(t.ecart) > 0.004 ? "Écart" : "À valider" }; });
    host.innerHTML = A.entete("Brouillons", "Pièces saisies ou générées par les opérations, en attente de validation : validées, elles entrent dans la balance, les états financiers et les déclarations", [A.peutValider() ? U.btn("Valider la sélection", "pri", "val") + U.btn("Tout valider", "sec", "all") : "", U.btn("Ouvrir", "sec", "open"), U.btn("Imprimer le brouillard", "sec", "print"), U.btn("Supprimer", "dan", "del")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "brouillons", rows, multi: true, cols: [{ k: "num", t: "N°", mono: 1 }, { k: "date", t: "Date", f: r => U.d(r.date) }, { k: "jrn", t: "Journal" }, { k: "lib", t: "Libellé" }, { k: "orig", t: "Origine" }, { k: "by", t: "Saisi par" }, { k: "td", t: "Débit", al: "r", f: r => U.m(r.td) }, { k: "tc", t: "Crédit", al: "r", f: r => U.m(r.tc) }, { k: "st", t: "Statut", al: "c", f: r => U.pill(r.st) }], onOpen: id => location.hash = "#/sai/" + id, empty: "Aucun brouillon en attente." });
    host.querySelector(".tbtns").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "print") return P.imprimerEdition("brouillard", {});
      const ids = a === "all" ? rows.map(r => r.id) : T.sel();
      if (!ids.length && a !== "all") throw new Error("Sélectionnez au moins un brouillon.");
      if (a === "open") return location.hash = "#/sai/" + ids[0];
      if (a === "del") { const mod = ids.map(i => D.pieces[i]).filter(p => p && p.origine && !p.inventaire && !p.repetition); if (mod.length) throw new Error(mod.length + " brouillon(s) générés par une opération (" + mod.slice(0, 3).map(p => p.num + " · " + p.origine.type).join(", ") + (mod.length > 3 ? "…" : "") + ") : annulez-les depuis leur module (facture, règlement, paie, espace métier…), qui supprime aussi l'écriture.");
        if (!(await U.confirm(ids.length + " brouillon(s) seront supprimés.", "Supprimer", true))) return; ids.forEach(i => S.del("pieces", i)); A.refresh(); return; }
      let ok = 0, ko = []; for (const i of ids) { const p = D.pieces[i]; const err = E.verifierPiece(D, p); if (err.length) ko.push(p.num + " : " + err[0]); else { try { S.enregistrerPiece({ ...p }, "valide", { exigerRef: true }); ok++; } catch (x) { ko.push(p.num + " : " + x.message); } } }
      U.toast(ok + " pièce(s) validée(s)" + (ko.length ? ", " + ko.length + " refusée(s)" : "")); if (ko.length) U.alert("Pièces non validées", `<ul>${ko.map(x => `<li>${U.esc(x)}</li>`).join("")}</ul>`); A.refresh();
    });
  } };

  // ================= GRAND LIVRE =================
  P.gl = { render(host, args) {
    const D = d(); const p = periode("gl"); P._gl = P._gl || { compte: "411", prefix: true };
    if (args[0]) P._gl = { compte: args[0], prefix: args[0].length < 6 };
    const st = P._gl; const G = E.grandLivre(D, c => (st.prefix ? c.startsWith(st.compte) : c === st.compte) && !E.compteInterdit(D, c), p.d1, p.d2);
    host.innerHTML = A.entete("Grand livre", U.esc(st.compte) + " · " + U.esc(E.libCompte(D, st.compte) || "") + (st.prefix ? " (et sous-comptes)" : ""), barPeriode("gl") + U.btn("Imprimer ce compte", "sec", "print") + U.btn("Imprimer tous les comptes", "sec", "printall")) +
      `<div class="tbar2"><label class="lab">Compte</label><input id="glc" class="inl mono" list="dl-comptes" value="${U.esc(st.compte)}"><label class="chk"><input type="checkbox" id="glp" ${st.prefix ? "checked" : ""}> Sous-comptes inclus</label>${U.btn("Afficher", "pri", "go")}${U.btn("Lettrage automatique", "pri", "auto")}${U.btn("Lettrer la sélection", "sec", "let")}${U.btn("Délettrer", "sec", "unlet")}</div><div id="tb"></div>`;
    const sdc = x => `<td class="r">${x > 0.004 ? U.m(x) : ""}</td><td class="r">${x < -0.004 ? U.m(-x) : ""}</td>`;
    const rows = G.lignes.map(l => ({ id: l.pid + ":" + l.i, ...l }));
    const T = U.table(host.querySelector("#tb"), { titre: "grand_livre_" + st.compte, rows, multi: true, search: true,
      cols: [{ k: "date", t: "Date", f: r => U.d(r.date) }, { k: "jrn", t: "Jrn" }, { k: "num", t: "Pièce", mono: 1 }, { k: "compte", t: "Compte", mono: 1 }, { k: "lib", t: "Libellé" }, { k: "lettre", t: "Lettrage", al: "c" }, { k: "d", t: "Débit", al: "r", f: r => U.mz(r.d) }, { k: "c", t: "Crédit", al: "r", f: r => U.mz(r.c) }, { k: "solde", t: "Solde débiteur", al: "r", f: r => r.solde > 0.004 ? U.m(r.solde) : "" }, { k: "solde", t: "Solde créditeur", al: "r", f: r => r.solde < -0.004 ? U.m(-r.solde) : "" }],
      note: "Solde initial " + U.dc(G.soldeInitial) + " · Total débit " + U.m(G.td) + " · crédit " + U.m(G.tc) + " · Solde final " + U.dc(G.soldeFinal), onOpen: id => location.hash = "#/sai/" + id.split(":")[0], empty: "Aucune écriture pour ce compte sur la période." });
    const go = () => { P._gl = { compte: host.querySelector("#glc").value.trim(), prefix: host.querySelector("#glp").checked }; P.gl.render(host, []); };
    host.querySelector("#glc").onkeydown = e => { if (e.key === "Enter") go(); };
    bindPeriode(host, "gl", () => P.gl.render(host, []));
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "go") go();
      if (a === "printall") return P.imprimerEdition("grandlivre", { d1: p.d1, d2: p.d2 });
      if (a === "print") return P.imprimerEdition("grandlivre", { d1: p.d1, d2: p.d2, c1: st.compte, c2: st.compte, exact: !st.prefix });
      if (a === "auto") { if (await P.lettrageAuto(D, c => (st.prefix ? c.startsWith(st.compte) : c === st.compte), p.d2)) P.gl.render(host, []); return; }
      if (a === "let" || a === "unlet") {
        const ids = T.sel(); if (!ids.length) throw new Error("Sélectionnez les lignes à lettrer (cases à cocher).");
        const sel = ids.map(x => { const [pid, i] = x.split(":"); return { pid, i: +i }; });
        let ecartPiece = null;
        if (a === "let") { let s = 0; const tiersSel = new Set(); const comptesSel = new Set(); for (const x of sel) { const l = D.pieces[x.pid].lignes[x.i]; s += E.num(l.d) - E.num(l.c); tiersSel.add(l.tiers || ""); comptesSel.add(l.compte); if (l.lettre) throw new Error("Une ligne sélectionnée est déjà lettrée (" + l.lettre + ") : délettrez-la d'abord."); }
          if (comptesSel.size > 1) throw new Error("On ne lettre que des lignes d'un même compte (" + [...comptesSel].join(", ") + ").");
          if (tiersSel.size > 1 && !(await U.confirm("Les lignes appartiennent à des tiers différents. Lettrer quand même ?", "Lettrer"))) return;
          s = E.round(s, 2);
          if (Math.abs(s) > 0.005) {
            // écart de règlement (arrondi, frais retenus par la banque du client…) : soldé par une écriture de charges ou de produits divers, puis lettré
            const tot = sel.reduce((x, y) => { const l = D.pieces[y.pid].lignes[y.i]; return x + E.num(l.d) + E.num(l.c); }, 0) / 2; const seuil = Math.max(1000, tot * 0.01);
            if (Math.abs(s) > seuil) throw new Error("Les lignes sélectionnées ne s'équilibrent pas (écart " + U.m(s) + ") : il manque une facture ou un règlement.");
            const compte = [...comptesSel][0], t0 = D.pieces[sel[0].pid].lignes[sel[0].i].tiers || "";
            const cEcart = s > 0 ? (E.compteValide(D, "6588") ? "6588" : "658") : (E.compteValide(D, "7588") ? "7588" : "758");
            if (!(await U.confirm("Écart de règlement de " + U.m(Math.abs(s)) + ". Le solder par une écriture en " + cEcart + " (" + (s > 0 ? "charges diverses" : "produits divers") + ") et lettrer les lignes ?", "Solder et lettrer"))) return;
            S.assurerComptes([cEcart]);
            ecartPiece = S.enregistrerPiece({ jrn: E.jrnDefaut(D, "od"), date: [...sel].map(x => D.pieces[x.pid].date).sort().pop(), lib: "Écart de règlement " + (t0 ? (D.tiers[t0] || {}).nom || t0 : compte), ref: "ECART-" + compte,
              lignes: [{ compte, tiers: t0, lib: "Écart de règlement", d: s < 0 ? -s : 0, c: s > 0 ? s : 0 }, { compte: cEcart, lib: "Écart de règlement", d: s > 0 ? s : 0, c: s < 0 ? -s : 0 }] }, "valide");
            sel.push({ pid: ecartPiece.id, i: 0 });
          } }
        const code = a === "let" ? P.prochaineLettre(D) : "";
        const byP = {}; sel.forEach(x => (byP[x.pid] = byP[x.pid] || []).push(x.i));
        for (const pid in byP) { const pc = JSON.parse(JSON.stringify(D.pieces[pid])); byP[pid].forEach(i => pc.lignes[i].lettre = code); S.put("pieces", pc, { silent: true }); }
        U.toast(a === "let" ? "Lettrage " + code + " appliqué." : "Lettrage retiré."); P.gl.render(host, []);
      }
    });
  } };
  // propositions de lettrage automatique : l'utilisateur décoche ce qu'il refuse, puis applique
  P.lettrageAuto = async (D, filtre, d2) => {
    const lettrable = c => { const k = E.compte(D, c); return !!(k && k.lettrable); };
    const G = E.lettrageAuto(D, { filtre: c => lettrable(c) && (!filtre || filtre(c)), d2 });
    if (!G.length) { U.alert("Lettrage automatique", "<p>Aucune proposition : les lignes non lettrées de ces comptes ne se compensent pas (vérifiez que le compte est bien « lettrable » dans le plan comptable et que les tiers sont renseignés).</p>"); return false; }
    const nb = G.reduce((a, g) => a + g.lignes.length, 0);
    const html = `<p class="mut sm">${G.length} groupe(s) · ${nb} ligne(s). Décochez les propositions à ne pas appliquer.</p><div class="lauto">${G.map((g, k) => `<label class="lag"><input type="checkbox" data-g="${k}" checked><div><div class="lah"><b class="mono">${U.esc(g.compte)}</b> ${U.esc(g.tiers ? (D.tiers && D.tiers[g.tiers] ? D.tiers[g.tiers].nom : g.tiers) : "")} <span class="chip">${U.esc(g.regle)}</span><span class="grow"></span><b>${U.m(g.montant)}</b></div>
      ${g.lignes.map(l => `<div class="lal"><span>${U.d(l.date)}</span><span class="mono">${U.esc(l.num || "")}</span><span class="ell">${U.esc(l.lib || "")}</span><span class="r">${l.m > 0 ? U.m(l.m) : ""}</span><span class="r">${l.m < 0 ? U.m(-l.m) : ""}</span></div>`).join("")}</div></label>`).join("")}</div>`;
    const v = await U.modal({ title: "Lettrage automatique", html, w: 820, ok: "Appliquer le lettrage", left: U.btn("Tout décocher", "sec", "none"),
      onAction: (act, md) => { if (act === "none") md.querySelectorAll("[data-g]").forEach(x => x.checked = false); },
      onSave: (_v, _a, md) => [...md.querySelectorAll("[data-g]:checked")].map(x => +x.dataset.g) });
    if (!v || !v.length) return false;
    const used = new Set(); for (const p of S.vals("pieces")) for (const l of p.lignes) if (l.lettre) used.add(l.lettre);
    const sfx = P.suffixeLettre(D); const code = k => { let s = ""; k++; while (k > 0) { k--; s = String.fromCharCode(65 + k % 26) + s; k = Math.floor(k / 26); } return s + sfx; }; let n = 0;
    const maj = {};
    for (const k of v) { while (used.has(code(n))) n++; const c = code(n); used.add(c); for (const l of G[k].lignes) { const pc = maj[l.pid] = maj[l.pid] || JSON.parse(JSON.stringify(D.pieces[l.pid])); pc.lignes[l.i].lettre = c; } }
    for (const pid in maj) S.put("pieces", maj[pid], { silent: true });
    U.toast(v.length + " lettrage(s) appliqué(s)."); return true;
  };
  // dossier partagé : le code de lettrage porte la lettre du poste (AAb), pour que deux postes qui lettrent en même temps
  // ne donnent jamais le même code à deux lettrages différents
  P.suffixeLettre = D => { const m = S.app.dossiers[D.id] || {}; return m.partage && m.codePoste ? String(m.codePoste).toLowerCase() : ""; };
  P.prochaineLettre = D => { const used = new Set(); for (const p of S.vals("pieces")) for (const l of p.lignes) if (l.lettre) used.add(l.lettre); let n = 0; const sfx = P.suffixeLettre(D); const code = k => { let s = ""; k++; while (k > 0) { k--; s = String.fromCharCode(65 + k % 26) + s; k = Math.floor(k / 26); } return s + sfx; }; while (used.has(code(n))) n++; return code(n); };

  // ================= BALANCE =================
  P.bal = { render(host) {
    const D = d(); const p = periode("bal"); const rows = E.balance(D, p.d1, p.d2, { ouverture: true }).filter(r => !E.compteInterdit(D, r.compte)).map(r => ({ id: r.compte, ...r }));
    const K6 = ["ouvD", "ouvC", "d", "c", "sd", "sc"], tot6 = L => K6.map(k => L.reduce((a, r) => a + r[k], 0)); const V6 = tot6(rows), T0 = Object.fromEntries(K6.map((k, i) => [k, V6[i]]));
    const eq = Math.abs(T0.sd - T0.sc) < 0.01;
    host.innerHTML = A.entete("Balance générale", "Du " + U.d(p.d1) + " au " + U.d(p.d2) + " · " + (eq ? "équilibrée" : "déséquilibrée"), barPeriode("bal") + U.btn("Balance âgée clients", "sec", "ag411") + U.btn("Balance âgée fournisseurs", "sec", "ag401") + U.btn("Imprimer la balance", "sec", "print")) + `<div id="tb"></div>`;
    U.table(host.querySelector("#tb"), { titre: "balance", rows, chips: [{ t: "Toutes" }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => ({ t: "Classe " + k, f: r => r.compte[0] === String(k) }))],
      cols: [{ k: "compte", t: "Compte", mono: 1 }, { k: "lib", t: "Intitulé" }, ...K6.map((k, i) => ({ k, t: i % 2 ? "Crédit" : "Débit", al: "r", f: r => U.mz(r[k]) }))],
      groupes: [{ n: 2 }, { n: 2, t: "Solde début période" }, { n: 2, t: "Mouvement période" }, { n: 2, t: "Solde fin période" }], csvEntete: ["Compte", "Intitulé", "Solde début débit", "Solde début crédit", "Mouvement débit", "Mouvement crédit", "Solde fin débit", "Solde fin crédit"],
      foot: rs => ["", "Total", ...tot6(rs).map(U.m)],
      note: eq ? "Balance équilibrée · double-clic = grand livre" : "⚠ Total débit ≠ total crédit", onOpen: c => location.hash = "#/gl/" + c, pageSize: 200 });
    bindPeriode(host, "bal", () => P.bal.render(host));
    host.querySelector(".tbtns").onclick = e => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "print") P.imprimerEdition("balance", { d1: p.d1, d2: p.d2 });
      if (a === "ag411" || a === "ag401") P.ouvrirEdition("agee", { tiers: a === "ag401" ? "Fournisseur" : "Client" });
    };
  },
  agee(pref) { P.ouvrirEdition("agee", { tiers: pref === "401" ? "Fournisseur" : "Client" }); }
  };

  // ================= ÉTATS FINANCIERS =================
  P.eta = { render(host) {
    const D = d(); P._eta = P._eta || "BILAN_ACTIF"; const kind = P._eta; const p = periode("eta");
    const smtOk = window.SMT && SMT.eligible(D); const refE = smtOk && P._etaSmt ? "SMT" : D.ref;
    const dispo = E.etatsDisponibles(refE);
    const R = E.etat(D, kind, p.d2, refE); const ecart = E.ecartBilan(D, p.d2, refE);
    const titres = { BILAN_ACTIF: "Bilan – Actif", BILAN_PASSIF: "Bilan – Passif", RESULTAT: "Compte de résultat" };
    const actif = kind === "BILAN_ACTIF";
    host.innerHTML = A.entete("États financiers · " + D.ref, "Arrêtés au " + U.d(p.d2), `<div class="per"><label>Au <input type="date" data-per="d2" value="${p.d2}"></label></div>` + U.btn("Imprimer les états financiers", "sec", "print") + U.btn("Exporter (CSV)", "sec", "csv")) +
      (smtOk ? `<div class="chips"><button class="${refE !== "SMT" ? "on" : ""}" data-smt="0">Système normal</button><button class="${refE === "SMT" ? "on" : ""}" data-smt="1">Système minimal de trésorerie (SMT)</button></div>${refE === "SMT" ? `<p class="mut sm">SMT : réservé aux très petites entités dont le chiffre d'affaires annuel ne dépasse pas les seuils de l'AUDCIF (art. 13 : 60 M F CFA pour le négoce, 40 M pour l'artisanat, 30 M pour les services).</p>` : ""}` : "") +
      `<div class="chips big">${dispo.map(k => `<button class="${k === kind ? "on" : ""}" data-k="${k}">${titres[k] || k}</button>`).join("")}</div>
      ${!dispo.length ? `<div class="card empty-big">Aucun modèle d'états pour le référentiel ${U.esc(D.ref)}.</div>` : `<div class="card tcard"><table class="t"><thead><tr><th style="width:60px">Réf.</th><th>Libellé</th>${actif ? `<th class="r">Brut</th><th class="r">Amort. / dépréc.</th><th class="r">Net</th>` : `<th class="r">Montant (${U.esc(D.devise)})</th>`}</tr></thead><tbody>
      ${R.rows.map(r => `<tr class="${r.style !== "Ligne" ? "bold" : ""}"><td class="mono">${U.esc(r.code)}</td><td style="padding-left:${10 + r.ind * 18}px">${U.esc(r.lib)}</td>${actif ? `<td class="r">${U.mz(r.brut)}</td><td class="r">${U.mz(r.am)}</td><td class="r">${U.mz(r.net)}</td>` : `<td class="r">${U.mz(r.net)}</td>`}</tr>`).join("")}</tbody></table></div>
      <div class="okline ${Math.abs(ecart) < 0.01 ? "" : "bad"}">${Math.abs(ecart) < 0.01 ? U.pill("Équilibré") + " Bilan équilibré (total actif = total passif)" : U.pill("Écart") + " Bilan non équilibré : écart actif − passif = " + U.m(ecart) + " (vérifiez les écritures et le plan)"} · Résultat de l'exercice : <b>${U.m(R.resultat)}</b></div>`}`;
    host.insertAdjacentHTML("beforeend", P.noteCorrections(D));
    bindPeriode(host, "eta", () => P.eta.render(host));
    host.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { P._eta = b.dataset.k; P.eta.render(host); });
    host.querySelectorAll("[data-smt]").forEach(b => b.onclick = () => { P._etaSmt = b.dataset.smt === "1"; P.eta.render(host); });
    host.querySelector(".tbtns").onclick = e => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "csv") U.csv("etat_" + kind, [["Réf.", "Libellé", "Brut", "Amort.", "Net"], ...R.rows.map(r => [r.code, r.lib, E.round(r.brut, 2), E.round(r.am, 2), E.round(r.net, 2)])]);
      if (a === "print") { const all = dispo.map(k => { const X = E.etat(D, k, p.d2, refE); const ac = k === "BILAN_ACTIF"; return `<h2>${titres[k]}</h2><table><thead><tr><th>Réf.</th><th>Libellé</th>${ac ? `<th class="r">Brut</th><th class="r">Amort.</th><th class="r">Net</th>` : `<th class="r">Montant</th>`}</tr></thead><tbody>${X.rows.map(r => `<tr class="${r.style !== "Ligne" ? "bold" : ""}"><td>${U.esc(r.code)}</td><td style="padding-left:${6 + r.ind * 12}px">${U.esc(r.lib)}</td>${ac ? `<td class="r">${U.mz(r.brut)}</td><td class="r">${U.mz(r.am)}</td><td class="r">${U.mz(r.net)}</td>` : `<td class="r">${U.mz(r.net)}</td>`}</tr>`).join("")}</tbody></table>`; }).join('<div style="page-break-after:always"></div>'); U.imprimer("États financiers " + D.ref, all + P.noteCorrections(D).replace(/<div[^>]*class="(card|ch)"[^>]*>/g, "<div>"), { sous: "Exercice " + U.d(D.exoDebut) + " – " + U.d(p.d2) }); }
    };
  } };

  // ---------- correction d'une erreur d'un exercice antérieur (AUDCIF art. 20) ----------
  // significative : contrepartie au report à nouveau (créditeur ou débiteur) ; non significative : charge ou produit de l'exercice.
  // Toujours dans l'exercice ouvert (les exercices clos restent intangibles), et inscrite dans les notes annexes.
  P.corrigerErreurAnterieure = async (D) => {
    const an = +D.exoDebut.slice(0, 4) - 1;
    const v = await U.modal({ title: "Corriger une erreur d'un exercice antérieur", sub: "L'écriture est passée dans l'exercice ouvert ; l'exercice clos n'est pas modifié.", w: 720, fields: [
      { k: "exercice", l: "Exercice où l'erreur a été commise", v: String(an), w: "q", req: 1 },
      { k: "significative", l: "Erreur significative ?", t: "sel", o: [{ v: "1", t: "Oui : correction par le report à nouveau" }, { v: "0", t: "Non : correction par le résultat de l'exercice" }], v: "1", w: "half" },
      { k: "description", l: "Nature de l'erreur (reprise dans les notes annexes)", w: "full", req: 1, ph: "ex. facture fournisseur de décembre 2025 non comptabilisée" },
      { k: "compte", l: "Compte de bilan à corriger", t: "compte", w: "q", req: 1 },
      { k: "sens", l: "Correction de ce compte", t: "sel", o: [{ v: "D", t: "Au débit (augmente un actif, diminue une dette)" }, { v: "C", t: "Au crédit (diminue un actif, augmente une dette)" }], v: "C", w: "half" },
      { k: "montant", l: "Montant", t: "num", w: "q", req: 1 },
      { k: "tiers", l: "Tiers (facultatif)", w: "q" },
      { k: "compteResultat", l: "Si non significative : compte de résultat (par défaut 658 ou 758)", t: "compte", w: "half" }],
      onSave: x => { if (!(E.num(x.montant) > 0)) return "Montant invalide."; if (!(E.compteValide(D, x.compte) || S.creerSousCompte(x.compte))) return "Compte inconnu : " + x.compte; if (/^[67]/.test(x.compte)) return "Indiquez le compte de bilan concerné (classes 1 à 5) : les charges et produits d'un exercice clos ne se corrigent pas directement."; return true; } });
    if (!v) return;
    const m = E.round(E.num(v.montant), E.dec(D)), sig = v.significative !== "0", deb = v.sens === "D";
    const contre = sig ? E.liaison(D, deb ? 31 : 32) : (v.compteResultat || (deb ? "758" : "658"));
    S.assurerComptes([v.compte, contre]);
    const lib = "Correction d'erreur de l'exercice " + v.exercice + " : " + v.description;
    const tiers = v.tiers && D.tiers[v.tiers] ? v.tiers : "";
    const lignes = deb ? [{ compte: v.compte, tiers, d: m, c: 0, lib }, { compte: contre, d: 0, c: m, lib }] : [{ compte: contre, d: m, c: 0, lib }, { compte: v.compte, tiers, d: 0, c: m, lib }];
    const date = E.today() > D.exoFin ? D.exoFin : E.today() < D.exoDebut ? D.exoDebut : E.today();
    const pc = S.enregistrerPiece({ jrn: E.jrnDefaut(D, "od"), date, lib: lib.slice(0, 160), ref: "Correction exercice " + v.exercice, lignes }, "brouillon");
    S.setMeta({ correctionsAnterieures: [...(D.correctionsAnterieures || []), { id: E.uid(), date, exercice: v.exercice, description: v.description, montant: m, significative: sig, compte: v.compte, contrepartie: contre, piece: pc.id }] });
    U.toast("Correction enregistrée en brouillon (" + pc.num + ") et inscrite dans les notes annexes. Contrôlez-la puis validez-la.");
    location.hash = "#/sai/" + pc.id;
  };
  // note annexe : corrections d'erreurs d'exercices antérieurs comptabilisées dans l'exercice
  P.noteCorrections = (D) => { const L = (D.correctionsAnterieures || []).filter(c => !c._del && c.date >= D.exoDebut && c.date <= D.exoFin); if (!L.length) return "";
    return `<div class="card" style="margin-top:14px"><div class="ch">Notes annexes : corrections d'erreurs d'exercices antérieurs (AUDCIF art. 20)</div><table class="t"><thead><tr><th>Exercice concerné</th><th>Nature de l'erreur</th><th>Comptabilisation</th><th class="r">Montant</th></tr></thead><tbody>${L.map(c => `<tr><td>${U.esc(c.exercice)}</td><td>${U.esc(c.description)}</td><td>${c.significative ? "Report à nouveau (compte " + U.esc(c.contrepartie) + "), erreur significative" : "Résultat de l'exercice (compte " + U.esc(c.contrepartie) + ")"}</td><td class="r">${U.mz(c.montant)}</td></tr>`).join("")}</tbody></table></div>`; };

  // ================= CLÔTURE =================
  // 3.36 : la page de clôture d'origine sert aux étapes de l'assistant (js/p_cloture.js) : « regul » = travaux d'inventaire, « final » = clôture et arrêté
  P.cloFinal = { render(host, args) { const part = args && args[0];
    const D = d(); const ctl = E.controlesCloture(D); const ran = P._ran || (P._ran = { detail: "piece" }); const C = E.ecrituresCloture(D, ran.detail); const okAll = ctl.every(c => c[0]) && C.equilibre;
    const suiv = { d1: E.addDays(D.exoFin, 1), d2: E.addDays(E.addDays(D.exoFin, 1), E.days(D.exoDebut, D.exoFin)) };
    host.innerHTML = (part ? "" : A.entete("Clôture de l'exercice", "Exercice du " + U.d(D.exoDebut) + " au " + U.d(D.exoFin) + (D.cloture ? " · dernière clôture au " + U.d(D.cloture) : ""), "") ) +
      `${part === "final" ? "" : `<div class="card" style="margin-bottom:16px"><div class="ch">Travaux d'inventaire au ${U.d(D.exoFin)}</div><p class="mut sm">Régularisations de fin d'exercice (Guide d'application SYSCOHADA, chapitre 6). Chaque écriture est créée en brouillon au ${U.d(D.exoFin)} ; celles qui le demandent seront contre-passées automatiquement au ${U.d(suiv.d1)} lors de la clôture. Amortissements : Gestion › Immobilisations ; variation de stocks : Gestion › Stocks.</p>
        <div class="actions" style="flex-wrap:wrap">${A.lectureSeule() ? "" : (E.reguls ? E.reguls(D) : Object.entries(E.REGULS)).map(([k, r]) => U.btn(r.l, "sec", "regul", ` data-t="${k}"`)).join("")}</div>
        ${(() => { const R = S.vals("pieces").filter(x => x.inventaire && x.date === D.exoFin); return R.length ? `<table class="t" style="margin-top:10px"><thead><tr><th>Pièce</th><th>Nature</th><th>Libellé</th><th class="r">Montant</th><th>État</th><th></th></tr></thead><tbody>${R.map(x => `<tr><td><a href="#/sai/${U.esc(x.id)}">${U.esc(x.num)}</a></td><td>${U.esc((E.REGULS[x.inventaire] || {}).l || x.inventaire)}</td><td>${U.esc(x.lib)}</td><td class="r">${U.m(E.pieceTotaux(x).td)}</td><td>${x.statut === "valide" ? U.pill("Validée") : U.pill("Brouillon")}</td><td class="r">${x.statut !== "valide" && !A.lectureSeule() ? `<button class="b dan sm" data-act="regdel" data-id="${U.esc(x.id)}">Supprimer</button>` : ""}</td></tr>`).join("")}</tbody></table>` : ""; })()}</div>`}
      ${part === "regul" ? "" : `<div class="g2e"><div class="card"><div class="ch">1. Contrôles avant clôture</div>${ctl.map(c => `<div class="al">${c[0] ? U.pill("OK") : U.pill("Écart")} ${U.esc(c[1])}</div>`).join("")}<p class="mut sm" style="margin-top:10px">Pensez aussi aux écritures d'inventaire : dotations aux amortissements (Immobilisations), variation de stock, provisions, charges et produits constatés d'avance.</p>
      <div class="ch" style="margin-top:16px">2. Résultat</div><dl><dt>Résultat de l'exercice</dt><dd class="${C.resultat >= 0 ? "g" : "r"}">${U.m(C.resultat)} (${C.resultat >= 0 ? "bénéfice" : "perte"})</dd><dt>Lignes d'à-nouveaux</dt><dd>${C.anLignes.length} · ${C.equilibre ? "équilibrées" : '<span class="neg">déséquilibrées</span>'}</dd></dl>
      <div class="f"><label>Détail des comptes de tiers dans les à-nouveaux</label><select id="randet">${[["piece", "Pièce par pièce (factures non soldées)"], ["tiers", "Solde par tiers"], ["compte", "Solde par compte"]].map(([k, t]) => `<option value="${k}" ${k === ran.detail ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      <p class="sm"><a href="#/ran">Voir le détail des écritures de report à nouveau qui seront passées →</a></p></div>
      <div class="card"><div class="ch">3. Clôturer et ouvrir l'exercice suivant</div><p class="mut">La clôture verrouille les écritures jusqu'au ${U.d(D.exoFin)}, crée la pièce d'à-nouveaux (journal AN) au ${U.d(suiv.d1)} et fait passer le dossier sur le nouvel exercice. Une sauvegarde automatique est faite juste avant.</p>
      <dl><dt>Nouvel exercice</dt><dd>${U.d(suiv.d1)} – ${U.d(suiv.d2)}</dd></dl><div class="btl">${D.exercicesClos && D.exercicesClos.length && !(D.arrete && D.arrete >= D.exercicesClos[D.exercicesClos.length - 1].fin) ? U.btn("Annuler la dernière clôture", "dan", "undo") : ""}${A.peutValider() ? U.btn("Clôturer l'exercice", okAll ? "pri" : "sec", "go") : ""}</div>${!okAll ? `<p class="err sm">Des contrôles ne sont pas satisfaits : la clôture reste possible mais déconseillée.</p>` : ""}</div></div>`}`;
    // validation des écritures (verrouillage d'une période) et arrêté définitif
    const dern = (D.exercicesClos || []).slice(-1)[0]; const proprio = ["Propriétaire", "Administrateur"].includes(A.role());
    if (part !== "regul") host.insertAdjacentHTML("beforeend", `<div class="card" style="margin-top:16px"><div class="ch">4. Validation des écritures et arrêté définitif</div>
      <p class="mut">Verrouiller une période interdit toute création, modification ou suppression d'écriture datée jusqu'à cette date (le lettrage reste possible) ; le serveur applique la même règle. L'arrêté définitif d'un exercice clôturé est irréversible.</p>
      <dl><dt>Écritures verrouillées jusqu'au</dt><dd>${E.verrou(D) ? U.d(E.verrou(D)) : "aucune période"}</dd><dt>Arrêté définitif</dt><dd>${D.arrete ? "exercice clos au " + U.d(D.arrete) : "non"}</dd></dl>
      ${A.peutValider() ? `<div class="btl"><label class="lab">Verrouiller jusqu'au</label><input type="date" id="vdate" class="inl" value="${U.esc(D.verrou && D.verrou >= D.exoDebut ? D.verrou : D.exoDebut)}" min="${U.esc(D.exoDebut)}" max="${U.esc(D.exoFin)}">${U.btn("Valider et verrouiller", "pri", "verr")}${proprio && D.verrou && D.verrou > (D.arrete || D.cloture || "") ? U.btn("Déverrouiller", "sec", "dever") : ""}${proprio && dern && !(D.arrete >= dern.fin) ? U.btn("Arrêté définitif de l'exercice " + dern.fin.slice(0, 4), "dan", "arr") : ""}</div>` : ""}</div>`);
    const corr = (D.correctionsAnterieures || []).filter(c => !c._del);
    if (part !== "regul") host.insertAdjacentHTML("beforeend", `<div class="card" style="margin-top:16px"><div class="ch">5. Corriger une erreur d'un exercice clos</div>
      <p class="mut">Un exercice clos ne se modifie pas. Une erreur significative découverte après coup se corrige dans l'exercice ouvert par le compte de report à nouveau ; une erreur non significative passe par le résultat de l'exercice. Dans les deux cas, elle est mentionnée dans les notes annexes (AUDCIF art. 20).</p>
      ${corr.length ? `<table class="t"><thead><tr><th>Exercice</th><th>Erreur</th><th>Traitement</th><th class="r">Montant</th><th>Pièce</th></tr></thead><tbody>${corr.map(c => `<tr><td>${U.esc(c.exercice)}</td><td>${U.esc(c.description)}</td><td>${c.significative ? "Report à nouveau" : "Résultat de l'exercice"}</td><td class="r">${U.mz(c.montant)}</td><td>${D.pieces[c.piece] ? `<a href="#/sai/${c.piece}">${U.esc(D.pieces[c.piece].num)}</a>` : "—"}</td></tr>`).join("")}</tbody></table>` : ""}
      ${A.peutValider() && !A.lectureSeule() ? `<div class="actions">${U.btn("Corriger une erreur d'un exercice antérieur", "sec", "errant")}</div>` : ""}</div>`);
    { const rd = host.querySelector("#randet"); if (rd) rd.onchange = e => { ran.detail = e.target.value; A.route(); }; }
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "regul") { const t = e.target.closest("[data-t]").dataset.t; const R = E.REGULS[t]; const tiers = S.vals("tiers").filter(x => /^4[01]/.test(String(x.compte || ""))).map(x => ({ v: x.id, t: x.nom }));
        const f = t === "douteux" ? [{ k: "tiers", l: "Client", t: "sel", o: S.vals("tiers").filter(x => /^41/.test(String(x.compte || ""))).map(x => ({ v: x.id, t: x.nom })), w: "half" }, { k: "montant", l: "Créance TTC", t: "num", w: "q" }, { k: "tauxTva", l: "TVA comprise (%)", t: "num", v: E.tvaDefaut(D) || 18, w: "q" }, { k: "taux", l: "Part jugée irrécouvrable (%)", t: "num", v: 50, w: "half" }, { k: "lib", l: "Libellé", v: "Créance douteuse", w: "half" }]
          : t === "interim" ? [{ k: "lib", l: "Libellé", v: "Transfert du personnel extérieur en charges de personnel " + D.exoFin.slice(0, 4), w: "full" }]
          : t === "lac" ? [{ k: "compte", l: "Compte des loyers payés (623x)", t: "sel", o: [{ v: "6233", t: "6233 Crédit-bail mobilier" }, { v: "6232", t: "6232 Crédit-bail immobilier" }, { v: "6234", t: "6234 Location-vente" }], w: "half" }, { k: "capital", l: "Part de remboursement de la dette (tableau d'amortissement)", t: "num", w: "q" }, { k: "interets", l: "Part d'intérêts", t: "num", w: "q" }, { k: "lib", l: "Libellé (contrat, bien loué)", v: "Éclatement des loyers de location-acquisition " + D.exoFin.slice(0, 4), w: "full" }]
          : t === "is" ? [{ k: "montant", l: "Impôt dû (Fiscalité › impôt sur les sociétés)", t: "num", w: "half" }, { k: "lib", l: "Libellé", v: "Impôt sur les bénéfices " + D.exoFin.slice(0, 4), w: "half" }]
          : [{ k: "compte", l: R.aide || (R.sens.startsWith("charge") ? "Compte de charge (classe 6)" : "Compte de produit (classe 7)"), t: "compte", w: "half" }, { k: "montant", l: "Montant hors taxes", t: "num", w: "q" }, ...(["fnp", "fae"].includes(t) ? [{ k: "tiers", l: t === "fnp" ? "Fournisseur" : "Client", t: "sel", o: [{ v: "", t: "—" }, ...tiers], w: "q" }] : []), { k: "lib", l: "Libellé (objet, période)", v: R.l, w: "full" }];
        const v = await U.modal({ title: R.l, sub: "Écriture au " + U.d(D.exoFin) + (R.extourne ? ", contre-passée au " + U.d(suiv.d1) : ""), w: 640, fields: f, ok: "Créer en brouillon" }); if (!v) return;
        if (t === "douteux") { const ti = D.tiers[v.tiers]; v.compteClient = ti && ti.compte || "411"; }
        const r = E.regularisation(D, t, v); S.assurerComptes(r.piece.lignes.map(l => l.compte));
        const pc = S.enregistrerPiece(r.piece, "brouillon");
        if (r.extourne) S.setMeta({ extournes: (D.extournes || []).concat([{ ...r.extourne, source: pc.id }]) });
        U.toast("Brouillon " + pc.num + " créé : contrôlez-le puis validez-le."); return A.route(); }
      if (a === "regdel") { const id = e.target.closest("[data-id]").dataset.id; if (!(await U.confirm("Supprimer ce brouillon de régularisation ?", "Supprimer", true))) return; S.del("pieces", id); S.setMeta({ extournes: (D.extournes || []).filter(x => x.source !== id) }); return A.route(); }
      if (a === "errant") return P.corrigerErreurAnterieure(D);
      if (a === "go") {
        if (!C.equilibre) throw new Error("Les à-nouveaux calculés ne sont pas équilibrés (débit " + U.m(C.td) + ", crédit " + U.m(C.tc) + ") : corrigez les pièces déséquilibrées avant de clôturer.");
        // brouillons, pièces déséquilibrées et comptes inconnus empêchent la clôture (AUDCIF art. 19 et 22) ; les autres points demandent confirmation
        const brEx = S.vals("pieces").filter(x => x.statut !== "valide" && x.date >= D.exoDebut && x.date <= D.exoFin);
        if (brEx.length) throw new Error(brEx.length + " brouillon(s) daté(s) de l'exercice : validez-les ou supprimez-les avant de clôturer (" + brEx.slice(0, 3).map(x => x.num).join(", ") + (brEx.length > 3 ? "…" : "") + ").");
        const ko = ctl.filter(c => !c[0]).map(c => c[1]).filter(t => !/brouillon/i.test(t));
        if (ko.length && !(await U.modal({ title: "Points non résolus avant la clôture", html: `<ul>${ko.map(t => `<li>${U.esc(t)}</li>`).join("")}</ul><p class="mut sm">Une fois l'exercice clos, ces points ne pourront être corrigés que dans l'exercice suivant.</p>`, btns: [["Revenir les corriger", "sec", "cancel"], ["Clôturer quand même", "dan solid", "ok"]] }))) return;
        if (!(await U.confirm(`Clôturer l'exercice ${U.d(D.exoDebut)} – ${U.d(D.exoFin)} ? Les écritures de cette période ne pourront plus être modifiées.`, "Clôturer", true))) return;
        await S.sauvegardeAuto();
        const ancien = { debut: D.exoDebut, fin: D.exoFin, resultat: C.resultat, le: new Date().toISOString() };
        const clos = (D.exercicesClos || []).concat([ancien]);
        S.setMeta({ cloture: D.exoFin, exoDebut: suiv.d1, exoFin: suiv.d2, exercicesClos: clos });
        if (window.COMMERCE && COMMERCE.comptabiliserEnAttente) COMMERCE.comptabiliserEnAttente(); // ventes normalisées après la facture à établir
        for (const p of S.vals("pieces")) if (p.jrn === "AN" && p.origine && p.origine.type === "Clôture" && p.origine.num === ancien.fin) S.del("pieces", p.id); // reprise restée d'une clôture précédente du même exercice : jamais deux
        S.assurerComptes(C.anLignes.map(l => l.compte));
        if (C.anLignes.length) { const pc = S.enregistrerPiece({ jrn: "AN", date: suiv.d1, lib: "À-nouveaux au " + U.d(suiv.d1), lignes: C.anLignes, origine: { type: "Clôture", num: ancien.fin } }, "valide"); clos[clos.length - 1].pieceAN = pc.id; clos[clos.length - 1].detailAN = ran.detail; S.setMeta({ exercicesClos: clos }); }
        // contre-passations prévues au 1er jour du nouvel exercice (écarts de conversion…)
        const ext = (D.extournes || []).filter(x => x.date >= suiv.d1 && x.date <= suiv.d2 && (!x.source || (D.pieces[x.source] && !D.pieces[x.source]._del))); // régularisation supprimée : pas de contre-passation
        if (ext.length) { const ids = []; for (const x of ext) { const src = x.source && D.pieces[x.source]; if (src) x.lignes = src.lignes.map(l => ({ ...l, d: E.num(l.c), c: E.num(l.d), lib: "Contre-passation · " + (l.lib || src.lib) })); // suit les corrections apportées au brouillon
            S.assurerComptes(x.lignes.map(l => l.compte)); ids.push(S.enregistrerPiece({ jrn: x.jrn, date: x.date, lib: x.lib, lignes: x.lignes, origine: x.origine || (x.source ? { type: "Contre-passation", id: "ext-" + x.source, num: x.date } : { type: "Contre-passation" }) }, "valide").id); }
          clos[clos.length - 1].extournes = ext; clos[clos.length - 1].piecesExtournes = ids; S.setMeta({ exercicesClos: clos, extournes: (D.extournes || []).filter(x => !ext.includes(x)) }); }
        U.toast("Exercice clôturé. Nouvel exercice ouvert."); A.refresh();
      }
      if (a === "verr") {
        const dt = host.querySelector("#vdate").value; if (!E.validIso(dt) || dt < D.exoDebut || dt > D.exoFin) throw new Error("Choisissez une date dans l'exercice ouvert.");
        const R = E.verifEquilibres(D); const bl = R.filter(r => !r.ok && r.niveau === "bloquant"); if (bl.length) throw new Error("Vérification des équilibres : " + bl.map(r => r.titre).join(" ; ") + ". Corrigez avant de verrouiller.");
        const br = Object.values(D.pieces).filter(p => p && !p._del && p.statut !== "valide" && p.date <= dt); if (br.length) throw new Error(br.length + " brouillon(s) daté(s) jusqu'au " + U.d(dt) + " : validez-les ou supprimez-les avant de verrouiller.");
        if (!(await U.confirm("Verrouiller toutes les écritures jusqu'au " + U.d(dt) + " ? Elles ne pourront plus être modifiées.", "Verrouiller", true))) return;
        S.setMeta({ verrou: dt }); U.toast("Écritures verrouillées jusqu'au " + U.d(dt) + "."); return A.refresh(); }
      if (a === "dever") { if (!(await U.confirm("Déverrouiller les écritures ? Elles redeviendront modifiables (sauf exercices clôturés).", "Déverrouiller", true))) return; S.setMeta({ verrou: "" }); U.toast("Période déverrouillée."); return A.refresh(); }
      if (a === "arr") { const dern = D.exercicesClos[D.exercicesClos.length - 1];
        if (!(await U.confirm("Arrêté définitif de l'exercice " + U.d(dern.debut) + " – " + U.d(dern.fin) + " : la clôture ne pourra plus jamais être annulée. Confirmer ?", "Arrêter définitivement", true))) return;
        await S.sauvegardeAuto(); S.setMeta({ arrete: dern.fin }); U.toast("Exercice arrêté définitivement."); return A.refresh(); }
      if (a === "undo") {
        const clos = D.exercicesClos.slice(); const last = clos.pop();
        if (D.arrete && D.arrete >= last.fin) throw new Error("Cet exercice a fait l'objet d'un arrêté définitif : sa clôture ne peut plus être annulée.");
        if (!(await U.confirm(`Annuler la clôture de l'exercice ${U.d(last.debut)} – ${U.d(last.fin)} ? La pièce d'à-nouveaux sera supprimée.`, "Annuler la clôture", true))) return;
        for (const p of S.vals("pieces")) if (p.id === last.pieceAN || (p.jrn === "AN" && p.origine && p.origine.type === "Clôture" && p.origine.num === last.fin)) S.del("pieces", p.id); // toutes les reprises de cette clôture, même si la fiche de clôture a perdu leur référence
        for (const id of last.piecesExtournes || []) if (D.pieces[id]) S.del("pieces", id);
        if (last.extournes && last.extournes.length) S.setMeta({ extournes: (D.extournes || []).concat(last.extournes) });
        S.setMeta({ exoDebut: last.debut, exoFin: last.fin, cloture: clos.length ? clos[clos.length - 1].fin : "", exercicesClos: clos }); U.toast("Clôture annulée."); A.refresh();
      }
    });
  } };
})();

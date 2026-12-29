/* NexaCompta — outils de fin d'exercice : vérification des équilibres, résultat fiscal et impôt sur les sociétés,
   paramétrage des postes des états financiers, consolidation de plusieurs entités. */
(function () {
  "use strict";
  const P = window.PAGES, U = window.UI, S = window.STORE, E = window.ENGINE, A = window.APP, L = window.LIASSE;
  const d = () => S.cur;
  const an = D => D.exoFin.slice(0, 4);

  // ================= VÉRIFICATION DES ÉQUILIBRES =================
  P.eqv = { render(host) {
    const D = d(); const R0 = E.verifEquilibres(D); const au = E.today() > D.exoFin ? D.exoFin : E.today();
    // contrôles complémentaires (js/editions.js) : même liste, même présentation
    const supp = window.EDITIONS ? EDITIONS.controlesSupp(D, au, R0.filter(r => !r.ok)).map(p => ({ ok: false, niveau: p.niveau === "ko" ? "bloquant" : "attention", titre: p.titre, detail: [p.detail], n: 1 })) : [];
    const R = [...R0, ...supp];
    const bl = R.filter(r => !r.ok && r.niveau === "bloquant").length, av = R.filter(r => !r.ok && r.niveau !== "bloquant").length;
    host.innerHTML = A.entete("Vérification des équilibres", "Exercice du " + U.d(D.exoDebut) + " au " + U.d(D.exoFin) + " · " + (bl ? bl + " anomalie(s) bloquante(s)" : "aucune anomalie bloquante") + (av ? " · " + av + " point(s) à voir" : ""), U.btn("Relancer", "sec", "re") + U.btn("Imprimer la vérification", "sec", "print")) +
      `<div class="card">${R.map((r, i) => `<div class="al" style="display:block;padding:8px 0;border-bottom:1px solid var(--line,#eee)">${r.ok ? U.pill("OK") : U.pill(r.niveau === "bloquant" ? "Écart" : "À voir")} <b>${U.esc(r.titre)}</b>${r.ok ? "" : ` · ${r.n} élément(s)${r.detail.length ? `<ul class="sm" style="margin:6px 0 0 18px">${r.detail.map(x => `<li>${U.esc(x)}</li>`).join("")}${r.n > r.detail.length ? `<li class="mut">… et ${r.n - r.detail.length} autre(s)</li>` : ""}</ul>` : ""}`}</div>`).join("")}</div>`;
    host.onclick = e => { if (e.target.closest("[data-act=re]")) A.route(); if (e.target.closest("[data-act=print]")) P.imprimerEdition("controle", { au }); };
  } };

  // ================= RÉSULTAT FISCAL ET IMPÔT SUR LES SOCIÉTÉS =================
  const profil = D => (window.FISCAL_PAYS && window.FISCAL_PAYS.profil(D.pays)) || {};
  const solde = (D, prefixes, exc = []) => { let s = 0; for (const r of E.balance(D, D.exoDebut, D.exoFin)) if (prefixes.some(p => r.compte.startsWith(p)) && !exc.some(p => r.compte.startsWith(p))) s += r.sd - r.sc; return s; };
  const recIS = D => { const r = (D.liasses || {})["IS" + an(D)]; return r && !r._del ? r : null; };
  // ================= TPS (Bénin, CGI art. 178 à 185 et 183) : impôt synthétique des petites entreprises, à la place de l'IS ou de l'IBA =================
  const estTPS = D => D.pays === "BJ" && /TPS/i.test((D.fiscal || {}).regime || "");
  const pageTPS = { render(host) {
    const D = d(); const RG = window.REGLES ? REGLES.val("CGI-TPS-183") : null; const P0 = { taux: 5, minimum: 10000, ortb: 4000, ...(RG || {}) };
    const r0 = recIS(D) || {}; const compteTPS = E.liaison(D, 25), compteDette = E.liaison(D, 26), compteORTB = "6418";
    const pc = r0.piece && D.pieces[r0.piece] && !D.pieces[r0.piece]._del ? D.pieces[r0.piece] : null;
    const horsEcran = (pref) => solde(D, [pref]) - (pc ? pc.lignes.reduce((x, l) => x + (l.compte.startsWith(pref) ? (+l.d || 0) - (+l.c || 0) : 0), 0) : 0);
    // recettes de l'exercice : chiffre d'affaires (classe 70) ; entreprise non assujettie à la TVA, les ventes sont comptées TTC
    const recettes = Math.round(-solde(D, ["70"]));
    const cAib = E.liaison(D, 20); const acomptes = Math.max(0, Math.round(horsEcran(compteDette) - (String(cAib).startsWith(compteDette) ? horsEcran(cAib) : 0)));
    const aib = Math.max(0, Math.round(horsEcran(cAib)));
    const resAvant = -solde(D, ["6", "7", "8"], ["89"]);
    const st = { taux: r0.taux ?? P0.taux, minimum: r0.minimum ?? P0.minimum, ortb: r0.ortb ?? P0.ortb };
    // AIB supporté : déductible du solde de la part de la TPS revenant à l'État, soit 50 % (CGI art. 133-5 et 190)
    const calc = () => { const tps = Math.max(Math.round(recettes * st.taux / 100), st.minimum); const du = tps + st.ortb; const aibImp = Math.min(aib, Math.max(0, Math.round((tps - acomptes) * 0.5))); const credits = acomptes + aibImp; return { tps, du, aibImp, credits, reste: du - credits }; };
    const dessiner = () => { const c = calc();
      host.innerHTML = A.entete("Résultat fiscal et TPS", "Exercice " + an(D) + " · taxe professionnelle synthétique (CGI art. 183) : " + st.taux + " % des recettes, au moins " + U.m(st.minimum) + " F, plus " + U.m(st.ortb) + " F de redevance ORTB", "") +
        `<div class="g2e"><div class="card form" id="tpsf"><div class="ch">Base de la TPS</div>
        <div class="banner" style="margin-bottom:10px">Entreprise à la TPS : un impôt unique sur les recettes remplace l'impôt sur le bénéfice (IBA), la patente, la licence et le versement patronal sur salaires (CGI art. 178). Ses ventes sont exonérées de TVA sous le seuil d'assujettissement (art. 228 et 229-1). Exonérée d'IBA (art. 58-6), elle n'est pas tenue de retenir l'AIB sur ses fournisseurs (art. 130-3 et 134-2) ; l'AIB qu'elle supporte se déduit de la part de la TPS revenant à l'État (art. 133-5).</div>
        <dl><dt>Recettes de l'exercice (comptes 70)</dt><dd><b>${U.m(recettes)}</b></dd><dt>Résultat comptable avant impôt</dt><dd>${U.m(resAvant)}</dd></dl>
        <div class="fg" style="margin-top:12px">${U.field({ k: "taux", l: "Taux de la TPS (%)", v: st.taux, w: "q" })}${U.field({ k: "minimum", l: "Minimum de TPS (F)", v: st.minimum, w: "q" })}${U.field({ k: "ortb", l: "Redevance ORTB (F)", v: st.ortb, w: "q" })}</div>
        <div class="btl" style="margin-top:12px">${U.btn("Recalculer", "sec", "calc")}${A.peutValider() ? U.btn(pc ? "Mettre à jour l'écriture de TPS" : "Comptabiliser la TPS", "pri", "post") : ""}</div></div>
        <div class="card"><div class="ch">TPS de l'exercice</div><dl>
          <dt>TPS : ${U.esc(String(st.taux))} % des recettes</dt><dd>${U.m(Math.round(recettes * st.taux / 100))}</dd><dt>Minimum</dt><dd>${U.m(st.minimum)}</dd>
          <dt>TPS due</dt><dd><b>${U.m(c.tps)}</b></dd><dt>Redevance ORTB</dt><dd>${U.m(st.ortb)}</dd><dt>Total dû</dt><dd><b>${U.m(c.du)}</b></dd>
          <dt>Acomptes versés (10 février, 10 juin)</dt><dd>${U.m(acomptes)}</dd><dt>AIB supporté${aib ? " (" + U.m(aib) + ")" : ""} imputé sur la part de l'État (art. 133-5)</dt><dd>${U.m(c.aibImp)}</dd>
          <dt>${c.reste >= 0 ? "Solde à payer au 30 avril" : "Excédent d'acomptes"}</dt><dd><b>${U.m(Math.abs(c.reste))}</b></dd>
          <dt>Résultat net après TPS</dt><dd><b>${U.m(resAvant - c.du)}</b></dd></dl>
          ${pc ? `<p class="sm">Écriture de TPS : pièce ${U.esc(pc.num)} du ${U.d(pc.date)}.</p>` : `<p class="mut sm">L'écriture passée au ${U.d(D.exoFin)} : débit ${U.esc(compteTPS)} (TPS) et ${compteORTB} (ORTB) / crédit ${U.esc(compteDette)} « État, impôt à payer ».</p>`}
          <p class="mut sm">Deux acomptes calculés sur la TPS de l'année précédente, dans les dix premiers jours de février et de juin ; déclaration et solde au 30 avril, avec les états financiers ; les AIB supportés s'imputent sur la part de l'État (CGI art. 133-5, 184, 185 et 190).</p></div></div>`; };
    const lire = () => { const f = host.querySelector("#tpsf"); for (const k of ["taux", "minimum", "ortb"]) { const x = E.num(f.querySelector(`[name=${k}]`).value); if (!(x >= 0)) throw new Error("Valeur invalide."); st[k] = x; } if (st.taux > 100) throw new Error("Taux invalide."); };
    dessiner();
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; lire();
      if (a === "calc") return dessiner();
      if (a === "post") { if (A.lectureSeule()) throw new Error("Accès en lecture seule."); const c = calc();
        if (!(await U.confirm(`Comptabiliser la TPS ${an(D)} : ${U.m(c.tps)} de TPS et ${U.m(st.ortb)} d'ORTB, soit ${U.m(c.du)}, au ${U.d(D.exoFin)} ?`, "Comptabiliser"))) return;
        if (pc) S.del("pieces", pc.id); S.assurerComptes([compteTPS, compteDette, compteORTB]);
        const lignes = [{ compte: compteTPS, lib: "TPS " + an(D) + " (CGI art. 183)", d: c.tps, c: 0 }, ...(st.ortb ? [{ compte: compteORTB, lib: "Redevance ORTB " + an(D), d: st.ortb, c: 0 }] : []), { compte: compteDette, lib: "TPS et ORTB " + an(D), d: 0, c: c.du }];
        const imp = c.aibImp; if (imp > 0) lignes.push({ compte: compteDette, lib: "Imputation de l'AIB supporté sur la TPS " + an(D), d: imp, c: 0 }, { compte: cAib, lib: "Imputation de l'AIB supporté sur la TPS " + an(D), d: 0, c: imp });
        const ecr = { jrn: E.jrnDefaut(D, "od"), date: D.exoFin, lib: "Taxe professionnelle synthétique " + an(D), lignes, origine: { type: "IS", num: an(D) } }; const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(err[0]);
        const p = S.enregistrerPiece({ ...ecr, origine: ecr.origine || { type: "TPS", num: an(D) } }, S.STATUT_AUTO); S.put("liasses", { ...(recIS(D) || {}), id: "IS" + an(D), ...st, tps: true, piece: p.id, du: c.du }, { silent: true }); U.toast("Écriture de TPS enregistrée en brouillon : " + p.num + ". Validez-la dans Comptabilité › Brouillons."); return pageTPS.render(host); }
    });
  } };

  P.isc = { render(host) {
    const D = d(); if (estTPS(D)) return pageTPS.render(host); const pr = profil(D); const r0 = recIS(D) || {};
    // résultat comptable avant impôt : produits - charges des classes 6, 7 et 8, hors impôt sur le résultat (89)
    const resAvant = -solde(D, ["6", "7", "8"], ["89"]);
    const compteIS = E.liaison(D, 25), compteISAPayer = E.liaison(D, 26);
    const isCompta = solde(D, ["89", compteIS]);
    // produits encaissables (base de l'impôt minimum) : hors production immobilisée ou stockée, transferts de charges et reprises (CGI Bénin art. 47-2)
    const RGm = window.REGLES && D.pays === "BJ" ? REGLES.val("CGI-IS-047") : null;
    const produits = -solde(D, RGm ? RGm.encaissables : ["70", "71", "72", "73", "75", "77", "82", "84", "86", "88"]);
    const fiscRg = window.REGLES ? REGLES.fiscal(D, E.soldesComptes(D)) : { reintegrations: [], deductions: [] };
    const ca = -solde(D, ["70"]);
    const amendes = solde(D, ["647"]);
    // acomptes d'IS déjà versés (débit du compte de l'État hors écriture d'IS de cet écran) et crédit d'AIB supporté
    // non imputé, qui s'impute sur l'impôt sur les bénéfices de l'exercice (CGI Bénin, art. 133)
    const pc0 = r0.piece && D.pieces[r0.piece] && !D.pieces[r0.piece]._del ? D.pieces[r0.piece] : null;
    const horsEcran = (pref) => solde(D, [pref]) - (pc0 ? pc0.lignes.reduce((x, l) => x + (l.compte.startsWith(pref) ? (+l.d || 0) - (+l.c || 0) : 0), 0) : 0);
    const cAib = E.liaison(D, 20); const acomptes = horsEcran(compteISAPayer) - (String(cAib).startsWith(compteISAPayer) ? horsEcran(cAib) : 0); const aibCredit = D.pays === "BJ" || !D.pays ? Math.max(0, Math.round(horsEcran(E.liaison(D, 20)))) : 0;
    const st = { taux: r0.taux ?? ((D.fiscal || {}).tauxIS ? +D.fiscal.tauxIS : pr.is ? pr.is.taux : 30), tauxMin: r0.tauxMin ?? (RGm ? ((D.fiscal || {}).activiteMinimum === "btp" ? RGm.btp : (D.fiscal || {}).activiteMinimum === "immobilier" ? RGm.immobilier : RGm.taux) : pr.minimum ? pr.minimum.taux : 0), baseMin: r0.baseMin ?? produits, minimum: r0.minimum ?? (RGm ? RGm.plancher : 0),
      // réintégrations et déductions calculées par les règles du CGI (amendes, dons et cadeaux au-delà des plafonds, TVM, intérêts au-delà de 30 % de l'EBITDA…)
      reintegrations: r0.reintegrations || (fiscRg.reintegrations.length ? fiscRg.reintegrations.map(x => ({ lib: x.lib, montant: x.montant })) : amendes > 0 ? [{ lib: "Amendes et pénalités (compte 647)", montant: Math.round(amendes) }] : []), deductions: r0.deductions || fiscRg.deductions.map(x => ({ lib: x.lib, montant: x.montant })), deficits: r0.deficits || 0,
      credits: r0.credits ?? Math.max(0, acomptes) + aibCredit, arrondi: r0.arrondi || 1000 };
    const calc = () => E.calculIS({ resultat: resAvant, reintegrations: st.reintegrations, deductions: st.deductions, deficits: st.deficits, taux: st.taux, ca: st.baseMin, tauxMin: st.tauxMin, minimum: st.minimum, credits: st.credits, arrondi: st.arrondi });
    const pc = r0.piece && D.pieces[r0.piece] && !D.pieces[r0.piece]._del ? D.pieces[r0.piece] : null;
    // impôt déjà passé par d'autres écritures (hors celle de cet écran) : seul le complément est comptabilisé
    const dejaAutre = isCompta - (pc ? pc.lignes.reduce((x, l) => x + (l.compte.startsWith("89") || l.compte.startsWith(compteIS) ? (+l.d || 0) - (+l.c || 0) : 0), 0) : 0);
    const lst = (k, titre) => `<div class="ch2">${titre}</div><table class="t ed" data-l="${k}"><thead><tr><th>Libellé</th><th class="r" style="width:180px">Montant</th><th></th></tr></thead><tbody>${st[k].map((x, i) => `<tr><td><input class="cell" data-f="lib" value="${U.esc(x.lib)}"></td><td><input class="cell r" data-f="montant" value="${U.esc(String(x.montant ?? ""))}"></td><td><button class="xbtn" data-rm="${k}:${i}">✕</button></td></tr>`).join("")}</tbody></table>${U.btn("+ Ligne", "ghost sm", "add:" + k)}`;
    const dessiner = () => { const c = calc();
      host.innerHTML = A.entete("Résultat fiscal et impôt sur les sociétés", "Exercice " + an(D) + (pr.is ? " · taux de l'IS " + pr.is.taux + " %" + (pr.minimum ? " · taux du minimum " + pr.minimum.taux + " %" : "") : ""), "") +
        `<div class="g2e"><div class="card form" id="isf"><div class="ch">Passage du résultat comptable au résultat fiscal</div>
        <dl><dt>Résultat comptable avant impôt</dt><dd><b>${U.m(resAvant)}</b></dd>${isCompta ? `<dt>Impôt déjà comptabilisé (${U.esc(compteIS)})</dt><dd>${U.m(isCompta)}</dd>` : ""}</dl>
        ${lst("reintegrations", "Réintégrations (charges non déductibles)")}${lst("deductions", "Déductions (produits non imposables, abattements)")}
        <div class="fg" style="margin-top:12px">${U.field({ k: "deficits", l: "Déficits antérieurs reportables", v: st.deficits })}${U.field({ k: "taux", l: "Taux de l'IS (%)", v: st.taux })}${U.field({ k: "arrondi", l: "Arrondi de la base (au … inférieur)", v: st.arrondi })}
        ${U.field({ k: "baseMin", l: "Base du minimum (produits encaissables)", v: st.baseMin })}${U.field({ k: "tauxMin", l: "Taux du minimum (%)", v: st.tauxMin })}${U.field({ k: "minimum", l: "Minimum en montant", v: st.minimum })}${U.field({ k: "credits", l: "Acomptes et retenues déjà payés", v: st.credits })}</div>
        <div class="btl" style="margin-top:12px">${U.btn("Recalculer", "sec", "calc")}${U.btn("Enregistrer", "sec", "save")}${A.peutValider() ? U.btn(pc ? "Mettre à jour l'écriture d'IS" : "Comptabiliser l'IS", "pri", "post") : ""}</div></div>
        <div class="card"><div class="ch">Impôt</div><dl>
          <dt>Résultat fiscal</dt><dd><b>${U.m(c.resultatFiscal)}</b></dd>${c.deficitsImputes ? `<dt>dont déficits imputés</dt><dd>${U.m(c.deficitsImputes)}</dd>` : ""}
          <dt>Base imposable (arrondie)</dt><dd>${U.m(c.base)}</dd><dt>IS au taux de ${U.esc(String(st.taux))} %</dt><dd>${U.m(c.isTaux)}</dd>
          <dt>Minimum d'imposition</dt><dd>${U.m(c.minimum)}</dd><dt>Impôt dû</dt><dd><b>${U.m(c.du)}</b>${c.minimumApplique ? " (minimum)" : ""}</dd>
          ${dejaAutre ? `<dt>IS déjà comptabilisé par ailleurs</dt><dd>${U.m(dejaAutre)}</dd><dt>Complément à comptabiliser</dt><dd><b>${U.m(c.du - dejaAutre)}</b></dd>` : ""}
          ${aibCredit ? `<dt>dont crédit d'AIB imputé (art. 133)</dt><dd>${U.m(Math.min(aibCredit, c.du))}</dd>` : ""}
          ${c.reste >= 0 ? `<dt>Reste à payer après acomptes</dt><dd>${U.m(c.reste)}</dd>` : `<dt>Reste à payer</dt><dd>0</dd><dt>Excédent d'acomptes et d'AIB non imputé</dt><dd>${U.m(-c.reste)}</dd>`}${c.deficitReportable ? `<dt>Déficit reportable</dt><dd>${U.m(c.deficitReportable)}</dd>` : ""}
          <dt>Résultat net après impôt</dt><dd><b>${U.m(resAvant - c.du)}</b></dd></dl>
          ${pc ? `<p class="sm">Écriture d'IS : pièce ${U.esc(pc.num)} du ${U.d(pc.date)} (${U.m((+pc.lignes[0].d || 0) - (+pc.lignes[0].c || 0))}).</p>` : `<p class="mut sm">L'écriture passée au ${U.d(D.exoFin)} : débit ${U.esc(compteIS)} « Impôt sur les sociétés » / crédit ${U.esc(compteISAPayer)} « Impôt sur les sociétés à payer ».</p>`}
          <p class="mut sm">Les taux par défaut viennent du profil fiscal du pays : vérifiez-les avec votre déclaration avant de comptabiliser.</p></div></div>`; };
    const lire = () => { const f = host.querySelector("#isf"); const n = v => { const x = String(v || "").replace(/[\s  ]/g, "").replace(",", "."); if (x === "") return 0; if (isNaN(+x)) throw new Error("Montant invalide : " + v); return +x; };
      for (const k of ["reintegrations", "deductions"]) st[k] = [...f.querySelectorAll(`[data-l=${k}] tbody tr`)].map(tr => ({ lib: tr.querySelector("[data-f=lib]").value.trim(), montant: n(tr.querySelector("[data-f=montant]").value) })).filter(x => x.lib || x.montant);
      for (const k of ["deficits", "taux", "arrondi", "baseMin", "tauxMin", "minimum", "credits"]) st[k] = n(f.querySelector(`[name=${k}]`).value);
      if (st.taux < 0 || st.taux > 100 || st.tauxMin < 0 || st.tauxMin > 100) throw new Error("Taux invalide."); if (st.arrondi <= 0) st.arrondi = 1; };
    const sauver = (extra) => S.put("liasses", { ...(recIS(D) || {}), id: "IS" + an(D), ...st, ...(extra || {}) }, { silent: true });
    dessiner();
    host.onclick = e => A.action(async () => {
      const rm = e.target.closest("[data-rm]"); if (rm) { lire(); const [k, i] = rm.dataset.rm.split(":"); st[k].splice(+i, 1); return dessiner(); }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      lire();
      if (a.startsWith("add:")) { st[a.slice(4)].push({ lib: "", montant: "" }); return dessiner(); }
      if (a === "calc") return dessiner();
      if (a === "save") { sauver(); U.toast("Calcul de l'IS enregistré."); return dessiner(); }
      if (a === "post") { const c = calc(); if (A.lectureSeule()) throw new Error("Accès en lecture seule.");
        const mt = Math.round(c.du - dejaAutre);
        if (!(await U.confirm(mt >= 0 ? `Comptabiliser ${dejaAutre ? "un complément d'impôt" : "un impôt"} de ${U.m(mt)} au ${U.d(D.exoFin)} (${compteIS} / ${compteISAPayer}) ?` : `L'impôt déjà comptabilisé dépasse l'impôt dû de ${U.m(-mt)} : passer l'écriture de régularisation (${compteISAPayer} / ${compteIS}) ?`, "Comptabiliser"))) return;
        const r = recIS(D); if (r && r.piece && D.pieces[r.piece] && !D.pieces[r.piece]._del) S.del("pieces", r.piece);
        let pid = ""; if (mt !== 0) { S.assurerComptes([compteIS, compteISAPayer]);
          const imp = Math.max(0, Math.min(aibCredit, Math.round(c.du))); const lAib = imp > 0 ? [{ compte: compteISAPayer, lib: "Imputation de l'AIB sur l'IS " + an(D) + " (CGI art. 133)", d: imp, c: 0 }, { compte: E.liaison(D, 20), lib: "Imputation de l'AIB sur l'IS " + an(D) + " (CGI art. 133)", d: 0, c: imp }] : [];
          S.assurerComptes(lAib.map(l => l.compte));
          const p = S.enregistrerPiece({ jrn: E.jrnDefaut(D, "od"), date: D.exoFin, lib: "Impôt sur les sociétés " + an(D), lignes: [{ compte: compteIS, lib: "IS " + an(D), d: mt > 0 ? mt : 0, c: mt < 0 ? -mt : 0 }, { compte: compteISAPayer, lib: "IS " + an(D), d: mt < 0 ? -mt : 0, c: mt > 0 ? mt : 0 }, ...lAib], origine: { type: "IS", num: an(D) } }, S.STATUT_AUTO); pid = p.id; }
        sauver({ piece: pid, du: c.du }); U.toast("Écriture d'IS enregistrée en brouillon : validez-la dans Comptabilité › Brouillons."); return P.isc.render(host); }
    });
  } };

  // ================= PARAMÉTRAGE DES POSTES DES ÉTATS FINANCIERS =================
  const POSTES = () => { const SP = L.postes(); const out = [];
    for (const [ref, lib, rb, ra] of SP.bilan_actif) if (!rb.startsWith("=")) { out.push({ k: "A." + ref + ".b", etat: "Actif (brut)", ref, lib, def: rb }); if (ra) out.push({ k: "A." + ref + ".a", etat: "Actif (amort. et dépréc.)", ref, lib, def: ra }); }
    for (const [ref, lib, rg] of SP.bilan_passif) if (!rg.startsWith("=") && !rg.startsWith("F:")) out.push({ k: "P." + ref, etat: "Passif", ref, lib, def: rg });
    for (const [ref, lib, rg] of SP.resultat) if (!rg.startsWith("=")) out.push({ k: "R." + ref, etat: "Résultat", ref, lib, def: rg });
    return out; };
  const regleValide = (r) => /^(S|SD|SC|P|MD|MC):-?[0-9A-Za-z]+(,\s*-?[0-9A-Za-z]+)*$/.test(String(r).replace(/\s/g, ""));
  P.pst = { render(host) {
    const D = d(); const rec = (D.liasses || {}).POSTES; const R = { ...((rec && !rec._del && rec.regles) || {}) };
    const lr = (D.liasses || {})["L" + an(D)]; const V = (() => { try { return L.calculer(D, lr && !lr._del ? lr : {}).V; } catch (e) { return {}; } })();
    const val = p => p.k.startsWith("A.") ? V[p.k.replace(/\.(b|a)$/, ".$1")] : V[p.k + ".N"];
    const rows = POSTES();
    host.innerHTML = A.entete("Paramétrage des postes des états financiers", "Règles de comptes de chaque poste ; une règle propre à l'entité remplace celle du référentiel pour le bilan, le compte de résultat et la liasse DGI", U.btn("Enregistrer", "pri", "save") + U.btn("Revenir au référentiel", "sec", "reset")) +
      `<div class="card"><p class="mut sm">Syntaxe : <b>S:</b> solde, <b>SD:</b> solde débiteur, <b>SC:</b> solde créditeur, <b>P:</b> solde créditeur (produits) ; préfixes de comptes séparés par des virgules, « - » pour exclure (le préfixe le plus long l'emporte). Exemple : <code>S:601,6015,-6019</code>. Les lignes de totaux ne se paramètrent pas : elles restent calculées.</p>
      <div style="overflow-x:auto"><table class="t ed"><thead><tr><th>État</th><th>Réf.</th><th>Poste</th><th>Règle du référentiel</th><th>Règle de l'entité</th><th class="r">Montant N</th></tr></thead><tbody>
      ${rows.map(p => `<tr><td class="mut sm">${U.esc(p.etat)}</td><td class="mono">${U.esc(p.ref)}</td><td>${U.esc(p.lib)}</td><td class="mono sm">${U.esc(p.def)}</td><td><input class="cell mono" data-k="${p.k}" value="${U.esc(R[p.k] || "")}" placeholder="—"></td><td class="r">${U.mz(Math.abs(+val(p) || 0))}</td></tr>`).join("")}</tbody></table></div></div>`;
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (!["Propriétaire", "Administrateur", "Comptable"].includes(A.role())) throw new Error("Paramétrage réservé au comptable, à l'administrateur et au propriétaire.");
      if (a === "reset") { if (!(await U.confirm("Supprimer toutes les règles propres à l'entité ?", "Revenir au référentiel", true))) return; S.put("liasses", { id: "POSTES", regles: {} }, { silent: true }); U.toast("Règles du référentiel rétablies."); return A.route(); }
      const n = {}; for (const i of host.querySelectorAll("[data-k]")) { const v = i.value.trim().replace(/\s+/g, ""); if (!v) continue; if (!regleValide(v)) throw new Error("Règle invalide pour " + i.dataset.k + " : « " + v + " »."); n[i.dataset.k] = v; }
      const err = L.verifierPostes(D, n, lr && !lr._del ? lr : {}); if (err.length) throw new Error(err.join(" "));
      S.put("liasses", { id: "POSTES", regles: n }, { silent: true }); U.toast(Object.keys(n).length + " règle(s) propre(s) à l'entité enregistrée(s)."); A.route();
    });
  } };

  // ================= CONSOLIDATION =================
  const st = { sel: null, elim: "181,185,186,187,261,262,4561,4566", pct: {} };
  P.cso = { render(host) {
    const D = d(); const liste = S.listeDossiers(); if (!st.sel) st.sel = new Set([D.id]);
    host.innerHTML = A.entete("Consolidation", "Cumul des balances de plusieurs entités, avec élimination des comptes réciproques", "") +
      `<div class="card form"><div class="ch">1. Entités</div><table class="t"><thead><tr><th></th><th>Dossier</th><th>Exercice</th><th class="r" style="width:140px">Pourcentage retenu</th></tr></thead><tbody>
      ${liste.map(m => `<tr><td><input type="checkbox" data-d="${U.esc(m.id)}" ${st.sel.has(m.id) ? "checked" : ""}></td><td>${U.esc(m.nom)}</td><td>${U.esc(m.exo || "")}</td><td><input class="cell r" data-p="${U.esc(m.id)}" value="${st.pct[m.id] ?? 100}"></td></tr>`).join("")}</tbody></table>
      <div class="ch" style="margin-top:12px">2. Comptes réciproques à éliminer</div><input class="cell mono" id="elim" style="width:100%" value="${U.esc(st.elim)}">
      <p class="mut sm">Préfixes séparés par des virgules : comptes de liaison (18), titres de participation dans les autres entités du groupe (26), comptes courants intra-groupe (456)… Utilisez des sous-comptes dédiés au groupe pour éviter d'éliminer des opérations avec des tiers. 100 % = intégration globale ; un pourcentage inférieur = intégration proportionnelle.</p>
      <div class="btl" style="margin-top:10px">${U.btn("Consolider", "pri", "go")}</div></div><div id="res"></div>`;
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (a === "csv" && P._cso) return U.csv("balance-consolidee.csv", [["Compte", "Intitulé", "Débit", "Crédit", ...P._cso.noms], ...P._cso.r.lignes.map(l => [l.compte, l.lib, l.d, l.c, ...P._cso.noms.map(n => l.parEntite[n] || 0)])]);
      if (a !== "go") return;
      st.sel = new Set([...host.querySelectorAll("[data-d]")].filter(i => i.checked).map(i => i.dataset.d)); st.elim = host.querySelector("#elim").value;
      for (const i of host.querySelectorAll("[data-p]")) { const v = +String(i.value).replace(",", "."); if (!(v > 0 && v <= 100)) throw new Error("Pourcentage invalide (entre 0 et 100)."); st.pct[i.dataset.p] = v; }
      if (st.sel.size < 2) throw new Error("Choisissez au moins deux dossiers.");
      const ents = []; const exos = new Set();
      for (const id of st.sel) { const x = id === D.id ? D : await S.rawGet("dossiers", id); if (!x) continue; S.COLS.forEach(c => x[c] = x[c] || {}); exos.add(x.exoDebut + " – " + x.exoFin);
        ents.push({ nom: x.nom, pct: st.pct[id] ?? 100, lignes: E.balance(x, x.exoDebut, x.exoFin).map(r => ({ compte: r.compte, lib: r.lib, d: r.sd, c: r.sc })) }); }
      const r = E.consolider(ents, st.elim.split(/[,;\s]+/)); P._cso = { r, noms: ents.map(e => e.nom) };
      const cls = k => r.lignes.filter(l => l.compte[0] === k).reduce((s, l) => s + l.d - l.c, 0);
      const resultat = -["6", "7", "8"].reduce((s, k) => s + cls(k), 0);
      host.querySelector("#res").innerHTML = `${exos.size > 1 ? `<div class="banner warn">Les exercices des entités ne sont pas identiques (${[...exos].map(U.esc).join(" ; ")}).</div>` : ""}
        ${Math.abs(r.ecartElim) > 0.5 ? `<div class="banner warn">Les comptes réciproques éliminés ne s'annulent pas : écart de ${U.m(r.ecartElim)}. Vérifiez que chaque opération intra-groupe est enregistrée des deux côtés, au même montant.</div>` : r.elimine.length ? `<div class="banner info">${r.elimine.length} solde(s) réciproque(s) éliminé(s), qui s'annulent.</div>` : ""}
        <div class="card"><div class="ch">Balance consolidée · ${r.lignes.length} comptes ${U.btn("Exporter (CSV)", "ghost sm", "csv")}</div>
        <dl><dt>Résultat consolidé</dt><dd><b>${U.m(resultat)}</b></dd><dt>Équilibre de la balance</dt><dd>${Math.abs(r.total + r.ecartElim) < 0.5 ? "équilibrée (après élimination des réciproques)" : "écart " + U.m(r.total + r.ecartElim)}</dd></dl>
        <div style="overflow-x:auto;max-height:520px"><table class="t"><thead><tr><th>Compte</th><th>Intitulé</th><th class="r">Débit</th><th class="r">Crédit</th>${P._cso.noms.map(n => `<th class="r">${U.esc(n)}</th>`).join("")}</tr></thead><tbody>
        ${r.lignes.map(l => `<tr><td class="mono">${U.esc(l.compte)}</td><td>${U.esc(l.lib)}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td>${P._cso.noms.map(n => `<td class="r mut">${U.mz(l.parEntite[n] || 0)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`;
    });
  } };
})();

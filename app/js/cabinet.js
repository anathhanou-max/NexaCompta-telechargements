/* NexaCompta 3.37 — espace des cabinets comptables et des experts.
   Côté entreprise : Paramètres › Cabinet comptable (confier son dossier à un cabinet par son code, retirer l'accès), Comptabilité › Révision et questions.
   Côté cabinet (menu « Cabinet », visible pour les membres d'un cabinet) : Portefeuille des dossiers confiés, Échéancier fiscal de tous les clients,
   Missions, lettres de mission et honoraires, Temps passés, Équipe et affectation des dossiers.
   Dans un dossier confié, un membre du cabinet a le rôle « Expert-comptable » : toute la comptabilité, la fiscalité, la paie, la clôture et la révision ;
   les pages de vente, d'achat, de caisse, de stock et de règlement restent en consultation (le serveur refuse aussi ces écritures).
   Le portefeuille ne lit que le résumé publié par le logiciel de chaque dossier ; les données du cabinet (équipe, missions, temps) sont à part. */
(function () {
  "use strict";
  const S = window.STORE, E = window.ENGINE, U = window.UI, A = window.APP, P = window.PAGES;
  const d = () => S.cur;
  const CAB = window.CABINET = {};
  CAB.PAGES = ["cpf", "cec", "cmi", "ctp", "ceq"];
  CAB.rpc = (fn, args) => window.CABINET_SIMU ? window.CABINET_SIMU(fn, args) : SYNC.cabinet(fn, args);
  CAB.disponible = () => !!window.CABINET_SIMU || !!(window.SYNC && SYNC.cloud && SYNC.cloud() && SYNC.connecte && SYNC.connecte());
  CAB._mes = [];
  CAB.mes = async (force) => { if (!CAB.disponible()) return CAB._mes;
    if (force || !CAB._mesLe || Date.now() - CAB._mesLe > 300000) { try { CAB._mes = (await CAB.rpc("nexa_mes_cabinets", {})) || []; CAB._mesLe = Date.now(); } catch (e) { /* hors ligne : on garde la dernière liste */ } if (A.majEntete && S.cur) A.majEntete(); }
    return CAB._mes; };
  CAB.membre = () => (CAB._mes || []).length > 0;
  CAB.courant = () => (CAB._mes || []).find(c => c.id === CAB._choisi) || (CAB._mes || [])[0] || null;
  const choixCabinet = () => (CAB._mes || []).length > 1 ? `<select class="cab-choix" aria-label="Cabinet">${CAB._mes.map(c => `<option value="${U.esc(c.id)}" ${c.id === (CAB.courant() || {}).id ? "selected" : ""}>${U.esc(c.nom)}</option>`).join("")}</select>` : "";
  const brancherChoix = host => { const s = host.querySelector(".cab-choix"); if (s) s.onchange = () => { CAB._choisi = s.value; A.route(); }; };
  const hors = host => { host.innerHTML = A.entete("Cabinet", "", "") + `<p class="banner info">L'espace cabinet utilise votre compte en ligne : connectez-vous (Paramètres › Synchronisation).</p>`; };
  const nomMembre = (c, email) => email;
  const hm = min => Math.floor(min / 60) + " h " + String(min % 60).padStart(2, "0");

  // ---------- résumé publié pour le cabinet (indicateurs du dossier, jamais les écritures) ----------
  CAB.resume = (D = d()) => {
    const dansExo = x => x >= D.exoDebut && x <= D.exoFin; const sol = p => E.round(E.solde(D, Array.isArray(p) ? p : [p], D.exoFin), E.dec(D));
    const pieces = Object.values(D.pieces || {}).filter(p => p && !p._del);
    const C = P.dossierCloture ? P.dossierCloture(D) : { etapes: {} }; const nbEt = (P.ETAPES_CLOTURE || []).length;
    const rev = Object.values(D.revision || {}).filter(x => x && !x._del);
    const tva = Object.values(D.declarations || {}).filter(r => r && !r._del && /^TVA/i.test(String(r.type || r.id || "")) && r.depot).map(r => r.mois).filter(Boolean).sort();
    return { nom: D.nom, pays: D.pays || "", ref: D.ref || "", exoDebut: D.exoDebut, exoFin: D.exoFin, devise: D.devise || "", majLe: new Date().toISOString(),
      brouillons: pieces.filter(p => p.statut !== "valide" && dansExo(p.date)).length,
      derniereEcriture: pieces.filter(p => p.statut === "valide").reduce((m, p) => p.date > m ? p.date : m, ""),
      factNonCompta: Object.values(D.factures || {}).filter(f => f && !f._del && f.nature !== "DV" && dansExo(f.date) && f.statut !== "Comptabilisée" && !f.annule && !(f.valideCaisse && f.stockSorti)).length,
      ca: -sol("70"), resultat: -sol(["6", "7", "8"]), tresorerie: sol(["52", "53", "57"]), clients: sol("41"), fournisseurs: -sol("40"),
      tvaDeposees: tva.slice(-24), paie: sol("66") > 0, regime: (D.fiscal || {}).regime || "",
      cloture: { faites: Object.values(C.etapes || {}).filter(x => x && x.fait).length, total: nbEt, expert: (C.expert || {}).statut || "", arrete: D.arrete || "", cloture: D.cloture || "" },
      revision: { ouvertes: rev.filter(x => x.statut !== "Close").length, aRepondre: rev.filter(x => x.statut === "Ouverte" && x.cote === "cabinet").length, reponses: rev.filter(x => x.statut === "Répondue").length } };
  };
  CAB.publierResume = async (D = d(), force) => { if (!D || !CAB.disponible()) return false; const k = "_resumeLe"; const m = (S.app && S.app.dossiers && S.app.dossiers[D.id]) || {};
    if (!force && m[k] && Date.now() - m[k] < 600000) return false;
    try { if (!force && !window.CABINET_SIMU) { const st = await CAB.rpc("nexa_dossier_cabinet", { p_dossier: D.id }); if (!st || st.statut !== "Actif") { m[k] = Date.now(); return false; } }
      await CAB.rpc("nexa_resume_publier", { p_dossier: D.id, p_resume: CAB.resume(D) }); m[k] = Date.now(); return true; } catch (e) { return false; } };

  // ---------- échéancier fiscal (CGI du Bénin 2026) à partir du résumé ----------
  const jj = (a, m, j) => a + "-" + String(m).padStart(2, "0") + "-" + String(j).padStart(2, "0");
  CAB.echeances = (r, auj = E.today()) => { if (!r || !r.exoFin) return []; const out = []; const an = +auj.slice(0, 4); const bj = !r.pays || r.pays === "BJ";
    const add = (date, impot, lib, etat, ref) => out.push({ date, impot, lib, etat: etat || (date < auj ? "Passée" : "À venir"), ref: ref || "" });
    // TVA : déclaration et paiement au plus tard le 10 du mois suivant (régime du réel)
    if (r.regime !== "TPS") for (let k = 6; k >= 1; k--) { const dt = new Date(+auj.slice(0, 4), +auj.slice(5, 7) - 1 - k, 1); const mois = dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0"); if (mois < r.exoDebut.slice(0, 7)) continue;
      const nx = new Date(dt.getFullYear(), dt.getMonth() + 1, 10); const ech = jj(nx.getFullYear(), nx.getMonth() + 1, 10); const fait = (r.tvaDeposees || []).includes(mois);
      add(ech, "TVA", "Déclaration de TVA de " + mois, fait ? "Faite" : ech < auj ? "En retard" : "À venir", bj ? "CGI Bénin : le 10 du mois suivant" : ""); }
    if (bj) {
      const finEx = r.exoFin, anLiasse = +finEx.slice(0, 4) + 1; const clos = !!(r.cloture && (r.cloture.arrete >= finEx || r.cloture.cloture >= finEx));
      add(jj(anLiasse, 4, 30), "IS", "Déclaration de résultat et liasse de l'exercice " + finEx.slice(0, 4) + ", solde de l'impôt", clos ? "Faite" : jj(anLiasse, 4, 30) < auj ? "En retard" : "À venir", "CGI Bénin 2026, art. 49");
      for (const a2 of [an, an + 1]) { for (const [m, n] of [[3, 1], [6, 2], [9, 3], [12, 4]]) add(jj(a2, m, 10), "IS", "Acompte n° " + n + " " + a2 + " d'impôt sur les sociétés (un quart de l'impôt de l'année précédente)", null, "CGI Bénin 2026, art. 51");
        add(jj(a2, 2, 10), "Patente", "Patente " + a2 + " : acompte de 50 %", null, "CGI Bénin 2026"); add(jj(a2, 4, 30), "Patente", "Patente " + a2 + " : déclaration et solde", null, "CGI Bénin 2026"); }
      if (r.paie) for (let k = 2; k >= 1; k--) { const dt = new Date(+auj.slice(0, 4), +auj.slice(5, 7) - 1 - k, 1); const nx = new Date(dt.getFullYear(), dt.getMonth() + 1, 10); add(jj(nx.getFullYear(), nx.getMonth() + 1, 10), "Salaires", "Retenues sur salaires de " + dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + " (ITS) et cotisations sociales", null, "CGI Bénin : le 10 du mois suivant"); }
      add(E.addDays(finEx, 182), "Juridique", "Assemblée d'approbation des comptes " + finEx.slice(0, 4) + " (six mois après la clôture)", clos && r.cloture.expert === "Validée" ? null : null, "AUSCGIE");
    } else add(E.addDays(r.exoFin, 120), "Comptes", "Arrêté des états financiers (quatre mois après la clôture)", null, "AUDCIF");
    // échéances passées dont le logiciel ne peut pas savoir si elles sont faites (acomptes, patente) : gardées 45 jours, puis retirées
    const limite = E.addDays(auj, -45), horizon = E.addDays(auj, 400);
    return out.filter(e => e.date <= horizon && !(e.etat === "Passée" && e.date < limite)).sort((a, b) => a.date.localeCompare(b.date)); };

  // ---------- entreprise : Paramètres › Cabinet comptable ----------
  P.cab = { async render(host) { const D = d(); const proprio = ["Propriétaire", "Administrateur"].includes(A.role());
    host.innerHTML = A.entete("Cabinet comptable", "Confiez votre dossier à votre expert-comptable : il tient, révise et clôture vos comptes ; il ne vend ni n'achète à votre place", "") + `<div id="cabz"><p class="mut">Chargement…</p></div>`;
    const z = host.querySelector("#cabz"); if (!CAB.disponible()) { z.innerHTML = `<p class="banner info">Connectez-vous à votre compte en ligne et partagez ce dossier (Paramètres › Synchronisation) pour le confier à un cabinet.</p>`; return; }
    let st = null; try { st = await CAB.rpc("nexa_dossier_cabinet", { p_dossier: D.id }); } catch (e) { st = null; }
    const mes = await CAB.mes(true); const actif = st && ["Proposé", "Actif"].includes(st.statut);
    z.innerHTML = `<div class="g2e"><div class="card"><div class="ch">Votre cabinet</div>
      ${actif ? `<dl><dt>Cabinet</dt><dd><b>${U.esc(st.cabinet)}</b> (${U.esc(st.code)})</dd><dt>État</dt><dd>${U.pill(st.statut === "Actif" ? "Actif" : "En attente")} ${st.statut === "Proposé" ? "en attente d'acceptation par le cabinet" : "accès en cours depuis le " + U.d(String(st.accepte_le || "").slice(0, 10))}</dd>
        <dt>Contact</dt><dd>${U.esc([st.email, st.telephone].filter(Boolean).join(" · ") || "—")}</dd><dt>Équipe sur votre dossier</dt><dd>${(st.equipe || []).map(m => U.esc((m.nom || m.email) + " (" + m.role + ")")).join("<br>") || "—"}</dd></dl>
        <p class="mut sm">Le cabinet a le rôle « Expert-comptable » : comptabilité, fiscalité, paie, clôture et révision. Il ne peut ni vendre, ni acheter, ni encaisser, ni toucher au stock, ni gérer vos utilisateurs.</p>
        ${proprio ? `<div class="tbtns left">${U.btn("Retirer l'accès du cabinet", "dan", "retirer")}</div>` : ""}`
      : `<p>${st && st.statut === "Retiré" ? "Accès retiré au cabinet " + U.esc(st.cabinet) + "." : st && st.statut === "Refusé" ? "Le cabinet " + U.esc(st.cabinet) + " a refusé le dossier." : "Aucun cabinet n'a accès à ce dossier."}</p>
        ${proprio ? `<div class="fg"><div class="f half"><label>Code du cabinet (donné par votre expert)</label><input name="code" placeholder="CAB-XXXXXX" autocomplete="off"></div><div class="f full"><label>Message au cabinet</label><input name="msg" placeholder="ex. Tenue mensuelle et clôture 2026"></div></div><div class="tbtns left">${U.btn("Confier mon dossier", "pri", "confier")}</div>` : `<p class="mut">Seul le propriétaire ou un administrateur confie le dossier à un cabinet.</p>`}`}</div>
      <div class="card"><div class="ch">Vous êtes un cabinet comptable ?</div>${mes.length ? `<p>Vous êtes membre de : ${mes.map(c => `<b>${U.esc(c.nom)}</b> (${U.esc(c.code)}, ${U.esc(c.role)})`).join(", ")}.</p><p class="mut sm">Donnez votre code à vos clients. Votre portefeuille est dans le menu « Cabinet ».</p><div class="tbtns left"><a class="b sec" href="#/cpf">Ouvrir le portefeuille</a></div>` : ""}
        <p class="mut sm">Créez l'espace de votre cabinet : vous en êtes l'associé, vous ajoutez votre équipe, et vos clients vous confient leur dossier avec votre code.</p>
        <div class="fg"><div class="f half"><label>Nom du cabinet</label><input name="cnom"></div><div class="f half"><label>E-mail de contact</label><input name="cemail" type="email"></div><div class="f half"><label>Téléphone</label><input name="ctel"></div><div class="f half"><label>IFU</label><input name="cifu"></div>
        <div class="f full"><label class="chk"><input type="checkbox" name="cdos"> Ce dossier est la comptabilité du cabinet (les honoraires y seront facturés)</label></div></div><div class="tbtns left">${U.btn("Créer l'espace du cabinet", "sec", "creer")}</div></div></div>`;
    z.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const q = n => (z.querySelector(`[name=${n}]`) || {});
      if (a === "confier") { const code = String(q("code").value || "").trim(); if (!/^CAB-[A-Z0-9]{6}$/i.test(code)) throw new Error("Code de cabinet invalide (forme CAB-XXXXXX)."); const r = await CAB.rpc("nexa_dossier_confier", { p_dossier: D.id, p_code: code, p_message: q("msg").value || "" }); U.toast("Dossier confié au cabinet « " + r.cabinet + " » : il doit accepter."); return A.route(); }
      if (a === "retirer") { if (!(await U.confirm("Retirer l'accès du cabinet « " + st.cabinet + " » ? Il ne pourra plus ouvrir ce dossier.", "Retirer l'accès", true))) return; await CAB.rpc("nexa_dossier_retirer_cabinet", { p_dossier: D.id }); U.toast("Accès du cabinet retiré."); return A.route(); }
      if (a === "creer") { if (!String(q("cnom").value || "").trim()) throw new Error("Indiquez le nom du cabinet."); const r = await CAB.rpc("nexa_cabinet_creer", { p_nom: q("cnom").value, p_email: q("cemail").value, p_telephone: q("ctel").value, p_ifu: q("cifu").value, p_adresse: D.adresse || "", p_dossier: q("cdos").checked ? D.id : null });
        await CAB.mes(true); U.toast("Espace du cabinet créé : votre code est " + r.code + "."); location.hash = "#/cpf"; } }); } };

  // ---------- cabinet : Portefeuille ----------
  const ouvrirDossier = async x => { if (S.app.dossiers[x.dossier]) return A.ouvrirDossier(x.dossier); if (window.CABINET_SIMU) throw new Error("Dossier non disponible sur ce poste."); await SYNC.telecharger({ id: x.dossier, nom: x.nom, pays: x.pays, ref: x.ref }); };
  const alertes = (x, auj = E.today()) => { const r = x.resume || {}; const L = [];
    if (x.statut === "Proposé") L.push("à accepter"); if (r.brouillons) L.push(r.brouillons + " brouillon(s)"); if (r.factNonCompta) L.push(r.factNonCompta + " facture(s) à comptabiliser");
    const ret = CAB.echeances(r, auj).filter(e => e.etat === "En retard").length; if (ret) L.push(ret + " échéance(s) en retard"); if (r.revision && r.revision.reponses) L.push(r.revision.reponses + " réponse(s) du client"); return L; };
  P.cpf = { async render(host) { if (!CAB.disponible()) return hors(host); await CAB.mes(); const c = CAB.courant(); if (!c) { host.innerHTML = A.entete("Portefeuille", "", "") + `<p class="banner info">Créez l'espace de votre cabinet dans Paramètres › Cabinet comptable.</p>`; return; }
    host.innerHTML = A.entete("Portefeuille de " + c.nom, "Code du cabinet à donner à vos clients : <b>" + U.esc(c.code) + "</b> · votre rôle : " + U.esc(c.role), choixCabinet()) + `<div id="cpz"><p class="mut">Chargement…</p></div>`; brancherChoix(host);
    const z = host.querySelector("#cpz"); const L = await CAB.rpc("nexa_cabinet_dossiers", { p_cabinet: c.id }); const auj = E.today();
    const act = L.filter(x => x.statut === "Actif"), prop = L.filter(x => x.statut === "Proposé"); const retards = act.reduce((t, x) => t + CAB.echeances(x.resume, auj).filter(e => e.etat === "En retard").length, 0);
    const enClo = act.filter(x => x.resume && x.resume.cloture && x.resume.cloture.faites > 0 && x.resume.cloture.faites < x.resume.cloture.total).length;
    z.innerHTML = `<div class="kpis"><div class="card kpi"><small>Dossiers actifs</small><b>${act.length}</b><span>${prop.length} à accepter</span></div><div class="card kpi"><small>Échéances en retard</small><b class="${retards ? "neg" : ""}">${retards}</b><span>tous dossiers</span></div>
      <div class="card kpi"><small>Clôtures en cours</small><b>${enClo}</b><span>assistant de clôture commencé</span></div><div class="card kpi"><small>Questions ouvertes</small><b>${act.reduce((t, x) => t + ((x.resume || {}).revision || {}).ouvertes || 0, 0)}</b><span>révision</span></div></div>
      <div class="tbtns left">${U.btn("Ouvrir le dossier", "pri", "ouvrir")}${c.role === "Associé" ? U.btn("Accepter", "sec", "accepter") + U.btn("Refuser", "sec", "refuser") : ""}${["Associé", "Chef de mission"].includes(c.role) ? U.btn("Affecter l'équipe", "sec", "affecter") : ""}${c.role === "Associé" ? U.btn("Mettre fin à la mission", "dan", "quitter") : ""}${U.btn("Actualiser", "ghost", "maj")}</div><div id="cpt"></div>`;
    const rows = L.map(x => { const r = x.resume || {}; return { id: x.dossier, nom: x.nom, statut: x.statut, equipe: (x.equipe || []).join(", "), maj: x.resume_le ? new Date(x.resume_le).toLocaleDateString("fr-FR") : "", ca: r.ca, resultat: r.resultat, clo: r.cloture ? r.cloture.faites + "/" + r.cloture.total : "", al: alertes(x, auj).join(" · "), x }; });
    const T = U.table(z.querySelector("#cpt"), { titre: "portefeuille", searchPh: "Rechercher un dossier client…", rows, sort: 1, dir: 1, onOpen: id => A.action(() => ouvrirDossier(L.find(x => x.dossier === id))),
      chips: [{ t: "Tous" }, { t: "À accepter", f: r => r.statut === "Proposé" }, { t: "Avec alertes", f: r => !!r.al }, { t: "Clôture en cours", f: r => r.clo && !r.clo.startsWith("0/") }],
      cols: [{ k: "nom", t: "Dossier client" }, { k: "statut", t: "État", f: r => U.pill(r.statut === "Actif" ? "Actif" : "À valider") }, { k: "equipe", t: "Équipe" }, { k: "maj", t: "Mis à jour" }, { k: "ca", t: "CA de l'exercice", al: "r", f: r => r.ca == null ? "" : U.m(r.ca) }, { k: "resultat", t: "Résultat", al: "r", f: r => r.resultat == null ? "" : U.m(r.resultat) }, { k: "clo", t: "Clôture", al: "c" }, { k: "al", t: "Alertes", f: r => r.al ? `<span class="neg">${U.esc(r.al)}</span>` : "" }] });
    z.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (a === "maj") return A.route(); const id = T.one(); if (!id) throw new Error("Sélectionnez un dossier."); const x = L.find(y => y.dossier === id);
      if (a === "ouvrir") { if (x.statut !== "Actif") throw new Error("Acceptez d'abord le dossier."); return ouvrirDossier(x); }
      if (a === "accepter" || a === "refuser") { await CAB.rpc("nexa_cabinet_repondre", { p_cabinet: c.id, p_dossier: id, p_accepte: a === "accepter" }); U.toast(a === "accepter" ? "Dossier « " + x.nom + " » accepté : il est dans votre portefeuille." : "Dossier refusé."); return A.route(); }
      if (a === "quitter") { if (!(await U.confirm("Mettre fin à la mission sur « " + x.nom + " » ? Le cabinet n'aura plus accès au dossier.", "Mettre fin", true))) return; await CAB.rpc("nexa_cabinet_quitter", { p_cabinet: c.id, p_dossier: id }); return A.route(); }
      if (a === "affecter") { const M = (await CAB.rpc("nexa_cabinet_membres", { p_cabinet: c.id })).filter(m => m.actif && m.role !== "Associé");
        const v = await U.modal({ title: "Équipe sur « " + x.nom + " »", sub: "Les associés voient tous les dossiers ; cochez les chefs de mission et collaborateurs du dossier.", w: 520, html: M.length ? M.map(m => `<label class="chk"><input type="checkbox" data-em="${U.esc(m.email)}" ${(x.equipe || []).includes(m.email) ? "checked" : ""}> ${U.esc((m.nom || m.email) + " · " + m.role)}</label>`).join("<br>") : `<p class="mut">Ajoutez d'abord des membres (Cabinet › Équipe).</p>`, ok: "Enregistrer",
          onSave: (vals, act, md) => ({ emails: [...md.querySelectorAll("[data-em]:checked")].map(i => i.dataset.em) }) }); if (!v) return;
        await CAB.rpc("nexa_cabinet_affecter", { p_cabinet: c.id, p_dossier: id, p_emails: v.emails }); U.toast("Équipe du dossier enregistrée."); return A.route(); } }); } };

  // ---------- cabinet : Échéancier ----------
  P.cec = { async render(host) { if (!CAB.disponible()) return hors(host); await CAB.mes(); const c = CAB.courant(); if (!c) return P.cpf.render(host);
    host.innerHTML = A.entete("Échéancier fiscal des clients", "Obligations des dossiers actifs selon le CGI du Bénin 2026 · TVA d'après les déclarations déposées dans chaque dossier", choixCabinet()) + `<div id="cez"><p class="mut">Chargement…</p></div>`; brancherChoix(host);
    const L = (await CAB.rpc("nexa_cabinet_dossiers", { p_cabinet: c.id })).filter(x => x.statut === "Actif"); const auj = E.today();
    const rows = []; L.forEach(x => CAB.echeances(x.resume, auj).forEach((e, k) => rows.push({ id: x.dossier + ":" + k, nom: x.nom, ...e })));
    const z = host.querySelector("#cez"); const fm = E.addDays(auj, 31);
    z.innerHTML = `<div class="kpis"><div class="card kpi"><small>En retard</small><b class="neg">${rows.filter(r => r.etat === "En retard").length}</b><span>à régulariser</span></div><div class="card kpi"><small>Dans les 30 jours</small><b>${rows.filter(r => r.etat === "À venir" && r.date <= fm).length}</b><span>à préparer</span></div><div class="card kpi"><small>Dossiers suivis</small><b>${L.length}</b><span>actifs</span></div></div><div id="cet"></div>`;
    U.table(z.querySelector("#cet"), { titre: "échéancier fiscal", searchPh: "Rechercher un client ou un impôt…", rows, sort: 0, dir: 1,
      chips: [{ t: "À traiter", f: r => r.etat === "En retard" || (r.etat === "À venir" && r.date <= fm) }, { t: "En retard", f: r => r.etat === "En retard" }, { t: "À venir", f: r => r.etat === "À venir" }, { t: "Toutes" }],
      cols: [{ k: "date", t: "Échéance", f: r => U.d(r.date) }, { k: "nom", t: "Client" }, { k: "impot", t: "Impôt" }, { k: "lib", t: "Obligation" }, { k: "ref", t: "Référence" }, { k: "etat", t: "État", al: "c", f: r => `<span class="pill ${r.etat === "Faite" ? "pg" : r.etat === "En retard" ? "pr" : r.etat === "Passée" ? "pn" : "po"}">${U.esc(r.etat === "Passée" ? "À vérifier" : r.etat)}</span>` }] }); } };

  // ---------- cabinet : Missions et honoraires ----------
  const lettreMission = (c, x, m) => `<p style="text-align:right">${U.d(E.today())}</p><h2>Lettre de mission</h2><p><b>${U.esc(c.nom)}</b>${c.ifu ? " · IFU " + U.esc(c.ifu) : ""}${c.adresse ? "<br>" + U.esc(c.adresse) : ""}</p><p>À l'attention de la direction de <b>${U.esc(x.nom)}</b></p>
    <p><b>Objet : ${U.esc(m.intitule)}</b></p><p>Madame, Monsieur,</p><p>Nous vous remercions de la confiance que vous nous témoignez. La présente lettre précise la nature et l'étendue de notre mission, ainsi que nos responsabilités respectives.</p>
    <h3>1. Nature de la mission</h3><p>${U.esc(m.type)} : ${U.esc(m.intitule)}, pour la période du ${m.debut ? U.d(m.debut) : "…"} au ${m.fin ? U.d(m.fin) : "…"}, selon le Système comptable OHADA (SYSCOHADA révisé) et le Code général des impôts en vigueur.</p>
    <h3>2. Vos engagements</h3><p>Vous nous transmettez en temps utile les pièces justificatives et informations nécessaires, et vous restez responsable de la tenue de vos opérations (ventes, achats, encaissements). Vous nous informez de tout fait important.</p>
    <h3>3. Nos engagements</h3><p>Nous exerçons la mission avec diligence, dans le respect des normes professionnelles et du secret professionnel. Nous vous signalons les anomalies relevées et les questions à traiter.</p>
    <h3>4. Honoraires</h3><p>Nos honoraires sont fixés à <b>${U.m(m.honoraires)} HT</b> ${({ Mensuelle: "par mois", Trimestrielle: "par trimestre", Annuelle: "par an", Forfait: "au forfait" })[m.periodicite] || ""}, hors débours, majorés de la TVA au taux en vigueur.</p>
    <h3>5. Durée</h3><p>La mission est conclue pour la période indiquée et se renouvelle par accord écrit. Chaque partie peut y mettre fin par écrit avec un préavis raisonnable.</p>
    <p>Nous vous prions de nous retourner un exemplaire signé de cette lettre.</p><div class="grid2" style="margin-top:30px"><div class="box">Pour ${U.esc(c.nom)}<br><br>Signature</div><div class="box">Pour ${U.esc(x.nom)}, « Bon pour accord »<br><br>Signature et cachet</div></div>`;
  P.cmi = { async render(host) { if (!CAB.disponible()) return hors(host); await CAB.mes(); const c = CAB.courant(); if (!c) return P.cpf.render(host);
    host.innerHTML = A.entete("Missions et honoraires", "Lettres de mission, honoraires et facturation · le temps passé est cumulé sur chaque mission", choixCabinet()) + `<div id="cmz"><p class="mut">Chargement…</p></div>`; brancherChoix(host);
    const [L, Ds] = await Promise.all([CAB.rpc("nexa_cabinet_missions", { p_cabinet: c.id }), CAB.rpc("nexa_cabinet_dossiers", { p_cabinet: c.id })]); const act = Ds.filter(x => x.statut === "Actif"); const gere = ["Associé", "Chef de mission"].includes(c.role);
    const z = host.querySelector("#cmz"); const mens = m => E.num(m.honoraires) * ({ Mensuelle: 12, Trimestrielle: 4, Annuelle: 1, Forfait: 1 }[m.periodicite] || 1);
    z.innerHTML = `<div class="kpis"><div class="card kpi"><small>Missions en cours</small><b>${L.filter(m => ["Signée", "Envoyée"].includes(m.statut)).length}</b><span>${L.length} au total</span></div><div class="card kpi"><small>Honoraires annuels HT</small><b>${U.m(L.filter(m => m.statut === "Signée").reduce((t, m) => t + mens(m), 0))}</b><span>missions signées</span></div><div class="card kpi"><small>Temps passé</small><b>${hm(L.reduce((t, m) => t + E.num(m.minutes), 0))}</b><span>sur les missions</span></div></div>
      <div class="tbtns left">${gere ? U.btn("+ Nouvelle mission", "pri", "new") + U.btn("Modifier", "sec", "edit") : ""}${U.btn("Imprimer la lettre de mission", "sec", "lettre")}${gere ? U.btn("Facturer les honoraires", "sec", "facturer") : ""}</div><div id="cmt"></div>`;
    const T = U.table(z.querySelector("#cmt"), { titre: "missions", searchPh: "Rechercher une mission ou un client…", rows: L.map(m => ({ ...m, client: m.nom, h: hm(E.num(m.minutes)) })), sort: 1, dir: 1,
      cols: [{ k: "intitule", t: "Mission" }, { k: "client", t: "Client" }, { k: "type", t: "Type" }, { k: "periodicite", t: "Périodicité" }, { k: "honoraires", t: "Honoraires HT", al: "r", f: r => U.m(r.honoraires) }, { k: "h", t: "Temps passé", al: "r" }, { k: "responsable", t: "Responsable" }, { k: "statut", t: "État", al: "c", f: r => U.pill(r.statut === "Signée" ? "Validé" : r.statut === "Brouillon" ? "Brouillon" : r.statut === "Envoyée" ? "Envoyé" : "Fermée") + " " + U.esc(r.statut) }] });
    const form = async (m = {}) => { const v = await U.modal({ title: m.id ? "Mission : " + m.intitule : "Nouvelle mission", w: 720, fields: [
        { k: "dossier", l: "Client", t: "sel", o: act.map(x => ({ v: x.dossier, t: x.nom })), v: m.dossier_id || "", req: 1, w: "half" }, { k: "intitule", l: "Intitulé", v: m.intitule || "Tenue, révision et clôture " + E.today().slice(0, 4), req: 1, w: "half" },
        { k: "type", l: "Type de mission", t: "sel", o: ["Tenue et révision", "Révision et clôture", "Établissement des comptes annuels", "Déclarations fiscales", "Paie et déclarations sociales", "Audit et commissariat aux comptes", "Conseil"].map(x => ({ v: x, t: x })), v: m.type || "Tenue et révision", w: "half" },
        { k: "periodicite", l: "Honoraires", t: "sel", o: ["Mensuelle", "Trimestrielle", "Annuelle", "Forfait"].map(x => ({ v: x, t: x })), v: m.periodicite || "Mensuelle", w: "q" }, { k: "honoraires", l: "Montant HT", t: "num", v: m.honoraires || "", req: 1, w: "q" },
        { k: "debut", l: "Début", t: "date", v: m.debut || E.today().slice(0, 4) + "-01-01", w: "q" }, { k: "fin", l: "Fin", t: "date", v: m.fin || E.today().slice(0, 4) + "-12-31", w: "q" },
        { k: "statut", l: "État", t: "sel", o: ["Brouillon", "Envoyée", "Signée", "Terminée", "Résiliée"].map(x => ({ v: x, t: x })), v: m.statut || "Brouillon", w: "q" }, { k: "signee_le", l: "Signée le", t: "date", v: m.signee_le || "", w: "q" }, { k: "responsable", l: "Responsable (e-mail)", v: m.responsable || "", w: "half" }], ok: "Enregistrer" });
      if (!v) return; const x = act.find(y => y.dossier === v.dossier); const mis = { ...v, id: m.id || "", lettre: lettreMission(c, x, v) };
      await CAB.rpc("nexa_cabinet_mission", { p_cabinet: c.id, p_mission: mis }); U.toast("Mission enregistrée."); A.route(); };
    z.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (a === "new") return form(); const id = T.one(); if (!id) throw new Error("Sélectionnez une mission."); const m = L.find(x => x.id === id);
      if (a === "edit") return form(m);
      if (a === "lettre") return U.imprimer("Lettre de mission · " + m.nom, m.lettre || lettreMission(c, { nom: m.nom }, m));
      if (a === "facturer") { const D = d(); if (!c.dossier || D.id !== c.dossier) throw new Error("Les honoraires se facturent dans le dossier comptable du cabinet : ouvrez-le" + (c.dossier && S.app.dossiers[c.dossier] ? " (« " + S.app.dossiers[c.dossier].nom + " »)" : "") + ", puis revenez ici.");
        if (m.statut !== "Signée") throw new Error("Facturez une mission signée.");
        const v = await U.modal({ title: "Facturer les honoraires · " + m.nom, w: 520, fields: [{ k: "periode", l: "Période facturée", v: new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" }), w: "half" }, { k: "montant", l: "Montant HT", t: "num", v: m.honoraires, w: "q" }, { k: "date", l: "Date", t: "date", v: E.today(), w: "q" }], ok: "Créer la facture" }); if (!v) return;
        let t = Object.values(D.tiers || {}).find(x => x && !x._del && x.nom === m.nom && /^41/.test(String(x.compte || "")));
        if (!t) { const id2 = "C-" + String(m.nom).toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 10) + "-" + Date.now().toString(36).slice(-3).toUpperCase(); METIER.tiers(id2, m.nom, { type: "Client" }); t = S.cur.tiers[id2]; if (!t) throw new Error("Création du client impossible."); }
        const f = S.put("factures", { type: "V", nature: "FAC", num: P.facNumero("V", "FAC"), date: v.date, echeance: E.addDays(v.date, 30), tiers: t.id, objet: "Honoraires · " + m.intitule, tvaDef: E.tvaDefaut(D), aib: 0,
          lignes: [{ article: "", des: "Honoraires " + m.type.toLowerCase() + " · " + v.periode, qte: 1, pu: E.num(v.montant), remise: 0, tva: "", compte: E.compte(D, "7061") ? "7061" : E.compte(D, "706") ? "706" : "" }], statut: "Validée", mission: m.id });
        U.toast("Facture " + f.num + " créée pour " + m.nom + " : comptabilisez-la et envoyez-la depuis Ventes › Factures de vente."); } }); } };

  // ---------- cabinet : Temps passés ----------
  P.ctp = { async render(host) { if (!CAB.disponible()) return hors(host); await CAB.mes(); const c = CAB.courant(); if (!c) return P.cpf.render(host);
    const du = P._ctpDu || E.today().slice(0, 7) + "-01", au = P._ctpAu || E.today();
    host.innerHTML = A.entete("Temps passés", "Saisie du temps par dossier et par mission · base du suivi de rentabilité et de la facturation", choixCabinet()) + `<div id="ctz"><p class="mut">Chargement…</p></div>`; brancherChoix(host);
    const [L, Ds, Ms] = await Promise.all([CAB.rpc("nexa_cabinet_temps", { p_cabinet: c.id, p_du: du, p_au: au }), CAB.rpc("nexa_cabinet_dossiers", { p_cabinet: c.id }), CAB.rpc("nexa_cabinet_missions", { p_cabinet: c.id })]);
    const act = Ds.filter(x => x.statut === "Actif"); const z = host.querySelector("#ctz"); const tot = L.reduce((t, x) => t + x.minutes, 0), fac = L.filter(x => x.facturable).reduce((t, x) => t + x.minutes, 0);
    const parDos = {}; L.forEach(x => parDos[x.nom] = (parDos[x.nom] || 0) + x.minutes);
    z.innerHTML = `<div class="card"><div class="ch">Saisir du temps</div><div class="fg"><div class="f half"><label>Dossier</label><select name="tdos">${act.map(x => `<option value="${U.esc(x.dossier)}">${U.esc(x.nom)}</option>`).join("")}</select></div><div class="f half"><label>Mission</label><select name="tmis"><option value="">—</option>${Ms.map(m => `<option value="${U.esc(m.id)}" data-d="${U.esc(m.dossier_id)}">${U.esc(m.nom + " · " + m.intitule)}</option>`).join("")}</select></div>
      <div class="f q"><label>Date</label><input type="date" name="tdate" value="${E.today()}"></div><div class="f q"><label>Durée (h:mm)</label><input name="tduree" placeholder="1:30"></div><div class="f half"><label>Tâche</label><input name="ttache" placeholder="ex. Révision des comptes de tiers"></div><div class="f full"><label class="chk"><input type="checkbox" name="tfac" checked> Facturable</label></div></div>
      <div class="tbtns left">${U.btn("Enregistrer le temps", "pri", "saisir")}</div></div>
      <div class="kpis"><div class="card kpi"><small>Temps de la période</small><b>${hm(tot)}</b><span>${U.d(du)} – ${U.d(au)}</span></div><div class="card kpi"><small>Facturable</small><b>${hm(fac)}</b><span>${tot ? Math.round(fac * 100 / tot) : 0} %</span></div><div class="card kpi"><small>Par dossier</small><b>${Object.keys(parDos).length}</b><span>${Object.entries(parDos).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, m]) => U.esc(n) + " " + hm(m)).join(" · ")}</span></div></div>
      <div class="fg"><div class="f q"><label>Du</label><input type="date" name="pdu" value="${du}"></div><div class="f q"><label>Au</label><input type="date" name="pau" value="${au}"></div></div><div class="tbtns left">${U.btn("Supprimer la saisie", "dan", "suppr")}</div><div id="ctt"></div>`;
    const T = U.table(z.querySelector("#ctt"), { titre: "temps passés", searchPh: "Rechercher un dossier, une tâche, un membre…", rows: L.map(x => ({ ...x, d: hm(x.minutes), f: x.facturable ? "oui" : "non" })), sort: 0, dir: -1,
      cols: [{ k: "date", t: "Date", f: r => U.d(r.date) }, { k: "nom", t: "Dossier" }, { k: "email", t: "Membre" }, { k: "tache", t: "Tâche" }, { k: "d", t: "Durée", al: "r" }, { k: "f", t: "Facturable", al: "c" }] });
    z.querySelectorAll("[name=pdu],[name=pau]").forEach(i => i.onchange = () => { P._ctpDu = z.querySelector("[name=pdu]").value; P._ctpAu = z.querySelector("[name=pau]").value; A.route(); });
    z.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const q = n => z.querySelector(`[name=${n}]`);
      if (a === "saisir") { const m = String(q("tduree").value || "").trim().match(/^(\d{1,2})(?:[:h](\d{1,2}))?$/); if (!m) throw new Error("Durée invalide : écrivez par exemple 1:30 ou 2h."); const min = (+m[1]) * 60 + (+(m[2] || 0)); if (!q("tdos").value) throw new Error("Choisissez le dossier.");
        await CAB.rpc("nexa_cabinet_temps_saisir", { p_cabinet: c.id, p_temps: { dossier: q("tdos").value, mission: q("tmis").value || "", date: q("tdate").value, minutes: min, tache: q("ttache").value, facturable: q("tfac").checked } }); U.toast(hm(min) + " enregistrées."); return A.route(); }
      if (a === "suppr") { const id = T.one(); if (!id) throw new Error("Sélectionnez une saisie."); await CAB.rpc("nexa_cabinet_temps_supprimer", { p_cabinet: c.id, p_id: id }); return A.route(); } }); } };

  // ---------- cabinet : Équipe ----------
  P.ceq = { async render(host) { if (!CAB.disponible()) return hors(host); await CAB.mes(); const c = CAB.courant(); if (!c) return P.cpf.render(host);
    host.innerHTML = A.entete("Équipe du cabinet", "Associés (tous les dossiers), chefs de mission et collaborateurs (dossiers affectés dans le portefeuille)", choixCabinet()) + `<div id="cqz"><p class="mut">Chargement…</p></div>`; brancherChoix(host);
    const M = await CAB.rpc("nexa_cabinet_membres", { p_cabinet: c.id }); const z = host.querySelector("#cqz"); const asso = c.role === "Associé";
    z.innerHTML = `${asso ? `<div class="tbtns left">${U.btn("+ Ajouter un membre", "pri", "new")}${U.btn("Modifier", "sec", "edit")}</div>` : ""}<div id="cqt"></div><p class="mut sm">Un nouveau membre se connecte à NexaCompta avec son adresse e-mail : les dossiers qui lui sont affectés apparaissent dans sa liste de dossiers.</p>`;
    const T = U.table(z.querySelector("#cqt"), { titre: "équipe du cabinet", rows: M.map(m => ({ id: m.email, ...m, nb: m.role === "Associé" ? "tous" : (m.dossiers || []).length })), sort: 0, dir: 1,
      cols: [{ k: "nom", t: "Nom" }, { k: "email", t: "E-mail" }, { k: "role", t: "Rôle" }, { k: "nb", t: "Dossiers", al: "r" }, { k: "actif", t: "État", al: "c", f: r => U.pill(r.actif ? "Actif" : "Inactif") }] });
    z.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const m = a === "edit" ? M.find(x => x.email === T.one()) : {}; if (a === "edit" && !m) throw new Error("Sélectionnez un membre.");
      const v = await U.modal({ title: a === "edit" ? "Modifier " + (m.nom || m.email) : "Ajouter un membre", w: 520, fields: [{ k: "email", l: "E-mail", v: m.email || "", req: 1, w: "half", ro: a === "edit" }, { k: "nom", l: "Nom", v: m.nom || "", w: "half" },
        { k: "role", l: "Rôle", t: "sel", o: ["Associé", "Chef de mission", "Collaborateur"].map(x => ({ v: x, t: x })), v: m.role || "Collaborateur", w: "half" }, { k: "actif", l: "Actif", t: "chk", v: m.actif !== false, w: "half" }], ok: "Enregistrer" }); if (!v) return;
      await CAB.rpc("nexa_cabinet_membre", { p_cabinet: c.id, p_email: v.email || m.email, p_nom: v.nom, p_role: v.role, p_actif: !!v.actif }); U.toast("Équipe mise à jour."); A.route(); }); } };

  // ---------- entreprise et cabinet : Révision et questions (collection « revision » du dossier) ----------
  const cote = () => A.role() === "Expert-comptable" ? "cabinet" : "entreprise";
  const auteur = () => (window.COMMERCE && COMMERCE.utilisateur && COMMERCE.utilisateur()) || ((S.session || {}).email) || A.role();
  P.rev = { render(host) { const D = d(); const L = Object.values(D.revision || {}).filter(x => x && !x._del); const moi = cote();
    host.innerHTML = A.entete("Révision et questions", "Questions de l'expert-comptable, demandes de pièces, points de révision et réponses de l'entreprise · gardés dans le dossier", "") +
      `<div class="kpis"><div class="card kpi"><small>Ouvertes</small><b>${L.filter(x => x.statut === "Ouverte").length}</b><span>en attente de réponse</span></div><div class="card kpi"><small>Répondues</small><b>${L.filter(x => x.statut === "Répondue").length}</b><span>à relire</span></div><div class="card kpi"><small>Closes</small><b>${L.filter(x => x.statut === "Close").length}</b><span>traitées</span></div></div>
      ${A.lectureSeule() && moi !== "cabinet" ? "" : `<div class="tbtns left">${U.btn(moi === "cabinet" ? "+ Question ou demande au client" : "+ Question au cabinet", "pri", "new")}${U.btn("Répondre", "sec", "rep")}${U.btn("Clore", "sec", "close")}</div>`}<div id="rvt"></div>`;
    const T = U.table(host.querySelector("#rvt"), { titre: "révision", searchPh: "Rechercher une question, un compte, une pièce…", rows: L.map(x => ({ ...x, cib: x.cible && x.cible.ref ? (x.cible.type === "compte" ? "Compte " : x.cible.type === "piece" ? "Pièce " : "") + x.cible.ref : "Général", de: x.cote === "cabinet" ? "Cabinet" : "Entreprise", nr: (x.reponses || []).length, der: (x.reponses || []).slice(-1)[0] ? (x.reponses.slice(-1)[0].texte || "") : "" })), sort: 0, dir: -1,
      onOpen: id => A.action(() => fiche(L.find(x => x.id === id))),
      chips: [{ t: "À traiter", f: r => r.statut !== "Close" }, { t: "Pour moi", f: r => r.statut === "Ouverte" && r.cote !== moi }, { t: "Toutes" }],
      cols: [{ k: "le", t: "Le", f: r => new Date(r.le).toLocaleDateString("fr-FR") }, { k: "type", t: "Type" }, { k: "de", t: "De" }, { k: "cib", t: "Objet" }, { k: "texte", t: "Question", f: r => U.esc(String(r.texte || "").slice(0, 90)) }, { k: "der", t: "Dernière réponse", f: r => U.esc(String(r.der || "").slice(0, 70)) }, { k: "statut", t: "État", al: "c", f: r => U.pill(r.statut === "Close" ? "Fermée" : r.statut === "Répondue" ? "Envoyé" : "En attente") + " " + U.esc(r.statut) }] });
    const fiche = x => U.alert((x.type || "Question") + " · " + x.statut, `<p><b>${x.cote === "cabinet" ? "Cabinet" : "Entreprise"}</b> · ${U.esc(x.auteur || "")} · ${new Date(x.le).toLocaleString("fr-FR")}</p><p>${U.esc(x.texte)}</p>${(x.reponses || []).map(r => `<p class="${r.cote === "cabinet" ? "box" : "mut"}"><b>${r.cote === "cabinet" ? "Cabinet" : "Entreprise"}</b> · ${U.esc(r.auteur || "")} · ${new Date(r.le).toLocaleString("fr-FR")}<br>${U.esc(r.texte)}</p>`).join("")}`);
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { const v = await U.modal({ title: moi === "cabinet" ? "Question ou demande au client" : "Question au cabinet", w: 620, fields: [{ k: "type", l: "Type", t: "sel", o: (moi === "cabinet" ? ["Question", "Demande de pièce", "Point de révision", "Remarque"] : ["Question", "Information"]).map(t => ({ v: t, t })), w: "half" },
          { k: "ct", l: "Objet", t: "sel", o: [{ v: "general", t: "Général" }, { v: "compte", t: "Un compte" }, { v: "piece", t: "Une pièce (n°)" }], w: "q" }, { k: "ref", l: "Compte ou n° de pièce", ph: "ex. 471 ou OD-000012", w: "q" }, { k: "texte", l: "Texte", t: "area", req: 1, w: "full" }], ok: "Envoyer" }); if (!v) return;
        S.put("revision", { type: v.type, cible: { type: v.ct, ref: String(v.ref || "").trim() }, texte: v.texte, cote: moi, auteur: auteur(), le: Date.now(), statut: "Ouverte", reponses: [] }); U.toast("Envoyé : visible dans le dossier par " + (moi === "cabinet" ? "l'entreprise." : "le cabinet.")); return A.route(); }
      const id = T.one(); if (!id) throw new Error("Sélectionnez une ligne."); const x = D.revision[id];
      if (a === "rep") { const v = await U.modal({ title: "Répondre", sub: String(x.texte || "").slice(0, 160), w: 560, fields: [{ k: "texte", l: "Réponse", t: "area", req: 1, w: "full" }], ok: "Envoyer" }); if (!v) return;
        S.put("revision", { ...x, reponses: [...(x.reponses || []), { texte: v.texte, cote: moi, auteur: auteur(), le: Date.now() }], statut: moi === x.cote ? x.statut : "Répondue" }); return A.route(); }
      if (a === "close") { S.put("revision", { ...x, statut: "Close", closLe: Date.now(), closPar: auteur() }); return A.route(); } }); } };
})();

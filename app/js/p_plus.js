/* NexaCompta — opérations mensuelles, corbeille, guide de démarrage, assistance. */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES;
  const d = () => S.cur;
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const libMois = m => MOIS[+m.slice(5, 7) - 1] + " " + m.slice(0, 4);
  const moisPlus = (m, n) => { const t = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return Math.floor(t / 12) + "-" + String(t % 12 + 1).padStart(2, "0"); };

  // ================= OPÉRATIONS MENSUELLES (loyer, abonnements, factures régulières) =================
  // Chaque mois, l'application prépare l'écriture ou la facture en BROUILLON ; l'utilisateur la contrôle et la valide.
  // L'identifiant est déduit du modèle et du mois : deux appareils qui la préparent en même temps créent la même pièce, jamais deux.
  const R = window.RECUR = {};
  R.liste = D => (D.recurrences || []).filter(r => r && !r._del);
  R.date = (r, m) => m + "-" + String(Math.min(r.jour, new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate())).padStart(2, "0");
  R.id = (r, m) => "rep_" + r.id + "_" + m;
  R.col = r => r.type === "facture" ? "factures" : "pieces";
  // mois à préparer : dus à ce jour, dans l'exercice ouvert et hors période verrouillée, jamais préparés (même supprimés depuis)
  R.dues = (D, r, auj) => { const L = []; if (r.actif === false) return L; const v = E.verrou(D); for (let m = r.debut, n = 0; m <= auj.slice(0, 7) && n < 120; m = moisPlus(m, 1), n++) { if (r.fin && m > r.fin) break; const dt = R.date(r, m); if (dt > auj || dt < D.exoDebut || dt > D.exoFin || (v && dt <= v) || (D[R.col(r)] || {})[R.id(r, m)]) continue; L.push(m); } return L; };
  R.prochaine = (D, r, auj) => { if (r.actif === false) return ""; let m = r.debut > auj.slice(0, 7) ? r.debut : auj.slice(0, 7); if (R.date(r, m) < auj || (D[R.col(r)] || {})[R.id(r, m)]) m = moisPlus(m, 1); return r.fin && m > r.fin ? "" : R.date(r, m); };
  R.texte = (t, m) => String(t || "").replace(/\{mois\}/gi, libMois(m));
  R.modele = (type, x) => {
    if (type === "facture") { const f = JSON.parse(JSON.stringify(x)); const delai = f.echeance ? Math.max(0, E.days(f.date, f.echeance)) : 30; for (const k of Object.keys(f)) if (/^_|^(id|num|numLe|date|echeance|statut|piece|envois|devis|origine|mecef.*)$/.test(k)) delete f[k]; return { ...f, delai }; }
    return { jrn: x.jrn, lib: x.lib, lignes: x.lignes.map(l => ({ compte: l.compte, tiers: l.tiers || "", lib: l.lib || "", d: l.d, c: l.c, ...(l.ana ? { ana: l.ana } : {}), ...(l.proj ? { proj: l.proj, lb: l.lb } : {}) })) };
  };
  // date d'écriture volontairement ancienne (_u) : une version contrôlée ou supprimée sur un autre appareil l'emporte toujours
  const ancienne = (col, id, dt) => { const r = d()[col][id], u = Date.parse(dt + "T00:00:00Z"); r._u = r._c = u; const o = S.oplog[S.oplog.length - 1]; if (o && o.col === col && o.id === id) { o.u = u; o.rec._u = o.rec._c = u; } };
  R.creer = (r, m) => {
    const D = d(), dt = R.date(r, m), id = R.id(r, m), M = JSON.parse(JSON.stringify(r.modele));
    const tiers = r.type === "facture" ? [M.tiers] : M.lignes.map(l => l.tiers); const absent = tiers.find(t => t && (!D.tiers[t] || D.tiers[t]._del)); if (absent) throw new Error("le tiers a été supprimé");
    if (r.type === "facture") { const delai = M.delai; delete M.delai; M.lignes.forEach(l => l.des = R.texte(l.des, m)); S.put("factures", { ...M, id, num: P.facNumero(M.type, M.nature), numLe: Date.now(), objet: R.texte(r.lib, m), date: dt, echeance: E.addDays(dt, delai), statut: "Brouillon", repetition: r.id }, { silent: true }); }
    else S.enregistrerPiece({ id, jrn: M.jrn, date: dt, lib: R.texte(r.lib, m), ref: "", lignes: M.lignes.map(l => ({ ...l, lib: R.texte(l.lib, m) })), repetition: r.id }, "brouillon");
    ancienne(R.col(r), id, dt);
  };
  R.preparer = () => {
    const D = d(); if (!D || S.consultation || A.lectureSeule() || !A.peutValider() || !["Propriétaire", "Administrateur", "Comptable"].includes(A.role()) || !LICENCE.ecritureAutorisee()) return 0;
    let n = 0; const err = []; for (const r of R.liste(D)) for (const m of R.dues(D, r, E.today())) { try { R.creer(r, m); n++; } catch (e) { err.push(r.nom + " : " + e.message); break; } }
    if (n) U.toast(n + " opération(s) mensuelle(s) préparée(s) en brouillon : contrôlez-les puis validez."); if (err.length && R._err !== err[0]) { R._err = err[0]; U.toast("Opération mensuelle non préparée. " + err[0] + ".", "err"); } if (n && !document.querySelector(".modal") && !location.hash.startsWith("#/sai")) A.refresh(); return n;
  };
  const ecrire = r => { const D = d(); r._u = Date.now(); S.setMeta({ recurrences: (D.recurrences || []).filter(x => x.id !== r.id).concat([r]) }); };
  P.repForm = async (type, source, old) => {
    const D = d(); if (!A.peut("rep") || A.lectureSeule()) throw new Error("Réservé au propriétaire, à l'administrateur et au comptable."); if (!old) { if (type === "facture" && source.nature !== "FAC") throw new Error("Seule une facture peut se répéter chaque mois (pas un avoir ni un devis)."); if (type !== "facture" && source.jrn === "AN") throw new Error("Un report à nouveau ne se répète pas."); if (type !== "facture" && source.origine) throw new Error("Cette écriture vient d'un autre module : répétez plutôt la facture d'origine."); }
    const mc = E.today().slice(0, 7), base = old ? old.debut : moisPlus(source.date.slice(0, 7), 1) > mc ? moisPlus(source.date.slice(0, 7), 1) : mc;
    const L = []; for (let i = -12; i <= 24; i++) L.push(moisPlus(mc, i)); const opts = [...new Set([...L, base, ...(old && old.fin ? [old.fin] : [])])].sort().map(m => ({ v: m, t: libMois(m) }));
    const lib0 = old ? old.lib : String((type === "facture" ? source.objet : source.lib) || "").trim(); const propre = old || /\{mois\}/.test(lib0) ? lib0 : (lib0.replace(new RegExp("\\s*[-–·]?\\s*(" + MOIS.join("|") + ")(\\s+20\\d\\d)?\\s*$", "i"), "").trim() + " {mois}").trim();
    return U.modal({ title: old ? "Modifier l'opération mensuelle" : "Répéter chaque mois", sub: "Préparée en brouillon à la date choisie : rien n'est validé sans vous", w: 620,
      fields: [{ k: "nom", l: "Nom", v: old ? old.nom : propre.replace(/\s*\{mois\}/i, "").trim() || "Opération mensuelle", req: 1, w: "full", ph: "ex. Loyer du bureau" }, { k: "lib", l: "Libellé de chaque mois", v: propre, req: 1, w: "full", h: "{mois} est remplacé par « " + libMois(mc) + " », etc." },
        { k: "jour", l: "Jour du mois", t: "num", v: old ? old.jour : +source.date.slice(8, 10), req: 1, w: "q" }, { k: "debut", l: "À partir de", t: "sel", o: opts, v: base, w: "q" }, { k: "fin", l: "Jusqu'à", t: "sel", o: [{ v: "", t: "Sans fin" }, ...opts], v: old ? old.fin || "" : "", w: "q" }],
      ok: old ? "Enregistrer" : "Répéter chaque mois",
      onSave: v => { const j = Math.round(E.num(v.jour)); if (!(j >= 1 && j <= 31)) return "Jour du mois : de 1 à 31."; if (v.fin && v.fin < v.debut) return "La fin est avant le début."; ecrire({ ...(old || { id: E.uid(), type, modele: R.modele(type, source), actif: true }), nom: v.nom.trim(), lib: v.lib.trim(), jour: j, debut: v.debut, fin: v.fin || "" }); R.preparer(); U.toast("Opération mensuelle enregistrée : Comptabilité › Opérations mensuelles."); setTimeout(A.route, 10); return true; } });
  };
  P.rep = { render(host) {
    const D = d(), auj = E.today(); const montant = r => r.type === "facture" ? E.facTotaux(D, { ...r.modele, lignes: r.modele.lignes }).net : r.modele.lignes.reduce((s, l) => s + E.num(l.d), 0);
    const rows = R.liste(D).map(r => ({ id: r.id, nom: r.nom, type: r.type === "facture" ? (r.modele.type === "V" ? "Facture de vente" : "Facture d'achat") : "Écriture", montant: montant(r), dev: r.modele.devise || D.devise, jour: r.jour, proch: R.prochaine(D, r, auj), st: r.actif === false ? "Suspendue" : "Actif" }));
    host.innerHTML = A.entete("Opérations mensuelles", "Loyer, abonnements, factures régulières : préparés chaque mois en brouillon", "") + (A.lectureSeule() ? "" : `<div class="tbtns left">${U.btn("Modifier", "sec", "edit")}${U.btn("Suspendre ou reprendre", "sec", "pause")}${U.btn("Supprimer", "dan", "del")}</div>`) +
      `<div id="tb"></div><div class="card"><div class="ch">Ajouter une opération mensuelle</div><p>Sélectionnez une écriture dans <a href="#/ecr">Écritures</a> ou une facture dans <a href="#/ven">Ventes</a> ou <a href="#/ach">Achats</a>, puis cliquez sur <b>Répéter chaque mois</b>.</p><p class="mut sm">Le montant change ? Corrigez la nouvelle écriture, répétez-la, puis supprimez l'ancienne répétition. Les écritures déjà préparées ne sont jamais modifiées.</p></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "operations_mensuelles", rows, cols: [{ k: "nom", t: "Nom" }, { k: "type", t: "Type" }, { k: "montant", t: "Montant", al: "r", f: r => U.m(r.montant) + (r.dev !== D.devise ? " " + U.esc(r.dev) : "") }, { k: "jour", t: "Jour", al: "r" }, { k: "proch", t: "Prochaine", f: r => r.proch ? U.d(r.proch) : "—" }, { k: "st", t: "État", al: "c", f: r => U.pill(r.st) }], empty: "Aucune opération mensuelle.", onOpen: id => A.lectureSeule() ? null : P.repForm(null, null, R.liste(D).find(r => r.id === id)) });
    const b = host.querySelector(".tbtns.left"); if (b) b.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const id = T.one(), r = R.liste(D).find(x => x.id === id); if (!r) throw new Error("Sélectionnez une opération mensuelle.");
      if (a === "edit") return P.repForm(null, null, r);
      if (a === "pause") { ecrire({ ...r, actif: r.actif === false, ...(r.actif === false && r.debut < auj.slice(0, 7) ? { debut: auj.slice(0, 7) } : {}) }); R.preparer(); return A.route(); } // la reprise ne rattrape pas les mois suspendus
      if (a === "del" && await U.confirm("Arrêter de répéter « " + r.nom + " » ? Les écritures déjà créées sont conservées.", "Supprimer", true)) { ecrire({ ...r, _del: true }); A.route(); } });
  } };

  // ================= CORBEILLE =================
  const NOMS = { pieces: "Écriture", factures: "Facture", reglements: "Règlement", tiers: "Tiers", articles: "Article", mouvements: "Mouvement de stock", employes: "Employé", bulletins: "Bulletin de paie", immos: "Immobilisation", projets: "Projet", versements: "Versement", declarations: "Déclaration", releves: "Ligne de relevé", taxes: "Taxe", journaux: "Journal", sections: "Section analytique", budgets: "Budget", rapprochements: "Rapprochement", pointages: "Pointage" };
  const decrire = (D, x) => { const r = x.rec, t = (D.tiers[r.tiers] || {}).nom; const art = D.articles[r.article]; return [r.num || r.code, r.nom || r.lib || r.des || r.objet || (art ? art.des : ""), t, r.periode, r.date ? E.fdate(r.date) : "", r.montant ? E.fmt(r.montant, E.dec(D)) : ""].filter(Boolean).join(" · ") || r.id; };
  P.cor = { render(host) {
    const D = d(); const rows = S.corbeille(D).map(x => ({ id: x.lot, t: x.t, quoi: (NOMS[x.col] || x.col) + (x.n > 1 ? " (" + x.n + " éléments)" : ""), det: decrire(D, x), par: x.par === "local" ? "" : x.par, j: x.jours }));
    host.innerHTML = A.entete("Corbeille", "Ce qui a été supprimé depuis 30 jours, sur ce dossier", "") + (A.lectureSeule() ? "" : `<div class="tbtns left">${U.btn("Restaurer", "pri", "rest")}${U.btn("Supprimer définitivement", "dan", "del")}</div>`) + `<div id="tb"></div><p class="mut sm">Chaque appareil garde sa propre corbeille. Une écriture validée ne se supprime pas : elle se corrige par une contre-passation.</p>`;
    const T = U.table(host.querySelector("#tb"), { titre: "corbeille", rows, multi: true, sort: 0, dir: -1, cols: [{ k: "t", t: "Supprimé le", f: r => new Date(r.t).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) }, { k: "quoi", t: "Élément" }, { k: "det", t: "Détail" }, { k: "par", t: "Par" }, { k: "j", t: "Effacé dans", al: "r", f: r => r.j + " jour(s)" }], empty: "La corbeille est vide." });
    const b = host.querySelector(".tbtns.left"); if (b) b.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const ids = T.sel(); if (!ids.length) throw new Error("Cochez un ou plusieurs éléments.");
      if (a === "rest") { const err = []; let n = 0; for (const lot of ids) { try { P.restaurerLot(lot); n++; } catch (x) { err.push(x.message); } } U.majDatalists(); A.route(); if (n) U.toast(n + " élément(s) restauré(s)."); if (err.length) U.alert("Non restauré", err.map(x => `<p>${U.esc(x)}</p>`).join("")); return; }
      if (a === "del" && await U.confirm(ids.length + " élément(s) seront effacés définitivement de cet appareil.", "Supprimer définitivement", true)) { ids.forEach(S.viderCorbeille); A.route(); } });
  } };
  // un règlement restauré est de nouveau lettré avec sa facture
  P.restaurerLot = lot => { const D = d(); const g = (D.corbeille || []).find(x => x.lot === lot && x.col === "reglements" && x.rec.facture); const poste = g ? E.postesOuverts(D, g.rec.tiers).postes.find(p => p.facture === g.rec.facture) : null; const r = S.restaurer(lot); if (poste) P.lettrerPoste(D, g.rec.tiers, poste); return r; };

  // ================= GUIDE DE DÉMARRAGE (tableau de bord) =================
  const G = window.GUIDE = {};
  G.etapes = D => { const v = c => S.vals(c); return [
    ["Complétez votre société", "Adresse, téléphone et identifiant fiscal : ils figurent sur vos factures.", !!(String(D.adresse || "").trim() && String(D.ifu || "").trim()), "#/par/soc", "Compléter"],
    ["Ajoutez un client", "Son nom suffit pour commencer.", v("tiers").some(t => t.type === "Client"), "client", "Ajouter"],
    ["Faites votre première facture", "L'écriture comptable se crée toute seule quand vous la comptabilisez.", v("factures").some(f => f.type === "V" && f.statut === "Comptabilisée"), "facture", "Créer"],
    ["Enregistrez un règlement", "Dans Ventes, sélectionnez la facture puis « Encaisser ».", v("reglements").length > 0, "#/ven", "Encaisser"],
    ["Regardez votre résultat", "Produits, charges et trésorerie se mettent à jour sur ce tableau de bord.", !!D.guideVu, "#/eta", "Voir"]]; };
  G.visible = D => !(window.METIER && METIER.menusAdaptes && METIER.menusAdaptes()) && !(S.app.guideFerme || {})[D.id] && !S.consultation && A.peut("ven") && !A.lectureSeule() && !(D.exercicesClos || []).length && G.etapes(D).some(x => !x[2]);
  G.html = () => { const D = d(); if (!G.visible(D)) return ""; const L = G.etapes(D), n = L.filter(x => x[2]).length, cours = L.findIndex(x => !x[2]);
    return `<div class="card guide"><div class="guide-t"><div class="ch">Bien démarrer · ${n} sur ${L.length}</div><button class="b ghost sm" data-guide="fermer">Masquer</button></div><ol>${L.map((x, i) => `<li class="${x[2] ? "fait" : i === cours ? "cours" : ""}"><span class="gn">${x[2] ? "✔" : i + 1}</span><div><b>${x[0]}</b><small>${x[1]}</small></div>${x[2] ? "" : `<button class="b ${i === cours ? "pri" : "sec"} sm" data-guide="${x[3]}">${x[4]}</button>`}</li>`).join("")}</ol></div>`; };
  G.lier = host => host.querySelectorAll("[data-guide]").forEach(b => b.onclick = () => A.action(async () => { const a = b.dataset.guide, D = d();
    if (a === "fermer") { S.app.guideFerme = { ...(S.app.guideFerme || {}), [D.id]: 1 }; await S.saveApp(); return A.route(); }
    if (a === "client") { await P.tiersForm(null, { type: "Client" }); return; }
    if (a === "facture") { location.hash = "#/ven"; setTimeout(() => P.facForm("V"), 300); return; }
    if (a === "#/eta") { D.guideVu = 1; S.touch(); } location.hash = a; }));

  // ================= ASSISTANCE =================
  // L'IA répond aux questions d'utilisation ; ce qu'elle ne peut pas régler arrive chez l'éditeur, dont la réponse s'affiche dans la même conversation.
  // Les messages d'erreur joints sont nettoyés : ni chiffres longs (montants, numéros), ni texte entre guillemets, ni adresse e-mail.
  P.nettoyer = t => String(t || "").replace(/[^\s@]+@[^\s@]+/g, "[e-mail]").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, "[…]").replace(/\d[\d\s.,]{3,}/g, "[n°] ").slice(0, 220);
  const infos = () => ({ version: A.version, plateforme: S.app.device.nom + " · " + (window.NATIF ? NATIF.plateforme() : ""), page: P._aidDe || "", erreurs: (S.app.erreurs || []).slice(-5).reverse().map(x => ({ le: x.t, page: String(x.page || "").split("/").slice(0, 2).join("/"), m: P.nettoyer(x.msg) })) });
  const ouvrirWA = t => { const tel = String((window.NEXA_CONFIG || {}).contactTel || "").replace(/\D/g, ""); const u = "https://wa.me/" + tel + "?text=" + encodeURIComponent(t); if (window.NATIF) NATIF.ouvrirExterne(u); else window.open(u, "_blank", "noopener"); };
  const ETATS_AID = { ia: "Réponse automatique", humain: "En attente de notre équipe", repondu: "Nous avons répondu", regle: "Réglée" };
  P.bulles = (M, editeur) => M.map(m => `<div class="bul ${m.de}"><small>${m.de === "client" ? (editeur ? "Client" : "Vous") : m.de === "ia" ? "Réponse automatique" : editeur ? "Vous" : "L'équipe NexaCompta"} · ${m.le ? new Date(m.le).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : ""}</small><p>${U.esc(m.t).replace(/\n/g, "<br>")}</p></div>`).join("");
  const enLigne = () => navigator.onLine && window.SYNC && SYNC.cloud() && SYNC.actif();
  const IDEES = ["Comment créer un compte client ?", "Comment corriger une écriture validée ?", "Comment saisir mes soldes de départ ?", "J'ai changé de téléphone, que faire ?"];
  P.aid = { render(host) {
    const st = P._aid = P._aid || { liste: null, id: null };
    const c = st.liste && st.id ? st.liste.find(x => x.id === st.id) : null;
    host.innerHTML = A.entete("Assistance", "Une réponse immédiate pour l'utilisation du logiciel ; notre équipe prend le relais pour le reste", "") + (enLigne() ? `<div class="aidg"><div class="card aidl"><button class="b pri" data-aid="">+ Nouvelle question</button>${st.liste ? st.liste.map(x => `<button class="aidc ${x.id === st.id ? "on" : ""}" data-aid="${x.id}"><b>${U.esc((x.messages[0] || {}).t || "").slice(0, 60)}</b><small>${ETATS_AID[x.etat] || ""}${x.a_lire ? " · <b>nouveau</b>" : ""}</small></button>`).join("") : `<p class="mut sm">Chargement…</p>`}</div>
      <div class="card aidf"><div class="aidm">${c ? P.bulles(c.messages) : `<div class="aidv"><b>Que voulez-vous faire ?</b><div class="chips">${IDEES.map(x => `<button data-idee="${U.esc(x)}">${U.esc(x)}</button>`).join("")}</div></div>`}</div>
        ${c && c.etat === "ia" ? `<div class="btl aidb"><span class="mut sm">Cela répond à votre question ?</span><button class="b sec sm" data-aidfin="1">Oui, c'est réglé</button><button class="b sec sm" data-aidhum="1">Non, parler à une personne</button></div>` : ""}
        <form class="aidq"><textarea name="q" rows="2" maxlength="2000" placeholder="Écrivez votre question…" aria-label="Votre question"></textarea><button class="b pri" type="submit">Envoyer</button></form>
        <p class="mut sm">Sont joints : la version, le modèle de l'appareil, la page et les dernières erreurs techniques. Jamais vos chiffres ni vos dossiers. N'écrivez pas de mot de passe ici.</p></div></div>`
      : `<div class="card"><p>L'assistance en ligne demande Internet et un compte connecté (Paramètres › Synchronisation).</p><div class="btl"><button class="b pri" data-wa="1">Écrire sur WhatsApp</button></div></div>`) + (window.PAGES.contactBloc ? `<div class="card">${P.contactBloc()}</div>` : "");
    const zone = host.querySelector(".aidm"); if (zone) zone.scrollTop = zone.scrollHeight;
    const encore = () => { if (document.body.contains(host) && location.hash.startsWith("#/aid")) P.aid.render(host); };
    const envoyer = async (message, humain) => { if (st.occupe) return; st.occupe = true; const z = host.querySelector(".aidm"); z.innerHTML = (c ? P.bulles(c.messages) : "") + P.bulles([{ de: "client", t: message }]) + `<div class="bul ia"><p class="mut">…</p></div>`; z.scrollTop = z.scrollHeight;
      try { const r = await SYNC.assistance("assistance", { id: st.id, message, humain: !!humain, infos: infos() }); const k = r.conversation; st.liste = [k, ...(st.liste || []).filter(x => x.id !== k.id)]; st.id = k.id; st.brouillon = ""; } catch (e) { U.toast(e.message, "err"); st.brouillon = message; } st.occupe = false; encore(); };
    const ta = host.querySelector("[name=q]"); if (ta) { ta.value = st.brouillon || ""; ta.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); host.querySelector(".aidq button").click(); } }; host.querySelector(".aidq button").onclick = e => { e.preventDefault(); const m = ta.value.trim(); if (m.length > 1) envoyer(m); }; }
    host.onclick = e => A.action(async () => { const t = e.target;
      if (t.closest("[data-wa]")) return ouvrirWA("Bonjour, j'ai besoin d'aide sur NexaCompta " + A.version + ".");
      const i = t.closest("[data-idee]"); if (i) return envoyer(i.dataset.idee);
      if (t.closest("[data-aidhum]")) return envoyer("Je souhaite une réponse de votre équipe.", true);
      if (t.closest("[data-aidfin]")) { await SYNC.assistance("assistance_etat", { id: st.id, etat: "regle" }); c.etat = "regle"; return encore(); }
      const b = t.closest("[data-aid]"); if (b) { st.id = +b.dataset.aid || null; const k = st.liste.find(x => x.id === st.id); if (k && k.a_lire) { k.a_lire = false; SYNC.assistance("assistance_etat", { id: k.id, etat: "lu" }).catch(() => {}); } encore(); } });
    if (enLigne() && !st.charge) { st.charge = true; SYNC.assistance("assistance_liste").then(r => { st.liste = r.liste || []; }).catch(x => { st.liste = []; console.warn("Assistance", x.message); }).then(encore); }
  } };
  // réponse de l'équipe arrivée depuis la dernière ouverture (et, pour l'éditeur, questions à traiter)
  P.aidNouveau = async () => { if (!enLigne()) return; try {
    if (A.estAdmin()) { const n = (await SYNC.admin("assistance")).attente; if (n) U.toast(n + " question(s) de clients à traiter : Mes entités › Gestion des comptes.", "info"); return; }
    const L = (await SYNC.assistance("assistance_liste")).liste || []; if (L.some(x => x.a_lire)) U.toast("Notre équipe a répondu à votre question : menu Assistance.", "info"); } catch (e) {} };

  // ================= APPAREILS DE LA LICENCE =================
  const quand = t => t ? new Date(t).toLocaleDateString("fr-FR") : "—";
  P.tableAppareils = (L, moi) => `<table class="t"><thead><tr><th>Appareil</th><th>Ajouté le</th><th>Vu le</th><th></th></tr></thead><tbody>${L.map(x => `<tr><td>${U.esc(x.nom || "Appareil")}${x.poste === moi ? " " + U.pill("Cet appareil") : ""}<br><small class="mut mono">${U.esc(String(x.poste).slice(0, 8))}</small></td><td>${quand(x.le)}</td><td>${quand(x.vu_le)}</td><td class="r">${x.poste === moi ? "" : `<button class="b sec sm" data-liberer="${U.esc(x.poste)}" data-nom="${U.esc(x.nom || "Appareil")}">Libérer</button>`}</td></tr>`).join("") || `<tr><td colspan="4" class="empty">Aucun appareil.</td></tr>`}</tbody></table>`;
  P.mesAppareils = async host => { if (!host) return; if (!navigator.onLine || !SYNC.cloud() || !SYNC.actif()) { host.innerHTML = `<p class="mut sm">Connectez-vous à Internet pour voir vos appareils.</p>`; return; }
    const dessiner = j => { if (!document.body.contains(host)) return; host.innerHTML = j && j.appareils ? `<p class="mut sm">${j.appareils.length} appareil(s) sur ${j.postes}. Vous changez d'appareil ? Libérez seulement l'ancien (${j.restantes} libération(s) possible(s) ce mois-ci).</p><div style="overflow-x:auto">${P.tableAppareils(j.appareils, S.app.device.id)}</div>` : `<p class="mut sm">Aucune licence active pour ce compte.</p>`; };
    try { dessiner(await SYNC.appareils()); } catch (e) { host.innerHTML = `<p class="mut sm">Liste indisponible pour le moment.</p>`; }
    host.onclick = e => A.action(async () => { const b = e.target.closest("[data-liberer]"); if (!b) return; e.stopPropagation(); if (!(await U.confirm("Libérer « " + b.dataset.nom + " » ? La licence y sera retirée à sa prochaine connexion. Ses données restent sur l'appareil.", "Libérer"))) return; dessiner(await SYNC.appareils(b.dataset.liberer)); U.toast("Appareil libéré."); }); };

  // ================= LIAISON DGI (Bénin) =================
  // Une liaison s'active seulement quand la DGI a donné son accord et l'accès technique : l'adresse ou l'homologation est alors
  // inscrite dans js/config.js (NEXA_CONFIG.dgi, sfeHomologation). Rien n'est simulé : tant qu'il manque l'accord, l'état le dit.
  const CF = () => window.NEXA_CONFIG || {}, DG = () => CF().dgi || {};
  const DGI = window.LIAISON_DGI = {
    liaisons: () => [
      { id: "emecef", titre: "Facture normalisée e-MECeF", plateforme: "SyGMEF / e-MECeF (API e-MCF)",
        etat: window.EMECEF && EMECEF.homologation() ? "actif" : "test",
        fait: "Les factures de vente sont envoyées à l'API e-MCF, puis portent le code MECeF, le NIM et le QR code. Environnement de test ouvert.",
        manque: window.EMECEF && EMECEF.homologation() ? "" : "Homologation de NexaCompta comme système de facturation d'entreprise (SFE) pour ouvrir la production." },
      { id: "factures", titre: "Contrôle des factures fournisseurs", plateforme: "Vérification des factures normalisées",
        etat: "actif", fait: "Le scanner lit le QR code d'une facture reçue et vérifie auprès de la DGI que la facture existe, que l'IFU et le total concordent.", manque: "" },
      { id: "declarations", titre: "Déclarations mensuelles et annuelles", plateforme: "e-services.impots.bj",
        etat: DG().eservices ? "actif" : "prepare",
        fait: "TVA, AIB, retenues, impôts sur salaires (formulaire commun DGI-CNSS) et autres impôts sont calculés depuis la comptabilité ; les annexes sont produites au format EDI XML de la DGI, à déposer sur e-services.",
        manque: DG().eservices ? "" : "Accès d'échange avec e-services (API ou dépôt de fichiers) pour transmettre la déclaration depuis le logiciel, avec l'accord du contribuable." },
      { id: "ebilan", titre: "États financiers (liasse)", plateforme: "e-Bilan",
        etat: DG().ebilan ? "actif" : "prepare",
        fait: "La liasse SYSCOHADA est remplie dans le modèle officiel de la DGI et son XML est produit comme la macro de la DGI.",
        manque: DG().ebilan ? "" : "Format d'import ou API e-Bilan, et circuit du visa de l'expert-comptable." },
      { id: "ifu", titre: "Vérification de l'IFU", plateforme: "ifu.impots.bj",
        etat: DG().ifu ? "actif" : "prepare",
        fait: "Format (13 chiffres) contrôlé à la saisie ; un même IFU ne peut appartenir qu'à une entreprise dans NexaCompta.",
        manque: DG().ifu ? "" : "Service de vérification de l'IFU (existence, raison sociale, régime) interrogeable par le logiciel." },
      { id: "textes", titre: "Textes, articles et barèmes", plateforme: "Code général des impôts, lois de finances, instructions",
        etat: DG().textes ? "actif" : "prepare",
        fait: "CGI 2026, SYSCOHADA, SYCEBNL et inventaire intégrés : chaque calcul et chaque écriture du scanner cite l'article appliqué ; mise à jour avec les versions du logiciel.",
        manque: DG().textes ? "" : "Source officielle des textes et de leurs mises à jour (lois de finances, notes et instructions), pour une mise à jour sans délai." },
    ],
    ETATS: { actif: "En service", test: "Test seulement", prepare: "Préparé · attente DGI" },
  };
  P.dgi = { render(host) {
    const L = DGI.liaisons(); const n = L.filter(x => x.etat === "actif").length;
    host.innerHTML = A.entete("Liaison avec la DGI", "État de chaque liaison entre NexaCompta et les plateformes de la Direction générale des impôts du Bénin", "") +
      `<div class="banner info" style="margin-bottom:14px">${n} liaison(s) en service sur ${L.length}. Les autres sont préparées dans le logiciel et s'ouvriront dès l'accord et l'accès technique de la DGI. Rien n'est envoyé à la DGI sans votre action.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px">${L.map(x => `<div class="card"><div class="ch" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>${U.esc(x.titre)}</span>${U.pill(DGI.ETATS[x.etat])}</div><p class="mut sm" style="margin:0 0 8px">${U.esc(x.plateforme)}</p><p class="sm" style="margin:0 0 8px">${U.esc(x.fait)}</p>${x.manque ? `<p class="sm" style="margin:0"><b>En attente :</b> ${U.esc(x.manque)}</p>` : ""}</div>`).join("")}</div>
      <p class="mut sm" style="margin-top:10px">Poste sur le serveur interne de l'entreprise, sans Internet : le scanner, e-MECeF et la licence passent par le serveur interne.</p>`;
  } };
})();

/* NexaCompta — espaces Microfinance (SFD, mutuelle d'épargne et de crédit) et Coopérative.
   Microfinance (référentiel SFD de l'UMOA) : membres et parts sociales, comptes d'épargne (dépôts à vue 251, dépôts à terme 252,
   épargne à régime spécial 253), dépôts et retraits au guichet, crédits (étude, déblocage, échéancier dégressif, linéaire ou
   à intérêt fixe), remboursements, portefeuille à risque (PAR 30) et classement des crédits en souffrance (292 à 294).
   Chaque opération passe son écriture : chaque membre a son sous-compte d'épargne et de crédit.
   Coopérative (SYSCOHADA, Acte uniforme OHADA sur les sociétés coopératives) : coopérateurs et parts sociales (10131),
   collecte des produits livrés (achats, compte courant 46211), paiements, ristournes votées (4651). */
(function () {
  const S = window.STORE, E = window.ENGINE, U = window.UI, A = window.APP, P = window.PAGES, M = window.METIER;
  const D = () => S.cur;
  const cpt = (...L) => L.find(c => E.compte(D(), c)) || L[L.length - 1];
  const piece = (jrn, date, lib, ref, lignes, base) => M.ecrire(jrn, date, lib, ref, lignes, base);
  const jrnT = c => E.journalTreso(D(), c), jrnOD = () => E.jrnDefaut(D(), "od");
  const caisse = () => ((M.tresos().find(o => /^10/.test(o.v) || /^57/.test(o.v)) || M.tresos()[0]) || {}).v;
  const nomM = m => m ? (m.nom + " " + (m.prenoms || "")).trim() : "";
  const membres = () => S.vals("membres");
  // sous-compte individuel d'un membre sous un compte collectif (épargne, crédit, compte courant…)
  const sousCompte = (cle, parent, lib) => { const d = D(); const k = "sc"; const m = d.membres[cle.split(":")[0]]; const map = (m && m[k]) || {};
    if (map[parent] && E.compte(d, map[parent])) return map[parent]; let c = parent; try { c = S.nouveauSousCompte(parent, lib); } catch (e) { c = parent; }
    if (m) S.put("membres", { ...d.membres[m.id], [k]: { ...map, [parent]: c } }, { silent: true }); return c; };
  const mbrForm = async (id, opt = {}) => { const old = id ? D().membres[id] : null; const m = old || {}; let cree = null;
    await U.modal({ title: old ? (opt.coop ? "Coopérateur " : "Membre ") + old.num : opt.coop ? "Nouveau coopérateur" : "Nouveau membre", w: 860,
      fields: [{ k: "nom", l: "Nom (ou raison sociale du groupement)", v: m.nom, req: 1, w: "half" }, { k: "prenoms", l: "Prénoms", v: m.prenoms, w: "half" }, { k: "sexe", l: "Sexe", t: "sel", o: [{ v: "", t: "—" }, { v: "F", t: "Féminin" }, { v: "M", t: "Masculin" }, { v: "G", t: "Groupement" }], v: m.sexe || "", w: "q" }, { k: "naissance", l: "Date de naissance", t: "date", v: m.naissance, w: "q" },
        { k: "piece", l: "Pièce d'identité (type et n°)", v: m.piece, w: "half" }, { k: "tel", l: "Téléphone", v: m.tel, req: 1, w: "q" }, { k: "adresse", l: "Adresse, village", v: m.adresse, w: "q" }, { k: "profession", l: opt.coop ? "Activité (culture, élevage…)" : "Activité", v: m.profession, w: "half" },
        { k: "adhesion", l: "Date d'adhésion", t: "date", v: m.adhesion || E.today(), w: "q" }, { k: "statut", l: "Statut", t: "sel", o: ["Actif", "Suspendu", "Démissionnaire", "Exclu", "Décédé"], v: m.statut || "Actif", w: "q" },
        ...(opt.coop ? [{ k: "superficie", l: "Superficie exploitée (ha)", t: "num", v: m.superficie ?? "", w: "q" }, { k: "section", l: "Section ou groupement de base", v: m.section, w: "q" }] : [{ k: "ayantDroit", l: "Ayant droit (en cas de décès)", v: m.ayantDroit, w: "half" }])],
      onSave: v => { const rec = { ...(old || {}), ...v, nom: v.nom.toUpperCase(), ...(opt.coop ? { superficie: E.num(v.superficie), coop: true } : {}) }; if (!old) rec.num = M.num("MBR", (opt.coop ? "COOP-" : "MB-")); cree = S.put("membres", rec).id; } });
    return cree; };
  // parts sociales souscrites (capital : 571 en SFD, 10131 en coopérative)
  const partsForm = async (mid, coop) => { const d = D(); const m = d.membres[mid];
    const x = await U.modal({ title: "Parts sociales · " + nomM(m), sub: "Souscription et libération des parts" + (coop ? "" : ", droit d'adhésion"), w: 620,
      fields: [{ k: "nb", l: "Nombre de parts", t: "num", v: 1, req: 1, w: "q" }, { k: "valeur", l: "Valeur d'une part", t: "num", v: coop ? 10000 : 5000, req: 1, w: "q" }, { k: "droit", l: coop ? "Droit d'entrée" : "Droit d'adhésion", t: "num", v: coop ? 0 : 1000, w: "q" }, { k: "date", l: "Date", t: "date", v: E.today(), w: "q" }, { k: "treso", l: "Payé en", t: "sel", o: M.tresos(), v: caisse(), w: "full" }], ok: "Enregistrer et comptabiliser" });
    if (!x) return; const parts = E.num(x.nb) * E.num(x.valeur), droit = E.num(x.droit); if (!(parts > 0)) throw new Error("Montant des parts invalide.");
    const cap = coop ? sousCompte(mid + ":parts", cpt("10131", "1013", "101"), nomM(m)) : sousCompte(mid + ":parts", cpt("571"), nomM(m));
    const L = [{ compte: x.treso, d: parts + droit, c: 0 }, { compte: cap, d: 0, c: parts }]; if (droit) L.push({ compte: cpt(coop ? "7068" : "722", coop ? "706" : "722"), d: 0, c: droit });
    piece(jrnT(x.treso), x.date, "Parts sociales " + nomM(m), m.num, L.map(l => ({ ...l, lib: "Parts sociales " + m.num })));
    S.put("membres", { ...d.membres[mid], parts: E.num(m.parts) + E.num(x.nb), valeurPart: E.num(x.valeur) }); U.toast(E.fmt(E.num(x.nb), 0) + " part(s) libérée(s) : " + U.m(parts) + "."); };

  // ======================================================================
  // ============================ MICROFINANCE ============================
  // ======================================================================
  const PRODUITS = { DAV: ["Dépôt à vue", "251"], DAT: ["Dépôt à terme", "252"], EPS: ["Épargne à régime spécial", "253"] };
  const comptesEp = () => S.vals("comptesmb");
  const solde = cid => S.vals("operations").filter(o => o.compte === cid).reduce((s, o) => s + (o.sens === "Dépôt" || o.sens === "Intérêts" ? 1 : -1) * E.num(o.montant), 0);
  // échéancier : dégressif (annuités constantes), linéaire (capital constant) ou intérêt fixe (sur le capital de départ)
  const echeancier = c => { const n = Math.max(1, E.num(c.duree)), K = E.num(c.montant), t = E.num(c.taux) / 100 / 12; const L = []; let reste = K;
    const ann = c.methode === "degressif" && t ? K * t / (1 - Math.pow(1 + t, -n)) : 0;
    for (let i = 1; i <= n; i++) { let int, cap;
      if (c.methode === "degressif") { int = E.round(reste * t, 0); cap = i === n ? reste : E.round(ann - int, 0); }
      else if (c.methode === "lineaire") { int = E.round(reste * t, 0); cap = i === n ? reste : E.round(K / n, 0); }
      else { int = E.round(K * t, 0); cap = i === n ? reste : E.round(K / n, 0); }
      reste = E.round(reste - cap, 0); const dt = new Date(c.deblocage); dt.setMonth(dt.getMonth() + i * (E.num(c.periodicite) || 1)); L.push({ n: i, date: dt.toISOString().slice(0, 10), capital: cap, interet: int, total: cap + int, reste }); }
    return L; };
  const etatCredit = c => { const E_ = echeancier(c); let pc = E.num(c.rembCapital), pi = E.num(c.rembInteret); const auj = E.today(); let retard = 0, jours = 0;
    for (const x of E_) { const dc = Math.min(x.capital, pc), di = Math.min(x.interet, pi); pc -= dc; pi -= di; x.regle = dc + di; x.du = x.total - x.regle; if (x.du > 0.5 && x.date < auj) { retard += x.du; if (!jours) jours = Math.round((new Date(auj) - new Date(x.date)) / 864e5); } }
    const encours = E.num(c.montant) - E.num(c.rembCapital); return { E: E_, encours, retard, jours, prochaine: E_.find(x => x.du > 0.5) }; };
  const credits = () => S.vals("credits");

  const accueilMf = () => {
    const auj = E.today(); const C = credits().filter(c => c.statut === "Débloqué"); const enc = C.reduce((s, c) => s + etatCredit(c).encours, 0); const par30 = C.filter(c => etatCredit(c).jours > 30).reduce((s, c) => s + etatCredit(c).encours, 0);
    const ep = comptesEp().reduce((s, c) => s + solde(c.id), 0); const ops = S.vals("operations").filter(o => o.date === auj);
    return `<div class="card metier"><div class="ch">Microfinance · ${U.d(auj)}</div>
      ${M.kpis([["Membres", membres().filter(m => m.statut === "Actif").length, membres().filter(m => m.sexe === "F").length + " femmes", "g"], ["Épargne collectée", U.m(ep), comptesEp().length + " compte(s)", "g"], ["Encours de crédit", U.m(enc), C.length + " crédit(s) en cours"], ["PAR 30", enc ? E.fmt(par30 / enc * 100, 2) + " %" : "0 %", U.m(par30) + " à risque", par30 ? "r" : ""], ["Opérations du jour", ops.length, U.m(ops.filter(o => o.sens === "Dépôt").reduce((s, o) => s + E.num(o.montant), 0)) + " déposés"], ["À étudier", credits().filter(c => c.statut === "Demande").length, "demandes de crédit", credits().some(c => c.statut === "Demande") ? "o" : ""]])}
      <div class="btl">${U.btn("+ Membre", "pri", "mf:mbm")}${U.btn("Guichet (dépôt, retrait)", "sec", "mf:gui")}${U.btn("Crédits", "sec", "mf:cre")}${U.btn("Remboursements", "sec", "mf:rem")}${U.btn("Portefeuille", "sec", "mf:ptf")}</div></div>`;
  };
  const lierMf = host => host.addEventListener("click", e => { const b = e.target.closest("[data-act^='mf:']"); if (!b) return; const a = b.dataset.act.slice(3); A.action(async () => { if (a === "mbm") { if (await mbrForm()) location.hash = "#/mbm"; } else location.hash = "#/" + a; }); });

  // ---------- membres ----------
  P.mbm = { render(host) {
    const rows = membres().map(m => ({ id: m.id, num: m.num, nom: nomM(m), sexe: m.sexe || "", tel: m.tel || "", parts: E.num(m.parts), ep: comptesEp().filter(c => c.membre === m.id).reduce((s, c) => s + solde(c.id), 0), cr: credits().filter(c => c.membre === m.id && c.statut === "Débloqué").reduce((s, c) => s + etatCredit(c).encours, 0), statut: m.statut || "Actif" }));
    host.innerHTML = A.entete("Membres", rows.length + " membre(s)", [U.btn("+ Membre", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Parts sociales", "sec", "parts"), U.btn("+ Compte d'épargne", "sec", "cpt"), U.btn("Relevé du membre", "sec", "rel")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "membres", rows, sort: 1, cols: [{ k: "num", t: "N°", mono: 1 }, { k: "nom", t: "Membre" }, { k: "sexe", t: "Sexe", al: "c" }, { k: "tel", t: "Téléphone" }, { k: "parts", t: "Parts", al: "r" }, { k: "ep", t: "Épargne", al: "r", f: r => U.m(r.ep) }, { k: "cr", t: "Encours de crédit", al: "r", f: r => U.m(r.cr) }, { k: "statut", t: "Statut" }], onOpen: id => mbrForm(id).then(x => x && A.route()), empty: "Aucun membre." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (a === "new") { if (await mbrForm()) A.route(); return; }
      const id = T.one(); if (!id) throw new Error("Sélectionnez un membre.");
      if (a === "edit" && await mbrForm(id)) A.route(); if (a === "parts") { await partsForm(id, false); A.route(); } if (a === "cpt") { if (await cptForm(id)) A.route(); } if (a === "rel") releve(id); });
  } };
  const cptForm = async mid => { const d = D(), m = d.membres[mid]; let cree = null;
    await U.modal({ title: "Ouvrir un compte d'épargne · " + nomM(m), w: 620, fields: [{ k: "produit", l: "Produit", t: "sel", o: Object.entries(PRODUITS).map(([v, [t]]) => ({ v, t })), v: "DAV", w: "half" }, { k: "taux", l: "Taux de rémunération annuel (%)", t: "num", v: 0, w: "q" }, { k: "echeance", l: "Échéance (dépôt à terme)", t: "date", v: "", w: "q" }],
      onSave: v => { const p = PRODUITS[v.produit]; const c = sousCompte(mid + ":" + v.produit, cpt(p[1]), nomM(m)); cree = S.put("comptesmb", { num: M.num("CPT", v.produit + "-"), membre: mid, produit: v.produit, taux: E.num(v.taux), echeance: v.echeance, compte: c, ouvert: E.today(), statut: "Ouvert" }).id; } });
    return cree; };
  const releve = mid => { const d = D(), m = d.membres[mid]; const C = comptesEp().filter(c => c.membre === mid);
    U.imprimer("Relevé " + m.num, `<h2>Relevé du membre ${U.esc(m.num)} · ${U.esc(nomM(m))}</h2>${C.map(c => { let s = 0; const O = S.vals("operations").filter(o => o.compte === c.id).sort((a, b) => a.date < b.date ? -1 : 1); return `<h2>${U.esc(PRODUITS[c.produit][0])} n° ${U.esc(c.num)}</h2><table><tr><th>Date</th><th>Opération</th><th class="r">Dépôt</th><th class="r">Retrait</th><th class="r">Solde</th></tr>${O.map(o => { const dep = o.sens === "Dépôt" || o.sens === "Intérêts"; s += (dep ? 1 : -1) * E.num(o.montant); return `<tr><td>${U.d(o.date)}</td><td>${U.esc(o.sens)}${o.ref ? " · " + U.esc(o.ref) : ""}</td><td class="r">${dep ? U.m(o.montant) : ""}</td><td class="r">${dep ? "" : U.m(o.montant)}</td><td class="r">${U.m(s)}</td></tr>`; }).join("")}</table>`; }).join("")}
      <h2>Crédits</h2><table><tr><th>N°</th><th>Débloqué le</th><th class="r">Montant</th><th class="r">Encours</th><th class="r">En retard</th></tr>${credits().filter(c => c.membre === mid && c.deblocage).map(c => { const x = etatCredit(c); return `<tr><td>${U.esc(c.num)}</td><td>${U.d(c.deblocage)}</td><td class="r">${U.m(c.montant)}</td><td class="r">${U.m(x.encours)}</td><td class="r">${U.m(x.retard)}</td></tr>`; }).join("")}</table>`); };

  // ---------- guichet : dépôts et retraits ----------
  P.gui = { render(host) {
    const d = D(); const st = P._gui || (P._gui = { date: E.today() });
    const rows = S.vals("operations").filter(o => o.date === st.date).map(o => { const c = d.comptesmb[o.compte] || {}; return { id: o.id, heure: new Date(o._c || o._u).toTimeString().slice(0, 5), num: c.num || "", mbr: nomM(d.membres[c.membre]), sens: o.sens, montant: E.num(o.montant), ref: o.ref || "" }; });
    const tot = s => rows.filter(r => r.sens === s).reduce((x, r) => x + r.montant, 0);
    host.innerHTML = A.entete("Guichet", "Dépôts et retraits du " + U.d(st.date), `<input type="date" id="gd" value="${st.date}" class="inl"> ` + [U.btn("+ Dépôt", "pri", "dep"), U.btn("+ Retrait", "sec", "ret"), U.btn("Bordereau", "sec", "bord"), U.btn("Arrêté de caisse", "sec", "arr")].join("")) + M.kpis([["Dépôts", U.m(tot("Dépôt")), rows.filter(r => r.sens === "Dépôt").length + " opération(s)", "g"], ["Retraits", U.m(tot("Retrait")), rows.filter(r => r.sens === "Retrait").length + " opération(s)", "o"], ["Solde du jour", U.m(tot("Dépôt") - tot("Retrait")), "dépôts moins retraits"]]) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "guichet", rows, search: false, cols: [{ k: "heure", t: "Heure", mono: 1 }, { k: "num", t: "Compte", mono: 1 }, { k: "mbr", t: "Membre" }, { k: "sens", t: "Opération" }, { k: "ref", t: "Référence" }, { k: "montant", t: "Montant", al: "r", f: r => U.m(r.montant) }], empty: "Aucune opération ce jour." });
    host.querySelector("#gd").onchange = e => { if (E.validIso(e.target.value)) { st.date = e.target.value; A.route(); } };
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "dep" || a === "ret") { if (await opForm(a === "dep" ? "Dépôt" : "Retrait")) A.route(); return; }
      if (a === "arr") return U.imprimer("Arrêté de caisse " + U.d(st.date), `<h2>Arrêté de caisse du ${U.d(st.date)}</h2><table><tr><th>Heure</th><th>Compte</th><th>Membre</th><th>Opération</th><th class="r">Montant</th></tr>${rows.map(r => `<tr><td>${r.heure}</td><td>${U.esc(r.num)}</td><td>${U.esc(r.mbr)}</td><td>${U.esc(r.sens)}</td><td class="r">${U.m(r.montant)}</td></tr>`).join("")}<tr class="tot"><td colspan="4">Dépôts</td><td class="r">${U.m(tot("Dépôt"))}</td></tr><tr class="tot"><td colspan="4">Retraits</td><td class="r">${U.m(tot("Retrait"))}</td></tr></table><div class="grid2" style="margin-top:30px"><p>Le caissier</p><p>Le contrôleur</p></div>`);
      const id = T.one(); if (!id) throw new Error("Sélectionnez une opération."); if (a === "bord") bordereauOp(id); });
  } };
  const opForm = async sens => { const d = D(); const C = comptesEp().filter(c => c.statut !== "Clôturé"); if (!C.length) throw new Error("Ouvrez d'abord un compte d'épargne (page Membres).");
    let cree = null;
    await U.modal({ title: sens + " au guichet", w: 640, html: `<datalist id="dl-cpt">${C.map(c => `<option value="${U.esc(c.num + " · " + nomM(d.membres[c.membre]))}">`).join("")}</datalist>`,
      fields: [{ k: "cpt", l: "Compte du membre", list: "dl-cpt", req: 1, w: "full", ph: "N° de compte ou nom" }, { k: "montant", l: "Montant", t: "num", req: 1, w: "q" }, { k: "date", l: "Date", t: "date", v: E.today(), w: "q" }, { k: "treso", l: "Caisse", t: "sel", o: M.tresos(), v: caisse(), w: "half" }, { k: "ref", l: "Référence (bordereau, n° de transaction)", v: "", w: "full" }],
      onSave: v => { const q = v.cpt.split(" · ")[0].trim().toLowerCase(); const c = C.find(x => x.num.toLowerCase() === q) || (C.filter(x => (x.num + " " + nomM(d.membres[x.membre])).toLowerCase().includes(v.cpt.toLowerCase())).length === 1 ? C.find(x => (x.num + " " + nomM(d.membres[x.membre])).toLowerCase().includes(v.cpt.toLowerCase())) : null);
        if (!c) return "Compte introuvable."; const m = E.num(v.montant); if (!(m > 0)) return "Montant invalide.";
        if (sens === "Retrait") { const s = solde(c.id); if (m > s) return "Solde insuffisant : " + U.m(s) + "."; if (c.produit === "DAT" && c.echeance && v.date < c.echeance) return "Dépôt à terme bloqué jusqu'au " + U.d(c.echeance) + "."; }
        const mb = d.membres[c.membre]; const lib = sens + " " + c.num + " · " + nomM(mb);
        const pc = piece(jrnT(v.treso), v.date, lib, v.ref || c.num, sens === "Dépôt" ? [{ compte: v.treso, d: m, c: 0, lib }, { compte: c.compte, d: 0, c: m, lib }] : [{ compte: c.compte, d: m, c: 0, lib }, { compte: v.treso, d: 0, c: m, lib }]);
        cree = S.put("operations", { compte: c.id, date: v.date, sens, montant: m, ref: v.ref, piece: pc.id }).id; } });
    if (cree) bordereauOp(cree); return cree; };
  const bordereauOp = oid => { const d = D(), o = d.operations[oid], c = d.comptesmb[o.compte], m = d.membres[c.membre];
    U.imprimer("Bordereau " + o.sens, `<h2>Bordereau de ${o.sens === "Dépôt" ? "versement" : "retrait"}</h2><table><tr><td>Date</td><td>${U.d(o.date)}</td></tr><tr><td>Membre</td><td><b>${U.esc(nomM(m))}</b> (${U.esc(m.num)})</td></tr><tr><td>Compte</td><td>${U.esc(c.num)} · ${U.esc(PRODUITS[c.produit][0])}</td></tr><tr class="bold"><td>Montant</td><td>${U.m(o.montant)}</td></tr><tr><td>Nouveau solde</td><td>${U.m(solde(c.id))}</td></tr></table><div class="grid2" style="margin-top:30px"><p>Le membre</p><p>Le caissier</p></div>`); };

  // ---------- crédits ----------
  const creForm = async id => { const d = D(); const old = id ? d.credits[id] : null; if (old && old.statut !== "Demande") throw new Error("Crédit déjà débloqué : il ne se modifie plus.");
    const c = old || { taux: 24, duree: 12, periodicite: 1, methode: "degressif", fraisPct: 2, deblocage: E.today() }; let cree = null;
    await U.modal({ title: old ? "Demande " + old.num : "Demande de crédit", sub: "Le taux est annuel ; le taux d'usure de l'UMOA plafonne le taux effectif global des SFD", w: 860,
      fields: [{ k: "membre", l: "Membre", t: "sel", o: membres().filter(m => m.statut === "Actif").map(m => ({ v: m.id, t: m.num + " · " + nomM(m) })), v: c.membre, req: 1, w: "half" }, { k: "objet", l: "Objet du crédit", v: c.objet, req: 1, w: "half" },
        { k: "montant", l: "Montant demandé", t: "num", v: c.montant ?? "", req: 1, w: "q" }, { k: "taux", l: "Taux annuel (%)", t: "num", v: c.taux, req: 1, w: "q" }, { k: "duree", l: "Nombre d'échéances", t: "num", v: c.duree, req: 1, w: "q" }, { k: "periodicite", l: "Échéance tous les (mois)", t: "num", v: c.periodicite, w: "q" },
        { k: "methode", l: "Calcul des intérêts", t: "sel", o: [{ v: "degressif", t: "Dégressif (annuités constantes)" }, { v: "lineaire", t: "Linéaire (capital constant)" }, { v: "fixe", t: "Intérêt fixe sur le capital de départ" }], v: c.methode, w: "half" }, { k: "fraisPct", l: "Frais de dossier (%)", t: "num", v: c.fraisPct, w: "q" }, { k: "deblocage", l: "Date de déblocage prévue", t: "date", v: c.deblocage, w: "q" },
        { k: "garantie", l: "Garanties (caution, épargne nantie, gage)", v: c.garantie, w: "full" }],
      after: `<div id="sim" class="card soft"></div>`,
      onChange: (k, v, md) => { const x = U.formVals(md); if (!(E.num(x.montant) > 0) || !(E.num(x.duree) > 0)) { md.querySelector("#sim").innerHTML = "Indiquez le montant et la durée pour voir l'échéancier."; return; } const L = echeancier({ ...x, montant: E.num(x.montant) }); const ti = L.reduce((s, e) => s + e.interet, 0);
        md.querySelector("#sim").innerHTML = `<b>Échéance : ${U.m(L[0].total)}</b> · intérêts totaux ${U.m(ti)} · frais de dossier ${U.m(E.round(E.num(x.montant) * E.num(x.fraisPct) / 100, 0))} · coût total ${U.m(ti + E.round(E.num(x.montant) * E.num(x.fraisPct) / 100, 0))}`; },
      ok: "Enregistrer la demande", onSave: v => { if (E.num(v.taux) > 24) return "Taux supérieur au taux d'usure applicable aux SFD (24 % l'an) : vérifiez."; cree = S.put("credits", { ...(old || {}), ...v, montant: E.num(v.montant), taux: E.num(v.taux), duree: E.num(v.duree), periodicite: E.num(v.periodicite) || 1, fraisPct: E.num(v.fraisPct), statut: "Demande", ...(old ? {} : { num: M.num("CRD", "CR-"), demande: E.today() }) }).id; } });
    return cree; };
  const debloquer = async id => { const d = D(); const c = d.credits[id]; const m = d.membres[c.membre];
    const C = comptesEp().filter(x => x.membre === c.membre && x.produit === "DAV");
    const x = await U.modal({ title: "Débloquer " + c.num + " · " + nomM(m), sub: U.m(c.montant) + " · " + c.duree + " échéance(s) à " + c.taux + " %", w: 620,
      fields: [{ k: "date", l: "Date de déblocage", t: "date", v: E.today(), req: 1, w: "half" }, { k: "vers", l: "Versé", t: "sel", o: [...M.tresos().map(o => ({ v: "T:" + o.v, t: "En espèces · " + o.t })), ...C.map(cc => ({ v: "C:" + cc.id, t: "Sur le compte " + cc.num }))], v: "T:" + caisse(), w: "half" }], ok: "Débloquer et comptabiliser" });
    if (!x) return; const dur = E.num(c.duree) * (E.num(c.periodicite) || 1); const parent = cpt(dur <= 24 ? (dur <= 12 ? "202" : "203") : "204", "202");
    const cc = sousCompte(c.membre + ":cr", parent, nomM(m)); const frais = E.round(E.num(c.montant) * E.num(c.fraisPct) / 100, 0); const lib = "Déblocage crédit " + c.num + " · " + nomM(m);
    const [t, ref] = x.vers.split(/:(.*)/s); const dest = t === "T" ? ref : d.comptesmb[ref].compte;
    const L = [{ compte: cc, d: E.num(c.montant), c: 0, lib }, { compte: dest, d: 0, c: E.num(c.montant) - frais, lib }]; if (frais) L.push({ compte: cpt("7022", "702"), d: 0, c: frais, lib: "Frais de dossier " + c.num });
    const pc = piece(t === "T" ? jrnT(dest) : jrnOD(), x.date, lib, c.num, L);
    if (t === "C") S.put("operations", { compte: ref, date: x.date, sens: "Dépôt", montant: E.num(c.montant) - frais, ref: "Crédit " + c.num, piece: pc.id });
    S.put("credits", { ...c, statut: "Débloqué", deblocage: x.date, compte: cc, rembCapital: 0, rembInteret: 0, piece: pc.id }); U.toast("Crédit " + c.num + " débloqué (frais de dossier " + U.m(frais) + ")."); };
  const rembForm = async id => { const d = D(); const c = d.credits[id]; const st = etatCredit(c); if (!st.prochaine) throw new Error("Crédit soldé.");
    const du = st.E.filter(x => x.date <= E.today() && x.du > 0).reduce((s, x) => s + x.du, 0) || st.prochaine.du;
    const x = await U.modal({ title: "Remboursement · " + c.num, sub: nomM(d.membres[c.membre]) + " · encours " + U.m(st.encours) + (st.retard ? " · en retard " + U.m(st.retard) + " (" + st.jours + " j)" : ""), w: 560,
      fields: [{ k: "montant", l: "Montant remboursé", t: "num", v: du, req: 1, w: "half" }, { k: "date", l: "Date", t: "date", v: E.today(), w: "half" }, { k: "treso", l: "Caisse", t: "sel", o: M.tresos(), v: caisse(), w: "half" }, { k: "ref", l: "Référence", v: "", w: "half" }], ok: "Encaisser" });
    if (!x) return; let m = E.num(x.montant); if (!(m > 0)) throw new Error("Montant invalide.");
    // imputation échéance par échéance : intérêts puis capital de la plus ancienne échéance non réglée
    let ci = E.num(c.rembInteret), ck = E.num(c.rembCapital), pi = 0, pc = 0, totalDu = 0; const parts = st.E.map(e => { const ui = Math.min(e.interet, ci); ci -= ui; const uk = Math.min(e.capital, ck); ck -= uk; return { ri: e.interet - ui, rc: e.capital - uk }; });
    parts.forEach(p => totalDu += p.ri + p.rc); if (m > totalDu + 0.5) throw new Error("Le montant dépasse le total restant dû (" + U.m(totalDu) + ").");
    for (const p of parts) { if (m <= 0) break; const ai = Math.min(p.ri, m); m -= ai; pi += ai; const ac = Math.min(p.rc, m); m -= ac; pc += ac; }
    const lib = "Remboursement " + c.num + " · " + nomM(d.membres[c.membre]); const L = [{ compte: x.treso, d: pi + pc, c: 0, lib }]; if (pc) L.push({ compte: c.compte, d: 0, c: pc, lib }); if (pi) L.push({ compte: cpt("7021", "702"), d: 0, c: pi, lib: "Intérêts " + c.num });
    piece(jrnT(x.treso), x.date, lib, x.ref || c.num, L);
    const n = { ...c, rembCapital: E.num(c.rembCapital) + pc, rembInteret: E.num(c.rembInteret) + pi }; if (n.rembCapital >= E.num(c.montant) - 0.5) { n.statut = "Soldé"; n.solde = x.date; } S.put("credits", n);
    U.toast("Remboursement : capital " + U.m(pc) + ", intérêts " + U.m(pi) + "."); };
  P.cre = { render(host) {
    const d = D(); const rows = credits().map(c => { const x = c.statut === "Débloqué" ? etatCredit(c) : null; return { id: c.id, num: c.num, mbr: nomM(d.membres[c.membre]), objet: c.objet, montant: E.num(c.montant), taux: c.taux, duree: c.duree, deb: c.deblocage || "", encours: x ? x.encours : 0, retard: x ? x.retard : 0, jours: x ? x.jours : 0, statut: c.statut }; });
    host.innerHTML = A.entete("Crédits", rows.filter(r => r.statut === "Débloqué").length + " crédit(s) en cours · " + rows.filter(r => r.statut === "Demande").length + " demande(s)", [U.btn("+ Demande", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Débloquer", "sec", "deb"), U.btn("Rembourser", "sec", "remb"), U.btn("Tableau d'amortissement", "sec", "ech"), U.btn("Refuser", "ghost", "ref")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "credits", rows, chips: [{ t: "Tous" }, { t: "Demandes", f: r => r.statut === "Demande" }, { t: "En cours", f: r => r.statut === "Débloqué" }, { t: "En retard", f: r => r.retard > 0 }, { t: "Soldés", f: r => r.statut === "Soldé" }],
      cols: [{ k: "num", t: "N°", mono: 1 }, { k: "mbr", t: "Membre" }, { k: "objet", t: "Objet" }, { k: "montant", t: "Montant", al: "r", f: r => U.m(r.montant) }, { k: "taux", t: "Taux", al: "r", f: r => r.taux + " %" }, { k: "duree", t: "Échéances", al: "r" }, { k: "deb", t: "Débloqué le", f: r => r.deb && r.statut !== "Demande" ? U.d(r.deb) : "" }, { k: "encours", t: "Encours", al: "r", f: r => U.m(r.encours) }, { k: "retard", t: "En retard", al: "r", f: r => r.retard ? `<span class="neg">${U.m(r.retard)} · ${r.jours} j</span>` : "" }, { k: "statut", t: "Statut", f: r => `<span class="pill p${r.statut === "Soldé" ? "g" : r.statut === "Débloqué" ? (r.retard ? "r" : "b") : r.statut === "Refusé" ? "n" : "o"}">${U.esc(r.statut)}</span>` }], empty: "Aucun crédit." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (a === "new") { if (await creForm()) A.route(); return; }
      const id = T.one(); if (!id) throw new Error("Sélectionnez un crédit."); const c = d.credits[id];
      if (a === "edit" && await creForm(id)) A.route();
      if (a === "deb") { if (c.statut !== "Demande") throw new Error("Seule une demande peut être débloquée."); await debloquer(id); A.route(); }
      if (a === "remb") { if (c.statut !== "Débloqué") throw new Error("Ce crédit n'est pas en cours."); await rembForm(id); A.route(); }
      if (a === "ref") { if (c.statut !== "Demande") throw new Error("Seule une demande peut être refusée."); if (await U.confirm("Refuser la demande " + c.num + " ?", "Refuser")) { S.put("credits", { ...c, statut: "Refusé" }); A.route(); } }
      if (a === "ech") { const x = c.statut === "Débloqué" || c.statut === "Soldé" ? etatCredit(c).E : echeancier(c); U.imprimer("Tableau d'amortissement " + c.num, `<h2>Tableau d'amortissement · crédit ${U.esc(c.num)}</h2><p>${U.esc(nomM(d.membres[c.membre]))} · ${U.m(c.montant)} à ${c.taux} % l'an · ${c.duree} échéance(s) · ${U.esc(c.methode)}</p><table><tr><th>N°</th><th>Date</th><th class="r">Capital</th><th class="r">Intérêts</th><th class="r">Échéance</th><th class="r">Capital restant</th>${x[0] && "du" in x[0] ? '<th class="r">Reste dû</th>' : ""}</tr>${x.map(e => `<tr><td>${e.n}</td><td>${U.d(e.date)}</td><td class="r">${U.m(e.capital)}</td><td class="r">${U.m(e.interet)}</td><td class="r">${U.m(e.total)}</td><td class="r">${U.m(e.reste)}</td>${"du" in e ? `<td class="r">${U.m(e.du)}</td>` : ""}</tr>`).join("")}</table>`); } });
  } };
  P.rem = { render(host) { P._cre = 1; const d = D(); const auj = E.today();
    const rows = []; credits().filter(c => c.statut === "Débloqué").forEach(c => etatCredit(c).E.filter(e => e.du > 0.5 && e.date <= E.addDays(auj, 30)).forEach(e => rows.push({ id: c.id + ":" + e.n, cid: c.id, num: c.num, mbr: nomM(d.membres[c.membre]), tel: (d.membres[c.membre] || {}).tel || "", n: e.n, date: e.date, du: e.du, retard: e.date < auj })));
    rows.sort((a, b) => a.date < b.date ? -1 : 1);
    host.innerHTML = A.entete("Remboursements", "Échéances échues et à venir (30 jours)", [U.btn("Encaisser", "pri", "enc"), U.btn("Liste de recouvrement", "sec", "print")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "echeances", rows, chips: [{ t: "Toutes" }, { t: "En retard", f: r => r.retard }, { t: "À venir", f: r => !r.retard }], cols: [{ k: "date", t: "Échéance", f: r => `<span class="${r.retard ? "neg" : ""}">${U.d(r.date)}</span>` }, { k: "num", t: "Crédit", mono: 1 }, { k: "mbr", t: "Membre" }, { k: "tel", t: "Téléphone" }, { k: "n", t: "N°", al: "r" }, { k: "du", t: "Montant dû", al: "r", f: r => U.m(r.du) }], foot: R => ["", "", "Total", "", "", U.m(R.reduce((s, r) => s + r.du, 0))], empty: "Aucune échéance." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "print") return U.imprimer("Recouvrement", `<h2>Liste de recouvrement au ${U.d(auj)}</h2><table><tr><th>Échéance</th><th>Crédit</th><th>Membre</th><th>Téléphone</th><th class="r">Dû</th></tr>${rows.map(r => `<tr><td>${U.d(r.date)}</td><td>${U.esc(r.num)}</td><td>${U.esc(r.mbr)}</td><td>${U.esc(r.tel)}</td><td class="r">${U.m(r.du)}</td></tr>`).join("")}</table>`);
      const id = T.one(); if (!id) throw new Error("Sélectionnez une échéance."); await rembForm(id.split(":")[0]); A.route(); });
  } };
  // portefeuille : classement par ancienneté des retards (instruction BCEAO), provision suggérée
  // instructions de la BCEAO applicables aux SFD : un crédit dont une échéance est impayée depuis plus de 3 mois est déclassé en créance
  // en souffrance ; provision du capital restant dû : 40 % de plus de 3 à 6 mois, 80 % de plus de 6 à 12 mois, 100 % au-delà de 12 mois.
  const CLASSES = [[0, 0, "Sain", "", 0], [1, 90, "Impayé de 3 mois au plus (reste en crédits sains)", "", 0], [91, 180, "En souffrance de plus de 3 à 6 mois", "292", 40], [181, 360, "En souffrance de plus de 6 à 12 mois", "293", 80], [361, 1e9, "En souffrance de plus de 12 mois", "294", 100]];
  P.ptf = { render(host) {
    const C = credits().filter(c => c.statut === "Débloqué").map(c => ({ c, x: etatCredit(c) })); const tot = C.reduce((s, y) => s + y.x.encours, 0);
    const lignes = CLASSES.map(([a, b, lib, compte, prov]) => { const L = C.filter(y => y.x.jours >= a && y.x.jours <= b); const enc = L.reduce((s, y) => s + y.x.encours, 0); return { lib, compte, prov, n: L.length, enc, provision: E.round(enc * prov / 100, 0) }; });
    host.innerHTML = A.entete("Portefeuille de crédit", "Encours " + U.m(tot) + " · " + C.length + " crédit(s)", U.btn("Imprimer le portefeuille de crédit", "sec", "print")) +
      M.kpis([["PAR 1", tot ? E.fmt(C.filter(y => y.x.jours > 0).reduce((s, y) => s + y.x.encours, 0) / tot * 100, 2) + " %" : "0 %", "encours avec au moins un jour de retard"], ["PAR 30", tot ? E.fmt(C.filter(y => y.x.jours > 30).reduce((s, y) => s + y.x.encours, 0) / tot * 100, 2) + " %" : "0 %", "norme prudentielle : 3 % au plus", "o"], ["Provisions suggérées", U.m(lignes.reduce((s, l) => s + l.provision, 0)), "à comptabiliser en 299 à la clôture"]]) +
      `<div class="card tcard"><table class="t"><thead><tr><th>Classe</th><th>Compte</th><th class="r">Crédits</th><th class="r">Encours</th><th class="r">Part</th><th class="r">Provision (%)</th><th class="r">Provision</th></tr></thead><tbody>${lignes.map(l => `<tr><td>${U.esc(l.lib)}</td><td class="mono">${l.compte}</td><td class="r">${l.n}</td><td class="r">${U.m(l.enc)}</td><td class="r">${tot ? E.fmt(l.enc / tot * 100, 1) + " %" : ""}</td><td class="r">${l.prov}</td><td class="r">${U.m(l.provision)}</td></tr>`).join("")}</tbody></table></div><p class="mut sm">Un crédit dont une échéance est impayée depuis plus de 3 mois est transféré en créances en souffrance (292 à 294) et provisionné sur son capital restant dû : 40 %, 80 % puis 100 % selon l'ancienneté (instructions de la BCEAO applicables aux SFD). Le PAR 30 reste l'indicateur de suivi du risque.</p>`;
    host.querySelector(".ph .tbtns").insertAdjacentHTML("beforeend", U.btn("Écritures d'inventaire", "pri", "inv"));
    host.onclick = e => A.action(async () => { if (e.target.closest("[data-act=print]")) return U.imprimer("Portefeuille", host.querySelector(".card.tcard").innerHTML);
      if (!e.target.closest("[data-act=inv]")) return; const d = D(); const fin = d.exoFin;
      // au dernier jour de l'exercice : transfert de chaque crédit en souffrance dans sa classe, provision complétée (ou reprise) jusqu'au taux de la classe
      const L = [], P_ = []; let prov = 0;
      for (const { c, x } of C) { const cl = CLASSES.find(k => x.jours >= k[0] && x.jours <= k[1]); if (!cl || !cl[3]) continue; const cpt29 = cpt(cl[3]);
        const soldeCre = E.lignes(d, { brouillons: true }).filter(l => l.compte === c.compte).reduce((s, l) => s + l.d - l.c, 0); if (soldeCre > 0.5) L.push({ compte: cpt29, d: soldeCre, c: 0, lib: "Transfert en souffrance " + c.num }, { compte: c.compte, d: 0, c: soldeCre, lib: "Transfert en souffrance " + c.num });
        prov += E.round(x.encours * cl[4] / 100, 0); P_.push(c.num + " " + cl[4] + " %"); }
      const deja = E.lignes(d, { brouillons: true }).filter(l => /^299/.test(l.compte)).reduce((s, l) => s + l.c - l.d, 0); const dot = E.round(prov - deja, 0);
      if (dot > 0) L.push({ compte: cpt("662", "66"), d: dot, c: 0, lib: "Dotation aux provisions sur créances en souffrance" }, { compte: cpt("299"), d: 0, c: dot, lib: "Provision sur crédits en souffrance" });
      if (dot < 0) L.push({ compte: cpt("299"), d: -dot, c: 0, lib: "Reprise de provision" }, { compte: cpt("763", "76"), d: 0, c: -dot, lib: "Reprise de provisions sur créances en souffrance" });
      if (!L.length) throw new Error("Aucun crédit à déclasser et provision déjà à jour.");
      if (!(await U.confirm("Préparer au " + U.d(fin) + " le transfert des crédits en souffrance (292 à 294) et une " + (dot >= 0 ? "dotation" : "reprise") + " de " + U.m(Math.abs(dot)) + " (provision totale " + U.m(prov) + " : " + P_.join(", ") + ") ? L'écriture est créée en brouillon dans les travaux d'inventaire.", "Préparer"))) return;
      S.assurerComptes(L.map(l => l.compte)); const pc = S.enregistrerPiece({ jrn: E.jrnDefaut(d, "od"), date: fin, lib: "Créances en souffrance et provisions au " + U.d(fin), ref: "INV-SFD", lignes: L, inventaire: "sfd", base: ["créances en souffrance provision", "SFD 29 crédits en souffrance"] }, "brouillon");
      U.toast("Brouillon " + pc.num + " créé : contrôlez-le et validez-le dans Clôture."); });
  } };

  M.reg({ id: "microfinance", secteurs: ["microfinance"],
    groupe: ["mfi", "Microfinance", "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6", [["#", "Membres et épargne"], ["mbm", "Membres"], ["gui", "Guichet (dépôts, retraits)"], ["#", "Crédit"], ["cre", "Crédits"], ["rem", "Remboursements"], ["ptf", "Portefeuille et PAR"]]],
    roles: { "Agent de crédit": ["acc", "mbm", "cre", "rem", "ptf", "txt", "syn"], "Caissier": ["mbm", "gui", "rem"], "Comptable": ["mbm", "gui", "cre", "rem", "ptf"], "Aide-comptable": ["gui", "rem"], "Auditeur": ["mbm", "gui", "cre", "rem", "ptf"] },
    bases: { mbm: ["SFD 571 capital", "SFD 722 cotisations droits d adhésion"], gui: ["SFD 251 dépôts à vue", "pièce justificative"], cre: ["SFD 20 crédits aux membres", "SFD 7021 intérêts", "taux d usure"], rem: ["SFD 7021 intérêts sur crédits"], ptf: ["créances en souffrance provision", "SFD 29 crédits en souffrance"] },
    accueil: accueilMf, lier: lierMf });

  // ======================================================================
  // ============================ COOPÉRATIVE =============================
  // ======================================================================
  const ccCoop = mid => sousCompte(mid + ":cc", cpt("46211", "4621", "462"), nomM(D().membres[mid]));
  const soldeCC = mid => { const c = (D().membres[mid] || {}).sc && D().membres[mid].sc[cpt("46211", "4621", "462")]; if (!c) return 0; return E.lignes(D(), { brouillons: true }).filter(l => l.compte === c).reduce((s, l) => s + l.c - l.d, 0); };
  const accueilCoop = () => { const an = E.today().slice(0, 4); const L = S.vals("collectes").filter(x => x.date.startsWith(an)); const M_ = membres().filter(m => m.coop);
    const du = M_.reduce((s, m) => s + Math.max(0, soldeCC(m.id)), 0);
    return `<div class="card metier"><div class="ch">Coopérative · campagne ${an}</div>
      ${M.kpis([["Coopérateurs", M_.filter(m => m.statut === "Actif").length, M_.filter(m => m.sexe === "F").length + " femmes", "g"], ["Parts sociales", M_.reduce((s, m) => s + E.num(m.parts), 0), "parts libérées"], ["Produits collectés", E.fmt(L.reduce((s, x) => s + E.num(x.qte), 0), 0) + " " + ((L[0] || {}).unite || "kg"), L.length + " livraison(s)"], ["Valeur collectée", U.m(L.reduce((s, x) => s + E.num(x.montant), 0)), "achats aux coopérateurs"], ["Dû aux coopérateurs", U.m(du), "comptes courants 46211", du ? "o" : ""]])}
      <div class="btl">${U.btn("+ Coopérateur", "pri", "cp:cop")}${U.btn("+ Livraison", "sec", "cp:col")}${U.btn("Paiements", "sec", "cp:pay")}${U.btn("Ristournes", "sec", "cp:ris")}</div></div>`; };
  const lierCoop = host => host.addEventListener("click", e => { const b = e.target.closest("[data-act^='cp:']"); if (!b) return; const a = b.dataset.act.slice(3); A.action(async () => { if (a === "cop") { if (await mbrForm(null, { coop: true })) location.hash = "#/cop"; } else if (a === "col") { if (await colForm()) location.hash = "#/col"; } else location.hash = "#/" + a; }); });
  P.cop = { render(host) {
    const rows = membres().filter(m => m.coop).map(m => ({ id: m.id, num: m.num, nom: nomM(m), sexe: m.sexe || "", section: m.section || "", sup: E.num(m.superficie), parts: E.num(m.parts), cap: E.num(m.parts) * E.num(m.valeurPart), livre: S.vals("collectes").filter(x => x.membre === m.id).reduce((s, x) => s + E.num(x.montant), 0), cc: soldeCC(m.id), statut: m.statut || "Actif" }));
    host.innerHTML = A.entete("Coopérateurs", rows.length + " coopérateur(s) · capital libéré " + U.m(rows.reduce((s, r) => s + r.cap, 0)), [U.btn("+ Coopérateur", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Parts sociales", "sec", "parts"), U.btn("Registre des coopérateurs", "sec", "print")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "cooperateurs", rows, sort: 1, cols: [{ k: "num", t: "N°", mono: 1 }, { k: "nom", t: "Coopérateur" }, { k: "sexe", t: "Sexe", al: "c" }, { k: "section", t: "Section" }, { k: "sup", t: "Superficie (ha)", al: "r" }, { k: "parts", t: "Parts", al: "r" }, { k: "cap", t: "Capital libéré", al: "r", f: r => U.m(r.cap) }, { k: "livre", t: "Livraisons", al: "r", f: r => U.m(r.livre) }, { k: "cc", t: "Compte courant", al: "r", f: r => U.m(r.cc) }, { k: "statut", t: "Statut" }], onOpen: id => mbrForm(id, { coop: true }).then(x => x && A.route()), empty: "Aucun coopérateur." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (a === "new") { if (await mbrForm(null, { coop: true })) A.route(); return; }
      if (a === "print") return U.imprimer("Registre des coopérateurs", `<h2>Registre des coopérateurs</h2><table><tr><th>N°</th><th>Coopérateur</th><th>Section</th><th>Adhésion</th><th class="r">Parts</th><th class="r">Capital</th></tr>${rows.map(r => `<tr><td>${U.esc(r.num)}</td><td>${U.esc(r.nom)}</td><td>${U.esc(r.section)}</td><td>${U.d((D().membres[r.id] || {}).adhesion || "")}</td><td class="r">${r.parts}</td><td class="r">${U.m(r.cap)}</td></tr>`).join("")}</table>`);
      const id = T.one(); if (!id) throw new Error("Sélectionnez un coopérateur."); if (a === "edit" && await mbrForm(id, { coop: true })) A.route(); if (a === "parts") { await partsForm(id, true); A.route(); } });
  } };
  // livraison d'un coopérateur : achat au prix fixé par la coopérative, dû sur son compte courant ; le produit entre en stock s'il est suivi
  const colForm = async () => { const d = D(); const M_ = membres().filter(m => m.coop && m.statut === "Actif"); if (!M_.length) throw new Error("Créez d'abord les coopérateurs.");
    const art = S.vals("articles").filter(a => !a._del && !a.service); let cree = null;
    await U.modal({ title: "Livraison de produits", sub: "Collecte : quantité, qualité, prix ; le montant est dû au coopérateur", w: 760,
      fields: [{ k: "membre", l: "Coopérateur", t: "sel", o: M_.map(m => ({ v: m.id, t: m.num + " · " + nomM(m) })), w: "half" }, { k: "date", l: "Date", t: "date", v: E.today(), w: "q" }, { k: "bon", l: "N° du bon de livraison", v: "", w: "q" },
        { k: "produit", l: "Produit", t: "sel", o: [...art.map(a => ({ v: a.id, t: a.des })), { v: "", t: "Autre produit (non suivi en stock)" }], v: (art[0] || {}).id || "", w: "half" }, { k: "libre", l: "Désignation (autre produit)", v: "", w: "half" },
        { k: "qte", l: "Quantité", t: "num", req: 1, w: "q" }, { k: "unite", l: "Unité", v: "kg", w: "q" }, { k: "qualite", l: "Qualité, grade", t: "sel", o: ["1er choix", "2e choix", "Hors norme"], v: "1er choix", w: "q" }, { k: "prix", l: "Prix unitaire", t: "num", req: 1, w: "q" },
        { k: "retenue", l: "Retenue (crédit intrants, frais)", t: "num", v: "", w: "q" }, { k: "cAchat", l: "Compte d'achat", t: "compte", v: cpt("6011", "601"), w: "q" }],
      onSave: v => { const q = E.num(v.qte), p = E.num(v.prix); if (!(q > 0 && p > 0)) return "Quantité et prix obligatoires."; const mt = E.round(q * p, 0), ret = E.num(v.retenue); if (ret > mt) return "La retenue dépasse le montant."; if (!v.produit && !v.libre) return "Désignez le produit.";
        const a = d.articles[v.produit]; const lib = "Livraison " + (a ? a.des : v.libre) + " · " + nomM(d.membres[v.membre]); const cc = ccCoop(v.membre);
        const L = [{ compte: a && a.cAchat ? a.cAchat : v.cAchat, d: mt, c: 0, lib }, { compte: cc, d: 0, c: mt, lib }]; if (ret) L.push({ compte: cc, d: ret, c: 0, lib: "Retenue sur livraison" }, { compte: cpt("4111", "411"), d: 0, c: ret, lib: "Retenue sur livraison" });
        const pc = piece(E.jrnDefaut(d, "achats"), v.date, lib, v.bon || "COLLECTE", L);
        if (a) S.put("mouvements", { date: v.date, article: a.id, type: "Entrée", qte: q, cout: p, ref: v.bon || "Collecte", origine: pc.id, _t: Date.now() });
        cree = S.put("collectes", { membre: v.membre, date: v.date, bon: v.bon, produit: v.produit, des: a ? a.des : v.libre, qte: q, unite: v.unite, qualite: v.qualite, prix: p, montant: mt, retenue: ret, piece: pc.id }).id; } });
    return cree; };
  P.col = { render(host) { const d = D(); const an = E.today().slice(0, 4);
    const rows = S.vals("collectes").map(x => ({ id: x.id, date: x.date, bon: x.bon || "", mbr: nomM(d.membres[x.membre]), des: x.des, qte: E.num(x.qte), unite: x.unite, qual: x.qualite, prix: E.num(x.prix), montant: E.num(x.montant), ret: E.num(x.retenue) })).sort((a, b) => a.date < b.date ? 1 : -1);
    host.innerHTML = A.entete("Collecte des produits", rows.filter(r => r.date.startsWith(an)).length + " livraison(s) en " + an, [U.btn("+ Livraison", "pri", "new"), U.btn("Bon de livraison", "sec", "bon")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "collecte", rows, cols: [{ k: "date", t: "Date", f: r => U.d(r.date) }, { k: "bon", t: "Bon", mono: 1 }, { k: "mbr", t: "Coopérateur" }, { k: "des", t: "Produit" }, { k: "qte", t: "Quantité", al: "r", f: r => E.fmt(r.qte, 0) + " " + U.esc(r.unite) }, { k: "qual", t: "Qualité" }, { k: "prix", t: "Prix", al: "r", f: r => U.m(r.prix) }, { k: "montant", t: "Montant", al: "r", f: r => U.m(r.montant) }, { k: "ret", t: "Retenue", al: "r", f: r => r.ret ? U.m(r.ret) : "" }], foot: R => ["", "", "Total", "", "", "", "", U.m(R.reduce((s, r) => s + r.montant, 0)), U.m(R.reduce((s, r) => s + r.ret, 0))], empty: "Aucune livraison." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (a === "new") { if (await colForm()) A.route(); return; }
      const id = T.one(); if (!id) throw new Error("Sélectionnez une livraison."); const x = d.collectes[id]; U.imprimer("Bon de livraison", `<h2>Bon de livraison ${U.esc(x.bon || "")}</h2><table><tr><td>Date</td><td>${U.d(x.date)}</td></tr><tr><td>Coopérateur</td><td><b>${U.esc(nomM(d.membres[x.membre]))}</b></td></tr><tr><td>Produit</td><td>${U.esc(x.des)} · ${U.esc(x.qualite)}</td></tr><tr><td>Quantité</td><td>${E.fmt(x.qte, 0)} ${U.esc(x.unite)}</td></tr><tr><td>Prix</td><td>${U.m(x.prix)}</td></tr><tr class="bold"><td>Montant</td><td>${U.m(x.montant)}</td></tr>${x.retenue ? `<tr><td>Retenue</td><td>${U.m(x.retenue)}</td></tr><tr class="bold"><td>Net à payer</td><td>${U.m(x.montant - x.retenue)}</td></tr>` : ""}</table><div class="grid2" style="margin-top:30px"><p>Le coopérateur</p><p>Le magasinier</p></div>`); });
  } };
  P.pay = { render(host) { const d = D(); const rows = membres().filter(m => m.coop).map(m => ({ id: m.id, num: m.num, nom: nomM(m), cc: soldeCC(m.id) })).filter(r => Math.abs(r.cc) > 0.5);
    host.innerHTML = A.entete("Paiements aux coopérateurs", "Soldes des comptes courants (46211) : livraisons et ristournes moins les paiements", U.btn("Payer", "pri", "pay")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "paiements", rows, cols: [{ k: "num", t: "N°", mono: 1 }, { k: "nom", t: "Coopérateur" }, { k: "cc", t: "Dû par la coopérative", al: "r", f: r => U.m(r.cc) }], foot: R => ["", "Total", U.m(R.reduce((s, r) => s + r.cc, 0))], empty: "Rien à payer." });
    host.onclick = e => A.action(async () => { if (!e.target.closest("[data-act=pay]")) return; const id = T.one(); if (!id) throw new Error("Sélectionnez un coopérateur."); const r = rows.find(x => x.id === id);
      const x = await U.modal({ title: "Payer " + r.nom, w: 520, fields: [{ k: "montant", l: "Montant", t: "num", v: r.cc, req: 1, w: "half" }, { k: "date", l: "Date", t: "date", v: E.today(), w: "half" }, { k: "treso", l: "Payé par", t: "sel", o: M.tresos(), v: caisse(), w: "half" }, { k: "ref", l: "Référence", v: "", w: "half" }], ok: "Payer", onSave: v => { if (!(E.num(v.montant) > 0) || E.num(v.montant) > r.cc + 0.5) return "Montant invalide (dû : " + U.m(r.cc) + ")."; } });
      if (!x) return; const cc = ccCoop(id); piece(jrnT(x.treso), x.date, "Paiement " + r.nom, x.ref || r.num, [{ compte: cc, d: E.num(x.montant), c: 0, lib: "Paiement " + r.nom }, { compte: x.treso, d: 0, c: E.num(x.montant), lib: "Paiement " + r.nom }]); U.toast("Paiement comptabilisé."); A.route(); });
  } };
  // ristournes votées par l'AG : réparties au prorata des livraisons de la campagne, portées au compte courant
  P.ris = { render(host) { const d = D(); const st = P._ris || (P._ris = { an: String(+E.today().slice(0, 4) - 1) });
    const L = S.vals("collectes").filter(x => x.date.startsWith(st.an)); const par = {}; L.forEach(x => par[x.membre] = (par[x.membre] || 0) + E.num(x.montant)); const tot = Object.values(par).reduce((s, v) => s + v, 0);
    const deja = S.vals("pieces").some(p => p.ref === "RIST-" + st.an);
    host.innerHTML = A.entete("Ristournes", "Répartition au prorata des livraisons de la campagne " + st.an, `<input id="ra" class="inl" value="${st.an}" style="width:70px"> ` + U.btn("Répartir et comptabiliser", "pri", "rep")) +
      `<div class="card tcard"><table class="t"><thead><tr><th>Coopérateur</th><th class="r">Livraisons</th><th class="r">Part</th></tr></thead><tbody>${Object.entries(par).map(([m, v]) => `<tr><td>${U.esc(nomM(d.membres[m]))}</td><td class="r">${U.m(v)}</td><td class="r">${E.fmt(v / tot * 100, 2)} %</td></tr>`).join("") || `<tr><td colspan="3" class="empty">Aucune livraison en ${st.an}.</td></tr>`}</tbody></table></div>${deja ? `<div class="banner info">Les ristournes ${st.an} sont déjà comptabilisées.</div>` : ""}`;
    host.querySelector("#ra").onchange = e => { if (/^\d{4}$/.test(e.target.value)) { st.an = e.target.value; A.route(); } };
    host.onclick = e => A.action(async () => { if (!e.target.closest("[data-act=rep]")) return; if (!tot) throw new Error("Aucune livraison à prendre en compte."); if (deja) throw new Error("Ristournes " + st.an + " déjà comptabilisées.");
      const x = await U.modal({ title: "Ristournes " + st.an, sub: "Montant voté par l'assemblée générale", w: 560, fields: [{ k: "montant", l: "Montant total des ristournes", t: "num", req: 1, w: "half" }, { k: "date", l: "Date de l'AG", t: "date", v: E.today(), w: "half" }, { k: "debit", l: "Compte débité (affectation du résultat)", t: "compte", v: cpt("1301", "130", "121", "12"), w: "full" }], ok: "Répartir et comptabiliser" });
      if (!x) return; const T_ = E.num(x.montant); if (!(T_ > 0)) throw new Error("Montant invalide."); const ent = Object.entries(par); let reste = T_;
      const lignes = [{ compte: x.debit, d: T_, c: 0, lib: "Ristournes " + st.an }]; ent.forEach(([m, v], i) => { const part = i === ent.length - 1 ? reste : E.round(T_ * v / tot, 0); reste -= part; lignes.push({ compte: ccCoop(m), d: 0, c: part, lib: "Ristourne " + st.an + " · " + nomM(d.membres[m]) }); });
      piece(jrnOD(), x.date, "Ristournes " + st.an, "RIST-" + st.an, lignes); U.toast("Ristournes réparties sur " + ent.length + " compte(s) courant(s)."); A.route(); });
  } };
  M.reg({ id: "cooperative", secteurs: ["cooperative"],
    groupe: ["coop", "Coopérative", "M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6", [["#", "Coopérateurs"], ["cop", "Coopérateurs et parts"], ["#", "Campagne"], ["col", "Collecte des produits"], ["pay", "Paiements"], ["ris", "Ristournes"]]],
    roles: { "Magasinier": ["acc", "col", "stk", "txt", "syn"], "Trésorier": ["acc", "cop", "pay", "ris", "reg", "txt", "syn"], "Comptable": ["cop", "col", "pay", "ris"], "Caissier": ["pay"], "Aide-comptable": ["col", "pay"], "Auditeur": ["cop", "col", "pay", "ris"] },
    bases: { cop: ["parts sociales coopérative", "SYSCOHADA 1013 capital"], col: ["SYSCOHADA 601 achats", "CGI art. 229"], pay: ["SYSCOHADA 462 associés comptes courants"], ris: ["ristournes coopérative", "affectation du résultat"] },
    accueil: accueilCoop, lier: lierCoop });
})();

/* NexaCompta — Reports à nouveau : bilan d'ouverture (journal AN) saisi, importé ou généré à la clôture,
   contrôles de concordance avec la clôture N-1, aperçu des à-nouveaux de l'exercice suivant, affectation du résultat */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES;
  const d = () => S.cur;
  const st = P._ran || (P._ran = { detail: "piece" });
  const MODES = [["piece", "Pièce par pièce (tiers non soldés)"], ["tiers", "Solde par tiers"], ["compte", "Solde par compte"]];
  const piecesAN = D => Object.values(D.pieces).filter(p => !p._del && p.jrn === "AN" && p.date === D.exoDebut).sort((a, b) => a.num < b.num ? -1 : 1);
  const tot = ls => ls.reduce((t, l) => [t[0] + E.num(l.d), t[1] + E.num(l.c)], [0, 0]);
  const origine = p => (p.origine && p.origine.type) || "Saisie";
  const dernierClos = D => (D.exercicesClos || []).slice(-1)[0] || null;
  const nomTiers = (D, t) => t ? ((D.tiers[t] || {}).nom || t) : "";
  const tableLignes = (D, ls, max) => {
    const L = max ? ls.slice(0, max) : ls; const [td, tc] = tot(ls);
    return `<table class="t"><thead><tr><th>Compte</th><th>Intitulé</th><th>Tiers</th><th>Libellé</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>
      ${L.map(l => `<tr><td class="mono">${U.esc(l.compte)}</td><td>${U.esc(E.libCompte(D, l.compte))}</td><td>${U.esc(nomTiers(D, l.tiers))}</td><td>${U.esc(l.lib || "")}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td></tr>`).join("")}
      ${max && ls.length > max ? `<tr><td colspan="6" class="mut c">… ${ls.length - max} ligne(s) de plus (export CSV pour tout voir)</td></tr>` : ""}
      <tr class="tot"><td colspan="4">${ls.length} ligne(s)${Math.abs(td - tc) < 0.01 ? " · équilibré" : ` · <span class="neg">écart ${U.m(td - tc)}</span>`}</td><td class="r">${U.m(td)}</td><td class="r">${U.m(tc)}</td></tr></tbody></table>`;
  };
  // concordance : à-nouveaux de l'exercice en cours ↔ soldes de clôture de l'exercice précédent (par compte)
  const concordance = (D) => {
    const last = dernierClos(D); if (!last) return null;
    const attendu = {}; const r = E.reportANouveau({ ...D, exoDebut: last.debut, exoFin: last.fin, exercicesClos: (D.exercicesClos || []).slice(0, -1) }, { detail: "compte" });
    for (const l of r.lignes) attendu[l.compte] = (attendu[l.compte] || 0) + l.d - l.c;
    const reel = {}; for (const p of piecesAN(D)) for (const l of p.lignes) reel[l.compte] = (reel[l.compte] || 0) + E.num(l.d) - E.num(l.c);
    const ecarts = [...new Set([...Object.keys(attendu), ...Object.keys(reel)])].map(c => ({ compte: c, attendu: E.round(attendu[c] || 0, 2), reel: E.round(reel[c] || 0, 2) })).filter(x => Math.abs(x.attendu - x.reel) >= 0.01).sort((a, b) => a.compte < b.compte ? -1 : 1);
    return { last, ecarts, resultat: r.resultat };
  };

  P.ran = { render(host) {
    const D = d(); const AN = piecesAN(D); const lignesAN = AN.flatMap(p => p.lignes); const [td, tc] = tot(lignesAN);
    const conc = concordance(D); const ca = E.comptesAffectation(D);
    const sol = c => -E.solde(D, [c], D.exoFin); // solde créditeur
    const resInst = E.round(sol(ca.resB) + (ca.resP !== ca.resB ? sol(ca.resP) : 0), 2), ranAnt = E.round(sol(ca.ranC) + (ca.ranD !== ca.ranC ? sol(ca.ranD) : 0), 2);
    const prev = E.reportANouveau(D, { detail: st.detail });
    const affDeja = Object.values(D.pieces).some(p => !p._del && p.origine && p.origine.type === "Affectation du résultat" && p.date >= D.exoDebut && p.date <= D.exoFin);
    host.innerHTML = A.entete("Reports à nouveau", "Bilan d'ouverture de l'exercice " + U.d(D.exoDebut) + " – " + U.d(D.exoFin) + " · journal AN au " + U.d(D.exoDebut),
      [U.btn("Saisir des à-nouveaux", "pri", "saisir"), U.btn("Importer une balance N-1", "sec", "import"), conc ? U.btn("Régénérer depuis la clôture", "sec", "regen") : ""].join("")) +
      `<div class="kpis">
        <div class="card kpi"><small>À-nouveaux de l'exercice</small><b>${AN.length} pièce(s)</b><span>${lignesAN.length} ligne(s) · ${AN.map(origine).filter((x, i, a) => a.indexOf(x) === i).join(", ") || "aucune"}</span></div>
        <div class="card kpi ${Math.abs(td - tc) >= 0.01 ? "alerte" : ""}"><small>Bilan d'ouverture</small><b>${U.m(td)}</b><span>${Math.abs(td - tc) < 0.01 ? (AN.length ? "Équilibré (débit = crédit)" : "Aucun à-nouveau") : "Déséquilibré : écart " + U.m(td - tc)}</span></div>
        <div class="card kpi"><small>Résultat en instance d'affectation (${U.esc(ca.resB)}${ca.resP !== ca.resB ? "/" + U.esc(ca.resP) : ""})</small><b class="${resInst < 0 ? "neg" : ""}">${U.m(resInst)}</b><span>${Math.abs(resInst) < 0.01 ? (affDeja ? "Affecté" : "Rien à affecter") : resInst > 0 ? "Bénéfice à affecter" : "Perte à affecter"}</span></div>
        <div class="card kpi"><small>Report à nouveau (${U.esc(ca.ranC)}${ca.ranD !== ca.ranC ? "/" + U.esc(ca.ranD) : ""})</small><b class="${ranAnt < 0 ? "neg" : ""}">${U.m(ranAnt)}</b><span>${ranAnt >= 0 ? "créditeur" : "débiteur"}</span></div>
      </div>
      ${conc ? (conc.ecarts.length ? `<div class="banner warn">Les à-nouveaux ne concordent pas avec la clôture de l'exercice ${U.d(conc.last.debut)} – ${U.d(conc.last.fin)} sur ${conc.ecarts.length} compte(s) : ${conc.ecarts.slice(0, 6).map(x => U.esc(x.compte) + " (attendu " + U.m(x.attendu) + ", repris " + U.m(x.reel) + ")").join(" ; ")}${conc.ecarts.length > 6 ? "…" : ""}. Cliquez sur « Régénérer depuis la clôture » pour les refaire.</div>`
        : `<div class="banner info">Concordance vérifiée : les à-nouveaux reprennent exactement les soldes de clôture de l'exercice ${U.d(conc.last.debut)} – ${U.d(conc.last.fin)} (résultat ${U.m(conc.resultat)} porté en ${U.esc(conc.resultat >= 0 ? ca.resB : ca.resP)}).</div>`)
        : (AN.length ? "" : `<div class="banner info"><b>Reprise d'un dossier ?</b> Saisissez le bilan de clôture de l'exercice précédent comme à-nouveaux (comptes de bilan, classes 1 à 5), ou importez la balance N-1 de votre ancien logiciel. Le résultat N-1 non encore affecté va en ${U.esc(ca.resB)} (bénéfice) ou ${U.esc(ca.resP)} (perte).</div>`)}
      ${Math.abs(resInst) >= 0.01 ? `<div class="card form"><div class="tbar2"><div class="grow"><b>Affectation du résultat</b><br><span class="mut sm">Après l'assemblée générale qui approuve les comptes, passez l'écriture d'affectation : réserve légale, réserves, dividendes, report à nouveau.</span></div>${U.btn("Affecter le résultat", "pri", "affecter")}</div></div>` : ""}
      <h3 class="h3s">Pièces d'à-nouveaux de l'exercice</h3>
      <div class="card tcard"><table class="t"><thead><tr><th>Pièce</th><th>Origine</th><th>Libellé</th><th class="r">Lignes</th><th class="r">Débit</th><th class="r">Crédit</th><th></th></tr></thead><tbody>
        ${AN.map(p => { const [a, b] = tot(p.lignes); return `<tr><td class="mono">${U.esc(p.num)}</td><td>${U.esc(origine(p))}</td><td>${U.esc(p.lib || "")}</td><td class="r">${p.lignes.length}</td><td class="r">${U.m(a)}</td><td class="r">${U.m(b)}</td><td class="r">${U.btn("Voir", "ghost sm", "voir:" + p.id)}${U.btn("Modifier", "ghost sm", "mod:" + p.id)}${U.btn("Supprimer", "ghost sm", "sup:" + p.id)}</td></tr>`; }).join("") || `<tr><td colspan="7" class="mut c">Aucune écriture d'à-nouveau pour cet exercice.</td></tr>`}</tbody></table></div>
      <h3 class="h3s">À-nouveaux de l'exercice suivant <small class="mut">(aperçu de ce que créera la clôture au ${U.d(prev.date)})</small></h3>
      <div class="card form"><div class="tbar2"><label class="lab">Détail des comptes de tiers</label><select id="mode" class="inl">${MODES.map(([k, t]) => `<option value="${k}" ${k === st.detail ? "selected" : ""}>${t}</option>`).join("")}</select><span class="grow"></span>${U.btn("Exporter (CSV)", "sec", "csvprev")}${U.btn("Imprimer les reports à nouveau", "sec", "printprev")}</div>
        <p class="mut sm">Procédure : les comptes de charges et de produits (classes 6, 7, 8) sont soldés dans le résultat de l'exercice ; les comptes de bilan (classes 1 à 5) sont repris au ${U.d(prev.date)} au journal AN. Les comptes de tiers lettrables sont repris par opération non soldée, ce qui permet de lettrer les règlements de l'exercice suivant. Résultat de l'exercice : <b>${U.m(prev.resultat)}</b>, repris en ${U.esc(prev.resultat >= 0 ? ca.resB : ca.resP)}.</p>
        <div class="tscroll">${tableLignes(D, prev.lignes, 300)}</div></div>`;
    host.querySelector("#mode").onchange = e => { st.detail = e.target.value; A.route(); };
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      const [k, id] = a.split(":");
      if (k === "voir") { location.hash = "#/sai/" + id; return; }
      if (k === "mod") return saisir(D, id);
      if (k === "sup") {
        const p = D.pieces[id]; if (p.lignes.some(l => l.lettre)) throw new Error("Des lignes de cette pièce sont lettrées : délettrez-les d'abord.");
        if (E.verrou(D) && p.date <= E.verrou(D)) throw new Error("Période clôturée.");
        if (!(await U.confirm("Supprimer la pièce d'à-nouveaux " + p.num + " (" + p.lignes.length + " lignes) ?", "Supprimer", true))) return;
        S.del("pieces", id); const clos = (D.exercicesClos || []).map(x => x.pieceAN === id ? { ...x, pieceAN: "" } : x); S.setMeta({ exercicesClos: clos }); U.toast("Pièce supprimée."); A.route(); return;
      }
      if (a === "saisir") return saisir(D);
      if (a === "import") return importer(D);
      if (a === "regen") return regenerer(D);
      if (a === "affecter") return affecter(D, resInst, ranAnt);
      if (a === "csvprev") return U.csv("a-nouveaux_" + prev.date, [["Compte", "Intitulé", "Tiers", "Libellé", "Débit", "Crédit"], ...prev.lignes.map(l => [l.compte, E.libCompte(D, l.compte), nomTiers(D, l.tiers), l.lib, l.d, l.c])]);
      if (a === "printprev") return U.imprimer("À-nouveaux au " + U.d(prev.date), `<p><b>${U.esc(D.nom)}</b> · exercice clos le ${U.d(D.exoFin)} · journal AN au ${U.d(prev.date)}</p>` + tableLignes(D, prev.lignes));
    });
  } };

  // ---------- saisie directe (ou modification) d'une pièce d'à-nouveaux ----------
  const saisir = async (D, id, init) => {
    const old = id ? D.pieces[id] : null;
    if (old && E.verrou(D) && old.date <= E.verrou(D)) throw new Error("Période clôturée : lecture seule.");
    if (old && old.lignes.some(l => l.lettre)) throw new Error("Des lignes de cette pièce sont lettrées : délettrez-les avant de la modifier.");
    const L = (init || (old ? old.lignes : [])).map(l => ({ compte: l.compte, tiers: l.tiers || "", lib: l.lib || "", d: E.num(l.d) || "", c: E.num(l.c) || "" }));
    while (L.length < 6) L.push({ compte: "", tiers: "", lib: "", d: "", c: "" });
    const ca = E.comptesAffectation(D);
    const rows = () => L.map((l, i) => `<tr data-i="${i}"><td><div class="ref-input"><input class="cell mono" data-f="compte" list="dl-comptes" value="${U.esc(l.compte)}"><button type="button" class="ref-add" data-act="createRanAccount:${i}" title="Créer un compte sans fermer la saisie">+</button></div></td><td class="mut sm lcpt">${U.esc(E.libCompte(D, l.compte))}</td><td><div class="ref-input"><input class="cell" data-f="tiers" list="dl-tiers" value="${U.esc(l.tiers)}"><button type="button" class="ref-add" data-act="createRanTiers:${i}" title="Créer un tiers sans fermer la saisie">+</button></div></td><td><input class="cell w" data-f="lib" value="${U.esc(l.lib)}"></td><td><input class="cell r" data-f="d" inputmode="decimal" value="${U.esc(String(l.d))}"></td><td><input class="cell r" data-f="c" inputmode="decimal" value="${U.esc(String(l.c))}"></td><td><button class="xbtn" data-rm="${i}">✕</button></td></tr>`).join("");
    const lire = md => md.querySelectorAll("#ang tr[data-i]").forEach(tr => { const l = L[+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach(x => l[x.dataset.f] = x.value.trim()); });
    const majTot = md => { const ls = L.filter(l => l.compte || E.num(l.d) || E.num(l.c)); const [a, b] = tot(ls); const e = E.round(a - b, 2);
      md.querySelector("#antot").innerHTML = `Débit <b>${U.m(a)}</b> · Crédit <b>${U.m(b)}</b> · ${Math.abs(e) < 0.01 ? '<span class="pos">équilibré</span>' : `<span class="neg">écart ${U.m(e)}</span> ${U.btn("Solder sur le résultat (" + (e > 0 ? ca.resB : ca.resP) + ")", "ghost sm", "solder")}`}`;
      md.querySelectorAll("#ang tr[data-i]").forEach(tr => { const c = tr.querySelector(".lcpt"); if (c) c.textContent = E.libCompte(D, L[+tr.dataset.i].compte); }); };
    let fait = false;
    await U.modal({ title: old ? "À-nouveaux " + old.num : "Saisir des à-nouveaux", sub: "Journal AN au " + U.d(D.exoDebut) + " · comptes de bilan uniquement (classes 1 à 5)", w: 1080,
      fields: [{ k: "lib", l: "Libellé de la pièce", v: old ? old.lib : "Bilan d'ouverture au " + U.d(D.exoDebut), w: "full" }],
      after: `<p class="mut sm">Reprenez le solde de chaque compte de bilan à la clôture précédente : soldes débiteurs au débit, soldes créditeurs au crédit. Pour les clients et fournisseurs, une ligne par tiers (ou par facture non réglée, pour pouvoir lettrer les règlements). Le résultat N-1 non encore affecté va en ${U.esc(ca.resB)} (bénéfice, au crédit) ou ${U.esc(ca.resP)} (perte, au débit).</p>
        <div class="tscroll"><table class="t ed"><thead><tr><th style="width:110px">Compte</th><th style="width:170px">Intitulé</th><th style="width:140px">Tiers</th><th>Libellé</th><th class="r" style="width:130px">Débit</th><th class="r" style="width:130px">Crédit</th><th></th></tr></thead><tbody id="ang">${rows()}</tbody></table></div>
        <div class="btl">${U.btn("+ 5 lignes", "ghost sm", "add")}<span class="grow"></span><span id="antot"></span></div>`,
      ok: old ? "Enregistrer" : "Valider les à-nouveaux",
      onChange: (k, v, md) => { if (!md._an) { md._an = 1; md.querySelector("#ang").addEventListener("input", () => { lire(md); majTot(md); }); majTot(md); } },
      onAction: async (a, md) => { lire(md);
        if (a.startsWith("createRanAccount:")) { const i = +a.split(":")[1], id = await P.compteForm(null, { keepParent: true }); if (id) L[i].compte = id; md.querySelector("#ang").innerHTML = rows(); majTot(md); md.querySelector(`#ang tr[data-i="${i}"] [data-f=compte]`).focus(); return; }
        if (a.startsWith("createRanTiers:")) { const i = +a.split(":")[1], id = await P.tiersForm(null, { type: "Autre", keepParent: true }); if (id) L[i].tiers = id; md.querySelector("#ang").innerHTML = rows(); majTot(md); md.querySelector(`#ang tr[data-i="${i}"] [data-f=tiers]`).focus(); return; }
        if (a === "add") for (let i = 0; i < 5; i++) L.push({ compte: "", tiers: "", lib: "", d: "", c: "" });
        if (a === "solder") { const ls = L.filter(l => l.compte || E.num(l.d) || E.num(l.c)); const [x, y] = tot(ls); const e = E.round(x - y, 2); if (Math.abs(e) >= 0.01) { const vide = L.find(l => !l.compte && !E.num(l.d) && !E.num(l.c)); const ln = { compte: e > 0 ? ca.resB : ca.resP, tiers: "", lib: "Résultat N-1 en instance d'affectation", d: e < 0 ? -e : "", c: e > 0 ? e : "" }; if (vide) Object.assign(vide, ln); else L.push(ln); } }
        md.querySelector("#ang").innerHTML = rows(); majTot(md); },
      onClick: (e, md) => { const b = e.target.closest("[data-rm]"); if (!b) return; lire(md); L.splice(+b.dataset.rm, 1); md.querySelector("#ang").innerHTML = rows(); majTot(md); },
      onSave: (v, act, md) => {
        lire(md); const ls = L.filter(l => l.compte || E.num(l.d) || E.num(l.c)).map(l => ({ ...l, compte: l.compte.split(/\s/)[0], d: E.round(E.num(l.d), 2), c: E.round(E.num(l.c), 2) }));
        if (!ls.length) return "Aucune ligne saisie.";
        for (const [i, l] of ls.entries()) { if (!l.compte) return "Ligne " + (i + 1) + " : compte manquant."; if (!E.compteValide(D, l.compte) && !E.parentConnu(D, l.compte)) return "Ligne " + (i + 1) + " : compte « " + l.compte + " » inconnu du plan."; if (l.d < 0 || l.c < 0) return "Ligne " + (i + 1) + " : montant négatif."; if (!l.d && !l.c) return "Ligne " + (i + 1) + " : montant manquant."; if (l.tiers && !D.tiers[l.tiers]) return "Ligne " + (i + 1) + " : tiers « " + l.tiers + " » inconnu (code tiers)."; }
        const err = E.verifierAN(D, ls); if (err.length) return err[0];
        if (E.verrou(D) && D.exoDebut <= E.verrou(D)) return "Période clôturée.";
        S.assurerComptes(ls.map(l => l.compte));
        const pc = { ...(old || {}), jrn: "AN", date: D.exoDebut, lib: v.lib || "À-nouveaux", lignes: ls, origine: (old && old.origine) || { type: init ? "Import de balance" : "Saisie des à-nouveaux" } };
        const e2 = E.verifierPiece(D, pc); if (e2.length) return e2[0];
        S.enregistrerPiece(pc, "valide"); fait = true; return true;
      } });
    if (fait) { U.majDatalists(); U.toast("À-nouveaux enregistrés."); A.route(); }
  };

  // ---------- import d'une balance N-1 (CSV de l'ancien logiciel) ----------
  const importer = async (D) => {
    const f = await U.lireFichier(".csv,.txt,.tsv"); if (!f) return;
    const bal = window.LIASSE.lireBalance(f.texte);
    const ls = bal.lignes.filter(l => !E.estGestion(l.compte, D) && (l.d || l.c));
    const res = bal.lignes.filter(l => E.estGestion(l.compte, D)).reduce((t, l) => t + l.d - l.c, 0);
    if (!ls.length) throw new Error("Aucun solde de compte de bilan trouvé dans ce fichier.");
    const ca = E.comptesAffectation(D);
    const L = ls.map(l => ({ compte: l.compte, lib: "À-nouveau " + (l.lib || ""), d: l.d, c: l.c }));
    if (Math.abs(res) >= 0.01) L.push({ compte: res < 0 ? ca.resB : ca.resP, lib: "Résultat N-1 en instance d'affectation", d: res > 0 ? res : 0, c: res < 0 ? -res : 0 });
    U.toast(L.length + " ligne(s) lues" + (bal.ignore ? ", " + bal.ignore + " ignorée(s)" : "") + (Math.abs(res) >= 0.01 ? " · comptes de gestion soldés dans le résultat" : "") + " : vérifiez puis validez.");
    return saisir(D, null, L);
  };

  // ---------- régénération depuis l'exercice clos ----------
  const regenerer = async (D) => {
    const last = dernierClos(D); if (!last) throw new Error("Aucun exercice clos dans NexaCompta.");
    const AN = piecesAN(D).filter(p => origine(p) === "Clôture");
    if (AN.some(p => p.lignes.some(l => l.lettre))) throw new Error("Des lignes d'à-nouveaux sont déjà lettrées avec des règlements : délettrez-les d'abord.");
    const v = await U.modal({ title: "Régénérer les à-nouveaux", sub: "Depuis la clôture du " + U.d(last.fin), w: 560, fields: [{ k: "detail", l: "Détail des comptes de tiers", t: "sel", o: MODES.map(([v, t]) => ({ v, t })), v: st.detail, w: "full" }], ok: "Régénérer" });
    if (!v) return;
    const Dp = { ...D, exoDebut: last.debut, exoFin: last.fin, exercicesClos: (D.exercicesClos || []).slice(0, -1) };
    const r = E.reportANouveau(Dp, { detail: v.detail });
    if (!r.equilibre) throw new Error("Les soldes de clôture ne sont pas équilibrés (écart " + U.m(r.td - r.tc) + ") : vérifiez les pièces de l'exercice clos.");
    for (const p of AN) S.del("pieces", p.id);
    S.assurerComptes(r.lignes.map(l => l.compte));
    const pc = S.enregistrerPiece({ jrn: "AN", date: D.exoDebut, lib: "À-nouveaux au " + U.d(D.exoDebut), lignes: r.lignes, origine: { type: "Clôture", num: last.fin } }, "valide");
    const clos = (D.exercicesClos || []).slice(); clos[clos.length - 1] = { ...last, pieceAN: pc.id, detailAN: v.detail }; S.setMeta({ exercicesClos: clos });
    st.detail = v.detail; U.toast("À-nouveaux régénérés : " + r.lignes.length + " ligne(s), pièce " + pc.num + "."); A.route();
  };

  // ---------- affectation du résultat ----------
  const affecter = async (D, resultat, ranAnt) => {
    const ca = E.comptesAffectation(D); const dec = E.dec(D);
    const legale0 = resultat > 0 ? E.reserveLegaleSuggeree(D, resultat, ranAnt) : 0;
    const tauxDiv = (D.fiscal && D.fiscal.irvm != null) ? D.fiscal.irvm : (D.pays === "BJ" ? 10 : 0);
    let fait = false;
    const apercu = (v) => { const r = E.affectationResultat(D, { ...v, resultat, ranAnterieur: ranAnt, exercice: String(+D.exoDebut.slice(0, 4) - 1) });
      return `${r.err.length ? `<p class="err">${U.esc(r.err[0])}</p>` : ""}${tableLignes(D, r.lignes)}<p class="mut sm">Nouveau report à nouveau : <b>${U.m(r.nouveauRan)}</b>${E.num(v.dividendes) ? " · dividendes nets " + U.m(r.net) + " · impôt retenu " + U.m(r.impot) : ""}</p>`; };
    await U.modal({ title: "Affectation du résultat", sub: (resultat >= 0 ? "Bénéfice" : "Perte") + " de " + U.m(Math.abs(resultat)) + " · report à nouveau antérieur " + U.m(ranAnt), w: 980,
      fields: [{ k: "date", l: "Date de l'assemblée (écriture)", t: "date", v: E.today() > D.exoFin ? D.exoFin : E.today() < D.exoDebut ? D.exoDebut : E.today(), req: 1, w: "q" }, { k: "ref", l: "Référence (PV de l'AG)", v: "", w: "q" },
        ...(resultat > 0 ? [{ k: "legale", l: "Réserve légale (" + ca.legale + ")", t: "num", v: legale0, w: "q", h: "10 % du bénéfice (diminué des pertes antérieures) jusqu'à 20 % du capital" }, { k: "statut", l: "Réserves statutaires (" + ca.statut + ")", t: "num", v: 0, w: "q" }, { k: "facult", l: "Réserves facultatives (" + ca.facult + ")", t: "num", v: 0, w: "q" }]
          : [{ k: "imputReserves", l: "Perte imputée sur les réserves (" + ca.facult + ")", t: "num", v: 0, w: "q" }]),
        { k: "dividendes", l: "Dividendes bruts (" + ca.divid + ")", t: "num", v: 0, w: "q" }, { k: "tauxImpotDiv", l: "Retenue sur dividendes (%) (" + ca.impot + ")", t: "num", v: tauxDiv, w: "q", h: "IRVM / IRCM selon le pays" }],
      after: `<div class="ch2">Écriture d'affectation</div><div id="affp"></div>`, ok: "Comptabiliser l'affectation",
      onChange: (k, v, md) => { const vals = U.formVals(md); md.querySelector("#affp").innerHTML = apercu(vals); },
      onSave: (v) => {
        const r = E.affectationResultat(D, { ...v, resultat, ranAnterieur: ranAnt, exercice: String(+D.exoDebut.slice(0, 4) - 1) });
        if (r.err.length) return r.err[0];
        if (v.date < D.exoDebut || v.date > D.exoFin) return "La date doit être dans l'exercice ouvert.";
        const ecr = { jrn: E.jrnDefaut(D, "od"), date: v.date, lib: r.lib, lignes: r.lignes };
        S.assurerComptes(ecr.lignes.map(l => l.compte)); const err = E.verifierPiece(D, ecr); if (err.length) return err[0];
        S.posterAuto(ecr, { type: "Affectation du résultat", num: v.ref || D.exoDebut.slice(0, 4) }); fait = true; return true;
      } });
    if (fait) { U.toast("Affectation du résultat comptabilisée."); A.route(); }
  };
})();

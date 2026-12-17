/* NexaCompta — pages de gestion : journaux, plan comptable, rapprochement bancaire */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES;
  const d = () => S.cur;

  // ================= JOURNAUX =================
  P.jrn = { render(host) {
    const D = d(); const par = {}; const der = {}; const mt = {};
    for (const l of E.lignes(D)) if (E.dansExo(D, l.date, S.consultation)) { const x = mt[l.jrn] = mt[l.jrn] || { d: 0, c: 0 }; x.d += l.d; x.c += l.c; }
    for (const p of S.vals("pieces").filter(p => E.dansExo(D, p.date, S.consultation))) { par[p.jrn] = (par[p.jrn] || 0) + 1; if (!der[p.jrn] || p.date > der[p.jrn]) der[p.jrn] = p.date; }
    const rows = E.journaux(D, true).map(j => ({ ...j, nb: par[j.code] || 0, d: (mt[j.code] || {}).d || 0, c: (mt[j.code] || {}).c || 0, der: der[j.code] || "", st: j.actif === false ? "Inactif" : "Actif" }));
    const per = P.periode("jrn");
    host.innerHTML = A.entete("Journaux", "Codes journaux utilisés pour la saisie et les écritures automatiques", [U.btn("+ Nouveau journal", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Activer / désactiver", "sec", "tog"), U.btn("Consulter / imprimer", "sec", "voir"), U.btn("Journal centralisateur", "sec", "centr"), U.btn("Supprimer", "dan", "del")].join("")) +
      `<div id="tb"></div><div class="card form"><div class="ch">Journaux utilisés automatiquement</div><p class="mut sm">Les factures, la paie et les opérations générées (amortissements, variation de stock, cessions) sont passées dans ces journaux. Les règlements vont dans le journal de trésorerie rattaché au compte de banque ou de caisse choisi.</p><div class="fg">${[["ventes", "Factures de vente", "Ventes"], ["achats", "Factures d'achat", "Achats"], ["paie", "Bulletins de paie", null], ["od", "Opérations diverses générées", null]].map(([k, l, t]) => U.field({ k, l, t: "sel", o: E.journaux(D).filter(j => !t || j.type === t || j.type === "Opérations diverses").filter(j => j.type !== "À-nouveaux" && j.type !== "Trésorerie").map(j => ({ v: j.code, t: j.code + " – " + j.lib })), v: E.jrnDefaut(D, k), w: "q" })).join("")}</div><div class="actions"><span class="grow"></span>${U.btn("Enregistrer", "pri", "savedef")}</div></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "journaux", rows, search: false, cols: [{ k: "code", t: "Code", mono: 1 }, { k: "lib", t: "Libellé" }, { k: "type", t: "Type" }, { k: "compte", t: "Compte de trésorerie", mono: 1, f: r => r.compte ? U.esc(r.compte + " – " + E.libCompte(D, r.compte)) : "" }, { k: "nb", t: "Pièces", al: "r" }, { k: "d", t: "Total débit", al: "r", f: r => U.mz(r.d) }, { k: "c", t: "Total crédit", al: "r", f: r => U.mz(r.c) }, { k: "der", t: "Dernière pièce", f: r => U.d(r.der) }, { k: "systeme", t: "Origine", f: r => r.systeme ? "Standard" : "Créé" }, { k: "st", t: "Statut", al: "c", f: r => U.pill(r.st) }], foot: rs => ["", "Total de l'exercice", "", "", rs.reduce((s, r) => s + r.nb, 0), U.m(rs.reduce((s, r) => s + r.d, 0)), U.m(rs.reduce((s, r) => s + r.c, 0)), "", "", ""], note: "totaux des pièces validées de l'exercice", onOpen: id => P.jrnForm(id) });
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") return P.jrnForm();
      if (a === "centr") return P.centralisateur();
      if (a === "savedef") { const v = U.formVals(host.querySelector(".form")); S.setMeta({ jrnDefaut: { ventes: v.ventes, achats: v.achats, paie: v.paie, od: v.od } }); U.toast("Journaux automatiques enregistrés."); return; }
      const id = T.one(); if (!id) throw new Error("Sélectionnez un journal."); const j = D.journaux[id];
      if (a === "edit") return P.jrnForm(id);
      if (a === "tog") { if (j.type === "À-nouveaux") throw new Error("Le journal des à-nouveaux ne peut pas être désactivé."); if (j.actif !== false && ["ventes", "achats", "paie", "od"].some(k => E.jrnDefaut(D, k) === j.code)) throw new Error("Ce journal est utilisé automatiquement (factures, paie ou opérations générées) : choisissez-en un autre dans « Journaux utilisés automatiquement » d'abord.");
      if (j.actif !== false && j.type === "Trésorerie" && [E.liaison(D, 7), E.liaison(D, 8)].includes(j.compte)) throw new Error("Journal de la banque ou de la caisse principale : il ne peut pas être désactivé."); S.put("journaux", { ...j, actif: j.actif === false }); A.route(); }
      if (a === "del") { if (j.systeme) throw new Error("Journal standard : vous pouvez le désactiver mais pas le supprimer."); if (par[j.code]) throw new Error("Journal utilisé par " + par[j.code] + " pièce(s) : désactivez-le plutôt."); if (await U.confirm("Supprimer le journal " + j.code + " ?", "Supprimer", true)) { S.del("journaux", id); A.route(); } }
      if (a === "voir") P.jrnVoir(j);
    });
  } };
  // journal centralisateur : totaux de chaque journal, mois par mois ; leur somme doit égaler celle du grand livre et de la balance
  P.centralisateur = async () => {
    const D = d(); const p = P.periode("jrn");
    const v = await U.modal({ title: "Journal centralisateur", sub: "Totaux mensuels par journal, rapprochés du grand livre", w: 520, fields: [{ k: "d1", l: "Du", t: "date", v: p.d1 }, { k: "d2", l: "Au", t: "date", v: p.d2 }], ok: "Afficher et imprimer" }); if (!v) return;
    const L = E.lignes(D).filter(l => l.date >= v.d1 && l.date <= v.d2); const T = {}; let gd = 0, gc = 0;
    for (const l of L) { const k = l.jrn + "|" + l.date.slice(0, 7); const x = T[k] = T[k] || { jrn: l.jrn, mois: l.date.slice(0, 7), d: 0, c: 0, n: new Set() }; x.d += E.num(l.d); x.c += E.num(l.c); x.n.add(l.pid); gd += E.num(l.d); gc += E.num(l.c); }
    const R = Object.values(T).sort((a, b) => a.jrn < b.jrn ? -1 : a.jrn > b.jrn ? 1 : a.mois < b.mois ? -1 : 1);
    const parJ = {}; R.forEach(r => { const j = parJ[r.jrn] = parJ[r.jrn] || { d: 0, c: 0 }; j.d += r.d; j.c += r.c; });
    const ok = Math.abs(gd - gc) < 0.01;
    const lib = c => (E.journal(D, c) || {}).lib || c, mois = m => ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][+m.slice(5) - 1] + " " + m.slice(0, 4);
    let html = `<p>Du ${U.d(v.d1)} au ${U.d(v.d2)} · ${L.length} lignes</p><table><thead><tr><th>Journal</th><th>Mois</th><th class="r">Pièces</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>`;
    let cur = null; for (const r of R) { if (cur && cur !== r.jrn) html += `<tr class="tot"><td colspan="3">Total ${U.esc(cur)}</td><td class="r">${U.m(parJ[cur].d)}</td><td class="r">${U.m(parJ[cur].c)}</td></tr>`; cur = r.jrn;
      html += `<tr><td>${U.esc(r.jrn)} – ${U.esc(lib(r.jrn))}</td><td>${mois(r.mois)}</td><td class="r">${r.n.size}</td><td class="r">${U.m(r.d)}</td><td class="r">${U.m(r.c)}</td></tr>`; }
    if (cur) html += `<tr class="tot"><td colspan="3">Total ${U.esc(cur)}</td><td class="r">${U.m(parJ[cur].d)}</td><td class="r">${U.m(parJ[cur].c)}</td></tr>`;
    html += `<tr class="tot"><td colspan="3"><b>Total général (= grand livre et balance)</b></td><td class="r"><b>${U.m(gd)}</b></td><td class="r"><b>${U.m(gc)}</b></td></tr></tbody></table><p>${ok ? "Total des débits égal au total des crédits : la comptabilité est équilibrée." : "ATTENTION : écart de " + U.m(gd - gc) + " entre débits et crédits."}</p>`;
    U.imprimer("Journal centralisateur", html);
  };
  P.jrnForm = async (id) => {
    const D = d(); const old = id ? D.journaux[id] : null;
    await U.modal({ title: old ? "Journal " + old.code : "Nouveau journal", sub: "Exemple : BQ2 pour un deuxième compte bancaire, MM pour Mobile Money", w: 620,
      fields: [{ k: "code", l: "Code (2 à 5 caractères)", v: old ? old.code : "", req: 1, ro: !!old }, { k: "type", l: "Type", t: "sel", o: E.TYPES_JOURNAL.filter(t => t !== "À-nouveaux" || (old && old.type === t)), v: old ? old.type : "Opérations diverses", ro: old && old.systeme }, { k: "lib", l: "Libellé", v: old ? old.lib : "", req: 1, w: "full" }, { k: "compte", l: "Compte de trésorerie (journaux de banque, caisse, Mobile Money)", t: "compte", v: old ? old.compte : "", w: "full", h: "Les règlements passés sur ce compte iront dans ce journal.", add: { label: "Créer un compte", create: () => P.compteForm(null, { prefixe: "5", keepParent: true }) } }],
      onSave: v => {
        const code = (v.code || "").toUpperCase().replace(/\s+/g, "");
        if (!/^[A-Z0-9]{2,5}$/.test(code)) return "Code : 2 à 5 lettres ou chiffres.";
        if (!old && D.journaux[code] && !D.journaux[code]._del) return "Ce code existe déjà.";
        if (v.type === "Trésorerie") { if (!v.compte) return "Un journal de trésorerie doit avoir un compte (classe 5)."; if (v.compte[0] !== "5") return "Le compte de trésorerie doit être en classe 5."; if (!(E.compteValide(D, v.compte) || S.creerSousCompte(v.compte))) return "Compte inconnu : " + v.compte; const dbl = E.journaux(D, true).find(j => j.type === "Trésorerie" && j.compte === v.compte && j.code !== code); if (dbl) return "Le compte " + v.compte + " est déjà rattaché au journal " + dbl.code + "."; }
        S.put("journaux", { ...(old || {}), id: code, code, lib: v.lib, type: v.type, compte: v.type === "Trésorerie" ? v.compte : "", actif: old ? old.actif !== false : true, systeme: old ? !!old.systeme : false });
        U.majDatalists(); setTimeout(A.route, 10); return true;
      } });
  };
  P.jrnVoir = async (j) => {
    const D = d(); const p = P.periode("jrn");
    const v = await U.modal({ title: "Journal " + j.code + " – " + j.lib, w: 520, fields: [{ k: "d1", l: "Du", t: "date", v: p.d1 }, { k: "d2", l: "Au", t: "date", v: p.d2 }], ok: "Imprimer" }); if (!v) return;
    const L = E.lignes(D).filter(l => l.jrn === j.code && l.date >= v.d1 && l.date <= v.d2); let td = 0, tc = 0;
    U.imprimer("Journal " + j.code + " – " + j.lib, `<p>Du ${U.d(v.d1)} au ${U.d(v.d2)}</p><table><thead><tr><th>Date</th><th>Pièce</th><th>Compte</th><th>Intitulé</th><th>Libellé</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${L.map(l => { td += l.d; tc += l.c; return `<tr><td>${U.d(l.date)}</td><td>${U.esc(l.num)}</td><td>${U.esc(l.compte)}</td><td>${U.esc(E.libCompte(D, l.compte))}</td><td>${U.esc(l.lib)}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td></tr>`; }).join("") || `<tr><td colspan="7">Aucune écriture.</td></tr>`}<tr class="tot"><td colspan="5">Totaux</td><td class="r">${U.m(td)}</td><td class="r">${U.m(tc)}</td></tr></tbody></table>`, { paysage: true });
  };

  // ================= PLAN COMPTABLE =================
  const CLASSES = { 1: "Comptes de ressources durables", 2: "Comptes d'actif immobilisé", 3: "Comptes de stocks", 4: "Comptes de tiers", 5: "Comptes de trésorerie", 6: "Comptes de charges", 7: "Comptes de produits", 8: "Autres charges et produits", 9: "Engagements et analytique" };
  const comptes = D => Object.values(D.plan).filter(p => p && !p._del);
  // parent le plus proche existant (ex. 52110 -> 5211 -> 521 -> 52)
  P.parentDe = (D, id) => { for (let i = id.length - 1; i > 0; i--) { const p = E.compte(D, id.slice(0, i)); if (p) return p; } return null; };
  P.enfantsDe = (D, id) => comptes(D).filter(c => c.id !== id && c.id.startsWith(id));
  // prochain numéro libre sous un compte : 521 -> 5211, 5212… puis 52101…
  P.prochainSousCompte = (D, parent) => { for (let k = 1; k <= 9; k++) if (!E.compte(D, parent + k) && !(D.plan[parent + k] && !D.plan[parent + k]._del)) return parent + k; for (let k = 1; k <= 99; k++) { const c = parent + String(k).padStart(2, "0"); if (!E.compte(D, c)) return c; } for (let k = 1; k <= 999; k++) { const c = parent + String(k).padStart(3, "0"); if (!E.compte(D, c)) return c; } return parent + "1"; };
  // tout ce qui empêche de supprimer ou renuméroter un compte
  P.usagesCompte = (D, id, usedSet) => {
    const u = []; const used = usedSet || new Set(E.lignes(D, { brouillons: true }).map(l => l.compte));
    if (used.has(id)) u.push("mouvementé dans des écritures");
    if ((D.liaison || E.liaisonDefaut(D.ref)).includes(id)) u.push("compte de liaison (écritures automatiques)");
    const j = E.journaux(D, true).find(x => x.compte === id); if (j) u.push("rattaché au journal " + j.code);
    const t = S.vals("tiers").find(x => x.compte === id); if (t) u.push("compte collectif du tiers " + t.nom);
    const ar = S.vals("articles").find(x => x.cVente === id || x.cAchat === id); if (ar) u.push("utilisé par l'article " + ar.code);
    const im = S.vals("immos").find(x => [x.compte, x.compteAmort, x.compteDot].includes(id)); if (im) u.push("utilisé par l'immobilisation " + im.code);
    const tx = S.vals("taxes").find(x => x.compte === id); if (tx) u.push("compte de la taxe " + tx.code);
    if (S.vals("factures").some(f => (f.lignes || []).some(l => l.compte === id))) u.push("utilisé dans une facture");
    return u;
  };
  P.pln = { render(host) {
    const D = d(); const st = P._pln = P._pln || { classe: "", filtre: "tous", vue: "arbre", ouverts: {} };
    if (!st.ouverts) st.ouverts = {}; if (!st.vue) st.vue = "arbre";
    const used = new Set(E.lignes(D, { brouillons: true }).map(l => l.compte));
    const sold = {}; for (const r of E.balance(D, D.exoDebut, D.exoFin > E.today() ? E.today() : D.exoFin)) sold[r.compte] = r.ouv + r.d - r.c;
    const all = comptes(D).sort((x, y) => x.id.localeCompare(y.id));
    const ids = new Set(all.map(c => c.id));
    const nbEnf = {}; for (const c of all) { const p = P.parentDe(D, c.id); if (p) nbEnf[p.id] = (nbEnf[p.id] || 0) + 1; }
    // solde cumulé (compte + sous-comptes) pour l'arborescence
    const cumul = {}; for (const k in sold) { for (let i = k.length; i >= 1; i--) { const pre = k.slice(0, i); if (ids.has(pre)) cumul[pre] = (cumul[pre] || 0) + sold[k]; } }
    const par = {}; for (const c of all) par[c.id[0]] = (par[c.id[0]] || 0) + 1;
    let rows = all.filter(c => (!st.classe || c.id[0] === st.classe) && (st.filtre === "tous" || (st.filtre === "used" && used.has(c.id)) || (st.filtre === "perso" && c.perso) || (st.filtre === "lettr" && c.lettrable) || (st.filtre === "inactif" && c.actif === false)));
    const arbre = st.vue === "arbre" && st.filtre === "tous" && !st.q;
    if (st.q) { const n = x => String(x).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), q = n(st.q); rows = rows.filter(c => n(c.id).startsWith(q) || n(c.lib).includes(q)); }
    if (arbre) rows = rows.filter(c => { for (let p = P.parentDe(D, c.id); p; p = P.parentDe(D, p.id)) if (!st.ouverts[p.id]) return false; return true; });
    const niv = c => { let n = 0; for (let p = P.parentDe(D, c.id); p; p = P.parentDe(D, p.id)) n++; return n; };
    rows = rows.map(c => ({ ...c, niv: niv(c), solde: arbre ? (cumul[c.id] || 0) : (sold[c.id] || 0), u: used.has(c.id), enf: nbEnf[c.id] || 0 }));
    const nbInactifs = all.filter(c => c.actif === false).length;
    host.innerHTML = A.entete("Plan comptable · " + D.ref, `${all.length} comptes · ${all.filter(c => c.perso).length} créés · ${used.size} utilisés${nbInactifs ? " · " + nbInactifs + " désactivé(s)" : ""}`, [U.btn("+ Compte", "pri", "new"), U.btn("+ Sous-compte", "pri", "sub"), U.btn("Modifier", "sec", "edit"), U.btn("Activer / désactiver", "sec", "tog"), U.btn("Grand livre", "sec", "gl"), U.btn("Supprimer", "dan", "del")].join("")) +
      `<div class="plgrid"><div class="card plcl"><div class="ch">Classes</div><button class="pc ${!st.classe ? "on" : ""}" data-cl=""><b>Toutes</b><span>${all.length}</span></button>${"123456789".split("").map(k => `<button class="pc ${st.classe === k ? "on" : ""}" data-cl="${k}"><b>Classe ${k}</b><small>${CLASSES[k]}</small><span>${par[k] || 0}</span></button>`).join("")}
        <div class="ch" style="margin-top:14px">Outils</div><div class="btl" style="flex-direction:column;align-items:stretch">${U.btn("Importer un plan (CSV)", "sec sm", "imp")}${U.btn("Exporter le plan", "sec sm", "exp")}${U.btn("Imprimer le plan", "sec sm", "print")}${U.btn("Restaurer les comptes du référentiel", "sec sm", "restore")}</div></div>
      <div><div class="tbar"><div class="chips">${[["tous", "Tous"], ["used", "Utilisés"], ["perso", "Créés"], ["lettr", "Lettrables"], ["inactif", "Désactivés"]].map(f => `<button class="${st.filtre === f[0] ? "on" : ""}" data-f="${f[0]}">${f[1]}</button>`).join("")}</div><input class="fsearch" id="plq" placeholder="N° ou intitulé…" value="${U.esc(st.q || "")}"><span class="grow"></span>${st.filtre === "tous" ? `<div class="seg mini"><label><input type="radio" name="vue" value="arbre" ${st.vue === "arbre" ? "checked" : ""}><span>Arborescence</span></label><label><input type="radio" name="vue" value="liste" ${st.vue !== "arbre" ? "checked" : ""}><span>Liste</span></label></div>${arbre ? U.btn("Tout déplier", "ghost sm", "", "data-all=1") + U.btn("Tout replier", "ghost sm", "", "data-all=0") : ""}` : ""}</div><div id="tb"></div></div></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "plan_comptable", rows, multi: true, pageSize: arbre ? 500 : 100, sort: arbre ? null : 0, search: false,
      cols: [{ k: "id", t: "Compte", mono: 1, f: r => `<span style="padding-left:${r.niv * 16}px">${r.enf ? `<button class="tog" data-tog="${U.esc(r.id)}">${st.ouverts[r.id] || !arbre ? "▾" : "▸"}</button>` : `<i class="tog0"></i>`}${r.niv === 0 ? "<b>" + U.esc(r.id) + "</b>" : U.esc(r.id)}</span>` },
        { k: "lib", t: "Intitulé", f: r => (r.niv === 0 ? "<b>" + U.esc(r.lib) + "</b>" : U.esc(r.lib)) + (r.enf && arbre ? ` <small class="mut">(${r.enf})</small>` : "") },
        { k: "sens", t: "Sens", al: "c" }, { k: "lettrable", t: "Lettrable", al: "c", f: r => r.lettrable ? "Oui" : "" },
        { k: "perso", t: "Origine", f: r => r.perso ? U.pill("Créé") : "Référentiel" }, ...(nbInactifs ? [{ k: "actif", t: "État", al: "c", f: r => r.actif === false ? U.pill("Inactif") : "" }] : []),
        { k: "solde", t: "Solde débiteur", al: "r", f: r => r.solde > 0.004 ? U.m(r.solde) : "" }, { k: "solde", t: "Solde créditeur", al: "r", f: r => r.solde < -0.004 ? U.m(-r.solde) : "" }],
      onOpen: id => P.compteForm(id), empty: "Aucun compte." });
    const pq = host.querySelector("#plq"); pq.oninput = () => { clearTimeout(st._t); st._t = setTimeout(() => { st.q = pq.value.trim(); A.route(); setTimeout(() => { const x = document.querySelector("#plq"); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 0); }, 250); };
    const tb = host.querySelector("#tb");
    tb.addEventListener("click", e => { const t = e.target.closest("[data-tog]"); if (!t) return; e.stopPropagation(); st.ouverts[t.dataset.tog] = !st.ouverts[t.dataset.tog]; A.route(); }, true);
    host.querySelectorAll("[data-cl]").forEach(b => b.onclick = () => { st.classe = b.dataset.cl; A.route(); });
    host.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { st.filtre = b.dataset.f; A.route(); });
    host.querySelectorAll("[name=vue]").forEach(r => r.onchange = () => { st.vue = r.value; A.route(); });
    host.querySelectorAll("[data-all]").forEach(b => b.onclick = () => { if (b.dataset.all === "1") { for (const c of all) if (nbEnf[c.id] && (!st.classe || c.id[0] === st.classe)) st.ouverts[c.id] = true; } else st.ouverts = {}; A.route(); });
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      const sel = T.sel(); const id = sel[0];
      if (a === "new") return P.compteForm(null, { prefixe: st.classe });
      if (a === "sub") { if (!id) throw new Error("Sélectionnez le compte sous lequel créer le sous-compte."); return P.compteForm(null, { parent: id }); }
      if (a === "exp") return U.csv("plan_comptable_" + D.ref, [["Compte", "Intitulé", "Sens", "Lettrable", "Actif", "Origine"], ...all.map(c => [c.id, c.lib, c.sens, c.lettrable ? "Oui" : "Non", c.actif === false ? "Non" : "Oui", c.perso ? "Créé" : "Référentiel"])]);
      if (a === "imp") return P.pln.importer();
      if (a === "print") return U.imprimer("Plan comptable " + D.ref, `<table><thead><tr><th>Compte</th><th>Intitulé</th><th>Sens</th></tr></thead><tbody>${all.map(c => `<tr class="${c.id.length <= 2 ? "bold" : ""}"><td>${U.esc(c.id)}</td><td style="padding-left:${6 + Math.max(0, c.id.length - 2) * 10}px">${U.esc(c.lib)}${c.actif === false ? " (désactivé)" : ""}</td><td>${c.sens}</td></tr>`).join("")}</tbody></table>`);
      if (a === "restore") return P.pln.restaurer();
      if (!id) throw new Error("Sélectionnez un compte (case à cocher ou clic sur la ligne).");
      if (a === "edit") return P.compteForm(id);
      if (a === "gl") return location.hash = "#/gl/" + id;
      if (a === "tog") { const lst = sel.map(x => D.plan[x]).filter(Boolean); const activer = lst.every(c => c.actif === false); for (const c of lst) { if (!activer && (D.liaison || E.liaisonDefaut(D.ref)).includes(c.id)) throw new Error("Le compte " + c.id + " est un compte de liaison : il ne peut pas être désactivé."); } lst.forEach(c => S.put("plan", { ...c, actif: activer })); U.majDatalists(); U.toast(lst.length + " compte(s) " + (activer ? "réactivé(s)" : "désactivé(s) : ils restent dans l'historique mais ne sont plus proposés à la saisie.")); A.route(); }
      if (a === "del") return P.pln.supprimer(sel, used);
    });
  },
  async supprimer(sel, used) {
    const D = d(); const cible = new Set();
    for (const id of sel) { cible.add(id); for (const c of P.enfantsDe(D, id)) cible.add(c.id); }
    const blocages = []; for (const id of cible) { const u = P.usagesCompte(D, id, used); if (u.length) blocages.push(id + " : " + u.join(", ")); }
    if (blocages.length) return U.alert("Suppression impossible", `<p>Ces comptes sont utilisés et ne peuvent pas être supprimés :</p><ul class="lst">${blocages.slice(0, 30).map(x => `<li>${U.esc(x)}</li>`).join("")}</ul>${blocages.length > 30 ? `<p class="mut">… et ${blocages.length - 30} autre(s)</p>` : ""}<p class="mut sm">Vous pouvez plutôt les <b>désactiver</b> : ils restent dans l'historique mais ne sont plus proposés à la saisie.</p>`);
    const enf = cible.size - sel.length;
    if (!(await U.confirm(`Supprimer ${sel.length} compte(s)${enf > 0 ? " et leurs " + enf + " sous-compte(s)" : ""} ? Les comptes du référentiel pourront être restaurés plus tard.`, "Supprimer", true))) return;
    for (const id of cible) S.del("plan", id);
    U.majDatalists(); U.toast(cible.size + " compte(s) supprimé(s)."); A.route();
  },
  async restaurer() {
    const D = d(); const ref = (window.SEED.plans[D.ref] || []).filter(r => !E.compte(D, r[0]));
    if (!ref.length) return U.toast("Tous les comptes du référentiel " + D.ref + " sont présents.");
    if (!(await U.confirm(ref.length + " compte(s) du référentiel " + D.ref + " absent(s) du plan seront ajoutés (intitulés d'origine). Continuer ?", "Restaurer"))) return;
    for (const r of ref) S.put("plan", { id: r[0], lib: r[1], classe: r[2], sens: r[3], lettrable: !!r[4] || E.lettrableDefaut(D.ref, r[0]), perso: false, actif: true }, { silent: true });
    U.majDatalists(); U.toast(ref.length + " compte(s) restauré(s)."); A.route();
  },
  async importer() {
    const D = d(); const f = await U.lireFichier(".csv,.txt"); if (!f) return;
    const lines = f.texte.replace(/^﻿/, "").split(/\r?\n/).filter(x => x.trim()); if (!lines.length) throw new Error("Fichier vide.");
    const sep = lines[0].includes(";") ? ";" : lines[0].includes("\t") ? "\t" : ",";
    let n = 0, m = 0, ko = [];
    for (const l of lines.slice(/compte|num/i.test(lines[0]) ? 1 : 0)) {
      const c = l.split(sep).map(x => x.replace(/^"|"$/g, "").trim()); const id = (c[0] || "").replace(/\s/g, "").toUpperCase();
      if (!E.numeroCompte(id) || !c[1]) { if (id) ko.push(id); continue; }
      const old = E.compte(D, id); const par = P.parentDe(D, id);
      const sens = /^c/i.test(c[2] || "") ? "C" : /^d/i.test(c[2] || "") ? "D" : old ? old.sens : par ? par.sens : "D";
      S.put("plan", { ...(old || {}), id, lib: c[1], classe: +id[0], sens, lettrable: c[3] ? /^o|^y|^1/i.test(c[3]) : (old ? !!old.lettrable : (par ? !!par.lettrable : false) || E.lettrableDefaut(D.ref, id)), actif: c[4] ? !/^n|^0/i.test(c[4]) : (old ? old.actif !== false : true), perso: old ? old.perso : !(window.SEED.plans[D.ref] || []).some(r => r[0] === id) }, { silent: true }); old ? m++ : n++;
    }
    U.alert("Import du plan comptable", `<p>${n} compte(s) ajouté(s), ${m} mis à jour.</p>${ko.length ? `<p class="err">${ko.length} ligne(s) ignorée(s) (numéro ou intitulé invalide) : ${U.esc(ko.slice(0, 10).join(", "))}</p>` : ""}<p class="mut sm">Format : Compte;Intitulé;Sens (D/C);Lettrable (Oui/Non);Actif (Oui/Non) — une ligne par compte, en-tête facultatif. Le fichier exporté par NexaCompta peut être réimporté.</p>`); U.majDatalists(); A.route();
  } };

  // formulaire : création (compte ou sous-compte) et modification complète
  P.compteForm = async (id, opt = {}) => {
    const D = d(); const old = id ? E.compte(D, id) : null;
    const used = new Set(E.lignes(D, { brouillons: true }).map(l => l.compte));
    const usages = old ? P.usagesCompte(D, id, used) : [];
    const enfants = old ? P.enfantsDe(D, id) : [];
    const blocEnf = enfants.filter(c => P.usagesCompte(D, c.id, used).length).length;
    const renum = old && !usages.length && !blocEnf; // numéro modifiable seulement si ni le compte ni ses sous-comptes ne servent
    const parent0 = opt.parent ? E.compte(D, opt.parent) : null;
    const num0 = old ? old.id : parent0 ? P.prochainSousCompte(D, parent0.id) : (opt.prefixe || "");
    const titre = old ? "Compte " + old.id : parent0 ? "Nouveau sous-compte de " + parent0.id + " – " + parent0.lib : "Nouveau compte";
    let cree = null;
    await U.modal({ title: titre, sub: "Plan " + D.ref + (old ? (old.perso ? " · compte créé" : " · compte du référentiel") : ""), w: 680,
      fields: [{ k: "id", l: "Numéro de compte", v: num0, req: 1, ro: old && !renum, h: old ? (renum ? "Numéro modifiable : le compte n'a jamais été utilisé" + (enfants.length ? " (ses " + enfants.length + " sous-compte(s) seront renumérotés aussi)" : "") : "Numéro verrouillé : " + (usages[0] || "un sous-compte est utilisé")) : "La classe, puis des chiffres ; lettres admises à la fin (ex. 41112000AD)" },
        { k: "parent", l: "Compte parent", v: "", ro: !!old, list: "dl-comptes", ph: "Choisissez le compte de rattachement" }, { k: "lib", l: "Intitulé du compte", v: old ? old.lib : "", req: 1, w: "full", ph: parent0 ? "ex. nom du client, du fournisseur, de la banque…" : "" },
        { k: "sens", l: "Sens normal du solde", t: "sel", o: [{ v: "D", t: "Débiteur" }, { v: "C", t: "Créditeur" }], v: old ? old.sens : parent0 ? parent0.sens : "D" },
        { k: "nature", l: "Nature", v: "", ro: true },
        { k: "lettrable", l: "Lettrable (suivi des règlements, comptes de tiers)", t: "chk", v: old ? !!old.lettrable : (parent0 ? !!parent0.lettrable : false) || E.lettrableDefaut(D.ref, num0) },
        { k: "actif", l: "Actif (proposé à la saisie)", t: "chk", v: old ? old.actif !== false : true }],
      after: old && usages.length ? `<p class="mut sm" style="margin-top:6px">Ce compte est ${U.esc(usages.join(" ; "))}.</p>` : "",
      onOpen: md => {
        const maj = () => { const c = md.querySelector("[name=id]").value.trim(); const par = c ? P.parentDe(D, c === (old && old.id) ? c : c) : null; const p2 = par && par.id === c ? P.parentDe(D, c) : par; md.querySelector("[name=parent]").value = p2 ? p2.id + " – " + p2.lib : (c.length > 1 ? "aucun (compte racine de la classe " + c[0] + ")" : ""); md.querySelector("[name=nature]").value = !c ? "" : "1234".includes(c[0]) || c[0] === "5" ? "Compte de bilan" : "678".includes(c[0]) ? "Compte de gestion (résultat)" : "Hors bilan / analytique"; };
        md.querySelector("[name=id]").addEventListener("input", maj); maj();
        // choisir un compte parent propose le premier numéro libre sous ce compte, avec son sens et son lettrage
        if (!old) md.querySelector("[name=parent]").addEventListener("change", e => { const p = E.compte(D, e.target.value.trim().split(/[ –]/)[0]); if (!p) return maj(); const n = md.querySelector("[name=id]"); if (!n.value.trim().startsWith(p.id) || n.value.trim() === p.id) n.value = P.prochainSousCompte(D, p.id); md.querySelector("[name=sens]").value = p.sens; md.querySelector("[name=lettrable]").checked = !!p.lettrable; maj(); e.target.value = p.id + " – " + p.lib; });
        if (!old && parent0) { const lib = md.querySelector("[name=lib]"); lib.focus(); lib.setSelectionRange(lib.value.length, lib.value.length); }
      },
      onSave: v => {
        const num = v.id.replace(/\s/g, "").toUpperCase();
        if (!E.numeroCompte(num)) return "Numéro de 2 à 12 caractères : la classe (1 à 9), puis des chiffres. Les lettres sont admises à la fin, après 3 chiffres au moins.";
        if (parent0 && !num.startsWith(parent0.id)) return "Un sous-compte de " + parent0.id + " doit commencer par " + parent0.id + ".";
        if ((!old || num !== old.id) && E.compte(D, num)) return "Le compte " + num + " existe déjà.";
        if (!v.lib || v.lib.length < 2) return "Intitulé obligatoire.";
        if (old && !v.actif && (D.liaison || E.liaisonDefaut(D.ref)).includes(old.id)) return "Compte de liaison : il ne peut pas être désactivé.";
        const rec = { ...(old || {}), id: num, lib: v.lib.trim(), classe: +num[0], sens: v.sens, lettrable: v.lettrable, actif: v.actif, perso: old ? (old.perso || num !== old.id) : true };
        if (old && num !== old.id) { // renumérotation (compte et sous-comptes jamais utilisés)
          for (const c of enfants) { const nid = num + c.id.slice(old.id.length); if (E.compte(D, nid)) return "Renumérotation impossible : " + nid + " existe déjà."; }
          for (const c of enfants) { const nid = num + c.id.slice(old.id.length); const cc = { ...c, id: nid, classe: +nid[0], perso: true }; S.put("plan", cc); S.del("plan", c.id); }
          delete rec._c; S.put("plan", rec); S.del("plan", old.id);
          U.toast("Compte renuméroté : " + old.id + " → " + num + (enfants.length ? " (+" + enfants.length + " sous-compte(s))" : "") + ".");
        } else { S.put("plan", rec); U.toast(old ? "Compte " + num + " modifié." : "Compte " + num + " créé."); }
        { // le compte créé est visible tout de suite dans le plan : ses comptes parents sont dépliés
          const st = P._pln = P._pln || { vue: "arbre", filtre: "tous" }; st.ouverts = st.ouverts || {}; if (!old) { st.classe = ""; st.q = ""; } for (let p = P.parentDe(D, num); p; p = P.parentDe(D, p.id)) P._pln.ouverts[p.id] = true; }
        cree = num; U.majDatalists(); if (!opt.keepParent) setTimeout(A.route, 10); return true;
      } });
    return cree;
  };

  // ================= RAPPROCHEMENT BANCAIRE =================
  P.rap = { render(host) {
    const D = d(); const caisse = E.liaison(D, 8).slice(0, 2); const comptes = P.comptesTreso().filter(c => !c.v.startsWith(caisse));
    const st = P._rap = P._rap && comptes.some(c => c.v === P._rap.compte) ? P._rap : { compte: comptes.some(c => c.v === E.liaison(D, 7)) ? E.liaison(D, 7) : (comptes[0] || {}).v || E.liaison(D, 7), date: E.today() > D.exoFin ? D.exoFin : E.today(), solde: "" };
    const R = E.rapprochement(D, st.compte, st.date, st.solde);
    const saisi = st.solde !== "" && st.solde != null; const ok = saisi && Math.abs(R.ecartRect) < 0.005;
    const hist = S.vals("rapprochements").filter(r => r.compte === st.compte).sort((a, b) => b.date.localeCompare(a.date));
    const lst = (titre, rows, cols) => `<div class="card tcard rl"><div class="ch2" style="padding:10px 12px 0">${titre}</div><table class="t"><tbody>${rows.length ? rows.slice(0, 200).map(cols).join("") : `<tr><td class="empty">Aucune.</td></tr>`}</tbody></table></div>`;
    host.innerHTML = A.entete("Rapprochement bancaire", "Compte " + U.esc(st.compte) + " · " + U.esc(E.libCompte(D, st.compte)), U.btn("Aller au pointage", "sec", "pt") + U.btn("Imprimer l'état", "sec", "print") + U.btn("Enregistrer l'état", "pri", "save")) +
      `<div class="card form"><div class="fg">${U.field({ k: "compte", l: "Compte bancaire", t: "sel", o: comptes, v: st.compte })}${U.field({ k: "date", l: "Date d'arrêté (date du relevé)", t: "date", v: st.date, w: "q" })}${U.field({ k: "solde", l: "Solde final du relevé bancaire", t: "num", v: st.solde, ph: E.fmt(R.soldeCalcule, E.dec(D)), w: "q", h: st.solde === "" ? "Calculé depuis les lignes de relevé importées ; saisissez le solde imprimé sur votre relevé" : "Solde saisi" })}</div></div>
      <div class="rapgrid">
        <div class="card"><div class="ch">Côté banque</div><dl><dt>Solde du relevé au ${U.d(st.date)}</dt><dd>${U.m(R.soldeReleve)}</dd><dt>+ Encaissements comptabilisés non encore crédités par la banque</dt><dd>${U.m(R.dep)}</dd><dt>− Paiements comptabilisés non encore débités (chèques émis…)</dt><dd>${U.m(-R.chq)}</dd><dt><b>Solde bancaire rectifié</b></dt><dd><b>${U.m(R.banqueRect)}</b></dd></dl></div>
        <div class="card"><div class="ch">Côté comptabilité</div><dl><dt>Solde comptable du ${U.esc(st.compte)} au ${U.d(st.date)}</dt><dd>${U.m(R.soldeCompta)}</dd><dt>+ Crédits du relevé non comptabilisés (virements reçus…)</dt><dd>${U.m(R.relC)}</dd><dt>− Débits du relevé non comptabilisés (frais, agios…)</dt><dd>${U.m(-R.relD)}</dd><dt><b>Solde comptable rectifié</b></dt><dd><b>${U.m(R.comptaRect)}</b></dd></dl></div>
        <div class="card rapres ${!saisi ? "" : ok ? "ok" : "ko"}"><div class="ch">Résultat</div>${!saisi ? `<div class="big" style="color:#1e40af">Solde du relevé à saisir</div><p class="mut sm">Saisissez le solde final imprimé sur votre relevé bancaire au ${U.d(st.date)} : NexaCompta compare alors les deux soldes rectifiés.</p>` : `<div class="big">${ok ? "Rapprochement équilibré" : "Écart de " + U.m(R.ecartRect)}</div><p class="mut sm">${ok ? "Les deux soldes rectifiés sont égaux. Comptabilisez les opérations du relevé non enregistrées (frais, agios, virements reçus) depuis la page de pointage." : "Vérifiez le solde saisi, pointez les opérations ou comptabilisez celles qui manquent (page Banque et pointage)."}</p>`}</div>
      </div>
      <div class="g2e">${lst("Écritures comptables non pointées (" + R.nonPointees.length + ")", R.nonPointees, l => `<tr><td>${U.d(l.date)}</td><td class="mono">${U.esc(l.num)}</td><td>${U.esc(l.lib)}</td><td class="r">${l.d ? U.m(l.d) : ""}</td><td class="r">${l.c ? "−" + U.m(l.c) : ""}</td></tr>`)}${lst("Opérations du relevé non comptabilisées (" + R.relNP.length + ")", R.relNP, r => `<tr><td>${U.d(r.date)}</td><td>${U.esc(r.lib)}</td><td class="r">${E.num(r.credit) ? U.m(r.credit) : ""}</td><td class="r">${E.num(r.debit) ? "−" + U.m(r.debit) : ""}</td></tr>`)}</div>
      <div class="ch2">États de rapprochement enregistrés</div><div id="th"></div>`;
    const T = U.table(host.querySelector("#th"), { titre: "rapprochements", rows: hist, search: false, cols: [{ k: "date", t: "Date d'arrêté", f: r => U.d(r.date) }, { k: "soldeReleve", t: "Solde relevé", al: "r", f: r => U.m(r.soldeReleve) }, { k: "soldeCompta", t: "Solde comptable", al: "r", f: r => U.m(r.soldeCompta) }, { k: "ecart", t: "Écart", al: "r", f: r => U.m(r.ecart) }, { k: "by", t: "Établi par" }, { k: "statut", t: "Statut", al: "c", f: r => U.pill(r.statut) }], onOpen: id => P.rap.imprimer(D.rapprochements[id]), empty: "Aucun état enregistré pour ce compte." });
    const form = host.querySelector(".form");
    form.addEventListener("change", () => { const v = U.formVals(form); if (v.compte !== st.compte) v.solde = ""; Object.assign(st, { compte: v.compte, date: v.date || st.date, solde: v.solde }); A.route(); });
    host.querySelector(".tbtns").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      const snap = () => ({ compte: st.compte, date: st.date, soldeReleve: R.soldeReleve, soldeCompta: R.soldeCompta, dep: R.dep, chq: R.chq, relC: R.relC, relD: R.relD, banqueRect: R.banqueRect, comptaRect: R.comptaRect, ecart: R.ecartRect, statut: ok ? "Équilibré" : "Écart", by: (S.session || {}).nom || "", np: R.nonPointees.map(l => ({ date: l.date, num: l.num, lib: l.lib, d: l.d, c: l.c })), rnp: R.relNP.map(r => ({ date: r.date, lib: r.lib, debit: r.debit, credit: r.credit })) });
      if (a === "pt") { P._bnq = { compte: st.compte }; location.hash = "#/bnq"; }
      if (a === "print") P.rap.imprimer(snap());
      if (a === "save" && !saisi) throw new Error("Saisissez d'abord le solde final de votre relevé bancaire.");
      if (a === "save") { const ex = hist.find(r => r.date === st.date); if (ex && !(await U.confirm("Un état existe déjà au " + U.d(st.date) + ". Le remplacer ?"))) return; if (!ok && !(await U.confirm("L'état présente un écart de " + U.m(R.ecartRect) + ". L'enregistrer quand même ?"))) return; S.put("rapprochements", { ...(ex || {}), ...snap() }); U.toast("État de rapprochement enregistré."); A.route(); }
    });
    T && 0;
  },
  imprimer(s) {
    const D = d();
    U.imprimer("État de rapprochement bancaire", `<p>Compte <b>${U.esc(s.compte)}</b> – ${U.esc(E.libCompte(D, s.compte))} · arrêté au <b>${U.d(s.date)}</b></p>
      <div class="grid2"><table><tr><th colspan="2">Côté banque</th></tr><tr><td>Solde du relevé</td><td class="r">${U.m(s.soldeReleve)}</td></tr><tr><td>+ Encaissements non crédités</td><td class="r">${U.m(s.dep)}</td></tr><tr><td>− Paiements non débités</td><td class="r">${U.m(-s.chq)}</td></tr><tr class="tot"><td>Solde bancaire rectifié</td><td class="r">${U.m(s.banqueRect)}</td></tr></table>
      <table><tr><th colspan="2">Côté comptabilité</th></tr><tr><td>Solde comptable</td><td class="r">${U.m(s.soldeCompta)}</td></tr><tr><td>+ Crédits du relevé non comptabilisés</td><td class="r">${U.m(s.relC)}</td></tr><tr><td>− Débits du relevé non comptabilisés</td><td class="r">${U.m(-s.relD)}</td></tr><tr class="tot"><td>Solde comptable rectifié</td><td class="r">${U.m(s.comptaRect)}</td></tr></table></div>
      <p style="margin-top:10px"><b>${Math.abs(s.ecart) < 0.005 ? "Rapprochement équilibré." : "Écart : " + U.m(s.ecart)}</b></p>
      <h2>Écritures non pointées</h2><table><thead><tr><th>Date</th><th>Pièce</th><th>Libellé</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${(s.np || []).map(l => `<tr><td>${U.d(l.date)}</td><td>${U.esc(l.num)}</td><td>${U.esc(l.lib)}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td></tr>`).join("") || "<tr><td colspan=5>Aucune</td></tr>"}</tbody></table>
      <h2>Opérations du relevé non comptabilisées</h2><table><thead><tr><th>Date</th><th>Libellé</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${(s.rnp || []).map(r => `<tr><td>${U.d(r.date)}</td><td>${U.esc(r.lib)}</td><td class="r">${U.mz(r.debit)}</td><td class="r">${U.mz(r.credit)}</td></tr>`).join("") || "<tr><td colspan=4>Aucune</td></tr>"}</tbody></table>
      <p style="margin-top:30px">Établi par : ${U.esc(s.by || "")}  ·  Visa : ____________________</p>`);
  } };
})();

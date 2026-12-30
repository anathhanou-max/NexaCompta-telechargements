/* NexaCompta — espaces métier : chaque type d'entreprise (clinique, ONG, école, microfinance…) a son propre groupe de menu,
   ses fiches et ses opérations, reliés à la comptabilité : une opération du métier produit l'écriture, la facture ou le règlement,
   sans ressaisie. Ce fichier donne le cadre commun ; chaque métier est décrit dans son fichier (m_sante.js, …). */
(function () {
  const S = window.STORE, E = window.ENGINE, U = window.UI, A = window.APP;
  const M = window.METIER = { mods: [] };

  // ---------- enregistrement d'un métier ----------
  // def : { id, secteurs:[…], groupe:[clé, titre, icône, pages], roles:{ rôle: [pages] }, accueil(D) → html, lier(host) }
  M.reg = def => {
    M.mods.push(def);
    for (const [role, pages] of Object.entries(def.roles || {})) {
      const L = A.DROITS[role]; if (L === "*") continue;
      A.DROITS[role] = [...new Set([...(L || []), ...pages])];
    }
  };
  // rôles proposés pour les utilisateurs du dossier : ceux du logiciel, plus les rôles du métier (Médecin, Enseignant…) avant « Auditeur »
  M.roles = () => { const m = M.courant(); const base = A.ROLES.slice(); if (!m) return base; const nv = Object.keys(m.roles || {}).filter(r => !base.includes(r)); base.splice(base.length - 1, 0, ...nv); return base; };
  M.secteur = () => (S.cur && S.cur.secteur) || "";
  M.courant = () => M.mods.find(m => m.secteurs.includes(M.secteur())) || null;
  M.actif = () => !!M.courant();
  // 3.42 : menus adaptés au métier (def.menus : { masquer: [groupes ou pages], titres: { groupe: titre }, pages: { page: titre }, apres: [groupes placés
  // juste après le groupe du métier] }) ; Paramètres › Société › Type d'entreprise : « Afficher tous les menus du logiciel » (D.menusComplets) les rétablit
  M.menusAdaptes = () => { const m = M.courant(); return !!(m && m.menus && !(S.cur && S.cur.menusComplets)); };
  M.pageMasquee = k => { if (!M.menusAdaptes()) return false; const mn = M.courant().menus; return (mn.masquer || []).includes(k); };
  const adapter = (G, mn) => {
    const cache = new Set(mn.masquer || []);
    const L = G.map(g => {
      if (cache.has(g[0]) && !g[3]) return null;
      if (!g[3]) return g;
      if (cache.has(g[0])) return null;
      let subs = g[3].filter(s => s[0] === "#" || !cache.has(s[0])).map(s => s[0] !== "#" && (mn.pages || {})[s[0]] ? [s[0], mn.pages[s[0]]] : s);
      subs = subs.filter((s, i) => s[0] !== "#" || (subs[i + 1] && subs[i + 1][0] !== "#"));
      if (!subs.some(s => s[0] !== "#")) return null;
      return [g[0], (mn.titres || {})[g[0]] || g[1], g[2], subs];
    }).filter(Boolean);
    return L;
  };
  M.groupes = G => { const m = M.courant(); if (!m) return G; const i = Math.max(1, G.findIndex(g => g[0] === "acc") + 1);
    let L = [...G.slice(0, i), m.groupe, ...G.slice(i)];
    if (!m.menus || (S.cur && S.cur.menusComplets)) return L;
    L = adapter(L, m.menus);
    // groupes placés juste après celui du métier (ex. Projets et bailleurs pour une ONG)
    for (const k of [...(m.menus.apres || [])].reverse()) { const j = L.findIndex(g => g[0] === k); if (j < 0) continue; const [g] = L.splice(j, 1); const pos = L.findIndex(x => x[0] === m.groupe[0]); L.splice(pos + 1, 0, g); }
    return L; };
  M.accueil = D => { const m = M.courant(); if (!m || !m.accueil) return ""; try { return m.accueil(D); } catch (e) { console.error(e); return ""; } };
  // base légale de chaque page métier, affichée sous le titre (def.bases : { page: [références] })
  M.apresRendu = (k, host) => { const m = M.mods.find(x => x.bases && x.bases[k]); if (!m || !host) return; const ph = host.querySelector(".ph"); if (ph && !host.querySelector(".base-legale")) ph.insertAdjacentHTML("afterend", M.base(m.bases[k])); };
  M.lier = host => { const m = M.courant(); if (m && m.lier) m.lier(host); };

  // ---------- outils communs ----------
  M.role = () => A.role();
  M.roleDans = (...L) => { const r = A.role(); return r === "Propriétaire" || r === "Administrateur" || L.includes(r); };
  M.heure = () => new Date().toTimeString().slice(0, 5);
  M.age = naiss => { if (!naiss) return ""; const n = new Date(naiss), a = new Date(); let x = a.getFullYear() - n.getFullYear(); if (a < new Date(a.getFullYear(), n.getMonth(), n.getDate())) x--; return x >= 0 ? x : ""; };
  M.ageTxt = naiss => { const x = M.age(naiss); if (x === "") return ""; if (x >= 2) return x + " ans"; const n = new Date(naiss), a = new Date(); const mois = (a.getFullYear() - n.getFullYear()) * 12 + a.getMonth() - n.getMonth() - (a.getDate() < n.getDate() ? 1 : 0); return Math.max(0, mois) + " mois"; };
  M.num = (cle, prefixe) => S.prochainNumero(cle, prefixe);
  M.opts = (L, vide) => [...(vide !== undefined ? [{ v: "", t: vide }] : []), ...L];
  // comptes de trésorerie : classe 5 (SYSCOHADA, SYCEBNL, CIMA) ; classe 1 pour les systèmes financiers décentralisés (101 caisse, 105 Mobile Money, 11 banques)
  M.tresos = () => Object.values(S.cur.plan).filter(c => !c._del && c.actif !== false && (S.cur.ref === "SFD" ? /^1[01]/.test(c.id) : /^5[2-8]/.test(c.id)) && c.id.length >= 3).sort((a, b) => a.id < b.id ? -1 : 1).map(c => ({ v: c.id, t: c.id + " · " + c.lib }));
  M.sections = () => S.vals("sections").filter(x => x.actif !== false).sort((a, b) => a.id < b.id ? -1 : 1);
  M.compteOk = c => !!(c && E.compte(S.cur, c));
  // compte de produit : le compte demandé s'il existe, sinon son parent le plus proche, sinon le compte de liaison des ventes
  M.compteProduit = c => { let x = String(c || ""); while (x.length > 2 && !E.compte(S.cur, x)) x = x.slice(0, -1); return E.compte(S.cur, x) ? x : E.liaison(S.cur, 2); };

  // tiers « client » (ou fournisseur) : créé au besoin avec son sous-compte individuel, sous le compte demandé s'il existe
  M.tiers = (id, nom, opt = {}) => {
    const D = S.cur; const t = D.tiers[id]; if (t && !t._del) return t;
    const type = opt.type || "Client"; const base = E.liaison(D, ({ Client: 1, Fournisseur: 4, Organisme: 10 })[type] || 1);
    const parent = opt.parent && E.compte(D, opt.parent) ? opt.parent : base;
    let compte = parent; if (D.liaisonIndividuels !== false) { try { compte = S.nouveauSousCompte(parent, nom); } catch (e) { compte = parent; } }
    return S.put("tiers", { id, nom, type, compte, delai: opt.delai || 0, nif: "", tel: opt.tel || "", email: "", adresse: opt.adresse || "", ...(opt.extra || {}) }, { silent: true });
  };

  // facture de vente comptabilisée (lignes : { des, qte, pu, compte, section, article })
  M.facturer = ({ tiers, date, objet, lignes, notes, echeance, origine, base, tva }) => {
    const P = window.PAGES;
    const f = S.put("factures", { type: "V", nature: "FAC", num: P.facNumero("V", "FAC"), date, echeance: echeance || date, tiers, objet, tvaDef: 0, aib: 0,
      lignes: lignes.map(l => ({ article: l.article || "", des: l.des, qte: E.num(l.qte) || 1, pu: E.round(E.num(l.pu), 6), remise: 0, tva: String(l.tva ?? tva ?? "0"), compte: l.article ? "" : M.compteProduit(l.compte), ...(l.section ? { section: l.section } : {}) })),
      statut: "Brouillon", notes: notes || "", ...(origine ? { origine } : {}), ...(base ? { base: [].concat(base) } : {}) });
    // règles des textes de référence sur l'écriture de la facture avant de la comptabiliser : une règle « ko » l'arrête
    if (window.REGLES) { const ecr = E.facEcriture(S.cur, f); const R = REGLES.controler({ D: S.cur, lignes: ecr.lignes, date: f.date, lib: ecr.lib, source: "metier" }); const ko = R.find(m => m.niveau === "ko");
      if (ko) { S.del("factures", f.id); throw new Error(ko.message + (ko.textes && ko.textes.length ? " (" + ko.textes.join(", ") + ")" : "")); }
      const av = R.filter(m => m.niveau === "av").map(m => m.message); if (av.length) S.put("factures", { ...S.cur.factures[f.id], alertes: av }, { silent: true }); }
    P.facPoster(S.cur.factures[f.id]); return S.cur.factures[f.id];
  };
  // règlement d'une facture (encaissement), comptabilisé tout de suite
  M.encaisser = ({ facture, date, montant, mode, compteTreso, ref, lib }) => {
    const D = S.cur; const f = D.factures[facture];
    const r = S.put("reglements", { sens: "Encaissement", date, tiers: f.tiers, facture: f.id, mode: mode || "Espèces", compteTreso, montant: E.round(E.num(montant), 6), lib: lib || ("Règlement " + f.num), ref: ref || "" });
    const pc = S.posterAuto(E.regEcriture(D, r), { type: "Règlement", id: r.id, num: f.num });
    return S.put("reglements", { ...D.reglements[r.id], piece: pc.id }, { silent: true });
  };
  M.reste = fid => { const D = S.cur; const f = D.factures[fid]; return f && !f._del ? E.facReste(D, f) : 0; };

  // ---------- textes de référence (SYSCOHADA révisé, AUDCIF, CGI, SYCEBNL, CIMA, SFD, fiches) ----------
  // une référence s'écrit « CGI art. 292 », « SYSCOHADA 706 » ou une recherche libre ; elle renvoie au passage dans Textes de référence
  M.texte = ref => { const T = window.TEXTES; if (!T) return null; try { const m = /^CGI art\.?\s*([\dA-Za-z-]+)/i.exec(ref); const L = m ? T.article(m[1]) : (T.chercher(ref, { n: 1 }) || []); const e = L[0]; return e ? (T.extrait(e.id) || e) : null; } catch (e) { return null; } };
  M.base = (refs, titre) => { refs = [].concat(refs || []).filter(Boolean); if (!refs.length) return "";
    return `<div class="base-legale"><b>${U.esc(titre || "Base légale")} :</b> ${refs.map(r => { const t = M.texte(r); return `<a href="#/txt/${encodeURIComponent(t ? t.r && t.s === "CGI" ? "CGI " + t.r : r : r)}" title="${U.esc(t ? (t.d || t.s) + " · " + (t.t || "") : "Rechercher dans les textes de référence")}">${U.esc(r)}</a>`; }).join(" · ")}</div>`; };
  // écriture d'un espace métier : contrôlée comme une saisie (exercice ouvert, période non verrouillée, équilibre, comptes)
  // puis par les règles tirées des textes (REGLES) : une règle « ko » bloque, une alerte est gardée sur la pièce et signalée
  M.ecrire = (jrn, date, lib, ref, lignes, base) => {
    const d = S.cur; const p = { jrn, date, lib, ref, lignes: lignes.map(l => ({ ...l, lib: l.lib || lib })) };
    const err = E.verifierPiece(d, p); if (err.length) throw new Error(err[0]);
    const R = window.REGLES ? REGLES.controler({ D: d, lignes: p.lignes, date, lib, source: "metier" }) : [];
    const ko = R.find(m => m.niveau === "ko"); if (ko) throw new Error(ko.message + (ko.textes && ko.textes.length ? " (" + ko.textes.join(", ") + ")" : ""));
    const av = [...new Set([...(E.controlesSaisie ? E.controlesSaisie(d, p, { sansRegles: true, source: "metier" }) : []), ...R.filter(m => m.niveau === "av").map(m => m.message)])];
    S.assurerComptes(p.lignes.map(l => l.compte));
    const pc = S.enregistrerPiece({ ...p, origine: { type: "Espace métier", num: ref || "" }, ...(base && [].concat(base).length ? { base: [].concat(base) } : {}), ...(av.length ? { alertes: av } : {}) }, S.STATUT_AUTO);
    if (av.length) U.toast("Écriture " + pc.num + " enregistrée en brouillon. Point à vérifier : " + av[0], "err");
    return pc;
  };

  // tableau de petites cartes chiffrées
  M.kpis = L => `<div class="kpis">${L.map(([t, v, s, cl]) => `<div class="card kpi"><small>${U.esc(t)}</small><b class="${cl || ""}">${v}</b><span>${U.esc(s || "")}</span></div>`).join("")}</div>`;
  M.mois = d => (d || E.today()).slice(0, 7);

  // ======================================================================
  // Espaces métier décrits par des données (registres et opérations) : pharmacie, hôtel, transport, immobilier, BTP…
  // def : { id, secteurs, titre, ico, roles, bases, kpis(D), rubriques: [[titre, [clés]]], fiches: { clé: {…} }, ops: { clé: {…} } }
  //   fiche : { titre, sous, prefixe, champs: [champ], colonnes: [{ k, t, al, f }], nom(rec) }
  //   op    : { titre, sous, prefixe, champs, colonnes, valider(v, H), comptabiliser(v, H) → { facture, piece, … }, statut(rec, H),
  //            actions: [{ id, titre, quand(rec, H), faire: async (rec, H) → champs modifiés }], imprimer(rec, H) → html, base }
  //   champ : { k, l, t: "texte" | "num" | "date" | "sel" | "area" | "chk" | "fiche:<clé>" | "article" | "client" | "tresor" | "employe" | "compte", o, v, req, w, h }
  // Chaque écriture passe par M.ecrire (contrôles de saisie et règles des textes) et chaque facture par M.facturer.
  // ======================================================================
  const DECL = M.decl = {};
  const fichesDe = type => S.vals("fiches").filter(f => f.type === type && !f._del);
  const opsDe = type => S.vals("opsmetier").filter(f => f.type === type && !f._del);
  M.fichesDe = fichesDe; M.opsDe = opsDe;
  const nomFiche = (def, type, rec) => { if (!rec) return ""; const f = def.fiches[type]; return f && f.nom ? f.nom(rec) : (rec.nom || rec.lib || rec.num || rec.id); };
  const helpers = (def, base) => ({ D: S.cur, base, cpt: (...L) => L.find(c => E.compte(S.cur, c)) || L[L.length - 1], tiers: M.tiers, fiche: id => { const f = S.cur.fiches[id]; return f && !f._del ? f : null }, fiches: fichesDe, ops: opsDe,
    nom: (type, rec) => nomFiche(def, type, rec), facturer: o => M.facturer({ ...o, base: o.base || base }), ecrire: (jrn, date, lib, ref, L) => M.ecrire(jrn, date, lib, ref, L, base), encaisser: M.encaisser,
    jrn: { ventes: E.jrnDefaut(S.cur, "ventes"), achats: E.jrnDefaut(S.cur, "achats"), od: E.jrnDefaut(S.cur, "od"), treso: c => E.journalTreso(S.cur, c) }, caisse: () => ((M.tresos().find(o => /^57|^10/.test(o.v)) || M.tresos()[0]) || {}).v,
    mouvement: o => S.put("mouvements", { _t: Date.now(), ...o }), stock: a => E.stockEtat(S.cur, a).qte, reste: M.reste, num: (c, p) => M.num(c, p), m: U.m, d: U.d, esc: U.esc, today: E.today, addDays: E.addDays, n: E.num, round: E.round });
  const champ = (def, c, v) => { const t = c.t || "texte"; const base = { k: c.k, l: c.l, v: v != null ? v : (typeof c.v === "function" ? c.v() : c.v), req: c.req, w: c.w || "half", h: c.h, ph: c.ph, ro: c.ro };
    if (t.startsWith("fiche:")) { const ty = t.slice(6); return { ...base, t: "sel", o: M.opts(fichesDe(ty).filter(r => r.actif !== false).map(r => ({ v: r.id, t: nomFiche(def, ty, r) })), "— Choisir —") }; }
    if (t === "article") return { ...base, t: "sel", o: M.opts(S.vals("articles").filter(a => !a._del).sort((a, b) => a.des.localeCompare(b.des, "fr")).map(a => ({ v: a.id, t: a.des + (a.service ? "" : " · stock " + E.fmt(E.stockEtat(S.cur, a.id).qte, 0)) })), "— Choisir —") };
    if (t === "client") return { ...base, t: "sel", o: M.opts(S.vals("tiers").filter(x => !x._del && x.type === "Client").sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map(x => ({ v: x.id, t: x.nom })), "— Choisir —"), add: { label: "Créer", create: async () => { const r = await U.modal({ title: "Nouveau client", w: 520, fields: [{ k: "nom", l: "Nom", req: 1, w: "full" }, { k: "tel", l: "Téléphone", w: "half" }, { k: "ifu", l: "IFU", w: "half" }] }); if (!r) return null; return M.tiers("CL-" + E.uid().slice(0, 6).toUpperCase(), r.nom, { tel: r.tel, extra: { nif: r.ifu } }).id; }, options: () => M.opts(S.vals("tiers").filter(x => !x._del && x.type === "Client").map(x => ({ v: x.id, t: x.nom })), "— Choisir —") } };
    if (t === "tresor") return { ...base, t: "sel", o: M.tresos(), v: base.v || (((M.tresos().find(o => /^57|^10/.test(o.v)) || M.tresos()[0]) || {}).v) };
    if (t === "employe") return { ...base, t: "sel", o: M.opts(S.vals("employes").filter(x => !x._del).map(x => ({ v: x.id, t: x.nom })), "— Choisir —") };
    if (t === "texte") return { ...base, t: undefined };
    return { ...base, t, o: c.o };
  };
  const lireVals = (cs, v) => { const o = { ...v }; for (const c of cs) if (c.t === "num") o[c.k] = v[c.k] === "" ? "" : E.num(v[c.k]); return o; };
  const ficheForm = async (def, type, id) => { const F = def.fiches[type]; const old = id ? S.cur.fiches[id] : null; let cree = null;
    await U.modal({ title: old ? F.titre1 + " " + nomFiche(def, type, old) : "Nouveau · " + F.titre1, sub: F.sous || "", w: F.w || 820, fields: F.champs.map(c => champ(def, c, old ? old[c.k] : undefined)),
      onSave: v => { const x = lireVals(F.champs, v); if (F.valider) { const e = F.valider(x, helpers(def, F.base)); if (e) return e; } const rec = { ...(old || {}), ...x, type }; if (!old && F.prefixe) rec.num = M.num("F" + type, F.prefixe); cree = S.put("fiches", rec).id; } });
    return cree; };
  const opForm = async (def, type, id, pre) => { const O = def.ops[type]; const old = id ? S.cur.opsmetier[id] : null; let cree = null; const H = helpers(def, O.base);
    if (old && (old.piece || old.facture) && !O.modifiable) throw new Error("Opération comptabilisée : elle ne se modifie plus (annulez-la par une écriture contraire).");
    await U.modal({ title: old ? O.titre1 + " " + (old.num || "") : "Nouveau · " + O.titre1, sub: O.sous || "", w: O.w || 860, fields: O.champs.map(c => champ(def, c, old ? old[c.k] : pre && pre[c.k])), html: O.aide ? `<p class="mut sm">${O.aide}</p>` : "",
      after: O.apercu ? `<div class="card soft" id="apx"></div>` : "",
      onChange: O.apercu ? (k, v, md) => { const x = lireVals(O.champs, U.formVals(md)); try { md.querySelector("#apx").innerHTML = O.apercu(x, H) || ""; } catch (e) { md.querySelector("#apx").textContent = ""; } } : undefined,
      ok: old ? "Enregistrer" : O.comptabiliser ? "Enregistrer et comptabiliser" : "Enregistrer",
      onSave: v => { const x = lireVals(O.champs, v); if (O.valider) { const e = O.valider(x, H, old); if (e) return e; }
        let rec = { ...(old || {}), ...x, type }; if (!old) { rec.num = M.num("O" + type, O.prefixe || type.toUpperCase() + "-"); rec.cree = E.today(); }
        if (!old && O.comptabiliser) { const r = O.comptabiliser(rec, H) || {}; rec = { ...rec, ...(r.facture ? { facture: r.facture.id } : {}), ...(r.piece ? { piece: r.piece.id } : {}), ...(r.extra || {}) }; }
        cree = S.put("opsmetier", rec).id; } });
    if (cree && O.apres) await O.apres(S.cur.opsmetier[cree], H);
    return cree; };
  const encForm = async (rec, H) => { const D = S.cur, f = D.factures[rec.facture]; const reste = E.facReste(D, f); if (reste <= 0) throw new Error("Rien à encaisser.");
    const v = await U.modal({ title: "Encaisser · " + f.num, sub: f.objet, w: 560, fields: [{ k: "montant", l: "Montant reçu", t: "num", v: reste, req: 1, w: "half" }, { k: "date", l: "Date", t: "date", v: E.today(), w: "half" }, { k: "mode", l: "Mode", t: "sel", o: ["Espèces", "Mobile Money", "Carte", "Chèque", "Virement"], v: "Espèces", w: "half" }, { k: "treso", l: "Caisse ou banque", t: "sel", o: M.tresos(), v: H.caisse(), w: "half" }, { k: "ref", l: "Référence", w: "full" }],
      ok: "Encaisser", onSave: x => { if (!(E.num(x.montant) > 0) || E.num(x.montant) > reste + 0.5) return "Montant invalide (reste : " + U.m(reste) + ")."; if (x.mode !== "Espèces" && !x.ref) return "Indiquez la référence de la transaction."; } });
    if (!v) return; M.encaisser({ facture: f.id, date: v.date, montant: v.montant, mode: v.mode, compteTreso: v.treso, ref: v.ref }); U.toast("Encaissé : " + U.m(v.montant) + "."); };
  const pageFiche = (def, type) => ({ render(host) { const F = def.fiches[type]; const H = helpers(def, F.base);
    const rows = fichesDe(type).map(r => ({ ...r, _nom: nomFiche(def, type, r) }));
    host.innerHTML = A.entete(F.titre, rows.length + " " + (F.unite || "fiche(s)") + (F.resume ? " · " + F.resume(rows, H) : ""), [U.btn("+ " + F.titre1, "pri", "new"), U.btn("Modifier", "sec", "edit"), ...(F.actions || []).map(a => U.btn(a.titre, "sec", "fa:" + a.id)), U.btn("Imprimer la liste", "sec", "print"), U.btn("Supprimer", "ghost", "del")].join("")) + `<div id="tb"></div>`;
    const cols = (F.colonnes || [{ k: "_nom", t: F.titre1 }]).map(c => ({ ...c, f: c.f ? (r => c.f(r, H)) : undefined }));
    const T = U.table(host.querySelector("#tb"), { titre: type, rows, cols, onOpen: id => ficheForm(def, type, id).then(x => x && A.route()), empty: "Aucune fiche : cliquez sur « + " + F.titre1 + " »." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await ficheForm(def, type)) A.route(); return; }
      if (a === "print") return U.imprimer(F.titre, `<h2>${U.esc(F.titre)}</h2><table><tr>${cols.map(c => `<th>${U.esc(c.t)}</th>`).join("")}</tr>${rows.map(r => `<tr>${cols.map(c => `<td>${c.f ? c.f(r) : U.esc(r[c.k] ?? "")}</td>`).join("")}</tr>`).join("")}</table>`, { paysage: cols.length > 6 });
      const id = T.one(); if (!id) throw new Error("Sélectionnez une ligne."); const r = S.cur.fiches[id];
      if (a === "edit") { if (await ficheForm(def, type, id)) A.route(); }
      if (a === "del") { if (F.utilise && F.utilise(r, H)) throw new Error("Cette fiche est utilisée par des opérations : rendez-la inactive plutôt."); if (await U.confirm("Supprimer « " + nomFiche(def, type, r) + " » ?", "Supprimer", true)) { S.del("fiches", id); A.route(); } }
      if (a.startsWith("fa:")) { const ac = F.actions.find(x => x.id === a.slice(3)); const ch = await ac.faire(r, H); if (ch) S.put("fiches", { ...S.cur.fiches[id], ...ch }); A.route(); } });
  } });
  const pageOp = (def, type) => ({ render(host) { const O = def.ops[type]; const H = helpers(def, O.base); const D = S.cur;
    const rows = opsDe(type).map(r => { const f = r.facture && D.factures[r.facture]; const reste = f ? E.facReste(D, f) : 0; return { ...r, _montant: O.montant ? O.montant(r, H) : f ? E.facTotaux(D, f).net : r.piece && D.pieces[r.piece] ? E.pieceTotaux(D.pieces[r.piece]).td : E.num(r.montant), _reste: reste, _statut: O.statut ? O.statut(r, H) : f ? (reste <= 0 ? "Payée" : "À encaisser") : r.piece ? "Comptabilisée" : "Enregistrée" }; }).sort((a, b) => String(b.date || b.cree || "") < String(a.date || a.cree || "") ? -1 : 1);
    const acts = O.actions || [];
    host.innerHTML = A.entete(O.titre, rows.length + " opération(s)" + (O.resume ? " · " + O.resume(rows, H) : ""), [U.btn("+ " + O.titre1, "pri", "new"), ...(O.modifiable || !O.comptabiliser ? [U.btn("Modifier", "sec", "edit")] : []), ...acts.map(a => U.btn(a.titre, "sec", "oa:" + a.id)), U.btn("Encaisser", "sec", "enc"), ...(O.imprimer ? [U.btn("Imprimer la fiche", "sec", "imp")] : []), U.btn("Supprimer", "ghost", "del")].join("")) + `<div id="tb"></div>`;
    // ancienne « Caisse du magasin » : une entreprise commerciale est dirigée vers la nouvelle caisse (ses anciens tickets restent consultables ici)
    if (type === "tkt" && window.COMMERCE && (D.secteur === "commerce" || COMMERCE.config(D))) host.querySelector("#tb").insertAdjacentHTML("beforebegin", `<div class="banner info" style="margin-bottom:10px">La caisse de la gestion commerciale remplace cette page : paniers, codes-barres, moyens de paiement, sessions et écarts de caisse. Les tickets déjà saisis ici restent consultables. <a class="b pri sm" href="#/pos" style="margin-left:8px">Ouvrir la caisse</a></div>`);
    const cols = [{ k: "num", t: "N°", mono: 1 }, ...(O.colonnes || []).map(c => ({ ...c, f: c.f ? (r => c.f(r, H)) : undefined })), { k: "_montant", t: O.libMontant || "Montant", al: "r", f: r => U.m(r._montant) }, { k: "_statut", t: "Statut", f: r => `<span class="pill p${/Payée|Comptabilisée|Terminé|Soldé|Livré|Réalisé/.test(r._statut) ? "g" : /retard|Annul/.test(r._statut) ? "r" : "o"}">${U.esc(r._statut)}</span>` }];
    const chips = [{ t: "Toutes" }, ...[...new Set(rows.map(r => r._statut))].map(s => ({ t: s, f: r => r._statut === s }))];
    const T = U.table(host.querySelector("#tb"), { titre: type, rows, cols, chips: chips.length > 2 ? chips : undefined, foot: R => cols.map((c, i) => c.k === "_montant" ? U.m(R.reduce((s, r) => s + r._montant, 0)) : i === 1 ? "Total" : ""), onOpen: id => O.imprimer ? U.imprimer(O.titre1 + " " + (D.opsmetier[id].num || ""), O.imprimer(D.opsmetier[id], H)) : null, empty: "Aucune opération." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await opForm(def, type)) A.route(); return; }
      const id = T.one(); if (!id) throw new Error("Sélectionnez une opération."); const r = D.opsmetier[id];
      if (a === "edit") { if (await opForm(def, type, id)) A.route(); }
      if (a === "imp") U.imprimer(O.titre1 + " " + (r.num || ""), O.imprimer(r, H));
      if (a === "enc") { if (!r.facture) throw new Error("Cette opération n'a pas de facture à encaisser."); await encForm(r, H); A.route(); }
      if (a === "del") { if (r.piece || r.facture) throw new Error("Opération comptabilisée : annulez-la par un avoir ou une écriture contraire, elle ne se supprime pas (AUDCIF, intangibilité des écritures)."); if (await U.confirm("Supprimer l'opération " + (r.num || "") + " ?", "Supprimer", true)) { S.del("opsmetier", id); A.route(); } }
      if (a.startsWith("oa:")) { const ac = acts.find(x => x.id === a.slice(3)); if (ac.quand && !ac.quand(r, H)) throw new Error(ac.refus || "Action impossible pour cette opération."); const ch = await ac.faire(r, H); if (ch) S.put("opsmetier", { ...D.opsmetier[id], ...ch }); A.route(); } });
  } });
  M.declarer = def => {
    DECL[def.id] = def; const P = window.PAGES; const bases = {};
    for (const [k, F] of Object.entries(def.fiches || {})) { P[k] = pageFiche(def, k); if (F.base) bases[k] = F.base; }
    for (const [k, O] of Object.entries(def.ops || {})) { P[k] = pageOp(def, k); if (O.base) bases[k] = O.base; }
    const pages = []; for (const [t, L] of def.rubriques) { pages.push(["#", t]); for (const k of L) pages.push([k, (def.ops[k] || def.fiches[k]).titre]); }
    const btns = (def.raccourcis || []).map(k => U.btn("+ " + (def.ops[k] || def.fiches[k]).titre1, "sec", "dcl:" + def.id + ":" + k)).join("");
    M.reg({ id: def.id, secteurs: def.secteurs, groupe: [def.id, def.titre, def.ico, pages], roles: def.roles || {}, bases: { ...bases, ...(def.bases || {}) }, ...(def.menus ? { menus: def.menus } : {}),
      accueil: D => { const H = helpers(def); return `<div class="card metier"><div class="ch">${U.esc(def.titre)} · ${U.d(E.today())}</div>${M.kpis((def.kpis ? def.kpis(H) : []).slice(0, 6))}<div class="btl">${btns}</div></div>`; },
      lier: host => host.addEventListener("click", e => { const b = e.target.closest("[data-act^='dcl:" + def.id + ":']"); if (!b) return; const k = b.dataset.act.split(":")[2]; A.action(async () => { if (def.ops[k] ? await opForm(def, k) : await ficheForm(def, k)) location.hash = "#/" + k; }); }) });
  };
})();

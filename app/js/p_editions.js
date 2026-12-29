/* NexaCompta — page « Éditions » (Comptabilité › Consultation › Éditions), comme le menu « États » d'Hypersoft ou « État » de Sage 100 :
   toutes les impressions, les PDF et les exportations du logiciel au même endroit, rangés par famille.
   Pour chaque état : les options, l'aperçu à l'écran, puis « Imprimer l'état », « Enregistrer en PDF » et « Excel (CSV) ».
   - états calculés par js/editions.js (livres comptables, tiers, statistiques commerciales) ;
   - états des autres pages (états financiers, liasse, tableau de bord, listes…) : la page est préparée en arrière-plan et son impression
     ou son export est repris ici (U._capture), sans rien imprimer ni télécharger tant que l'utilisateur ne l'a pas demandé.
   Les documents d'une opération (facture, devis, ticket, bon de commande, bulletin de paie, pièce) s'impriment aussi depuis leur fiche. */
(function () {
  "use strict";
  const P = window.PAGES, U = window.UI, S = window.STORE, E = window.ENGINE, A = window.APP, ED = window.EDITIONS;
  const d = () => S.cur;
  const st = () => P._edt || (P._edt = { id: "balance", o: {} });

  // ---------- états des autres pages ----------
  // page : page qui produit l'état ; print / csv : action de son bouton d'impression / d'export ("table" : export de la liste) ;
  // fichiers : exports en fichier (téléchargés tels quels)
  const CAPT = [
    { g: "Comptabilité", id: "tdb", t: "Tableau de bord", d: "Chiffres clés, évolution mensuelle, alertes et ratios de la période.", page: "acc", print: "print" },
    { g: "Comptabilité", id: "ecritures", t: "Liste des écritures", d: "Toutes les lignes d'écritures validées de l'exercice.", page: "ecr", csv: "table" },
    { g: "Comptabilité", id: "plan", t: "Plan comptable", d: "Comptes du plan du dossier avec leur intitulé.", page: "pln", print: "print", csv: "exp" },
    { g: "Comptabilité", id: "eta", t: "États financiers", d: "Bilan, compte de résultat, tableau des flux de trésorerie (SYSCOHADA révisé).", page: "eta", print: "print", csv: "csv" },
    { g: "Comptabilité", id: "ran", t: "Reports à nouveau", d: "Écriture d'à-nouveaux de l'exercice suivant, compte par compte.", page: "ran", print: "printprev", csv: "csvprev" },
    { g: "Comptabilité", id: "fec", t: "Fichier des écritures (FEC)", d: "Export de toutes les écritures au format fichier des écritures comptables.", page: "par", fichiers: [["fec", "Télécharger le FEC"], ["csv", "Télécharger les écritures (CSV)"]] },
    { g: "Analytique et budget", id: "ana", t: "État analytique", d: "Charges et produits par axe et section analytique.", page: "ana", print: "print", csv: "csv" },
    { g: "Analytique et budget", id: "bud", t: "Suivi du budget annuel", d: "Budget, réalisé et écart par compte.", page: "bud", print: "print", csv: "csv" },
    { g: "Tiers", id: "tiers", t: "Liste des clients et fournisseurs", d: "Fiches des tiers : compte, IFU, téléphone, solde.", page: "tie", csv: "table" },
    { g: "Ventes", id: "fv", t: "Liste des factures de vente", d: "Factures, avoirs et devis avec montants et état.", page: "ven", csv: "table" },
    { g: "Achats", id: "fa", t: "Liste des factures fournisseurs", d: "Factures et avoirs reçus avec montants et état.", page: "ach", csv: "table" },
    { g: "Stock", id: "articles", t: "Articles et stock", d: "Articles, quantités en stock et prix.", page: "stk", csv: "table" },
    { g: "Stock", id: "inventaires", t: "Liste des inventaires", d: "Inventaires du stock : date, magasin, état, écarts.", page: "inv", csv: "table" },
    { g: "Immobilisations", id: "immos", t: "Tableau des immobilisations", d: "Valeurs d'origine, amortissements et valeurs nettes.", page: "imm", csv: "table" },
    { g: "Trésorerie", id: "reglements", t: "Liste des règlements", d: "Encaissements et décaissements de l'exercice.", page: "reg", csv: "table" },
    { g: "Trésorerie", id: "rapprochement", t: "État de rapprochement bancaire", d: "Dernier rapprochement du relevé et du compte banque.", page: "rap", print: "print" },
    { g: "Fiscalité", id: "declaration", t: "Déclaration fiscale du mois", d: "La déclaration affichée dans Fiscalité › Déclarations fiscales.", page: "dec", print: "print", csv: "csv" },
    { g: "Fiscalité", id: "liasse", t: "Liasse fiscale", d: "Liasse SYSCOHADA : impression, Excel et dossier complet.", page: "lia", print: "pdf", fichiers: [["xlsx", "Télécharger la liasse Excel"], ["zip", "Télécharger le dossier complet (.zip)"]] },
    { g: "Projets", id: "suivibud", t: "Suivi budgétaire des projets", d: "Budget, dépenses et reste par projet et par ligne.", page: "pbu", csv: "csv" },
    { g: "Archives", id: "mecef", t: "Archive des factures normalisées", d: "Archive e-MECeF des factures normalisées (JSON).", page: "fne", fichiers: [["archive", "Télécharger l'archive (JSON)"]] }
  ];
  P.EDITIONS_PAGES = CAPT;
  const ORDRE = ["Comptabilité", "Analytique et budget", "Tiers", "Ventes", "Achats", "Stock", "Immobilisations", "Trésorerie", "Fiscalité", "Projets", "Activité", "Paramètres", "Archives"];
  // 3.35 : toutes les autres pages du menu qui impriment ou affichent une liste ont leur état ici (« auto » : leur impression, sinon leur liste)
  const FAMILLE_MENU = { cpt: "Comptabilité", gven: "Ventes", gach: "Achats", gmag: "Stock", tre: "Trésorerie", ges: "Tiers", prj: "Projets", fsc: "Fiscalité", par: "Paramètres" };
  const SANS_ETAT = ["edt", "pos", "cab", "scan", "qs", "txt", "syn", "tel", "dgi", "par", "cmc", "aid", "clo", "acc", "rep", "cso", "isc", "fis", "pst"];
  const automatiques = () => { const deja = new Set(CAPT.map(e => e.page).concat(Object.keys(P.EDITION_DE_PAGE || {}))); const out = []; const vus = new Set();
    const ajouter = (code, lib, g) => { if (vus.has(code) || deja.has(code) || SANS_ETAT.includes(code) || !P[code] || typeof P[code].render !== "function") return; vus.add(code);
      out.push({ g, id: "pg-" + code, t: lib, d: "Ce qu'affiche la page « " + lib + " » : son impression, ou sa liste.", page: code, print: "auto", csv: "table", auto: true }); };
    for (const g of (A.GROUPES || [])) for (const x of g[3] || []) if (x[0] !== "#") ajouter(x[0], x[1], FAMILLE_MENU[g[0]] || "Activité");
    for (const x of (A.MENU || [])) ajouter(x[0], x[1], "Activité");
    return out; };
  const NOMS_NATIFS = { "Gestion commerciale": "Ventes" };
  const accessible = e => !e.page || (P[e.page] && (!A.peut || A.peut(e.page)));
  // catalogue complet, par famille : états calculés + états repris des pages
  P.catalogueEditions = () => {
    const F = {}; const aj = (g, e) => (F[g] = F[g] || []).push(e);
    for (const g of ED.GROUPES) for (const e of g.etats) aj(NOMS_NATIFS[g.t] || g.t, { ...e, natif: true, base: g.base });
    for (const e of CAPT.concat(automatiques())) if (accessible(e)) aj(e.g, { ...e, o: [] });
    return ORDRE.filter(g => F[g]).map(g => ({ t: g, etats: F[g] }));
  };
  const trouver = id => { for (const g of P.catalogueEditions()) for (const e of g.etats) if (e.id === id) return { ...e, groupe: g.t }; return null; };
  // page qui a un état ici : son bouton « Ouvrir dans Éditions » ouvre cet état dans Éditions
  P.EDITION_DE_PAGE = { bal: "balance", gl: "grandlivre", jrn: "journal", bro: "brouillard", eqv: "controle", par: "fec", fne: "mecef" };
  CAPT.forEach(e => { if (!P.EDITION_DE_PAGE[e.page]) P.EDITION_DE_PAGE[e.page] = e.id; });

  // une impression = un état produit par js/editions.js, imprimé avec l'en-tête du dossier
  P.imprimerEdition = (id, o = {}) => { const X = ED.produire(d(), id, o); U.imprimer(X.titre, `<p class="mut">${U.esc(X.sous || "")}</p>` + X.html, { sous: X.sous, paysage: X.paysage }); return X; };
  P.ouvrirEdition = (id, o = {}) => { const s = st(); s.id = id; s.o = { ...s.o, ...o }; s.res = null; location.hash = "#/edt/" + id; };

  // ---------- reprise de l'état d'une autre page ----------
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const tablesEnLignes = html => { const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html"); const L = [];
    doc.querySelectorAll("table").forEach((t, i) => { if (i) L.push([]); t.querySelectorAll("tr").forEach(r => L.push([...r.children].flatMap(c => [c.textContent.replace(/\s+/g, " ").trim(), ...Array(Math.max(0, (+c.getAttribute("colspan") || 1) - 1)).fill("")]))); });
    return L; };
  const lignesEnTable = (rows, max) => !rows.length ? "<p>Aucune ligne.</p>" : `<table><thead><tr>${rows[0].map(c => `<th>${U.esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.slice(1, max + 1).map(r => `<tr>${r.map(c => `<td class="${/^-?[\d\s\u202f.,]+$/.test(String(c)) && /\d/.test(String(c)) ? "r" : ""}">${U.esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>${rows.length - 1 > max ? `<p class="mut">Aperçu des ${max} premières lignes sur ${rows.length - 1} : l'impression, le PDF et l'Excel contiennent tout.</p>` : ""}`;
  // prépare la page source en arrière-plan, déclenche son bouton et récupère l'impression ou l'export
  P.reprendreEtat = async (e, mode, act) => {
    const src = document.createElement("div"); src.className = "edt-source"; src.hidden = true; document.body.appendChild(src);
    let res = null; const old = U._capture; U._capture = { print: (t, c, o) => { res = { titre: t, html: c, opt: o || {} }; }, csv: (n, rows) => { res = { nom: n, csv: rows }; } };
    try {
      await P[e.page].render(src, []); await pause(80);
      // « auto » : le premier bouton d'impression de la page, sinon l'export de sa liste
      const b = act === "auto" ? ([...src.querySelectorAll("button")].find(x => /^Imprimer/.test(x.textContent.trim()) && !U.estDocument(x.textContent.trim()) && !x.dataset.pdf && x.dataset.act) || src.querySelector("[data-csv]"))
        : act === "table" ? src.querySelector("[data-csv]") : src.querySelector(`[data-act="${act}"]:not([data-pdf])`);
      if (!b) throw new Error("Aucune donnée à imprimer pour « " + e.t + " » dans ce dossier pour l'instant.");
      b.click();
      // une fenêtre d'options peut s'ouvrir (période, compte…) : on attend la réponse de l'utilisateur
      for (let i = 0; !res && i < 3000; i++) { await pause(100); if (i > 15 && !document.querySelector(".modal")) break; }
      if (!res) throw new Error("Rien à afficher pour « " + e.t + " » (aucune donnée, ou fenêtre fermée).");
      return res;
    } finally { U._capture = old; src.remove(); }
  };
  const fichier = async (e, act) => { const src = document.createElement("div"); src.className = "edt-source"; src.hidden = true; document.body.appendChild(src);
    try { await P[e.page].render(src, []); await pause(80); const b = src.querySelector(`[data-act="${act}"]:not([data-pdf])`); if (!b) throw new Error("Export non disponible pour ce dossier."); b.click(); await pause(300); for (let i = 0; i < 600 && document.querySelector(".modal"); i++) await pause(100); } finally { setTimeout(() => src.remove(), 30000); } };
  // produit l'état choisi : { titre, sous, html, csv, paysage }
  const produire = async (e, o) => {
    if (e.natif) { const X = ED.produire(d(), e.id, o); return { titre: X.titre, sous: X.sous, html: X.html, csv: X.csv, paysage: X.paysage, alerte: X.alerte }; }
    if (e.print === "auto") { const r = await P.reprendreEtat(e, "print", "auto");
      if (r.csv) return { titre: e.t, sous: "", html: lignesEnTable(r.csv, 300), csv: r.csv, nom: r.nom, paysage: (r.csv[0] || []).length > 6, tout: lignesEnTable(r.csv, 1e9) };
      return { titre: r.titre, sous: r.opt.sous || "", html: r.html, paysage: !!r.opt.paysage, csv: tablesEnLignes(r.html).length ? tablesEnLignes(r.html) : null }; }
    if (e.print) { const r = await P.reprendreEtat(e, "print", e.print); return { titre: r.titre, sous: r.opt.sous || "", html: r.html, paysage: !!r.opt.paysage, csvAct: e.csv }; }
    if (e.csv) { const r = await P.reprendreEtat(e, "csv", e.csv); return { titre: e.t, sous: "", html: lignesEnTable(r.csv, 300), csv: r.csv, nom: r.nom, paysage: (r.csv[0] || []).length > 6, tout: lignesEnTable(r.csv, 1e9) }; }
    return { titre: e.t, sous: "", html: "", fichiersSeuls: true };
  };
  P.produireEdition = produire; P.trouverEdition = trouver;

  // ---------- options ----------
  const champ = (k, o, D) => {
    const v = x => U.esc(x == null ? "" : x);
    switch (k) {
      case "per": return `<label>Du <input type="date" data-o="d1" value="${v(o.d1 || D.exoDebut)}"></label><label>au <input type="date" data-o="d2" value="${v(o.d2 || D.exoFin)}"></label>`;
      case "au": return `<label>Situation au <input type="date" data-o="au" value="${v(o.au || (E.today() > D.exoFin ? D.exoFin : E.today()))}"></label>`;
      case "jrn": return `<label>Journal <select data-o="jrn"><option value="">Tous les journaux</option>${E.journaux(D, true).map(j => `<option value="${v(j.code)}" ${o.jrn === j.code ? "selected" : ""}>${v(j.code + " · " + j.lib)}</option>`).join("")}</select></label>`;
      case "plage": return `<label>Comptes de <input class="mono" style="width:90px" list="dl-comptes" data-o="c1" value="${v(o.c1)}" placeholder="début"></label><label>à <input class="mono" style="width:90px" list="dl-comptes" data-o="c2" value="${v(o.c2)}" placeholder="fin"></label>`;
      case "niveau": return `<label>Détail <select data-o="niveau">${[["", "Comptes détaillés"], ["2", "Comptes à 2 chiffres"], ["3", "Comptes à 3 chiffres"], ["4", "Comptes à 4 chiffres"]].map(([x, t]) => `<option value="${x}" ${String(o.niveau || "") === x ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
      case "mvt": return `<label class="chk"><input type="checkbox" data-o="mvt" ${o.mvt ? "checked" : ""}> Seulement les comptes mouvementés</label>`;
      case "soldes": return `<label class="chk"><input type="checkbox" data-o="soldes" ${o.soldes ? "checked" : ""}> Seulement les comptes non soldés</label>`;
      case "tiers": return `<label>Tiers <select data-o="tiers"><option value="Client">Clients (comptes 41)</option><option value="Fournisseur" ${o.tiers === "Fournisseur" ? "selected" : ""}>Fournisseurs (comptes 40)</option></select></label>`;
      case "delai": return `<label>Délai de la mise en demeure <input type="number" min="1" style="width:70px" data-o="delai" value="${v(o.delai || 8)}"> jours</label>`;
      default: return "";
    }
  };
  const lire = host => { const o = {}; host.querySelectorAll("[data-o]").forEach(i => { o[i.dataset.o] = i.type === "checkbox" ? i.checked : i.value; }); return o; };

  // ---------- page ----------
  P.edt = { render(host, args) {
    const D = d(); const s = st(); const cat = P.catalogueEditions();
    if (args && args[0] && trouver(args[0]) && s.id !== args[0]) { s.id = args[0]; s.res = null; }
    const def = trouver(s.id) || cat[0].etats[0]; if (def.id !== s.id) { s.id = def.id; s.res = null; }
    let err = "";
    const afficher = () => {
      const R = s.res && s.res.id === def.id ? s.res.R : null;
      const btns = R && !R.fichiersSeuls ? U.btn("Imprimer l'état", "sec", "print") + U.btn("Excel (CSV)", "sec", "csv") : "";
      host.innerHTML = A.entete("Éditions", "Toutes les impressions, les PDF et les exportations, rangées par famille · les documents (factures, tickets, bons, bulletins) s'impriment aussi depuis leur fiche", btns) +
        `<div class="edt"><nav class="edt-liste" aria-label="États">${cat.map(g => `<div class="edt-g"><div class="edt-gt">${U.esc(g.t)}</div>${g.etats.map(e => `<button class="edt-e ${e.id === def.id ? "on" : ""}" data-e="${e.id}">${U.esc(e.t)}</button>`).join("")}</div>`).join("")}</nav>
        <section class="edt-corps"><div class="card"><div class="edt-tete"><div><b>${U.esc(def.t)}</b><div class="mut sm">${U.esc(def.d || "")}${def.base ? " · " + U.esc(def.base) : ""}</div></div>${R && R.alerte ? `<span class="pill warn">${U.esc(R.alerte)}</span>` : ""}</div>
        <div class="edt-opts">${(def.o || []).map(k => champ(k, s.o, D)).join("")}${def.fichiers && !def.print ? "" : U.btn(R ? "Actualiser l'aperçu" : "Afficher l'aperçu", "pri", "go")}${(def.fichiers || []).map(([a, t]) => U.btn(t, "sec", "f:" + a)).join("")}</div></div>
        <div class="card edt-apercu">${err ? `<p class="bad">${U.esc(err)}</p>` : R ? (R.fichiersSeuls ? "" : `<div class="edt-st">${U.esc(R.sous || "")}</div>${R.html}`) : `<p class="mut">${def.fichiers && !def.print ? "Choisissez le fichier à télécharger." : "Choisissez les options, puis « Afficher l'aperçu »."}</p>`}</div></section></div>`;
    };
    const calculer = async () => { err = ""; try { s.res = { id: def.id, R: await produire(def, s.o) }; } catch (e) { err = e.message; s.res = null; } afficher(); };
    if (def.natif && !(s.res && s.res.id === def.id)) { try { const X = ED.produire(D, def.id, s.o); s.res = { id: def.id, R: { titre: X.titre, sous: X.sous, html: X.html, csv: X.csv, paysage: X.paysage, alerte: X.alerte } }; } catch (e) { err = e.message; } }
    afficher();
    host.onclick = e => A.action(async () => {
      const be = e.target.closest("[data-e]"); if (be) { s.id = be.dataset.e; s.res = null; return P.edt.render(host, []); }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "go") { s.o = lire(host); return calculer(); }
      if (a.startsWith("f:")) return fichier(def, a.slice(2));
      const R = s.res && s.res.id === def.id ? s.res.R : null; if (!R) return calculer();
      if (a === "print") return U.imprimer(R.titre, (R.sous ? `<p class="mut">${U.esc(R.sous)}</p>` : "") + (R.tout || R.html), { sous: R.sous, paysage: R.paysage });
      if (a === "csv") { if (R.csv) return U.csv((R.nom || def.id) + "_" + (d().exoFin || "").slice(0, 4), R.csv);
        if (R.csvAct) { const r = await P.reprendreEtat(def, "csv", R.csvAct); return U.csv(r.nom || def.id, r.csv); }
        return U.csv(def.id + "_" + (d().exoFin || "").slice(0, 4), tablesEnLignes(R.html)); }
    });
    host.querySelectorAll(".edt-opts input, .edt-opts select").forEach(i => i.addEventListener(i.tagName === "SELECT" || i.type === "checkbox" ? "change" : "keydown", e => { if (e.type === "change" || e.key === "Enter") { s.o = lire(host); calculer(); } }));
  } };
})();

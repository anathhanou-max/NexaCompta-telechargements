/* NexaCompta — éditions comptables et commerciales (sur le modèle du menu « État » de Sage 100, adaptées au SYSCOHADA révisé et au CGI).
   Livres légaux (AUDCIF art. 19 : livre-journal, grand-livre, balance générale ; art. 20 : sans blanc ni altération ;
   art. 24 et CGI art. 480 : conservation dix ans) : brouillard, journal général, grand livre des comptes, balance générale.
   Tiers : grand livre et balance des tiers, échéancier, lettres de relance.
   Contrôle avant clôture (soldes anormaux, tiers manquants) affiché avec la Vérification des équilibres.
   Gestion commerciale : palmarès clients et articles (classes ABC), ventes par mois, portefeuille de commandes.
   Chaque état est calculé ici à partir des écritures et des documents du dossier (fonctions pures, testées sous Node) ;
   la page « Éditions » (js/p_editions.js) l'affiche, l'imprime ou l'exporte. */
(function () {
  "use strict";
  const E = window.ENGINE;
  const ED = window.EDITIONS = {};

  // ---------- catalogue : rubriques et états (ordre du menu) ----------
  // o = options proposées : per (période), jrn (journal), plage (comptes de… à…), niveau (détail de la balance),
  // mvt (comptes mouvementés seulement), soldes (comptes non soldés seulement), tiers (clients / fournisseurs), au (date d'arrêté)
  ED.GROUPES = [
    { t: "Comptabilité", base: "Livres légaux · AUDCIF art. 19 et 20 · CGI art. 480", etats: [
      { id: "brouillard", t: "Brouillard", d: "Pièces en brouillon, pas encore validées : à contrôler avant validation.", o: ["per", "jrn"] },
      { id: "journal", t: "Journal général", d: "Toutes les écritures validées, pièce par pièce, par journal.", o: ["per", "jrn"], paysage: true },
      { id: "centralisateur", t: "Journal centralisateur", d: "Totaux de chaque journal, mois par mois : égaux au grand livre et à la balance.", o: ["per"] },
      { id: "grandlivre", t: "Grand livre des comptes", d: "Écritures de chaque compte avec le solde progressif.", o: ["per", "plage", "soldes"], paysage: true },
      { id: "balance", t: "Balance générale", d: "Soldes d'ouverture, mouvements et soldes de chaque compte, totaux par classe.", o: ["per", "plage", "niveau", "mvt"], paysage: true },
      { id: "controle", t: "Vérification des équilibres et contrôles", d: "Contrôle avant clôture : équilibres, soldes anormaux, tiers manquants.", o: ["au"] } ] },
    { t: "Tiers", base: "Comptes 40 et 41 · lettrage", etats: [
      { id: "gltiers", t: "Grand livre des tiers", d: "Écritures de chaque client ou fournisseur, avec le lettrage et le solde.", o: ["per", "tiers", "soldes"], paysage: true },
      { id: "baltiers", t: "Balance des tiers", d: "Solde d'ouverture, mouvements et solde de chaque client ou fournisseur.", o: ["per", "tiers", "mvt"] },
      { id: "agee", t: "Balance âgée", d: "Ce que doit chaque client (ou chaque fournisseur), réparti par ancienneté du retard.", o: ["au", "tiers"], paysage: true },
      { id: "echeancier", t: "Échéancier", d: "Pièces non soldées classées par date d'échéance : en retard, à 7 jours, à 30 jours, au-delà.", o: ["au", "tiers"] },
      { id: "relances", t: "Lettres de relance", d: "Une lettre par client en retard : rappel, relance ou mise en demeure selon l'ancienneté.", o: ["au", "delai"] } ] },
    { t: "Gestion commerciale", base: "Factures de vente et commandes", etats: [
      { id: "palclients", t: "Palmarès clients", d: "Chiffre d'affaires par client, du plus important au plus petit, avec la classe A, B ou C.", o: ["per"] },
      { id: "palarticles", t: "Palmarès articles", d: "Quantités, chiffre d'affaires et marge par article, avec la classe A, B ou C.", o: ["per"] },
      { id: "ventesmois", t: "Ventes par mois", d: "Nombre de factures, chiffre d'affaires hors taxe, TVA et TTC, mois par mois.", o: ["per"] },
      { id: "portefeuille", t: "Portefeuille de commandes", d: "Commandes clients à livrer ou à facturer, commandes fournisseurs à recevoir.", o: [] } ] }
  ];
  // impressions des pages qui ont leur propre écran (un seul endroit par fonction) : Brouillons, Journaux, Grand livre,
  // Balance, Vérification des équilibres. Elles ne figurent pas dans la liste de la page Éditions.
  ED.IMPRESSIONS = [
    { id: "brouillard", t: "Brouillard", base: "AUDCIF art. 20", paysage: false },
    { id: "journal", t: "Journal général", base: "AUDCIF art. 19 · CGI art. 480", paysage: true },
    { id: "centralisateur", t: "Journal centralisateur", base: "AUDCIF art. 19", paysage: false },
    { id: "grandlivre", t: "Grand livre des comptes", base: "AUDCIF art. 19 · CGI art. 480", paysage: true },
    { id: "balance", t: "Balance générale", base: "AUDCIF art. 19 · CGI art. 480", paysage: true },
    { id: "controle", t: "Vérification des équilibres et contrôles", base: "Avant la clôture de l'exercice", paysage: false }
  ];
  ED.etat = id => { for (const g of ED.GROUPES) for (const e of g.etats) if (e.id === id) return { ...e, groupe: g.t, base: g.base }; const x = ED.IMPRESSIONS.find(e => e.id === id); return x ? { ...x, o: [] } : null; };

  // ---------- outils ----------
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const r2 = x => E.round(x, 2);
  const zero = x => Math.abs(x) < 0.005;
  const fd = E.fdate;
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const nomTiers = (D, id) => (D.tiers && D.tiers[id] && !D.tiers[id]._del && D.tiers[id].nom) || id || "";
  // un compte est dans la plage [c1, c2] : comparaison sur les premiers caractères (de 401 à 409 inclut 4011, 4091…)
  const dansPlage = (c, c1, c2) => (!c1 || c >= c1 || c.startsWith(c1)) && (!c2 || c <= c2 || c.startsWith(c2) || c.slice(0, c2.length) <= c2);
  const interdit = (D, c) => typeof E.compteInterdit === "function" && E.compteInterdit(D, c);
  // tableau imprimable : entêtes [[libellé, "r" | "c" | ""]], lignes de cellules (déjà échappées), classe de ligne facultative
  const table = (entetes, lignes) => `<table><thead><tr>${entetes.map(([t, a]) => `<th class="${a || ""}">${esc(t)}</th>`).join("")}</tr></thead><tbody>${lignes.join("")}</tbody></table>`;
  const tr = (cells, cls, style) => `<tr${cls ? ` class="${cls}"` : ""}${style ? ` style="${style}"` : ""}>${cells.map(c => Array.isArray(c) ? `<td class="${c[1] || ""}"${c[2] ? ` colspan="${c[2]}"` : ""}>${c[0]}</td>` : `<td>${c}</td>`).join("")}</tr>`;
  const TITRE = "background:#e9eef5;font-weight:700"; // ligne de titre d'un groupe (pièce, compte, tiers, journal)
  // durée de conservation et délai d'arrêté des comptes : tirés des règles du logiciel (SYS-LIVRES-019), à défaut 10 ans et 4 mois
  const regle = k => (window.REGLES && typeof window.REGLES.val === "function" && window.REGLES.val("SYS-LIVRES-019", k)) || { conservationAns: 10, arreteMois: 4 }[k];
  const opts = (D, o = {}) => ({ d1: o.d1 || D.exoDebut, d2: o.d2 || D.exoFin, jrn: o.jrn || "", c1: (o.c1 || "").trim(), c2: (o.c2 || "").trim(), niveau: +o.niveau || 0,
    mvt: !!o.mvt, soldes: !!o.soldes, exact: !!o.exact, tiers: o.tiers === "Fournisseur" ? "Fournisseur" : "Client", au: o.au || (E.today() > D.exoFin ? D.exoFin : E.today()), delai: +o.delai > 0 ? +o.delai : 8 });

  ED.produire = (D, id, o0 = {}) => {
    const def = ED.etat(id); if (!def) throw new Error("État inconnu : " + id);
    const o = opts(D, o0); const dec = E.dec(D);
    const m = x => zero(x) ? "" : E.fmt(x, dec), mt = x => E.fmt(x, dec);
    const per = "Du " + fd(o.d1) + " au " + fd(o.d2);
    const res = F[id](D, o, { m, mt, dec, per });
    return { id, titre: def.t, paysage: !!def.paysage, base: def.base, ...res };
  };
  const F = {};

  // ================= BROUILLARD =================
  F.brouillard = (D, o, { m, mt, per }) => {
    const P = Object.values(D.pieces || {}).filter(p => p && !p._del && p.statut !== "valide" && p.date >= o.d1 && p.date <= o.d2 && (!o.jrn || p.jrn === o.jrn))
      .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.num).localeCompare(String(b.num)));
    const L = []; const csv = [["Pièce", "Date", "Journal", "Compte", "Tiers", "Libellé", "Débit", "Crédit"]]; let td = 0, tc = 0, deseq = 0;
    for (const p of P) {
      const sd = r2(p.lignes.reduce((s, l) => s + E.num(l.d), 0)), sc = r2(p.lignes.reduce((s, l) => s + E.num(l.c), 0)); const ok = zero(sd - sc); if (!ok) deseq++;
      L.push(tr([[`${esc(p.num || "")} · ${fd(p.date)} · ${esc(p.jrn)} · ${esc(p.lib || "")}${ok ? "" : " · <b style=\"color:#b42318\">pièce déséquilibrée</b>"}`, "", 6]], "", TITRE));
      for (const l of p.lignes) { if (interdit(D, l.compte)) continue; td += E.num(l.d); tc += E.num(l.c);
        L.push(tr([esc(l.compte), esc(E.libCompte(D, l.compte)), esc(l.tiers ? nomTiers(D, l.tiers) : ""), esc(l.lib || p.lib || ""), [m(E.num(l.d)), "r"], [m(E.num(l.c)), "r"]]));
        csv.push([p.num, fd(p.date), p.jrn, l.compte, l.tiers ? nomTiers(D, l.tiers) : "", l.lib || p.lib || "", r2(E.num(l.d)), r2(E.num(l.c))]); }
      L.push(tr([["Total de la pièce", "", 4], [mt(sd), "r"], [mt(sc), "r"]], "tot"));
    }
    L.push(tr([["Total du brouillard (" + P.length + " pièce" + (P.length > 1 ? "s" : "") + ")", "", 4], [mt(td), "r"], [mt(tc), "r"]], "tot"));
    return { sous: per + (o.jrn ? " · journal " + o.jrn : " · tous les journaux"), nb: P.length,
      html: (P.length ? "" : "<p>Aucune écriture en attente de validation sur la période.</p>") + table([["Compte"], ["Intitulé"], ["Tiers"], ["Libellé"], ["Débit", "r"], ["Crédit", "r"]], L)
        + `<p class="mut">Le brouillard liste les écritures non validées. Une fois validées, elles entrent au livre-journal et ne peuvent plus être modifiées, seulement contre-passées (AUDCIF art. 20 : tenue sans blanc ni altération).${deseq ? " <b>" + deseq + " pièce(s) déséquilibrée(s) à corriger avant validation.</b>" : ""}</p>`,
      csv, alerte: deseq ? deseq + " pièce(s) déséquilibrée(s)" : "" };
  };

  // ================= JOURNAL GÉNÉRAL (livre-journal) =================
  F.journal = (D, o, { m, mt, per }) => {
    const L0 = E.lignes(D).filter(l => l.date >= o.d1 && l.date <= o.d2 && (!o.jrn || l.jrn === o.jrn) && !interdit(D, l.compte));
    const parJ = {}; for (const l of L0) (parJ[l.jrn] = parJ[l.jrn] || []).push(l);
    const L = []; const csv = [["Journal", "Date", "Pièce", "Compte", "Tiers", "Libellé", "Débit", "Crédit"]]; let gd = 0, gc = 0;
    for (const j of Object.keys(parJ).sort()) {
      const lj = parJ[j]; let jd = 0, jc = 0; const lib = ((D.journaux || {})[j] || {}).lib || "";
      L.push(tr([[`Journal ${esc(j)}${lib ? " · " + esc(lib) : ""}`, "", 7]], "", TITRE));
      let pid = null;
      for (const l of lj) {
        const nv = l.pid !== pid; pid = l.pid; jd += l.d; jc += l.c;
        L.push(tr([nv ? fd(l.date) : "", nv ? esc(l.num || "") : "", esc(l.compte), esc(E.libCompte(D, l.compte)), esc((l.tiers ? nomTiers(D, l.tiers) + " · " : "") + (l.lib || "")), [m(l.d), "r"], [m(l.c), "r"]], "", nv ? "border-top:1px solid #9aa6b8" : ""));
        csv.push([j, fd(l.date), l.num, l.compte, l.tiers ? nomTiers(D, l.tiers) : "", l.lib || "", r2(l.d), r2(l.c)]);
      }
      gd += jd; gc += jc;
      L.push(tr([["Total du journal " + esc(j), "", 5], [mt(jd), "r"], [mt(jc), "r"]], "tot"));
    }
    L.push(tr([["Total général", "", 5], [mt(gd), "r"], [mt(gc), "r"]], "tot"));
    const ok = zero(gd - gc);
    return { sous: per + (o.jrn ? " · journal " + o.jrn : " · tous les journaux"), nb: L0.length,
      html: table([["Date"], ["Pièce"], ["Compte"], ["Intitulé"], ["Tiers · libellé"], ["Débit", "r"], ["Crédit", "r"]], L)
        + `<p class="mut">${ok ? "Total des débits égal au total des crédits." : "<b>Écart de " + mt(gd - gc) + " entre débits et crédits.</b>"} Livre-journal tenu conformément à l'AUDCIF (art. 19) ; à conserver ${regle("conservationAns")} ans (art. 24 ; CGI art. 480).</p>`,
      csv, alerte: ok ? "" : "Journal déséquilibré" };
  };

  // ---------- soldes d'ouverture et lignes de la période, par clé (compte ou tiers) ----------
  // mêmes règles que le grand livre du logiciel (E.grandLivre) : avant la période, les comptes de gestion ne comptent que depuis le début de l'exercice
  const mouvements = (D, o, cle, filtre) => {
    const map = new Map();
    for (const l of E.lignesPour(D, o.d2)) {
      if (l.date > o.d2 || !filtre(l)) continue; const g = E.estGestion(l.compte, D);
      const k = cle(l); let x = map.get(k); if (!x) map.set(k, x = { cle: k, ouv: 0, d: 0, c: 0, lignes: [] });
      if (l.date < o.d1) { if (!g || l.date >= D.exoDebut) x.ouv += l.d - l.c; continue; }
      if (g && l.date < D.exoDebut) continue;
      x.d += l.d; x.c += l.c; x.lignes.push(l);
    }
    return [...map.values()].map(x => ({ ...x, ouv: r2(x.ouv), d: r2(x.d), c: r2(x.c), fin: r2(x.ouv + x.d - x.c) }));
  };
  const sd = (x, m) => [[x > 0.004 ? m(x) : "", "r"], [x < -0.004 ? m(-x) : "", "r"]];

  // ================= GRAND LIVRE DES COMPTES =================
  F.grandlivre = (D, o, { m, mt, per }) => {
    const C = mouvements(D, o, l => l.compte, l => (o.exact ? l.compte === o.c1 : dansPlage(l.compte, o.c1, o.c2)) && !interdit(D, l.compte))
      .filter(x => x.lignes.length || !zero(x.ouv)).filter(x => !o.soldes || !zero(x.fin)).sort((a, b) => a.cle < b.cle ? -1 : 1);
    const L = []; const csv = [["Compte", "Intitulé", "Date", "Journal", "Pièce", "Libellé", "Lettrage", "Débit", "Crédit", "Solde"]]; let gd = 0, gc = 0, go = 0;
    for (const x of C) {
      L.push(tr([[`${esc(x.cle)} · ${esc(E.libCompte(D, x.cle))}`, "", 9]], "", TITRE));
      L.push(tr([[fd(o.d1), ""], ["", ""], ["", ""], ["Solde reporté", "", 2], [x.ouv > 0.004 ? m(x.ouv) : "", "r"], [x.ouv < -0.004 ? m(-x.ouv) : "", "r"], ...sd(x.ouv, m)].map(c => c)));
      let s = x.ouv;
      for (const l of x.lignes) { s += l.d - l.c;
        L.push(tr([fd(l.date), esc(l.jrn), esc(l.num || ""), esc((l.tiers ? nomTiers(D, l.tiers) + " · " : "") + (l.lib || "")), ["" + esc(l.lettre || ""), "c"], [m(l.d), "r"], [m(l.c), "r"], ...sd(s, m)]));
        csv.push([x.cle, E.libCompte(D, x.cle), fd(l.date), l.jrn, l.num, l.lib || "", l.lettre || "", r2(l.d), r2(l.c), r2(s)]); }
      L.push(tr([["Total " + esc(x.cle) + " (mouvements de la période)", "", 5], [mt(x.d), "r"], [mt(x.c), "r"], ...sd(x.fin, mt)], "tot"));
      gd += x.d; gc += x.c; go += x.ouv;
    }
    L.push(tr([["Total général · " + C.length + " compte(s)", "", 5], [mt(gd), "r"], [mt(gc), "r"], ...sd(go + gd - gc, mt)], "tot"));
    return { sous: per + (o.c1 || o.c2 ? " · comptes " + (o.c1 || "début") + " à " + (o.c2 || "fin") : " · tous les comptes"), nb: C.length,
      html: table([["Date"], ["Jrn"], ["Pièce"], ["Libellé"], ["Let.", "c"], ["Débit", "r"], ["Crédit", "r"], ["Solde débiteur", "r"], ["Solde créditeur", "r"]], L)
        + `<p class="mut">Grand-livre : ensemble des comptes de l'entité (AUDCIF art. 19). Le solde reporté reprend les à-nouveaux et les écritures antérieures à la période.</p>`, csv };
  };

  // ================= BALANCE GÉNÉRALE =================
  F.balance = (D, o, { mt, per }) => {
    let R = E.balance(D, o.d1, o.d2, { ouverture: true, niveau: o.niveau || 0 }).filter(r => dansPlage(r.compte, o.c1, o.c2) && !interdit(D, r.compte));
    if (o.mvt) R = R.filter(r => !zero(r.d) || !zero(r.c));
    const K = ["ouvD", "ouvC", "d", "c", "sd", "sc"]; const som = L => K.map(k => r2(L.reduce((a, r) => a + r[k], 0)));
    const ligneT = (lib, V) => tr([[lib, "", 2], ...V.map(v => [mt(v), "r"])], "tot");
    const L = []; const csv = [["Compte", "Intitulé", "Ouverture débit", "Ouverture crédit", "Mouvement débit", "Mouvement crédit", "Solde débit", "Solde crédit"]];
    const classes = [...new Set(R.map(r => r.compte[0]))].sort();
    for (const k of classes) { const Rk = R.filter(r => r.compte[0] === k);
      for (const r of Rk) { L.push(tr([esc(r.compte), esc(r.lib), ...K.map(x => [zero(r[x]) ? "" : mt(r[x]), "r"])])); csv.push([r.compte, r.lib, ...K.map(x => r2(r[x]))]); }
      L.push(ligneT("Total classe " + k, som(Rk))); }
    const bilan = R.filter(r => /^[1-5]/.test(r.compte)), gestion = R.filter(r => !/^[1-5]/.test(r.compte));
    if (bilan.length && gestion.length) { L.push(ligneT("Total des comptes de bilan (classes 1 à 5)", som(bilan))); L.push(ligneT("Total des comptes de gestion (classes 6 à 9)", som(gestion))); }
    const T = som(R); L.push(ligneT("Total général", T));
    const ok = zero(T[2] - T[3]) && zero(T[4] - T[5]) && zero(T[0] - T[1]);
    const niv = o.niveau ? " · comptes à " + o.niveau + " chiffres" : "";
    return { sous: per + niv, nb: R.length,
      html: `<table><thead><tr><th colspan="2"></th><th colspan="2" class="c">Solde d'ouverture</th><th colspan="2" class="c">Mouvements de la période</th><th colspan="2" class="c">Solde de fin de période</th></tr><tr><th>Compte</th><th>Intitulé</th>${K.map((x, i) => `<th class="r">${i % 2 ? "Crédit" : "Débit"}</th>`).join("")}</tr></thead><tbody>${L.join("")}</tbody></table>`
        + `<p class="mut">${ok ? "Balance équilibrée : débits égaux aux crédits pour les soldes d'ouverture, les mouvements et les soldes." : "<b>Balance déséquilibrée</b> : contrôlez les pièces (Vérification des équilibres)."} Balance générale établie selon l'AUDCIF (art. 19) : solde d'ouverture, cumul des mouvements, solde à la date.</p>`,
      csv, alerte: ok ? "" : "Balance déséquilibrée", totaux: T };
  };

  // ---------- tiers : comptes 41 (clients) ou 40 (fournisseurs) ----------
  const prefTiers = o => o.tiers === "Fournisseur" ? "40" : "41";
  const filtreTiers = (D, o) => l => l.compte.startsWith(prefTiers(o)) && !interdit(D, l.compte);

  // ================= GRAND LIVRE DES TIERS =================
  F.gltiers = (D, o, { m, mt, per }) => {
    const T = mouvements(D, o, l => l.tiers || "", filtreTiers(D, o)).filter(x => x.lignes.length || !zero(x.ouv)).filter(x => !o.soldes || !zero(x.fin))
      .sort((a, b) => (a.cle ? 0 : 1) - (b.cle ? 0 : 1) || nomTiers(D, a.cle).localeCompare(nomTiers(D, b.cle), "fr"));
    const L = []; const csv = [["Tiers", "Date", "Journal", "Pièce", "Compte", "Libellé", "Lettrage", "Débit", "Crédit", "Solde"]];
    for (const x of T) {
      const nom = x.cle ? nomTiers(D, x.cle) : "Sans tiers (à compléter)";
      L.push(tr([[esc(nom) + (x.cle ? ` <span class="mut">(${esc(x.cle)})</span>` : ""), "", 9]], "", TITRE + (x.cle ? "" : ";color:#b42318")));
      L.push(tr([fd(o.d1), "", "", "", ["Solde reporté"], ["", "c"], ["", "r"], ["", "r"], ...sd(x.ouv, m)]));
      let s = x.ouv;
      for (const l of x.lignes) { s += l.d - l.c;
        L.push(tr([fd(l.date), esc(l.jrn), esc(l.num || ""), esc(l.compte), esc(l.lib || ""), [esc(l.lettre || ""), "c"], [m(l.d), "r"], [m(l.c), "r"], ...sd(s, m)]));
        csv.push([nom, fd(l.date), l.jrn, l.num, l.compte, l.lib || "", l.lettre || "", r2(l.d), r2(l.c), r2(s)]); }
      L.push(tr([["Total " + esc(nom), "", 6], [mt(x.d), "r"], [mt(x.c), "r"], ...sd(x.fin, mt)], "tot"));
    }
    const sansT = T.find(x => !x.cle);
    return { sous: per + " · " + (o.tiers === "Fournisseur" ? "fournisseurs (comptes 40)" : "clients (comptes 41)"), nb: T.length,
      html: table([["Date"], ["Jrn"], ["Pièce"], ["Compte"], ["Libellé"], ["Let.", "c"], ["Débit", "r"], ["Crédit", "r"], ["Solde débiteur", "r"], ["Solde créditeur", "r"]], L)
        + (sansT ? `<p class="mut"><b>Des écritures sur les comptes ${prefTiers(o)} n'ont pas de tiers :</b> complétez-les pour suivre chaque client ou fournisseur.</p>` : ""),
      csv, alerte: sansT ? "Écritures sans tiers" : "" };
  };

  // ================= BALANCE DES TIERS =================
  F.baltiers = (D, o, { mt, per }) => {
    let T = mouvements(D, o, l => l.tiers || "", filtreTiers(D, o)).filter(x => x.lignes.length || !zero(x.ouv));
    if (o.mvt) T = T.filter(x => !zero(x.d) || !zero(x.c));
    T.sort((a, b) => nomTiers(D, a.cle).localeCompare(nomTiers(D, b.cle), "fr"));
    const row = x => { const ov = x.ouv, f = x.fin; return [ov > 0 ? ov : 0, ov < 0 ? -ov : 0, x.d, x.c, f > 0 ? f : 0, f < 0 ? -f : 0]; };
    const L = []; const csv = [["Code", "Tiers", "Ouverture débit", "Ouverture crédit", "Mouvement débit", "Mouvement crédit", "Solde débit", "Solde crédit"]]; const tot = [0, 0, 0, 0, 0, 0];
    for (const x of T) { const v = row(x); v.forEach((y, i) => tot[i] += y);
      L.push(tr([esc(x.cle || "—"), esc(x.cle ? nomTiers(D, x.cle) : "Sans tiers (à compléter)"), ...v.map(y => [zero(y) ? "" : mt(y), "r"])]));
      csv.push([x.cle, x.cle ? nomTiers(D, x.cle) : "Sans tiers", ...v.map(r2)]); }
    L.push(tr([["Total", "", 2], ...tot.map(y => [mt(y), "r"])], "tot"));
    // rapprochement avec les comptes collectifs de la balance générale
    const B = E.balance(D, o.d1, o.d2, { ouverture: true }).filter(r => r.compte.startsWith(prefTiers(o)) && !interdit(D, r.compte));
    const sB = r2(B.reduce((a, r) => a + r.sd - r.sc, 0)), sT = r2(tot[4] - tot[5]);
    return { sous: per + " · " + (o.tiers === "Fournisseur" ? "fournisseurs" : "clients"), nb: T.length,
      html: `<table><thead><tr><th colspan="2"></th><th colspan="2" class="c">Solde d'ouverture</th><th colspan="2" class="c">Mouvements</th><th colspan="2" class="c">Solde</th></tr><tr><th>Code</th><th>Tiers</th><th class="r">Débit</th><th class="r">Crédit</th><th class="r">Débit</th><th class="r">Crédit</th><th class="r">Débit</th><th class="r">Crédit</th></tr></thead><tbody>${L.join("")}</tbody></table>`
        + `<p class="mut">${zero(sB - sT) ? "La balance des tiers est égale au solde des comptes " + prefTiers(o) + " de la balance générale (" + mt(sB) + ")." : "<b>Écart avec les comptes " + prefTiers(o) + " de la balance générale : " + mt(sB - sT) + ".</b>"}</p>`,
      csv, alerte: zero(sB - sT) ? "" : "Écart avec la balance générale" };
  };

  // ---------- pièces restant dues : même calcul que la balance âgée et la fiche du tiers (E.encoursTiers, règlements imputés
  // sur les pièces les plus anciennes, échéance de la pièce ou date plus délai de paiement du tiers) ----------
  const sensT = o => o.tiers === "Fournisseur" ? "F" : "C";
  const dues = (D, o) => { const out = [];
    for (const e of E.encoursTiers(D, sensT(o), o.au)) { if (interdit(D, e.compte)) continue; for (const p of e.pieces) out.push({ tiers: e.tiers, nom: e.nom, num: p.num, date: p.date, ech: p.echeance, reste: p.montant }); }
    return out; };

  // ================= BALANCE ÂGÉE =================
  F.agee = (D, o, { mt }) => {
    const B = E.balanceAgee(D, sensT(o), o.au); const Lg = B.lignes.filter(l => l.solde > 0 && !interdit(D, l.compte));
    const L = Lg.map(l => tr([esc(l.nom || l.tiers), ...l.tranches.map(v => [zero(v) ? "" : mt(v), "r"]), [`<b>${mt(l.solde)}</b>`, "r"]]));
    L.push(tr(["Total", ...B.totaux.map(v => [mt(v), "r"]), [mt(B.total), "r"]], "tot"));
    return { sous: (o.tiers === "Fournisseur" ? "Fournisseurs" : "Clients") + " · situation au " + fd(o.au), nb: Lg.length,
      html: table([[o.tiers === "Fournisseur" ? "Fournisseur" : "Client"], ...B.tranches.map(t => [t, "r"]), ["Total dû", "r"]], L)
        + `<p class="mut">Échu : <b>${mt(B.echu)}</b>${B.total ? " (" + Math.round(B.echu / B.total * 100) + " %)" : ""}.${B.avances ? " Avances " + (o.tiers === "Fournisseur" ? "versées à des fournisseurs" : "reçues de clients") + " non imputées : <b>" + mt(B.avances) + "</b>." : ""} Les règlements soldent d'abord les pièces les plus anciennes ; l'échéance est celle de la pièce, sinon la date plus le délai de paiement du tiers.</p>`,
      csv: [[o.tiers === "Fournisseur" ? "Fournisseur" : "Client", ...B.tranches, "Total"], ...Lg.map(l => [l.nom || l.tiers, ...l.tranches, l.solde])], alerte: B.echu > 0 ? "Échu : " + mt(B.echu) : "", B };
  };

  // ================= ÉCHÉANCIER =================
  F.echeancier = (D, o, { mt }) => {
    const X = dues(D, o).sort((a, b) => a.ech < b.ech ? -1 : a.ech > b.ech ? 1 : 0);
    const tranche = x => { const j = E.days(o.au, x.ech); return j < 0 ? 0 : j <= 7 ? 1 : j <= 30 ? 2 : 3; };
    const NOMS = ["En retard", "À régler dans les 7 jours", "Dans 8 à 30 jours", "Au-delà de 30 jours"];
    const L = []; const csv = [["Tranche", "Échéance", "Pièce", "Date", "Tiers", "Reste dû", "Jours"]]; const tot = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) { const Xk = X.filter(x => tranche(x) === k); if (!Xk.length) continue;
      L.push(tr([[NOMS[k] + " (" + Xk.length + ")", "", 6]], "", TITRE + (k === 0 ? ";color:#b42318" : "")));
      for (const x of Xk) { const j = E.days(o.au, x.ech); tot[k] += x.reste;
        L.push(tr([fd(x.ech), esc(x.num || ""), fd(x.date), esc(x.nom), [mt(x.reste), "r"], [j < 0 ? "retard de " + (-j) + " j" : j === 0 ? "aujourd'hui" : "dans " + j + " j", "r"]]));
        csv.push([NOMS[k], fd(x.ech), x.num, fd(x.date), x.nom, x.reste, j]); }
      L.push(tr([["Total " + NOMS[k].toLowerCase(), "", 4], [mt(tot[k]), "r"], ""], "tot")); }
    const T = tot.reduce((a, b) => a + b, 0); L.push(tr([["Total à " + (o.tiers === "Fournisseur" ? "payer" : "encaisser"), "", 4], [mt(T), "r"], ""], "tot"));
    return { sous: (o.tiers === "Fournisseur" ? "Fournisseurs" : "Clients") + " · situation au " + fd(o.au), nb: X.length,
      html: (X.length ? "" : "<p>Aucune pièce restant due.</p>") + table([["Échéance"], ["Pièce"], ["Date"], ["Tiers"], ["Reste dû", "r"], ["Échéance", "r"]], L), csv,
      alerte: tot[0] > 0 ? "En retard : " + mt(tot[0]) : "" };
  };

  // ================= LETTRES DE RELANCE =================
  // niveau selon l'ancienneté du plus vieux retard : 1 rappel (≤ 30 j), 2 relance (31 à 60 j), 3 mise en demeure (> 60 j)
  ED.niveauRelance = jours => jours > 60 ? 3 : jours > 30 ? 2 : 1;
  F.relances = (D, o, { mt }) => {
    const X = dues(D, { ...o, tiers: "Client" }).filter(x => x.ech < o.au && D.tiers && D.tiers[x.tiers] && !D.tiers[x.tiers]._del); // une lettre ne s'adresse qu'à un client identifié
    const par = {}; for (const x of X) (par[x.tiers] = par[x.tiers] || []).push(x);
    const ids = Object.keys(par).sort((a, b) => nomTiers(D, a).localeCompare(nomTiers(D, b), "fr"));
    const csv = [["Client", "Niveau", "Pièces", "Montant dû", "Plus ancien retard (jours)"]];
    const lettres = ids.map((t, i) => {
      const F_ = par[t].sort((a, b) => a.ech < b.ech ? -1 : 1); const total = r2(F_.reduce((a, x) => a + x.reste, 0)); const maxj = Math.max(...F_.map(x => E.days(x.ech, o.au)));
      const niv = ED.niveauRelance(maxj); const T = D.tiers && D.tiers[t] || {}; const nom = F_[0].nom || nomTiers(D, t);
      csv.push([nom, ["", "Rappel", "Relance", "Mise en demeure"][niv], F_.length, total, maxj]);
      const objet = ["", "Rappel de factures échues", "Relance : factures impayées", "Mise en demeure de payer"][niv];
      const corps = niv === 1 ? `Sauf erreur de notre part, les factures ci-dessous sont arrivées à échéance et restent dues. Il s'agit peut-être d'un simple oubli : nous vous remercions de bien vouloir procéder à leur règlement.`
        : niv === 2 ? `Malgré notre précédent rappel, les factures ci-dessous restent impayées à ce jour. Nous vous prions de régulariser cette situation dans les meilleurs délais, ou de nous contacter si un règlement est déjà en cours.`
        : `Malgré nos relances, les factures ci-dessous restent impayées. Nous vous mettons en demeure de nous régler la somme de <b>${mt(total)} ${esc(D.devise || "")}</b> dans un délai de ${o.delai} jours à compter de la réception de la présente. À défaut, nous nous réservons le droit d'engager une procédure de recouvrement.`;
      return `<div style="${i ? "page-break-before:always;" : ""}padding-top:6px"><div style="display:flex;justify-content:space-between;margin-bottom:18px"><div></div><div style="text-align:right;line-height:1.5"><b>${esc(nom)}</b>${T.adresse ? "<br>" + esc(T.adresse) : ""}${T.ifu ? "<br>IFU : " + esc(T.ifu) : ""}<br><br>${esc(D.ville || "")}${D.ville ? ", le " : "Le "}${fd(o.au)}</div></div>
        <p><b>Objet : ${objet}</b></p><p>Madame, Monsieur,</p><p>${corps}</p>
        ${table([["Facture"], ["Date"], ["Échéance"], ["Retard", "r"], ["Reste dû", "r"]], [...F_.map(x => tr([esc(x.num || ""), fd(x.date), fd(x.ech), [E.days(x.ech, o.au) + " j", "r"], [mt(x.reste), "r"]])), tr([["Total dû", "", 4], [mt(total), "r"]], "tot")])}
        <p>Si votre règlement nous est parvenu entre-temps, nous vous prions de ne pas tenir compte de ce courrier.</p><p>Veuillez agréer, Madame, Monsieur, l'expression de nos salutations distinguées.</p><p style="margin-top:30px"><b>${esc(D.nom || "")}</b><br>Service comptabilité</p></div>`;
    });
    return { sous: "Factures clients échues au " + fd(o.au), nb: ids.length, csv,
      html: lettres.length ? lettres.join("") : "<p>Aucun client en retard de paiement à cette date.</p>" };
  };

  // ================= JOURNAL CENTRALISATEUR =================
  // totaux de chaque journal, mois par mois ; leur somme est celle du grand livre et de la balance
  F.centralisateur = (D, o, { mt, per }) => {
    const T = {}; let gd = 0, gc = 0;
    for (const l of E.lignes(D)) { if (l.date < o.d1 || l.date > o.d2) continue; const k = l.jrn + "|" + l.date.slice(0, 7); const x = T[k] = T[k] || { jrn: l.jrn, mois: l.date.slice(0, 7), d: 0, c: 0, n: new Set() }; x.d += l.d; x.c += l.c; x.n.add(l.pid); gd += l.d; gc += l.c; }
    const R = Object.values(T).sort((a, b) => a.jrn < b.jrn ? -1 : a.jrn > b.jrn ? 1 : a.mois < b.mois ? -1 : 1);
    const L = []; const csv = [["Journal", "Mois", "Pièces", "Débit", "Crédit"]]; let cur = null, jd = 0, jc = 0;
    const fin = () => { if (cur) L.push(tr([["Total " + esc(cur), "", 3], [mt(jd), "r"], [mt(jc), "r"]], "tot")); };
    for (const r of R) { if (r.jrn !== cur) { fin(); cur = r.jrn; jd = 0; jc = 0; } jd += r.d; jc += r.c;
      L.push(tr([esc(r.jrn + " · " + (((D.journaux || {})[r.jrn] || {}).lib || "")), MOIS[+r.mois.slice(5) - 1] + " " + r.mois.slice(0, 4), [String(r.n.size), "r"], [mt(r.d), "r"], [mt(r.c), "r"]]));
      csv.push([r.jrn, r.mois, r.n.size, r2(r.d), r2(r.c)]); }
    fin(); L.push(tr([["Total général (égal au grand livre et à la balance)", "", 3], [mt(gd), "r"], [mt(gc), "r"]], "tot"));
    const ok = zero(gd - gc);
    return { sous: per, nb: R.length, html: table([["Journal"], ["Mois"], ["Pièces", "r"], ["Débit", "r"], ["Crédit", "r"]], L)
      + `<p class="mut">${ok ? "Total des débits égal au total des crédits : la comptabilité est équilibrée." : "<b>Écart de " + mt(gd - gc) + " entre débits et crédits.</b>"}</p>`, csv, alerte: ok ? "" : "Écart débit / crédit" };
  };

  // ================= ÉTAT DE CONTRÔLE (avant clôture) =================
  // sens normal du solde de chaque nature de compte (SYSCOHADA révisé, fonctionnement des comptes) : un solde contraire est à justifier ou à reclasser
  ED.SENS = [
    { p: "57", sens: "D", lib: "Caisse", conseil: "Une caisse ne peut pas être créditrice : une sortie a été saisie sans l'entrée correspondante." },
    { p: "52", sens: "D", lib: "Banques", conseil: "Banque créditrice à la clôture : il s'agit d'un découvert, à présenter en trésorerie-passif.", niveau: "info" },
    { p: "411", sens: "D", lib: "Clients", conseil: "Client créditeur : avance reçue ou trop-perçu, à reclasser en 4191 (clients, avances reçues) ou à rembourser." },
    { p: "401", sens: "C", lib: "Fournisseurs", conseil: "Fournisseur débiteur : avance versée ou trop-payé, à reclasser en 4091 (fournisseurs, avances versées) ou à récupérer." },
    { p: "3", sens: "D", lib: "Stocks", conseil: "Un stock ne peut pas être créditeur : vérifiez les sorties et la variation de stock.", sauf: ["39"] },
    { p: "2", sens: "D", lib: "Immobilisations", conseil: "Immobilisation créditrice : cession ou sortie sans l'entrée de l'actif.", sauf: ["28", "29"] },
    { p: "28", sens: "C", lib: "Amortissements", conseil: "Amortissements débiteurs : une reprise ou une sortie dépasse les dotations." },
    { p: "6", sens: "D", lib: "Charges", conseil: "Charge créditrice : avoir ou annulation plus importante que la charge, à vérifier.", sauf: ["603", "609", "679"] },
    { p: "7", sens: "C", lib: "Produits", conseil: "Produit débiteur : avoir ou annulation plus importante que le produit, à vérifier.", sauf: ["73", "709", "779"] }
  ];
  ED.soldesAnormaux = (D, au) => {
    const out = [];
    for (const r of E.balance(D, D.exoDebut, au, { ouverture: true })) {
      if (interdit(D, r.compte)) continue; const s = r2(r.sd - r.sc); if (zero(s)) continue;
      const regle = ED.SENS.filter(x => r.compte.startsWith(x.p) && !(x.sauf || []).some(y => r.compte.startsWith(y))).sort((a, b) => b.p.length - a.p.length)[0];
      if (!regle) continue;
      if ((regle.sens === "D" && s < 0) || (regle.sens === "C" && s > 0)) out.push({ compte: r.compte, lib: r.lib, solde: s, nature: regle.lib, conseil: regle.conseil, niveau: regle.niveau || "av" });
    }
    return out;
  };
  // contrôles qui complètent la vérification des équilibres (affichés sur la même page, Vérification des équilibres)
  ED.controlesSupp = (D, au, existants = []) => {
    const pts = []; const mt = x => E.fmt(x, E.dec(D));
    const dejaTiers = existants.some(p => /4191|4091/.test(p.titre)); // la vérification signale déjà les clients créditeurs et fournisseurs débiteurs
    for (const a of ED.soldesAnormaux(D, au)) if (!(dejaTiers && /^4[01]/.test(a.compte))) pts.push({ niveau: a.niveau, titre: "Solde anormal · " + a.compte + " " + a.lib, detail: (a.solde > 0 ? "Débiteur de " + mt(a.solde) : "Créditeur de " + mt(-a.solde)) + ". " + a.conseil });
    const sansT = E.lignes(D).filter(l => /^4[01]/.test(l.compte) && !l.tiers && l.date <= au && l.jrn !== "AN");
    if (sansT.length) pts.push({ niveau: "av", titre: sansT.length + " écriture(s) sur des comptes de tiers (40, 41) sans tiers", detail: "Pièces " + [...new Set(sansT.map(l => l.num))].slice(0, 8).join(", ") + (sansT.length > 8 ? "…" : "") + ". Sans tiers, le grand livre, la balance des tiers et les relances sont incomplets." });
    const vnn = window.COMMERCE && typeof window.COMMERCE.ventesNonNormalisees === "function" ? (() => { try { return window.COMMERCE.ventesNonNormalisees(D) || []; } catch (e) { return []; } })() : [];
    if (vnn.length) pts.push({ niveau: "av", titre: vnn.length + " vente(s) de caisse non normalisée(s)", detail: "La facture normalisée est obligatoire (CGI art. 481 et 482). À la clôture, NexaCompta les constate en factures à établir si elles ne sont pas normalisées." });
    return pts;
  };
  F.controle = (D, o, { mt }) => {
    const pts = [];
    if (typeof E.verifEquilibres === "function") for (const r of E.verifEquilibres(D)) if (!r.ok) pts.push({ niveau: r.niveau === "bloquant" ? "ko" : "av", titre: r.titre, detail: [].concat(r.detail || []).slice(0, 6).join(" · ") + ((r.n || 0) > 6 ? " … (" + r.n + " en tout)" : "") });
    pts.push(...ED.controlesSupp(D, o.au, pts));
    const NIV = { ko: ["Bloquant", "#b42318", "#fde5e2"], av: ["À corriger", "#8a5300", "#fff1d9"], info: ["Information", "#3c475a", "#eceff4"] };
    const L = pts.sort((a, b) => "ko av info".indexOf(a.niveau) - "ko av info".indexOf(b.niveau)).map(p => tr([[`<span style="font-weight:700;color:${NIV[p.niveau][1]};background:${NIV[p.niveau][2]};border-radius:8px;padding:1px 8px;white-space:nowrap">${NIV[p.niveau][0]}</span>`, ""], `<b>${esc(p.titre)}</b>`, esc(p.detail)]));
    const nKo = pts.filter(p => p.niveau === "ko").length;
    return { sous: "Exercice du " + fd(D.exoDebut) + " au " + fd(D.exoFin) + " · situation au " + fd(o.au), nb: pts.length,
      html: (pts.length ? table([["Niveau"], ["Contrôle"], ["Détail et correction"]], L) : "<p><b>Aucune anomalie détectée.</b> Les équilibres sont respectés et aucun solde n'est contraire au fonctionnement normal des comptes.</p>")
        + `<p class="mut">Contrôles faits par NexaCompta à partir du fonctionnement des comptes du SYSCOHADA révisé. Corrigez les points bloquants avant d'arrêter les états financiers (AUDCIF art. 23 : dans les ${regle("arreteMois")} mois qui suivent la clôture).</p>`,
      csv: [["Niveau", "Point", "Détail"], ...pts.map(p => [NIV[p.niveau][0], p.titre, p.detail])], points: pts, alerte: nKo ? nKo + " point(s) bloquant(s)" : "" };
  };

  // ---------- ventes de la période : factures de vente comptabilisées (avoirs en négatif), en monnaie du dossier ----------
  const ventes = (D, o) => Object.values(D.factures || {}).filter(f => f && !f._del && f.type === "V" && f.nature !== "DV" && f.statut === "Comptabilisée" && f.date >= o.d1 && f.date <= o.d2)
    .map(f => { const t = E.facLocal ? E.facLocal(D, f) : E.facTotaux(D, f); const s = f.nature === "AV" ? -1 : 1; return { f, s, ht: s * t.ht, tva: s * t.tva, ttc: s * t.ttc, k: E.facTaux(D, f) }; });
  // classes ABC (Pareto) : A jusqu'à 80 % du cumul, B jusqu'à 95 %, C au-delà
  const abc = (rows, k) => { const T = rows.reduce((a, r) => a + Math.max(0, r[k]), 0); let cum = 0;
    return rows.map(r => { const avant = cum; cum += Math.max(0, r[k]); return { ...r, part: T ? r[k] / T * 100 : 0, cumul: T ? cum / T * 100 : 0, classe: !T ? "" : avant / T < 0.8 ? "A" : avant / T < 0.95 ? "B" : "C" }; }); };
  const pc = x => E.fmt(x, 1) + " %";

  // ================= PALMARÈS CLIENTS =================
  F.palclients = (D, o, { mt, per }) => {
    const par = {}; for (const v of ventes(D, o)) { const x = par[v.f.tiers] = par[v.f.tiers] || { tiers: v.f.tiers, n: 0, ht: 0, ttc: 0 }; x.n += v.s > 0 ? 1 : 0; x.ht += v.ht; x.ttc += v.ttc; }
    const R = abc(Object.values(par).sort((a, b) => b.ht - a.ht), "ht"); const T = R.reduce((a, r) => a + r.ht, 0);
    const L = R.map((r, i) => tr([[String(i + 1), "r"], esc(nomTiers(D, r.tiers) || "Client de passage"), [String(r.n), "r"], [mt(r.ht), "r"], [mt(r.ttc), "r"], [pc(r.part), "r"], [pc(r.cumul), "r"], [`<b>${r.classe}</b>`, "c"]]));
    L.push(tr([["Total", "", 2], [String(R.reduce((a, r) => a + r.n, 0)), "r"], [mt(T), "r"], [mt(R.reduce((a, r) => a + r.ttc, 0)), "r"], ["100 %", "r"], "", ""], "tot"));
    const nA = R.filter(r => r.classe === "A").length;
    return { sous: per, nb: R.length, html: table([["Rang", "r"], ["Client"], ["Factures", "r"], ["Chiffre d'affaires HT", "r"], ["TTC", "r"], ["Part", "r"], ["Cumul", "r"], ["Classe", "c"]], L)
      + `<p class="mut">${R.length ? nA + " client(s) de classe A font 80 % du chiffre d'affaires." : "Aucune facture de vente comptabilisée sur la période."} Avoirs déduits.</p>`,
      csv: [["Rang", "Client", "Factures", "CA HT", "TTC", "Part %", "Cumul %", "Classe"], ...R.map((r, i) => [i + 1, nomTiers(D, r.tiers), r.n, r2(r.ht), r2(r.ttc), E.round(r.part, 1), E.round(r.cumul, 1), r.classe])] };
  };

  // ================= PALMARÈS ARTICLES =================
  F.palarticles = (D, o, { mt, per }) => {
    const voit = !(window.COMMERCE && typeof window.COMMERCE.voitCouts === "function") || window.COMMERCE.voitCouts();
    const par = {};
    for (const v of ventes(D, o)) for (const l of v.f.lignes || []) {
      const a = l.article && D.articles && D.articles[l.article]; if (!a || a._del || (E.ligneTaxeEtat && E.ligneTaxeEtat(D, v.f, l))) continue;
      const q = v.s * E.num(l.qte) * (E.num(l.coef) || 1); const ht = v.s * E.ligneHT(l, 6) * v.k;
      const x = par[l.article] = par[l.article] || { a, q: 0, ht: 0, cout: 0 }; x.q += q; x.ht += ht; x.cout += q * E.num(a.cout);
    }
    const R = abc(Object.values(par).map(x => ({ ...x, marge: x.ht - x.cout })).sort((a, b) => b.ht - a.ht), "ht");
    const T = R.reduce((a, r) => ({ ht: a.ht + r.ht, marge: a.marge + r.marge }), { ht: 0, marge: 0 });
    const ent = [["Rang", "r"], ["Article"], ["Quantité", "r"], ["CA HT", "r"], ...(voit ? [["Marge", "r"], ["Taux de marge", "r"]] : []), ["Part", "r"], ["Classe", "c"]];
    const L = R.map((r, i) => tr([[String(i + 1), "r"], esc((r.a.code ? r.a.code + " · " : "") + (r.a.des || "")), [E.fmt(r.q, 2).replace(/,00$/, "") + " " + esc(r.a.unite || ""), "r"], [mt(r.ht), "r"], ...(voit ? [[mt(r.marge), "r"], [r.ht ? pc(r.marge / r.ht * 100) : "", "r"]] : []), [pc(r.part), "r"], [`<b>${r.classe}</b>`, "c"]]));
    L.push(tr([["Total", "", 3], [mt(T.ht), "r"], ...(voit ? [[mt(T.marge), "r"], [T.ht ? pc(T.marge / T.ht * 100) : "", "r"]] : []), ["100 %", "r"], ""], "tot"));
    return { sous: per, nb: R.length, html: table(ent, L) + `<p class="mut">Marge calculée au coût moyen de l'article (coût d'achat${voit ? "" : ", non affiché pour votre rôle"}). Taux de marge = marge ÷ chiffre d'affaires HT.</p>`,
      csv: [["Rang", "Article", "Quantité", "CA HT", ...(voit ? ["Marge"] : []), "Part %", "Classe"], ...R.map((r, i) => [i + 1, (r.a.code || "") + " " + (r.a.des || ""), E.round(r.q, 3), r2(r.ht), ...(voit ? [r2(r.marge)] : []), E.round(r.part, 1), r.classe])] };
  };

  // ================= VENTES PAR MOIS =================
  F.ventesmois = (D, o, { mt, per }) => {
    const par = {}; for (const v of ventes(D, o)) { const k = v.f.date.slice(0, 7); const x = par[k] = par[k] || { n: 0, ht: 0, tva: 0, ttc: 0 }; x.n += v.s > 0 ? 1 : 0; x.ht += v.ht; x.tva += v.tva; x.ttc += v.ttc; }
    const K = Object.keys(par).sort(); const T = K.reduce((a, k) => ({ n: a.n + par[k].n, ht: a.ht + par[k].ht, tva: a.tva + par[k].tva, ttc: a.ttc + par[k].ttc }), { n: 0, ht: 0, tva: 0, ttc: 0 });
    const max = Math.max(1, ...K.map(k => par[k].ht));
    const L = K.map(k => tr([MOIS[+k.slice(5) - 1] + " " + k.slice(0, 4), [String(par[k].n), "r"], [mt(par[k].ht), "r"], [mt(par[k].tva), "r"], [mt(par[k].ttc), "r"], `<div style="height:9px;border-radius:3px;background:#0b8a86;width:${Math.max(2, Math.round(par[k].ht / max * 100))}%"></div>`]));
    L.push(tr(["<b>Total</b>", [String(T.n), "r"], [mt(T.ht), "r"], [mt(T.tva), "r"], [mt(T.ttc), "r"], ""], "tot"));
    return { sous: per, nb: K.length, html: table([["Mois"], ["Factures", "r"], ["CA HT", "r"], ["TVA", "r"], ["TTC", "r"], ["Évolution"]], L) + `<p class="mut">Factures de vente comptabilisées, avoirs déduits. Moyenne mensuelle : ${mt(K.length ? T.ht / K.length : 0)} HT.</p>`,
      csv: [["Mois", "Factures", "CA HT", "TVA", "TTC"], ...K.map(k => [k, par[k].n, r2(par[k].ht), r2(par[k].tva), r2(par[k].ttc)])] };
  };

  // ================= PORTEFEUILLE DE COMMANDES =================
  F.portefeuille = (D, o, { mt }) => {
    const CM = window.COMMERCE; const L = []; const csv = [["Type", "Commande", "Date", "Tiers", "Article", "Commandé", "Livré ou reçu", "Facturé", "Reste", "Valeur du reste HT"]]; let n = 0;
    if (!CM || typeof CM.suivi !== "function") return { sous: "", nb: 0, html: "<p>La gestion des commandes n'est pas activée dans ce dossier.</p>", csv };
    for (const [type, titre] of [["CC", "Commandes clients à livrer ou à facturer"], ["CF", "Commandes fournisseurs à recevoir"]]) {
      const C = Object.values(D.commerce || {}).filter(c => c && !c._del && c.type === type && c.statut === "Validée").sort((a, b) => a.date < b.date ? -1 : 1);
      const bloc = []; let tot = 0;
      for (const c of C) { let s; try { s = CM.suivi(c, D); } catch (e) { continue; }
        c.lignes.forEach((l, i) => { const x = s[i] || {}; const reste = E.num(x.reste); const afact = E.num(l.qte) - E.num(x.facture);
          if (reste <= 0.0005 && (type === "CF" || afact <= 0.0005)) return; const a = D.articles && D.articles[l.article] || {};
          const q = type === "CC" ? Math.max(reste, afact) : reste; const val = q * E.num(l.pu) * (1 - E.num(l.remise) / 100); tot += val; n++;
          bloc.push(tr([esc(c.num || ""), fd(c.date), esc(nomTiers(D, c.tiers)), esc(a.des || l.des || ""), [E.fmt(E.num(l.qte), 2).replace(/,00$/, ""), "r"], [E.fmt(E.num(x.fait), 2).replace(/,00$/, ""), "r"], [E.fmt(E.num(x.facture), 2).replace(/,00$/, ""), "r"], [E.fmt(q, 2).replace(/,00$/, ""), "r"], [mt(val), "r"]]));
          csv.push([type === "CC" ? "Client" : "Fournisseur", c.num, fd(c.date), nomTiers(D, c.tiers), a.des || l.des || "", E.num(l.qte), E.num(x.fait), E.num(x.facture), q, r2(val)]); }); }
      if (!bloc.length) continue;
      L.push(tr([[titre, "", 9]], "", TITRE)); L.push(...bloc); L.push(tr([["Total", "", 8], [mt(tot), "r"]], "tot"));
    }
    return { sous: "Situation au " + fd(E.today()), nb: n, csv,
      html: n ? table([["Commande"], ["Date"], ["Tiers"], ["Article"], ["Commandé", "r"], ["Livré / reçu", "r"], ["Facturé", "r"], ["Reste", "r"], ["Valeur HT", "r"]], L) : "<p>Aucune commande en cours.</p>" };
  };
})();

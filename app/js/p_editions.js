/* NexaCompta — page « Éditions » : la liste des états à gauche (comme le menu État de Sage 100), les options de l'état choisi,
   l'aperçu à l'écran, l'impression ou le PDF, et l'export Excel (CSV). Les calculs sont dans js/editions.js. */
(function () {
  "use strict";
  const P = window.PAGES, U = window.UI, S = window.STORE, E = window.ENGINE, A = window.APP, ED = window.EDITIONS;
  const d = () => S.cur;
  const st = () => P._edt || (P._edt = { id: "gltiers", o: {} });
  // une impression = un état produit par js/editions.js, imprimé avec l'en-tête du dossier
  P.imprimerEdition = (id, o = {}) => { const X = ED.produire(d(), id, o); U.imprimer(X.titre, `<p class="mut">${U.esc(X.sous || "")}</p>` + X.html, { sous: X.sous, paysage: X.paysage }); return X; };
  // ouvrir un état de la page Éditions avec des options (ex. balance âgée des fournisseurs)
  P.ouvrirEdition = (id, o = {}) => { const s = st(); s.id = id; s.o = { ...s.o, ...o }; location.hash = "#/edt/" + id; };
  // états qui ont leur propre page : un ancien lien y mène directement
  const PAGE_DE = { balance: "bal", grandlivre: "gl", journal: "jrn", centralisateur: "jrn", brouillard: "bro", controle: "eqv", plan: "pln" };

  // champs d'options, dans l'ordre affiché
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

  P.edt = { render(host, args) {
    const D = d(); const s = st(); if (args && args[0] && PAGE_DE[args[0]]) { location.replace("#/" + PAGE_DE[args[0]]); return; }
    if (args && args[0] && ED.etat(args[0])) s.id = args[0];
    const def = (ED.GROUPES.some(g => g.etats.some(e => e.id === s.id)) && ED.etat(s.id)) || ED.etat("gltiers");
    let R = null, err = "";
    try { R = ED.produire(D, def.id, s.o); } catch (e) { err = e.message; }
    host.innerHTML = A.entete("Éditions", "États des clients et des fournisseurs, statistiques commerciales, prêts à imprimer · les journaux, le grand livre et la balance s'impriment depuis leur page",
      U.btn("Imprimer / PDF", "sec", "print") + U.btn("Excel (CSV)", "sec", "csv")) +
      `<div class="edt"><nav class="edt-liste" aria-label="États">${ED.GROUPES.map(g => `<div class="edt-g"><div class="edt-gt">${U.esc(g.t)}</div><div class="edt-gb">${U.esc(g.base)}</div>${g.etats.map(e => `<button class="edt-e ${e.id === def.id ? "on" : ""}" data-e="${e.id}">${U.esc(e.t)}</button>`).join("")}</div>`).join("")}</nav>
      <section class="edt-corps"><div class="card"><div class="edt-tete"><div><b>${U.esc(def.t)}</b><div class="mut sm">${U.esc(def.d)}</div></div>${R && R.alerte ? `<span class="pill warn">${U.esc(R.alerte)}</span>` : ""}</div>
      ${def.o.length ? `<div class="edt-opts">${def.o.map(k => champ(k, s.o, D)).join("")}${U.btn("Afficher", "pri", "go")}</div>` : ""}</div>
      <div class="card edt-apercu">${err ? `<p class="bad">${U.esc(err)}</p>` : `<div class="edt-st">${U.esc(R.sous || "")}</div>${R.html}`}</div></section></div>`;
    const go = () => { s.o = lire(host); P.edt.render(host, []); };
    host.querySelectorAll("[data-e]").forEach(b => b.onclick = () => { s.id = b.dataset.e; P.edt.render(host, []); });
    host.querySelectorAll(".edt-opts input, .edt-opts select").forEach(i => i.addEventListener(i.tagName === "SELECT" || i.type === "checkbox" ? "change" : "keydown", e => { if (e.type === "change" || e.key === "Enter") go(); }));
    host.onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "go") return go();
      const X = ED.produire(d(), def.id, lire(host));
      if (a === "print") U.imprimer(X.titre, `<p class="mut">${U.esc(X.sous || "")}</p>` + X.html, { sous: X.sous, paysage: X.paysage });
      if (a === "csv") U.csv(def.id + "_" + (d().exoFin || "").slice(0, 4), X.csv);
    });
  } };
})();

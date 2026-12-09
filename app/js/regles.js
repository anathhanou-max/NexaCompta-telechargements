/* NexaCompta — règles tirées des documents de référence (CGI Bénin 2026, SYSCOHADA révisé et son guide, SYCEBNL, manuel d'inventaire,
   40 fiches de comptabilité approfondie). Chaque règle cite les extraits dont elle vient (identifiants de js/textes_integraux.js) et dit
   comment le logiciel l'applique :
     ecriture(ctx)  → contrôle d'une écriture (saisie, scanner, import) : [niveau "ko" | "av" | "info", message] ou null
     fiscal(D, B)   → réintégrations / déductions proposées au résultat fiscal à partir de la balance B ({ compte: solde débiteur })
     echeance       → obligation datée (calendrier fiscal) : { quand, objet }
     donnees        → taux, seuils, barèmes utilisés par les calculs
   Les extraits sans règle possible (définitions, procédures sans incidence comptable, exemples repris par une règle) sont classés
   dans outils/couverture.json avec leur motif : aucun extrait n'est ignoré (contrôle : node outils/couverture.mjs). */
(function () {
  "use strict";
  const RG = window.REGLES = { liste: [] };
  const num = x => { const n = typeof x === "number" ? x : parseFloat(String(x == null ? "" : x).replace(/\s/g, "").replace(",", ".")); return isFinite(n) ? n : 0; };
  const fmt = n => Math.round(n).toLocaleString("fr-FR").replace(/ | /g, " ");
  // compte c commence par l'un des préfixes
  const pre = (c, ...p) => p.some(x => String(c).startsWith(x));
  const mvt = (L, ...p) => L.filter(l => pre(l.compte, ...p)).reduce((s, l) => s + num(l.d) - num(l.c), 0);
  const solde = (B, ...p) => Object.entries(B || {}).filter(([c]) => pre(c, ...p)).reduce((s, [, v]) => s + num(v), 0);
  RG.outils = { num, fmt, pre, mvt, solde };
  // déclaration d'une règle
  const R = RG.R = (id, domaine, titre, textes, o = {}) => { const r = { id, domaine, titre, textes: [].concat(textes || []), ...o }; RG.liste.push(r); return r; };
  RG.get = id => RG.liste.find(r => r.id === id);
  RG.val = (id, k) => { const r = RG.get(id); return r && r.donnees ? (k ? r.donnees[k] : r.donnees) : undefined; };
  // référentiel / pays du dossier : une règle peut se limiter (pays: "BJ", ref: "SYCEBNL" ou /SYSCOHADA|SYCEBNL/)
  const applicable = (r, D) => (!r.pays || (D && D.pays === r.pays)) && (!r.ref || (r.ref instanceof RegExp ? r.ref.test((D && D.ref) || "SYSCOHADA") : ((D && D.ref) || "SYSCOHADA") === r.ref));
  RG.applicables = D => RG.liste.filter(r => applicable(r, D));
  // contrôle d'une écriture : ctx = { D, lignes [{ compte, d, c, lib }], date, lib, piece (lecture du scanner, facultative), source }
  RG.controler = (ctx) => {
    const out = []; const D = ctx.D || {}; const L = (ctx.lignes || []).map(l => ({ ...l, compte: String(l.compte || ""), d: num(l.d), c: num(l.c) }));
    const c2 = { ...ctx, lignes: L, txt: String((ctx.lib || "") + " " + L.map(l => l.lib || "").join(" ")).toLowerCase() };
    for (const r of RG.applicables(D)) if (r.ecriture) { try { const m = r.ecriture(c2); if (m) out.push({ niveau: m[0], message: m[1], regle: r.id, titre: r.titre, textes: r.textes }); } catch (e) { /* une règle défaillante ne bloque pas la saisie */ } }
    return out;
  };
  // réintégrations et déductions fiscales proposées à partir de la balance de l'exercice
  RG.fiscal = (D, B) => {
    const rei = [], ded = [];
    for (const r of RG.applicables(D)) if (r.fiscal) { try { for (const x of [].concat(r.fiscal(D, B) || [])) if (x && Math.round(num(x.montant))) (x.deduction ? ded : rei).push({ lib: x.lib, montant: Math.round(num(x.montant)), regle: r.id, textes: r.textes }); } catch (e) {} }
    return { reintegrations: rei, deductions: ded };
  };
  // contrôles de clôture (balance de l'exercice) et du dossier (paramètres) : [{ niveau, message, regle, textes }]
  const hook = (k, D, ...x) => { const out = []; for (const r of RG.applicables(D)) if (r[k]) { try { for (const m of [].concat(r[k](D, ...x) || []).filter(Boolean)) { const mm = Array.isArray(m[0]) ? m : [m]; for (const q of mm) if (q && q[1]) out.push({ niveau: q[0], message: q[1], regle: r.id, titre: r.titre, textes: r.textes }); } } catch (e) {} } return out; };
  RG.cloture = (D, B) => hook("cloture", D, B);
  RG.dossier = D => hook("dossier", D);
  // obligations datées
  RG.echeances = D => RG.applicables(D).filter(r => r.echeance).map(r => ({ ...r.echeance, regle: r.id, titre: r.titre, textes: r.textes }));
  // pour la page « Textes de référence » : extrait → règles qui l'appliquent
  RG.pourTexte = ids => { const m = {}; for (const r of RG.liste) for (const t of r.textes) if (!ids || ids.includes(t)) (m[t] = m[t] || []).push(r.titre); return m; };
  RG.stats = () => { const t = new Set(); RG.liste.forEach(r => r.textes.forEach(x => t.add(x))); return { regles: RG.liste.length, extraits: t.size }; };
  if (typeof module !== "undefined") module.exports = RG;
})();

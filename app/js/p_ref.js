/* NexaCompta — référentiels et administration : tiers, plan, fiscalité, paramètres, synchronisation */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES;
  const d = () => S.cur;

  // ================= TIERS =================
  const TYPES = ["Client", "Fournisseur", "Salarié", "Organisme", "Autre"];
  P.cli = { render(host, args) { P._tieType = "Client"; try { P.tie.render(host, args || []); } finally { P._tieType = ""; } } };
  P.frn = { render(host, args) { P._tieType = "Fournisseur"; try { P.tie.render(host, args || []); } finally { P._tieType = ""; } } };
  P.tie = { render(host, args) {
    // soldes réels : écritures validées et écritures passées automatiquement encore en brouillon (ventes, achats, règlements) ; la part en brouillon est montrée à part
    const D = d(); const soldes = E.soldesTiers(D); const reels = {}; { const c = E.clotureAvant(D, D.exoFin); for (const l of E.lignes(D, { brouillons: true })) if (l.tiers && l.date <= D.exoFin && (!c || l.date > c)) reels[l.tiers] = (reels[l.tiers] || 0) + l.d - l.c; }
    const rows = S.vals("tiers").map(t => ({ ...t, solde: E.round(reels[t.id] || 0, 2), brouillon: E.round((reels[t.id] || 0) - (soldes[t.id] || 0), 2) }));
    const nif = U.paysInfo(D.pays)[5];
    const filtre = P._tieType || ""; // Gestion › Clients ou Fournisseurs
    host.innerHTML = A.entete(filtre === "Client" ? "Clients" : filtre === "Fournisseur" ? "Fournisseurs" : "Tiers", filtre ? "Fiches, soldes et relevés de compte" : "Clients, fournisseurs, salariés et organismes", [U.btn("+ Nouveau tiers", "pri", "new"), U.btn("Régler", "pri", "regl"), U.btn("Modifier", "sec", "edit"), U.btn("Relevé de compte", "sec", "rel"), U.btn("Importer (CSV)", "sec", "imp"), U.btn("Supprimer", "dan", "del")].join("")) + (E.anEnDouble(D).length ? `<div class="banner warn">Les à-nouveaux de la dernière clôture ont été repris deux fois : les soldes d'ouverture sont doublés. <a href="#/ran">Ouvrir Reports à nouveau</a>, puis « Régénérer ».</div>` : "") + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "tiers", rows, sel: args[0], chip: filtre ? 1 + TYPES.indexOf(filtre) : 0, chips: [{ t: "Tous" }, ...TYPES.map(t => ({ t: t + "s", f: r => r.type === t })), { t: "À régler", f: r => Math.abs(r.solde) > 0.004 }],
      cols: [{ k: "id", t: "Code", mono: 1 }, { k: "nom", t: "Nom" }, { k: "type", t: "Type" }, { k: "compte", t: "Compte", mono: 1 }, { k: "nif", t: nif }, { k: "tel", t: "Téléphone" }, { k: "email", t: "E-mail" }, { k: "delai", t: "Délai", al: "r", f: r => r.delai ? r.delai + " j" : "" }, { k: "solde", t: "Solde débiteur", al: "r", f: r => r.solde > 0.004 ? U.m(r.solde) : "" }, { k: "solde", t: "Solde créditeur", al: "r", f: r => r.solde < -0.004 ? U.m(-r.solde) : "" }, { k: "brouillon", t: "Dont à valider", al: "r", f: r => Math.abs(r.brouillon) > 0.004 ? U.m(r.brouillon) : "" }], onOpen: id => P.tiersForm(id) });
    host.querySelector(".tbtns").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") return P.tiersForm(); if (a === "imp") return P.tie.importer();
      const id = T.one(); if (!id) throw new Error("Sélectionnez un tiers.");
      if (a === "edit") return P.tiersForm(id); if (a === "regl") return P.regler(id);
      if (a === "rel") { const t = D.tiers[id]; const L = E.lignesPour(D, D.exoFin).filter(l => l.tiers === id && l.date <= D.exoFin); let s = 0; U.imprimer("Relevé de compte", `<p><b>${U.esc(t.nom)}</b> (${U.esc(id)}) · compte ${U.esc(t.compte || "")}</p><table><thead><tr><th>Date</th><th>Pièce</th><th>Libellé</th><th class="r">Débit</th><th class="r">Crédit</th><th class="r">Solde</th></tr></thead><tbody>${L.map(l => { s += l.d - l.c; return `<tr><td>${U.d(l.date)}</td><td>${U.esc(l.num)}</td><td>${U.esc(l.lib)}</td><td class="r">${U.mz(l.d)}</td><td class="r">${U.mz(l.c)}</td><td class="r">${U.dc(s)}</td></tr>`; }).join("")}<tr class="tot"><td colspan="5">Solde</td><td class="r">${U.dc(s)}</td></tr></tbody></table>`); }
      if (a === "del") { if (E.lignes(D, { brouillons: true }).some(l => l.tiers === id) || S.vals("factures").some(f => f.tiers === id)) throw new Error("Tiers utilisé dans des écritures ou factures : impossible de le supprimer."); if (await U.confirm("Supprimer le tiers " + D.tiers[id].nom + " ?", "Supprimer", true)) { S.del("tiers", id); U.majDatalists(); A.route(); } }
    });
  },
  async importer() {
    const D = d(); const f = await U.lireFichier(".csv,.txt"); if (!f) return;
    const lines = f.texte.replace(/^﻿/, "").split(/\r?\n/).filter(x => x.trim()); const sep = lines[0].includes(";") ? ";" : ",";
    let n = 0; for (const l of lines.slice(1)) { const c = l.split(sep).map(x => x.replace(/^"|"$/g, "").trim()); if (!c[1]) continue; const type = TYPES.find(t => t.toLowerCase() === (c[2] || "").toLowerCase()) || "Client"; const parent = E.liaison(D, ({ Client: 1, Fournisseur: 4, Salarié: 11, Organisme: 10 })[type] || 1); const id = c[0] || P.nouveauCodeTiers(c[1]); let compte = c[3] || ""; if (!compte || compte === parent) compte = S.nouveauSousCompte(parent, c[1]); S.put("tiers", { id, nom: c[1], type, compte, nif: c[4] || "", tel: c[5] || "", email: c[6] || "", adresse: c[7] || "", delai: E.num(c[8]) || 30 }, { silent: true }); n++; }
    U.alert("Import des tiers", `<p>${n} tiers importé(s).</p><p class="mut sm">Format : Code;Nom;Type;Compte;Identifiant fiscal;Téléphone;E-mail;Adresse;Délai</p>`); U.majDatalists(); A.route();
  } };
  P.nouveauCodeTiers = nom => { const D = d(); let base = (nom || "TIERS").normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6) || "TIERS"; let c = base, i = 1; while (D.tiers[c] && !D.tiers[c]._del) c = base + (++i); return c; };
  P.tiersForm = async (id, opt = {}) => {
    const D = d(); const old = id ? D.tiers[id] : null; const nif = U.paysInfo(D.pays)[5];
    const type = opt.type || "Client", parent = E.liaison(D, ({ Client: 1, Fournisseur: 4, Salarié: 11, Organisme: 10 })[type] || 1);
    const t = old ? { ...old } : { id: "", nom: "", type, compte: parent, nif: "", tel: "", email: "", adresse: "", delai: 30, plafond: "" };
    let cree = null;
    await U.modal({ title: old ? "Tiers " + old.id : "Nouveau tiers", sub: "Client, fournisseur, salarié ou organisme", w: 720,
      fields: [{ k: "id", l: "Code", v: t.id, ph: "Automatique si vide", ro: !!old }, { k: "type", l: "Type", t: "sel", o: TYPES, v: t.type }, { k: "nom", l: "Nom / raison sociale", v: t.nom, req: 1, w: "full" }, { k: "compte", l: "Compte individuel (créé automatiquement si le compte collectif est choisi)", t: "compte", v: t.compte, req: 1, add: { label: "Créer un compte", create: () => P.compteForm(null, { keepParent: true }) } }, { k: "nif", l: nif + " (identifiant fiscal)", v: t.nif }, { k: "tel", l: "Téléphone", v: t.tel }, { k: "email", l: "E-mail", v: t.email }, { k: "adresse", l: "Adresse", v: t.adresse, w: "full" }, { k: "delai", l: "Délai de paiement (jours)", t: "num", v: t.delai }, ...(D.pays === "BJ" ? [{ k: "aibDispense", l: "AIB (fournisseur)", t: "sel", o: [{ v: "", t: "Retenir l'AIB sur ses prestations" }, { v: "1", t: "Dispensé (liste annuelle de la DGI)" }], v: t.aibDispense ? "1" : "" }] : []), { k: "plafond", l: "Plafond de crédit", t: "num", v: t.plafond }],
      onOpen: md => md.querySelector("[name=type]").addEventListener("change", e => { const c = { Client: 1, Fournisseur: 4, Salarié: 11, Organisme: 10 }[e.target.value]; if (c) md.querySelector("[name=compte]").value = E.liaison(D, c); }),
      onSave: v => { const parent = E.liaison(D, ({ Client: 1, Fournisseur: 4, Salarié: 11, Organisme: 10 })[v.type] || 1); let compte = v.compte; if (!compte || compte === parent) { try { compte = S.nouveauSousCompte(parent, v.nom); } catch (ex) { return ex.message; } } if (!(E.compteValide(D, compte) || S.creerSousCompte(compte, v.nom))) return "Compte inconnu : " + compte; if (v.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) return "E-mail invalide."; const code = old ? old.id : (v.id ? v.id.toUpperCase().replace(/\s+/g, "") : P.nouveauCodeTiers(v.nom)); if (!old && D.tiers[code] && !D.tiers[code]._del) return "Ce code existe déjà."; if (!old && S.vals("tiers").some(x => x.nom.toLowerCase() === v.nom.toLowerCase())) U.toast("Attention : un autre tiers porte déjà ce nom."); { const k = old && old.nom !== v.nom && E.compte(D, compte); if (k && k.lib === old.nom) S.put("plan", { ...k, lib: v.nom }, { silent: true }); } S.put("tiers", { ...t, ...v, id: code, compte, delai: E.num(v.delai), plafond: E.num(v.plafond), ...(D.pays === "BJ" ? { aibDispense: v.aibDispense === "1" } : {}) }); cree = code; U.majDatalists(); if (!opt.keepParent) setTimeout(A.route, 10); return true; } });
    return cree;
  };

  // Plan comptable : voir p_v2.js

  // ================= FISCALITÉ =================
  // ---------- profil fiscal du pays et paramètres des déclarations ----------
  const FP = () => window.FISCAL_PAYS, FI = () => window.FISCAL;
  const pct = x => E.fmt(+x || 0, 2).replace(/,00$/, "") + " %";
  const profilHtml = D => {
    const pr = FP().profil(D.pays); if (!pr) return `<div class="banner warn">Aucun profil fiscal pour ce pays : saisissez les taxes, le barème de paie et les échéances vous-même.</div>`;
    const pa = pr.paie, so = pa.social; const st = { cgi: "info", cleiss: "info", taux2026: "info", verifier: "warn" }[pr.statut];
    const li = (l, v) => v ? `<dt>${l}</dt><dd>${v}</dd>` : "";
    return `<div class="card form pfp"><div class="tbar2"><div class="grow"><b>Profil fiscal : ${U.esc(pr.nom)}</b> <span class="mut sm">(${U.esc(pr.zone)} · ${U.esc(pr.devise)})</span><br><span class="mut sm">${U.esc(pr.maj)}</span></div>${U.btn("Appliquer le profil au dossier", "sec", "applyprof")}</div>
      <div class="banner ${st}" style="margin:8px 0">${U.esc(FP().LIB_STATUT[pr.statut])}. ${pr.statut !== "cgi" ? "Contrôlez les barèmes et taux sociaux avec le code général des impôts et la loi de finances en vigueur avant de déclarer." : "Les éventuelles modifications de la loi de finances de l'année restent à reporter."}</div>
      <dl class="dlg">${li(U.esc(pr.tva.lib), pct(pr.tva.taux) + (pr.tva.reduits.length ? " · réduits " + pr.tva.reduits.map(pct).join(", ") : "") + (pr.tva.note ? `<br><small class="mut">${U.esc(pr.tva.note)}</small>` : ""))}
        ${li(U.esc(pr.is.lib), pct(pr.is.taux) + (pr.is.note ? `<br><small class="mut">${U.esc(pr.is.note)}</small>` : ""))}
        ${pr.minimum ? li(U.esc(pr.minimum.lib), pct(pr.minimum.taux) + (pr.minimum.note ? `<br><small class="mut">${U.esc(pr.minimum.note)}</small>` : "")) : ""}
        ${li("Dividendes (" + U.esc(pr.dividendes.lib) + ")", pct(pr.dividendes.taux))}
        ${pr.retenueAchats ? li(U.esc(pr.retenueAchats.lib), pr.retenueAchats.taux.map(pct).join(" / ") + (pr.retenueAchats.note ? `<br><small class="mut">${U.esc(pr.retenueAchats.note)}</small>` : "")) : ""}
        ${li("Impôt sur salaires (" + U.esc(pa.impot) + ")", U.esc(pa.source || ""))}
        ${li("Cotisations sociales (" + U.esc(so.org) + ")", "salarié " + pct(so.sal) + " · employeur " + pct(so.pat) + (so.plafond ? " · plafond " + U.m(so.plafond) : "") + `<br><small class="mut">${U.esc(so.detail)}${so.statut === "cleiss" ? " · CLEISS " + (so.annee || "") : " · à vérifier"}</small>`)}
        ${li("Échéances", "TVA le " + pr.echeances.TVA + " · impôt sur salaires le " + pr.echeances.ITS + " · cotisations le " + pr.echeances.CNSS + " du mois suivant")}</dl></div>`;
  };
  const paramHtml = D => {
    const p = FI().params(D); const pr = FP().profil(D.pays);
    const emp = Array.isArray((D.fiscal || {}).employeur) ? D.fiscal.employeur : ((pr && pr.paie.employeur) || []);
    const ret = E.retenuesSalariales(D);
    return `<div class="card form" id="fparam"><div class="ch">Déclarations mensuelles (Fiscalité › Déclarations fiscales)</div><div class="fg">
        ${U.field({ k: "echeanceTVA", l: "Échéance TVA (jour du mois suivant)", t: "num", v: p.echeanceTVA, w: "q" })}${U.field({ k: "echeanceITS", l: "Échéance impôt sur salaires (jour)", t: "num", v: p.echeanceITS, w: "q" })}${U.field({ k: "echeanceCNSS", l: "Échéance cotisations sociales (jour)", t: "num", v: p.echeanceCNSS, w: "q" })}
        ${D.pays === "BJ" ? U.field({ k: "ortbMars", l: "ORTB de mars (F)", t: "num", v: p.ortbMars, w: "q" }) + U.field({ k: "ortbJuin", l: "ORTB de juin (F)", t: "num", v: p.ortbJuin, w: "q" }) + U.field({ k: "seuilOrtb", l: "Pas d'ORTB de juin sous (F)", t: "num", v: p.seuilOrtb, w: "q" }) : ""}
        ${D.pays === "BJ" ? U.field({ k: "regime", l: "Régime d'imposition (CGI)", t: "sel", o: [{ v: "", t: "Régime réel : IS ou IBA, TVA si assujetti" }, { v: "TPS", t: "TPS : taxe professionnelle synthétique (petites entreprises, CGI art. 178 à 188)" }], v: /TPS/i.test((D.fiscal || {}).regime || "") ? "TPS" : "", w: "half" }) : ""}
        ${U.field({ k: "assujettiTVA", l: "TVA sur les achats", t: "sel", o: [{ v: "1", t: "Récupérée : entreprise assujettie à la TVA (régime réel)" }, { v: "0", t: "Non récupérée : achats comptés TTC (TPS, exonérée, association…)" }], v: (D.fiscal || {}).assujettiTVA === false ? "0" : "1", w: "half" })}
        ${D.pays === "BJ" ? U.field({ k: "tauxIS", l: "Taux de l'IS (CGI art. 46)", t: "sel", o: [{ v: "30", t: "30 % (cas général)" }, { v: "25", t: "25 % (industrie hors extraction, écoles privées)" }], v: String((D.fiscal || {}).tauxIS || 30), w: "half" }) + U.field({ k: "activiteMinimum", l: "Impôt minimum (CGI art. 47)", t: "sel", o: [{ v: "", t: "1 % des produits encaissables (cas général)" }, { v: "btp", t: "3 % : bâtiment et travaux publics" }, { v: "immobilier", t: "10 % : société à prépondérance immobilière" }], v: (D.fiscal || {}).activiteMinimum || "", w: "half" }) : ""}
        ${D.pays === "BJ" ? U.field({ k: "aibRetenue", l: "AIB sur les prestataires (CGI)", t: "sel", o: [{ v: "1", t: "Retenir 3 % services, 1 % travaux, 5 % sans IFU (régime réel)" }, { v: "0", t: "Ne pas retenir (hors régime réel)" }], v: (D.fiscal || {}).aibRetenue === false ? "0" : "1", w: "half" }) + U.field({ k: "aibTelecom", l: "AIB sur les factures de téléphone et d'internet", t: "sel", o: [{ v: "1", t: "Retenir : prestation de services (texte du CGI)" }, { v: "0", t: "Ne pas retenir : traitées comme l'électricité" }], v: (D.fiscal || {}).aibTelecom === false ? "0" : "1", w: "half" }) + U.field({ k: "reglementScan", l: "Règlement des factures scannées", t: "sel", o: [{ v: "ailleurs", t: "Saisi ailleurs (Règlements, banque, caisse) : écriture de la facture seule" }, { v: "inclus", t: "Inclus : facture payée comptant réglée dans la même écriture" }], v: (D.fiscal || {}).reglementScan === "inclus" ? "inclus" : "ailleurs", w: "half" }) : ""}
        ${U.field({ k: "irvm", l: "Retenue sur dividendes (%)", t: "num", v: (D.fiscal || {}).irvm ?? (pr ? pr.dividendes.taux : 0), w: "q", h: "Proposée à l'affectation du résultat" })}</div>
      <div class="ch2">Taxes patronales sur salaires</div><div class="tscroll"><table class="t ed"><thead><tr><th>Actif</th><th>Code</th><th>Libellé</th><th class="r">Taux %</th><th>Assiette</th><th>Compte de charge</th><th>Compte de dette</th></tr></thead><tbody id="tpat">
        ${emp.map((x, i) => `<tr data-i="${i}"><td><input type="checkbox" data-f="actif" ${x.actif === false ? "" : "checked"}></td><td><input class="cell mono" data-f="code" value="${U.esc(x.code)}"></td><td><input class="cell w" data-f="lib" value="${U.esc(x.lib)}"></td><td><input class="cell r" data-f="taux" value="${U.esc(x.code === "VPS" ? p.vps : x.taux)}"></td><td><select class="cell" data-f="base"><option value="brut" ${x.base !== "base" ? "selected" : ""}>Salaire brut</option><option value="base" ${x.base === "base" ? "selected" : ""}>Base imposable</option></select></td><td><input class="cell mono" data-f="compteCharge" list="dl-comptes" value="${U.esc(x.code === "VPS" ? p.chargeVPS : x.compteCharge || "6413")}"></td><td><input class="cell mono" data-f="compteDette" list="dl-comptes" value="${U.esc(x.code === "VPS" ? p.compteVPS : x.compteDette || "4421")}"></td></tr>`).join("") || `<tr><td colspan="7" class="mut c">Aucune taxe patronale sur salaires.</td></tr>`}</tbody></table></div>
      <div class="btl">${U.btn("+ Taxe patronale", "ghost sm", "addpat")}</div>
      <div class="ch2">Retenues fiscales sur salaire (en plus de l'impôt sur salaires)</div><table class="t ed"><thead><tr><th>Actif</th><th>Code</th><th>Libellé</th><th>Calcul</th></tr></thead><tbody id="tret">
        ${ret.map((x, i) => `<tr data-i="${i}"><td><input type="checkbox" data-f="actif" ${x.actif === false ? "" : "checked"}></td><td class="mono">${U.esc(x.code)}</td><td>${U.esc(x.lib)}</td><td>${x.type === "ortb" ? "1 000 F en mars, 3 000 F en juin" : x.type === "forfait" ? "Barème forfaitaire " + (x.periodicite === "Annuel" ? "annuel" : "mensuel") + " (" + (x.tranches || []).length + " tranches)" : `<input class="cell r" data-f="taux" value="${U.esc(x.taux)}" style="width:80px"> % du ${x.assiette === "base" ? "revenu imposable" : "brut"}`}</td></tr>`).join("") || `<tr><td colspan="4" class="mut c">Aucune.</td></tr>`}</tbody></table>
      <div class="btl">${U.btn("Enregistrer", "pri", "savefisc")}</div></div>`;
  };
  const bindParam = (host, D) => {
    const pr = FP().profil(D.pays); const box = host.querySelector("#fparam");
    let emp = JSON.parse(JSON.stringify(Array.isArray((D.fiscal || {}).employeur) ? D.fiscal.employeur : ((pr && pr.paie.employeur) || [])));
    const lireEmp = () => box.querySelectorAll("#tpat tr[data-i]").forEach(tr => { const x = emp[+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach(inp => x[inp.dataset.f] = inp.type === "checkbox" ? inp.checked : inp.value.trim()); });
    host.querySelector(".pfp [data-act=applyprof]")?.addEventListener("click", () => A.action(async () => {
      if (!(await U.confirm("Appliquer le profil fiscal de " + pr.nom + " ? Le barème de paie, les taxes patronales, les retenues sur salaire et les échéances du dossier seront remplacés par ceux du profil (les taux des fiches employés ne changent pas).", "Appliquer"))) return;
      const f = { ...(D.fiscal || {}) }; for (const k of ["employeur", "retenues", "echeanceTVA", "echeanceITS", "echeanceCNSS", "vps", "irvm"]) delete f[k];
      S.setMeta({ fiscal: f, bareme: E.baremeDefaut(D.pays) }); U.toast("Profil fiscal appliqué."); A.route();
    }));
    box.onclick = e => A.action(() => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "addpat") { lireEmp(); emp.push({ code: "TX" + (emp.length + 1), lib: "", taux: 0, base: "brut", compteCharge: "6413", compteDette: "4421", actif: true }); const f = { ...(D.fiscal || {}), employeur: emp }; S.setMeta({ fiscal: f }); A.route(); return; }
      if (a !== "savefisc") return;
      lireEmp(); const v = U.formVals(box); const n = {};
      for (const k of ["echeanceTVA", "echeanceITS", "echeanceCNSS"]) { n[k] = E.num(v[k]); if (n[k] < 1 || n[k] > 31) throw new Error("Jour d'échéance entre 1 et 31."); }
      if (D.pays === "BJ") for (const k of ["ortbMars", "ortbJuin", "seuilOrtb"]) { n[k] = E.num(v[k]); if (n[k] < 0) throw new Error("Valeurs positives uniquement."); }
      if (D.pays === "BJ") n.aibRetenue = v.aibRetenue !== "0";
      if (D.pays === "BJ") n.aibTelecom = v.aibTelecom !== "0";
      n.reglementScan = v.reglementScan === "inclus" ? "inclus" : "ailleurs";
      n.assujettiTVA = v.assujettiTVA !== "0";
      if (D.pays === "BJ") { n.regime = v.regime === "TPS" ? "TPS" : ""; if (n.regime === "TPS") { if (/SA\b|SARL|SAS|soci[ée]t[ée]/i.test(D.forme || "")) throw new Error("Une société soumise à l'IS ne peut pas relever de la TPS (CGI art. 179)."); n.assujettiTVA = false; n.aibRetenue = false; } }
      if (D.pays === "BJ") { n.tauxIS = +v.tauxIS || 30; n.activiteMinimum = v.activiteMinimum || ""; }
      n.irvm = E.num(v.irvm); if (n.irvm < 0 || n.irvm > 100) throw new Error("Taux de retenue sur dividendes invalide.");
      const codes = new Set();
      for (const x of emp) { x.code = String(x.code || "").toUpperCase(); x.taux = E.num(x.taux); if (!/^[A-Z0-9_-]{2,8}$/.test(x.code)) throw new Error("Code de taxe invalide : « " + x.code + " »."); if (codes.has(x.code)) throw new Error("Code en double : " + x.code); codes.add(x.code); if (!x.lib) throw new Error("Libellé manquant pour " + x.code); if (x.taux < 0 || x.taux > 100) throw new Error("Taux invalide pour " + x.code);
        for (const k of ["compteCharge", "compteDette"]) if (!E.compte(D, x[k]) && !E.parentConnu(D, x[k])) throw new Error("Compte inconnu pour " + x.code + " : " + x[k]); S.assurerComptes([x.compteCharge, x.compteDette]); }
      const vp = emp.find(x => x.code === "VPS"); if (vp) { n.vps = vp.taux; n.chargeVPS = vp.compteCharge; n.compteVPS = vp.compteDette; }
      const ret = JSON.parse(JSON.stringify(E.retenuesSalariales(D))); box.querySelectorAll("#tret tr[data-i]").forEach(tr => { const x = ret[+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach(inp => { if (inp.type === "checkbox") x.actif = inp.checked; else { const t = E.num(inp.value); if (t < 0 || t > 100) throw new Error("Taux invalide pour " + x.code); x.taux = t; } }); });
      S.setMeta({ fiscal: { ...(D.fiscal || {}), ...n, employeur: emp, retenues: ret } }); U.toast("Paramètres enregistrés.");
    });
  };

  P.fis = { render(host) {
    const D = d(); const pi = U.paysInfo(D.pays);
    const rows = Object.values(D.taxes).filter(t => !t._del).map(t => ({ ...t, tx: E.round(t.taux * 100, 4) }));
    host.innerHTML = A.entete("Fiscalité du pays", "Taux utilisés par les factures, la paie et les déclarations", [U.btn("+ Nouvelle taxe", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Activer / désactiver", "sec", "tog"), U.btn("Déclaration de TVA", "sec", "decl"), U.btn("Supprimer", "dan", "del")].join("")) +
      `<div class="kpis"><div class="card kpi"><small>Pays</small><b>${U.esc(pi[1])}</b><span>code ${U.esc(D.pays)}</span></div><div class="card kpi"><small>Référentiel</small><b>${U.esc(D.ref)}</b><span>plan et états financiers</span></div><div class="card kpi"><small>Devise</small><b>${U.esc(D.devise)}</b><span>monnaie de tenue</span></div><div class="card kpi"><small>Régime de TVA</small><b class="sm">${(D.fiscal || {}).assujettiTVA === false ? (/TPS/i.test((D.fiscal || {}).regime || "") ? "Non assujetti : TPS" : "Non assujetti") : U.esc(pi[4])}</b><span>identifiant : ${U.esc(pi[5])}</span></div></div>
      ${profilHtml(D)}<div id="tb"></div>${paramHtml(D)}`;
    bindParam(host, D);
    const T = U.table(host.querySelector("#tb"), { titre: "taxes", rows, cols: [{ k: "code", t: "Code", mono: 1 }, { k: "lib", t: "Libellé" }, { k: "tx", t: "Taux", al: "r", f: r => r.tx + " %" }, { k: "type", t: "Type" }, { k: "sens", t: "Application" }, { k: "compte", t: "Compte", mono: 1 }, { k: "source", t: "Source", f: r => `<span class="mut sm" title="${U.esc(r.source)}">${U.esc((r.source || "").slice(0, 50))}${(r.source || "").length > 50 ? "…" : ""}</span>` }, { k: "statut", t: "Statut", al: "c", f: r => U.pill(r.statut || "Actif") }], onOpen: id => P.taxeForm(id) });
    host.querySelector(".tbtns").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (a === "new") return P.taxeForm(); if (a === "decl") return P.fis.declTVA();
      const id = T.one(); if (!id) throw new Error("Sélectionnez une taxe.");
      if (a === "edit") return P.taxeForm(id);
      if (a === "tog") { const t = D.taxes[id]; S.put("taxes", { ...t, statut: t.statut === "Inactif" ? "Actif" : "Inactif" }); A.route(); }
      if (a === "del" && await U.confirm("Supprimer la taxe " + D.taxes[id].code + " ?", "Supprimer", true)) { S.del("taxes", id); A.route(); }
    });
  },
  async declTVA() {
    const D = d(); const m = E.today().slice(0, 7); const v = await U.modal({ title: "Déclaration de TVA", sub: "Récapitulatif calculé depuis les écritures", fields: [{ k: "d1", l: "Du", t: "date", v: m + "-01" }, { k: "d2", l: "Au", t: "date", v: E.today() }], w: 520, ok: "Calculer" }); if (!v) return;
    const col = E.liaison(D, 3).slice(0, 3), ded = E.liaison(D, 6).slice(0, 3);
    const c = -E.totaux(D, [col], v.d1, v.d2).s, dd = E.totaux(D, [ded], v.d1, v.d2).s, ca = -E.totaux(D, ["70"], v.d1, v.d2).s;
    const html = `<table class="t"><tbody><tr><td>Chiffre d'affaires HT (70)</td><td class="r">${U.m(ca)}</td></tr><tr><td>TVA collectée (${col})</td><td class="r">${U.m(c)}</td></tr><tr><td>TVA déductible (${ded})</td><td class="r">${U.m(dd)}</td></tr><tr class="tot"><td>${c - dd >= 0 ? "TVA nette à payer" : "Crédit de TVA"}</td><td class="r">${U.m(Math.abs(c - dd))}</td></tr></tbody></table><p class="mut sm">Montants comptabilisés du ${U.d(v.d1)} au ${U.d(v.d2)}. À reporter sur le formulaire officiel de votre administration fiscale.</p>`;
    U.modal({ title: "TVA du " + U.d(v.d1) + " au " + U.d(v.d2), html, w: 560, btns: [["Imprimer", "sec", "print"], ["Fermer", "pri", "cancel"]], onAction: a => a === "print" && U.imprimer("Récapitulatif de TVA", html.replace('class="t"', ""), { sous: U.d(v.d1) + " – " + U.d(v.d2) }) });
  } };
  P.taxeForm = async (id) => {
    const D = d(); const old = id ? D.taxes[id] : null;
    await U.modal({ title: old ? "Taxe " + old.code : "Nouvelle taxe", sub: U.paysInfo(D.pays)[1], w: 640, fields: [{ k: "code", l: "Code de la taxe", v: old ? old.code : "", req: 1, ro: !!old, h: "ex. TVA18V" }, { k: "type", l: "Type", t: "sel", o: ["TVA", "AIB", "IS", "IR", "Social", "Autre"], v: old ? old.type : "TVA" }, { k: "lib", l: "Libellé", v: old ? old.lib : "", req: 1, w: "full" }, { k: "taux", l: "Taux en %", t: "num", v: old ? E.round(old.taux * 100, 4) : "", req: 1 }, { k: "sens", l: "Application", t: "sel", o: ["Vente", "Achat", "AchatImmo", "Resultat", "Salaire", "Autre"], v: old ? old.sens : "Vente" }, { k: "compte", l: "Compte comptable associé", t: "compte", v: old ? old.compte : "" }, { k: "source", l: "Source / référence (article, date)", v: old ? old.source : "", w: "full" }],
      onSave: v => { const tx = E.num(v.taux); if (tx < 0 || tx > 100) return "Taux entre 0 et 100."; if (v.compte && !(E.compteValide(D, v.compte) || S.creerSousCompte(v.compte))) return "Compte inconnu."; if (!old && D.taxes[v.code] && !D.taxes[v.code]._del) return "Ce code existe déjà."; S.put("taxes", { ...(old || {}), id: old ? old.id : v.code, code: v.code, lib: v.lib, taux: tx / 100, type: v.type, sens: v.sens, compte: v.compte, source: v.source, statut: old ? old.statut : "Actif", verif: "Saisi" }); setTimeout(A.route, 10); return true; } });
  };

  // ================= PARAMÈTRES =================
  const TABS = [["soc", "Société"], ["lia", "Comptes de liaison"], ["usr", "Utilisateurs"], ["lic", "Licence"], ["sav", "Sauvegardes"], ["aud", "Journal d'audit"]];
  P.par = { render(host, args) {
    const D = d(); const tab = args[0] === "licence" ? "lic" : (args[0] || P._parTab || "soc"); P._parTab = tab;
    host.innerHTML = A.entete("Paramètres", "Dossier " + U.esc(D.nom), "") + `<div class="tabs">${TABS.map(t => `<button class="${t[0] === tab ? "on" : ""}" data-tab="${t[0]}">${t[1]}</button>`).join("")}</div><div id="pc"></div>`;
    host.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { location.hash = "#/par/" + b.dataset.tab; });
    const pc = host.querySelector("#pc"); P.par[tab](pc);
  },
  soc(pc) {
    const D = d(); const pays = window.SEED.pays.map(p => ({ v: p[0], t: p[1] })).sort((a, b) => a.t.localeCompare(b.t, "fr"));
    pc.innerHTML = `<div class="card form"><div class="ch">Société</div><div class="fg">${[{ k: "nom", l: "Raison sociale", v: D.nom, req: 1 }, { k: "sigle", l: "Sigle", v: D.sigle }, { k: "ifu", l: U.paysInfo(D.pays)[5] + " (identifiant fiscal)", v: D.ifu }, { k: "rccm", l: "RCCM / registre", v: D.rccm }, { k: "adresse", l: "Adresse", v: D.adresse, w: "full" }, { k: "tel", l: "Téléphone", v: D.tel }, { k: "email", l: "E-mail", v: D.email }, { k: "pays", l: "Pays (fiscalité)", t: "sel", o: pays, v: D.pays, ro: true }, { k: "ref", l: "Référentiel", v: D.ref, ro: true }, { k: "devise", l: "Devise de tenue", v: D.devise, ro: true }, { k: "decimales", l: "Décimales des montants", t: "sel", o: ["0", "2"], v: String(E.dec(D)) }, { k: "activite", l: "Activité de l'entreprise : ce qu'elle vend ou fait, ses marques, son organisation (lu par le scanner pour comprendre chaque pièce)", t: "area", v: D.activite, w: "full" }, { k: "notesFacture", l: "Mentions imprimées par défaut sur les factures", t: "area", v: D.notesFacture, w: "full" }].map(U.field).join("")}</div>
      <div class="ch">Exercice</div><div class="fg">${U.field({ k: "exoDebut", l: "Début", t: "date", v: D.exoDebut, ro: !!S.vals("pieces").length })}${U.field({ k: "exoFin", l: "Fin", t: "date", v: D.exoFin })}</div><p class="mut sm">Le pays, le référentiel et la devise sont fixés à la création du dossier. Pour changer d'exercice, utilisez la page Clôture.</p>
      <div class="actions"><span class="grow"></span>${U.btn("Enregistrer", "pri", "save")}</div></div>${P.typeEntrepriseHtml(D)}`;
    P.typeEntrepriseLier(pc, D);
    pc.querySelector("[data-act=save]").onclick = () => A.action(async () => { const v = U.formVals(pc.querySelector(".card.form")); if (!v.nom) throw new Error("Raison sociale obligatoire."); v.ifu = String(v.ifu || "").replace(/\s+/g, ""); { const fi = SYNC.ifuFormat(D.pays, v.ifu); if (fi) throw new Error(fi); }
      if (D.pays === "BJ" && v.ifu !== (D.ifu || "")) { if ((S.app.dossiers[D.id] || {}).partage) await SYNC.ifuReserver(D.id, v.ifu); else if (!(await SYNC.ifuLibre(v.ifu, D.id))) throw new Error("Cet IFU est déjà utilisé par une autre entreprise dans NexaCompta. Un IFU n'appartient qu'à une seule entreprise."); } if (v.exoFin <= v.exoDebut) throw new Error("Fin d'exercice invalide."); S.setMeta({ nom: v.nom, sigle: v.sigle, ifu: v.ifu, rccm: v.rccm, adresse: v.adresse, tel: v.tel, email: v.email, decimales: +v.decimales, notesFacture: v.notesFacture, activite: String(v.activite || "").slice(0, 600), exoDebut: v.exoDebut || D.exoDebut, exoFin: v.exoFin }); U.toast("Paramètres enregistrés."); A.majEntete(); });
  },
  lia(pc) {
    const D = d(); const def = E.liaisonDefaut(D.ref); const types = ["achats", "immobilisations"];
    const maps = Object.fromEntries(types.map(type => [type, E.liaisonsOperation(D, type).map(x => ({ ...x }))]));
    const table = type => `<div class="tscroll"><table class="t ed"><thead><tr><th>Catégorie d'opération</th><th>Compte automatique</th><th></th></tr></thead><tbody data-maps="${type}"></tbody></table></div><div class="actions">${U.btn("Ajouter une catégorie", "ghost sm", "addmap")}</div>`;
    const renderRows = type => { const body = pc.querySelector(`[data-maps="${type}"]`); if (!body) return; body.innerHTML = maps[type].map((x, i) => `<tr data-map-id="${U.esc(x.id || "")}"><td><input class="cell w" data-map-name value="${U.esc(x.nom || "")}"></td><td><input class="cell mono" data-map-account list="dl-comptes" value="${U.esc(x.compte || "")}"></td><td><button class="xbtn" data-rmmap="${type}:${i}" title="Supprimer">✕</button></td></tr>`).join("") || `<tr><td colspan="3" class="mut c">Aucune catégorie définie.</td></tr>`; };
    const readRows = type => [...pc.querySelectorAll(`[data-maps="${type}"] tr[data-map-id]`)].map(tr => ({ id: tr.dataset.mapId || E.uid(), nom: tr.querySelector("[data-map-name]").value.trim(), compte: tr.querySelector("[data-map-account]").value.trim(), v: 2 }));
    pc.innerHTML = `<div class="card form"><p class="mut">Comptes utilisés pour générer automatiquement les écritures (factures, règlements, paie, amortissements, stock, taxes et devises). Les valeurs par défaut sont adaptées au référentiel ${U.esc(D.ref)}.</p><div class="fg">${E.LIAISON_NOMS.map((n, i) => U.field({ k: "l" + i, l: n, t: "compte", v: (D.liaison || [])[i] || def[i] })).join("")}</div>
      <details><summary>Catégories d'achats et de dépenses (maximum 20)</summary>${table("achats")}</details>
      <details><summary>Catégories d'immobilisations (maximum 20)</summary>${table("immobilisations")}</details>
      <div class="actions"><button class="b ghost" data-act="def">Rétablir les valeurs par défaut</button><span class="grow"></span>${U.btn("Enregistrer", "pri", "save")}</div></div>`;
    types.forEach(renderRows);
    pc.onclick = e => A.action(() => {
      const target = e.target.closest("[data-act], [data-rmmap]"); if (!target) return;
      if (target.dataset.rmmap) {
        const [type, index] = target.dataset.rmmap.split(":"); maps[type] = readRows(type); maps[type].splice(+index, 1); renderRows(type); return;
      }
      const a = target.dataset.act;
      if (a === "addmap") {
        const type = target.closest(".actions").previousElementSibling.querySelector("[data-maps]").dataset.maps;
        maps[type] = readRows(type); if (maps[type].length >= 20) throw new Error("Maximum de 20 catégories pour ce type d'opération.");
        maps[type].push({ id: E.uid(), nom: "", compte: "" }); renderRows(type); return;
      }
      if (a === "def") { S.setMeta({ liaison: def.slice(), liaisonsOperation: E.liaisonsOperationDefaut(D.ref) }); U.toast("Valeurs par défaut rétablies."); P.par.lia(pc); return; }
      if (a !== "save") return;
      const v = U.formVals(pc); const L = E.LIAISON_NOMS.map((_, i) => String(v["l" + i] || "").trim());
      const bad = L.filter(c => !(E.compteValide(D, c) || S.creerSousCompte(c))); if (bad.length) throw new Error("Comptes inconnus : " + bad.join(", "));
      const liaisonsOperation = {};
      for (const type of types) {
        const rows = readRows(type).filter(x => x.nom || x.compte);
        if (rows.length > 20) throw new Error("Maximum de 20 catégories pour ce type d'opération.");
        if (rows.some(x => !x.nom || !x.compte)) throw new Error("Chaque catégorie doit avoir un libellé et un compte.");
        const names = new Set();
        for (const row of rows) {
          const nom = row.nom.toLocaleLowerCase(); if (names.has(nom)) throw new Error("Catégorie en double : " + row.nom); names.add(nom);
          if (!E.compteValide(D, row.compte) && !E.parentConnu(D, row.compte)) throw new Error("Compte inconnu pour « " + row.nom + " » : " + row.compte);
          if (!E.compteValide(D, row.compte) && !S.creerSousCompte(row.compte)) throw new Error("Impossible de créer le compte " + row.compte + ".");
        }
        liaisonsOperation[type] = rows;
      }
      S.setMeta({ liaison: L, liaisonsOperation }); U.toast("Comptes de liaison enregistrés.");
    });
  },
  usr(pc) {
    const D = d(); const rows = S.vals("users");
    const enLigne = !!(window.SYNC && SYNC.cloud && SYNC.cloud() && SYNC.connecte && SYNC.connecte() && SYNC.partageActif && SYNC.partageActif(S.app.dossiers[D.id]));
    pc.innerHTML = `<div class="tbtns left">${U.btn("+ Ajouter un utilisateur", "pri", "new")}${U.btn("Modifier le rôle et les accès", "sec", "edit")}${U.btn("Accès aux menus", "sec", "menus")}${enLigne ? U.btn("Créer son compte (mot de passe provisoire)", "sec", "compte") : ""}${U.btn("Retirer", "dan", "del")}</div><div id="tu"></div><div class="card"><div class="ch">Rôles</div><table class="t"><tbody>${[["Propriétaire / Administrateur", "Tout, dont paramètres, utilisateurs et clôture"], ["Comptable", "Saisie, validation, états, banque, clôture"], ["Aide-comptable", "Saisie en brouillon, factures, règlements, stock (pas de validation)"], ["Caissier", "Ventes, règlements, banque et caisse"], ["Gestionnaire paie", "Paie uniquement"], ["Auditeur", "Lecture seule de tout le dossier"]].map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td></tr>`).join("")}</tbody></table><p class="mut sm">Les utilisateurs se connectent avec leur compte en ligne (même e-mail). Le dossier doit être synchronisé pour être partagé.</p></div>`;
    const T = U.table(pc.querySelector("#tu"), { titre: "utilisateurs", rows, search: false, cols: [{ k: "nom", t: "Nom" }, { k: "email", t: "E-mail" }, { k: "role", t: "Rôle" }, { k: "ci", t: "Comptes interdits", f: r => U.esc((r.comptesInterdits || []).join(", ")) }, { k: "ac", t: "Menus", f: r => r.role === "Propriétaire" ? "tous" : Array.isArray(r.acces) ? "personnalisés (" + r.acces.length + ")" : "selon le rôle" }, { k: "actif", t: "Statut", al: "c", f: r => U.pill(r.actif === false ? "Inactif" : "Actif") }] });
    pc.querySelector(".tbtns").onclick = e => A.action(async () => {
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; if (!["Propriétaire", "Administrateur"].includes(A.role())) throw new Error("Réservé au propriétaire ou à l'administrateur.");
      const id = T.one(); const old = id ? D.users[id] : null;
      if (a === "del") { if (!old) throw new Error("Sélectionnez un utilisateur."); if (old.role === "Propriétaire") throw new Error("Le propriétaire ne peut pas être retiré."); if (await U.confirm("Retirer " + old.email + " du dossier ?", "Retirer", true)) { S.del("users", id); P.par.usr(pc); } return; }
      if (a === "edit" && !old) throw new Error("Sélectionnez un utilisateur.");
      if (a === "menus") { if (!old) throw new Error("Sélectionnez un utilisateur."); if (old.role === "Propriétaire") throw new Error("Le propriétaire a accès à tout."); return P.par.accesMenus(pc, old); }
      if (a === "compte") { if (!old) throw new Error("Sélectionnez un utilisateur."); if (old.role === "Propriétaire") throw new Error("Le propriétaire a déjà son compte.");
        const v = await U.modal({ title: "Créer le compte de " + old.email, sub: "Il se connectera avec cet e-mail et ce mot de passe provisoire, puis choisira le sien à sa première connexion.", w: 520,
          fields: [{ k: "mdp", l: "Mot de passe provisoire", v: P.par.mdpProvisoire(), req: 1, w: "full" }], ok: "Créer le compte", onSave: x => P.par.mdpValide(x.mdp) || x }); if (!v) return;
        return P.par.creerCompte(D, old.email, v.mdp); }
      const u = a === "edit" ? old : { email: "", nom: "", role: "Comptable", actif: true }; let aCreer = null;
      await U.modal({ title: a === "edit" ? "Utilisateur " + u.email : "Ajouter un utilisateur", w: 600, fields: [{ k: "email", l: "E-mail (identifiant de connexion)", v: u.email, req: 1, ro: a === "edit", w: "full" }, { k: "nom", l: "Nom affiché", v: u.nom }, { k: "role", l: "Rôle", t: "sel", o: (window.METIER ? METIER.roles() : A.ROLES).filter(r => r !== "Propriétaire" || u.role === "Propriétaire"), v: u.role }, { k: "actif", l: "Actif", t: "chk", v: u.actif !== false }, { k: "interdits", l: "Comptes interdits (préfixes séparés par des virgules, ex. 66, 42, 4211)", v: (u.comptesInterdits || []).join(", "), w: "full", ro: u.role === "Propriétaire" },
          ...(a === "new" && enLigne ? [{ k: "creer", l: "Créer son compte de connexion avec un mot de passe provisoire (il le changera à sa première connexion)", t: "chk", v: true, w: "full" }, { k: "mdp", l: "Mot de passe provisoire", v: P.par.mdpProvisoire(), w: "full" }] : [])],
        onSave: v => { const em = (v.email || "").toLowerCase(); if (v.creer) { const m = P.par.mdpValide(v.mdp); if (m) return m; aCreer = { email: em, mdp: v.mdp }; } { const lim = window.LICENCE && LICENCE.limites && LICENCE.limites(); const nb = Object.values(D.users || {}).filter(u => u && !u._del && u.role !== "Propriétaire").length; if (lim && Number.isFinite(lim.utilisateurs) && !(D.users || {})[em] && nb >= lim.utilisateurs) return "Nombre d'utilisateurs atteint pour votre compte (" + lim.utilisateurs + "). Demandez à l'éditeur d'augmenter la limite."; } if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) && em !== "local") return "E-mail invalide."; const ci = String(v.interdits || "").split(/[,;\s]+/).map(x => x.trim()).filter(Boolean); if (ci.some(x => !/^[0-9][0-9A-Za-z]*$/.test(x))) return "Préfixes de comptes invalides : chiffres attendus (ex. 66, 4211)."; S.put("users", { ...u, id: em, email: em, nom: v.nom || em, role: v.role, actif: v.actif, comptesInterdits: ["Propriétaire", "Administrateur"].includes(v.role) ? [] : ci }); setTimeout(() => P.par.usr(pc), 10); return true; } });
      if (aCreer) await P.par.creerCompte(D, aCreer.email, aCreer.mdp);
    });
  },
  // 3.39 : accès personnalisés : menus et sous-menus cochés un par un pour l'utilisateur ; hors de son rôle, la page s'ouvre en consultation
  async accesMenus(pc, u) {
    const role = A.droitsDuRole(u.role); const duRole = k => role === "*" || role.includes(k) || role.includes({ cli: "tie", frn: "tie", inv: "stk", pcl: "vcc", vnn: "cse" }[k]);
    const G = (A.GROUPES || []).filter(g => !["gcab"].includes(g[0]) && (g[3] || []).length);
    const coche = k => Array.isArray(u.acces) ? u.acces.includes(k) : duRole(k);
    const html = `<p class="mut sm">Cochez ce que <b>${U.esc(u.nom || u.email)}</b> peut ouvrir. Rôle : <b>${U.esc(u.role)}</b>. Une page marquée « consultation » est hors de son rôle : il la voit, sans pouvoir y enregistrer.</p>
      <div class="tbtns left"><button class="b ghost sm" data-xa="tout">Tout cocher</button><button class="b ghost sm" data-xa="rien">Tout décocher</button><button class="b ghost sm" data-xa="role">Selon le rôle</button></div>
      <div class="acc-g">${G.map(g => { const pages = g[3].filter(x => x[0] === "#" || A.pageExiste(x[0])); if (!pages.some(x => x[0] !== "#")) return "";
        return `<fieldset class="acc-f"><legend><label class="chk"><input type="checkbox" data-grp="${g[0]}"> <b>${U.esc(g[1])}</b></label></legend>${pages.map(x => x[0] === "#" ? `<div class="mut sm acc-s">${U.esc(x[1])}</div>` : `<label class="chk acc-p"><input type="checkbox" data-pg="${x[0]}" data-g="${g[0]}" ${coche(x[0]) ? "checked" : ""}> ${U.esc(x[1])}${duRole(x[0]) ? "" : ` <span class="mut sm">(consultation)</span>`}</label>`).join("")}</fieldset>`; }).join("")}</div>`;
    const majGroupes = md => md.querySelectorAll("[data-grp]").forEach(c => { const L = [...md.querySelectorAll(`[data-g="${c.dataset.grp}"]`)]; c.checked = L.length && L.every(i => i.checked); c.indeterminate = L.some(i => i.checked) && !c.checked; });
    const v = await U.modal({ title: "Accès aux menus · " + (u.nom || u.email), w: 900, html, ok: "Enregistrer",
      onChange: (n, x, md) => { if (n || md._acc) return; md._acc = 1; majGroupes(md); md.addEventListener("change", e => { const g = e.target.closest("[data-grp]"); if (g) md.querySelectorAll(`[data-g="${g.dataset.grp}"]`).forEach(i => i.checked = g.checked); majGroupes(md); });
        md.addEventListener("click", e => { const x = e.target.closest("[data-xa]"); if (!x) return; md.querySelectorAll("[data-pg]").forEach(i => i.checked = x.dataset.xa === "tout" ? true : x.dataset.xa === "rien" ? false : duRole(i.dataset.pg)); majGroupes(md); }); },
      onSave: (vals, act, md) => { const L = [...md.querySelectorAll("[data-pg]:checked")].map(i => i.dataset.pg); if (!L.length) return "Cochez au moins un menu."; return { L, role: [...md.querySelectorAll("[data-pg]")].every(i => i.checked === duRole(i.dataset.pg)) }; } });
    if (!v) return; const cur = S.cur.users[u.id || u.email] || u;
    S.put("users", { ...cur, acces: v.role ? null : v.L }); U.toast(v.role ? "Accès selon le rôle " + u.role + "." : "Accès personnalisés enregistrés : " + v.L.length + " menu(s)."); P.par.usr(pc); },
  // 3.38 : mot de passe provisoire (12 caractères sans signes ambigus, lettres et chiffres) ; jamais enregistré, affiché une seule fois
  mdpProvisoire() { const L = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz", N = "23456789", T = L + N; const r = new Uint32Array(12); crypto.getRandomValues(r);
    const c = [...r].map((x, i) => (i === 0 ? L : i === 5 ? N : T)[x % (i === 0 ? L.length : i === 5 ? N.length : T.length)]); return c.slice(0, 4).join("") + "-" + c.slice(4, 8).join("") + "-" + c.slice(8).join(""); },
  mdpValide(m) { m = String(m || ""); return m.length < 8 || m.length > 72 || !/[A-Za-z]/.test(m) || !/\d/.test(m) ? "Mot de passe provisoire : 8 caractères au moins, avec des lettres et des chiffres." : ""; },
  async creerCompte(D, email, mdp) {
    // l'utilisateur doit d'abord être connu du serveur : on synchronise le dossier
    try { await SYNC.synchroniser(true); } catch (e) { throw new Error("Synchronisation impossible : le compte n'a pas été créé (" + e.message + ")."); }
    try { await SYNC.creerCompteUtilisateur(D.id, email, mdp); }
    catch (e) { if (/déjà un compte/i.test(e.message)) return U.alert("Compte déjà existant", `<p>${U.esc(e.message)}</p>`); throw e; }
    const txt = "NexaCompta : votre accès au dossier « " + D.nom + " »\nAdresse : https://nexacompta.app\nE-mail : " + email + "\nMot de passe provisoire : " + mdp + "\nÀ votre première connexion, vous choisirez votre propre mot de passe.";
    await U.modal({ title: "Compte créé", w: 560, html: `<p class="banner ok">Le compte de <b>${U.esc(email)}</b> est créé.</p><p>Transmettez ces informations à la personne (en main propre, par SMS ou WhatsApp) :</p>
      <pre class="mono" style="white-space:pre-wrap;background:#f6f8fb;border:1px solid #dde3ea;border-radius:8px;padding:10px" id="idtxt">${U.esc(txt)}</pre><p class="mut sm">Ce mot de passe n'est enregistré nulle part et ne sera plus affiché. Au besoin, la personne utilise « Mot de passe oublié ».</p>`,
      left: U.btn("Copier", "sec", "copier"), ok: "Terminé", onAction: async a => { if (a === "copier") { try { await navigator.clipboard.writeText(txt); U.toast("Copié."); } catch (e) { U.toast("Copie impossible : sélectionnez le texte."); } } } }); },
  // achat FedaPay (PC, navigateur, APK direct)
  offres() {
    const O = LICENCE.OFFRES; const lan = S.app.lancement || {}; const essai = lan.active === true && !LICENCE.offre(); const actuelle = LICENCE.offre();
    const carte = (nom, mis) => { const o = O[nom]; const px = essai ? o.prix * 0.7 : o.prix; return `<div class="card form" style="${mis ? "border:2px solid var(--blue,#0f8f8a)" : ""}"><b style="font-size:16px">${nom}</b>${actuelle === nom ? ` ${U.pill("Actif")}` : ""}<div style="font-size:24px;font-weight:800;margin:6px 0">${E.fmt(px)} F CFA <small style="font-size:13px;font-weight:600">HT</small></div>${essai ? `<small class="mut"><s>${E.fmt(o.prix)} F CFA HT</s> · −30 % offre de lancement<br>soit ${E.fmt(Math.round(px * 1.18))} F CFA TTC (TVA 18 %)</small>` : `<small class="mut">soit ${E.fmt(Math.round(px * 1.18))} F CFA TTC (TVA 18 %) · paiement unique, licence à vie</small>`}${U.deviseCourante() !== "XOF" && U.deviseCourante() !== "XAF" ? `<br><small class="mut">≈ ${U.esc(U.prix(px))}</small>` : ""}<p class="mut sm" style="margin:8px 0">${U.esc(o.resume)}</p>${SYNC.achatPossible() && actuelle !== nom ? `<button class="b ${mis ? "pri" : "sec"}" data-buy="${nom}">Acheter ${nom}</button>` : ""}</div>`; };
    if (!P.par._lanDemande && window.SYNC && SYNC.lancement) { P.par._lanDemande = 1; SYNC.lancement().then(r => { if (r && JSON.stringify(r) !== JSON.stringify(S.app.lancement || null)) { S.app.lancement = r; S.saveApp(); if (window.APP && APP.route && S.cur) APP.route(); else if (U.$("#licpc")) P.par.lic(U.$("#licpc")); } }).catch(() => {}); }
    const bandeau = essai ? `<div class="banner ok" style="margin-top:10px"><b>Offre de lancement : −30 %</b> sur les ${lan.places || 30} premières licences, jusqu'au ${E.fdate(lan.fin || "2027-01-31")}. Il reste <b>${lan.restant}</b> place(s).</div>` : "";
    return bandeau + `<div class="ch" style="margin-top:14px">Offres (licence à vie)</div><div class="g3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">${carte("Essentiel")}${carte("Entreprise", true)}${carte("Expert")}</div>
      <p class="mut sm" style="margin-top:8px">Chaque offre donne accès à tout le logiciel ; seuls le nombre d'entités et d'appareils changent. Prix hors taxes ; la TVA de 18 % s'ajoute au paiement. Toutes les offres : mises à jour à vie (lois de finances comprises), lecture des photos par le scanner sans quota, et au choix données uniquement sur le poste ou sauvegarde en ligne. Option « Serveur interne » (synchronisation sur un serveur dans vos locaux) : + 70 000 F HT avec Essentiel, + 160 000 F HT avec Entreprise, + 500 000 F HT avec Expert. Paiement sécurisé FedaPay (Mobile Money ou carte), en F CFA ; la licence s'active automatiquement dès la confirmation du paiement, et sur vos autres appareils connectés au même compte.</p>${navigator.onLine ? "" : `<div class="banner warn" style="margin-top:8px">Ce poste n'est pas connecté à Internet : connectez-le pour acheter ou activer une licence.</div>`}`;
  },
  // version Google Play : aucun achat ni lien vers un autre moyen de paiement (règlement Google Play) ; on active une licence existante
  licPlay() {
    return `<div class="ch" style="margin-top:14px">Licence</div><p class="mut sm">Vous avez déjà une licence NexaCompta ? Activez-la avec l'e-mail et la clé reçus, ou connectez-vous à votre compte : la licence est valable sur tous vos appareils.</p>${navigator.onLine ? "" : `<div class="banner warn" style="margin-top:8px">Cet appareil n'est pas connecté à Internet : connectez-le pour activer une licence.</div>`}`;
  },
  lic(pc) {
    const et = LICENCE.etat(); const lic = S.app.licence;
    pc.innerHTML = `<div class="g2e"><div class="card"><div class="ch">État de la licence</div><div class="banner ${et.type === "active" ? "ok" : et.type === "essai" ? "info" : "warn"}">${U.esc(et.texte)}</div>    ${lic ? `<dl><dt>E-mail</dt><dd>${U.esc(lic.payload.email)}</dd><dt>Offre</dt><dd>${U.esc(lic.payload.offre)}</dd><dt>Postes</dt><dd>${lic.payload.postes}</dd><dt>Validité</dt><dd>${lic.payload.exp ? "Expire le " + U.d(lic.payload.exp) : "Illimitée"}</dd><dt>Ce poste</dt><dd>${U.esc(S.app.device.id)}</dd><dt>Dernière vérification</dt><dd>${lic.verifieLe ? new Date(lic.verifieLe).toLocaleString("fr-FR") : "—"}</dd></dl>` : `<p class="mut">Une licence à vie (Essentiel, Entreprise ou Expert) est nécessaire pour utiliser le logiciel.</p>`}
      ${MAJ.play() ? P.par.licPlay() : P.par.offres()}
      <div class="ch" style="margin-top:14px">Langue</div><div class="langsel" data-noi18n style="position:static;margin-bottom:6px"><button data-lang="auto" class="${I18N.mode() === "auto" ? "on" : ""}">${I18N.langue() === "en" ? "Automatic" : "Automatique"} (${I18N.NOMS[I18N.languePays(S.cur ? S.cur.pays : "")] || "Français"})</button><button data-lang="fr" class="${I18N.mode() === "fr" ? "on" : ""}">Français</button><button data-lang="en" class="${I18N.mode() === "en" ? "on" : ""}">English</button></div><p class="mut sm">Automatique : l'interface prend la langue officielle du pays du dossier ouvert.</p>
      <div class="ch" style="margin-top:14px">Version du logiciel</div><p>NexaCompta <b>${U.esc(APP.version)}</b>${" · le bouton ci-dessous installe la dernière version publiée, sans désinstaller : vos dossiers sont conservés"}.</p><button class="b pri" data-majm="1">Mettre à jour le logiciel</button>
      ${P.contactBloc()}${P.editeurLigne()}
      ${S.app.achatEnCours ? `<div class="banner info" style="margin-top:8px">Paiement ${U.esc(S.app.achatEnCours.offre)} en attente de confirmation. <a href="#" data-act="check">Vérifier maintenant</a>${S.app.achatEnCours.url ? ` · <a href="${U.esc(S.app.achatEnCours.url)}" target="_blank" rel="noopener">Rouvrir la page de paiement</a>` : ""}</div>` : ""}
      ${S.app.derniereCle ? `<p class="mut sm">Votre clé : <b class="mono">${U.esc(S.app.derniereCle)}</b> (conservez-la pour un autre poste).</p>` : ""}</div>
      <div class="card form"><div class="ch">Activer une licence</div><p class="mut">Saisissez l'e-mail utilisé lors de l'achat et la clé reçue. L'activation se fait une fois en ligne ; ensuite le logiciel fonctionne hors ligne et revalide la licence quand il est connecté.</p><div class="fg">${SYNC.cloud() ? "" : U.field({ k: "url", l: "Serveur de licences", v: S.app.licenceUrl || SYNC.urlDefaut(), w: "full", ph: "https://…" })}${U.field({ k: "email", l: "E-mail de l'achat", v: S.app.sync.email || "", w: "full" })}${U.field({ k: "cle", l: "Clé de licence", ph: "NEXA-XXXX-XXXX-XXXX", w: "full" })}</div><div class="actions"><span class="grow"></span>${lic ? U.btn("Revalider maintenant", "sec", "reval") : ""}${U.btn("Activer", "pri", "act")}</div><div class="merr" id="lerr"></div><div class="ch" style="margin-top:14px">Mes appareils</div><div id="mesapp"><p class="mut sm">Chargement…</p></div></div></div>`;
    P.mesAppareils(pc.querySelector("#mesapp"));
    // clé de l'éditeur branchée sur un poste sans licence : la licence du client se règle d'ici (déjà payé, FedaPay ou plus tard)
    if (window.ACCES && !LICENCE.estActive() && !(window.MAJ && MAJ.play())) { // jamais dans la version Google Play (aucun autre moyen de paiement)
      const bandeau = () => { if (pc.querySelector("#venteinst")) return; const d = document.createElement("div"); d.id = "venteinst"; d.className = "banner info"; d.style.marginBottom = "12px"; d.innerHTML = `<b>Clé de l'éditeur branchée.</b> Réglez la licence de ce client : déjà payé, FedaPay ou plus tard. ${U.btn("Licence du client", "pri sm", "venteinst")}`; pc.prepend(d); d.onclick = e => { if (e.target.closest("[data-act=venteinst]")) APP.licenceInstallation().catch(x => U.toast(x.message, "err")); }; };
      if (ACCES._cle) bandeau(); ACCES.cleEditeur().then(ok => { if (ok && pc.isConnected) bandeau(); });
    }
    pc.onclick = e => A.action(async () => {
      const buy = e.target.closest("[data-buy]"); if (buy) { e.preventDefault(); return P.par.acheter(pc, buy.dataset.buy); }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; e.preventDefault();
      if (a === "majv") { const dd = await MAJ.verifier(true); if (dd) return MAJ.installer(); U.toast("Vous avez la dernière version (" + APP.version + ")."); return; }
      if (a === "check") { const j = await SYNC.verifierAchat(); U.toast(j && j.statut === "approved" ? "Paiement confirmé : licence activée." : j && j.statut !== "pending" ? "Paiement " + j.statut + "." : "Paiement pas encore confirmé."); return P.par.lic(pc); }
      const v = U.formVals(pc); const err = pc.querySelector("#lerr"); err.textContent = "";
      try { if (a === "act") { if ((!SYNC.cloud() && !v.url) || !v.email || !v.cle) throw new Error("Renseignez l'e-mail et la clé" + (SYNC.cloud() ? "." : " ainsi que le serveur.")); await SYNC.activerLicence((v.url || "").replace(/\/$/, ""), v.email, v.cle); } else await SYNC.revaliderLicence(); U.toast("Licence vérifiée."); A.refresh(); } catch (ex) { err.textContent = ex.message; } });
  },
  async acheter(pc, offre, pre = {}) {
    offre = LICENCE.OFFRES[offre] ? offre : "Entreprise";
    const v = await U.modal({ title: "Acheter la licence " + offre, sub: "Prix de base : " + E.fmt(LICENCE.OFFRES[offre].prix) + " XOF HT + TVA 18 % · licence à vie", w: 520, ok: "Continuer",
      fields: [{ k: "email", l: "E-mail du titulaire de la licence", v: pre.email || S.app.sync.email || "", req: 1, w: "full", h: "La licence est rattachée à cet e-mail : il sert à l'activer sur vos autres postes." },
        { k: "serveur", l: "Ajouter l'option « Serveur interne » : + " + E.fmt(LICENCE.OFFRES[offre].serveur) + " XOF HT", t: "chk", v: !!pre.serveur, w: "full", h: "Les postes de l'entreprise se synchronisent sur un serveur installé dans vos locaux : la comptabilité ne passe pas par Internet. Installation et réglage faits par l'éditeur." }],
      onSave: v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email) ? true : "E-mail invalide." });
    if (!v) return;
    const tarif = await SYNC.prixLicence(v.email, offre, !!v.serveur);
    const confirmer = await U.modal({ title: "Confirmer l'achat", sub: "Licence " + offre + " à vie · paiement FedaPay", w: 520,
      html: `<table class="t" style="margin-bottom:8px"><tbody><tr><td>Prix HT${tarif.reduction_pct ? ` (réduction de ${tarif.reduction_pct} % sur ${E.fmt(tarif.prix_base)})` : ""}</td><td class="r">${E.fmt(tarif.montant_ht ?? tarif.montant)} XOF</td></tr>${tarif.option_serveur ? `<tr><td>Option « Serveur interne »</td><td class="r">${E.fmt(tarif.option_serveur_ht)} XOF</td></tr>` : ""}<tr><td>TVA ${tarif.tva_pct ?? 18} %</td><td class="r">${E.fmt(tarif.tva ?? 0)} XOF</td></tr><tr><th>Total TTC à payer</th><th class="r">${E.fmt(tarif.montant)} XOF</th></tr></tbody></table>${tarif.devise_locale !== "XOF" && tarif.montant_local != null ? `<p>Équivalent au taux du jour : <b>${E.fmt(tarif.montant_local, E.decDevise(tarif.devise_locale))} ${U.esc(tarif.devise_locale)}</b>.</p>` : tarif.erreur_taux ? `<p class="mut sm">${U.esc(tarif.erreur_taux)}</p>` : ""}<p class="mut sm">La réduction et le taux de conversion sont calculés côté serveur. FedaPay facturera en XOF.</p>`,
      btns: [["Annuler", "sec", "cancel"], ["Payer " + E.fmt(tarif.montant) + " XOF", "pri", "ok"]] });
    if (!confirmer) return;
    // navigateur : on ouvre l'onglet tout de suite (sinon le bloqueur de fenêtres l'empêche) ; logiciel installé : navigateur du système
    const natif = window.NATIF && NATIF.installee();
    let win = natif ? null : window.open("about:blank", "_blank");
    let j; try { j = await SYNC.acheter(v.email, offre, !!v.serveur); } catch (ex) { if (win) win.close(); throw ex; }
    if (j.url) { if (win) win.location.href = j.url; else if (natif) { try { win = await NATIF.ouvrirExterne(j.url); } catch (e) { win = null; } } }
    let fini = false;
    const suivi = U.modal({ title: "Paiement en cours", w: 520, html: `<p>Finalisez le paiement de <b>${E.fmt(j.montant)} XOF</b>${j.reduction_pct ? ` (réduction de ${j.reduction_pct} % appliquée)` : ""} dans la page FedaPay qui vient de s'ouvrir (Mobile Money ou carte).</p><p class="mut sm">Cette fenêtre se met à jour toute seule dès que le paiement est confirmé.</p>${!win && j.url ? `<p><a href="${U.esc(j.url)}" target="_blank" rel="noopener" class="b pri">Ouvrir la page de paiement</a></p>` : ""}<p id="payst" class="mut"></p>`, btns: [["Fermer", "sec", "cancel"], ["J'ai payé, vérifier", "pri", "verif"]],
      onAction: async (a, md, close) => { if (a === "verif") { const r = await SYNC.verifierAchat().catch(ex => ({ statut: ex.message })); if (r && r.statut === "approved") { fini = true; close(null); } else md.querySelector("#payst").textContent = "Statut : " + (r ? r.statut : "?"); } } });
    for (let i = 0; i < 225 && !fini && document.querySelector(".modal #payst"); i++) {
      await new Promise(r => setTimeout(r, 4000));
      try { const r = await SYNC.verifierAchat(); if (!r) break; const st = document.querySelector("#payst"); if (st) st.textContent = "Statut : " + ({ pending: "en attente du paiement…", approved: "confirmé", declined: "refusé", canceled: "annulé" }[r.statut] || r.statut); if (r.statut !== "pending") { fini = r.statut === "approved"; const x = document.querySelector(".modal [data-act=cancel]"); x && x.click(); break; } } catch (e) {}
    }
    await suivi;
    if (LICENCE.estActive() && !S.app.achatEnCours) U.toast("Merci ! Licence " + offre + " activée sur ce poste.");
    A.refresh();
  },
  async sav(pc) {
    const L = await S.sauvegardes(); const SV = window.SAUV; const dx = SV.derniere(); const ban = await SV.bandeau();
    const re = SV.mode() === "dossier" && await SV.reautoriser().catch(() => false);
    const prot = SV.protegee(), ext = SV.externeDispo() ? await SV.externeEtat().catch(() => "") : "", adm = ["Propriétaire", "Administrateur"].includes(A.role());
    const protection = `<div class="card form" style="margin-bottom:14px"><div class="ch">Protection des copies par mot de passe</div>
      <p>${U.pill(prot ? "Protégées" : "Non protégées")} ${prot ? "Les copies automatiques et les sauvegardes téléchargées depuis le bandeau sont chiffrées (AES-256). Sans le mot de passe, personne ne peut les lire, même si la clé USB ou le disque est perdu." : "Les copies automatiques sont lisibles par quiconque a accès au fichier. Protégez-les par un mot de passe."}</p>
      <p class="mut sm">Le mot de passe est gardé chiffré sur ce poste pour faire les copies tout seul. Notez-le en lieu sûr : il sera demandé pour restaurer une copie sur un autre ordinateur, et il ne peut pas être retrouvé s'il est oublié.</p>${SV.erreurProtection ? `<div class="banner warn">${U.esc(SV.erreurProtection)}</div>` : ""}
      ${adm ? `<div class="btl">${U.btn(prot ? "Changer le mot de passe" : "Protéger par un mot de passe", prot ? "sec" : "pri", "svprot")}${prot ? U.btn("Retirer la protection", "ghost", "svprotx") : ""}</div>` : `<p class="mut sm">Seul le propriétaire ou un administrateur peut changer ce réglage.</p>`}
      ${SV.externeDispo() ? `<div class="ch" style="margin-top:14px">Seconde copie sur une clé USB ou un disque</div><p class="sm">${ext ? `Chaque copie est aussi écrite dans <b>${U.esc(ext)}</b>\\NexaCompta Sauvegardes.` : "Aucune : les copies ne sont que dans Documents."}${SV.copieExterne && !SV.copieExterne.ok ? ` <span class="err">${U.esc(SV.copieExterne.erreur)}</span>` : ""}</p>${adm ? `<div class="btl">${U.btn(ext ? "Changer de dossier" : "Choisir la clé USB ou le disque", "sec", "svext")}${ext ? U.btn("Arrêter la seconde copie", "ghost", "svextx") : ""}</div>` : ""}` : ""}</div>`;
    pc.innerHTML = ban + protection + `<div class="card form" style="margin-bottom:14px"><div class="ch">Copie automatique hors du logiciel</div>
      <p>Chaque jour, une copie complète du dossier est écrite dans <b>${U.esc(SV.libelle())}</b> (15 conservées). Elle reste disponible même si le navigateur est vidé ou le logiciel désinstallé.</p>
      <p class="mut sm">Dernière copie : ${dx ? U.d(dx.date) + " (" + U.esc(dx.lieu) + ")" : "aucune"}.${SV.mode() === "manuel" ? " Ce navigateur ne permet pas la copie automatique : téléchargez une sauvegarde chaque semaine, ou activez la sauvegarde en ligne." : ""}</p>
      <div class="btl">${SV.mode() === "a-choisir" || SV.mode() === "dossier" ? U.btn(SV.mode() === "dossier" ? (re ? "Autoriser à nouveau" : "Changer de dossier") : "Choisir le dossier de sauvegarde", "sec", "sv-dossier") : ""}${["android", "windows", "dossier"].includes(SV.mode()) ? U.btn("Faire une copie maintenant", "sec", "svnow") : ""}${U.btn("Télécharger une sauvegarde", "sec", "sv-tel")}</div></div>
      <div class="g2e"><div class="card"><div class="ch">Exporter le dossier</div><p class="mut">Fichier complet du dossier (toutes les données), à conserver sur une clé USB ou un disque. Il permet de restaurer le dossier sur n'importe quel ordinateur.</p><div class="btl">${U.btn("Télécharger la sauvegarde (.json)", "pri", "exp") + U.btn("Sauvegarde chiffrée (mot de passe)", "sec", "expc") + U.btn("Tous mes dossiers (un fichier)", "sec", "expt")}${U.btn("Exporter les écritures (CSV)", "sec", "csv")}${U.btn("Exporter le FEC (format fichier des écritures)", "sec", "fec")}</div></div>
      <div class="card"><div class="ch">Sauvegardes automatiques sur ce poste</div><p class="mut sm">Une sauvegarde par jour d'ouverture, 30 conservées.</p><table class="t"><tbody>${L.slice().reverse().map((b, i) => `<tr><td>${U.d(b.date)}</td><td class="mut">${new Date(b.t).toLocaleTimeString("fr-FR")}</td><td class="r"><button class="b sm sec" data-rest="${L.length - 1 - i}">Restaurer comme nouveau dossier</button></td></tr>`).join("") || `<tr><td class="empty">Aucune sauvegarde.</td></tr>`}</tbody></table></div></div>`;
    pc.onclick = e => A.action(async () => {
      const r = e.target.closest("[data-rest]"); if (r) { const b = L[+r.dataset.rest]; const nd = await S.importer(b.data); U.toast("Restauré dans le dossier « " + nd.nom + " »."); return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const D = d();
      if (a === "svprot") { const v = await U.modal({ title: prot ? "Changer le mot de passe des copies" : "Protéger les copies par un mot de passe", sub: "AES-256 : sans ce mot de passe, les copies sont illisibles (et irrécupérables s'il est oublié)", w: 480, fields: [{ k: "m1", l: "Mot de passe (8 caractères minimum)", t: "pwd", req: 1, w: "full" }, { k: "m2", l: "Confirmez le mot de passe", t: "pwd", req: 1, w: "full" }], ok: "Protéger", onSave: v => v.m1.length < 8 ? "8 caractères minimum." : v.m1 !== v.m2 ? "Les deux mots de passe sont différents." : true }); if (!v) return; const ok = await SV.proteger(v.m1); U.toast(ok ? "Copies protégées : une copie chiffrée vient d'être faite." : "Protection enregistrée : elle s'appliquera aux prochaines copies."); return A.route(); }
      if (a === "svprotx") { if (!(await U.confirm("Retirer la protection ? Les prochaines copies seront lisibles sans mot de passe. Les copies déjà chiffrées demanderont toujours leur mot de passe.", "Retirer", true))) return; await SV.retirerProtection(); U.toast("Protection retirée."); return A.route(); }
      if (a === "svext") { const dd = await SV.externeChoisir(); if (dd) U.toast("Seconde copie écrite dans " + dd + "."); return A.route(); }
      if (a === "svextx") { await SV.externeRetirer(); U.toast("Seconde copie arrêtée."); return A.route(); }
      if (a === "svnow") { const ok = await window.SAUV.auto(true); U.toast(ok ? "Copie écrite dans " + window.SAUV.libelle() + "." : "Copie impossible : vérifiez l'autorisation du dossier.", ok ? "" : "err"); return A.route(); }
      if (a === "expc") { const v = await U.modal({ title: "Sauvegarde chiffrée", sub: "AES-256 : sans le mot de passe, le fichier est illisible (et irrécupérable si vous l'oubliez)", w: 480, fields: [{ k: "m1", l: "Mot de passe (8 caractères minimum)", t: "pwd", req: 1, w: "full" }, { k: "m2", l: "Confirmez le mot de passe", t: "pwd", req: 1, w: "full" }], ok: "Chiffrer et télécharger", onSave: v => v.m1.length < 8 ? "8 caractères minimum." : v.m1 !== v.m2 ? "Les deux mots de passe sont différents." : true }); if (!v) return;
        U.download("NexaCompta_" + D.nom.replace(/[^\w]+/g, "_") + "_" + E.today() + "_chiffre.json", await S.chiffrer(await S.exporterComplet(), v.m1), "application/json"); U.toast("Sauvegarde chiffrée téléchargée."); return; }
      if (a === "expt") { const n = await S.exporterTout(); U.toast(n + " dossier(s) exporté(s) dans un seul fichier."); return; }
      if (a === "exp") { U.download("NexaCompta_" + D.nom.replace(/[^\w]+/g, "_") + "_" + E.today() + ".json", await S.exporterComplet(), "application/json"); await S.sauvegardeAuto(); }
      if (a === "csv") U.csv("ecritures_" + E.today(), [["Date", "Journal", "Pièce", "Compte", "Intitulé", "Tiers", "Libellé", "Débit", "Crédit", "Lettrage"], ...E.lignes(D).map(l => [U.d(l.date), l.jrn, l.num, l.compte, E.libCompte(D, l.compte), l.tiers, l.lib, E.round(l.d, 2), E.round(l.c, 2), l.lettre])]);
      if (a === "fec") { const rows = [["JournalCode", "JournalLib", "EcritureNum", "EcritureDate", "CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib", "PieceRef", "PieceDate", "EcritureLib", "Debit", "Credit", "EcritureLet", "DateLet", "ValidDate", "Montantdevise", "Idevise"]]; const f = n => E.fmt(n, 2).replace(/ /g, ""); for (const l of E.lignes(D)) rows.push([l.jrn, P.JRN[l.jrn] || l.jrn, l.num, l.date.replace(/-/g, ""), l.compte, E.libCompte(D, l.compte), l.tiers, l.tiers ? (D.tiers[l.tiers] || {}).nom || "" : "", l.piece.ref || l.num, l.date.replace(/-/g, ""), l.lib, f(l.d), f(l.c), l.lettre, "", l.date.replace(/-/g, ""), "", ""]); U.download("FEC_" + (D.ifu || "dossier") + "_" + D.exoFin.replace(/-/g, "") + ".txt", rows.map(r => r.join("|")).join("\r\n"), "text/plain;charset=utf-8"); }
    });
  },
  aud(pc) {
    const D = d(); const rows = (D.journal || []).slice().reverse().map((j, i) => ({ id: i, ...j }));
    pc.innerHTML = `<div id="ta"></div>`;
    U.table(pc.querySelector("#ta"), { titre: "journal_audit", rows, cols: [{ k: "t", t: "Date et heure", f: r => new Date(r.t).toLocaleString("fr-FR") }, { k: "u", t: "Utilisateur" }, { k: "a", t: "Action" }, { k: "col", t: "Objet" }, { k: "lib", t: "Référence" }], empty: "Aucune action enregistrée." });
  } };
  P.par.licence = () => { if (S.cur) location.hash = "#/par/lic"; else A.ecranLicence(); };
  // contact licences (js/config.js)
  const CT = () => window.NEXA_CONFIG || {};
  // ---------- type d'entreprise : secteur d'activité et forme juridique (js/secteurs.js) ----------
  P.typeEntrepriseHtml = D => {
    const SE = window.SECTEURS; if (!SE) return ""; const o = SE.options(); const lec = A.lectureSeule && A.lectureSeule();
    return `<div class="card form" id="typeEnt"><div class="ch">Type d'entreprise</div><div class="fg">
      ${U.field({ k: "secteur", l: "Type d'activité", t: "sel", o: [{ v: "", t: "— Non précisé —" }, ...o.secteurs], v: D.secteur || "", w: "half", ro: lec })}
      ${U.field({ k: "forme", l: "Forme juridique", t: "sel", o: [{ v: "", t: D.forme && !D.formeCode ? D.forme : "— Non précisée —" }, ...o.formes], v: D.formeCode || "", w: "half", ro: lec })}</div>
      <div class="secteur-box" id="secRes">${SE.resume(D.secteur, D.formeCode, D.ref, D.pays) || `<p class="mut sm" style="margin:0">Choisissez l'activité et la forme juridique : NexaCompta ajoute les comptes de détail, les journaux et les sections utiles, et propose les réglages fiscaux de l'activité.</p>`}</div>
      ${window.METIER && METIER.courant() && METIER.courant().menus ? `<label class="chk" style="margin:4px 0 8px"><input type="checkbox" id="menusAd" ${D.menusComplets ? "" : "checked"} ${lec ? "disabled" : ""}> Menus adaptés à l'activité : seuls les menus utiles au métier sont affichés (décochez pour afficher tous les menus du logiciel)</label>` : ""}
      <p class="mut sm">Le référentiel du dossier (${U.esc(SE.libRef(D.ref))}) ne change pas : rien n'est supprimé, seuls les comptes, journaux et sections manquants sont ajoutés. Les réglages fiscaux restent modifiables dans Fiscalité.</p>
      ${lec ? "" : `<div class="actions"><span class="grow"></span>${U.btn("Appliquer au dossier", "pri", "secapp")}</div>`}</div>`;
  };
  P.typeEntrepriseLier = (pc, D) => {
    const SE = window.SECTEURS; const card = pc.querySelector("#typeEnt"); if (!SE || !card) return;
    const maj = () => { const v = U.formVals(card); const h = SE.resume(v.secteur, v.forme, D.ref, D.pays); card.querySelector("#secRes").innerHTML = h || `<p class="mut sm" style="margin:0">Aucun type choisi.</p>`; };
    card.addEventListener("change", e => { if (e.target.id === "menusAd") { S.setMeta({ menusComplets: !e.target.checked }); A.majEntete(); U.toast(e.target.checked ? "Menus adaptés à l'activité." : "Tous les menus du logiciel sont affichés."); return; } maj(); });
    const b = card.querySelector("[data-act=secapp]"); if (!b) return;
    b.onclick = () => A.action(async () => {
      const v = U.formVals(card); if (!v.secteur && !v.forme) throw new Error("Choisissez le type d'activité ou la forme juridique.");
      const s = SE.secteur(v.secteur);
      if (s && !["SYSCOHADA", "SMT"].includes(s.ref) && s.ref !== D.ref && !(s.ref === "SYCEBNL" && D.ref === "SYCEBNL"))
        if (!(await U.confirm(`Cette activité se tient normalement avec le ${SE.libRef(s.ref)}, et ce dossier est en ${SE.libRef(D.ref)}. Le référentiel d'un dossier ne change pas : pour l'autre plan, créez un nouveau dossier. Enregistrer quand même l'activité ici ?`, "Enregistrer"))) return;
      const a = SE.ajouts(D, v.secteur, v.forme);
      const liste = [a.comptes.length && a.comptes.length + " compte(s)", a.journaux.length && a.journaux.length + " journal(aux)", a.sections.length && a.sections.length + " section(s) analytique(s)", a.taxes.length && a.taxes.length + " taxe(s)", Object.keys(a.fiscal).length && "les réglages fiscaux de l'activité"].filter(Boolean);
      if (liste.length && !(await U.confirm("Seront ajoutés au dossier : " + liste.join(", ") + ". Rien n'est supprimé. Continuer ?", "Appliquer"))) return;
      SE.appliquer(S, D, v.secteur, v.forme); U.majDatalists(); U.toast(liste.length ? "Type d'entreprise appliqué : " + liste.join(", ") + "." : "Type d'entreprise enregistré."); A.route();
    });
  };
  P.editeurLigne = () => { const e = CT().editeur; return e && e.nom ? `<p class="mut sm" style="margin-top:6px">Édité par ${U.esc(e.nom)}${e.forme ? " · " + U.esc(e.forme) : ""}${e.rccm ? " · RCCM " + U.esc(e.rccm) : ""}${e.ifu ? " · IFU " + U.esc(e.ifu) : ""}${e.adresse ? " · " + U.esc(e.adresse) : ""}</p>` : ""; };
  P.contactBloc = () => { const c = CT(); if (!c.contactEmail && !c.contactTel) return ""; const tel = (c.contactTel || "").replace(/[^\d+]/g, ""); return `<div class="contact"><div class="ch">${MAJ.play() ? "Besoin d'aide ?" : "Une question sur votre licence ?"}</div><div class="ctl">${c.contactEmail ? `<a href="mailto:${U.esc(c.contactEmail)}?subject=${encodeURIComponent("Licence NexaCompta")}">${U.ico("M4 6h16v12H4zM4 7l8 6 8-6", 16)}<span>${U.esc(c.contactEmail)}</span></a>` : ""}${c.contactTel ? `<a href="tel:${U.esc(tel)}">${U.ico("M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2", 16)}<span>${U.esc(c.contactTel)}</span></a><a href="https://wa.me/${tel.replace(/\D/g, "")}?text=${encodeURIComponent(MAJ.play() ? "Bonjour, j'ai besoin d'aide sur NexaCompta." : "Bonjour, je souhaite des informations sur la licence NexaCompta.")}" target="_blank" rel="noopener">${U.ico("M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.6z", 16)}<span>WhatsApp</span></a>` : ""}</div>${c.confidentialite ? `<p class="mut sm" style="margin-top:8px"><a href="${U.esc(c.confidentialite)}" target="_blank" rel="noopener">Politique de confidentialité</a></p>` : ""}</div>`; };

  // ================= SYNCHRONISATION =================
  P.syn = {
  // connexion de ce poste au serveur interne : même e-mail et même mot de passe que le compte NexaCompta
  async cxInterne(host) {
    let ok = false;
    await U.modal({ title: "Se connecter au serveur interne", sub: SYNC.interne().url || "", w: 480, fields: [{ k: "mdp", l: "Mot de passe de votre compte (" + (S.session.email || "") + ")", t: "pwd", req: 1, w: "full" }], ok: "Se connecter",
      onSave: async v => { try { await SYNC.relierInterne(S.session.email, v.mdp, S.session.nom); ok = true; return true; } catch (e) { return e.message; } } });
    if (ok) { U.toast("Poste connecté au serveur interne."); SYNC.demarrer(); await SYNC.auto(); }
    A.route();
  },
  render(host) {
    const D = d(); const m = S.app.dossiers[D.id] || {}; const n = SYNC.enAttente(); const cfg = S.app.sync;
    const loc = SYNC.donneesLocales(), srv = SYNC.donneesServeur(), peutRegler = ["Propriétaire", "Administrateur"].includes(A.role()), IN = SYNC.interne();
    const etiquette = { local: "Sur ce poste", ligne: "En ligne", serveur: "Serveur interne" }[SYNC.emplacement()];
    const etatSrv = !srv ? "" : !SYNC.optionServeur() ? `<div class="banner warn">${U.esc(SYNC.MSG_OPTION)}</div>`
      : `<p class="sm">Serveur : <b class="mono">${U.esc(IN.url || "—")}</b> · ${SYNC.interneActif() ? U.pill("Connecté") + " compte " + U.esc(IN.email) : U.pill("Non connecté")}</p>${IN.erreur ? `<p class="err sm">${U.esc(IN.erreur)}</p>` : ""}`;
    const empl = `<div class="card form" style="margin-bottom:14px"><div class="ch">Emplacement des données de ce poste</div>
      <p>${U.pill(etiquette)} <b>${U.esc(SYNC.EMPLACEMENTS[SYNC.emplacement()])}</b></p>
      <p class="mut sm">${loc ? "La comptabilité de ce poste (écritures, factures, paie, pièces jointes) n'est envoyée sur aucun serveur." : srv ? "La comptabilité est synchronisée uniquement avec le serveur installé dans les locaux de l'entreprise, sur son réseau." : "Les dossiers de ce poste sont copiés en ligne et disponibles sur vos autres postes."}${loc || srv ? " Seuls passent par Internet : la vérification de la licence et du compte, le contrôle d'unicité de l'IFU à la création d'une entreprise, et, si vous les activez, l'e-MECeF et la lecture en ligne des photos." : ""}${loc ? " Faites vos sauvegardes sur une clé USB ou un disque (Paramètres › Sauvegardes)." : ""}</p>
      ${etatSrv}
      ${loc || srv ? `<p class="sm">Lecture en ligne des photos par le scanner : <b>${SYNC.lectureEnLigne() ? "autorisée" : "non autorisée"}</b></p>` : ""}
      ${peutRegler ? `<div class="btl">${U.btn("Changer d'emplacement", "sec", "empl")}${srv && SYNC.optionServeur() && !SYNC.interneActif() ? U.btn("Se connecter au serveur interne", "pri", "srvcx") : ""}${loc || srv ? U.btn(SYNC.lectureEnLigne() ? "Interdire la lecture en ligne des photos" : "Autoriser la lecture en ligne des photos", "ghost", "lect") : ""}</div>` : `<p class="mut sm">Seul le propriétaire ou un administrateur peut changer ce réglage.</p>`}</div>`;
    host.innerHTML = A.entete("Synchronisation et sauvegardes", loc ? "Les données de ce poste restent sur cet ordinateur" : "Vos données vivent sur cet appareil et se recopient sur le serveur dès que la connexion est disponible", "") + empl +
      `<div class="kpis"><div class="card kpi"><small>État</small>${loc ? `<b class="g">Sur ce poste</b><span>aucun envoi des données</span>` : `<b class="${navigator.onLine ? "g" : "o"}">${navigator.onLine ? (srv ? "Réseau" : "En ligne") : "Hors ligne"}</b><span>${SYNC.partageActif(m) ? (srv ? "dossier sur le serveur interne" : "dossier synchronisé") : "dossier local uniquement"}</span>`}</div><div class="card kpi"><small>Modifications en attente</small><b>${n}</b><span>envoyées au retour du réseau</span></div><div class="card kpi"><small>Dernière synchronisation</small><b class="sm">${m.derniereSynchro ? new Date(m.derniereSynchro).toLocaleString("fr-FR") : "—"}</b><span>${U.esc(SYNC.connecte() ? SYNC.nomService() : "non connecté")}</span></div><div class="card kpi"><small>Dernière sauvegarde locale</small><b class="sm">${S.app.derniereSauvegarde ? new Date(S.app.derniereSauvegarde).toLocaleString("fr-FR") : "—"}</b><span>30 conservées</span></div></div>
      <div class="g2e"><div class="card form"><div class="ch">Sauvegarde en ligne</div>${loc || srv ? `<p>${U.pill("Désactivée")} ${loc ? "Données uniquement sur ce poste" : "Données sur le serveur interne"} : rien n'est envoyé au service en ligne NexaCompta. Le compte <b>${U.esc(S.session.email || "")}</b> sert à la licence et à la sécurité.</p>${srv && SYNC.interneActif() ? `<div class="btl">${SYNC.partageActif(m) ? U.btn("Synchroniser maintenant", "pri", "now") : U.btn("Mettre ce dossier sur le serveur interne", "pri", "share")}</div>` : ""}` : !S.session.compte ? `<p class="mut">Vous utilisez NexaCompta sans compte : vos dossiers restent uniquement sur ce poste. Créez un compte pour les sauvegarder en ligne et les retrouver sur vos autres postes.</p><div class="btl">${U.btn("Créer un compte", "pri", "creer")}</div>`
        : SYNC.actif() ? `<p>${U.pill("Actif")} Compte <b>${U.esc(cfg.email)}</b> · ${U.esc(SYNC.nomService())}.</p><p class="mut sm">Chaque modification est envoyée automatiquement dès que le poste a Internet. Connectez-vous avec le même compte sur un autre poste pour y retrouver ce dossier.</p><div class="btl">${m.partage ? U.btn("Synchroniser maintenant", "pri", "now") : U.btn("Mettre ce dossier en ligne", "pri", "share")}${U.btn("Désactiver sur ce poste", "ghost", "off")}</div>`
        : `<p>${U.pill("Inactif")} Compte <b>${U.esc(S.session.email)}</b>.</p><p class="mut sm">Sans sauvegarde en ligne, les dossiers de ce poste ne sont pas copiés sur vos autres postes.</p><div class="btl">${U.btn("Activer la sauvegarde en ligne", "pri", "on")}</div>`}
        ${S.session.compte && SYNC.cloud() && cfg.token ? `<div class="ch" style="margin-top:16px">Sécurité du compte</div><div id="mfaz" class="sm mut">Double authentification : vérification…</div><div class="btl">${U.btn("Voir les connexions à mon compte", "sec sm", "connexions")}</div>` : ""}
        ${S.session.compte && SYNC.cloud() && cfg.token ? `<p class="mut sm" style="margin-top:12px"><a href="#" data-act="supcompte" class="supcompte">Supprimer mon compte en ligne…</a></p>` : ""}
        <div class="merr" id="serr">${U.esc(SYNC.erreur || "")}</div></div>
      <div class="card"><div class="ch">Conflits récents</div>${(SYNC.conflits || []).length ? `<table class="t"><thead><tr><th>Objet</th><th>Version gardée</th><th></th></tr></thead><tbody>${SYNC.conflits.map((c, i) => `<tr><td>${U.esc(c.col)} · ${U.esc(c.distant.num || c.distant.nom || c.id)}</td><td>${c.gagnant === "distant" ? "en ligne (" + U.esc(c.distant._by || "") + ")" : "cet appareil"}</td><td class="r"><button class="b sm sec" data-keep="${i}">Garder ${c.gagnant === "distant" ? "la mienne" : "l'autre"}</button></td></tr>`).join("")}</tbody></table>` : `<p class="mut">Aucun conflit. Quand la même donnée est modifiée sur deux appareils, la version la plus récente est gardée et l'autre est proposée ici.</p>`}
      <div id="rejz"></div>
      ${m.partage && ["Propriétaire", "Administrateur", "Comptable", "Auditeur"].includes(A.role()) ? `<div class="ch" style="margin-top:14px">Corrections</div><p class="mut sm">Chaque modification ou suppression d'une écriture validée, d'une facture, d'un règlement ou d'un bulletin est conservée en ligne avec sa version précédente.</p>${U.btn("Historique des corrections", "sec", "histo")}` : ""}<div class="ch" style="margin-top:14px">Ce poste</div><dl><dt>Identifiant</dt><dd class="mono">${U.esc(S.app.device.id)}</dd><dt>Stockage local</dt><dd>${S.persistant ? "IndexedDB (persistant)" : "mémoire (non persistant)"}</dd></dl></div></div>`;
    // saisies de ce poste non acceptées par le serveur (validées hors connexion dans une période verrouillée entre-temps, droits retirés…)
    const D0 = S.cur; const rz = host.querySelector("#rejz");
    if (rz && D0 && SYNC.rejets) SYNC.rejets(D0.id).then(L => { if (!L.length) return; rz.innerHTML = `<div class="ch" style="margin-top:14px">Saisies non acceptées par le serveur (${L.length})</div><p class="mut sm">Saisies faites sur ce poste que le serveur a refusées, par exemple une écriture validée hors connexion dans une période verrouillée depuis, ou après un retrait de droits. Elles ne sont plus dans le dossier ; récupérez une écriture en brouillon pour la corriger (date, comptes) puis la valider à nouveau.</p><table class="t"><tbody>${L.map((x, i) => `<tr><td>${U.esc(x.col === "pieces" ? "Écriture" : x.col === "factures" ? "Facture" : x.col)} · ${U.esc(x.rec.num || x.rec.nom || x.id)}${x.rec.date ? " · " + U.d(x.rec.date) : ""}${x.rec.lib ? " · " + U.esc(String(x.rec.lib).slice(0, 50)) : ""}</td><td class="r">${x.col === "pieces" ? `<button class="b sm sec" data-rej="${i}">Récupérer en brouillon</button>` : ""}<button class="b sm ghost" data-rejx="${i}">Ignorer</button></td></tr>`).join("")}</tbody></table>`; });
    if (rz) rz.onclick = e => A.action(async () => { const a = e.target.closest("[data-rej],[data-rejx]"); if (!a) return; const L = await SYNC.rejets(D0.id); const i = +(a.dataset.rej ?? a.dataset.rejx); const x = L[i]; if (!x) return;
      if (a.dataset.rej != null) { const p = JSON.parse(JSON.stringify(x.rec)); for (const k of ["id", "_u", "_c", "num", "numLe", "valideLe", "validePar", "empreinte", "statut"]) delete p[k]; p.lignes = (p.lignes || []).map(l => ({ ...l, lettre: "" })); p.lib = (p.lib || "") + " (récupérée)"; const pc = S.enregistrerPiece(p, "brouillon"); U.toast("Brouillon " + pc.num + " créé : corrigez-le puis validez-le."); }
      L.splice(i, 1); await SYNC.majRejets(D0.id, L); A.route(); });
    const mz = host.querySelector("#mfaz"); const majMfa = () => mz && SYNC.etat2FA().then(on => { mz.classList.remove("mut"); mz.innerHTML = on == null ? "Double authentification : connectez ce poste à Internet pour voir ou changer ce réglage." : on ? `${U.pill("Actif")} Un code de votre téléphone est demandé à chaque connexion en ligne. ${U.btn("Désactiver", "ghost sm", "mfaoff")}` : `<p>Ajoutez un code de votre téléphone au mot de passe : un mot de passe volé ne suffira plus pour accéder à vos dossiers en ligne.</p>${U.btn("Activer la double authentification", "sec", "mfaon")}`; }).catch(e => { mz.textContent = "Double authentification : " + e.message; }); majMfa();
    host.onclick = e => A.action(async () => {
      const k = e.target.closest("[data-keep]"); if (k) { const c = SYNC.conflits[+k.dataset.keep]; const rec = c.gagnant === "distant" ? c.local : c.distant; S.put(c.col, { ...rec }); SYNC.conflits.splice(+k.dataset.keep, 1); U.toast("Version remplacée."); A.route(); return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const v = U.formVals(host); const err = host.querySelector("#serr"); err.textContent = "";
      try {
        if (a === "creer") return A.creerCompteDepuisLocal();
        if (a === "histo") { const H = await SYNC.historique(D.id); const NOM = { pieces: "Écriture", factures: "Facture", reglements: "Règlement", bulletins: "Bulletin" };
          const mt = r => r.lignes && r.lignes[0] && r.lignes[0].compte !== undefined ? r.lignes.reduce((s, l) => s + E.num(l.d), 0) : E.num(r.montant ?? r.net);
          U.alert("Historique des corrections", H.length ? `<p class="mut sm">Les ${H.length} dernières corrections, de la plus récente à la plus ancienne. La version affichée est celle d'avant la correction.</p><div style="max-height:60vh;overflow:auto"><table class="t"><thead><tr><th>Le</th><th>Objet</th><th>Correction</th><th>Par</th><th class="r">Montant avant</th></tr></thead><tbody>${H.map(h => `<tr><td>${U.esc(new Date(h.le).toLocaleString("fr-FR"))}</td><td>${U.esc(NOM[h.col] || h.col)} <span class="mono">${U.esc(h.ancien.num || "")}</span> ${U.esc(h.ancien.lib || "")}</td><td>${h.action === "suppression" ? "Suppression" : "Modification"}</td><td>${U.esc(h.par || "")}</td><td class="r">${U.mz(mt(h.ancien))}</td></tr>`).join("")}</tbody></table></div>` : "<p>Aucune correction enregistrée.</p>"); return; }
        if (a === "connexions") { const L = await SYNC.connexions(); const ET = { normale: "Habituelle", a_verifier: "À vérifier", reconnue: "Reconnue", signalee: "Signalée" }; let sig = null;
          await U.modal({ title: "Connexions à mon compte", sub: cfg.email + " · 20 dernières", w: 820, btns: [["Fermer", "pri", "cancel"]], html: L.length ? `<div style="max-height:60vh;overflow:auto"><table class="t"><thead><tr><th>Le</th><th>Appareil</th><th>Adresse IP</th><th>État</th><th></th></tr></thead><tbody>${L.map(c => `<tr><td>${U.esc(new Date(c.debut).toLocaleString("fr-FR"))}</td><td>${U.esc(c.appareil)}${c.actuelle ? " <b>(cet appareil)</b>" : ""}${(c.raisons || []).length ? `<br><small class="mut">${U.esc(c.raisons.join(" · "))}</small>` : ""}</td><td class="mono">${U.esc(c.ip || "—")}</td><td>${U.pill(ET[c.etat] || c.etat)}${c.ouverte ? "" : " <small>fermée</small>"}</td><td class="r">${c.actuelle || c.etat === "signalee" ? "" : `<button class="b dan sm" data-pasmoi="${U.esc(c.id)}">Ce n'était pas moi</button>`}</td></tr>`).join("")}</tbody></table></div>` : "<p>Aucune connexion enregistrée.</p>",
            onOpen: md => md.addEventListener("click", e => { const b = e.target.closest("[data-pasmoi]"); if (b) { sig = b.dataset.pasmoi; md.querySelector("[data-act=cancel]").click(); } }) });
          if (sig && await U.confirm("Signaler cette connexion et déconnecter tous les autres appareils de votre compte ?", "Signaler et déconnecter", true)) await SYNC.repondreConnexion(sig, false); return; }
        if (a === "mfaon") { if (await SYNC.activer2FA()) U.toast("Double authentification activée."); majMfa(); return; }
        if (a === "mfaoff") { if (await SYNC.desactiver2FA()) U.toast("Double authentification désactivée."); majMfa(); return; }
        if (a === "supcompte") {
          const em = (cfg.email || S.session.email || "").toLowerCase(); let fait = null;
          await U.modal({ title: "Supprimer mon compte en ligne", w: 560, btns: [["Annuler", "sec", "cancel"], ["Supprimer définitivement", "dan solid", "ok"]],
            html: `<p>Seront supprimés <b>définitivement</b> : votre compte en ligne <b>${U.esc(em)}</b> (e-mail et mot de passe) et vos accès aux dossiers des autres.</p><p>Pour protéger vos données, les dossiers en ligne dont vous êtes propriétaire ne seront pas supprimés avec le compte. Envoyez d'abord une demande de suppression pour chaque dossier depuis la liste des dossiers et attendez la décision du propriétaire du logiciel. Tant que ces dossiers existent, la suppression du compte sera refusée.</p><p>Les copies locales et sauvegardes de cet appareil ne sont pas supprimées automatiquement. Vos licences achetées restent valables avec leur clé.</p>`,
            fields: [{ k: "conf", l: "Pour confirmer, saisissez l'e-mail du compte", req: 1, w: "full" }],
            onSave: async v => { if ((v.conf || "").trim().toLowerCase() !== em) return "L'e-mail saisi ne correspond pas au compte."; try { fait = await SYNC.supprimerCompte(v.conf); return true; } catch (ex) { return ex.message; } } });
          if (fait) { U.toast("Compte en ligne supprimé. Vos dossiers restent sur cet appareil."); A.refresh(); }
          return;
        }
        if (a === "empl") {
          const cle = window.ACCES && await ACCES.cleEditeur().catch(() => false);
          const opts = Object.entries(SYNC.EMPLACEMENTS).filter(([k]) => k !== "serveur" || cle || srv).map(([v, t]) => ({ v, t }));
          const v = await U.modal({ title: "Emplacement des données de ce poste", sub: cle ? "Clé de l'éditeur détectée : le serveur interne peut être réglé." : "Le réglage du serveur interne se fait par l'éditeur, avec sa clé USB.", w: 560,
            fields: [{ k: "donnees", l: "Où garder la comptabilité de ce poste ?", t: "sel", o: opts, v: SYNC.emplacement(), w: "full" }, ...(cle ? [{ k: "url", l: "Adresse du serveur interne (si « Serveur interne »)", v: IN.url || "", ph: "http://192.168.1.10:8080", w: "full" }] : [])], ok: "Enregistrer",
            onSave: async x => { try { if (x.donnees === "serveur") { if (!cle && x.donnees !== SYNC.emplacement()) return "Branchez la clé USB de l'éditeur pour régler le serveur interne."; if (!SYNC.optionServeur()) return SYNC.MSG_OPTION; if (cle) await SYNC.testerInterne(x.url || IN.url); } return true; } catch (e) { return e.message; } } });
          if (!v || v.donnees === SYNC.emplacement() && !(v.donnees === "serveur" && v.url && v.url !== IN.url)) return;
          const msg = { local: "Garder les données uniquement sur ce poste ? Plus rien ne sera envoyé depuis ce poste. Les copies déjà en ligne ou sur un serveur ne sont pas supprimées.", ligne: "Passer à la sauvegarde en ligne ? Les dossiers de ce poste seront copiés en ligne et disponibles sur vos autres postes.", serveur: "Synchroniser ce poste avec le serveur interne ? Ses dossiers seront enregistrés sur ce serveur et disponibles sur les autres postes de l'entreprise." }[v.donnees];
          if (!(await U.confirm(msg, "Confirmer", v.donnees === "local"))) return;
          await SYNC.choisirEmplacement(v.donnees, { url: v.url, lecture: v.donnees === "ligne" ? null : SYNC.lectureEnLigne() && SYNC.emplacement() !== "ligne" });
          U.toast(SYNC.EMPLACEMENTS[v.donnees] + " : réglage enregistré.");
          if (v.donnees === "ligne") { if (S.session.compte && !SYNC.actif()) await A.activerSauvegarde(); else { SYNC.demarrer(); await SYNC.auto(); } }
          if (v.donnees === "serveur") return P.syn.cxInterne(host);
          return A.route();
        }
        if (a === "srvcx") return P.syn.cxInterne(host);
        if (a === "lect") { await SYNC.choisirEmplacement(SYNC.emplacement(), { lecture: !SYNC.lectureEnLigne() }); U.toast(SYNC.lectureEnLigne() ? "Lecture en ligne des photos autorisée." : "Lecture en ligne des photos interdite."); return A.route(); }
        if (a === "on") return A.activerSauvegarde();
        if (a === "off") { if (!(await U.confirm("Désactiver la sauvegarde en ligne sur ce poste ? Vos dossiers restent ici, mais ne seront plus copiés sur vos autres postes.", "Désactiver", true))) return; await SYNC.desactiverEnLigne(); U.toast("Sauvegarde en ligne désactivée sur ce poste."); }
        if (a === "share") { await SYNC.partager(); U.toast("Dossier mis en ligne."); }
        if (a === "now") { await SYNC.synchroniser(true); U.toast("Synchronisation terminée."); }
        A.refresh();
      } catch (ex) { err.textContent = ex.message; }
    });
  } };
})();

/* NexaCompta — facture normalisée e-MECeF (DGI du Bénin).
   Une facture de vente (ou un avoir) est envoyée à l'API e-MCF, qui calcule les totaux ; si les totaux concordent avec
   NexaCompta, la facture est confirmée et reçoit le code MECeF/DGI, le NIM, les compteurs, la date et le QR code.
   Hors connexion, la facture est mise en attente et normalisée automatiquement au retour du réseau.
   Une facture normalisée ne se modifie plus et ne se supprime plus : on l'annule par une facture d'avoir (FA) qui la référence. */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI;
  const M = window.EMECEF = {};
  M.PAIEMENTS = [["ESPECES", "Espèces"], ["VIREMENT", "Virement"], ["CARTEBANCAIRE", "Carte bancaire"], ["MOBILEMONEY", "Mobile Money"], ["CHEQUES", "Chèque"], ["CREDIT", "Crédit"], ["AUTRE", "Autre"]];
  M.actif = (D = S.cur) => !!(D && D.pays === "BJ" && D.emecef && D.emecef.actif);
  M.config = async (D = S.cur) => (await S.lireCle("emecef_" + D.id)) || {};
  M.normalisee = f => !!(f && f.mecef && f.mecef.code);
  // code MECeF/DGI tel que la DGI l'imprime : 6 groupes de 4 caractères séparés par un tiret (le code reçu peut déjà contenir ses tirets)
  M.codeAff = c => String(c || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
  // CGI 2026 art. 482-3 et 502-4 : un système de facturation d'entreprise doit être homologué par la DGI avant toute utilisation.
  // Tant que NexaCompta n'a pas reçu son attestation d'homologation (renseignée par l'éditeur dans js/config.js), seul l'environnement de test est ouvert.
  M.homologation = () => String((window.NEXA_CONFIG && NEXA_CONFIG.sfeHomologation) || "").trim();
  M.ERREUR_PROD = "Production e-MECeF fermée : NexaCompta n'a pas encore reçu l'homologation de la DGI comme système de facturation (CGI art. 482). Émettez vos factures normalisées sur e-MECeF (sygmef.impots.bj) en attendant ; l'environnement de test reste disponible.";
  M.enAttente = f => !!(f && f.mecefEtat === "en_attente");

  // groupe de taxation e-MCF (guide de facturation normalisée de la DGI) : A exonéré, B taxable 18 %, C exportation,
  // D régime d'exception (TVA 18 % facturée, prise en charge en tout ou partie par l'État pour le bénéficiaire), E régime TPS
  // à l'exportation : produit taxable exporté (C) ou produit exonéré par nature (A : article dont la TVA est fixée à 0 %, ou ligne marquée exonérée)
  M.groupe = (D, f, l) => { const t = l.tva === "" || l.tva == null ? E.num(f.tvaDef) : E.num(l.tva); if ((D.fiscal || {}).regime === "TPS" || M.testTPS(D, f)) return "E"; if (t > 0) return f.regimeException ? "D" : "B"; const ti = D.tiers[f.tiers] || {};
    if (!(ti.pays && ti.pays !== "BJ")) return "A"; const a = l.article && D.articles[l.article]; return l.exonere || (a && a.tva !== "" && a.tva != null && E.num(a.tva) === 0) ? "A" : "C"; };
  // cas de test 14, 15, 19 et 20 de l'auto-déclaration (articles au régime TPS) : uniquement sur l'environnement de test, pour les factures préparées par NexaCompta
  M.testTPS = (D, f) => !!(f && f.casTestDGI && f.casTestTPS);
  // ligne de taxe spécifique ou de taxe de séjour (compte 44 autre que la TVA, ex. 4428 taxe de séjour, CGI art. 291 à 293) :
  // ce n'est pas un article ; son montant va dans « taxSpecific » de l'article qui la précède (montant total pour la ligne, manuel e-MECeF)
  M.ligneTaxe = (D, f, l) => E.ligneTaxeEtat(D, f, l);
  // corps de la requête : prix unitaires TTC (règle e-MCF) ; une remise est envoyée avec le prix d'origine et son libellé
  // paiement mixte (caisse) : un montant par mode, dont la somme est exactement le total de la facture (l'arrondi va au dernier mode)
  M.paiementMixte = (L, net, dec) => { const out = L.filter(x => x && x.name && E.num(x.amount) > 0).map(x => ({ name: x.name, amount: E.round(E.num(x.amount), dec) })); if (!out.length) return [{ name: "ESPECES", amount: E.round(net, dec) }];
    const ecart = E.round(E.round(net, dec) - out.reduce((s, x) => s + x.amount, 0), dec); out[out.length - 1].amount = E.round(out[out.length - 1].amount + ecart, dec); return out; };
  M.corps = (D, f, paiement) => {
    const ti = D.tiers[f.tiers] || {}; const dec = E.facDec(D, f); const av = f.nature === "AV";
    const items = []; let tsSans = 0;
    for (const l of f.lignes.filter(l => E.num(l.qte) && (l.des || l.article))) {
      if (M.ligneTaxe(D, f, l)) { const m = E.round(E.num(l.pu) * E.num(l.qte) * (1 - E.num(l.remise) / 100), 0); if (items.length) items[items.length - 1].taxSpecific = (items[items.length - 1].taxSpecific || 0) + m; else tsSans += m; continue; }
      const g = M.groupe(D, f, l); const t = ["B", "D"].includes(g) ? (l.tva === "" || l.tva == null ? E.num(f.tvaDef) : E.num(l.tva)) : 0;
      const rem = E.num(l.remise); const puHT = E.num(l.pu) * (1 - rem / 100);
      const it = { name: String(l.des || (D.articles[l.article] || {}).des || "Article").slice(0, 120), price: E.round(puHT * (1 + t / 100), 0), quantity: E.round(E.num(l.qte), 3), taxGroup: g };
      if (rem > 0) { it.originalPrice = E.round(E.num(l.pu) * (1 + t / 100), 0); it.priceModification = "Remise " + rem + " %"; }
      items.push(it);
    }
    if (tsSans && items.length) items[0].taxSpecific = (items[0].taxSpecific || 0) + tsSans;
    if (!items.length) throw new Error("La facture doit contenir au moins un article d'un montant supérieur à zéro (e-MECeF).");
    const aib = Math.abs(E.num(f.aib)) === 1 ? "A" : Math.abs(E.num(f.aib)) === 5 ? "B" : undefined;
    const tot = E.facTotaux(D, f);
    const o = { ifu: String(D.ifu || "").replace(/\D/g, ""), type: (ti.pays && ti.pays !== "BJ" ? "E" : "F") + (av ? "A" : "V"), items,
      client: { ifu: String(ti.nif || "").replace(/\D/g, "") || undefined, name: ti.nom || undefined, contact: ti.tel || undefined, address: ti.adresse || undefined },
      operator: { name: (S.session && S.session.nom) || "Opérateur" }, payment: Array.isArray(paiement) && paiement.length ? M.paiementMixte(paiement, tot.net, dec) : [{ name: (typeof paiement === "string" && paiement) || "ESPECES", amount: E.round(tot.net, dec) }] };
    if (aib && E.num(f.aib) > 0) o.aib = aib;
    if (av) { const ori = D.factures[f.origine]; if (!M.normalisee(ori)) throw new Error("Avoir : choisissez la facture d'origine normalisée (son code MECeF est obligatoire)."); o.reference = ori.mecef.code; }
    return o;
  };
  const appel = async (D, methode, chemin, corps) => {
    const c = await M.config(D); if (!c.jeton) throw new Error("Jeton e-MCF non renseigné (Ventes et achats › Facture normalisée).");
    if ((c.env || "test") === "prod" && !M.homologation()) throw new Error(M.ERREUR_PROD);
    const j = await SYNC.emecef(c.env || "test", methode, chemin, corps, c.jeton);
    const r = j.reponse || {};
    if (j.statut >= 400 || (r.errorCode && r.errorCode !== "0" && r.errorCode !== "OK")) throw new Error("e-MCF : " + (r.errorDesc || r.message || r.brut || "erreur " + j.statut));
    return r;
  };
  M.statut = async (D = S.cur) => appel(D, "GET", "/invoice");

  // normalisation d'une facture : demande, contrôle des totaux (arrondis), confirmation
  M.normaliser = async (f, paiement, D = S.cur) => {
    if (!M.actif(D)) throw new Error("La facture normalisée n'est pas activée pour ce dossier.");
    if (f.type !== "V" || !["FAC", "AV"].includes(f.nature)) throw new Error("Seules les factures de vente et les avoirs se normalisent.");
    if (M.normalisee(f)) return f;
    if (!/^\d{13}$/.test(String(D.ifu || "").replace(/\D/g, ""))) throw new Error("IFU du dossier manquant ou invalide (13 chiffres) : Paramètres › Société.");
    const corps = M.corps(D, f, paiement || f.mecefPaiement);
    const dem = await appel(D, "POST", "/invoice", corps);
    const tot = E.facTotaux(D, f); const ecart = Math.abs(E.num(dem.total) - Math.abs(tot.net));
    if (ecart > 1) { await appel(D, "PUT", "/invoice/" + dem.uid + "/cancel").catch(() => {}); throw new Error("Totaux différents entre NexaCompta (" + E.fmt(tot.net) + ") et la DGI (" + E.fmt(dem.total) + ") : vérifiez les prix, remises et taux. La demande a été annulée."); }
    const c = await appel(D, "PUT", "/invoice/" + dem.uid + "/confirm");
    const env = (await M.config(D)).env || "test";
    const totaux = {}; for (const k of ["ta", "tb", "tc", "td", "taa", "tab", "tac", "tad", "tae", "taf", "hab", "had", "vab", "vad", "aib", "ts", "total"]) if (dem[k] != null) totaux[k] = E.num(dem[k]);
    const mecef = { code: c.codeMECeFDGI, nim: c.nim, compteurs: c.counters, dateHeure: c.dateTime, qr: c.qrCode, uid: dem.uid, env, total: dem.total, totaux, type: corps.type, reference: corps.reference || "" };
    // la réponse de la DGI est enregistrée dans l'entreprise qui a émis la facture, même si une autre est ouverte entre-temps
    window.APP._systeme = true; let w; try { w = S.corrigerDans(D.id, "factures", f.id, { mecef, mecefEtat: "normalisee", mecefErreur: "" }, { a: "Normalisation e-MECeF", lib: f.num + " · " + mecef.code }); } finally { window.APP._systeme = false; }
    const r = await w;
    // vente validée en caisse : son stock est déjà sorti ; c'est la normalisation qui la comptabilise (écriture), une seule fois
    if (window.COMMERCE && COMMERCE.apresNormalisation && S.cur === D) { try { COMMERCE.apresNormalisation(D.factures[f.id] || r, D); } catch (e) { console.warn(e); await S.corrigerDans(D.id, "factures", f.id, { erreurComptabilisation: e.message }); } }
    return r;
  };
  // hors ligne ou service indisponible : en attente, puis reprise automatique
  M.normaliserOuAttendre = async (f, paiement, D = S.cur) => {
    try { return { f: await M.normaliser(f, paiement, D), ok: true }; }
    catch (e) {
      if (e.horsLigne || e.reseau || /injoignable|Internet/i.test(e.message)) { await S.corrigerDans(D.id, "factures", f.id, { mecefEtat: "en_attente", mecefPaiement: paiement || "", mecefErreur: "" }); return { ok: false, attente: true, message: "Pas de connexion : la facture sera normalisée automatiquement au retour du réseau." }; }
      await S.corrigerDans(D.id, "factures", f.id, { mecefEtat: "erreur", mecefPaiement: paiement || "", mecefErreur: e.message }); throw e;
    }
  };
  M.reprendre = async () => {
    const D = S.cur; if (!M.actif(D) || !navigator.onLine || S.consultation) return 0; let n = 0;
    for (const f of S.vals("factures").filter(M.enAttente)) { if (S.cur !== D) break; try { await M.normaliser(f, f.mecefPaiement, D); n++; } catch (e) { await S.corrigerDans(D.id, "factures", f.id, { mecefEtat: "erreur", mecefErreur: e.message }); } }
    if (n) U.toast(n + " facture(s) normalisée(s) auprès de la DGI.");
    return n;
  };
  window.addEventListener("online", () => setTimeout(() => M.reprendre().catch(() => {}), 3000));

  // bloc imprimé sur la facture
  M.blocImpression = (f) => {
    if (M.normalisee(f)) { const m = f.mecef; let qr = ""; try { qr = window.QR ? QR.svg(m.qr || ("F;" + m.nim + ";" + m.code), 110) : ""; } catch (e) {}
      return M.recapitulatif(m) + `<div class="box" style="display:flex;gap:14px;align-items:center;margin-top:14px">${qr}<div><b>Facture normalisée (e-MECeF)</b>${m.env === "test" ? " — <b>TEST FACTURE, SANS VALEUR FISCALE</b>" : ""}<br>Code MECeF/DGI : <b style="font-family:monospace">${U.esc(M.codeAff(m.code))}</b><br>MECeF NIM : ${U.esc(m.nim || "")}<br>MECeF Compteurs : ${U.esc(m.compteurs || "")}<br>MECeF Heure : ${U.esc(m.dateHeure || "")}${m.reference ? "<br>Facture d'origine (code MECeF/DGI) : " + U.esc(M.codeAff(m.reference)) : ""}</div></div>`; }
    if (!M.actif() && S.cur && S.cur.pays === "BJ" && f.type === "V" && ["FAC", "AV"].includes(f.nature)) return `<p class="mut" style="margin-top:12px;font-size:11px">Document non normalisé. Au Bénin, la facture remise au client doit être une facture normalisée émise par une machine électronique certifiée de facturation ou e-MECeF (CGI art. 481 et 482).</p>`;
    if (M.actif() && f.type === "V" && f.nature !== "DV") return `<div class="box" style="margin-top:14px;border:2px solid #b91c1c;color:#b91c1c"><b>FACTURE NON NORMALISÉE</b> — ${M.enAttente(f) ? "en attente de normalisation auprès de la DGI" : "à normaliser (e-MECeF) avant remise au client"}.</div>`;
    return "";
  };

  // récapitulatif imprimé avec les montants calculés par l'e-MCF (la facture imprimée doit reprendre les montants du serveur de la DGI)
  M.GROUPES = { A: "Exonéré", B: "Taxable", C: "Exportation de produits taxables", D: "TVA régime d'exception", E: "Régime fiscal TPS", F: "Réservé" };
  M.recapitulatif = m => { const t = m.totaux; if (!t) return ""; const f = x => E.fmt(E.num(x), 0); const L = [];
    for (const g of ["A", "B", "C", "D", "E", "F"]) { const tot = t["ta" + g.toLowerCase()]; if (!E.num(tot)) continue;
      const hv = g === "B" ? [t.hab, t.vab] : g === "D" ? [t.had, t.vad] : null;
      L.push(`<tr><td>Total ${M.GROUPES[g]} [${g}]${hv ? " · HT " + f(hv[0]) + " · TVA " + f(hv[1]) : ""}</td><td class="r">${f(tot)}</td></tr>`); }
    if (E.num(t.ts)) L.push(`<tr><td>Taxe spécifique (TS)</td><td class="r">${f(t.ts)}</td></tr>`);
    if (E.num(t.aib)) L.push(`<tr><td>AIB</td><td class="r">${f(t.aib)}</td></tr>`);
    L.push(`<tr class="tot"><td>Total (e-MCF)</td><td class="r">${f(t.total)}</td></tr>`);
    return `<div style="display:flex;justify-content:flex-end;margin-top:10px"><table style="width:420px"><tr><th colspan="2" style="text-align:left">Récapitulatif de la facture normalisée</th></tr>${L.join("")}</table></div>`; };

  // les 20 factures de test de l'auto-déclaration de SFE (annexe 2 du document de la DGI), à normaliser une à une sur l'environnement de test
  // puis à imprimer pour le dossier. Quantités et contenus repris du tableau de l'annexe 2.
  M.CAS_TEST = [
    [1, "FV", "", 0, [["EXO", 1]]], [2, "FV", "", 0, [["TAX", 1]]], [3, "FV", "", 0, [["TAX", 2], ["EXO", 3]]], [4, "FV", "", 0, [["TAX", 2.5], ["EXO", 3.25]]],
    [5, "FV", "IFU", 0, [["TAX", 2], ["EXO", 3]]], [6, "FA", "IFU", 0, [["TAX", 2], ["EXO", 3]], 5], [7, "FV", "IFU", 0, [["TAX", 3], ["TS", 1]]],
    [8, "FV", "", 5, [["TAX", 2], ["EXO", 3]]], [9, "FV", "IFU", 1, [["TAX", 2], ["EXO", 3]]], [10, "FV", "", 5, [["TAX", 2], ["TS", 1], ["EXO", 3]]],
    [11, "FV", "IFU", 0, [["TAX", 2], ["SEJ", 2]]], [12, "FV", "", 0, [["MP", 2]], null, { regimeException: true }], [13, "FV", "", 0, [["MP", 2], ["TS", 1]], null, { regimeException: true }],
    [14, "FV", "", 0, [["TPS", 2]], null, { casTestTPS: true }], [15, "FV", "", 0, [["TPS", 2], ["TS", 1]], null, { casTestTPS: true }],
    [16, "EV", "EXP", 0, [["EXP", 2]]], [17, "EV", "EXP", 0, [["EXO", 2], ["EXP", 3]]], [18, "EA", "EXP", 0, [["EXP", 2]], 16],
    [19, "EV", "EXP", 0, [["TPS", 2]], null, { casTestTPS: true }], [20, "EA", "EXP", 0, [["TPS", 2]], 19, { casTestTPS: true }]];
  M.ARTICLES_TEST = { TAX: ["Article taxable (test)", 10000, 18], EXO: ["Article exonéré (test)", 5000, 0], EXP: ["Produit taxable exporté (test)", 20000, 18],
    MP: ["Article régime d'exception (test)", 10000, 18], TPS: ["Article régime TPS (test)", 8000, 0], TS: ["Taxe spécifique (test)", 500, 0, "4428"], SEJ: ["Taxe de séjour (test)", 1500, 0, "4428"] };
  M.preparerCasTest = async (D = S.cur) => {
    if (D.pays !== "BJ") throw new Error("Les cas de test e-MECeF concernent un dossier du Bénin.");
    if (((await M.config(D)).env || "test") !== "test") throw new Error("Les cas de test se font sur l'environnement de test de la DGI.");
    if (!/^\d{13}$/.test(String(D.ifu || "").replace(/\D/g, ""))) throw new Error("IFU du dossier manquant ou invalide (13 chiffres) : Paramètres › Société.");
    if (S.vals("factures").some(f => f.casTestDGI)) throw new Error("Les cas de test sont déjà préparés dans ce dossier.");
    // clients : sans IFU, avec IFU (celui du dossier : l'e-MCF vérifie la validité de l'IFU du client), à l'étranger
    const T = { "": ["CLT-TEST", "CLIENT DE PASSAGE (TEST)", "BJ", ""], IFU: ["CLT-TEST-IFU", "CLIENT AVEC IFU (TEST)", "BJ", String(D.ifu).replace(/\D/g, "")], EXP: ["CLT-TEST-EXP", "CLIENT A L'EXPORTATION (TEST)", "TG", ""] };
    for (const [id, nom, pays, nif] of Object.values(T)) if (!D.tiers[id]) S.put("tiers", { id, type: "Client", compte: E.liaison(D, 1), delai: 0, nom, pays, nif, tel: "", email: "", adresse: pays === "TG" ? "Lomé" : "Cotonou" });
    for (const [k, [des, pu, tva, cVente]] of Object.entries(M.ARTICLES_TEST)) { const id = "TST-" + k; if (!D.articles[id]) S.put("articles", { id, code: id, des, unite: "unité", cout: 0, prix: pu, seuil: 0, tva, cVente: cVente || "", cAchat: "", service: true }); }
    const ids = {}; const jour = E.today();
    for (const [n, type, cl, aib, L, ori, opt] of M.CAS_TEST) {
      const exp = type[0] === "E", av = type[1] === "A";
      const lignes = L.map(([k, q]) => { const [des, pu, tva] = M.ARTICLES_TEST[k]; return { article: "TST-" + k, des, qte: q, pu, remise: 0, tva: exp || (opt && opt.casTestTPS) ? "0" : String(tva) }; });
      const f = S.put("factures", { type: "V", nature: av ? "AV" : "FAC", num: "TEST-" + String(n).padStart(2, "0"), date: jour, echeance: jour, tiers: T[cl][0], objet: "Cas de test n° " + n + " de l'auto-déclaration DGI (" + type + ")",
        tvaDef: exp ? 0 : 18, aib, lignes, statut: "Brouillon", notes: "", casTestDGI: n, ...(opt || {}), ...(ori ? { origine: ids[ori] } : {}) });
      ids[n] = f.id;
    }
    return Object.keys(ids).length;
  };

  M.securitePDF = f => { if (!M.normalisee(f)) return null; const m = f.mecef, t = m.totaux || {}; const F = x => E.fmt(E.num(x), 0); const recap = [];
    for (const g of ["A", "B", "C", "D", "E", "F"]) { const v = t["ta" + g.toLowerCase()]; if (!E.num(v)) continue; const hv = g === "B" ? [t.hab, t.vab] : g === "D" ? [t.had, t.vad] : null; recap.push(["Total " + M.GROUPES[g] + " [" + g + "]" + (hv ? " · HT " + F(hv[0]) + " · TVA " + F(hv[1]) : ""), F(v)]); }
    if (E.num(t.ts)) recap.push(["Taxe spécifique (TS)", F(t.ts)]); if (E.num(t.aib)) recap.push(["AIB", F(t.aib)]); if (t.total != null) recap.push(["Total (e-MCF)", F(t.total), 1]);
    let qr = []; try { qr = window.QR ? QR.matrice(m.qr || ("F;" + m.nim + ";" + m.code)) : []; } catch (e) {}
    return { qr, recap, lignes: ["Facture normalisée (e-MECeF)" + (m.env === "test" ? " — TEST FACTURE, SANS VALEUR FISCALE" : ""), "Code MECeF/DGI : " + M.codeAff(m.code), "MECeF NIM : " + (m.nim || ""), "MECeF Compteurs : " + (m.compteurs || ""), "MECeF Heure : " + (m.dateHeure || ""), ...(m.reference ? ["Facture d'origine : " + M.codeAff(m.reference)] : [])] }; };

  // page de paramètres et de suivi
  const P = window.PAGES;
  P.fne = { render(host) {
    const D = S.cur; const A = window.APP; const proprio = ["Propriétaire", "Administrateur"].includes(A.role());
    const fac = S.vals("factures").filter(f => f.type === "V" && ["FAC", "AV"].includes(f.nature));
    host.innerHTML = A.entete("Facture normalisée (e-MECeF)", "DGI du Bénin : normalisation des factures de vente et des avoirs, code MECeF et QR code", "") +
      (D.pays !== "BJ" ? `<div class="banner info">La facture normalisée e-MECeF concerne les dossiers du Bénin. Ce dossier est en ${U.esc(U.paysInfo(D.pays)[1])}.</div>` : "") +
      (D.pays === "BJ" && !M.actif(D) ? `<div class="banner warn"><b>La normalisation n'est pas activée pour ce dossier.</b> Cochez « Normaliser les factures de vente de ce dossier », puis cliquez sur Enregistrer. Sans cela, « Valider et comptabiliser » comptabilise la facture sans l'envoyer à la DGI (pas de code MECeF ni de QR code).</div>` : "") +
      `<div class="g2e"><div class="card form"><div class="ch">Paramètres</div><div class="fg">
        ${U.field({ k: "actif", l: "Normaliser les factures de vente de ce dossier", t: "chk", v: M.actif(D), ro: !proprio || D.pays !== "BJ" })}
        ${U.field({ k: "env", l: "Environnement", t: "sel", o: [{ v: "test", t: "Test (developper.impots.bj)" }].concat(M.homologation() ? [{ v: "prod", t: "Production (sygmef.impots.bj)" }] : []), v: "test", w: "half", ro: !proprio })}
        ${U.field({ k: "jeton", l: "Jeton e-MCF (fourni par la DGI)", t: "pwd", v: "", w: "full", ro: !proprio, h: "Conservé uniquement sur cet appareil ; jamais synchronisé ni inclus dans les sauvegardes." })}</div>
        <div class="actions">${proprio ? U.btn("Enregistrer", "pri", "save") : ""}${U.btn("Tester la connexion", "sec", "test")}<span class="grow"></span></div><p class="mut sm" id="fnest"></p>
        ${M.homologation() ? `<p class="mut sm">Système homologué par la DGI : attestation ${U.esc(M.homologation())}.</p>` : `<div class="banner warn">Environnement de test seulement : NexaCompta attend son homologation par la DGI (CGI art. 482). Les factures de test n'ont aucune valeur fiscale. Pour vos factures réelles, utilisez e-MECeF (sygmef.impots.bj) et saisissez ensuite la facture dans NexaCompta.</div>`}
        <p class="mut sm">IFU du dossier : <b>${U.esc(D.ifu || "non renseigné")}</b>. Règles appliquées : prix unitaires TTC, groupes de taxation A (exonéré), B (18 %), C (export), D (régime d'exception), E (TPS) ; taxe spécifique et taxe de séjour ; AIB 1 % (A) ou 5 % (B) ; un avoir (FA/EA) référence le code MECeF de la facture d'origine ; écart de totaux supérieur à 1 F CFA = demande annulée.</p></div>
      <div class="card"><div class="ch">Suivi</div><dl><dt>Factures normalisées</dt><dd>${fac.filter(M.normalisee).length}</dd><dt>En attente (hors ligne)</dt><dd>${fac.filter(M.enAttente).length}</dd><dt>En erreur</dt><dd>${fac.filter(f => f.mecefEtat === "erreur").length}</dd><dt>Non normalisées (comptabilisées)</dt><dd>${fac.filter(f => !M.normalisee(f) && f.statut === "Comptabilisée").length}</dd></dl>
        <div class="actions" style="margin-top:10px">${U.btn("Normaliser les factures en attente", "sec", "reprendre")}${U.btn("Exporter l'archive (JSON)", "sec", "archive")}</div>
        <p class="mut sm">Archive : conservez les factures normalisées 10 ans (code général des impôts). L'export contient les données de chaque facture et les éléments de sécurité DGI.</p></div></div>
      ${D.pays === "BJ" && !M.homologation() ? `<div class="card" style="margin-top:12px"><div class="ch">Auto-déclaration de SFE : les 20 cas de test de la DGI</div>
        <p class="sm">NexaCompta prépare les 20 factures de l'annexe 2 (vente, avoir, export, groupes A à E, taxe spécifique, AIB 1 % et 5 %, taxe de séjour), numérotées TEST-01 à TEST-20. Faites-le dans un dossier réservé aux tests, avec l'IFU déclaré à la DGI et l'environnement de test. Normalisez-les dans l'ordre (l'avoir TEST-06 référence TEST-05, TEST-18 référence TEST-16, TEST-20 référence TEST-19), imprimez chacune en PDF, puis vérifiez-la sur developper.impots.bj/sygmef-test/verification.</p>
        <div class="actions">${proprio && !fac.some(f => f.casTestDGI) ? U.btn("Préparer les 20 cas de test", "sec", "castest") : ""}${fac.some(f => f.casTestDGI) ? `<span class="mut sm">${fac.filter(f => f.casTestDGI && M.normalisee(f)).length} / 20 cas de test normalisés.</span>` : ""}</div></div>` : ""}
      <div class="card tcard" style="margin-top:12px"><table class="t"><thead><tr><th>N°</th><th>Date</th><th>Client</th><th class="r">Net</th><th>État</th><th>Code MECeF</th><th class="mnu"></th></tr></thead><tbody>${fac.sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 200).map(f => `<tr class="lnk" data-f="${U.esc(f.id)}"><td class="mono">${U.esc(f.num)}</td><td>${U.d(f.date)}</td><td>${U.esc((D.tiers[f.tiers] || {}).nom || f.tiers || "")}</td><td class="r">${U.m(E.facTotaux(D, f).net)}</td><td>${M.normalisee(f) ? U.pill("Normalisée") : M.enAttente(f) ? U.pill("En attente") : f.mecefEtat === "erreur" ? `<span title="${U.esc(f.mecefErreur || "")}">${U.pill("Erreur")}</span>` : f.statut === "Comptabilisée" ? U.pill("Non normalisée") : U.pill("Brouillon")}</td><td class="mono sm">${U.esc(f.mecef ? f.mecef.code : f.mecefErreur || "")}</td><td class="mnu"><button type="button" class="kebab" data-mnu="${U.esc(f.id)}" title="Actions" aria-label="Actions">⋯</button></td></tr>`).join("") || `<tr><td colspan="7" class="empty">Aucune facture de vente.</td></tr>`}</tbody></table></div>`;
    M.config(D).then(c => { const v = host.querySelector("[name=env]"); if (v && c.env) v.value = c.env; const j = host.querySelector("[name=jeton]"); if (j && c.jeton) j.placeholder = "•••••••• (enregistré)"; });
    host.onclick = e => A.action(async () => {
      const k = e.target.closest("[data-mnu]");
      if (k) { const f = D.factures[k.dataset.mnu]; if (!f) return; const P2 = window.PAGES;
        return U.menuDeroulant(k, [!M.normalisee(f) && M.actif(D) ? ["Normaliser (DGI)" + (f.statut !== "Comptabilisée" ? " et comptabiliser" : ""), "fne"] : null, ["Afficher", "voir"], ["Imprimer la facture", "print"], ["Enregistrer en PDF", "pdf"], ["Ouvrir la facture", "open"]].filter(Boolean),
          act => A.action(async () => { const g = D.factures[f.id];
            if (act === "fne") { await P2.facValider(g); return A.route(); }
            if (act === "voir") { const ids = [...host.querySelectorAll("tr[data-f]")].map(tr => tr.dataset.f).filter(x => D.factures[x]); return P2.facApercu(ids, Math.max(0, ids.indexOf(g.id))); }
            if (act === "print") return P2.facImprimer(g);
            if (act === "pdf") return U.enregistrerBlob(ENVOI.facPDF(g), ((g.nature === "AV" ? "Avoir " : "Facture ") + g.num).replace(/[^\w\- ]+/g, "_") + ".pdf");
            if (act === "open") location.hash = "#/ven/" + g.id; })); }
      const r = e.target.closest("[data-f]"); if (r) { location.hash = "#/ven/" + r.dataset.f; return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const st = host.querySelector("#fnest");
      if (a === "save") { const v = U.formVals(host); if (v.env === "prod" && !M.homologation()) throw new Error(M.ERREUR_PROD); const c = await M.config(D); await S.ecrireCle("emecef_" + D.id, { env: v.env, jeton: v.jeton || c.jeton || "" }); S.setMeta({ emecef: { actif: !!v.actif, env: v.env } }); U.toast("Paramètres e-MECeF enregistrés."); return A.route(); }
      if (a === "test") { st.textContent = "Connexion…"; const s = await M.statut(D); st.textContent = "Connecté : IFU " + (s.ifu || "?") + " · NIM " + (s.nim || "?") + " · jeton " + (s.tokenValid ? "valide jusqu'au " + s.tokenValid : "?") + " · " + (s.pendingRequestsCount || 0) + " demande(s) en cours."; return; }
      if (a === "castest") { const n = await M.preparerCasTest(D); U.toast(n + " factures de test préparées (TEST-01 à TEST-20) : ouvrez-les et normalisez-les dans l'ordre."); return A.route(); }
      if (a === "reprendre") { const n = await M.reprendre(); U.toast(n + " facture(s) normalisée(s)."); return A.route(); }
      if (a === "archive") U.download("NexaCompta_factures_normalisees_" + D.nom.replace(/[^\w]+/g, "_") + "_" + E.today() + ".json", JSON.stringify({ format: "nexacompta-emecef", ifu: D.ifu, exporteLe: new Date().toISOString(), factures: fac.filter(M.normalisee).map(f => ({ num: f.num, date: f.date, nature: f.nature, client: D.tiers[f.tiers] || { id: f.tiers }, lignes: f.lignes, totaux: E.facTotaux(D, f), mecef: f.mecef })) }, null, 1), "application/json");
    });
  } };
})();

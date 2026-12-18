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
  // CGI 2026 art. 482-3 et 502-4 : un système de facturation d'entreprise doit être homologué par la DGI avant toute utilisation.
  // Tant que NexaCompta n'a pas reçu son attestation d'homologation (renseignée par l'éditeur dans js/config.js), seul l'environnement de test est ouvert.
  M.homologation = () => String((window.NEXA_CONFIG && NEXA_CONFIG.sfeHomologation) || "").trim();
  M.ERREUR_PROD = "Production e-MECeF fermée : NexaCompta n'a pas encore reçu l'homologation de la DGI comme système de facturation (CGI art. 482). Émettez vos factures normalisées sur e-MECeF (sygmef.impots.bj) en attendant ; l'environnement de test reste disponible.";
  M.enAttente = f => !!(f && f.mecefEtat === "en_attente");

  // groupe de taxation e-MCF : A exonéré, B taxable 18 %, C exportation, E régime TPS
  M.groupe = (D, f, l) => { const t = l.tva === "" || l.tva == null ? E.num(f.tvaDef) : E.num(l.tva); if ((D.fiscal || {}).regime === "TPS") return "E"; if (t > 0) return "B"; const ti = D.tiers[f.tiers] || {}; return ti.pays && ti.pays !== "BJ" ? "C" : "A"; };
  // corps de la requête : prix unitaires TTC (règle e-MCF), remises incluses
  M.corps = (D, f, paiement) => {
    const ti = D.tiers[f.tiers] || {}; const dec = E.facDec(D, f); const av = f.nature === "AV";
    const items = f.lignes.filter(l => E.num(l.qte) && (l.des || l.article)).map(l => {
      const g = M.groupe(D, f, l); const t = g === "B" ? (l.tva === "" || l.tva == null ? E.num(f.tvaDef) : E.num(l.tva)) : 0;
      const puHT = E.num(l.pu) * (1 - E.num(l.remise) / 100);
      return { name: String(l.des || (D.articles[l.article] || {}).des || "Article").slice(0, 120), price: E.round(puHT * (1 + t / 100), 0), quantity: E.round(E.num(l.qte), 3), taxGroup: g };
    });
    const aib = Math.abs(E.num(f.aib)) === 1 ? "A" : Math.abs(E.num(f.aib)) === 5 ? "B" : undefined;
    const tot = E.facTotaux(D, f);
    const o = { ifu: String(D.ifu || "").replace(/\D/g, ""), type: (ti.pays && ti.pays !== "BJ" ? "E" : "F") + (av ? "A" : "V"), items,
      client: { ifu: String(ti.nif || "").replace(/\D/g, "") || undefined, name: ti.nom || undefined, contact: ti.tel || undefined, address: ti.adresse || undefined },
      operator: { name: (S.session && S.session.nom) || "Opérateur" }, payment: [{ name: paiement || "ESPECES", amount: E.round(tot.net, dec) }] };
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
    const mecef = { code: c.codeMECeFDGI, nim: c.nim, compteurs: c.counters, dateHeure: c.dateTime, qr: c.qrCode, uid: dem.uid, env, total: dem.total, type: corps.type, reference: corps.reference || "" };
    // la réponse de la DGI est enregistrée dans l'entreprise qui a émis la facture, même si une autre est ouverte entre-temps
    window.APP._systeme = true; let w; try { w = S.corrigerDans(D.id, "factures", f.id, { mecef, mecefEtat: "normalisee", mecefErreur: "" }, { a: "Normalisation e-MECeF", lib: f.num + " · " + mecef.code }); } finally { window.APP._systeme = false; }
    return await w;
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
      return `<div class="box" style="display:flex;gap:14px;align-items:center;margin-top:14px">${qr}<div><b>Facture normalisée (e-MECeF)</b>${m.env === "test" ? " — <b>ENVIRONNEMENT DE TEST, SANS VALEUR FISCALE</b>" : ""}<br>Code MECeF/DGI : <b style="font-family:monospace">${U.esc(String(m.code).replace(/(.{4})(?=.)/g, "$1-"))}</b><br>MECeF NIM : ${U.esc(m.nim || "")}<br>Compteurs : ${U.esc(m.compteurs || "")}<br>Date et heure : ${U.esc(m.dateHeure || "")}${m.reference ? "<br>Facture d'origine : " + U.esc(m.reference) : ""}</div></div>`; }
    if (!M.actif() && S.cur && S.cur.pays === "BJ" && f.type === "V" && ["FAC", "AV"].includes(f.nature)) return `<p class="mut" style="margin-top:12px;font-size:11px">Document non normalisé. Au Bénin, la facture remise au client doit être une facture normalisée émise par une machine électronique certifiée de facturation ou e-MECeF (CGI art. 481 et 482).</p>`;
    if (M.actif() && f.type === "V" && f.nature !== "DV") return `<div class="box" style="margin-top:14px;border:2px solid #b91c1c;color:#b91c1c"><b>FACTURE NON NORMALISÉE</b> — ${M.enAttente(f) ? "en attente de normalisation auprès de la DGI" : "à normaliser (e-MECeF) avant remise au client"}.</div>`;
    return "";
  };

  // page de paramètres et de suivi
  const P = window.PAGES;
  P.fne = { render(host) {
    const D = S.cur; const A = window.APP; const proprio = ["Propriétaire", "Administrateur"].includes(A.role());
    const fac = S.vals("factures").filter(f => f.type === "V" && ["FAC", "AV"].includes(f.nature));
    host.innerHTML = A.entete("Facture normalisée (e-MECeF)", "DGI du Bénin : normalisation des factures de vente et des avoirs, code MECeF et QR code", "") +
      (D.pays !== "BJ" ? `<div class="banner info">La facture normalisée e-MECeF concerne les dossiers du Bénin. Ce dossier est en ${U.esc(U.paysInfo(D.pays)[1])}.</div>` : "") +
      `<div class="g2e"><div class="card form"><div class="ch">Paramètres</div><div class="fg">
        ${U.field({ k: "actif", l: "Normaliser les factures de vente de ce dossier", t: "chk", v: M.actif(D), ro: !proprio || D.pays !== "BJ" })}
        ${U.field({ k: "env", l: "Environnement", t: "sel", o: [{ v: "test", t: "Test (developper.impots.bj)" }].concat(M.homologation() ? [{ v: "prod", t: "Production (sygmef.impots.bj)" }] : []), v: "test", w: "half", ro: !proprio })}
        ${U.field({ k: "jeton", l: "Jeton e-MCF (fourni par la DGI)", t: "pwd", v: "", w: "full", ro: !proprio, h: "Conservé uniquement sur cet appareil ; jamais synchronisé ni inclus dans les sauvegardes." })}</div>
        <div class="actions">${proprio ? U.btn("Enregistrer", "pri", "save") : ""}${U.btn("Tester la connexion", "sec", "test")}<span class="grow"></span></div><p class="mut sm" id="fnest"></p>
        ${M.homologation() ? `<p class="mut sm">Système homologué par la DGI : attestation ${U.esc(M.homologation())}.</p>` : `<div class="banner warn">Environnement de test seulement : NexaCompta attend son homologation par la DGI (CGI art. 482). Les factures de test n'ont aucune valeur fiscale. Pour vos factures réelles, utilisez e-MECeF (sygmef.impots.bj) et saisissez ensuite la facture dans NexaCompta.</div>`}
        <p class="mut sm">IFU du dossier : <b>${U.esc(D.ifu || "non renseigné")}</b>. Règles appliquées : prix unitaires TTC, groupes de taxation A (exonéré), B (18 %), C (export), E (TPS) ; AIB 1 % (A) ou 5 % (B) ; un avoir (FA/EA) référence le code MECeF de la facture d'origine ; écart de totaux supérieur à 1 F CFA = demande annulée.</p></div>
      <div class="card"><div class="ch">Suivi</div><dl><dt>Factures normalisées</dt><dd>${fac.filter(M.normalisee).length}</dd><dt>En attente (hors ligne)</dt><dd>${fac.filter(M.enAttente).length}</dd><dt>En erreur</dt><dd>${fac.filter(f => f.mecefEtat === "erreur").length}</dd><dt>Non normalisées (comptabilisées)</dt><dd>${fac.filter(f => !M.normalisee(f) && f.statut === "Comptabilisée").length}</dd></dl>
        <div class="actions" style="margin-top:10px">${U.btn("Normaliser les factures en attente", "sec", "reprendre")}${U.btn("Exporter l'archive (JSON)", "sec", "archive")}</div>
        <p class="mut sm">Archive : conservez les factures normalisées 10 ans (code général des impôts). L'export contient les données de chaque facture et les éléments de sécurité DGI.</p></div></div>
      <div class="card tcard" style="margin-top:12px"><table class="t"><thead><tr><th>N°</th><th>Date</th><th>Client</th><th class="r">Net</th><th>État</th><th>Code MECeF</th></tr></thead><tbody>${fac.sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 200).map(f => `<tr class="lnk" data-f="${U.esc(f.id)}"><td class="mono">${U.esc(f.num)}</td><td>${U.d(f.date)}</td><td>${U.esc((D.tiers[f.tiers] || {}).nom || f.tiers || "")}</td><td class="r">${U.m(E.facTotaux(D, f).net)}</td><td>${M.normalisee(f) ? U.pill("Validée") : M.enAttente(f) ? U.pill("À valider") : f.mecefEtat === "erreur" ? `<span title="${U.esc(f.mecefErreur || "")}">${U.pill("Écart")}</span>` : U.pill("Brouillon")}</td><td class="mono sm">${U.esc(f.mecef ? f.mecef.code : f.mecefErreur || "")}</td></tr>`).join("") || `<tr><td colspan="6" class="empty">Aucune facture de vente.</td></tr>`}</tbody></table></div>`;
    M.config(D).then(c => { const v = host.querySelector("[name=env]"); if (v && c.env) v.value = c.env; const j = host.querySelector("[name=jeton]"); if (j && c.jeton) j.placeholder = "•••••••• (enregistré)"; });
    host.onclick = e => A.action(async () => {
      const r = e.target.closest("[data-f]"); if (r) { location.hash = "#/ven/" + r.dataset.f; return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const st = host.querySelector("#fnest");
      if (a === "save") { const v = U.formVals(host); if (v.env === "prod" && !M.homologation()) throw new Error(M.ERREUR_PROD); const c = await M.config(D); await S.ecrireCle("emecef_" + D.id, { env: v.env, jeton: v.jeton || c.jeton || "" }); S.setMeta({ emecef: { actif: !!v.actif, env: v.env } }); U.toast("Paramètres e-MECeF enregistrés."); return A.route(); }
      if (a === "test") { st.textContent = "Connexion…"; const s = await M.statut(D); st.textContent = "Connecté : IFU " + (s.ifu || "?") + " · NIM " + (s.nim || "?") + " · jeton " + (s.tokenValid ? "valide jusqu'au " + s.tokenValid : "?") + " · " + (s.pendingRequestsCount || 0) + " demande(s) en cours."; return; }
      if (a === "reprendre") { const n = await M.reprendre(); U.toast(n + " facture(s) normalisée(s)."); return A.route(); }
      if (a === "archive") U.download("NexaCompta_factures_normalisees_" + D.nom.replace(/[^\w]+/g, "_") + "_" + E.today() + ".json", JSON.stringify({ format: "nexacompta-emecef", ifu: D.ifu, exporteLe: new Date().toISOString(), factures: fac.filter(M.normalisee).map(f => ({ num: f.num, date: f.date, nature: f.nature, client: D.tiers[f.tiers] || { id: f.tiers }, lignes: f.lignes, totaux: E.facTotaux(D, f), mecef: f.mecef })) }, null, 1), "application/json");
    });
  } };
})();

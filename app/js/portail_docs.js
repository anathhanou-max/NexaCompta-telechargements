// NexaCompta 3.34 · documents du portail clients, publiés automatiquement.
// Pour chaque client invité : proformas (devis), bons de livraison validés, factures et avoirs (normalisés si l'e-MECeF est actif),
// reçus de paiement et relevé de compte du mois. Seuls les documents nouveaux ou modifiés partent (empreinte gardée sur l'appareil).
// Les réponses du client reviennent dans le dossier : proforma acceptée ou refusée, bon de livraison signé (conforme ou avec réserve).
(function () {
  const PO = window.PORTAIL; if (!PO) return;
  const STORE = window.STORE, E = window.ENGINE, U = window.UI, A = window.APP, P = window.PAGES, CM = window.COMMERCE, EMECEF = window.EMECEF;
  const d = () => STORE.cur;
  const capture = fn => { const f0 = U.imprimer; let out = null; U.imprimer = (t, h) => { out = { t, h }; }; try { fn(); } catch (e) { out = null; } finally { U.imprimer = f0; } return out; };
  const STYLE = "body{font:13px system-ui,Arial,sans-serif;margin:24px;color:#111}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border-bottom:1px solid #ddd;padding:5px;text-align:left}th{background:#f3f4f6}.r{text-align:right}.bold td{font-weight:700}.grid2{display:flex;gap:16px}.box{flex:1;border:1px solid #ddd;padding:8px;border-radius:6px}.mut{color:#555}h2{margin:0 0 4px}";
  const sansScript = h => String(h || "").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  const page = (D, t, h) => `<!doctype html><meta charset="utf-8"><title>${U.esc(t)}</title><style>${STYLE}</style><h2>${U.esc(D.nom || "")}</h2>${D.ifu ? `<p class="mut">IFU ${U.esc(D.ifu)}</p>` : ""}<h3>${U.esc(t)}</h3>${sansScript(h)}`;
  const empreinte = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + ":" + s.length; };
  const ccPortail = (D, doc) => { const src = doc && doc.source && CM.doc(doc.source.id, D); return src && src.portail ? src.portail : doc && doc.portail ? doc.portail : null; };
  const factureCommande = (D, f) => { const cc = CM && CM.docs("CC", D).find(c => CM.facturesDe(c).some(x => x.id === f.id)); return cc ? { id: cc.portail || null, ref: cc.num } : { id: null, ref: "" }; };
  const visibleFacture = (D, f) => EMECEF && EMECEF.actif(D) ? !!(f.mecef && f.mecef.code) : ["Validée", "Comptabilisée"].includes(E.facStatut(D, f)) || f.statut === "Comptabilisée";
  PO.numRecu = r => r.num || "RC-" + String(r.date || "").replace(/-/g, "") + "-" + String(r.id || "").slice(-5).toUpperCase();

  PO.releve = (D, tiersId, au = E.today()) => {
    const L = []; Object.values(D.factures || {}).filter(f => f && !f._del && f.type === "V" && f.tiers === tiersId && ["FAC", "AV"].includes(f.nature) && !f.annule && visibleFacture(D, f) && f.date <= au)
      .forEach(f => { const n = E.facTotaux(D, f).net; L.push({ date: f.date, lib: (f.nature === "AV" ? "Avoir " : "Facture ") + f.num, debit: f.nature === "AV" ? 0 : n, credit: f.nature === "AV" ? n : 0, ech: f.echeance || "" }); });
    Object.values(D.reglements || {}).filter(r => r && !r._del && r.tiers === tiersId && r.sens === "Encaissement" && r.date <= au)
      .forEach(r => L.push({ date: r.date, lib: "Paiement " + (r.mode || "") + (r.ref ? " · " + r.ref : ""), debit: 0, credit: E.num(r.montant) }));
    L.sort((a, b) => String(a.date).localeCompare(String(b.date))); let solde = 0; L.forEach(x => { solde = E.round(solde + x.debit - x.credit, E.dec(D)); x.solde = solde; });
    return { lignes: L, solde, du: L.reduce((t, x) => t + x.debit, 0), paye: L.reduce((t, x) => t + x.credit, 0) };
  };
  const htmlReleve = (D, t, R, au) => `<p>Client : <b>${U.esc(t.nom || "")}</b>${t.ifu ? " · IFU " + U.esc(t.ifu) : ""}</p><p class="mut">Situation arrêtée au ${U.d(au)}.</p>
    <table><thead><tr><th>Date</th><th>Opération</th><th class="r">Débit</th><th class="r">Crédit</th><th class="r">Solde</th></tr></thead><tbody>${R.lignes.map(x => `<tr><td>${U.d(x.date)}</td><td>${U.esc(x.lib)}</td><td class="r">${x.debit ? U.m(x.debit) : ""}</td><td class="r">${x.credit ? U.m(x.credit) : ""}</td><td class="r">${U.m(x.solde)}</td></tr>`).join("") || `<tr><td colspan="5">Aucune opération.</td></tr>`}
    <tr class="bold"><td colspan="2">Total</td><td class="r">${U.m(R.du)}</td><td class="r">${U.m(R.paye)}</td><td class="r">${U.m(R.solde)}</td></tr></tbody></table>
    <p><b>${R.solde > 0 ? "Reste à payer : " + U.m(R.solde) + " " + U.esc(D.devise || "") : R.solde < 0 ? "Avance en votre faveur : " + U.m(-R.solde) + " " + U.esc(D.devise || "") : "Votre compte est soldé."}</b></p>`;
  const htmlRecu = (D, t, r) => `<div class="box"><p>Reçu de : <b>${U.esc(t.nom || "")}</b></p><p>La somme de : <b>${U.m(r.montant)} ${U.esc(D.devise || "")}</b></p><p>Mode : ${U.esc(r.mode || "")}${r.ref ? " · Réf. " + U.esc(r.ref) : ""}</p><p>Date : ${U.d(r.date)}</p><p>Objet : ${U.esc(r.lib || "")}${r.facture && D.factures[r.facture] ? " · Facture " + U.esc(D.factures[r.facture].num) : ""}${(r.imputations || []).length ? " · Factures " + r.imputations.map(x => U.esc(x.num || "")).join(", ") : ""}</p></div>`;

  // tous les documents d'un client, prêts à publier
  PO.docsDuClient = (tiersId, D = d()) => {
    const t = D.tiers[tiersId]; if (!t) return []; const out = [];
    Object.values(D.factures || {}).filter(f => f && !f._del && f.type === "V" && f.tiers === tiersId && !f.annule).forEach(f => {
      if (f.nature === "DV") { if (f.statut === "Brouillon" && !f.portailProforma) return; const x = capture(() => P.facImprimer(f)); if (x) out.push({ type: "Proforma", num: f.num, date: f.date, montant: E.facTotaux(D, f).net, ref: f.num, html: page(D, "Proforma " + f.num, x.h) }); return; }
      if (!["FAC", "AV"].includes(f.nature) || !visibleFacture(D, f)) return;
      const x = capture(() => P.facImprimer(f)); const cm = factureCommande(D, f);
      if (x) out.push({ type: f.nature === "AV" ? "Avoir" : "Facture", num: f.num, date: f.date, montant: E.facTotaux(D, f).net, ref: cm.ref || f.num, commande: cm.id || "", html: page(D, (f.nature === "AV" ? "Avoir " : "Facture ") + f.num, x.h),
        ...(f.nature === "FAC" ? { infos: { echeance: f.echeance || "", reste: Math.max(0, E.facReste(D, f)), normalisee: !!(window.EMECEF && EMECEF.normalisee && EMECEF.normalisee(f)) } } : {}) });
    });
    if (CM) CM.docs("BL", D).filter(b => b.tiers === tiersId && !["Brouillon", "Annulée"].includes(b.statut)).forEach(b => {
      const x = capture(() => P.cmImprimer ? P.cmImprimer(b) : null); if (x) out.push({ type: "Bon de livraison", num: b.num, date: b.date, ref: (b.source && b.source.num) || b.num, commande: ccPortail(D, b) || "", html: page(D, "Bon de livraison " + b.num, x.h),
        infos: { lignes: (b.lignes || []).filter(l => E.num(l.qte)).slice(0, 200).map(l => ({ des: l.des || ((D.articles || {})[l.article] || {}).des || "", qte: E.num(l.qte), unite: l.unite || l.uv || ((D.articles || {})[l.article] || {}).unite || "" })) } }); });
    Object.values(D.reglements || {}).filter(r => r && !r._del && r.tiers === tiersId && r.sens === "Encaissement").forEach(r => {
      const n = PO.numRecu(r); out.push({ type: "Reçu", num: n, date: r.date, montant: E.num(r.montant), ref: (D.factures[r.facture] || {}).num || "", html: page(D, "Reçu de paiement " + n, htmlRecu(D, t, r)) }); });
    const au = E.today(); const R = PO.releve(D, tiersId, au);
    if (R.lignes.length) out.push({ type: "Relevé de compte", num: "REL-" + au.slice(0, 7), date: au, montant: R.solde, ref: "", html: page(D, "Relevé de compte · " + (t.nom || ""), htmlReleve(D, t, R, au)),
      infos: { lignes: R.lignes.slice(-300).map(x => ({ date: x.date, lib: x.lib, debit: x.debit, credit: x.credit, solde: x.solde, ech: x.ech || "" })), du: R.du, paye: R.paye } });
    return out;
  };

  // envoi automatique : seulement ce qui est nouveau ou a changé depuis le dernier envoi depuis cet appareil
  const cleCache = D => "nexa.portailDocs." + D.id;
  const lireCache = D => { try { return JSON.parse(localStorage.getItem(cleCache(D)) || "{}"); } catch (e) { return {}; } };
  const ecrireCache = (D, c) => { try { localStorage.setItem(cleCache(D), JSON.stringify(c)); } catch (e) {} };
  PO._etat = { le: null, envoyes: 0, erreur: null };
  PO.synchroDocs = async (o = {}) => {
    const D = d(); if (!D || !PO.disponible()) return { envoyes: 0 }; if (PO._enCours) return PO._enCours;
    PO._enCours = (async () => { let n = 0;
      try {
        const clients = (await PO.rpc("nexa_portail_clients", { p_dossier: D.id })) || []; const cache = o.force ? {} : lireCache(D); const neuf = { ...lireCache(D) };
        for (const c of clients) { const tid = c.tiers || c.tiers_id; if (!c || c.actif === false || !tid || !D.tiers[tid]) continue;
          const docs = PO.docsDuClient(tid, D).map(x => ({ ...x, _e: empreinte(x.type + x.num + (x.montant || "") + JSON.stringify(x.infos || {}) + x.html) }));
          const aEnvoyer = docs.filter(x => cache[c.email + "|" + x.type + "|" + x.num] !== x._e);
          for (let i = 0; i < aEnvoyer.length; i += 20) { const lot = aEnvoyer.slice(i, i + 20);
            await PO.rpc("nexa_portail_docs_publier", { p_dossier: D.id, p_email: c.email, p_docs: lot.map(({ _e, ...x }) => x) });
            lot.forEach(x => { neuf[c.email + "|" + x.type + "|" + x.num] = x._e; }); n += lot.length; }
        }
        ecrireCache(D, neuf); await PO.lireReponses(D); PO._etat = { le: Date.now(), envoyes: n, erreur: null };
      } catch (e) { PO._etat = { le: Date.now(), envoyes: n, erreur: (window.APP && APP.messageErreur ? APP.messageErreur(e) : e.message) }; if (o.force) throw e; }
      finally { PO._enCours = null; }
      return { envoyes: n }; })();
    return PO._enCours;
  };

  // réponses des clients : la proforma acceptée ou refusée, le bon de livraison signé ; reportées dans le dossier une seule fois
  PO.lireReponses = async (D = d()) => {
    const L = (await PO.rpc("nexa_portail_docs", { p_dossier: D.id, p_depuis: null })) || []; let k = 0;
    for (const x of L) { if (x.auteur !== "entreprise" || !x.reponse || !x.reponse.le) continue;
      if (x.type === "Proforma" && ["Acceptée", "Refusée"].includes(x.etat)) { const f = Object.values(D.factures || {}).find(f => f && !f._del && f.nature === "DV" && f.num === x.num);
        if (f && !(f.portailReponse && f.portailReponse.le === x.reponse.le)) { STORE.put("factures", { ...f, portailReponse: { etat: x.etat, le: x.reponse.le, nom: x.reponse.nom || "", commentaire: x.reponse.commentaire || "" }, ...(f.statut !== "Transformé" && x.etat === "Acceptée" ? { statut: "Accepté" } : f.statut !== "Transformé" ? { statut: "Refusé" } : {}) }); k++; } }
      if (x.type === "Bon de livraison" && x.etat === "Signé" && CM) { const b = CM.docs("BL", D).find(b => b.num === x.num);
        if (b && !(b.signatureClient && b.signatureClient.le === x.reponse.le)) { STORE.put("commerce", { ...b, signatureClient: { le: x.reponse.le, nom: x.reponse.nom || "", conforme: !!x.reponse.conforme, commentaire: x.reponse.commentaire || "", signature: x.reponse.signature || "" },
          historique: [...(b.historique || []), { le: Date.now(), par: "portail", act: x.reponse.conforme ? "Signé par le client (conforme)" : "Signé par le client avec réserve", detail: (x.reponse.nom || "") + (x.reponse.commentaire ? " · " + x.reponse.commentaire : "") }] }); k++; } }
    }
    if (k && window.U && U.toast) U.toast(k + " réponse(s) de clients reçue(s) sur le portail.");
    return L;
  };

  // envoi en arrière-plan quelques secondes après chaque modification du dossier
  PO.auto = () => { clearTimeout(PO._t); PO._t = setTimeout(() => { if (PO.disponible() && !window.PORTAIL_SIMU_SANS_AUTO) PO.synchroDocs().catch(() => {}); }, 8000); };
  if (window.STORE && STORE.listeners) STORE.listeners.push(PO.auto);

  PO.pillDoc = x => `<span class="pill ${x.etat === "À signer" || x.etat === "À accepter" ? "po" : x.etat === "Refusée" || (x.reponse && x.reponse.conforme === false) ? "pr" : "pg"}">${U.esc(x.etat === "Signé" && x.reponse && x.reponse.conforme === false ? "Signé avec réserve" : x.etat)}</span>`;
  const telecharger = (nom, type, data) => { const a = document.createElement("a"); a.href = "data:" + type + ";base64," + data; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); };

  // onglet « Documents » du portail, côté entreprise
  P.pclDocuments = async (zone) => {
    const D = d(); const L = (await PO.rpc("nexa_portail_docs", { p_dossier: D.id, p_depuis: null })) || []; const et = PO._etat;
    const nom = email => { const c = Object.values(D.tiers || {}).find(t => t && String(t.email || "").toLowerCase() === email); return c ? c.nom : email; };
    zone.innerHTML = `<p class="banner info">Les documents partent tout seuls chez le client invité dès qu'ils sont prêts : proforma, bon de livraison validé, facture ${EMECEF && EMECEF.actif(D) ? "normalisée" : "validée"}, avoir, reçu de paiement et relevé de compte. ${et.le ? "Dernier envoi : " + new Date(et.le).toLocaleString("fr-FR") + " (" + et.envoyes + " document(s))." : ""}</p>${et.erreur ? `<p class="banner err">Dernier envoi impossible : ${U.esc(et.erreur)}</p>` : ""}
      <div class="tbtns left">${U.btn("Ouvrir", "pri", "voir")}${U.btn("Envoyer maintenant", "sec", "env")}</div><div id="tdoc"></div>`;
    const rows = L.map(x => ({ ...x, client: nom(x.email), de: x.auteur === "client" ? "Client" : "Vous", rep: x.auteur === "client" ? ((x.reponse || {}).note || "") : x.reponse && x.reponse.le ? (x.reponse.nom || "") + (x.reponse.commentaire ? " · " + x.reponse.commentaire : "") : "" }));
    const T = U.table(zone.querySelector("#tdoc"), { titre: "documents du portail", searchPh: "Rechercher un document (n°, client, type)…", rows, sort: 0, dir: -1, onOpen: id => A.action(() => voir(rows.find(r => r.id === id))),
      chips: [{ t: "Tous" }, { t: "Reçus des clients", f: r => r.auteur === "client" }, { t: "À signer ou accepter", f: r => ["À signer", "À accepter"].includes(r.etat) }, { t: "Avec réserve ou refus", f: r => r.etat === "Refusée" || (r.reponse && r.reponse.conforme === false) }],
      cols: [{ k: "maj_le", t: "Mis à jour", f: r => new Date(r.maj_le).toLocaleString("fr-FR") }, { k: "client", t: "Client" }, { k: "de", t: "De" }, { k: "type", t: "Document" }, { k: "num", t: "N°", mono: 1 }, { k: "montant", t: "Montant", al: "r", f: r => r.montant == null ? "" : U.m(r.montant) }, { k: "rep", t: "Réponse du client" }, { k: "etat", t: "État", al: "c", f: r => PO.pillDoc(r) }] });
    const voir = async r => { if (!r) throw new Error("Sélectionnez un document.");
      const f = await PO.rpc("nexa_portail_doc_fichier", { p_dossier: D.id, p_id: r.id });
      if (r.auteur === "client") { if (!f.fichier || !f.fichier.data) throw new Error("Fichier vide."); return telecharger(f.fichier.nom || "document", f.fichier.type, f.fichier.data); }
      const rp = r.reponse || {};
      await U.modal({ title: r.type + " " + r.num + " · " + r.client, w: 860, btns: [["Fermer", "sec", "cancel"]],
        html: `${rp.le ? `<p class="banner ${rp.conforme === false || r.etat === "Refusée" ? "warn" : "ok"}">${r.type === "Proforma" ? (r.etat === "Acceptée" ? "Acceptée" : "Refusée") : rp.conforme ? "Reçu conforme" : "Reçu avec réserve"} le ${new Date(rp.le).toLocaleString("fr-FR")}${rp.nom ? " par " + U.esc(rp.nom) : ""}${rp.commentaire ? " · « " + U.esc(rp.commentaire) + " »" : ""}</p>${rp.signature && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(rp.signature) ? `<p>Signature du client :</p><img alt="Signature du client" src="${rp.signature}" style="max-width:320px;border:1px solid #ddd;border-radius:6px;background:#fff">` : ""}` : ""}
          <iframe sandbox="" title="${U.esc(r.type)}" style="width:100%;height:60vh;border:1px solid #ddd;border-radius:6px;background:#fff" srcdoc="${U.esc(f.html || "")}"></iframe>` }); };
    zone.querySelector("[data-act=voir]").onclick = () => A.action(() => voir(rows.find(r => r.id === T.one())));
    zone.querySelector("[data-act=env]").onclick = () => A.action(async () => { const r = await PO.synchroDocs({ force: 1 }); U.toast(r.envoyes + " document(s) envoyé(s) ou mis à jour sur le portail."); A.route(); });
  };
})();

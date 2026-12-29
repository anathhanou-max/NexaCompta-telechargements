/* NexaCompta — Ventes › Portail clients (côté entreprise).
   Les clients invités commandent en ligne (portail.html) ; ici l'entreprise accepte ou refuse, crée la commande client dans NexaCompta,
   suit la préparation et la livraison, envoie les documents (bon de livraison, facture), répond aux messages et voit les réceptions confirmées.
   Les échanges passent par les fonctions nexa_portail_* du compte en ligne ; le portail ne lit jamais la comptabilité. */
(function () {
  const S = window.STORE, E = window.ENGINE, U = window.UI, A = window.APP, P = window.PAGES, CM = window.COMMERCE;
  const d = () => S.cur;
  const PO = window.PORTAIL = {};
  // transport : le compte en ligne, ou un transport de test (window.PORTAIL_SIMU)
  PO.rpc = (fn, args) => window.PORTAIL_SIMU ? window.PORTAIL_SIMU(fn, args) : SYNC.portail(fn, args);
  PO.disponible = () => !!window.PORTAIL_SIMU || !!(window.SYNC && SYNC.cloud && SYNC.cloud() && SYNC.connecte && SYNC.connecte() && SYNC.partageActif && SYNC.partageActif((S.app.dossiers || {})[d().id]));
  PO.adresse = () => "https://nexacompta.app/portail"; // page publiée avec le logiciel (dossier app du site), lien court du site
  PO.ETAPES = ["Envoyée", "Acceptée", "En préparation", "Expédiée", "Livrée", "Réceptionnée"];
  PO.SUITE = { "Envoyée": ["Acceptée", "Refusée"], "Acceptée": ["En préparation", "Expédiée", "Prête à retirer", "Annulée"], "En préparation": ["Expédiée", "Prête à retirer", "Annulée"], "Expédiée": ["Livrée"], "Prête à retirer": ["Livrée"] };

  // catalogue publié : articles choisis, prix de vente HT du tarif général (jamais de coût), TVA de l'article
  PO.catalogue = (ids, D = d()) => ids.map(id => D.articles[id]).filter(a => a && !a._del).map(a => { const p = CM ? CM.prix(a.id, {}, D) : { pu: E.num(a.prix) };
    return { id: a.id, code: a.code || "", des: a.des, unite: a.unite || "", prix: E.round(E.num(p.pu), 2), tva: a.tva === "" || a.tva == null ? E.tvaDefaut(D) : E.num(a.tva), dispo: true }; });
  PO.publier = ids => { const L = PO.catalogue(ids); if (!L.length) throw new Error("Choisissez au moins un article."); return PO.rpc("nexa_portail_publier", { p_dossier: d().id, p_articles: L }).then(r => { S.setMeta({ portail: { ...(d().portail || {}), publies: ids, publieLe: Date.now() } }); return r; }); };
  PO.inviter = (tiers, email) => { const t = d().tiers[tiers]; if (!t) throw new Error("Choisissez le client."); return PO.rpc("nexa_portail_inviter", { p_dossier: d().id, p_tiers: tiers, p_email: email, p_nom: t.nom }); };
  PO.commandes = () => PO.rpc("nexa_portail_commandes", { p_dossier: d().id, p_depuis: null });
  // accepter : la commande devient une commande client NexaCompta (réserve le stock), aux prix du catalogue reçus
  PO.accepter = async (c) => { const D = d(); if (!D.tiers[c.tiers_id]) throw new Error("Le client " + c.tiers_id + " n'existe plus dans le dossier.");
    const lignes = c.lignes.map(l => { const a = D.articles[l.id]; if (!a) throw new Error("Article « " + l.des + " » introuvable dans le dossier."); return { ...CM.ligne(a.id, { qte: l.qte, client: c.tiers_id }), pu: E.num(l.pu) }; });
    // 3.35 : frais de livraison calculés par le serveur à la commande → ligne de frais de la commande client (7071)
    for (const fr of (c.frais || [])) if (E.num(fr.montant) > 0) lignes.push(E.ligneFrais(D, "V", { type: "livraison", montant: fr.montant, tva: fr.tva, des: fr.des }));
    const cc = CM.creer("CC", { tiers: c.tiers_id, objet: "Commande en ligne n° " + c.numero + (c.commentaire ? " · " + c.commentaire : ""), lignes, portail: c.id });
    try { CM.valider(cc.id); await PO.rpc("nexa_portail_maj", { p_dossier: D.id, p_id: c.id, p_statut: "Acceptée", p_ref: cc.num }); }
    catch (e) { CM.annuler(cc.id, "Acceptation en ligne impossible : " + e.message); throw e; }
    return cc; };
  PO.maj = (c, statut, o = {}) => PO.rpc("nexa_portail_maj", { p_dossier: d().id, p_id: c.id, p_statut: statut, p_ref: null, p_motif: o.motif || null, p_documents: o.documents || null, p_livraison: o.livraison || null });
  // documents envoyés au client : bons de livraison et factures rattachés à la commande, en HTML autonome (affiché sans script chez le client)
  const capture = fn => { const f0 = U.imprimer; let out = null; U.imprimer = (t, h) => { out = { t, h }; }; try { fn(); } finally { U.imprimer = f0; } return out; };
  const page = (D, x) => `<!doctype html><meta charset="utf-8"><style>body{font:13px system-ui,Arial;margin:24px;color:#111}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border-bottom:1px solid #ddd;padding:5px;text-align:left}.r{text-align:right}.grid2{display:flex;gap:16px}.box{flex:1;border:1px solid #ddd;padding:8px;border-radius:6px}</style><h2>${U.esc(D.nom || "")}</h2><h3>${U.esc(x.t)}</h3>${x.h}`;
  PO.documents = (c, D = d()) => { const cc = CM.docs("CC").find(x => x.portail === c.id); if (!cc) return []; const out = [];
    CM.docs("BL").filter(b => b.source && b.source.id === cc.id && b.statut === "Validée").forEach(b => { const x = capture(() => P.cmImprimer ? P.cmImprimer(b) : null); if (x) out.push({ type: "Bon de livraison", num: b.num, date: b.date, html: page(D, x) }); });
    CM.facturesDe(cc).filter(f => window.EMECEF && EMECEF.actif(D) ? !!(f.mecef && f.mecef.code) : f.statut === "Comptabilisée") /* e-MECeF actif : seule la facture normalisée part chez le client */.forEach(f => { const x = capture(() => P.facImprimer(f)); if (x) out.push({ type: f.nature === "AV" ? "Avoir" : "Facture", num: f.num, date: f.date, montant: E.facTotaux(D, f).net, html: page(D, x) }); });
    return out; };
  PO.etatInterne = c => { const cc = CM.docs("CC").find(x => x.portail === c.id); return cc ? { cc, etat: CM.etatCommande(cc) } : null; };

  const pillEtat = s => `<span class="pill ${["Refusée", "Annulée"].includes(s) ? "err" : s === "Réceptionnée" ? "ok" : s === "Envoyée" ? "warn" : ""}">${U.esc(s)}</span>`;
  P.pcl = { async render(host) { const D = d(); const tab = P._pclTab || 0; const resp = CM.responsable();
    host.innerHTML = A.entete("Portail clients", "Vos clients commandent en ligne, suivent leurs commandes, reçoivent leurs documents et confirment la réception", "") +
      `<div class="tabs">${["Commandes en ligne", "Clients invités", "Catalogue publié", "Documents"].map((t, i) => `<button class="${i === tab ? "on" : ""}" data-tab="${i}">${t}</button>`).join("")}</div><div id="pcl"><p class="mut">Chargement…</p></div>`;
    host.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { P._pclTab = +b.dataset.tab; A.route(); });
    const zone = host.querySelector("#pcl");
    if (!PO.disponible()) { zone.innerHTML = `<p class="banner info">Le portail utilise votre compte en ligne : connectez-vous (Paramètres › Synchronisation) et partagez ce dossier en ligne. Les clients se connectent ensuite à <b>${U.esc(PO.adresse())}</b> avec l'adresse e-mail que vous avez invitée.</p>`; return; }
    try {
      if (tab === 0) { const L = await PO.commandes(); const nouv = L.filter(c => c.statut === "Envoyée").length;
        zone.innerHTML = `${nouv ? `<p class="banner warn">${nouv} commande(s) en ligne attendent votre réponse.</p>` : ""}<div class="tbtns left">${U.btn("Ouvrir", "pri", "voir")}${U.btn("Actualiser", "sec", "maj")}</div><div id="tb"></div>`;
        const rows = L.map(c => ({ ...c, client: (D.tiers[c.tiers_id] || {}).nom || c.email, n: c.lignes.length, cc: c.ref_interne, msg: (c.messages || []).filter(m => m.auteur === "client").length, recu: c.reception && c.reception.le ? (c.reception.conforme ? "conforme" : "avec réserve") : "" }));
        const T = U.table(zone.querySelector("#tb"), { titre: "commandes en ligne", rows, sort: 0, dir: -1, onOpen: id => A.action(() => fiche(L.find(c => c.id === id))),
          chips: [{ t: "Toutes" }, { t: "À traiter", f: r => r.statut === "Envoyée" }, { t: "En cours", f: r => ["Acceptée", "En préparation", "Expédiée", "Prête à retirer", "Livrée"].includes(r.statut) }, { t: "Réceptionnées", f: r => r.statut === "Réceptionnée" }],
          cols: [{ k: "numero", t: "N°", mono: 1 }, { k: "cree_le", t: "Reçue le", f: r => new Date(r.cree_le).toLocaleString("fr-FR") }, { k: "client", t: "Client" }, { k: "n", t: "Lignes", al: "r" }, { k: "total_ttc", t: "Total TTC", al: "r", f: r => U.m(r.total_ttc) }, { k: "cc", t: "Commande interne", mono: 1 }, { k: "msg", t: "Messages", al: "r" }, { k: "recu", t: "Réception" }, { k: "statut", t: "État", al: "c", f: r => pillEtat(r.statut) }] });
        zone.querySelector(".tbtns").onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (a === "maj") return A.route(); if (a === "voir") { const id = T.one(); if (!id) throw new Error("Sélectionnez une commande."); return fiche(L.find(c => c.id === id)); } });
      } else if (tab === 3) { await P.pclDocuments(zone);
      } else if (tab === 1) { const L = await PO.rpc("nexa_portail_clients", { p_dossier: D.id });
        zone.innerHTML = `<p class="mut">Un client invité se connecte à <b>${U.esc(PO.adresse())}</b> avec son adresse e-mail (un code lui est envoyé). Il ne voit que le catalogue publié et ses propres commandes, jamais la comptabilité.</p><div class="tbtns left">${resp ? U.btn("+ Inviter un client", "pri", "inv") + U.btn("Retirer l'accès", "dan", "ret") : ""}</div><div id="tb"></div>`;
        const T = U.table(zone.querySelector("#tb"), { titre: "clients du portail", rows: L.map(x => ({ ...x, id: x.email })), cols: [{ k: "nom", t: "Client" }, { k: "email", t: "E-mail" }, { k: "cree_le", t: "Invité le", f: r => U.d(String(r.cree_le).slice(0, 10)) }, { k: "actif", t: "Accès", al: "c", f: r => r.actif ? U.pill("Actif") : U.pill("Retiré") }] });
        zone.querySelector(".tbtns").onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act;
          if (a === "inv") { const v = await U.modal({ title: "Inviter un client au portail", w: 520, fields: [{ k: "tiers", l: "Client", t: "sel", o: S.vals("tiers").filter(t => /Client/.test(t.type)).sort((x, y) => x.nom.localeCompare(y.nom)).map(t => ({ v: t.id, t: t.nom })), w: "full" }, { k: "email", l: "Son adresse e-mail", v: "", w: "full", req: 1 }], ok: "Inviter" });
            if (!v) return; const t = D.tiers[v.tiers]; const em = v.email || (t && t.email) || ""; await PO.inviter(v.tiers, em); U.toast("Accès ouvert : le client se connecte à " + PO.adresse() + " avec " + em + ".");
            // l'invitation part de la messagerie de l'entreprise : lien du portail et marche à suivre
            location.href = "mailto:" + encodeURIComponent(em) + "?subject=" + encodeURIComponent("Vos commandes en ligne chez " + (D.nom || "")) + "&body=" + encodeURIComponent("Bonjour,\n\nVous pouvez désormais passer vos commandes en ligne et suivre leur livraison.\n\n1. Ouvrez " + PO.adresse() + "\n2. Saisissez cette adresse e-mail : " + em + "\n3. Entrez le code reçu par e-mail.\n\nVous y trouverez notre catalogue, vos commandes, vos bons de livraison et vos factures.\n\nCordialement,\n" + (D.nom || ""));
            return A.route(); }
          if (a === "ret") { const id = T.one(); if (!id) throw new Error("Sélectionnez un client."); if (!(await U.confirm("Retirer l'accès de " + id + " au portail ? Ses commandes restent visibles ici.", "Retirer", true))) return; await PO.rpc("nexa_portail_retirer", { p_dossier: D.id, p_email: id }); return A.route(); } });
      } else { const liv = (await PO.rpc("nexa_portail_reglages", { p_dossier: D.id }).catch(() => null)) || {}; const pub = new Set((D.portail || {}).publies || []); const arts = S.vals("articles").filter(a => !a._del).sort((a, b) => (a.des || "").localeCompare(b.des || ""));
        zone.innerHTML = `<p class="mut">Cochez les articles que vos clients peuvent commander. Le prix publié est votre prix de vente HT (tarif général) ; le stock et les coûts ne sont jamais publiés.${(D.portail || {}).publieLe ? " Dernière publication : " + new Date(D.portail.publieLe).toLocaleString("fr-FR") + "." : ""}</p>
          <div class="card"><table class="t"><thead><tr><th style="width:30px"></th><th>Article</th><th>Unité</th><th class="r">Prix HT publié</th><th class="r">TVA</th></tr></thead><tbody>${PO.catalogue(arts.map(a => a.id)).map(a => `<tr><td><input type="checkbox" data-id="${U.esc(a.id)}" ${pub.has(a.id) ? "checked" : ""} ${resp ? "" : "disabled"}></td><td>${U.esc(a.des)} <span class="mut sm">${U.esc(a.code)}</span></td><td>${U.esc(a.unite)}</td><td class="r">${U.m(a.prix)}</td><td class="r">${a.tva} %</td></tr>`).join("")}</tbody></table></div>
          ${resp ? `<div class="tbtns left" style="margin-top:10px">${U.btn("Publier le catalogue", "pri", "pub")}</div>` : ""}
          <div class="card" style="margin-top:14px"><div class="ch">Livraison et retrait</div><p class="mut sm">Le client choisit « Livraison » ou « Retrait en magasin » en commandant. Les frais sont calculés par le serveur et deviennent une ligne « frais » (compte 7071) de la commande client.</p>
            <div class="fg"><div class="f full"><label class="chk"><input type="checkbox" name="lv_actif" ${liv.actif ? "checked" : ""} ${resp ? "" : "disabled"}> Facturer des frais de livraison</label></div>
            <div class="f half"><label>Libellé</label><input name="lv_libelle" value="${U.esc(liv.libelle || "Frais de livraison")}" ${resp ? "" : "disabled"}></div><div class="f q"><label>Montant HT</label><input name="lv_montant" inputmode="decimal" value="${U.esc(liv.montant || "")}" ${resp ? "" : "disabled"}></div><div class="f q"><label>TVA (%)</label><input name="lv_tva" inputmode="decimal" value="${U.esc(liv.tva ?? E.tvaDefaut(D))}" ${resp ? "" : "disabled"}></div>
            <div class="f half"><label>Livraison offerte à partir de (TTC des articles, 0 = jamais)</label><input name="lv_gratuit" inputmode="decimal" value="${U.esc(liv.gratuitDes || "")}" ${resp ? "" : "disabled"}></div><div class="f half"><label class="chk" style="margin-top:22px"><input type="checkbox" name="lv_retrait" ${liv.retrait !== false ? "checked" : ""} ${resp ? "" : "disabled"}> Proposer le retrait en magasin (sans frais)</label></div></div>
            ${resp ? `<div class="tbtns left">${U.btn("Enregistrer les conditions de livraison", "sec", "liv")}</div>` : ""}</div>`;
        const bl = zone.querySelector("[data-act=liv]"); if (bl) bl.onclick = () => A.action(async () => { const q = n => zone.querySelector(`[name=${n}]`);
          const r = await PO.rpc("nexa_portail_reglages_publier", { p_dossier: D.id, p_livraison: { actif: q("lv_actif").checked, libelle: q("lv_libelle").value, montant: E.num(q("lv_montant").value), tva: E.num(q("lv_tva").value), gratuitDes: E.num(q("lv_gratuit").value), retrait: q("lv_retrait").checked } });
          U.toast(r.livraison.actif ? "Livraison : " + U.m(r.livraison.montant) + " HT" + (r.livraison.gratuitDes ? ", offerte dès " + U.m(r.livraison.gratuitDes) : "") + "." : "Livraison sans frais."); A.route(); });
        const b = zone.querySelector("[data-act=pub]"); if (b) b.onclick = () => A.action(async () => { const ids = [...zone.querySelectorAll("[data-id]:checked")].map(x => x.dataset.id); const r = await PO.publier(ids); U.toast(r.articles + " article(s) publiés sur le portail."); A.route(); });
      }
    } catch (e) { zone.innerHTML = `<p class="banner err">${U.esc(e.message)}</p>`; }
  } };

  const fiche = async (c) => { const D = d(); const int = PO.etatInterne(c); const suite = PO.SUITE[c.statut] || [];
    const pub = (await PO.rpc("nexa_portail_docs", { p_dossier: D.id, p_depuis: null }).catch(() => [])).filter(x => x.commande === c.id || (int && x.ref === int.cc.num));
    const btns = [...(c.statut === "Envoyée" ? [["Accepter et créer la commande", "pri", "acc"], ["Refuser", "dan", "ref"]] : suite.filter(s => !["Acceptée", "Refusée"].includes(s)).map(s => [s === "Annulée" ? "Annuler" : "Passer à « " + s + " »", s === "Annulée" ? "dan" : "sec", "st:" + s])),
      ["Répondre", "sec", "msg"], ["Fermer", "sec", "cancel"]];
    const v = await U.modal({ title: "Commande en ligne n° " + c.numero, sub: ((D.tiers[c.tiers_id] || {}).nom || c.email) + " · " + c.email + " · " + c.statut + (c.ref_interne ? " · " + c.ref_interne + (int ? " (" + int.etat + ")" : "") : ""), w: 860, btns,
      html: `<div class="inv-etapes">${PO.ETAPES.map((e, i) => `<span class="${PO.ETAPES.indexOf(c.statut) > i ? "fait" : c.statut === e ? "on" : ""}">${e}</span>`).join("")}</div>
        <table class="t"><thead><tr><th>Article</th><th class="r">Qté</th><th class="r">Prix HT</th><th class="r">TVA</th><th class="r">Montant HT</th></tr></thead><tbody>${c.lignes.map(l => `<tr><td>${U.esc(l.des)}</td><td class="r">${E.fmt(l.qte, 2).replace(/,00$/, "")} ${U.esc(l.unite || "")}</td><td class="r">${U.m(l.pu)}</td><td class="r">${l.tva} %</td><td class="r">${U.m(l.qte * l.pu)}</td></tr>`).join("")}${(c.frais || []).map(x => `<tr><td>${U.esc(x.des)} <span class="mut sm">(frais)</span></td><td class="r">1</td><td class="r">${U.m(x.montant)}</td><td class="r">${x.tva} %</td><td class="r">${U.m(x.montant)}</td></tr>`).join("")}</tbody></table>${c.mode === "retrait" ? `<p class="mut">Le client vient retirer la commande en magasin.</p>` : ""}
        <p class="r"><b>Total TTC : ${U.m(c.total_ttc)}</b></p>${c.commentaire ? `<p class="box">Commentaire du client : ${U.esc(c.commentaire)}</p>` : ""}${c.adresse ? `<p>Adresse de livraison : ${U.esc(c.adresse)}</p>` : ""}${c.motif ? `<p class="banner warn">${U.esc(c.motif)}</p>` : ""}
        ${c.reception && c.reception.le ? `<p class="banner ${c.reception.conforme ? "ok" : "warn"}">Réception confirmée par le client le ${new Date(c.reception.le).toLocaleString("fr-FR")} : ${c.reception.conforme ? "conforme" : "avec réserve"}${c.reception.commentaire ? " · « " + U.esc(c.reception.commentaire) + " »" : ""}.</p>` : ""}
        <h4 style="margin:12px 0 4px">Documents sur le portail</h4>${pub.length ? `<p>${pub.map(x => U.esc(x.type + " " + x.num) + " · " + PO.pillDoc(x)).join("<br>")}</p>` : `<p class="mut">Les documents (proforma, bon de livraison, facture, reçu) partent tout seuls dès qu'ils sont prêts.</p>`}
        <h4 style="margin:12px 0 4px">Messages</h4>${(c.messages || []).map(m => `<p class="${m.auteur === "client" ? "box" : "mut"}"><b>${m.auteur === "client" ? "Client" : "Vous"}</b> · ${new Date(m.le).toLocaleString("fr-FR")}<br>${U.esc(m.texte)}</p>`).join("") || `<p class="mut">Aucun message.</p>`}` ,
      onAction: async (a, md, close) => { await A.action(async () => {
        if (a === "acc") { const cc = await PO.accepter(c); PO.synchroDocs({ force: 1 }).catch(() => {}); U.toast("Commande " + cc.num + " créée et acceptée : le client la voit acceptée."); close(); return A.route(); }
        if (a === "ref") { const m = await U.modal({ title: "Refuser la commande n° " + c.numero, w: 460, fields: [{ k: "motif", l: "Motif communiqué au client", req: 1, w: "full" }], ok: "Refuser" }); if (!m) return; await PO.maj(c, "Refusée", { motif: m.motif }); close(); return A.route(); }
        if (a.startsWith("st:")) { const s = a.slice(3); let o = {};
          if (s === "Annulée") { const m = await U.modal({ title: "Annuler la commande n° " + c.numero, w: 460, fields: [{ k: "motif", l: "Motif communiqué au client", req: 1, w: "full" }], ok: "Annuler la commande" }); if (!m) return; o.motif = m.motif; if (int && int.cc.statut !== "Annulée") CM.annuler(int.cc.id, "Annulée sur le portail : " + m.motif); }
          if (s === "Expédiée" || s === "Prête à retirer") { const m = await U.modal({ title: s === "Expédiée" ? "Expédition" : "Prête à retirer", w: 520, fields: [{ k: "date", l: "Date", t: "date", v: E.today(), w: "q" }, { k: "transporteur", l: s === "Expédiée" ? "Transporteur / livreur" : "Lieu de retrait", w: "half" }, { k: "suivi", l: "N° de suivi ou contact", w: "full" }], ok: "Enregistrer" }); if (!m) return; o.livraison = { mode: s === "Expédiée" ? "livraison" : "retrait", ...m }; }
          await PO.maj(c, s, o); PO.synchroDocs({ force: 1 }).catch(() => {}); U.toast("Commande en ligne n° " + c.numero + " : « " + s + " »."); close(); return A.route(); }
        if (a === "msg") { const m = await U.modal({ title: "Répondre au client", w: 520, fields: [{ k: "t", l: "Message", t: "area", req: 1, w: "full" }], ok: "Envoyer" }); if (!m) return; await PO.rpc("nexa_portail_repondre", { p_dossier: D.id, p_id: c.id, p_texte: m.t }); close(); return A.route(); }
      }); } });
    return v; };
})();

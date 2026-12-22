/* NexaCompta — envoi des documents (factures, relances, reçus) par WhatsApp ou e-mail, avec le PDF joint.
   Téléphone (Android, navigateur mobile) : le PDF est proposé directement au partage (WhatsApp, Gmail, Outlook…).
   Ordinateur : le PDF est enregistré puis WhatsApp (web ou application) ou la messagerie s'ouvre avec le message prêt ;
   il reste à joindre le fichier (les liens mailto: et wa.me ne permettent pas de joindre un fichier). */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI;
  const IND = { DJ: "253", BJ: "229", TG: "228", CI: "225", SN: "221", BF: "226", ML: "223", NE: "227", GN: "224", GW: "245", CM: "237", GA: "241", CG: "242", CD: "243", TD: "235", CF: "236", GQ: "240", KM: "269", MG: "261", MA: "212", TN: "216", DZ: "213", FR: "33", BE: "32", CH: "41", CA: "1", US: "1", NG: "234", GH: "233", RW: "250", MU: "230" };
  // ---------- montant en lettres (français) ----------
  const U19 = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
  const DIZ = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
  const moinsDeCent = (n, fin = true) => { if (n < 20) return U19[n]; const d = Math.floor(n / 10), u = n % 10;
    if (d === 7 || d === 9) { const r = n - (d === 7 ? 60 : 80); return DIZ[d] + (r === 11 && d === 7 ? " et onze" : "-" + U19[r]); }
    if (u === 0) return DIZ[d] + (d === 8 && fin ? "s" : ""); if (u === 1 && d < 8) return DIZ[d] + " et un"; return DIZ[d] + "-" + U19[u]; };
  const moinsDeMille = (n, fin) => { const c = Math.floor(n / 100), r = n % 100; let s = ""; if (c) s = (c > 1 ? U19[c] + " cent" + (r === 0 && fin ? "s" : "") : "cent"); if (r) s += (s ? " " : "") + moinsDeCent(r, fin); return s; };
  const enLettres = (x) => {
    let n = Math.floor(Math.abs(x)); if (n === 0) return "zéro"; const parts = [];
    for (const [v, sg, pl] of [[1e9, "milliard", "milliards"], [1e6, "million", "millions"], [1000, "mille", "mille"]]) { const q = Math.floor(n / v); n %= v; if (!q) continue; parts.push(v === 1000 ? (q === 1 ? "mille" : moinsDeMille(q, false) + " mille") : moinsDeMille(q, true) + " " + (q > 1 ? pl : sg)); }
    if (n) parts.push(moinsDeMille(n, true)); return parts.join(" ");
  };
  const NOMS_DEV = { DJF: ["franc Djibouti", "francs Djibouti"], XOF: ["franc CFA", "francs CFA"], XAF: ["franc CFA", "francs CFA"], EUR: ["euro", "euros", "centime", "centimes"], USD: ["dollar", "dollars", "cent", "cents"], GNF: ["franc guinéen", "francs guinéens"], MAD: ["dirham", "dirhams", "centime", "centimes"], CDF: ["franc congolais", "francs congolais"], MGA: ["ariary", "ariary"], KMF: ["franc comorien", "francs comoriens"], CAD: ["dollar canadien", "dollars canadiens", "cent", "cents"], CHF: ["franc suisse", "francs suisses", "centime", "centimes"], GBP: ["livre sterling", "livres sterling", "penny", "pence"] };
  const montantEnLettres = (x, dev) => { const N = NOMS_DEV[dev] || [dev, dev, "centième", "centièmes"]; const ent = Math.floor(Math.abs(x) + 1e-9), cts = Math.round((Math.abs(x) - ent) * 100); let s = enLettres(ent) + ((/(illion|illiard)s?$/.test(enLettres(ent))) ? " de " : " ") + (ent > 1 ? N[1] : N[0]); if (cts && N[2]) s += " et " + enLettres(cts) + " " + (cts > 1 ? N[3] : N[2]); return s; };
  E.enLettres = enLettres; E.montantEnLettres = montantEnLettres;

  const N = window.ENVOI = {
    indicatif: pays => IND[pays] || "",
    // numéro international pour WhatsApp (chiffres seulement, sans +)
    numeroWA: (tel, pays) => { let t = String(tel || "").trim(); if (!t) return ""; const plus = t.startsWith("+") || t.startsWith("00"); t = t.replace(/\D/g, ""); if (t.startsWith("00")) t = t.slice(2); if (plus) return t; const ind = IND[pays] || ""; if (ind && t.startsWith(ind) && t.length > 9) return t; if (pays === "FR" && t.startsWith("0")) t = t.slice(1); return ind + t; },
    mobile: () => (window.NATIF && NATIF.estNatif()) || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent),
    // remplace {jeton} dans un modèle
    remplir: (m, v) => String(m || "").replace(/\{(\w+)\}/g, (_, k) => v[k] != null ? v[k] : ""),
    MODELES: {
      facture: { sujet: "{doc} {num} – {societe}", texte: "Bonjour {nom},\n\nVeuillez trouver ci-joint notre {docm} {num} du {date} d'un montant de {montant}{echeanceTxt}.\n\n{paiement}Cordialement,\n{societe}{telSoc}" },
      relance: { sujet: "Relance – facture {num} – {societe}", texte: "Bonjour {nom},\n\nSauf erreur de notre part, la facture {num} du {date} d'un montant de {montant} reste impayée (solde dû : {reste}, échéance du {echeance}).\n\nMerci de bien vouloir procéder au règlement ou de nous indiquer la date prévue. Si le paiement a déjà été effectué, merci de ne pas tenir compte de ce message.\n\n{paiement}Cordialement,\n{societe}{telSoc}" },
      recu: { sujet: "Reçu de paiement {num} – {societe}", texte: "Bonjour {nom},\n\nNous accusons réception de votre paiement de {montant} du {date}{factureTxt}. Merci !\n\nVous trouverez le reçu ci-joint.\n\nCordialement,\n{societe}{telSoc}" },
    },
    // ---------- PDF ----------
    entete: D => ({ societe: D.nom || "", societeLignes: [D.adresse, [D.ifu ? U.paysInfo(D.pays)[5] + " " + D.ifu : "", D.rccm ? "RCCM " + D.rccm : ""].filter(Boolean).join(" · "), [D.tel ? "Tél. " + D.tel : "", D.email || ""].filter(Boolean).join(" · ")], pied: [D.nom, D.adresse, D.ifu ? U.paysInfo(D.pays)[5] + " " + D.ifu : ""].filter(Boolean).join(" · ") + " · généré par NexaCompta", filigrane: window.LICENCE && !LICENCE.estActive() ? "ESSAI" : "" }),
    facPDF: (f) => {
      const D = S.cur; const t = E.facTotaux(D, f); const ti = D.tiers[f.tiers] || {}; const enDev = E.facEnDevise(D, f); const dec = E.facDec(D, f); const dev = enDev ? f.devise : D.devise; const m = x => E.fmt(x, dec);
      const nat = { FAC: "FACTURE", AV: "AVOIR", DV: "DEVIS" }[f.nature || "FAC"] + (f.type === "A" ? " FOURNISSEUR" : "");
      const tot = [["Total HT", m(t.ht)], ...t.vent.filter(v => v.montant).map(v => ["TVA " + v.taux + " %", m(v.montant)]), ...(t.aib ? [["AIB " + Math.abs(E.num(f.aib)) + " %" + (t.aib < 0 ? " (retenu)" : ""), m(t.aib)]] : []), ["Net à payer", m(t.net) + " " + dev, 1]];
      if (enDev) tot.push(["Contre-valeur", U.m(E.facLocal(D, f).net) + " " + D.devise]);
      return PDF.document({ ...N.entete(D), titre: nat, infos: [["N°", f.num || "(brouillon)"], ["Date", E.fdate(f.date)], [f.nature === "DV" ? "Valable jusqu'au" : "Échéance", E.fdate(f.echeance)]],
        tiers: { titre: f.type === "V" ? "CLIENT" : "FOURNISSEUR", lignes: [ti.nom || f.tiers, ti.adresse, ti.nif ? U.paysInfo(D.pays)[5] + " " + ti.nif : "", ti.tel] }, objet: f.objet ? "Objet : " + f.objet : "",
        colonnes: [{ t: "Désignation", l: 0.46 }, { t: "Qté", l: 0.08, d: 1 }, { t: "Prix unit. HT", l: 0.15, d: 1 }, { t: "Rem.", l: 0.07, d: 1 }, { t: "TVA", l: 0.07, d: 1 }, { t: "Montant HT", l: 0.17, d: 1 }],
        securite: window.EMECEF && EMECEF.securitePDF ? EMECEF.securitePDF(f) : null,
        lignes: f.lignes.map(l => [(l.des || "") + (window.EMECEF && EMECEF.normalisee(f) && !EMECEF.ligneTaxe(D, f, l) ? " (" + EMECEF.groupe(D, f, l) + ")" : ""), E.fmt(E.num(l.qte), 2).replace(/,00$/, ""), m(E.num(l.pu)), E.num(l.remise) ? E.num(l.remise) + " %" : "", (l.tva === "" || l.tva == null ? E.num(f.tvaDef) : E.num(l.tva)) + " %", m(E.ligneHT(l, dec))]),
        totaux: tot, mention: f.nature === "DV" ? "" : "Arrêté(e) le présent document à la somme de " + montantEnLettres(t.net, dev) + ".", notes: [f.notes, D.notesFacture].filter(Boolean).join("\n\n") });
    },
    regPDF: (r) => {
      const D = S.cur; const ti = D.tiers[r.tiers] || {}; const f = D.factures[r.facture]; const enc = r.sens === "Encaissement"; const enDev = E.facEnDevise(D, f);
      const mt = enDev ? E.fmt(E.regDev(D, r), E.decDevise(f.devise)) + " " + f.devise : U.m(r.montant) + " " + D.devise;
      return PDF.document({ ...N.entete(D), titre: enc ? "REÇU DE PAIEMENT" : "BON DE DÉCAISSEMENT", infos: [["N°", (D.pieces[r.piece] || {}).num || ""], ["Date", E.fdate(r.date)], ["Mode", r.mode || ""]],
        tiers: { titre: enc ? "REÇU DE" : "PAYÉ À", lignes: [ti.nom || r.tiers, ti.adresse, ti.tel] },
        colonnes: [{ t: "Libellé", l: 0.6 }, { t: "Référence", l: 0.2 }, { t: "Montant", l: 0.2, d: 1 }], lignes: [[r.lib || (f ? "Règlement " + f.num : "Paiement"), r.ref || (f ? f.num : ""), mt]],
        totaux: [["Total", mt, 1], ...(f ? [["Reste dû sur " + f.num, enDev ? E.fmt(E.facReste(D, f), E.decDevise(f.devise)) + " " + f.devise : U.m(E.facReste(D, f))]] : [])],
        mention: "Arrêté le présent reçu à la somme de " + montantEnLettres(enDev ? E.regDev(D, r) : E.num(r.montant), enDev ? f.devise : D.devise) + "." });
    },
    // ---------- partage ----------
    // renvoie un message pour l'utilisateur sur ce qui s'est passé
    partager: async ({ blob, nom, canal, tel, email, sujet, texte, pays }) => {
      const fichier = new File([blob], nom, { type: blob.type || "application/pdf" });
      const lienWA = "https://wa.me/" + N.numeroWA(tel, pays) + "?text=" + encodeURIComponent(texte);
      const lienMail = "mailto:" + encodeURIComponent(email || "") + "?subject=" + encodeURIComponent(sujet || "") + "&body=" + encodeURIComponent(texte);
      // application Android : fichier écrit dans Documents puis feuille de partage (WhatsApp, Gmail…)
      if (window.NATIF && NATIF.estNatif()) {
        const FS = Capacitor.Plugins.Filesystem, SH = Capacitor.Plugins.Share; const b64 = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = ko; r.readAsDataURL(blob); });
        const w = await FS.writeFile({ path: "NexaCompta/Envois/" + nom, data: b64, directory: "DOCUMENTS", recursive: true });
        if (canal === "email" || canal === "autre" || !tel) { await SH.share({ title: sujet || nom, text: texte, files: [w.uri], dialogTitle: canal === "email" ? "Choisissez votre messagerie" : "Envoyer " + nom }); return "partage"; }
        await SH.share({ title: nom, text: texte, files: [w.uri], dialogTitle: "Choisissez WhatsApp" }); return "partage";
      }
      // navigateur mobile : partage natif avec le fichier
      if (N.mobile() && navigator.canShare && navigator.canShare({ files: [fichier] })) { try { await navigator.share({ files: [fichier], title: sujet || nom, text: texte }); return "partage"; } catch (e) { if (e && e.name === "AbortError") return "annule"; } }
      if (canal === "autre" && navigator.canShare && navigator.canShare({ files: [fichier] })) { try { await navigator.share({ files: [fichier], title: sujet || nom, text: texte }); return "partage"; } catch (e) { if (e && e.name === "AbortError") return "annule"; } }
      // ordinateur : PDF enregistré, puis WhatsApp ou la messagerie s'ouvre avec le texte
      await U.enregistrerBlob(blob, nom);
      if (canal === "whatsapp") { if (window.NATIF) await NATIF.ouvrirExterne(lienWA); else window.open(lienWA, "_blank", "noopener"); return "whatsapp"; }
      if (canal === "email") { location.href = lienMail; return "email"; }
      return "telecharge";
    },
    // ---------- fenêtre d'envoi ----------
    // quoi : "facture" | "relance" | "recu" ; obj : facture ou règlement
    envoyer: async (quoi, obj) => {
      const D = S.cur; const f = quoi === "recu" ? D.factures[obj.facture] : obj; const ti = D.tiers[obj.tiers] || {};
      const enDev = E.facEnDevise(D, f); const dev = enDev ? f.devise : D.devise; const mfmt = x => E.fmt(x, enDev ? E.decDevise(f.devise) : E.dec(D)) + " " + dev;
      const t = f ? E.facTotaux(D, f) : null; const nature = f ? ({ FAC: "Facture", AV: "Avoir", DV: "Devis" }[f.nature || "FAC"]) : "";
      const v0 = { nom: ti.nom || "", societe: D.nom || "", telSoc: D.tel ? "\n" + D.tel : "", doc: nature, docm: nature.toLowerCase(), num: quoi === "recu" ? ((D.pieces[obj.piece] || {}).num || "") : f.num, date: E.fdate(obj.date),
        montant: quoi === "recu" ? (enDev ? E.fmt(E.regDev(D, obj), E.decDevise(f.devise)) + " " + f.devise : U.m(obj.montant) + " " + D.devise) : mfmt(t.net), reste: f ? mfmt(E.facReste(D, f)) : "", echeance: f ? E.fdate(f.echeance) : "",
        echeanceTxt: f && f.echeance && f.nature !== "DV" ? ", payable avant le " + E.fdate(f.echeance) : "", factureTxt: f ? " pour la facture " + f.num : "", paiement: D.notesFacture ? D.notesFacture.trim() + "\n\n" : "" };
      const M = N.MODELES[quoi]; const nom = (quoi === "recu" ? "Recu_" + v0.num : (quoi === "relance" ? "Facture_" : nature + "_") + f.num) .replace(/[^\w-]+/g, "_") + ".pdf";
      const canal0 = ti.tel && !ti.email ? "whatsapp" : ti.email && !ti.tel ? "email" : (S.app.dernierCanal || "whatsapp");
      const titre = { facture: "Envoyer " + nature.toLowerCase() + " " + f.num, relance: "Relancer " + (ti.nom || "") + " · " + f.num, recu: "Envoyer le reçu de paiement" }[quoi];
      const v = await U.modal({ title: titre, sub: "Le PDF est joint automatiquement" + (N.mobile() ? "" : " (sur ordinateur : il est enregistré, puis à joindre au message)"), w: 640,
        fields: [{ k: "canal", l: "Envoyer par", t: "sel", o: [{ v: "whatsapp", t: "WhatsApp" }, { v: "email", t: "E-mail" }, { v: "autre", t: "Autre (partager / enregistrer le PDF)" }], v: canal0, w: "half" },
          { k: "tel", l: "N° WhatsApp", v: ti.tel || "", w: "half", ph: "+229 01 …" }, { k: "email", l: "E-mail", v: ti.email || "", w: "half" }, { k: "sujet", l: "Objet de l'e-mail", v: N.remplir(M.sujet, v0), w: "half" },
          { k: "texte", l: "Message", t: "area", v: N.remplir(M.texte, v0), w: "full", rows: 9 }, ...(ti.id ? [{ k: "memo", l: "Enregistrer ce numéro / cet e-mail dans la fiche du tiers", t: "chk", v: true, w: "full" }] : [])],
        left: U.btn("Aperçu du PDF", "ghost", "apercu"),
        onOpen: md => { const maj = () => { const c = md.querySelector("[name=canal]").value; md.querySelector("[name=tel]").closest(".f").style.display = c === "whatsapp" ? "" : "none"; md.querySelector("[name=email]").closest(".f").style.display = c === "email" ? "" : "none"; md.querySelector("[name=sujet]").closest(".f").style.display = c === "email" ? "" : "none"; }; md.querySelector("[name=canal]").addEventListener("change", maj); maj(); },
        onAction: async (a) => { if (a === "apercu") { const b = quoi === "recu" ? N.regPDF(obj) : N.facPDF(f); await U.enregistrerBlob(b, nom); } },
        onSave: v => { if (v.canal === "whatsapp" && !N.mobile() && !String(v.tel).replace(/\D/g, "")) return "Indiquez le numéro WhatsApp du destinataire."; if (v.canal === "email" && !N.mobile() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v.email).trim())) return "Adresse e-mail invalide."; if (!String(v.texte).trim()) return "Le message est vide."; return true; }, ok: "Envoyer" });
      if (!v) return;
      if (v.memo && ti.id && ((v.tel && v.tel !== ti.tel) || (v.email && v.email !== ti.email))) S.put("tiers", { ...ti, tel: v.tel || ti.tel || "", email: v.email || ti.email || "" }, { silent: true });
      S.app.dernierCanal = v.canal; S.saveApp();
      const blob = quoi === "recu" ? N.regPDF(obj) : N.facPDF(f);
      const r = await N.partager({ blob, nom, canal: v.canal, tel: v.tel, email: v.email, sujet: v.sujet, texte: v.texte, pays: D.pays });
      if (r === "annule") return;
      // historique des envois sur le document (utile pour les relances)
      const col = quoi === "recu" ? "reglements" : "factures"; const cur = D[col][obj.id];
      if (cur) S.put(col, { ...cur, envois: (cur.envois || []).concat([{ le: new Date().toISOString(), quoi, canal: v.canal, dest: v.canal === "email" ? v.email : v.canal === "whatsapp" ? v.tel : "" }]) }, { silent: true });
      U.toast(r === "partage" ? "Document partagé." : r === "whatsapp" ? "PDF enregistré : WhatsApp s'ouvre avec le message, joignez-y le fichier " + nom + "." : r === "email" ? "PDF enregistré : votre messagerie s'ouvre avec le message, joignez-y le fichier " + nom + "." : "PDF enregistré : " + nom);
    },
  };
})();

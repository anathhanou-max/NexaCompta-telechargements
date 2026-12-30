/* NexaCompta — espace Clinique (centres de santé, cliniques, cabinets médicaux, laboratoires, hôpitaux).
   Patients, rendez-vous, consultations (constantes, diagnostic, ordonnance), examens de laboratoire et d'imagerie,
   hospitalisation et lits, pharmacie, caisse et tiers payant. Tout est relié à la comptabilité :
   · la facturation d'une visite crée la facture de la part du patient (comptes 706 par service, section analytique du service)
     et la part de l'assurance attend le bordereau du tiers payant ;
   · l'encaissement à la caisse passe l'écriture de trésorerie ; les produits délivrés sortent du stock.
   Secret médical : constantes, diagnostic, ordonnance et résultats ne s'affichent qu'au personnel soignant
   (Médecin, Infirmier, Laborantin pour les examens) et à la direction (Propriétaire, Administrateur). */
(function () {
  const S = window.STORE, E = window.ENGINE, U = window.UI, A = window.APP, P = window.PAGES, M = window.METIER;
  const D = () => S.cur;
  const ICO = "M12 4v16M4 12h16M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z";
  const soignant = () => M.roleDans("Médecin", "Infirmier");
  const labo = () => M.roleDans("Médecin", "Infirmier", "Laborantin");

  // ---------- référentiel ----------
  const TYPES = ["Consultation", "Urgence", "Hospitalisation", "Maternité", "Soins", "Laboratoire", "Imagerie", "Pharmacie"];
  const STATUTS = ["En attente", "En consultation", "Terminée", "Facturée"];
  const CAT = { acte: "Consultation ou acte", soin: "Soin infirmier", examen: "Examen de laboratoire", imagerie: "Imagerie", journee: "Journée d'hospitalisation", forfait: "Forfait (accouchement, chirurgie…)", divers: "Divers (ambulance, carnet…)" };
  // tarifs de départ : prix courants au Bénin (à adapter dans Tarifs) ; compte et service analytique de chaque acte
  const TARIFS = [
    ["CG", "Consultation de médecine générale", "acte", 5000, "70611", "CONS"], ["CS", "Consultation de spécialiste", "acte", 10000, "70611", "CONS"],
    ["CU", "Consultation d'urgence", "acte", 7500, "70611", "CONS"], ["CTRL", "Consultation de contrôle", "acte", 2500, "70611", "CONS"],
    ["CPN", "Consultation prénatale (CPN)", "acte", 3000, "70616", "MATER"], ["CARNET", "Carnet de santé", "divers", 500, "70611", "CONS"],
    ["INJ", "Injection", "soin", 1000, "70612", "CONS"], ["PANS", "Pansement simple", "soin", 2000, "70612", "CONS"], ["PERF", "Pose de perfusion", "soin", 3000, "70612", "HOSP"],
    ["SUT", "Suture (petite chirurgie)", "soin", 5000, "70612", "CONS"], ["OBS", "Mise en observation (moins de 24 h)", "soin", 5000, "70613", "HOSP"],
    ["NFS", "Numération formule sanguine (NFS)", "examen", 4000, "70614", "LABO"], ["GE", "Goutte épaisse (paludisme)", "examen", 1500, "70614", "LABO"],
    ["TDR", "Test de diagnostic rapide du paludisme", "examen", 1000, "70614", "LABO"], ["GLY", "Glycémie", "examen", 1500, "70614", "LABO"],
    ["WIDAL", "Sérodiagnostic de Widal", "examen", 3000, "70614", "LABO"], ["CRP", "Protéine C réactive (CRP)", "examen", 5000, "70614", "LABO"],
    ["CREA", "Créatininémie", "examen", 3000, "70614", "LABO"], ["TRANS", "Transaminases (ASAT, ALAT)", "examen", 6000, "70614", "LABO"],
    ["ECBU", "Examen cytobactériologique des urines (ECBU)", "examen", 6000, "70614", "LABO"], ["GSRH", "Groupe sanguin et rhésus", "examen", 2500, "70614", "LABO"],
    ["HIV", "Sérologie VIH", "examen", 3000, "70614", "LABO"], ["BHCG", "Test de grossesse (bêta HCG)", "examen", 2000, "70614", "LABO"], ["SELLES", "Examen parasitologique des selles", "examen", 2500, "70614", "LABO"],
    ["ECHABD", "Échographie abdominale", "imagerie", 15000, "70615", "IMAG"], ["ECHOBS", "Échographie obstétricale", "imagerie", 12000, "70615", "IMAG"],
    ["RXTHX", "Radiographie du thorax", "imagerie", 12000, "70615", "IMAG"], ["ECG", "Électrocardiogramme (ECG)", "imagerie", 8000, "70615", "IMAG"],
    ["JHC", "Journée d'hospitalisation, salle commune", "journee", 7500, "70613", "HOSP"], ["JHP", "Journée d'hospitalisation, chambre privée", "journee", 15000, "70613", "HOSP"],
    ["JHV", "Journée d'hospitalisation, chambre VIP", "journee", 25000, "70613", "HOSP"],
    ["ACCN", "Accouchement normal", "forfait", 50000, "70616", "MATER"], ["CESAR", "Césarienne", "forfait", 250000, "70616", "MATER"], ["AMB", "Transport en ambulance", "divers", 15000, "70617", "CONS"],
  ];
  const SERVICES = [["CONS", "Consultations"], ["LABO", "Laboratoire"], ["IMAG", "Imagerie"], ["HOSP", "Hospitalisation"], ["MATER", "Maternité"], ["PHAR", "Pharmacie"]];
  const preparer = () => {
    const d = D(); if (d.santePret || A.lectureSeule()) return;
    for (const [id, lib] of SERVICES) if (!d.sections[id] || d.sections[id]._del) S.put("sections", { id, lib, axe: "Services", actif: true }, { silent: true });
    if (!S.vals("tarifs").length) for (const [id, lib, cat, prix, compte, service] of TARIFS) S.put("tarifs", { id, lib, cat, prix, compte, service, actif: true }, { silent: true });
    M.tiers("PATIENTS", "Patients (part à leur charge)", { parent: "41111" });
    d.santePret = true;
  };
  const tarif = id => { const t = D().tarifs[id]; return t && !t._del ? t : null; };
  const tarifsOpts = cats => S.vals("tarifs").filter(t => t.actif !== false && (!cats || cats.includes(t.cat))).sort((a, b) => a.lib.localeCompare(b.lib, "fr")).map(t => ({ v: t.id, t: t.lib + " · " + U.m(t.prix) }));
  const patient = id => { const p = D().patients[id]; return p && !p._del ? p : null; };
  const nomPat = p => p ? (p.nom + " " + (p.prenoms || "")).trim() : "—";
  const praticiens = () => S.vals("praticiens").filter(x => x.actif !== false).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const nomPra = id => { const x = D().praticiens[id]; return x && !x._del ? x.nom : ""; };
  const assureurs = () => S.vals("tiers").filter(t => t.assurance && !t._del).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const visites = () => S.vals("visites");

  // ---------- calcul d'une visite ----------
  const nuits = h => { if (!h || !h.entree) return 0; const fin = h.sortie || E.today(); const n = Math.round((new Date(fin) - new Date(h.entree)) / 864e5); return Math.max(1, n); };
  // lignes facturables : actes et soins, examens demandés, journées d'hospitalisation, produits délivrés
  const lignesVisite = v => {
    const L = [];
    for (const a of v.actes || []) { const t = tarif(a.tarif); L.push({ des: a.lib || (t && t.lib) || "Acte", qte: E.num(a.qte) || 1, pu: E.num(a.pu), compte: (t && t.compte) || "706", section: (t && t.service) || v.service || "" }); }
    for (const x of v.examens || []) { if (x.annule) continue; const t = tarif(x.tarif); L.push({ des: x.lib || (t && t.lib) || "Examen", qte: 1, pu: E.num(x.pu), compte: (t && t.compte) || "70614", section: (t && t.service) || "LABO" }); }
    if (v.hosp && v.hosp.entree && v.hosp.lit) { const lit = D().lits[v.hosp.lit]; const t = tarif(lit && lit.tarif); if (t) L.push({ des: t.lib + " · lit " + v.hosp.lit + " · du " + U.d(v.hosp.entree) + (v.hosp.sortie ? " au " + U.d(v.hosp.sortie) : ""), qte: nuits(v.hosp), pu: E.num(t.prix), compte: t.compte, section: t.service || "HOSP" }); }
    for (const p of v.produits || []) { const a = D().articles[p.article]; L.push({ des: (a && a.des) || p.des || "Produit", qte: E.num(p.qte) || 1, pu: E.num(p.pu), article: a && !a._del ? a.id : "", compte: (a && a.cVente) || "70111", section: "PHAR" }); }
    return L;
  };
  const totalVisite = v => E.round(lignesVisite(v).reduce((s, l) => s + l.qte * l.pu, 0), 0);
  // répartition patient / assurance, ligne par ligne (même taux sur chaque ligne)
  const repartir = (v, taux) => { const k = Math.min(100, Math.max(0, E.num(taux))) / 100; return lignesVisite(v).map(l => { const tot = E.round(l.qte * l.pu, 0), ass = E.round(tot * k, 0); return { ...l, tot, ass, pat: tot - ass }; }); };

  // ================= ACCUEIL (encart du tableau de bord) =================
  const accueil = d => {
    preparer();
    const auj = E.today(), V = visites(); const duJour = V.filter(v => v.date === auj);
    const attente = duJour.filter(v => v.statut === "En attente" || v.statut === "En consultation").length;
    const hosp = V.filter(v => v.hosp && v.hosp.entree && !v.hosp.sortie).length; const nLits = S.vals("lits").filter(l => l.actif !== false).length;
    const rdv = S.vals("rdv").filter(r => r.date === auj && r.statut !== "Annulé").length;
    const factJour = S.vals("factures").filter(f => f.origine && f.origine.type === "visite" && f.date === auj);
    const caisse = S.vals("reglements").filter(r => r.sens === "Encaissement" && r.date === auj && factJour.some(f => f.id === r.facture)).reduce((s, r) => s + E.num(r.montant), 0);
    const aFact = V.filter(v => v.statut === "Terminée").length;
    const tp = V.filter(v => v.statut === "Facturée" && E.num(v.partAss) > 0 && !v.bordereau).reduce((s, v) => s + E.num(v.partAss), 0);
    return `<div class="card metier"><div class="ch">Clinique · aujourd'hui ${U.d(auj)}</div>
      ${M.kpis([["Patients reçus", duJour.length, attente + " en attente ou en consultation", "g"], ["Rendez-vous du jour", rdv, "à recevoir"], ["Hospitalisés", hosp, nLits ? nLits + " lits au total" : "aucun lit déclaré"], ["Encaissé aujourd'hui", U.m(caisse), "part des patients", "g"], ["À facturer", aFact, "visites terminées", aFact ? "o" : ""], ["Part des assurances", U.m(tp), "à mettre sur bordereau", tp ? "o" : ""]])}
      <div class="btl">${U.btn("+ Nouveau patient", "pri", "san:pat")}${U.btn("+ Nouvelle visite", "sec", "san:vis")}${U.btn("File d'attente", "sec", "san:file")}${U.btn("Rendez-vous", "sec", "san:rdv")}${U.btn("Hospitalisation", "sec", "san:hos")}${U.btn("Caisse", "sec", "san:cai")}</div></div>`;
  };
  const lier = host => host.addEventListener("click", e => { const b = e.target.closest("[data-act^='san:']"); if (!b) return; const a = b.dataset.act.slice(4);
    A.action(async () => { if (a === "pat") { const id = await patForm(); if (id) location.hash = "#/pat"; } else if (a === "vis") { await visNouvelle(); location.hash = "#/vis"; } else if (a === "file") location.hash = "#/vis"; else location.hash = "#/" + a; }); });

  // ================= PATIENTS =================
  const patForm = async (id) => {
    preparer(); const d = D(); const old = id ? d.patients[id] : null; const p = old || {};
    const ass = assureurs();
    let cree = null;
    await U.modal({ title: old ? "Patient " + old.num : "Nouveau patient", sub: "Identité, contacts, prise en charge" + (soignant() ? " et informations médicales" : ""), w: 900,
      fields: [{ k: "nom", l: "Nom", v: p.nom, req: 1, w: "q" }, { k: "prenoms", l: "Prénoms", v: p.prenoms, w: "q" }, { k: "sexe", l: "Sexe", t: "sel", o: ["", "F", "M"].map(x => ({ v: x, t: x === "F" ? "Féminin" : x === "M" ? "Masculin" : "—" })), v: p.sexe || "", w: "q" }, { k: "naissance", l: "Date de naissance", t: "date", v: p.naissance, w: "q" },
        { k: "tel", l: "Téléphone", v: p.tel, w: "q" }, { k: "adresse", l: "Adresse (quartier, ville)", v: p.adresse, w: "q" }, { k: "profession", l: "Profession", v: p.profession, w: "q" }, { k: "piece", l: "Pièce d'identité (n°)", v: p.piece, w: "q" },
        { k: "urgNom", l: "Personne à prévenir", v: p.urgNom, w: "half" }, { k: "urgTel", l: "Son téléphone", v: p.urgTel, w: "half" },
        { k: "assureur", l: "Assurance, mutuelle ou employeur", t: "sel", o: M.opts(ass.map(t => ({ v: t.id, t: t.nom })), "— Aucune (le patient paie tout) —"), v: p.assureur || "", w: "half", add: { label: "Créer", create: () => assForm(), options: () => M.opts(assureurs().map(t => ({ v: t.id, t: t.nom })), "— Aucune (le patient paie tout) —") } },
        { k: "matricule", l: "N° d'adhérent ou de prise en charge", v: p.matricule, w: "q" }, { k: "taux", l: "Part prise en charge (%)", t: "num", v: p.taux ?? "", w: "q", ph: "ex. 80" },
        ...(soignant() ? [{ k: "groupe", l: "Groupe sanguin", t: "sel", o: ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"], v: p.groupe || "", w: "q" }, { k: "allergies", l: "Allergies", v: p.allergies, w: "tq" },
          { k: "antecedents", l: "Antécédents (médicaux, chirurgicaux, familiaux)", t: "area", v: p.antecedents, w: "full" }] : []),
        { k: "notes", l: "Notes administratives", t: "area", v: p.notes, w: "full", rows: 2 }],
      onChange: (k, v, md) => { if (k === "assureur") { const t = d.tiers[v]; const tx = md.querySelector("[name=taux]"); if (t && t.taux != null && !E.num(tx.value)) tx.value = t.taux; if (!v) tx.value = ""; } },
      onSave: v => {
        if (v.naissance && v.naissance > E.today()) return "La date de naissance est dans le futur.";
        if (v.assureur && !(E.num(v.taux) > 0)) return "Indiquez la part prise en charge par l'assurance (en %).";
        const rec = { ...(old || {}), ...v, nom: v.nom.toUpperCase(), taux: v.assureur ? E.num(v.taux) : 0 };
        if (!old) { const dbl = S.vals("patients").find(x => x.nom === rec.nom && (x.prenoms || "") === (rec.prenoms || "") && (x.naissance || "") === (rec.naissance || "") && rec.naissance); if (dbl) return "Ce patient existe déjà : dossier " + dbl.num + "."; rec.num = M.num("PAT", "PAT-"); rec.cree = E.today(); }
        cree = S.put("patients", rec).id;
      } });
    return cree;
  };
  const choisirPatient = async (titre) => {
    const L = S.vals("patients").sort((a, b) => nomPat(a).localeCompare(nomPat(b), "fr"));
    const v = await U.modal({ title: titre || "Choisir le patient", w: 560, html: `<p class="mut sm">Tapez le nom, le numéro de dossier ou le téléphone, ou créez le patient.</p><datalist id="dl-pat">${L.map(p => `<option value="${U.esc(p.num + " · " + nomPat(p) + (p.tel ? " · " + p.tel : ""))}">`).join("")}</datalist>`,
      fields: [{ k: "q", l: "Patient", list: "dl-pat", w: "full", ph: "Nom, n° de dossier ou téléphone" }], btns: [["Annuler", "sec", "cancel"], ["+ Nouveau patient", "sec", "nouv"], ["Choisir", "pri", "ok"]],
      onAction: async (a, md, close) => { if (a === "nouv") { const id = await patForm(); if (id) close({ id }); } },
      onSave: v => { const q = (v.q || "").toLowerCase(); const num = q.split(" · ")[0]; const p = L.find(x => x.num.toLowerCase() === num) || L.find(x => nomPat(x).toLowerCase() === q || (x.tel && x.tel === v.q)) || (q.length >= 3 ? L.filter(x => (nomPat(x) + " " + x.num + " " + (x.tel || "")).toLowerCase().includes(q)) : []).find((x, i, T) => T.length === 1);
        if (!p) return "Patient introuvable : choisissez-le dans la liste ou créez-le."; return { id: p.id }; } });
    return v && v.id;
  };
  P.pat = { render(host) {
    preparer(); const d = D();
    const V = visites(); const der = {}; V.forEach(v => { if (!der[v.patient] || v.date > der[v.patient]) der[v.patient] = v.date; });
    const rows = S.vals("patients").map(p => ({ id: p.id, num: p.num, nom: nomPat(p), sexe: p.sexe || "", age: M.ageTxt(p.naissance), tel: p.tel || "", ass: p.assureur ? ((d.tiers[p.assureur] || {}).nom || "") + " · " + E.num(p.taux) + " %" : "", der: der[p.id] || "", n: V.filter(v => v.patient === p.id).length }));
    host.innerHTML = A.entete("Patients", rows.length + " dossier(s) patient", [U.btn("+ Nouveau patient", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Dossier du patient", "sec", "dos"), U.btn("+ Visite", "sec", "vis"), U.btn("Facturer le patient", "sec", "fpat"), U.btn("+ Rendez-vous", "sec", "rdv"), U.btn("Fiche", "sec", "print")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "patients", rows, sort: 1, cols: [{ k: "num", t: "Dossier", mono: 1 }, { k: "nom", t: "Nom et prénoms" }, { k: "sexe", t: "Sexe", al: "c" }, { k: "age", t: "Âge" }, { k: "tel", t: "Téléphone" }, { k: "ass", t: "Prise en charge" }, { k: "der", t: "Dernière visite", f: r => r.der ? U.d(r.der) : "" }, { k: "n", t: "Visites", al: "r" }],
      onOpen: id => dossier(id), empty: "Aucun patient : cliquez sur « + Nouveau patient »." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await patForm()) A.route(); return; }
      const id = T.one(); if (!id) throw new Error("Sélectionnez un patient.");
      if (a === "edit") { if (await patForm(id)) A.route(); } if (a === "dos") dossier(id); if (a === "print") imprimerFiche(id);
      if (a === "fpat") return facturerPatient(id); if (a === "vis") { await visNouvelle(id); location.hash = "#/vis"; } if (a === "rdv") { await rdvForm(null, id); location.hash = "#/rdv"; } });
  } };
  const dossier = async id => {
    const d = D(), p = patient(id); const V = visites().filter(v => v.patient === id).sort((a, b) => b.date < a.date ? -1 : 1);
    const med = soignant();
    const lv = V.map(v => `<tr><td>${U.d(v.date)}</td><td class="mono">${U.esc(v.num)}</td><td>${U.esc(v.type)}</td><td>${U.esc(nomPra(v.praticien))}</td>${med ? `<td>${U.esc(v.motif || "")}</td><td>${U.esc(v.diagnostic || "")}</td>` : ""}<td class="r">${U.m(totalVisite(v))}</td><td>${U.pill(v.statut === "Facturée" ? "Payée" : v.statut === "Terminée" ? "Non réglée" : "Brouillon").replace(/>[^<]*</, ">" + U.esc(v.statut) + "<")}</td></tr>`).join("");
    const du = S.vals("factures").filter(f => f.origine && f.origine.patient === id && f.statut === "Comptabilisée").reduce((s, f) => s + E.facReste(d, f), 0);
    await U.modal({ title: "Dossier " + p.num + " · " + nomPat(p), sub: [p.sexe === "F" ? "Féminin" : p.sexe === "M" ? "Masculin" : "", M.ageTxt(p.naissance), p.tel].filter(Boolean).join(" · "), w: 980,
      html: `<div class="g2"><div class="card"><div class="ch">Identité et prise en charge</div><dl><dt>Adresse</dt><dd>${U.esc(p.adresse || "—")}</dd><dt>Profession</dt><dd>${U.esc(p.profession || "—")}</dd><dt>À prévenir</dt><dd>${U.esc([p.urgNom, p.urgTel].filter(Boolean).join(" · ") || "—")}</dd><dt>Prise en charge</dt><dd>${p.assureur ? U.esc((d.tiers[p.assureur] || {}).nom || "") + " · " + E.num(p.taux) + " % · n° " + U.esc(p.matricule || "—") : "Aucune"}</dd><dt>Reste à payer</dt><dd class="${du > 0 ? "neg" : ""}">${U.m(du)}</dd></dl></div>
        ${med ? `<div class="card"><div class="ch">Informations médicales</div><dl><dt>Groupe sanguin</dt><dd>${U.esc(p.groupe || "—")}</dd><dt>Allergies</dt><dd class="${p.allergies ? "neg" : ""}">${U.esc(p.allergies || "Aucune connue")}</dd><dt>Antécédents</dt><dd>${U.esc(p.antecedents || "—")}</dd></dl></div>` : `<div class="card"><div class="ch">Informations médicales</div><p class="mut">Réservées au personnel soignant (secret médical).</p></div>`}</div>
        <div class="ch2">Visites (${V.length})</div><div class="tscroll"><table class="t"><thead><tr><th>Date</th><th>N°</th><th>Type</th><th>Praticien</th>${med ? "<th>Motif</th><th>Diagnostic</th>" : ""}<th class="r">Montant</th><th>Statut</th></tr></thead><tbody>${lv || `<tr><td colspan="8" class="empty">Aucune visite.</td></tr>`}</tbody></table></div>`,
      btns: [["Imprimer la fiche", "sec", "print"], ["Fermer", "pri", "ok"]], onAction: a => { if (a === "print") imprimerFiche(id); } });
  };
  const imprimerFiche = id => { const d = D(), p = patient(id); const med = soignant(); const V = visites().filter(v => v.patient === id).sort((a, b) => a.date < b.date ? -1 : 1);
    U.imprimer("Fiche patient " + p.num, `<h2>Fiche patient · ${U.esc(p.num)}</h2><table><tr><td>Nom et prénoms</td><td><b>${U.esc(nomPat(p))}</b></td><td>Sexe · âge</td><td>${U.esc(p.sexe || "")} · ${U.esc(M.ageTxt(p.naissance))}${p.naissance ? " (né(e) le " + U.d(p.naissance) + ")" : ""}</td></tr><tr><td>Téléphone</td><td>${U.esc(p.tel || "")}</td><td>Adresse</td><td>${U.esc(p.adresse || "")}</td></tr><tr><td>Personne à prévenir</td><td>${U.esc([p.urgNom, p.urgTel].filter(Boolean).join(" · "))}</td><td>Prise en charge</td><td>${p.assureur ? U.esc((d.tiers[p.assureur] || {}).nom || "") + " · " + E.num(p.taux) + " %" : "Aucune"}</td></tr>${med ? `<tr><td>Groupe sanguin</td><td>${U.esc(p.groupe || "")}</td><td>Allergies</td><td>${U.esc(p.allergies || "Aucune connue")}</td></tr><tr><td>Antécédents</td><td colspan="3">${U.esc(p.antecedents || "")}</td></tr>` : ""}</table>
      <h2>Visites</h2><table><tr><th>Date</th><th>N°</th><th>Type</th><th>Praticien</th>${med ? "<th>Diagnostic</th>" : ""}</tr>${V.map(v => `<tr><td>${U.d(v.date)}</td><td>${U.esc(v.num)}</td><td>${U.esc(v.type)}</td><td>${U.esc(nomPra(v.praticien))}</td>${med ? `<td>${U.esc(v.diagnostic || "")}</td>` : ""}</tr>`).join("")}</table>${med ? `<p class="mut">Document médical confidentiel.</p>` : ""}`); };

  // ================= ASSURANCES (tiers payant) =================
  const assForm = async (id) => {
    const d = D(); const old = id ? d.tiers[id] : null; let cree = null;
    await U.modal({ title: old ? old.nom : "Nouvelle assurance ou mutuelle", sub: "Organisme qui paie une partie des soins (assurance, mutuelle, employeur conventionné)", w: 620,
      fields: [{ k: "nom", l: "Nom de l'organisme", v: old && old.nom, req: 1, w: "full" }, { k: "taux", l: "Part prise en charge par défaut (%)", t: "num", v: old ? old.taux : 80, req: 1, w: "half" }, { k: "delai", l: "Délai de paiement (jours)", t: "num", v: old ? old.delai : 45, w: "half" },
        { k: "tel", l: "Téléphone", v: old && old.tel, w: "half" }, { k: "email", l: "E-mail", v: old && old.email, w: "half" }, { k: "convention", l: "N° de convention", v: old && old.convention, w: "full" }],
      onSave: v => { if (!(E.num(v.taux) > 0 && E.num(v.taux) <= 100)) return "La part prise en charge doit être entre 1 et 100 %.";
        if (old) { S.put("tiers", { ...old, nom: v.nom, taux: E.num(v.taux), delai: E.num(v.delai), tel: v.tel, email: v.email, convention: v.convention }); cree = old.id; return; }
        const t = M.tiers("ASS-" + E.uid().slice(0, 6).toUpperCase(), v.nom, { parent: "41112", delai: E.num(v.delai), tel: v.tel, extra: { assurance: true, taux: E.num(v.taux), email: v.email, convention: v.convention } }); cree = t.id; } });
    return cree;
  };

  // ================= RENDEZ-VOUS =================
  const rdvForm = async (id, patId) => {
    const d = D(); const old = id ? d.rdv[id] : null; const r = old || { date: E.today(), heure: "08:00", patient: patId || "", statut: "Prévu" };
    if (!r.patient) { r.patient = await choisirPatient("Rendez-vous : choisir le patient"); if (!r.patient) return null; }
    let ok = null;
    await U.modal({ title: (old ? "Rendez-vous" : "Nouveau rendez-vous") + " · " + nomPat(patient(r.patient)), w: 620,
      fields: [{ k: "date", l: "Date", t: "date", v: r.date, req: 1, w: "q" }, { k: "heure", l: "Heure", v: r.heure, req: 1, w: "q", ph: "08:30" }, { k: "praticien", l: "Praticien", t: "sel", o: M.opts(praticiens().map(x => ({ v: x.id, t: x.nom + (x.specialite ? " · " + x.specialite : "") })), "— Indifférent —"), v: r.praticien || "", w: "half" },
        { k: "motif", l: "Motif", v: r.motif, w: "tq" }, { k: "statut", l: "Statut", t: "sel", o: ["Prévu", "Confirmé", "Arrivé", "Absent", "Annulé"], v: r.statut, w: "q" }],
      onSave: v => { if (!/^\d{1,2}:\d{2}$/.test(v.heure)) return "Heure au format 08:30."; const conflit = v.praticien && S.vals("rdv").find(x => x.id !== (old && old.id) && x.praticien === v.praticien && x.date === v.date && x.heure === v.heure && x.statut !== "Annulé");
        if (conflit) return "Ce praticien a déjà un rendez-vous à cette heure (" + nomPat(patient(conflit.patient)) + ")."; ok = S.put("rdv", { ...r, ...v }).id; } });
    return ok;
  };
  P.rdv = { render(host) {
    preparer(); const st = P._rdv || (P._rdv = { date: E.today() });
    const L = S.vals("rdv").filter(r => r.date === st.date).sort((a, b) => a.heure < b.heure ? -1 : 1);
    const rows = L.map(r => { const p = patient(r.patient); return { id: r.id, heure: r.heure, pat: nomPat(p), num: p ? p.num : "", tel: p ? p.tel || "" : "", pra: nomPra(r.praticien), motif: r.motif || "", statut: r.statut }; });
    const avenir = S.vals("rdv").filter(r => r.date > st.date && r.statut !== "Annulé").length;
    host.innerHTML = A.entete("Rendez-vous", rows.length + " rendez-vous le " + U.d(st.date) + " · " + avenir + " à venir", `<input type="date" id="rdd" value="${st.date}" class="inl"> ` + [U.btn("‹", "ghost", "prev"), U.btn("Aujourd'hui", "ghost", "auj"), U.btn("›", "ghost", "next"), U.btn("+ Rendez-vous", "pri", "new"), U.btn("Modifier", "sec", "edit"), U.btn("Patient arrivé", "sec", "arr"), U.btn("Imprimer les rendez-vous", "sec", "print")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "rendez-vous", rows, search: false, cols: [{ k: "heure", t: "Heure", mono: 1 }, { k: "pat", t: "Patient" }, { k: "num", t: "Dossier", mono: 1 }, { k: "tel", t: "Téléphone" }, { k: "pra", t: "Praticien" }, { k: "motif", t: "Motif" }, { k: "statut", t: "Statut", f: r => `<span class="pill p${r.statut === "Arrivé" ? "g" : r.statut === "Annulé" || r.statut === "Absent" ? "r" : "b"}">${U.esc(r.statut)}</span>` }], onOpen: id => rdvForm(id).then(x => x && A.route()), empty: "Aucun rendez-vous ce jour." });
    host.querySelector("#rdd").onchange = e => { if (E.validIso(e.target.value)) { st.date = e.target.value; A.route(); } };
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "prev" || a === "next") { st.date = E.addDays(st.date, a === "prev" ? -1 : 1); return A.route(); } if (a === "auj") { st.date = E.today(); return A.route(); }
      if (a === "new") { const x = await rdvForm(); if (x) { st.date = D().rdv[x].date; A.route(); } return; }
      if (a === "print") return U.imprimer("Rendez-vous du " + U.d(st.date), `<h2>Rendez-vous du ${U.d(st.date)}</h2><table><tr><th>Heure</th><th>Patient</th><th>Téléphone</th><th>Praticien</th><th>Motif</th><th>Statut</th></tr>${rows.map(r => `<tr><td>${r.heure}</td><td>${U.esc(r.pat)} (${U.esc(r.num)})</td><td>${U.esc(r.tel)}</td><td>${U.esc(r.pra)}</td><td>${U.esc(r.motif)}</td><td>${U.esc(r.statut)}</td></tr>`).join("")}</table>`);
      const id = T.one(); if (!id) throw new Error("Sélectionnez un rendez-vous."); const r = D().rdv[id];
      if (a === "edit") { if (await rdvForm(id)) A.route(); }
      if (a === "arr") { if (r.visite) throw new Error("La visite de ce rendez-vous est déjà ouverte."); const vid = await visNouvelle(r.patient, { praticien: r.praticien, motif: r.motif }); if (vid) { S.put("rdv", { ...r, statut: "Arrivé", visite: vid }); location.hash = "#/vis"; } } });
  } };

  // ================= VISITES (consultations, soins, urgences) =================
  const visNouvelle = async (patId, pre = {}) => {
    preparer(); const d = D(); const pid = patId || await choisirPatient("Nouvelle visite : choisir le patient"); if (!pid) return null; const p = patient(pid);
    let cree = null;
    await U.modal({ title: "Nouvelle visite · " + nomPat(p), sub: p.num + (p.assureur ? " · pris en charge à " + E.num(p.taux) + " % par " + ((d.tiers[p.assureur] || {}).nom || "") : " · sans prise en charge"), w: 720,
      fields: [{ k: "type", l: "Type de visite", t: "sel", o: TYPES, v: pre.type || "Consultation", w: "q" }, { k: "service", l: "Service", t: "sel", o: M.sections().map(s => ({ v: s.id, t: s.lib })), v: pre.service || "CONS", w: "q" },
        { k: "praticien", l: "Praticien", t: "sel", o: M.opts(praticiens().map(x => ({ v: x.id, t: x.nom })), "— À désigner —"), v: pre.praticien || "", w: "half", add: { label: "Créer", create: () => praForm(), options: () => M.opts(praticiens().map(x => ({ v: x.id, t: x.nom })), "— À désigner —") } },
        { k: "acte", l: "Acte d'entrée (facturé)", t: "sel", o: M.opts(tarifsOpts(["acte", "soin", "forfait", "divers"]), "— Aucun —"), v: pre.acte ?? "CG", w: "half" }, { k: "motif", l: "Motif de la visite", v: pre.motif, w: "half" }],
      onChange: (k, v, md) => { if (k === "type") { const sv = { Hospitalisation: "HOSP", Maternité: "MATER", Laboratoire: "LABO", Imagerie: "IMAG", Pharmacie: "PHAR" }[v] || "CONS"; md.querySelector("[name=service]").value = sv; md.querySelector("[name=acte]").value = { Consultation: "CG", Urgence: "CU", Maternité: "CPN" }[v] || ""; } },
      ok: "Ouvrir la visite", onSave: v => {
        const t = tarif(v.acte); const rec = { num: M.num("VIS", "V-"), date: E.today(), heure: M.heure(), patient: pid, type: v.type, service: v.service, praticien: v.praticien, motif: v.motif, statut: "En attente", assureur: p.assureur || "", taux: E.num(p.taux), actes: t ? [{ tarif: t.id, lib: t.lib, qte: 1, pu: t.prix }] : [], examens: [], produits: [], ordonnance: [], constantes: {} };
        cree = S.put("visites", rec).id; } });
    if (cree && pre.lit) { const v = d.visites[cree]; S.put("visites", { ...v, statut: "En consultation", hosp: { lit: pre.lit, entree: E.today() } }); }
    return cree;
  };
  const chipVis = [{ t: "Aujourd'hui", f: r => r.date === E.today() }, { t: "File d'attente", f: r => r.statut === "En attente" || r.statut === "En consultation" }, { t: "À facturer", f: r => r.statut === "Terminée" }, { t: "Facturées", f: r => r.statut === "Facturée" }, { t: "Toutes" }];
  P.vis = { render(host) {
    preparer(); const d = D(); const med = soignant(); const st = P._vis || (P._vis = { chip: 0 });
    const rows = visites().map(v => { const p = patient(v.patient); return { id: v.id, num: v.num, date: v.date, heure: v.heure || "", pat: nomPat(p), dos: p ? p.num : "", type: v.type, pra: nomPra(v.praticien), motif: med ? v.motif || "" : "", tot: totalVisite(v), ass: E.num(v.taux), statut: v.statut, hosp: v.hosp && v.hosp.entree && !v.hosp.sortie }; });
    const ordre = { "En consultation": 0, "En attente": 1, "Terminée": 2, "Facturée": 3 };
    rows.sort((a, b) => (a.date === b.date ? (ordre[a.statut] - ordre[b.statut]) || (a.heure < b.heure ? -1 : 1) : a.date < b.date ? 1 : -1));
    host.innerHTML = A.entete("Consultations et soins", "File d'attente, consultation, examens, ordonnance, facturation", [U.btn("+ Nouvelle visite", "pri", "new"), U.btn("Ouvrir", "sec", "open"), U.btn("Facturer et encaisser", "sec", "fact"), U.btn("Ordonnance", "sec", "ord"), U.btn("Bulletin d'examens", "sec", "bex"), U.btn("Supprimer", "ghost", "del")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "visites", rows, chips: chipVis, chip: st.chip, cols: [{ k: "num", t: "N°", mono: 1 }, { k: "date", t: "Date", f: r => U.d(r.date) + " " + r.heure }, { k: "pat", t: "Patient", f: r => U.esc(r.pat) + (r.hosp ? ` <span class="pill pb">hospitalisé</span>` : "") }, { k: "dos", t: "Dossier", mono: 1 }, { k: "type", t: "Type" }, { k: "pra", t: "Praticien" }, ...(med ? [{ k: "motif", t: "Motif" }] : []),
      { k: "tot", t: "Montant", al: "r", f: r => U.m(r.tot) }, { k: "ass", t: "Assurance", al: "r", f: r => r.ass ? r.ass + " %" : "" }, { k: "statut", t: "Statut", f: r => `<span class="pill p${({ "En attente": "o", "En consultation": "b", "Terminée": "r", "Facturée": "g" })[r.statut]}">${U.esc(r.statut)}</span>` }],
      onOpen: id => visForm(id), empty: "Aucune visite." });
    host.querySelector("#tb").addEventListener("click", e => { const c = e.target.closest("[data-chip]"); if (c) st.chip = +c.dataset.chip; });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "new") { if (await visNouvelle()) { st.chip = 1; A.route(); } return; }
      const id = T.one(); if (!id) throw new Error("Sélectionnez une visite."); const v = d.visites[id];
      if (a === "open") return visForm(id); if (a === "fact") return facturerVisite(id); if (a === "ord") return imprimerOrdonnance(id); if (a === "bex") return imprimerExamens(id);
      if (a === "del") { if (v.statut === "Facturée") throw new Error("Visite facturée : elle ne peut plus être supprimée (annulez la facture par un avoir dans Clinique › Caisse)."); if (await U.confirm("Supprimer la visite " + v.num + " ?", "Supprimer", true)) { S.del("visites", id); A.route(); } } });
  } };

  // fiche de la visite : administratif pour tous, médical pour les soignants
  const visForm = async (id) => {
    const d = D(); const v = JSON.parse(JSON.stringify(d.visites[id])); const p = patient(v.patient); const med = soignant(), lab = labo();
    const verrou = v.statut === "Facturée";
    v.constantes = v.constantes || {}; v.actes = v.actes || []; v.examens = v.examens || []; v.produits = v.produits || []; v.ordonnance = v.ordonnance || [];
    const art = () => S.vals("articles").filter(a => !a._del).sort((a, b) => a.des.localeCompare(b.des, "fr"));
    const ro = verrou ? "disabled" : "";
    const cst = [["temp", "T° (°C)"], ["ta", "TA (mmHg)"], ["pouls", "Pouls (/min)"], ["fr", "FR (/min)"], ["spo2", "SpO₂ (%)"], ["poids", "Poids (kg)"], ["taille", "Taille (cm)"], ["glycemie", "Glycémie (g/l)"]];
    const tbl = () => {
      const opt = (L, s) => L.map(o => `<option value="${U.esc(o.v)}" ${o.v === s ? "selected" : ""}>${U.esc(o.t)}</option>`).join("");
      const actes = v.actes.map((x, i) => `<tr data-g="actes" data-i="${i}"><td><select class="cell" data-f="tarif" ${ro}><option value="">—</option>${opt(tarifsOpts(), x.tarif)}</select></td><td><input class="cell r" data-f="qte" value="${U.esc(x.qte)}" ${ro}></td><td><input class="cell r" data-f="pu" value="${U.esc(x.pu)}" ${ro}></td><td class="r">${U.m(E.num(x.qte) * E.num(x.pu))}</td><td>${verrou ? "" : `<button class="xbtn" data-rm="actes:${i}">✕</button>`}</td></tr>`).join("");
      const exs = v.examens.map((x, i) => `<tr data-g="examens" data-i="${i}"><td>${U.esc(x.lib)}</td><td class="r">${U.m(x.pu)}</td><td>${U.esc(x.statut || "Demandé")}</td>${lab ? `<td>${U.esc(x.resultat || "")}</td>` : ""}<td>${verrou ? "" : `<button class="xbtn" data-rm="examens:${i}">✕</button>`}</td></tr>`).join("");
      const prods = v.produits.map((x, i) => `<tr data-g="produits" data-i="${i}"><td><select class="cell" data-f="article" ${ro}><option value="">—</option>${opt(art().map(a => ({ v: a.id, t: a.des + " · stock " + E.fmt(E.stockEtat(d, a.id).qte, 0) })), x.article)}</select></td><td><input class="cell r" data-f="qte" value="${U.esc(x.qte)}" ${ro}></td><td><input class="cell r" data-f="pu" value="${U.esc(x.pu)}" ${ro}></td><td class="r">${U.m(E.num(x.qte) * E.num(x.pu))}</td><td>${verrou ? "" : `<button class="xbtn" data-rm="produits:${i}">✕</button>`}</td></tr>`).join("");
      const ord = v.ordonnance.map((x, i) => `<tr data-g="ordonnance" data-i="${i}"><td><input class="cell w" data-f="med" value="${U.esc(x.med)}" list="dl-meds"></td><td><input class="cell w" data-f="poso" value="${U.esc(x.poso)}" placeholder="1 cp matin et soir"></td><td><input class="cell" data-f="duree" value="${U.esc(x.duree)}" placeholder="5 jours"></td><td><input class="cell r" data-f="qte" value="${U.esc(x.qte)}"></td><td><button class="xbtn" data-rm="ordonnance:${i}">✕</button></td></tr>`).join("");
      const lits = S.vals("lits").filter(l => l.actif !== false);
      const occ = {}; visites().forEach(x => { if (x.id !== v.id && x.hosp && x.hosp.entree && !x.hosp.sortie) occ[x.hosp.lit] = 1; });
      return `${med ? `<div class="ch2">Constantes</div><div class="fg">${cst.map(([k, l]) => `<div class="f q"><label>${l}</label><input data-c="${k}" value="${U.esc(v.constantes[k] || "")}"></div>`).join("")}</div>
        <div class="ch2">Consultation</div><div class="fg"><div class="f half"><label>Motif</label><textarea data-v="motif" rows="2">${U.esc(v.motif || "")}</textarea></div><div class="f half"><label>Examen clinique</label><textarea data-v="examen" rows="2">${U.esc(v.examen || "")}</textarea></div>
        <div class="f half"><label>Diagnostic</label><textarea data-v="diagnostic" rows="2">${U.esc(v.diagnostic || "")}</textarea></div><div class="f half"><label>Conduite à tenir, observations</label><textarea data-v="conduite" rows="2">${U.esc(v.conduite || "")}</textarea></div></div>
        ${p.allergies ? `<div class="banner warn">Allergies du patient : ${U.esc(p.allergies)}</div>` : ""}
        <div class="ch2">Ordonnance</div><datalist id="dl-meds">${art().map(a => `<option value="${U.esc(a.des)}">`).join("")}</datalist><div class="tscroll"><table class="t ed"><thead><tr><th>Médicament</th><th>Posologie</th><th style="width:110px">Durée</th><th style="width:70px">Qté</th><th></th></tr></thead><tbody>${ord || `<tr><td colspan="5" class="mut c">Aucun médicament prescrit.</td></tr>`}</tbody></table></div><div class="btl">${U.btn("+ Médicament", "ghost sm", "add:ordonnance")}</div>` : `<div class="banner info">Les informations médicales de cette visite sont réservées au personnel soignant.</div>`}
        <div class="ch2">Examens de laboratoire et d'imagerie</div><div class="tscroll"><table class="t"><thead><tr><th>Examen</th><th class="r">Prix</th><th>Statut</th>${lab ? "<th>Résultat</th>" : ""}<th></th></tr></thead><tbody>${exs || `<tr><td colspan="5" class="mut c">Aucun examen demandé.</td></tr>`}</tbody></table></div>
        ${verrou ? "" : `<div class="btl"><select id="exsel" class="inl"><option value="">Choisir un examen…</option>${opt(tarifsOpts(["examen", "imagerie"]))}</select>${U.btn("+ Demander l'examen", "ghost sm", "addex")}</div>`}
        <div class="ch2">Actes et soins facturés</div><div class="tscroll"><table class="t ed"><thead><tr><th>Acte</th><th style="width:70px">Qté</th><th style="width:110px">Prix</th><th class="r" style="width:110px">Montant</th><th></th></tr></thead><tbody>${actes || `<tr><td colspan="5" class="mut c">Aucun acte.</td></tr>`}</tbody></table></div>${verrou ? "" : `<div class="btl">${U.btn("+ Acte ou soin", "ghost sm", "add:actes")}</div>`}
        <div class="ch2">Produits délivrés (sortent du stock)</div><div class="tscroll"><table class="t ed"><thead><tr><th>Produit</th><th style="width:70px">Qté</th><th style="width:110px">Prix</th><th class="r" style="width:110px">Montant</th><th></th></tr></thead><tbody>${prods || `<tr><td colspan="5" class="mut c">Aucun produit.</td></tr>`}</tbody></table></div>${verrou ? "" : `<div class="btl">${U.btn("+ Produit", "ghost sm", "add:produits")}${med && v.ordonnance.length ? U.btn("Délivrer l'ordonnance", "ghost sm", "deliv") : ""}</div>`}
        <div class="ch2">Hospitalisation</div><div class="fg"><div class="f q"><label>Lit</label><select data-h="lit" ${ro}><option value="">— Pas d'hospitalisation —</option>${lits.map(l => `<option value="${U.esc(l.id)}" ${v.hosp && v.hosp.lit === l.id ? "selected" : ""} ${occ[l.id] ? "disabled" : ""}>${U.esc(l.id + " · " + (l.chambre || "") + (occ[l.id] ? " (occupé)" : ""))}</option>`).join("")}</select></div>
          <div class="f q"><label>Entrée</label><input type="date" data-h="entree" value="${U.esc((v.hosp && v.hosp.entree) || "")}" ${ro}></div><div class="f q"><label>Sortie</label><input type="date" data-h="sortie" value="${U.esc((v.hosp && v.hosp.sortie) || "")}" ${ro}></div><div class="f q"><label>Journées</label><input readonly value="${v.hosp && v.hosp.entree ? nuits(v.hosp) : ""}"></div></div>
        <div class="card soft" id="vtot">${totHtml()}</div>`;
    };
    const totHtml = () => { const tot = totalVisite(v), ass = repartir(v, v.taux).reduce((s, l) => s + l.ass, 0); return `<b>Total : ${U.m(tot)}</b>${E.num(v.taux) ? ` · part de l'assurance (${E.num(v.taux)} %) : ${U.m(ass)} · part du patient : <b>${U.m(tot - ass)}</b>` : " · à la charge du patient"}`; };
    const lire = md => {
      md.querySelectorAll("[data-c]").forEach(i => v.constantes[i.dataset.c] = i.value.trim());
      md.querySelectorAll("[data-v]").forEach(i => v[i.dataset.v] = i.value.trim());
      md.querySelectorAll("tr[data-g]").forEach(tr => { const L = v[tr.dataset.g], x = L[+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach(i => {
        const f = i.dataset.f, val = i.value;
        if (f === "tarif" && val !== x.tarif) { const t = tarif(val); x.tarif = val; x.lib = t ? t.lib : ""; x.pu = t ? t.prix : 0; }
        else if (f === "article" && val !== x.article) { const a = d.articles[val]; x.article = val; x.des = a ? a.des : ""; x.pu = a ? E.num(a.prix) : 0; }
        else if (f !== "tarif" && f !== "article") x[f] = val; }); });
      const h = {}; md.querySelectorAll("[data-h]").forEach(i => h[i.dataset.h] = i.value); if (h.lit) v.hosp = { lit: h.lit, entree: h.entree || E.today(), sortie: h.sortie || "" }; else if (v.hosp && !verrou) v.hosp = null;
    };
    const redessine = md => { md.querySelector("#vz").innerHTML = tbl(); };
    const fields = [{ k: "type", l: "Type", t: "sel", o: TYPES, v: v.type, w: "q" }, { k: "service", l: "Service", t: "sel", o: M.sections().map(s => ({ v: s.id, t: s.lib })), v: v.service, w: "q" },
      { k: "praticien", l: "Praticien", t: "sel", o: M.opts(praticiens().map(x => ({ v: x.id, t: x.nom })), "— À désigner —"), v: v.praticien || "", w: "q" },
      { k: "statut", l: "Statut", t: "sel", o: verrou ? ["Facturée"] : STATUTS.slice(0, 3), v: v.statut, w: "q", ro: verrou }];
    await U.modal({ title: "Visite " + v.num + " · " + nomPat(p), sub: [p.num, p.sexe, M.ageTxt(p.naissance), U.d(v.date) + " " + (v.heure || ""), p.assureur ? ((d.tiers[p.assureur] || {}).nom || "") + " " + E.num(v.taux) + " %" : "sans prise en charge"].filter(Boolean).join(" · "), w: 1060,
      fields, after: `<div id="vz">${tbl()}</div>`, ok: verrou ? "Enregistrer" : "Enregistrer",
      btns: [["Annuler", "sec", "cancel"], ...(med ? [["Ordonnance", "sec", "pord"]] : []), ...(verrou ? [] : [["Enregistrer et facturer", "sec", "okfact"]]), ["Enregistrer", "pri", "ok"]],
      onOpen: md => { md.querySelector("#vz").addEventListener("change", e => { const f = e.target.dataset.f; if (f === "tarif" || f === "article" || e.target.dataset.h) { lire(md); redessine(md); } else if (f === "qte" || f === "pu") { lire(md); md.querySelector("#vtot").innerHTML = totHtml(); const tr = e.target.closest("tr"), x = v[tr.dataset.g][+tr.dataset.i]; const c = tr.querySelector("td.r"); if (c) c.textContent = U.m(E.num(x.qte) * E.num(x.pu)); } }); },
      onClick: (e, md) => { const [g, i] = e.target.closest("[data-rm]").dataset.rm.split(":"); lire(md); v[g].splice(+i, 1); redessine(md); },
      onAction: async (a, md) => {
        lire(md);
        if (a.startsWith("add:")) { const g = a.slice(4); v[g].push(g === "ordonnance" ? { med: "", poso: "", duree: "", qte: 1 } : g === "produits" ? { article: "", qte: 1, pu: 0 } : { tarif: "", qte: 1, pu: 0 }); redessine(md); return; }
        if (a === "addex") { const t = tarif(md.querySelector("#exsel").value); if (!t) return U.toast("Choisissez un examen.", "err"); v.examens.push({ id: E.uid(), tarif: t.id, lib: t.lib, pu: t.prix, statut: "Demandé", le: E.today() }); redessine(md); return; }
        if (a === "deliv") { let n = 0; for (const o of v.ordonnance) { const a2 = art().find(x => x.des.toLowerCase() === String(o.med || "").trim().toLowerCase()); if (a2 && !v.produits.some(x => x.article === a2.id)) { v.produits.push({ article: a2.id, des: a2.des, qte: E.num(o.qte) || 1, pu: E.num(a2.prix) }); n++; } } redessine(md); U.toast(n ? n + " produit(s) ajouté(s) depuis l'ordonnance." : "Aucun médicament de l'ordonnance n'est dans le stock de la pharmacie.", n ? "ok" : "err"); return; }
        if (a === "pord") { sauver(md); imprimerOrdonnance(id); }
      },
      onSave: async (vals, act, md) => {
        lire(md); const r = sauver(md, vals); if (typeof r === "string") return r;
        if (act === "okfact") setTimeout(() => A.action(() => facturerVisite(id)), 50);
      } });
    function sauver(md, vals) {
      vals = vals || U.formVals(md);
      if (v.hosp && v.hosp.sortie && v.hosp.sortie < v.hosp.entree) return "La date de sortie précède la date d'entrée.";
      for (const x of v.produits) if (!x.article) return "Choisissez le produit de chaque ligne (ou retirez la ligne).";
      for (const x of v.actes) if (!x.tarif && !x.lib) return "Choisissez l'acte de chaque ligne (ou retirez la ligne).";
      v.ordonnance = v.ordonnance.filter(o => String(o.med || "").trim());
      const rec = { ...d.visites[id], ...v, ...(verrou ? {} : { type: vals.type, service: vals.service, praticien: vals.praticien, statut: vals.statut || v.statut }) };
      if (!verrou && rec.statut === "En attente" && (v.diagnostic || v.examen)) rec.statut = "En consultation";
      S.put("visites", rec); A.route(); return rec;
    }
  };

  // ---------- facturation : une seule facture par patient ----------
  // 3.42 : tout ce qui concerne le patient (consultations, actes et soins, examens, journées d'hospitalisation, produits de la pharmacie)
  // se facture sur UNE facture : les visites non facturées du patient sont regroupées ; chaque ligne rappelle sa visite.
  const nonFacturees = pid => visites().filter(v => v.patient === pid && v.statut !== "Facturée" && lignesVisite(v).length).sort((a, b) => (a.date + (a.heure || "")) < (b.date + (b.heure || "")) ? -1 : 1);
  const facturerVisite = async (id) => {
    const d = D(); const v = d.visites[id];
    if (v.statut === "Facturée") { const f = d.factures[v.facture]; if (f && E.facReste(d, f) > 0) return encaisserFacture(f.id); throw new Error("Visite déjà facturée et réglée."); }
    const autres = nonFacturees(v.patient).filter(x => x.id !== id);
    return facturerVisites(autres.length ? [id, ...autres.map(x => x.id)] : [id]);
  };
  const facturerPatient = async (pid) => {
    const L = nonFacturees(pid); if (!L.length) throw new Error("Rien à facturer : toutes les visites de " + nomPat(patient(pid)) + " sont déjà facturées.");
    return facturerVisites(L.map(v => v.id));
  };
  const facturerVisites = async (ids) => {
    const d = D(); const V = ids.map(id => d.visites[id]).filter(v => v && v.statut !== "Facturée"); if (!V.length) throw new Error("Aucune visite à facturer.");
    const p = patient(V[0].patient); if (V.some(v => v.patient !== p.id)) throw new Error("Une facture ne regroupe que les visites d'un même patient.");
    const plusieurs = V.length > 1;
    // lignes de chaque visite, réparties entre le patient et l'assurance selon le taux de la visite ; chaque ligne rappelle sa visite
    const L = []; const parVisite = {};
    for (const v of V) { const R = repartir(v, v.taux); parVisite[v.id] = { tot: R.reduce((s, l) => s + l.tot, 0), ass: R.reduce((s, l) => s + l.ass, 0) };
      for (const l of R) L.push({ ...l, des: (plusieurs ? U.d(v.date) + " · " : "") + l.des, visite: v.id }); }
    if (!L.length) throw new Error("Aucun acte, examen ou produit à facturer.");
    const tot = L.reduce((s, l) => s + l.tot, 0), ass = L.reduce((s, l) => s + l.ass, 0), pat = tot - ass;
    // stock : chaque produit doit être disponible (quantités cumulées sur toutes les visites)
    const besoin = {}; L.forEach(l => { if (l.article) besoin[l.article] = (besoin[l.article] || 0) + E.num(l.qte); });
    for (const [art, q] of Object.entries(besoin)) { const dispo = E.stockEtat(d, art).qte; if (dispo < q) throw new Error("Stock insuffisant pour " + ((d.articles[art] || {}).des || art) + " : " + E.fmt(dispo, 0) + " disponible(s) pour " + E.fmt(q, 0) + " demandé(s)."); }
    const nomAss = (d.tiers[V[0].assureur] || {}).nom || "l'assurance";
    const ok = await U.confirm(`${plusieurs ? `Regrouper les ${V.length} visites non facturées de ${nomPat(p)} (${V.map(v => v.num).join(", ")}) sur une seule facture` : `Facturer la visite ${V[0].num} de ${nomPat(p)}`} : total ${U.m(tot)}${ass ? `, dont ${U.m(ass)} à la charge de ${nomAss} (bordereau du tiers payant) et ${U.m(pat)} à la charge du patient` : ", à la charge du patient"}. La facture est comptabilisée${L.some(l => l.article) ? " et les produits sortent du stock" : ""}.`, "Facturer");
    if (!ok) return;
    let fid = "";
    if (pat > 0) {
      const lignes = L.filter(l => l.pat > 0).map(l => l.article && l.ass === 0 ? { des: l.des, qte: l.qte, pu: l.pu, article: l.article, section: l.section } : { des: l.des + (l.ass ? " (part patient)" : ""), qte: 1, pu: l.pat, compte: l.compte, section: l.section });
      const f = M.facturer({ tiers: "PATIENTS", date: E.today(), objet: (plusieurs ? "Soins du " + U.d(V[0].date) + " au " + U.d(V[V.length - 1].date) : "Visite " + V[0].num) + " · " + nomPat(p) + " (" + p.num + ")", lignes,
        origine: { type: "visite", visite: V[0].id, visites: V.map(v => v.id), patient: p.id }, notes: (plusieurs ? "Visites : " + V.map(v => v.num + " du " + U.d(v.date)).join(", ") + ". " : "") + (ass ? "Part prise en charge par " + nomAss + " : " + U.m(ass) + "." : "") });
      fid = f.id;
    }
    // produits pris en charge en partie : sortie de stock enregistrée à part (mouvement)
    for (const l of L) if (l.article && l.ass > 0) { const a = d.articles[l.article]; S.put("mouvements", { date: E.today(), article: a.id, type: "Sortie", qte: l.qte, cout: E.stockEtat(d, a.id).cmup, ref: d.visites[l.visite].num, origine: l.visite, _t: Date.now() }); }
    for (const v of V) S.put("visites", { ...d.visites[v.id], statut: "Facturée", facture: fid, partAss: parVisite[v.id].ass, partPat: parVisite[v.id].tot - parVisite[v.id].ass, total: parVisite[v.id].tot, factureLe: E.today() });
    A.route();
    if (fid) await encaisserFacture(fid); else U.toast("Facturé : tout est à la charge de l'assurance (bordereau du tiers payant).");
  };
  // ---------- annulation d'une facture de patient par un avoir (la facture comptabilisée ne se supprime pas) ----------
  const annulerFacture = async (fid) => {
    const d = D(); const f = d.factures[fid]; if (!f || f._del || f.nature !== "FAC") throw new Error("Facture introuvable.");
    if (S.vals("factures").some(x => x.nature === "AV" && x.origine === f.id)) throw new Error("Cette facture a déjà un avoir.");
    const paye = E.facTotaux(d, f).net - E.facReste(d, f);
    const v = await U.modal({ title: "Annuler la facture " + f.num, sub: f.objet, w: 620, fields: [{ k: "motif", l: "Motif de l'annulation", req: 1, w: "full", ph: "ex. erreur d'acte, patient transféré" }],
      html: `<p>Un avoir du même montant (${U.m(E.facTotaux(d, f).net)}) est créé et comptabilisé ; les produits reviennent en stock et les visites redeviennent « à facturer » pour être corrigées.${paye > 0 ? ` <b>Le patient a déjà payé ${U.m(paye)}</b> : remboursez-le par la caisse ou gardez la somme en avance sur sa prochaine facture.` : ""}</p>`, ok: "Créer l'avoir" });
    if (!v) return;
    const av = S.put("factures", { type: "V", nature: "AV", num: P.facNumero("V", "AV"), date: E.today(), echeance: E.today(), tiers: f.tiers, objet: "Avoir sur " + f.num + " · " + v.motif, tvaDef: E.num(f.tvaDef), aib: 0, origine: f.id, factureOrigine: f.id,
      lignes: JSON.parse(JSON.stringify(f.lignes)), statut: "Brouillon", notes: v.motif });
    P.facPoster(S.cur.factures[av.id]);
    const ids = (f.origine && (f.origine.visites || [f.origine.visite])) || [];
    for (const id of ids) { const x = d.visites[id]; if (x) S.put("visites", { ...x, statut: "Terminée", facture: "", factureAnnulee: f.id, partAss: 0, partPat: 0 }); }
    U.toast("Avoir " + S.cur.factures[av.id].num + " comptabilisé : la facture " + f.num + " est annulée."); A.route();
  };
  // encaissement à la caisse, avec reçu
  const encaisserFacture = async (fid) => {
    const d = D(); const f = d.factures[fid]; const reste = E.facReste(d, f); if (reste <= 0) throw new Error("Rien à encaisser sur " + f.num + ".");
    const tr = M.tresos(); const def = (tr.find(o => /^57/.test(o.v)) || tr[0] || {}).v || "571";
    const v = await U.modal({ title: "Encaisser · " + f.num, sub: f.objet, w: 560,
      fields: [{ k: "montant", l: "Montant reçu", t: "num", v: reste, req: 1, w: "half" }, { k: "mode", l: "Mode", t: "sel", o: ["Espèces", "Mobile Money", "Carte", "Chèque", "Virement"], v: "Espèces", w: "half" }, { k: "compte", l: "Caisse ou compte", t: "sel", o: tr, v: def, w: "half" }, { k: "ref", l: "Référence (n° de transaction…)", v: "", w: "half" }],
      ok: "Encaisser et imprimer le reçu", btns: [["Plus tard (crédit)", "sec", "cancel"], ["Encaisser et imprimer le reçu", "pri", "ok"]],
      onSave: x => { const m = E.num(x.montant); if (!(m > 0)) return "Montant invalide."; if (m > reste + 0.5) return "Le montant dépasse le reste à payer (" + U.m(reste) + ")."; if (x.mode !== "Espèces" && !x.ref) return "Indiquez la référence de la transaction."; } });
    if (!v) { U.toast("La facture " + f.num + " reste due par le patient (" + U.m(reste) + ")."); return; }
    const r = M.encaisser({ facture: fid, date: E.today(), montant: v.montant, mode: v.mode, compteTreso: v.compte, ref: v.ref, lib: "Règlement " + f.num });
    U.toast("Encaissé : " + U.m(v.montant) + "."); recu(r.id); A.route();
  };
  const recu = rid => { const d = D(); const r = d.reglements[rid]; const f = d.factures[r.facture]; const vis = f.origine && d.visites[f.origine.visite]; const p = vis && patient(vis.patient);
    const t = E.facTotaux(d, f);
    U.imprimer("Reçu " + f.num, `<h2>Reçu de caisse · ${U.esc(f.num)}</h2><p>Date : ${U.d(r.date)} · Caissier : ${U.esc(S.session.nom || "")}</p><p>Patient : <b>${U.esc(p ? nomPat(p) + " (" + p.num + ")" : "")}</b>${vis ? " · Visite " + U.esc(vis.num) : ""}</p>
      <table><tr><th>Désignation</th><th class="r">Qté</th><th class="r">Prix</th><th class="r">Montant</th></tr>${f.lignes.map(l => `<tr><td>${U.esc(l.des)}</td><td class="r">${E.fmt(l.qte, 0)}</td><td class="r">${U.m(l.pu)}</td><td class="r">${U.m(E.num(l.qte) * E.num(l.pu))}</td></tr>`).join("")}<tr class="tot"><td colspan="3">Total à la charge du patient</td><td class="r">${U.m(t.net)}</td></tr><tr><td colspan="3">Payé ce jour (${U.esc(r.mode)}${r.ref ? " · " + U.esc(r.ref) : ""})</td><td class="r">${U.m(r.montant)}</td></tr><tr class="bold"><td colspan="3">Reste à payer</td><td class="r">${U.m(E.facReste(d, f))}</td></tr></table>
      ${vis && E.num(vis.partAss) ? `<p>Part prise en charge par ${U.esc((d.tiers[vis.assureur] || {}).nom || "l'assurance")} : ${U.m(vis.partAss)}</p>` : ""}<p class="mut">Merci de votre confiance.</p>`); };
  const imprimerOrdonnance = id => { const d = D(), v = d.visites[id], p = patient(v.patient); if (!soignant()) throw new Error("L'ordonnance est réservée au personnel soignant.");
    if (!(v.ordonnance || []).length) throw new Error("Aucun médicament prescrit sur cette visite.");
    U.imprimer("Ordonnance " + v.num, `<h2>Ordonnance</h2><p>Le ${U.d(v.date)} · ${U.esc(nomPra(v.praticien) || "")}</p><p>Patient : <b>${U.esc(nomPat(p))}</b> · ${U.esc(M.ageTxt(p.naissance))}${p.poids ? "" : v.constantes && v.constantes.poids ? " · " + U.esc(v.constantes.poids) + " kg" : ""} · dossier ${U.esc(p.num)}</p>
      <table><tr><th>Médicament</th><th>Posologie</th><th>Durée</th><th class="r">Qté</th></tr>${v.ordonnance.map(o => `<tr><td><b>${U.esc(o.med)}</b></td><td>${U.esc(o.poso || "")}</td><td>${U.esc(o.duree || "")}</td><td class="r">${U.esc(o.qte || "")}</td></tr>`).join("")}</table><p style="margin-top:40px">Signature et cachet du praticien</p>`); };
  const imprimerExamens = id => { const d = D(), v = d.visites[id], p = patient(v.patient); const X = (v.examens || []).filter(x => !x.annule); if (!X.length) throw new Error("Aucun examen demandé sur cette visite.");
    const res = labo();
    U.imprimer((res ? "Résultats d'examens " : "Bulletin d'examens ") + v.num, `<h2>${res ? "Résultats d'examens" : "Demande d'examens"}</h2><p>Patient : <b>${U.esc(nomPat(p))}</b> · ${U.esc(p.sexe || "")} · ${U.esc(M.ageTxt(p.naissance))} · dossier ${U.esc(p.num)} · visite ${U.esc(v.num)} du ${U.d(v.date)}</p><p>Prescripteur : ${U.esc(nomPra(v.praticien) || "")}</p>
      <table><tr><th>Examen</th><th>Statut</th>${res ? "<th>Résultat</th><th>Valeurs de référence</th>" : ""}</tr>${X.map(x => `<tr><td>${U.esc(x.lib)}</td><td>${U.esc(x.statut || "Demandé")}</td>${res ? `<td><b>${U.esc(x.resultat || "")}</b></td><td>${U.esc(x.normes || "")}</td>` : ""}</tr>`).join("")}</table>${res ? `<p style="margin-top:30px">Le biologiste</p>` : ""}`); };

  // ================= HOSPITALISATION =================
  P.hos = { render(host) {
    preparer(); const d = D(); const L = S.vals("lits").filter(l => l.actif !== false).sort((a, b) => a.id.localeCompare(b.id, "fr", { numeric: true }));
    const en = visites().filter(v => v.hosp && v.hosp.entree && !v.hosp.sortie); const parLit = {}; en.forEach(v => parLit[v.hosp.lit] = v);
    const med = soignant();
    const cartes = L.map(l => { const v = parLit[l.id], p = v && patient(v.patient); const t = tarif(l.tarif);
      return `<div class="card lit ${v ? "occ" : "lib"}" data-lit="${U.esc(l.id)}"><b>${U.esc(l.id)}</b><small>${U.esc(l.chambre || "")} · ${U.esc((d.sections[l.service] || {}).lib || l.service || "")}</small>${v ? `<div><b>${U.esc(nomPat(p))}</b></div><small>depuis le ${U.d(v.hosp.entree)} · ${nuits(v.hosp)} j${med && v.diagnostic ? " · " + U.esc(v.diagnostic) : ""}</small>` : `<div class="mut">Libre</div><small>${t ? U.m(t.prix) + " / jour" : ""}</small>`}</div>`; }).join("");
    host.innerHTML = A.entete("Hospitalisation", en.length + " patient(s) hospitalisé(s) · " + (L.length - en.length) + " lit(s) libre(s) sur " + L.length, [U.btn("+ Admettre un patient", "pri", "adm"), U.btn("Sortie", "sec", "sortie"), U.btn("Ouvrir la visite", "sec", "open"), U.btn("Lits et chambres", "sec", "lits")].join("")) +
      (L.length ? `<p class="mut sm">Cliquez sur un lit pour le choisir.</p><div class="lits">${cartes}</div>` : `<div class="card empty-big">Aucun lit déclaré.<br><br>${U.btn("Déclarer les lits", "pri", "lits")}</div>`);
    let choix = null;
    host.onclick = e => A.action(async () => { const c = e.target.closest("[data-lit]"); if (c) { choix = c.dataset.lit; host.querySelectorAll("[data-lit]").forEach(x => x.classList.toggle("sel", x === c)); return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "lits") return litsForm();
      if (a === "adm") { const libre = choix && !parLit[choix] ? choix : (L.find(l => !parLit[l.id]) || {}).id; if (!libre) throw new Error("Aucun lit libre."); const id = await visNouvelle(null, { type: "Hospitalisation", service: (d.lits[libre] || {}).service || "HOSP", acte: "", lit: libre }); if (id) { U.toast("Patient admis au lit " + libre + "."); A.route(); } return; }
      const v = choix && parLit[choix]; if (!v) throw new Error("Choisissez un lit occupé.");
      if (a === "open") return visForm(v.id);
      if (a === "sortie") { const x = await U.modal({ title: "Sortie de " + nomPat(patient(v.patient)), sub: "Lit " + v.hosp.lit + " · entré(e) le " + U.d(v.hosp.entree), w: 520, fields: [{ k: "sortie", l: "Date de sortie", t: "date", v: E.today(), req: 1, w: "half" }, { k: "mode", l: "Mode de sortie", t: "sel", o: ["Guéri", "Amélioré", "Transféré", "Contre avis médical", "Décédé"], v: "Amélioré", w: "half" }], ok: "Enregistrer la sortie" });
        if (!x) return; if (x.sortie < v.hosp.entree) throw new Error("La sortie précède l'entrée."); S.put("visites", { ...v, hosp: { ...v.hosp, sortie: x.sortie, modeSortie: x.mode }, statut: "Terminée" }); U.toast("Sortie enregistrée : " + nuits({ ...v.hosp, sortie: x.sortie }) + " journée(s) à facturer."); A.route(); } });
  } };
  const litsForm = async () => {
    const d = D(); const L = S.vals("lits").map(l => ({ ...l })).sort((a, b) => a.id.localeCompare(b.id, "fr", { numeric: true }));
    const jt = tarifsOpts(["journee"]); const sv = M.sections();
    const rows = () => L.map((l, i) => `<tr data-i="${i}"><td><input class="cell mono" data-f="id" value="${U.esc(l.id)}" ${l._old ? "readonly" : ""}></td><td><input class="cell w" data-f="chambre" value="${U.esc(l.chambre || "")}"></td><td><select class="cell" data-f="service">${sv.map(s => `<option value="${s.id}" ${s.id === l.service ? "selected" : ""}>${U.esc(s.lib)}</option>`).join("")}</select></td><td><select class="cell" data-f="tarif">${jt.map(o => `<option value="${o.v}" ${o.v === l.tarif ? "selected" : ""}>${U.esc(o.t)}</option>`).join("")}</select></td><td><button class="xbtn" data-rm="${i}">✕</button></td></tr>`).join("");
    L.forEach(l => l._old = true);
    const lire = md => md.querySelectorAll("tr[data-i]").forEach(tr => { const l = L[+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach(i => l[i.dataset.f] = i.value.trim()); });
    await U.modal({ title: "Lits et chambres", sub: "Chaque lit a son tarif journalier (journée d'hospitalisation)", w: 880, html: `<div class="tscroll"><table class="t ed"><thead><tr><th style="width:90px">Lit</th><th>Chambre</th><th>Service</th><th>Tarif journalier</th><th></th></tr></thead><tbody id="lg">${rows()}</tbody></table></div><div class="btl">${U.btn("+ Lit", "ghost sm", "add")}${U.btn("+ 6 lits de salle commune", "ghost sm", "six")}</div>`,
      onClick: (e, md) => { lire(md); const i = +e.target.closest("[data-rm]").dataset.rm; const l = L[i]; if (visites().some(v => v.hosp && v.hosp.lit === l.id && !v.hosp.sortie)) return U.toast("Ce lit est occupé.", "err"); L.splice(i, 1); md.querySelector("#lg").innerHTML = rows(); },
      onAction: (a, md) => { lire(md); const n = L.length; if (a === "add") L.push({ id: "L" + (n + 1), chambre: "", service: "HOSP", tarif: "JHC" }); if (a === "six") for (let k = 1; k <= 6; k++) L.push({ id: "SC" + (n + k), chambre: "Salle commune", service: "HOSP", tarif: "JHC" }); md.querySelector("#lg").innerHTML = rows(); },
      onSave: (x, act, md) => { lire(md); const ids = L.map(l => l.id); if (ids.some(i => !i)) return "Chaque lit doit avoir un code."; if (new Set(ids).size !== ids.length) return "Deux lits ont le même code.";
        for (const l of S.vals("lits")) if (!ids.includes(l.id)) S.del("lits", l.id);
        for (const l of L) { const { _old, ...r } = l; S.put("lits", { ...r, actif: true }); } A.route(); } });
  };

  // ================= LABORATOIRE ET IMAGERIE =================
  P.lab = { render(host) {
    preparer(); const lab = labo(); const st = P._lab || (P._lab = { chip: 0 });
    const rows = []; visites().forEach(v => (v.examens || []).forEach(x => { if (x.annule) return; const p = patient(v.patient); const t = tarif(x.tarif); rows.push({ id: v.id + ":" + x.id, vid: v.id, xid: x.id, date: x.le || v.date, num: v.num, pat: nomPat(p), dos: p ? p.num : "", lib: x.lib, cat: t && t.cat === "imagerie" ? "Imagerie" : "Laboratoire", statut: x.statut || "Demandé", res: lab ? x.resultat || "" : "" }); }));
    rows.sort((a, b) => a.date < b.date ? 1 : -1);
    host.innerHTML = A.entete("Laboratoire et imagerie", rows.filter(r => r.statut !== "Résultat rendu").length + " examen(s) en cours", [U.btn("Prélèvement fait", "sec", "prel"), ...(lab ? [U.btn("Saisir le résultat", "pri", "res")] : []), U.btn("Imprimer les résultats", "sec", "print")].join("")) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "examens", rows, chip: st.chip, chips: [{ t: "À faire", f: r => r.statut === "Demandé" }, { t: "En cours", f: r => r.statut === "Prélevé" }, { t: "Rendus", f: r => r.statut === "Résultat rendu" }, { t: "Tous" }],
      cols: [{ k: "date", t: "Date", f: r => U.d(r.date) }, { k: "num", t: "Visite", mono: 1 }, { k: "pat", t: "Patient" }, { k: "dos", t: "Dossier", mono: 1 }, { k: "lib", t: "Examen" }, { k: "cat", t: "Type" }, { k: "statut", t: "Statut", f: r => `<span class="pill p${r.statut === "Résultat rendu" ? "g" : r.statut === "Prélevé" ? "b" : "o"}">${U.esc(r.statut)}</span>` }, ...(lab ? [{ k: "res", t: "Résultat" }] : [])], empty: "Aucun examen." });
    host.querySelector("#tb").addEventListener("click", e => { const c = e.target.closest("[data-chip]"); if (c) st.chip = +c.dataset.chip; });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return; const sel = T.one(); if (!sel) throw new Error("Sélectionnez un examen.");
      const [vid, xid] = sel.split(":"); const v = JSON.parse(JSON.stringify(D().visites[vid])); const x = v.examens.find(y => y.id === xid);
      if (a === "print") return imprimerExamens(vid);
      if (a === "prel") { x.statut = "Prélevé"; x.preleveLe = E.today(); S.put("visites", v); return A.route(); }
      if (a === "res") { const r = await U.modal({ title: x.lib, sub: nomPat(patient(v.patient)) + " · visite " + v.num, w: 620, fields: [{ k: "resultat", l: "Résultat", t: "area", v: x.resultat || "", req: 1, w: "full" }, { k: "normes", l: "Valeurs de référence", v: x.normes || "", w: "full" }], ok: "Valider le résultat" });
        if (!r) return; Object.assign(x, { resultat: r.resultat, normes: r.normes, statut: "Résultat rendu", renduLe: E.today(), renduPar: S.session.nom || "" }); S.put("visites", v); A.route(); } });
  } };

  // ================= PHARMACIE =================
  P.phm = { render(host) {
    preparer(); const d = D();
    const art = S.vals("articles").filter(a => !a._del && !a.service).map(a => { const s = E.stockEtat(d, a.id); return { id: a.id, code: a.code || "", des: a.des, qte: s.qte, seuil: E.num(a.seuil), prix: E.num(a.prix), val: s.valeur != null ? s.valeur : s.qte * (s.cmup || E.num(a.cout)) }; });
    const aDel = visites().filter(v => v.statut !== "Facturée" && (v.ordonnance || []).length && !(v.produits || []).length).length;
    host.innerHTML = A.entete("Pharmacie", art.length + " produit(s) · " + art.filter(a => a.seuil && a.qte <= a.seuil).length + " sous le seuil · " + aDel + " ordonnance(s) à délivrer", [U.btn("Délivrer à un patient", "pri", "vente"), U.btn("Ordonnances à délivrer", "sec", "ord"), U.btn("Entrée de stock (achat)", "sec", "ach"), U.btn("Fiches produits", "sec", "stk")].join("")) + `<div id="tb"></div>`;
    U.table(host.querySelector("#tb"), { titre: "pharmacie", rows: art, sort: 1, chips: [{ t: "Tous" }, { t: "Sous le seuil", f: r => r.seuil && r.qte <= r.seuil }, { t: "En rupture", f: r => r.qte <= 0 }],
      cols: [{ k: "code", t: "Code", mono: 1 }, { k: "des", t: "Produit" }, { k: "qte", t: "Stock", al: "r", f: r => `<span class="${r.seuil && r.qte <= r.seuil ? "neg" : ""}">${E.fmt(r.qte, 0)}</span>` }, { k: "seuil", t: "Seuil", al: "r" }, { k: "prix", t: "Prix de vente", al: "r", f: r => U.m(r.prix) }, { k: "val", t: "Valeur du stock", al: "r", f: r => U.m(r.val) }], empty: "Aucun produit : créez les médicaments dans Gestion › Stock." });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "stk") location.hash = "#/stk"; if (a === "ach") location.hash = "#/ach"; if (a === "ord") { P._vis = { chip: 1 }; location.hash = "#/vis"; }
      if (a === "vente") { const pid = await choisirPatient("Délivrer des produits : choisir le patient"); if (!pid) return;
        // 3.42 : une visite en cours (consultation, hospitalisation) reçoit les produits : tout le séjour se facture ensemble
        const ouv = visites().filter(v => v.patient === pid && v.statut !== "Facturée").sort((x, y) => (x.date + (x.heure || "")) < (y.date + (y.heure || "")) ? 1 : -1)[0];
        if (ouv && await U.confirm("Le patient a une visite en cours (" + ouv.num + " du " + U.d(ouv.date) + ", " + ouv.type + "). Ajouter les produits à cette visite pour qu'ils figurent sur la même facture ?", "Ajouter à la visite")) return visForm(ouv.id);
        const id = await visNouvelle(pid, { type: "Pharmacie", service: "PHAR", acte: "" }); if (id) visForm(id); } });
  } };

  // ================= CAISSE =================
  P.cai = { render(host) {
    preparer(); const d = D(); const st = P._cai || (P._cai = { date: E.today() });
    const fac = S.vals("factures").filter(f => f.origine && f.origine.type === "visite"); const ids = new Set(fac.map(f => f.id));
    const regs = S.vals("reglements").filter(r => r.sens === "Encaissement" && ids.has(r.facture) && r.date === st.date);
    const rows = regs.map(r => { const f = d.factures[r.facture]; const v = d.visites[f.origine.visite]; const p = v && patient(v.patient); return { id: r.id, heure: new Date(r._c || r._u).toTimeString().slice(0, 5), fac: f.num, pat: nomPat(p), mode: r.mode, ref: r.ref || "", compte: r.compteTreso, montant: E.num(r.montant), par: r._by || "" }; });
    const parMode = {}; rows.forEach(r => parMode[r.mode] = (parMode[r.mode] || 0) + r.montant); const tot = rows.reduce((s, r) => s + r.montant, 0);
    const impayes = fac.filter(f => f.statut === "Comptabilisée" && E.facReste(d, f) > 0);
    host.innerHTML = A.entete("Caisse", "Encaissements des patients du " + U.d(st.date), `<input type="date" id="cad" value="${st.date}" class="inl"> ` + [U.btn("Facturer un patient", "pri", "fpat"), U.btn("Encaisser une facture", "sec", "enc"), U.btn("Réimprimer le reçu", "sec", "recu"), U.btn("Annuler une facture (avoir)", "sec", "avo"), U.btn("Brouillard de caisse", "sec", "brou")].join("")) +
      M.kpis([["Total encaissé", U.m(tot), rows.length + " encaissement(s)", "g"], ...Object.entries(parMode).map(([m, v]) => [m, U.m(v), ""]), ["Restes à payer des patients", U.m(impayes.reduce((s, f) => s + E.facReste(d, f), 0)), impayes.length + " facture(s)", impayes.length ? "o" : ""]]) + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "caisse", rows, search: false, cols: [{ k: "heure", t: "Heure", mono: 1 }, { k: "fac", t: "Facture", mono: 1 }, { k: "pat", t: "Patient" }, { k: "mode", t: "Mode" }, { k: "ref", t: "Référence" }, { k: "compte", t: "Compte", mono: 1 }, { k: "montant", t: "Montant", al: "r", f: r => U.m(r.montant) }, { k: "par", t: "Par" }], foot: R => ["", "", "", "", "", "Total", U.m(R.reduce((s, r) => s + r.montant, 0)), ""], empty: "Aucun encaissement ce jour." });
    host.querySelector("#cad").onchange = e => { if (E.validIso(e.target.value)) { st.date = e.target.value; A.route(); } };
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "recu") { const id = T.one(); if (!id) throw new Error("Sélectionnez un encaissement."); return recu(id); }
      if (a === "brou") return U.imprimer("Brouillard de caisse " + U.d(st.date), `<h2>Brouillard de caisse du ${U.d(st.date)}</h2><table><tr><th>Heure</th><th>Facture</th><th>Patient</th><th>Mode</th><th>Référence</th><th class="r">Montant</th></tr>${rows.map(r => `<tr><td>${r.heure}</td><td>${U.esc(r.fac)}</td><td>${U.esc(r.pat)}</td><td>${U.esc(r.mode)}</td><td>${U.esc(r.ref)}</td><td class="r">${U.m(r.montant)}</td></tr>`).join("")}<tr class="tot"><td colspan="5">Total</td><td class="r">${U.m(tot)}</td></tr></table><h2>Par mode de paiement</h2><table>${Object.entries(parMode).map(([m, v]) => `<tr><td>${U.esc(m)}</td><td class="r">${U.m(v)}</td></tr>`).join("")}</table><p style="margin-top:30px">Le caissier &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Le responsable</p>`);
      if (a === "fpat") { const pid = await choisirPatient("Facturer : choisir le patient"); if (pid) await facturerPatient(pid); return; }
      if (a === "avo") { const F = fac.filter(f => f.statut === "Comptabilisée" && f.nature === "FAC" && !S.vals("factures").some(x => x.nature === "AV" && x.origine === f.id)).sort((x, y) => x.num < y.num ? 1 : -1); if (!F.length) throw new Error("Aucune facture de patient à annuler.");
        const x = await U.modal({ title: "Annuler une facture de patient", w: 640, fields: [{ k: "f", l: "Facture", t: "sel", o: F.map(f => ({ v: f.id, t: f.num + " · " + U.d(f.date) + " · " + f.objet })), w: "full" }], ok: "Continuer" }); if (x) await annulerFacture(x.f); return; }
      if (a === "enc") { if (!impayes.length) throw new Error("Aucune facture de patient à encaisser."); const x = await U.modal({ title: "Encaisser une facture de patient", w: 620, fields: [{ k: "f", l: "Facture", t: "sel", o: impayes.map(f => ({ v: f.id, t: f.num + " · " + f.objet + " · reste " + U.m(E.facReste(d, f)) })), w: "full" }], ok: "Continuer" }); if (x) await encaisserFacture(x.f); } });
  } };

  // ================= TIERS PAYANT =================
  P.tpy = { render(host) {
    preparer(); const d = D(); const st = P._tpy || (P._tpy = { ass: "" });
    const ass = assureurs(); if (!st.ass && ass.length) st.ass = ass[0].id;
    const aFact = visites().filter(v => v.statut === "Facturée" && E.num(v.partAss) > 0 && !v.bordereau);
    const parAss = {}; aFact.forEach(v => parAss[v.assureur] = (parAss[v.assureur] || 0) + E.num(v.partAss));
    const rows = aFact.filter(v => v.assureur === st.ass).map(v => { const p = patient(v.patient); return { id: v.id, date: v.date, num: v.num, pat: nomPat(p), mat: p ? p.matricule || "" : "", tot: E.num(v.total), taux: E.num(v.taux), ass: E.num(v.partAss) }; }).sort((a, b) => a.date < b.date ? -1 : 1);
    const bords = S.vals("factures").filter(f => f.origine && f.origine.type === "bordereau").sort((a, b) => a.date < b.date ? 1 : -1);
    host.innerHTML = A.entete("Tiers payant", "Part des assurances et mutuelles : bordereau mensuel, facture et suivi des paiements", [U.btn("Établir le bordereau", "pri", "bord"), U.btn("Assurances et mutuelles", "sec", "ass"), U.btn("+ Assurance", "sec", "nass")].join("")) +
      M.kpis(ass.map(t => [t.nom, U.m(parAss[t.id] || 0), "en attente de bordereau · " + E.num(t.taux) + " %"]).slice(0, 6)) +
      `<div class="tbar"><label>Assurance : <select id="tpa" class="inl">${ass.map(t => `<option value="${t.id}" ${t.id === st.ass ? "selected" : ""}>${U.esc(t.nom)}</option>`).join("")}</select></label></div><div id="tb"></div><div class="ch2">Bordereaux établis</div><div id="tb2"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "tiers-payant", rows, multi: true, search: false, cols: [{ k: "date", t: "Date", f: r => U.d(r.date) }, { k: "num", t: "Visite", mono: 1 }, { k: "pat", t: "Patient" }, { k: "mat", t: "N° d'adhérent" }, { k: "tot", t: "Total des soins", al: "r", f: r => U.m(r.tot) }, { k: "taux", t: "Taux", al: "r", f: r => r.taux + " %" }, { k: "ass", t: "Part de l'assurance", al: "r", f: r => U.m(r.ass) }], foot: R => ["", "", "", "", U.m(R.reduce((s, r) => s + r.tot, 0)), "", U.m(R.reduce((s, r) => s + r.ass, 0))], empty: "Aucune part en attente pour cette assurance." });
    U.table(host.querySelector("#tb2"), { titre: "bordereaux", rows: bords.map(f => ({ id: f.id, num: f.num, date: f.date, ass: (d.tiers[f.tiers] || {}).nom || "", n: (f.origine.visites || []).length, net: E.facTotaux(d, f).net, reste: E.facReste(d, f) })), search: false,
      cols: [{ k: "num", t: "Facture", mono: 1 }, { k: "date", t: "Date", f: r => U.d(r.date) }, { k: "ass", t: "Assurance" }, { k: "n", t: "Visites", al: "r" }, { k: "net", t: "Montant", al: "r", f: r => U.m(r.net) }, { k: "reste", t: "Reste dû", al: "r", f: r => `<span class="${r.reste > 0 ? "neg" : ""}">${U.m(r.reste)}</span>` }], onOpen: id => imprimerBordereau(id), empty: "Aucun bordereau." });
    host.querySelector("#tpa") && (host.querySelector("#tpa").onchange = e => { st.ass = e.target.value; A.route(); });
    host.onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "nass") { if (await assForm()) A.route(); return; } if (a === "ass") { location.hash = "#/tie"; return; }
      if (a === "bord") { const sel = T.sel().length ? T.sel() : rows.map(r => r.id); if (!sel.length) throw new Error("Aucune visite à mettre sur le bordereau."); await bordereau(st.ass, sel); } });
  } };
  const bordereau = async (assId, ids) => {
    const d = D(); const t = d.tiers[assId]; const V = ids.map(i => d.visites[i]);
    const tot = V.reduce((s, v) => s + E.num(v.partAss), 0);
    const x = await U.modal({ title: "Bordereau · " + t.nom, sub: V.length + " visite(s) · " + U.m(tot), w: 520, fields: [{ k: "date", l: "Date du bordereau", t: "date", v: E.today(), req: 1, w: "half" }, { k: "periode", l: "Période", v: new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" }), w: "half" }], ok: "Établir et comptabiliser" });
    if (!x) return;
    const lignes = []; for (const v of V) { const p = patient(v.patient); for (const l of repartir(v, v.taux)) if (l.ass > 0) lignes.push({ des: v.num + " · " + nomPat(p) + (p.matricule ? " (" + p.matricule + ")" : "") + " · " + l.des, qte: 1, pu: l.ass, compte: l.compte, section: l.section }); }
    const f = M.facturer({ tiers: assId, date: x.date, echeance: E.addDays(x.date, E.num(t.delai) || 45), objet: "Bordereau tiers payant · " + x.periode, lignes, origine: { type: "bordereau", visites: ids }, notes: "Soins aux assurés et adhérents, part prise en charge selon la convention" + (t.convention ? " n° " + t.convention : "") + "." });
    for (const v of V) S.put("visites", { ...d.visites[v.id], bordereau: f.id });
    U.toast("Bordereau " + f.num + " comptabilisé : " + U.m(E.facTotaux(d, f).net) + "."); imprimerBordereau(f.id); A.route();
  };
  const imprimerBordereau = fid => { const d = D(), f = d.factures[fid], t = d.tiers[f.tiers]; const V = (f.origine.visites || []).map(i => d.visites[i]).filter(Boolean);
    U.imprimer("Bordereau " + f.num, `<h2>Bordereau de facturation · tiers payant</h2><p>Facture ${U.esc(f.num)} du ${U.d(f.date)} · ${U.esc(f.objet)}</p><p>Organisme : <b>${U.esc(t.nom)}</b>${t.convention ? " · convention " + U.esc(t.convention) : ""}</p>
      <table><tr><th>Date</th><th>Visite</th><th>Patient</th><th>N° d'adhérent</th><th class="r">Total des soins</th><th class="r">Taux</th><th class="r">Part de l'organisme</th></tr>${V.map(v => { const p = patient(v.patient) || {}; return `<tr><td>${U.d(v.date)}</td><td>${U.esc(v.num)}</td><td>${U.esc(nomPat(p))}</td><td>${U.esc(p.matricule || "")}</td><td class="r">${U.m(v.total)}</td><td class="r">${E.num(v.taux)} %</td><td class="r">${U.m(v.partAss)}</td></tr>`; }).join("")}
      <tr class="tot"><td colspan="6">Total à payer</td><td class="r">${U.m(E.facTotaux(d, f).net)}</td></tr></table><p class="mut">Soins exonérés de TVA (CGI art. 229).</p><p style="margin-top:30px">Pour la clinique, le responsable</p>`); };

  // ================= TARIFS ET PARAMÈTRES =================
  const praForm = async (id) => { const old = id ? D().praticiens[id] : null; let cree = null;
    await U.modal({ title: old ? old.nom : "Nouveau praticien", w: 560, fields: [{ k: "nom", l: "Nom (ex. Dr KOUDJO Paul)", v: old && old.nom, req: 1, w: "full" }, { k: "specialite", l: "Spécialité ou fonction", v: old && old.specialite, w: "half" }, { k: "tel", l: "Téléphone", v: old && old.tel, w: "half" }, { k: "ordre", l: "N° d'inscription à l'Ordre", v: old && old.ordre, w: "half" }, { k: "actif", l: "En activité", t: "chk", v: old ? old.actif !== false : true, w: "half" }],
      onSave: v => { cree = S.put("praticiens", { ...(old || {}), ...v }).id; } }); return cree; };
  const tarForm = async (id) => { const old = id ? D().tarifs[id] : null; let cree = null;
    await U.modal({ title: old ? old.lib : "Nouvel acte ou tarif", w: 680, fields: [{ k: "id", l: "Code", v: old && old.id, req: 1, ro: !!old, w: "q" }, { k: "lib", l: "Libellé", v: old && old.lib, req: 1, w: "tq" }, { k: "cat", l: "Catégorie", t: "sel", o: Object.entries(CAT).map(([v, t]) => ({ v, t })), v: old ? old.cat : "acte", w: "half" }, { k: "prix", l: "Prix", t: "num", v: old ? old.prix : "", req: 1, w: "q" },
      { k: "service", l: "Service", t: "sel", o: M.sections().map(s => ({ v: s.id, t: s.lib })), v: old ? old.service : "CONS", w: "q" }, { k: "compte", l: "Compte de produit", t: "compte", v: old ? old.compte : "706", req: 1, w: "half" }, { k: "actif", l: "Actif", t: "chk", v: old ? old.actif !== false : true, w: "half" }],
      onSave: v => { const code = v.id.toUpperCase().replace(/\s+/g, ""); if (!old && D().tarifs[code] && !D().tarifs[code]._del) return "Ce code existe déjà."; if (!(E.num(v.prix) >= 0)) return "Prix invalide."; if (!/^7/.test(v.compte)) return "Le compte de produit doit être en classe 7.";
        cree = S.put("tarifs", { ...(old || {}), ...v, id: code, prix: E.num(v.prix) }).id; } }); return cree; };
  P.tar = { render(host) {
    preparer(); const d = D(); const st = P._tar || (P._tar = { o: "tar" });
    const tabs = [["tar", "Actes et tarifs"], ["pra", "Praticiens"], ["ass", "Assurances et mutuelles"]];
    let corps = "", btns = "";
    host.innerHTML = A.entete("Tarifs et paramètres de la clinique", "Actes facturés, praticiens, assurances et lits", "") + `<div class="tabs">${tabs.map(([k, t]) => `<button class="${st.o === k ? "on" : ""}" data-tab="${k}">${t}</button>`).join("")}<button data-act="lits">Lits et chambres</button></div><div class="tbtns" id="tbb"></div><div id="tb"></div>`;
    let T;
    if (st.o === "tar") { btns = [U.btn("+ Acte", "pri", "nt"), U.btn("Modifier", "sec", "et"), U.btn("Augmenter les prix", "sec", "aug")].join("");
      T = U.table(host.querySelector("#tb"), { titre: "tarifs", rows: S.vals("tarifs").map(t => ({ id: t.id, lib: t.lib, cat: CAT[t.cat] || t.cat, service: (d.sections[t.service] || {}).lib || t.service, compte: t.compte, prix: E.num(t.prix), actif: t.actif !== false })), sort: 2, chips: [{ t: "Tous" }, ...Object.entries(CAT).map(([k, l]) => ({ t: l, f: r => r.cat === l }))],
        cols: [{ k: "id", t: "Code", mono: 1 }, { k: "lib", t: "Acte" }, { k: "cat", t: "Catégorie" }, { k: "service", t: "Service" }, { k: "compte", t: "Compte", mono: 1 }, { k: "prix", t: "Prix", al: "r", f: r => U.m(r.prix) }, { k: "actif", t: "Actif", al: "c", f: r => r.actif ? "✓" : "" }], onOpen: id => tarForm(id).then(x => x && A.route()) }); }
    if (st.o === "pra") { btns = [U.btn("+ Praticien", "pri", "np"), U.btn("Modifier", "sec", "ep")].join("");
      T = U.table(host.querySelector("#tb"), { titre: "praticiens", rows: S.vals("praticiens").map(x => ({ id: x.id, nom: x.nom, sp: x.specialite || "", tel: x.tel || "", ordre: x.ordre || "", n: visites().filter(v => v.praticien === x.id && v.date.startsWith(M.mois())).length, actif: x.actif !== false })),
        cols: [{ k: "nom", t: "Praticien" }, { k: "sp", t: "Spécialité" }, { k: "tel", t: "Téléphone" }, { k: "ordre", t: "N° Ordre" }, { k: "n", t: "Visites du mois", al: "r" }, { k: "actif", t: "Actif", al: "c", f: r => r.actif ? "✓" : "" }], onOpen: id => praForm(id).then(x => x && A.route()), empty: "Aucun praticien." }); }
    if (st.o === "ass") { btns = [U.btn("+ Assurance", "pri", "na"), U.btn("Modifier", "sec", "ea")].join("");
      T = U.table(host.querySelector("#tb"), { titre: "assurances", rows: assureurs().map(t => ({ id: t.id, nom: t.nom, taux: E.num(t.taux), delai: E.num(t.delai), conv: t.convention || "", n: S.vals("patients").filter(p => p.assureur === t.id).length, du: S.vals("factures").filter(f => f.tiers === t.id && f.statut === "Comptabilisée").reduce((s, f) => s + E.facReste(d, f), 0) })),
        cols: [{ k: "nom", t: "Organisme" }, { k: "taux", t: "Taux par défaut", al: "r", f: r => r.taux + " %" }, { k: "delai", t: "Délai (j)", al: "r" }, { k: "conv", t: "Convention" }, { k: "n", t: "Patients", al: "r" }, { k: "du", t: "Reste dû", al: "r", f: r => U.m(r.du) }], onOpen: id => assForm(id).then(x => x && A.route()), empty: "Aucune assurance." }); }
    host.querySelector("#tbb").innerHTML = btns;
    host.onclick = e => A.action(async () => { const tb = e.target.closest("[data-tab]"); if (tb) { st.o = tb.dataset.tab; return A.route(); }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "lits") return litsForm(); if (a === "nt") { if (await tarForm()) A.route(); return; } if (a === "np") { if (await praForm()) A.route(); return; } if (a === "na") { if (await assForm()) A.route(); return; }
      if (a === "aug") { const x = await U.modal({ title: "Augmenter les prix", w: 460, fields: [{ k: "pct", l: "Augmentation (%)", t: "num", req: 1, w: "half" }, { k: "arr", l: "Arrondi à", t: "sel", o: ["1", "50", "100", "500"], v: "100", w: "half" }], ok: "Appliquer à tous les actes" }); if (!x) return; const k = 1 + E.num(x.pct) / 100, ar = +x.arr; for (const t of S.vals("tarifs")) S.put("tarifs", { ...t, prix: Math.round(E.num(t.prix) * k / ar) * ar }, { silent: true }); S.audit("Modification", "tarifs", { id: "lot", lib: "Prix augmentés de " + x.pct + " %" }); return A.route(); }
      const id = T && T.one(); if (!id) throw new Error("Sélectionnez une ligne.");
      if (a === "et" && await tarForm(id)) A.route(); if (a === "ep" && await praForm(id)) A.route(); if (a === "ea" && await assForm(id)) A.route(); });
  } };

  // ---------- enregistrement de l'espace ----------
  M.reg({ id: "sante", secteurs: ["sante"],
    groupe: ["san", "Clinique", ICO, [["#", "Accueil des patients"], ["pat", "Patients"], ["rdv", "Rendez-vous"], ["vis", "Consultations et soins"], ["hos", "Hospitalisation"], ["#", "Services médico-techniques"], ["lab", "Laboratoire et imagerie"], ["phm", "Pharmacie"], ["#", "Facturation"], ["cai", "Caisse"], ["ven", "Factures et avoirs"], ["vnn", "Factures à normaliser"], ["tpy", "Tiers payant"], ["tar", "Tarifs et paramètres"]]],
    // 3.42 : une clinique ne voit pas les menus d'un commerce (comptoir, commandes, portail, projets) : tout se fait depuis le patient
    menus: { masquer: ["gven", "prj", "cli", "cmc", "prs"], titres: { gmag: "Stock et pharmacie", gach: "Approvisionnement", ges: "Fournisseurs et e-MECeF" } },
    roles: { "Médecin": ["acc", "pat", "rdv", "vis", "hos", "lab", "phm", "txt", "syn"], "Infirmier": ["acc", "pat", "rdv", "vis", "hos", "lab", "txt", "syn"], "Laborantin": ["acc", "lab", "txt", "syn"],
      "Pharmacien": ["acc", "phm", "pat", "vis", "stk", "ach", "txt", "syn"], "Accueil et caisse": ["acc", "pat", "rdv", "vis", "hos", "cai", "txt", "syn"],
      "Caissier": ["pat", "vis", "cai"], "Comptable": ["pat", "vis", "hos", "cai", "tpy", "tar", "phm"], "Aide-comptable": ["cai", "tpy"], "Auditeur": ["cai", "tpy", "tar"] },
    bases: { pat: ["CGI art. 229", "AUDCIF pièce justificative"], vis: ["CGI art. 229", "SYSCOHADA 706 services vendus", "pièce justificative"], hos: ["CGI art. 229", "SYSCOHADA 706 services vendus"], lab: ["CGI art. 229"], phm: ["CGI art. 229", "stocks inventaire permanent"], cai: ["CGI art. 127", "pièce justificative", "brouillard de caisse"], tpy: ["CGI art. 229", "créances clients", "SYSCOHADA 411 clients"], tar: ["CGI art. 229", "SYSCOHADA 706 services vendus"] },
    accueil, lier });
  M.sante = { lignesVisite, repartir, totalVisite, facturerVisite, preparer, nuits };
})();

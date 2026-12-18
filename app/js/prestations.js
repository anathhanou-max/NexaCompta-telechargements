/* NexaCompta — catalogue des prestations achetées (études, gardiennage, nettoyage, communication, informatique, événements…).
   Chaque prestation renvoie à une NATURE du logiciel (SCAN.CAT), jamais directement à un numéro : le compte suit donc le référentiel du dossier,
   et le compte retenu par le dossier pour cette nature. Les cas où la même facture va ailleurs sont donnés avec leur condition.
   Sources : SYSCOHADA révisé, commentaires des comptes 60 (6057 et 6058 : biens et services sous-traités qui entrent dans le cycle de production ;
   621 : les autres achats de sous-traitance), 62 et 63 (6327, 6324, 637) ; Guide d'application p. 98 (recherche et développement), p. 104 (marques),
   p. 105-106 (logiciels), p. 107 (sites internet), p. 234-235 (personnel extérieur, gardien). */
(function () {
  const P = window.PRESTATIONS = {};
  // cas particuliers : [nature, condition, compte imposé (facultatif)]
  const CAS = {
    prod: ["etudes_prestations", "Le travail entre dans ce que vous produisez ou vendez à vos clients"],
    st: ["sous_traitance", "Vous confiez à un tiers une activité que votre entreprise fait normalement elle-même"],
    bat: ["immo_en_cours", "L'étude concerne une construction ou un aménagement que vous faites réaliser : elle s'ajoute au coût du bien"],
    regl: ["honoraires", "Le prestataire exerce une profession réglementée (architecte, géomètre-expert, avocat, notaire, expert-comptable)"],
    log: ["immo_logiciel", "Le logiciel est créé pour vous et servira plusieurs années"],
    logc: ["autres_services", "Simple correction, petite adaptation ou étude préalable : charge de l'exercice"],
    site: ["autres_services", "Simple mise à jour, ou site qui ne remplit pas les conditions d'une immobilisation"],
    maint: ["maintenance", "Contrat de maintenance régulier"],
    neuf: ["immo_informatique", "L'installation concerne un matériel neuf immobilisé : elle s'ajoute à son coût"],
    nomme: ["interim", "La personne est désignée par son nom au contrat et mise à votre disposition par une autre entreprise"],
    entr: ["nettoyage", "Vous classez le nettoyage en entretien des locaux : gardez alors ce choix d'un exercice à l'autre", "6241"],
    pub: ["relations_publiques", "Le travail sert à votre publicité ou à votre image"],
    impr: ["imprimes", "La facture porte sur l'impression ou la fourniture des supports"],
    com: ["commissions", "Le prestataire est payé au pourcentage des ventes réalisées"],
    rep: ["reception", "La facture porte sur le repas, le cocktail ou l'accueil des invités"],
    loc: ["location_materiel", "Vous louez seulement le matériel, sans technicien"],
    form: ["formation", "Il s'agit d'une action de formation du personnel"],
    actes: ["frais_actes", "La facture porte sur des frais d'actes, de greffe ou de contentieux"],
    dev: ["etudes", "Phase de recherche : toujours en charge. Les frais de développement peuvent être immobilisés (211) si les conditions du SYSCOHADA sont réunies"],
    emp: ["recrutement", "Elle sert à recruter"],
  };
  // [domaine, nature par défaut, cas du groupe, libellés « libellé|nature|cas,cas »]
  const G = [
    ["Études et analyses", "etudes", "prod", `Étude de marché;Étude de faisabilité;Étude de rentabilité;Étude économique;Étude financière;Étude technique||prod,bat;Étude de conception||prod,bat;Étude d'impact environnemental||prod,bat;Étude environnementale et sociale||prod,bat;Étude de risques;Étude de projet;Étude de développement;Étude stratégique;Étude organisationnelle;Étude démographique;Étude statistique;Étude géographique;Étude commerciale;Étude de satisfaction clientèle;Étude de concurrence;Étude de positionnement;Étude de rentabilité d'investissement;Étude de modernisation;Étude d'optimisation;Étude de restructuration`],
    ["Études techniques et ingénierie", "etudes", "prod,bat", `Étude architecturale||regl,bat,prod;Étude topographique||regl,bat,prod;Étude géotechnique;Étude géologique;Étude hydrologique;Étude hydraulique;Étude de structure;Étude de génie civil;Étude électrique;Étude énergétique;Étude de plomberie;Étude de climatisation;Étude de sécurité incendie;Étude de dimensionnement;Étude de conception industrielle;Étude de faisabilité technique;Étude de diagnostic technique;Étude de conformité technique;Étude de maintenance industrielle;Conception de plan technique;Conception architecturale||regl,bat,prod;Conception de plan d'aménagement||regl,bat,prod`],
    ["Études informatiques et numériques", "etudes", "prod", `Étude de réseaux informatiques;Étude de réseau informatique;Étude de système informatique;Étude de développement logiciel||prod,log;Étude de conception d'application||prod,log;Étude de système d'information;Étude de cybersécurité;Étude de migration informatique;Étude de base de données;Étude de digitalisation;Étude d'automatisation;Étude d'architecture informatique;Audit technique informatique|autres_services;Audit de sécurité informatique|autres_services;Analyse de données;Traitement statistique de données`],
    ["Enquêtes et recherches", "etudes", "prod", `Enquête de terrain;Enquête commerciale;Enquête commerciale externalisée;Enquête de satisfaction;Enquête socio-économique;Enquête démographique;Enquête statistique;Enquête de consommation;Enquête de clientèle;Collecte de données;Traitement de données;Recherche documentaire;Recherche scientifique||dev;Recherche appliquée||dev;Recherche opérationnelle||dev;Analyse de résultats d'enquête`],
    ["Conception et prestations intellectuelles", "etudes", "prod", `Conception de projet;Élaboration de cahier des charges;Élaboration de dossier technique;Élaboration de document de projet;Élaboration de rapport d'étude;Élaboration de rapport technique;Élaboration de dossier de faisabilité;Élaboration de plan stratégique|autres_services;Élaboration de plan opérationnel|autres_services;Élaboration de manuel de procédures|autres_services|regl`],
    ["Gardiennage et sécurité", "autres_services", "nomme", `Prestation de gardiennage;Gardiennage des locaux;Surveillance des locaux;Surveillance de chantier||nomme,prod;Surveillance de magasin;Surveillance de parking;Surveillance de site industriel;Service de sécurité privée;Contrôle d'accès;Surveillance d'événements;Rondes de sécurité`],
    ["Services administratifs", "autres_services", "nomme", `Assistance administrative;Secrétariat externalisé;Assistance de direction;Gestion documentaire;Classement de documents;Archivage externalisé;Saisie de documents;Retranscription de documents;Gestion de courrier;Gestion de courrier externalisée;Assistance à la rédaction;Traitement administratif de dossiers;Numérisation de documents;Gestion de dossiers administratifs;Assistance aux formalités administratives||actes;Permanence téléphonique externalisée;Permanence de réception;Accueil des visiteurs;Gestion de standard téléphonique`],
    ["Nettoyage, hygiène et espaces verts", "nettoyage", "entr", `Nettoyage de bureaux;Nettoyage des locaux;Nettoyage de locaux professionnels;Nettoyage de magasins;Nettoyage de bâtiments;Nettoyage de vitres;Nettoyage de façades;Nettoyage de parkings;Nettoyage de chantiers||prod,entr;Nettoyage industriel;Nettoyage après travaux||bat,entr;Désinfection de locaux;Dératisation;Désinsectisation;Désherbage;Entretien d'espaces verts`],
    ["Communication et création", "relations_publiques", "prod", `Création graphique||prod,impr;Conception de logo;Création d'affiches|imprimes|pub;Création de visuels publicitaires;Conception de brochures|imprimes|pub;Conception de dépliants|imprimes|pub;Création de catalogues|imprimes|pub;Création de supports de communication||prod,impr;Photographie professionnelle;Reportage photographique;Montage vidéo;Production audiovisuelle;Réalisation de vidéos institutionnelles;Animation graphique;Conception de présentations professionnelles|autres_services|pub;Gestion de réseaux sociaux;Community management`],
    ["Informatique et numérique", "autres_services", "maint", `Assistance informatique ponctuelle;Assistance technique informatique;Développement informatique externalisé|immo_logiciel|logc,prod;Développement d'une application spécifique|immo_logiciel|logc,prod;Conception de système informatique|immo_logiciel|logc,prod;Conception de base de données|immo_logiciel|logc,prod;Création d'un site internet|immo_site_internet|site;Configuration informatique||neuf,maint;Installation d'un système informatique||neuf,maint;Paramétrage d'un logiciel||log,maint;Intégration de données||log;Migration de données||log;Gestion de contenu numérique||pub;Administration de site internet;Modération de plateformes numériques||pub;Contrat de maintenance informatique|maintenance|-;Abonnement à un logiciel|logiciel|log`],
    ["Commercial et marketing", "relations_publiques", "com", `Prospection commerciale externalisée|autres_services|com;Recherche de clients|autres_services|com;Téléprospection|autres_services|com;Qualification de prospects|autres_services|com;Assistance à la vente|autres_services|com,nomme;Accompagnement commercial|autres_services|com;Assistance au développement commercial|autres_services|com;Animation commerciale;Promotion commerciale;Présentation de produits;Démonstration commerciale;Gestion de campagnes commerciales;Mise en relation commerciale|commissions|-;Commission d'apporteur d'affaires|commissions|-`],
    ["Événements", "relations_publiques", "rep,prod", `Organisation de conférences|seminaires|rep,form;Organisation de séminaires|seminaires|rep,form;Organisation de réunions professionnelles|seminaires|rep;Organisation de cérémonies||rep;Organisation de salons|foires|-;Organisation d'expositions|foires|-;Participation à une foire|foires|-;Location de stand|foires|-;Coordination événementielle;Animation événementielle;Décoration événementielle;Assistance logistique événementielle;Gestion des inscriptions à un événement;Prestation de maître de cérémonie;Animation de manifestations;Prestation de sonorisation||loc,prod;Prestation d'éclairage événementiel||loc,prod;Prestation de régie événementielle||loc,prod`],
    ["Traduction et rédaction", "autres_services", "pub", `Traduction de documents||regl;Traduction technique||-;Traduction commerciale;Traduction administrative||-;Interprétation simultanée||-;Interprétation consécutive||-;Rédaction de rapports||-;Rédaction de contenus;Rédaction de comptes rendus||-;Correction de documents||-;Relecture professionnelle||-;Mise en forme de documents||-;Transcription audio||-;Transcription vidéo||-;Révision linguistique||-`],
    ["Gestion externalisée", "autres_services", "st", `Gestion administrative externalisée||nomme;Gestion de dossiers clients;Gestion de dossiers fournisseurs;Gestion de correspondances||-;Gestion de réservations;Gestion de réclamations;Gestion de centre d'appels|sous_traitance|-;Assistance clientèle externalisée|sous_traitance|-;Service après-vente externalisé|sous_traitance|-;Gestion de plateforme de services;Assistance opérationnelle;Coordination de prestataires||bat;Suivi administratif de projets||-`],
    ["Ressources humaines", "autres_services", "form", `Assistance au recrutement|recrutement|-;Présélection de candidats|recrutement|-;Évaluation de candidats|recrutement|-;Organisation d'entretiens|recrutement|-;Accompagnement professionnel;Coaching professionnel;Coaching de dirigeants;Évaluation des compétences||form,emp;Assistance à la gestion du personnel||regl;Conseil en organisation du travail;Formation du personnel|formation|-;Personnel intérimaire|interim|-;Personnel détaché par une autre entreprise|interim|-|6372`],
    ["Services divers", "autres_services", "nomme", `Assistance personnelle professionnelle;Conciergerie d'entreprise;Assistance à la clientèle;Assistance à l'organisation de déplacements;Gestion de réservations professionnelles;Assistance logistique ponctuelle;Prestation de médiation non réglementée||-;Service de coordination opérationnelle`],
    ["Professions réglementées et actes", "honoraires", "-", `Honoraires d'expert-comptable;Honoraires de commissaire aux comptes;Honoraires d'avocat||actes;Honoraires de notaire||actes;Honoraires d'architecte||bat;Honoraires de géomètre-expert||bat;Frais d'huissier|frais_actes;Frais de greffe|frais_actes`],
  ];
  // pourquoi ce compte
  const RAISON = {
    etudes: "Étude ou recherche utilisée par l'entreprise elle-même : compte des études et recherches. Le 6057 est réservé aux études et services qui entrent dans le cycle de production.",
    autres_services: "Rémunération d'un prestataire extérieur qui n'exerce pas une profession réglementée et dont le personnel n'est pas mis à votre disposition.",
    nettoyage: "Service d'un prestataire extérieur. Le SYSCOHADA ne cite pas expressément le nettoyage ; certains comptables le classent en entretien des locaux. Choisissez une fois et gardez la même règle.",
    relations_publiques: "Dépense de communication ou d'image : publicité, publications et relations publiques.",
    imprimes: "Catalogues et imprimés publicitaires : ils ont leur propre compte.",
    foires: "Foires, salons et expositions : ils ont leur propre compte.",
    seminaires: "Colloques, séminaires et conférences : ils ont leur propre compte.",
    immo_logiciel: "Logiciel créé pour l'entreprise et utilisé plusieurs années : immobilisation. L'étude préalable et l'analyse des besoins restent en charge.",
    immo_site_internet: "Site internet qui remplit les conditions d'une immobilisation. Les études préalables et le référencement restent en charge.",
    sous_traitance: "Activité de l'entreprise confiée à un tiers : sous-traitance générale.",
    commissions: "Rémunération d'un intermédiaire sur les ventes.",
    recrutement: "Frais engagés pour recruter : ils ont leur propre compte.",
    formation: "Formation du personnel : elle a son propre compte.",
    interim: "Personnel extérieur : ce compte est viré en charges de personnel à la clôture.",
    honoraires: "Honoraires d'une profession réglementée.",
    frais_actes: "Frais d'actes et de contentieux.",
    maintenance: "Contrat de maintenance.",
    logiciel: "Redevance pour l'utilisation d'un logiciel.",
  };
  const norme = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, " ").trim();
  P.norme = norme;
  const BASE = []; const baseVus = new Map();
  for (const [g, cat, cas, txt] of G) for (const x of txt.split(";")) {
    const [l, c, k, cpt] = x.split("|"); const id = norme(l).replace(/ /g, "-"); if (baseVus.has(id)) throw new Error("Prestation en double : " + l);
    const p = { id, l, g, cat: c || cat, cas: (k || cas).split(",").filter(y => CAS[y] && CAS[y][0] !== (c || cat) || y === "entr"), n: norme(l) }; if (cpt) p.cpt = cpt; baseVus.set(id, p); BASE.push(p);
  }
  // catalogue livré avec le logiciel + modifications de l'administrateur (ajout, correction, retrait), reçues du serveur
  let liste = BASE, vus = baseVus, CLES = [];
  P.CAS = CAS; P.BASE = BASE;
  P.parId = id => vus.get(id) || null;
  P.estBase = id => baseVus.has(id);
  P.appliquer = (mods) => {
    const m = new Map((Array.isArray(mods) ? mods : []).filter(x => x && typeof x.id === "string").map(x => [x.id, x]));
    const L = [];
    for (const b of BASE) { const x = m.get(b.id); if (!x) { L.push(b); continue; } if (x.retire) continue;
      const cat = x.cat || b.cat, l = x.l || b.l; const p = { ...b, l, g: x.g || b.g, cat, n: norme(l), perso: 1, cas: cat === b.cat ? b.cas : [] }; if (x.cpt) p.cpt = x.cpt; else if (x.cat && x.cat !== b.cat) delete p.cpt; L.push(p); }
    for (const x of m.values()) if (!baseVus.has(x.id) && !x.retire && x.l && x.cat) { const p = { id: x.id, l: x.l, g: x.g || "Autres prestations", cat: x.cat, cas: [], n: norme(x.l), perso: 1, ajout: 1 }; if (x.cpt) p.cpt = x.cpt; L.push(p); }
    liste = L; vus = new Map(L.map(p => [p.id, p])); P.liste = L;
    P.domaines = [...new Set([...G.map(x => x[0]), ...L.map(p => p.g)])];
    CLES = L.map(p => [" " + mots(p.n).join(" ") + " ", p]).filter(([k]) => k.trim().includes(" ") || k.trim().length >= 10).sort((a, b) => b[0].length - a[0].length);
  };
  // réservé : l'administrateur du logiciel, et les comptes qu'il a autorisés depuis « Gestion des comptes »
  P.visible = () => !!((window.APP && APP.estAdmin && APP.estAdmin()) || (window.STORE && STORE.app && STORE.app.catalogue && STORE.app.catalogue.droit === true && STORE.session && STORE.app.catalogue.email === STORE.session.email));
  P.raison = x => RAISON[x.cat] || "";
  P.nuances = p => (p.cas || []).map(k => ({ cat: CAS[k][0], si: CAS[k][1], cpt: CAS[k][2] }));
  // le catalogue suit le SYSCOHADA (et le SYCEBNL) ; PCG : mêmes natures, comptes du PCG. Autres référentiels : non proposé.
  P.disponible = D => !!D && ["SYSCOHADA", "SYCEBNL", "PCG", "PCGMG", "", undefined].includes(D.ref);
  P.ouvert = D => P.disponible(D) && P.visible();
  P.compte = (D, x) => { const E = window.ENGINE; if (x.cpt && ["SYSCOHADA", "SYCEBNL", "", undefined].includes(D.ref) && (E.compte(D, x.cpt) || E.parentConnu(D, x.cpt))) return x.cpt; return window.SCAN.compteCat(D, x.cat); };
  const VIDES = new Set(["de", "des", "du", "d", "la", "le", "les", "l", "un", "une", "a", "au", "aux", "et", "en", "pour", "sur", "par"]);
  const mots = n => n.split(" ").filter(m => m && !VIDES.has(m));
  // recherche : tous les mots tapés doivent se trouver dans la prestation, son domaine ou sa nature (fautes d'accent sans effet, singulier ou pluriel)
  P.chercher = (q, g) => { const Q = mots(norme(q)).map(m => m.length > 4 ? m.replace(/(s|x)$/, "") : m);
    return liste.map(p => { if (g && p.g !== g) return null; if (!Q.length) return [p, 0]; const z = p.n, z2 = z + " " + norme(p.g); if (!Q.every(m => (" " + z2).includes(" " + m))) return null; return [p, Q.every(m => (" " + z).includes(" " + m)) ? (z.startsWith(Q[0]) ? 3 : 2) : 1]; })
      .filter(Boolean).sort((a, b) => b[1] - a[1]).map(x => x[0]); };
  // prestation écrite en toutes lettres dans le texte d'une pièce : la plus longue l'emporte ; les mots se suivent (mots de liaison ignorés)
  P.appliquer([]);
  P.trouver = texte => { for (const ligne of String(texte || "").split(/\n/)) { const t = " " + mots(norme(ligne)).join(" ") + " "; for (const [k, p] of CLES) if (t.includes(k)) return p; } return null; };

  // ---------- écran et fenêtre de choix ----------
  const Pg = window.PAGES, U = window.UI, A = window.APP; if (!Pg || !U || !A || !U.modal) return;
  const E = window.ENGINE, S = window.STORE; const D = () => S.cur;
  const ligneCompte = c => `<b class="mono">${U.esc(c)}</b> ${U.esc(E.libCompte(D(), c) || "")}`;
  const garantir = c => { if (!(E.compteValide(D(), c) || S.creerSousCompte(c))) throw new Error("Compte inconnu : " + c); return c; };
  // fiche : compte, raison, cas particuliers ; choisir = true pour renvoyer un compte à la saisie en cours
  const ficheHtml = (p, choisir) => { const c = P.compte(D(), p), def = window.SCAN.compteCatDefaut(D(), p.cat);
    const cas = [{ cat: p.cat, cpt: p.cpt, si: "Cas habituel", ppal: 1 }, ...P.nuances(p)];
    return `<p class="mut sm">${U.esc(p.g)}</p><p>${U.esc(P.raison(p))}</p>${c !== def && !p.cpt ? `<div class="banner info">Ce dossier utilise le compte ${U.esc(c)} pour cette nature (compte habituel : ${U.esc(def)}).</div>` : ""}
      <div class="prcas">${cas.map((x, i) => { const cc = P.compte(D(), x); return `<${choisir ? "button type=\"button\" data-act=\"cas:" + i + "\"" : "div"} class="prc ${i ? "" : "on"}"><span>${U.esc(x.si)}</span><span>${ligneCompte(cc)}</span></${choisir ? "button" : "div"}>`; }).join("")}</div>
      <p class="mut sm">Le compte dépend de la nature réelle du service, pas du seul mot de la facture. En cas de doute, demandez à votre expert-comptable.</p>`; };
  const casDe = (p, i) => i ? P.nuances(p)[i - 1] : p;
  Pg.prestationChoisir = async (q0) => {
    if (!P.visible()) throw new Error("Le catalogue des prestations n'est pas ouvert pour ce compte.");
    if (!P.disponible(D())) throw new Error("Le catalogue des prestations suit le SYSCOHADA, le SYCEBNL et le PCG : il n'est pas proposé pour ce référentiel.");
    const res = (q) => { const L = P.chercher(q).slice(0, 60); return L.length ? L.map(p => `<button type="button" class="prl" data-act="voir:${p.id}"><span>${U.esc(p.l)}<small class="mut">${U.esc(p.g)}</small></span><b class="mono">${U.esc(P.compte(D(), p))}</b></button>`).join("") : `<p class="mut">Aucune prestation trouvée. Essayez un seul mot, ou choisissez le compte dans le plan comptable.</p>`; };
    let choix = null;
    await U.modal({ title: "Catalogue des prestations", sub: "Cherchez le service facturé : le compte est proposé, avec les cas particuliers", w: 680, confirmClose: false, btns: [["Annuler", "sec", "cancel"]],
      html: `<input class="prq" placeholder="ex. gardiennage, étude, logo, traduction" aria-label="Chercher une prestation" autocomplete="off" value="${U.esc(q0 || "")}"><div class="prliste">${res(q0 || "")}</div>`,
      onOpen: md => { const q = md.querySelector(".prq"), z = md.querySelector(".prliste"); q.addEventListener("input", () => { z.innerHTML = res(q.value); z.scrollTop = 0; }); },
      onAction: async (a, md, close) => { if (!a.startsWith("voir:")) return; const p = P.parId(a.slice(5)); if (!p) return;
        await U.modal({ title: p.l, w: 620, html: ficheHtml(p, true), btns: [["← Retour", "sec", "cancel"]], onAction: (b, m2, c2) => { if (!b.startsWith("cas:")) return; const x = casDe(p, +b.slice(4)); choix = { compte: garantir(P.compte(D(), x)), lib: p.l, cat: x.cat, id: p.id }; c2(true); } });
        if (choix) close(true); } });
    return choix;
  };
  // ---------- administrateur : ajout, correction, retrait (enregistré sur le serveur) ----------
  const envoyer = async (x) => { if (!A.estAdmin() || !window.SYNC || !SYNC.admin) throw new Error("Réservé à l'administrateur du logiciel, connecté à Internet.");
    const r = await SYNC.admin("catalogue_ecrire", x); S.app.catalogue = { droit: true, items: r.catalogue || [], le: new Date().toISOString(), email: S.session && S.session.email }; await S.saveApp(); P.appliquer(S.app.catalogue.items); };
  Pg.prestationEditer = async (p) => {
    const cats = Object.entries(window.SCAN.CAT).map(([k, c]) => ({ v: k, t: c.l })).sort((a, b) => a.t.localeCompare(b.t, "fr"));
    const v = await U.modal({ title: p ? "Modifier la prestation" : "Ajouter une prestation", sub: "Visible par tous les comptes autorisés", w: 600,
      fields: [{ k: "l", l: "Prestation", v: p ? p.l : "", w: "full" }, { k: "g", l: "Domaine", t: "sel", o: P.domaines.map(d => ({ v: d, t: d })).concat([{ v: "__nouveau", t: "Autre domaine…" }]), v: p ? p.g : P.domaines[0], w: "half" },
        { k: "gn", l: "Nouveau domaine (si « Autre domaine »)", v: "", w: "half" }, { k: "cat", l: "Nature (compte proposé selon le dossier)", t: "sel", o: cats, v: p ? p.cat : "etudes", w: "half" },
        { k: "cpt", l: "Compte imposé (facultatif)", v: p && p.cpt || "", ph: "ex. 6324", w: "half" }],
      onSave: v => { if (String(v.l || "").trim().length < 2) return "Indiquez la prestation."; if (v.g === "__nouveau" && !String(v.gn || "").trim()) return "Indiquez le nouveau domaine."; if (v.cpt && !/^[0-9]{2,12}$/.test(String(v.cpt).trim())) return "Le compte ne contient que des chiffres."; return true; } });
    if (!v) return false;
    const l = String(v.l).trim(), id = p ? p.id : "perso-" + norme(l).replace(/ /g, "-").slice(0, 60);
    if (!p && P.parId(id)) throw new Error("Cette prestation existe déjà dans le catalogue.");
    await envoyer({ id, l, g: v.g === "__nouveau" ? String(v.gn).trim() : v.g, cat: v.cat, cpt: String(v.cpt || "").trim() });
    U.toast(p ? "Prestation modifiée." : "Prestation ajoutée."); return true; };

  Pg.prs = { render(host, args) {
    if (!P.disponible(D())) { host.innerHTML = A.entete("Catalogue des prestations", "", "") + `<div class="card empty-big">Le catalogue suit le SYSCOHADA, le SYCEBNL et le PCG : il n'est pas proposé pour ce référentiel.</div>`; return; }
    if (!P.visible()) { host.innerHTML = A.entete("Catalogue des prestations", "", "") + `<div class="card empty-big">Le catalogue des prestations n'est pas ouvert pour ce compte.</div>`; return; }
    const adm = A.estAdmin();
    const ro = A.lectureSeule() || !A.peut("par"); const fixes = Object.entries(D().comptesNature || {}).filter(([k]) => window.SCAN.CAT[k]);
    host.innerHTML = A.entete("Catalogue des prestations", "Quel compte pour quel service acheté ? Cherchez, ouvrez la fiche, vérifiez le cas", U.btn("Ouvrir la fiche", "pri", "voir") + (ro ? "" : U.btn("Changer le compte pour ce dossier", "sec", "fixer")) + (adm ? U.btn("+ Ajouter", "sec", "ajouter") + U.btn("Modifier", "sec", "modifier") + U.btn("Retirer", "dan", "retirer") : "")) +
      (adm ? `<div class="banner info">Administrateur : vos ajouts, corrections et retraits s'appliquent à tous les comptes autorisés (onglet « Gestion des comptes », menu ⋮), à leur prochaine connexion.</div>` : "") +
      (fixes.length ? `<div class="banner info">Comptes propres à ce dossier : ${fixes.map(([k, c]) => U.esc(window.SCAN.CAT[k].l) + " → " + U.esc(c)).join(" ; ")}.</div>` : "") + `<div id="tb"></div>`;
    const T = U.table(host.querySelector("#tb"), { titre: "prestations", rows: P.liste.map(p => ({ ...p, compte: P.compte(D(), p), alt: P.nuances(p).map(x => P.compte(D(), x)).filter((c, i, t) => t.indexOf(c) === i).join(", ") })), chips: [{ t: "Toutes" }, ...P.domaines.map(g => ({ t: g, f: r => r.g === g }))],
      cols: [{ k: "l", t: "Prestation", f: r => U.esc(r.l) + (adm && r.ajout ? ' <span class="pill">ajoutée</span>' : adm && r.perso ? ' <span class="pill">modifiée</span>' : "") }, { k: "g", t: "Domaine" }, { k: "compte", t: "Compte", mono: 1 }, { k: "intitule", t: "Intitulé du compte", s: r => E.libCompte(D(), r.compte) || "", f: r => U.esc(E.libCompte(D(), r.compte) || "") }, { k: "alt", t: "Autres comptes selon le cas", mono: 1 }],
      onOpen: id => voir(id) });
    const voir = id => { const p = P.parId(id); if (p) U.modal({ title: p.l, w: 620, html: ficheHtml(p), btns: [["Fermer", "pri", "cancel"]] }); };
    host.querySelector(".tbtns").onclick = e => A.action(async () => { const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (adm && a === "ajouter") { if (await Pg.prestationEditer(null)) Pg.prs.render(host, args); return; }
      const p = P.parId(T.one()); if (!p) throw new Error("Sélectionnez une prestation.");
      if (adm && a === "modifier") { if (await Pg.prestationEditer(p)) Pg.prs.render(host, args); return; }
      if (adm && a === "retirer") { if (!(await U.confirm(`Retirer « ${p.l} » du catalogue de tous les comptes ? ${P.estBase(p.id) ? "Vous pourrez la remettre plus tard." : ""}`))) return;
        await envoyer({ id: p.id, retire: true }); U.toast("Prestation retirée."); Pg.prs.render(host, args); return; }
      if (a === "voir") return voir(p.id);
      if (p.cpt) throw new Error("Cette prestation suit un compte imposé par le SYSCOHADA (" + p.cpt + ").");
      const C = window.SCAN.CAT[p.cat], def = window.SCAN.compteCatDefaut(D(), p.cat);
      const v = await U.modal({ title: "Compte de ce dossier", sub: C.l, w: 560, html: `<p>Le choix s'applique à toutes les prestations de cette nature, au scanner et aux prochaines saisies de ce dossier seulement. Les écritures déjà passées ne changent pas.</p><p class="mut sm">Compte habituel : ${ligneCompte(def)}. Gardez le même compte d'un exercice à l'autre (permanence des méthodes).</p>`,
        fields: [{ k: "compte", l: "Compte à utiliser (vide : compte habituel)", t: "compte", v: (D().comptesNature || {})[p.cat] || "", w: "full" }],
        onSave: v => { const c = String(v.compte || "").trim().split(" ")[0]; if (!c) return true; if (!/^[26]/.test(c)) return "Choisissez un compte de charge (classe 6) ou d'immobilisation (classe 2)."; if (!(E.compteValide(D(), c) || E.parentConnu(D(), c))) return "Compte inconnu : " + c; return true; } });
      if (!v) return; const c = String(v.compte || "").trim().split(" ")[0]; const m = { ...(D().comptesNature || {}) }; if (c && c !== def) m[p.cat] = garantir(c); else delete m[p.cat];
      S.setMeta({ comptesNature: m }); U.toast(m[p.cat] ? "Compte " + c + " retenu pour ce dossier." : "Compte habituel rétabli."); Pg.prs.render(host, args); });
  } };
})();

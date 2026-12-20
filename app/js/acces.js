/* NexaCompta — qui peut ouvrir le logiciel.
   PC : l'éditeur l'installe avec sa clé USB (contrôle fait avant tout chargement, dans installateurs/windows/acces.cjs). Ici, le PC se déclare au serveur
   quand il est connecté : le compte pourra alors s'ouvrir sur un téléphone, et l'éditeur voit ses installations.
   Téléphone : seulement pour un compte déjà ouvert sur un PC autorisé. Le laissez-passer est signé par le serveur, puis fonctionne sans Internet.
   Les PC et téléphones installés avant l'arrivée de la clé continuent sans rien demander. */
(function () {
  const S = window.STORE, U = window.UI, A = window.APP, E = window.ENGINE, P = window.PAGES;
  const X = window.ACCES = {};
  const pont = () => (window.nexaNatif && nexaNatif.acces) || null;
  X.surTelephone = () => !!(window.NATIF && NATIF.estNatif());
  X.surPC = () => !!window.nexaNatif;
  // création de compte réservée à l'éditeur, au moment de l'installation : une clé USB d'installation valide doit être branchée
  X.cleEditeur = async () => { const p = pont(); if (!p || !p.usb) return (X._cle = false); try { return (X._cle = (await p.usb()).some(u => u.installation === "ok")); } catch (e) { return (X._cle = false); } };
  X.MSG_COMPTE = "La création d'un compte se fait uniquement lors de l'installation, par l'éditeur de NexaCompta, avec sa clé USB. Contactez-nous sur WhatsApp au +229 01 63 15 78 94.";
  const contact = () => { const c = window.NEXA_CONFIG || {}; return [c.contactTel, c.contactEmail].filter(Boolean).join(" · "); };

  // premier démarrage de cette version : un téléphone où un compte est déjà ouvert garde son accès
  X.demarrer = async () => { if (!X.surTelephone() || S.app.acces) return; const s = S.app.session; S.app.acces = { ancien: !!(s && s.compte && s.email && s.email !== "local") }; await S.saveApp(); };

  // ---------- téléphone ----------
  const passeValide = async (p, email) => !!p && !!p.payload && p.payload.type === "telephone" && p.payload.email === email && p.payload.appareil === S.app.device.id && (await LICENCE.verifierSignature(p)) !== false;
  // { ok } ou { refus : phrase à afficher }
  X.telephone = async () => {
    if (!X.surTelephone() || (S.app.acces && S.app.acces.ancien)) return { ok: true };
    const s = S.session || S.app.session || {}, email = String(s.email || "").toLowerCase(); const passes = (S.app.acces = S.app.acces || {}).passes = S.app.acces.passes || {};
    if (await passeValide(passes[email], email)) return { ok: true };
    if (!navigator.onLine) return { refus: "Connectez ce téléphone à Internet pour sa première ouverture. Ensuite, il fonctionnera aussi sans Internet." };
    let r; try { r = await SYNC.installation("telephone", { poste: S.app.device.id }); } catch (e) { return { refus: e.message }; }
    if (r.refuse) return { refus: "NexaCompta n'est pas encore installé sur un PC avec le compte " + email + ". Ouvrez d'abord ce compte sur le PC, connecté à Internet, puis réessayez ici.", pc: true };
    if (!(await passeValide(r, email))) return { refus: "Réponse du serveur refusée : réessayez dans quelques minutes." };
    passes[email] = r; await S.saveApp(); return { ok: true };
  };
  X.ecranTelephone = r => {
    document.body.className = "login-mode";
    U.$("#root").innerHTML = `<div class="login"><div class="lgl">${A.marque(true, A.slogan)}<h2>Ce téléphone n'est pas encore autorisé</h2><p>${U.esc(r.refus)}</p>${r.pc ? `<p class="mut">NexaCompta est installé sur les PC par son éditeur. Pour prendre rendez-vous : ${U.esc(contact())}</p>` : ""}
      ${U.btn("Réessayer", "pri wide", "encore")}<p class="mut sm" style="margin-top:14px"><a href="#" data-act="quitter">Utiliser un autre compte</a></p></div></div>`;
    U.$("#root").onkeydown = null;
    U.$("#root").onclick = async e => { const b = e.target.closest("[data-act]"); if (!b) return; e.preventDefault();
      if (b.dataset.act === "quitter") { S.session = null; S.app.session = null; await S.saveApp(); return A.ecranConnexion("in"); }
      b.disabled = true; const x = await X.telephone(); if (x.ok) return A.ecranDossiers(); X.ecranTelephone(x); U.toast("Toujours pas autorisé.", "err"); };
  };
  // garde des écrans : vrai si l'on peut continuer, sinon l'écran d'attente est affiché
  X.garde = async () => { const r = await X.telephone(); if (r.ok) return true; X.ecranTelephone(r); return false; };

  // ---------- PC ----------
  const sha = async t => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, "0")).join("");
  X.declarer = async () => {
    if (!X.surPC() || !navigator.onLine || !SYNC.cloud() || !S.session || !S.session.compte || !(S.app.sync || {}).token) return null;
    const e = pont() ? await pont().etat() : { ancien: true }; const ancien = !e.autorisation;
    const r = await SYNC.installation("poste", ancien ? { ancien: true, machine: e.machine || await sha("poste|" + S.app.device.id), nomPoste: e.nomPc || "" } : { autorisation: e.autorisation });
    // le PC est refermé seulement sur une réponse claire du serveur (PC bloqué par l'éditeur, clé révoquée) ; jamais sur une panne ni sans Internet
    if (r && (r.bloque || (r.refuse && !ancien)) && pont()) { U.toast(r.motif || "Ce PC a été bloqué par l'éditeur.", "err"); setTimeout(() => pont().retirer(), 3500); }
    return r;
  };

  // ---------- administration : clés USB et PC installés ----------
  const IDENTITE = () => [{ k: "mdp", l: "Votre mot de passe", t: "pwd", req: 1, w: "half" }, { k: "code", l: "Code d'authentification (6 chiffres)", req: 1, w: "half", ph: "123456" }];
  const jour = x => x ? new Date(x).toLocaleDateString("fr-FR") : "—";
  // PC de l'éditeur : sa clé USB d'installation reçoit d'elle-même la dernière version (Windows et Android) dès qu'elle est branchée
  X.suivreCle = () => { const p = pont(); if (!p || !p.cleMaj || X._suivi || !(window.APP && APP.estAdmin())) return; let occupe = false;
    const tour = async () => { if (occupe || !APP.estAdmin() || !navigator.onLine) return; occupe = true;
      try { const v = await p.cleMaj(true); if (!v || !v.cles || v.aJour || v.enCours) return;
        U.toast("Clé USB : copie de la version " + v.version + " en cours. Ne retirez pas la clé.");
        const r = await p.cleMaj(false); for (const x of (r && r.resultats) || []) x.erreur ? U.toast("Clé USB " + x.lettre + " : " + x.erreur, "err") : x.ajoutes.length && U.toast("Clé USB " + x.lettre + " à jour : version " + x.version + (x.retires.length ? ", ancienne version retirée" : "") + ".");
      } catch (e) { console.warn("Clé USB", e.message); } finally { occupe = false; } };
    X._suivi = setInterval(tour, 60000); setTimeout(tour, 8000); };

  X.carteAdmin = d => {
    if (!d) return `<div class="card"><div class="ch">Installations</div><p class="mut">Service non activé sur le serveur : lancez la mise à jour du serveur, puis rechargez.</p></div>`;
    const C = d.cles || [], L = d.postes || [];
    return `<div class="card"><div class="ch">Clés USB d'installation (${C.filter(c => !c.revoquee_le).length})</div><p class="mut sm">Un PC neuf ne s'ouvre qu'avec une de ces clés et son code secret. Gardez une deuxième clé en lieu sûr.</p><div style="overflow-x:auto"><table class="t"><thead><tr><th>Clé</th><th>Préparée le</th><th class="r">PC installés</th><th>État</th><th></th></tr></thead><tbody>${C.map(c => `<tr><td>${U.esc(c.nom)}</td><td>${jour(c.cree_le)}</td><td class="r">${+c.postes}</td><td>${c.revoquee_le ? U.pill("Révoquée") : U.pill("Actif")}</td><td class="r">${c.revoquee_le ? "" : `<button class="b dan sm" data-inst="revoquer_cle" data-iid="${U.esc(c.id)}" data-nom="${U.esc(c.nom)}">Clé perdue : révoquer</button>`}</td></tr>`).join("") || `<tr><td colspan="5" class="empty">Aucune clé préparée.</td></tr>`}</tbody></table></div><div class="actions">${U.btn("Préparer une clé USB", "pri", "cleusb")}</div></div>
      <div class="card"><div class="ch">PC installés (${L.length})</div><div style="overflow-x:auto"><table class="t"><thead><tr><th>Client</th><th>Téléphone</th><th>PC</th><th>Comptes ouverts</th><th>Installé le</th><th>Vu le</th><th>État</th><th></th></tr></thead><tbody>${L.map(p => `<tr><td>${U.esc(p.client || (p.ancien ? "Installé avant la clé" : "—"))}</td><td>${U.esc(p.tel || "—")}</td><td>${U.esc(p.nom_pc || "—")}</td><td style="white-space:normal">${U.esc((p.comptes || []).join(", ") || "—")}</td><td>${jour(p.installe_le)}</td><td>${jour(p.vu_le)}</td><td>${p.bloque_le ? U.pill("Bloqué") : U.pill("Actif")}</td><td class="r"><button class="b ${p.bloque_le ? "sec" : "dan"} sm" data-inst="${p.bloque_le ? "debloquer_pc" : "bloquer_pc"}" data-iid="${U.esc(p.machine)}" data-nom="${U.esc(p.client || p.nom_pc || "ce PC")}">${p.bloque_le ? "Débloquer" : "Bloquer"}</button></td></tr>`).join("") || `<tr><td colspan="8" class="empty">Aucun PC déclaré pour le moment.</td></tr>`}</tbody></table></div></div>`;
  };
  X.preparerCle = async () => {
    if (!pont()) throw new Error("Ouvrez NexaCompta sur votre PC Windows, avec la dernière version installée, pour préparer une clé USB.");
    const taille = n => n ? E.fmt(n / 1e9, 0) + " Go" : ""; let L = [], fait = false;
    const liste = async md => { const z = md.querySelector("#usbl"); z.textContent = "Recherche des clés USB…"; L = await pont().usb(); z.innerHTML = L.length ? L.map((u, i) => `<label class="lchk"><input type="radio" name="usb" value="${U.esc(u.lettre)}" ${i ? "" : "checked"}><span><b>${U.esc(u.lettre + " " + (u.nom || u.modele))}</b><small>${U.esc([u.modele, taille(u.taille), u.installation === "ok" ? "déjà une clé NexaCompta : elle sera remplacée" : "", u.fabrication ? "" : "sans numéro de fabrication : choisissez-en une autre si possible"].filter(Boolean).join(" · "))}</small></span></label>`).join("") : "Aucune clé USB trouvée. Branchez-la, puis cliquez sur Chercher."; };
    await U.modal({ title: "Préparer une clé USB d'installation", sub: "Toutes les marques conviennent. Vos fichiers déjà sur la clé ne sont pas touchés.", w: 620, html: `<div id="usbl" style="margin-bottom:12px"></div>`, left: U.btn("Chercher", "sec", "chercher"),
      fields: [{ k: "nom", l: "Nom de la clé (pour la reconnaître)", req: 1, w: "full", ph: "ex. Clé bleue" }, { k: "secret", l: "Code secret (10 caractères au moins)", t: "pwd", req: 1, w: "half" }, { k: "secret2", l: "Confirmer le code secret", t: "pwd", req: 1, w: "half" }, ...IDENTITE()], ok: "Préparer la clé",
      onOpen: md => { liste(md).catch(e => { md.querySelector("#usbl").textContent = e.message; }); }, onAction: async (a, md) => { if (a === "chercher") await liste(md); },
      onSave: async (v, a, md) => { const r = md.querySelector("[name=usb]:checked"); if (!r) return "Branchez une clé USB, puis cliquez sur Chercher."; if (v.secret !== v.secret2) return "Les deux codes secrets sont différents."; if (v.secret === v.mdp) return "Le code secret de la clé doit être différent de votre mot de passe.";
        try { const p = await pont().clePreparer({ lettre: r.value, code: v.secret }); const cert = await SYNC.admin("creer_cle_usb", { ...p, nom: v.nom.trim(), mdp: v.mdp, code: v.code }); await pont().cleGraver(cert); fait = true; return true; }
        catch (e) { return String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ""); } } });
    if (fait) await U.alert("Clé USB prête", "<p>Sur un PC neuf : branchez la clé, lancez l'installateur, puis tapez le code secret.</p><p><b>Notez ce code ailleurs que sur la clé.</b> Personne ne peut le retrouver. Si la clé est perdue, révoquez-la ici.</p>");
    return fait;
  };
  // clics de la page « Gestion des comptes » ; vrai si l'action a été traitée
  X.clicAdmin = async (e, afficher) => {
    if (e.target.closest("[data-act=cleusb]")) { if (await X.preparerCle()) await afficher(); return true; }
    const b = e.target.closest("[data-inst]");
    if (b) { const q = b.dataset.inst, n = b.dataset.nom; const T = { revoquer_cle: ["Révoquer la clé « " + n + " »", "Elle n'autorisera plus aucun nouveau PC. Les PC déjà déclarés en ligne continuent. Un PC installé avec elle mais jamais connecté sera refermé à sa première connexion."], bloquer_pc: ["Bloquer " + n, "NexaCompta se fermera sur ce PC à sa prochaine connexion Internet. Ses dossiers restent sur son disque."], debloquer_pc: ["Débloquer " + n, "Il faudra passer avec la clé USB pour rouvrir NexaCompta sur ce PC."] }[q]; let ok = false;
      await U.modal({ title: T[0], sub: T[1], w: 560, fields: IDENTITE(), ok: "Confirmer", onSave: async v => { try { await SYNC.admin("installation_action", { quoi: q, id: b.dataset.iid, mdp: v.mdp, code: v.code }); ok = true; return true; } catch (x) { return x.message; } } });
      if (ok) { U.toast("Enregistré."); await afficher(); } return true; }
    const s = e.target.closest("[data-suppr-user]");
    if (s) { const em = s.dataset.supprUser, nb = +s.dataset.nb || 0; let r = null;
      await U.modal({ title: "Supprimer le compte " + em, sub: "Cette personne ne pourra plus se connecter. " + (nb ? nb + " dossier(s) en ligne seront copiés, puis retirés : vous pourrez les restaurer plus bas, dans « Dossiers supprimés conservés »." : "Ce compte n'a aucun dossier en ligne."), w: 620,
        html: `<div class="banner warn">La suppression du compte est définitive. Les dossiers enregistrés sur ses appareils y restent.</div>`,
        fields: [{ k: "conf", l: "Recopiez l'e-mail du compte à supprimer", req: 1, w: "full", ph: em }, ...IDENTITE(), { k: "revoquer", l: "Révoquer aussi ses licences", t: "chk", v: false, w: "full" }], ok: "Supprimer ce compte",
        onSave: async v => { if (String(v.conf).trim().toLowerCase() !== em.toLowerCase()) return "L'e-mail recopié est différent."; try { r = await SYNC.admin("supprimer_utilisateur", { email: em, confirmation: v.conf, mdp: v.mdp, code: v.code, revoquer: !!v.revoquer }); return true; } catch (x) { return x.message; } } });
      if (r) { U.toast("Compte supprimé" + (r.dossiers ? ", " + r.dossiers + " dossier(s) copié(s)." : ".")); await afficher(); } return true; }
    return false;
  };

  // ---------- installer sur son téléphone (depuis le PC) ----------
  P.tel = { render(host) {
    const url = "https://github.com/" + ((window.NEXA_CONFIG || {}).depotVersions || "") + "/releases/latest/download/NexaCompta-Android.apk";
    host.innerHTML = A.entete("Mon téléphone", "Vos dossiers aussi sur un téléphone ou une tablette Android", "") + (X.surTelephone() ? `<div class="card"><p>NexaCompta est déjà installé sur cet appareil.</p></div>` : `<div class="card form"><div style="display:flex;gap:28px;flex-wrap:wrap;align-items:flex-start"><div>${QR.svg(url, 190)}</div><ol class="etapes" style="flex:1;min-width:260px"><li>Sur ce PC, laissez la sauvegarde en ligne activée (Paramètres › Synchronisation).</li><li>Visez ce code avec l'appareil photo du téléphone, puis ouvrez le fichier téléchargé. Android 7 ou plus.</li><li>Android demande une autorisation : acceptez l'installation depuis votre navigateur.</li><li>Connectez-vous avec <b>${U.esc((S.session || {}).email || "le même compte")}</b>. Vos dossiers arrivent tout seuls.</li></ol></div><p class="mut sm">Le téléphone s'ouvre seulement avec un compte déjà utilisé sur un PC autorisé. Chaque téléphone compte comme un appareil de votre licence.</p></div>`);
  } };
})();

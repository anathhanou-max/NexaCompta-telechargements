/* NexaCompta — portail des clients (page portail.html).
   Le client se connecte avec son adresse e-mail (code reçu par e-mail), choisit l'entreprise qui l'a invité, commande dans le catalogue publié,
   suit ses commandes, lit ses documents (bon de livraison, facture), échange des messages et confirme la réception.
   Il n'a accès qu'aux fonctions nexa_portail_* : jamais à la comptabilité de l'entreprise. */
(function () {
  const C = window.NEXA_CONFIG || {};
  const $ = s => document.querySelector(s);
  const esc = x => String(x == null ? "" : x).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const m = x => (Math.round(Number(x || 0) * 100) / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " F";
  // document reçu de l'entreprise : affiché sans script, sans formulaire ni contenu actif
  const propre = html => { const doc = new DOMParser().parseFromString(String(html || ""), "text/html"); doc.querySelectorAll("script,iframe,object,embed,form,link,meta[http-equiv],base").forEach(n => n.remove());
    doc.querySelectorAll("*").forEach(n => [...n.attributes].forEach(a => { if (/^on/i.test(a.name) || (/^(href|src|action|xlink:href)$/i.test(a.name) && /^\s*(javascript|vbscript):/i.test(a.value))) n.removeAttribute(a.name); })); return "<!doctype html>" + doc.documentElement.outerHTML; };
  const ETAPES = ["Envoyée", "Acceptée", "En préparation", "Expédiée", "Livrée", "Réceptionnée"];
  const S = { jeton: null, email: "", exp: 0, refresh: "", dossier: "", nom: "", panier: {}, qc: {}, vue: "accueil", cat: [], cmds: [], docs: [], filtreDoc: "" };
  try { Object.assign(S, JSON.parse(sessionStorage.getItem("nexa_portail") || "{}"), { panier: JSON.parse(localStorage.getItem("nexa_portail_panier") || "{}") }); } catch (e) {}
  const garder = () => { try { sessionStorage.setItem("nexa_portail", JSON.stringify({ jeton: S.jeton, email: S.email, exp: S.exp, refresh: S.refresh, dossier: S.dossier, nom: S.nom, mdpChoix: S.mdpChoix || "" })); localStorage.setItem("nexa_portail_panier", JSON.stringify(S.panier)); } catch (e) {} };

  // ---------- appels ----------
  const auth = async (chemin, corps) => { const r = await fetch(C.supabaseUrl + "/auth/v1/" + chemin, { method: "POST", headers: { apikey: C.supabaseKey, "Content-Type": "application/json" }, body: JSON.stringify(corps) }); const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(/banned/i.test(j.msg || j.error_description || j.error_code || "") ? "Ce compte est suspendu : contactez votre fournisseur." : /expired|invalid/i.test(j.msg || j.error_description || "") ? "Code invalide ou expiré : demandez un nouveau code." : /rate|seconds/i.test(j.msg || "") ? "Patientez une minute avant de redemander un code." : (j.msg || j.error_description || "Connexion impossible.")); return j; };
  const session = j => { S.jeton = j.access_token; S.refresh = j.refresh_token || ""; S.exp = Date.now() + (j.expires_in || 3600) * 1000; S.email = (j.user && j.user.email) || S.email; garder(); };
  const rafraichir = async () => { if (!S.refresh) throw new Error("Session expirée : reconnectez-vous."); session(await auth("token?grant_type=refresh_token", { refresh_token: S.refresh })); };
  const rpc = async (fn, args) => { if (window.PORTAIL_SIMU) return window.PORTAIL_SIMU(fn, args, S.email);
    if (S.exp && Date.now() > S.exp - 60000) await rafraichir();
    const go = () => fetch(C.supabaseUrl + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: C.supabaseKey, Authorization: "Bearer " + S.jeton, "Content-Type": "application/json" }, body: JSON.stringify(args || {}) });
    let r = await go(); if (r.status === 401) { await rafraichir(); r = await go(); } const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || j.msg || "Erreur " + r.status); return j; };

  // ---------- connexion ----------
  // 3.39 : connexion par e-mail et mot de passe ; la première fois (ou mot de passe oublié), un code reçu par e-mail, puis le client crée son mot de passe
  const connexion = (msg, mode) => { remettreEntete(); $("#pt").className = ""; $("#pt-compte").innerHTML = ""; const code = mode === "code" || mode === "oubli";
    $("#pt").innerHTML = `<div class="pt-carte" style="max-width:440px;margin:40px auto"><h1>${mode === "oubli" ? "Mot de passe oublié" : code ? "Première connexion" : "Connexion"}</h1>${msg ? `<div class="pt-err">${esc(msg)}</div>` : ""}
      ${code ? `<p class="pt-mut">Entrez l'adresse e-mail que votre fournisseur a invitée. Vous recevez un e-mail avec un <b>code à 6 chiffres</b> (et un lien) ; ensuite vous ${mode === "oubli" ? "choisissez un nouveau mot de passe" : "créez votre mot de passe"}.</p>
        <label>Adresse e-mail</label><input id="em" type="email" autocomplete="email" value="${esc(S.email)}"><p style="margin-top:10px"><button class="pri" id="envoi">Recevoir un code</button></p>
        <div id="etape2" hidden><label>Code reçu par e-mail</label><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10"><p style="margin-top:10px"><button class="pri" id="valid">Valider le code</button></p></div>
        <p class="pt-mut" style="margin-top:14px"><a href="#" id="mpw">J'ai déjà un mot de passe</a></p>`
      : `<label>Adresse e-mail</label><input id="em" type="email" autocomplete="username" value="${esc(S.email)}"><label>Mot de passe</label><input id="mdp" type="password" autocomplete="current-password">
        <p style="margin-top:10px"><button class="pri" id="conn">Se connecter</button></p><p class="pt-mut" style="margin-top:14px"><a href="#" id="prem">Première connexion</a> · <a href="#" id="oubli">Mot de passe oublié</a></p>`}</div>`;
    if (!code) { $("#prem").onclick = e => { e.preventDefault(); S.email = $("#em").value.trim().toLowerCase(); connexion("", "code"); }; $("#oubli").onclick = e => { e.preventDefault(); S.email = $("#em").value.trim().toLowerCase(); connexion("", "oubli"); };
      const go = async () => { const em = $("#em").value.trim().toLowerCase(), mdp = $("#mdp").value; if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return connexion("Adresse e-mail invalide."); if (!mdp) return connexion("Saisissez votre mot de passe.");
        try { S.email = em; const j = window.PORTAIL_SIMU_AUTH ? await window.PORTAIL_SIMU_AUTH("password", { email: em, password: mdp }) : await auth("token?grant_type=password", { email: em, password: mdp });
          session(j); S.mdpChoix = j.user && j.user.user_metadata && j.user.user_metadata.mdp_provisoire ? "provisoire" : ""; garder(); demarrer(); }
        catch (e) { connexion(/invalid|identifiants|credentials/i.test(e.message) ? "E-mail ou mot de passe incorrect. Première connexion ? Cliquez sur « Première connexion »." : e.message); } };
      $("#conn").onclick = go; $("#mdp").onkeydown = e => { if (e.key === "Enter") go(); }; return; }
    $("#mpw").onclick = e => { e.preventDefault(); connexion(); };
    $("#envoi").onclick = async () => { const em = $("#em").value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return connexion("Adresse e-mail invalide.", mode);
      try { S.email = em; if (!window.PORTAIL_SIMU) await auth("otp?redirect_to=" + encodeURIComponent(location.origin + location.pathname), { email: em, create_user: true }); $("#etape2").hidden = false; $("#code").focus(); } catch (e) { connexion(e.message, mode); } };
    $("#valid").onclick = async () => { const c = $("#code").value.replace(/\D/g, ""); try { if (window.PORTAIL_SIMU) session({ access_token: "simu", user: { email: S.email } }); else session(await auth("verify", { type: "email", email: S.email, token: c }));
      S.mdpChoix = mode === "oubli" ? "oubli" : "premiere"; garder(); demarrer(); } catch (e) { connexion(e.message, mode); } }; };
  // 3.39 : création (ou changement) du mot de passe après une connexion par code, ou mot de passe provisoire donné par l'entreprise
  const majCompte = async corps => { if (window.PORTAIL_SIMU_AUTH) return window.PORTAIL_SIMU_AUTH("maj", { ...corps, email: S.email });
    const r = await fetch(C.supabaseUrl + "/auth/v1/user", { method: "PUT", headers: { apikey: C.supabaseKey, Authorization: "Bearer " + S.jeton, "Content-Type": "application/json" }, body: JSON.stringify(corps) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(/should be different|same/i.test(j.msg || "") ? "Choisissez un mot de passe différent de l'ancien." : /weak|at least/i.test(j.msg || "") ? "Mot de passe trop faible : 8 caractères au moins, avec des lettres et des chiffres." : (j.msg || "Enregistrement impossible.")); return j; };
  const lireCompte = async () => { if (window.PORTAIL_SIMU_AUTH) return window.PORTAIL_SIMU_AUTH("moi", { email: S.email }); if (window.PORTAIL_SIMU) return { user_metadata: { mdp_portail: true } };
    const r = await fetch(C.supabaseUrl + "/auth/v1/user", { headers: { apikey: C.supabaseKey, Authorization: "Bearer " + S.jeton } }); return r.ok ? r.json() : {}; };
  const choisirMdp = (motif, msg) => { remettreEntete(); $("#pt-compte").innerHTML = `${esc(S.email)} <button id="dec">Déconnexion</button>`; $("#dec").onclick = deconnexion;
    const libre = motif === "premiere";
    $("#pt").innerHTML = `<div class="pt-carte" style="max-width:440px;margin:40px auto"><h1>${motif === "oubli" ? "Nouveau mot de passe" : "Créez votre mot de passe"}</h1>
      <p class="pt-mut">${motif === "provisoire" ? "Votre fournisseur vous a donné un mot de passe provisoire : choisissez le vôtre." : "Vous vous connecterez ensuite avec votre e-mail et ce mot de passe, sans code."} 8 caractères au moins, avec des lettres et des chiffres.</p>${msg ? `<div class="pt-err">${esc(msg)}</div>` : ""}
      <label>Mot de passe</label><input id="n1" type="password" autocomplete="new-password"><label>Confirmez le mot de passe</label><input id="n2" type="password" autocomplete="new-password">
      <p style="margin-top:10px"><button class="pri" id="mok">Enregistrer mon mot de passe</button></p>${libre ? `<p class="pt-mut" style="margin-top:12px"><a href="#" id="deja">J'ai déjà un mot de passe NexaCompta (je l'utilise dans le logiciel)</a></p>` : ""}</div>`;
    if (libre) $("#deja").onclick = async e => { e.preventDefault(); try { await majCompte({ data: { mdp_portail: true } }); } catch (x) {} S.mdpChoix = ""; garder(); demarrer(); };
    $("#mok").onclick = async () => { const a = $("#n1").value, b = $("#n2").value;
      if (a.length < 8 || !/[A-Za-z]/.test(a) || !/\d/.test(a)) return choisirMdp(motif, "8 caractères au moins, avec des lettres et des chiffres.");
      if (a !== b) return choisirMdp(motif, "Les deux mots de passe sont différents.");
      try { await majCompte({ password: a, data: { mdp_portail: true, mdp_provisoire: false } }); S.mdpChoix = ""; garder(); demarrer(`<div class="pt-ok">Mot de passe enregistré : la prochaine fois, connectez-vous avec votre e-mail et ce mot de passe.</div>`); }
      catch (e) { choisirMdp(motif, e.message); } }; };
  // lien reçu par e-mail (#access_token=…)
  const h = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
  // lien périmé ou déjà utilisé : message clair sur la page de connexion du portail
  const errLien = h.get("error_description") || h.get("error"); if (errLien && !h.get("access_token")) { history.replaceState(null, "", location.pathname); S.jeton = null; garder(); setTimeout(() => connexion(/banned/i.test(h.get("error_code") || errLien) ? "Ce compte est suspendu : contactez votre fournisseur." : "Ce lien n'est plus valable (déjà utilisé ou expiré) : demandez un nouveau code ci-dessous."), 0); }
  if (h.get("access_token")) { session({ access_token: h.get("access_token"), refresh_token: h.get("refresh_token"), expires_in: +h.get("expires_in") || 3600 });
    try { S.email = JSON.parse(atob(h.get("access_token").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || S.email; garder(); } catch (e) {} S.mdpChoix = "premiere"; garder(); history.replaceState(null, "", location.pathname); }

  const deconnexion = () => { S.jeton = null; S.refresh = ""; S.dossier = ""; garder(); connexion(); };
  const entete = () => { remettreEntete(); $("#pt-compte").innerHTML = `${esc(S.email)}${S.nom ? " · " + esc(S.nom) : ""} <button id="chg">Changer d'entreprise</button><button id="dec">Déconnexion</button>`; $("#dec").onclick = deconnexion; $("#chg").onclick = () => { S.dossier = ""; garder(); demarrer(); }; };

  const demarrer = async (bandeau) => { if (!S.jeton) return connexion();
    // 3.39 : après une connexion par code ou un mot de passe provisoire, le client choisit son mot de passe (sauf s'il en a déjà un et que ce n'est pas un oubli)
    if (S.mdpChoix) { let deja = false; if (S.mdpChoix === "premiere") { try { const u = await lireCompte(); const m = (u && u.user_metadata) || {}; deja = !!m.mdp_portail && !m.mdp_provisoire; } catch (e) {} }
      if (!deja) return choisirMdp(S.mdpChoix); S.mdpChoix = ""; garder(); }
    try { if (!S.dossier) { const L = await rpc("nexa_portail_mes_fournisseurs", {}); if (!L.length) { entete(); $("#pt").innerHTML = `<div class="pt-carte"><h1>Aucun accès</h1><p>Cette adresse n'a été invitée par aucune entreprise. Demandez à votre fournisseur de vous inviter au portail avec <b>${esc(S.email)}</b>.</p></div>`; return; }
        if (L.length === 1) { S.dossier = L[0].dossier; S.nom = L[0].nom; } else { entete(); $("#pt").innerHTML = `<div class="pt-carte"><h1>Choisissez l'entreprise</h1>${L.map(x => `<p><button data-d="${esc(x.dossier)}" data-n="${esc(x.nom)}">${esc(x.nom)}</button></p>`).join("")}</div>`; document.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { S.dossier = b.dataset.d; S.nom = b.dataset.n; garder(); demarrer(); }); return; } garder(); }
      entete(); await charger(); afficher(); if (bandeau) $("#pt").insertAdjacentHTML("afterbegin", bandeau); } catch (e) { if (/non autorisé|expir|reconnect/i.test(e.message)) { S.dossier = ""; garder(); } connexion(e.message); } };
  const charger = async () => { [S.cat, S.cmds, S.docs] = await Promise.all([rpc("nexa_portail_catalogue", { p_dossier: S.dossier }), rpc("nexa_portail_mes_commandes", { p_dossier: S.dossier }),
    rpc("nexa_portail_mes_documents", { p_dossier: S.dossier }).catch(() => [])]); S.liv = (await rpc("nexa_portail_mes_reglages", { p_dossier: S.dossier }).catch(() => null)) || {}; S.docs = Array.isArray(S.docs) ? S.docs : []; };

  // ---------- 3.40 : portail à vos couleurs (accueil, boutique, commandes, documents, compte) ----------
  const pill = s => `<span class="pt-pill ${["Refusée", "Annulée"].includes(s) ? "err" : s === "Réceptionnée" ? "ok" : ["Expédiée", "Prête à retirer", "Livrée"].includes(s) ? "warn" : "info"}">${esc(s)}</span>`;
  const ap = () => (S.liv && S.liv.apparence) || {};
  const initiales = t => String(t || "").replace(/[^A-Za-zÀ-ÿ0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join("") || "•";
  const ttc = a => Number(a.prix) * (1 + Number(a.tva || 0) / 100);
  const mt = x => m(Math.round(Number(x || 0))); // montants TTC affichés à l'unité (le serveur garde les centimes)
  const DEG = [["#64748b", "#94a3b8"], ["#b45309", "#f59e0b"], ["#0f766e", "#14b8a6"], ["#7c3aed", "#a78bfa"], ["#1e40af", "#3b82f6"], ["#be123c", "#fb7185"], ["#15803d", "#4ade80"], ["#0e7490", "#22d3ee"]];
  const ICO = ["▦", "▤", "◧", "◩", "◨", "◪", "▥", "◫"];
  const hash = t => [...String(t || "")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const tuile = a => { const k = hash(a.categorie || a.des) % DEG.length; return `<div class="pt-tuile" style="background:linear-gradient(135deg,${DEG[k][0]},${DEG[k][1]})"><span>${ICO[hash(a.des) % ICO.length]}</span>${Number(a.promo) > 0 ? `<em class="pt-promo">−${esc(a.promo)} %</em>` : ""}</div>`; };
  const etat = a => { const e = a.etat || "En stock"; const c = ["En stock", "Disponible"].includes(e) ? "ok" : e === "Rupture" ? "err" : "warn";
    return `<span class="pt-dispo ${c}">● ${esc(e)}${a.stock != null && Number(a.stock) > 0 ? ` · ${esc(Number(a.stock).toLocaleString("fr-FR"))} ${esc(a.unite || "")}` : ""}</span>`; };
  const nbPanier = () => Object.values(S.panier).filter(q => q > 0).length;
  const enteteBoutique = () => { const hd = document.querySelector(".pt-top"); hd.classList.add("pt-nav"); const V = [["accueil", "Accueil"], ["boutique", "Boutique"], ["commandes", "Mes commandes"], ["documents", "Mes documents"], ["compte", "Mon compte"]];
    hd.innerHTML = `<div class="pt-logo"><b>${esc(initiales(S.nom))}</b><span>${esc(S.nom)}</span></div><nav class="pt-menu">${V.map(([k, t]) => `<button class="${S.vue === k ? "on" : ""}" data-v="${k}">${t}${k === "documents" && aTraiter() ? ` <span class="pt-badge">${aTraiter()}</span>` : ""}</button>`).join("")}</nav>
      <input id="rech-g" class="pt-rech" type="search" placeholder="Rechercher un article, une commande, une facture…" value="${esc(S.rech || "")}"><button class="pt-btnpanier" data-v="panier">Panier <span class="pt-nb">${nbPanier()}</span></button>
      <details class="pt-av"><summary title="${esc(S.email)}">${esc(initiales(S.email.split("@")[0].replace(/[._-]/g, " ")))}</summary><div><p class="pt-mut">${esc(S.email)}</p><div id="pt-compte"><button id="chg">Changer d'entreprise</button><button id="dec">Déconnexion</button></div></div></details>`;
    hd.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { aller(b.dataset.v); });
    $("#dec").onclick = deconnexion; $("#chg").onclick = () => { S.dossier = ""; garder(); remettreEntete(); demarrer(); };
    $("#rech-g").oninput = e => { S.rech = e.target.value; if (S.vue !== "boutique" && S.vue !== "commandes" && S.vue !== "documents") S.vue = "boutique"; clearTimeout(S._tr); S._tr = setTimeout(() => { afficher(); const r = $("#rech-g"); if (r) { r.focus(); r.setSelectionRange(r.value.length, r.value.length); } }, 200); }; };
  const remettreEntete = () => { const hd = document.querySelector(".pt-top"); if (!hd || !hd.classList.contains("pt-nav")) return; hd.classList.remove("pt-nav"); hd.innerHTML = `<div class="pt-marque"><b>Nexa</b>Compta <span>· Portail clients</span></div><div id="pt-compte"></div>`; document.documentElement.removeAttribute("style"); };
  const couleurs = () => { const a = ap(); const r = document.documentElement.style; r.setProperty("--pc", /^#[0-9a-f]{6}$/i.test(a.couleur || "") ? a.couleur : "#1e3a8a"); r.setProperty("--pa", /^#[0-9a-f]{6}$/i.test(a.accent || "") ? a.accent : "#f59e0b"); };
  const aller = v => { if (v === "panier") { S.vue = "boutique"; S.voirPanier = true; } else { S.vue = v; S.voirPanier = false; } S.filtreDoc = ""; afficher(); if (S.voirPanier) { const z = $("#panier"); if (z && z.scrollIntoView) z.scrollIntoView({ behavior: "smooth", block: "start" }); } };
  const afficher = (msg) => { if (S.vue === "catalogue") S.vue = "boutique"; if (S.vue === "panier") { S.vue = "boutique"; S.voirPanier = true; } couleurs(); enteteBoutique();
    $("#pt").innerHTML = `${msg || ""}<div id="vue"></div>`; $("#pt").className = "pt-large";
    ({ accueil: vueAccueil, boutique: vueBoutique, commandes: vueCommandes, documents: vueDocuments, compte: vueCompte }[S.vue] || vueAccueil)(); };

  // quantités des cartes : boutons − et +, puis « Ajouter » met la quantité au panier
  const carte = a => { const rupt = a.etat === "Rupture"; const q = S.qc[a.id] || 1;
    return `<div class="pt-art" data-art="${esc(a.id)}">${tuile(a)}<div class="pt-artc"><b class="pt-artn">${esc(a.des)}</b><div class="pt-prix">${mt(ttc(a))} <small>TTC</small>${Number(a.prixAvant) > 0 ? ` <s>${mt(Number(a.prixAvant) * (1 + Number(a.tva || 0) / 100))}</s>` : ""}</div>${etat(a)}
      <div class="pt-artb"><span class="pt-pas"><button data-moins="${esc(a.id)}" aria-label="Moins">−</button><input class="pt-qte" data-a="${esc(a.id)}" inputmode="decimal" value="${esc(q)}" aria-label="Quantité de ${esc(a.des)}"><button data-plus="${esc(a.id)}" aria-label="Plus">+</button></span><span class="pt-mut">${esc(a.unite)}</span>
      <button class="pri" data-ajout="${esc(a.id)}" ${rupt ? "disabled" : ""}>${rupt ? "Indisponible" : "Ajouter"}</button></div></div></div>`; };
  const actionsCartes = (zone, apres) => { zone.addEventListener("click", e => { const t = e.target;
      const mo = t.dataset.moins, pl = t.dataset.plus, aj = t.dataset.ajout;
      if (mo || pl) { const id = mo || pl; const inp = zone.querySelector(`.pt-qte[data-a="${CSS.escape(id)}"]`); const v = Math.max(1, (Number(String(inp.value).replace(",", ".")) || 1) + (pl ? 1 : -1)); inp.value = v; S.qc[id] = v; return; }
      if (aj) { const inp = zone.querySelector(`.pt-qte[data-a="${CSS.escape(aj)}"]`); const q = Number(String(inp.value).replace(",", ".")); if (!(q > 0)) return; S.panier[aj] = Math.round(((S.panier[aj] || 0) + q) * 1000) / 1000; S.qc[aj] = 1; garder(); apres(aj, q); } });
    zone.addEventListener("change", e => { const id = e.target.dataset.a; if (!id || !e.target.classList.contains("pt-qte")) return; const q = Number(String(e.target.value).replace(",", ".")); S.qc[id] = q > 0 ? q : 1; }); };

  const docsAttente = () => S.docs.filter(x => x.auteur === "entreprise" && ["À signer", "À accepter"].includes(x.etat));
  const releve = () => S.docs.filter(x => x.type === "Relevé de compte").sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  const factures = () => S.docs.filter(x => x.type === "Facture");
  const aPayer = () => { const r = releve(); return r ? Math.max(0, Number(r.montant) || 0) : factures().reduce((t, x) => t + Math.max(0, Number((x.infos || {}).reste) || 0), 0); };
  const echeanceProchaine = () => factures().filter(x => Number((x.infos || {}).reste) > 0 && (x.infos || {}).echeance).sort((a, b) => a.infos.echeance.localeCompare(b.infos.echeance))[0];
  const dateFr = d => d ? new Date(d).toLocaleDateString("fr-FR") : "";
  const vu = () => { try { return JSON.parse(localStorage.getItem("nexa_portail_vu") || "{}"); } catch (e) { return {}; } };
  const nonLus = () => { const v = vu(); return S.cmds.reduce((t, c) => t + (c.messages || []).filter(x => x.auteur !== "client" && new Date(x.le) > new Date(v[c.id] || 0)).length, 0); };
  const marquerLu = c => { try { const v = vu(); v[c.id] = new Date().toISOString(); localStorage.setItem("nexa_portail_vu", JSON.stringify(v)); } catch (e) {} };

  const vueAccueil = () => { const a = ap(); const prenom = (S.email.split("@")[0].split(/[._-]/)[0] || ""); const enCours = S.cmds.filter(c => !["Réceptionnée", "Refusée", "Annulée"].includes(c.statut));
    const exp = enCours.filter(c => c.statut === "Expédiée").length; const ech = echeanceProchaine(); const att = docsAttente(); const nl = nonLus();
    const dejaPris = {}; S.cmds.forEach(c => (c.lignes || []).forEach(l => { dejaPris[l.id] = (dejaPris[l.id] || 0) + 1; }));
    const refaire = S.cat.filter(x => dejaPris[x.id]).sort((x, y) => dejaPris[y.id] - dejaPris[x.id]).slice(0, 4); const promos = S.cat.filter(x => Number(x.promo) > 0);
    const liste = refaire.length ? refaire : S.cat.slice(0, 4);
    $("#vue").innerHTML = `<section class="pt-hero"><h1>Bonjour${prenom ? " " + esc(prenom.charAt(0).toUpperCase() + prenom.slice(1)) : ""}, bienvenue chez ${esc(S.nom)}</h1><p>${esc(a.accroche || "Commandez en ligne, suivez vos livraisons et retrouvez toutes vos factures.")}</p>
        <button class="acc" data-go="${promos.length ? "promos" : "boutique"}">${esc(promos.length ? (a.promo || "Voir les promotions") : "Voir la boutique")}</button></section>
      <div class="pt-kpis"><div class="pt-kpi" data-go="commandes"><small>Commandes en cours</small><b>${enCours.length}</b><span>${exp ? exp + " expédiée(s)" : enCours.length ? "en traitement" : "aucune"}</span></div>
        <div class="pt-kpi" data-go="compte"><small>À payer</small><b class="${aPayer() > 0 ? "du" : ""}">${m(aPayer())}</b><span>${ech ? "échéance le " + dateFr(ech.infos.echeance) : aPayer() > 0 ? "selon vos factures" : "compte à jour"}</span></div>
        <div class="pt-kpi" data-go="documents"><small>Documents à signer</small><b>${att.length}</b><span>${att.length ? esc(att[0].type + " " + att[0].num) + (att[0].etat === "À accepter" ? " à accepter" : " à signer") : "rien en attente"}</span></div>
        <div class="pt-kpi" data-go="commandes"><small>Messages</small><b>${nl}</b><span>${nl ? "réponse(s) de " + esc(S.nom) : "aucun nouveau"}</span></div></div>
      ${liste.length ? `<h2 class="pt-titre">${refaire.length ? "Commander à nouveau" : "À découvrir"}</h2><div class="pt-grille g4" id="refaire">${liste.map(carte).join("")}</div>` : ""}`;
    $("#vue").addEventListener("click", e => { const g = e.target.closest("[data-go]"); if (!g) return; if (g.dataset.go === "promos") { S.cat_f = "__promo"; return aller("boutique"); } aller(g.dataset.go); });
    const z = $("#refaire"); if (z) actionsCartes(z, (id, q) => { enteteBoutique(); toast(`${q} × ${(S.cat.find(x => x.id === id) || {}).des || ""} ajouté au panier`); }); };

  const toast = t => { let z = $("#pt-toast"); if (!z) { z = document.createElement("div"); z.id = "pt-toast"; document.body.appendChild(z); } z.textContent = t; z.className = "on"; clearTimeout(S._tt); S._tt = setTimeout(() => { z.className = ""; }, 2400); };

  const vueBoutique = () => { const cats = [...new Set(S.cat.map(a => a.categorie).filter(Boolean))].sort((x, y) => x.localeCompare(y, "fr")); const promos = S.cat.some(a => Number(a.promo) > 0);
    const f = S.cat_f || ""; const q = (S.rech || "").toLowerCase().trim();
    const L = S.cat.filter(a => (!f || (f === "__promo" ? Number(a.promo) > 0 : a.categorie === f)) && (!q || (a.des + " " + a.code + " " + (a.categorie || "")).toLowerCase().includes(q)));
    $("#vue").innerHTML = `<div class="pt-bout"><div><div class="pt-chips"><button class="${!f ? "on" : ""}" data-cat="">Tout</button>${cats.map(c => `<button class="${f === c ? "on" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}${promos ? `<button class="${f === "__promo" ? "on" : ""}" data-cat="__promo">Promotions</button>` : ""}</div>
      <div class="pt-grille" id="cartes">${L.map(carte).join("") || `<div class="pt-carte"><p class="pt-mut">${S.cat.length ? "Aucun article ne correspond." : "Aucun article publié pour l'instant."}</p></div>`}</div></div><aside class="pt-carte pt-panier" id="panier"></aside></div>`;
    $("#vue").querySelectorAll("[data-cat]").forEach(b => b.onclick = () => { S.cat_f = b.dataset.cat; vueBoutique(); });
    actionsCartes($("#cartes"), () => { enteteBoutique(); panier(); toast("Ajouté au panier"); }); panier(); };

  // panier : lignes, frais de livraison (aperçu, le serveur recalcule), livraison ou retrait, proforma d'abord ou commande directe
  const panier = (msg) => { const z = $("#panier"); if (!z) return; const L = Object.entries(S.panier).map(([id, q]) => ({ a: S.cat.find(x => x.id === id), q })).filter(x => x.a);
    const liv = S.liv || {}; const retraitOk = liv.retrait !== false; if (!S.mode || (S.mode === "retrait" && !retraitOk)) S.mode = "livraison"; S.souhait = S.souhait || "commande";
    const htA = L.reduce((t, x) => t + x.q * x.a.prix, 0), ttcA = L.reduce((t, x) => t + x.q * ttc(x.a), 0);
    const fraisHT = S.mode === "livraison" && liv.actif && Number(liv.montant) > 0 && !(Number(liv.gratuitDes) > 0 && ttcA >= Number(liv.gratuitDes)) ? Number(liv.montant) : 0;
    const ht = htA + fraisHT, tt = ttcA + fraisHT * (1 + Number(liv.tva || 0) / 100);
    const adr = ($("#adr") || {}).value ?? S.adr ?? "", com = ($("#com") || {}).value ?? S.com ?? "";
    z.innerHTML = `<h2>Mon panier</h2>${msg || ""}${L.length ? `<table class="pt-plignes">${L.map(x => `<tr><td>${esc(x.a.des)} <span class="pt-mut">× ${esc(x.q)}</span><span class="pt-pm"><button data-pm="-1" data-id="${esc(x.a.id)}" aria-label="Moins">−</button><button data-pm="1" data-id="${esc(x.a.id)}" aria-label="Plus">+</button><button data-pm="0" data-id="${esc(x.a.id)}" aria-label="Retirer">✕</button></span></td><td class="r">${mt(x.q * ttc(x.a))}</td></tr>`).join("")}
        ${fraisHT ? `<tr><td>${esc(liv.libelle || "Frais de livraison")}</td><td class="r">${mt(fraisHT * (1 + Number(liv.tva || 0) / 100))}</td></tr>` : S.mode === "livraison" && liv.actif && Number(liv.montant) > 0 ? `<tr><td colspan="2" class="pt-okt">Livraison offerte</td></tr>` : ""}
        <tr class="pt-st"><td>Total HT</td><td class="r">${mt(ht)}</td></tr><tr class="pt-st"><td>TVA</td><td class="r">${mt(tt) === mt(ht) ? mt(0) : m(Math.round(tt) - Math.round(ht))}</td></tr><tr class="pt-tot"><td>Total TTC</td><td class="r">${mt(tt)}</td></tr></table>
      <p class="pt-lab">Livraison</p><div class="pt-choix2"><label class="pt-choix ${S.mode === "livraison" ? "on" : ""}"><input type="radio" name="mode" value="livraison" ${S.mode === "livraison" ? "checked" : ""}><b>Livraison</b><span>${liv.actif && Number(liv.montant) > 0 ? esc(m(liv.montant)) + " HT" + (Number(liv.gratuitDes) > 0 ? ", offerte dès " + esc(m(liv.gratuitDes)) : "") : "à votre adresse"}</span></label>
        ${retraitOk ? `<label class="pt-choix ${S.mode === "retrait" ? "on" : ""}"><input type="radio" name="mode" value="retrait" ${S.mode === "retrait" ? "checked" : ""}><b>Retrait</b><span>${esc(ap().magasin || "En magasin, sans frais")}</span></label>` : ""}</div>
      ${S.mode === "livraison" ? `<input id="adr" placeholder="Adresse ou chantier de livraison" value="${esc(adr)}">` : ""}
      <p class="pt-lab">Je souhaite</p><div class="pt-choix2"><label class="pt-choix ${S.souhait === "proforma" ? "on" : ""}"><input type="radio" name="souhait" value="proforma" ${S.souhait === "proforma" ? "checked" : ""}><b>Un proforma d'abord</b><span>à accepter en ligne</span></label><label class="pt-choix ${S.souhait === "commande" ? "on" : ""}"><input type="radio" name="souhait" value="commande" ${S.souhait === "commande" ? "checked" : ""}><b>Commander</b><span>directement</span></label></div>
      <textarea id="com" placeholder="Commentaire (heure de livraison, contact sur place…)">${esc(com)}</textarea>
      <button class="acc large" id="env">${S.souhait === "proforma" ? "Demander le proforma" : "Envoyer la commande"}</button><p class="pt-mut">Prix du catalogue : la facture normalisée de ${esc(S.nom)} fait foi. <button class="lien" id="vid">Vider le panier</button></p>`
      : `<p class="pt-mut">Votre panier est vide. Choisissez une quantité, puis « Ajouter ».</p>`}`;
    if (!L.length) return;
    z.onclick = async e => { const b = e.target.closest("[data-pm]"); if (b) { const id = b.dataset.id, d = Number(b.dataset.pm); if (!d) delete S.panier[id]; else { const v = (S.panier[id] || 0) + d; if (v > 0) S.panier[id] = v; else delete S.panier[id]; } garder(); enteteBoutique(); return panier(); }
      if (e.target.id === "vid") { S.panier = {}; garder(); enteteBoutique(); return panier(); }
      if (e.target.id !== "env") return; const bt = e.target; bt.disabled = true; S.cle = S.cle || (Date.now().toString(36) + Math.random().toString(36).slice(2)); // même clé si on renvoie après une coupure : une seule commande
      try { const r = await rpc("nexa_portail_commander", { p_dossier: S.dossier, p_lignes: L.map(x => ({ id: x.a.id, qte: x.q })), p_cle: S.cle, p_commentaire: ($("#com") || {}).value || "", p_adresse: ($("#adr") || {}).value || "", p_mode: S.mode || "livraison", p_souhait: S.souhait || "commande" });
        S.panier = {}; S.cle = null; S.adr = ""; S.com = ""; garder(); await charger(); S.vue = "commandes"; S.cmdSel = r.id || ""; afficher(`<div class="pt-ok">Commande n° ${esc(r.numero || "")} envoyée${S.souhait === "proforma" ? " : votre proforma arrive dans « Mes documents »" : ""}. Vous êtes informé ici de son traitement.</div>`); }
      catch (err) { bt.disabled = false; panier(`<div class="pt-err">${esc(err.message)}</div>`); } };
    z.onchange = e => { if (e.target.name === "mode") { S.mode = e.target.value; S.adr = ($("#adr") || {}).value ?? S.adr; panier(); } else if (e.target.name === "souhait") { S.souhait = e.target.value; panier(); } else if (e.target.id === "adr") S.adr = e.target.value; else if (e.target.id === "com") S.com = e.target.value; }; };

  // suivi : 7 étapes, documents de la commande, échanges
  const ETAPES2 = ["Envoyée", "Proforma acceptée", "Préparée", "Expédiée", "Livrée", "Facturée", "Payée"];
  const etapeAtteinte = c => { const docs = docsCommande(c); const pf = docs.find(x => x.type === "Proforma"); const fa = docs.filter(x => x.type === "Facture");
    const ordre = ["Envoyée", "Acceptée", "En préparation", "Expédiée", "Prête à retirer", "Livrée", "Réceptionnée"]; const k = ordre.indexOf(c.statut);
    return { "Envoyée": true, "Proforma acceptée": (pf && pf.etat === "Acceptée") || (!pf && c.souhait !== "proforma" && k >= 1), "Préparée": k >= 2, "Expédiée": k >= 3, "Livrée": k >= 5 || (c.reception && c.reception.le), "Facturée": fa.length > 0, "Payée": fa.length > 0 && fa.every(x => x.infos && Number(x.infos.reste) === 0) }; };
  const stepper = c => { if (["Refusée", "Annulée"].includes(c.statut)) return `<div class="pt-alerte">${esc(c.statut)}${c.motif ? " : " + esc(c.motif) : ""}</div>`; const at = etapeAtteinte(c); let der = -1; ETAPES2.slice(0, 5).forEach((e, i) => { if (at[e]) der = i; }); const cur = der < 4 ? der + 1 : ETAPES2.findIndex(e => !at[e]); // étape en cours : la suite logique de la livraison, puis facture et paiement
    return `<ol class="pt-steps">${ETAPES2.map((e, i) => `<li class="${at[e] ? "fait" : i === cur ? "cour" : ""}"><span>${at[e] ? "✓" : i + 1}</span><small>${e === "Proforma acceptée" && c.souhait !== "proforma" && !docsCommande(c).some(x => x.type === "Proforma") ? "Acceptée" : e}</small></li>`).join("")}</ol>`; };
  const ligneDoc = x => { const ab = { "Proforma": "PF", "Bon de livraison": "BL", "Facture": "FN", "Avoir": "AV", "Reçu": "RC", "Relevé de compte": "RE", "Document du client": "↑" }[x.type] || "•";
    const sous = x.type === "Proforma" ? (x.etat === "Acceptée" ? `Acceptée en ligne${x.reponse && x.reponse.nom ? " par " + esc(x.reponse.nom) : ""}${x.reponse && x.reponse.le ? " le " + new Date(x.reponse.le).toLocaleString("fr-FR") : ""}` : x.etat === "À accepter" ? "À accepter en ligne" : esc(x.etat))
      : x.type === "Bon de livraison" ? (x.etat === "À signer" ? "À signer à la réception de la marchandise" : "Signé" + (x.reponse && x.reponse.conforme === false ? " avec réserve" : ""))
      : x.type === "Facture" ? `${x.infos && x.infos.normalisee ? "Facture normalisée · " : ""}${m(x.montant)}${x.infos && Number(x.infos.reste) > 0 ? " · reste " + m(x.infos.reste) : x.infos && x.infos.reste === 0 ? " · payée" : ""}` : x.montant != null ? m(x.montant) : "";
    return `<div class="pt-doc-l"><span class="pt-ab t${esc(ab)}">${esc(ab)}</span><div><b>${esc(x.type === "Document du client" ? x.num : x.type + " " + x.num)}</b><span class="pt-mut">${sous}</span></div><span class="pt-fin">${pillDoc(x)}
      ${x.etat === "À signer" ? `<button class="acc" data-a="sig" data-id="${esc(x.id)}">Signer</button>` : x.etat === "À accepter" ? `<button class="pri" data-a="acc" data-id="${esc(x.id)}">Accepter</button><button data-a="ref" data-id="${esc(x.id)}">Refuser</button>` : ""}${x.auteur === "entreprise" ? `<button data-a="imp" data-id="${esc(x.id)}">PDF</button>` : ""}</span></div>`; };

  const vueCommandes = () => { const q = (S.rech || "").toLowerCase().trim(); const L = S.cmds.filter(c => !q || ("n° " + c.numero + " " + c.statut + " " + (c.lignes || []).map(l => l.des).join(" ")).toLowerCase().includes(q));
    if (!L.length) { $("#vue").innerHTML = `<div class="pt-carte"><p class="pt-mut">${S.cmds.length ? "Aucune commande ne correspond." : "Aucune commande pour l'instant."}</p><button class="pri" data-go-b>Aller à la boutique</button></div>`; $("#vue").querySelector("[data-go-b]").onclick = () => aller("boutique"); return; }
    const c = L.find(x => x.id === S.cmdSel) || L[0]; S.cmdSel = c.id; marquerLu(c);
    const docs = docsCommande(c), envoyes = docs.filter(x => x.auteur === "client"), siens = docs.filter(x => x.auteur !== "client");
    $("#vue").innerHTML = `${L.length > 1 ? `<div class="pt-chips">${L.slice(0, 12).map(x => `<button class="${x.id === c.id ? "on" : ""}" data-cmd="${esc(x.id)}">N° ${esc(x.numero)} · ${esc(x.statut)}</button>`).join("")}</div>` : ""}
      <div class="pt-cmd" data-c="${esc(c.id)}"><div><div class="pt-carte"><div class="pt-entete-cmd"><div><h1>Commande n° ${esc(c.numero)} ${pill(c.statut)}</h1><p class="pt-mut">Passée le ${dateFr(c.cree_le)} · ${c.mode === "retrait" ? "retrait en magasin" : "livraison" + (c.adresse ? " " + esc(c.adresse) : "")} · ${mt(c.total_ttc)} TTC${c.souhait === "proforma" ? " · proforma demandé" : ""}${c.ref_interne ? " · réf. " + esc(c.ref_interne) : ""}</p></div><button data-act="refaire">Commander à nouveau</button></div>
          ${stepper(c)}${c.livraison && c.livraison.mode ? `<div class="pt-info">🚚 ${c.livraison.mode === "retrait" ? "Prête à retirer" : "Expédiée"}${c.livraison.date ? " le " + esc(c.livraison.date) : ""}${c.livraison.transporteur ? " · " + esc(c.livraison.transporteur) : ""}${c.livraison.suivi ? " · " + esc(c.livraison.suivi) : ""}</div>` : ""}
          ${c.reception && c.reception.le ? `<div class="${c.reception.conforme ? "pt-ok" : "pt-alerte"}">Réception confirmée le ${new Date(c.reception.le).toLocaleString("fr-FR")}${c.reception.conforme ? "" : " avec réserve : " + esc(c.reception.commentaire)}</div>` : ""}
          <details class="pt-det"><summary>${(c.lignes || []).length} article(s)</summary><table>${(c.lignes || []).map(l => `<tr><td>${esc(l.des)}</td><td class="r">${esc(l.qte)} ${esc(l.unite || "")}</td><td class="r">${mt(l.qte * l.pu * (1 + Number(l.tva || 0) / 100))}</td></tr>`).join("")}${(c.frais || []).map(x => `<tr><td>${esc(x.des)}</td><td></td><td class="r">${mt(x.montant * (1 + Number(x.tva || 0) / 100))}</td></tr>`).join("")}</table></details>
          <p class="pt-ligne">${["Expédiée", "Prête à retirer", "Livrée"].includes(c.statut) ? `<button class="pri" data-act="ok">Confirmer la réception</button><button data-act="res">Réception avec réserve</button>` : ""}${c.statut === "Envoyée" ? `<button class="dan" data-act="ann">Annuler la commande</button>` : ""}</p></div>
        <div class="pt-carte"><h2>Documents de la commande</h2>${siens.map(ligneDoc).join("") || `<p class="pt-mut">Les documents (proforma, bon de livraison, facture) arrivent ici dès que ${esc(S.nom)} les établit.</p>`}
          <div class="pt-doc-l"><span class="pt-ab">+</span><div><b>Mes documents envoyés</b><span class="pt-mut">${envoyes.map(x => esc(x.num)).join(" · ") || "Bon de commande signé, preuve de paiement, photo…"}</span></div><span class="pt-fin"><button data-act="joindre">Ajouter un document</button></span></div><div id="docv"></div></div></div>
        <div class="pt-carte pt-chat"><h2>Échanges avec ${esc(S.nom)}</h2><div class="pt-fil">${(c.messages || []).map(x => `<div class="pt-bulle ${x.auteur === "client" ? "moi" : ""}">${esc(x.texte)}<small>${x.auteur === "client" ? "Vous" : esc(S.nom)} · ${new Date(x.le).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small></div>`).join("") || `<p class="pt-mut">Aucun message. Posez votre question ici : ${esc(S.nom)} vous répond sur cette page.</p>`}</div>
          <div class="pt-saisie"><input data-msg placeholder="Écrire un message…"><label class="pt-pj" title="Joindre un fichier (PDF ou photo)">📎<input type="file" id="pj" accept="application/pdf,image/jpeg,image/png,image/webp" hidden></label><button class="pri" data-act="msg">Envoyer</button></div></div></div>`;
    $("#vue").querySelectorAll("[data-cmd]").forEach(b => b.onclick = () => { S.cmdSel = b.dataset.cmd; vueCommandes(); });
    const fil = $("#vue .pt-fil"); if (fil) fil.scrollTop = fil.scrollHeight;
    $("#pj").onchange = async e => { const fi = e.target.files && e.target.files[0]; if (!fi) return; try { await envoyerFichier(fi, c.id, "Pièce jointe aux échanges"); await rpc("nexa_portail_ecrire", { p_dossier: S.dossier, p_id: c.id, p_texte: "📎 " + fi.name + " (dans les documents de la commande)" }); await charger(); vueCommandes(); toast("Fichier envoyé"); } catch (err) { afficher(`<div class="pt-err">${esc(err.message)}</div>`); } };
    $("#vue").onclick = async e => { const t = e.target; const a = t.dataset.act, ad = t.dataset.a; if (!a && !ad) return;
      if (ad) return actionDoc(ad, S.docs.find(d => d.id === t.dataset.id), $("#docv"), () => vueCommandes());
      try { if (a === "refaire") { (c.lignes || []).forEach(l => { if (S.cat.find(x => x.id === l.id)) S.panier[l.id] = (S.panier[l.id] || 0) + Number(l.qte); }); garder(); return aller("panier"); }
        if (a === "joindre") { const zone = $("#docv"); zone.innerHTML = formEnvoi(c.id); zone.querySelector("[data-a=env]").onclick = ev => actionDoc("env", null, zone, () => vueCommandes(), ev); return; }
        if (a === "msg") { const tx = $("#vue [data-msg]").value.trim(); if (!tx) return; await rpc("nexa_portail_ecrire", { p_dossier: S.dossier, p_id: c.id, p_texte: tx }); }
        if (a === "ok") await rpc("nexa_portail_confirmer", { p_dossier: S.dossier, p_id: c.id, p_conforme: true, p_commentaire: "" });
        if (a === "res") { const tx = prompt("Qu'est-ce qui ne va pas ? (manquant, article abîmé…)"); if (!tx) return; await rpc("nexa_portail_confirmer", { p_dossier: S.dossier, p_id: c.id, p_conforme: false, p_commentaire: tx }); }
        if (a === "ann") { if (!confirm("Annuler la commande n° " + c.numero + " ?")) return; await rpc("nexa_portail_annuler", { p_dossier: S.dossier, p_id: c.id, p_motif: "" }); }
        await charger(); afficher(); } catch (err) { afficher(`<div class="pt-err">${esc(err.message)}</div>`); } };
    const inp = $("#vue [data-msg]"); if (inp) inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("#vue [data-act=msg]").click(); } }; };

  // compte : solde, échéance, payé dans l'année, relevé, paiement (lien Mobile Money de l'entreprise ou preuve de paiement)
  const vueCompte = (msg) => { const rel = releve(); const an = String(new Date().getFullYear()); const recus = S.docs.filter(x => x.type === "Reçu" && String(x.date || "").startsWith(an));
    const ech = echeanceProchaine(); const du = aPayer(); const impayees = factures().filter(x => Number((x.infos || {}).reste) > 0).sort((a, b) => String((a.infos || {}).echeance || a.date).localeCompare(String((b.infos || {}).echeance || b.date)));
    const lignes = rel && rel.infos && Array.isArray(rel.infos.lignes) ? rel.infos.lignes : null; const a = ap();
    const sel = impayees.find(x => x.id === S.facSel) || impayees[0]; S.paie = S.paie || (a.lienPaiement ? "mm" : "preuve"); const montant = sel ? Number(sel.infos.reste) : du;
    $("#vue").innerHTML = `${msg || ""}<div class="pt-compte"><div><div class="pt-kpis k3"><div class="pt-kpi"><small>Solde dû</small><b class="${du > 0 ? "du" : ""}">${m(du)}</b><span>${impayees.length ? impayees.length + " facture(s)" : "compte à jour"}</span></div>
        <div class="pt-kpi"><small>Prochaine échéance</small><b>${ech ? dateFr(ech.infos.echeance) : "—"}</b><span>${ech ? esc(ech.num) : "aucune"}</span></div><div class="pt-kpi"><small>Payé cette année</small><b>${m(recus.reduce((t, x) => t + Number(x.montant || 0), 0))}</b><span>${recus.length} paiement(s)</span></div></div>
      <div class="pt-carte"><div class="pt-entete-cmd"><h2>Relevé de compte</h2>${rel ? `<button data-a="imp" data-id="${esc(rel.id)}">Télécharger le relevé (PDF)</button>` : ""}</div>
        ${lignes ? `<table class="pt-rel"><thead><tr><th>Date</th><th>Document</th><th class="r">Débit</th><th class="r">Crédit</th><th class="r">Solde</th><th></th></tr></thead><tbody>${lignes.map(l => { const fa = /^Facture /.test(l.lib) ? factures().find(x => "Facture " + x.num === l.lib) : null; const rs = fa && fa.infos ? Number(fa.infos.reste) : null;
            return `<tr><td>${dateFr(l.date)}</td><td>${esc(l.lib)}</td><td class="r">${l.debit ? m(l.debit) : ""}</td><td class="r">${l.credit ? m(l.credit) : ""}</td><td class="r">${m(l.solde)}</td><td>${rs == null ? "" : rs === 0 ? `<span class="pt-pill ok">Payée</span>` : rs < Number(l.debit) ? `<span class="pt-pill warn">Partielle</span>` : `<span class="pt-pill warn">À payer</span>`}</td></tr>`; }).join("")}
          ${S.docs.filter(x => x.auteur === "client" && x.reponse && /^Preuve de paiement/.test(x.reponse.note || "")).map(x => `<tr><td>${dateFr(x.date)}</td><td>${esc(x.reponse.note)}</td><td></td><td></td><td></td><td><span class="pt-pill info">En vérification</span></td></tr>`).join("")}</tbody></table>`
          : `<p class="pt-mut">${rel ? "Ouvrez le relevé en PDF pour le détail." : "Votre relevé apparaît ici dès votre première facture."}</p>`}</div></div>
      <aside class="pt-carte pt-payer">${sel || du > 0 ? `<h2>Payer ${sel ? esc(sel.num) : "mon solde"}</h2>${impayees.length > 1 ? `<select id="facsel">${impayees.map(x => `<option value="${esc(x.id)}" ${x.id === (sel || {}).id ? "selected" : ""}>${esc(x.num)} · reste ${m(x.infos.reste)}</option>`).join("")}</select>` : ""}<p class="pt-mut">Reste à payer : <b>${m(montant)}</b></p>
        <div class="pt-choix2">${a.lienPaiement ? `<label class="pt-choix ${S.paie === "mm" ? "on" : ""}"><input type="radio" name="paie" value="mm" ${S.paie === "mm" ? "checked" : ""}><b>Mobile Money</b><span>MTN, Moov, Celtiis · paiement sécurisé</span></label>` : ""}<label class="pt-choix ${S.paie === "preuve" || !a.lienPaiement ? "on" : ""}"><input type="radio" name="paie" value="preuve" ${S.paie === "preuve" || !a.lienPaiement ? "checked" : ""}><b>Preuve de paiement</b><span>virement, dépôt, chèque : joindre le reçu</span></label></div>
        ${S.paie === "mm" && a.lienPaiement ? `<div class="pt-champ">Montant : <b>${m(montant)}</b></div><button class="acc large" data-a="mm">Payer ${m(montant)}</button><p class="pt-mut">La page de paiement de ${esc(S.nom)} s'ouvre. Indiquez le montant et la référence ${esc(sel ? sel.num : "")}. Le reçu arrive dans « Mes documents » dès que ${esc(S.nom)} enregistre le paiement.</p>`
          : `${a.virement ? `<div class="pt-info">${esc(a.virement)}</div>` : ""}<label>Montant payé</label><input id="pmont" inputmode="decimal" value="${esc(montant || "")}"><label>Référence (n° de transaction, chèque…)</label><input id="pref" maxlength="80"><label>Reçu ou capture (PDF ou photo)</label><input type="file" id="fic" accept="application/pdf,image/jpeg,image/png,image/webp"><button class="acc large" data-a="preuve">Envoyer la preuve</button><p class="pt-mut">${esc(S.nom)} vérifie le paiement et l'enregistre : votre solde se met à jour et le reçu arrive dans « Mes documents ».</p>`}`
        : `<h2>Paiement</h2><p class="pt-mut">Rien à payer pour l'instant. Merci !</p>`}</aside></div><div id="docv"></div>`;
    const fs = $("#facsel"); if (fs) fs.onchange = () => { S.facSel = fs.value; vueCompte(); };
    $("#vue").querySelectorAll("[name=paie]").forEach(r => r.onchange = () => { S.paie = r.value; vueCompte(); });
    $("#vue").onclick = async e => { const ad = e.target.dataset.a; if (!ad) return;
      if (ad === "imp") return imprimer(S.docs.find(d => d.id === e.target.dataset.id).html);
      if (ad === "mm") { const w = window.open(a.lienPaiement, "_blank", "noopener"); if (!w) location.href = a.lienPaiement; return; }
      if (ad === "preuve") { try { const fi = $("#fic").files && $("#fic").files[0]; const mt = Number(String($("#pmont").value).replace(/\s/g, "").replace(",", ".")); if (!(mt > 0)) throw new Error("Indiquez le montant payé."); if (!fi) throw new Error("Joignez le reçu ou la capture du paiement.");
          e.target.disabled = true; await envoyerFichier(fi, null, "Preuve de paiement · " + m(mt) + (sel ? " · " + sel.num : "") + ($("#pref").value.trim() ? " · réf. " + $("#pref").value.trim() : "")); await charger(); S.vue = "compte"; afficher(`<div class="pt-ok">Preuve de paiement envoyée à ${esc(S.nom)} : elle est en vérification.</div>`); }
        catch (err) { e.target.disabled = false; vueCompte(`<div class="pt-err">${esc(err.message)}</div>`); } } }; };

  // ---------- documents (3.34) ----------
  const aTraiter = () => S.docs.filter(x => x.auteur === "entreprise" && ["À signer", "À accepter"].includes(x.etat)).length;
  const docsCommande = c => S.docs.filter(x => x.commande === c.id || (c.ref_interne && x.ref === c.ref_interne));
  const pillDoc = x => `<span class="pt-pill ${["À signer", "À accepter"].includes(x.etat) ? "warn" : x.etat === "Refusée" || (x.reponse && x.reponse.conforme === false) ? "err" : "ok"}">${esc(x.etat === "Signé" && x.reponse && x.reponse.conforme === false ? "Signé avec réserve" : x.auteur === "client" ? "Envoyé" : x.etat)}</span>`;
  const imprimer = html => { const f = document.createElement("iframe"); f.setAttribute("sandbox", "allow-modals allow-same-origin"); f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0"; f.srcdoc = propre(html);
    f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { const w = window.open("", "_blank"); if (w) { w.document.write(propre(html)); w.document.close(); w.print(); } } setTimeout(() => f.remove(), 60000); }; document.body.appendChild(f); };
  const lireFichier = fichier => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => ko(new Error("Lecture du fichier impossible.")); r.readAsDataURL(fichier); });
  // cadre de signature : au doigt sur téléphone, à la souris sur ordinateur
  const cadreSignature = cv => { const ctx = cv.getContext("2d"); let enCours = false, trace = false; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.strokeStyle = "#111";
    const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.onpointerdown = e => { enCours = true; cv.setPointerCapture && cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); e.preventDefault(); };
    cv.onpointermove = e => { if (!enCours) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); trace = true; e.preventDefault(); };
    cv.onpointerup = cv.onpointercancel = () => { enCours = false; };
    return { vide: () => !trace, effacer: () => { ctx.clearRect(0, 0, cv.width, cv.height); trace = false; }, image: () => cv.toDataURL("image/png") }; };

  const envoyerFichier = async (fi, commande, note) => { if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(fi.type)) throw new Error("Envoyez un PDF ou une photo (JPEG, PNG)."); if (fi.size > 3 * 1024 * 1024) throw new Error("Fichier trop lourd : 3 Mo au plus.");
    const data = await lireFichier(fi); return rpc("nexa_portail_doc_envoyer", { p_dossier: S.dossier, p_commande: commande || null, p_nom: fi.name, p_type: fi.type, p_data: data, p_note: note || "" }); };
  const formEnvoi = (cmd) => `<div class="pt-envoi"><h3>Envoyer un document à ${esc(S.nom)}</h3><p class="pt-mut">Bon de commande signé, preuve de paiement, photo d'un article abîmé… PDF ou photo, 3 Mo au plus.</p>
    <label>Fichier</label><input type="file" id="fic" accept="application/pdf,image/jpeg,image/png,image/webp"><label>Commande concernée</label><select id="fcmd"><option value="">Aucune</option>${S.cmds.map(c => `<option value="${esc(c.id)}" ${c.id === cmd ? "selected" : ""}>Commande n° ${esc(c.numero)}</option>`).join("")}</select>
    <label>Note pour le fournisseur</label><input id="fnote" maxlength="500"><p style="margin-top:10px"><button class="pri" data-a="env">Envoyer le document</button></p></div>`;
  // actions sur un document : voir, imprimer, accepter ou refuser une proforma, signer un bon de livraison, envoyer un fichier
  const actionDoc = async (a, x, zone, refaire, ev) => { const erreur = t => { const z = zone.querySelector(".pt-err.loc") || zone.insertAdjacentElement("afterbegin", Object.assign(document.createElement("div"), { className: "pt-err loc" })); z.textContent = t; z.scrollIntoView && z.scrollIntoView({ block: "nearest" }); };
    try {
      if (a === "voir") { const f = document.createElement("iframe"); f.className = "pt-doc"; f.setAttribute("sandbox", ""); f.title = x.type + " " + x.num; f.srcdoc = propre(x.html || "<p>Document vide</p>"); zone.innerHTML = `<h3>${esc(x.type + " " + x.num)}</h3>`; zone.appendChild(f); f.scrollIntoView && f.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
      if (a === "imp") return imprimer(x.html);
      if (a === "acc") { const nom = prompt("Votre nom (accord sur la proforma " + x.num + ") :", ""); if (nom === null) return; await rpc("nexa_portail_doc_repondre", { p_dossier: S.dossier, p_id: x.id, p_action: "accepter", p_reponse: { nom } }); await charger(); return afficher(`<div class="pt-ok">Proforma ${esc(x.num)} acceptée : votre fournisseur est informé.</div>`); }
      if (a === "ref") { const t = prompt("Pourquoi refusez-vous la proforma " + x.num + " ?"); if (!t) return; await rpc("nexa_portail_doc_repondre", { p_dossier: S.dossier, p_id: x.id, p_action: "refuser", p_reponse: { commentaire: t } }); await charger(); return afficher(`<div class="pt-ok">Réponse envoyée.</div>`); }
      if (a === "sig") { const L = (x.infos && x.infos.lignes) || []; const cm = S.cmds.find(c => c.id === x.commande);
        zone.innerHTML = `<div class="pt-signer"><h2>Signer le bon de livraison</h2><p class="pt-mut">${esc(x.num)}${cm ? " · Commande n° " + esc(cm.numero) : ""}</p>${L.length ? `<table class="pt-bl">${L.map(l => `<tr><td>${esc(l.des)}</td><td class="r">${esc(l.qte)} ${esc(l.unite || "")}</td></tr>`).join("")}</table>` : `<p class="pt-mut">Vérifiez la marchandise avec le bon de livraison.</p>`}
          <p class="pt-lab">Tout est conforme ?</p><div class="pt-choix2"><label class="pt-choix on"><input type="radio" name="conf" value="1" checked><b>Oui, conforme</b><span>rien à signaler</span></label><label class="pt-choix"><input type="radio" name="conf" value="0"><b>Réserve</b><span>manquant, article abîmé…</span></label></div>
          <div id="sres" hidden><label>Réserve (manquant, article abîmé…)</label><textarea id="scom"></textarea></div><label>Nom de la personne qui reçoit</label><input id="snom" autocomplete="name">
          <canvas id="ssig" width="600" height="200" class="pt-sig" aria-label="Cadre de signature"></canvas><p class="pt-mut pt-c">Signez ici avec le doigt ou la souris</p>
          <p class="pt-ligne"><button data-a="seff">Effacer la signature</button><button class="pri large" data-a="sval" data-id="${esc(x.id)}">Valider la réception</button></p></div>`;
        S._sig = cadreSignature(zone.querySelector("#ssig")); zone.querySelectorAll("[name=conf]").forEach(r => r.onchange = () => { const ok = zone.querySelector("[name=conf]:checked").value === "1"; zone.querySelector("#sres").hidden = ok; zone.querySelectorAll(".pt-choix").forEach(l => l.classList.toggle("on", l.querySelector("input").checked)); });
        zone.onclick = e => { const b = e.target.dataset.a; if (b === "seff" || b === "sval") { e.stopPropagation(); actionDoc(b, S.docs.find(d => d.id === e.target.dataset.id) || x, zone, refaire); } };
        zone.scrollIntoView && zone.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
      if (a === "seff") return S._sig && S._sig.effacer();
      if (a === "sval") { const conforme = zone.querySelector("[name=conf]:checked").value === "1"; const nom = zone.querySelector("#snom").value.trim(); const com = (zone.querySelector("#scom") || {}).value || "";
        if (!nom) throw new Error("Indiquez le nom de la personne qui reçoit la marchandise."); if (!conforme && !com.trim()) throw new Error("Décrivez la réserve (manquant, article abîmé…)."); if (!S._sig || S._sig.vide()) throw new Error("Signez dans le cadre avant de valider.");
        await rpc("nexa_portail_doc_repondre", { p_dossier: S.dossier, p_id: x.id, p_action: "signer", p_reponse: { nom, conforme, commentaire: com, signature: S._sig.image() } }); await charger();
        return afficher(`<div class="pt-ok">Bon de livraison ${esc(x.num)} signé${conforme ? "" : " avec réserve"} : votre fournisseur est informé.</div>`); }
      if (a === "env") { const fi = zone.querySelector("#fic").files && zone.querySelector("#fic").files[0]; if (!fi) throw new Error("Choisissez un fichier."); if (ev && ev.target) ev.target.disabled = true;
        await envoyerFichier(fi, zone.querySelector("#fcmd").value || null, zone.querySelector("#fnote").value); await charger();
        return afficher(`<div class="pt-ok">Document « ${esc(fi.name)} » envoyé à ${esc(S.nom)}.</div>`); }
    } catch (err) { if (ev && ev.target) ev.target.disabled = false; erreur(err.message); } };

  const vueDocuments = (msg) => { const q = (S.rech || "").toLowerCase().trim(); const L = S.docs.filter(x => (!S.filtreDoc || x.commande === S.filtreDoc || (S.cmds.find(c => c.id === S.filtreDoc) || {}).ref_interne === x.ref) && (!q || (x.type + " " + x.num).toLowerCase().includes(q)));
    $("#vue").innerHTML = `${msg || ""}${aTraiter() ? `<div class="pt-alerte">${aTraiter()} document(s) attendent votre réponse : acceptez la proforma ou signez le bon de livraison à la réception.</div>` : ""}
      <div class="pt-carte"><h2>Mes documents</h2>${L.length ? `<table class="pt-tdocs"><thead><tr><th>Document</th><th>Date</th><th class="r">Montant</th><th>État</th><th></th></tr></thead><tbody>${L.map(x => `<tr><td><b>${esc(x.type)}</b> ${esc(x.num)}${x.auteur === "client" && x.reponse && x.reponse.note ? `<br><span class="pt-mut">${esc(x.reponse.note)}</span>` : ""}</td><td>${dateFr(x.date)}</td><td class="r">${x.montant == null ? "" : m(x.montant)}</td><td>${pillDoc(x)}</td>
          <td class="pt-ligne">${x.auteur === "entreprise" ? `<button data-id="${esc(x.id)}" data-a="voir">Voir</button><button data-id="${esc(x.id)}" data-a="imp">Imprimer ou PDF</button>` : ""}${x.etat === "À accepter" ? `<button class="pri" data-id="${esc(x.id)}" data-a="acc">Accepter</button><button data-id="${esc(x.id)}" data-a="ref">Refuser</button>` : ""}${x.etat === "À signer" ? `<button class="acc" data-id="${esc(x.id)}" data-a="sig">Signer la réception</button>` : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="pt-mut">Aucun document pour l'instant. Vos proformas, bons de livraison, factures, reçus et relevés arrivent ici dès que votre fournisseur les établit.</p>`}<div id="docv"></div></div>
      <div class="pt-carte" id="envoi-doc">${formEnvoi("")}</div>`;
    $("#vue").onclick = e => { const a = e.target.dataset.a; if (!a || e.target.closest("#docv .pt-signer")) return; if (a === "env") return actionDoc("env", null, $("#envoi-doc"), null, e); actionDoc(a, S.docs.find(d => d.id === e.target.dataset.id), $("#docv"), () => vueDocuments(), e); }; };

  demarrer();
})();

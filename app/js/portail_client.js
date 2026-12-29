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
  const S = { jeton: null, email: "", exp: 0, refresh: "", dossier: "", nom: "", panier: {}, vue: "catalogue", cat: [], cmds: [], docs: [], filtreDoc: "" };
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
  const connexion = (msg, mode) => { $("#pt-compte").innerHTML = ""; const code = mode === "code" || mode === "oubli";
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
  const choisirMdp = (motif, msg) => { $("#pt-compte").innerHTML = `${esc(S.email)} <button id="dec">Déconnexion</button>`; $("#dec").onclick = deconnexion;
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
  const entete = () => { $("#pt-compte").innerHTML = `${esc(S.email)}${S.nom ? " · " + esc(S.nom) : ""} <button id="chg">Changer d'entreprise</button><button id="dec">Déconnexion</button>`; $("#dec").onclick = deconnexion; $("#chg").onclick = () => { S.dossier = ""; garder(); demarrer(); }; };

  const demarrer = async (bandeau) => { if (!S.jeton) return connexion();
    // 3.39 : après une connexion par code ou un mot de passe provisoire, le client choisit son mot de passe (sauf s'il en a déjà un et que ce n'est pas un oubli)
    if (S.mdpChoix) { let deja = false; if (S.mdpChoix === "premiere") { try { const u = await lireCompte(); const m = (u && u.user_metadata) || {}; deja = !!m.mdp_portail && !m.mdp_provisoire; } catch (e) {} }
      if (!deja) return choisirMdp(S.mdpChoix); S.mdpChoix = ""; garder(); }
    try { if (!S.dossier) { const L = await rpc("nexa_portail_mes_fournisseurs", {}); if (!L.length) { entete(); $("#pt").innerHTML = `<div class="pt-carte"><h1>Aucun accès</h1><p>Cette adresse n'a été invitée par aucune entreprise. Demandez à votre fournisseur de vous inviter au portail avec <b>${esc(S.email)}</b>.</p></div>`; return; }
        if (L.length === 1) { S.dossier = L[0].dossier; S.nom = L[0].nom; } else { entete(); $("#pt").innerHTML = `<div class="pt-carte"><h1>Choisissez l'entreprise</h1>${L.map(x => `<p><button data-d="${esc(x.dossier)}" data-n="${esc(x.nom)}">${esc(x.nom)}</button></p>`).join("")}</div>`; document.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { S.dossier = b.dataset.d; S.nom = b.dataset.n; garder(); demarrer(); }); return; } garder(); }
      entete(); await charger(); afficher(); if (bandeau) $("#pt").insertAdjacentHTML("afterbegin", bandeau); } catch (e) { if (/non autorisé|expir|reconnect/i.test(e.message)) { S.dossier = ""; garder(); } connexion(e.message); } };
  const charger = async () => { [S.cat, S.cmds, S.docs] = await Promise.all([rpc("nexa_portail_catalogue", { p_dossier: S.dossier }), rpc("nexa_portail_mes_commandes", { p_dossier: S.dossier }),
    rpc("nexa_portail_mes_documents", { p_dossier: S.dossier }).catch(() => [])]); S.liv = (await rpc("nexa_portail_mes_reglages", { p_dossier: S.dossier }).catch(() => null)) || {}; S.docs = Array.isArray(S.docs) ? S.docs : []; };

  const pill = s => `<span class="pt-pill ${["Refusée", "Annulée"].includes(s) ? "err" : s === "Réceptionnée" ? "ok" : ["Expédiée", "Prête à retirer", "Livrée"].includes(s) ? "warn" : ""}">${esc(s)}</span>`;
  const afficher = (msg) => { const n = Object.values(S.panier).filter(q => q > 0).length;
    $("#pt").innerHTML = `<div class="pt-onglets"><button class="${S.vue === "catalogue" ? "on" : ""}" data-v="catalogue">Catalogue</button><button class="${S.vue === "panier" ? "on" : ""}" data-v="panier">Panier (${n})</button><button class="${S.vue === "commandes" ? "on" : ""}" data-v="commandes">Mes commandes (${S.cmds.length})</button><button class="${S.vue === "documents" ? "on" : ""}" data-v="documents">Mes documents${aTraiter() ? ` <span class="pt-badge">${aTraiter()}</span>` : ` (${S.docs.length})`}</button></div>${msg || ""}<div id="vue"></div>`;
    document.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { S.vue = b.dataset.v; S.filtreDoc = ""; afficher(); });
    ({ catalogue: vueCatalogue, panier: vuePanier, commandes: vueCommandes, documents: vueDocuments })[S.vue] ? ({ catalogue: vueCatalogue, panier: vuePanier, commandes: vueCommandes, documents: vueDocuments })[S.vue]() : vueCatalogue(); };
  const vueCatalogue = () => { $("#vue").innerHTML = `<div class="pt-carte"><h2>${esc(S.nom)} · catalogue</h2><input id="rech" placeholder="Rechercher un article"><table style="margin-top:10px"><thead><tr><th>Article</th><th>Unité</th><th class="r">Prix HT</th><th class="r">Quantité</th></tr></thead><tbody id="lc"></tbody></table></div>`;
    const lignes = f => S.cat.filter(a => !f || (a.des + " " + a.code).toLowerCase().includes(f)).map(a => `<tr><td>${esc(a.des)}<br><span class="pt-mut">${esc(a.code)}</span></td><td>${esc(a.unite)}</td><td class="r">${m(a.prix)}</td><td class="r"><input class="pt-qte r" data-a="${esc(a.id)}" inputmode="decimal" value="${S.panier[a.id] || ""}" placeholder="0"></td></tr>`).join("") || `<tr><td colspan="4" class="pt-mut">Aucun article publié.</td></tr>`;
    $("#lc").innerHTML = lignes(""); $("#rech").oninput = e => { $("#lc").innerHTML = lignes(e.target.value.toLowerCase()); };
    $("#vue").onchange = e => { const id = e.target.dataset.a; if (!id) return; const q = Number(String(e.target.value).replace(",", ".")); if (q > 0) S.panier[id] = q; else delete S.panier[id]; garder(); const b = document.querySelector("[data-v=panier]"); if (b) b.textContent = "Panier (" + Object.keys(S.panier).length + ")"; }; };
  const vuePanier = () => { const L = Object.entries(S.panier).map(([id, q]) => ({ a: S.cat.find(x => x.id === id), q })).filter(x => x.a);
    const liv = S.liv || {}; const retraitOk = liv.retrait !== false; if (!S.mode || (S.mode === "retrait" && !retraitOk)) S.mode = "livraison";
    const htA = L.reduce((t, x) => t + x.q * x.a.prix, 0), ttcA = L.reduce((t, x) => t + x.q * x.a.prix * (1 + x.a.tva / 100), 0);
    // aperçu des frais (le serveur les recalcule à l'envoi) : livraison offerte au-delà du seuil
    const fraisHT = S.mode === "livraison" && liv.actif && Number(liv.montant) > 0 && !(Number(liv.gratuitDes) > 0 && ttcA >= Number(liv.gratuitDes)) ? Number(liv.montant) : 0;
    const ht = htA + fraisHT, ttc = ttcA + fraisHT * (1 + Number(liv.tva || 0) / 100);
    $("#vue").innerHTML = `<div class="pt-carte"><h2>Votre commande</h2>${L.length ? `<table><thead><tr><th>Article</th><th class="r">Qté</th><th class="r">Prix HT</th><th class="r">Montant HT</th></tr></thead><tbody>${L.map(x => `<tr><td>${esc(x.a.des)}</td><td class="r">${x.q} ${esc(x.a.unite)}</td><td class="r">${m(x.a.prix)}</td><td class="r">${m(x.q * x.a.prix)}</td></tr>`).join("")}</tbody></table>
      ${liv.actif || retraitOk ? `<div class="pt-mode"><label><input type="radio" name="mode" value="livraison" ${S.mode === "livraison" ? "checked" : ""}> Livraison${liv.actif && Number(liv.montant) > 0 ? ` · ${esc(liv.libelle || "Frais de livraison")} ${m(liv.montant)} HT${Number(liv.gratuitDes) > 0 ? ` (offerte dès ${m(liv.gratuitDes)})` : ""}` : ""}</label>${retraitOk ? `<label><input type="radio" name="mode" value="retrait" ${S.mode === "retrait" ? "checked" : ""}> Retrait en magasin (sans frais)</label>` : ""}</div>` : ""}
      ${fraisHT ? `<p class="r">${esc(liv.libelle || "Frais de livraison")} : ${m(fraisHT)} HT</p>` : S.mode === "livraison" && liv.actif && Number(liv.montant) > 0 ? `<p class="r pt-ok" style="display:block">Livraison offerte</p>` : ""}
      <p class="r">Total HT ${m(ht)} · <b>Total TTC ${m(ttc)}</b></p><p class="pt-mut">Prix indicatifs du catalogue : la facture normalisée de votre fournisseur fait foi.</p>
      <label>Adresse de livraison</label><input id="adr"><label>Commentaire</label><textarea id="com"></textarea><p class="pt-ligne" style="margin-top:12px"><button class="pri" id="env">Envoyer la commande</button><button id="vid">Vider le panier</button></p>` : `<p class="pt-mut">Votre panier est vide : ajoutez des quantités dans le catalogue.</p>`}</div>`;
    if (!L.length) return; document.querySelectorAll("[name=mode]").forEach(r => r.onchange = () => { S.mode = r.value; const a = $("#adr").value, c = $("#com").value; vuePanier(); $("#adr").value = a; $("#com").value = c; });
    $("#vid").onclick = () => { S.panier = {}; garder(); afficher(); };
    $("#env").onclick = async () => { const b = $("#env"); b.disabled = true; S.cle = S.cle || (Date.now().toString(36) + Math.random().toString(36).slice(2)); // même clé si on renvoie après une coupure : une seule commande
      try { const r = await rpc("nexa_portail_commander", { p_dossier: S.dossier, p_lignes: L.map(x => ({ id: x.a.id, qte: x.q })), p_cle: S.cle, p_commentaire: $("#com").value, p_adresse: $("#adr").value, p_mode: S.mode || "livraison" });
        S.panier = {}; S.cle = null; garder(); await charger(); S.vue = "commandes"; afficher(`<div class="pt-ok">Commande n° ${esc(r.numero || "")} envoyée : vous serez informé ici de son traitement.</div>`); }
      catch (e) { b.disabled = false; afficher(`<div class="pt-err">${esc(e.message)}</div>`); } }; };
  const vueCommandes = () => { $("#vue").innerHTML = S.cmds.length ? S.cmds.map(c => `<div class="pt-carte" data-c="${esc(c.id)}"><div class="pt-ligne" style="justify-content:space-between"><h2>Commande n° ${esc(c.numero)} · ${new Date(c.cree_le).toLocaleDateString("fr-FR")}</h2>${pill(c.statut)}</div>
      <div class="pt-etapes">${ETAPES.map((e, i) => `<span class="${ETAPES.indexOf(c.statut) > i ? "fait" : c.statut === e || (c.statut === "Prête à retirer" && e === "Expédiée") ? "on" : ""}">${e}</span>`).join("")}</div>
      <p>${c.lignes.map(l => esc(l.qte + " " + (l.unite || "") + " · " + l.des)).join("<br>")}</p>${(c.frais || []).length ? `<p class="pt-mut">${c.frais.map(x => esc(x.des) + " : " + m(x.montant) + " HT").join(" · ")}</p>` : ""}${c.mode === "retrait" ? `<p class="pt-mut">Retrait en magasin</p>` : ""}<p><b>Total TTC ${m(c.total_ttc)}</b>${c.ref_interne ? ` <span class="pt-mut">· référence ${esc(c.ref_interne)}</span>` : ""}</p>
      ${c.motif ? `<div class="pt-alerte">${esc(c.motif)}</div>` : ""}${c.livraison && c.livraison.mode ? `<p class="pt-mut">${c.livraison.mode === "retrait" ? "Prête à retirer" : "Expédiée"} le ${esc(c.livraison.date || "")}${c.livraison.transporteur ? " · " + esc(c.livraison.transporteur) : ""}${c.livraison.suivi ? " · " + esc(c.livraison.suivi) : ""}</p>` : ""}
      ${(c.documents || []).length ? `<p>Documents : ${c.documents.map((x, i) => `<button data-doc="${i}">${esc(x.type + " " + x.num)}</button>`).join(" ")}</p><div class="pt-docv"></div>` : ""}
      ${docsCommande(c).length ? `<p>Documents de la commande : ${docsCommande(c).map(x => esc(x.type + " " + x.num) + " " + pillDoc(x)).join(" · ")} <button data-act="docs">Voir les documents</button></p>` : ""}
      ${c.reception && c.reception.le ? `<div class="${c.reception.conforme ? "pt-ok" : "pt-alerte"}">Réception confirmée le ${new Date(c.reception.le).toLocaleString("fr-FR")}${c.reception.conforme ? "" : " avec réserve : " + esc(c.reception.commentaire)}</div>` : ""}
      <h3 style="font-size:14px;margin:12px 0 4px">Messages</h3>${(c.messages || []).map(x => `<div class="pt-msg ${x.auteur === "client" ? "moi" : ""}"><span class="pt-mut">${x.auteur === "client" ? "Vous" : esc(S.nom)} · ${new Date(x.le).toLocaleString("fr-FR")}</span><br>${esc(x.texte)}</div>`).join("") || `<p class="pt-mut">Aucun message.</p>`}
      <div class="pt-ligne" style="margin-top:8px"><input data-msg placeholder="Écrire au fournisseur" style="flex:1"><button data-act="msg">Envoyer</button></div>
      <p class="pt-ligne" style="margin-top:10px">${["Expédiée", "Prête à retirer", "Livrée"].includes(c.statut) ? `<button class="pri" data-act="ok">Confirmer la réception</button><button data-act="res">Réception avec réserve</button>` : ""}${c.statut === "Envoyée" ? `<button class="dan" data-act="ann">Annuler la commande</button>` : ""}</p></div>`).join("") : `<div class="pt-carte"><p class="pt-mut">Aucune commande pour l'instant.</p></div>`;
    $("#vue").onclick = async e => { const carte = e.target.closest("[data-c]"); if (!carte) return; const c = S.cmds.find(x => x.id === carte.dataset.c);
      const di = e.target.dataset.doc; if (di !== undefined) { const zone = carte.querySelector(".pt-docv"); const f = document.createElement("iframe"); f.className = "pt-doc"; f.setAttribute("sandbox", ""); f.srcdoc = propre(c.documents[+di].html || "<p>Document vide</p>"); zone.innerHTML = ""; zone.appendChild(f);
        const p = document.createElement("button"); p.textContent = "Imprimer ce document"; p.onclick = () => { const w = window.open("", "_blank"); if (w) { w.document.write(propre(c.documents[+di].html)); w.document.close(); w.print(); } }; zone.appendChild(p); return; }
      const a = e.target.dataset.act; if (!a) return;
      if (a === "docs") { S.vue = "documents"; S.filtreDoc = c.id; return afficher(); }
      try { if (a === "msg") { const t = carte.querySelector("[data-msg]").value.trim(); if (!t) return; await rpc("nexa_portail_ecrire", { p_dossier: S.dossier, p_id: c.id, p_texte: t }); }
        if (a === "ok") await rpc("nexa_portail_confirmer", { p_dossier: S.dossier, p_id: c.id, p_conforme: true, p_commentaire: "" });
        if (a === "res") { const t = prompt("Qu'est-ce qui ne va pas ? (manquant, article abîmé…)"); if (!t) return; await rpc("nexa_portail_confirmer", { p_dossier: S.dossier, p_id: c.id, p_conforme: false, p_commentaire: t }); }
        if (a === "ann") { if (!confirm("Annuler la commande n° " + c.numero + " ?")) return; await rpc("nexa_portail_annuler", { p_dossier: S.dossier, p_id: c.id, p_motif: "" }); }
        await charger(); afficher(); } catch (err) { afficher(`<div class="pt-err">${esc(err.message)}</div>`); } }; };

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

  const vueDocuments = (msg) => { if (msg) document.querySelectorAll("#pt > .pt-ok, #pt > .pt-err").forEach(n => n.remove()); const L = S.docs.filter(x => !S.filtreDoc || x.commande === S.filtreDoc || (S.cmds.find(c => c.id === S.filtreDoc) || {}).ref_interne === x.ref);
    const rel = S.docs.filter(x => x.type === "Relevé de compte").sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    $("#vue").innerHTML = `${msg || ""}${rel ? `<div class="pt-carte pt-solde"><div><span class="pt-mut">Votre compte au ${new Date(rel.date).toLocaleDateString("fr-FR")}</span><br><b>${Number(rel.montant) > 0 ? "Reste à payer " + m(rel.montant) : Number(rel.montant) < 0 ? "Avance " + m(-rel.montant) : "Compte soldé"}</b></div><button data-id="${esc(rel.id)}" data-a="voir">Voir le relevé</button></div>` : ""}
      ${aTraiter() ? `<div class="pt-alerte">${aTraiter()} document(s) attendent votre réponse : acceptez la proforma ou signez le bon de livraison à la réception.</div>` : ""}
      ${S.filtreDoc ? `<p class="pt-mut">Documents de la commande sélectionnée · <button data-a="tous">Voir tous les documents</button></p>` : ""}
      <div class="pt-carte"><h2>Mes documents</h2>${L.length ? `<table><thead><tr><th>Document</th><th>Date</th><th class="r">Montant</th><th>État</th><th></th></tr></thead><tbody>${L.map(x => `<tr><td><b>${esc(x.type)}</b> ${esc(x.num)}${x.auteur === "client" && x.reponse && x.reponse.note ? `<br><span class="pt-mut">${esc(x.reponse.note)}</span>` : ""}</td><td>${x.date ? new Date(x.date).toLocaleDateString("fr-FR") : ""}</td><td class="r">${x.montant == null ? "" : m(x.montant)}</td><td>${pillDoc(x)}</td>
          <td class="pt-ligne">${x.auteur === "entreprise" ? `<button data-id="${esc(x.id)}" data-a="voir">Voir</button><button data-id="${esc(x.id)}" data-a="imp">Imprimer ou PDF</button>` : ""}${x.etat === "À accepter" ? `<button class="pri" data-id="${esc(x.id)}" data-a="acc">Accepter</button><button data-id="${esc(x.id)}" data-a="ref">Refuser</button>` : ""}${x.etat === "À signer" ? `<button class="pri" data-id="${esc(x.id)}" data-a="sig">Signer la réception</button>` : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="pt-mut">Aucun document pour l'instant. Vos proformas, bons de livraison, factures, reçus et relevés arrivent ici dès que votre fournisseur les établit.</p>`}<div id="docv"></div></div>
      <div class="pt-carte"><h2>Envoyer un document à ${esc(S.nom)}</h2><p class="pt-mut">Bon de commande signé, preuve de paiement, photo d'un article abîmé… PDF ou photo, 3 Mo au plus.</p>
        <label>Fichier</label><input type="file" id="fic" accept="application/pdf,image/jpeg,image/png,image/webp"><label>Commande concernée</label><select id="fcmd"><option value="">Aucune</option>${S.cmds.map(c => `<option value="${esc(c.id)}">Commande n° ${esc(c.numero)}</option>`).join("")}</select>
        <label>Note pour le fournisseur</label><input id="fnote" maxlength="500"><p style="margin-top:10px"><button class="pri" data-a="env">Envoyer le document</button></p></div>`;
    $("#vue").onclick = async e => { const a = e.target.dataset.a; if (!a) return; const x = S.docs.find(d => d.id === e.target.dataset.id); const zone = $("#docv");
      try {
        if (a === "tous") { S.filtreDoc = ""; return vueDocuments(); }
        if (a === "voir") { const f = document.createElement("iframe"); f.className = "pt-doc"; f.setAttribute("sandbox", ""); f.title = x.type + " " + x.num; f.srcdoc = propre(x.html || "<p>Document vide</p>"); zone.innerHTML = `<h3 style="font-size:14px;margin:12px 0 4px">${esc(x.type + " " + x.num)}</h3>`; zone.appendChild(f); f.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
        if (a === "imp") return imprimer(x.html);
        if (a === "acc") { const nom = prompt("Votre nom (accord sur la proforma " + x.num + ") :", ""); if (nom === null) return; await rpc("nexa_portail_doc_repondre", { p_dossier: S.dossier, p_id: x.id, p_action: "accepter", p_reponse: { nom } }); await charger(); return afficher(`<div class="pt-ok">Proforma ${esc(x.num)} acceptée : votre fournisseur est informé.</div>`); }
        if (a === "ref") { const t = prompt("Pourquoi refusez-vous la proforma " + x.num + " ?"); if (!t) return; await rpc("nexa_portail_doc_repondre", { p_dossier: S.dossier, p_id: x.id, p_action: "refuser", p_reponse: { commentaire: t } }); await charger(); return afficher(`<div class="pt-ok">Réponse envoyée.</div>`); }
        if (a === "sig") { zone.innerHTML = `<div class="pt-signer"><h3 style="font-size:14px;margin:12px 0 4px">Réception du bon de livraison ${esc(x.num)}</h3><p class="pt-mut">Vérifiez la marchandise, puis signez dans le cadre avec le doigt ou la souris.</p>
            <label>Nom de la personne qui reçoit</label><input id="snom" autocomplete="name"><p class="pt-ligne"><label><input type="radio" name="conf" value="1" checked> Tout est conforme</label><label><input type="radio" name="conf" value="0"> Avec réserve</label></p>
            <div id="sres" hidden><label>Réserve (manquant, article abîmé…)</label><textarea id="scom"></textarea></div><canvas id="ssig" width="600" height="200" class="pt-sig" aria-label="Cadre de signature"></canvas>
            <p class="pt-ligne"><button data-a="seff">Effacer la signature</button><button class="pri" data-a="sval" data-id="${esc(x.id)}">Valider la réception</button></p></div>`;
          S._sig = cadreSignature($("#ssig")); zone.querySelectorAll("[name=conf]").forEach(r => r.onchange = () => { $("#sres").hidden = zone.querySelector("[name=conf]:checked").value === "1"; }); zone.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
        if (a === "seff") return S._sig && S._sig.effacer();
        if (a === "sval") { const conforme = zone.querySelector("[name=conf]:checked").value === "1"; const nom = $("#snom").value.trim(); const com = ($("#scom") || {}).value || "";
          if (!nom) throw new Error("Indiquez le nom de la personne qui reçoit la marchandise."); if (!conforme && !com.trim()) throw new Error("Décrivez la réserve (manquant, article abîmé…)."); if (!S._sig || S._sig.vide()) throw new Error("Signez dans le cadre avant de valider.");
          await rpc("nexa_portail_doc_repondre", { p_dossier: S.dossier, p_id: x.id, p_action: "signer", p_reponse: { nom, conforme, commentaire: com, signature: S._sig.image() } }); await charger();
          return afficher(`<div class="pt-ok">Bon de livraison ${esc(x.num)} signé${conforme ? "" : " avec réserve"} : votre fournisseur est informé.</div>`); }
        if (a === "env") { const fi = $("#fic").files && $("#fic").files[0]; if (!fi) throw new Error("Choisissez un fichier.");
          if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(fi.type)) throw new Error("Envoyez un PDF ou une photo (JPEG, PNG)."); if (fi.size > 3 * 1024 * 1024) throw new Error("Fichier trop lourd : 3 Mo au plus.");
          e.target.disabled = true; const data = await lireFichier(fi);
          await rpc("nexa_portail_doc_envoyer", { p_dossier: S.dossier, p_commande: $("#fcmd").value || null, p_nom: fi.name, p_type: fi.type, p_data: data, p_note: $("#fnote").value }); await charger();
          return afficher(`<div class="pt-ok">Document « ${esc(fi.name)} » envoyé à ${esc(S.nom)}.</div>`); }
      } catch (err) { e.target.disabled = false; vueDocuments(`<div class="pt-err">${esc(err.message)}</div>`); } }; };

  demarrer();
})();

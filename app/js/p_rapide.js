/* NexaCompta — saisie rapide (pensée pour le téléphone) : une dépense ou une recette en quelques touches,
   l'écriture comptable est générée automatiquement ; et installation de l'application (Android, ordinateur, iPhone). */
(function () {
  const P = window.PAGES, E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP;
  const d = () => S.cur;
  // natures proposées selon le référentiel (le compte reste modifiable)
  const NAT = {
    SYSCOHADA: { rec: [["Ventes de marchandises", "7011"], ["Prestations de services", "7061"], ["Autres produits", "7581"], ["Apport de l'exploitant", "1013"]] },
    PCG: { rec: [["Ventes de marchandises", "707"], ["Prestations de services", "706"], ["Autres produits", "758"], ["Apport de l'exploitant", "108"]] },
  };
  NAT.PCGMG = NAT.PCG;
  const natures = (D, sens) => sens === "dep"
    ? E.liaisonsOperation(D, "achats").map(x => [x.nom, x.compte, x.id])
    : (NAT[D.ref]?.rec || []).map(([nom, compte], i) => [nom, compte, "rec-" + i]);

  P.qs = { render(host) {
    const D = d(); P._qs = P._qs || { sens: "dep" }; const st = P._qs;
    const pri = [E.liaison(D, 8), E.liaison(D, 7)]; // caisse puis banque en premier ; placements (50), crédits (56) et dépréciations (59) exclus
    let tre = P.comptesTreso().filter(t => !/^(50|51|56|59)/.test(t.v)).sort((a, b) => ((pri.indexOf(a.v) + 1 || 9) - (pri.indexOf(b.v) + 1 || 9)) || a.v.localeCompare(b.v)); const nat = natures(D, st.sens);
    const recents = S.vals("pieces").filter(p => p.origine && p.origine.type === "Saisie rapide").sort((a, b) => (b._u || 0) - (a._u || 0)).slice(0, 8);
    host.innerHTML = A.entete("Saisie rapide", "Une dépense ou une recette : l'écriture est passée pour vous", "") +
      `<div class="qs card"><div class="qsens"><button class="${st.sens === "dep" ? "on dep" : ""}" data-sens="dep">− Dépense</button><button class="${st.sens === "rec" ? "on rec" : ""}" data-sens="rec">+ Recette</button></div>
      <label class="qlab">Montant (${U.esc(D.devise)})</label><input class="qmt" name="mt" inputmode="decimal" autocomplete="off" placeholder="0">
      <label class="qlab">${st.sens === "dep" ? "Pour quoi ?" : "Quelle recette ?"}</label><div class="qnat">${nat.map(([l, c, id], i) => `<button data-nat="${U.esc(id)}" data-compte="${U.esc(c)}" data-nom="${U.esc(l)}" class="${i === 0 ? "on" : ""}">${U.esc(l)}</button>`).join("")}<button data-nat="" data-compte="" data-nom="" class="${nat.length ? "" : "on"}">Autre…</button></div>
      <div class="qautre" style="${nat.length ? "display:none" : ""}"><label class="qlab">Compte</label><div class="ref-input"><input name="cpt" list="dl-comptes" class="mono" autocomplete="off" placeholder="N° de compte"><button type="button" class="ref-add" data-qs-create="compte" title="Créer un compte sans quitter la saisie">+ Créer</button></div></div>
      <label class="qlab">${st.sens === "dep" ? "Payé par" : "Encaissé sur"}</label><div class="qnat qtre">${tre.map((t, i) => `<button data-tre="${U.esc(t.v)}" class="${i === 0 ? "on" : ""}">${U.esc(t.t)}</button>`).join("")}</div><button type="button" class="ref-add" data-qs-create="treso">+ Créer un compte de trésorerie</button>
      <div class="fg"><div class="f half"><label>Date</label><input type="date" name="date" value="${P.qsDate(D)}"></div><div class="f half"><label>Libellé (facultatif)</label><input name="lib" autocomplete="off" placeholder="ex. Carburant moto"></div><div class="f half"><label>N° de la pièce justificative (reçu, facture, ticket)</label><input name="ref" autocomplete="off" placeholder="ex. Reçu 0457"></div>
      <div class="f full"><label>${st.sens === "dep" ? "Fournisseur" : "Client"} (facultatif)</label><div class="ref-input"><input name="tiers" list="dl-tiers" autocomplete="off"><button type="button" class="ref-add" data-qs-create="tiers">+ Créer</button></div></div></div>
      <button class="b pri qok" data-act="ok">Enregistrer</button><p class="mut sm" id="qinfo"></p></div>
      ${recents.length ? `<div class="ch2">Dernières saisies rapides</div><div class="card tcard"><table class="t"><tbody>${recents.map(p => { const l = p.lignes.find(x => !/^5/.test(x.compte)) || p.lignes[0]; const m = p.lignes.filter(x => /^5/.test(x.compte)).reduce((a, x) => a + E.num(x.d) - E.num(x.c), 0); return `<tr data-id="${U.esc(p.id)}"><td>${U.d(p.date)}</td><td>${U.esc(p.lib)}</td><td class="mono mut">${U.esc(l.compte)}</td><td class="r ${m < 0 ? "neg" : "g"}">${U.m(m)}</td></tr>`; }).join("")}</tbody></table></div>` : ""}`;
    const q = s => host.querySelector(s); let nature = nat.length ? nat[0][1] : "", nomNat = nat.length ? nat[0][0] : "", treso = tre.length ? tre[0].v : "";
    const drawTreso = () => { const pri = [E.liaison(D, 8), E.liaison(D, 7)]; tre = P.comptesTreso().filter(t => !/^(50|51|56|59)/.test(t.v)).sort((a, b) => ((pri.indexOf(a.v) + 1 || 9) - (pri.indexOf(b.v) + 1 || 9)) || a.v.localeCompare(b.v)); q(".qtre").innerHTML = tre.map(t => `<button data-tre="${U.esc(t.v)}" class="${t.v === treso ? "on" : ""}">${U.esc(t.t)}</button>`).join(""); treHandlers(); };
    const treHandlers = () => q(".qtre").querySelectorAll("[data-tre]").forEach(b => b.onclick = () => { q(".qtre").querySelectorAll("[data-tre]").forEach(x => x.classList.remove("on")); b.classList.add("on"); treso = b.dataset.tre; info(); });
    const info = () => { const c = nature || q("[name=cpt]").value.trim(); q("#qinfo").textContent = c && treso ? "Écriture : " + (st.sens === "dep" ? "débit " + c + " / crédit " + treso : "débit " + treso + " / crédit " + c) + " · journal " + E.journalTreso(D, treso) : ""; };
    host.querySelectorAll("[data-sens]").forEach(b => b.onclick = () => { st.sens = b.dataset.sens; P.qs.render(host); });
    host.querySelectorAll("[data-nat]").forEach(b => b.onclick = () => { host.querySelectorAll("[data-nat]").forEach(x => x.classList.remove("on")); b.classList.add("on"); nature = b.dataset.compte; nomNat = b.dataset.nom; q(".qautre").style.display = nature ? "none" : ""; if (!nature) q("[name=cpt]").focus(); info(); });
    treHandlers();
    host.querySelectorAll("[data-qs-create]").forEach(b => b.onclick = () => A.action(async () => {
      let value;
      if (b.dataset.qsCreate === "compte") {
        const current = q("[name=cpt]").value.trim(), parent = E.compte(D, current) ? current : null;
        value = await P.compteForm(null, { ...(parent ? { parent } : {}), keepParent: true });
        if (value) { nature = ""; q(".qautre").style.display = ""; q("[name=cpt]").value = value; }
      } else if (b.dataset.qsCreate === "treso") {
        value = await P.compteForm(null, { prefixe: "5", keepParent: true });
        if (value) { treso = value; drawTreso(); }
      } else if (b.dataset.qsCreate === "tiers") value = await P.tiersForm(null, { type: st.sens === "dep" ? "Fournisseur" : "Client", keepParent: true });
      if (b.dataset.qsCreate === "tiers" && value) q("[name=tiers]").value = value;
      info();
    }));
    q("[name=cpt]").oninput = info; info(); setTimeout(() => q(".qmt").focus(), 50);
    host.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => location.hash = "#/sai/" + tr.dataset.id);
    q("[data-act=ok]").onclick = () => A.action(async () => {
      const mt = E.round(E.num(q("[name=mt]").value), E.dec(D)); if (!(mt > 0)) { q(".qmt").focus(); throw new Error("Indiquez le montant."); }
      const c = (nature || q("[name=cpt]").value.trim()).split(" ")[0]; if (!c) throw new Error("Choisissez la nature ou indiquez le compte.");
      if (!(E.compteValide(D, c) || S.creerSousCompte(c))) throw new Error("Compte inconnu : " + c);
      if (/^5/.test(c)) throw new Error("Pour un virement entre caisse et banque, utilisez la saisie d'écriture.");
      if (!treso) throw new Error("Aucun compte de trésorerie : créez-en un dans le plan comptable.");
      const date = q("[name=date]").value; if (!E.validIso(date) || date < D.exoDebut || date > D.exoFin) throw new Error("La date doit être dans l'exercice ouvert (" + U.d(D.exoDebut) + " – " + U.d(D.exoFin) + ").");
      const tiers = q("[name=tiers]").value.trim();
      const lib = q("[name=lib]").value.trim() || nomNat || (E.libCompte(D, c) || (st.sens === "dep" ? "Dépense" : "Recette"));
      const tCode = tiers && D.tiers[tiers] ? tiers : "";
      const lignes = st.sens === "dep" ? [{ compte: c, d: mt, c: 0, lib, tiers: /^4/.test(c) ? tCode : "" }, { compte: treso, d: 0, c: mt, lib }] : [{ compte: treso, d: mt, c: 0, lib }, { compte: c, d: 0, c: mt, lib, tiers: /^4/.test(c) ? tCode : "" }];
      const ref = q("[name=ref]").value.trim(); if (!ref && A.peutValider()) { q("[name=ref]").focus(); throw new Error("Indiquez le n° de la pièce justificative (reçu, facture, ticket) : chaque écriture doit la citer (AUDCIF art. 17)."); }
      const p = { ref, jrn: E.journalTreso(D, treso), date, lib: lib + (tiers && !tCode ? " · " + tiers : tCode ? " · " + D.tiers[tCode].nom : ""), lignes, origine: { type: "Saisie rapide" } };
      const err = E.verifierPiece(D, p); if (err.length) throw new Error(err[0]);
      S.assurerComptes([c, treso]); const pc = S.enregistrerPiece(p, A.peutValider() ? "valide" : "brouillon");
      U.toast((st.sens === "dep" ? "Dépense" : "Recette") + " de " + U.m(mt) + " enregistrée (pièce " + pc.num + ")."); P.qs.render(host);
    });
  } };
  P.qsDate = D => { const t = E.today(); return t > D.exoFin ? D.exoFin : t < D.exoDebut ? D.exoDebut : t; };

  // ---------- installation de l'application ----------
  const I = window.INSTALL = {
    ios: () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    installee: () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true || (window.NATIF && NATIF.installee()),
    peut: () => !I.installee() && (!!I._evt || I.ios()),
    proposer: async () => {
      if (I._evt) { I._evt.prompt(); const r = await I._evt.userChoice.catch(() => null); I._evt = null; if (r && r.outcome === "accepted") U.toast("NexaCompta est installée : retrouvez-la sur l'écran d'accueil."); return; }
      if (I.ios()) return U.alert("Installer NexaCompta sur l'iPhone", `<ol class="etapes"><li>Ouvrez cette page dans <b>Safari</b>.</li><li>Touchez le bouton <b>Partager</b> (carré avec une flèche vers le haut).</li><li>Choisissez <b>Sur l'écran d'accueil</b>, puis <b>Ajouter</b>.</li><li>Ouvrez NexaCompta depuis son icône.</li></ol>
        <div class="banner warn">Important sur iPhone : Safari peut effacer les données d'un site non installé après 7 jours sans visite. Installez l'application et activez la sauvegarde en ligne (Paramètres → Synchronisation) pour ne rien perdre.</div>`);
    },
    bandeau: () => { if (!I.peut() || (S.app && S.app.installRefus)) return ""; return `<div class="banner info binst">${I.ios() ? "Sur iPhone, installez NexaCompta sur l'écran d'accueil : vos données sont mieux protégées et l'application s'ouvre comme une appli." : "Installez NexaCompta sur cet appareil : ouverture en un clic, fonctionnement sans Internet."} <button class="b pri sm" data-inst="1">Installer</button> <button class="b ghost sm" data-inst="0">Plus tard</button></div>`; },
  };
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); I._evt = e; const z = document.querySelector("#binst"); if (z) z.innerHTML = I.bandeau(); });
  window.addEventListener("appinstalled", () => { I._evt = null; const z = document.querySelector("#binst"); if (z) z.innerHTML = ""; });
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-inst]"); if (!b) return; e.preventDefault(); if (b.dataset.inst === "1") I.proposer(); else { S.app.installRefus = Date.now(); S.saveApp(); const z = document.querySelector("#binst"); if (z) z.innerHTML = ""; } }, true);
})();

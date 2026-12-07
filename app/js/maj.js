/* NexaCompta — mises à jour sans désinstallation.
   - Navigateur / PWA : le service worker charge la nouvelle version automatiquement (rien à faire).
   - Windows : mise à jour automatique (electron-updater, voir installateurs/windows/main.js).
   - Android : l'application vérifie la dernière version publiée sur GitHub ; l'utilisateur télécharge le nouvel APK
     et touche « Mettre à jour » : il s'installe PAR-DESSUS l'ancien (même signature, numéro de version supérieur),
     toutes les données sont conservées. Une sauvegarde est faite avant. */
(function () {
  const S = () => window.STORE, U = () => window.UI;
  const DEPOT = (window.NEXA_CONFIG && NEXA_CONFIG.depotVersions) || "anathhanou-max/NexaCompta-telechargements";
  const cmp = (a, b) => { const x = String(a).replace(/^v/, "").split(/[.-]/).map(n => parseInt(n, 10) || 0), y = String(b).replace(/^v/, "").split(/[.-]/).map(n => parseInt(n, 10) || 0); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
  const M = window.MAJ = {
    comparer: cmp,
    // canal « play » : installée depuis Google Play, c'est le Play Store qui fait les mises à jour (pas de téléchargement d'APK)
    play: () => !!(window.NEXA_CONFIG && NEXA_CONFIG.canal === "play"),
    PLAY_URL: "https://play.google.com/store/apps/details?id=com.nexacompta.app",
    android: () => !M.play() && window.NATIF && NATIF.estNatif() && NATIF.plateforme() === "android",
    // dernière version publiée (release GitHub non brouillon, non préversion)
    derniere: async () => {
      const r = await fetch("https://api.github.com/repos/" + DEPOT + "/releases/latest", { headers: { Accept: "application/vnd.github+json" } }); if (!r.ok) throw new Error(r.status === 404 ? "Aucune version publiée n'est accessible pour le moment (dépôt de téléchargement " + DEPOT + " introuvable ou privé)." : "Service de mise à jour indisponible (GitHub " + r.status + ").");
      const j = await r.json(); const apk = (j.assets || []).find(a => /\.apk$/i.test(a.name) && !/test|debug|non-?sign/i.test(a.name));
      return { version: String(j.tag_name || "").replace(/^v/, ""), notes: j.body || "", page: j.html_url, apk: apk ? apk.browser_download_url : "", taille: apk ? apk.size : 0 };
    },
    // vérification discrète (au plus toutes les 12 h) ; renvoie l'info si une version plus récente existe
    verifier: async (force) => {
      if (!M.android() || !navigator.onLine) return null; const a = S().app;
      if (!force && a.majVerifieeLe && Date.now() - a.majVerifieeLe < 12 * 3600 * 1000) return a.majDispo && cmp(a.majDispo.version, window.APP.version) > 0 ? a.majDispo : null;
      try { const d = await M.derniere(); a.majVerifieeLe = Date.now(); a.majDispo = d.apk && cmp(d.version, window.APP.version) > 0 ? d : null; await S().saveApp(); return a.majDispo; } catch (e) { return null; }
    },
    bandeau: () => { const d = S().app && S().app.majDispo; if (!M.android() || !d || cmp(d.version, window.APP.version) <= 0) return ""; return `<div class="banner info bmaj">Nouvelle version <b>${U().esc(d.version)}</b> disponible (vous avez la ${U().esc(window.APP.version)}). <button class="b pri sm" data-maj="1">Mettre à jour</button></div>`; },
    installer: async () => {
      const d = S().app.majDispo || await M.verifier(true); if (!d || !d.apk) return U().toast("Vous avez déjà la dernière version (" + window.APP.version + ").");
      const ok = await U().modal({ title: "Mettre à jour NexaCompta " + d.version, w: 560, ok: "Télécharger la mise à jour",
        html: `<p>La mise à jour s'installe <b>par-dessus</b> l'application actuelle : <b>ne la désinstallez pas</b>, vos dossiers et réglages sont conservés.</p>
          <ol class="etapes"><li>Touchez « Télécharger la mise à jour » (${d.taille ? Math.round(d.taille / 1048576) + " Mo" : "APK"}).</li><li>Ouvrez le fichier téléchargé (notification ou dossier Téléchargements).</li><li>Touchez <b>Mettre à jour</b> (autorisez l'installation depuis le navigateur si Android le demande).</li><li>Rouvrez NexaCompta.</li></ol>
          ${d.notes ? `<details><summary>Nouveautés</summary><pre class="notesmaj">${U().esc(d.notes.slice(0, 3000))}</pre></details>` : ""}<p class="mut sm">Une sauvegarde de vos dossiers est faite avant le téléchargement.</p>` });
      if (!ok) return;
      try { if (window.SAUV && S().cur) await SAUV.auto(true); } catch (e) {}
      await NATIF.ouvrirExterne(d.apk);
    },
    // bouton « Mettre à jour » : PC (Windows), téléphone (Android) et navigateur
    maintenant: async () => {
      if (!navigator.onLine) return U().toast("Pas de connexion Internet : réessayez une fois connecté.", "err");
      // mise à jour de l'application elle-même (navigateur, Windows, Android) : téléchargée, vérifiée et appliquée tout de suite
      if (window.MAJAUTO && MAJAUTO.active()) { U().toast("Recherche d'une mise à jour…", "info"); const m = await MAJAUTO.verifier(); if (m) { clearTimeout(MAJAUTO._t); return MAJAUTO.appliquer(m); } if (!M.android() && !(window.nexaNatif && nexaNatif.majVerifier)) return U().alert("Mise à jour", `<p>Vous avez déjà la dernière version : <b>${U().esc(window.APP.version)}</b>.</p>`); }
      if (M.play()) { await U().alert("Mise à jour", `<p>Cette version vient de <b>Google Play</b> : les mises à jour s'installent par le Play Store, vos dossiers sont conservés.</p><p class="mut sm">La page NexaCompta du Play Store va s'ouvrir : touchez « Mettre à jour » si le bouton est proposé.</p>`); return NATIF.ouvrirExterne(M.PLAY_URL); }
      if (window.nexaNatif && nexaNatif.majVerifier) {
        U().toast("Recherche d'une mise à jour…", "info"); const r = await nexaNatif.majVerifier();
        if (r.etat === "store") return U().alert("Mise à jour", `<p>Cette version vient du <b>Microsoft Store</b> : il installe les mises à jour automatiquement. La page « Téléchargements et mises à jour » du Store vient de s'ouvrir.</p>`);
        if (r.etat === "a-jour") return U().alert("Mise à jour", `<p>Vous avez déjà la dernière version : <b>${U().esc(window.APP.version)}</b>.</p>`);
        if (r.etat === "disponible") return U().alert("Mise à jour", `<p>La version <b>${U().esc(r.version)}</b> est en cours de téléchargement. Une fenêtre vous proposera de redémarrer pour l'installer dans quelques instants. Vos dossiers sont conservés.</p>`);
        if (r.etat === "prete") { if (await U().confirm("La version " + r.version + " est prête. Redémarrer NexaCompta maintenant pour l'installer ? Vos dossiers sont conservés.", "Redémarrer")) nexaNatif.majInstaller(); return; }
        return U().alert("Mise à jour", `<p class="err">${U().esc(r.message || "Vérification impossible pour le moment.")}</p>`);
      }
      if (M.android()) { try { const d = await M.verifier(true); if (!d) { try { await M.derniere(); } catch (e) { return U().alert("Mise à jour", `<p class="err">${U().esc(e.message)}</p>`); } return U().alert("Mise à jour", `<p>Vous avez déjà la dernière version : <b>${U().esc(window.APP.version)}</b>.</p>`); } return M.installer(); } catch (e) { return U().alert("Mise à jour", `<p class="err">${U().esc(e.message)}</p>`); } }
      // navigateur / application installée depuis le navigateur : le service worker récupère la nouvelle version
      const reg = "serviceWorker" in navigator && await navigator.serviceWorker.getRegistration().catch(() => null);
      if (!reg) { location.reload(); return; }
      U().toast("Recherche d'une mise à jour…", "info"); await reg.update().catch(() => {}); await new Promise(r => setTimeout(r, 2500));
      if (reg.waiting || reg.installing) { U().toast("Nouvelle version trouvée : rechargement…"); if (reg.waiting) reg.waiting.postMessage && reg.waiting.postMessage({ type: "SKIP_WAITING" }); setTimeout(() => location.reload(), 1200); }
      else U().alert("Mise à jour", `<p>Vous avez déjà la dernière version : <b>${U().esc(window.APP.version)}</b>.</p>`);
    },
    demarrer: () => { if (!M.android() || (window.MAJAUTO && MAJAUTO.active())) return; /* l'application se met à jour toute seule (js/majauto.js) */ setTimeout(() => M.verifier().then(d => { if (d) { const z = document.querySelector("#bmaj"); if (z) z.innerHTML = M.bandeau(); else U().toast("Nouvelle version " + d.version + " disponible : Paramètres → Société et licence → Mettre à jour."); } }), 8000); },
  };
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-maj]")) { e.preventDefault(); window.APP.action(() => M.installer()); } if (e.target.closest && e.target.closest("[data-majm]")) { e.preventDefault(); e.stopPropagation(); const d = document.getElementById("udrop"); if (d) d.hidden = true; window.APP.action(() => M.maintenant()); } }, true);
})();

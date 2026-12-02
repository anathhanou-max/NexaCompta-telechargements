/* NexaCompta — pont vers les applications installées.
   Android (Capacitor) : la WebView ne sait ni télécharger un fichier généré ni imprimer ; les fichiers sont enregistrés
   dans « Documents » puis proposés au partage (WhatsApp, e-mail, Drive, impression…).
   Windows (Electron) et navigateur : téléchargement et impression standards. */
(function () {
  const cap = () => window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform();
  const plug = n => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[n]) || null;
  const enBase64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const nomSur = n => String(n || "fichier").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 120);
  const N = window.NATIF = {
    estNatif: () => !!cap(),
    plateforme: () => cap() ? window.Capacitor.getPlatform() : (navigator.userAgent.includes("Electron") ? "windows" : "web"),
    estElectron: () => navigator.userAgent.includes("Electron"),
    // application installée (Android ou Windows) : les pages externes (paiement, WhatsApp…) s'ouvrent dans le navigateur du système
    installee: () => !!cap() || navigator.userAgent.includes("Electron"),
    ouvrirExterne: async (url) => {
      if (cap()) { const B = plug("Browser"); if (B) { await B.open({ url, presentationStyle: "popover" }); return true; } const AL = plug("AppLauncher"); if (AL) { await AL.openUrl({ url }); return true; } }
      const w = window.open(url, "_blank", "noopener"); return !!w || N.estElectron();
    },
    // enregistre un fichier : téléchargement classique, ou Documents + partage sur Android
    enregistrer: async (blob, nom) => {
      nom = nomSur(nom);
      if (cap()) {
        const FS = plug("Filesystem"), SH = plug("Share");
        if (!FS) throw new Error("Module de fichiers indisponible sur cet appareil.");
        const data = await enBase64(blob);
        const r = await FS.writeFile({ path: "NexaCompta/" + nom, data, directory: "DOCUMENTS", recursive: true });
        if (window.UI && UI.toast) UI.toast("Fichier enregistré dans Documents/NexaCompta : " + nom);
        if (SH) { try { await SH.share({ title: nom, text: nom, url: r.uri, dialogTitle: "Partager ou ouvrir " + nom }); } catch (e) { /* partage annulé */ } }
        return r.uri;
      }
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      return nom;
    },
  };
  // Android : un lien externe ou « target=_blank » ne doit jamais remplacer l'application dans la WebView
  document.addEventListener("click", e => {
    if (!cap()) return; const a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
    const h = a.getAttribute("href") || ""; if (/^(mailto|tel|sms|whatsapp):/i.test(h)) return;
    if (/^https?:/i.test(h) || a.target === "_blank") { e.preventDefault(); N.ouvrirExterne(a.href); }
  }, true);
})();

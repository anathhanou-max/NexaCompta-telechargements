/* NexaCompta — lecture des codes-barres des articles (EAN-13, UPC-A, EAN-8, Code 128), sans bibliothèque ni connexion.
   Lecteur USB ou Bluetooth : il « tape » le code puis Entrée dans le champ. Appareil photo : décodage de l'image ci-dessous. */
(function () {
  const C = {};
  const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
  const PARITE = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
  // largeurs (4 éléments) de chaque chiffre ; G = L retourné
  const larg = s => s.match(/0+|1+/g).map(x => x.length); const WL = L.map(larg), WG = WL.map(w => w.slice().reverse());
  const W128 = "212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232".match(/.{6}/g).map(x => [...x].map(Number));
  C.cleEAN = s => { const d = [...String(s)].map(Number), n = d.length; let t = 0; for (let i = 0; i < n - 1; i++) t += d[i] * ((n - 1 - i) % 2 ? 3 : 1); return (10 - t % 10) % 10 === d[n - 1]; };
  // "" si le code est utilisable, sinon l'explication (un code interne de longueur libre est accepté)
  C.erreur = s => { s = String(s || ""); if (!s) return ""; if (!/^[\x21-\x7e]{3,48}$/.test(s)) return "Code-barres : 3 à 48 caractères, sans espace."; return /^(\d{13}|\d{12}|\d{8})$/.test(s) && !C.cleEAN(s) ? "Code-barres incorrect : le dernier chiffre ne correspond pas. Vérifiez la saisie." : ""; };
  // 3.41.1 : lecteur réglé en clavier QWERTY sur un PC AZERTY (France, Bénin, Belgique) : il « tape » &é"'(-è_çà au lieu de 1234567890.
  // Un code fait seulement de ces caractères (et de chiffres) est remis en chiffres ; un code interne avec lettres (ART-0001) ne change pas.
  const AZ = { "&": "1", "é": "2", "É": "2", "\"": "3", "'": "4", "(": "5", "-": "6", "§": "6", "è": "7", "È": "7", "_": "8", "!": "8", "ç": "9", "Ç": "9", "à": "0", "À": "0" };
  C.clavier = s => { s = String(s || ""); return /^[0-9&éÉ"'(\-§èÈ_!çÇàÀ]{6,}$/.test(s) && /[&éÉ"'(§èÈ_!çÇàÀ]/.test(s) ? [...s].map(x => AZ[x] || x).join("") : s; };
  C.normal = s => { s = C.clavier(String(s || "").trim()); return /^0\d{12}$/.test(s) ? s.slice(1) : s; }; // UPC-A lu comme EAN-13 (0 devant) : même article
  C.estCode = s => /^\d{8}$|^\d{12,14}$/.test(C.normal(s));
  // 3.41.1 : lecteur de codes-barres utilisé sans champ sélectionné : la page ouverte reçoit le code (C.ecoute(hote, fonction)).
  // Un lecteur tape très vite (moins de 60 ms entre deux touches) puis Entrée ; une personne au clavier n'est jamais prise pour un lecteur.
  let ecoute = null, tampon = "", dernier = 0;
  C.ecoute = (hote, f) => { ecoute = hote && f ? { hote, f } : null; };
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("keydown", e => {
    const el = document.activeElement, saisie = el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)), t = Date.now(), vite = t - dernier < 60;
    if (e.key === "Enter") { const c = tampon; tampon = ""; if (vite && c.length >= 6 && !saisie && ecoute && document.body.contains(ecoute.hote) && !document.querySelector(".modal") && C.estCode(c)) { e.preventDefault(); e.stopPropagation(); ecoute.f(C.normal(c)); } return; }
    if (!e.key || e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) { if (e.key !== "Shift") tampon = ""; return; }
    if (!vite) tampon = ""; tampon += e.key; dernier = t;
  }, true);
  C.trouver = (articles, code) => { const c = C.normal(code); return c ? articles.find(a => a.codeBarres && C.normal(a.codeBarres) === c) || articles.find(a => String(a.code).toLowerCase() === c.toLowerCase()) || null : null; };

  const ecart = (runs, i, motif) => { let s = 0; for (let k = 0; k < motif.length; k++) s += runs[i + k]; const u = s / motif.reduce((a, b) => a + b, 0); let e = 0; for (let k = 0; k < motif.length; k++) { const x = Math.abs(runs[i + k] - motif[k] * u) / u; if (x > 0.85) return 9; e += x; } return e / motif.length; };
  const meilleur = (runs, i, motifs) => { let b = -1, be = 0.48, b2 = 9; motifs.forEach((m, k) => { const e = ecart(runs, i, m); if (e < be) { b2 = be; be = e; b = k; } else if (e < b2) b2 = e; }); return b; };
  // runs : largeurs alternées, en commençant par un espace (blanc)
  const ean = runs => {
    const G = [1, 1, 1], M = [1, 1, 1, 1, 1];
    for (const [nb, total] of [[6, 59], [4, 43]]) for (let i = 1; i + total <= runs.length; i += 2) {
      if (ecart(runs, i, G) > 0.5) continue; const u = (runs[i] + runs[i + 1] + runs[i + 2]) / 3; if (runs[i - 1] < u * 4) continue;
      let k = i + 3, g = "", par = "", ok = true;
      for (let n = 0; n < nb && ok; n++, k += 4) { const x = meilleur(runs, k, nb === 6 ? WL.concat(WG) : WL); if (x < 0) ok = false; else { g += x % 10; par += x < 10 ? "L" : "G"; } }
      if (!ok || ecart(runs, k, M) > 0.5) continue; k += 5;
      for (let n = 0; n < nb && ok; n++, k += 4) { const x = meilleur(runs, k, WL); if (x < 0) ok = false; else g += x; }
      if (!ok || ecart(runs, k, G) > 0.5) continue;
      let r = g; if (nb === 6) { const p = PARITE.indexOf(par); if (p < 0) continue; r = p + g; }
      if (C.cleEAN(r)) return r;
    }
    return null;
  };
  const c128 = runs => {
    for (let i = 1; i + 19 <= runs.length; i += 2) {
      const st = [103, 104, 105].find(k => ecart(runs, i, W128[k]) < 0.3); if (st == null) continue;
      const V = [st]; let k = i + 6; while (k + 6 <= runs.length) { const x = meilleur(runs, k, W128); if (x < 0) break; V.push(x); k += 6; if (V.length > 60) break; }
      if (V.length < 3 || k + 7 > runs.length || ecart(runs, k, [2, 3, 3, 1, 1, 1, 2]) > 0.4) continue;
      const cle = V.pop(); if (V.reduce((s, v, j) => s + v * (j || 1), 0) % 103 !== cle) continue;
      let set = { 103: "A", 104: "B", 105: "C" }[st], r = "", saut = null;
      for (const v of V.slice(1)) { const cur = saut || set; saut = null; if (cur === "C") { if (v < 100) r += String(v).padStart(2, "0"); else if (v === 100) set = "B"; else if (v === 101) set = "A"; }
        else if (v < 96) r += cur === "A" && v > 63 ? "" : String.fromCharCode(v + 32); else if (v === 99) set = "C"; else if (v === 98) saut = cur === "A" ? "B" : "A"; else if (v === 100 && cur === "A") set = "B"; else if (v === 101 && cur === "B") set = "A"; }
      if (r.trim().length >= 3) return r.trim();
    }
    return null;
  };
  const ligne = g => { // g : niveaux de gris d'une ligne ; seuil local puis largeurs interpolées
    const n = g.length, w = Math.max(12, Math.round(n / 24)); const cum = new Float64Array(n + 1); for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + g[i];
    const s = new Float32Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - w), b = Math.min(n, i + w + 1); s[i] = g[i] - (cum[b] - cum[a]) / (b - a) + 4; }
    const runs = []; let noir = false, deb = 0; for (let i = 1; i < n; i++) { const x = s[i] < 0; if (x !== noir) { const t = s[i - 1] === s[i] ? i : i - 1 + s[i - 1] / (s[i - 1] - s[i]); runs.push(t - deb); deb = t; noir = x; } } runs.push(n - deb); return runs;
  };
  // image : { data (RGBA), width, height } → code lu ou null. Un même code doit être lu sur deux lignes au moins.
  C.decoder = img => {
    const { data, width: W, height: H } = img; const vus = new Map();
    const voir = runs => { for (const R of [runs, runs.slice().reverse()]) { const L2 = R.length % 2 ? R : [0, ...R]; const c = ean(L2) || c128(L2); if (c) { const k = (vus.get(c) || 0) + 1; vus.set(c, k); if (k >= 2) return c; break; } } return null; };
    const lire = (n, p) => { const g = new Float32Array(n); for (let i = 0; i < n; i++) { const o = p(i); g[i] = data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11; } return g; };
    for (let k = 0; k < 25; k++) { const y = Math.round(H * (0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.036)); if (y < 0 || y >= H) continue; const c = voir(ligne(lire(W, i => (y * W + i) * 4))); if (c) return c; }
    for (let k = 0; k < 13; k++) { const x = Math.round(W * (0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.07)); if (x < 0 || x >= W) continue; const c = voir(ligne(lire(H, i => (i * W + x) * 4))); if (c) return c; }
    return null;
  };

  // fenêtre de l'appareil photo : rend le code lu, ou null si l'utilisateur ferme
  // 3.41.1 : lecture rapide d'une image : détecteur du système (téléphones) puis ZXing (js/zxing.js, hors connexion), puis le décodeur ci-dessus
  const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];
  let natif = null, lecteurZX = null;
  C.detecteurNatif = async () => { if (natif !== null) return natif; natif = false;
    try { if (typeof window !== "undefined" && "BarcodeDetector" in window) { const dispo = await window.BarcodeDetector.getSupportedFormats(); const f = FORMATS.filter(x => dispo.includes(x)); if (f.length) natif = new window.BarcodeDetector({ formats: f }); } } catch (e) { natif = false; }
    return natif; };
  C.lecteurZX = () => { if (lecteurZX !== null) return lecteurZX; const Z = typeof window !== "undefined" && window.ZXing; lecteurZX = false; if (!Z) return false;
    try { const h = new Map(); h.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.ITF]); h.set(Z.DecodeHintType.TRY_HARDER, true);
      const r = new Z.MultiFormatReader(); r.setHints(h); lecteurZX = r; } catch (e) { lecteurZX = false; }
    return lecteurZX; };
  // image en niveaux de gris (Uint8ClampedArray RGBA, largeur, hauteur) : texte du code ou null
  C.lireZX = (rgba, w, h) => { const Z = typeof window !== "undefined" && window.ZXing, r = C.lecteurZX(); if (!r) return null;
    try { const g = new Uint8ClampedArray(w * h); for (let i = 0, k = 0; k < g.length; i += 4, k++) g[k] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
      // ZXing écrit un avertissement dans la console à chaque image sans code : on le fait taire pendant la lecture
      const src = new Z.RGBLuminanceSource(g, w, h), cw = console.warn; let res = null; console.warn = () => {};
      try { res = r.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(src))); } finally { console.warn = cw; } r.reset && r.reset(); return res ? res.getText() : null; } catch (e) { try { r.reset && r.reset(); } catch (x) {} return null; } };
  const valide = c => !!c && (!/^\d{8}$|^\d{12,13}$/.test(c) || C.cleEAN(c));

  // fenêtre de l'appareil photo : rend le code lu, ou null si l'utilisateur ferme
  C.camera = async () => {
    const U = window.UI; if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Appareil photo indisponible ici : saisissez le code ou utilisez un lecteur de codes-barres.");
    let flux; try { flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); } catch (e) { throw new Error("L'appareil photo n'est pas accessible : autorisez-le dans les réglages de l'appareil, ou saisissez le code."); }
    try { const piste = flux.getVideoTracks()[0], cap = piste.getCapabilities ? piste.getCapabilities() : {}; if (cap.focusMode && cap.focusMode.includes("continuous")) await piste.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch (e) {}
    const det = await C.detecteurNatif(); let lu = null, actif = true;
    await U.modal({ title: "Scanner un code-barres", sub: "Présentez le code devant l'appareil photo, à 10–20 cm", w: 520, html: `<div class="cbcadre"><video class="cbvideo" autoplay playsinline muted></video><div class="cbvise"></div></div><p class="mut sm" id="cbetat">Recherche du code…</p>`, btns: [["Fermer", "sec", "cancel"]], confirmClose: false,
      onOpen: (md, fermer) => { const v = md.querySelector("video"), c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }); v.srcObject = flux; const t0 = Date.now(); let n = 0;
        const fin = code => { if (!actif) return; actif = false; lu = code; try { navigator.vibrate && navigator.vibrate(60); } catch (e) {} fermer(code); };
        const tour = async () => { if (!actif || !document.body.contains(v)) return;
          if (v.videoWidth) { n++;
            if (det) { try { const r = await det.detect(v); const b = (r || []).map(y => y.rawValue).find(valide); if (b) return fin(b); } catch (e) {} }
            if (!actif) return;
            // ZXing : image entière puis, un tour sur deux, la bande centrale agrandie (code petit ou loin)
            const W = Math.min(1280, v.videoWidth), H = Math.round(v.videoHeight * W / v.videoWidth);
            if (n % 2) { c.width = W; c.height = H; x.drawImage(v, 0, 0, W, H); }
            else { const sw = v.videoWidth * 0.7, sh = v.videoHeight * 0.4; c.width = W; c.height = Math.round(W * sh / sw); x.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height); }
            const img = x.getImageData(0, 0, c.width, c.height); const z = C.lireZX(img.data, c.width, c.height); if (valide(z)) return fin(z);
            if (!C.lecteurZX()) { const d = C.decoder(img); if (d) return fin(d); }
            if (Date.now() - t0 > 8000) md.querySelector("#cbetat").textContent = "Toujours rien : éloignez un peu le code pour qu'il soit net, évitez les reflets, ou saisissez-le à la main."; }
          setTimeout(tour, 60); }; tour(); } });
    actif = false; flux.getTracks().forEach(t => t.stop()); return lu;
  };
  // 3.39 : informations d'un article depuis son code EAN : pays d'enregistrement (préfixe GS1, sans connexion)
  // puis, en ligne, les bases ouvertes Open Food Facts, Open Beauty Facts, Open Pet Food Facts et Open Products Facts (gratuites, sans clé)
  const GS1 = [[0, 139, "États-Unis ou Canada"], [300, 379, "France"], [380, 380, "Bulgarie"], [383, 383, "Slovénie"], [385, 385, "Croatie"], [400, 440, "Allemagne"], [450, 459, "Japon"], [460, 469, "Russie"], [471, 471, "Taïwan"], [474, 474, "Estonie"], [475, 475, "Lettonie"], [477, 477, "Lituanie"], [480, 480, "Philippines"], [489, 489, "Hong Kong"], [490, 499, "Japon"],
    [500, 509, "Royaume-Uni"], [520, 521, "Grèce"], [528, 528, "Liban"], [529, 529, "Chypre"], [535, 535, "Malte"], [539, 539, "Irlande"], [540, 549, "Belgique ou Luxembourg"], [560, 560, "Portugal"], [569, 569, "Islande"], [570, 579, "Danemark"], [590, 590, "Pologne"], [594, 594, "Roumanie"], [599, 599, "Hongrie"],
    [600, 601, "Afrique du Sud"], [603, 603, "Ghana"], [604, 604, "Sénégal"], [608, 608, "Bahreïn"], [609, 609, "Maurice"], [611, 611, "Maroc"], [613, 613, "Algérie"], [615, 615, "Nigeria"], [616, 616, "Kenya"], [617, 617, "Cameroun"], [618, 618, "Côte d'Ivoire"], [619, 619, "Tunisie"], [620, 620, "Tanzanie"], [621, 621, "Syrie"], [622, 622, "Égypte"], [624, 624, "Libye"], [625, 625, "Jordanie"], [626, 626, "Iran"], [627, 627, "Koweït"], [628, 628, "Arabie saoudite"], [629, 629, "Émirats arabes unis"],
    [640, 649, "Finlande"], [690, 699, "Chine"], [700, 709, "Norvège"], [729, 729, "Israël"], [730, 739, "Suède"], [750, 750, "Mexique"], [754, 755, "Canada"], [760, 769, "Suisse"], [770, 771, "Colombie"], [773, 773, "Uruguay"], [775, 775, "Pérou"], [778, 779, "Argentine"], [780, 780, "Chili"], [789, 790, "Brésil"],
    [800, 839, "Italie"], [840, 849, "Espagne"], [850, 850, "Cuba"], [858, 858, "Slovaquie"], [859, 859, "Tchéquie"], [860, 860, "Serbie"], [867, 867, "Corée du Nord"], [868, 869, "Turquie"], [870, 879, "Pays-Bas"], [880, 880, "Corée du Sud"], [885, 885, "Thaïlande"], [888, 888, "Singapour"], [890, 890, "Inde"], [893, 893, "Viêt Nam"], [896, 896, "Pakistan"], [899, 899, "Indonésie"],
    [900, 919, "Autriche"], [930, 939, "Australie"], [940, 949, "Nouvelle-Zélande"], [955, 955, "Malaisie"], [958, 958, "Macao"]];
  C.paysGS1 = code => { const c = C.normal(code); if (!/^\d{8}$|^\d{12,13}$/.test(c)) return ""; const n = +(c.length === 12 ? "0" + c : c).slice(0, 3); if (c.length === 8) return ""; if (n >= 200 && n <= 299) return "code interne du magasin"; if (n === 977 || n === 978 || n === 979) return n === 977 ? "périodique (ISSN)" : "livre (ISBN)"; const x = GS1.find(g => n >= g[0] && n <= g[1]); return x ? x[2] : ""; };
  const BASES = [["Open Food Facts", "https://world.openfoodfacts.org"], ["Open Beauty Facts", "https://world.openbeautyfacts.org"], ["Open Pet Food Facts", "https://world.openpetfoodfacts.org"], ["Open Products Facts", "https://world.openproductsfacts.org"]];
  const propre = t => String(t || "").replace(/\s+/g, " ").trim();
  const cat = p => { const t = (p.categories_tags_fr || p.categories_tags || []).map(x => String(x).replace(/^[a-z]{2}:/, "").replace(/-/g, " ")); const c = t.length ? t[t.length - 1] : propre(String(p.categories || "").split(",").pop()); return c ? c.charAt(0).toUpperCase() + c.slice(1) : ""; };
  C.infos = async (code, o = {}) => { const c = C.normal(code); const res = { code: c, pays: C.paysGS1(c), trouve: false };
    if (!/^\d{8}$|^\d{12,14}$/.test(c) || (typeof navigator !== "undefined" && navigator.onLine === false)) return { ...res, horsLigne: typeof navigator !== "undefined" && navigator.onLine === false };
    const f = o.fetch || (typeof fetch !== "undefined" ? fetch : null); if (!f) return res;
    for (const [nom, base] of BASES) {
      try { const ctl = typeof AbortController !== "undefined" ? new AbortController() : null; const t = ctl && setTimeout(() => ctl.abort(), o.delai || 6000);
        const r = await f(base + "/api/v2/product/" + encodeURIComponent(c) + ".json?fields=product_name,product_name_fr,generic_name_fr,brands,quantity,categories,categories_tags_fr,categories_tags,image_front_small_url,countries", ctl ? { signal: ctl.signal } : {});
        if (t) clearTimeout(t); if (!r.ok) continue; const j = await r.json(); if (!j || j.status !== 1 || !j.product) continue; const p = j.product;
        const nomP = propre(p.product_name_fr || p.product_name || p.generic_name_fr); if (!nomP) continue;
        const marque = propre(String(p.brands || "").split(",")[0]), qte = propre(p.quantity);
        const des = [nomP, marque && !nomP.toLowerCase().includes(marque.toLowerCase()) ? marque : "", qte].filter(Boolean).join(" ");
        return { ...res, trouve: true, source: nom, nom: nomP, marque, quantite: qte, des, categorie: cat(p), image: /^https:\/\//.test(p.image_front_small_url || "") ? p.image_front_small_url : "" };
      } catch (e) { if (e && e.name !== "AbortError" && /fetch|network/i.test(e.message || "")) return { ...res, erreurReseau: true }; }
    }
    return res; };
  window.CODEBARRE = C; if (typeof module !== "undefined") module.exports = C;
})();

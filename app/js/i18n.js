/* NexaCompta — langue de l'interface (français / anglais).
   La traduction est appliquée à l'affichage : chaque texte affiché (boutons, titres, colonnes, messages, infobulles)
   est remplacé par sa traduction s'il figure au dictionnaire (js/i18n_en.js) ; les données saisies ne sont jamais traduites.
   Les formulaires officiels (liasse SYSCOHADA, déclarations) restent en français. */
(function () {
  const CLE = "nexacompta.langue", CLE_PAYS = "nexacompta.paysLangue";
  const lire = k => { try { return localStorage.getItem(k || CLE); } catch (e) { return null; } };
  const ecrire = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  // langue officielle (ou langue administrative d'usage) de chaque pays, parmi les langues de l'interface
  const LANGUE_PAYS = { US: "en", CA: "en", NG: "en", GH: "en", LR: "en", SL: "en", GM: "en", KE: "en", UG: "en", TZ: "en", ZA: "en", ZM: "en", ZW: "en", MW: "en", BW: "en", NA: "en", RW: "en", MU: "en", SC: "en", GB: "en", IE: "en", IN: "en", AU: "en", NZ: "en" };
  const NOMS = { fr: "Français", en: "English" };
  const I = window.I18N = {
    LANGUE_PAYS, NOMS,
    // « auto » (par défaut) : langue officielle du pays du dossier ouvert ; sinon le choix fait dans Paramètres
    mode: () => { const v = lire(); return v === "fr" || v === "en" ? v : "auto"; },
    languePays: pays => LANGUE_PAYS[pays] || "fr",
    langue: () => { const m = I.mode(); return m !== "auto" ? m : I.languePays(lire(CLE_PAYS)); },
    choisir: l => { ecrire(CLE, l === "auto" ? null : l); location.reload(); },
    // appelée à l'ouverture d'un dossier : en mode automatique, l'interface passe dans la langue du pays
    suivrePays: pays => { if (!pays) return false; const avant = I.langue(); ecrire(CLE_PAYS, pays); if (I.mode() === "auto" && I.languePays(pays) !== avant) { location.reload(); return true; } return false; },
    t: s => { if (I.langue() !== "en" || s == null) return s; return I.traduire(String(s)); },
  };
  const DICO = window.I18N_EN || {}, MOTIFS = window.I18N_EN_MOTIFS || [];
  // clés utilisables en préfixe (texte suivi d'un nombre, d'un nom…)
  const PREF = Object.keys(DICO).filter(k => /[:(«·…]$|[:(«·] ?$/.test(k.trim()) || k.endsWith(" ")).sort((a, b) => b.length - a.length);
  // phrases à valeurs insérées : « Exercice du {} au {} » → expression régulière (espaces et mots exacts : « de » ne se trouve pas dans « Solde ») ;
  // le segment le plus long sert de filtre rapide ; les patrons trop génériques ont été écartés à la génération pour ne jamais toucher les données
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const NUMV = "([-+−]?[0-9][0-9  .,/:%-]*)";
  const compile = (o, num) => Object.entries(o || {}).map(([fr, en]) => { fr = fr.replace(/\s+/g, " ").replace(/(\{\})+/g, "{}").trim(); en = en.replace(/(\{\})+/g, "{}");
      const seg = fr.split("{}"); const lit = seg.map(x => x.trim()).sort((a, b) => b.length - a.length)[0] || "";
      return { re: new RegExp("^" + seg.map(esc).join(num ? NUMV : "(.+?)") + "$", "s"), en, lit, poids: seg.join("").length + (num ? 0 : 1000) }; });
  const PATRONS = compile(window.I18N_EN_PATRONS).concat(compile(window.I18N_EN_PATRONS_NUM, true))
    .filter(p => p.lit && (p.en.match(/\{\}/g) || []).length === p.re.source.split("(").length - 1 - (p.re.source.match(/\\\(/g) || []).length).sort((a, b) => b.poids - a.poids);
  const valeur = (v, prof) => { const x = v.trim(); if (!x || !/[A-Za-zÀ-ÿ]/.test(x)) return v; const r = prof < 3 ? simple(x, prof + 1) : null; return r != null ? v.replace(x, r) : v; };
  const viaPatron = (tn, prof) => {
    for (const p of PATRONS) { if (!tn.includes(p.lit)) continue; const m = p.re.exec(tn); if (!m) continue; let k = 1;
      return p.en.replace(/\{\}/g, () => valeur(m[k++] || "", prof)); }
    return null; };
  // texte entier, puis patron, puis découpage aux « · » (morceaux traduits un par un)
  const viaMotif = t => { for (const [re, rep] of MOTIFS) if (re.test(t)) return t.replace(re, rep); return null; };
  const entier = (t, prof) => { const d = DICO[t]; if (d != null) return d; const tn = t.replace(/\s+/g, " "); const r = viaPatron(tn, prof); return r != null ? r : viaMotif(tn); };
  const simple = (t, prof = 0) => { const d = DICO[t]; if (d != null) return d; const tn = t.replace(/\s+/g, " "); if (DICO[tn] != null) return DICO[tn];
    // séparateur en tête (« · 3 élément(s) ») : traduit sans lui
    const sep = /^([·•\-–]\s+)(.+)$/.exec(tn); if (sep) { const x = simple(sep[2], prof); return x != null ? sep[1] + x : null; }
    const r = viaPatron(tn, prof); if (r != null) return r;
    if (tn.includes(" · ")) { const parts = tn.split(" · "); let chg = false; const tr = parts.map(x => { const y = x.trim(); if (!/[A-Za-zÀ-ÿ]/.test(y)) return x; const z = entier(y, prof); if (z != null) { chg = true; return z; } return x; }); if (chg) return tr.join(" · "); }
    return viaMotif(tn); };
  I.traduire = (s) => {
    const t = s.trim(); if (!t || !/[A-Za-zÀ-ÿ]/.test(t)) return s;
    let r = simple(t);
    if (r == null) for (const [re, rep] of MOTIFS) if (re.test(t)) { r = t.replace(re, rep); break; }
    if (r == null) for (const k of PREF) if (t.startsWith(k.trim())) { r = DICO[k].trim() + t.slice(k.trim().length); break; }
    if (r == null) return s;
    const a = s.match(/^\s*/)[0], b = s.match(/\s*$/)[0]; return a + r + b;
  };
  if (I.langue() !== "en") return;
  document.documentElement.lang = "en";
  const IGN = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE"]);
  const ATTR = ["placeholder", "title", "aria-label"];
  const fait = new WeakMap(); // nœud texte -> texte déjà traduit (évite de retraduire)
  const texte = n => { const v = n.nodeValue; if (fait.get(n) === v) return; const r = I.traduire(v); if (r !== v) n.nodeValue = r; fait.set(n, n.nodeValue); };
  const elem = e => { if (e.closest && e.closest("[data-noi18n]")) return; for (const a of ATTR) if (e.hasAttribute && e.hasAttribute(a)) { const v = e.getAttribute(a), r = I.traduire(v); if (r !== v) e.setAttribute(a, r); } };
  const parcourir = racine => {
    if (!racine) return; if (racine.nodeType === 3) { const p = racine.parentNode; if (p && !IGN.has(p.nodeName) && !(p.closest && p.closest("[data-noi18n]"))) texte(racine); return; }
    if (racine.nodeType !== 1 || IGN.has(racine.nodeName)) { if (racine.nodeType === 1) elem(racine); return; }
    elem(racine); const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: n => n.nodeType === 1 ? (n.hasAttribute("data-noi18n") ? NodeFilter.FILTER_REJECT : IGN.has(n.nodeName) ? ((n.nodeName === "INPUT" || n.nodeName === "TEXTAREA") && elem(n), NodeFilter.FILTER_REJECT) : NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_ACCEPT });
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) texte(n); else elem(n); }
  };
  const obs = new MutationObserver(ms => { for (const m of ms) { if (m.type === "characterData") parcourir(m.target); else if (m.type === "attributes") elem(m.target); else m.addedNodes.forEach(parcourir); } });
  const demarrer = () => { parcourir(document.body); obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR }); document.title = I.traduire(document.title.replace("Comptabilité & gestion", "Accounting & management")); };
  if (document.body) demarrer(); else document.addEventListener("DOMContentLoaded", demarrer);
  // boîtes natives éventuelles
  const conf = window.confirm, al = window.alert; window.confirm = m => conf(I.traduire(String(m))); window.alert = m => al(I.traduire(String(m)));
})();
// sélecteur de langue (écran de connexion et paramètres)
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-lang]"); if (b) { e.preventDefault(); window.I18N.choisir(b.dataset.lang); } }, true);

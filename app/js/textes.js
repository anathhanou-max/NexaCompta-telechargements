/* NexaCompta — textes de référence embarqués (SYSCOHADA, CGI Bénin, SYCEBNL, manuel d'inventaire, 40 fiches) :
   recherche plein texte hors connexion (BM25), passages par compte et par article, page « Textes de référence ».
   Les règles du logiciel (js/regles.js) citent les extraits par leur identifiant (ex. CGI-0312). */
(function () {
  "use strict";
  const T = window.TEXTES = {};
  let L = null, IDX = null, PAR_ID = null;
  const VIDES = new Set("les des une un le la de du et en au aux par pour sur dans est sont qui que ou il elle ce ces cette son sa ses leur leurs pas plus ne se a à l d s qu y n c j m t lorsque dont avec sans entre comme être été fait faire peut doit doivent".split(" "));
  T.norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, " ");
  const racine = w => w.length > 4 ? w.replace(/(ements|ement|ations|ation|ables|able|iques|ique|eurs|eur|ees|ee|es|s|x)$/, "") : w;
  T.mots = s => (T.norm(s).match(/[a-z0-9]+/g) || []).filter(w => (w.length > 1 || /\d/.test(w)) && !VIDES.has(w)).map(w => /^\d+$/.test(w) ? w : racine(w));
  T.liste = () => {
    if (L) return L;
    let brut = []; try { brut = JSON.parse(window.TEXTES_INTEGRAUX_BRUT || "[]"); } catch (e) {}
    L = brut.map(([s, id, d, r, t, x]) => ({ s, id, d, r, t, x })); PAR_ID = new Map(L.map(e => [e.id, e])); return L;
  };
  T.disponible = () => !!window.TEXTES_INTEGRAUX_BRUT;
  T.extrait = id => { T.liste(); return PAR_ID.get(id) || null; };
  T.sources = () => window.TEXTES_SOURCES || [];
  const index = () => {
    if (IDX) return IDX;
    const docs = T.liste(); const df = new Map(); const tf = []; let total = 0;
    for (const e of docs) {
      const m = new Map(); const ws = T.mots(e.t + " " + e.t + " " + e.r + " " + e.x); total += ws.length;
      for (const w of ws) m.set(w, (m.get(w) || 0) + 1);
      for (const w of m.keys()) df.set(w, (df.get(w) || 0) + 1);
      tf.push({ m, n: ws.length });
    }
    IDX = { df, tf, moy: total / Math.max(1, docs.length), N: docs.length }; return IDX;
  };
  // recherche BM25 ; options : sources (codes), n, exige (mots obligatoires)
  T.chercher = (q, o = {}) => {
    const docs = T.liste(); if (!docs.length) return [];
    const I = index(); const qs = [...new Set(T.mots(q))]; if (!qs.length) return [];
    const k1 = 1.4, b = 0.7, res = [];
    docs.forEach((e, i) => {
      if (o.sources && o.sources.length && !o.sources.includes(e.s)) return;
      const { m, n } = I.tf[i]; let sc = 0, vus = 0;
      for (const w of qs) { const f = m.get(w); if (!f) continue; vus++; const idf = Math.log(1 + (I.N - I.df.get(w) + 0.5) / (I.df.get(w) + 0.5)); sc += idf * f * (k1 + 1) / (f + k1 * (1 - b + b * n / I.moy)); }
      if (!sc) return;
      if (o.exige && o.exige.some(w => !m.has(w))) return;
      sc *= 0.6 + 0.4 * vus / qs.length;
      res.push({ e, sc });
    });
    res.sort((a, c) => c.sc - a.sc);
    return res.slice(0, o.n || 20).map(r => ({ ...r.e, score: r.sc, extraitCourt: T.passage(r.e.x, qs) }));
  };
  // passage le plus parlant d'un extrait pour une requête
  T.passage = (x, qs, lg = 320) => {
    const t = String(x || "").replace(/\s+/g, " "); if (t.length <= lg) return t;
    const n = T.norm(t); let best = 0, bs = -1;
    for (let i = 0; i < n.length; i += 60) { const f = n.slice(i, i + lg); let s = 0; for (const w of qs) if (f.includes(w)) s++; if (s > bs) { bs = s; best = i; } }
    const deb = Math.max(0, t.lastIndexOf(" ", best) + 1); return (deb ? "… " : "") + t.slice(deb, deb + lg) + (deb + lg < t.length ? " …" : "");
  };
  // passages qui traitent d'un compte (numéro exact ou de sa racine) ; ref = référentiel du dossier
  T.parCompte = (compte, lib, o = {}) => {
    const c = String(compte || "").replace(/\D/g, ""); if (!c) return [];
    const sources = o.sources || (o.ref === "SYCEBNL" ? ["SYCEBNL", "FICHES", "INVENTAIRE", "SYSCOHADA"] : ["SYSCOHADA", "FICHES", "INVENTAIRE", "CGI"]);
    const docs = T.liste(); const re = new RegExp("(^|[^0-9])" + c + "([^0-9]|$)"); const lw = T.mots(lib || "");
    const res = [];
    for (const e of docs) { if (!sources.includes(e.s) || !re.test(e.x)) continue; const n = T.norm(e.t + " " + e.x); let s = 2 + (e.x.match(new RegExp("(^|[^0-9])" + c + "([^0-9]|$)", "g")) || []).length; for (const w of lw) if (n.includes(w)) s += 1; res.push({ ...e, score: s, extraitCourt: T.passage(e.x, [c, ...lw]) }); }
    res.sort((a, b) => b.score - a.score); return res.slice(0, o.n || 8);
  };
  T.article = num => T.liste().filter(e => e.s === "CGI" && new RegExp("^art\\. " + num + "( |$)").test(e.r));
  T.lien = (q) => "#/txt/" + encodeURIComponent(q);

  // ---------- page « Textes de référence » ----------
  const P = window.PAGES = window.PAGES || {};
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const souligner = (txt, qs) => { let h = esc(txt); for (const w of qs.filter(w => w.length > 2)) h = h.replace(new RegExp("(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[a-zà-ÿ]*)", "gi"), "<mark>$1</mark>"); return h; };
  P.txt = { render(host) {
    const st = P.txt._st = P.txt._st || { q: "", src: [] };
    const hq = location.hash.replace(/^#\/txt\/?/, ""); if (hq) { try { st.q = decodeURIComponent(hq); } catch (e) { st.q = hq; } }
    const S = T.sources();
    host.innerHTML = `<div class="card"><h2>Textes de référence</h2>
      <p class="mut">Texte intégral embarqué dans le logiciel, consultable sans connexion : ${S.map(s => esc(s.titre)).join(" · ")}. ${T.disponible() ? T.liste().length + " extraits." : "Textes non chargés."}</p>
      <div class="row"><input id="txq" class="grow" placeholder="Ex. : 6015 frais de transit, article 244, provision pour risque, fonds dédiés, crédit-bail…" value="${esc(st.q)}">${UI.btn ? UI.btn("Chercher", "pri", "txchercher") : `<button class="btn pri" data-act="txchercher">Chercher</button>`}</div>
      <div class="row" id="txsrc">${S.map(s => `<label class="chip"><input type="checkbox" value="${s.code}" ${st.src.includes(s.code) ? "checked" : ""}> ${esc(s.code)}</label>`).join("")}</div></div>
      <div id="txres"></div>`;
    const res = host.querySelector("#txres");
    const lancer = () => {
      st.q = host.querySelector("#txq").value.trim(); st.src = [...host.querySelectorAll("#txsrc input:checked")].map(x => x.value);
      if (!st.q) { res.innerHTML = ""; return; }
      const art = st.q.match(/^(?:art(?:icle)?\.?\s*)(\d+)/i); const cpt = st.q.match(/^\d{2,8}$/);
      const qs = T.mots(st.q);
      const R = art ? T.article(art[1]).map(e => ({ ...e, extraitCourt: e.x })) : cpt ? T.parCompte(st.q, "", { sources: st.src.length ? st.src : ["SYSCOHADA", "SYCEBNL", "FICHES", "INVENTAIRE", "CGI"], n: 30 }) : T.chercher(st.q, { sources: st.src, n: 30 });
      const regles = (window.REGLES && REGLES.pourTexte) ? REGLES.pourTexte(R.map(e => e.id)) : {};
      res.innerHTML = R.length ? R.map(e => `<div class="card txt-res"><div class="row"><b>${esc(e.t)}</b><span class="mut sm">${esc(e.s)} · ${esc(e.r)} · ${esc(e.id)}</span></div>
        <p class="sm">${souligner(e.extraitCourt || "", qs)}</p>${(regles[e.id] || []).length ? `<p class="sm ok">Appliqué par le logiciel : ${regles[e.id].map(esc).join(" · ")}</p>` : ""}
        <details><summary>Texte complet</summary><pre class="txt-int">${souligner(e.x, qs)}</pre></details></div>`).join("") : `<div class="card mut">Aucun passage trouvé.</div>`;
    };
    host.querySelector("#txq").addEventListener("keydown", ev => { if (ev.key === "Enter") lancer(); });
    host.addEventListener("click", ev => { const a = ev.target.closest("[data-act=txchercher]"); if (a) lancer(); });
    host.querySelector("#txsrc").addEventListener("change", lancer);
    if (st.q) setTimeout(lancer, 0);
  } };
})();

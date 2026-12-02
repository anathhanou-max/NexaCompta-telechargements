/* NexaCompta — écran « Compléments DGI » de la liasse : informations que la comptabilité ne contient pas
   (sûretés et engagements, textes des notes, retraite, actifs et passifs éventuels, personnel extérieur,
   production détaillée, ventes dans les autres États de l'UEMOA…). Les libellés viennent du modèle de la DGI. */
(function () {
  "use strict";
  const P = window.PAGES, U = window.UI, A = window.APP;
  // sections : feuille, titre, lignes du modèle à proposer (toutes les cellules de saisie si absent), tableaux variables
  const SECTIONS = [
    { f: "NOTE 1", t: "Note 1 · Dettes garanties par des sûretés réelles et engagements financiers" },
    { f: "NOTE 2", t: "Note 2 · Informations obligatoires (textes)", texte: true },
    { f: "NOTE 3E", t: "Note 3E · Réévaluations", texte: true, tableaux: ["NO_NOTE3E3"] },
    { f: "NOTE 8A", t: "Note 8A · Étalement des charges immobilisées", tableaux: ["NO_NOTE8A2", "NO_NOTE8A3"] },
    { f: "NOTE 8B", t: "Note 8B · Étalement des provisions pour charges à répartir" },
    { f: "NOTE 8C", t: "Note 8C · Étalement des provisions pour engagements de retraite" },
    { f: "NOTE 15B", t: "Note 15B · Autres fonds propres" },
    { f: "NOTE 16B", t: "Note 16B · Engagements de retraite (méthode actuarielle)" },
    { f: "NOTE 16B BIS", t: "Note 16B bis · Régimes financés (actifs du régime)" },
    { f: "NOTE 16C", t: "Note 16C · Actifs et passifs éventuels", tableaux: ["NO_NOTE16C1", "NO_NOTE16C2"], seulementTableaux: true },
    { f: "NOTE 18", t: "Note 18 · Saisies complémentaires" },
    { f: "NOTE 19", t: "Note 19 · Saisies complémentaires" },
    { f: "NOTE 21", t: "Note 21 · Ventes dans les autres États de l'UEMOA (à retirer des lignes « dans l'État partie »)" },
    { f: "NOTE 22", t: "Note 22 · Achats dans les autres États de l'UEMOA" },
    { f: "NOTE 27A", t: "Note 27A · Personnel non national" },
    { f: "NOTE 27B", t: "Note 27B · Personnel extérieur et autres frais de personnel" },
    { f: "NOTE 32", t: "Note 32 · Production de l'exercice (détail par produit)", tableaux: ["NO_NOTE32"], seulementTableaux: true },
    { f: "NOTE 33", t: "Note 33 · Achats destinés à la production (détail)", tableaux: ["NO_NOTE33"], seulementTableaux: true },
    { f: "NOTE 35", t: "Note 35 · Informations sociales, environnementales et sociétales", texte: true },
  ];
  const st = { s: 0 };
  P.liaComplementsDGI = async (vue, dossier, rec, sauver) => {
    const D = dossier();
    vue.innerHTML = `<div class="card form"><p class="mut">Chargement du modèle de la DGI…</p></div>`;
    let M; try { M = await window.DGI.charger(); } catch (e) { vue.innerHTML = `<div class="banner warn">${U.esc(e.message)}</div>`; return; }
    const r = rec(D); const ov = r.ovDGI || {}; const tab = r.tableaux || {};
    let Pc = null; try { Pc = window.DGI.produire(D, r, M); } catch (e) { console.error(e); }
    const sec = SECTIONS[st.s] || SECTIONS[0];
    const pct = (f, a) => M.formats[f + "!" + a] === "pct";
    const champs = M.fixes.filter(x => x[3] === sec.f && !((sec.f + "!" + x[4]) in M.formules) && (!sec.lignes || sec.lignes.includes(window.DGI.decoupe(x[4]).r)));
    const lignes = {}; for (const x of champs) { const k = x[5] || x[1]; (lignes[k] = lignes[k] || []).push(x); }
    const calcule = (f, a) => { if (!Pc) return ""; let x = window.DGI.decoupe(a); for (const o of Pc.ops) if (o.feuille === f && x.r >= o.R) x = { c: x.c, r: x.r + o.k }; const v = Pc.saisies[f + "!" + window.DGI.colL(x.c) + x.r]; return v == null ? "" : v; };
    const fmtv = (v, p) => v === "" || v == null ? "" : p ? String(Math.round(+v * 10000) / 100) : String(v);
    const champ = (x) => { const k = sec.f + "!" + x[4]; const p = pct(sec.f, x[4]); const v = k in ov ? fmtv(ov[k], p) : ""; const c = fmtv(calcule(sec.f, x[4]), p);
      const long = sec.texte && /^texte/.test(x[2]);
      return long ? `<textarea class="cell" data-dk="${U.esc(k)}" rows="4" maxlength="2000" placeholder="${U.esc(c || "Texte")}">${U.esc(v)}</textarea>`
        : `<input class="cell" data-dk="${U.esc(k)}"${p ? ' data-pct="1"' : ""} value="${U.esc(v)}" placeholder="${U.esc(c === "" ? "" : c + (p ? " %" : ""))}">`; };
    const blocFixe = sec.seulementTableaux || !champs.length ? "" : (() => {
      const cols = [...new Set(champs.map(x => x[6]))];
      if (sec.texte && champs.every(x => /^texte/.test(x[2]) || cols.length === 1)) return `<div class="fg">${champs.map(x => `<div class="f full"><label>${U.esc(x[5] || x[1])}</label>${champ(x)}</div>`).join("")}</div>`;
      return `<div style="overflow-x:auto"><table class="t ed"><thead><tr><th>Libellé</th>${cols.map(c => `<th>${U.esc(c || "")}</th>`).join("")}</tr></thead><tbody>${Object.keys(lignes).map(l => `<tr><td>${U.esc(l)}</td>${cols.map(c => { const x = lignes[l].find(y => y[6] === c); return `<td>${x ? champ(x) : ""}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
    })();
    const blocTab = (code) => { const t = M.tableaux[code]; const cols = M.variables.filter(v => v[0] === code); const rows = (tab[code] && tab[code].length ? tab[code] : [{}]);
      return `<div class="ch2">${U.esc(t.titre)}</div><div style="overflow-x:auto"><table class="t ed" data-tab="${code}"><thead><tr>${cols.map(c => `<th>${U.esc(c[3])}</th>`).join("")}<th></th></tr></thead><tbody>${rows.map((o, i) => `<tr data-i="${i}">${cols.map(c => `<td><input class="cell" data-pos="${c[2]}"${/^taux/.test(c[1]) ? ' data-pct="1"' : ""} value="${U.esc(fmtv(o[c[2]], /^taux/.test(c[1])))}"></td>`).join("")}<td><button class="xbtn" data-rmt="${code}:${i}">✕</button></td></tr>`).join("")}</tbody></table></div>${U.btn("+ Ligne", "ghost sm", "addt:" + code)}`; };
    vue.innerHTML = `<div class="card form" id="ldgi"><div class="ch">Compléments DGI</div>
      <p class="mut sm">Informations que la comptabilité ne contient pas. Les valeurs grisées sont celles calculées : une saisie les remplace dans le classeur DGI et dans le XML. Laissez vide pour garder le calcul.</p>
      <div class="langsel" style="position:static;flex-wrap:wrap;margin:8px 0 12px">${SECTIONS.map((x, i) => `<button data-sec="${i}" class="${i === st.s ? "on" : ""}">${U.esc(x.f.replace("NOTE", "Note"))}</button>`).join("")}</div>
      <div class="ch2">${U.esc(sec.t)}</div>${blocFixe}${(sec.tableaux || []).map(blocTab).join("")}
      <div class="btl" style="margin-top:14px">${U.btn("Enregistrer", "pri", "savedgi")}</div></div>`;
    const lire = () => {
      const r2 = rec(D); r2.ovDGI = { ...(r2.ovDGI || {}) }; r2.tableaux = { ...(r2.tableaux || {}) };
      vue.querySelectorAll("[data-dk]").forEach(i => { const k = i.dataset.dk; let v = i.value.trim(); if (v === "") { delete r2.ovDGI[k]; return; }
        if (i.dataset.pct) { const n = +v.replace(",", ".").replace("%", ""); if (isNaN(n)) throw new Error("Pourcentage invalide : " + v); v = n / 100; } r2.ovDGI[k] = v; });
      vue.querySelectorAll("[data-tab]").forEach(t => { const code = t.dataset.tab; const rows = [...t.querySelectorAll("tbody tr")].map(tr => { const o = {}; tr.querySelectorAll("[data-pos]").forEach(i => { let v = i.value.trim(); if (v === "") return;
          if (i.dataset.pct) { const n = +v.replace(",", ".").replace("%", ""); if (isNaN(n)) throw new Error("Pourcentage invalide : " + v); v = n / 100; } else if (/^-?[\d\s]+([.,]\d+)?$/.test(v)) v = +v.replace(/\s/g, "").replace(",", "."); o[i.dataset.pos] = v; }); return o; }).filter(o => Object.keys(o).length);
        if (rows.length) r2.tableaux[code] = rows; else delete r2.tableaux[code]; });
      return r2; };
    vue.onclick = e => A.action(async () => {
      const b = e.target.closest("[data-sec]"); if (b) { st.s = +b.dataset.sec; return P.liaComplementsDGI(vue, dossier, rec, sauver); }
      const rm = e.target.closest("[data-rmt]"); if (rm) { e.target.closest("tr").remove(); return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a.startsWith("addt:")) { const t = vue.querySelector(`[data-tab="${a.slice(5)}"] tbody`); const tr = t.lastElementChild.cloneNode(true); tr.querySelectorAll("input").forEach(i => i.value = ""); t.appendChild(tr); return; }
      if (a === "savedgi") { sauver(dossier(), lire()); U.toast("Compléments DGI enregistrés."); return P.liaComplementsDGI(vue, dossier, rec, sauver); }
    });
  };
})();

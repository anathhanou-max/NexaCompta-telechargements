/* NexaCompta — écran « Liasse fiscale » (SYSCOHADA révisé, modèle DGI) : identification, contrôles,
   57 feuilles affichées comme le modèle avec cellules modifiables, imports de balance, génération Excel / dossier complet / PDF */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES, L = window.LIASSE, SPEC = window.LIASSE_SPEC;
  const d = () => S.cur;
  const st = P._lia || (P._lia = { vue: "ident" });
  const num = v => (v === "" || v == null || isNaN(+v)) ? 0 : +v;

  // ---------- chargement du gabarit (à la demande, fonctionne aussi hors ligne) ----------
  P.liasseGabarit = () => new Promise((ok, ko) => {
    if (window.LIASSE_GABARIT) return ok(window.LIASSE_GABARIT);
    const s = document.createElement("script"); s.src = "liasse/gabarit.js?v=" + (A.version || "1");
    s.onload = () => window.LIASSE_GABARIT ? ok(window.LIASSE_GABARIT) : ko(new Error("Gabarit de liasse illisible."));
    s.onerror = () => ko(new Error("Gabarit de liasse introuvable (liasse/gabarit.js).")); document.head.appendChild(s);
  });

  // ---------- enregistrement par exercice ----------
  const recId = D => "L" + D.exoFin.slice(0, 4);
  // codes de forme juridique : les versions avant 3.6 utilisaient une table différente de celle de la DGI (02 = SARL, 08 = SAS…)
  const FJ_ANCIEN = { "00": "00", "01": "01", "02": "03", "03": "04", "04": "05", "05": "06", "06": "07", "07": "08", "08": "02", "09": "09" };
  // forme juridique non saisie dans la liasse : celle du dossier (page Société, js/secteurs.js)
  const fjDossier = (D, r) => { const f = window.SECTEURS && window.SECTEURS.forme(D.formeCode); if (!f || (r.tx && r.tx["r2.fj"] != null && r.tx["r2.fj"] !== "")) return r; return { ...r, tx: { ...(r.tx || {}), "r2.fj": f.fj } }; };
  const rec = D => fjDossier(D, rec0(D));
  const rec0 = D => { const r = (D.liasses || {})[recId(D)]; if (!r || r._del) return { id: recId(D), ov: {}, tx: {}, fjDGI: true };
    if (!r.fjDGI) { const t = { ...(r.tx || {}) }; if (t["r2.fj"] != null && t["r2.fj"] !== "") t["r2.fj"] = FJ_ANCIEN[String(t["r2.fj"]).padStart(2, "0")] || t["r2.fj"]; return { ...r, tx: t, fjDGI: true }; }
    return r; };
  const sauver = (D, r) => { if (A.lectureSeule()) throw new Error("Accès en lecture seule."); S.put("liasses", { ...r, id: recId(D) }, { silent: true }); };

  // ---------- cellules modifiables ----------
  const formules = (() => {
    const f = new Set();
    for (const [ref, , rg] of SPEC.bilan_actif) if (rg.startsWith("=")) ["b", "a", "n", "n1"].forEach(c => f.add(`A.${ref}.${c}`));
    for (const [ref, , rg] of SPEC.bilan_passif) if (rg.startsWith("=")) ["N", "N1"].forEach(c => f.add(`P.${ref}.${c}`));
    for (const [ref, , rg] of SPEC.resultat) if (rg.startsWith("=")) ["N", "N1"].forEach(c => f.add(`R.${ref}.${c}`));
    for (const code in SPEC.notes) for (const row of SPEC.notes[code].rows) { const rg = row[2]; if ((typeof rg === "string" && rg.startsWith("=")) || (rg && rg["*"])) f.add(code + "." + row[0] + "."); }
    return f;
  })();
  const TEXTE = /^(id\.(centre|nom2)$|r1\.(?!du$|au$|precClos$|approOui$|approNon$)|r3\.|n4\.fil|n12\.ec|n12\.t[ef]\d+\.lib$|n13\.(?!total)|com\.|pg\.|n31\.(rdist|divact)\.|n31\..*\.N[34]$|n32\.nv\.[CEGIKM]$|n33\.nv\.[CEG]$|r2\.act\d\.(des|code|ca)$|NOTE 3B\..*\.nat$|r2\.(fj|rf|pays|etab|an|controle))/;
  const estTexte = k => TEXTE.test(k);
  const estCalcule = k => {
    if (estTexte(k)) return false;
    if (/^(id\.|r1\.|r2\.|r4\.)/.test(k) || /\.(VP|VA)$/.test(k) || /^A\.[A-Z]+\.n$/.test(k) || /^n34\./.test(k) || /^T\.(Z[B-H]|BF)\./.test(k) || /^T\.ctrl/.test(k)) return true;
    if (/^n27b\.(YE|YF|YG|YL|YO)\./.test(k) || /^n27b\.[A-Z]+\.[IP]$/.test(k) || /^n13\.total/.test(k) || /^n3[23]\.tot\./.test(k)) return true;
    if (/^NOTE 3[ABC]\..*\.f$/.test(k) || /^NOTE 3D\..*\.(vnc|pv)$/.test(k) || /^NOTE 28\..*\.f$/.test(k)) return true;
    const pre = k.slice(0, k.lastIndexOf(".") + 1); if (formules.has(k) || formules.has(pre)) return true;
    return false;
  };

  // ---------- rendu d'une feuille du gabarit en HTML ----------
  const fmtVal = (v) => { if (typeof v !== "number") return U.esc(v ?? ""); if (Math.abs(v) < 0.005) return "0"; const ent = Math.abs(v - Math.round(v)) < 1e-9; return ent ? U.m(v) : E.fmt(v, 2); };
  const styleCss = (st, sheetZoom) => {
    if (!st) return ""; const f = st.font || {}, b = st.border || {}, a = st.align || {};
    const bd = x => x ? (x === "medium" || x === "thick" ? "2px solid #334155" : x === "double" ? "3px double #334155" : x === "dotted" || x === "hair" ? "1px dotted #64748b" : x === "dashed" ? "1px dashed #64748b" : "1px solid #64748b") : "";
    return [f.b ? "font-weight:700" : "", f.i ? "font-style:italic" : "", f.sz ? `font-size:${Math.max(7, f.sz * 1.18)}px` : "", f.color ? `color:#${f.color}` : "", st.fill ? `background:#${st.fill}` : "",
      b.left ? `border-left:${bd(b.left)}` : "", b.right ? `border-right:${bd(b.right)}` : "", b.top ? `border-top:${bd(b.top)}` : "", b.bottom ? `border-bottom:${bd(b.bottom)}` : "",
      a.h ? `text-align:${a.h === "centerContinuous" ? "center" : a.h}` : "", a.v ? `vertical-align:${a.v === "center" ? "middle" : a.v}` : "", a.wrap ? "white-space:normal" : ""].filter(Boolean).join(";");
  };
  P.liasseHtml = (gab, sh, V, opts = {}) => {
    const maxC = Math.max(...sh.cells.map(c => c[1]), ...sh.merges.map(m => m[3]), 0), maxR = Math.max(...sh.cells.map(c => c[0]), ...sh.merges.map(m => m[2]), 0);
    const grid = {}; for (const c of sh.cells) grid[c[0] + ":" + c[1]] = c;
    const couvert = new Set(), span = {};
    for (const m of sh.merges) { span[m[0] + ":" + m[1]] = [m[2] - m[0] + 1, m[3] - m[1] + 1]; for (let r = m[0]; r <= m[2]; r++) for (let c = m[1]; c <= m[3]; c++) if (r !== m[0] || c !== m[1]) couvert.add(r + ":" + c); }
    const largeur = c => Math.round(((sh.cols || {})[c] ?? 8.43) * 7 + 5);
    let h = `<table class="xls${opts.impression ? " imp" : ""}"><colgroup>${Array.from({ length: maxC + 1 }, (_, c) => `<col style="width:${largeur(c)}px">`).join("")}</colgroup><tbody>`;
    for (let r = 0; r <= maxR; r++) {
      const ht = (sh.rows || {})[r]; h += `<tr${ht ? ` style="height:${Math.round(ht * 1.33)}px"` : ""}>`;
      for (let c = 0; c <= maxC; c++) {
        const k = r + ":" + c; if (couvert.has(k)) continue;
        const cell = grid[k]; const sp = span[k];
        const attrs = sp ? `${sp[0] > 1 ? ` rowspan="${sp[0]}"` : ""}${sp[1] > 1 ? ` colspan="${sp[1]}"` : ""}` : "";
        const css = cell ? styleCss(gab.styles[cell[3]]) : "";
        let inner = "", cls = "";
        if (cell && cell.length > 4) {
          const key = cell[4]; const v = V[key];
          if (!opts.impression && opts.edit && estTexte(key)) { inner = `<input class="lc-t" data-k="${U.esc(key)}" value="${U.esc(v ?? "")}">`; cls = "saisie"; }
          else if (!opts.impression && opts.edit && /^r4\./.test(key)) { inner = `<button class="lc-r4" data-r4="${U.esc(key)}">${U.esc(v || "")}</button>`; cls = "saisie"; }
          else if (!opts.impression && opts.edit && !estCalcule(key) && (typeof v === "number" || v === "")) { const forcee = opts.ov && key in opts.ov; inner = `<input class="lc-n${forcee ? " force" : ""}" data-k="${U.esc(key)}" value="${typeof v === "number" ? fmtVal(v) : ""}" inputmode="decimal" title="${forcee ? "Montant saisi (double-cliquez pour revenir au calcul)" : "Calculé depuis la comptabilité : vous pouvez le modifier"}">`; cls = "saisie" + (forcee ? " force" : ""); }
          else { inner = fmtVal(v); cls = typeof v === "number" ? "num" : "txt"; }
        } else if (cell) { inner = U.esc(cell[2] ?? "").replace(/\n/g, "<br>"); if (inner && !(gab.styles[cell[3]] || {}).align?.wrap) cls = "txt"; }
        h += `<td${attrs}${css ? ` style="${css}"` : ""}${cls ? ` class="${cls}"` : ""}>${inner}</td>`;
      }
      h += "</tr>";
    }
    return h + "</tbody></table>";
  };

  // ---------- page ----------
  const GROUPES = [
    ["Identification et contrôles", [["ident", "Identification"], ["dgi", "Compléments DGI"], ["ctrl", "Contrôles"]]],
    ["Page de garde et fiches", [["PAGE DE GARDE", "Page de garde"], ["FICHE R1 ", "Fiche R1"], ["FICHE R2 ", "Fiche R2"], ["FICHE R3 ", "Fiche R3"], ["FICHE R4", "Fiche R4"]]],
    ["États financiers", [["ACTIF", "Bilan actif"], ["PASSIF", "Bilan passif"], ["BILAN", "Bilan (paysage)"], ["RESULTAT", "Compte de résultat"], ["TFT", "Flux de trésorerie"]]],
  ];
  P.lia = { async render(host) {
    const D = d(); const r = rec(D);
    host.innerHTML = A.entete("Liasse fiscale", "SYSCOHADA révisé · système normal · exercice clos le " + E.fdate(D.exoFin), "") + `<div class="card empty-big">Préparation de la liasse…</div>`;
    let gab; try { gab = await P.liasseGabarit(); } catch (e) { host.innerHTML = A.entete("Liasse fiscale", "", "") + `<div class="banner warn">${U.esc(e.message)}</div>`; return; }
    if (S.cur !== D || (location.hash.indexOf("#/lia") !== 0 && !host.classList.contains("edt-source"))) return; // préparée en arrière-plan par Éditions
    const R = L.calculer(D, r); const V = R.V;
    const ko = R.C.filter(c => !c.ok).length;
    const n1 = R.ctx.N1.dispo ? (R.ctx.N1.importe ? "balance N-1 importée" : "comptabilité de l'exercice précédent") : "absent";
    const src = r.source === "balance" ? "balance importée (" + (r.balN || []).length + " comptes)" : "comptabilité NexaCompta";
    const notes = gab.sheets.filter(s => /^NOTES? /.test(s.name)).map(s => [s.name, s.name.replace("NOTES", "NOTE")]);
    const appl = V._applicables || {};
    const menu = [...GROUPES, ["Notes annexes", notes], ["Tables", [["CODES", "Codes d'activités"]]]];
    host.innerHTML = A.entete("Liasse fiscale", "SYSCOHADA révisé · système normal · exercice clos le " + E.fdate(D.exoFin),
      [U.btn("Modèle DGI (.xlsm)", "pri", "dgi") + U.btn("Remplir un fichier de la DGI", "sec", "dgimod"), U.btn("XML e-services", "pri", "dgixml"), U.btn("Liasse Excel simple", "sec", "xlsx"), U.btn("Dossier complet (.zip)", "sec", "zip"), U.btn("Imprimer la liasse", "sec", "pdf")].join("")) +
      `<div class="card form liabar"><div class="lia-src"><span><b>Exercice N :</b> ${U.esc(src)}</span><span><b>Exercice N-1 :</b> ${n1 === "absent" ? `<span class="neg">${n1}</span>` : U.esc(n1)}</span>
        <span class="grow"></span>${U.btn("Importer la balance N-1", "ghost sm", "impN1")}${r.source === "balance" ? U.btn("Revenir à la comptabilité", "ghost sm", "srcCompta") : U.btn("Utiliser une balance importée", "ghost sm", "impN")}${U.btn("Effacer les saisies", "ghost sm", "raz")}</div>
        ${!R.ctx.N1.dispo ? `<div class="banner info">L'exercice précédent n'est pas dans le logiciel : importez la balance N-1 (export de votre ancien logiciel) pour remplir les colonnes N-1, le tableau des flux de trésorerie et les mouvements des notes.</div>` : ""}</div>
      <div class="liagrid"><div class="card lianav">${menu.map(([g, items]) => `<div class="lng">${U.esc(g)}</div>` + items.map(([k, t]) => {
          const code = t.startsWith("NOTE") ? t : ""; const a = code ? (appl[code] ?? appl[code.replace(" bis", "")]) : undefined;
          return `<button class="lni${st.vue === k ? " on" : ""}" data-vue="${U.esc(k)}"><span>${U.esc(t.replace(/^NOTE /, "Note "))}</span>${k === "ctrl" ? (ko ? `<i class="pill o">${ko}</i>` : `<i class="pill g">OK</i>`) : a === false ? `<i class="na">N/A</i>` : ""}</button>`; }).join("")).join("")}</div>
        <div class="liavue" id="liavue"></div></div>`;
    const vue = host.querySelector("#liavue");
    const montrer = () => {
      if (st.vue === "ident") return P.liaIdent(vue, D, r);
      if (st.vue === "dgi") return P.liaComplementsDGI(vue, d, rec, sauver);
      if (st.vue === "ctrl") { vue.innerHTML = `<div class="card form"><div class="ch">Contrôles de cohérence</div><table class="t"><tbody>${[...E.controlesCloture(D).map(c => ({ t: "Comptabilité de l'exercice : " + c[1], ok: c[0], det: c[0] ? "" : "À régler avant de déposer la liasse (page Clôture)." })), ...R.C].map(c => `<tr><td style="width:46px">${c.ok ? U.pill("OK") : `<span class="pill o">À voir</span>`}</td><td><b>${U.esc(c.t)}</b><br><small class="mut">${U.esc(c.det)}</small></td></tr>`).join("")}</tbody></table><p class="mut sm">Les montants sont calculés depuis la comptabilité. Vous pouvez en modifier dans les feuilles : les cellules saisies apparaissent en orange (double-clic pour revenir au calcul).</p></div>`; const z = document.createElement("div"); z.id = "ctrlDGI"; z.className = "card form"; z.style.marginTop = "12px"; z.innerHTML = `<div class="ch">Contrôles du modèle DGI (e-services)</div><p class="mut">Calcul en cours…</p>`; vue.appendChild(z); P.liaCtrlDGI(D, z); return; }
      const sh = gab.sheets.find(s => s.name === st.vue); if (!sh) { st.vue = "ident"; return montrer(); }
      vue.innerHTML = `<div class="card tcard xlswrap">${P.liasseHtml(gab, sh, V, { edit: !A.lectureSeule(), ov: r.ov })}</div><p class="mut sm">Cellules blanches : modifiables. Cellules orange : montant saisi à la place du calcul (double-clic pour l'annuler). Les totaux se recalculent.</p>`;
    };
    montrer();
    const majCellule = (k, brut, texte) => A.action(() => {
      const r2 = rec(D); r2.ov = { ...(r2.ov || {}) }; r2.tx = { ...(r2.tx || {}) };
      if (texte) { if (brut === "") delete r2.tx[k]; else r2.tx[k] = brut; }
      else { const s = String(brut).replace(/\s| /g, "").replace(",", "."); if (s === "") delete r2.ov[k]; else { if (isNaN(+s)) throw new Error("Montant invalide : " + brut); r2.ov[k] = +s; } }
      sauver(D, r2); const y = window.scrollY; A.route(); setTimeout(() => window.scrollTo(0, y), 0);
    });
    vue.addEventListener("change", e => { const i = e.target.closest("input[data-k]"); if (i) majCellule(i.dataset.k, i.value.trim(), i.classList.contains("lc-t")); });
    vue.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("input[data-k]")) e.target.blur(); });
    vue.addEventListener("dblclick", e => { const i = e.target.closest("input.lc-n.force"); if (i) majCellule(i.dataset.k, "", false); });
    vue.addEventListener("click", e => { const b = e.target.closest("[data-r4]"); if (!b) return; A.action(() => { const code = b.dataset.r4.split(".")[1]; const r2 = rec(D); r2.r4 = { ...(r2.r4 || {}) }; const actuel = V["r4." + code + ".A"] === "X"; const veut = b.dataset.r4.endsWith(".A") ? "A" : "NA"; r2.r4[code] = actuel && veut === "A" ? "NA" : !actuel && veut === "NA" ? "A" : veut; sauver(D, r2); A.route(); }); });
    host.onclick = e => A.action(async () => {
      const v = e.target.closest("[data-vue]"); if (v) { st.vue = v.dataset.vue; host.querySelectorAll(".lni").forEach(x => x.classList.toggle("on", x === v)); montrer(); window.scrollTo(0, 0); return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "dgi" || a === "dgixml") return P.liaDGI(D, a === "dgi" ? "xlsm" : "xml");
      if (a === "dgimod") return P.liaModeleDGI(D);
      if (a === "xlsx") return P.liaGenerer(D, gab, "xlsx");
      if (a === "zip") return P.liaGenerer(D, gab, "zip");
      if (a === "pdf") return P.liaImprimer(D, gab);
      if (a === "impN1" || a === "impN") return P.liaImporter(D, a === "impN1" ? "N1" : "N");
      if (a === "srcCompta") { const r2 = rec(D); r2.source = "compta"; sauver(D, r2); A.route(); return; }
      if (a === "raz") { if (!(await U.confirm("Effacer toutes les cellules saisies de la liasse de cet exercice ? Les montants reviennent aux valeurs calculées (l'identification et les textes sont conservés).", "Effacer", true))) return; const r2 = rec(D); r2.ov = {}; r2.r4 = {}; sauver(D, r2); A.route(); }
    });
  } };

  // ---------- identification (fiches R1 à R3, page de garde) ----------
  P.liaIdent = (vue, D, r) => {
    const tx = r.tx || {}; const V = L.identite(D, r);
    const f = (k, l, w, ph) => U.field({ k, l, v: tx[k] ?? (["id.nom", "id.sigle", "id.ifu", "id.adresse"].includes(k) ? V[k] : (V[k] ?? "")), w: w || "half", ph });
    // codes de la DGI (note 36, table des codes) ; 1er chiffre 1 au lieu de 0 si l'entreprise bénéficie d'un agrément prioritaire
    const FJ0 = [["00", "SA à participation publique"], ["01", "Société anonyme (SA)"], ["02", "Société par actions simplifiée (SAS)"], ["03", "Société à responsabilité limitée (SARL)"], ["04", "Société en commandite simple (SCS)"], ["05", "Société en nom collectif (SNC)"], ["06", "Société en participation (SP)"], ["07", "Groupement d'intérêt économique (GIE)"], ["08", "Association"], ["09", "Autre forme juridique"]];
    const FJ = [...FJ0, ...FJ0.map(([c, t]) => ["1" + c[1], t + " · agrément prioritaire"])];
    const PAYS = [["01", "Bénin"], ["02", "Burkina Faso"], ["03", "Côte d'Ivoire"], ["04", "Guinée-Bissau"], ["05", "Mali"], ["06", "Niger"], ["07", "Sénégal"], ["08", "Togo"], ["09", "Cameroun"], ["10", "Centrafrique"], ["11", "Congo"], ["12", "Gabon"], ["13", "Guinée équatoriale"], ["14", "Tchad"], ["15", "Comores"], ["16", "Guinée"], ["17", "RD Congo"], ["20", "Afrique du Sud"], ["21", "Autres pays africains"], ["22", "Suisse"], ["23", "France"], ["39", "Autres pays de l'Union européenne"], ["40", "États-Unis"], ["41", "Canada"], ["43", "Brésil"], ["49", "Autres pays américains"], ["50", "Chine"], ["52", "Inde"], ["53", "Liban"], ["59", "Autres pays asiatiques"], ["60", "Russie"], ["99", "Autres pays"]];
    const acts = (r.activites && r.activites.length ? r.activites : [{ des: tx["r1.activite"] || "", code: tx["r1.codeActivite"] || "", ca: "" }]);
    const dir = r.dirigeants && r.dirigeants.length ? r.dirigeants : [{}]; const ca = r.conseil && r.conseil.length ? r.conseil : [{}];
    const ligne = (pre, i, o, champs) => `<tr data-pre="${pre}" data-i="${i}">${champs.map(([k, ph, w]) => `<td><input class="cell" data-f="${k}" value="${U.esc(o[k] ?? "")}" placeholder="${U.esc(ph)}"${w ? ` style="width:${w}"` : ""}></td>`).join("")}<td><button class="xbtn" data-rm="${pre}:${i}">✕</button></td></tr>`;
    vue.innerHTML = `<div class="card form" id="lid"><div class="ch">Entité (page de garde et fiche R1)</div><div class="fg">
        ${f("id.nom", "Dénomination sociale", "half")}${f("id.sigle", "Sigle usuel", "q")}${f("id.ifu", "N° IFU", "q")}${f("id.adresse", "Adresse complète", "full")}
        ${f("id.centre", "Centre des impôts", "half")}${f("r1.rccm", "N° Registre du commerce (RCCM)", "q")}${f("r1.greffe", "Greffe", "q")}
        ${f("r1.repertoire", "N° Répertoire des entités", "q")}${f("r1.caisse", "N° de caisse sociale (CNSS)", "q")}${f("r1.importateur", "N° code importateur", "q")}${f("r1.codeActivite", "Code activité principale (nomenclature DGI)", "q", "ex. G470201")}
        ${f("r1.tel", "Téléphone", "q")}${f("r1.email", "E-mail", "q")}${f("r1.bp", "Boîte postale", "q")}${f("r1.ville", "Ville", "q")}
        ${f("r1.adresseGeo", "Adresse géographique complète (immeuble, rue, quartier, ville, pays)", "full")}${f("r1.activite", "Activité principale exercée", "full")}
        ${f("r1.contact", "Personne à contacter (nom, adresse, qualité)", "full")}${f("r1.professionnel", "Professionnel salarié ou cabinet ayant établi les états", "full")}${f("r1.cabinet", "Cabinet comptable / expert-comptable agréé (nom, adresse, téléphone)", "full")}
        ${f("r1.signataire", "Signataire des états financiers", "half")}${f("r1.qualite", "Qualité du signataire", "q", "ex. Gérant")}${U.field({ k: "r1.dateSignature", l: "Date de signature", v: tx["r1.dateSignature"] || "", w: "q", ph: "jj/mm/aaaa" })}
        ${U.field({ k: "r1.appro", l: "États financiers approuvés par l'assemblée générale", t: "sel", o: [{ v: "", t: "—" }, { v: "oui", t: "Oui" }, { v: "non", t: "Non" }], v: tx["r1.appro"] || "", w: "half" })}${f("r1.arrete", "Date d'arrêté effectif des comptes", "q", "jj/mm/aaaa")}${f("r1.precDuree", "Durée de l'exercice précédent (mois)", "q")}
        ${f("r1.banque1", "Banque 1", "q")}${f("r1.compte1", "N° de compte 1", "q")}${f("r1.banque2", "Banque 2", "q")}${f("r1.compte2", "N° de compte 2", "q")}</div>
      <div class="ch2">Fiche R2</div><div class="fg">
        ${U.field({ k: "r2.fj", l: "Forme juridique", t: "sel", o: [{ v: "", t: "—" }, ...FJ.map(([c, t]) => ({ v: c, t: c + " · " + t }))], v: tx["r2.fj"] || "", w: "q" })}
        ${U.field({ k: "r2.rf", l: "Régime fiscal", t: "sel", o: [{ v: "", t: "—" }, { v: "1", t: "1 · Réel normal" }, { v: "2", t: "2 · Réel simplifié" }, { v: "3", t: "3 · Synthétique" }, { v: "4", t: "4 · Forfait" }], v: tx["r2.rf"] || "", w: "q" })}
        ${U.field({ k: "r2.pays", l: "Pays du siège social", t: "sel", o: PAYS.map(([c, t]) => ({ v: c, t: c + " · " + t })), v: tx["r2.pays"] ? String(tx["r2.pays"]).padStart(2, "0") : "01", w: "q" })}${f("r2.an", "Première année d'exercice dans le pays", "q", "ex. 2020")}
        ${f("r2.etabPays", "Établissements dans le pays", "q")}${f("r2.etabHors", "Établissements hors du pays (comptabilité distincte)", "q")}
        ${U.field({ k: "r2.controle", l: "Contrôle de l'entité", t: "sel", o: [{ v: "national", t: "Privé national" }, { v: "etranger", t: "Privé étranger" }, { v: "public", t: "Public" }], v: tx["r2.controle"] || "national", w: "half" })}</div>
      <div class="ch2">Activités (fiche R2) · le chiffre d'affaires de la 1re ligne est calculé si vous le laissez vide</div>
      <table class="t ed"><thead><tr><th>Désignation de l'activité</th><th style="width:130px">Code</th><th style="width:150px">CA HT</th><th></th></tr></thead><tbody id="lact">${acts.map((o, i) => ligne("act", i, o, [["des", "Activité"], ["code", "Code nomenclature"], ["ca", i ? "Montant" : "Automatique"]])).join("")}</tbody></table>${U.btn("+ Activité", "ghost sm", "addact")}
      <div class="ch2">Dirigeants (fiche R3)</div>
      <table class="t ed"><thead><tr><th>Nom</th><th>Prénoms</th><th>Qualité</th><th>N° IFU</th><th>Adresse</th><th></th></tr></thead><tbody id="ldir">${dir.map((o, i) => ligne("dir", i, o, [["nom", ""], ["prenoms", ""], ["qualite", "ex. Gérant"], ["ifu", ""], ["adresse", "BP, ville, pays"]])).join("")}</tbody></table>${U.btn("+ Dirigeant", "ghost sm", "adddir")}
      <div class="ch2">Membres du conseil d'administration (fiche R3)</div>
      <table class="t ed"><thead><tr><th>Nom</th><th>Prénoms</th><th>Qualité</th><th>Adresse</th><th></th></tr></thead><tbody id="lca">${ca.map((o, i) => ligne("ca", i, o, [["nom", ""], ["prenoms", ""], ["qualite", ""], ["adresse", ""]])).join("")}</tbody></table>${U.btn("+ Membre", "ghost sm", "addca")}
      <div class="btl" style="margin-top:14px">${U.btn("Enregistrer l'identification", "pri", "saveid")}</div></div><datalist id="dgiCodes"></datalist>`;
    // codes d'activité acceptés par e-services : liste du modèle DGI (chargé à la demande)
    if (window.DGI) window.DGI.charger().then(M => { const dl = vue.querySelector("#dgiCodes"); if (!dl) return; dl.innerHTML = (M.listes["FR1 & FR2B Code nomenclature d'activité"] || []).map(c => `<option value="${U.esc(c)}">`).join("");
      vue.querySelectorAll('[name="r1.codeActivite"], #lact [data-f="code"]').forEach(i => i.setAttribute("list", "dgiCodes")); }).catch(() => {});
    const lire = () => {
      const v = U.formVals(vue.querySelector("#lid")); const r2 = rec(D); r2.tx = { ...(r2.tx || {}) };
      for (const k in v) { if (v[k] === "" || v[k] == null) delete r2.tx[k]; else r2.tx[k] = v[k]; }
      const tab = id => [...vue.querySelectorAll(`#${id} tr[data-pre]`)].map(tr => { const o = {}; tr.querySelectorAll("[data-f]").forEach(i => o[i.dataset.f] = i.value.trim()); return o; }).filter(o => Object.values(o).some(Boolean));
      r2.activites = tab("lact"); r2.dirigeants = tab("ldir"); r2.conseil = tab("lca");
      if (r2.tx["r2.an"] && !/^\d{4}$/.test(r2.tx["r2.an"])) throw new Error("Première année d'exercice : 4 chiffres (ex. 2020).");
      if (r2.tx["r2.pays"] && !/^\d{1,2}$/.test(r2.tx["r2.pays"])) throw new Error("Code pays : 2 chiffres (Bénin = 01).");
      for (const a of r2.activites) if (a.ca && isNaN(+String(a.ca).replace(/\s/g, "").replace(",", "."))) throw new Error("Chiffre d'affaires d'activité invalide : " + a.ca);
      r2.activites.forEach(a => { if (a.ca) a.ca = +String(a.ca).replace(/\s/g, "").replace(",", "."); });
      return r2;
    };
    vue.onclick = e => A.action(() => {
      const rm = e.target.closest("[data-rm]"); if (rm) { rm.closest("tr").remove(); return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      const ajout = (id, pre, champs) => { const tb = vue.querySelector("#" + id); const i = tb.children.length; tb.insertAdjacentHTML("beforeend", ligne(pre, i, {}, champs)); };
      if (a === "addact") ajout("lact", "act", [["des", "Activité"], ["code", "Code nomenclature"], ["ca", "Montant"]]);
      if (a === "adddir") ajout("ldir", "dir", [["nom", ""], ["prenoms", ""], ["qualite", "ex. Gérant"], ["ifu", ""], ["adresse", "BP, ville, pays"]]);
      if (a === "addca") ajout("lca", "ca", [["nom", ""], ["prenoms", ""], ["qualite", ""], ["adresse", ""]]);
      if (a === "saveid") { const r2 = lire(); sauver(D, r2); if (r2.tx["id.ifu"] && !D.ifu) S.setMeta({ ifu: r2.tx["id.ifu"] }); U.toast("Identification enregistrée."); A.route(); }
    });
  };

  // ---------- import de balance ----------
  P.liaImporter = async (D, quoi) => {
    const v = await U.modal({ title: quoi === "N1" ? "Balance de l'exercice précédent (N-1)" : "Balance de l'exercice (N)", sub: "Fichier CSV ou texte collé depuis Excel : une ligne par compte", w: 720,
      html: `<p class="mut sm">Colonnes acceptées : <b>Compte ; Intitulé ; Débit ; Crédit</b> (soldes), ou <b>Compte ; Intitulé ; Mouvement débit ; Mouvement crédit ; Solde débit ; Solde crédit</b> (avec ou sans colonnes d'ouverture). Les comptes auxiliaires (401ABC…) sont ramenés à leur numéro. ${quoi === "N" ? "La liasse sera alors établie depuis cette balance (utile si votre comptabilité est tenue dans un autre logiciel)." : "Elle sert aux colonnes N-1, au TFT et aux mouvements des notes."}</p>
        <div class="f full"><label>Fichier</label><input type="file" id="fbal" accept=".csv,.txt,.tsv"></div><div class="f full"><label>Ou collez la balance ici</label><textarea name="txt" rows="8" placeholder="401;Fournisseurs;0;1500000"></textarea></div><div id="apb" class="mut sm"></div>`,
      ok: "Importer",
      onSave: async (vals, act, md) => {
        let txt = vals.txt; const fi = md.querySelector("#fbal").files[0];
        if (fi) txt = await fi.text();
        if (!txt || !txt.trim()) return "Choisissez un fichier ou collez la balance.";
        let b; try { b = L.lireBalance(txt); } catch (e) { return e.message; }
        const td = b.lignes.reduce((s, x) => s + x.d, 0), tc = b.lignes.reduce((s, x) => s + x.c, 0);
        if (Math.abs(td - tc) > 1 && !md._confirme) { md._confirme = true; md.querySelector("#apb").innerHTML = `<span class="neg">Balance déséquilibrée : débit ${U.m(td)} · crédit ${U.m(tc)}. Cliquez à nouveau sur Importer pour l'utiliser quand même.</span>`; return false; }
        const r2 = rec(D); if (quoi === "N1") r2.balN1 = b.lignes; else { r2.balN = b.lignes; r2.source = "balance"; }
        sauver(D, r2); U.toast(b.lignes.length + " compte(s) importé(s)" + (b.ignore ? " · " + b.ignore + " ligne(s) ignorée(s)" : "") + "."); return true;
      } });
    if (v) A.route();
  };

  // ---------- génération ----------
  P.liaGenerer = async (D, gab, quoi) => {
    const r = rec(D); const R = L.calculer(D, r); const ko = R.C.filter(c => !c.ok);
    if (ko.length && !(await U.confirm(ko.length + " contrôle(s) à vérifier : " + ko.slice(0, 3).map(c => c.t).join(" ; ") + (ko.length > 3 ? "…" : "") + ". Générer quand même ?", "Générer"))) return;
    const nom = L.nomFichier(D, r);
    U.toast("Génération de la liasse…");
    const xlsx = await window.XLSX.classeur(L.remplir(gab, R.V));
    if (quoi === "xlsx") return telecharger(xlsx, nom + ".xlsx");
    const csv = rows => rows.map(r => r.map(x => { const s = String(x ?? ""); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(";")).join("\r\n");
    const bal = E.balance(D, D.exoDebut, D.exoFin);
    const balRows = [["Compte", "Intitulé", "Solde d'ouverture", "Débit", "Crédit", "Solde débiteur", "Solde créditeur"], ...bal.map(b => { const s = E.round(b.ouv + b.d - b.c, 2); return [b.compte, E.libCompte(D, b.compte), E.round(b.ouv, 2), E.round(b.d, 2), E.round(b.c, 2), s > 0 ? s : 0, s < 0 ? -s : 0]; })];
    const gl = E.lignesPour(D, D.exoFin).filter(l => l.date >= D.exoDebut && l.date <= D.exoFin);
    const glRows = [["Date", "Journal", "Pièce", "Compte", "Intitulé", "Tiers", "Libellé", "Débit", "Crédit"], ...gl.map(l => [l.date, l.jrn, l.num, l.compte, E.libCompte(D, l.compte), l.tiers, l.lib, l.d, l.c])];
    const ctrl = "Contrôles de la liasse " + nom + "\r\n" + "Généré par NexaCompta le " + new Date().toLocaleString("fr-FR") + "\r\n\r\n" + R.C.map(c => (c.ok ? "[OK]     " : "[A VOIR] ") + c.t + (c.det ? " — " + c.det : "")).join("\r\n");
    const enc = new TextEncoder(); const bom = s => { const u = enc.encode(s); const o = new Uint8Array(u.length + 3); o.set([0xEF, 0xBB, 0xBF]); o.set(u, 3); return o; };
    const zip = await window.ZIP.creer([
      { nom: nom + "/" + nom + ".xlsx", donnees: new Uint8Array(await xlsx.arrayBuffer()), compresser: false },
      { nom: nom + "/Balance_generale_" + D.exoFin.slice(0, 4) + ".csv", donnees: bom(csv(balRows)) },
      { nom: nom + "/Grand_livre_" + D.exoFin.slice(0, 4) + ".csv", donnees: bom(csv(glRows)) },
      { nom: nom + "/Controles_liasse.txt", donnees: bom(ctrl) },
    ]);
    telecharger(zip, nom + ".zip");
  };
  // ---------- modèle officiel de la DGI (classeur .xlsm identique au modèle, et XML pour e-services) ----------
  const ligneCtrl = c => `<tr><td style="width:46px">${c.ok ? U.pill("OK") : c.bloquant ? `<span class="pill o">À voir</span>` : `<span class="pill">Info</span>`}</td><td><b>${U.esc(c.t)}</b><br><small class="mut">${U.esc(c.det)}</small></td></tr>`;
  P.liaPreparerDGI = async (D) => {
    if (!window.DGI || !window.DGI.produire) throw new Error("Module DGI absent : mettez le logiciel à jour.");
    await window.DGI.charger();
    const r = rec(D); const P0 = window.DGI.produire(D, r, window.DGI_MODELE);
    const cl = window.DGI.Classeur(P0.modele, P0.saisies); const x = window.DGI.xml(P0.modele, cl, P0.ifu, P0.exercice);
    return { P: P0, cl, x, C: window.DGI.controles(P0, x.champs) };
  };
  P.liaCtrlDGI = async (D, z) => {
    try { const { C, P: P0 } = await P.liaPreparerDGI(D); const ko = C.filter(c => !c.ok);
      z.innerHTML = `<div class="ch">Contrôles du modèle DGI (e-services) · ${C.length - ko.length}/${C.length} conformes</div>${P0.ops.length ? `<p class="mut sm">Lignes ajoutées aux tableaux : ${P0.ops.map(o => U.esc(o.feuille) + " (+" + o.k + ")").join(", ")}.</p>` : ""}<table class="t"><tbody>${[...ko, ...C.filter(c => c.ok)].map(ligneCtrl).join("")}</tbody></table>`;
    } catch (e) { z.innerHTML = `<div class="ch">Contrôles du modèle DGI</div><div class="banner warn">${U.esc(e.message)}</div>`; }
  };
  P.liaDGI = async (D, quoi) => {
    U.toast("Préparation de la liasse au format DGI…", "info");
    const { P: P0, cl, x, C } = await P.liaPreparerDGI(D);
    const ko = C.filter(c => !c.ok && c.bloquant);
    if (quoi === "xml" && !/^\d{13}$/.test(P0.ifu)) throw new Error("IFU invalide (« " + (P0.ifu || "vide") + " ») : 13 chiffres, sans espace. Renseignez-le dans l'onglet Identification.");
    if (ko.length) {
      const ok = await U.modal({ title: ko.length + " contrôle(s) DGI à vérifier", w: 640, btns: [["Corriger d'abord", "sec", "cancel"], ["Générer quand même", "pri", "ok"]],
        html: `<p>Ces points seront signalés par e-services ou par un vérificateur. Corrigez-les dans la liasse (onglets, cellules) avant le dépôt.</p><table class="t"><tbody>${ko.slice(0, 12).map(ligneCtrl).join("")}</tbody></table>${ko.length > 12 ? `<p class="mut sm">… et ${ko.length - 12} autre(s) : voir « Contrôles ».</p>` : ""}` });
      if (!ok) { st.vue = "ctrl"; A.route(); return; }
    }
    const nom = L.nomFichier(D, rec(D));
    if (quoi === "xml") return telecharger(new Blob([x.texte], { type: "application/xml" }), window.DGI.nomXml(window.DGI_MODELE, P0.ifu));
    const blob = await window.DGI.classeur(window.DGI_MODELE, P0.saisies, { ifu: P0.ifu, exercice: P0.exercice }, P0.lignes);
    telecharger(blob, nom + "_DGI.xlsm");
  };
  // nouvelle version du classeur de la liasse, fournie par l'utilisateur : une copie est remplie, l'original ne change pas
  P.liaModeleDGI = async (D) => {
    const ok = await U.modal({ title: "Remplir un fichier de la DGI", w: 560, ok: "Choisir le fichier", html: `<p>Choisissez le classeur « États financiers » (.xlsm) téléchargé sur e-services, par exemple une nouvelle version.</p><ul><li>NexaCompta en fait une copie remplie. Votre fichier d'origine ne change pas.</li><li>Onglets, formules, couleurs et macros restent en place.</li><li>Les cases déplacées par la DGI sont retrouvées par leur code.</li></ul>` }); if (!ok) return;
    const f = await U.lireFichierBin(".xlsm,.xlsx"); if (!f) return; if (S.cur !== D) throw new Error("L'entreprise ouverte a changé : recommencez."); U.toast("Remplissage de la liasse…", "info"); await new Promise(r => setTimeout(r, 30));
    const { P: P0 } = await P.liaPreparerDGI(D); const g = await window.MODELE_DGI.remplirLiasse(D, P0, new Uint8Array(f.buf)); if (S.cur !== D) throw new Error("L'entreprise ouverte a changé : recommencez."); const nom = L.nomFichier(D, rec(D)) + "_DGI_rempli.xlsm"; await telecharger(g.blob, nom);
    await U.alert("Liasse remplie", `<p><b>${U.esc(nom)}</b> pour ${U.esc(D.nom)}.</p>${g.identique && !g.nouvelles ? `<div class="banner ok">Ce fichier a la structure connue : toutes les cases sont remplies.</div>` : `<div class="banner warn">La DGI a modifié ce modèle.${g.deplacees.length ? " " + g.deplacees.length + " case(s) déplacée(s), retrouvées." : ""}${g.nouvelles ? " " + g.nouvelles + " case(s) nouvelle(s), à remplir vous-même." : ""}${g.perdues.length ? " " + g.perdues.length + " case(s) supprimée(s)." : ""}${g.vides ? " " + g.vides + " valeur(s) n'ont pas trouvé leur place." : ""} Contrôlez chaque onglet, et créez le XML avec le bouton de ce fichier.</div>`}<p class="mut sm">À l'ouverture, Excel recalcule les totaux. Activez les macros pour créer le XML.</p>`);
  };
  const telecharger = (blob, nom) => U.enregistrerBlob(blob, nom);

  // ---------- impression (une page par feuille, orientation du modèle) ----------
  P.liaImprimer = (D, gab) => {
    const r = rec(D); const R = L.calculer(D, r); const wb = L.remplir(gab, R.V); const appl = R.V._applicables || {};
    const feuilles = gab.sheets.filter(sh => { const code = sh.name.trim().replace("NOTES", "NOTE"); return !/^NOTE/.test(code) || appl[code] !== false || code === "NOTE 36"; });
    const css = `@page{size:A4 portrait;margin:8mm}@page pay{size:A4 landscape;margin:8mm}body{font-family:Arial,sans-serif;margin:0}.f{page-break-after:always;break-after:page}.f.p{page:pay}table.xls{border-collapse:collapse;table-layout:fixed}table.xls td{font-size:8px;padding:1px 2px;overflow:hidden;white-space:nowrap;vertical-align:middle}table.xls td.num{text-align:right}`;
    const corps = feuilles.map(sh => { const w = wb.sheets.find(x => x.name === sh.name); return `<div class="f${w.landscape ? " p" : ""}">${P.liasseHtml(gab, sh, R.V, { impression: true })}</div>`; }).join("");
    // 3.30 : reprise par Éditions (aperçu) ou « Enregistrer en PDF »
    if (U._capture && U._capture.print) return U._capture.print("Liasse fiscale", corps, { sous: "Exercice clos le " + E.fdate(D.exoFin) });
    if (U._pdf && Date.now() - U._pdf < 180000) { U._pdf = 0; return U.enregistrerPdf("Liasse fiscale", corps, { sous: "Exercice clos le " + E.fdate(D.exoFin) }); }
    const f = document.createElement("iframe"); f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${U.esc(L.nomFichier(D, r))}</title><style>${css}</style></head><body>${corps}</body></html>`); f.contentDocument.close();
    setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 3000); }, 400);
  };
})();

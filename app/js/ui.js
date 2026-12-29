/* NexaCompta — composants d'interface */
(function () {
  const E = window.ENGINE;
  const U = {};
  U.esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  U.m = n => E.fmt(n, E.dec(STORE.cur || { devise: "XOF" }));
  // prix fixés en F CFA (licences) affichés dans la devise du pays : parités fixes (XOF, XAF, KMF, DJF) ou cours indicatifs
  const PAR_EUR = { XOF: 655.957, XAF: 655.957, KMF: 491.96775, EUR: 1, USD: 1.11, DJF: 1.11 * 177.721, CAD: 1.6, MAD: 10.8, GNF: 9700, MGA: 5100, CDF: 3150, CHF: 0.93, GBP: 0.85, NGN: 1650, GHS: 13.5, RWF: 1600, MUR: 52 };
  const SYMB = { XOF: "F CFA", XAF: "F CFA", KMF: "F KMF", EUR: "€", USD: "$", DJF: "DJF", CAD: "$ CA", MAD: "DH", GNF: "GNF", MGA: "Ar", CDF: "FC", CHF: "CHF", GBP: "£" };
  U.paysCourant = () => (STORE.cur && STORE.cur.pays) || (() => { try { return localStorage.getItem("nexacompta.paysLangue"); } catch (e) { return null; } })() || "BJ";
  U.deviseCourante = () => (STORE.cur && STORE.cur.devise) || ((window.SEED.pays.find(p => p[0] === U.paysCourant()) || [])[2]) || "XOF";
  U.convertirXOF = (xof, dev) => { dev = dev || U.deviseCourante(); const t = PAR_EUR[dev]; if (!t) return null; const v = xof / 655.957 * t; const dec = E.decDevise(dev); const pas = dec ? 1 : v >= 10000 ? 100 : v >= 1000 ? 10 : 1; return dec ? Math.round(v) : Math.round(v / pas) * pas; };
  U.prix = (xof, dev) => { dev = dev || U.deviseCourante(); const fx = E.fmt(xof, 0) + " F CFA"; if (dev === "XOF" || dev === "XAF") return fx; const v = U.convertirXOF(xof, dev); if (v == null) return fx;
    const fixe = ["KMF", "EUR", "DJF"].includes(dev); return (fixe ? "" : "≈ ") + E.fmt(v, 0) + " " + (SYMB[dev] || dev); };
  // prix local + rappel du montant payé en F CFA
  U.mz = n => (Math.abs(E.num(n)) < 0.005 ? "" : U.m(n));
  U.d = E.fdate;
  U.$ = (sel, root = document) => root.querySelector(sel);
  U.$$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  U.ico = (d, size = 18, c = "currentColor") => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const PILL = { "Périmé": "r", "Bientôt périmé": "o", "Valide": "g", "En stock": "g", "Vendu, sous garantie": "o", "Vendu": "", "Écart à valider": "o", "Écart validé": "g", "Ouverte": "g", "Autorisé": "g", "Refusé": "r", "À préparer": "o", "Préparé": "o", "Contrôlé": "g", "Livré": "g", "En préparation": "o", "Préparée": "o", "Rupture": "r", "Sous le seuil": "o", "Normalisée": "g", "Non normalisée": "o", "En attente": "o", "Erreur": "r", "Payée": "g", "Validée": "g", "Validé": "g", "valide": "g", "Comptabilisée": "g", "OK": "g", "Pointé": "g", "Actif": "g", "Disponible": "g", "Soldé": "g", "Équilibré": "g", "Accepté": "g", "Partielle": "o", "À valider": "o", "brouillon": "n", "Brouillon": "n", "Sous le seuil": "o", "Non pointé": "o", "Envoyé": "b", "Non réglée": "r", "En retard": "r", "Écart": "r", "Rupture": "r", "Cédée": "n", "Inactif": "n", "Expiré": "n", "Refusé": "r", "Conflit": "r", "Transformé": "b", "Ouverte": "g", "Fermée": "n", "Soldée": "g", "Réglée": "g", "Annulée": "n", "Repris": "n", "Livrée, à facturer": "b", "Reçue, à facturer": "b", "Partiellement livrée": "o", "Partiellement reçue": "o", "Non normalisée (choix)": "o", "À normaliser": "o", "Livrée par bon": "g", "Livrée à la facture": "g", "À livrer": "o", "Non comptabilisée": "n" };
  const PILL_TXT = { valide: "Validée", brouillon: "Brouillon" };
  U.pill = s => `<span class="pill p${PILL[s] || "n"}">${U.esc(PILL_TXT[s] || s)}</span>`;
  // 3.30 : un bouton « Imprimer… » est toujours suivi de « Enregistrer en PDF » (vrai fichier PDF, sans la fenêtre d'impression) ;
  // les boutons de sortie (Imprimer, PDF, Excel, Exporter) portent la classe « sortie » : sur les pages d'états, ils sont regroupés dans Éditions
  U.estSortie = t => /^(Imprimer|Enregistrer en PDF|⭳ Excel|Excel|Exporter|État valorisé \(CSV\))/.test(String(t));
  // 3.35 : impression d'un document d'opération (le document choisi : facture, bon, pièce, bulletin…) : reste visible dans la page ;
  // les impressions d'états et de listes passent par Comptabilité › Éditions
  U.estDocument = t => /^Imprimer (le document|la pièce|la fiche|l'ordre|le bulletin|les bulletins|les résultats|la facture|le reçu|le ticket|le bon|l'avoir|le devis|la commande)\b/.test(String(t));
  U.btn = (t, k = "sec", act = "", extra = "") => { const imp = /^Imprimer/.test(String(t)) && act && !/data-nopdf/.test(extra); const doc = U.estDocument(t) ? " doc" : "";
    const b = `<button class="b ${k}${U.estSortie(t) ? " sortie" + doc : ""}" ${act ? `data-act="${act}"` : ""} ${extra}>${t}</button>`;
    return imp ? b + `<button class="b ${k === "pri" ? "sec" : k} sortie${doc}" data-pdf="${act}" title="Enregistrer ce document en fichier PDF">Enregistrer en PDF</button>` : b; };

  // ---------- toast ----------
  U.toast = (msg, kind = "ok") => {
    if (U.silence && kind !== "err") return;
    let box = U.$("#toasts"); if (!box) { box = document.createElement("div"); box.id = "toasts"; document.body.appendChild(box); }
    const t = document.createElement("div"); t.className = "toast " + kind; t.textContent = msg; box.appendChild(t);
    setTimeout(() => t.classList.add("out"), kind === "err" ? 6000 : 3200); setTimeout(() => t.remove(), kind === "err" ? 6600 : 3800);
  };

  // ---------- modales ----------
  let zModal = 100;
  const modals = [];
  U.fermerTout = () => { for (const md of modals.slice().reverse()) if (md._fermer) md._fermer(null); }; // changement d'entreprise : aucune fenêtre de la précédente ne reste ouverte
  // Pièce justificative : affichée dans l'application (l'ordinateur et le téléphone bloquent les fenêtres vides)
  U.voirPiece = async (v, nom) => {
    const pdf = /^data:application\/pdf/.test(v);
    // sur l'ordinateur, le PDF s'ouvre dans le lecteur de Windows (l'application n'a pas de lecteur PDF intégré)
    if (pdf && window.nexaNatif && window.nexaNatif.ouvrirPiece) { await window.nexaNatif.ouvrirPiece(nom, v); U.toast("Pièce ouverte dans votre lecteur PDF."); return; }
    const b = await (await fetch(v)).blob(), url = URL.createObjectURL(b);
    const ext = pdf ? ".pdf" : "." + ((b.type.split("/")[1] || "jpg").replace("jpeg", "jpg")), fic = /\.[a-z0-9]{2,4}$/i.test(nom || "") ? nom : (nom || "piece") + ext;
    const html = pdf ? `<iframe src="${url}" title="${U.esc(fic)}" style="border:0;width:100%;height:70vh;background:#f1f5f9"></iframe><p class="mut sm">Le PDF ne s'affiche pas ? Utilisez « Télécharger ».</p>`
      : `<div style="text-align:center;max-height:72vh;overflow:auto"><img src="${url}" alt="${U.esc(fic)}" style="max-width:100%"></div>`;
    try { await U.modal({ title: "Pièce justificative", sub: fic, w: 900, html, btns: [["Télécharger", "sec", "dl"], ["Fermer", "pri", "cancel"]], onAction: (a) => { if (a === "dl") { const l = document.createElement("a"); l.href = url; l.download = fic; document.body.appendChild(l); l.click(); l.remove(); return true; } } }); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 60000); }
  };
  U.modal = (o) => new Promise(resolve => {
    const previousFocus = document.activeElement;
    const fields = o.fields && o.fields.map(f => {
      if (f.add || f.t !== "compte" || !window.PAGES || typeof window.PAGES.compteForm !== "function") return f;
      return { ...f, add: { label: "Créer un compte", create: () => window.PAGES.compteForm(null, { keepParent: true }) } };
    });
    const ov = document.createElement("div"); ov.className = "ov"; ov.style.zIndex = ++zModal;
    const md = document.createElement("div"); md.className = "modal"; md.style.width = (o.w || 640) + "px"; md.style.zIndex = ++zModal;
    modals.push(md);
    md.innerHTML = `<div class="mh"><div><h2>${U.esc(o.title)}</h2>${o.sub ? `<p>${U.esc(o.sub)}</p>` : ""}</div><button class="x" data-x>✕</button></div>
      <div class="mb">${o.html || ""}${fields ? `<div class="fg">${fields.map(U.field).join("")}</div>` : ""}${o.after || ""}<div class="merr"></div></div>
      <div class="mf">${o.left || ""}<span class="grow"></span>${(o.btns || [["Annuler", "sec", "cancel"], [o.ok || "Enregistrer", "pri", "ok"]]).map(b => U.btn(b[0], b[1], b[2])).join("")}</div>`;
    document.body.appendChild(ov); document.body.appendChild(md);
    let dirty = false; md.addEventListener("input", () => dirty = true);
    if (o.onChange) { const ch = e => { const n = e.target && e.target.name; if (n) o.onChange(n, e.target.type === "checkbox" ? e.target.checked : e.target.value, md); }; md.addEventListener("input", ch); md.addEventListener("change", ch); setTimeout(() => o.onChange("", "", md), 0); }
    const close = v => {
      ov.remove(); md.remove(); document.removeEventListener("keydown", key);
      const i = modals.indexOf(md); if (i !== -1) modals.splice(i, 1);
      if (previousFocus && previousFocus.isConnected && previousFocus.focus) setTimeout(() => previousFocus.focus(), 0);
      resolve(v);
    };
    md._fermer = close;
    const err = md.querySelector(".merr");
    const isTop = () => modals[modals.length - 1] === md;
    const tryOk = async (act) => {
      const vals = U.formVals(md);
      if (fields) for (const f of fields) if (f.req && (vals[f.k] === "" || vals[f.k] == null) && f.t !== "chk") { err.textContent = "Champ obligatoire : " + f.l; const el = md.querySelector(`[name="${f.k}"]`); el && el.focus(); return; }
      if (o.onSave) { let r; try { r = await o.onSave(vals, act, md); } catch (e) { r = e.message; } if (typeof r === "string") { err.textContent = r; return; } if (r === false) return; close(r === true || r === undefined ? vals : r); }
      else close(vals);
    };
    const key = e => { if (e.key === "Escape" && isTop()) { e.preventDefault(); md.querySelector("[data-act=cancel],[data-x]").click(); } if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && isTop()) { e.preventDefault(); tryOk("ok"); } };
    document.addEventListener("keydown", key);
    md.addEventListener("click", async e => {
      const createButton = e.target.closest("[data-ref-create]");
      if (createButton) {
        const key = createButton.dataset.refCreate;
        const field = (fields || []).find(f => f.k === key);
        const add = field && field.add;
        if (!add || typeof add.create !== "function") return;
        err.textContent = "";
        try {
          const value = await add.create(U.formVals(md), md);
          if (value == null || value === "") return;
          const input = md.querySelector(`[name="${key}"]`);
          if (!input) return;
          if (add.options) input.innerHTML = U.optionsHtml(add.options(), input.value);
          input.value = String(add.value ? add.value(value) : value);
          input.dispatchEvent(new Event("change", { bubbles: true }));
          setTimeout(() => input.focus(), 0);
        } catch (ex) {
          err.textContent = ex.message || String(ex);
        }
        return;
      }
      if (o.onClick && e.target.closest("[data-rm]")) { o.onClick(e, md); return; }
      const b = e.target.closest("[data-act],[data-x]"); if (!b) return;
      const act = b.dataset.act || "cancel";
      if (act === "cancel" || b.hasAttribute("data-x")) { if (dirty && o.confirmClose !== false && o.fields && !(await U.confirm("Fermer sans enregistrer les modifications ?"))) return; close(null); return; }
      if (o.onAction && act !== "ok" && !act.startsWith("ok")) { await o.onAction(act, md, close); return; }
      tryOk(act);
    });
    if (o.onOpen) o.onOpen(md, close);
    // curseur dans le premier champ, sauf si la saisie a déjà commencé dans un autre champ de la fenêtre (frappe rapide, lecteur de codes-barres)
    setTimeout(() => { if (md.contains(document.activeElement) && document.activeElement.matches("input,select,textarea")) return; const f = md.querySelector(".mb input:not([readonly]):not([type=checkbox]),.mb select,.mb textarea"); f && f.focus(); }, 30);
  });
  U.confirm = (msg, okTxt = "Confirmer", danger = false) => U.modal({ title: "Confirmation", html: `<p class="cmsg">${U.esc(msg)}</p>`, w: 460, btns: [["Annuler", "sec", "cancel"], [okTxt, danger ? "dan solid" : "pri", "ok"]], confirmClose: false }).then(v => v !== null);
  U.alert = (title, html) => U.modal({ title, html, w: 560, btns: [["Fermer", "pri", "ok"]] });

  // ---------- champs ----------
  U.field = f => {
    const w = f.w || "half", v = f.v == null ? "" : f.v, n = `name="${f.k}"`, ro = f.ro ? "readonly" : "";
    let inner;
    if (f.t === "sel") inner = `<select ${n} ${f.ro ? "disabled" : ""}>${U.optionsHtml(f.o || [], v)}</select>`;
    else if (f.t === "date") inner = `<input type="date" ${n} value="${U.esc(v)}" ${ro}>`;
    else if (f.t === "num") inner = `<input type="text" inputmode="decimal" class="r" ${n} value="${U.esc(v)}" ${ro} placeholder="${U.esc(f.ph || "")}">`;
    else if (f.t === "area") inner = `<textarea ${n} rows="${f.rows || 3}" ${ro}>${U.esc(v)}</textarea>`;
    else if (f.t === "chk") inner = `<label class="chk"><input type="checkbox" ${n} ${v ? "checked" : ""}> ${U.esc(f.l)}</label>`;
    else if (f.t === "seg") inner = `<div class="seg">${f.o.map(o => `<label><input type="radio" ${n} value="${U.esc(o)}" ${o === v ? "checked" : ""}><span>${U.esc(o)}</span></label>`).join("")}</div>`;
    else if (f.t === "compte") inner = `<input type="text" ${n} value="${U.esc(v)}" list="dl-comptes" class="mono" autocomplete="off" ${ro} placeholder="${U.esc(f.ph || "N° ou intitulé")}">`;
    else if (f.t === "html") inner = f.html;
    else inner = `<input type="${f.t === "pwd" ? "password" : f.t === "email" ? "email" : "text"}" ${n} value="${U.esc(v)}" ${ro} placeholder="${U.esc(f.ph || "")}" ${f.list ? `list="${f.list}"` : ""} autocomplete="off">`;
    const heading = f.t === "chk" ? "" : f.add && !f.ro
      ? `<div class="fhead"><label>${U.esc(f.l)}${f.req ? ' <em>*</em>' : ""}</label><button type="button" class="ref-add" data-ref-create="${U.esc(f.k)}">+ ${U.esc(f.add.label || "Créer")}</button></div>`
      : `<label>${U.esc(f.l)}${f.req ? ' <em>*</em>' : ""}</label>`;
    return `<div class="f ${w}">${heading}${inner}${f.h ? `<small>${U.esc(f.h)}</small>` : ""}</div>`;
  };
  // { groupe: "…" } ouvre un groupe d'options (<optgroup>) jusqu'au suivant
  U.optionsHtml = (options, selected) => { let ouvert = false; const h = options.map(o => {
    if (o && typeof o === "object" && o.groupe) { const g = (ouvert ? "</optgroup>" : "") + `<optgroup label="${U.esc(o.groupe)}">`; ouvert = true; return g; }
    const value = typeof o === "object" ? o.v : o, label = typeof o === "object" ? o.t : o;
    return `<option value="${U.esc(value)}" ${String(value) === String(selected) ? "selected" : ""}>${U.esc(label)}</option>`;
  }).join(""); return h + (ouvert ? "</optgroup>" : ""); };
  U.formVals = root => {
    const o = {};
    root.querySelectorAll("input[name],select[name],textarea[name]").forEach(el => {
      if (el.type === "checkbox") o[el.name] = el.checked;
      else if (el.type === "radio") { if (el.checked) o[el.name] = el.value; else if (!(el.name in o)) o[el.name] = ""; }
      else o[el.name] = el.value.trim();
    });
    return o;
  };

  // ---------- tableau ----------
  // cfg: {cols:[{k,t,al,f(row)->html, s(row)->sortValue, w}], rows, key, sel, onSel, onOpen, multi, search, chips:[{t,f}], pageSize, foot(rowsFiltered)->[cells], empty}
  // petit menu sous un bouton : items [[libellé, action, "danger"?]], appel de choix(action) ; se ferme au clic ailleurs ou sur Échap
  U.menuDeroulant = (ancre, items, choix) => {
    document.querySelectorAll(".menu-dd").forEach(x => x.remove());
    const m = document.createElement("div"); m.className = "menu-dd"; m.setAttribute("role", "menu");
    m.innerHTML = items.map(([t, a, k]) => `<button type="button" role="menuitem" data-dd="${U.esc(a)}" class="${k === "danger" ? "danger" : ""}">${U.esc(t)}</button>`).join("");
    document.body.appendChild(m); const r = ancre.getBoundingClientRect(); const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + "px"; m.style.top = (r.bottom + h + 8 > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + "px";
    const fermer = () => { m.remove(); document.removeEventListener("mousedown", hors, true); document.removeEventListener("keydown", esc, true); };
    const hors = e => { if (!m.contains(e.target)) fermer(); }; const esc = e => { if (e.key === "Escape") fermer(); };
    setTimeout(() => { document.addEventListener("mousedown", hors, true); document.addEventListener("keydown", esc, true); }, 0);
    m.onclick = e => { const b = e.target.closest("[data-dd]"); if (!b) return; fermer(); choix(b.dataset.dd); };
    const premier = m.querySelector("button"); if (premier) premier.focus();
  };
  // texte de la recherche propre à chaque liste (3.29 : plus de recherche générale dans le bandeau)
  U.PH_RECH = { articles: "un article (nom, code, code-barres)", balance: "un compte de la balance", brouillons: "un brouillon", ecritures: "une écriture (pièce, compte, libellé)", tiers: "un client ou un fournisseur", reglements: "un règlement",
    plan_comptable: "un compte (numéro ou intitulé)", immobilisations: "une immobilisation", employes: "un employé", bulletins: "un bulletin de paie", projets: "un projet", journaux: "un journal", corbeille: "dans la corbeille", grand_livre_: "une écriture du grand livre",
    patients: "un patient", eleves: "un élève", membres: "un membre", mouvements: "un mouvement de stock", inventaires: "un inventaire", operations_mensuelles: "une opération mensuelle", echeances: "une échéance", missions: "une mission", prestations: "une prestation",
    utilisateurs: "un utilisateur", taxes: "une taxe", lignes: "une ligne", paiements: "un paiement", depenses_projets: "une dépense", dons: "un don", "ventes à normaliser": "une vente", caisse: "une opération de caisse", "valorisation du stock": "un article" };
  U.phRecherche = cfg => { if (cfg.searchPh) return cfg.searchPh; const t = String(cfg.titre || "").trim(); const x = U.PH_RECH[t]; return "Rechercher " + (x || (t ? "dans : " + t.replace(/_/g, " ").trim() : "dans la liste")) + "…"; };
  U.table = (host, cfg) => {
    const st = { q: cfg.q || "", chip: cfg.chip || 0, sort: cfg.sort ?? null, dir: cfg.dir || 1, page: 1, size: cfg.pageSize || 50, sel: new Set(cfg.sel ? [cfg.sel] : []) };
    const get = (r, c) => c.s ? c.s(r) : (c.k ? r[c.k] : "");
    const filtered = () => {
      let rows = cfg.rows;
      if (cfg.chips && cfg.chips[st.chip] && cfg.chips[st.chip].f) rows = rows.filter(cfg.chips[st.chip].f);
      if (st.q) { const q = st.q.toLowerCase(); rows = rows.filter(r => cfg.cols.some(c => String(get(r, c) ?? "").toLowerCase().includes(q) || (c.f && String(c.f(r)).replace(/<[^>]+>/g, "").toLowerCase().includes(q)))); }
      if (st.sort != null) { const c = cfg.cols[st.sort]; rows = rows.slice().sort((a, b) => { const x = get(a, c), y = get(b, c); return (typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""), "fr", { numeric: true })) * st.dir; }); }
      return rows;
    };
    const render = () => {
      const rows = filtered(); const pages = Math.max(1, Math.ceil(rows.length / st.size)); if (st.page > pages) st.page = pages;
      const slice = rows.slice((st.page - 1) * st.size, st.page * st.size);
      const A = c => c.al === "r" ? "r" : c.al === "c" ? "c" : "";
      let h = "";
      if (cfg.search !== false || cfg.chips) h += `<div class="tbar">${cfg.chips ? `<div class="chips">${cfg.chips.map((c, i) => `<button class="${i === st.chip ? "on" : ""}" data-chip="${i}">${U.esc(c.t)}</button>`).join("")}</div>` : ""}<span class="grow"></span>${cfg.search !== false ? `<input class="fsearch" type="search" placeholder="${U.esc(U.phRecherche(cfg))}" aria-label="${U.esc(U.phRecherche(cfg))}" value="${U.esc(st.q)}" data-q>` : ""}${U.btn("⭳ Excel (CSV)", "ghost", "", "data-csv")}</div>`;
      h += `<div class="card tcard"><div class="tscroll"><table class="t"><thead>${cfg.groupes ? `<tr class="grph">${cfg.multi ? "<th></th>" : ""}${cfg.groupes.map(g => `<th colspan="${g.n}" class="c ${g.t ? "gr" : ""}">${U.esc(g.t || "")}</th>`).join("")}</tr>` : ""}<tr>${cfg.multi ? `<th class="ck"><input type="checkbox" data-all></th>` : ""}${cfg.cols.map((c, i) => `<th class="${A(c)}" data-sort="${i}" ${c.w ? `style="width:${c.w}"` : ""}>${U.esc(c.t)}${st.sort === i ? (st.dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}${cfg.menu ? `<th class="mnu"></th>` : ""}</tr></thead><tbody>`;
      if (!slice.length) h += `<tr><td class="empty" colspan="${cfg.cols.length + (cfg.multi ? 1 : 0) + (cfg.menu ? 1 : 0)}">${U.esc(cfg.empty || "Aucune donnée.")}</td></tr>`;
      for (const r of slice) { const id = r[cfg.key || "id"]; h += `<tr data-id="${U.esc(id)}" class="${st.sel.has(String(id)) ? "sel" : ""} ${r._cls || ""}">${cfg.multi ? `<td class="ck"><input type="checkbox" ${st.sel.has(String(id)) ? "checked" : ""} data-ck></td>` : ""}${cfg.cols.map(c => `<td class="${A(c)} ${c.mono ? "mono" : ""}">${c.f ? c.f(r) : U.esc(get(r, c) ?? "")}</td>`).join("")}${cfg.menu ? `<td class="mnu"><button type="button" class="kebab" data-mnu title="Actions" aria-label="Actions">⋯</button></td>` : ""}</tr>`; }
      if (cfg.foot && rows.length) h += `<tr class="tot">${cfg.multi ? "<td></td>" : ""}${cfg.foot(rows).map((x, i) => `<td class="${A(cfg.cols[i] || {})}">${x}</td>`).join("")}</tr>`;
      h += `</tbody></table></div>`;
      h += `<div class="pager"><span>${rows.length} ligne(s)${cfg.note ? " · " + cfg.note : ""}</span><span class="grow"></span>${pages > 1 ? `<button class="pg" data-pg="${st.page - 1}" ${st.page <= 1 ? "disabled" : ""}>‹</button><span class="pgi">Page ${st.page} / ${pages}</span><button class="pg" data-pg="${st.page + 1}" ${st.page >= pages ? "disabled" : ""}>›</button>` : ""}<select data-size>${[50, 100, 200, 500].map(n => `<option ${n === st.size ? "selected" : ""}>${n}</option>`).join("")}</select><span>/ page</span></div></div>`;
      host.innerHTML = h;
      const q = host.querySelector("[data-q]"); if (q && cfg._focusQ) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    };
    host.onclick = e => {
      const t = e.target;
      if (t.closest("[data-chip]")) { st.chip = +t.closest("[data-chip]").dataset.chip; st.page = 1; render(); return; }
      if (t.closest("th[data-sort]")) { const i = +t.closest("th").dataset.sort; if (st.sort === i) st.dir = -st.dir; else { st.sort = i; st.dir = 1; } render(); return; }
      if (t.closest("[data-pg]")) { st.page = +t.closest("[data-pg]").dataset.pg; render(); return; }
      if (t.closest("[data-csv]")) { U.csv(cfg.titre || "export", [cfg.csvEntete || cfg.cols.map(c => c.t), ...filtered().map(r => cfg.cols.map(c => c.csv ? c.csv(r) : c.f ? String(c.f(r)).replace(/<[^>]+>/g, "") : get(r, c)))]); return; }
      if (t.matches("[data-all]")) { const rows = filtered(); st.sel = t.checked ? new Set(rows.map(r => String(r[cfg.key || "id"]))) : new Set(); render(); cfg.onSel && cfg.onSel([...st.sel]); return; }
      const tr = t.closest("tr[data-id]"); if (!tr) return;
      const id = tr.dataset.id;
      if (cfg.menu && t.closest("[data-mnu]")) { const r = cfg.rows.find(x => String(x[cfg.key || "id"]) === id); const items = (cfg.menu(r) || []).filter(Boolean); if (items.length) U.menuDeroulant(t.closest("[data-mnu]"), items, a => cfg.onMenu && cfg.onMenu(a, id)); return; }
      if (cfg.multi && (t.matches("[data-ck]") || e.ctrlKey || e.metaKey)) { st.sel.has(id) ? st.sel.delete(id) : st.sel.add(id); }
      else st.sel = new Set([id]);
      U.$$("tr[data-id]", host).forEach(x => { x.classList.toggle("sel", st.sel.has(x.dataset.id)); const c = x.querySelector("[data-ck]"); if (c) c.checked = st.sel.has(x.dataset.id); });
      cfg.onSel && cfg.onSel([...st.sel]);
    };
    host.ondblclick = e => { const tr = e.target.closest("tr[data-id]"); if (tr && cfg.onOpen) cfg.onOpen(tr.dataset.id); };
    host.oninput = e => { if (e.target.matches("[data-q]")) { st.q = e.target.value; st.page = 1; cfg._focusQ = true; render(); cfg._focusQ = false; } };
    host.onchange = e => { if (e.target.matches("[data-size]")) { st.size = +e.target.value; st.page = 1; render(); } };
    render();
    return { sel: () => [...st.sel], one: () => [...st.sel][0], render, set rows(r) { cfg.rows = r; render(); }, st };
  };

  // ---------- exports ----------
  U.enregistrerBlob = (blob, name) => window.NATIF ? NATIF.enregistrer(blob, name).catch(e => U.toast(e.message || String(e), "err")) : (() => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); })();
  U.download = (name, content, type = "text/plain") => U.enregistrerBlob(content instanceof Blob ? content : new Blob([content], { type }), name);
  U.csv = (name, rows) => { if (U._capture && U._capture.csv) return U._capture.csv(name, rows); const s = rows.map(r => r.map(v => { v = v == null ? "" : String(v).replace(/ /g, " "); if (/^[=@\t\r]/.test(v) || /^[+-](?![\d\s.,]*$)/.test(v)) v = "'" + v; /* un libellé commençant par = ou @ serait exécuté comme une formule par Excel */ return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(";")).join("\r\n"); U.download(name.replace(/[^\w\-]+/g, "_") + ".csv", "﻿" + s, "text/csv;charset=utf-8"); };
  U.lireFichierBin = (accept) => new Promise(res => { const i = document.createElement("input"); i.type = "file"; i.accept = accept || ""; i.onchange = () => { const f = i.files[0]; if (!f) return res(null); const r = new FileReader(); r.onload = () => res({ nom: f.name, buf: r.result }); r.readAsArrayBuffer(f); }; i.click(); });
  U.lireFichier = (accept) => new Promise(res => { const i = document.createElement("input"); i.type = "file"; i.accept = accept || ""; i.onchange = () => { const f = i.files[0]; if (!f) return res(null); const r = new FileReader(); r.onload = () => res({ nom: f.name, texte: r.result }); r.readAsText(f, "utf-8"); }; i.click(); });

  // ---------- impression / PDF ----------
  U.imprimer = (titre, corps, opt = {}) => {
    if (U._capture && U._capture.print) return U._capture.print(titre, corps, opt); // page Éditions : l'état est repris, pas imprimé
    if (U._pdf && Date.now() - U._pdf < 180000) { U._pdf = 0; return U.enregistrerPdf(titre, corps, opt); } // « Enregistrer en PDF »
    if (window.APP && APP.controle && APP.controle()) corps = `<p style="border:2px solid #b45309;color:#b45309;padding:6px 10px;font-weight:700;text-align:center">${U.esc(APP.libelleControle())} · document sans valeur</p>` + corps;
    const d = STORE.cur || {}; const essai = window.LICENCE && !LICENCE.estActive();
    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${U.esc(titre)}</title><style>
      @page{size:A4 ${opt.paysage ? "landscape" : "portrait"};margin:14mm}${[400, 600, 700].map(w => `@font-face{font-family:"IBM Plex Sans";src:url("${new URL("fonts/ibm-plex-sans-" + w + ".woff2", location.href).href}") format("woff2");font-weight:${w}}`).join("")}body{font-family:"IBM Plex Sans","Segoe UI",Arial,sans-serif;font-size:11px;color:#111;font-variant-numeric:tabular-nums}h1{font-size:18px;margin:0}h2{font-size:14px;margin:14px 0 6px}
      .hd{display:flex;justify-content:space-between;border-bottom:2px solid #0f6f74;padding-bottom:8px;margin-bottom:12px}.hd small{color:#555;display:block}
      table{width:100%;border-collapse:collapse;margin-top:6px}th{background:#e7eff1;text-align:left;padding:5px 6px;border-bottom:1px solid #9fb3b8;font-size:10px;text-transform:uppercase}td{padding:4px 6px;border-bottom:1px solid #ddd}.r{text-align:right}.c{text-align:center}
      tr.tot td,tr.bold td{font-weight:700;background:#f5f7fa}.mut{color:#666}.box{border:1px solid #ccc;padding:8px;border-radius:4px}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:16px}
      .wm{position:fixed;top:40%;left:10%;font-size:110px;color:rgba(220,38,38,.12);transform:rotate(-30deg);font-weight:800}.ft{margin-top:24px;color:#666;font-size:9px;border-top:1px solid #ddd;padding-top:6px}
      </style></head><body>${essai ? '<div class="wm">ESSAI</div>' : ""}<div class="hd"><div><h1>${U.esc(d.nom || "")}</h1><small>${U.esc([d.adresse, d.tel, d.email].filter(Boolean).join(" · "))}</small><small>${d.ifu ? U.esc(paysInfo(d.pays)[5] + " : " + d.ifu) : ""} ${d.rccm ? " · RCCM : " + U.esc(d.rccm) : ""}</small></div><div style="text-align:right"><h1>${U.esc(titre)}</h1><small>${U.esc(opt.sous || "")}</small><small>Édité le ${E.fdate(E.today())}</small></div></div>${corps}<div class="ft">Document produit par NexaCompta</div></body></html>`;
    if (opt.apercu) return opt.apercu(html);
    if (window.NATIF && NATIF.estNatif()) { U.enregistrerBlob(new Blob([html], { type: "text/html" }), titre.replace(/[^\w\u00C0-\u017F -]+/g, "_") + ".html"); return; }
    const f = document.createElement("iframe"); f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
    setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 250);
  };
  // ---------- 3.30 : enregistrer en vrai fichier PDF (le même contenu que l'impression) ----------
  U.enregistrerPdf = (titre, corps, opt = {}) => {
    if (window.APP && APP.controle && APP.controle()) corps = `<p><b>${U.esc(APP.libelleControle())} · document sans valeur</b></p>` + corps;
    const d = STORE.cur || {}; const essai = window.LICENCE && !LICENCE.estActive();
    const blob = PDF.depuisHtml(titre, corps, { paysage: !!opt.paysage, sous: opt.sous || "", societe: d.nom || "", filigrane: essai ? "ESSAI" : "",
      societeLignes: [[d.adresse, d.tel, d.email].filter(Boolean).join(" · "), d.ifu ? (d.idLabel || "IFU") + " " + d.ifu : "", "Édité le " + new Date().toLocaleDateString("fr-FR") + " · NexaCompta"],
      pied: (d.nom ? d.nom + " · " : "") + titre });
    U.enregistrerBlob(blob, (titre + (opt.sous ? " " + opt.sous : "")).replace(/[^\w\u00C0-\u017F -]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 90) + ".pdf");
    U.toast("PDF enregistré : " + titre); return blob;
  };
  // clic sur « Enregistrer en PDF » : le bouton d'impression voisin est déclenché en mode PDF (même contenu, mêmes choix de période)
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-pdf]");
    if (b) { e.preventDefault(); e.stopPropagation(); const box = b.parentElement; const cible = box && [...box.querySelectorAll(`[data-act="${CSS.escape(b.dataset.pdf)}"]`)].find(x => !x.dataset.pdf);
      if (!cible) return; U._pdf = Date.now(); cible.click(); return; }
    // un vrai clic sur un bouton « Imprimer… » remet l'impression normale
    if (e.isTrusted && e.target.closest && /^Imprimer/.test((e.target.closest("button") || {}).textContent || "")) U._pdf = 0;
  }, true);
  // aperçu plein écran d'un document (le même rendu que l'impression), avec précédent / suivant : pour consulter ou faire des captures
  // ids : documents dans l'ordre de la liste ; rendre(id) → { titre, html } ; actions : [[libellé, fn(id)]]
  U.apercu = (ids, i, rendre, actions = []) => {
    document.querySelector(".apercu-fond")?.remove();
    const fond = document.createElement("div"); fond.className = "apercu-fond"; document.body.appendChild(fond);
    const fermer = () => { fond.remove(); document.removeEventListener("keydown", cle, true); };
    const cle = e => { if (e.key === "Escape") { e.preventDefault(); fermer(); } else if (e.key === "ArrowLeft") { e.preventDefault(); aller(i - 1); } else if (e.key === "ArrowRight") { e.preventDefault(); aller(i + 1); } };
    document.addEventListener("keydown", cle, true);
    const aller = j => { if (j < 0 || j >= ids.length) return; i = j; const r = rendre(ids[i]); if (!r) return;
      fond.innerHTML = `<div class="apercu-barre"><b>${U.esc(r.titre)}</b><span class="mut">${i + 1} / ${ids.length}</span><span style="flex:1"></span>
        <button class="b sec" data-ap="prec" ${i ? "" : "disabled"}>◀ Précédent</button><button class="b sec" data-ap="suiv" ${i < ids.length - 1 ? "" : "disabled"}>Suivant ▶</button>
        ${actions.map((a, k) => `<button class="b sec" data-ap="${k}">${U.esc(a[0])}</button>`).join("")}<button class="b pri" data-ap="fermer">Fermer ✕</button></div>
        <div class="apercu-page"><iframe title="${U.esc(r.titre)}"></iframe></div>`;
      const fr = fond.querySelector("iframe");
      const ajuster = () => { try { fr.style.height = Math.max(1100, fr.contentDocument.documentElement.scrollHeight + 30) + "px"; } catch (e) {} };
      fr.onload = () => { ajuster(); setTimeout(ajuster, 150); }; fr.srcdoc = r.html; fond.querySelector(".apercu-page").scrollTop = 0; };
    fond.onclick = e => { const b = e.target.closest("[data-ap]"); if (!b) { if (e.target === fond) fermer(); return; } const a = b.dataset.ap;
      if (a === "fermer") return fermer(); if (a === "prec") return aller(i - 1); if (a === "suiv") return aller(i + 1);
      const act = actions[+a]; if (act) Promise.resolve().then(() => act[1](ids[i])).catch(x => U.toast(x.message, "err")); };
    aller(Math.max(0, i));
  };
  const paysInfo = c => (window.SEED.pays.find(p => p[0] === c) || ["", "", "", "", "", "NIF"]);
  U.paysInfo = paysInfo;

  // ---------- graphique ----------
  // histogramme à deux séries : graduations rondes, montants négatifs (avoirs, corrections) dessinés sous la ligne de zéro
  U.bars = (lab, a, b, h = 220) => {
    const haut = Math.max(0, ...a, ...b), bas = Math.min(0, ...a, ...b); const brut = (haut - bas || 1000) / 4, p10 = Math.pow(10, Math.floor(Math.log10(brut))); const pas = [1, 2, 2.5, 5, 10].map(x => x * p10).find(x => x >= brut - 1e-9);
    const y1 = Math.max(pas, Math.ceil(haut / pas - 1e-9) * pas), y0 = Math.floor(bas / pas + 1e-9) * pas, W = 640, bw = W / lab.length; const Y = v => 10 + (h - 10) * (y1 - v) / (y1 - y0);
    const court = v => { const x = Math.abs(v); return x >= 1e9 ? E.fmt(v / 1e9, x % 1e9 ? 1 : 0) + " Md" : x >= 1e6 ? E.fmt(v / 1e6, x % 1e6 ? 1 : 0) + " M" : x >= 1e3 ? E.fmt(v / 1e3, x % 1e3 ? 1 : 0) + " k" : E.fmt(v, 0); };
    let s = `<svg viewBox="0 0 ${W + 50} ${h + 30}" width="100%" height="${h + 30}" role="img" aria-label="Produits et charges par mois">`;
    for (let v = y0; v <= y1 + pas / 2; v += pas) { const z = Math.abs(v) < pas / 1e6; s += `<line x1="50" x2="${W + 50}" y1="${Y(v)}" y2="${Y(v)}" stroke="${z ? "#cbd5e1" : "#eef1f5"}"/><text x="44" y="${Y(v) + 4}" text-anchor="end" font-size="10" fill="#94a3b8">${court(z ? 0 : v)}</text>`; }
    const barre = (x, w, v, c, t) => { const y = Y(Math.max(0, v)), H = Math.abs(Y(v) - Y(0)); return H < 0.05 ? "" : `<rect x="${x}" y="${y}" width="${w}" height="${Math.max(1.5, H)}" rx="${Math.min(3, H / 2)}" fill="${c}"><title>${t} : ${E.fmt(v)}</title></rect>`; };
    lab.forEach((l, i) => { const x = 50 + i * bw + bw * 0.16, w = bw * 0.32; s += barre(x, w, a[i], "#0f8f8a", l + " produits") + barre(x + w + 3, w, b[i], "#f59e0b", l + " charges") + `<text x="${x + w}" y="${h + 18}" text-anchor="middle" font-size="11" fill="#64748b">${l}</text>`; });
    return s + "</svg>";
  };

  // solde comptable : jamais de signe, toujours « débiteur » ou « créditeur »
  U.dc = x => Math.abs(x) < 0.005 ? "0" : U.m(Math.abs(x)) + (x > 0 ? " D" : " C");
  // ---------- liste des comptes (autocomplétion) ----------
  U.majDatalists = () => {
    const d = STORE.cur; if (!d) return;
    let dl = U.$("#dl-comptes"); if (!dl) { dl = document.createElement("datalist"); dl.id = "dl-comptes"; document.body.appendChild(dl); }
    dl.innerHTML = Object.values(d.plan).filter(p => !p._del && p.actif !== false && p.id.length >= 3).map(p => `<option value="${U.esc(p.id)}">${U.esc(p.lib)}</option>`).join("");
    let dt = U.$("#dl-tiers"); if (!dt) { dt = document.createElement("datalist"); dt.id = "dl-tiers"; document.body.appendChild(dt); }
    dt.innerHTML = STORE.vals("tiers").map(t => `<option value="${U.esc(t.id)}">${U.esc(t.nom)}</option>`).join("");
    let ds = U.$("#dl-sections"); if (!ds) { ds = document.createElement("datalist"); ds.id = "dl-sections"; document.body.appendChild(ds); }
    ds.innerHTML = (ENGINE.sections ? ENGINE.sections(d) : []).map(s => `<option value="${U.esc(s.id)}">${U.esc(s.lib)}</option>`).join("");
    let db = U.$("#dl-bailleurs"); if (!db) { db = document.createElement("datalist"); db.id = "dl-bailleurs"; document.body.appendChild(db); }
    db.innerHTML = (window.BAILLEURS ? BAILLEURS.liste : []).map(b => `<option value="${U.esc(b.nom)}">${U.esc(b.sigle + " · " + (BAILLEURS.MODELES[b.modele] || ""))}</option>`).join("");
    let dp = U.$("#dl-projets"); if (!dp) { dp = document.createElement("datalist"); dp.id = "dl-projets"; document.body.appendChild(dp); }
    dp.innerHTML = ENGINE.projets(d).map(p => `<option value="${U.esc(p.id)}">${U.esc(p.nom)} · ligne selon le compte</option>` + (p.lignes || []).map(l => `<option value="${U.esc(p.id + "/" + l.code)}">${U.esc(p.nom + " · " + l.lib)}</option>`).join("")).join("");
  };
  window.UI = U;
})();

/* NexaCompta — écran « Déclarations fiscales » : calendrier de l'exercice, TVA, AIB, ITS / ORTB / VPS, CNSS,
   liquidation comptable, dépôt, paiement, impressions et état annuel des salaires */
(function () {
  const E = window.ENGINE, S = window.STORE, U = window.UI, A = window.APP, P = window.PAGES, F = window.FISCAL;
  const d = () => S.cur;
  const st = P._dec || (P._dec = { mois: "", onglet: "TVA" });
  let TYPES = [["TVA", "TVA"], ["AIB", "AIB"], ["SAL", "ITS · ORTB · VPS"], ["CNSS", "CNSS"]];
  const majTypes = D => { const L = F.libelles(D); TYPES = [["TVA", L.TVA], ...(L.AIB ? [["AIB", L.AIB]] : []), ["SAL", L.SAL], ["CNSS", L.CNSS]]; return L; };
  const recDe = (D, type, m) => { const r = (D.declarations || {})[type + "-" + m]; return r && !r._del ? r : null; };
  const pieceOk = (D, id) => id && D.pieces[id] && !D.pieces[id]._del;
  // calendrier : mois de l'exercice, précédés des trois derniers mois de l'exercice clos qui ne sont pas encore payés
  // (la TVA, l'AIB et les salaires de décembre se déclarent et se paient en janvier du nouvel exercice)
  const moisCal = D => { const ms = F.moisExercice(D); if (S.consultation || !(D.exercicesClos || []).length) return ms;
    let m = ms[0]; const prec = []; for (let i = 0; i < 3; i++) { let [y, mm] = m.split("-").map(Number); mm--; if (mm < 1) { mm = 12; y--; } m = y + "-" + String(mm).padStart(2, "0"); prec.unshift(m); }
    return [...prec.filter(x => TYPES.some(([t]) => { const r = recDe(D, t, x); return !(r && pieceOk(D, r.paiement)) && actif(t, calc(D, t, x)); })), ...ms]; };
  const moisDefaut = D => { const ms = moisCal(D); const auj = E.today().slice(0, 7); const prec = ms.filter(m => m < auj); return prec.length ? prec[prec.length - 1] : ms[0]; };
  const calc = (D, type, m) => type === "TVA" ? F.tva(D, m, { creditAnterieur: (recDe(D, "TVA", m) || {}).creditAntForce, retenue: (recDe(D, "TVA", m) || {}).retenue }) : type === "AIB" ? F.aib(D, m) : F.salaires(D, m);
  const montantDu = (type, c) => type === "TVA" ? c.aPayer : type === "AIB" ? c.aPayer : type === "SAL" ? c.dgi : c.cnss;
  const actif = (type, c) => type === "TVA" ? (c.caTaxable + c.caExo + c.collectee + c.deductible) !== 0 : type === "AIB" ? (c.percu + c.supporte) !== 0 : c.effectif > 0;
  const statut = (D, type, m) => {
    const r = recDe(D, type, m); const ech = F.echeance(D, type === "SAL" ? "ITS" : type, m);
    if (r && pieceOk(D, r.paiement)) return ["Payée", "sg", ech];
    if (r && r.depot) return ["Déposée", "sb", ech];
    if (E.today() < F.finMois(m)) return ["En cours", "", ech];
    if (!actif(type, calc(D, type, m))) return ["Néant", "sn", ech];
    if (E.today() > ech) return ["En retard", "sr", ech];
    return ["À déposer", "so", ech];
  };

  P.dec = { render(host) {
    const D = d(); const LIB = majTypes(D); const ms = moisCal(D); const PR = F.profil(D);
    if (!TYPES.some(t => t[0] === st.onglet)) st.onglet = "TVA";
    if (!st.mois || !ms.includes(st.mois)) st.mois = moisDefaut(D);
    const m = st.mois, type = st.onglet; const c = calc(D, type, m); const r = recDe(D, type, m); const [stt, cl, ech] = statut(D, type, m);
    const cal = `<div class="card tcard"><table class="t deccal"><thead><tr><th>Déclaration</th>${ms.map(x => `<th class="c${x === m ? " on" : ""}" data-m="${x}" style="cursor:pointer">${F.libMois(x).slice(0, 4).replace(/\.$/, "")}<br><small>${x.slice(0, 4)}</small></th>`).join("")}</tr></thead><tbody>
      ${TYPES.map(([t, lib]) => `<tr><td><b>${lib}</b></td>${ms.map(x => { const [s, k] = statut(D, t, x); return `<td class="c" data-m="${x}" data-t="${t}" title="${lib} ${F.libMois(x)} : ${s}" style="cursor:pointer"><span class="dot ${k}${x === m && t === type ? " sel" : ""}"></span></td>`; }).join("")}</tr>`).join("")}</tbody></table>
      <div class="declg"><span><span class="dot sg"></span> Payée</span><span><span class="dot sb"></span> Déposée</span><span><span class="dot so"></span> À déposer</span><span><span class="dot sr"></span> En retard</span><span><span class="dot sn"></span> Néant (aucune opération)</span><span><span class="dot"></span> En cours</span></div></div>`;
    const tabs = `<div class="tabs">${TYPES.map(([t, l]) => `<button data-tab="${t}" class="${t === type ? "on" : ""}">${l}</button>`).join("")}</div>`;
    const actions = [U.btn("Imprimer la déclaration", "sec", "print"), U.btn("Exporter (CSV)", "sec", "csv")];
    if (type === "TVA") actions.unshift(U.btn(r && pieceOk(D, r.liquidation) ? "Liquidation comptabilisée ✓" : "Comptabiliser la liquidation", r && pieceOk(D, r.liquidation) ? "ghost" : "pri", "liq"));
    if (type === "SAL" && c.patronales.length) actions.unshift(U.btn(r && pieceOk(D, r.liquidation) ? "Taxes patronales comptabilisées ✓" : "Comptabiliser " + c.patronales.map(x => x.code).join(" + "), r && pieceOk(D, r.liquidation) ? "ghost" : "pri", "liq"));
    actions.push(U.btn(r && r.depot ? "Dépôt du " + U.d(r.depot.date) : "Marquer comme déposée", "sec", "depot"));
    actions.push(U.btn(r && pieceOk(D, r.paiement) ? "Paiement enregistré ✓" : "Enregistrer le paiement", "sec", "paie"));
    if (type === "SAL" || type === "CNSS") actions.push(U.btn("État annuel des salaires", "ghost", "annuel"));
    host.innerHTML = A.entete("Déclarations fiscales et sociales", (PR ? U.esc(PR.nom) + " · " + U.esc(PR.maj) : "Pays non paramétré") + " · montants calculés depuis la comptabilité et la paie", "") + cal +
      `<div class="card form decbar"><div class="tbar2"><button class="b ghost sm" data-nav="-1">‹</button><b style="min-width:140px;text-align:center;text-transform:capitalize">${F.libMois(m)}</b><button class="b ghost sm" data-nav="1">›</button>
        <span class="grow"></span><span class="decst ${cl}">${stt}</span><span class="mut sm">Échéance : <b>${U.d(ech)}</b></span></div></div>` + (stt === "En retard" ? (() => { const pn = F.penalites(D, type, m, montantDu(type, c), { depot: r && r.depot ? r.depot.date : E.today(), paiement: E.today() }); return pn.total > 0 ? `<div class="banner warn">En retard : pénalités estimées à ce jour <b>${U.m(pn.total)}</b> (${U.esc(pn.detail.join(" · "))}). Déposez et payez au plus tôt ; le montant exact est proposé à l'enregistrement du paiement.</div>` : ""; })() : "") + tabs +
      `<div class="actions" style="margin:10px 0">${actions.join("")}</div><div id="decv"></div>`;
    // obligations de l'année tirées du CGI (js/regles_cgi.js) : échéances mensuelles, trimestrielles et annuelles, avec le texte
    if (window.REGLES) { const ob = REGLES.echeances(D).filter(o => !o.pour || (() => { try { return o.pour(D); } catch (x) { return true; } })()); const grp = { mensuelle: "Chaque mois", trimestrielle: "Chaque trimestre", annuelle: "Chaque année", "à l'acte": "À chaque acte" };
      if (ob.length) host.insertAdjacentHTML("beforeend", `<div class="card"><h3>Obligations fiscales de l'année (${U.esc(D.pays === "BJ" ? "CGI du Bénin 2026" : "textes de référence")})</h3>${Object.entries(grp).map(([k, l]) => { const L = ob.filter(o => (o.periodicite || "annuelle") === k); return L.length ? `<div class="ch2">${l}</div><ul class="scan-ctl">${L.map(o => `<li class="ok"><span>§</span><b>${U.esc(o.quand)}</b>&nbsp;: ${U.esc(o.objet)} ${window.TEXTES ? `<a class="sm" href="${TEXTES.lien(o.textes[0] ? (TEXTES.extrait(o.textes[0]) || {}).r || o.titre : o.titre)}">texte</a>` : ""}</li>`).join("")}</ul>` : ""; }).join("")}</div>`); }
    const v = host.querySelector("#decv");
    if (type === "TVA") v.innerHTML = vueTVA(D, c, r);
    if (type === "AIB") v.innerHTML = vueAIB(D, c);
    if (type === "SAL") v.innerHTML = vueSAL(D, c, "SAL", LIB, PR);
    if (type === "CNSS") v.innerHTML = vueSAL(D, c, "CNSS", LIB, PR);
    host.onclick = e => A.action(async () => {
      const cm = e.target.closest("[data-m]"); if (cm) { st.mois = cm.dataset.m; if (cm.dataset.t) st.onglet = cm.dataset.t; A.route(); return; }
      const nv = e.target.closest("[data-nav]"); if (nv) { const i = ms.indexOf(m) + +nv.dataset.nav; if (ms[i]) { st.mois = ms[i]; A.route(); } return; }
      const tb = e.target.closest("[data-tab]"); if (tb) { st.onglet = tb.dataset.tab; A.route(); return; }
      const a = e.target.closest("[data-act]")?.dataset.act; if (!a) return;
      if (a === "liq") return liquider(D, type, m, c, r);
      if (a === "depot") return deposer(D, type, m, c, r);
      if (a === "paie") return payer(D, type, m, c, r);
      if (a === "print") return imprimer(D, type, m, c);
      if (a === "csv") return exporter(D, type, m, c);
      if (a === "annuel") return annuel(D);
      if (a === "tvaopt") return optionsTVA(D, m, c, r);
    });
  } };

  const ligne = (l, v, b) => `<tr${b ? ' class="tot"' : ""}><td>${l}</td><td class="r">${U.m(v)}</td></tr>`;
  const vueTVA = (D, c, r) => `<div class="g2e"><div class="card form"><div class="ch">Chiffre d'affaires du mois (HT)</div><table class="t"><tbody>
      ${c.parTaux.map(x => `<tr><td>Opérations taxables à ${E.fmt(x.taux, 1)} %</td><td class="r">${U.m(x.base)}</td></tr>`).join("") || ligne("Opérations taxables", 0)}
      ${ligne("Opérations exonérées ou non imposables", c.caExo)}${ligne("Total chiffre d'affaires HT", c.caTaxable + c.caExo, 1)}</tbody></table>
      <p class="mut sm">Une vente est taxable quand sa pièce porte de la TVA collectée (${F.cptTVA(D).lColl}).</p></div>
    <div class="card form"><div class="ch">Liquidation</div><table class="t"><tbody>
      ${ligne("TVA collectée", c.collectee)}${ligne("TVA déductible sur immobilisations (" + F.cptTVA(D).lImmo + ")", c.dedImmo)}${ligne("TVA déductible sur biens et services", c.dedBS)}
      ${ligne("Crédit de TVA du mois précédent (" + F.cptTVA(D).credit + ")", c.creditAnt)}${c.retenue ? ligne("TVA retenue à la source par les clients", c.retenue) : ""}
      ${c.aPayer ? ligne("<b>TVA à payer</b>", c.aPayer, 1) : ligne("<b>Crédit de TVA à reporter</b>", c.creditReporter, 1)}</tbody></table>
      <div class="btl">${U.btn("Crédit antérieur / retenue à la source…", "ghost sm", "tvaopt")}</div>
      ${r && pieceOk(D, r.liquidation) ? `<p class="mut sm">Écriture de liquidation : <b>${U.esc(D.pieces[r.liquidation].num)}</b> du ${U.d(D.pieces[r.liquidation].date)}.</p>` : ""}</div></div>`;
  const vueAIB = (D, c) => `<div class="g2e"><div class="card form"><div class="ch">AIB perçu (facturé aux clients, retenu sur les prestataires)</div><table class="t"><thead><tr><th>Tiers</th><th class="r">Base HT</th><th class="r">AIB</th></tr></thead><tbody>
      ${c.detail.map(x => `<tr><td>${U.esc(((D.tiers[x.tiers] || {}).nom) || x.tiers || "—")} <small class="mut">· ${U.esc(x.nature || "")}</small><br><small class="mut">${U.esc(x.pieces.join(", "))}</small></td><td class="r">${U.m(x.base)}</td><td class="r">${U.m(x.aib)}</td></tr>`).join("") || `<tr><td colspan="3" class="mut c">Aucun AIB perçu ce mois.</td></tr>`}
      <tr class="tot"><td>Total perçu</td><td></td><td class="r">${U.m(c.percu)}</td></tr></tbody></table><p class="mut sm">Compte ${U.esc(c.comptePercu)} · 1 % achats de biens, 3 % prestations de services, 1 % travaux, 5 % sans IFU (CGI 2026).</p></div>
    <div class="card form"><div class="ch">Imputation de l'AIB supporté</div><table class="t"><tbody>${ligne("AIB supporté ce mois (fournisseurs, douane, clients)", c.supporte, 1)}${ligne("AIB supporté disponible (reports compris)", c.dispo, 1)}${ligne("Imputé sur l'AIB perçu", c.imputation, 1)}${ligne("<b>AIB à reverser</b>", c.aPayer, 1)}${ligne("Crédit d'AIB à reporter", c.creditReporter, 1)}</tbody></table>
      <p class="mut sm">Compte ${U.esc(c.compteSupporte)}. L'AIB supporté s'impute directement sur l'AIB perçu du mois ; le solde est reversé au plus tard le 10 du mois suivant.${c.decembre ? " Le crédit restant au 31 décembre s'impute sur l'impôt sur les bénéfices (CGI art. 133-4) ; il ne se reporte pas sur l'AIB de l'année suivante." : " Le crédit se reporte sur les déclarations suivantes jusqu'au 31 décembre (CGI art. 133-3)."}</p></div></div>`;
  // colonnes de l'état des salaires selon le pays : impôt, retenues salariales (ORTB, TRIMF, CFC…), taxes patronales (VPS, CFCE…)
  const colsSal = (c, LIB) => [["nom", "Employé"], ["brut", "Salaire brut", 1], ["base", "Base imposable", 1], ["its", LIB.impot, 1], ...(c.ortb ? [["ortb", "ORTB", 1]] : []),
    ...c.salariales.map(x => ["t:" + x.code, x.code, 1]), ...c.patronales.map(x => ["p:" + x.code, x.code + " " + E.fmt(x.taux, 2) + " %", 1])];
  const val = (l, k) => k.startsWith("t:") ? (l.taxes[k.slice(2)] || 0) : k.startsWith("p:") ? (l.pat[k.slice(2)] || 0) : l[k];
  const totCol = (c, k) => k.startsWith("t:") ? (c.salariales.find(x => x.code === k.slice(2)) || {}).montant : k.startsWith("p:") ? (c.patronales.find(x => x.code === k.slice(2)) || {}).montant : c[k];
  const vueSAL = (D, c, quoi, LIB, PR) => {
    const cols = quoi === "SAL" ? colsSal(c, LIB) : [["nom", "Employé"], ["cnss", "N° affiliation"], ["brut", "Salaire brut", 1], ["cs", "Part salariale", 1], ["cp", "Part patronale", 1]];
    const tot = quoi === "SAL" ? [[LIB.impot + " retenu", c.its], ...(c.ortb ? [["Redevance ORTB", c.ortb]] : []), ...c.salariales.map(x => [x.lib, x.montant]), ...c.patronales.map(x => [x.lib + " (charge de l'employeur)", x.montant]), ["Total à verser à l'administration fiscale", c.dgi, 1]]
      : [["Cotisations salariales", c.cs], ["Cotisations patronales", c.cp], ["Total à verser à " + LIB.CNSS, c.cnss, 1]];
    const pa = PR ? PR.paie : null;
    return `<div class="g2e"><div class="card tcard tscroll"><table class="t"><thead><tr>${cols.map(x => `<th class="${x[2] ? "r" : ""}">${U.esc(x[1])}</th>`).join("")}</tr></thead><tbody>
      ${c.lignes.map(l => `<tr>${cols.map(x => `<td class="${x[2] ? "r" : ""}">${x[2] ? U.m(val(l, x[0])) : U.esc(l[x[0]] || "")}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${cols.length}" class="mut c">Aucun bulletin pour ce mois : générez la paie dans Gestion › Paie.</td></tr>`}
      ${c.lignes.length ? `<tr class="tot">${cols.map((x, i) => `<td class="${x[2] ? "r" : ""}">${i === 0 ? c.effectif + " salarié(s)" : x[2] ? U.m(totCol(c, x[0])) : ""}</td>`).join("")}</tr>` : ""}</tbody></table></div>
      <div class="card form"><div class="ch">${quoi === "SAL" ? "Déclaration " + U.esc(LIB.SAL) : "Déclaration " + U.esc(LIB.CNSS)}</div><table class="t"><tbody>${tot.map(t => ligne(U.esc(t[0]), t[1], t[2])).join("")}</tbody></table>
      <p class="mut sm">${quoi === "SAL" ? (pa ? U.esc(pa.source || "") : "Barème de l'impôt sur salaires du dossier.") + " Échéance le " + F.params(D).echeanceITS + " du mois suivant."
        : (pa ? U.esc(pa.social.org + " : " + pa.social.detail) + (pa.social.statut === "cleiss" ? " (taux CLEISS " + (pa.social.annee || "") + ")" : " (à vérifier)") + ". " : "") + "Les taux appliqués sont ceux de chaque fiche employé."}</p></div></div>`;
  };

  // ---------- comptabiliser ----------
  const sauverRec = (D, type, m, maj) => { const id = type + "-" + m; const r = recDe(D, type, m) || { id, type, mois: m }; S.put("declarations", { ...r, ...maj, id }, { silent: true }); };
  const verifDate = (D, date) => { if (date < D.exoDebut || date > D.exoFin) throw new Error("Cette date est hors de l'exercice ouvert (" + U.d(D.exoDebut) + " – " + U.d(D.exoFin) + ")."); if (D.cloture && date <= D.cloture) throw new Error("Cette période est clôturée."); };
  const liquider = async (D, type, m, c, r) => {
    if (r && pieceOk(D, r.liquidation)) { if (!(await U.confirm("La liquidation de " + F.libMois(m) + " est déjà comptabilisée (" + D.pieces[r.liquidation].num + "). La recalculer ? L'ancienne écriture sera remplacée.", "Recalculer"))) return; S.del("pieces", r.liquidation); }
    const ecr = type === "TVA" ? F.tvaEcriture(D, c) : F.patronalesEcriture(D, c);
    if (!ecr.lignes.length || ecr.lignes.every(l => !l.d && !l.c)) throw new Error(type === "TVA" ? "Aucune TVA à liquider ce mois." : "Aucune taxe patronale ce mois (pas de bulletin).");
    // mois de l'exercice clos : l'écriture est reportée au premier jour de l'exercice ouvert, date de valeur conservée (AUDCIF art. 22)
    if (ecr.date < D.exoDebut && !S.consultation) { ecr.dateValeur = ecr.date; ecr.date = D.exoDebut; ecr.lib += " (exercice clos, valeur au " + U.d(ecr.dateValeur) + ")"; }
    verifDate(D, ecr.date); S.assurerComptes(ecr.lignes.map(l => l.compte));
    const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(err[0]);
    const pc = S.posterAuto(ecr, { type: type === "TVA" ? "Déclaration TVA" : "Déclaration taxes patronales", num: m });
    sauverRec(D, type, m, { liquidation: pc.id, montants: c }); U.majDatalists(); U.toast("Écriture " + pc.num + " enregistrée."); A.route();
  };
  const deposer = async (D, type, m, c, r) => {
    const v = await U.modal({ title: "Dépôt de la déclaration", sub: (TYPES.find(t => t[0] === type) || [])[1] + " · " + F.libMois(m), w: 520, fields: [{ k: "date", l: "Date de dépôt", t: "date", v: (r && r.depot && r.depot.date) || E.today(), req: 1 }, { k: "ref", l: "Référence (n° de déclaration / quittance e-services)", v: (r && r.depot && r.depot.ref) || "", w: "full" }], btns: [...(r && r.depot ? [["Annuler le dépôt", "dan", "undo"]] : []), ["Annuler", "sec", "cancel"], ["Enregistrer", "pri", "ok"]], onAction: (a, md, close) => { if (a === "undo") { sauverRec(D, type, m, { depot: null }); close(null); A.route(); } } });
    if (!v) return; sauverRec(D, type, m, { depot: { date: v.date, ref: v.ref }, montants: c }); U.toast("Dépôt enregistré."); A.route();
  };
  const payer = async (D, type, m, c, r) => {
    if (r && pieceOk(D, r.paiement)) { if (!(await U.confirm("Supprimer l'écriture de paiement " + D.pieces[r.paiement].num + " ?", "Supprimer", true))) return; S.del("pieces", r.paiement); sauverRec(D, type, m, { paiement: "" }); A.route(); return; }
    const montant = montantDu(type, c); if (!(montant > 0) && !(type === "AIB" && c.imputation > 0)) throw new Error("Rien à payer pour ce mois.");
    const tresos = Object.values(D.plan).filter(x => !x._del && x.actif !== false && /^5[2-7]/.test(x.id) && x.id.length >= 3).sort((a, b) => a.id < b.id ? -1 : 1);
    const p = F.params(D);
    const dat0 = E.today() > D.exoFin ? D.exoFin : E.today(); const pen0 = F.penalites(D, type, m, montant, { depot: r && r.depot && r.depot.date || dat0, paiement: dat0 });
    const v = await U.modal({ title: "Paiement · " + (TYPES.find(t => t[0] === type) || [])[1] + " " + F.libMois(m), w: 600, fields: [{ k: "date", l: "Date du paiement", t: "date", v: dat0, req: 1 }, { k: "treso", l: "Payé depuis", t: "sel", o: tresos.map(x => ({ v: x.id, t: x.id + " · " + x.lib })), v: E.liaison(D, 7) }, { k: "montant", l: "Montant des droits", t: "num", v: montant, req: 1 },
        ...(type !== "CNSS" && (D.pays || "BJ") === "BJ" ? [{ k: "penalites", l: "Pénalités et intérêts de retard (CGI art. 485 à 488)", t: "num", v: pen0.total }, { k: "med", l: "Mise en demeure restée sans effet 30 jours (pénalité de 40 %)", t: "chk", v: false }] : [])],
      after: type !== "CNSS" && (D.pays || "BJ") === "BJ" ? `<p class="mut sm" id="pendet">${U.esc(pen0.detail.join(" · ") || "Échéance du " + U.d(F.echeance(D, type === "SAL" ? "ITS" : type, m)) + " : pas de pénalité si vous payez à temps.")}</p>` : "",
      onChange: (k, x, md) => { if (!["date", "montant", "med"].includes(k) || !md.querySelector("[name=penalites]")) return; const dt = md.querySelector("[name=date]").value; const pn = F.penalites(D, type, m, E.num(md.querySelector("[name=montant]").value), { depot: r && r.depot && r.depot.date || dt, paiement: dt, miseEnDemeure: md.querySelector("[name=med]").checked }); md.querySelector("[name=penalites]").value = pn.total; md.querySelector("#pendet").textContent = pn.detail.join(" · ") || "Pas de pénalité."; },
      ok: "Comptabiliser" });
    if (!v) return; verifDate(D, v.date); const pen = E.round(E.num(v.penalites), 2);
    const mt = E.round(E.num(v.montant), 2); const lib = "Paiement " + (TYPES.find(t => t[0] === type) || [])[1] + " " + F.libMois(m);
    let debits;
    if (type === "TVA") debits = [[F.cptTVA(D).payer, mt]];
    else if (type === "AIB") debits = [[E.liaison(D, 19), E.round(mt + c.imputation, 2)]];
    else if (type === "CNSS") debits = [[E.liaison(D, 10), mt]];
    else { let reste = mt; const its = Math.min(reste, E.round(c.its + c.ortb + c.taxesSal, 2)); reste = E.round(reste - its, 2); debits = [[E.liaison(D, 18), its]];
      for (const t of c.patronales) { const x = Math.min(reste, t.montant); if (x > 0) { const k = debits.findIndex(y => y[0] === t.compteDette); if (k >= 0) debits[k][1] = E.round(debits[k][1] + x, 2); else debits.push([t.compteDette, x]); reste = E.round(reste - x, 2); } }
      if (reste > 0) debits[0][1] = E.round(debits[0][1] + reste, 2); }
    const credits = type === "AIB" && c.imputation > 0 ? [{ compte: E.liaison(D, 20), d: 0, c: c.imputation, lib: lib + " · imputation de l'AIB supporté" }] : [];
    if (pen > 0) { const dep = r && r.depot && r.depot.date || v.date; const pn = F.penalites(D, type, m, mt, { depot: dep, paiement: v.date, miseEnDemeure: !!v.med }); const pd = pn.depotTardif > 0 ? Math.min(pen, pn.depotTardif) : 0;
      if (pd > 0) debits.push([F.comptePenalite(D, type, "depot"), pd]); if (pen - pd > 0) debits.push([F.comptePenalite(D, type, "paiement"), E.round(pen - pd, 2)]); }
    const ecr = { jrn: E.journalTreso(D, v.treso), date: v.date, lib, lignes: [...debits.filter(x => x[1] > 0).map(([cpt, x]) => ({ compte: cpt, d: x, c: 0, lib: /^647/.test(cpt) ? lib + " · pénalités (non déductibles)" : lib })), ...credits, ...(mt + pen > 0 ? [{ compte: v.treso, d: 0, c: E.round(mt + pen, 2), lib }] : [])] };
    S.assurerComptes(ecr.lignes.map(l => l.compte)); const err = E.verifierPiece(D, ecr); if (err.length) throw new Error(err[0]);
    const pc = S.posterAuto(ecr, { type: "Paiement " + type, num: m }); sauverRec(D, type, m, { paiement: pc.id }); U.toast("Paiement comptabilisé : " + pc.num); A.route();
  };
  const optionsTVA = async (D, m, c, r) => {
    const v = await U.modal({ title: "TVA · " + F.libMois(m), w: 520, fields: [{ k: "credit", l: "Crédit de TVA du mois précédent", t: "num", v: r && r.creditAntForce != null ? r.creditAntForce : c.creditAnt, h: "Repris du compte " + F.cptTVA(D).credit + " ; modifiez-le si votre crédit réel diffère." }, { k: "retenue", l: "TVA retenue à la source par vos clients", t: "num", v: (r && r.retenue) || 0 }] });
    if (!v) return; sauverRec(D, "TVA", m, { creditAntForce: E.num(v.credit), retenue: E.num(v.retenue) }); A.route();
  };

  // ---------- impressions et exports ----------
  const entete = D => `<p><b>${U.esc(D.nom)}</b>${D.ifu ? " · " + U.esc(U.paysInfo(D.pays)[5] || "IFU") + " " + U.esc(D.ifu) : ""}${D.adresse ? "<br>" + U.esc(D.adresse) : ""}</p>`;
  const imprimer = (D, type, m, c) => {
    const LB = F.libelles(D); const titre = { TVA: "Déclaration de " + LB.TVA, AIB: "Déclaration " + LB.AIB, SAL: "Déclaration " + LB.SAL, CNSS: "Déclaration de cotisations " + LB.CNSS }[type] + " · " + F.libMois(m);
    let h = entete(D) + `<p>Période : <b>${F.libMois(m)}</b> · échéance : ${U.d(F.echeance(D, type === "SAL" ? "ITS" : type, m))}</p>`;
    if (type === "TVA") h += `<table><tbody>${c.parTaux.map(x => `<tr><td>Chiffre d'affaires taxable à ${E.fmt(x.taux, 1)} %</td><td class="r">${U.m(x.base)}</td><td class="r">${U.m(x.tva)}</td></tr>`).join("")}<tr><td>Chiffre d'affaires exonéré ou non imposable</td><td class="r">${U.m(c.caExo)}</td><td></td></tr><tr class="tot"><td>TVA collectée</td><td></td><td class="r">${U.m(c.collectee)}</td></tr><tr><td>TVA déductible sur immobilisations</td><td></td><td class="r">${U.m(c.dedImmo)}</td></tr><tr><td>TVA déductible sur biens et services</td><td></td><td class="r">${U.m(c.dedBS)}</td></tr><tr><td>Crédit du mois précédent</td><td></td><td class="r">${U.m(c.creditAnt)}</td></tr>${c.retenue ? `<tr><td>TVA retenue à la source</td><td></td><td class="r">${U.m(c.retenue)}</td></tr>` : ""}<tr class="tot"><td>${c.aPayer ? "TVA à payer" : "Crédit à reporter"}</td><td></td><td class="r">${U.m(c.aPayer || c.creditReporter)}</td></tr></tbody></table>`;
    if (type === "AIB") h += `<table><thead><tr><th>Client</th><th>Pièces</th><th class="r">Base</th><th class="r">AIB</th></tr></thead><tbody>${c.detail.map(x => `<tr><td>${U.esc(((D.tiers[x.tiers] || {}).nom) || x.tiers)}</td><td>${U.esc(x.pieces.join(", "))}</td><td class="r">${U.m(x.base)}</td><td class="r">${U.m(x.aib)}</td></tr>`).join("")}<tr class="tot"><td colspan="3">AIB à reverser</td><td class="r">${U.m(c.percu)}</td></tr></tbody></table><p>AIB supporté (acompte imputable sur l'impôt sur les bénéfices) : ${U.m(c.supporte)}</p>`;
    if (type === "SAL" || type === "CNSS") {
      const LIB = F.libelles(D);
      const cols = type === "SAL" ? colsSal(c, LIB) : [["nom", "Employé"], ["cnss", "N° affiliation"], ["brut", "Brut", 1], ["cs", "Part salariale", 1], ["cp", "Part patronale", 1]];
      h += `<table><thead><tr>${cols.map(x => `<th class="${x[2] ? "r" : ""}">${U.esc(x[1])}</th>`).join("")}</tr></thead><tbody>${c.lignes.map(l => `<tr>${cols.map(x => `<td class="${x[2] ? "r" : ""}">${x[2] ? U.m(val(l, x[0])) : U.esc(l[x[0]] || "")}</td>`).join("")}</tr>`).join("")}<tr class="tot">${cols.map((x, i) => `<td class="${x[2] ? "r" : ""}">${i === 0 ? "Total (" + c.effectif + ")" : x[2] ? U.m(totCol(c, x[0])) : ""}</td>`).join("")}</tr></tbody></table>
        <p><b>${type === "SAL" ? "Total à verser à l'administration fiscale : " + U.m(c.dgi) : "Total à verser à " + U.esc(LIB.CNSS) + " : " + U.m(c.cnss)}</b></p>`;
    }
    U.imprimer(titre, h + `<table style="margin-top:30px;border:0"><tr><td style="border:0">Fait à ……………………, le ……………………<br><br>Signature et cachet</td></tr></table>`);
  };
  const exporter = (D, type, m, c) => {
    let rows;
    if (type === "TVA") rows = [["Rubrique", "Base", "Montant"], ...c.parTaux.map(x => ["CA taxable " + x.taux + " %", x.base, x.tva]), ["CA exonéré", c.caExo, ""], ["TVA collectée", "", c.collectee], ["TVA déductible immobilisations", "", c.dedImmo], ["TVA déductible biens et services", "", c.dedBS], ["Crédit antérieur", "", c.creditAnt], ["Retenue à la source", "", c.retenue], ["TVA à payer", "", c.aPayer], ["Crédit à reporter", "", c.creditReporter]];
    else if (type === "AIB") rows = [["Client", "Pièces", "Base", "AIB"], ...c.detail.map(x => [((D.tiers[x.tiers] || {}).nom) || x.tiers, x.pieces.join(" "), x.base, x.aib]), ["Total", "", "", c.percu]];
    else { const LB = F.libelles(D); rows = [["Matricule", "Employé", "N° affiliation", "Brut", "Base imposable", LB.impot, "ORTB", ...c.salariales.map(x => x.code), ...c.patronales.map(x => x.code), LB.CNSS + " salarié", LB.CNSS + " employeur", "Net"], ...c.lignes.map(l => [l.employe, l.nom, l.cnss, l.brut, l.base, l.its, l.ortb, ...c.salariales.map(x => l.taxes[x.code] || 0), ...c.patronales.map(x => l.pat[x.code] || 0), l.cs, l.cp, l.net])]; }
    U.csv("declaration_" + type + "_" + m, rows);
  };
  const annuel = (D) => {
    const ms = F.moisExercice(D); const par = {}; const LB = F.libelles(D); const K = ["brut", "base", "its", "ortb", "taxesSal", "patTot", "cs", "cp", "net"];
    for (const m of ms) for (const l of F.salaires(D, m).lignes) { const p = par[l.employe] || (par[l.employe] = { employe: l.employe, nom: l.nom, cnss: l.cnss, mois: 0, ...Object.fromEntries(K.map(k => [k, 0])) }); p.mois++; for (const k of K) p[k] += l[k]; }
    const L = Object.values(par).sort((a, b) => a.nom.localeCompare(b.nom)); const t = k => L.reduce((s, x) => s + x[k], 0);
    if (!L.length) throw new Error("Aucun bulletin sur l'exercice.");
    const H = { brut: "Brut", base: "Base imposable", its: LB.impot, ortb: "ORTB", taxesSal: "Autres retenues fiscales", patTot: "Taxes patronales", cs: LB.CNSS + " sal.", cp: LB.CNSS + " pat.", net: "Net" };
    const KK = K.filter(k => k !== "ortb" || t("ortb")).filter(k => (k !== "taxesSal" && k !== "patTot") || t(k));
    U.imprimer("État annuel des salaires " + D.exoFin.slice(0, 4), entete(D) + `<p>Exercice du ${U.d(D.exoDebut)} au ${U.d(D.exoFin)}</p><table><thead><tr><th>Matricule</th><th>Employé</th><th>N° affiliation</th><th class="r">Mois</th>${KK.map(k => `<th class="r">${U.esc(H[k])}</th>`).join("")}</tr></thead><tbody>
      ${L.map(x => `<tr><td>${U.esc(x.employe)}</td><td>${U.esc(x.nom)}</td><td>${U.esc(x.cnss)}</td><td class="r">${x.mois}</td>${KK.map(k => `<td class="r">${U.m(x[k])}</td>`).join("")}</tr>`).join("")}
      <tr class="tot"><td colspan="4">Total (${L.length} salarié(s))</td>${KK.map(k => `<td class="r">${U.m(t(k))}</td>`).join("")}</tr></tbody></table>`, { paysage: true });
  };
})();

// Écrans du logiciel : défilent un par un, avec une pause sur chacun.
// Arrêt quand la souris est dessus, au toucher, au clavier, quand la section n'est pas visible ou que l'onglet est caché.
(function () {
  var zone = document.getElementById("defile"); if (!zone) return;
  var figs = [].slice.call(zone.querySelectorAll("figure")), nav = document.querySelector(".def-nav"), pts = nav.querySelector(".def-pts"), bp = nav.querySelector(".def-p");
  var PAUSE = 5000, i = 0, minuterie = null, visible = false, survol = false, arret = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  figs.forEach(function (f, k) { var b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-label", "Écran " + (k + 1) + " : " + f.querySelector("b").textContent); b.onclick = function () { aller(k); relancer(); }; pts.appendChild(b); });
  function marquer() { figs.forEach(function (f, k) { f.classList.toggle("actif", k === i); pts.children[k].setAttribute("aria-selected", k === i ? "true" : "false"); }); }
  function aller(k) { i = (k + figs.length) % figs.length; var f = figs[i]; zone.scrollTo({ left: f.offsetLeft - (zone.clientWidth - f.offsetWidth) / 2, behavior: arret ? "auto" : "smooth" }); marquer(); }
  function tourne() { return !arret && visible && !survol && !document.hidden; }
  function relancer() { clearInterval(minuterie); minuterie = tourne() ? setInterval(function () { aller(i + 1); }, PAUSE) : null; bp.textContent = arret ? "Lecture" : "Pause"; bp.setAttribute("aria-label", arret ? "Reprendre le défilement" : "Mettre en pause"); }
  nav.querySelectorAll(".def-b").forEach(function (b) { b.onclick = function () { aller(i + +b.dataset.d); relancer(); }; });
  bp.onclick = function () { arret = !arret; relancer(); };
  zone.addEventListener("mouseenter", function () { survol = true; relancer(); });
  zone.addEventListener("mouseleave", function () { survol = false; relancer(); });
  zone.addEventListener("focusin", function () { survol = true; relancer(); });
  zone.addEventListener("focusout", function () { survol = false; relancer(); });
  zone.addEventListener("touchstart", function () { arret = true; relancer(); }, { passive: true });
  zone.addEventListener("keydown", function (e) { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); aller(i + (e.key === "ArrowRight" ? 1 : -1)); } });
  // glissement à la main : l'écran le plus au centre devient l'écran actif
  var t; zone.addEventListener("scroll", function () { clearTimeout(t); t = setTimeout(function () { var c = zone.scrollLeft + zone.clientWidth / 2, m = 0, d = 1e9; figs.forEach(function (f, k) { var x = Math.abs(f.offsetLeft + f.offsetWidth / 2 - c); if (x < d) { d = x; m = k; } }); if (m !== i) { i = m; marquer(); } }, 120); }, { passive: true });
  document.addEventListener("visibilitychange", relancer);
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; relancer(); }, { threshold: 0.4 }).observe(zone); else { visible = true; relancer(); }
  marquer();
})();

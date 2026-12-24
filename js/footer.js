/* ==========================================================================
   footer.js: Vorhang-Effekt des Footers (Layout siehe css/footer.css)
   --------------------------------------------------------------------------
   - Misst die Höhe des Footers und schafft am Seitenende genau so viel Platz.
   - Parallax: Der Footer-Inhalt sitzt anfangs etwas höher und gleitet beim Aufdecken
     an seinen Platz.
   - Tastatur: Solange der Footer verdeckt ist, ist er "inert" (nicht fokussierbar, nicht
     lesbar für Screenreader). Erst wenn der Vorhang aufgeht, ist er bedienbar.
   - Kein Vorhang bei "Bewegung reduzieren", bei sehr niedrigen Fenstern (Footer höher als
     90 % des Fensters, z. B. Handy quer) und ohne JS: dann steht der Footer normal am Ende.
   Gilt für index.html und bibliography.html.
   ========================================================================== */
(function () {
  "use strict";

  // ---------- Einstellungen (hier ändern) ----------
  var CONFIG = {
    enabled: true,
    parallax: 0.4,      // Footer-Inhalt sitzt verdeckt um diesen Anteil der Footerhöhe höher (0 = kein Parallax)
    maxHeight: 0.9      // Vorhang nur, wenn der Footer höchstens so viel Fensterhöhe braucht
  };

  var footer = document.querySelector(".site-footer");
  var page = document.querySelector(".page");
  if (!footer || !page || !CONFIG.enabled) return;

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) return;

  var root = document.documentElement;
  var inner = footer.querySelector(".footer-inner");
  var H = 0, active = false, queued = false;

  function setActive(on) {
    if (on === active) return;
    active = on;
    root.classList.toggle("curtain", on);
    if (!on) {
      footer.inert = false;
      if (inner) inner.style.transform = "";
      root.style.removeProperty("--footer-h");
    }
  }

  function measure() {
    setActive(true);                          // erst im Vorhang-Layout messen
    H = footer.offsetHeight;
    if (H > window.innerHeight * CONFIG.maxHeight) { setActive(false); return; }
    root.style.setProperty("--footer-h", H + "px");
    update();
  }

  function update() {
    queued = false;
    if (!active) return;
    var vh = window.innerHeight;
    // Wie viel vom Footer ist aufgedeckt? 0 = nichts, 1 = ganz
    var p = (vh - page.getBoundingClientRect().bottom) / H;
    p = p < 0 ? 0 : (p > 1 ? 1 : p);
    var covered = p <= 0;
    if (footer.inert !== covered) footer.inert = covered;
    if (inner) inner.style.transform = "translate3d(0," + (-(1 - p) * H * CONFIG.parallax).toFixed(1) + "px,0)";
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(update); } }

  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", function () { measure(); });
  // Schriften können die Höhe noch ändern, sobald sie geladen sind
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  measure();
})();

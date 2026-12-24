/* ==========================================================================
   progress.js: Lesefortschritt als dünner Lime-Balken (Aussehen: css/progress.css)
   --------------------------------------------------------------------------
   0 %   = Das Problem Statement steht oben im Bild (derselbe Haltepunkt wie in js/snap.js).
   100 % = Der letzte Absatz von "Conclusion" ist ganz im Bild.
   Im Einstieg (davor) ist der Balken unsichtbar. Rein dekorativ: für Screenreader versteckt,
   die Orientierung bietet dort das Menü (aria-current).
   Ohne JavaScript gibt es keinen Balken.
   ========================================================================== */
(function () {
  "use strict";

  var START_OFFSET = 0.06;   // wie topOffset in js/snap.js: Titel steht 6 % unter dem oberen Rand

  var startEl = document.querySelector("#problem > h2");
  var endEl = document.querySelector("#conclusion > p:last-of-type");
  if (!startEl || !endEl) return;

  var bar = document.createElement("div");
  bar.className = "reading-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);

  var queued = false;

  function update() {
    queued = false;
    var vh = window.innerHeight;
    var y = window.pageYOffset;
    // Positionen im Dokument (nicht im Fenster), jedes Mal neu: Schriften und Fenstergrösse ändern die Höhen
    var start = startEl.getBoundingClientRect().top + y - vh * START_OFFSET;
    var end = endEl.getBoundingClientRect().bottom + y - vh;
    var visible = y >= start - 1;
    var p = end > start ? (y - start) / (end - start) : 1;
    p = p < 0 ? 0 : (p > 1 ? 1 : p);
    bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
    bar.classList.toggle("is-visible", visible);
  }

  // Höchstens einmal pro Bild neu rechnen
  function queue() {
    if (!queued) { queued = true; requestAnimationFrame(update); }
  }

  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  window.addEventListener("load", queue);   // nach dem Laden der Schriften stimmen die Höhen
  update();
})();

/* ==========================================================================
   parallax.js: Parallax im Einstieg und weicher Übergang von Lime zu Weiss
   --------------------------------------------------------------------------
   EBENEN (alle bewegen sich beim Scrollen unterschiedlich schnell)
   1. Titelzeile "LIVING"       wird am wenigsten gebremst
   2. Titelzeile "IN THE"       mittel
   3. Titelzeile "GREEN CITY"   am stärksten gebremst
   Die Zeilen scrollen also langsamer als die Seite, jede um einen anderen Faktor.
   Dadurch verändert sich die Staffelung beim Scrollen: die Zeilen rücken auseinander.
   4. Scroll-Pfeil              blendet beim ersten Scrollen aus
   5. Pixelspur (js/pixels.js)  ist die weitere Ebene, mit der Seite verankert

   ÜBERGANG VON LEITFRAGE ZUM FLIESSTEXT
   Screen 2 (Forschungsfrage und Teaser) wird beim Weiterscrollen langsamer als die Seite und
   blendet dabei aus, während der Fliesstext von unten herankommt. Es gibt keinen harten Schnitt.

   FALLBACKS
   - Bewegung reduzieren: kein Parallax, kein Ausblenden.
   - Touch (Handy, Tablet): Verschiebung nur ca. 40 % so stark (weniger Ruckeln, weniger Akku).
   - Berechnet wird nur, solange der Einstieg im Bild ist.
   ========================================================================== */
(function () {
  "use strict";

  // ---------- Einstellungen (hier ändern) ----------
  var CONFIG = {
    enabled: true,
    // Bremsfaktor je Titelzeile: 0 = scrollt normal mit der Seite, 0.3 = bleibt 30 % zurück.
    // Je grösser, desto langsamer die Zeile. Wenige Prozent Unterschied genügen ("leicht").
    lines: [0.08, 0.18, 0.30],
    touchFactor: 0.4,       // Auf Touch-Geräten werden die Faktoren damit multipliziert
    arrowFadePx: 160,       // Nach so vielen Pixeln Scrollen ist der Pfeil weg
    // Leitfrage und Teaser: so stark bleiben sie zurück (Anteil der Screenhöhe) und so weit blenden sie aus
    qDrift: 0.22,           // 0 = scrollt normal, 0.22 = bleibt am Ende 22 % der Screenhöhe zurück
    qFadeStart: 0.30,       // ab diesem Scrollanteil (0 bis 1) beginnt das Ausblenden ...
    qFadeEnd: 0.85          // ... und ist hier vollständig weg
  };

  var screen1 = document.querySelector(".hero-screen--1");
  var screen2 = document.querySelector(".hero-screen--2");
  if (!screen1 || !CONFIG.enabled) return;

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ------------------------------------------------------------------ Parallax
  if (reduced) return;

  var lineEls = [
    document.querySelector(".hero-title .line--1"),
    document.querySelector(".hero-title .line--2"),
    document.querySelector(".hero-title .line--3")
  ];
  var arrow = document.querySelector(".hero-screen--1 .scroll-arrow");
  var arrow2 = document.querySelector(".hero-screen--2 .scroll-arrow");   // bleibt an seinem Platz, blendet nur mit der Frage aus
  var qEls = [document.querySelector(".research-question")];
  var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  var factor = coarse ? CONFIG.touchFactor : 1;

  var ticking = false;
  var heroLimit = 0, s2Top = 0, s2H = 1;

  function measure() {
    heroLimit = screen1.offsetHeight * 1.2;
    if (screen2) { s2Top = screen2.offsetTop; s2H = screen2.offsetHeight || 1; }
  }
  measure();
  window.addEventListener("resize", measure);

  function update() {
    ticking = false;
    var y = window.pageYOffset;
    if (y > heroLimit) y = heroLimit;           // über den Einstieg hinaus nichts mehr rechnen
    for (var i = 0; i < lineEls.length; i++) {
      if (!lineEls[i]) continue;
      lineEls[i].style.transform = "translate3d(0," + (y * CONFIG.lines[i] * factor).toFixed(1) + "px,0)";
    }
    // Leitfrage und Teaser: s = 0 (Screen 2 ganz im Bild) bis 1 (Screen 2 weggescrollt)
    if (screen2) {
      var s = (window.pageYOffset - s2Top) / s2H;
      s = s < 0 ? 0 : (s > 1 ? 1 : s);
      var f = (s - CONFIG.qFadeStart) / (CONFIG.qFadeEnd - CONFIG.qFadeStart);
      f = f < 0 ? 0 : (f > 1 ? 1 : f);
      var dy = (s * s2H * CONFIG.qDrift * factor).toFixed(1);
      var op = (1 - f).toFixed(2);
      for (var j = 0; j < qEls.length; j++) {
        if (!qEls[j]) continue;
        qEls[j].style.transform = s > 0 ? "translate3d(0," + dy + "px,0)" : "";
        qEls[j].style.opacity = f > 0 ? op : "";
      }
      if (arrow2) arrow2.style.opacity = f > 0 ? op : "";
    }
    if (arrow) {
      var o = 1 - y / CONFIG.arrowFadePx;
      arrow.style.opacity = o < 0 ? 0 : (o > 1 ? 1 : o).toFixed(2);
    }
  }

  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();
})();

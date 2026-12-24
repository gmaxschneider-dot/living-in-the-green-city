/* ==========================================================================
   snap.js: Scroll-Führung (seitenweise im Einstieg, sanftes Einrasten bei Titeln)
   --------------------------------------------------------------------------
   TEIL 1: SEITENWEISE IM EINSTIEG
   Der Einstieg besteht aus drei Haltepunkten:
     1. Titelseite (Screen 1)          ganz oben
     2. Forschungsfrage (Screen 2)     "Can cooperative ..."
     3. Problem Statement              der erste Abschnitt, Titel oben im Bild
   Ein einziger Scroll-Impuls (Mausrad, Trackpad-Wisch, Wisch mit dem Finger, Pfeil-/Bild-Taste,
   Leertaste oder Klick auf den Pfeil) fährt weich zum nächsten Haltepunkt, in beide Richtungen.
   Das Nachlaufen des Trackpads löst keinen zweiten Sprung aus. Ab dem Problem Statement
   scrollt die Seite ganz normal.
   Aus bei "Bewegung reduzieren" und bei offenem Menü: dann scrollt alles normal.

   TEIL 2: SANFTES EINRASTEN BEI TITELN (ab dem Problem Statement)
   Du scrollst frei. Hörst du auf, während ein Titel vor dir (in Scrollrichtung) nahe am oberen
   Bildrand steht, gleitet er weich nach oben an seinen Platz und bremst dabei sanft ab.
   Nur nach vorn: Die Seite springt nie zurück. Ein knapp überfahrener Titel (wenige Pixel) wird
   gleichmässig zurückgeholt. Zwei Stärken: Abschnittstitel stark, Zwischentitel schwächer.

   Jede andere Eingabe (Touch, Klick, Taste) bricht eine laufende Einrast-Bewegung sofort ab.
   ========================================================================== */
(function () {
  "use strict";

  // ---------- Einstellungen (hier ändern) ----------
  var CONFIG = {
    enabled: true,
    // Teil 1: seitenweise im Einstieg
    pages: true,         // false = Einstieg scrollt normal
    pageMs: 950,         // Dauer eines Seitenwechsels
    quietMs: 180,        // So lange muss das Mausrad/Trackpad ruhen, bis ein neuer Impuls zählt (Nachlauf wird ignoriert)
    touchPx: 28,         // So weit muss der Finger wischen, um einen Seitenwechsel auszulösen
    minHeight: 500,      // Sicherung: Fenster niedriger als das (in CSS-Pixeln, bei Zoom entsprechend weniger) = Einstieg scrollt normal
    // Teil 2: Einrasten bei Titeln
    strongReach: 0.22,   // Abschnittstitel: Reichweite in Anteilen der Fensterhöhe (0 = aus)
    weakReach: 0.09,     // Zwischentitel: schwächer
    overshoot: 0.25,     // Knapp überfahren: bis zu diesem Anteil der Reichweite gleitet die Seite zurück
    topOffset: 0.06,     // So weit unter dem oberen Rand kommt der Titel zu stehen (Anteil Fensterhöhe)
    settleMs: 160,       // So lange (ms) muss das Scrollen ruhen, bevor eingerastet wird
    minMs: 550,          // Dauer der Einrast-Bewegung: mindestens ...
    maxMs: 1100,         // ... höchstens (je weiter, desto länger)
    msPerPx: 3.2         // zusätzliche Millisekunden pro Pixel Weg
  };

  if (!CONFIG.enabled) return;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var root = document.documentElement;
  var screen2 = document.getElementById("screen-2");
  var problem = document.querySelector("main > section.section > h2");
  var question = document.querySelector(".research-question");

  var targets = [];
  Array.prototype.forEach.call(document.querySelectorAll("main > section.section > h2"), function (el) {
    targets.push({ el: el, reach: CONFIG.strongReach });
  });
  Array.prototype.forEach.call(document.querySelectorAll("main .subsection > h3"), function (el) {
    targets.push({ el: el, reach: CONFIG.weakReach });
  });

  var timer = 0, touching = false, anim = 0, animating = false;
  var lastY = window.pageYOffset, dir = 1;

  // ------------------------------------------------------------ Bewegung
  // Weicher Auslauf: schnell am Anfang, ganz langsam am Ende (Ease-out, Potenz 4)
  function easeOut(t) { var u = 1 - t; return 1 - u * u * u * u; }
  // Sanfter Start und Auslauf (für Seitenwechsel)
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function stop() {
    if (anim) { cancelAnimationFrame(anim); anim = 0; }
    animating = false;
  }

  function glide(to, dur, ease) {
    stop();
    var from = window.pageYOffset, dist = to - from;
    if (Math.abs(dist) < 1) return;
    var t0 = performance.now();
    animating = true;
    function step(now) {
      var k = Math.min((now - t0) / dur, 1);
      // behavior "instant": sonst würde das weiche Scrollen der Seite (scroll-behavior) jeden Schritt verzögern
      window.scrollTo({ top: from + dist * ease(k), behavior: "instant" });
      if (k < 1) anim = requestAnimationFrame(step); else { anim = 0; animating = false; }
    }
    anim = requestAnimationFrame(step);
  }

  // ------------------------------------------------------------ Teil 1: Haltepunkte
  function stops() {
    var vh = window.innerHeight;
    var s2 = screen2 ? screen2.offsetTop : vh;
    var p = problem ? problem.getBoundingClientRect().top + window.pageYOffset - vh * CONFIG.topOffset : s2 + vh;
    return [0, s2, Math.max(p, s2 + 1)];
  }
  // Sicherung: Seitenweise nur, wenn der Einstieg ins Fenster passt. Sonst (sehr niedriges Fenster,
  // starker Browser-Zoom) würde ein Sprung Text überspringen, und der Einstieg scrollt normal.
  //   1. Fenster mindestens CONFIG.minHeight hoch
  //   2. Die Forschungsfrage passt ganz auf Screen 2 (gemessen ohne Parallax-Verschiebung:
  //      offsetTop/offsetHeight ignorieren Transformationen; Bezug ist Screen 2)
  function fits() {
    var vh = window.innerHeight;
    if (vh < CONFIG.minHeight) return false;
    if (question && question.offsetParent === screen2 && question.offsetTop + question.offsetHeight > vh) return false;
    return true;
  }
  function pagesOn() {
    return CONFIG.pages && screen2 && problem && !reduce.matches && !root.classList.contains("menu-open") && !root.classList.contains("intro") && fits();
  }
  // Liegt die Position im Einstiegsbereich, für die Richtung d (1 = nach unten, -1 = nach oben)?
  function inZone(d) {
    var y = window.pageYOffset, S = stops();
    return d > 0 ? y < S[2] - 4 : (y > 4 && y <= S[2] + 4);
  }
  // Fährt zum nächsten Haltepunkt in Richtung d. Gibt true zurück, wenn die Seite die Eingabe übernommen hat.
  function pageStep(d) {
    if (!pagesOn() || !inZone(d)) return false;
    if (animating) return true;                // läuft schon: Eingabe schlucken
    var y = window.pageYOffset, S = stops(), to = null, i;
    if (d > 0) { for (i = 0; i < S.length; i++) if (S[i] > y + 4) { to = S[i]; break; } }
    else { for (i = S.length - 1; i >= 0; i--) if (S[i] < y - 4) { to = S[i]; break; } }
    if (to === null) return false;
    glide(to, CONFIG.pageMs, easeInOut);
    return true;
  }

  // Mausrad und Trackpad. Eine Geste = ein Seitenwechsel: Nachlaufende Ereignisse (Trägheit) zählen nicht.
  var lastWheel = 0, gestureUsed = false;
  window.addEventListener("wheel", function (e) {
    if (e.ctrlKey) return;                      // Zoomen per Pinch/Strg nicht anfassen
    var d = e.deltaY > 0 ? 1 : (e.deltaY < 0 ? -1 : 0);
    if (!d) return;
    // Nachlauf einer Geste, die gerade einen Seitenwechsel ausgelöst hat: schlucken (auch nach der Landung),
    // sonst rutscht die Seite am Ziel noch ein Stück weiter
    var t = performance.now();
    if (gestureUsed && t - lastWheel < CONFIG.quietMs) { e.preventDefault(); lastWheel = t; return; }
    if (pagesOn() && inZone(d)) {
      e.preventDefault();
      var now = performance.now();
      if (now - lastWheel >= CONFIG.quietMs) gestureUsed = false;
      lastWheel = now;
      if (gestureUsed || animating) return;
      gestureUsed = true;
      pageStep(d);
      return;
    }
    userInput();                                // normales Scrollen: laufende Einrast-Bewegung abbrechen
  }, { passive: false });

  // Tastatur: Pfeile, Bild, Leertaste. Nicht, wenn gerade ein Bedienelement den Fokus hat, das die Taste braucht.
  window.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) { userInput(); return; }
    var k = e.key, d = 0, a = document.activeElement;
    var typing = a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    var onControl = a && /^(BUTTON|A)$/.test(a.tagName);
    if (k === "ArrowDown" || k === "PageDown") d = 1;
    else if (k === "ArrowUp" || k === "PageUp") d = -1;
    else if (k === " " && !onControl) d = e.shiftKey ? -1 : 1;
    if (d && !typing && pagesOn() && inZone(d)) { e.preventDefault(); pageStep(d); return; }
    userInput();
  });

  // Finger: Wischen löst einen Seitenwechsel aus, das normale Scrollen ist im Einstieg unterdrückt.
  var tY = 0, tDone = false;
  window.addEventListener("touchstart", function (e) {
    touching = true; tDone = false; tY = e.touches[0].clientY; userInput();
  }, { passive: true });
  window.addEventListener("touchmove", function (e) {
    var dy = tY - e.touches[0].clientY;
    var d = dy > 0 ? 1 : -1;
    if (!pagesOn() || !inZone(d) || !e.cancelable) return;
    e.preventDefault();
    if (!tDone && Math.abs(dy) >= CONFIG.touchPx) { tDone = true; pageStep(d); }
  }, { passive: false });
  window.addEventListener("touchend", function () {
    touching = false; clearTimeout(timer); timer = setTimeout(settle, CONFIG.settleMs);
  }, { passive: true });
  window.addEventListener("touchcancel", function () { touching = false; }, { passive: true });

  // Pfeil unten auf der Titelseite
  Array.prototype.forEach.call(document.querySelectorAll(".scroll-arrow"), function (arrow) {
    arrow.addEventListener("click", function (e) {
      if (pageStep(1)) e.preventDefault();
    });
  });

  // ------------------------------------------------------------ Teil 2: Einrasten bei Titeln
  function settle() {
    timer = 0;
    if (reduce.matches || touching || animating || root.classList.contains("menu-open") || root.classList.contains("intro")) return;
    var vh = window.innerHeight;
    var maxY = document.documentElement.scrollHeight - vh;
    var y = window.pageYOffset;

    // Im Einstieg (z. B. nach Ziehen am Scrollbalken): zum nächsten Haltepunkt gleiten
    if (pagesOn() && y > 4) {
      var S = stops();
      if (y < S[2] - 4) {
        var near = S[0], i;
        for (i = 1; i < S.length; i++) if (Math.abs(S[i] - y) < Math.abs(near - y)) near = S[i];
        if (Math.abs(near - y) >= 3) glide(near, CONFIG.pageMs * 0.7, easeOut);
        return;
      }
    }
    if (!targets.length) return;

    var want = vh * CONFIG.topOffset;
    // Titel in Scrollrichtung (vor dir) bis zur Reichweite, knapp überfahrene bis zur kleinen Toleranz
    var best = null, bestDist = Infinity;
    for (var j = 0; j < targets.length; j++) {
      var d = targets[j].el.getBoundingClientRect().top - want;   // > 0: Titel steht noch unter dem Zielpunkt
      var reach = targets[j].reach * vh, back = reach * CONFIG.overshoot;
      var ok = dir > 0 ? (d >= -back && d <= reach) : (d <= back && d >= -reach);
      var a = Math.abs(d);
      if (ok && a < bestDist) { best = d; bestDist = a; }
    }
    if (best === null || bestDist < 3) return;
    var to = Math.max(0, Math.min(y + best, maxY));
    if (Math.abs(to - y) < 3) return;
    glide(to, Math.min(CONFIG.maxMs, Math.max(CONFIG.minMs, CONFIG.minMs + Math.abs(to - y) * CONFIG.msPerPx * 0.5)), easeOut);
  }

  function onScroll() {
    var y = window.pageYOffset;
    if (!animating) {                       // eigene Gleitbewegung ändert die Richtung nicht
      if (y !== lastY) dir = y > lastY ? 1 : -1;
      clearTimeout(timer);
      timer = setTimeout(settle, CONFIG.settleMs);
    }
    lastY = y;
  }

  // Jede Eingabe des Nutzers bricht eine Einrast-Bewegung ab (Seitenwechsel im Einstieg laufen durch)
  function userInput() { stop(); clearTimeout(timer); }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointerdown", userInput, { passive: true });
})();

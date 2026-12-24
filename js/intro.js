/* ==========================================================================
   intro.js: Einstiegs-Animation (Pixelrauschen im 45°-Muster, Titel per Text-Decode)
   --------------------------------------------------------------------------
   Ablauf beim Öffnen der Seite (ca. 1.8 Sekunden):
     1. Das Rauschen fährt diagonal von links oben ein. Es besteht aus diagonalen Streifen
        (45°) aus schwarzen, weissen und Lime-Pixeln, die schnell flimmern und dabei
        schräg nach links oben wandern, dazu einzelne diagonale Störstriche.
     2. Das Rauschen löst sich als diagonale Front von links oben nach rechts unten auf
        (ausgefranster Rand). Darunter wird das Lime frei.
     3. Der Titel wird per "Text-Decode" geschrieben: Alle Buchstaben flackern zuerst als
        zufällige Zeichen und rasten dann einzeln ein, diagonal von links oben nach rechts unten.

   Sicherheitsnetze:
   - Bewegung reduzieren: keine Animation, der Titel steht sofort da.
   - Seite wird schon weiter unten geöffnet (Neuladen, Ankerlink): keine Animation.
   - Klick, Taste, Scrollen oder Tippen überspringt das Intro.
   - Fällt dieses Skript aus, blendet css/intro.css den Titel nach 4 Sekunden selbst ein.
   - Der Titel hat während des Decodes ein aria-label, Screenreader lesen also nie Zufallszeichen.

   Dieses Skript steht im <head> (damit der Titel nie kurz aufblitzt), die Zeichenfläche
   entsteht aber erst, wenn die Seite geladen ist.
   ========================================================================== */
(function () {
  "use strict";

  // ---------- Einstellungen (hier ändern) ----------
  var CONFIG = {
    enabled: true,      // false = kein Intro
    cell: 8,            // Pixelgrösse des Rauschens in px (kleiner = feineres Rauschen)
    fps: 18,            // wie oft das Rauschen pro Sekunde neu gewürfelt wird
    inMs: 300,          // so lange fährt das Rauschen diagonal ein
    noiseMs: 770,       // ab hier (ms) beginnt die Auflösung (davor: volles Rauschen)
    dissolveMs: 630,    // so lange dauert die diagonale Auflösung (Ende des Rauschens: 1400 ms)
    ragged: 0.25,       // Rand der Diagonale: 0 = scharfe Linie, 1 = reines Zufallsmuster
    // Rauschmuster: Anteil Streifen (diagonal, 45°) gegenüber Einzelpixel-Zufall
    stripes: 0.6,       // 0 = reines TV-Rauschen, 1 = nur Streifen
    drift: 3,           // so viele Diagonalschritte wandern die Streifen pro Bild
    black: 0.36,        // Anteile (Rest = Lime)
    white: 0.34,
    streaks: 0.6,       // Wahrscheinlichkeit pro Bild für diagonale Störstriche (0 bis 1)

    // Titel-Decode
    decodeAt: 800,      // ab hier (ms) beginnt der Titel zu flackern (überlappt die Auflösung)
    letterMs: 40,       // Abstand, mit dem Buchstaben einrasten (Richtung: nach rechts)
    lineMs: 110,        // zusätzlicher Versatz pro Titelzeile (Richtung: nach unten), ergibt die Diagonale
    jitterMs: 90,       // zufällige Streuung je Buchstabe
    decodeFps: 28,      // Flacker-Tempo der Zufallszeichen
    glyphs: "ABCDEFGHIJKLMNOPQRSTUVWXYZ"   // Zeichen, die während des Decodes erscheinen
  };

  var root = document.documentElement;

  // Kein Intro: Bewegung reduzieren, weiter unten geöffnet, ausgeschaltet
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!CONFIG.enabled || reduced || window.pageYOffset > 20 || location.hash) return;

  // Sofort markieren, noch vor dem ersten Zeichnen: css/intro.css versteckt damit den Titel
  root.classList.add("intro");

  var skipped = false;
  var noiseDone = false, decodeDone = false;

  function endIfDone() {
    if (noiseDone) root.classList.remove("intro");   // Scrollen wieder frei
  }

  // ------------------------------------------------------------------ Titel-Decode
  var decodeStarted = false;

  function startDecode() {
    if (decodeStarted) return;
    decodeStarted = true;
    var h1 = document.querySelector(".hero-title");
    var lines = Array.prototype.slice.call(document.querySelectorAll(".hero-title .line"));
    if (!h1 || !lines.length) { root.classList.add("intro-reveal"); decodeDone = true; return; }

    var finals = lines.map(function (l) { return l.textContent; });
    var label = h1.getAttribute("aria-label");
    h1.setAttribute("aria-label", finals.join(" "));

    // Einrast-Zeitpunkt jedes Buchstabens: Spalte * letterMs + Zeile * lineMs + Zufall
    var t0 = performance.now();
    var when = finals.map(function (txt, li) {
      var a = [];
      for (var i = 0; i < txt.length; i++) {
        a.push(i * CONFIG.letterMs + li * CONFIG.lineMs + Math.random() * CONFIG.jitterMs);
      }
      return a;
    });
    var end = 0;
    when.forEach(function (a) { a.forEach(function (v) { if (v > end) end = v; }); });
    end += 1000 / CONFIG.decodeFps;

    function rnd() { return CONFIG.glyphs.charAt(Math.floor(Math.random() * CONFIG.glyphs.length)); }

    function render(t) {
      for (var li = 0; li < lines.length; li++) {
        var s = "", txt = finals[li];
        for (var i = 0; i < txt.length; i++) {
          var ch = txt.charAt(i);
          s += (ch === " " || t >= when[li][i]) ? ch : rnd();
        }
        lines[li].textContent = s;
      }
    }

    function finish() {
      decodeDone = true;
      for (var li = 0; li < lines.length; li++) lines[li].textContent = finals[li];   // exakt der echte Text
      if (label === null) h1.removeAttribute("aria-label"); else h1.setAttribute("aria-label", label);
    }

    var last = -1000;
    function frame(now) {
      if (skipped) { finish(); return; }
      var t = now - t0;
      if (t >= end) { finish(); return; }
      if (now - last >= 1000 / CONFIG.decodeFps) { last = now; render(t); }
      requestAnimationFrame(frame);
    }

    render(0);                                  // erst Zufallszeichen setzen, dann sichtbar machen
    root.classList.add("intro-reveal");
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ Rauschen
  function start() {
    var canvas = document.createElement("canvas");
    canvas.className = "intro-noise";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    if (!ctx) { finish(); startDecode(); return; }

    var w = 0, h = 0, img, px, life, band, bandLen;

    // Grösse: ein Canvas-Pixel = eine Rauschzelle, per CSS auf Fenstergrösse gestreckt
    function resize() {
      w = Math.ceil(window.innerWidth / CONFIG.cell);
      h = Math.ceil(window.innerHeight / CONFIG.cell);
      canvas.width = w;
      canvas.height = h;
      img = ctx.createImageData(w, h);
      px = new Uint32Array(img.data.buffer);
      // Jede Zelle bekommt einmalig eine Reihenfolge (0 bis 1) entlang der Diagonale x + y
      // (Zellen sind quadratisch, also genau 45°), vermischt mit etwas Zufall für den ausgefransten Rand.
      // Kleine Werte = links oben = erscheinen zuerst und verschwinden zuerst.
      life = new Float32Array(w * h);
      var J = CONFIG.ragged;
      for (var yy = 0; yy < h; yy++) {
        for (var xx = 0; xx < w; xx++) {
          life[yy * w + xx] = ((xx + yy) / (w + h - 2)) * (1 - J) + Math.random() * J;
        }
      }
      // Diagonalstreifen: ein Zufallswert je Diagonale (x + y = konstant ist eine Linie im 45°-Winkel)
      bandLen = w + h;
      band = new Float32Array(bandLen);
      for (var b = 0; b < bandLen; b++) band[b] = Math.random();
    }
    resize();
    window.addEventListener("resize", resize);

    // Farben als 32-Bit-Wert (Bytefolge R, G, B, A auf gängigen Geräten): Lime = #B3CF38
    var BLACK = 0xFF000000, WHITE = 0xFFFFFFFF, LIME = 0xFF38CFB3, CLEAR = 0;

    var t0 = performance.now();
    var lastDraw = -1000;
    var done = false;
    var decodeQueued = false;
    var frameNo = 0;

    function colorOf(r) {
      return r < CONFIG.black ? BLACK : (r < CONFIG.black + CONFIG.white ? WHITE : LIME);
    }

    function draw(t) {
      frameNo++;
      // Einfahren: pIn von 0 bis 1, Zellen mit kleiner Reihenfolge sind zuerst da
      var pIn = t / CONFIG.inMs;
      pIn = pIn > 1 ? 1 : pIn;
      // Auflösungsfortschritt: 0 = volles Rauschen, 1 = alles frei
      var p = (t - CONFIG.noiseMs) / CONFIG.dissolveMs;
      p = p < 0 ? 0 : (p > 1 ? 1 : p);

      // Streifen wandern schräg (Richtung links oben) und würfeln sich zum Teil neu
      var shift = frameNo * CONFIG.drift;
      for (var b = 0; b < bandLen; b += 1) if (Math.random() < 0.18) band[b] = Math.random();
      var S = CONFIG.stripes;

      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          var i = y * w + x;
          if (life[i] < p || life[i] > pIn) { px[i] = CLEAR; continue; }   // noch nicht da oder schon "aus"
          var d = (x + y + shift) % bandLen;
          px[i] = colorOf(band[d] * S + Math.random() * (1 - S));
        }
      }
      // Diagonale Störstriche (nur im vollen Rauschen): kurze Linien im 45°-Winkel, schwarz oder weiss
      if (p < 0.5 && Math.random() < CONFIG.streaks) {
        var n = 1 + Math.floor(Math.random() * 3);
        for (var k = 0; k < n; k++) {
          var sx = Math.floor(Math.random() * w), sy = Math.floor(Math.random() * h);
          var len = 12 + Math.floor(Math.random() * 40);
          var c = Math.random() < 0.5 ? BLACK : WHITE;
          for (var s = 0; s < len; s++) {
            var xx = sx + s, yy = sy - s;          // nach rechts oben, 45°
            if (xx >= w || yy < 0) break;
            px[yy * w + xx] = c;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    function frame(now) {
      if (done) return;
      var t = skipped ? 1e9 : now - t0;
      if (!decodeQueued && t >= CONFIG.decodeAt) { decodeQueued = true; startDecode(); }
      if (t >= CONFIG.noiseMs + CONFIG.dissolveMs) { finish(); return; }
      if (now - lastDraw >= 1000 / CONFIG.fps) {
        lastDraw = now;
        draw(t);
      }
      requestAnimationFrame(frame);
    }

    function skip() { skipped = true; }
    var skipEvents = ["pointerdown", "keydown", "wheel", "touchstart"];
    skipEvents.forEach(function (e) { window.addEventListener(e, skip, { passive: true }); });

    function finish() {
      if (done) return;
      done = true;
      skipEvents.forEach(function (e) { window.removeEventListener(e, skip); });
      window.removeEventListener("resize", resize);
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      noiseDone = true;
      startDecode();                 // falls noch nicht gestartet (Überspringen)
      if (skipped) root.classList.add("intro-skipped");
      endIfDone();
    }

    requestAnimationFrame(frame);
  }

  // Im <head> gibt es noch keinen <body>: warten, bis die Seite gelesen ist
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();

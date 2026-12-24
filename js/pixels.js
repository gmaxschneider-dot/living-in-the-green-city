/* ==========================================================================
   pixels.js: Pixelspur der Maus (Maus, Touch, Bewegung reduzieren)
   --------------------------------------------------------------------------
   MAUS (Normalfall)
   Ein unsichtbares Quadratraster liegt über der Seite. Fährt die Maus über eine
   Zelle, wird sie sofort markiert und bleibt GENAU 1 Sekunde markiert, dann
   verschwindet sie auf einen Schlag. Jede Zelle hat ihre eigene Uhr, die Zellen
   verschwinden also in derselben Reihenfolge und im selben Abstand, wie sie
   aufgetaucht sind.
   - Verankert: Das Raster hängt an der SEITE, nicht am Fenster. Beim Scrollen
     wandern die markierten Zellen mit dem Inhalt mit.
   - Tempo: Bei extrem schneller Mausbewegung bleiben einzelne Zellen unmarkiert
     (zufällig, je schneller desto mehr). Normales Tempo ergibt eine lückenlose Spur.

   TOUCH (Handy, Tablet)
   - Tippen und Ziehen markiert Zellen unter dem Finger.
   - Beim Scrollen wandert ein Punkt in sanften Wellen über die Seite und hinterlässt
     dieselbe 1-Sekunden-Spur. Keine Gerätesensoren.

   BEWEGUNG REDUZIEREN
   Keine animierte Spur. Stattdessen ein ruhiges, statisches Pixelbild (Platzhalter-
   Muster), verankert an der Seite.

   Wo etwas erscheint:
   - Screen 1 und Screen 2 (Einstieg): auf voller Breite
   - Lesebereich: nur in den freien Rändern, nie hinter der Textspalte
   - Footer: nirgends

   Farbe: Lime. Auf der Lime-Fläche von Screen 1 wäre Lime unsichtbar, dort ist es weiss.

   Performance: Die Spur zeichnet nur, solange Zellen leuchten. Danach ruht alles.
   ========================================================================== */
(function () {
  "use strict";

  // ---------- Einstellungen (hier ändern) ----------
  var CONFIG = {
    enabled: true,          // false = alles aus
    cell: 14,               // Zellgrösse in px (kleiner = feiner)
    lifetime: 1000,         // so lange (ms) bleibt eine Zelle markiert
    color: "#B3CF38",       // Lime
    colorOnLime: "#FFFFFF", // Farbe auf der Lime-Fläche von Screen 1
    maxGap: 100,            // Pause (ms) zwischen zwei Mausereignissen, ab der nicht mehr verbunden wird

    // Tempo-Streuung: Ab fastSpeed (px pro ms) fehlen einzelne Zellen zwischen zwei Mauspunkten,
    // bei fullSpeed fehlen maxSkip (0 bis 1) der Zellen. Normales Tempo: nichts fehlt.
    fastSpeed: 4,           // 4 px/ms = 4000 px/s
    fullSpeed: 10,
    maxSkip: 0.6,

    minMargin: 3,           // Lesebereich: Rand muss mind. so viele Zellen breit sein, sonst keine Spur
    scrollPath: true,       // Touch: wandernder Punkt beim Scrollen

    // Statisches Bild ("Bewegung reduzieren"): Muster aus Wertrauschen
    staticScale: 7,         // Grösse der Pixelfelder (in Zellen)
    staticThreshold: 0.8,   // höher = weniger Fläche (0.8 = ruhig, 0.7 = dicht)
    staticGrain: 0.12,      // Anteil zufällig fehlender Zellen (körnige Kanten)
    textGap: 1,             // Fliesstext, Teaser: mindestens so viele leere Zellen Abstand zum Text
    titleGap: 2             // Titel (Hero-Titel, Forschungsfrage): so viele leere Zellen Abstand (Bannmeile)
  };

  if (!CONFIG.enabled) return;

  var root = document.documentElement;
  var hero = document.querySelector(".hero");
  var screen1 = document.querySelector(".hero-screen--1");
  var page = document.querySelector(".page");
  var column = document.querySelector("main .column");

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var coarse = window.matchMedia("(pointer: coarse)");
  var mode = reduce.matches ? "static" : "live";

  // ---------- Zeichenfläche ----------
  var canvas = document.createElement("canvas");
  canvas.className = "pixel-trail";
  canvas.setAttribute("aria-hidden", "true");
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext("2d");

  var cols = 0, vw = 0, vh = 0;
  var lit = new Map();   // Zellnummer -> { t: Zeitpunkt (ms), c: Farbe }. Zeile zählt ab Seitenanfang.

  function scrollY() { return window.pageYOffset || 0; }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);   // scharf auf Retina, aber nicht unnötig teuer
    vw = window.innerWidth;
    vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(vw / CONFIG.cell);
    lit.clear();
    prevMouse = null;
    prevWander = null;
    render();
  }

  // ---------- Wo darf etwas erscheinen? ----------
  // Rechtecke einmal pro Ereignis messen (Fensterkoordinaten)
  // Sperrzonen: Rechtecke (Fensterkoordinaten), um die ein Rand von "gap" Zellen leer bleibt.
  // Titelzeilen werden eng um den Text gemessen (nicht um die ganze Zeilenbox).
  function textRect(el) {
    var r = document.createRange();
    r.selectNodeContents(el);
    return r.getBoundingClientRect();
  }
  function blockZones() {
    var z = [], i, els;
    els = document.querySelectorAll(".hero-title .line");
    for (i = 0; i < els.length; i++) z.push({ r: textRect(els[i]), gap: CONFIG.titleGap });
    els = document.querySelectorAll(".research-question .line");
    for (i = 0; i < els.length; i++) z.push({ r: textRect(els[i]), gap: CONFIG.titleGap });
    els = document.querySelectorAll(".scroll-arrow svg");   // nur die Grafik, nicht die grössere Klickfläche
    for (i = 0; i < els.length; i++) z.push({ r: els[i].getBoundingClientRect(), gap: CONFIG.textGap });
    // Fliesstext: Alle Abschnitte stehen im selben senkrechten Streifen wie die erste Spalte.
    // Darum zählt nur die waagrechte Lage, die Sperrzone reicht über die ganze Seitenhöhe.
    if (column) {
      var cr = column.getBoundingClientRect();
      var top = hero ? hero.getBoundingClientRect().bottom : -1e9;   // der Einstieg (Hero) ist ausgenommen
      z.push({ r: { left: cr.left, right: cr.right, top: top, bottom: 1e9 }, gap: CONFIG.textGap });
    }
    return z;
  }

  function snapshot() {
    return {
      hero: hero ? hero.getBoundingClientRect() : null,
      s1: screen1 ? screen1.getBoundingClientRect() : null,
      page: page ? page.getBoundingClientRect() : null,
      col: column ? column.getBoundingClientRect() : null,
      zones: blockZones()
    };
  }

  // Farbe für diesen Punkt (Fensterkoordinaten) oder null, wenn dort nichts sein soll
  function colorAt(x, y, g) {
    // Sperrzonen: Der Zellmittelpunkt muss mindestens gap + eine halbe Zelle vom Rechteck entfernt sein,
    // dann bleibt zwischen Zelle und Text garantiert mindestens "gap" ganze Zellen frei.
    for (var i = 0; i < g.zones.length; i++) {
      var z = g.zones[i], pad = (z.gap + 0.5) * CONFIG.cell;
      if (x > z.r.left - pad && x < z.r.right + pad && y > z.r.top - pad && y < z.r.bottom + pad) return null;
    }
    if (g.hero && y >= g.hero.top && y < g.hero.bottom) {
      var onLime = g.s1 && y >= g.s1.top && y < g.s1.bottom;
      return onLime ? CONFIG.colorOnLime : CONFIG.color;
    }
    if (g.page && y >= g.page.bottom) return null;   // Footer: nichts
    if (g.col) {
      var min = CONFIG.minMargin * CONFIG.cell;
      if (x < g.col.left && g.col.left < min) return null;      // Rand zu schmal (Handy)
      if (x > g.col.right && vw - g.col.right < min) return null;
    }
    return CONFIG.color;
  }

  // ---------- Zeichnen ----------
  function fillCells(each) {
    var size = CONFIG.cell, last = "";
    ctx.clearRect(0, 0, vw, vh);
    each(function (cx, cy, color, sy) {
      var y = Math.round(cy * size - sy);   // Seitenkoordinate -> Fenster: verankert an der Seite
      if (y + size <= 0 || y >= vh) return;
      if (color !== last) { ctx.fillStyle = color; last = color; }
      ctx.fillRect(cx * size, y, size, size);
    });
  }

  function drawLive() {
    var sy = scrollY();
    fillCells(function (put) {
      lit.forEach(function (v, k) {
        var cx = k % cols;
        put(cx, (k - cx) / cols, v.c, sy);
      });
    });
  }

  // Statisches Bild: ruhige Pixelfelder aus Wertrauschen, nur in den erlaubten Zonen
  function hash(x, y) {
    var h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function noise(x, y) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    var u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    var a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
  }

  function drawStatic() {
    var sy = scrollY(), g = snapshot(), size = CONFIG.cell;
    var r0 = Math.floor(sy / size), r1 = Math.floor((sy + vh) / size);
    fillCells(function (put) {
      for (var cy = r0; cy <= r1; cy++) {
        for (var cx = 0; cx < cols; cx++) {
          var x = (cx + 0.5) * size, y = (cy + 0.5) * size - sy;
          var c = colorAt(x, y, g);
          if (!c) continue;
          if (noise(cx / CONFIG.staticScale, cy / CONFIG.staticScale) < CONFIG.staticThreshold) continue;
          if (hash(cx + 7919, cy + 104729) < CONFIG.staticGrain) continue;
          put(cx, cy, c, sy);
        }
      }
    });
  }

  function render() {
    if (mode === "static") drawStatic(); else drawLive();
  }

  // ---------- Zellen markieren (Seitenkoordinaten: Spalte, Zeile ab Seitenanfang) ----------
  function light(cx, cy, t, g, sy) {
    if (cx < 0 || cx >= cols || cy < 0) return;
    var c = colorAt((cx + 0.5) * CONFIG.cell, (cy + 0.5) * CONFIG.cell - sy, g);
    if (c) lit.set(cx + cy * cols, { t: t, c: c });   // erneutes Überfahren startet die Sekunde neu
  }

  // Gerade Linie von Zelle zu Zelle, damit Bewegungen keine Lücken lassen. Die Zeit wird entlang
  // der Linie verteilt: Reihenfolge und Abstände bleiben erhalten. skip = Anteil der Zellen, die
  // dazwischen fehlen dürfen (nur bei extremem Tempo). Die Zielzelle wird immer markiert.
  function line(x0, y0, x1, y1, t0, t1, g, sy, skip) {
    var dx = x1 - x0, dy = y1 - y0;
    var n = Math.max(Math.abs(dx), Math.abs(dy));
    if (n === 0) { light(x1, y1, t1, g, sy); return; }
    for (var i = 0; i <= n; i++) {
      if (skip > 0 && i > 0 && i < n && Math.random() < skip) continue;
      light(Math.round(x0 + (dx * i) / n), Math.round(y0 + (dy * i) / n), t0 + ((t1 - t0) * i) / n, g, sy);
    }
  }

  // ---------- Animationsschleife: läuft nur, solange etwas leuchtet ----------
  var raf = 0;

  function tick() {
    raf = 0;
    var now = performance.now();
    // Abgelaufene Zellen verschwinden sofort, in der Reihenfolge ihres Auftauchens
    lit.forEach(function (v, k) {
      if (now - v.t >= CONFIG.lifetime) lit.delete(k);
    });
    drawLive();
    if (lit.size) raf = requestAnimationFrame(tick);
  }

  function start() {
    if (mode === "live" && !raf) raf = requestAnimationFrame(tick);
  }

  function clearAll() {
    lit.clear();
    prevMouse = null;
    prevWander = null;
    render();
  }

  // Bei offenem Menü (und kurz danach, solange die Seite zurückgleitet) keine Spur
  var menuSeen = false, menuClosedAt = 0;
  function blocked() {
    var now = performance.now();
    if (root.classList.contains("menu-open")) { menuSeen = true; return true; }
    if (menuSeen) { menuSeen = false; menuClosedAt = now; }
    return now - menuClosedAt < 600;
  }

  // ---------- Maus und Finger ----------
  var prevMouse = null;   // letzter Punkt: Fensterposition, Zelle (Seitenkoordinaten), Zeit

  function onPointer(e) {
    if (mode !== "live") return;
    if (blocked()) { prevMouse = null; return; }

    var now = performance.now();
    var t = isFinite(e.timeStamp) && Math.abs(e.timeStamp - now) < 1000 ? e.timeStamp : now;
    var sy = scrollY();
    var cx = Math.floor(e.clientX / CONFIG.cell);
    var cy = Math.floor((e.clientY + sy) / CONFIG.cell);
    var g = snapshot();

    if (prevMouse && t - prevMouse.t <= CONFIG.maxGap) {
      // Geschwindigkeit in px pro ms -> Anteil fehlender Zellen
      var dist = Math.hypot(e.clientX - prevMouse.px, e.clientY - prevMouse.py);
      var speed = dist / Math.max(t - prevMouse.t, 1);
      var skip = Math.min(Math.max((speed - CONFIG.fastSpeed) / (CONFIG.fullSpeed - CONFIG.fastSpeed), 0), 1) * CONFIG.maxSkip;
      line(prevMouse.cx, prevMouse.cy, cx, cy, prevMouse.t, t, g, sy, skip);
    } else {
      light(cx, cy, t, g, sy);
    }

    prevMouse = { px: e.clientX, py: e.clientY, cx: cx, cy: cy, t: t };
    start();
  }

  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("pointerdown", onPointer, { passive: true });   // Tippen
  document.documentElement.addEventListener("mouseleave", function () { prevMouse = null; });

  // ---------- Touch: wandernder Punkt beim Scrollen ----------
  var prevWander = null;

  function wander() {
    var sy = scrollY(), now = performance.now();
    var x = vw * (0.5 + 0.4 * Math.sin(sy / 170));   // sanfte Wellen, abhängig von der Scrollposition
    var y = vh * 0.55;
    var cx = Math.floor(x / CONFIG.cell);
    var cy = Math.floor((y + sy) / CONFIG.cell);
    var g = snapshot();

    // Nur kurze Strecken verbinden (ein Sprung per Menü soll keine endlose Linie ziehen)
    if (prevWander && Math.abs(sy - prevWander.sy) <= 400 && now - prevWander.t <= 200) {
      line(prevWander.cx, prevWander.cy, cx, cy, prevWander.t, now, g, sy, 0);
    } else {
      light(cx, cy, now, g, sy);
    }
    prevWander = { cx: cx, cy: cy, sy: sy, t: now };
    start();
  }

  // ---------- Scrollen ----------
  var scrollQueued = false;
  window.addEventListener("scroll", function () {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(function () {
      scrollQueued = false;
      if (mode === "static") drawStatic();                         // statisches Bild wandert mit der Seite
      else if (coarse.matches && CONFIG.scrollPath && !blocked()) wander();   // Live: die Schleife zeichnet selbst
    });
  }, { passive: true });

  // ---------- Übrige Ereignisse ----------
  document.addEventListener("menu:open", clearAll);
  document.addEventListener("visibilitychange", function () { if (document.hidden) clearAll(); });
  window.addEventListener("resize", resize);

  // Wechselt die Systemeinstellung "Bewegung reduzieren" während die Seite offen ist
  function onReduceChange() {
    mode = reduce.matches ? "static" : "live";
    clearAll();
  }
  if (reduce.addEventListener) reduce.addEventListener("change", onReduceChange);
  else if (reduce.addListener) reduce.addListener(onReduceChange);

  resize();
})();

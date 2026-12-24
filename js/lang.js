/* ==========================================================================
   lang.js: Sprachumschaltung Englisch / Deutsch mit Pixel-Übergang
   --------------------------------------------------------------------------
   TEXTE
   Englisch steht normal im HTML. Deutsch steht am Ende derselben Datei im Block
   <template id="text-de">. Zusammen gehören Elemente mit demselben data-t="...".
   Beschriftungen von Menü und Drawer stehen in js/menu.js und js/sources.js (TEXT),
   deutsche Literaturangaben in data/sources.js (apaDe).

   WELCHE SPRACHE?
   1. ?lang=de oder ?lang=en in der Adresse   2. letzte Wahl (localStorage)   3. Englisch

   ÜBERGANG
   Lime-Pixel laufen diagonal von links oben über das Fenster. Sobald alles bedeckt ist,
   wechselt der Text, danach lösen sich die Pixel in derselben Richtung auf. Die Lesestelle
   bleibt stehen. "Bewegung reduzieren": sofortiger Wechsel.

   Nach jedem Wechsel gibt es das Ereignis "lang:change" (Menü, Drawer, Literaturliste hören darauf).
   Dieses Skript steht im <head>, Lang.init() wird am Ende des <body> aufgerufen.
   Ohne JavaScript gibt es keinen Schalter, die Seite ist dann Englisch.
   ========================================================================== */
(function () {
  "use strict";

  // ---------- Einstellungen (hier ändern) ----------
  var CONFIG = {
    cell: 28,          // Pixelgrösse des Übergangs in px
    inMs: 340,         // so lange läuft die Pixelfront ein
    holdMs: 60,        // so lange ist alles bedeckt (hier wechselt der Text)
    outMs: 400,        // so lange löst sie sich auf
    ragged: 0.35,      // Rand der Front: 0 = scharfe Diagonale, 1 = reiner Zufall
    accents: 0.05,     // Anteil weisser und schwarzer Pixel (je)
    readLine: 0.3      // Lesestelle: Höhe im Fenster (Anteil), die beim Wechsel stehen bleibt
  };
  var LANGS = ["en", "de"];
  var NAMES = { en: "English", de: "Deutsch" };
  var GROUP = { en: "Language", de: "Sprache" };
  var STORE = "lang";
  var MOBILE_MAX = 900;   // wie in js/menu.js
  var EDGE = 64;          // wie BUTTON_ZONE in js/menu.js: Höhe der Zone oben im Fenster (px)

  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  function valid(l) { return LANGS.indexOf(l) >= 0 ? l : null; }
  function stored() { try { return valid(localStorage.getItem(STORE)); } catch (e) { return null; } }
  function fromUrl() {
    var m = /[?&]lang=(\w+)/.exec(location.search);
    return m ? valid(m[1]) : null;
  }

  var current = fromUrl() || stored() || "en";
  // Sprache aus dem Link merken, damit sie auf der Literaturseite erhalten bleibt
  if (fromUrl()) { try { localStorage.setItem(STORE, current); } catch (e) { /* z. B. privater Modus */ } }
  // Deutsch: Text kurz zurückhalten, damit beim Laden kein Englisch aufblitzt (css/lang.css, mit Sicherheitsnetz)
  if (current !== "en") root.classList.add("lang-wait");
  root.lang = current;

  // ------------------------------------------------------------ Texte
  var english = null;   // Schlüssel -> englische Fassung, beim ersten Wechsel aus der Seite gelesen
  var german = null;    // Schlüssel -> Element aus <template id="text-de">

  function load() {
    if (german) return;
    german = {}; english = {};
    var tpl = document.getElementById("text-de");
    if (!tpl) return;
    tpl.content.querySelectorAll("[data-t]").forEach(function (el) { german[el.getAttribute("data-t")] = el; });
    document.querySelectorAll("[data-t]").forEach(function (el) {
      english[el.getAttribute("data-t")] = { html: el.innerHTML, menu: el.getAttribute("data-menu-label") };
    });
    document.querySelectorAll("[data-t-label]").forEach(function (el) {
      english[el.getAttribute("data-t-label")] = { html: el.getAttribute("aria-label"), menu: null };
    });
  }

  function lookup(key) {
    var g = current === "de" && german[key];
    return g ? { html: g.innerHTML, menu: g.getAttribute("data-menu-label") } : english[key];
  }

  // Tauscht nur den INHALT der Elemente. Die Elemente selbst bleiben, damit Menü, Parallax usw. weiterlaufen.
  function applyTexts() {
    load();
    root.lang = current;
    document.querySelectorAll("[data-t]").forEach(function (el) {
      var t = lookup(el.getAttribute("data-t"));
      if (!t) return;
      el.innerHTML = t.html;
      if (t.menu) el.setAttribute("data-menu-label", t.menu); else el.removeAttribute("data-menu-label");
    });
    document.querySelectorAll("[data-t-label]").forEach(function (el) {
      var t = lookup(el.getAttribute("data-t-label"));
      if (t) el.setAttribute("aria-label", t.html);
    });
  }

  // ------------------------------------------------------------ Lesestelle halten
  // Merkt sich, welcher Absatz (und welcher Anteil davon) auf der Leselinie steht.
  function readingSpot() {
    var y = window.pageYOffset, vh = window.innerHeight;
    if (y < 4) return null;
    if (y >= root.scrollHeight - vh - 4) return { end: true };
    var line = vh * CONFIG.readLine, best = null;
    var els = document.querySelectorAll("main [data-t], main .refs li, .hero-screen");
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (r.top > line) break;
      best = { el: els[i], top: r.top, part: r.height ? Math.min((line - r.top) / r.height, 1) : 0 };
    }
    if (!best) return null;
    // Titel oder Einstieg: Oberkante festhalten. Absatz: dieselbe Stelle im Absatz festhalten.
    if (/^H\d$/.test(best.el.tagName) || best.el.classList.contains("hero-screen")) best.part = 0;
    else best.top = line;
    return best;
  }
  function restore(spot) {
    if (!spot) return;
    var to;
    if (spot.end) to = root.scrollHeight;
    else {
      var r = spot.el.getBoundingClientRect();
      to = window.pageYOffset + r.top + r.height * spot.part - spot.top;
    }
    window.scrollTo({ top: to, behavior: "instant" });
  }

  // ------------------------------------------------------------ Wechsel
  function swap(to) {
    var spot = readingSpot();
    root.style.overflowAnchor = "none";      // der Browser soll nicht zusätzlich korrigieren
    current = to;
    applyTexts();
    updateSwitches();
    document.dispatchEvent(new CustomEvent("lang:change"));
    window.dispatchEvent(new Event("resize"));   // Höhen haben sich geändert: alle Skripte messen neu
    restore(spot);
    requestAnimationFrame(function () { root.style.overflowAnchor = ""; });
  }

  function remember(l) {
    try { localStorage.setItem(STORE, l); } catch (e) { /* z. B. privater Modus */ }
    // Adresse anpassen, damit ein kopierter Link dieselbe Sprache öffnet
    try {
      var url = new URL(location.href);
      if (l === "en") url.searchParams.delete("lang"); else url.searchParams.set("lang", l);
      history.replaceState(history.state, "", url);
    } catch (e) { /* file:// erlaubt das nicht überall */ }
  }

  var wanted = current, running = false;

  function set(l) {
    if (!valid(l) || l === wanted) return;
    wanted = l;
    remember(l);
    updateSwitches();                        // Schalter reagiert sofort, der Text folgt
    if (running) return;                     // laufender Übergang nimmt die neue Wahl mit
    if (reduce.matches || document.hidden) { swap(l); return; }
    wipe();
  }

  function wipe() {
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d");
    if (!ctx) { swap(wanted); return; }
    running = true;
    canvas.className = "lang-wipe";
    canvas.setAttribute("aria-hidden", "true");
    var w = canvas.width = Math.ceil(window.innerWidth / CONFIG.cell);
    var h = canvas.height = Math.ceil(window.innerHeight / CONFIG.cell);
    canvas.style.width = w * CONFIG.cell + "px";
    canvas.style.height = h * CONFIG.cell + "px";
    document.body.appendChild(canvas);

    // Jede Zelle: Zeitpunkt entlang der Diagonale (0 bis 1) und Farbe
    var cells = [], x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var c = Math.random();
      cells.push({
        x: x, y: y,
        at: ((x + y) / Math.max(w + h - 2, 1)) * (1 - CONFIG.ragged) + Math.random() * CONFIG.ragged,
        color: c < CONFIG.accents ? "#FFFFFF" : (c < CONFIG.accents * 2 ? "#000000" : "#B3CF38")
      });
    }
    function draw(from, to) {                // sichtbar sind Zellen mit from <= at <= to
      ctx.clearRect(0, 0, w, h);
      cells.forEach(function (k) {
        if (k.at < from || k.at > to) return;
        ctx.fillStyle = k.color;
        ctx.fillRect(k.x, k.y, 1, 1);
      });
    }

    var t0 = performance.now(), phase = "in";
    function frame(now) {
      var t = now - t0;
      if (phase === "in") {
        draw(0, Math.max(t, 0) / CONFIG.inMs);
        if (t >= CONFIG.inMs) phase = "swap";
      } else if (phase === "swap") {         // ein Bild später: alles ist sicher bedeckt
        try { if (wanted !== current) swap(wanted); }
        finally { phase = "out"; t0 = performance.now() + CONFIG.holdMs; }
      } else {
        var p = Math.max(t, 0) / CONFIG.outMs;
        draw(p, 2);
        if (p >= 1) {
          canvas.remove();
          running = false;
          if (wanted !== current) wipe();    // während des Auflösens nochmals umgeschaltet
          return;
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------ Schalter
  var switches = [];

  function createSwitch(cls) {
    var box = document.createElement("div");
    box.className = "lang-switch " + cls;
    box.setAttribute("role", "group");
    LANGS.forEach(function (l) {
      var b = document.createElement("button");
      b.type = "button";
      b.lang = l;
      b.setAttribute("data-lang", l);
      b.setAttribute("aria-label", l.toUpperCase() + ", " + NAMES[l]);
      b.textContent = l.toUpperCase();
      b.addEventListener("click", function () { set(l); });
      box.appendChild(b);
    });
    switches.push(box);
    updateSwitches();
    return box;
  }
  function updateSwitches() {
    switches.forEach(function (box) {
      box.setAttribute("aria-label", GROUP[wanted]);
      box.querySelectorAll("button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === wanted));
      });
    });
  }

  // Wann ist der fixierte Schalter sichtbar?
  // - Titelbild: nie. Er erscheint mit der Forschungsfrage, zusammen mit dem Menü-Knopf.
  // - Handy: im Lesetext ausgeblendet, er stünde dort über dem Text. Der Schalter im Menü bleibt.
  function watchScroll(box) {
    var screen1 = document.querySelector(".hero-screen--1");
    var text = document.getElementById("problem");
    if (!screen1) return;                    // Literaturseite: immer sichtbar
    function update() {
      var onTitle = screen1.getBoundingClientRect().bottom > EDGE;
      var overText = window.innerWidth <= MOBILE_MAX && text && text.getBoundingClientRect().top < EDGE;
      box.classList.toggle("is-hidden", onTitle || overText);
    }
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  function init() {
    if (current !== "en") applyTexts();
    root.classList.remove("lang-wait");
    var box = createSwitch("lang-switch--fixed");
    watchScroll(box);                        // zuerst: so blitzt der Schalter auf dem Titelbild nie auf
    document.body.insertBefore(box, document.body.firstChild);
  }

  window.Lang = {
    init: init,
    set: set,
    get: function () { return current; },
    createSwitch: createSwitch,
    // Literaturangabe in der aktuellen Sprache
    apa: function (s) { return current === "de" && s.apaDe ? s.apaDe : s.apa; }
  };
})();

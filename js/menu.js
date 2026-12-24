/* ==========================================================================
   menu.js: Seitenmenü von rechts, Verschiebung der Seite, Positionsanzeige
   --------------------------------------------------------------------------
   Das Menü baut sich selbst aus den Überschriften im Haupttext:
     <h2>  -> Hauptpunkt     <h3> -> Unterpunkt (eingerückt)     <h4> nie.
   Kürzere Menü-Beschriftung: Attribut data-menu-label am h2/h3.
   Neue Unterabschnitte erscheinen also automatisch im Menü.

   Ohne JavaScript gibt es keinen Menü-Knopf; die Seite bleibt normal lesbar.
   ========================================================================== */
(function () {
  "use strict";

  // ---------- Beschriftungen der Oberfläche (an EINER Stelle, je Sprache) ----------
  var TEXTS = {
    en: { open: "Menu", close: "Close", start: "Start", references: "References", navLabel: "Sections" },
    de: { open: "Menü", close: "Schliessen", start: "Start", references: "Literatur", navLabel: "Abschnitte" }
  };
  var TEXT = TEXTS[window.Lang ? Lang.get() : "en"];

  var MOBILE_MAX = 900;   // bis zu dieser Fensterbreite überlagert das Menü die Seite
  var BUTTON_ZONE = 64;   // Der Knopf erscheint, sobald der erste Screen (Titel) weniger als so viele px
                          // vom oberen Fensterrand entfernt endet, also sobald oben Weiss auftaucht
  var SCROLL_STEP = 4;    // Handy: so viele px Scrollen zählen als "rauf" oder "runter"
  var COLUMN_GAP = 24;    // die Textspalte bleibt mindestens so weit (px) vom linken Rand

  var root = document.documentElement;
  var main = document.querySelector("main");
  if (!main) return;

  // ---------- 1. Menüpunkte aus den Überschriften sammeln ----------
  var items = [];
  items.push({ label: TEXT.start, href: "#top", level: 1, num: "", target: document.getElementById("top") });

  var chapter = 0;   // zählt die Hauptabschnitte (h2) für die Nummern im Menü: 01, 02, ...
  main.querySelectorAll("h2, h3").forEach(function (h) {
    var section = h.closest("section");
    if (!section || !section.id) return;
    if (h.tagName === "H2") chapter++;
    items.push({
      heading: h,
      label: h.getAttribute("data-menu-label") || h.textContent.trim(),
      href: "#" + section.id,
      level: h.tagName === "H3" ? 2 : 1,
      num: h.tagName === "H2" ? (chapter < 10 ? "0" : "") + chapter : "",
      target: section
    });
  });

  // ---------- 2. Menü, Knopf und Klickfläche bauen ----------
  var button = document.createElement("button");
  button.type = "button";
  button.className = "menu-button is-hidden";   // updateButton() blendet ihn ein; so blitzt er beim Laden nicht auf
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "site-menu");
  button.setAttribute("aria-label", TEXT.open);

  // Hamburger: drei gerade Striche. Offen: ein Kreuz aus zwei Strichen.
  // Welches Icon sichtbar ist, entscheidet menu.css über aria-expanded.
  function makeIcon(cls, pathData) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", cls);
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    var p = document.createElementNS(ns, "path");
    p.setAttribute("d", pathData);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2");
    svg.appendChild(p);
    return svg;
  }
  button.appendChild(makeIcon("icon-burger", "M2 6H22M2 12H22M2 18H22"));
  button.appendChild(makeIcon("icon-close", "M4 4L20 20M20 4L4 20"));

  var menu = document.createElement("nav");
  menu.id = "site-menu";
  menu.className = "menu";
  menu.setAttribute("aria-label", TEXT.navLabel);
  menu.setAttribute("inert", "");   // geschlossen: Links nicht per Tab erreichbar

  var list = document.createElement("ul");
  items.forEach(function (it) {
    var li = document.createElement("li");
    if (it.level === 2) li.className = "menu-sub";
    var a = document.createElement("a");
    a.href = it.href;
    if (it.level === 1) {
      var num = document.createElement("span");
      num.textContent = it.num;
      num.setAttribute("aria-hidden", "true");
      a.appendChild(num);
    }
    it.text = document.createTextNode(it.label);
    a.appendChild(it.text);
    li.appendChild(a);
    list.appendChild(li);
    it.link = a;
  });

  // Verweis auf die Bibliografie-Unterseite (normaler Link, kein Sprung auf der Seite)
  var refLi = document.createElement("li");
  refLi.className = "menu-external";
  var refA = document.createElement("a");
  refA.href = "bibliography.html";
  refA.appendChild(document.createElement("span"));
  var refText = document.createTextNode(TEXT.references);
  refA.appendChild(refText);
  refLi.appendChild(refA);
  list.appendChild(refLi);

  menu.appendChild(list);
  if (window.Lang) menu.appendChild(Lang.createSwitch("lang-switch--menu"));   // EN / DE auch im Menü

  var scrim = document.createElement("div");
  scrim.className = "menu-scrim";
  scrim.setAttribute("aria-hidden", "true");

  // Knopf und Menü stehen am ANFANG des Dokuments, damit sie in der Tab-Reihenfolge zuerst kommen
  // (sonst müsste man sich erst durch alle Quellenlinks tabben). Sichtbar sind sie trotzdem fixiert oben rechts.
  var firstNode = document.body.firstChild;
  document.body.insertBefore(button, firstNode);
  document.body.insertBefore(menu, firstNode);
  document.body.insertBefore(scrim, firstNode);

  // ---------- 3. Verschiebung berechnen ----------
  // Ziel: Die Textspalte bleibt komplett sichtbar. Beispiel 1280 px: Spalte 640 px,
  // linker Rand 320 px. Das Menü ist 300 px breit, die Seite wandert um
  // min(300, 320 - 24) = 296 px nach links. Reicht der Platz nicht (kleine Fenster),
  // gibt die Funktion 0 zurück und das Menü überlagert die Seite.
  function computeShift() {
    var vw = root.clientWidth;
    if (vw <= MOBILE_MAX) return 0;

    var column = main.querySelector(".column");
    if (!column) return 0;

    var menuW = menu.offsetWidth;
    var colW = column.offsetWidth;
    var colLeft = (vw - colW) / 2;           // Spalte ist zentriert
    var colRight = colLeft + colW;

    var maxShift = colLeft - COLUMN_GAP;     // so weit darf die Seite höchstens wandern
    var needed = colRight + menuW - vw;      // so weit muss sie wandern, damit das Menü den Text nicht deckt

    if (maxShift <= 0 || needed > maxShift) return 0;   // zu eng: überlagern
    return Math.min(menuW, maxShift);
  }

  // ---------- 4. Öffnen und Schliessen ----------
  var isOpen = false;

  function setShift() {
    var shift = computeShift();
    root.style.setProperty("--menu-shift", shift + "px");
    root.classList.toggle("menu-shifts", shift > 0);
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    setShift();
    root.classList.add("menu-open");
    menu.removeAttribute("inert");
    button.setAttribute("aria-expanded", "true");
    button.setAttribute("aria-label", TEXT.close);

    // Es ist immer nur eines von beiden offen (Menü oder Quellen-Drawer).
    // Der Drawer (Schritt 3) hört auf dieses Ereignis und schliesst sich.
    updateButton();
    document.dispatchEvent(new CustomEvent("menu:open"));

    var current = menu.querySelector("a.is-active") || menu.querySelector("a");
    if (current) current.focus({ preventScroll: true });
  }

  function close(returnFocus) {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove("menu-open");
    menu.setAttribute("inert", "");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", TEXT.open);
    updateButton();
    if (returnFocus) button.focus({ preventScroll: true });
  }

  button.addEventListener("click", function () {
    if (isOpen) close(true); else open();
  });

  // Klick auf einen Menüpunkt: Der Browser springt (sanft) zum Abschnitt, das Menü schliesst sich.
  menu.addEventListener("click", function (e) {
    if (e.target.closest("a")) close(false);
  });

  // Klick auf den freien Seitenbereich schliesst das Menü
  scrim.addEventListener("click", function () { close(false); });

  // Wandert der Fokus per Tab aus dem Menü hinaus, schliesst sich das Menü
  menu.addEventListener("focusout", function (e) {
    var next = e.relatedTarget;
    if (isOpen && next && !menu.contains(next) && next !== button) close(false);
  });

  // Escape schliesst das Menü
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isOpen) close(true);
  });

  // Öffnet der Quellen-Drawer, schliesst sich das Menü
  document.addEventListener("drawer:open", function () { close(false); });

  // Sprache gewechselt (js/lang.js): Beschriftungen neu setzen
  document.addEventListener("lang:change", function () {
    TEXT = TEXTS[Lang.get()];
    items.forEach(function (it) {
      var h = it.heading;
      it.text.nodeValue = h ? (h.getAttribute("data-menu-label") || h.textContent.trim()) : TEXT.start;
    });
    refText.nodeValue = TEXT.references;
    menu.setAttribute("aria-label", TEXT.navLabel);
    button.setAttribute("aria-label", isOpen ? TEXT.close : TEXT.open);
  });

  // Fenstergrösse geändert, während das Menü offen ist: Verschiebung neu berechnen
  window.addEventListener("resize", function () { if (isOpen) setShift(); });

  // ---------- 4b. Sichtbarkeit des Menü-Knopfs ----------
  // - Im Einstieg (erster Screen mit dem Titel) gibt es den Knopf noch nicht.
  // - Auf dem Handy (schmal oder Touch) verschwindet er beim Runterscrollen und kommt beim
  //   Raufscrollen zurück. Bei offenem Menü ist er immer da.
  var screen1 = document.querySelector(".hero-screen--1");
  var compact = window.matchMedia("(max-width: " + MOBILE_MAX + "px), (pointer: coarse)");
  var lastY = window.pageYOffset;
  var away = false;

  function updateButton() {
    var y = window.pageYOffset;
    if (compact.matches) {
      if (y > lastY + SCROLL_STEP) { away = true; lastY = y; }
      else if (y < lastY - SCROLL_STEP) { away = false; lastY = y; }
    } else {
      away = false;
      lastY = y;
    }
    var inHero = screen1 && screen1.getBoundingClientRect().bottom > BUTTON_ZONE;
    button.classList.toggle("is-hidden", !isOpen && (inHero || away));
  }

  // ---------- 5. Positionsanzeige: wo bin ich gerade? ----------
  // Aktiv ist der letzte Abschnitt, dessen Oberkante die 40-%-Linie des Fensters passiert hat.
  var ticking = false;

  function updateActive() {
    ticking = false;
    updateButton();
    var line = window.innerHeight * 0.4;
    var current = 0;
    items.forEach(function (it, i) {
      if (it.target && it.target.getBoundingClientRect().top <= line) current = i;
    });
    items.forEach(function (it, i) {
      var active = i === current;
      it.link.classList.toggle("is-active", active);
      if (active) it.link.setAttribute("aria-current", "location");
      else it.link.removeAttribute("aria-current");
    });
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateActive);
    }
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  updateActive();
})();

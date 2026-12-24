/* ==========================================================================
   sources.js: Quellen-Drawer (öffnet sich beim Klick auf einen Quellenverweis)
   --------------------------------------------------------------------------
   Liest window.SOURCES aus data/sources.js (muss VOR dieser Datei geladen sein).
   Verhalten:
   - Klick auf <a class="cite" data-source="ID"> öffnet den Drawer. Ohne JavaScript
     führt derselbe Link auf bibliography.html#ID.
   - Breiter Bildschirm: Der Drawer gleitet von links in den freien Rand, auf Höhe
     der angeklickten Stelle. Der Text wird NICHT verschoben.
   - Schmaler Bildschirm, zu wenig Rand oder Quelle im Einstieg: Der Drawer erscheint
     als Panel von unten. Die angeklickte Stelle wird bei Bedarf darüber gescrollt.
   - Schliessen: Escape, Klick daneben, Kreuz. Der Fokus geht zur Quelle zurück.
   - Es ist immer nur eines offen: Menü oder Drawer (Ereignisse menu:open / drawer:open).
   ========================================================================== */
(function () {
  "use strict";

  var data = window.SOURCES;
  var main = document.querySelector("main");
  if (!data || !main) return;   // ohne Daten bleiben die Links normale Links

  // ---------- Beschriftungen der Oberfläche (an EINER Stelle, je Sprache) ----------
  var TEXTS = {
    en: { close: "Close", region: "Source details", inBibliography: "Open in bibliography" },
    de: { close: "Schliessen", region: "Angaben zur Quelle", inBibliography: "In der Literaturliste öffnen" }
  };

  var MOBILE_MAX = 900;   // bis zu dieser Fensterbreite immer Panel von unten
  var SIDE_GAP = 16;      // Abstand zwischen Drawer und Textspalte (px)
  var SIDE_MIN = 260;     // schmaler darf der seitliche Drawer nicht werden
  var SIDE_MAX = 330;     // und nicht breiter

  // Beim Scrollen verschwindet der Drawer von selbst: so viele ms nach Beginn des Scrollens.
  // Kurz nach dem Öffnen wird nicht gezählt (das automatische Hochscrollen im Panel von unten).
  var SCROLL_CLOSE_MS = 1500;
  var SCROLL_GRACE_MS = 900;

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---------- Quellen nach ID ablegen ----------
  var byId = {};
  data.forEach(function (s) { byId[s.id] = s; });

  // ---------- Drawer bauen ----------
  var drawer = document.createElement("aside");
  drawer.className = "source-drawer";
  drawer.id = "source-drawer";
  drawer.tabIndex = -1;
  drawer.setAttribute("inert", "");   // geschlossen: nicht fokussierbar

  var head = document.createElement("div");
  head.className = "source-head";

  var closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "source-close";
  closeBtn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M4 4L20 20M20 4L4 20" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

  head.appendChild(closeBtn);

  var apa = document.createElement("p");
  apa.className = "source-apa";

  var link = document.createElement("a");
  link.className = "source-link";
  link.rel = "noopener noreferrer";
  link.target = "_blank";

  var bib = document.createElement("a");
  bib.className = "source-bib";
  var bibText = document.createElement("span");
  bib.innerHTML =
    ' <svg viewBox="0 0 28 16" aria-hidden="true" focusable="false">' +
    '<path d="M0 8H25M17 1L26 8L17 15" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

  bib.insertBefore(bibText, bib.firstChild);

  function setTexts() {
    var t = TEXTS[window.Lang ? Lang.get() : "en"];
    drawer.setAttribute("aria-label", t.region);
    closeBtn.setAttribute("aria-label", t.close);
    bibText.textContent = t.inBibliography;
  }
  setTexts();

  drawer.appendChild(head);
  drawer.appendChild(apa);
  drawer.appendChild(link);
  drawer.appendChild(bib);
  document.body.appendChild(drawer);

  // ---------- Inhalt füllen ----------
  function fill(s) {
    apa.textContent = window.Lang ? Lang.apa(s) : s.apa;

    // DOI hat Vorrang vor der URL. Quellen ohne Link (z. B. Kohli, 2025) zeigen keinen.
    var href = s.doi ? "https://doi.org/" + s.doi : (s.url || "");
    if (href) {
      link.hidden = false;
      link.href = href;
      link.textContent = href;
    } else {
      link.hidden = true;
      link.removeAttribute("href");
      link.textContent = "";
    }
    bib.href = "bibliography.html#" + s.id;
  }

  // ---------- Position ----------
  // Platz im linken Rand (px). 0 = zu wenig Platz oder kleines Fenster.
  function sideSpace() {
    var vw = root.clientWidth;
    var column = main.querySelector(".column");
    if (!column || vw <= MOBILE_MAX) return 0;
    var space = (vw - column.offsetWidth) / 2 - SIDE_GAP;
    return space >= SIDE_MIN ? Math.min(space, SIDE_MAX) : 0;
  }

  var active = null;   // aktuell angeklickter Quellenverweis

  function place(cite) {
    // Im Einstieg (Teaser) steht der Text ganz links, dort würde ein seitlicher Drawer ihn verdecken.
    var inHero = !!cite.closest(".hero");
    var side = inHero ? 0 : sideSpace();

    drawer.classList.toggle("is-side", side > 0);
    drawer.classList.toggle("is-bottom", side === 0);

    if (side > 0) {
      drawer.style.width = side + "px";
      var rect = cite.getClientRects()[0] || cite.getBoundingClientRect();
      var h = drawer.offsetHeight;
      // Mindestens 72 px von oben: dort sitzt der Sprachschalter (css/lang.css).
      // Auf Höhe der Stelle, beim Öffnen immer komplett im Fenster. Danach bleibt der Drawer an dieser
      // Stelle der SEITE verankert (position: absolute, siehe drawer.css): Beim Scrollen wandert er mit
      // dem Text mit, bis er wie bisher nach kurzer Zeit ausgeblendet wird.
      var viewTop = Math.max(72, Math.min(rect.top - 8, window.innerHeight - h - 16));
      drawer.style.top = (viewTop + window.pageYOffset) + "px";
    } else {
      drawer.style.width = "";
      drawer.style.top = "";
    }
  }

  // Panel von unten: Stelle bei Bedarf über das Panel scrollen, damit sie lesbar bleibt
  function keepVisible(cite) {
    if (!drawer.classList.contains("is-bottom")) return;
    var rect = cite.getBoundingClientRect();
    var limit = window.innerHeight - drawer.offsetHeight - 24;
    if (rect.bottom > limit) {
      window.scrollBy({ top: rect.bottom - limit, behavior: reduceMotion.matches ? "auto" : "smooth" });
    }
  }

  // ---------- Öffnen und Schliessen ----------
  function isOpen() { return drawer.classList.contains("is-open"); }

  var openedAt = 0;
  var scrollTimer = 0;

  function open(cite, s) {
    document.dispatchEvent(new CustomEvent("drawer:open"));   // schliesst das Menü
    if (active) active.removeAttribute("aria-expanded");
    active = cite;
    cite.setAttribute("aria-expanded", "true");

    fill(s);
    place(cite);
    drawer.removeAttribute("inert");
    drawer.classList.add("is-open");
    openedAt = performance.now();
    drawer.focus({ preventScroll: true });
    keepVisible(cite);
  }

  function close(returnFocus) {
    if (!isOpen()) return;
    drawer.classList.remove("is-open");
    drawer.setAttribute("inert", "");
    clearTimeout(scrollTimer);
    scrollTimer = 0;
    if (active) {
      active.removeAttribute("aria-expanded");
      if (returnFocus) active.focus({ preventScroll: true });
      active = null;
    }
  }

  // ---------- Ereignisse ----------
  document.addEventListener("click", function (e) {
    var cite = e.target.closest && e.target.closest("a.cite");

    if (cite) {
      var s = byId[cite.getAttribute("data-source")];
      // Mit Strg/Cmd/Shift oder unbekannter ID: normaler Link auf die Bibliografie
      if (!s || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      if (active === cite && isOpen()) close(false);   // zweiter Klick auf dieselbe Stelle: schliessen
      else open(cite, s);
      return;
    }

    // Klick daneben schliesst
    if (isOpen() && !drawer.contains(e.target)) close(false);
  });

  // Scrollt man bei offenem Drawer, schliesst er sich nach SCROLL_CLOSE_MS
  window.addEventListener("scroll", function () {
    if (!isOpen() || scrollTimer) return;
    if (performance.now() - openedAt < SCROLL_GRACE_MS) return;
    scrollTimer = setTimeout(function () { scrollTimer = 0; close(false); }, SCROLL_CLOSE_MS);
  }, { passive: true });

  closeBtn.addEventListener("click", function () { close(true); });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isOpen()) close(true);

    // Tab am Ende (oder Shift+Tab am Anfang) des Drawers: Drawer schliesst, Fokus geht zur Quelle zurück.
    // So bleibt man beim Tabben im Text und landet nicht irgendwo am Seitenende.
    if (e.key === "Tab" && isOpen() && drawer.contains(document.activeElement)) {
      var stops = [closeBtn, link, bib].filter(function (el) { return !el.hidden; });
      var now = document.activeElement;
      var atEnd = !e.shiftKey && now === stops[stops.length - 1];
      var atStart = e.shiftKey && (now === drawer || now === stops[0]);
      if (atEnd || atStart) {
        e.preventDefault();
        close(true);
      }
    }
  });

  // Öffnet das Menü, schliesst sich der Drawer
  document.addEventListener("menu:open", function () { close(false); });

  // Sprache gewechselt (js/lang.js): schliessen, die angeklickte Stelle gibt es so nicht mehr
  document.addEventListener("lang:change", function () { close(false); setTexts(); });

  // Fenstergrösse geändert: einfach schliessen (die Position würde nicht mehr stimmen)
  window.addEventListener("resize", function () { close(false); });
})();

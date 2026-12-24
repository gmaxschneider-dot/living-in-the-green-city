/* ==========================================================================
   bibliography.js: baut die Literaturliste auf bibliography.html
   --------------------------------------------------------------------------
   Liest window.SOURCES aus data/sources.js (die einzige Datenquelle für alle
   Quellen) und schreibt die Einträge in die beiden Listen der Seite.
   Reihenfolge = Reihenfolge in data/sources.js.
   ========================================================================== */
(function () {
  "use strict";

  var sources = window.SOURCES || [];

  // Link-Adresse eines Eintrags: DOI hat Vorrang, sonst die URL
  function linkOf(s) {
    if (s.doi) return "https://doi.org/" + s.doi;
    if (s.url) return s.url;
    return "";
  }

  // Literaturangabe in der gewählten Sprache
  function apaOf(s) { return window.Lang ? Lang.apa(s) : s.apa; }

  // Einen Eintrag als <li> bauen. Textinhalt wird mit textContent gesetzt (kein HTML-Einschleusen).
  function buildItem(s) {
    var li = document.createElement("li");
    li.id = s.id;                                  // Anker: bibliography.html#ID

    var text = document.createTextNode(apaOf(s));
    li.appendChild(text);
    // Sprache gewechselt (js/lang.js): nur den Text tauschen, der Eintrag (und seine Markierung) bleibt
    document.addEventListener("lang:change", function () { text.nodeValue = apaOf(s); });

    var href = linkOf(s);
    if (href) {
      li.appendChild(document.createTextNode(" "));
      var a = document.createElement("a");
      a.href = href;
      a.textContent = href;
      a.rel = "noopener noreferrer";
      li.appendChild(a);
    }
    return li;
  }

  function fill(listId, group) {
    var list = document.getElementById(listId);
    if (!list) return;
    sources
      .filter(function (s) { return s.group === group; })
      .forEach(function (s) { list.appendChild(buildItem(s)); });
  }

  fill("refs-references", "references");
  fill("refs-legal", "legal");

  // Die Einträge entstehen erst jetzt. Falls die Adresse schon einen Anker enthält
  // (z. B. #rigolon-collins-2023), springen wir nachträglich dorthin.
  if (location.hash.length > 1) {
    var target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView({ behavior: "instant" });   // direkt hin, kein langes Gleiten über die ganze Liste
  }
})();

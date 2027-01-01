/* Vägvisare: offline-sökning i de 23 artiklarnas titlar och rubriker.
   Data: window.VV_RUBRIK_INDEX (assets/rubrik-index.js). Ingen nätverksåtkomst. Säker DOM. */
(function () {
  "use strict";
  var input = document.getElementById("vv-search");
  var out = document.getElementById("vv-search-results");
  var status = document.getElementById("vv-search-status");
  var index = window.VV_RUBRIK_INDEX || [];
  if (!input || !out || !status) return;

  function norm(s) {
    return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function link(href, text) {
    var a = document.createElement("a");
    a.href = href;
    a.textContent = text;
    return a;
  }

  function render() {
    var q = norm(input.value);
    out.replaceChildren();
    if (!q) {
      status.textContent = "Skriv ett ord för att söka i alla 23 artiklars titlar och rubriker. Utan sökord visas alla 23 artiklar nedan.";
      return;
    }
    var terms = q.split(" ").filter(Boolean);
    var hits = [];
    index.forEach(function (art) {
      var titleHay = norm(art.nr + " " + art.title + " " + art.subtitle);
      var matchedHeadings = (art.headings || []).filter(function (h) {
        var ht = norm(h.text);
        return terms.every(function (t) { return ht.indexOf(t) !== -1; });
      });
      var titleMatch = terms.every(function (t) { return titleHay.indexOf(t) !== -1; });
      if (titleMatch || matchedHeadings.length) {
        hits.push({ art: art, titleMatch: titleMatch, headings: matchedHeadings });
      }
    });
    status.textContent = hits.length + " av 23 artiklar har sökordet i titeln eller en rubrik.";
    if (!hits.length) {
      var li = el("li", "vv-empty", "Ingen artikel har det ordet i titeln eller rubrikerna. Prova wikins heltextsökning i sökfältet överst, som söker i hela texten.");
      out.appendChild(li);
      return;
    }
    hits.forEach(function (h) {
      var li = el("li", "vv-result");
      li.appendChild(link(h.art.file, h.art.title));
      if (h.art.subtitle) li.appendChild(el("div", "vv-sub", h.art.subtitle));
      if (h.headings.length) {
        var ul = el("ul", "vv-links");
        h.headings.forEach(function (hd) {
          var item = el("li");
          item.appendChild(link(h.art.file + (hd.id ? "#" + hd.id : ""), hd.text));
          ul.appendChild(item);
        });
        li.appendChild(ul);
      }
      out.appendChild(li);
    });
  }

  input.addEventListener("input", render);
  input.addEventListener("search", render);
})();

/* Fråga wikin: offline-sökning i ett förbyggt index av wikins avsnitt.
   Data: window.FRAGA_INDEX (assets/fraga-index.js), genererad ur wikins kapitel.
   Svaret är wikins egen text ordagrant. Ingen genererad text, ingen nätverksåtkomst, säker DOM. */
(function () {
  "use strict";
  var form = document.getElementById("fq-form");
  var input = document.getElementById("fq-input");
  var answer = document.getElementById("fq-answer");
  var index = window.FRAGA_INDEX || [];
  if (!form || !input || !answer) return;

  var STOP = ("och att det den som för med har inte om ett en är på av till från vid eller kan ska vi jag du ni man " +
    "hur vad vilken vilket vilka när var vart vem varför behöver behövs måste vill gör göra finns vara blir blev " +
    "vår vårt våra min mitt mina din ditt sina sin sitt sig de dem deras oss er ju så då än också även bara " +
    "mycket många mer mest lite per utan inom efter före under över mellan mot samt detta denna dessa här där " +
    "något någon några alla allt ingen inget enligt the ha få ges sker").split(" ");
  var STOPSET = {};
  STOP.forEach(function (w) { STOPSET[w] = true; });

  function norm(s) {
    return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  function words(s) {
    return norm(s).replace(/[^0-9a-zåäöéü]+/g, " ").split(" ").filter(Boolean);
  }

  function tokens(q) {
    var out = [];
    words(q).forEach(function (t) {
      if (STOPSET[t]) return;
      if (t.length < 3 && !/^[0-9]+$/.test(t)) return;
      if (out.indexOf(t) === -1) out.push(t);
    });
    return out;
  }

  /* Lätt svensk stamning: bestämd form, plural och genitiv. */
  function stem(t) {
    if (t.length < 5 || /^[0-9]+$/.test(t)) return t;
    var s = t.replace(/(arnas|ernas|ornas|anden|arna|erna|orna|ande|ens|ets)$/, "");
    if (s === t) s = t.replace(/(arna|erna|orna)$/, "");
    if (s === t) s = t.replace(/(ar|er|or|en|et)$/, "");
    if (s === t && /[^aeiouyåäö]en$/.test(t)) s = t.slice(0, -2);
    if (s === t) s = t.replace(/(na|a|e)$/, "");
    if (s.length < 4) s = t;
    return s;
  }

  function commonPrefix(a, b) {
    var n = 0;
    while (n < a.length && n < b.length && a.charAt(n) === b.charAt(n)) n++;
    return n;
  }

  /* Ett frågeord matchar ett ord i wikin om stammarna är lika, eller om den ena
     stammen inleder den andra (sammansatta ord som "dricksvatten"), eller om
     stammarna bara skiljer sig i ändelsen (t.ex. "rena" och "rening"). */
  function wordMatches(qStem, wStem) {
    if (qStem === wStem) return true;
    if (qStem.length >= 4 && wStem.length > qStem.length && wStem.indexOf(qStem) !== -1) return true;
    if (wStem.length >= 5 && qStem.length > wStem.length && qStem.indexOf(wStem) === 0) return true;
    var cp = commonPrefix(qStem, wStem);
    if (cp >= 4 && cp >= Math.ceil(0.7 * Math.max(qStem.length, wStem.length))) return true;
    return false;
  }

  function stemSet(text) {
    var set = {};
    words(text).forEach(function (w) {
      var s = stem(w);
      set[s] = (set[s] || 0) + 1;
      if (w !== s) set[w] = (set[w] || 0) + 1;
    });
    return set;
  }

  var docs = index.map(function (sec) {
    var body = (sec.blocks || []).map(function (b) { return b.t; }).join(" ");
    return {
      sec: sec,
      headSet: stemSet(sec.heading),
      chapSet: stemSet(sec.chapter),
      bodySet: stemSet(body),
      blockSets: (sec.blocks || []).map(function (b) { return stemSet(b.t); })
    };
  });

  /* Stark träff: samma stam eller stammen inleder ordet. Svag träff: stammen finns inuti ett sammansatt ord. */
  function strongHits(set, qStem) {
    var n = 0;
    for (var w in set) {
      if (w === qStem || (qStem.length >= 4 && w.length > qStem.length && w.indexOf(qStem) === 0)) n += set[w];
      else if (w !== qStem && wordMatches(qStem, w) && w.indexOf(qStem) !== 0 && w.indexOf(qStem) === -1) n += set[w];
    }
    return n;
  }

  function hitsIn(set, qStem) {
    var n = 0;
    for (var w in set) {
      if (wordMatches(qStem, w)) n += set[w];
    }
    return n;
  }

  /* Närhetsbonus: två av frågans ord står intill varandra (högst ett ord emellan)
     i rubriken eller i texten, t.ex. "liter/person/dygn" för frågan om mängd per dygn. */
  function nearBonus(text, stems) {
    if (stems.length < 2) return 0;
    var ws = words(text).map(stem);
    var bonus = 0;
    for (var i = 0; i < stems.length; i++) {
      for (var j = i + 1; j < stems.length; j++) {
        var found = false;
        for (var k = 0; k < ws.length && !found; k++) {
          var a = wordMatches(stems[i], ws[k]);
          var b = wordMatches(stems[j], ws[k]);
          if (!a && !b) continue;
          for (var m = k + 1; m <= k + 6 && m < ws.length; m++) {
            if ((a && wordMatches(stems[j], ws[m])) || (b && wordMatches(stems[i], ws[m]))) { found = true; break; }
          }
        }
        if (found) bonus++;
      }
    }
    return bonus;
  }

  var dfCache = {};
  function docFreq(qStem) {
    if (dfCache[qStem] !== undefined) return dfCache[qStem];
    var n = 0;
    docs.forEach(function (d) {
      if (hitsIn(d.headSet, qStem) || hitsIn(d.chapSet, qStem) || hitsIn(d.bodySet, qStem)) n++;
    });
    dfCache[qStem] = n;
    return n;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function sourceLink(sec) {
    var a = document.createElement("a");
    a.href = sec.file + (sec.anchor ? "#" + sec.anchor : "");
    var label;
    if (sec.nr === "0") label = "Wikins startsida · " + sec.heading;
    else if (sec.nr === "Verktyg") label = "Verktyg · " + sec.chapter + (sec.level > 1 ? " · " + sec.heading : "");
    else if (sec.level === 1) label = "Kap " + sec.nr + " · " + sec.chapter;
    else label = "Kap " + sec.nr + " · " + sec.heading;
    a.textContent = label;
    return a;
  }

  /* Klorinflagga: visas bara om två källor i wikin anger olika klorindoser.
     Doserna läses ur indexet (kapitel 3, avsnitt 3.3 och nödkortet i kapitel 18). */
  function klorinDoses() {
    var k3 = null, k18 = null;
    index.forEach(function (sec) {
      (sec.blocks || []).forEach(function (b) {
        if (sec.nr === "3" && sec.anchor === "3-3-vattenrening-steg-for-steg-och-metodjamforelse" && /droppar/i.test(b.t)) k3 = b.t;
        if (sec.nr === "18" && sec.anchor === "sec-nodkort" && /droppar/i.test(b.t) && /klorin|naocl/i.test(b.t)) k18 = b.t;
      });
    });
    return { k3: k3, k18: k18 };
  }

  function doseFor(text, interval) {
    if (!text) return null;
    var re = interval === "5-9"
      ? /5[–-]9\s*%[^=:]*?[=:]\s*(?:ca\s*)?(\d+(?:[–-]\d+)?)\s*droppar/i
      : /(?:vid\s*)?3[–-]4\s*%[^=:]*?[=:]?\s*(?:ca\s*)?(\d+(?:[–-]\d+)?)\s*droppar/i;
    var m = text.match(re);
    return m ? m[1].replace("-", "–") : null;
  }

  function klorinConflict() {
    var d = klorinDoses();
    if (!d.k3 || !d.k18) return null;
    var diffs = [];
    ["5-9", "3-4"].forEach(function (iv) {
      var a = doseFor(d.k3, iv);
      var b = doseFor(d.k18, iv);
      if (a && b && a !== b) diffs.push({ interval: iv, k3: a, k18: b });
      /* Nödkortet angav tidigare en dos för hela 3–5 % utan att skilja på intervallen. */
      if (iv === "5-9" && a && !b) {
        var m = d.k18.match(/3[–-]5\s*%[\s\S]*?(?:ca\s*)?(\d+(?:[–-]\d+)?)\s*droppar/i);
        if (m && m[1].replace("-", "–") !== a) diffs.push({ interval: "3–5", k3: a, k18: m[1] });
      }
    });
    return diffs.length ? { diffs: diffs, k3: d.k3, k18: d.k18 } : null;
  }

  function isKlorinQuestion(q) {
    var nq = norm(q);
    if (/klorin|naocl|hypoklorit|blekmedel/.test(nq)) return true;
    if (/vattenrening/.test(nq) || (/\bren\w*/.test(nq) && /vatten/.test(nq))) return true;
    return false;
  }

  function showMissing() {
    answer.replaceChildren();
    var box = el("div", "fq-missing");
    box.appendChild(el("p", "fq-missing-title", "Finns inte i wikin"));
    box.appendChild(el("p", "", "Frågan har inget underlag i Överlevnadswikins avsnitt. Ingen dos, siffra eller uppgift läggs till."));
    var p = el("p");
    p.appendChild(document.createTextNode("Sök i hela texten med wikins sökning på "));
    var a1 = document.createElement("a");
    a1.href = "index.html";
    a1.textContent = "wikins startsida";
    p.appendChild(a1);
    p.appendChild(document.createTextNode(", eller se "));
    var a2 = document.createElement("a");
    a2.href = "23-kallor.html";
    a2.textContent = "kapitel 23 (Källor)";
    p.appendChild(a2);
    p.appendChild(document.createTextNode("."));
    box.appendChild(p);
    answer.appendChild(box);
  }

  function pickBlocks(d, infos) {
    var blocks = d.sec.blocks || [];
    if (blocks.length <= 4) return blocks.slice();
    var scored = blocks.map(function (b, i) {
      var s = 0;
      infos.forEach(function (ti) {
        if (hitsIn(d.blockSets[i], ti.stem)) s += ti.weight;
      });
      return { b: b, i: i, s: s };
    });
    var chosen = scored.filter(function (x) { return x.s > 0; });
    if (!chosen.length) return blocks.slice(0, 3);
    chosen.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    chosen = chosen.slice(0, 4);
    chosen.sort(function (a, b) { return a.i - b.i; });
    return chosen.map(function (x) { return x.b; });
  }

  var currentQuery = "";

  function search(q) {
    currentQuery = q;
    answer.replaceChildren();
    if (!norm(q)) {
      answer.appendChild(el("p", "fq-hint", "Skriv en fråga för att söka i wikins avsnitt."));
      return;
    }
    var terms = tokens(q);
    if (!terms.length) { showMissing(); return; }

    var infos = terms.map(function (t) {
      var st = stem(t);
      var n = docFreq(st);
      return { term: t, stem: st, df: n, weight: Math.log(1 + docs.length / (1 + n)) };
    });
    var known = infos.filter(function (ti) { return ti.df > 0; });
    if (!known.length) { showMissing(); return; }
    /* Om mer än hälften av frågans innehållsord saknas helt i wikin finns inget underlag. */
    if (known.length * 2 < infos.length) { showMissing(); return; }

    var ranked = [];
    docs.forEach(function (d) {
      var matched = [];
      var score = 0;
      infos.forEach(function (ti) {
        var h = hitsIn(d.headSet, ti.stem);
        var hs = strongHits(d.headSet, ti.stem);
        var c = hitsIn(d.chapSet, ti.stem);
        var b = hitsIn(d.bodySet, ti.stem);
        var bs = strongHits(d.bodySet, ti.stem);
        if (h || c || b) {
          matched.push(ti);
          score += ti.weight * (hs ? 3 : (h ? 1 : 0)) + ti.weight * (c && !h ? 1 : 0) + ti.weight * Math.min(b, 3) * 0.4 + ti.weight * Math.min(bs, 3) * 0.5;
        }
      });
      if (!matched.length) return;
      if (d.sec.nr === "19" && !/käll/.test(norm(currentQuery))) score *= 0.3;
      if (d.sec.nr === "0" && d.sec.anchor === "alla-artiklar") score *= 0.3;
      /* Frågor om mängd eller behov: avsnitt vars rubrik handlar om mängdbehov lyfts. */
      if (/mängd|behov|behöver|hur mycket/.test(norm(currentQuery)) && /mängd|behov/.test(norm(d.sec.heading))) score += 6;
      var headHits = 0;
      infos.forEach(function (ti) { if (hitsIn(d.headSet, ti.stem)) headHits++; });
      score += headHits * 1.5;
      var stems = infos.map(function (ti) { return ti.stem; });
      var bodyText = (d.sec.blocks || []).map(function (b) { return b.t; }).join(" ");
      score += 2.5 * nearBonus(d.sec.heading + " " + bodyText, stems);
      var wsum = 0, msum = 0;
      known.forEach(function (ti) {
        wsum += ti.weight;
        if (matched.indexOf(ti) !== -1) msum += ti.weight;
      });
      ranked.push({ d: d, score: score, matched: matched, cover: wsum ? msum / wsum : 0 });
    });
    if (!ranked.length) { showMissing(); return; }
    ranked.sort(function (a, b) { return b.cover - a.cover || b.score - a.score; });

    var best = ranked[0];
    /* Kräv att det bästa avsnittet täcker minst hälften av frågans kända innehållsord,
       viktat så att ovanliga ord väger tyngre. */
    if (best.cover < 0.5) { showMissing(); return; }
    if (known.length >= 2 && best.matched.length < 2) { showMissing(); return; }

    var top = ranked.filter(function (r) {
      return r.cover >= Math.max(0.5, best.cover - 0.2) && r.score >= best.score * 0.35;
    }).slice(0, 3);

    var klorin = isKlorinQuestion(q);
    var K33 = "3-3-vattenrening-steg-for-steg-och-metodjamforelse";
    if (klorin) {
      var k = null;
      docs.forEach(function (d) {
        if (d.sec.nr === "3" && d.sec.anchor === K33) k = d;
      });
      if (k) {
        var existing = null;
        top.forEach(function (r) { if (r.d === k) existing = r; });
        top = [{ d: k }].concat(top.filter(function (r) { return r.d !== k; })).slice(0, 3);
        void existing;
      }
    }

    var head = el("p", "fq-question");
    head.appendChild(el("span", "fq-label", "Fråga: "));
    head.appendChild(document.createTextNode(q));
    answer.appendChild(head);
    answer.appendChild(el("p", "fq-note", "Utdrag ur wikin, ordagrant:"));

    top.forEach(function (r) {
      var d = r.d;
      var sec = d.sec;
      var card = el("article", "fq-hit");
      var h = el("h3", "fq-hit-title");
      h.appendChild(sourceLink(sec));
      card.appendChild(h);
      var blocks = pickBlocks(d, infos);
      if (klorin && sec.nr === "3" && sec.anchor === K33) {
        var dose = (sec.blocks || []).filter(function (b) { return /droppar/i.test(b.t); });
        if (dose.length) blocks = dose;
      }
      blocks.forEach(function (b) {
        var p = el("p", "fq-block" + (b.k === "tr" ? " fq-row" : ""));
        p.textContent = b.t;
        card.appendChild(p);
      });
      var src = el("p", "fq-source");
      src.appendChild(el("span", "fq-label", "Källa: "));
      src.appendChild(sourceLink(sec));
      card.appendChild(src);
      answer.appendChild(card);
    });

    if (klorin) {
      var conflict = klorinConflict();
      if (conflict) {
        var flag = el("div", "fq-flag");
        flag.setAttribute("role", "note");
        flag.appendChild(el("p", "fq-flag-title", "Olika klorindoser i wikin"));
        conflict.diffs.forEach(function (x) {
          flag.appendChild(el("p", "", "Kapitel 3 anger " + x.k3 + " droppar/L och nödkortet i kapitel 18 anger " + x.k18 + " droppar/L (" + x.interval + " % NaOCl). Kapitel 3 gäller."));
        });
        var fp = el("p");
        var fa = document.createElement("a");
        fa.href = "03-vatten-brunnar-sanitet.html#" + K33;
        fa.textContent = "Kap 3 · 3.3 Vattenrening: steg-för-steg och metodjämförelse";
        fp.appendChild(fa);
        fp.appendChild(document.createTextNode(" · "));
        var fb = document.createElement("a");
        fb.href = "18-lagerlistor-bibliotek-dodsfalor-nodkort.html#sec-nodkort";
        fb.textContent = "Kap 18 · Nödkort";
        fp.appendChild(fb);
        flag.appendChild(fp);
        answer.appendChild(flag);
      }
    }
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    search(input.value);
  });
  input.addEventListener("search", function () { search(input.value); });

  Array.prototype.forEach.call(document.querySelectorAll(".vv-chip"), function (btn) {
    btn.addEventListener("click", function () {
      input.value = btn.getAttribute("data-q") || "";
      search(input.value);
    });
  });

  var params = null;
  try { params = new URLSearchParams(window.location.search); } catch (e) { params = null; }
  if (params && params.get("q")) {
    input.value = params.get("q");
    search(input.value);
  }
})();

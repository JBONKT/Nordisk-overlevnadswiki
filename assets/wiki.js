
(function() {
  "use strict";

  function storageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }
  function storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (_) {
      return false;
    }
  }
  function isPlainObject(value) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }
  function isSafeKey(key) {
    return typeof key === "string" && key !== "__proto__" && key !== "constructor" && key !== "prototype";
  }

  // 1. Theme & Font Size persistence
  const root = document.documentElement;
  const savedTheme = storageGet("wiki_theme");
  if (savedTheme === "dark" || savedTheme === "light") {
    root.setAttribute("data-theme", savedTheme);
  }
  const themeBtn = document.getElementById("btn-theme");
  function syncThemeBtn() {
    const isDark = root.getAttribute("data-theme") === "dark";
    if (themeBtn) {
      themeBtn.innerHTML = isDark ? '☀️ <span class="btn-label">Ljust</span>' : '🌙 <span class="btn-label">Mörkt</span>';
    }
  }
  syncThemeBtn();
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      storageSet("wiki_theme", next);
      syncThemeBtn();
    });
  }

  const sizes = { sm: "14.5px", md: "16px", lg: "18px" };
  const savedSizeRaw = storageGet("wiki_fontsize");
  const savedSize = (savedSizeRaw === "sm" || savedSizeRaw === "md" || savedSizeRaw === "lg") ? savedSizeRaw : "md";
  function applyFontSize(key) {
    const sizeKey = (key === "sm" || key === "md" || key === "lg") ? key : "md";
    root.style.setProperty("--body-size", sizes[sizeKey] || "16px");
    storageSet("wiki_fontsize", sizeKey);
    document.querySelectorAll("[data-fsize]").forEach(b => {
      b.classList.toggle("active", b.getAttribute("data-fsize") === sizeKey);
    });
  }
  applyFontSize(savedSize);
  document.querySelectorAll("[data-fsize]").forEach(btn => {
    btn.addEventListener("click", () => applyFontSize(btn.getAttribute("data-fsize")));
  });

  // 2. Reading progress & Back to top
  const prog = document.getElementById("progress-bar");
  const btt = document.getElementById("back-to-top");
  window.addEventListener("scroll", () => {
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
    if (prog) prog.style.width = pct.toFixed(1) + "%";
    if (btt) btt.classList.toggle("show", window.scrollY > 500);
  }, { passive: true });
  if (btt) btt.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  // 3. Mobile TOC drawer
  const tocEl = document.getElementById("wiki-toc");
  const tocOpenBtn = document.getElementById("btn-toc-open");
  const tocCloseBtn = document.getElementById("btn-toc-close");
  if (tocOpenBtn && tocEl) tocOpenBtn.addEventListener("click", () => tocEl.classList.add("open"));
  if (tocCloseBtn && tocEl) tocCloseBtn.addEventListener("click", () => tocEl.classList.remove("open"));
  if (tocEl) {
    tocEl.querySelectorAll("a").forEach(a => {
      a.addEventListener("click", () => tocEl.classList.remove("open"));
    });
  }

  // 4. TOC Scroll-spy
  const headings = Array.from(document.querySelectorAll(".wiki-article h2[id], .wiki-article h3[id]"));
  const tocLinks = new Map();
  document.querySelectorAll("#wiki-toc a[href^='#']").forEach(a => {
    tocLinks.set(a.getAttribute("href").slice(1), a);
  });
  let currentActiveId = null;
  if ("IntersectionObserver" in window && headings.length) {
    const obs = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          const id = e.target.id;
          if (tocLinks.has(id) && id !== currentActiveId) {
            if (currentActiveId && tocLinks.has(currentActiveId)) {
              tocLinks.get(currentActiveId).classList.remove("active");
            }
            const link = tocLinks.get(id);
            link.classList.add("active");
            const det = link.closest("details");
            if (det) det.open = true;
            currentActiveId = id;
          }
          break;
        }
      }
    }, { rootMargin: "-64px 0px -75% 0px", threshold: 0 });
    headings.forEach(h => obs.observe(h));
  }

  // 5. Footnote Hover/Focus Tooltips & Click Flash
  const tooltip = document.getElementById("fn-tooltip");
  const refData = window.WIKI_REFS || {};
  function showTooltip(el) {
    if (!tooltip) return;
    const tag = el.getAttribute("data-ref-tag");
    const info = refData[tag];
    if (!info) return;
    tooltip.replaceChildren();
    const tagEl = document.createElement("div");
    tagEl.className = "fn-tt-tag";
    tagEl.textContent = "[" + String(info.num) + "] " + String(tag);
    const textEl = document.createElement("div");
    textEl.textContent = info.text == null ? "" : String(info.text);
    tooltip.appendChild(tagEl);
    tooltip.appendChild(textEl);
    if (info.url) {
      const urlEl = document.createElement("div");
      urlEl.className = "fn-tt-url";
      urlEl.textContent = String(info.url);
      tooltip.appendChild(urlEl);
    }
    const rect = el.getBoundingClientRect();
    tooltip.classList.add("visible");
    const tw = tooltip.offsetWidth || 340;
    const th = tooltip.offsetHeight || 80;
    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(12, Math.min(window.innerWidth - tw - 12, left));
    let top = rect.top - th - 10;
    if (top < 66) top = rect.bottom + 10;
    tooltip.style.left = left + "px";
    tooltip.style.top = top + "px";
  }
  function hideTooltip() {
    if (tooltip) tooltip.classList.remove("visible");
  }
  document.querySelectorAll("sup.fn-ref a").forEach(a => {
    a.addEventListener("mouseenter", () => showTooltip(a));
    a.addEventListener("focus", () => showTooltip(a));
    a.addEventListener("mouseleave", hideTooltip);
    a.addEventListener("blur", hideTooltip);
    a.addEventListener("click", () => {
      hideTooltip();
      const targetId = a.getAttribute("href").slice(1);
      const li = document.getElementById(targetId);
      if (li) {
        li.classList.remove("ref-flash");
        void li.offsetWidth;
        li.classList.add("ref-flash");
        setTimeout(() => li.classList.remove("ref-flash"), 2400);
      }
    });
  });

  // 6. Live Instant Search with Match Counter & Prev/Next Jump
  const searchInput = document.getElementById("wiki-search");
  const searchMeta = document.getElementById("search-meta");
  const btnPrev = document.getElementById("search-prev");
  const btnNext = document.getElementById("search-next");
  const btnClear = document.getElementById("search-clear");
  const articleEl = document.getElementById("wiki-article");
  let hits = [];
  let hitIdx = -1;

  function clearHighlights() {
    if (!articleEl) return;
    const marks = articleEl.querySelectorAll("mark.wiki-hit");
    marks.forEach(m => {
      const parent = m.parentNode;
      parent.replaceChild(document.createTextNode(m.textContent), m);
      parent.normalize();
    });
    hits = [];
    hitIdx = -1;
    if (searchMeta) searchMeta.textContent = "";
  }

  function highlightTerm(query) {
    clearHighlights();
    const q = query.trim();
    if (q.length < 2 || !articleEl) return;
    const qLower = q.toLowerCase();
    const walker = document.createTreeWalker(articleEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentNode;
        if (!p) return NodeFilter.FILTER_REJECT;
        const tag = p.nodeName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "SVG" || p.closest("svg") || p.closest(".wiki-widget")) {
          return NodeFilter.FILTER_REJECT;
        }
        return node.nodeValue.toLowerCase().includes(qLower) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const nodes = [];
    let n;
    while ((n = walker.nextNode()) && nodes.length < 350) nodes.push(n);

    nodes.forEach(textNode => {
      const text = textNode.nodeValue;
      const lower = text.toLowerCase();
      let start = 0;
      let idx;
      const frag = document.createDocumentFragment();
      while ((idx = lower.indexOf(qLower, start)) !== -1) {
        if (idx > start) frag.appendChild(document.createTextNode(text.slice(start, idx)));
        const mark = document.createElement("mark");
        mark.className = "wiki-hit";
        mark.textContent = text.slice(idx, idx + q.length);
        frag.appendChild(mark);
        hits.push(mark);
        start = idx + q.length;
      }
      if (start < text.length) frag.appendChild(document.createTextNode(text.slice(start)));
      textNode.parentNode.replaceChild(frag, textNode);
    });

    if (hits.length > 0) {
      jumpHit(0);
    } else if (searchMeta) {
      searchMeta.textContent = "0 träffar";
    }
  }

  function jumpHit(newIdx) {
    if (!hits.length) return;
    if (hitIdx >= 0 && hits[hitIdx]) hits[hitIdx].classList.remove("active-hit");
    hitIdx = (newIdx + hits.length) % hits.length;
    const el = hits[hitIdx];
    el.classList.add("active-hit");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (searchMeta) searchMeta.textContent = (hitIdx + 1) + "/" + hits.length;
  }

  let searchTimer = null;
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => highlightTerm(searchInput.value), 160);
    });
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (hits.length) jumpHit(e.shiftKey ? hitIdx - 1 : hitIdx + 1);
      } else if (e.key === "Escape") {
        searchInput.value = "";
        clearHighlights();
      }
    });
  }
  if (btnNext) btnNext.addEventListener("click", () => jumpHit(hitIdx + 1));
  if (btnPrev) btnPrev.addEventListener("click", () => jumpHit(hitIdx - 1));
  if (btnClear) btnClear.addEventListener("click", () => { if (searchInput) searchInput.value = ""; clearHighlights(); });

  // 7. Sortable Tables
  document.querySelectorAll(".wiki-table").forEach(table => {
    const ths = table.querySelectorAll("thead th");
    ths.forEach((th, colIdx) => {
      th.addEventListener("click", () => {
        const tbody = table.querySelector("tbody");
        if (!tbody) return;
        const rows = Array.from(tbody.querySelectorAll("tr"));
        const asc = !th.classList.contains("sort-asc");
        ths.forEach(h => h.classList.remove("sort-asc", "sort-desc"));
        th.classList.add(asc ? "sort-asc" : "sort-desc");

        const parseNum = (s) => {
          const clean = s.replace(/\s+/g, "").replace(",", ".");
          const m = clean.match(/-?\d+(\.\d+)?/);
          return m ? parseFloat(m[0]) : NaN;
        };

        rows.sort((a, b) => {
          const ta = (a.children[colIdx]?.textContent || "").trim();
          const tb = (b.children[colIdx]?.textContent || "").trim();
          const na = parseNum(ta);
          const nb = parseNum(tb);
          if (!isNaN(na) && !isNaN(nb)) return asc ? na - nb : nb - na;
          return asc ? ta.localeCompare(tb, "sv") : tb.localeCompare(ta, "sv");
        });
        rows.forEach(r => tbody.appendChild(r));
      });
    });
  });

  // 8. Interactive Checklists (localStorage)
  const CHECK_KEY = "wiki_checklists_v1";
  let savedChecks = Object.create(null);
  try {
    const parsedChecks = JSON.parse(storageGet(CHECK_KEY) || "{}");
    if (isPlainObject(parsedChecks)) {
      Object.keys(parsedChecks).forEach(k => {
        if (isSafeKey(k) && typeof parsedChecks[k] === "boolean") savedChecks[k] = parsedChecks[k];
      });
    }
  } catch (_) {}

  document.querySelectorAll(".checklist-box").forEach(box => {
    const cbs = box.querySelectorAll("input[type='checkbox']");
    const counter = box.querySelector(".cl-count");
    const resetBtn = box.querySelector(".cl-reset");

    function updateCount() {
      let done = 0;
      cbs.forEach(cb => {
        const li = cb.closest("li");
        if (cb.checked) { done++; if (li) li.classList.add("done"); }
        else { if (li) li.classList.remove("done"); }
      });
      if (counter) counter.textContent = done + " / " + cbs.length + " klara";
    }

    cbs.forEach(cb => {
      if (savedChecks[cb.id]) cb.checked = true;
      cb.addEventListener("change", () => {
        if (isSafeKey(cb.id)) savedChecks[cb.id] = cb.checked;
        storageSet(CHECK_KEY, JSON.stringify(savedChecks));
        updateCount();
      });
    });
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        cbs.forEach(cb => { cb.checked = false; if (isSafeKey(cb.id)) delete savedChecks[cb.id]; });
        storageSet(CHECK_KEY, JSON.stringify(savedChecks));
        updateCount();
      });
    }
    updateCount();
  });

  // 9. Print buttons (Full vs Emergency Card only)
  const printBtn = document.getElementById("btn-print");
  if (printBtn) {
    printBtn.addEventListener("click", () => {
      document.body.classList.remove("print-emergency-only");
      window.print();
    });
  }
  const emPrintBtn = document.getElementById("btn-print-emergency");
  if (emPrintBtn) {
    emPrintBtn.addEventListener("click", () => {
      document.body.classList.add("print-emergency-only");
      window.print();
      setTimeout(() => document.body.classList.remove("print-emergency-only"), 500);
    });
  }

  // 10. Interactive Calculator 1: Livestock Self-Sufficiency
  const peopleSlider = document.getElementById("calc-people");
  const peopleVal = document.getElementById("calc-people-val");
  const kpiWrap = document.getElementById("calc-kpis");
  const animalWrap = document.getElementById("calc-animals");
  const calcChart = document.getElementById("calc-chart");
  const calcNote = document.getElementById("calc-note");
  let dairyMode = "goat";

  function computeLivestock(n, dairy) {
    // Anchored to verified baselines for 1, 4, and 12 persons
    const useCow = (n >= 7) ? true : (n === 1 ? false : dairy === "cow");
    const hens = Math.max(6, Math.round(n * 3.5));
    const roosters = Math.max(1, Math.ceil(hens / 10));
    const rabbitDoes = n <= 2 ? 2 : Math.max(3, Math.round(n * 0.6));
    const rabbitBucks = Math.max(1, Math.ceil(rabbitDoes / 3));
    const goats = useCow ? 0 : Math.max(2, Math.round(n * 0.9));
    const goatBucks = goats >= 3 ? Math.max(1, Math.ceil(goats / 5)) : 0;
    const cows = useCow ? Math.max(1, Math.round(n / 4.5)) : 0;
    const sheep = n === 1 ? 0 : Math.max(4, Math.round(n * 1.1));
    const rams = sheep > 0 ? Math.max(1, Math.ceil(sheep / 14)) : 0;
    const pigs = n >= 10 ? Math.max(1, Math.round(n / 8)) : Math.max(1, Math.round(n * 0.65));
    const pigType = n >= 10 ? "avelssuggor (linderöd)" : "sommargrisar (slakt höst)";
    const hives = Math.max(2, Math.round(n * 0.65));
    const horses = n >= 10 ? Math.max(1, Math.round(n / 8)) : 0;

    // Hay (kg for 7 winter months)
    const hayRabbits = (rabbitDoes + rabbitBucks) * 40;
    const hayGoats = (goats + goatBucks) * 450;
    const hayCows = cows * 3100;
    const haySheep = (sheep + rams) * 400;
    const hayHorses = horses * 3000;
    const totalHayKg = hayRabbits + hayGoats + hayCows + haySheep + hayHorses;

    // Water (L/day)
    const waterL = Math.round(
      hens * 0.35 + (rabbitDoes + rabbitBucks) * 0.8 +
      (goats + goatBucks) * 6 + cows * 95 +
      (sheep + rams) * 6.5 + pigs * (n >= 10 ? 45 : 8) + horses * 45
    );

    // Land area (ha: pasture + hayfield + feed)
    const landHa = +(
      hens * 0.007 + (rabbitDoes + rabbitBucks) * 0.02 +
      (goats + goatBucks) * 0.3 + cows * 2.0 +
      (sheep + rams) * 0.28 + pigs * (n >= 10 ? 0.6 : 0.1) + horses * 1.8
    ).toFixed(1);

    return {
      n, useCow, hens, roosters, rabbitDoes, rabbitBucks, goats, goatBucks,
      cows, sheep, rams, pigs, pigType, hives, horses,
      hayRabbits, hayGoats, hayCows, haySheep, hayHorses, totalHayKg,
      waterL, landHa
    };
  }

  function renderLivestock() {
    if (!peopleSlider || !kpiWrap || !animalWrap || !calcChart) return;
    const n = parseInt(peopleSlider.value, 10);
    if (peopleVal) peopleVal.textContent = n + (n === 1 ? " person" : " pers");

    const d = computeLivestock(n, dairyMode);

    // Sync dairy buttons state
    const btnGoat = document.getElementById("btn-dairy-goat");
    const btnCow = document.getElementById("btn-dairy-cow");
    if (btnGoat && btnCow) {
      btnGoat.classList.toggle("active", !d.useCow);
      btnCow.classList.toggle("active", d.useCow);
      btnCow.disabled = (n === 1);
      btnCow.style.opacity = (n === 1) ? "0.45" : "1";
      btnGoat.disabled = (n >= 7);
      btnGoat.style.opacity = (n >= 7) ? "0.45" : "1";
      btnGoat.title = (n >= 7) ? "Från 7 personer används fjällko som mjölkdjur" : "";
    }

    kpiWrap.innerHTML = [
      { l: "Vinterfoder (hö, 7 mån)", v: (d.totalHayKg / 1000).toFixed(1) + " ton", n: d.totalHayKg.toLocaleString("sv-SE") + " kg torrt hö" },
      { l: "Dagligt djurvatten", v: "~" + d.waterL + " L/dygn", n: d.useCow ? "Inkl. mjölkdisk för kor" : "Frostfritt året runt" },
      { l: "Markareal för djur", v: "~" + d.landHa + " ha", n: "Bete + slåttervall (exkl. brödsäd)" },
      { l: "Dragkraft & avel", v: d.horses > 0 ? d.horses + " brukshäst" + (d.horses > 1 ? "ar" : "") : "Handkraft", n: d.n >= 10 ? "Egen självreproducerande avel" : "Samarbeta om avelshanar" }
    ].map(k => '<div class="kpi-card"><div class="kpi-label">' + k.l + '</div><div class="kpi-val">' + k.v + '</div><div class="kpi-note">' + k.n + '</div></div>').join("");

    const cards = [
      { name: "Svenska lanthöns", count: d.hens + " hönor + " + d.roosters + " tupp", det: "~" + (d.hens * 160).toLocaleString("sv-SE") + " ägg/år" },
      { name: "Kaniner (lantras)", count: d.rabbitDoes + " honor + " + d.rabbitBucks + " hane", det: "~" + (d.rabbitDoes * 28) + " kg magert kött/år" },
      d.useCow
        ? { name: "Fjällko (mjölk/smör)", count: d.cows + " ko" + (d.cows > 1 ? "r" : "") + " + kalv", det: "~" + (d.cows * 3000).toLocaleString("sv-SE") + " L mjölk/år" }
        : { name: "Allmogeget (mjölk)", count: d.goats + " getter" + (d.goatBucks ? " + " + d.goatBucks + " bock" : " (delad bock)"), det: "~" + (d.goats * 550).toLocaleString("sv-SE") + " L mjölk/år" },
      d.sheep > 0
        ? { name: "Allmoge-/gutefår", count: d.sheep + " tackor + " + d.rams + " bagge", det: "~" + (d.sheep * 3) + " kg ull + lammkött" }
        : { name: "Får", count: "0 (för 1 person)", det: "Prioritera getter + höns ensam" },
      { name: "Gris (fett/ister)", count: d.pigs + " " + d.pigType, det: "Kritisk fettkälla i svenskt klimat" },
      { name: "Honungsbin", count: d.hives + " bisamhällen", det: "~" + (d.hives * 15) + " kg honung + pollinering" }
    ];
    animalWrap.innerHTML = cards.map(c =>
      '<div class="animal-card"><div class="animal-name">' + c.name + '</div><div class="animal-count">' + c.count + '</div><div class="animal-detail">' + c.det + '</div></div>'
    ).join("");

    // Render SVG horizontal bar chart of winter hay distribution
    const bars = [
      { label: d.useCow ? "Fjällkor" : "Mjölkgetter", val: d.useCow ? d.hayCows : d.hayGoats, color: "#1f5c48" },
      { label: "Allmogefår", val: d.haySheep, color: "#2563eb" },
      { label: "Brukshästar", val: d.hayHorses, color: "#b45309" },
      { label: "Kaniner", val: d.hayRabbits, color: "#7c3aed" }
    ].filter(b => b.val > 0);
    const maxV = Math.max(1, ...bars.map(b => b.val));
    let svgHtml = '<text x="16" y="24" font-size="12" font-weight="700" fill="var(--svg-text)">Vinterhöbehov (7 månader) fördelat per djurslag (kg)</text>';
    bars.forEach((b, i) => {
      const y = 44 + i * 36;
      const w = Math.max(8, Math.round((b.val / maxV) * 470));
      svgHtml += '<text x="16" y="' + (y + 16) + '" font-size="11.5" font-weight="600" fill="var(--svg-text)">' + b.label + '</text>';
      svgHtml += '<rect x="135" y="' + y + '" width="' + w + '" height="22" rx="4" fill="' + b.color + '" fill-opacity="0.86"/>';
      svgHtml += '<text x="' + (145 + w) + '" y="' + (y + 15) + '" font-size="11" font-weight="700" fill="var(--svg-muted)">' + b.val.toLocaleString("sv-SE") + ' kg</text>';
    });
    calcChart.innerHTML = svgHtml;

    if (calcNote) {
      calcNote.innerHTML = '<strong>Uppskattning:</strong> Skalade värden är förankrade i kapitel 6.1d (verifierade baslinjer för 1, 4 och 10–15 personer). ' +
        (n === 1 ? 'En ensam person bör <em>inte</em> skaffa ko eller häst (för stort vatten- och slåtterkrav).' :
         d.useCow ? 'Fjällko kräver frostfritt vatten vid ladugården och ~2 ha vall/bete per ko.' :
         'Mjölkgetter klarar magrare skogs-/slybete och kräver betydligt mindre vatten än ko.');
    }
  }

  if (peopleSlider) {
    peopleSlider.addEventListener("input", () => {
      document.querySelectorAll("[data-preset]").forEach(b => b.classList.remove("active"));
      renderLivestock();
    });
    document.querySelectorAll("[data-preset]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-preset]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        peopleSlider.value = btn.getAttribute("data-preset");
        renderLivestock();
      });
    });
    document.querySelectorAll("[data-dairy]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        const mode = btn.getAttribute("data-dairy");
        const nNow = parseInt(peopleSlider.value, 10);
        if (mode === "goat" && nNow >= 7) return;
        if (mode === "cow" && nNow === 1) return;
        dairyMode = mode;
        renderLivestock();
      });
    });
    renderLivestock();
  }

  // 11. Interactive Chart 3: Swedish Firewood Energy
  const woodSvg = document.getElementById("wood-chart-svg");
  const woodNote = document.getElementById("wood-chart-note");
  const woodData = [
    { name: "Ek", m3: 2100, kg: 4.2, note: "Högst energitäthet; kräver 2 års torkning", color: "#78350f" },
    { name: "Bok", m3: 2000, kg: 4.2, note: "Tät, lång glöd, låg gnistbildning", color: "#92400e" },
    { name: "Ask", m3: 1900, kg: 4.2, note: "Torkar snabbt, brinner lugnt och hett", color: "#b45309" },
    { name: "Björk", m3: 1700, kg: 4.15, note: "Svensk standardved; näver tänder även blöt", color: "#1f5c48" },
    { name: "Tall", m3: 1380, kg: 4.15, note: "Bra kaminved, mer kåda/sot vid dåligt drag", color: "#2563eb" },
    { name: "Al", m3: 1320, kg: 4.1, note: "Sotar mycket lite — utmärkt till rökning", color: "#4f46e5" },
    { name: "Gran", m3: 1300, kg: 4.1, note: "Torkar fort, gnistrar (ej öppen spis!)", color: "#64748b" }
  ];

  function renderWood(unit) {
    if (!woodSvg) return;
    const isM3 = unit === "m3";
    const maxVal = isM3 ? 2200 : 4.6;
    let html = '<text x="16" y="24" font-size="12" font-weight="700" fill="var(--svg-text)">' +
      (isM3 ? 'Energi per travad kubikmeter (kWh/m³t vid ~20 % fukthalt)' : 'Energi per kilogram (kWh/kg vid ~20 % fukthalt — nästan lika för alla trädslag!)') +
      '</text>';
    woodData.forEach((w, i) => {
      const y = 42 + i * 30;
      const val = isM3 ? w.m3 : w.kg;
      const bw = Math.round((val / maxVal) * 340);
      html += '<text x="16" y="' + (y + 15) + '" font-size="12" font-weight="700" fill="var(--svg-text)">' + w.name + '</text>';
      html += '<rect x="78" y="' + y + '" width="' + bw + '" height="20" rx="4" fill="' + w.color + '" fill-opacity="0.86"/>';
      html += '<text x="' + (86 + bw) + '" y="' + (y + 14) + '" font-size="11" font-weight="700" fill="var(--svg-text)">' +
        (isM3 ? w.m3.toLocaleString("sv-SE") + ' kWh/m³t' : w.kg.toFixed(2).replace(".", ",") + ' kWh/kg') + '</text>';
      html += '<text x="515" y="' + (y + 14) + '" font-size="10.5" fill="var(--svg-muted)">' + w.note + '</text>';
    });
    woodSvg.innerHTML = html;
    if (woodNote) {
      woodNote.textContent = isM3
        ? "Per volym (m³ travat) ger täta lövträd (ek, bok, ask, björk) upp till 60 % mer värme än gran och tall."
        : "Per kilogram är värmevärdet nästan identiskt (~4,1–4,2 kWh/kg) — fukthalten (<20 %) är avgörande, inte bara trädslaget.";
    }
  }
  if (woodSvg) {
    document.querySelectorAll("[data-wood-unit]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-wood-unit]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        renderWood(btn.getAttribute("data-wood-unit"));
      });
    });
    renderWood("m3");
  }

  // 12. Interactive Visual 2: 12-month Swedish Årshjul
  const wheelSvg = document.getElementById("arshjul-svg");
  const wheelDetail = document.getElementById("wheel-detail");
  const wheelPills = document.getElementById("wheel-month-pills");

  const MONTHS = [
    { short: "Jan", name: "Januari", season: "Vinter", peak: false, color: "#3b82f6",
      energi: "Timmer- och vedfällning i skogen (låg savhalt, bra kälkföre). Elda effektivt, sota skorstenen.",
      odling: "Kontrollera jordkällaren varje vecka (frost, röta, råttor). Grodda ärter/frön inomhus för C-vitamin.",
      djur: "Isfiske (abborre, gädda, sik). Vinterutfodring; håll vattenhål isfria.",
      samhalle: "Vinterskola för barnen. Laga kläder, sticka ull, garva höstens hudar, smide inomhus." },
    { short: "Feb", name: "Februari", season: "Vinter", peak: false, color: "#3b82f6",
      energi: "Fortsatt timmer-/vedkörning på snöföre före töväder. Slipa yxor, sågar och lieblad.",
      odling: "Inventera utsäde och gör groningstest på gamla frön. Planera årets 6-åriga växtföljd.",
      djur: "Fortsatt isfiske. Förbered lammning, killing och kalvning (rena boxar, extra strö).",
      samhalle: "Vinterskola. Byns vinterstämma: revidera avräkningsboken och byt överskott på vinterföre." },
    { short: "Mar", name: "Mars", season: "Vårvinter", peak: false, color: "#0ea5e9",
      energi: "Klyv och stapla all ved för nästa vinter så den får hela vårsolens och sommarvindens torktid!",
      odling: "Förgro sättpotatis ljust och svalt inomhus. Förkultivera kål, purjolök och lök.",
      djur: "Lammning och killing inleds. Sista säkra isfisket — varning för våris!",
      samhalle: "Inspektera tak, hängrännor och dräneringsdiken före snösmältningen." },
    { short: "Apr", name: "April", season: "Vår", peak: false, color: "#10b981",
      energi: "Tappa björksav. Rensa vägdiken och reparera tjälskador på vägar och stängsel.",
      odling: "Sprid välbrunnen stallgödsel. Så vårspannmål, ärter, åkerbönor, morot, palsternacka och lök.",
      djur: "Vårlekfiske när isen går (torka/salta överskott). Släpp ut höns fritt.",
      samhalle: "Kontrollera brunnar och vattenkvalitet efter snösmältning (högst risk för ytvattenläckage)." },
    { short: "Maj", name: "Maj", season: "Vår", peak: false, color: "#16a34a",
      energi: "Kalka/laga murverk och fasader. Samla nässlor, kirskål och granskott (tidiga vitaminer).",
      odling: "Sätt potatis (jordtemp >7–8 °C), plantera ut kål med insektsnät, så rödbeta, kålrot och lin.",
      djur: "Släpp djur på sommarbete (rotera fållor). Klipp får och tvätta ullen i vårsolen.",
      samhalle: "Byns vårstämma: organisera gemensamma arbetslag för sommarens slåtter." },
    { short: "Jun", name: "Juni", season: "Sommar", peak: true, peakText: "ARBETSTOPP 1 — HUVUDSLÅTTER", color: "#dc2626",
      energi: "HUVUDSLÅTTER (höskörd) när gräs/klöver blommar — hässja direkt vid osäkert väder!",
      odling: "Kupa potatis, rensa ogräs intensivt, gödselvattna med utspädd urin (1:10).",
      djur: "Fiske med mjärdar och nät. Binas svärmningssäsong.",
      samhalle: "Kontrollera höskullen för värmeutveckling (självantändningsrisk!)." },
    { short: "Jul", name: "Juli", season: "Sommar", peak: true, peakText: "ARBETSTOPP 1 — HÖ & LÖVTÄKT", color: "#ea580c",
      energi: "Fortsatt höskörd + lövtäkt (torka lövkärvar av björk/sälg/asp till får och getter).",
      odling: "Bevaka potatisbladmögel dagligen! Skörda tidig potatis och bär (torka).",
      djur: "Mjölkning, ystning och smörkärning (lagra hårdost och saltat smör för vintern).",
      samhalle: "Salt- och fjärrhandelsexpeditioner med båt, cykel eller vagn." },
    { short: "Aug", name: "Augusti", season: "Sensommar", peak: true, peakText: "ARBETSTOPP 2 — SPANNMÅL & UTSÄDE", color: "#d97706",
      energi: "Skörda höstspannmål (råg, vete), vårspannmål och oljeväxter med lie/skära — torka i skylar.",
      odling: "Slå av potatisblast vid bladmögel. Samla fröäkta utsäde! Så höstråg/höstvete.",
      djur: "Skörda svamp och bär (lingon, nypon, havtorn — torka). Tröska och rensa säd.",
      samhalle: "Sota alla skorstenar och kontrollera eldstäder inför hösten." },
    { short: "Sep", name: "September", season: "Höst", peak: true, peakText: "ARBETSTOPP 2 — POTATIS & KONSERVERING", color: "#dc2626",
      energi: "POTATISUPPTAGNING i torrt väder — låt knölar lufttorka före inläggning i jordkällare.",
      odling: "Skörda rotfrukter, kål, äpplen, pumpa och bönor. Mjölksyra surkål, sandlagra morötter.",
      djur: "Höstfiske (sik, strömming — salta/rök). Höstjakt inleds (OBS trikiner +68 °C!).",
      samhalle: "Inventera hela vinterns kaloribudget: hur många djur räcker höet till?" },
    { short: "Okt", name: "Oktober", season: "Höst", peak: false, color: "#b45309",
      energi: "Höstplöjning/grävning av åkrar (tjälen luckrar jorden). Täck känsliga vattenrör.",
      odling: "Sista skörd av grönkål/kålrot. Lagra tvååriga fröplantor i jordkällaren.",
      djur: "Höstslakt av sommargrisar, lamm och utslagskor (kall luft ger säker hygien). Salta, rök, koka ister.",
      samhalle: "Höststämma: fastställ vinterransoner, vedfördelning och vaktschema." },
    { short: "Nov", name: "November", season: "Senhöst", peak: false, color: "#64748b",
      energi: "Töm sommarvattenledningar (frostskydd). Bär in ved i torra förråd nära huset.",
      odling: "Kontrollera temperatur (+2–5 °C) och luftfuktighet i jordkällaren.",
      djur: "Alla djur inne på vinterfoder. Tillverka tvål av slakttalg och lövträaska!",
      samhalle: "Vinterskolan startar. Inomhushantverk: karda, spinna, väva, laga seldon och skor." },
    { short: "Dec", name: "December", season: "Vinter", peak: false, color: "#475569",
      energi: "Lugnaste utomhusmånaden. Planera vinterns skogsuttag; håll vaksam brandkontroll.",
      odling: "Ät lagrat fett, fisk, ägg, surkål, nypon och potatis mot D- och C-vitaminbrist.",
      djur: "Kolmila / träkolsbränning på snötäckt mark (låg skogsbrandrisk).",
      samhalle: "Midvinterfirande och gemensamma måltider — avgörande för psykisk uthållighet." }
  ];

  let activeMonth = 5; // Default to Juni (peak bottleneck)
  function renderWheel() {
    if (!wheelSvg || !wheelDetail) return;
    const cx = 150, cy = 150, rOut = 132, rIn = 58;
    let svg = "";
    MONTHS.forEach((m, i) => {
      const a0 = (i * 30 - 90) * Math.PI / 180;
      const a1 = ((i + 1) * 30 - 90) * Math.PI / 180;
      const x0 = cx + rOut * Math.cos(a0), y0 = cy + rOut * Math.sin(a0);
      const x1 = cx + rOut * Math.cos(a1), y1 = cy + rOut * Math.sin(a1);
      const x2 = cx + rIn * Math.cos(a1), y2 = cy + rIn * Math.sin(a1);
      const x3 = cx + rIn * Math.cos(a0), y3 = cy + rIn * Math.sin(a0);
      const isAct = (i === activeMonth);
      const midA = (a0 + a1) / 2;
      const lx = cx + ((rOut + rIn) / 2) * Math.cos(midA);
      const ly = cy + ((rOut + rIn) / 2) * Math.sin(midA);

      svg += '<g class="wheel-slice" data-m="' + i + '">' +
        '<path d="M ' + x0.toFixed(1) + ',' + y0.toFixed(1) +
        ' A ' + rOut + ',' + rOut + ' 0 0,1 ' + x1.toFixed(1) + ',' + y1.toFixed(1) +
        ' L ' + x2.toFixed(1) + ',' + y2.toFixed(1) +
        ' A ' + rIn + ',' + rIn + ' 0 0,0 ' + x3.toFixed(1) + ',' + y3.toFixed(1) + ' Z"' +
        ' fill="' + m.color + '" fill-opacity="' + (isAct ? "0.95" : "0.62") + '"' +
        ' stroke="var(--svg-panel)" stroke-width="' + (isAct ? "3.5" : "1.8") + '"/>' +
        '<text x="' + lx.toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff">' + m.short + '</text>' +
        '</g>';
    });
    const cur = MONTHS[activeMonth];
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (rIn - 3) + '" fill="var(--svg-panel)" stroke="var(--svg-stroke)" stroke-width="1.5"/>';
    svg += '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-size="13" font-weight="700" fill="var(--svg-text)">' + cur.name + '</text>';
    svg += '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" font-size="10" fill="var(--svg-muted)">' + cur.season + '</text>';
    wheelSvg.innerHTML = svg;

    wheelSvg.querySelectorAll(".wheel-slice").forEach(g => {
      g.addEventListener("click", () => {
        activeMonth = parseInt(g.getAttribute("data-m"), 10);
        renderWheel();
      });
    });

    if (wheelPills) {
      wheelPills.innerHTML = MONTHS.map((m, i) =>
        '<button type="button" class="seg-btn' + (i === activeMonth ? ' active' : '') + '" data-mp="' + i + '">' + m.short + (m.peak ? ' ★' : '') + '</button>'
      ).join("");
      wheelPills.querySelectorAll("[data-mp]").forEach(b => {
        b.addEventListener("click", () => {
          activeMonth = parseInt(b.getAttribute("data-mp"), 10);
          renderWheel();
        });
      });
    }

    wheelDetail.innerHTML =
      '<div class="wheel-month-head">' +
        '<h4 class="wheel-month-title">' + cur.name + ' <span style="font-size:0.85rem;font-weight:400;color:var(--ink-muted);">(' + cur.season + ')</span></h4>' +
        (cur.peak ? '<span class="peak-badge">⚠ ' + cur.peakText + '</span>' : '<span class="calm-badge">Normal arbetsbelastning</span>') +
      '</div>' +
      '<div class="wheel-tracks">' +
        '<div class="wheel-track"><div class="wheel-track-label">Odling &amp; lager</div>' + cur.odling + '</div>' +
        '<div class="wheel-track"><div class="wheel-track-label">Djur, fiske &amp; jakt</div>' + cur.djur + '</div>' +
        '<div class="wheel-track"><div class="wheel-track-label">Värme, skog &amp; underhåll</div>' + cur.energi + '</div>' +
        '<div class="wheel-track"><div class="wheel-track-label">Samhälle &amp; beredskap</div>' + cur.samhalle + '</div>' +
      '</div>';
  }
  if (wheelSvg) renderWheel();
})();


// Cross-article offline search (uses window.WIKI_SEARCH_INDEX loaded via <script>)
(function() {
  "use strict";
  const input = document.getElementById("wiki-search");
  const dd = document.getElementById("search-dropdown");
  const clearBtn = document.getElementById("search-clear");
  const index = (window.WIKI_SEARCH_INDEX || []).map(item => {
    const title = item && item.title != null ? String(item.title) : "";
    const text = item && item.text != null ? String(item.text) : "";
    return {
      file: item && item.file != null ? String(item.file) : "",
      anchor: item && item.anchor != null ? String(item.anchor) : "",
      chapter: item && item.chapter != null ? String(item.chapter) : "",
      title: title,
      text: text,
      titleLower: title.toLowerCase(),
      textLower: text.toLowerCase()
    };
  });
  if (!input || !dd || !index.length) return;

  function escHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function runCrossSearch(qRaw) {
    const q = qRaw.trim().toLowerCase();
    if (q.length < 2) {
      dd.classList.remove("open");
      dd.innerHTML = "";
      return;
    }
    const matches = [];
    for (let i = 0; i < index.length; i++) {
      const item = index[i];
      const inTitle = item.titleLower.indexOf(q);
      const inBody = item.textLower.indexOf(q);
      if (inTitle !== -1 || inBody !== -1) {
        const score = (inTitle !== -1 ? 10 : 0) + (inBody !== -1 ? 1 : 0);
        let snip = "";
        if (inBody !== -1) {
          const s = Math.max(0, inBody - 55);
          const e = Math.min(item.text.length, inBody + q.length + 85);
          snip = (s > 0 ? "…" : "") + item.text.slice(s, e) + (e < item.text.length ? "…" : "");
        } else {
          snip = item.text.slice(0, 120) + (item.text.length > 120 ? "…" : "");
        }
        matches.push({ item, score, snip });
      }
    }
    matches.sort((a, b) => b.score - a.score);
    const top = matches.slice(0, 14);

    if (!top.length) {
      dd.innerHTML = '<div class="sd-head"><span>Sökning i alla 20 artiklar</span><span>0 träffar</span></div>' +
        '<div class="sd-item"><div class="sd-snip">Inga träffar för "' + escHtml(qRaw) + '".</div></div>';
      dd.classList.add("open");
      return;
    }

    const qEsc = q.replace(/[.*+?^()|[\]\\{}]/g, "\\$&").replace(/\$/g, "\\$");
    const qRe = new RegExp("(" + qEsc + ")", "ig");
    let html = '<div class="sd-head"><span>Sökning i alla 20 artiklar</span><span>' + matches.length + ' avsnitt</span></div>';
    top.forEach(m => {
      const href = m.item.file + (m.item.anchor ? "#" + m.item.anchor : "");
      const titleH = escHtml(m.item.title).replace(qRe, "<mark class='wiki-hit'>$1</mark>");
      const snipH = escHtml(m.snip).replace(qRe, "<mark class='wiki-hit'>$1</mark>");
      html += '<a class="sd-item" href="' + href + '">' +
        '<div class="sd-ch">' + escHtml(m.item.chapter) + '</div>' +
        '<div class="sd-title">' + titleH + '</div>' +
        '<div class="sd-snip">' + snipH + '</div></a>';
    });
    dd.innerHTML = html;
    dd.classList.add("open");
  }

  let timer = null;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => runCrossSearch(input.value), 120);
  });
  input.addEventListener("focus", () => {
    if (input.value.trim().length >= 2) runCrossSearch(input.value);
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".header-search")) dd.classList.remove("open");
  });
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      dd.classList.remove("open");
      dd.innerHTML = "";
    });
  }

  // Bibliography instant filter (on 19-kallor.html)
  const refFilter = document.getElementById("ref-filter");
  const refCount = document.getElementById("ref-filter-count");
  if (refFilter) {
    const items = Array.from(document.querySelectorAll(".ref-list .ref-item")).map(li => ({
      el: li,
      textLower: li.textContent.toLowerCase()
    }));
    refFilter.addEventListener("input", () => {
      const q = refFilter.value.trim().toLowerCase();
      let shown = 0;
      items.forEach(entry => {
        const ok = !q || entry.textLower.includes(q);
        entry.el.style.display = ok ? "" : "none";
        if (ok) shown++;
      });
      if (refCount) refCount.textContent = shown + " / " + items.length + " källor";
    });
  }
})();

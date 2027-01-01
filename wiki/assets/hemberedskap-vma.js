/* Anpassad hemberedskapschecklista & VMA-/larmguide (v4, 100 % offline).
 * Källor: Krisinformation.se (hemberedskap: brandskydd, mat, vatten, hygien, värme, kommunikation,
 * en månads läkemedelsberedskap, husdjur; VMA via radio, tv, SMS och SE-Alert),
 * MCF (Om krisen eller kriget kommer, 2026), Strålsäkerhetsmyndigheten (jodtabletter enbart på
 * uppmaning av länsstyrelsen, ≤40 år/gravida/ammande, inomhusvistelse), samt wikins kapitel 1, 2, 11 och 18.
 */
(function () {
  "use strict";

  var KEY = "overlevnad_v4_hemberedskap_v1";
  var memStore = Object.create(null);
  function storeGet(k) {
    try {
      var v = window.localStorage.getItem(k);
      if (v !== null) return v;
    } catch (_) {}
    return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null;
  }
  function storeSet(k, v) {
    memStore[k] = String(v);
    try { window.localStorage.setItem(k, String(v)); } catch (_) {}
  }

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "text") n.textContent = String(attrs[k]);
        else if (k === "class") n.className = attrs[k];
        else if (attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, String(attrs[k]));
      });
    }
    if (children !== undefined && children !== null) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c === null || c === undefined) return;
        n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
      });
    }
    return n;
  }

  var BASE_ITEMS = [
    /* Vatten */
    { id: "v1", cat: "Vatten", text: "Rena dunkar/flaskor för 3–5 liter vatten per person och dygn i minst en vecka (Krisinformation.se).", cond: "all" },
    { id: "v2", cat: "Vatten", text: "Möjlighet att koka vatten eller rena vatten enligt kapitel 3.", cond: "all" },
    { id: "v3", cat: "Vatten", text: "Känn till huvudkran och hur vattenledningar/vattenlås töms vid risk för frost under 0 °C (kapitel 1.4).", cond: "hus" },
    /* Mat */
    { id: "m1", cat: "Mat", text: "Matförråd för minst en vecka som tål rumstemperatur och kan tillagas utan el (Krisinformation.se / Livsmedelsverket).", cond: "all" },
    { id: "m2", cat: "Mat", text: "Campingkök/stormkök + bränsle för utomhus- eller välventilerad matlagning (aldrig kolgrill inomhus p.g.a. kolmonoxid, kapitel 1.1).", cond: "all" },
    { id: "m3", cat: "Mat", text: "Anpassad mat för barn (t.ex. barnmat/välling om små barn finns i hushållet).", cond: "barn" },
    /* Värme */
    { id: "va1", cat: "Värme", text: "Varma kläder i lager (ull), sovsäckar, filtar, liggunderlag och plan för ett gemensamt uppvärmt rum / varmzon (kapitel 1.1 & 2.3).", cond: "all" },
    { id: "va2", cat: "Värme", text: "Kontrollerad eldstad, sotad skorsten och torrt vedförråd (eller alternativ värmekälla med god ventilation).", cond: "hus" },
    { id: "va3", cat: "Värme", text: "Tätningsmaterial (filtar/mattor) för att isolera ett varmrum i lägenheten och minska drag (kapitel 2.3).", cond: "lagenhet" },
    /* Kommunikation */
    { id: "k1", cat: "Kommunikation", text: "Batteri- eller vevradio för att kunna lyssna på lokal P4 vid VMA och kris (Krisinformation.se).", cond: "all" },
    { id: "k2", cat: "Kommunikation", text: "Laddad powerbank, reservbatterier och viktiga telefonnummer/adresser nedskrivna på papper.", cond: "all" },
    { id: "k3", cat: "Kommunikation", text: "Ficklampa/pannlampa och ljus/tändstickor (pannlampor före levande ljus p.g.a. brandrisk, kapitel 1.2).", cond: "all" },
    /* Brandskydd */
    { id: "b1", cat: "Brandskydd", text: "Fungerande brandvarnare (testad), brandfilt och handbrandsläckare (Krisinformation.se).", cond: "all" },
    /* Hygien */
    { id: "h1", cat: "Hygien", text: "Tvål, våtservetter, toalettpapper, plastpåsar/hink med lock för provisorisk toalett vid avloppsstopp (Krisinformation.se).", cond: "all" },
    { id: "h2", cat: "Hygien", text: "Blöjor och hygienartiklar anpassade för barn i hushållet.", cond: "barn" },
    /* Läkemedel */
    { id: "l1", cat: "Läkemedel", text: "En månads beredskap av nödvändiga receptbelagda läkemedel (Krisinformation.se) + enkelt husapotek.", cond: "medicin" },
    /* Husdjur */
    { id: "d1", cat: "Husdjur", text: "Foder, extra vatten, koppel/transportbur och eventuella mediciner för husdjur i minst en vecka (Krisinformation.se).", cond: "husdjur" }
  ];

  function loadState() {
    try {
      var raw = storeGet(KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === "object") {
          return {
            housing: p.housing === "hus" ? "hus" : "lagenhet",
            barn: !!p.barn,
            husdjur: !!p.husdjur,
            medicin: p.medicin !== false,
            checked: p.checked || {},
            custom: Array.isArray(p.custom) ? p.custom : [],
            savedAlert: p.savedAlert || null
          };
        }
      }
    } catch (_) {}
    return { housing: "lagenhet", barn: false, husdjur: false, medicin: true, checked: {}, custom: [], savedAlert: null };
  }

  var state = loadState();
  function saveState() {
    try { storeSet(KEY, JSON.stringify(state)); } catch (_) {}
  }

  var elList = document.getElementById("hb-list");
  if (!elList) return;
  var elProgress = document.getElementById("hb-progress");
  var elHousing = document.getElementById("hb-housing");
  var elBarn = document.getElementById("hb-barn");
  var elHusdjur = document.getElementById("hb-husdjur");
  var elMedicin = document.getElementById("hb-medicin");
  var elCustomInput = document.getElementById("hb-custom-text");
  var elAlertText = document.getElementById("hb-alert-text");
  var elAlertSrc = document.getElementById("hb-alert-src");
  var elAlertBox = document.getElementById("hb-alert-saved");
  var elIoStatus = document.getElementById("hb-io-status");

  function activeItems() {
    var out = BASE_ITEMS.filter(function (it) {
      if (it.cond === "all") return true;
      if (it.cond === "hus") return state.housing === "hus";
      if (it.cond === "lagenhet") return state.housing === "lagenhet";
      if (it.cond === "barn") return state.barn;
      if (it.cond === "husdjur") return state.husdjur;
      if (it.cond === "medicin") return state.medicin;
      return false;
    });
    state.custom.forEach(function (c) {
      out.push({ id: c.id, cat: "Egna punkter", text: c.text, isCustom: true });
    });
    return out;
  }

  function render() {
    elHousing.value = state.housing;
    elBarn.checked = state.barn;
    elHusdjur.checked = state.husdjur;
    elMedicin.checked = state.medicin;

    var items = activeItems();
    var done = items.filter(function (it) { return !!state.checked[it.id]; }).length;
    elProgress.textContent = done + " av " + items.length + " punkter avbockade (" + (state.housing === "hus" ? "Hus" : "Lägenhet") + ").";

    var byCat = {};
    items.forEach(function (it) {
      if (!byCat[it.cat]) byCat[it.cat] = [];
      byCat[it.cat].push(it);
    });

    elList.replaceChildren();
    Object.keys(byCat).forEach(function (cat) {
      var card = el("div", { class: "v4-card" }, el("h3", { text: cat }));
      var ul = el("ul", { class: "v4-check-list" });
      byCat[cat].forEach(function (it) {
        var cb = el("input", { type: "checkbox", id: "cb-" + it.id });
        cb.checked = !!state.checked[it.id];
        cb.addEventListener("change", function () {
          state.checked[it.id] = cb.checked;
          saveState();
          render();
        });
        var lbl = el("label", { for: "cb-" + it.id, text: it.text });
        var li = el("li", null, [cb, lbl]);
        if (it.isCustom) {
          var rm = el("button", { type: "button", class: "v4-btn no-print", text: "Ta bort" });
          rm.addEventListener("click", function () {
            state.custom = state.custom.filter(function (x) { return x.id !== it.id; });
            delete state.checked[it.id];
            saveState();
            render();
          });
          li.appendChild(rm);
        }
        ul.appendChild(li);
      });
      card.appendChild(ul);
      elList.appendChild(card);
    });

    renderSavedAlert();
  }

  function renderSavedAlert() {
    elAlertBox.replaceChildren();
    if (!state.savedAlert) {
      elAlertBox.appendChild(el("p", { class: "v4-status", text: "Ingen manuellt sparad krisinformation ännu. Klistra in ett meddelande från t.ex. Krisinformation.se eller P4 ovan när du har mottagning för att spara det med hämtningstid." }));
      return;
    }
    elAlertBox.appendChild(el("div", { class: "v4-banner v4-warn" }, [
      el("p", null, [el("strong", { text: "Sparad krisinformation (kan snabbt bli inaktuell): " }), state.savedAlert.source || "Manuell anteckning"]),
      el("p", { class: "v4-status", text: "Sparad tidpunkt: " + state.savedAlert.savedAt }),
      el("p", { text: state.savedAlert.text })
    ]));
  }

  elHousing.addEventListener("change", function () { state.housing = elHousing.value; saveState(); render(); });
  elBarn.addEventListener("change", function () { state.barn = elBarn.checked; saveState(); render(); });
  elHusdjur.addEventListener("change", function () { state.husdjur = elHusdjur.checked; saveState(); render(); });
  elMedicin.addEventListener("change", function () { state.medicin = elMedicin.checked; saveState(); render(); });

  document.getElementById("hb-add-custom").addEventListener("click", function () {
    var txt = elCustomInput.value.trim();
    if (!txt) return;
    state.custom.push({ id: "c" + Date.now(), text: txt });
    elCustomInput.value = "";
    saveState();
    render();
  });

  document.getElementById("hb-reset").addEventListener("click", function () {
    state.checked = {};
    saveState();
    render();
  });

  document.getElementById("hb-save-alert").addEventListener("click", function () {
    var txt = elAlertText.value.trim();
    if (!txt) return;
    state.savedAlert = {
      text: txt,
      source: elAlertSrc.value.trim() || "Krisinformation / P4",
      savedAt: new Date().toLocaleString("sv-SE")
    };
    elAlertText.value = "";
    saveState();
    renderSavedAlert();
  });

  document.getElementById("hb-clear-alert").addEventListener("click", function () {
    state.savedAlert = null;
    saveState();
    renderSavedAlert();
  });

  function downloadBlob(filename, mime, content) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  document.getElementById("hb-export").addEventListener("click", function () {
    downloadBlob("hemberedskap-v4.json", "application/json;charset=utf-8", JSON.stringify(state, null, 2));
    elIoStatus.textContent = "Exporterade JSON-fil.";
  });

  document.getElementById("hb-import").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object") throw new Error("Ogiltig");
        state = Object.assign({ housing: "lagenhet", barn: false, husdjur: false, medicin: true, checked: {}, custom: [], savedAlert: null }, parsed);
        saveState();
        render();
        elIoStatus.textContent = "Importerade checklista från " + file.name + ".";
      } catch (_) {
        elIoStatus.textContent = "Kunde inte läsa JSON-filen.";
      }
    };
    reader.readAsText(file, "utf-8");
    ev.target.value = "";
  });

  document.getElementById("hb-print").addEventListener("click", function () { window.print(); });

  render();
})();

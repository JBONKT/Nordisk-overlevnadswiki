/* Förrådsplanerare för mat, kalorier och vatten (v4, 100 % offline).
 * Källor: Krisinformation.se (3–5 L vatten/person/dygn, minst 7 dygn),
 * Livsmedelsverket (vuxen 1 800–2 800 kcal/dag, barn/unga 1 100–3 000 kcal/dag,
 * strömavbrott kylskåp), samt wikins kapitel 1.1, 3.1, 4.1 och 5.1.
 */
(function () {
  "use strict";

  var KEY = "overlevnad_v4_forrad_v1";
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

  /* Basvaror vars energivärden är belagda i wikins kapitel 5.1 (kcal/kg omräknat till kcal/100 g). */
  var PRESET_FOODS = [
    { name: "Havre (hel/gryn)", kcal100: 370, cat: "torr", note: "Kap 5.1: ~3 700 kcal/kg" },
    { name: "Vete / vetemjöl", kcal100: 330, cat: "torr", note: "Kap 5.1: ~3 300 kcal/kg" },
    { name: "Korn", kcal100: 330, cat: "torr", note: "Kap 5.1: ~3 300 kcal/kg" },
    { name: "Torkade ärter", kcal100: 340, cat: "torr", note: "Kap 5.1: ~3 400 kcal/kg" },
    { name: "Torkade bönor", kcal100: 340, cat: "torr", note: "Kap 5.1: ~3 400 kcal/kg" },
    { name: "Rapsolja / matolja", kcal100: 900, cat: "torr", note: "Kap 5.1: ~9 000 kcal/kg" },
    { name: "Matpotatis", kcal100: 78, cat: "kort", note: "Kap 5.1: ~750–800 kcal/kg" }
  ];

  var CAT_ORDER = { kyl: 1, kort: 2, torr: 3 };
  var CAT_LABEL = {
    kyl: "1. Kyl-/färskvara (ät först)",
    kort: "2. Kort hållbarhet / rotfrukt",
    torr: "3. Torrvara / konserv / olja"
  };

  var DEFAULT_STATE = {
    adults: 2,
    adultKcal: 2200,
    children: 0,
    childKcal: 1700,
    targetDays: 7,
    waterPerPerson: 4,
    petWaterPerDay: 0,
    petFoodDays: 0,
    petCount: 0,
    waterLiters: 28,
    items: [
      { id: "i1", name: "Havre (hel/gryn)", kg: 2, kcal100: 370, cat: "torr", bestBefore: "" },
      { id: "i2", name: "Torkade ärter", kg: 1, kcal100: 340, cat: "torr", bestBefore: "" },
      { id: "i3", name: "Rapsolja / matolja", kg: 0.5, kcal100: 900, cat: "torr", bestBefore: "" }
    ],
    outageStart: null
  };

  function loadState() {
    try {
      var raw = storeGet(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return Object.assign({}, DEFAULT_STATE, parsed, {
            items: Array.isArray(parsed.items) ? parsed.items : DEFAULT_STATE.items.slice()
          });
        }
      }
    } catch (_) {}
    return Object.assign({}, DEFAULT_STATE, { items: DEFAULT_STATE.items.map(function (x) { return Object.assign({}, x); }) });
  }

  var state = loadState();
  function saveState() {
    try { storeSet(KEY, JSON.stringify(state)); } catch (_) {}
  }

  function num(v, fallback) {
    var n = Number(String(v).replace(",", "."));
    return isFinite(n) && n >= 0 ? n : fallback;
  }

  function fmt(n, decimals) {
    if (!isFinite(n)) return "—";
    var d = decimals === undefined ? 1 : decimals;
    return Number(n.toFixed(d)).toLocaleString("sv-SE", { maximumFractionDigits: d });
  }

  function compute(st) {
    var people = st.adults + st.children;
    var dailyWater = people * st.waterPerPerson + (st.petCount > 0 ? st.petWaterPerDay : 0);
    var dailyKcal = st.adults * st.adultKcal + st.children * st.childKcal;
    var totalKcal = st.items.reduce(function (sum, it) {
      return sum + Math.max(0, num(it.kg, 0)) * 10 * Math.max(0, num(it.kcal100, 0));
    }, 0);
    var waterDays = dailyWater > 0 ? st.waterLiters / dailyWater : 0;
    var foodDays = dailyKcal > 0 ? totalKcal / dailyKcal : 0;
    var needWater = Math.max(0, dailyWater * st.targetDays - st.waterLiters);
    var needKcal = Math.max(0, dailyKcal * st.targetDays - totalKcal);
    return {
      people: people,
      dailyWater: dailyWater,
      dailyKcal: dailyKcal,
      totalKcal: totalKcal,
      waterDays: waterDays,
      foodDays: foodDays,
      needWater: needWater,
      needKcal: needKcal
    };
  }

  /* Exponera ren beräkningsfunktion för verifiering. */
  window.V4_FORRAD_COMPUTE = compute;

  var root = document.getElementById("fp-app");
  if (!root) return;

  var elAdults = document.getElementById("fp-adults");
  var elAdultKcal = document.getElementById("fp-adult-kcal");
  var elChildren = document.getElementById("fp-children");
  var elChildKcal = document.getElementById("fp-child-kcal");
  var elDays = document.getElementById("fp-days");
  var elWaterPP = document.getElementById("fp-water-pp");
  var elPets = document.getElementById("fp-pets");
  var elPetWater = document.getElementById("fp-pet-water");
  var elPetFood = document.getElementById("fp-pet-food");
  var elWaterHave = document.getElementById("fp-water-have");

  var elKpis = document.getElementById("fp-kpis");
  var elShop = document.getElementById("fp-shop");
  var elItemsBody = document.getElementById("fp-items-body");
  var elPrio = document.getElementById("fp-priority");
  var elPreset = document.getElementById("fp-preset");
  var elName = document.getElementById("fp-item-name");
  var elKg = document.getElementById("fp-item-kg");
  var elKcal = document.getElementById("fp-item-kcal");
  var elCat = document.getElementById("fp-item-cat");
  var elDate = document.getElementById("fp-item-date");
  var elOutageStatus = document.getElementById("fp-outage-status");
  var elIoStatus = document.getElementById("fp-io-status");

  PRESET_FOODS.forEach(function (f, idx) {
    elPreset.appendChild(el("option", { value: String(idx), text: f.name + " (" + f.kcal100 + " kcal/100 g · " + f.note + ")" }));
  });

  function syncInputsFromState() {
    elAdults.value = state.adults;
    elAdultKcal.value = state.adultKcal;
    elChildren.value = state.children;
    elChildKcal.value = state.childKcal;
    elDays.value = state.targetDays;
    elWaterPP.value = state.waterPerPerson;
    elPets.value = state.petCount;
    elPetWater.value = state.petWaterPerDay;
    elPetFood.value = state.petFoodDays;
    elWaterHave.value = state.waterLiters;
  }

  function readInputsToState() {
    state.adults = Math.floor(num(elAdults.value, 0));
    state.adultKcal = num(elAdultKcal.value, 2200);
    state.children = Math.floor(num(elChildren.value, 0));
    state.childKcal = num(elChildKcal.value, 1700);
    state.targetDays = Math.max(1, Math.floor(num(elDays.value, 7)));
    state.waterPerPerson = num(elWaterPP.value, 4);
    state.petCount = Math.floor(num(elPets.value, 0));
    state.petWaterPerDay = num(elPetWater.value, 0);
    state.petFoodDays = num(elPetFood.value, 0);
    state.waterLiters = num(elWaterHave.value, 0);
    saveState();
    render();
  }

  function render() {
    var c = compute(state);
    elKpis.replaceChildren(
      el("div", { class: "v4-kpi" }, [
        el("div", { class: "v4-kpi-val", id: "fp-kpi-water-days", text: c.dailyWater > 0 ? fmt(c.waterDays, 1) + " dygn" : "—" }),
        el("div", { class: "v4-kpi-lbl", text: "Vatten räcker (" + fmt(state.waterLiters, 1) + " L / " + fmt(c.dailyWater, 1) + " L/dygn)" })
      ]),
      el("div", { class: "v4-kpi" }, [
        el("div", { class: "v4-kpi-val", id: "fp-kpi-food-days", text: c.dailyKcal > 0 ? fmt(c.foodDays, 1) + " dygn" : "—" }),
        el("div", { class: "v4-kpi-lbl", text: "Mat räcker (" + fmt(c.totalKcal, 0) + " kcal / " + fmt(c.dailyKcal, 0) + " kcal/dygn)" })
      ]),
      el("div", { class: "v4-kpi" }, [
        el("div", { class: "v4-kpi-val", text: c.needWater > 0 ? "+" + fmt(c.needWater, 1) + " L" : "Mål uppnått" }),
        el("div", { class: "v4-kpi-lbl", text: "Vatten att komplettera för " + state.targetDays + " dygn" })
      ]),
      el("div", { class: "v4-kpi" }, [
        el("div", { class: "v4-kpi-val", text: c.needKcal > 0 ? "+" + fmt(c.needKcal, 0) + " kcal" : "Mål uppnått" }),
        el("div", { class: "v4-kpi-lbl", text: "Energi att komplettera för " + state.targetDays + " dygn" })
      ])
    );

    /* Inköpslista / komplettering */
    var shopList = el("ul");
    if (c.people === 0) {
      shopList.appendChild(el("li", { text: "Ange minst en vuxen eller ett barn i hushållet för att räkna ut behovet." }));
    } else {
      if (c.needWater > 0) {
        shopList.appendChild(el("li", { text: "Vatten: komplettera med " + fmt(c.needWater, 1) + " liter rena dunkar/flaskor för att nå " + state.targetDays + " dygn (" + fmt(state.waterPerPerson, 1) + " L/person/dygn)." }));
      } else {
        shopList.appendChild(el("li", { text: "Vattenmålet för " + state.targetDays + " dygn är uppfyllt (" + fmt(state.waterLiters, 1) + " L i förråd)." }));
      }
      if (c.needKcal > 0) {
        var oatsKg = c.needKcal / 3700;
        var oilKg = c.needKcal / 9000;
        shopList.appendChild(el("li", { text: "Energi: komplettera med " + fmt(c.needKcal, 0) + " kcal för " + state.targetDays + " dygn (motsvarar t.ex. ca " + fmt(oatsKg, 1) + " kg havre eller ca " + fmt(oilKg, 1) + " kg rapsolja enligt kapitel 5.1 — blanda kolhydrater, protein och fett)." }));
      } else {
        shopList.appendChild(el("li", { text: "Energimålet för " + state.targetDays + " dygn är uppfyllt (" + fmt(c.totalKcal, 0) + " kcal i förråd)." }));
      }
      if (state.petCount > 0) {
        var petNeed = Math.max(0, state.targetDays - state.petFoodDays);
        shopList.appendChild(el("li", {
          text: petNeed > 0
            ? "Husdjur (" + state.petCount + " st): komplettera med foder för " + fmt(petNeed, 1) + " dygn (du har angett " + fmt(state.petFoodDays, 1) + " dygn). Vattenbehov " + fmt(state.petWaterPerDay, 1) + " L/dygn ingår i vattenkalkylen."
            : "Husdjur (" + state.petCount + " st): foderförrådet täcker " + state.targetDays + " dygn."
        }));
      }
    }
    elShop.replaceChildren(shopList);

    /* Förrådstabell */
    elItemsBody.replaceChildren();
    if (!state.items.length) {
      elItemsBody.appendChild(el("tr", null, el("td", { colspan: "6", text: "Inga livsmedel inlagda ännu." })));
    } else {
      state.items.forEach(function (it, i) {
        var itemKcal = Math.max(0, num(it.kg, 0)) * 10 * Math.max(0, num(it.kcal100, 0));
        var rmBtn = el("button", { type: "button", class: "v4-btn", text: "Ta bort" });
        rmBtn.addEventListener("click", function () {
          state.items.splice(i, 1);
          saveState();
          render();
        });
        elItemsBody.appendChild(el("tr", null, [
          el("td", { text: it.name }),
          el("td", { text: CAT_LABEL[it.cat] || it.cat }),
          el("td", { text: fmt(num(it.kg, 0), 2) + " kg" }),
          el("td", { text: fmt(num(it.kcal100, 0), 0) + " kcal/100 g (" + fmt(itemKcal, 0) + " kcal)" }),
          el("td", { text: it.bestBefore || "—" }),
          el("td", { class: "no-print" }, rmBtn)
        ]));
      });
    }

    /* Prioriteringslista: ät först */
    var sorted = state.items.slice().sort(function (a, b) {
      var ca = CAT_ORDER[a.cat] || 9;
      var cb = CAT_ORDER[b.cat] || 9;
      if (ca !== cb) return ca - cb;
      if (a.bestBefore && b.bestBefore) return a.bestBefore.localeCompare(b.bestBefore);
      if (a.bestBefore) return -1;
      if (b.bestBefore) return 1;
      return a.name.localeCompare(b.name, "sv");
    });
    var ol = el("ol");
    if (!sorted.length) {
      ol.appendChild(el("li", { text: "Lägg till varor ovan för att se i vilken ordning de bör användas." }));
    } else {
      sorted.forEach(function (it) {
        var extra = it.bestBefore ? " · bäst före " + it.bestBefore : "";
        ol.appendChild(el("li", { text: it.name + " (" + fmt(num(it.kg, 0), 2) + " kg) — " + (CAT_LABEL[it.cat] || it.cat) + extra }));
      });
    }
    elPrio.replaceChildren(ol);

    renderOutage();
  }

  function renderOutage() {
    if (!state.outageStart) {
      elOutageStatus.replaceChildren(el("p", { text: "Ingen aktiv strömavbrottstimer. Klicka på 'Starta timer nu' när strömmen går för att notera starttiden." }));
      return;
    }
    var startMs = Date.parse(state.outageStart);
    if (!isFinite(startMs)) {
      elOutageStatus.replaceChildren(el("p", { text: "Ogiltig starttid sparad." }));
      return;
    }
    var diffMin = Math.max(0, Math.floor((Date.now() - startMs) / 60000));
    var h = Math.floor(diffMin / 60);
    var m = diffMin % 60;
    var startStr = new Date(startMs).toLocaleString("sv-SE");
    elOutageStatus.replaceChildren(
      el("p", null, [el("strong", { text: "Strömavbrott noterat: " }), startStr + " — förfluten tid: " + h + " tim " + m + " min."]),
      el("p", { text: "Råd (Livsmedelsverket): Håll kylskåpet och frysen stängda så länge som möjligt. Bedömningen av maten beror på hur länge strömmen varit borta och vilken starttemperatur kylen hade — verktyget ger därför inget automatiskt klartecken om matsäkerhet. En full, välisolerad frys håller kylan i 24–48 timmar om locket hålls stängt (kapitel 1.1)." })
    );
  }

  [elAdults, elAdultKcal, elChildren, elChildKcal, elDays, elWaterPP, elPets, elPetWater, elPetFood, elWaterHave].forEach(function (inp) {
    inp.addEventListener("input", readInputsToState);
    inp.addEventListener("change", readInputsToState);
  });

  document.getElementById("fp-fill-preset").addEventListener("click", function () {
    var f = PRESET_FOODS[Number(elPreset.value) || 0];
    if (!f) return;
    elName.value = f.name;
    elKcal.value = f.kcal100;
    elCat.value = f.cat;
    if (!elKg.value) elKg.value = "1";
  });

  document.getElementById("fp-add-item").addEventListener("click", function () {
    var name = elName.value.trim();
    var kg = num(elKg.value, 0);
    var kcal100 = num(elKcal.value, 0);
    if (!name || kg <= 0) {
      elIoStatus.textContent = "Ange varunamn och mängd i kg (> 0).";
      return;
    }
    state.items.push({
      id: "i" + Date.now(),
      name: name,
      kg: kg,
      kcal100: kcal100,
      cat: elCat.value || "torr",
      bestBefore: elDate.value || ""
    });
    elName.value = "";
    elKg.value = "";
    elKcal.value = "";
    elDate.value = "";
    elIoStatus.textContent = "Vara tillagd.";
    saveState();
    render();
  });

  document.getElementById("fp-outage-start").addEventListener("click", function () {
    state.outageStart = new Date().toISOString();
    saveState();
    renderOutage();
  });
  document.getElementById("fp-outage-clear").addEventListener("click", function () {
    state.outageStart = null;
    saveState();
    renderOutage();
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

  document.getElementById("fp-export-json").addEventListener("click", function () {
    downloadBlob("forradsplan-v4.json", "application/json;charset=utf-8", JSON.stringify(state, null, 2));
    elIoStatus.textContent = "Exporterade JSON-fil.";
  });

  document.getElementById("fp-export-csv").addEventListener("click", function () {
    var lines = ["Namn;Kategori;Kg;kcal_per_100g;Total_kcal;Bast_fore"];
    state.items.forEach(function (it) {
      var tot = Math.round(num(it.kg, 0) * 10 * num(it.kcal100, 0));
      var row = [it.name, CAT_LABEL[it.cat] || it.cat, it.kg, it.kcal100, tot, it.bestBefore || ""].map(function (v) {
        return '"' + String(v).replace(/"/g, '""') + '"';
      });
      lines.push(row.join(";"));
    });
    downloadBlob("forradsplan-v4.csv", "text/csv;charset=utf-8", lines.join("\n"));
    elIoStatus.textContent = "Exporterade CSV-fil.";
  });

  document.getElementById("fp-import-json").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object") throw new Error("Ogiltig JSON");
        state = Object.assign({}, DEFAULT_STATE, parsed, {
          items: Array.isArray(parsed.items) ? parsed.items : []
        });
        saveState();
        syncInputsFromState();
        render();
        elIoStatus.textContent = "Importerade förrådsplan från " + file.name + ".";
      } catch (_) {
        elIoStatus.textContent = "Kunde inte läsa filen. Kontrollera att den är en giltig JSON-export.";
      }
    };
    reader.readAsText(file, "utf-8");
    ev.target.value = "";
  });

  document.getElementById("fp-print").addEventListener("click", function () { window.print(); });

  syncInputsFromState();
  render();
  setInterval(renderOutage, 30000);
})();

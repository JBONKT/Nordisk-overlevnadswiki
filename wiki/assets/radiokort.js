/* Radiokort för svenska nödfrekvenser, P4, PMR446 och Meshtastic (v4, 100 % offline).
 * Källor: Krisinformation.se (lokal P4), PTSFS 2025:1 (PMR446: 446,0–446,2 MHz, max 500 mW e.r.p.,
 * handhållen med integrerad antenn; 869,40–869,65 MHz ospecificerad upp till 500 mW e.r.p.),
 * Meshtastic (EU_868 & EU_433 för Sverige; EU_868 869,4–869,65 MHz med 10 % sändningscykel),
 * samt wikins kapitel 13.1 (FM/SW, CB 27 MHz, jaktradio 155/31 MHz, amatörradio HF NVIS).
 */
(function () {
  "use strict";

  var KEY = "overlevnad_v4_radiokort_v1";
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

  var RADIO_TYPES = {
    p4: {
      name: "FM-radio / Sveriges Radio P4",
      band: "87,5–108 MHz (FM)",
      power: "Enbart mottagning",
      license: "Inget tillstånd krävs (mottagare)",
      range: "Lokal/regional täckning",
      use: "Information om läget, väder, vattenhämtning, evakuering och VMA.",
      note: "En webbsida kan inte ta emot FM-radio; kräver egen batteri- eller vevradio.",
      source: "Krisinformation.se (spec B.6) & Kapitel 13.1"
    },
    pmr446: {
      name: "PMR446 (handhållen kortdistansradio)",
      band: "446,0–446,2 MHz",
      power: "Högst 500 mW e.r.p. (handhållen med integrerad antenn)",
      license: "Undantagen från tillståndsplikt enligt PTSFS 2025:1",
      range: "Ca 0,5–2 km i tät skog/bebyggelse (längre vid fri sikt)",
      use: "Enkel talkommunikation inom familj, gård, grannskap och vaktrundor.",
      note: "Okrypterad — alla på samma kanal hör. Integrerad antenn krävs enligt PTSFS 2025:1.",
      source: "PTSFS 2025:1 (spec B.6) & Kapitel 13.1"
    },
    meshtastic: {
      name: "Meshtastic / LoRa (EU_868 / EU_433)",
      band: "EU_868: 869,40–869,65 MHz (även EU_433 anges för Sverige)",
      power: "Ospecificerad användning upp till 500 mW e.r.p. (PTSFS 2025:1); 10 % sändningscykel för EU_868 (Meshtastic)",
      license: "Undantagen från tillståndsplikt inom PTSFS 2025:1-gränser",
      range: "2–10+ km per hopp vid fri sikt; längre via högt placerade relänoder",
      use: "Strömsnål krypterad text och position i mesh-nät utan mobilnät.",
      note: "Kräver separat LoRa-hårdvara. OBS: delad position i ett mesh-nät kan avslöja var människor befinner sig.",
      source: "PTSFS 2025:1 & Meshtastic-dokumentation (spec B.6) samt Kapitel 13.1"
    },
    cb: {
      name: "CB-radio (27 MHz)",
      band: "27 MHz",
      power: "4 W AM/FM, 12 W SSB",
      license: "Licensfri (kontrollera gällande PTS-föreskrift)",
      range: "Ca 5–20+ km lokalt (kanal 9 internationell nödkanal)",
      use: "Fordon och basstation med större antenn.",
      note: "Större antenner, sämre bärbarhet och mer atmosfäriskt brus.",
      source: "Kapitel 13.1 [54]"
    },
    jakt: {
      name: "Svensk jaktradio (155 / 31 MHz)",
      band: "155 MHz (VHF) eller 31 MHz",
      power: "5 W",
      license: "Kontrollera aktuella villkor i PTS föreskrifter (tillståndsfria jaktkanaler har specifika krav)",
      range: "Ca 3–8+ km i skog (155 MHz)",
      use: "Robust räckvidd i svensk skog och kuperad terräng.",
      note: "Okrypterad; sänd aldrig på kanaler som kräver tillstånd.",
      source: "Kapitel 13.1 [59] & Spec B.6"
    },
    amator: {
      name: "Amatörradio / HF NVIS (kortvåg)",
      band: "80 m (~3,5 MHz) natt/vinter & 40 m (~7 MHz) dag",
      power: "Enligt amatörradiobestämmelser",
      license: "Kräver amatörradiocertifikat / tillstånd för sändning",
      range: "0–500 km utan dödzon (regional förbindelse mellan län)",
      use: "Regional kommunikation utan master eller satelliter.",
      note: "Sänd inte utan tillstånd; mottagning av kortvåg kräver inget tillstånd.",
      source: "Kapitel 13.1 [53]"
    }
  };

  var DEFAULT_CARD = {
    household: "",
    p4Main: "",
    p4Backup: "",
    pmrMain: "Kanal 1",
    pmrBackup: "",
    listenTimes: "Varje hel timme (t.ex. kl. 08:00, 12:00, 18:00)",
    meshRegion: "EU_868",
    meshChannel: "",
    notes: ""
  };

  function loadState() {
    try {
      var raw = storeGet(KEY);
      if (raw) return Object.assign({}, DEFAULT_CARD, JSON.parse(raw));
    } catch (_) {}
    return Object.assign({}, DEFAULT_CARD);
  }

  var state = loadState();
  function saveState() {
    try { storeSet(KEY, JSON.stringify(state)); } catch (_) {}
  }

  var elCard = document.getElementById("rk-card-view");
  if (!elCard) return;

  var fields = {
    household: document.getElementById("rk-household"),
    p4Main: document.getElementById("rk-p4-main"),
    p4Backup: document.getElementById("rk-p4-backup"),
    pmrMain: document.getElementById("rk-pmr-main"),
    pmrBackup: document.getElementById("rk-pmr-backup"),
    listenTimes: document.getElementById("rk-listen"),
    meshRegion: document.getElementById("rk-mesh-region"),
    meshChannel: document.getElementById("rk-mesh-channel"),
    notes: document.getElementById("rk-notes")
  };
  var elSelector = document.getElementById("rk-selector");
  var elSelResult = document.getElementById("rk-selector-result");
  var elIoStatus = document.getElementById("rk-io-status");

  function syncInputs() {
    Object.keys(fields).forEach(function (k) {
      if (fields[k]) fields[k].value = state[k] || "";
    });
  }

  function renderCard() {
    var dl = el("dl", { class: "v4-kv" }, [
      el("dt", { text: "Hushåll / plats" }), el("dd", { text: state.household || "(ej ifyllt)" }),
      el("dt", { text: "Lokal P4-frekvens (FM)" }), el("dd", { text: state.p4Main || "(fyll i din lokala P4-frekvens i MHz)" }),
      el("dt", { text: "Reservfrekvens P4" }), el("dd", { text: state.p4Backup || "—" }),
      el("dt", { text: "PMR446 primär kanal" }), el("dd", { text: state.pmrMain || "—" }),
      el("dt", { text: "PMR446 reservkanal" }), el("dd", { text: state.pmrBackup || "—" }),
      el("dt", { text: "Överenskomna lyssningstider" }), el("dd", { text: state.listenTimes || "—" }),
      el("dt", { text: "Meshtastic-region" }), el("dd", { text: (state.meshRegion || "EU_868") + (state.meshRegion === "EU_868" ? " (869,40–869,65 MHz · max 500 mW e.r.p. · 10 % sändningscykel)" : " (Sverige)") }),
      el("dt", { text: "Meshtastic kanal / anteckning" }), el("dd", { text: state.meshChannel || "—" }),
      el("dt", { text: "Övriga nödanteckningar" }), el("dd", { text: state.notes || "—" })
    ]);
    elCard.replaceChildren(
      el("h3", { text: "Hushållets radiokort (utskrivbart A4)" }),
      dl,
      el("p", { class: "v4-status", text: "Påminnelse: PMR446 (446,0–446,2 MHz, max 500 mW e.r.p., integrerad antenn) är okrypterad. Delad position i Meshtastic kan avslöja var människor befinner sig. Sänd inte på tillståndspliktiga kanaler. Källor: Krisinformation.se, PTSFS 2025:1, Meshtastic (tabell daterad 2026-12-31)." })
    );
  }

  function renderSelector() {
    var key = elSelector.value;
    var r = RADIO_TYPES[key] || RADIO_TYPES.p4;
    elSelResult.replaceChildren(
      el("h3", { text: r.name }),
      el("dl", { class: "v4-kv" }, [
        el("dt", { text: "Frekvensband" }), el("dd", { text: r.band }),
        el("dt", { text: "Effekt / gräns" }), el("dd", { text: r.power }),
        el("dt", { text: "Tillstånd" }), el("dd", { text: r.license }),
        el("dt", { text: "Typisk räckvidd" }), el("dd", { text: r.range }),
        el("dt", { text: "Passar bäst för" }), el("dd", { text: r.use }),
        el("dt", { text: "Viktig begränsning" }), el("dd", { text: r.note }),
        el("dt", { text: "Källa" }), el("dd", { text: r.source })
      ])
    );
  }

  Object.keys(fields).forEach(function (k) {
    fields[k].addEventListener("input", function () {
      state[k] = fields[k].value;
      saveState();
      renderCard();
    });
    fields[k].addEventListener("change", function () {
      state[k] = fields[k].value;
      saveState();
      renderCard();
    });
  });

  elSelector.addEventListener("change", renderSelector);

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

  document.getElementById("rk-export").addEventListener("click", function () {
    downloadBlob("radiokort-v4.json", "application/json;charset=utf-8", JSON.stringify(state, null, 2));
    elIoStatus.textContent = "Exporterade radiokort som JSON.";
  });

  document.getElementById("rk-import").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object") throw new Error("Ogiltig");
        state = Object.assign({}, DEFAULT_CARD, parsed);
        saveState();
        syncInputs();
        renderCard();
        elIoStatus.textContent = "Importerade radiokort från " + file.name + ".";
      } catch (_) {
        elIoStatus.textContent = "Kunde inte läsa JSON-filen.";
      }
    };
    reader.readAsText(file, "utf-8");
    ev.target.value = "";
  });

  document.getElementById("rk-print").addEventListener("click", function () { window.print(); });

  syncInputs();
  renderCard();
  renderSelector();
})();

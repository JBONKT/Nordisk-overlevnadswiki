/* Första hjälpen-beslutsträd med HLR-metronom (v4, 100 % offline, ingen AI).
 * Källor: 1177 Vårdguiden (via spec B.2: vuxen-HLR 100–120 tryck/min, 30 tryck och 2 inblåsningar),
 * samt wikins kapitel 2.1 (hypotermi), 7.1 (C-ABCDE, blödning, luftväg), 7.3 (brännskador),
 * 8 (adrenalinpenna) och 10 (metanol/förgiftning).
 * Inga påhittade läkemedelsdoser eller kompressionsdjup.
 */
(function () {
  "use strict";

  var KEY = "overlevnad_v4_hlr_prefs";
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

  var TREES = {
    hlr: {
      title: "Hjärtstopp / HLR",
      adult: {
        start: "q1",
        nodes: {
          q1: {
            q: "Reagerar personen när du ropar och skakar försiktigt i axlarna?",
            yes: "awake",
            no: "q2"
          },
          awake: {
            action: "Personen är vaken. Kontrollera om det finns blödning, bröstsmärta eller andningsbesvär. Ring 112 vid akut sjukdom eller skada.",
            source: "Kapitel 7.1 (C-ABCDE)"
          },
          q2: {
            q: "Andas personen normalt? (Titta, lyssna och känn efter normal andning — enstaka flämtningar är inte normal andning.)",
            yes: "side",
            no: "cpr"
          },
          side: {
            action: "Personen är medvetslös men andas normalt. Kontrollera att mun och svalg är fria, lägg personen i stabilt sidoläge, skydda mot kyla och ring 112. Övervaka andningen oavbrutet.",
            source: "Kapitel 7.1 (Airway & hypotermi)"
          },
          cpr: {
            action: "Larma 112 direkt (sätt på högtalartelefon) och starta vuxen-HLR: ge växelvis 30 bröstkompressioner i takt 100–120 tryck per minut och 2 inblåsningar. Använd metronomen nedan för rätt takt. Fortsätt utan avbrott tills hjälp tar över eller personen visar säkra livstecken.",
            source: "1177 HLR (spec B.2: 100–120 tryck/min, 30:2). OBS: kompressionsdjup i cm anges inte i spec/wiki och utelämnas här.",
            showMetronome: true
          }
        }
      },
      child: {
        start: "cq1",
        nodes: {
          cq1: {
            q: "Är barnet medvetslöst eller andas inte normalt?",
            yes: "ccpr",
            no: "cawake"
          },
          cawake: {
            action: "Barnet är vaket och andas normalt. Kontrollera skador, skydda mot kyla och ring 112 vid allvarligt tillstånd (eller 1177 för sjukvårdsrådgivning när nät finns).",
            source: "Kapitel 7.1"
          },
          ccpr: {
            action: "Ring 112 omedelbart och följ larmoperatörens muntliga instruktioner för barn-HLR. Detaljerat protokoll för barn-HLR (inledande inblåsningar, cykel och djup) finns inte i specen eller wikin och utelämnas här för att inga medicinska uppgifter ska gissas.",
            source: "1177 / Svenska HLR-rådet (utelämnad detalj redovisas enligt källregel)"
          }
        }
      }
    },
    blodning: {
      title: "Kraftig blödning",
      adult: {
        start: "b1",
        nodes: {
          b1: {
            q: "Sprutar blodet pulserande eller blöder det kraftigt trots att du trycker hårt direkt mot såret med en ren duk/kompress?",
            yes: "b2",
            no: "b_ok"
          },
          b_ok: {
            action: "Behåll hårt direkt tryck mot såret (lägg tryckförband). Lägg personen plant (eventuellt med benen lätt höjda vid blodförlust) och skydda mot nedkylning — trauma i kombination med hypotermi ned till 33 °C ökar dödligheten med upp till 40 %. Ring 112.",
            source: "Kapitel 7.1 (C-ABCDE) & Kapitel 2.1"
          },
          b2: {
            q: "Sitter den okontrollerade blödningen på en arm eller ett ben?",
            yes: "b_tq",
            no: "b_pack"
          },
          b_tq: {
            action: "Sätt ett avsnörande förband (tourniquet) minst 5–7 cm ovanför såret — aldrig över en led. Dra åt tills blödningen helt upphör och skriv klockslaget på patientens panna. Ring 112. En tourniquet som sitter över 2 timmar riskerar nerv-/vävnadsskada men räddar livet.",
            source: "Kapitel 7.1 (Catastrophic bleeding)"
          },
          b_pack: {
            action: "Tryck omedelbart och oavbrutet hårt direkt mot såret med ren duk/kompress. Vid öppet sugande bröstsår: täck med lufttät plast/förband tejpat på tre sidor (ventilfunktion). Skydda mot kyla och ring 112.",
            source: "Kapitel 7.1 (C-ABCDE)"
          }
        }
      },
      child: null
    },
    luftvag: {
      title: "Luftvägsstopp / kvävning",
      adult: {
        start: "l1",
        nodes: {
          l1: {
            q: "Är personen medvetslös?",
            yes: "l_uncon",
            no: "l_awake"
          },
          l_uncon: {
            action: "Ring 112 omedelbart. Kontrollera att mun och svalg är fria. Om personen andas normalt: lägg i stabilt sidoläge. Om personen inte andas normalt: starta HLR (30 tryck och 2 inblåsningar i 100–120 tryck/min för vuxen).",
            source: "Kapitel 7.1 & 1177 HLR (spec B.2)"
          },
          l_awake: {
            action: "Ring 112 om personen inte kan hosta, tala eller andas. Kontrollera om synligt hinder finns i munnen. Exakt antal ryggslag och buktryck (vuxen/barn) finns inte i specen eller wikin och utelämnas därför — följ 112-operatörens anvisningar och se 1177.",
            source: "Kapitel 7.1 & 1177 (spec B.2)"
          }
        }
      },
      child: null
    },
    anafylaxi: {
      title: "Anafylaxi (svår allergisk reaktion)",
      adult: {
        start: "a1",
        nodes: {
          a1: {
            q: "Har personen en egen förskriven adrenalinpenna (t.ex. EpiPen) med klar vätska?",
            yes: "a_pen",
            no: "a_nopen"
          },
          a_pen: {
            action: "Ring 112 direkt. Hjälp personen att använda sin egen förskrivna adrenalinpenna enligt läkarens och förpackningens anvisning (kontrollera att vätskan är klar, inte brun/grumlig). Övervaka andningen och var beredd på HLR om personen blir medvetslös utan normal andning.",
            source: "1177 (spec B.2) & Kapitel 8 (adrenalinpenna). Inga läkemedelsdoser anges här."
          },
          a_nopen: {
            action: "Ring 112 omedelbart och meddela misstänkt anafylaxi. Övervaka luftväg och andning kontinuerligt. Skydda mot kyla och var beredd att starta HLR om normal andning upphör.",
            source: "1177 (spec B.2) & Kapitel 7.1"
          }
        }
      },
      child: null
    },
    brannskada: {
      title: "Brännskador",
      adult: {
        start: "br1",
        nodes: {
          br1: {
            q: "Är brännskadan större än 10–15 % av kroppsytan (vuxen) eller 5–10 % (barn)? (Patientens egen handflata inkl. fingrar motsvarar ca 1 %.)",
            yes: "br_big",
            no: "br_small"
          },
          br_big: {
            action: "Ring 112. Kyl genast med svalt (inte iskallt) rinnande vatten i 15–20 minuter. Ta bort ringar, klockor och kläder som inte bränt fast. Använd aldrig is, smör, olja eller mjöl. Stick inte hål på hela blåsor. Ge vätskeersättning (ORS) i små klunkar om personen är vaken och kan dricka, håll personen varm (bränd hud tappar värmereglering) och täck med icke-vidhäftande förband (t.ex. ren plastfolie i akutskedet).",
            source: "Kapitel 7.3 (Brännskador)"
          },
          br_small: {
            action: "Kyl genast med svalt (inte iskallt) rinnande vatten i 15–20 minuter. Ta bort ringar, klockor och kläder som inte bränt fast. Använd aldrig is, smör, olja eller mjöl. Stick inte hål på hela blåsor — den hela huden är ett sterilt skydd. Skydda med rent, icke-vidhäftande förband och håll noggrann hygien. Ring 112 vid brännskada i ansikte/luftväg eller fullhudsskada (vit/läderartad/förkolnad).",
            source: "Kapitel 7.3 (Brännskador)"
          }
        }
      },
      child: null
    },
    hypotermi: {
      title: "Hypotermi (nedkylning)",
      adult: {
        start: "h1",
        nodes: {
          h1: {
            q: "Är personen vaken och skakar (frossbrytningar)?",
            yes: "h_mild",
            no: "h2"
          },
          h_mild: {
            action: "Stadie 1 (mild hypotermi, ca 35–32 °C): Ta personen in i skydd, byt blöta kläder mot torrt, isolera från marken och ge varm söt dryck. Lätt rörelse kan hjälpa om personen är stabil.",
            source: "Kapitel 2.1 (Schweiziska skalan)"
          },
          h2: {
            q: "Är personen slö/förvirrad och har slutat skaka, eller medvetslös?",
            yes: "h_severe",
            no: "h_mild"
          },
          h_severe: {
            action: "Stadie 2–4 (måttlig till svår hypotermi, <32 °C — livsfarligt varningstecken!): Ring 112. Hantera personen ytterst varsamt i horisontellt läge (häftig rörelse kan utlösa hjärtarytmi). Ge ingen dryck om medvetandesänkt. Isolera i sovsäck/filtar med värmekälla mot bål, armhålor och ljumskar (aldrig direkt mot bar hud). Håll luftvägen fri. Vid livlöshet: kontrollera andning och puls i minst 60 sekunder.",
            source: "Kapitel 2.1 (Schweiziska skalan)"
          }
        }
      },
      child: null
    },
    forgiftning: {
      title: "Förgiftning",
      adult: {
        start: "f1",
        nodes: {
          f1: {
            q: "Är personen medvetslös, slö, har andningspåverkan eller misstänks ha druckit metanol / teknisk sprit?",
            yes: "f_112",
            no: "f_call"
          },
          f_112: {
            action: "Ring 112 omedelbart (begär Giftinformationscentralen vid behov). Lägg medvetslös men andande person i stabilt sidoläge. Spara förpackningen eller ämnet för identifiering. Vid metanol/fördroppar krävs akut sjukvård (metanol kan ge permanent blindhet och död).",
            source: "Kapitel 7.1, Kapitel 10 (Metanolvarning) & Giftinformationscentralen via 112"
          },
          f_call: {
            action: "Kontakta Giftinformationscentralen via 112 (akut) eller 010-456 6700 (mindre akut, när telefonnät fungerar). Spara förpackningen. Framkalla inte kräkning och ge inga egna motgifter på chans — exakta motgifts- eller koldoser finns inte i wikin och utelämnas här.",
            source: "Spec B.2 & Giftinformationscentralen"
          }
        }
      },
      child: null
    }
  };

  var ageGroup = "adult";
  var currentTopic = "hlr";
  var currentNodeId = "q1";
  var historyStack = [];

  var elTopicGrid = document.getElementById("fh-topics");
  var elStepBox = document.getElementById("fh-step-box");
  var btnAdult = document.getElementById("fh-age-adult");
  var btnChild = document.getElementById("fh-age-child");

  function getBranch(topicKey) {
    var t = TREES[topicKey];
    if (!t) return null;
    if (ageGroup === "child" && t.child) return t.child;
    return t.adult;
  }

  function selectTopic(key) {
    currentTopic = key;
    var b = getBranch(key);
    currentNodeId = b.start;
    historyStack = [];
    renderTopics();
    renderStep();
  }

  function renderTopics() {
    elTopicGrid.replaceChildren();
    Object.keys(TREES).forEach(function (k) {
      var btn = el("button", {
        type: "button",
        class: "v4-big-btn" + (k === currentTopic ? " active" : ""),
        "data-topic": k,
        text: TREES[k].title
      });
      btn.addEventListener("click", function () { selectTopic(k); });
      elTopicGrid.appendChild(btn);
    });
  }

  function renderStep() {
    var t = TREES[currentTopic];
    var b = getBranch(currentTopic);
    var node = b.nodes[currentNodeId];
    elStepBox.replaceChildren();
    elStepBox.appendChild(el("div", { class: "v4-status", text: t.title + " · " + (ageGroup === "child" ? "Barn" : "Vuxen") }));
    if (ageGroup === "child" && !t.child) {
      elStepBox.appendChild(el("p", { class: "v4-status", text: "Obs: för detta avsnitt visas wikins gemensamma råd; särskilda barnvärden anges där wikin har dem (t.ex. brännskada >5–10 %). Ring 112 vid osäkerhet." }));
    }
    if (node.q) {
      elStepBox.appendChild(el("p", { class: "v4-step-q", text: node.q }));
      var row = el("div", { class: "v4-actions" });
      var y = el("button", { type: "button", class: "v4-btn v4-btn-primary", text: "Ja" });
      var n = el("button", { type: "button", class: "v4-btn", text: "Nej" });
      y.addEventListener("click", function () { historyStack.push(currentNodeId); currentNodeId = node.yes; renderStep(); });
      n.addEventListener("click", function () { historyStack.push(currentNodeId); currentNodeId = node.no; renderStep(); });
      row.appendChild(y);
      row.appendChild(n);
      elStepBox.appendChild(row);
    } else {
      elStepBox.appendChild(el("p", { class: "v4-step-q", text: "Åtgärd:" }));
      elStepBox.appendChild(el("p", { text: node.action }));
      elStepBox.appendChild(el("p", { class: "v4-status", text: "Källa: " + node.source }));
    }
    if (historyStack.length) {
      var back = el("button", { type: "button", class: "v4-btn", text: "← Föregående fråga" });
      back.addEventListener("click", function () { currentNodeId = historyStack.pop(); renderStep(); });
      var restart = el("button", { type: "button", class: "v4-btn", text: "Börja om" });
      restart.addEventListener("click", function () { selectTopic(currentTopic); });
      elStepBox.appendChild(el("div", { class: "v4-actions" }, [back, restart]));
    }
  }

  btnAdult.addEventListener("click", function () {
    ageGroup = "adult";
    btnAdult.setAttribute("aria-pressed", "true");
    btnChild.setAttribute("aria-pressed", "false");
    selectTopic(currentTopic);
  });
  btnChild.addEventListener("click", function () {
    ageGroup = "child";
    btnAdult.setAttribute("aria-pressed", "false");
    btnChild.setAttribute("aria-pressed", "true");
    selectTopic(currentTopic);
  });

  /* ---- HLR-metronom (Web Audio + visuell takt, fungerar helt utan ljud) ---- */
  var bpm = Number(storeGet(KEY + "_bpm")) || 110;
  if (bpm < 100 || bpm > 120) bpm = 110;
  var soundOn = storeGet(KEY + "_sound") !== "0";
  var running = false;
  var timerId = null;
  var audioCtx = null;
  var audioBlocked = false;
  var beatCount = 0;
  var beatTimestamps = [];
  var phase = "compress"; /* "compress" (1..30) eller "breath" (1..2) */
  var phaseStep = 0;

  var elBpm = document.getElementById("hlr-bpm");
  var elBpmVal = document.getElementById("hlr-bpm-val");
  var elToggle = document.getElementById("hlr-toggle");
  var elSound = document.getElementById("hlr-sound");
  var elPulse = document.getElementById("hlr-pulse");
  var elPhase = document.getElementById("hlr-phase");
  var elAudioNote = document.getElementById("hlr-audio-note");

  elBpm.value = String(bpm);
  elBpmVal.textContent = bpm + " tryck/min";
  elSound.setAttribute("aria-pressed", soundOn ? "true" : "false");
  elSound.textContent = soundOn ? "Ljud: På" : "Ljud: Av (bara visuellt)";

  function playClick(high) {
    if (!soundOn || audioBlocked) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        audioBlocked = true;
        elAudioNote.textContent = "Web Audio saknas i webbläsaren — metronomen körs visuellt.";
        return;
      }
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(function () {});
      }
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = high ? 1000 : 720;
      gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.045);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.05);
    } catch (_) {
      audioBlocked = true;
      elAudioNote.textContent = "Ljudet blockerades — metronomen fortsätter visuellt.";
    }
  }

  function tick() {
    if (!running) return;
    beatCount += 1;
    beatTimestamps.push(performance.now());
    if (beatTimestamps.length > 40) beatTimestamps.shift();

    phaseStep += 1;
    var isBreath = false;
    if (phase === "compress") {
      if (phaseStep > 30) {
        phase = "breath";
        phaseStep = 1;
        isBreath = true;
      }
    } else {
      isBreath = true;
      if (phaseStep > 2) {
        phase = "compress";
        phaseStep = 1;
        isBreath = false;
      }
    }

    elPulse.textContent = isBreath ? "B" + phaseStep : String(phaseStep);
    elPulse.classList.remove("beat", "breath");
    elPulse.classList.add(isBreath ? "breath" : "beat");
    setTimeout(function () { elPulse.classList.remove("beat"); }, 90);

    elPhase.textContent = isBreath
      ? "Inblåsning " + phaseStep + " av 2 (återgå sedan direkt till 30 tryck)"
      : "Bröstkompression " + phaseStep + " av 30 (" + bpm + " tryck/min)";

    playClick(phaseStep === 1);
  }

  function startMetronome() {
    if (running) return;
    running = true;
    phase = "compress";
    phaseStep = 0;
    beatCount = 0;
    beatTimestamps = [];
    elToggle.textContent = "Stoppa metronom";
    elToggle.classList.add("v4-btn-danger");
    elToggle.classList.remove("v4-btn-primary");
    tick();
    var intervalMs = Math.round(60000 / bpm);
    timerId = setInterval(tick, intervalMs);
  }

  function stopMetronome() {
    running = false;
    if (timerId !== null) { clearInterval(timerId); timerId = null; }
    elToggle.textContent = "Starta HLR-metronom";
    elToggle.classList.remove("v4-btn-danger");
    elToggle.classList.add("v4-btn-primary");
    elPulse.classList.remove("beat", "breath");
    elPulse.textContent = "30:2";
    elPhase.textContent = "Stoppad. Vuxen-HLR: 100–120 tryck/min, växelvis 30 tryck och 2 inblåsningar (1177).";
  }

  elToggle.addEventListener("click", function () {
    if (running) stopMetronome();
    else startMetronome();
  });

  elBpm.addEventListener("input", function () {
    bpm = Math.min(120, Math.max(100, Number(elBpm.value) || 110));
    elBpmVal.textContent = bpm + " tryck/min";
    storeSet(KEY + "_bpm", String(bpm));
    if (running) {
      clearInterval(timerId);
      timerId = setInterval(tick, Math.round(60000 / bpm));
    }
  });

  elSound.addEventListener("click", function () {
    soundOn = !soundOn;
    storeSet(KEY + "_sound", soundOn ? "1" : "0");
    elSound.setAttribute("aria-pressed", soundOn ? "true" : "false");
    elSound.textContent = soundOn ? "Ljud: På" : "Ljud: Av (bara visuellt)";
  });

  /* Exponera statistik för automatisk taktmätning i test. */
  window.V4_HLR_STATS = function () {
    return { running: running, bpm: bpm, beatCount: beatCount, timestamps: beatTimestamps.slice() };
  };

  renderTopics();
  renderStep();
})();

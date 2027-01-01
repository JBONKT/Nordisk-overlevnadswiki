/* Riktig offlinekarta (v4, 100 % offline via Leaflet 1.9.4 + PMTiles 4.5.0).
 * Öppnar lokal raster-.pmtiles-fil samt GeoJSON-/GPX-lager (t.ex. skyddsrum, vård, apotek, vatten).
 * Inga externa kartanrop. Utan laddad kartfil visas ett ärligt koordinatnät (WGS84) över Sverige.
 * Licenser: Leaflet (BSD-2-Clause), PMTiles (BSD-3-Clause), OSM-data (ODbL, © OpenStreetMap contributors).
 */
(function () {
  "use strict";

  var KEY = "overlevnad_v4_karta_v1";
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

  var CATS = {
    skyddsrum: { label: "Skyddsrum", color: "#b45309" },
    vard: { label: "Vård", color: "#dc2626" },
    apotek: { label: "Apotek", color: "#15803d" },
    vatten: { label: "Vatten", color: "#0284c7" },
    egna: { label: "Egna punkter", color: "#6d28d9" }
  };

  function loadState() {
    try {
      var raw = storeGet(KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === "object") {
          return {
            home: p.home || null,
            points: Array.isArray(p.points) ? p.points : [],
            visible: p.visible || { skyddsrum: true, vard: true, apotek: true, vatten: true, egna: true }
          };
        }
      }
    } catch (_) {}
    return {
      home: null,
      points: [],
      visible: { skyddsrum: true, vard: true, apotek: true, vatten: true, egna: true }
    };
  }

  var state = loadState();
  function saveState() {
    try { storeSet(KEY, JSON.stringify(state)); } catch (_) {}
  }

  var mapEl = document.getElementById("ok-map");
  if (!mapEl || typeof window.L === "undefined") return;

  var elStatus = document.getElementById("ok-status");
  var elPosStatus = document.getElementById("ok-pos-status");
  var elPtsBody = document.getElementById("ok-pts-body");
  var elFilters = document.getElementById("ok-filters");
  var elPtName = document.getElementById("ok-pt-name");
  var elPtCat = document.getElementById("ok-pt-cat");
  var elPtLat = document.getElementById("ok-pt-lat");
  var elPtLon = document.getElementById("ok-pt-lon");
  var elPtNote = document.getElementById("ok-pt-note");
  var elHomeLat = document.getElementById("ok-home-lat");
  var elHomeLon = document.getElementById("ok-home-lon");

  /* Skapa Leaflet-karta helt utan externa tile-URL:er. */
  var map = window.L.map(mapEl, {
    center: [62.0, 15.5],
    zoom: 5,
    minZoom: 3,
    maxZoom: 18,
    attributionControl: true
  });
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution("© OpenStreetMap contributors, ODbL (vid OSM-kartdata) · Leaflet (BSD-2) · PMTiles (BSD-3)");

  /* Lokal rutnätsbakgrund (Canvas, 0 nätverksanrop) när ingen .pmtiles-fil är laddad ännu. */
  var GridLayer = window.L.GridLayer.extend({
    createTile: function (coords) {
      var tile = document.createElement("canvas");
      var size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      var ctx = tile.getContext("2d");
      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(0, 0, size.x, size.y);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, size.x - 1, size.y - 1);
      ctx.fillStyle = "#64748b";
      ctx.font = "11px sans-serif";
      ctx.fillText("z" + coords.z + " / " + coords.x + " / " + coords.y, 8, 18);
      return tile;
    }
  });
  var fallbackLayer = new GridLayer();
  fallbackLayer.addTo(map);
  var activeTileLayer = fallbackLayer;

  /* Ungefärlig konturram för Sverige på rutnätet (endast orienteringshjälp, ej komplett karta). */
  var swedenBox = window.L.rectangle([[55.3, 10.9], [69.1, 24.2]], {
    color: "#475569",
    weight: 1,
    dashArray: "6 4",
    fill: false
  }).addTo(map);
  swedenBox.bindTooltip("Sveriges ungefärliga lat/lon-ram (55,3–69,1°N, 10,9–24,2°Ö). Ladda en lokal .pmtiles-fil för riktig karta.");

  var markerLayer = window.L.layerGroup().addTo(map);
  var homeMarker = null;

  function makePopupNode(pt) {
    var catInfo = CATS[pt.cat] || CATS.egna;
    var wrap = el("div", null, [
      el("strong", { text: pt.name || "Punkt" }),
      el("div", { text: catInfo.label + " · " + Number(pt.lat).toFixed(5) + ", " + Number(pt.lon).toFixed(5) })
    ]);
    if (pt.note) wrap.appendChild(el("div", { text: pt.note }));
    return wrap;
  }

  function renderMarkers() {
    markerLayer.clearLayers();
    state.points.forEach(function (pt) {
      if (state.visible[pt.cat] === false) return;
      var catInfo = CATS[pt.cat] || CATS.egna;
      var m = window.L.circleMarker([pt.lat, pt.lon], {
        radius: 7,
        color: "#ffffff",
        weight: 2,
        fillColor: catInfo.color,
        fillOpacity: 0.92
      });
      m.bindPopup(makePopupNode(pt));
      m.addTo(markerLayer);
    });
    if (homeMarker) {
      map.removeLayer(homeMarker);
      homeMarker = null;
    }
    if (state.home && isFinite(state.home.lat) && isFinite(state.home.lon)) {
      homeMarker = window.L.circleMarker([state.home.lat, state.home.lon], {
        radius: 9,
        color: "#1d4ed8",
        weight: 3,
        fillColor: "#93c5fd",
        fillOpacity: 0.85
      }).addTo(map);
      homeMarker.bindPopup(el("div", null, [
        el("strong", { text: "Sparad position" }),
        el("div", { text: state.home.lat.toFixed(5) + ", " + state.home.lon.toFixed(5) })
      ]));
    }
  }

  function renderFilters() {
    elFilters.replaceChildren();
    Object.keys(CATS).forEach(function (k) {
      var active = state.visible[k] !== false;
      var btn = el("button", {
        type: "button",
        class: "v4-btn" + (active ? " active" : ""),
        "aria-pressed": active ? "true" : "false",
        text: CATS[k].label
      });
      btn.addEventListener("click", function () {
        state.visible[k] = !active;
        saveState();
        renderFilters();
        renderMarkers();
      });
      elFilters.appendChild(btn);
    });
  }

  function renderTable() {
    elPtsBody.replaceChildren();
    if (!state.points.length) {
      elPtsBody.appendChild(el("tr", null, el("td", { colspan: "5", text: "Inga sparade punkter ännu. Klicka på kartan, fyll i formuläret eller importera GeoJSON/GPX." })));
      return;
    }
    state.points.forEach(function (pt, idx) {
      var goBtn = el("button", { type: "button", class: "v4-btn", text: "Visa" });
      goBtn.addEventListener("click", function () { map.setView([pt.lat, pt.lon], Math.max(map.getZoom(), 12)); });
      var rmBtn = el("button", { type: "button", class: "v4-btn", text: "Ta bort" });
      rmBtn.addEventListener("click", function () {
        state.points.splice(idx, 1);
        saveState();
        renderMarkers();
        renderTable();
      });
      elPtsBody.appendChild(el("tr", null, [
        el("td", { text: pt.name }),
        el("td", { text: (CATS[pt.cat] || CATS.egna).label }),
        el("td", { text: Number(pt.lat).toFixed(5) + ", " + Number(pt.lon).toFixed(5) }),
        el("td", { text: pt.note || "—" }),
        el("td", { class: "no-print" }, [goBtn, " ", rmBtn])
      ]));
    });
  }

  map.on("click", function (ev) {
    elPtLat.value = ev.latlng.lat.toFixed(5);
    elPtLon.value = ev.latlng.lng.toFixed(5);
  });

  document.getElementById("ok-add-pt").addEventListener("click", function () {
    var name = elPtName.value.trim();
    var lat = Number(String(elPtLat.value).replace(",", "."));
    var lon = Number(String(elPtLon.value).replace(",", "."));
    if (!name || !isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      elStatus.textContent = "Ange namn samt giltig latitud (-90..90) och longitud (-180..180).";
      return;
    }
    state.points.push({
      id: "p" + Date.now(),
      name: name,
      cat: elPtCat.value || "egna",
      lat: lat,
      lon: lon,
      note: elPtNote.value.trim()
    });
    elPtName.value = "";
    elPtNote.value = "";
    saveState();
    renderMarkers();
    renderTable();
    map.setView([lat, lon], Math.max(map.getZoom(), 11));
    elStatus.textContent = "Punkt sparad lokalt.";
  });

  /* Ladda lokal .pmtiles-fil (raster: PNG/WebP/JPEG) via FileSource — 100 % offline. */
  document.getElementById("ok-pmtiles-file").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    if (typeof window.pmtiles === "undefined") {
      elStatus.textContent = "PMTiles-biblioteket kunde inte laddas.";
      return;
    }
    elStatus.textContent = "Läser " + file.name + "...";
    try {
      var source = new window.pmtiles.FileSource(file);
      var archive = new window.pmtiles.PMTiles(source);
      archive.getHeader().then(function (hdr) {
        /* TileType: 1=MVT (vektor), 2=PNG, 3=JPEG, 4=WEBP, 5=AVIF */
        if (hdr.tileType === 1) {
          elStatus.textContent = "Filen " + file.name + " är vektor-PMTiles (MVT). Denna lätta Leaflet-vy läser raster-PMTiles (PNG/WebP/JPEG). Konvertera till raster-PMTiles eller använd Organic Maps för vektor.";
          return;
        }
        var mime = hdr.tileType === 3 ? "image/jpeg" : hdr.tileType === 4 ? "image/webp" : hdr.tileType === 5 ? "image/avif" : "image/png";
        var PmLayer = window.L.GridLayer.extend({
          createTile: function (coords, done) {
            var img = document.createElement("img");
            img.alt = "";
            archive.getZxy(coords.z, coords.x, coords.y).then(function (res) {
              if (!res || !res.data) { done(null, img); return; }
              var blob = new Blob([res.data], { type: mime });
              var url = URL.createObjectURL(blob);
              img.onload = function () { URL.revokeObjectURL(url); done(null, img); };
              img.onerror = function () { URL.revokeObjectURL(url); done(null, img); };
              img.src = url;
            }).catch(function () { done(null, img); });
            return img;
          }
        });
        if (activeTileLayer) map.removeLayer(activeTileLayer);
        activeTileLayer = new PmLayer({ minZoom: hdr.minZoom || 0, maxZoom: hdr.maxZoom || 18 });
        activeTileLayer.addTo(map);
        if (isFinite(hdr.centerLat) && isFinite(hdr.centerLon)) {
          map.setView([hdr.centerLat, hdr.centerLon], hdr.centerZoom || hdr.minZoom || 8);
        }
        elStatus.textContent = "Kartfil laddad offline: " + file.name + " (zoom " + hdr.minZoom + "–" + hdr.maxZoom + "). Kom ihåg källangivelse för kartdatan (t.ex. © OpenStreetMap contributors, ODbL).";
      }).catch(function () {
        elStatus.textContent = "Kunde inte läsa " + file.name + " som giltig PMTiles-fil.";
      });
    } catch (_) {
      elStatus.textContent = "Fel vid öppning av " + file.name + ".";
    }
    ev.target.value = "";
  });

  function guessCategory(props, fallback) {
    var txt = JSON.stringify(props || {}).toLowerCase();
    if (/skyddsrum|shelter/.test(txt)) return "skyddsrum";
    if (/sjukhus|vård|vard|akut|hospital|clinic/.test(txt)) return "vard";
    if (/apotek|pharmacy/.test(txt)) return "apotek";
    if (/vatten|brunn|water|spring/.test(txt)) return "vatten";
    return fallback || "egna";
  }

  /* Importera GeoJSON eller GPX */
  document.getElementById("ok-layer-file").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || "");
      var added = 0;
      try {
        if (/.gpx$/i.test(file.name) || text.trim().indexOf("<") === 0) {
          var doc = new DOMParser().parseFromString(text, "application/xml");
          var wpts = doc.querySelectorAll("wpt");
          wpts.forEach(function (w) {
            var lat = Number(w.getAttribute("lat"));
            var lon = Number(w.getAttribute("lon"));
            if (!isFinite(lat) || !isFinite(lon)) return;
            var nm = w.querySelector("name") ? w.querySelector("name").textContent.trim() : "GPX-punkt";
            var desc = w.querySelector("desc") ? w.querySelector("desc").textContent.trim() : "";
            var typ = w.querySelector("type") ? w.querySelector("type").textContent.trim() : "";
            state.points.push({ id: "g" + Date.now() + "_" + added, name: nm, cat: guessCategory({ nm: nm, typ: typ, desc: desc }, "egna"), lat: lat, lon: lon, note: desc });
            added += 1;
          });
        } else {
          var gj = JSON.parse(text);
          var feats = Array.isArray(gj.features) ? gj.features : [];
          feats.forEach(function (f) {
            if (!f || !f.geometry || f.geometry.type !== "Point" || !Array.isArray(f.geometry.coordinates)) return;
            var lon = Number(f.geometry.coordinates[0]);
            var lat = Number(f.geometry.coordinates[1]);
            if (!isFinite(lat) || !isFinite(lon)) return;
            var props = f.properties || {};
            var nm = props.name || props.namn || props.adress || props.id || "Punkt";
            var noteParts = [];
            if (props.adress && props.adress !== nm) noteParts.push(props.adress);
            if (props.platser || props.antalPlatser) noteParts.push("Platser: " + (props.platser || props.antalPlatser));
            if (props.note || props.beskrivning) noteParts.push(props.note || props.beskrivning);
            state.points.push({ id: "j" + Date.now() + "_" + added, name: String(nm), cat: guessCategory(props, "egna"), lat: lat, lon: lon, note: noteParts.join(" · ") });
            added += 1;
          });
        }
        saveState();
        renderMarkers();
        renderTable();
        elStatus.textContent = "Importerade " + added + " punkter från " + file.name + ".";
      } catch (_) {
        elStatus.textContent = "Kunde inte tolka " + file.name + " som GeoJSON eller GPX.";
      }
    };
    reader.readAsText(file, "utf-8");
    ev.target.value = "";
  });

  /* GPS-positionering med tydlig file://-hantering + manuell position */
  document.getElementById("ok-gps").addEventListener("click", function () {
    if (!navigator.geolocation) {
      elPosStatus.textContent = "Webbläsaren saknar platsstöd. Ange koordinater manuellt nedan.";
      return;
    }
    elPosStatus.textContent = "Begär position (obs: via file:// blockerar många webbläsare GPS — använd manuell position om det nekas)...";
    navigator.geolocation.getCurrentPosition(function (pos) {
      state.home = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      saveState();
      renderMarkers();
      map.setView([state.home.lat, state.home.lon], 13);
      elPosStatus.textContent = "Position sparad lokalt: " + state.home.lat.toFixed(5) + ", " + state.home.lon.toFixed(5);
    }, function () {
      elPosStatus.textContent = "Platsåtkomst nekades eller saknar säker kontext (vanligt via file://). Ange din position manuellt nedan.";
    }, { timeout: 6000 });
  });

  document.getElementById("ok-save-home").addEventListener("click", function () {
    var lat = Number(String(elHomeLat.value).replace(",", "."));
    var lon = Number(String(elHomeLon.value).replace(",", "."));
    if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      elPosStatus.textContent = "Ange giltig latitud och longitud.";
      return;
    }
    state.home = { lat: lat, lon: lon };
    saveState();
    renderMarkers();
    map.setView([lat, lon], Math.max(map.getZoom(), 11));
    elPosStatus.textContent = "Manuell position sparad lokalt: " + lat.toFixed(5) + ", " + lon.toFixed(5);
  });

  function xmlEsc(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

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

  document.getElementById("ok-export-gpx").addEventListener("click", function () {
    var lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<gpx version="1.1" creator="Overlevnad-v4-Offlinekarta" xmlns="http://www.topografix.com/GPX/1/1">'
    ];
    state.points.forEach(function (pt) {
      lines.push('  <wpt lat="' + pt.lat + '" lon="' + pt.lon + '">');
      lines.push('    <name>' + xmlEsc(pt.name) + '</name>');
      lines.push('    <type>' + xmlEsc(pt.cat) + '</type>');
      if (pt.note) lines.push('    <desc>' + xmlEsc(pt.note) + '</desc>');
      lines.push('  </wpt>');
    });
    lines.push('</gpx>');
    downloadBlob("overlevnad-punkter-v4.gpx", "application/gpx+xml;charset=utf-8", lines.join("\n"));
    elStatus.textContent = "Exporterade " + state.points.length + " punkter som GPX 1.1 (kan öppnas i Organic Maps).";
  });

  document.getElementById("ok-export-json").addEventListener("click", function () {
    downloadBlob("offlinekarta-v4-backup.json", "application/json;charset=utf-8", JSON.stringify(state, null, 2));
    elStatus.textContent = "Exporterade JSON-backup.";
  });

  document.getElementById("ok-import-json").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object") throw new Error("Ogiltig");
        state = {
          home: parsed.home || null,
          points: Array.isArray(parsed.points) ? parsed.points : [],
          visible: parsed.visible || { skyddsrum: true, vard: true, apotek: true, vatten: true, egna: true }
        };
        saveState();
        renderFilters();
        renderMarkers();
        renderTable();
        elStatus.textContent = "Importerade backup från " + file.name + ".";
      } catch (_) {
        elStatus.textContent = "Kunde inte läsa JSON-backup.";
      }
    };
    reader.readAsText(file, "utf-8");
    ev.target.value = "";
  });

  renderFilters();
  renderMarkers();
  renderTable();
})();

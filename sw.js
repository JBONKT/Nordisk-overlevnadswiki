/* Genererad fillista och version: python3 scripts/build-offline.py */
"use strict";

const VERSION = "v7-b5f8a60b95f44d56";
const FILES = [
  "favicon.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "index.html",
  "manifest.webmanifest",
  "offline.html",
  "register-sw.js",
  "wiki/01-forsta-72-timmarna.html",
  "wiki/02-skydd-boende-vinter.html",
  "wiki/03-vatten-brunnar-sanitet.html",
  "wiki/04-nordisk-kost-lagring.html",
  "wiki/05-odling-jordbruk-utsade.html",
  "wiki/06-boskap-fiske-jakt-konservering.html",
  "wiki/07-akutmedicin-sarvard-psykisk-halsa.html",
  "wiki/08-tandvard-forlossning-lakemedel-hygien.html",
  "wiki/09-energi-ved-solceller-batterier.html",
  "wiki/10-bransle-gengas-etanol-biodiesel.html",
  "wiki/11-brandskydd-seveso-karnkraft.html",
  "wiki/12-hantverk-smide-urban-mining.html",
  "wiki/13-kommunikation-navigation.html",
  "wiki/14-transporter-logistik.html",
  "wiki/15-sakerhet-vakt-begravning.html",
  "wiki/16-samhallsbyggnad-styre-ekonomi.html",
  "wiki/17-arshjul-fasplan-checklistor.html",
  "wiki/18-lagerlistor-bibliotek-dodsfalor-nodkort.html",
  "wiki/19-bugout-bag.html",
  "wiki/20-bugout-sverige.html",
  "wiki/21-svenska-handbocker-offlinebibliotek.html",
  "wiki/22-resurskartor-oppna-data.html",
  "wiki/23-kallor.html",
  "wiki/RAG-SVARSREGLER.txt",
  "wiki/assets/forradsplanerare.js",
  "wiki/assets/forsta-hjalpen.js",
  "wiki/assets/fraga-index.js",
  "wiki/assets/fraga-wikin.js",
  "wiki/assets/hemberedskap-vma.js",
  "wiki/assets/offlinekarta.js",
  "wiki/assets/radiokort.js",
  "wiki/assets/rubrik-index.js",
  "wiki/assets/search-index.js",
  "wiki/assets/sources.js",
  "wiki/assets/vagvisare.js",
  "wiki/assets/vendor/LEAFLET-LICENSE.txt",
  "wiki/assets/vendor/PMTILES-LICENSE.txt",
  "wiki/assets/vendor/leaflet.css",
  "wiki/assets/vendor/leaflet.js",
  "wiki/assets/vendor/pmtiles.js",
  "wiki/assets/verktyg-v4.css",
  "wiki/assets/wiki.css",
  "wiki/assets/wiki.js",
  "wiki/forradsplanerare.html",
  "wiki/forsta-hjalpen.html",
  "wiki/fraga-wikin.html",
  "wiki/hemberedskap-vma.html",
  "wiki/index.html",
  "wiki/offlinekarta.html",
  "wiki/radiokort.html",
  "wiki/vagvisare.html",
];
const SCOPE = new URL(self.registration.scope);
const PREFIX = "overlevnad-offline:" + SCOPE.pathname + ":";
const CACHE = PREFIX + VERSION;
const KNOWN = new Set(FILES.map(function (file) { return new URL(file, SCOPE).href; }));

function assetUrl(url) {
  const u = new URL(url.href);
  u.search = "";
  u.hash = "";
  if (u.pathname.endsWith("/")) u.pathname += "index.html";
  return KNOWN.has(u.href) ? u.href : null;
}

self.addEventListener("install", function (event) {
  event.waitUntil((async function () {
    const cache = await caches.open(CACHE);
    await cache.addAll(Array.from(KNOWN).map(function (url) {
      return new Request(url, { cache: "reload" });
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", function (event) {
  event.waitUntil((async function () {
    const keys = await caches.keys();
    await Promise.all(keys.filter(function (key) {
      return key.startsWith(PREFIX) && key !== CACHE;
    }).map(function (key) { return caches.delete(key); }));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", function (event) {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  const key = assetUrl(url);
  const navigation = request.mode === "navigate";
  if (!key && !navigation) return;

  event.respondWith((async function () {
    let response;
    try {
      response = await fetch(request);
    } catch (error) {
      try {
        const cache = await caches.open(CACHE);
        const cached = key ? await cache.match(key) : null;
        if (cached) return cached;
        if (navigation) {
          const offline = await cache.match(new URL("offline.html", SCOPE).href);
          if (offline) {
            // Reservsidan kan visas på en nästlad adress, så länkarna måste utgå från scopet.
            const html = (await offline.text()).replace(
              /href="[^"]*" data-offline-root="([^"]+)"/g,
              function (_, target) {
                return 'href="' + new URL(target, SCOPE).pathname + '" data-offline-root="' + target + '"';
              }
            );
            const headers = new Headers(offline.headers);
            headers.delete("Content-Length");
            headers.delete("Content-Encoding");
            return new Response(html, { status: 200, headers: headers });
          }
        }
      } catch (_) {}
      return Response.error();
    }
    if (key && response.ok && response.status === 200 && response.type === "basic" && !response.redirected) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(function (cache) {
        return cache.put(key, copy);
      }).catch(function () {}));
    }
    return response;
  })());
});

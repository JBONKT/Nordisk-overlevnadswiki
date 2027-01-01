(function () {
  "use strict";
  if (!("serviceWorker" in navigator)) return;
  if (window.location.protocol !== "https:" && window.location.protocol !== "http:") return;
  var base = new URL("./", document.currentScript.src);
  window.addEventListener("load", function () {
    navigator.serviceWorker.register(new URL("sw.js", base).href, {
      scope: base.pathname,
      updateViaCache: "none"
    }).catch(function (error) {
      console.error("Offlinefunktionen kunde inte startas.", error);
    });
  });
})();

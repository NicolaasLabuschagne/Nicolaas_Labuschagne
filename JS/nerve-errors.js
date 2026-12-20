// Nerve visitor errors: paste into each site's head section, as high as you can, inside a script tag.
// (Nerve's Copy button adds the tag. Never write the closing tag in a comment here: it would end the script.)
// It tells Nerve when something breaks for a real visitor: a JavaScript error, an image, script or stylesheet
// that doesn't load, or a request to the site that fails. It sends them to /_nerve/report on the site itself,
// which the host forwards to Nerve, so nothing about Supabase is in the page. No cookies, no visitor details:
// only the page address (without anything after ?), what broke, and the browser's name.
// At most 10 reports per page view, never the same one twice, and it never breaks the page itself.
(function () {
  try {
    var me = document.currentScript, END = (me && me.getAttribute("data-endpoint")) || "/_nerve/report";
    var endPath = new URL(END, location.href).pathname;
    if (navigator.webdriver || /^(localhost|127\.|\[::1\])/.test(location.hostname)) return; // robots and your own computer
    var sent = 0, seen = {}, queue = [], timer = 0;
    var cut = function (s, n) {
      s = String(s == null ? "" : s);
      if (location.search) s = s.split(location.search).join(""); // errors in inline scripts name the page with its ?query
      if (location.hash) s = s.split(location.hash).join("");
      return s.slice(0, n);
    };
    var add = function (kind, message, source, line, col, stack) {
      var key = kind + "|" + message + "|" + source + "|" + line;
      if (seen[key] || sent >= 10) return;
      seen[key] = 1; sent++;
      queue.push({ kind: kind, message: cut(message, 300), source: cut(source, 400), line: line || 0, col: col || 0, stack: cut(stack, 1500) });
      clearTimeout(timer); timer = setTimeout(send, 1500); // errors come in bursts: send them together
    };
    var send = function () {
      if (!queue.length) return;
      var body = JSON.stringify({ page: location.origin + location.pathname, errors: queue });
      queue = [];
      try { if (navigator.sendBeacon && navigator.sendBeacon(END, new Blob([body], { type: "text/plain" }))) return; } catch (e) {}
      try { realFetch && realFetch(END, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(function () {}); } catch (e) {}
    };
    addEventListener("pagehide", send);
    addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") send(); });

    var WHAT = { IMG: "Image", SCRIPT: "Script", LINK: "Stylesheet", VIDEO: "Video", AUDIO: "Audio", SOURCE: "Media", IFRAME: "Frame" };
    addEventListener("error", function (e) {
      var t = e.target;
      if (t && t !== window && t.tagName) { // a file that didn't load
        var src = t.currentSrc || t.src || t.href || "";
        if (t.tagName === "SCRIPT" && src.indexOf(location.origin + "/") !== 0) return; // other sites' scripts: ad blockers stop analytics all the time
        if (src && !/^(data|blob|about):/.test(src) && (t.tagName !== "LINK" || /stylesheet|preload/.test(t.rel))) add("resource", (WHAT[t.tagName] || t.tagName.toLowerCase()) + " didn't load", src);
        return;
      }
      if (!e.message) return;
      add("error", e.message, e.filename, e.lineno, e.colno, e.error && e.error.stack);
    }, true);
    addEventListener("unhandledrejection", function (e) {
      var r = e.reason;
      add("promise", (r && r.message) || cut(r, 300) || "A promise failed with no reason", r && r.fileName, r && r.lineNumber, 0, r && r.stack);
    });

    // Requests to the site's own pages and APIs that fail, e.g. a contact form whose server stopped working
    var realFetch = window.fetch;
    if (realFetch) window.fetch = function (input, init) {
      var p = realFetch.apply(this, arguments);
      try {
        var u = new URL(typeof input === "string" ? input : (input && input.url) || String(input), location.href);
        var method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
        if (u.origin === location.origin && u.pathname !== endPath) p.then(function (r) {
          if (r.status >= 500 || r.status === 404) add("request", method + " " + u.pathname + " answered " + r.status, u.origin + u.pathname);
        }, function (err) {
          if (navigator.onLine !== false && !(err && /^(Abort|Timeout)Error$/.test(err.name))) add("request", method + " " + u.pathname + " got no answer", u.origin + u.pathname);
        });
      } catch (e) {}
      return p;
    };
  } catch (e) {}
})();

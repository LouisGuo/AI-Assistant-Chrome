(function() {
  if (window.__aiNetMonitorActive) { console.log("[Prompt Monkey] Network monitor already active, skipping"); return; }
  window.__aiNetMonitorActive = true;
  console.log("[Prompt Monkey] Network monitor injected and active");
  var origFetch = window.fetch;
  var origOpen = XMLHttpRequest.prototype.open;
  var origSend = XMLHttpRequest.prototype.send;
  var origSetReqHeader = XMLHttpRequest.prototype.setRequestHeader;
  var perfObs = null;
  var _classifyUrl = function(url, contentType) {
    if (url) {
      try {
        var u = new URL(url);
        if (u.pathname === "/" || u.pathname === "") return "Doc";
        var segments = u.pathname.split("/");
        var lastSegment = segments[segments.length - 1];
        var dotIdx = lastSegment.lastIndexOf(".");
        if (dotIdx >= 0) {
          var ext = lastSegment.substring(dotIdx + 1).toLowerCase();
          switch (ext) {
            case "html": case "htm": return "Doc";
            case "css": return "CSS";
            case "js": case "mjs": return "JS";
            case "woff": case "woff2": case "ttf": case "otf": case "eot": return "Font";
            case "png": case "jpg": case "jpeg": case "gif": case "svg": case "webp": case "ico": case "bmp": case "avif": return "Img";
            case "mp3": case "mp4": case "wav": case "ogg": case "webm": case "flac": case "m4a": case "m3u8": return "Media";
            case "wasm": return "Wasm";
            case "webmanifest": return "Manifest";
          }
        }
      } catch(e) {}
    }
    return "Fetch/XHR";
  };
  var _send = function(type, data) {
    if (!window.__aiNetMonitorActive) return;
    try {
      var payload = JSON.stringify(data);
      window.postMessage({ __aiNet: type, payload: payload }, "*");
    } catch(e) {
      console.error("[Prompt Monkey] postMessage error:", e);
    }
  };
  window.fetch = function() {
    var fetchArgs = arguments;
    var rid = "f_" + Date.now() + "_" + Math.random().toString(36).substr(2,6);
    try {
      var rawUrl = typeof fetchArgs[0] === "string" ? fetchArgs[0] : (fetchArgs[0] && fetchArgs[0].url ? fetchArgs[0].url : String(fetchArgs[0]));
      var url;
      try { url = new URL(rawUrl, location.href).href; } catch(e) { url = rawUrl; }
      var method = "GET";
      var reqHeaders = {};
      var reqBody = null;
      if (fetchArgs[1]) {
        method = (fetchArgs[1].method || "GET").toUpperCase();
        var bodyStr = null;
        if (fetchArgs[1] && fetchArgs[1].body !== undefined && fetchArgs[1].body !== null) {
          var b = fetchArgs[1].body;
          if (typeof b === "string") {
            bodyStr = b.substring(0, 50000);
          } else if (typeof URLSearchParams !== "undefined" && b instanceof URLSearchParams) {
            bodyStr = b.toString().substring(0, 50000);
          } else if (typeof FormData !== "undefined" && b instanceof FormData) {
            var parts = [];
            b.forEach(function(v, k) { parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(v)); });
            bodyStr = parts.join("&").substring(0, 50000);
          } else if (typeof ArrayBuffer !== "undefined" && b instanceof ArrayBuffer) {
            bodyStr = "[ArrayBuffer " + b.byteLength + " bytes]";
          } else if (typeof Blob !== "undefined" && b instanceof Blob) {
            bodyStr = "[Blob " + b.size + " bytes, type: " + b.type + "]";
          } else {
            try { bodyStr = String(b).substring(0, 50000); } catch(e) { bodyStr = "[unknown body type]"; }
          }
        }
        if (fetchArgs[1].headers) {
          try {
            if (fetchArgs[1].headers instanceof Headers) {
              fetchArgs[1].headers.forEach(function(v, k) { reqHeaders[k] = v; });
            } else if (typeof fetchArgs[1].headers === "object") {
              Object.keys(fetchArgs[1].headers).forEach(function(k) { reqHeaders[k] = fetchArgs[1].headers[k]; });
            }
          } catch(hErr) {
            console.error("[Prompt Monkey] Fetch headers error:", hErr);
          }
        }
      }
      var entry = {
        id: rid, type: "fetch", method: method, url: url,
        reqHeaders: reqHeaders, reqBody: bodyStr,
        status: null, resHeaders: {}, resBody: null, pending: true, timestamp: Date.now(), resourceType: "Fetch/XHR",
        startTime: Date.now(), size: 0, duration: 0
      };
      _send("req", entry);
      console.log("[Prompt Monkey] Fetch intercepted:", method, url);
    } catch(e) {
      console.error("[Prompt Monkey] Fetch monitor error:", e);
    }
    var fetchStartTime = Date.now();
    return origFetch.apply(this, arguments).then(function(resp) {
      try {
        var resHeaders = {};
        try {
          resp.headers.forEach(function(v, k) { resHeaders[k] = v; });
        } catch(hErr) {}
        var currentRid = rid;
        var contentLength = 0;
        try { contentLength = parseInt(resHeaders["content-length"], 10) || 0; } catch(e) {}
        var fetchDuration = Date.now() - fetchStartTime;
        resp.clone().text().then(function(text) {
          var responseSize = contentLength > 0 ? contentLength : (text ? text.length : 0);
          _send("res", { id: currentRid, status: resp.status, resHeaders: resHeaders, resBody: text ? text.substring(0, 50000) : null, resourceType: _classifyUrl(url, resHeaders["content-type"]), pending: false, size: responseSize, duration: fetchDuration });
        }).catch(function() {
          _send("res", { id: currentRid, status: resp.status, resHeaders: resHeaders, resBody: null, resourceType: _classifyUrl(url, resHeaders["content-type"]), pending: false, size: contentLength, duration: fetchDuration });
        });
      } catch(e2) {
        console.error("[Prompt Monkey] Fetch response monitor error:", e2);
      }
      return resp;
    }).catch(function(err) {
      try { _send("res", { id: rid, status: 0, resHeaders: {}, resBody: "Error: " + (err.message || String(err)), pending: false, size: 0, duration: Date.now() - fetchStartTime }); } catch(e3) {}
      throw err;
    });
  };
  XMLHttpRequest.prototype.open = function(method, rawUrl) {
    try {
      var fullUrl;
      try { fullUrl = new URL(rawUrl, location.href).href; } catch(e) { fullUrl = String(rawUrl); }
      this.__aiNetMeta = { method: method, url: fullUrl, reqHeaders: {}, reqBody: null, type: "xhr", resourceType: "Fetch/XHR" };
    } catch(e) {}
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.setRequestHeader = function(name, value) {
    try { if (this.__aiNetMeta) this.__aiNetMeta.reqHeaders[name] = value; } catch(e) {}
    return origSetReqHeader.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function(body) {
    try {
      if (this.__aiNetMeta) {
        var bodyStr = null;
        if (body !== undefined && body !== null) {
          if (typeof body === "string") {
            bodyStr = body.substring(0, 50000);
          } else if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) {
            bodyStr = body.toString().substring(0, 50000);
          } else if (typeof FormData !== "undefined" && body instanceof FormData) {
            var parts = [];
            body.forEach(function(v, k) { parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(v)); });
            bodyStr = parts.join("&").substring(0, 50000);
          } else if (typeof ArrayBuffer !== "undefined" && body instanceof ArrayBuffer) {
            bodyStr = "[ArrayBuffer " + body.byteLength + " bytes]";
          } else if (typeof Blob !== "undefined" && body instanceof Blob) {
            bodyStr = "[Blob " + body.size + " bytes, type: " + body.type + "]";
          } else {
            try { bodyStr = String(body).substring(0, 50000); } catch(e) { bodyStr = "[unknown body type]"; }
          }
        }
        this.__aiNetMeta.reqBody = bodyStr;
        this.__aiNetMeta.id = "x_" + Date.now() + "_" + Math.random().toString(36).substr(2,6);
        this.__aiNetMeta.timestamp = Date.now();
        this.__aiNetMeta.pending = true;
        this.__aiNetMeta.status = null;
        this.__aiNetMeta.resHeaders = {};
        this.__aiNetMeta.resBody = null;
        this.__aiNetMeta.startTime = Date.now();
        this.__aiNetMeta.size = 0;
        this.__aiNetMeta.duration = 0;
        var metaCopy = JSON.parse(JSON.stringify(this.__aiNetMeta));
        _send("req", metaCopy);
        console.log("[Prompt Monkey] XHR intercepted:", this.__aiNetMeta.method, this.__aiNetMeta.url);
        var xhr = this;
        var rid = this.__aiNetMeta.id;
        xhr.addEventListener("load", function() {
          try {
            var resHeaders = {};
            var headerStr = xhr.getAllResponseHeaders();
            if (headerStr) {
              headerStr.trim().split(/\r?\n/).forEach(function(line) {
                var idx = line.indexOf(":");
                if (idx > 0) resHeaders[line.substring(0, idx).trim()] = line.substring(idx + 1).trim();
              });
            }
            var resBody = null;
            try { resBody = (xhr.responseType === "" || xhr.responseType === "text") ? xhr.responseText.substring(0, 50000) : "[non-text: " + xhr.responseType + "]"; } catch(e) { resBody = "[unreadable]"; }
            var ct = resHeaders["content-type"] || "";
            var contentLength = 0;
            try { contentLength = parseInt(resHeaders["content-length"], 10) || 0; } catch(e) {}
            var responseSize = contentLength > 0 ? contentLength : (resBody ? resBody.length : 0);
            var xhrDuration = xhr.__aiNetMeta ? Date.now() - xhr.__aiNetMeta.startTime : 0;
            _send("res", { id: rid, status: xhr.status, resHeaders: resHeaders, resBody: resBody, resourceType: _classifyUrl(xhr.__aiNetMeta ? xhr.__aiNetMeta.url : "", ct), pending: false, size: responseSize, duration: xhrDuration });
          } catch(e) {
            console.error("[Prompt Monkey] XHR load monitor error:", e);
          }
        });
        xhr.addEventListener("error", function() {
          try { _send("res", { id: rid, status: 0, resHeaders: {}, resBody: "Network Error", pending: false, size: 0, duration: 0 }); } catch(e) {}
        });
      }
    } catch(e) {
      console.error("[Prompt Monkey] XHR send monitor error:", e);
    }
    return origSend.apply(this, arguments);
  };
  console.log("[Prompt Monkey] Network monitor: fetch and XHR patched successfully");
  if (typeof PerformanceObserver !== "undefined") {
    try {
      perfObs = new PerformanceObserver(function(list) {
        var entries = list.getEntries();
        for (var i = 0; i < entries.length; i++) {
          var entry = entries[i];
          if (entry.entryType === "resource") {
            _send("perf", {
              url: entry.name,
              size: entry.transferSize > 0 ? entry.transferSize : (entry.encodedBodySize || 0),
              duration: Math.round(entry.duration) || 0,
              startTime: Math.round(entry.startTime) || 0,
              resourceType: _classifyUrl(entry.name, '')
            });
          }
        }
      });
      perfObs.observe({ type: "resource" });
      console.log("[Prompt Monkey] PerformanceObserver for resource timing active");
    } catch(e) {
      console.error("[Prompt Monkey] PerformanceObserver error:", e);
    }
  }
  window.__aiNetMonitorCleanup = function() {
    window.__aiNetMonitorActive = false;
    window.fetch = origFetch;
    XMLHttpRequest.prototype.open = origOpen;
    XMLHttpRequest.prototype.send = origSend;
    XMLHttpRequest.prototype.setRequestHeader = origSetReqHeader;
    if (perfObs) {
      try { perfObs.disconnect(); } catch(e) {}
      perfObs = null;
    }
    console.log("[Prompt Monkey] Network monitor cleaned up and originals restored");
  };
})();
/* Shared helpers for the data dashboards (Irish housing, Irish economy).
   Data come from /tools/macro/data.json, rebuilt every weekday by a GitHub Action. */
(function () {
  var LOCAL = "/tools/macro/data.json";
  var RAW = "https://raw.githubusercontent.com/hammaadmondal/hammaadmondal.github.io/main/tools/macro/data.json";
  var C = { green: "#1e5c4e", ink: "#15171b", blue: "#3b6ea5", amber: "#b5731c", grey: "#9a9fa7", soft: "#9fc7b9" };
  var ts = function (d) { return Date.parse(d + "T00:00:00Z"); };
  var D = null, years = 10, draws = [];

  function grab(u) { return fetch(u + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); }

  function load(onReady) {
    Promise.allSettled([grab(LOCAL), grab(RAW)]).then(function (res) {
      var ok = res.filter(function (r) { return r.status === "fulfilled" && r.value && r.value.ie; }).map(function (r) { return r.value; });
      var st = document.getElementById("status");
      if (!ok.length) { st.textContent = "Data is not available yet. It refreshes every weekday morning; please check back shortly."; st.classList.add("err"); return; }
      ok.sort(function (a, b) { return b.updated.localeCompare(a.updated); });
      D = ok[0];
      var u = new Date(D.updated.replace("Z", ":00Z"));
      st.textContent = "Data refreshed " + fmtDay(u.getTime()) + ", " + String(u.getUTCHours()).padStart(2, "0") + ":" + String(u.getUTCMinutes()).padStart(2, "0") + " UTC.";
      var bad = (D.errors || []).filter(function (e) { return e.indexOf("ie.") === 0; });
      var f = document.getElementById("fails");
      if (bad.length && f) f.textContent = "At the last refresh " + bad.length + " series could not be updated and show their previous values.";
      onReady(D);
      redraw();
    });
    document.querySelectorAll("#range button").forEach(function (b) {
      b.addEventListener("click", function () {
        years = +b.dataset.y;
        document.querySelectorAll("#range button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
        redraw();
      });
    });
  }
  function redraw() { draws.forEach(function (fn) { fn(); }); }

  // Path lookup: "ie.rppi_nat.yoy" or "series.ie_hicp"
  function get(path) { return path.split(".").reduce(function (o, k) { return o && o[k]; }, D); }
  function pts(path) { var s = get(path); return s ? s.obs.map(function (o) { return [ts(o[0]), o[1]]; }) : []; }
  function cut(p) { if (!years) return p; var lim = Date.now() - years * 365.25 * 864e5; return p.filter(function (q) { return q[0] >= lim; }); }
  function when(s) { var x = ts(s.latest[0]); return s.freq === "Q" ? fmtQ(x) : s.freq === "A" ? fmtYear(x) : fmtMonth(x); }
  function ago(s, n) { var o = s.obs; return o.length > n ? o[o.length - 1 - n] : null; }
  function lagFor(s) { return s.freq === "Q" ? 4 : s.freq === "A" ? 1 : 12; }

  function key(el, ser) {
    el.querySelector("[data-key]").innerHTML = ser.map(function (s) {
      return '<span style="color:' + s.color + '"><i class="' + (s.dash ? "dash" : "") + '" style="background:' + s.color + '"></i><span style="color:var(--body)">' + s.name + "</span></span>";
    }).join("");
  }

  // plot(id, function returning series[], extra opts, {fixed:true} to ignore the range buttons)
  function plot(id, build, extra, flags) {
    var el = document.getElementById(id);
    draws.push(function () {
      var ser = build().filter(function (s) { return s.points.length; });
      if (!ser.length) { el.querySelector("[data-key]").innerHTML = ""; if (!el.querySelector(".nodata2")) el.insertAdjacentHTML("beforeend", '<p class="status nodata2">Not available at the last refresh.</p>'); return; }
      if (!(flags && flags.fixed)) ser.forEach(function (s) { s.points = cut(s.points); });
      key(el, ser);
      lineChart(el, Object.assign({ series: ser, xType: "time", tipX: fmtMonth, height: 260, yFmt: function (v) { return v.toFixed(1) + "%"; } }, extra || {}));
    });
  }

  function tiles(id, list) {
    document.getElementById(id).innerHTML = list.map(function (t) {
      if (!t) return "";
      return '<div class="tile"><span class="l">' + t.label + '</span><div class="v">' + t.value + '</div><div class="d">' + (t.sub || "") + '</div><div class="when">' + (t.when || "") + "</div></div>";
    }).join("");
  }
  var sign = function (v) { return v > 0 ? "+" : v < 0 ? "−" : ""; };
  var bp = function (v) { return "<b>" + sign(v) + Math.abs(Math.round(v * 100)) + "bp</b>"; };
  var pts1 = function (v) { return "<b>" + sign(v) + Math.abs(v).toFixed(1) + "pts</b>"; };

  window.Dash = { C: C, load: load, get: get, pts: pts, plot: plot, tiles: tiles, when: when, ago: ago, lagFor: lagFor, ts: ts, sign: sign, bp: bp, pts1: pts1 };
})();

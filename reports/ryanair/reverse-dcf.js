/* Reverse DCF for the Ryanair initiation. Cash flows and bridge items are copied from
   reports/files/Ryanair_model_public.xlsx (Valuation sheet, rows 7-34), model dated 17 Nov 2026. */
(function () {
  "use strict";
  var FCF = [1324.8652511875, 806.525547284268, 1146.8161426377, 1624.06015410695, 1933.04890695171, 2298.72336767927, 2683.05640925524, 3211.39900666721];
  var STUB = 0.367123287671233;           // share of FY27 after the valuation date (17 Nov 2026)
  var TERM_ADJ = 14.6574648998803;         // terminal-year normalisation (row 22)
  var NET_CASH = 2009.1, SHARES = 1037.578, G_BASE = 0.025, W_BASE = 0.088380625;
  var XT = FCF[FCF.length - 1] + TERM_ADJ;  // terminal-year cash flow
  var $ = function (id) { return document.getElementById(id); };
  var eur = function (v) { return "€" + v.toFixed(2); };
  var pc = function (v, d) { return (v < 0 ? "−" : "") + Math.abs(v * 100).toFixed(d == null ? 1 : d) + "%"; };

  function pv(W) {
    var s = 0, periods = FCF.map(function (_, i) { return STUB + i; });
    FCF.forEach(function (f, i) { s += f * (i === 0 ? STUB : 1) / Math.pow(1 + W, periods[i]); });
    return { explicit: s, dfT: 1 / Math.pow(1 + W, periods[periods.length - 1]) };
  }
  function solve(P, W) {
    var p = pv(W), ev = P * SHARES - NET_CASH;
    var tvNeed = (ev - p.explicit) / p.dfT;
    var g = tvNeed > 0 ? (tvNeed * W - XT) / (tvNeed + XT) : null;
    var tvBase = XT * (1 + G_BASE) / (W - G_BASE);
    var evBase = p.explicit + tvBase * p.dfT;
    return { g: g, k: ev / evBase - 1, value: (evBase + NET_CASH) / SHARES, ev: ev, explicit: p.explicit };
  }

  var NS = "http://www.w3.org/2000/svg";
  var mk = function (t, a, par) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (par) par.appendChild(e); return e; };
  function chart(P, W) {
    var el = $("rdChart"); el.querySelectorAll("svg").forEach(function (n) { n.remove(); });
    var Wd = Math.max(el.clientWidth - 32, 280), H = 220, m = { l: 44, r: 12, t: 12, b: 28 };
    var lo = 12, hi = 48, gLo = -0.06, gHi = 0.06;
    var X = function (v) { return m.l + (v - lo) / (hi - lo) * (Wd - m.l - m.r); };
    var Y = function (v) { return m.t + (gHi - Math.max(gLo, Math.min(gHi, v))) / (gHi - gLo) * (H - m.t - m.b); };
    var svg = mk("svg", { viewBox: "0 0 " + Wd + " " + H, role: "img", "aria-label": "Implied long-run growth against share price" });
    el.insertBefore(svg, el.querySelector(".src"));
    var g = mk("g", { "font-family": "Inter,system-ui,sans-serif", "font-size": 11, fill: "#5b6575" }, svg);
    [-0.06, -0.04, -0.02, 0, 0.02, 0.04, 0.06].forEach(function (v) {
      mk("line", { x1: m.l, x2: Wd - m.r, y1: Y(v), y2: Y(v), stroke: v === 0 ? "#8f99a8" : "#ebe8e1" }, g);
      mk("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end" }, g).textContent = (v * 100).toFixed(0) + "%";
    });
    for (var p = 15; p <= 45; p += 5) mk("text", { x: X(p), y: H - 8, "text-anchor": "middle" }, g).textContent = "€" + p;
    mk("line", { x1: m.l, x2: Wd - m.r, y1: Y(G_BASE), y2: Y(G_BASE), stroke: "#0c1a2e", "stroke-dasharray": "4 3" }, svg);
    var d = "", first = true;
    for (var q = lo; q <= hi + 1e-9; q += 0.25) {
      var r = solve(q, W); if (r.g == null || r.g < gLo || r.g > gHi) { first = true; continue; }
      d += (first ? "M" : "L") + X(q).toFixed(1) + "," + Y(r.g).toFixed(1); first = false;
    }
    mk("path", { d: d, fill: "none", stroke: "#1f4fb4", "stroke-width": 2.2 }, svg);
    var cur = solve(P, W);
    if (cur.g != null && cur.g >= gLo && cur.g <= gHi) {
      mk("circle", { cx: X(P), cy: Y(cur.g), r: 5, fill: "#1f4fb4", stroke: "#fff", "stroke-width": 2 }, svg);
    }
  }
  function update() {
    var P = +$("rdPx").value, W = +$("rdW").value, r = solve(P, W);
    $("rdPxO").textContent = eur(P); $("rdWO").textContent = pc(W, 2);
    $("rdG").textContent = r.g == null ? "n/m" : pc(r.g);
    $("rdK").textContent = Math.abs(r.k) < 0.005 ? "None" : pc(Math.abs(r.k), 0) + (r.k < 0 ? " lower" : " higher");
    $("rdV").textContent = eur(r.value);
    var read;
    if (r.g == null) read = "At this price the forecast cash flows to FY34 alone are worth more than the enterprise value, so the price implies no value at all after FY34.";
    else if (r.g < G_BASE) read = "At " + eur(P) + " and a " + pc(W, 2) + " WACC, the price works if Ryanair's cash flow " + (r.g < 0 ? "shrinks by " + pc(-r.g) + " a year" : "grows only " + pc(r.g) + " a year") + " after FY34, against my 2.5%. Put differently, it prices every forecast cash flow " + pc(-r.k, 0) + " below mine. That gap is the thesis: I think the market is extrapolating the FY28 fuel trough.";
    else read = "At " + eur(P) + " the price already assumes " + pc(r.g) + " a year after FY34, at or above my 2.5% base case, so my forecasts offer no upside from here.";
    $("rdRead").textContent = read;
    chart(P, W);
  }
  ["rdPx", "rdW"].forEach(function (id) { $(id).addEventListener("input", update); });
  document.querySelectorAll("#reverse-dcf [data-px]").forEach(function (b) { b.addEventListener("click", function () { $("rdPx").value = b.dataset.px; update(); }); });
  $("rdWBase").addEventListener("click", function () { $("rdW").value = W_BASE; update(); });
  window.addEventListener("resize", function () { update(); });
  update();
  // Latest close from the workbench data file (Yahoo Finance, refreshed every weekday)
  fetch("/apps/workbench/data.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (D) {
    var q = D && D.companies && D.companies.RYA && D.companies.RYA.quote; if (!q || !q.price) return;
    var b = $("rdLatest"); b.hidden = false; b.dataset.px = q.price;
    var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], p = q.asOf.split("-");
    var when = +p[2] + " " + MON[+p[1] - 1] + " " + p[0];
    b.textContent = "Latest: " + eur(q.price) + " (" + when + ")";
    b.addEventListener("click", function () { $("rdPx").value = q.price; update(); });
    $("rdLatestNote").textContent = "Latest close: " + eur(q.price) + " on " + when + ", Yahoo Finance (" + q.symbol + "), via the workbench data file. The rating and target are as published on 17 Nov 2026 and are not updated.";
  }).catch(function () {});
})();

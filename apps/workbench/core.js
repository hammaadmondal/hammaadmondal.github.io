/* Workbench core: number formats, FX and per-company metrics.
   Shared by the stock workbench and the comps screener so both compute every figure the same way.
   All inputs come from /apps/workbench/data.json (SEC EDGAR XBRL, Yahoo Finance, ECB). */
(function () {
  "use strict";
  var K = { D: null };
  var ts = function (d) { return Date.parse(d + "T00:00:00Z"); };
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var day = function (iso) { if (!iso) return "n/a"; var p = iso.slice(0, 10).split("-"); return +p[2] + " " + MON[+p[1] - 1] + " " + p[0]; };
  var fyLabel = function (end) { var p = end.split("-"); return "FY " + MON[+p[1] - 1] + "-" + p[0].slice(2); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  /* ---------- numbers ---------- */
  var nf = function (d) { return new Intl.NumberFormat("en-IE", { minimumFractionDigits: d, maximumFractionDigits: d }); };
  var NF0 = nf(0), NF1 = nf(1), NF2 = nf(2);
  function money(v, ccy, d) {
    if (v == null || !isFinite(v)) return "n/a";
    try { return new Intl.NumberFormat("en-IE", { style: "currency", currency: ccy, minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }).format(v); }
    catch (e) { return ccy + " " + nf(d == null ? 2 : d).format(v); }
  }
  function big(v, ccy) { // market caps: bn with 1dp
    if (v == null || !isFinite(v)) return "n/a";
    return money(v / 1e9, ccy, 1) + "bn";
  }
  var mn = function (v) { return v == null || !isFinite(v) ? "n/a" : (v < 0 ? "(" + NF0.format(-v / 1e6) + ")" : NF0.format(v / 1e6)); };
  var pct = function (v, d) { return v == null || !isFinite(v) ? "n/a" : (v < 0 ? "−" : "") + nf(d == null ? 1 : d).format(Math.abs(v * 100)) + "%"; };
  var mult = function (v) { return v == null || !isFinite(v) ? "n/a" : NF1.format(v) + "x"; };
  var lev = function (v) { return v == null || !isFinite(v) ? "n/a" : v < 0 ? "Net cash" : NF1.format(v) + "x"; };
  var nm = function (c) { return (c.quote && c.quote.name) || c.name; };
  var sgn = function (v) { return v == null || !isFinite(v) ? "" : v > 0 ? "up" : v < 0 ? "down" : ""; };

  /* ---------- FX ---------- */
  // ECB rates are units of currency per 1 EUR. Yahoo quotes London lines in pence (GBp).
  function rate(ccy) { var r = K.D.fx[ccy]; return r ? r.rate : null; }
  function conv(v, from, to) {
    if (v == null) return null;
    if (from === "GBp") { v = v / 100; from = "GBP"; }
    if (from === to) return v;
    var a = rate(from), b = rate(to);
    return a && b ? v / a * b : null;
  }
  var tradeCcy = function (q) { return q.currency === "GBp" ? "GBP" : q.currency; };

  /* ---------- per-company metrics ---------- */
  function metrics(c) {
    if (!c || !c.years || !c.years.length || !c.quote) return null;
    var ys = c.years.map(function (y) {
      var o = Object.assign({}, y);
      o.ebitda = y.ebit != null && y.da != null ? y.ebit + y.da : null;
      o.fcf = y.cfo != null && y.capex != null ? y.cfo - Math.abs(y.capex) : null;
      o.net_debt = y.debt_total != null && y.cash != null ? y.debt_total - y.cash : null;
      return o;
    });
    for (var i = 0; i < ys.length; i++) {
      var p = ys[i - 1], y = ys[i];
      y.growth = p && p.revenue && y.revenue != null ? y.revenue / p.revenue - 1 : null;
      y.ebitda_m = y.revenue && y.ebitda != null ? y.ebitda / y.revenue : null;
      y.ebit_m = y.revenue && y.ebit != null ? y.ebit / y.revenue : null;
      y.net_m = y.revenue && y.net_income != null ? y.net_income / y.revenue : null;
      y.roe = p && y.net_income != null && y.equity != null && p.equity != null && y.equity + p.equity > 0 ? y.net_income / ((y.equity + p.equity) / 2) : null;
      y.nd_ebitda = y.ebitda && y.ebitda > 0 && y.net_debt != null ? y.net_debt / y.ebitda : null;
      y.fcf_conv = y.fcf != null && y.net_income && y.net_income > 0 ? y.fcf / y.net_income : null;
      y.capex_s = y.capex != null && y.revenue ? Math.abs(y.capex) / y.revenue : null;
      y.payout = y.dividends != null && y.net_income && y.net_income > 0 ? Math.abs(y.dividends) / y.net_income : null;
      // Earnings quality. Accruals = the part of profit not (yet) backed by operating cash.
      y.accruals = y.net_income != null && y.cfo != null ? y.net_income - y.cfo : null;
      y.accr_ratio = y.accruals != null && p && y.assets && p.assets ? y.accruals / ((y.assets + p.assets) / 2) : null;
      y.cash_conv = y.cfo != null && y.net_income && y.net_income > 0 ? y.cfo / y.net_income : null;
    }
    var L = ys[ys.length - 1];
    var R = c.currency, q = c.quote, T = tradeCcy(q);
    var px = conv(q.price, q.currency, R);
    // Shares: cover-page count if it agrees with net income / diluted EPS within 25%, else the implied count.
    var implied = L.net_income && L.eps ? L.net_income / L.eps : null;
    if (implied != null && implied <= 0) implied = null;
    var dei = c.sharesDei && c.sharesDei.val, shares = null, shSrc = "";
    if (dei && implied && Math.abs(dei / implied - 1) < 0.25) { shares = dei; shSrc = "cover page of the " + c.sharesDei.form + " (as at " + day(c.sharesDei.date) + ")"; }
    else if (implied) { shares = implied; shSrc = "net income ÷ diluted EPS, " + fyLabel(L.end) + (dei ? " (cover-page count did not reconcile)" : ""); }
    else if (L.dil_shares) { shares = L.dil_shares; shSrc = "weighted average diluted shares, " + fyLabel(L.end); }
    else if (dei) { shares = dei; shSrc = "cover page of the " + c.sharesDei.form; }
    var mcap = px != null && shares ? px * shares : null;
    var ev = mcap != null && L.net_debt != null ? mcap + L.net_debt : null;
    var m = {
      c: c, ys: ys, L: L, R: R, T: T, px: px, shares: shares, shSrc: shSrc, mcap: mcap, ev: ev,
      pe: L.eps > 0 && px != null ? px / L.eps : null,
      ev_ebitda: ev != null && L.ebitda > 0 ? ev / L.ebitda : null,
      ev_sales: ev != null && L.revenue > 0 ? ev / L.revenue : null,
      fcf_yield: mcap && L.fcf != null ? L.fcf / mcap : null,
      div_yield: mcap && L.dividends != null ? Math.abs(L.dividends) / mcap : null
    };
    if (m.pe != null && (m.pe > 150)) m.pe = null;
    if (m.ev_ebitda != null && (m.ev_ebitda > 100)) m.ev_ebitda = null;
    var w = q.weekly || [];
    var back = function (days) { var lim = ts(q.asOf) - days * 864e5, best = null; w.forEach(function (o) { if (ts(o[0]) <= lim) best = o; }); return best; };
    var y1 = back(365);
    m.ret1y = y1 ? q.price / y1[1] - 1 : null;
    m.accr = L.accr_ratio; m.cash_conv = L.cash_conv;
    var acc = ys.map(function (y) { return y.accr_ratio; }).filter(function (v) { return v != null && isFinite(v); });
    m.accr_avg = acc.length ? acc.reduce(function (a, b) { return a + b; }, 0) / acc.length : null;
    return m;
  }

  /* ---------- stats ---------- */
  function quantile(a, p) {
    var s = a.slice().sort(function (x, y) { return x - y; });
    if (!s.length) return null;
    var i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return s[lo] + (s[hi] - s[lo]) * (i - lo);
  }

  /* ---------- data loading ---------- */
  var LOCAL = "/apps/workbench/data.json";
  var RAW = "https://raw.githubusercontent.com/hammaadmondal/hammaadmondal.github.io/main/apps/workbench/data.json";
  function grab(u) { return fetch(u + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); }
  // Use whichever copy is newer: the deployed file or the one on main (the data job can run between deploys).
  function load() {
    return Promise.allSettled([grab(LOCAL), grab(RAW)]).then(function (res) {
      var ok = res.filter(function (r) { return r.status === "fulfilled" && r.value && r.value.companies; }).map(function (r) { return r.value; });
      if (!ok.length) return null;
      ok.sort(function (a, b) { return b.updated.localeCompare(a.updated); });
      K.D = ok[0];
      return K.D;
    });
  }
  function builtAt(D) { var u = new Date(D.updated.replace("Z", ":00Z")); return day(u.toISOString()) + ", " + String(u.getUTCHours()).padStart(2, "0") + ":" + String(u.getUTCMinutes()).padStart(2, "0") + " UTC"; }

  Object.assign(K, { ts: ts, MON: MON, day: day, fyLabel: fyLabel, esc: esc, nf: nf, NF0: NF0, NF1: NF1, NF2: NF2, money: money, big: big, mn: mn, pct: pct, mult: mult, lev: lev, nm: nm, sgn: sgn, rate: rate, conv: conv, tradeCcy: tradeCcy, metrics: metrics, quantile: quantile, load: load, builtAt: builtAt });
  window.WBCore = K;
})();

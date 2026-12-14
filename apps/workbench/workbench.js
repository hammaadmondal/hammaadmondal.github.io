/* Stock research workbench.
   Reads /apps/workbench/data.json (built every weekday by scripts/fetch_workbench.py from
   SEC EDGAR XBRL company facts, Yahoo Finance weekly prices and ECB reference rates)
   and builds a one-page profile for the ticker in the URL hash. Every figure is
   computed in the browser from that file; nothing is typed in by hand. */
(function () {
  "use strict";
  var LOCAL = "/apps/workbench/data.json";
  var RAW = "https://raw.githubusercontent.com/hammaadmondal/hammaadmondal.github.io/main/apps/workbench/data.json";
  var C = { green: "#1f4fb4", ink: "#0c1a2e", blue: "#6e7f99", amber: "#b5731c", grey: "#8f99a8", plum: "#7a4e7e" };
  var PEER_COLORS = [C.ink, C.blue, C.amber, C.plum, C.grey];
  var $ = function (id) { return document.getElementById(id); };
  var D = null, cur = null, years = 1;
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
  function rate(ccy) { var r = D.fx[ccy]; return r ? r.rate : null; }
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
    return m;
  }

  /* ---------- stats ---------- */
  function quantile(a, p) {
    var s = a.slice().sort(function (x, y) { return x - y; });
    if (!s.length) return null;
    var i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return s[lo] + (s[hi] - s[lo]) * (i - lo);
  }

  /* ---------- rendering ---------- */
  function render(tk) {
    var c = D.companies[tk];
    if (!c) { $("profile").hidden = true; $("notfound").hidden = false; $("notfound").innerHTML = "<p><b>" + esc(tk) + "</b> is not in the workbench universe yet. Pick a company from the list below. Coverage is limited to companies that file XBRL financial statements with the SEC; see the note at the foot of the page.</p>"; return; }
    var m = metrics(c);
    if (!m) { $("profile").hidden = true; $("notfound").hidden = false; $("notfound").innerHTML = "<p>Data for <b>" + esc(tk) + "</b> could not be built at the last refresh.</p>"; return; }
    cur = tk;
    $("notfound").hidden = true; $("profile").hidden = false;
    $("q").value = tk;
    document.title = nm(c) + " (" + tk + ") | Stock workbench | Hammaad Mondal";
    var peers = Object.keys(D.companies).filter(function (k) { return k !== tk && D.companies[k].group === c.group; }).map(function (k) { return metrics(D.companies[k]); }).filter(Boolean);
    head(m); tiles(m); financials(m); ratios(m); peerTable(m, peers); valuation(m, peers); priceCharts(m, peers);
    document.querySelectorAll(".uni a").forEach(function (a) { a.setAttribute("aria-current", a.dataset.t === tk ? "true" : "false"); });
  }

  function secLink(c) {
    var la = c.lastAnnual;
    var base = "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=" + c.cik + "&type=" + encodeURIComponent(la ? la.form.replace("/A", "") : "10-K") + "&dateb=&owner=include&count=40";
    return '<a href="' + base + '" rel="noopener">' + (la ? la.form + " filed " + day(la.filed) : "SEC filings") + "</a>";
  }

  function head(m) {
    var c = m.c, q = c.quote;
    var rep = (window.REPORTS || []).filter(function (r) { return r.ticker === c.ticker; })[0];
    $("pName").textContent = nm(c);
    $("pMeta").innerHTML = [esc(c.ticker), esc(q.exchangeName || c.exchange), esc(c.group), c.sic ? esc(c.sic) : null, "Reports in " + esc(c.currency) + " (" + (c.taxonomy === "ifrs-full" ? "IFRS" : "US GAAP") + ")"].filter(Boolean).join(" &middot; ");
    $("pLinks").innerHTML = (rep ? '<a class="btn primary" href="' + rep.url + '">Read my ' + esc(rep.type.toLowerCase()) + "</a>" : "") +
      '<a class="btn" href="https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=' + c.cik + '" rel="noopener">SEC filings</a>';
  }

  function tiles(m) {
    var q = m.c.quote, R = m.R, T = m.T;
    var t = [
      ["Share price", money(q.currency === "GBp" ? q.price / 100 : q.price, T), "Close, " + day(q.asOf), "Yahoo Finance (" + esc(q.symbol) + ")"],
      ["Market cap", big(m.mcap, R), "Price × " + NF0.format((m.shares || 0) / 1e6) + "m shares", "Shares: " + esc(m.shSrc)],
      ["Enterprise value", big(m.ev, R), "Market cap + net debt at " + fyLabel(m.L.end), "SEC EDGAR, " + esc(m.L.form || "") + " filed " + day(m.L.filed)],
      ["1-year return", '<span class="' + sgn(m.ret1y) + '">' + pct(m.ret1y) + "</span>", "Price only, to " + day(q.asOf), "Yahoo Finance, weekly closes"],
      ["P/E", mult(m.pe), "Price ÷ diluted EPS, " + fyLabel(m.L.end), "Trailing, last reported fiscal year"],
      ["EV/EBITDA", mult(m.ev_ebitda), "EBITDA = operating profit + D&A", "Trailing, last reported fiscal year"],
      ["FCF yield", pct(m.fcf_yield), "(Operating cash flow − capex) ÷ market cap", "Trailing, last reported fiscal year"],
      ["52-week range", '<span class="v-sm">' + money(q.currency === "GBp" ? q.low52 / 100 : q.low52, T) + " – " + money(q.currency === "GBp" ? q.high52 / 100 : q.high52, T) + "</span>", "Low to high", "Yahoo Finance, to " + day(q.asOf)]
    ];
    $("tiles").innerHTML = t.map(function (x) {
      return '<div class="tile"><span class="l">' + x[0] + '</span><div class="v">' + x[1] + '</div><div class="d">' + x[2] + '</div><div class="when">' + x[3] + "</div></div>";
    }).join("");
    var fxNote = (q.currency !== R && !(q.currency === "GBp" && R === "GBP")) ? " Price converted from " + T + " to " + R + " at the ECB reference rate of " + day(D.fx[R === "EUR" ? T : R].date) + " for market cap and multiples." : "";
    $("tilesSrc").textContent = "Sources: SEC EDGAR XBRL company facts (financials as filed); Yahoo Finance (price, " + day(q.asOf) + "); ECB (FX). Multiples use the last reported fiscal year (" + fyLabel(m.L.end) + "), not forecasts." + fxNote;
  }

  function table(id, m, rows, unitNote) {
    var ys = m.ys;
    var h = "<thead><tr><th>" + unitNote + "</th>" + ys.map(function (y) { return '<th class="num">' + fyLabel(y.end) + "</th>"; }).join("") + "</tr></thead><tbody>";
    h += rows.map(function (r) {
      if (r.sep) return '<tr class="sep"><td colspan="' + (ys.length + 1) + '">' + r.sep + "</td></tr>";
      return "<tr" + (r.strong ? ' class="strong"' : "") + "><td>" + r.label + "</td>" + ys.map(function (y) { return '<td class="num">' + r.f(y) + "</td>"; }).join("") + "</tr>";
    }).join("") + "</tbody>";
    $(id).innerHTML = h;
  }

  function financials(m) {
    var R = m.R;
    table("tFin", m, [
      { label: "Revenue", f: function (y) { return mn(y.revenue); }, strong: true },
      { label: "&nbsp;&nbsp;Growth", f: function (y) { return pct(y.growth); } },
      { label: "EBITDA (derived)", f: function (y) { return mn(y.ebitda); }, strong: true },
      { label: "&nbsp;&nbsp;Margin", f: function (y) { return pct(y.ebitda_m); } },
      { label: "Operating profit (EBIT)", f: function (y) { return mn(y.ebit); } },
      { label: "Net income to shareholders", f: function (y) { return mn(y.net_income); } },
      { label: "Diluted EPS (" + R + ")", f: function (y) { return y.eps == null ? "n/a" : NF2.format(y.eps); }, strong: true },
      { sep: "Cash flow" },
      { label: "Operating cash flow", f: function (y) { return mn(y.cfo); } },
      { label: "Capex", f: function (y) { return y.capex == null ? "n/a" : mn(-Math.abs(y.capex)); } },
      { label: "Free cash flow", f: function (y) { return mn(y.fcf); }, strong: true },
      { label: "Dividends paid", f: function (y) { return y.dividends == null ? "n/a" : mn(-Math.abs(y.dividends)); } },
      { sep: "Balance sheet, at year end" },
      { label: "Cash and equivalents", f: function (y) { return mn(y.cash); } },
      { label: "Financial debt", f: function (y) { return mn(y.debt_total); } },
      { label: "Net debt / (net cash)", f: function (y) { return mn(y.net_debt); }, strong: true },
      { label: "Shareholders' equity", f: function (y) { return mn(y.equity); } },
      { label: "Total assets", f: function (y) { return mn(y.assets); } }
    ], R + " m");
    var L = m.L, src = L.src || {};
    $("finSrc").innerHTML = "Source: SEC EDGAR XBRL company facts for CIK " + m.c.cik + ", annual filings (" + secLink(m.c) + "), values as tagged by the company, latest filing wins where a year was restated. Pulled " + day(D.updated) + ". " +
      "Concepts used for " + fyLabel(L.end) + ": revenue <code>" + esc(src.revenue || "n/a") + "</code>, EBIT <code>" + esc(src.ebit || "n/a") + "</code>, D&amp;A <code>" + esc(src.da || "n/a") + "</code>, debt <code>" + esc(src.debt_total || "n/a") + "</code>. " +
      "EBITDA and free cash flow are derived here, not reported. Financial debt excludes lease liabilities unless the company tags them together; for lease-heavy businesses (airlines, retail) net debt is understated. Brackets are negative.";
  }

  function ratios(m) {
    table("tRat", m, [
      { label: "EBITDA margin", f: function (y) { return pct(y.ebitda_m); } },
      { label: "EBIT margin", f: function (y) { return pct(y.ebit_m); } },
      { label: "Net margin", f: function (y) { return pct(y.net_m); } },
      { label: "Return on equity", f: function (y) { return pct(y.roe); } },
      { label: "Net debt ÷ EBITDA", f: function (y) { return lev(y.nd_ebitda); } },
      { label: "FCF ÷ net income", f: function (y) { return mult(y.fcf_conv); } },
      { label: "Capex ÷ revenue", f: function (y) { return pct(y.capex_s); } },
      { label: "Dividend payout", f: function (y) { return pct(y.payout, 0); } }
    ], "Ratio");
  }

  function peerTable(m, peers) {
    var all = [m].concat(peers);
    var cols = [
      ["Market cap (EUR bn)", function (x) { var v = conv(x.mcap, x.R, "EUR"); return v == null ? null : v / 1e9; }, function (v) { return v == null ? "n/a" : NF1.format(v); }],
      ["EV/EBITDA", function (x) { return x.ev_ebitda; }, mult],
      ["P/E", function (x) { return x.pe; }, mult],
      ["EV/Sales", function (x) { return x.ev_sales; }, mult],
      ["EBITDA margin", function (x) { return x.L.ebitda_m; }, pct],
      ["Revenue growth", function (x) { return x.L.growth; }, pct],
      ["Net debt ÷ EBITDA", function (x) { return x.L.nd_ebitda; }, lev],
      ["1-year return", function (x) { return x.ret1y; }, pct]
    ];
    var h = "<thead><tr><th>Company</th><th>Last FY</th>" + cols.map(function (c) { return '<th class="num">' + c[0] + "</th>"; }).join("") + "</tr></thead><tbody>";
    h += all.map(function (x, i) {
      return "<tr" + (i === 0 ? ' class="self"' : "") + '><td data-label="Company" class="first"><a href="#' + encodeURIComponent(x.c.ticker) + '" class="tick">' + esc(x.c.ticker) + '</a> <span class="muted small">' + esc(nm(x.c)) + "</span></td><td data-label=\"Last FY\">" + fyLabel(x.L.end) + "</td>" +
        cols.map(function (c) { return '<td class="num" data-label="' + c[0] + '">' + c[2](c[1](x)) + "</td>"; }).join("") + "</tr>";
    }).join("");
    h += '<tr class="median"><td class="first" data-label="">Peer median (excl. ' + esc(m.c.ticker) + ")</td><td data-label=\"\"></td>" + cols.map(function (c) {
      var v = peers.map(c[1]).filter(function (v) { return v != null && isFinite(v); });
      return '<td class="num" data-label="' + c[0] + '">' + (v.length ? c[2](quantile(v, 0.5)) : "n/a") + "</td>";
    }).join("") + "</tr></tbody>";
    $("tPeers").innerHTML = h;
    $("peerSrc").textContent = "Peer set: the other companies in the workbench's " + m.c.group + " group, chosen by business model, not by a screen. Multiples use each company's last reported fiscal year, so year ends differ (shown). Market caps converted to EUR at ECB reference rates of " + day((D.fx.USD || {}).date) + ". P/E above 150x and EV/EBITDA above 100x are shown as n/a (not meaningful). Sources: SEC EDGAR, Yahoo Finance, ECB.";
  }

  /* ---------- valuation range (football field) ---------- */
  function valuation(m, peers) {
    var L = m.L, q = m.c.quote, T = m.T;
    var toT = function (vR) { return conv(vR, m.R, T); };
    var perShare = function (eqR) { return m.shares ? toT(eqR / m.shares) : null; };
    var bars = [];
    var px = q.currency === "GBp" ? q.price / 100 : q.price;
    var lo52 = q.currency === "GBp" ? q.low52 / 100 : q.low52, hi52 = q.currency === "GBp" ? q.high52 / 100 : q.high52;
    bars.push({ name: "52-week trading range", lo: lo52, hi: hi52, mid: null, note: "Yahoo Finance, to " + day(q.asOf) });
    function peerBar(name, get, implied, fmt) {
      fmt = fmt || function (x) { return NF1.format(x) + "x"; };
      var v = peers.map(get).filter(function (v) { return v != null && isFinite(v); });
      if (v.length < 2) return;
      var q1 = quantile(v, 0.25), q3 = quantile(v, 0.75), md = quantile(v, 0.5);
      var a = implied(q1), b = implied(q3), c = implied(md);
      if (a == null || b == null || !isFinite(a) || !isFinite(b)) return;
      bars.push({ name: name, lo: Math.min(a, b), hi: Math.max(a, b), mid: c, note: v.length + " peers, " + fmt(q1) + " to " + fmt(q3) + " (median " + fmt(md) + ")" });
    }
    if (L.ebitda > 0 && L.net_debt != null) peerBar("Peer EV/EBITDA", function (x) { return x.ev_ebitda; }, function (k) { return perShare(k * L.ebitda - L.net_debt); });
    if (L.eps > 0) peerBar("Peer P/E", function (x) { return x.pe; }, function (k) { return toT(k * L.eps); });
    if (L.revenue > 0 && L.net_debt != null) peerBar("Peer EV/Sales", function (x) { return x.ev_sales; }, function (k) { return perShare(k * L.revenue - L.net_debt); });
    if (L.fcf > 0 && m.shares) peerBar("Peer FCF yield", function (x) { return x.fcf_yield > 0 ? x.fcf_yield : null; }, function (k) { return perShare(L.fcf / k); }, function (x) { return pct(x); });
    football($("cFF"), bars, px, T);
    var mids = bars.filter(function (b) { return b.mid != null; }).map(function (b) { return b.mid; });
    var md = mids.length ? quantile(mids, 0.5) : null;
    $("ffNote").innerHTML = md == null ? "Not enough peer data to build a multiples range." :
      "The middle of the peer-implied values is <b>" + money(md, T) + "</b> a share against a price of <b>" + money(px, T) + "</b> (" + pct(md / px - 1) + "). This is a mechanical cross-check on trailing numbers, not a price target: it assumes " + esc(m.c.ticker) + " deserves the same multiple as its peers, which is exactly the question a research note has to answer.";
    $("ffSrc").textContent = "Bars show the value per share implied by applying the peers' 25th to 75th percentile multiple to " + m.c.ticker + "'s " + fyLabel(L.end) + " figures; the tick is the peer median. Equity value per share = (multiple × metric − net debt) ÷ shares, converted to " + T + " where needed. Sources: SEC EDGAR, Yahoo Finance, ECB; built " + day(D.updated) + ".";
  }

  function football(el, bars, px, T) {
    el.querySelectorAll("svg").forEach(function (n) { n.remove(); });
    var NS = "http://www.w3.org/2000/svg";
    var mk = function (t, a, p) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
    var W = Math.max(el.clientWidth - 32, 300), narrow = W < 560, lw = narrow ? 0 : 190, rowH = narrow ? 52 : 40, top = 10, H = top + bars.length * rowH + 30;
    var vals = [px]; bars.forEach(function (b) { vals.push(b.lo, b.hi); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.08 || 1;
    lo = Math.max(0, lo - pad); hi += pad;
    var X = function (v) { return lw + 10 + (v - lo) / (hi - lo) * (W - lw - 24); };
    var svg = mk("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Valuation range per share" });
    el.insertBefore(svg, el.querySelector(".src"));
    var g = mk("g", { "font-family": "Inter,system-ui,sans-serif", "font-size": 11, fill: "#5b6575" }, svg);
    var step = (function (span) { var raw = span / 5, mg = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mg; return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mg; })(hi - lo);
    for (var v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      mk("line", { x1: X(v), x2: X(v), y1: top, y2: H - 24, stroke: "#ebe8e1" }, g);
      mk("text", { x: X(v), y: H - 8, "text-anchor": "middle" }, g).textContent = NF0.format(v);
    }
    bars.forEach(function (b, i) {
      var y = top + i * rowH + (narrow ? 18 : 8);
      var t = mk("text", { x: narrow ? lw + 10 : 0, y: narrow ? y - 5 : y + 15, fill: "#0f1c2f", "font-size": 12 }, g); t.textContent = b.name;
      mk("rect", { x: X(b.lo), y: y, width: Math.max(X(b.hi) - X(b.lo), 2), height: 22, fill: i === 0 ? "#c5cedb" : "#a9c1ec" }, svg);
      if (b.mid != null) mk("line", { x1: X(b.mid), x2: X(b.mid), y1: y - 2, y2: y + 24, stroke: "#183e8f", "stroke-width": 2 }, svg);
      var lab = mk("text", { x: X(b.hi) + 6, y: y + 15, "font-size": 11, fill: "#283445", "font-family": "Inter,system-ui,sans-serif" }, svg);
      lab.textContent = NF2.format(b.lo) + " – " + NF2.format(b.hi);
      if (X(b.hi) + 90 > W) { lab.setAttribute("x", X(b.lo) - 6); lab.setAttribute("text-anchor", "end"); }
      var tt = mk("title", {}, svg.lastChild); tt.textContent = b.note;
    });
    mk("line", { x1: X(px), x2: X(px), y1: top - 4, y2: H - 24, stroke: "#0c1a2e", "stroke-dasharray": "4 3", "stroke-width": 1.5 }, svg);
    var pl = mk("text", { x: X(px) + 4, y: top + 4, "font-size": 11, fill: "#0c1a2e", "font-family": "Inter,system-ui,sans-serif" }, svg);
    pl.textContent = "Price " + NF2.format(px) + " " + T;
    if (X(px) + 110 > W) { pl.setAttribute("x", X(px) - 4); pl.setAttribute("text-anchor", "end"); }
    $("ffList").innerHTML = bars.map(function (b) { return "<li><b>" + b.name + ":</b> " + money(b.lo, T) + " to " + money(b.hi, T) + (b.mid != null ? ", median " + money(b.mid, T) : "") + ". <span class=\"muted\">" + esc(b.note) + "</span></li>"; }).join("");
  }

  /* ---------- price charts ---------- */
  function priceCharts(m, peers) {
    var q = m.c.quote, div = q.currency === "GBp" ? 100 : 1;
    var lim = years ? ts(q.asOf) - years * 365.25 * 864e5 : 0;
    var pts = q.weekly.map(function (o) { return [ts(o[0]), o[1] / div]; }).filter(function (p) { return p[0] >= lim; });
    var el = $("cPx");
    el.querySelector("[data-key]").innerHTML = '<span><i style="background:' + C.green + '"></i>' + esc(m.c.ticker) + " (" + m.T + ")</span>";
    lineChart(el, { series: [{ name: m.c.ticker, color: C.green, points: pts }], xType: "time", tipX: fmtDay, yUnit: "", yFmt: function (v) { return money(v, m.T); }, height: 260 });
    $("pxSrc").textContent = "Source: Yahoo Finance weekly closes for " + q.symbol + " (" + (q.exchangeName || "") + "), in " + m.T + ", not adjusted for dividends. Last close " + day(q.asOf) + ".";
    // Rebased against peers
    var start = ts(q.asOf) - 365.25 * 864e5;
    var reb = function (c) {
      var w = (c.quote && c.quote.weekly || []).map(function (o) { return [ts(o[0]), o[1]]; }).filter(function (p) { return p[0] >= start; });
      if (!w.length) return [];
      var b = w[0][1]; return w.map(function (p) { return [p[0], p[1] / b * 100]; });
    };
    var ser = [{ name: m.c.ticker, color: C.green, width: 2.5, points: reb(m.c) }].concat(peers.slice(0, 5).map(function (p, i) { return { name: p.c.ticker, color: PEER_COLORS[i], width: 1.4, points: reb(p.c) }; }));
    var el2 = $("cRel");
    el2.querySelector("[data-key]").innerHTML = ser.map(function (s) { return '<span><i style="background:' + s.color + '"></i>' + esc(s.name) + "</span>"; }).join("");
    lineChart(el2, { series: ser, xType: "time", tipX: fmtDay, yUnit: "", ref: [{ y: 100, label: "" }], yFmt: function (v) { return NF1.format(v); }, height: 260 });
  }

  /* ---------- search + universe ---------- */
  function universe() {
    var groups = {};
    Object.keys(D.companies).forEach(function (k) { var c = D.companies[k]; (groups[c.group] = groups[c.group] || []).push(c); });
    $("uni").innerHTML = Object.keys(groups).sort().map(function (g) {
      return '<div class="uni-g"><p class="l">' + esc(g) + '</p><p>' + groups[g].map(function (c) { return '<a href="#' + encodeURIComponent(c.ticker) + '" data-t="' + esc(c.ticker) + '" title="' + esc(nm(c)) + '">' + esc(c.ticker) + "</a>"; }).join("") + "</p></div>";
    }).join("");
    $("tickers").innerHTML = Object.keys(D.companies).sort().map(function (k) { return '<option value="' + esc(k) + '">' + esc(nm(D.companies[k])) + "</option>"; }).join("");
  }
  function resolve(s) {
    s = (s || "").trim(); if (!s) return null;
    var up = s.toUpperCase();
    if (D.companies[up]) return up;
    var hit = Object.keys(D.companies).filter(function (k) {
      var c = D.companies[k];
      return (c.secTicker || "").toUpperCase() === up || (c.quote && (c.quote.symbol || "").toUpperCase() === up) || (c.name || "").toUpperCase().indexOf(up) >= 0 || (nm(c) || "").toUpperCase().indexOf(up) >= 0;
    });
    return hit[0] || up;
  }
  function fromHash() { var t = decodeURIComponent(location.hash.slice(1)) || "RYA"; render(resolve(t)); }

  function grab(u) { return fetch(u + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); }
  Promise.allSettled([grab(LOCAL), grab(RAW)]).then(function (res) {
    var ok = res.filter(function (r) { return r.status === "fulfilled" && r.value && r.value.companies; }).map(function (r) { return r.value; });
    var st = $("status");
    if (!ok.length) { st.textContent = "Company data is not available yet. It is rebuilt every weekday; please check back shortly."; st.classList.add("err"); return; }
    ok.sort(function (a, b) { return b.updated.localeCompare(a.updated); });
    D = ok[0];
    var u = new Date(D.updated.replace("Z", ":00Z"));
    st.textContent = Object.keys(D.companies).length + " companies. Data rebuilt " + fmtDay(u.getTime()) + ", " + String(u.getUTCHours()).padStart(2, "0") + ":" + String(u.getUTCMinutes()).padStart(2, "0") + " UTC.";
    if (D.errors && D.errors.length) $("fails").textContent = "At the last rebuild " + D.errors.length + " item(s) could not be refreshed and show their previous values.";
    universe(); fromHash();
    if (window.matchMedia("(min-width: 761px)").matches) $("uniBox").open = true;
  });
  window.addEventListener("hashchange", function () { if (D) fromHash(); });
  $("search").addEventListener("submit", function (e) { e.preventDefault(); var t = resolve($("q").value); if (t) { if (location.hash === "#" + t) render(t); else location.hash = t; } });
  document.querySelectorAll("#range button").forEach(function (b) {
    b.addEventListener("click", function () {
      years = +b.dataset.y;
      document.querySelectorAll("#range button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
      if (D && cur) { var c = D.companies[cur]; var m = metrics(c); var peers = Object.keys(D.companies).filter(function (k) { return k !== cur && D.companies[k].group === c.group; }).map(function (k) { return metrics(D.companies[k]); }).filter(Boolean); priceCharts(m, peers); }
    });
  });
})();

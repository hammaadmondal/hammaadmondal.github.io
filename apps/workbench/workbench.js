/* Stock research workbench.
   Reads /apps/workbench/data.json (built every weekday by scripts/fetch_workbench.py from
   SEC EDGAR XBRL company facts, Yahoo Finance weekly prices and ECB reference rates)
   and builds a one-page profile for the ticker in the URL hash. Every figure is
   computed in the browser from that file; nothing is typed in by hand. */
(function () {
  "use strict";
  var C = { green: "#1f4fb4", ink: "#0c1a2e", blue: "#6e7f99", amber: "#b5731c", grey: "#8f99a8", plum: "#7a4e7e" };
  var PEER_COLORS = [C.ink, C.blue, C.amber, C.plum, C.grey];
  var $ = function (id) { return document.getElementById(id); };
  var D = null, cur = null, years = 1;
  var K = window.WBCore;
  var ts = K.ts, day = K.day, fyLabel = K.fyLabel, esc = K.esc, nf = K.nf, NF0 = K.NF0, NF1 = K.NF1, NF2 = K.NF2;
  var money = K.money, big = K.big, mn = K.mn, pct = K.pct, mult = K.mult, lev = K.lev, nm = K.nm, sgn = K.sgn;
  var conv = K.conv, metrics = K.metrics, quantile = K.quantile;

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
    head(m); tiles(m); financials(m); ratios(m); earningsQuality(m, peers); peerTable(m, peers); valuation(m, peers); priceCharts(m, peers);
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


  /* ---------- earnings quality ---------- */
  // Thresholds are rules of thumb, not tests: they decide which sentence the summary shows.
  var ACCR_HI = 0.05, CONV_LO = 0.8;
  function earningsQuality(m, peers) {
    var R = m.R;
    table("tEQ", m, [
      { label: "Net income", f: function (y) { return mn(y.net_income); } },
      { label: "Operating cash flow", f: function (y) { return mn(y.cfo); } },
      { label: "Accruals (net income − op. cash flow)", f: function (y) { return mn(y.accruals); }, strong: true },
      { label: "Accruals ratio (÷ average assets)", f: function (y) { return '<span class="' + (y.accr_ratio > ACCR_HI ? "flag" : "") + '">' + pct(y.accr_ratio) + "</span>"; }, strong: true },
      { label: "Cash conversion (op. cash flow ÷ net income)", f: function (y) { return y.net_income != null && y.net_income <= 0 ? "n/m" : '<span class="' + (y.cash_conv != null && y.cash_conv < CONV_LO ? "flag" : "") + '">' + mult(y.cash_conv) + "</span>"; } },
      { label: "Free cash flow ÷ net income", f: function (y) { return y.net_income != null && y.net_income <= 0 ? "n/m" : mult(y.fcf_conv); } }
    ], R + " m");
    var pv = function (get) { var v = peers.map(get).filter(function (v) { return v != null && isFinite(v); }); return v.length ? quantile(v, 0.5) : null; };
    var pA = pv(function (x) { return x.accr; }), pC = pv(function (x) { return x.cash_conv; });
    var L = m.L, lines = [];
    if (m.accr == null) lines.push("The accruals ratio cannot be calculated for " + fyLabel(L.end) + " because a figure is missing from the filing data.");
    else if (m.accr > ACCR_HI) lines.push("<b>Worth a closer look.</b> In " + fyLabel(L.end) + " reported profit ran ahead of operating cash by " + pct(m.accr) + " of average assets. Before trusting the earnings, check the cash flow statement for rising receivables, inventory build or capitalised costs.");
    else if (m.accr < -ACCR_HI) lines.push("<b>Cash ahead of profit.</b> Operating cash flow exceeded net income by " + pct(-m.accr) + " of average assets in " + fyLabel(L.end) + ". That is usually a good sign, but check why: heavy depreciation, customer prepayments (airlines, software) or a working-capital release can each explain it, and a release does not repeat.");
    else lines.push("<b>No red flag on this test.</b> Profit and operating cash flow were broadly in line in " + fyLabel(L.end) + " (accruals " + pct(m.accr) + " of average assets).");
    if (m.cash_conv != null) lines.push("Cash conversion was " + mult(m.cash_conv) + (pC != null ? " against a peer median of " + mult(pC) : "") + "; the accruals ratio compares with a peer median of " + (pA != null ? pct(pA) : "n/a") + ". Average accruals ratio over the years shown: " + pct(m.accr_avg) + ".");
    $("eqNote").innerHTML = lines.map(function (l) { return "<p>" + l + "</p>"; }).join("");
    $("eqSrc").textContent = "Source: SEC EDGAR XBRL company facts (net income, operating cash flow and total assets as filed), pulled " + day(D.updated) + ". Accruals here are the cash-flow version: net income minus operating cash flow, scaled by the average of opening and closing total assets. Flags: accruals ratio above +5% or cash conversion below 0.8x. These are screening rules of thumb, not accounting judgements. n/m = not meaningful (loss-making year).";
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

  K.load().then(function (data) {
    var st = $("status");
    if (!data) { st.textContent = "Company data is not available yet. It is rebuilt every weekday; please check back shortly."; st.classList.add("err"); return; }
    D = data;
    st.textContent = Object.keys(D.companies).length + " companies. Data rebuilt " + K.builtAt(D) + ".";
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

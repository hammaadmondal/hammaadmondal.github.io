/* Comps screener: every workbench company on one table, with peer-group medians and Tukey outlier flags.
   Uses the same metrics as the workbench (apps/workbench/core.js) so the two always agree. */
(function () {
  "use strict";
  var K = window.WBCore, $ = function (id) { return document.getElementById(id); };
  var esc = K.esc, pct = K.pct, mult = K.mult, lev = K.lev, NF1 = K.NF1, quantile = K.quantile, fyLabel = K.fyLabel, day = K.day;
  var D, rows = [], sortKey = "mcap", sortDir = -1, group = "";
  var bn = function (v) { return v == null || !isFinite(v) ? "n/a" : NF1.format(v); };
  var COLS = [
    { k: "mcap", h: "Market cap (EUR bn)", f: bn, get: function (m) { var v = K.conv(m.mcap, m.R, "EUR"); return v == null ? null : v / 1e9; }, noFlag: true },
    { k: "ev_ebitda", h: "EV/EBITDA", f: mult, get: function (m) { return m.ev_ebitda; } },
    { k: "pe", h: "P/E", f: mult, get: function (m) { return m.pe; } },
    { k: "ev_sales", h: "EV/Sales", f: mult, get: function (m) { return m.ev_sales; } },
    { k: "fcf_yield", h: "FCF yield", f: pct, get: function (m) { return m.fcf_yield; } },
    { k: "ebitda_m", h: "EBITDA margin", f: pct, get: function (m) { return m.L.ebitda_m; } },
    { k: "growth", h: "Revenue growth", f: pct, get: function (m) { return m.L.growth; } },
    { k: "nd_ebitda", h: "Net debt ÷ EBITDA", f: lev, get: function (m) { return m.L.nd_ebitda; } },
    { k: "accr", h: "Accruals ratio", f: pct, get: function (m) { return m.accr; } },
    { k: "ret1y", h: "1-year return", f: pct, get: function (m) { return m.ret1y; } }
  ];

  function fences(vals) {
    if (vals.length < 3) return null;
    var q1 = quantile(vals, 0.25), q3 = quantile(vals, 0.75), iqr = q3 - q1;
    return { lo: q1 - 1.5 * iqr, hi: q3 + 1.5 * iqr, med: quantile(vals, 0.5) };
  }
  // Per group, per column: median and fences. Outliers are always judged against the company's own group.
  var stats = {};
  function buildStats() {
    var groups = {};
    rows.forEach(function (r) { (groups[r.group] = groups[r.group] || []).push(r); });
    Object.keys(groups).forEach(function (g) {
      stats[g] = {};
      COLS.forEach(function (c) {
        var v = groups[g].map(function (r) { return r.v[c.k]; }).filter(function (x) { return x != null && isFinite(x); });
        stats[g][c.k] = fences(v);
      });
    });
    rows.forEach(function (r) {
      r.out = {};
      COLS.forEach(function (c) {
        var s = stats[r.group][c.k], x = r.v[c.k];
        if (c.noFlag || !s || x == null || !isFinite(x) || s.hi === s.lo) return;
        if (x > s.hi) r.out[c.k] = "high"; else if (x < s.lo) r.out[c.k] = "low";
      });
    });
  }

  function view() { return rows.filter(function (r) { return !group || r.group === group; }); }

  function render() {
    var v = view().slice().sort(function (a, b) {
      if (sortKey === "t") return sortDir * a.t.localeCompare(b.t);
      if (sortKey === "group") return sortDir * (a.group.localeCompare(b.group) || a.t.localeCompare(b.t));
      var x = a.v[sortKey], y = b.v[sortKey];
      if (x == null || !isFinite(x)) return 1; if (y == null || !isFinite(y)) return -1;
      return sortDir * (x - y);
    });
    var arrow = function (k) { return sortKey === k ? (sortDir > 0 ? " ▲" : " ▼") : ""; };
    var h = '<thead><tr><th><button type="button" data-k="t">Company' + arrow("t") + '</button></th>' + (group ? "" : '<th><button type="button" data-k="group">Group' + arrow("group") + "</button></th>") + "<th>Last FY</th>" +
      COLS.map(function (c) { return '<th class="num"><button type="button" data-k="' + c.k + '">' + c.h + arrow(c.k) + "</button></th>"; }).join("") + "</tr></thead><tbody>";
    h += v.map(function (r) {
      return '<tr><td class="first" data-label="Company"><a class="tick" href="/apps/workbench/#' + encodeURIComponent(r.t) + '">' + esc(r.t) + '</a> <span class="muted small">' + esc(r.name) + "</span></td>" +
        (group ? "" : '<td data-label="Group">' + esc(r.group) + "</td>") + '<td data-label="Last FY">' + fyLabel(r.fy) + "</td>" +
        COLS.map(function (c) {
          var o = r.out[c.k], s = stats[r.group][c.k];
          var tip = o ? ' title="' + (o === "high" ? "Above" : "Below") + " the " + esc(r.group) + " range (median " + c.f(s.med) + ')"' : "";
          return '<td class="num' + (o ? " out" : "") + '" data-label="' + c.h + '"' + tip + ">" + c.f(r.v[c.k]) + "</td>";
        }).join("") + "</tr>";
    }).join("");
    // Median row for the current view
    var medLabel = group ? esc(group) + " median" : "Median, all companies";
    h += '<tr class="median"><td class="first" data-label="">' + medLabel + "</td>" + (group ? "" : '<td data-label=""></td>') + '<td data-label=""></td>' + COLS.map(function (c) {
      var vals = v.map(function (r) { return r.v[c.k]; }).filter(function (x) { return x != null && isFinite(x); });
      return '<td class="num" data-label="' + c.h + '">' + (vals.length ? c.f(quantile(vals, 0.5)) : "n/a") + "</td>";
    }).join("") + "</tr></tbody>";
    $("tScr").innerHTML = h;
    $("tScr").querySelectorAll("th button").forEach(function (b) {
      b.addEventListener("click", function () { var k = b.dataset.k; if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = (k === "t" || k === "group") ? 1 : -1; } render(); });
    });
    $("count").textContent = v.length + " companies";
    // Outlier list
    var outs = [];
    v.forEach(function (r) { COLS.forEach(function (c) { if (r.out[c.k]) outs.push({ r: r, c: c, dir: r.out[c.k] }); }); });
    $("outList").innerHTML = outs.length ? outs.map(function (o) {
      var s = stats[o.r.group][o.c.k];
      return "<li><b>" + esc(o.r.t) + "</b> " + o.c.h + " " + o.c.f(o.r.v[o.c.k]) + ", " + (o.dir === "high" ? "above" : "below") + " the " + esc(o.r.group) + " range (median " + o.c.f(s.med) + ").</li>";
    }).join("") : "<li>No values outside the peer-group fences in this view.</li>";
  }

  function csv() {
    var v = view(), lines = [["Ticker", "Company", "Group", "Last FY end"].concat(COLS.map(function (c) { return c.h; })).join(",")];
    v.forEach(function (r) { lines.push([r.t, '"' + r.name.replace(/"/g, "'") + '"', r.group, r.fy].concat(COLS.map(function (c) { var x = r.v[c.k]; return x == null || !isFinite(x) ? "" : +x.toFixed(4); })).join(",")); });
    lines.push("", '"Source: SEC EDGAR XBRL, Yahoo Finance, ECB via hammaadmondal.github.io/apps/screener/, data built ' + D.updated + '. Ratios as decimals. Student work, not investment advice."');
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = "comps-screener-" + D.updated.slice(0, 10) + (group ? "-" + group.toLowerCase().replace(/\W+/g, "-") : "") + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
  }

  K.load().then(function (data) {
    var st = $("status");
    if (!data) { st.textContent = "Company data is not available yet. It is rebuilt every weekday; please check back shortly."; st.classList.add("err"); return; }
    D = data;
    Object.keys(D.companies).forEach(function (t) {
      var m = K.metrics(D.companies[t]); if (!m) return;
      var r = { t: t, name: K.nm(m.c), group: m.c.group, fy: m.L.end, v: {} };
      COLS.forEach(function (c) { r.v[c.k] = c.get(m); });
      rows.push(r);
    });
    buildStats();
    var gs = Object.keys(stats).sort();
    $("grp").innerHTML = '<option value="">All groups (' + rows.length + ")</option>" + gs.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + "</option>"; }).join("");
    var h = decodeURIComponent(location.hash.slice(1));
    if (h && stats[h]) { group = h; $("grp").value = h; }
    $("grp").addEventListener("change", function () { group = this.value; history.replaceState(null, "", group ? "#" + encodeURIComponent(group) : location.pathname); render(); });
    $("csv").addEventListener("click", csv);
    st.textContent = rows.length + " companies in " + gs.length + " peer groups. Data rebuilt " + K.builtAt(D) + ".";
    $("scrSrc").textContent = "Sources: SEC EDGAR XBRL company facts (financials as filed), Yahoo Finance (prices to each company's last close in the file), ECB reference rates of " + day((D.fx.USD || {}).date) + " (market caps in EUR). Multiples use each company's last reported fiscal year, so year ends differ (shown). P/E above 150x and EV/EBITDA above 100x show as n/a. Medians exclude n/a values. Shaded cells sit outside their own peer group's Tukey fences, whichever view is shown. Built " + day(D.updated) + ".";
    render();
  });
})();

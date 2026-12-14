/* Catalyst calendar. One entry per event; status "confirmed" needs an official source URL.
   Anything not yet announced is "estimated" and must say why in basis. Past events sort to the bottom. */
(function () {
  "use strict";
  var ECB = "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html";
  var FED = "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm";
  var RYA_IR = "https://investor.ryanair.com/";
  var AIB_CAL = "https://www.aib.ie/content/dam/frontdoor/investorrelations/docs/calendar/financial-calendar.pdf";
  var E = [
    { d: "2026-12-17", name: "ECB monetary policy meeting", tags: ["AIB", "Macro"], status: "confirmed", src: ECB, srcName: "ECB meeting calendar",
      watch: "AIB's base case assumes one more hike, then easing. Each 100bp on rates is about €256m of AIB net interest income (my estimate in the initiation)." },
    { d: "2027-01-25", name: "Ryanair Q3 FY27 results", tags: ["Ryanair"], status: "confirmed", src: RYA_IR, srcName: "Ryanair investor relations",
      watch: "Q4 fare commentary and FY28 fuel hedge cover. The thesis needs FY28 fares up about 9%; below about 7% the rating would move to Neutral." },
    { d: "2027-01-27", name: "FOMC decision (meeting 26–27 Jan)", tags: ["Cyber", "Anthropic", "Macro"], status: "confirmed", src: FED, srcName: "Federal Reserve release, 12 Nov 2026",
      watch: "US real yields drive the multiples on long-duration growth stocks such as ANT and the cyber names." },
    { d: "2027-02-04", name: "ECB monetary policy meeting", tags: ["AIB", "Macro"], status: "confirmed", src: ECB, srcName: "ECB meeting calendar",
      watch: "Rate path for 2027, the main swing factor in AIB's net interest income." },
    { d: "2027-03-04", name: "AIB 2026 annual results (estimated: early March)", tags: ["AIB"], status: "estimated", src: AIB_CAL, srcName: "AIB financial calendar (past dates)",
      basis: "Not yet announced. AIB reported annual results on 6 Mar 2024, 5 Mar 2025 and 4 Mar 2026.",
      watch: "2027 net interest income guidance, the distribution (dividend and buyback) and any Strategy 2030 targets, which the initiation expects around March 2027." },
    { d: "2027-03-17", name: "FOMC decision (meeting 16–17 Mar)", tags: ["Cyber", "Anthropic", "Macro"], status: "confirmed", src: FED, srcName: "Federal Reserve release, 12 Nov 2026",
      watch: "New Fed projections." },
    { d: "2027-03-18", name: "ECB monetary policy meeting", tags: ["AIB", "Macro"], status: "confirmed", src: ECB, srcName: "ECB meeting calendar",
      watch: "New ECB staff projections; read-across to AIB's 2027 and 2028 margins." },
    { d: "2027-04-28", name: "FOMC decision (meeting 27–28 Apr)", tags: ["Cyber", "Anthropic", "Macro"], status: "confirmed", src: FED, srcName: "Federal Reserve release, 12 Nov 2026", watch: "" },
    { d: "2027-04-29", name: "ECB monetary policy meeting", tags: ["AIB", "Macro"], status: "confirmed", src: ECB, srcName: "ECB meeting calendar", watch: "" },
    { d: "2027-04-30", name: "AIB Q1 trading update and AGM (estimated: late April or early May)", tags: ["AIB"], status: "estimated", src: AIB_CAL, srcName: "AIB financial calendar (past dates)",
      basis: "Not yet announced. Held on 2 May 2024, 1 May 2025 and 30 Apr 2026.",
      watch: "Deposit pricing and loan growth against guidance." },
    { d: "2027-06-09", name: "FOMC decision (meeting 8–9 Jun)", tags: ["Cyber", "Anthropic", "Macro"], status: "confirmed", src: FED, srcName: "Federal Reserve release, 12 Nov 2026", watch: "" },
    { d: "2027-06-10", name: "ECB monetary policy meeting", tags: ["AIB", "Macro"], status: "confirmed", src: ECB, srcName: "ECB meeting calendar", watch: "" }
  ];
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var fmt = function (iso) { var p = iso.split("-"); return { d: +p[2], m: MON[+p[1] - 1], y: p[0] }; };
  var today = new Date().toISOString().slice(0, 10), tag = "";
  var TAGS = ["All", "Ryanair", "AIB", "Cyber", "Anthropic", "Macro"];
  var f = document.getElementById("calFilter");
  f.innerHTML = TAGS.map(function (t, i) { return '<button type="button" aria-pressed="' + (i === 0) + '" data-t="' + (i ? t : "") + '">' + t + "</button>"; }).join("");
  f.querySelectorAll("button").forEach(function (b) { b.addEventListener("click", function () { tag = b.dataset.t; f.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); }); render(); }); });
  function row(e, past) {
    var d = fmt(e.d), est = e.status === "estimated";
    return '<li class="cal-row' + (past ? " past" : "") + '"><div class="cal-date"><span class="cd">' + (est ? "c." : "") + d.d + '</span><span class="cm">' + d.m + " " + d.y + "</span></div>" +
      '<div class="cal-body"><h3>' + e.name + "</h3>" +
      '<p class="cal-tags">' + e.tags.map(function (t) { return "<span>" + t + "</span>"; }).join("") + '<span class="st ' + e.status + '">' + (est ? "Estimated, unconfirmed" : "Confirmed") + "</span></p>" +
      (e.watch ? '<p class="cal-watch">' + e.watch + "</p>" : "") +
      (est ? '<p class="cal-basis">' + e.basis + "</p>" : "") +
      '<p class="cal-src">Source: <a href="' + e.src + '" rel="noopener">' + e.srcName + "</a>, checked 13&ndash;14 Dec 2026</p></div></li>";
  }
  function render() {
    var v = E.filter(function (e) { return !tag || e.tags.indexOf(tag) >= 0; });
    var up = v.filter(function (e) { return e.d >= today; }), past = v.filter(function (e) { return e.d < today; }).reverse();
    document.getElementById("cal").innerHTML = '<ol class="cal">' + up.map(function (e) { return row(e, false); }).join("") + "</ol>" +
      (past.length ? '<h3 class="cal-past-h">Past</h3><ol class="cal">' + past.map(function (e) { return row(e, true); }).join("") + "</ol>" : "");
  }
  render();
})();

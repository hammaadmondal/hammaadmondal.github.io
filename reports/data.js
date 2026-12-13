/* Everything published, in one place. The home-page slider and the Research page are both built from this list.
   To publish a new report: add one entry (any order; pages sort by date, newest first).
   type: "Initiation", "IPO view", "Results note", "Thematic", "Markets note", "Macro note"...  view: rating or view word.
   stats: up to three [label, value] pairs shown on the cards; mark a positive figure with "up".
   featured: true on one report puts it in the Research door on the home page (else the newest initiation). */
window.REPORTS = [
  {
    url: "/reports/post-quantum/",
    title: "The quantum scare is real. The rally paid for six times the market",
    company: "Post-quantum theme", ticker: "8 US stocks", exchange: "Nasdaq / NYSE", sector: "Cybersecurity",
    type: "Thematic", date: "2026-12-09",
    img: "/reports/img/pq_priced.png", imgAlt: "Extra annual revenue the cyber rally needs by 2030 against the size of the post-quantum market",
    summary: "Eight security stocks added $127bn after the NSA's post-quantum warning. That needs about $23bn more revenue a year by 2030, six times the whole post-quantum market. The real money is a firewall refresh: Fortinet and Check Point are the most direct exposure.",
    view: "Selective",
    stats: [["Value added", "$127bn", "up"], ["Needs a year", "$23bn"], ["PQC market", "$3.8bn"]],
    pdf: null, model: null
  },
  {
    url: "/reports/anthropic/",
    title: "Below $83 was the entry. At $92, I would hold, not chase",
    company: "Anthropic, PBC", ticker: "ANT", exchange: "Nasdaq", sector: "AI software",
    type: "IPO view", date: "2026-11-30",
    img: "/reports/img/ant_day.png", imgAlt: "ANT first-day trade prices against the $83 IPO price",
    summary: "ANT fell to $73.85, then rallied 24% to $91.88 with no new company data. At $92 it needs about $283bn of 2030 revenue, against $240bn at $80. Still positive, but holding rather than adding. Updated 30 Nov; first published 19 Nov.",
    view: "Positive",
    stats: [["IPO price", "$83.00"], ["Close, 27 Nov", "$91.88"], ["vs IPO", "+10.7%", "up"]],
    pdf: null, model: null
  },
  {
    url: "/reports/ryanair/",
    title: "Paying for a fuel trough that will not last",
    company: "Ryanair Holdings", ticker: "RYA", exchange: "Euronext Dublin", sector: "Airlines",
    type: "Initiation", date: "2026-11-17", featured: true,
    img: "/reports/img/rya_ff.png", imgAlt: "Ryanair valuation football field against the share price and target",
    summary: "At €25.24 the market implies a long-run operating margin of about 6%. The FY28 fuel squeeze looks like a hedging-timing effect that fares largely absorb.",
    view: "Overweight",
    stats: [["12m target", "€31.81"], ["Price", "€25.24"], ["Upside", "+26.0%", "up"]],
    pdf: "/reports/files/Ryanair_Initiation_17Nov2026.pdf", model: "/reports/files/Ryanair_model_public.xlsx"
  },
  {
    url: "/reports/aib/",
    title: "A high-return bank, priced for it",
    company: "AIB Group", ticker: "A5G", exchange: "Euronext Dublin", sector: "Banks",
    type: "Initiation", date: "2026-11-17",
    img: "/reports/img/aib_ff.png", imgAlt: "AIB Group valuation football field against the share price and target",
    summary: "AIB earns well above its cost of equity and returns almost all of it. At €11.50 the shares imply about 17% sustainable return on tangible equity: attractive income, limited re-rating.",
    view: "Neutral",
    stats: [["12m target", "€12.69"], ["Price", "€11.50"], ["Upside", "+10.4%", "up"]],
    pdf: "/reports/files/AIB_Initiation_17Nov2026.pdf", model: "/reports/files/AIB_Group_model_public.xlsx"
  }
];

window.fmtDate = function (iso) {
  var m = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"], p = iso.split("-");
  return (+p[2]) + " " + m[+p[1] - 1] + " " + p[0];
};
window.sortedReports = function (oldestFirst) {
  return window.REPORTS.slice().sort(function (a, b) {
    return oldestFirst ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
  });
};

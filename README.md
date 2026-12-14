# Hammaad Mondal — Finance & Markets

**Live site:** [hammaadmondal.github.io](https://hammaadmondal.github.io)

Everything I publish on finance: sell-side-style equity research with full models, thematic and market notes, macro commentary and live data dashboards, built while studying for the MSc Finance at UCD Michael Smurfit Graduate Business School.

> Student work, not investment advice. Ratings and price targets are illustrative and date-stamped. See the [Disclosures](https://hammaadmondal.github.io/disclosures/) page.

## What this project shows

- Building an investment thesis from public filings and defending it with numbers
- Three-statement modelling, DCF and relative valuation in Excel
- Bank-specific valuation (returns on tangible equity and capital, not EBITDA)
- Writing research to an institutional standard: rating, 12-month target, thesis, risks, scenarios, sensitivities
- Building and automating data pipelines from central bank and statistics office APIs
- Designing and shipping a static website end to end (HTML, CSS, JavaScript, GitHub Pages, GitHub Actions)

## Recently added (14 Dec 2026)

- **Comps screener** (`/apps/screener/`): all workbench companies on one table, peer-group medians, outliers flagged with Tukey's rule, CSV export
- **Earnings quality** in the stock workbench: accruals ratio and cash conversion against peers, with a plain-language explainer
- **Reverse DCF** on the Ryanair report: what long-run growth the share price implies, using the model's own cash flows
- **Track record** (`/reports/track-record/`): every published call against the share price and a benchmark since
- **Catalyst calendar** (`/reports/calendar/`): sourced results and central bank dates, estimates flagged
- Site-wide palette refresh: ink navy, warm paper, one blue accent

## Research coverage

Prices and targets as at the publication date shown. They are not updated after publication.

| Company | Ticker | Exchange | Type | Date | View | 12m target | Price | Upside |
|---|---|---|---|---|---|---|---|---|
| Ryanair Holdings | RYA | Euronext Dublin | Initiation | 17 Nov 2026 | Overweight | €31.81 | €25.24 | +26.0% |
| AIB Group | A5G | Euronext Dublin | Initiation | 17 Nov 2026 | Neutral | €12.69 | €11.50 | +10.4% |
| Cybersecurity (post-quantum) | PANW, FTNT, CHKP, CRWD, NET | Nasdaq / NYSE | Thematic | 9 Dec 2026 | Selective | — | — | — |
| Anthropic, PBC | ANT | Nasdaq | IPO view | 24 Nov 2026 | Positive | — | ~$80 | — |

### Ryanair: "Paying for a fuel trough that will not last"

- **Thesis:** the FY28 margin squeeze is a fuel-hedging timing effect (FY27 80% hedged at ~$67/bbl, FY28 only 25% at ~$95/bbl), not a broken business model
- **Market-implied view:** a reverse DCF shows the share price implies a long-run EBIT margin of ~6.2%, against ~13.5% earned in FY25–FY26
- **Valuation:** DCF (70% weight, WACC 8.84%, terminal growth 2.5%, explicit forecast to FY34) blended with peer EV/EBITDA and P/E (15% each)
- **Scenarios:** bull €43.24 / base €31.81 / bear €18.30; probability-weighted €31.29
- [Report PDF](https://hammaadmondal.github.io/reports/files/Ryanair_Initiation_17Nov2026.pdf) · [Excel model](https://hammaadmondal.github.io/reports/files/Ryanair_model_public.xlsx)

### AIB Group: "A high-return bank, priced for it"

- **Thesis:** rate hikes rebuilt net interest income and AIB returns almost all excess capital, but the market already pays for it
- **Market-implied view:** inverting the justified price-to-tangible-book formula, the price implies a sustainable ROTE of ~17.1%, in line with the base case
- **Valuation:** excess-capital dividend model (40%) and justified P/TBV (30%), with peer P/E and P/TBV (15% each), at a 9.14% cost of equity
- **Scenarios:** bull €14.02 / base €12.69 / bear €10.30; probability-weighted €12.43
- [Report PDF](https://hammaadmondal.github.io/reports/files/AIB_Initiation_17Nov2026.pdf) · [Excel model](https://hammaadmondal.github.io/reports/files/AIB_Group_model_public.xlsx)

### Anthropic: IPO view

- Opinion piece on the IPO rather than a formal initiation
- Tracks the fall from a $115 first-day high to below the $83 IPO price, and asks what revenue the ~$80 price requires by 2030

### Post-quantum cybersecurity: thematic note

- **Thesis:** the NSA's 2 Dec post-quantum warning is a real budget line, but eight security stocks added $127bn, which needs ~$23bn of extra annual revenue by 2030, about 6x the whole forecast post-quantum market
- **Where the money goes:** Gartner raised only its firewall forecast, so Fortinet and Check Point are the most direct exposure at sensible multiples
- [Read the note](https://hammaadmondal.github.io/reports/post-quantum/)

## Valuation methods

**Discounted cash flow (DCF)**

- In words: enterprise value is each year's free cash flow divided by one plus the discount rate raised to that year, summed, plus the discounted terminal value

$$EV = \sum_{t=1}^{N} \frac{FCF_t}{(1+WACC)^t} + \frac{TV_N}{(1+WACC)^N}$$

- In words: terminal value is next year's cash flow divided by the gap between the discount rate and the long-run growth rate

$$TV_N = \frac{FCF_N\,(1+g)}{WACC - g}$$

**Justified price-to-tangible-book (banks)**

- In words: a bank is worth more than its tangible book when its return on tangible equity beats its cost of equity; the multiple is the gap between return and growth divided by the gap between cost of equity and growth

$$\frac{P}{TBV} = \frac{ROTE - g}{k_e - g}$$

**Relative valuation**

- EV/EBITDA, P/E and P/TBV against a defined peer set, using the 25th–75th percentile range

**Price target**

- Fair value is a weighted blend of the methods above (weights stated in each report)
- Rolled forward one year at the cost of equity, less dividends, to give the 12-month target
- Every report includes a WACC (or cost of equity) versus terminal growth sensitivity table and a football-field chart

## Excel models

One model per initiation, built to be audited in about 10 minutes:

- Separate tabs for assumptions, income statement, balance sheet, cash flow, DCF, comps and scenarios
- Colour-coded inputs, no hardcoded numbers inside formulas
- Checks tab confirming the balance sheet balances and cash ties

## Finance tools (live dashboards)

All three refresh automatically every weekday from public data and name their source on every chart.

| Tool | What it shows |
|---|---|
| [Macro dashboard](https://hammaadmondal.github.io/tools/macro/) | ECB and Fed policy rates, euro area, Irish and US inflation, 3-month Euribor, government bond yields and spreads, EUR/USD, euro area and US yield curves |
| [Irish housing](https://hammaadmondal.github.io/tools/irish-housing/) | National and Dublin house prices, new mortgage rates against the euro area, homes completed, rents |
| [Irish economy](https://hammaadmondal.github.io/tools/irish-economy/) | GNI* against GNI, modified domestic demand, unemployment, real pay growth, Irish bond yields |

**Data pipeline**

- `scripts/fetch_macro.py` pulls from the ECB Data Portal, FRED (St. Louis Fed) and the CSO PxStat API (Python standard library only, no API keys)
- A GitHub Actions workflow (`.github/workflows/macro-data.yml`) runs it every weekday morning and commits the refreshed `tools/macro/data.json`
- If one series fails, its last good values are kept and the failure is logged, so no chart goes blank

## Sources

- Company annual reports, results releases and SEC filings (Ryanair 20-F/6-K, AIB Annual Financial Report)
- Licensed consensus data for peer multiples
- ECB, Federal Reserve / FRED, Eurostat, Central Statistics Office (Ireland)
- Every figure in the reports is sourced and date-stamped

## Repository structure

```
index.html              Home: introduction and report slider
reports/                Reports listing, one folder per report
  data.js               Single list of all reports (drives the home slider and Research page)
  files/                Report PDFs and public Excel models
  img/                  Report charts
tools/                  Macro, Irish housing and Irish economy dashboards
scripts/fetch_macro.py  Data pipeline for the dashboards
.github/workflows/      Weekday data refresh
resume/  about/  disclosures/
styles.css              Shared site styles
```

## About

Hammaad Mondal, MSc Finance candidate at UCD Michael Smurfit Graduate Business School, Dublin. CFA Level I candidate.

- Email: hammaadmondal@gmail.com
- [Resume](https://hammaadmondal.github.io/resume/)

"""Build apps/workbench/data.json for the stock research workbench.

Runs in GitHub Actions every weekday (see .github/workflows/workbench-data.yml).
Standard library only. Public sources, no API keys:
  - SEC EDGAR XBRL company facts   https://data.sec.gov/api/xbrl/companyfacts/
    (annual figures exactly as tagged in each company's 10-K / 20-F)
  - SEC EDGAR submissions          https://data.sec.gov/submissions/
  - Yahoo Finance chart endpoint   https://query1.finance.yahoo.com/v8/finance/chart/
    (unofficial; weekly closes on the home listing, in the trading currency)
  - ECB reference rates            https://data-api.ecb.europa.eu (FX conversion)

Why build-time and not in the browser: none of these send CORS headers that let a
GitHub Pages site read them directly (tested 13 Dec 2026), and no free, keyless,
reliable browser-side source of company financials exists. So the data is fetched
here, server-side, and the page reads one static JSON file.

Coverage is limited to companies that file XBRL with the SEC (US filers, Irish-
domiciled US filers and European 20-F filers). Add a company by adding a row to
UNIVERSE. If a company fails, its previous values are kept and the failure is
recorded in data.json.

Run locally:  python scripts/fetch_workbench.py
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "apps", "workbench", "data.json")
# SEC requires automated clients to send a name and contact email in the User-Agent
# (it returns HTTP 403 otherwise). Set it in the SEC_USER_AGENT environment variable,
# e.g. "Firstname Lastname name@example.com". In GitHub Actions it comes from the
# repository variable of the same name (Settings > Secrets and variables > Actions > Variables).
SEC_UA = os.environ.get("SEC_USER_AGENT", "").strip()
UA_SEC = {"User-Agent": SEC_UA, "Accept-Encoding": "identity"}
UA_WEB = {"User-Agent": "Mozilla/5.0 (compatible; hammaadmondal.github.io stock workbench)"}

# (Yahoo symbol of the home listing, SEC ticker, display ticker, exchange, peer group)
UNIVERSE = [
    ("RYA.IR", "RYAAY", "RYA", "Euronext Dublin", "Airlines"),
    ("DAL", "DAL", "DAL", "NYSE", "Airlines"),
    ("UAL", "UAL", "UAL", "Nasdaq", "Airlines"),
    ("LUV", "LUV", "LUV", "NYSE", "Airlines"),
    ("CRH", "CRH", "CRH", "NYSE", "Building materials"),
    ("VMC", "VMC", "VMC", "NYSE", "Building materials"),
    ("MLM", "MLM", "MLM", "NYSE", "Building materials"),
    ("SW", "SW", "SW", "NYSE", "Packaging"),
    ("IP", "IP", "IP", "NYSE", "Packaging"),
    ("PKG", "PKG", "PKG", "NYSE", "Packaging"),
    ("ASML.AS", "ASML", "ASML", "Euronext Amsterdam", "Semiconductors"),
    ("NVDA", "NVDA", "NVDA", "Nasdaq", "Semiconductors"),
    ("AMAT", "AMAT", "AMAT", "Nasdaq", "Semiconductors"),
    ("LRCX", "LRCX", "LRCX", "Nasdaq", "Semiconductors"),
    ("KLAC", "KLAC", "KLAC", "Nasdaq", "Semiconductors"),
    ("SAP.DE", "SAP", "SAP", "Xetra", "Software"),
    ("MSFT", "MSFT", "MSFT", "Nasdaq", "Software"),
    ("ORCL", "ORCL", "ORCL", "NYSE", "Software"),
    ("CRM", "CRM", "CRM", "NYSE", "Software"),
    ("ADBE", "ADBE", "ADBE", "Nasdaq", "Software"),
    ("NOVO-B.CO", "NVO", "NOVO B", "Nasdaq Copenhagen", "Pharma"),
    ("AZN.L", "AZN", "AZN", "London", "Pharma"),
    ("NOVN.SW", "NVS", "NOVN", "SIX Swiss", "Pharma"),
    ("SAN.PA", "SNY", "SAN", "Euronext Paris", "Pharma"),
    ("LLY", "LLY", "LLY", "NYSE", "Pharma"),
    ("ULVR.L", "UL", "ULVR", "London", "Consumer staples"),
    ("DGE.L", "DEO", "DGE", "London", "Consumer staples"),
    ("PG", "PG", "PG", "NYSE", "Consumer staples"),
    ("KO", "KO", "KO", "NYSE", "Consumer staples"),
    ("PEP", "PEP", "PEP", "Nasdaq", "Consumer staples"),
    ("SHEL.L", "SHEL", "SHEL", "London", "Energy"),
    ("BP.L", "BP", "BP", "London", "Energy"),
    ("TTE.PA", "TTE", "TTE", "Euronext Paris", "Energy"),
    ("CVX", "CVX", "CVX", "NYSE", "Energy"),
    ("FLUT", "FLUT", "FLUT", "NYSE", "Gaming"),
    ("DKNG", "DKNG", "DKNG", "Nasdaq", "Gaming"),
    ("MGM", "MGM", "MGM", "NYSE", "Gaming"),
    ("MDT", "MDT", "MDT", "NYSE", "Medtech"),
    ("ABT", "ABT", "ABT", "NYSE", "Medtech"),
    ("BSX", "BSX", "BSX", "NYSE", "Medtech"),
    ("SYK", "SYK", "SYK", "NYSE", "Medtech"),
    ("ACN", "ACN", "ACN", "NYSE", "IT services"),
    ("IBM", "IBM", "IBM", "NYSE", "IT services"),
    ("CTSH", "CTSH", "CTSH", "Nasdaq", "IT services"),
    ("ETN", "ETN", "ETN", "NYSE", "Electrical and building tech"),
    ("TT", "TT", "TT", "NYSE", "Electrical and building tech"),
    ("JCI", "JCI", "JCI", "NYSE", "Electrical and building tech"),
    ("EMR", "EMR", "EMR", "NYSE", "Electrical and building tech"),
    ("ICLR", "ICLR", "ICLR", "Nasdaq", "Clinical research"),
    ("IQV", "IQV", "IQV", "NYSE", "Clinical research"),
    ("AAPL", "AAPL", "AAPL", "Nasdaq", "Megacap tech"),
    ("GOOGL", "GOOGL", "GOOGL", "Nasdaq", "Megacap tech"),
    ("AMZN", "AMZN", "AMZN", "Nasdaq", "Megacap tech"),
    ("META", "META", "META", "Nasdaq", "Megacap tech"),
]

# Concept priority lists. For each fiscal year the first concept with a value wins.
CONCEPTS = {
    "us-gaap": {
        "revenue": ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet",
                    "RevenueFromContractWithCustomerIncludingAssessedTax", "RevenuesNetOfInterestExpense"],
        "ebit": ["OperatingIncomeLoss"],
        "da": ["DepreciationDepletionAndAmortization", "DepreciationAndAmortization",
               "DepreciationAmortizationAndAccretionNet", "DepreciationDepletionAndAmortizationPropertyPlantAndEquipment"],
        "net_income": ["NetIncomeLoss", "NetIncomeLossAvailableToCommonStockholdersBasic", "ProfitLoss"],
        "eps": ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted", "EarningsPerShareBasic"],
        "cfo": ["NetCashProvidedByUsedInOperatingActivities",
                "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"],
        "capex": ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets",
                  "PaymentsToAcquireOtherPropertyPlantAndEquipment", "PaymentsForCapitalImprovements"],
        "cash": ["CashAndCashEquivalentsAtCarryingValue",
                 "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],
        "debt_total": ["LongTermDebt", "DebtLongtermAndShorttermCombinedAmount", "DebtInstrumentCarryingAmount"],
        "debt_lt": ["LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligations"],
        "debt_st": ["LongTermDebtCurrent", "LongTermDebtAndCapitalLeaseObligationsCurrent", "DebtCurrent"],
        "debt_cp": ["ShortTermBorrowings", "CommercialPaper"],
        "equity": ["StockholdersEquity",
                   "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
        "assets": ["Assets"],
        "dividends": ["PaymentsOfDividendsCommonStock", "PaymentsOfDividends"],
        "dil_shares": ["WeightedAverageNumberOfDilutedSharesOutstanding"],
        # Fallbacks, used only when the line above is missing for a year:
        "dep": ["Depreciation", "DepreciationNonproduction"],
        "amort": ["AmortizationOfIntangibleAssets"],
        "pretax": ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
                   "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments"],
        "interest": ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt"],
    },
    "ifrs-full": {
        "revenue": ["Revenue", "RevenueFromContractsWithCustomers", "RevenueFromSaleOfGoods"],
        "ebit": ["ProfitLossFromOperatingActivities"],
        "da": ["DepreciationAndAmortisationExpense", "AdjustmentsForDepreciationAndAmortisationExpense",
               "DepreciationAmortisationAndImpairmentLossReversalOfImpairmentLossRecognisedInProfitOrLoss",
               "AdjustmentsForDepreciationAmortisationAndImpairmentLossReversalOfImpairmentLossRecognisedInProfitOrLoss"],
        "net_income": ["ProfitLossAttributableToOwnersOfParent", "ProfitLoss"],
        "eps": ["DilutedEarningsLossPerShare", "BasicAndDilutedEarningsLossPerShare", "BasicEarningsLossPerShare",
                "DilutedEarningsLossPerShareFromContinuingOperations", "BasicEarningsLossPerShareFromContinuingOperations"],
        "cfo": ["CashFlowsFromUsedInOperatingActivities"],
        "capex": ["PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities",
                  "PurchaseOfPropertyPlantAndEquipment",
                  "PurchaseOfPropertyPlantAndEquipmentIntangibleAssetsOtherThanGoodwillInvestmentPropertyAndOtherNoncurrentAssets"],
        "cash": ["CashAndCashEquivalents"],
        "debt_total": ["Borrowings"],
        "debt_lt": ["NoncurrentPortionOfNoncurrentBorrowings", "LongtermBorrowings", "NoncurrentBorrowings"],
        "debt_st": ["CurrentPortionOfNoncurrentBorrowings", "CurrentBorrowingsAndCurrentPortionOfNoncurrentBorrowings",
                    "ShorttermBorrowings", "CurrentBorrowings"],
        "debt_cp": [],
        "equity": ["EquityAttributableToOwnersOfParent", "Equity"],
        "assets": ["Assets"],
        "dividends": ["DividendsPaidClassifiedAsFinancingActivities", "DividendsPaid",
                      "DividendsPaidToEquityHoldersOfParentClassifiedAsFinancingActivities"],
        "dil_shares": ["AdjustedWeightedAverageShares"],
        "dep": ["DepreciationExpense", "AdjustmentsForDepreciationExpense"],
        "dep_ppe": ["DepreciationPropertyPlantAndEquipment"],
        "dep_rou": ["DepreciationRightofuseAssets"],
        "amort": ["AmortisationExpense", "AdjustmentsForAmortisationExpense", "AmortisationIntangibleAssetsOtherThanGoodwill"],
        "pretax": ["ProfitLossBeforeTax"],
        "interest": ["FinanceCosts", "InterestExpense"],
    },
}
INSTANT = {"cash", "debt_total", "debt_lt", "debt_st", "debt_cp", "equity", "assets"}
ANNUAL_FORMS = ("10-K", "10-K/A", "20-F", "20-F/A", "40-F", "40-F/A", "10-KT")
YEARS = 5


def get(url, headers, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            print(f"  retry {i + 1} {url} after {e}", file=sys.stderr)
            time.sleep(4 * (i + 1))


def days(a, b):
    return (dt.date.fromisoformat(b) - dt.date.fromisoformat(a)).days


def annual(facts, tax, names, unit, instant):
    """Annual series for one metric: {fiscal-year-end: (value, concept, form, filed)}.
    Flows keep 330-400 day periods; balances keep the fiscal-year-end instant.
    For each year end the latest filing wins (picks up restatements), and the first
    concept in the priority list with a value for that year wins."""
    out = {}
    for name in names:
        c = facts.get(tax, {}).get(name)
        if not c:
            continue
        rows = c["units"].get(unit) or []
        best = {}
        for r in rows:
            if r.get("form") not in ANNUAL_FORMS or r.get("fp") not in ("FY", None):
                continue
            if instant:
                if "start" in r:
                    continue
            else:
                if "start" not in r or not 330 <= days(r["start"], r["end"]) <= 400:
                    continue
            k = r["end"]
            if k not in best or r["filed"] > best[k]["filed"]:
                best[k] = r
        for k, r in best.items():
            if k not in out:
                out[k] = (r["val"], name, r["form"], r["filed"])
    return out


def reporting_currency(facts, tax):
    """Currency of the most recent annual revenue (or assets) fact."""
    for name in CONCEPTS[tax]["revenue"] + ["Assets"]:
        c = facts.get(tax, {}).get(name)
        if not c:
            continue
        best = None
        for unit, rows in c["units"].items():
            if "/" in unit or len(unit) != 3:
                continue
            for r in rows:
                if r.get("form") in ANNUAL_FORMS and (best is None or r["end"] > best[0]):
                    best = (r["end"], unit)
        if best:
            return best[1]
    return "USD"


def fiscal_years(series_by_metric):
    """Year ends that carry revenue or net income, most recent YEARS of them.
    Year ends within 20 days of each other are the same fiscal year (52/53-week years)."""
    ends = sorted(set(series_by_metric["revenue"]) | set(series_by_metric["net_income"]))
    merged = []
    for e in ends:
        if merged and days(merged[-1], e) < 20:
            merged[-1] = e
        else:
            merged.append(e)
    return merged[-YEARS:]


def pick(series, end):
    """Value for a fiscal year end, tolerating 52/53-week calendars (within 20 days)."""
    if end in series:
        return series[end]
    for k, v in series.items():
        if abs(days(k, end)) < 20:
            return v
    return None


def company(cik, sec_ticker):
    facts = get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json", UA_SEC)
    sub = get(f"https://data.sec.gov/submissions/CIK{cik:010d}.json", UA_SEC)
    f = facts["facts"]
    # Some IFRS filers carry a handful of us-gaap tags too: use the larger taxonomy.
    tax = max(("us-gaap", "ifrs-full"), key=lambda t: len(f.get(t, {})))
    cur = reporting_currency(f, tax)
    C = CONCEPTS[tax]
    ser = {}
    for m, names in C.items():
        unit = f"{cur}/shares" if m == "eps" else ("shares" if m == "dil_shares" else cur)
        ser[m] = annual(f, tax, names, unit, m in INSTANT)
    years = fiscal_years(ser)
    rows = []
    for e in years:
        row = {"end": e}
        src = {}
        for m in ser:
            v = pick(ser[m], e)
            row[m] = v[0] if v else None
            if v:
                src[m] = v[1]
                row.setdefault("form", v[2])
                row["filed"] = max(row.get("filed", ""), v[3])
        # Total financial debt (excludes leases where tagged separately).
        if row["debt_total"] is None and (row["debt_lt"] is not None or row["debt_st"] is not None):
            row["debt_total"] = (row["debt_lt"] or 0) + (row["debt_st"] or 0)
            src["debt_total"] = "+".join(s for s in (src.get("debt_lt"), src.get("debt_st")) if s)
        if row["debt_total"] is not None and row["debt_cp"] is not None and "ShortTermBorrowings" not in src.get("debt_total", ""):
            row["debt_total"] += row["debt_cp"]
            src["debt_total"] = src.get("debt_total", "") + "+" + src["debt_cp"]
        # D&A fallback: depreciation (+ right-of-use depreciation under IFRS) + amortisation.
        if row["da"] is None:
            dep = row.get("dep")
            if dep is None and row.get("dep_ppe") is not None:
                dep = row["dep_ppe"] + (row.get("dep_rou") or 0)
            if dep is not None:
                row["da"] = dep + (row.get("amort") or 0)
                src["da"] = "derived: depreciation + amortisation"
        # EBIT fallback for companies that show no operating-profit line: pre-tax profit + interest expense.
        if row["ebit"] is None and row.get("pretax") is not None and row.get("interest") is not None:
            row["ebit"] = row["pretax"] + abs(row["interest"])
            src["ebit"] = "derived: pre-tax profit + interest expense"
        for k in ("debt_lt", "debt_st", "debt_cp", "dep", "dep_ppe", "dep_rou", "amort", "pretax", "interest"):
            row.pop(k, None)
            src.pop(k, None)
        row["src"] = src
        rows.append(row)
    # Shares outstanding from the latest cover page (dei).
    shares = None
    dei = f.get("dei", {}).get("EntityCommonStockSharesOutstanding")
    if dei:
        pts = [r for r in dei["units"].get("shares", []) if r.get("form") in ANNUAL_FORMS + ("10-Q", "6-K")]
        if pts:
            last_end = max(r["end"] for r in pts)
            same = [r for r in pts if r["end"] == last_end]
            latest_filed = max(r["filed"] for r in same)
            shares = {"val": sum(r["val"] for r in same if r["filed"] == latest_filed), "date": last_end,
                      "form": same[0]["form"], "filed": latest_filed}
    filings = sub.get("filings", {}).get("recent", {})
    last_annual = None
    for form, date, acc in zip(filings.get("form", []), filings.get("filingDate", []), filings.get("accessionNumber", [])):
        if form in ANNUAL_FORMS:
            last_annual = {"form": form, "filed": date, "accession": acc}
            break
    return {
        "name": facts.get("entityName") or sub.get("name"),
        "cik": cik,
        "secTicker": sec_ticker,
        "taxonomy": tax,
        "currency": cur,
        "sic": sub.get("sicDescription"),
        "fyEnd": sub.get("fiscalYearEnd"),
        "country": (sub.get("addresses", {}).get("business", {}) or {}).get("stateOrCountryDescription"),
        "lastAnnual": last_annual,
        "years": rows,
        "sharesDei": shares,
    }


def prices(sym):
    for host in ("query1", "query2"):
        try:
            j = get(f"https://{host}.finance.yahoo.com/v8/finance/chart/{urllib.request.quote(sym)}?range=5y&interval=1wk", UA_WEB, tries=2)
            r = j["chart"]["result"][0]
            break
        except Exception as e:  # noqa: BLE001
            err = e
    else:
        raise err
    meta = r["meta"]
    closes = r["indicators"]["quote"][0]["close"]
    obs = [[dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime("%Y-%m-%d"), round(c, 4)]
           for t, c in zip(r["timestamp"], closes) if c is not None]
    return {
        "symbol": sym,
        "name": meta.get("longName") or meta.get("shortName"),
        "currency": meta.get("currency"),
        "price": meta.get("regularMarketPrice"),
        "asOf": dt.datetime.fromtimestamp(meta.get("regularMarketTime", r["timestamp"][-1]), dt.timezone.utc).strftime("%Y-%m-%d"),
        "high52": meta.get("fiftyTwoWeekHigh"),
        "low52": meta.get("fiftyTwoWeekLow"),
        "exchangeName": meta.get("fullExchangeName") or meta.get("exchangeName"),
        "weekly": obs,
    }


def fx(currencies):
    """Latest ECB reference rates, units of currency per 1 EUR."""
    out = {"EUR": {"rate": 1.0, "date": None}}
    want = sorted(c for c in currencies if c and c != "EUR")
    if not want:
        return out
    url = ("https://data-api.ecb.europa.eu/service/data/EXR/D." + "+".join(want) +
           ".EUR.SP00.A?lastNObservations=1&format=jsondata")
    j = get(url, UA_WEB)
    ds = j["dataSets"][0]["series"]
    dims = j["structure"]["dimensions"]["series"]
    cur_dim = [d for d in dims if d["id"] == "CURRENCY"][0]["values"]
    dates = j["structure"]["dimensions"]["observation"][0]["values"]
    for key, s in ds.items():
        idx = int(key.split(":")[1])
        code = cur_dim[idx]["id"]
        k, v = list(s["observations"].items())[-1]
        out[code] = {"rate": v[0], "date": dates[int(k)]["id"]}
    return out


def main():
    try:
        with open(OUT, encoding="utf-8") as fh:
            old = json.load(fh)
    except Exception:  # noqa: BLE001
        old = {"companies": {}}
    if "@" not in SEC_UA:
        sys.exit("Set SEC_USER_AGENT to your name and contact email first (SEC rejects requests without one).")
    errors = []
    tickers = get("https://www.sec.gov/files/company_tickers.json", UA_SEC)
    cik_by = {v["ticker"].upper(): int(v["cik_str"]) for v in tickers.values()}
    companies = {}
    for ysym, sect, disp, exch, group in UNIVERSE:
        print(f"{disp} ...", file=sys.stderr)
        prev = old.get("companies", {}).get(disp)
        rec = {"ticker": disp, "exchange": exch, "group": group}
        try:
            cik = cik_by.get(sect.upper())
            if not cik:
                raise ValueError(f"SEC ticker {sect} not found in company_tickers.json")
            rec.update(company(cik, sect))
            time.sleep(0.25)  # stay well inside SEC's 10 requests/second
        except Exception as e:  # noqa: BLE001
            errors.append(f"{disp} fundamentals: {e}")
            if prev:
                rec.update({k: v for k, v in prev.items() if k not in ("quote",)})
            else:
                continue
        try:
            rec["quote"] = prices(ysym)
        except Exception as e:  # noqa: BLE001
            errors.append(f"{disp} prices: {e}")
            if prev and prev.get("quote"):
                rec["quote"] = prev["quote"]
        companies[disp] = rec
    curs = set()
    for c in companies.values():
        curs.add(c.get("currency"))
        q = c.get("quote") or {}
        cq = q.get("currency")
        curs.add("GBP" if cq == "GBp" else cq)
    try:
        rates = fx(curs)
    except Exception as e:  # noqa: BLE001
        errors.append(f"fx: {e}")
        rates = old.get("fx", {"EUR": {"rate": 1.0, "date": None}})
    data = {
        "updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "fx": rates,
        "companies": companies,
        "errors": errors,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(data, fh, separators=(",", ":"))
    print(f"Wrote {OUT}: {len(companies)} companies, {len(errors)} errors", file=sys.stderr)
    for e in errors:
        print("  " + e, file=sys.stderr)


if __name__ == "__main__":
    main()

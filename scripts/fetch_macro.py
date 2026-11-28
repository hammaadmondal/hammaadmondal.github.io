"""Build tools/macro/data.json for the macro dashboard.

Runs in GitHub Actions every weekday (see .github/workflows/macro-data.yml).
Also builds the "ie" block used by the Irish housing and Irish economy pages.
Standard library only. Public sources, no API keys:
  - ECB Data Portal API  https://data-api.ecb.europa.eu
  - FRED (St. Louis Fed) https://fred.stlouisfed.org/graph/fredgraph.csv
  - CSO PxStat API       https://ws.cso.ie/public/api.restful
If one series fails, the previous values for that series are kept and the
failure is recorded in data.json, so the page never goes blank.

Run locally:  python scripts/fetch_macro.py
"""
import csv
import datetime as dt
import io
import json
import os
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tools", "macro", "data.json")
START = "2010-01-01"
UA = {"User-Agent": "hammaadmondal.github.io macro dashboard (github actions)", "Accept": "text/csv"}

ECB = "https://data-api.ecb.europa.eu/service/data/{flow}/{key}?startPeriod={start}&format=csvdata"
FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id={id}&cosd={start}"

# id: (source, flow/series, key, label, unit, note)
SERIES = {
    "ecb_dfr":   ("ecb", "FM",  "D.U2.EUR.4F.KR.DFR.LEV", "ECB deposit facility rate", "%", "ECB, FM.D.U2.EUR.4F.KR.DFR.LEV"),
    "fed_upper": ("fred", "DFEDTARU", None, "Fed funds target, upper bound", "%", "Federal Reserve via FRED, DFEDTARU"),
    "ea_hicp":   ("ecb", "ICP", "M.U2.N.000000.4.ANR", "Euro area HICP inflation", "% y/y", "Eurostat/ECB, ICP.M.U2.N.000000.4.ANR"),
    "ea_core":   ("ecb", "ICP", "M.U2.N.XEF000.4.ANR", "Euro area core HICP", "% y/y", "Eurostat/ECB, ICP.M.U2.N.XEF000.4.ANR (excl. energy, food, alcohol, tobacco)"),
    "ie_hicp":   ("ecb", "ICP", "M.IE.N.000000.4.ANR", "Ireland HICP inflation", "% y/y", "Eurostat/ECB, ICP.M.IE.N.000000.4.ANR"),
    "us_cpi":    ("fred", "CPIAUCSL", None, "US CPI inflation", "% y/y", "BLS via FRED, CPIAUCSL (12-month change computed)"),
    "euribor3m": ("ecb", "FM",  "M.U2.EUR.RT.MM.EURIBOR3MD_.HSTA", "3-month Euribor", "%", "ECB, FM.M.U2.EUR.RT.MM.EURIBOR3MD_.HSTA (monthly average)"),
    "eurusd":    ("ecb", "EXR", "D.USD.EUR.SP00.A", "EUR/USD", "USD per EUR", "ECB reference rate, EXR.D.USD.EUR.SP00.A"),
    "ie_10y":    ("ecb", "IRS", "M.IE.L.L40.CI.0000.EUR.N.Z", "Ireland 10-year yield", "%", "ECB, IRS.M.IE.L.L40.CI.0000.EUR.N.Z (monthly average)"),
    "de_10y":    ("ecb", "IRS", "M.DE.L.L40.CI.0000.EUR.N.Z", "Germany 10-year yield", "%", "ECB, IRS.M.DE.L.L40.CI.0000.EUR.N.Z (monthly average)"),
    "us_10y":    ("fred", "DGS10", None, "US 10-year Treasury yield", "%", "US Treasury via FRED, DGS10"),
    "us_2y":     ("fred", "DGS2", None, "US 2-year Treasury yield", "%", "US Treasury via FRED, DGS2"),
}
# Yield curves: maturity in years -> series
EA_CURVE = {0.25: "SR_3M", 1: "SR_1Y", 2: "SR_2Y", 3: "SR_3Y", 5: "SR_5Y", 7: "SR_7Y", 10: "SR_10Y", 15: "SR_15Y", 20: "SR_20Y", 30: "SR_30Y"}
US_CURVE = {0.25: "DGS3MO", 0.5: "DGS6MO", 1: "DGS1", 2: "DGS2", 3: "DGS3", 5: "DGS5", 7: "DGS7", 10: "DGS10", 20: "DGS20", 30: "DGS30"}


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read().decode("utf-8")
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            print(f"  retry {i + 1} after {e}", file=sys.stderr)
            time.sleep(4 * (i + 1))


def norm_date(p):
    """'2026-10' -> '2026-10-01'; daily dates unchanged."""
    return p + "-01" if len(p) == 7 else p[:10]


def ecb_rows(flow, key, start=START):
    """Returns {series_key: [(date, value), ...]} (key may use + for several series)."""
    text = get(ECB.format(flow=flow, key=key, start=start))
    out = {}
    for row in csv.DictReader(io.StringIO(text)):
        v = row.get("OBS_VALUE", "")
        if v in ("", "NaN"):
            continue
        out.setdefault(row["KEY"], []).append((norm_date(row["TIME_PERIOD"]), float(v)))
    for k in out:
        out[k].sort()
    return out


def fred_rows(sid, start=START):
    text = get(FRED.format(id=sid, start=start))
    rows = list(csv.reader(io.StringIO(text)))
    obs = []
    for r in rows[1:]:
        if len(r) < 2 or r[1] in ("", "."):
            continue
        obs.append((r[0][:10], float(r[1])))
    return obs


def yoy(obs):
    """12-month % change for a monthly index."""
    idx = dict(obs)
    out = []
    for d, v in obs:
        y, m = int(d[:4]), d[5:7]
        prev = idx.get(f"{y - 1}-{m}-01")
        if prev:
            out.append((d, round((v / prev - 1) * 100, 2)))
    return out


def monthly(obs):
    """Last observation in each month (keeps charts light)."""
    by = {}
    for d, v in obs:
        by[d[:7]] = (d, v)
    return [by[k] for k in sorted(by)]


def year_ago(obs):
    if not obs:
        return None
    last = dt.date.fromisoformat(obs[-1][0])
    target = (last - dt.timedelta(days=365)).isoformat()
    prior = [o for o in obs if o[0] <= target]
    return prior[-1] if prior else None


def pack(obs, daily):
    hist = monthly(obs) if daily else obs
    return {"latest": obs[-1], "year_ago": year_ago(obs), "obs": [[d, round(v, 4)] for d, v in hist]}


def curve_from(series_by_tenor):
    """series_by_tenor: {tenor: [(date, val), ...]} -> latest curve and curve one year earlier."""
    dates = [obs[-1][0] for obs in series_by_tenor.values() if obs]
    if not dates:
        raise ValueError("no curve data")
    asof = min(dates)  # last date every tenor has
    target = (dt.date.fromisoformat(asof) - dt.timedelta(days=365)).isoformat()
    now, then, then_date = [], [], None
    for t in sorted(series_by_tenor):
        obs = series_by_tenor[t]
        a = [o for o in obs if o[0] <= asof]
        b = [o for o in obs if o[0] <= target]
        if a:
            now.append([t, round(a[-1][1], 3)])
        if b:
            then.append([t, round(b[-1][1], 3)])
            then_date = max(then_date or b[-1][0], b[-1][0])
    return {"date": asof, "year_ago_date": then_date, "now": now, "year_ago": then}


# ---------------------------------------------------------------- Ireland (CSO + ECB)
CSO = "https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/{code}/CSV/1.0/en"
_cso_cache = {}


def cso_rows(code):
    """Parse a PxStat CSV into dicts: stat, stat_label, period, dims [(code, label)], unit, value."""
    if code in _cso_cache:
        return _cso_cache[code]
    text = get(CSO.format(code=code)).lstrip("﻿")
    rd = csv.reader(io.StringIO(text))
    head = next(rd)
    n_dims = (len(head) - 6) // 2          # STATISTIC, label, TLIST, period label, [code, label]*n, UNIT, VALUE
    tkind = head[2]                          # e.g. TLIST(M1), TLIST(Q1), TLIST(A1)
    out = []
    for r in rd:
        if len(r) != len(head) or r[-1].strip() in ("", ".", ".."):
            continue
        dims = [(r[4 + 2 * i].strip(), r[5 + 2 * i].strip()) for i in range(n_dims)]
        out.append({"stat": r[0].strip(), "stat_label": r[1].strip(), "t": r[2].strip(), "dims": dims,
                    "unit": r[-2].strip(), "value": float(r[-1])})
    _cso_cache[code] = (tkind, out)
    return tkind, out


def cso_date(tkind, t):
    """CSO period code -> ISO date. Monthly 202605 -> 2026-05-01; quarterly 20263 -> 2026-07-01 (quarter start); annual -> mid-year."""
    if "M" in tkind:
        return f"{t[:4]}-{t[4:6]}-01"
    if "Q" in tkind:
        q = int(t[4])
        return f"{t[:4]}-{3 * q - 2:02d}-01"
    if "H" in tkind:
        return f"{t[:4]}-{'01' if t[4] == '1' else '07'}-01"
    return f"{t[:4]}-07-01"


def _match(want, dim):
    if want is None:
        return True
    w = want.lower()
    return dim[0].lower() == w or dim[1].lower() == w


def cso_series(code, stat=None, stat_pref=None, dims=()):
    """Select one series. stat = exact STATISTIC code; stat_pref = list of keyword tuples tried in order
    against the statistic label (all keywords must appear). dims = per-dimension code or label (None = any)."""
    tkind, rows = cso_rows(code)
    chosen = stat
    if chosen is None:
        labels = {}
        for r in rows:
            labels.setdefault(r["stat"], r["stat_label"])
        for kws in stat_pref or []:
            hits = [s for s, lab in labels.items() if all(k.lower() in lab.lower() for k in kws)]
            if hits:
                chosen = sorted(hits)[0]
                break
        if chosen is None:
            raise ValueError(f"{code}: no statistic matched {stat_pref}; available: {list(labels.values())}")
    obs, label, unit = {}, None, None
    for r in rows:
        if r["stat"] != chosen:
            continue
        if not all(_match(w, d) for w, d in zip(dims, r["dims"])):
            continue
        obs[cso_date(tkind, r["t"])] = r["value"]
        label, unit = r["stat_label"], r["unit"]
    if not obs:
        raise ValueError(f"{code}: no rows for {chosen} {dims}")
    freq = "M" if "M" in tkind else "Q" if "Q" in tkind else "H" if "H" in tkind else "A"
    return sorted(obs.items()), {"stat": chosen, "stat_label": label, "unit": unit, "freq": freq}


def pct_change(obs, lag):
    """% change over `lag` observations (12 for monthly y/y, 4 for quarterly y/y)."""
    out = []
    for i in range(lag, len(obs)):
        prev = obs[i - lag][1]
        if prev:
            out.append((obs[i][0], round((obs[i][1] / prev - 1) * 100, 2)))
    return out


def ecb_first(flow, keys, start=START):
    """Try several ECB keys in order; return (obs, key used)."""
    last = None
    for k in keys:
        try:
            rows = ecb_rows(flow, k, start)
            obs = next(iter(rows.values()), [])
            if obs:
                return obs, k
        except Exception as e:  # noqa: BLE001
            last = e
    raise ValueError(f"none of {keys} returned data ({last})")


def ie_pack(obs, meta, label, unit, source):
    return {"label": label, "unit": unit, "source": source, "freq": meta.get("freq", "M"),
            "latest": obs[-1], "obs": [[d, round(v, 4)] for d, v in obs]}


def build_ireland(old):
    """Returns (ie_block, errors). Every item is independent; on failure the previous value is kept."""
    ie, errs = {}, []

    def add(key, fn):
        print(f"ie.{key} ...", file=sys.stderr)
        try:
            ie[key] = fn()
        except Exception as e:  # noqa: BLE001
            print(f"  FAILED: {e}", file=sys.stderr)
            errs.append(f"ie.{key}: {e}")
            if key in old:
                ie[key] = old[key]

    # Housing -----------------------------------------------------------------
    for key, code, name in (("rppi_nat", "-", "National"), ("rppi_dub", "05", "Dublin"), ("rppi_exd", "03", "Outside Dublin")):
        def f(code=code, name=name):
            obs, meta = cso_series("HPM09", stat="HPM09C01", dims=(code,))
            return {"index": ie_pack(obs, meta, f"Residential property prices, {name}", "Index, 2015=100", "CSO, HPM09 (Residential Property Price Index)"),
                    "yoy": ie_pack(pct_change(obs, 12), meta, f"House price inflation, {name}", "% y/y", "CSO, HPM09; 12-month change calculated")}
        add(key, f)

    def mort(area, name):
        def f():
            keys = [f"M.{area}.B.A2C.A.R.A.2250.EUR.P", f"M.{area}.B.A2C.A.R.A.2250.EUR.N"]
            obs, k = ecb_first("MIR", keys)
            kind = "pure new loans" if k.endswith(".P") else "new business"
            return ie_pack(obs, {"freq": "M"}, f"New mortgage rate, {name}", "%", f"ECB MFI interest rate statistics, MIR.{k} (house purchase, {kind})")
        return f
    add("mort_ie", mort("IE", "Ireland"))
    add("mort_ea", mort("U2", "euro area"))

    add("rent_infl", lambda: ie_pack(ecb_first("ICP", ["M.IE.N.041000.4.ANR"])[0], {"freq": "M"},
                                     "Rent inflation (HICP actual rentals)", "% y/y", "Eurostat/ECB, ICP.M.IE.N.041000.4.ANR"))

    def completions():
        obs, meta = cso_series("NDQ01", stat="NDQ01", dims=("-",))
        roll = [(obs[i][0], sum(v for _, v in obs[i - 3:i + 1])) for i in range(3, len(obs))]
        return {"quarter": ie_pack(obs, meta, "New dwelling completions", "homes per quarter", "CSO, NDQ01 (New Dwelling Completions)"),
                "rolling": ie_pack(roll, meta, "Completions, last four quarters", "homes", "CSO, NDQ01; four-quarter sum calculated")}
    add("completions", completions)

    # Economy -----------------------------------------------------------------
    def unemp():
        obs, meta = cso_series("MUM01", stat="MUM01C02", dims=("316", "-"))
        return ie_pack(obs, meta, "Unemployment rate (seasonally adjusted, 15-74)", "%", "CSO, MUM01 (Monthly Unemployment)")
    add("unemp", unemp)

    def mfdd():
        obs, meta = cso_series("NAQ05", stat_pref=[("constant", "seasonally"), ("constant",), ("current",)], dims=("0155",))
        real = "constant" in (meta["stat_label"] or "").lower()
        sa = "seasonally" in (meta["stat_label"] or "").lower()
        out = {"yoy": ie_pack(pct_change(obs, 4), meta, "Modified final domestic demand, % change on a year earlier", "% y/y",
                              f"CSO, NAQ05 ({meta['stat_label']}); change calculated"),
               "basis": "real" if real else "nominal"}
        if sa:
            out["qoq"] = ie_pack(pct_change(obs, 1), meta, "Modified final domestic demand, % change on previous quarter", "% q/q",
                                 f"CSO, NAQ05 ({meta['stat_label']}); change calculated")
        return out
    add("mfdd", mfdd)

    def gni():
        g, meta = cso_series("NA002", stat="NA002C01", dims=("1",))
        s, _ = cso_series("NA002", stat="NA002C01", dims=("3",))
        return {"gni": ie_pack(g, meta, "GNI, constant prices", "EUR million", "CSO, NA002"),
                "gnis": ie_pack(s, meta, "Modified GNI (GNI*), constant prices", "EUR million", "CSO, NA002"),
                "gnis_growth": ie_pack(pct_change(s, 1), meta, "GNI* real growth", "% y/y", "CSO, NA002; change calculated")}
    add("gni", gni)

    def earnings():
        obs, meta = cso_series("EHQ03", stat="EHQ03C02", dims=("-", "-"))
        emp, _ = cso_series("EHQ03", stat="EHQ03C01", dims=("-", "-"))
        return {"level": ie_pack(obs, meta, "Average weekly earnings", "EUR", "CSO, EHQ03 (Earnings and Labour Costs)"),
                "yoy": ie_pack(pct_change(obs, 4), meta, "Average weekly earnings growth", "% y/y", "CSO, EHQ03; change calculated"),
                "emp_yoy": ie_pack(pct_change(emp, 4), meta, "Employee numbers growth", "% y/y", "CSO, EHQ03; change calculated")}
    add("earnings", earnings)

    return ie, errs


def main():
    try:
        with open(OUT, encoding="utf-8") as f:
            old = json.load(f)
    except Exception:  # noqa: BLE001
        old = {"series": {}, "curves": {}, "ie": {}}

    data = {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "series": {}, "curves": {}, "errors": []}

    for sid, (src, flow, key, label, unit, note) in SERIES.items():
        print(f"{sid} ...", file=sys.stderr)
        try:
            if src == "ecb":
                rows = ecb_rows(flow, key)
                obs = next(iter(rows.values()))
                daily = key.startswith("D.")
            else:
                obs = fred_rows(flow, START if flow != "CPIAUCSL" else "2009-01-01")
                daily = flow.startswith("DGS") or flow.startswith("DFED")
                if flow == "CPIAUCSL":
                    obs = yoy(obs)
                    daily = False
            if not obs:
                raise ValueError("empty series")
            data["series"][sid] = {"label": label, "unit": unit, "source": note, **pack(obs, daily)}
        except Exception as e:  # noqa: BLE001
            print(f"  FAILED: {e}", file=sys.stderr)
            data["errors"].append(f"{sid}: {e}")
            if sid in old.get("series", {}):
                data["series"][sid] = old["series"][sid]

    curve_start = (dt.date.today() - dt.timedelta(days=430)).isoformat()
    try:
        key = "B.U2.EUR.4F.G_N_A.SV_C_YM." + "+".join(EA_CURVE.values())
        rows = ecb_rows("YC", key, curve_start)
        by_tenor = {t: rows.get(f"YC.B.U2.EUR.4F.G_N_A.SV_C_YM.{code}", []) for t, code in EA_CURVE.items()}
        data["curves"]["ea"] = {"label": "Euro area AAA government yield curve (spot)", "source": "ECB, YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_*", **curve_from(by_tenor)}
    except Exception as e:  # noqa: BLE001
        print(f"curve ea FAILED: {e}", file=sys.stderr)
        data["errors"].append(f"curve ea: {e}")
        if "ea" in old.get("curves", {}):
            data["curves"]["ea"] = old["curves"]["ea"]
    try:
        by_tenor = {}
        for t, code in US_CURVE.items():
            by_tenor[t] = fred_rows(code, curve_start)
        data["curves"]["us"] = {"label": "US Treasury yield curve (constant maturity)", "source": "US Treasury via FRED, DGS3MO to DGS30", **curve_from(by_tenor)}
    except Exception as e:  # noqa: BLE001
        print(f"curve us FAILED: {e}", file=sys.stderr)
        data["errors"].append(f"curve us: {e}")
        if "us" in old.get("curves", {}):
            data["curves"]["us"] = old["curves"]["us"]

    ie, ie_errs = build_ireland(old.get("ie", {}))
    data["ie"] = ie
    data["errors"] += ie_errs

    if not data["series"]:
        sys.exit("No series fetched; leaving data.json unchanged.")
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"wrote {OUT}: {len(data['series'])} series, {len(data['curves'])} curves, {len(data['ie'])} Irish items, {len(data['errors'])} errors", file=sys.stderr)


if __name__ == "__main__":
    main()

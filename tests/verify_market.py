"""Check daily backtests against an independent calendar, Decimal lots and XIRR.

Run without arguments for offline CI. An optional local JSON file is read
in memory only; no market observations or backtests are written to disk.
"""
import argparse
import json
import subprocess
import sys
from bisect import bisect_right
from collections import Counter, defaultdict
from datetime import date, timedelta
from decimal import Decimal as D
from pathlib import Path

sys.dont_write_bytecode = True
from verify import ROOT, compare, reference, require

NODE = """
import {readFileSync} from 'node:fs'
import {backtest,parseMarket} from './src/market.ts'
const {market,plans,synthetic} = JSON.parse(readFileSync(0, 'utf8'))
parseMarket(market)
for (const plan of plans) {
  const {rows, ledger, investorAnnual, carried, pending, assumed, first, last} = backtest(market, plan)
  console.log(JSON.stringify({rows, ledger, investorAnnual, carried, pending, assumed, first, last}))
}
if (synthetic) {
  // Move the last known quote before Monday to Wednesday (five calendar days).
  delete market.fx['2024-05-30']
  let rejected = false
  try { backtest(market, plans[0]) } catch { rejected = true }
  if (!rejected) throw Error('Stale FX was accepted')
}
"""


def fixture():
    """Fictitious weekday calendar, unrelated to the real tickers' quotes."""
    start, end = date(2024, 1, 1), date(2025, 4, 30)
    days = [start + timedelta(days=i) for i in range((end - start).days + 1)]
    dates = [d.isoformat() for d in days if d.weekday() < 5]
    # Both the May contribution and the following Monday use Thursday's FX.
    fx = {d: str(1250 + D(i % 70) / 2) for i, d in enumerate(dates)
          if d not in ("2024-05-31", "2024-06-03")}
    instruments = {}
    for ticker, base in (("VOO", 210), ("QQQ", 120)):
        split = {"2024-07-01": "2"} if ticker == "VOO" else {}
        prices = {}
        for i, day in enumerate(dates):
            level = D(base) + D(i) / 10 - D(i % 13) / 5
            if split and day >= "2024-07-01":
                level /= 2
            prices[day] = str(level)
        # Distinct adjusted prices must not be used for cash purchases or DRIP.
        adjusted = {d: str(D(p) * D(".73") + 1) for d, p in prices.items()}
        instruments[ticker] = dict(prices=prices, adjusted=adjusted, splits=split, dividends=[])
    instruments["VOO"]["dividends"] = [
        # Same-day buyers have no entitlement.
        {"date": "2024-01-31", "perShare": "1.02", "payDate": None},
        # Rights cross a month-end contribution and a split before payment.
        {"date": "2024-06-26", "perShare": "1.45", "payDate": "2024-07-05"},
        {"date": "2024-12-31", "perShare": "0.65", "payDate": None},
    ]
    instruments["QQQ"]["dividends"] = [
        {"date": "2024-02-29", "perShare": "0.54", "payDate": None},
        {"date": "2024-05-31", "perShare": "0.60", "payDate": None},
        {"date": "2024-12-30", "perShare": "0.47", "payDate": "2025-01-03"},
        {"date": "2025-03-28", "perShare": "0.55", "payDate": "2025-04-02"},
    ]
    return dict(version=1, source="Synthetic verification", asOf=end.isoformat(),
                fx=fx, instruments=instruments)


def scenarios(local):
    default = dict(initial=10000000, monthly=500000, fixed=False,
                   weights={"VOO": 60, "QQQ": 40})
    if local:
        return [dict(default, start="2010-09", end="2026-10"),
                dict(default, start="2016-10", end="2026-10"),
                dict(default, start="2023-10", end="2025-10", weights={"SCHD": 100}),
                dict(default, start="2024-01", end="2025-01", fixed=True,
                     weights={"SCHD": 35, "QQQ": 65})]
    default.update(start="2024-01", end="2025-03")
    return [default, dict(default, initial=0), dict(default, fixed=True),
            dict(default, monthly=0, start="2024-02", end="2025-02")]


def independent_input(market, plan):
    """Build the daily cash flows without using any dates or FX from Node."""
    weights = plan["weights"]
    instruments = {s: market["instruments"][s] for s in weights}
    common = set.intersection(*(set(i["prices"]) for i in instruments.values()))
    days = sorted(d for d in common if plan["start"] <= d[:7] <= plan["end"])
    month_end = {day[:7]: day for day in days}
    start = month_end[plan["start"]]
    require(month_end[plan["end"]] == days[-1], "end month missing")
    fx_dates = sorted(market["fx"])
    first_buy = start if plan["initial"] else min(d for d in month_end.values() if d > start)
    dividends = defaultdict(list)
    outstanding = []
    assumed = pending = 0
    for ticker, asset in instruments.items():
        for event in asset["dividends"]:
            ex_date = event["date"]
            if first_buy < ex_date <= days[-1]:
                assumed += event["payDate"] is None
                if event["payDate"] and event["payDate"] > days[-1]:
                    pending += 1
                    outstanding.append(ex_date)
                    continue
                require(ex_date in common, "missing ex-date")
                dividends[ex_date].append(dict(id=ticker, perShare=event["perShare"],
                                                 payDate=event["payDate"] or ex_date))
    frames = []
    carried = {}
    for day in days:
        if day < start:
            continue
        fx = "1400"
        if not plan["fixed"]:
            index = bisect_right(fx_dates, day) - 1
            require(index >= 0, "missing FX history")
            source = fx_dates[index]
            age = (date.fromisoformat(day) - date.fromisoformat(source)).days
            require(0 <= age <= 4, f"FX unavailable on {day}")
            if age:
                carried[day] = source
            fx = market["fx"][source]
        deposit = 0
        if day == month_end[day[:7]]:
            deposit = plan["initial"] if day == start else plan["monthly"]
        prices = {s: a["prices"][day] for s, a in instruments.items()}
        splits = {s: a["splits"][day] for s, a in instruments.items() if day in a["splits"]}
        frames.append(dict(date=day, fx=fx, prices=prices, deposit=str(deposit),
                           splits=splits, dividends=dividends[day],
                           unpaidBeyondEnd=any(ex <= day for ex in outstanding)))
    metadata = dict(first=start, last=days[-1], carried=carried, assumed=assumed, pending=pending)
    return dict(frames=frames, weights=weights), metadata


def verify_path(label, market, plan, actual):
    data, metadata = independent_input(market, plan)
    for field, expected in metadata.items():
        require(actual[field] == expected, f"{label} {field} metadata")
    return verify_balances(label, data, actual, len(metadata["carried"]))


def verify_balances(label, data, actual, carried, *, daily=True):
    rows, ledger = actual["rows"], actual["ledger"]
    require(len(rows) == len(data["frames"]), f"{label} trading day count")
    expected = []
    peak = 0
    peak_unit = D(0)
    for n, (row, trades) in enumerate(reference(data)):
        for field in ("deduction", "incomeTax", "taxBase", "localTax", "capitalTax",
                      "takeHome", "netProfit", "totalTax"):
            row[field] = None
        for position in row["positions"].values():
            position["gain"] = position["value"] - position["cost"]
        if daily:
            # The UI ranks rounded display units; derive them from Decimal NAV.
            unit = D.from_float(float(row["unit"]))
            if unit >= peak_unit:
                peak, peak_unit = n, unit
            row.update(peak=peak, drop=unit / peak_unit - 1)
        compare(rows[n], row, f"{label} day {n}")
        expected.extend(trades)
    require(len(ledger) == len(expected), f"{label} transaction count")

    def key(trade):
        return trade["date"], trade["id"]

    for n, (trade, target) in enumerate(zip(sorted(ledger, key=key), sorted(expected, key=key))):
        del target["value"]
        compare(trade, target, f"{label} trade {n}", D("1e-30"))

    verify_xirr(label, data, actual["investorAnnual"], row)
    counts = Counter(t["kind"] for t in ledger)
    counts.update(days=len(rows), trades=len(ledger), carried=carried)
    return counts


def verify_xirr(label, data, annual, row):
    # For nonnegative deposits and one terminal payment the root is unique.
    # Reprice every cash flow at the reported XIRR using actual calendar days.
    require(annual is not None and annual > -1, f"{label} invalid XIRR")
    end = date.fromisoformat(row["date"])
    terminal = sum(D(f["deposit"]) * (1 + D(annual)) **
                   (D((end - date.fromisoformat(f["date"])).days) / 365)
                   for f in data["frames"] if D(f["deposit"]))
    require(abs(terminal - row["value"]) < D(".01"), f"{label} XIRR residual >= 0.01 KRW")


def verify_thirty_years():
    """Generate month-end transactions independently of both TS entry points."""
    begin, end = date(1995, 11, 1), date(2025, 12, 31)
    days = [begin + timedelta(days=i) for i in range((end - begin).days + 1)]
    sessions = [d.isoformat() for d in days if d.weekday() < 5]
    closes = {d[:7]: d for d in sessions}
    plan = dict(initial=10000000, monthly=500000, fixed=False,
                weights={"LONG": 100}, start="1995-12", end="2025-12")
    asset = dict(prices={}, adjusted={}, splits={}, dividends=[])
    market = dict(version=1, asOf=end.isoformat(), source="Synthetic 30 years",
                  sessions=sessions, fx={}, instruments={"LONG": asset})
    frames = []
    factor = D(1)
    for i, day in enumerate(sessions):
        close = day == closes[day[:7]]
        if close and day[5:7] == "06" and int(day[:4]) % 5 == 0:
            factor *= 2
            asset["splits"][day] = "2"
        price = str((D(100) + D(i % 83) / 10) / factor)
        asset["prices"][day] = price
        asset["adjusted"][day] = "1"
        market["fx"][day] = str(1000 + i % 371)
        if not close or day[:7] < plan["start"]:
            continue
        frame = dict(date=day, prices={"LONG": price}, fx=market["fx"][day],
                     deposit=str(plan["monthly"] if frames else plan["initial"]))
        if day in asset["splits"]:
            frame["splits"] = {"LONG": "2"}
        if frames and day[5:7] == "12":
            amount = str(D(2) / factor)
            asset["dividends"].append(dict(date=day, perShare=amount, payDate=day))
            frame["dividends"] = [dict(id="LONG", perShare=amount, payDate=day)]
        frames.append(frame)
    require(len(frames) == 361, "expected initial purchase and 360 deposits")
    data = dict(weights=plan["weights"], frames=frames, tax="excluded")
    script = """
import {readFileSync} from 'node:fs'
import {backtest, parseMarket} from './src/market.ts'
import {runLedger} from './src/engine.ts'
const {market, plan, data} = JSON.parse(readFileSync(0,'utf8'))
parseMarket(market)
let rejected = false
try { backtest(market, {...plan, start:'1995-11'}) }
catch (e) { rejected = e.message.includes('30년') }
if (!rejected) throw Error('361 months must be rejected')
const monthly = runLedger(data)
const daily = backtest(market, plan)
const ends = new Set(data.frames.map(f => f.date))
const rows = daily.rows.filter(r => ends.has(r.date))
for (const [i, row] of rows.entries()) {
  for (const key of Object.keys(monthly.rows[i])) {
    if (JSON.stringify(row[key]) !== JSON.stringify(monthly.rows[i][key]))
      throw Error(row.date + ' ' + key)
  }
}
if (rows.length !== 361 || JSON.stringify(monthly.ledger) !== JSON.stringify(daily.ledger))
  throw Error('Monthly ledger mismatch')
console.log(JSON.stringify({rows: monthly.rows, ledger: daily.ledger, investorAnnual: daily.investorAnnual,
  count: daily.rows.length}))
"""
    output = subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", script],
        cwd=ROOT, text=True, input=json.dumps(dict(market=market, plan=plan, data=data)))
    result = json.loads(output, parse_float=D)
    require(result["count"] == len(sessions) - sessions.index(frames[0]["date"]), "session count")
    counts = verify_balances("30 years", data, result, 0, daily=False)
    print(f"30 years: {result['count']} daily observations, 361 matching month-ends, "
          f"{counts['trades']} matching transactions and XIRR checked; 361 months rejected")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("local", nargs="?", type=Path)
    args = parser.parse_args()
    if not args.local:
        verify_thirty_years()
    market = json.loads(args.local.read_text(encoding="utf-8")) if args.local else fixture()
    plans = scenarios(bool(args.local))
    output = subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", NODE],
        cwd=ROOT, text=True, input=json.dumps(dict(market=market, plans=plans, synthetic=not args.local)))
    lines = output.splitlines()
    require(len(lines) == len(plans), "missing backtest")
    total = Counter()
    for i, (plan, line) in enumerate(zip(plans, lines)):
        total.update(verify_path(f"plan {i+1}", market, plan, json.loads(line, parse_float=D)))
    require(total["split"] and total["reinvest"], "missing split or dividend coverage")
    if not args.local:
        require(total["carried"] > 0, "missing FX carry test")
    print(f"{len(plans)} {'local' if args.local else 'synthetic'} backtests, "
          f"{total['days']} daily valuations, {total['trades']} trades "
          f"({total['split']} splits, {total['reinvest']} reinvestments), "
          f"{total['carried']} carried FX dates and all XIRRs checked")


if __name__ == "__main__":
    main()

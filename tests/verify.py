"""Independent reference for KR-US-2027.1. Verify amounts, not legal eligibility.

Run with python3 tests/verify.py. Node supplies raw inputs and results; Python
uses split-normalized purchase lots, fund units and Decimal at 64 digits.
The seeded paths are artificial and require no quote provider or network.
"""
import json
import subprocess
from calendar import monthrange
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal as D, getcontext
from pathlib import Path
from random import Random
from typing import NamedTuple

getcontext().prec = 64
ZERO = D(0)
ONE = D(1)
ROOT = Path(__file__).resolve().parents[1]
NODE = """
import {readFileSync} from 'node:fs'
import {simulate, initial} from './src/demo.ts'
import {runLedger} from './src/engine.ts'
const {paths,plans} = JSON.parse(readFileSync(0, 'utf8'))
for (const overrides of plans) {
  const plan = {...initial,...overrides}
  console.log(JSON.stringify({plan,...simulate(plan)}))
}
for (const input of paths) {
  const results = runLedger({ ...structuredClone(input), tax:'standard' })
  console.log(JSON.stringify({input,...results}))
}
"""


def generated_paths():
    rng = Random(240117)
    # A delayed payout straddles a split, a contribution and a year boundary.
    yield {
        "weights": {"VOO": 100},
        "frames": [
            {"date": "2024-12-27", "fx": "1000", "prices": {"VOO": "100"},
             "deposit": "10000000"},
            {"date": "2024-12-30", "fx": "1500", "prices": {"VOO": "90"},
             "deposit": "4500000", "dividends": [
                 {"id": "VOO", "perShare": "10", "payDate": "2025-01-02"}
             ]},
            {"date": "2024-12-31", "fx": "1250", "prices": {"VOO": "45"},
             "deposit": "0", "splits": {"VOO": "2"}},
            {"date": "2025-01-02", "fx": "1100", "prices": {"VOO": "55"},
             "deposit": "1100000"},
        ],
    }
    # Exactly KRW 20M, then a new calendar year, then an over-limit year.
    dates = ["2023-12-28", "2023-12-29", "2024-01-02", "2024-12-30", "2025-01-02"]
    frames = []
    for i, day in enumerate(dates):
        frame = {"date": day, "fx": "1000", "prices": {"VOO": "100"},
                 "deposit": "200000000" if not i else "0"}
        if 1 <= i <= 3:
            frame["dividends"] = [{"id": "VOO", "payDate": day,
                                   "perShare": ["10", "1", "10"][i-1]}]
        frames.append(frame)
    yield {"weights": {"VOO": 100}, "frames": frames}

    # Only VOO gains. QQQ's loss brings the combined gain exactly to the
    # deduction limit. A change of one won either way tests rounding.
    yield {"weights": {"VOO": 50, "QQQ": 50}, "frames": [
        {"date": f"2025-03-{i+3:02}", "fx": "1000",
         "prices": {"VOO": price, "QQQ": "100" if not i else "50"},
         "deposit": "10000000" if not i else "0"}
        for i, price in enumerate(["100", "199.99998", "200", "200.00002"])
    ]}

    # 30 calendar years of artificial month-ends. Supply no ticker history.
    frames = [{"date": "1995-12-31", "prices": {"TEST": "100"},
               "fx": "1100", "deposit": "10000000"}]
    for month in range(360):
        y, m = 1996 + month // 12, month % 12 + 1
        day = date(y, m, monthrange(y, m)[1]).isoformat()
        split_count = (y - 1995) // 5
        price = D(100) * D("1.02") ** (y - 1995) / 2**split_count
        frame = {"date": day, "fx": str(1100 + month), "deposit": "500000",
                 "prices": {"TEST": format(price, ".24f")}}
        if m == 1 and (y - 1995) % 5 == 0:
            frame["splits"] = {"TEST": "2"}
        if m == 12:
            frame["dividends"] = [{"id": "TEST", "payDate": day,
                                   "perShare": format(price * D(".05"), ".24f")}]
        frames.append(frame)
    yield {"weights": {"TEST": 100}, "frames": frames}

    for case in range(24):
        size = case % 5 + 1
        tickers = ["VOO", "QQQ", "SCHD", "AAPL", "MSFT"][:size]
        cuts = [0] + sorted(rng.sample(range(1, 100), size - 1)) + [100]
        weights = {s: cuts[j+1] - cuts[j] for j, s in enumerate(tickers)}
        days = [(date(2024, 12, 16) + timedelta(days=k)).isoformat()
                for k in range(30)]
        frames = []
        for i, day in enumerate(days):
            prices = {s: str(D(rng.randrange(1000, 50000))/100) for s in tickers}
            deposit = rng.randint(10000, 3000000) if i % 3 == 0 else 0
            frame = {
                "date": day, "prices": prices,
                "fx": str(D(rng.randrange(110000, 160000))/100),
                "deposit": str(0 if not i and case % 2 else deposit),
            }
            if i in (6, 12, 18):
                frame["splits"] = {rng.choice(tickers): rng.choice(["0.5", "2", "3"])}
            if i >= 4 and i % 3 == 0:
                frame["dividends"] = [
                    {"id": s, "perShare": str(D(rng.randrange(1, 101))/100),
                     "payDate": days[i + rng.choice([0, 1, 2])]}
                    for s in tickers
                ]
            frames.append(frame)
        yield {"weights": weights, "frames": frames}


class Lot(NamedTuple):
    units: D        # Quantity in pre-split units
    fixed: D        # Same purchase if USD/KRW had stayed at the initial rate
    usd: D
    won: D


def reference(data):
    weights, frames = data["weights"], data["frames"]
    first_fx = D(frames[0]["fx"])
    lots = {s: [] for s in weights}
    split = {s: ONE for s in weights}
    rights = defaultdict(list)
    untaxed = defaultdict(D)  # split-normalized units bought with gross distributions
    annual = defaultdict(D)
    principal = gross = usd_paid = fund_units = ZERO
    for frame in frames:
        day, fx, deposit = frame["date"], D(frame["fx"]), D(frame["deposit"])
        trades = []

        def qty(s):
            return split[s] * sum(l.units for l in lots[s])

        def fixed_qty(s):
            return split[s] * sum(l.fixed for l in lots[s])

        def position(s):
            return dict(shares=qty(s), cost=sum(l.won for l in lots[s]),
                        usdCost=sum(l.usd for l in lots[s]),
                        value=qty(s) * D(frame["prices"][s]) * fx)

        def record(s, kind, previous_qty, dollars=ZERO, **detail):
            trades.append(dict(id=s, kind=kind, date=day, fx=fx, price=D(frame["prices"][s]),
                               amount=dollars * fx, amountUsd=dollars, change=qty(s) - previous_qty,
                               **position(s), **detail))

        def buy(s, dollars, fixed_dollars, kind, **detail):
            before = qty(s)
            normalized_price = D(frame["prices"][s]) * split[s]
            lots[s].append(Lot(dollars / normalized_price, fixed_dollars / normalized_price,
                               dollars, dollars * fx))
            record(s, kind, before, dollars, **detail)

        for s, factor in frame.get("splits", {}).items():
            before = qty(s)
            split[s] *= D(factor)
            if before:
                record(s, "split", before, ratio=D(factor))
        for event in frame.get("dividends", []):
            s = event["id"]
            amount = D(event["perShare"])
            rights[event["payDate"]].append((day, s, amount, qty(s), fixed_qty(s), untaxed[s] * split[s]))
        for ex_date, s, amount, shares, fixed_shares, full_shares in rights.pop(day, []):
            payout, fixed_payout = shares * amount, fixed_shares * amount
            if payout:
                untaxed[s] += full_shares * amount / (split[s] * D(frame["prices"][s]))
                gross += payout * fx
                annual[day[:4]] += payout * fx
                buy(s, payout * D(".85"), fixed_payout * D(".85"), "reinvest",
                    exDate=ex_date, perShare=amount, eligible=shares,
                    grossUsd=payout, withheldUsd=payout * D(".15"))

        # Issue fund units at today's NAV, before contributions change holdings.
        prior = sum(position(s)["value"] for s in weights)
        nav = prior / fund_units if fund_units else ONE
        fund_units += deposit / nav
        if deposit:
            principal += deposit
            usd_paid += deposit / fx
            for s, percentage in weights.items():
                cash = deposit * percentage / 100
                untaxed[s] += cash / (fx * split[s] * D(frame["prices"][s]))
                buy(s, cash / fx, cash / first_fx, "buy")

        positions = {s: position(s) for s in weights}
        value = sum(p["value"] for p in positions.values())
        fixed = sum(fixed_qty(s) * D(frame["prices"][s]) * first_fx for s in weights)
        cost = sum(p["cost"] for p in positions.values())
        usd_cost = sum(p["usdCost"] for p in positions.values())
        gain = sum(p["value"] - p["cost"] for p in positions.values())
        taxable = max(ZERO, gain - 2500000)
        tax = taxable * D(".22")
        limit = next((y for y, amount in annual.items() if amount > 20000000), None)
        pre_tax = sum(untaxed[s] * split[s] * D(frame["prices"][s]) * fx for s in weights)
        unpaid = frame.get("unpaidBeyondEnd", False) or any(event[3] for events in rights.values() for event in events)
        yield dict(grossValue=pre_tax, unpaid=unpaid, date=day, paid=principal, usdPaid=usd_paid, grossDiv=gross,
                   annualGross=annual[day[:4]], limitYear=limit, fixedValue=fixed,
                   deduction=max(ZERO, gain - taxable),
                   incomeTax=taxable * D(".20"), localTax=taxable * D(".02"),
                   withheld=gross * D(".15"), netDiv=cost - principal, usdDiv=usd_cost - usd_paid,
                   cost=cost, usdCost=usd_cost, usd=value / fx, value=value, fx=fx,
                   fxEffect=value - fixed, gain=gain, taxBase=taxable, capitalTax=tax,
                   takeHome=None if limit or unpaid else value - tax, unit=nav,
                   totalTax=None if limit or unpaid else gross * D(".15") + tax,
                   netProfit=None if limit or unpaid else value - tax - principal,
                   profit=value - principal, usdProfit=value / fx - usd_paid,
                   positions=positions), trades


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def compare(actual, expected, where, tolerance=D("5e-15")):
    if isinstance(expected, dict):
        for key, target in expected.items():
            require(key in actual, f"{where} missing {key}")
            compare(actual[key], target, f"{where}.{key}", tolerance)
    elif isinstance(expected, str) or expected is None:
        require(actual == expected, f"{where}: expected {expected}, got {actual}")
    else:
        require(actual is not None and abs(D(actual) - expected) <= tolerance * max(1, abs(expected)),
                f"{where}: expected {expected}, got {actual}")


# Example dividends a year, typed here on their own.
YIELDS = dict(VOO=".016", QQQ=".007", SCHD=".035", AAPL=".005", MSFT=".009",
              NVDA=".001", SPY=".015", SMH=".006")


def verify_fill(plan, frames, where):
    # Rebuild generated months at 7% a year, walking forward from the first. The recorded part starts 120 months from the end.
    if not plan["future"]:
        for symbol in (h["id"] for h in plan["holdings"]):
            for years in (1, 3, 5, 10):
                if 12 * years < len(frames):
                    first = D(frames[-1 - 12 * years]["prices"][symbol])
                    compare(D(frames[-1]["prices"][symbol]), first * D("1.07") ** years,
                            f"{where} {symbol} {years}-year average", D("1e-14"))
    seam = len(frames) - 121
    if plan["future"] or seam <= 0:
        return 0
    for symbol in (h["id"] for h in plan["holdings"]):
        path = [D(f["prices"][symbol]) for f in frames]
        monthly = (D("1.07").ln() / 12).exp()
        price = path[seam] / monthly**seam
        for n in range(seam):
            compare(path[n], price, f"{where} generated {symbol} #{n}", D("1e-20"))
            price *= monthly
            if n:
                paid = [D(e["perShare"]) for e in frames[n]["dividends"] if e["id"] == symbol]
                require(len(paid) == 1, f"{where} generated dividend #{n}")
                compare(paid[0], path[n] * D(YIELDS[symbol]) / 12,
                        f"{where} generated dividend {symbol} #{n}", D("1e-20"))
    require(len({f["fx"] for f in frames[:seam + 1]}) == 1, f"{where} generated FX")
    return seam


def verify_demo(plan, data, rows, annual, where):
    detail = plan.get("detail") if plan["future"] else None
    years = detail["years"] if detail else plan["years"]
    require(len(rows) == 12 * years + 1, f"{where} monthly length")
    weights = {h["id"]: h["weight"] for h in plan["holdings"]}
    require(data["weights"] == weights, f"{where} allocation")
    start, monthly = (D(plan[k]) * 10000 for k in ("initial", "monthly"))
    # Check the reported annualized IRR by compounding each deposit on its own.
    require(annual is not None and annual > -1, f"{where} investor IRR")
    end = len(rows) - 1
    implied = sum(D(frame["deposit"]) * (1 + D(annual)) ** (D(end - n) / 12)
                  for n, frame in enumerate(data["frames"]))
    require(abs(implied - rows[-1]["value"]) < D(".01"), f"{where} investor IRR mismatch")
    verify_fill(plan, data["frames"], where)
    if detail:
        # Closed form from user inputs alone. Each KRW deposit compounds at
        # a different per-symbol rate, including net dividends and common FX.
        fx_step = (D(detail["endFx"]) / D(detail["startFx"])) ** (ONE / end)
        growth = {}
        for symbol, rates in detail["rates"].items():
            price = (ONE + D(rates["price"]) / 100) ** (ONE / 12)
            reinvest = ONE + D(rates["dividend"]) * D(".85") / 1200
            growth[symbol] = price * reinvest * fx_step
        for n, (frame, row) in enumerate(zip(data["frames"], rows)):
            require(D(frame["deposit"]) == (monthly if n else start), f"{where} deposit #{n}")
            compare(row["fx"], D(detail["startFx"]) * fx_step**n, f"{where} FX #{n}")
            for symbol, factor in growth.items():
                series = n if factor == 1 else (factor**n - 1) / (factor - 1)
                amount = D(weights[symbol]) / 100 * (start * factor**n + monthly * series)
                compare(row["positions"][symbol]["value"], amount, f"{where} {symbol} #{n}")
        return
    q = (1 + D(str(plan["rate"])) / 100) ** (ONE / 12)
    # Example dividends, net of the 15% US tax, buy more of the same fund.
    grow = {s: q * (1 + D(YIELDS[s]) * D(".85") / 12) for s in weights}
    for n, (frame, row) in enumerate(zip(data["frames"], rows)):
        require(D(frame["deposit"]) == (monthly if n else start), f"{where} deposit #{n}")
        if plan["fixed"] or plan["future"]:
            require(D(frame["fx"]) == 1400, f"{where} fixed FX #{n}")
        if plan["future"]:
            # Independent closed form for monthly, end-of-period contributions.
            amount = ZERO
            for symbol, factor in grow.items():
                series = n if factor == 1 else (factor**n - 1) / (factor - 1)
                part = D(weights[symbol]) / 100 * (start*factor**n + monthly*series)
                compare(row["positions"][symbol]["value"], part, f"{where} {symbol} #{n}")
                amount += part
            compare(row["value"], amount, f"{where} annuity #{n}")
            if len(grow) == 1:
                periods = n if start else max(0, n-1)
                compare(row["unit"], grow[symbol]**periods, f"{where} growth #{n}", D("1e-10"))


def main():
    plans = [{}, {"fixed": True}, {"initial": 0, "years": 3},
             {"monthly": 0, "years": 5, "holdings": [{"id": "SCHD", "weight": 100}]}]
    plans += [{"tax": "excluded", "years": 1},
              {"initial": 100000, "monthly": 100000, "years": 3},
              {"initial": 0, "future": True, "rate": -5, "years": 3},
              {"holdings": [{"id": s, "weight": 20}
                            for s in ("SPY", "AAPL", "MSFT", "NVDA", "SMH")]}]
    plans += [dict(future=True, years=y, rate=r)
              for r in (-50, -20, 0, 5, 10, 50) for y in (1, 10)]
    # Longer pasts extend the recorded decade backwards at 7% a year.
    plans += [{"years": 40}, {"years": 11, "fixed": True},
              {"years": 35, "initial": 0, "holdings": [{"id": "SCHD", "weight": 100}]},
              {"years": 40, "holdings": [{"id": s, "weight": 20}
                                         for s in ("SPY", "AAPL", "MSFT", "NVDA", "SMH")]},
              {"years": 40, "future": True, "rate": 7}]
    # The largest permitted monthly plan exposes binary IRR precision loss.
    plans += [dict(future=True, years=10, rate=r, initial=100000, monthly=100000)
              for r in (50, -50, 0.000001)]
    for years, first, last, initial, monthly, price, dividend, other, other_div in [
        (30, 1400, 1400, 1000, 50, 0, 0, 0, 0),
        (1, 1000, 1440, 1000, 0, 0, 0, 0, 0),
        (3, 1250, 1250, 0, 10, 0, 12, 0, 3),
        (12, 1250, 1500, 1000, 50, 4.5, 2, -3, 1.25),
        (7, 1500.65, 1234.56, 500, 0, -50, 0, -12.25, 4),
        (30, 1000, 1375, 100, 12, 7, 0.7, -5, 2.2),
        (40, 1300, 1700, 0, 75, 6.5, 1.4, 9, 0.5),
    ]:
        plans.append(dict(future=True, rate=37, detail=dict(
            basis="price", years=years, startFx=first, endFx=last,
            rates=dict(VOO=dict(price=price, dividend=dividend),
                       QQQ=dict(price=other, dividend=other_div))),
            initial=initial, monthly=monthly))
    paths = list(generated_paths())
    output = subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", NODE],
        cwd=ROOT, input=json.dumps(dict(plans=plans, paths=paths)), text=True)
    lines = output.splitlines()
    require(len(lines) == len(plans) + len(paths), "missing simulation")
    observations = transactions = 0
    for i, line in enumerate(lines):
        result = json.loads(line, parse_float=D)
        data, rows, ledger = (result[k] for k in ("input", "rows", "ledger"))
        label = f"case {i+1}"
        require(len(rows) == len(data["frames"]), f"{label} row count")
        if "plan" in result:
            verify_demo(result["plan"], data, rows, result["investorAnnual"], label)
        expected = []
        for n, (target, trades) in enumerate(reference(data)):
            if "plan" in result:
                if result["plan"]["tax"] == "excluded":
                    for field in ("takeHome", "deduction", "taxBase", "incomeTax", "localTax",
                                  "capitalTax", "totalTax", "netProfit"):
                        target[field] = None
                peak = max(range(n+1), key=lambda k: (rows[k]["unit"], k))
                target.update(month=n, peak=peak, drop=D(rows[n]["unit"]) / D(rows[peak]["unit"]) - 1)
            for pos in target["positions"].values():
                pos["gain"] = pos["value"] - pos["cost"]
            compare(rows[n], target, f"{label} row {n}")
            expected.extend(trades)
        require(len(ledger) == len(expected),
                f"{label} transactions: expected {len(expected)}, got {len(ledger)}")
        # Different symbols may trade in any order on the same day.
        def key(entry):
            return entry["date"], entry["id"]
        for n, (trade, target) in enumerate(zip(sorted(ledger, key=key), sorted(expected, key=key))):
            del target["value"]
            compare(trade, target, f"{label} trade {n}", D("1e-30"))
        observations += len(rows)
        transactions += len(ledger)
    print(f"{len(plans)} demo plans + {len(paths)} independent paths, "
          f"{observations} valuations and {transactions} transactions checked")


if __name__ == "__main__":
    main()

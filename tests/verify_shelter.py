"""Independent reference for KR-ACCOUNT-2027.1.

Node supplies plans and results. Python rebuilds each fund from the plan with
closed-form monthly growth and one running number of units at 60 digits, then
applies the account rules on its own. No provider data is used.
"""
import json
import subprocess
from decimal import Decimal as D, getcontext
from pathlib import Path
from random import Random

getcontext().prec = 60
ROOT = Path(__file__).resolve().parents[1]
NODE = """
import {readFileSync} from 'node:fs'
import {simulate, starter} from './src/demo.ts'
for (const p of JSON.parse(readFileSync(0,'utf8'))) {
  const plan = {...starter, ...p}
  console.log(JSON.stringify({plan, rows: simulate(plan).rows.map((r) => [
    r.paid, r.value, r.takeHome, r.withheld, r.fundGain, r.fundTax,
    r.shelter && [r.shelter.tax, r.shelter.base, r.shelter.free,
                  r.shelter.early, r.shelter.over]])}))
}
"""
FUNDS = ["A133690", "A360750", "A458730"]
YEAR = {"pension": 1800, "isa": 2000, "isaPlus": 2000}


def plans():
    rng = Random(20261230)
    for case in range(160):
        account = [None, "isa", "isaPlus", "pension"][case % 4]
        years = rng.randint(1, 40 if account in (None, "pension") else 20)
        top = YEAR.get(account, 3000)
        first = rng.randint(0, top)
        cap = (top - first) // 12
        if account in ("isa", "isaPlus"):
            cap = min(cap, (10000 - first) // (12 * years))
        monthly = rng.randint(0, cap)
        if first + monthly == 0:
            first = 1
        chosen = rng.sample(FUNDS, rng.randint(1, 3))
        cuts = sorted(rng.sample(range(1, 100), len(chosen) - 1))
        edges = [0, *cuts, 100]
        plan = {
            "initial": first, "monthly": monthly, "years": years, "future": True,
            "holdings": [{"id": s, "weight": edges[i + 1] - edges[i]}
                         for i, s in enumerate(chosen)],
            "detail": {
                "basis": "price", "years": years,
                "startFx": rng.randint(900, 1600), "endFx": rng.randint(900, 1600),
                "rates": {s: {"price": rng.randint(-1000, 1500) / 100,
                              "dividend": rng.randint(0, 400) / 100}
                          for s in chosen},
            },
        }
        if account:
            plan["account"] = account
        yield plan


def expected(p):
    account = p.get("account")
    d = p["detail"]
    months = 12 * d["years"]
    step = (D(d["endFx"]) / D(d["startFx"])) ** (D(1) / months)
    drag = D("0") if account else D("0.154")
    held = []
    for h in p["holdings"]:
        r = d["rates"][h["id"]]
        # Won value of one unit bought at the start.
        grow = (1 + D(str(r["price"])) / 100) ** (D(1) / 12) * step
        held.append(dict(w=D(h["weight"]) / 100, grow=grow,
                         pay=D(str(r["dividend"])) / 1200, value=D(0), cost=D(0)))
    paid = withheld = D(0)
    credits = []
    for m in range(months + 1):
        put = D(10000 * (p["monthly"] if m else p["initial"]))
        for f in held:
            f["value"] *= f["grow"]
            gross = f["value"] * f["pay"] if m else D(0)
            withheld += gross * drag
            net = gross * (1 - drag)
            f["value"] += net + put * f["w"]
            f["cost"] += net + put * f["w"]
        paid += put
        if m == 0 or (m % 12 == 1 and m > 1):
            credits.append(D(0))
        credits[-1] += put
        value = sum(f["value"] for f in held)
        gain = sum(max(D(0), f["value"] - f["cost"]) for f in held)
        out = [paid, value, None, withheld, gain, None, None]
        if account is None:
            out[5] = gain * D("0.154")
            out[2] = value - out[5]
        elif account == "pension":
            free = min(value, sum(max(D(0), c - 6_000_000) for c in credits))
            each, left, tax, over = value / 20, free, D(0), False
            for age in range(55, 75):
                taxed = each - min(left, each)
                left -= each - taxed
                high = taxed > 15_000_000
                over = over or high
                rate = D("0.165") if high else D("0.055") if age < 70 else D("0.044")
                tax += taxed * rate
            out[2], out[6] = value - tax, [tax, value - free, free, False, over]
        else:
            profit = max(D(0), value - paid)
            early = m < 36
            allowed = D(0) if early else D(2_000_000 if account == "isa" else 4_000_000)
            free = min(profit, allowed)
            tax = (profit - free) * D("0.154" if early else "0.099")
            out[2], out[6] = value - tax, [tax, profit - free, free, early, False]
        yield out


def close(a, b, where):
    if b is None or isinstance(b, bool) or a is None:
        assert a == b, (where, a, b)
        return
    limit = max(D("0.01"), abs(b) * D("1e-11"))
    assert abs(D(repr(a)) - b) <= limit, (where, a, b)


source = json.dumps(list(plans()))
result = subprocess.run(
    ["node", "--experimental-strip-types", "--input-type=module", "-e", NODE],
    input=source, capture_output=True, text=True, cwd=ROOT, check=True)
lines = result.stdout.splitlines()
assert len(lines) == 160
checked = 0
for line in lines:
    data = json.loads(line)
    wanted = list(expected(data["plan"]))
    assert len(wanted) == len(data["rows"])
    for month, (got, want) in enumerate(zip(data["rows"], wanted)):
        # More than 20 million won of distributions a year stops the estimate.
        if data["plan"].get("account") is None and got[2] is None:
            want[2] = None
        for k, (a, b) in enumerate(zip(got, want)):
            if isinstance(b, list):
                for x, y in zip(a, b):
                    close(x, y, (month, k))
            else:
                close(a, b, (month, k))
        checked += 1
print(f"{len(lines)} plans with Korean funds in 4 accounts, {checked} months checked")

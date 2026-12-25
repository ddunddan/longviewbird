"""Independent 50-digit check of the financial freedom date.

Savings use closed-form annuities per deposit year, and spending is followed in
fund units with an average purchase price instead of the app's running balance.
"""
import json
import subprocess
from collections import Counter
from decimal import ROUND_HALF_UP, Decimal as D, getcontext
from multiprocessing import Pool
from pathlib import Path
from random import Random

getcontext().prec = 50
ROOT = Path(__file__).resolve().parents[1]
NODE = """
import {readFileSync} from 'node:fs'
import {runFire, monthlyFor} from './src/fire.ts'
for (const p of JSON.parse(readFileSync(0, 'utf8'))) {
  const r = runFire(p)
  const month = r.months === null ? 120 : Math.floor(r.months / 2)
  console.log(JSON.stringify({...r, targets: undefined, need: monthlyFor(p, month)}))
}
"""
MAN = 10000
EXEMPT = D(2500000)
TAX = D('.22')


def won(x):
    return int(D(x).quantize(D(1), ROUND_HALF_UP))


def plans():
    rnd = Random(20261223)
    base = dict(age=30, initial=3000, monthly=150, raise_=3, growth=5, spend=250,
                income=80, incomeAge=65, rate=4, after=4)
    fixed = [
        {}, {'raise_': 0, 'growth': 0, 'after': 0}, {'income': 0},
        {'age': 60, 'initial': 50000}, {'income': 400, 'age': 66},
        {'monthly': 0, 'initial': 10}, {'growth': -5}, {'after': -5},
        {'rate': 10, 'after': 0}, {'rate': 2, 'after': 8},
    ]
    out = [{**base, **f} for f in fixed]
    while len(out) < 400:
        out.append(dict(
            age=rnd.randint(0, 80), initial=rnd.choice([0, rnd.randint(1, 80000)]),
            monthly=rnd.randint(1, 600), raise_=rnd.choice([0, rnd.randint(0, 800) / 100]),
            growth=rnd.randint(-300, 1200) / 100, spend=rnd.randint(50, 900),
            income=rnd.choice([0, rnd.randint(1, 300)]), incomeAge=rnd.randint(50, 75),
            rate=rnd.randint(20, 80) / 10, after=rnd.randint(-300, 900) / 100))
    return out


def root(rate):
    return (1 + D(str(rate)) / 100) ** (D(1) / 12)


def saved(p, month, monthly=None):
    """Assets and principal after `month` month-end deposits, in closed form."""
    f = root(p['growth'])
    monthly = p['monthly'] if monthly is None else monthly
    value = p['initial'] * MAN * f ** month
    cost = D(p['initial'] * MAN)
    for year in range((month + 11) // 12):
        n = min(12, month - 12 * year)
        each = MAN * monthly * (1 + D(str(p['raise_'])) / 100) ** year
        series = D(n) if f == 1 else (f ** n - 1) / (f - 1)
        value += each * series * f ** (month - 12 * year - n)
        cost += each * n
    return value, cost


def gross(net, share):
    """Solve sale - tax(sale) = net by trying both sides of the exemption."""
    taxed = (net - TAX * EXEMPT) / (1 - TAX * share)
    return taxed if taxed * share > EXEMPT else net


def target(p, month, value, cost):
    share = max(D(0), (value - cost) / value) if value > 0 else D(0)
    spend, income = D(12 * MAN * p['spend']), D(12 * MAN * p['income'])
    rate = D(str(p['rate'])) / 100
    alone = gross(spend, share)
    helped = gross(max(D(0), spend - income), share)
    months = max(0, 12 * (p['incomeAge'] - p['age']) - month)
    return won(min(alone / rate, helped / rate + (alone - helped) / 12 * months))


def arrives(p, month, monthly=None):
    value, cost = saved(p, month, monthly)
    return value >= target(p, month, value, cost) - D('.5')


def first(p, monthly=None, end=None):
    end = 12 * (100 - p['age']) if end is None else end
    return next((m for m in range(end + 1) if arrives(p, m, monthly)), None)


def lasting(p, start, value, cost):
    """Hold 1 won units, so the unit price is the growth since the date."""
    g = root(p['after'])
    units, average = value, cost / value if value else D(0)
    profit = D(0)
    for k in range(12 * (100 - p['age']) - start):
        price = g ** k
        month = start + k
        other = p['income'] if p['age'] * 12 + month >= p['incomeAge'] * 12 else 0
        need = D(MAN * max(0, p['spend'] - other))
        if units * price < need - D('.5'):
            return month, None
        sold = min(units, need / price)
        profit += sold * (price - average)
        units -= sold
        if k % 12 == 11:
            price = g ** (k + 1)
            tax = max(D(0), profit - EXEMPT) * TAX
            profit = D(0)
            if tax > units * price:
                return month + 1, None
            units -= tax / price
            profit += tax / price * (price - average)
    return None, units * g ** (12 * (100 - p['age']) - start)


def check(p, r):
    """Compare one plan and say how it ends."""
    months = first(p)
    assert r['months'] == months, (p, r['months'], months)
    at = 12 * (100 - p['age']) if months is None else months
    value, cost = saved(p, at)
    near = lambda a, b: abs(D(str(a)) - D(b)) <= D('.01') + abs(D(b)) * D('1e-11')
    assert near(r['value'], value) and near(r['paid'], cost), p
    assert abs(r['target'] - target(p, at, value, cost)) <= 1, p
    for m in range(0, at + 1, 12):
        assert near(r['path'][m], saved(p, m)[0]), (p, m)
    goal = 120 if months is None else months // 2
    if r['need'] is None:
        assert first(p, 10000, goal) is None, p
    else:
        assert first(p, r['need'], goal) is not None, p
        # The app rejects a plan without any money in it.
        least = 0 if p['initial'] else 1
        assert r['need'] == least or first(p, r['need'] - 1, goal) is None, p
    if months is None:
        return 'missed'
    stop, left = lasting(p, months, value, cost)
    assert r['emptyAt'] == stop, (p, r['emptyAt'], stop)
    if stop is not None:
        return 'empty'
    assert near(r['path'][-1], left), (p, r['path'][-1], left)
    return 'kept'


def main():
    cases = plans()
    run = subprocess.run(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', NODE],
        input=json.dumps([{('raise' if k == 'raise_' else k): v for k, v in p.items()}
                          for p in cases]),
        capture_output=True, text=True, cwd=ROOT, check=True)
    results = [json.loads(line) for line in run.stdout.splitlines()]
    assert len(results) == len(cases)
    with Pool(4) as pool:
        ends = Counter(pool.starmap(check, zip(cases, results), chunksize=5))
    assert all(ends[k] for k in ('missed', 'empty', 'kept'))
    print(f"OK · {len(cases)} freedom plans ({ends['missed']} never arrive, "
          f"{ends['empty']} run out, {ends['kept']} last to 100) "
          'and their smallest deposits')


if __name__ == '__main__':
    main()

"""Independent 50-digit check of the month a savings goal is reached.

Each month's balance comes from closed-form annuities per deposit year instead
of the app's running balance, and the tax is solved from the balance itself.
"""
import json
import subprocess
from collections import Counter
from decimal import Decimal as D, getcontext
from multiprocessing import Pool
from pathlib import Path
from random import Random

getcontext().prec = 50
ROOT = Path(__file__).resolve().parents[1]
NODE = """
import {readFileSync} from 'node:fs'
import {runGoal, deadlines, more, goalCases} from './src/goal.ts'
for (const p of JSON.parse(readFileSync(0, 'utf8')))
  console.log(JSON.stringify({...runGoal(p), dates: deadlines(p), extra: more(p), cases: goalCases(p)}))
"""
MAN = 10000


def plans():
    rnd = Random(20261227)
    base = dict(goal=10000, age=30, value=1000, monthly=100, raise_=0, growth=5)
    fixed = [{}, {'value': 0}, {'monthly': 0}, {'monthly': 0, 'growth': 0},
             {'growth': 0}, {'growth': -10}, {'value': 10000}, {'value': 20000},
             {'goal': 1000000}, {'age': 80, 'monthly': 10}, {'raise_': 5},
             {'goal': 100, 'value': 0, 'monthly': 1}]
    out = [{**base, **f} for f in fixed]
    while len(out) < 400:
        out.append(dict(
            goal=rnd.choice([5000, 10000, 30000, 50000, 100000, rnd.randint(100, 300000)]),
            age=rnd.randint(0, 80), value=rnd.choice([0, rnd.randint(1, 30000)]),
            monthly=rnd.randint(1, 500), raise_=rnd.choice([0, rnd.randint(0, 1000) / 100]),
            growth=rnd.randint(-500, 1500) / 100))
    return out


class Plan:
    """Balance and deposits after any month, without the months before it."""

    def __init__(self, p, monthly=None, growth=None):
        self.p = p
        self.monthly = p['monthly'] if monthly is None else monthly
        self.rate = 1 + D(str(p['growth'] if growth is None else growth)) / 100
        self.f = self.rate ** (D(1) / 12)
        self.up = 1 + D(str(p['raise_'])) / 100
        self.end = 12 * (100 - p['age'])
        # One year of 1 won deposits, valued at the end of that year.
        self.year = self.series(12)
        self.powers = [D(1)]
        for _ in range(12):
            self.powers.append(self.powers[-1] * self.f)

    def series(self, n):
        return D(n) if self.f == 1 else (self.f ** n - 1) / (self.f - 1)

    def at(self, month):
        years, rest = divmod(month, 12)
        # Deposits rise by `up` a year while older years grow by `rate`.
        r, u = self.rate, self.up
        full = D(years) * r ** max(0, years - 1) if r == u else (r ** years - u ** years) / (r - u)
        value = self.p['value'] * r ** years + self.monthly * self.year * full
        value = value * self.powers[rest] + self.monthly * u ** years * self.series(rest)
        months = 12 * (D(years) if u == 1 else (u ** years - 1) / (u - 1)) + rest * u ** years
        return MAN * value, MAN * (self.p['value'] + self.monthly * months)

    def first(self, won, net=False, end=None):
        for m in range((self.end if end is None else end) + 1):
            value, paid = self.at(m)
            if net:
                # Selling it all leaves `won` only above this balance.
                floor = won if won - paid <= 2500000 else (won - D('.22') * (paid + 2500000)) / D('.78')
                if value >= floor - D('.5'):
                    return m
            elif value >= won - D('.5'):
                return m
        return None


def near(a, b):
    return abs(D(str(a)) - b) <= D('.01') + abs(b) * D('1e-11')


def check(p, r):
    plan = Plan(p)
    won = MAN * p['goal']
    months = plan.first(won)
    assert r['months'] == months, (p, r['months'], months)
    assert r['netMonths'] == plan.first(won, net=True), (p, r['netMonths'])
    assert r['twice'] == (None if months is None else plan.first(2 * won)), p
    value, paid = plan.at(plan.end if months is None else months)
    assert near(r['value'], value) and near(r['paid'], paid), p
    tax = max(D(0), value - paid - 2500000) * D('.22')
    assert near(r['net'], value - tax), p
    for m, q in enumerate(r['path']):
        if m % 7 == 0 or m == len(r['path']) - 1:
            a, b = plan.at(m)
            assert near(q['value'], a) and near(q['paid'], b), (p, m)
    for mark in r['marks']:
        assert mark['goal'] > p['value'] and mark['months'] == plan.first(MAN * mark['goal']), (p, mark)
    for d in r['dates']:
        end = 12 * d['years']
        if d['monthly'] is None:
            assert Plan(p, 10000).first(won, end=end) is None, (p, d)
        else:
            assert Plan(p, d['monthly']).first(won, end=end) is not None, (p, d)
            assert not d['monthly'] or Plan(p, d['monthly'] - 1).first(won, end=end) is None, (p, d)
    for w in r['extra']:
        assert w['months'] == Plan(p, w['monthly']).first(won), (p, w)
    for c in r['cases']:
        assert c['months'] == Plan(p, growth=c['growth']).first(won), (p, c)
    return ('missed' if months is None else 'now' if not months else 'reached'), len(r['dates'])


def main():
    items = plans()
    run = subprocess.run(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', NODE],
        input=json.dumps([{('raise' if k == 'raise_' else k): v for k, v in p.items()} for p in items]),
        capture_output=True, text=True, cwd=ROOT, check=True)
    results = [json.loads(line) for line in run.stdout.splitlines()]
    assert len(results) == len(items)
    with Pool(4) as pool:
        out = pool.starmap(check, zip(items, results), chunksize=5)
    kinds = Counter(k for k, _ in out)
    assert len(kinds) == 3, kinds
    print(f"OK · {len(items)} savings goals ({kinds['reached']} reached, {kinds['now']} already there, "
          f"{kinds['missed']} never) and {sum(n for _, n in out)} deadlines")


if __name__ == '__main__':
    main()

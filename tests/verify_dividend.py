"""Independent 50-digit check of the monthly dividend goal.

Shares are counted one by one with their own price and dividend per share,
while the app follows the account value and a drifting yield.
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
import {runDividend, ways, amounts, dividendCases} from './src/dividend.ts'
for (const p of JSON.parse(readFileSync(0, 'utf8')))
  console.log(JSON.stringify({...runDividend(p), ways: ways(p), table: amounts(p), cases: dividendCases(p)}))
"""
MAN = 10000
KEEP = {'us': D('.85'), 'kr': D('.846')}
LONGEST = 720


def plans():
    rnd = Random(20261228)
    base = dict(goal=100, value=1000, monthly=100, raise_=0, rate=3.5, growth=3.5, price=3.5, place='us')
    fixed = [{}, {'place': 'kr'}, {'value': 50000}, {'monthly': 0}, {'value': 0}, {'growth': 0, 'price': 0},
             {'growth': -20, 'price': 5}, {'growth': 10, 'price': -5}, {'goal': 141}, {'goal': 142},
             {'goal': 141, 'place': 'kr'}, {'rate': 20}, {'rate': .1, 'monthly': 5}, {'raise_': 10}]
    out = [{**base, **f} for f in fixed]
    while len(out) < 400:
        out.append(dict(
            goal=rnd.choice([30, 50, 100, 200, 300, rnd.randint(1, 1000)]),
            value=rnd.choice([0, rnd.randint(1, 40000)]), monthly=rnd.randint(1, 500),
            raise_=rnd.choice([0, rnd.randint(0, 800) / 100]), rate=rnd.randint(50, 1200) / 100,
            growth=rnd.randint(-300, 1000) / 100, price=rnd.randint(-300, 1000) / 100,
            place=rnd.choice(['us', 'kr'])))
    return out


def root(rate):
    return (1 + D(str(rate)) / 100) ** (D(1) / 12)


def follow(p, goal=None, monthly=None, stop=LONGEST, growth=None, price=None):
    """Buy shares priced 1 won today until next month's dividend is enough."""
    goal = MAN * (p['goal'] if goal is None else goal)
    monthly = p['monthly'] if monthly is None else monthly
    up = root(p['growth'] if growth is None else growth)
    step = root(p['price'] if price is None else price)
    each = D(str(p['rate'])) / 1200 * KEEP[p['place']]  # after tax, per share
    cost = D(1)
    shares = D(MAN * p['value'])
    paid, back, path = shares, D(0), []
    deposit = D(MAN * monthly)
    for month in range(stop + 1):
        path.append(shares * each)
        # The app allows half a won in the money that is needed.
        if shares * cost >= goal * cost / each - D('.5'):
            return month, shares * cost, paid, back, path, each / cost
        if month == stop:
            break
        cost *= step
        each *= up
        got = shares * each
        shares += (got + deposit) / cost
        paid += deposit
        back += got
        if month % 12 == 11:
            deposit *= 1 + D(str(p['raise_'])) / 100
    return None, shares * cost, paid, back, path, each / cost


def near(a, b):
    return abs(D(str(a)) - b) <= D('.01') + abs(b) * D('1e-10')


def check(p, r):
    months, value, paid, back, path, share = follow(p)
    assert r['months'] == months, (p, r['months'], months)
    assert near(r['value'], value) and near(r['paid'], paid) and near(r['reinvested'], back), p
    goal = D(MAN * p['goal'])
    keep = KEEP[p['place']]
    assert near(r['need'], goal / share), p
    assert near(r['yield'], share / keep * 1200), p
    assert near(r['needNow'], goal * 12 / keep / (D(str(p['rate'])) / 100)), p
    assert near(r['gross'] - r['tax'], 12 * goal) and near(r['gross'], 12 * goal / keep), p
    # Once enough, the same shares pay the dividend of each later month.
    if months is not None:
        up = root(p['growth'])
        path = path + [path[-1] * up ** (i + 1) for i in range(120)]
    assert len(r['path']) == len(path), p
    assert all(near(a, b) for a, b in zip(r['path'], path)), p
    crossed = next((m for m, net in enumerate(path) if net / keep * 12 > D('20000000.00002')), None)
    assert r['limitAt'] == crossed, (p, r['limitAt'], crossed)
    for w in r['ways']:
        at = follow(p, monthly=w['monthly'])[0]
        assert w['months'] == at, (p, w)
        if w['found']:
            goal_at = (months - 12 * int(w['name'].split('년')[0]) if months is not None
                       else 12 * int(w['name'].split('년')[0]))
            assert at <= goal_at, (p, w)
            assert follow(p, monthly=w['monthly'] - 1, stop=goal_at)[0] is None, (p, w)
    for a in r['table']:
        assert a['months'] == follow(p, goal=a['goal'])[0], (p, a)
        assert near(a['need'], D(a['goal'] * MAN * 12) / keep / (D(str(p['rate'])) / 100)), (p, a)
        assert a['over'] == (D(a['goal'] * MAN * 12) / keep > 20000000), (p, a)
    for c in r['cases']:
        q = c['plan']
        assert c['months'] == follow(p, growth=q['growth'], price=q['price'])[0], (p, c)
    return ('missed' if months is None else 'now' if not months else 'reached'), len(path)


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
    print(f"OK · {len(items)} dividend goals ({kinds['reached']} reached, {kinds['now']} already there, "
          f"{kinds['missed']} never), {sum(n for _, n in out):,} monthly dividends")


if __name__ == '__main__':
    main()

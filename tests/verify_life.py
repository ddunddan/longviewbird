"""Independent 50-digit check of the life timeline.

The account is kept as fund units with an average price, and every deposit is
looked up from the event list by date instead of following running state.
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
import {runLife, earliestRetire, mostSpend} from './src/life.ts'
for (const [i, p] of JSON.parse(readFileSync(0, 'utf8')).entries())
  console.log(JSON.stringify({...runLife(p),
    ...(i % 8 ? {} : {first: earliestRetire(p), most: mostSpend(p)})}))
"""
EXEMPT, TAX = D(2500000), D('.22')


def cases():
    rnd = Random(20261224)
    out = []
    for _ in range(320):
        age = rnd.randint(0, 80)
        events = []
        for n in range(rnd.randint(0, 7)):
            kind = rnd.choice(['out', 'out', 'in', 'monthly', 'pause', 'income'])
            amount = {'out': rnd.randint(1, 20000), 'in': rnd.randint(1, 20000),
                      'monthly': rnd.randint(0, 500), 'pause': rnd.randint(1, 6),
                      'income': rnd.randint(1, 400)}[kind]
            events.append(dict(id=n + 1, name=kind, kind=kind, amount=amount,
                               age=rnd.randint(age, 99)))
            if kind == 'income':
                events[-1]['years'] = rnd.randint(1, 45)
        out.append({
            'age': age, 'initial': rnd.randint(0, 40000), 'monthly': rnd.randint(0, 500),
            'raise': rnd.choice([0, rnd.randint(0, 800) / 100]),
            'growth': rnd.randint(-300, 1200) / 100, 'after': rnd.randint(-300, 900) / 100,
            'retire': rnd.randint(age, 99) if rnd.random() < .3
            else min(99, max(age, rnd.randint(45, 70))),
            'spend': rnd.randint(50, 900), 'income': rnd.choice([0, rnd.randint(1, 300)]),
            'incomeAge': rnd.randint(50, 75), 'events': events})
    return out


def expected(p):
    root = lambda r: (1 + D(str(r)) / 100) ** (D(1) / 12)
    slow, fast = root(p['after']), root(p['growth'])
    stop = 12 * (p['retire'] - p['age'])
    dated = [(12 * (e['age'] - p['age']), e) for e in p['events']]

    def deposit(month):
        if any(e['kind'] == 'pause' and m <= month < m + 12 * e['amount']
               for m, e in dated):
            return D(0)
        amount, since = p['monthly'], 0
        for m, e in sorted((x for x in dated if x[1]['kind'] == 'monthly'),
                           key=lambda x: x[0]):
            if m <= month:
                amount, since = e['amount'], m
        return 10000 * amount * (1 + D(str(p['raise'])) / 100) ** ((month - since) // 12)

    price, units, average, profit = D(1), D(0), D(1), D(0)
    paid, path, shortages, empty, missing = D(0), [], [], None, D(0)

    def buy(won):
        nonlocal units, average, paid
        if won:
            average = (average * units + won / price * price) / (units + won / price)
            units += won / price
            paid += won

    def pay(won):
        nonlocal units, profit
        sold = min(units, won / price)
        profit += sold * (price - average)
        units -= sold
        return won - sold * price

    buy(D(10000 * p['initial']))
    for month in range(12 * (100 - p['age']) + 1):
        today = [e for m, e in dated if m == month]
        for e in today:
            if e['kind'] == 'in':
                buy(D(10000 * e['amount']))
        for e in today:
            if e['kind'] == 'out':
                lack = pay(D(10000 * e['amount']))
                if lack > D('.5'):
                    shortages.append((e['id'], month, lack))
        path.append(units * price)
        if month == 12 * (100 - p['age']):
            break
        if month >= stop:
            now = p['age'] + month // 12
            pension = (p['income'] if now >= p['incomeAge'] else 0) + sum(
                e['amount'] for e in p['events']
                if e['kind'] == 'income' and now in range(e['age'], e['age'] + e['years']))
            lack = pay(D(10000 * max(0, p['spend'] - pension)))
            if lack > D('.5'):
                empty = month if empty is None else empty
                missing += lack
            price *= slow
        else:
            price *= fast
            buy(deposit(month))
        if month % 12 == 11:
            tax = TAX * max(D(0), profit - EXEMPT)
            profit = D(0)
            lack = pay(tax)
            if lack > D('.5'):
                if month >= stop:
                    empty = month + 1 if empty is None else empty
                    missing += lack
                else:
                    shortages.append((None, month + 1, lack))
    return path, paid, shortages, empty, missing


def lasts(p):
    _, _, shortages, empty, _ = expected(p)
    return empty is None and all(
        m < 12 * (p['retire'] - p['age']) for _, m, _ in shortages)


def check(p, r):
    path, paid, shortages, empty, missing = expected(p)
    near = lambda a, b: abs(D(str(a)) - b) <= D('.02') + abs(b) * D('1e-11')
    assert len(path) == len(r['path'])
    assert all(near(a, b) for a, b in zip(r['path'], path)), p
    assert near(r['paid'], paid) and near(r['missing'], missing), p
    assert r['emptyAt'] == empty, (p, r['emptyAt'], empty)
    assert [(s['id'], s['month']) for s in r['shortages']] == [s[:2] for s in shortages], p
    assert all(near(s['amount'], w[2]) for s, w in zip(r['shortages'], shortages)), p
    kinds = ['empty' if empty is not None else 'lasts', 'short' if shortages else 'covered']
    if 'first' in r:
        if r['first'] is None:
            assert not lasts({**p, 'retire': 99}), p
        else:
            assert lasts({**p, 'retire': r['first']}), p
            assert r['first'] == p['age'] or not lasts({**p, 'retire': r['first'] - 1}), p
        if r['most'] is None:
            assert not lasts({**p, 'spend': 1}), p
        else:
            assert lasts({**p, 'spend': r['most']}), p
            assert r['most'] == 10000 or not lasts({**p, 'spend': r['most'] + 1}), p
        kinds.append('searched')
    return kinds


def main():
    plans = cases()
    run = subprocess.run(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', NODE],
        input=json.dumps(plans), capture_output=True, text=True, cwd=ROOT, check=True)
    results = [json.loads(line) for line in run.stdout.splitlines()]
    assert len(results) == len(plans)
    with Pool(4) as pool:
        kinds = Counter(k for ks in pool.starmap(check, zip(plans, results), chunksize=5)
                        for k in ks)
    assert len(kinds) == 5, kinds
    print(f"OK · {len(plans)} life plans, {sum(len(r['path']) for r in results)} months "
          f"({kinds['empty']} run out, {kinds['short']} with an event short of money), "
          f"{kinds['searched']} earliest retirements and largest spendings")


if __name__ == '__main__':
    main()

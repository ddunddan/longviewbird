"""Independent 50-digit check of the portfolio comparison.

Holdings are kept as shares with an average price. Rebalancing taxes are found
by bisection instead of the app's repeated substitution, and portfolios without
rebalancing are also checked against closed-form annuities.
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
import {runPortfolio} from './src/portfolio.ts'
for (const s of JSON.parse(readFileSync(0, 'utf8')))
  console.log(JSON.stringify(runPortfolio(s, s.items[0])))
"""
STOCKS = ['VOO', 'QQQ', 'SCHD', 'AAPL', 'NVDA', 'XBI', 'XLP']
EXEMPT, TAX, LIMIT = D(2500000), D('.22'), D(20000000)


def cases():
    rnd = Random(20261223)
    out = []
    while len(out) < 300:
        ids = rnd.sample(STOCKS + ['CASH'] * 2, rnd.randint(1, 5))
        if len(set(ids)) < len(ids):
            continue
        cuts = sorted(rnd.sample(range(1, 100), len(ids) - 1))
        weights = [b - a for a, b in zip([0] + cuts, cuts + [100])]
        big = rnd.random() < .5
        out.append(dict(
            initial=rnd.randint(0, 30000 if big else 1000),
            monthly=rnd.randint(1, 600 if big else 60), years=rnd.randint(1, 40),
            items=[dict(holdings=[dict(id=i, weight=w) for i, w in zip(ids, weights)],
                        rebalance=rnd.random() < .6)],
            rates={i: dict(price=rnd.randint(-500, 1500) / 100,
                           dividend=rnd.choice([0, rnd.randint(0, 600) / 100]),
                           drop=rnd.randint(0, 100)) for i in ids}))
    return out


def expected(s):
    p = s['items'][0]
    root = lambda r: (1 + D(str(r)) / 100) ** (D(1) / 12)
    ids = [h['id'] for h in p['holdings']]
    weight = {h['id']: D(h['weight']) / 100 for h in p['holdings']}
    price = {i: D(1) for i in ids}
    share = {i: D(0) for i in ids}
    average = {i: D(0) for i in ids}
    taxes = Counter()

    def buy(i, won):
        if won:
            units = won / price[i]
            average[i] = (average[i] * share[i] + won) / (share[i] + units)
            share[i] += units

    for i in ids:
        buy(i, s['initial'] * 10000 * weight[i])
    path = [sum(share[i] * price[i] for i in ids)]
    gross_year = net_year = income = last = D(0)
    limit = None
    for month in range(1, 12 * s['years'] + 1):
        for i in ids:
            r = s['rates'][i]
            if i == 'CASH':
                # One won per unit; interest buys more units.
                gross, rate = share[i] * (root(r['dividend']) - 1), D('.154')
            else:
                price[i] *= root(r['price'])
                gross = share[i] * price[i] * D(str(r['dividend'])) / 1200
                rate = D('.15')
            taxes['interest' if i == 'CASH' else 'dividend'] += gross * rate
            gross_year += gross
            net_year += gross * (1 - rate)
            buy(i, gross * (1 - rate))
        for i in ids:
            buy(i, s['monthly'] * 10000 * weight[i])
        if month % 12 == 0:
            if gross_year > LIMIT and limit is None:
                limit = month // 12
            income, last = income + net_year, net_year
            gross_year = net_year = D(0)
            if p['rebalance'] and month < 12 * s['years']:
                value = {i: share[i] * price[i] for i in ids}
                whole = sum(value.values())

                def due(kept):
                    gain = sum(max(D(0), value[i] - weight[i] * (whole - kept))
                               * (price[i] - average[i]) / price[i] for i in ids)
                    return TAX * max(D(0), gain - EXEMPT)

                low, high = D(0), whole
                for _ in range(120):
                    middle = (low + high) / 2
                    if due(middle) > middle:
                        low = middle
                    else:
                        high = middle
                taxes['rebalance'] += high
                for i in ids:
                    change = weight[i] * (whole - high) - value[i]
                    if change < 0:
                        share[i] += change / price[i]
                    else:
                        buy(i, change)
        path.append(sum(share[i] * price[i] for i in ids))
    gain = sum(share[i] * (price[i] - average[i]) for i in ids)
    capital = TAX * max(D(0), gain - EXEMPT)
    lost = sum(share[i] * price[i] * s['rates'][i]['drop'] / 100 for i in ids)
    return path, taxes, capital, lost, income, last / 12, limit


def closed(s):
    """Value without rebalancing: every deposit grown by its own months."""
    total = D(0)
    n = 12 * s['years']
    for h in s['items'][0]['holdings']:
        r = s['rates'][h['id']]
        y = D(str(r['dividend'])) / 100
        f = (1 + ((1 + y) ** (D(1) / 12) - 1) * D('.846') if h['id'] == 'CASH' else
             (1 + D(str(r['price'])) / 100) ** (D(1) / 12) * (1 + y / 12 * D('.85')))
        series = D(n) if f == 1 else (f ** n - 1) / (f - 1)
        total += D(h['weight']) * 100 * (s['initial'] * f ** n + s['monthly'] * series)
    return total


def check(s, r):
    path, taxes, capital, lost, income, monthly, limit = expected(s)
    near = lambda a, b: abs(D(str(a)) - b) <= D('.01') + abs(b) * D('1e-11')
    assert len(r['path']) == len(path)
    assert all(near(a, b) for a, b in zip(r['path'], path)), s
    for key, want in [('dividendTax', taxes['dividend']),
                      ('interestTax', taxes['interest']),
                      ('rebalanceTax', taxes['rebalance']), ('capitalTax', capital),
                      ('lost', lost), ('income', income), ('monthlyIncome', monthly)]:
        assert near(r[key], D(want)), (s, key, r[key], want)
    assert r['limitYear'] == limit, s
    assert (r['takeHome'] is None) == (limit is not None), s
    if limit is None:
        assert near(r['takeHome'], path[-1] - capital), s
    rebalanced = s['items'][0]['rebalance']
    if not rebalanced:
        assert near(r['value'], closed(s)), s
    return [f'rebalance {rebalanced}', 'open' if limit else 'after tax',
            'taxed' if taxes['rebalance'] > 1 else 'free']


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
    assert len(kinds) == 6, kinds
    months = sum(12 * s['years'] + 1 for s in plans)
    print(f"OK · {len(plans)} portfolios, {months} month-end values "
          f"({kinds['rebalance True']} rebalanced, {kinds['taxed']} of them taxed, "
          f"{kinds['open']} above the 20m won limit)")


if __name__ == '__main__':
    main()

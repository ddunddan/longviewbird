"""Independent 50-digit check of using the yearly 2.5m won gains exemption.

Shares are counted in units with an average purchase price, and the value of the
single-sale plan also comes from a closed-form annuity.
"""
import json
import subprocess
from collections import Counter
from decimal import Decimal as D, getcontext
from pathlib import Path
from random import Random

getcontext().prec = 50
ROOT = Path(__file__).resolve().parents[1]
NODE = """
import {readFileSync} from 'node:fs'
import {runHarvest} from './src/harvest.ts'
for (const p of JSON.parse(readFileSync(0, 'utf8'))) console.log(JSON.stringify(runHarvest(p)))
"""
MAN = 10000
EXEMPT = D(2500000)
TAX = D('.22')


def plans():
    rnd = Random(20261226)
    base = dict(value=3000, cost=2000, monthly=50, years=10, growth=5, fee=.2)
    fixed = [{}, {'value': 0, 'cost': 0}, {'fee': 0}, {'growth': 0}, {'growth': -10},
             {'years': 1}, {'cost': 9000}, {'fee': 5, 'growth': 1}, {'years': 40},
             {'monthly': 0}, {'value': 1000000, 'cost': 1}]
    out = [{**base, **f} for f in fixed]
    while len(out) < 400:
        value = rnd.choice([0, rnd.randint(1, 60000)])
        out.append(dict(
            value=value, cost=value and rnd.randint(1, 2 * value),
            monthly=rnd.randint(1, 600), years=rnd.randint(1, 40),
            growth=rnd.randint(-600, 1500) / 100, fee=rnd.choice([0, rnd.randint(1, 200) / 100])))
    return out


def follow(p, yearly):
    """Units priced at the growth index, each year sold down and bought back."""
    step = (1 + D(str(p['growth'])) / 100) ** (D(1) / 12)
    price = D(1)
    units = D(p['value'] * MAN)
    average = D(p['cost']) / p['value'] if p['value'] else D(0)
    rows = []
    for year in range(1, p['years'] + 1):
        for _ in range(12):
            price *= step
            bought = p['monthly'] * MAN / price
            if bought:
                average = (units * average + bought * price) / (units + bought)
                units += bought
        if not yearly or year == p['years']:
            continue
        each = price - average
        sell = min(units, EXEMPT / each) if each > D('1e-30') else D(0)
        fee = sell * price * D(str(p['fee'])) / 100
        back = (sell * price - fee) / price
        rest = units - sell
        if sell:
            average = (rest * average + back * price) / (rest + back)
            units = rest + back
        rows.append((sell * each if sell else D(0), sell * price, fee))
    gain = units * (price - average)
    tax = TAX * max(D(0), gain - EXEMPT)
    return units * price, tax, rows


def closed(p):
    f = (1 + D(str(p['growth'])) / 100) ** (D(1) / 12)
    n = 12 * p['years']
    series = D(n) if f == 1 else (f ** n - 1) / (f - 1)
    return MAN * (p['value'] * f ** n + p['monthly'] * series)


def near(a, b):
    return abs(D(str(a)) - b) <= D('.01') + abs(b) * D('1e-10')


def main():
    items = plans()
    run = subprocess.run(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', NODE],
        input=json.dumps(items), capture_output=True, text=True, cwd=ROOT, check=True)
    results = [json.loads(line) for line in run.stdout.splitlines()]
    assert len(results) == len(items)
    kinds = Counter()
    sales = 0
    for p, r in zip(items, results):
        for key, yearly in (('once', False), ('each', True)):
            value, tax, rows = follow(p, yearly)
            got = r[key]
            assert near(got['value'], value) and near(got['tax'], tax), (p, key, got, value, tax)
            assert near(got['net'], value - tax), p
            assert len(got['rows']) == len(rows), p
            for a, (gain, sold, fee) in zip(got['rows'], rows):
                assert near(a['gain'], gain) and near(a['sold'], sold) and near(a['fee'], fee), (p, a)
                sales += gain > 0
            if not yearly:
                assert near(value, closed(p)), p
        more = D(str(r['each']['net'])) - D(str(r['once']['net']))
        assert near(r['more'], more), p
        # Without costs, using the exemption early can never leave less.
        if not p['fee']:
            assert more > D('-.01'), p
        # No plan can save more than 550,000 won a year.
        assert more <= 550000 * (p['years'] - 1) + D('.01'), p
        kinds['more' if more > 1 else 'less' if more < -1 else 'same'] += 1
    assert len(kinds) == 3, kinds
    print(f"OK · {len(items)} accounts, {sales} yearly sales "
          f"({kinds['more']} keep more, {kinds['less']} keep less, {kinds['same']} equal)")


if __name__ == '__main__':
    main()

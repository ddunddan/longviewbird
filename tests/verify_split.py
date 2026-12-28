"""Independent 50-digit check of splitting deposits over three accounts.

Every deposit keeps its own month and grows on its own, instead of the app's
running balances. ISA contracts are laid out first, then the money is followed.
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
import {runSplit} from './src/split.ts'
for (const s of JSON.parse(readFileSync(0, 'utf8')))
  console.log(JSON.stringify(runSplit(s, s.items[0])))
"""
MAN = 10000
MILLION = 1000000
EXEMPT = D(2500000)


def cases():
    rnd = Random(20261226)
    base = dict(age=30, monthly=100, years=30, growth=5, payout=30, credit='low',
                isa='basic', harvest=False, reinvest=False)
    item = lambda *a: dict(zip(('pension', 'isa', 'route'), a))
    out = [{**base, 'items': [item(*i)]} for i in [
        (0, 0, 'keep'), (50, 0, 'keep'), (50, 50, 'keep'), (50, 50, 'renew'),
        (50, 50, 'pension'), (0, 100, 'pension'), (100, 0, 'keep')]]
    out += [{**base, 'years': y, 'items': [item(0, 100, route)]}
            for y in range(3, 10) for route in ('renew', 'pension')]
    out += [{**base, 'monthly': 400, 'items': [item(150, 166, route)]}
            for route in ('keep', 'renew', 'pension')]
    while len(out) < 400:
        monthly = rnd.randint(1, 500)
        pension = rnd.choice([0, rnd.randint(0, min(150, monthly))])
        isa = rnd.choice([0, rnd.randint(0, min(166, monthly - pension))])
        out.append(dict(
            age=rnd.randint(19, 75), monthly=monthly, years=rnd.randint(3, 40),
            growth=rnd.choice([0, rnd.randint(-500, 1200) / 100]),
            payout=rnd.randint(10, 40), credit=rnd.choice(['low', 'high', 'none']),
            isa=rnd.choice(['basic', 'preferred']), harvest=rnd.random() < .5,
            reinvest=rnd.random() < .5,
            items=[item(pension, isa, rnd.choice(['keep', 'renew', 'pension']))]))
    return out


def won(x):
    return int(D(x).quantize(D(1), ROUND_HALF_UP))


def expected(s):
    p = s['items'][0]
    n = 12 * s['years']
    f = (1 + D(str(s['growth'])) / 100) ** (D(1) / 12)
    power = [f ** k for k in range(n + 1)]
    free = 2 * MILLION if s['isa'] == 'basic' else 4 * MILLION

    def worth(flows, month):
        return sum((a * power[month - m] for m, a in flows if m <= month), D(0))

    # First month (exclusive) and last month of every ISA contract.
    terms = [(0, n)]
    if p['isa'] and p['route'] != 'keep':
        count = s['years'] // 3
        terms = [(36 * i, 36 * (i + 1) if i < count - 1 else n) for i in range(count)]
    general, pension, transfers = [], [], {}
    isa_tax = isa_end = D(0)
    full = None
    carry = D(0)
    for index, (start, stop) in enumerate(terms):
        flows, inside = [(start, carry)], carry
        for month in range(start + 1, stop + 1):
            contract_year = (month - 1 - start) // 12 + 1
            room = min(100 * MILLION, 20 * MILLION * contract_year) - inside
            put = min(D(p['isa'] * MAN), room)
            if put < p['isa'] * MAN and full is None:
                full = month
            inside += put
            flows.append((month, put))
            general.append((month, p['isa'] * MAN - put))
        value = worth(flows, stop)
        tax = max(D(0), value - inside - free) * D('.099')
        isa_tax += tax
        carry = D(0)
        if index == len(terms) - 1:
            isa_value, isa_end = value, value - tax
        elif p['route'] == 'renew':
            carry = min(value - tax, D(20 * MILLION - 12 * p['isa'] * MAN))
            general.append((stop, value - tax - carry))
        else:
            pension.append((stop, value - tax))
            transfers[stop // 12] = value - tax

    refunds = []
    uncredited = D(0)
    rate = {'low': 15, 'high': 12, 'none': 0}[s['credit']]
    for year in range(s['years']):
        moved = transfers.get(year, D(0))
        put = 12 * p['pension'] * MAN + moved
        base = min(put, 6 * MILLION + min(moved / 10, 3 * MILLION)) if rate else D(0)
        refunds.append(won(base * rate / 100))
        uncredited += put - base
    rest = (s['monthly'] - p['pension'] - p['isa']) * MAN
    general += [(m, D(rest)) for m in range(1, n + 1)]
    pension += [(m, D(p['pension'] * MAN)) for m in range(1, n + 1)]
    cash = sum(refunds)
    if s['reinvest']:
        general += [(12 * y + 15, D(r)) for y, r in enumerate(refunds[:-1])]
        cash = refunds[-1]

    # Cost basis raised at each year-end by gains taken inside the exemption.
    lifted = D(0)
    if s['harvest']:
        for year in range(1, s['years']):
            basis = sum((a for m, a in general if m <= 12 * year), D(0)) + lifted
            gain = worth(general, 12 * year) - basis
            lifted += max(D(0), min(gain, EXEMPT))
    value = worth(general, n)
    gain = value - sum((a for _, a in general), D(0)) - lifted
    general_tax = D('.22') * max(D(0), gain - EXEMPT)

    fund = worth(pension, n)
    opened = 0 if p['pension'] else 3
    start = max(55, s['age'] + opened + 5, s['age'] + s['years'])
    yearly = fund / s['payout']
    untaxed = min(uncredited, fund)
    pension_tax, over = D(0), False
    for i in range(s['payout']):
        part = max(D(0), min(yearly, untaxed - i * yearly))
        taxed = yearly - part
        age = start + i
        percent = D('5.5') if age < 70 else D('4.4') if age < 80 else D('3.3')
        if taxed > 15 * MILLION + D('1e-6'):
            percent, over = D('16.5'), True
        pension_tax += taxed * percent / 100
    ready = value - general_tax + isa_end + cash
    return {
        'general': (value, general_tax), 'isa': (isa_value, isa_tax),
        'pension': (fund, pension_tax), 'refunds': D(sum(refunds)), 'start': start,
        'over': over, 'full': full, 'ready': ready, 'renewed': len(terms) - 1,
        'moved': sum(transfers.values(), D(0)), 'total': ready + fund - pension_tax,
    }


def check(s, r):
    e = expected(s)
    near = lambda a, b: abs(D(str(a)) - b) <= D('.02') + abs(b) * D('1e-10')
    for key in ('general', 'isa', 'pension'):
        assert near(r[key]['value'], e[key][0]), (s, key, r[key], e[key])
        assert near(r[key]['tax'], e[key][1]), (s, key, r[key], e[key])
    for key in ('refunds', 'ready', 'moved', 'total'):
        assert near(r[key], D(e[key])), (s, key, r[key], e[key])
    assert sum(r['paid'].values()) == r['totalPaid'] == 120000 * s['monthly'] * s['years'], s
    assert r['pension']['start'] == e['start'] and r['pension']['over'] == e['over'], s
    assert r['full'] == e['full'] and r['renewed'] == e['renewed'], (s, r['full'], e['full'])
    p = s['items'][0]
    return [k for k, on in {
        'full': e['full'], 'over': e['over'], 'moved': e['moved'],
        'renewed': p['route'] == 'renew' and e['renewed'], 'harvest': s['harvest'],
        'pension': p['pension']}.items() if on]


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
    print(f"OK · {len(plans)} splits, {sum(r['renewed'] for r in results)} finished ISA contracts "
          f"({kinds['full']} reach the ISA limit, {kinds['moved']} move into a pension, "
          f"{kinds['over']} above the 15m won pension limit)")


if __name__ == '__main__':
    main()

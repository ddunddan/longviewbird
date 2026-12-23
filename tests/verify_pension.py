"""Independent 50-digit check of the pension plan.

Balances use closed-form annuities instead of the app's monthly loop. Only the
order of untaxed and taxed money is followed month by month.
"""
import json
import subprocess
from decimal import ROUND_HALF_UP, Decimal as D, getcontext
from pathlib import Path
from random import Random

getcontext().prec = 50
ROOT = Path(__file__).resolve().parents[1]
NODE = """
import {readFileSync} from 'node:fs'
import {runPension, pensionIssue, lateStarts} from './src/pension.ts'
for (const p of JSON.parse(readFileSync(0, 'utf8'))) {
  const issue = pensionIssue(p)
  console.log(JSON.stringify(issue ? {issue: issue.text} : {
    ...runPension(p),
    late: lateStarts(p).map(l => [l.delay, l.result.atStart, l.catchUp]),
  }))
}
"""
MAN = 10000


def won(x):
    return int(D(x).quantize(D(1), ROUND_HALF_UP))


def plans():
    rnd = Random(20261223)
    base = dict(age=30, initial=0, monthly=50, years=30, growth=5, start=60,
                payout=20, payoutGrowth=3, credit='low', reinvest=False)
    fixed = [
        {}, {'reinvest': True}, {'monthly': 30}, {'credit': 'none'},
        {'initial': 1000, 'years': 40, 'start': 70},
        {'growth': 0, 'payoutGrowth': 0},
        {'growth': -8, 'payoutGrowth': -8, 'monthly': 120},
        {'age': 45, 'years': 10, 'start': 55, 'payout': 10, 'payoutGrowth': 9},
        {'monthly': 150, 'reinvest': True, 'credit': 'high'},
    ]
    out = [{**base, **f} for f in fixed]
    while len(out) < 400:
        age, years = rnd.randint(0, 72), rnd.randint(1, 40)
        eligible = max(55, age + 5)
        start = max(eligible, age + years) + rnd.choice([0, 0, 1, 4, 12])
        least = max(1, 10 - (start - eligible))
        monthly = rnd.randint(0, 150)
        out.append(dict(
            age=age, years=years, monthly=monthly,
            initial=rnd.randint(0 if monthly else 1, 1800 - 12 * monthly)
            if 1800 - 12 * monthly else 0,
            growth=rnd.randint(-2000, 2000) / 100,
            start=start, payout=rnd.randint(least, 40),
            payoutGrowth=rnd.randint(-2000, 2000) / 100,
            credit=rnd.choice(['low', 'high', 'none']),
            reinvest=rnd.random() < .5))
    return out


def saved(p):
    """Balance at the pension start, tax refunds and untaxed principal."""
    f = (1 + D(str(p['growth'])) / 100) ** (D(1) / 12)
    months = 12 * (p['start'] - p['age'])
    rate = {'low': D('.165'), 'high': D('.132'), 'none': D(0)}[p['credit']]
    # Value at the pension start: every deposit grown by its own months.
    value = D(p['initial'] * MAN) * f ** months
    n, idle = 12 * p['years'], months - 12 * p['years']
    annuity = D(n) if f == 1 else (f ** n - 1) / (f - 1)
    value += p['monthly'] * MAN * annuity * f ** idle
    refunds = again = free = previous = 0
    for y in range(p['years']):
        own = MAN * (12 * p['monthly'] + (0 if y else p['initial']))
        back = min(previous, 18000000 - own) if p['reinvest'] else 0
        value += back * f ** (months - 12 * y - 3)
        base = 0 if p['credit'] == 'none' else min(6000000, own + back)
        previous = won(base * rate)
        refunds += previous
        again += back
        free += own + back - base
    return value, refunds, again, D(free)


def expected(p):
    value, refunds, again, free = saved(p)
    g = (1 + D(str(p['payoutGrowth'])) / 100) ** (D(1) / 12)
    start_value = value
    first_age = max(55, p['age'] + 5)
    years = []
    for k in range(p['payout']):
        age = p['start'] + k
        left = 12 * (p['payout'] - k)
        due = sum(g ** -i for i in range(left))
        pay = value / due
        order = age - first_age + 1
        capped = False
        if order <= 10:
            limit = value / (11 - order) * D('1.2') / 12
            capped = limit < pay
            pay = min(pay, limit)
        spent = D(0)
        for i in range(12):
            now = value * g ** i - pay * sum(g ** j for j in range(1, i + 1))
            free = min(free, max(now, D(0)))
            used = min(free, pay)
            free -= used
            spent += used
        value = value * g ** 12 - pay * sum(g ** j for j in range(1, 13))
        gross = won(12 * pay)
        taxable = max(0, gross - won(spent))
        low = D('.055') if age < 70 else D('.044') if age < 80 else D('.033')
        tax = won(taxable * (D('.165') if taxable > 15000000 else low))
        years.append((gross, taxable, tax, gross - tax, capped, value))
    return start_value, refunds, again, years


def main():
    cases = plans()
    run = subprocess.run(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', NODE],
        input=json.dumps(cases), capture_output=True, text=True, cwd=ROOT,
        check=True)
    results = [json.loads(line) for line in run.stdout.splitlines()]
    assert len(results) == len(cases)
    checked = over = capped_years = late = blocked = 0
    for p, r in zip(cases, results):
        assert 'issue' not in r, (p, r)
        value, refunds, again, years = expected(p)
        # Doubles carry about 15 digits, so allow 10^-12 of large balances.
        slack = value * D('1e-12')
        near = lambda a, b, t=1: abs(D(str(a)) - D(b)) <= t + slack
        assert near(r['atStart'], value, D('.01')), (p, r['atStart'], value)
        assert (r['refunds'], r['reinvested']) == (refunds, again), p
        assert len(r['received']) == len(years)
        for got, want in zip(r['received'], years):
            gross, taxable, tax, net, capped, closing = want
            # Rounding can differ by one won at an exact half.
            assert near(got['gross'], gross) and near(got['taxable'], taxable), p
            assert near(got['tax'], tax) and near(got['net'], net, 2), (p, got, want)
            assert got['capped'] == capped or near(got['gross'], gross), p
            assert near(got['closing'], closing, D('.05')), (p, got, closing)
            checked += 1
            over += got['taxable'] > 15000000
            capped_years += got['capped']
        # Opening later: same ends, fewer deposits, smallest deposit to catch up.
        for delay, start_value, catch_up in r['late']:
            later = {**p, 'age': p['age'] + delay, 'years': p['years'] - delay}
            assert near(start_value, saved(later)[0], D('.01')), (p, delay)
            most = min(150, (1800 - p['initial']) // 12)
            reach = lambda m: saved({**later, 'monthly': m})[0] - value
            if catch_up is None:
                assert reach(most) < slack, (p, delay)
                blocked += 1
            else:
                assert p['monthly'] <= catch_up <= most
                assert reach(catch_up) >= -slack, (p, delay, catch_up)
                assert catch_up == p['monthly'] or reach(catch_up - 1) < slack
            late += 1
        # The plan always pays out completely.
        assert near(r['rows'][-1]['closing'], 0, D('.05')), p
    assert over and capped_years and late > blocked > 0
    print(f'OK · {len(cases)} pension plans, {checked} payout years '
          f'({over} above 15m won, {capped_years} at the receiving limit), '
          f'{late} later starts ({blocked} cannot catch up)')


if __name__ == '__main__':
    main()

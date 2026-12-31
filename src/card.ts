import { shortWon } from './AgeChart'
import { ageAt, colors, dateOf, money, said, span, yearly } from './compare'
import {
  accountOf,
  detailOf,
  fmt,
  label,
  simulate,
  someKorean,
  yearsOf,
} from './demo'
import { saleName, saleTax } from './sale'
import { longest, overLimit, runDividend } from './dividend'
import { lastAge, runFire } from './fire'
import { runGoal } from './goal'
import { runHarvest } from './harvest'
import { lasts, runLife } from './life'
import { runPension } from './pension'
import { names, nameOf, runPortfolio } from './portfolio'
import type { Shared } from './share'
import { shareName } from './share'
import { runSplit, splitNames } from './split'
import { policy } from './tax'

type Point = [at: number, value: number]
const each = (path: number[]) => path.map((v, i): Point => [i, v])
/** Year by year like the charts on the page, without the yearly tax steps. */
const years = (path: number[], ...marks: number[]) =>
  yearly(path.length - 1, ...marks).map((m): Point => [m, path[m]])

/** The answer of one screen in the few words that fit on a picture. */
export type Card = {
  title: string
  lead: string
  answer: string
  note: string
  facts: [string, string][]
  /** One line per plan, with the deposits first when they are drawn. */
  lines: { color: string; points: Point[]; dash?: boolean }[]
  caption: string // what the lines are
  ends: [string, string] // under the left and right of the chart
  terms: string
}
const blue = '#2864f6'
const paidLine = '#7385a3'
const raised = (n: number) => (n ? `(해마다 ${n}% 늘림)` : '')
const grown = (n: number): [string, string] => [
  n < -0.5 ? '줄어든 돈' : '불어난 돈',
  money(Math.abs(n)),
]
/** The same sentence the comparison screens lead with. */
function gapOf(list: [string, number][]) {
  const ranked = [...list].sort((a, b) => b[1] - a[1])
  const [best, worst] = [ranked[0], ranked.at(-1)!]
  const gap = Math.round(best[1]) - Math.round(worst[1])
  return list.length < 2
    ? money(best[1])
    : gap
      ? `${best[0]}가 ${worst[0]}보다 ${money(gap)} 더\u00a0남습니다`
      : '결과가 모두 같습니다'
}

export function cardOf(shared: Shared): Card {
  const title = shareName[shared.kind]
  const flat = {
    lines: [],
    ends: ['', ''] as [string, string],
    caption: '',
  }
  switch (shared.kind) {
    case 'plan': {
      const p = shared.plan
      const { rows } = simulate(p)
      const last = rows.at(-1)!
      const years = yearsOf(p)
      const sold = last.takeHome !== null
      const detail = detailOf(p)
      return {
        title,
        lead: `${years}년 ${p.future ? '뒤' : '동안 모아'} ${sold ? saleName(p) : '남은 계좌 평가액'}`,
        answer: money(sold ? last.takeHome! : last.value),
        note: p.future
          ? '직접 정한 수익률로 계산한 가정입니다'
          : '가상으로 만든 과거 주가이며 실제 종목의 성과가 아닙니다',
        facts: [
          ['넣은 돈', money(last.paid)],
          ['팔기 전 평가액', money(last.value)],
          sold
            ? [
                p.account === 'pension'
                  ? '받을 때 내는 세금'
                  : '팔 때 내는 세금',
                money(saleTax(last)),
              ]
            : ['세후 금액', '추정하지 않음'],
        ],
        lines: [
          {
            color: paidLine,
            points: each(rows.map((r) => r.paid)),
            dash: true,
          },
          { color: blue, points: each(rows.map((r) => r.value)) },
        ],
        caption: '평가액 · 점선은 넣은 돈',
        ends: p.future
          ? ['지금', `${years}년 뒤`]
          : [rows[0].label, last.label],
        terms: `${p.holdings.map((h) => `${label(h.id)} ${h.weight}%`).join(' · ')}${someKorean(p) ? ' · ' + accountOf(p) : ''} · 처음 ${fmt(p.initial)}만원 · 매월 ${fmt(p.monthly)}만원${
          detail
            ? ' · 종목별 수익률 가정'
            : p.future
              ? ` · 연 ${p.rate}% 가정, 배당 재투자`
              : ''
        }`,
      }
    }
    case 'fire': {
      const p = shared.plan
      const r = runFire(p)
      const { months } = r
      return {
        title,
        lead: `매달 ${fmt(p.spend)}만원을 쓸 수 있는 때`,
        answer:
          months === null
            ? '아직 닿지 않습니다'
            : months === 0
              ? '지금 바로'
              : dateOf(months),
        note:
          (months === null
            ? `${lastAge}세까지 계산한 결과입니다`
            : months === 0
              ? '이미 목표 자산을 넘었습니다'
              : `지금부터 ${span(months)} 뒤, ${ageAt(p, months)}세`) +
          (r.emptyAt === null
            ? ''
            : ` · ${ageAt(p, r.emptyAt)}세에 돈이 바닥납니다`),
        facts: [
          ['목표 자산', money(r.target)],
          ['넣은 돈', money(r.paid)],
          grown(r.value - r.paid),
        ],
        lines: [{ color: blue, points: years(r.path, months ?? 0) }],
        caption: '내 자산',
        ends: [`${p.age}세`, `${ageAt(p, r.path.length - 1)}세`],
        terms: `${p.age}세 · 모아 둔 ${fmt(p.initial)}만원 · 매월 ${fmt(p.monthly)}만원${raised(p.raise)} · 연 ${p.growth}%, 그만둔 뒤 ${p.after}%`,
      }
    }
    case 'life': {
      const p = shared.plan
      const r = runLife(p)
      const late = r.shortages.find((s) => s.month >= r.retireAt)
      const early = r.shortages.filter((s) => s.month < r.retireAt)
      return {
        title,
        lead: `${p.retire}세에 은퇴하는 이 계획은`,
        answer: lasts(r)
          ? `${lastAge}세까지 이어집니다`
          : r.emptyAt !== null
            ? `${ageAt(p, r.emptyAt)}세에 돈이 바닥납니다`
            : `${ageAt(p, late!.month)}세에 돈이 모자랍니다`,
        note:
          `은퇴한 뒤 매달 ${fmt(p.spend)}만원을 씁니다` +
          (early.length
            ? ` · 그 전에 ${shortWon(early.reduce((n, s) => n + s.amount, 0))}원이 모자랍니다`
            : ''),
        facts: [
          ['은퇴할 때 자산', money(r.atRetire)],
          ['넣은 돈', money(r.paid)],
          [`${lastAge}세에 남는 돈`, money(r.left)],
        ],
        lines: [{ color: blue, points: years(r.path, r.retireAt) }],
        caption: '내 자산',
        ends: [`${p.age}세`, `${lastAge}세`],
        terms: `${p.age}세 · 매월 ${fmt(p.monthly)}만원${raised(p.raise)} · 연 ${p.growth}%, 은퇴한 뒤 ${p.after}% · 인생 사건 ${p.events.length}개`,
      }
    }
    case 'portfolio': {
      const s = shared.plan
      const list = s.items.map((p) => ({ p, r: runPortfolio(s, p) }))
      const settled = list.every((v) => v.r.takeHome !== null)
      const finals = list.map(({ r }, i): [string, number] => [
        names[i],
        settled ? r.takeHome! : r.value,
      ])
      return {
        title,
        lead: `${s.years}년 뒤 ${settled ? '모두 팔면 받는 돈' : '계좌 평가액'}`,
        answer: gapOf(finals),
        note: settled
          ? '배당세와 양도소득세를 뺀 금액입니다'
          : '배당이 한 해 2,000만원을 넘어 팔기 전 금액으로 비교합니다',
        facts: finals.map(([name, value], i) => [
          `${name} · ${list[i].p.holdings.map((h) => `${nameOf(h.id)} ${h.weight}`).join(' · ')}`,
          money(value),
        ]),
        lines: list.map(({ r }, i) => ({
          color: colors[i],
          points: each(r.path),
        })),
        caption: '평가액',
        ends: ['지금', `${s.years}년 뒤`],
        terms: `처음 ${fmt(s.initial)}만원 · 매월 ${fmt(s.monthly)}만원 · 종목별 수익률은 직접 정한 가정`,
      }
    }
    case 'pension': {
      const p = shared.plan
      const r = runPension(p)
      const nets = r.received.map((y) => y.net)
      const [low, high] = [Math.min(...nets), Math.max(...nets)]
      const varies = high - low > high * 0.01
      const monthly = (n: number) => money(Math.round(n / 12))
      return {
        title: '연금저축 적립',
        lead: `${p.start}세부터 ${p.payout}년 동안 매달 받는 돈`,
        answer: (varies ? '첫해 ' : '') + monthly(nets[0]),
        note:
          '연금소득세를 뺀 금액입니다' +
          (varies ? ` · 해마다 ${monthly(low)}~${monthly(high)}` : ''),
        facts: [
          ['내가 낸 돈', money(r.paid)],
          [`${p.start}세에 모인 돈`, money(r.atStart)],
          ['세금 빼고 받는 총액', money(r.net)],
        ],
        lines: [
          {
            color: blue,
            points: each([
              ...r.rows.map((y) => y.opening),
              r.rows.at(-1)!.closing,
            ]),
          },
        ],
        caption: '계좌 잔액',
        ends: [`${p.age}세`, `${p.start + p.payout}세`],
        terms: `${p.age}세 · ${p.initial ? `처음 ${fmt(p.initial)}만원 · ` : ''}매월 ${fmt(p.monthly)}만원 · ${p.years}년 납입 · 연 ${p.growth}%, 받는 동안 ${p.payoutGrowth}%`,
      }
    }
    case 'split': {
      const s = shared.plan
      const totals = s.items.map((p, i): [string, number] => [
        splitNames[i],
        runSplit(s, p).total,
      ])
      return {
        ...flat,
        title,
        lead: `${s.years}년 동안 넣고 세금까지 낸 돈`,
        answer: gapOf(totals),
        note: '연금저축은 연금으로 나눠 받을 때의 금액입니다',
        facts: totals.map(([name, total], i) => {
          const { pension, isa } = s.items[i]
          return [
            `${name} · 연금 ${pension} · ISA ${isa} · 일반 ${s.monthly - pension - isa}`,
            money(total),
          ]
        }),
        terms: `${s.age}세 · 매월 ${fmt(s.monthly)}만원 · 연 ${s.growth}% · 연금은 ${s.payout}년 동안 받음`,
      }
    }
    case 'harvest': {
      const p = shared.plan
      const { once, each, ...r } = runHarvest(p)
      const more = Math.round(r.more)
      return {
        ...flat,
        title: '250만원 공제 쓰기',
        lead: `${p.years}년 뒤 해마다 공제를 쓴 쪽이`,
        answer: more
          ? `${money(Math.abs(more))} ${more > 0 ? '더' : '덜'}\u00a0남습니다`
          : '같습니다',
        note: '마지막에 한 번 팔 때와 비교했습니다',
        facts: [
          ['마지막에 한 번 팔 때 세금', money(once.tax)],
          ['해마다 공제를 쓸 때 세금', money(each.tax)],
          ['팔고 다시 사는 비용', money(each.fees)],
        ],
        terms: `평가액 ${fmt(p.value)}만원(산 금액 ${fmt(p.cost)}만원) · 매월 ${fmt(p.monthly)}만원 · 연 ${p.growth}% · 비용 ${p.fee}%`,
      }
    }
    case 'goal': {
      const p = shared.plan
      const r = runGoal(p)
      const { months } = r
      return {
        title,
        lead: `${said(p.goal)}이 모이는 때`,
        answer:
          months === null
            ? '아직 닿지 않습니다'
            : months === 0
              ? '이미 모았습니다'
              : dateOf(months),
        note:
          months === null
            ? `${lastAge}세까지 계산한 결과입니다`
            : months === 0
              ? `모아 둔 돈 ${said(p.value)}`
              : `지금부터 ${span(months)} 뒤, ${ageAt(p, months)}세`,
        facts: [
          ['넣은 돈', money(r.paid)],
          grown(r.value - r.paid),
          ['모두 팔면 받는 돈(세후)', money(r.net)],
        ],
        lines: [
          {
            color: paidLine,
            points: each(r.path.map((q) => q.paid)),
            dash: true,
          },
          { color: blue, points: each(r.path.map((q) => q.value)) },
        ],
        caption: '평가액 · 점선은 넣은 돈',
        ends: [`${p.age}세`, `${ageAt(p, r.path.length - 1)}세`],
        terms: `${p.age}세 · 모아 둔 ${fmt(p.value)}만원 · 매월 ${fmt(p.monthly)}만원${raised(p.raise)} · 연 ${p.growth}%`,
      }
    }
    case 'dividend': {
      const p = shared.plan
      const r = runDividend(p)
      const { months } = r
      const over = overLimit(p)
      return {
        title,
        lead: `매달 ${said(p.goal)}을 배당으로 받는 때`,
        answer:
          months === null
            ? '아직 닿지 않습니다'
            : months === 0
              ? '지금 바로'
              : (over ? '빨라야 ' : '') + dateOf(months),
        note:
          (months === null
            ? `${longest}년 동안 계산한 결과입니다`
            : months === 0
              ? '모아 둔 투자금만으로 받을 수 있습니다'
              : `지금부터 ${span(months)} 뒤`) +
          (over ? ' · 소득에 따라 세금이 더 나올 수 있습니다' : ''),
        facts: [
          [over ? '필요한 투자금(적어도)' : '필요한 투자금', money(r.need)],
          ['넣은 돈', money(r.paid)],
          grown(r.value - r.paid),
        ],
        lines: [{ color: blue, points: each(r.path) }],
        caption: '세금 뗀 월 배당',
        ends: ['지금', `${Math.floor((r.path.length - 1) / 12)}년 뒤`],
        terms: `모아 둔 ${fmt(p.value)}만원 · 매월 ${fmt(p.monthly)}만원${raised(p.raise)} · 배당률 ${p.rate}% · 배당 성장 ${p.growth}% · 주가 ${p.price}%`,
      }
    }
  }
}
export const cardText = (c: Card) =>
  [
    `${c.title}. ${c.lead}: ${c.answer}`,
    c.note,
    ...c.facts.map(([name, value]) => `${name} ${value}`),
    c.terms,
  ].join('. ')

export const site = 'longviewbird.soonlio.workers.dev'
const family = 'Inter, "Pretendard Variable", sans-serif'
const [ink, sub, line] = ['#132948', '#566580', '#e1e7f1']
const width = 1080
const pad = 84

function picture(src: string) {
  const image = new Image()
  image.src = src
  return image.decode().then(() => image)
}

/** Draws the card in the browser; nothing is uploaded to make it. */
export async function drawCard(canvas: HTMLCanvasElement, c: Card) {
  const disclaimer = `${policy.year}년 세법과 직접 정한 가정으로 계산했습니다. 전망이나 투자 권유가 아닙니다.`
  const everything =
    cardText(c) +
    c.ends.join('') +
    c.caption +
    disclaimer +
    'Longviewbird' +
    site
  const [mark] = await Promise.all([
    picture('/mark.svg'),
    ...[500, 700].map((w) =>
      document.fonts.load(`${w} 40px ${family}`, everything),
    ),
  ])
  const g = canvas.getContext('2d')!
  const font = (size: number, weight: number) => {
    g.font = `${weight} ${size}px ${family}`
  }
  const room = width - 2 * pad
  /** Breaks at spaces only, like the pages do. */
  const wrap = (text: string, size: number, weight: number) => {
    font(size, weight)
    const rows: string[] = []
    for (const word of text.split(' ')) {
      const longer = rows.length ? `${rows.at(-1)} ${word}` : word
      if (rows.length && g.measureText(longer).width <= room)
        rows[rows.length - 1] = longer
      else rows.push(word)
    }
    return rows
  }
  let size = 92
  let answer = wrap(c.answer, size, 700)
  while (
    size > 48 &&
    (answer.length > 2 || answer.some((r) => g.measureText(r).width > room))
  )
    answer = wrap(c.answer, (size -= 4), 700)
  const note = wrap(c.note, 34, 500)
  // Each condition stays on one line.
  const terms = wrap(
    c.terms
      .split(' · ')
      .map((t) => t.replaceAll(' ', '\u00a0'))
      .join(' · '),
    30,
    500,
  )
  const last = wrap(disclaimer, 26, 500)
  const chart = c.lines.length ? 330 : 0
  const height =
    188 +
    50 +
    answer.length * size * 1.25 +
    26 +
    note.length * 48 +
    34 +
    (chart && chart + 70) +
    c.facts.length * 74 +
    40 +
    terms.length * 44 +
    34 +
    last.length * 38 +
    66
  canvas.width = width
  canvas.height = Math.round(height)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, width, height)
  g.fillStyle = '#f1f6ff'
  g.fillRect(0, 0, width, 124)
  const write = (
    text: string,
    y: number,
    px: number,
    weight: number,
    color: string,
    x = pad,
    align: CanvasTextAlign = 'left',
    most?: number,
  ) => {
    font(px, weight)
    g.fillStyle = color
    g.textAlign = align
    g.fillText(text, x, y, most)
  }
  g.drawImage(mark, pad, 36, 52, 52)
  write('Longviewbird', 74, 36, 700, ink, pad + 66)
  write(c.title, 74, 30, 500, sub, width - pad, 'right')
  let y = 206
  write(c.lead, y, 38, 500, sub)
  y += 26
  for (const row of answer)
    write(row, (y += size * 1.25) - size * 0.25, size, 700, ink)
  y += 22
  for (const row of note) write(row, (y += 48) - 8, 34, 500, sub)
  y += 34
  if (chart) {
    const peak = Math.max(
      1,
      ...c.lines.flatMap((l) => l.points.map((q) => q[1])),
    )
    for (const [n, l] of c.lines.entries()) {
      const end = Math.max(1, l.points.at(-1)![0])
      g.beginPath()
      for (const [at, value] of l.points)
        g.lineTo(
          pad + (room * at) / end,
          y + chart - ((chart - 8) * value) / peak,
        )
      g.strokeStyle = l.color
      g.lineWidth = l.dash ? 4 : 6
      g.lineJoin = 'round'
      g.setLineDash(l.dash ? [14, 12] : [])
      g.stroke()
      if (
        n === c.lines.length - 1 &&
        c.lines.filter((v) => !v.dash).length === 1
      ) {
        g.lineTo(pad + room, y + chart)
        g.lineTo(pad, y + chart)
        g.fillStyle = l.color + '1f'
        g.fill()
      }
    }
    g.setLineDash([])
    g.fillStyle = '#a9b5c9'
    g.fillRect(pad, y + chart, room, 2)
    y += chart
    write(c.ends[0], y + 42, 28, 500, sub)
    write(c.ends[1], y + 42, 28, 500, sub, width - pad, 'right')
    write(c.caption, y + 42, 28, 500, sub, width / 2, 'center')
    y += 70
  }
  c.facts.forEach(([name, value], i) => {
    g.fillStyle = line
    g.fillRect(pad, y, room, 2)
    font(38, 700)
    const taken = g.measureText(value).width
    const named = c.facts.length > 1 && /^[ABC] · /.test(name)
    write(
      name,
      y + 49,
      32,
      500,
      named ? colors[i] : sub,
      pad,
      'left',
      room - taken - 24,
    )
    write(value, y + 50, 38, 700, ink, width - pad, 'right')
    y += 74
  })
  g.fillStyle = line
  g.fillRect(pad, y, room, 2)
  y += 40
  for (const row of terms) write(row, (y += 44) - 14, 30, 500, sub)
  y += 34
  for (const row of last) write(row, (y += 38) - 12, 26, 500, sub)
  write(site, y + 34, 26, 700, '#2059e1')
}

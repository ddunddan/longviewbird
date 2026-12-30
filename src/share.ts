import {
  accountOf,
  fmt,
  fxLabel,
  label,
  someKorean,
  type Plan,
} from './demo.ts'
import type { LifeEvent } from './life.ts'
import {
  kindName,
  readConditions,
  readPlan,
  type Kind,
  type Plans,
} from './keep.ts'
import { nameOf, names } from './portfolio.ts'
import { splitNames, type Share } from './split.ts'
import { keys, questions } from './tax.ts'

/** Everything that can be shared; `plan` is the simulator itself. */
export type Shares = Plans & { plan: Plan }
export type ShareKind = keyof Shares
export type Shared = {
  [K in ShareKind]: { kind: K; plan: Shares[K] }
}[ShareKind]
export const shareName: Record<ShareKind, string> = {
  ...kindName,
  portfolio: '포트폴리오 비교',
  plan: '투자 시뮬레이터',
}
/** Longer than any plan these screens accept. */
const longest = 20_000

const read = (kind: ShareKind, raw: unknown) =>
  kind === 'plan'
    ? (readConditions([raw])[0] ?? null)
    : readPlan(kind as Kind, raw)

function encode(text: string) {
  const bytes = new TextEncoder().encode(text)
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
function decode(text: string) {
  const raw = atob(text.replaceAll('-', '+').replaceAll('_', '/'))
  return new TextDecoder('utf-8', { fatal: true }).decode(
    Uint8Array.from(raw, (c) => c.charCodeAt(0)),
  )
}

/**
 * The conditions behind the # of the address. Browsers never send that part to
 * a server, so only the people who get the link can read it.
 */
export function shareHash({ kind, plan }: Shared) {
  const clean = read(kind, plan)
  if (!clean) throw Error('계산할 수 없는 조건은 공유하지 않습니다.')
  return `#${kind}?s=${encode(JSON.stringify(clean))}`
}

/** What a link holds, or only its screen when the rest cannot be read. */
export function readShare(
  hash: string,
): Shared | { kind: ShareKind; plan: null } | null {
  const [, name, text] = /^#(\w+)\?s=(.*)$/s.exec(hash) ?? []
  if (name === undefined) return null
  if (!Object.hasOwn(shareName, name)) return { kind: 'plan', plan: null }
  const kind = name as ShareKind
  let plan = null
  try {
    if (text.length <= longest)
      // Some messengers add their own parameters or escape the text.
      plan = read(
        kind,
        JSON.parse(decode(decodeURIComponent(text).split(/[&?#]/)[0])),
      )
  } catch {
    // Cut off or changed on the way.
  }
  return { kind, plan } as Shared | { kind: ShareKind; plan: null }
}

const man = (n: number) => fmt(n) + '만원'
const deposits = (p: { monthly: number; raise: number }) =>
  man(p.monthly) + (p.raise ? `, 매년 ${p.raise}% 늘림` : '')
const credit = {
  low: '15% (총급여 5,500만원 이하)',
  high: '12% (총급여 5,500만원 초과)',
  none: '받지 않음',
}
const routes: Record<Share['route'], string> = {
  keep: '',
  renew: ', ISA는 3년마다 새로 가입',
  pension: ', ISA는 3년마다 연금저축으로 옮김',
}
const yes = (v: boolean) => (v ? '예' : '아니오')
function eventText(e: LifeEvent) {
  switch (e.kind) {
    case 'out':
      return `${man(e.amount)} 씀`
    case 'in':
      return `${man(e.amount)} 들어옴`
    case 'monthly':
      return `월 투자를 ${man(e.amount)}으로`
    case 'pause':
      return `월 투자를 ${e.amount}년 쉼`
    case 'income':
      return `${e.years}년 동안 월 ${man(e.amount)} 받음`
  }
}

/** Every value inside a link, in words, for the sender to check first. */
export function contents({ kind, plan: p }: Shared): [string, string][] {
  switch (kind) {
    case 'plan': {
      const { detail: d } = p
      return [
        [
          '종목',
          p.holdings.map((h) => `${label(h.id)} ${h.weight}%`).join(', '),
        ],
        ...(someKorean(p)
          ? ([['계좌', accountOf(p)]] as [string, string][])
          : []),
        ['처음 넣는 돈', man(p.initial)],
        ['매월 투자', man(p.monthly)],
        ['투자 기간', p.years + '년'],
        ['보는 화면', p.future ? '미래 가정' : '가상 과거'],
        ['간편 연 수익률', p.rate + '%'],
        ['가상 과거 환율', p.fixed ? '고정' : '변동'],
        ...(d
          ? ([
              ['상세 기간', d.years + '년'],
              ['상세 환율', fxLabel(d)],
              [
                '종목별 가격·배당',
                Object.entries(d.rates)
                  .map(([id, r]) => `${label(id)} ${r.price}%·${r.dividend}%`)
                  .join(', '),
              ],
            ] as [string, string][])
          : []),
        [
          '세금 조건',
          p.tax === 'standard'
            ? '기본 가정'
            : p.tax === 'excluded'
              ? '추정하지 않음'
              : keys
                  .map((k) => {
                    const a = p.checks?.[k]
                    return `${questions[k][1]} ${a === 'yes' ? '예' : a === 'no' ? '아니오' : '모름'}`
                  })
                  .join(', '),
        ],
      ]
    }
    case 'fire':
    case 'life':
      return [
        ['지금 나이', p.age + '세'],
        ['모아 둔 투자금', man(p.initial)],
        ['매월 투자', deposits(p)],
        ['연 수익률', `${p.growth}%, 그만둔 뒤 ${p.after}%`],
        ['매달 쓸 돈', man(p.spend)],
        ['연금 등 월 수입', `${man(p.income)}, ${p.incomeAge}세부터`],
        ...('rate' in p
          ? ([['연 인출률', p.rate + '%']] as [string, string][])
          : ([
              ['은퇴 나이', p.retire + '세'],
              ...p.events.map((e) => [
                `${e.age}세 ${e.name.trim() || '이름 없는 사건'}`,
                eventText(e),
              ]),
            ] as [string, string][])),
      ]
    case 'portfolio':
      return [
        ['처음 넣는 돈', man(p.initial)],
        ['매월 투자', man(p.monthly)],
        ['투자 기간', p.years + '년'],
        ...p.items.map((item, i): [string, string] => [
          `포트폴리오 ${names[i]}`,
          item.holdings.map((h) => `${nameOf(h.id)} ${h.weight}%`).join(', ') +
            (item.rebalance ? ', 해마다 비중 맞춤' : ''),
        ]),
        ...Object.entries(p.rates).map(([id, r]): [string, string] => [
          `${nameOf(id)} 가정`,
          `가격 ${r.price}%, 배당·이자 ${r.dividend}%, 하락 ${r.drop}%`,
        ]),
      ]
    case 'pension':
      return [
        ['지금 나이', p.age + '세'],
        ['처음 넣는 돈', man(p.initial)],
        ['매월 납입', man(p.monthly)],
        ['납입 기간', p.years + '년'],
        ['연 수익률', `${p.growth}%, 받는 동안 ${p.payoutGrowth}%`],
        ['받는 때', `${p.start}세부터 ${p.payout}년`],
        ['세액공제', credit[p.credit]],
        ['돌려받은 세금 재납입', yes(p.reinvest)],
      ]
    case 'split':
      return [
        ['지금 나이', p.age + '세'],
        ['매월 넣는 돈', man(p.monthly)],
        ['넣는 기간', p.years + '년'],
        ['연 수익률', p.growth + '%'],
        ['세액공제', credit[p.credit]],
        ['ISA', p.isa === 'basic' ? '일반형' : '서민형'],
        ['해마다 250만원 공제 쓰기', yes(p.harvest)],
        ['돌려받은 세금 다시 투자', yes(p.reinvest)],
        ['연금 받는 기간', p.payout + '년'],
        ...p.items.map((v, i): [string, string] => [
          `방법 ${splitNames[i]}`,
          `연금저축 ${man(v.pension)}, ISA ${man(v.isa)}${routes[v.route]}`,
        ]),
      ]
    case 'harvest':
      return [
        ['지금 평가액', man(p.value)],
        ['산 금액', man(p.cost)],
        ['매월 투자', man(p.monthly)],
        ['투자 기간', p.years + '년'],
        ['연 수익률', p.growth + '%'],
        ['다시 사는 비용', p.fee + '%'],
      ]
    case 'goal':
      return [
        ['목표 금액', man(p.goal)],
        ['지금 나이', p.age + '세'],
        ['모아 둔 돈', man(p.value)],
        ['매월 투자', deposits(p)],
        ['연 수익률', p.growth + '%'],
      ]
    case 'dividend':
      return [
        ['받고 싶은 월 배당', man(p.goal)],
        ['배당을 받는 ETF', p.place === 'us' ? '미국 상장' : '국내 상장 해외'],
        ['모아 둔 투자금', man(p.value)],
        ['매월 투자', deposits(p)],
        ['지금 배당률', p.rate + '%'],
        ['배당 성장률', p.growth + '%'],
        ['주가 상승률', p.price + '%'],
      ]
  }
}

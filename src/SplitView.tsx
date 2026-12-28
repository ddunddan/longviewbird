import { useMemo, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import { AccountTabs } from './AccountTabs'
import { shortWon } from './AgeChart'
import { cell, colors, dots, money } from './compare'
import { fmt } from './demo'
import { Field } from './Field'
import { RateGuide } from './RateGuide'
import {
  runSplit,
  shareIssue,
  splitIssue,
  splitNames as names,
  splitPolicy,
  type Route,
  type Share,
  type Split,
  type SplitResult,
} from './split'
import { policy } from './tax'
import './accounts.css'
import './pension.css'
import './fire.css'
import './portfolio.css'

const routes: Record<Route, string> = {
  keep: '끝까지 그대로 두기',
  renew: '3년마다 새로 가입하기',
  pension: '3년마다 연금저축으로 옮기기',
}
const shortRoute = {
  keep: '',
  renew: ' · 3년마다 새로',
  pension: ' · 3년마다 연금으로',
}
const typed = (n: number) => (Number.isFinite(n) ? n : 0)
const describe = (s: Split, p: Share) =>
  `연금저축\u00a0${typed(p.pension)} · ISA\u00a0${typed(p.isa)} · 일반\u00a0${Math.max(0, typed(s.monthly - p.pension - p.isa))}` +
  (p.isa ? shortRoute[p.route] : '')

type Result = {
  at: number
  name: string
  color: string
  dot: string
  p: Share
  r: SplitResult
}

export function SplitView({
  bar,
  s,
  set,
  reset,
  join,
  go,
}: {
  bar: ReactNode
  s: Split
  set: (s: Split) => void
  reset: () => void
  /** Hands one split to the life timeline, or null when it is full. */
  join: ((p: Share, name: string) => void) | null
  go: (hash: string) => void
}) {
  const [selected, select] = useState(1)
  const at = Math.min(selected, s.items.length - 1)
  const [open, expand] = useState(
    () => window.matchMedia('(min-width: 901px)').matches,
  )
  const issue = splitIssue(s)
  const all = useMemo(
    () =>
      s.items.map((p, i) => ({
        at: i,
        name: names[i],
        color: colors[i],
        dot: dots[i],
        p,
        r: splitIssue(s) || shareIssue(s, p) ? null : runSplit(s, p),
      })),
    [s],
  )
  const list = all.filter((v): v is Result => !!v.r)
  const broken = all.filter((v) => !v.r)
  const edit = (i: number) => {
    select(i)
    expand(true)
    document.querySelector('.accountInputs')?.scrollIntoView({ block: 'start' })
  }
  return (
    <main id="main" className="accountView pensionView">
      <AccountTabs current="#split" go={go} />
      <div className="accountTitle">
        <h1>계좌 나눠 담기</h1>
        <p>
          매달 넣는 돈을 연금저축, ISA, 일반계좌에 어떻게 나누느냐에 따라 세금
          낸 뒤 금액이 얼마나 달라지는지 비교합니다.
        </p>
        <span>{policy.year}년 세법 · 직접 정한 수익률</span>
      </div>
      {bar}
      <div className="accountLayout">
        <Editor
          s={s}
          set={set}
          at={at}
          select={select}
          open={open}
          expand={expand}
          reset={() => {
            reset()
            select(1)
          }}
        />
        <div className="accountResults">
          {(issue || broken.length > 0) && (
            <section className="accountPanel surface">
              <h2>조건을 확인해 주세요</h2>
              {issue ? (
                <p role="alert">{issue}</p>
              ) : (
                broken.map((v) => (
                  <p key={v.name}>
                    {v.name}: {shareIssue(s, v.p)}
                  </p>
                ))
              )}
              {!open && (
                <button onClick={() => edit(broken[0]?.at ?? at)}>
                  나눌 금액 열기
                </button>
              )}
            </section>
          )}
          {list.length > 0 && (
            <Results s={s} set={set} list={list} edit={edit} join={join} />
          )}
          <Basis />
        </div>
      </div>
    </main>
  )
}

function Editor({
  s,
  set,
  at,
  select,
  open,
  expand,
  reset,
}: {
  s: Split
  set: (s: Split) => void
  at: number
  select: (i: number) => void
  open: boolean
  expand: (v: boolean) => void
  reset: () => void
}) {
  const p = s.items[at]
  const problem = shareIssue(s, p)
  const change = (next: Partial<Share>) =>
    set({
      ...s,
      items: s.items.map((v, i) => (i === at ? { ...v, ...next } : v)),
    })
  return (
    <details
      className="accountInputs surface"
      open={open}
      onToggle={(e) => expand(e.currentTarget.open)}
    >
      <summary>
        <SlidersHorizontal size={17} />
        나눌 금액과 조건
        <ChevronDown size={17} />
      </summary>
      <div className="accountFields">
        <h2>모두 같은 조건</h2>
        <div className="accountPair">
          <Field
            name="지금 나이"
            unit="세"
            value={s.age}
            update={(age) => set({ ...s, age })}
          />
          <Field
            name="넣는 기간"
            unit="년"
            value={s.years}
            update={(years) => set({ ...s, years })}
          />
        </div>
        <div className="accountPair">
          <Field
            name="매월 넣는 돈"
            unit="만원"
            value={s.monthly}
            update={(monthly) => set({ ...s, monthly })}
          />
          <Field
            name="연 수익률"
            unit="%"
            value={s.growth}
            update={(growth) => set({ ...s, growth })}
          />
        </div>
        <RateGuide dividends={false} pension />
        <h2>어떻게 나눌까요</h2>
        <div className="folioTabs">
          <div className="seg" role="group" aria-label="고칠 방법">
            {s.items.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === at}
                onClick={() => select(i)}
              >
                {names[i]}
              </button>
            ))}
          </div>
          {s.items.length < names.length && (
            <button
              type="button"
              onClick={() => {
                set({ ...s, items: [...s.items, { ...p }] })
                select(s.items.length)
              }}
            >
              <Plus size={15} />
              추가
            </button>
          )}
        </div>
        <div className="accountPair">
          <Field
            name={`${names[at]} 연금저축`}
            unit="만원"
            value={p.pension}
            update={(pension) => change({ pension })}
          />
          <Field
            name={`${names[at]} ISA`}
            unit="만원"
            value={p.isa}
            update={(isa) => change({ isa })}
          />
        </div>
        {problem ? (
          <p role="alert">{problem}</p>
        ) : (
          <p>
            나머지 {fmt(Math.max(0, typed(s.monthly - p.pension - p.isa)))}
            만원은 일반계좌에 넣습니다.
          </p>
        )}
        {p.isa > 0 && (
          <label>
            {names[at]} ISA 3년이 지나면
            <select
              value={p.route}
              onChange={(e) => change({ route: e.target.value as Route })}
            >
              {Object.entries(routes).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        {s.items.length > 1 && (
          <button
            type="button"
            onClick={() => {
              set({ ...s, items: s.items.filter((_, i) => i !== at) })
              select(Math.max(0, at - 1))
            }}
          >
            {names[at]} 빼기
          </button>
        )}
        <h2>세금 조건</h2>
        <label>
          연금저축 세액공제
          <select
            value={s.credit}
            onChange={(e) =>
              set({ ...s, credit: e.target.value as Split['credit'] })
            }
          >
            <option value="low">총급여 5,500만원 이하 · 15%</option>
            <option value="high">총급여 5,500만원 초과 · 12%</option>
            <option value="none">받지 않음</option>
          </select>
        </label>
        <label>
          ISA 종류
          <select
            value={s.isa}
            onChange={(e) => set({ ...s, isa: e.target.value as Split['isa'] })}
          >
            <option value="basic">일반형 · 이익 200만원까지 비과세</option>
            <option value="preferred">
              서민·농어민형 · 이익 400만원까지 비과세
            </option>
          </select>
        </label>
        <Field
          name="연금을 나눠 받는 기간"
          unit="년"
          value={s.payout}
          update={(payout) => set({ ...s, payout })}
        />
        <label className="accountCheck">
          <input
            type="checkbox"
            checked={s.reinvest}
            onChange={(e) => set({ ...s, reinvest: e.target.checked })}
          />
          돌려받은 세금도 일반계좌에 넣기
        </label>
        <label className="accountCheck">
          <input
            type="checkbox"
            checked={s.harvest}
            onChange={(e) => set({ ...s, harvest: e.target.checked })}
          />
          일반계좌는 해마다 250만원 공제 쓰기
        </label>
        <button type="button" onClick={reset}>
          <RotateCcw size={15} />
          예시로 초기화
        </button>
      </div>
    </details>
  )
}

function Title({
  v,
}: {
  v: Pick<Result, 'name' | 'color' | 'dot'> & { text?: string }
}) {
  return (
    <h3>
      <span style={{ color: v.color }}>
        <span aria-hidden="true">{v.dot}</span> {v.name}
      </span>{' '}
      {v.text && <small>{v.text}</small>}
    </h3>
  )
}

/** Fewest payout years that keep every split under the low-tax limit. */
function longerPayout(s: Split) {
  for (let payout = s.payout + 1; payout <= 40; payout++)
    if (s.items.every((p) => !runSplit({ ...s, payout }, p).pension.over))
      return payout
  return null
}

function Results({
  s,
  set,
  list,
  edit,
  join,
}: {
  s: Split
  set: (s: Split) => void
  list: Result[]
  edit: (i: number) => void
  join: ((p: Share, name: string) => void) | null
}) {
  const end = s.age + s.years
  const ranked = [...list].sort((a, b) => b.r.total - a.r.total)
  const gap = Math.round(ranked[0].r.total) - Math.round(ranked.at(-1)!.r.total)
  const peak = Math.max(...list.map((v) => v.r.total))
  const over = list.filter((v) => v.r.pension.over)
  const longer = useMemo(
    () =>
      list.length === s.items.length && list.some((v) => v.r.pension.over)
        ? longerPayout(s)
        : null,
    [s],
  )
  const spans = useMemo(
    () =>
      [...new Set([10, 20, 30, s.years])]
        .sort((a, b) => a - b)
        .map((years) => ({
          years,
          totals: list.map((v) => runSplit({ ...s, years }, v.p).total),
        })),
    [s],
  )
  const locked = list.filter((v) => v.r.pension.net > 0)
  const wait = Math.max(0, ...locked.map((v) => v.r.pension.start - end))
  const row = (
    label: string,
    value: (r: SplitResult) => number,
    text: (n: number) => string = cell,
  ) =>
    list.some((v) => value(v.r) > 0) && (
      <tr>
        <th scope="row">{label}</th>
        {list.map((v) => (
          <td key={v.name}>{value(v.r) ? text(value(v.r)) : '—'}</td>
        ))}
      </tr>
    )
  return (
    <>
      <section className="accountPanel surface pensionStarts folioTop">
        <h2>{s.years}년 동안 넣고 세금까지 낸 돈</h2>
        <p className="pensionGap">
          {list.length < 2 ? (
            '방법을 하나 더 만들면 차이를 비교합니다.'
          ) : gap ? (
            <>
              이 가정에서는 {ranked[0].name}가 {ranked.at(-1)!.name}보다{' '}
              <b>{money(gap)} 더 남습니다.</b>
            </>
          ) : (
            '이 가정에서는 결과가 모두 같습니다.'
          )}
        </p>
        <ul>
          {list.map((v) => (
            <li key={v.name}>
              <Title v={{ ...v, text: describe(s, v.p) }} />
              <b>{money(v.r.total)}</b>
              <div className="pensionBar" aria-hidden="true">
                <i style={{ width: (100 * v.r.ready) / peak + '%' }} />
                {v.r.pension.net > 0 && (
                  <i style={{ width: (100 * v.r.pension.net) / peak + '%' }} />
                )}
              </div>
              <span>
                <span className="pensionOwn">
                  {end}세에 쓸 수 있는 돈 {shortWon(v.r.ready)}원
                </span>
                {v.r.pension.net > 0 && (
                  <span className="pensionGrown">
                    연금으로 받는 돈 {shortWon(v.r.pension.net)}원
                  </span>
                )}
              </span>
              <button
                className="link"
                aria-label={`금액 바꾸기: ${v.name}`}
                onClick={() => edit(v.at)}
              >
                <Pencil size={14} />
                금액 바꾸기
              </button>
            </li>
          ))}
        </ul>
        <p>
          모두 매월 {fmt(s.monthly)}만원씩, 합쳐서{' '}
          {shortWon(list[0].r.totalPaid)}원을 넣습니다. 연금저축에서 돌려받은
          세금은 {end}세에 쓸 수 있는 돈에 넣었습니다. 지금 물가가 아니라 그때의
          금액입니다.
        </p>
        {over.length > 0 && (
          <div className="accountDiff pensionOver" role="status">
            <p>
              <b>
                {over.map((v) => v.name).join(', ')}는 연금이 한 해 1,500만원을
                넘습니다.
              </b>{' '}
              넘는 해에는 3.3~5.5%가 아니라 16.5% 세금을 낸다고 계산했습니다.
            </p>
            {longer && (
              <button onClick={() => set({ ...s, payout: longer })}>
                {longer}년 동안 나눠 받아 세금 줄이기
              </button>
            )}
          </div>
        )}
      </section>
      <section className="accountPanel surface">
        <h2>계좌별로 보면</h2>
        <div className="table folioTable">
          <table>
            <thead>
              <tr>
                <td />
                {list.map((v) => (
                  <th key={v.name} scope="col" style={{ color: v.color }}>
                    <span aria-hidden="true">{v.dot}</span> {v.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row('일반계좌(세후)', (r) => r.general.net)}
              {row('ISA(세후)', (r) => r.isa.net)}
              {row('돌려받은 세금', (r) => r.refunds)}
              {row('연금저축(세후)', (r) => r.pension.net)}
              {row('월 연금(세후)', (r) => r.pension.monthly)}
              {row(
                '연금 받기 시작',
                (r) => (r.pension.net > 0 ? r.pension.start : 0),
                (n) => n + '세',
              )}
              {row('낸 세금 합계', (r) => r.taxes)}
            </tbody>
          </table>
        </div>
        <p>
          단위는 원입니다.
          {s.reinvest &&
            ' 돌려받은 세금은 다시 일반계좌에 넣어, 일반계좌 금액에도 들어 있습니다.'}
          {list
            .filter((v) => v.r.full !== null)
            .map(
              (v) =>
                ` ${v.name}의 ISA는 ${Math.ceil(v.r.full! / 12)}년째에 한도 1억원이 차서 그다음 돈은 일반계좌로 갑니다.`,
            )
            .join('')}
          {list
            .filter((v) => v.r.moved > 0)
            .map(
              (v) =>
                ` ${v.name}는 ISA에서 연금저축으로 ${shortWon(v.r.moved)}원을 옮깁니다.`,
            )
            .join('')}
        </p>
      </section>
      <section className="accountPanel surface">
        <h2>넣는 기간이 달라지면</h2>
        <div className="table folioTable">
          <table>
            <thead>
              <tr>
                <td />
                {list.map((v) => (
                  <th key={v.name} scope="col" style={{ color: v.color }}>
                    <span aria-hidden="true">{v.dot}</span> {v.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {spans.map(({ years, totals }) => (
                <tr key={years}>
                  <th scope="row">
                    {years}년{years === s.years && ' (지금 조건)'}
                  </th>
                  {totals.map((n, i) => (
                    <td key={i}>{cell(n)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          다른 조건은 그대로 두고 넣는 기간만 바꿔, 세금까지 낸 돈을 비교합니다.
        </p>
      </section>
      <section className="accountPanel surface">
        <h2>돈을 꺼낼 수 있는 때</h2>
        {wait > 0 && (
          <div className="accountDiff" role="status">
            <p>
              <b>
                {end}세에 넣기를 마쳐도 연금저축은 {end + wait}세부터 받을 수
                있습니다.
              </b>{' '}
              그 전에 쓸 돈은 일반계좌나 ISA에 있어야 합니다.
            </p>
          </div>
        )}
        <dl className="conversionList splitWhen">
          <div>
            <dt>
              일반계좌
              <small>
                언제든 팔아 쓸 수 있습니다. 한 해 이익이 250만원을 넘으면 넘는
                만큼에 22%를 냅니다.
              </small>
            </dt>
          </div>
          <div>
            <dt>
              ISA
              <small>
                넣은 원금까지는 중간에 뺄 수 있지만, 뺀 만큼 한도가 되살아나지
                않습니다. 3년이 되기 전에 해지하면 세금 혜택이 사라집니다.
              </small>
            </dt>
          </div>
          <div>
            <dt>
              연금저축
              <small>
                만 55세가 넘고 가입한 지 5년이 지나야 연금으로 받습니다. 먼저
                꺼내면 세액공제를 받은 돈과 이익에 16.5%를 냅니다.
              </small>
            </dt>
          </div>
        </dl>
      </section>
      {join && (
        <section className="accountPanel surface">
          <h2>인생 타임라인으로 이어 보기</h2>
          <p>
            연금저축은 매달 받는 돈으로, 나머지는 월 투자로 넣습니다. 100세까지
            이어지는지 확인해 보세요.
          </p>
          <div className="splitJoin">
            {list.map((v) => (
              <button
                key={v.name}
                aria-label={`${v.name}로 이어 보기`}
                onClick={() => join(v.p, v.name)}
              >
                <span style={{ color: v.color }}>
                  <span aria-hidden="true">{v.dot}</span> {v.name}
                </span>
                로 이어 보기
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

function Basis() {
  return (
    <details className="surface accountNotes">
      <summary>
        계산 가정과 근거
        <ChevronDown size={16} />
      </summary>
      <div>
        <p>
          {splitPolicy} · 2026-12-26 확인. {policy.year}년 세법이 끝까지
          그대로라고 가정합니다. 직접 정한 금액을 비교하며, 어떤 방법이 더
          낫다고 권하는 화면이 아닙니다.
        </p>
        <h3>같은 수익률</h3>
        <p>
          세 계좌 모두 월말에 돈을 넣고 같은 수익률로 자랍니다. 일반계좌는 미국
          상장 ETF, 연금저축과 ISA는 비슷한 지수를 따르는 국내 상장 ETF를 산다고
          봅니다. 배당과 보수, 수수료, 환전 비용은 따로 계산하지 않습니다.
        </p>
        <h3>일반계좌</h3>
        <p>
          마지막에 모두 팔고, 이익에서 250만원을 뺀 나머지에 22%를 냅니다.
          ‘해마다 공제 쓰기’를 고르면 매년 말 이익 250만원어치를 비용 없이 팔고
          다시 산다고 계산합니다.
        </p>
        <h3>ISA</h3>
        <p>
          한 해 2,000만원, 모두 1억원까지 넣고 넘는 돈은 일반계좌로 보냅니다.
          이익 200만원(서민·농어민형 400만원)까지 세금이 없고 나머지에 9.9%를
          냅니다. 3년마다 새로 가입하면 그해 한도까지 다시 넣고 남은 돈은
          일반계좌에 둡니다. 마지막 계약도 3년을 채우도록 맞춥니다. 직전 3년 중
          한 해라도 이자·배당이 2,000만원을 넘어 종합과세 대상이었다면 가입할 수
          없습니다.
        </p>
        <h3>연금저축</h3>
        <p>
          한 해 600만원까지 15%나 12%를 이듬해 3월에 돌려받습니다. 낼 소득세가
          그만큼 있어야 합니다. 지방소득세 공제는 2026년 말로 끝나 넣지
          않았습니다. ISA에서 옮긴 돈은 10%, 최대 300만원까지 공제 한도를 더
          줍니다. 연금은 넣기를 마친 금액을 정한 기간에 똑같이 나눠 받고, 그동안
          더 불어나지 않는다고 봅니다. 그래야 세 계좌를 같은 시점에서 비교할 수
          있습니다. 받는 동안의 수익까지 보려면 연금저축 적립을 쓰세요.
        </p>
        <div className="accountSources">
          <a href="https://www.law.go.kr/법령/조세특례제한법/제91조의18">
            ISA 과세특례
          </a>
          <a href="https://www.law.go.kr/법령/소득세법/제59조의3">
            연금계좌 세액공제
          </a>
          <a href="https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=13452&nttSn=1350977">
            해외주식 세금
          </a>
        </div>
      </div>
    </details>
  )
}

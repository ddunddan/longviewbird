import { useState } from 'react'
import { Check, Copy, MessageCircle, Send } from 'lucide-react'
import { version } from '../package.json'
import { tabNames } from './AccountTabs'

export const release = version.replace(/\.0$/, '')

const kinds = ['막혔어요', '이해가 안 돼요', '숫자가 이상해요', '바라는 점']

/** Only the screen's name. A shared link's conditions stay out of it. */
const screenName = (route: string) =>
  tabNames[route] ??
  (route === '#daily'
    ? '일별 분석'
    : route === '#risk'
      ? '하락 분석'
      : route === '#portfolio'
        ? '포트폴리오 비교'
        : route.startsWith('#themes')
          ? '테마 탐색'
          : '투자 시뮬레이터')

const first = (names: [RegExp, string][], fallback: string) =>
  names.find(([pattern]) => pattern.test(navigator.userAgent))?.[1] ?? fallback
const device = () =>
  first(
    [
      [/iPhone/, 'iPhone'],
      [/iPad/, 'iPad'],
      [/Android/, 'Android'],
      [/Macintosh/, 'Mac'],
      [/Windows/, 'Windows'],
    ],
    '기타 기기',
  )
const browser = () =>
  first(
    [
      [/KAKAOTALK/i, '카카오톡 안에서 열림'],
      [/NAVER\(/, '네이버 앱 안에서 열림'],
      [/SamsungBrowser/, '삼성 인터넷'],
      [/Edg/, 'Edge'],
      [/Firefox|FxiOS/, 'Firefox'],
      [/Chrome|CriOS/, 'Chrome'],
      [/Safari/, 'Safari'],
    ],
    '기타 브라우저',
  )

// Kept until reload, so a tester can close the sheet to look at the screen.
let draft = { kind: kinds[0], text: '' }

/** There is no server to send to: the tester passes the note on. */
export function FeedbackSheet({ route }: { route: string }) {
  const [note, setNote] = useState(draft)
  const [state, say] = useState<'copied' | 'manual'>()
  const change = (next: Partial<typeof draft>) => {
    draft = { ...note, ...next }
    setNote(draft)
    say(undefined)
  }
  const facts = [
    screenName(route),
    'v' + release,
    device(),
    browser(),
    `${innerWidth}×${innerHeight}`,
  ].join(' · ')
  const message = `[롱뷰버드 의견] ${note.kind}\n${note.text.trim()}\n\n${facts}`
  const empty = !note.text.trim()
  const can = !!navigator.share
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      draft = { kind: kinds[0], text: '' }
      say('copied')
    } catch {
      say('manual')
    }
  }
  return (
    <div className="notes feedback">
      <p>
        쓴 내용은 자동으로 전송되지 않습니다. 링크를 보내 준 사람에게 카카오톡
        등으로 전해 주세요.
      </p>
      <fieldset>
        <legend>어떤 의견인가요?</legend>
        {kinds.map((kind) => (
          <label key={kind}>
            <input
              type="radio"
              name="kind"
              checked={note.kind === kind}
              onChange={() => change({ kind })}
            />
            {kind}
          </label>
        ))}
      </fieldset>
      <label className="feedbackText" htmlFor="feedback-text">
        내용
      </label>
      <textarea
        id="feedback-text"
        rows={5}
        maxLength={1000}
        placeholder="무엇을 하려다가 어떻게 됐나요?"
        value={note.text}
        onChange={(e) => change({ text: e.target.value })}
      />
      <p>
        함께 적히는 정보: {facts}
        <br />
        계산에 넣은 금액과 나이는 적히지 않습니다. 실제 보유액이나 계좌번호는
        쓰지 말아 주세요.
      </p>
      <div className="feedbackWays">
        {can && (
          <button
            className="primary"
            disabled={empty}
            onClick={() =>
              // Closing the menu without choosing an app is not an error.
              navigator.share({ text: message }).catch(() => {})
            }
          >
            <Send size={16} />
            앱으로 보내기
          </button>
        )}
        <button
          className={can ? undefined : 'primary'}
          disabled={empty}
          onClick={copy}
        >
          {state === 'copied' ? <Check size={16} /> : <Copy size={16} />}
          내용 복사
        </button>
      </div>
      <p role="status">
        {state === 'copied'
          ? '복사했습니다. 카카오톡 대화창에 붙여 넣어 주세요.'
          : state === 'manual' &&
            '자동으로 복사하지 못했습니다. 아래 내용을 직접 복사해 주세요.'}
      </p>
      {state === 'manual' && (
        <textarea
          readOnly
          rows={6}
          aria-label="보낼 내용"
          value={message}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  )
}

/** The way in, at the end of every screen. */
export function FeedbackLine({ open }: { open: () => void }) {
  return (
    <aside className="feedbackLine" aria-label="의견 보내기">
      써 보니 어떠셨나요?
      <button onClick={open}>
        <MessageCircle size={16} aria-hidden="true" />
        의견 보내기
      </button>
    </aside>
  )
}

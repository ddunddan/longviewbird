import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Download, Share2 } from 'lucide-react'
import { cardOf, cardText, drawCard, site } from './card'
import { download } from './download'
import { today } from './keep'
import { contents, shareHash, type Shared } from './share'

/** The old address keeps working, but new links should not spread it. */
const home = () =>
  location.hostname.startsWith('longview-invest-simulator.')
    ? `https://${site}/`
    : location.origin + '/'

/** A picture of the answer and a link that opens the same conditions. */
export function ShareSheet({ shared }: { shared: Shared }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const card = useMemo(() => cardOf(shared), [shared])
  const link = home() + shareHash(shared)
  // Safari only opens its share menu when the picture is ready at the click.
  const [file, ready] = useState<File | null>(null)
  const [state, say] = useState<'copied' | 'manual' | 'failed'>()
  useEffect(() => {
    let open = true
    drawCard(canvas.current!, card)
      .then(() =>
        canvas.current!.toBlob((blob) => {
          if (open && blob)
            ready(
              new File([blob], `longviewbird-${shared.kind}-${today()}.png`, {
                type: 'image/png',
              }),
            )
        }),
      )
      .catch(() => open && say('failed'))
    return () => {
      open = false
    }
  }, [card])
  const can = !!file && !!navigator.canShare?.({ files: [file] })
  return (
    <div className="notes share">
      <canvas ref={canvas} role="img" aria-label={cardText(card)} />
      <div className="shareWays">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link)
              say('copied')
            } catch {
              say('manual')
            }
          }}
        >
          {state === 'copied' ? <Check size={16} /> : <Copy size={16} />}
          링크 복사
        </button>
        <button
          disabled={!file}
          onClick={() => {
            download(file!.name, file!)
          }}
        >
          <Download size={16} />
          이미지 저장
        </button>
        {can && (
          <button
            onClick={() =>
              // Closing the menu without choosing an app is not an error.
              navigator
                .share({
                  files: [file],
                  title: card.title,
                  text: `${card.lead}: ${card.answer}\n${link}`,
                })
                .catch(() => {})
            }
          >
            <Share2 size={16} />
            다른 앱으로 보내기
          </button>
        )}
      </div>
      <p role="status">
        {state === 'copied'
          ? '링크를 복사했습니다. 붙여 넣으면 같은 조건이 열립니다.'
          : state === 'manual'
            ? '자동으로 복사하지 못했습니다. 아래 주소를 직접 복사하세요.'
            : state === 'failed'
              ? '이미지를 만들지 못했습니다. 링크는 그대로 쓸 수 있습니다.'
              : '링크를 열면 같은 조건으로 다시 계산합니다.'}
      </p>
      {state === 'manual' && (
        <input
          readOnly
          type="text"
          aria-label="공유 링크"
          value={link}
          onFocus={(e) => e.target.select()}
        />
      )}
      <h3>링크에 담기는 내용</h3>
      <dl>
        {contents(shared).map(([name, value], i) => (
          <div key={i}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p>
        이 밖의 정보는 담지 않습니다. 조건은 주소의 # 뒤에 들어 있어 이 사이트의
        서버로 전송되거나 저장되지 않습니다. 대신 링크를 가진 사람은 누구나
        내용을 볼 수 있고, 보낸 링크는 되돌릴 수 없습니다. 이미지에도 위 금액과
        나이 일부가 보입니다.
      </p>
      <p>
        받는 사람이 여는 날과 그때의 계산 기준에 따라 연월이나 금액이 달라질 수
        있습니다.
      </p>
    </div>
  )
}

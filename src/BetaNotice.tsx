import { Mascot } from './BirdBrand'
import { useState } from 'react'
import { Copy, Check } from 'lucide-react'

const feedback = [
  'Longviewbird v0.8 공개 베타',
  '사용한 메뉴와 기기',
  '가상 예시로 문제를 재현하는 순서',
  '기대했던 결과',
  '실제로 확인한 결과',
].join('\n\n')

export function BetaNotice() {
  const [copied, setCopied] = useState<'done' | 'manual'>()
  return (
    <div className="notes betaNotice">
      <Mascot />
      <h3>Longviewbird를 처음 쓰시나요?</h3>
      <p>
        투자 조건을 바꿔 원금과 매도 후 수령액을 비교해 보세요. 기본 예시의
        주가는 모두 가상입니다. 실제 거래나 계좌 연결은 지원하지 않습니다.
      </p>
      <h3>화면마다 다른 계산 기준</h3>
      <p>
        <strong>투자 시뮬레이터</strong>는 월별 가상 경로와 미래 가정을
        구분합니다. 10년을 넘는 과거는 앞쪽을 장기 평균을 참고한 연 7%로 자체
        생성합니다. 2026년 일반계좌 기준의 세금은 추정치입니다.
      </p>
      <p>
        <strong>일별 분석</strong>은 배당을 재투자한 계좌 평가액을 보여줍니다.
        기본 예시의 환율은 미국 연준 H.10 자료입니다.
      </p>
      <p>
        <strong>하락 분석</strong>에서 종목별 가격 변화와 회복을 살펴보세요.
        달러 종가에 주식 분할을 반영하고 배당과 세금, 환율은 제외합니다.
      </p>
      <p>
        <strong>계좌·연금</strong>에서는 연금저축에 매달 넣어 연금으로 받을 때의
        세후 금액을 2026년 제도로 추정합니다. 일시납 계좌 비교는 국내 상장
        해외주식형 ETF 한 종목으로 일반계좌와 ISA의 세후 금액을 비교합니다.
        연금저축과 IRP는 인출 전 잔액과 국세 공제 한도액을 따로 보여 줍니다.
      </p>
      <h3>개인 자료와 저장</h3>
      <p>
        공개 사이트는 선택한 일별 파일과 입력 금액을 서버에 보내지 않습니다.
        파일은 탭 메모리에서 처리하며 월별 화면이나 계좌·연금으로 이동하거나
        새로고침하면 비웁니다. 계좌·연금에 넣은 값은 저장하지 않습니다. 직접
        저장한 월별 조건은 이 브라우저에 남습니다. 공용 기기에서는 ‘저장한
        조건’에서 삭제하세요.
      </p>
      <p>
        시세는 실시간으로 제공하지 않습니다. 결과는 투자 권유나 세금 신고에
        사용할 수 없습니다.
      </p>
      <h3>오류를 발견하셨나요?</h3>
      <p>
        가상 예시에서 재현할 수 있는 순서를 적어 주세요. 문의에 파일이나 원장,
        보유액, 계좌번호 등 개인 정보를 첨부하지 마세요.
      </p>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(feedback)
            setCopied('done')
          } catch {
            setCopied('manual')
          }
        }}
      >
        {copied === 'done' ? <Check size={16} /> : <Copy size={16} />} 오류 제보
        양식 복사
      </button>
      {copied === 'done' && (
        <p role="status">
          빈 양식만 복사했습니다. 자동으로 전송되는 내용은 없습니다.
        </p>
      )}
      {copied === 'manual' && <pre tabIndex={0}>{feedback}</pre>}
    </div>
  )
}

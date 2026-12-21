import type { Market } from './market.ts'

// Local editorial labels and identity guards only. No issuer tables or quotes.
export const themes = [
  {
    id: 'aerospace',
    name: '항공우주·방산',
    summary: '항공기 제작부터 엔진 정비, 국방 기술까지 비교합니다.',
    funds: [
      {
        ticker: 'ITA',
        inception: '2006-05-01',
        exposure: '미국 항공기와 방산 대기업',
        caution: '민간 항공기 수요에도 영향을 받습니다.',
        conditional: false,
      },
      {
        ticker: 'XAR',
        inception: '2011-09-28',
        exposure: '항공 부품과 정비까지 분산',
        caution: '수정 균등가중으로 중소형 기업의 영향이 커질 수 있습니다.',
        conditional: false,
      },
      {
        ticker: 'PPA',
        inception: '2005-10-26',
        exposure: '국방과 국토안보 기술',
        caution: '항공기 제작사와 방산 기업이 ITA와 겹칠 수 있습니다.',
        conditional: false,
      },
    ],
  },
  {
    id: 'semiconductor',
    name: '반도체',
    summary: '칩 설계와 생산, 제조 장비에 투자하는 두 가지 구성을 살펴보세요.',
    funds: [
      {
        ticker: 'SMH',
        inception: '2011-12-20',
        exposure: '글로벌 반도체 설계와 생산',
        caution:
          '미국에 상장된 해외 기업도 포함합니다. 같은 기호를 쓰던 이전 상품의 이력에 유의하세요.',
        conditional: false,
      },
      {
        ticker: 'SOXX',
        inception: '2001-07-10',
        exposure: '반도체와 제조 장비',
        caution:
          '추종 지수와 편입 규칙이 바뀌어 장기 성과를 해석할 때 구간을 구분해야 합니다.',
        conditional: false,
      },
    ],
  },
  {
    id: 'datacenter',
    name: '데이터센터',
    summary: '데이터센터와 함께 담는 통신·전력 인프라의 차이를 비교합니다.',
    funds: [
      {
        ticker: 'DTCR',
        inception: '2020-10-27',
        exposure: '데이터센터와 통신탑·장비',
        caution:
          '이전 기호는 VPN입니다. 통신탑과 장비 기업의 매출도 포함됩니다.',
        conditional: false,
      },
      {
        ticker: 'SRVR',
        inception: '2018-05-15',
        exposure: '인프라 부동산과 전력',
        caution:
          '발전 관련 기업까지 투자 범위가 넓어졌습니다. 최근 유동성을 다시 확인해야 합니다.',
        conditional: true,
      },
    ],
  },
  {
    id: 'ai',
    name: 'AI',
    summary: 'AI 소프트웨어와 이를 구동하는 하드웨어를 함께 살펴봅니다.',
    funds: [
      {
        ticker: 'AIQ',
        inception: '2018-05-11',
        exposure: 'AI 응용 서비스와 데이터 처리',
        caution:
          '여러 사업을 운영하는 기업이 포함돼 AI 매출 비중은 다를 수 있습니다.',
        conditional: false,
      },
      {
        ticker: 'ARTY',
        inception: '2018-06-26',
        exposure: 'AI 기술과 컴퓨팅 인프라',
        caution:
          '이전 기호 IRBO 시절에는 로봇 분야도 포함한 다른 지수를 따랐습니다.',
        conditional: false,
      },
    ],
  },
  {
    id: 'biotech',
    name: '바이오',
    summary: '신약 개발과 상용 치료제 사업에 투자하는 방식을 비교합니다.',
    funds: [
      {
        ticker: 'XBI',
        inception: '2006-01-31',
        exposure: '분산형 바이오테크',
        caution:
          '중소 신약 개발사의 임상 결과와 자금 조달에 민감할 수 있습니다.',
        conditional: false,
      },
      {
        ticker: 'IBB',
        inception: '2001-02-05',
        exposure: '미국 상장 생명공학 기업',
        caution:
          '대형 치료제 기업의 영향이 큽니다. 과거 추종 지수 변경에 유의하세요.',
        conditional: false,
      },
    ],
  },
  {
    id: 'staples',
    name: '생활필수품',
    summary: '일상에서 반복 구매하는 제품과 유통 기업을 살펴봅니다.',
    funds: [
      {
        ticker: 'XLP',
        inception: '1998-12-16',
        exposure: '대형 유통과 생활용품',
        caution: '일부 대형 소매업체의 실적이 큰 영향을 줄 수 있습니다.',
        conditional: false,
      },
      {
        ticker: 'VDC',
        inception: '2004-01-26',
        exposure: '다양한 규모의 필수소비재 기업',
        caution: '중소형주도 담지만 주요 유통 기업은 XLP와 겹칩니다.',
        conditional: false,
      },
    ],
  },
  {
    id: 'financials',
    name: '금융',
    summary: '은행, 보험, 지주회사와 결제 사업의 차이를 봅니다.',
    funds: [
      {
        ticker: 'XLF',
        inception: '1998-12-16',
        exposure: '미국 대형 금융사',
        caution:
          '부동산 부문 분리 때의 현물 분배가 파일에 빠지면 손실이 과장될 수 있습니다.',
        conditional: false,
      },
      {
        ticker: 'VFH',
        inception: '2004-01-26',
        exposure: '중소 금융사까지 포함한 금융업',
        caution: '은행 외에 보험·결제 기업의 실적에도 영향을 받습니다.',
        conditional: false,
      },
    ],
  },
  {
    id: 'energy',
    name: '에너지',
    summary: '석유·가스 생산과 관련 서비스 기업을 살펴봅니다.',
    funds: [
      {
        ticker: 'XLE',
        inception: '1998-12-16',
        exposure: '미국 대형 석유·가스 기업',
        caution: '유가 외에 정제 마진과 기업별 투자 비용도 영향을 줍니다.',
        conditional: false,
      },
      {
        ticker: 'VDE',
        inception: '2004-09-23',
        exposure: '에너지 탐사와 생산·서비스',
        caution:
          '장비 업체와 중소형주도 포함하며 대형주 일부가 XLE와 겹칩니다.',
        conditional: false,
      },
    ],
  },
  {
    id: 'aquaculture',
    name: '수산·양식',
    summary: '어업과 양식 사업에 집중하는 미국 상장 상품을 검토합니다.',
    funds: [],
    none: {
      reason:
        '전용 상품 FISN과 해양 테마 AHOY·KSEA는 거래가 종료됐습니다. 농업 ETF의 일부 양식 기업만으로 이 테마를 대신하지 않습니다.',
    },
  },
  {
    id: 'agriculture',
    name: '농업',
    summary: '농기계·종자·비료와 동물의약까지 농업의 공급망을 비교합니다.',
    funds: [
      {
        ticker: 'MOO',
        inception: '2007-08-31',
        exposure: '글로벌 농업과 동물의약',
        caution: '농업 관련 기업에 투자하므로 곡물 가격과는 다르게 움직입니다.',
        conditional: false,
      },
      {
        ticker: 'VEGI',
        inception: '2012-01-31',
        exposure: '농업 생산과 투입재',
        caution:
          '특정 농기계 회사에 집중될 수 있습니다. 해외 기업도 포함합니다.',
        conditional: false,
      },
    ],
  },
  {
    id: 'water',
    name: '물',
    summary: '수질 검사와 정수 장비, 수도 사업의 차이를 봅니다.',
    funds: [
      {
        ticker: 'PHO',
        inception: '2005-12-06',
        exposure: '절수·정화 설비',
        caution:
          '과거 추종 지수가 바뀌었습니다. 여러 사업을 하는 장비 업체도 담습니다.',
        conditional: false,
      },
      {
        ticker: 'CGW',
        inception: '2007-05-14',
        exposure: '글로벌 수도 사업과 장비',
        caution:
          '해외 수도 사업도 포함하며 과거에는 전신 펀드의 성과가 이어집니다.',
        conditional: false,
      },
      {
        ticker: 'FIW',
        inception: '2007-05-08',
        exposure: '상하수도와 수질 분석',
        caution: '분석기기 회사는 물 산업 외의 사업에도 노출됩니다.',
        conditional: false,
      },
    ],
  },
  {
    id: 'transport',
    name: '운송',
    summary: '철도·항공에서 계약 물류와 운송 플랫폼까지 살펴봅니다.',
    funds: [
      {
        ticker: 'IYT',
        inception: '2003-10-06',
        exposure: '철도와 운송 플랫폼',
        caution: '지수 교체 전후로 종목 구성과 가중 방식이 다릅니다.',
        conditional: false,
      },
      {
        ticker: 'XTN',
        inception: '2011-01-26',
        exposure: '물류와 중소형 운송사',
        caution:
          '수정 균등가중으로 개별 물류사의 영향이 상대적으로 커질 수 있습니다.',
        conditional: false,
      },
    ],
  },
] as const
export type Theme = (typeof themes)[number]
export type Fund = Theme['funds'][number]
export type FundTicker = Fund['ticker']
export const funds = themes.flatMap((theme) =>
  (theme.funds as readonly Fund[]).map((f) => ({ ...f, theme })),
)
export const findFund = (ticker: string) =>
  funds.find((f) => f.ticker === ticker)

// Gate both views before any period, high, portfolio or comparison is built.
// Rights attached to a predecessor's shares cannot transfer into this simulation.
export function limitHistory(input: Market) {
  const instruments = { ...input.instruments }
  const excluded: Record<string, string> = {}
  for (const [id, a] of Object.entries(instruments)) {
    const fund = findFund(id)
    if (!fund) continue
    const start = fund.inception
    const first = Object.keys(a.prices).sort()[0]
    if (first >= start) continue
    const since = (s: typeof a.prices) =>
      Object.fromEntries(Object.entries(s).filter(([d]) => d >= start))
    const prices = since(a.prices)
    if (!Object.keys(prices).length)
      throw Error(
        id +
          ' 설정일(' +
          start +
          ') 이후 종가가 없습니다. 종목과 기간을 확인해 주세요.',
      )
    excluded[id] = first
    instruments[id] = {
      ...a,
      prices,
      adjusted: since(a.adjusted),
      splits: since(a.splits),
      dividends: a.dividends.filter((e) => e.date >= start),
    }
  }
  return { market: { ...input, instruments }, excluded }
}

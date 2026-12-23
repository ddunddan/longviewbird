export type Comparison = {
  product: 'kr' | 'us'
  eligible: boolean
  deposit: number
  years: number
  weight: number
  gain: number
  taxGain: number | null
  isa: 'basic' | 'preferred' | 'unknown'
  salary: number | null
  transfer: number
  days: number
}
export const accountPolicy = 'KR-ETF-2026.1'
const won = (x: number) =>
  Number.isSafeInteger(x) && Math.abs(x) <= 1_000_000_000
const positive = (x: number) => won(x) && x > 0
// Inputs are whole won. All products fit safely in 53 bits. Round once,
// half up, at the displayed won, without simulating tax filing truncation.
const round = (amount: number, divisor: number) =>
  Math.floor((amount + divisor / 2) / divisor)

function invalid(p: Comparison) {
  if (p.product !== 'kr')
    return '미국 직상장 ETF·주식은 ISA·연금저축·IRP에서 직접 매수할 수 없습니다. 국내 상장 적격 대체 ETF를 선택하세요.'
  if (p.eligible !== true)
    return '가입 자격이나 단일 상품 가정이 맞지 않아 비교를 보류합니다.'
  if (!positive(p.deposit))
    return '일시납 원금은 1원부터 10억원까지 입력하세요.'
  if (!positive(p.years) || p.years > 40)
    return '투자 기간은 1~40년 사이 정수로 입력하세요.'
  if (!positive(p.weight) || p.weight > 100)
    return 'ETF 매수 비중은 1~100%의 정수로 입력하세요.'
  if (!won(p.gain) || p.gain * 100 < -p.deposit * p.weight)
    return 'ETF 손실은 매수액을 넘을 수 없습니다. 손익은 ±10억원 이내로 입력하세요.'
  if (p.taxGain !== null && !won(p.taxGain))
    return '과표증분을 ±10억원 이내로 입력하거나 미확인을 선택하세요.'
  return ''
}

function settlement(balance: number, taxable: number | null, isa: boolean) {
  const unknown = (reason: string) => ({
    balance,
    taxable,
    tax: null,
    net: null,
    reason,
  })
  if (taxable === null) return unknown('과표증분이 필요합니다.')
  if (!isa && taxable > 20_000_000)
    return unknown('금융소득이 2천만원을 넘어 종합과세 확인이 필요합니다.')
  // Hundredths of won before local income tax. ISA's tiny settlement
  // treatment cannot be inferred from the ordinary dividend rule.
  const national = taxable * (isa ? 9 : 14)
  if (isa && national > 0 && national < 100000)
    return unknown(
      'ISA 국세가 1천원 미만이라 소액 징수 기준 확인이 필요합니다.',
    )
  const tax = national < 100000 ? 0 : round(national * 11, 1000)
  return { balance, taxable, tax, net: balance - tax, reason: '' }
}

// Base is carried in tenths of won so a transfer bonus is not rounded twice.
function credit(baseTenths: number, salary: number | null) {
  const rate =
    salary !== null && positive(salary)
      ? salary <= 55_000_000
        ? 15
        : 12
      : null
  return {
    base: round(baseTenths, 10),
    credit: rate === null ? null : round(baseTenths * rate, 1000),
  }
}

function conversion(p: Comparison, net: number | null) {
  if (net === null)
    return {
      transfer: null,
      transferReason: '먼저 ISA 만기 정산액을 확인하세요.',
    }
  if (p.transfer === 0)
    return { transfer: null, transferReason: '이전하지 않습니다.' }
  if (!positive(p.transfer) || p.transfer > net)
    return {
      transfer: null,
      transferReason: '이전액은 ISA 만기 정산액 이내로 입력하세요.',
    }
  if (!won(p.days) || p.days < 0 || p.days > 60)
    return {
      transfer: null,
      transferReason: '만기일부터 60일 이내의 일회 이전만 비교합니다.',
    }
  const extraTenths = Math.min(p.transfer, 30_000_000)
  const baseTenths = Math.min(p.transfer * 10, 60_000_000 + extraTenths)
  return {
    transfer: {
      remaining: net - p.transfer,
      extra: round(extraTenths, 10),
      ...credit(baseTenths, p.salary),
    },
    transferReason: '',
  }
}

export function compareAccounts(p: Comparison) {
  const error = invalid(p)
  if (error)
    return {
      error,
      general: null,
      isa: null,
      pension: null,
      irp: null,
      transfer: null,
    }
  const balance = p.deposit + p.gain
  const income =
    p.taxGain === null ? null : Math.max(0, Math.min(p.taxGain, p.gain))
  const general = settlement(balance, income, false)
  const isaReason =
    p.years < 3
      ? '정상 만기 비교에는 3년 이상이 필요합니다.'
      : p.deposit > 20_000_000
        ? '신규 ISA 첫해 납입 한도 2천만원을 넘습니다.'
        : p.isa !== 'basic' && p.isa !== 'preferred'
          ? 'ISA 비과세 유형을 확인하세요.'
          : ''
  const exempt = p.isa === 'preferred' ? 4_000_000 : 2_000_000
  const isa = isaReason
    ? null
    : settlement(
        balance,
        income === null ? null : Math.max(0, income - exempt),
        true,
      )
  const pensionReason =
    p.deposit > 18_000_000
      ? '연금계좌 본인 납입 한도 1,800만원을 넘습니다.'
      : ''
  const pension = pensionReason
    ? null
    : { balance, ...credit(Math.min(p.deposit, 6_000_000) * 10, p.salary) }
  const irpReason =
    pensionReason ||
    (p.weight > 70 ? '위험자산 매수 비중을 70% 이하로 낮춰 주세요.' : '')
  const irp = irpReason
    ? null
    : { balance, ...credit(Math.min(p.deposit, 9_000_000) * 10, p.salary) }
  return {
    error,
    general,
    isa,
    isaReason,
    pension,
    pensionReason,
    irp,
    irpReason,
    ...conversion(p, isa?.net ?? null),
  }
}

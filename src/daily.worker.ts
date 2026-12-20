import {
  backtest,
  backtestExample,
  type Market,
  type Strategy,
} from './market.ts'
let market: Market
let example = false
self.onmessage = ({
  data,
}: {
  data: { market?: Market; example?: boolean; plan: Strategy }
}) => {
  try {
    if (data.market) {
      market = data.market
      example = data.example === true
    }
    self.postMessage({
      result: example
        ? backtestExample(market.fx, market.asOf, data.plan)
        : backtest(market, data.plan),
    })
  } catch (e) {
    self.postMessage({
      error: e instanceof Error ? e.message : '계산할 수 없는 자료입니다.',
    })
  }
}

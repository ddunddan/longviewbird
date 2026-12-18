# Longviewbird (롱뷰버드) · 미국 주식 장기투자 시뮬레이터 · 공개 베타 0.6

**[longviewbird.soonlio.workers.dev](https://longviewbird.soonlio.workers.dev/)** · 로그인 없이 바로 체험할 수 있습니다.

[![Verify Longviewbird](https://github.com/ddunddan/longviewbird/actions/workflows/ui.yml/badge.svg?branch=main)](https://github.com/ddunddan/longviewbird/actions/workflows/ui.yml)

한국 거주 개인이 미국 ETF와 주식에 매월 투자하는 경우를 가정해 납입 원금, 계좌 평가액, 종료일 전량 매도 후 예상 수령액을 비교합니다. 가입이나 계좌 연결 없이 브라우저에서 실행됩니다.

종목별 하락과 회복을 분석하고 최대 5개 종목의 공통 기간과 각자 확보한 기간을 비교할 수 있습니다. 테마 탐색에서는 12개 테마의 미국 상장 ETF 23개를 운용사 공식 자료로 비교합니다. 기본 월별 시연은 가상 가격·배당·환율을 사용합니다. 공개용 일별 시연은 가상 종목과 미국 연방준비제도 이사회의 H.10 원/달러 환율을 사용합니다. 실제 종목의 과거 수익률이나 미래 전망으로 해석할 수 없습니다. [세금 계산 정책 KR-US-2026.1](docs/tax-policy.md)에 추정 조건과 공식 출처를 정리했습니다.

![시뮬레이터 첫 화면](docs/home-desktop.png)

[모바일](docs/home-mobile.png) · [키보드 입력부터 정산까지](docs/flow-mobile.png) · [투자 조건](docs/settings-desktop.png) · [세후 내역](docs/settlement-desktop.png) · [모바일 정산표](docs/settlement-mobile.png)

[공개용 검증 보고서](docs/showcase.md) · [배포 가이드](docs/beta.md)

## 일별 분석

[브라우저에서 열기](https://longviewbird.soonlio.workers.dev/#daily) · [데스크톱](docs/daily-desktop.png) · [모바일](docs/daily-mobile.png) · [자료 형식과 개인 미리보기](docs/daily.md) · [시장 데이터 공개 조건](docs/market-rights.md)

‘자료 열기’에서 사용 권한이 있는 미국 주식·ETF의 일별 JSON을 선택하면 브라우저 안에서 원종가, 분할, 배당과 환율을 적용합니다. 기본 기간은 확보한 공통 기간 중 최대 30년입니다. [일별 계산](src/market.ts)은 Web Worker에서 실행합니다. 일별 분석에서는 실제 개인 과세정보와 상품별 분류를 검증할 수 없어 매도세 추정을 제외합니다.

## 종목별 하락 분석

[브라우저에서 열기](https://longviewbird.soonlio.workers.dev/#risk) · [데스크톱](docs/risk-desktop.png) · [모바일](docs/risk-mobile.png) · [수익률 표](docs/risk-summary-desktop.png) · [계산 방법과 검증](docs/drawdown.md)

종목과 기준일을 선택하면 당시까지 관측한 종가로 고점 대비 낙폭을 계산합니다. 차트의 점은 하락 기준을 처음 통과한 날입니다. ‘같은 낙폭’이나 고정 기준을 선택해 도달 후 추가 하락, 6개월·1년·3년 수익률과 유효 표본 수, 종전 고점까지의 회복기간을 비교할 수 있습니다. 회복 중인 사례도 남겨 둡니다.

가격은 분할·병합을 반영한 달러 종가입니다. 배당, 환율, 세금은 포함하지 않습니다. 일별 분석과 하락 분석 사이에서는 같은 파일을 유지합니다. 공개 시연의 가격은 가상이며 실시간 시세와 매매 신호를 제공하지 않습니다.

## 종목 비교

‘하락 분석 → 종목 비교’에서 시작가를 100으로 맞춘 가격 흐름과 연복리 가격 수익률, 최대 낙폭을 확인합니다. 종목별 이력이 다르면 공통 기간과 개별 기간을 바꿔 보세요. 365일 미만의 자료에는 연환산 값을 표시하지 않습니다.

[데스크톱](docs/comparison-desktop.png) · [모바일](docs/comparison-mobile.png) · [계산 근거와 베타 운영 안내](docs/beta.md)

## 테마 탐색

[브라우저에서 열기](https://longviewbird.soonlio.workers.dev/#themes) · [데스크톱](docs/themes-desktop.png) · [모바일](docs/themes-mobile.png) · [선정 기준과 확인 근거](docs/themes.md)

항공우주·방산, 반도체, 데이터센터, AI, 바이오, 생활필수품, 금융, 에너지, 수산·양식, 농업, 물, 운송 테마별로 대표 ETF를 최대 3개 비교합니다. 총보수, 순자산, 설정일과 이력 연수, 보유 종목 수, SEC Rule 6c-11에 따른 30일 중간 호가 스프레드, 상위 보유 종목, 이름·지수 변경 이력을 운용사 공시 기준일과 함께 표시합니다. 적합한 상품이 없는 수산·양식은 이유와 근거를 보여 줍니다.

현재가와 하락률은 공개 재배포가 허용된 시세 계약 전까지 표시하지 않습니다. ‘하락 분석에서 열기’를 누르면 사용자가 연 일별 자료에서 해당 티커를 바로 선택하고, 자료가 운용사 설정일보다 이르게 시작하면 경고합니다.

![테마 탐색](docs/themes-desktop.png)

## 월별 시뮬레이터 체험 순서

1. 첫 화면에서 계산 방식을 고릅니다. ‘가상 과거 재현’은 월별 가상 경로, ‘미래 가정’은 직접 정한 연 가격수익률로 계산하며 종목과 금액은 그대로 둡니다. ‘일별 자료로 재현’은 같은 금액·비중·기간 길이로 일별 분석을 엽니다. 자료에 없는 종목이나 짧은 기간은 대신 사용한 값을 알림으로 보여주며 몰래 바꾸지 않습니다. 주가와 환율의 출처는 각각 따로 표시합니다.
2. 차트 아래에서 납입 원금 → 매도 전 평가액 → 모두 팔면 받는 돈을 차례로 비교합니다. 세후 금액을 계산할 수 없으면 이유와 해결 방법을 같은 자리에 표시합니다.
3. 차트에서 월별 평가액을 원금과 비교합니다. 마우스, 터치, 키보드 방향키와 Home, End, Esc를 지원합니다. 차트 기간은 표시 범위만 바꾸며 정산표는 투자 종료일을 기준으로 합니다.
4. 투자 조건에서 최대 5개 종목과 비중, 초기 투자금, 월 적립금, 기간, 환율 및 세후 추정 여부를 선택합니다. 입력 오류는 고칠 항목과 방법을 알려줍니다. 브라우저에 최대 20개 조건을 보관할 수 있습니다. v0.1의 저장 원본은 유지하며 이전 가상 매도세율은 사용하지 않습니다.
5. ‘매도 후 수령액’을 펼쳐 원천세, 재투자 원가, 양도세와 환율 효과를 확인합니다. ‘거래 원장’에서 월별 거래를 열거나 전체 JSON으로 조건, 가상 가격, 정책 버전, 거래, 평가 내역을 내려받을 수 있습니다. 파일에 본인의 입력 금액이 포함되므로 공유 전에 확인하세요.
6. ‘최대 하락률’을 누르면 입금에 따른 잔고 증가를 제외한 원화 수익 지수로 월말 고점과 저점, 회복 기간을 봅니다. 회복 전까지는 한 사건으로 묶습니다.

## 실행과 검증

Node.js 24와 npm, Python 3.10 이상을 사용합니다. Python은 표준 라이브러리만 필요합니다.

```sh
npm ci
npm run dev
```

[로컬 미리보기](http://127.0.0.1:4180/)

```sh
npx playwright install chromium
npm run check
```

| 명령 | 확인 범위 |
| --- | --- |
| `npm run build` | TypeScript 타입 검사 및 Vite 정적 빌드 |
| `npm run test:engine` | [손계산 경계값](tests/engine.test.mjs), 분할과 지급 순서, 손익통산, 한도, 결측, [하락과 회복 경계값](tests/drawdown.test.mjs), [테마 자료 무결성](tests/themes.test.mjs) |
| `npm run verify` | [Python 독립 검산](tests/verify.py), [일별 독립 검산](tests/verify_market.py), 거래별 수량·취득원가, 일별 평가액과 XIRR 대조, [하락 사건·과거 기준일 검산](tests/verify_drawdown.py), [종목별 가격 비교 검산](tests/verify_comparison.py) |
| `npm test` | [Playwright UI 검사](tests/ui.spec.ts), [첫 사용 흐름 검사](tests/flow.spec.ts), [테마 탐색 검사](tests/themes.spec.ts), Chromium 모바일·데스크톱, 키보드, axe 자동 접근성 검사, [과거 기준일 재현과 결측 복구](tests/risk.spec.ts), JSON 대조 및 화면 이미지 갱신 |
| `node scripts/compare-builds.mjs <기준> <변경>` | [화면만 바꾼 변경 대조](scripts/compare-builds.mjs): 두 빌드에 같은 월별 조건 7개와 일별 예시 2개를 넣어 내보낸 원장 JSON, 정산표, 일별 손익이 같은지 확인 |
| `npm run release` | 전체 검사 후 [공개 파일 목록](release-files.txt)에 맞춰 소스, 정적 웹 파일, 공개용 보고서를 별도 ZIP으로 생성 |
| `npm run deploy:check` | Cloudflare Wrangler 업로드 모의 실행 |
| `npm run preview:beta` 및 `npm run smoke` | [운영 환경 검사](scripts/smoke.mjs)로 모바일·데스크톱 화면과 응답 헤더, 경로 차단 확인 |

[GitHub Actions](.github/workflows/ui.yml)가 `main` 푸시와 풀 리퀘스트마다 위 검사를 배포 없이 실행합니다.

검산 프로그램은 TypeScript 결과를 입력값과 분리해 읽습니다. Python Decimal 64자리로 매수 건을 분할 전 단위로 환산해 누적하고, 입금 때마다 펀드 좌수를 발행하는 방식으로 시간가중 수익을 대조합니다. 거래별 금액·수량 오차 허용치는 `1e-30 × max(1, |기대값|)`, 표시용 숫자는 `5e-15 × max(1, |기대값|)`입니다. 미래 적립식 닫힌식과 연환산 수익률 역산은 최종 원화 금액 차이가 0.01원 미만인지 확인합니다. [월별·일별 대조](tests/parity.test.mjs)에서는 같은 납입 시점과 가격 경로에서 거래와 월말 잔고를 비교합니다. 30년 합성 자료는 초기 매수와 360회 적립을 Python으로도 다시 계산합니다. [수익률 기준과 대조 방법](docs/daily.md)을 참고하세요. 이 검사는 정책 가정에 따른 계산을 검증하며 개별 상품의 법적 분류나 시세의 실제성을 보증하지 않습니다.

## 구조와 계산 순서

- [src/demo.ts](src/demo.ts)는 가상 과거 경로와 미래 조건을 공통 입력 형식으로 변환합니다. 가상 과거는 2015.12~2025.12 중 최근 1·3·5·10년입니다. 월별 주당 세전 배당은 당월 종가에 가정한 연 배당률의 1/12을 곱하고 그달에 지급합니다. 미래 모드는 사용자가 입력한 포트폴리오 연 가격수익률을 월복리로 환산하고 환율을 1,400원으로 고정하며 배당은 제외합니다.
- [src/engine.ts](src/engine.ts)는 React와 분리된 원장입니다. 달러 종가, 원/달러 환율, 원화 입금, 종목별 분할비율, 주당 세전 배당과 지급일을 받습니다. 입력 금액은 십진 문자열이며 decimal.js 40자리 유효숫자로 처리합니다. 손익과 한도 비교 시 소수점 이하 20자리로 정규화합니다. 원장에 수량과 원가를 십진 문자열로 보관하고 화면 표시용 숫자는 반올림합니다. 누락 가격, 지급일 누락, 중복 날짜와 명시된 수정주가 입력은 거부합니다.
- 순서는 분할, 배당 권리 수량 확정, 당일 지급분 원천징수와 재투자, 신규 납입 매수입니다. 배당락일 이후 매수분은 해당 배당에서 제외합니다. 미지급 배당은 지급 전 평가액에 포함하지 않습니다. 납입금만 목표 비중대로 소수점 매수합니다. 수수료와 환전 비용은 0원, 중간 매도와 매도 리밸런싱은 없습니다.
- 매 시점 전량 매도 추정은 이후 잔고에 영향을 주지 않습니다. 실현 매매손익은 보유 중 0원입니다. 미실현 손익은 원화 평가액에서 납입 원금과 재투자 순배당을 뺍니다. 매도 시 종목별 원화 손익을 통산하고 연간 공제를 한 번 적용합니다. 원천세는 이미 배당에서 빠졌으므로 매도 시 다시 차감하지 않습니다.
- [src/Chart.tsx](src/Chart.tsx)는 원금 대비 단순 손익률을 표시합니다. [src/Statement.tsx](src/Statement.tsx)는 월말 입금과 매도 전 평가액을 일치시키는 월 내부수익률을 연환산해 보여줍니다. 별도로 매월 납입 직전 평가액을 직전 월말 잔고로 나눈 성장배수를 연결해 누적 시간가중 수익률을 구합니다. 원화 환율 효과는 모든 납입과 배당을 시작 환율로 다시 계산한 계좌와의 평가액 차이입니다.
- [src/drawdown.ts](src/drawdown.ts)는 분석 기준일 이후의 가격과 분할을 먼저 제외하고 최대 30년간 관측 고점과 하락 사건을 계산합니다. [src/RiskView.tsx](src/RiskView.tsx)와 [src/RiskPlot.tsx](src/RiskPlot.tsx)는 기간별 통계, 사건별 상세 정보와 차트를 표시합니다.
- [src/themeCatalog.ts](src/themeCatalog.ts)는 테마별 ETF의 운용사 공시 값과 기준일·출처를 담고, [src/Themes.tsx](src/Themes.tsx)가 비교 화면을 그립니다. 가격이나 수익률은 담지 않습니다.
- [src/Flow.tsx](src/Flow.tsx)는 계산 방식 선택, 자료 출처 표시, 원금 → 평가액 → 매도 후 수령액 요약을 그립니다. 값은 기존 원장 결과를 그대로 표시하며 새로 계산하지 않습니다.
- [src/Editor.tsx](src/Editor.tsx)와 [src/main.tsx](src/main.tsx)는 입력, 저장 및 화면 전환을 관리합니다. [Cloudflare 정적 자산 배포](docs/beta.md)에 맞춰 구성했으며 빌드 명령은 `npm run build`, 출력 폴더는 `dist`입니다. 라이브러리·폰트 고지는 [public/licenses](public/licenses)에 있습니다.

## 지원 범위

세후 추정은 국내 증권사 일반계좌, 한국 5년 이상 계속 거주, 조약 적용, 미국 보통주 및 회사형 ETF, 일반 현금배당, 다른 금융소득·주식 양도손익이 없는 경우의 예시입니다. 실제 ETF 법적 형태는 확인하지 않았습니다. 기간 중 어느 한 해라도 세전 배당이 2천만원을 초과하거나 기본 가정이 맞지 않아 추정 제외를 선택하면 최종 세후 금액을 표시하지 않습니다. 이전 연도별 세법이나 실제 세금 신고 단위 절사를 재현하지 않습니다. 세금 신고나 투자 권유에 사용할 수 없습니다.

공개용 미국 실시간·일별 시세 공급, 상품별 과세 적격성 확인, ISA·연금용 국내 대체상품, 부분 매도는 지원하지 않습니다. 공개 시세 표시와 원자료 내보내기는 공급자 권리 확인이 필요합니다. 기본 월별 원장과 일별 예시의 JSON 다운로드에는 직접 생성한 가상 경로만 들어갑니다.

## 공개 범위와 이용 안내

[베타 운영 안내](docs/beta.md)에 저장 위치, 오류 제보, 빌드 및 배포 검증 절차가 있습니다. GitHub 공개용 코드는 기존 앱과 독립적으로 실행할 수 있습니다. 기본 브라우저 예시는 로그인 없이 사용할 수 있습니다. 개인 JSON이나 거래 원장을 이슈에 첨부하지 마세요.

## 저작권

Copyright © 2026 ddunddan. All rights reserved.

이 저장소의 소스 코드, 문서와 화면 이미지는 열람과 학습 목적으로 공개합니다. 저작권자의 서면 허락 없이 복제, 수정, 재배포하거나 상업적으로 이용할 수 없습니다. 오픈소스 라이선스를 부여하지 않았습니다. 외부 라이브러리와 글꼴은 [각 라이선스](public/licenses)를 따릅니다. 연준 H.10 환율 자료는 [이사회의 공개 정책](https://www.federalreserve.gov/disclaimer.htm)을 따릅니다. 참고 자료는 [GitHub의 저장소 라이선스 안내](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)에서 확인할 수 있습니다.

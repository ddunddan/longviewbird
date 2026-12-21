# 테마 탐색과 종목 분석

2026-12-22 검토 · 미국 상장 ETF 24개 후보 · 12개 테마

## 종목을 선택한 뒤

| 선택 | 적용하는 조건 | 자료가 없을 때 |
| --- | --- | --- |
| 투자 시뮬레이션 | 선택한 종목 100%로 미래 가정 편집기를 연다. 금액과 투자 기간은 현재 월별 조건을 따른다. 환율은 기존 상세 가정 또는 1,400원 고정으로 시작한다. | 연 가격수익률과 연 세전 배당률은 모두 0%로 시작한다. 예상 수익률을 제공하지 않는다. 세후 추정은 기본으로 끈다. |
| 내 파일로 재현 | 선택한 종목에 전액을 배분하고 [일별 투자](daily.md)의 기본 금액과 확보 기간 중 최근 최대 30년을 사용한다. | 같은 기호가 담긴 일별 파일을 요청한다. |
| 하락 분석에서 열기 | [종가 기준 하락 분석](drawdown.md)에서 같은 기호를 선택한다. | 시세와 통계를 비워 둔다. 선택을 해제하면 기본 자료를 볼 수 있다. |

실시간·장외 시세를 제공하지 않는다. 직접 연 파일에 해당 종목이 있으면 카드에 파일의 마지막 관측일과 달러 종가, 관측 고점 대비 하락률을 표시한다. 파일 기준일과 마지막 관측일의 간격이 7일을 넘으면 경고를 표시한다. 분석 화면은 선택한 기준일까지의 종가와 분할만 사용한다. 52주가 안 되는 이력은 확보 기간으로 표시한다. 배당이나 환율을 반영하는 계좌 손익과 비교할 때 차이에 유의한다.

파일은 일별·하락·테마 화면 사이에서만 탭 메모리에 유지한다. 테마에서 파일을 닫거나 월별 화면이나 계좌 비교로 이동하거나 새로고침하면 사라진다. 월별 투자 조건 저장에 파일은 포함되지 않는다. 예시 화면에는 가상 종목을 쓴다. 월별 가상 과거 경로는 기존 예시 종목에서만 선택할 수 있다.

## 후보 선정과 한계

테마와 연결되는 사업, 구성 방식, 유동성, 규모와 비용, 이력 변경을 검토해 테마별로 최대 세 개를 골랐다. SRVR는 유동성을 더 확인해야 하는 조건부 후보다. 수산·양식은 전용 상품과 인접 해양 펀드의 거래 종료, 농업 ETF의 낮은 관련성을 고려해 비워 뒀다. 후보를 투자 순위로 해석할 수 없다.

- 현재 남은 종목 위주의 생존 편향이 있다. 편입 규칙이나 기호가 바뀐 전후의 성과가 같은 전략을 나타내지 않을 수 있다. 이전 기호는 자동 연결하지 않는다.
- 알고 있는 설정일보다 이른 종가·수정종가·분할·배당 권리일은 계산 전에 제외한다. 배당은 권리일을 기준으로 걸러 지급일만 설정일 이후인 배당도 넘겨받지 않는다. 티커와 날짜만으로 상품의 연속성과 파일 정확성을 보증할 수 없다.
- 과거 사건은 고점 회복 전 첫 도달만 세고 미회복도 남긴다. 6개월·1년·3년의 유효 표본 수를 구분하며 5건 미만인 기간이 있으면 안내한다. 추가 하락은 관측된 범위에 한정한다.
- [시장 자료 공개 범위](market-rights.md)에 따라 운용사 표·편입 비중·시세를 배포하지 않는다. [카탈로그](../src/themeCatalog.ts)에는 직접 쓴 설명과 기호, 기간 제한에 쓰는 설정일만 둔다. 실제 데이터와 공급사 연결은 별도 권한 확인이 필요하다.

## 식별 근거

[미국 SEC 펀드 식별 자료 안내](https://www.sec.gov/data-research/sec-markets-data/investment-company-series-class-information) 및 아래 EDGAR 공시에서 종목 코드를 확인할 수 있다. 공시 링크는 상품의 식별 근거로 사용한다. 현재 거래 상태나 운용사 수치의 재게시 허락을 의미하지 않는다.

| 테마 | 미국 SEC 공시 |
| --- | --- |
| 항공우주·방산 | [ITA](https://www.sec.gov/Archives/edgar/data/1100663/000119312526327946/d124021d497k.htm) · [XAR](https://www.sec.gov/Archives/edgar/data/1064642/000119312526438488/d151488d497k.htm) · [PPA](https://www.sec.gov/Archives/edgar/data/1209466/000119312526372120/d177078d497k.htm) |
| 반도체 | [SMH](https://www.sec.gov/Archives/edgar/data/1137360/0001137360-25-000102-index.htm) · [SOXX](https://www.sec.gov/Archives/edgar/data/1100663/000119312526327967/d132214d497k.htm) |
| 데이터센터 | [DTCR](https://www.sec.gov/Archives/edgar/data/1432353/000143235326000472/0001432353-26-000472-index.htm) · [SRVR](https://www.sec.gov/Archives/edgar/data/1616668/000089418925016892/pacerdatainfrastructurerea.htm) |
| AI | [AIQ](https://www.sec.gov/Archives/edgar/data/1432353/000143235326000464/a497kartificialintelligenc.htm) · [ARTY](https://www.sec.gov/Archives/edgar/data/1100663/000119312526327921/d105344d497k.htm) |
| 바이오 | [XBI](https://www.sec.gov/Archives/edgar/data/1064642/000119312526438490/d153189d497k.htm) · [IBB](https://www.sec.gov/Archives/edgar/data/1100663/000119312526327962/d130539d497k.htm) |
| 생활필수품 | [XLP](https://www.sec.gov/Archives/edgar/data/1064641/000119312526031724/d31272d497k.htm) · [VDC](https://www.sec.gov/Archives/edgar/data/52848/000119312526502493/f46934d1.htm) |
| 금융 | [XLF](https://www.sec.gov/Archives/edgar/data/1064641/000119312526031730/d57609d497k.htm) · [VFH](https://www.sec.gov/Archives/edgar/data/52848/000119312526502495/f46937d1.htm) |
| 에너지 | [XLE](https://www.sec.gov/Archives/edgar/data/1064641/000119312526031727/d46801d497k.htm) · [VDE](https://www.sec.gov/Archives/edgar/data/52848/000005284826000644/f45466d1.htm) |
| 농업 | [MOO](https://www.sec.gov/Archives/edgar/data/1137360/000113736026000492/vaneckagribusinessetfmoosu.htm) · [VEGI](https://www.sec.gov/Archives/edgar/data/930667/000119312525336646/d51750d497k.htm) |
| 물 | [PHO](https://www.sec.gov/Archives/edgar/data/1209466/000119312526372187/d177078d497k.htm) · [CGW](https://www.sec.gov/Archives/edgar/data/1378872/000119312526079057/d12489d497k.htm) · [FIW](https://www.sec.gov/Archives/edgar/data/1329377/000144554626003280/etf1_fiw497k.htm) |
| 운송 | [IYT](https://www.sec.gov/Archives/edgar/data/1100663/000119312526375925/d44459d497k.htm) · [XTN](https://www.sec.gov/Archives/edgar/data/1064642/000119312526438504/d167560d497k.htm) |

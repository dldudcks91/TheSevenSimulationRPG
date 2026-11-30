# PLAN — 낡은 네모 (고른 표시 · 길 안내 테두리)

2026-11-29 사용자 「클릭시 네모나 튜토리얼에서 쓰는 네모 같은거를 우리게임스타일에 맞춰서 약간 낡은느김의 네모로」 · 「시안켜봐」.
**끝남 — 2026-11-30 「A로 적용해볼래?」 → A 닳은 칠을 본 구현으로 넣었다(§3 D1 ~ D8 · [ADR-1452](docs/client/adr/1452-고른-표시와-길-안내-테두리-말풍선-팻말의-선은-낡은-네모-닳은-칠-그림이다.md)).** 아래 §1 · §2 는 비교판 시절 기록이다 — 비교 줄 · `?frame=` · B · C 그림은 걷었다.

## 1. 확정 (지금 들어가 있는 것)

| 항목 | 내용 |
|---|---|
| 대상 | ① 고른 표시 — 하늘색(`--color-info`) 3px 선(SCREEN_DESIGN §2 「고른 표시」 · ADR-1323) ② 메인미션 길 안내 테두리 `.mission-ring`(주황 · ADR-1251 · ADR-1434) ③ 튜토리얼 말풍선 `.mission-coach` · 팻말 `.mission-tut-card` 선 |
| 안 바꾸는 것 | 색 · 자리 · 숨 쉬기 · 걷히는 때 · 다시 그리기 — **선의 결만** 바뀐다. 1px 고른 버튼 테두리(SCREEN_DESIGN §2 「고른 버튼」 · ADR-1227)는 그대로 |
| 시안 셋 | `A` 닳은 칠(`worn`) · `B` 쇠 모서리(`corner`) · `C` 거친 붓(`brush`) — 비교 판 `output/2026-11-29_worn_frames/board.png` · 생성기 `gen_frames.py` |
| 그림 | `src/assets/art/skins/frame_{worn,corner,brush}_{blue,orange,orange_thin}.webp` 9장(무손실 · 2배 해상도 9-slice · 변 조각은 이음매 없는 결) |
| 켜는 법 | ⚙ → 설정 → `화면` → `Frame [Now \| A \| B \| C]`(개발 환경만 · `devFrame` 저장) · URL `?frame=worn\|corner\|brush`(저장 안 함) |
| 규격 · 이력 | SCREEN_DESIGN §10 설정 표 Frame 행 · SCREEN_CHANGELOG 2026-11-29 줄 · src/dev/README `?frame=` 행 |

### 1-1. 9-slice 값 (slice 는 2배 px · CSS 는 1배)

| 안 | 고른 표시(blue) | 길 안내(orange) | 말풍선 · 팻말(thin) |
|---|---|---|---|
| A worn | 14 / 7px / 1px | 14 / 7px / m1 | 12 / 6px / 1px |
| B corner | 22 / 11px / 1px | 32 / 16px / m1 | 20 / 10px / 1px |
| C brush | 22 / 11px / 4px | 24 / 12px / m5 | 18 / 9px / 3px |

길 안내 테두리는 `border-image-outset` = m + 6px → m + 9px 을 1.6초로 숨 쉰다(`prefers-reduced-motion` 이면 멈춘다).

## 2. 지금 방식의 한계 (임시라서 생긴 것 — 본 구현에서 고친다)

- **고른 표시는 JS 가 붙인다** — outline 에는 그림을 못 달아서 `devcompare.js:paintFrames` 가 매 프레임(rAF) 고른 클래스(`on` · `sel` · `pick` · `picked` · `td-picked` · `target` · `drop-on` · `forge-selection-outline`)를 훑어 계산된 색이 하늘 · 2px 이상인 칸에 `<i class="wf-sel">` 를 넣고 원래 선을 inline `transparent !important` 로 지운다. 렌더러 규약(계산 없음 · 전체 다시 그림)과 안 맞는다
- **넘침이 잘리는 칸(영웅 카드 `hs-card` 등)은 선이 칸 안쪽에 선다** — 지금은 1px 바깥에 서는 자리다
- 색으로 고른 칸을 알아보므로 하늘색이 아닌 고른 표시나 2px 미만은 안 바뀐다

## 3. 고르면 할 일 (수정해야 할 것)

| # | 할 일 | 파일 |
|---|---|---|
| D1 | **SCREEN_DESIGN 먼저** — §2 공통 셸 「고른 표시」 · 「메인미션」 행에 고른 안의 겉모양을 적고 「2px 주황」 같은 옛 겉모양 문장을 덮어쓴다 · §10 Frame 행 삭제 | docs/client/SCREEN_DESIGN.md |
| D2 | 새 ADR — 고른 표시 · 길 안내 테두리 · 말풍선 · 팻말 선은 낡은 네모 그림(9-slice)이다. ADR-1434 의 「겉모양은 그대로다 — 2px 주황」을 대체 → 1434 「대체됨」 칸 한 줄 · 1323(색 하늘 하나)은 색 규칙이라 그대로 유지 | docs/client/adr/ · `python docs/client/adr/_build_index.py` |
| D3 | CHANGELOG 한 줄 | docs/client/SCREEN_CHANGELOG.md |
| D4 | **고른 표시를 CSS 로 옮긴다** — 각 고른 클래스 규칙에서 `outline` 을 `::after` 의사 요소 + `border-image` 로 바꾼다(JS rAF 루프 없앰). 의사 요소를 이미 쓰는 칸 · 넘침이 잘리는 칸은 하나씩 확인 | src/ui/style.css |
| D5 | `.mission-ring` · `.mission-coach` · `.mission-tut-card` 의 `:root[data-frame]` 조건을 걷어 기본 규칙으로 | src/ui/style.css |
| D6 | 임시 장치 걷기 — `mountFrameCompare` · `paintFrames` · `FRAME_KEY` · app.js import · 호출 줄 · dev/README `?frame=` 행 · `data-frame` CSS 변수 묶음 | src/ui/devcompare.js · src/ui/app.js · src/dev/README.md |
| D7 | 안 고른 두 안의 그림 6장 지우기 · assets/art README 에 `skins/frame_*` 적기 | src/assets/art/skins/ · src/assets/art/README.md |
| D8 | 검증 — 튜토리얼 · 캐릭터 · 영웅 띠 · 연구소 등록 창 · 대장간 · 작전 카드 칸 헤드리스 캡처(ko/en) · 숨 쉬기 · reduced-motion · test.html 단정 유지 | — |

## 4. 열린 질문

- A · B · C 중 무엇 — 닫힘: **A**(2026-11-30)
- 넘침이 잘리는 칸(영웅 띠 카드 · 시련의 탑 층) — 지금은 시안에서 본 대로 **칸 안쪽**에 선다. 바깥에 세우려면 렌더러가 고른 카드에 바깥 껍데기를 그려야 한다(칸 자신의 테두리를 그림으로 바꾸는 길은 카드 윗변 색이 사라져 거름)

## 5. 적용 메모 (2026-11-30)

- 고른 표시 = 고른 칸의 `::after` 한 장(`--wf-x` = 옛 바깥선 자리) · D2 Min 등급 색 칸은 고른 동안 등급 선 의사 요소를 걷는다 · 건설 부지는 칸 테두리 자체를 그림으로(`::after` = 준비 점)
- 단색으로 남긴 것 — 1px 고른 버튼 테두리 · 키보드 포커스 선 · 막힌 칸의 빨간 선 · 끄는 동안 창고 패널의 안쪽 2px 선 · 마우스 올림 테두리 · 담금질 카드 · 도서관 칸의 1px + 안쪽 그림자 고른 표시
- 후속(같은 날) — 원정 장소 줄의 고른 테두리는 출정 창이 열린 동안만 · 올린 줄 · 고른 줄 = 낡은 네모(ADR-1454) · 상단바 고른 부대 칸 = 낡은 네모 · 영웅 띠 고른 카드는 카드 바깥(`overflow: clip` + `overflow-clip-margin` · ADR-1455)
- 검증 — HEAD 사본 + 이 변경만(작업 폴더는 다른 세션 작업 중이라 안 떴다) · D2 Min · Now 두 스킨 헤드리스 캡처 · 작전 카드 넣을 칸 · 도서관 전직 갈래는 칸을 못 띄워 못 봤다(같은 칸 안쪽 규칙)

## 5. 무관한 기존 문제 (11-29 확인 · 다른 세션 작업 추정)

- `test.html` FAIL 1018/1024 — raid 2 · csv chapter · mastery_node(`cls_t3_weapon_damage_priest` stat `heal_out_pct`) · golden 2(CSV 73종 변화)
- 콘솔 `expTick` (app.js:4985) `Cannot read properties of undefined (reading 'length')` — Frame 을 안 켜도 난다

---
*마지막 업데이트: 2026-11-30*

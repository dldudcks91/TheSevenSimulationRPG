# PLAN — 11-29 몬스터 초상 다시 뽑기 (Gemini 4)

판: [11-29 다시 뽑은 몬스터 · Gemini 4](https://claude.ai/artifact/VuKMHtWM34ExL2TvB4xnAW) — 11-25 판(https://claude.ai/artifact/JZfSaC1pvvkdXy7DMVRk5A)에서 고른 결과로 다시 뽑았다.
작업 폴더: `_scratch/2026-11-29_monster_redo/` (attach · prompts · sheets · build.py · gemini_web_batch_1129.py)

## 확정 — 끝난 것

| 몬스터 | 결정 | 상태 |
|---|---|---|
| 3403 황궁 근위대장 정예 | 시트 `ch3_st4_palace_guard_captain_elite_r4_3x3_2` 5번 | ✅ 설치 — `gemini/monster/3403_elite.webp` · 칸 통째 `(688, 688, 1358, 1358)` · portrait_files.js 갱신 · 챕터 시트 3-4 다시 찍음 · faces README 두 곳 기록 |

## 수정해야 될 것 — 다시 뽑았고, 고르기 대기

시트 24장(8종 × 3)은 `faces/source/sheets/` 에 들어가 있다. 사용자가 「시트 N · M번」으로 고르면 설치한다.

| 몬스터 | 사용자 지시 | 이번 시트 | 결과 · 고를 때 볼 것 |
|---|---|---|---|
| 3402 황궁 근위궁수 정예 | 근위대장 정예 2-5 스타일로 | `ch3_st4_palace_guard_archer_elite_r5` | 사자 견갑 · 볏 투구 + 화살통. ⚠ 근위대장 정예와 화살통 말고 거의 같다 |
| 4102 트롤 주술사 정예 | 정예 느낌 나게 | `ch4_st1_troll_shaman_elite_r4` | 짐승 해골 · 뿔 · 깃털 관이 커졌다. ⚠ 시트 2 의 3 · 6 · 8번은 눈이 노랗게 빛난다(우리 결은 검은 눈) |
| 4201 서리 원혼 | 2장 스타일로 3장 (= r14 시트 2) | `ch4_st2_frost_wraith_r15` | 푸른 해골 · 녹슨 투구로 맞춰 나옴. 일부 칸 눈 빛남 |
| 4202 동결 곡성귀 | 망령 백인대장(4203) 해골 머리 넣기 | `ch4_st2_frozen_wailer_r15` | 4203 해골이 두건 안에 들어갔다 — 해결 |
| 4203 망령 백인대장 정예 | 얼굴이 너무 작다 · 비율 | `ch4_st2_phantom_centurion_elite_r5` | 해골 폭 27% → 33% (일반 4203 = 41%). ⚠ 아직 일반보다 작다 · 시트 1 은 눈 푸른 빛 |
| 5301 스카라브 병사 정예 | 폭식 색(`#e07020` 주황) | `ch5_st3_scarab_soldier_elite_r3` | 주황으로 나옴 |
| 5302 스카라브 마법사 정예 | 〃 | `ch5_st3_scarab_mage_elite_r3` | ⚠ 시트 2 · 3 의 2번은 잿빛이 남음 |
| 5303 스카라브 여왕 정예 | 〃 | `ch5_st3_scarab_queen_elite_r3` | ⚠ 시트 2 의 1 · 7 · 9번은 배 · 등껍질 잿빛이 남음 |

시트 파일명 = `source_sheet_<위 이름>_3x3_{1,2,3}.png`.

## 고른 뒤 설치 절차

1. `scripts/apply_draft_portraits_20261129.py` 의 `SELECTED` 에 고른 칸을 더한다 — 정예는 `<idx>_elite`, 일반(4201 · 4202)은 `<idx>` 로 덮어쓴다. 칸 통째 키잉 → 512² (11-25 와 같은 방식 · 얼굴 앉히기 없음)
2. **5301 ~ 5303 은 `monster.csv:face_elite` 를 0 → 1** — 안 켜면 정예 초상이 안 보인다
3. `python scripts/export_face_portraits.py --index-only`
4. 챕터 시트 다시 찍기 — `build_chapter_sheets.py 3 4` · `4 1` · `4 2` · `5 3` (고른 것만)
5. `faces/README.md` 표 · `faces/source/README.md` 「11-29 고른 칸」 절에 고른 칸 기록 · 꼬리 날짜
6. 또 다시 뽑는 몬스터가 있으면 `prompts/<이름>.txt` 고치고 `gemini_web_batch_1129.py <이름>` (있는 시트는 건너뛰니 새 slug `_rN+1` 로)

## 남은 것

- 커밋 안 함 — 사용자가 요청할 때
- Gemini Chrome 창(9222) 열려 있음 — 다 끝나면 `python scripts/gemini_web.py close`

---
*마지막 업데이트: 2026-11-30*

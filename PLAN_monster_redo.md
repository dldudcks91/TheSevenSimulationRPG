# PLAN — 몬스터 초상 다시 뽑기 (Gemini 4)

판: [12-02 다시 뽑은 몬스터 · Gemini 4](https://claude.ai/artifact/1J9KHF2Xtzh373JcMuDTFu) — 11-29 판(https://claude.ai/artifact/VuKMHtWM34ExL2TvB4xnAW)에서 고른 결과로 다시 뽑았다.
배치 · 글 · 첨부: 세션 scratchpad `redo1202/`(`gw_batch_1202.py` · `prompts/` · `attach/`) — 4 Neon · 1:1 · 시트마다 새 채팅 · 이미 받은 시트는 건너뛴다. 글은 `faces/source/README.md` 「12-02 고른 칸과 다시 뽑은 판」에 옮겨 적었다.

## 확정 — 끝난 것

| 몬스터 | 고른 칸 | 상태 |
|---|---|---|
| 3403 황궁 근위대장 정예 | `palace_guard_captain_elite_r4` 2-5 | ✅ 11-30 설치 |
| 3402 황궁 근위궁수 정예 | `palace_guard_archer_elite_r5` 2-5 | ✅ 12-02 설치 |
| 4102 트롤 주술사 정예 | `troll_shaman_elite_r4` 1-2 | ✅ 12-02 설치 |
| 4201 서리 원혼 | `frost_wraith_r15` 2-1 | ✅ 12-02 설치 — 첫 초상 |
| 4202 동결 곡성귀 | `frozen_wailer_r15` 1-1 | ✅ 12-02 설치 — 첫 초상 |
| 5301 스카라브 병사 정예 | `scarab_soldier_elite_r3` 1-1 | ✅ 12-02 설치 · `face_elite` 0 → 1 |
| 5302 스카라브 마법사 정예 | `scarab_mage_elite_r3` 2-5 **좌우 반전** | ✅ 12-02 설치 · `face_elite` 0 → 1 |
| 5302 스카라브 마법사 (일반) | 11-17 `scarab_mage_r5` 3-8 **좌우 반전** | ✅ 12-02 — 「일반 · 정예 둘 다 오른쪽 보게」 |
| 5303 스카라브 여왕 정예 | `scarab_queen_elite_r3` 1-1 | ✅ 12-02 설치 · `face_elite` 0 → 1 |

설치 = `scripts/apply_draft_portraits_20261129.py`(`SELECTED` · `RECUT` · `FLIPPED`) → `export_face_portraits.py --index-only` → 챕터 시트 3-4 · 4-1 · 4-2 · 5-3 다시 찍음 → `faces/README.md` 표.

## 고르기 대기 — 다시 뽑았다

| 몬스터 | 사용자 지시 | 시트 `faces/source/sheets/source_sheet_…_3x3_{1,2,3}` |
|---|---|---|
| 4201 서리 원혼 정예 | 「정예도 그려」 · 「투구 속 얼굴은 유지」 | `ch4_st2_frost_wraith_elite_r2` — 첨부 = 방금 설치한 `4201` |
| 4202 동결 곡성귀 정예 | 「정예도 그려」 · 「두건 속 얼굴은 유지」 | `ch4_st2_frozen_wailer_elite_r2` — 첨부 = 방금 설치한 `4202` |
| 4203 망령 백인대장 정예 | 「다시그려」 · 「투구 속 얼굴은 유지」 | `ch4_st2_phantom_centurion_elite_r7` — 첨부 = `4203` · ⚠ 해골이 일반보다 작다 → 설치 때 칸을 좁게 잘라 일반 얼굴 크기에 맞춘다 |

첫 판(`frost_wraith_elite` · `frozen_wailer_elite` · `phantom_centurion_elite_r6`)은 얼굴이 바뀌어 퇴짜 — 시트는 `sheets/` 에 남아 있다(지우라는 지시 없음).

## 고른 뒤 설치 절차

1. `scripts/apply_draft_portraits_20261129.py` 의 `SELECTED` 에 `<idx>_elite` 로 더한다(셋 다 `face_elite` 는 이미 1)
2. `python scripts/export_face_portraits.py --index-only`
3. `python .claude/skills/art-prompt/build_chapter_sheets.py 4 2`
4. `faces/README.md` 표 · `faces/source/README.md` 고른 칸 절 · 꼬리 날짜

## 남은 것

- 커밋 안 함 — 사용자가 요청할 때
- Gemini Chrome 창(9222) 열려 있음 — 다 끝나면 `python scripts/gemini_web.py close`

---
*마지막 업데이트: 2026-12-02*

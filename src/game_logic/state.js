/**
 * 게임 상태 — 생성 / 직렬화 / 모든 상태 전이(장착·고용·원정 결과 반영·재접속 시 런 마무리).
 *
 * 순수 모듈. DOM·localStorage·Date 를 모른다 — 현재 시각이 필요한 함수는 `now`(ms)를 인자로 받는다.
 * 저장은 **엔진 중립 JSON** 이다: 상태 객체 자체가 평문 데이터라 serialize 는 버전 도장만 찍는다.
 * localStorage 접근은 ui/storage.js 어댑터 한 곳에서만 한다 (CLAUDE.md 이식성 규칙 3).
 *
 * 세이브 형식 v58 (2026-11-30 · 연구 걷기 — R618 · v57 연구소 칸 — R615 · PLAN_lab_seats)
 * {
 *   version, seed, createdAt, savedAt,
 *   rosterSlots — 선술집에서 구매한 영웅 보유 칸 수. 기본 한도는 balance.csv 가 정한다.
 *   expMs    — **누적 원정 플레이 시간**(ms · 배속을 탄다). 더하는 것은 `addExpTime` 하나 · 얼마를 더할지는 화면이 정한다 · 없으면 0 · 버전 무변경 (2026-10-05 · ADR-0514 — 옛 `playMs` 는 로드가 지운다)
 *   resources: {gold, stigma},   — 가루는 v43 부터 재료 사다리(`materials.dust` · 2026-10-29 · R373)
 *   materials: {yieldId: n}   — 재료 사다리(철광석 · 약초 · 목재 · 가루 × 단계 다섯 — 최하급 = `lab_material.csv:material_id` · 가루 `dust` · 위 단계 = `material_synth.csv`). 없으면 {} (2026-09-15 · R96 · v43 가루 · R373) · 연구소 · 분해 · 도박장 · 합성이 채운다
 *   resourceProduction: [{post, at, carry}] — 재료별 생산 시계(`post` = 재료 지점 id). carry = 다음 1개의 소수 진행도(2026-10-16 · v42 `tier` 걷음 · R356)
 *   labNodes: {'줄:지점': lv} — 연구소 지점 레벨 — **보관만**(2026-11-30 · R618 D15 — 칸 레벨 이관 재료 · 읽는 코드 없음 · 로드는 1 이상 정수만 남기고 표에 없는 지점 · 최대를 넘는 값도 그대로). 0 은 안 적는다 · 없으면 {} (2026-10-21 · R298 —~~labLevels {'줄:단계': lv}~~ 2026-10-18 R288 은 로드가 지운다)
 *   ~~labResearch: {line, node, lv, at, until, paid} | null — 하고 있는 연구 하나(R298)~~ — **v58 걷음**(2026-11-30 · R618 — `upgradeV57` 이 진행 중 연구의 비용을 돌려준다)
 *   labReg: {uid: 칸} — 연구소 칸 등록(`lab_seat.csv:seat` — **v57** · 2026-11-30 · R615 · ~~{uid: 줄}~~ v56 까지). 한 영웅은 한 칸 · 한 칸에 한 영웅 · 산출은 칸이 정한다 · 없으면 {}
 *   mainMission: {met: [id], got: [id], ev: [event]} — 메인미션(`main_mission.csv`) · 채운 줄 · 받은 줄 · 한 번이라도 일어난 사건 · 버전 무변경 (2026-11-17 · R524)
 *   labSince: {uid: ms} — 등록한 시각(수색 · 대장간 줄 시계가 여기서 선다 · ~~숙련~~ R612) · labClock: {gamble, train, lib} — 도박장 · 훈련 · 도서관 시계(lib = 줄 하나 `{at, carry, rolls}` · R546) · 버전 무변경 (2026-10-21 · R298)
 *   labForge: {clocks: {heroUid: {at, carry, rest?: true}}} — **연구소 대장간 줄 = 담금질 시계** (v51 · 2026-11-24 · R574 · **2026-11-29 · R612 버전 무변경**) ·
 *     clocks = 등록한 영웅마다 시계(at = 진행을 잰 시각 · carry = 쌓인 진행 0 ~ 1 · rest = 붙일 곳이 없어 쉰다) · ~~slots 공용 장비 칸 · make 목표~~ R612 걷음(옛 칸 장비는 로드가 창고로)
 *   potions: {potionId: n}    — 물약 재고(v32 · R124). 마시면 준다(`advanceRun`) · 상단에서 사면 는다 · 0 이면 키가 없다. 새 게임 = `start_owned` 개수. 칸 구성은 편성이 든다
 *   heroes: [{uid, name, tier, sin, cls, trait, face, level, xp, mastery, masteryPoints, innate, stats, equipped:{position: itemUid|null}}],
 *     — tier = 일반 | 매직 | 레어 | 유니크 | 성장(고블린 — 2026-10-27) (`hero_tier.csv`). ~~caps(개체별 히든 상한)~~ 는 **v15 에서 사라졌다** —
 *       상한이 전 영웅 공통 하나가 되어(hero_design §4-3) 개체가 들 것이 없다
 *     — face = 초상 id `'<classId>_<k>'` 문자열 | null. **제 직업 풀에서** 생성 시 한 번 굴리고 이후 불변 —
 *       innate 와 같은 층이다 (2026-09-06 저장형 · 2026-09-07 직업 분류). 풀이 0장인 직업(마법사)은 `null` = 초상 없음.
 *       로직은 그림을 모른다 — id 하나만 든다. 어느 파일인지는 화면이 정한다(`ui/mock.js:heroFace`).
 *       화면이 이름 해시로 매번 다시 계산하던 것을 저장으로 바꾼 것이다 (SCREEN_DESIGN §5 · DEV_PLAN 부채 #36)
 *     — innate = 고유 스킬 id. **생성 시 한 번 굴리고 이후 불변**이다 (hero_design §1).
 *       배정은 `skill.activesFor` 가 1번 칸에 싣는다 — 저장하는 건 굴린 결과 하나뿐
 *     — mastery = {nodeId: rank} 찍은 것만 담는다(0은 안 담는다) · masteryPoints = 남은 포인트.
 *       죄종·직업 마스터리와 전직 트리가 같은 스킬 포인트 지갑을 쓴다 (2026-11-01 · skill_design §4).
 *       **포인트 = 레벨** — 태어날 때 `mastery_point_start` · 레벨업마다 `mastery_point_per_level` (v47 · 2026-11-12 · R435)
 *     — position = 착용 위치 id. 부위 7종 · 위치 8개 (반지 ×2 = ring1/ring2, 나머지는 부위 id 그대로).
 *       보조(offhand)는 2026-09-01 한손 개념 폐지와 함께 사라졌다
 *   presets: [{party: [uid], formation: {tpl, ranks}, potionSlots: [potionId|null], potionHp?, tactics: {'1', '2', '3'}}], preset: n, items: {uid: item}, bags: [[uid]],
 *     — bags = **부대마다 인벤토리 — v40** [2026-10-06 · SCREEN_DESIGN ADR-0521] · 길이 = presets · 자리 + 1 = 편성 번호(`runs` 와 같은 색인) · 상한은 하나마다 `limitsOf.bag`.
 *       드롭은 나간 부대의 것에 · 해제 · 꺼내기 · 구매 · 제작은 부르는 쪽이 넘긴 번호(`no`)에 들어간다 (옛 `bag` 하나 → v39 까지)
 *     — salvageRules · salvageLogs = **자동 분해 규칙 · 최근 분해 — 부대마다 · v41** [2026-10-22 · R316] · `bags` 와 같은 색인 · salvageSlots = 프리셋 칸(계정 · 사본)
 *       (옛 계정 규칙 `autoSalvage` 하나 → v40 까지 · INTERFACE §4)
 *     — presets = **편성**(v32 · R122 · 길이 = `limitsOf(state).presets` — 진행이 연다(`balance.csv:preset_unlock_n` · 2026-11-24 · R571 — 옛 탐험 r1 · r5)) · preset = 고른 편성 번호(1 부터).
 *       party = **편성한 순서 그대로** · `party[0]` 이 리더 · **새 게임은 전부 빈 배열**이다 (2026-09-09).
 *       **한 영웅은 한 편성에만 든다 — v38** [2026-09-23 · 다부대] — 편성이 곧 부대라 겹치면 한 사람이 두 부대에 선다.
 *       `toggleParty` 가 넣을 때 다른 편성에서 빼고(이동), 로드도 같은 규칙으로 걸러 낸다 (옛 규칙 = 여러 편성에 들어도 됨)
 *       potionSlots = 물약 칸 구성(길이 = `potion_slot_max` · null = 빈 칸) — 런을 열 때 · 라운드마다 재고에서 앞 칸부터 채운다 (R124 · R315)
 *       tactics = **이 편성의 작전 카드 칸 셋**(편성마다 · v34 · R129 · 칸 셋 v52 · R586) — 아래 `presets[*].tactics` 줄
 *     — items[*].proc = **목걸이 발동 스킬** `{trigger, skill, v}` (목걸이만 · v33 · 2026-09-21 · ⚠ 전투는 안 읽는다 — 설명에만).
 *     — ~~items[*].skill = 무기가 담은 액티브 id~~ — **2026-09-29 삭제**(R179 · 스킬북 skill_design §2-1) · 로드가 지운다
 *   books: {skillId: n}   — **스킬북 재고**(R179 · 버전 무변경) — `learnBook` · `salvageBook` 이 소모한다 · 처치 · 탐험 동굴 · 연구소 도서관 줄 · 상단 · 영웅별 첫 책 보상으로 얻는다
 *     ~~blueprints~~ — **스킬 도안 재고 2026-11-15 · R504 삭제** · 로드가 장수만큼 `books` 에 더하고 키를 지운다 (INTERFACE §4)
 *     ~~bookSeen~~ — **본 책 목록 2026-11-18 · R543 삭제**(제작 목록 = 직업 스킬 전부) · 로드가 키를 지운다 (INTERFACE §4)
 *   skillShards: n — 스킬 조각(R540 · 버전 무변경) — `salvageBook` · 연구소 도서관 줄(`libSettle` · R546)이 더하고 `craftBook` 이 쓴다
 *     heroes[*].bookSkill = 책으로 배운 액티브 id(선택 필드) — 액티브 둘째 칸(`skill.activesFor`) · 다른 책을 쓰면 덮어쓴다
 *     heroes[*].skillLv = {skillId: n}(선택 필드 · 2026-10-06 · R216) — 기본 스킬(고유 · 배운 칸)의 업그레이드 횟수 · 같은 책을 읽으면 +1
 *     heroes[*].advanceUp = n(선택 필드 · R216) — 전직 스킬 줄 **크기** 랭크(레벨 = 1 + n · 공용 스킬 포인트 n) · 2026-11-13 R471 — 5레벨 간격 해금 퇴역
 *     heroes[*].advanceVar = [변형1, 변형2](선택 필드 · v48 · R471) — 스킬 줄 변형 랭크 · 둘 다 0 이면 키가 없다
 *     heroes[*].advanceCommon = [칸1, 칸2, 칸3](선택 필드 · v48 · R471) — 갈래 공통 줄 랭크 · 다 0 이면 키가 없다 · 줄마다 합 ≤ [balance.csv:advance_row_points]
 *     heroes[*].stars · starSpent = n(선택 필드 · 2026-11-11) — 만렙 뒤 채운 별 · 능력치에 넣은 별(`spendStar`) · 만렙 영웅의 xp 는 다음 별까지 모은 양
 *   progress: {cleared: [stageId], clearedIn: {단: [stageId]}},   // ~~peakTotal 합산 레벨 도달 최고치(v37)~~ 는 2026-11-24 걷었다(R571 · 로드가 지운다 · 버전 무변경) · ~~levelUp = 스테이지별 올린 양~~(R87) — **2026-09-29 위험도 폐지로 삭제** · 로드가 지운다 · cleared = 첫 단(노말) · clearedIn = 나머지 단 (2026-10-10 · R236 · 버전 무변경)
 *   difficulty: 단 id            — **고른 난이도** (2026-10-10 · R236 · 없으면 첫 단) · 부대 자리 · 리포트의 `difficulty` = 그 런의 단 (몬스터 레벨 = `stage.csv:dlvl` + 단의 더하기 · 만렙에서 자른다)
 *   codexExp: {monsterId: n}     — **도감 레벨의 출처** — 누적 도감 경험치 · 처치 하나 = 그 런 단의 `codex_exp` (monster_design §8 · 2026-10-10 · R239 — ~~codexKills 누적 처치 수~~ 09-21)
 *   codexSeen: [monsterId]       — **본 몬스터** — 전장에 선 몬스터(원정 · 탐험 · 시련의 탑 · 걸음마다) · 도감 카드를 연다(`codexKnown`) · 없으면 [] (2026-12-02 · R633 · 버전 무변경)
 *   ~~skillCodexExp~~ — 2026-10-20 걷었다(R293 · 스킬 도감 = 레벨 없는 목록 — monster_design §8-1) · 로드가 지운다
 *   bossDown: {"단|stageId": ms} — **챕터보스가 죽은 실제 시각** (2026-10-10 · R240 · 버전 무변경) — 돌아오는 시각 = 값 + `boss_respawn_sec` 초 · 그동안 그 칸 × 단으로는 어느 부대도 못 나간다 (base_expedition_design §1-2)
 *   counters: {hero, item, battle, tavern, upgrade, visit, make, gamble, commission, shop, tacticEquip, tacticEnchant, tacticDrop, tacticSynth, labTemper},   // labTemper = 연구소 대장간 줄 담금질 회차(R612 · 선증가 · 없으면 0 · make 는 더 안 오른다) · tacticEquip · tacticEnchant · tacticDrop · tacticSynth = 작전 카드 장착 · 인챈트 · 드랍 · 합성(R611 · 버전 무변경) 굴림 회차(v52 · R586 · 선증가 · ~~tactic 옛 리롤 회차~~) · visit = 수색 번호(시간으로 온 영웅마다 +1 · 2026-10-19 · ~~search~~ 수색 회차는 로드가 지운다) · shop =상단 목록 번호(교체마다 +1 · 2026-10-16 · 없으면 0) · upgrade = 강화 굴림 회차(R253 · 2026-10-14 다시 오른다 — R95(2026-09-15)부터 그때까지는 자리만 있었다 · 옛 값에서 이어 센다) · make = 제작 회차(R96 · 없으면 0) · gamble = 도박장 판 수(R149 · 없으면 0) · commission = 굴린 의뢰 카드 수(R153 · 없으면 0) · mg = 자원 미니게임 판 수(2026-10-06 · 없으면 0 · 짝 필드 `mgPlay = {no, post, done}`(v42 `tier` 걷음) — 옛 세이브의 `hour` · `n` 은 안 읽는다 · 옛 관전 창 미니게임의 `dwatch` · `dwBoost` 는 안 읽는다)
 *   commissions: {cards: [{no, sin, grade, tpl, kind, axis, ref, need, gold, have?}], fame, sins}   — **의뢰 게시판** (R153 · 버전 무변경 · base_expedition_design §1-3) · `sins` = 죄종별 수령 횟수(도감 죄종 칸 · R457).
 *     `fame` = 누적 수령 수(이름은 옛 명성 경험치 그대로 — 2026-11-26 · R592 부터 레벨을 정하지 않는다 · 의뢰 레벨 = 연구소 수색 줄 「의뢰」 지점 · 이 수는 그 연구의 문턱 · 버전 무변경 — 없으면 0) ·
 *     자리 순서 그대로 · **굴린 순간의 내용을 박는다**(대상 풀이 그때의 진행에 달려 있다 — 수색 스냅샷과 같은 이유) · `have` 가 있으면 받아 둔 것 · 없으면 게시판에 걸린 것
 *   stageDecks: {"난이도|칸|라운드": {next, free:[{no,seed}]}} — v44. 소진한 판은 돌아오지 않는다. 미완료 판은 씨앗과 함께 반환한다.
 *   runs: [{stageId, preset, difficulty, repeat, auto, lastAt, durationSec, active, stageSeeds?} | null],   // **부대마다 하나 — v38** [2026-09-23 · 다부대 · GAME_DESIGN §1-1] — 옛 `run`(단수) 대체.
 *     길이 = presets 와 같고 **자리 + 1 = 편성 번호**(부대 = 편성이다) · 안 나간 편성은 null · 동시에 active 일 수 있는 수는 `limitsOf(state).expeditions`.
 *     active = 그 부대가 도는 중(v25 · R89) — 불러온 세이브에 서 있으면 끊긴 원정이다 · preset = 나간 편성 번호(자리와 같다 · v32) ·
 *     ~~fallen = 이 런에서 쓰러져 있는 영웅(R130)~~ — 2026-10-21 걷었다(R300 · 읽던 잠금이 사라졌다) · 로드가 지운다 ·
 *     **auto — v39** = 그 부대가 **이어 가는 중**(런이 끝나면 다음 런이 나간다 · 출발이 켜고 철수 · 끊기가 끈다) ·
 *     repeat = **장소 안 순환**(v39 부터 — 끄면 다음 칸으로 전진 · base_expedition_design §1 · PLAN_stage_segments D7 · D8)
 *   reports: [{...}]             — 리포트 목록. **최신이 맨 앞**이고 **부대마다** [balance.csv:report_keep] 개까지 남는다 (v21 · 부대마다 2026-10-14 · ADR-0622).
 *     반복 원정은 이기는 동안 런을 잇는데, 칸이 하나면 앞 런이 매번 덮여 사라졌다 (SCREEN_DESIGN §4-3)
 *   notice: {kind:'runClosed', runs: [{stageId, at}], stageId, at, seenAt} | null   — 재접속 알림 (배너 1회).
 *     `runs` = **끊은 부대마다 한 줄 — v38**(편성 번호 순) · `stageId`·`at` 은 그중 첫 줄을 그대로 둔 것이다(한 부대만 돌던 화면이 안 깨지게)
 *   tavern: {rerolledAt: ms|null, hired: [슬롯번호], kept: [슬롯번호]} — 마지막 교체 시각 · 고용한 칸 · 보관한 칸. 교체는 무료 · 쿨다운 중 불가(2026-10-31).
 *     명단 자체는 저장하지 않는다(시드+카운터로 재현) — 저장하는 건 「언제 갈았나」와 「몇 번 칸을 샀나」뿐이다
 *   joins: [{no, hero, arrivedAt, src}]   — **수색 칸** · 도착 순 (2026-10-09 가입 희망 · 2026-10-19 수색 · base_expedition_design §2-4).
 *     `src` = 어떻게 왔나 — `'visit'`(연구소 줄이 연 시계) · `'caravan'`(탐험 마차 · 지금은 개발 경로뿐). **떠나지 않는다** — 돌려보낼 때까지 남는다(~~leavesAt~~ 2026-10-19).
 *     `hero` = 후보 개체를 통째로 박는다 — 굴린 순간의 것이 계약이다(다시 굴리지 않는다). **버전을 안 올린 필드다**(INTERFACE §4)
 *   visit: {nextAt: ms|null, left: ms|null} | null   — **수색 시계** [2026-10-19]. null = 그 줄이 안 열렸다(연구소 · 선술집 영웅 고용 전 — 2026-11-14 「간격」 연구를 안 기다린다).
 *     흐르는 중 = `nextAt`(다음 사람이 오는 시각) · **칸이 다 차 멈춘 동안** = `left`(멈췄을 때 남은 시간) — 비면 그때부터 `left` 뒤에 온다.
 *     꺼져 있어도 흐른다(연구소의 오프라인 상한을 안 받는다 — 칸 수가 상한이다). 「간격」 지점(`labNodes['visit:interval']`)은 속도만 민다(2026-11-14)
 *   presets[*].tactics: {'1': Slot|null, '2': Slot|null, '3': Slot|null}   — **작전 카드 칸 셋 — v52 · 키 = 칸 번호 v55** [2026-11-25 · R586 · 2026-11-27 PLAN_tactic_tags D8 · tactic_card_design §3] ·
 *     `Slot = {card, grade, lines: [{id, grade, m}]}` — 카드(`tactic_card.csv:card_id` · 어느 칸이든 · 한 편성에 같은 카드 · 같은 태그는 한 장 — 장착이 막는다) · 카드 등급(옵션 줄 등급의 천장) · 옵션 줄(장착할 때 굴린다 · m = 범위 배수 소수 넷째 자리 · 값은 m 으로 다시 잰다).
 *     편성마다 한 벌 · 열린 칸 수는 계정(지휘 천막 랭크)이라 세이브에 없다 · ~~`{slots: {칸번호: {id, grade}}, locked}` 칸 다섯 · 첫 배정 · 잠금(v34 ~ v51)~~ 은 v52 업그레이드가 버린다
 *   tacticBag: {"card|grade": n}   — **작전 카드 가방 — v52** · 옵션이 없어 같은 카드 · 등급은 개수로 쌓인다 · 1 이상 정수 · 칸 상한 없음 · 드랍 · 첫 카드가 넣고 장착 · 분해가 뺀다
 *   tacticUsed: [Slot]   — **사용한 작전 카드 — v53** [2026-11-26 · R589] · 칸에서 빠진 카드를 옵션 줄째 보관(`Slot` 과 같은 모양) · 계정 하나 · 맨 앞 = 최근에 빠진 것 ·
 *     상한 `tactic_used_cap` 은 새 카드로 바꾸기만 막는다(넘친 항목을 지우지 않는다) · 장착(`equipUsedTactic`) · 버리기(`discardUsedTactic` · R611)가 뺀다
 *   ~~tacticShards~~ — 카드 조각(v52)은 2026-11-29 걷었다(R611 — 분해가 없다 · 인챈트는 골드만) · 로드가 지운다
 *   tacticStarter: [slot]   — **첫 카드를 준 칸 번호 — v52 · 칸 번호 v55** · 한 번만 준다(칸 순) — 칸 1 = 시작 카드(새 게임 때 · 편성 1 진형 · `tactic_card.csv:start_tpl` · 2026-11-30) · 칸 2 · 3 = 칸이 처음 열릴 때(`tactic_card.csv:starter`)
 *   ~~killsTogether~~ — 함께 잡은 몬스터 수(R441) · 2026-11-25 걷었다(R586 — 5랭크 조건이 사라졌다 · v52 업그레이드가 지운다)
 *   buildings: {buildingId: rank}   — **건물 랭크 — v37** [2026-09-22 · R137 · construction_draft §11] · 0 은 안 적는다.
 *     **「무엇이 열렸나」는 저장하지 않는다** — `construction.js` 가 부를 때마다 표에서 센다(표를 고치면 옛 세이브도 따른다)
 *   ~~research: {researchId: level}~~ — 건설 연구 레벨(v37 ~ v43 · 항목이 없어 언제나 {}) · 2026-10-29 걷었다(R195 — 사용자 09-30 「연구 완전히 삭제」 · 로드가 지운다 · 버전 무변경)
 * }
 *
 * **버전** — `deserialize` 는 **v38 ~ v58 를 연다** — 옛 버전은 한 단계씩 올린다. 그 전 세이브(v1 ~ v37)는 던지고 시작 화면이 새 게임으로 받는다
 *   [2026-09-23 · 사용자 지시 「끊어」 · 다부대]. 다음 버전이 생기면 같은 자리에서 한 단계씩 올린다 (INTERFACE §4)
 */

import { makeRng, deriveSeed } from './rng.js';
import { planStageSeeds, validateStageGrant, reserveStageSeeds, consumeStageRound, releaseStageSeeds, validateStageDecks } from './stage_seed.js';
// ~~능력치 계수(`statCoef`) — 자원 파견의 산출 속도가 담당 능력치를 탄다~~ — 2026-10-18 연구소에서 영웅 배치를 걷어 쓰는 곳이 사라졌다(R283)
// 건설 어휘 — 창구가 모르는 이름을 거절하는 데만 쓴다(시스템 주입이 아니다 · skill_effects.js 와 같은 취급)
import { TARGETS as CN_TARGETS } from './construction.js';
// 의뢰 어휘 — 로드가 모르는 어휘의 카드를 거르는 데만 쓴다(같은 취급 · R153)
import { AXES as CM_AXES } from './commission.js';

export const SAVE_VERSION = 59;

/**
 * @param {object} deps
 *   hero, item, battle, skill, tactic — 각 시스템 / balance / equipSlots [{id, part}] (착용 위치 8개) / stages(byId) / stageOrder [id...]
 *   monsters(byId) / codex {levels:[exp_total...](codex_level.csv 레벨순 — 누적 도감 경험치 문턱), steps:[{reward, value}](같은 표 — 레벨 n 이 속한 구간 · 같은 reward 가 이어진 행 = 한 구간 · 2026-10-18 R286 · 2026-11-18 R539), gradeMult:{grade: n}(spawn_grade.csv:codex_exp_mult — 처치 하나의 도감 경험치에 곱하는 등급 배율 · 없는 등급은 1 · R539), options:[{monsterId, stat, value, farm, farmValue, fight, fightValue}](codex_option.csv — Lv4 몬스터다운 전투 옵션 + Lv1 · Lv2 칸 · 2026-10-22 R314), races:{typeId: {ko, en}}(monster_type.csv — 종족 이름 · R314 · 2026-11-14 R494 부류 → 종족)}
 *   sins [죄종 id...] — 탐험 이야기의 `sin` 컬럼 검증에만 쓴다 (~~수색 이야기 · 만남 · 답~~ 표는 2026-10-19 수색과 함께 삭제)
 *   labSeats [{seat, group, line, ord, kind}] (lab_seat.csv — 연구소 칸 · 행 순서 · `kind` = 하는 일 `SEAT_KINDS` · 2026-11-30 · R615)
 *   labSeatLevels [{level, sec}] (lab_seat_level.csv — 칸 레벨 n 한 칸에 드는 초 · 레벨 1 부터 빈틈없이 · 끝 = 마지막 행 · 2026-12-02 · R626)
 *   makeRecipes {part: {ore, timber, dust}} (make_recipe.csv) · labMaterials [{post, id, ko, en, yieldPerHour}] (lab_material.csv — 연구소 「자원」 줄의 재료 셋 = **하급** · 생산 · 제작 · 도박장 · 처치 재료가 같은 id 를 쓴다 · 2026-10-25 R356)
 *   materialSynth [{id, from, need, gold, ko, en}] (material_synth.csv — 위 단계 재료와 그 합성 · `from` 사슬이 줄 · 단계를 정한다 · 2026-10-27 R359)
 *   potions [{id, kind, tier, ko, en, heal, craftGold, startOwned}] (potion.csv 행 순서) — 물약 단계 표 · startOwned = 시작 개수 (battle_design §7-1 · item_design §7-4 · R103 · R124) · 만들 수 있는 단계는 대장간 랭크가 연다(R137)
 *   construction — 건설 시스템(`construction.js` · 표 넷을 든다 · INTERFACE §2-14 · R137)
 *   gamble — 도박장 슬롯(`gamble.js` · 표 넷을 든다 · 한 판을 굴린다 · INTERFACE §2-15 · R149)
 *   commission — 의뢰(`commission.js` · 표 넷을 든다 · 카드 한 장을 굴리고 처치 · 드롭을 대조한다 · INTERFACE §2-16 · R153)
 *   endlessFloors [{floor, stage_id, round_type, monster_level, difficulty_id}] (endless_floor.csv 원시 행) — 무한의 탑 층 · 한 줄 = 한 층 · 검증은 생성 때 (2026-11-19 · R554)
 *   openAll — `() → bool` 선택 · **개발 장치**(관리자 모드) — 켜져 있으면 「무엇이 열렸나」가 모든 건물을 최대 랭크로 친다(`openRanks`) · 스테이지도 `chapter_open_max` 장까지 전부 열린다(`stageUnlocked` · INTERFACE §2-7 · 그 뒤의 장은 켜도 잠긴다 · R227) · 도감 몬스터 카드도 전부 열린다(`codexKnown` · R633 — `codexSeen` 은 안 쓴다)
 */
export function createGameSystem(deps) {
    const { hero: H, item: I, battle: BT, skill: SK, tactic: TC, construction: CN, gamble: GB, commission: CM, balance: B } = deps;
    // 굴림 시드 공급자 [2026-11-25 · R580 · INTERFACE §5-1 「시드 공급자」] — 세이브 시드에서 나오는 굴림은 모두 이 함수 하나를 지난다.
    //   `(state, 솔트, 번호) → uint32` · 기본 = `deriveSeed(state.seed ^ 솔트, 번호)`(지금 값 그대로) · 온라인 모드 서버는 비밀값으로 만든 시드를 넘긴다(ONLINE_MODE §5)
    const seedOf = (() => {
        const given = deps.seedOf;
        if (given == null) return (state, salt, no) => deriveSeed(state.seed ^ salt, no);
        if (typeof given !== 'function') throw new Error('seedOf: 함수가 아니다 (INTERFACE §5-1)');
        return (state, salt, no) => {
            const s = given(state, salt, no);
            if (!Number.isInteger(s) || s < 0 || s > 0xFFFFFFFF) throw new Error(`seedOf: 솔트 ${salt} · 번호 ${no} → '${s}' — uint32 가 아니다 (INTERFACE §5-1)`);
            return s;
        };
    })();
    if (!Number.isInteger(B.advance_row_points) || B.advance_row_points < 1)
        throw new Error('advance: advance_row_points must be a positive integer');
    const rosterPrices = String(B.roster_slot_prices).split('|').map(Number);
    if (rosterPrices.some(price => !Number.isSafeInteger(price) || price <= 0))
        throw new Error('tavern: roster_slot_prices must contain positive integer prices');
    // 진행이 여는 칸 [2026-11-24 · R571 · PLAN_building_ranks E1 · E3 · INTERFACE §2-7] — 편성 +1 문턱 `preset_unlock_<n>`(n = 1 부터 이어진 것).
    //   문턱은 건설 표와 같은 문법(`construction.parseRequire`)이고 **진행 조건만** 받는다(건물 · 영웅 레벨은 받지 않는다)
    //   ~~보유 칸 무료 셋(`roster_free_require` · `roster_free_slots` — 노말 5장 클리어)~~ — 걷었다(2026-11-24 사용자 「나이트메어 갈때 3칸 안열려 다시 롤백해 삭제해」 · R578)
    const PROGRESS_KINDS = ['stage', 'chapter', 'difficulty'];
    const progressRequire = key => {
        if (typeof B[key] !== 'string') throw new Error(`balance: ${key} '${B[key]}' — 문턱 칸이 아니다('chapter:5' 처럼 · INTERFACE §2-7 · R571)`);
        const req = CN.parseRequire(B[key], `balance.csv:${key}`);
        if (!req.length || req.some(c => !PROGRESS_KINDS.includes(c.kind))) throw new Error(`balance: ${key} '${B[key]}' — 진행 조건(stage · chapter · difficulty)만 하나 이상 (R571)`);
        return req;
    };
    const PRESET_UNLOCKS = [];
    for (let n = 1; `preset_unlock_${n}` in B; n++) PRESET_UNLOCKS.push(progressRequire(`preset_unlock_${n}`));
    const maxRoster = B.roster_cap + rosterPrices.length;
    const rosterSlotCount = n => Number.isSafeInteger(n) ? Math.min(rosterPrices.length, Math.max(0, n)) : 0;
    const clone = v => JSON.parse(JSON.stringify(v));

    const positions = deps.equipSlots.map(s => s.id);
    const positionsOf = part => deps.equipSlots.filter(s => s.part === part).map(s => s.id);

    /* ── 신단 [2026-09-29 · base_expedition_design §1-2] — 이긴 칸 뒤 칸 I → II · II → III 으로 넘어갈 때 하나가 서고 다음 칸의 파티 전원이 입는다 ── */

    /** 신단 효과가 올릴 수 있는 이름 — **전술 보너스 채널(`hero.computeCombat` 의 flat)이 읽는 것**만 · 경험치는 `settleRound` 가 따로 곱한다 */
    const SHRINE_STATS = ['atk_pct', 'cooldown_reduction', 'life_steal', 'res_all', 'hp_pct', 'xp_gain_pct', 'item_find', 'gold_find'];
    /** 신단 표 — `shrine.csv` 를 id 로 묶은 것 · 행 순서가 뽑기 순서다. 비어 있으면 신단이 안 선다 */
    const shrineList = deps.shrines ?? [];
    const shrineById = (() => {
        const bad = why => { throw new Error(`shrine: ${why}`); };
        const map = {};
        for (const s of shrineList) {
            if (!s?.id || map[s.id]) bad(`id '${s?.id}'`);
            if (!s.ko || !s.en) bad(`${s.id} — 이름이 비었다`);
            const fx = Object.entries(s.fx ?? {});
            if (fx.length === 0) bad(`${s.id} — 효과가 없다`);
            for (const [stat, v] of fx) {
                if (!SHRINE_STATS.includes(stat)) bad(`${s.id} — 모르는 능력치 '${stat}'`);
                if (!(Number.isFinite(v) && v > 0)) bad(`${s.id} — ${stat} 값 '${v}'`);
            }
            map[s.id] = s;
        }
        return map;
    })();
    /** 그 신단의 효과 한 값(없으면 0) */
    const shrineFx = (id, stat) => shrineById[id]?.fx?.[stat] ?? 0;
    /** 전술 보너스 `{flat, dr}` 에 신단 효과를 더한 **새** 묶음 — 원본을 안 바꾼다 */
    const withShrine = (bonus, id) => {
        const s = shrineById[id];
        if (!s) return bonus;
        const flat = { ...(bonus?.flat ?? {}) };
        for (const [stat, v] of Object.entries(s.fx)) if (stat !== 'xp_gain_pct') flat[stat] = (flat[stat] ?? 0) + v;
        return { flat, dr: (bonus?.dr ?? []).slice() };
    };
    /** 이긴 칸 다음에 신단이 서는 칸 — **같은 장소의 바로 다음 칸**(칸 번호 +1)일 때만 그 칸 id · 아니면 null(장소 사이 · 순환의 III → I · 칸 하나인 장소) */
    const shrineTarget = stageId => {
        const nx = deps.stageOrder[deps.stageOrder.indexOf(stageId) + 1];
        return nx != null && samePlace(nx, stageId) && deps.stages[nx].cell === deps.stages[stageId].cell + 1 ? nx : null;
    };

    /* ── 생성 · 직렬화 ── */

    const emptyEquip = () => Object.fromEntries(positions.map(p => [p, null]));

    function addHero(state, h) {
        state.counters.hero += 1;
        h.uid = `h${state.counters.hero}`;
        h.equipped = { ...emptyEquip(), ...(h.equipped ?? {}) };
        // 성장 영웅은 들어오는 순간 성장 씨앗을 박는다 — 새 게임 · 수색 고용 어느 길이든 (rng 0 · R365 · 수색 2026-11-17 R525 · INTERFACE §5-1)
        if (h.tier === 'growth' && !Number.isInteger(h.growthSeed)) h.growthSeed = growthSeedOf(state, h);
        state.heroes.push(h);
        return h;
    }
    /** 성장 영웅(고블린)의 성장 굴림 씨앗 — 솔트 `0x60B1` · 번호는 그 영웅의 번호(uid `h<n>`) · 시드 공급자를 지난다 · rng 0 (2026-10-29 · R365 · INTERFACE §5-1) */
    const growthSeedOf = (state, h) => seedOf(state, 0x60B1, Number(h.uid.slice(1)));
    function addItem(state, it) {
        state.counters.item += 1;
        it.uid = `i${state.counters.item}`;
        state.items[it.uid] = it;
        return it;
    }
    /**
     * 시작 장비 한 벌 — **일반 무기 + 일반 갑옷**을 입힌다 (hero_design §1). 새 게임의 시작 영웅과 **선술집에서 온 영웅**(명단 · 수색)이 같은 한 벌이다 [2026-09-25 사용자 지시].
     *   무기 → 갑옷 — **이 순서가 계약이다**(INTERFACE §5-2). 바로 입으므로 가방 칸을 안 먹는다 · ~~무기 스킬 풀에서 고유 스킬을 뺀다~~(2026-09-29 R179 — 무기가 스킬을 안 담는다)
     */
    function equipStarter(state, h, rng) {
        const w = addItem(state, I.startingWeapon(rng, h.cls));
        h.equipped.weapon = w.uid;
        const a = addItem(state, I.startingArmor(rng));
        h.equipped.armor = a.uid;
    }

    /**
     * 새 게임 — 확정한 시작 영웅 3명이 곧 로스터다. 각자 **일반 무기 + 일반 갑옷**을 입고 시작한다 [개정 2026-09-14 · R86 · hero_design §1] —
     *   무기는 제 직업 무기군이다(~~고유와 같은 스킬을 담지 않는다~~ — 2026-09-29 R179 무기가 스킬을 안 담는다 · 첫 파티의 딜 · 힐 보장은 고유가 든다 — hero.rollStartParty).
     * **파티는 비어 있다** [사용자 지시 2026-09-09 · SCREEN_DESIGN §5] — ~~로스터가 곧 파티~~ 폐기.
     *   자동으로 채우면 플레이어가 **편성을 한 번도 안 하고** 첫 원정을 떠나므로 편성이 결정이라는 것을 배울 자리가 없다.
     *   **처음 고른 영웅이 리더**가 되는 것은 새 규칙이 아니다 — `party` 는 넣은 순서 그대로이고 리더는 `party[0]` 이다.
     * ⚠ 전투를 바로 돌리는 쪽(골든 · 단정 · `?dev=battle|play|offline`)은 **직접 안 채운다** [2026-09-21 · ADR-0227] — 편성 1 이 이미 차 있어서
     *   `toggleParty` 를 또 부르면 **빼기로 뒤집힌다**
     */
    /**
     * 「무엇이 열렸나」가 세는 랭크 — 세이브의 `buildings` · **`deps.openAll()` 이 켜져 있으면 모든 건물의 최대 랭크** [2026-09-24 · 개발 장치 — 관리자 모드 · INTERFACE §2-7].
     *   세는 자리는 셋이다(`limitsOf` · `hasFeature` · `constructionState.tabs`). 짓기 쪽(건설 탭의 랭크 · 다음 랭크 · `construct`)은 안 거친다 — 실제 랭크를 본다.
     *   스테이지는 이 랭크가 아니라 `stageUnlocked` 가 `openAll()` 을 직접 본다(직전 클리어를 건너뛴다 · 장 잠금은 `chapter_open_max` 까지 그대로 · R227)
     */
    const openAll = deps.openAll ?? (() => false);
    const maxRanks = Object.fromEntries(CN.list.map(b => [b.id, b.maxRank]));
    const openRanks = state => (openAll() ? maxRanks : state?.buildings ?? CN.startRanks());
    /**
     * 장을 여는 칸 — `{장: 앞 장의 보스 칸}`(`stage.csv:boss_grade` = `chapter_boss`) · 2장부터 `chapter_open_max` 장까지 [2026-10-22 원정 건물 삭제 · R319 · construction_draft §1-3].
     *   앞 장에 보스 칸이 없으면 만들 때 던진다 — 그 장이 조용히 안 열린다
     */
    const CHAPTER_GATE = (() => {
        const out = {};
        for (let ch = 2; ch <= B.chapter_open_max; ch++) {
            const id = (deps.stageOrder ?? []).find(s => deps.stages[s].chapter === ch - 1 && deps.stages[s].boss_grade === 'chapter_boss');
            if (id == null) throw new Error(`chapter: ${ch - 1}장에 보스 칸(chapter_boss)이 없다 — ${ch}장이 안 열린다 (stage.csv · INTERFACE §2-7)`);
            out[ch] = id;
        }
        return out;
    })();
    /** 열린 장 수 — 1장 + **첫 단에서** 깬 장 보스(앞에서부터 이어진 것만 센다 · 건설 문턱 `stage:` 와 같은 기록) · `limitsOf` 가 `chapter_open_max` 로 자른다 */
    const chaptersOpened = state => {
        const cleared = state?.progress?.cleared ?? [];
        let n = 1;
        while (CHAPTER_GATE[n + 1] != null && cleared.includes(CHAPTER_GATE[n + 1])) n++;
        return n;
    };
    /**
     * 상한 — **이 세이브가 쓸 수 있는 칸 · 인원 · 단계의 수를 여기 한 곳이 답한다** [신설 2026-09-22 · INTERFACE §2-7 · construction_draft §9].
     *   bag 가방 · stash 창고 · roster 로스터 · party 파티 인원 · presets 편성 수 · **expeditions 동시 원정 부대 수**(v38 · 편성 수를 넘지 않는다) · potionSlots 물약 칸 · upgrade 강화 단계 ·
     *   tavernCandidates 고용 후보 · ~~searchSlots 동시 수색~~(2026-10-19 수색 삭제) · shopPerSlot · shopWeapon 상단 장비 목록(부위마다 · 무기) · commissionSlots 동시 의뢰(R153) · labHeroes 연구소 인원(R615)
     *   tacticSlots 열린 전술 칸 수 — 기본값이 0 이다(건물만 연다 · ~~makeLevels~~ 2026-11-24 · R574 · ~~potionTier 물약 단계~~ 2026-11-29 · R612 걷음 — 물약을 안 만든다) ·
     *   **chapters 들어갈 수 있는 장** — 1장 + 첫 단에서 깬 장 보스(`chaptersOpened` · 건물이 안 연다 · 2026-10-22 원정 건물 삭제 · R319)
     * **값 = balance.csv 기본값 + 지어진 건물 랭크의 더하기** [2단계 2026-09-22 · R137 · construction_draft §11-2] — 기본값은 **건설 전** 값이고
     *   더하기는 `building_effect.csv` 가 든다(이름이 같은 키에 붙는다 · 단계 셋은 `ADD_KEY`). 판정 · 불러오기 · 전투 입력 · 강화 비용 · 화면이 모두 이것을 읽는다.
     * `state` 가 null 이면(새 게임을 만드는 도중) **시작 랭크**(`building.csv:start_rank`)의 상한이다 · 관리자 모드면 모든 건물의 최대 랭크다(`openRanks`)
     */
    function limitsOf(state) {
        // 진행이 여는 칸 — 편성 +1 문턱을 채웠나 (2026-11-24 · R571 · 건물 더하기와 따로 · 새 게임을 만드는 도중이면 깬 칸이 없다)
        const pc = progressCtx(state), met = req => CN.check(req, pc, state?.buildings ?? {}).every(c => c.ok);
        const out = {
            bag: B.inventory_cap, stash: B.stash_cap, roster: B.roster_cap + rosterSlotCount(state?.rosterSlots), party: B.party_size_max,
            presets: B.party_preset_count + PRESET_UNLOCKS.filter(met).length, expeditions: B.concurrent_expedition_parties,
            potionSlots: B.potion_slot_max, upgrade: B.equip_upgrade_max,
            tavernCandidates: B.tavern_candidates,
            shopPerSlot: B.shop_equip_per_slot, shopWeapon: B.shop_equip_weapon,
            tacticSlots: 0,   // ~~makeLevels 제작 레벨~~ — 2026-11-24 · R574 · ~~potionTier~~ — 2026-11-29 · R612 걷음
            gambleStakes: B.gamble_stake_steps,   // 도박장 판돈 단계 — 건물이 안 늘린다 · 도박장이 열리면 다 열린다 (2026-09-27 사용자 지시 · 옛 선술집 r5 · r7 더하기)
            chapters: chaptersOpened(state),   // 들어갈 수 있는 장 — 앞 장 보스를 깨면 저절로 열린다 · 건물이 안 연다 (2026-10-22 원정 건물 삭제 · R319)
            commissionSlots: B.commission_slots,   // 동시에 받아 둘 수 있는 의뢰 — 더하기 대상이지만 지금 표엔 늘리는 랭크가 없다 (R153 · R162)
            resourceTiers: 0,   // ~~열린 자원 단계 수~~ → **연구소 랭크**(랭크마다 +1 이라 랭크와 같다 · 지점이 열리는 문 · 단계는 「종류」 지점이 연다 — 2026-10-21 · R298) · 이름은 옛 뜻 그대로 산다
            labHeroes: B.lab_hero_base,   // 연구소에 들어갈 수 있는 영웅 수 — 연구소 랭크마다 +1(r1 6 → r7 12 · 2026-11-30 · R615 · PLAN_lab_seats D3)
            codexLevel: 0,   // 도감이 오를 수 있는 레벨 — 표는 **연 구간 수**를 센다(도서관 r1 의 `codex` 가 1 을 심고 뒤 랭크의 `codex_level` 이 더한다) · 아래에서 그 구간의 끝 레벨로 바꾼다 (2026-10-24 · R339 · 2026-11-18 R539 · `codexCapOf`)
        };
        for (const [target, n] of Object.entries(CN.opened(openRanks(state)).adds)) {
            const key = ADD_KEY[target] ?? target;
            if (key in out) out[key] += n;      // 준비 중인 더하기(일꾼 칸 등)는 붙을 상한이 아직 없다
        }
        // 강화 상한 — 「강화」 지점은 기본값 위로 (2026-11-24 · R566 — 옛 대장간 r2 · r4 · r5 · r6 더하기 · ~~「물약」 지점 → 물약 단계~~ 2026-11-29 · R612 걷음) ·
        //   **지점 레벨이 늘 0 이라 지금은 기본값(`equip_upgrade_max`)** — 2026-11-30 · R618 D14 · 칸 레벨이 정해지면 `labLv` 가 그것을 읽는다
        if (state) out.upgrade += labLv(state, FORGE_KEY, 'upgrade');
        // 관리자 모드 — 표가 아직 여는 랭크를 두지 않은 단계까지 연다 [2026-09-28 사용자 지시 「Admin 누르면 다 되도록」 · 개발 장치]
        //   ~~강화 상한도 「강화」 지점 끝까지(R566)~~ — 2026-11-30 · R618 D14 걷음(강화 상한 = 기본값 · 관리자 모드도 같다)
        if (openAll()) {
            out.chapters = Math.max(out.chapters, B.chapter_open_max);
            out.roster = Math.max(out.roster, maxRoster);
            out.presets = Math.max(out.presets, B.party_preset_count + PRESET_UNLOCKS.length);   // 편성은 진행이 연다 — 관리자 모드는 다 연다 (R571)
        }
        // 장은 이번 버전이 여는 마지막 장까지 — 관리자 모드여도 그 뒤는 안 열린다 [2026-10-09 사용자 지시 · ADR-0552 · R227]
        out.chapters = Math.min(out.chapters, B.chapter_open_max);
        // 부대는 편성 하나에 하나다 — 편성보다 많은 부대를 낼 수 없다 [2026-09-23 · 다부대]
        out.expeditions = Math.min(out.expeditions, out.presets);
        // 도감 — 연 구간 수 → 오를 수 있는 레벨(n 번째 구간의 끝 레벨) [2026-11-18 · R539 · monster_design §8]
        out.codexLevel = codexCapOf(out.codexLevel);
        return out;
    }
    /** 더하기 대상 이름 → 상한 키 — 표의 단계 셋만 이름이 다르다(나머지는 같은 이름에 붙는다) */
    const ADD_KEY = { tactic_slots: 'tacticSlots', commission_slots: 'commissionSlots', resource_tier: 'resourceTiers', codex_level: 'codexLevel', lab_heroes: 'labHeroes' };   // ~~explore_slots~~ — 2026-11-26 R590 걷음(탐험은 편성마다 한 판 · D14)

    /** 고블린 다섯 종 — 직업마다 하나 · 행 순서가 굴림 인덱스다 [2026-10-27 사용자 · hero_design §1 「성장 영웅」 · INTERFACE §5-2]. 초상 = `hero/<face>.webp` */
    const GOBLIN_KINDS = [
        { cls: 'warrior', face: 'goblin_butler', name: { ko: '고블린 일꾼', en: 'Goblin Worker', zh: '哥布林苦工' } },
        { cls: 'knight', face: 'goblin_porter', name: { ko: '고블린 짐꾼', en: 'Goblin Porter', zh: '哥布林挑夫' } },
        { cls: 'archer', face: 'goblin_beater', name: { ko: '고블린 몰이꾼', en: 'Goblin Beater', zh: '哥布林驱兽人' } },
        { cls: 'mage', face: 'goblin_steward', name: { ko: '고블린 집사', en: 'Goblin Steward', zh: '哥布林管家' } },
        { cls: 'priest', face: 'goblin_bellringer', name: { ko: '고블린 종지기', en: 'Goblin Bellringer', zh: '哥布林敲钟人' } },
    ];
    /** 고블린 한 마리 — `rollGoblin` 4회(종류 → 죄종 → 특성 → 고유)를 태워 영웅 모양으로 · 등급 「성장」 · 능력치 일곱 칸 [balance.csv:growth_attr_start] · 레벨 1 · 빈손.
     *  새 게임(`newGame`)과 수색(`visitRoll`)이 같이 쓴다 — `growthSeed` 는 `addHero` 가 박는다 (2026-10-27 · 키 2026-11-17 R523 · 수색 R525) */
    function goblinHero(rng) {
        const g0 = B.growth_attr_start;
        if (!(Number.isInteger(g0) && g0 > 0)) throw new Error(`state: balance.csv 의 growth_attr_start 가 없거나 양의 정수가 아니다 (${g0})`);
        const gob = H.rollGoblin(rng, GOBLIN_KINDS);
        return {
            name: { ...gob.kind.name },
            tier: 'growth', sin: gob.sin, cls: gob.kind.cls,
            trait: gob.trait, face: gob.kind.face,
            level: 1, xp: 0, mastery: {}, masteryPoints: B.mastery_point_start, innate: gob.innate,   // 레벨 1 에도 한 점(R435 — `rollHero` 와 같다)
            stats: { str: g0, agi: g0, int: g0, vit: g0, luck: g0, ldr: g0, cha: g0 },
            equipped: {},
        };
    }

    /* ── 시계 이상 기록 [신설 2026-12-04 · R644 · INTERFACE §4 `clockLog` · §2-7 `clockNote`] ──
       앱 시계(`ui/clock.js`)가 센 PC 시계 되감기 · 어긋남을 세이브에 모은다 — 게임 규칙은 읽지 않는다(분석 재료 · 퍼널 [세이브] 받기로 본다) */
    const CLOCK_LOG_KEYS = ['back', 'backMs', 'skip', 'skipMs'];
    /** 네 칸 · 0 이상 정수만 — 없거나 틀린 칸은 0 · 모르는 칸은 버린다 */
    function clockLogOf(v) {
        const out = {};
        for (const k of CLOCK_LOG_KEYS) { const n = v && typeof v === 'object' ? v[k] : 0; out[k] = Number.isInteger(n) && n >= 0 ? n : 0; }
        return out;
    }
    /** 더한다 — in-place · rng 0 · `d` 의 네 칸 중 0 보다 큰 유한수만(정수로 내려) · 반환 = 더한 뒤의 기록(사본) */
    function clockNote(state, d) {
        const log = (state.clockLog = clockLogOf(state.clockLog));
        for (const k of CLOCK_LOG_KEYS) { const n = d?.[k]; if (Number.isFinite(n) && n > 0) log[k] += Math.floor(n); }
        return { ...log };
    }

    function newGame(seed, candidates, now) {
        const state = {
            version: SAVE_VERSION, seed: seed >>> 0, createdAt: now, savedAt: now,
            clockLog: clockLogOf(null),   // 시계 이상 기록 — 앱 시계가 세어 `clockNote` 로 더한다 · 게임은 안 읽는다 (2026-12-04 · R644)
            expMs: 0,        // 누적 원정 플레이 시간 — 원정의 재생 시각이 나아간 만큼 화면이 더한다(`addExpTime` · ADR-0514)
            resources: { gold: B.start_gold, stigma: B.start_stigma },
            materials: B.start_dust > 0 ? { [DUST_ID]: B.start_dust } : {},   // 재료 사다리 — 연구소 · 분해 · 도박장 · 합성이 채운다 · 가루도 여기(v43 · R373)
            advancing: [],   // 전직하는 중 [{uid, branch, since, until}] (2026-09-28 · R16)
            resourceProduction: [],   // 재료별 생산 시계 [{post, at, carry}] — carry는 다음 1개의 소수 진행도
            labNodes: {},    // 연구소 지점 레벨 {'줄:지점': lv} — 보관만(R618 D15 · 새로 쓰는 코드 없음 · 옛 세이브의 값만 남는다) (2026-10-21 · R298 · ~~labLevels~~ R288)
            labReg: {},      // 연구소 칸 등록 {uid: 칸} — 한 영웅은 한 칸 · 한 칸에 한 영웅 (2026-10-21 · v57 칸 2026-11-30 · R615)
            labSeatMs: {},   // 연구소 칸에 앉아 있던 누적 시간 {칸: ms} — 칸 레벨 · 레벨은 칸에 남는다 (v59 · 2026-12-02 · R626)
            labSeatAt: null, // 칸 시간을 마지막으로 센 시각 — 첫 연구소 정산이 세운다 (v59 · R626)
            mainMission: { met: [], got: [], ev: [] },   // 메인미션 — 채운 줄 · 받은 줄 · 사건 (2026-11-17 · R524 · main_mission_design.md)
            labSince: {},    // 등록한 시각 {uid: ms} — 수색 · 대장간 줄 시계의 시작 (R298 · R612)
            labClock: { gamble: null, train: null, lib: null, study: {} },   // 연구소 생산 시계 — 줄이 열린 첫 정산에서 선다 · study = 서재 칸마다 (R626)
            labForge: newForge(),   // 연구소 대장간 줄 — 등록 영웅마다 담금질 시계 (v51 · R574 · R612)
            potions: startStock(),     // 물약 재고 — 새 게임은 `potion.csv:start_owned` 개수를 갖고 시작한다 (R103 · 개수 R124)
            books: {},       // 스킬북 재고 {skillId: n} — 처치 · 탐험 동굴 · 연구소 도서관 줄 · 상단 · 영웅별 첫 책 보상 (~~스킬 도안~~ 2026-11-15 · R504)
            skillShards: 0,  // 스킬 조각 — 책 분해가 주고 스킬 북 제작이 쓴다 (2026-11-18 · R540)
            heroes: [], items: {}, bags: newBags(), stash: [],   // 인벤토리는 부대마다 (v40 · ADR-0521)
            mail: [],        // 우편함 [{id, kind, no, stageId, difficulty}] — 인벤토리에 새 칸이 없어 못 들어간 첫 클리어 상자 (2026-10-23 · R328 · 2026-10-24 · R333 · INTERFACE §4)
            // ~~peakTotal~~ 은 2026-11-24 합산 레벨 문턱과 함께 걷었다(R571) · ~~levelUp~~ 은 2026-09-29 위험도 폐지로 삭제 ·
            //   cleared = **첫 단(노말)의** 깬 칸 · clearedIn = 나머지 단의 깬 칸 {단: [stageId]} (2026-10-10 · R236)
            progress: { cleared: [], clearedIn: {} },
            difficulty: BASE_DIFF,   // 고른 난이도 단 — 원정 탭이 고른다(`selectDifficulty`) · 부대는 나간 단을 제 자리에 든다 (2026-10-10 · R236)
            codexExp: {},   // 몬스터별 누적 도감 경험치 (2026-10-10 · R239)
            codexSeen: [],   // 본 몬스터 — 도감 카드를 연다 (2026-12-02 · R633)
            bossDown: {},   // 죽어 있는 챕터보스 {"단|칸": 죽은 실제 시각} — 런이 끝난 순간 `noteRunEnd` 가 적는다 (2026-10-10 · R240)
            counters: { hero: 0, item: 0, battle: 0, tavern: 0, upgrade: 0, visit: 0, make: 0, gamble: 0, commission: 0, explore: 0, join: 0, shop: 0, lab: 0, mail: 0, box: 0, temper: 0, tacticEquip: 0, tacticEnchant: 0, tacticDrop: 0, tacticSynth: 0, exploreTicket: 0, labTemper: 0 },
            stageDecks: {},   // 칸 × 난이도 × 라운드의 판 장부 — 이겨야 소진한다(v44).
            runs: newRuns(), reports: [], notice: null,   // 부대마다 한 자리 — 안 나간 편성은 null (v38 · 다부대)
            tavern: { rerolledAt: null, hired: [] },
            rosterSlots: 0,
            shop: null,      // 상단 목록 `{level, rerolledAt, sold, books}` — 교체도 구매도 한 적 없으면 null(레벨 1 · 교체 가능) (INTERFACE §4)
            // 탐험 판 (v54 · R590 · INTERFACE §4) — 표 재고 {'장|단|등급': n} · 편성마다 도는 판 · 편성마다 마지막 결과 · 지점마다 완수 수 · 첫 표를 준 지점 (~~explores~~ 옛 시간제)
            exploreTickets: {}, exploreRuns: newRuns(), exploreResults: newRuns(), exploreDone: { cave: 0, ruins: 0, caravan: 0 }, exploreOpened: [],
            joins: [],       // 수색 칸 [{no, hero, arrivedAt, src}] — 도착 순 · 돌려보낼 때까지 남는다 (2026-10-09 · 2026-10-19 · INTERFACE §4)
            visitHeroes: {}, // 수색 시계 {uid: {nextAt, held, rest?, hero?, from, trip}} — `rest` = 그 줄이 꽉 차 선술집에서 쉰다(2026-11-17 R532)
            visitFilter: 'normal',   // 거르기 — 수색이 데려올 최저 등급(normal = 거르지 않음 · 「대기소」 레벨 visit_filter_lv 가 연다 · 2026-11-17 R534) — 수색 줄에 등록한 영웅마다 하나 · `from` · `trip` = 이번 수색을 나선 시각 · 몇 번째 수색인가(이야기만 쓴다 · 2026-11-16 R508) · 아무도 없으면 안 돈다 (2026-11-14 · R492 · ~~기본 시계 `visit`~~ 2026-11-15 삭제)
            arena: freshArena(),       // 결투장 ELO {rating, peak, win, draw, loss} — `arenaRecord` 만 바꾼다 (2026-10-18 · arena_design §8 · INTERFACE §4)
            tagLeague: freshArena(),
            tagDefense: null,          // 콜로세움에 등록한 세 편성의 방어 순서
            colosseum: { cleared: 0 }, // 특수전장 시련의 탑 최고 클리어 층
            arenaDefense: null,       // 콜로세움 방어 편성 번호 · null = 등록 안 함 — `setArenaDefense` 만 바꾼다 (2026-11-11 · arena_design §9)
            // 의뢰 게시판 — 빈 채로 시작한다. 선술집을 짓고 화면이 그릴 때 `commissionFill` 이 채운다 (R153)
            commissions: { cards: [], fame: 0, sins: {} },
            // 편성 — **편성 1 에 시작 영웅 셋**(아래에서 채운다 · ADR-0227) · 편성 2 부터는 빈 파티다.
            //   물약 칸도 **편성 1 에만** 시작 물약이 한 칸씩 든다 (v32 · R122 · R124)
            presets: newPresets(), preset: 1,     // 작전 카드 칸 셋도 편성마다 든다(`presets[*].tactics` · v34 · R129 · 칸 셋 v52 · R586)
            // 작전 카드 — 가방(계정 하나 · 편성끼리 같이 쓴다) · 사용한 카드 보관(v53 · R589) · 조각 · 첫 카드를 준 칸 번호 (v52 · R586 · v55 · tactic_card_design §3)
            tacticBag: {}, tacticUsed: [], tacticStarter: [],
            // 자동 분해 — 부대마다 격자 하나 · 새 게임은 전부 보존(= 아무것도 안 녹음 · 옛 「꺼짐」과 같은 뜻) · 프리셋 칸은 비었다 (item_design §6-5 · v41 · R316)
            salvageRules: newSalvageRules(), salvageSlots: newSalvageSlots(), salvageLogs: newSalvageLogs(),
            // 건설 — **시작 랭크**(`building.csv:start_rank` · 처음부터 지어진 건물) (v37 · R137 · construction_draft §4 · ~~연구~~ R195)
            buildings: CN.startRanks(),
        };
        const rng = makeRng(seedOf(state, 0, 0));
        // 영웅마다 무기 → 갑옷 — 한 스트림을 로스터 순서로 이어 쓴다(INTERFACE §5-2)
        for (const c of candidates) equipStarter(state, addHero(state, clone(c)), rng);
        // 모든 새 게임에 고블린 한 마리 — **다섯 종 중 하나** · 등급 「성장」 · 능력치 일곱 칸 [balance.csv:growth_attr_start] [2026-10-27 사용자 · hero_design §1 · 키 2026-11-17].
        //   시작 파티 뒤에 넣어 첫 편성은 그대로다 · 굴림은 시작 장비 스트림을 이어 쓴다(종류 → 죄종 → 특성 → 고유 4회 · INTERFACE §5-2)
        //   레벨마다 한 칸이 자란다 — 씨앗(`growthSeed`)은 `addHero` 가 박는다(rng 0 · 굴림은 `hero.grantXp` · 2026-10-29 · R365)
        addHero(state, goblinHero(rng));
        // **편성 1 = 로스터 순서** [2026-09-21 사용자 지시 · ADR-0227 · ~~빈 파티~~ 2026-09-09 폐기] — 첫 원정을 떠날 편성이
        //   처음부터 서 있다. 리더 규칙은 그대로다(`party[0]` = 먼저 넣은 영웅 = 로스터 첫 영웅).
        //   **진형은 직업이 정한다** [2026-10-21 사용자 지시 「전사 · 기사는 앞열 · 나머지는 후열」] — `class.csv:start_row` 로
        //   전열 / 후열을 가르고 정원이 그 두 수와 꼭 맞는 템플릿을 고른다(랭크 안은 파티 순서). 맞는 것이 없으면 기본 템플릿을
        //   `normalizeFormation` 이 앞 랭크부터 채운다 — **rng 0 회** (INTERFACE §2-7)
        const first = state.presets[0];
        const starters = state.heroes.slice(0, limitsOf(state).party);
        first.party = starters.map(h => h.uid);
        const rows = [0, 1].map(r => starters.filter(h => H.startRankOf(h.cls) === r).map(h => h.uid));
        const tpl = FT_ORDER.find(id => { const [front, back] = formCaps(id); return front === rows[0].length && back === rows[1].length; });
        if (tpl) first.formation = { tpl, ranks: rows };
        normalizeFormation(first);
        // 시작 카드 — 위 첫 진형(전열 1 · 2)에 맞는 진형 카드 일반 한 장을 가방에(장착은 안 한다 · 2026-11-30) · 칸 2 · 3 첫 카드는 지휘 천막이 안 지어져 아직 없다 (R586 · rng 0)
        grantStarters(state);
        return state;
    }

    const serialize = (state, now) => ({ ...clone(state), version: SAVE_VERSION, savedAt: now });

    /**
     * 누적 원정 플레이 시간에 더한다 [2026-10-05 · ADR-0514 · INTERFACE §2-7] — in-place · 새 누적 값을 돌려준다.
     * **0 이하 · 유한수가 아닌 값은 무시**한다(시계가 뒤로 가도 줄지 않는다). 무엇을 더할지(재생 시각이 나아간 만큼 · 가장 많이 간 부대)는 부르는 쪽이 정한다
     */
    function addExpTime(state, ms) {
        if (Number.isFinite(ms) && ms > 0) state.expMs = (state.expMs ?? 0) + ms;
        return state.expMs ?? 0;
    }

    /**
     * 이 세이브를 열 수 있는가 — **판정의 권한은 `deserialize` 하나다.**
     * 받아들이는 버전 목록을 두 곳에 두면 이관을 늘릴 때마다 화면이 멀쩡한 세이브를 거부한다
     *   (시작 화면이 `version !== SAVE_VERSION` 으로 직접 판정하다 v2 부터 그 증상이 있었다).
     */
    function canLoad(obj) {
        try { deserialize(obj); return true; } catch { return false; }
    }

    /**
     * v38 → v39 [2026-09-29 · 스테이지 칸 구조 · PLAN_stage_segments D12 · INTERFACE §4] — 스테이지 번호가 **장소 × 10 + 칸**이 됐다.
     *   옛 번호는 장소 번호다(`chapter × 100 + stage_num` — 옛 형식 그대로 읽는다). 판단 셋:
     *   ① 깬 기록 → **그 장소의 칸 전부** (옛 스테이지를 깼으면 그 안의 칸을 다 지난 것이다)
     *   ② 부대 · 알림 · 리포트가 가리키던 스테이지 → **그 장소의 마지막 칸**(옛 스테이지와 같은 9라운드 · 같은 보스)
     *   ③ 부대의 `auto`(이어 가는 중)는 false — 불러온 세이브의 원정은 어차피 끊긴 것이다(`closeRun`)
     *   ~~올린 양 → 칸 전부~~ — 위험도가 폐지돼(2026-09-29 · PLAN_expedition_window D2) `progress.levelUp` 은 옮기지 않고 로드가 지운다(`deserialize`)
     *   표에 없는 옛 번호는 깬 기록에서 빠지고 부대 자리는 빈다 · rng 0
     */
    function upgradeV38(s) {
        const cellsOf = old => deps.stageOrder.filter(id => {
            const st = deps.stages[id];
            return st.chapter === Math.floor(old / 100) && st.stage_num === old % 100;
        });
        const lastOf = old => cellsOf(old).at(-1) ?? null;
        s.progress.cleared = [...new Set((s.progress.cleared ?? []).flatMap(cellsOf))];
        s.runs = (s.runs ?? []).map(r => {
            if (!r || typeof r !== 'object') return null;
            const id = lastOf(r.stageId);
            return id == null ? null : { ...r, stageId: id, auto: false };
        });
        for (const r of s.reports ?? []) r.stageId = lastOf(r.stageId) ?? r.stageId;
        if (s.notice?.runs) {
            for (const r of s.notice.runs) r.stageId = lastOf(r.stageId) ?? r.stageId;
            s.notice.stageId = lastOf(s.notice.stageId) ?? s.notice.stageId;
        }
        s.version = 39;
        return s;
    }

    /**
     * v39 → v40 [2026-10-06 · 부대마다 인벤토리 · SCREEN_DESIGN ADR-0521 · INTERFACE §4] — 판단 하나:
     *   옛 인벤토리(`bag`)는 **편성 1 의 인벤토리**가 된다. 나머지 부대의 빈 인벤토리는 `deserialize` 가 편성 수에 맞춰 붙인다(`fitBags`) · rng 0
     */
    function upgradeV39(s) {
        s.bags = [Array.isArray(s.bag) ? s.bag : []];
        delete s.bag;
        s.version = 40;
        return s;
    }

    /**
     * v40 → v41 [2026-10-22 · 자동 분해가 부대마다 격자 · R316 · INTERFACE §4] — 옛 계정 규칙 하나를 **편성마다 같은 뜻으로** 옮긴다:
     *   등급 선 → 그 줄들의 칸 「분해」 · 레벨 선(절대값 n) → `lvGap = n − 그 편성의 가장 낮은 레벨`(0 에서 자르고 −만렙 아래는 −만렙 · 빈 편성은 안 봄).
     *   유니크 · 크래프트는 새 규칙에서 언제나 보존이라 옛 레벨 선이 녹이던 고장이 옮기며 고쳐진다 · 프리셋 칸 · 기록은 빈 채로 연다(`deserialize` 가 맞춘다) · rng 0
     */
    function upgradeV40(s) {
        const old = s.autoSalvage ?? {};
        const rows = { normal: ['normal'], magic: ['normal', 'magic'] }[old.rarity] ?? [];
        const lv = new Map((s.heroes ?? []).map(h => [h.uid, h.level]));
        s.salvageRules = (Array.isArray(s.presets) ? s.presets : []).map(p => {
            const cells = {};
            for (const part of SALVAGE_PARTS) for (const r of rows) if (cellExists(part, r)) cells[`${part}:${r}`] = 'salvage';
            const lvs = (p?.party ?? []).map(u => lv.get(u)).filter(Number.isInteger);
            return { cells, base: {}, lvGap: old.ilvlBelow > 0 && lvs.length ? clampGap(old.ilvlBelow - Math.min(...lvs)) : null };
        });
        delete s.autoSalvage;
        s.version = 41;
        return s;
    }

    /**
     * v41 → v42 [2026-10-25 · 연구소 재료 한 종류 · 자원 한 줄 · R356 · INTERFACE §4] — 단계 재료와 채광 · 채집 · 벌목 세 줄을 **같은 뜻으로** 옮긴다:
     *   재료 = 그 줄의 단계 재료를 하나로 더한다(`ore_t*` → 철광 · `herb_t*` → 약초 · `timber_t*` → 목재 — 리포트의 처치 재료도) ·
     *   지점 = 「획득량」 → 그 재료 지점 · 「등록 칸」 · 「대박」 = 세 줄 중 가장 높은 레벨 · 「종류」 · 「깊이」는 버린다(지점이 없다) ·
     *   등록 = 세 줄 → 자원(칸을 넘는 몫은 `deserialize` 가 뒤에서부터 푼다) · 세 줄에서 연구 중이던 것 = 낸 비용을 돌려주고 비운다 · 시계 = 재료마다 하나 · rng 0
     */
    function upgradeV41(s) {
        const OLD = { mine: 'ore_t', gather: 'herb_t', log: 'timber_t' };   // 옛 줄 id → 그 줄 단계 재료 id 의 머리
        const newId = id => {
            for (const [post, head] of Object.entries(OLD)) if (typeof id === 'string' && id.startsWith(head)) return MAT_BY_POST[post]?.id ?? id;
            return id;
        };
        const merge = m => {
            const out = {};
            for (const [k, n] of Object.entries(m && typeof m === 'object' ? m : {})) if (Number.isFinite(n)) out[newId(k)] = (out[newId(k)] ?? 0) + n;
            return out;
        };
        s.materials = merge(s.materials);
        for (const r of Array.isArray(s.reports) ? s.reports : []) if (r?.materials) r.materials = merge(r.materials);
        const nodes = {};
        for (const [k, v] of Object.entries(s.labNodes && typeof s.labNodes === 'object' ? s.labNodes : {})) {
            const [line, node] = k.split(':');
            if (!OLD[line]) nodes[k] = v;
            else if (node === 'yield') nodes[`${RES_KEY}:${line}`] = v;
            else if (node === 'seats' || node === 'burst') nodes[`${RES_KEY}:${node}`] = Math.max(nodes[`${RES_KEY}:${node}`] ?? 0, v);
        }
        s.labNodes = nodes;
        const reg = s.labReg && typeof s.labReg === 'object' ? s.labReg : {};
        for (const [uid, line] of Object.entries(reg)) if (OLD[line]) reg[uid] = RES_KEY;
        const R = s.labResearch;
        if (R && OLD[R.line]) {
            if (Number.isFinite(R.paid?.gold)) s.resources.gold = (s.resources.gold ?? 0) + R.paid.gold;
            const m = R.paid?.mat;
            if (m && Number.isFinite(m.n)) s.materials[newId(m.id)] = (s.materials[newId(m.id)] ?? 0) + m.n;
            s.labResearch = null;
        }
        if (Array.isArray(s.resourceProduction)) s.resourceProduction = Object.keys(OLD).flatMap(post => {
            const own = s.resourceProduction.filter(c => c?.post === post);
            const c = own.find(x => x.tier === 1) ?? own[0];
            return c ? [{ post, at: c.at, carry: c.carry }] : [];
        });
        if (s.mgPlay && typeof s.mgPlay === 'object') delete s.mgPlay.tier;
        s.version = 42;
        return s;
    }
    /**
     * v42 → v43 [2026-10-29 · R373 · item_design §5-1 — 가루도 재료 사다리] — `resources.dust` 를 `materials.dust`(최하급 가루)로 **옮긴다**(더한다 · 버리지 않는다).
     *   재료 id 는 그대로다 — 단계가 넷 → 다섯이 되며 이름만 한 칸씩 내려앉는다(id 순서 = 단계 · 합성 사슬의 자리가 같아 값어치도 같다)
     */
    function upgradeV42(s) {
        const d = Number.isFinite(s.resources?.dust) ? s.resources.dust : 0;
        s.materials = s.materials && typeof s.materials === 'object' ? s.materials : {};
        if (d) s.materials[DUST_ID] = (Number.isFinite(s.materials[DUST_ID]) ? s.materials[DUST_ID] : 0) + d;
        if (s.resources) delete s.resources.dust;
        s.version = 43;
        return s;
    }

    /** v43 → v44 — 이전 출발의 보상은 유지한다. 새 판 장부는 다음 출발부터 쓴다. */
    function upgradeV43(s) {
        s.stageDecks = {};
        for (const slot of s.runs ?? []) if (slot?.active) slot.legacyStageSeeds = true;
        s.version = 44;
        return s;
    }

    /** v44 → v45 — 전직 별도 포인트 폐지. 영웅 정규화에서 기존 공용 잔액으로 유지 가능한 전직 단계만 이관한다. */
    function upgradeV44(s) {
        s.version = 45;
        return s;
    }

    /** v45 → v46 — 파티 전술 3번(리더 통솔) · 4번(장비 죄종) 칸 삭제. 뒤 칸이 당겨지므로 굴린 옵션 · 잠금을 새 번호로 옮긴다 · 없어진 칸의 것은 버린다 */
    function upgradeV45(s) {
        const moved = { 1: 1, 2: 2, 5: 3, 6: 4, 7: 5 };
        const shift = t => {
            if (!t || typeof t !== 'object') return;
            const slots = {};
            for (const [no, ref] of Object.entries(t.slots ?? {})) if (moved[no]) slots[moved[no]] = ref;
            t.slots = slots;
            if (Array.isArray(t.locked)) t.locked = t.locked.filter(no => moved[no]).map(no => moved[no]);
        };
        for (const p of s.presets ?? []) shift(p?.tactics);
        for (const x of s.explores ?? []) shift(x?.squad?.tactics);
        s.version = 46;
        return s;
    }

    /**
     * v46 → v47 [2026-11-12 · R435 · skill_design §4 — 포인트 = 레벨] — 레벨 1 에 주는 포인트(`mastery_point_start`)를 **이미 있는 영웅에게 한 번만** 더한다.
     *   명단(`heroes`)과 수색 칸에 박힌 후보(`joins[].hero`)가 대상이다 — 선술집 명단은 저장하지 않아(시드 재현) 새 `rollHero` 가 이미 준다 · rng 0
     */
    function upgradeV46(s) {
        const add = h => { if (h && typeof h === 'object') h.masteryPoints = Math.max(0, Number.isInteger(h.masteryPoints) ? h.masteryPoints : 0) + B.mastery_point_start; };
        for (const h of Array.isArray(s.heroes) ? s.heroes : []) add(h);
        for (const j of Array.isArray(s.joins) ? s.joins : []) add(j?.hero);
        s.version = 47;
        return s;
    }

    /**
     * v47 → v48 [2026-11-13 · R471 · advance_tree_draft §1 · INTERFACE §4] — 전직 스킬을 **전직 포인트**로 배운다(공용 스킬 포인트를 안 쓴다) ·
     *   스킬 줄 · 공통 줄 랭크(`advanceVar` · `advanceCommon`)가 생겼다. 옛 배움에 쓴 1포인트는 돌려준다 — 돌려주는 일은 영웅 정리(`deserialize`)가 한다
     *   (v44 이하는 그때 별도 포인트였으니 돌려줄 것이 없다 · 크기 = 옛 `advanceUp` 그대로 → 세기가 같다) · 여기는 버전만 올린다 · rng 0
     */
    function upgradeV47(s) {
        s.version = 48;
        return s;
    }

    /**
     * v48 → v49 [2026-11-16 · R516 · INTERFACE §4] — 로스터 칸은 연구소 수색 줄 「로스터」 지점이 연다 · 선술집은 r4 에서 끝난다(r3 수색 줄 · r4 도박장).
     *   옛 선술집 표 = r2 고용 · 수색 줄 · r3 도박장 · r4 ~ r7 로스터 +1 — **그 버전의 사실이라 여기 적는다**(`OLD`).
     *   열려 있던 것을 안 잃게 옛 r2 → 수색 줄을 여는 랭크 · 옛 r3 이상 → 도박장을 여는 랭크(새 표 — `CN.reach`) ·
     *   옛 r4 ~ r7 을 지은 수만큼 「로스터」 지점 레벨(지점 최대에서 자른다 · 이미 더 높으면 그대로) · 영웅은 줄이지 않는다 · rng 0
     */
    function upgradeV48(s) {
        const OLD = { visit: 2, gamble: 3, rosterFrom: 4, rosterThrough: 7 };
        const t = Number.isInteger(s.buildings?.tavern) ? s.buildings.tavern : 0;
        const to = t >= OLD.gamble ? CN.reach('gamble')?.rank : t >= OLD.visit ? CN.reach('lab_visit')?.rank : null;
        if (to != null) s.buildings.tavern = to;
        const add = Math.max(0, Math.min(t, OLD.rosterThrough) - OLD.rosterFrom + 1);
        if (add > 0) {
            if (!s.labNodes || typeof s.labNodes !== 'object') s.labNodes = {};
            const k = labNodeKey(VISIT_KEY, 'roster'), cur = Number.isInteger(s.labNodes[k]) ? s.labNodes[k] : 0;
            s.labNodes[k] = Math.max(cur, add);
        }
        s.version = 49;
        return s;
    }

    /** 완료된 로스터 연구를 보유 칸으로 옮긴다. 진행 중 연구의 환급은 삭제된 지점의 공통 처리가 맡는다. */
    function upgradeV49(s) {
        s.rosterSlots = Math.max(rosterSlotCount(s.rosterSlots), rosterSlotCount(s.labNodes?.['visit:roster']));
        s.version = 50;
        return s;
    }

    /**
     * v50 → v51 [2026-11-24 · R574 · PLAN_lab_forge_make D20 A · INTERFACE §4] — 연구소 대장간 줄이 장비 · 물약을 만든다(`labForge`).
     *   **빈 `labForge`** 로 연다 — 옛 버튼 제작에서 옮길 것이 없다(만든 것은 이미 인벤토리에 있다) · 영웅 없이 돌던 줄은 이 순간 멈춘다(D16 · D20 D — 소급 없음) · rng 0
     */
    function upgradeV50(s) {
        s.labForge = newForge();
        s.version = 51;
        return s;
    }

    /**
     * v51 → v52 [2026-11-25 · R586 · PLAN_tactic_cards_impl §4 · D10 · INTERFACE §4] — 파티 전술이 **작전 카드 칸 셋**이 됐다.
     *   옛 전술(굴려 둔 칸 다섯 · 잠금 · 함께 잡은 몬스터 수 `killsTogether` · 리롤 회차 `counters.tactic` · 탐험 스냅숏의 `squad.tactics`)은 **버린다**(사용자 「ㅇㅇ버려」) ·
     *   칸 셋은 빈 채로 연다 · **첫 카드**(이미 열린 칸만큼 · 실제 지휘 천막 랭크)는 `deserialize` 가 준다(`grantStarters` — 모든 버전이 같은 길) · rng 0
     */
    function upgradeV51(s) {
        for (const p of Array.isArray(s.presets) ? s.presets : []) if (p && typeof p === 'object') p.tactics = emptyTactics();
        for (const x of Array.isArray(s.explores) ? s.explores : []) if (x?.squad && typeof x.squad === 'object') delete x.squad.tactics;
        delete s.killsTogether;
        delete s.bonds;
        if (s.counters && typeof s.counters === 'object') delete s.counters.tactic;
        s.tacticBag = {};
        s.tacticStarter = [];
        s.version = 52;
        return s;
    }

    /**
     * v52 → v53 [2026-11-26 · R589 · tactic_card_design §3-4 · INTERFACE §4] — 칸에서 빠진 카드를 옵션 줄째 보관한다(`tacticUsed`).
     *   **빈 목록**으로 연다 — v52 까지는 빠진 카드가 사라졌으니 옮길 것이 없다 · rng 0
     */
    function upgradeV52(s) {
        s.tacticUsed = [];
        s.version = 53;
        return s;
    }

    /**
     * v53 → v54 [2026-11-26 · R590 · PLAN_explore_rework D18 · INTERFACE §4] — 탐험이 **표를 넣어 여는 끝이 있는 전투 판**이 됐다.
     *   진행 중이던 옛 시간제 탐험(`explores`)은 **걷고** 줄마다 그 지점 · 그 장 노말 일반 표(첫 행) 한 장을 돌려준다(모르는 지점 · 장은 안 돌려준다) ·
     *   새 칸은 빈 채로 연다 — 이미 연 지점의 첫 표는 `deserialize` 가 준다(`grantFirstTickets` — 모든 버전이 같은 길) · rng 0
     */
    function upgradeV53(s) {
        const back = {};
        for (const x of Array.isArray(s.explores) ? s.explores : []) {
            if (!x || !EXPLORE_SPOTS.includes(x.spot)) continue;
            const key = ticketKey(x.chapter, BASE_DIFF, EX_GRADES[0].id);
            const oldKey = `${x.spot}|${key}`;
            if (ticketParse(key)) back[oldKey] = (back[oldKey] ?? 0) + 1;
        }
        delete s.explores;
        s.exploreTickets = back;
        s.exploreRuns = [];
        s.exploreResults = [];
        s.exploreDone = {};
        s.exploreOpened = [];
        if (s.counters && typeof s.counters === 'object') s.counters.exploreTicket = 0;
        s.version = 54;
        return s;
    }

    /** v54 의 작전 카드 갈래 키 → 칸 번호 (지휘 천막 1 · 2 · 3랭크가 열던 순서 그대로 · 결투장 팀 코드 판 3 → 4 와 같은 짝) */
    const V54_SLOT = { attack: '1', defense: '2', utility: '3' };
    /**
     * v54 → v55 [2026-11-27 · PLAN_tactic_tags D8 · INTERFACE §4] — 작전 카드 칸에 **갈래가 없어졌다**(칸 번호 · 태그가 겹침을 막는다).
     *   편성 · 탐험 판 부대의 칸 셋 키 `attack` → `'1'` · `defense` → `'2'` · `utility` → `'3'` · 첫 카드를 준 갈래(`tacticStarter`)도 같은 짝.
     *   옛 칸 셋은 갈래가 서로 달라 첫 태그 표를 안 어긴다 — 태그로 거르지 않는다(규칙은 장착할 때만 막는다) · 모양이 틀린 칸 셋은 그대로 두고 `fitTactics` 가 빈 칸으로 읽는다 · rng 0
     */
    function upgradeV54(s) {
        const re = t => (t && typeof t === 'object' && !Array.isArray(t)
            ? Object.fromEntries(Object.entries(V54_SLOT).map(([from, to]) => [to, t[from] ?? null])) : t);
        for (const p of Array.isArray(s.presets) ? s.presets : []) if (p && typeof p === 'object') p.tactics = re(p.tactics);
        for (const x of Array.isArray(s.exploreRuns) ? s.exploreRuns : []) if (x?.squad && typeof x.squad === 'object') x.squad.tactics = re(x.squad.tactics);
        s.tacticStarter = (Array.isArray(s.tacticStarter) ? s.tacticStarter : []).map(k => V54_SLOT[k]).filter(Boolean);
        s.version = 55;
        return s;
    }

    /** v55 → v56. 지점별 잔액을 합치고, 이미 출발한 판은 원래 목적지를 보존한다. */
    function upgradeV55(s) {
        const oldTickets = s.exploreTickets;
        s.exploreTickets = {};
        function readOldKey(oldKey) {
            if (typeof oldKey !== 'string') return null;
            const [spot, ...parts] = oldKey.split('|');
            const key = parts.join('|');
            return EXPLORE_SPOTS.includes(spot) && ticketParse(key) ? { spot, key } : null;
        }
        for (const [oldKey, n] of Object.entries(oldTickets ?? {})) {
            const t = readOldKey(oldKey);
            if (t) exploreAddTickets(s, t.key, n);
        }
        for (const entries of [s.exploreRuns, s.exploreResults]) {
            for (const entry of Array.isArray(entries) ? entries : []) {
                const t = readOldKey(entry?.key);
                if (t) Object.assign(entry, t);
            }
        }
        for (const report of Array.isArray(s.reports) ? s.reports : []) {
            for (const drop of Array.isArray(report?.tickets) ? report.tickets : []) {
                const t = readOldKey(drop?.key);
                if (t) { drop.key = t.key; delete drop.spot; }
            }
        }
        s.version = 56;
        return s;
    }

    /**
     * v56 → v57 [2026-11-30 · R615 · PLAN_lab_seats D10 · §3 · INTERFACE §4] — 연구소 등록이 줄이 아니라 **칸**이 됐다(`labReg = {uid: 칸 id}`).
     *   줄마다 옛 명단(등록 시각 `labSince` 순 · 같으면 로스터 순)을 칸에 넣는다 — 수색 = 시계에 박힌 자리 번호(`visitHeroes[uid].seat`) n → n 번째 수색 칸(`visit_(n+1)` ·
     *   번호가 없거나 겹치거나 칸 밖이면 남은 수색 칸 앞에서부터) · 자원 → 채광 · 채집 · 벌목 · 도박장 → 도박장 칸 · 훈련 → 훈련 칸 순 ·
     *   도서관 → 첫 한 명 필사 · 나머지 서재 칸 순 · 대장간 → 담금질 칸. **칸이 없는 남는 영웅은 빼고** 그 시계 몫(대장간 시계 · 훈련 carry · 수색 시계 · 등록 시각)을 지운다 ·
     *   그 뒤 앉은 수가 인원 상한(`limitsOf.labHeroes`)을 넘으면 등록 시각이 늦은 쪽부터 뺀다 · 모르는 줄 · 없는 영웅은 버린다 · rng 0
     */
    function upgradeV56(s) {
        const heroes = Array.isArray(s.heroes) ? s.heroes : [];
        const regIn = s.labReg && typeof s.labReg === 'object' ? s.labReg : {};
        const sinceIn = s.labSince && typeof s.labSince === 'object' ? s.labSince : {};
        const vh = s.visitHeroes && typeof s.visitHeroes === 'object' ? s.visitHeroes : {};
        const at = u => (Number.isFinite(sinceIn[u]) ? sinceIn[u] : Infinity);
        const order = heroes.map(h => h.uid);
        const byTime = (a, b) => at(a) - at(b) || order.indexOf(a) - order.indexOf(b);
        const lineOf = line => order.filter(u => regIn[u] === line).sort(byTime);
        const reg = {};
        const put = (u, seat) => { if (u != null && seat) reg[u] = seat; };
        const kindSeats = kind => seatsOfKind(kind).map(x => x.seat);
        // 수색 — 박힌 자리 번호를 먼저 · 나머지는 남은 칸 앞에서부터
        {
            const seats = kindSeats('visit'), left = [];
            for (const u of lineOf(VISIT_KEY)) {
                const n = vh[u]?.seat, seat = Number.isInteger(n) ? seats[n] : null;
                if (seat && !Object.values(reg).includes(seat)) put(u, seat); else left.push(u);
            }
            for (const u of left) put(u, seats.find(x => !Object.values(reg).includes(x)));
        }
        const fill = (uids, seats) => uids.forEach((u, i) => put(u, seats[i]));
        fill(lineOf(RES_KEY), MAT_POSTS.flatMap(kindSeats));
        fill(lineOf(GAMBLE_KEY), kindSeats('gamble'));
        fill(lineOf(TRAIN_KEY), kindSeats('train'));
        fill(lineOf(LIB_KEY), [...kindSeats('copy'), ...kindSeats('study')]);
        fill(lineOf(FORGE_KEY), kindSeats('temper'));
        // 인원 상한 — 등록 시각이 늦은 쪽부터 뺀다
        const cap = limitsOf(s).labHeroes;
        const kept = Object.keys(reg).sort(byTime);
        for (const u of kept.slice(Math.max(0, cap))) delete reg[u];
        // 칸이 없어 빠진 영웅의 몫 — 시계 · carry · 등록 시각
        const gone = Object.keys(regIn).filter(u => !(u in reg));
        s.labReg = reg;
        s.labSince = Object.fromEntries(Object.entries(sinceIn).filter(([u]) => u in reg));
        for (const u of gone) {
            if (s.labForge?.clocks && typeof s.labForge.clocks === 'object') delete s.labForge.clocks[u];
            if (s.labClock?.train?.carry && typeof s.labClock.train.carry === 'object') delete s.labClock.train.carry[u];
            if (s.visitHeroes && typeof s.visitHeroes === 'object') delete s.visitHeroes[u];
        }
        s.version = 57;
        return s;
    }

    /**
     * v57 → v58 [2026-11-30 · R618 · PLAN_lab_seats D16 · INTERFACE §4] — 연구소 연구를 걷었다(`labResearch` 필드 없음).
     *   진행 중이던 연구(끝난 시각이 지났어도 아직 정산이 안 올린 것 포함)는 **낸 비용(`paid` — 골드 · 재료)을 돌려주고** 지운다 · 모양이 틀린 `paid` 는 안 돌려준다 ·
     *   지점 레벨(`labNodes`)은 건드리지 않는다(보관만 — D15) · rng 0
     */
    function upgradeV57(s) {
        const R = s.labResearch, p = R && typeof R === 'object' ? R.paid : null;
        if (p && Number.isFinite(p.gold) && p.gold >= 0 && (p.mat == null || (typeof p.mat.id === 'string' && Number.isInteger(p.mat.n) && p.mat.n >= 0))) {
            s.resources = s.resources && typeof s.resources === 'object' ? s.resources : {};
            s.resources.gold = (s.resources.gold ?? 0) + p.gold;
            if (p.mat) {
                s.materials = s.materials && typeof s.materials === 'object' ? s.materials : {};
                s.materials[p.mat.id] = (s.materials[p.mat.id] ?? 0) + p.mat.n;
            }
        }
        delete s.labResearch;
        s.version = 58;
        return s;
    }

    /**
     * v58 → v59 [2026-12-02 · R626 · PLAN_lab_seat_levels D11 · INTERFACE §4] — 연구소 칸 레벨(앉아 있던 누적 시간 `labSeatMs` · `labSeatAt`).
     *   **모든 칸 시간 0 에서 시작한다**(= Lv1 — 칸은 처음부터 Lv1 · 2026-12-04 · R642) — 옛 연구 지점 레벨(`labNodes`)은 칸 레벨로 옮기지 않는다(보관만 그대로) ·
     *   `labSeatAt = savedAt` — 저장한 뒤 꺼져 있던 시간도 그때 앉아 있던 칸의 시간이다(D3 · 첫 정산이 세는 것은 `lab_seat_offline_cap_hours` 까지 — R644) · rng 0
     */
    function upgradeV58(s) {
        s.labSeatMs = {};
        s.labSeatAt = Number.isFinite(s.savedAt) ? s.savedAt : null;
        s.version = 59;
        return s;
    }

    /** v38 이후를 연다. 옛 버전은 한 단계씩 올린다. */
    function deserialize(obj) {
        if (!obj || typeof obj !== 'object') throw new Error('save: not an object');
        const separateAdvancePoints = obj.version <= 44;
        // v45 ~ v47 — 전직 스킬을 공용 포인트 1로 배웠다 · v48 부터 전직 포인트(무료)라 그 1을 돌려준다 (R471)
        const learnRefund = obj.version >= 45 && obj.version <= 47;
        let src = obj.version === 38 ? upgradeV38(clone(obj)) : obj;
        if (src.version === 39) src = upgradeV39(src === obj ? clone(obj) : src);
        if (src.version === 40) src = upgradeV40(src === obj ? clone(obj) : src);
        if (src.version === 41) src = upgradeV41(src === obj ? clone(obj) : src);
        if (src.version === 42) src = upgradeV42(src === obj ? clone(obj) : src);
        if (src.version === 43) src = upgradeV43(src === obj ? clone(obj) : src);
        if (src.version === 44) src = upgradeV44(src === obj ? clone(obj) : src);
        if (src.version === 45) src = upgradeV45(src === obj ? clone(obj) : src);
        if (src.version === 46) src = upgradeV46(src === obj ? clone(obj) : src);
        if (src.version === 47) src = upgradeV47(src === obj ? clone(obj) : src);
        if (src.version === 48) src = upgradeV48(src === obj ? clone(obj) : src);
        if (src.version === 49) src = upgradeV49(src === obj ? clone(obj) : src);
        if (src.version === 50) src = upgradeV50(src === obj ? clone(obj) : src);
        if (src.version === 51) src = upgradeV51(src === obj ? clone(obj) : src);
        if (src.version === 52) src = upgradeV52(src === obj ? clone(obj) : src);
        if (src.version === 53) src = upgradeV53(src === obj ? clone(obj) : src);
        if (src.version === 54) src = upgradeV54(src === obj ? clone(obj) : src);
        if (src.version === 55) src = upgradeV55(src === obj ? clone(obj) : src);
        if (src.version === 56) src = upgradeV56(src === obj ? clone(obj) : src);
        if (src.version === 57) src = upgradeV57(src === obj ? clone(obj) : src);
        if (src.version === 58) src = upgradeV58(src === obj ? clone(obj) : src);
        if (src.version !== SAVE_VERSION)
            throw new Error(`save: version ${obj.version} (expected ${SAVE_VERSION})`);
        if (DIFFS.some(d => Number.isFinite(d.lastChapter))) {
            // A wider edition's save must survive opening a narrower demo intact.
            const records = { ...src.progress?.clearedIn, [BASE_DIFF]: src.progress?.cleared ?? [] };
            for (const [diff, stages] of Object.entries(records))
                if (Array.isArray(stages) && stages.some(id => !includesChapter(diff, deps.stages[id]?.chapter)))
                    throw new Error('save: progress outside available chapters');
            for (const run of src.runs ?? [])
                if (run?.stageId != null && !includesChapter(run.difficulty ?? BASE_DIFF, deps.stages[run.stageId]?.chapter))
                    throw new Error('save: expedition outside available chapters');
        }
        const s = clone(src);
        s.rosterSlots = rosterSlotCount(s.rosterSlots);
        for (const h of s.heroes) h.equipped = { ...emptyEquip(), ...h.equipped };
        // 고정 지급 캐릭터의 옛 이름을 이미 저장된 세이브에서도 갱신한다.
        for (const h of s.heroes) if (h.face === 'goblin_butler' && h.name?.ko === '집사 고블린')
            h.name = { ...GOBLIN_KINDS.find(k => k.face === 'goblin_butler').name };
        // 표시 이름의 간체 [2026-11-16 · LOCALIZATION_ZH D8 · 버전 무변경 — INTERFACE §4] — zh 가 없는 이름을 지금 표로 채운다(못 찾으면 그대로 · 화면은 영어).
        //   영웅 = 이름 · 특성 풀(고블린은 위 표) · 아이템 = 저장된 죄종 · 단어 · 베이스로 다시 조립해 ko · en 이 같을 때만. rng 0
        for (const h of [...s.heroes, ...(Array.isArray(s.joins) ? s.joins.map(j => j?.hero) : [])]) {
            if (!h || typeof h !== 'object') continue;
            const gob = h.name && !h.name.zh ? GOBLIN_KINDS.find(k => k.face === h.face && k.name.ko === h.name.ko) : null;
            if (gob) h.name = { ...h.name, zh: gob.name.zh };
            H.fillZh(h);
        }
        // 걷은 옵션 줄(반격 · 반사 — 2026-11-25 R585 · 버전 무변경)은 불러올 때마다 지운다 — 이름 · 죄종 · 단어 · 다른 줄은 그대로(`item.stripRetired`)
        for (const it of Object.values(s.items ?? {})) if (it) { I.stripRetired(it); I.fillZh(it); }
        // 성장 영웅의 씨앗 [2026-10-29 · R365 · 버전 무변경] — 없으면 새 게임과 같은 식으로 채운다.
        //   **지난 레벨은 소급하지 않는다**(사용자 결정) — 채운 뒤 오르는 레벨부터 자란다
        for (const h of s.heroes) if (h.tier === 'growth' && !Number.isInteger(h.growthSeed)) h.growthSeed = growthSeedOf(s, h);
        // 만렙 뒤 별 [2026-11-11 · hero_design §5 · 버전 무변경 — INTERFACE §2-4] — 없으면 0 이 정확한 초기 상태다(옛 만렙 영웅의 xp 는 0 이라 0 부터 센다).
        //   정수가 아니거나 범위 밖이면 자르고(넣은 별은 채운 별까지) 만렙 아래 영웅의 키는 지운다 · 별이 다 찼으면 xp 0 · 0 은 키가 없다
        for (const h of s.heroes) {
            const atCap = h.level >= B.hero_level_cap;
            const stars = atCap && Number.isInteger(h.stars) ? Math.max(0, Math.min(B.hero_star_max, h.stars)) : 0;
            const spent = Number.isInteger(h.starSpent) ? Math.max(0, Math.min(stars, h.starSpent)) : 0;
            if (stars) h.stars = stars; else delete h.stars;
            if (spent) h.starSpent = spent; else delete h.starSpent;
            if (atCap && H.starXpNeeded(stars) === null) h.xp = 0;
        }
        // 지운 기본 스킬 → 대체 스킬 [2026-10-16 · R246 · R249 · R250 · 사용자 「대체 스킬로 옮김」 · 버전 무변경 — INTERFACE §4] — 아래 정리(정의 밖 id 지우기)보다 **먼저** 옮긴다
        retireSkills(s);
        // 스킬 시작 순서 칸 [2026-11-16 · R515 · 버전 무변경 — INTERFACE §4 — 11-02 R427 에 지웠다가 되살렸다] — 문자열 id 배열이 아니거나 비면 지운다(판마다 랜덤) ·
        //   목록에 없는 id 는 `activesFor` 가 무시한다 · 명단 · 가입 희망 둘 다
        const okOrder = v => Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'string');
        for (const h of [...s.heroes, ...(Array.isArray(s.joins) ? s.joins.map(j => j?.hero) : [])]) if (h && typeof h === 'object' && 'skillOrder' in h && !okOrder(h.skillOrder)) delete h.skillOrder;
        // 마스터리 — **표에 맞춘다** [2026-09-22 · R138 · 버전 무변경] — 그 영웅의 트리에 없는 노드(표에서 걷힌 칸)와 상한을 넘은 랭크는
        //   포인트로 돌려준다. 롤백이 무료라(skill_design §5) 돌려주는 것이 곧 이관이고, 남겨 두면 못 빼는 포인트가 된다
        for (const h of s.heroes) {
            if (h.mastery) h.mastery = H.migrateMasteryRanks(h);
            const own = new Map(H.masteryNodesFor(h).map(n => [n.id, n]));
            for (const [id, r] of Object.entries(h.mastery ?? {})) {
                const keep = Math.min(r, own.get(id)?.maxRank ?? 0);
                if (keep === r) continue;
                h.masteryPoints = (h.masteryPoints ?? 0) + (r - keep);
                if (keep > 0) h.mastery[id] = keep; else delete h.mastery[id];
            }
            //   줄마다 점수 합 [2026-11-13 · R473 · 버전 무변경] — 합이 [balance.csv:mastery_row_points] 를 넘은 줄은 **그 줄을 통째로** 돌려준다
            //   (어느 칸을 깎을지 고르지 않는다 — 롤백이 무료라 플레이어가 다시 나눈다)
            const byRow = new Map();
            for (const n of own.values()) {
                const r = h.mastery?.[n.id] ?? 0;
                if (!r) continue;
                const key = H.masteryRowKey(n);
                byRow.set(key, [...(byRow.get(key) ?? []), n.id]);
            }
            for (const ids of byRow.values()) {
                const sum = ids.reduce((a, id) => a + h.mastery[id], 0);
                // 셋 중 하나(4단 · 2026-11-14 R437 · 버전 무변경) — 두 칸 이상에 찍힌 4단 줄도 통째로 돌려준다
                const multi = ids.length > 1 && own.get(ids[0])?.tier >= 4;
                if (sum <= B.mastery_row_points && !multi) continue;
                h.masteryPoints = (h.masteryPoints ?? 0) + sum;
                for (const id of ids) delete h.mastery[id];
            }
            //   윗줄을 다 채워야 아랫줄이 열린다 [2026-11-15 · R502 · 버전 무변경] — 열리지 않은 줄에 찍힌 랭크는 **그 줄을 통째로** 돌려준다 ·
            //   단 순서로 본다(윗줄을 돌려주면 그 아랫줄도 닫히므로 이어서 돌아온다)
            for (const n of [...own.values()].sort((a, b) => a.tier - b.tier)) {
                const r = h.mastery?.[n.id] ?? 0;
                if (!r || H.masteryRowOpen(h, n)) continue;
                h.masteryPoints = (h.masteryPoints ?? 0) + r;
                delete h.mastery[n.id];
            }
        }
        // 도감 카드는 걷혔다 [2026-09-21 · 버전 무변경] — 레벨은 이미 있던 `codexKills` 에서 다시 계산되므로 소급할 판단이 없다 · 필드만 지운다 (INTERFACE §4)
        delete s.codexCards;
        // 처치 수 → 도감 경험치 [2026-10-10 · R239 · 버전 무변경] — 난이도 단(R236) 전의 처치는 전부 노말(처치 하나 = 하나)이라 1:1 로 옮긴다 · 둘 다 있으면 `codexExp` (INTERFACE §4)
        s.codexExp = s.codexExp ?? s.codexKills ?? {}; delete s.codexKills;
        // 본 몬스터 [2026-12-02 · R633 · 버전 무변경] — 없으면 [] 이 정확한 초기 상태(잡은 몬스터는 `codexExp` 로 열린다) · 정수가 아니거나 표에 없는 id · 겹친 id 를 지운다
        s.codexSeen = [...new Set((Array.isArray(s.codexSeen) ? s.codexSeen : []).filter(id => Number.isInteger(id) && deps.monsters[id]))];
        // 스킬 도감 경험치는 걷혔다 [2026-10-20 · R293 · 버전 무변경] — 스킬 도감이 레벨 없는 목록이 됐다. **이미 연 도안을 도안으로 보상하지 않는다**
        //   (옛 세이브는 나중에 완전 초기화 — 사용자 2026-10-21) · 필드만 지운다 (INTERFACE §4)
        delete s.skillCodexExp;
        // 죽어 있는 챕터보스 — 없으면 「죽어 있는 보스가 없다」가 새 게임과 같은 초기 상태라 버전을 안 올린다 (INTERFACE §4 · 2026-10-10 · R240).
        //   유한한 시각이 아닌 값은 지운다 — 셀 수 없는 줄이 칸을 막지 않게
        s.bossDown = Object.fromEntries(Object.entries(s.bossDown && typeof s.bossDown === 'object' ? s.bossDown : {}).filter(([, at]) => Number.isFinite(at)));
        s.reports = s.reports ?? []; s.notice = s.notice ?? null;
        s.tavern = s.tavern ?? { rerolledAt: null, hired: [] };
        delete s.tavern.paid;   // 유료 교체 폐지 · 명단과 마지막 교체 시각은 유지 (2026-10-31 · INTERFACE §4)
        s.stash = s.stash ?? [];       // 창고 — v24. 없던 세이브는 빈 채로 열린다
        // 우편함 번호 — 없으면 0 (INTERFACE §4 · 2026-10-23 · R328) · 우편 · 상자 칸은 부대 인벤토리를 맞춘 뒤에 본다(`fitBoxes`)
        s.counters.mail = Number.isInteger(s.counters.mail) && s.counters.mail >= 0 ? s.counters.mail : 0;
        // 스테이지 레벨 올린 양 — **위험도 폐지로 지운다** [2026-09-29 · PLAN_expedition_window D2 · 버전 무변경] — 몬스터 레벨은 칸의 기본 레벨 고정이라 옮길 곳이 없다
        delete s.progress.levelUp;
        // 수색 — **2026-10-19 삭제**(찾아온 영웅이 대체 · 사용자 「세이브 자체를 초기화시키면 됨」) · 버전을 안 올리고 옛 필드를 지운다 —
        //   나가 있던 영웅은 붙잡을 것이 없어 마을에 선다(`heroBusy` 가 더는 수색을 안 본다) · 결과는 옮기지 않는다 (INTERFACE §4)
        delete s.search; delete s.searchKept; delete s.counters.search;
        // 탐험 판(v54 · R590)은 편성 · 건물을 맞춘 뒤에 맞춘다(`fitExplore` — 아래 부대 자리 옆) · 옛 시간제 `explores` 는 `upgradeV53` 이 걷었다
        // 수색 칸 — 없으면 「온 적이 없다」가 새 게임과 같은 초기 상태라 버전을 안 올린다 (INTERFACE §4 · 2026-10-09).
        //   모양이 틀린 줄(영웅 개체 · 번호 · 시각이 없는 줄)은 지운다 — 고용할 수 없는 줄이 칸을 막지 않게 ·
        //   **떠나지 않는다**(2026-10-19) — 옛 `leavesAt` 은 지우고 · 출처가 없는 줄은 마차(그때까지 온 길은 그것 하나였다)
        s.counters.join = s.counters.join ?? 0;
        s.counters.visit = Number.isInteger(s.counters.visit) && s.counters.visit >= 0 ? s.counters.visit : 0;
        s.joins = (Array.isArray(s.joins) ? s.joins : [])
            .filter(j => j && j.hero && typeof j.hero === 'object' && Number.isInteger(j.no) && Number.isFinite(j.arrivedAt))
            .map(({ leavesAt, ...j }) => ({ ...j, src: JOIN_SRC.includes(j.src) ? j.src : 'caravan' }));
        // 수색 시계 = 등록한 영웅마다 하나 (2026-11-14 · R492 · 버전 무변경) — 없으면 {} · 고장 난 시계는 지운다(다음 정산이 등록 시각부터 다시 세운다) ·
        //   `{nextAt, held}` — `held` = 데려온 영웅을 들고 칸을 기다린다(2026-11-15) · 옛 멈춤(`left` 만 — 2026-11-15 전)은 저장 시각부터 남은 시간 뒤에 오게 바꾼다 ·
        //   **옛 기본 시계 `visit`(영웅 없이 돌던 시계)는 지운다**(2026-11-15 사용자 「수색 줄에 아무도 등록되어 있지 않으면 안 돌고」 — 칸에 선 사람은 그대로)
        {
            delete s.visit;
            //   대기는 들고 선 영웅 개체가 있어야 선다(2026-11-16 · R507) — 없으면 대기 아님으로 돌린다(다음 정산이 칸이 찼으면 다시 굴려 든다)
            const heldHero = c => c.held === true && c.hero && typeof c.hero === 'object' && c.hero.name;
            //   이번 수색을 나선 시각 · 몇 번째 수색(`from` · `trip` — 이야기만 쓴다 · 2026-11-16 R508) — 셀 수 없으면 빼 둔다(이야기가 등록 시각부터 센다)
            const trip = c => ({ ...(Number.isFinite(c.from) ? { from: c.from } : {}), ...(Number.isInteger(c.trip) && c.trip >= 0 ? { trip: c.trip } : {}) });
            //   수색 자리(`seat` — 2026-11-16 R519) — 셀 수 없으면 빼 둔다(다음 정산이 비어 있는 가장 위 자리를 준다)
            const seatOf = c => (Number.isInteger(c.seat) && c.seat >= 0 ? { seat: c.seat } : {});
            //   선술집에서 쉰다(`rest` — 2026-11-17 R532) — `true` 이고 대기가 아닐 때만 · 다음 정산이 그 줄에 빈 칸이 있으면 내보낸다
            const clock = c => (!c || typeof c !== 'object' ? null
                : Number.isFinite(c.nextAt) ? (heldHero(c) ? { nextAt: c.nextAt, held: true, ...trip(c), ...seatOf(c), hero: c.hero }
                    : { nextAt: c.nextAt, held: false, ...(c.rest === true ? { rest: true } : {}), ...trip(c), ...seatOf(c) })
                : Number.isFinite(c.left) && Number.isFinite(s.savedAt) ? { nextAt: s.savedAt + Math.max(0, c.left), held: false } : null);
            const vh = s.visitHeroes && typeof s.visitHeroes === 'object' ? s.visitHeroes : {};
            s.visitHeroes = Object.fromEntries(Object.entries(vh).map(([u, c]) => [u, clock(c)]).filter(([, c]) => c));
            //   거르기 최저 등급(2026-11-17 R534) — 없거나 모르는 값이면 거르지 않음
            if (!VISIT_TIERS.includes(s.visitFilter)) s.visitFilter = 'normal';
        }
        // 결투장 ELO · 콜로세움 층 — 없으면 「겨룬 적 · 오른 층이 없다」가 새 게임과 같은 초기 상태라 버전을 안 올린다 (INTERFACE §4 · 2026-10-18).
        //   셀 수 없는 값은 시작값 · 0 으로 · 최고치는 지금 레이팅 이상으로
        {
            const count = n => (Number.isInteger(n) && n >= 0 ? n : 0);
            for (const key of ['arena', 'tagLeague']) {
                const a = s[key] ?? {};
                const rating = Number.isFinite(a.rating) ? a.rating : B.arena_elo_start;
                s[key] = { rating, peak: Math.max(rating, Number.isFinite(a.peak) ? a.peak : rating), win: count(a.win), draw: count(a.draw), loss: count(a.loss) };
            }
            s.tagDefense = validTagOrder(s.tagDefense) ? s.tagDefense.slice() : null;
            s.colosseum = { cleared: Math.min(ENDLESS.length, Math.max(count(s.colosseum?.cleared), count(s.endless?.cleared))) };
            delete s.endless;
        }
        // 제작 재료 · 회차 — 없으면 「가진 재료가 없다 · 만든 적이 없다」가 정확한 초기 상태라 버전을 안 올린다 (INTERFACE §4 · R96)
        s.materials = s.materials ?? {};
        s.counters.make = s.counters.make ?? 0;
        // 연구소 대장간 줄 담금질 회차 — 없으면 「붙인 적이 없다」 (R612 · 버전 무변경 · INTERFACE §4)
        s.counters.labTemper = Number.isSafeInteger(s.counters.labTemper) && s.counters.labTemper >= 0 ? s.counters.labTemper : 0;
        // 도박장 판 수 — 없으면 「돌린 적이 없다」가 새 게임과 같은 초기 상태라 버전을 안 올린다 (INTERFACE §4 · R149).
        //   충전 시계 `gamble` 은 같은 날 나갔다(횟수 제한 없음 · ADR-0334) — 읽는 곳이 없어 필드만 지운다
        delete s.gamble;
        s.counters.gamble = s.counters.gamble ?? 0;
        // 상단 목록 — 없으면 「교체도 구매도 한 적 없다」가 새 게임과 같은 초기 상태라 버전을 안 올린다 (INTERFACE §4 · 2026-09-27).
        //   2026-10-16 모양이 바뀌었다 — 옛 모양(`cycle` · `chapter` · `rerolls` — 방문 회차의 목록)은 옮길 곳이 없어 지운다(레벨 1 목록 · 무료 열림)
        s.counters.shop = s.counters.shop ?? 0;
        s.shop = s.shop && Number.isInteger(s.shop.level) && s.shop.level >= 1 && Array.isArray(s.shop.sold) ? s.shop : null;
        if (s.shop) {
            // 책 구매 자리 — 옛 이름 `blueprints`(스킬 도안 · 같은 스트림 0x540B · 같은 자리라 산 칸이 그대로 매진)를 옮긴다 (2026-11-15 · R504 · 버전 무변경)
            s.shop.books = Array.isArray(s.shop.blueprints) ? s.shop.blueprints : Array.isArray(s.shop.books) ? s.shop.books : [];
            delete s.shop.blueprints;
            s.shop.rerolledAt = Number.isFinite(s.shop.rerolledAt) ? s.shop.rerolledAt : null;
            delete s.shop.paid;   // 유료 교체 폐지 (2026-10-31)
        }
        // 의뢰 — 없으면 「게시판을 굴린 적이 없다」가 새 게임과 같은 초기 상태라 버전을 안 올린다 (INTERFACE §4 · R153).
        //   모르는 어휘의 카드는 지운다 — 표가 바뀌어 셀 수 없는 카드가 자리를 막지 않게(빈 자리는 다음 채우기가 굴린다)
        s.counters.commission = s.counters.commission ?? 0;
        //   누적 수령 수(옛 명성 경험치) — 없거나 0 이상 정수가 아니면 0(새 게임과 같다 · R375) · 레벨은 안 정한다 — 옛 세이브의 명성 레벨은 버리고 의뢰 레벨은 「의뢰」 지점 0 부터 (R592)
        const fame0 = s.commissions?.fame;
        //   죄종 (R457) — `sins` = 죄종별 수령 횟수(없으면 {} · 0 이상 정수가 아닌 값은 지운다 · 옛 수령은 죄종을 몰라 소급 안 한다) ·
        //   `sin` 이 없는 카드 — 안 받은 것은 지운다(빈 자리는 새 규칙으로 굴린다) · 받아 둔 것은 종류 · 어휘로 죄종을 붙여 진행도째 이어 센다
        const sins0 = s.commissions?.sins && typeof s.commissions.sins === 'object' && !Array.isArray(s.commissions.sins) ? s.commissions.sins : {};
        const legacySin = c => (c.kind === 'collect' ? 'greed' : c.axis === 'grade' && c.ref === 'elite' ? 'envy' : c.axis === 'grade' ? 'pride' : 'wrath');
        s.commissions = {
            cards: (Array.isArray(s.commissions?.cards) ? s.commissions.cards : [])
                // 걷은 종류 `craft`(「장비 제작」 — 장비를 만드는 곳이 없다 · 2026-11-29 · R612 D8)는 받아 둔 것도 지운다(셀 수 없는 카드가 자리를 막지 않게)
                .filter(c => c && CM_AXES[c.axis] && c.kind !== 'craft' && (c.sin || (c.have !== undefined && c.have !== null)))
                .map(c => (c.sin ? c : { ...c, sin: legacySin(c) })),
            fame: Number.isInteger(fame0) && fame0 > 0 ? fame0 : 0,
            sins: Object.fromEntries(Object.entries(sins0).filter(([, n]) => Number.isInteger(n) && n >= 0)),
        };
        // 물약 재고 — 개수 표다. 모양이 틀리면 시작 재고로 연다 (INTERFACE §4 · R124)
        if (!s.potions || typeof s.potions !== 'object' || Array.isArray(s.potions)) s.potions = startStock();
        // 건설 — **표에 맞춘다**(없는 건물은 지우고 최대 랭크에서 자르고 시작 랭크보다 낮으면 올린다 · 연구도 없는 항목을 지운다) (v37 · R137).
        //   「무엇이 열렸나」를 저장하지 않으므로 표가 바뀌어도 이관이 필요 없다 — 여기서 랭크만 표의 범위로 들인다.
        //   **편성보다 먼저** 맞춘다 — 편성 수 · 물약 칸 수가 건물 랭크의 더하기를 읽는다(`limitsOf` · 2단계)
        //   옛 훈련장(`training` · 2026-10-09 삭제 · R231) — r3(전직)까지 지었으면 도서관을 **전직을 여는 랭크**(표 — `CN.reach('advance')` · 10-16 부터 r3 · R263)까지 올린다 ·
        //   전직이 닫히지 않게 · 버전 무변경. 표에 없는 건물이라 `fitRanks` 가 지운다 — 훈련장에 쓴 골드는 돌려주지 않는다 (construction_draft §2)
        if (s.buildings && Number.isInteger(s.buildings.training) && s.buildings.training >= 3)
            s.buildings.library = Math.max(Number.isInteger(s.buildings.library) ? s.buildings.library : 0, CN.reach('advance')?.rank ?? 0);
        s.buildings = CN.fitRanks(s.buildings);
        // 건설 연구 — 걷었다(R195). 옛 세이브의 칸은 언제나 {} 라(연구 표가 비어 있었다) 버리는 값이 없다 · 버전 무변경
        delete s.research;
        // 편성 — **편성 수 · 칸 수를 그 세이브의 상한에 맞춘다**(모자라면 빈 편성 · 빈 칸을 붙이고 넘치면 뒤를 자른다) · 고른 번호는 범위로 자른다 (INTERFACE §2-7 · R122)
        s.presets = fitPresets(s, s.presets);
        s.preset = Math.min(limitsOf(s).presets, Math.max(1, Number.isInteger(s.preset) ? s.preset : 1));
        // 콜로세움 방어 편성 — 없으면 「등록 안 함」이 새 게임과 같아 버전을 안 올린다 · 편성 밖의 번호 · 정수가 아니면 null (2026-11-11 · INTERFACE §4)
        s.arenaDefense = Number.isInteger(s.arenaDefense) && s.arenaDefense >= 1 && s.arenaDefense <= limitsOf(s).presets ? s.arenaDefense : null;
        // 한 영웅은 한 편성에만 든다 — 겹치면 **앞 편성이 갖는다** (v38 · 다부대 · `toggleParty` 와 같은 규칙)
        dedupeParties(s);
        // 소유권은 잘라내기 전에 검사하고, 사라지는 편성의 미완료 판은 먼저 돌려준다.
        validateStageDecks(s, (stageId, difficulty) => includesChapter(difficulty, deps.stages[stageId]?.chapter)
            ? BT.stageRounds(deps.stages[stageId]).length : null);
        for (const slot of (s.runs ?? []).slice(limitsOf(s).presets)) releaseStageSeeds(s, slot);
        // 부대 — 편성 수에 맞춘다(넘치면 뒤를 자르고 모자라면 빈 자리를 붙인다). 도는 채로 저장된 부대는 **끊긴 것**이라 `closeRun` 이 걷는다 (v38)
        s.runs = fitRuns(s, s.runs);
        // 부대 인벤토리 — 편성 수에 맞춘다. 남는 인벤토리는 지우지 않고 마지막 것 뒤에 붙인다(아이템은 소유물 · v40 · `fitBags`)
        s.bags = fitBags(s, s.bags);
        // 첫 클리어 상자 · 우편함 — 인벤토리가 편성 수에 맞은 뒤라 줄을 합쳐도 겹침을 다시 본다 (2026-10-24 · R333 · INTERFACE §4)
        fitBoxes(s);
        // 자동 분해 — 편성 수에 맞추고 모르는 칸 · 값을 걸러 낸다(규칙 · 기록 = 부대마다 · 프리셋 칸 = 칸 수에 맞춘다) (v41 · R316 · INTERFACE §4)
        s.salvageRules = fitSalvageRules(s, s.salvageRules);
        s.salvageSlots = fitSalvageSlots(s.salvageSlots);
        s.salvageLogs = fitSalvageLogs(s, s.salvageLogs);
        // 탐험 판 (v54 · R590 · INTERFACE §4) — 편성 수에 맞춘 판 · 결과 자리 · 표 재고 · 완수 수 · 회차를 거르고 · 이미 연 지점의 첫 표(`grantFirstTickets`)를 준다 ·
        //   도는 채로 저장된 판은 그대로 둔다 — 화면이 `closeRun` 직전에 `exploreFinish` 로 끝까지 계산한다(D17)
        fitExplore(s);
        // 작전 카드 (v52 · R586 · INTERFACE §4) — 불러올 때마다(버전 무변경 정리) 가방의 모르는 키 · 1 미만 개수를 지우고 · 회차는 0 이상 정수가 아니면 0(카드 조각 칸은 지운다 · R611) ·
        //   첫 카드를 준 칸은 칸 번호만(칸 순) · 칸 셋의 모르는 카드 · 모르는 줄은 `fitPresets`(위 · `fitTactics`)가 이미 지웠다. 첫 카드는 맨 끝(`grantStarters`)
        s.tacticBag = Object.fromEntries(Object.entries(s.tacticBag && typeof s.tacticBag === 'object' && !Array.isArray(s.tacticBag) ? s.tacticBag : {})
            .filter(([k, n]) => TC.parseKey(k) && Number.isInteger(n) && n >= 1));
        // 사용한 카드 (v53 · R589) — 모르는 카드 · 등급의 항목은 지우고 줄은 칸과 같은 규칙으로 거른다(`fitUsed`) · 보관 칸 수를 넘어도 지우지 않는다
        s.tacticUsed = fitUsed(s.tacticUsed);
        delete s.tacticShards;   // 카드 조각(v52)은 2026-11-29 걷었다 — 분해가 없고 인챈트는 골드만(R611) · 옛 세이브의 조각은 버린다(버전 무변경)
        s.tacticStarter = TC.SLOTS.filter(slot => Array.isArray(s.tacticStarter) && s.tacticStarter.includes(slot));
        for (const k of ['tacticEquip', 'tacticEnchant', 'tacticDrop', 'tacticSynth']) s.counters[k] = Number.isInteger(s.counters[k]) && s.counters[k] > 0 ? s.counters[k] : 0;
        // 합산 레벨 도달 최고치(`progress.peakTotal` · v37)는 2026-11-24 걷었다 — 옛 세이브의 칸은 버린다(옮기지 않는다 · 버전 무변경 · R571)
        delete s.progress.peakTotal;
        // 난이도 바퀴 [2026-10-10 · R236 · 버전 무변경 — INTERFACE §4] — 없으면 「첫 단 · 다른 단은 깬 적 없음」이 새 게임과 같은 초기 상태라 소급할 판단이 없다.
        //   표에 없는 단의 기록은 지운다(첫 단의 기록은 `cleared` 라 여기 안 든다) · 고른 단 · 부대의 단은 표에 없으면 첫 단으로
        const inn = s.progress.clearedIn && typeof s.progress.clearedIn === 'object' && !Array.isArray(s.progress.clearedIn) ? s.progress.clearedIn : {};
        s.progress.clearedIn = Object.fromEntries(DIFF_IDS.slice(1).filter(d => Array.isArray(inn[d])).map(d => [d, [...new Set(inn[d])]]));
        s.difficulty = DIFF_IDS.includes(s.difficulty) ? s.difficulty : BASE_DIFF;
        for (const r of s.runs) if (r) r.difficulty = DIFF_IDS.includes(r.difficulty) ? r.difficulty : BASE_DIFF;
        // 옛 「이 런에서 쓰러져 있는 영웅」(`fallen` — R130)은 지운다 [2026-10-21 · R300 · 버전 무변경 — INTERFACE §4] — 읽던 잠금이 사라져 옮길 판단이 없다
        for (const r of s.runs) if (r) delete r.fallen;
        // 원정 플레이 시간 — 없으면 0 부터 센다. 흘러간 몫은 기록이 없어 소급할 판단이 없다 → 버전을 안 올린다 (INTERFACE §4 · ADR-0514).
        //   옛 누적 플레이 시간(`playMs`)은 뜻이 달라 옮기지 않고 지운다
        s.expMs = Number.isFinite(s.expMs) && s.expMs > 0 ? s.expMs : 0;
        delete s.playMs;
        // 전직 — 없으면 「아무도 안 한다 · 전직 안 함」이 정확한 초기 상태라 버전을 안 올린다 (INTERFACE §4 · 2026-09-28 · R16).
        //   모르는 갈래 · 직업이 안 맞는 갈래는 지운다 · 배운 스킬이 그 갈래의 것이 아니면 빈 칸으로 (표가 바뀌어도 못 여는 세이브가 없게)
        //   전직 트리 [2026-11-13 · R471 · v48] — 스킬 줄(크기 `advanceUp` · 변형 `advanceVar`) · 공통 줄(`advanceCommon`)은 칸마다 · 줄마다 합 ≤ `advance_row_points` 로 자르고
        //   잘린 랭크는 공용 포인트로 돌려준다 · 스킬이 없으면 스킬 줄 · 갈래가 없으면 공통 줄이 통째로 돌아온다 · 배움은 전직 포인트(무료)라 v45 ~ v47 의 배움 1포인트를 돌려준다.
        //   v44 이하(그때 별도 포인트)는 크기만 공용 잔액에서 낼 수 있는 만큼 남긴다(배움은 무료라 안 뗀다)
        for (const h of s.heroes) {
            const learned0 = !!h.advanceSkill;
            const row0 = [advNat(h.advanceUp), advNat(h.advanceVar?.[0]), advNat(h.advanceVar?.[1])];
            const com0 = [0, 1, 2].map(i => advNat(h.advanceCommon?.[i]));
            if (h.advance && advanceById[h.advance]?.cls !== h.cls) h.advance = null;
            if (h.advanceSkill && !(h.advance && advanceSkills(h.advance).includes(h.advanceSkill))) h.advanceSkill = null;
            let free = Math.max(0, Number.isInteger(h.masteryPoints) ? h.masteryPoints : 0);
            if (learnRefund && learned0) free += 1;
            const row = h.advanceSkill ? advFit(row0) : [0, 0, 0];
            const com = h.advance ? advFit(com0) : [0, 0, 0];
            if (separateAdvancePoints) { row[0] = Math.min(row[0], free); free -= row[0]; row[1] = row[2] = 0; com.fill(0); }
            else free += advSum(row0) + advSum(com0) - advSum(row) - advSum(com);
            h.masteryPoints = free;
            advWrite(h, row, com);
        }
        // 스킬북 [2026-09-29 · R179 · 버전 무변경 — INTERFACE §4] — 없으면 「가진 책이 없다 · 안 배웠다」가 정확한 초기 상태다.
        //   책은 쌓인다(권수 그대로 · 2026-09-30) · 정의에 없는 id · 양의 정수가 아닌 값은 지운다 · 배운 스킬이 정의에 없으면 빈 칸으로. **무기의 `skill` 은 지운다**(무기가 스킬을 안 담는다 —
        //   옛 무기 스킬을 배운 스킬로 옮기지 않는다: 소급하면 책의 문턱(레벨 · 도서관)을 우회한다)
        s.books = Object.fromEntries(Object.entries(s.books && typeof s.books === 'object' && !Array.isArray(s.books) ? s.books : {})
            .filter(([id, n]) => bookable(id) && Number.isInteger(n) && n > 0));
        // 스킬 도안 → 책 [2026-11-15 · R504 · 버전 무변경 — INTERFACE §4] — 도안이 없어졌다(얻으면 바로 책). 책과 같은 거름(책이 되는 id · 양의 정수)을 지난
        //   장수만큼 같은 책을 더하고 키를 지운다 · rng 0 · 한 번 옮기면 키가 없어 다시 안 옮긴다
        const legacyPlans = s.blueprints && typeof s.blueprints === 'object' && !Array.isArray(s.blueprints) ? s.blueprints : {};
        for (const [id, n] of Object.entries(legacyPlans)) if (bookable(id) && Number.isInteger(n) && n > 0) s.books[id] = (s.books[id] ?? 0) + n;
        delete s.blueprints;
        for (const h of s.heroes) if (h.bookSkill !== undefined && !(h.bookSkill && SK?.defs?.[h.bookSkill])) delete h.bookSkill;
        // 스킬 조각 [2026-11-18 · R540 · 버전 무변경 — INTERFACE §4] — 음이 아닌 정수가 아니면 0 ·
        //   본 책 목록(`bookSeen`)은 걷혔다(R543 — 제작 목록 = 직업 스킬 전부) · 키를 지운다
        delete s.bookSeen;
        s.skillShards = Number.isInteger(s.skillShards) && s.skillShards > 0 ? s.skillShards : 0;
        // 스킬 레벨 [2026-10-06 · R216 · 버전 무변경 — INTERFACE §4] — 없으면 「업그레이드 0」이 정확한 초기 상태다.
        //   지금 고유 · 배운 스킬이 아닌 키 · 양의 정수가 아닌 값은 지우고 상한(`skillCapMax` = `skillbook_upgrade_max` — 2026-10-20 · R293)을 넘는 값은 상한으로 (0 은 키가 없다) (INTERFACE §4)
        for (const h of s.heroes) {
            if (h.skillLv === undefined) continue;
            const own = new Set([h.innate, h.bookSkill].filter(Boolean));
            const kept = Object.entries(h.skillLv && typeof h.skillLv === 'object' && !Array.isArray(h.skillLv) ? h.skillLv : {})
                .filter(([id, n]) => own.has(id) && Number.isInteger(n) && n > 0)
                .map(([id, n]) => [id, Math.min(n, skillCapMax())]);
            if (kept.length) h.skillLv = Object.fromEntries(kept); else delete h.skillLv;
        }
        for (const it of Object.values(s.items ?? {})) if (it && 'skill' in it) delete it.skill;
        // 캐스팅 속도 [2026-10-03 · R203 · 버전 무변경 — INTERFACE §4] — 마법 무기의 나태 칸은 `cast_speed_pct` 다. 그 전에 굴린 마법 무기의 `aspd_pct` 를
        //   **같은 값으로 이름만** 옮긴다 — 같은 행 자리 · 같은 굴림이라 지금 굴렸어도 같은 값이 났다 · 옮기지 않으면 캐스터에게 아무 일도 안 하는 줄이 남는다
        for (const it of Object.values(s.items ?? {}))
            if (I?.groupOf?.(it)?.damageKind === 'magic') for (const a of it.affixes ?? []) if (a.stat === 'aspd_pct') a.stat = 'cast_speed_pct';
        // 범위 밖 옛 옵션 줄 [2026-12-01 · R624 · 버전 무변경 — INTERFACE §4] — 값을 줄인 줄의 옛 굴림을 끝값으로 옮긴다(`item.clampOutOfRange` · 걷은 줄 지우기 · 이름 옮기기 뒤 · 결투장 검사와 같은 기준)
        for (const it of Object.values(s.items ?? {})) if (it) I.clampOutOfRange(it);
        s.advancing = (Array.isArray(s.advancing) ? s.advancing : []).filter(w => {
            const h = w && s.heroes.find(x => x.uid === w.uid);
            return h && !h.advance && advanceById[w.branch]?.cls === h.cls && Number.isFinite(w.since) && Number.isFinite(w.until);
        }).filter((w, i, a) => a.findIndex(x => x.uid === w.uid) === i);
        // ~~자원 파견 자리 `dispatch`~~ — 2026-10-18 퇴역(연구소에서 영웅 배치 삭제 · R283 · INTERFACE §4). 옛 세이브의 자리는
        //   아래 시계 변환에만 읽고 지운다 — 앉아 있던 영웅은 대기로 돌아온다(자리는 영웅을 붙잡는 활동이었을 뿐 잃는 것이 없다) · 버전 무변경
        const oldSeats = Array.isArray(s.dispatch) ? s.dispatch.filter(d => d && typeof d === 'object') : [];
        delete s.dispatch;
        // 연구소 지점 (2026-10-21 · R298 · 버전 무변경) — **생산 시계보다 먼저** 정리한다.
        //   ~~칸 레벨 `labLevels`~~(2026-10-18 · R288)는 지운다 — 지점으로 옮기지 않는다(사용자 「엎어」 · INTERFACE §4)
        delete s.labLevels;
        // 지점 레벨 — **보관만**(2026-11-30 · R618 D15 — 칸 레벨 이관 재료 · 읽는 코드 없음) · `"줄:지점"` 키의 1 이상 정수만 남긴다 ·
        //   표에 없는 지점(`res:relief` 등) · 최대 레벨을 넘는 값도 그대로 둔다(~~표에 없는 키를 지우고 max_lv 에서 자른다~~) · 옛 `res:burst` → `res:offline` 은 그대로 옮긴다(2026-10-29 이관)
        const nodesIn = s.labNodes && typeof s.labNodes === 'object' ? s.labNodes : {};
        s.labNodes = {};
        for (const [key, v] of Object.entries(nodesIn)) {
            const k = key === 'res:burst' ? 'res:offline' : key;
            if (/^[a-z_]+:[a-z_]+$/.test(k) && Number.isInteger(v) && v >= 1) s.labNodes[k] = Math.max(s.labNodes[k] ?? 0, v);
        }
        // 하고 있는 연구 — v58 이 걷었다(R618 D16 · `upgradeV57` 이 비용을 돌려준다) · 버전 무관으로 남은 칸을 지운다
        delete s.labResearch;
        const clkIn = s.labClock && typeof s.labClock === 'object' ? s.labClock : {};
        const gClk = clkIn.gamble, tClk = clkIn.train, lClk = clkIn.lib;
        s.labClock = {
            gamble: gClk && Number.isFinite(gClk.at) ? { at: gClk.at, carry: Number.isFinite(gClk.carry) && gClk.carry >= 0 ? Math.min(gClk.carry, 1) : 0 } : null,
            train: tClk && Number.isFinite(tClk.at) ? { at: tClk.at, carry: Object.fromEntries(Object.entries(tClk.carry && typeof tClk.carry === 'object' ? tClk.carry : {})
                .filter(([, x]) => Number.isFinite(x) && x >= 0)) } : null,
        };
        // 도서관 = 줄 시계 하나(2026-11-18 · R546 · 버전 무변경 — INTERFACE §4) — 옛 영웅별 `{uid: …}`(R399)는 숫자가 아니라 0 으로 접는다 · `at` 은 둔다
        s.labClock.lib = lClk && Number.isFinite(lClk.at) ? { at: lClk.at,
            carry: Number.isFinite(lClk.carry) && lClk.carry >= 0 && lClk.carry < 1 ? lClk.carry : 0,
            rolls: Number.isSafeInteger(lClk.rolls) && lClk.rolls >= 0 ? lClk.rolls : 0 } : null;
        // 서재 칸 시계 (2026-12-02 · R626 · 버전 무변경) — 칸마다 `{uid, at, carry}` · 표에 없는 칸 · 모양이 틀린 시계는 지운다(다음 정산이 앉은 영웅으로 다시 세운다)
        const stIn = clkIn.study && typeof clkIn.study === 'object' ? clkIn.study : {};
        s.labClock.study = {};
        for (const [seat, c] of Object.entries(stIn))
            if (seatRow(seat)?.kind === 'study' && c && typeof c.uid === 'string' && Number.isFinite(c.at))
                s.labClock.study[seat] = { uid: c.uid, at: c.at, carry: Number.isFinite(c.carry) && c.carry >= 0 && c.carry < 1 ? c.carry : 0 };
        // 재료별 생산 시계 (2026-10-16 · v42 — 단계가 없어 재료마다 하나 · R356). `resourceProduction` 이 없던 세이브는 옛 자리의 ms 진행도(`carry`)를
        //   진행도로 환산해 보존한다 — 옛 속도의 영웅 몫은 이제 없어 표 수량으로 잰다(1개 미만의 소수라 차이가 그 안에서 끝난다)
        const legacyProduction = !Array.isArray(s.resourceProduction);
        const clocks = legacyProduction ? [] : s.resourceProduction;
        s.resourceProduction = openProductionNodes(s).map(m => {
            const c = clocks.find(x => x?.post === m.post);
            const d = legacyProduction ? oldSeats.find(x => x.post === m.post) : null;
            const carry = c?.carry ?? (Number.isFinite(d?.carry) ? d.carry * m.yieldPerHour / DISPATCH_HOUR_MS : 0);
            const at = Number.isFinite(c?.at) ? c.at : Number.isFinite(d?.at) ? d.at : Number.isFinite(d?.since) ? d.since : s.savedAt;
            return { post: m.post, at, carry: Number.isFinite(carry) && carry >= 0 ? Math.min(carry, 1) : 0 };
        });
        // 수색 줄이 닫혀 있으면 시계를 지운다 · 열려 있으면 등록한 영웅의 시계는 다음 정산이 등록과 맞춘다(`visitSyncClocks`)
        if (!visitLabOpen(s)) s.visitHeroes = {};
        // 수색 칸의 줄 (2026-11-16 · R519 · 버전 무변경) — 줄이 없거나 줄 밖이면 도착 순으로 열린 칸이 남은 가장 위 줄에 세운다 ·
        //   열린 칸이 모자라면(넘친 칸) 맨 윗줄 — **지우지 않는다** · 옛 보관(`src: 'tavern'`) 영웅도 같다
        {
            const R = joinRows(s);
            for (const j of s.joins) if (!(Number.isInteger(j.seat) && j.seat >= 0 && j.seat < R)) delete j.seat;
            for (const j of s.joins) if (!('seat' in j)) { const f = seatFree(s); j.seat = f < 0 ? 0 : f; }
        }
        // 연구소 칸 등록 (v57 · 2026-11-30 · R615 · 버전 무관 정리) — 없으면 {} · 없는 영웅 · 표에 없는 칸을 지우고 한 칸에 둘이면 뒤를 뺀다 ·
        //   열림 · 인원 상한은 다시 안 본다(랭크는 안 내려간다 — PLAN_lab_seats D5) · 등록 시각이 없으면 `savedAt`
        const regIn = s.labReg && typeof s.labReg === 'object' ? s.labReg : {};
        const sinceIn = s.labSince && typeof s.labSince === 'object' ? s.labSince : {};
        s.labReg = {};
        s.labSince = {};
        for (const [uid, seat] of Object.entries(regIn)) {
            if (!seatRow(seat) || !s.heroes.some(h => h.uid === uid)) continue;
            if (Object.values(s.labReg).includes(seat)) continue;
            s.labReg[uid] = seat;
            s.labSince[uid] = Number.isFinite(sinceIn[uid]) ? sinceIn[uid] : s.savedAt;
        }
        // 연구소 칸 레벨 (v59 · 2026-12-02 · R626 · 버전 무관 정리) — 표에 없는 칸 · 0 이하 · 수가 아닌 값을 지우고 끝 레벨의 누적에서 자른다 · `labSeatAt` 이 유한하지 않으면 null
        const seatMsIn = s.labSeatMs && typeof s.labSeatMs === 'object' ? s.labSeatMs : {};
        s.labSeatMs = {};
        for (const [seat, v] of Object.entries(seatMsIn)) if (seatRow(seat) && Number.isFinite(v) && v > 0) s.labSeatMs[seat] = Math.min(v, SEAT_MS_CAP);
        s.labSeatAt = Number.isFinite(s.labSeatAt) ? s.labSeatAt : null;
        // 시계 이상 기록 (2026-12-04 · R644 · 버전 무변경 — 없으면 전부 0 · INTERFACE §4 `clockLog`) — 네 칸만 · 0 이상 정수가 아니면 0
        s.clockLog = clockLogOf(s.clockLog);
        // 연구소 대장간 줄 (v51 · R574 · 2026-11-29 · R612 버전 무변경 · INTERFACE §4) — 등록을 맞춘 **뒤에** 본다(시계는 등록한 영웅만) · 가방 · 창고를 맞춘 뒤라 주인 겹침을 본다 ·
        //   옛 칸 장비는 여기서 창고 끝으로 간다(잃지 않는다)
        s.labForge = fitForge(s, s.labForge);
        // 리포트의 스킬 도안 → 책 [2026-11-15 · R504 · 버전 무변경 — INTERFACE §4] — `blueprints: [{id}]` 를 그 리포트 `books` 끝에 `{id}` 로 옮기고 키를 지운다(재고는 위에서 이미 책이 됐다).
        //   옛 도안 첫 책 보상 — 그 런에서 `skillbook_learn_level` 을 넘은 영웅의 `{id, uid}` 칸이 없으면 그 영웅의 첫 책 id 와 같은 칸 하나에 uid 를 단다
        //   (옛 「도안 → 책 교환」이 하던 표시를 이 이관이 대신한다 · rng 0 — `levelBookId` 는 제 시드 수열이다)
        for (const report of s.reports) {
            if (!report || !('blueprints' in report)) continue;
            const moved = (Array.isArray(report.blueprints) ? report.blueprints : []).filter(b => b && typeof b.id === 'string').map(b => ({ id: b.id }));
            const books = Array.isArray(report.books) ? report.books : [];
            for (const lu of report.levelUps ?? []) {
                if (!(lu.from < B.skillbook_learn_level && lu.to >= B.skillbook_learn_level) || books.some(b => b.uid === lu.uid)) continue;
                const h = s.heroes.find(h => h.uid === lu.uid), id = h && levelBookId(s, h);
                const b = id ? moved.find(b => b.id === id && !b.uid) : null;
                if (b) b.uid = h.uid;
            }
            report.books = [...books, ...moved];
            delete report.blueprints;
        }
        // 메인미션 [2026-11-17 · R524 · 버전 무변경 — INTERFACE §4] — 없으면 만들고 **지금 채워진 가장 뒤 줄까지 앞 줄을 모두 채우고 받은 것으로** 둔다
        //   (소급 보상 없음 — 옛 첫 클리어 상자를 이미 받았다) · 표에 없는 id · 모르는 사건은 지운다 · 받은 줄은 채운 줄이기도 하다
        {
            const ids = new Set(mainMissions.map(m => m.id));
            const mm = s.mainMission && typeof s.mainMission === 'object' ? s.mainMission : null;
            if (!mm) {
                const last = mainMissions.reduce((at, m) => mmLive(s, m) >= m.need ? m.index : at, -1);
                const front = mainMissions.filter(m => m.index <= last).map(m => m.id);
                s.mainMission = { met: front.slice(), got: front.slice(), ev: [] };
            } else {
                const keep = a => [...new Set((Array.isArray(a) ? a : []).filter(x => ids.has(x)))];
                const got = keep(mm.got), met = keep(mm.met);
                for (const g of got) if (!met.includes(g)) met.push(g);
                s.mainMission = { met, got, ev: [...new Set((Array.isArray(mm.ev) ? mm.ev : []).filter(x => MM_EVENTS.includes(x)))] };
            }
        }
        // 첫 카드 [2026-11-25 · R586 · D9 · D10] — 못 받은 시작 카드(칸 1 몫 · 편성 1 진형 · 2026-11-30) + **이미 열린 칸(실제 지휘 천막 랭크)** 중 아직 안 준 칸의 첫 카드 · v51 → v52 업그레이드도 이 길이다 · `tacticStarter` 로 한 번만 · rng 0
        grantStarters(s);
        return s;
    }

    /* ── 조회 ── */

    const heroById = (state, uid) => state.heroes.find(h => h.uid === uid);
    const heroItems = (state, h) => Object.values(h.equipped).filter(Boolean).map(uid => state.items[uid]).filter(Boolean);
    /**
     * 착용 무기의 무기군 — **무기가 필요한 스킬이 나가는가의 입력**이다 [2026-09-29 · R187 · 개정 2026-10-03 · R204 · skill_design §2-2 — ~~배운 칸의 스킬~~ R197 · ~~액티브 2번 칸(무기군)의 입력~~].
     * 장비를 아는 층은 여기뿐이라 이 조회도 여기 있다 — `skill.js` 는 아이템을 모른다.
     * 맨손이면 `null` 이고, 그러면 무기가 필요한 스킬(타격 · 회복 · 소환)이 칸을 가리지 않고 꺼진다(`partyUnits` → battle · `skill.fitsWeapon`).
     */
    const weaponGroupOf = (state, h) => {
        const w = h?.equipped?.weapon ? state.items[h.equipped.weapon] : null;
        return w?.group ?? null;
    };
    /* ~~`weaponSkillOf(state, h)`~~ 는 2026-09-29 삭제(R179) — 무기가 스킬을 안 담는다. 둘째 액티브 칸은 `hero.bookSkill` 이다(skill.activesFor) */
    /** 책이 될 수 있는 스킬 — 영웅이 배울 수 있는 것 [2026-09-29 · R179 · 2026-10-16 `skill.bookable` 하나로 — 몬스터 전용 · 불러내기(사제 「소환」)는 책이 없다 · R258] */
    const bookable = id => !!SK?.bookable?.(id);
    /**
     * 지운 기본 스킬의 대체 [2026-10-16 · R246 · R249 · R250 · skill_design §12-3 · §12-4 · §12-6 · 사용자 「대체 스킬로 옮김」] — 같은 직업 1티어 스킬로 옮긴다.
     *   몬스터의 새 고유도 같은 짝이다(`monster.csv` — 프로즌 월만 몬스터마다 원소가 갈렸다). 표가 아니라 이관 상수다(옛 세이브만 읽는다)
     */
    const RETIRED_SKILLS = { war_taunt: 'war_ironskin', kni_duel: 'kni_holyshield', mag_focus: 'mag_fireball', mag_frozenwall: 'mag_frostnova',
        war_quake: 'war_leap', kni_smite: 'kni_charge',     // 어스스플릿 · 스마이트 — 2026-10-16 삭제(리커버리 · 레지스탕스 실드 자리) · 같은 모양의 1티어
        arc_arrowrain: 'arc_coldarrow' };                   // 애로우 레인 — 2026-10-29 삭제(콜드 애로우 자리 · R383)
    // 기본 → 전직으로 옮긴 스킬 [2026-10-29 · R383 · skill_design §10-4] — id 는 보우마스터 스킬로 살아 있어 **기본 자리(고유 · 배운 칸 · 책 · 아이템 줄)에서만**
    //   그 자리를 받은 기본 스킬로 옮긴다 · 전직 칸(`advanceSkill`)과 그 칸 순서는 그대로 둔다
    const MOVED_SKILLS = { arc_quickdraw: 'arc_quickhands', arc_overdraw: 'arc_eagleeye' };
    // 지운 전직 스킬 — 같은 갈래의 대체로 옮긴다(배운 뒤 넣은 포인트 `advanceUp` 도 그대로) [2026-10-29 · R383 — 풀 드로우 → 오버드로우]
    //   옛 사자후(적 전원 데미지) → 새 사자후(옛 일갈 — 같은 함성 · 적 전원) [2026-11-12 · R425 · 사용자 「이미 배운 영웅 옮겨야지」]
    //   전직 트리 아홉 교체 [2026-11-13 · R471 · advance_tree_draft — 같은 갈래 같은 자리(priority)의 새 스킬 · 크기 랭크 그대로]
    const RETIRED_ADVANCE = { arc_fulldraw: 'arc_overdraw', war_lionsroar: 'war_intimidate',
        mag_firewall: 'mag_ember', mag_frostburst: 'mag_frostarmor', mag_staticfield: 'mag_thundergod',
        kni_unyieldingoath: 'kni_cleansing', kni_holywar: 'kni_offenseaura', kni_vow: 'kni_elemconvert', kni_showdown: 'kni_fallingstrike',
        pri_aegis: 'pri_endure', pri_benediction: 'pri_purify' };
    /**
     * 옛 세이브의 지운 스킬을 대체 스킬로 옮긴다 [2026-10-16 · INTERFACE §4 · 버전 무변경 · rng 0] — 영웅(명단 · 가입 희망)의 고유 · 배운 칸 · 스킬 레벨(겹치면 큰 쪽) ·
     *   책 재고(권수를 더한다) · 아이템 줄의 `skill`(특정 스킬 +n · 발동 옵션) · 목걸이 `proc.skill`. 정의 밖 · 책이 안 되는 id 를 지우는 일은 그 뒤 정리가 한다
     */
    function retireSkills(s) {
        const to = id => RETIRED_SKILLS[id] ?? MOVED_SKILLS[id] ?? id;
        const hero = h => {
            if (!h || typeof h !== 'object') return;
            if (h.advanceSkill && RETIRED_ADVANCE[h.advanceSkill]) h.advanceSkill = RETIRED_ADVANCE[h.advanceSkill];
            if (h.innate) h.innate = to(h.innate);
            if (h.bookSkill) h.bookSkill = to(h.bookSkill);
            if (Array.isArray(h.skillOrder)) h.skillOrder = [...new Set(h.skillOrder.map(id => RETIRED_ADVANCE[id] ?? to(id)))];   // 시작 순서(R515)도 같은 id 로 옮긴다
            if (h.skillLv && typeof h.skillLv === 'object' && !Array.isArray(h.skillLv)) {
                const lv = {};
                for (const [id, n] of Object.entries(h.skillLv)) lv[to(id)] = Math.max(lv[to(id)] ?? 0, n);
                h.skillLv = lv;
            }
        };
        for (const h of s.heroes ?? []) hero(h);
        for (const j of Array.isArray(s.joins) ? s.joins : []) hero(j?.hero);
        if (s.books && typeof s.books === 'object' && !Array.isArray(s.books)) {
            const books = {};
            for (const [id, n] of Object.entries(s.books)) books[to(id)] = (books[to(id)] ?? 0) + n;
            s.books = books;
        }
        for (const it of Object.values(s.items ?? {})) {
            if (!it || typeof it !== 'object') continue;
            for (const a of it.affixes ?? []) if (a?.skill) a.skill = to(a.skill);
            if (it.proc?.skill) it.proc.skill = to(it.proc.skill);
        }
    }
    /* ~~`isOut(state, uid)`~~ 는 2026-09-08 삭제 — 「출정 아웃」 폐기(base_expedition_design §1-1 개정).
       아웃은 **그 런 안에서만** 산다(전투 유닛의 HP 0) — 전투 밖에 아웃된 영웅이 존재하지 않는다. */

    /* ── 도감 — 도감 경험치 모델 (monster_design §8 · 2026-10-10 처치 수 → 도감 경험치 · R239) ── */

    /**
     * 누적 도감 경험치 → 도감 레벨. codex_level.csv 의 exp_total 은 **누적 문턱**이라 그대로 비교한다
     * (~~cards_to_next — 레벨당 증분~~ 은 2026-09-21 대체). 경험치는 줄지 않으므로 레벨은 역행하지 않는다.
     */
    function codexLevel(exp) {
        let lv = 0;
        for (const need of deps.codex.levels) {
            if (exp >= need) lv += 1; else break;
        }
        return lv;
    }
    /** 다음 레벨의 누적 경험치 문턱 — 최종 레벨이면 null */
    function codexNext(exp) {
        return deps.codex.levels[codexLevel(exp)] ?? null;
    }
    const codexMaxLevel = () => deps.codex.levels.length;
    /**
     * 그 몬스터의 **먹는 도감 레벨** = min(경험치 레벨, 도서관이 연 단계 `limitsOf(state).codexLevel`) [2026-10-24 · R339 · construction_draft §2 · monster_design §8].
     *   경험치는 막는 동안에도 쌓인다(`codexExp` 는 그대로) — 랭크를 지으면 곧바로 오른다 · 사다리 · Lv4 옵션 · 화면이 모두 이것을 쓴다 · rng 0
     */
    const codexLevelOf = (state, id) => Math.min(codexLevel(state.codexExp?.[id] ?? 0), limitsOf(state).codexLevel);
    /** 도감이 그 몬스터 카드를 여나 — 본 몬스터(`codexSeen`)이거나 도감 경험치가 있다(잡은 몬스터는 본 몬스터다) · **관리자 모드(`openAll`)면 전부** [2026-12-02 · R633 · ADR-1504] · 상태 불변 · rng 0 */
    const codexKnown = (state, id) => openAll() || (state.codexSeen ?? []).includes(Number(id)) || (state.codexExp?.[id] ?? 0) > 0;
    /** 전투 결과의 `seen`(전장에 선 몬스터)을 본 몬스터에 더한다 — 걸음마다 부른다(연 라운드가 곧바로 든다 · 철수해도 남는다) · 도서관과 무관 · 겹치지 않는다 (R633 · rng 0) */
    function noteSeen(state, result) {
        const seen = (state.codexSeen ??= []);
        for (const id of result?.seen ?? []) if (!seen.includes(Number(id))) seen.push(Number(id));
    }

    /*
     * 도감 사다리 — 구간 셋 [2026-10-18 · R286 · 2026-10-22 · R314 — 파밍 · 전투는 그 종족 전체 · **2026-11-18 · R539 — 레벨 1 ~ 60 · 구간 셋** · monster_design §8 · §8-2].
     *   codex_level.csv 의 **같은 `reward` 가 이어진 행 묶음이 한 구간**이다(지금 1 ~ 20 파밍 · 21 ~ 40 전투 · 41 ~ 60 옵션). 구간 안의 레벨 하나 = 그 줄 값의 1 / 구간 크기 —
     *   구간을 다 채우면 codex_option.csv 의 값 그대로다(`codexShare`). `farm`(파밍 한 줄) · `fight`(전투 한 줄)는 몬스터마다의 칸이 **그 종족 전체**에 걸리고
     *   (전투가 종족 몫을 유닛에 얹는다 — `codexLadder`) · `none` 은 아무것도 안 연다 · `option` 은 그 몬스터의 전투 옵션 한 줄이 **파티 전원**에게(`codexOptions` → `heroCombat`).
     *   구간 순서는 표가 정한다 · 한 reward 는 구간 하나 · 표 검증은 생성 때 던진다 (~~레벨 하나 = 단계 하나 · Lv1 ~ Lv4~~ 2026-11-18)
     */
    const CODEX_REWARDS = ['farm', 'fight', 'none', 'option'];
    // Lv1 파밍 줄 — `codexLadder().farm` 의 칸 이름이 곧 이것이다(INTERFACE §2-6 「도감 사다리」)
    const CODEX_FARM = ['xp', 'drop', 'magic', 'gold', 'material'];
    // Lv2 전투 줄 열다섯 — 걸리는 순간(때릴 때 · 맞을 때 · 그 종족이 나온 라운드)은 battle.js 가 줄마다 안다
    const CODEX_FIGHT = ['vs_dmg', 'dr_flat', 'stagger_dur_pct', 'crit_rate', 'fhr', 'speed_pct', 'hit_bonus', 'damage_reduction', 'buff_dur_pct',
        'res_reduction', 'res_all', 'status_dur_pct', 'life_steal', 'hp_regen', 'heal_out_pct'];
    const CODEX = (() => {
        const bad = why => { throw new Error(`codex: ${why}`); };
        const steps = deps.codex.steps ?? [];
        if (steps.length !== deps.codex.levels.length) bad(`단계 ${steps.length} ≠ 레벨 ${deps.codex.levels.length} (codex_level.csv)`);
        // 구간 = 같은 reward 가 이어진 행 묶음 `{reward, from, to}`(레벨 · 1부터) — 표 순서 그대로 · 도서관이 여는 단위 (R539)
        const segments = [];
        steps.forEach((s, i) => {
            if (!CODEX_REWARDS.includes(s.reward)) bad(`Lv${i + 1} reward '${s.reward}' — ${CODEX_REWARDS.join(' · ')} 중 하나여야 한다`);
            if (s.value !== null) bad(`Lv${i + 1} value '${s.value}' — 값은 몬스터마다다(codex_option.csv) · 여기는 비운다`);
            const last = segments[segments.length - 1];
            if (last && last.reward === s.reward) { last.to = i + 1; return; }
            if (s.reward !== 'none' && segments.some(g => g.reward === s.reward)) bad(`${s.reward} 구간이 둘이다 — Lv${i + 1} 에서 다시 시작한다(한 reward 는 이어진 한 구간)`);
            segments.push({ reward: s.reward, from: i + 1, to: i + 1 });
        });
        const seg = Object.fromEntries(segments.filter(g => g.reward !== 'none').map(g => [g.reward, g]));
        // 처치 하나의 등급 배율 `[spawn_grade.csv:codex_exp_mult]` — 없는 등급은 1 (R539)
        const gradeMult = {};
        for (const [g, v] of Object.entries(deps.codex.gradeMult ?? {})) {
            if (!(Number.isFinite(v) && v > 0)) bad(`spawn_grade ${g} codex_exp_mult '${v}' — 양수`);
            gradeMult[g] = v;
        }
        const races = deps.codex.races ?? {};
        const options = {}, lines = {}, members = {};
        const pos = v => Number.isFinite(v) && v > 0;
        const seenRow = new Set();
        for (const r of deps.codex.options ?? []) {
            const m = deps.monsters[r.monsterId];
            if (!m) bad(`codex_option ${r.monsterId} — monster.csv 에 없는 몬스터`);
            if (seenRow.has(r.monsterId)) bad(`codex_option ${r.monsterId} — 행이 둘이다(몬스터마다 한 줄)`);
            seenRow.add(r.monsterId);
            // 옵션 칸이 `-` 면 옵션 줄이 없다 — 옵션 구간이 아무것도 안 연다(반격을 걷은 자리 · 2026-11-25 R585 · INTERFACE §2-1 `codex.options`)
            if (r.stat === '-' || r.stat == null) {
                if (!(r.value === '-' || r.value == null)) bad(`codex_option ${r.monsterId} — 옵션 칸이 비었는데 값 '${r.value}'`);
            } else {
                if (typeof r.stat !== 'string' || !r.stat) bad(`codex_option ${r.monsterId} — stat 이 비었다`);
                if (!pos(r.value)) bad(`codex_option ${r.monsterId} value '${r.value}' — 양수`);
                options[r.monsterId] = { stat: r.stat, value: r.value };
            }
            // Lv1 · Lv2 칸 — 둘 다 있거나 둘 다 없다(보스 · VI 자리 · 2026-10-22 R314)
            const farm = r.farm ?? null, fight = r.fight ?? null;
            if (seg.fight && (farm === null) !== (fight === null)) bad(`codex_option ${r.monsterId} — farm · fight 중 하나만 있다`);
            if (farm === null) {
                if ((r.farmValue ?? null) !== null || (r.fightValue ?? null) !== null) bad(`codex_option ${r.monsterId} — 칸이 없는데 값이 있다`);
                continue;
            }
            if (!CODEX_FARM.includes(farm)) bad(`codex_option ${r.monsterId} farm '${farm}' — ${CODEX_FARM.join(' · ')} 중 하나`);
            if (seg.fight && !CODEX_FIGHT.includes(fight)) bad(`codex_option ${r.monsterId} fight '${fight}' — 전투 줄 열다섯 중 하나(INTERFACE §2-6)`);
            if (!pos(r.farmValue) || (seg.fight && !pos(r.fightValue))) bad(`codex_option ${r.monsterId} — farm_value · fight_value 는 양수`);
            const race = m.monster_type;   // 범위 = 종족(데몬 · 일반 · 언데드 — 2026-11-14 R494 · 부류 삭제)
            if (!races[race]) bad(`codex_option ${r.monsterId} — 종족 '${race}' 가 monster_type.csv 에 없다`);
            lines[r.monsterId] = { race, farm: { kind: farm, value: r.farmValue }, fight: { stat: fight, value: r.fightValue } };
            (members[race] ??= []).push(String(r.monsterId));
        }
        return { steps, segments, seg, gradeMult, options, lines, members, races };
    })();
    /** 레벨순 단계 `[{level, reward, value}]` — 레벨 하나가 속한 구간의 reward · 사본 · value 는 늘 null(몬스터마다다 — `codexOptionOf` · `codexLineOf`) */
    const codexSteps = () => CODEX.steps.map((s, i) => ({ level: i + 1, reward: s.reward, value: null }));
    /** 구간 `[{reward, from, to}]` — 표 순서 · 레벨은 1부터 · 사본 (R539 · 화면의 핍 · 툴팁 층) */
    const codexSegments = () => CODEX.segments.map(g => ({ ...g }));
    /**
     * 그 레벨이 그 구간에서 채운 몫 0 ~ 1 = (구간 안에서 닿은 레벨 수) ÷ (구간 크기) — 구간을 다 채우면 1 · 그 reward 의 구간이 없으면 0 · rng 0 (R539).
     *   줄 값 × 이것이 그 몬스터 한 마리가 지금 내는 몫이다(`codexLadder` · `codexOptions`)
     */
    const codexShare = (lv, reward) => {
        const g = CODEX.seg[reward];
        return g ? Math.max(0, Math.min(lv, g.to) - g.from + 1) / (g.to - g.from + 1) : 0;
    };
    /** 연 구간 수 → 오를 수 있는 레벨 = n 번째 구간의 끝 레벨(구간보다 많이 열면 최종 레벨 · 0 이면 0) — `limitsOf` 의 `codexLevel` · 건설 줄의 「도감 Lv{total}」 (R539) */
    const codexCapOf = n => (n <= 0 ? 0 : (CODEX.segments[Math.min(n, CODEX.segments.length) - 1]?.to ?? 0));
    /** 그 레벨을 담은 구간의 순번(1부터) — 「도서관 n랭크」를 물을 때 `needOf('codex_level', 이것)` · 표 밖이면 null (R539) */
    const codexSegmentNo = lv => { const i = CODEX.segments.findIndex(g => lv >= g.from && lv <= g.to); return i < 0 ? null : i + 1; };
    /** 처치 하나가 그 몬스터에게 주는 도감 경험치 = 단 `codex_exp` × 등급 `codex_exp_mult` (R239 · R539) */
    const codexKillExp = (diff, grade) => codexExpOf(diff) * (CODEX.gradeMult[grade] ?? 1);
    /** 그 몬스터의 Lv4 전투 옵션 `{stat, value}` — 행이 없으면 null(둘라한 · 6 · 7장) */
    const codexOptionOf = id => CODEX.options[id] ? { ...CODEX.options[id] } : null;
    /** 그 몬스터 한 마리가 내는 Lv1 · Lv2 칸 `{race, farm: {kind, value}, fight: {stat, value}}` — 칸이 없으면 null(보스 · 6 · 7장 · VI · 2026-10-22 R314) */
    const codexLineOf = id => {
        const l = CODEX.lines[id];
        return l ? { race: l.race, farm: { ...l.farm }, fight: { ...l.fight } } : null;
    };
    /**
     * 그 몬스터 **종족 전체의 닿은 몫** `{race, farm: {xp, drop, magic, gold, material}, fight: {줄: 값}}` [2026-10-22 · R314 — ~~그 몬스터의 `{xp, vs, drop}`~~].
     *   같은 종족의 칸 있는 몬스터마다 제 파밍 칸 × 파밍 구간 몫 · 제 전투 칸 × 전투 구간 몫을 더한다(같은 줄은 더한다 · 몫 = `codexShare` · 2026-11-18 R539).
     *   farm 다섯 칸은 늘 서고(안 닿으면 0) fight 는 몫이 있는 줄만 · 그 몬스터에 칸이 없으면 null(보스 · 6 · 7장 — 주지도 받지도 않는다).
     *   전투가 그 몬스터 유닛에 얹는다(`battle.createRun` 의 `codexOf`) · rng 0
     *   레벨 = **먹는 레벨**(도서관이 연 레벨에서 자른다 — `codexLevelOf` · 2026-10-24 · R339)
     */
    function codexLadder(state, id) {
        const own = CODEX.lines[id];
        if (!own) return null;
        const out = { race: own.race, farm: Object.fromEntries(CODEX_FARM.map(k => [k, 0])), fight: {} };
        const cap = limitsOf(state).codexLevel;
        for (const mid of CODEX.members[own.race]) {
            const lv = Math.min(codexLevel(state.codexExp?.[mid] ?? 0), cap);
            const l = CODEX.lines[mid];
            const farm = codexShare(lv, 'farm'), fight = codexShare(lv, 'fight');
            if (farm > 0) out.farm[l.farm.kind] += l.farm.value * farm;
            if (fight > 0) out.fight[l.fight.stat] = (out.fight[l.fight.stat] ?? 0) + l.fight.value * fight;
        }
        return out;
    }
    /** 도감 옵션 구간의 합 `{flat: {stat: v}}` — 몬스터마다 제 한 줄 × 옵션 구간 몫(`codexShare` · R539)을 더한다(레벨 = 먹는 레벨 — `codexLevelOf` · R339) · `computeCombat` 의 `codex` 입력 · rng 0 */
    function codexOptionLevels(state) {
        const levels = {};
        const cap = limitsOf(state).codexLevel;
        if (!CODEX.seg.option || cap < CODEX.seg.option.from) return levels;
        for (const [id, exp] of Object.entries(state.codexExp ?? {})) {
            const lv = Math.min(codexLevel(exp), cap);
            if (Object.hasOwn(CODEX.options, id) && lv >= CODEX.seg.option.from) levels[id] = lv;
        }
        return levels;
    }
    function codexOptionsFromLevels(levels) {
        const flat = {};
        for (const [id, lv] of Object.entries(levels)) {
            const o = CODEX.options[id];
            flat[o.stat] = (flat[o.stat] ?? 0) + o.value * codexShare(lv, 'option');
        }
        return { flat };
    }
    const codexOptions = state => codexOptionsFromLevels(codexOptionLevels(state));

    /* ── 책 업그레이드 상한 — 끝 하나 [2026-10-20 · R293 · skill_design §2-3 「레벨 제한을 두지말고 그냥 도안을 계속얻을 수 있게」] ──
       모든 스킬 · 모든 영웅이 같다. ~~스킬 도감 레벨이 나눠 열던 상한~~(`skill_codex_level.csv` · 2026-10-16 R266)은 표째 걷었다 —
       단계마다 드는 같은 책 수(`upgradeBooks` · R545)가 이미 오르는 속도를 막는다 */
    const skillCapMax = () => B.skillbook_upgrade_max;

    /**
     * 전투 능력치 = 기본 능력치 + 장비 + 도감 + **파티 전술**.
     * 전술 보너스는 **파티에 든 영웅에게만** 붙는다 (tactic_card_design §1 「파티 단위」) — 조건이 편성을 세는데
     *   편성 밖 영웅이 그 결과를 받으면 인과가 깨진다. 벤치 영웅의 시트에 안 붙는 것이 맞다.
     * `party` = 그 「파티」 — 기본은 **고른 편성**이고(R122) **원정은 나간 인원**을 넘긴다 [2026-09-14 · R92]. 원정 중에도 편성을 바꾸므로
     *   편성을 읽으면 도는 원정의 전술이 라운드 경계에서 흔들린다
     * `no` = 전술 칸을 읽는 편성 — 기본은 고른 편성 · **원정은 나간 편성**을 넘긴다 (칸이 편성마다 · R129)
     * `tactic` = 전술 보너스를 **덮는다**(`{flat, dr}`) [2026-09-21 · R130] — 원정은 **출발 때 켜진 전술만** 산다(`departRun` 의 스냅숏)라
     *   `partyUnits` 가 그 보너스를 넘긴다. 안 주면 종전대로 편성 `no` 의 칸을 지금 센다
     * 캐릭터 시트는 `party: []` 로 전술을 제외한다 — 장비 · 마스터리 · 도감의 영구 능력치는 그대로다.
     */
    const heroCombat = (state, h, party = partyOf(state), no = state.preset, tactic) => H.computeCombat(h, heroItems(state, h).map(I.effective), codexOptions(state),
        party.includes(h.uid) ? (tactic ?? tacticBonus(state, party, no)) : null);

    /* ── 장비 ── */

    /** 착용 위치 — 같은 부위의 빈 위치가 있으면 거기, 없으면 첫 위치(교체). 위치가 둘인 부위는 반지뿐이다 */
    function equipTarget(hero, item) {
        const ps = positionsOf(item.slot);
        return ps.find(p => !hero.equipped[p]) ?? ps[0] ?? null;
    }

    /**
     * **「이 아이템을 끼면」** 전투 능력치 [2026-09-15 · INTERFACE §2-7] — 아이템 툴팁의 스킬 칸이 숫자를 **그 무기를 낀 영웅 기준**으로 낸다.
     * 자리는 `equipTarget` 이 고른다(가방 칸 클릭이 끼울 그 자리). 원본은 안 건드린다 — 영웅 · 상태의 얕은 사본으로 `heroCombat` 을 부른다.
     * `party` · `no` 는 `heroCombat` 과 같다. 캐릭터 시트의 `party: []` 는 교체 전후 모두 전술을 제외한다.
     * 전술을 포함할 때는 죄종 점수도 사본으로 센다: 무기가 바뀌면 장비 죄종 수가 바뀌어 옵션 줄의 적용 값이 달라진다 (R586).
     * 다른 영웅이 그 아이템을 끼고 있으면 그 사본에서 뺀다 — 한 개체가 두 몸에 서지 않는다
     */
    function heroCombatIf(state, h, itemUid, party = partyOf(state), no = state.preset) {
        const w = wearing(state, h, itemUid);
        return w ? heroCombat(w.state, w.me, party, no) : heroCombat(state, h, party, no);
    }

    /** 「이 물건을 끼면」의 임시 uid — 발급 uid(`i<n>`)와 겹치지 않는다 (`heroCombatWith`) */
    const PROBE_UID = '__probe';
    /**
     * **「이 물건을 끼면」 — 가방에 없는 물건도** [신설 2026-10-14 · 착용 델타 · SCREEN_DESIGN §6 · ADR-0618 · INTERFACE §2-7].
     * 그 개체가 `state.items` 에 있으면 `heroCombatIf` 그대로. 없으면(상점 상단 장비 — `uid` 가 없다) 사본의 `items` 에 임시 uid 로 넣고 같은 계산을 한다.
     * `party` · `no` 를 모든 경로에 넘긴다 — 캐릭터 시트의 전술 제외 기준도 그대로다.
     * 원본 · 세이브 무관 · rng 0. `canEquip`(요구 레벨)은 안 본다 — 못 끼는 물건의 「끼면」도 화면이 보인다
     */
    function heroCombatWith(state, h, item, party = partyOf(state), no = state.preset) {
        if (!item) return heroCombat(state, h, party, no);
        if (item.uid && state.items[item.uid] === item) return heroCombatIf(state, h, item.uid, party, no);
        const items = { ...state.items, [PROBE_UID]: { ...item, uid: PROBE_UID } };
        return heroCombatIf({ ...state, items }, h, PROBE_UID, party, no);
    }

    /**
     * 「그 아이템을 끼면」의 사본 — `heroCombatIf` · `runTacticsIf` 가 같이 쓴다. 자리는 `equipTarget` 이 고르고, 다른 영웅이 끼고 있으면
     *   그 사본에서 뺀다(한 개체가 두 몸에 서지 않는다). 원본은 안 건드린다. 이미 끼고 있거나 아이템이 없으면 null
     */
    function wearing(state, h, itemUid) {
        const it = state.items[itemUid];
        const pos = h && it && !Object.values(h.equipped).includes(itemUid) ? equipTarget(h, it) : null;
        if (!pos) return null;
        const off = x => Object.values(x.equipped).includes(itemUid)
            ? { ...x, equipped: Object.fromEntries(Object.entries(x.equipped).map(([p, u]) => [p, u === itemUid ? null : u])) } : x;
        const me = { ...h, equipped: { ...h.equipped, [pos]: itemUid } };
        return { state: { ...state, heroes: state.heroes.map(x => x.uid === h.uid ? me : off(x)) }, me };
    }

    /* ~~`fallenOf` — 도는 원정에서 쓰러져 있는 영웅의 잠금(R130 · 장비는 R176 에서 풂)~~ 은 2026-10-21 삭제 [사용자 지시 · R300 · base_expedition_design §1-5] —
       쓰러짐은 원정 밖 행동(장비 · 마스터리 · 전직 스킬 · 스킬북)을 아무것도 막지 않는다. 바꾼 것은 쓰러져 있는 동안 그 런의 전투에 안 들어간다(`battle.refit` 이 건너뛴다).
       잠금이 읽던 `runs[*].fallen` 도 같이 걷었다 — 로드가 지운다 */

    /** 가방 → 착용. 그 위치의 착용품은 가방으로 (가방이 차면 실패). position 은 생략 가능.
     *  양손↔보조 배타는 2026-09-01 한손 개념 폐지로 사라졌다 — 되돌아오는 것은 언제나 그 자리에 있던 하나뿐이다 */
    /** 그 아이템이 어느 보관함에 있나 — 인벤토리(`bag` — 어느 부대의 것이든) / 창고(`stash`) / 없음(null) [v24 · 부대 v40] */
    const holderOf = (state, uid) =>
        bagNoOf(state, uid) ? 'bag' : (state.stash ?? []).includes(uid) ? 'stash' : null;
    // ~~`inForge` 연구소 대장간 줄 칸에 든 장비인가~~ — 2026-11-29 · R612 걷음(줄이 장비를 안 만들어 칸이 없다 · 옛 칸 장비는 로드가 창고로 · `fitForge`)
    const capOf = (state, where) => (where === 'bag' ? limitsOf(state).bag : limitsOf(state).stash);
    /** 그 아이템이 든 보관 줄을 뺀 새 줄로 바꾼다 — 인벤토리면 **그 부대의 것** [v40] */
    const dropFrom = (state, uid) => {
        const no = bagNoOf(state, uid);
        if (no) state.bags[no - 1] = state.bags[no - 1].filter(u => u !== uid);
        else state.stash = (state.stash ?? []).filter(u => u !== uid);
    };

    function equip(state, heroUid, itemUid, position) {
        const h = heroById(state, heroUid), it = state.items[itemUid];
        const from = h && it ? holderOf(state, itemUid) : null;
        if (!from) return { ok: false, err: 'missing' };
        if (it.box) return { ok: false, err: 'sealed' };   // 첫 클리어 상자 칸 — 까야 장비다 (R328 · R333)
        const why = I.canEquip(h, it);
        if (why) return { ok: false, err: why };
        const pos = position && positionsOf(it.slot).includes(position) ? position : equipTarget(h, it);
        if (!pos) return { ok: false, err: 'missing' };

        const back = [];
        if (h.equipped[pos]) back.push(h.equipped[pos]);
        // **교체품은 꺼낸 쪽으로 돌아간다** [v24] — 창고에서 낌 것을 인벤으로 돌려보내면
        // 인벤이 찼을 때 거절이 나서 「창고에서 바로 장착」(item_design §1)이 깨진다. 칸 수는 그대로다.
        // 인벤토리면 **꺼낸 그 부대의 인벤토리**다 [v40 · ADR-0521]
        const no = from === 'bag' ? bagNoOf(state, itemUid) : 0;
        const list = from === 'bag' ? state.bags[no - 1] : state.stash;
        if (list.length - 1 + back.length > capOf(state, from)) return { ok: false, err: from === 'bag' ? 'bagFull' : 'stashFull' };

        const rest = list.filter(u => u !== itemUid);
        for (const u of back) rest.push(u);
        if (from === 'bag') state.bags[no - 1] = rest; else state.stash = rest;
        h.equipped[pos] = itemUid;
        mmNoteEvent(state, 'equip');   // 메인미션 「장비 장착」 — 자동 장착도 이 길을 지난다 (2026-11-18 · R538)
        return { ok: true, back, position: pos, from };
    }

    /** 벗긴 것은 **부대 `no` 의 인벤토리 끝**으로 [v40 · 기본 1 — 화면은 보고 있는 인벤토리 번호를 넘긴다 · ADR-0521] */
    function unequip(state, heroUid, position, no = 1) {
        const h = heroById(state, heroUid);
        const uid = h?.equipped[position];
        const bag = bagOf(state, no);
        if (!uid || !bag) return { ok: false, err: 'missing' };
        if (bag.length >= capOf(state, 'bag')) return { ok: false, err: 'bagFull' };
        h.equipped[position] = null;
        bag.push(uid);
        return { ok: true };
    }

    /**
     * 분해 산출 [2026-10-29 · R373 · item_design §5-3] — 가루(`item.salvageDust`) + **부위 재료**(`make_recipe.csv:salvage_mat` 줄의 뿌리 = 최하급 · 무기 철광석 · 방어구 목재 · 반지 · 목걸이 약초) ·
     *   부위 재료의 양은 가루와 같은 희귀도 문턱(`item.salvageMatUnits`) · 표에 없는 부위면 `mat` null · rng 0 ·
     *   **레벨 구간마다 한 배 · 유니크 = 레어 이상 묶음**(`item` 이 센다 — 2026-11-24 · R575 D14 · D15) · **× (1 + 연구소 「대장간」 줄 「분해」 지점 값) 반올림**(R576 D13)
     */
    const salvageYield = (state, it) => {
        const k = 1 + Math.max(0, labVal(state, FORGE_KEY, 'salvage', 0));
        const id = recipes[it.slot]?.salvageMat ?? null;
        return { dust: Math.round(I.salvageDust(it) * k), mat: id ? { id, n: Math.round(I.salvageMatUnits(it) * k) } : null };
    };
    /** 재료 사다리에 더한다 — 가루도 재료다(v43) */
    const addMat = (state, id, n) => {
        state.materials = state.materials ?? {};
        state.materials[id] = (state.materials[id] ?? 0) + n;
    };
    /** 분해 산출을 지갑에 — 가루 · 부위 재료 (R373) · 부위 재료는 의뢰 「재료」가 센다(넘쳐 녹은 것 포함 · 가루는 안 센다 — R457) */
    const gainSalvage = (state, y) => {
        addMat(state, DUST_ID, y.dust);
        if (y.mat) {
            addMat(state, y.mat.id, y.mat.n);
            noteMaterial(state, y.mat.id, y.mat.n);
        }
    };
    /** 분해 산출을 묶음에 센다 — `{재료 id: n}` · 가루도 한 칸 */
    const tallySalvage = (acc, y) => {
        acc[DUST_ID] = (acc[DUST_ID] ?? 0) + y.dust;
        if (y.mat) acc[y.mat.id] = (acc[y.mat.id] ?? 0) + y.mat.n;
        return acc;
    };

    /** 분해 — 가방 · 창고 아이템을 가루 + 부위 재료로 (착용 중인 것은 `missing` · 잠근 것은 `locked`) · 건물이 막지 않는다 (R140 · R373) */
    function salvage(state, itemUid) {
        const it = state.items[itemUid];
        const from = it ? holderOf(state, itemUid) : null;   // 창고 것도 분해된다 [v24 · item_design §1]
        if (!from) return { ok: false, err: 'missing' };
        if (it.box) return { ok: false, err: 'sealed' };   // 첫 클리어 상자 칸은 분해되지 않는다 (R328)
        // 잠금은 **분해·판매**를 막는다 — 장착·이동은 그대로다(2026-10-30 판매 추가)
        if (it.locked) return { ok: false, err: 'locked' };
        const y = salvageYield(state, it);
        dropFrom(state, itemUid);
        delete state.items[itemUid];
        gainSalvage(state, y);
        commissionNote(state, 'salvage', it);   // 의뢰 「분해」 — 손 · 일괄 알아서 분해 (R457)
        return { ok: true, dust: y.dust, mat: y.mat, from };
    }

    /** 인벤토리(어느 부대의 것이든) → 창고 [v24 · 부대 v40]. 받는 쪽이 차 있으면 `stashFull` · 건물이 막지 않는다(창고 칸은 처음부터 열림 · 2026-10-27 · R361) */
    function moveToStash(state, itemUid) {
        if (holderOf(state, itemUid) !== 'bag') return { ok: false, err: 'missing' };
        if (mergeBox(state, itemUid, state.stash)) return { ok: true };   // 같은 종류 상자 칸이 있으면 거기에 겹친다 (R333)
        if (state.stash.length >= capOf(state, 'stash')) return { ok: false, err: 'stashFull' };
        dropFrom(state, itemUid);
        state.stash.push(itemUid);
        return { ok: true };
    }

    /** 창고 → **부대 `no` 의 인벤토리** [v24 · 부대 v40 · 기본 1]. 받는 쪽이 차 있으면 `bagFull` · 없는 번호면 `missing` */
    function moveToBag(state, itemUid, no = 1) {
        const bag = bagOf(state, no);
        if (!bag || holderOf(state, itemUid) !== 'stash') return { ok: false, err: 'missing' };
        if (mergeBox(state, itemUid, bag)) return { ok: true };   // 같은 종류 상자 칸이 있으면 거기에 겹친다 (R333)
        if (bag.length >= capOf(state, 'bag')) return { ok: false, err: 'bagFull' };
        state.stash = state.stash.filter(u => u !== itemUid);
        bag.push(itemUid);
        return { ok: true };
    }

    /** 옮기면 받는 쪽 줄의 몇째 칸에 서나 [2026-11-24 · ADR-1340] — 위 두 함수와 **같은 순서로** 묻고 상태는 안 바꾼다:
     *  인벤토리 것이면 창고 · 창고 것이면 부대 `no` 의 인벤토리 · 같은 종류 · 등급 상자 칸이 있으면 그 칸(겹친다) · 아니면 줄 끝 */
    function moveSpot(state, itemUid, no = 1) {
        const from = holderOf(state, itemUid);
        const to = from === 'bag' ? 'stash' : from === 'stash' ? 'bag' : null;
        const list = to === 'stash' ? state.stash : to === 'bag' ? bagOf(state, no) : null;
        if (!list) return { ok: false, err: 'missing' };
        const it = state.items[itemUid];
        const at = it?.box ? boxIn(state, list, it.box.kind, it.box.tier) : null;
        if (at && at !== it) return { ok: true, to, index: list.indexOf(at.uid) };
        if (list.length >= capOf(state, to)) return { ok: false, err: to === 'stash' ? 'stashFull' : 'bagFull' };
        return { ok: true, to, index: list.length };
    }

    /* ── 정렬 (ADR-0242 · SCREEN_DESIGN §6) — 칸 하나를 **한 번** 줄 세운다. 늘 정렬된 상태가 아니다 ──
       등급 사다리 = 일반 → 매직 → 레어 → 크래프트 → 에픽 → 레전더리 → 유니크 [에픽 · 레전더리 2026-10-24 · R342 · item_design §1 희귀도 — 크래프트는 레어와 줄 수가 같아 레어 바로 위]
       수치가 아니라 어휘의 순서라 코드에 둔다. 부위 순서는 `equip_slot.csv` 가 든다(반지 둘은 부위 하나) */
    const RARITY_LADDER = ['normal', 'magic', 'rare', 'craft', 'epic', 'legendary', 'unique'];
    const PART_ORDER = [...new Set(deps.equipSlots.map(s => s.part))];
    const orderIn = (list, v) => { const i = list.indexOf(v); return i < 0 ? list.length : i; };
    // 비교 셋 — 등급 · 레벨은 **높은 것이 앞**, 부위는 표 순서가 앞
    const CMP = {
        rarity: (a, b) => orderIn(RARITY_LADDER, b.rarity) - orderIn(RARITY_LADDER, a.rarity),
        ilvl: (a, b) => (b.ilvl ?? 0) - (a.ilvl ?? 0),
        slot: (a, b) => orderIn(PART_ORDER, a.slot) - orderIn(PART_ORDER, b.slot),
    };
    // 고른 기준 다음으로 남은 둘 — 유저가 그 기준 안에서 다음으로 볼 것
    const SORT_KEYS = { rarity: ['rarity', 'ilvl', 'slot'], ilvl: ['ilvl', 'rarity', 'slot'], slot: ['slot', 'rarity', 'ilvl'] };

    /** 보관 한 칸을 줄 세운다 — 순서만 바꾸고 개체 · 개수는 그대로 · 다 같으면 원래 순서(`Array.sort` 는 안정 정렬) · rng 0.
     *  `'bag'` 이면 **부대 `no` 의 인벤토리**(기본 1 · v40) */
    function sortStorage(state, where, key, no = 1) {
        const keys = SORT_KEYS[key];
        if (!keys || (where !== 'bag' && where !== 'stash') || (where === 'bag' && !bagOf(state, no))) return { ok: false, err: 'invalid' };
        const list = where === 'bag' ? bagOf(state, no) : (state.stash ?? []);
        const sorted = list.slice().sort((ua, ub) => {
            const a = state.items[ua], b = state.items[ub];
            if (!a || !b) return 0;
            if (!a.box !== !b.box) return a.box ? -1 : 1;   // 첫 클리어 상자 칸은 맨 앞 — 등급 · 레벨 · 부위가 없다 (R333)
            for (const k of keys) { const d = CMP[k](a, b); if (d) return d; }
            return 0;
        });
        if (where === 'bag') state.bags[no - 1] = sorted; else state.stash = sorted;
        return { ok: true };
    }

    /* ── 자동 장착 [2026-10-22 · R307 · 기준 개정 R313 · **기준 개정 2026-11-18 · R536 — 점수 순** · **R559 — 무기 · 갑옷 칸 1순위 무게** · item_design §6-3 · SCREEN_DESIGN §6 · ADR-0712] — 버튼이 부를 때만 · 고른 영웅 하나 · 부대 `no` 의 인벤토리만 ──
       거르기 = 요구 레벨(`canEquip`) + 직업 어울림(`item.fitsClass`) — 직업 무기군이 물리 ↔ 마법(평타)도 같이 거른다.
       고르기 = **값 순** — 칸마다 후보 중 값이 가장 높은 것을 빈 칸이거나 지금 낀 것보다 높을 때만:
         무기 칸 = 1순위 무게 × **최종 데미지 몫**(`hero.finalDamagePerSec` — 그 무기를 꼈을 때 시트(`heroCombatIf` · 전술 제외 = 착용 델타) · 결투 상대 기준 ÷ 후보 · 지금 낀 무기 중 가장 높은 값) + 옵션 점수 합 [R559]
         갑옷 칸 = 1순위 무게 × 방어력 몫 + 옵션 점수 합 [R559] · 나머지 다섯 칸 = `item.autoEquipScore`(베이스 몫 + 옵션 점수 합 — **그 영웅 레벨 · 직업 갈래로 잰다** · 아이템 레벨 항 없음 · R542)
         **그 영웅에게 안 먹는 줄은 0점**(`skill.equipFit` → `item.autoEquipScore` — 무기 종류 · 타격 종류 · 액티브가 정한다 · 전투가 그 줄을 읽는 문과 같다) —
         무기 칸은 그 후보 무기의 종류로 · 나머지는 무기 칸이 맨 앞이라 고른 뒤의 무기 종류로 잰다.
       무기 칸 값은 다른 칸(치명 · 속도 · 데미지 %)에 따라 달라져 **바뀐 칸이 없을 때까지 일곱 칸을 다시 돈다**(상한 = 인벤토리 길이 + 1 바퀴) — 다시 누르면 그대로 ·
       반지 두 칸은 같은 후보를 나눠 쓴다(앞 칸이 먼저 · 벗은 반지는 뒤 칸의 후보) */
    // 결투 상대 — 결투의 적 영웅 유닛과 같다(`battle` 결투 encounter — **종족 없음** · 일반 등급) · 무기 칸 조건부 % 의 기준 [R559 · 모든 밸런스는 PvP — GAME_DESIGN §1 ·
    //   2026-11-24 R572 — 결투장 영웅은 종족이 없다 · ~~`monsterType: 'Normal'`~~]
    const DUEL_FOE = { monsterType: null, grade: 'normal' };
    function autoEquip(state, heroUid, no = 1) {
        const h = heroById(state, heroUid);
        if (!h || !bagOf(state, no)) return { ok: false, err: 'missing' };
        const before = { ...h.equipped };
        const cands = part => bagOf(state, no).map(u => state.items[u])
            .filter(it => it && !it.box && it.slot === part && !I.canEquip(h, it) && I.fitsClass(it, h.cls));   // 상자 칸은 안 본다 (R328)
        // 그 영웅에게 먹는 것(`skill.equipFit`) — 무기 종류마다 한 번 · 무기 칸은 그 후보 무기의 종류 · 나머지 여섯 칸은 그때 낀 무기의 종류(무기 칸이 맨 앞 · 맨손 = 물리)
        const fits = { physical: SK.equipFit(h, 'physical'), magic: SK.equipFit(h, 'magic') };
        const fitOf = weapon => fits[I.groupOf(weapon)?.damageKind === 'magic' ? 'magic' : 'physical'];
        const W1 = B.auto_equip_primary_weight;
        // 칸 하나의 값 — 무기 칸은 후보 · 지금 낀 무기의 최종 데미지를 먼저 다 재서 가장 높은 값으로 나눈다(가장 센 후보 = 1)
        const valueOf = (part, cur, list) => {
            const fitFor = it => fitOf(part === 'weapon' ? it : state.items[h.equipped.weapon]);
            if (part !== 'weapon') return it => I.autoEquipScore(it, fitFor(it), h.level, h.cls, part === 'armor' ? W1 : undefined);
            const dps = new Map([cur, ...list].filter(Boolean).map(it => [it.uid, H.finalDamagePerSec(heroCombatIf(state, h, it.uid, []), fitFor(it).hits, DUEL_FOE)]));
            const top = Math.max(0, ...dps.values());
            return it => W1 * (top > 0 ? dps.get(it.uid) / top : 0) + I.autoEquipScore(it, fitFor(it), h.level, h.cls, 0);
        };
        const passMax = bagOf(state, no).length + 1;
        for (let pass = 0, moved = true; moved && pass < passMax; pass++) {
            moved = false;
            for (const { id: pos, part } of deps.equipSlots) {
                const cur = h.equipped[pos] ? state.items[h.equipped[pos]] : null;
                const list = cands(part), val = valueOf(part, cur, list);
                let best = null, top = cur ? val(cur) : -Infinity;
                for (const it of list) {
                    const v = val(it);
                    if (v > top) { best = it; top = v; }                   // 같으면 인벤토리 앞의 것 · 지금 낀 것과 같으면 안 바꾼다
                }
                if (best && equip(state, h.uid, best.uid, pos).ok) moved = true;
            }
        }
        // 누르기 전과 달라진 칸만 · `back` = 누르기 전에 그 칸에 있던 것
        const changes = deps.equipSlots.filter(({ id }) => h.equipped[id] !== before[id])
            .map(({ id }) => ({ position: id, item: h.equipped[id], back: before[id] ? [before[id]] : [] }));
        return { ok: true, changes };
    }

    /**
     * 자물쇠 하나를 켜고 끈다 [2026-09-21 · ADR-0185] — 잠긴 아이템은 `salvage`·`shopSell` 이 `locked` 로 거절한다.
     * 보관 두 칸(가방 · 창고)에 있는 것만 잠근다 — 착용 중인 것은 어차피 분해되지 않는다.
     * **끄면 필드를 지운다** — `locked: false` 를 남기면 세이브에 안 쓰는 값이 개체마다 쌓인다.
     * 여러 개는 호출하는 쪽이 고른 만큼 부른다 (일괄 함수를 따로 두지 않는다).
     */
    function setItemLock(state, itemUid, on) {
        const it = state.items[itemUid];
        if (!it || !holderOf(state, itemUid)) return { ok: false, err: 'missing' };
        if (on) it.locked = true; else delete it.locked;
        return { ok: true, locked: !!it.locked };
    }

    /**
     * 첫 클리어 상자 하나를 깐다 [2026-10-23 · R328 · 개정 2026-10-24 · R333 · R349 · base_expedition_design §1-6] — **그 영웅에 맞는 장비 한 점**을
     * **그 영웅의 레벨**로 그 순간 굴린다(소비 순서 INTERFACE §5-2 · 희귀도 = 상자 등급이 연 두 희귀도 — `BOX_TIERS`). 장비는 상자가 있던 보관 줄에 든다 —
     * 마지막 하나면 **그 칸 그대로** · 아니면 `n − 1` 하고 끝 칸(차 있으면 거절). 거절은 회차(`counters.box`)를 안 올린다
     */
    function openBox(state, itemUid, heroUid) {
        const it = state.items[itemUid], h = heroById(state, heroUid);
        const from = it?.box ? holderOf(state, itemUid) : null;
        if (!from || !h) return { ok: false, err: 'missing' };
        const list = from === 'bag' ? state.bags[bagNoOf(state, itemUid) - 1] : state.stash;
        const last = it.box.n <= 1;
        if (!last && list.length >= capOf(state, from)) return { ok: false, err: from === 'bag' ? 'bagFull' : 'stashFull' };
        state.counters.box = (state.counters.box ?? 0) + 1;
        const r = makeRng(seedOf(state, BOX_OPEN_SALT, state.counters.box));
        let fix;
        if (it.box.kind === 'weapon') {
            // 무기군 1 — 그 직업의 본편 무기군(없으면 본편 무기군 전부) · 하나여도 1회
            const own = I.groupsFor(h.cls);
            const groups = own.length ? own : I.basesAt('weapon', 1);
            fix = { slots: ['weapon'], weaponGroup: groups[Math.floor(r() * groups.length)].id };
        } else {
            // 부위 1 → 베이스 1 — 그 레벨의 티어 베이스 중 그 직업 갈래(맞는 것이 없으면 전부) · 하나여도 1회
            const part = BOX_ARMOR[Math.floor(r() * BOX_ARMOR.length)];
            const all = I.basesAt(part, h.level);
            const fit = all.filter(b => I.fitsClass({ slot: part, group: b.group }, h.cls));
            const pool = fit.length ? fit : all;
            fix = { slots: [part], itemBase: pool[Math.floor(r() * pool.length)].id };
        }
        // 희귀도 1 — 등급의 아래 · 위 희귀도 둘만 · 위 희귀도 비율 = balance.csv:box_upper_pct_<tier> (R349)
        const [lo, hi] = BOX_TIERS[it.box.tier], up = B[`box_upper_pct_${it.box.tier}`];
        const made = addItem(state, I.rollGear(r, { ...fix, ilvl: h.level, rarityWeights: { [lo]: 1 - up, [hi]: up } })[0]);
        if (last) { list[list.indexOf(itemUid)] = made.uid; delete state.items[itemUid]; }
        else { it.box.n -= 1; list.push(made.uid); }
        return { ok: true, item: made.uid, left: last ? 0 : it.box.n };
    }

    /** 우편 한 통을 받는다 [2026-10-23 · R328 · 개정 2026-10-24 · R333 · R349] — 그 우편의 부대 인벤토리로(없는 번호면 편성 1) · 같은 종류 · 같은 등급 칸에 겹치고 없으면 끝에 새 칸 ·
     *  새 칸이 없으면 `bagFull` · rng 0 */
    function claimMail(state, id) {
        const at = (state.mail ?? []).findIndex(m => m.id === id);
        if (at < 0) return { ok: false, err: 'missing' };
        const m = state.mail[at];
        const no = bagOf(state, m.no) ? m.no : 1;
        if (!putBox(state, bagOf(state, no), m.kind, m.tier, capOf(state, 'bag'))) return { ok: false, err: 'bagFull' };
        state.mail.splice(at, 1);
        return { ok: true, no };
    }

    /** 우편을 오래된 것부터 **들어가는 만큼** 받는다 — 인벤토리가 찬 우편은 남는다 · `n` = 받은 수 · `left` = 남은 수 · rng 0 */
    function claimAllMail(state) {
        let n = 0;
        for (const { id } of (state.mail ?? []).slice()) if (claimMail(state, id).ok) n++;
        return { ok: true, n, left: (state.mail ?? []).length };
    }

    /* ── 자동 분해 (item_design §6-5 · R125 · **2026-10-22 개편 R316** — 부대마다 · **2026-11-16 R509** — 등급 줄 · 단어 칸) ──
       **보존 = 레벨 조건(섰으면) 그리고 그 칸이 보존**이다(교집합 · 사용자 「보존을 중심으로 … 교집합」) — [베이스] 칸(일반)은 베이스 옵션이 부대 문턱 이상이면 보존 ·
       [단어] 칸(매직 ~ 레전더리)은 메인 줄 단어의 자리(`I.wordRanks` — 위부터)가 단어 문턱 안인 줄이 「하나라도 / 모두」면 보존.
       줄에 없는 등급(유니크 · 크래프트)은 **언제나 보존**(옛 레벨 선이 이들도 녹이던 고장이 여기서 닫힌다).
       새 드롭은 `settleRound` 가 적재 전에 **나간 부대의 규칙**으로 본다. 이미 가진 것은 `applyAutoSalvage` 를 부를 때만 · rng 0 */

    /** 그 편성 영웅의 가장 낮은 레벨 — 레벨 조건의 기준 · 빈 편성이면 null (R316 — 가장 약한 영웅도 못 쓸 것만 녹는다) */
    const partyMinLevel = (state, no) => {
        const lvs = (state.presets?.[no - 1]?.party ?? []).map(u => heroById(state, u)?.level).filter(Number.isInteger);
        return lvs.length ? Math.min(...lvs) : null;
    };
    /** 부대 규칙의 베이스 문턱 · 단어 문턱 — 규칙에 없으면(null) CSV 기본값 (R509) */
    const baseOf = rule => rule.base ?? B.auto_salvage_base_default;
    const wordOf = rule => rule.word ?? { rank: B.auto_salvage_word_rank_default, all: B.auto_salvage_word_all_default === 1 };
    const EPS = 1e-9;   // 문턱 비교 — 굴린 값과 문턱이 둘 다 반올림된 비율이라 같은 값이 부동소수로 갈리지 않게
    /** 보존하나 — 부대 `no` 의 규칙으로 아이템 `it` 을 본다 (INTERFACE §2-7 `salvageView`) */
    const salvageKeeps = (state, no, it) => {
        if (!SALVAGE_ROWS.includes(it.rarity)) return true;
        const rule = salvageRuleOf(state, no) ?? emptyRule();
        const minLv = partyMinLevel(state, no);
        if (rule.lvGap !== null && minLv !== null && it.ilvl < minLv + rule.lvGap) return false;
        const mode = rule.cells[it.rarity] ?? 'keep';
        if (mode === 'salvage') return false;
        if (mode === 'base') { const v = I.baseRoll(it); return v === null || v >= baseOf(rule) - EPS; }
        if (mode === 'word') {
            const w = wordOf(rule), ranks = I.wordRanks(it);
            if (!ranks.length) return true;                       // 메인 줄이 없다 — 남기는 쪽
            const good = ranks.filter(r => r <= w.rank).length;
            return w.all ? good === ranks.length : good > 0;
        }
        return true;
    };
    /** 최근 분해 기록에 사본을 남긴다 — 최신이 앞 · 길이 상한에서 뒤를 버린다 (드롭 순간의 자동 분해 · 넘침만 · R316) */
    const logSalvaged = (state, no, it) => {
        const log = state.salvageLogs?.[no - 1];
        if (!log) return;
        log.unshift(clone(it));
        if (log.length > B.auto_salvage_log_max) log.length = B.auto_salvage_log_max;
    };

    /** 부대 `no` 의 규칙을 화면이 그리는 모양으로 — 상태를 안 바꾼다 · 없는 번호면 null (INTERFACE §2-7) */
    function salvageView(state, no) {
        const rule = salvageRuleOf(state, no);
        if (!rule) return null;
        const minLv = partyMinLevel(state, no);
        return {
            no, minLv, lvGap: rule.lvGap,
            keepFrom: rule.lvGap !== null && minLv !== null ? minLv + rule.lvGap : null,
            rows: SALVAGE_ROWS.map(r => ({ rarity: r, mode: rule.cells[r] ?? 'keep', modes: modesOf(r).slice() })),
            base: baseOf(rule), baseMax: SALVAGE_BASE_MAX,
            word: { ...wordOf(rule) },
            on: rule.lvGap !== null || Object.keys(rule.cells).length > 0,
            slots: (state.salvageSlots ?? []).map((r, i) => ({ slot: i + 1, empty: !r })),
            log: (state.salvageLogs?.[no - 1] ?? []).slice(),
        };
    }

    /** 칸 하나 — 누르는 즉시 그 부대의 다음 드롭부터 먹는다(가방의 것은 그대로) · 규칙 고치기는 건물이 막지 않는다 — 드롭에 도는 것은 창고 r3(`auto_salvage`)부터 (R140 · 등급 줄 R509 · R571) */
    function setSalvageCell(state, no, rarity, mode) {
        const rule = salvageRuleOf(state, no);
        if (!rule || !SALVAGE_ROWS.includes(rarity) || !modesOf(rarity).includes(mode)) return { ok: false, err: 'invalid' };
        if (mode === 'keep') delete rule.cells[rarity]; else rule.cells[rarity] = mode;
        return { ok: true };
    }
    /** 일반 칸의 베이스 문턱 — 부대에 하나 · 비율 · 0 ~ 베이스 옵션 위끝 · 소수 둘째 자리(= %의 정수)로 박는다 (R509 — 부위마다였던 것을 하나로) */
    function setSalvageBase(state, no, v) {
        const rule = salvageRuleOf(state, no);
        if (!rule || !Number.isFinite(v)) return { ok: false, err: 'invalid' };
        const pct = Math.round(v * 100) / 100;   // 비율 → % 의 정수 자리 — 버튼이 0.1 · 0.01 을 더해 생긴 부동소수 꼬리를 지운다
        if (pct < 0 || pct > SALVAGE_BASE_MAX + EPS) return { ok: false, err: 'invalid' };
        rule.base = pct;
        return { ok: true };
    }
    /** 매직 ~ 레전더리 칸의 단어 문턱 — `rank` 1(위) · 2(가운데 이상) × `all`(메인 줄 모두 · 아니면 하나라도) (R509 · item_design §6-5 「단어」) */
    function setSalvageWord(state, no, rank, all) {
        const rule = salvageRuleOf(state, no);
        if (!rule || !WORD_RANKS.includes(rank) || typeof all !== 'boolean') return { ok: false, err: 'invalid' };
        rule.word = { rank, all };
        return { ok: true };
    }
    /** 레벨 조건 — `null`(안 봄) · −만렙 ~ 0 정수. 보존 = 아이템 레벨 ≥ 그 편성 영웅의 가장 낮은 레벨 + gap */
    function setSalvageLevel(state, no, gap) {
        const rule = salvageRuleOf(state, no);
        if (!rule || !(gap === null || (Number.isInteger(gap) && gap <= 0 && gap >= -B.hero_level_cap))) return { ok: false, err: 'invalid' };
        rule.lvGap = gap;
        return { ok: true };
    }
    const slotOk = (state, slot) => Number.isInteger(slot) && slot >= 1 && slot <= (state.salvageSlots?.length ?? 0);
    /** 프리셋 칸에 저장 — 부대 `no` 의 규칙 **사본**을 덮어쓴다(가리키지 않는다 · 사용자 「불러오기 느낌으로 복사」) */
    function saveSalvageSlot(state, no, slot) {
        const rule = salvageRuleOf(state, no);
        if (!rule || !slotOk(state, slot)) return { ok: false, err: 'invalid' };
        state.salvageSlots[slot - 1] = clone(rule);
        return { ok: true };
    }
    /** 프리셋 칸에서 불러오기 — 칸의 사본을 부대 `no` 에 덮어쓴다 · 뒤에 칸을 고쳐도 부대는 그대로 */
    function loadSalvageSlot(state, no, slot) {
        if (!salvageRuleOf(state, no) || !slotOk(state, slot)) return { ok: false, err: 'invalid' };
        const src = state.salvageSlots[slot - 1];
        if (!src) return { ok: false, err: 'empty' };
        state.salvageRules[no - 1] = fitRule(clone(src));
        return { ok: true };
    }

    // [지금 가방에 적용]이 갈 것 — **부대 `no` 의 인벤토리만**(창고는 옮겨 둔 것이 곧 「남긴다」 · 다른 부대의 것은 안 보이는 칸이다 · v40) · 잠근 것 제외 · 그 부대의 규칙으로
    const autoTargets = (state, no) =>
        (bagOf(state, no) ?? []).map(u => state.items[u]).filter(it => it && !it.locked && !it.box && !salvageKeeps(state, no, it));   // 상자 칸은 안 녹는다 (R328)

    /** 지금 적용하면 갈릴 개수 · 가루 · 재료 묶음(`mats` — 가루 포함 · R373) · uid(가방 순서) — 창이 이 숫자와 그림을 보여 준다. 상태를 안 바꾼다 */
    function autoSalvagePreview(state, no = 1) {
        return salvagePreview(state, autoTargets(state, no).map(it => it.uid));
    }
    function salvagePreview(state, uids) {
        const list = [...new Set(uids ?? [])].map(uid => state.items[uid]).filter(it => it && !it.box && !it.locked && holderOf(state, it.uid));
        return { n: list.length, dust: list.reduce((a, it) => a + salvageYield(state, it).dust, 0), mats: list.reduce((a, it) => tallySalvage(a, salvageYield(state, it)), {}), uids: list.map(it => it.uid) };
    }

    /** 부대 `no` 의 인벤토리에서 그 부대 규칙이 보존하지 않는 것을 분해한다 — `salvage` 를 그대로 부르므로 반환량 · 거절 규칙이 같다 · 기록에는 안 남긴다(손으로 누른 분해) ·
     *  알아서 분해가 안 열렸으면(창고 r3 · `auto_salvage`) `unbuilt` — 손 분해 · 일괄 분해(`salvage`)는 처음부터 (2026-11-24 · R571) */
    function applyAutoSalvage(state, no = 1) {
        if (!hasFeature(state, 'auto_salvage')) return { ok: false, err: 'unbuilt' };
        let n = 0, dust = 0;
        const mats = {};
        for (const it of autoTargets(state, no)) {
            const r = salvage(state, it.uid);
            if (r.ok) { n++; dust += r.dust; tallySalvage(mats, r); }
        }
        return { ok: true, n, dust, mats };
    }

    /* ── 강화 (item_design §7-2 — R25 · 개정 2026-09-15 R95 · 2026-10-14 R253 성공 확률) ── */

    /**
     * 강화 화면 상태 한 덩어리 — **판정을 여기서 다 낸다** (`tavernState`·`masteryState` 와 같은 규칙).
     * `upgradeable` = 베이스 능력치가 있는 부위인가 — 목걸이 · 반지는 강화 대상이 아니다(`cost` 도 null).
     * 얼마가 나가고 무엇이 걸려 있는지를 화면이 계산하지 않는다. ~~optionAt~~ 은 옵션 계단과 함께 퇴역 (R95)
     * `chance` = 다음 단계의 성공 확률(비율 · `upgrade_chance.csv`) — 누르기 전에 보인다 [2026-10-14 · R253]. `cost` 가 null 이면 null
     * `next` = 한 단계 올린 뒤의 베이스 값 미리보기 [2026-10-12 · SCREEN_DESIGN §8-2 「지금 → 다음」] — `up + 1` **사본**에 툴팁과 같은 함수를 부른다(아이템은 안 바뀐다).
     *   올릴 수 없으면(`cost` null — 상한 · 목걸이 · 반지) null
     * `slots` = 화면이 그리는 눈금 칸 수 — [balance.csv:equip_upgrade_slots] · 상한이 더 크면 상한 · `max` 너머 칸은 잠긴 칸이다 [2026-10-30 · SCREEN_DESIGN §8-2 · ADR-0968]
     */
    /**
     * 강화 한 단계의 재료 [2026-10-29 · R373 · item_design §5-1] — 부위 재료(`make_recipe.csv:mat` 줄의 뿌리 = 최하급 · 무기 철광석 · 방어구 목재) + 가루 ·
     *   개수 = (base + step × 지금 단계) × 아이템 레벨 구간 수 ([balance.csv:equip_upgrade_mat_base] · `_step` · 가루는 `equip_upgrade_dust_*` · 구간 폭 `equip_upgrade_mat_ilvl_band` · 2026-11-02 R419) · 0 개인 칸은 안 든다 · `[{id, need, have}]`
     */
    const upgradeMatsOf = (state, it) => {
        const up = it.up ?? 0, mats = state.materials ?? {}, bands = 1 + Math.floor((it.ilvl - 1) / B.equip_upgrade_mat_ilvl_band);
        const want = [[recipes[it.slot]?.mat ?? null, (B.equip_upgrade_mat_base + B.equip_upgrade_mat_step * up) * bands],
            [DUST_ID, (B.equip_upgrade_dust_base + B.equip_upgrade_dust_step * up) * bands]];
        return want.filter(([id, n]) => id && n > 0).map(([id, need]) => ({ id, need, have: mats[id] ?? 0 }));
    };
    /* ~~`triesOf` — 장비마다 강화 횟수(R499)~~ 는 2026-11-17 퇴역 [R530 · item_design §7-2 — 구간 셋] — 옛 세이브의 `item.tries` 는 안 읽고 그대로 둔다(버전 무변경) */
    function upgradeState(state, itemUid) {
        const it = state.items[itemUid];
        if (!it || it.box) return null;   // 첫 클리어 상자 칸은 강화 대상이 아니다 (R328)
        const up = it.up ?? 0, max = limitsOf(state).upgrade, cost = I.upgradeCost(it, max);
        const open = hasFeature(state, 'upgrade_item');   // 대장간이 연다 (R137)
        const peek = cost == null ? null : { ...it, up: up + 1 };
        // `mats` = 다음 단계의 재료(부위 재료 · 가루 — R373) · 올릴 수 없으면 빈 줄
        const mats = cost == null ? [] : upgradeMatsOf(state, it);
        const o = upgradeOdds(it, max), peekG = peek && { ...peek, great: (it.great ?? 0) + 1 };
        return {
            // `chance` = 본 확률 + 달구기 몫(끝 1) · `baseChance` = 손질 전(단계 확률 × 등급 배수) · `greatChance` = 대성공 비율 · `temper` = 손질 덩어리(올릴 수 없으면 null) [2026-11-14 · R486 · 2026-11-15 · R505]
            //   강등 · 파괴 [2026-11-17 · R530] — `baseDown` · `baseDestroy` = 막기 전(표 값을 성공 뒤로 자른 값) · `guardChance` = 담금질 몫 · `downChance` · `destroyChance` = 막기를 뺀 실제 · `failChance` = 나머지(막힌 몫 포함)
            up, max, slots: Math.max(B.equip_upgrade_slots, max), cost, mats, chance: o.chance, baseChance: o.base, greatChance: o.great,
            baseDown: o.baseDown, baseDestroy: o.baseDestroy, guardChance: o.guard, downChance: o.down, destroyChance: o.destroy, failChance: o.fail,
            temper: cost == null ? null : temperOf(state, it), gold: state.resources.gold, open,
            upgradeable: I.upgradeable(it),
            canUpgrade: open && cost != null && state.resources.gold >= cost && mats.every(m => m.have >= m.need),
            next: peek && { up: peek.up, dmg: I.weaponDamageFixed(peek), imp: I.implicitFixed(peek), greatDmg: I.weaponDamageFixed(peekG), greatImp: I.implicitFixed(peekG) },
        };
    }

    /**
     * 강화 1단계 — 골드 · 재료(부위 재료 · 가루 — R373)를 내고 **굴려서** 성공하면 `up` 을 올린다. 거절은 `missing` → `sealed` → `unbuilt`(대장간을 안 지었다 · R137) → `noBase` → `maxUp` → `gold` → `materials` 순으로 본다
     *   (~~`tries` 남은 횟수 0 · R499~~ 2026-11-17 R530 퇴역).
     * 거절이면 아무것도 안 바뀐다(스트림도 안 연다).
     * **가방·착용을 가리지 않는다** — 소유물에 하는 일이지 자리에 하는 일이 아니다(분해와 갈리는 지점).
     * **결과는 구간이 정한다** [2026-10-14 사용자 · R253 · **2026-11-17 구간 셋 · R530** · item_design §7-2] — 실패면 비용만 나가고 `up` 그대로 · 강등이면 한 단계 아래(`item.downgrade`) ·
     *   파괴면 그 자리에서 분해(`shatter`) · 담금질이 막으면 실패로 끝난다. 반환의 `up` 은 굴린 **뒤**의 단계다(파괴면 깨지기 전 단계).
     * rng = `deriveSeed(seed ^ 0xF0C5, counters.upgrade)` 선증가 · **언제나 1회**(확률 1 인 단계도) — 회차 번호가 결과를 정해 새로고침으로 되굴릴 수 없다.
     *   ~~솔트 0xF0C3~~ 은 R95 퇴역 스트림이라 재사용하지 않는다 (INTERFACE §5-1)
     */
    function upgradeItem(state, itemUid) {
        const it = state.items[itemUid];
        if (!it) return { ok: false, err: 'missing' };
        if (it.box) return { ok: false, err: 'sealed' };   // 첫 클리어 상자 칸 (R328)
        if (!hasFeature(state, 'upgrade_item')) return { ok: false, err: 'unbuilt' };
        if (!I.upgradeable(it)) return { ok: false, err: 'noBase' };
        const max = limitsOf(state).upgrade, cost = I.upgradeCost(it, max);
        if (cost == null) return { ok: false, err: 'maxUp' };
        if (state.resources.gold < cost) return { ok: false, err: 'gold' };
        const mats = upgradeMatsOf(state, it);
        if (mats.some(m => m.have < m.need)) return { ok: false, err: 'materials' };
        const o = upgradeOdds(it, max);
        state.resources.gold -= cost;
        for (const m of mats) state.materials[m.id] -= m.need;
        commissionNote(state, 'upgrade', { to: (it.up ?? 0) + 1 });   // 의뢰 「강화」 — 시도마다 · 성패 무관 (R457)
        state.counters.upgrade = (state.counters.upgrade ?? 0) + 1;
        // 숫자 하나를 숫자 줄 [성공 | 위험 | 실패] 에 놓는다 — 대성공(`u < chance × great`) · 성공(`u < chance`) · 위험 칸(`u < chance + 위험` — 그 안의 자리 < guard 면 막힘 ·
        //   아니면 강등 또는 파괴 · 한 단계에 둘이 함께 서지 않는다) · 실패 — 소비 1회 그대로 [2026-11-15 · R505 · 2026-11-17 · R530]
        const u = makeRng(seedOf(state, 0xF0C5, state.counters.upgrade))();
        const risk = o.baseDown + o.baseDestroy;
        const success = u < o.chance, great = u < o.chance * o.great;
        const hit = !success && u < o.chance + risk;
        const guarded = hit && (u - o.chance) / risk < o.guard;
        const down = hit && !guarded && o.baseDown > 0, destroyed = hit && !guarded && o.baseDestroy > 0;
        delete it.temper;   // 붙은 손질은 이 한 번에 쓰이고 사라진다 — 성공이든 실패든 (2026-11-14 · R486)
        let up = it.up ?? 0, salvage = null;
        if (success) up = I.upgrade(it, great).up;
        else if (down) up = I.downgrade(it).up;
        else if (destroyed) salvage = shatter(state, it);
        return { ok: true, up, cost, success, great, down, destroyed, guarded, salvage, temper: o.pend };
    }
    /**
     * 강화 파괴 — **그 자리에서 분해** [2026-11-17 · R530 · item_design §7-2]. 보관 줄(인벤토리 · 창고)에서 빼거나 끼고 있던 영웅의 칸을 비우고 `items` 에서 지운 뒤
     *   분해 산출(`salvageYield` — 가루 + 부위 재료)을 지갑에 더한다 · 잠금은 안 본다(강화는 플레이어가 고른 판이다) · 의뢰 「재료」는 센다(`gainSalvage`) ·
     *   「분해」는 안 센다(플레이어가 분해한 것이 아니다) · rng 0 · `{dust, mat}` 을 낸다
     */
    function shatter(state, it) {
        const y = salvageYield(state, it);
        if (holderOf(state, it.uid)) dropFrom(state, it.uid);
        for (const h of state.heroes) for (const [p, u] of Object.entries(h.equipped)) if (u === it.uid) h.equipped[p] = null;
        delete state.items[it.uid];
        gainSalvage(state, y);
        return { dust: y.dust, mat: y.mat };
    }

    /* ── 손질 (item_design §7-2 — 2026-11-14 · R486 담금질 · **2026-11-15 · R505 손질 셋** · 강화 칸 가운데) ── */

    /**
     * 붙은 손질 `{act, effect, v}` 또는 null — 아이템의 `temper` = `{act, v}` · 옛 세이브의 숫자(11-14 담금질 몫)는 확률을 미는 손질(`chance`)의 몫으로 읽는다 ·
     *   없는 손질 · 망가진 값은 null (버전 무변경 — INTERFACE §4) · **막기(`guard`)는 그 손질 표의 맨 위 값에서 자른다** — 옛 세이브에 붙어 있던 담금질의 `v` 는
     *   옛 횟수 보존 몫이라 막기로는 너무 크다(2026-11-17 · R530)
     */
    const pendingOf = it => {
        const t = it?.temper;
        if (Number.isFinite(t)) {
            const a = TEMPER_BY_EFFECT.get('chance');
            return a && t > 0 ? { act: a.id, effect: 'chance', v: Math.min(t, 1), lab: false } : null;
        }
        const a = t && typeof t === 'object' ? TEMPER.get(t.act) : null;
        if (!(a && Number.isFinite(t.v) && t.v > 0)) return null;
        const top = a.effect === 'guard' ? Math.max(...a.tiers.values()) : 1;
        // `lab` = 연구소 대장간 줄이 붙였다 — 손 담금질이 덮어쓴다 (2026-11-29 · R612 · PLAN_lab_stats D6)
        return { act: a.id, effect: a.effect, v: Math.min(t.v, top), lab: t.lab === true };
    };
    /**
     * 다음 강화 한 번의 확률 [2026-11-15 · R505 · **2026-11-17 강등 · 파괴 · R530**] — `base` = 본 확률(단계 확률 × 등급 배수 · `item.upgradeChance`) · `chance` = base + 달구기 몫 ·
     *   `great` = 성공 중 대성공 비율(`[balance.csv:equip_upgrade_great_chance]` + 덧대기 몫) · `guard` = 강등 · 파괴를 막을 확률(담금질 몫 · 없으면 0) · 끝 1 ·
     *   `baseDown` · `baseDestroy` = 막기 전 강등 · 파괴(`item.upgradeRisk` — 숫자 줄에서 성공 바로 뒤라 `1 − chance` 에서 자른다) ·
     *   `down` · `destroy` = 막기를 뺀 실제 · `fail` = 나머지(막힌 몫 포함) · 올릴 수 없으면(본 확률 null) 모두 null · `pend` = 붙은 손질 — `upgradeState` 와 `upgradeItem` 이 같은 값을 읽는다
     */
    function upgradeOdds(it, max) {
        const base = I.upgradeChance(it, max), pend = pendingOf(it);
        if (base == null) return { base, chance: null, great: null, guard: null, baseDown: null, baseDestroy: null, down: null, destroy: null, fail: null, pend };
        const pv = eff => (pend?.effect === eff ? pend.v : 0);
        const chance = Math.min(1, base + pv('chance')), risk = I.upgradeRisk(it, max), room = 1 - chance;
        const baseDown = Math.min(risk.down, room), baseDestroy = Math.min(risk.destroy, room - baseDown), guard = Math.min(1, pv('guard'));
        const down = baseDown * (1 - guard), destroy = baseDestroy * (1 - guard);
        return { base, pend, chance, great: Math.min(1, B.equip_upgrade_great_chance + pv('great')), guard, baseDown, baseDestroy, down, destroy, fail: Math.max(0, 1 - chance - down - destroy) };
    }
    /**
     * 그 장비의 손질 재료 단계 [2026-11-16 · R511 · item_design §7-2 — 플레이어가 안 고른다] = 아이템 레벨 구간(강화 재료 개수와 같은 구간 ·
     *   `[balance.csv:equip_upgrade_mat_ilvl_band]`) + 등급 가산 `[balance.csv:equip_temper_tier_<rarity>]`(키가 없으면 0) · 1 아래로 안 간다
     */
    const temperTierOf = it => {
        const add = B[`equip_temper_tier_${it.rarity}`];
        return Math.max(1, 1 + Math.floor((it.ilvl - 1) / B.equip_upgrade_mat_ilvl_band) + (Number.isFinite(add) ? add : 0));
    };
    /**
     * 손질 하나의 판돈 `{tier, id, need, have, v}` 또는 null — 그 손질 **재료 줄**(사다리)에서 장비가 정한 단계(`temperTierOf`) 이하로
     *   그 손질 행이 있는 **가장 위 단계**(맨 위에서 멈춘다 · R511). `need` = 그 강화가 먹는 부위 재료 개수(`upgradeMatsOf`) — 어느 재료를 내든 같은 개수
     *   (item_design §7-2) · 부위 재료가 없으면 null
     */
    function temperStake(state, it, a) {
        const root = recipes[it.slot]?.mat ?? null;
        const need = upgradeMatsOf(state, it).find(m => m.id === root)?.need ?? 0;
        if (!root || !(need > 0)) return null;
        const post = MAT_LADDER.find(x => x.id === a.mat)?.post, want = temperTierOf(it);
        const x = MAT_LADDER.filter(y => y.post === post && a.tiers.has(y.tier) && y.tier <= want).at(-1);
        return x ? { tier: x.tier, id: x.id, need, have: (state.materials ?? {})[x.id] ?? 0, v: a.tiers.get(x.tier) } : null;
    }
    /** 다음 도전에 강등 · 파괴가 없나(안전 구간) — 표 그대로(`item.upgradeRisk`)를 본다 · 막기 손질(담금질)이 막을 것이 없다 [2026-11-17 · R530] · 올릴 수 없으면 true */
    const riskless = (state, it) => {
        const r = I.upgradeRisk(it, limitsOf(state).upgrade);
        return !r || !(r.down > 0 || r.destroy > 0);
    };
    /** 강화 칸의 손질 덩어리 — `pending` = 붙은 손질 · `canTemper` = 열렸고 · 붙은 손질이 없나 · `tier` = 장비가 정한 단계 · `actions` = 손질 셋(`temper_action.csv` 순)과 판돈 하나씩 ·
     *  `noRisk` = 막기 손질인데 다음 도전에 강등 · 파괴가 없다(`temperItem` 이 `noRisk` 로 거절한다 · R530) */
    /** 담금질 하나를 여는 켜기 — 막기 = `temper_guard` · 달구기 · 덧대기 = `temper` (둘 다 대장간 r4 · 2026-11-24 · R571 — 옛 막기 r5 · 나머지는 강화 문) */
    const temperDoor = a => (a.effect === 'guard' ? 'temper_guard' : 'temper');
    function temperOf(state, it) {
        const pending = pendingOf(it), safe = riskless(state, it);
        // `door` = 그 담금질을 여는 켜기 · `locked` = 그 켜기가 안 열렸다(잠긴 자리가 말할 건물 — `needOf(door)`) · `open` = 하나라도 열렸다
        const actions = [...TEMPER.values()].map(a => ({ id: a.id, effect: a.effect, mat: a.mat, stake: temperStake(state, it, a), noRisk: a.effect === 'guard' && safe,
            door: temperDoor(a), locked: !hasFeature(state, temperDoor(a)) }));
        const open = actions.some(a => !a.locked);
        // 줄이 붙인 담금질(`pending.lab`)은 손 담금질이 덮어쓴다 (2026-11-29 · R612 · PLAN_lab_stats D6)
        return { open, pending, canTemper: open && (!pending || pending.lab), tier: temperTierOf(it), actions };
    }
    /**
     * 손질 1회 — 고른 손질 재료 줄의 **장비가 정한 단계**(`temperStake` · R511)를 내고 그 아이템의 **다음 강화 한 번**에 손질을 붙인다(`item.temper = {act, v}`).
     * 거절은 `missing` → `sealed` → `unbuilt`(담금질 켜기가 하나도 안 열렸다 · 대장간 r4) → `noBase` → `maxUp` → `tempered` → `action` → `unbuilt`(그 담금질의 켜기 — `temperDoor` · R571) →
     *   `noRisk`(막기 손질인데 강등 · 파괴가 없다 · R530) → `tier` → `materials` 순 ·
     *   거절이면 아무것도 안 바뀐다(~~`tries` 남은 강화 횟수 0 · R499~~ 2026-11-17 R530 퇴역).
     * **굴리지 않는다** — 몫은 단계가 정한다(`temper_action.csv` · ~~결과표 가중치 · 릴 그림~~ 11-15 퇴역) · 골드는 안 낸다 · 의뢰 「강화」는 안 센다
     */
    function temperItem(state, itemUid, act) {
        const it = state.items[itemUid];
        if (!it) return { ok: false, err: 'missing' };
        if (it.box) return { ok: false, err: 'sealed' };
        if (!hasFeature(state, 'temper') && !hasFeature(state, 'temper_guard')) return { ok: false, err: 'unbuilt' };   // 담금질 — 대장간 r4 (R571 · 옛 강화 문 `upgrade_item`)
        if (!I.upgradeable(it)) return { ok: false, err: 'noBase' };
        if (I.upgradeCost(it, limitsOf(state).upgrade) == null) return { ok: false, err: 'maxUp' };
        // 손으로 붙인 것만 거절 — 연구소 대장간 줄이 붙인 것(`lab`)은 그 자리에 새 손 담금질을 덮어쓴다(판돈은 그대로 · 2026-11-29 · R612 · PLAN_lab_stats D6)
        if (pendingOf(it) && !pendingOf(it).lab) return { ok: false, err: 'tempered' };
        const a = TEMPER.get(act);
        if (!a) return { ok: false, err: 'action' };
        if (!hasFeature(state, temperDoor(a))) return { ok: false, err: 'unbuilt' };   // 그 담금질의 켜기 — 달구기 · 덧대기 `temper` · 막기 `temper_guard` (2026-11-24 · R571)
        if (a.effect === 'guard' && riskless(state, it)) return { ok: false, err: 'noRisk' };   // 안전 구간에는 막을 것이 없다 (R530)
        const stake = temperStake(state, it, a);
        if (!stake) return { ok: false, err: 'tier' };
        if (stake.have < stake.need) return { ok: false, err: 'materials' };
        state.materials[stake.id] -= stake.need;
        it.temper = { act: a.id, v: stake.v };
        return { ok: true, act: a.id, effect: a.effect, tier: stake.tier, v: stake.v };
    }

    /* ── 인챈트 (item_design §8 — 2026-11-19 · R553 · 대장간 강화 옆 · INTERFACE §2-7) ── */

    /** 그 아이템의 인챈트 줄 `{i, a}` 또는 null — `ench` 가 선 첫 줄(장비 하나에 하나 · 맨 뒤) */
    const enchantLineOf = it => {
        const i = (it?.affixes ?? []).findIndex(a => a?.ench);
        return i >= 0 ? { i, a: it.affixes[i] } : null;
    };
    /** 고르기 대기 줄(`item.enchPend`) — 접사 꼴이 아니면 null(망가진 값은 없는 것으로 읽는다 · 버전 무변경) */
    const enchantPendOf = it => (it?.enchPend && typeof it.enchPend === 'object' && typeof it.enchPend.stat === 'string' ? it.enchPend : null);

    /**
     * 인챈트 칸 상태 한 덩어리 — **판정을 여기서 다 낸다**(`upgradeState` 와 같은 규칙) · 없는 아이템 · 상자 칸은 null.
     * `eligible` = 레어 이상 · 계열표가 있다(`item.enchantable`) · `open` = 대장간(강화와 같은 문 `upgrade_item`) · `cost` = `{gold, dust}`(대상이 아니면 null) ·
     * `gold` · `dust` = 가진 골드 · 최하급 가루 · `line` = 지금 인챈트 줄 `{i, a}` · `pending` = 고르기 대기 줄 · `options` = 후보 옵션 수 ·
     * `can` = 열렸고 · 대상이고 · 대기가 없고 · 후보가 있고 · 비용이 된다
     */
    function enchantState(state, itemUid) {
        const it = state.items[itemUid];
        if (!it || it.box) return null;
        const eligible = I.enchantable(it), cost = I.enchantCost(it), open = hasFeature(state, 'enchant');   // 대장간 r5 (R571 · 옛 r6 R566)
        const gold = state.resources.gold, dust = (state.materials ?? {})[DUST_ID] ?? 0;
        const line = enchantLineOf(it), pending = enchantPendOf(it), options = I.enchantCount(it);
        return { eligible, open, cost, gold, dust, line, pending, options,
            can: open && eligible && !pending && options > 0 && !!cost && gold >= cost.gold && dust >= cost.dust };
    }

    /**
     * 인챈트 1회 — 골드 · 최하급 가루를 내고 **굴린다**(`item.enchantOption` — 랜덤 줄 한 줄과 같은 규칙).
     * 인챈트 줄이 없으면 맨 뒤에 바로 붙고(`applied: true`) · 있으면 `item.enchPend` 에 대기로 선다(`applied: false` — `enchantPick` 이 고른다).
     * 거절은 `missing` → `sealed` → `unbuilt` → `noEnchant` → `undecided` → `noOption` → `gold` → `materials` 순 · 거절이면 아무것도 안 바뀐다.
     * 가방 · 착용을 가리지 않는다 · 의뢰는 안 센다.
     * rng = `deriveSeed(seed ^ 0xE4C1, 다음 회차)` — 굴린 뒤에 회차(`counters.enchant`)를 올리고 비용을 낸다: 회차 번호가 결과를 정하고 대기가 세이브에 남아
     *   새로고침으로 되굴릴 수 없다. 후보는 `noOption` 이 이미 셌으니 굴림은 언제나 줄 하나를 낸다(못 내면 상태를 안 바꾸고 `noOption`)
     */
    function enchantItem(state, itemUid) {
        const it = state.items[itemUid];
        if (!it) return { ok: false, err: 'missing' };
        if (it.box) return { ok: false, err: 'sealed' };
        if (!hasFeature(state, 'enchant')) return { ok: false, err: 'unbuilt' };   // 대장간 r5 (R571)
        if (!I.enchantable(it)) return { ok: false, err: 'noEnchant' };
        if (enchantPendOf(it)) return { ok: false, err: 'undecided' };
        if (!(I.enchantCount(it) > 0)) return { ok: false, err: 'noOption' };
        const cost = I.enchantCost(it);
        if (state.resources.gold < cost.gold) return { ok: false, err: 'gold' };
        if (((state.materials ?? {})[DUST_ID] ?? 0) < cost.dust) return { ok: false, err: 'materials' };
        const n = (state.counters.enchant ?? 0) + 1;
        // 값 굴림의 바닥 = 연구소 「대장간」 줄 「인챈트」 지점 값(범위 비율 · 1 미만 · 0 이면 지금과 같은 값 — 2026-11-24 · R576 D13)
        const floor = Math.min(0.999999, Math.max(0, labVal(state, FORGE_KEY, 'enchant', 0)));
        const a = I.enchantOption(makeRng(seedOf(state, 0xE4C1, n)), it, floor);
        if (!a) return { ok: false, err: 'noOption' };
        state.counters.enchant = n;
        state.resources.gold -= cost.gold;
        if (cost.dust > 0) state.materials[DUST_ID] -= cost.dust;
        if (!enchantLineOf(it)) {
            it.affixes = [...(it.affixes ?? []), a];
            return { ok: true, applied: true, line: a, cost };
        }
        it.enchPend = a;
        return { ok: true, applied: false, line: a, cost };
    }

    /**
     * 고르기 — `takeNew` 가 `true` 면 대기 줄이 인챈트 줄 자리에 들어가고 · `false` 면 원래 줄이 남는다 · 어느 쪽이든 대기를 지운다 ·
     * 비용 없음 · rng 0. 거절은 `missing` → `invalid`(`takeNew` 가 불리언이 아니다) → `noPending`
     */
    function enchantPick(state, itemUid, takeNew) {
        const it = state.items[itemUid];
        if (!it) return { ok: false, err: 'missing' };
        if (typeof takeNew !== 'boolean') return { ok: false, err: 'invalid' };
        const pend = enchantPendOf(it);
        if (!pend) return { ok: false, err: 'noPending' };
        if (takeNew) {
            const cur = enchantLineOf(it), a = { ...pend, ench: true };
            if (cur) it.affixes[cur.i] = a;
            else it.affixes = [...(it.affixes ?? []), a];
        }
        delete it.enchPend;
        return { ok: true, took: takeNew };
    }

    /* ── 부위 재료 (item_design §7-1 · R96 · 2026-11-24 · R574 — 버튼 제작은 걷혔다 · 제작은 연구소 대장간 줄 `forgeSettle`) ── */

    /**
     * 레시피 — 부위마다 부위 재료(줄의 뿌리 id) · 분해가 내는 재료(`make_recipe.csv` · 2026-10-29 · R373 · item_design §5-1 · §5-3 —
     *   무기 = 철광석 · 방어구 = 목재 · 반지 · 목걸이 = 약초(2026-11-24 · R574 D6 — 옛 제작 철광석)). 골드 · 개수 열은 걷었다(R574 — 대장간 줄 비용은 분해량 · 상단 기준가).
     *   생성 때 검증한다: 없는 부위 · 재료 칸이 **줄의 뿌리**인지는 사다리가 선 뒤에 본다(`MAT_ROOTS` — 아래)
     */
    const recipes = deps.makeRecipes ?? {};
    (() => {
        const bad = why => { throw new Error(`make_recipe: ${why}`); };
        const parts = new Set(deps.equipSlots.map(s => s.part));
        for (const part of Object.keys(recipes)) if (!parts.has(part)) bad(`없는 부위 '${part}'`);
    })();
    // ~~`forgeWeights` 대장간 줄 장비의 희귀도 가중치(`make_rarity_w_*` + 「제작」 지점)~~ — 2026-11-29 · R612 걷음(줄이 장비를 안 만든다)

    /**
     * 레벨대 = 챕터 — **stage.csv 가 정한다.** 레벨대 n 의 ilvl 은 (챕터 n−1 의 최고 스테이지 레벨, 챕터 n 의 최고 스테이지 레벨] 이고 첫 레벨대는 1 부터다.
     * 제작(아래) · 탐험이 같은 범위를 쓴다(~~상점 장비 목록~~ — 2026-10-16 부터 교체 때 고른 영웅 레벨) — 범위가 비는 챕터(`hi < lo`)는 없다
     */
    const chapterBands = (() => {
        const top = new Map();
        for (const s of Object.values(deps.stages ?? {})) top.set(s.chapter, Math.max(top.get(s.chapter) ?? 0, s.dlvl));
        const out = [];
        let lo = 1;
        for (const ch of [...top.keys()].sort((a, b) => a - b)) {
            const hi = top.get(ch);
            if (hi >= lo) out.push({ band: ch, lo, hi });
            lo = hi + 1;
        }
        return out;
    })();

    /** 재료 종류(도박장 심볼의 `ore` · `timber` · 물약 · 책 · 연구의 약초) → 그 재료를 내는 연구소 지점(`lab_material.csv:post`) → 재료 id(최하급).
     *  [2026-10-25 · R356 — ~~챕터 단계의 산출물~~ · 2026-10-29 R373 — ~~처치 재료~~ · 먹고 내는 단계는 지금 최하급] */
    const KIND_POST = { ore: 'mine', timber: 'log', herb: 'gather' };
    const materialIdOf = kind => (deps.labMaterials ?? []).find(m => m.post === KIND_POST[kind])?.id ?? null;
    /** 가루 줄의 뿌리(최하급 가루) — 분해 · 도박장이 내고 제작 · 강화 · 책이 먹는다 · `material_synth.csv` 의 뿌리 행이 이름을 든다(v43 · 2026-10-29 · R373) */
    const DUST_ID = 'dust';
    // ~~`POST_KIND` · `kindOfRoot` 재료 id → 비용 칸의 종류~~ — 2026-11-29 · R612 걷음(읽던 대장간 줄 비용 `forgeCost` 와 함께)
    /* ~~제작 레벨 `makeLevels` · 버튼 제작 `makeState` · `makeItem`~~ — 2026-11-24 · R574 D2 걷음(대장간 건물의 제작 버튼이 없어졌다) ·
       ~~연구소 「대장간」 줄의 장비 · 물약 생성~~ — 2026-11-29 · R612 걷음(줄 = 담금질 `forgeSettle` · 장비는 원정 · 상단 · 상자가 낸다) */

    /* ── 물약 (battle_design §7-1 · item_design §7-4 확정 2026-09-15 — R103 · 개수 · 칸 구성 2026-09-21 — R124) ──
       칸(스테이지당 개수)과 영웅별 쿨은 **전투 안에서만** 산다(battle.js). 세이브가 드는 것은 **재고**(`potions` — 물약마다 개수)와
       **편성마다의 칸 구성**(`presets[].potionSlots`) 둘이다. 런을 열 때 구성대로 **재고에서 앞 칸부터** 채우고(모자란 칸은 빈다)
       마신 만큼 라운드 정산에서 재고를 뺀다(`advanceRun`). 같은 물약을 여러 칸에 넣어도 된다. 물약은 상단에서 산다(~~제작~~ 2026-11-29 · R612 걷음 — `potion.csv:craft_*` 열은 안 읽는다 · 검증만 남았다) */

    /** 물약 종류 어휘 — 전투가 효과를 아는 종류만 둔다. 모르는 종류가 표에 오면 **로드에서 멈춘다**(조용히 새지 않게) */
    const POTION_KINDS = ['heal'];
    const potionRows = deps.potions ?? [];
    (() => {
        const bad = why => { throw new Error(`potion: ${why}`); };
        const seen = new Set();
        const lastTier = new Map(), lastHeal = new Map();
        for (const p of potionRows) {
            if (!p.id || seen.has(p.id)) bad(`id '${p.id}'`);
            seen.add(p.id);
            if (!POTION_KINDS.includes(p.kind)) bad(`${p.id} — 모르는 종류 '${p.kind}'`);
            // 같은 종류 안에서 단계는 1 부터 연속이고 회복량은 단계마다 커진다 — 단계 이름(마이너 → 슈퍼)이 회복량의 순서와 어긋나지 않게 (item_design §7-4)
            const want = (lastTier.get(p.kind) ?? 0) + 1;
            if (p.tier !== want) bad(`${p.id} — ${p.kind} 의 단계 ${p.tier} ≠ ${want}`);
            if (!(p.heal > (lastHeal.get(p.kind) ?? 0))) bad(`${p.id} — 회복량 ${p.heal} 이 앞 단계보다 크지 않다`);
            lastTier.set(p.kind, p.tier);
            lastHeal.set(p.kind, p.heal);
            if (!(p.craftGold >= 0)) bad(`${p.id} — craft_gold ${p.craftGold}`);
            if (!(Number.isInteger(p.craftHerb ?? 0) && (p.craftHerb ?? 0) >= 0)) bad(`${p.id} — craft_herb ${p.craftHerb} 은 0 이상 정수(최하급 약초 · R373)`);
            if (p.shopGold != null && !(p.shopGold > 0)) bad(`${p.id} — shop_gold ${p.shopGold} (안 팔면 -)`);
            // 시작 개수 — 0 이상 정수 (R124 · 전엔 0/1 플래그였다)
            if (!(Number.isInteger(p.startOwned) && p.startOwned >= 0)) bad(`${p.id} — start_owned ${p.startOwned} 은 0 이상 정수(시작 개수)여야 한다`);
            if (!p.ko || !p.en) bad(`${p.id} — 이름 ko/en 이 비었다`);
        }
    })();
    const potionById = id => potionRows.find(p => p.id === id) ?? null;
    /** 시작 재고 — `start_owned` 개수(0 보다 큰 행). 새 게임과 **물약이 없던 옛 세이브**가 같은 재고로 연다 (INTERFACE §4) */
    const startStock = () => Object.fromEntries(potionRows.filter(p => p.startOwned > 0).map(p => [p.id, p.startOwned]));
    /** 칸 구성을 그 세이브의 칸 수(`limitsOf(state).potionSlots`)에 맞춘다 — 넘치면 뒤를 자르고 모자라면 빈 칸(`null`)을 붙인다 */
    const padSlots = (state, list) => Array.from({ length: limitsOf(state).potionSlots }, (_, i) => list[i] ?? null);
    /** 시작 칸 — **열린 칸 전부**에 시작 물약 중 표의 첫 행(개수와 무관). 새 게임의 편성 1 이 든다 [2026-10-22 · R315 — ~~행 순서대로 한 칸씩~~] */
    const startSlots = state => {
        const first = potionRows.find(p => p.startOwned > 0);
        return padSlots(state, first ? Array.from({ length: limitsOf(state).potionSlots }, () => first.id) : []);
    };
    /** 다 지었을 때의 물약 칸 수 — 기본값 + 모든 건물 최대 랭크의 더하기. 화면이 열린 칸 뒤를 잠긴 칸으로 세운다 (R315) */
    const potionSlotCap = B.potion_slot_max + (CN.opened(maxRanks).adds.potionSlots ?? 0);
    /* 물약 기준 [2026-10-29 · R378 · battle_design §7-1] — 편성마다 마시는 HP 비율(`presets[].potionHp` · 선택 필드 · 없으면 CSV 기본값).
       고를 수 있는 값은 `k / steps`(k = 1 … steps − 1)뿐이다 — 0% · 100% 는 없다 */
    const hpSteps = B.potion_use_hp_steps;
    if (!(Number.isInteger(hpSteps) && hpSteps >= 2)) throw new Error(`balance: potion_use_hp_steps ${hpSteps} — 2 이상 정수여야 한다 (INTERFACE §2-7)`);
    const potionHpOf = p => p?.potionHp ?? B.potion_use_hp_pct;
    /** 불러온 기준을 가장 가까운 칸에 맞춘다 — 칸 밖이거나 수가 아니면 필드를 안 둔다(= 기본값) */
    const potionHpField = v => {
        const k = Number.isFinite(v) ? Math.round(v * hpSteps) : 0;
        return k >= 1 && k <= hpSteps - 1 ? { potionHp: k / hpSteps } : {};
    };
    /** 편성 화면의 기준 — 값 · 한 칸 내리고 올릴 수 있나(`stepPotionHp` 와 같은 칸 셈) */
    const potionUseOf = p => {
        const hpPct = potionHpOf(p), k = Math.round(hpPct * hpSteps);
        return { hpPct, down: k > 1, up: k < hpSteps - 1 };
    };

    /**
     * 칸 채우기 — 편성의 칸 구성을 **재고에서 앞 칸부터** 채운다 [R124 · battle_design §7-1]. 칸마다 `{id, heal}` 또는 `null`
     *   (비워 둔 칸 · 재고가 모자란 칸 · 표에서 사라진 id). 같은 물약이 여러 칸이면 앞 칸이 먼저 가져가서 **뒤 칸부터** 모자란다.
     * 재고는 **안 바꾼다** — 줄어드는 것은 마실 때다(`advanceRun`). `departRun` 이 전투에 넘기는 칸도, `presetState` 의 `short` 도 이 함수 하나에서 나온다
     */
    function fillSlots(state, p) {
        const left = { ...(state.potions ?? {}) };
        return padSlots(state, p?.potionSlots ?? []).map(id => {
            const row = id ? potionById(id) : null;
            if (!row || !((left[id] ?? 0) > 0)) return null;
            left[id] -= 1;
            return { id: row.id, heal: row.heal };
        });
    }
    /** 재고에서 뺀다 — 0 이 되면 키를 지운다(세이브에 안 쓰는 값이 쌓이지 않게) */
    function spendPotion(state, id, k) {
        state.potions = state.potions ?? {};
        const left = (state.potions[id] ?? 0) - k;
        if (left > 0) state.potions[id] = left; else delete state.potions[id];
    }

    /**
     * 물약 화면 상태 한 덩어리 — 재고 · 칸 수 · 기준. 칸은 편성마다라 여기 없다(`presetState`).
     * `have` = 재고 개수 · `buyable` = 상단이 판다(`potion.csv:shop_gold` 가 섰다 — `shopState.potions` 와 같은 행 · 2026-11-29 · R612 — ~~`craftable` 대장간 줄이 만들 수 있는 단계~~).
     * ~~`cost` · `herb` · `canMake` · `err`~~ — 버튼 제작과 함께 2026-11-24 · R574 걷음(줄의 비용은 `forgeLabState` 의 `rows[].cost`)
     */
    function potionState(state) {
        const list = potionRows.map(p => ({ id: p.id, kind: p.kind, tier: p.tier, heal: p.heal, have: state.potions?.[p.id] ?? 0, buyable: p.shopGold != null }));
        return { slotMax: limitsOf(state).potionSlots, useHpPct: B.potion_use_hp_pct, cooldownSec: B.potion_cooldown_sec, list };
    }
    /* ~~물약 제작 1회 `makePotion`~~ — 2026-11-24 · R574 D2 걷음 · ~~연구소 대장간 줄 물약~~ 2026-11-29 · R612 걷음 · 물약은 상단에서 산다(`shopPotionBuy`) */

    /* ── 진형 ── */

    /**
     * 진형 (battle_design §3-1 확정 2026-09-09 · 부채 #37 해소) — **자리가 전투에 닿는다.**
     * 랭크는 둘뿐이다: `0` 전열 · `1` 후열. 「앞에 있는 유닛부터 때린다」의 「앞」이 이것이다.
     *   · 정원은 `formation_template.csv` 가 든다 (행마다 전열 · 후열 정원 — 한쪽이 0 인 행도 있다: `3` 모두 전열 · `0-3` 모두 후열) — **칸 수 = 표의 값**
     *   · 저장하는 것은 `{tpl, ranks:[[uid...],[uid...]]}` 하나. 파생(정원 · uid→랭크)은 매번 다시 만든다
     *   · **정규화는 상태를 바꾸는 쪽이 부른다**(`toggleParty`·`setFormation`·`placeFormation`).
     *     읽기(`formationState`)는 순수하다 — 화면이 렌더마다 세이브를 흔들면 안 된다
     */
    const FT = deps.formationTemplates ?? {};
    // 표의 **행 순서**다 — `Object.keys` 는 `'3'` 같은 정수형 키를 앞으로 끌어올려 첫 행을 못 준다
    const FT_ORDER = (deps.formationTplOrder ?? []).filter(id => FT[id]);
    const DEFAULT_TPL = deps.defaultFormationTpl ?? FT_ORDER[0];
    const formCaps = tpl => { const t = FT[tpl] ?? FT[DEFAULT_TPL]; return t ? [t.front, t.back] : [B.party_size_max, 0]; };
    // 시작 카드의 진형(`tactic_card.csv:start_tpl`)은 진형 표에 있어야 한다 — 없는 진형이면 그 카드는 영영 안 나간다 (2026-11-30 · 진형 표를 안 받은 조립은 건너뛴다)
    if (FT_ORDER.length)
        for (const c of TC?.cards ?? [])
            if (c.startTpl !== null && !FT[c.startTpl]) throw new Error(`state: 카드 ${c.id} 의 start_tpl '${c.startTpl}' — formation_template.csv 에 없는 진형`);

    /* ── 편성 [2026-09-21 · 사용자 확정 · SCREEN_DESIGN §15 · ADR-0192 · R122] ──
       편성은 **늘 `limitsOf(state).presets` 개가 서 있고** 번호가 이름이다(1 부터) — 만들고 지우는 동작이 없다. 수는 기본값 하나에 진행이 더 연다(`balance.csv:preset_unlock_n` — 노말 2장 · 5장 클리어 · 2026-11-24 · R571 · 첫 편성은 기본값 R161).
       진행이 수를 늘리면 깬 순간 그 자리가 붙는다(`growSquads` — 건설은 `construct` 가 맞춘다).
       편성마다 파티 · 진형 · 물약 칸 · **파티 전술 칸**을 든다(전술은 v34 부터 편성마다 · R129 — 열린 칸 수만 계정이다).
       파티 · 진형 · 물약 칸을 바꾸는 함수는 **고른 편성**(`state.preset`)에 작용한다 — 편성 탭은 늘 고른 편성을 펴므로 번호를 따로 받지 않는다.
       출발만 번호를 받는다 — 반복이 **도는 원정의 편성**으로 다시 나가야 해서다(고른 편성이 그새 바뀌었을 수 있다) */
    // 편성 수는 `limitsOf(state).presets` 가 답한다 — 여기서는 CSV 값이 쓸 수 있는 수인지만 본다.
    //   기본값은 0 이어도 된다 — 시작 랭크(처음부터 지어진 랭크)의 더하기를 얹은 수가 1 이상이면 된다 (R156 · 지금 표는 기본값 1 · R161)
    const startPresets = B.party_preset_count + (CN.opened(CN.startRanks()).adds.presets ?? 0);
    if (!(Number.isInteger(B.party_preset_count) && B.party_preset_count >= 0 && startPresets >= 1)) throw new Error(`balance: party_preset_count ${B.party_preset_count} · 시작 편성 ${startPresets} — 기본값은 0 이상 정수 · 시작 랭크의 편성은 1 이상이어야 한다 (INTERFACE §2-7)`);
    // 이번 버전이 여는 마지막 장 — 없거나 1 미만이면 모든 장이 조용히 잠기므로 멈춘다 (R227)
    if (!(Number.isInteger(B.chapter_open_max) && B.chapter_open_max >= 1)) throw new Error(`balance: chapter_open_max ${B.chapter_open_max} — 1 이상 정수여야 한다 (INTERFACE §2-7)`);
    // 자동 분해 — 프리셋 칸 수 · 기록 길이는 0 이상 정수(칸은 1 이상) · 문턱 기본값은 0 이상 (R316) — 틀리면 격자가 조용히 비거나 기록이 안 쌓인다
    if (!(Number.isInteger(B.auto_salvage_slots) && B.auto_salvage_slots >= 1 && Number.isInteger(B.auto_salvage_log_max) && B.auto_salvage_log_max >= 0
        && Number.isFinite(B.auto_salvage_base_default) && B.auto_salvage_base_default >= 0
        && [1, 2].includes(B.auto_salvage_word_rank_default) && [0, 1].includes(B.auto_salvage_word_all_default)))
        throw new Error(`balance: auto_salvage_slots ${B.auto_salvage_slots} · auto_salvage_log_max ${B.auto_salvage_log_max} · auto_salvage_base_default ${B.auto_salvage_base_default} · auto_salvage_word_rank_default ${B.auto_salvage_word_rank_default} · auto_salvage_word_all_default ${B.auto_salvage_word_all_default} — 칸은 1 이상 정수 · 기록은 0 이상 정수 · 문턱은 0 이상 · 단어 자리는 1 · 2 · 몇 줄은 0 · 1 (INTERFACE §2-7 · R509)`);
    const emptyPreset = state => ({ party: [], formation: { tpl: DEFAULT_TPL, ranks: [[], []] }, potionSlots: padSlots(state, []), tactics: emptyTactics() });
    /** 빈 작전 카드 칸 셋 — 칸 번호(`tactic.SLOTS`)가 다 `null` (v52 · R586 · 칸 번호 v55) */
    function emptyTactics() { return Object.fromEntries(TC.SLOTS.map(s => [s, null])); }
    /**
     * 불러온 작전 카드 칸 셋 — **새 사본**을 낸다(v52 · R586 · INTERFACE §4). 칸마다 카드가 표에 있고 등급이 어휘 안이면 남긴다(아니면 빈 칸 · 태그로는 거르지 않는다) ·
     *   줄은 `tactic.lineOf` 가 읽는 것만(`{id, grade, m}` — 모르는 옵션 · 등급 · m 은 지운다). 모양이 틀리면(옛 `{slots, locked}`) 빈 칸 셋 · rng 0
     */
    const fitTactics = t => Object.fromEntries(TC.SLOTS.map(slot => {
        const x = t && typeof t === 'object' ? t[slot] : null;
        return [slot, fitCard(x)];
    }));
    /** 카드 한 장(`Slot`)의 새 사본 — 카드가 표에 있고 등급이 어휘 안이면 · 줄은 `tactic.lineOf` 가 읽는 것만 · 아니면 null (칸 셋 · 보관이 같이 쓴다) */
    function fitCard(x) {
        const card = x && typeof x === 'object' ? TC.cardById(x.card) : null;
        if (!card || !TC.GRADES.includes(x.grade)) return null;
        return { card: x.card, grade: x.grade, lines: (Array.isArray(x.lines) ? x.lines : []).filter(l => TC.lineOf(l)).map(l => ({ id: l.id, grade: l.grade, m: l.m })) };
    }
    /** 불러온 사용한 카드 보관 — 읽을 수 있는 카드만 순서 그대로 · 보관 칸 수를 넘어도 자르지 않는다 (v53 · R589 · INTERFACE §4) · rng 0 */
    const fitUsed = list => (Array.isArray(list) ? list : []).map(x => fitCard(x)).filter(Boolean);
    /** 새 게임의 편성 — 전부 빈 파티 · 물약 칸은 편성 1 에만 시작 물약 (R124) */
    const newPresets = (state = null) => {
        const list = Array.from({ length: limitsOf(state).presets }, () => emptyPreset(state));
        list[0].potionSlots = startSlots(state);
        return list;
    };
    /** 불러온 편성을 그 세이브의 상한(`limitsOf`)에 맞춘다 — 편성 수 · 칸 수. 모자라면 빈 편성 · 빈 칸을 붙이고 넘치면 뒤를 자른다.
     *  **상한이 줄어든 옛 세이브도 자른다** [2026-09-22 사용자 확정 · R137] — 사라지는 것은 편성의 구성(파티 · 진형 · 칸 · 전술)뿐이고
     *  영웅 · 장비 · 물약 재고는 그대로다. 가방 · 창고는 반대로 **넘친 채 둔다**(아이템은 구성이 아니라 소유물이다 — 새 드롭만 막힌다) */
    /** 편성이 마지막으로 나간 곳(`presets[].lastGo` · 선택 필드 · 2026-11-02 · R418) — 모양이 틀리거나 표에 없는 칸이면 필드째 버린다 */
    const lastGoField = v => {
        if (v?.kind === 'run' && deps.stages[v.stageId] && DIFF_IDS.includes(v.difficulty)) return { lastGo: { kind: 'run', stageId: v.stageId, difficulty: v.difficulty } };
        if (v?.kind === 'explore' && Number.isInteger(v.chapter) && typeof v.spot === 'string') return { lastGo: { kind: 'explore', chapter: v.chapter, spot: v.spot } };
        return {};
    };
    const fitPresets = (state, list) => Array.from({ length: limitsOf(state).presets }, (_, i) => {
        const p = Array.isArray(list) ? list[i] : null;
        if (!p || typeof p !== 'object') return emptyPreset(state);
        return {
            party: Array.isArray(p.party) ? p.party : [],
            formation: p.formation ?? { tpl: DEFAULT_TPL, ranks: [[], []] },
            potionSlots: padSlots(state, Array.isArray(p.potionSlots) ? p.potionSlots : []),
            ...potionHpField(p.potionHp),
            tactics: fitTactics(p.tactics),
            ...lastGoField(p.lastGo),   // 맨 뒤 — 출발이 덧붙이는 자리와 같아야 저장 왕복의 키 순서가 안 흔들린다
        };
    });
    /* ── 부대 — 편성 하나에 하나다 [v38 · 2026-09-23 다부대 · GAME_DESIGN §1-1] ──
       `state.runs` 는 `presets` 와 같은 색인이다(자리 + 1 = 편성 번호). 부대라는 번호를 따로 두지 않는다 —
       편성이 곧 부대라서, 「2부대」는 「편성 2 가 나간 원정」이다 */
    /** 새 게임의 부대 자리 — 전부 비어 있다 */
    const newRuns = (state = null) => Array.from({ length: limitsOf(state).presets }, () => null);
    /** 새 게임의 부대 인벤토리 — 편성마다 빈 것 하나 [v40 · ADR-0521] */
    const newBags = (state = null) => Array.from({ length: limitsOf(state).presets }, () => []);
    /** 부대 인벤토리를 편성 수에 맞춘다 [v40] — 모자라면 빈 인벤토리를 붙이고, 편성이 줄어 남는 것은 **마지막 열린 인벤토리 뒤에 붙인다**
     *  (아이템은 소유물이라 지우지 않는다 — 넘친 채 두고 새 드롭 · 옮기기만 막힌다 · R137 과 같은 규칙) */
    const fitBags = (state, list) => {
        const src = (Array.isArray(list) ? list : []).map(b => (Array.isArray(b) ? b : []));
        const n = limitsOf(state).presets;
        const out = Array.from({ length: n }, (_, i) => src[i] ?? []);
        for (const extra of src.slice(n)) out[n - 1].push(...extra);
        return out;
    };
    /** 부대 `no`(편성 번호 · 1 부터)의 인벤토리 — **복사본이 아니다** · 없는 번호면 null [v40 · INTERFACE §2-7] */
    const bagOf = (state, no) => (Number.isInteger(no) && no >= 1 ? state.bags?.[no - 1] ?? null : null);
    /** 그 아이템이 든 부대 인벤토리의 번호 — 없으면 0 */
    const bagNoOf = (state, uid) => (state.bags ?? []).findIndex(b => b.includes(uid)) + 1;
    /* ── 자동 분해 규칙 — 부대마다 하나 [v41 · 2026-10-22 · R316 · **2026-11-16 R509 — 등급 줄** · item_design §6-5] ──
       `salvageRules` · `salvageLogs` 는 `bags` 와 같은 색인(자리 + 1 = 편성 번호) · `salvageSlots` 는 계정의 프리셋 칸(사본). 모양은 INTERFACE §4.
       규칙 = `{cells: {등급: 'base'|'word'|'salvage'}, base: 문턱|null, word: {rank, all}|null, lvGap}` — **보존이 아닌 칸만** 적는다(없는 칸 = 보존) · null 문턱 = CSV 기본값 */
    const SALVAGE_PARTS = [...new Set(deps.equipSlots.map(s => s.part))];   // 옛 격자의 열(= equip_slot.csv:part_order) — v40 이관 · 옛 격자 읽기만 쓴다 (R509)
    const SALVAGE_ROWS = ['normal', 'magic', 'rare', 'epic', 'legendary'];   // 줄 — 에픽 · 레전더리 2026-10-24 R342 · 유니크 · 크래프트는 줄이 없고 **언제나 보존** (INTERFACE §5-3)
    const SALVAGE_MODES = { normal: ['keep', 'base', 'salvage'] };   // 칸이 도는 모드 — 일반만 베이스 · 매직 ~ 레전더리는 단어 (R509 · INTERFACE §5-3)
    const modesOf = rarity => SALVAGE_MODES[rarity] ?? ['keep', 'word', 'salvage'];
    const WORD_RANKS = [1, 2];   // 단어 문턱 — 1 위 · 2 가운데 이상 (R509 · 구조 상수)
    const SALVAGE_BASE_MAX = Math.max(0, ...SALVAGE_PARTS.map(p => I.baseMax(p) ?? 0));   // 베이스 문턱 상한 — 베이스가 있는 부위 중 큰 쪽 (R509)
    const cellExists = (part, rarity) => rarity !== 'normal' || I.hasNormal(part);   // 옛 격자 — 반지 · 목걸이는 일반이 없다 (R285)
    const clampGap = g => Math.max(-B.hero_level_cap, Math.min(0, g));
    const emptyRule = () => ({ cells: {}, base: null, word: null, lvGap: null });
    /** 새 게임의 규칙 — 편성마다 빈 규칙(= 전부 보존) · 기록은 빈 것 · 프리셋 칸은 빈 칸 */
    const newSalvageRules = (state = null) => Array.from({ length: limitsOf(state).presets }, emptyRule);
    const newSalvageLogs = (state = null) => Array.from({ length: limitsOf(state).presets }, () => []);
    const newSalvageSlots = () => Array.from({ length: B.auto_salvage_slots }, () => null);
    /** 규칙 하나를 표에 맞춘다 — 모르는 줄 · 그 줄에 없는 mode · 범위 밖 문턱 · 모르는 단어 문턱을 지우고 gap 은 범위로 자른다.
     *  **옛 격자(`"부위:등급"` 키 · 부위마다 `base` — ~ 11-15)는 줄로 옮긴다** [R509 · 버전 무변경 · INTERFACE §4] — 등급마다 그 줄 칸 중 가장 많이 남기는 쪽
     *  (보존 > 베이스 > 분해 · 매직 이상의 베이스는 보존 — 새 줄에 베이스가 없다) · 문턱 = 옛 부위 문턱 중 가장 낮은 것(가장 많이 남긴다) */
    const fitRule = r => {
        const out = emptyRule();
        if (!r || typeof r !== 'object') return out;
        const cells = r.cells && typeof r.cells === 'object' ? r.cells : {};
        if (Object.keys(cells).some(k => String(k).includes(':')) || (r.base && typeof r.base === 'object')) {
            for (const rarity of SALVAGE_ROWS) {
                const ms = SALVAGE_PARTS.filter(p => cellExists(p, rarity))
                    .map(p => { const m = cells[`${p}:${rarity}`]; return m === 'salvage' || (m === 'base' && I.hasBase(p)) ? m : 'keep'; });
                const m = !ms.length || ms.includes('keep') ? 'keep' : ms.includes('base') ? (rarity === 'normal' ? 'base' : 'keep') : 'salvage';
                if (m !== 'keep') out.cells[rarity] = m;
            }
            const vs = Object.entries(r.base && typeof r.base === 'object' ? r.base : {})
                .filter(([p, v]) => SALVAGE_PARTS.includes(p) && I.hasBase(p) && Number.isFinite(v) && v >= 0).map(([, v]) => v);
            if (vs.length) out.base = Math.min(SALVAGE_BASE_MAX, ...vs);
        } else {
            for (const [rarity, m] of Object.entries(cells)) if (SALVAGE_ROWS.includes(rarity) && m !== 'keep' && modesOf(rarity).includes(m)) out.cells[rarity] = m;
            if (Number.isFinite(r.base) && r.base >= 0 && r.base <= SALVAGE_BASE_MAX + EPS) out.base = r.base;
        }
        if (r.word && typeof r.word === 'object' && WORD_RANKS.includes(r.word.rank)) out.word = { rank: r.word.rank, all: r.word.all === true };
        if (Number.isInteger(r.lvGap)) out.lvGap = clampGap(r.lvGap);
        return out;
    };
    /** 불러온 규칙 · 기록을 편성 수에 맞춘다 — 모자라면 빈 것을 붙이고 넘치면 뒤를 자른다(규칙 · 기록은 소유물이 아니라 설정 · 사본이다) */
    const fitSalvageRules = (state, list) => Array.from({ length: limitsOf(state).presets }, (_, i) => fitRule(Array.isArray(list) ? list[i] : null));
    const fitSalvageLogs = (state, list) => Array.from({ length: limitsOf(state).presets }, (_, i) =>
        (Array.isArray(list?.[i]) ? list[i] : []).filter(it => it && typeof it === 'object' && typeof it.slot === 'string').slice(0, B.auto_salvage_log_max));
    const fitSalvageSlots = list => Array.from({ length: B.auto_salvage_slots }, (_, i) => (Array.isArray(list) && list[i] ? fitRule(list[i]) : null));
    /** 부대 `no` 의 규칙 — **복사본이 아니다** · 없는 번호면 null */
    const salvageRuleOf = (state, no) => (Number.isInteger(no) && no >= 1 ? state.salvageRules?.[no - 1] ?? null : null);
    /** 불러온 부대 자리를 편성 수에 맞춘다 — 넘치면 뒤를 자르고 모자라면 빈 자리를 붙인다 */
    const fitRuns = (state, list) => Array.from({ length: limitsOf(state).presets }, (_, i) => {
        const r = Array.isArray(list) ? list[i] : null;
        if (!r || typeof r !== 'object') return null;
        r.auto = r.auto === true;             // 이어 가는 중 — v39 (없으면 멈춘 부대)
        return r;
    });
    /** 그 편성의 부대 — 없는 번호면 null */
    const runAt = (state, no) => (Number.isInteger(no) && no >= 1 ? state.runs?.[no - 1] ?? null : null);
    /** 지금 **나가 있는** 부대의 편성 번호 — 도는 중(`active`)이거나 **런이 끝나 다음 칸을 기다리는 중**(`auto`)이다 · 오름차순 · 없으면 [].
     *  칸 사이도 나가 있다 [2026-09-29 사용자 지시] — 철수하기 전까지 그 부대의 영웅은 다른 일을 못 하고 부대 수 상한의 자리도 안 빈다 */
    const runningNos = state => (state.runs ?? []).map((r, i) => (r?.active || r?.auto === true ? i + 1 : 0)).filter(Boolean);
    /**
     * 한 영웅은 한 편성에만 든다 [v38 · 다부대] — 겹치면 **앞 편성이 갖는다.**
     * 로드(`deserialize`)와 편성 이동(`toggleParty`)이 같은 규칙을 쓴다 · 뺀 자리는 진형에서도 빠진다 · rng 0
     */
    function dedupeParties(state) {
        const seen = new Set();
        for (const p of state.presets) {
            p.party = p.party.filter(uid => (seen.has(uid) ? false : (seen.add(uid), true)));
            normalizeFormation(p);
        }
    }

    /** 번호 → 편성. 정수가 아니거나 범위 밖이면 null */
    const presetAt = (state, no) => (Number.isInteger(no) && no >= 1 && no <= (state.presets?.length ?? 0) ? state.presets[no - 1] : null);
    /** 고른 편성 — 번호가 틀려 있으면 편성 1 (로드가 범위로 자르므로 평소엔 안 탄다) */
    const curPreset = state => presetAt(state, state.preset) ?? state.presets[0];
    /** 편성의 파티 — **복사본**이다. `no` 를 안 주면 고른 편성 · 없는 번호면 [] */
    const partyOf = (state, no = state.preset) => (presetAt(state, no)?.party ?? []).slice();
    /**
     * 그 편성으로 지금 나가면 나올 거절 — 스테이지 무관 [다부대 2026-09-23].
     * 없는 편성 `missing` → 빈 파티 `noParty` → ~~수색 나간 영웅 `searching`~~(2026-10-19 수색 삭제) → 탐험 · 전직 →
     * **`busy`**(그 편성의 영웅이 **다른 부대**에서 싸우는 중 — 도는 부대의 인원은 출발 때 굳은 스냅샷이라 편성을 옮겨 두면 한 사람이 두 부대에 선다) →
     * **`full`**(도는 부대가 이미 상한만큼이다 — **그 편성이 이미 도는 중이면 안 센다**: 다시 보내는 것은 그 부대를 끊고 여는 것이라 수가 안 는다) → null
     */
    const presetErr = (state, p, no) => {
        if (!p) return 'missing';
        if (p.party.length === 0) return 'noParty';
        // 탐험 나감 (2026-10-09) — **다른 편성의 탐험**으로 나간 영웅만 막는다. 그 편성 자신의 탐험은 출발이 걷는다(`departRun` · 2026-11-15 사용자 · R500)
        if (p.party.some(uid => { const x = exploreOf(state, uid); return x !== null && x.preset !== no; })) return 'exploring';
        if (p.party.some(uid => heroBusy(state, uid) === 'advance')) return 'advancing';   // 전직하는 중 (2026-09-28 · R16)
        if (p.party.some(uid => { const at = runOf(state, uid); return at !== null && at !== no; })) return 'busy';
        // 나가 있는 편성 = 원정 ∪ 탐험 판 — 둘을 합쳐 상한을 함께 쓴다(편성 하나 = 한 판 · 2026-11-26 · R590 D14) · 그 편성 자신의 탐험은 출발이 걷으므로 안 센다
        const going = busyNos(state);
        if (!going.includes(no) && going.length >= limitsOf(state).expeditions) return 'full';
        return null;
    };

    /**
     * 파티와 진형을 맞춘다 — **결정적이고 순서를 보존한다.** rng 를 안 쓴다.
     *   ① 파티에 없는 uid 를 뺀다 ② 정원 초과분은 **뒤에서부터** 뽑아 대기로 ③ 미배치(파티 순서) + 대기를
     *   **앞 랭크부터** 빈 정원에 채운다. 그래서 새 영웅은 언제나 전열이 찬 뒤에 후열로 간다
     */
    function normalizeFormation(p) {                     // p = 편성 `{party, formation}` (v19 이관은 옛 세이브 그 자체를 넘긴다 — 같은 두 필드다)
        const party = p.party ?? [];
        const f = p.formation ?? (p.formation = { tpl: DEFAULT_TPL, ranks: [[], []] });
        if (!FT[f.tpl]) f.tpl = DEFAULT_TPL;
        const caps = formCaps(f.tpl);
        const ranks = caps.map((_, i) => (f.ranks?.[i] ?? []).filter(uid => party.includes(uid)));
        const spill = [];
        ranks.forEach((list, i) => { while (list.length > caps[i]) spill.push(list.pop()); });
        const placed = new Set(ranks.flat());
        const queue = party.filter(uid => !placed.has(uid)).concat(spill);
        ranks.forEach((list, i) => { while (list.length < caps[i] && queue.length) list.push(queue.shift()); });
        f.ranks = ranks;
        return f;
    }

    /** 읽기 — 순수하다. `byUid` 는 uid → 랭크 번호 (없는 영웅은 전열로 읽는다) · p = 편성 */
    function formationOf(p) {
        const f = p?.formation ?? { tpl: DEFAULT_TPL, ranks: [[], []] };
        const caps = formCaps(f.tpl);
        const ranks = caps.map((_, i) => (f.ranks?.[i] ?? []).slice());
        const byUid = {};
        ranks.forEach((list, i) => { for (const uid of list) byUid[uid] = i; });
        // `shapes` — 템플릿마다의 정원. 화면이 아이콘(점 배열)을 그리려면 **현재 것만으로는 모자라다**
        const shapes = Object.fromEntries(FT_ORDER.map(id => [id, formCaps(id)]));
        return { tpl: f.tpl, caps, ranks, byUid, templates: FT_ORDER.slice(), shapes };
    }
    /** **고른 편성**의 진형 (R122) — `no` 를 주면 **그 편성**의 것이다 [2026-09-24 · 다부대] (없는 번호면 고른 편성) */
    const formationState = (state, no = state.preset) => formationOf(presetAt(state, no) ?? curPreset(state));

    /** 그 영웅의 랭크 — 배치가 없으면 **전열**이다 (자리를 못 받은 유닛이 뒤에 숨지 않는다) */
    const rankOf = (state, uid) => formationState(state).byUid[uid] ?? 0;

    /** 템플릿 교체 — 정원이 바뀌므로 재배치가 따라온다 */
    function setFormation(state, tpl) {
        if (!FT[tpl]) return { ok: false, err: 'missing' };
        const p = curPreset(state);                       // 고른 편성 (R122)
        (p.formation ?? (p.formation = { tpl, ranks: [[], []] })).tpl = tpl;
        normalizeFormation(p);
        return { ok: true };
    }

    /**
     * 한 명을 그 랭크로 옮긴다 (편성 화면의 드래그). 정원이 찼으면 **그 랭크의 마지막 하나와 자리를 바꾼다** —
     * 거절하면 플레이어가 "왜 안 되지"를 읽을 수 없고, 밀어내면 누가 밀렸는지가 안 보인다. 맞바꿈이 둘 다 답한다.
     * `idx` 를 주면 **그 칸**이 목적지다 [2026-09-11 사용자 지시 · SCREEN_DESIGN §4-1] — 주인이 있으면 **그 주인과** 맞바꾸고
     * (같은 랭크 안에서도), 비었으면 그 랭크 끝으로 간다. 칸은 늘 앞부터 차므로(`normalizeFormation`) 빈 칸은 끝에만 있다.
     * 칸을 안 받던 판은 후열 영웅을 전열 첫 칸에 끌어도 전열 **마지막**과 바뀌었고, 같은 랭크 안에서는 아무 일이 없었다.
     */
    function placeFormation(state, uid, rank, idx) {
        const p = curPreset(state);                       // 고른 편성 (R122)
        if (!p.party.includes(uid)) return { ok: false, err: 'missing' };
        const f = normalizeFormation(p);
        const caps = formCaps(f.tpl);
        if (!(rank >= 0 && rank < caps.length)) return { ok: false, err: 'missing' };
        const from = f.ranks.findIndex(list => list.includes(uid));
        if (idx !== undefined) {
            if (!(Number.isInteger(idx) && idx >= 0 && idx < caps[rank])) return { ok: false, err: 'missing' };
            const owner = f.ranks[rank][idx];
            if (owner === uid) return { ok: true, swapped: null };
            if (owner === undefined) {
                if (from === rank) return { ok: true, swapped: null };   // 같은 랭크의 빈 칸 — 앞부터 차므로 옮겨도 같은 자리다
                if (from >= 0) f.ranks[from] = f.ranks[from].filter(u => u !== uid);
                f.ranks[rank].push(uid);
                normalizeFormation(p);
                return { ok: true, swapped: null };
            }
            if (from >= 0) f.ranks[from][f.ranks[from].indexOf(uid)] = owner;   // 주인은 내가 있던 칸으로
            f.ranks[rank][idx] = uid;
            normalizeFormation(p);
            return { ok: true, swapped: owner };
        }
        if (from === rank) return { ok: true, swapped: null };
        let swapped = null;
        if (f.ranks[rank].length >= caps[rank]) {
            swapped = f.ranks[rank].pop();
            if (from >= 0) f.ranks[from].push(swapped);
        }
        if (from >= 0) f.ranks[from] = f.ranks[from].filter(u => u !== uid);
        f.ranks[rank].push(uid);
        normalizeFormation(p);
        return { ok: true, swapped };
    }

    /**
     * 편성 화면 상태 한 덩어리 — **판정을 여기서 다 낸다** [신설 2026-09-21 · R122 · R124 · SCREEN_DESIGN §15 · §4-1 · **다부대 2026-09-23**].
     * `runNos` = 도는 부대의 편성 번호(오름차순 · ~~`runNo` 하나~~) · `max` = 동시에 낼 수 있는 부대 수 ·
     * 편성마다 `running` = 그 편성이 도는 중인가(고르개의 「원정 중」) · 칸마다 `short` = 재고가 모자라 런에서 빈 채 시작할 칸 — `departRun` 이 채우는 것과 같은 함수(`fillSlots`)다
     */
    function presetState(state) {
        const L = limitsOf(state);
        const going = runningNos(state);
        const full = Math.max(L.presets, B.party_preset_count + PRESET_UNLOCKS.length);
        return {
            count: L.presets, activeNo: state.preset, runNos: going, max: L.expeditions, slotMax: L.potionSlots,
            slotCap: Math.max(L.potionSlots, potionSlotCap),   // 다 지었을 때의 칸 수 — `slotMax` 뒤는 잠긴 칸 (R315 · 관리자 모드는 이미 다 열려 같다)
            // 편성이 다 열렸을 때의 수 · 안 열린 편성마다 여는 문턱(아직 못 채운 `preset_unlock_n` 을 표 순서로 다음 번호부터 · `construction.check` 꼴) — 진행이 연다 (2026-11-24 · R571)
            full, locks: PRESET_UNLOCKS.map(req => CN.check(req, progressCtx(state), state.buildings)).filter(r => !r.every(c => c.ok))
                .map((require, i) => ({ no: L.presets + i + 1, require })).filter(x => x.no <= full),
            presets: state.presets.map((p, i) => {
                const filled = fillSlots(state, p);
                return {
                    no: i + 1, party: p.party.slice(), formation: clone(p.formation),
                    potionSlots: padSlots(state, p.potionSlots ?? []).map((id, k) => (id ? { id, short: !filled[k] } : null)),
                    potionUse: potionUseOf(p),   // 마시는 HP 비율 · 한 칸 내리고 올릴 수 있나 (R378)
                    running: going.includes(i + 1),
                    exploring: !!exploreOfPreset(state, i + 1),   // 탐험에 나간 편성 — 고르개의 「탐험 중」 · 명단이 잠긴다 (2026-10-10 · R234)
                    err: presetErr(state, p, i + 1),
                };
            }),
        };
    }

    /** 편성 고르기 — 편성 탭 · 출정 창 · 상단바가 **같은 값 하나**를 쓴다. 원정 중에도 고른다(도는 원정은 `run.preset` 을 든다) */
    function selectPreset(state, no) {
        if (!presetAt(state, no)) return { ok: false, err: 'missing' };
        state.preset = no;
        return { ok: true };
    }

    /**
     * 고른 편성의 물약 칸 하나를 채우거나 비운다 [신설 2026-09-21 · R124 · ADR-0195]. `slot` = 칸 자리(0 = 앞 칸) · `null` 이면 **앞의 빈 칸** ·
     * `potionId = null` 이면 비운다. **재고를 안 본다** — 칸은 구성일 뿐이고 모자란 칸은 런에서 빈다(`presetState` 의 `short`). 같은 물약을 여러 칸에 넣어도 된다
     */
    function setPotionSlot(state, slot, potionId) {
        if (potionId !== null && !potionById(potionId)) return { ok: false, err: 'missing' };
        const p = curPreset(state);
        const slots = padSlots(state, p.potionSlots ?? []);
        let at = slot;
        if (at === null || at === undefined) {
            at = slots.indexOf(null);
            if (at < 0) return { ok: false, err: 'slotsFull' };
        } else if (!(Number.isInteger(at) && at >= 0 && at < slots.length)) return { ok: false, err: 'missing' };
        slots[at] = potionId;
        p.potionSlots = slots;
        return { ok: true, slot: at };
    }

    /** 고른 편성의 물약 칸 둘을 맞바꾼다 — **앞 칸부터 마시므로 순서가 결정이다**(빈 칸과도 바꾼다) */
    function swapPotionSlot(state, a, b) {
        const p = curPreset(state);
        const slots = padSlots(state, p.potionSlots ?? []);
        const inRange = i => Number.isInteger(i) && i >= 0 && i < slots.length;
        if (!inRange(a) || !inRange(b)) return { ok: false, err: 'missing' };
        [slots[a], slots[b]] = [slots[b], slots[a]];
        p.potionSlots = slots;
        return { ok: true };
    }

    /**
     * 고른 편성의 물약 기준을 한 칸 올리거나 내린다 [신설 2026-10-29 · R378 · SCREEN_DESIGN §15 · battle_design §7-1] — `dir` 의 부호만 본다.
     * 지금 값을 가장 가까운 칸에 맞춘 뒤 한 칸 옮기고 **끝에서 멈춘다**(거절 없음). 원정 중에도 바꾼다 — 도는 원정은 굳힌 편성의 값(`squad.potionHp`) · rng 0
     */
    function stepPotionHp(state, dir) {
        const p = curPreset(state);
        const k = Math.min(hpSteps - 1, Math.max(1, Math.round(potionHpOf(p) * hpSteps) + Math.sign(dir)));
        p.potionHp = k / hpSteps;
        return { ok: true, hpPct: p.potionHp };
    }

    /* ── 파티 ── */

    function toggleParty(state, uid, now) {
        const h = heroById(state, uid);
        if (!h) return { ok: false, err: 'missing' };
        // 원정 중에도 넣고 뺀다 [2026-09-14 · R92 · 사용자 지시] — 도는 원정은 나간 인원 그대로 싸우고(`runParty`), 바꾼 인원은 다음 원정부터다
        //   **고른 편성**에 작용한다 [2026-09-21 · R122]
        const p = curPreset(state);
        // **탐험 중인 편성은 명단이 잠긴다** — 넣기도 빼기도 거절 · 바꾸려면 편성째 부른다 [2026-10-10 · R234 · base_expedition §3-1]
        if (exploreOfPreset(state, state.presets.indexOf(p) + 1)) return { ok: false, err: 'exploring' };
        // **원정 중인 편성도 명단이 잠긴다** [2026-11-14 · R491 · base_expedition §1-5 — ~~원정 중에도 넣고 뺀다(R92)~~] — 칸 사이 포함 · 철수해야 풀린다.
        //   열어 두면 몸은 옛 부대 런에서 싸우는데 소속은 다른 편성인 엇갈림이 생겼다
        if (runningNos(state).includes(state.presets.indexOf(p) + 1)) return { ok: false, err: 'running' };
        if (p.party.includes(uid)) {
            p.party = p.party.filter(u => u !== uid);
            normalizeFormation(p);                        // 뺀 자리를 뒤가 메운다 (진형 2026-09-09)
            return { ok: true };
        }
        // 편성이 막는 상태는 **탐험 하나**다 — 전투 밖에 쓰러져 있는 영웅은 없지만(나오면 전원 회복) 나가 있는 영웅은 마을에 없다.
        //   출정 중 아웃은 편성이 아니라 출발이 본다 · ~~수색 나간 영웅~~ 은 2026-10-19 수색 삭제로 사라졌다
        if (heroBusy(state, uid) === 'explore') return { ok: false, err: 'exploring' };   // 탐험 나간 영웅도 마을에 없다 (2026-10-09)
        if (heroBusy(state, uid) === 'run') return { ok: false, err: 'running' };        // 다른 부대에서 싸우는 중 — 그 편성에서 못 데려온다 (2026-11-14 · R491)
        if (p.party.length >= limitsOf(state).party) return { ok: false, err: 'full' };
        // **한 영웅은 한 편성에만** [v38 · 2026-09-23 다부대] — 다른 편성에 들어 있으면 거기서 뺀다(거절이 아니라 이동 · 그 편성의 진형에서도 빠진다).
        //   편성이 곧 부대라 겹치면 한 사람이 두 부대에 선다. 도는 부대는 나간 인원 그대로 싸우므로 흔들리지 않는다 —
        //   옮겨 둔 탓에 그 편성이 못 나가는 것은 출발(`presetErr` 의 `busy`)이 본다
        for (const other of state.presets) {
            if (other === p || !other.party.includes(uid)) continue;
            other.party = other.party.filter(u => u !== uid);
            normalizeFormation(other);
        }
        p.party.push(uid);
        normalizeFormation(p);                            // 전열이 찬 뒤 후열로 — 새 영웅의 자리 (진형 2026-09-09)
        return { ok: true };
    }

    /**
     * 고른 편성의 **리더를 바꾼다** [신설 2026-11-14 · R487 · SCREEN_DESIGN §15] — 그 영웅을 `party` 맨 앞으로 옮긴다.
     * `party[0]` 이 리더라는 규칙은 그대로다 — 첫 자리를 고르는 길이 하나 더 생길 뿐이고 나머지 순서는 그대로다.
     * **진형은 안 건드린다** — 자리(`formation.ranks`)는 파티 순서와 따로 들고 있다(리더는 자리가 아니다).
     * 원정 · 탐험 중인 편성은 명단이 잠긴다(`toggleParty` 와 같다 — `running` · `exploring` · R491) · in-place · rng 0
     */
    function setLeader(state, uid) {
        const p = curPreset(state);
        if (!p.party.includes(uid)) return { ok: false, err: 'missing' };
        if (exploreOfPreset(state, state.presets.indexOf(p) + 1)) return { ok: false, err: 'exploring' };
        if (runningNos(state).includes(state.presets.indexOf(p) + 1)) return { ok: false, err: 'running' };   // 원정 중인 편성도 잠긴다 (R491)
        p.party = [uid, ...p.party.filter(u => u !== uid)];
        return { ok: true };
    }

    /* ~~`returnToTown(state)`~~ 는 2026-09-08 삭제 — 「출정 아웃」 폐기로 **귀환이 회복할 것이 없다**.
       회복은 런이 끝나는 순간 자동이고 상태에 남는 것이 없다(HP 는 애초에 세이브에 없다 — INTERFACE §4). */

    /* ── 난이도 바퀴 [신설 2026-10-10 · R236 · base_expedition_design §1-4] ──
       `difficulty_tier.csv` 순서대로 선다 · **첫 단이 처음부터 열린 단**이고 그 단의 깬 기록이 `progress.cleared` 다(건설 · 탐험 · 의뢰가 읽는 그 기록 — 옛 세이브도 그대로 · 예외는 건설 문턱 `difficulty:` 하나 — 그 단의 기록을 본다 · R362).
       나머지 단의 기록은 `progress.clearedIn[단]` · 단이 바꾸는 것은 지금 **몬스터 레벨**(`level_col` 이 고른 칸 레벨 열 + `level_add` — 만렙에서 자른다 · R338)과 **처치 하나의 도감 경험치**(`codex_exp` · R239) ·
       **장 순서 해금**(`chapter_gate` — 0 이면 그 단이 열리는 순간 열린 장마다 첫 칸이 열린다 · 장 안은 그대로 순서 · 헬 · R242) 셋 */
    const DIFFS = (() => {
        const rows = deps.difficulties?.length ? deps.difficulties : [{ id: 'normal', levelCol: 'dlvl', codexExp: 1, /* @include hell */ levelAdd: 0, chapterGate: 1 /* @end */ }];   // 표가 없는 조립 = 노말 한 단
        const bad = why => { throw new Error(`difficulty_tier: ${why}`); };
        const seen = new Set();
        for (const d of rows) {
            if (!d.id || seen.has(d.id)) bad(`id '${d.id}' 가 비었거나 겹친다`);
            /* @include hell */
            if (!(Number.isInteger(d.levelAdd) && d.levelAdd >= 0)) bad(`${d.id} — level_add '${d.levelAdd}'`);
            /* @end */
            // 칸 레벨 열 — 모든 칸에 1 이상 정수가 있어야 한다(빈 칸이 조용히 NaN 레벨이 되지 않게 · 2026-10-24 · R338)
            const last = d.lastChapter ?? Infinity;
            if (last !== Infinity && !(Number.isInteger(last) && last > 0)) bad(`${d.id} — last_chapter ${last}`);
            const col = d.levelCol ?? 'dlvl', hole = Object.values(deps.stages ?? {}).find(st => (last === Infinity || st.chapter <= last) && !(Number.isInteger(st[col]) && st[col] >= 1));
            if (hole) bad(`${d.id} — level_col '${col}' 이 칸 ${hole.stage_id} 에서 '${hole[col]}'`);
            if (!(Number.isInteger(d.codexExp) && d.codexExp >= 1)) bad(`${d.id} — codex_exp '${d.codexExp}'`);   // 처치 하나의 도감 경험치 (2026-10-10 · R239)
            /* @include hell */
            if (d.chapterGate !== 0 && d.chapterGate !== 1) bad(`${d.id} — chapter_gate '${d.chapterGate}' (0 · 1)`);   // 장 순서 해금 (2026-10-12 · R242)
            /* @end */
            seen.add(d.id);
        }
        return rows.map(d => ({ id: d.id, lastChapter: d.lastChapter ?? Infinity, levelCol: d.levelCol ?? 'dlvl', codexExp: d.codexExp, /* @include hell */ levelAdd: d.levelAdd, chapterGate: d.chapterGate === 1 /* @end */ }));
    })();
    const DIFF_IDS = DIFFS.map(d => d.id);
    const BASE_DIFF = DIFF_IDS[0];
    const diffById = Object.fromEntries(DIFFS.map(d => [d.id, d]));
    const includesChapter = (diff, chapter) => chapter > 0 && chapter <= (diffById[diff]?.lastChapter ?? 0);
    /** 다음 단을 여는 칸 — `[balance.csv:difficulty_unlock_chapter]` 장의 **보스 칸**(`boss_grade` = `chapter_boss`) · 단이 하나면 null · 없으면 만들 때 던진다 */
    const DIFF_GATE = (() => {
        if (DIFFS.length < 2) return null;
        const id = (deps.stageOrder ?? []).find(s => deps.stages[s].chapter === B.difficulty_unlock_chapter && deps.stages[s].boss_grade === 'chapter_boss');
        if (id == null) throw new Error(`difficulty: ${B.difficulty_unlock_chapter}장에 보스 칸(chapter_boss)이 없다 (balance.csv:difficulty_unlock_chapter)`);
        return id;
    })();
    /** 그 단의 깬 칸 — **원본**이다(읽기만 한다 · 더하기는 `markCleared`). 첫 단 = `progress.cleared` */
    const clearedList = (state, diff) => (diff === BASE_DIFF ? state.progress.cleared : state.progress.clearedIn?.[diff] ?? []);
    const markCleared = (state, diff, stageId) => {
        const list = diff === BASE_DIFF ? state.progress.cleared : ((state.progress.clearedIn ??= {})[diff] ??= []);
        if (!list.includes(stageId)) { list.push(stageId); growSquads(state); }
    };
    /** 진행이 편성을 늘렸으면 **그 자리를 곧바로 붙인다** — 빈 편성 · 빈 부대 자리 · 빈 인벤토리 · 빈 자동 분해 규칙 · 빈 기록(불러오기의 맞추기와 같은 빈 것) ·
     *  있는 것은 건드리지 않는다 · 줄어드는 길은 없다 (2026-11-24 · R571 · 건물은 `construct` 가 맞춘다) */
    function growSquads(state) {
        const n = limitsOf(state).presets;
        if (!Array.isArray(state.presets) || state.presets.length >= n) return;
        while (state.presets.length < n) state.presets.push(emptyPreset(state));
        while ((state.runs ??= []).length < n) state.runs.push(null);
        while ((state.bags ??= []).length < n) state.bags.push([]);
        while ((state.salvageRules ??= []).length < n) state.salvageRules.push(emptyRule());
        while ((state.salvageLogs ??= []).length < n) state.salvageLogs.push([]);
        while ((state.exploreRuns ??= []).length < n) state.exploreRuns.push(null);       // 탐험 판 · 결과 자리 (v54 · R590)
        while ((state.exploreResults ??= []).length < n) state.exploreResults.push(null);
    }
    /** 그 단이 열렸나 — 첫 단 · 관리자 모드는 언제나 · 아니면 **앞 단에서 여는 칸(`DIFF_GATE`)을 깼다** · 표에 없는 단은 거짓 */
    function difficultyOpen(state, diff) {
        const i = DIFF_IDS.indexOf(diff);
        if (i < 0) return false;
        if (i === 0 || openAll()) return true;
        return clearedList(state, DIFF_IDS[i - 1]).includes(DIFF_GATE);
    }
    /** 지금 고른 단 — 표에 없거나 **안 열린** 단(관리자 모드를 끈 뒤 등)이면 첫 단 */
    const curDiff = state => (difficultyOpen(state, state?.difficulty) ? state.difficulty : BASE_DIFF);
    /** 그 단에서 처치 하나가 그 몬스터에게 주는 도감 경험치 `[difficulty_tier.csv:codex_exp]` — 표에 없는 단은 첫 단 · rng 0 (2026-10-10 · R239 · monster_design §8) */
    const codexExpOf = diff => (diffById[diff] ?? diffById[BASE_DIFF]).codexExp;
    /** 그 단에서 그 칸의 몬스터 레벨 — **그 단이 고른 칸 레벨 열**(`[difficulty_tier.csv:level_col]` — 노말 · 헬 `stage.csv:dlvl` · 나이트메어 `dlvl_nightmare`) + 단의 더하기 ·
     *  만렙 `[balance.csv:hero_level_cap]` 에서 자른다 · 표에 없는 단은 `dlvl` 그대로 · rng 0 (2026-10-24 · R338 — 나이트메어 = 노말 끝에서 만렙까지 장마다 4레벨 계단) */
    const stageLevel = (stageId, diff = BASE_DIFF) => {
        const d = diffById[diff];
        return Math.min(B.hero_level_cap ?? Infinity, deps.stages[stageId][d?.levelCol ?? 'dlvl'] /* @include hell */ + (d?.levelAdd ?? 0) /* @end */);
    };
    /** 그 단에서 그 칸을 깼나 — 안 주면 고른 단 · rng 0 */
    const stageCleared = (state, stageId, diff = curDiff(state)) => clearedList(state, diff).includes(stageId);

    /** 난이도 고르기 [신설 2026-10-10 · R236] — `state.difficulty = id`. err: `missing`(표에 없는 단) · `locked`(안 열렸다). 도는 부대는 제 단을 들고 있어 안 바뀐다 · rng 0 */
    function selectDifficulty(state, id) {
        if (!DIFF_IDS.includes(id)) return { ok: false, err: 'missing' };
        if (!difficultyOpen(state, id)) return { ok: false, err: 'locked' };
        state.difficulty = id;
        return { ok: true };
    }

    /** 난이도 줄 [신설 2026-10-10 · R236 · SCREEN_DESIGN §4-1] — `cur` = 지금 고른 단(`curDiff`) · 단마다 열렸나 · `gate` = 열려면 깰 것(앞 단 · 칸 — 첫 단은 null) · rng 0 */
    function difficultyState(state) {
        return {
            cur: curDiff(state),
            list: DIFFS.map((d, i) => ({ id: d.id, open: difficultyOpen(state, d.id), /* @include hell */ levelAdd: d.levelAdd, /* @end */ gate: i === 0 ? null : { from: DIFF_IDS[i - 1], stageId: DIFF_GATE } })),
        };
    }

    /* ── 스테이지 · 원정 ── */

    /** 그 장이 열렸나 — 1장은 처음부터 · n장은 첫 단에서 n−1장 보스를 깨면 저절로 (2026-10-22 원정 건물 삭제 · R319 · construction_draft §2) */
    const chapterOpen = (state, chapter) => chapter <= limitsOf(state).chapters;
    /** 그 장을 여는 칸 — 앞 장의 보스 칸 · 1장 · `chapter_open_max` 뒤의 장은 null (R319 · R227) · 상태를 안 본다 — 잠긴 장의 한 줄 「n−1장 보스 클리어」 */
    const chapterGate = chapter => CHAPTER_GATE[chapter] ?? null;

    /** 해금 = **그 장이 열렸고**(`chapterOpen`) 첫 스테이지이거나 직전 스테이지(순서 기준)를 클리어했다 ·
     *  관리자 모드면 열린 장의 모든 스테이지가 열린 척한다(클리어 기록은 안 쓴다 · 2026-09-24 · R155 · INTERFACE §2-7) —
     *  **장 잠금은 관리자 모드도 못 건너뛴다**: `chapter_open_max` 뒤의 장은 언제나 잠겼다 [2026-10-09 사용자 지시 · ADR-0552 · R227]
     *  **난이도 `diff`(기본 고른 단)** [2026-10-10 · R236] — 그 단이 안 열렸으면 거짓 · 직전 칸은 **그 단의 기록**으로 센다(나이트메어는 1-1 부터)
     *  **장 순서 해금이 없는 단**(`chapter_gate` = 0 · 헬) [2026-10-12 사용자 · R242] — 단이 열렸으면 열린 장마다 **첫 칸**이 참(앞 장의 마지막 칸을 안 본다) · 장 안의 칸은 그대로 직전 칸 */
    function stageUnlocked(state, stageId, diff = curDiff(state)) {
        const i = deps.stageOrder.indexOf(stageId);
        if (i < 0 || !chapterOpen(state, deps.stages[stageId]?.chapter)) return false;
        if (!includesChapter(diff, deps.stages[stageId].chapter) || !difficultyOpen(state, diff)) return false;
        if (openAll() || i === 0) return true;
        const prev = deps.stageOrder[i - 1];
        /* @include hell */
        if (!diffById[diff].chapterGate && deps.stages[prev].chapter !== deps.stages[stageId].chapter) return true;
        /* @end */
        return clearedList(state, diff).includes(prev);
    }

    /** 두 스테이지가 **같은 장소**의 칸인가 — 장소 = (`chapter`, `stage_num`) · 칸 = `cell` (2026-09-29 · PLAN_stage_segments D1 · D4) */
    const samePlace = (a, b) => {
        const x = deps.stages[a], y = deps.stages[b];
        return !!x && !!y && x.chapter === y.chapter && x.stage_num === y.stage_num;
    };

    /**
     * 이긴 런 다음에 갈 칸 [신설 2026-09-29 · PLAN_stage_segments D8 · base_expedition_design §1] — rng 0 · 상태를 안 바꾼다.
     *   `cycle`(반복 켬) = **장소 안 순환** — 다음 칸 · 마지막 칸 뒤는 첫 칸 · 칸이 하나인 장소는 그 칸.
     *   아니면 **전진** — 표 순서의 다음 칸. 그 칸이 **잠겼거나(장이 안 열림) 없으면 같은 칸**을 다시 돈다(멈추지 않는다)
     *   `diff` = 그 부대가 도는 단 — 잠김을 그 단의 기록으로 센다 (2026-10-10 · R236) · 단 안의 칸만 고른다 — 바퀴를 넘는 것은 `nextRepeat` 이 가른다 (2026-10-24 · R354)
     */
    function nextStageOf(state, stageId, cycle, diff = curDiff(state)) {
        if (cycle) {
            const cells = deps.stageOrder.filter(id => samePlace(id, stageId));
            return cells[(cells.indexOf(stageId) + 1) % cells.length] ?? stageId;
        }
        const nx = deps.stageOrder[deps.stageOrder.indexOf(stageId) + 1];
        return nx != null && stageUnlocked(state, nx, diff) ? nx : stageId;
    }

    /**
     * 진 런 다음에 갈 칸 [신설 2026-11-02 사용자 「보스한테 지면 바로 보스 도전하지말고 이전스테이지로 돌아가도록」 · R417 · base_expedition_design §1] — rng 0 · 상태를 안 바꾼다.
     *   챕터보스 칸이면 **표 순서의 바로 앞 칸**(잠겼거나 없으면 같은 칸) · 나머지는 같은 칸. 장소가 바뀌어 반복(장소 안 순환)은 `departRun` 이 끈다
     */
    function lostStageOf(state, stageId, diff = curDiff(state)) {
        if (!isChapterBoss(stageId)) return stageId;
        const pv = deps.stageOrder[deps.stageOrder.indexOf(stageId) - 1];
        return pv != null && stageUnlocked(state, pv, diff) ? pv : stageId;
    }

    /* ── 챕터보스 재등장 [신설 2026-10-10 · R240 · base_expedition_design §1-2 · 사용자 「보스는 죽으면 … 1분동안 대기」] ──
       죽은 챕터보스는 [balance.csv:boss_respawn_sec] 동안 안 돌아온다 — **부대가 아니라 칸 × 단의 상태**라 그동안 어느 부대도 그 칸으로 못 나간다.
       세이브에는 **죽은 실제 시각**을 적는다(돌아오는 시각이 아니라) — 손잡이를 바꾸면 곧바로 먹는다. 실제 시각은 화면 층만 알아서(배속) 런이 끝난 순간 알려 준다 */
    const bossKey = (diff, stageId) => `${diff}|${stageId}`;
    const isChapterBoss = stageId => deps.stages[stageId]?.boss_grade === 'chapter_boss';

    /** 그 칸 × 단의 챕터보스가 돌아오는 시각(ms) — 적힌 것이 없으면 null · 지난 시각이어도 돌려준다(비교는 부르는 쪽의 `now`) · rng 0 */
    function bossRespawnAt(state, stageId, diff = curDiff(state)) {
        const at = state.bossDown?.[bossKey(diff, stageId)];
        return Number.isFinite(at) ? at + B.boss_respawn_sec * 1000 : null;
    }
    const respawnErr = (state, stageId, diff, now) => (bossRespawnAt(state, stageId, diff) ?? -Infinity) > now ? 'respawn' : null;

    /**
     * 런이 실제로 끝난 순간을 알린다 — **이긴 챕터보스 칸**이면 그 칸 × 단의 보스가 그 순간 죽은 것으로 적는다(같은 키는 덮는다 · 이미 돌아온 키는 걷는다).
     * `endedAt` = `nextRepeat` 에 넘기는 것과 같은 값(화면 층이 잰다 · `resolveBattle` 은 자기 `now`) · 진 런 · 철수 · 끊김 · 다른 칸은 아무것도 안 한다 · rng 0
     * @returns 적었나
     */
    function noteRunEnd(state, run, endedAt) {
        if (!run?.done || run.report?.won !== true || !isChapterBoss(run.stageId) || !Number.isFinite(endedAt)) return false;
        const down = state.bossDown ?? (state.bossDown = {});
        for (const [k, at] of Object.entries(down)) if (at + B.boss_respawn_sec * 1000 <= endedAt) delete down[k];
        down[bossKey(run.difficulty ?? BASE_DIFF, run.stageId)] = endedAt;
        return true;
    }

    function canDepart(state, stageId, now, no = state.preset, diff = curDiff(state)) {
        // **그 편성의** 원정이 도는 중이어도 막지 않는다 — 보내면 `departRun` 이 그 부대를 끊는다 (R92 · 다른 부대는 안 건드린다)
        //   원정은 건물 밖이다 — 처음부터 열려 있어 `hasFeature` 를 묻지 않는다 (2026-09-25 · R161 · 원정 건물은 2026-10-22 에 걷혔다 · R319)
        //   난이도 `diff`(기본 고른 단 · R236) — 그 단이 안 열렸거나 그 단에서 아직 못 들어가는 칸이면 `locked`
        if (!stageUnlocked(state, stageId, diff)) return 'locked';
        // 챕터보스가 죽어 있다 — 그 칸 × 단의 보스가 돌아올 때까지 어느 편성도 못 나간다 (2026-10-10 · R240)
        const wait = respawnErr(state, stageId, diff, now);
        if (wait) return wait;
        // 편성 `no`(기본 고른 편성)로 나간다 [2026-09-21 · R122] — 없는 편성 · 빈 파티 · **수색 나간 영웅이 든 편성**은 못 나간다.
        //   편성은 계획이라 든 채로 수색을 보낼 수 있고 여기서 막는다. ~~「아웃을 빼고 아무도 안 남으면」~~ 은 2026-09-08 삭제 —
        //   아웃이 런을 넘지 않으므로 언제나 전원이 나간다 (base_expedition_design §1-1)
        //   **다부대** [2026-09-23] — 다른 부대에서 싸우는 영웅이 든 편성(`busy`) · 도는 부대가 이미 상한만큼(`full`)도 여기서 막는다
        // 그 편성 자신의 탐험 판은 막지 않는다 — 출발이 그 판을 걷는다(모은 것 · 표 없이 · 2026-11-15 사용자 · R500 · R590 D16) · ~~끝난 탐험 결과의 `bagFull`~~ 옛 시간제와 함께 걷음
        return presetErr(state, presetAt(state, no), no);
    }

    /** 출정 레벨 차이 — 판정만 · rng 0 [2026-11-02 · R418 · SCREEN_DESIGN §4-1] · 평균은 반올림해 화면이 읽는 두 수의 차이가 곧 `gap` 이다 · 파티가 비었으면 null */
    function departLevelGap(state, stageId, no = state.preset, diff = curDiff(state)) {
        const lvs = partyOf(state, no).map(uid => heroById(state, uid)?.level).filter(Number.isFinite);
        if (!lvs.length) return null;
        const avg = Math.round(lvs.reduce((a, b) => a + b, 0) / lvs.length);
        const level = stageLevel(stageId, diff);
        const gap = Math.abs(level - avg);
        return { avg, level, gap, warn: gap >= B.depart_level_gap_warn };
    }
    /** 그 편성이 마지막으로 나간 곳 — `departRun` · `exploreSend` 가 적는다 · 이 필드 전의 세이브는 그 부대의 최신 리포트로 원정만 낸다 · 복사본 · rng 0 [2026-11-02 · R418 · SCREEN_DESIGN §4] */
    function lastGoOf(state, no = state.preset) {
        const p = presetAt(state, no);
        if (!p) return null;
        if (p.lastGo) return { ...p.lastGo };
        const r = state.reports.find(x => (x.preset ?? 1) === no && deps.stages[x.stageId]);
        return r ? { kind: 'run', stageId: r.stageId, difficulty: r.difficulty ?? BASE_DIFF } : null;
    }

    /* ~~`stageLevelState(state, stageId)`~~ · ~~`setStageLevel(state, stageId, level)`~~ 은 2026-09-29 삭제 — **위험도(스테이지 레벨 올리기 · R87) 폐지**
       [사용자 「위험도 없어 이제」 · PLAN_expedition_window D1 · D3]. 몬스터 레벨은 **칸의 기본 레벨 `stage.csv:dlvl` 고정**이고 플레이어가 바꾸는 숫자가 없다.
       옛 세이브의 올린 양(`progress.levelUp`)은 로드가 지운다 · 결과 코드 `range` 도 함께 사라졌다 */

    /* ~~`activeParty(state, stageId)`~~ · ~~`continuing`~~ 은 2026-09-08 삭제 — 「출정 아웃」 폐기.
       반복으로 잇는 런에도 **전원이 다시 나간다**(런이 끝나면 회복 · base_expedition_design §1-1 개정 09-08). */

    /**
     * 출발 때 굳힌 옵션 줄 — 그 편성의 **열린 칸 카드의 옵션 줄**(`tactic.lineOf` 모양 · 칸 순) [2026-09-21 · R130 · R586 · tactic_card_design §2-4]. 원정은 이것만 산다:
     *   도중 장착 · 인챈트 · 새로 열린 칸은 다음 런부터(철수하고 다시 보낼 때)
     */
    const tacticSnap = (state, no) => slotLines(state, no).flatMap(s => s.lines);
    /**
     * 굳힌 줄을 **지금 그 인원 · 장비로** 잰다 (R130 · R586) — 리더 몫 · 죄종 점수 몫이 교체를 따라 움직인다(교체는 그 순간부터 — base_expedition_design §1-5) ·
     *   조건이 없어 `active` 는 언제나 참이다(옛 모양 호환) · 읽을 수 없는 줄은 뺀다
     */
    const snapMeasure = (state, snap, party) => {
        const ctx = TC.contextOf(partyMembers(state, party));
        return snap.map(l => TC.lineOf(l)).filter(Boolean).map(option => ({ option, ...TC.measure(option, ctx), active: true }));
    };
    /** 잰 줄 하나 → `bonusOf` 가 받는 줄 — 값은 **리더 몫 · 죄종 점수 몫을 탄 적용 값**(`measure` 의 `value` · 2026-10-24 · R340 · tactic_card_design §6-2) */
    const applied = m => ({ ...m.option, value: m.value });

    // 액티브는 **전투 안에서만** 산다 — 쿨·창·배리어는 HP 와 같은 취급이라 세이브에 넣지 않는다 (INTERFACE §4)
    // `snap` = 원정이 출발 때 굳힌 옵션 줄(`departRun`) — 있으면 그 줄을 지금 인원 · 장비로 잰 적용 값을 보너스로 넘긴다 (R130 · R586). 없으면 편성의 칸을 지금 센다
    const partyUnits = (state, uids, no = state.preset, snap = null, fixed = null) => {
        const p = presetAt(state, no) ?? curPreset(state);   // 편성 `no` — 원정은 나간 편성을 넘긴다 (R122)
        // 자리 — 전투가 「앞」을 읽는 유일한 입력 (진형 2026-09-09) · 둘째 라운드부터는 안 읽힌다(`refit`) · 원정은 **출발 때 굳힌 자리**다(`fixed.byUid` — 이어 가는 런은 처음 나간 편성의 자리 · 2026-09-29)
        const byUid = fixed?.byUid ?? formationOf(p).byUid;
        const list = uids ?? p.party;
        const base = snap ? TC.bonusOf(snapMeasure(state, snap, list).map(applied)) : undefined;
        // 신단 [2026-09-29 · base_expedition_design §1-2] — 그 런이 입는 신단(`fixed.shrine`)을 **전술 보너스와 같은 채널에** 더한다 · 새 곱셈 층이 없다
        const tactic = fixed?.shrine ? withShrine(base ?? tacticBonus(state, list, no), fixed.shrine) : base;
        return list.map(uid => {
            const h = heroById(state, uid);
            return {
                uid, combat: heroCombat(state, h, list, no, tactic),  // 리더 · 죄종 점수도 이 인원으로 센다 — 원정은 나간 인원이다 (R92) · 칸은 나간 편성의 것 (R129) · 출발 때 굳힌 줄만 (R130 · R586)
                stats: h.stats,                           // 기본 능력치 — 스킬 계수가 시전 순간 읽는다 (skill.js scaleDef · 2026-09-10 R72)
                // 둘째 칸 = 책으로 배운 스킬(`h.bookSkill`) — ~~무기가 든 스킬~~ 2026-09-29 R179 · 낀 장비의 특정 스킬 +n 이 고유 · 배운 칸 레벨에 더해진다(2026-10-08 · R225)
                actives: SK.activesFor(h, { skillPlus: I.skillPlusOf(heroItems(state, h)) }),
                weaponGroup: weaponGroupOf(state, h),     // 든 무기군 · 맨손 null — 무기가 필요한 스킬은 그 직업 무기를 들어야 나간다(battle · skill.fitsWeapon · R187 · R204 · skill_design §2-2)
                rank: byUid[uid] ?? 0,                    // 배치가 없으면 전열 — 뒤에 숨는 유닛을 만들지 않는다
                // 시작 순서 — 정한 영웅(`h.skillOrder`)은 그 칸 순서 · 안 정하면 판마다 섞는다 (2026-11-16 · R515 · battle_design §5)
                startOrder: Array.isArray(h.skillOrder) && h.skillOrder.length ? 'fixed' : 'random',
            };
        });
    };

    /* ── 원정 — **라운드 단위로 진행한다** [2026-09-14 · R89 · base_expedition_design §1-1 · 사용자 확정] ──
       출발(`departRun`)이 첫 라운드를 열고, **재생 시각을 따라 걸음마다**(`stepRun` · R130) 엔진을 그 시각까지만 민다 — 라운드가 끝나면
       **이긴 라운드만** 정산하고 경계에서 갈아입는다. 원정 중 장비 · 스킬 트리 교체는 **다음 걸음의 첫머리 = 바꾼 시각**에 먹는다
       (보스 라운드 도중도 포함 · base_expedition_design §1-5) — 보상이 들어오는 시각이 곧 라운드가 끝나는 시각이다.
       ~~런은 출발 시점에 통째로 정산된다 — 관전은 재생일 뿐~~ 은 폐기: 드롭이 실시간이 아니었고(출발 순간 가방에 다 들어갔다)
       건너뛰기 → 다시 출발로 원정을 몇 초에 하나씩 돌릴 수 있었다.
       런 핸들은 **세이브에 안 든다** — 전투 안의 HP · 쿨 · 창과 같은 취급이다. 게임이 꺼지면 그 원정은 끊긴다(`closeRun`) */

    /** 리포트의 레벨업 — 영웅마다 한 줄로 합친다(`from` = 원정 전 · `to` = 지금) */
    const mergeLevelUp = (list, lu) => {
        const had = list.find(x => x.uid === lu.uid);
        if (!had) { list.push({ ...lu, gains: {} }); return; }
        had.to = lu.to;
        had.points = (had.points ?? 0) + (lu.points ?? 0);
    };

    /**
     * 그 부대의 도는 리포트 — 판정이 아직 없고(`reason: null`) 그 부대가 나간 시각의 것. 안 돌면 null.
     * **편성 번호로 가린다** [v38 · 2026-09-23 다부대] — 부대가 여럿이면 `reason: null` 인 리포트도 여럿이라 시각만으로는 못 가린다(`report.preset`)
     */
    const liveReport = (state, no) => {
        const run = runAt(state, no);
        return run?.active ? state.reports.find(r => r.preset === no && r.at === run.lastAt && r.reason === null) ?? null : null;
    };

    /** 끝났거나 **끊긴** 원정의 핸들인가 — 끊기(새 출발 · `closeRun`)는 핸들 없이 리포트 판정만 세운다 (R92) */
    const runOver = run => !run || run.done || run.report.reason !== null;
    // 세이브를 불러온 뒤 남은 옛 핸들로 반환된 판을 다시 정산하지 못하게 한다.
    const ownsRun = (state, run) => {
        const slot = runAt(state, run?.preset);
        return !!run && !!slot && slot.stageId === run.stageId && slot.difficulty === run.difficulty
            && slot.stageSeeds?.sequence === run.seq && outReport(state, run.preset) === run.report;
    };
    const liveRun = (state, run) => !runOver(run) && ownsRun(state, run) && runAt(state, run.preset).active;

    /**
     * 나가 있는 부대의 마지막 리포트 — 도는 중이면 그 런의 리포트(`liveReport` 와 같다) · **칸 사이면 막 끝난 런의 리포트**다 · 안 나가 있으면 null [2026-09-29].
     * 이어 가는 런은 처음 나간 편성 그대로 나가므로(`departRun` 의 `prev`) 칸 사이에도 이 리포트의 `party` 가 곧 그 부대의 인원이다 ·
     * 재도전이 고친 편성으로 나가도(2026-10-24) 바뀌는 것은 다음 런이 선 순간이다 — 칸 사이엔 막 진 런의 인원이 나가 있다
     */
    const outReport = (state, no) => {
        const run = runAt(state, no);
        return run && (run.active || run.auto === true) ? state.reports.find(r => r.preset === no && r.at === run.lastAt) ?? null : null;
    };

    /**
     * 지금 **나가 있는** 영웅 — 그 부대가 나갈 때의 인원 [신설 2026-09-14 · R92 · **다부대 2026-09-23** · **칸 사이 포함 2026-09-29**]. 원정 중에도 편성을 바꾸고 고르므로 **그 편성의 지금 파티**와 다를 수 있다 —
     * 파티에서 뺀 영웅도 **철수할 때까지** 나가 있고(이어 가는 런도 처음 나간 인원 그대로다), 새로 넣은 영웅은 안 나간다. 해고가 이것으로 막는다(`heroBusy` · 전직은 2026-10-24 부터 안 막는다).
     * **런이 끝나 다음 칸을 기다리는 동안도 든다**(`runningNos`) — 칸 사이에 다른 일을 시키는 틈이 없다. 나가 있는 부대가 없으면 `[]`.
     * `no` 를 주면 **그 부대**의 인원, 안 주면 **나가 있는 모든 부대를 합친 것**(중복 없음 · 편성 번호 순)
     */
    function runParty(state, no) {
        if (no !== undefined) return outReport(state, no)?.party.slice() ?? [];
        const out = [];
        for (const n of runningNos(state)) for (const uid of outReport(state, n)?.party ?? []) if (!out.includes(uid)) out.push(uid);
        return out;
    }

    /**
     * 그 영웅이 나가 있는 부대 — 편성 번호 · 안 나가 있으면 null [신설 2026-09-23 · 다부대 · 칸 사이 포함 2026-09-29].
     * `heroBusy` 가 `'run'` 이라고만 말하는 자리에서 **어느 부대인지**가 필요할 때 읽는다(영웅 띠 · 출발의 `busy`).
     * 한 영웅은 한 부대에만 서므로 답은 하나다 · rng 0
     */
    const runOf = (state, uid) => runningNos(state).find(n => (outReport(state, n)?.party ?? []).includes(uid)) ?? null;

    /**
     * 영웅이 지금 하는 일 — `'run'`(**나가 있는 어느 부대든** 그 인원 · 칸 사이 포함 · 철수해야 풀린다 · `runParty` · 어느 부대인지는 `runOf`) · `'explore'`(탐험 나감) · `'advance'`(전직 중) · `null`(마을) [신설 2026-09-22 · INTERFACE §2-7].
     * **영웅을 붙잡는 활동의 판정은 여기 한 곳이다** — 편성 · 출발 · 해고 · 수색 · 화면의 「지금 하는 일」이 모두 이것을 읽는다.
     *   전직처럼 영웅을 붙잡는 활동이 생기면 여기에 더한다(흩어져 있던 `runParty(…).includes` · `search.heroUid ===` 를 걷었다 — 2026-09-22 구조 감사).
     * ~~`'search'`(수색 나감)~~ 은 2026-10-19 수색 삭제로 사라졌다 — 찾아온 영웅은 영웅을 붙잡지 않는다.
     * 쓰러짐(`result.downed`)은 하는 일이 아니라 **전투 안의 상태**다 — 원정 밖 행동을 아무것도 막지 않는다 (R300)
     */
    function heroBusy(state, uid) {
        if (exploreOf(state, uid)) return 'explore';   // 탐험 나감 — 결과를 받을 때까지 (2026-10-09)
        if (runParty(state).includes(uid)) return 'run';
        if (advancingOf(state, uid)) return 'advance';   // 도서관에서 전직하는 중 (2026-09-28 · R16 · 도서관 2026-10-09)
        return null;   // ~~'dispatch' — 자원 자리~~ 2026-10-18 퇴역(연구소에 영웅이 안 앉는다 · R283)
    }

    /* ── 전직 — 도서관 작업 [신설 2026-09-28 · R16 · skill_design §4 · GAME_DESIGN §9 09-27 · INTERFACE §2-7 · 2026-10-09 ~~훈련장~~ → 도서관 r2 · R231 · 2026-10-16 → r3 · R263] ──
       갈래는 직업마다 셋(`advance.csv`) · **갈래는 되돌릴 수 없다** · 영웅을 넣어 두면 `[balance.csv:advance_hours]` 뒤에 끝난다.
       전직 스킬은 그 갈래의 `skill.csv` 행(`owner_kind=advance`) 중 **하나를 전직 포인트로 배운다**(무료 · 2026-11-13 R471) — 배운 것이 액티브 전직 칸(`skill.activesFor`)
       전직 트리 [2026-11-13 · R471 · advance_tree_draft §1] — **공통 줄**(갈래 칸 셋 · `advance_common.csv`) · **스킬 줄**(크기 · 변형 1 · 변형 2 · `advance_node.csv`) ·
       마스터리와 같은 공용 스킬 포인트 · 줄마다 합 ≤ `[balance.csv:advance_row_points]` · 칸마다도 같은 상한 · 레벨 문턱 없음(갈래가 서면 다 열린다) · 되돌리면 그 랭크만큼 돌아온다 */
    const advanceRows = (deps.advances ?? []).map(r => ({
        id: r.advance_id, cls: r.class_id, order: Number(r.sort_order) || 0, name: { ko: r.name_kr, en: r.name_en, zh: r.name_zh },
        desc: { ko: r.desc_kr ?? '', en: r.desc_en ?? '', zh: r.desc_zh ?? '' },   // 갈래를 상징하는 한 줄 (2026-09-28 사용자 지시)
    })).sort((a, b) => a.order - b.order);
    const advanceById = Object.fromEntries(advanceRows.map(a => [a.id, a]));
    (() => {
        const bad = why => { throw new Error(`advance: ${why}`); };
        const seen = new Set();
        for (const a of advanceRows) {
            if (!a.id || seen.has(a.id)) bad(`advance_id '${a.id}'`);
            seen.add(a.id);
            if (!a.cls) bad(`${a.id} — class_id 가 없다`);
            if (!a.name.ko || !a.name.en) bad(`${a.id} — 이름이 비었다`);
            if (!a.desc.ko || !a.desc.en) bad(`${a.id} — 설명이 비었다`);
        }
        // 전직 스킬 행은 있는 갈래를 가리켜야 한다 — 모르는 갈래의 스킬은 아무도 못 배운다
        for (const d of SK?.list ?? []) if (d.ownerKind === 'advance' && !advanceById[d.ownerId]) bad(`skill ${d.id} — 모르는 갈래 '${d.ownerId}'`);
    })();
    /** 갈래의 스킬 — `priority` 순 */
    const advanceSkills = id => (SK?.list ?? []).filter(d => d.ownerKind === 'advance' && d.ownerId === id)
        .sort((a, b) => a.priority - b.priority).map(d => d.id);
    /** 스킬 줄 · 공통 줄 랭크 — 칸 셋 · 줄마다 합 ≤ P (2026-11-13 R471) · 세이브 정리 · 찍기가 같은 규칙을 쓴다 */
    const ADV_P = B.advance_row_points;
    const advNat = v => (Number.isInteger(v) && v > 0 ? v : 0);
    const advSum = a => a.reduce((n, v) => n + v, 0);
    const advFit = a => { let left = ADV_P; return a.map(v => { const k = Math.min(v, ADV_P, left); left -= k; return k; }); };
    const advRow = h => [advNat(h?.advanceUp), advNat(h?.advanceVar?.[0]), advNat(h?.advanceVar?.[1])];
    const advCom = h => [0, 1, 2].map(i => advNat(h?.advanceCommon?.[i]));
    /** 랭크를 영웅에 쓴다 — 0 은 키가 없다(세이브가 옛 모양 그대로 남는다) */
    function advWrite(h, row, com) {
        if (row[0] > 0) h.advanceUp = row[0]; else delete h.advanceUp;
        if (row[1] > 0 || row[2] > 0) h.advanceVar = [row[1], row[2]]; else delete h.advanceVar;
        if (com.some(v => v > 0)) h.advanceCommon = com.slice(); else delete h.advanceCommon;
    }
    /** 전직 트리에 쓴 공용 포인트 — 스킬 줄(크기 · 변형) + 공통 줄. 배움은 전직 포인트라 안 센다 (R471) */
    const advanceSpentOf = h => advSum(advRow(h)) + advSum(advCom(h));
    const skillPointsOf = h => {
        const spent = Object.values(h?.mastery ?? {}).reduce((n, rank) => n + rank, 0) + advanceSpentOf(h);
        const free = h?.masteryPoints ?? 0;
        return { have: free + spent, spent, free };
    };
    const advancingList = state => state.advancing ?? [];
    const advancingOf = (state, uid) => advancingList(state).find(x => x.uid === uid) ?? null;
    const advanceMs = () => (openAll() ? 0 : Math.max(0, B.advance_hours ?? 0) * 3600000);
    /** 지금 시작하면 나올 거절 — `advanceStart` 와 카드(`advanceState`)가 이 하나를 읽는다 */
    const advanceErr = (state, uid, branchId = null) => {
        if (!hasFeature(state, 'advance')) return 'unbuilt';
        const h = heroById(state, uid);
        if (!h) return 'missing';
        if (branchId !== null && advanceById[branchId]?.cls !== h.cls) return 'class';
        if (h.advance) return 'done';
        if (advancingOf(state, uid)) return 'working';
        if (h.level < B.advance_unlock_level) return 'level';   // 관리자 모드도 본다 (2026-10-14 사용자 「30레벨이 안됬는데 전직이 되는데?」 · 스킬북 문턱과 같다)
        // 원정에서 싸우는 중이어도 된다 — 갈래만 정하고 전투에 안 걸린다 · 배운 전직 스킬은 다음 걸음 첫머리의 `refit` 이 먹는다 (2026-10-24 사용자 지시 · ~~`running`~~)
        if (heroBusy(state, uid) === 'explore') return 'exploring';   // 탐험 나감 (2026-10-09)
        // 전직 비용 [2026-10-29 · R373 · skill_design §4 · 사용자 「5만으로해보자」] — 골드 [balance.csv:advance_gold] 를 내면 바로 끝난다(시간 없음 — advance_hours 0)
        if ((state.resources.gold ?? 0) < B.advance_gold) return 'gold';
        return null;
    };
    function advanceState(state, uid, now) {
        const h = heroById(state, uid);
        const w = h ? advancingOf(state, uid) : null;
        const span = w ? Math.max(1, w.until - w.since) : 1;
        const pts = skillPointsOf(h);
        const row = advRow(h), com = advCom(h);
        const cells = h?.advance ? SK?.commons?.get(h.advance) ?? [] : [];
        const tail = h?.advanceSkill ? SK?.tails?.get(h.advanceSkill) ?? null : null;
        // 칸 하나를 +1 할 수 있나 — 포인트 · 칸 상한 · 줄 합 (R471)
        const canUp = (a, i) => pts.free > 0 && a[i] < ADV_P && advSum(a) < ADV_P;
        return {
            open: hasFeature(state, 'advance'),
            need: { have: h?.level ?? 0, need: B.advance_unlock_level },
            gold: { have: state.resources.gold ?? 0, need: B.advance_gold },   // 전직 비용 (R373)
            hero: {
                advance: h?.advance ?? null, skill: h?.advanceSkill ?? null,
                lv: h?.advanceSkill ? 1 + row[0] : 0,
                points: pts,
                // 전직 포인트 — 전직 스킬 배우기 몫(갈래가 서면 하나 · 배우면 쓴다 · 되돌리면 돌아온다) · 스킬 창 포인트 칸이 읽는다 (2026-11-14)
                learnPts: { have: h?.advance ? 1 : 0, free: !!h?.advance && !h.advanceSkill ? 1 : 0 },
                rowMax: ADV_P,
                // 공통 줄 — 칸마다 랭크 · 지금 값 · 다음 랭크 값(5랭크면 null) · 찍을 수 있나 (R471)
                common: cells.map((c, i) => ({ slot: c.slot, name: c.name, stat: c.stat, tag: c.tag, effect: c.effect, unit: c.unit, rank: com[i],
                    value: SK.commonValue(c, com[i]), next: com[i] < ADV_P ? SK.commonValue(c, com[i] + 1) : null, canUp: canUp(com, i), canDown: com[i] > 0 })),
                // 스킬 줄 — 크기 · 변형 1 · 변형 2 (R471)
                row: tail ? SK.ROW_SLOTS.map((slot, i) => ({ ...tail[slot], rank: row[i], canUp: canUp(row, i), canDown: row[i] > 0 })) : [],
                canLearn: !!h?.advance && !h.advanceSkill,
                canLevelUp: !!h?.advanceSkill && canUp(row, 0),
                // 전직 트리 어디든 +1 할 칸이 있나 — 알림 · 점(`game.notices` · 화면)이 읽는다
                canRank: (!!h?.advanceSkill && [0, 1, 2].some(i => canUp(row, i))) || (cells.length > 0 && [0, 1, 2].some(i => canUp(com, i))),
                working: w ? { branch: w.branch, since: w.since, until: w.until, frac: Math.min(1, Math.max(0, (now - w.since) / span)) } : null,
            },
            branches: h ? advanceRows.filter(a => a.cls === h.cls).map(a => ({ id: a.id, name: a.name, desc: a.desc, skills: advanceSkills(a.id),
                common: (SK?.commons?.get(a.id) ?? []).map(c => ({ slot: c.slot, name: c.name, stat: c.stat, unit: c.unit, per: c.per, rank5: c.rank5 })) })) : [],
            // 그 영웅 직업 갈래의 스킬마다 스킬 줄 칸 셋 — 고르기 전 설명용(`advance_node.csv`)
            nodes: h ? Object.fromEntries(advanceRows.filter(a => a.cls === h.cls).flatMap(a => advanceSkills(a.id))
                .map(id => [id, SK?.tails?.has(id) ? SK.ROW_SLOTS.map(slot => SK.tails.get(id)[slot]) : []])) : {},
            err: advanceErr(state, uid),
        };
    }
    function advanceStart(state, uid, branchId, now) {
        const err = advanceErr(state, uid, branchId);
        if (err) return { ok: false, err };
        const until = now + advanceMs();
        state.resources.gold -= B.advance_gold;
        state.advancing = [...advancingList(state), { uid, branch: branchId, since: now, until }];
        advanceSettle(state, now);   // 관리자 모드(시간 0)는 곧바로 끝난다
        return { ok: true, until };
    }
    function advanceSettle(state, now) {
        const done = [];
        state.advancing = advancingList(state).filter(w => {
            if (w.until > now) return true;
            const h = heroById(state, w.uid);
            if (h && !h.advance) { h.advance = w.branch; h.advanceSkill = null; advWrite(h, [0, 0, 0], [0, 0, 0]); done.push(w.uid); }
            return false;
        });
        return { done };
    }
    /** 전직 스킬 배우기 — **전직 포인트**(갈래가 서면 하나 · 무료 · 2026-11-13 R471 — ~~공용 포인트 1~~) · 하나만 · 되돌리면 다시 고른다 */
    function advanceLearn(state, uid, skillId) {
        const h = heroById(state, uid);
        if (!h) return { ok: false, err: 'missing' };
        if (!h.advance) return { ok: false, err: 'none' };
        if (h.advanceSkill) return { ok: false, err: 'learned' };
        if (!advanceSkills(h.advance).includes(skillId)) return { ok: false, err: 'skill' };
        h.advanceSkill = skillId;
        return { ok: true };
    }
    /** 전직 스킬 되돌리기 — 스킬 줄(크기 · 변형)에 넣은 공용 포인트를 전부 돌려준다 · 공통 줄은 갈래 몫이라 그대로 (R471) */
    function advanceForget(state, uid) {
        const h = heroById(state, uid);
        if (!h) return { ok: false, err: 'missing' };
        if (!h.advanceSkill) return { ok: false, err: 'empty' };
        const refunded = advSum(advRow(h));
        h.masteryPoints = (h.masteryPoints ?? 0) + refunded;
        h.advanceSkill = null;
        advWrite(h, [0, 0, 0], advCom(h));
        return { ok: true, refunded };
    }
    /**
     * 전직 트리 칸 하나 ±1 [2026-11-13 · R471 · advance_tree_draft §1 · INTERFACE §2-7] — `line` = `common`(공통 줄 · 갈래가 있으면) · `skill`(스킬 줄 · 배운 스킬이 있으면) ·
     *   `slot` = 0 · 1 · 2(스킬 줄은 크기 · 변형 1 · 변형 2) · `delta` = +1 · −1. +1 은 공용 포인트 1 · 칸 상한 · 줄 합 ≤ `advance_row_points` ·
     *   −1 은 그 포인트를 돌려준다(롤백 — skill_design §5). 도는 원정이면 다음 걸음 첫머리의 `refit` 이 먹는다(마스터리와 같다) · rng 0
     */
    function advanceRank(state, uid, line, slot, delta) {
        const h = heroById(state, uid);
        if (!h) return { ok: false, err: 'missing' };
        if (!h.advance) return { ok: false, err: 'none' };
        if (line !== 'common' && line !== 'skill') return { ok: false, err: 'line' };
        if (line === 'skill' && !h.advanceSkill) return { ok: false, err: 'empty' };
        if (![0, 1, 2].includes(slot) || (delta !== 1 && delta !== -1)) return { ok: false, err: 'slot' };
        const row = advRow(h), com = advCom(h);
        const a = line === 'skill' ? row : com;
        if (delta > 0) {
            if ((h.masteryPoints ?? 0) < 1) return { ok: false, err: 'points' };
            if (a[slot] >= ADV_P) return { ok: false, err: 'cellMax' };
            if (advSum(a) >= ADV_P) return { ok: false, err: 'rowMax' };
            h.masteryPoints -= 1;
            mmNoteEvent(state, 'mastery');   // 메인미션 「마스터리 포인트 찍기」 — 공용 지갑을 쓴 것 (R583)
        } else {
            if (a[slot] <= 0) return { ok: false, err: 'zero' };
            h.masteryPoints = (h.masteryPoints ?? 0) + 1;
        }
        a[slot] += delta;
        advWrite(h, row, com);
        return { ok: true, rank: a[slot] };
    }
    /** 전직 스킬 크기 +1 — `advanceRank(…, 'skill', 0, +1)` 의 짧은 이름(옛 메인 +1 · 레벨 문턱은 2026-11-13 퇴역) */
    function advanceLevelUp(state, uid) {
        const r = advanceRank(state, uid, 'skill', 0, 1);
        return r.ok ? { ok: true, lv: 1 + (heroById(state, uid).advanceUp ?? 0) } : r;
    }

    /** 만렙 뒤 별 하나 → 기본 능력치 하나 +1 [신설 2026-11-11 · hero_design §5 · INTERFACE §2-7] — **되돌리는 길이 없다**(화면이 확인을 받는다) ·
     *   최종 상한 `hero_attr_max` 에서 멈춘다 · rng 0 · 도는 원정이면 마스터리처럼 다음 걸음의 `refit` 이 먹는다 */
    function spendStar(state, uid, statId) {
        const h = heroById(state, uid);
        if (!h) return { ok: false, err: 'missing' };
        if (!h.stats || !Object.prototype.hasOwnProperty.call(h.stats, statId)) return { ok: false, err: 'invalid' };
        if ((h.stars ?? 0) - (h.starSpent ?? 0) < 1) return { ok: false, err: 'points' };
        if (h.stats[statId] >= B.hero_attr_max) return { ok: false, err: 'maxStat' };
        h.stats[statId] += 1;
        h.starSpent = (h.starSpent ?? 0) + 1;
        return { ok: true };
    }

    /* ── 스킬북 [신설 2026-09-29 · R179 · skill_design §2-1 · construction_draft §2 도서관 · INTERFACE §2-7] ──
       둘째 액티브 칸 = **책으로 배운 스킬**(`hero.bookSkill`). 책은 **얻으면 바로 재고**다 — 처치(`settleRound`) · 탐험 판 끝(`exploreFightEnd` · R590) · 연구소 도서관 줄(`libSettle` — 조각마다 확률 · R546) ·
       상단(`shopBookBuy`) · 첫 책 보상(`grantLevelBook`) (2026-11-15 · R504 — ~~스킬 도안 + 도서관 책 제작~~ 삭제) —
       **책은 소모품이라 쌓인다**(2026-09-30 사용자 지시 — 가진 책도 +1 · 배우면 1권을 쓴다) · 남는 책은 분해해 스킬 조각으로(`salvageBook`) ·
       조각을 모아 **직업 스킬 책**을 고른다(`craftBook` — 2026-11-18 · R540 · R543 · 조각은 책 분해와 연구소 도서관 줄(시간 · R546)에서 나온다).
       배우면 영구 · 다른 책은 덮어쓴다(앞의 것은 책으로 안 돌아온다) · 빼는 길이 없다 · 책이 없으면 칸은 빈 채로 간다. 전부 rng 0
       **같은 책이면 업그레이드다** [2026-10-06 · R216 · skill_design §2-3 — ~~`same` 거절~~] — 이미 가진 스킬(고유 · 배운 칸)의 책은 칸을 늘리지 않고
       그 스킬의 레벨을 올린다(`hero.skillLv` · 드는 책은 단계마다 키 하나 — R545 · 상한 = `skillCapMax` — 2026-10-20 · R293) · 다른 책으로 덮어쓰면 쌓은 레벨도 사라진다 */
    /** 첫 스킬북 후보 — 독립 수열이라 전투·훈련의 정산 간격이 보상을 바꾸지 않는다. */
    function levelBookId(state, h) {
        const pool = (SK?.list ?? []).filter(d => d.ownerKind === 'job' && d.ownerId === h.cls
            && d.tier === 1 && d.id !== h.innate && bookable(d.id));
        if (!pool.length) return null;
        const hash = [...h.uid].reduce((v, c) => (Math.imul(v, 31) + c.charCodeAt(0)) >>> 0, 0);
        const rng = makeRng(seedOf(state, 0x10B1, hash));
        return pool[Math.floor(rng() * pool.length)].id;
    }
    /** 첫 책 사용 레벨 달성 — 영웅마다 한 번, 제작 재화 없이 바로 배울 수 있는 책 한 권. */
    function grantLevelBook(state, h, from) {
        if (!(from < B.skillbook_learn_level && h.level >= B.skillbook_learn_level)) return null;
        const id = levelBookId(state, h);
        if (id) addBook(state, id);
        return id;
    }
    /** 책 한 권을 재고에 쌓는다 — 가진 책이어도 +1 */
    function addBook(state, id) {
        state.books = state.books ?? {};
        state.books[id] = (state.books[id] ?? 0) + 1;
    }
    /**
     * 스킬 북 제작 목록 [2026-11-18 · R540 · **R543 — 직업 스킬 전부**(~~본 책만~~) · skill_design §2-1] — 책이 되는 것(`bookable`) ·
     *   몬스터 · 장 보스 고유 · 전직 스킬은 빠진다(`ownerKind = job` 만) · `skill.csv` 행 순서 · 상태와 무관 · rng 0
     */
    const craftable = id => bookable(id) && SK?.defs?.[id]?.ownerKind === 'job';
    function craftableBooks() {
        return (SK?.list ?? []).filter(d => craftable(d.id)).map(d => d.id);
    }
    /** 그 책 한 권에 드는 조각 [R543] — 2티어 `[balance.csv:skill_craft_shards_t2]` · 나머지(1티어) `[balance.csv:skill_craft_shards]` */
    const craftShards = id => SK?.defs?.[id]?.tier === 2 ? B.skill_craft_shards_t2 : B.skill_craft_shards;
    /** 제작의 비용 거절 — `bookState.craft[].err` 와 `craftBook` 이 같은 판정을 쓴다 */
    function craftCostErr(state, id) {
        if ((state.skillShards ?? 0) < craftShards(id)) return 'shards';
        if ((state.resources?.gold ?? 0) < B.skill_craft_gold) return 'gold';
        return null;
    }
    /**
     * 스킬 조각으로 책 한 권 [2026-11-18 · R540 · R543 · skill_design §2-1 · INTERFACE §2-7] — 조각(티어마다 — `craftShards`) + 골드 `[balance.csv:skill_craft_gold]` →
     *   고른 책 +1(`addBook`) · 영웅과 무관 · 거절 `unbuilt`(스킬북 제작 — 도서관 r3 · `skill_craft` · R571) → `missing` → `shards` → `gold` · 거절이면 상태 불변 · rng 0
     */
    function craftBook(state, skillId) {
        if (!hasFeature(state, 'skill_craft')) return { ok: false, err: 'unbuilt' };
        if (!craftable(skillId)) return { ok: false, err: 'missing' };
        const err = craftCostErr(state, skillId);
        if (err) return { ok: false, err };
        state.skillShards -= craftShards(skillId);
        state.resources.gold -= B.skill_craft_gold;
        addBook(state, skillId);
        return { ok: true };
    }
    /* 책 정렬 [2026-10-14 · ADR-0620 · SCREEN_DESIGN §6] — 장비 정렬(`sortStorage`)과 같은 문법: 고른 기준 다음으로 남은 둘.
       권수는 많은 것이 앞 · 직업은 `class.csv` 행 순서(전직 스킬은 제 직업) · 티어는 1 이 앞(티어가 없는 전직 스킬은 뒤) */
    const cmpNum = (x, y) => (x > y) - (x < y);
    const BOOK_CMP = {
        count: (a, b) => b.n - a.n,
        class: (a, b) => orderIn(H.classIds, a.cls) - orderIn(H.classIds, b.cls),
        tier: (a, b) => cmpNum(a.tier ?? Infinity, b.tier ?? Infinity),
    };
    const BOOK_SORT_KEYS = { count: ['count', 'class', 'tier'], class: ['class', 'tier', 'count'], tier: ['tier', 'class', 'count'] };
    /** 가진 책의 **키 순서**를 한 번 다시 세운다 — `bookState.books` 가 그 순서다(창고 스킬북 탭 · 도서관). 셋이 다 같으면 `skill.csv` 행 순서 · 권수 그대로 · rng 0 */
    function sortBooks(state, key) {
        const keys = BOOK_SORT_KEYS[key];
        if (!keys) return { ok: false, err: 'invalid' };
        const rows = (SK?.list ?? []).map(d => d.id);
        const list = Object.entries(state.books ?? {}).map(([id, n]) => ({
            id, n, cls: SK?.defs?.[id]?.classId ?? null, tier: SK?.defs?.[id]?.tier ?? null, row: orderIn(rows, id),
        }));
        list.sort((a, b) => {
            for (const k of keys) { const d = BOOK_CMP[k](a, b); if (d) return d; }
            return a.row - b.row;
        });
        state.books = Object.fromEntries(list.map(x => [x.id, x.n]));
        return { ok: true };
    }
    /** 배우기의 책 밖 거절 — `learnBook` 과 `bookState.hero.err` 가 같은 판정을 쓴다 */
    function learnGate(state, h) {
        if (!hasFeature(state, 'skillbook')) return 'unbuilt';
        if (!h) return 'missing';
        // 관리자 모드도 레벨 문턱을 본다 [2026-09-29 사용자 지시 「10제한은 Admin에서도 걸리게」] — 전직(`advanceGate`)과 다르다
        if (h.level < B.skillbook_learn_level) return 'level';
        return null;   // 쓰러진 영웅도 배운다 (2026-10-21 · R300 — ~~`downed`(R130)~~)
    }
    /** 업그레이드의 책 밖 거절 — 배우기 거절에서 레벨 문턱을 뺀 것 [2026-11-24 사용자 「레벨 10 금방 달성이라 이건 그냥 시켜도 될 거 같은데」 · R564 · skill_design §2-3] —
     *  고유 스킬은 레벨 1 부터 올린다 · 배운 칸은 그 칸이 레벨 문턱에 열리므로 저절로 그 뒤다. `learnBook` 과 `bookState.hero.upErr` 가 같은 판정을 쓴다 */
    const upgradeGate = (state, h) => { const g = learnGate(state, h); return g === 'level' ? null : g; };
    /** 업그레이드 n 번째(1 부터)에 드는 같은 책 수 [2026-10-06 · R216 · **2026-11-18 · R545 — 단계마다 키 하나**(~~피보나치~~) · skill_design §2-3] —
     *  `[balance.csv:skillbook_upgrade_books_n]` · n = 1 ~ 상한(`skillCapMax`) — 키가 하나라도 없으면 아래 검사가 처음에 던진다 */
    const upgradeBooks = n => B[`skillbook_upgrade_books_${n}`];
    for (let n = 1; n <= skillCapMax(); n++) {
        const v = upgradeBooks(n);
        if (!(Number.isInteger(v) && v > 0)) throw new Error(`state: balance.csv 의 skillbook_upgrade_books_${n} 가 없거나 양의 정수가 아니다 (${v}) — 1 ~ skillbook_upgrade_max 단계마다 하나 (R545)`);
    }
    /**
     * 이 영웅이 이 책을 읽으면 무엇이 되나 — `bookState` 의 `plan` 과 `learnBook` 이 이 하나를 읽는다 (2026-10-06 · R216).
     *   `upgrade` = 이미 가진 스킬(고유 · 배운 칸) — 그 단계에 드는 책 · 상한(`skillCapMax`)이면 `maxUp` /
     *   `learn` = 새로 배운다(배운 칸을 덮어쓴다) — 1권. 책 밖 거절은 `learnGate`
     */
    function bookPlan(state, h, id) {
        const have = state.books?.[id] ?? 0;
        if (!h || (id !== h.innate && id !== h.bookSkill)) return { act: 'learn', lv: 0, need: 1, err: have >= 1 ? null : 'book' };
        const lv = h.skillLv?.[id] ?? 0;
        if (lv >= skillCapMax()) return { act: 'upgrade', lv, need: null, err: 'maxUp' };
        const need = upgradeBooks(lv + 1);
        return { act: 'upgrade', lv, need, err: have >= need ? null : 'book' };
    }
    function bookState(state, uid = null) {
        const h = uid ? heroById(state, uid) : null;
        return {
            open: hasFeature(state, 'skillbook'),
            need: { have: h?.level ?? 0, need: B.skillbook_learn_level },
            books: Object.keys(state.books ?? {}).filter(id => state.books[id] > 0)
                .map(id => ({ id, n: state.books[id], ...(h ? { plan: bookPlan(state, h, id) } : {}) })),
            // 스킬 조각 · 제작 목록 (2026-11-18 · R540 · R543) — 목록 = 직업 스킬 전부 · 조각은 책마다(티어) · 골드는 같다
            shards: state.skillShards ?? 0,
            craft: craftableBooks().map(id => ({ id, shards: craftShards(id), err: craftCostErr(state, id) })),
            craftCost: { gold: B.skill_craft_gold },
            hero: uid ?{ skill: h?.bookSkill ?? null, innate: h?.innate ?? null, lv: { ...(h?.skillLv ?? {}) }, err: learnGate(state, h), upErr: upgradeGate(state, h),
                // 두 칸(고유 · 배운 칸)의 업그레이드 — 가진 권수가 0 이어도 선다(도서관 스킬정보 칸마다 · 2026-11-23 · ADR-1308)
                up: { innate: slotUp(state, h, h?.innate), book: slotUp(state, h, h?.bookSkill) } } : null,
        };
    }
    /** 영웅의 한 칸을 그 칸의 책으로 올리면 — `{id, have, ...bookPlan}` · 칸이 비었거나 책이 안 되는 스킬이면 null (ADR-1308) */
    function slotUp(state, h, id) {
        if (!h || !id || !bookable(id)) return null;
        return { id, have: state.books?.[id] ?? 0, ...bookPlan(state, h, id) };
    }
    function learnBook(state, uid, skillId, now = null) {
        const h = heroById(state, uid);
        const gate = learnGate(state, h);
        if (gate === 'unbuilt') return { ok: false, err: gate };
        if (!h || !bookable(skillId)) return { ok: false, err: 'missing' };
        const plan = bookPlan(state, h, skillId);
        // 레벨 문턱은 새로 배울 때만 — 업그레이드(고유 · 배운 칸의 같은 책)는 `upgradeGate` (2026-11-24 · R564)
        const block = plan.act === 'upgrade' ? upgradeGate(state, h) : gate;
        if (block) return { ok: false, err: block };
        if (!state.books?.[skillId]) return { ok: false, err: 'book' };
        if (plan.err) return { ok: false, err: plan.err };
        const spend = n => {
            state.books[skillId] -= n;
            if (state.books[skillId] <= 0) delete state.books[skillId];
        };
        // 도는 원정이면 다음 걸음 첫머리의 `refit` 이 먹는다 (마스터리 · 전직 스킬과 같다)
        if (plan.act === 'upgrade') {
            spend(plan.need);
            h.skillLv = { ...(h.skillLv ?? {}), [skillId]: plan.lv + 1 };
            commissionNote(state, 'book', {});   // 의뢰 「스킬북 읽기」 — 단계 올리기도 하나 (R513)
            return { ok: true, upgraded: true, lv: plan.lv + 1, replaced: null };
        }
        const replaced = h.bookSkill ?? null;
        if (Number.isFinite(now)) labSettle(state, now);
        spend(1);
        // 덮어쓴 스킬의 업그레이드는 같이 사라진다 — 고유와 같은 id 면 고유 것이라 둔다 (skill_design §2-3)
        if (replaced && replaced !== h.innate && h.skillLv?.[replaced] !== undefined) {
            delete h.skillLv[replaced];
            if (Object.keys(h.skillLv).length === 0) delete h.skillLv;
        }
        h.bookSkill = skillId;
        commissionNote(state, 'book', {});   // 의뢰 「스킬북 읽기」 — 새로 배우기 · 덮어쓰기 (R513)
        return { ok: true, replaced, upgraded: false };
    }
    /**
     * 책 한 권 분해 [2026-11-15 · R504 · skill_design §2-1 · **2026-11-18 · R540 — 가루 대신 스킬 조각**] — 스킬 조각 `[balance.csv:book_salvage_shard]` · **한 번에 1권** · 어떤 책이든 된다
     *   (상한을 넘은 책의 출구 — 연구소 도서관 줄이 상한 스킬도 낸다) · 거절 `unbuilt`(책 분해 — 도서관 r4 · `book_salvage` · 2026-11-24 · R571 — 옛 「건물 문 없음」) → `missing` → `book` · 거절이면 상태 불변 · rng 0
     */
    function salvageBook(state, skillId) {
        if (!hasFeature(state, 'book_salvage')) return { ok: false, err: 'unbuilt' };
        if (!bookable(skillId)) return { ok: false, err: 'missing' };
        if (!(state.books?.[skillId] > 0)) return { ok: false, err: 'book' };
        state.books[skillId] -= 1;
        if (state.books[skillId] <= 0) delete state.books[skillId];
        const shards = B.book_salvage_shard;
        state.skillShards = (state.skillShards ?? 0) + shards;
        return { ok: true, shards };
    }
    /** 여러 권 분해의 셀 칸 — `{skillId: n}` 에서 n 이 양의 정수인 칸만 (ADR-1304) */
    const bookPicks = picks => Object.entries(picks ?? {}).filter(([, n]) => Number.isInteger(n) && n > 0);
    /**
     * 여러 권 분해 미리보기 [2026-11-23 · SCREEN_DESIGN §17 도서관 분해함 · ADR-1304] — 상태 불변 · rng 0 · 판정은 `salvageBooks` 와 같다.
     *   거절 순서 `unbuilt`(책 분해 — 도서관 r4 · R571) → `empty` → `missing` → `book` · `err` = 그 코드(통과면 null) · `n` · `shards` = 센 칸의 합(거절이어도)
     */
    function bookSalvagePreview(state, picks) {
        const list = bookPicks(picks);
        const n = list.reduce((s, [, k]) => s + k, 0);
        const shards = n * B.book_salvage_shard;
        let err = null;
        if (!hasFeature(state, 'book_salvage')) err = 'unbuilt';
        else if (!list.length) err = 'empty';
        else if (list.some(([id]) => !bookable(id))) err = 'missing';
        else if (list.some(([id, k]) => !((state.books?.[id] ?? 0) >= k))) err = 'book';
        return { n, shards, err };
    }
    /**
     * 책 여러 권 분해 [2026-11-23 · ADR-1304] — **다 되거나 하나도 안 된다** · 한 권 규칙은 `salvageBook` 과 같다(어떤 책이든 · 도서관 r4 · R571) ·
     *   칸마다 `books` 를 n 내리고(0 이면 키를 지운다) 조각 `n × [balance.csv:book_salvage_shard]` · 거절이면 상태 불변 · rng 0
     */
    function salvageBooks(state, picks) {
        const pv = bookSalvagePreview(state, picks);
        if (pv.err) return { ok: false, err: pv.err };
        for (const [id, k] of bookPicks(picks)) {
            state.books[id] -= k;
            if (state.books[id] <= 0) delete state.books[id];
        }
        state.skillShards = (state.skillShards ?? 0) + pv.shards;
        return { ok: true, n: pv.n, shards: pv.shards };
    }

    /* ── 연구소 — 줄 × 지점 [신설 2026-09-27 · SCREEN_DESIGN §8 · INTERFACE §2-7 · 개정 2026-10-18 영웅 배치 삭제(R283) ·
       **개정 2026-10-21 — 지점 · 연구 시간 · 등록 효과 · 훈련 · 도박장**(R298 · base_expedition §2-1 「지점」)] ──
       줄 = `LAB_LINES` · 줄마다 지점(`lab_node.csv`) — 레벨 = `labNodes['줄:지점']` · 값 = base + 레벨 × per_lv(간격 · 범위만 모양이 다르다 — `nodeValue`).
       ~~**지점 레벨 올리기 = 연구**(`labResearch` · R298)~~ — **2026-11-30 · R618 · PLAN_lab_seats D13 · D14 걷음**: 연구가 없고 지점 레벨은 늘 0(`labLv` — 칸 레벨이 정해지면 그것) · 세이브의 `labNodes` 는 보관만(D15).
       **연구소 랭크가 지점을 연다**(`unlock_rank` · 사용자 「랭크에따라 줄의 새로운 지점이 열림」 — 지금은 줄이 열리는 문으로만 쓴다) · **「자원」 줄 하나가 재료 셋을 낸다** — 지점 채광 · 채집 · 벌목이 그 재료의 생산 배수(2026-10-25 · R356 — ~~줄 셋 · 「종류」가 단계를 연다~~).
       **등록 효과** = 등록한 영웅의 능력치 일곱(효과 종류에 붙는다 — INTERFACE §5-3) · ~~칸 레벨 `labLevels`~~(2026-10-18 · R288)는 걷었다.
       이름의 `dispatch` 는 옛 이름 그대로다(재료 지점 id `mine` · `gather` · `log` 와 함께 산다) */
    /** 재료 지점 id — 「자원」 줄의 지점이자 생산 · 미니게임의 `post`(`lab_material.csv:post` · INTERFACE §5-3) */
    const MAT_POSTS = ['mine', 'gather', 'log'];
    /** 연구소 「자원」 줄의 재료 셋 — `lab_material.csv` 행 순서 = 화면 · 대박 굴림 순서 [2026-10-25 · R356 — ~~단계 표 셋 `mine_node` · `gather_node` · `log_node`~~] */
    const LAB_MATERIALS = deps.labMaterials ?? [];
    for (const m of LAB_MATERIALS) {
        if (!MAT_POSTS.includes(m.post)) throw new Error(`state: lab_material.csv — 모르는 지점 '${m.post}' (INTERFACE §5-3)`);
        if (LAB_MATERIALS.filter(x => x.post === m.post || x.id === m.id).length > 1) throw new Error(`state: lab_material.csv — '${m.post}' · '${m.id}' 가 두 번 있다`);
    }
    const MAT_BY_POST = Object.fromEntries(LAB_MATERIALS.map(m => [m.post, m]));
    /**
     * 재료 사다리 [2026-10-27 · R359 · item_design §5-2 · **단계 다섯 · 가루 2026-10-29 · R373**] — 줄마다 **최하급**(뿌리) → 위 단계(`material_synth.csv` 의 `from` 사슬 · 한 재료 위에 하나만).
     *   뿌리 = 연구소 재료 셋(`lab_material.csv`) + **연구소가 안 캐는 뿌리**(`material_synth.csv` 의 `from = -` 행 — 가루 · 분해 · 도박장이 낸다).
     * 한 줄 = `{id, post, tier, ko, en, from?, need?, gold?}` · `post` = **줄 열쇠**(연구소 재료는 그 지점 id · 연구소가 안 캐는 뿌리는 제 id) ·
     *   뿌리는 `tier` 1 이고 `from` 이 없다 · 순서 = 뿌리 순서(연구소 셋 → 표의 뿌리 행) × 단계 — 재료 탭 · 관리자 채우기가 이 순서다
     */
    const SYNTH_ROWS = deps.materialSynth ?? [];
    const isMatRoot = r => r?.from === '-' || r?.from == null;
    const MAT_SYNTH = SYNTH_ROWS.filter(r => !isMatRoot(r));
    const MAT_LADDER = (() => {
        const bad = why => { throw new Error(`state: material_synth.csv — ${why} (INTERFACE §2-7)`); };
        const roots = [...LAB_MATERIALS.map(m => ({ id: m.id, post: m.post, tier: 1, ko: m.ko, en: m.en, zh: m.zh })),
            ...SYNTH_ROWS.filter(isMatRoot).map(r => {
                if (r.need !== '-' || r.gold !== '-') bad(`${r.id} — 뿌리 행(from -)은 need · gold 도 - 다`);
                return { id: r.id, post: r.id, tier: 1, ko: r.ko, en: r.en, zh: r.zh };
            })];
        const known = new Map();
        for (const x of roots) {
            if (!x.id || known.has(x.id)) bad(`뿌리 '${x.id}' 가 비었거나 겹친다`);
            if (!x.ko || !x.en) bad(`${x.id} — 이름이 비었다`);
            known.set(x.id, x);
        }
        const topped = new Set();
        for (const r of MAT_SYNTH) {
            if (!r?.id || known.has(r.id)) bad(`id '${r?.id}' 가 비었거나 겹친다`);
            const low = known.get(r.from);
            if (!low) bad(`${r.id} — from '${r.from}' 는 연구소 재료도 앞 행도 아니다`);
            if (topped.has(r.from)) bad(`${r.id} — '${r.from}' 위에 재료가 둘이다`);
            if (!(Number.isInteger(r.need) && r.need >= 1) || !(Number.isInteger(r.gold) && r.gold >= 0)) bad(`${r.id} — need 는 1 이상 · gold 는 0 이상 정수다`);
            if (!r.ko || !r.en) bad(`${r.id} — 이름이 비었다`);
            topped.add(r.from);
            known.set(r.id, { id: r.id, post: low.post, tier: low.tier + 1, ko: r.ko, en: r.en, zh: r.zh, from: r.from, need: r.need, gold: r.gold });
        }
        return roots.flatMap(m => [...known.values()].filter(x => x.post === m.post).sort((a, b) => a.tier - b.tier));
    })();
    const MAT_SYNTH_BY_ID = Object.fromEntries(MAT_LADDER.filter(x => x.from).map(x => [x.id, x]));
    const MAT_ROOTS = new Set(MAT_LADDER.filter(x => x.tier === 1).map(x => x.id));
    if (!MAT_ROOTS.has(DUST_ID)) throw new Error(`state: material_synth.csv — 가루 뿌리 '${DUST_ID}' 가 없다(from - 행 · R373 · INTERFACE §2-7)`);
    // 제작 레시피의 재료 칸 — 줄의 **뿌리 id** 여야 한다(제작 · 강화 = `mat` · 분해 = `salvageMat` · 2026-10-29 R373). 사다리가 선 뒤라 여기서 본다
    for (const [part, r] of Object.entries(recipes))
        for (const k of ['mat', 'salvageMat']) if (!MAT_ROOTS.has(r[k])) throw new Error(`make_recipe: ${part} — ${k} '${r[k]}' 는 재료 줄의 뿌리가 아니다`);
    /**
     * 손질 셋 — `temper_action.csv` 를 손질마다 묶는다 `Map(id → {id, effect, mat, tiers: Map(tier → value)})` · 순서 = 첫 행이 나온 순서(화면 순서)
     * [2026-11-15 · R505 · item_design §7-2 · ~~temper_roll.csv 결과표 · 릴 수 3~~ 갈음]. 생성 때 검증한다: effect ∈ chance · great · guard
     *   (강등 · 파괴 막기 — 2026-11-17 · R530 · ~~keep 횟수 보존~~ 퇴역) · 한 손질의 행은 effect · mat 이 같다 · mat = 재료 줄의 뿌리 · 손질마다 단계는 1 부터 이어진다 ·
     *   0 < value ≤ 1 · **guard 는 value < 1**(맨 위 단계도 다 막지 못한다) · 사다리에 없는 단계의 행은 판돈이 안 선다(`temperStake`) · 표가 비면 손질이 안 선다(`action`)
     */
    const TEMPER_EFFECTS = new Set(['chance', 'great', 'guard']);
    const TEMPER = (() => {
        const bad = why => { throw new Error(`state: temper_action.csv — ${why} (INTERFACE §2 · R505)`); };
        const by = new Map();
        for (const r of deps.temperActions ?? []) {
            const id = r.action;
            if (typeof id !== 'string' || !id) bad('action 이 비었다');
            if (!TEMPER_EFFECTS.has(r.effect)) bad(`${id} — effect '${r.effect}' 는 chance · great · guard 중 하나여야 한다`);
            if (!MAT_ROOTS.has(r.mat)) bad(`${id} — mat '${r.mat}' 는 재료 줄의 뿌리가 아니다`);
            if (!(Number.isInteger(r.tier) && r.tier >= 1)) bad(`${id} — tier ${r.tier} 는 1 이상의 정수여야 한다`);
            if (!(r.value > 0 && r.value <= 1)) bad(`${id} · ${r.tier} — value ${r.value} 는 0 초과 1 이하여야 한다`);
            if (r.effect === 'guard' && !(r.value < 1)) bad(`${id} · ${r.tier} — 막기 value ${r.value} 는 1 보다 작아야 한다(맨 위 단계도 다 막지 못한다 · R530)`);
            const a = by.get(id) ?? { id, effect: r.effect, mat: r.mat, tiers: new Map() };
            if (a.effect !== r.effect || a.mat !== r.mat) bad(`${id} — 한 손질의 행은 effect · mat 이 같아야 한다`);
            if (a.tiers.has(r.tier)) bad(`${id} — tier ${r.tier} 가 두 번 나온다`);
            a.tiers.set(r.tier, r.value);
            by.set(id, a);
        }
        for (const a of by.values())
            [...a.tiers.keys()].sort((x, y) => x - y).forEach((t, i) => { if (t !== i + 1) bad(`${a.id} — 단계는 1 부터 이어져야 한다 — ${i + 1} 이 없다`); });
        return by;
    })();
    /** 효과 → 그 효과의 첫 손질 — 옛 세이브의 숫자 몫(11-14 담금질)을 읽는 자리 하나(`pendingOf`) */
    const TEMPER_BY_EFFECT = new Map([...TEMPER.values()].reverse().map(a => [a.effect, a]));
    const RES_KEY = 'res', VISIT_KEY = 'visit', TRAIN_KEY = 'train', GAMBLE_KEY = 'gamble', LIB_KEY = 'lib', FORGE_KEY = 'forge';
    /** 연구소 줄 — 화면 순서 (INTERFACE §5-3) · 대장간 = 등록 영웅마다 낀 장비에 담금질을 붙이는 줄(2026-11-24 · R565 · 2026-11-29 · R612 — `forgeSettle` · ~~장비 · 물약 생성~~ R574) */
    const LAB_LINES = [RES_KEY, VISIT_KEY, TRAIN_KEY, GAMBLE_KEY, LIB_KEY, FORGE_KEY];
    /**
     * 칸이 하는 일 → 그 일을 받는 줄 [2026-11-30 · R615 · PLAN_lab_seats D1 · D6 ~ D8 · INTERFACE §5-3 `SEAT_KINDS`] — 칸 자체(id · 행 · 순서)는 `lab_seat.csv` ·
     *   무엇을 하는가는 코드가 안다(지점 id 와 같은 이유). 재료 칸 셋 = 재료 지점 id(`MAT_POSTS`) · 증축 · 의뢰 · 교관 · 기록관은 **자리만**(D8 — 아직 하는 일이 없다)
     */
    const SEAT_KINDS = {
        mine: RES_KEY, gather: RES_KEY, log: RES_KEY, expand: RES_KEY, visit: VISIT_KEY, commission: VISIT_KEY, gamble: GAMBLE_KEY,
        train: TRAIN_KEY, mentor: TRAIN_KEY, study: LIB_KEY, copy: LIB_KEY, archive: LIB_KEY, temper: FORGE_KEY,
    };
    /** 연구소 칸 — `lab_seat.csv` 행 순서 그대로 `[{seat, group, line, ord, kind}]` · 생성 때 검증한다: 칸 id 가 겹치지 않는다 · kind 는 `SEAT_KINDS` · 줄은 그 kind 의 줄 · 한 행(group) 안 ord 가 겹치지 않는다 */
    const LAB_SEATS = (() => {
        const bad = why => { throw new Error(`state: lab_seat.csv — ${why} (INTERFACE §5-3 · R615)`); };
        const out = [];
        for (const r of deps.labSeats ?? []) {
            if (typeof r?.seat !== 'string' || !r.seat || out.some(x => x.seat === r.seat)) bad(`seat '${r?.seat}' 가 비었거나 겹친다`);
            if (!Object.hasOwn(SEAT_KINDS, r.kind)) bad(`${r.seat} — 모르는 kind '${r.kind}'`);
            if (r.line !== SEAT_KINDS[r.kind]) bad(`${r.seat} — kind '${r.kind}' 는 줄 '${SEAT_KINDS[r.kind]}' 의 일이다(line '${r.line}')`);
            if (typeof r.group !== 'string' || !r.group) bad(`${r.seat} — group 이 비었다`);
            if (!Number.isInteger(r.ord) || out.some(x => x.group === r.group && x.ord === r.ord)) bad(`${r.seat} — ord '${r.ord}' 가 정수가 아니거나 행 '${r.group}' 안에서 겹친다`);
            out.push({ seat: r.seat, group: r.group, line: r.line, ord: r.ord, kind: r.kind });
        }
        return out;
    })();
    if (!(Number.isInteger(B.lab_hero_base) && B.lab_hero_base >= 0)) throw new Error(`state: balance.csv lab_hero_base '${B.lab_hero_base}' — 0 이상의 정수다 (R615 D3)`);
    if (!(Number.isFinite(B.lab_seat_share) && B.lab_seat_share >= 0)) throw new Error(`state: balance.csv lab_seat_share '${B.lab_seat_share}' — 0 이상의 수다 (R615 D6)`);
    const seatRow = id => LAB_SEATS.find(x => x.seat === id) ?? null;
    const byOrd = (a, b) => a.ord - b.ord;
    /** 그 줄의 칸 — `ord` 순(줄 id 로 넣을 때 「첫 빈 칸」 · 줄 명단의 순서) */
    const lineSeats = line => LAB_SEATS.filter(x => x.line === line).sort(byOrd);
    /** 그 일을 하는 칸 — `ord` 순(한 kind 는 한 줄 안이다) */
    const seatsOfKind = kind => LAB_SEATS.filter(x => x.kind === kind).sort(byOrd);
    /** 지점 id — 무엇을 미는가는 코드가 안다(값 · 비용 · 시간은 표 — INTERFACE §5-3) · 재료 지점 셋 = 그 재료의 생산 배수 · ~~`make` 대장간 줄 레어 가중치 · `potion` 물약 단계~~(R576 · R566 — 2026-11-29 · R612 걷음) */
    const LAB_NODE_IDS = [...MAT_POSTS, 'offline', 'burst', 'interval',   // ~~relief 비상 보급~~ 2026-11-30 · R618 D17 걷음
 'quality', 'commission', 'waiting', 'speed', 'range', 'income', 'upgrade', 'enchant', 'salvage',   // 강화 = 강화 상한 (R566) · 인챈트 = 값 굴림 바닥 · 분해 = 분해량 배수 (R576) · 의뢰 = 의뢰 레벨 (R592)
        'mentor', 'archive', 'study', 'temper'];   // 교관 · 기록관 · 서재 · 담금질 칸 (2026-12-02 · R626 — 도서관 `burst` 행은 걷었다 · 책 = 서재 시계)
    const LAB_NODES = deps.labNodes ?? [];
    for (const n of LAB_NODES) {
        if (!LAB_LINES.includes(n.line) || !LAB_NODE_IDS.includes(n.node)) throw new Error(`state: lab_node.csv — 모르는 줄 · 지점 '${n.line}:${n.node}' (INTERFACE §5-3)`);
        if (!(Number.isInteger(n.max) && n.max >= 1) || !Number.isInteger(n.unlockRank)) throw new Error(`state: lab_node.csv '${n.line}:${n.node}' — max_lv · unlock_rank 는 정수다`);
        if (LAB_NODES.filter(x => x.line === n.line && x.node === n.node).length > 1) throw new Error(`state: lab_node.csv — '${n.line}:${n.node}' 가 두 번 있다`);
        // 의뢰 지점의 레벨 = 의뢰 레벨 표의 행 — 레벨 0 ~ 최대가 다 있어야 한다 (R592)
        if (n.node === 'commission' && CM && n.max !== CM.fame.length - 1) throw new Error(`state: lab_node.csv '${n.line}:commission' max_lv ${n.max} ≠ commission_level.csv 최고 레벨 ${CM.fame.length - 1} (R592)`);
    }
    const labNodeRow = (line, node) => LAB_NODES.find(n => n.line === line && n.node === node) ?? null;
    const labLineNodes = line => LAB_NODES.filter(n => n.line === line).sort((a, b) => a.ord - b.ord);
    const labNodeKey = (line, node) => `${line}:${node}`;
    /* ── 칸 레벨 [신설 2026-12-02 · R626 · PLAN_lab_seat_levels D1 ~ D6 · INTERFACE §4 v59 · §5-3 `NODE_SEAT`] ──
       칸에 앉아 있던 누적 시간(`labSeatMs[칸]`)이 칸 레벨을 끝까지 올린다 — 레벨 n 한 칸 = `lab_seat_level.csv` 그 행의 `sec` 초 · 끝 = 마지막 행 ·
       **Lv1 행이 0 초라 칸은 처음부터 Lv1** (2026-12-04 · R642 — ~~칸 레벨 0 ~ 끝 · Lv1 = 4 초~~ · 표가 Lv1 에 초를 주면 다시 Lv0 부터 돈다 — 단정 `lab seat level: 처음부터 Lv1` 이 지킨다)
       (사용자 12-02 「40레벨기준 한달로하고 50레벨은 1년으로」 · ~~n^`lab_seat_lv_pow` × `lab_seat_lv_sec` · 끝 `lab_seat_lv_max`~~) · **레벨은 칸에 남는다**(영웅을 빼도 · 바꿔 앉혀도 — 11-30 「모든 레벨은 슬롯에 남는거야」) ·
       시간은 `labSettle` 끝에서 센다(`seatLvSettle` — 생산은 옛 레벨로 · 한 번 정산에 `[balance.csv:lab_seat_offline_cap_hours]` 까지 —
       2026-12-04 · R644 사용자 질문 창 「24시간 상한 (Melvor)」 · ~~꺼져 있던 시간도 상한 없이 · D3~~) */
    const SEAT_LV_ROWS = deps.labSeatLevels ?? [];
    if (!SEAT_LV_ROWS.length) throw new Error('state: lab_seat_level.csv — 행이 없다 (R626)');
    SEAT_LV_ROWS.forEach((r, i) => {
        if (r.level !== i + 1) throw new Error(`state: lab_seat_level.csv ${i + 2}행 level '${r.level}' — 1 부터 빈틈없이 오른다 (R626)`);
        // Lv1 은 0 초여도 된다 — 0 이면 칸은 처음부터 Lv1 (2026-12-04 · R642 사용자 「영웅이 없어도 Lv1로」) · Lv2 부터는 1 이상
        if (!(Number.isInteger(r.sec) && r.sec >= (i === 0 ? 0 : 1))) throw new Error(`state: lab_seat_level.csv Lv${r.level} sec '${r.sec}' — ${i === 0 ? '0' : '1'} 이상 정수(초)다 (R626 · R642)`);
    });
    const SEAT_LV_MAX = SEAT_LV_ROWS.length;
    /** 레벨 n 에 닿는 누적 ms — `[0, 레벨 1 …, 끝]` */
    const SEAT_LV_CUM_MS = (() => {
        const out = [0];
        for (let n = 1, s = 0; n <= SEAT_LV_MAX; n++) { s += SEAT_LV_ROWS[n - 1].sec * 1000; out.push(s); }
        return out;
    })();
    const SEAT_MS_CAP = SEAT_LV_CUM_MS[SEAT_LV_MAX];
    /** 정산 한 번에 세는 칸 시간의 상한(ms) — 꺼져 있던 시간 중 이만큼만 센다 · 넘는 몫은 버린다(시계를 당겨 칸 레벨을 올리는 것을 묶는다 · R644) */
    if (!(Number.isFinite(B.lab_seat_offline_cap_hours) && B.lab_seat_offline_cap_hours > 0))
        throw new Error(`state: balance.csv 의 lab_seat_offline_cap_hours 가 없거나 0 이하다 (${B.lab_seat_offline_cap_hours} · R644)`);
    const SEAT_AWAY_CAP_MS = B.lab_seat_offline_cap_hours * 3600 * 1000;   // 단위 변환(시간 → ms) — 값이 아니다
    const seatMsOf = (state, seat) => { const v = state.labSeatMs?.[seat]; return Number.isFinite(v) && v > 0 ? Math.min(v, SEAT_MS_CAP) : 0; };
    /** 누적 ms → 레벨 (끝에서 멈춘다) */
    function lvOfMs(ms) { let lv = 0; while (lv < SEAT_LV_MAX && SEAT_LV_CUM_MS[lv + 1] <= ms) lv++; return lv; }
    const seatLvOf = (state, seat) => lvOfMs(seatMsOf(state, seat));
    /**
     * 지점 → 그 지점을 받는 칸의 일 [2026-12-02 · R626 · INTERFACE §5-3] — 무엇을 받는가는 코드가 안다(`SEAT_KINDS` 와 같은 이유) ·
     *   **표에 없는 지점 = 칸 없음 = 레벨 0** — `visit:waiting` · `forge:upgrade` · `enchant` · `salvage`(대기소 · 강화 상한 = 건설로 · 인챈트 · 분해 = 보류 — 사용자 12-01)
     */
    const NODE_SEAT = {
        'res:mine': 'mine', 'res:gather': 'gather', 'res:log': 'log', 'res:offline': 'expand',
        'visit:interval': 'visit', 'visit:quality': 'visit', 'visit:commission': 'commission',
        'train:speed': 'train', 'train:range': 'train', 'train:mentor': 'mentor',
        'gamble:income': 'gamble', 'gamble:burst': 'gamble',
        'lib:interval': 'copy', 'lib:study': 'study', 'lib:archive': 'archive', 'forge:temper': 'temper',
    };
    for (const [k, kind] of Object.entries(NODE_SEAT))
        if (SEAT_KINDS[kind] !== k.split(':')[0]) throw new Error(`state: NODE_SEAT '${k}' → '${kind}' — 그 일의 줄이 아니다 (R626)`);
    /** 지점 레벨 — **그 지점을 받는 칸의 레벨**(`NODE_SEAT` · `max_lv` 에서 자른다 · 2026-12-02 · R626 — ~~늘 0 · R618 D14~~) · `seat` = 같은 일의 칸이 여럿일 때 그 칸(안 주면 첫 칸 · 일이 다른 칸이면 0) ·
     *  **의뢰 지점 = 의뢰 레벨**(`commissionLevel` — 칸 레벨 고비 + 누적 수령 수 · D7). **지점 레벨을 읽는 곳은 여기 하나다** · 세이브의 `labNodes` 는 보관만(D15) */
    const labLv = (state, line, node, seat = null) => {
        const key = labNodeKey(line, node), kind = NODE_SEAT[key];
        if (!kind) return 0;
        if (key === 'visit:commission') return commissionLevel(state);
        const sid = seat ?? seatsOfKind(kind)[0]?.seat ?? null;
        if (!sid || seatRow(sid)?.kind !== kind) return 0;
        return Math.min(labNodeRow(line, node)?.max ?? 0, seatLvOf(state, sid));
    };
    /** 지점 값 — base + 레벨 × per_lv · 오프라인 시간의 기본값은 공통 생산 상한이다 (lab_node.csv). */
    const nodeValue = (r, lv) => {
        if (r.node === 'offline') return B.dispatch_offline_cap_hours + lv * r.perLv;
        if (r.node === 'upgrade') return B.equip_upgrade_max + lv * r.perLv;   // 강화 상한 그대로 (R566)
        if (r.node === 'range') return Math.max(0, r.base - Math.floor(lv * r.perLv + 1e-9));   // 고비 레벨마다 거리 −1 (R626 D8)
        const level = r.line === VISIT_KEY && r.node === 'waiting' ? Math.min(lv, B.visit_filter_lv - 1) : lv;
        return r.base + level * r.perLv;
    };
    // ~~labNodeOpens 그 레벨이 여는 기능(R534)~~ — 2026-11-30 · R618 걷음(레벨 목록이 없다 · 거르기는 `visitFilterOpen` 이 `labLv` 로 본다)
    if (!(Number.isInteger(B.visit_filter_lv) && B.visit_filter_lv >= 1)) throw new Error(`state: balance.csv 의 visit_filter_lv 는 1 이상의 정수다 (${B.visit_filter_lv})`);
    /** 그 줄의 지점 값 — 그 줄에 그 지점이 없으면 `dflt` */
    const labVal = (state, line, node, dflt, seat = null) => { const r = labNodeRow(line, node); return r ? nodeValue(r, labLv(state, line, node, seat)) : dflt; };
    /** 앉아 있을 때만 일하는 칸의 값 — 그 일의 칸에 영웅이 없으면 `dflt`(교관 · 기록관 — R626 D6) */
    const seatedVal = (state, line, node, dflt) => { const kind = NODE_SEAT[labNodeKey(line, node)]; return kind && kindUids(state, kind).length ? labVal(state, line, node, dflt) : dflt; };
    /** 교관 칸 몫 — 팀 전투(원정 · 탐험) · 훈련 경험치 × (1 + 이 값) · 앉아 있을 때만 (R626 D10) */
    const mentorPct = state => Math.max(0, seatedVal(state, TRAIN_KEY, 'mentor', 0));
    /** 기록관 칸 배수 — 도감 경험치 × 이 값 · 앉아 있을 때만 (R626 D10) */
    const archiveMult = state => 1 + Math.max(0, seatedVal(state, LIB_KEY, 'archive', 0));
    /** 도감 경험치 한 몫 × 기록관 배수 — 배수 1 이면 그 값 그대로(옛 결과와 같다) · 아니면 반올림 (R626) */
    const codexGain = (mult, v) => (mult === 1 ? v : Math.round(v * mult));
    /**
     * 칸 시간 정산 — in-place · rng 0 · `labSeatAt` → `now` 를 **그때 앉아 있고 줄이 열린 칸**에 더한다(끝 레벨의 누적에서 자른다 ·
     *   한 번에 `SEAT_AWAY_CAP_MS` 까지 — 넘는 몫은 버리고 `labSeatAt` 은 `now` 로 옮긴다 · R644 · ~~꺼져 있던 시간도 상한 없이 — D3~~) ·
     *   `labSeatAt` 이 없으면 세우기만 한다 · 반환 = 레벨이 오른 칸 `[{seat, from, to}]` (2026-12-02 · R626)
     */
    function seatLvSettle(state, now) {
        const ups = [];
        if (!Number.isFinite(now)) return ups;
        const at = state.labSeatAt;
        state.labSeatAt = Number.isFinite(at) ? Math.max(at, now) : now;
        if (!Number.isFinite(at) || !(now > at)) return ups;
        const dt = Math.min(now - at, SEAT_AWAY_CAP_MS);
        const ms = (state.labSeatMs ??= {});
        for (const x of LAB_SEATS) {
            if (!seatUid(state, x.seat) || !labLineOpen(state, x.line)) continue;
            const before = seatMsOf(state, x.seat);
            if (before >= SEAT_MS_CAP) continue;
            const after = Math.min(SEAT_MS_CAP, before + dt);
            ms[x.seat] = after;
            const from = lvOfMs(before), to = lvOfMs(after);
            if (to > from) ups.push({ seat: x.seat, from, to });
        }
        return ups;
    }
    /** 칸 레벨 한 덩어리(화면) — 상태 불변 · 정산 뒤 흐른 시간도 앉아 있으면 더해 보인다 · `{lv, max, frac, remainMs, ms}` (R626 · INTERFACE §2-7 `labState`) */
    function seatLvView(state, x, now) {
        const live = !!seatUid(state, x.seat) && labLineOpen(state, x.line);
        const at = state.labSeatAt;
        let ms = seatMsOf(state, x.seat);
        if (live && Number.isFinite(at) && Number.isFinite(now) && now > at) ms = Math.min(SEAT_MS_CAP, ms + Math.min(now - at, SEAT_AWAY_CAP_MS));   // 정산과 같은 상한 (R644)
        const lv = lvOfMs(ms), top = lv >= SEAT_LV_MAX;
        const lo = SEAT_LV_CUM_MS[lv], hi = top ? lo : SEAT_LV_CUM_MS[lv + 1];
        return { lv, max: SEAT_LV_MAX, frac: top ? 1 : Math.min(1, Math.max(0, (ms - lo) / (hi - lo))), remainMs: live && !top ? hi - ms : null, ms };
    }
    /** 연구소 랭크 — 연구소의 더하기 `resource_tier` 가 랭크마다 1 이라 랭크와 같다 (INTERFACE §2-7 `limitsOf`) ·
     *  하는 일 = 줄이 열리는 문(지점의 `unlock_rank`) · 인원 상한은 `limitsOf.labHeroes` (2026-11-30 · R618 — ~~지점 레벨 상한 `labNodeCap` · 레벨을 여는 랭크 `labLvRank`(R455 · R571)~~ 걷음) */
    const labRank = state => limitsOf(state).resourceTiers;
    const labNodeOpen = (state, r) => labRank(state) >= r.unlockRank;
    /** 줄이 열렸나 — 칸에 앉힌다(지점이 하나라도 열렸다 · 도박장은 선술집 도박장도 — 사용자 「선술집 r4를 짓고 열리도록」 ·
     *  자원은 창고도 — 사용자 「창고가 지어져야 연구소의 자원이 열리도록」 2026-10-27 · R361 ·
     *  수색은 선술집 r3 도 — 2026-11-16 사용자 「수색을 r3로 넘길까? 도박장을 r4로 넘기고」 · R516 · 옛 영웅 고용 r2 와 함께) */
    function labLineOpen(state, line) {
        if (labRank(state) < 1) return false;
        if (line === GAMBLE_KEY && !hasFeature(state, 'gamble')) return false;
        if (line === VISIT_KEY && !hasFeature(state, 'lab_visit')) return false;
        if (line === LIB_KEY && !hasFeature(state, 'lab_library')) return false;   // 도서관 r2 (2026-11-15 · R504 — ~~book_craft~~)
        if (line === FORGE_KEY) return hasFeature(state, 'lab_forge');   // 대장간 r2 (2026-11-24 · R565 · R571) — 줄 담금질은 지점과 무관해 지점이 아직 없어도(연구소 r3 전) 연다 (R613 · base_expedition §2-1 「줄이 열린 r2 부터」)
        if (line === RES_KEY && !hasFeature(state, 'lab_res')) return false;
        return labLineNodes(line).some(r => labNodeOpen(state, r));
    }
    /** 재료별 생산. 재료마다 소수 진행도를 저장해 정산 사이에도 보존한다. */
    const DISPATCH_HOUR_MS = 3600 * 1000;   // 단위 변환(시간 → ms) — 값이 아니다
    const BASE_OFFLINE_MS = B.dispatch_offline_cap_hours * DISPATCH_HOUR_MS;
    /** 재료 오프라인 상한(시간) — 「오프라인 생산 시간 연장」 지점(2026-11-30 · R615 D9 — ~~+ 자원 줄 건강 단계 몫~~ 꺼 둠) */
    const resourceOfflineHours = state => labVal(state, RES_KEY, 'offline', B.dispatch_offline_cap_hours);
    /** 지금 생산하는 재료 — 「자원」 줄이 열렸으면 셋 다(단계 없음 · 영웅 등록과 무관 — 2026-10-21 · 2026-10-25 R356) · 미니게임도 같은 문을 쓴다 */
    function openProductionNodes(state) {
        return labLineOpen(state, RES_KEY) ? LAB_MATERIALS : [];
    }
    /**
     * 칸 몫 [2026-11-30 · R615 · PLAN_lab_seats D6 — **칸 하나 = 지금 꽉 찬 줄**] — 재료 칸(채광 · 채집 · 벌목)은 앉아 있으면 **그 재료만** · 도박장 칸도 같은 몫 ·
     *   속도 = 그 일 칸에 앉은 수 × `[balance.csv:lab_hero_mult]` × `[balance.csv:lab_seat_share]` · **아무도 없으면 0**(R574 D16 그대로 — 그 재료 · 도박장은 안 돈다).
     *   ~~줄 등록 수 × `lab_hero_mult`(`LAB_HEAD_LINES` · R489)~~ · ~~능력치 합 → 단계 → 줄 전체 효과(`LAB_FX` · `labEffects` · R612)~~ — **D9 꺼 둠**(효과가 쓰던 곳은 효과 0 과 같은 값 ·
     *   `lab_tier_sum_*` · `lab_*_pct` 키는 balance.csv 에 「⚠ 꺼 둠」으로 남는다 · 다시 켤 때의 짝은 INTERFACE §5-3)
     */
    const seatShare = (state, kind) => kindUids(state, kind).length * B.lab_hero_mult * B.lab_seat_share;
    function dispatchBaseRate(state, material) {
        return material.yieldPerHour * labVal(state, RES_KEY, material.post, 1) * seatShare(state, material.post);
    }
    /** 대박 굴림 — 완성 n 개마다 1회(확률 p) · 맞은 수. 연구소 수열(INTERFACE §5-2 — 굴릴 것이 있을 때만 회차가 오른다) */
    function labBurst(state, n, p) {
        if (!(n > 0) || !(p > 0)) return 0;
        state.counters.lab = (state.counters.lab ?? 0) + 1;
        const rng = makeRng(seedOf(state, 0x1AB5, state.counters.lab));
        let hit = 0;
        for (let i = 0; i < n; i++) if (rng() < p) hit++;
        return hit;
    }
    const productionClock = (state, post) => (state.resourceProduction ?? []).find(c => c.post === post);
    function productionAmount(c, r, now, until = Infinity, cap = BASE_OFFLINE_MS) {
        const at = Number.isFinite(c?.at) ? c.at : now;
        const dt = Math.min(Math.max(0, Math.min(now, until) - at), cap);
        return (c?.carry ?? 0) + dt * r.perHour / DISPATCH_HOUR_MS;
    }
    function creditProduction(entry, amount) {
        const sum = entry.carry + amount;
        const n = Math.floor(sum + 1e-9);
        entry.carry = Math.max(0, sum - n);
        entry.stock += n;
        entry.gained += n;
    }
    // ~~updateResourceRates · advanceResourceProduction — 비상 보급(최저 재고 재료 가속 · ADR-1298)~~ — 2026-11-30 · R618 · PLAN_lab_seats D17 걷음(사용자 「비상보급은 없애고」)
    /** 저장 상태를 건드리지 않고 다음 생산량과 현재 시간당 수량을 구한다. */
    function projectResourceProduction(state, now, untilByPost = null) {
        const cap = resourceOfflineHours(state) * DISPATCH_HOUR_MS;
        const entries = openProductionNodes(state).map(material => {
            const { post, id } = material;
            const c = productionClock(state, post);
            const at = Number.isFinite(c?.at) ? c.at : now;
            return {
                post, id, at, until: Math.min(now, at + cap, untilByPost?.[post] ?? Infinity),
                baseRate: dispatchBaseRate(state, material), carry: c?.carry ?? 0,
                stock: state.materials?.[id] ?? 0, gained: 0,
            };
        }).filter(entry => Number.isFinite(entry.baseRate) && entry.baseRate > 0);
        for (const entry of entries) {
            const hours = Math.max(0, entry.until - entry.at) / DISPATCH_HOUR_MS;
            creditProduction(entry, hours * entry.baseRate);
            entry.perHour = entry.baseRate;
        }
        return entries;
    }
    /** 생산하는 재료 전부 정산한다. 새로 열린 재료는 이 시각에서 시작한다. */
    function dispatchSettle(state, now) {
        return settleProduction(state, now);
    }
    function settleProduction(state, now, untilByPost = null) {
        const gained = {};
        let total = 0;
        if (!Number.isFinite(now)) return { gained, total };
        state.materials = state.materials ?? {};
        const entries = projectResourceProduction(state, now, untilByPost);
        // 산출이 0 인 재료(등록 영웅이 없다 — R574 D16)도 시계는 `now` 로 옮긴다 — 영웅이 없던 시간을 나중에 소급하지 않는다 · 소수 진행도는 둔다
        state.resourceProduction = openProductionNodes(state).map(m => {
            const entry = entries.find(e => e.post === m.post);
            return entry ? { post: entry.post, at: Math.max(entry.at, now), carry: entry.carry }
                : { post: m.post, at: now, carry: productionClock(state, m.post)?.carry ?? 0 };
        });
        // ~~하나 더 — 자원 줄 운 단계 몫(`effects.more` · R612)~~ — 2026-11-30 · R615 D9 꺼 둠: 연구소 수열을 안 굴린다(INTERFACE §5-2)
        for (const { id, stock, gained: n } of entries) {
            if (n <= 0) continue;
            state.materials[id] = stock;
            gained[id] = n;
            total += n;
            noteMaterial(state, id, n);   // 의뢰 「재료」 (R457)
        }
        return { gained, total };
    }
    /** 재료의 게이지와 생산량 — 상태 불변. 연구소가 안 섰거나 모르는 재료는 null. */
    function dispatchProgress(state, post, now) {
        if (!Number.isFinite(now)) return null;
        const entry = projectResourceProduction(state, now).find(c => c.post === post);
        if (!entry) return null;
        const { id, perHour, carry } = entry;
        return { yieldId: id, perHour, intervalSec: DISPATCH_HOUR_MS / perHour / 1000, frac: carry };   // ~~relief~~ (R618 D17)
    }

    /* ── 도박장 줄 — 시간마다 골드 [신설 2026-10-21 사용자 「말그대로 돈버는걸로 일단」 · 「선술집 r4를 짓고 열리도록」 · R298] ──
       ⚠ 「골드는 원정에서만」(item_design §5-1)의 예외 · `[balance.csv:gamble_gold_unit]` 단위로 쌓이고 단위마다 대박을 굴린다 · 공백 상한은 재료와 같다 */
    function gambleRate(state) {
        if (!labLineOpen(state, GAMBLE_KEY)) return null;
        // 속도 = 도박장 칸 몫(R615 D6 — 앉은 수 × lab_hero_mult × lab_seat_share · ~~인원 몫 × (1 + 매력 단계 몫)~~ R612 · D9 꺼 둠)
        const perHour = B.gamble_gold_per_hour * labVal(state, GAMBLE_KEY, 'income', 1) * seatShare(state, 'gamble') / B.gamble_gold_unit;   // 단위 수
        // 대박 = 「대박」 지점만(R612 — ~~+ 운 효과~~ · 운은 손님 잭팟 −로 갔다 · 장치는 아직 · PLAN_lab_stats §2-3)
        return { perHour, burst: Math.min(1, Math.max(0, labVal(state, GAMBLE_KEY, 'burst', 0))) };
    }
    const labClockOf = state => (state.labClock ??= { gamble: null, train: null, lib: null, study: {} });
    /** `now` 까지 정산 — 들어온 골드 · in-place. 닫혀 있으면 시계를 지우고 · 처음 열린 정산은 시계만 세운다 */
    function gambleSettle(state, now, until = Infinity) {
        const clk = labClockOf(state);
        if (!labLineOpen(state, GAMBLE_KEY)) { clk.gamble = null; return 0; }
        if (!clk.gamble) { clk.gamble = { at: now, carry: 0 }; return 0; }
        const r = gambleRate(state);
        const sum = r.perHour > 0 ? productionAmount(clk.gamble, r, now, until) : clk.gamble.carry;
        const made = Math.floor(sum + 1e-9);
        clk.gamble = { at: Math.max(clk.gamble.at, now), carry: Math.max(0, sum - made) };
        const gold = (made + labBurst(state, made, r.burst)) * B.gamble_gold_unit;
        if (gold > 0) state.resources.gold = (state.resources.gold ?? 0) + gold;
        return gold;
    }

    /* ── 훈련 줄 — 훈련 칸에 앉은 영웅이 경험치를 받는다 [신설 2026-10-21 사용자 「훈련은 거기에 투입된 영웅들이 기본적으로 받는거임」 · R298 · 칸 2026-11-30 · R615 D7] ──
       시간당 XP = 지금 레벨의 필요 XP × `[balance.csv:train_level_per_hour]`(R615 D9 — ~~× 통솔 단계 속도~~ 꺼 둠) + 「속도」의 고정 XP · **상한 = 로스터 최고 레벨 − 「범위」 거리**
       (레벨을 앞에서 끌어올리는 것은 원정이다) · 등록은 겸직이라 원정에 나간 영웅도 받는다 · 소수 경험치는 `labClock.train.carry` 에 남는다 */
    const trainCap = (state, seat = null) => Math.max(0, ...state.heroes.map(h => h.level)) - labVal(state, TRAIN_KEY, 'range', 0, seat);   // 칸마다 제 레벨의 「범위」 (R626)
    /** 훈련이 그 영웅에게 채울 다음 목표 — 레벨이면 그 레벨의 필요 XP(상한 `cap` 아래만) · 만렙이면 다음 별의 XP · 더 오를 게 없으면 `null` */
    const trainNeed = (h, cap) => h.level >= B.hero_level_cap ? H.starXpNeeded(h.stars ?? 0)
        : h.level < cap ? H.xpNeeded(h.level) : null;
    /** `now` 까지 정산 — `{xp: [{uid, from, to}], books}` · in-place */
    function trainSettle(state, now, until = Infinity) {
        const clk = labClockOf(state);
        const books = {};
        if (!labLineOpen(state, TRAIN_KEY)) { clk.train = null; return { xp: [], books }; }
        if (!clk.train) { clk.train = { at: now, carry: {} }; return { xp: [], books }; }
        const at = clk.train.at;
        const hours = Math.min(Math.max(0, Math.min(now, until) - at), BASE_OFFLINE_MS) / DISPATCH_HOUR_MS;
        const carry = {};
        const ups = [];
        if (hours > 0) {
            // 속도 = 필요 XP × train_level_per_hour × 그 칸 「속도」 배수 × (1 + 교관) (2026-12-02 · R626 D8 · D10 — ~~+ 「속도」 고정 XP~~ · ~~× 통솔 단계 속도~~ R615 D9 꺼 둠)
            const mult = B.train_level_per_hour * (1 + mentorPct(state));
            for (const uid of kindUids(state, 'train')) {   // 훈련 칸 영웅마다 — 칸마다 제 레벨 (R626)
                const seat = labSeatOf(state, uid);
                const speed = labVal(state, TRAIN_KEY, 'speed', 1, seat);
                const cap = trainCap(state, seat);
                const h = heroById(state, uid);
                const from = h.level;
                let left = hours, x = clk.train.carry[uid] ?? 0;
                while (left > 1e-12) {
                    // 만렙 뒤 별 [2026-11-11 사용자 「연구소 훈련도 그냥 쌓으라고해」 · hero_design §5] — 만렙이면 다음 별까지 쌓는다 ·
                    //   기본 XP는 만렙 행의 필요 경험치로 계산한다. 범위 상한(`cap`)은 레벨에만 건다. 별이 다 차면 멈춘다.
                    const need = trainNeed(h, cap);
                    if (need === null) break;
                    const rate = H.xpNeeded(h.level) * mult * speed;
                    if (!(rate > 0)) break;
                    const t = Math.max(0, need - h.xp - x) / rate;
                    if (t <= left) { H.grantXp(h, need - h.xp, null); x = 0; left -= t; continue; }
                    x += rate * left;
                    left = 0;
                    const g = Math.floor(x + 1e-9);
                    if (g > 0) { H.grantXp(h, g, null); x -= g; }
                }
                if (trainNeed(h, cap) !== null && x > 0) carry[uid] = x;
                if (h.level > from) {
                    const id = grantLevelBook(state, h, from);
                    if (id) books[id] = (books[id] ?? 0) + 1;
                    ups.push({ uid, from, to: h.level });
                }
            }
        } else Object.assign(carry, clk.train.carry);
        clk.train = { at: Math.max(at, now), carry };
        return { xp: ups, books };
    }

    /* ── 도서관 줄 — 시간마다 스킬 조각 [2026-11-18 · R546 · base_expedition §2-1 — ~~등록 영웅마다 그 영웅 스킬 책~~ R399 · R504 · 칸 2026-11-30 · R615 D7] ──
       **줄 시계 하나**(도박장과 같은 모양) — **필사 칸**에 앉아 있으면 시간당 `labVal(lib, interval) ÷ [balance.csv:lab_shard_hours]` 개(R615 D9 — ~~× 매력 단계 속도~~ 꺼 둠) ·
       ~~**조각 하나마다** 회차 하나로 「대박」 지점 확률 1회 → 서재 칸 영웅 하나의 책~~ — **2026-12-02 · R626 D9: 책은 서재 칸마다 자기 시계가 낸다**(`studySettle`) ·
       간격 `[balance.csv:lab_study_hours]` ÷ 그 칸 「서재」 지점 배수 · 앉은 영웅 본인 후보(고유 · 배운 칸의 직업 스킬 — 상한에 닿은 스킬도) 하나 ·
       책 하나마다 `counters.labStudy` 선증가 → `seed ^ 0xB10E` 1회 · 후보가 없으면 회차를 안 올리고 rng 를 안 연다(시계는 돈다) · `labClock.lib.rolls` 는 더 안 오른다 */
    const libSkills = h => [...new Set([h.innate, h.bookSkill].filter(id => SK?.defs?.[id]?.ownerKind === 'job' && bookable(id)))];
    /** 책 후보 — 서재 칸 영웅 중 후보 스킬이 있는 영웅만 · 서재 칸 순 (R615 D7 — ~~등록 순~~ · 화면의 후보 목록) */
    const libPool = state => kindUids(state, 'study').map(uid => heroById(state, uid)).filter(Boolean)
        .map(h => ({ uid: h.uid, skills: libSkills(h) })).filter(p => p.skills.length);
    function libRate(state) {
        // 필사 칸이 비면 안 돈다 — 앉아 있으면 인원 몫 없이 필사 칸 레벨의 「간격」 배수(R574 D16 · R615 D7 · R626)
        const staffed = kindUids(state, 'copy').length > 0;
        const perHour = staffed && B.lab_shard_hours > 0 ? labVal(state, LIB_KEY, 'interval', 1) / B.lab_shard_hours : 0;
        return { perHour };   // ~~chance 책 확률~~ — R626 D9 서재 시계로
    }
    /** 서재 칸 하나의 시간당 책 — 앉아 있으면 그 칸 「서재」 배수 ÷ `lab_study_hours` · 비었으면 0 (R626 D9) */
    const studyRate = (state, seat) => ({ perHour: seatUid(state, seat) && B.lab_study_hours > 0 ? labVal(state, LIB_KEY, 'study', 1, seat) / B.lab_study_hours : 0 });
    /** 서재 칸마다 `now` 까지 — 책은 `addBook` · `out.books` 에 더한다 · in-place · 빈 칸 · 사람이 바뀐 칸의 시계는 지우고 새로 세운다(등록 시각부터) (R626 D9) */
    function studySettle(state, now, until, out) {
        const clk = labClockOf(state);
        const cur = clk.study && typeof clk.study === 'object' ? clk.study : {}, next = {};
        for (const x of seatsOfKind('study')) {
            const uid = seatUid(state, x.seat);
            if (!uid) continue;
            const old = cur[x.seat];
            if (!old || old.uid !== uid || !Number.isFinite(old.at)) {
                const since = state.labSince?.[uid];
                next[x.seat] = { uid, at: Number.isFinite(since) ? Math.min(since, now) : now, carry: 0 };
                if (!(next[x.seat].at < now)) continue;
            }
            const c = next[x.seat] ?? old, r = studyRate(state, x.seat);
            const sum = r.perHour > 0 ? productionAmount(c, r, now, until) : c.carry;
            const made = Math.floor(sum + 1e-9);
            const h = heroById(state, uid), skills = h ? libSkills(h) : [];
            for (let i = 0; i < made && skills.length; i++) {
                state.counters.labStudy = (state.counters.labStudy ?? 0) + 1;
                const rng = makeRng(seedOf(state, 0xB10E, state.counters.labStudy));
                const id = skills[Math.floor(rng() * skills.length)];
                addBook(state, id);
                out.books[id] = (out.books[id] ?? 0) + 1;
            }
            next[x.seat] = { uid, at: Math.max(c.at, Math.min(now, until)), carry: Math.max(0, sum - made) };
        }
        clk.study = next;
    }
    /** `now` 까지 정산 — `{shards, books: {skillId: n}}` · in-place(조각은 `state.skillShards` · 책은 `addBook`). 닫혀 있으면 시계를 지우고 · 처음 열린 정산은 시계만 세운다 */
    function libSettle(state, now, until = Infinity) {
        const clk = labClockOf(state), out = { shards: 0, books: {} };
        if (!labLineOpen(state, LIB_KEY)) { clk.lib = null; clk.study = {}; return out; }
        studySettle(state, now, until, out);   // 서재 — 칸마다 시계 (R626 D9)
        if (!clk.lib) { clk.lib = { at: now, carry: 0, rolls: 0 }; return out; }
        const old = clk.lib, r = libRate(state);
        const sum = r.perHour > 0 ? productionAmount(old, r, now, until) : old.carry;
        const made = Math.floor(sum + 1e-9);
        if (made > 0) state.skillShards = (state.skillShards ?? 0) + made;
        out.shards = made;
        clk.lib = { at: Math.max(old.at, now), carry: Math.max(0, sum - made), rolls: old.rolls ?? 0 };
        return out;
    }

    /* ~~연구 — 지점 레벨 올리기(`labCost` · `labResearchStart` · `labResearchCancel` · 연구 경계 나눠 정산 · 의뢰 연구 끝 다시 굴림)~~ [2026-10-21 · R298 · R455 · R592] —
       **2026-11-30 · R618 · PLAN_lab_seats D13 걷음**(사용자 「연구소에 있는 모든 연구를 없애야해 이제 연구는 없고 영웅들이 직접 들어가는시스템이잖아」) */
    /** 지점 한 칸 — 열림 · 지금 값(레벨 0 — `labLv` · D14) · 상태 불변 (R618 — ~~lv · max · cap · levels · levelRanks · opens · next · err~~ 연구 · 레벨 목록 전용) */
    function labNodeInfo(state, line, r) {
        return { node: r.node, ord: r.ord, open: labLineOpen(state, line) && labNodeOpen(state, r), unlockRank: r.unlockRank, value: nodeValue(r, labLv(state, line, r.node)) };
    }
    /**
     * 연구소 정산 — in-place · 재료 · 도박장 · 훈련 · 도서관 · 수색 · 대장간을 `now` 까지 한 번에(2026-11-30 · R618 — ~~끝난 연구가 있으면 끝난 시각까지 옛 값으로 나눠 정산 · `done`~~).
     *   공백 상한은 각 생산 시계의 시작 + 상한 · 실제 시계는 `now` 까지 옮겨 초과 시간을 버린다. 수색은 이 상한을 받지 않는다.
     *   수색 시계는 앉은 영웅마다 앉은 시각부터 선다(2026-11-15)
     * @returns `{gained, gold, shards, xp: [{uid, from, to}], books, forge: {tempers}}` — `shards` = 도서관 줄 조각(R546) · `books` = 도서관 줄 확률 책 + 훈련 첫 책 (R504 · R546) ·
     *   `forge.tempers` = 대장간 줄이 붙인 담금질 `[{uid, item, act, v, up}]` (R612 — ~~만든 장비 · 물약~~ R574)
     */
    function labSettle(state, now) {
        if (!Number.isFinite(now)) return { gained: {}, gold: 0, shards: 0, xp: [], books: {}, forge: { tempers: [] }, seatUps: [], rerolled: 0 };
        const cmBefore = commissionLevel(state);   // 의뢰 레벨 — 칸 레벨이 오른 뒤 비교한다 (R626 D7)
        const d = settleProduction(state, now);
        const gold = gambleSettle(state, now);
        const { xp, books } = trainSettle(state, now);
        // 도서관 줄 — 조각 수 · 확률 책(훈련의 첫 책과 한 묶음 — 둘 다 이미 `state.books` 에 쌓였다 · 2026-11-15 · R504 · 2026-11-18 · R546)
        const lib = libSettle(state, now);
        for (const [id, n] of Object.entries(lib.books)) books[id] = (books[id] ?? 0) + n;
        visitSettle(state, now);
        // 대장간 줄 — 담금질 칸 영웅이 낀 장비에 담금질 (2026-11-29 · R612 — 꺼진 동안 시간 상한 없음 · ~~장비 칸 · 물약 재고~~ R574)
        const forge = forgeSettle(state, now);
        // 칸 레벨 — 위를 옛 레벨로 정산한 **뒤** 앉아 있던 시간을 더한다(소급하지 않는다 · 2026-12-02 · R626 D1 · D3) · 의뢰 레벨이 올랐으면 안 받은 카드를 다시 굴린다(D7)
        const seatUps = seatLvSettle(state, now);
        const rerolled = commissionRelevel(state, cmBefore);
        return { gained: d.gained, gold, shards: lib.shards, xp, books, forge, seatUps, rerolled };
    }
    /** 세이브를 연 첫 정산에서 보관한 생산분만 알림에 남긴다 (ADR-1296) · 대장간 줄이 붙인 담금질 수 `tempers` 도 든다 (2026-11-29 · R612 — ~~장비 `gear` · 물약 `potions`~~ R574). */
    function labResume(state, now) {
        const materialCap = resourceOfflineHours(state) * DISPATCH_HOUR_MS;
        const { gained, gold, shards, books, forge } = labSettle(state, now);
        const bookCount = Object.values(books).reduce((sum, n) => sum + n, 0);
        const tempers = forge.tempers.length;
        const awayMs = now - state.savedAt;
        if (!Number.isFinite(awayMs) || awayMs <= 0 || !(gold || shards || bookCount || tempers || Object.keys(gained).length))
            return { receipt: null };
        const productionMs = Math.min(awayMs, BASE_OFFLINE_MS);
        const materialProductionMs = Math.min(awayMs, materialCap);
        const receipt = { at: now, awayMs, productionMs, materialProductionMs, gained, gold, shards, books: bookCount, tempers };
        state.offlineReceipt = receipt;
        return { receipt };   // ~~done 연구 끝~~ (R618)
    }
    /** 연구소 한 덩어리 — 상태 불변 · rng 0 · 정산하지 않는다 (INTERFACE §2-7) ·
     *  `seats` = 칸 19개(표 순 · 앉은 영웅 · 열림) · `heroCap` = 인원 상한 · `seated` = 앉은 수 (2026-11-30 · R615 — ~~줄의 `effects`~~ D9 걷음) */
    function labState(state, now) {
        // ~~research 하고 있는 연구~~ — 2026-11-30 · R618 걷음
        const lines = LAB_LINES.map(line => {
            const open = labLineOpen(state, line);
            const out = {
                line, open, active: open, seats: { cap: lineSeats(line).length, uids: labRegList(state, line) },
                nodes: labLineNodes(line).map(r => labNodeInfo(state, line, r)),
            };
            if (line === GAMBLE_KEY) out.perHour = open ? gambleRate(state).perHour * B.gamble_gold_unit : 0;
            if (line === TRAIN_KEY) out.cap = trainCap(state);
            if (line === LIB_KEY) {   // 도서관 = 필사 조각 시계 하나 · 서재 칸 영웅의 후보 스킬(중복 없이 · 서재 칸 순) (R546 · ~~chance 책 확률~~ R626 — 서재 시계)
                const c = state.labClock?.lib;
                const r = libRate(state);
                const amount = open && c ? productionAmount(c, r, now) : 0;
                out.production = { perHour: open ? r.perHour : 0, frac: Math.max(0, amount - Math.floor(amount + 1e-9)),
                    skills: [...new Set(libPool(state).flatMap(p => p.skills))] };
            }
            return out;
        });
        // 칸 — 칸 레벨 · 그 칸이 받는 지점의 값(그 칸 레벨 · 의뢰 = 의뢰 레벨) (2026-12-02 · R626 · INTERFACE §2-7)
        const seats = LAB_SEATS.map(x => {
            const v = seatLvView(state, x, now);
            return { ...x, uid: seatUid(state, x.seat), open: labLineOpen(state, x.line), lv: v.lv, max: v.max, frac: v.frac, remainMs: v.remainMs, fx: seatFxAt(state, x, v.lv) };
        });
        return { rank: labRank(state), resourceOfflineHours: resourceOfflineHours(state), lines,
            seats, heroCap: labHeroCap(state), seated: labSeated(state) };
    }
    /** 칸 레벨 `lv` 일 때 그 칸이 받는 지점 값 `[{node, value}]` — `lab_node.csv` 순 · `max_lv` 에서 자른다 · 의뢰 = 의뢰 레벨(R626 · `labState` · `labSeatLevels` 가 같이 쓴다) */
    function seatFxAt(state, x, lv) {
        return LAB_NODES.filter(n => NODE_SEAT[labNodeKey(n.line, n.node)] === x.kind).sort((a, b) => a.ord - b.ord)
            .map(n => ({ node: n.node, value: n.node === 'commission' ? commissionLevelAt(state, lv) : nodeValue(n, Math.min(n.max, lv)) }));
    }
    /** 칸 하나의 레벨별 표 — 레벨 0 ~ 끝마다 누적 앉은 시간 · 그 레벨의 효과(0 행은 표의 바닥 — 칸은 처음부터 Lv1 · R642) · 상태 불변 · rng 0 (2026-12-02 · R632 · INTERFACE §2-7 · SCREEN_DESIGN §8 「고른 칸」) ·
     *  **의뢰 칸은 그 칸 레벨이 여는 의뢰 레벨 상한**(`commission_level.csv:seat_lv` 고비만 — 누적 수령 수는 안 본다 · 실제 의뢰 레벨은 `labState` 의 `fx`) —
     *  수령 수까지 보면 아직 의뢰를 안 받은 판에선 모든 행이 0 이라 「레벨이 무엇을 여는가」가 안 읽힌다 */
    function labSeatLevels(state, seat) {
        const x = seatRow(seat);
        if (!x) return null;
        const fxAt = lv => (x.kind === 'commission' ? seatFxAt(state, x, lv).map(f => (f.node === 'commission' ? { node: f.node, value: commissionCapAt(lv) } : f)) : seatFxAt(state, x, lv));
        return { seat: x.seat, kind: x.kind, max: SEAT_LV_MAX,
            rows: SEAT_LV_CUM_MS.map((ms, lv) => ({ lv, ms, fx: fxAt(lv) })) };
    }

    /* ── 연구소 「대장간」 줄 — 담금질 [신설 2026-11-24 · R574 · **2026-11-29 · R612 · PLAN_lab_stats §1-3 · D4 ~ D7** · base_expedition §2-1 · INTERFACE §2-7] ──
       **장비 · 물약을 만들지 않는다**(사용자 「장비는 어차피 나오니까」 · 「물약은 안만든다」 — ~~R574 장비 · 물약 생성 · 줄 공용 장비 칸 · 「무엇을 만들지」 목표~~).
       **담금질 칸** 영웅마다 시계 하나(수색과 같은 모양 — 등록 시각에서 선다 · 칸 2026-11-30 · R615) · 간격 `[balance.csv:lab_forge_temper_hours]`(R615 D9 — ~~÷ 힘 단계 속도~~) · 차면 **그 영웅이 낀** 장비 중
       강화되는 부위(목걸이 · 반지 빼고) · 담금질이 없고 · 강화 상한 아래인 것 하나에 **무작위 담금질**(그 장비 다음 도전에 뜻 있는 것 — 막기는 강등 · 파괴가 있을 때만 ·
       달구기는 본 확률이 1 아래일 때만) · 몫 = `temper_action.csv` 단계 1(~~운 단계 확률이면 단계 2~~ — R615 D9 꺼 둠 · 굴림은 그대로) → `item.temper = {act, v, lab: true}`.
       **장비 하나에 하나**(담금질 규칙 그대로 · 손 담금질이 덮어쓴다 — `temperItem`) · 붙일 곳이 없으면 그 시계가 진행 1 로 쉬고(`rest`) 붙일 곳이 생긴 정산의 `now` 에 바로 하나 ·
       꺼진 동안 시간 상한 없음(붙일 칸 수가 상한 — 수색과 같은 예외) · 대장간 r4(손 담금질 켜기)를 **안 기다린다**(줄이 열리면 셋 다 — D5) · 비용 없음 ·
       rng = 붙을 때마다 `seed ^ 0xF0D1` · `counters.labTemper` 선증가 — 3회(장비 → 담금질 → 위 단계 · INTERFACE §5-2) */
    /** 빈 대장간 줄 — 새 게임 · v50 이관 · 모양이 틀린 세이브 */
    function newForge() { return { clocks: {} }; }
    const forgeOf = state => (state.labForge ??= newForge());
    /** 시계 하나의 간격(ms) — 담금질 시간(2026-11-30 · R615 D9 — ~~÷ 대장간 줄 속도(힘 단계 · R612)~~ 꺼 둠) · `state` 는 옛 자리 그대로 받는다 */
    const forgeStepMs = state => Math.max(0, B.lab_forge_temper_hours) * DISPATCH_HOUR_MS / labVal(state, FORGE_KEY, 'temper', 1);   // ÷ 담금질 칸 레벨의 속도 배수 (2026-12-02 · R626 D10)
    /** 그 장비의 다음 도전에 뜻 있는 담금질(`temper_action.csv` 순) — 막기는 강등 · 파괴가 있을 때만(`riskless` · R530) · 달구기는 본 확률이 1 아래일 때만 */
    function temperUseful(state, it) {
        const base = I.upgradeChance(it, limitsOf(state).upgrade), safe = riskless(state, it);
        return [...TEMPER.values()].filter(a => (a.effect === 'guard' ? !safe : a.effect === 'chance' ? base != null && base < 1 : true));
    }
    /** 그 영웅에게 줄 담금질을 붙일 후보 — 낀 장비(착용 위치 순) 중 강화되는 부위 · 담금질 없음(손 · 줄 무엇이든) · 강화 상한 아래 · 뜻 있는 담금질이 있는 것 */
    function forgeCandidates(state, h) {
        const max = limitsOf(state).upgrade, out = [];
        for (const s of deps.equipSlots) {
            const it = state.items[h?.equipped?.[s.id]];
            if (!it || it.box || out.includes(it) || !I.upgradeable(it) || pendingOf(it) || I.upgradeCost(it, max) == null) continue;
            if (temperUseful(state, it).length) out.push(it);
        }
        return out;
    }
    /** 줄 담금질 하나 — rng 3회(장비 `floor(u × 후보 수)` → 담금질 `floor(u × 뜻 있는 수)` → 위 단계 굴림(R615 D9 — 몫이 꺼져 늘 단계 1 · 확률 0 이어도 굴린다)) · in-place */
    function forgeTemper(state, h, cands) {
        state.counters.labTemper = (state.counters.labTemper ?? 0) + 1;
        const rng = makeRng(seedOf(state, 0xF0D1, state.counters.labTemper));
        const it = cands[Math.floor(rng() * cands.length)];
        const acts = temperUseful(state, it);
        const a = acts[Math.floor(rng() * acts.length)];
        // 위 단계 — 운 단계 몫(R612)이 꺼져(R615 D9) 늘 단계 1 · **굴림은 그대로 3회째를 소비한다**(INTERFACE §5-2 — 다시 켜도 같은 시드가 같은 장비 · 손질을 낸다)
        rng();
        const up = false;
        const v = a.tiers.get(up ? 2 : 1);
        it.temper = { act: a.id, v, lab: true };
        return { uid: h.uid, item: it.uid, act: a.id, v, up };
    }
    /**
     * 대장간 줄 정산 — 줄 담금질 · in-place · `labSettle` 이 부른다 (INTERFACE §2-7 · 2026-11-29 · R612 · PLAN_lab_stats D4).
     *   줄이 닫혀 있으면 시계를 다 지운다.
     *   ① 시계를 등록과 맞춘다 — 등록이 풀린 영웅의 시계는 지우고 · 없으면 등록 시각(`labSince` · 없으면 `now`)에서 선다(수색과 같다 — 옮기면 처음부터)
     *   ② 쉬던 시계(`rest`) — 그 영웅에게 붙일 곳이 생겼으면 `now` 에서 진행 1 로 깬다(쉬는 동안 시간을 쌓지 않는다 · 깬 그 `now` 에 바로 하나)
     *   ③ 찬 순서대로(동률 = 줄 명단 순) 하나씩 — 붙일 곳(`forgeCandidates`)이 없으면 그 시각에 진행 1 로 쉰다 · 있으면 담금질 하나(`forgeTemper`)
     *   ④ 도는 시계는 `now` 로 옮긴다 · 꺼진 동안 시간 상한 없음(붙일 칸 수가 상한) · 비용 없음
     * @returns `{tempers: [{uid, item, act, v, up}]}` — 이번 정산에 붙은 것(`uid` = 영웅 · `item` = 장비 uid · `up` = 단계 2 몫인가)
     */
    function forgeSettle(state, now) {
        const out = { tempers: [] };
        if (!Number.isFinite(now)) return out;
        const F = forgeOf(state);
        if (!labLineOpen(state, FORGE_KEY)) { F.clocks = {}; return out; }
        const regs = kindUids(state, 'temper');   // 담금질 칸 영웅 (R615 — 칸 하나)
        // ① 등록과 맞춘다
        for (const uid of Object.keys(F.clocks)) if (!regs.includes(uid)) delete F.clocks[uid];
        for (const uid of regs) if (!F.clocks[uid]) {
            const since = state.labSince?.[uid];
            F.clocks[uid] = { at: Number.isFinite(since) ? Math.min(since, now) : now, carry: 0 };
        }
        const heroOf = uid => heroById(state, uid);
        // ② 쉬던 시계 깨우기
        for (const uid of regs) if (F.clocks[uid].rest && forgeCandidates(state, heroOf(uid)).length) F.clocks[uid] = { at: now, carry: 1 };
        const step = forgeStepMs(state);   // 간격은 줄 하나 (R615 D9 — ~~힘 단계~~ 꺼 둠)
        const running = uid => !F.clocks[uid].rest;
        const progressAt = (uid, t) => { const c = F.clocks[uid]; return step > 0 ? Math.min(1, c.carry + Math.max(0, t - c.at) / step) : c.carry; };
        // ③ 찬 순서대로 — 한 바퀴마다 붙이기 하나 또는 쉬기 하나라 끝난다(붙일 칸은 영웅마다 부위 수뿐 · 상한은 안전장치) · 끝에 닿는 것은 부동소수 오차(`EPS` ms) 안이면 든다
        const EPS = 1e-6;
        if (step > 0) for (let guard = 0; guard < 100000; guard++) {
            let key = null, due = Infinity;
            for (const uid of regs) {
                if (!running(uid)) continue;
                const c = F.clocks[uid], t = c.at + Math.max(0, 1 - c.carry) * step;
                if (t <= now + EPS && t < due) { key = uid; due = t; }
            }
            if (key == null) break;
            const at = Math.min(due, now), cands = forgeCandidates(state, heroOf(key));
            if (!cands.length) { F.clocks[key] = { at, carry: 1, rest: true }; continue; }
            out.tempers.push(forgeTemper(state, heroOf(key), cands));
            F.clocks[key] = { at, carry: 0 };
        }
        // ④ 도는 시계는 `now` 로 — 다음 정산의 간격은 그때의 값으로 잰다
        for (const uid of regs) if (running(uid)) F.clocks[uid] = { at: now, carry: Math.min(progressAt(uid, now), 1 - 1e-9) };
        return out;
    }
    /**
     * 대장간 줄 한 덩어리 — 상태 불변 · rng 0 · **정산하지 않는다**(앱 시계가 `labSettle` 을 먼저 부른다 · INTERFACE §2-7 · 2026-11-29 · R612).
     * @returns `{open, rows: [{uid, hours, free, clock: {nextAt, remainMs, frac, rest}}]}` — `hours` = 지금 간격(R615 D9 — ~~힘 단계 반영~~) · `free` = 지금 담금질을 붙일 수 있는 그 영웅 착용 장비 수 ·
     *   `rest` = 붙일 곳이 없어 쉰다(`nextAt` · `remainMs` null · `frac` 1) · 정산이 아직 안 세운 시계는 등록 시각에서 선 것으로 보인다
     *   (~~`making` · `slots` · `targets` · `rows[].target` · `level` · `cost`~~ R574 — 장비 · 물약 생성과 함께 걷음)
     */
    function forgeLabState(state, now) {
        const F = state.labForge ?? newForge();
        const open = labLineOpen(state, FORGE_KEY), step = open ? forgeStepMs(state) : 0;
        const rows = !open ? [] : kindUids(state, 'temper').map(uid => {
            const since = state.labSince?.[uid];
            const c = F.clocks?.[uid] ?? { at: Number.isFinite(since) ? Math.min(since, now) : now, carry: 0 };
            const carry = Number.isFinite(c.carry) ? c.carry : 0;
            let clock;
            if (c.rest) clock = { nextAt: null, remainMs: null, frac: 1, rest: true };
            else {
                const nextAt = step > 0 ? c.at + Math.max(0, 1 - carry) * step : null;
                clock = { nextAt, remainMs: nextAt == null ? null : Math.max(0, nextAt - now),
                    frac: step > 0 ? Math.min(1, carry + Math.max(0, now - c.at) / step) : carry, rest: false };
            }
            return { uid, hours: step / DISPATCH_HOUR_MS, free: forgeCandidates(state, heroById(state, uid)).length, clock };
        });
        return { open, rows };
    }
    // ~~`forgeSetTarget` · `forgeTake` · `forgeSalvage`~~ — 2026-11-29 · R612 · PLAN_lab_stats D7 걷음(「무엇을 만들지」 목표 · 줄 공용 장비 칸이 없다)
    /**
     * 불러온 세이브의 대장간 줄을 맞춘다 [v51 · 2026-11-24 · R574 · **2026-11-29 · R612 버전 무변경** · INTERFACE §4] — 등록 · 가방 · 창고를 맞춘 **뒤에** 부른다 · rng 0.
     *   **옛 칸 장비(`slots` · R574)는 창고 끝으로 옮긴다** — `items` 에 있고 · 상자가 아니고 · 다른 주인(가방 · 창고 · 착용) · 앞 칸과 겹치지 않는 uid · 칸 순서 그대로 ·
     *   **창고 칸 수를 넘어도 자르지 않는다**(아이템은 소유물이라 잃지 않는다 · 넘친 동안 창고에 더 넣기는 `stashFull`).
     *   옛 줄(`slots` · `make` 가 있던 세이브)의 목표 · 장비 · 물약 시계는 버리고 대장간 줄에 등록한 영웅마다 `savedAt` 에서 새 시계를 세운다 ·
     *   새 모양 시계는 등록한 영웅의 유한한 `at` · 0 ~ 1 `carry` · `rest` 는 `true` 만(아니면 지운다 — 다음 정산이 등록 시각에서 세운다)
     */
    function fitForge(s, raw) {
        const F = raw && typeof raw === 'object' ? raw : {};
        const owned = new Set([...(s.bags ?? []).flat(), ...(s.stash ?? []), ...s.heroes.flatMap(h => Object.values(h.equipped ?? {}).filter(Boolean))]);
        for (const u of Array.isArray(F.slots) ? F.slots : []) {
            const it = typeof u === 'string' ? s.items?.[u] : null;
            if (!it || it.box || owned.has(u)) continue;
            owned.add(u);
            s.stash = [...(s.stash ?? []), u];
        }
        const legacy = 'slots' in F || 'make' in F;
        const clocks = {};
        for (const [u, seat] of Object.entries(s.labReg ?? {})) {
            if (seatRow(seat)?.kind !== 'temper') continue;   // 담금질 칸 (R615)
            if (legacy) { clocks[u] = { at: s.savedAt, carry: 0 }; continue; }
            const c = F.clocks && typeof F.clocks === 'object' ? F.clocks[u] : null;
            if (!c || typeof c !== 'object' || !Number.isFinite(c.at)) continue;
            const carry = Number.isFinite(c.carry) ? Math.min(1, Math.max(0, c.carry)) : 0;
            clocks[u] = c.rest === true ? { at: c.at, carry, rest: true } : { at: c.at, carry };
        }
        return { clocks };
    }

    /* ── 자원 미니게임 [2026-10-06 사용자 「+효과가 아니라 아예 따로 미니게임을 해서 캐는 방식」 · 「영웅을 넣지 않는다 · 스탯 상관없음」 · PLAN_dispatch_watch D8] ──
       플레이어가 **직접** 캔다 — 영웅 · 능력치와 무관하고 연구소 생산도 안 건드린다. **판 점수(내림)가 곧 고른 단계의 산출물 개수**다.
       채광 = 한 번 캐기(`tap`, 오클릭 즉시 종료) · 채집 = 눌렀다 놓아 따기(`pluck`) · 벌목 = 팀버맨(`chop`). 채집·벌목 목숨 = `mg_lives` ·
       귀한 것 하나 = `mg_rare_value` 개 · 콤보(좋은 것을 놓치거나 맞으면 끊긴다)가 `mg_combo_step` 마다 배수에 `mg_combo_add` 를 더한다(`mg_combo_max` 까지) ·
       놓친 좋은 것엔 벌이 없고 콤보만 끊긴다. 판 수 상한은 없다 [2026-10-06 사용자 지시 · ADR-0533].
       rng = `deriveSeed(seed ^ 0x3A6E, counters.mg)`(선증가) — 판 번호 하나로 판이 정해져 받을 때(`mgClaim`) 다시 굴려 채점한다
       (도박장과 같은 문법 · 원정 · 제작 수열과 안 섞인다). 판 안의 시각은 전부 **판 시작부터의 ms**(화면의 판 시계 — 숨긴 탭에선 멈춘다) */
    const MG_KIND = { mine: 'tap', gather: 'pluck', log: 'chop' };
    const mgLerp = (a, b, f) => a + (b - a) * Math.min(1, Math.max(0, f));
    function mgRoll(state, post, no) {
        const rng = makeRng(seedOf(state, 0x3A6E, no));
        const kind = MG_KIND[post];
        // 채점에 드는 값은 판에 박는다 — 채점(`mgJudge`)이 판과 입력만 보고 끝난다
        const r = { no, post, kind, lives: kind === 'tap' ? 1 : B.mg_lives, score: { rare: B.mg_rare_value, step: B.mg_combo_step, add: B.mg_combo_add, max: B.mg_combo_max } };
        const pick = () => { const x = rng(); return x < B.mg_bad_pct ? 'bad' : x < B.mg_bad_pct + B.mg_rare_pct ? 'rare' : 'good'; };
        if (kind === 'tap') {
            // 광맥은 한 번에 캐진다. 떠 있는 시간이 짧아지고, 빈 칸·위험 바위는 즉시 끝난다.
            const ms = B.mg_sec * 1000, free = Array(B.mg_tap_cols * B.mg_tap_rows).fill(0), spawns = [];
            for (let at = B.mg_tap_gap_start_ms / 2; ;) {
                const k = pick();
                const life = k === 'rare' ? B.mg_tap_rare_life_ms : B.mg_tap_life_ms;
                if (at + life > ms) break;
                const open = free.flatMap((t, i) => t <= at ? [i] : []);
                if (open.length) {
                    const cell = open[Math.floor(rng() * open.length)];
                    spawns.push({ at: Math.round(at), cell, kind: k, hp: 1, life: Math.round(life * mgLerp(1, 0.72, at / ms)) });
                    free[cell] = at + life + B.mg_tap_rest_ms;
                }
                at += mgLerp(B.mg_tap_gap_start_ms, B.mg_tap_gap_end_ms, at / ms) * (0.7 + 0.6 * rng());
            }
            Object.assign(r, { ms, cols: B.mg_tap_cols, rows: B.mg_tap_rows, spawns });
        }
        if (kind === 'pluck') {
            // 한 포기씩 나타난다. 누른 시간 / power = 힘. 초록 구간에 놓으면 수확, 중앙은 +1.
            const ms = B.mg_sec * 1000, plants = [];
            for (let at = 350; at + B.mg_pluck_life_ms <= ms; at += B.mg_pluck_gap_ms) {
                const k = plants.length === 0 ? 'good' : pick();
                const from = 0.42 + rng() * 0.2;
                const width = k === 'rare' ? B.mg_pluck_rare_window : B.mg_pluck_window;
                plants.push({ at, life: B.mg_pluck_life_ms, kind: k, power: Math.round(B.mg_pluck_power_ms * (0.85 + rng() * 0.3)), from, to: from + width });
            }
            Object.assign(r, { ms, plants, perfect: B.mg_pluck_perfect });
        }
        if (kind === 'chop') {
            // 나무 — 토막 `mg_chop_height` 개 · 토막마다 가지(`b` = 'L' | 'R' | null) · 맨 아래는 비운다 · **가지 바로 위 토막은 늘 비운다**(가지 둘이 붙으면 피할 길이 없다)
            const segs = [];
            for (let i = 0; i < B.mg_chop_height; i++) {
                const b = i === 0 || segs[i - 1].b ? null : rng() < B.mg_chop_branch_pct ? (rng() < 0.5 ? 'L' : 'R') : null;
                segs.push({ b, rare: i > 0 && rng() < B.mg_rare_pct });
            }
            Object.assign(r, { segs, drain0: B.mg_chop_drain_start, drain1: B.mg_chop_drain_end, refill: B.mg_chop_refill });
        }
        return r;
    }
    /**
     * 판의 그 시각 모습 — 순수. 화면이 판 시계(`at` = 판 시작부터 ms)마다 부르고, 받을 때(`at` 생략 = 끝까지)도 같은 것을 부른다.
     * input — tap: 누름 `[{t, cell}]` · pluck: 놓음 `[{t, plant, held}]`(held = 누른 ms, poison은 0) ·
     *   chop: 도끼질 `[{t, side: 'L'|'R'}]`. 누름 · 도끼질은 시각 순이다.
     * → `{points, items, combo, mult, best, lives, over, why: 'time'|'lives'|'mistake'|'done'|null, end, …}` — tap `spawns: [{hp, done}]` /
     *   pluck `plants: [null|'got'|'perfect'|'hit'|'miss'|'dodge']` / chop `cut` · `side` · `bar` · `hit`
     */
    function mgJudge(round, input, at = Infinity) {
        const sc = round.score;
        const o = { points: 0, combo: 0, best: 0, lives: round.lives, over: false, why: null, end: null };
        const mult = c => Math.min(sc.max, 1 + Math.floor(c / sc.step) * sc.add);
        const good = v => { o.combo += 1; o.best = Math.max(o.best, o.combo); o.points += v * mult(o.combo); };
        const hurt = t => { o.combo = 0; o.lives -= 1; if (o.lives <= 0) Object.assign(o, { over: true, why: 'lives', end: t }); };
        const val = k => k === 'rare' ? sc.rare : 1;
        const list = Array.isArray(input) ? input : [];
        if (round.kind === 'tap') {
            const S = round.spawns.map(s => ({ hp: s.hp, done: null }));
            const lim = Math.min(at, round.ms), endOf = s => s.at + s.life;
            const order = round.spawns.map((_, i) => i).sort((a, b) => endOf(round.spawns[a]) - endOf(round.spawns[b]));
            let next = 0;
            // 사라짐 — 깨지 못하고 사라진 좋은 것은 콤보를 끊는다(벌은 없다)
            const expire = t => {
                for (; next < order.length && endOf(round.spawns[order[next]]) <= t; next++) {
                    const i = order[next];
                    if (!S[i].done) { S[i].done = 'gone'; if (round.spawns[i].kind !== 'bad') o.combo = 0; }
                }
            };
            for (const c of list) {
                if (o.over || !(c.t <= lim)) break;
                expire(c.t);
                if (!Number.isFinite(c.t) || c.t < 0) continue;
                const i = round.spawns.findIndex((s, j) => s.cell === c.cell && !S[j].done && s.at <= c.t && c.t < endOf(s));
                if (i < 0) { Object.assign(o, { combo: 0, lives: 0, over: true, why: 'mistake', end: c.t }); break; }
                const s = round.spawns[i];
                if (s.kind === 'bad') { S[i].done = 'boom'; Object.assign(o, { combo: 0, lives: 0, over: true, why: 'mistake', end: c.t }); break; }
                S[i].hp = 0;
                S[i].done = 'broke'; good(val(s.kind));
            }
            if (!o.over) { expire(lim); if (lim >= round.ms) Object.assign(o, { over: true, why: 'time', end: round.ms }); }
            o.spawns = S;
        }
        if (round.kind === 'pluck') {
            const R = round.plants.map(() => null), lim = Math.min(at, round.ms);
            let next = 0;
            const expire = t => {
                for (; next < round.plants.length && round.plants[next].at + round.plants[next].life <= t; next++) {
                    if (R[next]) continue;
                    R[next] = round.plants[next].kind === 'bad' ? 'dodge' : 'miss';
                    if (R[next] === 'miss') o.combo = 0;
                }
            };
            for (const c of list) {
                if (o.over || !(c.t <= lim)) break;
                if (!Number.isFinite(c.t) || !Number.isFinite(c.held) || c.held < 0 || !Number.isInteger(c.plant) || c.plant < 0) continue;
                expire(c.t);
                const d = round.plants[c.plant];
                if (!d || R[c.plant] || c.t - c.held < d.at || c.t >= d.at + d.life) continue;
                const power = c.held / d.power;
                if (d.kind === 'bad' || power < d.from || power > d.to) { R[c.plant] = 'hit'; hurt(c.t); }
                else {
                    const perfect = Math.abs(power - (d.from + d.to) / 2) <= round.perfect / 2;
                    R[c.plant] = perfect ? 'perfect' : 'got';
                    good(val(d.kind) + (perfect ? 1 : 0));
                }
            }
            if (!o.over) expire(lim);
            if (!o.over && lim >= round.ms) Object.assign(o, { over: true, why: 'time', end: round.ms });
            o.plants = R;
        }
        if (round.kind === 'chop') {
            // 시간 막대 — 첫 도끼질부터 준다 · 1초에 `drain`(벤 토막 수만큼 `drain0` → `drain1`) · 벨 때마다 `refill` · 다 닳으면 끝
            const n = round.segs.length, cut = new Set();
            const drain = k => round.drain0 + (round.drain1 - round.drain0) * k / n;
            const branch = k => k < n && !cut.has(k) ? round.segs[k].b : null;
            let i = 0, side = 'L', bar = 1, last = null;
            const run = t => {
                if (last == null || o.over) return;
                const d = drain(i), left = bar - d * (t - last) / 1000;
                if (left > 0) { bar = left; last = t; return; }
                Object.assign(o, { over: true, why: 'time', end: last + bar / d * 1000 });
                bar = 0;
            };
            for (const c of list) {
                if (o.over || !(c.t <= at)) break;
                run(c.t);
                if (o.over) break;
                last = c.t;
                side = c.side === 'R' ? 'R' : 'L';
                // 가지가 있는 쪽으로 들어갔다 — 맞고 가지는 부러진다 · 다 쓰면 그 토막은 못 벤다
                if (branch(i) === side) { cut.add(i); hurt(c.t); if (o.over) break; }
                good(val(round.segs[i].rare ? 'rare' : 'good'));
                bar = Math.min(1, bar + round.refill);
                i += 1;
                if (i >= n) { Object.assign(o, { over: true, why: 'done', end: c.t }); break; }
                // 내려온 토막의 가지가 내 쪽이다 — 벤 토막은 이미 받았다
                if (branch(i) === side) { cut.add(i); hurt(c.t); }
            }
            if (Number.isFinite(at)) run(at);
            Object.assign(o, { cut: i, side, bar, hit: [...cut] });
        }
        o.items = Math.floor(o.points + 1e-9);
        o.mult = mult(o.combo);   // 지금 콤보의 배수 — 다음 좋은 것이 아니라 방금 받은 것에 걸린 값
        return o;
    }
    /** 한 판을 연다 — 그 재료가 생산 중이어야 한다(「자원」 줄과 같은 문 · 2026-10-25 R356 — ~~고른 단계 · 「종류」 지점~~) · 판 수 상한은 없다. 거절이면 카운터가 안 오른다 */
    function mgRound(state, post) {
        if (!MG_KIND[post] || !MAT_BY_POST[post]) return { ok: false, err: 'post' };
        if (!labLineOpen(state, RES_KEY)) return { ok: false, err: 'locked' };
        state.counters.mg = (state.counters.mg ?? 0) + 1;
        state.mgPlay = { no: state.counters.mg, post, done: false };
        return { ok: true, round: mgRoll(state, post, state.counters.mg) };
    }
    /** 판을 받는다 — 마지막으로 연 판 하나 · 한 번만(`mgPlay.done`). 판 번호로 다시 굴려 끝까지 채점 → 점수(내림)만큼 그 재료 → `{ok, items, yieldId, snap}` */
    function mgClaim(state, input) {
        const p = state.mgPlay;
        if (!p || p.done || p.no !== state.counters.mg) return { ok: false, err: 'stale' };
        const m = MAT_BY_POST[p.post];
        if (!m) return { ok: false, err: 'post' };
        p.done = true;
        const snap = mgJudge(mgRoll(state, p.post, p.no), input);
        state.materials = state.materials ?? {};
        if (snap.items > 0) state.materials[m.id] = (state.materials[m.id] ?? 0) + snap.items;
        return { ok: true, items: snap.items, yieldId: m.id, snap };
    }

    /**
     * 출발 — 런을 열고 **첫 라운드를 연다**(R130 — ~~첫 라운드까지 계산~~). **보상은 하나도 안 준다** — 라운드의 보상은 그 라운드가 끝나는 시각에
     * `stepRun`(검증은 `advanceRun`)이 준다. 시드는 마스터 시드 + 전투 카운터에서 파생된다: 같은 세이브에서 다음 원정은 언제 돌려도 같다(도중에 장비를 안 바꾸면).
     * 리포트는 **지금 목록 맨 앞에 선다** — `reason: null` 이 「진행 중」이고 라운드를 이길 때마다 찬다.
     * **이어 가기** [2026-09-29 사용자 지시] — `from` = 그 부대의 앞 런 핸들. 주면 **그 부대가 처음 나간 편성 그대로**(핸들의 `squad` — 인원 · 진형 · 물약 칸 · 전술 칸) 나간다.
     *   편성을 고쳐도 나가 있는 부대는 안 바뀐다 — 고친 편성으로 나가려면 철수하고 다시 보낸다(`from` 없이 보내면 지금 편성을 새로 굳힌다).
     *   **재도전은 예외다** [2026-10-24 사용자 지시] — 앞 런이 **졌으면**(전멸 · 시간 초과 — 같은 칸을 다시 돈다 · 챕터보스면 앞 칸으로 간다) 그 편성의 **지금 모습**을 새로 굳힌다(고쳤으면 고친 편성 · 안 고쳤으면 같은 편성).
     *     지금 편성으로 못 나가면(비웠다 · 탐험 · 다른 부대 영웅 — `presetErr`) 굳힌 편성 그대로 나간다 — 자리를 비운 사이 부대가 서지 않는다
     *   `from` 이 그 부대의 마지막 런이 아니거나(뒤에 새 런이 섰다) 부대가 멈췄으면(철수 · 끊김) `stopped`
     * **난이도** [2026-10-10 · R236] — `diff`(기본 고른 단)로 나간다 · 이어 가는 런은 `diff` 를 안 주면 **앞 런의 단 그대로**(`from.difficulty` — 그새 고른 단이 바뀌어도).
     *   화면은 `nextRepeat` 이 답한 단을 넘긴다 — **바퀴를 넘는 런**이면 다음 단이고, 고른 단이 앞 런의 단이었으면 고른 단도 따라간다 (2026-10-24 사용자 · R354)
     *   몬스터 레벨 = `stageLevel(stageId, 단)` · 단은 부대 자리 · 리포트 · 핸들의 `difficulty` 에 남는다
     * @returns `{ok, run, report}` — `run` = 핸들 `{stageId, preset, difficulty, report, result, done, squad}` (INTERFACE §2-7)
     */
    /**
     * 로컬 발급 제안 — 읽기 전용. 외부 발급기는 이 판 번호에 씨앗을 채워 departRun에 준다.
     * 출발 가능 여부·실제 예약은 departRun이 판정한다. 첫 보스도 일반 판과 같다.
     */
    function stageSeedRequest(state, stageId, no = state.preset, diff = curDiff(state)) {
        if (!includesChapter(diff, deps.stages[stageId]?.chapter) || !Number.isInteger(no) || no < 1 || no > state.presets.length)
            throw new Error('stage seeds: invalid stage/difficulty/preset');
        return planStageSeeds(state, stageId, diff, no, BT.stageRounds(deps.stages[stageId]).length, seedOf);
    }

    function departRun(state, stageId, now, no = state.preset, from = null, diff = from ? from.difficulty ?? BASE_DIFF : curDiff(state), seedGrant = null) {
        if (from && !continuable(state, from, no)) return { ok: false, err: 'stopped' };
        const dif = diff;
        // 굳힌 편성을 물려받나 — 이긴 런의 이어 가기는 언제나 · **진 런의 재도전은 지금 편성으로 못 나갈 때만**(그새 고친 편성이 먹는다 · 2026-10-24 사용자 지시)
        const held = from && (from.report.won || presetErr(state, presetAt(state, no), no)) ? from.squad : null;
        // 이어 가는 런은 **굳힌 편성**으로 판정한다 — 그 인원은 칸 사이에도 나가 있어(`runParty`) 다른 일에 붙잡힐 틈이 없다 · 재도전의 지금 편성은 위에서 이미 섰다
        //   챕터보스가 죽어 있는 칸은 이어 가는 런도 못 나간다 — 반복은 `nextRepeat` 이 돌아오는 시각까지 기다리게 한다 (2026-10-10 · R240)
        const why = from ? (stageUnlocked(state, stageId, dif) ? respawnErr(state, stageId, dif, now) ?? (held ? presetErr(state, held, no) : null) : 'locked') : canDepart(state, stageId, now, no, dif);
        if (why) return { ok: false, err: why };
        // 검증을 먼저 끝낸다 — 틀리거나 오래된 외부 발급값 때문에 도는 부대를 끊지 않는다.
        const planned = stageSeedRequest(state, stageId, no, dif);
        const grant = seedGrant ?? planned;
        validateStageGrant(grant, planned, state);
        const stageSeeds = clone(grant);
        // **그 부대의** 원정이 돌고 있으면 새 판 예약 전에 끊는다 — 철수와 같다(진행 중이던 라운드는 없던 것 · 리포트 `retreat` · 반복 off).
        //   보상은 이긴 라운드에만 들어오므로 끊고 다시 보내는 것이 가속 수단이 안 된다. 옛 핸들은 리포트 판정이 서서 `done` 으로 거절된다.
        //   **다른 부대는 안 건드린다** [2026-09-23 · 다부대] — 부대마다 제 칸을 가진다
        // 바퀴를 넘은 이어 가기 — 고른 단이 넘기 전 단이었으면 따라간다 · 다른 단을 골라 뒀으면 그대로 (2026-10-24 사용자 · R354)
        const was = from ? from.difficulty ?? BASE_DIFF : dif;
        if (dif !== was && curDiff(state) === was) state.difficulty = dif;

        const rng = makeRng(stageSeeds.combatSeed);
        // **전원이 나간다** [개정 2026-09-08 — 「출정 아웃」 폐기] (base_expedition_design §1-1). 이 인원이 핸들의 `party` 로 굳는다 —
        //   원정 중에 편성을 바꿔도 도는 원정은 이 인원 · 이 인원의 전술로 싸운다 (R92)
        //   편성 `no`(기본 고른 편성)의 파티다 (R122) · **이어 가는 런은 처음 나간 편성 그대로다**(`from.squad` · 2026-09-29 — ~~반복은 그 편성의 지금 모습으로 나간다~~) · 재도전은 지금 편성(위 `held`)
        const preset = held ?? presetAt(state, no);
        const going = preset.party.slice();
        // 굳힌 편성 — 이 부대가 철수할 때까지 이긴 런의 이어 가기가 모두 이것으로 나간다. 처음 나갈 때 · 재도전할 때 편성을 베낀다(편성은 계획이라 그 뒤에 고쳐도 된다)
        const squad = held ?? { party: going.slice(), formation: clone(preset.formation), potionSlots: padSlots(state, preset.potionSlots ?? []), potionHp: potionHpOf(preset), tactics: clone(fitTactics(preset.tactics)) };
        // 전술 칸 · 진형을 **굳힌 편성으로** 센다 — 편성 `no` 자리에 그것을 끼운 읽기 전용 사본(새로 굳히는 런은 굳힌 것이 곧 지금 편성이라 상태 그대로)
        const view = held ? withSquad(state, no, squad) : state;
        // 몬스터 레벨 = **그 단의 칸 레벨 열(`level_col`) + 단의 더하기**(만렙에서 자른다 · `stageLevel` · 2026-10-10 R236 · 2026-10-24 R338) — 위험도가 폐지돼 플레이어가 바꾸는 숫자는 없다
        //   (2026-09-29 · ~~올린 양 포함 · R87~~). 노말은 더하기가 없어 `dlvl` 그대로다. rng 를 안 쓰므로 수열이 안 밀린다
        const level = stageLevel(stageId, dif);
        // 물약 — **이 런을 열 때** 그 편성의 칸 구성을 재고에서 앞 칸부터 채운다(모자란 칸은 빈다). 재고는 마실 때 준다(`advanceRun`).
        //   둘째 라운드부터는 정산이 굳힌 편성의 칸을 재고에서 다시 채워 넘긴다 — 원정 도중에 만들거나 산 물약은 다음 라운드부터 든다 (battle_design §7-1 · R124 · R315). rng 0
        // 작전 카드는 **이 순간의 것으로** 굳힌다 — 열린 칸 카드의 옵션 줄을 핸들의 `tactics` 로 · 카드 규칙을 `tacticRules` 로 (R130 · R586 · tactic_card_design §2-4) ·
        //   도중 장착 · 인챈트는 다음 런부터 · `refit` 은 규칙을 안 바꾼다. rng 0
        const tactics = tacticSnap(view, no);
        const rules = tacticRules(view, no);
        //   자리(`byUid`)도 굳힌 편성의 것이다(`partyUnits` · 관전 아레나) · ~~함께 잡은 몬스터 수 `fixed.kills`~~ R586 걷음
        const byUid = formationOf(squad).byUid;
        // 신단 [2026-09-29 · base_expedition_design §1-2] — **이어 가는 런**이고 그 부대 자리에 **이 칸의** 신단이 서 있으면 이어받는다(막 이긴 칸 뒤에 선 것 —
        //   진 칸 뒤엔 자리가 비어 있다 · 2026-09-30) · 새로 보낸 런 · 다른 칸으로 가는 런은 신단 없음 · rng 0
        const had = runAt(state, no)?.shrine;
        const shrine = from && had?.stageId === stageId && shrineById[had.id] ? had.id : null;
        const fixed = { byUid, shrine };
        // 단 = 몬스터가 선택 부위를 입을 확률을 고른다(레벨은 위 `level` 이 이미 든다 · 2026-10-12 · R245)
        // 도감 사다리 = 지금 상태를 읽는 함수 — 스폰마다 불러 라운드 사이에 오른 단계가 다음 라운드부터 먹는다 (2026-10-18 · R286 · INTERFACE §2-6 「도감 사다리」)
        // 파티 카드 규칙만 넘긴다. 적 카드는 전투가 장소와 라운드 종류로 고른다.
        const opening = stageSeeds.sequence === 1 && stageId === deps.stageOrder[0] && dif === BASE_DIFF;
        const battle = BT.createRun(partyUnits(view, going, no, tactics, fixed), stageId, rng, level, fillSlots(state, squad), limitsOf(state).potionSlots, null, dif,
            // 첫 원정 — 행동 순서(`openingBasic` · ADR-1453) + 1라운드 고정 편성 · 첫 피격 즉사(`openingSpawn` · R623 · INTERFACE §2-6)
            id => codexLadder(state, id), squad.potionHp ?? null, opening ? { openingBasic: true, openingSpawn: true } : null, stageSeeds.rounds.map(r => r.seed), null, rulesArg(rules));
        // 엔진 입력까지 검사한 뒤 한 번만 예약한다. 재출발은 자기 판을 먼저 반환한다.
        cutRun(state, 'retreat', no);
        // **그 편성이 탐험 판에 나가 있으면 걷는다** [2026-11-15 사용자 · R500 · 개정 2026-11-26 · R590 D16] — 일찍 부르기와 같다(모은 것 · 표 반환 없음 · 이어 돌기 멈춤 ·
        //   확인 창은 화면 몫) · 탐험 굴림은 제 시드라 전투 rng 를 안 민다 · 이어 가는 런은 탐험에 나간 편성일 수 없다
        const away = from ? null : exploreOfPreset(state, no);
        if (away) exEnd(state, no, 'recalled', now, false);
        reserveStageSeeds(state, stageSeeds);
        state.counters.battle = stageSeeds.sequence;

        const report = {
            at: now, stageId, level, preset: no, won: false, reason: null, durationSec: 0,   // reason null = 진행 중 · preset = 어느 부대의 런인가 (v38 · 다부대)
            difficulty: dif,                                                                  // 이 런의 난이도 단 — 옛 리포트엔 없다(= 첫 단 · 2026-10-10 R236)
            stageSeeds: clone(stageSeeds),                                                     // 최초 발급값 — 정산·철수로 지우지 않는 재현 자료(v44).
            shrine,                                                                           // 이 런이 입은 신단 id · 없으면 null (2026-09-29)
            gold: 0, xp: Object.fromEntries(going.map(uid => [uid, 0])), levelUps: [],
            downed: [], party: going.slice(), drops: [], books: [], discarded: 0,   // books = 처치 책 `{id}` · 첫 책 보상 `{id, uid}` (R504 — ~~blueprints~~) · ~~materials 처치 재료~~ — 2026-10-29 R373 삭제(옛 리포트엔 남아 있을 수 있다 · 화면은 `?? {}`)
            rounds: [], roundsCleared: 0,
            // 빗나감 · 기여는 **0 에서 자리를 잡는다** — 첫 라운드 전에 끊겨도 리포트가 빈 칸 없이 선다 (SCREEN_DESIGN §4-3)
            strikes: { party: { n: 0, miss: 0 }, enemy: { n: 0, miss: 0 } },
            contrib: going.map(uid => ({ uid, dealt: 0, taken: 0, kills: 0 })),
        };
        // 목록의 맨 앞에 넣고 **그 부대의** 상한만큼만 남긴다 — 그 부대의 오래된 런부터 밀려난다 (v21 · 부대마다 2026-10-14 · ADR-0622).
        //   다른 부대의 런은 안 밀어낸다 — 짧은 런을 도는 부대가 긴 런을 도는 부대의 기록을 지우지 않게 · `preset` 이 없는 옛 리포트는 1부대
        state.reports.unshift(report);
        presetAt(state, no).lastGo = { kind: 'run', stageId, difficulty: dif };   // 대기 중인 부대 칸이 돌아올 곳 (R418)
        let mine = 0;
        for (let i = 0; i < state.reports.length; i++) {
            if ((state.reports[i].preset ?? 1) !== no) continue;
            if (++mine > B.report_keep) state.reports.splice(i--, 1);
        }
        // 부대의 자리에만 쓴다 — 다른 부대의 칸은 그대로다. 반복(장소 안 순환) 플래그는 **그 부대가 같은 장소를 돌던 중**이었을 때만 이어받는다
        //   (v38 · 다부대 · v39 — ~~같은 스테이지~~ → 같은 장소: 순환이 칸을 옮겨도 안 꺼진다) · **출발하면 이어 가는 중이다**(`auto` — 철수 · 끊기가 끈다 · v39)
        const prev = runAt(state, no);
        state.runs[no - 1] = {
            stageId, preset: no, repeat: samePlace(prev?.stageId, stageId) ? prev.repeat === true : false, auto: true,
            difficulty: dif,   // 그 부대가 도는 단 — 다음 칸(`nextRepeat`)을 이 단의 기록으로 고른다 (2026-10-10 · R236)
            stageSeeds: clone(stageSeeds),   // 미완료 소유권 — 이긴 라운드는 null, 반환한 판도 null(v44).
            lastAt: now, durationSec: 0, active: true,   // ~~fallen~~ — 이 런에서 쓰러져 있는 영웅(R130) · 2026-10-21 걷었다(R300 — 읽던 잠금이 사라졌다)
            shrine: shrine ? { id: shrine, stageId } : null,   // 이 런이 입는 신단 — 칸이 끝나면 `settleRound` 가 다음 칸의 것으로 바꾸거나 지운다 (2026-09-29 · 09-30)
        };
        // 첫 라운드를 **연다** — 스폰 · 등장 지연 굴림은 여기서 돈다. 틱은 재생 시각을 따라 `stepRun` 이 민다 [2026-09-21 · R130] —
        //   ~~첫 라운드까지 계산한다~~: 미래를 미리 계산해 두면 원정 중 교체가 그 순간 먹을 자리가 없다(base_expedition_design §1-5)
        battle.advance(0);
        // `seq` = 이 런의 전투 번호 — 신단 뽑기 스트림의 두 번째 인자(다른 부대가 그새 나가도 같은 신단 · INTERFACE §5-1)
        return { ok: true, report, run: { stageId, preset: no, difficulty: dif, stageSeeds, report, result: battle.result, done: false, battle, rng, party: going, tactics, tacticRules: rules, fixed, squad, seq: stageSeeds.sequence, openingLesson: opening } };
    }

    /** 편성 `no` 자리에 굳힌 편성을 끼운 **읽기 전용 얕은 사본** — 이어 가는 런의 전술 칸 · 진형을 처음 나간 편성으로 센다(`wearing` 의 사본과 같은 수법 · 원본 불변) */
    const withSquad = (state, no, squad) => ({ ...state, presets: state.presets.map((p, i) => (i === no - 1 ? squad : p)) });

    /**
     * 이어 가기의 앞 런인가 [2026-09-29] — `from` 이 **그 부대의 마지막 런**(`lastAt`)이고 끝났고 부대가 이어 가는 중(`auto`)이다.
     * 철수 · 끊김 뒤이거나 그 뒤에 새 런이 섰으면 아니다 · rng 0
     */
    const continuable = (state, from, no) => {
        const slot = runAt(state, no);
        return !!from?.squad && from.preset === no && runOver(from) && ownsRun(state, from)
            && slot.auto === true && !slot.active && slot.lastAt === from.report.at;
    };

    /** 그 원정이 지금 입을 파티 — 나간 인원 · 나간 편성 · 출발 때 켜진 전술로 (R92 · R122 · R130) */
    const runUnits = (state, run) => partyUnits(state, run.party, run.preset, run.tactics, run.fixed);
    /**
     * 그 런의 전투 능력치 한 명 [2026-10-21 · ADR-0708 · INTERFACE §2 game] — 전투가 그 런의 유닛을 만들고 갈아입히는 것과 같은 값(`runUnits` — **신단** 포함).
     *   관전의 영웅 세부 옵션 바탕 · 스킬 설명창 쿨감이 읽는다. 런이 없거나 그 런에 없는 영웅이면 `heroCombat` 그대로 · 아무것도 안 바꾼다 · rng 0
     */
    const runCombat = (state, run, h) => (run?.party?.includes(h.uid) ? runUnits(state, run).find(p => p.uid === h.uid)?.combat : null) ?? heroCombat(state, h);
    /**
     * 투자(탐욕 T4 ② · 2026-12-02 · R634 · PLAN_sin_t4 §8 D2) — 몬스터 전투(원정 · 탐험)에서 파티 전원이 더 받는 경험치 몫 = 그 경험치를 받는 영웅(`uids` — 그 순간 산 영웅) 중
     *   칸을 든 영웅마다 `advance_fx.greed_invest`(hero.computeCombat — (제 몫 골드 획득 + 매직 찬스) × 값 · 탐욕 T3 합 상한)의 합 · 여럿이면 더한다 · 없으면 0 · rng 0
     */
    const investPct = (state, run, uids) => uids.reduce((s, uid) => {
        const h = heroById(state, uid);
        return s + (h ? runCombat(state, run, h).advance_fx?.greed_invest ?? 0 : 0);
    }, 0);

    /**
     * 도는 원정의 옵션 줄 [신설 2026-09-21 · R130 · 개정 2026-11-25 · R586 — 작전 카드] — 출발 때 굳힌 줄마다 **지금 그 원정 인원 · 장비로** 잰 것.
     *   조건이 없어 `active` 는 언제나 참이다(옛 모양 호환). 도는 원정이 없으면 `[]` · rng 0
     * @returns `[{option, base, leadPart, gearPart, value, bonus, active}]`
     */
    function runTactics(state, run) {
        return runOver(run) ? [] : snapMeasure(state, run.tactics ?? [], run.party);
    }

    /** 「이 아이템을 끼면」 도는 원정의 전술 [신설 2026-09-21 · R130] — `heroCombatIf` 와 같은 사본으로 센다(원본 불변 · 가방 툴팁의 경고 줄) */
    function runTacticsIf(state, run, heroUid, itemUid) {
        const w = runOver(run) || !run.party.includes(heroUid) ? null : wearing(state, heroById(state, heroUid), itemUid);
        return runTactics(w ? w.state : state, run);
    }

    /**
     * 그 런의 버프 [신설 2026-09-30 · SCREEN_DESIGN §4-2 「버프」] — 그 런의 파티 전원이 받는 것을 **출처별로** 묶는다. 아무것도 안 바꾼다 · rng 0
     *   `shrine` = 그 런이 입은 신단 id(없으면 null) · `tactics` = 출발 때 굳힌 옵션 줄을 **지금 그 원정 인원 · 장비로** 잰 적용 값의 합 `{flat, dr}`
     *   (`tactic.bonusOf` — 같은 능력치는 더하고 피해 감소는 원천별이라 따로 · R586) · `codex` = **도감 Lv4 옵션의 합** 중 0 이 아닌 것 `{stat: v}`
     *   (2026-10-18 · R286 — ~~계열 보정 중 전투가 읽는 셋~~).
     *   **끝난 런도 그 런의 것을 낸다** — 관전 머리 줄의 신단 칩과 같다(`runTactics` 는 끝난 런에 `[]`). 핸들이 없으면 신단 · 전술은 빈다
     */
    function runBuffs(state, run) {
        const on = run ? snapMeasure(state, run.tactics ?? [], run.party).map(applied) : [];
        const cx = codexOptions(state).flat;
        return {
            shrine: run?.fixed?.shrine ?? null,
            tactics: TC.bonusOf(on),
            codex: Object.fromEntries(Object.entries(cx).filter(([, v]) => v)),
        };
    }

    /**
     * 레벨 차로 깎이는 경험치 — 영웅이 몬스터보다 높은 레벨마다 `xp_level_gap_mult` 를 한 번씩 곱한다(`몫 × mult ^ 차`).
     *   **몬스터가 같거나 높으면 안 깎는다**(모자란 레벨은 적중이 이미 값을 치른다 · battle_design §9-4).
     *   깎이는 양을 돌려준다 — 차가 없으면 정확히 0 이라 종전 값과 한 글자도 안 다르다 · rng 0
     * @param byLevel 그 라운드 처치 XP 를 몬스터 레벨로 가른 것 `{lvl: xp}` (battle.js 라운드 요약의 `xpByLevel`)
     */
    function xpGapCut(byLevel, heroLevel) {
        let cut = 0;
        for (const [lvl, xp] of Object.entries(byLevel ?? {})) {
            const gap = heroLevel - Number(lvl);
            if (gap > 0) cut += xp * (1 - B.xp_level_gap_mult ** gap);
        }
        return cut;
    }

    /* ── 상자 [2026-10-23 · R328 · 개정 2026-10-24 · R333 · R349 · **2026-11-17 · R524 — 메인미션 보상에서만**(`mainMissionClaim` · 첫 클리어 상자 없음) · base_expedition_design §1-6 · INTERFACE §2-7 · §5] ──
       상자 칸 = `{uid, box: {kind, tier, n}}` — 종류(무기 · 방어구) · 등급(하급 · 중급 · 고급)과 겹친 개수만 든다. 종류 · 등급은 그 미션이 정하고
       장비는 **깔 때** 고른 영웅에 맞게 그 영웅의 레벨로 굴린다(`openBox`). 한 보관 줄에 같은 종류 · 같은 등급은 한 칸이다(겹친다).
       종류 · 방어구 부위는 어휘라 코드에 둔다 — **순서가 굴림의 인덱스**다(§5-3) · 등급 → 아래 · 위 희귀도 짝과 첫 클리어 상자의 등급은 규칙이다 */
    const BOX_OPEN_SALT = 0xB0C7;
    const BOX_KINDS = ['weapon', 'armor'];
    const BOX_ARMOR = ['helmet', 'armor', 'gloves', 'boots'];   // equip_slot.csv:part_order 순서
    const BOX_TIERS = { low: ['magic', 'rare'], mid: ['rare', 'epic'], high: ['epic', 'legendary'] };   // 등급 → [아래, 위] 희귀도 (2026-10-24 · R349)
    /** 그 상자 등급이 여는 두 희귀도 `[아래, 위]`(사본) — 모르는 등급이면 null · 화면의 상자 툴팁 (INTERFACE §2-7 · R349) · rng 0 */
    const boxRarities = tier => Object.hasOwn(BOX_TIERS, tier) ? [...BOX_TIERS[tier]] : null;
    /** 그 보관 줄에서 그 종류 · 그 등급의 상자 칸 — 없으면 null · rng 0 */
    const boxIn = (state, list, kind, tier) => list.map(u => state.items[u]).find(it => it?.box?.kind === kind && it.box.tier === tier) ?? null;
    /** 상자 하나를 보관 줄에 넣는다 — 같은 종류 · 같은 등급 칸이 있으면 `n + 1`(칸을 안 먹는다) · 없으면 끝에 새 칸 · 새 칸이 없으면 false · rng 0 */
    function putBox(state, list, kind, tier, cap) {
        const at = boxIn(state, list, kind, tier);
        if (at) { at.box.n += 1; return true; }
        if (list.length >= cap) return false;
        list.push(addItem(state, { box: { kind, tier, n: 1 } }).uid);
        return true;
    }
    /** 옮긴 상자 칸을 받는 줄의 같은 종류 · 같은 등급 칸에 합친다 — 합쳤으면 true(옮긴 칸은 걷힌다 · 칸을 안 먹는다) · 상자가 아니거나 같은 칸이 없으면 false · rng 0 */
    function mergeBox(state, uid, list) {
        const it = state.items[uid];
        const at = it?.box ? boxIn(state, list, it.box.kind, it.box.tier) : null;
        if (!at || at === it) return false;
        at.box.n += it.box.n;
        dropFrom(state, uid);
        delete state.items[uid];
        return true;
    }

    /**
     * 불러온 세이브의 상자 칸 · 우편을 맞춘다 [2026-10-24 · R333 · 버전 무변경 — INTERFACE §4] — 부대 인벤토리를 맞춘 **뒤에** 부른다.
     *   옛 우편(`item` = 봉인된 무기 · 10-23)은 무기 상자 우편으로 바꾸고 그 무기를 지운다 · 옛 봉인 무기 칸은 **무기 상자 1개**로(미리 굴린 무기는 버린다 —
     *   깔 때 그 영웅 레벨로 다시 굴린다) · 보관 줄 밖의 상자 칸은 지운다 · 한 줄에 같은 종류 · 같은 등급이 여럿이면 앞 칸 하나로 합친다 · 모양이 틀린 우편은 지운다
     *   [R349] 등급(`tier`)이 없거나 모르는 상자 칸 · 우편은 하급(`low`) — 그때까지 모든 상자가 하급과 같은 희귀도(매직 · 레어)였다
     */
    function fitBoxes(s) {
        s.counters.box = Number.isInteger(s.counters.box) && s.counters.box >= 0 ? s.counters.box : 0;
        s.mail = (Array.isArray(s.mail) ? s.mail : []).map(m => {
            if (!m || typeof m !== 'object' || !('item' in m)) return m;
            const { item, ...rest } = m;
            const old = s.items[item];
            delete s.items[item];
            return old?.box ? { ...rest, kind: 'weapon', tier: 'low' } : null;
        }).filter(m => m && Number.isInteger(m.id) && Number.isInteger(m.no) && BOX_KINDS.includes(m.kind))
            .map(m => Object.hasOwn(BOX_TIERS, m.tier) ? m : { ...m, tier: 'low' });
        const held = new Set([...s.bags.flat(), ...s.stash]);
        for (const [uid, it] of Object.entries(s.items)) {
            if (!it?.box) continue;
            if (!held.has(uid)) { delete s.items[uid]; continue; }
            const ok = BOX_KINDS.includes(it.box.kind) && Number.isInteger(it.box.n) && it.box.n >= 1;
            if (!ok) s.items[uid] = { uid, box: { kind: 'weapon', tier: 'low', n: 1 } };
            else if (!Object.hasOwn(BOX_TIERS, it.box.tier)) it.box = { kind: it.box.kind, tier: 'low', n: it.box.n };
        }
        for (const list of [...s.bags, s.stash]) {
            const first = {};
            for (const u of list.slice()) {
                const it = s.items[u];
                if (!it?.box) continue;
                const key = `${it.box.kind}/${it.box.tier}`;
                if (!first[key]) { first[key] = it; continue; }
                first[key].box.n += it.box.n;
                list.splice(list.indexOf(u), 1);
                delete s.items[u];
            }
        }
    }

    /**
     * 끝난 라운드 하나를 정산한다 — `advanceRun` · `stepRun` 이 같이 쓴다.
     *   ① **이긴 라운드만**: 골드 → 도감(처치 수) → 드롭(인벤토리 · 넘치면 그 순간 버린다) →
     *      **경험치 = 그 라운드 처치 XP 합 × xp_rate 를 그 순간 살아 있는 영웅마다**(쓰러진 영웅은 그 라운드 몫이 없다 · 제 레벨보다 낮은 몬스터의 몫은 레벨 차로 깎인다 — `xpGapCut`) → 마지막 라운드면 클리어.
     *      진 라운드(전멸 · 시간 초과)는 보상 없이 런을 닫는다
     *   ② 런이 안 끝났으면 **경계 갈아입기** — 그 순간의 장비 · 레벨로(레벨업이 여기서 먹는다 · **레벨이 오른 영웅은 체력이 가득 찬다** — R182). 다음 라운드는 다음 걸음이 연다 (R130)
     * @returns 런이 끝났나
     */
    function settleRound(state, run, s) {
        const R = run.report, res = run.result;
        // 마신 물약을 재고에서 뺀다 — 이겼든 졌든 그 라운드에 마신 것이다 (R124 · battle_design §7-1). 버린 라운드(철수 · 끊김)는 여기 안 온다
        for (const [id, k] of Object.entries(s.potions ?? {})) spendPotion(state, id, k);
        // ~~함께 잡은 몬스터 수 `killsTogether`~~ — 2026-11-25 걷었다(R586 — 전술 5랭크 조건이 사라졌다)
        const leveled = [];   // 이 라운드에 레벨이 오른 영웅 uid — 경계 갈아입기가 체력을 가득 채운다(②) [2026-09-29 · R182 · hero_design §5]
        if (s.cleared) {
            consumeStageRound(runAt(state, run.preset), s.n);
            state.resources.gold += s.gold;
            R.gold += s.gold;
            // ~~처치가 뱉는 가루~~ 는 2026-09-09 삭제 — 가루의 공급원은 **분해** 하나다(`salvage` · item_design §5-3)
            // 도감 레벨의 출처 — 이긴 라운드의 처치 × 그 런 단의 도감 경험치 × 처치 순간 등급의 배율 (monster_design §8 · 2026-10-10 처치 수 → 도감 경험치 · R239 · 등급 배율 2026-11-18 R539)
            //   등급별 처치(`killGrades`)가 없는 결과는 처치 수 × 단 몫(배율 1) · 도서관(도감 — r1)을 짓기 전엔 안 쌓인다(2026-11-27 · R603)
            const cxDiff = run.difficulty ?? BASE_DIFF, cxMult = archiveMult(state);   // 기록관 칸 — 앉아 있으면 도감 경험치 × (1 + 값) (2026-12-02 · R626 D10)
            if (!hasFeature(state, 'codex')) { /* 도감 전 */ }
            else if (s.killGrades) {
                for (const [id, byGrade] of Object.entries(s.killGrades))
                    for (const [g, n] of Object.entries(byGrade)) state.codexExp[id] = (state.codexExp[id] ?? 0) + codexGain(cxMult, n * codexKillExp(cxDiff, g));
            } else for (const [id, n] of Object.entries(s.kills)) state.codexExp[id] = (state.codexExp[id] ?? 0) + codexGain(cxMult, n * codexExpOf(cxDiff));
            const gained = [];   // 들어온 드롭 — 의뢰 「수집」이 센다(알아서 분해로 녹은 것은 든다 · 넘쳐 분해된 것은 안 든다 — 칸에 못 들어왔다 · R153 · 2026-10-14)
            // 드롭은 **나간 부대의 인벤토리**로 — 차면 그 부대의 몫만 분해된다 (v40 · ADR-0521 · 2026-10-14 ADR-0625)
            const bag = bagOf(state, run.preset) ?? state.bags[0];
            const autoOn = hasFeature(state, 'auto_salvage');   // 알아서 분해는 창고 r3 가 연다 — 그 전엔 규칙이 있어도 안 돈다 · 넘침 분해는 그대로 (2026-11-24 · R571)
            for (const it of s.drops) {
                // 알아서 분해 [2026-09-21 · R125 · item_design §6-5] — **가방 참 검사보다 먼저** 선을 본다: 걸린 것은 칸을 안 먹고 버린 수에도 안 든다.
                //   「그 런이 준 것」이라 uid 를 받아 리포트 `drops` 에 남긴 뒤 곧바로 지운다 — 화면은 흐린 빈 칸으로 그린다(SCREEN_DESIGN §4-3) · rng 0
                //   **인벤토리가 차 있어도 같은 길이다** [2026-10-14 사용자 지시 「넘쳐서 못획득한 장비는 분해한 아이템을 얻도록」 · GAME_DESIGN §9 · item_design §6-5] —
                //   넘친 드롭은 버리지 않고 가루로 받는다. 그 수는 `discarded`(이름은 그대로 — 넘쳐 분해한 수 · 알아서 분해에 걸린 것은 안 센다) · rng 0
                //   **판정은 나간 부대의 규칙**(부대마다 격자 · 2026-10-22 R316) · 녹은 것은 지우기 전에 그 부대의 최근 분해 기록에 사본을 남긴다(넘침도 같다)
                const auto = autoOn && !salvageKeeps(state, run.preset, it);
                if (auto || bag.length >= capOf(state, 'bag')) {
                    const gone = addItem(state, it);
                    R.drops.push(gone.uid);
                    if (auto) gained.push(gone); else R.discarded++;
                    if (auto) commissionNote(state, 'salvage', gone);   // 의뢰 「분해」 — 알아서 분해만 · 넘쳐 녹은 것은 안 센다 (R457)
                    gainSalvage(state, salvageYield(state, gone));   // 가루 + 부위 재료 (R373 · 레벨 구간 · 분해 지점 R575 · R576)
                    logSalvaged(state, run.preset, gone);
                    delete state.items[gone.uid];
                    continue;
                }
                const added = addItem(state, it);
                bag.push(added.uid);
                R.drops.push(added.uid);
                gained.push(added);
            }
            // 스킬북 [2026-09-29 · R179 · **2026-11-15 · R504 — ~~스킬 도안~~ → 책**] — 재고에 쌓는다(가진 책이어도 +1) · 가방 칸을 안 먹는다 · rng 0
            for (const id of s.books ?? []) { addBook(state, id); (R.books ??= []).push({ id }); }
            // 작전 카드 드랍 [2026-11-25 · R586 · tactic_card_design §3-2 · INTERFACE §5-2] — 그 라운드에 쓰러뜨린 정예 · 스테이지보스마다 제 스트림 하나 —
            //   **전리품 rng 흐름과 따로다**(골든 무변동) · 가방에 든다(칸 상한 없음) · 리포트 `tacticCards`
            for (const got of rollTacticDrops(state, s.killGrades)) (R.tacticCards ??= []).push(got);
            // 탐험 표 드롭 [2026-11-26 · R590 · D3 · D4 · INTERFACE §5-2] — 정예 · 스테이지보스 처치마다 제 스트림(`counters.exploreTicket`) · 열린 지점이 없으면 안 준다 ·
            //   전리품 · 작전 카드 줄과 따로다(골든 무변동) · 원정 런만 여기를 지난다(탐험 판의 전투는 `exSettleRound`) · 리포트 `tickets`
            for (const got of rollTicketDrops(state, run.stageId, run.difficulty ?? BASE_DIFF, s.killGrades)) (R.tickets ??= []).push(got);
            // ~~처치 재료~~ — 2026-10-29 R373 삭제(item_design §1 「처치는 재료를 뱉지 않는다」) · 원정의 재료는 떨어진 장비를 분해해서 나온다(`salvageYield`)
            commissionCount(state, run.stageId, s.killGrades ?? {}, gained);
            // 경험치 — **그 순간 살아 있는 영웅만** 같은 양을 받는다 (사용자 확정 2026-09-14). 레벨업은 다음 라운드부터 전투에 먹는다(②)
            //   **경험치 획득 +%**(방어구 공통옵션)는 **낀 영웅 본인 몫**만 늘린다 [2026-09-18 사용자 확정 · item_design §1 「갑옷 옵션」] —
            //   그 순간 입은 장비로 잰다(`heroCombat` 의 옵션 묶음). 0 이면 종전과 같은 값 · rng 0
            const xpBase = s.xp * B.xp_rate;
            const invest = investPct(state, run, s.alive);   // 투자(탐욕 T4 ②) — 파티 전원 같은 몫 · 같은 괄호 (R634 · 0 이면 종전 값)
            for (const uid of s.alive) {
                const h = heroById(state, uid);
                if (!h) continue;
                // 폭식의 신단 — 그 런이 입은 신단의 경험치 몫을 같은 괄호에 더한다 (2026-09-29 · base_expedition_design §1-2)
                //   경험치 획득 +% 는 **그 런의 전투 능력치**로 잰다(`runCombat` — 출발 때 켜진 전술의 탐욕 「경험치 획득」이 여기 든다 · 2026-11-11 · R441) ·
                //   신단의 경험치는 전술 채널에 안 섞이므로(`withShrine`) 아래에서 한 번만 더한다
                //   교관 칸 — 앉아 있으면 그 몫을 같은 괄호에 더한다(2026-12-02 · R626 D10 · 0 이면 종전과 같은 값)
                const gain = (runCombat(state, run, h).option_fx?.xpGain ?? 0) + shrineFx(run.fixed?.shrine, 'xp_gain_pct') + mentorPct(state) + invest;
                // 레벨 차 감쇠 [2026-09-30 사용자 「레벨차이가 나면 얻는 경험치가 줄도록」 · hero_design §5] — **영웅마다 따로** · 정산 순간의 레벨로 잰다
                const base = xpBase - xpGapCut(s.xpByLevel, h.level) * B.xp_rate;
                const xp = Math.round(gain ? base * (1 + gain) : base);
                const lu = H.grantXp(h, xp, run.rng);
                R.xp[uid] = (R.xp[uid] ?? 0) + xp;
                if (lu) {
                    const id = grantLevelBook(state, h, lu.from);
                    if (id) (R.books ??= []).push({ id, uid });
                    mergeLevelUp(R.levelUps, lu);
                    leveled.push(uid);
                }
            }
        }
        // 사실의 기록 — 소요 · 라운드 · 빗나감 · 기여 · 전투불능은 **정산한 라운드 끝**까지 (진 라운드도 끝까지 싸운 것이라 들어간다)
        R.durationSec = s.t;
        R.rounds = clone(res.rounds);
        R.roundsCleared = res.roundsCleared;
        R.strikes = clone(res.strikes);
        R.contrib = clone(s.contrib);
        R.downed = res.downed.slice();
        const slot = runAt(state, run.preset);   // **그 부대의 칸** — 다른 부대는 제 걸음으로 따로 정산한다 (v38 · 다부대)
        if (slot) slot.durationSec = s.t;

        if (s.ended) {
            releaseStageSeeds(state, slot);
            R.won = res.won;
            R.reason = res.reason;
            if (res.fall) R.fall = clone(res.fall);   // 진 런 · 시간 초과의 사실 — 리포트 「왜 졌나」 (SCREEN_DESIGN §4-3 · ADR-0623)
            // 첫 클리어 상자는 없다 — 상자는 메인미션 보상에서만 (2026-11-17 · R524 · INTERFACE §2-7)
            const diff = run.difficulty ?? BASE_DIFF;
            // 깬 기록은 **그 런의 단**에 — 첫 단 = `progress.cleared` · 나머지 = `progress.clearedIn[단]` (2026-10-10 · R236)
            if (res.won) markCleared(state, diff, run.stageId);
            run.done = true;
            if (slot) slot.active = false;
            // 신단 [2026-09-29 · base_expedition_design §1-2] — 그 칸이 끝나면 **이기든 지든** 입던 신단은 사라진다 [2026-09-30 사용자 지시 — ~~진 칸은 그대로 둔다~~] ·
            //   **이긴 칸**만 다음 칸이 같은 장소의 다음 칸이면 새로 하나 선다. rng = 신단 스트림(전투 수열과 안 섞인다 · INTERFACE §5-1) · 진 칸은 굴리지 않는다
            if (slot) {
                const to = res.won && shrineList.length ? shrineTarget(run.stageId) : null;
                const r = to ? makeRng(seedOf(state, 0x5B1E, run.seq ?? state.counters.battle)) : null;
                slot.shrine = to ? { id: shrineList[Math.floor(r() * shrineList.length)].id, stageId: to } : null;
            }
            return true;
        }
        run.battle.refit(runUnits(state, run), leveled);
        // 물약 칸 다시 채우기 [2026-10-22 · R315 · battle_design §7-1] — 굳힌 편성(`run.squad`)의 칸 구성을 **방금 뺀 재고**에서 앞 칸부터 채워 넘긴다(출발과 같은 함수) ·
        //   다음 라운드를 열 때 칸이 그것이 된다 · 재고가 모자란 칸은 빈 채로 시작한다 · rng 0
        if (run.squad) run.battle.restock(fillSlots(state, run.squad));
        return false;
    }

    /**
     * 라운드 하나를 끝까지 [개정 2026-09-21 · R130] — 첫머리 갈아입기(`stepRun` 과 같다) 뒤 **지금 라운드를 끝까지 계산해** 정산한다
     * (`settleRound`). `stepRun(state, run, Infinity)` 의 한 라운드판이다 — 검증 · `resolveBattle` 이 쓴다. **게임 화면은 `stepRun`** 을 쓴다.
     * ~~진행 시각이 `run.segEnd` 에 닿았을 때 부른다~~ — 라운드를 미리 계산하지 않아 끝 시각이 없다
     */
    function advanceRun(state, run, now) {
        if (!liveRun(state, run)) return { ok: false, err: 'done' };
        run.battle.refit(runUnits(state, run));
        const s = run.battle.advance(Infinity);
        noteSeen(state, run.result);   // 도감의 본 몬스터 — 이 걸음에 선 적 (R633)
        const done = settleRound(state, run, s);
        return { ok: true, round: s, done };
    }

    /**
     * 걸음 [신설 2026-09-21 · R130 · base_expedition_design §1-5 — 원정 중 교체는 그 순간부터] — 재생 시각(또는 앱 시계) `until` 까지 원정을 민다.
     *   ① **첫머리 갈아입기** — 그 순간의 파티를 넘긴다(바뀐 영웅만 · 쓰러진 영웅은 안 입는다 · 보스 라운드 도중도 포함).
     *      그래서 원정 중 장비 · 스킬 트리 교체는 **다음 걸음의 첫머리 = 바꾼 시각**에 먹는다
     *   ② `advance(until)` — 끝난 라운드가 나오면 정산하고(`settleRound` — 경계 갈아입기 포함) 이어 민다(한 걸음에 여러 라운드 — 숨긴 탭)
     *   ~~③ 이 런에서 쓰러져 있는 영웅(`runs[preset-1].fallen`)을 적는다~~ — 2026-10-21 걷었다(R300)
     * **교체가 없으면 어디서 끊어 걸어도 `resolveBattle` 과 같은 결과다**(틱 수열이 같다 · INTERFACE §8 항목 18)
     * @returns `{ok, rounds, done}` — 정산한 라운드 수 · 런이 끝났나
     */
    function stepRun(state, run, until) {
        if (run?.kind === 'explore') return exStepFight(state, run, until);   // 탐험 판의 전투 핸들(`exploreFight`) — 같은 걸음 · 보상은 판에 쌓는다 (R590)
        if (!liveRun(state, run)) return { ok: false, err: 'done' };
        run.battle.refit(runUnits(state, run));
        let rounds = 0, done = false;
        for (let s = run.battle.advance(until); s; s = run.battle.advance(until)) {
            rounds++;
            done = settleRound(state, run, s);
            if (done) break;
        }
        noteSeen(state, run.result);   // 도감의 본 몬스터 — 이 걸음에 연 라운드까지(안 끝난 라운드도 · R633)
        return { ok: true, rounds, done };
    }

    /** 그 부대의 원정을 끊는다 — 진행 중이던 라운드는 **없던 것**이다(보상 없음 · 리포트는 마지막으로 정산한 라운드 끝 그대로). 반복 · 이어 가기도 끈다. 끊었으면 true */
    function cutRun(state, reason, no) {
        const run = runAt(state, no);
        if (!run?.active) return false;
        const R = liveReport(state, no);
        releaseStageSeeds(state, run);
        delete run.legacyStageSeeds;
        run.active = false;
        run.repeat = false;
        run.auto = false;             // 끊긴 부대는 다음 런이 안 나간다 (v39)
        run.shrine = null;            // 신단은 이어 가는 런만 이어받는다 — 끊긴 부대는 잃는다 (2026-09-29)
        if (R) R.reason = reason;
        return true;
    }

    /**
     * 철수 — 관전의 옛 「건너뛰기」 자리다 (R89). 진행 중이던 라운드는 버리고 원정을 끝낸다 · 이긴 라운드의 보상은 이미 들어가 있다.
     * **런이 이미 끝나 다음 런을 기다리는 부대면 이어 가기만 끈다** [2026-09-29 · v39 — 원정이 멈추지 않으므로 철수가 멈추는 길이다 · PLAN_stage_segments D7] —
     *   그 핸들이 그 부대의 마지막 런일 때만(`lastAt`) · 리포트는 그대로다
     */
    function retreatRun(state, run, now) {
        // 탐험 판의 전투 핸들 — 철수 = 일찍 부르기(모은 것 · 표 없이 판째 · D16) · 같은 응답 모양 (R590)
        if (run?.kind === 'explore') {
            const x = exRunAt(state, run.preset);
            if (!x || x.no !== run.explore.runNo) return { ok: false, err: 'done' };
            run.done = true;
            run.committed = true;
            return { ok: true, report: run.report, result: exploreRecall(state, run.preset, now).result };
        }
        if (runOver(run)) {
            const slot = runAt(state, run?.preset);
            if (!run || !slot?.auto || slot.active || !ownsRun(state, run) || slot.lastAt !== run.report.at) return { ok: false, err: 'done' };
            slot.auto = false;
            slot.repeat = false;
            slot.shrine = null;   // 칸 사이 철수 — 다음 런이 없으니 신단도 없다 (2026-09-29)
            return { ok: true, report: run.report };
        }
        if (!liveRun(state, run)) return { ok: false, err: 'done' };
        run.done = true;
        cutRun(state, 'retreat', run.preset);   // 핸들이 어느 부대인지 안다 — 다른 부대는 안 건드린다 (v38 · 다부대)
        return { ok: true, report: run.report };
    }

    /**
     * 개발 · 검증용 **즉시 계산** — 출발한 뒤 라운드를 끝까지 같은 `now` 로 넘긴다(장비를 안 바꾸므로 라운드 사이에 들어가는 것은 레벨업뿐이다).
     * 골든 · 단정 · 캘리브레이션 · `?dev=battle` 이 쓴다. **게임 화면은 안 쓴다** — 화면은 `departRun` → `stepRun` 을 시간에 맞춰 부른다(R130).
     * **한 판으로 끝나는 원정이다** [2026-09-29] — 끝나면 이어 가기를 끈다(`auto` false). 안 끄면 다음 칸을 낼 핸들이 없는데 그 인원이 칸 사이에 붙잡혀 있다(`runParty`)
     */
    function resolveBattle(state, stageId, now, no = state.preset, diff = curDiff(state)) {
        const d = departRun(state, stageId, now, no, null, diff);
        if (!d.ok) return d;
        while (!advanceRun(state, d.run, now).done);
        noteRunEnd(state, d.run, now);   // 즉시 계산의 끝난 순간 = 부른 `now` — 챕터보스를 이겼으면 재등장 대기가 선다 (2026-10-10 · R240)
        const slot = runAt(state, d.run.preset);
        if (slot && !slot.active) slot.auto = false;
        return { ok: true, result: d.run.result, report: d.report };
    }

    /**
     * 재접속 · 멈춤 — **원정은 게임이 켜져 있는 동안만 돈다** (base_expedition_design §1 · 2026-08-25).
     * **도는 부대를 전부 끊는다** [개정 2026-09-14 · R89 · 사용자 확정 · **다부대 2026-09-23**] — 진행 중이던 라운드는 버리고(리포트 `closed`) 반복을 끈다.
     *   ~~꺼져 있던 사이 돌던 런은 마무리된 것으로 본다~~ 는 폐기 — 남은 라운드를 마무리해 주면 껐다 켜기로 원정을 무한히 빨리 돌릴 수 있다.
     * 끊었거나 **이어 가던**(`auto` — 다음 런을 기다리던) 부대가 하나라도 있으면 재접속 알림을 남긴다(`notice.runs` = 부대마다 한 줄 · 편성 번호 순).
     *   ~~반복이 켜져 있던 부대~~ → 이어 가던 부대 (v39 — 반복을 안 켜도 원정이 이어진다 · PLAN_stage_segments D7)
     * 오프라인에 도는 것은 파견뿐이다 — 미구현
     */
    function closeRun(state, now) {
        const hit = [];
        for (let i = 0; i < (state.runs?.length ?? 0); i++) {
            const run = state.runs[i];
            if (!run) continue;
            const going = run.auto === true;
            const cut = cutRun(state, 'closed', i + 1);
            if (!cut && !going) continue;
            run.repeat = false;
            run.auto = false;
            run.shrine = null;
            hit.push({ stageId: run.stageId, at: run.lastAt });
        }
        if (hit.length === 0) return null;
        // `stageId` · `at` 은 **첫 줄 그대로** — 한 부대만 돌던 화면이 안 깨지게 남긴다 (v38)
        state.notice = { kind: 'runClosed', runs: hit, stageId: hit[0].stageId, at: hit[0].at, seenAt: now };
        return state.notice;
    }
    function dismissNotice(state) { state.notice = null; }

    /**
     * 원정의 다음 출발 [신설 2026-09-22 · 부채 #57 · INTERFACE §2-7 · base_expedition_design §1 · ADR-0300 · **개정 2026-09-29 — 원정은 멈추지 않는다**] —
     * **아무것도 안 바꾼다** · rng 0. **부대마다 따로 묻는다** [2026-09-23 · 다부대] — `no` 가 없으면 그 부대는 없는 것이다.
     * 끝난 원정이 **이어 가는 중**(`auto` — 철수 · 끊기가 아니다)이면 같은 편성으로 **끝난 순간 + [balance.csv:repeat_restart_sec]** 에 나간다 —
     *   **이긴 런 → 다음 칸**(`nextStageOf` — 반복 켬 = 장소 안 순환 · 끔 = 전진 · 갈 곳이 없으면 같은 칸) · **진 런(전멸 · 시간 초과) → 같은 칸 · 챕터보스 칸이면 바로 앞 칸**(`lostStageOf` · 2026-11-02)
     *   (PLAN_stage_segments D7 · D8 — ~~반복이 켜져 있고 이긴 런일 때만 같은 스테이지로~~).
     * 관전 결과 띠의 세기와 앱 시계가 둘 다 이 답대로만 출발시킨다 — 보고 있든 다른 탭이든 같은 시각이다(옛 화면은 두 곳에서 따로 셌다).
     * `endedAt` = 그 런이 **실제로 끝난 순간**(ms) — 배속이 게임 시각을 밀어서 로직은 모르고 화면 층이 잰다
     */
    function nextRepeat(state, endedAt, no) {
        const run = runAt(state, no);
        if (!run || run.active || run.auto !== true) return null;
        const report = state.reports.find(r => r.preset === no && r.at === run.lastAt);
        if (!report || report.reason == null || report.reason === 'retreat' || report.reason === 'closed') return null;
        // 다음 칸은 **그 부대가 도는 단**의 기록으로 고른다 — 고른 단이 그새 바뀌어도 부대는 제 단을 돈다 (2026-10-10 · R236)
        const cur = run.difficulty ?? BASE_DIFF;
        // 바퀴를 넘는다 [2026-10-24 사용자 「노말 다 깨면 자동으로 나이트메어 액트1부터」 · R354 — ~~바퀴 끝에서 다음 단으로 안 넘어간다~~(R236)] —
        //   반복 끔으로 **난이도 해금 칸**(`DIFF_GATE`)을 이겼고 다음 단이 있으면 다음 단의 첫 칸 · 반복 켬(그 칸 파밍) · 마지막 단은 제 단 그대로
        const up = report.won && run.repeat !== true && run.stageId === DIFF_GATE ? DIFF_IDS[DIFF_IDS.indexOf(cur) + 1] : undefined;
        const climb = up != null && stageUnlocked(state, deps.stageOrder[0], up);
        const dif = climb ? up : cur;
        const stageId = climb ? deps.stageOrder[0] : report.won ? nextStageOf(state, run.stageId, run.repeat === true, cur) : lostStageOf(state, run.stageId, cur);
        // 다음 런이 이어받을 신단 — 그 칸의 것일 때만(`departRun` 과 같은 판정) · `fresh` = 막 이긴 칸 뒤에 선 것 — 진 칸 뒤엔 신단이 없어 늘 참이다 (2026-09-29 · 09-30)
        const sh = run.shrine?.stageId === stageId && shrineById[run.shrine.id] ? { id: run.shrine.id, fresh: report.won } : null;
        // 챕터보스 재등장 — 다음 칸의 보스가 죽어 있으면 돌아오는 시각까지 기다린다(재출발 초와 늦은 쪽) · 화면의 [건너뛰기]는 `respawn` 앞으로 못 당긴다 (2026-10-10 · R240)
        const respawn = bossRespawnAt(state, stageId, dif);
        return { stageId, preset: run.preset, difficulty: dif, at: Math.max(endedAt + B.repeat_restart_sec * 1000, respawn ?? -Infinity), shrine: sh, respawn };
    }

    /* ── 선술집 — 명단 · 리롤 쿨다운 (base_expedition_design §2-4 확정 2026-08-26) ── */

    /**
     * 명단 — 시드+카운터에서 매번 같은 사람들이 다시 나온다 (명단 자체는 저장하지 않는다).
     * **고용한 칸은 `null`** — 빈 채로 남고 다음 리롤에 채워진다. 그래서 저장하는 것은 「몇 번 칸을 샀나」뿐이다
     */
    function tavernCandidates(state) {
        const rng = makeRng(seedOf(state, 0x5A17, state.counters.tavern));
        // 고용한 칸 · 수색 칸에 보관한 칸(2026-10-27 — 2026-11-16 R519 보관 삭제 · 옛 세이브의 `kept` 는 다음 리롤까지)은 빈다
        const gone = [...(state.tavern?.hired ?? []), ...(state.tavern?.kept ?? [])];
        // 내 영웅과 같은 이름은 피한다 — rng 를 안 쓰고 빈 칸(`null`)은 건너뛴다 (`hero.avoidNames` · 2026-10-15 · PLAN_user_review 2-5)
        const list = H.rollCandidates(rng, limitsOf(state).tavernCandidates).map((c, i) => (gone.includes(i) ? null : c));
        return H.avoidNames(list, state.heroes.map(h => h.name));
    }
    /**
     * 선술집에서 온 영웅(명단 · 수색)의 시작 장비 스트림 [2026-09-25 사용자 지시] — **그 영웅의 번호**(`addHero` 가 올린 `counters.hero`)가 정한다.
     *   명단(`^ 0x5A17`) · 수색 결과(`^ 0x5EA7`)와 갈라 두어 나올 영웅을 안 바꾼다 · 불러오기를 다시 해도 같은 한 벌이다 (INTERFACE §5-1)
     */
    const recruitRng = state => makeRng(seedOf(state, 0x6EA2, state.counters.hero));
    /** 교체가 열리는 시각 — 처음에는 가능 · 교체할 때마다 쿨다운을 시작한다(자동 갱신 없음) */
    function tavernFreeAt(state) {
        const at = state.tavern?.rerolledAt;
        return at == null ? 0 : at + B.tavern_refresh_hours * 60 * 60 * 1000;
    }
    /** 선술집 화면 상태 한 덩어리 — 판정을 여기서 다 낸다 (masteryState 와 같은 규칙) · `open` = 고용이 열렸나(선술집 건물 · R137) */
    function tavernState(state, now) {
        const freeAt = tavernFreeAt(state);
        return { candidates: tavernCandidates(state), kept: state.tavern?.kept ?? [], freeAt, free: now >= freeAt, open: hasFeature(state, 'hire') };
    }
    /** 보유 인원과 다음 선술집 보유 칸의 구매 조건을 읽는다. */
    function rosterState(state) {
        const cap = limitsOf(state).roster;
        const cost = cap < maxRoster ? rosterPrices[rosterSlotCount(state.rosterSlots)] : null;
        const err = !hasFeature(state, 'hire') ? 'unbuilt' : cost === null ? 'max' : state.resources.gold < cost ? 'gold' : null;
        return { used: state.heroes.length, cap, max: maxRoster, cost, err };
    }
    function buyRosterSlot(state, expectedCap) {
        const { cap, cost, err } = rosterState(state);
        if (err) return { ok: false, err };
        if (cap !== expectedCap) return { ok: false, err: 'stale' };
        state.resources.gold -= cost;
        state.rosterSlots = rosterSlotCount(state.rosterSlots) + 1;
        return { ok: true, cap: cap + 1 };
    }
    /**
     * 무료 교체 — 쿨다운 중에는 거절 · 통과하면 명단을 갈고 쿨다운을 다시 시작한다(2026-10-31 사용자).
     */
    function tavernReroll(state, now) {
        if (!hasFeature(state, 'hire')) return { ok: false, err: 'unbuilt' };
        if (now < tavernFreeAt(state)) return { ok: false, err: 'cooldown' };
        state.counters.tavern += 1;
        state.tavern = { rerolledAt: now, hired: [] };
        return { ok: true, free: true };
    }
    function hire(state, index) {
        if (!hasFeature(state, 'hire')) return { ok: false, err: 'unbuilt' };   // 선술집이 연다 (R137)
        if (state.heroes.length >= limitsOf(state).roster) return { ok: false, err: 'roster' };
        if (state.resources.gold < B.tavern_hire_cost) return { ok: false, err: 'gold' };
        const c = tavernCandidates(state)[index];
        if (!c) return { ok: false, err: 'missing' };
        state.resources.gold -= B.tavern_hire_cost;
        const h = addHero(state, clone(c));
        equipStarter(state, h, recruitRng(state));   // 시작 영웅과 같은 한 벌을 입고 온다 (2026-09-25 사용자 지시)
        // 고용한 칸만 빈다 — 명단을 갈지 않는다. 고용이 무료 리롤 우회로가 되면 쿨다운이 무의미해진다 (§2-4)
        state.tavern = state.tavern ?? { rerolledAt: null, hired: [] };
        state.tavern.hired.push(index);
        commissionNote(state, 'hire', {});   // 의뢰 「영웅 고용」 — 명단 (R513)
        return { ok: true, hero: h };
    }
    /**
     * 관리자 모드 — 그 직업 영웅 한 명을 그 레벨로 로스터 끝에 넣는다 [2026-10-08 사용자 「30레벨 전사, 마법사, 기사 … 키우기 귀찮아서」 · 개발 장치 · SCREEN_DESIGN §10-3].
     *   굴림은 선술집 후보와 같다(`hero.rollHeroOf` — 등급도 굴린다 · 그 영웅이 받을 번호의 전용 스트림) · 고용과 같은 시작 장비 한 벌 ·
     *   레벨은 1 에서 그 레벨까지의 필요 XP 합을 한 번에 준다 — **레벨업을 차례로 거쳐** 마스터리 포인트가 오른 수만큼 붙는다(`grantXp` · 상한 `hero_level_cap`). 골드를 안 쓴다
     *   `cls` 가 null 이면 메인 직업 중 하나를 그 스트림의 첫 수로 고른다 · `openAll` 을 안 본다 — 로스터 자리만 본다 [2026-10-23 사용자 「1마리씩 … 랜덤하게」 · 「자리있으면 넣어 없으면 넣지마」 · R332]
     */
    function adminHero(state, cls, level) {
        if (state.heroes.length >= limitsOf(state).roster) return { ok: false, err: 'roster' };
        const rng = makeRng(seedOf(state, 0xAD31, state.counters.hero + 1));
        const rolled = H.rollHeroOf(rng, cls ?? H.mainClasses[Math.floor(rng() * H.mainClasses.length)]);
        if (!rolled) return { ok: false, err: 'class' };
        const h = addHero(state, rolled);
        equipStarter(state, h, recruitRng(state));
        let xp = 0;
        for (let l = 1; l < Math.min(level, B.hero_level_cap); l++) xp += H.xpNeeded(l);
        const lu = H.grantXp(h, xp, null);   // rng 를 안 쓴다(INTERFACE §2-4)
        if (lu) grantLevelBook(state, h, lu.from);
        return { ok: true, hero: h };
    }

    /* ── 상점 — 특수상단 방문 시계 · 상단 목록 (base_expedition_design §2-6 · SCREEN_DESIGN §8-3 · 2026-09-21 사용자 지시 · ADR-0223) ──
       특수상단 시계는 **게임을 만든 시각에서 센다** — `trade_visit_hours` 마다 상인이 오고 `trade_stay_hours` 머문다. 벽시계라 오프라인에도 흐른다.
       상단 목록은 그 시계와 **무관하다** [2026-10-16 사용자 「상인이 오는건 선술집처럼 그냥 무료리롤을 직접 누르게」] — [교체]로만 바뀌고,
       무료 교체는 선술집처럼 쿨다운(`shop_refresh_hours`)이 건다. 시드 + 목록 번호(`counters.shop`)라 목록은 저장하지 않는다 — 선술집 명단과 같은 문법 */
    const HOUR_MS = 60 * 60 * 1000;
    /** 희귀도마다 한 값 — 상단 희귀도는 **드롭 가중치 그대로**(`rollGear` 에 가중치를 안 넘긴다 · 레어도 선다) [2026-10-06 사용자 지시 「상점가중치 10으로 올려」 · base_expedition_design §2-6] */
    const SHOP_PRICE = Object.fromEntries(RARITY_LADDER.map(rarity => [rarity, B[`shop_price_${rarity}`]]));
    if (!(Number.isInteger(B.shop_sell_divisor) && B.shop_sell_divisor > 0)
        || Object.values(SHOP_PRICE).some(gold => !(Number.isFinite(gold) && gold > 0)))
        throw new Error('balance: shop_sell_divisor 는 양의 정수 · shop_price_<등급> 은 양의 유한수여야 한다');
    if (!(Number.isFinite(B.shop_price_var_pct) && B.shop_price_var_pct >= 0)
        || !(B.shop_price_var_level_share >= 0 && B.shop_price_var_level_share <= 1)
        || !(Number.isInteger(B.shop_price_step_levels) && B.shop_price_step_levels > 0))
        throw new Error('balance: shop_price_var_pct 는 0 이상 · shop_price_var_level_share 는 0 ~ 1 · shop_price_step_levels 는 양의 정수여야 한다');
    /** 장비 한 점의 기준가 — 희귀도 값 × 배율 ^ 레벨 구간(`shop_price_step_levels` 마다 한 번 · 첫 구간 = 희귀도 값 그대로) [2026-10-06 사용자 지시 「10레벨 단위로」] · 판매가는 이 값에서 낸다 */
    const shopPriceOf = item => Math.round(SHOP_PRICE[item.rarity] * B.shop_price_step_mult ** Math.floor((item.ilvl - 1) / B.shop_price_step_levels));
    /**
     * 장비 한 점의 구매가 — 기준가(`shopPriceOf`)가 바닥 · 섞은 점수(0 ~ 1)만큼 최대 `shop_price_var_pct` 위로 · 반올림 · rng 0
     * [2026-11-16 사용자 「장비별 레벨 + 옵션점수를 기준으로 약간의 변동」 · 「가격이 비싸면 유저가 혹할 수 있게」 · R514 · base_expedition_design §2-6].
     * 섞은 점수 = `shop_price_var_level_share` × 레벨 점수 + 나머지 × 옵션 점수 · 레벨 점수 = 가격 구간 안의 자리(구간 첫 레벨 0 · 끝 레벨 1 · 구간 폭 1 이면 0) ·
     * 옵션 점수 = `item.optionScore`(잴 줄이 없으면 0 — 기준가)
     */
    function shopBuyPriceOf(item) {
        const step = B.shop_price_step_levels;
        const lv = step > 1 ? ((item.ilvl - 1) % step) / (step - 1) : 0;
        const opt = I.optionScore(item) ?? 0;
        const share = B.shop_price_var_level_share;
        return Math.round(shopPriceOf(item) * (1 + B.shop_price_var_pct * (share * lv + (1 - share) * opt)));
    }

    /** 장비 판매가 — 같은 레벨·등급 기준가(`shopPriceOf` — 구매가의 레벨 · 옵션 가산 전 · R514)의 1/3(나눗수는 CSV) · 소수점 버림 · rng 0 */
    function shopSellGold(item) {
        if (!item || item.box || !PART_ORDER.includes(item.slot) || !Object.hasOwn(SHOP_PRICE, item.rarity)
            || !Number.isInteger(item.ilvl) || item.ilvl < 1) return null;
        const gold = Math.floor(shopPriceOf(item) / B.shop_sell_divisor);
        return Number.isSafeInteger(gold) && gold >= 0 ? gold : null;
    }

    /** 판매 선택 조회 — 유효분의 합계와 첫 오류를 함께 반환 · 실판매는 오류가 하나라도 있으면 전체 거절 */
    function shopSellPreview(state, uids) {
        const selected = [...new Set(Array.isArray(uids) ? uids : [])], items = [];
        let err = !hasFeature(state, 'shop') ? 'unbuilt' : selected.length ? null : 'missing';
        for (const uid of selected) {
            const item = state.items[uid];
            const gold = shopSellGold(item);
            const why = !item || !holderOf(state, uid) ? 'missing' : item.box ? 'sealed'
                : item.locked ? 'locked' : gold == null ? 'rarity' : null;
            if (why) { err = err ?? why; continue; }
            items.push({ uid, gold });
        }
        return { n: items.length, gold: items.reduce((sum, item) => sum + item.gold, 0), uids: items.map(item => item.uid), items, err };
    }

    /** 선택 장비 판매 — 인벤토리·공용 창고만 · 전부 검증한 다음 삭제·지급 · rng·세이브 필드 추가 없음 */
    function shopSell(state, uids) {
        const preview = shopSellPreview(state, uids);
        if (preview.err) return { ok: false, err: preview.err };
        for (const uid of preview.uids) {
            dropFrom(state, uid);
            delete state.items[uid];
        }
        state.resources.gold += preview.gold;
        mmNoteEvent(state, 'sell');   // 메인미션 「장비 판매」 (R583)
        return { ok: true, n: preview.n, gold: preview.gold, uids: preview.uids };
    }

    /** 방문 시계 — rng 를 안 쓰고 아무것도 안 바꾼다. 앱 시계가 틱마다 불러 방문이 바뀌는 순간을 잰다(목록 굴림과 갈라 둔 이유) */
    function shopVisit(state, now) {
        const period = B.trade_visit_hours * HOUR_MS, stay = B.trade_stay_hours * HOUR_MS;
        const t0 = state.createdAt ?? 0;
        // 시계가 게임을 만든 시각보다 뒤로 가 있으면(기기 시계를 돌렸다) 첫 회차의 첫 순간으로 본다
        const cycle = Math.floor(Math.max(0, now - t0) / period);
        const arriveAt = t0 + cycle * period;
        const leaveAt = arriveAt + stay;
        const nextAt = arriveAt + period;
        const here = now < leaveAt;
        return { cycle, here, arriveAt, leaveAt, nextAt, remainMs: (here ? leaveAt : nextAt) - now };
    }

    /** 지금 진행 중인 챕터 — 열린 스테이지 중 **가장 뒤의 것**의 챕터 · **첫 단(노말)의 기록**으로 센다 — 고른 난이도와 무관 (2026-10-10 · R236) */
    function frontierChapter(state) {
        let ch = chapterBands[0]?.band ?? 1;
        for (const id of deps.stageOrder) if (stageUnlocked(state, id, BASE_DIFF)) ch = deps.stages[id]?.chapter ?? ch;
        return ch;
    }

    /**
     * 보유 재료 — 줄(철광석 · 약초 · 목재 · 가루) × 단계(최하급 → 최상급) (SCREEN_DESIGN §6 재료 탭 · ADR-0379 · 2026-10-25 R356 · 2026-10-27 R359 · 2026-10-29 R373 — 단계 다섯 · 가루 줄).
     * 사다리의 재료가 전부 늘 선다(0 개여도). 낙인은 `resources` 라 안 든다 · rng 0
     */
    function materialsState(state) {
        const mats = state.materials ?? {};
        return { items: MAT_LADDER.map(m => ({ id: m.id, post: m.post, tier: m.tier, have: mats[m.id] ?? 0 })) };
    }

    /** 재료 사다리 — 줄 순서 × 단계 · 이름 · 합성 비용 (`MAT_LADDER` 사본 · 순수 · 2026-10-27 · R359) */
    const materialLadder = () => MAT_LADDER.map(m => ({ ...m }));

    /**
     * 교역소 — 받을 최하급 재료를 고르고 다른 재료 또는 골드로 산다. 조회는 상태·rng를 바꾸지 않는다.
     * 가격표 — 값은 받을 재료마다 하나: 재료 `shop_trade_cost_<id>`(어느 재료로 내든 같다) · 골드 `shop_trade_gold_<id>` × 받는 수.
     * `items[].cost` · `items[].gold` = 칸 아래 값 (2026-11-23 · base_expedition §2-6 · R557)
     * 싼 재료 — `now` 회차(`shopVisit.cycle`)마다 최하급 넷 중 하나를 시드로 고른다(`seed ^ 0x7DE1` · 저장 안 함 · 어느 수열도 안 민다) ·
     * 그 재료는 평소 값 × `shop_trade_deal_pct`(반올림) · 평소보다 비싸지는 때는 없다
     */
    function shopTradeState(state, id = null, now) {
        const open = hasFeature(state, 'shop_trade'), n = B.shop_trade_receive;
        const roots = MAT_LADDER.filter(m => m.tier === 1);
        const deal = roots.length ? roots[Math.floor(makeRng(seedOf(state, 0x7DE1, shopVisit(state, now).cycle))() * roots.length)].id : null;
        const price = (v, cheap) => cheap ? Math.min(v, Math.round(v * B.shop_trade_deal_pct)) : v;
        const items = roots.map(m => ({
            id: m.id, have: state.materials?.[m.id] ?? 0, deal: m.id === deal,
            cost: price(B[`shop_trade_cost_${m.id}`], m.id === deal), gold: price(B[`shop_trade_gold_${m.id}`] * n, m.id === deal),
        }));
        const pick = items.find(m => m.id === id) ?? null;
        const offers = pick === null ? [] : items.filter(m => m.id !== pick.id).map(m => ({
            pay: m.id, cost: pick.cost, have: m.have, canBuy: open && m.have >= pick.cost,
        }));
        if (pick !== null) {
            const have = state.resources.gold;
            offers.push({ pay: 'gold', cost: pick.gold, have, canBuy: open && have >= pick.gold });
        }
        return { open, items, id: pick?.id ?? null, n, offers, deal };
    }

    /** 지불 직전 현재 보유를 재확인한다. 값은 `shopTradeState` 의 가격표다. 거절은 상태 불변 · 매진·별도 저장 필드 없음. */
    function shopTradeBuy(state, id, pay, now) {
        const S = shopTradeState(state, id, now);
        if (!S.open) return { ok: false, err: 'unbuilt' };
        const offer = S.offers.find(o => o.pay === pay);
        if (!offer) return { ok: false, err: 'missing' };
        if (!offer.canBuy) return { ok: false, err: pay === 'gold' ? 'gold' : 'materials' };
        if (pay === 'gold') state.resources.gold -= offer.cost;
        else state.materials[pay] -= offer.cost;
        addMat(state, id, S.n);
        return { ok: true, id, n: S.n, pay, cost: offer.cost, have: state.materials[id] };
    }

    /**
     * 합성 화면 상태 [2026-10-27 · R359 · item_design §5-2] — **판정을 여기서 다 낸다**(`potionState` 와 같은 규칙).
     * `list` = `material_synth.csv` 행 순서 · `have` = 바로 아래 재료 · `own` = 이 재료 · `max` = 아래 재료 · 골드 둘 다 맞는 최대 개수(닫혀 있으면 0) ·
     * `err` = 하나를 누르면 나올 거절(`unbuilt` → `materials` → `gold`) 또는 null · 상태를 안 바꾼다 · rng 0
     * **`n` = 고른 개수**(화면의 개수 고르기 · 2026-11-23 · ADR-1318) — `needN` · `goldN` = n 개에 드는 아래 재료 · 골드 · `errN` = n 개를 누르면 나올 거절
     *   (`synthesize(state, id, n)` 과 같은 순서 — `unbuilt` → `missing`(n 이 양의 정수가 아님 · 그때 needN · goldN 은 null) → `materials` → `gold`) 또는 null · 안 주면 1
     */
    function synthState(state, n = 1) {
        const open = hasFeature(state, 'synth'), mats = state.materials ?? {}, gold = state.resources.gold ?? 0;
        const okN = Number.isInteger(n) && n >= 1;
        const list = MAT_SYNTH.map(r => {
            const m = MAT_SYNTH_BY_ID[r.id], have = mats[m.from] ?? 0;
            const max = open ? Math.min(Math.floor(have / m.need), m.gold > 0 ? Math.floor(gold / m.gold) : Infinity) : 0;
            const err = !open ? 'unbuilt' : have < m.need ? 'materials' : gold < m.gold ? 'gold' : null;
            const needN = okN ? m.need * n : null, goldN = okN ? m.gold * n : null;
            const errN = !open ? 'unbuilt' : !okN ? 'missing' : have < needN ? 'materials' : gold < goldN ? 'gold' : null;
            return { id: m.id, from: m.from, post: m.post, tier: m.tier, need: m.need, gold: m.gold, have, own: mats[m.id] ?? 0, max, err, n, needN, goldN, errN };
        });
        return { open, list };
    }

    /**
     * 합성 `n`회 [2026-10-27 · R359 · item_design §5-2] — 바로 아래 재료 `need × n` · 골드 `gold × n` 을 내고 그 재료를 n 올린다 · 즉시 · 실패 없음.
     * 거절 `unbuilt` → `missing`(표에 없는 재료 · `n` 이 양의 정수가 아님) → `materials` → `gold` — **다 만들거나 하나도 안 만든다** · 거절이면 아무것도 안 바뀐다 · rng 0
     */
    function synthesize(state, id, n = 1) {
        if (!hasFeature(state, 'synth')) return { ok: false, err: 'unbuilt' };
        const m = MAT_SYNTH_BY_ID[id];
        if (!m || !Number.isInteger(n) || n < 1) return { ok: false, err: 'missing' };
        const gold = m.gold * n;
        if ((state.materials?.[m.from] ?? 0) < m.need * n) return { ok: false, err: 'materials' };
        if (state.resources.gold < gold) return { ok: false, err: 'gold' };
        state.materials[m.from] -= m.need * n;
        state.resources.gold -= gold;
        state.materials[id] = (state.materials[id] ?? 0) + n;
        return { ok: true, id, n, gold, have: state.materials[id] };
    }

    /** 상단이 파는 부위 — 착용 위치 순서에서 부위만 한 번씩(반지는 위치가 둘이어도 한 종류다) */
    const shopParts = [...new Set(deps.equipSlots.map(s => s.part))];
    /** 부위마다 파는 개수 — **무기만 따로**(맨 윗줄을 혼자 채운다 · 사용자 지시 2026-09-21) · 나머지는 한 값 */
    const shopCountOf = (state, part) => (part === 'weapon' ? limitsOf(state).shopWeapon : limitsOf(state).shopPerSlot);

    /** 상단 교체가 열리는 시각 — 처음에는 가능 · 교체할 때마다 쿨다운을 시작한다(자동 갱신 없음) */
    function shopFreeAt(state) {
        const at = state.shop?.rerolledAt;
        return at == null ? 0 : at + B.shop_refresh_hours * HOUR_MS;
    }
    /** 교체도 구매도 한 적 없는 목록의 기록 — 가운데 레벨 1 · 무료 열림 [2026-10-16 사용자 「한 번도 교체 안 한 첫 목록 = Lv 1」] */
    const shopFirst = () => ({ level: 1, rerolledAt: null, sold: [], books: [] });

    /**
     * 상점 화면 상태 한 덩어리 — 특수상단 방문 시계 + 상단 목록. **판정을 여기서 다 낸다**(`tavernState` 와 같은 규칙).
     * 목록은 **부위마다 `shop_equip_per_slot` 개**(무기만 `shop_equip_weapon` 개)이고 같은 부위가 붙어 선다
     * [2026-09-21 사용자 지시 「종류별로 한 3개씩만 해서 붙여놔야지 서로」 · 「맨위에 무기 6개로 하고 다른걸 하나씩 밀어보자」].
     * rng = `deriveSeed(seed ^ 0x5409, 목록 번호)` — 부위 순서대로 칸마다 `item.rollGear` 한 점 (INTERFACE §5-1 · §5-2).
     * 아이템 레벨 = **드롭과 같은 굴림** — 가운데 = 교체 때 고른 영웅의 레벨 · 반폭 = `battle.ilvlSpreadOf` [2026-10-16 사용자 「드롭이랑 똑같이해 위에꺼가 나와도 괜찮음」].
     * 아이템은 `uid` 가 없다 — 가방에 들지 않은 물건이라 `addItem` 을 안 지난다
     */
    function shopState(state, now) {
        const visit = shopVisit(state, now);
        const list = state.counters.shop ?? 0;
        const sh = state.shop ?? shopFirst();
        const rng = makeRng(seedOf(state, 0x5409, list));
        const spread = BT.ilvlSpreadOf(sh.level);
        // 잠긴 칸 — 맨 윗줄(무기 · 물약)은 상단(`shop`)이 · 둘째 · 셋째 줄(나머지 부위 · 책)은 상단 r2(`shop_rows`)가 연다 [2026-10-30 사용자 · R390].
        //   잠긴 칸도 굴린다 — 목록은 랭크와 무관하다(rng 소비가 랭크에 따라 안 갈린다)
        const rows = hasFeature(state, 'shop_rows');
        const equip = [];
        for (const part of shopParts)
            for (let i = 0; i < shopCountOf(state, part); i++) {
                const [item] = I.rollGear(rng, { slots: [part], ilvl: sh.level, ilvlSpread: spread });
                equip.push({ item, gold: shopBuyPriceOf(item), sold: sh.sold.includes(equip.length), locked: part !== 'weapon' && !rows });
            }
        // `open` = 상단 · `trade` = 교역소 · `special` = 특수상단 방문 — 건물 랭크가 연다(R137). 교역소 구매는 shopTradeState/shopTradeBuy · 목록·시계는 닫혀 있어도 같은 값이다
        // 물약 — **정해진 셋을 늘 판다** [2026-09-28 사용자 지시 · base_expedition §2-6] — `potion.csv:shop_gold` 가 선 행만 · 회차 · 매진이 없다
        const potions = potionRows.filter(p => p.shopGold != null).map(p => ({ id: p.id, tier: p.tier, heal: p.heal, gold: p.shopGold, have: state.potions?.[p.id] ?? 0 }));
        // 스킬북 — 목록마다 `shop_book_count` 권 · 따로 선 스트림(0x540B) [2026-09-29 사용자 지시 · base_expedition §2-6 · INTERFACE §5-2 · 2026-11-15 · R504 ~~스킬 도안~~]
        const books = shopBookIds(state, list).map((id, i) => ({ id, gold: B.shop_book_gold, sold: (sh.books ?? []).includes(i), locked: !rows }));
        // 무료 교체 · 쿨다운 동안 불가 (`tavernState` 와 같은 틀 · 2026-10-31)
        const freeAt = shopFreeAt(state), free = now >= freeAt;
        return { ...visit, list, level: sh.level, equip, potions, books, freeAt, free, open: hasFeature(state, 'shop'), trade: hasFeature(state, 'shop_trade'), special: hasFeature(state, 'shop_special') };
    }

    /**
     * 상단 목록 무료 교체 [2026-10-31 사용자 · INTERFACE §2-7] — 거절 `unbuilt` → `stale` → `missing` → `cooldown` · 거절이면 상태 불변.
     * 장비 · 책을 다음 번호의 스트림으로 다시 굴린다 — **산 칸도 풀린다**(새 목록이다) · 가운데 레벨 = **고른 영웅(`heroUid`)의 지금 레벨** · 물약은 그대로.
     * 교체할 때마다 쿨다운을 다시 시작한다(`tavernReroll` 과 같은 틀).
     */
    function shopReroll(state, list, now, heroUid) {
        if (!hasFeature(state, 'shop')) return { ok: false, err: 'unbuilt' };
        const S = shopState(state, now);
        if (list !== S.list) return { ok: false, err: 'stale' };
        const h = heroById(state, heroUid);
        if (!h) return { ok: false, err: 'missing' };
        if (!S.free) return { ok: false, err: 'cooldown' };
        state.counters.shop = S.list + 1;
        state.shop = { level: h.level, rerolledAt: now, sold: [], books: [] };
        return { ok: true, gold: 0, free: true, level: h.level };
    }

    /** 상단이 파는 책의 후보 — 직업 스킬 1티어(기본 책 포함) · 2티어는 안 판다 · `skill.csv` 행 순서 · 스킬 도감의 획득처 · **탐험 동굴의 책 칸**도 이것을 읽는다
     *  (2026-10-20 · R293 · 2026-10-22 R310 — ~~기본 책이 아닌 것~~ · 2026-11-15 · R504 — ~~`shopBlueprintPool` 도안~~) */
    const shopBookPool = () => (SK?.list ?? []).filter(d => d.ownerKind === 'job' && d.tier === 1 && bookable(d.id)).map(d => d.id);
    /** 그 목록의 책 — 앞에서부터 부분 섞기(자리마다 rng 1회) · 겹치지 않는다 */
    function shopBookIds(state, list) {
        const pool = shopBookPool();
        const rng = makeRng(seedOf(state, 0x540B, list));
        const n = Math.min(B.shop_book_count, pool.length);
        for (let k = 0; k < n; k++) {
            const j = k + Math.floor(rng() * (pool.length - k));
            [pool[k], pool[j]] = [pool[j], pool[k]];
        }
        return pool.slice(0, n);
    }

    /**
     * 상단 스킬북 한 권을 산다 [2026-09-29 · base_expedition §2-6 · INTERFACE §2-7 · 2026-11-15 · R504 ~~스킬 도안~~] — 거절 `unbuilt` → `stale` → `missing` → `unbuilt`(잠긴 칸 · 상단 r3 · 2026-10-31) → `sold` → `gold`.
     * 가진 책도 산다 — 쌓인다(`addBook`). rng 를 새로 안 연다(`shopState` 와 같은 스트림)
     */
    function shopBookBuy(state, i, list, now) {
        if (!hasFeature(state, 'shop')) return { ok: false, err: 'unbuilt' };
        const S = shopState(state, now);
        if (list !== S.list) return { ok: false, err: 'stale' };
        const b = S.books[i];
        if (!b) return { ok: false, err: 'missing' };
        if (b.locked) return { ok: false, err: 'unbuilt' };
        if (b.sold) return { ok: false, err: 'sold' };
        if (state.resources.gold < b.gold) return { ok: false, err: 'gold' };
        state.shop = state.shop ?? shopFirst();
        (state.shop.books ??= []).push(i);
        state.resources.gold -= b.gold;
        addBook(state, b.id);
        return { ok: true, id: b.id, gold: b.gold };
    }

    /** 상단 물약 `n`개의 값(골드) — 안 파는 물약 · `n` 이 양의 정수가 아니면 null · 사기 줄의 가격이 이것이고 `shopPotionBuy` 가 같은 값을 낸다 (2026-10-23) */
    function shopPotionGold(potionId, n = 1) {
        const p = potionById(potionId);
        return p && p.shopGold != null && Number.isInteger(n) && n > 0 ? p.shopGold * n : null;
    }

    /**
     * 상단 물약 `n`개를 산다 [2026-09-28 사용자 지시 · base_expedition §2-6] — 골드를 내고 **재고를 n 올린다**(연구소 대장간 줄 물약 `forgeSettle` 과 같은 자리 · ~~`makePotion`~~ R574).
     * 거절 `unbuilt` → `missing`(안 파는 물약) → `gold` — 거절이면 아무것도 안 바뀐다 · rng 0 · 매진 없음.
     * `n` 은 한 번에 사는 수(기본 1 · 2026-10-23 사용자 「x10, x50, x100」) — **다 사거나 하나도 안 산다**(n 개 값이 모자라면 `gold`) · `gold` 는 낸 합
     */
    function shopPotionBuy(state, potionId, n = 1) {
        if (!hasFeature(state, 'shop')) return { ok: false, err: 'unbuilt' };
        const gold = shopPotionGold(potionId, n);
        if (gold == null) return { ok: false, err: 'missing' };
        const p = potionById(potionId);
        if (state.resources.gold < gold) return { ok: false, err: 'gold' };
        state.resources.gold -= gold;
        state.potions = state.potions ?? {};
        state.potions[p.id] = (state.potions[p.id] ?? 0) + n;
        mmNoteEvent(state, 'potion');   // 메인미션 「물약 구매」 (R583)
        return { ok: true, id: p.id, n, gold, have: state.potions[p.id] };
    }

    /**
     * 상단 장비 한 칸을 산다 [2026-09-27 · base_expedition_design §2-6 — 기본상단이 장비를 판다(09-27 개정)].
     * 거절 순서 `unbuilt` → `stale` → `missing` → `unbuilt`(잠긴 칸 — 무기 아닌 부위는 상단 r2 · R390) → `sold` → `gold` → `bagFull` — 거절이면 아무것도 안 바뀐다.
     * 목록을 `shopState` 로 다시 굴려 **같은 물건**을 얻는다 — 새 스트림을 안 연다 (INTERFACE §2-7).
     * 산 것은 **부대 `no` 의 인벤토리 끝**(기본 1 · v40 — 화면은 보고 있는 인벤토리 번호) · 없는 번호면 `missing`
     */
    function shopBuy(state, i, list, now, no = 1) {
        if (!hasFeature(state, 'shop')) return { ok: false, err: 'unbuilt' };
        const S = shopState(state, now);
        if (list !== S.list) return { ok: false, err: 'stale' };
        const g = S.equip[i];
        const bag = bagOf(state, no);
        if (!g || !bag) return { ok: false, err: 'missing' };
        if (g.locked) return { ok: false, err: 'unbuilt' };
        if (g.sold) return { ok: false, err: 'sold' };
        if (state.resources.gold < g.gold) return { ok: false, err: 'gold' };
        if (bag.length >= capOf(state, 'bag')) return { ok: false, err: 'bagFull' };
        state.shop = state.shop ?? shopFirst();   // 교체 안 한 첫 목록에서 산 것도 적는다
        state.shop.sold.push(i);
        state.resources.gold -= g.gold;
        const it = addItem(state, g.item);
        bag.push(it.uid);
        return { ok: true, uid: it.uid, gold: g.gold };
    }

    /* ── 도박장 — 슬롯 (base_expedition_design 「도박장」 · INTERFACE §2-7 · §2-15 · 2026-09-24 사용자 「일단 만들어」 · R149) ──
       판은 `gamble.js` 가 굴리고 여기는 **판돈 · 지급**만 한다.
       **횟수 제한이 없다 — 판돈만 있으면 돈다**(같은 날 사용자 「횟수 무제한 · 돈만 있으면」 — 충전식에서 바뀜 · ADR-0334). 시계를 안 본다.
       판돈은 **진행 챕터**(`frontierChapter` — 상점과 같은 값)를 따른다 · 재료는 철광 · 목재 · 가루 그대로다(2026-10-25 R356 — ~~재료도 진행 챕터 단계~~ ·
       판돈이 챕터를 따르는 까닭이 약해진 것은 base_expedition 「도박장의 남은 칸」 ⚠).
       결과는 저장하지 않는다 — 판 번호(`counters.gamble`)와 시드가 재현한다(선술집 명단 · 제작과 같은 문법). 장비 · 낙인은 안 나온다 */

    /** 판돈 — 기본 판돈 × 챕터 배수^(챕터−1) × 단계 배수를 곱한 **뒤 한 번** 정수로 (INTERFACE §5-3) */
    const gambleStake = (chapter, mult) => Math.round(B.gamble_stake_gold * B.gamble_stake_chapter_mult ** (chapter - 1) * mult);
    /** 재료 심볼이 주는 재화 id — 철광 · 목재(`materialIdOf`) · 가루(최하급 — v43 부터 재료 · R373) */
    const gambleMats = () => ({ ore: materialIdOf('ore'), timber: materialIdOf('timber'), dust: DUST_ID });

    /**
     * 도박장 화면 상태 한 덩어리 — **판정을 여기서 다 낸다**(`tavernState` 와 같은 규칙) · rng 0 · 상태 불변.
     * `pays` = **고른 단계의 판돈에서의** 배당표 — 골드는 `floor(값 × 판돈)`(지급과 같은 식) · 재료는 `pay × 단계 배수` 개
     */
    function gambleState(state, step = 1) {
        const chapter = frontierChapter(state);
        const openN = limitsOf(state).gambleStakes;
        const stakes = GB.stakes.map((s, i) => ({ step: s.step, mult: s.mult, gold: gambleStake(chapter, s.mult), open: i < openN }));
        const cur = stakes.find(s => s.step === step) ?? stakes[0];
        const mats = gambleMats();
        return {
            open: hasFeature(state, 'gamble'), chapter, mats, stakes,
            step: cur.step, stake: cur.gold, batch: B.gamble_batch_spins,
            pays: {
                symbols: GB.symbols.filter(s => s.kind !== 'coin').map(s => (s.yield === 'gold'
                    ? { id: s.id, gold: Math.floor(s.pay * cur.gold), mat: null }
                    : { id: s.id, gold: 0, mat: { id: mats[s.yield], n: s.pay * cur.mult } })),
                coins: GB.coins.map(c => ({ id: c.id, gold: Math.floor(c.value * cur.gold) })),
            },
            n: state.counters.gamble ?? 0,
        };
    }

    /**
     * 한 판 — 횟수 제한 없음. 거절 순서 `unbuilt` → `missing`(표에 없는 단계) → `locked`(안 열린 단계) → `gold` — 거절이면 아무것도 안 바뀐다(스트림도 안 연다).
     * 통과하면 판돈을 쓰고 `counters.gamble` 선증가 → rng = `deriveSeed(seed ^ 0x6A3B, 판 번호)` (INTERFACE §5-1)
     * → 골드 `floor(goldMult × 판돈)` · 재료 `mats × 단계 배수`(광석 · 목재 · 가루 = `materials[최하급 id]` · R373).
     * `net` 은 골드만 센다 — 재료는 순손익에 안 든다
     */
    function gambleSpin(state, step) {
        if (!hasFeature(state, 'gamble')) return { ok: false, err: 'unbuilt' };
        const idx = GB.stakes.findIndex(s => s.step === step);
        if (idx < 0) return { ok: false, err: 'missing' };
        if (idx >= limitsOf(state).gambleStakes) return { ok: false, err: 'locked' };
        const chapter = frontierChapter(state);
        const { mult } = GB.stakes[idx];
        const stake = gambleStake(chapter, mult);
        if (state.resources.gold < stake) return { ok: false, err: 'gold' };

        state.resources.gold -= stake;
        state.counters.gamble = (state.counters.gamble ?? 0) + 1;
        const r = GB.spin(makeRng(seedOf(state, 0x6A3B, state.counters.gamble)));

        const gold = Math.floor(r.goldMult * stake);
        state.resources.gold += gold;
        const ids = gambleMats(), got = {};
        for (const [k, units] of Object.entries(r.mats)) {
            const n = units * mult;
            if (!n || !ids[k]) continue;
            addMat(state, ids[k], n);
            got[ids[k]] = (got[ids[k]] ?? 0) + n;
        }
        // `coinGold` = 코인마다 **이 판의 판돈에서** 받는 골드 — 화면이 코인 칸에 적는 값이다(배당표와 같은 식 · 화면이 곱하지 않게)
        const coinGold = Object.fromEntries(GB.coins.map(c => [c.id, Math.floor(c.value * stake)]));
        return { ok: true, spin: { ...r, n: state.counters.gamble, step, stake, chapter, gold, mats: got, net: gold - stake, coinGold } };
    }

    /**
     * 여러 판 돌리기 — `gambleSpin` 을 **`gamble_batch_spins` 판까지** 거듭 부르고 거절이 나면 멈춘다(판돈이 떨어지면 덜 돈다).
     * 판 수가 정해진 까닭: 횟수 제한이 없어 끝이 골드뿐이면 한 번 누름에 가진 골드를 다 건다 (ADR-0334).
     * 한 판도 못 돌았으면 그 거절을 그대로 낸다 · `stop` = 멈춘 사유(다 돌았으면 null) · 합계는 여기서 낸다(화면이 더하지 않게)
     */
    function gambleSpinBatch(state, step) {
        const spins = [];
        let stop = null;
        while (spins.length < B.gamble_batch_spins) {
            const r = gambleSpin(state, step);
            if (!r.ok) { stop = r.err; break; }
            spins.push(r.spin);
        }
        if (!spins.length) return { ok: false, err: stop };
        const mats = {};
        for (const s of spins) for (const [id, n] of Object.entries(s.mats)) mats[id] = (mats[id] ?? 0) + n;
        const sum = k => spins.reduce((a, s) => a + s[k], 0);
        return { ok: true, spins, stop, gold: sum('gold'), stake: sum('stake'), net: sum('net'), mats };
    }

    /* ── 의뢰 — 게시판 · 받기 · 세기 · 수령 (base_expedition_design §1-3 · INTERFACE §2-7 · §2-16 · 2026-09-24 사용자 「의뢰가 실제로 적용되도록」 · R153) ──
       카드는 `commission.js` 가 굴리고 여기는 **자리 · 받기 · 세기 · 지급**만 한다.
       게시판은 `commission_board_cards` 자리이고 받은 카드는 **제자리에서** 진행 중이 된다 — 자리가 비는 것은 수령 · 포기 때이고 그 자리에 새 카드를 굴린다.
       카드는 **굴린 순간의 내용을 박는다** — 대상 풀이 그때의 진행(열린 스테이지)에 달려 있어 다시 굴리면 다른 카드다(수색 스냅샷과 같은 이유).
       기한은 없다 · 포기에 벌이 없다 · **의뢰 레벨 = 연구소 수색 줄 「의뢰」 지점 레벨**(2026-11-26 · R592 — 옛 명성 레벨 R375 대체) — 레벨이 새로 굴리는 카드의 목표 · 골드에 배수를 붙인다 ·
       레벨 n 연구는 누적 수령 수가 문턱(`commission_level.csv:claims_total`)에 닿아야 시작한다 · 연구가 끝나면 안 받은 카드를 전부 다시 굴려 새 레벨로 맞춘다 — 받아 둔 카드는 그대로 (R400) */

    const isTaken = c => c.have !== undefined && c.have !== null;
    const boardOf = state => state.commissions?.cards ?? [];
    const ownBoard = state => (state.commissions ??= { cards: [], fame: 0, sins: {} }).cards;
    /** 누적 수령 수 — 의뢰 연구의 문턱 · 1장 미션 (이름은 옛 명성 경험치 · R375 · R592) */
    const fameXp = state => state.commissions?.fame ?? 0;
    /** 의뢰 레벨 — 의뢰 칸 레벨 `seatLv` 이 `commission_level.csv:seat_lv` 에 닿고 누적 수령 수가 `claims_total` 에 닿은 가장 높은 레벨(아래부터 · 막히면 멈춘다) ·
     *  표에 의뢰 지점 · 의뢰 칸이 없으면 0 (2026-12-02 · R626 · PLAN_lab_seat_levels D7 — ~~지점 레벨 = 연구 · 문턱은 연구 시작 조건~~ R592 · R618) */
    function commissionLevelAt(state, seatLv) {
        if (!CM || !labNodeRow(VISIT_KEY, 'commission')) return 0;
        let lv = 0;
        for (const f of CM.fame.slice(1)) { if (seatLv >= f.seatLv && fameXp(state) >= f.total) lv = f.level; else break; }
        return lv;
    }
    /** 의뢰 칸 레벨 `seatLv` 이 여는 의뢰 레벨 상한 — `seat_lv` 고비만(누적 수령 수는 안 본다 · 아래부터 · 막히면 멈춘다) · 고른 칸 「레벨별」 표(`labSeatLevels` · R632) */
    function commissionCapAt(seatLv) {
        if (!CM || !labNodeRow(VISIT_KEY, 'commission')) return 0;
        let lv = 0;
        for (const f of CM.fame.slice(1)) { if (seatLv >= f.seatLv) lv = f.level; else break; }
        return lv;
    }
    const commissionSeat = () => seatsOfKind('commission')[0]?.seat ?? null;
    const commissionLevel = state => { const s = commissionSeat(); return s ? commissionLevelAt(state, seatLvOf(state, s)) : 0; };
    /** 의뢰 레벨이 `before` 보다 올랐으면 **안 받은 카드를 지우고 다시 채운다**(받은 카드는 그대로 · 2026-12-02 · R626 D7 — R592 「연구가 끝나면 다시 굴림」을 잇는다) · 다시 굴린 장 수 */
    function commissionRelevel(state, before) {
        if (!(commissionLevel(state) > before) || !hasFeature(state, 'commission_board') || !state.commissions) return 0;
        state.commissions.cards = boardOf(state).filter(isTaken);
        const r = commissionFill(state);
        return r.ok ? r.rolled : 0;
    }
    /** 장소 키 — `"장-장소"`(칸 I ~ III 를 묶는다 · 의뢰 「한 장소」 · R457) */
    const placeKey = st => `${st.chapter}-${st.stage_num}`;

    /**
     * 의뢰 문턱 토큰 하나가 열렸나 (R513 · INTERFACE §2-16) — 건물 켜기는 `hasFeature` ·
     *   `learn` = 도서관(`skillbook`)이 열렸고 로스터에 `skillbook_learn_level` 에 닿은 영웅이 있다(`learnGate` 와 같은 문턱)
     */
    const commissionTokenOpen = (state, tok) => (tok === 'learn'
        ? hasFeature(state, 'skillbook') && (state.heroes ?? []).some(h => h.level >= B.skillbook_learn_level)
        : hasFeature(state, tok));
    /** 굴릴 대상 — **지금 들어갈 수 있는 스테이지**의 챕터 · 장소(챕터보스 장소 빼고) · 일반몹 · 그 종족 + 진행 챕터. 순서가 계약이다(챕터 · 몬스터 오름차순 · 장소는 장 · 장소 순 · 종족은 표 순서 · INTERFACE §2-16) ·
     *   `features` = 틀 표가 쓰는 문턱 토큰 중 열린 것 — 죄종은 이것이 연다(장이 아니다 · R513) */
    function commissionCtx(state) {
        const chapters = new Set(), monsters = new Set(), places = new Set();
        for (const id of deps.stageOrder) {
            if (!stageUnlocked(state, id, BASE_DIFF)) continue;   // 첫 단(노말)의 기록 — 고른 난이도와 무관 (2026-10-10 · R236)
            const st = deps.stages[id];
            chapters.add(st.chapter);
            if (st.boss_grade !== 'chapter_boss') places.add(placeKey(st));   // 챕터보스 장소는 「한 장소」 풀에 없다 (R457)
            for (const m of BT.stagePool(st)) monsters.add(m);
        }
        const mons = [...monsters].sort((a, b) => a - b);
        const present = new Set(mons.map(id => deps.monsters[id]?.monster_type));
        return {
            chapters: [...chapters].sort((a, b) => a - b),
            places: [...places],   // stageOrder 차례 = 장 · 장소 순
            monsters: mons,
            races: CM.races.map(r => r.id).filter(id => present.has(id)),
            chapter: frontierChapter(state),
            fame: commissionLevel(state),   // 의뢰 레벨의 배수 — 굴린 순간의 레벨이 카드에 박힌다 (R592 · 옛 명성 R375)
            features: CM.requires.filter(tok => commissionTokenOpen(state, tok)),   // 열린 문턱 (R513)
        };
    }

    /** 카드 한 장 — `counters.commission` 선증가 → rng = `deriveSeed(seed ^ 0xC0DA, 번호)` (INTERFACE §5-1) · 굴릴 틀이 없으면 null */
    function rollCard(state) {
        state.counters.commission = (state.counters.commission ?? 0) + 1;
        const no = state.counters.commission;
        const c = CM.roll(makeRng(seedOf(state, 0xC0DA, no)), commissionCtx(state));
        return c ? { no, ...c } : null;
    }

    /** 게시판 한 벌 — **판정을 여기서 다 낸다**(`tavernState` 와 같은 규칙) · rng 0 · 상태 불변 */
    function commissionState(state) {
        const open = hasFeature(state, 'commission_board');
        const slots = limitsOf(state).commissionSlots;
        const list = boardOf(state);
        const taken = list.filter(isTaken).length;
        // 도감 죄종 칸 — 장 순서의 죄종 일곱 · 수령 횟수 · 열렸나(굴릴 틀이 있는 죄종 — R513) · 닫힌 문턱(틀 행 순서 · 잠긴 칸이 여는 곳을 말한다)
        const counts = state.commissions?.sins ?? {};
        const ctx = commissionCtx(state);
        const opened = new Set(CM.openSins(ctx));
        const feats = new Set(ctx.features);
        const needsOf = sin => [...new Set(CM.templates.filter(t => t.sin === sin && t.requires && !feats.has(t.requires)).map(t => t.requires))];
        return {
            open, slots, taken, fame: { ...CM.fameOf(commissionLevel(state)), claims: fameXp(state), seat: commissionSeat() ? seatLvOf(state, commissionSeat()) : 0 },   // 의뢰 레벨 · 누적 수령 수 (R592) · 의뢰 칸 레벨 (R626)
            sins: CM.sins.map(s => ({ id: s.id, chapter: s.chapter, n: counts[s.id] ?? 0, open: opened.has(s.id), needs: needsOf(s.id) })),
            cards: list.map(c => {
                const t = isTaken(c);
                return { ...c, taken: t, have: t ? c.have : null, done: t && c.have >= c.need, canTake: open && !t && taken < slots };
            }),
        };
    }

    /** 빈 자리를 굴려 채운다 — 자리 수가 `commission_board_cards` 가 될 때까지 끝에 붙인다 · 이미 차 있으면 아무것도 안 바뀐다 */
    function commissionFill(state) {
        if (!hasFeature(state, 'commission_board')) return { ok: false, err: 'unbuilt' };
        const cards = ownBoard(state);
        let rolled = 0;
        while (cards.length < B.commission_board_cards) {
            const c = rollCard(state);
            if (!c) break;
            cards.push(c);
            rolled++;
        }
        return { ok: true, rolled };
    }

    /** 받는다 — 거절 순서 `unbuilt` → `missing` → `full` · 거절이면 아무것도 안 바뀐다. **자리는 그대로**이고 받은 뒤부터 센다 */
    function commissionTake(state, no) {
        if (!hasFeature(state, 'commission_board')) return { ok: false, err: 'unbuilt' };
        const c = boardOf(state).find(x => x.no === no && !isTaken(x));
        if (!c) return { ok: false, err: 'missing' };
        if (boardOf(state).filter(isTaken).length >= limitsOf(state).commissionSlots) return { ok: false, err: 'full' };
        c.have = 0;
        mmNoteEvent(state, 'take');   // 메인미션 「의뢰 받기」 (R583)
        return { ok: true, card: { ...c } };
    }

    /** 그 자리를 비운다 — 게시판이 열려 있으면 **그 자리에** 새 카드를 굴려 넣고, 닫혀 있으면 자리만 지운다 */
    function vacate(state, c) {
        const cards = ownBoard(state);
        const i = cards.indexOf(c);
        const next = hasFeature(state, 'commission_board') ? rollCard(state) : null;
        if (next) cards[i] = next; else cards.splice(i, 1);
    }

    // ~~commissionReroll — 「의뢰」 연구가 끝나 의뢰 레벨이 오르면 안 받은 카드를 다시 굴린다(R592 · R400)~~ — 2026-11-30 · R618 걷음(연구가 없다 · 의뢰 레벨 0 · D14)

    /** 수령 — 거절 순서 `missing` → `notDone`. 골드를 주고 **누적 수령 수 +1** 뒤에 그 자리를 새로 굴린다 ·
     *  **누적 수령 수가 문턱을 넘어 의뢰 레벨이 오르면 안 받은 카드를 다시 굴린다**(2026-12-02 · R626 D7 — 칸 레벨 고비는 이미 닿아 있을 때 · `rerolled`) ·
     *  **`unbuilt` 로 안 막는다**(받아 둔 것은 끝까지 간다 · 닫힌 게시판은 다시 굴리지 않는다) */
    function commissionClaim(state, no) {
        const c = boardOf(state).find(x => x.no === no && isTaken(x));
        if (!c) return { ok: false, err: 'missing' };
        if (c.have < c.need) return { ok: false, err: 'notDone' };
        const lvBefore = commissionLevel(state);
        state.resources.gold += c.gold;
        ownBoard(state);
        state.commissions.fame = fameXp(state) + 1;
        // 도감 죄종 칸 — 그 죄종의 수령 횟수 +1 · 등급 무관 (R457 · base_expedition_design §1-3 「도감의 죄종 칸」)
        if (c.sin) (state.commissions.sins ??= {})[c.sin] = (state.commissions.sins[c.sin] ?? 0) + 1;
        vacate(state, c);
        const rerolled = commissionRelevel(state, lvBefore);
        return { ok: true, gold: c.gold, card: { ...c }, rerolled };
    }

    /** 포기 — **벌이 없다**(진행도만 버린다) · 그 자리를 새로 굴린다. ⚠ 받고 곧바로 포기하면 무료 리롤이다(GAME_DESIGN §10 「의뢰 세부」 ②) */
    function commissionDrop(state, no) {
        const c = boardOf(state).find(x => x.no === no && isTaken(x));
        if (!c) return { ok: false, err: 'missing' };
        vacate(state, c);
        return { ok: true };
    }

    /**
     * 센다 — `settleRound` 가 **이긴 라운드마다** 부른다. 받아 둔 · 안 찬 카드마다 처치(`killGrades`)와 들어온 드롭을 대조하고 `need` 에서 자른다.
     *   모든 부대가 같이 채운다(의뢰에는 파티가 없다) · 진 라운드 · 끊긴 라운드는 여기 안 온다(도감 처치 수와 같은 규칙) · rng 0
     */
    function commissionCount(state, stageId, killGrades, gained) {
        if (!boardOf(state).some(c => isTaken(c) && c.have < c.need)) return;
        const st = deps.stages[stageId];
        const chapter = st?.chapter ?? null, place = st ? placeKey(st) : null;
        for (const [id, byGrade] of Object.entries(killGrades)) {
            const ev0 = { chapter, place, monster: Number(id), race: deps.monsters[id]?.monster_type ?? null };
            for (const [grade, n] of Object.entries(byGrade)) commissionNote(state, 'battle', { ...ev0, grade }, n);
        }
        for (const it of gained) commissionNote(state, 'yield', it);   // 「수집」 — 탐욕 매직 「매직 이상 장비 n개 획득」 · 옛 수집 카드 (R513 · R457)
    }

    /**
     * 사건 하나를 센다 — 받아 둔 · 안 찬 카드마다 `CM.match(card, on, ev)` 가 맞으면 `n` 을 더하고 `need` 에서 자른다 · rng 0 (R457).
     *   `on` = `battle`(위 `commissionCount`) · `salvage`(`salvage` · 알아서 분해) · `material`(`noteMaterial`) · `upgrade`(`upgradeItem` 시도) · `craft`(연구소 대장간 줄이 만든 장비 — `forgeSettle` · R574 D17) ·
     *   `book`(`learnBook` 성공) · `hire`(`hire` · `joinHire` · `visitHire` 성공 — R513) · `yield`(수집 — 들어온 드롭)
     */
    function commissionNote(state, on, ev, n = 1) {
        if (MM_EVENTS.includes(on)) mmNoteEvent(state, on);   // 메인미션 「처음 한 번」 — 고용 · 책 (2026-11-17 · R524)
        if (!(n > 0)) return;
        for (const c of boardOf(state)) if (isTaken(c) && c.have < c.need && CM.match(c, on, ev)) c.have = Math.min(c.need, c.have + n);
    }
    /** 재료를 얻은 순간 — 연구소 재료 갈래로 묶어 센다 · 갈래가 없는 것(가루)은 안 센다 (R457) */
    function noteMaterial(state, id, n) {
        const family = CM.familyOf(id);
        if (family) commissionNote(state, 'material', { family }, n);
    }

    /**
     * 해고 판정 — **아무것도 안 바꾼다** [신설 2026-09-22 · 부채 #56 · INTERFACE §2-7]. `dismiss` 와 해고 창(SCREEN_DESIGN §6)이 이 하나를 읽는다 —
     *   창이 판정을 따로 세우면 둘이 갈린다(옛 창은 장비 · 마지막 한 명만 세어 원정 · 수색 중인 영웅에게 [확인] 을 띄웠다).
     * 순서가 곧 창에 서는 문장이다 — 막힘이 여럿이면 앞의 것 하나만 낸다
     */
    function dismissState(state, uid) {
        const h = heroById(state, uid);
        // 지금 싸우는 영웅은 못 지운다 — 도는 원정의 인원이다. 파티에서 뺐어도 그 원정이 끝날 때까지다 (R89 · R92)
        // **나가 있는 일을 장비보다 먼저 본다** — 나가 있는 사람에게 「장비를 벗어라」라고 하면 벗어도 안 되는 길로 보내게 된다 (~~수색~~ 2026-10-19 삭제)
        const err = !h ? 'missing'
            : heroBusy(state, uid) === 'run' ? 'running'
            : heroBusy(state, uid) === 'explore' ? 'exploring'   // 탐험 나감 — 장비보다 먼저 (2026-10-09)
            : heroBusy(state, uid) === 'advance' ? 'advancing'
            : Object.values(h.equipped ?? {}).some(Boolean) ? 'equipped'
            : state.heroes.length <= 1 ? 'last'
            : null;
        return { canDismiss: err === null, err };
    }

    /**
     * 해고 — 로스터에서 지운다. **되돌릴 수 없다** [신설 2026-09-09 사용자 확정 · INTERFACE §2-7].
     * 막는 것 둘:
     *   · `equipped` — **장비를 하나라도 걸치고 있으면 못 한다.** 다 벗으면 아이템이 가방에 남으므로
     *     「해고하면 장비가 어떻게 되나」라는 질문 자체가 생기지 않는다 (사용자 확정).
     *   · `last` — 마지막 한 명은 못 지운다. 0명이 되면 원정을 못 돌려 골드가 안 들어오고 고용도 못 해 복구가 막힌다.
     * **반환물은 없다** — 있으면 GAME_DESIGN §10 이 경고한 고용→해고 루프가 열린다(고용은 골드를 받는다).
     * **모든 편성**에서도 뺀다(진형도 맞춘다 · R122) — 지운 uid 가 남으면 편성·출발이 유령을 든다. `run` 은 uid 를 안 들어 런 중에도 안전하다.
     * 막는 판정은 위 `dismissState` 하나다 — 여기서 다시 세지 않는다 [2026-09-22 · 부채 #56]
     */
    function dismiss(state, uid, now = state.savedAt) {
        const { err } = dismissState(state, uid);
        if (err) return { ok: false, err };
        for (const p of state.presets) {
            if (!p.party.includes(uid)) continue;
            p.party = p.party.filter(u => u !== uid);
            normalizeFormation(p);
        }
        // 연구소 줄 등록도 지운다 (2026-10-21) — 지운 uid 가 남으면 줄의 등록 영웅에 유령이 선다
        if (labRegOf(state, uid)) labUnregister(state, uid, now);
        state.heroes = state.heroes.filter(x => x.uid !== uid);
        return { ok: true };
    }

    /**
     * 로스터 순서 옮기기 — 캐릭터 탭 영웅 띠의 드래그 [2026-10-09 사용자 지시 · INTERFACE §2-7 · SCREEN_DESIGN §5 · ADR-0571 — 0136 의 맞바꾸기를 대체].
     * 영웅을 빼서 **옮긴 뒤 `to` 번째**에 끼운다 — 사이의 영웅은 한 칸씩 밀리거나 당겨진다.
     * 순서를 읽는 곳은 **표시뿐**이다(영웅 띠 · 수색 후보) — 파티 · 리더(`party[0]`) · 진형은 따로 들고 있어 안 흔들린다.
     * 그래서 원정 중 · 수색 중에도 막을 것이 없다. 제자리면 바꿀 것이 없어 그대로 통과한다
     */
    function moveHero(state, uid, to) {
        const i = state.heroes.findIndex(h => h.uid === uid);
        if (i < 0 || !Number.isInteger(to) || to < 0 || to >= state.heroes.length) return { ok: false, err: 'missing' };
        state.heroes.splice(to, 0, ...state.heroes.splice(i, 1));
        return { ok: true };
    }

    /**
     * 스킬 시작 순서 — 캐릭터 탭 우선순위 창의 끌어 옮기기 [신설 2026-10-28 · 2026-11-02 삭제(R427) · **2026-11-16 부활 · R515** · INTERFACE §2-7 · SCREEN_DESIGN §6 · battle_design §5].
     * `order` = 그 영웅의 지금 액티브 id 를 빠짐 · 겹침 · 남의 것 없이 다시 늘어놓은 것 → `hero.skillOrder` · **`null` = 지운다**(판마다 랜덤으로 되돌리기).
     * 칸을 내는 것은 `activesFor` 이고 전투는 그 칸 순서를 시작 순서로 쓴다(`startOrder = 'fixed'` — 모두 준비된 채 시작하므로 첫 차례들의 순서 · 그 뒤는 쿨이 먼저 돈 것).
     * 무료 · 원정 중에도 된다 — 도는 원정은 다음 걸음 첫머리의 `refit` 이 칸 순서가 바뀐 영웅을 갈아입히고 쿨은 칸마다 잇는다 · rng 0
     */
    function setSkillOrder(state, uid, order) {
        const h = heroById(state, uid);
        if (!h) return { ok: false, err: 'missing' };
        if (order === null) { delete h.skillOrder; return { ok: true }; }
        if (!Array.isArray(order)) return { ok: false, err: 'missing' };
        const have = SK.activesFor(h).map(a => a.id).sort();
        const want = [...order].sort();
        if (want.length !== have.length || want.some((id, i) => id !== have[i])) return { ok: false, err: 'missing' };
        h.skillOrder = [...order];
        return { ok: true };
    }

    /* ── 수색 — 수색 줄에 등록한 영웅이 시간마다 한 명씩 선술집 칸에 데려온다 [신설 2026-10-19 · base_expedition §2-4 · INTERFACE §2-7 — ~~수색~~(대기 영웅 하나를 내보낸다 · 2026-09-09 ~ 10-16) 대체] ──
       **등록한 영웅마다 시계 하나**(R492) — 연구소 줄 「수색」(연구소 + 선술집 영웅 고용)에 등록한 영웅의 시계가 등록 시각부터 돌고 간격마다 한 명이 칸(`joins`)에 선다 ·
       **아무도 등록 안 했으면 안 돈다** — 그때 영웅은 선술집 명단(교체)으로만 얻는다 [2026-11-15 사용자 — ~~영웅 없이 도는 기본 시계 `visit`~~ 삭제] · 등록은 원정 · 편성과 겸한다 ·
       「간격」 지점(`labNodes['visit:interval']`)은 속도만 민다 [2026-11-14 사용자 「간격업그레이드를 안해도 데려올 수 있어야지」 — 처음 연구해야 열리던 규칙을 걷었다].
       칸은 마차 영웅과 나눠 쓰고(`tavern_join_slots`) **다 차면 더 안 받는다** — **그 줄이 꽉 차 있으면 수색 영웅은 나서지 않고 선술집에서 쉬다가(`rest`) 칸이 비는 순간 나선다**
       [2026-11-17 사용자 「칸이 비는 순간 나가야지」 · R532 — ~~칸이 차도 시계는 돈다(2026-11-15)~~]. 나간 뒤 그 줄이 찼으면(마차 영웅) 데려온 영웅을 들고 대기하고(`held`)
       고용 · 돌려보내기로 칸이 비는 순간 들어온다 [2026-11-15 사용자 「대기하다가 비워지면 그 뒤에 들어온다 · 들어오면 그때 다시 수색을 나간다」].
       **꺼져 있어도 흐른다** — 연구소의 오프라인 상한을 안 받는다(칸 수가 상한이다). **떠나지 않는다** — 돌려보낼 때까지 남는다.
       온 사람은 **굴린 순간 통째로 박는다**(`joins[].hero`) — 번호(`counters.visit` 선증가)와 시드가 굴리고 다시 굴리지 않는다 */
    /** 칸의 출처 어휘 — 어떻게 왔나. **찾아오는 방식이 늘면 여기에 하나씩 는다** (INTERFACE §5-3) */
    const JOIN_SRC = ['visit', 'caravan', 'tavern'];   // tavern = 명단에서 보관(2026-10-27 — 2026-11-16 R519 보관 삭제 · 옛 세이브에만 남는다)
    /** 시계 하나의 간격(ms) — `visit_hours` ÷ 「간격」 지점 배수 (2026-10-21 · R298 · 시계가 영웅마다 하나 — 2026-11-14 사용자 「4시간으로 각자해보자」 · R492 ·
     *  ~~× 수색 줄 속도(통솔 단계 · R612)~~ 2026-11-30 · R615 D9 꺼 둠 · ~~그 영웅의 힘 덤~~ · `uid` · `at` 은 옛 자리라 안 읽는다) */
    const visitStepMs = (state, uid = null) => Math.max(0, B.visit_hours ?? 0) * 3600000 / labVal(state, VISIT_KEY, 'interval', 1, visitSeatId(state, uid));   // 그 영웅이 앉은 수색 칸의 레벨 (R626 · `uid` 없으면 첫 칸)
    /** 그 영웅이 앉은 수색 칸 id — 없으면 null(첫 칸 값) (2026-12-02 · R626) */
    const visitSeatId = (state, uid) => (uid != null ? labSeatOf(state, uid) : null);
    /** 「간격」 지점 레벨 — 0 이어도 줄이 열렸으면 돈다(2026-11-14) */
    const visitLevelOf = state => labLv(state, VISIT_KEY, 'interval');
    /* 수색의 세 등급 — **낮은 것부터** · `hero_tier.csv` 의 굴림 가능한 행(성장 고블린은 `visitRoll` 의 따로 판정 — R525) [2026-11-17 사용자 「수색도 일반 데려올 수 있게」 · R534].
       어휘가 코드에 있는 이유는 **어느 쪽이 위인가를 코드가 알아야** 하기 때문이다 — 등급 굴림 · 거르기 최저 등급 (INTERFACE §5-3) */
    const VISIT_TIERS = ['normal', 'magic', 'rare'];
    /** 레어 확률(비율) — 기준 + 「품질」 지점 · 1 에서 자른다 (2026-10-21 · R298 — ~~줄 레벨 × visit_rare_per_level_pct~~ · ~~+ 매력 단계 몫(R612)~~ 2026-11-30 · R615 D9 꺼 둠) */
    const visitRarePct = (state, at, uid = null) => Math.min(1, B.visit_rare_base_pct + labVal(state, VISIT_KEY, 'quality', 0, visitSeatId(state, uid)));   // 그 영웅의 수색 칸 레벨 (R626)
    /** 세 등급 확률 — 레어 = 위 · 매직 = `visit_magic_pct`(남은 몫에서 자른다) · 일반 = 나머지 — 품질이 레어를 올리면 일반이 준다 (R534) · `uid` = 굴리는 수색 영웅(그 칸 레벨 · R626) */
    function visitTierPcts(state, at, uid = null) {
        const rare = visitRarePct(state, at, uid), magic = Math.max(0, Math.min(B.visit_magic_pct, 1 - rare));
        return { rare, magic, normal: Math.max(0, 1 - rare - magic) };
    }
    /** 거르기 — 「대기소」 레벨 `visit_filter_lv` 가 연다 · 데려올 최저 등급(열리기 전엔 'normal' = 거르지 않음) · 고블린은 안 거른다 (R534) */
    const visitFilterOpen = state => labLv(state, VISIT_KEY, 'waiting') >= B.visit_filter_lv;
    const visitFilterOf = state => (visitFilterOpen(state) && VISIT_TIERS.includes(state.visitFilter) ? state.visitFilter : 'normal');
    const visitFiltered = (state, hero) => hero.tier !== 'growth' && VISIT_TIERS.indexOf(hero.tier) < VISIT_TIERS.indexOf(visitFilterOf(state));
    /** 거르기 설정 — in-place · rng 0 · 정산하지 않는다 · 거절 `locked` → `invalid` (INTERFACE §2-7) */
    function visitFilterSet(state, tier) {
        if (!visitFilterOpen(state)) return { ok: false, err: 'locked' };
        if (!VISIT_TIERS.includes(tier)) return { ok: false, err: 'invalid' };
        state.visitFilter = tier;
        return { ok: true };
    }
    /** 칸을 잡은 수 — 출처 무관 */
    const joinUsed = state => (state.joins ?? []).length;
    /** 칸 수 — `tavern_join_slots` + 「대기소」 지점(거르기를 여는 레벨부터는 안 는다 — R534) (2026-10-21 · R298) */
    const joinSlots = state => B.tavern_join_slots + Math.max(0, Math.floor(labVal(state, VISIT_KEY, 'waiting', 0)));
    /** 안 열린 칸 — 칸마다 그 칸을 여는 「대기 칸」 지점 레벨(작은 것부터 · 지점 최대 레벨까지) · 다 열렸거나 지점이 없으면 []
     *  [2026-10-30 사용자 「처음에 2칸만 열고 나머지는 자물쇠」 · 「6칸으로 해 최대」 · INTERFACE §2 joinState] */
    function joinLocked(state) {
        const r = labNodeRow(VISIT_KEY, 'waiting');
        if (!r) return [];
        const out = [];
        let have = joinSlots(state);
        for (let lv = labLv(state, VISIT_KEY, 'waiting') + 1; lv <= r.max; lv++) {
            const n = B.tavern_join_slots + Math.max(0, Math.floor(nodeValue(r, lv)));
            for (; have < n; have++) out.push(lv);
        }
        return out;
    }
    /** 다 찼다 — 수색 영웅이 선 줄이 모두 찼다(새로 들어올 자리가 없다 · 등록한 영웅이 없으면 false — R519 · ~~칸 전체가 찼다~~) */
    const joinFull = state => { const seats = Object.values(visitSeatMap(state)); return seats.length > 0 && seats.every(s => seatFull(state, s)); };
    /* ── 칸 줄 = 수색 자리 [2026-11-16 사용자 「각 수색 오른쪽에 1칸씩붙게 만들고 처음에 오른쪽 3개를 자물쇠로」 · R519 · INTERFACE §2-7 joinState] ──
       줄 수 = 수색 자리 수(**수색 칸 수** — `lab_seat.csv` 의 kind `visit` · 2026-11-30 · R615 — ~~`lab_seats`~~) · 칸 k(0 부터 · 열린 칸 → 안 열린 칸)는 줄 `k % 줄 수` 의 `⌊k ÷ 줄 수⌋` 째 칸 — 처음 칸은 줄마다 하나 ·
       「대기 칸」 지점은 둘째 칸을 윗줄부터 연다. **그 줄 수색 영웅이 찾은 영웅만 그 줄에 선다** — 그 줄이 차면 다른 줄이 비어도 들고 기다린다 */
    const joinRows = state => Math.max(1, seatsOfKind('visit').length);
    /** 줄 s 의 열린 칸 수 — 열린 칸을 윗줄부터 한 칸씩 돌려 나눈다 */
    const seatCap = (state, s) => { const n = joinSlots(state), R = joinRows(state); return Math.floor(n / R) + (s < n % R ? 1 : 0); };
    const seatFull = (state, s) => (state.joins ?? []).filter(j => j.seat === s).length >= seatCap(state, s);
    /** 열린 칸이 남은 가장 위 줄 — 없으면 -1 (마차 영웅 · 옛 세이브 정리) */
    const seatFree = state => { for (let s = 0; s < joinRows(state); s++) if (!seatFull(state, s)) return s; return -1; };
    /** 줄마다 안 열린 칸의 여는 레벨 — `joinLocked`(칸 순서)를 줄에 나눈다 */
    function seatLocked(state) {
        const R = joinRows(state), n = joinSlots(state), out = Array.from({ length: R }, () => []);
        joinLocked(state).forEach((lv, i) => out[(n + i) % R].push(lv));
        return out;
    }
    /** 수색 자리 — **수색 칸 순서가 곧 자리 번호**(`visit_1` = 0 · 2026-11-30 · R615 D7 — ~~시계에 박힌 자리 · 등록 순서로 빈 자리~~) · 의뢰 칸은 안 든다 ·
     *  영웅이 칸을 떠나도 그 줄 칸의 영웅은 남고 다음에 그 칸에 든 영웅이 이어 받는다 */
    function visitSeatMap(state) {
        const out = {};
        seatsOfKind('visit').forEach((x, i) => { const uid = seatUid(state, x.seat); if (uid) out[uid] = i; });
        return out;
    }
    /** 줄을 연구할 수 있나 — 연구소가 지어졌다 */
    const visitLabOpen = state => labLineOpen(state, VISIT_KEY);

    /** 성장 영웅이 어디든 있다 — 로스터 · 대기소 · 밖에서 기다리는 사람 (한 마리만 — hero_design §1 · 2026-11-17 R525) */
    const growthAround = state => state.heroes.some(h => h.tier === 'growth')
        || (state.joins ?? []).some(j => j.hero?.tier === 'growth')
        || Object.values(state.visitHeroes ?? {}).some(c => c?.held && c.hero?.tier === 'growth');
    /**
     * 한 명을 굴린다 (INTERFACE §5-2).
     *   **고블린 판정이 먼저** [2026-11-17 사용자 「일단 수색으로만 얻을 수 있게」 · R525] — 성장 영웅이 어디에도 없으면 `deriveSeed(seed ^ 0x60B2, no)` 1회가
     *   [balance.csv:visit_goblin_pct] 아래일 때 같은 스트림으로 고블린(`goblinHero` — `rollGoblin` 4회)을 내고 끝난다 · 이름은 종류가 정해 안 고친다.
     *   아니면 `deriveSeed(seed ^ 0x5EA7, no)` · **등급 1회 → `rollCandidates(rng, 1, [tier])` 10회 = 11회**(이름 겹침은 그 뒤 `avoidNames` — rng 0) —
     *   판정을 따로 둔 스트림이라 고블린이 아닌 사람은 판정 전과 같다.
     *   이름은 내 영웅 · 칸에 이미 선 사람 · 밖에서 기다리는 사람(2026-11-16)과 겹치지 않게 고친다
     */
    function visitRoll(state, no, at, uid = null) {
        if (!(B.visit_goblin_pct >= 0)) throw new Error(`state: balance.csv 의 visit_goblin_pct 가 없거나 음수다 (${B.visit_goblin_pct})`);
        if (!growthAround(state)) {
            const g = makeRng(seedOf(state, 0x60B2, no));
            if (g() < B.visit_goblin_pct) return goblinHero(g);
        }
        if (!(B.visit_magic_pct >= 0)) throw new Error(`state: balance.csv 의 visit_magic_pct 가 없거나 음수다 (${B.visit_magic_pct})`);
        const rng = makeRng(seedOf(state, 0x5EA7, no));
        // 등급 1회 — 레어 · 매직 · 나머지 일반 (R534 — 횟수는 그대로)
        const u = rng(), P = visitTierPcts(state, at, uid);
        const tier = u < P.rare ? 'rare' : u < P.rare + P.magic ? 'magic' : 'normal';
        const taken = [...state.heroes.map(h => h.name), ...(state.joins ?? []).map(j => j.hero?.name).filter(Boolean),
            ...Object.values(state.visitHeroes ?? {}).map(c => c.hero?.name).filter(Boolean)];
        const [hero] = H.avoidNames(H.rollCandidates(rng, 1, [tier]), taken);
        return hero;
    }
    /** 칸에 한 명 — in-place · 번호는 `counters.join`(출처 무관 — 고용 · 돌려보내기가 번호로 집는다) · `seat` = 선 줄 (R519) */
    function joinPush(state, hero, at, src, seat) {
        state.counters.join = (state.counters.join ?? 0) + 1;
        state.joins = [...(state.joins ?? []), { no: state.counters.join, seat, hero: clone(hero), arrivedAt: at, src }];
        return state.counters.join;
    }
    /** 데려온 뒤 다시 나서는 시계 — `at` 에 나서 `nextAt` 에 돌아온다 · 몇 번째 수색인가가 하나 는다(이야기가 다음 줄기 첫 줄부터 · 2026-11-16 R508) ·
     *  쉬던 시계는 쉬기 시작할 때 이미 하나 늘었으므로 그대로 (R532) */
    const visitTrip = (c, at, nextAt) => ({ nextAt, held: false, from: at, trip: (Number.isInteger(c?.trip) ? c.trip : 0) + (c?.rest ? 0 : 1), ...(Number.isInteger(c?.seat) ? { seat: c.seat } : {}) });
    /** 그 줄이 꽉 차 선술집에서 쉬는 시계 — 나서지 않는다 · `nextAt` = `from` = 쉬기 시작한 시각 · `trip` = 다음에 나설 수색 (2026-11-17 사용자 「칸이 비는 순간 나가야지」 · R532) */
    const visitRest = (c, at, trip) => ({ nextAt: at, held: false, rest: true, from: at, trip, ...(Number.isInteger(c?.seat) ? { seat: c.seat } : {}) });
    /** 데려왔거나 놓은 뒤 — 그 줄에 칸이 남았으면 `at` 에 다시 나서고 꽉 찼으면 쉰다 (R532) */
    const visitNext = (state, uid, c, at) => seatFull(state, c.seat)
        ? visitRest(c, at, (Number.isInteger(c?.trip) ? c.trip : 0) + 1)
        : visitTrip(c, at, at + visitStepMs(state, uid, at));
    /** 영웅 시계를 등록에 맞춘다 — 수색 줄에 등록한 영웅마다 하나 · 등록이 풀리면 지운다(옮기면 처음부터 — 대장간 줄 시계와 같다) ·
     *  새 시계는 **등록 시각**(`labSince`)부터 간격 하나 뒤 · 칸이 찼어도 흐른다 (2026-11-14 · R492 · 2026-11-15) ·
     *  `from` = 이번 수색을 나선 시각 · `trip` = 등록한 뒤 몇 번째 수색(0부터) — 이야기(`visitStory`)만 쓴다 (2026-11-16 R508) */
    function visitSyncClocks(state, now) {
        const cur = state.visitHeroes ?? {}, next = {}, seats = visitSeatMap(state);   // 자리 — 시계에 박는다 (R519)
        for (const uid of kindUids(state, 'visit')) {   // 수색 칸 영웅마다 — 의뢰 칸은 자리만 (R615 D7 · D8)
            if (cur[uid]) { next[uid] = cur[uid].seat === seats[uid] ? cur[uid] : { ...cur[uid], seat: seats[uid] }; continue; }
            const since = state.labSince?.[uid];
            const from = Number.isFinite(since) ? Math.min(since, now) : now;
            // 그 줄이 꽉 찼으면 쉬며 시작한다 — 칸이 비는 정산에 나선다 (R532)
            next[uid] = seatFull(state, seats[uid]) ? visitRest({ seat: seats[uid] }, from, 0)
                : { nextAt: from + visitStepMs(state, uid, from), held: false, from, trip: 0, seat: seats[uid] };
        }
        state.visitHeroes = next;
    }
    /**
     * 정산 — `now` 까지 온 사람을 칸에 세운다 · in-place · **꺼져 있던 시간도 그대로 센다**(상한 = 칸 수).
     *   도착 시각은 시계가 정한 그 시각이다(`arrivedAt` — 정산한 시각이 아니다) · 다음은 도착 시각부터 간격 하나 뒤.
     *   **그 줄이 꽉 차 있으면 나서지 않고 쉰다**(`rest` — 데려온 영웅이 마지막 칸을 채웠거나 꽉 찬 줄에 등록했을 때 · 그 줄에 빈 칸이 생긴 정산의 `now` 에 나선다 ·
     *   2026-11-17 R532). 나간 뒤 그 줄이 찼으면 시간이 다 된 시계는 데려온 영웅을 들고 대기한다(`held` · `nextAt` 은 돌아온 시각 그대로 —
     *   먼저 돌아온 시계가 먼저 들어간다) · **들고 서는 순간 그 영웅을 굴려 `hero` 에 박는다**(돌아온 순서대로 번호 · 들어올 때 다시 굴리지 않는다 —
     *   화면의 「찾았다!」 · 2026-11-16 R507). 대기하던 시계는 칸이 빈 정산의 `now` 에 들어온다 — 칸을 비우는 쪽(`joinHire` · `joinDrop` ·
     *   `labSettle` 의 「대기 칸」 연구 끝)이 비우기 전 · 후에 같은 시각으로 부르므로 그 `now` 가 곧 비운 순간이다 [2026-11-15 사용자].
     *   앱 시계 · 칸을 바꾸는 쪽(`joinAdd` · `joinHire` · `joinDrop` · `labSettle`)이 먼저 부른다 ·
     *   **시계는 수색 줄에 등록한 영웅마다 하나뿐이다** — 아무도 등록 안 했으면 아무도 안 온다(2026-11-15 — ~~영웅 없이 도는 기본 시계~~)
     *   **거르기**(`visitFilterOf` · R534) — 돌아온 순간 굴린 사람이 최저 등급보다 낮으면 버리고 그 시각에 다시 나선다(그 줄이 찼으면 쉰다) · 고블린 · 들고 선 사람은 안 거른다.
     * @returns `{arrived: [no...], held: [uid...], skipped: [uid...]}` — `held` = 이 정산에서 찾은 영웅을 들고 서기 시작한 수색 영웅(화면이 「찾았다!」를 바로 그린다 · 2026-11-16 R508) ·
     *   `skipped` = 거르기로 버리고 다시 나선 수색 영웅(한 영웅이 여러 번 · R534)
     */
    function visitSettle(state, now) {
        const arrived = [], held = [], skipped = [];
        if (!Number.isFinite(now) || !visitLabOpen(state)) return { arrived, held, skipped };
        visitSyncClocks(state, now);   // 시계 — 등록에 맞춘다 (R492)
        // 쉬던 시계는 그 줄에 빈 칸이 있으면 지금 나선다 — 칸을 비우는 쪽이 비운 뒤 같은 now 로 부르므로 비운 그 순간이다 (R532)
        for (const [u, c] of Object.entries(state.visitHeroes ?? {})) {
            if (!c.rest || seatFull(state, c.seat)) continue;
            const step = visitStepMs(state, u, now);
            if (step > 0) state.visitHeroes = { ...state.visitHeroes, [u]: visitTrip(c, now, now + step) };
        }
        // 가장 이른 시계부터 한 명씩 — 동률은 등록 순서 (R492) · **칸은 그 시계 자리의 줄**(R519) — 들고 기다리는 시계는 그 줄이 빌 때만 집는다 · 쉬는 시계는 안 집는다
        for (;;) {
            let key = null, due = Infinity;
            for (const [u, c] of Object.entries(state.visitHeroes ?? {})) {
                if (c.rest || !(c.nextAt <= now) || c.nextAt >= due || (c.held && seatFull(state, c.seat))) continue;
                key = u; due = c.nextAt;
            }
            if (key == null) break;
            const c = state.visitHeroes[key];
            if (seatFull(state, c.seat)) {   // 그 줄이 찼다 — 그 순간 찾은 영웅을 굴려 들고 대기한다(돌아온 순서 · 동률 등록 순서 · 다른 줄이 비어도 안 든다 — R519)
                state.counters.visit = (state.counters.visit ?? 0) + 1;
                const found = visitRoll(state, state.counters.visit, c.nextAt, key);
                // 거른 사람이면 버리고 다시 나선다 — 그 줄이 찼으니 쉰다 (R534 · R532)
                if (visitFiltered(state, found)) { state.visitHeroes = { ...state.visitHeroes, [key]: visitNext(state, key, c, c.nextAt) }; skipped.push(key); continue; }
                state.visitHeroes = { ...state.visitHeroes, [key]: { ...c, held: true, hero: found } };
                held.push(key);
                continue;
            }
            const at = c.held ? now : due;   // 대기하던 영웅은 칸이 빈 지금 들어온다
            const step = visitStepMs(state, key, at);   // 간격은 도착마다 그때의 지점 · 그 영웅으로 잰다 (2026-10-21 · R298 · R492)
            if (!(step > 0)) break;
            let hero = c.held ? c.hero : null;   // 기다리던 영웅 = 들고 선 그 사람(다시 안 굴린다 · 거르지도 않는다)
            if (!hero) {
                state.counters.visit = (state.counters.visit ?? 0) + 1;
                hero = visitRoll(state, state.counters.visit, at, key);
                // 거르기 — 최저 등급보다 낮으면 버리고 그 시각에 바로 다시 나선다 (2026-11-17 사용자 「거르면 바로 나가는거지」 · R534)
                if (visitFiltered(state, hero)) { state.visitHeroes = { ...state.visitHeroes, [key]: visitNext(state, key, c, at) }; skipped.push(key); continue; }
            }
            arrived.push(joinPush(state, hero, at, 'visit', c.seat));
            // 다시 나선다 — 이야기는 첫 줄부터 (R508) · 방금 그 줄 마지막 칸을 채웠으면 쉰다 (R532)
            state.visitHeroes = { ...state.visitHeroes, [key]: visitNext(state, key, c, at) };
        }
        return { arrived, held, skipped };
    }
    /**
     * 화면 상태 한 덩어리 — 상태 불변 · rng 0 · **정산하지 않는다**(앱 시계가 `visitSettle` 을 먼저 부른다).
     * @returns `{open, labOpen, lv, max, hours, perHour, frac, rarePct, magicPct, normalPct, filterOpen, filter, slots, used, full, held, nextAt, remainMs, clocks}` — `open` = `labOpen` = 줄이 열렸다
     *   · `rarePct` · `magicPct` · `normalPct` = 세 등급 확률(합 1 · R534) · `filterOpen` · `filter` = 거르기가 열렸나 · 데려올 최저 등급(R534)
     *   (연구소 + 선술집 영웅 고용 · 「간격」 레벨과 무관 — 2026-11-14) · `held` = 데려온 영웅을 들고 칸을 기다리는 시계 수(2026-11-15 — 그 시계는 `remainMs` 0 · `frac` 1) ·
     *   `hours` = 힘 덤 없는 시계 하나의 간격(지점만) · `perHour` = 시계 전부의 시간당 합(아무도 등록 안 했으면 0) · `frac` · `nextAt` · `remainMs` = **가장 이른 시계**의 것(연구소 게이지 — 2026-11-14 ADR-1121 · 시계가 없으면 0 · null · null) ·
     *   `clocks` = `[{uid, hours, nextAt, remainMs, frac, held, rest, hero}]` — 수색 줄에 등록한 영웅마다(R492 · ~~기본 시계 uid null~~ 2026-11-15) ·
     *   `rest` = 그 줄이 꽉 차 선술집에서 쉰다(`nextAt` · `remainMs` null · `frac` 0 — 가장 이른 시계에서 빠진다 · 2026-11-17 R532) ·
     *   `hero` = 들고 기다리는 찾은 영웅(화면의 「찾았다!」 · 2026-11-16 R507) | null
     */
    function visitState(state, now) {
        const lv = visitLevelOf(state), open = visitLabOpen(state);
        // 시계 — 등록한 영웅마다(등록 순서) · 아직 정산이 안 세운 시계는 등록 시각부터 센 것으로 보인다 (R492) · 쉬는 시계는 시각이 없다 (R532)
        const clockOf = (uid, c) => {
            const step = open ? visitStepMs(state, uid, now) : 0;
            const rest = !!c?.rest;
            const nextAt = c && !rest ? c.nextAt : null;
            const remainMs = nextAt != null ? Math.max(0, nextAt - now) : null;
            return { uid, hours: step / 3600000, nextAt, remainMs, held: !!c?.held, rest, hero: c?.held ? c.hero ?? null : null,
                frac: step > 0 && remainMs != null ? Math.min(1, Math.max(0, 1 - remainMs / step)) : 0, step };
        };
        const seats = visitSeatMap(state);   // 자리 — 정산이 아직 안 박았으면 박을 값 (R519)
        const clocks = !open ? [] : kindUids(state, 'visit').map(uid => {
            const c = state.visitHeroes?.[uid], since = state.labSince?.[uid];
            // 정산 전 새 등록 — 그 줄이 꽉 찼으면 쉬는 것으로 보인다(정산이 그렇게 세운다 · R532)
            const pre = !Number.isFinite(since) ? null : seatFull(state, seats[uid]) ? { rest: true } : { nextAt: since + visitStepMs(state, uid, since), held: false };
            return { ...clockOf(uid, c ?? pre), seat: seats[uid] };
        });
        const soon = clocks.filter(c => c.remainMs != null).sort((a, b) => a.remainMs - b.remainMs)[0] ?? null;
        const P = open ? visitTierPcts(state, now) : { rare: 0, magic: 0, normal: 0 };   // 세 등급 확률 (R534)
        return {
            open, labOpen: open, lv, max: labNodeRow(VISIT_KEY, 'interval')?.max ?? 0,
            hours: open ? visitStepMs(state, null, now) / 3600000 : B.visit_hours,
            perHour: clocks.reduce((a, c) => a + (c.step > 0 ? 3600000 / c.step : 0), 0),
            frac: soon ? soon.frac : 0,
            rarePct: P.rare, magicPct: P.magic, normalPct: P.normal,
            filterOpen: visitFilterOpen(state), filter: visitFilterOf(state),   // 거르기 (R534)
            slots: joinSlots(state), used: joinUsed(state), full: joinFull(state),
            held: clocks.filter(c => c.held).length, nextAt: soon?.nextAt ?? null, remainMs: soon?.remainMs ?? null,
            clocks: clocks.map(({ step, ...c }) => c),
        };
    }
    // ~~visitLevelInfo · visitLevelUp~~ — 2026-10-21 퇴역(R298) · 수색 줄의 레벨이 지점으로 바뀌었다 → labState(지점 레벨은 늘 0 — 연구 걷음 · R618)

    /* ── 연구소 칸 등록 [신설 2026-10-21 사용자 「연구소 내에서 뭐하는지가 나와야해」 · GAME_DESIGN §9 10-21 · INTERFACE §2-7 ·
       **개정 2026-11-30 · R615 · PLAN_lab_seats D1 ~ D5 — 줄 → 칸**] ──
       영웅을 칸(`lab_seat.csv`)에 **앉힌다** — `labReg = {uid: 칸 id}` · 한 영웅은 한 칸 · 한 칸에 한 영웅 · **연구소에 들어갈 수 있는 수 = `limitsOf.labHeroes`**(연구소 랭크 — D3) ·
       ~~줄마다 `B.lab_seats` · 효과 = 그 줄 등록 영웅 능력치 합의 단계(R612)~~ — 산출은 칸이 정한다(`seatShare` · 칸마다 하는 일 — D6 ~ D8) ·
       **편성 · 원정 · 탐험 · 전직과 겸직**이라 `heroBusy` 와 서로 안 본다. ~~영웅 배치(자리 · 담당 능력치 효율)~~(2026-10-18 걷음)과 다르다 — 붙잡지 않는다.
       앉은 시각(`labSince`)에서 수색 · 대장간 시계가 선다(~~숙련~~ R612) */
    /** 그 칸에 앉은 영웅 — 로스터에 있는 영웅만 · 없으면 null */
    const seatUid = (state, seat) => state.heroes.find(h => state.labReg?.[h.uid] === seat)?.uid ?? null;
    /** 그 영웅이 앉은 칸 id — 표에 없는 칸이면 null (INTERFACE §2-7 `labSeatOf`) */
    const labSeatOf = (state, uid) => (seatRow(state.labReg?.[uid]) ? state.labReg[uid] : null);
    /** 그 영웅이 앉은 칸의 줄 — 뜻 그대로(R615 — 칸에서 읽는다) */
    const labRegOf = (state, uid) => seatRow(labSeatOf(state, uid))?.line ?? null;
    /** 그 줄 칸에 앉은 영웅 — **칸 순서**(R615 — ~~로스터 순서~~) · 자리만인 칸도 든다 */
    const labRegList = (state, line) => lineSeats(line).map(x => seatUid(state, x.seat)).filter(Boolean);
    /** 그 일을 하는 칸에 앉은 영웅 — 칸 순서 (생산 · 시계가 읽는다) */
    const kindUids = (state, kind) => seatsOfKind(kind).map(x => seatUid(state, x.seat)).filter(Boolean);
    /** 연구소 인원 상한 · 지금 앉은 수 (D3 · D5) */
    const labHeroCap = state => limitsOf(state).labHeroes;
    const labSeated = state => state.heroes.filter(h => labSeatOf(state, h.uid)).length;
    /** 칸을 옮긴 영웅의 시계를 지운다 — 칸을 옮기면 처음부터(같은 줄 안도 · 찾아 들고 있던 영웅도 사라진다 — `labRegLoss`) · 훈련 carry 는 둔다(본인 경험치 · 다음 정산이 칸에 맞춘다) */
    function labSeatReset(state, uid) {
        if (state.visitHeroes?.[uid]) { const { [uid]: _, ...rest } = state.visitHeroes; state.visitHeroes = rest; }
        if (state.labForge?.clocks?.[uid]) delete state.labForge.clocks[uid];
    }
    /**
     * 칸에 앉힌다 — in-place · 먼저 정산 · rng 0 (PLAN_lab_seats D4 · D5 · §3 · INTERFACE §2-7).
     *   `target` = 칸 id · **줄 id 면 그 줄의 첫 빈 칸**(`ord` 순 · 그 영웅이 이미 그 줄이면 그대로) — 칸 id 가 줄 id 와 같으면(도박장) 칸으로 읽는다.
     *   빈 칸 = 앉힌다(앉아 있던 칸에서 옮긴다) · 찬 칸 = 이 영웅이 앉아 있었으면 맞바꾸고(`swap`) 아니면 그 칸 영웅이 빠진다(`out`) · 같은 칸이면 그대로.
     *   거절 `missing` → `locked`(그 칸의 줄이 안 열렸다) → `full`(줄 id 인데 빈 칸이 없다) → `cap`(안 앉은 영웅을 빈 칸에 넣는데 앉은 수가 상한)
     * @returns `{ok: true, seat, out: uid | null, swap: uid | null}` | `{ok: false, err}`
     */
    function labRegister(state, uid, target, now) {
        if (Number.isFinite(now)) labSettle(state, now);
        const asSeat = seatRow(target);
        const line = asSeat ? asSeat.line : LAB_LINES.includes(target) ? target : null;
        if (!heroById(state, uid) || !line) return { ok: false, err: 'missing' };
        if (!labLineOpen(state, line)) return { ok: false, err: 'locked' };
        const from = labSeatOf(state, uid);
        let seat = asSeat?.seat ?? null;
        if (!seat) {   // 줄 id — 이미 그 줄이면 그대로 · 아니면 첫 빈 칸
            if (labRegOf(state, uid) === line) return { ok: true, seat: from, out: null, swap: null };
            seat = lineSeats(line).find(x => !seatUid(state, x.seat))?.seat ?? null;
            if (!seat) return { ok: false, err: 'full' };
        }
        if (from === seat) return { ok: true, seat, out: null, swap: null };
        const occ = seatUid(state, seat);
        if (!from && !occ && labSeated(state) >= labHeroCap(state)) return { ok: false, err: 'cap' };
        const at = Number.isFinite(now) ? now : state.savedAt;
        const reg = { ...(state.labReg ?? {}) }, since = { ...(state.labSince ?? {}) };
        let out = null, swap = null;
        if (occ && from) { reg[occ] = from; since[occ] = at; swap = occ; }   // 맞바꾸기 — 그 칸 영웅이 이 영웅의 옛 칸으로
        else if (occ) { delete reg[occ]; delete since[occ]; out = occ; }     // 빠짐 — 띠에서 온 영웅이 찬 칸에
        reg[uid] = seat;
        since[uid] = at;
        state.labReg = reg;
        state.labSince = since;
        for (const u of [uid, occ]) if (u) labSeatReset(state, u);
        return { ok: true, seat, out, swap };
    }
    /**
     * 그 영웅이 지금 줄을 떠나면(다른 줄로 옮기기 · 해제) **잃는 것** — 상태 불변 · rng 0 · 화면의 확인 창이 읽는다 (SCREEN_DESIGN §8 · 2026-11-14 · R493).
     * @returns `{line, visitMs, held}` | null(등록 안 함) — ~~`skill` 숙련이 찬 비율~~(2026-11-29 · R612 — 숙련이 없어졌다) ·
     *   `visitMs` = 수색 줄이면 그 영웅 시계가 흘러온 시간(ms · 데려와 대기 중이면 간격 하나 · 옮기면 사라진다 — R492) · 다른 줄은 0 ·
     *   `held` = 그 영웅이 찾아 들고 기다리던 영웅(옮기면 사라진다 · 2026-11-16 R507) | null
     */
    function labRegLoss(state, uid, now) {
        const line = labRegOf(state, uid);
        if (!line) return null;
        let visitMs = 0, held = null;
        if (line === VISIT_KEY) {
            const c = visitState(state, now).clocks.find(x => x.uid === uid);
            if (c && c.remainMs != null) visitMs = Math.max(0, c.hours * 3600000 - c.remainMs);
            held = c?.hero ?? null;   // 찾아 들고 기다리던 영웅 — 떠나면 사라진다 (2026-11-16 · R507)
        }
        return { line, visitMs, held };
    }
    /** 등록을 푼다 — in-place · 먼저 정산 · 등록 안 한 영웅이면 `missing` */
    function labUnregister(state, uid, now) {
        if (Number.isFinite(now)) labSettle(state, now);
        if (!labRegOf(state, uid)) return { ok: false, err: 'missing' };
        const { [uid]: _, ...rest } = state.labReg;
        state.labReg = rest;
        const { [uid]: __, ...since } = state.labSince ?? {};
        state.labSince = since;
        return { ok: true };
    }

    /* ── 수색 칸 — 시간으로 온 영웅 · 탐험 마차에서 이긴 적 영웅이 나눠 쓴다 [신설 2026-10-09 가입 희망 · 2026-10-19 수색 · base_expedition §2-4 · INTERFACE §2-7] ──
       창구는 선술집 하나라 마차도 영웅을 바로 들이지 않고 여기로 보낸다. **영웅 개체를 통째로 박는다** · 칸 `tavern_join_slots`.
       **떠나지 않는다**(~~`tavern_join_hours` 뒤 떠난다~~ 2026-10-19 사용자 「누가 왔던지 돌려보낼 때까지 남는 걸로」) — 고용하거나 돌려보낼 때까지 남는다.
       칸을 바꾸는 쪽(`joinAdd` · `joinHire` · `joinDrop`)은 **먼저 정산한다** · 칸을 비우는 쪽은 비운 뒤 같은 시각으로 한 번 더 정산한다(대기하던 영웅이 그 순간 들어온다 · 2026-11-15) */
    /** 지금 고용하면 나올 거절 — 명단 고용과 같은 둘(⚠ 고용비는 일단 명단과 같다 · 기획 §10 ⑦) */
    const joinErr = state => state.heroes.length >= limitsOf(state).roster ? 'roster'
        : state.resources.gold < B.tavern_hire_cost ? 'gold' : null;
    /** 화면 상태 한 덩어리 — `list` 는 도착 순 · rng 0 · 아무것도 안 바꾼다(정산도 안 한다) */
    function joinState(state, now) {
        return {
            open: hasFeature(state, 'lab_visit'), slots: joinSlots(state), locked: joinLocked(state), cost: B.tavern_hire_cost,   // 칸 = 수색 줄과 같은 문 (R519)
            rows: joinRows(state), seatCap: Array.from({ length: joinRows(state) }, (_, s) => seatCap(state, s)), seatLocked: seatLocked(state),
            list: (state.joins ?? []).map(j => ({ no: j.no, seat: j.seat, hero: j.hero, arrivedAt: j.arrivedAt, src: j.src })),
            err: joinErr(state),
        };
    }
    /**
     * 칸에 영웅이 온다 — **부르는 쪽은 탐험 마차의 승리다**(⚠ 아직 없다 · 지금은 개발 경로뿐 · DEV_PLAN R232) · 시간으로 오는 사람은 `visitSettle` 이 세운다.
     *   먼저 정산한다 · 칸이 차 있으면 `full` — 조용히 버리지 않는다(찼을 때의 규칙은 기획 미정 · §10 ⑥) · rng 0 · 시계는 안 건드린다(나간 시계는 그대로 돌고 돌아와 그 줄이 찼으면 대기 · 2026-11-15)
     */
    function joinAdd(state, hero, now, src = 'caravan') {
        visitSettle(state, now);
        const seat = seatFree(state);   // 열린 칸이 남은 가장 위 줄 — 마차 영웅이 들 줄은 마차를 만들 때 정한다 (R519)
        if (seat < 0) return { ok: false, err: 'full' };
        const no = joinPush(state, hero, now, JOIN_SRC.includes(src) ? src : 'caravan', seat);
        return { ok: true, no };
    }
    /**
     * 고용 — **번호로 고른다**(자리 순서는 누가 빠지면 밀린다 — 화면이 그린 줄과 고용하는 줄이 갈리지 않게).
     *   거절 순서 `unbuilt` → `missing`(이미 고용했거나 돌려보냈다) → `roster` → `gold` · 명단 고용과 같은 시작 장비 한 벌(영웅 번호 스트림) · 칸이 비면 대기하던 영웅이 지금 들어온다
     */
    function joinHire(state, no, now) {
        if (!hasFeature(state, 'lab_visit')) return { ok: false, err: 'unbuilt' };   // 수색 줄과 같은 문 — 선술집 r3 (R519)
        visitSettle(state, now);
        const j = (state.joins ?? []).find(x => x.no === no);
        if (!j) return { ok: false, err: 'missing' };
        const err = joinErr(state);
        if (err) return { ok: false, err };
        state.resources.gold -= B.tavern_hire_cost;
        const h = addHero(state, clone(j.hero));
        equipStarter(state, h, recruitRng(state));
        state.joins = state.joins.filter(x => x !== j);
        visitSettle(state, now);   // 대기하던 영웅이 비운 이 순간 들어온다 (2026-11-15)
        commissionNote(state, 'hire', {});   // 의뢰 「영웅 고용」 — 수색 칸 (R513)
        return { ok: true, hero: h };
    }
    /**
     * 돌려보내기 — 누구든 · 언제든 · 무료 [2026-10-19 사용자]. **이 문이 없으면 칸이 다 찼을 때 영원히 막힌다**(떠나지 않으므로).
     *   대기하던 영웅이 있으면 비운 순간 들어오고 · 없으면 다음 사람은 시계대로 온다 · rng 0 · 거절 `missing`
     */
    function joinDrop(state, no, now) {
        visitSettle(state, now);
        const j = (state.joins ?? []).find(x => x.no === no);
        if (!j) return { ok: false, err: 'missing' };
        state.joins = state.joins.filter(x => x !== j);
        visitSettle(state, now);   // 대기하던 영웅이 비운 이 순간 들어온다 (2026-11-15)
        return { ok: true };
    }
    /* ── 밖에서 기다리는 찾은 영웅 [신설 2026-11-16 · R507 · SCREEN_DESIGN §8-1 · ADR-1201] ──
       대기소가 다 차 수색 영웅의 시계가 찾은 영웅을 들고 섰을 때(`visitHeroes[uid].held` · `.hero`) — 대기소를 거치지 않고 고용하거나(`visitHire`) 놓는다(`visitDrop`).
       어느 쪽이든 그 수색 영웅은 그 줄에 빈 칸이 있으면 **지금 다시 나가고**(다음 = now + 그 영웅의 간격) 꽉 찼으면 **쉰다**(R532) */
    const visitHeldOf = (state, uid) => { const c = state.visitHeroes?.[uid]; return c?.held && c.hero ? c : null; };
    const visitSendOut = (state, uid, now) => { state.visitHeroes = { ...state.visitHeroes, [uid]: visitNext(state, uid, state.visitHeroes?.[uid], now) }; };
    /** 밖에서 고용 — 거절 `unbuilt` → `missing` → `roster` → `gold` · 먼저 정산 · 고용비 · 시작 장비 한 벌(칸 고용과 같다) */
    function visitHire(state, uid, now) {
        if (!hasFeature(state, 'lab_visit')) return { ok: false, err: 'unbuilt' };   // 수색 줄과 같은 문 (R519)
        visitSettle(state, now);
        const c = visitHeldOf(state, uid);
        if (!c) return { ok: false, err: 'missing' };
        const err = joinErr(state);
        if (err) return { ok: false, err };
        state.resources.gold -= B.tavern_hire_cost;
        const h = addHero(state, clone(c.hero));
        equipStarter(state, h, recruitRng(state));
        visitSendOut(state, uid, now);
        commissionNote(state, 'hire', {});   // 의뢰 「영웅 고용」 — 밖에서 기다리던 영웅 (R513)
        return { ok: true, hero: h };
    }
    /** 무시 — 들고 있던 영웅을 놓는다 · 무료 · rng 0 · 먼저 정산 · 거절 `missing` */
    function visitDrop(state, uid, now) {
        visitSettle(state, now);
        if (!visitHeldOf(state, uid)) return { ok: false, err: 'missing' };
        visitSendOut(state, uid, now);
        return { ok: true };
    }

    /* ── 탐험 판 — 표 한 장 + 편성 하나 = 끝이 있는 전투 판 [개정 2026-11-26 · R590 · PLAN_explore_rework · base_expedition §3-1 · INTERFACE §2-7 「탐험 판」] ──
       표(`exploreTickets` — 계정 재고 · 가방 칸을 안 먹는다)를 한 장 넣어 편성 하나를 보낸다(D6 · D14). 판 = 보낼 때의 시드로 정한 **단계 목록**(이동 · 전투 · 이벤트 — `explorePlan`) ·
       처치 보상은 판에 모았다가(`bank`) **끝까지 깨면** 등급 배수를 곱해 한꺼번에 준다(D1) · 지면 · 부르면 모은 것 · 표를 다 잃는다(D16).
       판은 편성 자리 `exploreRuns[no − 1]` 에 산다(부대 자리 `runs` 와 같은 색인 · 편성 하나 = 원정이든 탐험이든 한 판 · 둘을 합쳐 `limitsOf.expeditions` · D14) ·
       전투 단계는 원정과 같은 엔진 핸들(`exploreFight` → `stepRun`)을 화면이 재생 시각으로 민다 · 핸들은 세이브에 안 든다 —
       다시 켜면 그 판을 화면 없이 끝까지 계산해 결과만 준다(하던 전투는 처음부터 · `exploreFinish` · D17) ·
       탐험 전투는 스테이지 클리어 기록 · 원정 판 장부 · 반복 칸 · 원정 리포트 · 표 드롭을 안 건드린다 · 도감 · 의뢰 처치는 센다 */
    /** 지점 어휘 — **이 순서가 지점 목록 순서**다 (INTERFACE §5-3) */
    const EXPLORE_SPOTS = ['cave', 'ruins', 'caravan'];
    /** 지점마다 여는 켜기 — 동굴은 탐험 r1 · 상단 의뢰 r2 · 폐허 r3 (2026-11-24 · R571 · INTERFACE §5-3) */
    const EXPLORE_SPOT_FEATURE = { cave: 'explore', ruins: 'explore_ruins', caravan: 'explore_caravan' };
    const spotBuilt = (state, spot) => hasFeature(state, EXPLORE_SPOT_FEATURE[spot]);
    /** **실제로 지은** 랭크가 연 지점 — 첫 표만 본다(관리자 모드의 「다 연 판」이 첫 표를 미리 쓰지 않게) */
    const spotBuiltReal = (state, spot) => CN.opened(state.buildings ?? CN.startRanks()).features.includes(EXPLORE_SPOT_FEATURE[spot]);
    /** 탐험 굴림 솔트 — 판(계획) · 전투 · 습격 팀 · 전리품 · 지급 · 표 드롭 (INTERFACE §5-1 · R590 — ~~0xE7A1 결과 · 0xE7A2 이야기~~ 걷음) */
    const EX_PLAN_SALT = 0xE7A3, EX_FIGHT_SALT = 0xE7A4, EX_KIT_SALT = 0xE7A5, EX_LOOT_SALT = 0xE7A6, EX_GRANT_SALT = 0xE7A7, EX_TICKET_SALT = 0xE7A8, EX_MAP_SALT = 0xE7A9;
    /** 폐허 이벤트 어휘 — 코드가 아는 것 · 표(`explore_ruins_event.csv`)는 가중만 든다 · 셋은 전투(몬스터 · 함정 · 드문 만남) (INTERFACE §5-3) */
    const EX_RUINS_KINDS = ['monster', 'trap', 'item', 'rare_encounter', 'empty'];
    const EX_RUINS_FIGHT = { monster: 'monster', trap: 'trap', rare_encounter: 'rare' };
    /** 표 등급 — `explore_grade.csv` 행 순서 · **첫 행 = 일반**(첫 표 · 옛 탐험 환급) · 로드 때 검증한다 */
    const EX_GRADES = (() => {
        const bad = why => { throw new Error(`explore_grade: ${why}`); };
        const nat = v => Number.isInteger(v) && v >= 0;
        const rows = (deps.exploreGrades ?? []).map(r => ({ id: r.grade_id, weight: r.weight, eliteRounds: r.cave_extra_elite_rounds, raids: r.caravan_raids,
            events: r.ruins_events, reward: r.reward_mult, special: r.special_mult }));
        if (!rows.length) bad('행이 없다');
        const seen = new Set();
        for (const g of rows) {
            if (!g.id || typeof g.id !== 'string' || g.id.includes('|') || seen.has(g.id)) bad(`grade_id '${g.id}'`);
            seen.add(g.id);
            if (!(Number.isFinite(g.weight) && g.weight >= 0)) bad(`${g.id} — weight '${g.weight}'`);
            if (!nat(g.eliteRounds) || !nat(g.raids) || !nat(g.events)) bad(`${g.id} — 길이(cave_extra_elite_rounds · caravan_raids · ruins_events)는 0 이상 정수`);
            if (!(Number.isFinite(g.reward) && g.reward > 0) || !(Number.isFinite(g.special) && g.special >= 0)) bad(`${g.id} — reward_mult > 0 · special_mult ≥ 0`);
        }
        if (!(rows.reduce((a, g) => a + g.weight, 0) > 0)) bad('weight 합이 0');
        return rows;
    })();
    /** 폐허 이벤트 가중 — `explore_ruins_event.csv` 행 순서 = 굴림 순서 · 모르는 종류 · 겹친 종류 · 합 0 이면 throw */
    const EX_RUINS = (() => {
        const bad = why => { throw new Error(`explore_ruins_event: ${why}`); };
        const rows = (deps.exploreRuinsEvents ?? []).map(r => ({ id: r.event_id, weight: r.weight }));
        if (!rows.length) bad('행이 없다');
        const seen = new Set();
        for (const e of rows) {
            if (!EX_RUINS_KINDS.includes(e.id) || seen.has(e.id)) bad(`event_id '${e.id}'`);
            seen.add(e.id);
            if (!(Number.isFinite(e.weight) && e.weight >= 0)) bad(`${e.id} — weight '${e.weight}'`);
        }
        if (!(rows.reduce((a, e) => a + e.weight, 0) > 0)) bad('weight 합이 0');
        return rows;
    })();
    /** 결투장 — 상단 의뢰 습격 팀(`arena.rollKit`) · 조립이 결투장을 이 시스템 뒤에 세워 늦게 읽는다(`deps.arena` = 함수 또는 시스템) */
    const arenaSys = () => (typeof deps.arena === 'function' ? deps.arena() : deps.arena) ?? null;
    /** 가중 한 번 — 언제나 1회 소비 · 합이 0 이면 균등 */
    const pickWeight = (rng, weights) => {
        const total = weights.reduce((s, w) => s + w, 0), r = rng();
        if (!(total > 0)) return Math.floor(r * weights.length);
        let x = r * total;
        for (let i = 0; i < weights.length; i++) { x -= weights[i]; if (x < 0) return i; }
        return weights.length - 1;
    };
    /** 탐험이 서는 장 — 레벨대가 선 장(`stage.csv` 가 가진 장) 순 */
    const exploreChapters = chapterBands.map(b => b.band);
    /** 모든 지점이 같은 장·난이도·등급의 탐험권 잔액을 사용한다. */
    const ticketKey = (chapter, diff, grade) => `${chapter}|${diff}|${grade}`;
    function ticketParse(key) {
        const parts = typeof key === 'string' ? key.split('|') : [];
        if (parts.length !== 3) return null;
        const [ch, diff, grade] = parts, chapter = Number(ch);
        if (!exploreChapters.includes(chapter) || String(chapter) !== ch || !includesChapter(diff, chapter) || !EX_GRADES.some(g => g.id === grade)) return null;
        return { chapter, diff, grade };
    }
    const gradeOf = id => EX_GRADES.find(g => g.id === id) ?? EX_GRADES[0];
    /** 표 재고에 `n` 장 — 모르는 키 · 1 미만이면 false · in-place · rng 0 (첫 표 · 드롭 · 이관 · 개발 손잡이가 같이 쓴다) */
    function exploreAddTickets(state, key, n = 1) {
        if (!ticketParse(key) || !(Number.isInteger(n) && n >= 1)) return false;
        state.exploreTickets = state.exploreTickets && typeof state.exploreTickets === 'object' ? state.exploreTickets : {};
        state.exploreTickets[key] = (state.exploreTickets[key] ?? 0) + n;
        return true;
    }
    const ticketsOf = (state, key) => state.exploreTickets?.[key] ?? 0;
    const takeTicket = (state, key) => {
        const left = ticketsOf(state, key) - 1;
        if (left > 0) state.exploreTickets[key] = left; else delete state.exploreTickets[key];
    };
    /** 그 장의 장소 — `stage_num` < `[balance.csv:stages_per_chapter]`(챕터보스 장소 앞 · 장소 1 ~ 4) · 장소 번호 순 · 장소마다 칸 번호 순 칸 id 배열 */
    const placesOf = (() => {
        const memo = new Map();
        return ch => {
            if (!memo.has(ch)) {
                const by = new Map();
                for (const id of deps.stageOrder ?? []) {
                    const st = deps.stages[id];
                    if (st.chapter !== ch || !(st.stage_num < B.stages_per_chapter)) continue;
                    if (!by.has(st.stage_num)) by.set(st.stage_num, []);
                    by.get(st.stage_num).push(id);
                }
                memo.set(ch, [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, ids]) => ids.slice().sort((a, b) => deps.stages[a].cell - deps.stages[b].cell)));
            }
            return memo.get(ch);
        };
    })();
    /** 장소의 칸 `n`(1 · 2 · 3) — 없으면 그 장소의 마지막 칸 */
    const cellOf = (cells, n) => cells.find(id => deps.stages[id].cell === n) ?? cells.at(-1);
    /** 그 장의 도감 VI 몬스터(???) — `stage_num` = `[balance.csv:stages_per_chapter]` + 1 · 여럿이면 번호가 가장 작은 것 · 없으면 null (지금 데이터 = 1장 둘라한) */
    const unknownOf = ch => Object.entries(deps.monsters ?? {}).filter(([, m]) => m.chapter === ch && m.stage_num === B.stages_per_chapter + 1)
        .map(([id]) => Number(id)).sort((a, b) => a - b)[0] ?? null;
    const EX_HOUR_MS = 60 * 60 * 1000;
    const exHour = at => Math.floor(at / EX_HOUR_MS);
    function exploreRotation(state, at) {
        const hour = exHour(at);
        if (state.exploreRotation?.hour === hour) return state.exploreRotation;
        const rng = makeRng(seedOf(state, EX_MAP_SALT, hour));
        const rotation = { hour, offer: null };
        if (rng() >= B.explore_hourly_chance) return rotation;
        const chapters = exploreChapters.filter(ch => chapterOpen(state, ch));
        const choices = EXPLORE_SPOTS.filter(spot => spotBuilt(state, spot)).map(spot => ({
            spot, chapters: chapters.filter(ch => spot !== 'cave' || unknownOf(ch) != null),
        })).filter(choice => choice.chapters.length);
        if (choices.length) {
            const choice = choices[Math.floor(rng() * choices.length)];
            const chapter = choice.chapters[Math.floor(rng() * choice.chapters.length)];
            rotation.offer = { hour, chapter, spot: choice.spot, mult: B.explore_hourly_special_mult };
        }
        return rotation;
    }
    // 한 번 지도에 공개한 제안은 같은 시각대에 건물이나 챕터를 열어도 유지한다.
    function exploreRefresh(state, at) {
        if (!hasFeature(state, 'explore') || state.exploreRotation?.hour === exHour(at)) return false;
        state.exploreRotation = exploreRotation(state, at);
        return true;
    }
    const exSpecial = x => gradeOf(x.grade).special * (x.offer?.mult ?? 1);
    /** 그 장 · 그 단의 칸 레벨 범위 `{lo, hi}` — 폐허 물건의 아이템 레벨 · 감사인사 재료 단계가 읽는다 */
    const chapterLevels = (ch, diff) => {
        const lv = (deps.stageOrder ?? []).filter(id => deps.stages[id].chapter === ch).map(id => stageLevel(id, diff));
        return lv.length ? { lo: Math.min(...lv), hi: Math.max(...lv) } : { lo: 1, hi: 1 };
    };

    /**
     * 판의 단계 목록 — **저장하지 않는다.** `seedOf(state, 0xE7A3, x.no)` 와 표(지점 · 장 · 단 · 등급)가 매번 같은 판을 낸다 (INTERFACE §5-2 `state.explorePlan`).
     *   `{kind:'move', ms}` 이동 · `{kind:'fight', fight, stageId, level, bossId?}` 전투(`fight` = `stage` 칸 · `elite` 덧붙은 정예 라운드 · `raid` 습격 · `monster` · `trap` · `rare`) ·
     *   `{kind:'event', event}` 전투 없는 이벤트(`item` · `empty`)
     */
    function explorePlan(state, x) {
        const g = gradeOf(x.grade), rng = makeRng(seedOf(state, EX_PLAN_SALT, x.no));
        const places = placesOf(x.chapter);
        const placeAt = () => { const r = rng(); return places.length ? places[Math.floor(r * places.length)] : null; };   // 언제나 1회
        const steps = [];
        if (x.spot === 'cave') {
            // 동굴 = 원정 장소 하나의 칸 I · II · III 그대로(11-24) + 칸 III 뒤 그 칸의 정예 라운드(등급) · ??? = 칸 III 스테이지보스 자리 (D8)
            const cells = placeAt() ?? [];
            const roll = rng();
            const vi = unknownOf(x.chapter);
            const unknown = vi != null && roll < Math.min(1, B.explore_cave_unknown_pct * exSpecial(x)) ? vi : null;
            const last = cells.at(-1);
            for (const id of cells) steps.push({ kind: 'fight', fight: 'stage', stageId: id, level: stageLevel(id, x.diff), ...(unknown != null && id === last ? { bossId: unknown } : {}) });
            for (let i = 0; last != null && i < g.eliteRounds; i++) steps.push({ kind: 'fight', fight: 'elite', stageId: last, level: stageLevel(last, x.diff) });
        } else if (x.spot === 'caravan') {
            // 상단 의뢰 = [이동, 습격, …, 이동] — 습격 i 는 구간 i 안의 시드 자리(u_i) · 마지막 구간은 습격 없이 끝까지 (D9)
            const L = Math.max(0, B.explore_caravan_leg_sec) * 1000;
            let carry = 0;
            for (let i = 1; i <= g.raids; i++) {
                const cells = placeAt(), u = rng();
                const iii = cells ? cells.at(-1) : null;
                const base = iii != null ? stageLevel(iii, x.diff) : 1;
                const level = i === g.raids ? Math.min(B.hero_level_cap, base + B.explore_caravan_last_lv_plus) : base;
                steps.push({ kind: 'move', ms: Math.round(carry + u * L) });
                steps.push({ kind: 'fight', fight: 'raid', stageId: null, level });
                carry = (1 - u) * L;
            }
            steps.push({ kind: 'move', ms: Math.round(carry + L) });
        } else if (x.spot === 'ruins') {
            // 폐허 = [이동, 이벤트, …, 이동] — 이벤트마다 종류 1(드문 만남 × special_mult) → 장소 1 (D12)
            const L = Math.max(0, B.explore_ruins_leg_sec) * 1000;
            const w = EX_RUINS.map(e => e.weight * (e.id === 'rare_encounter' ? exSpecial(x) : 1));
            for (let i = 1; i <= g.events; i++) {
                steps.push({ kind: 'move', ms: L });
                const ev = EX_RUINS[pickWeight(rng, w)].id;
                const cells = placeAt();
                const fight = EX_RUINS_FIGHT[ev];
                if (fight && cells) {
                    const id = fight === 'rare' ? cells.at(-1) : cellOf(cells, 2);
                    steps.push({ kind: 'fight', fight, stageId: id, level: stageLevel(id, x.diff) });
                } else steps.push({ kind: 'event', event: fight ? 'empty' : ev });
            }
            steps.push({ kind: 'move', ms: L });
        }
        return steps;
    }

    const exRunAt = (state, no) => (Number.isInteger(no) && no >= 1 ? state.exploreRuns?.[no - 1] ?? null : null);
    const exploreList = state => (state.exploreRuns ?? []).filter(Boolean);
    /** 그 영웅이 나가 있는 탐험 판 — 없으면 null (`heroBusy` 의 `'explore'`) */
    const exploreOf = (state, uid) => exploreList(state).find(x => x.squad?.party?.includes(uid)) ?? null;
    /** 그 편성이 나가 있는 탐험 판 — 없으면 null · **명단이 잠긴다**(`toggleParty`) · 편성 고르개의 「탐험 중」(`presetState`) */
    const exploreOfPreset = (state, no) => exRunAt(state, no);
    /** 탐험 판이 도는 편성 번호 — 오름차순 */
    const exploreNos = state => (state.exploreRuns ?? []).map((x, i) => (x ? i + 1 : 0)).filter(Boolean);
    /** 나가 있는 편성 = 원정(칸 사이 포함) ∪ 탐험 — 둘을 합쳐 `limitsOf.expeditions` 를 함께 쓴다 (D14) */
    const busyNos = state => [...new Set([...runningNos(state), ...exploreNos(state)])].sort((a, b) => a - b);
    const emptyBank = () => ({ gold: 0, xp: {}, items: [], books: [], cards: [] });

    /**
     * 그 편성을 탐험에 보내면 나올 거절 — **표와 무관한 편성 쪽 판정** [2026-10-10 · R234 · 개정 R590]. 순서가 계약이다 (INTERFACE §2-7):
     * 없는 편성 `missing` → 빈 편성 `noParty` → **원정에 나간 편성**(칸 사이 포함) · 다른 부대에서 싸우는 편성원 `running`(철수가 먼저다 · GAME_DESIGN §1-1)
     * → 그 편성 · 편성원이 이미 탐험 중 `exploring` → `advancing` → 나가 있는 편성이 상한만큼 `full`(원정 + 탐험 · D14)
     */
    function squadErr(state, no) {
        const p = presetAt(state, no);
        if (!p) return 'missing';
        if (!p.party.length) return 'noParty';
        if (runningNos(state).includes(no) || p.party.some(uid => heroBusy(state, uid) === 'run')) return 'running';
        if (exploreOfPreset(state, no) || p.party.some(uid => heroBusy(state, uid) === 'explore')) return 'exploring';
        if (p.party.some(uid => heroBusy(state, uid) === 'advance')) return 'advancing';
        if (busyNos(state).filter(n => n !== no).length >= limitsOf(state).expeditions) return 'full';
        return null;
    }

    /** 보내면 나올 거절 — `exploreSend` 와 화면(보내기 버튼)이 이 하나를 읽는다 · 탐험 r1 `unbuilt` → 모르는 표 `missing` → 그 지점 랭크 전 `unbuilt` → 표 없음 `noTicket` → 편성(`squadErr`) (INTERFACE §2-7) */
    function exploreErr(state, key, spot, no, now, offerHour) {
        if (!hasFeature(state, 'explore')) return 'unbuilt';
        const t = ticketParse(key);
        if (!t || !EXPLORE_SPOTS.includes(spot)) return 'missing';
        if (!spotBuilt(state, spot)) return 'unbuilt';
        if (offerHour != null) {
            const offer = exploreRotation(state, now).offer;
            if (!offer || offer.hour !== offerHour || offer.spot !== spot || offer.chapter !== t.chapter) return 'expired';
        }
        if (ticketsOf(state, key) < 1) return 'noTicket';
        return squadErr(state, no);
    }

    /** 판 하나를 연다 — 표 한 장을 쓰고 **보내는 순간의 편성을 떠 간다**(`squad` — 사람 · 진형 · 물약 칸 · 기준 · 카드 칸 · 원정 `departRun` 과 같은 문법) · 판정은 부른 쪽이 했다 */
    function exStart(state, key, spot, no, now, opts) {
        const t = ticketParse(key), p = presetAt(state, no);
        takeTicket(state, key);
        state.counters.explore = (state.counters.explore ?? 0) + 1;
        const squad = { party: p.party.slice(), formation: clone(p.formation ?? null), potionSlots: padSlots(state, p.potionSlots ?? []), potionHp: potionHpOf(p), tactics: clone(fitTactics(p.tactics)) };
        const x = { no: state.counters.explore, preset: no, key, spot, ...t, repeat: opts?.repeat === true, stopOnLoss: opts?.stopOnLoss === true,
            squad, startedAt: now, step: 0, stepAt: now, bank: emptyBank(), log: [], ...(opts.offer ? { offer: { ...opts.offer } } : {}) };
        state.exploreRuns[no - 1] = x;
        p.lastGo = { kind: 'explore', chapter: t.chapter, spot };
        return x;
    }
    /**
     * 편성 `no` 를 표 `key` 로 보낸다 — 거절은 `exploreErr` 하나 · `opts = {repeat, stopOnLoss}` = 이어 돌기 · 지면 멈춤(보낼 때 고른다 · 10-22) ·
     *   보내는 순간 표 한 장을 쓴다 · in-place · rng 0(판은 `explorePlan` 이 그때그때 다시 낸다)
     */
    function exploreSend(state, key, spot, no, now, opts = {}) {
        const err = exploreErr(state, key, spot, no, now, opts.offerHour);
        if (err) return { ok: false, err };
        const rotation = opts.offerHour != null ? exploreRotation(state, now) : null;
        if (rotation) state.exploreRotation = rotation;
        const x = exStart(state, key, spot, no, now, { ...opts, offer: rotation?.offer });
        return { ok: true, no, runNo: x.no };
    }

    /** 습격 팀 — `arena.rollKit`(옛 짜기 · 작전 카드 없음 · 강화 0 · 희귀도 = 그 단의 정예 행) · 레벨 = 그 습격의 레벨 · 이름은 보낸 편성과 안 겹친다 · rng = 그 판 · 그 단계의 팀 줄 */
    function exRaidTeam(state, x, i, level) {
        const AR = arenaSys();
        if (!AR?.rollKit) throw new Error('explore: 결투장 시스템이 없다 — 상단 의뢰 습격(deps.arena · INTERFACE §2-7)');
        const T = { level: Math.min(B.hero_level_cap, Math.max(1, level)), rarityWeights: BT.rarityWeightsOf('elite', x.diff) ?? { normal: 1 }, up: 0, skillUp: 0,
            potion: null, potionSlots: 0, tacticSlots: 0, tacticGrade: null };
        const taken = x.squad.party.map(uid => heroById(state, uid)?.name).filter(Boolean);
        return AR.rollKit(T, makeRng(deriveSeed(seedOf(state, EX_KIT_SALT, x.no), i)), taken);
    }

    /** 지금 단계의 전투 핸들 — 원정 `departRun` 의 핸들과 같은 모양(관전 · `stepRun` · `runCombat` 이 그대로 읽는다) · `kind: 'explore'` · 보상은 핸들의 `pend` 에 쌓는다 */
    function exFightOpen(state, x, i, at) {
        const st = explorePlan(state, x)[i];
        const g = gradeOf(x.grade), no = x.preset, squad = x.squad;
        const going = squad.party.filter(uid => heroById(state, uid));
        if (!going.length) return null;
        const view = withSquad(state, no, squad);
        const tactics = tacticSnap(view, no), rules = tacticRules(view, no);
        const fixed = { byUid: formationOf(squad).byUid, shrine: null };
        const rng = makeRng(deriveSeed(seedOf(state, EX_FIGHT_SALT, x.no), i));
        const units = partyUnits(view, going, no, tactics, fixed);
        const slotMax = limitsOf(state).potionSlots, potionHp = squad.potionHp ?? null;
        let battle, enemies = null, exRules = null;
        if (st.fight === 'raid') {
            enemies = exRaidTeam(state, x, i, st.level);
            battle = BT.createRun(units, null, rng, 1, fillSlots(state, squad), slotMax, clone(enemies), null, null, potionHp, null, null, null, rulesArg(rules));
        } else {
            // 전투 손잡이 — 단판 종류 · ??? 보스 · 함정의 헬 줄 · 표 등급 드롭 배수 · 하나도 없으면 null(원정 칸과 같은 엔진 길 · INTERFACE §2-6)
            const round = st.fight === 'elite' ? { type: 'elite' } : st.fight === 'monster' || st.fight === 'trap' ? { type: 'normal' } : st.fight === 'rare' ? { type: 'boss' } : null;
            const r = { ...(round ? { round } : {}), ...(st.bossId != null ? { bossId: st.bossId } : {}),
                ...(st.fight === 'trap' ? { ruinsTrap: true } : {}), ...(g.reward !== 1 ? { dropMult: g.reward } : {}) };
            exRules = Object.keys(r).length ? r : null;
            battle = BT.createRun(units, st.stageId, rng, st.level, fillSlots(state, squad), slotMax, null, x.diff, id => codexLadder(state, id), potionHp,
                exRules, null, null, rulesArg(rules));
        }
        battle.advance(0);
        const report = {
            at, stageId: st.stageId, level: st.level, preset: no, won: false, reason: null, durationSec: 0, difficulty: x.diff, explore: true,
            gold: 0, xp: Object.fromEntries(going.map(uid => [uid, 0])), levelUps: [], downed: [], party: going.slice(), drops: [], books: [], discarded: 0,
            rounds: [], roundsCleared: 0, strikes: { party: { n: 0, miss: 0 }, enemy: { n: 0, miss: 0 } }, contrib: going.map(uid => ({ uid, dealt: 0, taken: 0, kills: 0 })),
        };
        return { kind: 'explore', explore: { runNo: x.no, step: i, spot: x.spot, fight: st.fight, preset: no }, stageId: st.stageId, preset: no, difficulty: x.diff, level: st.level,
            report, result: battle.result, done: false, won: null, committed: false, battle, rng, party: going, tactics, tacticRules: rules, fixed, squad, seq: null, enemies, rules: exRules,
            pend: { potions: {}, rounds: [] } };
    }
    /** 마신 물약을 뺀 재고로 읽는 얕은 사본 — 탐험 전투는 마신 것을 전투가 끝날 때 한꺼번에 뺀다(다시 켜면 그 전투를 처음부터 계산하므로 · D17) */
    const stockAfter = (state, spent) => {
        const left = { ...(state.potions ?? {}) };
        for (const [id, k] of Object.entries(spent)) { const n = (left[id] ?? 0) - k; if (n > 0) left[id] = n; else delete left[id]; }
        return { ...state, potions: left };
    };
    /** 끝난 라운드 하나 — 원정 `settleRound` 와 같은 셈을 **판의 몫**(`pend`)에 쌓는다 · 판 중 레벨업은 없다 · 경계 갈아입기 · 물약 칸 다시 채우기는 원정 그대로 */
    function exSettleRound(state, h, s) {
        const R = h.report, res = h.result, P = h.pend;
        for (const [id, k] of Object.entries(s.potions ?? {})) P.potions[id] = (P.potions[id] ?? 0) + k;
        if (s.cleared) {
            // 경험치 — 그 순간 살아 있는 영웅마다 · 낀 장비의 경험치 획득 +% · 레벨 차 감쇠(원정과 같은 식) — 지급은 판 끝 (D1)
            const xp = {}, xpBase = s.xp * B.xp_rate;
            const invest = investPct(state, h, s.alive);   // 투자(탐욕 T4 ②) — 원정과 같은 몫 (R634)
            for (const uid of s.alive) {
                const hh = heroById(state, uid);
                if (!hh) continue;
                const gain = (runCombat(state, h, hh).option_fx?.xpGain ?? 0) + invest;
                const base = xpBase - xpGapCut(s.xpByLevel, hh.level) * B.xp_rate;
                xp[uid] = Math.round(gain ? base * (1 + gain) : base);
                R.xp[uid] = (R.xp[uid] ?? 0) + xp[uid];
            }
            R.gold += s.gold;
            P.rounds.push({ gold: s.gold, xp, alive: s.alive.slice(), killGrades: clone(s.killGrades ?? {}), kills: clone(s.kills ?? {}), drops: (s.drops ?? []).map(clone), books: (s.books ?? []).slice() });
        }
        R.durationSec = s.t;
        R.rounds = clone(res.rounds);
        R.roundsCleared = res.roundsCleared;
        R.strikes = clone(res.strikes);
        R.contrib = clone(s.contrib);
        R.downed = res.downed.slice();
        if (s.ended) {
            h.done = true;
            h.won = res.won === true;
            R.won = h.won;
            R.reason = res.reason;
            if (res.fall) R.fall = clone(res.fall);
            return true;
        }
        h.battle.refit(runUnits(state, h), []);
        h.battle.restock(fillSlots(stockAfter(state, P.potions), h.squad));
        return false;
    }
    /** 걸음 — `stepRun` 이 탐험 핸들을 받으면 여기로 온다 · 판이 걷혔거나 단계가 지났으면 `done` */
    function exStepFight(state, h, until) {
        const x = exRunAt(state, h.preset);
        if (h.done || !x || x.no !== h.explore.runNo || x.step !== h.explore.step) return { ok: false, err: 'done' };
        h.battle.refit(runUnits(state, h));
        let rounds = 0, done = false;
        for (let s = h.battle.advance(until); s; s = h.battle.advance(until)) {
            rounds++;
            done = exSettleRound(state, h, s);
            if (done) break;
        }
        noteSeen(state, h.result);   // 도감의 본 몬스터 — 습격의 적 영웅은 결과가 안 센다 (R633)
        return { ok: true, rounds, done };
    }
    /**
     * 끝난 전투를 판에 넣는다 — 마신 물약을 빼고 · 이긴 라운드의 도감 · 의뢰 처치를 센다(진 전투도) · **이긴 전투만** 처치 몫을 `bank` 에:
     *   골드 · 영웅별 경험치 · 장비(`uid` 없는 개체) · 책 → 습격이면 적 영웅 하나마다 그 레벨 정예 한 마리 몫(D2) → 작전 카드(정예 · 스테이지보스 처치마다 · 습격은 적 하나마다 정예) ·
     *   rng = 그 판 · 그 단계의 전리품 줄(INTERFACE §5-2)
     */
    function exCommit(state, x, h) {
        const P = h.pend, g = gradeOf(x.grade), bank = x.bank;
        for (const [id, k] of Object.entries(P.potions)) spendPotion(state, id, k);
        const rng = makeRng(deriveSeed(seedOf(state, EX_LOOT_SALT, x.no), h.explore.step));
        const codexOn = hasFeature(state, 'codex');   // 도서관(도감 — r1)을 짓기 전엔 도감 경험치가 안 쌓인다(2026-11-27 · R603)
        const cxMult = archiveMult(state);   // 기록관 칸 (2026-12-02 · R626 D10)
        for (const r of P.rounds) {
            if (!codexOn) { /* 도감 전 */ }
            else if (Object.keys(r.killGrades).length) {
                for (const [id, byGrade] of Object.entries(r.killGrades))
                    for (const [gr, n] of Object.entries(byGrade)) state.codexExp[id] = (state.codexExp[id] ?? 0) + codexGain(cxMult, n * codexKillExp(x.diff, gr));
            } else for (const [id, n] of Object.entries(r.kills)) state.codexExp[id] = (state.codexExp[id] ?? 0) + codexGain(cxMult, n * codexExpOf(x.diff));
            if (h.stageId != null) commissionCount(state, h.stageId, r.killGrades, []);
            if (!h.won) continue;
            bank.gold += r.gold;
            for (const [uid, n] of Object.entries(r.xp)) bank.xp[uid] = (bank.xp[uid] ?? 0) + n;
            bank.items.push(...r.drops);
            bank.books.push(...r.books);
        }
        x.log.push({ i: h.explore.step, kind: h.explore.fight, won: !!h.won });   // 지난 단계 — 화면의 지난 습격 · 이벤트 표지 · 결과 카드
        if (!h.won) return;
        const kinds = [];
        if (h.explore.fight === 'raid') {
            // 적 영웅 = 그 레벨 정예 한 마리 몫(D2) — 경험치 · 골드 · 드롭 판정(× 표 보상 배수 · 1 상한) · 장비는 그 레벨로 새로 굴린다(입은 것은 안 준다)
            const kill = BT.killRewardOf('elite', h.level), n = (h.enemies ?? []).length;
            const alive = P.rounds.at(-1)?.alive ?? [];
            const byLevel = { [h.level]: kill.xp * n };
            const invest = investPct(state, h, alive);   // 투자(탐욕 T4 ②) — 탐험 습격도 몬스터 몫 경험치다 (R634)
            for (const uid of alive) {
                const hh = heroById(state, uid);
                if (!hh) continue;
                const gain = (runCombat(state, h, hh).option_fx?.xpGain ?? 0) + invest;
                const base = kill.xp * n * B.xp_rate - xpGapCut(byLevel, hh.level) * B.xp_rate;
                const xp = Math.round(gain ? base * (1 + gain) : base);
                bank.xp[uid] = (bank.xp[uid] ?? 0) + xp;
            }
            bank.gold += kill.gold * n;
            const pool = shopBookPool();
            for (let k = 0; k < n; k++) {
                kinds.push('elite');
                if (!(rng() < Math.min(1, kill.dropChance * g.reward))) continue;
                const kind = rng(), sel = rng();
                if (kind < B.drop_book_pct && pool.length) bank.books.push(pool[Math.floor(sel * pool.length)]);
                else bank.items.push(I.rollDrop(rng, Math.min(B.hero_level_cap, h.level)));
            }
        } else for (const r of P.rounds) for (const byGrade of Object.values(r.killGrades))
            for (const [grade, kind] of TACTIC_DROP_KINDS) for (let k = 0; k < (byGrade?.[grade] ?? 0); k++) kinds.push(kind);
        for (const kind of kinds) { const got = TC.dropRoll(rng, kind); if (got) bank.cards.push(got); }
    }
    /** 폐허 이벤트(전투 없음) — 물건이면 그 단계의 전리품 줄로 장비 한 점(그 장 레벨대 · 희귀도 위로) 또는 책을 `bank` 에 · 빈 방은 없다 (D12) */
    function exEvent(state, x, i, ev) {
        if (ev === 'item') {
            const rng = makeRng(deriveSeed(seedOf(state, EX_LOOT_SALT, x.no), i));
            const pool = shopBookPool();
            if (rng() < B.explore_ruins_item_book_pct && pool.length) x.bank.books.push(pool[Math.floor(rng() * pool.length)]);
            else {
                const { lo, hi } = chapterLevels(x.chapter, x.diff);
                const ilvl = lo + Math.floor(rng() * (hi - lo + 1));
                x.bank.items.push(I.rollDrop(rng, ilvl, { rarityWeights: ruinsWeights(x.diff) }));
            }
        }
        x.log.push({ i, kind: ev, won: true });
    }
    /** 폐허 물건의 희귀도 — 그 단의 일반몹 행(`gear_rarity.csv`)을 `[balance.csv:explore_ruins_item_rarity_shift]` 단계 위로 미룬다 ·
     *  넘치는 몫은 그 단이 여는 가장 높은 희귀도(`battle.rarityOpenOf` — 어느 등급 행에서든 0 이 아닌 곳 · 순서 = `item.rarities`)에 쌓는다 · 표가 없으면 null(드롭 가중치) */
    function ruinsWeights(diff) {
        const base = BT.rarityWeightsOf('normal', diff), order = I.rarities, opened = BT.rarityOpenOf(diff) ?? base;
        if (!base) return null;
        const open = Math.max(0, ...order.map((r, i) => ((opened[r] ?? 0) > 0 ? i : 0)));
        const k = Math.max(0, Math.floor(B.explore_ruins_item_rarity_shift));
        const out = Object.fromEntries(order.map(r => [r, 0]));
        order.forEach((r, i) => { out[order[Math.min(open, i + k)]] += base[r] ?? 0; });
        return out;
    }
    /** 장비 지급 — 그 편성 인벤토리 끝 · 알아서 분해 · 넘침 분해는 원정 드롭과 같은 규칙(`settleRound`) · `{kept:[uid], salvaged, discarded}` */
    function exPlaceDrops(state, no, drops) {
        const bag = bagOf(state, no) ?? state.bags[0];
        const autoOn = hasFeature(state, 'auto_salvage');
        const out = { kept: [], salvaged: 0, discarded: 0 };
        for (const it of drops) {
            const auto = autoOn && !salvageKeeps(state, no, it);
            if (auto || bag.length >= capOf(state, 'bag')) {
                const gone = addItem(state, it);
                if (auto) { out.salvaged++; commissionNote(state, 'salvage', gone); } else out.discarded++;
                gainSalvage(state, salvageYield(state, gone));
                logSalvaged(state, no, gone);
                delete state.items[gone.uid];
                continue;
            }
            const added = addItem(state, it);
            bag.push(added.uid);
            out.kept.push(added.uid);
        }
        return out;
    }
    /** 재료 줄의 `k` 단계 위 id — 뿌리(최하급)부터 `material_synth.csv:from` 을 따라 올라간다 · 끝에서 멈춘다 */
    const tierMat = (root, k) => {
        let id = root;
        for (let i = 0; i < k; i++) { const up = (deps.materialSynth ?? []).find(m => m.from === id); if (!up) break; id = up.id; }
        return id;
    };
    /**
     * 판을 끝낸다 — `outcome` = `won` · `lost` · `recalled`. **이기면** 모은 것 × 등급 `reward_mult` 를 한꺼번에(골드 · 영웅별 경험치 — 레벨업 · 첫 책은 원정과 같다 · 장비 · 책 · 작전 카드) +
     *   지점 전용(상단 의뢰 감사인사 · 가입 희망) · 지점 완수 +1. 지거나 부르면 모은 것 · 표를 잃는다. 결과는 그 편성의 결과 자리(`exploreResults`)에 · 판 자리는 빈다.
     *   `chain` 이면 이어 돌기 — 같은 표가 남았고 (이겼거나 · 졌고 지면 멈춤이 아니면) 그 순간 같은 편성으로 다음 판 (10-22) · rng = 그 판의 지급 줄 (INTERFACE §5-2)
     */
    function exEnd(state, no, outcome, at, chain = true, observedAt = at) {
        const x = exRunAt(state, no);
        if (!x) return null;
        const g = gradeOf(x.grade);
        const got = { gold: 0, xp: {}, levelUps: [], items: [], books: [], cards: [], levelBooks: [], salvaged: 0, discarded: 0, materials: {}, join: null };
        if (outcome === 'won') {
            const m = g.reward, rng = makeRng(seedOf(state, EX_GRANT_SALT, x.no));
            got.gold = Math.round(x.bank.gold * m);
            state.resources.gold += got.gold;
            for (const uid of x.squad.party) {
                const h = heroById(state, uid), xp = Math.round((x.bank.xp[uid] ?? 0) * m * (1 + mentorPct(state)));   // × 교관 칸(R626 D10 · 0 이면 종전 값)
                if (!h || !(xp > 0)) continue;
                got.xp[uid] = xp;
                const lu = H.grantXp(h, xp, rng);
                if (lu) {
                    const id = grantLevelBook(state, h, lu.from);
                    if (id) got.levelBooks.push({ id, uid });
                    mergeLevelUp(got.levelUps, lu);
                }
            }
            const placed = exPlaceDrops(state, no, x.bank.items);
            got.items = placed.kept; got.salvaged = placed.salvaged; got.discarded = placed.discarded;
            for (const id of x.bank.books) { addBook(state, id); got.books.push(id); }
            for (const c of x.bank.cards) { addTacticCard(state, c.card, c.grade); got.cards.push({ card: c.card, grade: c.grade }); }
            if (x.spot === 'caravan') {
                // 감사인사 — 최하급 철광석 · 목재 (D11 · 11-26 사용자 「최하급만」 — 위 단계 재료는 캐지 않고 합성으로만 얻는다 · item_design §5-2)
                for (const kind of ['ore', 'timber']) {
                    const root = materialIdOf(kind);
                    if (!root || !(B.explore_caravan_thanks_mat > 0)) continue;
                    const id = tierMat(root, 0);
                    addMat(state, id, B.explore_caravan_thanks_mat);
                    got.materials[id] = (got.materials[id] ?? 0) + B.explore_caravan_thanks_mat;
                }
                // 가입 희망 — 마지막 습격의 적 하나 · 선술집 고용과 같은 굴림(`hero.rollHeroOf`) · 직업 · 초상만 그 적 · 장비는 안 가져온다 · 칸이 차 있으면 안 온다 (D10)
                const roll = rng(), pick = rng();
                const plan = explorePlan(state, x);
                const li = plan.map((s, i) => (s.fight === 'raid' ? i : -1)).filter(i => i >= 0).at(-1);
                if (li != null && roll < Math.min(1, B.explore_caravan_join_pct * exSpecial(x))) {
                    const team = exRaidTeam(state, x, li, plan[li].level);
                    const foe = team[Math.floor(pick * team.length)]?.hero;
                    const hero = foe ? H.rollHeroOf(rng, foe.cls) : null;
                    if (hero) {
                        hero.face = foe.face;
                        const r = joinAdd(state, hero, at, 'caravan');
                        got.join = { ok: r.ok, full: !r.ok, no: r.ok ? r.no : null, name: clone(hero.name), cls: hero.cls, face: hero.face, sin: hero.sin, tier: hero.tier };
                    }
                }
            }
            state.exploreDone = state.exploreDone && typeof state.exploreDone === 'object' ? state.exploreDone : {};
            state.exploreDone[x.spot] = (state.exploreDone[x.spot] ?? 0) + 1;
        }
        state.exploreRuns[no - 1] = null;
        const result = { no: x.no, preset: no, key: x.key, spot: x.spot, ...(x.offer ? { offer: { ...x.offer } } : {}), chapter: x.chapter, diff: x.diff, grade: x.grade, outcome, at, startedAt: x.startedAt, seen: outcome === 'recalled', log: x.log.slice(), got };   // 부른 판은 늘 본 것 — 지점 창 [부르기] · 원정 출발로 부르기 둘 다 알림을 안 남긴다 (11-26 사용자 「둘 다 본 것으로」)
        (state.exploreResults ??= [])[no - 1] = result;
        // 이어 돌기 — 같은 종류 표만 · 지면 멈춤 · 부르면 멈춘다 (10-22 · D16) · 다시 켜면 이어지지 않는다(`chain` 거짓 · D17)
        if (chain && x.repeat && (outcome === 'won' || (outcome === 'lost' && !x.stopOnLoss)) && !exploreErr(state, x.key, x.spot, no, observedAt, x.offer?.hour))
            exStart(state, x.key, x.spot, no, at, { repeat: true, stopOnLoss: x.stopOnLoss, offer: x.offer });
        return result;
    }

    /**
     * 판을 `now` 까지 민다 — 이동 단계(그 끝 시각이 지났으면) · 이벤트 단계를 넘기고 **전투 단계에서 선다**(그 전투는 화면이 `exploreFight` 로 열어 민다) ·
     *   마지막 단계를 지나면 이긴 판으로 끝내고(이어 돌기면 그 순간 다음 판을 열고 이어 민다) · in-place · rng = 이벤트 · 지급 줄
     * @returns `{ok, phase:'none'|'move'|'fight'|'wait', step, at, endsAt?, ready?, ended:[result]}` — `at` = 그 단계가 시작한 시각 · `ready` = 전투를 열 시각이 됐나 ·
     *   `wait` = 다시 켰을 때 계산을 끝내고 끝 시각(`endsAt`)을 기다리는 판(`exploreFinish`)
     */
    function exploreAdvance(state, no, now) {
        const ended = [];
        for (;;) {
            const x = exRunAt(state, no);
            if (!x) return { ok: true, phase: 'none', ended };
            // 기다림 — 다시 켰을 때 결과는 이미 계산했고 끝 시각(`wait.at`)까지 편성은 탐험 중이다 · 그 시각이 되면 그 결과로 끝(이어 돌기 없음 · 11-26 「끝 시각 유지」)
            if (x.wait) {
                if (now < x.wait.at) return { ok: true, phase: 'wait', step: x.step, at: x.stepAt, endsAt: x.wait.at, ended };
                ended.push(exEnd(state, no, x.wait.outcome, x.wait.at, false));
                continue;
            }
            const plan = explorePlan(state, x);
            if (x.step >= plan.length) { ended.push(exEnd(state, no, 'won', x.stepAt, true, now)); continue; }
            const st = plan[x.step];
            if (st.kind === 'move') {
                const end = x.stepAt + st.ms;
                if (now < end) return { ok: true, phase: 'move', step: x.step, at: x.stepAt, endsAt: end, ended };
                x.step += 1; x.stepAt = end;
                continue;
            }
            if (st.kind === 'event') { exEvent(state, x, x.step, st.event); x.step += 1; continue; }
            return { ok: true, phase: 'fight', step: x.step, at: x.stepAt, ready: now >= x.stepAt, ended };
        }
    }
    /** 지금 단계의 전투를 연다 — 원정 핸들과 같은 모양(`stepRun` 으로 민다 · 관전이 그대로 그린다) · 같은 단계를 다시 열면 처음부터(먼저 끝낸 핸들 하나만 들어간다) · 거절 `none` · `notFight` */
    function exploreFight(state, no, at, observedAt = at) {
        const x = exRunAt(state, no);
        if (!x) return { ok: false, err: 'none' };
        const st = x.wait ? null : explorePlan(state, x)[x.step];   // 기다리는 판은 이미 다 계산했다 — 열 전투가 없다
        if (st?.kind !== 'fight') return { ok: false, err: 'notFight' };
        const h = exFightOpen(state, x, x.step, at);
        if (!h) return { ok: false, err: 'noParty', ended: exEnd(state, no, 'lost', at, true, observedAt) };
        return { ok: true, run: h };
    }
    /**
     * 전투가 끝난 순간 — 화면이 박자 끝(`noteEnded`)에서 부른다. 핸들의 몫을 판에 넣고(`exCommit`) 이겼으면 다음 단계로(다음도 전투면 원정 칸 사이와 같은 숨
     *   `[balance.csv:repeat_restart_sec]` 뒤) · 마지막 단계였으면 이긴 판으로 끝 · 졌으면 진 판으로 끝 · 같은 핸들은 한 번만 · 거절 `missing` · `notDone` · `done`
     * @returns `{ok, won, ended: result | null}`
     */
    function exploreFightEnd(state, h, endedAt, observedAt = endedAt) {
        if (h?.kind !== 'explore') return { ok: false, err: 'missing' };
        if (!h.done) return { ok: false, err: 'notDone' };
        const x = exRunAt(state, h.preset);
        if (h.committed || !x || x.no !== h.explore.runNo || x.step !== h.explore.step) return { ok: false, err: 'done' };
        h.committed = true;
        const at = Number.isFinite(endedAt) ? endedAt : x.stepAt;
        exCommit(state, x, h);
        if (!h.won) return { ok: true, won: false, ended: exEnd(state, h.preset, 'lost', at, true, observedAt) };
        x.step += 1;
        x.stepAt = at;
        const plan = explorePlan(state, x);
        if (x.step >= plan.length) return { ok: true, won: true, ended: exEnd(state, h.preset, 'won', at, true, observedAt) };
        if (plan[x.step].kind === 'fight') x.stepAt = at + B.repeat_restart_sec * 1000;
        return { ok: true, won: true, ended: null };
    }
    /** 일찍 부르기 — 모은 것 · 표 반환 없이 판을 걷는다(지는 것과 같다 · 이어 돌기 멈춤 · D16) · 거절 `none` */
    function exploreRecall(state, no, now) {
        if (!exRunAt(state, no)) return { ok: false, err: 'none' };
        return { ok: true, result: exEnd(state, no, 'recalled', now, false) };
    }
    /**
     * 다시 켰을 때 · 절전 공백 — 도는 탐험 판의 **결과는 화면 없이 바로 계산하되 끝 시각은 유지한다** [D17 · 10-22 · 11-26 사용자 「끝 시각 유지」].
     *   남은 단계를 차례로 계산하며 **가상 시계**를 같이 민다 — 이동 = 그 단계 끝(`stepAt + ms`) · 이벤트 = 0 · 전투 = 그 단계 시작(`stepAt`)부터 다시 계산한 전투의 시뮬 시간
     *   (+ 다음도 전투면 `[balance.csv:repeat_restart_sec]` 숨 — `exploreFightEnd` 와 같은 규칙) · 하던 전투도 그 단계 시작부터 다시(그 핸들은 버린다 · 같은 시드라 같은 전투).
     *   끝 시각 T(이기면 마지막 단계 끝 · 지면 진 전투의 끝)가 `now` 이하면 **그 자리에서 끝낸다**(`at` = T — 판이 실제로 끝난 시각) ·
     *   T 가 `now` 뒤면 판을 걷지 않고 **기다림**(`x.wait = {outcome, at: T, from, steps}`)으로 둔다 — 모은 것은 이미 들어 있고 편성은 T 까지 탐험 중 · `exploreAdvance` 가 T 에 끝낸다.
     *   어느 쪽이든 **이어 돌기는 이어지지 않는다**. 이미 기다리는 판은 다시 계산하지 않는다(T 가 지났으면 끝낸다). 화면은 원정을 끊는 `closeRun` **직전**에 부른다(`continueGame` · `closeFrozenRun`) · in-place
     * @returns `[result]` — 끝낸 판마다 (편성 번호 순 · 기다림으로 둔 판은 안 든다)
     */
    function exploreFinish(state, now) {
        const out = [];
        for (let no = 1; no <= (state.exploreRuns?.length ?? 0); no++) {
            const x = exRunAt(state, no);
            if (!x) continue;
            if (x.wait) { if (now >= x.wait.at) out.push(exEnd(state, no, x.wait.outcome, x.wait.at, false)); continue; }
            const plan = explorePlan(state, x);
            const from = x.step, steps = [];   // steps = [[단계, 가상 시작, 가상 끝]] — 화면이 기다리는 동안 표지 · 길 · 남은 수를 시간에 맞춰 연다
            let outcome = 'won';
            while (x.step < plan.length) {
                const st = plan[x.step], s = x.stepAt;
                if (st.kind === 'move') { steps.push([x.step, s, s + st.ms]); x.step += 1; x.stepAt = s + st.ms; continue; }
                if (st.kind === 'event') { exEvent(state, x, x.step, st.event); steps.push([x.step, s, s]); x.step += 1; continue; }
                const h = exFightOpen(state, x, x.step, s);
                if (!h) { outcome = 'lost'; break; }
                while (!h.done) { const r = exStepFight(state, h, Infinity); if (!r.ok || !r.rounds) break; }
                h.committed = true;
                if (!h.done) { outcome = 'lost'; break; }
                exCommit(state, x, h);
                const e = s + Math.round(Math.max(h.result.durationSec ?? 0, h.report.durationSec ?? 0) * 1000);
                steps.push([x.step, s, e]);
                x.stepAt = e;
                if (!h.won) { outcome = 'lost'; break; }
                x.step += 1;
                if (x.step < plan.length && plan[x.step].kind === 'fight') x.stepAt = e + B.repeat_restart_sec * 1000;
            }
            const at = x.stepAt;   // 끝 시각 T — 이기면 마지막 단계 끝 · 지면 진 전투의 끝(전투를 못 열었으면 그 단계 시작)
            if (at <= now) { out.push(exEnd(state, no, outcome, at, false)); continue; }
            x.repeat = false;
            x.wait = { outcome, at, from, steps };
        }
        return out;
    }
    /** 결과 카드를 봤다 — 그 편성 결과의 `seen` · 할 일 점 · 종 알림이 꺼진다 · 거절 `none` */
    function exploreSeen(state, no) {
        const r = state.exploreResults?.[no - 1];
        if (!r) return { ok: false, err: 'none' };
        r.seen = true;
        return { ok: true };
    }

    /**
     * 첫 표 — **실제로 지은** 탐험 랭크가 연 지점마다 한 번(`exploreOpened`) 공통 일반 탐험권(첫 행) `[balance.csv:explore_first_ticket_n]` 장 ·
     *   장 = 노말에서 장 보스 칸을 깬 가장 높은 장(최소 1) · 단 = 첫 단 (D3) · 짓기 · 불러오기가 부른다 · rng 0
     */
    function grantFirstTickets(state) {
        state.exploreOpened = Array.isArray(state.exploreOpened) ? EXPLORE_SPOTS.filter(s => state.exploreOpened.includes(s)) : [];
        const cleared = state.progress?.cleared ?? [];
        const ch = Math.max(1, ...(deps.stageOrder ?? []).filter(id => isChapterBoss(id) && cleared.includes(id)).map(id => deps.stages[id].chapter));
        const chapter = exploreChapters.includes(ch) ? ch : exploreChapters[0];
        for (const spot of EXPLORE_SPOTS) {
            if (state.exploreOpened.includes(spot) || !spotBuiltReal(state, spot)) continue;
            state.exploreOpened.push(spot);
            if (B.explore_first_ticket_n >= 1) exploreAddTickets(state, ticketKey(chapter, BASE_DIFF, EX_GRADES[0].id), Math.floor(B.explore_first_ticket_n));
        }
        state.exploreOpened = EXPLORE_SPOTS.filter(s => state.exploreOpened.includes(s));
    }

    /** 표 드롭 짝 — 처치 순간 등급 → 확률 키 · 이 순서(정예 → 스테이지보스)가 한 몬스터 안의 굴림 순서다 (INTERFACE §5-3) */
    const TICKET_DROP_KEYS = [['elite', 'explore_ticket_drop_elite'], ['stage_boss', 'explore_ticket_drop_boss']];
    /**
     * 원정 이긴 라운드의 표 드롭 [D3 · D4] — `killGrades` 의 몬스터 순 → 정예 → 스테이지보스 → 처치 수만큼, 마리마다 `counters.exploreTicket` 선증가 · 제 스트림
     *   (`seedOf(state, 0xE7A8, n)` — **전리품 · 작전 카드 줄과 따로다** · 골든 무변동): ① 떨어지나 → ② 등급(`weight`) ·
     *   장 · 단 = 그 칸 · 열린 지점이 없으면 굴려도 안 준다(회차는 오른다) · `settleRound` 만 부른다(탐험 판은 안 부른다) · `[{key, chapter, diff, grade}]`
     */
    function rollTicketDrops(state, stageId, diff, killGrades) {
        const out = [];
        const chapter = deps.stages[stageId]?.chapter ?? null;
        for (const byGrade of Object.values(killGrades ?? {}))
            for (const [grade, key] of TICKET_DROP_KEYS)
                for (let k = 0; k < (byGrade?.[grade] ?? 0); k++) {
                    const n = (state.counters.exploreTicket ?? 0) + 1;
                    state.counters.exploreTicket = n;
                    const rng = makeRng(seedOf(state, EX_TICKET_SALT, n));
                    if (!(rng() < B[key])) continue;
                    if (!EXPLORE_SPOTS.some(s => spotBuilt(state, s)) || !exploreChapters.includes(chapter)) continue;
                    const g = EX_GRADES[pickWeight(rng, EX_GRADES.map(x => x.weight))].id;
                    const tk = ticketKey(chapter, diff, g);
                    if (exploreAddTickets(state, tk, 1)) out.push({ key: tk, chapter, diff, grade: g });
                }
        return out;
    }

    /** 판 하나의 화면 값 — `exploreState.runs[]` (INTERFACE §2-7 「탐험 판」) · 숨긴 습격 자리는 안 낸다(지난 것 · 지금 것만) · 상태 불변 */
    function exRunView(state, x, now) {
        const plan = explorePlan(state, x), g = gradeOf(x.grade);
        // 기다림(다시 켰을 때 계산을 끝낸 판 · 11-26 「끝 시각 유지」) — 계산한 단계는 **그 가상 시각에 맞춰** 지난 것으로 보인다(앞 자리는 여전히 숨긴다 · D9) · 결과는 안 낸다
        const W = x.wait ?? null, vs = W ? new Map(W.steps.map(s => [s[0], s])) : null;
        const cur = W ? null : plan[x.step] ?? null;
        const moveTotal = plan.reduce((a, s) => a + (s.kind === 'move' ? s.ms : 0), 0);
        let moveDone = 0;
        if (W) {
            plan.forEach((s, i) => {
                if (s.kind !== 'move') return;
                const v = vs.get(i);
                if (i < W.from) moveDone += s.ms; else if (v) moveDone += Math.min(s.ms, Math.max(0, now - v[1]));
            });
        } else {
            for (let i = 0; i < Math.min(x.step, plan.length); i++) if (plan[i].kind === 'move') moveDone += plan[i].ms;
            if (cur?.kind === 'move') moveDone += Math.min(cur.ms, Math.max(0, now - x.stepAt));
        }
        /** 지난 단계 · 지금 그 자리의 단계 — 보통은 단계 번호 · 기다림이면 가상 시각 */
        const passed = i => (W ? i < W.from || (!!vs.get(i) && now >= vs.get(i)[2]) : i < x.step);
        const atNow = i => (W ? i >= W.from && !!vs.get(i) && now >= vs.get(i)[1] && now < vs.get(i)[2] : i === x.step);
        const beforeMs = i => plan.slice(0, i).reduce((a, s) => a + (s.kind === 'move' ? s.ms : 0), 0);
        const logOf = i => x.log.find(l => l.i === i);
        const marks = [];
        plan.forEach((s, i) => {
            if (s.kind === 'move' || !(passed(i) || atNow(i))) return;
            const kind = s.kind === 'fight' ? s.fight : s.event;
            marks.push({ i, kind, frac: moveTotal > 0 ? beforeMs(i) / moveTotal : 0, current: atNow(i), won: passed(i) ? (logOf(i)?.won ?? true) : null });
        });
        const isCount = s => (x.spot === 'cave' ? s.kind === 'fight' : x.spot === 'caravan' ? s.fight === 'raid' : s.kind !== 'move');
        const est = s => (s.kind === 'move' ? s.ms
            : s.kind === 'event' ? 0
            : s.fight === 'stage' ? BT.stageRounds(deps.stages[s.stageId]).reduce((a, r) => a + BT.timeTargetOf(deps.stages[s.stageId], r.round_type), 0) * 1000
            : s.fight === 'raid' ? BT.timeTargetOf(null, 'elite') * 1000
            : BT.timeTargetOf(deps.stages[s.stageId], s.fight === 'rare' ? 'boss' : s.fight === 'elite' ? 'elite' : 'normal') * 1000);
        const remainMs = W ? Math.max(0, W.at - now) : Math.round(plan.slice(x.step + 1).reduce((a, s) => a + est(s), 0)
            + (cur ? (cur.kind === 'move' ? Math.max(0, x.stepAt + cur.ms - now) : cur.kind === 'fight' ? est(cur) : 0) : 0));
        return {
            no: x.preset, runNo: x.no, key: x.key, spot: x.spot, ...(x.offer ? { offer: { ...x.offer } } : {}), chapter: x.chapter, diff: x.diff, grade: x.grade, repeat: x.repeat, stopOnLoss: x.stopOnLoss,
            party: x.squad.party.slice(), startedAt: x.startedAt, step: x.step, steps: plan.length,
            phase: W ? 'wait' : cur ? cur.kind : 'move', stepAt: x.stepAt, stepEndsAt: W ? W.at : cur?.kind === 'move' ? x.stepAt + cur.ms : null,
            fight: cur?.kind === 'fight' ? { kind: cur.fight, stageId: cur.stageId, level: cur.level, unknown: cur.bossId != null } : null,
            wait: W ? { endsAt: W.at } : null,
            route: x.spot === 'cave' ? null : { totalMs: moveTotal, doneMs: moveDone, frac: moveTotal > 0 ? Math.min(1, moveDone / moveTotal) : 1 },
            marks, count: { done: plan.filter((s, i) => isCount(s) && passed(i)).length, total: plan.filter(isCount).length },
            remainMs, reward: g.reward,
            bank: { gold: x.bank.gold, xp: Object.values(x.bank.xp).reduce((a, n) => a + n, 0), items: x.bank.items.length, books: x.bank.books.length, cards: x.bank.cards.length },
        };
    }
    /**
     * 탐험 화면 상태 한 덩어리 — **판정을 여기서 다 낸다** · 상태 불변 · rng 는 판 계획(`explorePlan` — 저장 안 함)뿐 (INTERFACE §2-7 「탐험 판」).
     *   spots는 상시 입구와 현재 특별 지점이다. 상시 입구의 chapter는 지도 좌표이고 판의 chapter는 표가 정한다.
     */
    function exploreState(state, now) {
        const built = Object.fromEntries(EXPLORE_SPOTS.map(s => [s, spotBuilt(state, s)]));
        const rotation = exploreRotation(state, now);
        const openChapters = exploreChapters.filter(ch => chapterOpen(state, ch));
        const anchors = { cave: 1, caravan: 2, ruins: 3 };
        const spots = EXPLORE_SPOTS.filter(spot => built[spot] && openChapters.length).map(spot => ({
            spot, chapter: openChapters[Math.min(anchors[spot], openChapters.length) - 1],
        }));
        if (rotation.offer) spots.push({ spot: rotation.offer.spot, chapter: rotation.offer.chapter, offer: { ...rotation.offer } });
        const order = (a, b) => a.chapter - b.chapter
            || DIFF_IDS.indexOf(a.diff) - DIFF_IDS.indexOf(b.diff) || EX_GRADES.findIndex(g => g.id === a.grade) - EX_GRADES.findIndex(g => g.id === b.grade);
        const tickets = Object.entries(state.exploreTickets ?? {}).map(([key, n]) => ({ key, ...ticketParse(key), n }))
            .filter(t => t.chapter && Number.isInteger(t.n) && t.n >= 1).sort(order);
        const L = limitsOf(state);
        return {
            open: hasFeature(state, 'explore'), built,
            grades: EX_GRADES.map(g => ({ ...g })),
            tickets,
            runs: (state.exploreRuns ?? []).filter(Boolean).map(x => exRunView(state, x, now)),
            results: (state.exploreResults ?? []).map(r => (r ? clone(r) : null)),
            squads: state.presets.map((p, i) => ({ no: i + 1, party: p.party.slice(), err: squadErr(state, i + 1) })),
            used: busyNos(state).length, max: L.expeditions, partyMax: L.party,
            done: { ...Object.fromEntries(EXPLORE_SPOTS.map(s => [s, state.exploreDone?.[s] ?? 0])) },
            spots, nextRefreshAt: (rotation.hour + 1) * EX_HOUR_MS,
        };
    }
    /** 판의 단계 목록 사본 — **숨긴 습격 자리까지 낸다**(개발 · 단정 · 개발 URL 손잡이) · 화면은 `exploreState` 를 읽는다 · 없으면 null */
    const explorePlanOf = (state, no) => { const x = exRunAt(state, no); return x ? explorePlan(state, x).map(s => ({ ...s })) : null; };
    /** 개발 손잡이 — 그 판을 단계 `step` 의 시작(`at`)으로 옮긴다 · 모은 것은 그대로 · 지난 이벤트는 안 굴린다(판 중간 상태를 바로 연다 · `?dev=` · src/dev/README.md) · 거절 `none` · `range` */
    function exploreJump(state, no, step, at) {
        const x = exRunAt(state, no);
        if (!x) return { ok: false, err: 'none' };
        if (!(Number.isInteger(step) && step >= 0 && step < explorePlan(state, x).length)) return { ok: false, err: 'range' };
        x.step = step;
        x.stepAt = at;
        x.wait = null;   // 기다리던 판이면 그 결과를 걷고 그 단계부터 다시 돈다
        return { ok: true };
    }
    /** 불러온 판 하나 — 모양이 맞으면 그대로(표 키 · 편성 · 단계 · 시각 · 모은 것) · 아니면 null(그 판은 없던 것 — 표를 돌려주지 않는다) */
    function fitExploreRun(s, x, no) {
        if (!x || typeof x !== 'object') return null;
        const t = ticketParse(x.key);
        const party = Array.isArray(x.squad?.party) ? x.squad.party.filter(uid => s.heroes.some(h => h.uid === uid)) : [];
        if (!t || !EXPLORE_SPOTS.includes(x.spot) || !party.length || !Number.isInteger(x.no) || !Number.isInteger(x.step) || x.step < 0 || !Number.isFinite(x.stepAt) || !Number.isFinite(x.startedAt)) return null;
        const b = x.bank && typeof x.bank === 'object' ? x.bank : {};
        const nat = v => (Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
        return {
            no: x.no, preset: no, key: x.key, spot: x.spot, ...t, repeat: x.repeat === true, stopOnLoss: x.stopOnLoss === true,
            squad: { party, formation: x.squad.formation ?? null, potionSlots: Array.isArray(x.squad.potionSlots) ? x.squad.potionSlots : [], potionHp: x.squad.potionHp ?? B.potion_use_hp_pct, tactics: fitTactics(x.squad.tactics) },
            startedAt: x.startedAt, step: x.step, stepAt: x.stepAt,
            bank: {
                gold: nat(b.gold), xp: Object.fromEntries(Object.entries(b.xp && typeof b.xp === 'object' ? b.xp : {}).filter(([uid, n]) => party.includes(uid) && Number.isFinite(n) && n > 0)),
                items: (Array.isArray(b.items) ? b.items : []).filter(it => it && typeof it === 'object' && typeof it.slot === 'string'),
                books: (Array.isArray(b.books) ? b.books : []).filter(id => bookable(id)),
                cards: (Array.isArray(b.cards) ? b.cards : []).filter(c => c && TC.keyOf(c.card, c.grade)),
            },
            log: (Array.isArray(x.log) ? x.log : []).filter(l => l && Number.isInteger(l.i) && typeof l.kind === 'string').map(l => ({ i: l.i, kind: l.kind, won: l.won !== false })),
            ...(validExploreOffer(x.offer, exHour(x.startedAt)) && x.offer.spot === x.spot && x.offer.chapter === t.chapter ? { offer: { ...x.offer } } : {}),
            ...(fitExploreWait(x.wait) ? { wait: fitExploreWait(x.wait) } : {}),   // 기다림이 있을 때만 싣는다(없으면 필드 없음 — 보낸 판과 같은 모양)
        };
    }
    /** 기다림(다시 켰을 때 계산을 끝낸 판 — 11-26 「끝 시각 유지」) — 모양이 맞으면 그대로 · 아니면 null(없던 필드 · 깨진 값 = 기다림 없음 · 같은 v54 안의 기본값) */
    function fitExploreWait(w) {
        if (!w || typeof w !== 'object' || !['won', 'lost'].includes(w.outcome) || !Number.isFinite(w.at) || !Number.isInteger(w.from) || w.from < 0) return null;
        const steps = (Array.isArray(w.steps) ? w.steps : []).filter(s => Array.isArray(s) && Number.isInteger(s[0]) && Number.isFinite(s[1]) && Number.isFinite(s[2]))
            .map(s => [s[0], s[1], s[2]]);
        return { outcome: w.outcome, at: w.at, from: w.from, steps };
    }
    /** 불러온 탐험 칸 전부를 편성 수에 맞춘다 — 판 · 결과 자리 · 재고 · 완수 수 · 첫 표를 준 지점 · 회차 (v54 · INTERFACE §4) · 첫 표는 맨 끝 */
    function validExploreOffer(offer, hour) {
        return offer && offer.hour === hour && EXPLORE_SPOTS.includes(offer.spot) && exploreChapters.includes(offer.chapter)
            && Number.isFinite(offer.mult) && offer.mult > 0;
    }
    function fitExplore(s) {
        const rotation = s.exploreRotation;
        if (!Number.isSafeInteger(rotation?.hour) || !(rotation.offer === null || validExploreOffer(rotation.offer, rotation.hour))) delete s.exploreRotation;
        const n = limitsOf(s).presets;
        s.counters.explore = Number.isInteger(s.counters.explore) && s.counters.explore >= 0 ? s.counters.explore : 0;
        s.counters.exploreTicket = Number.isInteger(s.counters.exploreTicket) && s.counters.exploreTicket >= 0 ? s.counters.exploreTicket : 0;
        s.exploreTickets = Object.fromEntries(Object.entries(s.exploreTickets && typeof s.exploreTickets === 'object' && !Array.isArray(s.exploreTickets) ? s.exploreTickets : {})
            .filter(([k, v]) => ticketParse(k) && Number.isInteger(v) && v >= 1));
        const runs = Array.isArray(s.exploreRuns) ? s.exploreRuns : [];
        s.exploreRuns = Array.from({ length: n }, (_, i) => fitExploreRun(s, runs[i], i + 1));
        const res = Array.isArray(s.exploreResults) ? s.exploreResults : [];
        s.exploreResults = Array.from({ length: n }, (_, i) => (res[i] && typeof res[i] === 'object' && EXPLORE_SPOTS.includes(res[i].spot) ? res[i] : null));
        const done = s.exploreDone && typeof s.exploreDone === 'object' ? s.exploreDone : {};
        s.exploreDone = Object.fromEntries(EXPLORE_SPOTS.map(sp => [sp, Number.isInteger(done[sp]) && done[sp] > 0 ? done[sp] : 0]));
        grantFirstTickets(s);
    }

    /* ── 수색 이야기 — `visit_story.csv` [신설 2026-11-14 · SCREEN_DESIGN §8-1 · ADR-1125 · INTERFACE §2-7] ──
       수색 줄에 등록한 영웅이 「어디서 무엇을 하나」 — 죄종마다 **줄기**(chain) 몇 개 · 줄기마다 **단계**(step)가 이어진다.
       **표시뿐이다** — 수색 결과 · 정산 · rng 와 무관(10-19 에 지운 `search_story` 와 다르다). 코드가 아는 것은 「구간마다 한 단계」뿐이다 */
    const visitStoryRows = deps.visitStories ?? [];
    /** 죄종 → 줄기 배열(줄기 번호 순) → 단계 행(단계 번호 순). 로드 때 한 번 묶고 검증한다 — 모르는 죄종 · 줄이 없는 죄종 · 단계가 1부터 연속이 아님 · 빈 문구면 throw */
    const visitChains = (() => {
        const bad = why => { throw new Error(`visit_story: ${why}`); };
        const bySin = {};
        for (const r of visitStoryRows) {
            if (!r.story_id) bad('story_id 가 없다');
            if (!(deps.sins ?? []).includes(r.sin)) bad(`${r.story_id} — 죄종 '${r.sin}'`);
            if (!(r.chain >= 1) || !(r.step >= 1)) bad(`${r.story_id} — chain ${r.chain} · step ${r.step}`);
            if (!r.doing_kr || !r.doing_en || !r.done_kr || !r.done_en) bad(`${r.story_id} — 문구가 비었다`);
            ((bySin[r.sin] ??= {})[r.chain] ??= []).push(r);
        }
        const out = {};
        for (const sin of deps.sins ?? []) {
            const chains = bySin[sin];
            if (!chains) bad(`죄종 '${sin}' 의 줄이 없다`);
            out[sin] = Object.keys(chains).map(Number).sort((a, b) => a - b).map(c => {
                const steps = chains[c].slice().sort((a, b) => a.step - b.step);
                steps.forEach((r, i) => { if (r.step !== i + 1) bad(`${sin} 줄기 ${c} — step 이 1부터 연속이 아니다 (${r.story_id})`); });
                return steps;
            });
        }
        return out;
    })();
    /**
     * 수색 이야기 — 상태 불변 · **rng 0** · 저장하지 않는다. 그 영웅이 **이번 수색을 나선 시각**(시계의 `from` — 없으면 등록 시각 `labSince`)부터
     * `[balance.csv:visit_do_minutes]` 분마다 한 단계씩 나아간다 — 지난 구간 수 `s` 의 최근 `[balance.csv:visit_do_lines]` 단계만 낸다(아직 안 온 단계는 없다).
     * **데려오고 다시 나서면 첫 줄부터**(2026-11-16 사용자 「방문에 나오고 나면 새로운 영웅을 찾으러 갈 때 문구가 첫 줄로」 · R508) ·
     * 찾은 영웅을 들고 밖에서 기다리는 동안은 찾은 순간(`nextAt`)에 선다(다음 단계 없음).
     * 단계 순서 = 그 죄종의 줄기를 이은 것 · 첫 줄기 = (uid 숫자 + 몇 번째 수색 `trip`) % 줄기 수(같은 죄종 둘이 다른 줄기로 · 수색마다 다음 줄기로 시작한다) · 끝 다음은 처음으로.
     * → `{lines: [{row, done}], nextAt}` — `done` = 지난 단계(`done_*` 문구) · 마지막 줄만 지금 단계(`doing_*`) · `nextAt` = 다음 단계가 서는 시각(기다리는 동안 null).
     *   수색 줄에 없으면 `{lines: [], nextAt: null}`
     */
    function visitStory(state, uid, now) {
        const h = heroById(state, uid);
        if (!h || seatRow(labSeatOf(state, uid))?.kind !== 'visit') return { lines: [], nextAt: null };   // 수색 칸만 — 의뢰 칸은 자리만 (R615)
        const chains = visitChains[h.sin] ?? [];
        const flat = chains.flat();
        if (!flat.length) return { lines: [], nextAt: null };
        const span = B.visit_do_minutes * 60000;
        const c = state.visitHeroes?.[uid];
        if (c?.rest) return { lines: [], nextAt: null };   // 선술집에서 쉰다 — 화면이 쉬는 줄 하나를 든다 (R532)
        const since = Number.isFinite(c?.from) ? c.from : state.labSince?.[uid] ?? now;
        const end = c?.held ? Math.min(now, c.nextAt) : now;   // 찾은 영웅을 들고 기다리면 찾은 순간에 선다
        const s = Math.max(0, Math.floor((end - since) / span));
        const trip = Number.isInteger(c?.trip) && c.trip > 0 ? c.trip : 0;
        const first = ((Number(String(uid).replace(/\D/g, '')) || 0) + trip) % chains.length;
        const start = chains.slice(0, first).reduce((a, c) => a + c.length, 0);
        const n = Math.max(1, Math.floor(B.visit_do_lines));
        const lines = [];
        for (let k = Math.max(0, s - n + 1); k <= s; k++) lines.push({ row: flat[(start + k) % flat.length], done: k < s });
        return { lines, nextAt: c?.held ? null : since + (s + 1) * span };
    }

    /* ── 파티 전술 — 칸 해금(지휘 천막 랭크 · R137) — 칸 셋 · 가방 · 장착 · 인챈트 · 분해 · 드랍 · 첫 카드는 아래 「작전 카드」 (R586) ── */

    /** 로스터 합산 레벨 = **로스터 전원의 레벨 합.** 파티 3명이 아니라 보유 영웅 전부다 — 벤치를 키워도 오른다 · 전술 칸 화면이 읽는다(`tacticState` · 건설 문턱 `total:` 은 2026-11-24 걷었다 · R571) */
    const totalLevel = state => state.heroes.reduce((a, h) => a + (h.level ?? 1), 0);

    /* ── 건설 — 건물 랭크가 기능을 연다 (construction_draft §11 · INTERFACE §2-7 · §2-14 · R137) ──
       **무엇을 여는지는 표가 정하고 `construction.js` 가 센다** — 여기는 세이브에서 셈의 입력(클리어 · 레벨 · 재화)을 모아 넘기고,
       짓기의 비용을 치르고, 게임이 묻는 **창구**를 낸다: 열렸나(`hasFeature`) · 몇 개인가(`limitsOf`) · 무엇을 지어야 열리나(`needOf`).
       기능 자리마다 `hasFeature` 한 줄이 서 있고(거절 코드 `unbuilt`) 상한은 `limitsOf` 가 더하기를 얹는다 (2단계 2026-09-22) */

    /** 로스터 최고 영웅 레벨 — 문턱 `hero:` */
    const topLevel = state => state.heroes.reduce((a, h) => Math.max(a, h.level ?? 1), 0);
    /** 진행의 입력 — 문턱 조건 중 깬 칸이 읽는 값 (`construction.check`) · `diffCleared` = 다음 단을 여는 칸(`DIFF_GATE`)을 **그 단에서** 깬 단 — 문턱 `difficulty:` (R362) ·
     *  `clearedIn` = 첫 단 밖의 단마다 깬 칸 — 문턱 `chapter:<장>:<단>` (R363) · 기록이 없는 판(새 게임을 만드는 도중 · 건물만 든 판)은 깬 칸이 없다 —
     *  편성 · 보유 칸의 문턱(`limitsOf`)도 이것을 읽는다 (2026-11-24 · R571) */
    function progressCtx(state) {
        const p = state?.progress;
        if (!p) return { cleared: new Set(), clearedIn: {}, diffCleared: new Set() };
        const list = d => (d === BASE_DIFF ? p.cleared : p.clearedIn?.[d]) ?? [];
        return {
            cleared: new Set(list(BASE_DIFF)),
            clearedIn: Object.fromEntries(DIFF_IDS.filter(d => d !== BASE_DIFF).map(d => [d, new Set(list(d))])),
            diffCleared: new Set(DIFF_GATE == null ? [] : DIFF_IDS.filter(d => list(d).includes(DIFF_GATE))),
        };
    }
    /** 셈의 입력 — 진행(`progressCtx`) + 로스터 최고 레벨(문턱 `hero:`) */
    const buildCtx = state => ({ ...progressCtx(state), topLevel: topLevel(state) });
    /** 가진 재화 — 자원 둘 + 재료 사다리(가루 포함 · v43 · R373). 비용 칸이 적을 수 있는 이름과 같다 */
    const RESOURCE_KEYS = ['gold', 'stigma'];
    const walletOf = state => ({ ...(state.materials ?? {}), ...Object.fromEntries(RESOURCE_KEYS.map(k => [k, state.resources[k] ?? 0])) });

    /**
     * 건설 탭이 읽는 한 벌 — 건물마다 지금 랭크 · **다음 랭크 판정**(`construction.nextState` — 조건 · 비용 · 여는 것 · err) ·
     *   **랭크마다 한 줄**(지었나 · 여는 것(준비 중 표시) · 조건(지금 값 포함) — 비용은 다음 랭크의 `next` 만 든다) · 탭마다 열렸나(`construction.tabs`).
     *   `built` / `total` = 지은 랭크 수 / 표의 랭크 수. rng 0 · 상태 불변
     * @returns `{built, total, tabs: {tab: bool}, buildings: [{id, name, tab, tabIds, rank, maxRank, next, ranks: [{rank, built, effects, require}]}]}` · `tabIds` = 붙는 탭 전부(R339)
     */
    function constructionState(state) {
        const ctx = buildCtx(state), wallet = walletOf(state);
        const buildings = CN.list.map(b => {
            const rank = state.buildings[b.id] ?? 0;
            const ranks = Array.from({ length: b.maxRank }, (_, i) => {
                const info = CN.rankInfo(b.id, i + 1);
                // 더하기에 `total` — 그 건물을 이 랭크까지 지었을 때의 합(「파티 전술 레벨 n 해금」 같은 누적 문장)
                const upto = CN.opened({ [b.id]: i + 1 }).adds;
                const effects = info.effects.map(e => (e.kind === 'add' ? { ...e, total: upto[e.target] ?? 0 } : e));
                return { rank: i + 1, built: i < rank, pending: info.pending, effects, require: CN.check(info.require, ctx, state.buildings) };
            });
            return { id: b.id, name: b.name, tab: b.tab, tabIds: b.tabIds, rank, maxRank: b.maxRank, next: CN.nextState(b.id, state.buildings, ctx, wallet), ranks };
        });
        return {
            built: buildings.reduce((a, b) => a + b.rank, 0), total: buildings.reduce((a, b) => a + b.maxRank, 0),
            tabs: CN.tabs(openRanks(state)), buildings,
        };
    }

    /**
     * 탭 할 일 점 [신설 2026-10-16 · SCREEN_DESIGN §1 · ADR-0637] — 탭마다 **하면 꺼지는 일**이 기다리나. 키 = 화면 탭 id(`constructionState.tabs` 와 같은 어휘).
     *   건설 = 다음 랭크를 지금 지을 수 있는 건물(부지 초록 점과 같은 `CN.nextState`) · 선술집 = 수색 칸에 누가 기다린다(출처 무관 ·
     *   ~~보관 수색 결과 · 끝난 나간 수색~~ 2026-10-19) · 다 채운 의뢰 · 받을 수 있는 의뢰(게시판이 열렸고 받아 둔 수 < 동시 한도 —
     *   카드가 아니라 남은 자리로 잰다: 게시판은 화면이 그릴 때 채워 막 열린 판은 0장이다 · 2026-11-12 ADR-1062) · 상점 = 특수상인이 와 있다 · 탐험 = 끝난 탐험.
     *   **정산하지 않는다** — 시계가 지났어도 아직 안 온 사람은 안 센다(앱 시계가 `visitSettle` 을 먼저 부른다).
     *   연구소(`resource`) = 지금은 언제나 거짓(2026-11-29 · R612 — 대장간 줄이 장비를 안 만들어 칸이 없다 · ~~공용 장비 칸에 장비가 있다~~ R574 D10 · 키는 탭 어휘라 남긴다).
     *   흐린 탭은 안 본다(화면이 안 단다) · rng 0 · 상태 불변 — 앱 시계가 1초에 한 번 부른다
     * @returns `{research, tavern, shop, explore, resource}` (bool)
     */
    function navTodo(state, now) {
        const ctx = buildCtx(state), wallet = walletOf(state), cm = commissionState(state);
        return {
            research: CN.list.some(b => !CN.nextState(b.id, state.buildings, ctx, wallet).err),
            tavern: (state.joins ?? []).length > 0 || cm.cards.some(c => c.taken && c.done) || (cm.open && cm.taken < cm.slots),
            shop: hasFeature(state, 'shop_special') && shopVisit(state, now).here,
            explore: (state.exploreResults ?? []).some(r => r && !r.seen),   // 안 본 탐험 판 결과 (R590 — ~~끝난 시간제 탐험~~)
            resource: false,
        };
    }

    /* ── 메인미션 [신설 2026-11-17 · R524 · main_mission_design.md · INTERFACE §2-7 · §4 · §5] ──
       노말 클리어까지의 길잡이 — 표(`main_mission.csv`) 행 순서가 줄 순서다. **미션은 아무것도 열지 않는다**(문은 보스 · 건물 랭크 그대로).
       판정 = 기록(`mainMission.met` — 한 번 채우면 남는다) 또는 지금 조건 · 보상은 채운 줄이면 순서와 무관하게 받는다 · 상자는 여기서만 나온다. */
    const MM_CONDS = ['battle', 'build', 'clear', 'fame', 'count', 'event', 'reg', 'runs', 'spot'];   // 조건 어휘 (INTERFACE §5-3) · ~~research 연구 시작~~ 2026-11-30 · R618 D19 걷음(c1_research 행과 함께)
    const MM_COUNTERS = ['upgrade', 'gamble', 'explore', 'tacticEquip'];   // `count` 가 읽는 카운터 · `tacticEquip` = 작전 카드 장착 회차 (R586 — ~~`tactic` 전술 리롤~~ R583)
    // `event` 가 읽는 사건 — `hire` · `book` · `salvage` 는 의뢰 대조 고리(`commissionNote`)의 이름 · `equip`(R538) · `mastery` · `take` · `sell` · `potion`(R583)은 그 행동이 직접 적는다
    const MM_EVENTS = ['hire', 'book', 'equip', 'salvage', 'mastery', 'take', 'sell', 'potion'];
    const MM_BOOK_SALT = 0x3A11;                              // 책 보상 스트림 (INTERFACE §5-1)
    const MM_BOX = { box_weapon: 'weapon', box_armor: 'armor' };
    const MM_BOX_TIER = 'low';                                // 메인미션 상자는 하급 (base_expedition_design §1-6)
    /** 표 — 시스템을 만들 때 한 번 검사한다(모르는 조건 · 대상 · 보상이면 던진다) · 보상은 `{gold, materials, potions, boxes:{weapon, armor}, books}` */
    const mainMissions = (() => {
        const bad = why => { throw new Error(`main_mission: ${why}`); };
        const seen = new Set();
        const matIds = new Set([...(deps.labMaterials ?? []).map(m => m.id), DUST_ID]);
        const potionIds = new Set((deps.potions ?? []).map(p => p.id));
        const maxRank = Object.fromEntries(CN.list.map(b => [b.id, b.maxRank]));
        return (deps.mainMissions ?? []).map((r, index) => {
            const id = String(r.mission_id ?? '');
            if (!id || seen.has(id)) bad(`mission_id '${id}'`);
            seen.add(id);
            const cond = r.cond, raw = r.target, need = Number(r.need);
            const target = raw == null || raw === '' || raw === '-' ? null : cond === 'clear' ? Number(raw) : String(raw);
            if (!MM_CONDS.includes(cond)) bad(`${id} — 모르는 조건 '${cond}'`);
            if (!(Number.isInteger(need) && need >= 1)) bad(`${id} — need '${r.need}'`);
            // 건물 — 표에 있으면 랭크가 최대 안이어야 한다 · 표에 없는 건물(시험이 갈아 끼운 건설 표)은 그 줄이 안 채워질 뿐이다 (실제 표의 건물은 단정이 본다)
            const okTarget = cond === 'build' ? typeof target === 'string' && (!Object.hasOwn(maxRank, target) || need <= maxRank[target])
                : cond === 'clear' ? !!deps.stages[target]
                : cond === 'count' ? MM_COUNTERS.includes(target)
                : cond === 'event' ? MM_EVENTS.includes(target)
                : cond === 'reg' ? LAB_LINES.includes(target)
                : cond === 'spot' ? Object.hasOwn(EXPLORE_SPOT_FEATURE, target)
                : target === null;
            if (!okTarget) bad(`${id} — ${cond} 대상 '${raw}'`);
            const reward = { gold: 0, materials: {}, potions: {}, boxes: { weapon: 0, armor: 0 }, books: 0 };
            for (const tok of String(r.reward ?? '').split('|').filter(x => x && x !== '-')) {
                const [key, num] = tok.split(':'), n = Number(num);
                if (!(Number.isInteger(n) && n >= 1)) bad(`${id} — 보상 '${tok}'`);
                if (key === 'gold') reward.gold += n;
                else if (key === 'book') reward.books += n;
                else if (Object.hasOwn(MM_BOX, key)) reward.boxes[MM_BOX[key]] += n;
                else if (matIds.has(key)) reward.materials[key] = (reward.materials[key] ?? 0) + n;
                else if (potionIds.has(key)) reward.potions[key] = (reward.potions[key] ?? 0) + n;
                else bad(`${id} — 모르는 보상 '${key}'`);
            }
            return { id, index, chapter: Number(r.chapter), cond, target, need, reward };
        });
    })();
    const mmOf = state => (state.mainMission ??= { met: [], got: [], ev: [] });
    /** 사건 하나를 적는다 — 처음 한 번만 (`commissionNote` · `equip` 이 부른다) · rng 0 */
    function mmNoteEvent(state, on) {
        const mm = mmOf(state);
        if (!mm.ev.includes(on)) mm.ev.push(on);
    }
    /** 그 줄의 지금 진행 수 — `need` 에 닿으면 채운 것 · 셀 수 없는 조건은 0 또는 `need` · rng 0 · 상태 불변 */
    function mmLive(state, m) {
        const hit = ok => (ok ? m.need : 0);
        switch (m.cond) {
            case 'battle': return Math.min(m.need, state.counters?.battle ?? 0);
            case 'build': return hit((state.buildings?.[m.target] ?? 0) >= m.need);
            case 'clear': return hit(stageCleared(state, m.target, BASE_DIFF));
            case 'fame': return Math.min(m.need, fameXp(state));
            case 'count': return Math.min(m.need, state.counters?.[m.target] ?? 0);
            case 'event': return hit((state.mainMission?.ev ?? []).includes(m.target));
            case 'reg': return hit(state.heroes.some(h => labRegOf(state, h.uid) === m.target));   // 그 줄 칸에 누가 앉았나 (R615 — `labReg` 값이 칸 id)
            case 'runs': return Math.min(m.need, (state.runs ?? []).filter(r => r?.active).length);
            case 'spot': return Math.min(m.need, state.exploreDone?.[m.target] ?? 0);   // 그 지점 판 **완수** 횟수 (R590 — ~~나가 있기만 하면~~)
        }
        return 0;
    }
    /** 메인미션 — 줄마다 판정 · 지금 줄 · 받을 줄 (INTERFACE §2-7) · rng 0 · 상태 불변 */
    function mainMissionState(state) {
        const met = new Set(state.mainMission?.met ?? []), got = new Set(state.mainMission?.got ?? []);
        const list = mainMissions.map(m => {
            const live = mmLive(state, m), isMet = met.has(m.id) || live >= m.need;
            return { id: m.id, index: m.index, chapter: m.chapter, cond: m.cond, target: m.target, need: m.need,
                have: isMet ? m.need : live, met: isMet, got: got.has(m.id), reward: clone(m.reward) };
        });
        return { list, current: list.find(x => !x.met) ?? null, claimable: list.filter(x => x.met && !x.got),
            got: list.filter(x => x.got).length, total: list.length };
    }
    /** 지금 참인 줄을 기록에 더한다 — 새로 더한 id 를 낸다 · 한 번 채운 줄은 남는다 · rng 0 */
    function mainMissionSync(state) {
        const mm = mmOf(state), fresh = [];
        for (const m of mainMissions) if (!mm.met.includes(m.id) && mmLive(state, m) >= m.need) { mm.met.push(m.id); fresh.push(m.id); }
        return fresh;
    }
    /** 책 보상 후보 — 로스터 영웅의 직업(로스터 순 · 중복 없음)마다 1티어 직업 스킬 중 책이 되는 것(`skill.csv` 순) */
    const mmBookPool = state => [...new Set(state.heroes.map(h => h.cls))].flatMap(cls => (SK?.list ?? [])
        .filter(d => d.ownerKind === 'job' && d.ownerId === cls && d.tier === 1 && bookable(d.id)).map(d => d.id));
    /**
     * 채운 줄의 보상을 받는다 — 순서와 무관 · 골드 → 재료 → 물약 → 상자(창고 · 새 칸이 없으면 우편함) → 책(§5-1 「메인미션 책」).
     * err: `missing` · `claimed` · `notMet`. 의뢰 · 명성은 안 움직인다 (INTERFACE §2-7)
     */
    function mainMissionClaim(state, id) {
        const m = mainMissions.find(x => x.id === id);
        if (!m) return { ok: false, err: 'missing' };
        const mm = mmOf(state);
        if (mm.got.includes(id)) return { ok: false, err: 'claimed' };
        if (!mm.met.includes(id) && mmLive(state, m) < m.need) return { ok: false, err: 'notMet' };
        if (!mm.met.includes(id)) mm.met.push(id);
        mm.got.push(id);
        const rw = m.reward, out = { gold: rw.gold, materials: { ...rw.materials }, potions: { ...rw.potions }, boxes: [], books: [] };
        state.resources.gold += rw.gold;
        for (const [k, n] of Object.entries(rw.materials)) addMat(state, k, n);   // 드롭이 아니라 의뢰 「재료」 는 안 센다
        state.potions = state.potions ?? {};
        for (const [k, n] of Object.entries(rw.potions)) state.potions[k] = (state.potions[k] ?? 0) + n;
        for (const kind of BOX_KINDS) for (let k = 0; k < rw.boxes[kind]; k++) {
            const mail = !putBox(state, state.stash, kind, MM_BOX_TIER, capOf(state, 'stash'));
            if (mail) {
                state.counters.mail = (state.counters.mail ?? 0) + 1;
                (state.mail ??= []).push({ id: state.counters.mail, kind, tier: MM_BOX_TIER, no: 1, mission: id });
            }
            out.boxes.push({ kind, tier: MM_BOX_TIER, mail });
        }
        if (rw.books > 0) {
            const pool = mmBookPool(state);
            // 소비 순서 — 책 한 권마다 1회 · 제 스트림(그 줄의 순번)이라 다른 수열과 안 섞인다 · 후보가 없으면 굴리지 않는다 (INTERFACE §5-2)
            const r = pool.length ? makeRng(seedOf(state, MM_BOOK_SALT, m.index)) : null;
            for (let k = 0; r && k < rw.books; k++) {
                const bid = pool[Math.floor(r() * pool.length)];
                addBook(state, bid);
                out.books.push(bid);
            }
        }
        return { ok: true, id, reward: out };
    }

    /**
     * 상단 종 알림 — 원정 준비 점검 하나 + 처리 대기 목록 (2026-10-30 · INTERFACE §2).
     * 같은 칸 미클리어가 이어지면 원정 준비 점검을 안내한다 — 초보 안내(첫 의뢰 수령까지)는 2026-11-17 걷었다(다음 목표는 메인미션 · R524). 안내가 있으면 전체 개수에 한 건을 더한다.
     * 완료 의뢰 · 탐험 · 대기 영웅 · 사용 가능한 마스터리 포인트는 실제 처리할 때까지 남는다.
     * 정산하거나 결과를 굴리지 않는다 — 특히 exploreState 는 완료 보상을 미리 굴리므로 여기서 부르지 않는다.
     * 최근 재접속 생산분을 먼저 보여준다 · rng 0 · 상태 불변.
     */
    function notificationState(state, now) {
        const cm = commissionState(state), items = [];
        const receipt = state.offlineReceipt;
        if (receipt) items.push({ id: `offline:${receipt.at}`, kind: 'offline', tab: 'resource', receipt });
        if (cm.open) for (const c of cm.cards) if (c.taken && c.done)
            items.push({ id: `commission:${c.no}`, kind: 'commission', tab: 'tavern', target: { commission: c.no } });
        // 안 본 탐험 판 결과 — 결과 카드를 열면(`exploreSeen`) 걷힌다 (R590 · ADR-0692 — ~~끝난 시간제 탐험~~)
        if (hasFeature(state, 'explore')) for (const r of state.exploreResults ?? [])
            if (r && !r.seen) items.push({ id: `explore:${r.no}`, kind: 'explore', tab: 'explore', target: { chapter: r.chapter, spot: r.spot, preset: r.preset, outcome: r.outcome } });
        if (hasFeature(state, 'lab_visit')) for (const j of state.joins ?? [])
            items.push({ id: `join:${j.no}`, kind: 'join', tab: 'tavern', target: { join: j.no } });
        for (const h of state.heroes) {
            if (!(h.masteryPoints > 0)) continue;
            const mastery = masteryState(state, h.uid);
            const advance = advanceState(state, h.uid, now).hero;
            if (mastery.nodes.some(n => n.canLearn) || advance.canLearn || advance.canRank)
                // 확인한 뒤 다음 레벨업에서 받은 포인트는 새 알림으로 보인다. 일부 배분은 같은 알림을 갱신한다.
                items.push({ id: `mastery:${h.uid}:${h.level}`, kind: 'mastery', tab: 'character',
                    target: { hero: h.uid }, points: mastery.points });
        }

        // 같은 칸 재도전 중인 부대의 최근 완료 기록만 본다. 현재 편성과 실제 출정 인원은 다를 수 있다.
        //   `between` = 건너뛰고 세는 칸 — 챕터보스는 진 뒤 앞 칸과 번갈아 돌아(`lostStageOf`) 사이의 앞 칸 런이 연속을 안 끊는다 (2026-11-02 · R417)
        const lostStreak = (slot, stageId, difficulty, between = null) => {
            let attempts = 0;
            for (const report of state.reports ?? []) {
                if ((report.preset ?? 1) !== slot.preset || report.reason === null) continue;
                if ((report.difficulty ?? BASE_DIFF) === difficulty && report.stageId === between
                    && ['clear', 'wipe', 'timeout'].includes(report.reason)) continue;
                if (report.stageId !== stageId || (report.difficulty ?? BASE_DIFF) !== difficulty
                    || report.won || !['wipe', 'timeout'].includes(report.reason)) break;
                attempts++;
            }
            return attempts;
        };
        let retryGuide = null;
        for (const slot of state.runs ?? []) {
            if (!slot || !(slot.active || slot.auto === true)) continue;
            const difficulty = slot.difficulty ?? BASE_DIFF;
            let stageId = slot.stageId, attempts = lostStreak(slot, stageId, difficulty);
            // 그 부대가 챕터보스 칸이거나 그 앞 칸이면 보스 패배도 센다 — 긴 쪽이 안내의 칸이다
            const after = deps.stageOrder[deps.stageOrder.indexOf(slot.stageId) + 1];
            const boss = isChapterBoss(slot.stageId) ? slot.stageId : isChapterBoss(after) ? after : null;
            if (boss != null) {
                const lost = lostStreak(slot, boss, difficulty, deps.stageOrder[deps.stageOrder.indexOf(boss) - 1]);
                if (lost > attempts) { stageId = boss; attempts = lost; }
            }
            const hero = runParty(state, slot.preset).find(uid => heroById(state, uid));
            if (hero && attempts >= B.expedition_retry_guide_runs
                && (!retryGuide || attempts > retryGuide.target.attempts)) {
                retryGuide = { id: 'retryPreparation', tab: 'character',
                    target: { preset: slot.preset, hero, stageId, difficulty, attempts } };
            }
        }
        const guide = retryGuide;
        return { guide, items, count: items.length + (guide ? 1 : 0) };
    }

    /**
     * 다음 랭크를 짓는다 — **한 칸씩 · 즉시 · 되돌림 없음**(construction_draft 원칙 5). 판정은 `constructionState` 와 같은 것 하나다.
     * err: `missing` · `maxRank` · `pending`(여는 것이 전부 준비 중) · `locked`(조건 미달) · `gold` · `materials`. 비용을 치르고 랭크 +1 · rng 0
     */
    function construct(state, buildingId, now = state.savedAt) {
        const nx = CN.nextState(buildingId, state.buildings, buildCtx(state), walletOf(state));
        if (nx.err) return { ok: false, err: nx.err };
        // 연구소 랭크는 지점을 · 선술집 도박장은 연구소 도박장 줄을 연다 — 앞뒤로 정산해 새로 열린 줄 · 단계만 지금부터 흐르게 (2026-10-21 · R298)
        const labTouch = buildingId === 'resource' || buildingId === 'tavern' || buildingId === 'library';
        if (labTouch) labSettle(state, now);
        for (const c of nx.cost) {
            if (RESOURCE_KEYS.includes(c.res)) state.resources[c.res] -= c.need;
            else state.materials[c.res] -= c.need;
        }
        state.buildings[buildingId] = nx.rank;
        if (labTouch) labSettle(state, now);   // 새 장소만 지금부터 생산
        grantStarters(state);   // 작전 카드 칸이 처음 열리면 그 칸의 첫 카드 한 장 (지휘 천막 r2 · r3 · R586 · 칸 1 은 새 게임의 시작 카드가 그 자리 · 2026-11-30 · rng 0)
        // 편성 수 · 물약 칸 수가 더하기로 늘었으면 **그 자리를 곧바로 붙인다**(빈 편성 · 빈 칸 — 불러오기와 같은 `fitPresets`) · 줄어드는 길은 없다
        //   부대 자리도 편성과 같은 길이로 맞춘다(`fitRuns` · R156 · R319 — 편성은 2026-11-24 부터 진행이 늘린다: `growSquads` · R571)
        state.presets = fitPresets(state, state.presets);
        state.runs = fitRuns(state, state.runs);
        state.bags = fitBags(state, state.bags);   // 새 편성은 빈 인벤토리를 갖고 연다 (v40 · ADR-0521)
        state.salvageRules = fitSalvageRules(state, state.salvageRules);   // 새 편성은 빈 자동 분해 규칙(= 전부 보존) · 빈 기록으로 연다 (v41 · R316)
        state.salvageLogs = fitSalvageLogs(state, state.salvageLogs);
        // 탐험 판 · 결과 자리도 편성 수에 · 탐험 랭크가 지점을 막 열었으면 첫 표 (R590 · D3)
        while ((state.exploreRuns ??= []).length < state.presets.length) state.exploreRuns.push(null);
        while ((state.exploreResults ??= []).length < state.presets.length) state.exploreResults.push(null);
        grantFirstTickets(state);
        return { ok: true, rank: nx.rank };
    }

    /** **창구 — 그 기능이 열렸나.** 모르는 이름이면 멈춘다(오타를 조용히 닫힌 기능으로 두지 않는다 · construction_draft §11-5) */
    function hasFeature(state, id) {
        if (CN_TARGETS[id]?.kind !== 'unlock') throw new Error(`state: hasFeature — 켜기 대상이 아니다 '${id}'`);
        return CN.opened(openRanks(state)).features.includes(id);
    }

    /**
     * **창구 — 무엇을 지어야 열리나** `{id, name, rank}` · 표에 없으면 null(`construction.reach`) — 잠긴 자리가 「선술집 2랭크」를 말할 때 읽는다.
     *   켜기는 이름만(`needOf('hire')`) · 더하기는 **기본값 위로 몇이 필요한가**(`needOf('tactic_slots', 3)` = 셋째 전술 칸 · 제작 레벨 · 물약 단계 · 전술 칸은 기본값이 0 이라 순번 그대로). 상태를 안 본다 ·
     *   장은 건물이 안 연다 — `chapterGate` (2026-10-22 · R319)
     */
    const needOf = (target, n = 1) => CN.reach(target, n);

    /**
     * 옵션 줄 버프가 세는 파티 — **편성 순서대로**(첫 칸이 리더 · tactic_card_design §6-1) · 죄종 · 직업 · 통솔 · **낀 장비의 죄종**(이름의 첫째 · 둘째 둘 다 — `item.sins` ·
     * 죄종 점수 · 2026-11-11 · R441 · R563). 세는 대상 = **파티**(기본은 칸을 읽는 편성의 파티 · 원정은 나간 인원을 넘긴다 · R92 · R122) — 벤치는 안 든다.
     * ~~`stats`(3랭크 짝 능력치 합 · R466)~~ 2026-11-25 걷음(R586 — 칸 조건이 사라졌다)
     */
    const partyMembers = (state, party = partyOf(state)) => party.map(uid => heroById(state, uid)).filter(Boolean)
        .map(h => ({ sin: h.sin, cls: h.cls, ldr: h.stats?.ldr ?? 0, gear: heroItems(state, h).flatMap(it => it.sins ?? []) }));

    /* ── 작전 카드 [2026-11-25 · R586 · tactic_card_design §3 · §5 · PLAN_tactic_cards_impl · INTERFACE §2-7] ──
       칸 셋(칸 번호 1 · 2 · 3 — `tactic.SLOTS` · 갈래 없음)이 편성마다 · 열린 칸 수는 계정(지휘 천막 1 · 2 · 3랭크) · 가방 · 조각 · 첫 카드는 계정 하나.
       **한 편성에 같은 카드 · 같은 태그 카드는 한 장**(`tactic.blockOf` — 장착이 막는다 · 2026-11-27 · PLAN_tactic_tags D3).
       카드는 **소모품**이다 — 장착하면 가방에서 한 장 빠지고 옵션 줄은 그때 굴린다 · 칸을 다른 카드로 바꾸면 옛 카드는 **줄째 「사용한 카드」로 보관된다**
       (계정 하나 · `tactic_used_cap` · 2026-11-26 · R589 — ~~사라진다(D7)~~) · 나가 있는 편성의 칸에서는 카드를 못 뺀다 */

    /** 그 편성의 칸에서 카드를 뺄 수 없는 까닭 — 탐험 중 `'exploring'` · 원정 중(칸 사이 포함) `'running'` · 아니면 null (편성 명단 잠금과 같은 판정 · R491 · R589) */
    const tacticLock = (state, no) => (exploreOfPreset(state, no) ? 'exploring' : runningNos(state).includes(no) ? 'running' : null);
    /** 사용한 카드 보관 수 — 계정 하나 · 모든 칸 (R589) */
    const usedCount = state => (Array.isArray(state.tacticUsed) ? state.tacticUsed.length : 0);
    /** 칸에서 빠진 카드를 보관 맨 앞에 — 줄째 (R589) · in-place */
    function storeUsed(state, card) {
        state.tacticUsed = Array.isArray(state.tacticUsed) ? state.tacticUsed : [];
        state.tacticUsed.unshift(card);
    }
    /** 보관 — **읽을 수 있는** 카드 `[{i, card, grade, lines}]`(`i` = 세이브 자리 · 줄은 `tactic.lineOf` 가 읽는 것만) · 조회는 세이브를 안 바꾼다 */
    const usedList = state => (Array.isArray(state.tacticUsed) ? state.tacticUsed : [])
        .map((x, i) => ({ i, x, card: x && typeof x === 'object' ? TC.cardById(x.card) : null }))
        .filter(e => e.card && TC.GRADES.includes(e.x.grade))
        .map(e => ({ i: e.i, card: e.card, grade: e.x.grade, lines: (Array.isArray(e.x.lines) ? e.x.lines : []).map(l => TC.lineOf(l)).filter(Boolean) }));

    /** 열린 칸 수 — `limitsOf(state).tacticSlots`(관리자 모드면 다 지은 값)를 칸 수(`tactic_slot_count`)에서 자른다 · 계정이라 모든 편성이 같다 */
    const tacticOpen = state => Math.min(limitsOf(state).tacticSlots, TC.SLOTS.length);
    /** **실제로 지은** 지휘 천막 랭크가 연 칸 수 — 첫 카드가 센다(관리자 모드 `openAll` 은 안 센다 · INTERFACE §2-7 「첫 카드」) */
    const tacticBuilt = state => Math.min(CN.opened(state?.buildings ?? {}).adds.tactic_slots ?? 0, TC.SLOTS.length);
    /** 그 편성의 칸 셋 세이브 — 번호가 틀리면 고른 편성 (`partyUnits` 와 같은 대체) · 모양이 틀린 것(옛 세이브를 꽂은 단정)은 빈 칸으로 읽는다 */
    const tacticsOf = (state, no) => {
        const t = (presetAt(state, no) ?? curPreset(state))?.tactics;
        return t && typeof t === 'object' && TC.SLOTS.every(s => s in t) ? t : emptyTactics();
    };
    /**
     * 칸마다 **읽을 수 있는** 카드 · 줄 — 칸 순 `[{slot, open, card, grade, saved, lines}]`. 카드가 표에 없으면 빈 칸 · 줄은 `tactic.lineOf` 가 읽는 것만
     *   (`i` = 세이브의 줄 자리). 조회는 세이브를 안 바꾼다. `openOnly` 면 열린 칸만 · 카드가 든 칸만(효과는 열린 칸만 — `tacticBonus` · `tacticRules` · 출발 스냅숏)
     */
    function slotLines(state, no = state.preset, openOnly = true) {
        const t = tacticsOf(state, no), open = tacticOpen(state);
        return TC.SLOTS.map((slot, k) => {
            const x = t[slot];
            const card = x && TC.cardById(x?.card) && TC.GRADES.includes(x.grade) ? TC.cardById(x.card) : null;
            const lines = card ? (Array.isArray(x.lines) ? x.lines : []).map((l, i) => ({ i, line: TC.lineOf(l) })).filter(e => e.line) : [];
            return { slot, open: k < open, card, grade: card ? x.grade : null, saved: card ? x : null, lines: lines.map(e => e.line), at: lines.map(e => e.i) };
        }).filter(s => !openOnly || (s.open && s.card))
            // 효과는 **앞 칸이 막지 않는 카드만** — 장착이 같은 카드 · 같은 태그를 막지만 세이브 · CSV 태그가 바뀐 판에서도 규칙이 두 번 서지 않게(전투는 같은 규칙 둘을 던진다 · 결투장 `liveSlots` 와 같은 규칙 · 2026-11-27)
            .filter((s, k, all) => !openOnly || TC.blockOf(s.card.id, all.slice(0, k).map(x => x.card.id)) === null);
    }
    /** 가방 — `[{key, card, grade, n}]` · 카드 행 순 → 등급 순 · 읽을 수 없는 키는 안 낸다(세이브는 안 바꾼다) */
    const tacticBagList = state => {
        const order = new Map(TC.cards.map((c, i) => [c.id, i]));
        return Object.entries(state.tacticBag ?? {}).map(([key, n]) => ({ key, ref: TC.parseKey(key), n }))
            .filter(e => e.ref && Number.isInteger(e.n) && e.n >= 1)
            .sort((a, b) => order.get(a.ref.card) - order.get(b.ref.card) || TC.GRADES.indexOf(a.ref.grade) - TC.GRADES.indexOf(b.ref.grade))
            .map(e => ({ key: e.key, card: TC.cardById(e.ref.card), grade: e.ref.grade, n: e.n }));
    };
    /** 가방에 카드 한 장(또는 `n` 장) — 키는 `tactic.keyOf` · in-place · rng 0 */
    function addTacticCard(state, card, grade, n = 1) {
        const key = TC.keyOf(card, grade);
        if (!key || !(n > 0)) return;
        state.tacticBag = state.tacticBag && typeof state.tacticBag === 'object' ? state.tacticBag : {};
        state.tacticBag[key] = (state.tacticBag[key] ?? 0) + n;
    }
    /** 가방에서 `n` 장 — 0 이면 키를 지운다 · 부르는 쪽이 장수를 이미 확인했다 */
    function takeTacticCard(state, key, n = 1) {
        const left = (state.tacticBag?.[key] ?? 0) - n;
        if (left > 0) state.tacticBag[key] = left; else delete state.tacticBag[key];
    }

    /**
     * 첫 카드 [D9 · D10 · INTERFACE §2-7 「첫 카드 · 카드 드랍」] — 준 칸은 `tacticStarter` 에 칸 번호로 적는다(두 번 안 준다) · 두 갈래:
     *   ① **칸 1 = 시작 카드 — 칸이 열리기 전에 준다** [2026-11-30 사용자 「처음에 선택하는 영웅에 따라 전열1 전열2가 결정되니까 여기에 맞는걸로 일반으로」 · 「장착안되있는걸로」] —
     *      편성 1 진형의 카드(`tactic.startOf` — `tactic_card.csv:start_tpl` · 전열 2 · 후열 1 = 방패진 · 전열 1 · 후열 2 = 선봉 방벽)를 `common` 으로 한 장 **가방에**(장착은 안 한다 —
     *      지휘 천막을 지어 칸 1 이 열리면 플레이어가 낀다 · 메인미션 「카드 장착」 줄) · 맞는 카드가 없는 진형이면 안 주고 준 것으로만 적는다 · ~~칸 1 이 열릴 때 일기토~~
     *   ② 칸 2 · 3 — **실제로 지은** 지휘 천막 랭크가 연 칸 중 아직 안 준 칸마다 그 칸의 첫 카드(`tactic.starterOf` — `tactic_card.csv:starter` · 칸 2 = 방패벽 · 칸 3 = 치중대)를 `common` 으로 한 장.
     *   새 게임 · 짓기(`construct`) · 불러오기(`deserialize` — v51 → v52 포함 · 시작 카드를 못 받은 옛 세이브는 이때 그 세이브의 편성 1 진형으로 받는다)가 부른다 · in-place · rng 0
     */
    function grantStarters(state) {
        const given = TC.SLOTS.filter(s => Array.isArray(state.tacticStarter) && state.tacticStarter.includes(s));
        const first = TC.SLOTS[0];
        if (!given.includes(first)) {
            const card = TC.startOf(state.presets?.[0]?.formation?.tpl);
            if (card) addTacticCard(state, card, TC.GRADES[0]);
            given.push(first);
        }
        for (const slot of TC.SLOTS.slice(0, tacticBuilt(state))) {
            if (given.includes(slot)) continue;
            const card = TC.starterOf(slot);
            if (card) addTacticCard(state, card, TC.GRADES[0]);
            given.push(slot);
        }
        state.tacticStarter = TC.SLOTS.filter(s => given.includes(s));
    }

    /** 작전 카드 드랍 등급 짝 — 처치 순간 등급(`killGrades`) → `tactic.dropRoll` 의 `kind` · 이 순서(정예 → 스테이지보스)가 한 몬스터 안의 굴림 순서다 (INTERFACE §5-3) */
    const TACTIC_DROP_KINDS = [['elite', 'elite'], ['stage_boss', 'boss']];
    const TACTIC_DROP_SALT = 0x7AD7, TACTIC_EQUIP_SALT = 0x7AE9, TACTIC_ENCHANT_SALT = 0x7AEC, TACTIC_SYNTH_SALT = 0x7AF1;   // 작전 카드 굴림 솔트 — 드랍 · 장착 · 인챈트 · 합성 (INTERFACE §5-1 · R586 · R611)
    /**
     * 이긴 라운드의 작전 카드 드랍 — 그 라운드 `killGrades` 의 몬스터 순 → 정예 → 스테이지보스 → 처치 수만큼, 마리마다 `counters.tacticDrop` 선증가 · 제 스트림 하나
     *   (`seedOf(state, 0x7AD7, n)` — **전리품 rng 흐름과 따로다** · 골든 무변동) · 떨어진 것은 가방에 넣고 `[{card, grade}]` 로 낸다 · 챕터보스 · 일반은 안 굴린다 (INTERFACE §5-2)
     */
    function rollTacticDrops(state, killGrades) {
        const out = [];
        for (const byGrade of Object.values(killGrades ?? {}))
            for (const [grade, kind] of TACTIC_DROP_KINDS)
                for (let k = 0; k < (byGrade?.[grade] ?? 0); k++) {
                    const n = (state.counters.tacticDrop ?? 0) + 1;
                    state.counters.tacticDrop = n;
                    const got = TC.dropRoll(makeRng(seedOf(state, TACTIC_DROP_SALT, n)), kind);
                    if (got) { addTacticCard(state, got.card, got.grade); out.push(got); }
                }
        return out;
    }

    /**
     * 작전 카드 칸 셋 · 가방 · 판 데이터 한 덩어리 [개정 2026-11-25 · R586 · INTERFACE §2-7 `tacticState`] — 판정은 전부 여기서 낸다(화면은 그리기만 한다).
     * `no` = 칸의 내용을 읽는 편성(기본 고른 편성 · 칸이 편성마다 · R129 · D14) · `party` = 리더 · 죄종 점수가 세는 인원(기본 그 편성의 파티).
     * 열린 칸 수는 계정이다 — **지휘 천막 랭크가 연다**(앞에서부터 `min(limitsOf(state).tacticSlots, 3)` 칸 · 잠긴 칸이 말할 건물은 `needOf('tactic_slots', 칸 순번)`).
     * 안 열린 칸에 든 카드도 보인다(효과는 열린 칸만). 세이브의 카드 · 옵션이 CSV 에서 사라졌으면 그 칸 · 줄을 안 읽는다 · 상태 불변 · rng 0
     */
    function tacticState(state, party, no = state.preset) {
        party = party ?? partyOf(state, no);
        const ctx = TC.contextOf(partyMembers(state, party));
        const gold = state.resources?.gold ?? 0;
        const bag = tacticBagList(state);
        // 줄 — `i` = 세이브의 줄 자리(인챈트가 받는 번호) · `range` = 그 줄 등급의 [lo, hi] · `option` = `tactic.lineOf` · 잰 값 = `tactic.measure`(`base` 버프 전 · `value` 적용 값)
        const lineOut = (line, i) => ({ i, id: line.id, grade: line.grade, m: line.m, range: TC.rangeOf(line.grade), option: line, ...TC.measure(line, ctx) });
        // 사용한 카드 (R589) — 줄은 이 편성 파티로 잰 적용 값 · 보관 수 · 칸 수는 계정 하나
        const used = usedList(state).map(u => ({ i: u.i, card: u.card, grade: u.grade, lines: u.lines.map((line, k) => lineOut(line, k)) }));
        const usedN = usedCount(state), usedCap = B.tactic_used_cap;
        const lock = tacticLock(state, no);
        const cur = slotLines(state, no, false);
        // 막는 칸 — 그 카드를 칸 `slot` 에 넣으면 같은 카드 · 같은 태그로 막는 **다른 칸**의 번호 · 없으면 null (안 열린 칸의 카드도 센다 · PLAN_tactic_tags D3 · D7)
        const blockAt = (cardId, slot) => {
            const others = cur.filter(x => x.slot !== slot && x.card);
            const by = TC.blockOf(cardId, others.map(x => x.card.id));
            return by === null ? null : others.find(x => x.card.id === by).slot;
        };
        const slots = cur.map(s => ({
            slot: s.slot, open: s.open, card: s.card, grade: s.grade,
            lines: s.lines.map((line, k) => lineOut(line, s.at[k])),
            // 인챈트 한 번 값 = 그 카드 등급의 골드(R611 — 골드만) · 빈 칸은 null
            enchantGold: s.card ? TC.enchantGoldOf(s.grade) : null,
            canEnchant: s.open && !!s.card && s.lines.length > 0 && gold >= TC.enchantGoldOf(s.grade),
            bag: bag.map(b => ({ ...b, block: blockAt(b.card.id, s.slot) })),     // 가방 · 보관 **전체**(갈래 거르기 없음) · 항목마다 막는 칸 (D7)
            used: used.map(u => ({ ...u, block: blockAt(u.card.id, s.slot) })),
            lock: s.card ? lock : null,   // 빈 칸에 넣기는 나가 있어도 된다 — 빼는 것만 막는다
        }));
        // 판 데이터 [2026-11-11 · R441 · SCREEN_DESIGN §15 — 그대로(D12)] — 리더(그 파티의 첫 영웅)의 통솔 → 버프 효과 ±p%(`pct` = 곡선 − 1) ·
        //   파티 장비의 죄종 수(`gear` — 죄종 일곱 전부) · 죄종 점수(`score` = 그 죄종 영웅 수 × `heroScore` + `gear` · R563) × `gearPct` = 그 죄종 카드 옵션 줄의 죄종 몫
        const lh = party.map(uid => heroById(state, uid)).find(Boolean) ?? null;
        const curve = lh ? TC.leadCurve(lh.stats?.ldr ?? 0) : 1;
        const leader = lh ? { uid: lh.uid, ldr: lh.stats?.ldr ?? 0, curve, pct: Math.round((curve - 1) * 1e4) / 1e4 } : null;
        return {
            totalLevel: totalLevel(state), open: tacticOpen(state), count: TC.SLOTS.length, slots, bag,
            used, usedN, usedCap, usedFull: usedN >= usedCap, gold, synthMax: TC.synth.max,
            leader, gear: { ...ctx.gear }, score: { ...ctx.score }, heroScore: TC.heroScore, gearPct: TC.gearPct,
        };
    }

    /** 열린 칸 카드의 **옵션 줄 적용 값 합** — 접사·마스터리와 **같은 채널** (§2-5). `heroCombat` 이 이걸 받는다 · 칸은 편성 `no` 의 것 (R129) · 리더 · 죄종 점수는 `party` 로 잰다 */
    function tacticBonus(state, party, no = state.preset) {
        party = party ?? partyOf(state, no);
        const ctx = TC.contextOf(partyMembers(state, party));
        return TC.bonusOf(slotLines(state, no).flatMap(s => s.lines).map(line => ({ ...line, value: TC.measure(line, ctx).value })));
    }

    /** 그 편성의 **카드 규칙** — 열린 칸에 든 카드의 `tactic.rulesOf`(칸 순 — 1 → 2 → 3 · R586 · INTERFACE §2-7) · 상태 불변 · rng 0 */
    const tacticRules = (state, no = state.preset) => TC.rulesOf(slotLines(state, no).map(s => s.card.id));
    /** 전투 계약의 맨 끝 인자 — 우리 쪽 규칙이 있으면 `{party, enemy: []}` · 없으면 null(지금과 한 글자도 안 다르다 · PLAN §6) */
    const rulesArg = rules => (rules.length ? { party: rules } : null);

    /**
     * **카드 장착** [D7 · INTERFACE §2-7 `equipTactic`] — 가방의 카드 한 장(`key` = `'card|grade'`)을 편성 `no`(기본 고른 편성)의 칸 `slot` 에 넣는다 —
     *   **가방 −1** · 옵션 줄을 **이 순간 굴린다**(`tactic.equipLines` · rng = `seedOf(state, 0x7AE9, ++counters.tacticEquip)`) · 칸에 있던 카드는 **줄째 보관 맨 앞으로**
     *   (`tacticUsed` · 2026-11-26 · R589 — ~~사라진다(D7)~~).
     *   err 순서: `missing`(모르는 칸 · 없는 편성) → `slotClosed`(안 열린 칸) → `noCard`(가방에 없다 · 모르는 키) → `sameCard` · `sameTag`(같은 편성의 **다른 칸**에 같은 카드 · 같은 태그 — `tacticBlock`) →
     *   **칸에 카드가 있을 때만** `exploring` · `running`(그 편성이 나가 있다 — 빼지 못한다 · `tacticLock`) → `storeFull`(보관이 `tactic_used_cap` 만큼 찼다) — 거절이면 아무것도 안 바뀐다.
     *   메인미션 `count` 대상 `tacticEquip` 이 이 회차를 센다 · 도는 원정은 안 흔들린다(출발 때 굳힌 카드 · 줄로 싸운다) · in-place
     */
    /** 장착을 막는 까닭 — 카드 `cardId` 를 편성 `no` 칸 `slot` 에 넣을 때 **다른 칸**(안 열린 칸 포함 · 칸 순)에 같은 카드 → `'sameCard'` · 같은 태그 → `'sameTag'` · 아니면 null
     *  (바꿔 끼는 그 칸의 카드는 안 센다 · `tactic.blockWhy` · PLAN_tactic_tags D3 · D6) · rng 0 */
    const tacticBlock = (state, no, slot, cardId) => TC.blockWhy(cardId, slotLines(state, no, false).filter(s => s.slot !== slot && s.card).map(s => s.card.id));

    function equipTactic(state, slot, key, no = state.preset) {
        const p = presetAt(state, no), k = TC.SLOTS.indexOf(slot);
        if (!p || k < 0) return { ok: false, err: 'missing' };
        if (k >= tacticOpen(state)) return { ok: false, err: 'slotClosed' };
        const ref = TC.parseKey(key);
        if (!ref || !((state.tacticBag?.[key] ?? 0) >= 1)) return { ok: false, err: 'noCard' };
        const why = tacticBlock(state, no, slot, ref.card);
        if (why) return { ok: false, err: why };
        const old = fitTactics(p.tactics)[slot];   // 사본 — 거절이면 세이브를 안 건드린다
        if (old) {
            const lock = tacticLock(state, no);
            if (lock) return { ok: false, err: lock };
            if (usedCount(state) >= B.tactic_used_cap) return { ok: false, err: 'storeFull' };
        }
        const n = (state.counters.tacticEquip ?? 0) + 1;
        const lines = TC.equipLines(makeRng(seedOf(state, TACTIC_EQUIP_SALT, n)), ref.card, ref.grade);
        state.counters.tacticEquip = n;
        takeTacticCard(state, key);
        p.tactics = fitTactics(p.tactics);
        if (old) storeUsed(state, old);
        p.tactics[slot] = { card: ref.card, grade: ref.grade, lines };
        return { ok: true, slot, card: ref.card, grade: ref.grade, lines: clone(lines), replaced: old ? { card: old.card, grade: old.grade } : null };
    }

    /**
     * **사용한 카드 장착** [신설 2026-11-26 · R589 · INTERFACE §2-7 `equipUsedTactic`] — 보관의 카드 `i`(`tacticState.used[].i`)를 편성 `no` 칸 `slot` 에 **줄 그대로** 넣는다 —
     *   굴리지 않는다(rng 0 · `counters.tacticEquip` 을 안 센다) · 칸에 있던 카드는 보관 맨 앞으로(보관 수가 그대로라 `storeFull` 이 없다).
     *   err 순서: `missing` → `slotClosed` → `noCard`(그 자리에 보관된 카드가 없다) → `sameCard` · `sameTag` → **칸에 카드가 있을 때만** `exploring` · `running` — 거절이면 아무것도 안 바뀐다 · in-place
     */
    function equipUsedTactic(state, slot, i, no = state.preset) {
        const p = presetAt(state, no), k = TC.SLOTS.indexOf(slot);
        if (!p || k < 0) return { ok: false, err: 'missing' };
        if (k >= tacticOpen(state)) return { ok: false, err: 'slotClosed' };
        const got = Number.isInteger(i) && i >= 0 && Array.isArray(state.tacticUsed) ? fitCard(state.tacticUsed[i]) : null;
        if (!got) return { ok: false, err: 'noCard' };
        const why = tacticBlock(state, no, slot, got.card);
        if (why) return { ok: false, err: why };
        const old = fitTactics(p.tactics)[slot];
        if (old) {
            const lock = tacticLock(state, no);
            if (lock) return { ok: false, err: lock };
        }
        state.tacticUsed.splice(i, 1);
        p.tactics = fitTactics(p.tactics);
        if (old) storeUsed(state, old);
        p.tactics[slot] = got;
        return { ok: true, slot, card: got.card, grade: got.grade, lines: clone(got.lines), replaced: old ? { card: old.card, grade: old.grade } : null };
    }

    /**
     * **사용한 카드 버리기** [신설 2026-11-29 · R611 — 옛 `dismantleUsedTactic`(조각을 주던 분해) 대체 · INTERFACE §2-7 `discardUsedTactic`] — 보관의 카드 `i` 한 장을 지운다 ·
     *   돌려받는 것은 없다 — 분해가 없고 사용한 카드는 합성 재료가 아니라(사용자 「새 카드만 재료」) 보관 칸을 비우는 길이 이것이다. err: `noCard`(그 자리에 보관된 카드가 없다) · in-place · rng 0
     */
    function discardUsedTactic(state, i) {
        const x = Number.isInteger(i) && i >= 0 && Array.isArray(state.tacticUsed) ? fitCard(state.tacticUsed[i]) : null;
        if (!x) return { ok: false, err: 'noCard' };
        state.tacticUsed.splice(i, 1);
        return { ok: true, card: x.card, grade: x.grade };
    }

    /**
     * **카드 인챈트** [D4 · D5 · INTERFACE §2-7 `enchantTactic` · 2026-11-28 줄 하나 → 카드째 · R605] — 편성 `no` 칸 `slot` 의 카드에서 **읽히는 줄을 모두**(세이브 자리 순 · `tacticState` 의 `lines[].i`)
     *   굴려 **바로 바꾼다**(원래 것 vs 새 것 고르기 없음) — `tactic.enchantCard`(줄마다 옵션 종류 · 등급 한 단계 걷기 · 범위 값 · rng = `seedOf(state, 0x7AEC, ++counters.tacticEnchant)`) ·
     *   읽을 수 없는 줄은 건드리지 않는다. 비용 = 한 번에 **골드만** — 그 카드 등급의 값(`tactic.enchantGoldOf` · R611). err 순서: `missing`(모르는 칸 · 없는 편성) → `slotClosed` → `noCard`(빈 칸) →
     *   `missing`(읽히는 줄이 없다) → `gold` · 거절이면 아무것도 안 바뀐다 · in-place
     */
    function enchantTactic(state, slot, no = state.preset) {
        const p = presetAt(state, no), k = TC.SLOTS.indexOf(slot);
        if (!p || k < 0) return { ok: false, err: 'missing' };
        if (k >= tacticOpen(state)) return { ok: false, err: 'slotClosed' };
        const s = slotLines(state, no, false)[k];
        if (!s.card) return { ok: false, err: 'noCard' };
        if (!s.at.length) return { ok: false, err: 'missing' };
        const cost = { gold: TC.enchantGoldOf(s.grade) };
        if ((state.resources.gold ?? 0) < cost.gold) return { ok: false, err: 'gold' };
        const slotSave = p.tactics[slot];   // 카드가 읽혔으면 세이브의 그 칸이다(`tacticsOf`) — 줄 자리 `at` 를 그대로 쓴다(다시 맞추면 자리가 밀린다)
        const at = s.at.slice();
        const before = at.map(i => clone(slotSave.lines[i]));
        const n = (state.counters.tacticEnchant ?? 0) + 1;
        const after = TC.enchantCard(makeRng(seedOf(state, TACTIC_ENCHANT_SALT, n)), slotSave.card, slotSave.grade, before);
        state.counters.tacticEnchant = n;
        state.resources.gold -= cost.gold;
        at.forEach((i, j) => { slotSave.lines[i] = after[j]; });
        return { ok: true, slot, at, before, after: clone(after), cost: { ...cost } };
    }

    /**
     * **카드 합성** [신설 2026-11-29 · R611 — 옛 `dismantleTactic`(분해) 대체 · INTERFACE §2-7 `synthTactic`] — 가방의 새 카드 `keys`(가방 키 · 같은 키를 여러 번 = 여러 장 ·
     *   1 ~ `tactic.synth.max` 장 · 어느 카드 · 어느 등급이든)를 써서 새 카드 한 장을 가방에 — 등급은 넣은 카드 점수로(`tactic.synthOdds`) · 종류는 표 전체 균등 ·
     *   rng = `seedOf(state, 0x7AF1, ++counters.tacticSynth)`(`tactic.synthRoll` — 등급 1회 → 카드 1회) · 비용 = 골드만(`tactic.synthGold` — 넣은 카드마다 그 등급 인챈트 한 번 값).
     *   사용한 카드는 재료가 아니다(사용자 「새 카드만 재료」). err 순서: `invalid`(장수가 범위 밖 · 모르는 키) → `noCard`(가방에 그만큼 없다) → `gold` · 거절이면 불변 · in-place
     */
    function synthTactic(state, keys) {
        const refs = Array.isArray(keys) ? keys.map(k => TC.parseKey(k)) : [];
        if (!refs.length || refs.length > TC.synth.max || refs.some(r => !r)) return { ok: false, err: 'invalid' };
        const need = {};
        for (const k of keys) need[k] = (need[k] ?? 0) + 1;
        if (Object.entries(need).some(([k, n]) => !((state.tacticBag?.[k] ?? 0) >= n))) return { ok: false, err: 'noCard' };
        const grades = refs.map(r => r.grade);
        const cost = { gold: TC.synthGold(grades) };
        if ((state.resources.gold ?? 0) < cost.gold) return { ok: false, err: 'gold' };
        const n = (state.counters.tacticSynth ?? 0) + 1;
        const got = TC.synthRoll(makeRng(seedOf(state, TACTIC_SYNTH_SALT, n)), grades);
        state.counters.tacticSynth = n;
        state.resources.gold -= cost.gold;
        for (const [k, c] of Object.entries(need)) takeTacticCard(state, k, c);
        addTacticCard(state, got.card, got.grade);
        return { ok: true, card: got.card, grade: got.grade, key: TC.keyOf(got.card, got.grade), odds: TC.synthOdds(grades).odds, cost };
    }

    /** 결투장이 편성 `no` 에서 가져가는 것 — 옵션 줄 보너스 · **카드 규칙**(`rules` — `arena.fight` 가 공격 쪽 `party` 로 · R586) · 재고에서 채운 물약 칸 · 칸 수 (INTERFACE §2-17 · 2026-10-03) ·
     *  내 도감 옵션(`codex` — `heroCombat` 이 쓰는 그 값 · 모든 결투에 붙는다 · 2026-11-19 · R554 · arena_design §0). 상태 불변 · rng 0 */
    function arenaLoadout(state, no = state.preset) {
        const p = presetAt(state, no) ?? curPreset(state);
        return { tactic: tacticBonus(state, p.party, no), rules: tacticRules(state, no), potions: fillSlots(state, p), slotMax: limitsOf(state).potionSlots, potionHp: potionHpOf(p), codex: codexOptions(state) };
    }

    /** 콜로세움 방어 편성이 올라갈 때 싣는 것 — 물약 칸(재고에서 채운 칸의 id · 자리 순 — `arenaLoadout` 과 같은 칸) · 마시는 기준 ·
     *  **열린 칸의 작전 카드** `{slots: {'1', '2', '3'}}`(Slot | null — 카드 · 등급 · 줄 `{id, grade, m}` · 팀 코드 판 4 · R586 · INTERFACE §2-17 `exportTeam`). 값은 받는 쪽이 다시 잰다 · 상태 불변 · rng 0 */
    function arenaExport(state, no = state.preset) {
        const p = presetAt(state, no) ?? curPreset(state);
        const slots = Object.fromEntries(TC.SLOTS.map(s => [s, null]));
        for (const s of slotLines(state, no)) slots[s.slot] = { card: s.card.id, grade: s.grade, lines: s.lines.map(l => ({ id: l.id, grade: l.grade, m: l.m })) };
        return {
            potions: fillSlots(state, p).map(s => (s ? s.id : null)),
            potionHp: potionHpOf(p),
            tactic: { slots },
        };
    }

    /* ── 결투장 ELO · 콜로세움 층 — 세이브 쪽 [2026-10-18 · arena_design §7 · §8 · INTERFACE §2-7] ──
       상대를 세우고 싸우는 것은 `arena.js` 다(세이브를 모른다). 여기는 그 결과를 적고 읽기만 한다 */

    /** 레이팅 기록 — 없는 세이브 · 새 게임은 시작값 (로드도 같은 값으로 맞춘다 · INTERFACE §4) */
    const freshArena = () => ({ rating: B.arena_elo_start, peak: B.arena_elo_start, win: 0, draw: 0, loss: 0 });
    const ARENA_SCORE = { win: 1, draw: 0.5, loss: 0 };

    const arenaState = state => ({ ...freshArena(), ...(state.arena ?? {}) });

    /** 그 상대와 붙으면 오르내릴 양 — 표준 ELO · 반올림 · 0 아래로 가는 몫은 뺀다 */
    function ratingStakes(rating, opp) {
        const expect = 1 / (1 + 10 ** ((opp - rating) / B.arena_elo_scale));
        const out = {};
        for (const [k, s] of Object.entries(ARENA_SCORE)) out[k] = Math.max(-rating, Math.round(B.arena_elo_k * (s - expect)));
        return out;
    }

    /** 한 판의 결과를 적는다 — 부르는 쪽이 **싸운 순간에** 부른다(관전 전 · 창을 닫아 지는 판을 피하지 못하게) · in-place */
    const arenaStakes = (state, opp) => ratingStakes(arenaState(state).rating, opp);
    /** 레이팅 계산만 — 받은 `stats` 는 안 바꾸고 새 사본을 낸다. **서버가 이것으로 적는다**(브라우저와 같은 식 · 2026-12-01 · R625 · INTERFACE §2-7) · rng 0 */
    function ratingAfter(stats, opp, outcome) {
        if (!Object.hasOwn(ARENA_SCORE, outcome)) return { ok: false, err: 'outcome' };
        if (!Number.isFinite(opp)) return { ok: false, err: 'opp' };
        const a = { ...freshArena(), ...(stats ?? {}) }, before = a.rating, delta = ratingStakes(before, opp)[outcome];
        a.rating = before + delta;
        a.peak = Math.max(a.peak, a.rating);
        a[outcome] += 1;
        return { ok: true, stats: a, before, after: a.rating, delta };
    }
    function recordRating(state, key, opp, outcome) {
        const r = ratingAfter(state[key], opp, outcome);
        if (!r.ok) return r;
        state[key] = r.stats;
        return { ok: true, before: r.before, after: r.after, delta: r.delta };
    }
    /** 화면은 2026-12-01 부터 안 부른다 — 레이팅 결투는 서버가 판정하고 적는다(R625 · 세이브는 `setRatingCopy` 로 사본을 받는다) · 단정이 쓴다 */
    const arenaRecord = (state, opp, outcome) => recordRating(state, 'arena', opp, outcome);

    /** 서버 레이팅을 세이브에 받는다 — `key` = 'arena' · 'tagLeague' · `stats` 다섯 칸을 로드(`deserialize`)와 같은 규칙으로 맞춰 덮는다 · `null` = 서버에 문서가 없다 → 시작값
     *  (사용자 12-01 「모두 시작값으로」 — 옛 로컬 값은 안 이어진다 · R625) · in-place · rng 0 */
    function setRatingCopy(state, key, stats) {
        if (key !== 'arena' && key !== 'tagLeague') return { ok: false, err: 'invalid' };
        if (stats !== null && (typeof stats !== 'object' || Array.isArray(stats))) return { ok: false, err: 'invalid' };
        const count = n => (Number.isInteger(n) && n >= 0 ? n : 0);
        const a = stats ?? {};
        const rating = Number.isFinite(a.rating) ? a.rating : B.arena_elo_start;
        state[key] = { rating, peak: Math.max(rating, Number.isFinite(a.peak) ? a.peak : rating), win: count(a.win), draw: count(a.draw), loss: count(a.loss) };
        return { ok: true };
    }

    /** 도감 옵션 레벨 묶음이 맞나 — 표에 있는 옵션 · 1 ~ 끝 레벨 정수 (`importTag` 와 같은 검사) */
    const validCodexLevels = levels => !!levels && typeof levels === 'object' && !Array.isArray(levels) &&
        Object.entries(levels).every(([id, lv]) => Object.hasOwn(CODEX.options, id) && Number.isInteger(lv) && lv >= 1 && lv <= codexMaxLevel());
    const validSeed = seed => Number.isInteger(seed) && seed >= 0 && seed <= 0xFFFFFFFF;
    const DUEL_OUTCOME = result => (result.reason === 'timeout' ? 'draw' : result.won ? 'win' : 'loss');

    /** 결투장 공격 때 서버에 보내는 내 팀 — 편성 `no` 파티의 팀 코드 + 내 도감 옵션 레벨 · 3명이 아니면 null (R625 · INTERFACE §2-7) · 상태 불변 · rng 0 */
    function arenaPayload(state, no = state.preset) {
        const heroes = partyOf(state, no).map(uid => heroById(state, uid)).filter(Boolean);
        if (heroes.length !== arenaSys().teamSize) return null;
        return { team: arenaSys().exportTeam(heroes, state.items, formationState(state, no).byUid, arenaExport(state, no)), codex: codexOptionLevels(state) };
    }

    /** 결투장 한 판의 판정 — **서버와 브라우저가 같은 함수를 돈다**(R625 · INTERFACE §2-7). 내 팀도 팀 코드를 거쳐 세운다(서버는 팀 코드밖에 모른다) ·
     *  내 쪽 uid 앞머리 'mine'(상대 `ghost-…` 와 안 겹친다) · 고스트는 도감 없음 · 상태 없음 · rng = `seed` 하나 */
    function arenaJudge(mine, theirs, seed) {
        if (!validSeed(seed)) return { ok: false, err: 'seed' };
        if (!mine || typeof mine !== 'object' || !validCodexLevels(mine.codex ?? {})) return { ok: false, err: 'mine' };
        const arena = arenaSys();
        const me = arena.importTeam(mine.team, codexOptionsFromLevels(mine.codex ?? {}), 'mine');
        if (!me.ok) return { ok: false, err: 'mine', problems: me.problems };
        const opp = arena.importTeam(theirs);
        if (!opp.ok) return { ok: false, err: 'theirs', problems: opp.problems };
        const result = arena.fight(me.team, opp.team, makeRng(seed), me.loadout, opp.loadout);
        return { ok: true, outcome: DUEL_OUTCOME(result), result, team: me.team, opponent: opp.team, loadout: me.loadout, oppLoadout: opp.loadout };
    }

    function validTagOrder(order) {
        return Array.isArray(order) && order.length === 3 && [1, 2, 3].every(no => order.includes(no));
    }
    function tagReady(state, order) {
        if (!validTagOrder(order) || limitsOf(state).presets < 3) return false;
        const ids = order.flatMap(no => partyOf(state, no));
        return order.every(no => partyOf(state, no).length === 3) && new Set(ids).size === 9 && ids.every(uid => heroById(state, uid));
    }
    function setTagDefense(state, order) {
        if (!tagReady(state, order)) return false;
        state.tagDefense = order.slice();
        return true;
    }
    /** 콜로세움 파티 셋 — `order` 기본 = 방어 순서(`tagDefense`) · 공격은 고른 공격 순서를 넘긴다(R625 · INTERFACE §2-7) */
    function tagExport(state, order = state.tagDefense) {
        if (!tagReady(state, order)) return null;
        return { v: 1, codex: codexOptionLevels(state), parties: order.map(no => {
            const ids = partyOf(state, no), heroes = ids.map(uid => heroById(state, uid));
            return { no, ids, code: arenaSys().exportTeam(heroes, state.items, formationState(state, no).byUid, arenaExport(state, no)) };
        }) };
    }
    /** `prefix` = 들인 영웅 uid 앞머리(`arena.importTeam` · 기본 'ghost' — 판정의 내 쪽은 'mine' · R625) */
    function importTag(payload, prefix = 'ghost') {
        const groups = payload?.parties, levels = payload?.codex;
        if (payload?.v !== 1 || !Array.isArray(groups) || !validTagOrder(groups.map(g => g?.no))) return null;
        if (!validCodexLevels(levels)) return null;
        if (groups.some(g => !Array.isArray(g.ids) || g.ids.length !== 3 || g.ids.some(uid => typeof uid !== 'string' || !uid))) return null;
        if (new Set(groups.flatMap(g => g.ids)).size !== 9) return null;
        const codex = codexOptionsFromLevels(levels), parties = [];
        for (const group of groups) {
            const row = arenaSys().importTeam(group.code, codex, prefix);
            if (!row.ok) return null;
            parties.push({ no: group.no, team: row.team, loadout: row.loadout });
        }
        return parties;
    }
    function tagFight(state, order, opponent, rng) {
        if (!tagReady(state, order) || !validTagOrder(state.tagDefense) || !Number.isSafeInteger(opponent?.rating) || opponent.rating < 0 ||
            !Array.isArray(opponent.parties) || !validTagOrder(opponent.parties.map(p => p?.no))) return null;
        const arena = arenaSys();
        const parties = order.map(no => {
            const loadout = arenaLoadout(state, no), heroes = partyOf(state, no).map(uid => heroById(state, uid));
            return { no, team: arena.snapshotTeam(heroes, state.items, formationState(state, no).byUid, loadout), loadout };
        });
        const series = arena.fightTagSeries(parties, opponent.parties, rng);
        series.rating = recordRating(state, 'tagLeague', opponent.rating, series.outcome);
        return series;
    }
    /** 콜로세움 한 판(최대 세 세트)의 판정 — 두 쪽 다 `importTag`(내 쪽 uid 앞머리 'mine') → `fightTagSeries` · **서버와 브라우저가 같은 함수를 돈다**
     *  (R625 · INTERFACE §2-7 — 옛 `tagFight` 는 화면이 안 부른다) · 상태 없음 · rng = `seed` 하나 */
    function tagJudge(mine, theirs, seed) {
        if (!validSeed(seed)) return { ok: false, err: 'seed' };
        const me = importTag(mine, 'mine');
        if (!me) return { ok: false, err: 'mine' };
        const opp = importTag(theirs);
        if (!opp) return { ok: false, err: 'theirs' };
        const series = arenaSys().fightTagSeries(me, opp, makeRng(seed));
        return { ok: true, outcome: series.outcome, series };
    }

    const colosseumState = state => {
        const cleared = state.colosseum?.cleared ?? 0;
        return { cleared, next: cleared + 1 };
    };

    /** 한 층의 도전 결과 — 열린 가장 높은 층을 이기면 한 층 오른다 · 깬 층 다시 이기기 · 지기는 아무것도 안 바꾼다 · in-place */
    function colosseumRecord(state, floor, won) {
        const { cleared } = colosseumState(state);
        if (!Number.isInteger(floor) || floor < 1 || floor > ENDLESS.length) return { ok: false, err: 'floor' };
        if (floor > cleared + 1) return { ok: false, err: 'locked' };
        const advanced = !!won && floor === cleared + 1;
        state.colosseum = { cleared: advanced ? floor : cleared };
        return { ok: true, cleared: state.colosseum.cleared, advanced };
    }

    /* 시련의 탑 — 층 표가 몬스터 단판과 라이벌 결투를 고른다. 두 종류 모두 최고층만 기록한다. */

    // 층 표 — 한 줄 = 한 층 · 틀리면 생성 때 던진다 (INTERFACE §2-7 `endlessFloors`)
    const ENDLESS = (deps.endlessFloors ?? []).map(r => ({ no: r.floor, stageId: r.stage_id, type: r.round_type, level: r.monster_level, difficulty: r.difficulty_id,
        ...(r.round_type === 'rival' ? { classes: String(r.rival_classes ?? '').split('|') } : {}) }));
    (() => {
        const bad = why => { throw new Error(`endless_floor: ${why}`); };
        if (!ENDLESS.length) bad('행이 없다');
        // 그 장에 일반몹이 있나 — 일반몹 풀이 빈 칸(챕터보스 칸)의 정예 층은 그 장 일반몹에서 뽑는다(battle `chapterPool` 과 같은 규칙)
        const chapterHasNormals = ch => Object.values(deps.stages).some(s => s.chapter === ch && BT.stagePool(s).length);
        ENDLESS.forEach((f, i) => {
            if (f.no !== i + 1) bad(`${i + 1}째 줄 — floor '${f.no}' (1 부터 빈틈없이 오름차순)`);
            const st = deps.stages[f.stageId];
            if (!st) bad(`${f.no}층 — stage_id '${f.stageId}' (stage.csv 에 없다)`);
            if (!['elite', 'boss', 'rival'].includes(f.type)) bad(`${f.no}층 — round_type '${f.type}' (elite · boss · rival)`);
            if (f.type === 'rival' && (f.classes.length !== B.party_size_max || f.classes.some(cls => !deps.hero.mainClasses.includes(cls))))
                bad(`${f.no}층 — rival_classes에 영웅 직업 세 개가 필요하다`);
            const has = BT.stageRounds(st).some(r => r.round_type === f.type);
            if (f.type === 'boss' && (!has || !st.boss_monster_idx)) bad(`${f.no}층 — 스테이지 ${f.stageId} 에 보스 라운드가 없다`);
            if (f.type === 'elite' && !has && (BT.stagePool(st).length || !chapterHasNormals(st.chapter)))
                bad(`${f.no}층 — 스테이지 ${f.stageId} 에 정예 라운드가 없다(일반몹 풀이 빈 칸만 그 장 일반몹으로 대신한다)`);
            if (!Number.isInteger(f.level) || f.level < 1 || f.level > B.hero_level_cap) bad(`${f.no}층 — monster_level '${f.level}' (1 ~ hero_level_cap)`);
            if (!diffById[f.difficulty]) bad(`${f.no}층 — difficulty_id '${f.difficulty}' (difficulty_tier.csv 에 없다)`);
        });
    })();

    /**
     * 그 층의 런 — 파티는 **원정 출발과 같은 길**(`partyUnits` — 도감 옵션 · 전술 · 진형 · 시작 순서 · 물약 칸 = 재고에서 채운 칸 · 마시는 기준 · 칸 수)로 세운다.
     *   만남 = 층 시드 하나(`deriveSeed([balance.csv:endless_seed], 층)` — 같은 층 = 같은 무리) · 보스 층은 호위 수 고정(`[balance.csv:endless_boss_escorts]`) ·
     *   단 · 장 디버프 · 적 작전 카드 · 도감 사다리는 원정 런 그대로(`createRun` 이 스테이지 · 단으로 고른다). 세이브를 안 바꾼다
     */
    function endlessRun(state, F, rng, no) {
        const p = presetAt(state, no) ?? curPreset(state);
        const units = partyUnits(state, p.party, no);
        const round = F.type === 'boss' ? { type: F.type, escorts: B.endless_boss_escorts } : { type: F.type };
        // 카드 규칙 = 그 편성의 카드(`tacticRules`) · 맨 끝 인자 — 카드가 없으면 null (2026-11-25 · R586 · PLAN §6) · 적 물약 자리(13번째)는 없다
        const run = BT.createRun(units, F.stageId, rng, F.level, fillSlots(state, p), limitsOf(state).potionSlots, null, F.difficulty,
            id => codexLadder(state, id), potionHpOf(p), { round }, [deriveSeed(B.endless_seed, F.no)], null, rulesArg(tacticRules(state, no)));
        return { run, units };
    }

    /** 라이벌은 직업이 지정된 영웅 팀, 몬스터는 그 층의 무리. **전투 없이** 라운드를 열기만 한다(`advance(0)`) · `enemies` = 그 `round` 이벤트의 적(관전 카드 모양) · 등장 지연은 고정 씨앗 · 모르는 층이면 null · 상태 불변 */
    function endlessPreview(state, floor, no = state.preset) {
        const F = ENDLESS.find(f => f.no === floor);
        if (!F) return null;
        if (F.type === 'rival') {
            const names = partyOf(state, no).map(uid => heroById(state, uid).name);
            return { type: F.type, opponent: arenaSys().rollFloorOpponent(floor, names, F.classes) };
        }
        const { run } = endlessRun(state, F, makeRng(0), no);
        run.advance(0);
        return { type: F.type, enemies: run.result.timeline.find(e => e.e === 'round')?.enemies ?? [] };
    }

    /**
     * 한 층 단판 — 몬스터는 mode 'endless'와 파티 유닛, 라이벌은 mode 'arena'와 양쪽 영웅 스냅샷. **보상을 정산하지 않는다**(경험치 · 골드 · 드롭 · 책 · 도감 처치 · 함께 잡은 수 ·
     *   의뢰 · 메인미션 — 결과의 보상 칸은 읽지 않고 버린다) · 물약 재고도 안 준다 · 오른 층은 부르는 쪽이 `endlessRecord` 로 적는다 (endless_tower_design §0) ·
     *   **도감의 본 몬스터만 적는다**(`codexSeen` — 보상이 아니라 사실 · 2026-12-02 · R633)
     */
    function endlessFight(state, floor, rng, no = state.preset) {
        const F = ENDLESS.find(f => f.no === floor);
        if (!F) return { ok: false, err: 'floor' };
        if (floor > colosseumState(state).cleared + 1) return { ok: false, err: 'locked' };
        const p = presetAt(state, no) ?? curPreset(state);
        if (p.party.length !== B.party_size_max) return { ok: false, err: 'noParty' };
        if (F.type === 'rival') {
            const arena = arenaSys();
            const loadout = arenaLoadout(state, no);
            const heroes = p.party.map(uid => heroById(state, uid));
            const team = arena.snapshotTeam(heroes, state.items, formationOf(p).byUid, loadout);
            const { opponent } = endlessPreview(state, floor, no);
            const result = arena.fight(team, opponent, rng, loadout, arena.floorLoadout(floor));
            return { ok: true, result, team, opponent };
        }
        const { run, units } = endlessRun(state, F, rng, no);
        while (run.next()?.ended === false);
        noteSeen(state, run.result);   // 도감의 본 몬스터 — 보상은 아니라 탑도 센다(층 미리보기는 안 센다 · R633 · ADR-1504)
        return { ok: true, result: { ...run.result, mode: 'endless' }, units };
    }

    /** 콜로세움 방어 편성 — 등록한 편성 번호 · null = 등록 안 함 (arena_design §9 · 2026-11-11) */
    const arenaDefense = state => state.arenaDefense ?? null;

    /** 방어 편성 등록 · 해제 — 편성 번호(1 … 편성 수) 또는 null. 인원은 안 본다(올리기는 화면이 세 명일 때만) · in-place · rng 0 */
    function setArenaDefense(state, no) {
        if (no !== null && !(Number.isInteger(no) && no >= 1 && no <= limitsOf(state).presets)) return { ok: false, err: 'missing' };
        state.arenaDefense = no;
        return { ok: true, no };
    }

    /* ── 마스터리 — 찍기 · 롤백 (skill_design §3 · §5) ── */

    /**
     * 그 영웅의 마스터리 화면 상태 한 덩어리 — 노드마다 현재 랭크·상한·해금 여부·지금 찍을 수 있는가.
     * 판정 규칙이 렌더러로 새지 않게 여기서 한 번에 낸다(경계 규칙 — 화면은 결과만 그린다).
     */
    function masteryState(state, uid) {
        const h = heroById(state, uid);
        if (!h) return null;
        const points = h.masteryPoints ?? 0;
        const items = heroItems(state, h);
        // 줄마다 점수 합 [R473] — `rows` = {줄 키: {used, cap}} · 칸마다 `row` 키와 그 줄의 쓴 점수 · 줄이 차면 그 줄 칸은 못 찍는다
        const rowCap = B.mastery_row_points;
        const rows = {};
        for (const n of H.masteryNodesFor(h)) {
            const key = H.masteryRowKey(n);
            rows[key] = rows[key] ?? { used: 0, cap: rowCap };
            rows[key].used += h.mastery?.[n.id] ?? 0;
        }
        return {
            points, rows,
            // 지금 낀 장비 중 그 영웅 죄종 장비 수 — 죄종 T2-1 의 「2/3」 표시 [2026-10-05 · skill_design §3-2]
            sinGear: H.sinGearCount(h, items),
            nodes: H.masteryNodesFor(h).map(n => {
                const rank = h.mastery?.[n.id] ?? 0;
                const unlocked = h.level >= n.unlockLevel;
                const row = H.masteryRowKey(n);
                return {
                    id: n.id, treeKind: n.treeKind, ownerId: n.ownerId, tier: n.tier, stat: n.stat, name: n.name,
                    value: n.value, rank, maxRank: n.maxRank, unlockLevel: n.unlockLevel, unlocked,
                    // 칸 값은 `masteryRankValue` 하나 — 죄종 T3 는 5랭크가 두 배(2026-12-01 R627) · 랭크가 한계를 넓히는 칸(조건부 · R343)은 찍었으면 값 그대로
                    total: Number(H.masteryRankValue(n, rank).toFixed(4)),   // 넷째 자리 — 색욕 ① 0.72%(0.0072)가 잘리지 않게
                    row, rowUsed: rows[row].used, rowCap,
                    // 셋 중 하나(4단 · R437) — 다른 칸에 찍었으면 잠긴 칸(`picked` = 다른 칸이 골라졌다)
                    picked: H.masteryPickOneBlocked(h, n),
                    // 윗줄을 다 채워야 아랫줄이 열린다 (R502)
                    canLearn: unlocked && H.masteryRowOpen(h, n) && rank < n.maxRank && points > 0 && rows[row].used < rowCap && !H.masteryPickOneBlocked(h, n),
                    // 낀 장비가 켜는 칸 [2026-09-22 · skill_design §3-5 · R138] — `gate` = {slot, groups} 또는 null · `on` = 지금 장비로 켜졌나.
                    //   꺼져 있어도 찍을 수 있다 — 랭크는 캐릭터에 쌓이고 장비를 바꾸면 켜진다
                    //   죄종 T2-1 은 `{slot: 'sin_gear', need}` — 그 영웅 죄종 장비 수가 켠다(2026-10-05)
                    gate: n.gate, on: H.gateOn(n, items, h),
                    // 조건부 칸 [2026-10-05] — 조건 id 또는 null. 켜짐은 전투가 타격마다 판정하므로 여기선 문구만 고른다
                    cond: n.cond,
                };
            }),
        };
    }

    /** 한 랭크 찍는다 — 포인트 1점 소비. 결과 코드는 INTERFACE §3 사전 */
    function learnMastery(state, uid, nodeId) {
        const h = heroById(state, uid);
        if (!h) return { ok: false, err: 'missing' };
        // 쓰러진 영웅도 찍는다 [2026-10-21 · 사용자 지시 · R300 — ~~`downed`(R130)~~] — 그 런엔 안 입는다(`battle.refit` 이 건너뛴다 · 장비 R176 과 같다)
        const n = H.masteryById[nodeId];
        // 그 영웅의 트리에 없는 노드는 「없음」이다 — 다른 죄종·직업의 노드를 남이 찍지 못한다
        if (!n || !H.masteryNodesFor(h).some(x => x.id === nodeId)) return { ok: false, err: 'missing' };
        if (h.level < n.unlockLevel) return { ok: false, err: 'locked' };
        // 윗줄을 다 채워야 아랫줄이 열린다 [2026-11-15 · R502] — `tier` = 채울 윗줄의 단(화면 문구가 쓴다)
        if (!H.masteryRowOpen(h, n)) return { ok: false, err: 'prevRow', tier: n.tier - 1 };
        const rank = h.mastery?.[nodeId] ?? 0;
        if (rank >= n.maxRank) return { ok: false, err: 'maxRank' };
        if ((h.masteryPoints ?? 0) < 1) return { ok: false, err: 'points' };
        // 줄마다 점수 합 [R473] — 그 칸의 줄(같은 탭 · 같은 단)에 찍은 합이 [balance.csv:mastery_row_points] 면 못 찍는다
        if (H.masteryRowUsed(h, n) >= B.mastery_row_points) return { ok: false, err: 'rowFull' };
        // 셋 중 하나 [R437] — 4단 줄의 다른 칸에 찍었으면 이 칸은 잠겼다(그 칸을 다 무르면 열린다 · 롤백 무료)
        if (H.masteryPickOneBlocked(h, n)) return { ok: false, err: 'pickOne' };
        h.mastery = h.mastery ?? {};
        h.mastery[nodeId] = rank + 1;
        h.masteryPoints -= 1;
        mmNoteEvent(state, 'mastery');   // 메인미션 「마스터리 포인트 찍기」 (R583)
        return { ok: true, rank: rank + 1, points: h.masteryPoints };
    }

    /**
     * 한 랭크 무른다 — 포인트 1점 환급. `learnMastery` 의 역방향이다 (skill_design §5 「무료 · 수시」).
     * **해금 레벨을 보지 않는다** — 찍힌 랭크가 있다는 것 자체가 그때 열려 있었다는 증거이고,
     * 여기서 다시 보면 「찍었는데 못 뺀다」는 상태가 생긴다(초기화로는 빠지므로 규칙도 갈린다).
     * 랭크가 0 이 되면 키를 지운다 — 전액 롤백(`resetMastery`) 뒤와 같은 모양이어야 세이브가 두 갈래로 안 갈린다.
     */
    function unlearnMastery(state, uid, nodeId) {
        const h = heroById(state, uid);
        if (!h) return { ok: false, err: 'missing' };
        const n = H.masteryById[nodeId];
        // 그 영웅의 트리에 없는 노드는 「없음」이다 — learnMastery 와 같은 판정
        if (!n || !H.masteryNodesFor(h).some(x => x.id === nodeId)) return { ok: false, err: 'missing' };
        const rank = h.mastery?.[nodeId] ?? 0;
        if (rank < 1) return { ok: false, err: 'noRank' };
        // 아랫줄에 랭크가 있으면 윗줄은 몫 아래로 못 내려간다 [2026-11-15 · R502] — `tier` = 먼저 무를 아랫줄의 단 · 전액 롤백(`resetMastery`)은 안 막는다
        if (H.masteryRowHeld(h, n)) return { ok: false, err: 'nextRow', tier: n.tier + 1 };
        h.mastery = h.mastery ?? {};
        if (rank === 1) delete h.mastery[nodeId];
        else h.mastery[nodeId] = rank - 1;
        h.masteryPoints = (h.masteryPoints ?? 0) + 1;
        return { ok: true, rank: rank - 1, points: h.masteryPoints };
    }

    /** 롤백 — **무료 · 수시** (skill_design §5). 찍은 것을 전부 돌려주고 포인트를 되돌린다 */
    function resetMastery(state, uid) {
        const h = heroById(state, uid);
        if (!h) return { ok: false, err: 'missing' };
        const spent = Object.values(h.mastery ?? {}).reduce((a, b) => a + b, 0);
        h.mastery = {};
        h.masteryPoints = (h.masteryPoints ?? 0) + spent;
        return { ok: true, refunded: spent, points: h.masteryPoints };
    }

    return {
        newGame, serialize, deserialize, canLoad, addExpTime,
        heroById, heroItems, heroCombat, heroCombatIf, heroCombatWith, upgradeState, upgradeItem, temperItem, enchantState, enchantItem, enchantPick, potionState,
        forgeLabState, forgeSettle,   // 연구소 대장간 줄 = 담금질 (2026-11-29 · R612 — ~~forgeSetTarget · forgeTake · forgeSalvage~~ · R574 — ~~makeLevels · makeState · makeItem · makePotion~~ 버튼 제작 퇴역)
        codexLevel, codexNext, codexMaxLevel, codexLevelOf, codexKnown, codexSteps, codexSegments, codexShare, codexCapOf, codexSegmentNo, codexOptionOf, codexLineOf, codexLadder, codexOptions, codexExpOf, codexKillExp,
        skillCapMax,   // 책 업그레이드 상한 — 끝 하나 (2026-10-20 · R293 · ~~스킬 도감~~)
        equipTarget, equip, unequip, autoEquip, salvage, salvagePreview, setItemLock, openBox, boxRarities, claimMail, claimAllMail, salvageView, setSalvageCell, setSalvageBase, setSalvageWord, setSalvageLevel, saveSalvageSlot, loadSalvageSlot, autoSalvagePreview, applyAutoSalvage, sortStorage, moveToStash, moveToBag, moveSpot, holderOf, bagOf,
        toggleParty, setLeader, formationState, setFormation, placeFormation, rankOf,
        presetState, selectPreset, partyOf, setPotionSlot, swapPotionSlot, stepPotionHp,
        stageUnlocked, chapterOpen, chapterGate, canDepart, departLevelGap, lastGoOf, runParty, runOf, heroBusy, limitsOf, stageSeedRequest, departRun, advanceRun, stepRun, retreatRun, resolveBattle, closeRun, nextRepeat, dismissNotice,
        noteRunEnd, bossRespawnAt,   // 챕터보스 재등장 (2026-10-10 · R240)
        difficultyState, selectDifficulty, stageLevel, stageCleared,
        runTactics, runTacticsIf, runBuffs, runCombat,
        tavernCandidates, tavernState, tavernReroll, hire, rosterState, buyRosterSlot, adminHero, dismissState, dismiss, moveHero, setSkillOrder,
        shopVisit, shopState, shopBuy, shopSellGold, shopSellPreview, shopSell, shopPotionBuy, shopPotionGold, shopBookBuy, shopBookPool, shopReroll, shopTradeState, shopTradeBuy, gambleState, gambleSpin, gambleSpinBatch,
        commissionState, commissionFill, commissionTake, commissionClaim, commissionDrop,
        visitSettle, visitState, visitStory,
        joinState, joinAdd, joinHire, joinDrop, visitHire, visitDrop, visitFilterSet,
        // 탐험 판 (2026-11-26 · R590 · INTERFACE §2-7 「탐험 판」 — ~~exploreTake · exploreDrop~~ 옛 시간제)
        exploreState, exploreRefresh, exploreErr, exploreSend, exploreAdvance, exploreFight, exploreFightEnd, exploreRecall, exploreFinish, exploreSeen,
        exploreAddTickets, exploreTicketKey: ticketKey, exploreTicketParse: ticketParse, explorePlanOf, exploreJump,
        clockNote,   // 시계 이상 기록 (R644)
        dispatchSettle, dispatchProgress, labState, labSeatLevels, labSettle, labResume, labRegOf, labSeatOf, labRegList, labRegister, labUnregister, labRegLoss, materialsState,
        materialLadder, synthState, synthesize,   // 재료 단계 · 대장간 합성 (2026-10-27 · R359)
        mgRound, mgJudge, mgClaim,
        advanceState, advanceStart, advanceSettle, advanceLearn, advanceForget, advanceLevelUp, advanceRank, spendStar,
        bookState, learnBook, salvageBook, salvageBooks, bookSalvagePreview, craftBook, sortBooks,
        masteryState, learnMastery, unlearnMastery, resetMastery,
        tacticState, tacticBonus, arenaLoadout, arenaExport, arenaState, arenaStakes, arenaRecord, colosseumState, colosseumRecord, arenaDefense, setArenaDefense, weaponGroupOf,
        tagReady, setTagDefense, tagExport, importTag, tagFight,
        ratingAfter, setRatingCopy, arenaPayload, arenaJudge, tagJudge,   // 결투 서버 판정 — 서버 함수와 브라우저가 같이 부른다 (2026-12-01 · R625 · INTERFACE §2-7)
        tacticRules, equipTactic, enchantTactic, synthTactic,   // 작전 카드 — 규칙 · 장착 · 카드 인챈트 · 합성(R611 — 옛 분해 대체) (2026-11-25 · R586 · ~~rerollTactic · toggleTacticLock~~)
        equipUsedTactic, discardUsedTactic,                          // 사용한 카드 — 장착 · 버리기 (2026-11-26 · R589 · 버리기 R611 — 옛 분해 대체)
        constructionState, construct, hasFeature, needOf,
        navTodo,     // 탭 할 일 점 (2026-10-16 · ADR-0637)
        notificationState,   // 상단 종 — 원정 준비 점검 · 처리 대기 (2026-10-30 · 초보 안내 걷음 2026-11-17)
        mainMissionState, mainMissionSync, mainMissionClaim,   // 메인미션 — 판정 · 기록 · 받기 (2026-11-17 · R524 · INTERFACE §2-7)
        // 무한의 탑 — 층 표(사본) · 오른 층 · 적기 · 무리 미리보기 · 단판 (2026-11-19 · R554 · INTERFACE §2-7)
        endlessFloors: ENDLESS.map(f => ({ ...f, ...(f.classes ? { classes: f.classes.slice() } : {}) })), endlessState: colosseumState, endlessRecord: colosseumRecord, endlessPreview, endlessFight,
    };
}

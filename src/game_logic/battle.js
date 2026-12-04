/**
 * 전투 시뮬레이터 — **헤드리스**. 파티·스테이지·시드를 받아 결과와 타임라인을 돌려준다.
 * **런은 라운드 단위로 계산한다** [2026-09-14 · R89 · base_expedition_design §1-1] — `createRun().next()` 한 번이 라운드 하나다.
 *   **걸음 단위로도 돈다** [2026-09-21 · R130 · base_expedition_design §1-5] — `advance(until)` 이 재생 시각까지만 틱을 돌고,
 *   부르는 쪽은 **틱 사이 어디서나** 그 순간의 파티(장비 · 레벨 · 스킬 트리)를 넣을 수 있다(`refit` — 보스 라운드 도중도 포함).
 *   보상(경험치 · 골드 · 도감 · 드롭)은 **이긴 라운드의 몫만** 결과에 들어간다.
 * 화면(ui/battle.js)은 이 타임라인을 시간에 맞춰 옮길 뿐이다 — 인자 없이 끝까지 이어 부르면 `simulate` 와 같고, 쪼개 걸어도 같다.
 * 같은 입력 + 같은 시드 = 같은 타임라인 (엔진 이식 후 대조 검증의 기준).
 *
 * battle_design.md 확정 규칙 (그대로 반영):
 *   · 라운드 구조는 **스테이지가 고르는 세트** — stage.csv:round_set → stage_round.csv. 보통 스테이지는 9라운드(정예 3·6 / 보스 9),
 *     챕터보스 스테이지는 **보스 1라운드**다 (base_expedition_design §1-2 개정 2026-09-11). 편성은 round_budget.csv ·
 *     스테이지 컨셉이 편성을 바꾸는 예외는 spawn_rule.js (monster_design §4 · 2026-09-18)
 *   · 행동 주기 단일 축 (공격/캐스팅 같은 시계), 한 차례에 스킬 하나 + 기본 공격 (2026-10-06 R218 · `skill_runtime.act`)
 *   · **마법 무기는 평타를 치지 않는다** [2026-10-02 · 사용자 확정 · R198 · battle_design §3] — 시전 게이지는 **칸 충전식**이다(R200 · `chargeTick`):
 *     한 바퀴에 칸 하나(상한 [balance.csv:cast_charge_max]) · 시전 한 번에 칸 하나 · 쌓인 칸만큼 틱마다 연달아. 영웅 · 몬스터 같은 규칙 · rng 0
 *   · **행동 게이지는 빈 채로 출발한다** [2026-10-02 · 사용자 확정 · R200 · battle_design §6] — 첫 차례(첫 칸)는 한 바퀴 뒤
 *   · **몬스터도 영웅과 같은 모양이다** — 직업 · 기본 능력치 7종 · 고유 스킬 · 장비 (monster_design §5-1 · 사용자 지시 2026-09-11).
 *     ~~몬스터 소재값(monster.csv) × 등급 배율(spawn_grade.csv)~~ 은 폐기 — `hp`·`attack`·`action_period` 컬럼이 없어졌다
 *   · 용어는 "사망"이 아니라 **전투불능** — 라운드 사이 회복 없음. 회복은 전투 안에서만 일어나고
 *     전투 밖으로 나오면 전원 즉시·무료 회복이다 [2026-09-06, base_expedition_design §1-1]
 *   · **물약** [2026-09-15 · R103 · 칸마다 물약 R104 · battle_design §7-1] — 파티가 같이 쓰는 칸이고 **런 하나 안에서만** 산다(`createRun` 의 `potions` —
 *     칸 하나에 물약 하나 · 앞 칸부터. 스테이지마다 다시 차는 것은 부르는 쪽이 런을 새로 열기 때문이다). HP 비율이 [balance.csv:potion_use_hp_pct] 밑인 영웅이
 *     **차례를 안 쓰고 앞 칸부터** 마신다 · 쿨은 파티가 같이 쓰는 하나 [balance.csv:potion_cooldown_sec](2026-11-02 · R427 — ~~영웅마다~~) · 그 칸 물약의 정해진 양 · rng 0 · 몬스터는 안 마신다
 *
 *   · 피해 계산은 formula.js — battle_design §9 (적중 게이트 → 타격 피해 → 감소). 이 파일은 **누가 언제 때리는가**만 본다
 *   · **몬스터는 영웅과 같은 전투 능력치 체계를 쓴다** (§8-1) — 같은 `strike` 에 같은 모양의 유닛이 양쪽으로 들어간다.
 *     몬스터 방어 200과 영웅 방어 200은 정확히 같은 감쇠를 만든다. 저항은 양쪽 다 **4원소 객체 · 직접 %**
 *   · 적중은 **레벨 차 0/1 게이트** (§9-4) — 영웅은 자기 레벨, 몬스터는 스테이지 레벨(올린 레벨 · 기본 dlvl). 빗나가면 흡혈·반사도 유발되지 않는다
 *   · 원소: **평타는 언제나 물리, 원소 피해는 스킬만 낸다** [2026-10-02 · 사용자 확정 · R198 · §2-1 · §9-5] — 영웅 · 몬스터 같은 규칙.
 *     ~~몬스터는 스테이지 원소(monster.csv:attack_type)로 `computeCombat` 결과를 덮는다~~ 는 컬럼째 폐기
 *   · 반사는 비직격 — 감쇠·치명 없이 공격자 HP 를 직접 깎고 아무것도 유발하지 않는다 (§9-6)
 *   · **물리 경직** [2026-09-17 · R110 · §2-3] — 물리 직격으로 줄어든 HP 가 최대 HP 의 [balance.csv:stagger_hp_pct](비율) 이상이면
 *     [balance.csv:stagger_sec] × (1 − 타격 회복 비율) 만큼 **행동 차례만** 늦춘다(쿨은 돈다 · 다시 걸리면 끝 시각만 새로 · 양쪽 같은 규칙 · rng 0).
 *     타격 회복(`fhr`)의 출처는 갑옷 분노 칸이다(2026-09-18) · ⚠ 상한은 기획 미정이다 (GAME_DESIGN §10 「경직 · 상태이상 개편의 남은 칸」)
 *   · **방어구 옵션** [2026-09-18 · item_design §1 「갑옷 옵션」 · 「투구 옵션」] — 영웅 · 몬스터 같은 규칙(입은 장비대로):
 *     **반격**(맞으면 확률로 때린 적에게 기본 공격 1회 · 내 차례를 쓴다 · 평타와 같은 규칙 — **마법 무기는 평타가 없어 반격하지 않는다** · R198) · **조건부 받는 피해 감소**(때린 쪽의 종족 · 등급 · 열 —
 *     셋을 더해 한 원천으로 곱) · **절대값 피해 감소**(formula.strike) · **원소별 최대 저항**(formula.strike) · **체력 회복 +%**(재생 · 회복 스킬 · 흡혈 · 물약)
 *
 *   · **유닛 생성은 `makeUnit` 하나다** — 영웅도 몬스터도 같은 생성자를 지난다 (§8-1). 그리고 **전투 능력치를 만드는 함수도 하나다**
 *     [개정 2026-09-11 · R79] — ~~`combatFromMonster`~~ 는 삭제되고 몬스터도 `heroSystem.computeCombat` 을 지난다.
 *     필드 이름이 같아서가 아니라 **같은 함수라서** 같다 — 양쪽 유닛이 갈릴 수 없다.
 *     `atk_pct` 버프는 **새 곱셈 층이 아니라 상시 % 와 같은 괄호에 덧셈**이다 (§9-2 "괄호는 둘뿐") —
 *     그래서 유닛이 `atkMinBase`·`atkMaxBase`(괄호 앞 — 범위 양끝 · R90) 와 `atkPct`(괄호 안 Σ 상시 %) 를 따로 든다.
 *   · **액티브 스킬의 실행은 `skill_runtime.js`** (battle_design §3 · §6 · §7 · skill_design §9) — 정의·배정·선택은 skill.js.
 *     이 파일에 남는 것은 **전투 진행**이다: 직격 1회(`strikeOnce`) · 타겟팅 · 전투불능 · 라운드 편성 · 정산.
 *     배리어는 HP 밖 흡수 풀이고, 흡혈·반사는 **배리어가 먹은 몫을 포함한 dmg** 에 비례한다(직격이 들어간 사실은 같다).
 *   · **스킬 계수** (skill_design §13 · 2026-09-10) — 영웅 유닛은 기본 능력치(`stats`)를 들고, 런타임이 시전 순간 `skill.scaleDef` 로
 *     실효 정의를 만든다. 스킬 타격은 능력치 계수(`statMult`)·추가 피해(`procChance`/`procMult`)를 `strikeOnce` 에 싣는다 —
 *     기본 공격은 안 싣고 평타 계수(`mainMult` — 힘 · ~~마법 무기 = 지능~~(2026-09-27) 은 R198 로 소멸 — 마법 무기는 평타가 없다)를 쓴다 (battle_design §9-2 · 2026-09-18 — ~~능력치 항 `flat`~~ 폐기).
 *   · **사건 훅** — `strikeOnce` 가 `hit`/`hitTaken`/`kill` 을, `downed` 가 `down` 을, 런타임이 `cast` 를 발화한다.
 *     유닛의 `reactions` 가 비면 아무 일도 없다 — 발화 **지점**이 곧 rng 순서 계약이다 (INTERFACE §5-2).
 *   · **작전 카드 규칙** — 명시한 편성 또는 스테이지의 적 카드가 쪽마다 규칙을 건다.
 *     리더(파티 = 편성 첫 칸 · 적 = 라운드마다 하나)를 읽고 발동하면 `tactic` 이벤트를 남긴다.
 *     **없으면(`null` · 빈 배열) 한 글자도 안 다르다** — 굴림 · 이벤트 · 유닛 필드가 안 생긴다
 *   · **스킬 id 전용 코드가 없다** [2026-09-24 · R151 · PLAN_skill_structure 2단계] — 이 파일이 스킬에 대해 아는 것은 규칙뿐이다:
 *     오오라(`cast = aura`)를 창으로 건다 · 라운드가 바뀌면 `round_end = close` 창을 닫는다 · 쓰러지면 사건 `on_death` 를 쏜다(`rt.fire`) ·
 *     표식(`taunt` · `duel`)을 타겟팅이 읽는다. ~~결투 창 닫기 · 자폭 `blast`~~ 는 데이터(걸린 효과 · 하는 일 줄)로 갔다
 *
 * ⚠ 아직 미확정이라 이 파일이 임시로 두는 것:
 *   ~~타겟팅: 진형·어그로 미확정 → 랜덤~~ **확정 2026-09-09** — 대상 선택은 **전열 우선(하드 게이트)**이다:
 *     전열 생존자가 있으면 후열은 대상이 안 되고, 전열이 전멸해야 뒤가 열린다 (battle_design §3-1).
 *     우선순위는 **좁은 계약부터** — 작전 카드(일기토 · 쐐기진 표식) → 지목(결투) → 도발 → 문(트로이 목마의 후열 문 · 전열) → 무작위. 앞의 셋은 진형을 무시한다.
 *     지목 · 도발은 **양쪽 같은 규칙**이다 [2026-11-26 · R586 D13 — ~~적 측 고르기만 읽었다~~].
 *   유닛의 `reactions`(사건 훅 등록)는 **자리만** 있고 싣는 소비자가 없다 — 마스터리 T3 몫 (skill_design §5).
 *   상태이상은 **결빙 · 화상 · 중독 · 스턴** [2026-09-28 · R177 · R178 · battle_design §2-4 ~ §2-7] — 스킬 타격이 맞은 대상에게 건다(`strikeOnce` 의 `sk.onHit` → `rt.applyStatus`).
 *     화상은 받는 피해 · 받는 회복을 창 파생(`skill_effects`)으로 밀고, 중독은 틱(`poisonTick` — 창 만료 뒤 · 재생 앞), 스턴은 `stun` 이 행동 예약 · 쿨을 민다.
 *   전직·마스터리·패시브는 미구현 — 지금 도는 것은 직업 기본 액티브뿐이다 (프로토타입 §9-0).
 *   ~~몬스터의 치명·반사·피해 감소는 0~~ → **[폐기 2026-09-11 · D2 사용자 확정]** 몬스터도 **영웅과 같은 밑수**를 받는다
 *     (기본 치명 확률 · HP 재생 밑수) — 「몬스터를 영웅과 같은 구조로」가 목적이라 특수 분기를 두지 않는다.
 *     반사·피해 감소는 여전히 접사·정예 특성이 붙을 때만 값이 생긴다. ⚠ battle_design §8-1 출처 표의
 *     「치명·재생은 정예 특성이 얹는다」와 부딪히는 것을 알고 택했다 (DEV_PLAN R79).
 *   도감: 처치 수(`kills`)가 레벨의 출처다 (monster_design §8) — ~~처치마다 카드 판정~~ 은 2026-09-21 삭제(도감 카드 걷음 · 처치당 rng 1회가 빠졌다).
 *
 *   · **드롭 = 그 몬스터가 입고 있던 장비다** [개정 2026-09-11 · R79 · item_design §1 2단계]. **처치당 최대 1개**(08-27)는
 *     그대로이고 판정도 1회 · 등급은 확률 배율(`spawn_grade.csv:drop_chance_mult`)이다. 바뀐 것은 **무엇이 떨어지나** —
 *     판정 뒤 **입은 부위 중 하나**를 골라 그 아이템을 그대로 낸다. 파이프라인 3~6단계(ilvl · 희귀도 · 접사 · 개체 굴림)는
 *     **스폰으로 옮겨갔다**(`spawnRound`) — 그래서 등급 반영이 해소됐다(~~DEV_PLAN R20~~): ilvl = 가운데 `스테이지 레벨 + gear_ilvl_add` ± 반폭(부위마다 균등 · ~~굴림 없음~~ 2026-10-06) ·
 *     희귀도 = 그 등급 × 그 단의 한 행(`gearRarity` — `gear_rarity.csv` · 2026-10-24 R350 · 노말 일반몹은 레어 0) · 레어 이상 가중에 파티 평균 매직찬스. ⚠ 굴림 수가 **스폰 수**를 따라가고(몬스터마다 제 줄이라 전투 수열은 안 민다 · 2026-09-22), 파티의 매직찬스가 **적 장비도 좋게 한다**
 *     (사용자가 알고 택한 「이스터에그」). 적의 소환 벽은 처치가 아니다 — `onKill` 을 안 지난다.
 *   · **그 한 개는 장비 또는 스킬북이다** [2026-09-29 · R179 · item_design §1 드롭 1-2 · 2026-11-15 · R504 ~~스킬 도안~~] — 판정 뒤 종류 1회 · 책은 그 몬스터가 든 칸의 스킬북(`result.books`).
 *   · **처치는 재료를 뱉지 않는다** [2026-10-29 · R373 · item_design §1 — ~~처치 재료 판정 1회 → 종류 1회~~ 2026-10-06] — 원정의 재료는 떨어진 장비를 분해해서 나온다(state).
 */

import { createFormula, FIXED_DMG } from './formula.js';
// 원소 어휘만 가져온다 — 시스템 주입이 아니다 (skill.js 와 같은 취급 · INTERFACE §1)
import { ELEMENTS } from './hero.js';
import { cooldownSec, createHooks, createSkillRuntime } from './skill_runtime.js';
import { barrierPut, barrierSum, barrierTake, refreshDerived, weaponOnHit, stateOf, strongestOf, sumOf, ATTACK_TARGETS, CONDITIONS, EFFECTS } from './skill_effects.js';
// 스테이지 편성 예외 — 규칙이 코드라서 주입이 아니라 import 다 (skill_effects.js 와 같은 취급 · INTERFACE §2-13)
import { OPENING_SPAWN, STAGE_SPAWN_RULES, spawnRuleKey } from './spawn_rule.js';
// 만남 줄 — 라운드 씨앗을 용도 · 몬스터 자리 · 장비 부위로 나눈다 (INTERFACE §5-1).
/* @include hell */
import { chapterDebuffLookup } from './chapter_debuff.js';
/* @end */
import { makeRng, deriveSeed } from './rng.js';
import { createEffectTracker } from './battle_effects.js';

/** 난수 용도 번호는 저장 · 서버 재현 계약이다. 표의 값이 바뀌면 같은 판의 내용도 바뀐다. */
export const ENCOUNTER_STREAMS = Object.freeze({
    formation: 0xF04D, gear: 0x6EA4, skill: 0x5C11, drop: 0xD40F,
    weapon: 0x6A00, wear: 0xC10F, part: 0x6E40,
    order: 0x0DE5,   // 시작 순서 줄 — 라운드마다 `makeRng(deriveSeed(roundSeed ^ order, 0))` 하나(`startRanks` · 2026-11-16 R515 · INTERFACE §5-3)
    tactic: 0xE7AC,  // 적 진형 카드 줄 — 정예 · 보스 라운드마다 후보가 있으면 1회(`enemyFormationOf` · 2026-12-02 R629 · INTERFACE §5-3)
});
/** 부위 번호는 선택 부위의 유무 · 순서와 무관하다. 새 부위는 뒤에 붙인다. */
export const MONSTER_GEAR_PARTS = Object.freeze(['weapon', 'helmet', 'armor', 'gloves', 'boots', 'amulet', 'ring']);

/**
 * 작전 카드 규칙 어휘 [2026-11-26 · R586 · PLAN_tactic_cards_impl §2 · §6 · battle_design §3-3] — rule → 받는 수치 칸(p1 · p2 · p3)의 종류.
 *   `sec` = 초(0 초과) · `frac` = 몫(0 초과 1 이하) · 안 받는 칸은 읽지 않는다. 이 밖의 rule · 칸이 어긋난 수치는 `createRun` 이 **rng 를 쓰기 전에** 던진다.
 *   **정의는 CSV(`tactic_card.csv`) · 종류는 코드** — 규칙의 뜻은 이 파일의 `createRun` 「작전 카드 규칙」 묶음이 든다 (INTERFACE §2-6 · §2-9 「규칙 어휘」)
 */
export const TACTIC_RULES = Object.freeze({
    duel: Object.freeze([]), wedge: Object.freeze(['sec']), trojan: Object.freeze(['sec']), charge: Object.freeze(['sec']),
    shieldwall: Object.freeze(['frac']), guard: Object.freeze(['frac']), turtle: Object.freeze(['sec', 'frac', 'frac']), retreat: Object.freeze(['frac']),
    poison_arrow: Object.freeze(['frac']), fire_arrow: Object.freeze(['frac', 'frac']), baggage: Object.freeze(['frac']),
    guardian: Object.freeze(['frac']), unity: Object.freeze(['frac', 'count']), dying_curse: Object.freeze(['frac', 'count']), giant: Object.freeze(['frac']),
    desperate_charge: Object.freeze(['frac']),
    mutual_cover: Object.freeze(['frac']), open_order: Object.freeze(['frac']),
    last_stand: Object.freeze([]),
    pursuit: Object.freeze([]),
    crane_wing: Object.freeze(['frac']),
    field_medics: Object.freeze(['frac']),
    vanguard_barrier: Object.freeze(['frac']),
    aimed_fire: Object.freeze(['frac']),
    focused_fire: Object.freeze(['frac']),
    rapid_deployment: Object.freeze(['frac']),
});
const legacyTacticParams = new Map([['hammer_anvil', ['frac']], ['volley', ['frac']], ['iron_line', ['frac']]]);

/**
 * `createRun` 의 `tactics` → 쪽마다 `rule → Rule` 표 [2026-11-26 · R586 · INTERFACE §2-6 「작전 카드」]. `null` · 빈 배열이면 빈 표 둘(카드 없음).
 *   던지는 것 — 모양(객체 · 쪽마다 배열) · 모르는 rule · `card` 가 빈 것 · **한쪽에 같은 rule 두 번** · 받는 칸의 수치가 종류(`TACTIC_RULES`) 밖.
 *   Rule 은 **복사해 굳힌다** — 부르는 쪽이 뒤에 배열을 고쳐도 도는 런의 규칙은 안 바뀐다(출발 때 굳는다 · `refit` 도 안 바꾼다) · 순수 · rng 0
 */
function tacticTable(tactics) {
    const T = { party: new Map(), enemy: new Map() };
    if (tactics == null) return T;
    if (typeof tactics !== 'object' || Array.isArray(tactics)) throw new Error(`battle: tactics ${JSON.stringify(tactics)} — { party: Rule[], enemy: Rule[] } 이거나 null 이어야 한다 (INTERFACE §2-6)`);
    for (const side of ['party', 'enemy']) {
        const list = tactics[side] ?? [];
        if (!Array.isArray(list)) throw new Error(`battle: tactics.${side} — Rule 배열이어야 한다 (INTERFACE §2-6)`);
        list.forEach((r, i) => {
            // Expeditions already in progress may carry the previous rule in their departure snapshot.
            const kinds = Object.hasOwn(TACTIC_RULES, r?.rule) ? TACTIC_RULES[r.rule] : legacyTacticParams.get(r?.rule);
            if (!kinds) throw new Error(`battle: tactics.${side}[${i}] rule '${r?.rule}' — 모르는 규칙 (INTERFACE §2-6 · §2-9 「규칙 어휘」)`);
            if (typeof r.card !== 'string' || !r.card) throw new Error(`battle: tactics.${side}[${i}] card '${r.card}' — 카드 id 가 있어야 한다 (INTERFACE §2-6)`);
            if (T[side].has(r.rule)) throw new Error(`battle: tactics.${side} 에 rule '${r.rule}' 이 두 번 — 한쪽에 같은 규칙은 하나다 (PLAN_tactic_cards_impl §2)`);
            kinds.forEach((k, j) => {
                const v = r[`p${j + 1}`];
                if (!(typeof v === 'number' && Number.isFinite(v) && v > 0 && (k === 'count' ? Number.isInteger(v) : k === 'sec' || v <= 1)))
                    throw new Error(`battle: tactics.${side}[${i}] ${r.rule} p${j + 1} '${v}' — ${k === 'count' ? '양의 정수' : k === 'sec' ? '0 초과 초' : '0 초과 1 이하 몫'}이어야 한다 (INTERFACE §2-6)`);
            });
            T[side].set(r.rule, Object.freeze({ card: r.card, rule: r.rule, p1: r.p1 ?? null, p2: r.p2 ?? null, p3: r.p3 ?? null }));
        });
    }
    return T;
}

const TICK = 0.1;
/**
 * 탐욕 T4 ③ 전리품이 줍는 버프의 능력치 [2026-12-02 · R634 · PLAN_sin_t4 §8 D2] — 창 합이 능력치를 미는 수치 칸만(표식 · 장치 창 — 도발 · 변신 · 회피 횟수 · 보호막 따위는 안 줍는다).
 *   값이 양수인 · 상태이상이 아닌 · 상대 편이 걸지 않은 · 시간이 있는 · 조용하지 않은 창만 버프로 친다(옛 시기 T4 빼앗기의 버프 정의와 같다)
 */
const SPOIL_STATS = new Set(['atk_pct', 'period_pct', 'guard_pct', 'res_pct', 'def_pct', 'res_elem', 'hp_max_pct', 'regen_pct', 'regen_hp_pct', 'dr_pct',
    'crit_pct', 'crit_dmg_pct', 'lifesteal_pct', 'final_dmg_pct', 'final_phys_pct', 'phys_pct', 'recv_pct', 'basic_pct', 'vs_burn_pct', 'def_ignore']);
/** 나태 T4 ① 미뤄 둔 고통의 장치 지속 피해 출처 id — 노드 id 그대로(화면이 노드 id 로 이름 · 그림을 찾는다 · R634) */
const DEFER_PAIN = 'sin_sloth_t4_deferpain';
/** 죄종 T4 창 · 표식 · 겹 · 이벤트의 출처 id(`s`) = 그 칸의 노드 id [2026-12-02 · R634 · PLAN_sin_t4 §8 D1] */
const T4N = Object.freeze({
    followup: 'sin_wrath_t4_followup', frenzy: 'sin_wrath_t4_frenzy', firstblood: 'sin_wrath_t4_firstblood',
    snatch: 'sin_envy_t4_snatch', covet: 'sin_envy_t4_covet', hamstring: 'sin_envy_t4_hamstring',
    spoils: 'sin_greed_t4_spoils', slumber: 'sin_sloth_t4_slumber', deferdeath: 'sin_sloth_t4_deferdeath',
    hunger: 'sin_gluttony_t4_hunger', chew: 'sin_gluttony_t4_chew', digest: 'sin_gluttony_t4_digest',
    brand: 'sin_lust_t4_brand', charm: 'sin_lust_t4_charm', intoxicate: 'sin_lust_t4_intoxicate',
    laststand: 'sin_pride_t4_laststand', command: 'sin_pride_t4_command', lookdown: 'sin_pride_t4_lookdown',
});
/** 죄종 T4 가 읽는 보조 키 — 칸을 든 유닛이 없어도 로드에서 본다(없으면 NaN 이 조용히 샌다 · R634) */
const SIN_T4_KEYS = ['mastery_t4_frenzy_taken_pct', 'mastery_t4_frenzy_sec', 'mastery_t4_snatch_pct', 'mastery_t4_snatch_sec', 'mastery_t4_covet_pct', 'mastery_t4_covet_sec',
    'mastery_t4_hamstring_sec', 'mastery_t4_hamstring_cap_pct', 'mastery_t4_spoils_full_mult', 'mastery_t4_deferpain_sec', 'mastery_t4_slumber_max_sec',
    'mastery_t4_deferdeath_start_pct', 'mastery_t4_deferdeath_drain_pct', 'mastery_t4_hunger_cap_pct', 'mastery_t4_chew_max', 'mastery_t4_digest_max',
    'mastery_t4_intoxicate_sec', 'mastery_t4_command_ally_ratio'];
/** 걸음을 끊는 자리의 부동소수 여유 — 시각은 0.1 을 거듭 더해 꼬리가 붙는다(`advance`). **틱을 몇 번 도느냐만** 정하고 틱 안의 계산에는
 *  안 들어가므로 결과를 안 바꾼다(끊는 자리만 옮긴다 · INTERFACE §5-3 · R130). 행동 차례 판정(`u.next`)도 같은 여유를 쓴다(2026-10-02 · #69) */
const STEP_EPS = 1e-6;
/** 공격력이 없는 쪽의 범위 — 소환 · 마법 무기가 아닌 쪽의 회복 밑수 (R90) */
const NO_DMG = Object.freeze({ min: 0, max: 0 });
const NO_ADV = Object.freeze({});   // 전직 공통 줄 능력치가 없는 유닛 (2026-11-13 R471)

/**
 * @param {object} data
 *   balance, monsters(byId), stages(byId), roundSets {round_set: [{round_num, round_type}]} (세트마다 round_num 순),
 *   budgets(byKey: normal/elite/stage_boss/chapter_boss), grades(byKey), sins [...],
 *   eliteTraits {sin: {sinId: [masteryNodeId]}, enchant: [element], def: [defId]} — 정예 특성 칸의 풀 (2026-10-24 · R344 · monster_design §6 · 생성 시 검사 ·
 *     둘째 칸 = 강화 원소 넷 · 2026-11-17 R528 — ~~`stat` 능력치 일곱~~), itemSystem,
 *   skillSystem — skill.js (정의·발동 선택). 없으면 액티브 없이 기본 공격만 돈다,
 *   heroSystem — hero.js. **몬스터도 `computeCombat` 을 지난다** (§8-1 「계산이 한 곳」 · 신설 2026-09-11 R79),
 *   classSkills {classId: [skillId]} — 보스의 한 칸 더의 후보 풀. item·hero 에 넘기는 **같은 표**다 (신설 2026-09-11 R79 · ⚠ 보스마다 정한 고유 스킬이 서기 전의 임시 · R269),
 *   slots [partId] — 장비 부위 어휘. 등급의 입는 부위(`spawn_grade.csv:wear_fixed` · `wear_optional`) 검증에만 쓴다 (신설 2026-09-11 R79 · 개정 2026-10-12 R245),
 *   levelXp [{level, monsterXp}] — `level_xp.csv`. 몬스터 레벨 → 처치 XP 기준값 (신설 2026-09-28 · 1 ~ 만렙을 덮어야 한다),
 *   difficulties [{id, wearChance, skillSlots, monsterDmgMult, monsterHpMult, eliteTraitSlots, gearIlvlFixed}] — (eliteTraitSlots = 정예 특성 칸 수 · 2026-10-24 R344 · ~~rarityMax~~ R342 → 2026-10-24 R350 `gearRarity` 의 0) —`difficulty_tier.csv` 순서대로. 몬스터가 **선택 부위**를 입을 확률 · 첫 단이 기본 · 없으면 확률 1 (신설 2026-10-12 R245) ·
 *     몬스터 **스킬 칸 수**(난이도가 연다 — 노말 1 · 나이트메어 2 · 헬 3 · 없으면 1 · 2026-10-18 R269), 몬스터 **스킬 레벨** monsterSkillLevel(모든 칸 · 노말 1 · 나이트메어 4 · 헬 7 · 없으면 1 · 2026-11-17 R527), 몬스터 **데미지 · HP 배수**(전역 배율 위에 곱한다 · 없으면 1 · 2026-10-21 R301),
 *     몬스터 장비 **아이템 레벨 고정**(gearIlvlFixed 1 = 그 몬스터의 레벨 — 헬 · 없으면 굴림 · 2026-10-28 R366),
 *     **영웅 원소 저항 페널티** heroResPenalty(비율 · 파티 영웅의 원소 저항 넷에서 뺀다 · 노말 0 · 나이트메어 0.3 · 헬 0.7 · 없으면 0 · 2026-11-17 R535),
 *   gearRarity {grade: {difficultyId: {normal, magic, rare, epic, legendary}}} — `gear_rarity.csv`. 몬스터 장비 희귀도 가중치 **등급 × 단 한 장**
 *     (행마다 합 100 · 에픽 · 레전더리를 안 여는 단은 0 · 2026-10-24 R350 · item_design §1 희귀도). 주면 등급 × 단 칸이 다 있어야 한다 · 없으면 드롭 가중치,
 *   chapterDebuffs [{difficultyId, chapter, sin, effect, value, intervalSec, durationSec, cap}] — `chapter_debuff.csv`. 단 · 장마다 그 장 죄종의 디버프 한 줄
 *     (헬 · 2026-10-28 R366 · base_expedition_design §1-4 · 생성 시 검사). 없으면 디버프 없음,
 *   monsterRoles {role: {rank}} — `monster_role.csv`. **적의 자리**를 정한다 (진형 확정 2026-09-09).
 *     모르는 역할은 **전열(0)** 로 떨어뜨린다 — 빠뜨린 몬스터가 뒤에 숨어 무적이 되는 것보다 앞에 서는 편이 안전하다
 */
export function createBattleSystem(data) {
    const B = data.balance;
    const F = createFormula(B);
    const SK = data.skillSystem ?? null;
    // 기본 결빙 — 냉기 스킬 타격이 제 결빙 줄이 없을 때 거는 것(`skill_status.csv:freeze` · 2026-11-13 R471 · advance_tree_draft §2) · 표가 없으면 null(안 건다)
    const BASE_FREEZE = (() => { const st = SK?.statuses?.freeze; return st ? { status: st.id, stat: st.stat, value: st.value, dur: st.dur, element: st.element, roundEnd: st.roundEnd, ailment: st.ailment } : null; })();
    const HS = data.heroSystem ?? null;            // 몬스터도 computeCombat 을 지난다 (R79)
    const CLASS_SKILLS = data.classSkills ?? {};   // 보스의 한 칸 더의 후보 풀 (R79 · ⚠ 보스마다 정한 고유 스킬 전의 임시 · R269)
    if (!HS) throw new Error('battle: heroSystem 이 없다 — 몬스터도 computeCombat 을 지난다 (INTERFACE §2-6)');
    // 정예 특성 칸의 풀 (R344 · monster_design §6) — 죄종마다 그 마스터리 T2 · 강화(원소 넷 · R528) · 방어. 비면 그 칸 굴림이 undefined 를 싣는다
    const ET = data.eliteTraits ?? {};
    for (const s of data.sins ?? [])
        if (!ET.sin?.[s]?.length) throw new Error(`battle: eliteTraits.sin.${s} 가 비었다 — 그 죄종의 마스터리 T2 (mastery_node.csv · INTERFACE §2-6 · R459)`);
    const maxTraitSlots = Math.max(1, ...(data.difficulties ?? []).map(d => d.eliteTraitSlots ?? 1));
    for (const k of ['enchant', /* @include defense */ 'def', /* @end */].slice(0, maxTraitSlots - 1))
        if (!ET[k]?.length) throw new Error(`battle: eliteTraits.${k} 가 비었다 (INTERFACE §2-6)`);
    // 정예 강화 [2026-11-17 · R528 · monster_design §6-1] — 풀은 원소 넷 · 값 키가 다 있어야 한다(없으면 NaN 피해가 조용히 샌다)
    /* @include enchant */
    for (const el of ET.enchant)
        if (!['fire', 'cold', 'lightning', 'poison'].includes(el)) throw new Error(`battle: eliteTraits.enchant '${el}' — 원소 넷 중 하나 (INTERFACE §2-6 · R528)`);
    for (const k of ['elite_enchant_add_pct', 'elite_enchant_chain_pct', 'elite_enchant_back_mult', 'elite_enchant_blast_mult',
        'elite_enchant_cloud_mult', 'elite_enchant_cloud_sec', 'elite_enchant_frost_pct', 'elite_enchant_bolt_sec', 'elite_enchant_bolt_mult'])
        if (maxTraitSlots >= 2 && !(B[k] > 0)) throw new Error(`battle: balance.csv 의 ${k} 가 없거나 0 이하다 (정예 강화 · R528)`);
    /* @end */
    // 파티 골드 · 드랍 · 매직의 체감 K [2026-10-05] — 없으면 정산이 NaN 으로 조용히 샌다
    for (const k of ['party_gold_find_k', 'party_item_find_k', 'party_magic_find_k'])
        if (!(B[k] > 0)) throw new Error(`battle: balance.csv 의 ${k} 가 없거나 0 이하다`);
    // 죄종 T4 보조 키 [2026-12-02 · R634] — 조립에 죄종 T4 칸이 있으면 다 있어야 한다(손으로 만든 검증 시스템처럼 마스터리 표가 없으면 안 본다)
    if (HS.masteryNodes?.some(n => n.treeKind === 'sin' && n.tier === 4))
        for (const k of SIN_T4_KEYS) if (!(typeof B[k] === 'number' && B[k] >= 0)) throw new Error(`battle: balance.csv 의 ${k} 가 없거나 음수다 (죄종 T4 · R634)`);
    // 적의 랭크 — `monster.csv:role` → `monster_role.csv:rank` (0 전열 · 1 후열). 화면이 들고 있던 규칙을 CSV 로 올린 것이다
    const ROLES = data.monsterRoles ?? {};
    // 종족의 몸 [2026-10-29 · R388 · monster_design §3-1 · INTERFACE §2-6] — 표가 없는 조립(손으로 만든 검증 시스템)은 비어 몸이 없다(종전 그대로).
    const RACES = data.races ?? {};
    for (const [id, r] of Object.entries(RACES)) {
        for (const k of ['hp', 'regen', 'dmg', 'def']) if (!(typeof r[k] === 'number' && r[k] > 0)) throw new Error(`battle: 종족 ${id} 의 몸 ${k} '${r[k]}' — 양수여야 한다 (monster_type.csv)`);
        if (!(typeof r.res === 'number' && Number.isFinite(r.res))) throw new Error(`battle: 종족 ${id} 의 몸 res '${r.res}' (monster_type.csv)`);
        // 면역(R522 · R526) — 강타 · 흡혈 · 결빙 · 불리언이거나 없다(없으면 면역 없음)
        for (const k of ['noCrush', 'noLeech', 'noFreeze']) if (r[k] !== undefined && typeof r[k] !== 'boolean') throw new Error(`battle: 종족 ${id} 의 ${k} '${r[k]}' — 불리언이어야 한다 (monster_type.csv:crush_immune · leech_immune · freeze_immune)`);
    }
    const rankOfRole = role => ROLES[role]?.rank ?? 0;
    const EPS = SK ? SK.EPS : 0;                // 준비·만료 판정 허용 오차 (skill.js — INTERFACE §5-3)
    const r1 = v => Math.round(v * 10) / 10;
    /** 지금 값 자르기 — 소수 4자리 (INTERFACE §5-3 · R305). 괄호를 나눴다 곱한 공격력의 ULP 꼬리가 창 없이도 바뀐 것으로 읽히지 않게 · 표시값이라 전투는 안 읽는다 */
    const r4 = v => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : v);
    /**
     * 유닛의 지금 값 — **세부 옵션 줄 id** 로 [2026-10-21 · R305 · INTERFACE §2-6 `stat` · SCREEN_DESIGN §2 「유닛 툴팁 규격」].
     *   창 · 겹 · 깎인 방어 · 갈아입기가 민 뒤의 유닛 필드를 그대로 옮긴다(계산 없음). 공격력 두 줄은 그 유닛의 시트에 선 쪽(`liveAtk`)만 범위이고
     *   다른 쪽은 `null`(시트에 없는 줄 — 갈아입어 무기 종류가 바뀌면 옛 줄이 `null` 로 간다) · 받는 회복(`recv`)은 시트의 `option_fx.recv` 자리다
     */
    const liveRows = u => {
        const atk = { min: r4(u.atkMin), max: r4(u.atkMax) };
        return {
            atk_physical: u.liveAtk === 'atk_physical' ? atk : null, atk_magic: u.liveAtk === 'atk_magic' ? atk : null,
            action_period: r4(u.period), hp_max: u.hpMax, defense: r4(u.def), damage_reduction: r4(u.dr),
            res_fire: r4(u.res.fire), res_cold: r4(u.res.cold), res_lightning: r4(u.res.lightning), res_poison: r4(u.res.poison),
            hp_regen: r4(u.regen), cooldown_reduction: r4(u.cdr), recv: r4(u.recv),
        };
    };
    /** 두 줄 값이 같은가 — 범위(`{min, max}`)는 양끝 · 나머지는 `Object.is`(값이 없는 줄끼리도 같다) */
    const sameRow = (a, b) => (a && typeof a === 'object' ? a.min === b?.min && a.max === b?.max : Object.is(a, b));
    /**
     * 무기 판정 [2026-09-29 · R187 · 개정 2026-10-03 · R204 · skill_design §2-2] — **무기의 힘을 끌어다 쓰는 스킬**(타격 · 회복 · 소환)은
     *   칸을 가리지 않고 그 스킬 직업의 무기군을 들어야 나간다 · 걸린 효과만 거는 스킬은 무기를 안 본다(규칙은 `skill.fitsWeapon` 하나).
     *   ~~배운 스킬 칸만~~(10-02 · R197) 대체. 몬스터도 같은 규칙이다 — 지금 데이터는 전부 제 무기군과 맞아 꺼지는 칸이 없다.
     *   무기군 → 직업 목록은 여기서 푼다(skill.js 는 아이템을 모른다). 맨손 · 모르는 무기군 = `null` → 무기가 필요한 스킬이 안 맞는다.
     *   무기군 키가 **없는** 파티 유닛(`undefined` — 직업을 손으로 실은 검증 파티)은 판정하지 않는다 (INTERFACE §2-6)
     */
    const fitterOf = group => {
        if (group === undefined || !SK) return () => true;
        const classes = data.itemSystem.groupOf({ slot: 'weapon', group })?.classes ?? null;
        return def => SK.fitsWeapon(def, classes);
    };
    /**
     * 칸 하나를 전투에 세운다 — 정의를 풀고 준비 시각을 얹는다. **무기가 안 맞는 칸은 꺼진 채 선다**(R187 · R204 · battle_design §6):
     *   `readyAt = Infinity` 라 `pickReady` 가 안 고르고(차례를 안 먹는다) 쿨이 멈춘다 · 남은 쿨은 `frozen`(초).
     *   **출처를 안 본다** — 고유 · 배운 · 전직(몬스터 보스 셋째 칸 포함) 칸 모두 스킬이 정한다(2026-10-03 · R204 — ~~배운 칸(`source = book`)뿐~~ R197)
     * @param frozen 꺼질 때 멈춰 둘 쿨(초) — 갈아입기가 넘긴다 · 전투 시작 · 등장은 0 으로 세운 뒤 `readyCools` 가 한 바퀴로 고친다(R187)
     */
    const slotOf = (a, def, fits, readyAt, frozen = 0) => (fits(def)
        ? { id: a.id, def, readyAt, source: a.source }
        : { id: a.id, def, readyAt: Infinity, source: a.source, off: true, frozen });
    /**
     * 칸을 **준비된 채** 세운다 [2026-11-16 · R515 · battle_design §6 — ~~쿨 한 바퀴부터~~ R427] — 전투 시작(파티 — 스테이지 · 결투장 · 레이드 한 판) ·
     *   라운드를 열 때(적 — 그 라운드에 새로 선다) · 불러낼 때(새로 서는 무리 · 되살아난 무리) 부른다. 파티는 라운드를 넘어 잇는다(2026-11-03 R429 — 다음 스테이지는 새 런이라 다시 준비)
     *   켜진 칸 = `readyAt = at` · 꺼진 칸(무기가 안 맞는 칸 · R187) = 얼린 쿨이 한 바퀴 — 켜지면 그때부터 한 바퀴다(바꿔 낀 스킬과 같다) · rng 0
     */
    const readyCools = (u, at) => {
        for (const a of u.actives) {
            if (a.off) a.frozen = cooldownSec(B, u, a.def);
            else a.readyAt = at;
        }
    };
    /**
     * 칸 쿨을 **지금부터 한 바퀴** — 일으키기(리저렉션)로 선 유닛이 쓴다(쓰러진 동안의 쿨은 버린다 · 꼬리 `res_fresh` 는 준비 — `rise`) [R427 의 옛 `restartCools` 그대로 · R515 에서 갈렸다].
     *   켜진 칸 = `at` + 쿨 한 바퀴(`cooldownSec` — 그 순간의 `cdr`) · 자동 시전(`auto`)은 곧바로 · 꺼진 칸 = 얼린 쿨이 한 바퀴 · rng 0
     */
    const lapCools = (u, at) => {
        for (const a of u.actives) {
            const lap = cooldownSec(B, u, a.def);
            if (a.off) a.frozen = lap;
            else a.readyAt = a.def.cast === 'auto' ? at : at + lap;
        }
    };
    /**
     * 시작 순서 `rank` 를 칸마다 단다 [신설 2026-11-16 · R515 · battle_design §5] — 모두 준비된 채 서므로 첫 차례들에 나갈 순서다(`skill.pickReady` 의 동률 결정자).
     *   `u.startOrder`: `fixed` = 칸 순서(영웅이 정한 순서 — `activesFor` 가 이미 그 순서로 세웠다) · `random` = 칸 전체를 섞는다(정하지 않은 영웅) ·
     *   `buffFirst` = 걸린 효과만 거는 칸(`def.effectOnly` — 버프 · 디버프)을 섞어 앞에, 나머지를 섞어 뒤에(몬스터 · 결투장 AI 팀).
     *   섞기 = 피셔-예이츠(뒤에서부터 `j = floor(r × (i + 1))`) · `rng` = 그 라운드의 시작 순서 줄(`ENCOUNTER_STREAMS.order` — 전투 rng 를 안 민다 · INTERFACE §5-3)
     */
    const shuffled = (list, rng) => {
        const a = list.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    };
    const startRanks = (u, rng) => {
        const mode = u.startOrder ?? (u.side === 'party' ? 'random' : 'buffFirst');
        const slots = u.actives;
        const order = mode === 'fixed' ? slots
            : mode === 'buffFirst' ? [...shuffled(slots.filter(a => a.def.effectOnly), rng), ...shuffled(slots.filter(a => !a.def.effectOnly), rng)]
            : shuffled(slots, rng);
        order.forEach((a, k) => { a.rank = k; });
    };
    // 처치 XP 기준값 — 몬스터 레벨 → `level_xp.csv:monster_xp` (2026-09-28 · ~~monster_xp_base × monster_xp_growth ^ (lvl − 1)~~).
    //   몬스터 레벨은 만렙을 안 넘으므로(`hero_level_cap`) 1 ~ 만렙을 못 덮으면 생성 때 던진다
    const MONSTER_XP = new Map((data.levelXp ?? []).map(r => [r.level, r.monsterXp]));
    for (let l = 1; l <= B.hero_level_cap; l++)
        if (!(MONSTER_XP.get(l) > 0)) throw new Error(`battle: level_xp.csv 에 레벨 ${l} 의 monster_xp 가 없다 (상한 ${B.hero_level_cap})`);

    /** 부위 목록 칸 — `|` 로 가른다. **이 순서가 장비 굴림 순서**다 (INTERFACE §5-2) */
    const partsOf = v => String(v ?? '').split('|').filter(Boolean);
    /**
     * 입는 부위는 **등급이 정한다** [2026-10-12 · R245 · monster_design §5-1 — ~~`monster.csv:wear_slots`~~ 몬스터마다] —
     *   `fixed` = 언제나 입는다(`spawn_grade.csv:wear_fixed` — 무기 · 갑옷) · `optional` = 부위마다 그 단의 확률로 입는다(`wear_optional`)
     */
    const wearOf = g => ({ fixed: partsOf(g.wear_fixed), optional: partsOf(g.wear_optional) });
    /** 난이도 단 — 선택 부위 착용 확률 `[difficulty_tier.csv:wear_chance]` · 안 준 단 · 표에 없는 단은 첫 단 · 표가 없는 조립은 1(다 입는다) */
    const DIFFS = data.difficulties ?? [];
    const scoped = DIFFS.some(d => Number.isFinite(d.lastChapter));
    const diffOf = diff => DIFFS.find(d => d.id === diff) ?? DIFFS[0];
    const STAGE_TACTICS = data.stageTactics ?? new Map();
    if (STAGE_TACTICS.size && !(Number.isInteger(B.stage_tactic_min_order) && B.stage_tactic_min_order > 0))
        throw new Error('battle: balance.csv:stage_tactic_min_order는 양의 정수여야 한다');
    /*
     * 정예 · 보스 라운드의 적 진형 카드 [2026-12-02 · 사용자 · R629 · INTERFACE §2-6 「작전 카드 규칙」] — 그 라운드에 선 적의 자리(전열 · 후열 수)마다
     *   그 자리를 조건으로 거는 진형 규칙(tactic_card_design §4 표) · 후보 = 주입 `formationCards` 중 그 규칙을 든 카드(행 순) · 고르기는 `enemyFormationOf`
     */
    const ENEMY_FORMATION_RULES = {
        front: ['desperate_charge', 'last_stand', 'pursuit'],
        '2-1': ['mutual_cover', 'crane_wing', 'field_medics'],
        '1-2': ['guardian', 'vanguard_barrier', 'aimed_fire'],
        back: ['open_order', 'focused_fire', 'rapid_deployment'],
    };
    // 생성 때 `tactics` 와 같은 검사 — 모르는 규칙 · 어긋난 수치 · 같은 규칙 두 번이면 던진다
    const FORMATION_CARDS = [...tacticTable({ enemy: data.formationCards ?? [] }).enemy.values()];
    const formationPool = Object.fromEntries(Object.entries(ENEMY_FORMATION_RULES)
        .map(([at, rules]) => [at, FORMATION_CARDS.filter(c => rules.includes(c.rule))]));
    const wearChanceOf = diff => diffOf(diff)?.wearChance ?? 1;
    /**
     * 몬스터 장비의 희귀도 가중치 — **그 등급 × 그 단의 한 행** `[gear_rarity.csv]` [2026-10-24 · 사용자 확정 · R350 · item_design §1 희귀도 —
     *   ~~등급의 `gear_rarity_w_*` · 단의 `rarity_max`~~(R342)]. 에픽은 나이트메어부터 · 레전더리는 헬에서만도 그 행의 0 이다.
     *   안 준 단 · 표에 없는 단은 첫 단(`diffOf`) · 표가 없는 조립은 `null`(= `rollGear` 의 드롭 가중치) · rng 0
     */
    const RARITY = data.gearRarity ?? null;
    const gearWeightsOf = (g, diff) => (RARITY ? RARITY[g.grade]?.[diffOf(diff)?.id] ?? null : null);
    /** 몬스터 장비 아이템 레벨 고정 — 그 단이 **그 몬스터의 레벨로** 고정하나 `[difficulty_tier.csv:gear_ilvl_fixed]` (헬 · 사용자 「ㅇㅇ장비 50고정」 2026-10-28 · R366) · 표가 없는 조립은 굴림 */
    /* @include hell */
    const gearFixedOf = diff => diffOf(diff)?.gearIlvlFixed === 1;
    /* @end */
    // Effects used by combat encounters in the published areas.
    const DEBUFF_EFFECTS = ['taken_pct', 'poison', 'heal_cut', 'freeze', 'feast'];
    /** 마스터리 조건부 줄 중 **틱마다** 다시 쓰는 능력치 — 상대를 보는 조건이면 마지막으로 친 적과 견준다(hero.js `COND_STATS` · 2026-11-12 · R468) */
    const TICK_STATS = new Set(['cooldown_reduction', 'hp_regen']);
    function validateEffects(rows, keyOf, source) {
        const debuffSeen = new Set();
        const pos = v => typeof v === 'number' && v > 0;
        for (const x of rows) {
            const at = keyOf(x);
            if (debuffSeen.has(at)) throw new Error(`battle: 효과 ${at} 이 두 줄 — 위치마다 한 줄이다 (${source})`);
            debuffSeen.add(at);
            if (!DEBUFF_EFFECTS.includes(x.effect)) throw new Error(`battle: 효과 ${at} 의 effect '${x.effect}' — ${DEBUFF_EFFECTS.join(' · ')} 중 하나 (${source})`);
            // 결빙은 행동 속도(`period_pct`)라 음수 · 나머지는 양수
            if (x.effect === 'freeze' ? !(typeof x.value === 'number' && x.value < 0) : !pos(x.value))
                throw new Error(`battle: 효과 ${at} 의 value '${x.value}' — ${x.effect === 'freeze' ? '음수' : '양수'}여야 한다 (${source})`);
            if ((x.effect === 'poison' || x.effect === 'freeze') && !(pos(x.intervalSec) && pos(x.durationSec)))
                throw new Error(`battle: 효과 ${at} — ${x.effect} 는 interval_sec · duration_sec 가 양수여야 한다 (${source})`);
            if (x.effect === 'feast' && !pos(x.cap)) throw new Error(`battle: 효과 ${at} — feast 는 cap 이 양수여야 한다 (${source})`);
        }
    }
    function ruinsTrapOf(stageId) {
        const stage = data.stages[stageId];
        return stage && DIFFS.length ? data.ruinsTraps?.find(x => x.chapter === stage.chapter) ?? null : null;
    }
    /* @include hell */
    const debuffOf = chapterDebuffLookup(data, diffOf, ruinsTrapOf, validateEffects);
    /* @end */
    /**
     * 몬스터 스킬 칸 — **난이도가 연다 · 보스는 한 칸 더** [2026-10-18 · R269 · monster_design §5-1 — ~~등급이 연다(일반 1 · 정예 2 · 보스 3)~~ 09-11].
     *   칸 수 = 그 단 `[difficulty_tier.csv:skill_slots]` + 등급 `[spawn_grade.csv:skill_slots_add]`. **칸은 출처 자리**다 —
     *   1칸 = 고유 · 2칸(단 ≥ 2) = `monster.csv:nightmare_skill`(2티어 · 몬스터마다 고정 · monster_design §5-2-1) · 보스의 한 칸 더 = 스폰 굴림(`thirdSkill`).
     *   ⚠ 헬 셋째 칸은 내용이 정해지지 않아 출처가 없다(빈다) · 보스의 한 칸 더는 보스마다 정한 고유 스킬이 서기 전까지 직업 풀 굴림(R133)이다.
     *   2칸은 영웅의 **배운 칸 자리**(`bookSkill` · source `book`)로 넘긴다 — 칸 순서 · 특정 스킬 +n 이 영웅과 같은 길을 탄다. 스폰 · 출정 창 · 획득처가 이 하나를 본다 · rng 0
     */
    const slotsOf = diff => diffOf(diff)?.skillSlots ?? 1;
    /**
     * 몬스터 스킬 레벨 — **난이도 단이 정한다** `[difficulty_tier.csv:monster_skill_level]` [2026-11-17 · 사용자 「나이트메어4 헬7로」 · R527 · skill_design §2-3 · monster_design §5-1].
     *   그 단의 모든 등급 · 모든 칸(고유 · 2칸 · 보스의 한 칸 더)이 같은 레벨이고 칸의 `up` 에 레벨 − 1 을 더한다 — 낀 장비의 특정 스킬 +n(`skill.activesFor` 가 이미 더했다 · R225)은 그 위다(영웅과 같다).
     *   레벨 줄이 없는 스킬(몬스터 전용)은 숫자가 안 바뀐다(`skill.resolve`) · 0 이면 키를 안 단다 · 표가 없는 조립은 1 · rng 0
     */
    const skillUpOf = diff => (diffOf(diff)?.monsterSkillLevel ?? 1) - 1;
    const withSkillUp = (a, n) => (n > 0 ? { ...a, up: (a.up ?? 0) + n } : a);
    /** 정예 특성 칸 수 — **난이도가 연다** `[difficulty_tier.csv:elite_trait_slots]` (노말 죄종 · 나이트메어 + 능력치 · 헬 + 방어 · 2026-10-24 · R344 · monster_design §6) · 표가 없는 조립은 1 */
    const eliteSlotsOf = diff => diffOf(diff)?.eliteTraitSlots ?? 1;
    /**
     * 몬스터 데미지 · HP 배수 — **난이도 단이 든다** [2026-10-21 · R301 · base_expedition_design §1-4] `[difficulty_tier.csv:monster_dmg_mult · monster_hp_mult]`.
     *   전역 배율(`monster_atk_scale` · `monster_hp_scale`) 위에 곱한다 · 표가 없는 조립은 1 · rng 0
     */
    const dmgMultOf = diff => diffOf(diff)?.monsterDmgMult ?? 1;
    const hpMultOf = diff => diffOf(diff)?.monsterHpMult ?? 1;
    /**
     * 영웅 원소 저항 페널티 — **난이도 단이 든다** `[difficulty_tier.csv:hero_res_penalty]` [2026-11-17 · 사용자 「-30에 -70을 넣어봐」 · R535 · base_expedition_design §1-4].
     *   파티 영웅 유닛의 원소 저항 넷(`res` · `resBase`)에서 뺀다 — 상한은 타격 때 `formula.appliedResist` 가 거니 **상한보다 먼저** 빠진다(battle_design §9-5 「저항 감소(음수)」 항).
     *   입력 `combat` 은 안 고친다 — 페널티를 뺀 사본을 만든다(`refit` 의 같은지 판정은 원값) · 소환물은 안 받는다(`makeSummon` 은 이 길을 안 지난다) · 표가 없는 조립 · 0 이면 원값 그대로 · rng 0
     */
    const resPenaltyOf = diff => diffOf(diff)?.heroResPenalty ?? 0;
    const penalized = (combat, pen) => (pen ? { ...combat, ...Object.fromEntries(ELEMENTS.map(el => [`res_${el}`, (combat[`res_${el}`] ?? 0) - pen])) } : combat);
    const slotPlan = (m, g, diff) => ({
        innate: m.innate_skill,
        second: /* @include enchant */ slotsOf(diff) >= 2 && m.nightmare_skill && m.nightmare_skill !== '-' ? m.nightmare_skill : /* @end */ null,
        rolled: g.skill_slots_add >= 1,
    });
    /** 몬스터 장비 아이템 레벨의 반폭 — 가운데 × `[balance.csv:drop_ilvl_spread_pct]` 반올림 · 하한 `[balance.csv:drop_ilvl_spread_min]`
     *  [2026-10-06 · item_design §1 3단계 · 반올림 자릿수는 INTERFACE §5-3] */
    const ilvlSpreadOf = center => Math.max(B.drop_ilvl_spread_min, Math.round(center * B.drop_ilvl_spread_pct));
    /** 몬스터 레벨 = 스테이지 레벨 + `monster.csv:level_add` · 만렙 `[balance.csv:hero_level_cap]` 에서 자른다 [2026-10-24 · INTERFACE §2-6 `lvl`] —
     *  입은 장비 아이템 레벨의 위 끝도 이 값이다(`wearGear`) */
    const monsterLevelOf = (m, level) => Math.min(B.hero_level_cap, level + m.level_add);
    /**
     * 한 마리의 차림 — 스폰 2단과 실험실(`rollMonsterDrop`)이 **같은 이 함수**를 부른다.
     * 아이템 레벨 = 가운데(스테이지 레벨 + 등급 가산) ± 반폭 — **부위마다** `rollGear` 가 굴린다 [개정 2026-10-06 · 사용자 확정 · item_design §1 3단계 — ~~굴리지 않는다~~(09-11)].
     *   반폭 = 가운데 × 비율 반올림 · 하한 — 모든 등급이 같은 비율이라 평균은 종전과 같다. 몬스터가 입는 장비라 그 세기도 같이 흔들린다(사용자가 알고 택했다)
     *   **위 끝 = 그 몬스터의 레벨**(`monsterLevelOf`) — 넘친 값은 자른다 [2026-10-24 사용자 「몬스터가 장착중인 아이템은 본인의 레벨을 넘을 수 없다」 · 굴림 수 불변]
     * 무기군 · 선택 부위의 착용 여부 · 부위별 장비는 각각 독립 수열이다. 희귀도에 따라 한 부위의 굴림 수가 달라도 다른 부위를 안 민다.
     * 선택 부위의 확률이 0 · 1 이어도 같은 부위 씨앗에서 한 번 비교한다. 매직찬스는 각 부위의 희귀도 문턱만 옮긴다.
     * 무기군 `-` 는 그 직업 본편 무기군(`item.groupsFor` 순서) 중 하나를 전용 수열의 한 굴림으로 고른다.
     * @param seed 이 몬스터 차림의 uint32 씨앗
     * @param level 스테이지 레벨 — `level_add` 는 안 탄다(INTERFACE §2-6 `lvl`)
     * @param difficulty 착용 확률과 장비 희귀도를 정하는 원정 난이도.
     */
    const wearGear = (seed, m, g, level, magicFind, difficulty) => {
        let weaponGroup = m.weapon_group;
        if (weaponGroup === '-') {
            const gs = data.itemSystem.groupsFor(m.cls);
            weaponGroup = gs[Math.floor(makeRng(deriveSeed(seed ^ ENCOUNTER_STREAMS.weapon, 0))() * gs.length)].id;
        }
        const { fixed, optional } = wearOf(g);
        const partNo = part => {
            const no = MONSTER_GEAR_PARTS.indexOf(part);
            if (no < 0) throw new Error(`battle: 차림 난수 부위 '${part}' 의 번호가 없다`);
            return no;
        };
        const chance = wearChanceOf(difficulty);
        const worn = optional.filter(part => makeRng(deriveSeed(seed ^ ENCOUNTER_STREAMS.wear, partNo(part)))() < chance);
        const center = level + g.gear_ilvl_add;
        return [...fixed, ...worn].flatMap(part => data.itemSystem.rollGear(makeRng(deriveSeed(seed ^ ENCOUNTER_STREAMS.part, partNo(part))), {
            slots: [part],
            ilvl: center,
            ilvlSpread: ilvlSpreadOf(center),
            ilvlMax: monsterLevelOf(m, level),
            /* @include hell */
            ...(gearFixedOf(difficulty) ? { ilvlMin: monsterLevelOf(m, level) } : {}),
            /* @end */
            magicFind,
            // 희귀도 가중치는 **등급 × 단이 쥔다** — 노말 일반몹 = 일반 + 가끔 매직(레어 0) · 나이트메어 · 헬 일반몹은 레어까지 (2026-10-24 사용자 확정 · R350)
            rarityWeights: gearWeightsOf(g, difficulty),
            useDropSinWeights: true,
            weaponGroup,
        }));
    };

    /**
     * 그 몬스터가 그 등급 · 그 스테이지 레벨로 설 때 입는 장비의 조건 [신설 2026-10-10 · 실험실 · INTERFACE §2-6] —
     * `wearGear` 가 `rollGear` 에 넘기는 값 그대로다(아이템 레벨 아래 끝은 `rollGear` 와 같이 1 · 위 끝은 그 몬스터의 레벨 — 2026-10-24). 없는 몬스터 · 등급이면 null · rng 0.
     * 부위는 등급이 정한다 — `slots` = 입을 수 있는 부위(고정 → 선택) · 선택 부위는 `wearChance`(그 단 · 안 주면 첫 단)로 입는다 [2026-10-12 · R245]
     * 무기군 — `weaponGroups` = 들 수 있는 무기군(박힌 몬스터는 하나 · `-` 는 그 직업 본편 무기군 전부 · 2026-10-23 · R324) · `weaponGroup` = 박힌 것 또는 null
     * 희귀도 — `rarityWeights` = 그 등급 × 그 단의 한 행(표가 없는 조립은 null = 드롭 가중치) · `rarityMax` = 그 행에서 0 이 아닌 가장 높은 희귀도
     *   (표시용 — 실험실이 거기까지 보인다 · 행이 없으면 `rare` · 2026-10-24 · R350)
     */
    function monsterGearSpec(monsterId, grade, level, difficulty = null) {
        const m = data.monsters[monsterId], g = data.grades[grade];
        if (!m || !g) return null;
        const center = level + g.gear_ilvl_add, s = ilvlSpreadOf(center), top = monsterLevelOf(m, level);
        const { fixed, optional } = wearOf(g);
        const rolled = m.weapon_group === '-';
        const weights = gearWeightsOf(g, difficulty);
        const RARS = data.itemSystem.rarities;
        return {
            slots: [...fixed, ...optional], fixed, optional, wearChance: wearChanceOf(difficulty),
            weaponGroup: rolled ? null : m.weapon_group,
            weaponGroups: rolled ? data.itemSystem.groupsFor(m.cls).map(x => x.id) : [m.weapon_group],
            // 단이 고정하면(헬) 아래 끝도 그 몬스터의 레벨이다 (2026-10-28 · R366)
            ilvlMin: /* @include hell */ gearFixedOf(difficulty) ? top : /* @end */ Math.min(top, Math.max(1, center - s)), ilvlMax: Math.min(top, center + s), rarityWeights: weights,
            rarityMax: weights ? [...RARS].reverse().find(r => weights[r] > 0) ?? RARS[0] : 'rare',
        };
    }

    /**
     * 그 몬스터 한 마리의 차림 + 처치 드롭 하나 [신설 2026-10-10 · 실험실 아이템 생성기 · INTERFACE §2-6 · §5-2] —
     * 차림은 스폰과 같은 `wearGear` · 드롭은 `onKill` 의 장비 자리와 같은 식(입은 부위 중 하나 1회). **드롭이 났다고 치고 장비만 낸다** —
     * 판정 · 종류(책)는 안 굴린다. 게임 경로는 안 부른다 — 제 rng 에서 씨앗 하나만 뽑고 차림과 부위 선택을 갈라 굴린다. 없는 몬스터 · 등급이면 null.
     * `difficulty` = 선택 부위 착용 확률을 고르는 단 — 안 주면 첫 단(스폰과 같은 뜻 · 2026-10-12 · R245)
     */
    function rollMonsterDrop(rng, monsterId, grade, level, magicFind = 0, difficulty = null) {
        const m = data.monsters[monsterId], g = data.grades[grade];
        if (!m || !g) return null;
        const seed = Math.floor(rng() * 4294967296);
        const worn = wearGear(seed, m, g, level, magicFind, difficulty);
        const pick = makeRng(deriveSeed(seed ^ ENCOUNTER_STREAMS.drop, 0))();
        return { worn, drop: worn.length ? worn[Math.floor(pick * worn.length)] : null };
    }

    /*
     * 몬스터 모양 검증 — **로드에서 멈춘다** (`roundSets` 검사와 같은 이유 · 2026-09-11 R79). 오타가 조용히 새면
     *   빈 스킬 풀 · 없는 무기군 · 알 수 없는 부위가 되어 전투 도중에 터지거나 조용히 칸이 빈다.
     */
    {
        const PARTS = new Set(data.slots ?? []);
        for (const m of Object.values(data.monsters)) {
            const at = m.monster_idx;
            if (!(m.cls in CLASS_SKILLS)) throw new Error(`battle: 몬스터 ${at} 의 직업 '${m.cls}' 를 모른다`);
            // 무기군 `-` = 그 직업 본편 무기군 중에서 판마다 굴린다(`wearGear` · 2026-10-23 · R324) — 굴릴 무기군이 하나는 있어야 한다
            if (m.weapon_group === '-' ? !data.itemSystem.groupsFor(m.cls).length : !data.itemSystem.groupOf({ slot: 'weapon', group: m.weapon_group }))
                throw new Error(`battle: 몬스터 ${at} 의 무기군 '${m.weapon_group}' 를 모른다${m.weapon_group === '-' ? ` — 직업 ${m.cls} 의 본편 무기군이 없다` : ''}`);
            if (m.innate_skill !== '-' && SK && !SK.defs[m.innate_skill]) throw new Error(`battle: 몬스터 ${at} 의 고유 스킬 '${m.innate_skill}' 를 모른다`);
            // 2칸 = 그 직업의 2티어 (monster_design §5-1 「나이트메어 2칸 = 2티어」 · §5-2-1 · R269) — 칸이 비면 `-`
            /* @include enchant */
            const nm = m.nightmare_skill || '-', nd = SK?.defs[nm];
            if (nm !== '-' && SK && !(nd && nd.ownerKind === 'job' && nd.ownerId === m.cls && nd.tier === 2))
                throw new Error(`battle: 몬스터 ${at} 의 nightmare_skill '${nm}' — ${m.cls} 의 2티어 직업 스킬이어야 한다 (monster.csv)`);
            /* @end */
        }
        for (const g of Object.values(data.grades)) {
            // 보스의 한 칸 더 — 칸 수는 난이도가 연다(R269 · ~~등급마다 skill_slots ≥ 1~~)
            if (!(Number.isInteger(g.skill_slots_add) && g.skill_slots_add >= 0)) throw new Error(`battle: 등급 ${g.grade} 의 skill_slots_add '${g.skill_slots_add}' — 0 이상 정수여야 한다 (spawn_grade.csv)`);
            // 입는 부위 — 등급이 정한다 (2026-10-12 · R245). 무기가 밑수라 고정 부위에 무기가 없으면 세기가 성립하지 않는다
            const { fixed, optional } = wearOf(g), all = [...fixed, ...optional];
            if (!fixed.includes('weapon')) throw new Error(`battle: 등급 ${g.grade} 의 wear_fixed 에 weapon 이 없다 — 무기가 밑수다 (spawn_grade.csv)`);
            if (new Set(all).size !== all.length) throw new Error(`battle: 등급 ${g.grade} 의 입는 부위에 같은 부위가 두 번 (spawn_grade.csv:wear_fixed · wear_optional)`);
            if (PARTS.size) for (const s of all) if (!PARTS.has(s)) throw new Error(`battle: 등급 ${g.grade} 의 입는 부위 '${s}' 를 모른다 (spawn_grade.csv)`);
        }
        for (const d of DIFFS) {
            if (!(typeof d.wearChance === 'number' && d.wearChance >= 0 && d.wearChance <= 1))
                throw new Error(`battle: 난이도 ${d.id} 의 wear_chance '${d.wearChance}' — 0 ~ 1 이어야 한다 (difficulty_tier.csv)`);
            if (!(Number.isInteger(d.skillSlots) && d.skillSlots >= 1))
                throw new Error(`battle: 난이도 ${d.id} 의 skill_slots '${d.skillSlots}' — 1 이상 정수여야 한다 (difficulty_tier.csv · R269)`);
            // 몬스터 스킬 레벨 (R527) — 영웅 책 업그레이드의 끝(`skillbook_upgrade_max` + 1)을 안 넘는다: 몬스터가 결투장의 영웅이 못 닿는 크기를 내지 않는다
            if (d.monsterSkillLevel !== undefined && !(Number.isInteger(d.monsterSkillLevel) && d.monsterSkillLevel >= 1 && d.monsterSkillLevel <= B.skillbook_upgrade_max + 1))
                throw new Error(`battle: 난이도 ${d.id} 의 monster_skill_level '${d.monsterSkillLevel}' — 1 ~ ${B.skillbook_upgrade_max + 1} 정수여야 한다 (difficulty_tier.csv · balance.csv:skillbook_upgrade_max · R527)`);
            for (const [k, col] of [['monsterDmgMult', 'monster_dmg_mult'], ['monsterHpMult', 'monster_hp_mult']])
                if (d[k] !== undefined && !(typeof d[k] === 'number' && d[k] > 0))
                    throw new Error(`battle: 난이도 ${d.id} 의 ${col} '${d[k]}' — 양수여야 한다 (difficulty_tier.csv · R301)`);
            /* @include hell */
            if (d.gearIlvlFixed !== undefined && d.gearIlvlFixed !== 0 && d.gearIlvlFixed !== 1)
                throw new Error(`battle: 난이도 ${d.id} 의 gear_ilvl_fixed '${d.gearIlvlFixed}' — 0 · 1 이어야 한다 (difficulty_tier.csv · R366)`);
            /* @end */
            if (d.heroResPenalty !== undefined && !(typeof d.heroResPenalty === 'number' && d.heroResPenalty >= 0 && d.heroResPenalty <= 1))
                throw new Error(`battle: 난이도 ${d.id} 의 hero_res_penalty '${d.heroResPenalty}' — 0 ~ 1 이어야 한다 (difficulty_tier.csv · R535)`);
        }
        // 장 디버프 — 아는 단 · 효과 다섯 · 단 · 장마다 한 줄 · 효과마다 쓰는 칸 (2026-10-28 · R366). 어긋난 줄이 조용히 새면 그 장에 디버프가 안 걸린다
        validateEffects(data.ruinsTraps ?? [], x => x.chapter, 'explore_ruins_trap.csv');
        // 희귀도 표 — 주면 등급 × 단 칸이 다 있어야 한다 · 칸은 희귀도 다섯 · 음수 없음 · 합 > 0 (2026-10-24 · R350).
        //   빈 칸이 조용히 새면 그 등급 · 단의 몬스터가 드롭 가중치로 굴러 표가 안 먹는다
        if (RARITY) {
            const RARS = data.itemSystem?.rarities ?? [];
            for (const g of Object.values(data.grades)) for (const d of DIFFS) {
                const w = RARITY[g.grade]?.[d.id];
                if (!w) throw new Error(`battle: 희귀도 표에 ${g.grade} × ${d.id} 행이 없다 (gear_rarity.csv · R350)`);
                const ks = Object.keys(w);
                if (RARS.length && (ks.length !== RARS.length || ks.some(k => !RARS.includes(k))))
                    throw new Error(`battle: 희귀도 표 ${g.grade} × ${d.id} 의 칸 ${ks.join(' · ')} — ${RARS.join(' · ')} 이어야 한다 (gear_rarity.csv)`);
                if (ks.some(k => !(typeof w[k] === 'number' && w[k] >= 0)) || !(ks.reduce((a, k) => a + w[k], 0) > 0))
                    throw new Error(`battle: 희귀도 표 ${g.grade} × ${d.id} 의 가중치 ${JSON.stringify(w)} — 0 이상 숫자 · 합 > 0 (gear_rarity.csv)`);
            }
        }
    }

    const stageMonsters = stage => Object.values(data.monsters)
        .filter(m => m.chapter === stage.chapter && m.stage_num === stage.stage_num);

    const stagePool = stage => stageMonsters(stage)
        .filter(m => m.spawn_grade === 'normal')
        .map(m => m.monster_idx);
    /** 그 장 칸들의 일반몹 풀을 합친 것 — 스테이지 순 · 겹친 id 는 한 번 · 한 라운드 단판(`rules.round`)이 일반몹 풀이 없는 칸(챕터보스 칸)에서 뽑는 풀 (2026-11-19 · R554 · endless_tower_design §0) · rng 0 */
    const chapterPool = stage => [...new Set(Object.values(data.stages).filter(s => s.chapter === stage.chapter).flatMap(stagePool))];

    /**
     * 스테이지 원소 — 그 스테이지 몬스터의 **고유 스킬이 든 원소** 중 첫 값 (없으면 'physical').
     *   [개정 2026-10-02 · R198 — ~~몬스터의 `attack_type` 중 physical 이 아닌 첫 값~~] 원소 피해는 스킬만 내므로(battle_design §2-1)
     *   원소의 출처도 스킬이다 — 고유 스킬의 하는 일 줄 중 원소 태그(`skill_effect.csv:element`)를 든 첫 줄. 보스 셋째 칸은 스폰 굴림이라 안 본다 ·
     *   2칸(`nightmare_skill`)도 안 본다 — 원소를 든 2티어는 화염 장소에만 두어 단마다 장소 원소가 안 바뀐다(monster_design §5-2-1 · R269).
     * 편성 화면이 "이 스테이지는 어느 저항을 요구하나"를 표시하려면 필요한데(§9-8),
     * 렌더러가 몬스터 테이블을 훑어 계산하면 규칙이 화면 층에 새므로 여기 둔다. rng 0
     */
    //   고정 피해(`fixed` · 사제 직격 — R221)는 원소가 아니라 저항을 요구하지 않으므로 건너뛴다
    //   오오라 피해 창(`pulse` — 인페르노 · 2026-11-13 R462)은 원소가 줄이 아니라 거는 걸린 효과에 있다 — 그 창이 내는 피해의 원소도 스킬의 원소다
    const lineElement = e => e.element ?? (e.effect === 'apply' && SK?.statuses?.[e.status]?.stat === 'pulse' ? SK.statuses[e.status].element ?? null : null);
    const skillElement = id => (SK?.defs[id]?.effects ?? []).map(lineElement).find(el => el && el !== FIXED_DMG) ?? null;
    const stageElement = stage =>
        stageMonsters(stage).map(m => skillElement(m.innate_skill)).find(Boolean) ?? 'physical';

    /**
     * 스킬의 획득처 — 그 스킬을 **칸에 들고 나오는** 몬스터 [2026-10-17 · SCREEN_DESIGN §9-1 · ADR-0650 · monster_design §8-1].
     *   그 처치가 그 스킬의 책을 준다(2026-11-15 · R504 — ~~스킬 도안~~ · ~~스킬 도감 경험치~~ R293). 칸 규칙은 `makeEnemy` · `spawnRound` 와 같은 출처를 본다(`slotPlan`) —
     *   `fixed` = 정해진 칸이 그 스킬(고유 · 나이트메어 2칸 `nightmare_skill` — R269) · `roll` = 그렇지 않지만 보스의 한 칸 더(등급 `skill_slots_add` ≥ 1)의 직업 풀에 든다.
     *   `difficulty` = 그 칸이 처음 열리는 단 — 고유 · 보스 칸은 첫 단 · 2칸은 `skillSlots` ≥ 2 인 첫 단(단 표가 없으면 2칸 줄은 안 나온다 · R269).
     *   장소마다 일반몹 풀(`stagePool` — 정예도 여기서 승급한다) + 그 장소의 보스 · **열리는 장(`chapter_open_max`)까지만** ·
     *   칸 I · II · III 은 몬스터가 같아 장소 하나에 한 번. 렌더러가 몬스터 표를 훑어 칸 규칙을 다시 짜지 않게 여기 둔다(`stageElement` 와 같은 이유) · rng 0
     */
    function skillCarriers(skillId) {
        const fixed = [], roll = [], seen = new Set();
        const openMax = B.chapter_open_max ?? Infinity;
        const firstDiff = DIFFS[0]?.id ?? null, secondDiff = DIFFS.find(d => d.skillSlots >= 2)?.id ?? null;
        const places = Object.values(data.stages).filter(s => s.chapter <= openMax)
            .sort((a, b) => a.chapter - b.chapter || a.stage_num - b.stage_num);
        for (const st of places) {
            const place = `${st.chapter}-${st.stage_num}`;
            if (seen.has(place)) continue;
            seen.add(place);
            const seats = [...stagePool(st).map(id => [id, 'normal']), ...(st.boss_monster_idx ? [[st.boss_monster_idx, st.boss_grade]] : [])];
            for (const [id, grade] of seats) {
                const m = data.monsters[id];
                if (!m) continue;
                const at = difficulty => ({ monsterId: id, chapter: st.chapter, stageNum: st.stage_num, boss: grade !== 'normal', difficulty });
                if (m.innate_skill === skillId) fixed.push(at(firstDiff));
                /* @include enchant */
                else if (secondDiff && m.nightmare_skill === skillId) fixed.push(at(secondDiff));
                /* @end */
                else if (data.grades[grade]?.skill_slots_add >= 1 && (CLASS_SKILLS[m.cls] ?? []).includes(skillId)) roll.push(at(firstDiff));
            }
        }
        return { fixed, roll };
    }

    /**
     * 그 몬스터가 그 등급 · 그 단으로 설 때의 스킬 칸 [신설 2026-10-18 · R269 · INTERFACE §2-6] — `fixed` = 정해진 칸의 인스턴스(칸 순서 · 고유 → 2칸) ·
     *   `rolled` = 보스의 한 칸 더(스폰 때 굴린다 — 출정 창의 「?」 칸). `makeEnemy` 와 같은 `slotPlan` 이다 — 출정 창이 칸 규칙을 다시 짜지 않게 여기 둔다.
     *   없는 몬스터 · 등급이면 null · 단을 안 주면 첫 단 · rng 0
     */
    function monsterSkillSlots(monsterId, grade, difficulty = null) {
        const m = data.monsters[monsterId], g = data.grades[grade];
        if (!m || !g) return null;
        const p = slotPlan(m, g, difficulty), up = skillUpOf(difficulty);
        // 칸의 레벨 = 그 단의 몬스터 스킬 레벨(R527) — 장비 몫은 스폰 때 굴려져 여기에 없다
        return { fixed: SK ? SK.activesFor({ innate: p.innate, bookSkill: p.second }).map(a => withSkillUp(a, up)) : [], rolled: p.rolled };
    }

    /**
     * 스테이지의 라운드 줄 — `stage.csv:round_set` 이 `stage_round.csv` 의 세트 하나를 고른다 (base_expedition_design §1-2 · 2026-09-11).
     * **라운드 수 = 그 세트의 행 수**다 — 전역 라운드 수 키(~~`rounds_per_stage`~~)는 없다. 챕터보스 스테이지는 보스 한 줄뿐이다.
     * 화면(라운드 트랙 · 예상 소요 · 리포트 총수)도 이것을 부른다 — 렌더러가 세트를 고르면 규칙이 화면 층에 샌다 (`stageElement` 와 같은 이유)
     */
    const stageRounds = stage => data.roundSets[stage.round_set];
    // 세트가 없는 스테이지는 **로드에서 멈춘다** — 전투 도중에 라운드가 비면 원인이 안 읽힌다
    for (const st of Object.values(data.stages)) {
        if (!stageRounds(st)?.length) throw new Error(`battle: 스테이지 ${st.stage_id} 의 round_set '${st.round_set}' 가 stage_round.csv 에 없다`);
    }

    /**
     * 스테이지 편성 예외 [2026-09-18 · INTERFACE §2-13 · monster_design §4] — `spawn_rule.js` 의 규칙을 **배열 순서대로** 겹쳐
     *   n 라운드에서 뽑을 목록과 호위 수 범위를 낸다. rng 0 — 굴림은 `spawnRound` 가 한다.
     *   표에 없는 스테이지는 `roundPool` · `elitePool` 이 `pool` **그 배열**이고 소환사가 없다 — 수열이 예외 도입 전과 같다
     */
    const rulesOf = stage => STAGE_SPAWN_RULES[spawnRuleKey(stage)] ?? [];   // 키 = 장소 — 칸 I · II · III 이 같은 규칙 (2026-09-29)
    function roundDraw(stage, pool, n, bd) {
        const rules = rulesOf(stage);
        const roundPool = rules.reduce((ids, r) => (r.pool ? r.pool(ids, n) : ids), pool);
        const summoners = new Set(rules.flatMap(r => r.summoners ?? []));
        return {
            roundPool,
            elitePool: rules.reduce((ids, r) => (r.elitePool ? r.elitePool(ids) : ids), roundPool),
            plain: roundPool.filter(id => !summoners.has(id)),          // 소환사가 선 뒤의 뽑기 · 채움
            summoners,
            standing: new Set(rules.flatMap(r => r.standing ?? [])),    // 무리가 대기하지 않는 소환사 (2026-10-21)
            escorts: rules.reduce((lh, r) => (r.escorts ? r.escorts(...lh) : lh), [bd.escort_min, bd.escort_max]),
            guards: rules.reduce((gs, r) => r.guards ?? gs, null),        // 정예 호위 명단 — 있으면 호위 수 · 풀 굴림을 대신한다 (2026-10-23 · R329)
        };
    }
    // 예외 표도 **로드에서 멈춘다** — 번호가 틀리면 규칙이 조용히 헛돌고(풀에 없는 몬스터를 빼거나 좁혀도 아무 일도 없다),
    //   뽑을 목록이 비면 전투 도중에 없는 몬스터를 뽑는다
    for (const [sid, rules] of Object.entries(STAGE_SPAWN_RULES)) {
        const st = Object.values(data.stages).find(s => spawnRuleKey(s) === sid);   // 장소의 첫 칸 — 풀은 칸 전부가 같다
        if (!st) throw new Error(`battle: 편성 예외의 장소 ${sid} 가 stage.csv 에 없다 (spawn_rule.js)`);
        const pool = stagePool(st);
        for (const id of rules.flatMap(r => r.refs ?? [])) {
            if (!pool.includes(id)) throw new Error(`battle: 스테이지 ${sid} 편성 예외의 몬스터 ${id} 가 그 스테이지의 일반몹이 아니다 (spawn_rule.js)`);
        }
        // 소환사는 고유 스킬이 불러내기(`call` 줄)를 가져야 한다 [2026-09-18 · 줄 2026-09-22] — 아니면 채운 몫이 대기로 빠진 채 영영 안 선다
        for (const id of rules.flatMap(r => r.summoners ?? [])) {
            if (SK && !SK.defs[data.monsters[id].innate_skill]?.effects.some(e => e.effect === 'call'))
                throw new Error(`battle: 스테이지 ${sid} 의 소환사 ${id} 는 고유 스킬이 불러내기(call)가 아니다 — 대기 무리가 안 선다 (spawn_rule.js)`);
        }
        // 정예 호위 명단 [2026-10-23 · R329] — 그 장의 일반몹이어야 하고(장소 풀 밖이어도 된다) · 보스 라운드가 있는 장소에만 · 보스와 합쳐 라운드 상한 안
        const guards = rules.flatMap(r => r.guards ?? []);
        for (const id of guards) {
            const gm = data.monsters[id];
            if (!gm || gm.spawn_grade !== 'normal' || gm.chapter !== st.chapter) throw new Error(`battle: 스테이지 ${sid} 의 호위 ${id} 가 그 장의 일반몹이 아니다 (spawn_rule.js)`);
        }
        if (guards.length && !stageRounds(st).some(r => r.round_type === 'boss')) throw new Error(`battle: 스테이지 ${sid} 에 호위 명단이 있는데 보스 라운드가 없다 (spawn_rule.js)`);
        if (guards.length + 1 > B.wave_monster_max) throw new Error(`battle: 스테이지 ${sid} 의 호위 ${guards.length} — 보스와 합쳐 라운드 상한 ${B.wave_monster_max} 을 넘는다 (spawn_rule.js)`);
        for (const { round_num: n, round_type: type } of stageRounds(st)) {
            const bd = data.budgets[type === 'boss' ? st.boss_grade : type];
            const d = roundDraw(st, pool, n, bd);
            const at = `battle: 스테이지 ${sid} 라운드 ${n} 의`;
            const draws = type === 'boss' ? d.escorts[1] > 0 : bd.elite_count + bd.normal_max > 0;
            if (draws && !d.roundPool.length) throw new Error(`${at} 라운드 풀이 비었다 (spawn_rule.js)`);
            if (type !== 'boss' && bd.elite_count > 0 && !d.elitePool.length) throw new Error(`${at} 정예 후보가 비었다 (spawn_rule.js)`);
            if (type !== 'boss' && bd.elite_count > 1 && d.elitePool.every(id => d.summoners.has(id))) throw new Error(`${at} 정예 후보가 소환사뿐인데 정예가 둘 이상이다 (spawn_rule.js)`);
            if (draws && [...d.roundPool, ...d.elitePool].some(id => d.summoners.has(id)) && !d.plain.length) throw new Error(`${at} 소환사를 뺀 풀이 비었다 — 채울 몬스터가 없다 (spawn_rule.js)`);
        }
    }
    // 첫 원정 편성 표도 로드에서 멈춘다 [2026-12-01 · R623 · INTERFACE §2-13] — 그 장소의 일반몹 · 라운드 상한 안 · 쓰러질 몬스터는 목록 안 · 그 라운드가 보스가 아니다
    for (const [sid, o] of Object.entries(OPENING_SPAWN)) {
        const st = Object.values(data.stages).find(s => spawnRuleKey(s) === sid);
        if (!st) throw new Error(`battle: 첫 원정 편성의 장소 ${sid} 가 stage.csv 에 없다 (spawn_rule.js OPENING_SPAWN)`);
        const pool = stagePool(st);
        for (const id of o.ids) if (!pool.includes(id)) throw new Error(`battle: 첫 원정 편성 ${sid} 의 몬스터 ${id} 가 그 장소의 일반몹이 아니다 (spawn_rule.js OPENING_SPAWN)`);
        if (!o.ids.length || o.ids.length > B.wave_monster_max) throw new Error(`battle: 첫 원정 편성 ${sid} 의 수 ${o.ids.length} — 1 ~ 라운드 상한 ${B.wave_monster_max} (spawn_rule.js OPENING_SPAWN)`);
        for (const id of o.fragile) if (!o.ids.includes(id)) throw new Error(`battle: 첫 원정 편성 ${sid} 의 쓰러질 몬스터 ${id} 가 목록에 없다 (spawn_rule.js OPENING_SPAWN)`);
        if (o.opener != null && !o.ids.includes(o.opener)) throw new Error(`battle: 첫 원정 편성 ${sid} 의 첫 행동 주인 ${o.opener} 가 목록에 없다 (spawn_rule.js OPENING_SPAWN)`);
        for (const id of o.steady ?? []) if (!o.ids.includes(id) || o.fragile.includes(id)) throw new Error(`battle: 첫 원정 편성 ${sid} 의 버티는 몬스터 ${id} 가 목록에 없거나 쓰러질 몬스터다 (spawn_rule.js OPENING_SPAWN)`);
        if (stageRounds(st).find(r => r.round_num === o.round)?.round_type === 'boss') throw new Error(`battle: 첫 원정 편성 ${sid} 의 라운드 ${o.round} 는 보스 라운드다 (spawn_rule.js OPENING_SPAWN)`);
    }

    /**
     * 전투 유닛 하나 — **영웅도 몬스터도 여기를 지난다** (§8-1). 필드명은 `formula.strike` 가 읽는 이름 그대로다.
     * `c` 는 `hero.computeCombat` 결과다 — **몬스터도 같은 함수를 지난다**(2026-09-11 R79 · `makeEnemy`) —
     *   유닛 모양을 두 곳에 적으면 반드시 갈리므로 생성자는 하나뿐이어야 한다.
     * 버프 괄호 — 공격력 양끝(`atkMin`·`atkMax` · 범위 R90)은 이미 Σ 상시 %(`atk_pct_sum`)가 곱해진 값이라, 버프를 **같은 괄호에 더하려면**
     *   괄호 앞 밑수(`atkMinBase`·`atkMaxBase`)와 괄호 안 합(`atkPct`)을 분리해 둬야 한다 (§9-2).
     * @param extra 자리·출처가 정하는 것 — `key` · `uid`/`monsterId` · `next` · `actives` · 보상 축
     */
    function makeUnit(side, c, extra = {}) {
        // 공격력은 **범위 양끝**이다 [2026-09-14 · R90 · battle_design §9-1] — `formula.strike` 가 직격마다 그 사이를 굴린다
        const atk = c.atk_physical ?? c.atk_magic ?? NO_DMG;
        const atkPct = c.atk_pct_sum ?? 0;
        const matk = c.atk_magic ?? NO_DMG;
        const bracket = 1 + atkPct;                  // Σ 상시 피해는 비율 (R111)
        const u = {
            side,
            hp: c.hp_max, hpMax: c.hp_max,
            atkMin: atk.min, atkMax: atk.max, atkMinBase: atk.min / bracket, atkMaxBase: atk.max / bracket, atkPct,
            // 데미지 % 괄호 안의 **지금** 합 = 상시 + 창 [2026-09-18 · battle_design §9-1] — `refreshDerived` 가 `atkMin` 과 함께 다시 쓴다.
            //   `strike` 가 타격마다 조건부 % 를 이 괄호에 끼울 때 읽는다
            dmgPct: atkPct,
            // 평타 능력치 계수(든 무기의 피해 종류 — 물리 = 힘 · 마법 = 지능 · battle_design §9-2 · 2026-09-18 · 2026-09-27) — 소환 · 모름 = 1. 몬스터도 같다(2026-09-22)
            mainMult: c.main_attr_mult ?? 1,
            matkMin: matk.min, matkMax: matk.max,    // 회복량의 밑수 — 시전마다 그 사이를 굴린다 (battle_design §9-1 · skill_runtime.castHeal)
            // 회복 밑수도 공격력과 **같은 괄호**를 탄다 — atk_pct 창이 여기도 걸린다 (skill_effects:EFFECTS.atk_pct)
            matkMinBase: matk.min / bracket, matkMaxBase: matk.max / bracket,
            // 세부 옵션의 공격력 줄 — 시트에 선 쪽 하나(물리 무기 = 물리 · 마법 무기 = 마법) · `stat` 이벤트가 그 줄 id 로 싣는다 (R305). 갈아입으면 따라 바뀐다
            liveAtk: c.atk_physical ? 'atk_physical' : c.atk_magic ? 'atk_magic' : null,
            atkType: c.attack_type,                  // 평타의 공격 타입 — 언제나 physical (2026-10-02 · R198 · battle_design §2-1). 원소는 스킬 타격이 얹는다(`strikeOnce`)
            // 평타를 안 친다 — 마법 무기 [2026-10-02 · R198 · battle_design §3]. 차례에 준비된 스킬이 없으면 찬 채로 기다린다(틱 루프) · 반격도 없다.
            //   `basic_attack` 을 모르는 입력(소환 · 손으로 만든 검증 유닛)은 평타를 친다
            noBasic: c.basic_attack === false,
            // 적중을 굴리지 않는다 — **마법 무기를 든 시전자는 항상 맞는다** [2026-10-06 · 사용자 확정 · R219 · battle_design §9-4]. 판정은 무기(위 평타 여부와 같은 출처)이지
            //   타격의 원소가 아니다 — 물리 무기의 원소 추가타는 굴린다 · `formula.strike` 가 읽는다
            sureHit: c.basic_attack === false,
            // 창이 미는 축은 **밑수를 따로 든다** — `refreshDerived` 가 창 합으로 파생값을 다시 쓰고,
            //   창이 하나도 없을 때 원값으로 돌아갈 자리가 필요해서다 (skill_effects:EFFECTS.derive)
            def: c.defense, defBase: c.defense,
            // 깎인 방어의 **비율** — 가이디드 애로우가 양수 밑수를 깎을 때마다 곱해진다. 갈아입기가 `defBase = 새 밑수 × defKeep` 로 읽는다 (R130)
            defKeep: 1,
            hpMaxBase: c.hp_max, hpPerVit: c.hp_per_vit,
            res: { fire: c.res_fire, cold: c.res_cold, lightning: c.res_lightning, poison: c.res_poison },
            resBase: { fire: c.res_fire, cold: c.res_cold, lightning: c.res_lightning, poison: c.res_poison },
            lvl: c.level,                            // 적중률의 레벨 — 몬스터는 스테이지 레벨 (§9-4 · R87)
            hitBonus: c.option_fx?.hitBonus ?? 0,     // 명중률 — 적중률에 (1 + 명중률)로 곱한다(궁수 T1-3 · 2026-09-22 R138 · 곱 2026-10-06 R219 · formula.hitChance). 없으면 0
            // 회피율 — **맞는 쪽** 값(반지 분노 ③ · 2026-11-30 R617) · `formula.strike` 가 대상의 이 값을 `hitChance` 의 회피로 넘긴다(물리 공격만 — `sureHit` 은 안 굴린다). 없으면 0 · 몬스터도 입은 반지로 든다
            evasion: c.option_fx?.evasion ?? 0,
            resMaxBonus: c.res_max_bonus, dr: c.damage_reduction, drBase: c.damage_reduction,
            // 방어구 옵션 [2026-09-18 · item_design §1 「갑옷 옵션」 · 「투구 옵션」] — 원소별 최대 저항 · 절대값 피해 감소 · 체력 회복 +%.
            //   `strike` 가 앞의 둘을 읽고(방어자) · 회복은 재생 · 회복 스킬 · 흡혈 · 물약이 읽는다. 없으면 0 — 종전과 같다 · ~~반격 확률~~ 2026-11-25 R585 걷음
            resMaxEl: c.res_max_el ?? null, drFlat: c.option_fx?.drFlat ?? 0,
            // 받는 회복 — `recvBase` = 장비의 체력 회복 +% · `recv` = 화상이 민 파생값(skill_effects `ATTRS` · 2026-09-28 R178). 창이 없으면 둘이 같다
            recv: c.option_fx?.recv ?? 0, recvBase: c.option_fx?.recv ?? 0,
            // 처치 시 체력 회복(비율 · 장갑 색욕 ① · 2026-10-21 R299 · 투구 색욕 ① 은 2026-11-26 R588 받는 체력 회복으로) — `killHeal` 이 처치마다 최대 HP × 이 값을 회복한다. 없으면 0
            killHeal: c.option_fx?.killHeal ?? 0,
            // 물약 효과 상승(비율 · 옛 반지 분노 ③ · 2026-10-29 R382 — 2026-11-30 R617 부터 이미 가진 반지의 줄만) — `drinkPotions` 가 체력 회복 +% 와 한 괄호에 더한다. 없으면 0 — 종전과 같다
            potionPct: c.option_fx?.potion ?? 0,
            defIgnore: c.def_ignore, resReduction: c.res_reduction,
            // 반지 · 목걸이 옵션 [2026-09-21 · R127] — 원소별 저항 무시(`strike` 가 그 타격 원소만 읽는다) · 버프 지속시간(`castBuff` 가 거는 쪽 값을 읽는다). 없으면 null · 0
            resReductionEl: c.res_reduction_el ?? null, buffDur: c.option_fx?.buffDur ?? 0,
            // 빙결 시간 감소 [2026-09-28 · R177 · battle_design §2-4] — **받는 쪽** 값(비율 · 신발 · 반지 · 목걸이). `rt.applyStatus` 가 `AILMENTS.freeze.cut` 으로 읽는다. 없으면 0
            freezeDur: c.option_fx?.freezeDur ?? 0,
            // 화상 · 중독 · 스턴 시간 감소 [2026-09-28 · R178 · battle_design §2-5] — 받는 쪽 값(비율 · 공통옵션). `AILMENTS[..].cut` 이 이 이름을 읽는다. 없으면 0
            burnDur: c.option_fx?.burnDur ?? 0, poisonDur: c.option_fx?.poisonDur ?? 0, stunDur: c.option_fx?.stunDur ?? 0,
            // 매력의 받는 시간 감소 [2026-10-24 · R346 · battle_design §2-4] — 상태이상 · 상대 편이 건 창에 `rt.applyStatus` 가 곱한다(장비 감소 다음). 없으면 0
            ddr: c.debuff_dur_reduction ?? 0,
            skillMult: 1, bonusPct: c.dmg_bonus_pct, // 피해량(도감) — 따로 곱한다(2026-09-18) · strike 가 읽는 이름과 같아야 한다
            crit: c.crit_rate, critDmg: c.crit_damage, ls: c.life_steal,
            // sustain 두 축 중 재생 쪽 (battle_design §8) — 초당 회복이라 틱마다 누산한다
            regen: c.hp_regen ?? 0, regenBase: c.hp_regen ?? 0, regenAcc: 0,
            cdr: c.cooldown_reduction ?? 0,          // 표기 쿨 단축(비율) — 시전 시점에 곱한다
            coolMinus: c.option_fx?.coolMinus ?? 0,  // 표기 쿨에서 먼저 빼는 초(직업 T1-2 · 2026-11-09 R432 · `skill_runtime.cooldownSec`)
            // 전직 공통 줄의 새 능력치(`hero.computeCombat:advance_fx` · 2026-11-13 R471) — 키마다 읽는 자리가 하나다 · 없으면 빈 객체
            adv: c.advance_fx ?? {},
            // 조건부 쿨감의 원값 [2026-10-05 · 2026-11-12 · R468] — 틱 줄이 있으면 틱마다 `cdr = cdrBase + 켜진 몫`(advance) · 없으면 `cdr` 그대로
            cdrBase: c.cooldown_reduction ?? 0,
            // 죄종 마스터리 조건부 [2026-10-05 · INTERFACE §2-6 「마스터리 조건부」 · 2026-11-13 R468 죄종 T3] — `strikeOnce` 가 그 타격 동안만 얹는다 ·
            //   틱 능력치(쿨감 · HP 재생) 줄은 `mtime` 으로 따로 든다(틱마다 판정). 없으면 null ·
            //   `lastFoe` = 마지막으로 친 적 — 틱 줄의 HP 비교 상대(틱 줄이 있는 유닛만 적는다 · 라운드를 열면 비운다)
            mcond: c.mastery_cond ?? null,
            mtime: c.mastery_cond?.some(m => TICK_STATS.has(m.stat)) ? c.mastery_cond.filter(m => TICK_STATS.has(m.stat)) : null,
            lastFoe: null,
            period: c.action_period, basePeriod: c.action_period,
            // 주기의 재료 [2026-10-29 · R386 · battle_design §2] — 버프 공속을 장비 공속과 **한 합**에 넣어 다시 쓴다(`skill_effects` 능력치 표) · 없으면(옛 전투 능력치) `basePeriod` 를 원값 · 장비 공속 0 으로 본다
            periodRaw: c.period_raw ?? c.action_period, speedBase: c.speed_pct ?? 0, periodWeapon: c.period_weapon ?? c.action_period, periodFloor: B.period_floor_sec,
            // 행동 게이지는 **빈 채로 출발한다** [2026-10-02 · 사용자 확정 · R200 · battle_design §6 — ~~`next: 0` 곧바로 차례~~] — 첫 차례(마법 무기는 첫 칸)는 한 바퀴 뒤.
            //   자리가 정하는 엇갈림(파티 편성 차례 · 적 등장 지연)은 부르는 쪽이 extra 로 더 얹는다 · `fillAt` = 그 게이지가 차기 시작하는 시각(재생기 표시값)
            next: c.action_period, fillAt: 0,
            // 마법 무기의 쌓인 칸 [2026-10-02 · R200 · battle_design §3] — `noBasic` 만 읽는다 · 상한 [balance.csv:cast_charge_max]
            charges: 0,
            // 물리 경직 (battle_design §2-3 · R110) — 타격 회복(비율)이 경직 시간을 줄이고, `stagUntil` 은 경직이 끝나는 시각이다(`stagger`)
            fhr: c.fhr ?? 0, stagUntil: 0,
            // 죄종 계열 옵션 [2026-10-05 · R206 · R208 · item_design §1] — 내가 건 경직 +% · 시전 칸 충전 확률 · 시전 누적 겹 값 · 내가 건 상태이상 / 디버프 +% · 회복량 +%.
            //   `combat.option_fx` 에서 온다(없으면 0 — 종전과 같다) · 몬스터도 든다 · `castStacks` 는 전투 안에서만 사는 겹 수(라운드가 바뀌면 0 · `beginRound`)
            //   경직 시간 증가는 두 칸이다(R601) — `staggerDur` = 도감 밖 출처를 곱한 값 · `staggerDurCodex` = 도감 옵션 몫(종족 몫과 한 괄호 · `stagger`)
            staggerDur: c.option_fx?.staggerDur ?? 0, staggerDurCodex: c.option_fx?.staggerDurCodex ?? 0, castRefund: c.option_fx?.castRefund ?? 0, castStack: c.option_fx?.castStack ?? 0,
            statusDur: c.option_fx?.statusDur ?? 0, debuffDur: c.option_fx?.debuffDur ?? 0, healOut: c.option_fx?.healOut ?? 0,
            castStacks: 0,
            // 스턴이 끝나는 시각(`stun` · battle_design §2-7) · 중독 틱 누산(`poisonTick` · §2-6) — 전투 안에서만 사는 값 (2026-09-28 · R178)
            stunUntil: 0, dotAcc: 0,
            actives: [], buffs: {}, barrier: null,
            reactions: [],                           // 사건 훅 등록 자리 (⚠ 지금은 아무도 싣지 않는다)
            // 파티 정산의 제 몫 [2026-10-05 · INTERFACE §2-6 「파티 골드 · 드랍 · 매직 배율」] — `find_own` 을 모르는 입력(손으로 만든 검증 유닛)은 표시값을 쓴다 ·
            //   `findParty` = 파티 단위 출처(도감 · 전술 · 신단)의 원값 — 정산이 한 번만 더한다
            goldFind: c.find_own?.gold ?? c.gold_find, itemFind: c.find_own?.item ?? c.item_find, findParty: c.find_party ?? null,
            // 무기 옵션 묶음 [2026-09-11 · R78] — 조건부 % · 타격 시 창 · 강타 · 매직아이템 획득확률. 없으면 null(몬스터·소환·옵션 없는 영웅)
            //   `strikeOnce` 는 `fx` 가 있을 때만 읽는다 — 타격마다 아이템을 훑지 않게 전투 시작에 한 번 묶어 둔다
            fx: c.option_fx ?? null, magicFind: c.find_own?.magic ?? c.option_fx?.magicFind ?? 0,
            // 기본 능력치 — 영웅은 `partyUnits[].stats`, **몬스터는 `monster.csv` 의 7컬럼**이 extra 로 들어온다 (2026-09-11 R79).
            //   기본값 null 은 **소환**의 몫이다 — null = 스킬 계수 0 (skill.js scaleDef · 2026-09-10)
            stats: null,
            // 타격 동안만 — `strikeOnce` 가 얹고 원복한다(능력치 계수 · 조건부 % · 스킬의 추가 피해 확률·배수). 평소 계수 1 · 나머지 0
            //   ~~`flat`(능력치 항 · 덧셈)~~ 은 2026-09-18 폐기 — 능력치는 곱이다(battle_design §9-2)
            statMult: 1, condPct: 0, procChance: 0, procMult: 0,
            ...extra,
        };
        // 지난번에 알린 지금 값 [R305 · INTERFACE §2-6 `stat`] — 처음 = 이 유닛을 만든 시트 그대로(창이 아직 없다). 갈아입어도 잇는다(`REFIT_FIELDS` 밖) · 소환물은 안 센다
        u.shown = u.summon ? null : liveRows(u);
        return u;
    }

    /* 갈아입기가 새로 받는 필드 [2026-09-14 · R89] — **전투 능력치에서 오는 것만**(위 `makeUnit` 의 필드). 전투 안에서 사는 것 —
       HP · 창 · 배리어 · 행동 예약 · 경직 끝 시각 · 스킬 칸 · 재생 누산 · 자리 · 훅 · 스킬 타격 임시 필드 — 은 여기 없고 이어진다 */
    const REFIT_FIELDS = ['hpMax', 'hpMaxBase', 'hpPerVit', 'atkMin', 'atkMax', 'atkMinBase', 'atkMaxBase', 'atkPct', 'dmgPct', 'mainMult', 'matkMin', 'matkMax', 'matkMinBase', 'matkMaxBase', 'atkType', 'noBasic', 'sureHit',
        'def', 'defBase', 'res', 'resBase', 'lvl', 'hitBonus', 'evasion', 'resMaxBonus', 'resMaxEl', 'dr', 'drBase', 'drFlat', 'counter', 'recv', 'killHeal', 'defIgnore', 'resReduction',
        'resReductionEl', 'buffDur', 'freezeDur', 'recvBase', 'burnDur', 'poisonDur', 'stunDur', 'ddr',
        'staggerDur', 'staggerDurCodex', 'castRefund', 'castStack', 'statusDur', 'debuffDur', 'healOut', 'potionPct',
        'bonusPct', 'crit', 'critDmg', 'ls', 'reflect', 'regen', 'regenBase', 'cdr', 'cdrBase', 'period', 'basePeriod', 'periodRaw', 'speedBase', 'periodWeapon', 'fhr',
        'goldFind', 'itemFind', 'findParty', 'fx', 'magicFind', 'stats', 'mcond', 'mtime', 'liveAtk', 'adv'];

    /**
     * 소환 유닛 — **HP 와 대상 풀 참여만** 있는 유닛 (skill_design §12-6 프로즌월).
     * 행동하지 않으므로 행동 주기도 AI 도 대상 선택도 없다 — `next: Infinity` 라 차례가 영원히 안 온다.
     * 공격·방어 축은 전부 0 이고 HP 만 든다: **펫 서브시스템을 여는 것이 아니다**(기획 §12-6 이 못박은 구분).
     * @param caster 시전자 · @param def 시전 단위(`summon` 줄 — `mult` = 시전자 최대 HP 의 비율 · `statMult` = 능력치 계수 — 런타임이 `scaleDef` 가 낸 것을 넘긴다 · 2026-09-18) · @param key 유닛 키
     */
    function makeSummon(caster, def, key) {
        const hp = Math.max(1, Math.round(caster.hpMax * def.mult * (def.statMult ?? 1)));
        const zero = {
            hp_max: hp, atk_physical: NO_DMG, atk_magic: NO_DMG, atk_pct_sum: 0, attack_type: 'physical',
            defense: 0, res_fire: 0, res_cold: 0, res_lightning: 0, res_poison: 0,
            level: caster.lvl, res_max_bonus: 0, damage_reduction: 0, def_ignore: 0, res_reduction: 0,
            dmg_bonus_pct: 0, crit_rate: 0, crit_damage: 0, life_steal: 0,
            hp_regen: 0, cooldown_reduction: 0, action_period: 0, gold_find: 0, item_find: 0,
        };
        // ⚠ **소환물은 전열에 선다** [임시 2026-09-09] — 벽의 목적이 대상 풀 희석인데 후열에 세우면
        //   전열 우선(§3-1) 아래에서 아무도 안 때려 존재가 사라진다. **자리는 기획 미확정**이다 (GAME_DESIGN §10 「소환 벽의 자리」)
        return makeUnit(caster.side, zero, { key, summon: true, summonOf: caster.key, next: Infinity, rank: 0 });
    }

    /**
     * 몬스터 → 전투 유닛. **영웅과 같은 함수를 지난다** [전면 개정 2026-09-11 · R79 · 사용자 지시 ·
     *   monster_design §5-1 · battle_design §8-1]. ~~`combatFromMonster`~~ 는 삭제됐다 —
     *   필드 이름을 맞추는 것이 아니라 **같은 `computeCombat` 을 부른다**. 그래서 「계산이 한 곳」이 문자 그대로 성립하고
     *   이식 대조도 한 함수로 양쪽을 검증한다.
     *
     * 입력 = **레벨과 무관한 모양**(직업 · 기본 능력치 7 · 고유 스킬) + **스폰 때 굴린 장비**.
     *   크기는 던전 레벨과 등급이 장비로 준다 — ~~소재값 × 등급 배율~~ 은 컬럼째 없어졌다(`hp`·`attack`·`action_period`).
     * 몬스터 전용으로 남는 것은 두 줄뿐이다:
     *   ① **몸값 합류** — `defense` · `res_*` 는 몸이 들고 장비가 그 **위에** 더한다 [사용자 확정 · monster_design §7].
     *      도감이 저항을 공략 정보로 적고(§8) 굴린 장비로 판마다 요동치면 「이 원소를 막았나」가 안 읽히기 때문이다(§9-5)
     *   ② **몬스터 전용 전역 배율** — 합계에 곱한다(캘리브레이션 조절값). 등급 세기는 `hp_mult` 하나만 남았다 —
     *      **HP 는 장비에서 안 오기 때문**이다(영웅 체계에서 HP 는 레벨이 준다). ~~`atk_mult`·`def_mult`·`res_add`~~ 퇴역
     *   ~~③ `attack_type` 덮기 — 원소를 정하는 것은 스테이지다~~ → **2026-10-02 폐기 · R198** — 평타는 언제나 물리, 원소는 스킬만 낸다(battle_design §2-1).
     *      `monster.csv:attack_type` 컬럼째 없다. 마법 무기를 낀 몬스터는 영웅과 같이 평타를 안 친다(`basic_attack`)
     *
     * ⚠ 치명·재생 **밑수도 영웅과 같이 받는다** [D2 사용자 확정 2026-09-11] — 특수 분기를 두지 않는 것이 목적이라
     *   `crit_rate`·`hp_regen` 을 0 으로 덮지 않는다. 마법 무기를 낀 몬스터는 `atk_magic`(= matkMin·matkMax)을 갖는다(monster_design §5-1 이 인정).
     * 보상 축(경험치·골드·드롭 배율)은 영웅에게 없는 필드라 등급에서 따로 얹는다.
     * @param gear 그 몬스터가 **입고 있는** 아이템 배열 (`item.rollGear` 결과). 비면 맨몸이다 — 검증에서 한 마리만 만들 때 쓴다
     * @param extra `thirdSkill`(보스의 한 칸 더 — 스폰 굴림) · `difficulty`(그 런의 단 — 스킬 칸 수 R269 · 몬스터 데미지 · HP 배수 R301)는 여기서 꺼내 쓰고 나머지는 유닛에 그대로 얹는다
     */
    function makeEnemy(key, monsterId, grade, lvl, gear = [], extra = {}) {
        const m = data.monsters[monsterId];
        const g = data.grades[grade];
        const { thirdSkill = null, difficulty = null, traits = null, ...rest } = extra;
        // 정예 특성의 효과 [2026-11-15 · R501 · monster_design §6 · INTERFACE §2-6] — 칸마다 `{stat, v}` 를 얹은 사본이 유닛 · `round` 이벤트로 간다 · rng 0
        const fx = traitFx(traits);
        const fxOf = slot => fx?.find(f => f.slot === slot) ?? null;
        const sinFx = fxOf('sin'), enchFx = fxOf('enchant');
        /* @include defense */
        const defFx = fxOf('def');
        /* @end */
        // 몬스터 레벨 = 스테이지 레벨(인자 `lvl`) + 몬스터별 가산 [2026-09-28 · 사용자 「사탄만 13」 · monster_design §7 · INTERFACE §2-6] · 만렙에서 자른다(2026-10-24) —
        //   아래 전투 능력치 · 적중(`makeUnit` 의 `lvl`) · 처치 XP 가 더한 레벨을 읽는다. 입은 장비 ilvl 의 가운데는 `spawnRound` 가 스테이지 레벨로 굴려 안 타고 위 끝만 이 레벨이다
        const levelAdd = m.level_add;
        if (!Number.isInteger(levelAdd) || levelAdd < 0) throw new Error(`battle: 몬스터 ${monsterId} 의 level_add '${levelAdd}' — 0 이상 정수여야 한다 (monster.csv)`);
        lvl = monsterLevelOf(m, lvl);
        const stats = { str: m.str, agi: m.agi, int: m.int, vit: m.vit, luck: m.luck, ldr: m.ldr, cha: m.cha };
        // 영웅과 같은 경로 — `mastery` 가 없으니 마스터리 몫은 0 이고 `codex`·`party` 도 안 넘긴다
        //   정예 죄종 칸만 예외 — 그 노드를 `elite_trait_sin_rank` 랭크로 쥔 영웅과 같은 길로 합류한다(노드 주인 죄종을 `sin` 으로 넘겨야 `masteryNodesFor` 가 통과시킨다 · R501)
        // 입력에서 다른 것은 **레벨 1 HP 바탕** 하나다 — 영웅 `hero_hp_base` 대신 `monster_hp_base` [2026-09-14 사용자 지시 · R91 · monster_design §5]
        const c = HS.computeCombat({ stats, level: lvl, cls: m.cls, innate: m.innate_skill, hpBase: B.monster_hp_base,
            ...(sinFx ? { sin: sinFx.sin, mastery: { [sinFx.id]: B.elite_trait_sin_rank } } : {}) }, gear);
        c.defense += m.defense;                                             // ①
        for (const el of ELEMENTS) c[`res_${el}`] += m[`res_${el}`];        // ①
        const hpScale = g.hp_mult * B.monster_hp_scale * hpMultOf(difficulty);
        c.hp_per_vit *= hpScale;
        c.hp_max = Math.round(c.hp_max * hpScale);   // ② · 그 런 단의 배수 (R301)
        // 공격력은 범위다 — 전역 배율 · 단의 배수는 양끝에 같이 곱한다 (R90 · R301)
        const dmgScale = B.monster_atk_scale * dmgMultOf(difficulty);
        for (const k of ['atk_physical', 'atk_magic']) {
            if (c[k] !== undefined) c[k] = { min: c[k].min * dmgScale, max: c[k].max * dmgScale };
        }
        c.defense *= B.monster_def_scale;
        // 종족의 몸 [2026-10-29 · R388 · monster_design §3-1 — D1 ~ D3] — **일반몹 · 정예만**(⚠ Q2 — 보스는 대기) 그 종족 줄을 곱한다(원소 저항은 더한다).
        //   단 배수 · 전역 배율 뒤 · 아래 시트 복사본 앞이라 툴팁 Alt 값에 든다 · 줄이 없으면 안 건드린다 · rng 0
        const body = grade === 'normal' || grade === 'elite' ? RACES[m.monster_type] ?? null : null;
        if (body) {
            c.hp_max = Math.round(c.hp_max * body.hp);
            c.hp_per_vit *= body.hp;
            c.hp_regen *= body.regen;
            for (const k of ['atk_physical', 'atk_magic']) if (c[k] !== undefined) c[k] = { min: c[k].min * body.dmg, max: c[k].max * body.dmg };
            c.defense *= body.def;
            for (const el of ELEMENTS) c[`res_${el}`] += body.res;
        }
        // 정예 방어 칸 (R501) — 물리 = 방어(양수일 때)에 배수 · 원소 = 그 원소 저항을 절대 상한까지 · 그 원소의 상한 증가를 절대 상한에 닿게 더한다(적용 = 절대 상한).
        //   종족 · 전역 배율 뒤 · 아래 시트 복사본 앞이라 툴팁 Alt 값에 든다
        /* @include defense */
        if (defFx?.stat === 'defense') { if (c.defense > 0) c.defense *= defFx.v; }
        else if (defFx) {
            c[defFx.stat] = Math.max(c[defFx.stat] ?? 0, defFx.v);
            const el = defFx.id;
            c.res_max_el = { ...(c.res_max_el ?? {}), [el]: Math.max(c.res_max_el?.[el] ?? 0, B.res_cap_absolute - B.res_cap_base - (c.res_max_bonus ?? 0)) };
        }
        /* @end */
        // 능력치 계수는 **영웅과 같다** [2026-09-22 사용자 — 보류 해제 · battle_design §9-2] — 평타는 `computeCombat` 이 낸
        //   `main_attr_mult`(힘 · 마법 무기는 평타가 없다 — R198) 그대로 · 스킬의 데미지 슬롯은 시전 순간 `stats` 로 `scaleDef` 가 곱한다
        /*
         * 스킬 칸 — **난이도가 연다 · 보스는 한 칸 더** [2026-10-18 · R269 · monster_design §5-1 — ~~등급이 연다~~(일반 1 · 정예 빈 둘째 칸 · 보스 셋째 칸)].
         *   **칸은 출처 자리**라 「있는 것 중 앞에서 n개」가 아니다 — 열리지 않은 출처를 `activesFor` 에 **넘기지 않는다**(`slotPlan`).
         *   정예는 일반몹과 같다(정예는 장비와 특성으로 세다 — §6)
         */
        const plan = slotPlan(m, g, difficulty);
        // ⚠ `activesFor` 는 **인스턴스**(`{id, source}`)를 낸다 — 파티 경로와 같이 **정의를 풀고 `readyAt` 을 얹어야** 한다.
        //   안 풀면 `skill.castable(def, …)` 이 undefined 를 읽는다 (INTERFACE §2-6 「전투 유닛」 actives 행)
        //   무기 판정은 영웅과 같은 규칙이다 — 무기가 필요한 스킬이 **든 무기**의 무기군과 안 맞으면 꺼진다 · 지금 데이터는 전부 맞는다 (R204 · skill_design §2-2).
        //   든 무기군 = 입은 무기의 `group` — `monster.csv:weapon_group` 이 `-` 면 판마다 굴린 것이다(`wearGear` · 2026-10-23 · R324) · 맨몸이면 박힌 값
        const fits = fitterOf(gear.find(it => it.slot === 'weapon')?.group ?? m.weapon_group);
        //   낀 장비의 특정 스킬 +n 은 **영웅과 같은 규칙**으로 고유 · 2칸 레벨에 더해진다(보스의 한 칸 더는 안 받는다 · 2026-10-08 · R225)
        //   그 아래 바탕 = **그 단의 몬스터 스킬 레벨**(`skillUpOf` — 모든 칸 · 보스의 한 칸 더도 · 2026-11-17 · R527)
        const skillUp = skillUpOf(difficulty);
        const acts = SK ? SK.activesFor({ innate: plan.innate, bookSkill: plan.second }, {
            thirdSkill: plan.rolled ? thirdSkill : null,
            skillPlus: data.itemSystem?.skillPlusOf?.(gear) ?? {},
        }).map(x => {
            const a = withSkillUp(x, skillUp);
            const def = SK.resolve(a);
            if (!def) throw new Error(`battle: 몬스터 ${monsterId} 의 알 수 없는 스킬 ${a?.id ?? a}`);
            return slotOf(a, def, fits, 0);
        }) : [];
        // 세부 능력치 복사본 [2026-09-14 · R94 · INTERFACE §2-6 `round`] — 유닛 툴팁이 Alt 로 펴는 **표시값**이다(SCREEN_DESIGN §2).
        //   위 ①② 까지 먹은 값 그대로이고 전투 내부용(`option_fx` 묶음 · `atk_pct_sum` 괄호 합 · 평타 계수 · 평타 여부)만 뺀다.
        //   전투는 이것을 안 읽는다(유닛 필드가 따로 있다) · rng 0
        const sheet = { ...c };
        delete sheet.hp_per_vit;
        delete sheet.option_fx;
        delete sheet.atk_pct_sum;
        delete sheet.main_attr_mult;   // 평타 능력치 계수 — 시트 행이 아니다(2026-09-18)
        delete sheet.basic_attack;     // 평타 여부 — 시트 행이 아니다(2026-10-02 · R198)
        // 파티 정산 재료 · 마스터리 조건부 줄 — 시트 행이 아니다(2026-10-05) · 몬스터는 마스터리가 없어 `mastery_cond` 는 null 이다
        delete sheet.find_own; delete sheet.find_party; delete sheet.mastery_cond;
        for (const k of ['atk_physical', 'atk_magic']) if (sheet[k]) sheet[k] = { ...sheet[k] };
        return makeUnit('enemy', c, {
            key, monsterId, grade, gear, sheet,
            rank: rankOfRole(m.role),        // 진형 — 역할이 자리를 정한다 (battle_design §3-1)
            monsterType: m.monster_type,     // 종족(Normal/Demon/Undead) — 무기 옵션 vs 종족이 읽는다 (R78)
            // 종족 면역 [2026-11-17 · R522 · monster_design §3-1] — 몸과 같은 조건(일반몹 · 정예)에서 그 종족 줄이 켜면 선다 · 아래 직격의 강타 · 흡혈이 읽는다
            ...(body?.noCrush ? { noCrush: true } : {}), ...(body?.noLeech ? { noLeech: true } : {}),
            ...(body?.noFreeze ? { noFreeze: true } : {}),   // 결빙 면역(데몬 · R526) — `skill_runtime.applyStatus` 가 읽는다
            // 정예 강화 [2026-11-17 · R528 · monster_design §6-1] — 원소 · 갈래(물리 무기 = `phys` · 마법 무기 = `mag` — 평타 여부 `basic_attack` 이 가른다) · 아래 장치들이 읽는다
            ...(enchFx ? { enchant: { el: enchFx.id, kind: c.basic_attack === false ? 'mag' : 'phys' } } : {}),
            cls: m.cls,                     // 직업 — 스킬 풀과 무기군을 정한다. 자리는 role 이 정한다 (monster_design §5-1)
            stats,                           // 기본 능력치 — 스킬 계수가 시전 순간 읽는다 (skill.js scaleDef · 영웅과 같다)
            actives: acts,
            // 처치 XP 는 몬스터 레벨이 정한다 — 레벨·등급이 같으면 몬스터가 달라도 같다. `exp_coef` 는 몬스터별 조정 칸 (monster_design §7 · R85)
            //   XP 는 레벨 표(`level_xp.csv`) · 골드는 옛 지수 곡선(`monster_gold_*`)을 따로 탄다 (2026-09-28 · PLAN_early_progression D3)
            //   골드는 등급의 `exp_mult` 를 안 탄다 — 등급은 `goldMult`(= `gold_mult`) 한 번만 곱한다 (2026-10-23 · R330 · monster_design §7)
            //   정예 탐욕 칸(R501) — 처치 경험치 · 골드에 (1 + 그 칸 값)을 곱한다(몬스터에겐 전투 효과가 없는 칸이라 「이 정예가 더 준다」)
            expReward: MONSTER_XP.get(lvl) * g.exp_mult * m.exp_coef * (sinFx?.stat === 'xp_gain_pct' ? 1 + sinFx.v : 1),
            goldReward: B.monster_gold_base * B.monster_gold_growth ** (lvl - 1) * m.exp_coef * (sinFx?.stat === 'gold_find' ? 1 + sinFx.v : 1),
            goldMult: g.gold_mult, dropChanceMult: g.drop_chance_mult,
            // **책 후보** = 스폰 때 든 칸 중 책이 되는 것 [2026-10-16 · R266 · 2026-10-18 · R269 「쥔 스킬이면 어느 칸이든」 · 2026-11-15 · R504 — ~~`blueprintSkills` 도안 후보~~] —
            //   영웅이 배울 수 있는 것만(몬스터 전용 · 불러내기는 책이 없다 — `skill.bookable` · R258) ·
            //   오오라는 라운드 시작에 `actives` 에서 빠지므로 **여기서** 적는다 · 꺼진 칸도 든다(썼는지는 안 본다) · 칸 순서 · 같은 id 는 하나 · rng 0
            bookSkills: SK ? [...new Set(acts.map(a => a.id))].filter(id => SK.bookable(id)) : [],
            ...(fx ? { traits: fx } : {}),
            ...rest,
        });
    }

    /**
     * 정예 특성 칸 → 건 효과 [2026-11-15 · R501 · monster_design §6 · INTERFACE §2-6] — `[{slot, id}]` 마다 `{stat, v}` 를 얹은 **사본**(죄종 칸은 `sin` = 노드 주인도) · 없으면 null · rng 0.
     *   죄종 = 그 노드의 `stat` · 노드 값 × `elite_trait_sin_rank` · 강화 = `stat: 'enchant'` · `v` = 물리 갈래의 몫 비율(`elite_enchant_add_pct` — 표시용 · 장치 값은 유닛 `enchant` 가 키를 읽는다 · R528) ·
     *   방어 = 물리 `defense` × `elite_trait_def_mult` / 원소 `res_<원소>` = `res_cap_absolute`.
     *   모르는 노드는 throw — 풀은 생성 때 검사했다(`eliteTraits`) · 옛 능력치 칸(`stat` — R528 전 리포트)은 효과 없이 건너뛴다
     */
    function traitFx(traits) {
        if (!traits?.length) return null;
        return traits.filter(t => t.slot !== 'stat').map(t => {
            if (t.slot === 'sin') {
                const n = HS.masteryById?.[t.id];
                if (!n) throw new Error(`battle: 정예 죄종 칸 '${t.id}' — mastery_node.csv 에 없다 (INTERFACE §2-6 · R501)`);
                return { ...t, sin: n.ownerId, stat: n.stat, v: n.value * Math.min(B.elite_trait_sin_rank, n.maxRank) };
            }
            /* @include enchant */
            if (t.slot === 'enchant') return { ...t, stat: 'enchant', v: B.elite_enchant_add_pct };
            /* @end */
            /* @include defense */
            if (t.id === 'physical') return { ...t, stat: 'defense', v: B.elite_trait_def_mult };
            return { ...t, stat: `res_${t.id}`, v: B.res_cap_absolute };
            /* @end */
        });
    }

    /**
     * 정예 특성 칸 [2026-10-24 · R344 · monster_design §6 · INTERFACE §5-2] — 죄종 칸(그 죄종 마스터리 T2 — 2026-11-13 R459) → 강화 칸(원소 넷 · 2026-11-17 R528 — ~~능력치 칸~~) → 방어 칸을 **각 1회**,
     *   **단과 무관하게 언제나 3회** 굴리고 그 단이 연 칸(`eliteSlotsOf` — 앞에서부터)만 싣는다. 소비 수가 단에 의존하면
     *   같은 시드가 단마다 다른 편성을 낸다(선택 부위 「입나」와 같은 이유). 효과는 `traitFx` · 강화 장치(R528)
     * @returns [{slot: 'sin'|'enchant'|'def', id}]
     */
    const ELITE_SLOTS = ['sin', /* @include enchant */ 'enchant', /* @end */ /* @include defense */ 'def', /* @end */];
    const rollEliteTraits = (rng, sin, difficulty) => {
        // Reserve the same encounter RNG draws for every edition and difficulty.
        const rolls = [rng(), rng(), rng()];
        return ELITE_SLOTS.slice(0, eliteSlotsOf(difficulty)).map((slot, i) => {
            const pool = slot === 'sin' ? ET.sin[sin] : ET[slot];
            return { slot, id: pool[Math.floor(rolls[i] * pool.length)] };
        });
    };

    /**
     * 라운드 편성 — 구조는 그 스테이지의 세트(stage_round), 내용물은 예산(round_budget) 안에서 랜덤.
     * 챕터보스 스테이지는 일반몹 풀이 비어 있다 — 1 ~ 5장은 정예 호위 명단(`spawn_rule.js` · 2026-10-23 · R329)이 서서 풀을 안 뽑고,
     *   6 · 7장은 호위 예산이 0 이라 `pick` 을 한 번도 안 부른다(호위 수 굴림 1회는 그대로 돈다)
     *
     * **2단이다** [개정 2026-09-11 · R79 · INTERFACE §5-2]:
     *   **1단 편성** — 누가 나오나. 스테이지 편성 예외(`spawn_rule.js`)가 뽑을 목록과 범위를 바꾸고, 소환사가 서면 상한까지 채운다 [2026-09-18].
     *     예외가 없는 스테이지는 굴림 순서·횟수가 **종전과 같다**
     *   **2단 장비·스킬** — 편성이 확정된 뒤 목록 자리마다 차림과 보스 셋째 스킬을 별도 수열에서 굴린다.
     *     편성 · 차림 · 스킬 · 처치 드롭은 만남 씨앗을 공유하되 서로의 소비 횟수에 영향받지 않는다.
     *
     * ⚠ **1단이 2단보다 앞인 것이 계약이다** — 장비 굴림이 편성 굴림을 밀면 같은 시드가 다른 편성을 낸다
     *   (`rollFace` 를 맨 뒤에 두는 것 · `searchRoll` 의 「결과를 먼저, 이야기를 뒤에」와 같은 규칙).
     * ⚠ **전역 상한도 1단에서 자른다** — 잘릴 유닛의 장비를 굴리면 수열이 편성 상한에 종속된다.
     * @param magicFind 파티 평균 매직아이템 획득확률(비율) — 장비 희귀도의 레어 가중치에 곱한다 (item_design §1 4단계)
     * @param level 몬스터 레벨 = **이번 런의 스테이지 레벨** — 안 주면 기본 레벨 `dlvl` (2026-09-14 · R87)
     * @param seed 이 라운드의 만남 씨앗 — 편성 · 차림 · 스킬 · 드롭 수열을 따로 파생한다
     * @param difficulty 그 런의 단 id — 스킬 칸 수를 고른다(`makeEnemy` · `slotPlan` · 2026-10-18 · R269 · rng 0)
     * @param cxMagic 몬스터 id → 그 몬스터 종족의 도감 Lv1 매직 몫(`codexOf().farm.magic`) 또는 null — 그 한 마리의 차림 굴림 `magicFind` 에 체감 밖에서 더한다
     *   [2026-10-22 · R314 · INTERFACE §2-6 「도감 사다리」] · 차림 줄은 유닛마다 제 줄이라 전투 줄을 안 민다 · 0 이면 더해도 종전 값이다
     * @param fix 한 라운드 단판(`createRun` 의 `rules.round` · 2026-11-19 · R554) `{type, escorts}` 또는 null — 종류를 바깥이 정하고(`n` 은 그 종류의 라운드 번호라 편성 예외가 그대로 먹는다) ·
     *   `escorts` 가 수면 보스 호위 수를 굴리지 않는다. **null 이면 종전과 한 글자도 같다**
     */
    function spawnRound(seed, stage, pool, n, magicFind = 0, level = stage.dlvl, difficulty = null, cxMagic = null, fix = null) {
        const rng = makeRng(deriveSeed(seed ^ ENCOUNTER_STREAMS.formation, 0));
        const type = fix?.type ?? stageRounds(stage).find(r => r.round_num === n)?.round_type ?? 'normal';
        const budgetKey = type === 'boss' ? stage.boss_grade : type;
        const bd = data.budgets[budgetKey];
        // 스테이지 편성 예외 — 뽑을 목록과 범위 (INTERFACE §2-13). 예외가 없으면 목록이 `pool` 그 자체다
        const draw = roundDraw(stage, pool, n, bd);
        const specs = [];
        // 소환사가 섰나 — 서면 그 뒤의 뽑기는 소환사를 뺀 풀에서 한다(소환사는 라운드에 하나)
        const called = () => specs.some(s => draw.summoners.has(s.id));
        // `reserve` = **소환사 뒤에 뽑힌 몫**(채움 포함) — 라운드 시작에 서지 않고 소환사의 불러내기를 기다린다 (INTERFACE §2-13 · 2026-09-18).
        //   소환사가 라운드 시작에 먼저 서고 나머지를 부른다(사용자 지시) — 소환사보다 먼저 뽑힌 몬스터만 함께 선다.
        //   **무리와 함께 서는 소환사**(`standing` · 1-1 · 2026-10-21)는 대기를 안 만든다 — 채운 몫까지 라운드 시작에 선다 · 굴림은 같다
        const waits = () => specs.some(s => draw.summoners.has(s.id) && !draw.standing.has(s.id));
        const add = (id, grade, extra) => specs.push({ id, grade, extra, reserve: waits() });
        const usable = ids => (called() ? ids.filter(id => !draw.summoners.has(id)) : ids);
        const pick = (ids = draw.roundPool) => {
            const from = usable(ids);
            return from[Math.floor(rng() * from.length)];
        };
        const between = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

        /* ── 1단 편성 (예외가 없는 스테이지는 굴림 순서·횟수 불변) ── */
        if (type === 'boss') {
            // 보스 자리 바꿔 세우기 — 탐험 동굴 ??? (`createRun` 의 `rules.bossId` · 2026-11-26 · R590) · 등급 · 호위는 그 칸 그대로 · 없으면 종전과 한 글자도 같다
            add(fix?.bossId ?? stage.boss_monster_idx, stage.boss_grade);
            if (draw.guards) {
                // 정예 호위 명단 [2026-10-23 · R329 · monster_design §4] — 명단 순서대로 정예로 선다 · 호위 수 · 풀은 안 굴린다 ·
                //   정예마다 죄종 1 → 특성 3(정예 라운드의 정예와 같은 묶음 — 후보 뽑기만 없다 · R344)
                for (const id of draw.guards) {
                    const sin = data.sins[Math.floor(rng() * data.sins.length)];
                    add(id, 'elite', { sin, traits: rollEliteTraits(rng, sin, difficulty) });
                }
            } else {
                // 호위 수 — 단판이 고정하면 굴리지 않는다(무한의 탑 보스 층 · `[balance.csv:endless_boss_escorts]` · R554) · 안 주면 굴림 1회(종전)
                const escorts = fix?.escorts ?? between(...draw.escorts);
                for (let i = 0; i < escorts; i++) add(pick(), 'normal');
            }
        } else if (fix?.ids) {
            // 첫 원정 편성 [2026-12-01 · R623 · spawn_rule `OPENING_SPAWN` · INTERFACE §2-13] — 목록 순서대로 일반 등급 · 편성 굴림 0회(정예 · 수 · 뽑기)
            for (const id of fix.ids) add(id, 'normal');
        } else {
            for (let i = 0; i < bd.elite_count; i++) {
                // 정예 = 일반몹 1종 + 특성 칸(단이 연다 · R344 · monster_design §6). 죄종은 이 판에서 7 중 무작위 — 후보를 뽑은 뒤 특성 3회
                const sin = data.sins[Math.floor(rng() * data.sins.length)];
                const eid = pick(draw.elitePool);
                add(eid, 'elite', { sin, traits: rollEliteTraits(rng, sin, difficulty) });
            }
            const normals = between(bd.normal_min, bd.normal_max);
            // 반대 줄 보장 [2026-10-21 · R304 · 사용자 지시] — 정예가 섰으면 정예와 반대 줄(`monster_role.csv:rank`)이 하나는 선다:
            //   마지막 한 마리까지 반대 줄이 없으면 그 한 마리는 반대 줄 후보에서 뽑는다(굴림 1회 그대로).
            //   라운드 풀에 반대 줄이 없는 장소(5-4 — 「앞줄이 없는 판」 · 6-3 · 7-1 · 7-2)는 라운드 풀 그대로다
            const rankOf = id => rankOfRole(data.monsters[id].role);
            const elite = specs.find(s => s.grade === 'elite');
            const across = elite ? draw.roundPool.filter(id => rankOf(id) !== rankOf(elite.id)) : [];
            for (let i = 0; i < normals; i++) {
                const owed = elite && i === normals - 1 && !specs.some(s => rankOf(s.id) !== rankOf(elite.id));
                add(pick(owed && usable(across).length ? across : undefined), 'normal');
            }
        }
        // 소환 — 소환사가 섰으면 라운드를 상한 [balance.csv:wave_monster_max] 까지 채운다 · 채움마다 1회 (INTERFACE §5-2).
        //   소환사 뒤의 몫은 **대기**다(`add`) — 장비는 아래 2단에서 다른 유닛과 같은 순서로 굴리고(편성 수열 불변) 서는 것만 불러내기가 한다
        //   첫 원정 편성(`fix.ids`)은 채우지 않는다 — 표가 그 라운드의 전부다 (R623)
        if (called() && !fix?.ids) while (specs.length < B.wave_monster_max) add(pick(), 'normal');
        // 전역 상한 [balance.csv:wave_monster_max] — 어떤 편성도 넘지 못한다
        const kept = specs.slice(0, B.wave_monster_max);

        /* ── 2단 장비·스킬 ── */
        const list = kept.map((s, k) => {
            const m = data.monsters[s.id];
            const g = data.grades[s.grade];
            // 차림 — 아이템 레벨 · 희귀도 가중치 규칙은 `wearGear` 한 곳이다(실험실이 같은 함수를 부른다 · 2026-10-10)
            // 제 줄 = (라운드 씨앗 · 용도 · 목록 자리) — 앞 몬스터나 부위의 굴림 수가 뒤 차림을 안 민다.
            //   정예 탐욕 칸의 매직(R501)도 그 한 마리 차림에 더한다 — 가중치만 바뀌고 굴림 수는 그대로
            const greed = traitFx(s.extra?.traits)?.find(f => f.stat === 'magic_find')?.v ?? 0;
            const mf = (cxMagic ? magicFind + cxMagic(s.id) : magicFind) + greed;   // 도감 Lv1 매직 — 그 종족 몫(R314)
            const gear = wearGear(deriveSeed(seed ^ ENCOUNTER_STREAMS.gear, k), m, g, level, mf, difficulty);
            // 보스의 한 칸 더 — 보스만(`skill_slots_add` ≥ 1 · R269 — ~~`skill_slots` ≥ 3~~ 같은 유닛이라 순서 · 횟수 불변). ⚠ **풀이 비어도 1회 소비한다**(무기 베이스·스킬 굴림과 같은 규칙).
            //   2칸(나이트메어)은 굴리지 않는다 — `nightmare_skill` 이 정한다
            let thirdSkill = null;
            if (g.skill_slots_add >= 1) {
                const cp = CLASS_SKILLS[m.cls] ?? [];
                const tr = makeRng(deriveSeed(seed ^ ENCOUNTER_STREAMS.skill, k))();
                thirdSkill = cp.length ? cp[Math.floor(tr * cp.length)] : null;
            }
            const u = makeEnemy(`e${k}`, s.id, s.grade, level, gear, { ...s.extra, thirdSkill, difficulty });
            // 보상은 처치 순간 판정하되 굴림은 그 몬스터 자리로 정한다. 불러내기로 나중에 서도 같은 카드다.
            u.dropSeed = deriveSeed(seed ^ ENCOUNTER_STREAMS.drop, k);
            u.spawnNo = k;
            return u;
        });
        // 무리 [2026-09-18 · INTERFACE §2-13] — 소환사는 그 라운드의 다른 적 전부를 든다(대기 포함). `called` = 지금 서 있거나 한 번 선 적이 있다 —
        //   대기만 거짓으로 출발하고 라운드 시작의 적 배열에서 빠진다. 불러내기(`callBand`)가 무리 중 서 있지 않은 것을 세운다 · rng 0
        list.forEach((u, k) => { u.called = !kept[k].reserve; });
        const lead = list.find(u => draw.summoners.has(u.monsterId));
        if (lead) lead.band = list.filter(u => u !== lead);
        return { type, list: list.filter(u => u.called) };
    }

    /**
     * 한 라운드 단판의 입력 [2026-11-19 · R554 · INTERFACE §2-6 `rules.round` · endless_tower_design §0] — `{type, escorts?}` 를 검사하고
     *   `spawnRound` 의 `fix` 와 스폰 풀을 낸다. 라운드 번호 `n` = 그 스테이지 세트에서 그 종류의 첫 라운드(없으면 1 — 편성 예외 `roundDraw` 가 그 번호로 먹는다) ·
     *   풀 = 그 칸의 일반몹 · 비면 그 장 일반몹 전체(`chapterPool` — 챕터보스 칸의 정예 층). 틀리면 던진다 · rng 0
     */
    const SOLO_TYPES = ['normal', 'elite', 'boss'];
    function soloRound(stage, r) {
        if (!stage) throw new Error('battle: rules.round — 스테이지가 없다 (INTERFACE §2-6)');
        if (!SOLO_TYPES.includes(r.type)) throw new Error(`battle: rules.round.type '${r.type}' — normal · elite · boss (INTERFACE §2-6)`);
        if (r.type === 'boss' && !stage.boss_monster_idx) throw new Error(`battle: rules.round — 스테이지 ${stage.stage_id} 에 보스가 없다 (INTERFACE §2-6)`);
        const escorts = r.escorts ?? null;
        if (escorts !== null && !(Number.isInteger(escorts) && escorts >= 0)) throw new Error(`battle: rules.round.escorts '${escorts}' — 0 이상 정수 (INTERFACE §2-6)`);
        const own = stagePool(stage), pool = own.length ? own : chapterPool(stage);
        if (!pool.length && (r.type !== 'boss' || escorts !== 0)) throw new Error(`battle: rules.round — 스테이지 ${stage.stage_id} 의 장에 일반몹이 없다 (INTERFACE §2-6)`);
        return { type: r.type, escorts, pool, n: stageRounds(stage).find(x => x.round_type === r.type)?.round_num ?? 1 };
    }

    /**
     * 런 하나 — **라운드 단위로 진행한다** [2026-09-14 · R89 · base_expedition_design §1-1].
     *   `next()` 한 번 = 라운드 하나를 끝까지 계산한다(이기거나 · 전멸하거나 · 시간이 끝나거나). 다음 라운드는 **부를 때 연다** —
     *   그래서 라운드와 라운드 사이에 부르는 쪽(정산)이 끼어들 자리가 생긴다. 이어서 부르기만 하면 한 번에 끝까지 돈 것과
     *   **한 글자도 안 다르다** — `simulate` 가 그렇게 돈다(rng 소비 순서 불변 · INTERFACE §5-2).
     *   **걸음** [2026-09-21 · R130] — `advance(until)` 은 재생 시각까지만 돈다. 원정은 이 길로 가고(`state.stepRun`), 원정 중 교체는
     *   다음 걸음 첫머리의 `refit` 으로 **그 시각에** 들어간다 — 미래를 미리 계산해 두지 않으므로 교체가 남은 라운드를 다시 굴리지 않는다.
     * @param partyUnits [{uid, combat:{...}, actives?: [{id, source}], reactions?: [{on, fn}]}] —
     *   combat = heroSystem.computeCombat 결과, actives = 그 영웅의 액티브 **인스턴스** 목록(skill.activesFor).
     *   없거나 비면 기본 공격만 돈다. reactions = 사건 훅 등록(⚠ 지금은 아무도 싣지 않는다)
     * @param level 이번 런의 몬스터 레벨 · 안 주면 기본 레벨 `dlvl`(출발은 늘 `dlvl` 을 넘긴다 — 위험도 폐지 2026-09-29 · ~~`state.stageLevelState` 의 올린 레벨~~)
     * @param potions 이 런의 물약 칸 `[{id, heal} | null]` — **자리 순**(0 = 앞 칸 · 칸의 `null` = 빈 칸 — R124) · 칸 수 [balance.csv:potion_slot_max] 이하 · 인자 `null` = 빈 목록. 첫 라운드의 칸이고 그 뒤 라운드는 `restock` 이 넘긴 목록으로 다시 찬다 (battle_design §7-1 · R104 · R315).
     *   찬 칸이 없으면(빈 목록 · 전부 null) 물약 단계가 아예 안 돌아 rng · 타임라인이 인자를 안 준 것과 같다
     * @returns `{ next, advance, refit, restock, status, result, ended }` — `next()` = 라운드 하나의 요약(이미 끝났으면 null) ·
     *   `advance(until)` = 그 시각까지만(라운드가 끝나면 그 요약 · 도중에 서면 null · R130) · `refit(partyUnits, fill?)` = 지금 시각에 갈아입기
     *   (`{locked: false, changed}` · `fill` = 가득 채울 영웅 uid — 레벨업 · R182) · `restock(potions)` = 다음 라운드의 물약 칸(R315) · `status()` = `{t, round, kind, inRound}` ·
     *   `result` = 걸음마다 자라는 결과 + 타임라인. 타임라인은 재생용이라 세이브에 넣지 않는다 (리포트만 남긴다)
     * @param slotMax 물약 칸 수 — 게임은 그 세이브의 상한(`state.limitsOf(state).potionSlots`)을 넘긴다 · 안 주면 CSV 기본값 [balance.csv:potion_slot_max] (2026-09-22)
     * @param difficulty 이번 런의 난이도 단 id — 몬스터가 선택 부위를 입을 확률만 고른다(레벨은 `level` 이 든다) · 안 주면 첫 단 (2026-10-12 · R245)
     * @param codexOf 도감 사다리 — 몬스터 id → 그 종족의 닿은 몫 `{race, farm, fight}` 또는 null(`state.codexLadder` · 안 주면 도감 없음 · 칸 없는 몬스터도 null).
     *   **라운드마다 스폰한 몬스터에** 그 순간 값을 `unit.codex` 로 얹는다 (2026-10-18 · R286 · 2026-10-22 · R314 그 종족 전체 · monster_design §8 · INTERFACE §2-6 「도감 사다리」) · rng 0
     * @param potionHp 물약을 마시는 HP 비율 — 이 비율 **미만**인 영웅이 마신다 · 게임은 굳힌 편성의 값을 넘긴다(`squad.potionHp`) · 안 주면 [balance.csv:potion_use_hp_pct] (2026-10-29 · R378)
     * @param encounterSeeds 원정이 발급받은 라운드별 uint32 만남 씨앗 배열 · 길이 = 스테이지 라운드 수 · 결투장에는 못 넘긴다.
     *   없으면 `rng` 첫 굴림에서 만남 루트를 만들어 라운드 번호로 파생한다. 있으면 그대로 복사하고 전투 rng 를 소비하지 않는다.
     * @param enemyPotion 적 쪽 물약 `{potions, slotMax, potionHp}` — 결투장의 수비 쪽(2026-11-13 · R460 · arena_design §0). 파티와 같은 규칙으로 적 쪽이 마신다 ·
     *   칸 · 마시는 기준 · 쿨은 쪽마다 따로 · 안 주면 적은 안 마신다(종전과 같다 · rng 0)
     * @param tactics 쪽별 카드 규칙 `{party?, enemy?}`. 스테이지 전투는 `enemy`를 생략하면 장소의 적 카드를 사용한다.
     */
    function createRun(partyUnits, stageId, rng, level, potions = null, slotMax = B.potion_slot_max, encounter = null, difficulty = null, codexOf = null, potionHp = null, rules = null, encounterSeeds = null, enemyPotion = null, tactics = null) {
        // 영웅 원소 저항 페널티 (R535) — 이 런 내내 같다 · 파티 영웅을 입힐 때(아래 · `refit`) 원소 저항 넷에서 뺀다 · 결투장 · 레이드(`encounter`)는 단과 무관하게 0
        const resPen = encounter ? 0 : resPenaltyOf(difficulty);
        // 결투장은 스테이지 스폰 대신 영웅 팀 스냅샷을 받아 같은 전투 루프를 단판으로 돈다.
        const stage = encounter ? { dlvl: level ?? 1 } : data.stages[stageId];
        if (!encounter && scoped && (!stage || (difficulty != null && !DIFFS.some(d => d.id === difficulty)) || stage.chapter > diffOf(difficulty).lastChapter))
            throw new Error('battle: stage outside available chapters');
        let potionSlots = potions ?? [];   // 둘째 라운드부터는 `restock` 이 받아 둔 목록으로 갈아 끼운다 (R315)
        // 칸은 **자리 순**이고 `null` = 빈 칸 — 재고가 모자랐거나 비워 둔 칸 (2026-09-21 · R124)
        if (!Array.isArray(potionSlots) || potionSlots.length > slotMax || potionSlots.some(p => p !== null && !(p?.id && p.heal >= 0)))
            throw new Error(`battle: 물약 칸 ${JSON.stringify(potions)} — [{id, heal} | null] 이고 칸 수 ${slotMax} 이하여야 한다 (INTERFACE §2-6)`);
        if (potionHp !== null && !(Number.isFinite(potionHp) && potionHp >= 0)) throw new Error(`battle: potionHp ${potionHp} — 0 이상 수여야 한다 (INTERFACE §2-6)`);
        const potionLine = potionHp ?? B.potion_use_hp_pct;   // 이 런 내내 같다 — 도중에 편성을 고쳐도 나갈 때의 값 (R378)
        // 적 쪽 물약 [2026-11-13 · R460] — 파티 칸과 같은 검사 · 같은 모양의 상태 하나(칸 · 남은 수 · 다음 칸 · 쿨 · 기준) · 결투장 단판이라 라운드 사이 다시 채우기가 없다
        let enemyPot = null;
        if (enemyPotion) {
            const eSlots = enemyPotion.potions ?? [], eMax = enemyPotion.slotMax ?? B.potion_slot_max, eHp = enemyPotion.potionHp ?? null;
            if (!encounter) throw new Error('battle: enemyPotion 은 결투장 단판(encounter)에서만 받는다 (INTERFACE §2-6)');
            if (!Array.isArray(eSlots) || eSlots.length > eMax || eSlots.some(p => p !== null && !(p?.id && p.heal >= 0)))
                throw new Error(`battle: 적 물약 칸 ${JSON.stringify(eSlots)} — [{id, heal} | null] 이고 칸 수 ${eMax} 이하여야 한다 (INTERFACE §2-6)`);
            if (eHp !== null && !(Number.isFinite(eHp) && eHp >= 0)) throw new Error(`battle: 적 potionHp ${eHp} — 0 이상 수여야 한다 (INTERFACE §2-6)`);
            enemyPot = { max: eMax, slots: eSlots.map(p => (p ? { id: p.id, heal: p.heal } : null)), left: eSlots.filter(Boolean).length, next: 0, readyAt: 0, line: eHp ?? B.potion_use_hp_pct, used: 0 };
        }
        // 명시한 편성은 출발 때 굳힌다. 명시한 적 편성이 없는 스테이지 전투는 라운드마다 적 카드를 전투가 고른다 (R629 · INTERFACE §2-6) —
        //   일반 라운드 = 장소 카드(나이트메어부터) · 정예 · 보스 라운드 = 자리 진형 카드(모든 난이도 · 아래 `enemyFormationOf`)
        const TAC = tacticTable(tactics);
        const autoEnemy = !encounter && tactics?.enemy == null;
        const stageCard = autoEnemy && (diffOf(difficulty)?.order ?? 0) >= B.stage_tactic_min_order
            ? STAGE_TACTICS.get(`${stage?.chapter}-${stage?.stage_num}`) ?? null : null;
        const fixedEnemy = TAC.enemy;
        let tacOn = TAC.party.size + TAC.enemy.size > 0;
        const tacOf = (side, rule) => TAC[side].get(rule) ?? null;
        // Capture the original rows before movement or summons. Each enemy wave has its own deployment.
        function formationAtDeployment(side, roster) {
            if (!roster.length || !TAC[side].size) return null;
            const front = roster.filter(u => (u.rank ?? 0) === 0);
            const back = roster.filter(u => (u.rank ?? 0) !== 0);
            let rules;
            if (!back.length) rules = ['desperate_charge', 'last_stand', 'pursuit', 'iron_line'];
            else if (!front.length) rules = ['open_order', 'focused_fire', 'rapid_deployment', 'volley'];
            else if (front.length === 2 && back.length === 1) rules = ['mutual_cover', 'crane_wing', 'field_medics', 'hammer_anvil'];
            else if (front.length === 1 && back.length === 2) rules = ['guardian', 'vanguard_barrier', 'aimed_fire'];
            else return null;
            for (const rule of rules) {
                const card = tacOf(side, rule);
                if (card) return { ...card, front, back };
            }
            return null;
        }
        /**
         * 정예 · 보스 라운드의 적 진형 카드 [2026-12-02 · 사용자 · R629 · INTERFACE §2-6 · §5-3] — 그 라운드에 선 적(`formationAtDeployment` 와 같은 명단)을
         *   전열 · 후열 수로 가르고 그 자리의 후보(`formationPool` · 행 순)에서 하나 · 굴림 = 그 라운드 씨앗의 `ENCOUNTER_STREAMS.tactic` 줄 1회(후보가 없으면 0회) ·
         *   **전투 rng 0** · 자리가 표 밖(전열 1 + 후열 1 등)이면 null
         */
        function enemyFormationOf(roster, n) {
            const front = roster.filter(u => (u.rank ?? 0) === 0).length, back = roster.length - front;
            const at = !roster.length ? null : !back ? 'front' : !front ? 'back'
                : front === 2 && back === 1 ? '2-1' : front === 1 && back === 2 ? '1-2' : null;
            const pool = at ? formationPool[at] : [];
            if (!pool.length) return null;
            return pool[Math.floor(makeRng(deriveSeed(roundSeedOf(n) ^ ENCOUNTER_STREAMS.tactic, 0))() * pool.length)];
        }
        const formationDamageMultiplier = (a, d) => {
            // 미룬 죽음(나태 T4 ③ · R634) — 미룬 동안 주는 데미지 = 평소 × 랭크 값 · 직격과 비직격(이 배수를 타는 피해)에 같이 · 아니면 1
            const dd = a && a.side !== d.side && a.t4Dd ? a.t4Dd.mult : 1;
            const card = a && a.side !== d.side && deployed[a.side];
            if (card?.rule === 'desperate_charge') return (1 + card.p1) * dd;
            if (card?.rule === 'focused_fire' && (d.rank ?? 0) === 0) return (1 + card.p1) * dd;
            return dd;
        };
        // Damage copied from an earlier hit (sharing, overflow, meteor burn) already includes its attacker's bonus.
        function formationDamage(a, d, dmg) {
            const mult = formationDamageMultiplier(a, d);
            return mult === 1 ? dmg : Math.round(dmg * mult);
        }
        // 몬스터 레벨 = **이번 런의 스테이지 레벨** [2026-09-14 · R87 · base_expedition_design §1-4] — 적 생성 · 장비 아이템 레벨 ·
        //   처치 XP · 적중이 전부 이 값 하나를 읽는다. 스폰의 굴림 횟수는 안 바꾸고, 전투 중 수열은 적중을 따라 갈린다 (INTERFACE §2 simulate)
        const stageLevel = level ?? stage.dlvl;
        // 한 라운드 단판 [2026-11-19 · R554 · endless_tower_design §0 — 무한의 탑 한 층] — `rules.round` 를 주면 그 스테이지의 그 종류 라운드 하나만 돈다(아래 `soloRound`) ·
        //   풀이 빈 칸(챕터보스 칸)은 그 장 일반몹 전체 · 안 주면 아래 세 줄이 종전 그대로다 (INTERFACE §2-6 `rules.round`)
        const solo = !encounter && rules?.round ? soloRound(stage, rules.round) : null;
        // 탐험 판의 손잡이 셋 [2026-11-26 · R590 · INTERFACE §2-6 `rules`] — `bossId` = 보스 라운드의 보스를 그 몬스터로(동굴 ???) ·
        //   `ruinsTrap` = 폐허 함정 효과 · `curseDiff` = 지정한 난이도의 장 디버프 · 몬스터 레벨·차림은 difficulty가 정한다.
        //   셋 다 안 주면 종전과 한 글자도 같다(곱 1 · 같은 칸 · 같은 단) · 틀리면 rng 를 쓰기 전에 던진다
        if (rules?.bossId != null && !data.monsters[rules.bossId]) throw new Error(`battle: rules.bossId '${rules.bossId}' — monster.csv 에 없다 (INTERFACE §2-6)`);
        if (rules?.dropMult != null && !(Number.isFinite(rules.dropMult) && rules.dropMult >= 0)) throw new Error(`battle: rules.dropMult '${rules.dropMult}' — 0 이상 수 (INTERFACE §2-6)`);
        const spawnFix = solo || rules?.bossId != null ? { ...(solo ?? {}), ...(rules?.bossId != null ? { bossId: rules.bossId } : {}) } : null;
        // 첫 원정 편성 [2026-12-01 · R623 · INTERFACE §2-6 `rules.openingSpawn` · §2-13] — 그 장소 표가 있으면 그 라운드만 표대로 세우고 쓰러질 몬스터에 표식 · 없으면 null 이라 종전 그대로
        const openingSpawn = !encounter && !solo && rules?.openingSpawn ? OPENING_SPAWN[spawnRuleKey(stage)] ?? null : null;
        const runDrop = rules?.dropMult ?? 1;
        const pool = encounter ? [] : solo ? solo.pool : stagePool(stage);
        const rounds = encounter || solo ? 1 : stageRounds(stage).length;
        // 잘못된 외부 시드는 난수를 소비하거나 전투를 열기 전에 거절한다. 0 도 유효한 uint32 씨앗이다.
        if (encounterSeeds !== null && (encounter || !Array.isArray(encounterSeeds) || encounterSeeds.length !== rounds
            || !Array.from(encounterSeeds).every(s => Number.isInteger(s) && s >= 0 && s <= 0xFFFFFFFF)))
            throw new Error('battle: encounterSeeds 는 스테이지 라운드 수와 같은 길이의 uint32 배열이어야 한다');
        const suppliedSeeds = encounterSeeds?.slice() ?? null;   // 호출자가 뒤에 배열을 고쳐도 진행 중인 판은 불변
        // 장부 없는 시뮬 · 동굴은 기존처럼 런의 첫 굴림으로 만남 루트를 만든다. 외부 시드를 받은 원정은 전투 줄을 소비하지 않는다.
        const encounterRoot = suppliedSeeds ? null : Math.floor(rng() * 4294967296);
        const roundSeedOf = n => suppliedSeeds ? suppliedSeeds[n - 1] : deriveSeed(encounterRoot, n);
        // 시작 순서 줄 [2026-11-16 · R515 · INTERFACE §5-3] — 라운드마다 하나(그 라운드 씨앗에서 판다 · 전투 rng 를 안 민다). 파티(첫 라운드) → 그 라운드에 서는 적 → 불러낸 무리가 차례로 쓴다
        let orderRng = null, orderRound = 0;
        const orderRngFor = n => {
            if (orderRound !== n) { orderRng = makeRng(deriveSeed(roundSeedOf(n) ^ ENCOUNTER_STREAMS.order, 0)); orderRound = n; }
            return orderRng;
        };

        // 파티 유닛 — 몬스터와 **같은 생성자**를 지난다 (§8-1). 자리가 정하는 것만 extra 로 얹는다
        const party = partyUnits.map((p, i) => makeUnit('party', penalized(p.combat, resPen), {
            key: `p${i}`, uid: p.uid, group: p.group,
            stats: p.stats ?? null,      // 기본 능력치 — 스킬 계수가 시전 순간 읽는다 (skill.js scaleDef · 2026-09-10)
            rank: p.rank ?? 0,           // 진형 — 편성이 정한 자리 (state.formationState · 배치가 없으면 전열)
            // 첫 차례를 살짝 엇갈리게 — 동시 발동 시각 차이만 준다. 빈 게이지 한 바퀴 **뒤에** 얹는다 (R200 · INTERFACE §5-3)
            next: p.combat.action_period + i * 0.3, fillAt: i * 0.3,
            reactions: p.reactions ?? [],   // ⚠ 싣는 소비자가 아직 없다 — 마스터리 T3 자리
            // ~~`potionReadyAt` 제 물약 쿨~~ — 2026-11-02 R427 로 파티 하나가 됐다(아래 `drinkPotions` 의 런 변수)
            // 칸 순서 = 출처 자리(영웅이 정한 시작 순서가 있으면 그 순서 — `activesFor`). 아래 `readyCools`(전투 시작 = 첫 라운드)가 준비된 채로 세우고
            //   `startRanks` 가 시작 순서를 단다 [2026-11-16 · R515 · battle_design §5 · §6 — ~~쿨 한 바퀴부터 · 동시 준비는 칸 순서~~ R427]
            //   든 무기가 안 맞는 칸(무기가 필요한 스킬 · 출처 무관)은 꺼진 채 선다 — 멈춘 쿨 0 (R187 · R204 · `slotOf`)
            startOrder: p.startOrder ?? 'random',   // 시작 순서 — `fixed`(영웅이 정했다) · `random`(판마다 섞는다) · `buffFirst`(버프 · 디버프 먼저) · 입력이 정한다(R515)
            actives: (fits => (SK ? p.actives ?? [] : []).map(a => {
                const def = SK.resolve(a);
                if (!def) throw new Error(`battle: 알 수 없는 스킬 ${a?.id ?? a}`);
                return slotOf(a, def, fits, 0);
            }))(fitterOf(p.weaponGroup)),
        }));
        const deployed = { party: formationAtDeployment('party', party), enemy: null };
        const lastStandUsed = { party: false, enemy: false };
        /*
         * 전투 시작 시 행동 게이지 +% [2026-10-21 · 사용자 · R303 · item_design §1 「10-21 방어구 개정」 — 가죽 신발 특성 · battle_design §6] —
         *   빈 채로 출발하는 게이지(R200)를 그 비율만큼 채운 채 세운다: 남은 시간(`next`)을 `값 × 주기` 만큼 당기고, 재생기가 보는 시작 시각(`fillAt`)도 같이 당긴다.
         *   **상한은 한 바퀴 직전까지**(사용자 10-21) — 남은 시간이 한 틱 아래로는 안 줄어 시작과 동시에 행동하지 않는다 · 마법 무기는 다음 칸이 차는 게이지에 같다.
         *   부르는 자리 — 파티: 전투 시작(여기) + 원정은 라운드가 바뀔 때마다(`beginRound` · 차 있던 게이지에 더한다) / 적: 등장한 라운드에 한 번(`beginRound`).
         *   결투장은 한 판이 한 라운드라 시작 한 번이다. 당긴 초를 돌려준다 · rng 0
         */
        const primeGauge = (u, g = u.fx?.startGauge ?? 0) => {
            if (!(g > 0) || u.hp <= 0 || u.summon) return 0;
            const shift = Math.min(g * u.period, u.next - TICK);
            if (!(shift > 0)) return 0;
            u.next -= shift;
            u.fillAt -= shift;
            return shift;
        };
        for (const p of party) primeGauge(p);
        /*
         * 오오라 — **쿨 없이 상시이고 행동을 안 먹는다** (skill_design §1-5). 그래서 액티브 칸에서 빼고
         *   전투 시작에 `until: Infinity` 창으로 건다: 창 만료가 영원히 안 걸리므로 상시가 되고,
         *   `pickReady` 가 안 보므로 차례를 안 먹는다.
         * **한 번에 하나만** — 켤 것을 고르는 화면이 없어 **칸 순서 첫 오오라**를 켠다 (⚠ 임시 · SCREEN_DESIGN 미작성).
         * ⚠ 파티원이 각자 다른 오오라를 들면 파티에 둘이 겹친다 — 「하나만」이 지금은 **시전자 단위**다 (기획 §7).
         */
        // **적도 같은 규칙이다** [2026-09-11 · R79] — 몬스터가 스킬 칸을 갖게 되어 오오라를 들 수 있다(기사 무기를 낀 정예 · 기사 고유).
        //   그래서 이 루프를 배열 하나를 받는 함수로 두고 파티는 여기서 한 번, 적은 **라운드마다** `beginRound` 가 부른다.
        //   안 빼면 오오라가 쿨 0 액티브가 되어 **매 차례 시전만 반복**한다. rng 를 안 쓴다
        // **보이게 한다** [2026-09-15 · R98 · SCREEN_DESIGN §4-2 · ADR-0127] — 창은 전투를 위해 여기서 걸고, 화면에 줄 것은 따로 남긴다:
        //   ① 칸 표시 — 빼기 **전** 칸 순서(`slotIds`)와 켠 오오라(`auraOn`)를 유닛에 남긴다(`slotView` 가 읽는다 · 전투는 안 읽는다)
        //   ② 창 이벤트 — 반환값(`buff` 이벤트 모양 · `t` 없음)을 부르는 쪽이 **다음 `round` 이벤트 바로 뒤**에 낸다(`auraQueue`).
        //      `round` 가 라운드의 첫 이벤트라는 순서 보장(INTERFACE §2-6 ②)을 지키고, 적 카드는 `round` 가 와야 재생기에 선다
        const applyAuras = side => {
            const applied = [];
            for (const p of side) {
                // 늘 켜짐(`passive` — 불씨 · 썬더 스트라이크 · 재장전 · 2026-11-13 R471)도 오오라처럼 칸에서 빠져 상시 창으로 선다 — 「한 번에 하나」는 안 탄다(전부 켠다)
                if (!p.actives.some(a => a.def.cast === 'aura' || a.def.cast === 'passive')) continue;
                // **꺼진 오오라는 안 켠다** [2026-09-29 · R187] — 무기가 안 맞는 칸(`off`)이다 — 오오라는 걸린 효과만 걸어 지금은 무기를 안 보므로(R204) 꺼질 일이 없다. 칸에서 빼는 것은 켜진 오오라와 같다
                const aura = p.actives.find(a => a.def.cast === 'aura' && !a.off) ?? null;
                p.slotIds = p.actives.map(a => a.id);
                p.slotUps = p.actives.map(a => a.def.up ?? 0);   // 그 칸들의 레벨 — 빼기 전 칸 순서 그대로 (R302 · `slotView` 가 읽는다)
                p.auraOn = aura?.id ?? null;
                p.aura = aura;   // 켠 오오라 칸 — 칸에서 빠지므로 따로 든다. 쓰러졌다 되살아나거나 같은 창을 나눠 쓰던 시전자가 쓰러지면 이것으로 다시 건다 (R287)
                p.passives = p.actives.filter(a => a.def.cast === 'passive' && !a.off);   // 늘 켜진 칸 — 되살아나면 이것으로 다시 건다 (R471)
                p.actives = p.actives.filter(a => a.def.cast !== 'aura' && a.def.cast !== 'passive');
                if (aura) castAura(p, side, applied);
                for (const a of p.passives) castStanding(p, a.def, applied);
            }
            for (const p of side) refreshDerived(p);
            return applied;
        };
        /**
         * 오오라 하나를 건다 — 세기도 **시전자 능력치로 민 값**이다(걸 때 한 번 · skill.js scaleDef · 2026-09-10).
         *   **`apply` 줄마다** 창 하나 — 창은 그 줄이 거는 걸린 효과(`stat` · `element`)이고 값은 계수 민 값이다.
         *   창 열쇠 = 걸린 효과 id · 창이 오오라 id(`s`)를 든다 — 이벤트의 `s` 는 오오라 id 그대로 (2026-09-24 · R151 · 줄 여럿).
         *   대상은 자기 아니면 **편 배열 전체**(쓰러진 유닛 포함 — 갈아입기가 `applyAuras` 를 다시 부른다) 둘뿐이다 — 로드가 `self` · `party` 만 받는다(skill.js).
         *   `applied` 에 `buff` 이벤트 모양(`t` 없음)을 쌓는다 · 파생값은 부르는 쪽이 다시 쓴다 · rng 0
         */
        function castAura(p, side, applied) {
            for (const x of SK.scaleDef(p.aura.def, p.stats, p.fx?.skillTags).effects) {
                if (x.effect !== 'apply') continue;
                const targets = x.target === 'self' ? [p] : rules?.partyScope && p.side === 'party' ? side.filter(u => u.group === p.group) : side;
                for (const tgt of targets) {
                    // 공세 오오라 장치(2026-11-14 R471 · advance_tree_draft §5) — 받는 아군마다 값 배수 · 칸 +n · 한 발 더 · 다른 오오라는 그대로
                    const ox = p.aura.id === 'kni_offenseaura' ? offenseOf(p, tgt, x) : null;
                    const v = ox ? x.value * ox.m : x.value;
                    // 같은 오오라 둘 — **센 쪽 하나** [2026-11-17 사용자 · R246 · skill_design §1-6] — 다른 시전자가 켠 같은 효과의 창이 더 세면 덮지 않는다(값의 크기 ·
                    //   같으면 종전대로 덮는다). 그 시전자가 쓰러지거나 갈아입어 창이 걷히면 `dropAuras` · 갈아입기가 남은 시전자의 오오라를 다시 걸어 다음으로 센 것이 선다 · rng 0
                    const held = tgt.buffs[x.status];
                    if (held && held.until === Infinity && !held.quiet && held.by !== p.key && Math.abs(held.v) > Math.abs(v)) continue;
                    tgt.buffs[x.status] = { stat: x.stat, v, until: Infinity, element: x.element ?? null, by: p.key, s: p.aura.id, roundEnd: x.roundEnd,
                        ...(x.tagDamage ? { tagDmg: x.tagDamage } : {}),   // 오오라 피해(홀리 파이어)의 반지 태그 데미지 — `pulseTick` 이 읽는다 (2026-11-13 R462)
                        ...(ox?.chargeAdd ? { chargeAdd: ox.chargeAdd } : {}), ...(ox?.dshot ? { dshot: ox.dshot } : {}) };
                    applied.push({ e: 'buff', u: tgt.key, s: p.aura.id, stat: x.stat, v, until: null });
                }
            }
        }
        /**
         * 늘 켜짐 하나를 건다 [2026-11-13 · R471] — `castAura` 와 같은 모양의 상시 창(`until: Infinity` · `by` = 자기)을 **자기에게만**(줄 대상 `self` · `party` 모두 자기 —
         *   늘 켜진 스킬은 주인의 표식이다 · 읽는 쪽이 `by` 로 주인을 안다). 창의 장치 값(`tf` · `ta` — 스킬 줄)도 함께 싣는다 · rng 0
         */
        function castStanding(p, def, applied) {
            for (const x of SK.scaleDef(def, p.stats, p.fx?.skillTags).effects) {
                if (x.effect !== 'apply') continue;
                p.buffs[x.status] = { stat: x.stat, v: x.value, until: Infinity, element: x.element ?? null, by: p.key, s: def.id, roundEnd: x.roundEnd, tf: def.tf ?? {}, ta: def.ta ?? {} };
                applied.push({ e: 'buff', u: p.key, s: def.id, stat: x.stat, v: x.value, until: null });
            }
        }
        // 오오라 창 이벤트의 대기열 — 파티 것(전투 시작 · 갈아입기)이 쌓였다가 다음 `round` 바로 뒤에 나간다 (R98)
        const auraQueue = applyAuras(party);

        // 파티 합 → 체감 [2026-10-05 · 사용자 확정 · INTERFACE §2-6 「파티 골드 · 드랍 · 매직 배율」 — ~~파티 평균~~(09-11) 대체] — **라운드 경계에서 다시 잰다**(갈아입기 · R89).
        //   영웅마다 제 몫을 더하고 파티 단위 출처(도감 · 전술 · 신단 — 전원에게 같은 값)는 **한 번만**(최댓값) 더한 뒤 `s × K ÷ (s + K)` 로 체감시킨다.
        //   소환물은 안 센다(경계에는 벽이 아직 서 있을 수 있다 · 전투 시작에는 없다) · rng 0
        const partySum = (k, pk) => {
            const list = party.filter(p => !p.summon);
            return list.reduce((s, p) => s + (p[k] ?? 0), 0) + Math.max(0, ...list.map(p => p.findParty?.[pk] ?? 0));
        };
        const diminish = (s, K) => (s > 0 ? s * K / (s + K) : s);
        let goldMult, dropMult, magicFind;
        const measureParty = () => {
            goldMult = 1 + diminish(partySum('goldFind', 'gold'), B.party_gold_find_k);      // 셋 다 비율 (R111)
            dropMult = 1 + diminish(partySum('itemFind', 'item'), B.party_item_find_k);
            // 매직아이템 획득확률 — 드롭의 레어 가중치에 곱한다 (item_design §1 「무기 옵션」 · R78)
            magicFind = diminish(partySum('magicFind', 'magic'), B.party_magic_find_k);
        };
        measureParty();
        // 무기 옵션 타격 시 창의 길이 (R78) — 전투 시작에 한 번 묶는다
        // 타격 시 창 길이 — `weaponOnHit` 가 읽는다 · 겹(방어력 · 원소 저항 감소)은 상한이 없다(2026-11-12 사용자 「일단 겹 제한 두지 말고」 — `weapon_def_down_stack_max` 는 가이디드 애로우 깎기만 읽는다)
        const windowSec = { def: B.weapon_def_down_sec, res: B.weapon_res_down_sec, atk: B.weapon_atk_down_sec };

        /** 칸 표시값 [2026-09-15 · R98 · INTERFACE §2-6] — 칸 순서 그대로의 스킬 id(`actives`)와 첫 준비 시각(`ready`) · 칸 레벨(`up` — R302).
         *  오오라도 제 칸에 선다: 켜진 오오라 `0`(쿨이 없다) · 안 켜진 오오라 `null`. 결과 `party[]` · `round` · `refit` 이 같이 쓴다 · 전투는 안 읽는다 */
        const slotView = u => {
            const ids = u.slotIds ?? u.actives.map(a => a.id);
            // **칸마다** 준비 시각 — 같은 스킬이 두 칸에 앉으면 앞 칸부터 하나씩 짝짓는다(id 로 묶으면 두 칸이 한 값으로 합쳐진다 · R130).
            //   칸에 없는 id 는 오오라다(전투 시작에 칸에서 뺐다) — 켜진 것 0 · 안 켜진 것 null
            const left = u.actives.slice();
            //   꺼진 칸(무기가 안 맞는 칸 · R187 · R204)은 안 켜진 오오라와 같은 `null` — 재생기가 「안 도는 칸」으로 그린다
            const ready = ids.map(id => {
                const i = left.findIndex(a => a.id === id);
                if (i >= 0) {
                    const a = left.splice(i, 1)[0];
                    return a.off ? null : r1(a.readyAt);
                }
                return id === u.auraOn ? 0 : null;
            });
            // 칸 레벨 [2026-10-21 · R302 · ADR-0701] — 쌓은 단계(`skill.resolve` 가 정의에 얹은 `def.up` · 칸 순서 · 오오라 칸도 제 자리).
            //   **오른 칸이 하나라도 있을 때만** 단다 — 안 오른 유닛의 기록은 그대로다. 몬스터도 낀 장비의 특정 스킬 +n 이 고유 · 2칸을 올리면 단다(R225) —
            //   `round` 적은 타임라인 안이라 그런 판은 골든 지문(`tl`)이 바뀐다(승패 · 보상은 그대로). 재생기의 `Lv.n` 과 관전 스킬 설명창 숫자가 읽는다 · 전투는 안 읽는다 · rng 0
            const ups = u.slotUps ?? u.actives.map(a => a.def.up ?? 0);
            return ups.some(n => n > 0) ? { actives: ids, ready, up: ups } : { actives: ids, ready };
        };
        /**
         * 적 하나의 표시값 — `round` 의 `enemies` 와 `call` 의 `units` 가 **같은 모양**을 쓴다 (INTERFACE §2-6 · 불러내기 2026-09-18).
         * 표시값 [2026-09-11 · R79 후속] — 재생기가 적 카드의 스킬 칸(`actives` = id · 칸 순서 = 출처 자리)과
         *   그 툴팁 문장(피해·회복량 · 스킬 계수)을 그린다. `out.party[]` 의 같은 이름 필드와 같은 모양이고 전투에는 안 쓰인다.
         *   ⚠ 파티 쪽과 달리 **타임라인 안**이라 골든 지문(`tl`)에 걸린다 — 키 순서도 지문이다 · rng 는 0
         */
        const enemyView = e => ({
            ...(e.hero ? { hero: e.hero, rank: e.rank } : {}),
            key: e.key, monsterId: e.monsterId, grade: e.grade, sin: e.sin ?? null,
            traits: e.traits ?? null,
            hpMax: e.hpMax, period: e.period,
            fillAt: r1(e.fillAt),   // 첫 게이지가 차기 시작하는 시각 — 빈 채로 출발한다 (R200 · INTERFACE §2-6)
            atkMin: e.atkMin, atkMax: e.atkMax, matkMin: e.matkMin, matkMax: e.matkMax, atkType: e.atkType, noBasic: e.noBasic,   // noBasic = 행동 게이지 색 (마법 무기 — R198 · SCREEN_DESIGN §4-2 · ADR-0476)
            stats: e.stats ? { ...e.stats } : null,
            ...slotView(e),   // 칸 순서의 스킬 id + 첫 준비 시각 — 재생기가 쿨 칸을 덮인 채로 세운다 (R89 · 오오라 칸 R98)
            sheet: { ...e.sheet },   // 세부 능력치 복사본 — 유닛 툴팁이 Alt 로 편다 (R94 · SCREEN_DESIGN §2 · 전투는 안 읽는다)
            // 입고 있는 한 벌 — 유닛 툴팁의 첫 장(장비 3×3)이 읽는다 [2026-09-21 · R119 · SCREEN_DESIGN §2 · ADR-0183].
            //   `rollGear` 가 낸 그 아이템들이고(처치 드롭이 이 중 하나로 나간다 · §5-2) 얕은 복사만 한다 — `sheet` 와 같은 취급이다(표시값 · 전투는 안 읽는다 · rng 0)
            gear: (e.gear ?? []).map(it => ({ ...it })),
        });
        // 파티 칸 쿨 — 전투 시작(0 · 스테이지를 여는 시각)에 **준비된 채** [2026-11-16 · R515 · battle_design §6 — ~~0 부터 한 바퀴~~ R427]. 오오라를 뺀 뒤의 칸이다 ·
        //   결과 `party[].ready` 가 이 값을 싣는다(아래) · 둘째 라운드부터는 남은 쿨을 잇는다(R429) · 시작 순서는 첫 라운드의 시작 순서 줄(전투 rng 0)
        for (const p of party) { readyCools(p, 0); startRanks(p, orderRngFor(1)); }
        const timeline = [];
        const out = {
            won: false, reason: null, durationSec: 0,
            // atkMin·atkMax·matkMin·matkMax·atkType 은 **툴팁이 읽는 표시값**이다(범위 R90) (SCREEN_DESIGN §4-2) — 재생기가 스킬 문장의 피해·회복량을 조립한다.
            // stats 는 기본 능력치의 **복사본**이다(설명창이 스킬 계수를 풀어 쓴다 · 2026-09-10). ~~정산(grantXp)이 전투 뒤에 능력치를 올린다~~ —
            // 09-14 로 레벨업이 능력치를 안 올려(R83) 복사의 원래 이유는 사라졌다.
            // 전투에는 안 쓰이고 타임라인에도 안 들어가므로 rng·골든 지문과 무관하다
            // noBasic 은 행동 게이지 색이다(마법 무기 = 파랑 · R198 · SCREEN_DESIGN §4-2 · ADR-0476)
            // fillAt = 첫 게이지가 차기 시작하는 시각 — 게이지가 빈 채로 출발한다 (R200)
            party: party.map(p => ({ key: p.key, uid: p.uid, hpMax: p.hpMax, period: p.period, fillAt: r1(p.fillAt),
                atkMin: p.atkMin, atkMax: p.atkMax, matkMin: p.matkMin, matkMax: p.matkMax, atkType: p.atkType, noBasic: p.noBasic, stats: p.stats ? { ...p.stats } : null,
                ...slotView(p) })),   // 칸 순서의 스킬 id + 첫 준비 시각 — 재생기가 쿨 칸을 덮인 채로 세운다 (R89 · 오오라 칸 R98)
            // 보상 칸(xpTotal · gold · kills · drops)은 **이긴 라운드의 몫만** 센다 — 처치 순간에는 라운드 몫(`loot`)에 모았다가 이기면 옮긴다 (R89)
            // killGrades = kills 를 처치 순간의 등급으로 가른 것 `{monsterId: {grade: n}}` — 의뢰 「정예 · 보스 n마리」가 읽는다 (R153 · 세는 것뿐이라 rng 0)
            // books = 떨어진 스킬북의 스킬 id — 처치당 1개를 장비와 나눠 쓴다(onKill · 2026-09-29 R179 · 2026-11-15 R504 ~~blueprints 스킬 도안~~) · drops 와 같이 이긴 라운드의 몫만
            // ~~materials 처치 재료~~ — 2026-10-29 R373 삭제(처치마다 굴림 둘이 빠져 같은 시드의 수열이 갈렸다 · INTERFACE §5-2)
            timeline, xpTotal: 0, gold: 0, kills: {}, killGrades: {}, drops: [], books: [], downed: [],
            // seen = 전장에 선 몬스터 id — 처음 선 차례 · 겹치지 않는다 · **이긴 라운드만이 아니다**(연 순간 든다) · 적 영웅 · 소환물은 안 센다 ·
            //   state 가 걸음마다 도감의 본 몬스터(`codexSeen`)로 옮긴다 (2026-12-02 · R633 · ADR-1504 · 세는 것뿐이라 rng 0 · 타임라인 밖)
            seen: [],
            roundsCleared: 0, rounds: [], casts: {},
            // 빗나감 집계 — 레벨 부족의 전용 신호라 리포트에 따로 낸다 (§9-4·§9-8). 세는 것뿐이라 rng 소비 없음
            strikes: { party: { n: 0, miss: 0 }, enemy: { n: 0, miss: 0 } },
            // 기여 집계 — 영웅별 가한/받은 피해와 처치 수. 리포트가 「누가 얼마나 했나」를 그린다 (SCREEN_DESIGN §4-3).
            // 아래 `contrib` 맵이 세고 전투가 끝나면 여기로 옮긴다. **rng 를 안 쓰고 타임라인에도 안 들어간다** —
            // 세는 것뿐이라 전투 결과도 골든 수열도 안 건드린다 (`strikes` 와 같은 취급)
            contrib: [],
            // 진 런 · 시간 초과의 사실 — 쓰러진 순서 · 남은 적 · 레벨 차 (`finish` 가 클리어가 아니면 채운다 · 리포트 「왜 졌나」 · ADR-0623). 세는 것뿐이라 rng 0
            fall: null,
            // 이 런의 물약 칸 [2026-09-15 · R103 · 모양 R104 · 빈 칸 R124] — 재생기가 칸의 첫 상태를 그린다: `max` = 칸 수 · `slots` = 받은 칸 그대로(자리 순 · `null` = 빈 칸 · 목록 뒤도 빈 채 출발) ·
            //   `used` = 마신 수(`potion` 이벤트 수와 같다). 물약 없는 런도 칸은 선다(`slots: []`)
            potion: { max: slotMax, slots: potionSlots.map(p => (p ? { id: p.id, heal: p.heal } : null)), used: 0 },
            // 적 쪽 물약 칸 [2026-11-13 · R460] — `enemyPotion` 을 받은 런에만 선다(`potion` 과 같은 모양)
            ...(enemyPot ? { enemyPotion: { max: enemyPot.max, slots: enemyPot.slots.map(p => (p ? { ...p } : null)), used: 0 } } : {}),
        };

        /* 기여 — **전투 시작 시점의 파티 전원**으로 자리를 미리 잡는다. 0 인 영웅도 줄이 서야
           「안 나갔다」와 「못 때렸다」가 갈린다 (SCREEN_DESIGN §4-3).
           ⚠ **소환물은 안 센다** — 행동하지 않아 가한 피해가 없고(`next: Infinity`), 얼음 벽이 맞은 것을
              주인이 맞은 것으로 적으면 「받은 피해」가 그 영웅의 사실이 아니게 된다 (skill_design §12-6) */
        /** 도감의 본 몬스터 — 전장에 선 몬스터를 `out.seen` 에 한 번씩(처음 선 차례) · 적 영웅 · 소환물 · id 없는 유닛은 건너뛴다 (R633 · rng 0) */
        const see = u => {
            if (u.hero || u.summon || u.monsterId == null || out.seen.includes(u.monsterId)) return;
            out.seen.push(u.monsterId);
        };
        const contrib = new Map(party.map(p => [p.uid, { uid: p.uid, dealt: 0, taken: 0, kills: 0 }]));
        const credit = u => (u.side === 'party' && !u.summon) ? (contrib.get(u.uid) ?? null) : null;
        /** 지금까지의 기여 — 정수로 낸다(리포트가 그대로 찍는 값이고, 부동소수 꼬리는 이식 대조에서 잡음이 된다) */
        const contribNow = () => [...contrib.values()].map(c => ({ ...c, dealt: Math.round(c.dealt), taken: Math.round(c.taken) }));
        /* 쓰러짐 기록 — 진 런 리포트의 「언제 · 무엇에 · 얼마나」 [2026-10-14 · SCREEN_DESIGN §4-3 · ADR-0623] — 영웅마다 받은 피해를 **때린 몬스터 id 별로** 모으고
           쓰러지는 순간 가장 많이 때린 몬스터와 그 몫을 적는다(마지막 일격이 아니다). 세는 것뿐이라 rng 0 · 타임라인 무관 — 기여와 같은 취급 · 소환물은 안 센다 */
        const takenFrom = new Map();   // uid → Map(monsterId → 받은 피해)
        const noteTaken = (d, src, dmg) => {
            if (!credit(d) || !src?.monsterId) return;
            const m = takenFrom.get(d.uid) ?? new Map();
            takenFrom.set(d.uid, m);
            m.set(src.monsterId, (m.get(src.monsterId) ?? 0) + dmg);
        };
        const falls = [];
        const noteFall = u => {
            let by = null, top = 0, sum = 0;
            for (const [id, v] of takenFrom.get(u.uid) ?? []) { sum += v; if (v > top) { top = v; by = id; } }
            falls.push({ uid: u.uid, t: r1(t), round, by, dmg: Math.round(top), taken: Math.round(sum) });
        };

        /* 라운드 몫 — 처치의 보상은 여기에 모았다가 라운드를 이기면 결과로 옮긴다(`bank`). 진 라운드의 몫은 버린다.
           장비 · 책 목록은 몬스터가 뽑힌 자리 순으로 묶어 처치 순서가 지급 순서나 아이템 uid 를 바꾸지 않게 한다. */
        // xpByLevel = xp 를 **몬스터 레벨**로 가른 것 `{lvl: xp}` — 정산이 영웅마다 레벨 차 감쇠를 건다 (2026-09-30 · hero_design §5 · 세는 것뿐이라 rng 0)
        // ~~skillKills 스킬 도감의 처치 수~~ — 2026-10-20 삭제(R293 · 세는 것뿐이라 rng 0 이었다)
        const newLoot = () => ({ xp: 0, xpByLevel: {}, gold: 0, kills: {}, killGrades: {}, drops: [], books: [] });
        let loot = newLoot();
        let goldRaw = 0;                                 // 이긴 라운드 처치 골드의 소수 합 — 반올림은 `bank` (R599)
        let rewardCards = [];
        const bank = () => {
            for (const c of rewardCards.sort((a, b) => a.no - b.no)) {
                if (c.drop) loot.drops.push(c.drop);
                else loot.books.push(c.book);
            }
            out.xpTotal += loot.xp;
            // 처치 골드는 **판(런) 합에 한 번** 반올림한다 [2026-11-27 · R599 · PLAN_gold_curve D4] — 처치당 3 G 에서 처치마다(라운드마다도 — 적이 둘셋이다) 자르면 골드 획득 +5% 가 0 이 된다.
            //   처치는 소수 그대로 모으고(`goldRaw` — 이긴 라운드만) 라운드 몫 = 「지금까지 판 합의 반올림 − 앞서 준 것」 · 판 전체 = round(합) · 라운드 몫은 정수 · 음수가 안 된다 ·
            //   요약(`summary`)도 이 정수를 싣는다 · rng 0
            const paid = Math.round(goldRaw);
            goldRaw += loot.gold;
            loot.gold = Math.round(goldRaw) - paid;
            out.gold += loot.gold;
            for (const [id, n] of Object.entries(loot.kills)) out.kills[id] = (out.kills[id] ?? 0) + n;
            for (const [id, byGrade] of Object.entries(loot.killGrades)) {
                const to = (out.killGrades[id] ??= {});
                for (const [g, n] of Object.entries(byGrade)) to[g] = (to[g] ?? 0) + n;
            }
            out.drops.push(...loot.drops);
            out.books.push(...loot.books);
        };

        let t = 0, round = 1;
        // 이 라운드가 열린 시각 — 나태 T2 겹(`tick`)이 여기서부터 잰다 [2026-10-05 · skill_design §3-2]. `beginRound` 가 쓴다
        let roundAt = 0;
        // 장 디버프 [2026-10-28 · R366 · base_expedition_design §1-4] — 이 칸 · 이 단의 한 줄(`debuffOf` · 결투장은 없다)이 런 내내 같다 —
        //   분노 · 폭식 = 직격(`strikeOnce`) · 탐욕 = 영웅의 받는 회복(`curseCut` → `ATTRS`) · 시기 · 나태 = 간격마다 거는 창(`curseCast`) · rng 0
        let curse = !encounter && rules?.ruinsTrap ? ruinsTrapOf(stageId) : null;
        /* @include hell */
        if (!encounter && !rules?.ruinsTrap) curse = debuffOf(stageId, rules?.curseDiff ?? difficulty);
        /* @end */
        // 다음에 걸 시각 — 라운드를 열면 그 시각부터 간격마다(`beginRound`) · 거는 효과가 아니면 null
        let curseAt = null;
        // 거는 쪽 — 시전자가 없다(기여 · 처치 몫 없음) · 영웅의 「상대 편」이라 받는 쪽 시간 감소 · 매력이 줄인다
        const CURSE_SRC = { key: 'curse', side: 'enemy' };
        /** 몬스터가 때린 직격에서 맞는 영웅이 더 받는 비율 — 분노 = 값 · 폭식 = 라운드를 연 뒤 지난 초 × 값(상한) · 그 밖 0 */
        const curseTaken = () => curse?.effect === 'taken_pct' ? curse.value
            : curse?.effect === 'feast' ? Math.min(curse.cap, curse.value * (t - roundAt)) : 0;
        /** 시기 · 나태 — 살아 있는 영웅 전원에게 중독(초당 = 그 영웅 최대 HP × 값) · 결빙(행동 속도 = 값)을 그 시간만큼 건다 */
        const curseCast = () => {
            for (const u of party) {
                if (u.hp <= 0 || u.summon) continue;
                rt.applyStatus(CURSE_SRC, u, curse.effect === 'poison'
                    ? { status: 'curse_poison', stat: 'poison', value: curse.value, dps: u.hpMax * curse.value, dur: curse.durationSec, ailment: 'poison' }
                    : { status: 'curse_freeze', stat: 'period_pct', value: curse.value, dur: curse.durationSec, ailment: 'freeze' }, t);
            }
        };
        // 탐욕 — 받는 회복 감소를 영웅 유닛에 싣는다(갈아입어도 잇는다 — `REFIT_FIELDS` 밖) · 창이 없는 지금 값도 `ATTRS` 의 받는 회복과 같은 식으로 바로 쓴다
        if (curse?.effect === 'heal_cut') for (const u of party) {
            if (u.recvBase === undefined) continue;
            u.curseCut = curse.value;
            u.recv = (1 + u.recvBase) * (1 - curse.value) - 1;
        }
        // 적 배열은 라운드마다 **갈아 끼운다** — 런타임이 속성으로 읽어야 옛 라운드를 가리키지 않는다 (skill_runtime @param units)
        //   `codexRound` = 도감 Lv2 의 「그 종족이 나온 라운드 동안」 몫 `{speed, buff, regen, heal}` 또는 null — `beginRound` 가 쓰고 런타임(버프 시간 · 회복)도 읽는다 (R314)
        const units = { party, enemies: [], codexRound: null };
        let roundLog = null;
        const alive = list => list.filter(u => u.hp > 0);
        let openingTurn = rules?.openingBasic ? 'basic' : null;
        // 첫 원정의 첫 행동 [ADR-1453 · 개정 2026-12-01 · R623 · ADR-1496] — 한 유닛이 먼저 행동하고 나머지는 그 행동까지 기다린다(게이지 · 칸은 찬다).
        //   주인 = 첫 원정 편성의 `opener`(1-1 고블린 전사) · 없으면 우리 전열을 칠 수 있는 적 중 가장 먼저 차는 쪽(그런 적이 없을 때만 아군) ·
        //   그 행동은 평소 차례(`rt.act` — 준비된 스킬이 있으면 그 스킬)다 · ~~기본 공격 강제 → 둘째 행동 = 아군 스킬~~(ADR-1453)
        function openingActor(combatants) {
            const lead = openingSpawn?.opener != null ? units.enemies.find(u => u.hp > 0 && u.monsterId === openingSpawn.opener) : null;
            if (lead) return lead;
            let candidates = combatants.filter(u => u.hp > 0 && !u.noBasic);
            const withFront = candidates.filter(u => rt.foesOf(u).some(d => d.hp > 0 && d.rank === 0));
            if (withFront.length) candidates = withFront;
            const foes = candidates.filter(u => units.enemies.includes(u));
            if (foes.length) candidates = foes;
            return candidates.reduce((first, u) => !first || u.next < first.next ? u : first, null);
        }
        const hooks = createHooks();
        // 액티브 실행은 런타임 몫 — 전투 하나마다 새로 만든다(모듈 전역 상태 없음)
        // 소환 유닛 키 — `p0`(파티) · `e0`(적) 과 겹치지 않는 `s0` 대역. 전투 하나 안에서만 센다
        let summonSeq = 0;
        const rt = createSkillRuntime({
            SK, B, rng, timeline, out, units, partyScope: rules?.partyScope,
            strikeOnce, pickTarget, r1, EPS, hooks,
            makeSummon: (caster, def) => Object.assign(applyTacticCurse(makeSummon(caster, def, `s${summonSeq++}`)), { group: caster.group }),
            callBand: (caster, at) => callBand(caster, at),   // 불러내기 — 무리를 세우는 것은 적 배열 · 오오라 · 보상 표식을 아는 이쪽이다 (2026-09-18)
            // 비직격 고정 피해 한 대상 — 기여표와 전투불능을 아는 이쪽이다 (하는 일 `fixed` · 2026-09-24 R151 — ~~`blast` 전용 함수~~)
            dealIndirect: (a, d, dmg, s) => dealIndirect(a, d, dmg, s),
            // 스턴 — 행동 예약 · 스킬 칸을 아는 이쪽이 민다. 민 쿨 초를 돌려준다 (2026-09-28 · R178 · battle_design §2-7)
            stun: (u, end) => stun(u, end),
            // 스턴 풀기 — 지우기(정화)가 스턴 창을 걷을 때 남은 스턴만큼 행동 예약을 당긴다(쿨은 그대로 · 2026-11-13 R471)
            unstun: u => { const left = (u.stunUntil ?? 0) - t; if (left > 0) { u.stunUntil = t; u.next = Math.max(u.stagUntil > t ? u.stagUntil - t : 0, u.next - left); } },
            // 파리 떼 여닫기 — 판 크기 · HP · 타임라인을 아는 이쪽이다 (스웜 · 2026-10-29 R380 · 아래 `swarmOpen`)
            swarmOpen: (u, x, ev) => swarmOpen(u, x, ev),
            swarmClose: (u, at) => swarmClose(u, at),
            // 적진에 까는 창이 열렸다 — 상대 편 칩을 바로 맞춘다 (인페르노 · 블리자드 · 2026-11-18 R550 · 아래 `fieldSync`)
            fieldOpened: () => fieldSync(),
            // 전직 트리 장치 — 시전 끝(조각 · 마지막 방 · 두 번째 노바) · 원소 보호막을 건다 (2026-11-13 R471)
            advAfterCast: (u, def, eff, lead, one, echoing) => advAfterCast(u, def, eff, lead, one, echoing),
            advShield: (u, d, x, until) => advShield(u, d, x, until),
            charmRoll: u => t4CharmRoll(u),   // 매혹(색욕 T4 ②) — 걸린 유닛의 다음 공격 한 번 (R634)
            // 전직 트리 장치 3b ~ 3e (2026-11-14 R471 · 아래 「전직 트리 장치」 블록) — 걸리는 시간 · 지운 뒤 · 닫힌 뒤 · 평타 대상 · 평타 뒤 · 덤 · 행동 전 · 스나이프 · 벗기기 · 덫 · 일으키기
            advStatus: (u, tgt, x, dur, at, ail) => advStatus(u, tgt, x, dur, at, ail),
            advCleansed: (u, tgt, gone, at) => advCleansed(u, tgt, gone, at),
            advExpired: (u, closed, hp0, at) => advExpired(u, closed, hp0, at),
            advBasicPick: (u, foes) => advBasicPick(u, foes),
            advChainOnhit: u => advChainOnhit(u),
            advExtraShot: u => advExtraShot(u),
            advOnhitAgain: u => advOnhitAgain(u),
            advAfterBasic: (u, lead, forced, at) => advAfterBasic(u, lead, forced, at),
            advBeforeAct: (u, at) => advBeforeAct(u, at),
            aimBack: (u, def) => aimBack(u, def),
            advAttack: (kind, u, def, foes) => advAttack(kind, u, def, foes),
            castRevive: (u, x, at) => castRevive(u, x, at),
        });
        // 리저렉션의 런당 횟수 [2026-11-14 · R471 · balance.csv:resurrection_per_run] — 일으키기 줄을 든 유닛만 · 파티는 런 내내 하나 · 적은 등장할 때(`beginRound`)
        const reviveInit = list => { for (const x of list) if (x.reviveLeft === undefined && (x.actives ?? []).some(a => a.def.effects.some(e => e.effect === 'revive'))) x.reviveLeft = B.resurrection_per_run; };
        reviveInit(party);
        /**
         * 죄종 T3 색욕 ③ 넘치는 품 [2026-12-01 · PLAN_sin_t3 §3-2 · R627 · INTERFACE §2-6 「받은 회복의 넘친 몫 → 보호막」] — 받은 회복 하나(`amt` = 받는 양 · 체력 회복 +% 뒤)의
         *   넘친 몫을 보호막으로 · **회복을 HP 에 넣기 전**에 부른다(모자란 HP 를 그때 잰다) · 판정은 사제 넘치는 잔과 같은 `rt.healedOver` · 값이 없으면 아무 일도 없다 · rng 0
         */
        const healOver = (x, amt) => rt.healedOver(x, amt - (x.hpMax - x.hp), t);
        /** 재생이 HP 가 가득 찬 유닛에게도 도나 — 넘친 회복을 보호막으로 받는 유닛만(그 틱 전체가 넘친 몫) · 없으면 종전대로 가득 차면 쉰다 */
        const regenAtFull = x => (x.adv?.overheal_shield_pct ?? 0) > 0;

        // Encounter-specific orchestration. Ordinary runs keep the same events and RNG stream.
        const ruleContext = () => ({ t: r1(t), party, enemies: units.enemies, timeline,
            attack: strikeOnce, pickTarget, downed });

        /* 물약 [2026-09-15 · R103 · battle_design §7-1] — 칸은 **파티가 같이 쓴다**: 여기서 차고, 둘째 라운드부터는 부르는 쪽이 `restock` 으로 넘긴 목록으로
           그 라운드를 열 때 다시 찬다(게임은 정산이 재고에서 채워 넘긴다 · 안 넘기면 줄어든 칸 그대로 · 2026-10-22 · R315).
           틱마다 HP 재생 **뒤** · 행동 순회 **앞**에 한 번 본다 — 조건에 걸린 영웅이 **차례를 안 쓰고** 마신다(`next` 불변).
           대상 = 살아 있는 파티 영웅(소환 제외) 중 HP 비율이 이 런의 기준(`potionLine` — 편성의 값 · 없으면 [balance.csv:potion_use_hp_pct] · R378) 밑인 사람.
           **쿨은 파티가 같이 쓰는 하나다** [2026-11-02 · R427 · battle_design §7-1 — ~~영웅마다~~ R103] — 누가 마시든 [balance.csv:potion_cooldown_sec] 동안 아무도 못 마신다(`potionReadyAt`).
           순서 = HP 비율 낮은 순 · 같으면 **파티 배열 순** — 동점을 배열 순으로 명시 비교한다(엔진의 정렬 안정성에 기대지 않는다 · INTERFACE §5-3). 쿨이 0 보다 크면 그 틱엔 맨 앞 한 명뿐이다.
           **칸 하나에 물약 하나 · 앞 칸부터 마신다** [R104 사용자 지시] — 먼저 마시는 영웅이 앞의 찬 칸을 받는다. 칸은 라운드 안에서 다시 안 차므로
           「앞의 찬 칸」은 늘 방금 마신 칸 뒤의 첫 찬 칸이다(빈 칸 `null` 은 건너뛴다 · R124). 그 칸 물약의 정해진 양을 채운다(최대치에서 자른다). **rng 를 안 쓴다** ·
           화상의 회복 감소는 `u.recv`(창 파생 — 2026-09-28 R178)에 이미 들어 있다 */
        let potionLeft = potionSlots.filter(Boolean).length;
        let potionNext = 0;
        let potionRound = {};          // 이 라운드에 마신 물약 `{id: n}` — 요약이 싣고 정산이 재고에서 뺀다 (R124) · 세기만 한다
        let potionPending = null;      // 다음 라운드의 칸 — `restock` 이 받아 두고 그 라운드를 열 때(`beginRound`) 갈아 끼운다 · null = 받은 것 없음 (R315)
        let potionReadyAt = 0;         // 파티 물약이 다시 준비되는 시각 — 준비 상태로 출발 · **라운드를 넘어 잇는다**(스킬 쿨과 다르다 · R427) · 갈아입기가 안 건드린다
        const drinkPotions = () => {
            if (potionReadyAt > t + EPS) return;
            // 회복을 못 받는 유닛(나태 T4 ③ 미룬 죽음 · `noHeal` · R634)은 안 마신다 — 마셔도 0 이라 칸만 버린다
            const want = party
                .map((u, i) => ({ u, i }))
                .filter(({ u }) => !u.summon && u.hp > 0 && !u.noHeal && u.hp / u.hpMax < potionLine);
            want.sort((a, b) => (a.u.hp / a.u.hpMax - b.u.hp / b.u.hpMax) || (a.i - b.i));
            for (const { u } of want) {
                if (potionLeft <= 0 || potionReadyAt > t + EPS) break;
                while (!potionSlots[potionNext]) potionNext++;   // 빈 칸은 건너뛴다 (R124) — 찬 칸이 남아 있으므로 끝을 안 넘는다
                const i = potionNext++;
                const slot = potionSlots[i];
                potionLeft -= 1;
                out.potion.used += 1;
                potionRound[slot.id] = (potionRound[slot.id] ?? 0) + 1;
                // 체력 회복 +%(갑옷 나태 · 2026-09-18)가 물약에도 곱한다 — 이벤트의 `amt` 가 늘어난 양이다. 0 이면 그 칸의 정해진 양 그대로.
                //   물약 효과 상승(반지 분노 ③ · 2026-10-29 R382)은 **체력 회복 +% 와 한 괄호** — `(1 + recvBase + potionPct)` 에 치유 감소 몫 `(1 + recv) / (1 + recvBase)` 를 곱한다.
                //   `potionPct` 가 0 이면 종전 식 그대로다(값 · 수열 불변)
                const base = u.recvBase ?? 0;
                const amt0 = u.potionPct ? Math.round(slot.heal * (1 + u.recv) * (1 + base + u.potionPct) / (1 + base))
                    : u.recv ? Math.round(slot.heal * (1 + u.recv)) : slot.heal;
                // 치중대(작전 카드 · R586) — 그 양의 p1 을 같은 편 동료가 나눠 받고 마신 영웅은 그만큼 덜 · 카드가 없으면 null 이라 종전 그대로
                const bg = tacOn ? tacBaggage(u, amt0) : null;
                const amt = bg ? amt0 - bg.each * bg.to.length : amt0;
                healOver(u, amt);   // 색욕 T3 ③ — 물약의 넘친 몫 (R627)
                u.hp = Math.min(u.hpMax, u.hp + amt);
                potionReadyAt = t + B.potion_cooldown_sec;
                // `ready` = 파티 물약이 다시 준비되는 시각 — 재생기가 물약 띠의 쿨 판을 이것으로 걷는다(쿨을 계산하지 않는다 · R427)
                timeline.push({ t: r1(t), e: 'potion', u: u.key, s: slot.id, i, amt, dhp: u.hp, left: potionLeft, ready: r1(potionReadyAt) });
                if (bg) tacBaggageGive(u, bg);
            }
        };
        /** 적 쪽 물약 [2026-11-13 · R460 · arena_design §0] — 위 `drinkPotions` 와 같은 규칙(대상 · 순서 · 앞의 찬 칸 · 쪽 하나의 쿨 · 회복량 괄호)을
         *  적 영웅(`units.enemies`)과 `enemyPot` 에 건다 · 이벤트는 `side: 'enemy'` 를 싣는다 · rng 0 */
        const drinkEnemyPotions = () => {
            const P = enemyPot;
            if (P.readyAt > t + EPS) return;
            const want = units.enemies
                .map((u, i) => ({ u, i }))
                .filter(({ u }) => !u.summon && u.hp > 0 && !u.noHeal && u.hp / u.hpMax < P.line);
            want.sort((a, b) => (a.u.hp / a.u.hpMax - b.u.hp / b.u.hpMax) || (a.i - b.i));
            for (const { u } of want) {
                if (P.left <= 0 || P.readyAt > t + EPS) break;
                while (!P.slots[P.next]) P.next++;
                const i = P.next++;
                const slot = P.slots[i];
                P.left -= 1;
                out.enemyPotion.used += 1;
                const base = u.recvBase ?? 0;
                const amt0 = u.potionPct ? Math.round(slot.heal * (1 + u.recv) * (1 + base + u.potionPct) / (1 + base))
                    : u.recv ? Math.round(slot.heal * (1 + u.recv)) : slot.heal;
                const bg = tacOn ? tacBaggage(u, amt0) : null;   // 치중대 — 파티 쪽과 같은 규칙 (R586)
                const amt = bg ? amt0 - bg.each * bg.to.length : amt0;
                healOver(u, amt);   // 색욕 T3 ③ — 물약의 넘친 몫 (R627)
                u.hp = Math.min(u.hpMax, u.hp + amt);
                P.readyAt = t + B.potion_cooldown_sec;
                timeline.push({ t: r1(t), e: 'potion', u: u.key, s: slot.id, i, amt, dhp: u.hp, left: P.left, ready: r1(P.readyAt), side: 'enemy' });
                if (bg) tacBaggageGive(u, bg);
            }
        };

        /**
         * 도감 Lv2 의 「그 종족이 나온 라운드 동안」 몫 [2026-10-22 · R314 · INTERFACE §2-6 「도감 사다리」] — 이 라운드에 스폰한 적(대기 무리 포함)의
         *   **종족마다 한 번** 더한다(같은 종족 둘이 서도 한 번). 속도는 파티 유닛(소환 제외)의 조용한 창 `codex:speed`(행동 주기 괄호 `period_pct` ·
         *   시간으로 안 풀린다 · 갈아입기에 남는다) · 버프 시간 · 재생 · 회복은 `units.codexRound` 를 재생 틱 · 런타임이 읽는다.
         *   다음 라운드를 열 때 다시 잰다 · 줄이 하나도 없으면 null 이고 창도 없다(종전과 같다) · 이벤트 없음 · rng 0
         */
        const codexRoundOpen = () => {
            const sum = { speed: 0, buff: 0, regen: 0, heal: 0 };
            const seen = new Set();
            for (const e of units.enemies) for (const u of [e, ...(e.band ?? [])]) {
                const c = u.codex;
                if (!c || seen.has(c.race)) continue;
                seen.add(c.race);
                sum.speed += c.fight.speed_pct ?? 0;
                sum.buff += c.fight.buff_dur_pct ?? 0;
                sum.regen += c.fight.hp_regen ?? 0;
                sum.heal += c.fight.heal_out_pct ?? 0;
            }
            units.codexRound = sum.speed || sum.buff || sum.regen || sum.heal ? sum : null;
            for (const p of party) {
                if (p.summon) continue;
                const had = 'codex:speed' in p.buffs;
                if (had) delete p.buffs['codex:speed'];
                if (sum.speed) p.buffs['codex:speed'] = { stat: 'period_pct', v: sum.speed, until: Infinity, element: null, by: 'codex', quiet: true };
                if (had || sum.speed) refreshDerived(p);
            }
        };

        const beginRound = () => {
            if (curseStacks.enemy) for (const u of party) {
                delete u.tacCurseKeep;
                delete u.tacResBeforeCurse;
                refreshDerived(u);
            }
            curseStacks.party = curseStacks.enemy = 0;
            curseDeaths.clear();
            advRoundStart(party);   // 노바 · 블리자드 겹 비우기(덤이 없으면) · 자동 칸 곧바로 (R471) — 적은 등장할 때 `readyCools` 가 모든 칸을 준비된 채 세운다(R515)
            // 물약 칸 다시 채우기 [2026-10-22 · R315 · battle_design §7-1] — 받아 둔 목록이 있으면 이 라운드의 칸이 그것이 되고 앞 칸부터 다시 마신다 ·
            //   그 목록을 아래 `round` 이벤트의 `pots` 로 싣는다(재생기가 칸을 다시 그린다) · 첫 라운드는 `createRun` 이 이미 채웠다 · rng 0
            const pots = round > 1 && potionPending ? potionPending : null;
            if (pots) { potionSlots = pots; potionNext = 0; potionLeft = pots.filter(Boolean).length; potionPending = null; }
            roundAt = t;   // 시간 조건(나태 라운드 시작 창 · 폭식 라운드 후반 — 죄종 T3 · R468)이 0 부터 다시 잰다 — 쿨감은 다음 틱이 되쓴다(advance)
            // 장 디버프(시기 · 나태)도 라운드를 연 시각부터 다시 잰다 — 첫 틱에 걸린다 (R366) · 폭식은 `roundAt` 에서 0 부터
            curseAt = curse?.effect === 'poison' || curse?.effect === 'freeze' ? t : null;
            for (const u of [...party, ...units.enemies]) if (u.mtime) u.lastFoe = null;   // 틱 줄의 HP 비교 상대도 라운드를 열면 비운다 (R468)
            // 정신 집중은 이전 라운드가 끝난 순간 이미 닫혔다 — 그 칸의 쿨은 닫힌 시각부터 전체 쿨이고 파티는 다음 라운드로 잇는다(R429).
            // 소환물은 **라운드가 끝나면 사라진다** (skill_design §12-6). 걷어내는 자리가 여기다 —
            //   적 배열이 갈리는 것과 같은 시점이라 결투 선언의 지목도 함께 사라진다(창이 적에게 붙어 있었다)
            for (let i = party.length - 1; i >= 0; i--) if (party[i].summon) party.splice(i, 1);
            // **라운드가 끝나면 닫히는 창**(걸린 효과 `round_end = close`)을 여기서 닫는다 [2026-09-24 · R151 · INTERFACE §2-6 「라운드 경계」 —
            //   ~~결투의 시전자 창만 알아보던 전용 코드~~(2026-09-10 사용자 원문 「라운드 끝까지 + 피해 감소」)를 데이터 규칙으로].
            //   **파티만 본다** — 적의 창은 바로 아래에서 적 배열과 함께 사라진다. 지금 쓰는 효과는 결투의 시전자 창(`kni_duel_guard` — 999초라 만료로는 안 닫힌다) 하나다.
            //   rng 를 안 쓴다. 닫을 때 **기존 `buffEnd`** 를 낸다 — 만료(`skill_runtime.expire`)와 같은 모양이라 재생기가 칩을 걷는다
            //   (새 이벤트 종류가 아니다 · 이 라운드의 `round` 이벤트보다 앞선다 · 최대 HP 가 바뀌면 그 유닛의 마지막 `buffEnd` 가 새 최대치를 싣는다 — 부채 #50)
            for (const p of party) {
                const wasMax = p.hpMax;
                let last = null;
                for (const [id, b] of Object.entries(p.buffs)) {
                    if (b.roundEnd !== 'close') continue;
                    delete p.buffs[id];
                    // 조용한 창(적진에 까는 창 — 인페르노 · 블리자드 · R550)은 칩이 없어 `buffEnd` 도 없다 — 상대 편 칩은 그 적들과 함께 사라진다
                    if (b.quiet) { refreshDerived(p); continue; }
                    last = { t: r1(t), e: 'buffEnd', u: p.key, s: b.s ?? id };
                    // 진형 붕괴가 닫히면 원래 랭크로(만료와 같은 일 — `EFFECTS.formation_break.end` · 2026-11-02 R424) · 재생기는 이 `rank` 로 칸을 되돌린다
                    if (b.stat === 'formation_break' && p.rankBase !== undefined) { p.rank = p.rankBase; delete p.rankBase; last.rank = p.rank; }
                    timeline.push(last);
                }
                if (!last) continue;
                refreshDerived(p);
                if (p.hpMax !== wasMax) Object.assign(last, { hpMax: p.hpMax, dhp: p.hp });
            }
            // 라운드 동안만 사는 겹 둘을 **조용히** 지운다 [2026-10-05 · R206 · R208 · INTERFACE §2-6 「죄종 계열 옵션」] — 시전 누적(`cx:cast_stack`)은 라운드가 끝나면 0,
            //   적 무기가 파티에 쌓은 방어력 감소 겹(`wx:def_stack` — 시간으로 안 풀린다)도 라운드를 넘기지 않는다. 둘 다 `quiet` 창이라 이벤트가 없다 · rng 0
            //   원소 저항 감소 겹(`wx:res_stack:<원소>` — 마법 무기 시기 · 2026-11-11 R442)도 같은 규칙
            for (const p of party) {
                p.castStacks = 0;
                const stacks = Object.keys(p.buffs).filter(k => k === 'cx:cast_stack' || k === 'wx:def_stack' || k.startsWith('wx:res_stack:'));
                if (!stacks.length) continue;
                for (const k of stacks) delete p.buffs[k];
                refreshDerived(p);
            }
            // 도감 사다리 — 그 몬스터 **종족 전체**의 닿은 몫 [2026-10-18 · R286 · 2026-10-22 · R314 · monster_design §8]. 라운드마다 한 번 읽어 둔다
            //   (스폰 전 매직 몫 · 스폰 뒤 유닛) — 라운드 사이에 오른 단계가 다음 라운드부터 먹는다 · 결투장 · 소환은 안 얹는다 · rng 0
            const cxMemo = new Map();
            const cxOf = codexOf && !encounter ? id => {
                if (!cxMemo.has(id)) cxMemo.set(id, codexOf(id) ?? null);
                return cxMemo.get(id);
            } : null;
            // 매직찬스는 **스폰 굴림**에 걸린다 [2026-09-11 · R79] — 장비 희귀도가 여기서 정해지기 때문이다.
            //   ⚠ 딸린 것 — 파티의 매직아이템 획득확률이 **적 장비도 좋게 한다**(사용자가 알고 택한 「이스터에그」)
            // 결투 상대 영웅은 **종족이 없다** [2026-11-24 사용자 「결투장에 있는 영웅들은 자연에 포함되지 않아」 · R572 · monster_design §3 — ~~`monsterType: 'Normal'`~~] —
            //   무기 · 갑옷의 종족 줄(vs 종족 데미지 · 종족에게 받는 피해 감소)이 결투에서 0 이다 · 파티 쪽 영웅 유닛도 종족이 없다(대칭)
            const sp = encounter ? { type: rules?.kind ?? 'normal', list: encounter.map((p, i) => makeUnit('enemy', p.combat, {
                key: `e${i}`, uid: p.uid, hero: p.hero, grade: 'normal', monsterType: null,
                rank: p.rank ?? 0, stats: p.stats, sheet: { ...p.combat }, gear: p.gear,
                reactions: p.reactions ?? [],
                actives: (p.actives ?? []).map(a => slotOf(a, SK.resolve(a), fitterOf(p.weaponGroup), 0)),
                // 시작 순서 — 결투장 팀 스냅샷이 정한다(다른 플레이어의 방어 편성 = 그 주인의 `fixed` · `random` · AI 팀 = `buffFirst` · R515) · 없으면 적의 기본(`startRanks`)
                ...(p.startOrder ? { startOrder: p.startOrder } : {}),
            })) } : spawnRound(roundSeedOf(round), stage, pool, solo ? solo.n : round, magicFind, stageLevel, difficulty,
                cxOf ? id => cxOf(id)?.farm.magic ?? 0 : null,
                openingSpawn && round === openingSpawn.round ? { ...(spawnFix ?? {}), ids: openingSpawn.ids } : spawnFix);   // 단판은 그 종류의 라운드 번호로 편성한다(R554) · `round` 이벤트의 `n` 은 런의 라운드 · 보스 바꿔 세우기(R590) · 첫 원정 편성(R623)
            // 첫 원정의 쓰러질 몬스터 — 처음 맞는 직격이 남은 체력을 지운다(아래 `strikeOnce` · R623) · 되불러내도 다시 안 붙는다(표식은 그 유닛에 한 번)
            //   버티는 몬스터 — 첫 행동(마법 무기 = 첫 시전 · `chargeTick`)을 하기 전엔 HP 1 에서 버틴다(아래 `advSave` · 처형도 안 먹는다)
            if (openingSpawn && round === openingSpawn.round) for (const e of sp.list) {
                if (openingSpawn.fragile.includes(e.monsterId)) e.fragile = true;
                if (openingSpawn.steady?.includes(e.monsterId)) e.steady = true;
            }
            units.enemies = sp.list;
            // 적 카드 (R629) — 일반 라운드 = 장소 카드 · 정예 · 보스 라운드 = 선 자리의 진형 카드 · 명시한 적 편성 · 결투장 · 레이드는 그 편성 그대로
            const roundCard = !autoEnemy ? null : sp.type === 'normal' ? stageCard : enemyFormationOf(sp.list, round);
            TAC.enemy = roundCard ? tacticTable({ enemy: [roundCard] }).enemy : fixedEnemy;
            deployed.enemy = formationAtDeployment('enemy', sp.list);
            // 유닛에 얹는다 — 대기 무리(`band` · 불러내기가 세운다)도 같은 라운드의 몬스터다 · 칸이 없는 몬스터(보스 · 6 · 7장)는 null
            if (cxOf) for (const e of units.enemies) for (const u of [e, ...(e.band ?? [])]) u.codex = cxOf(u.monsterId);
            for (const e of units.enemies) see(e);   // 도감의 본 몬스터 — 선 적만(대기 무리는 불러낼 때 · `callBand`) (R633)
            codexRoundOpen();
            // 적의 오오라 — 파티와 같은 규칙으로 **라운드 시작에** 창으로 건다 (R79 · 위 `applyAuras`). rng 0 이라 등장 지연 굴림 수열이 안 밀린다
            //   창 이벤트는 아래 `round` 이벤트 **뒤**에 낸다 — 파티 몫(`auraQueue`) 다음 (R98)
            const enemyAuras = applyAuras(units.enemies);
            reviveInit(units.enemies);   // 리저렉션 런당 횟수 — 결투장 적 영웅 (R471)
            t4RoundStart(units.enemies);   // 수호의 원 — 결투장 적 영웅 (R437) · 죄종 T4 라운드 장부 · 깊은 잠 (R634)
            // 적 스킬은 **등장 라운드 시작 시각에 준비된 채** [개정 2026-11-16 · R515 · battle_design §6 — ~~등장 라운드 시작 시각부터 쿨 한 바퀴~~ R427] · 시작 순서는
            //   그 라운드의 시작 순서 줄(몬스터 · AI 팀 = 버프 · 디버프 먼저 — `startRanks`). 전투 rng 0 이라 아래 등장 지연 굴림 수열이 안 밀린다
            //   꺼진 칸(무기가 안 맞는 칸 · R187 · R204 — 몬스터 데이터는 전부 맞아 지금은 없다)은 얼린 쿨이 한 바퀴다(`readyCools`)
            for (const e of units.enemies) { readyCools(e, t); startRanks(e, orderRngFor(round)); }
            // 적 등장 시각 = 라운드 시작 + 짧은 지연 (전 라운드 마지막 타격과 겹치지 않게) — 게이지는 등장한 순간부터 빈 채로 찬다 (R200)
            for (const e of units.enemies) {
                const lag = 0.4 + rng() * 0.6;
                e.next = e.period + lag;
                e.fillAt = t + lag;
            }
            // 전투 시작 시 행동 게이지 +%(R303 · 위 `primeGauge`) — 적은 등장한 라운드가 곧 시작이라 여기서 한 번(`fillAt` 이 `round` 이벤트에 실린다) ·
            //   파티는 **원정의 라운드가 바뀔 때마다** 차 있던 게이지에 더한다 — 당긴 초를 `round` 이벤트의 `pg` 로 재생기에 넘긴다(첫 라운드는 전투 시작이 이미 채웠다) · rng 0
            for (const e of units.enemies) primeGauge(e);
            const pg = {};
            if (round > 1) for (const p of party) { const s = primeGauge(p); if (s) pg[p.key] = r1(s); }
            // 작전 카드의 라운드 시작 [R586 · 아래 `tacRoundOpen`] — 적이 서고 게이지 +% 를 받은 **뒤** · `round` 이벤트 **앞**(적의 당긴 게이지가 `fillAt` 에 실린다) ·
            //   이벤트는 `round` · 오오라 창 뒤에 낸다 · 카드가 없으면 부르지 않는다 · rng 0
            tacOn = TAC.party.size + TAC.enemy.size > 0;
            const tacEvs = tacOn ? tacRoundOpen() : null;
            // 파티 칸 쿨은 **라운드를 넘어 잇는다** — 스테이지(런)를 열 때만 준비된 채로 다시 선다(`out` 위 `readyCools` · R515) [2026-11-03 · R429 · battle_design §6 —
            //   ~~라운드를 열 때마다 한 바퀴~~ R427]. 재생기는 앞 라운드의 칸을 그대로 이어 그린다 — `round` 에 파티 칸을 싣지 않는다 · rng 0
            roundLog = { n: round, kind: sp.type, killed: [], eliteSin: units.enemies.find(e => e.grade === 'elite')?.sin ?? null };
            out.rounds.push(roundLog);
            rules?.onStart?.(ruleContext());
            timeline.push({ t: r1(t), e: 'round', n: round, kind: sp.type, effectRows: true, enemies: units.enemies.map(enemyView), ...(Object.keys(pg).length ? { pg } : {}),
                ...(openingTurn === 'basic' ? { openingActor: openingActor([...party, ...units.enemies])?.key } : {}),
                ...(roundCard ? { enemyCard: roundCard.card } : {}),
                ...(pots ? { pots: pots.map(p => (p ? { id: p.id, heal: p.heal } : null)) } : {}) });
            // 오오라 창 이벤트 [2026-09-15 · R98] — `round` 바로 뒤 · 파티 몫(전투 시작 · 갈아입기) 먼저, 이 라운드 적의 것 다음.
            //   창은 이미 걸려 있다 — 이벤트만 낸다(rng 0 · 전투 결과 불변)
            for (const ev of [...auraQueue.splice(0), ...enemyAuras]) timeline.push({ t: r1(t), ...ev });
            if (tacEvs) for (const ev of tacEvs) timeline.push({ t: r1(t), ...ev });
            syncEffects();
        };

        const onKill = e => {
            if (encounter) return;   // 연습 결투: XP·골드·드롭·도감 처치 없음
            roundLog.killed.push(e.monsterId);                   // 사실의 기록 — 진 라운드에서 잡은 것도 남는다
            // 아래 보상은 전부 **라운드 몫**이다 — 이기면 결과로 옮기고 지면 버린다 (R89)
            loot.kills[e.monsterId] = (loot.kills[e.monsterId] ?? 0) + 1;
            const byGrade = (loot.killGrades[e.monsterId] ??= {});
            byGrade[e.grade] = (byGrade[e.grade] ?? 0) + 1;
            // 도감 Lv1 — 그 몬스터 **종족**의 파밍 몫(R286 · 2026-10-22 R314 그 종족 전체) · 0 이면 × 1 이라 종전 값과 한 비트도 안 다르다
            const farm = e.codex?.farm ?? null;
            const xp = e.expReward * (1 + (farm?.xp ?? 0));
            loot.xp += xp;
            loot.xpByLevel[e.lvl] = (loot.xpByLevel[e.lvl] ?? 0) + xp;
            loot.gold += e.goldReward * e.goldMult * B.gold_rate * goldMult * (1 + (farm?.gold ?? 0));   // 소수 그대로 모은다 — 반올림은 판 합으로 `bank` (R599)
            // ~~정예·보스 처치가 가루를 뱉던 두 줄~~ 은 2026-09-09 삭제 — **처치가 뱉는 재료는 없다**
            // (item_design §5-3 확정 · GAME_DESIGN §9 09-09). 처치의 산출은 **장비 · 골드**뿐이다.
            // 가루 자체는 남는다 — 공급원이 **분해** 하나로 줄었을 뿐이다(`item.salvageDust`)
            // ~~도감 카드 판정(rng 1회)~~ 은 2026-09-21 삭제 — 도감 레벨은 위 `loot.kills` 가 올린다 (monster_design §8 · 사용자 지시).
            //   카드는 나중에 드롭형으로 다시 설계한다. **처치마다 굴림 하나가 빠져 같은 시드의 수열이 갈렸다** (INTERFACE §5-2)
            // 드롭 판정 — **처치당 최대 1개** (item_design §1 확정 08-27). 등급은 굴림 횟수가 아니라
            // 확률 배율(spawn_grade.drop_chance_mult)이다 — 판정은 **1회**. 보스는 최소 1개 보장
            // 도감 Lv1 드롭 — 그 종족의 장비 · 책 판정 확률 × (1 + drop) (R314 — ~~Lv3 그 몬스터의 drop~~ R286) · 판정 횟수는 그대로라 rng 순서가 안 밀린다 · 0 이면 × 1
            //   ⚠ 파밍 줄 `material`(재료 판정 확률)은 처치 재료가 걷혀(2026-10-29 · R373) 읽는 곳이 없다 — 대체를 정할 때까지 칸만 산다(DEV_PLAN §4)
            const cxDrop = 1 + (farm?.drop ?? 0);
            const dropRng = makeRng(e.dropSeed);
            //   탐험 표 등급의 보상 배수(`rules.dropMult` · R590)는 맨 끝에 곱한다 — 안 주면 × 1 이라 종전 값과 한 비트도 안 다르다 · 1 을 넘으면 확률 1 에서 막힌다(굴림 수 그대로)
            let got = dropRng() < B.drop_chance_pct * e.dropChanceMult * dropMult * cxDrop * runDrop ? 1 : 0;
            if ((e.grade === 'stage_boss' || e.grade === 'chapter_boss') && got < B.boss_guaranteed_drop) got = B.boss_guaranteed_drop;
            /*
             * **떨어지는 것은 그 몬스터가 입고 있던 장비다** [개정 2026-09-11 · R79 · 사용자 지시 · item_design §1 2단계].
             *   여기서 아이템을 만들지 않는다 — 부위 · ilvl · 희귀도 · 접사 · 개체 굴림은 **스폰 때** 이미 돌았다(`spawnRound`).
             *   남은 굴림은 **입은 부위 중 하나를 고르는 1회**뿐이고, 그것이 「드롭 부위 편향의 단위」의 답이다 — 단위는 **입은 것**이다.
             * ⚠ 맨몸 몬스터는 판정이 성공해도 낼 것이 없다 — 아무것도 굴리지 않고 넘어간다.
             * **그 한 개가 장비냐 스킬북이냐를 굴린다** [2026-09-29 · R179 · 사용자 「처치당 1개 · 장비냐 책이냐」 · item_design §1 드롭 1-2 · **2026-11-15 · R504 ~~스킬 도안~~ → 책**] —
             *   드롭이 나면 몬스터 전용 수열에서 종류 1회(`drop_book_pct`) → 선택 1회다. 같은 선택값으로 책 후보 또는 입은 부위를 고른다.
             *   책 후보 = 그 유닛이 **든 칸** 중 영웅이 배울 수 있는 스킬(`bookSkills` — 칸 순서 · 자폭 · 불러내기는 책이 없다) [개정 2026-10-18 · R269 · monster_design §5-1 「쥔 스킬이면 어느 칸이든」 ·
             *   ~~고유 스킬 하나 · 굴림 더 없음~~] · ⚠제안 같은 확률.
             *   후보가 없어도 · 하나여도 종류 · 선택은 1회씩이다. 책 후보가 없어 장비로 가도 선택값을 다시 뽑지 않는다.
             *   찾기 스탯은 성공 문턱만 움직인다. 전투 수열 · 처치 순서 · 다른 몬스터의 후보 수는 이 몬스터의 카드를 안 민다.
             */
            const books = e.bookSkills ?? [];
            for (let i = 0; i < got; i++) {
                const kind = dropRng(), selection = dropRng();
                const worn = e.gear ?? [];
                if (!worn.length && !books.length) break;
                if (kind < B.drop_book_pct && books.length) {
                    rewardCards.push({ no: e.spawnNo, book: books[Math.floor(selection * books.length)] });
                    continue;
                }
                if (!worn.length) continue;
                rewardCards.push({ no: e.spawnNo, drop: worn[Math.floor(selection * worn.length)] });
            }
            // ~~처치 재료 판정 1회 → 종류 1회~~ — 2026-10-29 R373 삭제(item_design §1 「처치는 재료를 뱉지 않는다」 · INTERFACE §5-2 — 처치마다 굴림이 빠져 수열이 갈렸다)
        };

        /**
         * 비직격 고정 피해 한 대상 — 하는 일 `fixed` 가 부르는 이음매다 [2026-09-24 · R151 · PLAN_skill_structure 2단계 D6 — ~~자폭 전용 `blast` 함수~~].
         *   무엇을 · 얼마나는 스킬 쪽(`skill_effects.EFFECT_TYPES.fixed` — 세기 · 대상)이 정하고, 여기는 **기여표와 전투불능을 아는 쪽의 일**만 한다.
         *   자폭 [2026-09-21 · 사용자 확정 · skill_design §12-9 · battle_design §9-6] — 쓰러지는 순간(`downed` 끝의 `rt.fire(u, 'on_death')`) 적 전원에게 한 번 터진다.
         *   · **방어 · 저항 · 피해 감소 · 배리어를 하나도 빼지 않는 고정 피해**다 — 반사와 같은 비직격 처리(HP 직접 차감 · §9-6).
         *     대응 축을 HP 총량과 회복으로 묶는 확정의 연장이다
         *   · **rng 를 안 쓴다** · **흡혈 · 반사 · 경직 · 타격 훅을 유발하지 않는다** (§9-6 「아무것도 유발하지 않는다」)
         *   · 기여는 양쪽 다 센다 · 맞아서 쓰러지면 그 자리에서 `downed` 가 다시 돈다. **한 마리당 한 번**은 사건 규칙(`EVENT_TRIGGERS.on_death.once` · `u.fired`)이 든다 —
         *     지금 구조에서 연쇄는 안 생긴다(몬스터의 자폭은 파티만 때린다) — 그 규칙은 그 가정이 깨졌을 때의 잠금이다
         */
        const dealIndirect = (a, d, amount, s) => {
            const incoming = guardDamage(d, formationDamage(a, d, amount));
            const { damage: dmg, ov } = landWithCover(a, d, incoming, FIXED_DMG);
            const ev = { t: r1(t), e: 'blast', a: a.key, d: d.key, s, dmg, dhp: d.hp };
            if (ov) ev.ov = ov;
            timeline.push(ev);
            const ca = credit(a), cd = credit(d);
            if (ca) ca.dealt += dmg - ov;
            if (cd) cd.taken += dmg - ov;
            noteTaken(d, a, dmg - ov);
            t4Pick(a, d, dmg);   // 소매치기(탐욕 T4 ①) — 피해 한 번 (R634)
            if (d.hp <= 0) {
                if (ca && d.side !== 'party' && !d.summon && !d.rewarded) ca.kills += 1;
                killHeal(a, d);
                downed(d);
            }
        };

        /**
         * 처치 시 체력 회복 [2026-10-21 · 사용자 · R299 · item_design §1 「10-21 투구 개정」 — 투구 색욕 ①] — 상대 편 유닛을 쓰러뜨린 쪽이
         *   **제 최대 HP × 값 × (1 + 체력 회복 +%)** 를 회복한다(반올림은 흡혈과 같은 `F.leech`). 처치가 아닌 쓰러짐은 안 센다 —
         *   소환 벽 · 되살아난 무리의 두 번째 쓰러짐(보상 규칙과 같다 · 그래서 `downed` **앞**에서 부른다 — `rewarded` 가 거기서 선다).
         *   직격 · 반사 · 비직격 · 중독 · 오오라 피해 — 처치를 세는 자리 모두가 부른다 · 몬스터도 든다(입은 투구대로) · 쓰러진 쪽이 나를 쓰러뜨려도(반사) 산 쪽만.
         *   이벤트는 `regen` 이다(조용히 오른다 — 흡혈처럼 팝업 없음 · INTERFACE §2-6) · rng 0
         */
        /**
         * 적이 쓰러질 때마다 파티 공속(공통 줄 레인저 3 · `adv.kill_party_haste` · R471) — 쓰러진 쪽의 **상대 편** 산 유닛 중 가장 큰 값으로 그 편 전원에게
         *   공속 창(`adv:kill_haste` · [balance.csv:advance_kill_haste_sec]) — 다시 걸리면 시간만 새로 · 값이 없으면 아무 일도 없다 · rng 0
         */
        const killHaste = d => {
            if (d.summon) return;
            const side = d.side === 'party' ? units.enemies : party;
            const v = Math.max(0, ...side.filter(x => x.hp > 0).map(x => x.adv?.kill_party_haste ?? 0));
            if (!(v > 0)) return;
            for (const x of side) if (x.hp > 0) { x.buffs['adv:kill_haste'] = { stat: 'period_pct', v, until: t + B.advance_kill_haste_sec, element: null, by: x.key, quiet: true }; refreshDerived(x); }
        };
        const killHeal = (a, d) => {
            if (!a || !(a.killHeal > 0) || a.hp <= 0 || a.side === d.side || d.summon || d.rewarded) return;
            const raw = F.leech(a.hpMax, a.killHeal, a.recv);
            healOver(a, raw);   // 색욕 T3 ③ — 처치 회복의 넘친 몫 (R627)
            const amt = Math.min(a.hpMax - a.hp, raw);
            if (!(amt > 0)) return;
            a.hp += amt;
            timeline.push({ t: r1(t), e: 'regen', u: a.key, amt, dhp: a.hp });
        };

        const downed = u => {
            if (u.swarm) u.swarm = null;     // 파리 떼는 몸과 함께 사라진다 (R380)
            t4Downed(u);                     // 죄종 T4 — 전리품 줍기 · 미룬 죽음 · 겹 · 낙인 장부 · 홀로 서기 (R634 · 창이 걷히기 전)
            killHaste(u);
            timeline.push({ t: r1(t), e: 'down', u: u.key });
            // 적의 **소환 벽은 처치가 아니다** [2026-09-11 · R79] — 몬스터 행이 없어 골드·경험치·카드·드롭 어느 것도 정의되지 않는다.
            //   R79 로 몬스터가 스킬 칸을 갖게 되어 처음 생긴 경로다(챕터보스 고유 `mag_frozenwall` 등). onKill 을 안 지나므로 **rng 도 안 쓴다**.
            //   **파티 쪽 벽도 전투불능이 아니다** [2026-09-21 · 부채 #44 · INTERFACE §2-6 `downed`] — `makeSummon` 이 `uid` 를 안 주므로
            //   실으면 `undefined` 가 들어가 리포트의 「전투불능 N명」과 캘리브레이션 `avg downed` 열이 부푼다. 적 쪽 벽(위)과 같은 축이다
            //   **보상은 한 마리당 처음 쓰러질 때 한 번**이다 [2026-09-18 · INTERFACE §2-6 `rewarded`] — 불러내기로 되살아난 무리가 다시 쓰러지면
            //   onKill 을 안 지난다(경험치 · 골드 · 카드 · 드롭 · 처치 기록 없음 · rng 0). 같은 장비가 두 번 떨어지지 않는다
            if (u.side === 'enemy') { if (!u.summon && !u.rewarded) { u.rewarded = true; onKill(u); } }
            else if (!u.summon) { out.downed.push(u.uid); noteFall(u); }
            // 처치 정산(드롭 rng)이 **먼저** 돌아야 훅이 rng 를 써도 순서가 잠긴다 (INTERFACE §5-2)
            if (tacOn && !u.summon) { curseOnDeath(u); updateGiant(u.side); }
            hooks.emit('down', u, { t });
            // 사건 `on_death` — 그 유닛의 사건 스킬(자폭)이 **죽음이 다 정산된 뒤에** 나간다. 자폭은 rng 0 이라 위 순서를 안 건드린다 (§9-6 · 2026-09-24 R151 — ~~`blast(u)`~~)
            rt.fire(u, 'on_death', t);
            // 정예 강화(마법 갈래 · R528) — 사건 스킬(자폭) **뒤** · 오오라 끄기 앞 · 폭발 · 독구름 · 서리 오라 걷기 · rng 0
            /* @include enchant */
            if (u.enchant && u.side === 'enemy' && !u.summon) enchDeath(u);
            /* @end */
            // 오오라는 그 뒤에 꺼진다 — 자폭이 제 오오라를 입은 채 나가던 것은 그대로다 (R287)
            dropAuras(u);
        };

        /**
         * 쓰러지면 오오라가 꺼진다 [2026-10-18 · 사용자 지시 · R287 · skill_design §1-5 · INTERFACE §2-6 `buffs`] — 그 유닛이 건(`by`) 상시 창(`until: Infinity`)을
         *   **제 편 전원에게서** 걷는다. 창 열쇠가 걸린 효과라 같은 효과의 오오라를 든 **산 시전자**와 한 창을 나눠 쓰고 있었으면 그 오오라를 다시 건다 —
         *   안 걸면 산 기사의 오오라가 같이 사라진다. 이벤트는 그 자리에서 낸다: 다시 안 걸린 창의 `buffEnd` 가 먼저 · 다시 건 `buff` 가 뒤(갈아입기와 같은 문법 · R98).
         *   최대 HP 가 바뀐 유닛은 제 마지막 이벤트가 새 값을 싣는다(`expire` 와 같다 · 부채 #50) · 되살아나면 `callBand` 가 다시 건다 · rng 0
         */
        const dropAuras = u => {
            const side = u.side === 'party' ? party : units.enemies;
            const wasMax = new Map(side.map(x => [x, x.hpMax]));
            const removed = [];
            for (const x of side) for (const [id, b] of Object.entries(x.buffs)) {
                // `quiet` 상시 창(무기 옵션 방어력 감소 겹 `wx:def_stack` — 적에게 건다)은 오오라가 아니다
                if (b.by !== u.key || b.until !== Infinity || b.quiet) continue;
                delete x.buffs[id];
                removed.push({ x, id, s: b.s ?? id });
            }
            if (!removed.length) return;
            const lost = new Set(removed.map(r => r.id));
            const applied = [];
            for (const p of side) {
                if (p === u || p.hp <= 0 || !p.aura?.def.effects.some(x => x.effect === 'apply' && lost.has(x.status))) continue;
                castAura(p, side, applied);
            }
            const again = new Set(applied.map(a => `${a.u}|${a.s}`));
            const events = removed.filter(r => !again.has(`${r.x.key}|${r.s}`)).map(r => ({ t: r1(t), e: 'buffEnd', u: r.x.key, s: r.s }));
            for (const a of applied) events.push({ t: r1(t), ...a });
            const touched = new Set([...removed.map(r => r.x.key), ...applied.map(a => a.u)]);
            for (const x of side) {
                if (!touched.has(x.key)) continue;
                refreshDerived(x);
                if (x.hpMax === wasMax.get(x)) continue;
                for (let i = events.length - 1; i >= 0; i--) if (events[i].u === x.key) { Object.assign(events[i], { hpMax: x.hpMax, dhp: x.hp }); break; }
            }
            timeline.push(...events);
        };

        /**
         * 불러내기 [2026-09-18 · INTERFACE §2-13 · skill_design §12-9] — 시전자의 무리(`band`) 중 **서 있지 않은 것을 전부** 세운다.
         *   처음 서는 것(대기)은 적 배열 끝에 붙고, 쓰러진 것은 **그 자리에서 되살아난다** — HP 가득 · 창은 오오라만 남는다 · 경직 풀림.
         *   둘 다 첫 차례는 **제 행동 주기 한 바퀴 뒤**(등장 지연을 굴리지 않는다) · 스킬은 부른 시각부터 쿨 한 바퀴(라운드 시작과 같은 규칙 · R427 — ~~준비 상태~~ R100).
         *   새로 선 것의 오오라는 **지금** 건다(라운드 시작에 없었다) — 창 이벤트는 `call` 뒤에 나가도록 `then` 으로 돌려준다 · rng 0
         * @returns `{units: [표시값], then: [t 없는 이벤트]}` — 세운 것이 없으면 `units` 가 빈다
         */
        const callBand = (caster, at) => {
            const up = (caster.band ?? []).filter(m => !m.called || m.hp <= 0);
            let fresh = false;
            const revived = [];
            for (const m of up) {
                if (!m.called) {
                    m.called = true;
                    units.enemies.push(m);
                    see(m);                    // 처음 선 대기 무리 — 도감의 본 몬스터 (R633)
                    fresh = true;
                } else {
                    revived.push(m);
                    m.hp = m.hpMax;
                    m.barrier = null;
                    m.stagUntil = 0;
                    m.stunUntil = 0;           // 스턴 · 중독 틱 · 알린 상태이상도 풀린다 (R178)
                    m.chan = null;             // 쓰러질 때 열려 있던 정신 집중도 걷힌다 — 칸 쿨은 아래에서 부른 시각에 준비된 채 (R318 · R515)
                    m.dotAcc = 0;
                    m.ailShown = null;
                    m.regenAcc = 0;
                    for (const [id, b] of Object.entries(m.buffs)) if (b.until !== Infinity) delete m.buffs[id];
                    refreshDerived(m);
                }
                m.next = m.period;
                m.fillAt = at;                 // 빈 게이지가 이 시각부터 찬다 (R200)
                m.charges = 0;                 // 되살아나도 칸은 0 에서 (R200)
                readyCools(m, at);             // 부른 시각에 준비된 채 — 꺼진 칸은 얼린 쿨이 한 바퀴 (R515 — ~~부른 시각부터 한 바퀴~~ R427 · R187)
                startRanks(m, orderRngFor(round));   // 시작 순서 — 그 라운드의 시작 순서 줄을 잇는다(버프 · 디버프 먼저 · R515)
            }
            // 오오라 — 라운드 시작과 같은 함수다. 이미 걸린 유닛은 칸에서 오오라가 빠져 있어 다시 안 걸린다
            const then = fresh ? applyAuras(units.enemies) : [];
            // 되살아난 시전자는 제 오오라를 다시 건다 — 쓰러질 때 걷혔다(`dropAuras` · R287). HP 는 오오라를 입은 최대치로 가득
            const casters = revived.filter(m => m.aura);
            if (casters.length) {
                for (const m of casters) castAura(m, units.enemies, then);
                for (const x of units.enemies) refreshDerived(x);
                for (const m of revived) m.hp = m.hpMax;
            }
            if (tacOn && up.length) {
                for (const m of up) { curseDeaths.delete(m); applyTacticCurse(m); }
                updateGiant('enemy');
            }
            return { units: up.map(enemyView), then };
        };

        /* ── 전투 진행 — 타겟팅 · 직격 1회 · 전투불능 (액티브 실행은 skill_runtime.js) ── */

        /**
         * 전열만 남긴다 — 전열 생존자가 없으면 받은 목록 그대로다(후열이 곧 최전선이 된다).
         * 랭크가 없는 유닛은 **전열(0)** 로 본다 — 자리를 못 받은 유닛이 뒤에 숨어 무적이 되면 안 된다.
         */
        const frontOf = foes => {
            const front = foes.filter(f => (f.rank ?? 0) === 0);
            return front.length ? front : foes;
        };
        const pickFrom = pool => pool[Math.floor(rng() * pool.length)];

        /** 도발자 — `taunt` 창(표식 — `skill_effects.stateOf`)이 켜진 생존 유닛 중 배열 순 첫 번째 (skill_design §9-2 기사 항) */
        const hasTaunt = list => list.find(p => p.hp > 0 && stateOf(p, 'taunt')) ?? null;

        /* ── 작전 카드 규칙 [2026-11-26 · R586 · PLAN_tactic_cards_impl §2 · §6 · battle_design §3-3 · INTERFACE §2-6 「작전 카드」] ──
           파티는 `tactics.party`를 사용한다. 적은 `tactics.enemy` 또는 그 라운드의 장소 카드로 같은 규칙을 사용한다.
           수치는 Rule 의 p1 ~ p3 뿐이다. 카드가 없으면(`tacOn` 거짓) 아래는 하나도 안 불린다 — 굴림 · 이벤트 · 유닛 필드가 안 생긴다.
           카드가 일하면 타임라인에 `{t, e: 'tactic', card, side, …}` 를 남긴다(모양은 INTERFACE §2-6 이벤트 표) */
        const sideList = S => (S === 'party' ? party : units.enemies);
        const otherSide = S => (S === 'party' ? 'enemy' : 'party');
        // 리더 — 파티 = 편성 첫 칸(런 내내 같은 유닛) · 적 = 라운드를 열 때 `tacRoundOpen` 이 고른다 · **라운드 도중 쓰러져도 새로 안 뽑는다**
        const partyLead = party[0] ?? null;
        let enemyLead = null;
        const leaderOf = S => (S === 'party' ? partyLead : enemyLead);
        // 라운드마다 비우는 장부 — 쐐기진 표식(쪽마다 하나) · 그 라운드에 한 번만 알리는 카드(`side|rule` — 일기토 · 독화살 · 불화살) · 거짓 후퇴를 쓴 유닛
        const tacMark = { party: null, enemy: null };
        const tacSaid = new Set();
        const tacRetreated = new Set();
        const curseStacks = { party: 0, enemy: 0 };
        const curseDeaths = new Set();
        const tacEvent = (card, side, extra) => timeline.push({ t: r1(t), e: 'tactic', card, side, ...extra });
        function aloneInFront(u, allies) {
            return (u.rank ?? 0) === 0 && !allies.some(x => x !== u && x.hp > 0 && !x.summon && (x.rank ?? 0) === 0);
        }

        // 수호자 — 전열 1 · 후열 2로 출전했으면 그때 후열이던 유닛이 그 전투 내내 덜 받는다 · 출전 때 자리만 본다(리더 · 쓰러짐 · 자리 이동 무관 · R635)
        function guardianKeep(d) {
            const card = deployed[d.side];
            if (card?.rule !== 'guardian' || !card.back.includes(d)) return 1;
            tacOnce(d.side, card, { d: d.key });
            return 1 - card.p1;
        }

        function guardDamage(d, dmg) {
            if (!tacOn || !(dmg > 0)) return dmg;
            const keep = guardianKeep(d);
            return keep === 1 ? dmg : Math.round(dmg * keep);
        }

        function applyTacticCurse(u) {
            const side = otherSide(u.side), stacks = curseStacks[side];
            const card = tacOf(side, 'dying_curse');
            if (stacks && card) {
                u.tacCurseKeep = (1 - card.p1) ** stacks;
                refreshDerived(u);
            }
            return u;
        }

        function curseOnDeath(u) {
            const card = tacOf(u.side, 'dying_curse');
            if (!card || curseDeaths.has(u) || curseStacks[u.side] >= card.p2) return;
            curseDeaths.add(u);
            const stacks = ++curseStacks[u.side];
            for (const foe of sideList(otherSide(u.side))) applyTacticCurse(foe);
            tacEvent(card.card, u.side, { u: u.key, stacks });
        }

        function updateGiant(side, emit = tacEvent) {
            const card = tacOf(side, 'giant');
            if (!card) return;
            const members = sideList(side).filter(u => !u.summon);
            const alive = members.filter(u => u.hp > 0);
            for (const u of members) {
                const active = alive.length === 1 && alive[0] === u;
                if (!u.stats || active === !!u.tacGiantBase) continue;
                const ratio = u.hp / u.hpMax;
                if (active) {
                    const stats = Object.fromEntries(Object.entries(u.stats).map(([k, v]) => [k, Math.round(v * (1 + card.p1))]));
                    const boosted = HS.withBattleStats(u, stats);
                    u.tacGiantBase = Object.fromEntries(Object.keys(boosted).map(k => [k, u[k]]));
                    Object.assign(u, boosted);
                } else {
                    Object.assign(u, u.tacGiantBase);
                    delete u.tacGiantBase;
                }
                refreshDerived(u);
                u.hp = ratio > 0 ? Math.max(1, Math.round(u.hpMax * ratio)) : 0;
                if (side === 'party') measureParty();
                emit(card.card, side, { u: u.key, active, stats: { ...u.stats }, hpMax: u.hpMax, dhp: u.hp, period: u.period });
            }
        }

        const tacOnce = (S, r, extra) => {
            const k = `${S}|${r.rule}`;
            if (tacSaid.has(k)) return;
            tacSaid.add(k);
            tacEvent(r.card, S, extra);
        };

        /**
         * 적 리더 [PLAN §2 「리더」] — 결투장 = 적 영웅 첫 칸 · PvE = **보스가 서면 보스**(스테이지보스 · 챕터보스 — 챕터보스 판의 정예 호위보다 먼저) ·
         *   아니면 정예 · 일반만이면 일반 전부 — 고른 무리 안에서 최대 체력이 가장 큰 적(같으면 전열 → 배열 앞) · 소환 제외 · rng 0
         */
        const pickEnemyLeader = () => {
            const list = units.enemies.filter(e => !e.summon);
            if (!list.length) return null;
            if (encounter) return list[0];
            const bosses = list.filter(e => e.grade === 'stage_boss' || e.grade === 'chapter_boss');
            const elites = list.filter(e => e.grade === 'elite');
            const pool = bosses.length ? bosses : elites.length ? elites : list;
            return pool.reduce((a, b) => (b.hpMax > a.hpMax || (b.hpMax === a.hpMax && (b.rank ?? 0) < (a.rank ?? 0)) ? b : a));
        };

        /**
         * 대상을 정하는 카드 — 사다리 맨 앞(지목 · 도발 · 문보다 먼저) · 고르면 타겟 rng 0 · 없으면 null.
         *   **일기토** — 우리 리더의 고르기는 적 리더(살아 있고 후보 안이면) · 그 라운드 처음 한 번 `tactic` 이벤트.
         *   **쐐기진** — 리더 아닌 동료의 고르기는 표식 적(표식이 살아 있고 후보 안이면) · 표식은 `tacWedge` 가 단다
         */
        function tacAim(u, foes) {
            const S = u.side;
            if (u === leaderOf(S)) {
                const r = tacOf(S, 'duel');
                const F = r ? leaderOf(otherSide(S)) : null;
                if (!F || F.hp <= 0 || !foes.includes(F)) return null;
                tacOnce(S, r, { a: u.key, d: F.key });
                return F;
            }
            const m = tacMark[S];
            return m && m.until > t + STEP_EPS && m.unit.hp > 0 && foes.includes(m.unit) ? m.unit : null;
        }
        /** 트로이 목마 — 우리 **후열**의 고르기는 전열 문 대신 **적 후열 문**(적 후열이 비면 null — 평소 문) · 굴림은 평소와 같은 1회 */
        const tacBackGate = (u, foes) => {
            if (!tacOf(u.side, 'trojan') || (u.rank ?? 0) === 0) return null;
            const back = foes.filter(f => (f.rank ?? 0) !== 0);
            return back.length ? back : null;
        };
        /** 쐐기진 표식 — 리더의 단일 직격(광역 타격이 아님)이 맞힌 산 적에 p1 초(다시 맞히면 그 적 · 그 시각부터 새로) · 같은 틱 같은 적이면 다시 안 알린다 · rng 0 */
        const tacWedge = (u, d) => {
            const S = u.side, r = tacOf(S, 'wedge');
            if (!r || u !== leaderOf(S)) return;
            const until = t + r.p1, m = tacMark[S];
            if (m && m.unit === d && m.until === until) return;
            tacMark[S] = { unit: d, until };
            tacEvent(r.card, S, { a: u.key, d: d.key, until: r1(until) });
        };
        /**
         * 방패벽 · 친위대 — **맞는 쪽 편의 카드**가 이 직격의 남은 몫 `rest`(배리어 앞 · 원소 보호막과 헌신이 가져간 뒤)를 나눈다 ·
         *   방패벽 = 맞는 유닛이 후열이면 `floor(rest × p1)` 를 산 전열(소환 제외)이 똑같이(사람마다 내림) · 친위대 = 맞는 유닛이 리더이고 **단일 직격**이면
         *   `floor(남은 것 × p1)` 를 체력(현재 HP)이 가장 높은 동료(리더 · 소환 제외 · 같으면 배열 앞)가. 한쪽에 둘 다 있으면 방패벽 → 친위대 순(게임은 방어 칸이 하나라 없다) ·
         *   `{sum, list: [[유닛, 양, 카드]]}` 또는 null · rng 0
         */
        const tacShare = (d, rest, spread, hostile) => {
            if (d.summon || !(rest > 0)) return null;
            const S = d.side, list = [];
            let left = rest, sum = 0;
            const sw = hostile && tacOf(S, 'shieldwall');
            if (sw && (d.rank ?? 0) !== 0) {
                const front = sideList(S).filter(x => x.hp > 0 && !x.summon && (x.rank ?? 0) === 0);
                const each = front.length ? Math.floor(Math.floor(left * sw.p1) / front.length) : 0;
                if (each > 0) { for (const x of front) list.push([x, each, sw.card]); sum += each * front.length; left -= each * front.length; }
            }
            const share = mutualCover(d, left);
            if (share) {
                list.push([share.mate, share.amount, share.card]);
                sum += share.amount;
                left -= share.amount;
            }
            const gd = hostile && tacOf(S, 'guard');
            if (gd && !spread && d === leaderOf(S)) {
                const mates = sideList(S).filter(x => x !== d && x.hp > 0 && !x.summon);
                const g = mates.length ? mates.reduce((a, b) => (b.hp > a.hp ? b : a)) : null;
                const amt = g ? Math.floor(left * gd.p1) : 0;
                if (amt > 0) { list.push([g, amt, gd.card]); sum += amt; }
            }
            return list.length ? { sum, list } : null;
        };
        function mutualCover(d, damage) {
            const cover = deployed[d.side];
            if (cover?.rule !== 'mutual_cover' || !cover.front.includes(d)) return null;
            const mate = cover.front.find(unit => unit !== d);
            const amount = Math.floor(damage * cover.p1);
            return mate.hp > 0 && amount > 0 ? { mate, amount, card: cover.card } : null;
        }

        function craneWing(d, damage) {
            const side = otherSide(d.side), card = deployed[side];
            if (card?.rule !== 'crane_wing' || (d.rank ?? 0) !== 0) return null;
            const amount = Math.floor(damage * card.p1);
            if (amount <= 0) return null;
            const back = sideList(d.side).filter(unit => unit.hp > 0 && (unit.rank ?? 0) !== 0);
            return back.length ? { back, amount, card: card.card, side } : null;
        }

        function landCraneWing(wing, a, from, ty, bar, by, copies = 1) {
            const total = wing.amount * copies;
            const each = Math.floor(total / wing.back.length), extra = total % wing.back.length;
            let landed = 0;
            for (const [i, unit] of wing.back.entries()) {
                const amount = each + (i < extra ? 1 : 0);
                landed += tacLand(a, unit, amount, wing.card, from, ty, bar, by, wing.side);
            }
            return landed;
        }

        function damageOverflow(d, damage, bar) {
            if (!bar) return loseHp(d, damage);
            const before = d.hp;
            const { absorbed } = applyDamage(d, damage);
            return d.hp > 0 ? 0 : Math.max(0, damage - absorbed - before);
        }

        // Both portions follow the source's barrier rule. A transferred portion is settled only once.
        function landWithCover(a, d, damage, ty, { bar = false, canShare = true, by = a?.key } = {}) {
            const wing = canShare && craneWing(d, damage);
            if (wing) damage -= wing.amount;
            const share = canShare && mutualCover(d, damage);
            if (share) damage -= share.amount;
            const ov = damageOverflow(d, damage, bar);
            let sharedDamage = wing ? landCraneWing(wing, a, d, ty, bar, by) : 0;
            if (share) sharedDamage += tacLand(a, share.mate, share.amount, share.card, d, ty, bar, by);
            return { damage, ov, sharedDamage };
        }

        /**
         * 나눠 받은 몫 하나 — 원래 피해의 배리어 규칙을 따르며 다시 나누지 않는다 ·
         *   `tactic` 이벤트(`from` = 원래 맞은 유닛) · 기여(때린 쪽 몫) · 쓰러짐 · rng 0
         */
        function tacLand(a, d, dmg, card, from, ty, bar = true, by = a?.key, side = d.side) {
            dmg = guardDamage(d, dmg);
            if (!(dmg > 0) || d.hp <= 0) return 0;
            const had = bar && !!d.barrier;
            const ov = damageOverflow(d, dmg, bar && !(side !== d.side && d.swarm));
            const ev = { t: r1(t), e: 'tactic', card, side, a: by, d: d.key, from: from.key, dmg, dhp: d.hp, ty };
            if (side !== d.side) ev.s = `tactic:${card}`;
            if (had) ev.bar = barrierSum(d);
            if (ov) ev.ov = ov;
            timeline.push(ev);
            const real = dmg - ov, ca = a && a.side !== d.side ? credit(a) : null, cd = credit(d);
            if (ca) ca.dealt += real;
            if (cd) cd.taken += real;
            noteTaken(d, a, real);
            t4Pick(a, d, dmg);   // 소매치기(탐욕 T4 ①) (R634)
            if (d.hp <= 0) { if (ca && d.side !== 'party' && !d.summon && !d.rewarded) ca.kills += 1; killHeal(a, d); downed(d); }
            return real;
        }
        /**
         * 거짓 후퇴 — 그 편 **전열**(소환 · 진형 붕괴 중 제외)의 체력 비율이 그 라운드 처음으로 p1 아래면 체력 비율이 가장 높은 후열(같으면 배열 앞)과 자리를 바꾼다 ·
         *   그 후열의 비율이 더 높을 때만 · 바꿀 짝이 없어도 그 라운드의 한 번은 쓴다 · 영웅마다 라운드당 한 번 · 원래 자리는 `tacHome` 이 들고 다음 라운드를 열 때 되돌린다 ·
         *   부르는 자리 — 직격이 끝날 때(맞은 편) · 틱마다 행동 앞(도트 · 반사 · 장치 피해 몫) · rng 0
         */
        const tacRetreat = S => {
            const r = tacOf(S, 'retreat');
            if (!r) return;
            const list = sideList(S);
            for (const x of list) {
                if (x.hp <= 0 || x.summon || (x.rank ?? 0) !== 0 || x.rankBase !== undefined || tacRetreated.has(x) || !(hpRatio(x) < r.p1)) continue;
                tacRetreated.add(x);
                const back = list.filter(y => y.hp > 0 && !y.summon && (y.rank ?? 0) !== 0 && y.rankBase === undefined);
                if (!back.length) continue;
                const w = back.reduce((a, b) => (hpRatio(b) > hpRatio(a) ? b : a));
                if (!(hpRatio(w) > hpRatio(x))) continue;
                if (x.tacHome === undefined) x.tacHome = x.rank ?? 0;
                if (w.tacHome === undefined) w.tacHome = w.rank ?? 0;
                x.rank = w.rank;
                w.rank = 0;
                tacEvent(r.card, S, { u: x.key, w: w.key, rank: { [x.key]: x.rank, [w.key]: w.rank } });
            }
        };
        /**
         * 독화살 · 불화살 — 상대 편을 친 **물리 직격**마다 그 원소 몫 p1 을 물리 → 원소 전환 몫(`formula.strike` 의 `conv`)으로 싣는다 ·
         *   스킬 창의 전환(원소 전환 오오라) 뒤에 붙어 몫의 합 1 자르기 안이다 · 없으면 null
         */
        const tacConv = u => {
            let list = null;
            for (const [rule, el] of [['poison_arrow', 'poison'], ['fire_arrow', 'fire']]) {
                const r = tacOf(u.side, rule);
                if (r) (list ??= []).push({ el, share: r.p1, tac: r });
            }
            return list;
        };
        /** 불화살 화상 — 전환이 실린 직격이 맞았고 대상이 살아 있으면(소환 제외) p2 확률(**rng 1회** · p2 ≥ 1 이면 0회) · 화상 = 이그나이트의 화상 행(원소 전환 오오라의 화상과 같은 줄) */
        const tacBurn = (u, d) => {
            const r = tacOf(u.side, 'fire_arrow');
            if (!r || !(r.p2 >= 1 || rng() < r.p2)) return;
            const x = statusX('mag_ignite_burn', `tactic:${r.card}`);
            if (x) rt.applyStatus(u, d, x, t);
        };
        /** 치중대 — 마신 양 `amt` 의 `floor(amt × p1)` 를 같은 편 산 다른 동료(소환 제외)가 똑같이(사람마다 내림) · `{card, to, each}` 또는 null(동료가 없거나 몫이 0) · rng 0 */
        const tacBaggage = (u, amt) => {
            const r = tacOf(u.side, 'baggage');
            if (!r) return null;
            const to = sideList(u.side).filter(x => x !== u && x.hp > 0 && !x.summon);
            const each = to.length ? Math.floor(Math.floor(amt * r.p1) / to.length) : 0;
            return each > 0 ? { card: r.card, to, each } : null;
        };
        /** 치중대 나눠 주기 — `tactic` 이벤트 뒤 동료마다 회복(`heal` · `s` = `tactic:<카드>` · 받는 쪽 체력 회복 +% · 화상 감소를 탄다 — 색욕 T4 나누기와 같은 길) */
        const tacBaggageGive = (u, bg) => {
            tacEvent(bg.card, u.side, { u: u.key, to: bg.to.map(x => x.key), amt: bg.each });
            for (const x of bg.to) advHeal(u, x, bg.each, `tactic:${bg.card}`);
        };
        /**
         * 라운드를 열 때 [PLAN §2] — ① 거짓 후퇴가 바꾼 자리 되돌리기(파티 — 적은 라운드마다 새로 선다) ② 장부 비우기 · 적 리더 고르기 ③ 쪽마다
         *   **기사 돌격**(산 전열의 다음 차례를 지금 — 게이지가 차기 시작하는 시각 · 경직 · 스턴 끝 · 한 틱 중 늦은 것까지 당긴다 · 후열은 p1 초 동안 게이지가 선다) ·
         *   **트로이 목마**(산 후열은 p1 초 동안 게이지가 선다 — 행동하지 않는다) · **거북 진형**(산 유닛 전원에 p1 초 동안 받는 피해 감소 p2 창 + 공속 −p3 창 — 조용한 창 ·
         *   공속은 다음 차례 예약부터 · INTERFACE §2-6 `period_pct`). 돌려주는 것 = `t` 없는 `tactic` 이벤트들(`round` · 오오라 창 뒤에 나간다) · rng 0
         */
        const tacRoundOpen = () => {
            const evs = [];
            const push = (card, side, extra) => evs.push({ e: 'tactic', card, side, ...extra });
            const rt0 = tacOf('party', 'retreat');
            if (rt0) {
                const home = {};
                for (const x of party) {
                    if (x.tacHome === undefined) continue;
                    const h = x.tacHome;
                    delete x.tacHome;
                    // 진형 붕괴가 걸린 채면 그 창이 끝날 때 돌아갈 자리를 집으로 고치고 지금 자리는 뒤집힌 집이다(창 규칙 그대로 — skill_effects `formation_break`)
                    if (x.rankBase !== undefined) { x.rankBase = h; x.rank = h === 0 ? 1 : 0; } else x.rank = h;
                    home[x.key] = x.rank;
                }
                if (Object.keys(home).length) push(rt0.card, 'party', { rank: home, back: true });
            }
            tacRetreated.clear();
            tacSaid.clear();
            tacMark.party = null;
            tacMark.enemy = null;
            enemyLead = pickEnemyLeader();
            for (const S of ['party', 'enemy']) {
                const card = deployed[S];
                const list = sideList(S).filter(x => x.hp > 0 && !x.summon);
                updateGiant(S, push);
                if (card && card.rule !== 'mutual_cover') {
                    const extra = {};
                    if (card.rule === 'rapid_deployment') {
                        extra.pull = {};
                        for (const u of list) {
                            const shift = primeGauge(u, card.p1);
                            if (shift > 0) extra.pull[u.key] = r1(shift);
                        }
                    } else if (card.rule === 'field_medics') {
                        for (const u of card.front) {
                            u.buffs['tac:field_medics'] = { stat: 'recv_pct', v: card.p1, until: Infinity, by: 'tactic', quiet: true };
                            refreshDerived(u);
                        }
                    } else if (card.rule === 'vanguard_barrier') {
                        const u = card.front[0];
                        if (u.hp > 0) {
                            const amt = barrierPut(u, 'tac:vanguard_barrier', Math.round(u.hpMax * card.p1), Infinity);
                            evs.push({ e: 'bar', u: u.key, amt });
                        }
                    } else if (card.rule === 'hammer_anvil') {
                        card.lastHit = null;
                    }
                    push(card.card, S, extra);
                }
                const front = list.filter(x => (x.rank ?? 0) === 0), back = list.filter(x => (x.rank ?? 0) !== 0);
                const hold = until => { for (const x of back) x.tacHold = Math.max(x.tacHold ?? 0, until); };
                const ch = tacOf(S, 'charge');
                if (ch && list.length) {
                    const pull = {};
                    for (const x of front) {
                        const floor = Math.max(TICK, x.fillAt - t, (x.stagUntil ?? 0) - t, (x.stunUntil ?? 0) - t);
                        const shift = x.next - floor;
                        if (!(shift > 0)) continue;
                        x.next -= shift;
                        x.fillAt -= shift;
                        pull[x.key] = r1(shift);
                    }
                    const until = t + ch.p1;
                    hold(until);
                    push(ch.card, S, { pull, units: back.map(x => x.key), until: r1(until) });
                }
                const tj = tacOf(S, 'trojan');
                if (tj && back.length) {
                    const until = t + tj.p1;
                    hold(until);
                    push(tj.card, S, { units: back.map(x => x.key), until: r1(until) });
                }
                const tu = tacOf(S, 'turtle');
                if (tu && list.length) {
                    const until = t + tu.p1;
                    for (const x of list) {
                        x.buffs['tac:turtle_dr'] = { stat: 'dr_pct', v: tu.p2, until, element: null, by: 'tactic', quiet: true };
                        x.buffs['tac:turtle_slow'] = { stat: 'period_pct', v: -tu.p3, until, element: null, by: 'tactic', quiet: true };
                        refreshDerived(x);
                    }
                    push(tu.card, S, { units: list.map(x => x.key), until: r1(until) });
                }
            }
            return evs;
        };

        /**
         * 단일 대상 선택 — 사다리는 **좁은 것부터**: 작전 카드(일기토 · 쐐기진 표식) → **지목**(결투 선언) → **도발** → 문(트로이 목마의 후열 문 · 전열 문) → 무작위.
         *   문 앞에서 고르면 **타겟 rng 를 쓰지 않는다**. 지목이 도발보다 먼저인 이유: 지목은 그 적 하나에게만 걸리는 개별 계약이고 도발은 적 전체에 거는 광역 규칙이라,
         *   좁은 쪽이 이기지 않으면 지목이 도발에 늘 먹혀 스킬이 죽는다 (skill_design §12-4).
         *   **지목 · 도발은 양쪽 같은 규칙이다** [2026-11-26 · R586 D13 — ~~적 측만 읽었다~~] — 몬스터 · 결투장 적의 도발도 파티의 고르기를 묶는다(battle_design §3-3)
         */
        function pickTarget(u, foes) {
            if (tacOn) {
                const x = tacAim(u, foes);
                if (x) return x;
            }
            // 상대 편 — 런타임의 적 목록(매혹(색욕 T4 ②)이 뒤집은 공격 한 번이면 같은 편 · R634 · 그 밖엔 종전과 같은 배열)
            const foeSide = rt.foesOf(u);
            const duel = stateOf(u, 'duel')?.[1];      // 지목 창(표식) — 첫 창의 건 자 `by`
            if (duel) {
                const marked = foeSide.find(p => p.key === duel.by && p.hp > 0);
                if (marked) return marked;
            }
            const tn = hasTaunt(foeSide);
            if (tn) return tn;
            // **전열 우선 — 하드 게이트** [확정 2026-09-09 사용자 지시 · battle_design §3-1].
            //   전열(rank 0) 생존자가 하나라도 있으면 **후열은 대상이 되지 않는다**. 전열이 전멸해야 뒤가 열린다.
            //   굴림은 여전히 **1회**다 — 바뀐 것은 모집단뿐이라 rng 소비 수열이 안 밀린다 (INTERFACE §5-2) · 트로이 목마의 후열 문도 같은 1회
            const gate = tacOn ? tacBackGate(u, foes) : null;
            const pool = gate ?? frontOf(foes);
            if (deployed[u.side]?.rule === 'pursuit' && pool.length > 1) {
                const lowest = Math.min(...pool.map(hpRatio));
                return pickFrom(pool.filter(x => hpRatio(x) === lowest));
            }
            return pickFrom(pool);
        }

        /** 피해 적용 — 배리어(HP 밖 흡수 풀)가 먼저 먹고 남은 몫만 HP 를 깎는다 · 조각은 먼저 끝나는 것부터(R517) */
        function applyDamage(target, dmg) {
            const absorbed = barrierTake(target, dmg);
            target.hp = Math.max(0, target.hp - (dmg - absorbed));
            if (target.hp <= 0) advSave(target);   // 버티기 · 헌신(HP 1) — 쓰러질 피해에서 세운다 (2026-11-14 R471 · 창이 없으면 아무 일도 없다)
            return { absorbed };
        }

        /** 비직격 피해 — HP 에서 바로 뺀다(배리어 없음 · §9-6). 돌려주는 것은 **넘친 몫**(남은 HP 밖으로 넘친 양 · 쓰러뜨렸을 때만 0 초과) —
         *  기여 · 쓰러짐 기록은 `dmg − 넘친 몫`(실제로 깎은 값)을 센다 [2026-10-23 · R326 · INTERFACE §2-6 `ov`] */
        function loseHp(d, dmg) {
            // 파리 떼면 첫 산 파리가 받는다 — 넘친 몫 = 그 파리 HP 밖으로 넘친 양(뭉칠 때 안 돌아온다) (2026-10-29 · R380)
            if (d.swarm) return swarmTake(d, dmg, false).ov;
            const ov = Math.max(0, dmg - d.hp);
            d.hp = Math.max(0, d.hp - dmg);
            if (d.hp <= 0 && advSave(d)) return 0;   // 버티기 · 헌신(HP 1) — 비직격에도 (R471)
            return ov;
        }

        /**
         * 파리 떼 [2026-10-29 · R380 · skill_design §12-9 스웜 · INTERFACE §2-6 「장 보스 고유 넷의 장치」] — **한 자리 안에 몸이 여럿**.
         *   유닛은 하나 그대로(대상 · 자리 · 판 크기 불변)이고 `u.swarm = {key, v, hp: [마리마다], hp0}` 가 몸을 든다 · 창(`swarm`)이 열고 만료가 닫는다.
         *   여는 순간 마리마다 HP = 지금 HP × 값(반올림 · 1 이상) · 마리 수 = [balance.csv:swarm_fly_count]. 본체 HP 는 창 동안 그대로다.
         *   **받는 피해** — `spread`(여럿을 치는 공격 대상 · 평타 광역)면 산 파리마다 그 피해 · 아니면 첫 산 파리 하나(직격 · 비직격 같다).
         *   파리가 다 쓰러지면 본체 HP 가 0 이 되고 평소 쓰러짐을 지난다(보상 · 사건) · 닫히면 파리 HP 합 ÷ 연 순간 합의 비율로 본체가 닳는다(1 아래로는 안 간다).
         *   이벤트 `fly`(`u`, `hp`) — 파리 HP 가 바뀔 때마다 · `swarmEnd`(`u`, `dhp`) — 뭉쳤다. rng 0
         */
        const swarmOpen = (u, x, ev) => {
            const each = Math.max(1, Math.round(u.hp * x.value));
            const hp = Array.from({ length: B.swarm_fly_count }, () => each);
            u.swarm = { key: x.status ?? x.id, v: x.value, hp, hp0: each * hp.length };
            ev.fly = hp.slice();
        };
        const swarmClose = (u, at) => {
            const sw = u.swarm;
            if (!sw) return;
            u.swarm = null;
            const left = sw.hp.reduce((a, b) => a + b, 0);
            if (left > 0) u.hp = Math.max(1, Math.round(u.hp * left / sw.hp0));
            timeline.push({ t: r1(at), e: 'swarmEnd', u: u.key, dhp: u.hp });
        };
        /** 파리에게 피해 — `{absorbed: 0, took, ov}` · `took` = 실제로 깎은 파리 HP 합 · `ov` = 맞은 파리 HP 밖으로 넘친 양의 합 */
        function swarmTake(u, dmg, spread) {
            const sw = u.swarm;
            let took = 0, ov = 0;
            for (let i = 0; i < sw.hp.length; i++) {
                if (sw.hp[i] <= 0) continue;
                const cut = Math.min(sw.hp[i], dmg);
                took += cut;
                ov += dmg - cut;
                sw.hp[i] -= cut;
                if (!spread) break;
            }
            timeline.push({ t: r1(t), e: 'fly', u: u.key, hp: sw.hp.slice() });
            if (sw.hp.every(h => h <= 0)) { u.swarm = null; u.hp = 0; }
            return { absorbed: 0, took, ov };
        }

        /**
         * 물리 경직 [2026-09-17 · R110 · battle_design §2-3] — **행동 차례만** 늦춘다. 스킬 쿨(`readyAt` 은 절대 시각) · 창 · 재생 · 물약은 그대로 돈다
         *   (쿨까지 멈추는 것은 스턴이다). 길이는 [balance.csv:stagger_sec] 고정 × (1 − 타격 회복) — 피해에 비례하지 않고, 0 이하면 면역이다.
         *   타격 회복은 **비율**이다(0.5 = 50% · R111 단위 규약 — `/ 100` 을 붙이지 않는다).
         * 멈추는 방법은 **행동 예약(`next`)을 미는 것**이다 — 틱을 건너뛰면 같은 틱에 먼저 행동한 유닛과 아직 안 한 유닛의 경직이 한 틱 갈리지만,
         *   예약을 밀면 배열 순서와 무관하게 차례가 정확히 그만큼 늦는다.
         * 경직 중에 다시 걸리면 **끝나는 시각만 새로 잡는다**(남은 시간에 더하지 않는다) — 그래서 옛 끝과 새 끝의 차이만 민다 · 새 끝이 더 이르면 아무것도 안 한다(2026-10-17). rng 0
         * `a` = 경직을 건 쪽 — **경직 시간 증가**(`a.staggerDur` · 무기 시기 ③ · 2026-10-05 R206)가 길이에 곱해진다. 0 · 모름이면 ×1 이라 종전 값이다
         *   **출처 안에서 더하고 출처끼리 곱한다** [2026-11-27 사용자 「출처마다 내부적으로 합한다음에 곱으로」 · R601 · battle_design §2-3] —
         *   `a.staggerDur` = 도감 밖 출처(장비 · 마스터리 · 전술)를 이미 곱한 값 · 도감 = 옵션 몫(`a.staggerDurCodex`) + 종족 몫이 한 괄호
         *   도감 Lv2 [2026-10-22 · R314] — 파티가 그 종족에 거는 경직 = 도감 괄호에 더하고 · 그 종족이 파티에 거는 경직 = 타격 회복에 더한다(종족 몫은 몬스터가 든다)
         *   `fhrCond` = 그 타격의 마스터리 조건부 타격 회복(오만 T3 · R468) — 때리기 전 HP 로 판정한 값을 `strikeOnce` 가 넘긴다 · 0 이면 종전과 같다
         */
        function stagger(u, a = null, fhrCond = 0, sec = null) {
            const sd = a?.staggerDur ?? 0;
            const sdCx = (a?.staggerDurCodex ?? 0) + (a?.side === 'party' ? u.codex?.fight.stagger_dur_pct ?? 0 : 0);
            const fh = u.fhr + fhrCond + (u.side === 'party' ? a?.codex?.fight.fhr ?? 0 : 0);
            // `sec` = 장치가 정한 경직 길이(사자후 · 덫 · 재장전 · 관통 · 소탕 · 반격 — 2026-11-14 R471) · 없으면 [balance.csv:stagger_sec] ·
            //   받는 쪽 장치(휠윈드 · 강신 · 금강 — `advStaggerMult` · 0 = 면역)를 곱한다 · 없으면 1 이라 종전 값
            const sm = advStaggerMult(u);
            const dur = (sec ?? B.stagger_sec) * (sd ? 1 + sd : 1) * (sdCx ? 1 + sdCx : 1) * Math.max(0, 1 - fh) * sm;
            if (!(dur > 0)) return;
            const end = t + dur;
            // 늦게 끝나는 쪽만 [2026-10-17] — 경직 시간 증가(R206)로 걸 때마다 길이가 달라져, 짧은 경직이 긴 경직을 덮으면 `end − from` 이 음수가 되어
            //   차례를 오히려 당기고 끝을 줄였다(경직 중에 마법 무기가 칸을 썼다). 스턴(`stun`)과 같은 규칙 — 더 일찍 끝나는 경직은 차례 · 끝을 안 건드린다.
            //   이벤트는 남긴다 — 「경직이 걸릴 피해면 그 hit 바로 뒤에 stagger」 계약 그대로이고 `until` 은 **지금 걸린 끝**이다(재생이 그 시각까지 경직으로 그린다).
            //   끝이 같으면 종전 그대로 — 0 만큼 밀고 이벤트를 남긴다(같은 틱에 여러 대 맞는 판)
            if (end < u.stagUntil) { timeline.push({ t: r1(t), e: 'stagger', u: u.key, until: r1(u.stagUntil) }); return; }
            // 스턴과 누적하지 않는다 [2026-09-28 · R178 · battle_design §2-7] — 스턴이 더 늦게 끝나면 그 뒤로 넘는 몫만 민다. 스턴이 없으면 종전 그대로
            const from = Math.max(u.stagUntil, t);
            u.next += u.stunUntil > from ? Math.max(0, end - u.stunUntil) : end - from;
            u.stagUntil = end;
            timeline.push({ t: r1(t), e: 'stagger', u: u.key, until: r1(end) });
        }

        /**
         * 스턴 [2026-09-28 · R178 · battle_design §2-7] — **행동 차례와 스킬 쿨을 함께 멈춘다**(경직은 차례만). 런타임이 스턴 창을 건 뒤 부른다(`ctx.stun`).
         *   · 또 걸리면 늦게 끝나는 쪽 — `end ≤ stunUntil` 이면 아무것도 안 민다
         *   · 행동 예약 — 경직 · 스턴 중 **더 늦게 끝나는 것 뒤로 넘는 몫만** 민다(누적하지 않는다 — 경직 1초 남은 유닛에 스턴 2초면 2초 뒤에 풀린다)
         *   · 스킬 쿨 — **아직 안 준비된 칸만** 스턴이 늘어난 만큼 민다(준비된 칸은 준비된 채 기다린다)
         *   재생 · 물약 · 창 시간은 그대로 흐른다 · rng 0
         * @returns 민 쿨 초 — `buff` 이벤트의 `cd`(재생기가 칸의 준비 시각에 더한다)
         */
        function stun(u, end) {
            const from = Math.max(u.stunUntil ?? 0, t);
            if (!(end > from)) return 0;
            const block = Math.max(from, u.stagUntil ?? 0);
            if (end > block) u.next += end - block;
            const cd = end - from;
            for (const a of u.actives) if (a.readyAt > t + EPS) a.readyAt += cd;
            u.stunUntil = end;
            return cd;
        }

        /**
         * 정신 집중의 한 틱 [2026-10-22 · 사용자 「도트딜로」 · 「직격」 · 간격 「0.5초마다」 · battle_design §3-2] — 열린 동안 그 유닛은 차례 · 칸 충전을 건너뛰고(`next` 가 선다)
         *   여기서 `acc` 를 쌓아 `iv`(끊어 치기 [balance.csv:channel_strike_sec] · 계속 닳기 [balance.csv:channel_tick_sec] · 모으기 그 스킬의 `chargeSec`)마다
         *   한 방(`rt.chanHit` — `chan` 이벤트 · 직격 굴림)을 친다. **경직 · 스턴 중엔 안 쌓는다**(빔이 선다) · 끊어 치기도 초 시계다(2026-10-30 R392 — ~~행동 주기~~).
         *   살아 있는 적이 없으면 치지 않는다(라운드가 끝나는 틱) · 마지막 방이면 `chanHit` 이 같은 틱에 닫는다 · rng 는 한 방의 직격 굴림뿐
         */
        function chanTick(u) {
            if (u.stagUntil > t + STEP_EPS || (u.stunUntil ?? 0) > t + STEP_EPS) return;
            const c = u.chan;
            c.acc += TICK;
            if (c.acc + STEP_EPS < c.iv) return;
            c.acc -= c.iv;
            if (rt.alive(rt.foesOf(u)).length) rt.chanHit(u, t);
        }

        /**
         * 마법 무기의 한 틱 — **칸 충전식** [2026-10-02 · 사용자 확정 · R200 · battle_design §3 — ~~찬 채로 기다렸다가 준비되는 틱에 시전~~(R198)].
         *   ① 채우기 — 칸이 상한([balance.csv:cast_charge_max]) 밑이면 게이지(`next`)가 돌고, 다 차면 칸 하나 · `charge` 이벤트 · 다음 칸을 새로 채운다.
         *      칸이 다 차면 게이지가 선다(`next` 를 안 줄인다 — 그 값은 시전이 다시 세운다)
         *   ② 시전 — 칸이 있고 · 경직 · 스턴이 아니고 · 고를 스킬이 있으면 칸 하나를 쓰고 시전한다. **틱 하나에 하나** — 쌓인 칸만큼 틱마다 연달아 나간다.
         *      다 찬 채 서 있던 게이지는 이 순간 다시 돈다 · 차던 게이지는 안 건드린다(충전식). `act` 가 아무것도 안 했으면(적이 없다) 칸을 되돌린다
         *   경직 · 스턴은 `next` 를 밀어 채우기를 멈춘다(`stagger` · `stun` 그대로) — 시전은 위 조건이 막는다.
         *   ③ 시전 뒤 [2026-10-05 · R208 · INTERFACE §2-6 「죄종 계열 옵션」] — **시전 칸 충전**(`castRefund > 0` 이면 **rng 1회** · 터지면 칸 +1 · `charge` 이벤트) →
         *      **시전 누적**(`castStack > 0` 이면 겹 +1 · 상한 [balance.csv:cast_stack_max] · 창 `cx:cast_stack` = 데미지 % 괄호의 덧셈 · rng 0).
         *      둘 다 옵션이 없으면 아무 일도 없다 — 그 밖에 rng 0
         */
        function chargeTick(u, waitForTurn) {
            // 정신 집중이 열린 동안은 여기 안 온다 — 행동 순회가 `chanTick` 으로 돌린다(칸이 안 찬다 · 2026-10-30 R392 — ~~끊어 치기는 `next` 가 방 사이 시계~~)
            // 칸 상한 — 공세 오오라 덤(마법 무기 아군 칸 +n · 창의 `chargeAdd` · 2026-11-14 R471)이 더한다 · 없으면 0
            const max = B.cast_charge_max + advChargeAdd(u);
            if (u.charges < max) {
                u.next -= TICK;
                if (u.next <= STEP_EPS) {
                    u.next = u.period;
                    u.charges += 1;
                    timeline.push({ t: r1(t), e: 'charge', u: u.key, ch: u.charges });
                }
            }
            // 멈춤 판정은 끝 시각과 같은 여유로 — `t += TICK` 의 누적 오차가 틱 하나를 더 막지 않게 (#69 와 같은 이유)
            if (waitForTurn || u.charges <= 0 || u.stagUntil > t + STEP_EPS || (u.stunUntil ?? 0) > t + STEP_EPS || !rt.pick(u, t)) return;
            const full = u.charges >= max;
            u.charges -= 1;
            if (!rt.act(u, t)) { u.charges += 1; return; }
            if (u.steady) u.steady = false;   // 첫 원정의 버티는 몬스터 — 첫 시전을 했다 · 이제 평소대로 쓰러진다 (R623)
            openingTurn = null;
            if (full) u.next = u.period;
            // 저절로 넘어가는 책장(마법사 마스터리 T4 ② · `adv.cast_refill_chance` · R437)은 무기의 시전 칸 충전과 같은 굴림에 더한다 — 둘 다 없으면 굴리지 않는다
            const refill = (u.castRefund ?? 0) + (u.adv?.cast_refill_chance ?? 0);
            if (refill > 0 && rng() < refill && u.hp > 0 && u.charges < max) {
                u.charges += 1;
                timeline.push({ t: r1(t), e: 'charge', u: u.key, ch: u.charges });
            }
            if (u.castStack > 0 && u.hp > 0) {
                u.castStacks = Math.min(B.cast_stack_max, (u.castStacks ?? 0) + 1);
                u.buffs['cx:cast_stack'] = { stat: 'atk_pct', v: u.castStack * u.castStacks, until: Infinity, element: null, by: u.key, quiet: true };
                refreshDerived(u);
            }
        }

        /**
         * 중독 틱 한 유닛 [2026-09-28 · R178 · battle_design §2-6] — 가장 센 중독 창(`strongestOf`)이 있으면 `dotAcc` 를 쌓고
         *   [balance.csv:dot_tick_sec] 에 닿을 때마다 `초당 피해 × 간격` 을 **독 저항만** 거쳐 HP 에서 바로 뺀다 —
         *   비직격(battle_design §9-6): 배리어 · 방어 · 피해 감소 · 적중 · 치명 · 흡혈 · 반사 · 경직 · 훅 없음. 중독이 없으면 누산을 비운다.
         *   기여 · 처치는 그 창을 건 유닛의 몫(자리에 없으면 없다) · 쓰러지면 `down`(처치 정산의 드롭 굴림이 이 자리 — INTERFACE §5-2). 그 밖에 rng 0
         */
        function poisonTick(u) {
            const w = strongestOf(u, 'poison');
            if (!w) { u.dotAcc = 0; return; }
            u.dotAcc = (u.dotAcc ?? 0) + TICK;
            if (u.dotAcc + EPS < B.dot_tick_sec) return;
            u.dotAcc -= B.dot_tick_sec;
            const resist = F.appliedResist(u.res?.poison ?? 0, u.resMaxBonus ?? 0, u.resMaxEl?.poison ?? 0);
            const src = unitByKey(w.by);
            const incoming = guardDamage(u, formationDamage(src, u, F.indirect(w.v * B.dot_tick_sec * (1 - resist))));
            const { damage: dmg, ov } = landWithCover(src, u, incoming, 'poison', { by: w.by });
            const ev = { t: r1(t), e: 'dot', a: w.by, d: u.key, k: 'poison', s: w.s, dmg, dhp: u.hp, ty: 'poison' };
            if (ov) ev.ov = ov;
            timeline.push(ev);
            const ca = src ? credit(src) : null, cd = credit(u);
            if (ca) ca.dealt += dmg - ov;
            if (cd) cd.taken += dmg - ov;
            noteTaken(u, src, dmg - ov);
            t4Pick(src, u, dmg);   // 소매치기(탐욕 T4 ①) — 도트 한 틱도 한 번 (R634)
            if (u.hp <= 0) {
                if (ca && u.side !== 'party' && !u.summon && !u.rewarded) ca.kills += 1;
                killHeal(src, u);
                downed(u);
            }
        }

        /**
         * 오오라 피해 틱 한 유닛 [2026-10-16 · R249 · skill_design §12-4 홀리 파이어 · INTERFACE §2-6 「기본 스킬 50 의 장치」] — 첫 `pulse` 창이 있으면 `pulseAcc` 를 쌓고
         *   [balance.csv:aura_pulse_sec] 에 닿을 때마다 그 유닛의 생존 적마다(배열 순) `공격력 중앙값 × 창 값` 을 **그 원소의 저항만** 거쳐 HP 에서 바로 뺀다 —
         *   중독과 같은 비직격(배리어 · 방어 · 피해 감소 · 적중 · 치명 · 흡혈 · 반사 · 경직 · 훅 없음). 기여 · 처치는 이 유닛의 몫 · 쓰러지면 `down`.
         *   창이 없으면 누산을 비운다. 그 밖에 rng 0(처치 정산의 드롭 굴림만 — INTERFACE §5-2)
         *   창은 오오라(홀리 파이어)도 차례 스킬의 시간 있는 창(인페르노 · 2026-11-13 R462)도 같다 — 시전자를 묶지 않는다.
         *   창이 반지 태그 데미지(`tagDmg`)를 들면 직격처럼 **데미지 % 괄호 안에** 더한다 — 공격력 양끝은 이미 `1 + dmgPct` 가 곱해진 값이다
         */
        function pulseTick(u) {
            const w = stateOf(u, 'pulse')?.[1];
            if (!w) { u.pulseAcc = 0; return; }
            // 시간 있는 창(인페르노 · R462)은 **깔자마자 탄다** — 새 창의 첫 틱에 한 번 · 그 뒤 간격마다(틱 수 = 창 길이 ÷ 간격 · 툴팁 「{s} 동안 {t}초마다」 그대로).
            //   오오라(끝없는 창 · 홀리 파이어)는 종전대로 간격이 찬 뒤 첫 틱
            if (w !== u.pulseWin) { u.pulseWin = w; if (Number.isFinite(w.until)) u.pulseAcc = B.aura_pulse_sec - TICK; }
            u.pulseAcc = (u.pulseAcc ?? 0) + TICK;
            if (u.pulseAcc + EPS < B.aura_pulse_sec) return;
            u.pulseAcc -= B.aura_pulse_sec;
            const el = w.element ?? 'fire';
            let base = ((u.atkMin ?? 0) + (u.atkMax ?? 0)) / 2 * w.v;
            if (w.tagDmg) {
                const br = 1 + (u.dmgPct ?? 0);
                if (br > 0) base *= (br + w.tagDmg) / br;
            }
            const ca = credit(u);
            for (const d of alive(rt.foesOf(u))) {
                const resist = F.appliedResist(d.res?.[el] ?? 0, d.resMaxBonus ?? 0, d.resMaxEl?.[el] ?? 0);
                const incoming = guardDamage(d, formationDamage(u, d, F.indirect(base * (1 - resist))));
                if (!(incoming > 0) || d.hp <= 0) continue;
                const { damage: dmg, ov } = landWithCover(u, d, incoming, el);
                const ev = { t: r1(t), e: 'dot', a: u.key, d: d.key, k: 'pulse', s: w.s, dmg, dhp: d.hp, ty: el };
                if (ov) ev.ov = ov;
                timeline.push(ev);
                const cd = credit(d);
                if (ca) ca.dealt += dmg - ov;
                if (cd) cd.taken += dmg - ov;
                noteTaken(d, u, dmg - ov);
                t4Pick(u, d, dmg);   // 소매치기(탐욕 T4 ①) (R634)
                if (d.hp <= 0) {
                    if (ca && d.side !== 'party' && !d.summon && !d.rewarded) ca.kills += 1;
                    killHeal(u, d);
                    downed(d);
                }
                if (u.hp <= 0) break;
            }
        }

        /* ── 정예 강화 [2026-11-17 · R528 · monster_design §6-1 · INTERFACE §2-6 「정예 강화」] ──
           유닛 `enchant {el, kind}` 를 든 적만 돈다(나이트메어부터의 정예 · 결투장 · 소환 · 영웅은 없다). 갈래는 든 무기 — `phys` 물리 무기 · `mag` 마법 무기(지원형 포함).
             물리: 화염 · 독 = 물리 직격마다 그 원소 몫을 더한다(`strikeOnce` 의 `conv` · `add`) · 냉기 = 이 정예를 때린 유닛 결빙 + 냉기 피해 · 전기 = 맞은 유닛 뒤 자리의 다른 유닛에게 전기 피해(`enchStruck`)
             마법: 화염 = 쓰러질 때 상대 편 전원 화염 피해 · 독 = 쓰러지면 상대 편 전원 중독(`enchDeath`) · 냉기 = 살아 있는 동안 상대 편 전원 행동 속도 −(`frostSync`) ·
                   전기 = 간격마다 무작위 상대 하나 번개(`enchTick` — **rng 1회** · INTERFACE §5-2)
           세기 바탕 = 그 정예의 공격력 중앙값 × 능력치 계수(`mainMult` — 물리 무기 = 힘 · 마법 무기 = 지능) — 오오라 피해의 바탕에 능력치 계수를 더했다 · 키는 `elite_enchant_*` */
        /* @include enchant */
        const enchPower = u => ((u.atkMin ?? 0) + (u.atkMax ?? 0)) / 2 * (u.mainMult ?? 1);
        /** 강화가 낸 창 · 이벤트의 `s` — 재생기가 강화 칩의 그림 · 이름으로 읽는다 */
        const enchSrc = el => `elite:${el}`;
        /** 원소 장치 피해 하나 — 그 원소 저항만 거쳐 HP 에서 바로(오오라 피해와 같은 비직격 · 배리어 · 방어 · 피해 감소 · 적중 · 치명 · 흡혈 · 반사 · 훅 없음 · `dot`(`k: adv`)) · rng 0 */
        function enchLand(a, d, el, base) {
            if (!(base > 0) || d.hp <= 0) return;
            const resist = F.appliedResist(d.res?.[el] ?? 0, d.resMaxBonus ?? 0, d.resMaxEl?.[el] ?? 0);
            const dmg = F.indirect(base * (1 - resist));
            if (dmg > 0) advLand(a, d, formationDamage(a, d, dmg), enchSrc(el), el, false);
        }
        /** 튀는 번개가 갈 자리 — 맞은 유닛 편의 산 유닛(소환 제외 · 맞은 유닛 빼고) 중 **뒤 열** 첫째 · 없으면 첫째 · 없으면 null · rng 0 */
        const chainNext = d => {
            const side = alive(rt.alliesOf(d)).filter(x => x !== d && !x.summon);
            return side.find(x => (x.rank ?? 0) > (d.rank ?? 0)) ?? side[0] ?? null;
        };
        /** 직격이 맞은 뒤(물리 갈래) — 냉기: 맞은 쪽이 냉기 정예면 때린 쪽(소환 제외)에게 기본 결빙 + 냉기 피해 · 전기: 때린 쪽이 전기 정예고 물리 직격이면 뒤 자리 하나에게 전기 피해 · rng 0 */
        function enchStruck(u, target, hitType, mult) {
            const tc = target.enchant;
            if (tc?.kind === 'phys' && tc.el === 'cold' && target.hp > 0 && u.hp > 0 && !u.summon) {
                if (BASE_FREEZE) rt.applyStatus(target, u, { ...BASE_FREEZE, id: enchSrc('cold') }, t);
                enchLand(target, u, 'cold', enchPower(target) * B.elite_enchant_back_mult);
            }
            const uc = u.enchant;
            if (uc?.kind === 'phys' && uc.el === 'lightning' && hitType === 'physical' && u.hp > 0) {
                const next = chainNext(target);
                if (next) enchLand(u, next, 'lightning', enchPower(u) * (mult ?? 1) * B.elite_enchant_chain_pct);
            }
        }
        /** 쓰러질 때(마법 갈래 · `downed` 의 사건 뒤) — 화염 = 상대 편 전원(소환 제외) 화염 피해 · 독 = 같은 대상에게 중독(독 저항 · 중독 시간 감소 · 매력이 막는다) ·
         *  냉기 = 서리 오라를 다시 맞춘다 · 한 마리당 한 번(되살아난 무리의 두 번째 쓰러짐은 안 터진다 — 보상 규칙과 같다) · rng 0 */
        function enchDeath(u) {
            const en = u.enchant;
            if (en.kind !== 'mag') return;
            if (en.el === 'cold') { frostSync(); return; }
            if ((en.el !== 'fire' && en.el !== 'poison') || u.enchantSpent) return;
            u.enchantSpent = true;
            const foes = alive(rt.foesOf(u)).filter(x => !x.summon);
            if (en.el === 'fire') {
                const base = enchPower(u) * B.elite_enchant_blast_mult;
                for (const d of foes) enchLand(u, d, 'fire', base);
                return;
            }
            for (const d of foes) if (d.hp > 0) rt.applyStatus(u, d, { id: enchSrc('poison'), status: 'elite_cloud', stat: 'poison', value: B.elite_enchant_cloud_mult,
                dps: enchPower(u) * B.elite_enchant_cloud_mult, dur: B.elite_enchant_cloud_sec, element: 'poison', roundEnd: 'keep', ailment: 'poison' }, t);
        }
        /** 서리 오라(마법 냉기) — 산 마법 냉기 정예가 하나라도 서 있으면 파티(소환 제외) 전원에게 행동 속도 창 하나(여럿이어도 하나 · 시간 없음 — 시간 감소 · 매력이 안 듣는다 ·
         *  막는 길은 그 정예를 잡는 것) · 없으면 걷는다 · 바뀔 때만 `buff` · `buffEnd` · 틱마다 · 쓰러질 때 부른다 · rng 0 */
        const FROST = 'elite:frost';
        function frostSync() {
            const src = units.enemies.find(e => e.hp > 0 && e.enchant?.kind === 'mag' && e.enchant.el === 'cold') ?? null;
            for (const p of party) {
                if (p.summon) continue;
                const had = !!p.buffs[FROST];
                if (src && !had && p.hp > 0) {
                    const v = -B.elite_enchant_frost_pct;
                    p.buffs[FROST] = { stat: 'period_pct', v, until: Infinity, element: null, by: src.key, s: FROST, foe: true, quiet: true };
                    refreshDerived(p);
                    timeline.push({ t: r1(t), e: 'buff', u: p.key, s: FROST, stat: 'period_pct', v, until: null });
                } else if (!src && had) {
                    delete p.buffs[FROST];
                    refreshDerived(p);
                    timeline.push({ t: r1(t), e: 'buffEnd', u: p.key, s: FROST });
                }
            }
        }
        /* @end */
        /** 늪 [2026-11-17 · R533 · skill_design §12-9 · INTERFACE §2-6 「장 보스 고유 넷의 장치」 — 델리게이트 대체] — 편마다 `mire` 오오라(자기 창 · `foe` 아님 · 양수)를
         *  든 산 유닛이 있으면 **상대 편 전원**(소환 제외)에게 느려짐 창 하나(`MIRE` · 음수 · 시간 없음 · 여럿이 들면 가장 큰 값 · 같으면 배열 순 앞)를 맞추고 없으면 걷는다.
         *  창은 능력치 표가 둔화 합 · `coolSlow` 로 읽는다(skill_effects) · 값이 바뀔 때만 `buff` · `buffEnd` · 틱마다 부른다(서리 오라 뒤) · rng 0 */
        const MIRE = 'foe:mire';
        function mireSync() {
            for (const [own, foes] of [[party, units.enemies], [units.enemies, party]]) {
                let src = null, v = 0;
                for (const x of own) {
                    if (x.hp <= 0) continue;
                    for (const b of Object.values(x.buffs)) if (b.stat === 'mire' && !b.foe && b.v > v) { v = b.v; src = { key: x.key, s: b.s }; }
                }
                for (const p of foes) {
                    if (p.summon) continue;
                    const cur = p.buffs[MIRE];
                    if (src && p.hp > 0) {
                        if (cur && cur.v === -v) continue;
                        p.buffs[MIRE] = { stat: 'mire', v: -v, until: Infinity, element: null, by: src.key, s: src.s, foe: true, quiet: true };
                        refreshDerived(p);
                        timeline.push({ t: r1(t), e: 'buff', u: p.key, s: src.s, stat: 'mire', v: -v, until: null });
                    } else if (!src && cur) {
                        delete p.buffs[MIRE];
                        refreshDerived(p);
                        timeline.push({ t: r1(t), e: 'buffEnd', u: p.key, s: cur.s });
                    }
                }
            }
        }
        /** 적진에 깐 창 [2026-11-18 · R550 · INTERFACE §2-6 「적진에 까는 창」 · 사용자 「나에게 버프가 아니라 상대에게 디버프가 들어가야지」] —
         *  `field` 창(시전자가 든 조용한 창 — 인페르노 · 블리자드 · `skill_runtime.openWindow`)을 든 **산** 유닛을 편마다 스킬별로 모아(여럿이면 늦게 끝나는 쪽 · 같으면 배열 순 앞)
         *  **상대 편 산 유닛 전원**(소환 포함 — 틱이 치는 대상과 같다)에게 표시 창 `field:<스킬>` 하나를 맞춘다 — 창은 아무것도 안 민다(`quiet` · `foe` 아님 — 정화가 안 지운다) ·
         *  끝(`end`)이 바뀔 때만 `buff`(`stat: field` · 음수 · `until` = 시전자 창 끝) · 깐 쪽이 다 사라지면(만료 · 라운드 경계 · 쓰러짐) `buffEnd` · 쓰러진 유닛은 안 건드린다 ·
         *  시전 순간(`ctx.fieldOpened`)과 틱마다(늪 뒤) 부른다 · rng 0 */
        const FIELD = 'field:';
        function fieldSync() {
            for (const [own, foes] of [[party, units.enemies], [units.enemies, party]]) {
                const src = new Map();
                for (const x of own) {
                    if (x.hp <= 0) continue;
                    for (const b of Object.values(x.buffs)) {
                        if (!b.field || b.until <= t + EPS) continue;
                        const cur = src.get(b.s);
                        if (!cur || b.until > cur.end) src.set(b.s, { end: b.until, v: b.v, element: b.element, by: x.key });
                    }
                }
                for (const p of foes) {
                    if (p.hp <= 0) continue;
                    for (const [s, w] of src) {
                        const key = FIELD + s, cur = p.buffs[key];
                        if (cur && cur.end === w.end) continue;
                        p.buffs[key] = { stat: 'field', v: -w.v, until: Infinity, end: w.end, element: w.element, by: w.by, s, quiet: true };
                        timeline.push({ t: r1(t), e: 'buff', u: p.key, s, stat: 'field', v: -w.v, until: r1(w.end) });
                    }
                    for (const key of Object.keys(p.buffs)) {
                        if (!key.startsWith(FIELD) || src.has(p.buffs[key].s)) continue;
                        const s = p.buffs[key].s;
                        delete p.buffs[key];
                        timeline.push({ t: r1(t), e: 'buffEnd', u: p.key, s });
                    }
                }
            }
        }
        /** 주기적 번개(마법 전기) — 간격([balance.csv:elite_enchant_bolt_sec])이 찰 때마다 산 상대(소환 제외) 중 하나를 **rng 1회**로 골라 전기 피해 · 등장한 때부터 잰다 */
        /* @include enchant */
        function enchTick(u) {
            const en = u.enchant;
            if (en.kind !== 'mag' || en.el !== 'lightning') return;
            u.boltAcc = (u.boltAcc ?? 0) + TICK;
            if (u.boltAcc + EPS < B.elite_enchant_bolt_sec) return;
            u.boltAcc -= B.elite_enchant_bolt_sec;
            const foes = alive(rt.foesOf(u)).filter(x => !x.summon);
            if (!foes.length) return;
            const d = foes[Math.floor(rng() * foes.length)];
            enchLand(u, d, 'lightning', enchPower(u) * B.elite_enchant_bolt_mult);
        }
        /* @end */

        /**
         * 무기 옵션의 조건부 추가 피해 % — **데미지 % 괄호에 덧셈**이다 (battle_design §9-1 · item_design §1 「무기 옵션」 · R78 · ~~조건부 괄호~~ 2026-09-18 한 괄호).
         *   vs 종족(`monster.csv:monster_type`) · vs 등급(normal 이 아니면 정예 · 보스) · vs 열(`rank` 0 전열 · 1 후열) · 원소(그 타격의 공격 타입)
         */
        const condPct = (fx, d, type) =>
            (fx.vs[String(d.monsterType ?? '').toLowerCase()] ?? 0)
            + (d.grade && d.grade !== 'normal' ? fx.vsElite : 0)
            + (d.rank === 0 ? fx.vsFront : d.rank === 1 ? fx.vsBack : 0)
            + (type !== 'physical' ? (fx.ele[type] ?? 0) : 0);
        /**
         * 방어구 옵션의 조건부 **받는** 피해 감소 [2026-09-18 · item_design §1 「갑옷 옵션」 · 사용자 확정] — 무기 쪽 `condPct` 의 짝이다.
         *   조건은 **때린 쪽**(`a`)의 종족 · 등급 · 열이고, 셋을 **더한 뒤 한 원천으로** 곱한다(`strikeOnce`). 종족 · 등급이 없는 영웅이 때리면 열 몫만 선다. rng 0
         */
        const condDr = (fx, a) =>
            (fx.vsDr?.[String(a.monsterType ?? '').toLowerCase()] ?? 0)
            + (a.grade && a.grade !== 'normal' ? fx.vsEliteDr ?? 0 : 0)
            + (a.rank === 0 ? fx.vsFrontDr ?? 0 : a.rank === 1 ? fx.vsBackDr ?? 0 : 0);

        /*
         * 죄종 마스터리 조건부 [2026-10-05 · INTERFACE §2-6 「마스터리 조건부」 · **2026-11-13 R468 — 죄종마다 조건 하나 · 랭크가 문턱을 넓힌다** — PLAN_mastery_tiers §0-1] —
         *   무기 `condPct` · 방어구 `condDr` 와 같은 자리다: `strikeOnce` 가 `F.strike` 직전에 판정해 **그 타격 동안만** 얹고 원복한다.
         *   HP 는 그 타격 직전 값 · HP 조건은 **비율**로 본다 · rng 0 · 이벤트 없음. `self` = 노드 주인 · `other` = 상대(때리는 쪽이면 맞는 쪽 · 맞는 쪽이면 때린 쪽 ·
         *   틱이면 마지막으로 친 적 `lastFoe` — 없거나 쓰러졌으면 null 이라 상대를 보는 조건은 꺼진다). 문턱은 줄이 든다(`thr` · `sec` — 랭크가 연 값 · hero.js `RANK_WIDENS`)
         */
        const hpRatio = u => u.hpMax > 0 ? u.hp / u.hpMax : 0;
        const condOn = (m, self, other) => {
            switch (m.cond) {
                case 'hurt': return hpRatio(self) < m.thr;                                            // 분노 — 내 HP 비율이 문턱 **미만**
                case 'higher': {                                                                      // 시기 — 상대 HP 비율이 나보다 문턱 이상 높다(문턱 0 = 높기만 하면)
                    const g = other ? hpRatio(other) - hpRatio(self) : 0;
                    return g > 0 && g >= m.thr - STEP_EPS;
                }
                case 'lower': {                                                                       // 오만 — 상대 HP 비율이 나보다 문턱 이상 낮다(거울)
                    const g = other ? hpRatio(self) - hpRatio(other) : 0;
                    return g > 0 && g >= m.thr - STEP_EPS;
                }
                case 'fresh': return !!other && hpRatio(other) >= m.thr - STEP_EPS;                  // 색욕 — 상대 HP 비율이 문턱 **이상**(1 = 가득)
                case 'opening': return t - roundAt < m.sec - STEP_EPS;                               // 나태 — 라운드가 열린 뒤 그 초 동안
                case 'late': return t - roundAt >= m.sec - STEP_EPS;                                 // 폭식 — 라운드가 열린 뒤 그 초부터
                default: return false;
            }
        };
        /** 그 줄이 지금 내는 값 — 켜졌으면 `v` · 꺼졌으면 0 (값은 랭크와 상관없이 하나 · R468) */
        const condVal = (m, self, other) => condOn(m, self, other) ? m.v : 0;
        /** 그 유닛의 틱 줄 중 한 능력치의 지금 합 — 상대 = 마지막으로 친 적(쓰러졌으면 없음) */
        const timeSum = (u, stat) => {
            const foe = u.lastFoe && u.lastFoe.hp > 0 ? u.lastFoe : null;
            return u.mtime.reduce((s, m) => s + (m.stat === stat ? condVal(m, u, foe) : 0), 0);
        };
        // 때리는 쪽에서 얹는 능력치 — 나머지(피해 감소 · 모든 저항 · 고정 피해 감소 · 타격 회복 · 반사)는 맞는 쪽에서 얹는다 · 틱 능력치는 틱이 되쓴다
        const COND_ATK = new Set(['crit_rate', 'crit_damage', 'def_ignore', 'atk_pct', 'dmg_max_flat', 'crushing_blow_pct', 'life_steal']);
        /** 그 타격에 켜진 몫 — `{sum: {stat: v}, dr: [원천…]}` · `atk` 면 때리는 쪽 능력치만 · 아니면 맞는 쪽 능력치만. **노드 하나 = 피해 감소 원천 하나** */
        const condSum = (self, other, atk) => {
            const out = { sum: {}, dr: [] };
            for (const m of self.mcond) {
                if (TICK_STATS.has(m.stat) || COND_ATK.has(m.stat) !== atk) continue;
                const v = condVal(m, self, other);
                if (!(v > 0)) continue;
                if (m.stat === 'damage_reduction') out.dr.push(Math.min(1, v));   // 원천 하나가 100% 를 넘으면 피해가 회복으로 뒤집힌다 — 1 에서 자른다
                else out.sum[m.stat] = (out.sum[m.stat] ?? 0) + v;
            }
            return out;
        };

        /**
         * 직격 1회 — 기본 공격과 스킬 타격이 **같은 함수**를 쓴다.
         * 스킬 배율·원소 태그·**스킬 타격 필드**(`sk`)는 `strike` 시그니처를 건드리지 않으려고 **그 타격 동안만** 유닛에 얹고 원복한다.
         * `s`(스킬 id)·`proc`(추가 피해가 터졌다)·`bar`(배리어 잔량)는 해당될 때만 붙는다 — 기본 공격의 이벤트 모양·rng 수열은 그대로다.
         * @param sk `{statMult, procChance, procMult}` — **스킬 타격만** 넘긴다(skill_effects 공격 대상 표). 기본 공격은 안 넘긴다 — 능력치 계수는 평타 계수(`mainMult`) · 추가 피해 0
         */
        // 반격 중 — 반격의 기본 공격(그 안의 추가타 · 장비 발동 포함)이 도는 동안 참이다. 그 타격을 맞은 쪽은 반격을 굴리지 않는다 (아래 「반격」 · 2026-11-02 R426)
        let countering = false;
        /* ── 전직 트리 장치 [2026-11-13 · R471 · advance_tree_draft §3 ~ §8 · INTERFACE §2-6 「전직 트리 장치」] ──────────────────────────
           스킬 줄의 변형 · 덤은 그 스킬 정의의 `tf`(장치 → 값) · `ta`(장치 → 고정 인자)가 든다(skill.js `resolve`) — 아래 함수가 읽는다.
           새 굴림은 그 장치를 든 유닛이 있을 때만 생긴다 — 안 든 판의 rng 수열은 그대로다. 피해는 전부 `strikeOnce`(직격) · `advDotTick`(비직격) 둘로 들어간다 */
        /** 그 유닛의 전직 스킬 정의 — 칸(액티브) · 늘 켜짐 · 켠 오오라 중 전직 칸 · 없으면 null */
        const advOf = u => {
            for (const a of u.actives ?? []) if (a.source === 'advance') return a.def;
            for (const a of u.passives ?? []) if (a.source === 'advance') return a.def;
            return u.aura?.source === 'advance' ? u.aura.def : null;
        };
        const tfOf = u => advOf(u)?.tf ?? NO_ADV;
        const taOf = u => advOf(u)?.ta ?? NO_ADV;
        /** 그 스킬의 능력치 계수 — 직업 주 능력치(마법사 · 사제 지능 · 그 밖 힘)의 `statCoef` · 능력치를 모르면 1 */
        const advCoef = (u, attr) => (u.stats ? F.statCoef(u.stats[attr]) : 1);
        /**
         * 전직 장치가 치는 직격 하나 — 스킬 타격(`sk`)이라 결빙(냉기) · 원소 부여 · 스킬 데미지 % 를 같이 탄다. `s` = 그 스킬 id(불씨가 다시 겹을 안 쌓게 · 로그 이름) ·
         *   돌려주는 값 = `lastStrike`(맞았나 · 피해 · 터졌나 · 쓰러뜨렸나)
         */
        const advHit = (u, d, mult, el, s, extra = {}) => {
            lastStrike = null;
            if (u.hp <= 0 || d.hp <= 0) return { hit: false };
            strikeOnce(u, d, mult, el, s, { statMult: extra.statMult ?? 1, procChance: extra.procChance ?? 0, procMult: extra.procMult ?? 0, onHit: null, spread: false, advOwn: true, ...extra });
            return lastStrike ?? { hit: false };
        };
        /** 걸린 효과 행 → 거는 모양(`onHit` 과 같다) · 표에 없으면 null */
        const statusX = (id, s) => { const st = SK?.statuses?.[id]; return st ? { id: s, status: st.id, stat: st.stat, value: st.value, dur: st.dur, element: st.element, roundEnd: st.roundEnd, ailment: st.ailment } : null; };
        const sameRank = (a, b) => (a.rank ?? 0) === (b.rank ?? 0);
        const foesAlive = u => alive(rt.foesOf(u));
        const pickRandom = list => (list.length ? list[Math.floor(rng() * list.length)] : null);
        const matkMid = u => ((u.matkMin ?? 0) + (u.matkMax ?? 0)) / 2;
        const atkMid = u => ((u.atkMin ?? 0) + (u.atkMax ?? 0)) / 2;
        /** 조용한 창 하나(`adv:` 열쇠) — 시간 · 값만 · 파생값을 다시 쓴다 */
        const advWin = (d, key, stat, v, until, extra = {}) => { d.buffs[key] = { stat, v, until, element: extra.element ?? null, by: extra.by ?? d.key, quiet: true, ...extra }; refreshDerived(d); };

        /**
         * 타격 직전 — 그 직격의 데미지 % · 터짐을 장치가 민다(노바 세지기 · 천둥신의 분노 세지기 · 마지막 벼락 · 겹이 찬 적) · 값이 없으면 `null` · rng 0
         */
        function advBefore(u, d, s, sk, hitType) {
            const tf = tfOf(u);
            let cond = 0, proc = false, mul = 1, crit = 0, critDmg = 0, ls = 0;
            if (sk) {
                if (s === 'mag_nova' && tf.nova_ramp) cond += tf.nova_ramp * Math.min(u.advNova ?? 0, taOf(u).nova_ramp ?? 0);
                if (s === 'mag_thundergod' && u.advCast?.s === s) {
                    const c = u.advCast;
                    c.i += 1;
                    cond += c.ramp;
                    if (tf.tg_last_crit && c.i >= c.n) proc = true;
                }
                // 버서크 — 창 동안 **다른** 액티브 스킬 타격의 데미지 % · 변형 1 = 잃은 HP 비율만큼 더 (advance_tree_draft §4)
                if (s && s !== 'war_berserk' && !sk.advOwn) { const w = stateOf(u, 'berserk')?.[1]; if (w) cond += w.v + (tf.berserk_low ?? 0) * (1 - hpRatio(u)); }
                // 정조준 — 스나이프 데미지 % · 변형 2 · 덤 = 후열 대상 추가 (§6)
                if (s === 'arc_snipe') {
                    const a = sumOf(u, 'snipe_amp');
                    if (a) { cond += a; if ((d.rank ?? 0) !== 0) cond += (tf.aim_back ?? 0) + (tf.aim_back_bonus ?? 0); }
                }
                if (s === 'kni_condemnation' && tf.cond_lowest) cond += tf.cond_lowest;           // 단죄 변형 2 — 체력 비율 최저를 노린 몫
                if (s === 'arc_singlestrike') {                                                     // 일격 변형 2 — 이 라운드에 쓰러진 적 수만큼 · 덤 = 혼자 남은 적 두 배
                    if (tf.ss_few_left) cond += tf.ss_few_left * rt.foesOf(u).filter(x => x.hp <= 0 && !x.summon).length;
                    if (tf.ss_last_double && foesAlive(u).filter(x => !x.summon).length === 1) mul *= tf.ss_last_double;
                }
                // 재장전 변형 1 — 초기화된 그 스킬의 다음 한 방(덤 = 두 방)
                if (u.advEmp?.s === s && u.advEmp.n > 0) { cond += u.advEmp.v; u.advEmp.n -= 1; }
                if (s === 'pri_punishment') cond += punishCount(u, d, tf);                          // 천벌 — 걸린 디버프 · 상태이상 수
                if (sk.stripN) cond += sk.stripN * B.exc_per;                                       // 파문 — 벗긴 버프 수
            } else if (!s) {
                // 평타 — 퀵 드로우(흩어짐 · 후열) · 오버드로우(HP 최다 · 셋째 평타) (§6)
                if (stateOf(u, 'period_fix')) {
                    if (winOf(u, 'arc_quickdraw')) { cond += tf.qd_scatter ?? 0; if ((d.rank ?? 0) !== 0) cond += tf.qd_back_bonus ?? 0; }
                    if (winOf(u, 'arc_overdraw')) {
                        if (tf.od_hp_max && u.advOdPick === d) cond += tf.od_hp_max + (tf.od_hp_max_bonus ?? 0);
                        if (u.advOdBoost) mul *= tf.od_third;
                    }
                }
            }
            if (hitType === 'lightning' && d.advFull?.[u.key]) { proc = true; delete d.advFull[u.key]; }
            // 호령 — 창 동안 치명 확률 · 치명 피해 · 흡혈 (때리는 쪽 창 · §4)
            crit = sumOf(u, 'crit_pct'); critDmg = sumOf(u, 'crit_dmg_pct'); ls = sumOf(u, 'lifesteal_pct');
            // 원소 전환 변형 2 — 파티 화염 관통(원소 전환 오오라 창을 든 아군의 화염 타격)
            let pen = 0;
            if (hitType === 'fire') for (const b of Object.values(u.buffs)) if (b.stat === 'phys_conv' && b.element === 'fire') { pen = tfOfKey(b.by).conv_pen ?? 0; break; }
            // 맞는 쪽 — 꺾을 수 없는 의지 겹 · 끌려나온 후열(쇼크웨이브 변형 2) · 헌신 변형 2(버티는 동안 감소)
            const attackMul = mul;
            const take = advTaken(d, hitType);
            if (take !== 1) mul *= take;
            return cond || proc || mul !== 1 || attackMul !== 1 || crit || critDmg || ls || pen
                ? { cond, proc, mul, attackMul, crit, critDmg, ls, pen } : null;
        }
        /** 맞는 쪽 받는 피해 배수 — 의지 겹(원천 하나) · 끌려나온 후열의 물리 · 헌신 창 동안 · 없으면 1 · rng 0 */
        function advTaken(d, hitType) {
            let m = 1;
            const wl = stateOf(d, 'will')?.[1];
            const nW = wl ? wl.n ?? 0 : d.advWillFade?.n ?? 0, vW = wl ? wl.v : d.advWillFade?.v ?? 0;
            if (nW > 0 && vW > 0) m *= 1 - Math.min(0.9, nW * vW);
            if (hitType === 'physical' && d.rankBase === 1) { const w = stateOf(d, 'formation_break')?.[1]; if (w?.vuln) m *= 1 + w.vuln; }
            if (stateOf(d, 'devotion')) { const u = tfOf(d).devotion_undying; if (u) m *= 1 - Math.min(0.9, u); }
            return m;
        }

        /**
         * 맞힌 직격 뒤 — 피해 · 터짐을 안 뒤의 장치(불씨 겹 · 메테오 불길 · 노바 저항 감소 · 천둥신의 분노 쿨 밀기 · 썬더 스트라이크 스턴은 제 함수) ·
         *   `total` = 그 타격의 피해(강타 몫 포함) · 장치가 없으면 아무 일도 없다
         */
        function advAfterHit(u, d, s, sk, hitType, total, proc, cv = null, convProc = false, real = total) {
            advAfterHitMore(u, d, s, sk, hitType, total, cv, convProc);
            // 불씨 [advance_tree_draft §3] — 누가 냈든 **아군의 화염 직격**이 맞으면 그 적에게 불씨 주인마다 한 겹 · 불씨 자기 피해는 다시 겹을 안 쌓는다
            if (hitType === 'fire' && s !== 'mag_ember' && d.hp > 0) for (const o of alive(rt.alliesOf(u))) {
                const w = stateOf(o, 'ember')?.[1];
                if (w) emberStack(o, w, d);
            }
            const tf = tfOf(u);
            if (s === 'mag_meteor' && !sk?.shard) {
                if (tf.meteor_burn && d.hp > 0) { const x = statusX('mag_ignite_burn', s); if (x) rt.applyStatus(u, d, x, t); }
                if (tf.meteor_dot && d.hp > 0) {
                    const sec = taOf(u).meteor_dot || 4;
                    const dps = total * tf.meteor_dot / sec;
                    const targets = [d, ...(tf.meteor_dot_row ? foesAlive(u).filter(x => x !== d && sameRank(x, d)) : [])];
                    for (const x of targets) advDot(u, x, s, dps, 'fire', sec);
                }
            }
            if (s === 'mag_nova' && tf.nova_shred && d.hp > 0) {
                const cap = (taOf(u).nova_shred ?? 0);
                const key = `adv:nova_shred@${u.key}`, n = Math.min(cap, (d.buffs[key]?.n ?? 0) + 1);
                advWin(d, key, 'res_elem', -tf.nova_shred * n, Infinity, { element: 'lightning', by: u.key, n });
                if (tf.nova_full_crit && n >= cap) (d.advFull ??= {})[u.key] = true;
            }
            if (s === 'mag_thundergod' && proc && u.advCast?.s === s) u.advCast.ramp += tf.tg_ramp ?? 0;
            if (s === 'mag_thundergod' && tf.tg_push && d.hp > 0) {
                const sec = tf.tg_push * (tf.tg_push_double ?? 1);
                let pushed = 0;
                for (const a of d.actives ?? []) if (Number.isFinite(a.readyAt)) { a.readyAt += sec; pushed = sec; }
                if (pushed) timeline.push({ t: r1(t), e: 'cdPush', u: d.key, cd: r1(pushed), s });
            }
        }

        /**
         * 맞힌 직격 뒤 3b ~ 3e [2026-11-14 · R471] — 버서크 HP 지불 · 휠윈드 방어 깎기 · 단죄 잃은 체력 고정 몫(넘김) · 크루세이더 (1) 터진 번개 튐 ·
         *   원소 전환 화상(rng 1회 — 변형이 있을 때만) · 마법 무기 아군 화염 덤 · 지원 사격 스킬 화살(rng 1회 — 변형이 있을 때만)
         */
        function advAfterHitMore(u, d, s, sk, hitType, total, cv, convProc) {
            const tf = tfOf(u);
            const bz = stateOf(u, 'berserk')?.[1];
            if (bz && u.hp > 1 && !tf.berserk_free) {
                const amt = Math.floor(u.hp * B.berserk_hp_cost_pct * Math.max(0, 1 - (tf.berserk_cost_cut ?? 0)));
                if (amt > 0) { u.hp = Math.max(1, u.hp - amt); u.advPaid = (u.advPaid ?? 0) + amt; timeline.push({ t: r1(t), e: 'pay', u: u.key, s: 'war_berserk', amt, dhp: u.hp }); }
            }
            if (s === 'war_whirlwind' && tf.ww_shred && d.hp > 0) {
                const cap = taOf(u).ww_shred || 1;
                const key = `adv:ww_shred@${u.key}`, n = Math.min(cap, (d.buffs[key]?.n ?? 0) + 1);
                advWin(d, key, 'def_pct', -Math.min(0.9, tf.ww_shred * n), tf.ww_shred_long ? Infinity : t + B.weapon_def_down_sec, { by: u.key, n });
            }
            if (s === 'kni_condemnation' && sk && !sk.advOwn && d.hp > 0) {
                const amt = F.indirect((d.hpMax - d.hp) * B.condemn_missing_pct * (1 + (tf.cond_missing_more ?? 0)));
                const ov = advLand(u, d, formationDamage(u, d, amt), s, FIXED_DMG, false);
                if (ov > 0 && tf.cond_overflow) passOver(u, d, ov * Math.min(1, tf.cond_overflow), s, tf.cond_overflow_two ? 2 : 1);
            }
            if (convProc && tf.ret_crit_jump && cv) {
                const lp = cv.find(c => c.el === 'lightning');
                const nb = lp ? foesAlive(u).find(x => x !== d && sameRank(x, d)) : null;
                if (nb) advLand(u, nb, F.indirect(total * Math.min(1, lp.share) * tf.ret_crit_jump), 'kni_retribution', 'lightning', false);
            }
            const fc = cv?.find(c => c.el === 'fire' && c.burn > 0);
            if (fc && d.hp > 0 && !d.summon && rng() < Math.min(1, fc.burn)) { const x = statusX('mag_ignite_burn', 'kni_elemconvert'); if (x) rt.applyStatus(unitByKey(fc.by) ?? u, d, x, t); }
            if (u.noBasic && sk && d.hp > 0) {
                const w = Object.values(u.buffs).find(b => b.stat === 'phys_conv' && b.element === 'fire');
                const v = w ? tfOfKey(w.by).conv_caster : 0;
                if (v) { const res = F.appliedResist(d.res?.fire ?? 0, d.resMaxBonus ?? 0, d.resMaxEl?.fire ?? 0); advLand(u, d, F.indirect(total * v * (1 - res)), 'kni_elemconvert', 'fire', false); }
            }
            if (sk && !sk.advOwn && s && d.hp > 0) supportSkill(u, d);
            // 직업 마스터리 T4 [2026-11-14 · R437] — 투구 파괴자(기사 ① · 맞힐 때마다 확률 · rng 1회 — 값이 있을 때만 · 스턴 [balance.csv:mastery_t4_stun_sec]) ·
            //   드러난 죄(사제 ① · 공격 스킬이 맞힌 적에게 받는 피해 증가 창 · 다시 걸면 시간만 새로 · [balance.csv:mastery_t4_vuln_sec])
            const A = u.adv ?? NO_ADV;
            if (A.hit_stun_chance && d.hp > 0 && !d.summon && rng() < Math.min(1, A.hit_stun_chance)) stunX(u, d, B.mastery_t4_stun_sec, 'kni_t4_helmbreaker');
            if (A.sin_vuln && sk && d.hp > 0 && !d.summon) advWin(d, `m4:sin@${u.key}`, 'dr_pct', -A.sin_vuln, t + B.mastery_t4_vuln_sec, { by: u.key, foe: true });
            // 시기 T4 (2026-12-02 · R634) — 맞힐 때 확률로(rng 1회 — 그 칸을 든 유닛이 산 적을 맞혔을 때만) 빼앗는다 · 셋 중 하나라 한 유닛에 하나뿐
            if (u.side !== d.side && d.hp > 0 && !d.summon && u.hp > 0) t4Steal(u, d, A);
        }

        /** 불씨 한 겹 — 주인 `o` 의 겹을 그 적에 쌓고 차면 터진다(겹을 비운다) · 터짐 = 주인의 화염 직격 · 번짐 · 화상은 변형 */
        function emberStack(o, w, d) {
            const tf = w.tf ?? NO_ADV;
            d.advEmber ??= {};
            const n = (d.advEmber[o.key] ?? 0) + 1;
            const need = Math.max(1, B.ember_stacks - (tf.ember_need_less ?? 0));
            if (n < need) { d.advEmber[o.key] = n; return; }
            d.advEmber[o.key] = 0;
            const coef = advCoef(o, EFFECTS.ember.attr);
            const r = advHit(o, d, w.v, 'fire', 'mag_ember', { statMult: coef });
            if (r.hit && tf.ember_burn && d.hp > 0 && (tf.ember_burn >= 1 || rng() < tf.ember_burn)) { const x = statusX('mag_ignite_burn', 'mag_ember'); if (x) rt.applyStatus(o, d, x, t); }
            if (tf.ember_spread) for (const x of foesAlive(o).filter(f => f !== d && sameRank(f, d))) {
                advHit(o, x, w.v * tf.ember_spread, 'fire', 'mag_ember', { statMult: coef });
                if (tf.ember_seed && x.hp > 0) { x.advEmber ??= {}; x.advEmber[o.key] = (x.advEmber[o.key] ?? 0) + 1; }
            }
        }

        /** 장치의 지속 피해 하나 — 대상의 `advDots` 에 굳힌 초당 피해 · 같은 주인 · 같은 스킬이면 갈아 끼운다 · 틱은 `advDotTick` */
        function advDot(u, d, s, dps, el, sec) {
            if (!(dps > 0)) return;
            d.advDots = (d.advDots ?? []).filter(x => !(x.by === u.key && x.s === s));
            d.advDots.push({ by: u.key, owner: u, s, dps, el, until: t + sec, acc: 0 });
        }
        /** 장치 지속 피해 틱 — 중독과 같은 간격([balance.csv:dot_tick_sec]) · 그 원소 저항만 · 비직격(배리어 · 감소 · 훅 없음) · rng 0 */
        function advDotTick(d) {
            if (!d.advDots?.length) return;
            d.advDots = d.advDots.filter(x => x.until > t + EPS);
            for (const x of d.advDots) {
                x.acc += TICK;
                if (x.acc + EPS < B.dot_tick_sec) continue;
                x.acc -= B.dot_tick_sec;
                const resist = F.appliedResist(d.res?.[x.el] ?? 0, d.resMaxBonus ?? 0, d.resMaxEl?.[x.el] ?? 0);
                const incoming = guardDamage(d, F.indirect(x.dps * B.dot_tick_sec * (1 - resist)));
                if (!(incoming > 0) || d.hp <= 0) continue;
                const { damage: dmg, ov } = landWithCover(x.owner, d, incoming, x.el, { canShare: x.s !== DEFER_PAIN });
                const ev = { t: r1(t), e: 'dot', a: x.by, d: d.key, k: 'adv', s: x.s, dmg, dhp: d.hp, ty: x.el };
                if (ov) ev.ov = ov;
                timeline.push(ev);
                const ca = credit(x.owner), cd = credit(d);
                if (ca) ca.dealt += dmg - ov;
                if (cd) cd.taken += dmg - ov;
                noteTaken(d, x.owner, dmg - ov);
                t4Pick(x.owner, d, dmg);   // 소매치기(탐욕 T4 ①) — 장치 지속 피해 한 틱도 한 번 (R634)
                if (d.hp <= 0) { if (ca && d.side !== 'party' && !d.rewarded) ca.kills += 1; killHeal(x.owner, d); downed(d); break; }
            }
        }

        /**
         * 시전이 끝난 뒤 [skill_runtime.cast 끝 · `ctx.advAfterCast`] — 메테오 조각 · 프로즌 오브 조각 · 마지막 방 · 노바 두 번째 · 노바 겹.
         *   `eff` = 그 시전의 민 정의 · `one` = 정신 집중의 한 방(마지막 방은 `u.chan.left === 0`) · 에코 · 장비 발동 시전도 온다
         */
        function advAfterCast(u, def, eff, lead, one, echoing) {
            if (def.ownerKind !== 'advance' || u.hp <= 0) return;
            const tf = def.tf ?? NO_ADV, ta = def.ta ?? NO_ADV;
            const hit = eff.effects.find(x => x.effect === 'hit');
            if (def.id === 'mag_meteor' && hit && tf.meteor_shards) {
                const n = (ta.meteor_shards ?? 0) + (tf.meteor_shards_more ?? 0);
                for (let k = 0; k < n; k++) {
                    const x = pickRandom(foesAlive(u));
                    if (!x) break;
                    advHit(u, x, hit.mult * tf.meteor_shards, 'fire', 'mag_meteor', { statMult: hit.statMult, shard: true });
                }
            }
            if (def.id === 'mag_frozenorb' && hit) {
                if (tf.orb_shard) {
                    const n = tf.orb_shard_two ? 2 : 1;
                    for (let k = 0; k < n; k++) {
                        const back = foesAlive(u).filter(f => (f.rank ?? 0) !== 0);
                        const x = pickRandom(back);
                        if (!x) break;
                        advHit(u, x, hit.mult * tf.orb_shard, 'cold', 'mag_frozenorb', { statMult: hit.statMult });
                    }
                }
                if (tf.orb_finale && one && u.chan && u.chan.left <= 0) {
                    const front = foesAlive(u).filter(f => (f.rank ?? 0) === 0);
                    for (const x of (front.length ? front : foesAlive(u))) advHit(u, x, hit.mult * tf.orb_finale, 'cold', 'mag_frozenorb', { statMult: hit.statMult });
                }
            }
            if (def.id === 'mag_nova' && hit && !echoing) {
                if (tf.nova_echo && !u.advEcho) {
                    u.advEcho = true;
                    try { ATTACK_TARGETS[hit.target](rt, u, { ...hit, mult: hit.mult * tf.nova_echo }, foesAlive(u)); } finally { u.advEcho = false; }
                }
                if (tf.nova_ramp && !u.advEcho) u.advNova = Math.min(ta.nova_ramp ?? 0, (u.advNova ?? 0) + 1);
            }
            if (def.id === 'mag_thundergod') u.advCast = null;
            // 에코로 한 번 더 나간 시전은 안 한다 — 정신 집중의 방(`one`)은 `echoing` 을 싣고 오지만 제 시전이다
            if (!echoing || one) advAfterCastMore(u, def, tf, ta, hit, lead, one);
        }
        /**
         * 시전 뒤 3b ~ 3e [2026-11-14 · R471] — 동귀어진(덧타격 · 스턴) · 휠윈드(방마다 둘) · 쇼크웨이브(두 번 · 끌려나온 후열) · 호령 · 사자후 · 크루세이더 (1) 여는 벼락 ·
         *   낙하 검격(줄 튐 · 스턴 · 감소) · 정조준(스나이프 준비) · 일격(따라가는 한 발) · 사냥 표식 · 속죄(전원) · 금강(나누기) · 소탕(후열 · 두 번 · 회복)
         */
        function advAfterCastMore(u, def, tf, ta, hit, lead, one) {
            const s = def.id;
            switch (s) {
            case 'war_mutualruin': {
                if (!hit) break;
                const n = tf.ruin_double ? (tf.ruin_triple ? 2 : 1) : 0;
                let x = lead;
                for (let k = 0; k < n && u.hp > 0; k++) {
                    if (!x || x.hp <= 0) { const left = foesAlive(u); x = left.length ? pickTarget(u, left) : null; }
                    if (!x) break;
                    advHit(u, x, hit.mult * tf.ruin_double, null, s, { statMult: hit.statMult });
                }
                if (tf.ruin_stun && lead?.hp > 0) {
                    stunX(u, lead, tf.ruin_stun, s);
                    if (tf.ruin_stun_row) for (const y of foesAlive(u)) if (y !== lead && sameRank(y, lead)) stunX(u, y, tf.ruin_stun, s);
                }
                break;
            }
            case 'war_whirlwind': {
                if (!tf.ww_two || !hit || !lead) break;
                const other = frontOf(foesAlive(u)).find(x => x !== lead);
                if (other) advHit(u, other, hit.mult, null, s, { statMult: hit.statMult });
                break;
            }
            case 'war_shockwave': {
                for (const x of foesAlive(u)) {
                    const w = x.buffs.war_shockwave_break;
                    if (!w || x.rankBase !== 1) continue;
                    if (tf.shock_pulled_vuln) w.vuln = tf.shock_pulled_vuln;
                    if (tf.shock_pulled_stagger) stagger(x, u);
                }
                if (tf.shock_twice && hit) for (const x of foesAlive(u)) advHit(u, x, hit.mult * tf.shock_twice, null, s, { statMult: hit.statMult });
                break;
            }
            case 'war_command': {
                for (const x of alive(rt.alliesOf(u))) {
                    const w = x.buffs.war_command;
                    if (!w || w.by !== u.key) continue;
                    const add = (k, stat, v, extra = {}) => { if (v) x.buffs[k] = { stat, v, until: w.until, element: null, by: u.key, quiet: true, ...extra }; };
                    add('adv:cmd_haste', 'period_pct', tf.cmd_haste);
                    add('adv:cmd_crit', 'crit_pct', tf.cmd_crit);
                    add('adv:cmd_cd', 'crit_dmg_pct', tf.cmd_crit_dmg);
                    add('adv:cmd_ls', 'lifesteal_pct', tf.cmd_lifesteal, tf.cmd_overheal_shield ? { lsShield: true } : {});
                    refreshDerived(x);
                }
                break;
            }
            case 'war_intimidate': {
                for (const x of foesAlive(u)) {
                    const w = winOf(x, 'war_intimidate');
                    if (!w) continue;
                    if (tf.roar_stagger) { if (tf.roar_stun) stunX(u, x, tf.roar_stagger, s); else stagger(x, u, 0, tf.roar_stagger); }
                    if (tf.roar_buff_cut && x.hp > 0) advWin(x, 'adv:buff_cut', 'buff_cut', Math.min(0.9, tf.roar_buff_cut * (tf.roar_buff_cut_double ?? 1)), w.until, { by: u.key, foe: true });
                }
                break;
            }
            case 'kni_retribution':
                if (tf.ret_open_bolt) for (const x of frontOf(foesAlive(u))) advHit(u, x, tf.ret_open_bolt, 'lightning', s, { statMult: advCoef(u, 'str') });
                break;
            case 'kni_fallingstrike': {
                if (!hit) break;
                if (tf.fall_row && lead) for (const x of foesAlive(u)) {
                    if (x === lead || !sameRank(x, lead)) continue;
                    advHit(u, x, hit.mult * tf.fall_row, 'lightning', s, { statMult: hit.statMult, procChance: tf.fall_row_crit ? B.thunderstrike_proc_chance : 0, procMult: B.thunderstrike_proc_mult });
                }
                if (tf.fall_stun && lead?.hp > 0) {
                    if (rng() < Math.min(1, tf.fall_stun + (u.advFallRamp ?? 0))) { stunX(u, lead, ta.fall_stun || 1, s); u.advFallRamp = 0; }
                    else if (tf.fall_stun_ramp) u.advFallRamp = (u.advFallRamp ?? 0) + tf.fall_stun_ramp;
                }
                if (tf.fall_guard) advWin(u, 'adv:fall_guard', 'dr_pct', Math.min(0.9, tf.fall_guard), t + B.advance_after_sec);
                break;
            }
            case 'arc_trueaim':
                if (tf.aim_ready) for (const a of u.actives) if (a.def.id === 'arc_snipe' && !a.off && a.readyAt > t + EPS) { a.readyAt = t; cdEvent(u, a); }
                break;
            case 'arc_singlestrike': {
                if (!tf.ss_follow || !hit || u.hp <= 0) break;
                const left = foesAlive(u);
                const x = tf.ss_follow_any ? pickRandom(left) : lead?.hp > 0 ? lead : left.length ? pickTarget(u, left) : null;
                if (x) advHit(u, x, hit.mult * tf.ss_follow, hit.element, s, { statMult: hit.statMult });
                break;
            }
            case 'arc_huntersmark': {
                if (!tf.mark_all) break;
                const main = foesAlive(u).find(x => x.buffs.arc_huntersmark?.by === u.key);
                const dur = main ? main.buffs.arc_huntersmark.until - t : SK.statuses.arc_huntersmark?.dur ?? 0;
                for (const x of foesAlive(u)) if (x !== main && !x.summon)
                    rt.applyStatus(u, x, { id: s, status: 'arc_huntersmark_all', stat: 'dr_pct', value: -Math.min(0.9, tf.mark_all * (tf.mark_all_double ?? 1)), dur, element: null, roundEnd: 'keep', ailment: null }, t);
                break;
            }
            case 'pri_atonement': {
                if (!tf.aton_all) break;
                const main = foesAlive(u).find(x => x.buffs.pri_atonement?.by === u.key);
                const dur = main ? main.buffs.pri_atonement.until - t : SK.statuses.pri_atonement?.dur ?? 0;
                for (const x of foesAlive(u)) if (x !== main && !x.summon)
                    rt.applyStatus(u, x, { id: s, status: 'pri_atonement_all', stat: 'atone', value: tf.aton_all, dur, element: null, roundEnd: 'keep', ailment: null }, t);
                break;
            }
            case 'pri_diamondbody': {
                if (!tf.diamond_share) break;
                const w = Object.values(u.buffs).find(b => b.s === s && b.stat === 'dr_pct');
                if (w) for (const x of alive(rt.alliesOf(u))) if (x !== u && !x.summon && (tf.diamond_share_back || (x.rank ?? 0) === 0))
                    advWin(x, 'adv:diamond_share', 'dr_pct', Math.min(0.9, w.v * tf.diamond_share), w.until, { by: u.key });
                break;
            }
            case 'pri_sweep': {
                if (!hit) break;
                let n = frontOf(foesAlive(u)).length;
                if (tf.sweep_back) for (const x of foesAlive(u)) if ((x.rank ?? 0) !== 0) { advHit(u, x, hit.mult * (tf.sweep_back_full ? 1 : Math.min(1, tf.sweep_back)), hit.element, s, { statMult: hit.statMult }); n++; }
                if (tf.sweep_twice) for (const x of frontOf(foesAlive(u))) {
                    const r = advHit(u, x, hit.mult * tf.sweep_twice, hit.element, s, { statMult: hit.statMult });
                    if (r.hit && tf.sweep_stagger && x.hp > 0) stagger(x, u, 0, tf.sweep_stagger);
                }
                if (tf.sweep_heal && n > 0) advHeal(u, u, u.hpMax * tf.sweep_heal * n, s);
                break;
            }
            default: break;
            }
        }

        /** 원소 보호막을 건다(프로스트 아머 · `elem_shield` 창 — skill_runtime.applyStatus 가 부른다) — 흡수량 = 시전자 마법 데미지 중앙값 × 값 × 지능 계수 */
        function advShield(u, d, x, until) {
            const tf = tfOf(u);
            const amt = Math.round(matkMid(u) * x.value * advCoef(u, EFFECTS.elem_shield.attr));
            d.eshield = { amt, amt0: amt, until, by: u.key, owner: u, s: x.id, phys: (tf.armor_phys ?? 0) * (tf.armor_phys_double ?? 1), refill: tf.armor_refill ?? 0, refilled: false, tf };
        }
        /**
         * 원소 보호막이 먹는 몫 — 원소 직격은 전부 · 물리 직격은 `phys` 몫만 · 고정 피해는 안 먹는다. 깨지면 한 번 다시 찬다(덤) · 깬 적에게 냉기 터짐(변형 2) ·
         *   돌려주는 값 = 먹은 양(그만큼 피해에서 뺀다)
         */
        function advShieldTake(a, d, total, hitType) {
            const sh = d.eshield;
            if (!sh || sh.until <= t + EPS || sh.amt <= 0 || hitType === FIXED_DMG) return 0;
            const part = hitType === 'physical' ? total * Math.min(1, sh.phys) : total;
            const took = Math.min(sh.amt, Math.floor(part));
            if (!(took > 0)) return 0;
            sh.amt -= took;
            if (sh.amt <= 0) {
                if (sh.refill > 0 && !sh.refilled) { sh.refilled = true; sh.amt = Math.round(sh.amt0 * sh.refill); }
                else d.eshield = null;
                const o = sh.owner;
                if (sh.tf.armor_burst && o?.hp > 0 && a.hp > 0) {
                    const targets = [a, ...(sh.tf.armor_burst_row ? alive(rt.alliesOf(a)).filter(x => x !== a && sameRank(x, a)) : [])];
                    for (const x of targets) advHit(o, x, sh.tf.armor_burst, 'cold', 'mag_frostarmor', { statMult: advCoef(o, 'int') });
                }
            }
            return took;
        }

        /** 늘 켜진 · 창 동안의 주기 타격 — 히드라(무작위 물기) · 블리자드(매초 전원) · 썬더 스트라이크(매초 확률 벼락) · 자동 시전 · 장치 지속 피해 · 틱마다 한 번 */
        function advTick(u) {
            advDotTick(u);
            if (u.hp <= 0) return;
            t4Tick(u);   // 죄종 T4 — 깊은 잠 최대 시간 · 미룬 죽음이 닳는다 (R634 · rng 0)
            if (u.hp <= 0) return;
            if (!u.t4Sleep) autoTick(u);   // 깊은 잠(나태 T4 ②) 동안은 행동하지 않는다 — 자동 시전 칸도 준비된 채 기다린다
            advTickMore(u);
            if (u.hp <= 0) return;
            for (const [key, w] of Object.entries(u.buffs)) {
                if (w.stat !== 'tick_hit' && w.stat !== 'strike_passive') continue;
                if (u.stagUntil > t + STEP_EPS || (u.stunUntil ?? 0) > t + STEP_EPS) { if (w.s !== 'mag_hydra') continue; }   // 히드라는 시전자가 안 묶인다
                const tf = w.tf ?? tfOf(u);
                const iv = w.s === 'mag_hydra' ? B.hydra_bite_sec * Math.max(0.2, 1 - (tf.hydra_faster ?? 0))
                    : w.s === 'mag_blizzard' ? B.blizzard_tick_sec : B.thunderstrike_tick_sec;
                w.acc = (w.acc ?? 0) + TICK;
                if (w.acc + EPS < iv) continue;
                w.acc -= iv;
                if (!foesAlive(u).length) continue;
                if (w.s === 'mag_hydra') hydraBite(u, w, tf);
                else if (w.s === 'mag_blizzard') blizzardTick(u, w, tf, iv);
                else if (w.s === 'mag_thunderstrike') thunderTick(u, w, tf);
                if (u.hp <= 0) return;
                if (!u.buffs[key]) continue;
            }
        }
        function hydraBite(u, w, tf) {
            const heads = Math.max(1, tf.hydra_heads ?? 1);
            const coef = advCoef(u, EFFECTS.tick_hit.attr);
            const pool = foesAlive(u).slice();
            u.advHydra ??= [];
            for (let h = 0; h < heads && pool.length; h++) {
                const x = pool.splice(Math.floor(rng() * pool.length), 1)[0];
                const st = u.advHydra[h];
                const streak = st && st.d === x ? st.n + 1 : 0;
                u.advHydra[h] = { d: x, n: streak };
                const mult = w.v * (1 + (tf.hydra_focus ?? 0) * streak);
                const r = advHit(u, x, mult, 'fire', 'mag_hydra', { statMult: coef });
                if (r.hit && tf.hydra_shred && x.hp > 0) {
                    const cap = (taOf(u).hydra_shred ?? 0) + (tf.hydra_shred_cap ?? 0);
                    const key = `adv:hydra_shred@${u.key}`, n = Math.min(cap, (x.buffs[key]?.n ?? 0) + 1);
                    advWin(x, key, 'res_elem', -tf.hydra_shred * n, Infinity, { element: 'fire', by: u.key, n });
                }
            }
        }
        function blizzardTick(u, w, tf, iv) {
            const coef = advCoef(u, EFFECTS.tick_hit.attr);
            if (u.advBlizW !== w) { u.advBlizW = w; if (!tf.blizzard_ramp_keep) u.advBliz = 0; }
            u.advBliz = (u.advBliz ?? 0) + 1;
            const ramp = 1 + (tf.blizzard_ramp ?? 0) * (u.advBliz - 1);
            const last = w.until - t < iv + EPS;
            for (const x of foesAlive(u)) {
                if (tf.blizzard_vuln) advWin(x, `adv:bliz_vuln@${u.key}`, 'dr_pct', -tf.blizzard_vuln, w.until + (tf.blizzard_vuln_linger ?? 0), { by: u.key });
                advHit(u, x, w.v * ramp, 'cold', 'mag_blizzard', { statMult: coef });
            }
            if (last && tf.blizzard_hail) for (const x of foesAlive(u)) advHit(u, x, w.v * tf.blizzard_hail, 'cold', 'mag_blizzard', { statMult: coef });
        }
        /** 썬더 스트라이크 — 간격마다 [balance.csv:thunderstrike_chance] 로 6자리 무작위 하나에 벼락 · 터지면 같은 적(덤: 다른 적일 수도)에게 한 번 더(최대 n) · 스턴은 한 번 */
        function thunderTick(u, w, tf) {
            if (!(rng() < B.thunderstrike_chance)) return;
            let x = pickRandom(foesAlive(u));
            const coef = advCoef(u, EFFECTS.strike_passive.attr);
            const max = 1 + B.thunderstrike_chain_max + (tf.ts_chain ?? 0);
            const stunned = new Set();
            for (let k = 0; k < max && x; k++) {
                const r = advHit(u, x, w.v, 'lightning', 'mag_thunderstrike', { statMult: coef, procChance: B.thunderstrike_proc_chance, procMult: B.thunderstrike_proc_mult });
                if (r.hit && tf.ts_stun && x.hp > 0 && !stunned.has(x) && rng() < tf.ts_stun) {
                    stunned.add(x);
                    rt.applyStatus(u, x, { id: 'mag_thunderstrike', status: 'mag_thunderstrike_stun', stat: 'stun', value: 0, dur: (taOf(u).ts_stun ?? 0.5) * (tf.ts_stun_long ?? 1), element: null, roundEnd: 'keep', ailment: 'stun' }, t);
                }
                if (r.hit && tf.ts_fork) { const nb = foesAlive(u).find(f => f !== x && sameRank(f, x)); if (nb) advHit(u, nb, w.v * tf.ts_fork, 'lightning', 'mag_thunderstrike', { statMult: coef }); }
                if (!r.proc) break;
                x = tf.ts_chain_jump ? pickRandom(foesAlive(u)) : (x.hp > 0 ? x : null);
            }
        }
        /**
         * 자동 시전(`cast = auto` — 가디언 셋 · 버서크) — 준비된 칸을 **차례 없이** 그 틱에 쓴다 · 쿨은 그 순간부터 한 바퀴 · 경직 · 스턴 중엔 기다린다 ·
         *   조건(`cast_condition`)이 거짓이면 준비된 채 기다린다 · 이벤트는 `skill`(`auto`) · rng 는 그 시전의 굴림뿐
         */
        function autoTick(u) {
            if (u.stagUntil > t + STEP_EPS || (u.stunUntil ?? 0) > t + STEP_EPS) return;
            for (const a of u.actives) {
                if (a.def.cast !== 'auto' || a.off || a.readyAt > t + EPS) continue;
                if (a.def.cond !== null && !CONDITIONS[a.def.cond]?.(a.def, { self: u, allies: alive(rt.alliesOf(u)) })) continue;
                a.readyAt = t + cooldownSec(B, u, a.def);
                out.casts[a.def.id] = (out.casts[a.def.id] ?? 0) + 1;
                timeline.push({ t: r1(t), e: 'skill', u: u.key, s: a.def.id, ready: r1(a.readyAt), auto: true });
                rt.cast(u, a.def, t);
            }
        }
        /** 라운드를 열 때 — 노바 겹(덤이 없으면) · 블리자드 세기 겹(덤이 없으면)을 비운다 · 자동 칸은 곧바로 준비된다 */
        function advRoundStart(list) {
            for (const u of list) {
                const tf = tfOf(u);
                if (!tf.nova_ramp_keep) u.advNova = 0;
                if (!tf.blizzard_ramp_keep) u.advBliz = 0;
                for (const a of u.actives ?? []) if (a.def.cast === 'auto' && !a.off) a.readyAt = t;
                // 라운드마다 — 재장전 상한 · 클렌징 「처음 하나」 · 헌신 저절로 · 연쇄 평타 (2026-11-14 R471)
                u.advReloadN = 0; u.advBlocked = false; u.advDevAuto = false; u.advChainN = 0; u.t4Prayed = false;
            }
            t4RoundStart(list);
        }
        /**
         * 라운드를 열 때(파티 = `advRoundStart` · 적 = 등장할 때) — 수호의 원(마법사 마스터리 T4 ③ · `adv.round_barrier` · 2026-11-14 R437 — 자기에게 최대 HP × 값의 보호막 ·
         *   라운드 끝까지 · 이벤트 `buff`(`amt`)) · 죄종 T4 라운드 장부(R634 — 첫 피 · 홀로 서기 · 낙인 · 씹을수록 / 소화 겹 · 미뤄 둔 고통의 남은 몫을 비우고 깊은 잠에 든다)
         */
        function t4RoundStart(list) {
            for (const u of list) {
                t4RoundReset(u);
                if (u.hp <= 0) continue;
                const v = u.adv?.round_barrier ?? 0;
                if (v > 0) {
                    const amt = Math.round(u.hpMax * v);
                    // 그 출처의 조각만 새로 — 넘친 회복 · 흡혈 보호막 같은 다른 조각은 제 시간대로 남는다(R517)
                    const bar = barrierPut(u, 'mag_t4_circle', amt, Infinity);
                    timeline.push({ t: r1(t), e: 'buff', u: u.key, s: 'mag_t4_circle', stat: 'barrier_pct', v, until: null, amt, bar });
                }
                u.t4Prayed = false;
                // 깊은 잠(나태 T4 ②) — 라운드가 열리면 잔다 · 최대 [balance.csv:mastery_t4_slumber_max_sec] 초 · 직격에 맞으면 깬다(`t4OnHit`) · 라운드마다 다시
                if ((u.adv?.sloth_slumber ?? 0) > 0 && !u.summon) u.t4Sleep = { from: t, until: t + B.mastery_t4_slumber_max_sec };
                // 홀로 서기(오만 T4 ①) — 1인 파티 · 같은 편이 이미 다 쓰러진 라운드는 처음부터 켜진다
                if ((u.adv?.pride_laststand ?? 0) > 0) t4AloneCheck(u);
            }
        }

        /* ── 죄종 마스터리 T4 [2026-12-02 · 사용자 「ㅇㅇ모두 수정해봐」 · R634 · PLAN_sin_t4 §8 · skill_design §3-3 「죄종 T4」 — 옛 11-14 판(T3 조건 · `t4cond`) 대체] ──
           셋 중 하나 · 5단계 · 값 × 랭크 · **조건 없음**. 능력치는 `u.adv`(전직 공통 줄과 같은 길 · hero.ADV_KEYS) · 창 · 표식 · 겹 · 이벤트의 출처 id(`s`)는 그 칸의 노드 id(`T4N`) ·
           새 굴림(rng 1회)은 그 칸을 든 유닛이 있을 때만 — 연타(시전 뒤) · 빼앗기 · 훔친 갑옷 · 발목 잡기(맞힌 뒤 · `advAfterHitMore`) · 매혹(걸린 유닛의 다음 공격 앞) */
        /** 라운드 장부를 비운다 — 산 유닛 · 쓰러진 유닛 모두(적은 라운드마다 새로 서 빈 채로 온다) */
        function t4RoundReset(u) {
            u.t4Seen = null; u.t4Alone = false; u.t4Brand = null; u.t4Sleep = null; u.t4SlumberBonus = 0;
            u.t4Chew = null; u.t4Digest = null;
            // 미뤄 둔 고통(나태 T4 ①) — 라운드가 끝나면 남은 몫은 지운다
            if (u.advDots?.length) u.advDots = u.advDots.filter(x => x.s !== DEFER_PAIN);
        }
        /** 홀로 서기(오만 T4 ①) — 같은 편(소환 제외)이 모두 쓰러졌으면 켜고 그 라운드 끝까지 남긴다(부활로 같은 편이 일어나도 안 꺼진다) · 켜졌나 */
        function t4AloneCheck(u) {
            if (!u.t4Alone && !rt.alliesOf(u).some(x => x !== u && x.hp > 0 && !x.summon)) u.t4Alone = true;
            return u.t4Alone;
        }
        /** 첫 피(분노 T4 ③) — 이 라운드에 이 적을 처음 공격하나 · 적마다 · 시도가 센다(빗나감 · 피함도 그 적의 첫 공격이다) · 부활한 적은 같은 유닛이라 친 적 · 소환된 적은 새 유닛 */
        function t4First(u, d) {
            const seen = (u.t4Seen ??= new Set());
            if (seen.has(d)) return false;
            seen.add(d);
            return true;
        }
        /** 때리는 쪽 데미지 %(같은 괄호) — 첫 피 · 허기(폭식 ① — 라운드가 열린 뒤 초마다 · 상한 고정) · 씹을수록(폭식 ② — 이 적에게 쌓은 겹) · 홀로 서기 · 내려다보기(오만 ③ — 지금 HP 수치가 나보다 낮은 적 · 같으면 안 켜진다) */
        function t4Cond(u, d, fb) {
            const A = u.adv ?? NO_ADV;
            let c = 0;
            if (fb) c += A.wrath_firstblood;
            if (A.glut_hunger > 0) c += Math.min(B.mastery_t4_hunger_cap_pct, A.glut_hunger * Math.max(0, t - roundAt));
            if (A.glut_chew > 0) c += A.glut_chew * (d.t4Chew?.get(u) ?? 0);
            if (A.pride_laststand > 0 && t4AloneCheck(u)) c += A.pride_laststand;
            if (A.pride_lookdown > 0 && d.hp < u.hp) c += A.pride_lookdown;
            return c;
        }
        /** 호령(오만 T4 ②) — 그 편 리더(파티 = 편성 첫 칸 · 적 = 결투장 적 영웅 첫 칸)가 칸을 들고 살아 있으면 리더 = +값 · 같은 편 = −값 × [balance.csv:mastery_t4_command_ally_ratio] · 아니면 0 */
        function t4Command(u) {
            const lead = u.side === 'party' ? partyLead : encounter ? units.enemies.find(e => !e.summon) ?? null : null;
            const v = lead?.adv?.pride_command ?? 0;
            if (!(v > 0) || lead.hp <= 0) return 0;
            return u === lead ? v : -v * B.mastery_t4_command_ally_ratio;
        }
        /** 낙인(색욕 T4 ①) — 이 적에 찍힌 낙인 중 때리는 쪽 편이 찍은 것의 합(흡혈에 더한다 — 피해 종류가 가르는 흡혈 규칙 그대로) */
        function t4BrandLs(u, d) {
            let s = 0;
            for (const b of Object.values(d.buffs ?? {})) if (b.stat === 'brand' && b.bside === u.side) s += b.v;
            return s;
        }
        /**
         * 맞힌 직격 뒤(rng 0) — 연타 표지 · 광분 · 깊은 잠 깨기 · 씹을수록 / 소화 겹 · 낙인 · 매혹 · 도취 — `strikeOnce` 가 `hit` 이벤트 뒤에 부른다
         *   광분(분노 ②) — 치명이면 창이 없을 때만 [balance.csv:mastery_t4_frenzy_sec] 초(주는 최종 데미지 +값 · 받는 피해 +[balance.csv:mastery_t4_frenzy_taken_pct]) · 창이 끝나야 다시 걸린다
         *   낙인(색욕 ①) — 한 번에 한 적 · 찍힌 적이 쓰러졌거나(지워졌거나) 없으면 이번에 맞힌 적 · 라운드 끝까지 · 매혹(②) — 굴릴 때까지 · 도취(③) — [balance.csv:mastery_t4_intoxicate_sec] 초 · 다시 맞히면 시간만 새로
         */
        function t4OnHit(u, d, crit, sk) {
            if (crit && sk) u.t4Crit = true;   // 연타(분노 ①) — skill_runtime.turn 이 이 시전의 끝에 읽는다
            if (d.t4Sleep && d.hp > 0) t4Wake(d);   // 깊은 잠 — 직격에 맞으면 깬다
            if (u.side === d.side || u.hp <= 0) return;
            const A = u.adv ?? NO_ADV;
            if (crit && A.wrath_frenzy > 0 && !u.buffs[T4N.frenzy]) {
                const until = t + B.mastery_t4_frenzy_sec;
                advWin(u, T4N.frenzy, 'final_dmg_pct', A.wrath_frenzy, until, { s: T4N.frenzy });
                advWin(u, `${T4N.frenzy}:taken`, 'dr_pct', -B.mastery_t4_frenzy_taken_pct, until, { s: T4N.frenzy });
            }
            if (d.hp <= 0) return;
            if (A.glut_chew > 0) { const m = (d.t4Chew ??= new Map()); m.set(u, Math.min(B.mastery_t4_chew_max, (m.get(u) ?? 0) + 1)); }
            if ((d.adv?.glut_digest ?? 0) > 0) { const m = (d.t4Digest ??= new Map()); m.set(u, Math.min(B.mastery_t4_digest_max, (m.get(u) ?? 0) + 1)); }
            if (d.summon) return;
            if (A.lust_brand > 0) {
                const key = `${T4N.brand}@${u.key}`, b = u.t4Brand;
                if (!(b && b.hp > 0 && b.buffs[key])) { u.t4Brand = d; advWin(d, key, 'brand', A.lust_brand, Infinity, { by: u.key, foe: true, s: T4N.brand, bside: u.side, roundEnd: 'close' }); }
            }
            if (A.lust_charm_side > 0) advWin(d, `${T4N.charm}@${u.key}`, 'charm', A.lust_charm_side, Infinity, { by: u.key, foe: true, s: T4N.charm, roundEnd: 'close' });
            if (A.lust_intoxicate > 0) advWin(d, `${T4N.intoxicate}@${u.key}`, 'intoxicate', A.lust_intoxicate, t + B.mastery_t4_intoxicate_sec, { by: u.key, foe: true, s: T4N.intoxicate });
        }
        /** 깨운다(깊은 잠) — 잔 시간 × 값이 최종 데미지로 그 라운드 끝까지 남는다 · 깨자마자 나간다(물리 무기 = 다음 차례가 지금 · 경직 · 스턴 몫은 남긴다 · 마법 무기 = 칸 하나가 찬 채로) */
        function t4Wake(u) {
            const s = u.t4Sleep;
            if (!s) return;
            u.t4Sleep = null;
            u.t4SlumberBonus = (u.adv?.sloth_slumber ?? 0) * Math.min(Math.max(0, t - s.from), B.mastery_t4_slumber_max_sec);
            if (u.noBasic) { if (!(u.charges >= 1)) { u.charges = 1; timeline.push({ t: r1(t), e: 'charge', u: u.key, ch: u.charges }); } }
            else u.next = Math.max(0, (u.stagUntil ?? 0) - t, (u.stunUntil ?? 0) - t);
        }
        /** 시기 T4 — 맞힐 때 그 칸의 확률로(rng 1회) 빼앗는다: 빼앗기(①) = 최종 데미지 · 훔친 갑옷(②) = 방어 % · 모든 원소 저항 %p(그 적 − · 나 + · 다시 걸리면 시간만 새로) · 발목 잡기(③) = 스킬 쿨 */
        function t4Steal(u, d, A) {
            if (A.envy_snatch > 0 && rng() < Math.min(1, A.envy_snatch)) {
                const p = B.mastery_t4_snatch_pct, until = t + B.mastery_t4_snatch_sec;
                advWin(d, `${T4N.snatch}@${u.key}`, 'final_dmg_pct', -p, until, { by: u.key, foe: true, s: T4N.snatch });
                advWin(u, T4N.snatch, 'final_dmg_pct', p, until, { s: T4N.snatch });
            }
            if (A.envy_covet > 0 && rng() < Math.min(1, A.envy_covet)) {
                const p = B.mastery_t4_covet_pct, until = t + B.mastery_t4_covet_sec;
                advWin(d, `${T4N.covet}@${u.key}`, 'def_pct', -p, until, { by: u.key, foe: true, s: T4N.covet });
                advWin(d, `${T4N.covet}:res@${u.key}`, 'res_pct', -p, until, { by: u.key, foe: true, s: T4N.covet });
                advWin(u, T4N.covet, 'def_pct', p, until, { s: T4N.covet });
                advWin(u, `${T4N.covet}:res`, 'res_pct', p, until, { s: T4N.covet });
            }
            if (A.envy_hamstring > 0 && rng() < Math.min(1, A.envy_hamstring)) t4Hamstring(u, d);
        }
        /**
         * 발목 잡기(시기 ③) — 그 적의 **쿨이 도는** 칸마다 [balance.csv:mastery_t4_hamstring_sec] 초 늦춘다 · 쿨 한 바퀴 동안 칸마다 늘린 합은 그 칸 쿨 × [balance.csv:mastery_t4_hamstring_cap_pct] 까지 ·
         *   한 바퀴 = 늘린 몫을 뺀 준비 시각이 그대로인 동안(다시 쓰면 새 바퀴 — 스턴 같은 다른 밀기도 새 바퀴로 읽힌다) · 칸마다 `cd` 이벤트 · 늘린 칸이 있으면 표식 창(칩) · rng 0
         */
        function t4Hamstring(u, d) {
            const sec = B.mastery_t4_hamstring_sec;
            let any = false;
            for (const a of d.actives ?? []) {
                if (a.off || !Number.isFinite(a.readyAt) || !(a.readyAt > t + EPS)) continue;
                const lap = a.readyAt - (a.t4Push ?? 0);
                if (a.t4Lap === undefined || Math.abs(lap - a.t4Lap) > EPS) { a.t4Lap = a.readyAt; a.t4Push = 0; }
                const add = Math.min(sec, cooldownSec(B, d, a.def) * B.mastery_t4_hamstring_cap_pct - a.t4Push);
                if (!(add > EPS)) continue;
                a.readyAt += add;
                a.t4Push += add;
                cdEvent(d, a);
                any = true;
            }
            if (any) advWin(d, `${T4N.hamstring}@${u.key}`, 'cd_push', -sec, t + sec, { by: u.key, s: T4N.hamstring });
        }
        /** 맞는 쪽 몫 — 나태 T4 ① 미뤄 둔 고통: 맞은 직격 피해 × 값(최대 0.9)을 바로 받지 않는다 · 없으면 null */
        function t4Incoming(u, d, into) {
            const v = d.adv?.sloth_deferpain ?? 0;
            if (!(v > 0) || !(into > 0)) return null;
            const defer = Math.floor(into * Math.min(0.9, v));
            return defer > 0 ? { into: into - defer, defer } : null;
        }
        /** 맞은 뒤 — 미룬 몫은 [balance.csv:mastery_t4_deferpain_sec] 에 걸쳐 나눠 받는다(장치 지속 피해 `sin_sloth_t4_deferpain` · 남은 몫에 더한다 · 저항 · 나누기 없음) */
        function t4IncomingAfter(u, d, tin) {
            if (!(tin.defer > 0) || d.hp <= 0) return;
            const sec = B.mastery_t4_deferpain_sec;
            d.advDots ??= [];
            const old = d.advDots.find(z => z.s === DEFER_PAIN);
            const left = old ? old.dps * Math.max(0, old.until - t) : 0;
            d.advDots = d.advDots.filter(z => z !== old);
            d.advDots.push({ by: u.key, owner: u, s: DEFER_PAIN, dps: (left + tin.defer) / sec, el: null, until: t + sec, acc: 0 });
        }
        /**
         * 미뤄 둔 죽음(나태 T4 ③) — `advSave` 맨 끝(다른 「안 쓰러짐」 장치가 다 지나간 뒤) · 라운드에 한 번 · HP = 최대 HP × [balance.csv:mastery_t4_deferdeath_start_pct] ·
         *   회복 · 흡혈 · 보호막을 못 받는다(`noHeal` — skill_effects 받는 회복 · 보호막) · 주는 데미지 × 값(`formationDamageMultiplier`) · 닳기는 `t4Tick` · 쓰러지면 `t4Downed` 가 걷는다 · 세웠으면 참
         */
        function t4DeferDeath(d) {
            const v = d.adv?.sloth_deferdeath ?? 0;
            if (!(v > 0) || d.t4DdRound === round) return false;
            d.t4DdRound = round;
            d.t4Dd = { mult: v, acc: 0 };
            d.noHeal = true;
            refreshDerived(d);
            d.hp = Math.max(1, Math.round(d.hpMax * B.mastery_t4_deferdeath_start_pct));
            return true;
        }
        /** 틱마다(전직 트리 틱 앞) — 깊은 잠의 최대 시간 · 미룬 죽음이 [balance.csv:dot_tick_sec] 마다 최대 HP × [balance.csv:mastery_t4_deferdeath_drain_pct] × 간격씩 닳는다(`pay` 이벤트 · 다 닳으면 쓰러진다) */
        function t4Tick(u) {
            if (u.t4Sleep && t + STEP_EPS >= u.t4Sleep.until) t4Wake(u);
            const dd = u.t4Dd;
            if (!dd) return;
            dd.acc += TICK;
            if (dd.acc + EPS < B.dot_tick_sec) return;
            dd.acc -= B.dot_tick_sec;
            const amt = Math.max(1, Math.round(u.hpMax * B.mastery_t4_deferdeath_drain_pct * B.dot_tick_sec));
            u.hp = Math.max(0, u.hp - amt);
            timeline.push({ t: r1(t), e: 'pay', u: u.key, s: T4N.deferdeath, amt, dhp: u.hp });
            if (u.hp <= 0) downed(u);
        }
        /** 소매치기(탐욕 T4 ①) — 몬스터 전투에서 피해 한 번(도트 한 틱도)마다 그 적 처치 골드(파티 골드 배율 · 도감 몫 전) × 값 × (1 + 이 영웅 제 몫 골드 획득)을 라운드 몫에 · 영웅 전투 · 소환 · 같은 편 · 0 피해는 없다 · rng 0 */
        function t4Pick(a, d, dmg) {
            const v = a?.adv?.greed_pickpocket ?? 0;
            if (!(v > 0) || encounter || !(dmg > 0) || a.side === d.side || d.summon || d.hero || !(d.goldReward > 0)) return;
            loot.gold += d.goldReward * d.goldMult * B.gold_rate * v * (1 + (a.goldFind ?? 0));
        }
        /**
         * 쓰러질 때(`downed` 첫머리 · 창이 걷히기 전) — 전리품(탐욕 ③) · 미룬 죽음 끝 · 씹을수록 / 소화 겹 걷기 · 홀로 서기 판정
         *   전리품 — 상대 편 산 영웅마다(칸을 든 · 소환 제외 · 누가 쓰러뜨렸든) 쓰러진 적의 버프(`SPOIL_STATS` · 양수 · 상태이상 · 상대 편 창 · 조용한 창 · 끝없는 창 제외)를 줍는다 ·
         *   주운 시간 = 남은 시간 × 배수(값 × 랭크) · 배수가 [balance.csv:mastery_t4_spoils_full_mult] 이상이면 그 라운드 끝까지(라운드를 열 때 닫힌다) · 열쇠 `sin_greed_t4_spoils:<원래 열쇠>` · `by` = 쓰러진 적
         */
        function t4Downed(d) {
            if (!d.summon) {
                const takers = (d.side === 'party' ? units.enemies : party).filter(x => x.hp > 0 && !x.summon && (x.adv?.greed_spoils ?? 0) > 0);
                const got = takers.length ? Object.entries(d.buffs).filter(([, b]) => SPOIL_STATS.has(b.stat) && b.v > 0 && !b.ail && !b.foe && !b.quiet && !b.field
                    && b.until !== Infinity && b.until > t + EPS) : [];
                if (got.length) for (const x of takers) {
                    const m = x.adv.greed_spoils, full = m >= B.mastery_t4_spoils_full_mult - EPS;
                    for (const [k, b] of got) x.buffs[`${T4N.spoils}:${k}`] = { stat: b.stat, v: b.v, until: full ? Infinity : t + (b.until - t) * m, element: b.element ?? null,
                        by: d.key, s: T4N.spoils, quiet: true, ...(full ? { roundEnd: 'close' } : {}) };
                    refreshDerived(x);
                }
            }
            if (d.t4Dd) { d.t4Dd = null; d.noHeal = false; refreshDerived(d); }
            d.t4Chew = null; d.t4Digest = null;
            for (const x of [...party, ...units.enemies]) x.t4Digest?.delete(d);
            for (const x of rt.alliesOf(d)) if (x !== d && x.hp > 0 && (x.adv?.pride_laststand ?? 0) > 0) t4AloneCheck(x);
        }
        /** 매혹 굴림(색욕 T4 ②) — 걸린 유닛의 다음 공격 앞(skill_runtime `ctx.charmRoll`) · 걸린 매혹을 다 걷고 가장 센 확률로 rng 1회 · 같은 편(자기 빼고)이 없으면 굴리지 않는다 · 성공이면 `charm` 이벤트 */
        function t4CharmRoll(u) {
            let p = -1;
            for (const [k, b] of Object.entries(u.buffs)) if (b.stat === 'charm') { if (b.v > p) p = b.v; delete u.buffs[k]; }
            if (p < 0 || !alive(rt.alliesOf(u)).some(x => x !== u)) return false;
            if (!(rng() < Math.min(1, p))) return false;
            timeline.push({ t: r1(t), e: 'charm', u: u.key, s: T4N.charm });
            return true;
        }
        /** 관전 칩 줄(`effects` — battle_effects `addConditions`) — 창이 아닌 죄종 T4 상태 · 출처 = 노드 id */
        function t4Rows(u, add) {
            const A = u.adv ?? NO_ADV;
            if (u.t4Sleep) add('slumber', T4N.slumber, 'slumber', A.sloth_slumber, u.t4Sleep.until, false);
            else if (u.t4SlumberBonus > 0) add('slumber', T4N.slumber, 'final_dmg_pct', u.t4SlumberBonus, null, false);
            if (u.t4Dd) add('deferdeath', T4N.deferdeath, 'deferred_death', u.t4Dd.mult, null, true);
            if (A.glut_hunger > 0) add('hunger', T4N.hunger, 'hunger', A.glut_hunger, null, false, { cap: B.mastery_t4_hunger_cap_pct });
            if (A.pride_laststand > 0 && u.t4Alone) add('laststand', T4N.laststand, 'atk_pct', A.pride_laststand, null, false);
            const cmd = t4Command(u);
            if (cmd) add('command', T4N.command, 'final_dmg_pct', cmd, null, cmd < 0);
            for (const [a, n] of u.t4Chew ?? []) if (n > 0 && a.adv?.glut_chew > 0) add('chew@' + a.key, T4N.chew, 'chew', a.adv.glut_chew * n, null, true, { n });
            for (const [a, n] of u.t4Digest ?? []) if (n > 0 && A.glut_digest > 0) add('digest@' + a.key, T4N.digest, 'dr_pct', Math.min(0.9, A.glut_digest * n), null, false, { n });
        }

        /* ── 전직 트리 장치 3b ~ 3e [2026-11-14 · R471 · advance_tree_draft §4 ~ §7 · PLAN_advance_tree_impl 「남은 일」] ──────────────────────
           전사 · 기사 · 궁수 · 사제 서른여섯 스킬의 변형 · 덤. 새 굴림은 그 장치를 든 유닛이 있을 때만 생긴다(확률 장치 · 무작위 대상) — 안 든 판의 rng 수열은 그대로다 */
        const unitByKey = k => party.find(x => x.key === k) ?? units.enemies.find(x => x.key === k) ?? null;
        const tfOfKey = k => { const x = unitByKey(k); return x ? tfOf(x) : NO_ADV; };
        const taOfKey = k => { const x = unitByKey(k); return x ? taOf(x) : NO_ADV; };
        /** 그 스킬이 건 창 하나(`s` 가 같은 첫 창) · 없으면 null */
        const winOf = (u, sid) => { for (const b of Object.values(u.buffs ?? {})) if (b.s === sid) return b; return null; };
        /** 그 유닛의 그 전직 스킬 타격 줄(민 값) — 덤이 「그 스킬 데미지의 일부」를 칠 때 */
        const hitLineOf = (u, id) => { const def = advOf(u); return def?.id === id ? SK.scaleDef(def, u.stats ?? null, u.fx?.skillTags).effects.find(e => e.effect === 'hit') ?? null : null; };
        /** 칸 하나의 준비 시각이 바뀌었다 — 재생기가 그 칸의 쿨을 다시 그린다(`cd` · INTERFACE §2-6) */
        const cdEvent = (u, a) => timeline.push({ t: r1(t), e: 'cd', u: u.key, s: a.def.id, ready: r1(a.readyAt) });
        /** 스턴 한 번 — 장치가 거는 스턴(시간 = 초) · 시전 안이면 「한 시전 한 번」 장부를 탄다 */
        const stunX = (u, x, sec, s) => { if (sec > 0 && x.hp > 0 && !x.summon) rt.applyStatus(u, x, { id: s, status: `${s}_stun`, stat: 'stun', value: 0, dur: sec, element: null, roundEnd: 'keep', ailment: 'stun' }, t); };
        /** 회복 하나 — 받는 회복 +% 를 곱한다 · 넘친 몫은 버린다 · `heal` 이벤트 */
        function advHeal(by, x, amt, s) {
            if (x.hp <= 0) return;
            const raw = Math.round(amt * (1 + (x.recv ?? 0)));
            healOver(x, raw);   // 색욕 T3 ③ — 장치 회복의 넘친 몫 (R627)
            const got = Math.min(x.hpMax - x.hp, raw);
            if (!(got > 0)) return;
            x.hp += got;
            timeline.push({ t: r1(t), e: 'heal', a: by.key, d: x.key, amt: got, dhp: x.hp, s });
        }
        /**
         * 장치 피해 하나 — 굴림 없는 정해진 양(넘김 · 대신 맞기 · 번짐 · 터짐 · 고정 몫). `bar` = 배리어를 거친다(대신 맞기 · 넘김) · 아니면 비직격(HP 에서 바로) ·
         *   `dot`(`k: adv`) 이벤트 · 기여 · 쓰러짐 · 돌려주는 값 = 넘친 몫
         */
        function advLand(a, d, incoming, s, ty = null, bar = true, canShare = true) {
            incoming = guardDamage(d, incoming);
            if (!(incoming > 0) || d.hp <= 0) return 0;
            const had = bar && !!d.barrier;   // 배리어를 거쳤으면 흡수 후 조각 합을 싣는다 — 재생기의 보호막 막대(R517)
            const { damage: dmg, ov } = landWithCover(a, d, incoming, ty, { bar, canShare });
            const ev = { t: r1(t), e: 'dot', a: a.key, d: d.key, k: 'adv', s, dmg, dhp: d.hp };
            if (had) ev.bar = barrierSum(d);
            if (ty) ev.ty = ty;
            if (ov) ev.ov = ov;
            timeline.push(ev);
            const real = dmg - ov, ca = a.side !== d.side ? credit(a) : null, cd = credit(d);
            if (ca) ca.dealt += real;
            if (cd) cd.taken += real;
            noteTaken(d, a, real);
            if (d.hp <= 0) { if (ca && d.side !== 'party' && !d.summon && !d.rewarded) ca.kills += 1; killHeal(a, d); downed(d); }
            return ov;
        }
        /** 되돌린 피해 하나(신성한 심판) — 반사 규칙(비직격 · `reflect` 이벤트) · 돌려주는 값 = 실제로 깎은 양 */
        function advReflect(src, x, incoming, s, by = src?.key) {
            incoming = guardDamage(x, formationDamage(src, x, incoming));
            if (!(incoming > 0) || x.hp <= 0) return 0;
            const { damage: dmg, ov: bov, sharedDamage } = landWithCover(src, x, incoming, null, { by });
            const ev = { t: r1(t), e: 'reflect', a: by, d: x.key, dmg, ahp: x.hp, s };
            if (bov) ev.ov = bov;
            timeline.push(ev);
            const cS = src ? credit(src) : null, cX = credit(x);
            if (cS) cS.dealt += dmg - bov;
            if (cX) cX.taken += dmg - bov;
            noteTaken(x, src, dmg - bov);
            if (x.hp <= 0) { if (cS && x.side !== 'party' && !x.summon && !x.rewarded) cS.kills += 1; killHeal(src, x); downed(x); }
            return dmg - bov + sharedDamage;
        }

        /**
         * 쓰러질 피해에서 세운다 — 버티기(창 · 아군마다 n 번 · 남는 HP = 최대 × 값 · 변형 = 잠깐 받는 피해 감소 · 받는 회복 증가) · 헌신 변형 2(창 동안 HP 1) ·
         *   피해 적용(`applyDamage` · `loseHp`)이 부른다 · 세웠으면 참 · rng 0
         */
        function advSave(d) {
            if (d.summon) return false;
            if (d.t4Dd) return false;   // 미룬 죽음(나태 T4 ③) 동안 다 닳으면 쓰러진다 — 다른 장치가 다시 세우지 않는다 (R634)
            // 첫 원정의 버티는 몬스터(R623 · `OPENING_SPAWN.steady` — 1-1 주술사) — 첫 행동 전엔 HP 1 에서 선다 · 창 · 횟수 없음 · rng 0
            if (d.steady) { d.hp = 1; return true; }
            const e = stateOf(d, 'endure');
            if (e) {
                const [key, w] = e;
                const tf = tfOfKey(w.by), ta = taOfKey(w.by);
                w.n ??= tf.endure_twice ?? 1;
                d.hp = Math.max(1, Math.round(d.hpMax * w.v));
                w.n -= 1;
                if (w.n <= 0) { delete d.buffs[key]; timeline.push({ t: r1(t), e: 'buffEnd', u: d.key, s: w.s ?? key }); }
                if (tf.endure_guard) d.buffs['adv:endure_guard'] = { stat: 'dr_pct', v: Math.min(0.9, tf.endure_guard * (tf.endure_guard_double ?? 1)), until: t + (ta.endure_guard || B.advance_after_sec), element: null, by: w.by, quiet: true };
                if (tf.endure_heal_up) d.buffs['adv:endure_heal'] = { stat: 'recv_pct', v: tf.endure_heal_up * (tf.endure_heal_double ?? 1), until: t + (ta.endure_heal_up || B.advance_after_sec), element: null, by: w.by, quiet: true };
                refreshDerived(d);
                return true;
            }
            if (stateOf(d, 'devotion') && tfOf(d).devotion_undying) { d.hp = 1; return true; }
            const card = deployed[d.side];
            if (card?.rule === 'last_stand' && !lastStandUsed[d.side] && card.front.includes(d)) {
                lastStandUsed[d.side] = true;
                d.hp = 1;
                tacEvent(card.card, d.side, { u: d.key, dhp: 1 });
                return true;
            }
            // 미뤄 둔 죽음(나태 T4 ③ · R634) — 위 「안 쓰러짐」 장치가 다 지나간 뒤에도 쓰러질 때 · 라운드에 한 번
            return t4DeferDeath(d);
        }
        /** 헌신 — 이 아군(`d`)이 맞는 직격을 대신 받을 가디언 · 가져오는 몫(덤 = 더 · 가장 다친 아군은 전부) · 가져온 피해 감소 · 없으면 null */
        function devotionOf(d) {
            if (d.summon || d.hp <= 0) return null;
            for (const g of rt.alliesOf(d)) {
                if (g === d || g.hp <= 0) continue;
                const w = stateOf(g, 'devotion')?.[1];
                if (!w) continue;
                const tf = tfOf(g);
                let share = Math.min(1, w.v + (tf.devotion_more ?? 0));
                if (tf.devotion_lowest) {
                    const low = alive(rt.alliesOf(d)).filter(x => x !== g && !x.summon).reduce((a, b) => (hpRatio(b) < hpRatio(a) ? b : a), d);
                    if (low === d) share = 1;
                }
                return { g, share, dr: Math.min(0.9, sumOf(g, 'devotion_dr')) };
            }
            // 맹세한 방패(기사 마스터리 T4 ② · `adv.aura_guard_share` · 2026-11-14 R437) — 오오라가 켜진 기사가 다른 아군 직격의 값만큼을 대신 받는다
            for (const g of rt.alliesOf(d)) {
                if (g === d || g.hp <= 0 || !g.auraOn || !(g.adv?.aura_guard_share > 0)) continue;
                return { g, share: Math.min(1, g.adv.aura_guard_share), dr: 0, s: 'kni_t4_sworn' };
            }
            return null;
        }
        /** 의지 겹 하나 — 상한 = [balance.csv:will_stack_max] + 덤 · 가득 차면 변형 2 가 파티에 나눈다(한 창에 한 번) */
        function willStack(d, w) {
            const tf = tfOf(d);
            const max = B.will_stack_max + (tf.will_more_stacks ?? 0);
            if ((w.n ?? 0) >= max) return;
            w.n = (w.n ?? 0) + 1;
            if (w.n < max || !tf.will_share || w.shared) return;
            w.shared = true;
            const v = Math.min(0.9, w.n * w.v) * Math.min(1, tf.will_share);
            const until = tf.will_share_long ? t + (w.until - t) * tf.will_share_long : w.until;
            for (const x of alive(rt.alliesOf(d))) if (x !== d && !x.summon) advWin(x, 'adv:will_share', 'dr_pct', v, until, { by: d.key });
        }
        /** 신성한 심판 — 받은 직격 × 값을 때린 적(변형 1 = 적 전원에게 나눠 · 덤 = 나누지 않고)에게 되돌린다 · 합을 쌓는다 · 덤 회복 · 일찍 터짐 */
        function judge(g, a, dmg, w) {
            const tf = tfOf(g);
            const amt = dmg * w.v;
            const list = tf.judg_split ? alive(rt.foesOf(g)).filter(x => !x.summon) : [a];
            const each = tf.judg_split && !tf.judg_split_full ? amt * (1 + tf.judg_split) / Math.max(1, list.length) : amt;
            let sum = 0;
            for (const x of list) sum += advReflect(g, x, F.indirect(each), 'kni_divinejudgment');
            g.advJudg = (g.advJudg ?? 0) + sum;
            if (tf.judg_heal && sum > 0) advHeal(g, g, sum * tf.judg_heal, 'kni_divinejudgment');
            if (tf.judg_early && !g.advJudgBurst && g.advJudg >= g.hpMax * tf.judg_early) judgBurst(g, tf);
        }
        function judgBurst(g, tf) {
            g.advJudgBurst = true;
            if (!(g.advJudg > 0) || g.hp <= 0) return;
            const dmg = F.indirect(g.advJudg * tf.judg_burst);
            for (const x of alive(rt.foesOf(g))) advLand(g, x, dmg, 'kni_divinejudgment', null, false);
        }
        /** 속죄 — 저주받은 적이 받은 피해 × 값만큼 시전자 편 회복(나눠서 · 덤 = 가장 다친 아군에게 몰아서) */
        function atoneHeal(w, real) {
            const p = unitByKey(w.by);
            if (!p || p.hp <= 0) return;
            const tf = tfOf(p);
            const allies = alive(rt.alliesOf(p)).filter(x => !x.summon);
            if (!allies.length) return;
            const total = real * w.v;
            if (tf.aton_focus) { advHeal(p, allies.reduce((a, b) => (hpRatio(b) < hpRatio(a) ? b : a)), total, 'pri_atonement'); return; }
            for (const x of allies) advHeal(p, x, total / allies.length, 'pri_atonement');
        }
        /**
         * 맞은 뒤 [`strikeOnce` · 맞힌 직격마다 · 상대 편끼리] — 의지 겹 · 신성한 심판 · 속죄 · 사냥 표식 번짐(덤) · 몽크 반격 · 지원 사격 반격 사격 ·
         *   반격 · 반격 사격은 반격 중엔 안 한다(`countering`) · 장치가 없으면 아무 일도 없다
         */
        function advStruck(u, d, s, sk, dmg, real) {
            if (d.hp > 0) { const w = stateOf(d, 'will')?.[1]; if (w) willStack(d, w); }
            const jw = d.hp > 0 ? stateOf(d, 'reflect_win')?.[1] : null;
            if (jw && u.hp > 0 && dmg > 0) judge(d, u, dmg, jw);
            const aw = stateOf(d, 'atone')?.[1];
            if (aw && real > 0) atoneHeal(aw, real);
            const mk = d.buffs?.arc_huntersmark;
            if (mk && real > 0) {
                const o = unitByKey(mk.by), v = o ? tfOf(o).mark_share : 0;
                if (v) for (const x of alive(rt.alliesOf(d))) if (x !== d) advLand(o, x, F.indirect(real * v), 'arc_huntersmark', null, false);
            }
            if (!countering && u.hp > 0) { monkCounter(u, d); supportCounter(u, d); }
        }
        /** 몽크 반격 — 맞은 몽크(변형 1 = 전열 아군이 맞아도 · 덤 = 후열도)가 때린 적(변형 2 = 그 줄 · 덤 = 적 전원)에게 창 값 배율로 물리 직격 · 덤 경직 */
        function monkCounter(a, d) {
            for (const m of [d, ...rt.alliesOf(d).filter(x => x !== d)]) {
                if (m.hp <= 0 || m.summon || a.hp <= 0) continue;
                const w = stateOf(m, 'counter_win')?.[1];
                if (!w || m.stagUntil > t + STEP_EPS || (m.stunUntil ?? 0) > t + STEP_EPS) continue;
                const tf = tfOf(m);
                let ratio = 1;
                if (m !== d) {
                    if (!tf.counter_front || ((d.rank ?? 0) !== 0 && !tf.counter_back)) continue;
                    ratio = Math.min(1, tf.counter_front);
                }
                const foes = alive(rt.foesOf(m));
                const list = tf.counter_all ? foes : tf.counter_row ? foes.filter(x => x === a || sameRank(x, a)) : [a];
                countering = true;
                try {
                    for (const x of list) {
                        if (m.hp <= 0) break;
                        if (x.hp <= 0) continue;
                        const r = advHit(m, x, w.v * ratio * (x === a ? 1 : Math.min(1, tf.counter_row ?? 1)), 'physical', 'pri_counter', { statMult: advCoef(m, EFFECTS.counter_win.attr) });
                        if (r.hit && tf.counter_stagger && x.hp > 0) stagger(x, m, 0, tf.counter_stagger);
                    }
                } finally { countering = false; }
            }
        }
        /** 지원 사격 변형 2 — 창 동안 아군이 맞으면 레인저가 때린 적에게 반격 사격(덤 = 두 발) */
        function supportCounter(a, d) {
            for (const r of alive(rt.alliesOf(d))) {
                const w = stateOf(r, 'support_fire')?.[1];
                if (!w) continue;
                const tf = tfOf(r);
                if (!tf.sf_counter) continue;
                countering = true;
                try { for (let k = 0; k < (tf.sf_counter_two ?? 1) && a.hp > 0 && r.hp > 0; k++) advHit(r, a, w.v * tf.sf_counter, null, 'arc_supportingfire', { statMult: advCoef(r, EFFECTS.support_fire.attr) }); }
                finally { countering = false; }
            }
        }
        /** 지원 사격 변형 1 — 아군 스킬 타격에도 확률로(rng 1회) 화살(덤 = 두 발) */
        function supportSkill(u, d) {
            for (const r of alive(rt.alliesOf(u))) {
                const w = stateOf(r, 'support_fire')?.[1];
                if (!w) continue;
                const tf = tfOf(r);
                if (!tf.sf_skills || !(rng() < Math.min(1, tf.sf_skills))) continue;
                for (let k = 0; k < (tf.sf_skill_two ?? 1) && d.hp > 0 && r.hp > 0; k++) advHit(r, d, w.v, null, 'arc_supportingfire', { statMult: advCoef(r, EFFECTS.support_fire.attr) });
            }
        }
        /** 천벌 — 대상에 걸린 디버프 · 상태이상 수(같은 상태이상은 하나) × 하나의 몫(상한) · 변형 2 = 지우고 그만큼 크게(창을 지금 닫는다 — 다음 틱 만료가 이벤트를 낸다) */
        function punishCount(u, d, tf) {
            const list = Object.values(d.buffs).filter(b => (b.ail || b.foe) && b.until > t + EPS);
            const seen = new Set();
            let n = 0;
            for (const b of list) { const k = b.ail ? `ail:${b.ail}` : b.s; if (seen.has(k)) continue; seen.add(k); n++; }
            if (!n) return 0;
            if (tf.pun_consume) { for (const b of list) b.until = t; return n * (B.pun_per + tf.pun_consume) * (tf.pun_consume_double ?? 1); }
            return Math.min(n, B.pun_cap + (tf.pun_cap ?? 0)) * (B.pun_per + (tf.pun_more ?? 0));
        }
        /** 창 하나를 다른 유닛에게 옮겨 건다(남은 시간 · 같은 값) — 천벌 덤 · 정화 되돌리기 · 화상 옮기기 */
        function copyWinTo(key, b, x, caster) {
            const dur = b.until - t;
            if (!(dur > EPS) || !Number.isFinite(dur) || x.hp <= 0) return;
            const status = key.split('@')[0];
            rt.applyStatus(caster, x, { id: b.s ?? status, status, stat: b.stat, value: b.v, dur, element: b.element ?? null, roundEnd: b.roundEnd ?? 'keep', ailment: b.ail ?? null,
                ...(b.stat === 'poison' ? { dps: b.v } : {}), ...(b.hit ? { hit: b.hit } : {}) }, t);
        }
        /** 넘김 — 쓰러뜨리고 남은 피해를 다음 적(전열 배열 첫)에게 · `hops` 번까지 이어진다 */
        function passOver(u, d, amt, s, hops) {
            const live = foesAlive(u).filter(x => !x.summon);
            if (!live.length || !(amt > 0)) return;
            const front = live.filter(x => (x.rank ?? 0) === 0);
            const x = (front.length ? front : live)[0];
            const ov = advLand(u, x, Math.round(amt), s);
            if (ov > 0 && hops > 1) passOver(u, x, ov, s, hops - 1);
        }
        /** 재장전 — 스킬로 쓰러뜨리면 그 스킬(덤 = 전부)의 쿨 초기화 · 라운드당 상한 = 창 값 · 변형 1 = 다음 한 방 · 변형 2 = 적 전원 경직 */
        function reload(u, s, rw) {
            const cap = Math.floor(rw.v + EPS);
            if ((u.advReloadN ?? 0) >= cap) return;
            const tf = rw.tf ?? NO_ADV;
            const slots = u.actives.filter(a => !a.off && Number.isFinite(a.readyAt) && a.readyAt > t + EPS && (tf.reload_all || a.def.id === s));
            if (!slots.length) return;
            u.advReloadN = (u.advReloadN ?? 0) + 1;
            for (const a of slots) { a.readyAt = t; cdEvent(u, a); }
            if (tf.reload_empower) u.advEmp = { s, n: tf.reload_empower_two ?? 1, v: tf.reload_empower };
            if (tf.reload_stagger) for (const x of foesAlive(u)) stagger(x, u, 0, tf.reload_stagger * (tf.reload_stagger_long ?? 1));
        }
        /** 처치 뒤 [`strikeOnce` · 직격이 쓰러뜨렸다] — 재장전 · 넘김 · 크루세이더 (1) 창 연장 · 공속 겹 · 일격 덤 · 연쇄 평타 · 터짐 · 표식 · 저주 · 천벌 옮기기 · 화상 옮기기 */
        function advKill(u, d, s, sk, ov, total) {
            const tf = tfOf(u);
            if (sk && s && !sk.advOwn) { const rw = stateOf(u, 'reload')?.[1]; if (rw) reload(u, s, rw); }
            if (ov > 0) {
                if ((s === 'war_mutualruin' && tf.ruin_overflow) || (s === 'war_thorswrath' && tf.thor_overflow)) passOver(u, d, ov, s, 1);
                else if (s === 'kni_condemnation' && tf.cond_overflow) passOver(u, d, ov * Math.min(1, tf.cond_overflow), s, tf.cond_overflow_two ? 2 : 1);
            }
            const rw = winOf(u, 'kni_retribution');
            if (rw) {
                if (tf.ret_extend) retExtend(u, tf, taOf(u));
                if (tf.ret_kill_haste) { const cur = u.buffs['adv:ret_haste']; u.buffs['adv:ret_haste'] = { stat: 'period_pct', v: (cur?.v ?? 0) + tf.ret_kill_haste, until: rw.until, element: null, by: u.key, quiet: true }; refreshDerived(u); }
            }
            if (s === 'arc_singlestrike' && tf.ss_refund) for (const a of u.actives) if (a.def.id === s && a.readyAt > t + EPS) { a.readyAt = t + (a.readyAt - t) * (1 - tf.ss_refund); cdEvent(u, a); }
            if (stateOf(u, 'chain_splash')) {
                if (!sk && tf.cd_kill_chain) u.advKillBasic = true;
                if (tf.cd_explode && total > 0) for (const x of alive(rt.alliesOf(d))) if (sameRank(x, d)) advLand(u, x, F.indirect(total * tf.cd_explode), 'arc_chaindraw', null, false);
            }
            moveCurse(d, 'arc_huntersmark', 'mark_move', 'mark_move_refresh');
            const aw = d.buffs?.pri_atonement;
            if (aw) {
                const p = unitByKey(aw.by), tfp = p ? tfOf(p) : NO_ADV;
                if (tfp.aton_kill_heal && p.hp > 0) for (const x of alive(rt.alliesOf(p))) if (!x.summon) advHeal(p, x, x.hpMax * tfp.aton_kill_heal, 'pri_atonement');
                moveCurse(d, 'pri_atonement', 'aton_move', 'aton_move_refresh');
            }
            if (s === 'pri_punishment' && tf.pun_spread) for (const [key, b] of Object.entries(d.buffs)) {
                if (!(b.ail || b.foe) || !(b.until > t + EPS)) continue;
                for (const x of alive(rt.alliesOf(d))) if (x !== d && sameRank(x, d)) copyWinTo(key, b, x, unitByKey(b.by) ?? u);
            }
            const bw = strongestOf(d, 'burn');
            if (bw) {
                const pal = alive(rt.alliesOf(u)).find(x => x.aura?.id === 'kni_elemconvert' && tfOf(x).conv_burn_spread);
                const nb = pal ? alive(rt.alliesOf(d)).find(x => x !== d && sameRank(x, d)) : null;
                const key = nb ? Object.keys(d.buffs).find(k => d.buffs[k] === bw) : null;
                if (key) copyWinTo(key, bw, nb, pal);
            }
        }
        /** 사냥 표식 · 속죄 — 쓰러진 적의 창(열쇠 `key`)을 다음 HP 최다 적(전열 먼저)에게 옮긴다 · 값 = 변형 몫만큼 더 · 덤 = 시간이 새로 */
        function moveCurse(d, key, fx, refresh) {
            const w = d.buffs?.[key];
            if (!w) return;
            const tf = tfOfKey(w.by);
            if (!tf[fx]) return;
            const next = alive(rt.alliesOf(d)).filter(x => x !== d && !x.summon);
            const front = next.filter(x => (x.rank ?? 0) === 0);
            const pool = front.length ? front : next;
            if (!pool.length) return;
            const x = pool.reduce((a, b) => (b.hp > a.hp ? b : a));
            const until = tf[refresh] ? t + (SK.statuses[key]?.dur ?? 0) : w.until;
            const v = w.stat === 'dr_pct' ? w.v - tf[fx] : w.v + tf[fx];
            x.buffs[key] = { ...w, v, until };
            refreshDerived(x);
            timeline.push({ t: r1(t), e: 'buff', u: x.key, s: w.s ?? key, stat: w.stat, v, until: r1(until) });
        }
        /** 크루세이더 (1) 변형 2 — 창 동안 처치마다 그 시전의 창을 값만큼 늘린다 · 합은 인자(초)까지 */
        function retExtend(u, tf, ta) {
            const used = u.advRetExt ?? 0;
            const add = Math.min(tf.ret_extend, (ta.ret_extend || 0) - used);
            if (!(add > 0)) return;
            u.advRetExt = used + add;
            for (const w of Object.values(u.buffs)) {
                if (w.s !== 'kni_retribution' || !Number.isFinite(w.until)) continue;
                w.until += add;
                if (!w.quiet) timeline.push({ t: r1(t), e: 'buff', u: u.key, s: w.s, stat: w.stat, v: w.v, until: r1(w.until), ext: true });
            }
        }
        /** 물리 → 원소 전환 몫 — 때리는 쪽 `phys_conv` 창마다 `{el, share, amp, pen, procChance, procMult, burn, by}` · 없으면 null (formula.strike `conv`) */
        function convOf(u, d) {
            let list = null;
            for (const b of Object.values(u.buffs)) {
                if (b.stat !== 'phys_conv' || !b.element) continue;
                const tf = tfOfKey(b.by);
                const c = {
                    el: b.element, by: b.by,
                    share: b.v + (tf.conv_vs_def ? Math.max(0, d.def ?? 0) * tf.conv_vs_def : 0),
                    amp: Object.values(u.buffs).reduce((n, x) => n + (x.stat === 'conv_amp' && x.element === b.element ? x.v : 0), 0),
                    pen: b.element === 'fire' ? tf.conv_pen ?? 0 : 0,
                };
                if (b.element === 'lightning' && tf.ret_crit) { c.procChance = tf.ret_crit; c.procMult = taOfKey(b.by).ret_crit || B.thunderstrike_proc_mult; }
                if (b.element === 'fire' && tf.conv_burn) c.burn = tf.conv_burn;
                (list ??= []).push(c);
            }
            return list;
        }
        /** 공세 오오라 — 받는 아군마다 값 배수(덤 = 켠 기사 자신 두 배 · 변형 = 마법 무기 캐스팅 · 물리 무기 공속) · 칸 +n · 한 발 더 확률 (castAura 가 부른다 — 창을 거는 순간이라 `tf` 는 정의에서 읽는다) */
        function offenseOf(p, tgt, x) {
            const tf = p.aura?.def?.tf ?? NO_ADV;
            let m = 1;
            if (tgt === p && tf.oa_self_double) m *= tf.oa_self_double;
            const speed = x.stat === 'period_pct';
            if (speed && tgt.noBasic && tf.oa_caster) m += tf.oa_caster;
            if (speed && !tgt.noBasic && tf.oa_fighter) m += tf.oa_fighter;
            return { m, chargeAdd: speed && tgt.noBasic && tf.oa_cast_charge ? tf.oa_cast_charge : 0, dshot: speed && !tgt.noBasic && tf.oa_double_shot ? tf.oa_double_shot : 0 };
        }
        function advChargeAdd(u) { let n = 0; for (const b of Object.values(u.buffs)) if (b.chargeAdd) n += b.chargeAdd; return n; }
        function advExtraShot(u) { let n = 0; for (const b of Object.values(u.buffs)) if (b.dshot) n += b.dshot; return n; }
        /** 받는 경직의 배수 — 휠윈드 덤(휘두르는 동안) · 강신 변형 2 · 덤(면역 0) · 금강 덤(면역 0) · 없으면 1 */
        function advStaggerMult(u) {
            let m = 1;
            const ww = u.chan?.def.id === 'war_whirlwind' ? u.chan.def.tf?.ww_steady : 0;
            if (ww) m *= Math.max(0, 1 - ww);
            if (winOf(u, 'war_divinedescent')) { const tf = tfOf(u); if (tf.descent_unstaggerable) return 0; if (tf.descent_steady) m *= Math.max(0, 1 - tf.descent_steady); }
            if (winOf(u, 'pri_diamondbody') && tfOf(u).diamond_unstaggerable) return 0;
            return m;
        }
        /** 클렌징 변형 2 — 상태이상이 풀린(만료 · 바로 풀림) 아군 회복 · 덤 = 파티 전원 절반 */
        function cleanseHeal(tgt, byKey) {
            const k = unitByKey(byKey);
            const tf = k ? tfOf(k) : NO_ADV;
            if (!tf.cleanse_heal || tgt.hp <= 0) return;
            advHeal(k, tgt, tgt.hpMax * tf.cleanse_heal, 'kni_cleansing');
            if (tf.cleanse_heal_party) for (const x of alive(rt.alliesOf(tgt))) if (x !== tgt && !x.summon) advHeal(k, x, x.hpMax * tf.cleanse_heal * tf.cleanse_heal_party, 'kni_cleansing');
        }

        /**
         * 걸리는 시간 [`skill_runtime.applyStatus` · `ctx.advStatus`] — `u` = 거는 쪽 · `tgt` = 받는 쪽 · 돌려주는 시간이 0 이하면 안 건다.
         *   창을 여는 순간 장부(의지 잔겹 · 되돌린 합 · 쓴 HP · 연장 · 셋째 평타)를 비운다 · 확률 장치(클렌징 변형 1 · 금강 변형 1)만 rng 1회
         */
        function advStatus(u, tgt, x, dur, at, ail) {
            if (x.stat === 'will') tgt.advWillFade = null;
            else if (x.stat === 'reflect_win') { tgt.advJudg = 0; tgt.advJudgBurst = false; }
            else if (x.stat === 'berserk') tgt.advPaid = 0;
            else if (x.id === 'kni_retribution' && x.stat === 'period_pct') tgt.advRetExt = 0;
            else if (x.id === 'arc_overdraw' && x.stat === 'period_fix') { tgt.advOdN = 0; tgt.advOdBoost = false; }
            const bad = !!ail || tgt.side !== u.side;
            // 드러난 죄(사제 마스터리 T4 ① · R437) — 사제가 상대 편에 거는 디버프 · 상태이상에 받는 피해 증가 창을 같이 건다
            if (bad && tgt.side !== u.side && u.adv?.sin_vuln && tgt.hp > 0 && !tgt.summon) advWin(tgt, `m4:sin@${u.key}`, 'dr_pct', -u.adv.sin_vuln, at + B.mastery_t4_vuln_sec, { by: u.key, foe: true });
            if (!bad) {
                const lk = stateOf(tgt, 'buff_lock')?.[1];
                if (lk) {
                    const p = unitByKey(lk.by), v = p ? tfOf(p).exc_lock_punish : 0;
                    if (v && p.hp > 0 && u.hp > 0) {
                        const dmg = F.indirect(matkMid(p) * v * advCoef(p, 'int'));
                        advLand(p, u, formationDamage(p, u, dmg), 'pri_excommunication', FIXED_DMG, false);
                    }
                    return 0;
                }
                const bc = sumOf(u, 'buff_cut');
                return bc ? dur * Math.max(0, 1 - bc) : dur;
            }
            if (tgt.hp <= 0) return dur;
            const im = stateOf(tgt, 'ail_immune')?.[1];
            if (im) {
                const v = tfOfKey(im.by).purify_immune_shield;
                if (v) timeline.push({ t: r1(at), e: 'bar', u: tgt.key, amt: barrierPut(tgt, 'pri_purify', Math.round(tgt.hpMax * v), at + B.advance_overheal_shield_sec, true) });
                return 0;
            }
            if (winOf(tgt, 'war_ragnarok')) {
                const tf = tfOf(tgt);
                if (tf.rag_immune) return 0;
                if (tf.rag_debuff_cut) dur *= Math.max(0, 1 - tf.rag_debuff_cut);
            }
            const cut = sumOf(tgt, 'ailment_cut');
            if (cut) dur *= Math.max(0, 1 - Math.min(0.9, cut));
            if (!ail) return dur;
            const cw = Object.values(tgt.buffs).find(b => b.stat === 'ailment_cut' && b.s === 'kni_cleansing');
            if (cw) {
                const tf = tfOfKey(cw.by);
                if (tf.cleanse_block && !tgt.advBlocked) { tgt.advBlocked = true; return 0; }
                if (tf.cleanse_chance && rng() < Math.min(1, tf.cleanse_chance)) {
                    cleanseHeal(tgt, cw.by);
                    if (tf.cleanse_chain) for (const y of alive(rt.alliesOf(tgt))) if (y !== tgt) for (const b of Object.values(y.buffs)) if (b.ail === x.ailment) b.until = at;
                    return 0;
                }
            }
            if (winOf(tgt, 'pri_diamondbody')) {
                const tf = tfOf(tgt);
                if (tf.diamond_shake && rng() < Math.min(1, tf.diamond_shake)) {
                    if (tf.diamond_shake_heal) advHeal(tgt, tgt, tgt.hpMax * tf.diamond_shake_heal, 'pri_diamondbody');
                    return 0;
                }
            }
            if (ail.hold && tgt.chan?.def.id === 'war_whirlwind') { const v = tgt.chan.def.tf?.ww_steady; if (v) dur *= Math.max(0, 1 - v); }
            return dur;
        }
        /** 지운 뒤(정화) — 덤 = 지운 수만큼 쿨 · 변형 2 = 잠깐 면역 · 변형 1 = 확률로(rng 1회 · 창마다) 건 적에게 되돌린다(덤 = 그 줄) */
        function advCleansed(u, tgt, gone, at) {
            const tf = tfOf(u);
            if (tf.purify_cool) for (const a of u.actives) if (a.def.id === 'pri_purify' && a.readyAt > at + EPS) { a.readyAt = Math.max(at, a.readyAt - tf.purify_cool * gone.length); cdEvent(u, a); }
            if (tf.purify_immune) advWin(tgt, 'adv:ail_immune', 'ail_immune', 1, at + tf.purify_immune, { by: u.key });
            if (tf.purify_return) for (const [key, b] of gone) {
                const src = unitByKey(b.by);
                if (!src || src.hp <= 0 || src.side === tgt.side || !(rng() < Math.min(1, tf.purify_return))) continue;
                for (const x of [src, ...(tf.purify_return_row ? alive(rt.alliesOf(src)).filter(y => y !== src && sameRank(y, src)) : [])]) copyWinTo(key, b, x, u);
            }
        }
        /** 닫힌 뒤 [`skill_runtime.expire` 끝] — 라그나로크 잔상 · 버서크 되돌려 받기 · 헌신 끝 회복 · 의지 하나씩 빠지기 · 심판 터짐 · 붕괴 끝 한 번 더 · 사자후 잔상 · 강신 보호막 · 퀵 드로우 마지막 한 발 · 클렌징 회복 */
        function advExpired(u, closed, hp0, at) {
            let tf0 = null;
            const TF = () => (tf0 ??= tfOf(u));
            for (const b of closed) {
                if (b.s === 'war_ragnarok' && b.stat === 'period_pct') { if (TF().rag_afterglow && u.hp > 0) advWin(u, 'adv:rag_glow', 'period_pct', b.v / 2, at + TF().rag_afterglow); }
                else if (b.stat === 'berserk') { if (TF().berserk_refund && u.advPaid > 0) advHeal(u, u, u.advPaid * TF().berserk_refund, 'war_berserk'); u.advPaid = 0; }
                else if (b.stat === 'devotion') { if (TF().devotion_end_heal && u.hp === 1) advHeal(u, u, u.hpMax * TF().devotion_end_heal, 'kni_lastbastion'); }
                else if (b.stat === 'will') { if (TF().will_decay && (b.n ?? 0) > 0) { const iv = TF().will_decay * (TF().will_decay_slow ?? 1); u.advWillFade = { n: b.n, v: b.v, iv, next: at + iv }; } }
                else if (b.stat === 'reflect_win') { if (TF().judg_burst && !u.advJudgBurst) judgBurst(u, TF()); }
                else if (b.stat === 'formation_break' && b.s === 'war_shockwave') {
                    const c = unitByKey(b.by), v = c ? tfOf(c).shock_end_hit : 0;
                    const h = v && c.hp > 0 && u.hp > 0 ? hitLineOf(c, 'war_shockwave') : null;
                    if (h) advHit(c, u, h.mult * v, null, 'war_shockwave', { statMult: h.statMult });
                }
                else if (b.s === 'war_intimidate' && b.stat === 'final_dmg_pct') { const v = tfOfKey(b.by).roar_linger; if (v && u.hp > 0) advWin(u, 'adv:roar_linger', 'final_dmg_pct', b.v / 2, at + v, { by: b.by }); }
                else if (b.s === 'war_divinedescent' && b.stat === 'hp_max_pct') { if (TF().descent_shield && hp0 > u.hp) timeline.push({ t: r1(at), e: 'bar', u: u.key, amt: barrierPut(u, 'war_divinedescent', hp0 - u.hp, at + B.advance_overheal_shield_sec, true) }); }
                else if (b.s === 'arc_quickdraw' && b.stat === 'period_fix') {
                    const foes = TF().qd_finale && u.hp > 0 ? foesAlive(u) : [];
                    if (foes.length) advHit(u, pickTarget(u, foes), TF().qd_finale, null, 'arc_quickdraw', { statMult: u.mainMult });
                }
                if (b.ail && u.hp > 0) { const cw = Object.values(u.buffs).find(x => x.stat === 'ailment_cut' && x.s === 'kni_cleansing'); if (cw) cleanseHeal(u, cw.by); }
            }
        }
        /** 평타 대상 — 퀵 드로우 변형 1(6자리 무작위 · rng 1회 — 평소 고르기와 같은 수) · 오버드로우 변형 1(HP 최다 · rng 0) · 창이 없으면 null(평소 규칙) */
        function advBasicPick(u, foes) {
            if (!stateOf(u, 'period_fix')) return null;
            const tf = tfOf(u);
            if (tf.qd_scatter && winOf(u, 'arc_quickdraw')) return pickRandom(foes);
            if (tf.od_hp_max && winOf(u, 'arc_overdraw')) { const x = frontOf(foes).reduce((a, b) => (b.hp > a.hp ? b : a)); u.advOdPick = x; return x; }
            return null;
        }
        /** 체인 드로우 변형 1 — 나머지 대상에 붙는 덤의 세기(덤 = 주 대상과 같다) · 없으면 0(안 붙는다) */
        function advChainOnhit(u) { const tf = tfOf(u); return tf.cd_onhit_all ? (tf.cd_onhit_full ? 1 : Math.min(1, tf.cd_onhit_all)) : 0; }
        /** 퀵 드로우 변형 2 — 창 동안 덤이 한 번 더(덤 = 두 번 더) · 세기 목록 · 없으면 null */
        function advOnhitAgain(u) {
            const tf = tfOf(u);
            if (!tf.qd_onhit_again || !winOf(u, 'arc_quickdraw')) return null;
            return Array(tf.qd_onhit_more ? 2 : 1).fill(Math.min(1, tf.qd_onhit_again));
        }
        /** 평타 뒤 — 라그나로크 튐 · 오버드로우 관통 · 셋째 평타 장부 · 지원 사격 · 체인 드로우 연쇄 평타 (반격의 평타는 안 한다) */
        function advAfterBasic(u, lead) {
            if (countering) return;
            if (u.buffs['adv:chain_full']) delete u.buffs['adv:chain_full'];
            // 직업 마스터리 T4 [2026-11-14 · R437] — 휩쓰는 일격(전사 ① · 평타가 같은 줄 옆 적에게 값 배율로 · 평타 광역 꼴) · 사냥꾼의 박자(궁수 ② · 평타마다 제 스킬 쿨이 값 초 돈다 · `cdPush` 음수)
            const A = u.adv ?? NO_ADV;
            if (A.basic_cleave && lead) for (const x of foesAlive(u)) { if (x !== lead && sameRank(x, lead) && u.hp > 0) strikeOnce(u, x, A.basic_cleave, null, undefined, null, true); }
            if (A.basic_cd_tick && u.hp > 0) {
                let moved = false;
                for (const a of u.actives) if (!a.off && Number.isFinite(a.readyAt) && a.readyAt > t + EPS) { a.readyAt = Math.max(t, a.readyAt - A.basic_cd_tick); moved = true; }
                if (moved) timeline.push({ t: r1(t), e: 'cdPush', u: u.key, cd: -A.basic_cd_tick, s: 'arc_t4_rhythm' });
            }
            const tf = tfOf(u);
            if (tf.rag_cleave && lead && winOf(u, 'war_ragnarok')) for (const x of foesAlive(u)) {
                if (x === lead || !(tf.rag_cleave_all || sameRank(x, lead))) continue;
                advHit(u, x, tf.rag_cleave, null, 'war_ragnarok', { statMult: u.mainMult });
            }
            if (winOf(u, 'arc_overdraw')) {
                if (tf.od_pierce && lead && (lead.rank ?? 0) === 0) {
                    const back = foesAlive(u).find(x => (x.rank ?? 0) !== 0);
                    if (back) { const r = advHit(u, back, tf.od_pierce, null, 'arc_overdraw', { statMult: u.mainMult }); if (r.hit && tf.od_pierce_stagger && back.hp > 0) stagger(back, u, 0, tf.od_pierce_stagger); }
                }
                if (tf.od_third) { u.advOdN = (u.advOdN ?? 0) + 1; u.advOdBoost = (u.advOdN + 1) % 3 === 0; }
            }
            if (lead) for (const r of alive(rt.alliesOf(u))) {
                const w = stateOf(r, 'support_fire')?.[1];
                if (!w) continue;
                for (let k = 0; k < (tfOf(r).sf_two ?? 1) && lead.hp > 0 && r.hp > 0; k++) advHit(r, lead, w.v, null, 'arc_supportingfire', { statMult: advCoef(r, EFFECTS.support_fire.attr) });
            }
            if (u.advKillBasic) {
                u.advKillBasic = false;
                const cw = stateOf(u, 'chain_splash')?.[1];
                if (cw && (u.advChainN ?? 0) < (tf.cd_kill_chain ?? 0) && u.hp > 0) {
                    u.advChainN = (u.advChainN ?? 0) + 1;
                    u.next = Math.min(u.next, TICK);
                    if (tf.cd_chain_full) u.buffs['adv:chain_full'] = { stat: 'chain_splash', v: Math.max(0, 1 - cw.v), until: t + 1, element: null, by: u.key, quiet: true };
                }
            } else u.advChainN = 0;
        }
        /** 스나이프 후열 우선 — 정조준 창 · 변형 2 */
        const aimBack = (u, def) => def.id === 'arc_snipe' && !!winOf(u, 'arc_trueaim') && !!tfOf(u).aim_back;

        /* 덫 [advance_tree_draft §6] — 적 배열의 칸(자리)에 붙는다 · 라운드를 넘긴다(새 라운드의 그 칸 적도 밟는다) · 그 자리 적이 행동하려 하면 터진다(`act` 앞 · `advBeforeAct`) */
        const traps = [];
        function advAttack(kind, u, def, foes) {
            if (kind === 'trap') {
                const tf = tfOf(u);
                const live = foes.filter(f => f.hp > 0);
                const front = live.filter(f => (f.rank ?? 0) === 0);
                const pool = front.length ? front : live;
                let list;
                if (tf.trap_back) list = live;
                else if (tf.trap_all_front) list = pool;
                else { const r = rng(); list = pool.length ? [pool[Math.floor(r * pool.length)]] : []; }
                const arr = rt.foesOf(u);
                for (const x of list) {
                    traps.push({ owner: u, side: x.side, idx: arr.indexOf(x), mult: def.mult * (1 + (tf.trap_all_front ?? 0)), statMult: def.statMult ?? 1, left: 1 + (tf.trap_rearm ?? 0) });
                    timeline.push({ t: r1(t), e: 'buff', u: x.key, s: 'arc_trap', stat: 'trap', v: 0, until: null });
                }
                return list[0] ?? null;
            }
            // 파문 — 버프가 가장 많은 적(전열 먼저 · 같으면 배열 앞 · rng 0)의 버프(끝없는 창 · 상태이상 · 상대 편 창 · 조용한 창 제외)를 벗기고 벗긴 수만큼 더 친다
            const tf = tfOf(u);
            const buffsOf = d => Object.entries(d.buffs).filter(([, b]) => !b.ail && !b.foe && !b.quiet && b.until !== Infinity);
            const pool = frontOf(foes.filter(f => f.hp > 0));
            if (!pool.length) return null;
            const tgt = pool.reduce((a, b) => (buffsOf(b).length > buffsOf(a).length ? b : a));
            const list = tf.exc_all ? foes.filter(f => f.hp > 0) : [tgt];
            const ratio = list.length > 1 && !tf.exc_all_full ? Math.min(1, tf.exc_all) : 1;
            for (const d of list) {
                const strip = buffsOf(d);
                for (const [k, b] of strip) {
                    delete d.buffs[k];
                    timeline.push({ t: r1(t), e: 'buffEnd', u: d.key, s: b.s ?? k });
                    if (tf.exc_steal && u.hp > 0) { u.buffs[k] = { ...b, by: u.key }; timeline.push({ t: r1(t), e: 'buff', u: u.key, s: b.s ?? k, stat: b.stat, v: b.v, until: r1(b.until) }); }
                }
                if (strip.length) { refreshDerived(d); if (tf.exc_steal) refreshDerived(u); }
                if (tf.exc_lock) advWin(d, 'adv:buff_lock', 'buff_lock', 1, t + tf.exc_lock, { by: u.key, foe: true });
                if (u.hp > 0 && d.hp > 0) rt.strikeOnce(u, d, def.mult * ratio, def.element, def.id,
                    { statMult: def.statMult ?? 1, procChance: def.procChance ?? 0, procMult: def.procMult ?? 0, onHit: def.onHit ?? null, spread: false, stripN: strip.length });
            }
            return tgt;
        }
        function advBeforeAct(u) {
            if (!traps.length) return;
            const arr = u.side === 'party' ? party : units.enemies;
            const idx = arr.indexOf(u);
            for (let i = 0; i < traps.length && u.hp > 0; i++) {
                const tp = traps[i];
                if (tp.side !== u.side || tp.idx !== idx || tp.owner.hp <= 0) continue;
                const tf = tfOf(tp.owner);
                const r = advHit(tp.owner, u, tp.mult, null, 'arc_trap', { statMult: tp.statMult });
                if (r.hit && u.hp > 0) {
                    if (tf.trap_stun) {
                        stunX(tp.owner, u, tf.trap_stun, 'arc_trap');
                        const nb = tf.trap_extra ? [arr[idx + 1], arr[idx - 1]].find(x => x && x.hp > 0) : null;
                        if (nb) traps.push({ ...tp, idx: arr.indexOf(nb), left: 1 });
                    } else stagger(u, tp.owner);
                }
                tp.left -= 1;
                if (tp.left <= 0) { traps.splice(i, 1); i--; timeline.push({ t: r1(t), e: 'buffEnd', u: u.key, s: 'arc_trap' }); }
            }
        }

        /** 일으키기(리저렉션) — 런당 횟수(`reviveLeft`) · 첫 쓰러진 아군(변형 2 = 전원 · HP 는 낮다 · 덤 = 줄지 않는다) · 최대 HP × 배율 */
        function castRevive(u, x) {
            if (!(u.reviveLeft > 0)) return;
            const down = rt.alliesOf(u).filter(a => a.hp <= 0 && !a.summon);
            if (!down.length) return;
            const tf = tfOf(u);
            u.reviveLeft -= 1;
            const ratio = Math.min(1, x.mult) * (tf.res_all && !tf.res_all_full ? Math.min(1, tf.res_all) : 1);
            for (const d of tf.res_all ? down : [down[0]]) rise(d, u, ratio, tf);
        }
        /** 쓰러진 유닛을 세운다 — 창(끝없는 것 빼고) · 경직 · 스턴 · 집중 · 배리어를 걷고 오오라 · 늘 켜짐을 다시 · 쿨은 지금부터(변형 1 = 전부 준비) · 덤 보호막 · 덤 데미지 · `rise` 이벤트 */
        function rise(d, by, ratio, tf) {
            for (const [id, b] of Object.entries(d.buffs)) if (b.until !== Infinity) delete d.buffs[id];
            d.barrier = null; d.eshield = null; d.advDots = null; d.stagUntil = 0; d.stunUntil = 0; d.chan = null;
            d.dotAcc = 0; d.ailShown = null; d.regenAcc = 0;
            d.next = d.period; d.fillAt = t; d.charges = 0;
            if (tf.res_fresh) { for (const a of d.actives) if (!a.off) a.readyAt = t; }
            else lapCools(d, t);   // 일으키기는 지금부터 한 바퀴 그대로(R515 는 전투 시작 · 등장 · 불러내기만 준비로 바꿨다)
            const i = out.downed.indexOf(d.uid);
            if (i >= 0) out.downed.splice(i, 1);
            const side = d.side === 'party' ? party : units.enemies;
            const then = [];
            if (d.aura) castAura(d, side, then);
            for (const a of d.passives ?? []) castStanding(d, a.def, then);
            for (const x of side) refreshDerived(x);
            d.hp = Math.max(1, Math.min(d.hpMax, Math.round(d.hpMax * ratio)));
            if (tf.res_shield) barrierPut(d, 'pri_resurrection', Math.round(d.hpMax * tf.res_shield), t + B.advance_overheal_shield_sec);
            if (tf.res_power) advWin(d, 'adv:res_power', 'atk_pct', tf.res_power, t + B.advance_after_sec, { by: by.key });
            timeline.push({ t: r1(t), e: 'rise', u: d.key, a: by.key, s: 'pri_resurrection', dhp: d.hp, hpMax: d.hpMax });
            if (tacOn) { curseDeaths.delete(d); updateGiant(d.side); }
            if (d.barrier) timeline.push({ t: r1(t), e: 'bar', u: d.key, amt: barrierSum(d) });   // 덤 보호막 — 일어선 카드에 막대가 선다(R517)
            for (const ev of then) timeline.push({ t: r1(t), ...ev });
        }

        /** 틱마다 3b ~ 3e — 버서크 덤(문턱 아래 첫 쿨 초기화) · 의지 잔겹 빠지기 · 헌신 변형 1(아군 HP 가 낮으면 저절로) · 강신 변형 1 · 덤(재생) */
        function advTickMore(u) {
            // 마지막 기도(사제 마스터리 T4 ③ · `adv.last_prayer` · 2026-11-14 R437) — HP 비율이 [balance.csv:mastery_t4_prayer_hp] 아래면 라운드에 한 번 최대 HP × 값 회복
            const lp = u.adv?.last_prayer ?? 0;
            if (lp > 0 && !u.t4Prayed && hpRatio(u) < B.mastery_t4_prayer_hp) { u.t4Prayed = true; advHeal(u, u, u.hpMax * lp, 'pri_t4_prayer'); }
            const tf = tfOf(u);
            if (tf === NO_ADV && !u.advWillFade) return;
            if (tf.berserk_reset && !u.advResetDone && hpRatio(u) < tf.berserk_reset) {
                u.advResetDone = true;
                for (const a of u.actives) if (a.def.id !== 'war_berserk' && !a.off && Number.isFinite(a.readyAt) && a.readyAt > t + EPS) { a.readyAt = t; cdEvent(u, a); }
            }
            const f = u.advWillFade;
            if (f && t + EPS >= f.next) { f.n -= 1; f.next += f.iv; if (f.n <= 0) u.advWillFade = null; }
            if (tf.devotion_auto && !u.advDevAuto && !stateOf(u, 'devotion') && u.stagUntil <= t + STEP_EPS && (u.stunUntil ?? 0) <= t + STEP_EPS) {
                const a = u.actives.find(x => x.def.id === 'kni_lastbastion' && !x.off);
                if (a && alive(rt.alliesOf(u)).some(x => x !== u && !x.summon && hpRatio(x) < tf.devotion_auto)) {
                    u.advDevAuto = true;
                    a.readyAt = t + cooldownSec(B, u, a.def);
                    out.casts[a.def.id] = (out.casts[a.def.id] ?? 0) + 1;
                    timeline.push({ t: r1(t), e: 'skill', u: u.key, s: a.def.id, ready: r1(a.readyAt), auto: true });
                    rt.cast(u, a.def, t);
                }
            }
            if (tf.descent_regen_low || tf.descent_regen_front) {
                const dw = Object.values(u.buffs).find(b => b.s === 'war_divinedescent' && b.stat === 'regen_hp_pct');
                if (dw) {
                    if (tf.descent_regen_low) regenAdd(u, u.hpMax * dw.v * tf.descent_regen_low * (1 - hpRatio(u)));
                    if (tf.descent_regen_front) for (const x of alive(rt.alliesOf(u))) if (x !== u && !x.summon && (x.rank ?? 0) === 0) regenAdd(x, x.hpMax * dw.v * tf.descent_regen_front);
                }
            }
        }
        /** 초당 재생 몫 하나를 누산해 1 이상이면 회복(`regen` 이벤트) — HP 재생과 같은 규칙 */
        function regenAdd(x, perSec) {
            if (!(perSec > 0) || x.hp <= 0 || (x.hp >= x.hpMax && !regenAtFull(x))) return;
            x.advRegAcc = (x.advRegAcc ?? 0) + perSec * (1 + (x.recv ?? 0)) * TICK;
            const whole = Math.floor(x.advRegAcc);
            if (whole < 1) return;
            x.advRegAcc -= whole;
            healOver(x, whole);   // 색욕 T3 ③ — 재생의 넘친 몫 (R627)
            const amt = Math.min(whole, x.hpMax - x.hp);
            if (!(amt > 0)) return;
            x.hp += amt;
            timeline.push({ t: r1(t), e: 'regen', u: x.key, amt, dhp: x.hp });
        }

        /** 마지막 직격의 결과 — 전직 장치가 읽는다(`advHit`) · 빗나감 · 피함은 `{hit: false}` */
        let lastStrike = null;
        function strikeOnce(u, target, mult, element, s, sk = null, spread = sk?.spread ?? false, afterStrike = null) {
            // 마지막으로 친 적 — 틱 조건부 줄(쿨감 · HP 재생)의 HP 비교 상대 (R468 · `timeSum`). 틱 줄이 없는 유닛은 안 적는다 · rng 0
            if (u.mtime) u.lastFoe = target;
            // 첫 피(분노 T4 ③ · R634) — 이 라운드에 이 적을 처음 공격하나(시도가 센다 — 피함 · 빗나감도 첫 공격이다) · 상대 편만 · 칸이 없으면 안 센다 · rng 0
            const fb = u.side !== target.side && (u.adv?.wrath_firstblood ?? 0) > 0 ? t4First(u, target) : false;
            // 이베이드 [2026-10-16 · R247 · INTERFACE §2-6 「기본 스킬 50 의 장치」] — 횟수가 남은 창이 있으면 **굴리지 않고** 통째로 피한다.
            //   피해 · 경직 · 창 · 훅 · 반사 · 반격 · 집계 없음. 다 쓰면 그 창을 닫는다. 창이 없으면 아무 일도 없다(rng 불변)
            const ev0 = stateOf(target, 'evade');
            if (ev0 && ev0[1].n > 0) {
                const [key, w] = ev0;
                w.n -= 1;
                const dodge = { t: r1(t), e: 'evade', a: u.key, d: target.key, n: w.n };
                if (s) dodge.s = s;
                if (sk?.hitIndex != null) dodge.i = sk.hitIndex;
                timeline.push(dodge);
                lastStrike = { hit: false };
                if (w.n <= 0) {
                    delete target.buffs[key];
                    timeline.push({ t: r1(t), e: 'buffEnd', u: target.key, s: w.s ?? key });
                    refreshDerived(target);
                }
                afterStrike?.(false);
                return;
            }
            // 날랜 발(궁수 마스터리 T4 ③ · `adv.dodge_chance` · 2026-11-14 R437 · skill_design §3-5 「새 T4」) — 상대 편 직격을 확률로(**rng 1회** — 값이 있을 때만) 피한다 ·
            //   이베이드와 같은 모양(`evade` 이벤트 · 피해 · 경직 · 창 · 훅 · 반사 · 반격 · 집계 없음)
            const dodge = target.adv?.dodge_chance ?? 0;
            if (dodge > 0 && u.side !== target.side && rng() < Math.min(1, dodge)) {
                const ev = { t: r1(t), e: 'evade', a: u.key, d: target.key, n: 0 };
                if (s) ev.s = s;
                if (sk?.hitIndex != null) ev.i = sk.hitIndex;
                timeline.push(ev);
                lastStrike = { hit: false };
                afterStrike?.(false);
                return;
            }
            const mult0 = u.skillMult, type0 = u.atkType, stat0 = u.statMult, chance0 = u.procChance, pmult0 = u.procMult, cond0 = u.condPct;
            // 이 타격 **전에** 결빙돼 있었나 — 딥 프리즈 `shatter` 창이 읽는다(이 타격이 건 결빙은 안 친다 · 2026-10-29 · R385) · rng 0
            //   결빙은 거는 것마다 창이라(2026-11-13 R471) 결빙 창 하나라도 살아 있으면 얼어 있다
            const frozen0 = Object.values(target.buffs ?? {}).some(b => b.ail === 'freeze' && b.until > t);
            const fx = u.fx;                                 // 무기 옵션 묶음 — 없으면 null (R78)
            const hitType = element || u.atkType;            // 그 타격의 공격 타입 — 원소 조건 · 저항 감소 창이 읽는다
            u.skillMult = mult;
            if (element) u.atkType = element;               // 원소 태그가 있는 스킬은 무기 원소를 무시한다 (§9-5)
            // 능력치 계수 [2026-09-18 · battle_design §9-2] — 스킬 타격 = 그 스킬의 데미지 슬롯 능력치(`scaleDef` · 몬스터는 거기서 1) ·
            //   기본 공격(부여 원소 추가타 · 반격 포함) = 직업 메인 스탯. ~~능력치 항을 더한다(09-10)~~ 폐기
            u.statMult = sk ? (sk.statMult ?? 1) : u.mainMult;
            u.procChance = sk?.procChance ?? 0;              // 확률로 터지는 추가 피해 — 확률이 0 이면 strike 가 굴리지 않는다
            u.procMult = sk?.procMult ?? 0;
            // 조건부 추가 피해 — vs 종족 · 등급 · 열 · 원소를 그 타격 동안만 얹는다. strike 가 **데미지 % 괄호 안에** 더한다 (battle_design §9-1 · R78 · 2026-09-18). rng 0
            u.condPct = fx ? condPct(fx, target, hitType) : 0;
            if (sk?.tagDamage) u.condPct += sk.tagDamage;
            // 물리 데미지 % [2026-10-16 · R246 · 워 크라이 — 적에게 음수] — 물리 타격만 같은 괄호에 더한다. 창이 없으면 안 더한다(부동소수 그대로)
            if (hitType === 'physical') {
                const phys = sumOf(u, 'phys_pct');
                if (phys) u.condPct += phys;
            }
            // 도감 Lv2 「그 종족 상대」 [2026-10-18 · R286 · 2026-10-22 · R314 그 종족 전체 · 줄 열다섯 · monster_design §8 · INTERFACE §2-6 「도감 사다리」] —
            //   몬스터만 `codex` 를 든다(스폰 때 · 결투장 · 소환은 없다). `cxA` = 파티가 그 종족을 때릴 때 · `cxD` = 그 종족이 파티를 때릴 때의 줄 —
            //   **그 타격 동안만** 얹고 아래에서 되돌린다 · 줄이 없으면 안 건드린다(부동소수 그대로) · rng 0
            const cxA = u.side === 'party' ? target.codex?.fight ?? null : null;
            const cxD = target.side === 'party' ? u.codex?.fight ?? null : null;
            if (cxA?.vs_dmg) u.condPct += cxA.vs_dmg;   // 상대 데미지 — 무기 조건부 % 와 같은 괄호 · 무기 옵션 묶음이 없어도 붙는다
            // 전직 트리의 타격마다 데미지 % [2026-11-13 · R471 · INTERFACE §2-6 「전직 트리 장치」] — 같은 괄호 · 값이 없으면 안 더한다(부동소수 그대로) · rng 0
            const A = u.adv ?? NO_ADV;
            const burned = Object.values(target.buffs ?? {}).some(b => b.ail === 'burn' && b.until > t);
            if (burned) { const vb = sumOf(u, 'vs_burn_pct') + (A.vs_burn_dmg ?? 0); if (vb) u.condPct += vb; }   // 이그나이트 · 파이어 공통 3
            if (sk && A.skill_dmg_pct) u.condPct += A.skill_dmg_pct;                                          // 바바리안 · 스나이퍼 공통
            if (sk?.nT > 1 && A.skill_dmg_per_target) u.condPct += A.skill_dmg_per_target * sk.nT;           // 바바리안 공통 3 — 맞힌 적 하나마다
            if (A.phys_dmg_pct && hitType === 'physical') u.condPct += A.phys_dmg_pct;                         // 몽크 공통 2
            if (A.vs_full_hp_dmg && target.hp >= target.hpMax) u.condPct += A.vs_full_hp_dmg;                 // 스나이퍼 공통 3 — 체력이 가득 찬 적
            if (A.vs_buff_count_dmg) {                                                                        // 검은사제 공통 3 — 적에게 걸린 버프 하나마다
                const nb = Object.values(target.buffs ?? {}).filter(b => !b.ail && !b.foe && !b.quiet && b.by !== u.key).length;
                if (nb) u.condPct += A.vs_buff_count_dmg * nb;
            }
            if (sk && hitType === 'lightning' && A.lightning_proc_chance && (sk.procChance ?? 0) > 0) u.procChance = Math.min(1, u.procChance + A.lightning_proc_chance);   // 썬더 공통 3
            // 죄종 T4 때리는 쪽 데미지 % (R634 · 위 `t4Cond`) — 같은 괄호 · 상대 편 직격만 · 값이 없으면 안 더한다(부동소수 그대로) · rng 0
            if (u.side !== target.side) { const c4 = t4Cond(u, target, fb); if (c4) u.condPct += c4; }
            // 죄종 마스터리 조건부 [2026-10-05 · 2026-11-13 R468 죄종 T3] — 둘 다 **때리기 전 HP** 로 판정한다. 때리는 쪽 몫은 치명 · 치명 피해 · 방어 무시 · 데미지 %(같은 괄호) ·
            //   최대 데미지(범위 위끝 — 괄호 앞 고정 수치라 지금 괄호를 곱해 더한다 · 무기 % 는 hero.computeCombat 이 먹여 넘긴다 R556) · 강타 · 흡혈 · 맞는 쪽 몫은 피해 감소(노드마다 원천 하나) · 모든 저항 · 고정 피해 감소 ·
            //   타격 회복(아래 경직) · 반사. 없으면 null 이라 종전과 같다 · rng 0
            const ma = u.mcond ? condSum(u, target, true) : null;
            const md = target.mcond ? condSum(target, u, false) : null;
            const crit0 = u.crit, critDmg0 = u.critDmg, defIgnore0 = u.defIgnore, res0 = target.res, atkMax0 = u.atkMax;
            const attackFormation = u.side !== target.side ? deployed[u.side] : null;
            if (attackFormation?.rule === 'aimed_fire' && !spread && attackFormation.back.includes(u)) {
                u.crit = (u.crit ?? 0) + attackFormation.p1;
            }
            if (ma) {
                const s = ma.sum;
                if (s.crit_rate) u.crit = (u.crit ?? 0) + s.crit_rate;
                if (s.crit_damage) u.critDmg = (u.critDmg ?? 1) + s.crit_damage;
                if (s.def_ignore) u.defIgnore = (u.defIgnore ?? 0) + s.def_ignore;
                if (s.atk_pct) u.condPct += s.atk_pct;
                if (s.dmg_max_flat) u.atkMax += Math.round(s.dmg_max_flat * Math.max(0, 1 + (u.dmgPct ?? 0)));
            }
            // 방어 무시 창 [2026-10-29 · R383 · skill_design §12-5 피어싱 샷] — **물리 타격만** 그 타격 동안 창 합을 더한다(아래 `defIgnore0` 로 되돌린다) · 창이 없으면 안 건드린다 · rng 0
            if (hitType === 'physical') {
                const di = sumOf(u, 'def_ignore');
                if (di) u.defIgnore = (u.defIgnore ?? 0) + di;
            }

            // 도감 Lv2 — 때리는 쪽(치명 · 명중 · 저항 감소) · 맞는 쪽(모든 원소 저항 · 절대값 피해 감소) (R314)
            const hitBonus0 = u.hitBonus, resRed0 = u.resReduction, drFlat0 = target.drFlat;
            if (cxA?.crit_rate) u.crit = (u.crit ?? 0) + cxA.crit_rate;
            if (cxA?.hit_bonus) u.hitBonus = (u.hitBonus ?? 0) + cxA.hit_bonus;
            if (cxA?.res_reduction) u.resReduction = (u.resReduction ?? 0) + cxA.res_reduction;
            if (md?.sum.res_all || cxD?.res_all) {
                target.res = Object.fromEntries(Object.entries(target.tacResBeforeCurse ?? res0 ?? {}).map(([el, base]) => {
                    const value = base + (md?.sum.res_all ?? 0) + (cxD?.res_all ?? 0);
                    return [el, value > 0 ? value * (target.tacCurseKeep ?? 1) : value];
                }));
            }
            if (cxD?.dr_flat) target.drFlat = (target.drFlat ?? 0) + cxD.dr_flat;
            if (md?.sum.dr_flat) target.drFlat = (target.drFlat ?? 0) + md.sum.dr_flat;   // 마스터리 조건부 고정 피해 감소(폭식 T3 · R468) — 같은 자리 · 아래에서 되돌린다
            // 조건부 받는 피해 감소 — 맞는 쪽의 방어구 옵션. 셋을 더한 합이 **원천 하나**로 그 타격 동안만 `dr` 에 곱해진다 (2026-09-18). 합이 0 이면 안 건드린다
            const dr0 = target.dr;
            const guard = target.fx ? condDr(target.fx, u) : 0;
            if (guard) target.dr = 1 - (1 - dr0) * (1 - guard);
            for (const v of md?.dr ?? []) target.dr = 1 - (1 - target.dr) * (1 - v);
            // 혼자 앞에 서면(공통 줄 가디언 3 · `adv.alone_front_dr` · R471) — 전열에 다른 산 아군(소환 제외)이 없으면 받는 피해 감소 원천 하나 · 아래에서 되돌린다
            const alone = target.adv?.alone_front_dr && aloneInFront(target, rt.alliesOf(target)) ? target.adv.alone_front_dr : 0;
            if (alone) target.dr = 1 - (1 - target.dr) * (1 - alone);
            // 소화(폭식 T4 ③ · R634) — 이 공격자에게 맞아 쌓인 겹 × 값(최대 0.9) = 받는 피해 감소 원천 하나 · 아래에서 되돌린다 · 겹이 없으면 안 건드린다
            const dg = u.side !== target.side && (target.adv?.glut_digest ?? 0) > 0 ? Math.min(0.9, target.adv.glut_digest * (target.t4Digest?.get(u) ?? 0)) : 0;
            if (dg) target.dr = 1 - (1 - target.dr) * (1 - dg);
            // 도감 Lv2 받는 피해 감소 — 도감 전체가 **원천 하나**(장비 Lv4 의 피해 감소와 같은 규칙 · R314)
            if (cxD?.damage_reduction) target.dr = 1 - (1 - target.dr) * (1 - cxD.damage_reduction);
            // 장 디버프 — 분노(받는 피해 증가) · 폭식(라운드 안에서 오르는 몬스터 데미지)은 **몬스터가 때린 직격**에서 맞는 영웅의 `dr` 에
            //   받는 피해 증가 원천 하나로 곱한다 · 아래에서 되돌린다 · 없으면 안 건드린다 (2026-10-28 · R366) · rng 0
            const taken = target.side === 'party' && u.side === 'enemy' ? curseTaken() : 0;
            if (taken) target.dr = 1 - (1 - target.dr) * (1 + taken);
            // 적 데미지 감소 디버프 [2026-10-28 · R368 · battle_design §9-3] — 때리는 쪽 창마다 `1 + v` 를 **최종 피해**에 곱한다(데미지 % 괄호 밖).
            //   `dr` 에 원천으로 얹어 위 둘과 같은 자리에서 되돌린다 · 물리 몫은 물리 직격만 · 0 밑으로 안 간다 · 창이 없으면 안 건드린다 · rng 0
            let dealt = 1;
            for (const b of Object.values(u.buffs ?? {})) {
                if (b.stat === 'final_dmg_pct' || (b.stat === 'final_phys_pct' && hitType === 'physical')) dealt *= Math.max(0, 1 + b.v);
            }
            // 최종 데미지는 출처마다 따로 곱한다 [2026-12-04 · R641 · 사용자 「최종데미지라고 언급되있는건 모두 개별적인 곱연산으로」 — 옛 R634 = 한 괄호 합] —
            //   공통 줄 크루세이더 1(R471) · 깊은 잠이 쌓은 몫(나태 T4 ②) · 호령(오만 T4 ② · 상대 편 직격만) · 0 인 출처는 안 곱한다
            const finCrusader = u.adv?.final_dmg_bonus ?? 0, finSlumber = u.t4SlumberBonus ?? 0, finCommand = u.side !== target.side ? t4Command(u) : 0;
            if (finCrusader) dealt *= 1 + finCrusader;
            if (finSlumber) dealt *= 1 + finSlumber;
            if (finCommand) dealt *= Math.max(0, 1 + finCommand);
            if (dealt !== 1) target.dr = 1 - (1 - target.dr) * dealt;
            // 고정 피해 몫(공통 줄 크루세이더 3 · `adv.fixed_dmg_share` · R471) — 그 몫은 방어 · 저항 · 피해 감소를 안 받는다(`formula.strike` 의 `fixedShare`)
            // 전직 장치의 타격 직전 몫 — 노바 · 천둥신의 분노 세지기 · 반드시 터짐 (R471) · 없으면 null
            //   (2026-11-14 — 평타 · 맞는 쪽 몫도 같은 자리: 퀵 드로우 · 오버드로우 · 호령 창 · 의지 겹 · 끌려나온 후열 — 값이 없으면 null 이라 종전 그대로)
            const am = advBefore(u, target, s, sk, hitType);
            if (am?.cond) u.condPct += am.cond;
            if (am?.proc) { u.procChance = 1; if (!(u.procMult > 0)) u.procMult = B.thunderstrike_proc_mult; }
            if (am && am.mul !== 1) target.dr = 1 - (1 - target.dr) * am.mul;   // 최종 배수(혼자 남은 적 · 셋째 평타) · 맞는 쪽 배수 — 위 `dealt` 와 같은 자리 · 아래에서 되돌린다
            if (am?.crit) u.crit = (u.crit ?? 0) + am.crit;
            if (am?.critDmg) u.critDmg = (u.critDmg ?? 1) + am.critDmg;
            if (am?.pen) u.resReduction = (u.resReduction ?? 0) + am.pen;   // 위 `resRed0` 로 되돌린다
            const fs0 = u.fixedShare, conv0 = u.conv;
            if (u.adv?.fixed_dmg_share) u.fixedShare = u.adv.fixed_dmg_share;
            if (sk && u.adv?.skill_fixed_share) u.fixedShare = Math.min(1, (u.fixedShare ?? 0) + u.adv.skill_fixed_share);   // 꿰뚫는 비전(마법사 T4 ① · 스킬 타격만 · R437)
            // 물리 → 원소 전환(원소 전환 오오라 · 크루세이더 (1) · `phys_conv` 창 · 2026-11-14 R471) — 물리 타격만 · 없으면 null 이라 종전 그대로(formula.strike `conv`)
            const cv = hitType === 'physical' ? convOf(u, target) : null;
            // 정예 강화(물리 갈래 · 화염 · 독 — 2026-11-17 R528 · monster_design §6-1) — 상대 편을 친 **물리 직격마다** 그 원소 몫을 **더한다**(`add` — 물리 몫은 그대로 ·
            //   그 원소 저항이 깎는다 · formula.strike `conv`) · 전환 몫(`cv`)과 함께 실린다 · `advAfterHit` 에는 전환 몫만 넘긴다 · rng 0
            const ea = /* @include enchant */ hitType === 'physical' && u.side !== target.side && u.enchant?.kind === 'phys' && (u.enchant.el === 'fire' || u.enchant.el === 'poison')
                ? { el: u.enchant.el, share: B.elite_enchant_add_pct, add: true } : /* @end */ null;
            // 독화살 · 불화살(작전 카드 · R586) — 상대 편을 친 물리 직격마다 그 원소 몫(스킬 창의 전환 뒤 · 정예 강화의 더하는 몫 앞) · `advAfterHit` 에는 안 넘긴다 · 카드가 없으면 null
            const tcv = tacOn && hitType === 'physical' && u.side !== target.side ? tacConv(u) : null;
            if (cv || ea || tcv) u.conv = tcv ? [...(cv ?? []), ...tcv, ...(ea ? [ea] : [])] : ea ? [...(cv ?? []), ea] : cv;
            const attackMulBeforeMitigation = sumOf(u, 'maiden') > 0 ? dealt * (am?.attackMul ?? 1) : undefined;
            // 강타 — **맞기 직전 대상의 현재 체력** × % 를 그 타격의 **물리 피해**로 싣는다 [2026-11-24 사용자 「강타는 물리피해고 물리방어력에 의해 줄어들어야해」 · R570 · battle_design §9-6 —
            //   ~~치명 · 방어 · 저항을 받지 않는 고정 피해 · `strike` 뒤에 더한다~~(R78)] — 소재값(`crushBase`)을 그 타격 동안만 얹고 `formula.strike` 가 물리 방어(관통 포함) ·
            //   받는 피해 감소 · 절대값 감소로 깎아 `cb` 로 돌려준다(치명은 안 받는다) · rng 0
            //   마스터리 조건부 강타(폭식 T2-2 · 2026-10-05)는 같은 비율에 더한다
            //   **마법 무기를 든 유닛의 직격은 강타를 안 받는다** [2026-10-04 사용자 · battle_design §9-6 · R207] — 출처 무관 · 영웅 · 몬스터 같다 · 치명은 받는다.
            //   마법 무기의 표지는 `noBasic`(평타가 없다 — R198)이다 · 흡혈은 무기가 아니라 피해 종류가 가른다(아래 · 2026-11-16 R517)
            //   **강타가 안 통하는 종족**(`target.noCrush` — 언데드 · R522)을 맞힐 때도 0 이다
            //   파리 떼(스웜 · 2026-10-29 R380)는 강타가 **첫 산 파리의 HP** 를 본다 — 본체 HP 는 창 동안 몸이 아니다
            const crush = u.noBasic || target.noCrush ? 0 : (fx?.crush ?? 0) + (ma?.sum.crushing_blow_pct ?? 0);
            const sw = target.swarm;
            const crushBase0 = u.crushBase;
            u.crushBase = crush > 0 ? (sw ? sw.hp.find(h => h > 0) ?? 0 : target.hp) * crush : 0;
            const { hit, dmg: dmgAll, crit, proc, convProc, damageBeforeMitigation, cb: cbHit } = F.strike(rng, u, target, attackMulBeforeMitigation);
            u.crushBase = crushBase0;
            // 강타 몫(`cb`)과 나머지(`dmg0`) — 흡혈 · 반사는 나머지만 본다(종전 그대로) · 둘의 합이 그 타격의 피해(`total`)
            const cb0 = hit ? cbHit ?? 0 : 0;
            const dmg0 = dmgAll - cb0;
            u.fixedShare = fs0;
            u.conv = conv0;
            // 받은 피해를 쌓아 다음 공격에(공통 줄 몽크 3 · `adv.struck_dmg_store` · R471) — 맞힌 직격에 쌓인 양을 더하고 비운다
            const raw = hit && u.advStore > 0 ? dmg0 + Math.round(u.advStore) : dmg0;
            const unity = hit && tacOn && !u.summon && u.side !== target.side && tacOf(u.side, 'unity');
            const united = unity && sideList(u.side).filter(x => x.hp > 0 && !x.summon).length >= unity.p2;
            let outgoing = (united ? 1 + unity.p1 : 1) * formationDamageMultiplier(u, target);
            if (hit && attackFormation?.rule === 'hammer_anvil') {
                if (attackFormation.front.includes(u)) attackFormation.lastHit = target;
                else if (attackFormation.back.includes(u) && attackFormation.lastHit === target) outgoing *= 1 + attackFormation.p1;
            }
            if (attackFormation?.rule === 'volley' && spread) outgoing *= 1 + attackFormation.p1;
            const defense = hit && u.side !== target.side && deployed[target.side];
            const protectedHit = spread ? defense?.rule === 'open_order' : defense?.rule === 'iron_line';
            const formationKeep = protectedHit ? 1 - defense.p1 : 1;
            const multiplier = outgoing * formationKeep * (hit && tacOn ? guardianKeep(target) : 1);
            const cb = multiplier === 1 ? cb0 : Math.round(cb0 * multiplier);
            const dmg = multiplier === 1 ? raw : Math.round((raw + cb0) * multiplier) - cb;
            if (hit && u.advStore > 0) u.advStore = 0;
            target.dr = dr0;
            target.res = res0;
            target.drFlat = drFlat0;
            u.atkMax = atkMax0;
            u.crit = crit0;
            u.critDmg = critDmg0;
            u.defIgnore = defIgnore0;
            u.hitBonus = hitBonus0;
            u.resReduction = resRed0;
            u.skillMult = mult0;
            u.atkType = type0;
            u.statMult = stat0;
            u.procChance = chance0;
            u.procMult = pmult0;
            u.condPct = cond0;

            const tally = out.strikes[u.side === 'party' ? 'party' : 'enemy'];
            tally.n += 1;
            if (!hit) tally.miss += 1;
            if (!hit) {
                const miss = { t: r1(t), e: 'dodge', a: u.key, d: target.key };
                if (s) miss.s = s;
                if (sk?.hitIndex != null) miss.i = sk.hitIndex;
                timeline.push(miss);
                lastStrike = { hit: false };
                afterStrike?.(false);
                return;
            }
            const shield = !!target.barrier;   // 배리어가 있었나 — 있었으면 흡수 후 조각 합을 `bar` 로 싣는다
            // 원소 보호막(프로스트 아머 · R471) — 원소 직격 전부 · 물리는 정한 몫만 먼저 먹는다 · 평타로 친 적은 아래에서 얼린다
            const shieldWas = target.eshield && target.eshield.until > t + EPS ? target.eshield : null;
            // 강타 몫(`cb`)은 위 `F.strike` 가 물리 피해로 깎아 돌려줬다(R570) — 합이 그 타격의 피해
            const total = dmg + cb;
            const hpBefore = target.hp;
            const shTook = shieldWas && !sw ? advShieldTake(u, target, total, hitType) : 0;
            // 헌신 [2026-11-14 · R471 · advance_tree_draft §5] — 같은 편 가디언이 창 동안 이 직격의 몫을 대신 받는다(가져온 몫 × (1 − 가져온 피해 감소)) · 창이 없으면 0 이라 종전 그대로
            const dv = !sw && u.side !== target.side ? devotionOf(target) : null;
            const moved = dv ? Math.floor((total - shTook) * dv.share) : 0;
            const wing = tacOn && craneWing(target, total - shTook - moved);
            const frontDamage = total - (wing?.amount ?? 0);
            const copies = wing && sw && spread ? sw.hp.filter(hp => hp > 0).length : 1;
            const took = sw ? swarmTake(target, frontDamage, spread) : null;
            // 방패벽 · 친위대(작전 카드 · R586 · 위 `tacShare`) — 헌신이 가져간 뒤의 남은 몫을 같은 편이 나눠 받는다 · 카드가 없으면 null 이라 0 을 빼 종전 그대로
            const tsh = tacOn && !took ? tacShare(target, frontDamage - shTook - moved, spread, u.side !== target.side) : null;
            const shared = tsh ? tsh.sum : 0;
            // 죄종 마스터리 T4 맞는 쪽 [2026-12-02 · R634] — 나태 ① 미뤄 둔 고통: 일부를 나눠 받기 · 없으면 그대로
            const tin = !took && u.side !== target.side ? t4Incoming(u, target, frontDamage - shTook - moved - shared) : null;
            const intoHit = tin ? tin.into : frontDamage - shTook - moved - shared;
            const { absorbed: abs0 } = took ?? applyDamage(target, intoHit);
            const absorbed = abs0 + shTook;
            if (wing) landCraneWing(wing, u, target, hitType, true, u.key, copies);
            if (moved > 0) advLand(u, dv.g, Math.round(moved * (1 - dv.dr)), dv.s ?? 'kni_lastbastion', hitType, true, false);
            if (tsh) for (const [x, amt, card] of tsh.list) tacLand(u, x, amt, card, target, hitType);
            if (tin) t4IncomingAfter(u, target, tin);
            // 넘친 몫 [2026-10-23 · R326] — 배리어 · HP 밖으로 넘친 양(쓰러뜨린 타격에만 0 초과). 처형 판정 앞에서 잰다(처형은 남은 체력을 지울 뿐 넘치지 않는다)
            //   파리 떼는 쓰러뜨린 타격(마지막 파리)에만 그 파리 밖으로 넘친 몫 · 기여는 실제로 깎은 파리 HP 합(`took`)
            //   버티기 · 헌신(HP 1)이 쓰러짐을 막았으면(`advSave` — 피해 적용 안) 넘친 몫은 없다 (R471)
            const ov = took ? (target.hp > 0 ? 0 : took.ov) : target.hp > 0 ? 0 : Math.max(0, intoHit - abs0 - hpBefore);
            // 일반몹 처형 [2026-10-21 · R303 · 장갑 폭식 ② · item_design §1 「10-21 방어구 개정」 — 정의는 10-08 대화] — 이 직격이 맞은 뒤 **등급 「일반」 몬스터**의 체력이
            //   최대 HP × 값 이하면 그 자리에서 쓰러뜨린다 — 남은 체력이 `ev.cull` 이고 아래 처치 판정이 그대로 센다(기여 · 처치 시 회복 · 보상).
            //   영웅(결투장 상대 포함) · 정예 · 보스 · 소환은 아니다 · 도트 · 반사 · 비직격은 안 건다 · rng 0
            const cullR = fx?.cullNormal ?? 0;
            // 첫 원정의 쓰러질 몬스터 [2026-12-01 · R623 · spawn_rule `OPENING_SPAWN.fragile` · INTERFACE §2-6 `rules.openingSpawn`] — 처음 맞는 직격(다른 편)이 맞은 뒤 남은 체력을 지운다 ·
            //   처형과 같은 길(`cull` · 처치 · 보상) · 맞으면 표식이 걷힌다 · rng 0
            const fragile = !!target.fragile && target.side !== u.side;
            if (fragile) target.fragile = false;
            const cull = fragile && target.hp > 0 ? target.hp
                : cullR > 0 && target.hp > 0 && target.grade === 'normal' && !target.hero && !target.summon && !target.steady && target.side !== u.side
                    && target.hp <= target.hpMax * cullR ? target.hp : 0;
            if (cull) target.hp = 0;
            // 기여 — **실제로 깎은 값**을 센다 [2026-10-23 · R326]: 배리어가 먹은 몫 + 깎인 HP(넘친 몫 빼고) + 처형으로 지운 체력. 관전의 누적 데미지 판과 같은 값이다
            //   (이벤트의 `dmg` 는 넘친 몫까지 그대로 — 피해 숫자 · 로그 줄)
            const real = took ? took.took : intoHit + shTook - ov + cull;
            // 같은 편을 친 직격(매혹 — 색욕 T4 ② · R634)은 가한 피해로 안 센다 · 받은 피해는 센다
            const cA = u.side !== target.side ? credit(u) : null, cD = credit(target);
            if (cA) cA.dealt += real;
            if (cD) cD.taken += real;
            noteTaken(target, u, real);
            t4Pick(u, target, real);   // 소매치기(탐욕 T4 ①) — 직격 한 번 (R634)
            if (target.adv?.struck_dmg_store && target.hp > 0) target.advStore = (target.advStore ?? 0) + real * target.adv.struck_dmg_store;
            // `ty` — 그 타격의 피해 종류(`hitType`). 표시용이다 — 관전 로그가 피해 숫자를 종류 색으로 칠한다 (INTERFACE §2-6 · SCREEN_DESIGN §4-2)
            const ev = { t: r1(t), e: 'hit', a: u.key, d: target.key, dmg: frontDamage, crit, dhp: target.hp, ty: hitType };
            if (cb) ev.cb = cb;                              // 강타 몫 — 강타가 들어간 타격에만 키가 선다(`dmg` 는 합 · 흡혈 · 반사는 강타 몫을 안 먹는다)
            if (cull) ev.cull = cull;                        // 처형으로 지운 체력 — 처형이 터진 타격에만 키가 선다(`dmg` 에는 안 든다 · R303)
            if (ov) ev.ov = ov;                              // 넘친 몫 — 쓰러뜨린 타격에만 키가 선다(`dmg` 에는 들었다 · R326)
            // 흡혈 — 직격의 최종 피해에만 비례 (§9-6). 배리어가 먹은 몫도 포함한다 (직격이 들어간 사실은 같다)
            //   마스터리 조건부 흡혈(색욕 T2-3 · 2026-10-05)은 그 타격의 흡혈에 더한다
            //   도감 Lv2 흡혈(그 종족을 때릴 때 · R314)도 같은 자리다
            //   호령 변형 2(`lifesteal_pct` 창 · R471)도 같은 자리 — 덤 「넘친 몫 → 보호막」(`lsShield`)은 회복이 최대 HP 를 넘긴 몫을 배리어로
            //   **피해 종류가 가른다** [2026-11-16 사용자 · battle_design §9-6 · R517] — 물리 = 체력 회복 · 원소 = 보호막 · 고정(사제 직격) = 없다 · 무기 종류 무관
            //   (옛 「마법 무기는 흡혈을 안 받는다」(R207)의 흡혈 몫을 대체 — 강타는 위에서 그대로 막는다)
            //   **흡혈이 안 통하는 종족**(`target.noLeech` — 언데드 · R522)을 맞힐 때는 출처 무관 0 — 체력 · 보호막 · 넘친 몫 모두 없다
            //   낙인(색욕 T4 ① · R634) — 이 적에 우리 편이 찍은 낙인의 값도 같은 자리에 더한다(같은 흡혈 규칙 · 언데드 제외)
            const ls = !target.noLeech && (hitType === 'physical' || ELEMENTS.includes(hitType)) ? (u.ls ?? 0) + (ma?.sum.life_steal ?? 0) + (cxA?.life_steal ?? 0) + (am?.ls ?? 0) + t4BrandLs(u, target) : 0;
            if (ls > 0 && u.hp > 0) {
                if (hitType === 'physical') {
                    const got = F.leech(dmg, ls, u.recv);
                    const over = am?.ls ? got - (u.hpMax - u.hp) : 0;
                    // 색욕 T3 ③ — 받는 쪽 넘친 몫 → 보호막(회복을 넣기 전에 잰다 · 이벤트는 이 타격의 `abar` · R627)
                    const lsOver = rt.healedOverPut(u, got - (u.hpMax - u.hp), t);
                    u.hp = Math.min(u.hpMax, u.hp + got);    // 체력 회복 +% 가 흡혈에도 곱한다 (2026-09-18)
                    ev.ahp = u.hp;
                    if (over > 0 && Object.values(u.buffs).some(b => b.lsShield)) ev.abar = barrierPut(u, 'war_command', over, t + B.advance_overheal_shield_sec, true);
                    if (lsOver !== null) ev.abar = barrierSum(u);
                } else {
                    // 원소 흡혈 = 보호막 조각 `leech` — 양 = 피해 × 흡혈(회복이 아니라 받는 회복 +% 를 안 곱한다) · 시간 = 넘친 회복 보호막과 같다 · 같은 조각에 더하고 시간을 새로 ·
                    //   그 조각은 최대 HP × [balance.csv:lifesteal_shield_cap_pct] 에서 자른다 · rng 0
                    const got = F.leech(dmg, ls);
                    if (got > 0) ev.abar = barrierPut(u, 'leech', got, t + B.advance_overheal_shield_sec, true, Math.round(u.hpMax * B.lifesteal_shield_cap_pct));
                }
            }
            if (s) ev.s = s;
            if (sk?.hitIndex != null) ev.i = sk.hitIndex;
            if (proc) ev.proc = true;                        // 추가 피해가 **터진 타격만** 키가 선다 (INTERFACE §2-6)
            if (shield) ev.bar = barrierSum(target);        // 흡수 후 잔량(조각 합)
            timeline.push(ev);
            // 작전 카드(R586) — 쐐기진 표식(리더의 단일 직격이 맞힌 산 적) · 독화살 · 불화살이 그 라운드 처음 일했다 · 카드가 없으면 아무 일도 없다 · rng 0
            if (tacOn && !spread && u.side !== target.side && target.hp > 0) tacWedge(u, target);
            if (united) tacOnce(u.side, unity, { a: u.key, d: target.key });
            if (tcv) for (const c of tcv) tacOnce(u.side, c.tac, { a: u.key, d: target.key, el: c.el });
            // 죄종 T4 맞힌 뒤(R634 · 위 `t4OnHit`) — 연타 표지 · 광분 · 깊은 잠 깨기 · 씹을수록 / 소화 겹 · 낙인 · 매혹 · 도취 · rng 0
            t4OnHit(u, target, crit, sk);
            // 프렌지 겹 [2026-10-16 · R246] — 적중할 때마다 겹 +1(상한 [balance.csv:frenzy_stack_max]) · 주기는 다음 차례 예약부터 바뀐다. 창이 없으면 아무 일도 없다 · rng 0
            const fz = u.hp > 0 ? stateOf(u, 'frenzy') : null;
            if (fz && (fz[1].n ?? 0) < B.frenzy_stack_max) {
                fz[1].n = (fz[1].n ?? 0) + 1;
                refreshDerived(u);
            }
            // 변신 창 늘이기 [2026-10-29 · R380 · skill_design §12-9 골드 피버] — 때린 쪽의 `transform` 창 값(초)이 0 보다 크면 **그 시전이 건 창 전부**(`s` 가 같은 창)의
            //   끝을 값만큼 미룬다 · 끝은 연 시각(`t0`) + [balance.csv:transform_max_sec] 을 안 넘는다 · 늘어난 창마다 `buff`(+`ext`) · 적중한 직격만(빗나감은 위에서 돌아갔다) · rng 0
            const tf = u.hp > 0 ? stateOf(u, 'transform')?.[1] : null;
            if (tf && tf.v > 0) {
                const cap = (tf.t0 ?? t) + B.transform_max_sec;
                for (const w of Object.values(u.buffs)) {
                    if (w.s !== tf.s || w.until === Infinity) continue;
                    const nu = Math.min(cap, w.until + tf.v);
                    if (!(nu > w.until + EPS)) continue;
                    w.until = nu;
                    timeline.push({ t: r1(t), e: 'buff', u: u.key, s: w.s, stat: w.stat, v: w.v, until: r1(nu), ext: true });
                }
            }
            // 물리 경직 (battle_design §2-3 · R110) — **물리 직격으로 실제로 줄어든 HP**(배리어 몫 빼고 · 강타 몫 넣고)가 최대 HP 의 비율 이상일 때만.
            //   원소 타격은 경직 대신 상태이상의 몫이다. 소환은 차례가 없다 · 쓰러진 대상은 멈출 차례가 없다. 이벤트는 그 `hit` 바로 뒤다
            //   **고정 피해(사제 직격)도 건다** — 물리였을 때 걸던 것을 그대로 둔다(2026-10-06 R221 — 감소만 건너뛴다)
            if ((hitType === 'physical' || hitType === FIXED_DMG) && target.hp > 0 && !target.summon
                && hpBefore - target.hp >= target.hpMax * B.stagger_hp_pct) stagger(target, u, md?.sum.fhr ?? 0);
            // 타격 시 창 — 무기 옵션의 방어력 · 저항 · 공격력 감소 (skill_effects.weaponOnHit · R78). rng 0 · 이벤트 없음(`quiet`)
            if (fx && target.hp > 0) weaponOnHit(u, fx, target, hitType, t, windowSec);
            // 맞은 대상에게 거는 걸린 효과 — 결빙 [2026-09-28 · R177 · battle_design §2-4]. **스킬 타격만**(`sk` — 기본 공격 · 반격 · 평타 부여 추가타는 없다) ·
            //   살아 있고 행동하는 대상에게만(벽은 차례가 없다) · 사건 훅 · 반사 · 전투불능 · 반격보다 앞. rng 0 — `buff` 이벤트는 그 `hit`(· `stagger`) 뒤
            if (sk?.onHit && target.hp > 0 && !target.summon) rt.applyStatus(u, target, sk.onHit, t);
            // 냉기 = 결빙 [2026-11-13 사용자 「모든 아이스스킬은 결빙을걸어」 · R471 · advance_tree_draft §2] — **냉기 스킬 타격**은 자기 결빙 줄이 없어도 기본 결빙(`skill_status.csv:freeze`)을 건다 ·
            //   영웅 · 몬스터 같은 규칙 · 기본 공격 · 덤(콜드 애로우는 제 결빙)은 아니다 · rng 0
            if (sk && hitType === 'cold' && sk.onHit?.ailment !== 'freeze' && BASE_FREEZE && target.hp > 0 && !target.summon) rt.applyStatus(u, target, { ...BASE_FREEZE, id: s ?? BASE_FREEZE.status }, t);
            // 원소 보호막을 평타로 친 적은 결빙(프로스트 아머 · R471) — 그 보호막 시전자가 건다 · 기본 공격(`sk` 없음)만
            if (!sk && shieldWas && BASE_FREEZE && u.hp > 0 && !u.summon) rt.applyStatus(shieldWas.owner ?? target, u, { ...BASE_FREEZE, id: 'mag_frostarmor' }, t);
            advAfterHit(u, target, s, sk, hitType, total, proc, cv, convProc, real);
            // 불화살 화상(작전 카드 · R586 · 위 `tacBurn`) — 전직 장치 뒤 · 원소 부여 앞 · 전환이 실린 직격만 · rng 1회(p2 < 1)
            if (tcv && target.hp > 0 && !target.summon) tacBurn(u, target);
            // 원소 부여 [2026-10-16 · R250 · 이그나이트 · 딥 프리즈 · 서지] — **스킬 타격**의 원소가 창의 원소와 같으면 창이 든 상태이상(`hit`)을 건다.
            //   창마다 삽입 순서 · 확률이 1 이면 굴리지 않는다 · 1 미만이면 **rng 1회**(INTERFACE §5-2). 결빙은 같은 열쇠라 센 쪽(나중 것)이 덮는다
            //   **`shatter`**(딥 프리즈 · 2026-10-29 · R385 · battle_design §2-4) — 같은 자리 · 같은 순서에서 **이 타격 전에 결빙돼 있던** 대상에게만 창이 든 상태이상(스턴)을 건다 ·
            //   굴림 규칙은 `imbue` 와 같다(1 이면 0회) · 결빙돼 있지 않았으면 굴리지 않는다
            if (sk && element && target.hp > 0 && !target.summon) {
                for (const w of Object.values(u.buffs)) {
                    if (w.element !== element || !w.hit) continue;
                    if (w.stat === 'imbue') { if (w.v >= 1 || rng() < w.v) rt.applyStatus(u, target, w.hit, t); }
                    else if (w.stat === 'shatter') { if (frozen0 && (w.v >= 1 || rng() < w.v)) rt.applyStatus(u, target, w.hit, t); }
                    else continue;
                    if (target.hp <= 0) break;
                }
            }
            // 사건 훅 — 등록된 반응이 없으면 아무 일도 없다. 핸들러가 rng 를 쓰면 **이 자리에서** 소비한다
            hooks.emit('hit', u, { t, d: target, dmg, crit, s, proc });
            hooks.emit('hitTaken', target, { t, a: u, dmg, crit, s, proc });
            // ~~장비 · 마스터리 반사~~ — 2026-11-25 R585 걷음(사용자 「반격과 반사를 모든 장비에서 뺴고 유저 스탯에서도 뺴버리자」) · 반사는 스킬 창(신성한 심판 · 아이언 메이든)만 남는다
            // 아이언 메이든 — 공격자 배수를 적용한 직격 피해를 방어 · 저항 · 받는 피해 감소 전에 잰다. 강타는 밑수에서 빠진다.
            //   반사 규칙 그대로(비직격 — 방어 · 저항 · 배리어 · 흡혈 · 반사 · 경직 · 훅 없음 · 쓰러질 수 있다) · 몫은 그 창을 건 유닛(`by`)의 것 ·
            //   이벤트는 `reflect`(`a` = 건 유닛 · `s` = 건 스킬) · 반사 **뒤** · 창이 없으면 아무 일도 없다 · rng 0
            const mv = u.hp > 0 ? sumOf(u, 'maiden') : 0;
            if (mv > 0) {
                const w = stateOf(u, 'maiden')[1];
                const src = party.find(x => x.key === w.by) ?? units.enemies.find(x => x.key === w.by) ?? null;
                const basis = damageBeforeMitigation === undefined ? dmg
                    : (Math.max(B.dmg_min, damageBeforeMitigation) + raw - dmg0) * outgoing;
                advReflect(src, u, F.indirect(basis * mv), w.s, w.by);
            }
            // 정예 강화(물리 갈래 · 냉기 · 전기 — 2026-11-17 R528 · monster_design §6-1) — 반사 · 메이든 **뒤** · 맞은 뒤 장치 앞 · rng 0
            /* @include enchant */
            if (u.side !== target.side && (u.enchant || target.enchant)) enchStruck(u, target, hitType, mult);
            /* @end */
            // 전직 장치의 맞은 뒤 [2026-11-14 · R471] — 의지 겹 · 신성한 심판 · 속죄 회복 · 사냥 표식 번짐 · 몽크 반격 · 지원 사격 반격 사격(반격 중엔 안 한다) · 장치가 없으면 아무 일도 없다
            if (u.side !== target.side) advStruck(u, target, s, sk, dmg, real);
            if (target.hp <= 0) {
                // **적을 쓰러뜨린 것**만 센다 — 적의 소환 벽은 몬스터가 아니다 (R79) · 되살아난 무리의 두 번째 쓰러짐도 처치가 아니다(보상과 같은 규칙 · 2026-09-18)
                if (cA && target.side !== 'party' && !target.summon && !target.rewarded) cA.kills += 1;
                killHeal(u, target);
                downed(target);
                hooks.emit('kill', u, { t, d: target });
                // 처치 뒤 전직 장치 — 재장전 · 넘김(동귀어진 · 토르의 분노 · 단죄) · 창 연장 · 표식 · 저주 옮기기 · 연쇄 평타 · 터짐 (R471)
                if (u.side !== target.side) advKill(u, target, s, sk, ov, total);
            }
            // ~~장비 · 도감 반격(`counter_chance` — 맞으면 확률로 덤 기본 공격 1회)~~ — 2026-11-25 R585 걷음 · INTERFACE §2-6 「반격」.
            //   반격은 전직 스킬 창(몽크 「반격」 · 레인저 「응사」 — 위 `advStruck`)만 남는다 · 반격 중(`countering`)엔 다시 반격하지 않는다
            // 거짓 후퇴(작전 카드 · R586) — 맞은 편 전열이 그 라운드 처음 문턱 아래로 갔으면 자리를 바꾼다 · 카드가 없으면 아무 일도 없다 · rng 0
            if (tacOn) tacRetreat(target.side);
            // 호출자가 붙인 후처리(추가타 결빙 · 대상 방어 감소)까지 끝낸 뒤 장비 발동을 판정한다.
            lastStrike = { hit: true, dmg: total, proc, crit, killed: target.hp <= 0 };
            afterStrike?.(true);
            // 피격 → 타격 순서. 살아 있는 유닛만 발동하고 발동 안의 직격은 양쪽 모두 연쇄를 막는다.
            rt.procStruck(target, t);
            rt.procHit(u, t);
            // 적중한 직격 [2026-10-29 · R387] — 덤 창의 상태이상(콜드 애로우 결빙 · `skill_runtime.onhitExtra`)이 읽는다 · 피함 · 빗나감은 위에서 값 없이 돌아갔다
            return true;
        }

        // `between` = 이긴 라운드의 요약을 냈고 다음 라운드를 **아직 안 열었다**(라운드 사이) — 다음 걸음의 첫머리가 연다 (R130)
        let started = false, ended = false, between = false;
        /** 라운드 종료로 남은 방을 취소한다 — 살아 있는 양 진영 모두 · 마지막 라운드도 같다 · 쿨은 닫힌 시각부터 전체 쿨이고 파티는 다음 라운드로 잇는다(R429 · ~~쿨 절반 환급~~ R403) · rng 0. */
        const closeRoundChannels = () => {
            for (const u of [...party, ...units.enemies]) if (u.hp > 0 && u.chan) {
                rt.chanClose(u, t);
                effectTracker.sync(u);
            }
        };
        /** 진 런 · 시간 초과의 사실 — 쓰러진 순서 · 끝난 순간 서 있던 적 · 레벨 차(마지막 라운드 적 중 가장 높은 레벨 − 파티에서 가장 낮은 레벨 · 0 아래면 0) (ADR-0623) */
        const fallNow = () => {
            const foes = units.enemies.filter(e => !e.summon), heroes = party.filter(p => !p.summon);
            const gap = foes.length && heroes.length ? Math.max(0, Math.max(...foes.map(e => e.lvl)) - Math.min(...heroes.map(p => p.lvl))) : 0;
            return { downs: falls.map(f => ({ ...f })), foes: foes.filter(e => e.hp > 0).map(e => ({ id: e.monsterId, hp: Math.round(e.hp), max: e.hpMax })), gap };
        };
        /** 런을 닫는다 — 끝 시각 · 기여를 굳히고 `end` 이벤트를 낸다. 전멸 · 시간 초과 · 마지막 라운드 클리어 셋이 여기로 온다 */
        const finish = reason => {
            out.reason = reason;
            out.durationSec = r1(t);
            out.contrib = contribNow();
            if (reason !== 'clear') out.fall = fallNow();
            timeline.push({ t: r1(t), e: 'end', won: out.won, reason: out.reason });
            ended = true;
        };
        /**
         * 라운드 하나의 요약 — `n` 번째 라운드가 `t` 초에 끝났다 · 이겼나(`cleared`) · 런이 끝났나(`ended`) ·
         * **그 라운드의 몫**(`xp` · `xpByLevel` · `gold` · `kills` · `drops` · `books` · `materials` — 이겼을 때만) · 그 순간 살아 있는 영웅(`alive` — 경험치를 받는 사람) · 기여
         */
        const summary = cleared => {
            const s = {
                n: round, t: r1(t), cleared, ended, ...(cleared ? loot : newLoot()),
                alive: party.filter(u => !u.summon && u.hp > 0).map(u => u.uid), contrib: contribNow(),
                potions: potionRound,        // 그 라운드에 마신 물약 — 이겼든 졌든 (R124)
            };
            loot = newLoot();
            rewardCards = [];
            potionRound = {};
            return s;
        };

        /* 갈아입기 [2026-09-14 · R89 · INTERFACE §2-6 createRun · **라운드 도중 2026-09-21 · R130**] — **그 순간의 파티**를 받아 **바뀐 영웅만** 다시 입힌다.
           부르는 자리가 둘이다 — **라운드 사이**(이긴 라운드의 요약 뒤 · 다음 라운드를 열기 전 — 옛 `next(partyUnits)` 의 자리)와
           **라운드 도중**(틱과 틱 사이 — 원정 중 교체가 그 순간 먹는다 · base_expedition_design §1-5). 보스 라운드도 같은 규칙이다.
           같은지는 입력(`combat` · `stats` · 스킬 칸)으로 가른다 — 같으면 손대지 않아야 인자 없이 이어 부른 것과 한 글자도 안 다르다.
           지키는 것: **현재 HP 의 비율**(R130 — ~~현재 HP · 새 최대치로 자른다~~ · **`fill` 에 든 영웅 = 레벨업은 가득** — R182) · 창 · 배리어 · 행동 예약 · 남은 스킬의 쿨(**칸마다** — R130) ·
           깎인 방어(`defKeep` — R130). **새로 생긴 스킬은 지금부터 한 바퀴** (battle_design §6) */
        // 스킬 칸 = 출처 자리 + id — 칸이 바뀌면 갈아입는다(같은 id 가 다른 칸으로 옮겨도) · 쿨을 잇는 열쇠와 같다 (R130)
        const slotKey = a => `${a.source}|${a.id}`;
        // 무기군도 입력이다 — 칸이 켜지고 꺼지는 것을 정한다 (R187)
        const sigOf = p => JSON.stringify([p.combat, p.stats ?? null, (SK ? p.actives ?? [] : []).map(a => [slotKey(a), a.up ?? 0]), p.weaponGroup ?? null, p.startOrder ?? null]);   // 시작 순서도 입력이다(R515)
        const worn = new Map(partyUnits.map(p => [p.uid, { sig: sigOf(p), combat: p.combat }]));
        /** 라운드 도중인가 — 열었고 아직 안 끝났다(끝났으면 `between` · 닫혔으면 `ended`) */
        const inRound = () => started && !between && !ended;
        // Read the same live conditions as damage, cooldown, and regeneration.
        // A comparison made only during a single hit has no lasting unit effect.
        function addConditions(u, add) {
            const allies = rt.alliesOf(u);
            for (const m of u.mcond ?? []) {
                const foe = TICK_STATS.has(m.stat) && u.lastFoe?.hp > 0 ? u.lastFoe : null;
                if (condOn(m, u, foe)) add('cond:' + (m.id ?? m.stat), m.id ?? 'mastery', m.stat, m.v, m.cond === 'opening' ? roundAt + m.sec : null, false);
            }
            if (u.adv?.alone_front_dr && aloneInFront(u, allies)) add('alone_front', 'common:alone_front_dr', 'dr_pct', u.adv.alone_front_dr, null, false);
            t4Rows(u, add);   // 죄종 T4 — 깊은 잠 · 미룬 죽음 · 허기 · 홀로 서기 · 호령 · 씹을수록 / 소화 겹 (R634)
            for (const x of allies) {
                if (!x.adv || x.hp <= 0) continue;
                if (x.adv.party_onhit_pct) add('party_onhit@' + x.key, 'common:party_onhit_pct', 'party_onhit_pct', x.adv.party_onhit_pct, null, false);
                if (x !== u && (x.adv.aura_guard_share || x.buffs.kni_lastbastion)) {
                    const cover = devotionOf(u);
                    if (cover?.g === x) add('devotion_cover', cover.s ? 'cls_knight_t4_sworn' : 'kni_lastbastion', 'shared_damage', cover.share, x.buffs.kni_lastbastion?.until, false);
                }
            }
            const tf = tfOf(u);
            if (tf.nova_ramp && u.advNova > 0) add('nova_ramp', 'mag_nova', 'skill_dmg_pct', tf.nova_ramp * u.advNova, null, false, { n: u.advNova });
            if (tf.blizzard_ramp && u.advBliz > 1 && (tf.blizzard_ramp_keep || winOf(u, 'mag_blizzard'))) {
                add('blizzard_ramp', 'mag_blizzard', 'skill_dmg_pct', tf.blizzard_ramp * (u.advBliz - 1), null, false, { n: u.advBliz - 1 });
            }
            if (tf.fall_stun_ramp && u.advFallRamp > 0) add('fall_ramp', 'kni_fallingstrike', 'hit_stun_chance', Math.min(1, tf.fall_stun + u.advFallRamp), null, false);
            const rag = tf.rag_immune || tf.rag_debuff_cut ? winOf(u, 'war_ragnarok') : null;
            if (rag && tf.rag_immune) add('rag_immune', 'war_ragnarok', 'ail_immune', 1, rag.until, false);
            else if (rag) add('rag_debuff_cut', 'war_ragnarok', 'ailment_cut', tf.rag_debuff_cut, rag.until, false);
            const spin = u.chan?.def;
            if (spin?.id === 'war_whirlwind' && spin.tf?.ww_steady) add('ww_steady', spin.id, 'ww_steady', spin.tf.ww_steady, null, false);
            if ((tf.descent_unstaggerable || tf.descent_steady) && winOf(u, 'war_divinedescent')) {
                const stat = tf.descent_unstaggerable ? 'descent_unstaggerable' : 'descent_steady';
                add(stat, 'war_divinedescent', stat, tf[stat], winOf(u, 'war_divinedescent').until, false);
            }
            if ((tf.diamond_unstaggerable || tf.diamond_shake) && winOf(u, 'pri_diamondbody')) {
                const until = winOf(u, 'pri_diamondbody').until;
                for (const stat of ['diamond_unstaggerable', 'diamond_shake']) if (tf[stat]) add(stat, 'pri_diamondbody', stat, tf[stat], until, false);
            }
            if (u.side !== 'party') return;
            const c = units.codexRound;
            if (c?.buff) add('codex:buff', 'codex', 'buff_dur_pct', c.buff, null, false);
            if (c?.heal) add('codex:heal', 'codex', 'heal_out_pct', c.heal, null, false);
            if (c?.regen) add('codex:regen', 'codex', 'hp_regen', c.regen, null, false);
            if (u.curseCut) add('curse:heal', effectsContext.curseSource, 'recv_pct', -u.curseCut, null, true);
            const taken = curseTaken();
            if (taken) add('curse:taken', effectsContext.curseSource, 'dr_pct', -taken, null, true);
        }
        const effectsContext = { now: () => t, roundStart: () => roundAt, tacticsActive: () => tacOn, tacOf, sideList, otherSide,
            marks: tacMark, curseStacks, leaderOf, deployed, lastStandUsed, addConditions, curseSource: 'curse:' + (curse?.sin ?? '') };
        const effectTracker = createEffectTracker(effectsContext, timeline);
        function syncEffects() {
            for (const side of [party, units.enemies]) for (const u of side) effectTracker.sync(u);
        }
        /** 물약 칸 다시 채우기 [2026-10-22 · R315 · INTERFACE §2-6 `restock`] — **다음 라운드를 열 때** 칸을 이 목록으로 갈아 끼운다(`beginRound`).
         *  모양은 `potions` 인자와 같고 길이는 이 런의 칸 수에 맞춘다(넘치면 자르고 모자라면 빈 칸) · 다시 부르면 마지막 것 · 닫힌 런은 무시 · rng 0 */
        function restock(list) {
            if (ended) return;
            if (!Array.isArray(list) || list.some(p => p != null && !(p?.id && p.heal >= 0)))
                throw new Error(`battle: restock 물약 칸 ${JSON.stringify(list)} — [{id, heal} | null] 이어야 한다 (INTERFACE §2-6)`);
            potionPending = Array.from({ length: slotMax }, (_, i) => (list[i] ? { id: list[i].id, heal: list[i].heal } : null));
        }
        function refit(updates, fill) {
            if (ended) return { locked: false, changed: [] };
            const changed = [];
            const removed = [];   // 갈아입기로 걷힌 오오라 창 `{u, s}`(`s` = 건 오오라 id) — 다시 안 걸린 것은 다음 `round` 뒤에 `buffEnd` 로 닫는다 (R98)
            for (const p of updates) {
                const u = party.find(x => x.uid === p.uid && !x.summon);
                const was = worn.get(p.uid);
                // 쓰러진 영웅은 그 런 끝까지 빠진다 — 새로 입혀도 안 일어난다. 나간 인원 밖의 영웅은 안 읽는다(인원은 나갈 때 굳는다 — 원정 중에 편성을 바꿔도 도는 원정은 그대로다 · R92)
                if (!u || !was || u.hp <= 0) continue;
                const sig = sigOf(p);
                // 레벨업한 영웅(`fill`)은 입력이 같아도 갈아입는다 — 체력을 채우는 자리가 아래 비율 복원이다 (R182)
                if (sig === was.sig && !fill?.includes(p.uid)) continue;
                worn.set(p.uid, { sig, combat: p.combat });
                const fresh = makeUnit('party', penalized(p.combat, resPen), { stats: p.stats ?? null });   // 저항 페널티도 같이 (R535)
                // 현재 HP 는 **비율을 지킨다** [2026-09-21 · R130 · base_expedition_design §1-5] — 갈아입기 전 비율을 새 최대치에 곱한다(아래 파생 뒤).
                //   뺐다 끼워도 손익이 0 이라 회복 수단이 아니고, 잠깐 뺀 HP 장비가 그 런 끝까지 HP 를 깎아 두는 함정도 없다
                u.hpRatio = u.hpMax > 0 ? u.hp / u.hpMax : 1;
                delete u.tacGiantBase;
                for (const k of REFIT_FIELDS) u[k] = fresh[k];
                // 적이 깎은 영구 방어(가이디드 애로우)는 **깎인 비율(`defKeep`)로** 잇는다 [2026-09-21 · R130] — ~~옛 방어값으로 나눈 비율~~ 은
                //   방어가 0 이면 못 재서 장비를 다 벗었다 입으면 기록이 사라졌다. 깎인 **양**으로 들면 맞을 때 입은 방어가 손실을 정해
                //   가벼운 장비로 맞고 무거운 장비로 갈아입는 수법이 생긴다 — 비율은 어떤 장비로 맞았든 같다 (리뷰 · battle_design §9-3)
                u.defBase = fresh.defBase * u.defKeep;
                // 남은 스킬은 **칸마다** 쿨을 잇는다 [2026-09-21 · R130 — ~~스킬 id 로~~] — 고유와 무기 두 칸에 같은 스킬이 앉으면(칸이 둘이면 쿨도 둘 ·
                //   skill.activesFor) id 로 이을 때 두 칸의 쿨이 한 값으로 합쳐져, 갈아입을 때마다 쓴 칸이 다시 준비됐다
                //   **무기가 칸을 켜고 끈다** [2026-09-29 · R187 · battle_design §6 — 쿨은 멈춘 자리에서 잇는다]:
                //   켜짐 → 켜짐 = 준비 시각 그대로 · 켜짐 → 꺼짐 = 남은 쿨을 얼린다 · 꺼짐 → 켜짐 = 지금 + 얼린 쿨 · 꺼짐 → 꺼짐 = 얼린 쿨 그대로 ·
                //   새 칸 = 한 바퀴(꺼져 있으면 그 한 바퀴를 얼린다). 뺐다 끼워도 쿨이 되돌아가지 않는다
                // 열린 정신 집중은 갈아입기 전에 닫는다 [2026-10-22 · R318] — 칸을 다시 짓기 전에 쿨을 지금부터로 세워 둬야 아래가 그 쿨을 잇는다
                if (u.chan) rt.chanClose(u, t);
                const prev = new Map(u.actives.map(a => [slotKey(a), a]));
                const fits = fitterOf(p.weaponGroup);
                u.actives = (SK ? p.actives ?? [] : []).map(a => {
                    const def = SK.resolve(a);
                    if (!def) throw new Error(`battle: 알 수 없는 스킬 ${a?.id ?? a}`);
                    const was = prev.get(slotKey(a));
                    const lap = cooldownSec(B, u, def);
                    const left = !was ? lap : was.off ? was.frozen : Math.max(0, was.readyAt - t);
                    return slotOf(a, def, fits, !was ? t + lap : was.off ? t + was.frozen : was.readyAt, left);
                });
                // 시작 순서 [2026-11-16 · R515] — 정한 순서(`fixed` — 원정 중에 순서를 바꿨어도)면 새 칸 순서 · 아니면 남은 칸은 `rank` 를 잇고 새 칸은 그 뒤(rng 0 — 시작 순서 줄을 안 쓴다)
                u.startOrder = p.startOrder ?? 'random';
                if (u.startOrder === 'fixed') u.actives.forEach((a, k) => { a.rank = k; });
                else {
                    let after = Math.max(-1, ...[...prev.values()].map(a => a.rank ?? -1)) + 1;
                    for (const a of u.actives) a.rank = prev.get(slotKey(a))?.rank ?? after++;
                }
                // 칸 표시도 새로 잰다 — 새 칸에 오오라가 있으면 아래 `applyAuras` 가 다시 남긴다 (R98)
                u.slotIds = null;
                u.slotUps = null;
                u.auraOn = null;
                u.aura = null;   // 새 칸에 오오라가 없으면 비운 채 남는다 — 쓰러질 때 낡은 오오라를 다시 걸지 않게 (R287)
                // 오오라는 다시 건다 — 이 영웅이 건 상시 창(`until: Infinity`)을 먼저 걷는다
                for (const x of party) for (const [id, b] of Object.entries(x.buffs)) {
                    if (b.by !== u.key || b.until !== Infinity) continue;
                    delete x.buffs[id];
                    removed.push({ u: x.key, s: b.s ?? id });   // 창 열쇠는 걸린 효과 id · 이벤트는 건 오오라 id (2026-09-24 · R151)
                }
                changed.push(u);
            }
            if (!changed.length) return { locked: false, changed: [] };
            // 칸에 오오라가 남아 있는 것은 방금 갈아입은 영웅뿐이다 · 끝에서 전원의 파생값을 다시 쓴다
            const applied = applyAuras(party);
            // 비율 복원 — 파생(최대 HP 창 포함)이 끝난 새 최대치에 곱한다. 살아 있는 영웅만 오므로 최소 1 ·
            //   ⚠ 반올림이 뺐다 끼울 때마다 조금씩 회복시키는 구멍은 1차에서 받아들였다 (base_expedition_design §1-5)
            //   **레벨업한 영웅(`fill`)은 가득 찬다** [2026-09-29 · R182 · hero_design §5 — 디아블로2 방식] — 비율 대신 새 최대치로 선다
            for (const u of changed) {
                u.hp = fill?.includes(u.uid) ? u.hpMax : Math.max(1, Math.round(u.hpRatio * u.hpMax));
                delete u.hpRatio;
            }
            if (started && tacOn) updateGiant('party');
            for (const u of changed) {
                timeline.push({
                    t: r1(t), e: 'refit', u: u.key, hpMax: u.hpMax, dhp: u.hp, period: u.period,
                    atkMin: u.atkMin, atkMax: u.atkMax, matkMin: u.matkMin, matkMax: u.matkMax, atkType: u.atkType,
                    noBasic: u.noBasic,   // 무기를 바꾸면 행동 게이지 색도 바뀐다 (REFIT_FIELDS · ADR-0476)
                    ch: u.charges,        // 쌓인 칸 — 갈아입기가 안 건드린다 · 마법 무기만 읽는다 (R200)
                    stats: u.stats ? { ...u.stats } : null,
                    ...slotView(u),
                });
            }
            // 오오라 창 이벤트 (R98) — 걷힌 것 중 다시 안 걸린 것은 닫고(`buffEnd`), 다시 건 것은 연다(`buff`) — 닫기가 먼저다.
            //   **라운드 사이면 다음 `round` 바로 뒤**(`auraQueue` · 순서 보장 ②) · **라운드 도중이면 이 `refit` 바로 뒤에 곧바로** 낸다 —
            //   다음 `round` 까지 칩이 낡은 채 서지 않게 (R130)
            const again = new Set(applied.map(a => `${a.u}|${a.s}`));
            const auraEvents = [];
            for (const r of removed) if (!again.has(`${r.u}|${r.s}`)) auraEvents.push({ e: 'buffEnd', u: r.u, s: r.s });
            auraEvents.push(...applied);
            if (inRound()) for (const ev of auraEvents) timeline.push({ t: r1(t), ...ev });
            else auraQueue.push(...auraEvents);
            if (inRound()) syncEffects();
            measureParty();
            return { locked: false, changed: changed.map(u => u.key) };
        }

        /** 아직 안 연 라운드를 연다 — 첫 라운드 · 이긴 라운드의 다음. 시간 초과면 런을 닫고 그 요약을 낸다(아니면 null) */
        const openRound = () => {
            if (!started) { started = true; beginRound(); return null; }
            between = false;
            // 다음 라운드를 연다 — 한 번에 돌던 판의 「클리어 직후 같은 틱」 자리 그대로다(편성 → 시간 초과 판정 순서 불변)
            round += 1;
            beginRound();
            if (t >= B.battle_timeout_sec) { finish('timeout'); return summary(false); }
            return null;
        };

        /**
         * 걸음 [신설 2026-09-21 · R130 · INTERFACE §2-6] — 틱을 **`t + TICK ≤ until` 인 동안만** 돈다. 라운드가 끝나면 그 자리에서 멈추고
         * 요약을 낸다(다음 라운드는 다음 걸음이 연다) · `until` 에 닿으면 `null`(라운드 도중에 섰다). 아직 안 연 라운드는 첫머리에 연다 —
         * `advance(0)` 은 라운드를 열기만 한다. **쪼개 돌려도 틱 수열이 같다** — 끊는 자리만 다르므로 교체가 없으면 한 번에 돈 것과 같다
         */
        function advance(until) {
            if (ended) return null;
            if (!started || between) {
                const s = openRound();
                if (s) return s;
            }
            // 끊는 자리의 부동소수 여유 — 시각은 0.1 을 거듭 더해 꼬리가 붙는다. 이 값은 틱을 몇 번 도느냐만 정하고 틱 안의 계산에는 안 들어간다
            while (t + TICK <= until + STEP_EPS) {
                t += TICK;
                // 창 만료를 행동 **앞에서** 한 번에 처리한다 — 같은 틱에 만료와 행동이 섞이는 순서를 고정하기 위해서다
                for (const u of [...party, ...units.enemies]) if (u.hp > 0) rt.expire(u, t);
                rules?.beforeTick?.(ruleContext());
                // 장 디버프 — 시기 · 나태는 간격마다 영웅 전원에게 건다 — 창 만료 **뒤** · 중독 틱 **앞** (2026-10-28 · R366 · INTERFACE §5-2) · rng 0
                if (curseAt !== null && t + STEP_EPS >= curseAt) { curseCast(); curseAt += curse.intervalSec; }
                // 조건부 쿨감 [2026-10-05 · 2026-11-12 · R468 죄종 T3 — 나태 라운드 시작 창 · 시기 HP 비교] — 행동 **앞**에서 그 틱의 조건으로 `cdr` 를 되쓴다(시전 순간 `cooldownSec` 이 읽는다). 틱 줄이 없는 유닛은 안 건드린다 · rng 0
                for (const u of [...party, ...units.enemies]) if (u.mtime) u.cdr = u.cdrBase + timeSum(u, 'cooldown_reduction');
                // 중독 틱 — 창 만료 **뒤** · 재생 **앞** (2026-09-28 · R178 · INTERFACE §5-2). 앞 유닛의 틱이 쓰러뜨려도 배열은 그대로 돈다
                for (const u of [...party, ...units.enemies]) if (u.hp > 0) poisonTick(u);
                // 오오라 피해 틱 — 중독 틱 **뒤** · 재생 **앞** (홀리 파이어 · 2026-10-16 · R249 · INTERFACE §5-2). 창이 없으면 누산만 비운다
                for (const u of [...party, ...units.enemies]) if (u.hp > 0) pulseTick(u);
                // 정예 강화(마법 갈래 · R528) — 오오라 피해 **뒤** · 전직 트리 틱 앞: 서리 오라를 맞추고(rng 0) · 주기적 번개(간격마다 **rng 1회** — 적 배열 순 · INTERFACE §5-2)
                /* @include enchant */
                frostSync();
                /* @end */
                mireSync();   // 늪(R533) — 서리 오라 뒤 · rng 0 · 든 유닛이 없으면 아무것도 안 한다
                fieldSync();  // 적진에 깐 창(R550) — 늪 뒤 · 깐 쪽이 닫히거나 쓰러졌으면 상대 편 칩을 걷는다 · rng 0
                /* @include enchant */
                for (const u of units.enemies) if (u.hp > 0 && u.enchant) enchTick(u);
                /* @end */
                // 전직 트리 틱 — 장치 지속 피해 · 자동 시전 · 창 동안의 주기 타격(히드라 · 블리자드 · 썬더 스트라이크) — 오오라 피해 **뒤** · 재생 **앞** (2026-11-13 R471)
                for (const u of [...party, ...units.enemies]) if (u.hp > 0) advTick(u);
                // HP 재생 — 행동 순회 **앞**. 초당 값이라 틱마다 누산하고 1 이상 쌓였을 때만 회복한다
                // (매 틱 소수점을 더하면 타임라인이 흘러넘치고 재생기가 정수 HP 와 어긋난다). rng 를 안 쓴다
                for (const u of [...party, ...units.enemies]) {
                    // 도감 Lv2 HP 재생 — 그 종족이 나온 라운드 동안 파티의 초당 재생에 더한다(R314 · `codexRound`) · 없으면 종전 값
                    //   조건부 HP 재생(나태 · 색욕 T3 · 2026-11-12 · R468)도 같은 자리에 더한다 — `regen` 을 되쓰지 않는다(버프 재계산이 덮는다)
                    const rg = (u.side === 'party' && units.codexRound?.regen ? u.regen + units.codexRound.regen : u.regen) + (u.mtime ? timeSum(u, 'hp_regen') : 0);
                    // 가득 차면 쉰다 — 넘친 회복을 보호막으로 받는 유닛(색욕 T3 ③ · R627)만 가득 차도 돈다(그 틱 전체가 넘친 몫)
                    if (u.hp <= 0 || !(rg > 0) || (u.hp >= u.hpMax && !regenAtFull(u))) continue;
                    // 체력 회복 +%(갑옷 나태 · 2026-09-18)가 재생(바탕값 포함)에 곱한다 — 0 이면 종전과 같은 누산
                    u.regenAcc += (u.recv ? rg * (1 + u.recv) : rg) * TICK;
                    const whole = Math.floor(u.regenAcc);
                    if (whole < 1) continue;
                    u.regenAcc -= whole;
                    healOver(u, whole);   // 색욕 T3 ③ — 재생의 넘친 몫 (R627)
                    const amt = Math.min(whole, u.hpMax - u.hp);
                    if (!(amt > 0)) continue;
                    u.hp += amt;
                    timeline.push({ t: r1(t), e: 'regen', u: u.key, amt, dhp: u.hp });
                }
                // 물약 — 재생 **뒤** · 행동 **앞** (R103 · 위 `drinkPotions`). 물약이 없거나 칸이 빈 런은 안 돈다
                if (potionLeft > 0) drinkPotions();
                if (enemyPot && enemyPot.left > 0) drinkEnemyPotions();   // 결투장 수비 쪽 — 파티 다음 (R460)
                // 거짓 후퇴(작전 카드 · R586) — 도트 · 반사 · 장치 피해로 문턱을 넘은 전열도 행동 **앞**에서 본다(직격은 `strikeOnce` 끝이 이미 봤다) · rng 0
                if (tacOn) { tacRetreat('party'); tacRetreat('enemy'); }
                const combatants = [...party, ...units.enemies];
                const opener = openingTurn && openingActor(combatants);
                let lastEffectEvent = -1;
                if (!opener) openingTurn = null; // 첫 행동을 할 유닛이 없으면(쓰러졌다) 평소대로 잇는다
                for (const u of combatants) {
                    if (u.hp <= 0) continue;
                    if (rules?.skipActor?.(u)) continue;
                    // 기사 돌격의 후열 · 트로이 목마(작전 카드 · R586) — 그 시각까지(그 틱 포함) 게이지 · 칸 충전 · 시전이 선다 = 첫 행동이 그만큼 늦다 · 없으면 `undefined` 라 안 건너뛴다
                    if (u.tacHold + STEP_EPS >= t) continue;
                    // 깊은 잠(나태 T4 ② · R634) — 자는 동안 게이지 · 칸 충전 · 시전이 선다(스킬 쿨은 돈다 — 깨자마자 나간다 · `t4Wake`)
                    if (u.t4Sleep) continue;
                    const waitForTurn = openingTurn && u !== opener;
                    const start = timeline.length;
                    if (u.chan) chanTick(u);
                    else if (u.noBasic) chargeTick(u, waitForTurn);
                    else {
                        u.next -= TICK;
                        if (u.next > STEP_EPS || waitForTurn) continue;
                        u.next = u.period;
                        rt.act(u, t);
                        if (u.steady) u.steady = false;   // 첫 원정의 버티는 몬스터 — 첫 행동을 했다 (R623 · 마법 무기는 위 `chargeTick`)
                        // 첫 원정의 첫 행동 — 그 행동의 첫 사건(스킬이면 `skill` · 기본 공격이면 그 타격)에 표식 · 재생기의 첫 안내 장면 · 박자의 첫 게이지가 읽는다 (ADR-1496)
                        if (openingTurn) {
                            const first = timeline.slice(start).find(ev => (ev.e === 'skill' && ev.u === u.key && !ev.trigger)
                                || (ev.a === u.key && !ev.s && ['hit', 'dodge', 'evade'].includes(ev.e)));
                            if (first) first.openingBasic = true;
                            openingTurn = null;
                        }
                    }
                    if (timeline.length > start) {
                        // Focus playback can pause between two actors at the same timestamp.
                        syncEffects();
                        lastEffectEvent = timeline.length;
                    }
                }
                rules?.afterTick?.(ruleContext());
                if (rules?.afterTick || lastEffectEvent !== timeline.length) syncEffects();
                // 지금 값 — 행동 처리 **뒤** · 전멸 · 클리어 판정 **앞** [2026-10-21 · R305 · INTERFACE §2-6 `stat`]. 지난번에 알린 값과 달라진 줄만 싣는다 —
                //   이벤트를 안 내는 창(무기 옵션 · 겹)과 깎인 방어 · 갈아입기까지 한 자리에서 잡는다. 표시값이라 전투는 안 읽는다 · rng 0
                for (const u of [...party, ...units.enemies]) {
                    if (u.hp <= 0 || !u.shown) continue;
                    const now = liveRows(u);
                    let v = null;
                    for (const k of Object.keys(now)) if (!sameRow(now[k], u.shown[k])) (v ??= {})[k] = now[k];
                    if (!v) continue;
                    u.shown = now;
                    timeline.push({ t: r1(t), e: 'stat', u: u.key, v });
                }
                // 귀환 룰 [개정 2026-09-03 — base_expedition_design §1-1] — **전멸일 때만 돌아온다.**
                // 하나가 쓰러져도 런을 접지 않고 남은 인원으로 계속 간다. 쓰러진 영웅은 `out.downed` 에 실려
                // 그 **출정** 동안 아웃되고(state.js), 마을로 돌아오면 낫는다.
                // ~~전투불능자가 하나라도 나오면 철수~~ 는 폐기 — 그 룰이 편성이 져야 할 무게를 대신 지고 있었다.
                // ⚠ 09-07 로 이것이 **최종형**이다 — 원정은 켜 놓고 자리를 뜨는 것이라 전멸까지 도는 것이 사양이고,
                //    추가 브레이크를 만들지 않는다. **결정은 편성이다** (base_expedition_design §1-1 · DEV_PLAN R42)
                // ⚠ 소환물은 **전멸 판정에서 뺀다** — 얼음 벽이 서 있다고 전투가 안 끝나면 파티가 전멸해도 안 돌아온다
                if (alive(party).filter(u => !u.summon).length === 0) { closeRoundChannels(); finish('wipe'); return summary(false); }
                // 적의 소환 벽도 **클리어 판정에서 뺀다** [2026-09-11 · R79] — 바로 위 전멸 판정과 같은 규칙이다: 행동하지 않는 벽이 서 있다고
                //   라운드가 안 끝나면 안 된다. 벽은 다음 라운드의 적 배열 교체(`units.enemies = sp.list`)로 함께 사라진다
                if (alive(units.enemies).filter(u => !u.summon).length === 0) {
                    closeRoundChannels();                // 정산 · 갈아입기 · 다음 라운드 전에 닫는다
                    out.roundsCleared = round;
                    bank();                              // 이긴 라운드의 몫 — 결과로 옮긴다 (R89)
                    if (round >= rounds) { out.won = true; finish('clear'); return summary(true); }
                    between = true;                  // 다음 라운드는 다음 걸음이 연다 — 그 사이에 정산 · 경계 갈아입기가 끼어든다
                    return summary(true);
                }
                if (rules ? t + STEP_EPS >= (rules.timeoutSec ?? B.battle_timeout_sec) : t >= B.battle_timeout_sec) { finish('timeout'); return summary(false); }
            }
            return null;                             // 라운드 도중에 섰다 — 다음 걸음이 이어 돈다
        }

        /**
         * 라운드 하나를 끝까지 — 이기면 **멈추고** 요약을 낸다. 다음 라운드는 다음 호출이 연다.
         * `advance(Infinity)` 에 경계 갈아입기를 얹은 것이다 — 인자 없이 이어 부르면 `simulate` 와 한 글자도 안 다르다
         * @param updates 둘째 호출부터 — **그 순간의 파티**(`partyUnits` 모양). 바뀐 영웅만 갈아입는다(`refit`) · 안 주면 그대로 잇는다
         */
        function next(updates) {
            if (ended) return null;
            if (started && updates) refit(updates);
            return advance(Infinity);
        }

        /** 지금 시각 · 라운드 · 그 종류 · 라운드 도중인가 — 표시 · 판정용 (R130 · rng 0) */
        const status = () => ({ t: r1(t), round, kind: started ? roundLog?.kind ?? null : null, inRound: inRound() });

        const abort = () => {
            if (ended) return null;
            closeRoundChannels(); finish('retreat');
            return summary(false);
        };
        return { next, advance, refit, restock, status, abort, effectsOf: effectTracker.rows, result: out, get ended() { return ended; } };
    }

    /**
     * 런 하나를 **한 번에 끝까지** — `createRun` 을 끝날 때까지 이어 부른다. 전투 결과만 보는 쪽(단정 · 캘리브레이션)이 쓴다.
     * @returns 결과 + 타임라인 (`createRun` 의 `result` 와 같은 모양)
     */
    function simulate(partyUnits, stageId, rng, level, potions = null, slotMax = B.potion_slot_max, difficulty = null) {
        const run = createRun(partyUnits, stageId, rng, level, potions, slotMax, null, difficulty);
        while (run.next()?.ended === false);
        return run.result;
    }

    // makeEnemy 는 검증(dev/test.js)이 몬스터→유닛 변환 규칙을 직접 볼 수 있도록 함께 내보낸다 — stagePool 과 같은 이유
    // 결투장 단판 — 물약은 `createRun` 과 같은 칸(안 주면 물약 없음 · 2026-10-03) · `enemyPotion` = 수비 쪽 물약(2026-11-13 · R460 — 안 주면 적은 안 마신다)
    // 작전 카드 `tactics` = `{party, enemy}` — 공격 측 = `party` · 수비 팀 = `enemy` (2026-11-26 · R586 · 안 주면 카드 없음 — 종전과 같다)
    function simulateTeams(party, enemies, rng, potions = null, slotMax = B.potion_slot_max, potionHp = null, enemyPotion = null, tactics = null) {
        if (!party.length || !enemies.length) throw new Error('battle: both teams must have units');
        const run = createRun(party, null, rng, 1, potions, slotMax, enemies, null, null, potionHp, null, null, enemyPotion, tactics);
        while (run.next()?.ended === false);
        return { ...run.result, mode: 'arena' };
    }

    /**
     * 탐험 판이 읽는 표 둘 [2026-11-26 · R590 · INTERFACE §2-6] — 상태 불변 · rng 0.
     *   `rarityWeightsOf(grade, diff)` = 그 등급 × 그 단의 몬스터 장비 희귀도 가중치 사본(`gear_rarity.csv` · 위 `gearWeightsOf` 와 같은 행) · 표가 없거나 행이 없으면 null
     *   `timeTargetOf(stage, type)` = 그 칸의 그 종류 라운드 목표 시간(초 · `round_budget.csv:time_target_sec` — 보스는 그 칸의 `boss_grade` 행) · 없으면 0
     */
    const rarityWeightsOf = (grade, diff) => { const w = gearWeightsOf({ grade }, diff); return w ? { ...w } : null; };
    /** 그 단이 여는 희귀도 — 그 단의 모든 등급 행을 칸마다 최댓값으로 묶은 것(0 = 그 단에서 아무 몬스터도 안 입는 희귀도) · 표가 없으면 null */
    const rarityOpenOf = diff => {
        if (!RARITY) return null;
        const d = diffOf(diff)?.id, out = {};
        for (const rows of Object.values(RARITY)) for (const [r, w] of Object.entries(rows?.[d] ?? {})) out[r] = Math.max(out[r] ?? 0, w);
        return out;
    };
    const timeTargetOf = (stage, type) => data.budgets?.[type === 'boss' ? stage?.boss_grade : type]?.time_target_sec ?? 0;
    /**
     * 그 등급 · 그 레벨 몬스터 한 마리의 처치 몫 `{xp, gold, dropChance}` [2026-11-26 · R590 · D2 — 상단 의뢰의 적 영웅 = 그 레벨 정예 한 마리 몫] —
     *   `makeEnemy` 의 처치 XP · 골드와 같은 식(몬스터별 `exp_coef` · 정예 탐욕 칸 · 도감 몫 · 파티 골드 찾기 없이 = 1) · `dropChance` = 판정 확률(`drop_chance_pct × drop_chance_mult`) ·
     *   레벨은 1 ~ 만렙으로 자른다 · 모르는 등급이면 던진다 · rng 0
     */
    function killRewardOf(grade, level) {
        const g = data.grades[grade];
        if (!g) throw new Error(`battle: killRewardOf — 모르는 등급 '${grade}' (INTERFACE §2-6)`);
        const lvl = Math.min(B.hero_level_cap, Math.max(1, Math.round(level)));
        return { xp: MONSTER_XP.get(lvl) * g.exp_mult, gold: Math.round(B.monster_gold_base * B.monster_gold_growth ** (lvl - 1) * g.gold_mult * B.gold_rate), dropChance: B.drop_chance_pct * g.drop_chance_mult };
    }
    return { simulate, createRun, simulateTeams, stagePool, stageElement, stageRounds, skillCarriers, monsterSkillSlots, makeEnemy, monsterGearSpec, rollMonsterDrop, ilvlSpreadOf, ruinsTrapOf, /* @include hell */ debuffOf, /* @end */ rarityWeightsOf, rarityOpenOf, timeTargetOf, killRewardOf };
}

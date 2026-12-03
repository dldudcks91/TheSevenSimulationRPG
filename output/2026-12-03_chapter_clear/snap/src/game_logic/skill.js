/**
 * 스킬 시스템 — 스킬 표 셋(`skill.csv` · `skill_effect.csv` · `skill_status.csv`) 정의의 정규화 · 검증 · 배정 · 발동 선택. **실행은 하지 않는다**(battle.js 의 일).
 *
 * 순수 모듈 — DOM·저장소·시계·Math.random 접근 없음. 정의는 생성자 주입, 시각은 인자(`t`, 초).
 * 이 모듈은 유닛의 HP·버프를 바꾸지 않는다 — 읽기만 한다.
 *
 * **정의는 CSV · 종류는 코드** — `cast`/`effect`/`target`/걸린 효과의 `stat`/`cast_condition` 어휘는 `skill_effects.js`
 *   **등록표의 키**이고 값은 전부 CSV 다. 어휘 배열을 여기 따로 두면 표와 반드시 갈리므로 표를 그대로 읽는다
 *   (종류 하나 = 등록 한 번). 미니 DSL 인터프리터를 두지 않는다 (skill_architecture_survey §8-2 · §8-11).
 *
 * skill_design.md / battle_design.md 확정 규칙:
 *   · **1스킬 = 1직업** (§12 확정 2026-09-08) — 스킬은 직업에 귀속되고 직업 사이에 겹치지 않는다.
 *     ~~고유 풀 = 직업 비종속 균등~~(09-01)과 ~~무기군이 스킬의 종류를 정한다~~(§2-1) 둘 다 폐기됐다.
 *     배정은 **출처 셋이 각각 하나씩** 준다(§2): 고유는 영웅이 태어날 때 제 직업 풀에서 굴린 것(`hero.innate`) ·
 *     **배운 스킬은 스킬북으로 배운 것**(`hero.bookSkill` — 2026-09-29 · R179 · §2-1 · ~~무기 개체가 든 것 `ctx.weaponSkill`~~) · 전직은 배운 전직 스킬(`hero.advanceSkill`).
 *     총 칸 수는 [balance.csv:active_slots] 에서 자른다
 *   · 발동(battle_design §3) — 준비된 것 중 `readyAt` 최소(가장 오래 기다린 것) → 동률이면 **칸 순서**.
 *     차례당 스킬은 하나 · 기본 공격은 스킬 뒤에 이어서 친다(마법 무기 제외 · 2026-10-06 R218 · `skill_runtime.act`)
 *   · 쿨은 실시간 초(battle_design §6) — **전투 시작에 한 바퀴부터 돈다**(2026-11-02 R427 — ~~전투 시작 때 준비 상태로 출발~~ R100 · 파티는 스테이지 안 라운드를 넘어 잇고 적은 등장 라운드부터 · R429 · 동시 준비는 칸 순서 · 원정 도중 새로 생긴 스킬도 쿨 한 바퀴 뒤)
 *   · 발동 조건(§9-3) — 거짓이면 **준비된 것으로 치지 않는다**(쿨은 그대로, 그 차례엔 다른 것이 나간다)
 *   · 태그(skill_design §11) — 어휘·대분류·표시 이름의 SSOT 는 **`skill_tag.csv`**(주입 `tagRows`)다. 직접 적는 것
 *     (`derived=0`)은 최대 2개(`|` 구분)이고 `derived=1` 셋은 `hit` 줄 + 스킬 `target` 에서 **파생**돼 칸을 먹지 않는다.
 *     정의·검증만 여기서 하고 **전투 로직은 태그를 읽지 않는다** — 소비자는 전술카드 조건 · 변형 노드 · 화면
 *
 * ⚠ 아직 미확정이라 이 파일이 임시로 두는 것:
 *   배정 출처: **칸은 출처가 정한다** (§2 — 고유 / 배운 스킬 / 전직).
 *     · 고유 — 영웅이 생성 시 **제 직업 풀**에서 하나를 굴려 온다(hero.rollInnate · §12-1 규칙 1 · 첫 파티는 기본기 풀 — 2026-09-29)
 *     · 배운 스킬 — **스킬북으로 배운 것**(`hero.bookSkill` · source `book`) [2026-09-29 · R179 — ~~무기 개체가 든 스킬 `item.skill` · source `weapon_group`~~ 대체]
 *     · 전직 — 배운 전직 스킬(`hero.advanceSkill` · 2026-09-28 R16) · 몬스터 보스는 `ctx.thirdSkill`
 *   ~~고유와 같은 스킬의 책을 배우면 칸은 둘이고 쿨도 둘이다~~(§12-1 규칙 3 · 2026-09-09 R66) → **2026-10-06 같은 책은 그 스킬의 레벨을 올린다**
 *     (`state.learnBook` · R216 · skill_design §2-3) — 칸이 둘이면 쿨도 둘이라는 전투 규칙 자체는 그대로다.
 *   스킬 레벨 [2026-10-06 · R216] — 인스턴스의 `up`(쌓은 단계)을 `resolve` 가 정의에 얹는다(`skill_effect.csv:level_field` · `level_step`).
 *   **직업 풀 37 이 전부 발행됐다** (2026-09-09 · DEV_PLAN R61) — 다만 다섯은 **근사**다:
 *     오오라(칸 순서 첫 하나를 전투 시작에 자동으로 켠다 — 고르는 화면이 없다) ·
 *     「라운드 종료까지」(창 999초 + 라운드마다 적 배열이 갈리는 것으로 근사) ·
 *     「양 옆의 아군」(`party` 배열의 인접 자리 — 위치 개념은 여전히 미확정) ·
 *     독화살(**도트가 아니라** 원소 추가타 1회 — 틱 피해 채널 미도입) ·
 *     적 공격력 감소(새 채널이 아니라 **음수 버프 창** [사용자 확정 2026-09-09]). 전부 skill_design §7 이 든다.
 *   상태이상 [2026-09-28 · R177 결빙 · R178 화상 · 중독 · 스턴 · battle_design §2-4 ~ §2-7] — `hit` 줄이 상태이상 행을 들면 맞은 대상에게 건다(`x.onHit`).
 *     어느 행이 어느 상태이상인지는 `skill_status.csv:ailment` 칸(`skill_effects.js:AILMENTS` 의 키)이다 — 세기가 다른 행 여럿이 같은 상태이상이다.
 *
 * **표 셋** [2026-09-22 · R136 · PLAN_skill_structure] — 스킬(`skill.csv` · 스킬마다 하나뿐인 것 — 나가는 방식 `cast` · 대상 · 쿨 · 조건 · 표시) ·
 *   하는 일(`skill_effect.csv` · 한 줄에 하나 — `effect` · 배율 · 타수 · 능력치 계수) · 걸린 효과(`skill_status.csv` — `apply` 줄이 거는 창의
 *   능력치 · 값 · 시간 · 원소 · 라운드 경계 규칙). 정의 = 스킬 행 + `effects`(줄 목록 · `seq` 순) · 걸린 효과는 `statuses` 가 따로 든다.
 *   ~~`kind` 한 칸~~ 에 섞여 있던 뜻 둘(「어떻게 나가나」 · 「무엇을 하나」)을 `cast` · `effect` 로 갈랐다.
 *   **한 스킬은 줄을 여럿 가질 수 있다** [2026-09-24 · R151 · PLAN_skill_structure 2단계 — ~~1단계 「정확히 1개」~~] — 줄마다 제 대상(`target` · `-` = 스킬 대상)을 갖는다.
 *   검사 규칙(나가는 방식의 쿨 · 사건 이름 · 하는 일↔대상 · 감쇠를 읽는 대상)은 전부 `skill_effects.js` 의 표에서 온다.
 *   도서관과 설명창은 `previewOf`에 효과 줄 번호를 넘겨 각 줄의 실효값을 읽는다.
 *
 * **스킬 계수 — 능력치가 스킬을 민다** (skill_design §13 확정 2026-09-10 · DEV_PLAN R72):
 *   `skill_effect.csv` 의 스케일링 슬롯 셋(`scaleN_field`·`scaleN_attr`·`scaleN_coef` — **하는 일 줄마다** · 2026-09-22)이 「어느 항을 · 어느 능력치가」를 든다 — `coef` 칸은 안 읽는다(2026-11-30 R622).
 *   계산은 `scaleDef` **한 곳**이다 — 전투(skill_runtime · battle 의 오오라)와 설명창(`previewOf`)이 같은 함수를 읽어 둘이 갈릴 자리가 없다.
 *   · `mult_pct` 는 그 능력치의 데미지 계수(`formula.statCoef`)를 곱한다 (battle_design §9-2 · 2026-09-18)
 *   · 나머지 칸은 그 능력치의 스킬 효과 계수(`formula.skillAttrCoef` — 1점당 [balance.csv:skill_attr_step_pct] 복리)를 값의 **크기**에 곱하고 부호를 지킨다 · 타수는 버림 ·
 *     키운 감쇠는 [balance.csv:skill_decay_cap_pct] 에서 멈춘다 (2026-11-30 R622)
 */

import { ELEMENTS } from './hero.js';
import { createFormula, FIXED_DMG } from './formula.js';
import { cooldownSec } from './skill_runtime.js';
import { enhanceSkillLine, skillTagBonus } from './skill_tags.js';
import {
    CASTS, CAST_IDS, EVENT_IDS, EFFECT_TYPES, TARGETS, ATTACK_TARGETS, HIT_DECAY, PICK_TARGETS, EFFECTS, EFFECT_STATS, CONDITIONS, CONDITION_IDS, AILMENTS, AILMENT_IDS,
} from './skill_effects.js';

/** 준비·만료 판정 허용 오차 — 틱 누산(0.1 씩 더한 t)이 `readyAt` 을 미세하게 밑도는 것을 막는다 (INTERFACE §5-3) */
const EPS = 1e-9;

/* ── 어휘 사전 — 이 밖의 값은 로드 시 throw (D1) ── */
// 스킬은 **직업 · 전직 · 유니크** 셋으로 나뉜다 [사용자 확정 2026-09-09 · skill_design §12].
//   ~~`weapon_group`~~ 은 무기군 고정 폐기(§12-1 규칙 2)로 어휘에서 빠졌다 — 무기는 스킬의 **그릇**이지 출처가 아니다.
//   지금 발행된 행은 전부 `job`(37 중 엔진 어휘로 도는 22) · `advance`·`unique` 는 미발행이다
// `monster` = **몬스터 전용** [2026-09-18 · skill_design §12-9] — 영웅 고유 풀 · 보스 셋째 칸은 전부 `job` 행만 읽어 여기 안 든다 · **스킬북도 안 떨군다**(영웅이 못 배운다 · 2026-09-29 R179)
const OWNER_KINDS = ['job', 'advance', 'unique', 'monster'];
// cast · effect · target · 걸린 효과의 stat · cast_condition 은 skill_effects.js 등록표의 키를 그대로 쓴다 (import 참조)
/**
 * 스킬 태그 — 목록 자체는 `skill_tag.csv`(주입 `tagRows`)가 든다. 여기 남는 것은 **코드가 아는 두 가지**뿐:
 *   `TAG_CATEGORIES` 대분류 4 (skill_design §11) · `DERIVED_TAG_IDS` = `derivedTagsOf` 가 실제로 내는 셋.
 * CSV 의 `derived=1` 집합이 아래 셋과 어긋나면 CSV 가 코드에 없는 태그를 약속하는 것이므로 로드 시 던진다.
 */
const TAG_CATEGORIES = ['damage', 'buff', 'debuff', 'other'];
const DERIVED_TAG_IDS = ['aoe', 'single', 'multihit', 'channel'];
const MAX_TAGS = 2;                   // §11-2 규칙 1 — 세 번째 태그는 변형 노드가 준다
const NONE = '-';                     // CSV 의 "없음" 표기 — 정규화하면 null
/** 걸린 효과의 라운드 경계 규칙 — `keep` 라운드를 넘어 유지 · `close` 라운드가 바뀌면 닫힌다(battle.beginRound · 2026-09-24 R151 · INTERFACE §2-6 「라운드 경계」) */
const ROUND_ENDS = ['keep', 'close'];

/**
 * 스케일링 슬롯이 밀 수 있는 항 — **CSV 컬럼명 → 시전 단위(줄)의 키** (skill_design §13-1 · 2026-09-10). `effect_value`·`duration_sec` 은 `apply` 줄이 거는 걸린 효과의 값 · 시간이다
 *   슬롯의 `field` 에는 컬럼명을 그대로 쓰는 것이 CSV 규약이고, 이 표가 그 컬럼이 정규화된 뒤의 이름을 안다.
 *   `mult_pct` 는 배율(`mult`)에 더하지 않는다 — `flat` 으로 따로 낸다(`scaleDef`). `cool_sec` 은 열지 않았다(§13-1)
 */
const SCALE_FIELDS = {
    mult_pct: 'mult', hits: 'hits', effect_value: 'value', duration_sec: 'dur',
    decay_pct: 'decay', proc_chance_pct: 'procChance', proc_mult_pct: 'procMult',
};
const SCALE_FIELD_IDS = Object.keys(SCALE_FIELDS);
/**
 * 스킬 레벨이 밀 수 있는 칸 [2026-10-06 · R216 · skill_design §2-3] — `skill_effect.csv:level_field` 의 어휘. 슬롯이 미는 항 + 스킬의 쿨(`cool_sec` — 첫 줄만 적는다).
 *   레벨은 **그 스킬의 숫자 하나**를 올린다 — 스킬마다 레벨 줄은 많아야 하나다
 *   `hit_value` · `hit_duration_sec` [2026-10-29 · R385] — 창이 맞은 대상에게 **거는 상태이상**(`skill_status.csv:hit_status`)의 값 · 시간 — 레벨만 민다(슬롯은 없다).
 *   이그나이트(화상 세기) · 딥 프리즈(스턴 시간)가 쓴다
 */
const LEVEL_FIELDS = [...SCALE_FIELD_IDS, 'cool_sec', 'hit_value', 'hit_duration_sec'];
/** 미리보기 `amount` 의 밑수 — **하는 일**로 가른다: 때린다는 공격력 · 회복은 마법 공격력 · 소환 · 자기 회복(리커버리 · 2026-10-16)은 시전자 최대 HP (battle_design §9-2 · skill_design §12-6) */
const AMOUNT_BASIS = { hit: 'atk', heal: 'matk', mend: 'hpMax', summon: 'hpMax', fixed: 'atk', cleanse: 'matk' };   // fixed(자폭)의 밑수도 공격력이다 — 단 범위를 굴리지 않고 중앙값을 쓴다 (아래 previewOf · skill_effects EFFECT_TYPES.fixed · 2026-09-21)
/** 밑수의 양끝 — 공격 · 회복은 범위(`atkMin`~`atkMax` · `matkMin`~`matkMax` · R90), 벽은 한 점(`hpMax`) */
/** 창을 거는 나가는 방식(차례 · 자동 · 쌓인 칸) · 상시로 거는 방식(오오라 · 늘 켜짐) [2026-11-13 · R471] — 걸린 효과의 시간 · 대상 검사가 이 둘로 갈린다 */
const WINDOWED = d => d.cast === 'turn' || d.cast === 'auto' || d.cast === 'spend';
const STANDING = d => d.cast === 'aura' || d.cast === 'passive';
const basisEnds = (basis, ctx) => (basis === 'hpMax' ? [ctx.hpMax, ctx.hpMax] : [ctx[`${basis}Min`], ctx[`${basis}Max`]]);

/**
 * @param {object} data
 *   balance — balance.csv 를 {key: value} 로 눕힌 것. `active_slots` 를 읽는다 — 칸 수 상한 · `skill_decay_cap_pct` — 슬롯이 민 감쇠의 상한
 *             (스킬 계수 자체는 전부 skill.csv 행에 있다)
 *   rows    — skill.csv 파싱 행 배열 (csv.js:parseCsv 결과) — 스킬마다 하나뿐인 것
 *   effectRows — skill_effect.csv 파싱 행 — 스킬이 하는 일(한 줄에 하나 · `seq` 순) [2026-09-22 · R136]
 *   statusRows — skill_status.csv 파싱 행 — 걸린 효과(`apply` 줄이 거는 창) [2026-09-22 · R136]
 *   tagRows — skill_tag.csv 파싱 행 배열. 태그 어휘의 SSOT — 비면 던진다(태그 없는 스킬 시스템은 없다)
 *   attributes — hero_attribute.csv 로드 결과 [{id}] — 스케일링 슬롯 `attr` 의 어휘 (2026-09-10).
 *                비어 있는데 슬롯을 채운 행이 있으면 던진다(검증할 어휘가 없으면 오타가 조용히 0 으로 샌다)
 */
export function createSkillSystem(data) {
    const B = data.balance;
    const F = createFormula(B);      // 실효 쿨 — 화면·검증이 같은 함수를 읽게 한다 (item.js 와 같은 규칙)
    const rows = data.rows ?? [];
    const effectRows = data.effectRows ?? [];
    const statusRows = data.statusRows ?? [];
    const dash = v => (v === NONE || v === '' || v === undefined || v === null ? null : v);
    const attrIds = (data.attributes ?? []).map(a => a.id);   // 스케일링 슬롯 attr 의 어휘 — hero_attribute.csv (2026-09-10)

    /* ── 태그 어휘 — `skill_tag.csv` 가 SSOT (skill_design §11) ── */
    const tagRows = data.tagRows ?? [];
    if (tagRows.length === 0) throw new Error('skill_tag: 행이 없다 — 태그 어휘의 SSOT 가 비면 tags 검증이 통과만 한다');
    const TAGS = [];                  // `tags` 칸에 직접 적는 것 (derived=0)
    const DERIVED_TAGS = [];          // target·hits 가 내는 것 (derived=1) — 적으면 두 곳 관리다 (§11-2 규칙 2)
    const seenTag = {};
    for (const r of tagRows) {
        const badTag = why => { throw new Error(`skill_tag: ${r.tag_id} — ${why}`); };
        if (!r.tag_id) throw new Error('skill_tag: tag_id 가 없는 행이 있다');
        if (seenTag[r.tag_id]) badTag('tag_id 중복');
        seenTag[r.tag_id] = true;
        if (!TAG_CATEGORIES.includes(r.category)) badTag(`category '${r.category}'`);
        if (r.derived !== 0 && r.derived !== 1) badTag(`derived '${r.derived}' — 0 또는 1`);
        (r.derived === 1 ? DERIVED_TAGS : TAGS).push(r.tag_id);
    }
    // 파생 집합은 `derivedTagsOf` 가 내는 셋과 **정확히** 같아야 한다 — 어긋나면 CSV 가 없는 태그를 약속한다
    if (DERIVED_TAGS.slice().sort().join('|') !== DERIVED_TAG_IDS.slice().sort().join('|'))
        throw new Error(`skill_tag: derived=1 이 [${DERIVED_TAGS}] 인데 derivedTagsOf 는 [${DERIVED_TAG_IDS}] 를 낸다`);

    /** 스케일링 슬롯 원시 셋 — `scale1_*` 부터 컬럼이 있는 데까지 (skill_design §13-1). 빈 슬롯(`-`)도 든다 */
    const slotsOf = row => {
        const out = [];
        for (let n = 1; row[`scale${n}_field`] !== undefined; n++)
            out.push({ n, field: row[`scale${n}_field`], attr: row[`scale${n}_attr`], coef: row[`scale${n}_coef`] });
        return out;
    };
    /** 그 줄의 대상 — 줄의 `target`, `-` 면 스킬의 `target` (2026-09-24 · R151 · PLAN_skill_structure S3) */
    const lineTarget = (d, e) => e.target ?? d.target;
    /** 감쇠를 쓰는 줄인가 — **`hit` 줄이고 그 대상이 `HIT_DECAY` 에 있다**(연쇄 · 최고 방어 다단 · 광역 약화 — 적에게 거는 광역 창은 아니다 · 2026-09-10).
     *  어느 대상이 감쇠를 읽는지는 등록표가 든다 (2026-09-24 · R151 — ~~여기 대상 이름을 적었다~~) */
    const usesDecayOf = (target, e) => e.effect === 'hit' && target in HIT_DECAY;
    /** 그 줄에 그 항이 있는가 — 없는 항을 미는 슬롯은 조용히 무시되므로 로드에서 막는다 (§13-1).
     *  `effect_value` · `duration_sec` 은 `apply` 줄이 거는 걸린 효과의 값 · 시간이다 — 시간은 창을 거는 쪽(`turn`)만 있다(오오라는 상시) */
    const slotFits = (d, e, field) => ({
        mult_pct: e.effect === 'hit' || e.effect === 'heal' || e.effect === 'mend' || e.effect === 'summon' || e.effect === 'cleanse' || e.effect === 'revive',   // 일으키기 = 일어날 때 HP 비율 (2026-11-14 R471)
        hits: e.effect === 'hit',
        // 걸린 효과의 값 · 시간 — `apply` 줄, 그리고 **걸린 효과를 든 `hit` 줄**(맞은 대상에게 거는 결빙 · 2026-09-28 R177)
        effect_value: e.effect === 'apply' || (e.effect === 'hit' && e.status !== null),
        duration_sec: (e.effect === 'apply' && WINDOWED(d)) || (e.effect === 'hit' && e.status !== null),
        decay_pct: usesDecayOf(lineTarget(d, e), e),
        proc_chance_pct: e.effect === 'hit' && e.procChance > 0,
        proc_mult_pct: e.effect === 'hit' && e.procChance > 0,
        // 창이 거는 상태이상의 값 · 시간 — 거는 상태이상(`hit_status`)을 든 걸린 효과의 `apply` 줄만 (2026-10-29 · R385 · 레벨 전용)
        hit_value: e.effect === 'apply' && e.status !== null && statuses[e.status]?.hitStatus != null,
        hit_duration_sec: e.effect === 'apply' && e.status !== null && statuses[e.status]?.hitStatus != null,
    })[field] === true;

    /** 정의 1행 정규화(`skill.csv` — 스킬마다 하나뿐인 것) — %·배율은 CSV 의 **비율** 그대로(2026-09-17 R111 · 310% = 3.1), 없음은 null */
    const normalize = row => ({
        id: row.skill_id,
        ownerKind: row.owner_kind,
        ownerId: row.owner_id,
        // 나가는 방식 — turn(차례) · aura(상시) · event(사건이 부른다) (2026-09-22 · 옛 kind 의 절반)
        cast: row.cast,
        target: row.target,
        cool: row.cool_sec,
        cond: dash(row.cast_condition),
        condValue: row.cond_value,
        tags: dash(row.tags) === null ? [] : String(row.tags).split('|').map(v => v.trim()).filter(Boolean),
        priority: row.priority,
        name: { ko: row.name_kr, en: row.name_en, zh: row.name_zh },
        // 화면이 읽는 것 — 아이콘·설명도 CSV 가 SSOT 다 (2026-09-01 `mock.js:SKILL_DISPLAY` 폐지)
        icon: String(row.icon ?? ''),
        desc: { ko: row.desc_kr, en: row.desc_en, zh: row.desc_zh },
        // 고유 스킬 후보 풀에 들어가는가 (hero.rollInnate 가 받는 목록 · §9-0). `note` 는 설계 노트라 화면에 안 나간다
        innatePool: row.innate_pool === 1,
        // 목걸이 발동 스킬 후보인가 [2026-09-21 · R127 · item_design §1 「목걸이 베이스 옵션」] — 확률로 나가도 이득만 되는 것(피해 · 회복 · 함성류)만 1
        // 시작 무기 스킬 후보인가 [2026-09-27 사용자 지시 · hero_design §1] — 새 게임 · 선술집 영웅의 첫 무기가 직업 기본기를 담게
        starterPool: row.starter_pool === 1,
        // 갑옷 특정 스킬 +n 후보인가 — 방어 관련 기본 스킬 [2026-10-08 · R225 · item_design §1 「10-07 옵션 개정」] — 풀은 `item.js` 가 갑옷군 직업으로 좁힌다
        armorPool: row.armor_pool === 1,
        // 버프 풀 — 투구 특정 스킬 +n 후보 [2026-10-21 · R299 · skill_design §11-5] — 다른 아군에게 거는 것 · 자기 공격 강화 · 회복. 직업 · 갈래를 안 가린다
        buffPool: row.buff_pool === 1,
        // 직업 스킬의 티어 1 · 2 · 3 [2026-10-02 · skill_design §12-10] — 표시 전용(도감) · 직업 밖은 `-` → null
        tier: dash(row.tier ?? '-'),
        // HP 소모 — 차례에 쓸 때 **지금 HP 의 이 비율**을 낸다(내림 · 쓰러지지 않는다) [2026-10-24 · R355 · skill_design §12-4 차지] · 0 = 없음
        hpCost: row.hp_cost_pct ?? 0,
        // 모으는 시간(초) — 모으기(`cast = channel_charge`)만 양수 · 그 밖은 `-` → null [2026-10-28 · R371 · skill_design §12-3 「모으는 시간은 스킬마다」] · 칸이 없는 표(옛 테스트 표)는 `-` 로 읽는다
        chargeSec: dash(row.charge_sec ?? '-'),
        note: row.note,
        // 하는 일 줄 — `skill_effect.csv` 를 아래에서 붙인다(`seq` 순)
        effects: [],
    });

    /** 하는 일 1줄 정규화(`skill_effect.csv`) — 슬롯은 줄에 붙는다(그 줄의 값을 민다 · 2026-09-22 S5) */
    const normalizeLine = row => ({
        seq: row.seq,
        effect: row.effect,
        // 그 줄의 대상 — `-` 면 null = 스킬의 `target` (2026-09-24 · R151 · 결투 둘째 줄 = `self`)
        target: dash(row.target),
        hits: row.hits,
        mult: row.mult_pct,
        decay: row.decay_pct,
        // 확률로 터지는 추가 피해 — 확률 · 배수 둘 다 비율 (battle_design §9-2 · 2026-09-10). 확률이 0 이면 없다
        procChance: row.proc_chance_pct,
        procMult: row.proc_mult_pct,
        element: dash(row.element),
        // 거는 걸린 효과 id — `apply` 줄(고른 대상에게) · `hit` 줄(맞은 대상에게 — 결빙 · 2026-09-28 R177)
        status: dash(row.status),
        // 스케일링 슬롯 — **채운 것만** `{field, attr, coef}` (skill_design §13-1). `-` 슬롯은 빠진다
        scales: slotsOf(row).filter(s => s.field !== NONE).map(({ field, attr, coef }) => ({ field, attr, coef })),
        // 스킬 레벨 줄 [2026-10-06 · R216 · skill_design §2-3] — 레벨이 올리는 칸과 한 단계(부호가 방향 — 체인 라이트닝은 음수라 덜 약해진다). `-` 면 null
        levelField: dash(row.level_field),
        levelStep: dash(row.level_step),
        // 둘째 레벨 칸 [2026-10-28 · R374] — 한 줄이 두 숫자를 같이 올린다(러시 = 타수 + 한 타 배율). 칸이 없는 표(옛 테스트 표)는 `-` 로 읽는다
        levelField2: dash(row.level_field2 ?? '-'),
        levelStep2: dash(row.level_step2 ?? '-'),
    });

    /** 걸린 효과 1행 정규화(`skill_status.csv`) — 값은 비율 그대로 · 시간 0 = 상시(오오라가 거는 것) */
    const normalizeStatus = row => ({
        id: row.status_id,
        stat: row.stat,
        value: row.value,
        dur: row.duration_sec,
        element: dash(row.element),
        // 라운드 경계 — `close` 창은 라운드가 바뀌면 닫힌다 (2026-09-24 · R151 · 결투의 시전자 창)
        roundEnd: row.round_end,
        // 상태이상의 종류 — `ailment` 칸(`AILMENTS` 의 키) · `-` 면 null. 세기가 다른 행 여럿이 같은 상태이상일 수 있다
        //   (2026-09-28 · R178 · battle_design §2-4 — ~~R177 의 「id 가 `AILMENTS` 의 키면 상태이상」~~)
        ailment: dash(row.ailment ?? '-'),
        // 창 동안 그 원소 스킬 타격에 거는 상태이상 행 — `imbue` 창만 든다(이그나이트 · 딥 프리즈 · 서지 · 2026-10-16 R250) · `-` 면 null
        hitStatus: dash(row.hit_status ?? '-'),
        note: row.note,
    });

    /** 걸린 효과 검증 — 어휘 · 숫자. 누가 거는지는 스킬 쪽 검증이 본다 */
    function validateStatus(st) {
        const bad = why => { throw new Error(`skill_status: ${st.id} — ${why}`); };
        if (!st.id) bad('status_id 가 없다');
        if (!EFFECT_STATS.includes(st.stat)) bad(`stat '${st.stat}'`);
        if (typeof st.value !== 'number' || !Number.isFinite(st.value)) bad(`value '${st.value}' — 숫자`);
        if (typeof st.dur !== 'number' || !(st.dur >= 0)) bad(`duration_sec '${st.dur}' — 0 이상의 숫자(0 = 상시)`);
        if (st.element !== null && !ELEMENTS.includes(st.element)) bad(`element '${st.element}'`);
        if (!ROUND_ENDS.includes(st.roundEnd)) bad(`round_end '${st.roundEnd}' — ${ROUND_ENDS.join('·')}`);
        // 상태이상 [2026-09-28 · R178] — 어휘 · 전용 능력치의 짝(화상 행은 `burn` · `burn` 은 화상 행만)
        if (st.ailment !== null && !AILMENT_IDS.includes(st.ailment)) bad(`ailment '${st.ailment}' — ${AILMENT_IDS.join('·')}`);
        for (const id of AILMENT_IDS) {
            const own = AILMENTS[id].stat;
            if (own && (st.stat === own) !== (st.ailment === id)) bad(`stat '${st.stat}' · ailment '${st.ailment}' — ${id} 행은 stat ${own} 이고 ${own} 은 ${id} 행만 쓴다`);
        }
        // 결투 — value 는 **시전자가 받는 피해 감소(비율)** 다 (skill_design §13-5 · 2026-09-10). 음수면 받는 피해가 는다.
        //   실제 감소는 결투의 둘째 줄(`dr_pct`)이 걸고 이 값은 `buff` 이벤트 `v` · 설명창 문장이 읽는다 (2026-09-24 · R151)
        if (st.stat === 'duel' && !(st.value >= 0)) bad(`duel 인데 value ${st.value} — 시전자 피해 감소라 0 이상`);
        // 원소 부여 상태이상 [2026-10-16 · R250] — `imbue` 는 원소 · 거는 행이 둘 다 있고 값은 거는 확률(0 초과 1 이하) · 그 밖의 행은 `hit_status` 를 안 쓴다.
        //   가리킨 행이 상태이상인지는 표가 다 선 뒤에 본다(아래)
        //   **`shatter`**(딥 프리즈 — 이미 결빙된 적을 그 원소로 다시 맞히면 · 2026-10-29 · R385)도 같은 모양 · **`onhit_element`**(덤 — 콜드 애로우의 결빙)는
        //   거는 행을 들 수 있다(값은 추가타 배율이라 확률 검사 없음 · 2026-10-29 · R383)
        if (st.stat === 'imbue' || st.stat === 'shatter') {
            if (st.element === null || st.hitStatus === null) bad(`${st.stat} 인데 element '${st.element}' · hit_status '${st.hitStatus}' — 둘 다 있어야 한다`);
            if (!(st.value > 0 && st.value <= 1)) bad(`${st.stat} 인데 value ${st.value} — 거는 확률 0 초과 1 이하`);
        } else if (st.hitStatus !== null && st.stat !== 'onhit_element') {
            bad(`hit_status '${st.hitStatus}' — imbue · shatter · onhit_element 행만 쓴다`);
        }
        // 이베이드 — 값은 피하는 횟수(반올림해 1 이상)
        if (st.stat === 'evade' && !(st.value >= 0.5)) bad(`evade 인데 value ${st.value} — 피하는 횟수라 반올림해 1 이상`);
        // 장 보스 고유 넷 [2026-10-29 · R380] — 메이든 = 되돌리는 몫(0 초과) · 변신 = 맞힐 때마다 늘어나는 초(0 = 안 늘어난다) · 파리 떼 = 마리 몫(0 초과 1 이하) · 둘 다 시간이 있어야 한다
        if (st.stat === 'maiden' && !(st.value > 0)) bad(`maiden 인데 value ${st.value} — 되돌리는 몫이라 0 초과`);
        if (st.stat === 'transform' && !(st.value >= 0 && st.dur > 0)) bad(`transform 인데 value ${st.value} · duration_sec ${st.dur} — 늘어나는 초 0 이상 · 시작 길이 0 초과`);
        if (st.stat === 'swarm' && !(st.value > 0 && st.value <= 1 && st.dur > 0)) bad(`swarm 인데 value ${st.value} · duration_sec ${st.dur} — 마리 몫 0 초과 1 이하 · 창이 있어야 뭉친다`);
        // 늪 [2026-11-17 · R533] — 값 = 상대 편이 느려지는 몫(0 초과) · 늘 켜진 오오라라 시간이 없다(음수 창은 battle.js 가 건다)
        if (st.stat === 'mire' && !(st.value > 0 && !(st.dur > 0))) bad(`mire 인데 value ${st.value} · duration_sec ${st.dur} — 느려지는 몫 0 초과 · 오오라라 시간 없음`);
    }

    /**
     * 로드 시 전수 검증 — 어휘 밖 값·종류별 필수값·출처 안 priority 중복은 데이터 오류라 즉시 던진다 (§9-5).
     * @param row 원시 행 — 정규화가 삼켜 버리는 값(`innate_pool` 의 0/1 여부)을 여기서 본다
     * @param lineRows 그 스킬의 하는 일 원시 행(`seq` 순) — 슬롯 원시값을 줄 검증이 본다
     */
    function validate(d, row, lineRows) {
        const bad = why => { throw new Error(`skill: ${d.id} — ${why}`); };
        if (!d.id) bad('skill_id 가 없다');
        if (!OWNER_KINDS.includes(d.ownerKind)) bad(`owner_kind '${d.ownerKind}'`);
        if (d.ownerId === '' || d.ownerId === undefined || d.ownerId === null) bad('owner_id 가 없다');
        if (!CAST_IDS.includes(d.cast)) bad(`cast '${d.cast}'`);
        if (!TARGETS.includes(d.target)) bad(`target '${d.target}'`);
        // 조건 — **사건 스킬은 사건 이름**(`EVENT_TRIGGERS`) · 나머지는 발동 조건(`CONDITIONS`) [2026-09-24 · R151 — 두 어휘가 갈렸다 · ~~`on_death` 「늘 거짓」 조건~~]
        if (d.cast === 'event') {
            // 사건이 부르는 스킬 [2026-09-21 · battle_design §9-6 · skill_design §12-9] — 차례로 나가지 않는다(`CASTS.event.picked` 거짓).
            //   쏘는 쪽은 그 사건이 나는 자리다 — `on_death` = battle.js `downed` 끝의 `rt.fire`
            if (d.cond === null) bad('event 인데 cast_condition 이 없다 — 어느 사건이 부르는지가 행에 있어야 한다');
            if (!EVENT_IDS.includes(d.cond)) bad(`event 인데 cast_condition '${d.cond}' — 사건 어휘 ${EVENT_IDS.join('·')}`);
        } else if (d.cond !== null && !CONDITION_IDS.includes(d.cond)) {
            bad(`cast_condition '${d.cond}'`);
        }
        // 쿨 — **나가는 방식이 정한다**(`CASTS[cast].cooled`): 차례 스킬은 양수라야 예산 자가 서고, 오오라(상시 · §1-5) · 사건(2026-09-21)은 0 이다
        if (CASTS[d.cast].cooled) {
            if (!(d.cool > 0)) bad(`cool_sec ${d.cool}`);
        } else if (d.cool !== 0) {
            bad(`${d.cast} 인데 cool_sec ${d.cool} — 쿨이 없다`);
        }
        // 정신 집중 [2026-10-22 · R318 · battle_design §3-2] — 하는 일은 **`hit` 줄 하나**다. 그 타수가 방 수라(차례마다 한 방) 줄이 둘이면 무엇을 되풀이할지가 갈린다
        if (CASTS[d.cast].chan && (d.effects.length !== 1 || d.effects[0].effect !== 'hit')) bad('channel 인데 하는 일이 hit 줄 하나가 아니다 — 그 타수가 방 수다');
        // 모으기 [2026-10-26 · R358] — 모으는 시간은 그 스킬의 `charge_sec`(2026-10-28 R371 — 스킬마다)이 들고 치는 것은 한 발이다 — 타수가 1 이 아니면 뜻이 둘로 갈린다
        if (CASTS[d.cast].burst && d.effects[0].hits !== 1) bad(`${d.cast} 인데 hit 줄 타수 ${d.effects[0].hits} — 모으기는 한 발(타수 1)`);
        //   모으는 시간은 모으기만 든다 — 다른 방식에 적으면 읽는 곳이 없어 조용히 버려진다
        if (CASTS[d.cast].burst ? !(d.chargeSec > 0) : d.chargeSec !== null) bad(`${d.cast} 인데 charge_sec '${d.chargeSec ?? '-'}' — 모으기는 양수 · 그 밖은 -`);
        // 하는 일 — **줄 1개 이상**이고 seq 는 1 부터 빈틈없이 (표 사이 검사 ① · 2026-09-24 R151 — ~~1단계는 정확히 한 줄~~)
        if (d.effects.length === 0) bad('하는 일 줄이 없다 — skill_effect.csv 에 줄이 있어야 한다');
        d.effects.forEach((e, i) => {
            if (e.seq !== i + 1) bad(`하는 일 seq ${d.effects.map(x => x.seq).join('·')} — 1 부터 빈틈없이`);
            validateLine(d, e, lineRows[i]);
        });
        // 조건값은 조건이 있을 때만 — ally_hp_below 는 HP 비율이라 0 초과 1 이하다
        if (d.cond === 'ally_hp_below') {
            if (!(d.condValue > 0 && d.condValue <= 1)) bad(`ally_hp_below 인데 cond_value ${d.condValue} — 비율 0 초과 1 이하`);
        } else if (d.condValue !== 0) {
            bad(`cond_value 는 ally_hp_below 만 쓴다 (${d.condValue})`);
        }
        if (d.tags.length > MAX_TAGS) bad(`tags ${d.tags.length}개 — 최대 ${MAX_TAGS} (§11-2 규칙 1)`);
        if (new Set(d.tags).size !== d.tags.length) bad(`tags 중복 '${d.tags.join('|')}'`);
        for (const tg of d.tags) {
            if (DERIVED_TAGS.includes(tg)) bad(`'${tg}' 는 target·hits 에서 파생된다 — tags 에 적지 않는다 (§11-2 규칙 2)`);
            if (!TAGS.includes(tg)) bad(`tag '${tg}'`);
        }
        // 표시 컬럼 — 화면은 이제 CSV 만 읽으므로 비면 빈 칸·빈 툴팁이 그대로 그려진다 (mock 표시 사전 폐지)
        if (row.innate_pool !== 0 && row.innate_pool !== 1) bad(`innate_pool ${row.innate_pool} — 0 또는 1`);
        // 몬스터 전용은 영웅 고유 풀에 들지 않는다 — 풀은 `job` 행만 읽지만 칸이 1 이면 뜻이 두 곳에서 갈린다 (§12-9)
        if (d.ownerKind === 'monster' && row.innate_pool !== 0) bad(`owner_kind monster 인데 innate_pool ${row.innate_pool} — 몬스터 전용은 0`);
        // 목걸이 발동 후보 [2026-09-21 · R127] — 0/1 · 몬스터 전용은 0 · **차례 밖에서 나가면 뜻이 없는 것**(오오라 · 사건 · 소환 · 불러내기)은 0

        // 불러내기는 영웅이 손에 넣지 않는다 [2026-10-16 · R258] — 무리(`band`)는 편성만 만들어 영웅이 들면 안 나간다(고블린 일꾼은 GAME_DESIGN §10).
        //   고유 · 기본 책을 막는다 · 목걸이는 바로 위 검사 · 책 · 도안은 `bookable` 이 막는다
        if (d.effects.some(e => e.effect === 'call') && (row.innate_pool !== 0 || row.starter_pool !== 0))
            bad(`불러내기인데 innate_pool ${row.innate_pool} · starter_pool ${row.starter_pool} — 영웅은 무리가 없어 안 나간다 · 둘 다 0`);
        // 직업 기본기 [2026-09-27 · 2026-09-29 R179] — **지금 게임 로직이 읽는 곳이 없다**(이 검사뿐) · ~~상단이 안 파는 책~~(2026-10-22 R310 — 상단 후보는 1티어 · `state.js:shopBookPool`) · ~~첫 파티의 고유~~(2026-10-16 R271 — 첫 파티는 직업 풀의 1티어 · `ui/data.js:starterSkills`) · ~~도서관 기본 책~~(10-12 R241 — 책 제작은 2026-11-15 R504 퇴역) · ~~시작 무기 스킬~~ — 0/1 · 직업 스킬만
        if (row.starter_pool !== 0 && row.starter_pool !== 1) bad(`starter_pool ${row.starter_pool} — 0 또는 1`);
        if (row.starter_pool === 1 && d.ownerKind !== 'job') bad(`starter_pool 1 인데 owner_kind ${d.ownerKind} — 직업 기본기는 직업 스킬만`);
        // 갑옷 특정 스킬 +n 후보 [2026-10-08 · R225] — 0/1 · **기본 스킬(직업 스킬)만** — 풀은 직업 스킬만 읽어 다른 행의 1 은 조용히 버려진다
        if (row.armor_pool !== 0 && row.armor_pool !== 1) bad(`armor_pool ${row.armor_pool} — 0 또는 1`);
        if (row.armor_pool === 1 && d.ownerKind !== 'job') bad(`armor_pool 1 인데 owner_kind ${d.ownerKind} — 특정 스킬 +n 은 기본 스킬만`);
        // 투구 특정 스킬 +n 후보(버프 풀) [2026-10-21 · R299] — 같은 규칙 · 0/1 · 기본 스킬만
        if (row.buff_pool !== 0 && row.buff_pool !== 1) bad(`buff_pool ${row.buff_pool} — 0 또는 1`);
        if (row.buff_pool === 1 && d.ownerKind !== 'job') bad(`buff_pool 1 인데 owner_kind ${d.ownerKind} — 특정 스킬 +n 은 기본 스킬만`);
        // 티어 [2026-10-02 · skill_design §12-10 · 두 층 2026-10-15 — 3티어 없음] — 직업 스킬은 1 · 2, 그 밖은 `-`
        if (d.ownerKind === 'job' ? ![1, 2].includes(d.tier) : d.tier !== null) bad(`tier '${row.tier}' — 직업 스킬은 1 · 2, 그 밖은 -`);
        // HP 소모 [2026-10-24 · R355] — 비율 0 이상 1 미만 · **차례 스킬만**(내는 자리가 `skill_runtime.act` 다 — 오오라 · 사건 · 정신 집중은 안 낸다)
        if (!(d.hpCost >= 0 && d.hpCost < 1)) bad(`hp_cost_pct ${d.hpCost} — 비율 0 이상 1 미만`);
        if (d.hpCost > 0 && d.cast !== 'turn') bad(`hp_cost_pct ${d.hpCost} 인데 cast ${d.cast} — HP 소모는 차례 스킬만`);
        if (d.icon === '') bad('icon 이 비었다');
        if (!d.desc.ko || !d.desc.en) bad('desc_kr·desc_en 이 비었다');
        // 설명은 **문장의 틀**이다 [2026-10-21 · ADR-0679] — `{자리}` 를 화면이 그 스킬의 수로 채운다(`tip.js:descSlots`). 그 스킬에 없는 수를 부르면
        //   빈 자리가 화면에 새므로 던진다 · 두 언어는 같은 자리를 부른다(한쪽만 수를 빠뜨리지 않게) · 차례 스킬은 쿨을, 수량을 내는 스킬은 그 수량을 말한다
        const used = s => [...new Set([...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]))].sort();
        const ko = used(d.desc.ko), en = used(d.desc.en);
        if (ko.join() !== en.join()) bad(`desc_kr 자리 {${ko}} ≠ desc_en 자리 {${en}}`);
        const e0 = d.effects[0], st0 = statuses[e0.status] ?? null;
        const slotHas = {
            n: CASTS[d.cast].cooled,                                   // 표기 쿨
            d: AMOUNT_BASIS[e0.effect] !== undefined && e0.mult > 0,   // 수량 구절(피해 · 회복량 · 벽 HP)
            h: e0.effect === 'hit',                                    // 타수
            k: e0.effect === 'hit',                                    // 감쇠
            s: st0 !== null,                                           // 거는 걸린 효과의 시간
            v: st0 !== null,                                           // 그 값
            v2: d.effects.slice(1).some(x => x.effect === 'apply'),    // 둘째 걸린 효과의 값
            m: st0?.stat === 'frenzy',                                 // 겹 상한
            t: st0?.stat === 'pulse',                                  // 오오라 피해 간격
            i: d.cast === 'channel_tick',                              // 계속 닳기의 방 사이 간격 [balance.csv:channel_tick_sec] (2026-10-22 · 끊어 치기 · 모으기는 같은 초 시계라도 아니다 — R358 · R392)
            p: d.hpCost > 0,                                           // HP 소모 비율 (2026-10-24 · R355)
            f: st0?.stat === 'swarm',                                  // 파리 수 [balance.csv:swarm_fly_count] (스웜 · 2026-10-29 R380)
            r: e0.effect === 'revive',                                 // 일어날 때 HP 비율 (리저렉션 · 2026-11-14 R471)
        };
        for (const k of ko) if (!slotHas[k]) bad(`desc 자리 {${k}} — ${k in slotHas ? '이 스킬엔 그 수가 없다' : `모르는 자리(${Object.keys(slotHas).join('·')})`}`);
        for (const k of ['n', 'd']) if (slotHas[k] && !ko.includes(k)) bad(`desc 에 {${k}} 가 없다 — ${k === 'n' ? '쿨' : '수량'}은 문장이 말한다`);
    }

    /**
     * 하는 일 1줄 검증 — **나가는 방식 × 하는 일** 조합으로 옛 `kind` 규칙을 그대로 옮겼다 (2026-09-22 · R136).
     *   옛 kind 일곱 = attack(turn·hit) · heal(turn·heal) · buff(turn·apply) · aura(aura·apply) · summon(turn·summon) · call(turn·call) · indirect(event·fixed)
     * @param d 스킬 정의(대상 · 나가는 방식 · 출처 · 조건을 본다) · @param e 줄 · @param row 줄의 원시 행(슬롯)
     */
    function validateLine(d, e, row) {
        const bad = why => { throw new Error(`skill_effect: ${d.id}#${e.seq} — ${why}`); };
        const type = EFFECT_TYPES[e.effect];
        if (!type) bad(`effect '${e.effect}'`);
        // 나가는 방식 ↔ 하는 일 — 싣는 방식은 등록표가 든다(hit·heal·summon·call = turn · apply = turn·aura · fixed = event)
        if (!type.casts.includes(d.cast)) bad(`cast '${d.cast}' 스킬은 '${e.effect}' 를 못 한다 — ${type.casts.join('·')} 만`);
        // 원소 칸 — 원소 넷 또는 **고정 피해**(`fixed` · 타격 줄만 · 사제 직격 — 2026-10-06 R221 · battle_design §9)
        if (e.element === FIXED_DMG ? e.effect !== 'hit' : e.element !== null && !ELEMENTS.includes(e.element))
            bad(`element '${e.element}'${e.element === FIXED_DMG ? ' — 고정 피해는 타격(hit) 줄만' : ''}`);
        // 걸린 효과는 **apply 줄만** 건다 (옛 「effect_stat 은 buff·aura 만 쓴다」)
        if (e.effect === 'apply') {
            const st = statuses[e.status];
            if (!st) bad(`status '${e.status}' 가 skill_status 에 없다`);
            // 창이냐 상시냐 — turn 은 창(양수 지속), aura 는 창이 아니다(전투 내내 켜져 있다)
            if (WINDOWED(d) && !(st.dur > 0)) bad(`창을 거는데 ${st.id} 의 duration_sec ${st.dur}`);
            if (STANDING(d) && st.dur !== 0) bad(`${d.cast} 인데 ${st.id} 의 duration_sec ${st.dur} — 오오라 · 늘 켜짐은 창이 아니다`);
            // 원소는 걸린 효과가 든다 — 줄에도 적으면 어느 쪽이 참인지 두 곳을 봐야 한다
            if (e.element !== null) bad(`apply 줄의 element '${e.element}' — 원소는 걸린 효과(${st.id})가 든다`);
            // 오오라의 상시 창은 라운드를 넘어야 한다 — 라운드마다 꺼지면 다시 켜는 자리가 없다 (2026-09-24 · R151)
            if (STANDING(d) && st.roundEnd !== 'keep') bad(`${d.cast} 인데 ${st.id} 의 round_end '${st.roundEnd}' — 오오라 · 늘 켜짐은 keep 이다`);
        } else if (e.effect === 'hit' && e.status !== null) {
            // 맞은 대상에게 거는 걸린 효과 [2026-09-28 · R177 · battle_design §2-4 결빙] — 창이라 시간이 양수이고,
            //   적의 창은 적 배열과 함께 사라지고 파티의 창은 라운드를 넘어 남아야 해서(결빙이 라운드 경계에서 풀리면 규칙이 둘이 된다) keep 이다
            const st = statuses[e.status];
            if (!st) bad(`status '${e.status}' 가 skill_status 에 없다`);
            // 맞은 대상(= 적)에게 거는 것은 **상태이상 · 디버프(값이 음수)뿐**이다 — 버프를 적에게 거는 줄이 조용히 통과하지 않게(옛 「attack 이 창을 연다」 검사가 이것이다) ·
            //   디버프는 2026-10-29 기사 스윕의 방어 감소부터(R384 · 창 열쇠 = 걸린 효과 id · 매력 · 디버프 시간 증가를 탄다)
            if (!st.ailment && !(st.value < 0)) bad(`hit 줄이 거는 ${st.id} 는 상태이상도 디버프(값 음수)도 아니다 — 맞은 대상에게 거는 것은 상태이상(${AILMENT_IDS.join('·')}) · 디버프뿐`);
            if (!(st.dur > 0)) bad(`맞은 대상에게 창을 거는데 ${st.id} 의 duration_sec ${st.dur}`);
            if (st.roundEnd !== 'keep') bad(`hit 줄이 거는 ${st.id} 의 round_end '${st.roundEnd}' — keep 이다`);
        } else if (e.status !== null) {
            bad(`status '${e.status}' — 걸린 효과는 apply · hit 줄만 건다`);
        }
        // 하는 일 ↔ 대상 짝 — **그 줄의 대상**(줄 `target` · `-` 면 스킬 것 · 2026-09-24 R151)이 등록표에 맞아야 한다(표가 곧 어휘):
        //   hit = 공격 대상(`ATTACK_TARGETS`) · heal = 아군 쪽 고르는 대상 · 오오라 apply = `self` · `party` 만 · 차례 apply = 고르는 대상 전부(적에게 거는 창 포함) · fixed = 적 쪽 고르는 대상
        if (e.target !== null && !TARGETS.includes(e.target)) bad(`줄의 target '${e.target}'`);
        const t = lineTarget(d, e);
        if (e.effect === 'hit') {
            if (!ATTACK_TARGETS[t]) bad(`hit 인데 target '${t}' 는 적 대상이 아니다`);
            if (!(e.hits >= 1)) bad(`hit 인데 hits ${e.hits}`);
            if (!(e.mult > 0)) bad(`hit 인데 mult_pct ${e.mult}`);
        } else if (e.effect === 'summon') {
            // 소환 — `mult_pct` 는 피해 배율이 아니라 **시전자 최대 HP 의 비율**(벽의 HP)이다 (§12-6). 라운드가 끝날 때 사라진다
            if (t !== 'self') bad(`summon 인데 target '${t}' — 소환은 시전자 자리에 세운다`);
            if (e.hits !== 0) bad(`summon 인데 hits ${e.hits}`);
            if (!(e.mult > 0)) bad(`summon 인데 mult_pct ${e.mult} — 시전자 최대 HP 의 % 다`);
        } else if (e.effect === 'call') {
            // 불러내기 — 누구를 부르나는 편성(무리 · spawn_rule.js)이 정하고 세기는 그 몬스터가 든다. 스킬 행이 드는 것은 쿨뿐이다 (§12-9)
            // 사제 기본 스킬 「소환」이 몬스터 소환 셋을 합쳤다 [2026-10-16 · R258 · skill_design §12-7] — 영웅이 손에 넣는 길은 스킬 검사(`validate`)가 막는다
            if (d.ownerKind !== 'monster' && d.ownerKind !== 'job') bad(`call 인데 owner_kind '${d.ownerKind}' — 불러내기는 몬스터 · 직업 스킬만`);
            if (t !== 'self') bad(`call 인데 target '${t}' — 시전자의 무리를 세운다`);
            if (e.hits !== 0 || e.mult !== 0) bad(`call 인데 hits ${e.hits} · mult_pct ${e.mult} — 둘 다 0`);
            if (d.cond !== 'band_missing') bad(`call 인데 cast_condition '${d.cond}' — band_missing 이어야 빈 부름이 안 나간다`);
        } else if (e.effect === 'fixed') {
            // 고정 피해 [2026-09-21 · battle_design §9-6 · skill_design §12-9] — 사건 스킬(`event`)만 싣는다(짝은 위 등록표)
            if (d.ownerKind !== 'monster') bad(`fixed 인데 owner_kind '${d.ownerKind}' — 비직격은 몬스터 전용이다`);
            // 맞는 쪽은 **고르기만** 한다(굴림 없음 — 자폭은 생존 적 전원 · 2026-09-24 R151 — ~~공격 대상 표~~)
            if (PICK_TARGETS[t]?.side !== 'enemy') bad(`fixed 인데 target '${t}' 는 적 쪽 고르는 대상이 아니다`);
            if (e.hits !== 1) bad(`fixed 인데 hits ${e.hits} — 한 번 터진다`);
            if (!(e.mult > 0)) bad(`fixed 인데 mult_pct ${e.mult}`);
        } else {
            // heal · apply — **turn 스킬의 apply 만 적에게 걸 수 있다**(디버프 = 음수 값). heal · 오오라는 아군 쪽 고르는 대상뿐이다
            //   `enemy_single` 은 공격 뜻 하나라 여기 못 온다 — 창의 「HP 최대」는 `enemy_hp_max` (2026-09-24 · R151)
            const pick = PICK_TARGETS[t];
            const ok = pick && (e.effect === 'apply' && WINDOWED(d) ? true : pick.side === 'ally');
            if (!ok) bad(`${e.effect} 인데 target '${t}' 는 쓸 수 없다`);
            // 오오라는 고르는 대상 표를 안 거친다 — battle.js `applyAuras` 가 자기(`self`) 또는 **편 배열 전체**에 건다(2026-09-24).
            //   `ally_single` · `party_adjacent` 오오라는 여기를 지나면 조용히 편 전체에 걸리므로 막는다
            if (STANDING(d) && t !== 'self' && t !== 'party') bad(`${d.cast} 인데 target '${t}' — 오오라 · 늘 켜짐은 self · party 만`);
            if (e.hits !== 0) bad(`${e.effect} 인데 hits ${e.hits} — 타수는 hit 만 쓴다`);
            if ((e.effect === 'heal' || e.effect === 'mend' || e.effect === 'cleanse') && !(e.mult > 0)) bad(`${e.effect} 인데 mult_pct ${e.mult}`);
            if (e.effect === 'apply' && e.mult !== 0) bad(`apply 인데 mult_pct ${e.mult} — 세기는 걸린 효과의 value 다`);
        }
        // 광역·연쇄는 **대상 수가 타수를 정한다** — hits 를 따로 적으면 두 곳 관리가 된다 (§9-3).
        //   ⚠ `hit` 에만 건다 — 같은 대상어를 **적에게 거는 창**(참회·속박)도 쓰는데 그쪽은 타수가 0 이다
        //   정신 집중은 빼고 — 그 타수는 한 방의 타수가 아니라 **방 수**다(방마다 대상 수만큼 · R318)
        if (e.effect === 'hit' && !CASTS[d.cast]?.chan && (t === 'enemy_all' || t === 'enemy_chain' || t === 'enemy_front' || t === 'enemy_back' || t === 'enemy_hp_max_splash') && e.hits !== 1)
            bad(`${t} 인데 hits ${e.hits} — 타수는 대상 수가 정한다`);
        // 감쇠 — 세 공격 대상이 쓴다(`HIT_DECAY`). 뜻이 다르다: 연쇄는 **배율**이 줄고, 최고 방어 다단은 **대상의 방어값**이 주고,
        //   광역 공격은 **주 대상 밖의 배율**이 준다(멀티샷 광역 약화 · skill_design §13-5 · 2026-09-10).
        //   1(= 100%) 이면 연쇄는 두 번째부터 0 · 방어는 한 방에 0 · 광역은 주 대상 하나만 맞아 셋 다 어긋난다
        if (usesDecayOf(t, e)) {
            if (!(e.decay >= 0 && e.decay < 1)) bad(`${t} 인데 decay_pct ${e.decay} — 비율 0 이상 1 미만`);
        } else if (e.decay !== 0) {
            bad(`decay_pct 는 감쇠를 읽는 공격 대상(${Object.keys(HIT_DECAY).join('·')})의 hit 줄만 쓴다 (${e.decay})`);
        }
        // 확률로 터지는 추가 피해 — 확률과 배수는 **한 쌍**이다 (battle_design §9-2 · 2026-09-10).
        //   확률이 0 인데 배수가 적혀 있으면 어느 쪽이 참인지 두 곳을 봐야 하므로 막는다. 배수 1(= 100%) 미만은 「추가」가 아니다
        if (!(e.procChance >= 0 && e.procChance <= 1)) bad(`proc_chance_pct ${e.procChance} — 비율 0~1`);
        if (e.procChance > 0) {
            if (e.effect !== 'hit') bad(`proc_chance_pct ${e.procChance} — 추가 피해는 hit 만 쓴다 (${e.effect})`);
            if (!(e.procMult >= 1)) bad(`proc_chance_pct ${e.procChance} 인데 proc_mult_pct ${e.procMult} — 1(= 100%) 이상이어야 한다`);
        } else if (e.procMult !== 0) {
            bad(`proc_chance_pct 가 0 인데 proc_mult_pct ${e.procMult} — 두 곳 관리 금지`);
        }
        // 스케일링 슬롯 (skill_design §13-1 · 2026-09-10) — 「어느 항을 · 어느 능력치가 · 1당 얼마」. **줄에 붙는다**(2026-09-22 S5).
        //   채운 슬롯의 coef 0 은 **합법**이다(축만 정하고 크기는 밸런스 몫 — §13-3). 빈 슬롯은 `- · - · 0` 이다
        const seenField = new Set();
        for (const s of slotsOf(row)) {
            const at = `scale${s.n}`;
            if ((s.field === NONE) !== (s.attr === NONE)) bad(`${at} field '${s.field}' · attr '${s.attr}' — 둘 다 '-' 이거나 둘 다 채운다`);
            if (typeof s.coef !== 'number' || !(s.coef >= 0)) bad(`${at}_coef '${s.coef}' — 0 이상의 숫자`);
            if (s.field === NONE) {
                if (s.coef !== 0) bad(`${at} 가 비었는데 coef ${s.coef}`);
                continue;
            }
            if (!SCALE_FIELD_IDS.includes(s.field)) bad(`${at}_field '${s.field}' — 밀 수 있는 항이 아니다`);
            if (attrIds.length === 0) bad(`${at}_attr — attributes(hero_attribute.csv) 주입이 없어 검증할 수 없다`);
            if (!attrIds.includes(s.attr)) bad(`${at}_attr '${s.attr}' — hero_attribute 에 없다`);
            if (seenField.has(s.field)) bad(`${at}_field '${s.field}' 가 두 번 — 한 항은 한 슬롯이다`);
            seenField.add(s.field);
            if (!slotFits(d, e, s.field)) bad(`${at}_field '${s.field}' — ${d.cast}·${e.effect}·${t} 에는 그 항이 없다`);
        }
        // 스킬 레벨 줄 [2026-10-06 · R216 · skill_design §2-3] — 칸과 한 단계는 **한 쌍**이다. 없는 칸을 미는 레벨은 조용히 0 이 되므로 로드에서 막는다
        //   둘째 쌍(`level_field2` · `level_step2` · 2026-10-28 R374)도 같은 검사 · 첫 쌍이 있어야 서고 첫 쌍과 다른 칸이어야 한다
        const pairs = [['level_field', 'level_step', e.levelField, e.levelStep], ['level_field2', 'level_step2', e.levelField2, e.levelStep2]];
        if (e.levelField2 !== null && (e.levelField === null || e.levelField2 === e.levelField)) bad(`level_field2 '${e.levelField2}' — 첫 레벨 칸('${e.levelField}')이 있어야 하고 그와 달라야 한다`);
        for (const [fk, sk, field, step] of pairs) {
            if ((field === null) !== (step === null)) bad(`${fk} '${field}' · ${sk} '${step}' — 둘 다 '-' 이거나 둘 다 채운다`);
            if (field === null) continue;
            if (!LEVEL_FIELDS.includes(field)) bad(`${fk} '${field}' — 레벨이 밀 수 있는 칸이 아니다(${LEVEL_FIELDS.join('·')})`);
            if (typeof step !== 'number' || !Number.isFinite(step) || step === 0) bad(`${sk} '${step}' — 0 이 아닌 숫자`);
            if (field === 'cool_sec') {
                // 쿨은 스킬 것이다 — 첫 줄에만 적어 줄마다 쿨이 있는 것처럼 읽히지 않게 한다
                if (e.seq !== 1) bad(`${fk} cool_sec 은 첫 줄(seq 1)만 적는다 — 쿨은 스킬 것이다`);
                if (!(d.cool > 0)) bad(`${fk} cool_sec 인데 cool_sec ${d.cool}`);
            } else if (!slotFits(d, e, field)) {
                bad(`${fk} '${field}' — ${d.cast}·${e.effect}·${t} 에는 그 칸이 없다`);
            } else if (field === 'decay_pct' && !(e.decay > 0)) {
                bad(`${fk} decay_pct 인데 decay_pct ${e.decay} — 감쇠가 없는 줄이다`);
            }
        }
    }

    /**
     * 파생 태그 — **`hit` 줄 + 그 줄의 대상**(줄 `target` · `-` 면 스킬 것 · 2026-09-24 R151)이 곧 답이다.
     * `enemy_rotate`(순환)는 타수만큼만 닿으므로 **광역으로 세지 않는다** (§11-2 규칙 3) — 단일도 아니다.
     * 예외 하나 — **오오라 피해 창(`pulse`)을 거는 `apply` 줄**은 간격마다 생존 적 전원을 치므로 광역이다 (2026-11-13 R462 · 인페르노 · 홀리 파이어).
     */
    function derivedTagsOf(d) {
        const out = [];
        // 피해 태그는 **`hit` 줄만** 낸다 — 적에게 거는 창(참회·속박)이 `enemy_all` 이라고 광역「피해」는 아니다
        const hit = d.effects.find(e => e.effect === 'hit');
        if (!hit) {
            if (d.effects.some(e => e.effect === 'apply' && statuses[e.status]?.stat === 'pulse')) out.push('aoe');
            return out;
        }
        const t = lineTarget(d, hit);
        if (t === 'enemy_all' || t === 'enemy_chain' || t === 'enemy_front' || t === 'enemy_back' || t === 'enemy_hp_max_splash') out.push('aoe');   // 주 대상 + 나머지 튀김(R423)도 전원에 닿는다
        if (t === 'enemy_single' || t === 'enemy_highest_def' || t === 'enemy_hp_max' || t === 'enemy_random') out.push('single');   // 6자리 무작위 한 마리(메테오 · R430)   // HP 최대 — 스나이프(2026-10-26 · R357)
        // 정신 집중 = **모으기만**(모았다가 한 방) · 다단히트 = **타수 둘 이상 전부**(끊어 치기 · 계속 닳기 포함) [2026-11-02 · 사용자 · R421 · battle_design §3-2 —
        //   ~~정신 집중 = 정신 집중 셋 다 · 그 타수는 방 수라 다단히트로 세지 않는다~~(10-22 R318)] — 모으기의 `hit` 줄은 타수 1 이라(로드 검사) 둘이 안 겹친다
        if (CASTS[d.cast]?.burst) out.push('channel');
        if (hit.hits > 1) out.push('multihit');
        return out;
    }

    /* ── 걸린 효과 — `skill_status.csv` (S2 · 2026-09-22). 스킬보다 먼저 선다 — apply 줄이 가리킬 곳이다 ── */
    const statuses = {};
    for (const r of statusRows) {
        const st = normalizeStatus(r);
        validateStatus(st);
        if (statuses[st.id]) throw new Error(`skill_status: ${st.id} — status_id 중복`);
        statuses[st.id] = st;
    }
    // 원소 부여가 가리키는 행 — 있고 · 상태이상이다 (2026-10-16 · R250)
    for (const st of Object.values(statuses)) {
        if (st.hitStatus === null) continue;
        const to = statuses[st.hitStatus];
        if (!to) throw new Error(`skill_status: ${st.id} — hit_status '${st.hitStatus}' 가 skill_status 에 없다`);
        if (!to.ailment) throw new Error(`skill_status: ${st.id} — hit_status '${st.hitStatus}' 는 상태이상이 아니다(맞은 대상에게 거는 것은 상태이상뿐)`);
    }

    const list = rows.map(normalize);
    // 하는 일 줄을 스킬마다 모은다 — **없는 스킬을 가리키는 줄은 던진다** (표 사이 검사 ②)
    const lineRowsOf = new Map(list.map(d => [d.id, []]));
    for (const r of effectRows) {
        const at = lineRowsOf.get(r.skill_id);
        if (!at) throw new Error(`skill_effect: ${r.skill_id}#${r.seq} — skill.csv 에 없는 스킬이다`);
        at.push(r);
    }
    const defs = {};
    const seen = {};                  // 출처(owner_kind#owner_id) 별 priority 중복 검출
    const applied = new Set();        // 누가 거는 걸린 효과인가 — 아무도 안 거는 행은 읽히지 않는 행이다 (표 사이 검사 ④)
    // 전직 갈래 → 직업 (`advance.csv:class_id`) — 전직 스킬의 `owner_id` 는 갈래라 무기 판정에 쓸 직업을 여기서 푼다 [2026-10-03 · R204].
    //   표를 안 넘긴 검증 조립은 비어 있고, 그때 전직 스킬의 `classId` 는 null(무기를 안 본다). 넘겼는데 모르는 갈래면 던진다
    const advClass = new Map((data.advances ?? []).map(r => [r.advance_id, r.class_id]));
    list.forEach((d, i) => {
        const lineRows = lineRowsOf.get(d.id).slice().sort((a, b) => a.seq - b.seq);
        d.effects = lineRows.map(normalizeLine);
        validate(d, rows[i], lineRows);
        // ~~레벨 줄은 스킬마다 많아야 하나~~(2026-10-06 · R216) — 2026-10-28 워 오더스가 방어 · 저항 두 줄을 같이 올린다(R367 · skill_design §2-3). 줄마다 검사는 `validate` 그대로
        d.derived = derivedTagsOf(d);
        // 원소 태그(의사) `el:<원소>` [2026-11-13 · R471] — 타격 줄의 원소 · 거는 창의 원소. 태그 표에 없는 이름이라 화면 · 전술은 안 세고 태그 보너스(`skill_tags.skillTagBonus`)만 읽는다(냉기 스킬 쿨타임 감소)
        d.elTags = [...new Set(d.effects.map(e => (e.effect === 'hit' ? e.element : e.status !== null ? statuses[e.status]?.element : null)).filter(x => x && ELEMENTS.includes(x)).map(x => `el:${x}`))];
        // 무기 판정의 재료 — **CSV 칸이 없다**(파생 · skill_design §2-2 · 2026-10-03 R204). 직업 = 직업 스킬은 `owner_id` · 전직 스킬은 그 갈래의 직업 · 그 밖 null.
        //   무기가 필요한가 = 무기의 힘을 끌어다 쓰는 줄(`EFFECT_TYPES[effect].weapon` — 타격 · 회복 · 소환)이 하나라도 있는가
        if (d.ownerKind === 'advance' && advClass.size && !advClass.has(d.ownerId)) throw new Error(`skill: ${d.id} — 전직 갈래 '${d.ownerId}' 가 advance.csv 에 없다`);
        d.classId = d.ownerKind === 'job' ? d.ownerId : d.ownerKind === 'advance' ? (advClass.get(d.ownerId) ?? null) : null;
        d.needsWeapon = d.classId !== null && d.effects.some(e => EFFECT_TYPES[e.effect].weapon === true);
        // 걸린 효과만 거는 스킬(버프 · 디버프 — 타격 · 회복 · 소환 줄이 없다)인가 — 몬스터 · 결투장 AI 팀이 시작에 먼저 쓴다(battle.js `startRanks` · 2026-11-16 R515 · battle_design §5) ·
        //   `needsWeapon` 과 같은 줄을 보되 직업을 안 본다(몬스터 스킬도 가른다)
        d.effectOnly = !d.effects.some(e => EFFECT_TYPES[e.effect].weapon === true);
        if (defs[d.id]) throw new Error(`skill: ${d.id} — skill_id 중복`);
        defs[d.id] = d;
        const owner = `${d.ownerKind}#${d.ownerId}`;
        const key = `${owner}#${d.priority}`;
        if (seen[key]) throw new Error(`skill: ${d.id} — ${owner} 안에서 priority ${d.priority} 가 ${seen[key]} 와 겹친다`);
        seen[key] = d.id;
        for (const e of d.effects) if (e.status !== null) {
            applied.add(e.status);
            // 원소 부여 창이 거는 상태이상도 「누가 거나」가 있다 — 그 창을 거는 스킬이 건다 (2026-10-16 · R250)
            if (statuses[e.status]?.hitStatus) applied.add(statuses[e.status].hitStatus);
        }
    });
    for (const id of Object.keys(statuses))
        if (!applied.has(id)) throw new Error(`skill_status: ${id} — 아무 스킬도 안 건다(skill_effect.csv 의 apply · hit 줄이 가리키지 않는다)`);

    /* ── 전직 트리 [2026-11-13 · R471 · advance_tree_draft §1 · INTERFACE §2-8 「전직 트리」] ──
       스킬 줄 = `advance_node.csv` — 전직 스킬마다 칸 셋(`size` 크기 · `var1` · `var2` 변형) · 크기는 스킬 레벨(`up`)이고 변형은 장치 이름(`fx`) × 랭크.
       5랭크(= `[balance.csv:advance_row_points]`)를 찍은 칸은 덤(`bonus_fx`)이 켜진다. 공통 줄 = `advance_common.csv` — 갈래마다 칸 셋(능력치 · 랭크당 값 · 5랭크 값).
       표를 안 넘긴 검증 조립은 둘 다 비어 있다(전직 칸은 크기만 탄다) */
    const ROW_SLOTS = ['size', 'var1', 'var2'];
    const tails = new Map();
    const commons = new Map();
    (() => {
        const bad = (t, why) => { throw new Error(`${t}: ${why}`); };
        const num = v => (typeof v === 'number' ? v : Number(v));
        for (const r of data.advanceNodes ?? []) {
            const d = defs[r.skill_id];
            if (!d || d.ownerKind !== 'advance') bad('advance_node', `${r.skill_id} — 전직 스킬이 아니다`);
            if (!ROW_SLOTS.includes(r.slot)) bad('advance_node', `${r.skill_id}#${r.slot} — slot 은 ${ROW_SLOTS.join(' · ')}`);
            const t = tails.get(r.skill_id) ?? {};
            if (t[r.slot]) bad('advance_node', `${r.skill_id}#${r.slot} — 칸이 두 번`);
            const isVar = r.slot !== 'size';
            const fx = r.fx === NONE ? null : r.fx;
            if (isVar ? !fx : fx) bad('advance_node', `${r.skill_id}#${r.slot} — fx '${r.fx}' (변형은 장치 이름 · 크기는 -)`);
            const per = num(r.per_rank), arg = num(r.arg), bv = num(r.bonus_v);
            if (![per, arg, bv].every(Number.isFinite) || (isVar && !(per > 0))) bad('advance_node', `${r.skill_id}#${r.slot} — 값 '${r.per_rank}' · '${r.arg}' · '${r.bonus_v}'`);
            if (!r.bonus_fx || r.bonus_fx === NONE) bad('advance_node', `${r.skill_id}#${r.slot} — 5랭크 덤(bonus_fx)이 없다`);
            if (!r.desc_kr || !r.desc_en || !r.bonus_kr || !r.bonus_en) bad('advance_node', `${r.skill_id}#${r.slot} — 설명이 비었다`);
            if (!r.name_kr || !r.name_en || r.name_kr === NONE || r.name_en === NONE) bad('advance_node', `${r.skill_id}#${r.slot} — 칸 이름이 비었다`);
            t[r.slot] = { slot: r.slot, name: { ko: r.name_kr, en: r.name_en, zh: r.name_zh }, fx, per, arg, unit: r.unit, desc: { ko: r.desc_kr, en: r.desc_en, zh: r.desc_zh },
                bonus: { fx: r.bonus_fx, v: bv, unit: r.bonus_unit, desc: { ko: r.bonus_kr, en: r.bonus_en, zh: r.bonus_zh } } };
            tails.set(r.skill_id, t);
        }
        if ((data.advanceNodes ?? []).length) for (const d of list) if (d.ownerKind === 'advance') {
            const t = tails.get(d.id);
            if (!t || ROW_SLOTS.some(s => !t[s])) bad('advance_node', `${d.id} — 칸 셋(${ROW_SLOTS.join(' · ')})이 다 있어야 한다`);
        }
        for (const r of data.advanceCommon ?? []) {
            if (advClass.size && !advClass.has(r.advance_id)) bad('advance_common', `${r.advance_id} — 모르는 갈래`);
            const slot = num(r.slot);
            if (![1, 2, 3].includes(slot)) bad('advance_common', `${r.advance_id}#${r.slot} — slot 1 · 2 · 3`);
            const cells = commons.get(r.advance_id) ?? [];
            if (cells[slot - 1]) bad('advance_common', `${r.advance_id}#${slot} — 칸이 두 번`);
            const per = num(r.per_rank), r5 = num(r.rank5);
            if (!(per > 0) || !(r5 > 0)) bad('advance_common', `${r.advance_id}#${slot} — 값 '${r.per_rank}' · '${r.rank5}'`);
            const tagged = r.stat === 'skill_tag';
            if (tagged ? (!r.tag || r.tag === NONE || !r.effect || r.effect === NONE) : (r.tag !== NONE || r.effect !== NONE))
                bad('advance_common', `${r.advance_id}#${slot} — skill_tag 만 tag · effect 를 쓴다`);
            if (!r.name_kr || !r.name_en) bad('advance_common', `${r.advance_id}#${slot} — 이름이 비었다`);
            cells[slot - 1] = { slot, stat: r.stat, tag: tagged ? r.tag : null, effect: tagged ? r.effect : null, per, rank5: r5, unit: r.unit, name: { ko: r.name_kr, en: r.name_en, zh: r.name_zh } };
            commons.set(r.advance_id, cells);
        }
        for (const [id, cells] of commons) if (cells.length !== 3 || cells.some(c => !c)) bad('advance_common', `${id} — 칸 셋이 다 있어야 한다`);
    })();
    /** 공통 줄 한 칸의 값 — 1 ~ 4랭크 = 랭크 × 랭크당 값 · 5랭크 = `rank5`(5랭크 덤 · 대개 두 배) · 0 이면 0 */
    const commonValue = (cell, rank) => (!(rank > 0) ? 0 : rank >= B.advance_row_points ? cell.rank5 : cell.per * rank);
    /**
     * 스킬 줄이 얹는 장치 — `{fx: 값}` · `{fx: arg}` 둘. 변형 = 랭크 × 랭크당 값(0 랭크면 키가 없다) · 5랭크 칸은 덤 `bonus_fx` 가 `bonus_v` 로 선다.
     *   크기 칸의 덤은 크기 랭크(`up`)가 5 일 때 · 표가 없으면 둘 다 빈 객체다
     */
    function tailFx(id, up, vr) {
        const t = tails.get(id);
        const tf = {}, ta = {};
        if (!t) return { tf, ta };
        const full = B.advance_row_points;
        const ranks = { size: up ?? 0, var1: vr?.[0] ?? 0, var2: vr?.[1] ?? 0 };
        for (const s of ROW_SLOTS) {
            const c = t[s], r = ranks[s];
            if (c.fx && r > 0) { tf[c.fx] = (tf[c.fx] ?? 0) + c.per * r; ta[c.fx] = c.arg; }
            if (r >= full) { tf[c.bonus.fx] = (tf[c.bonus.fx] ?? 0) + c.bonus.v; }
        }
        return { tf, ta };
    }
    /**
     * 정의 모양을 바꾸는 장치 [2026-11-14 · R471 · advance_tree_draft §4 ~ §6] — 타수(휠윈드) · 나머지 비율 · 스턴 시간 · 같은 시간(토르의 분노) ·
     *   진형 붕괴 시간(쇼크웨이브) · 대상(단죄 — 체력 비율 최저) · 느려짐(정조준)을 줄에 얹는다. 나머지 장치는 전투가 `tf` 로 읽는다 · 장치가 없으면 그대로
     */
    function advShape(lv) {
        const tf = lv.tf;
        if (!tf || !Object.keys(tf).length) return;
        lv.effects = lv.effects.map(e => {
            let x = e;
            const add = (field, v) => { x = { ...x, lvAdd: { ...x.lvAdd, [field]: (x.lvAdd?.[field] ?? 0) + v } }; };
            if (e.effect === 'hit') {
                if (tf.hits_add) x = { ...x, hits: x.hits + tf.hits_add };
                if (tf.thor_splash) x = { ...x, decay: Math.max(0, x.decay - tf.thor_splash) };
                if (tf.thor_stun_long && x.status) add('duration_sec', tf.thor_stun_long);
                if (tf.thor_stun_equal) x = { ...x, stunFull: true };
                if (tf.cond_lowest) x = { ...x, target: tf.cond_back_too ? 'enemy_hp_low_all' : 'enemy_hp_low' };
            } else if (e.effect === 'apply') {
                if (tf.shock_break_long && e.status === 'war_shockwave_break') add('duration_sec', tf.shock_break_long);
                // 정조준 느려짐 — 변형 1 이 크기를 줄인다(음수 값의 크기에서 뺀다) · 덤은 줄째 없앤다
                if (tf.aim_less_slow && e.status === 'arc_trueaim_slow') add('effect_value', -Math.min(1, tf.aim_less_slow) * Math.abs(statuses[e.status]?.value ?? 0));
            }
            return x;
        });
        if (tf.aim_no_slow) lv.effects = lv.effects.filter(e => e.status !== 'arc_trueaim_slow');
    }

    /**
     * 배정 — **출처가 칸을 정한다** (§2). 상한 [balance.csv:active_slots].
     * 배정 단위는 id 가 아니라 **인스턴스** `{id, source}` 다 — 같은 스킬이라도 어디서 왔는지가 화면의 입력이고,
     *   변형 노드가 붙으면 칸마다 덧씌울 것이 생긴다(정의 객체는 공유물이라 손대면 안 된다 — `resolve` 참조).
     * hero 를 통째로 받는 이유: 전직 출처가 붙어도 이 함수 안만 바뀌게 하려는 것.
     * ~~@param ctx.weaponSkill 착용 무기 개체가 든 스킬 id~~ — **2026-09-29 폐지 · R179** (skill_design §2-1) — 둘째 칸은 `hero.bookSkill`(책으로 배운 것)이다
     * @param hero.skillOrder [skillId] — 플레이어가 정한 **시작 순서**(선택 필드) — 싣는 곳은 `game.setSkillOrder`(캐릭터 탭 우선순위 창 · 2026-11-16 R515 부활 · battle_design §5 — 11-02 R427 에 걷혔었다)
     * @param ctx.skillPlus {skillId: n} — 낀 장비의 특정 스킬 +n(`item.skillPlusOf` · 2026-10-08 · R225). 고유 · 배운 칸의 `up` 에 더한다 · 안 넘기면 종전과 같다
     */
    const activesFor = (hero, ctx = {}) => {
        // 정의에 없는 id(행이 지워진 옛 세이브)는 **빈 고유 칸**으로 친다 — 던지면 세이브를 못 연다
        const innate = hero?.innate && defs[hero.innate] ? { id: hero.innate, source: 'innate' } : null;
        // 배운 스킬 — **스킬북으로 배운 것**이다 [2026-09-29 · R179 · skill_design §2-1 — ~~무기 개체가 든 스킬(`ctx.weaponSkill`)~~ 대체].
        //   영웅에 박혀 무기를 바꿔도 안 바뀐다 · **몬스터는 나이트메어 2칸**(`monster.csv:nightmare_skill` — 단이 2칸을 열 때 `battle.slotPlan` 이 이 자리로 넘긴다 · 2026-10-18 · R269) · 정의에 없는 id(행이 걷힌 옛 세이브)는 빈 칸
        const bk = hero?.bookSkill && defs[hero.bookSkill] ? defs[hero.bookSkill] : null;
        // 셋째 칸 — **몬스터 보스가 쓰는 자리**다 [신설 2026-09-11 · R79 · monster_design §5-1]. 영웅 경로는 이것을 안 넘긴다
        //   영웅은 **배운 전직 스킬**이 이 칸이다(`hero.advanceSkill` · 2026-09-28 R16) — 정의에 없는 id(행이 걷힌 옛 세이브)는 빈 칸
        const thirdId = ctx.thirdSkill ?? (hero?.advanceSkill && defs[hero.advanceSkill]?.ownerKind === 'advance' ? hero.advanceSkill : null);
        const third = thirdId && defs[thirdId] ? defs[thirdId] : null;
        // **출처가 칸을 정한다** (§2) — 배운 것 중 셋을 고르는 게 아니라 출처가 셋이고 각각 하나씩 준다.
        //   비어 있는 출처는 자리를 남기지 않고 빠진다(전투는 든 것만 돌린다). 어느 출처인지는 `source` 가 말한다
        const base = [
            innate,
            bk ? { id: bk.id, source: 'book' } : null,
            // 전직 — **찍은 하나뿐이다. 안 찍었으면 이 칸은 비어 있다** [사용자 확정 2026-09-08 · §2].
            //   전직 시스템이 없어(R16 미반영 · 해금 레벨 [balance.csv:advance_unlock_level]) 아무도 못 찍었으므로
            //   **지금은 언제나 빈 칸**이고, 화면은 그 칸을 「전직 전」으로 그린다(`sk.emptyAdvance`).
            //   ~~그 직업 전직 임시분 중 `priority` 최소 하나를 임시로 싣던 것~~(§9-0 08-27~09-08)은 **폐기**했다 —
            //   안 찍은 영웅에게 전직 액티브를 주고 있어서 §2 와 정면으로 어긋났다.
            //   전직이 오면 여기가 「고른 갈래가 준 3 중 찍은 하나」가 된다 (§4-2 B안 — `hero.advance` 를 읽는다).
            //   ⚠ **`ctx.thirdSkill` 을 넘기면 그 id 가 이 칸에 앉는다** [신설 2026-09-11 · R79] — 몬스터의 **보스 칸**이고
            //   그 몬스터 직업 풀에서 스폰 때 굴린 것이다 (skill_design §2 · monster_design §5-1). **영웅 경로는 동작이 안 바뀐다.**
            //   ⚠ 그 칸이 전직 칸인지 고유 둘째인지는 기획 미정(GAME_DESIGN §10)이라 `source` 는 잠정적으로 `advance` 그대로다.
            third ? { id: third.id, source: 'advance' } : null,
        ].filter(Boolean).map(a => {
            // 쌓은 단계 `up` [2026-10-06 · R216 · skill_design §2-3] — 고유 · 배운 칸 = `hero.skillLv[id]`(같은 책 업그레이드) ·
            //   전직 칸 = `hero.advanceUp`(배운 뒤 메인에 더 넣은 공용 스킬 포인트). 몬스터 보스 셋째 칸(`ctx.thirdSkill`)은 없다 · 0 이면 키를 안 단다(정의는 `resolve` 가 얹는다)
            //   **장비의 특정 스킬 +n**(`ctx.skillPlus` — `item.skillPlusOf` · 2026-10-08 · R225)은 고유 · 배운 칸에만 더한다(기본 스킬만 · 책 업그레이드 상한을 안 본다 — 상한은 `state.learnBook` 의 규칙)
            const up = a.source === 'advance' ? (ctx.thirdSkill ? 0 : hero?.advanceUp ?? 0)
                : (hero?.skillLv?.[a.id] ?? 0) + (ctx.skillPlus?.[a.id] ?? 0);
            // 스킬 줄의 변형 랭크 `vr` [2026-11-13 · R471] — 전직 칸만 · `hero.advanceVar` · 둘 다 0 이면 키를 안 단다(`resolve` 가 장치를 얹는다)
            const vr = a.source === 'advance' && !ctx.thirdSkill && Array.isArray(hero?.advanceVar) && hero.advanceVar.some(n => n > 0) ? hero.advanceVar.slice(0, 2) : null;
            const out = up > 0 ? { ...a, up } : a;
            return vr ? { ...out, vr } : out;
        });
        // ~~같은 스킬이 두 출처에서 오면 앞선 출처만 남긴다~~ **폐기 2026-09-09** [사용자 지시].
        //   **칸은 출처 자리다**(§2) — 출처가 둘이면 칸도 둘이고, 그 둘에 같은 스킬이 앉는 것도 칸이다.
        //   ⚠ **딸린 규칙 — 칸이 둘이면 쿨도 둘이다.** `battle.js` 가 칸마다 `readyAt` 을 따로 들므로 겹친 스킬은 두 배로 나간다.
        //   ~~고유와 같은 스킬의 책을 배우면 실제로 일어난다~~ → **2026-10-06 같은 책은 칸을 늘리지 않고 업그레이드한다**(`state.learnBook` · R216) —
        //   이 모양은 옛 세이브에만 남는다(옮기지 않는다 — 옛 세이브는 새로 시작한다).
        // 플레이어가 고른 시작 순서(`hero.skillOrder`)를 앞에 [2026-11-16 · R515 · battle_design §5 — 11-02 R427 에 걷혔다가 되살렸다] —
        //   목록에 없는 id · 중복은 무시하고, 안 적힌 칸은 출처 순서대로 뒤에 붙는다. 전투는 이 칸 순서를 시작 순서로 쓴다(`startOrder = 'fixed'`)
        const order = Array.isArray(hero?.skillOrder) && hero.skillOrder.length ? hero.skillOrder : null;
        if (!order) return base.slice(0, B.active_slots);
        const front = [];
        for (const id of order) {
            const a = base.find(x => x.id === id);
            if (a && !front.includes(a)) front.push(a);
        }
        return [...front, ...base.filter(a => !front.includes(a))].slice(0, B.active_slots);
    };

    /**
     * 배정 인스턴스 → 정의. 정의에 없는 id(행이 지워진 옛 세이브)는 `null` 이다 — 던지면 세이브를 못 연다.
     * ⚠ 변형 노드가 오면 `active.override` 를 **여기서** 덧씌운다 — 배정 단위가 id 가 아니라 인스턴스인 이유다.
     */
    const resolve = active => {
        const d = defs[active?.id] ?? null;
        const up = active?.up ?? 0;
        const vr = active?.vr ?? null;
        // 크기 · 변형이 없으면 원본 — 장치 객체(`tf` · `ta`)가 없다 · 읽는 쪽은 `def.tf?.` 로 읽는다 (2026-11-13 R471)
        if (!d || (!(up > 0) && !vr)) return d;
        // 스킬 레벨 [2026-10-06 · R216 · skill_design §2-3] — 정의는 공유물이라 복사본에 얹는다. 같은 (id, up, 변형) 은 같은 객체다
        const key = `${d.id}#${up}#${vr ? vr.join('.') : ''}`;
        if (!leveled.has(key)) {
            const lv = up > 0 ? levelDef(d, up) : { ...d };
            if (d.ownerKind === 'advance') { Object.assign(lv, tailFx(d.id, up, vr)); advShape(lv); }
            leveled.set(key, lv);
        }
        return leveled.get(key);
    };
    const leveled = new Map();
    /**
     * 레벨을 얹은 정의 — 레벨 줄(`levelField` · `levelStep`)마다 그 값에 `up × levelStep` 을 더한다. 레벨 줄은 스킬마다 하나 이상일 수 있다(워 오더스 둘 · 2026-10-28 R367).
     *   `effect_value` · `duration_sec` 은 줄이 아니라 **걸린 효과**의 값이라 `lvAdd` 로 실어 `scaleLine` 이 크기에 더한다(부호 유지 — 슬롯과 같은 규칙)
     *   쿨은 원값 × `[balance.csv:skill_cd_floor_mult]` 밑으로 · 감쇠는 0 ~ `[balance.csv:skill_decay_cap_pct]` 로 자른다 · 확률은 1 에서 자른다
     */
    function levelDef(d, up) {
        let cool = d.cool;
        const bump = (e, field, add) => {
            switch (field) {
                case 'mult_pct': return { ...e, mult: e.mult + add };
                case 'hits': return { ...e, hits: e.hits + add };                       // 소수 그대로 — `scaleLine` 이 버린다
                case 'decay_pct': return { ...e, decay: Math.min(Math.max(0, e.decay + add), Math.max(e.decay, B.skill_decay_cap_pct)) };
                case 'proc_chance_pct': return { ...e, procChance: Math.min(1, e.procChance + add) };
                case 'proc_mult_pct': return { ...e, procMult: e.procMult + add };
                case 'cool_sec': cool = Math.max(d.cool * B.skill_cd_floor_mult, d.cool + add); return e;
                default: return { ...e, lvAdd: { ...e.lvAdd, [field]: add } };          // effect_value · duration_sec
            }
        };
        const effects = d.effects.map(e => {
            if (e.levelField === null) return e;
            const x = bump(e, e.levelField, up * e.levelStep);
            // 둘째 레벨 칸 (2026-10-28 R374) — 없으면 첫 칸만(종전 그대로)
            return e.levelField2 === null ? x : bump(x, e.levelField2, up * e.levelStep2);
        });
        return { ...d, cool, effects, up };
    }

    /**
     * 발동 조건 (§9-3) — 거짓이면 그 차례엔 준비된 것으로 치지 않는다. 판정 자체는 등록표가 든다.
     * **차례에 고르는 나가는 방식이 아니면 거짓이다**(`CASTS[cast].picked` — 오오라 · 사건 · 2026-09-24 R151 — ~~`on_death` 「늘 거짓」 조건 자물쇠~~)
     * @param ctx {self, allies} — allies = 생존 아군 배열(self 포함)
     */
    const castable = (def, ctx) => (!CASTS[def.cast]?.picked ? false : def.cond === null ? true : CONDITIONS[def.cond](def, ctx));

    /**
     * 발동 선택 (battle_design §3) — 순수. `actives` 를 변경하지 않고 정렬도 새 배열에서 한다.
     * 동률은 **시작 순서 `rank`** 다(없으면 칸 순서) [2026-11-16 · R515 · battle_design §5 — ~~칸 순서 · 우선순위 없음~~ R427] — 전투가 시작하면 모두 준비라
     *   첫 차례들은 이 순서로 나가고(영웅이 정한 순서 · 안 정하면 판마다 랜덤 · 몬스터 · AI 팀은 버프 · 디버프 먼저 — battle.js `startRanks`), 그 뒤는 쿨이 먼저 돈 것부터다.
     *   `skill.csv:priority` 는 **직업 행의 기본 정렬**에만 쓴다(`activesFor`).
     * @param actives [{id, def, readyAt, rank?}] — 유닛이 들고 있는 슬롯
     * @param t 현재 시각(초)
     * @param isCastable (active) → bool — 발동 조건 판정 콜백(유닛 상태는 호출자가 안다)
     */
    function pickReady(actives, t, isCastable) {
        const ready = [];
        (actives ?? []).forEach((a, i) => {
            if (a.readyAt > t + EPS) return;                       // 쿨이 안 돌았다
            if (isCastable && !isCastable(a)) return;              // 조건 거짓 = 준비 아님 (쿨은 그대로)
            ready.push({ a, i });
        });
        if (ready.length === 0) return null;
        // 가장 오래 기다린 것 → 동률이면 시작 순서(`rank` — 없으면 칸 순서 · R515)
        ready.sort((x, y) => (x.a.readyAt - y.a.readyAt) || ((x.a.rank ?? x.i) - (y.a.rank ?? y.i)));
        return ready[0].a;
    }

    /** 그 스킬이 실제로 갖는 태그 전부 — 파생 먼저, 그다음 정의한 것. 세는 쪽(전술카드·화면)의 유일한 입구 */
    const tagsOf = def => [...(def?.derived ?? []), ...(def?.tags ?? [])];

    /**
     * **그 영웅에게 먹는 것** [신설 2026-11-18 · R536 · item_design §6-3 · INTERFACE §2-8] — `item.autoEquipScore` 의 `fit`(안 먹는 옵션 줄은 0).
     *   `hits` = 그 무기 종류(`kind`)로 내는 타격 종류 — 물리 무기 · 맨손은 평타(언제나 물리) + 액티브의 `hit` 줄마다 원소 칸(없으면 물리 · 고정 피해 `fixed`).
     *   오오라 피해(`pulse`)는 저항 감소 · 원소 % · 흡혈을 안 받아(battle.pulseTick) 타격으로 안 센다 · 순수 · rng 0
     */
    const equipFit = (hero, kind) => {
        const acts = activesFor(hero).map(a => defs[a.id]).filter(Boolean);
        const hits = new Set(kind === 'magic' ? [] : ['physical']);
        for (const d of acts) for (const e of d.effects) if (e.effect === 'hit') hits.add(e.element ?? 'physical');
        return { weapon: kind === 'magic' ? 'magic' : 'physical', hits: [...hits], tags: [...new Set(acts.flatMap(tagsOf))], skills: acts.map(d => d.id) };
    };

    /**
     * **이 스킬이 이 무기로 나가나** [신설 2026-09-29 · R187 · 개정 2026-10-03 · R204 · skill_design §2-2] — **무기의 힘을 끌어다 쓰는 스킬**(`def.needsWeapon` —
     *   타격 · 회복 · 소환 줄이 있다)은 그 스킬 직업(`def.classId` — 전직 스킬은 갈래의 직업)의 무기군을 들어야 나간다. 걸린 효과만 거는 스킬
     *   (함성 · 오오라 · 축복 · 저주 · 자기 버프)과 몬스터 전용 스킬은 무기와 상관없다. 새 CSV 칸이 없다 — 하는 일 줄과 무기군의 직업(`weapon_group.csv:classes`)에서 읽는다.
     *   **칸을 가리지 않는다** — 고유 · 배운 · 전직 칸 모두 같은 판정이다(~~배운 칸만~~ 10-02 · R197 대체).
     *   이 모듈은 아이템을 모르므로 무기군 → `classes` 는 부르는 쪽이 푼다. 안 맞는 칸을 어떻게 돌리나(건너뛰기 · 쿨 멈춤)는 battle 의 일이다.
     * @param classes [classId] — 든 무기군의 `classes` · 맨손 `null`
     */
    const fitsWeapon = (def, classes) => !def?.needsWeapon || !!classes?.includes(def.classId);

    /**
     * **스킬 계수 공용 계산** (skill_design §13 · battle_design §9-2 · 2026-09-10 R72) — 전투와 미리보기가 **같은 함수**를 쓴다.
     * 반환은 `def` 의 얕은 복사본이고 **`effects` 가 줄마다 민 복사본**이다 [2026-09-22 · R136] — 한 줄 = **시전 단위** `x`:
     *   그 줄 + 스킬의 `id`·`target` + 실효 `hits`·`decay`·`procChance`·`procMult`·`statMult` + (`apply` 줄이면) 거는 걸린 효과를 푼
     *   실효 `stat`·`value`·`dur`·`element`·`ailment` + (걸린 효과를 든 `hit` 줄이면) 같은 것을 `onHit` 에 따로(맞은 대상에게 건다 · 2026-09-28 R177).
     *   실행 함수(대상 표 · 회복 · 창 · 소환 · 불러내기)는 `x` 하나만 받는다. 줄마다 제 슬롯으로 민다:
     *   · `mult_pct` — **배율에 더하지 않는다.** 그 슬롯 능력치의 계수(`formula.statCoef`)를 `statMult` 로 내고 공격은 `공격력 × 배율 × statMult` ·
     *     회복은 `마법 공격력 × 배율 × statMult` · 소환은 `시전자 최대 HP × 배율 × statMult` 가 된다 [2026-09-18 · battle_design §9-2 —
     *     ~~`flat` 으로 더한다(곱이 아니라 합 · 09-10)~~ 폐기]. 슬롯의 `coef` 칸은 안 읽는다 — 계수 모양은 전역 하나다. 복리라 0 이 안 된다.
     *     **몬스터도 같다** [2026-09-22 — 보류 해제]
     *   · 그 밖 칸 — 그 슬롯 능력치마다 **스킬 효과 계수**(`formula.skillAttrCoef` — 1점당 [balance.csv:skill_attr_step_pct] 복리)를 곱한다 [2026-11-30 · R622 —
     *     ~~능력치 × `coef` 를 더한다~~(09-10) 대체 · `coef` 칸은 안 읽는다]:
     *   · `hits` — 곱한 뒤 버림(정수 타수). 공격은 1 아래로 안 내려간다 (타수 슬롯은 데이터에 없다 — 사용자 「타수는 안 민다」)
     *   · `effect_value`·`duration_sec`·확률·배수 — 레벨 몫까지 얹은 크기에 곱하고 **부호를 지킨다.** 음수 디버프(페니턴스·바인드)는 크기가 커진다
     *   · `decay_pct` — 키운 몫만 [balance.csv:skill_decay_cap_pct] 에서 멈춘다. CSV 원값은 로드 검증(100 미만)이 따로 본다
     * **순수** — rng 0 · 입력을 바꾸지 않는다. 소환처럼 능력치가 없으면(`stats` null) 계수가 전부 1 이라 원값 그대로다. 기준 능력치(attr_dmg_pivot)도 원값 그대로다
     * @param def 스킬 정의 · @param stats 기본 능력치 `{str, agi, int, vit, luck, ldr, cha}` 또는 null
     */
    function scaleDef(def, stats, skillTags = null) {
        if (!def) return null;
        return { ...def, effects: def.effects.map(e => enhanceSkillLine(scaleLine(def, e, stats), def, skillTags)) };
    }

    /** 줄 하나를 민다 — `scaleDef` 의 본체. `stats` 가 null 이면 원값 그대로의 시전 단위다(설명창의 `raw`) */
    function scaleLine(def, e, stats) {
        // 칸마다 능력치 계수의 곱 — 슬롯의 `coef` 칸은 어느 칸도 안 읽는다(계수 모양은 전역 둘 · 2026-11-30 R622)
        const mul = {};
        let statMult = 1;
        for (const s of e.scales ?? []) {
            if (!stats) continue;   // 능력치를 모르면(소환 · 설명창의 `raw`) 계수 1 — 원값 그대로
            // 데미지 슬롯은 그 능력치의 데미지 계수를 곱한다 (2026-09-18)
            if (s.field === 'mult_pct') { statMult *= F.statCoef(stats[s.attr]); continue; }
            // 그 밖 칸(지속 · 효과 값 · 감쇠 · 확률 · 배수 · 타수)은 스킬 효과 계수를 곱한다 — 기준 능력치에서 1 · 1점당 [balance.csv:skill_attr_step_pct] 복리 (R622 — ~~능력치 × 계수를 더한다~~ 09-10)
            mul[s.field] = (mul[s.field] ?? 1) * F.skillAttrCoef(stats[s.attr]);
        }
        const k = field => mul[field] ?? 1;
        // 크기에 레벨 몫(`lvAdd` — `resolve` · R216)을 얹고 능력치 계수를 곱한다 · 부호 유지 — 음수 디버프는 크기가 커진다(raw 0 은 + 쪽)
        const grow = (raw, field) => { const a = e.lvAdd?.[field] ?? 0; return (raw < 0 ? -(-raw + a) : raw + a) * k(field); };
        const hits = Math.floor(e.hits * k('hits'));
        const decayK = k('decay_pct');
        // 거는 걸린 효과 — 값 · 시간은 **이 줄의 슬롯**이 민다(S5). 창의 열쇠는 걸린 효과 id(`status`)다
        const st = e.status === null ? null : statuses[e.status];
        const sv = st ? { stat: st.stat, value: grow(st.value, 'effect_value'), dur: grow(st.dur, 'duration_sec'), element: st.element, roundEnd: st.roundEnd, ailment: st.ailment } : null;
        // 창이 맞은 대상에게 거는 상태이상 — 그 행의 원값(슬롯은 창의 값 · 시간만 민다 · 2026-10-16 R250) + **레벨 칸 `hit_value` · `hit_duration_sec`** 몫
        //   (2026-10-29 · R385 — 이그나이트 화상 세기 · 딥 프리즈 스턴 시간 · 부호 유지). 창(`applyStatus`)이 `hit` 으로 싣는다
        const to = st?.hitStatus ? statuses[st.hitStatus] : null;
        const hitGrow = (raw, field) => { const a = e.lvAdd?.[field] ?? 0; return a === 0 ? raw : raw < 0 ? -(-raw + a) : raw + a; };
        if (sv && to) sv.hit = { id: def.id, status: to.id, stat: to.stat, value: hitGrow(to.value, 'hit_value'), dur: hitGrow(to.dur, 'hit_duration_sec'), element: to.element, roundEnd: to.roundEnd, ailment: to.ailment };
        return {
            ...e,
            id: def.id,
            // 그 줄의 대상 — 줄 `target`, `-` 면 스킬 것 (2026-09-24 · R151)
            target: lineTarget(def, e),
            hits: e.effect === 'hit' ? Math.max(1, hits) : hits,
            // 상한은 **슬롯이 키운 몫**에만 건다 — 원값이 상한보다 큰 CSV 가 와도 조용히 깎이지 않게 · 능력치가 기준 아래면 원값보다 작아진다(다른 칸과 같다)
            decay: decayK > 1 ? Math.max(e.decay, Math.min(e.decay * decayK, B.skill_decay_cap_pct)) : e.decay * decayK,
            procChance: grow(e.procChance ?? 0, 'proc_chance_pct'),
            procMult: grow(e.procMult ?? 0, 'proc_mult_pct'),
            statMult,
            // 걸린 효과를 푼 값 — 창의 열쇠는 `status`(걸린 효과 id · `...e` 가 싣는다) · 라운드 경계 규칙 `roundEnd` 도 함께 (2026-09-24 · R151)
            ...(sv && e.effect !== 'hit' ? sv : {}),
            // `hit` 줄이 거는 것은 **맞은 대상에게** 따로 싣는다 — 줄의 `element` 는 타격의 원소라 덮으면 안 된다 (2026-09-28 · R177 · 결빙)
            ...(sv && e.effect === 'hit' ? { onHit: { id: def.id, status: e.status, ...sv } } : {}),
        };
    }

    /**
     * 툴팁 미리보기 (SCREEN_DESIGN §4-2 · 2026-09-08) — **화면이 문장을 만들 재료**다.
     * 공식을 렌더러가 다시 적지 않게 여기서 낸다 (DEV_PLAN 부채 #3 을 늘리지 않는다).
     *
     * ⚠ **감소도 치명도 안 태운다** — 방어·저항·피해 감소는 **대상이 정해져야** 나오는 값이라 미리보기가 될 수 없고,
     *   치명은 굴림이다. 그래서 `amount` 는 `formula.strike` 의 **첫 줄**(데미지 × 스킬 배율 × 능력치 계수 · 2026-09-18)까지이고
     *   그 뒤 단계는 전투가 낸다. 툴팁이 약속하는 것은 「내가 때리는 세기」이지 「상대가 받는 피해」가 아니다.
     * ⚠ **버프는 `amount` 가 `null` 이다** — 버프의 세기는 배율이 아니라 `effect_value` 라서 곱할 것이 없다.
     *   대신 **`parts`** 가 슬롯이 미는 항마다 「원값 · 실효값 · 어느 능력치가 얼마나」를 낸다 [2026-09-10 · R72] —
     *   설명창(2단계)이 이 모양을 그대로 읽는다. 실효값은 전투와 **같은 함수**(`scaleDef`)에서 온다.
     *
     * @param def 스킬 정의 (`defs[id]` 또는 `resolve(inst)`)
     * @param ctx {atkMin, atkMax, matkMin, matkMax, hpMax, period, stats, cdr} — 전부 선택. 모르는 값의 자리는 `null` 로 낸다(화면이 그 조각을 접는다)
     *   · `cdr` — 쓰는 이의 쿨타임 감소(비율). 없으면 0 — `coolSec` 이 표기 쿨과 같아진다 (2026-10-21 · ADR-0703)
     *   · `amount` 의 밑수 — attack `atkMin`~`atkMax` · heal `matkMin`~`matkMax` · summon `hpMax` — **양끝마다 계산해 `{min, max}` 로 낸다**(R90)
     *   · `stats` — 기본 능력치 7종. **`mult_pct` 슬롯이 있는데 없으면** `amount` 는 `null` 이다(고정 항을 모르는 피해는 틀린 숫자다)
     * @returns {{baseSec, coolSec, coolCut, everySec, lossPct, amount, parts}} — `parts.amount`(mult > 0 인 hit·fixed·heal·summon) ·
     *   `parts.{hits, value, dur, decay, procChance, procMult}`(해당 슬롯이 있을 때) · `parts.triggerPower`(발동 피해·보호막의 시전자 계수)
     * @param lineIndex 미리 볼 효과 줄. 기본은 첫 줄이며 도서관과 설명의 둘째 효과는 해당 줄을 지정한다.
     */
    const previewOf = (def, ctx = {}, lineIndex = 0) => {
        const line = def?.effects[lineIndex];
        if (!line) return null;
        const period = ctx.period > 0 ? ctx.period : null;
        const stats = ctx.stats ?? null;
        const raw = scaleLine(def, line, null);   // 원값 그대로의 시전 단위 — `apply` 줄은 걸린 효과의 값 · 시간
        const eff = enhanceSkillLine(scaleLine(def, line, stats), def, ctx.skillTags);
        if (eff.tagDuration && eff.dur) eff.dur *= 1 + eff.tagDuration;
        const tags = {
            duration: eff.tagDuration ?? 0,
            value: line.effect === 'apply' && Number.isFinite(eff.value) ? skillTagBonus(ctx.skillTags, def, 'value') : 0,
        };
        const termsOf = field => (line.scales ?? []).filter(s => s.field === field).map(s => ({ attr: s.attr, coef: s.coef }));
        const parts = {};
        // 한 타 피해 · 회복량 · 벽 HP = 밑수 × 배율 × 능력치 계수 — 계수를 모르면(슬롯이 있는데 stats 가 없다) 숫자를 내지 않는다
        const basis = AMOUNT_BASIS[line.effect] ?? null;
        let amount = null;
        if (basis !== null && line.mult > 0) {
            // 곱하는 능력치의 목록 — 영웅 · 몬스터가 같다(식의 뒤 항 · ADR-0164 · ADR-0298)
            const terms = termsOf('mult_pct');
            // 밑수는 범위다(R90) — 양끝이 다 알려져야 숫자를 낸다. 한쪽이라도 모르면 식으로 접힌다
            const ends = basisEnds(basis, ctx);
            // 자폭은 **고정 피해**라 범위를 굴리지 않는다 [2026-09-21 · battle_design §9-6] — 전투(`skill_effects` EFFECT_TYPES.fixed)가 중앙값을 쓰므로
            //   설명창도 한 점으로 낸다(양끝을 같게). 그래야 툴팁의 수와 실제로 들어오는 수가 같다 · 태그 몫은 곱이라 중앙값을 먼저 잡아도 같다
            if (line.effect === 'fixed' && ends.every(v => Number.isFinite(v))) { const mid = (ends[0] + ends[1]) / 2; ends[0] = mid; ends[1] = mid; }
            const known = ends.every(v => Number.isFinite(v) && v >= 0);
            // 반지 · 전직 태그의 피해 · 회복 몫 — 데미지 % · 치유량 괄호에 더해지는 몫을 밑수에 곱으로 얹는다 (식의 `tagMult` · INTERFACE §2-8)
            let tagMult = 1;
            if (eff.tagDamage && Number.isFinite(ctx.atkPct) && 1 + ctx.atkPct > 0) tagMult *= (1 + ctx.atkPct + eff.tagDamage) / (1 + ctx.atkPct);
            const healMult = ['heal', 'mend', 'cleanse'].includes(line.effect) ? 1 + (ctx.healOut ?? 0) : 1;
            if (eff.tagHeal && healMult > 0) tagMult *= (healMult + eff.tagHeal) / healMult;
            amount = !known || (terms.length > 0 && stats === null) ? null
                : { min: Math.round(ends[0] * line.mult * eff.statMult * healMult * tagMult), max: Math.round(ends[1] * line.mult * eff.statMult * healMult * tagMult) };
            // 식의 중간 값 — 도서관 스킬정보 계산 줄이 그대로 찍는다(화면은 곱하지 않는다 · SCREEN_DESIGN §17) [2026-11-24]
            const attrs = terms.map(x => ({ attr: x.attr, v: stats?.[x.attr] ?? null, mult: stats ? F.statCoef(stats[x.attr]) : null }));
            parts.amount = { value: amount, basis, pct: line.mult, terms, base: known ? { min: ends[0], max: ends[1] } : null, tagMult, healMult,
                statMult: terms.length > 0 && stats === null ? null : eff.statMult, attrs };
        }
        // 슬롯이 미는 나머지 항 — 그 항에 슬롯이 하나라도 있을 때만 키가 선다(`terms` = 그 항을 곱하는 능력치 · `coef` 는 CSV 칸 그대로라 계산에 안 쓴다 · R622)
        for (const [field, key] of Object.entries(SCALE_FIELDS)) {
            if (field === 'mult_pct') continue;               // 배율 항은 위 `parts.amount` 가 든다
            const terms = termsOf(field);
            if (terms.length === 0) continue;
            // 걸린 효과의 값 · 시간 — `hit` 줄이면 맞은 대상에게 거는 효과(`onHit`)의 것이다 (2026-09-28 · R177 · 결빙)
            const of = x => ((key === 'value' || key === 'dur') && x.onHit ? x.onHit[key] : x[key]);
            // 확률은 1(= 100%) 에서 자른다 — `strike` 가 그 상한으로 굴리므로 설명창의 120% 는 틀린 숫자다. `raw`·`scaleDef` 는 안 자른다
            const probability = key === 'procChance' || (key === 'value' && eff.stat === 'imbue');
            const value = stats === null ? null : probability ? Math.min(of(eff), 1) : of(eff);
            const attrs = terms.map(({ attr }) => ({ attr, v: stats?.[attr] ?? null, mult: stats ? F.skillAttrCoef(stats[attr]) : null }));
            const tag = key === 'dur' ? tags.duration : key === 'value' ? tags.value : 0;
            parts[key] = { value, raw: of(raw), terms, attrs, tagMult: 1 + tag };
        }
        // A triggered hit or shield uses the scaled status value and another caster attribute at impact.
        const triggerAttr = EFFECTS[eff.stat]?.attr;
        if (triggerAttr) {
            const v = stats?.[triggerAttr] ?? null;
            const mult = v == null ? null : F.statCoef(v);
            const power = mult == null ? null : eff.value * mult;
            const shield = eff.stat === 'elem_shield';
            const mid = shield && Number.isFinite(ctx.matkMin) && Number.isFinite(ctx.matkMax) ? (ctx.matkMin + ctx.matkMax) / 2 : null;
            parts.triggerPower = {
                raw: raw.value, value: power, tagMult: 1 + tags.value,
                terms: [...(parts.value?.terms ?? []), { attr: triggerAttr }],
                attrs: [...(parts.value?.attrs ?? []), { attr: triggerAttr, v, mult }],
                shield, magicMid: mid, absorb: mid == null || power == null ? null : Math.round(mid * power),
            };
        }
        const everySec = period === null ? null : F.effectiveCd(def.cool, period);
        const coolSec = cooldownSec(B, { cdr: ctx.cdr ?? 0, coolMinus: ctx.coolMinus ?? 0, fx: { skillTags: ctx.skillTags } }, def);   // 쿨 −n초(R432)
        return {
            status: eff.onHit ?? (eff.stat ? eff : null),
            baseSec: def.cool,
            // 실제 쿨 — 전투가 시전 순간 잡는 것과 같은 함수다(쿨감 곱 · 바닥). 전투 중에 쌓이는 쿨감(나태 T2 겹)은 안 든다 (2026-10-21 · ADR-0703)
            coolSec,
            // 실제로 깎인 비율 — 바닥에 걸리면 `ctx.cdr` 보다 작다. 설명창 Alt 식의 쿨감 항 (2026-10-21 · ADR-0704)
            //   쿨감을 안 넘기면(주인을 모르는 자리) `null` — 0 과 가른다 (ADR-0706)
            coolCut: ctx.cdr == null ? null : def.cool > 0 ? 1 - coolSec / def.cool : 0,
            everySec,
            // 실효 쿨이 표기보다 얼마나 밀리는가(비율 · R111) — 0 이면 주기와 정렬이 맞는다
            lossPct: everySec === null ? null : (everySec - def.cool) / def.cool,
            // 한 타 피해(attack) · 회복량(heal) · 벽 HP(summon) — **고정 항 포함** · `{min, max}`(R90). 다단은 **한 타** 값이다 — 총합은 화면이 말하지 않는다
            amount,
            parts,
            tags,
        };
    };

    /**
     * 그 스킬의 수치를 **실제로 미는** 능력치 — 줄 순 · 같은 능력치는 한 번 [2026-11-30 · ADR-1468 · INTERFACE §2-8]. 스킬 설명창 능력치 칩이 읽는다.
     *   ① 데미지 · 회복 · HP 슬롯(`mult_pct`) — 배율이 있는 줄이면 그 능력치의 계수(`formula.statCoef`)를 곱한다(`scaleLine`)
     *   ② 나머지 슬롯 — 그 능력치의 스킬 효과 계수(`formula.skillAttrCoef`)를 곱한다 — 1점당 비율([balance.csv:skill_attr_step_pct])이 0 이 아닐 때 (R622)
     *   ③ 줄이 거는 걸린 효과의 장치가 시전자 능력치 계수를 곱하면 그 능력치(`EFFECTS[stat].attr` — battle.js 의 그 자리가 같은 칸을 읽는다)
     *   전직 노드 변형만 여는 계수(응징 벼락 · 라그나로크 베기 …)는 안 든다 — 스킬 자체의 것만
     */
    const liveAttrs = def => {
        if (!def) return [];
        const out = [];
        const add = a => { if (a && !out.includes(a)) out.push(a); };
        for (const e of def.effects) {
            for (const s of e.scales ?? []) if (s.field === 'mult_pct' ? e.mult > 0 : B.skill_attr_step_pct !== 0) add(s.attr);
            add(e.status ? EFFECTS[statuses[e.status]?.stat]?.attr : null);
        }
        return out;
    };

    /**
     * 목걸이 발동 스킬의 **간격 초** [2026-09-21 · R127 · item_design §1 「목걸이 베이스 옵션」] — `n초마다` 발동의 초 = 그 스킬 쿨타임 × 굴린 배수(`item.proc.v`).
     * 0.1초 단위로 자른다(`battle.js:r1` — 타임라인 시각과 같은 눈금 · 결정론 상수 — INTERFACE §5-3). 스킬을 모르면 null. ⚠ 발동은 전투에 아직 안 걸린다 — 이 값은 설명에만 쓰인다
     */
    const procIntervalSec = (id, mult) => {
        const d = defs[id];
        return d ? Math.round(d.cool * (mult ?? 1) * 10) / 10 : null;
    };

    /**
     * 책이 될 수 있는 스킬 [2026-10-16 · R258 — ~~state.js · battle.js 가 각자 「몬스터 전용이 아니다」~~] — 정의가 있고 · 몬스터 전용이 아니고 ·
     *   **불러내기 줄이 없다**(사제 「소환」 — 영웅은 무리가 없어 안 나간다 · 고블린 일꾼은 GAME_DESIGN §10). 처치 책 · 세이브의 책 · 도서관 도안 · 상단이 같은 함수를 쓴다
     */
    const bookable = id => {
        const d = defs[id];
        return !!d && d.ownerKind !== 'monster' && !d.effects.some(e => e.effect === 'call');
    };

    return { tails, commons, commonValue, ROW_SLOTS, defs, list, statuses, activesFor, resolve, castable, pickReady, tagsOf, equipFit, fitsWeapon, scaleDef, previewOf, liveAttrs, procIntervalSec, bookable, TAGS, DERIVED_TAGS, MAX_TAGS, EPS };
}

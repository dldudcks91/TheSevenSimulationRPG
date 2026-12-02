/**
 * 액티브 **실행** — 시전 · 쿨 · 창 · 배리어 · 회복 · 사건. 정의·배정·선택은 `skill.js`, 종류 표는 `skill_effects.js`.
 *
 * 순수 모듈 — DOM·저장소·시계·Math.random 접근 없음. 시각은 인자(`t`, 초), 난수는 주입(`ctx.rng`).
 * **전역 상태 없음** — `battle.simulate` 가 전투 하나마다 런타임을 새로 만든다. 유닛·타임라인은 만들어 준 쪽 것이고
 *   런타임은 그것을 **제자리에서** 바꾼다(HP·창·배리어·쿨은 전투 안에서만 사는 값이라 세이브에 안 들어간다 · INTERFACE §4).
 *
 * battle_design.md / skill_design.md 확정 규칙:
 *   · 한 차례에 스킬 하나 + 기본 공격 (battle_design §3 · 2026-10-06 R218 — ~~스킬이 기본 공격을 대체~~) — 준비된 것이 없으면 기본 공격만 ·
 *     **마법 무기는 기본 공격이 없다**(R198 — 기다리기는 battle.js). 발동 선택은 rng 를 쓰지 않는다
 *   · 쿨은 실시간 초 (battle_design §6) — 시전 순간 `readyAt = t + cooldownSec`. **전투 시작에 준비된 채다**(파티 = 스테이지 시작 · 라운드를 넘어 잇는다 R429 · 적 = 등장 라운드 시작 · 불러내기 — battle.js `readyCools` 가 박는다 · R515 — ~~한 바퀴부터~~ R427) · 원정 도중 새로 생긴 스킬 · 일으키기로 선 유닛은 지금부터 한 바퀴(`lapCools`)
 *   · 버프 창도 실시간 초 (battle_design §7) — 중첩 없이 재시전은 `until` 갱신, 다른 효과의 같은 stat 은 덧셈
 *   · 창 만료는 행동 순회 **앞에서** 한 번에 (rng 를 안 쓰므로 수열이 밀리지 않는다)
 *   · 회복 밑수는 마법 공격력 **범위** (battle_design §9-1 · §9-2) — **시전마다 양을 한 번 굴린다**(rng 1회 · R90). 능력치 계수(`statMult`)를 곱한다(2026-09-18 — ~~능력치 항 `flat` 을 더한다~~).
 *     받는 쪽의 **체력 회복 +%**(갑옷 나태 · 2026-09-18)가 그 대상만 늘린다
 *   · **스킬 계수** (skill_design §13 · 2026-09-10) — 시전 순간 `SK.scaleDef(def, u.stats)` 로 실효 정의를 한 번 만들고
 *     그 **하는 일 줄**(시전 단위 `x`)을 차례로 실행한다 — 대상 표·회복·버프·소환이 전부 `x` 를 읽는다. 쿨은 원값이다(`cool_sec` 은 슬롯이 못 민다 — §13-1)
 *   · **하는 일은 표가 실행한다** [2026-09-22 · R136 · PLAN_skill_structure] — `skill_effects.js:EFFECT_TYPES[x.effect].run`. ~~`kind` 로 가르던 if 사슬~~ 은 없다.
 *     `castHeal` · `castBuff` · `castSummon` · `castCall` 은 **시전 단위 하나**를 받는다(줄 + 스킬 id · 그 줄의 대상 + 걸린 효과를 푼 값) — 계산 · rng · 이벤트는 그대로다
 *   · **표준 모양** [2026-09-24 · R151 · PLAN_skill_structure 2단계] — 시전 한 번 = **하는 일 줄을 `seq` 순으로**(`cast` — 차례 · 사건이 같이 쓴다) ·
 *     창 열쇠 = **걸린 효과 id**(창이 건 스킬 id `s` 를 들어 이벤트는 그대로) · 사건 스킬은 `fire` 가 쏜다 · **스킬 id 전용 분기는 없다**
 *     (~~결투의 시전자 창 분기~~ → 결투의 둘째 줄 · ~~`battle.js:blast`~~ → `fire` + 하는 일 `fixed`)
 *   · **상태이상** [2026-09-28 · R177 · battle_design §2-4] — 창을 거는 곳은 `applyStatus` 하나다(고른 대상 = `castBuff` · 맞은 대상 = `battle.strikeOnce` 의 결빙).
 *     상태이상 창(`AILMENTS`)만 받는 쪽 시간 감소를 곱한다 · rng 0 · 화상 · 중독은 거는 것마다 창이 서고 가장 센 하나가 적용된다(`applyStrongest` · `syncAilment` · R178) ·
 *     스턴은 창을 건 뒤 `ctx.stun` 이 행동 예약 · 쿨을 민다(battle.js)
 *
 * ⚠ 아직 미확정이라 이 파일이 임시로 두는 것:
 *   사건 훅(`reactions`)은 **발화 지점만** 있고 등록하는 소비자가 아직 없다 — 마스터리 T3 자리 (skill_design §5).
 */

import { createFormula } from './formula.js';
import { procSkillLevel } from './item.js';
import { skillTagBonus } from './skill_tags.js';
import { AILMENTS, CASTS, EFFECT_TYPES, EFFECTS, EVENT_TRIGGERS, FIELD_SKILLS, PICK_TARGETS, barrierExpire, barrierPut, barrierSum, intoxOf, refreshDerived, strongestOf, sumOf, stateOf } from './skill_effects.js';

/** 받는 쪽 넘친 회복 보호막의 조각 id — 죄종 T3 색욕 ③ 노드 id 그대로(출처마다 조각 · R517 · 2026-12-01 R627) */
const LUST_OVERHEAL = 'sin_lust_t3_overheal';

/**
 * 사건 훅 — 유닛이 든 `reactions: [{on, fn}]` 를 **배열 순서대로** 부른다. 등록이 없으면 아무 일도 없다.
 * 핸들러가 rng 를 쓰면 **발화 지점에서** 소비한다 — 그래서 발화 위치가 곧 결정론 계약이다 (INTERFACE §5-2).
 * @returns {{emit: (name: string, unit: object, payload: object) => void}}
 */
export function createHooks() {
    const emit = (name, unit, payload) => {
        for (const r of unit?.reactions ?? []) if (r.on === name) r.fn(unit, payload);
    };
    return { emit };
}

/**
 * 쿨 한 바퀴의 길이(초) — 시전 뒤의 `readyAt` · **원정 도중 새로 생긴 스킬의 첫 준비 시각**(갈아입기) · **일으키기로 선 유닛**(battle.js `lapCools`) · 꺼진 칸의 얼린 쿨이 같은 식을 쓴다 [2026-09-14 · R89 · 개정 2026-11-16 R515 — 전투 시작 · 등장 · 불러내기는 준비된 채라 안 쓴다(~~첫 준비 시각 = 한 바퀴~~ R427)].
 * 쿨감소는 **표기 쿨에 곱**하고(combat_stat:cooldown_reduction) [balance.csv:skill_cd_floor_mult] 배수 밑으로는 안 내려간다 —
 * 0 이면 스킬이 매 차례 나가 예산이 무너진다 (battle_design §6)
 */
export function cooldownSec(B, u, def) {
    const cool = def.cool ?? 0;
    // 쿨타임 −n초(`u.coolMinus` — 직업 T1-2 · 2026-11-09 R432)는 표기 쿨에서 **먼저** 빼고 쿨감 % 를 곱한다 · 바닥은 표기 쿨 × 바닥 배수(같다) — 0 이면 종전 값 그대로
    const cut = (cool - (u.coolMinus ?? 0)) * Math.max(B.skill_cd_floor_mult, 1 - (u.cdr ?? 0) - skillTagBonus(u.fx?.skillTags, def, 'cooldown'));
    const lap = Math.max(cool * B.skill_cd_floor_mult, cut);
    // 늪의 느려짐(`u.coolSlow` — 상대가 든 늪이 건 창 · 2026-11-17 R533)은 다 깎은 쿨에 마지막으로 곱한다 · 0 이면 곱하지 않는다 — 부동소수가 종전과 같다
    return u.coolSlow > 0 ? lap * (1 + u.coolSlow) : lap;
}

/**
 * @param {object} ctx  전투 하나의 문맥 — 전부 `battle.simulate` 가 넘긴다
 *   SK          — skill.js (발동 선택 `pickReady` · 조건 `castable`). 없으면 액티브 없이 기본 공격만 돈다
 *   B           — balance.csv — [balance.csv:skill_cd_floor_mult] 쿨 바닥을 읽는다 · 제 `formula` 를 만든다(고정 피해의 `indirect`)
 *   rng         — 주입 난수. 이 파일이 쓰는 곳은 공격 대상 표의 시작점 굴림과 회복량 굴림(R90)이다
 *   timeline    — 재생용 이벤트 배열 (제자리에 push)
 *   out         — 전투 결과 (여기서는 `casts` 만 센다)
 *   units       — `{party, enemies}`. **`enemies` 는 라운드마다 갈아 끼워지는 속성**이라
 *                 런타임은 항상 `ctx.units.enemies` 를 읽는다(변수로 복사해 두면 옛 라운드를 가리킨다)
 *   strikeOnce  — `(u, target, mult, element, s, sk?, spread?, afterStrike?)` 직격 1회. 기본 공격과 스킬 타격이 같은 함수를 쓴다.
 *                 `afterStrike(landed)` 는 타격 후처리 · 장비 발동 사이에 실행한다(추가타 결빙 · 대상 방어 감소).
 *                 `sk = {statMult, procChance, procMult}` 는 스킬 타격만 넘긴다(공격 대상 표) — 기본 공격은 안 넘긴다(메인 스탯 계수)
 *   pickTarget  — `(u, foes)` 단일 대상 선택 (도발·결투 규칙을 아는 쪽은 battle.js 다)
 *   makeSummon  — `(caster, def)` 소환 유닛 하나. **유닛 생성자는 battle.js 것**이라 만드는 일을 그쪽에 맡긴다
 *   callBand    — `(caster, t) → {units: [표시값], then: [이벤트]}` 불러내기 — 시전자의 무리 중 서 있지 않은 것을 전부 세운다(2026-09-18 · INTERFACE §2-13).
 *                 적 배열 · 오오라 · 보상 표식을 아는 쪽이 battle.js 라 세우는 일을 그쪽에 맡긴다
 *   dealIndirect — `(a, d, dmg, s)` 비직격 고정 피해 한 대상(하는 일 `fixed` · 2026-09-24 R151) — HP 차감 · `blast` 이벤트 · 기여 · 전투불능은
 *                 기여표와 전투불능을 아는 쪽이 battle.js 라 그쪽에 맡긴다
 *   r1          — 타임라인 시각 반올림 (소수 1자리 · INTERFACE §5-3)
 *   EPS         — 준비·만료 판정 허용 오차
 *   hooks       — createHooks() 결과
 *   charmRoll   — `(u, t) → 참/거짓` 매혹(색욕 T4 ② · 2026-12-02 R634) — 그 유닛의 다음 공격 한 번 앞에서 부른다(걸려 있으면 굴리고 걷는다) · 참이면 그 공격의 적 목록이 같은 편 · 없으면 언제나 거짓
 */
export function createSkillRuntime(ctx) {
    const { SK, B, rng, timeline, out, units, r1, EPS, hooks } = ctx;
    const F = createFormula(B);      // 고정 피해의 `indirect` — 무상태 순수 함수라 battle.js 의 것과 같은 값을 낸다 (code_conventions §2)
    // 같은 스킬 둘 — 센 쪽 하나 [2026-11-17 · R246 · skill_design §1-6] — 창 객체 → 그 창을 연 {시전자, 시전 단위} · 그 창에 딸린 약한 쪽 대기열 [{u, x, until}].
    //   창 밖에 둔다 — 창을 복사하는 곳(빼앗기 · 훔치기)이 대기열까지 데려가지 않고, 창을 손으로 걷는 곳(라운드 끝 · 정화 · 쓰러짐)에선 창과 함께 사라진다
    const SRC = new WeakMap(), HELD = new WeakMap();

    const alive = list => list.filter(u => u.hp > 0);
    const alliesOf = u => u.side === 'party'
        ? ctx.partyScope ? units.party.filter(p => p.group === u.group) : units.party
        : units.enemies;
    // 매혹(색욕 T4 ② · 2026-12-02 · R634 · PLAN_sin_t4 §8 D2) — 굴림이 성공한 공격 한 번 동안 그 유닛의 적 목록 = **같은 편(자기 빼고)** ·
    //   대상 고르는 규칙은 그대로(편만 바뀐다) · 버프 · 회복이 읽는 `alliesOf` 는 그대로 · 굴림 · 창 걷기는 battle.js(`ctx.charmRoll`)
    let flipped = null;
    const foesOf = u => (u === flipped ? alliesOf(u).filter(x => x !== u) : u.side === 'party' ? units.enemies : units.party);
    /** 매혹 굴림 — 걸려 있으면 굴리고(굴리면 풀린다) 성공이면 참 · 안 걸렸으면 거짓(rng 0) */
    const charmed = (u, t) => !!ctx.charmRoll?.(u, t);
    /** 그 공격 한 번 동안 편을 뒤집는다 */
    function flipFor(u, run) {
        const was = flipped;
        flipped = u;
        try { return run(); } finally { flipped = was; }
    }

    /** 창 만료 — 행동 순회 **앞에서** 처리한다. rng 를 쓰지 않으므로 수열이 밀리지 않는다 */
    function expire(u, at) {
        let changed = false;
        const wasMax = u.hpMax;     // 최대 HP 를 밀던 창이 닫히면 재생기에 새 값을 줘야 한다 (부채 #50)
        const hp0 = u.hp;           // 닫히기 전 HP — 잘린 HP 를 아는 전직 장치(강신 덤)가 읽는다 (R471)
        const shown = [];           // 이 틱에 낸 `buffEnd` 들 — 조용한 창(`quiet`)은 안 든다
        const ails = new Set();     // 창이 닫힌 화상 · 중독 — 닫은 뒤 가장 센 창을 다시 알린다 (R178)
        const closed = [];          // 닫힌 창 — 닫힌 뒤 할 일이 있는 전직 장치(`ctx.advExpired`)가 읽는다 (2026-11-14 R471)
        const reopen = [];          // 닫힌 창의 대기열에서 이어받을 약한 쪽 — 닫기를 다 마친 뒤 연다 (2026-11-17 R246)
        for (const id of Object.keys(u.buffs)) {
            const b = u.buffs[id];
            if (b.until <= at + EPS) {
                // 같은 스킬의 약한 쪽이 숨어 있었으면 그 남은 시간만큼 이어받는다 (R246 · skill_design §1-6) — 같은 스킬이면 칩을 닫지 않는다(`buff` 가 값 · 시간을 고친다)
                const next = takeHeld(b, at);
                if (next) reopen.push([id, next]);
                // `quiet` = 무기 옵션 창(타격 시 디버프 · R78) — 열 때 이벤트를 안 냈으므로 닫을 때도 안 낸다(재생기는 `s` 로 스킬 이름을 찾는다)
                delete u.buffs[id];
                closed.push(b);
                // 프렌지 겹 이어짐 [2026-10-28 · R372 · skill_design §12-3] — 쌓인 겹을 그 유닛의 **다음 차례**까지 남긴다(`act` 가 지운다 · `applyStatus` 가 잇는다)
                if (b.stat === 'frenzy' && (b.n ?? 0) > 0) u.fzKeep = { s: id, n: b.n };
                // `s` = 그 창을 건 스킬 — 창 열쇠는 걸린 효과 id 다 (2026-09-24 · R151). 손으로 만든 창(`s` 없음)은 열쇠를 쓴다 · 상태이상은 `k` (R178)
                if (!b.quiet && !(next && next.h.x.id === (b.s ?? id))) {
                    const ev = { t: r1(at), e: 'buffEnd', u: u.key, s: b.s ?? id };
                    if (b.ail) ev.k = b.ail;
                    // 진형 붕괴가 풀리면 되돌아간 랭크를 싣는다 — 재생기가 칸을 옮긴다(2026-11-02 R424 · 아래 `end` 가 랭크를 되돌린 값)
                    if (b.stat === 'formation_break') ev.rank = u.rankBase ?? u.rank ?? 0;
                    shown.push(ev); timeline.push(ev);
                } else if (b.ail) ails.add(b.ail);
                // 닫힐 때 할 일이 있는 효과 — 스웜이 뭉친다(`EFFECTS.swarm.end` · 2026-10-29 R380) · 없으면 아무 일도 없다 · rng 0
                EFFECTS[b.stat]?.end?.(rt, u, b, at);
                changed = true;
            }
        }
        // 이어받기 (R246) — 닫힌 창의 대기열에서 가장 센 약한 쪽을 **제 끝 시각 그대로** 연다(시계는 숨어 있는 동안에도 흘렀다) ·
        //   `apply` 를 다시 부른다(보호막 조각 · 최대 HP · 진형 붕괴가 그 창의 값으로 다시 선다) · 남은 대기열은 새 창에 딸린다 · rng 0
        for (const [id, n] of reopen) openWindow(n.h.u, u, n.h.x, id, n.h.until, at, null, undefined, n.rest);
        // 화상 · 중독 — 남은 창 중 가장 센 것을 다시 알린다(이벤트 값은 창에서 오므로 아래 `refreshDerived` 와 순서가 무관하다)
        for (const ail of ails) syncAilment(u, ail, at);
        // 배리어도 같은 조건 — 창이 끝나면 남은 흡수량은 사라진다 (skill_design §9-3) · 끝난 조각만 걷는다(출처마다 조각 · R517) · 걷었으면 `bar`(남은 합)
        if (barrierExpire(u, at, EPS)) timeline.push({ t: r1(at), e: 'bar', u: u.key, amt: barrierSum(u) });
        if (changed) refreshDerived(u);
        // 최대 HP 가 줄었으면 **마지막 `buffEnd`** 가 새 최대치와 잘린 현재 HP 를 싣는다 [2026-09-21 · 부채 #50 · INTERFACE §2-6 · §6].
        //   한 틱에 여러 창이 닫혀도 실린 값은 전부 닫힌 뒤의 상태라 마지막 하나면 족하다 — 재생기는 계산하지 않는다
        if (u.hpMax !== wasMax && shown.length) Object.assign(shown[shown.length - 1], { hpMax: u.hpMax, dhp: u.hp });
        // 전직 장치의 닫힌 뒤 [2026-11-14 · R471] — 잔상 · 되돌려 받기 · 터짐 · 잘린 HP 보호막 · 마지막 한 발 · 풀린 상태이상 회복 · 장치가 없으면 아무 일도 없다
        if (closed.length) ctx.advExpired?.(u, closed, hp0, at);
    }

    /**
     * 고르는 대상 — heal · apply(버프 · 적에게 거는 창 · 오오라) · 고정 피해가 쓴다(`x.target` — 그 줄의 대상).
     *   고르는 규칙은 등록표 `PICK_TARGETS` 가 든다(2026-09-24 · R151 — ~~여기 있던 switch~~) · **전부 결정론이라 rng 를 한 번도 안 쓴다**
     *   (INTERFACE §5-2 — 대상 선택이 굴림을 쓰는 것은 공격 표의 단일 · 순환 · 연쇄뿐이다). 모르는 대상은 시전자 하나다(로드가 막는다 — 손으로 만든 시전 단위만 온다)
     */
    function targetsOf(u, x) {
        const t = PICK_TARGETS[x.target];
        return t ? t.pick(rt, u) : [u];
    }

    /**
     * 회복 — 마법 공격력 **굴림** × 배율 **× 능력치 계수**. 대상은 `targetsOf` 가 정한다(결정론). **rng 1회** —
     * 시전 한 번에 한 번 굴려 대상 전원이 같은 양을 받는다 (battle_design §9-1 · §9-2 · R90).
     * `def` 는 `scaleDef` 가 낸 시전 단위(`heal` 줄)다 — `statMult` 가 없으면 1 로 읽는다 (2026-09-18 — ~~`+ flat`~~)
     */
    /**
     * 거는 쪽의 회복량 증가 — 장비(`healOut` · 사제 무기 시기 ②) + **도감 Lv2**(그 종족이 나온 라운드 동안 파티 · `units.codexRound.heal` · 2026-10-22 R314).
     *   둘 다 없으면 0 이라 아래 곱이 ×1 — 종전 값
     */
    const healOutOf = u => (u.healOut ?? 0) + (u.side === 'party' ? units.codexRound?.heal ?? 0 : 0);

    function castHeal(u, def, t) {
        const matk = u.matkMin + rng() * (u.matkMax - u.matkMin);   // 회복량 굴림 — 대상 선택 앞 · 양끝이 같아도 1회 (R90)
        // 배율은 비율 (R111) · 능력치 계수는 곱 (2026-09-18) · **회복량 증가**(거는 쪽 — 사제 무기 시기 ② · 2026-10-05 R208)는 곱 — 0 이면 ×1 이라 종전 값
        const ho = healOutOf(u) + (def.tagHeal ?? 0);
        const amt = Math.round(matk * def.mult * (def.statMult ?? 1) * (ho ? 1 + ho : 1));
        const targets = targetsOf(u, def);
        for (const tgt of targets) {
            // 받는 쪽의 체력 회복 +%(갑옷 나태 · 2026-09-18) — 그 대상만 늘어난다 · 이벤트의 `amt` 가 받은 양이다. 0 이면 종전과 같다(rng 0)
            const got = tgt.recv ? Math.round(amt * (1 + tgt.recv)) : amt;
            overheal(u, tgt, got, t);
            tgt.hp = Math.min(tgt.hpMax, tgt.hp + got);
            timeline.push({ t: r1(t), e: 'heal', a: u.key, d: tgt.key, amt: got, dhp: tgt.hp, s: def.id });
        }
    }

    /**
     * 넘친 회복 → 보호막 — 넘친 몫 × 값을 그 대상의 배리어 조각 `s` 에 더한다 · 시간 [balance.csv:advance_overheal_shield_sec] ·
     *   그 조각이 있으면 양을 더하고 시간을 새로 · 다른 조각은 그대로(R517) · `cap` 이 있으면 그 조각을 거기서 자른다 · 세웠으면 조각 합 · 아니면 null · rng 0.
     *   주는 쪽(사제 T4 넘치는 잔 · 비숍 3 — `overheal`)과 받는 쪽(색욕 T3 ③ — `healedOverPut`)이 **같은 판정**을 쓴다 (2026-12-01 · PLAN_sin_t3 §3-2 · R627)
     */
    function overShieldPut(tgt, s, over, v, t, cap = Infinity) {
        if (!(v > 0) || !(over > 0)) return null;
        const amt = Math.round(over * v);
        if (!(amt > 0)) return null;
        return barrierPut(tgt, s, amt, t + B.advance_overheal_shield_sec, true, cap);
    }
    /**
     * 받는 쪽 넘친 회복 → 보호막(죄종 T3 색욕 ③ 넘치는 품 · `adv.overheal_shield_pct` · 2026-12-01 · R627) — 그 유닛이 받은 회복의 넘친 몫(`over`) × 값 → 조각
     *   `sin_lust_t3_overheal` · 상한 = 최대 HP × [balance.csv:mastery_lust_t3_overheal_cap_pct] · 조각 합 또는 null(값이 없거나 넘친 몫이 없다) · rng 0.
     *   회복을 넣기 **전**에 부른다 — 넘친 몫 = 받는 양 − (hpMax − hp)
     */
    function healedOverPut(tgt, over, t) {
        const v = tgt.adv?.overheal_shield_pct ?? 0;
        if (!(v > 0)) return null;
        return overShieldPut(tgt, LUST_OVERHEAL, over, v, t, Math.round(tgt.hpMax * B.mastery_lust_t3_overheal_cap_pct));
    }
    /**
     * 위와 같고 **조각 합이 바뀌었으면** `bar` 이벤트를 낸다 — 타격 밖의 회복(재생 · 물약 · 처치 회복 · 회복 스킬 · 장치 회복)이 쓴다.
     *   상한에 닿은 조각은 시간만 새로 하고 합이 그대로라 이벤트를 안 낸다(가득 찬 채 도는 재생이 틱마다 이벤트를 쌓지 않게)
     */
    function healedOver(tgt, over, t) {
        const was = barrierSum(tgt);
        const sum = healedOverPut(tgt, over, t);
        if (sum !== null && sum !== was) timeline.push({ t: r1(t), e: 'bar', u: tgt.key, amt: sum });
    }
    /**
     * 넘친 회복 → 보호막(공통 줄 비숍 3 · 사제 T4 넘치는 잔 · `adv.overheal_shield` · R471) — 주는 쪽 · 조각 `adv:overheal` ·
     *   받는 쪽(색욕 T3 ③)도 같은 회복의 넘친 몫으로 제 조각을 세운다(출처마다 조각 · 둘 다 붙을 수 있다) · `bar` · 값이 없으면 아무 일도 없다 · rng 0
     */
    function overheal(u, tgt, got, t) {
        const over = got - (tgt.hpMax - tgt.hp);
        const sum = overShieldPut(tgt, 'adv:overheal', over, u.adv?.overheal_shield ?? 0, t);
        if (sum !== null) timeline.push({ t: r1(t), e: 'bar', u: tgt.key, amt: sum });
        healedOver(tgt, over, t);
    }

    /**
     * 지우기 [2026-11-13 · R471 · advance_tree_draft §7 정화] — 고른 아군(`targetsOf`)마다 상태이상(`ail`) · 상대 편이 건 창(`foe`)을 **전부** 지우고
     *   지운 것이 있던 아군만 회복한다 — 회복량은 `castHeal` 과 같은 식 · 같은 굴림(시전 한 번에 **rng 1회** · 대상 고르기 앞).
     *   지운 창마다 `buffEnd`(상태이상은 `k`) · 파생값을 다시 쓴다 · 지운 수를 돌려준다
     */
    function castCleanse(u, def, t) {
        const matk = u.matkMin + rng() * (u.matkMax - u.matkMin);
        const ho = healOutOf(u) + (def.tagHeal ?? 0);
        const amt = Math.round(matk * def.mult * (def.statMult ?? 1) * (ho ? 1 + ho : 1));
        let n = 0;
        for (const tgt of targetsOf(u, def)) {
            const gone = Object.entries(tgt.buffs).filter(([, b]) => b.ail || b.foe);
            if (!gone.length) continue;
            const ails = new Set();
            for (const [id, b] of gone) {
                delete tgt.buffs[id];
                EFFECTS[b.stat]?.end?.(rt, tgt, b, t);
                if (b.ail && AILMENTS[b.ail]?.stack === 'strongest') ails.add(b.ail);
                else if (!b.quiet) timeline.push({ t: r1(t), e: 'buffEnd', u: tgt.key, s: b.s ?? id, ...(b.ail ? { k: b.ail } : {}) });
                if (b.ail === 'stun') ctx.unstun?.(tgt, t);
            }
            for (const ail of ails) syncAilment(tgt, ail, t);
            n += gone.length;
            refreshDerived(tgt);
            ctx.advCleansed?.(u, tgt, gone, t);   // 정화 변형 · 덤 — 되돌리기 · 면역 · 쿨 · `gone` = 지운 [열쇠, 창] (2026-11-14 R471)
            const got = tgt.recv ? Math.round(amt * (1 + tgt.recv)) : amt;
            healedOver(tgt, got - (tgt.hpMax - tgt.hp), t);   // 색욕 T3 ③ — 받는 쪽 넘친 몫 (R627)
            tgt.hp = Math.min(tgt.hpMax, tgt.hp + got);
            timeline.push({ t: r1(t), e: 'heal', a: u.key, d: tgt.key, amt: got, dhp: tgt.hp, s: def.id });
        }
        return n;
    }

    /**
     * 자기 회복 — 시전자 **최대 HP** × 배율 × 능력치 계수 [2026-10-16 · 리커버리 · skill_design §12-3]. **굴리지 않는다(rng 0)** —
     *   마법 공격력이 없는 직업(전사)의 회복이라 밑수가 최대 HP 다. 회복량 증가(거는 쪽) · 체력 회복 +%(받는 쪽)는 `castHeal` 과 같다 · 이벤트도 `heal` 이다
     */
    function castMend(u, def, t) {
        const ho = healOutOf(u) + (def.tagHeal ?? 0);
        const amt = Math.round(u.hpMax * def.mult * (def.statMult ?? 1) * (ho ? 1 + ho : 1));
        for (const tgt of targetsOf(u, def)) {
            const got = tgt.recv ? Math.round(amt * (1 + tgt.recv)) : amt;
            healedOver(tgt, got - (tgt.hpMax - tgt.hp), t);   // 색욕 T3 ③ — 받는 쪽 넘친 몫 (R627)
            tgt.hp = Math.min(tgt.hpMax, tgt.hp + got);
            timeline.push({ t: r1(t), e: 'heal', a: u.key, d: tgt.key, amt: got, dhp: tgt.hp, s: def.id });
        }
    }

    /**
     * 버프 창 — 중첩 없음, 같은 효과 재시전은 `until` 갱신. 창 밖에 만들 것이 있는 효과는 표의 `apply` 가 한다.
     * **적에게도 건다** — 대상이 적 쪽(`PICK_TARGETS[..].side = enemy`)이면 음수 값의 디버프다 [사용자 확정 2026-09-09].
     * 창에 함께 싣는 것 — `element`(평타 부여가 무슨 원소로 때리나) · `by`(지목한 자가 누구인가) · `s`(건 스킬 — 이벤트의 `s`) · `roundEnd`(라운드 경계 규칙).
     * `def` 는 `scaleDef` 가 낸 시전 단위(`apply` 줄)다 — **걸린 효과를 푼 값**이라 창의 `stat`·`v`·`until`·`element`·`roundEnd` 가 그 행이고(`v`·`until` 은 능력치로 민 값 · 2026-09-10),
     *   **창의 열쇠는 걸린 효과 id**(`def.status`)다 [2026-09-24 · R151 — ~~거는 스킬 id~~ 는 한 스킬이 한 유닛에 효과 둘을 걸면 뒤 줄이 앞 줄을 덮었다] —
     *   같은 효과 재시전 = 갱신 · 다른 효과의 같은 능력치 = 덧셈 (S2-a). 손으로 만든 시전 단위(`status` 없음)는 스킬 id 를 열쇠로 쓴다
     */
    function castBuff(u, def, t) {
        for (const tgt of targetsOf(u, def)) applyStatus(u, tgt, def, t);
        // ~~결투면 시전자에게 같은 until 의 dr_pct 창을 연다~~ — 2026-09-24 R151 결투의 **둘째 줄**(`kni_duel_guard` · `self`)이 건다. 스킬 id 전용 분기는 없다
    }

    /**
     * 걸린 효과 하나를 **대상 하나에** 건다 [2026-09-28 · R177 — `castBuff` 의 몸통을 뗐다] — 고른 대상(`castBuff`)과 **맞은 대상**(`battle.strikeOnce` 의
     *   `sk.onHit` — 결빙 · battle_design §2-4)이 같이 쓴다. `x` = 걸린 효과를 푼 모양(`id` 건 스킬 · `status` · `stat` · `value` · `dur` · `element` · `roundEnd` · `ailment`).
     * 시간 — 버프 지속시간 +%(반지 · 목걸이 공통옵션 · 2026-09-21 · R127)는 **거는 쪽** 값이다(적에게 거는 창도 같다 · 0 이면 종전과 같다).
     *   **상태이상**(`AILMENTS`)이면 **받는 쪽** 시간 감소를 한 번 더 곱하고, 0 이하가 되면 안 건다(이벤트도 없다). 감소가 0 이면 곱하지 않는다 — 부동소수가 종전과 같다.
     * 같은 열쇠의 창을 **다른 스킬**이 걸었었으면 옛 `s` 의 `buffEnd` 를 먼저 낸다 — 재생기가 칩을 `s` 로 들어서, 안 내면 옛 칩이 남는다(조용한 창 제외).
     * 같은 열쇠의 창을 **다른 시전자**가 걸어 두었으면 **센 쪽 하나**만 선다 — 약한 쪽은 대기열에서 제 시계로 흐르다 센 쪽이 끝나면 이어받는다(2026-11-17 R246). rng 0
     */
    function applyStatus(u, tgt, x, t) {
        // 버프 지속시간 +% — 장비 + **도감 Lv2**(그 종족이 나온 라운드 동안 파티가 거는 창 · `units.codexRound.buff` · 2026-10-22 R314) · 없으면 0 을 더해 종전 값
        let dur = x.dur * (1 + (u.buffDur ?? 0) + (x.tagDuration ?? 0) + (u.side === 'party' ? units.codexRound?.buff ?? 0 : 0));
        const ail = x.ailment ? AILMENTS[x.ailment] : null;
        // 결빙이 안 통하는 종족(`tgt.noFreeze` — 데몬 · 2026-11-17 R526 · monster_design §3-1) — 결빙 창을 안 받는다 · 이벤트도 없다 ·
        //   거는 길(냉기 스킬 · 콜드 애로우 · 프로스트 아머 · 딥 프리즈)이 모두 여기를 지난다 · 확률 굴림은 부르는 쪽에서 이미 끝나 rng 순서는 그대로
        if (x.ailment === 'freeze' && tgt.noFreeze) return;
        // 거는 쪽의 시간 증가 [2026-10-05 · R208 · item_design §1 「마법사 · 사제 무기」] — 상태이상 = `statusDur`(마법사 시기 ③) ·
        //   **다른 편에 거는** 상태이상 아닌 창 = `debuffDur`(사제 시기 ③). 0 이면 곱하지 않는다 — 부동소수가 종전과 같다
        //   도감 Lv2 [2026-10-22 · R314] — 파티가 **그 종족에** 거는 상태이상은 그 유닛이 든 종족 몫을 `statusDur` 에 더한다
        const sd = ail ? (u.statusDur ?? 0) + (u.side === 'party' ? tgt.codex?.fight.status_dur_pct ?? 0 : 0) : 0;
        if (ail ? sd : (u.debuffDur && tgt.side !== u.side)) dur *= 1 + (ail ? sd : u.debuffDur);
        const cut = ail ? (tgt[ail.cut] ?? 0) : 0;
        if (cut) dur *= 1 - cut;
        // 매력 — 받는 상태이상 · **상대 편이 건** 창의 시간 [2026-10-24 · R346 · battle_design §2-4 「털어내는 능력치」] · 장비 감소와 곱 ·
        //   아군이 건 창은 안 줄인다 · 경직은 여기를 안 지난다(타격 회복 몫) · 0 이면 곱하지 않는다 — 부동소수가 종전과 같다
        if (tgt.ddr && (ail || tgt.side !== u.side)) dur *= 1 - tgt.ddr;
        // 도취(색욕 T4 ③ · 2026-12-02 R634) — 매력과 같은 자리에 반대 방향 · **새로** 걸리는 것만(이미 걸린 창은 그대로) · 도취 창 자신은 battle.js 가 바로 걸어 여기를 안 지난다 ·
        //   경직은 여기를 안 지난다 · 걸려 있지 않으면 곱하지 않는다 — 부동소수가 종전과 같다
        if (ail || tgt.side !== u.side) { const ix = intoxOf(tgt); if (ix) dur *= 1 + ix; }
        // 전직 장치의 받는 쪽 · 거는 쪽 [2026-11-14 · R471] — 클렌징 · 금강(시간 감소 · 첫 하나 막기 · 털어내기) · 라그나로크(감소 · 면역) · 정화 면역 · 사자후(제 편 버프 시간) ·
        //   파문(버프 못 받음) · 휠윈드 덤(스턴 시간) — 0 이하를 돌려주면 안 건다 · 장치가 없으면 그대로(rng 0)
        if (ctx.advStatus) dur = ctx.advStatus(u, tgt, x, dur, t, ail);
        if (!(dur > 0)) return;
        let until = t + dur;
        // 스턴 — **한 번 시전에 같은 대상에게 한 번** [2026-11-13 · R471 · advance_tree_draft §2] — 다단히트 · 정신 집중(방 전부)은 시전 장부(`stunned`)가 든다 · 장부가 없으면(창 · 늘 켜진 타격) 종전 그대로
        if (ail?.hold) {
            const led = u.chan?.stunned ?? (struck?.u === u ? struck.stunned : null);
            if (led) { if (led.has(tgt)) return; led.add(tgt); }
        }
        // 화상 · 중독 · 결빙 — 거는 것마다 창이 제 시간으로 흐르고 가장 센 하나만 적용된다 (2026-09-28 · R178 · battle_design §2-5 · 결빙 2026-11-13 R471)
        if (ail?.stack === 'strongest') { applyStrongest(u, tgt, x, until, t); return; }
        // 상태이상(`one`)의 열쇠는 상태이상 이름 — 세기가 다른 행이 걸어도 창 하나다 (R178)
        const key = ail ? x.ailment : (x.status ?? x.id);
        const old = tgt.buffs[key];
        // 스턴은 또 걸리면 **늦게 끝나는 쪽** — 더하지도 줄이지도 않는다 (battle_design §2-7)
        if (ail?.hold && old) until = Math.max(until, old.until);
        // 같은 스킬 둘 — **센 쪽 하나** [2026-11-17 사용자 · R246 · skill_design §1-6] — 같은 열쇠의 창을 **다른 시전자**가 걸어 두었으면 값의 크기로 견준다
        //   (같으면 늦게 끝나는 쪽). 약한 쪽은 창 밖 대기열(`HELD`)에서 제 시계로 흐르고 센 쪽이 끝나면 남은 시간만큼 이어받는다(`expire`).
        //   같은 시전자의 재시전 · 상태이상 · 조용한 창 · 끝없는 창(오오라 — battle.js `castAura` 가 견준다)은 종전대로 덮는다 · rng 0
        let held = old ? (HELD.get(old) ?? []).filter(h => h.until > t + EPS) : [];
        if (!ail && old && !old.quiet && old.until !== Infinity && old.by !== u.key) {
            held = held.filter(h => !(h.u === u && h.x.id === x.id));   // 같은 시전자 · 같은 스킬의 옛 대기는 이번 것이 대신한다
            if (!stronger(x.value, until, old.v, old.until)) { held.push({ u, x, until }); HELD.set(old, held); return; }
            const src = SRC.get(old);
            if (src && old.until > t + EPS) held.push({ u: src.u, x: src.x, until: old.until });
        }
        openWindow(u, tgt, x, key, until, t, ail, old, held);
    }

    /** 세기 견주기 — 값의 크기 · 같으면 늦게 끝나는 쪽(같은 끝이면 새 것) (R246) */
    function stronger(v, until, ov, oUntil) {
        const m = Math.abs(Number.isFinite(v) ? v : 0), om = Math.abs(Number.isFinite(ov) ? ov : 0);
        return m > om || (m === om && until >= oUntil);
    }

    /** 대기열에서 아직 안 끝난 가장 센 것 하나와 나머지 — 없으면 null (R246) */
    function takeHeld(b, at) {
        const list = (HELD.get(b) ?? []).filter(h => h.until > at + EPS);
        if (!list.length) return null;
        let best = list[0];
        for (const h of list) if (h !== best && stronger(h.x.value, h.until, best.x.value, best.until)) best = h;
        return { h: best, rest: list.filter(h => h !== best) };
    }

    /**
     * 창 하나를 연다 — `applyStatus` 의 꼬리 · 대기열에서 이어받는 창(`expire`)이 같이 쓴다 (2026-11-17 R246 — 몸통을 뗐다 · 동작은 종전 그대로).
     *   `old` = 그 열쇠에 있던 창(이어받기면 없다) · `held` = 이 창에 딸린 대기열(약한 쪽들) · rng 0
     */
    function openWindow(u, tgt, x, key, until, t, ail, old, held) {
        // 적진에 까는 창(`FIELD_SKILLS` · 2026-11-18 R550) — 시전자 자신에게 건 창만 · 이 창은 `buff` 를 안 내고 battle `fieldSync` 가 상대 편 칩을 맞춘다
        const field = !ail && tgt === u && FIELD_SKILLS.has(x.id);
        // 다른 스킬이 갱신하면 옛 칩을 닫는다 — 상태이상은 재생기가 `k` 로 칩을 들어 필요 없다 (R178)
        if (!ail && old && !old.quiet && (old.s ?? key) !== x.id) timeline.push({ t: r1(t), e: 'buffEnd', u: tgt.key, s: old.s ?? key });
        const wasMax = tgt.hpMax;
        tgt.buffs[key] = { stat: x.stat, v: x.value, until, element: x.element ?? null, by: u.key, s: x.id, roundEnd: x.roundEnd ?? 'keep', ...(ail ? { ail: x.ailment } : {}),
            // 상대 편이 건 창 — 지우기(정화 · `castCleanse`)와 그 조건(`ally_ailed`)이 읽는다 (2026-11-13 R471)
            ...(tgt.side !== u.side ? { foe: true } : {}),
            // 원소 부여 창(이그나이트 · 딥 프리즈 · 서지 · 2026-10-16 R250)은 창 동안 거는 상태이상을 든다 — `battle.strikeOnce` 가 읽는다
            ...(x.hit ? { hit: x.hit } : {}),
            // 오오라 피해 창(인페르노 · 2026-11-13 R462)은 걸 때의 반지 태그 데미지를 든다 — `battle.pulseTick` 이 데미지 % 괄호에 더한다
            ...(x.tagDamage ? { tagDmg: x.tagDamage } : {}),
            // 적진에 까는 창(인페르노 · 블리자드 · 2026-11-18 R550) — 시전자가 들고 셈하되 조용하다(칩 · 이벤트 없음 · 버프로 안 센다) · 칩은 battle `fieldSync` 가 상대 편에 단다
            ...(field ? { field: true, quiet: true } : {}) };
        // 센 쪽 하나 (R246) — 이 창이 대기열로 밀려나도 다시 열 수 있게 시전자 · 시전 단위를 창 밖에 둔다 · 딸린 약한 쪽들도 · 창 객체 모양은 그대로
        SRC.set(tgt.buffs[key], { u, x });
        if (held?.length) HELD.set(tgt.buffs[key], held);
        // 프렌지 — 창이 끝난 뒤 첫 차례에 다시 걸면 남긴 겹에서 시작한다 [2026-10-28 · R372] · 남긴 것이 없으면 0 부터(종전) · 파생값은 아래 `refreshDerived` 가 민다
        if (x.stat === 'frenzy' && tgt.fzKeep?.s === key) { tgt.buffs[key].n = tgt.fzKeep.n; delete tgt.fzKeep; }
        const ev = { t: r1(t), e: 'buff', u: tgt.key, s: x.id, stat: x.stat, v: x.value, until: r1(until) };
        if (ail) ev.k = x.ailment;
        // 스턴 — 행동 예약 · 스킬 쿨을 미는 일은 그것을 아는 battle.js 가 한다. 민 쿨 초를 재생기에 싣는다
        if (ail?.hold) ev.cd = r1(ctx.stun?.(tgt, until) ?? 0);
        EFFECTS[x.stat]?.apply?.(rt, tgt, x, until, ev);
        if (x.stat === 'elem_shield') ctx.advShield?.(u, tgt, x, until);   // 원소 보호막 — 흡수량은 시전자를 아는 battle.js 가 잰다 (R471)
        // **밀고 나서 싣는다** — 최대 HP 를 미는 창(`hp_max_pct`)은 `refreshDerived` 가 새 최대치를 쓰고 넘친 HP 를 자른 **뒤**의 값이어야 한다
        //   [2026-09-21 · 부채 #50 · INTERFACE §2-6 · §6]. 재생기는 계산하지 않으므로 안 실으면 옛 최대치를 든 채 현재 HP 만 갱신해 `118 / 103` 이 된다
        refreshDerived(tgt);
        if (tgt.hpMax !== wasMax) Object.assign(ev, { hpMax: tgt.hpMax, dhp: tgt.hp });
        // 적진에 까는 창(R550) — 시전자 칩 대신 상대 편 칩을 이 자리(그 `buff` 를 냈을 자리)에서 맞춘다 · rng 0
        if (field) ctx.fieldOpened?.();
        else timeline.push(ev);
    }

    /**
     * 화상 · 중독 한 번 [2026-09-28 · R178 · battle_design §2-5 · §2-6] — 창 열쇠 = `status_id@시전자` 라 **같은 시전자의 같은 행**만 그 창을 새로 걸고
     *   나머지는 제 시간으로 따로 흐른다. 창은 조용하다(`quiet`) — 이벤트는 `syncAilment` 가 가장 센 창이 바뀔 때만 낸다.
     *   값 — 화상 = 행의 값(받는 피해 증가 · 비율) + 받는 회복 감소 [balance.csv:burn_heal_cut] · 중독 = **초당 피해를 지금 굳힌다**(시전자 데미지 중앙값 × 행의 값).
     *   시전자가 없는 중독(헬 장 디버프 — battle.js `curseCast` · 2026-10-28 · R366)은 굳힌 초당 피해 `x.dps` 를 그대로 쓴다. rng 0
     */
    function applyStrongest(u, tgt, x, until, t) {
        // 결빙 세기 — 거는 쪽의 공통 줄 「내가 건 결빙 세기」(`adv.freeze_power` · 프로스트 · R471)를 공속 감소 크기에 더한다
        const v = x.stat === 'poison' ? x.dps ?? ((u.atkMin ?? 0) + (u.atkMax ?? 0)) / 2 * x.value
            : x.ailment === 'freeze' && u.adv?.freeze_power ? x.value - u.adv.freeze_power : x.value;
        const win = { stat: x.stat, v, until, element: x.element ?? null, by: u.key, s: x.id, roundEnd: x.roundEnd ?? 'keep', ail: x.ailment, quiet: true };
        if (x.stat === 'burn') win.cut = B.burn_heal_cut;
        tgt.buffs[`${x.status ?? x.id}@${u.key}`] = win;
        refreshDerived(tgt);
        syncAilment(tgt, x.ailment, t);
    }

    /**
     * 화상 · 중독의 이벤트 [2026-09-28 · R178] — **적용 중인 가장 센 창**(`strongestOf`)이 지난번에 알린 것과 다르면 `buff`(`k` · 새 `s` · `v` · `until`),
     *   다 끝났으면 `buffEnd` 하나. 센 것이 끝나고 약한 것이 이으면 `buff` 가 새 `until` 로 다시 온다. 알린 것은 유닛의 `ailShown` 이 든다. rng 0
     */
    function syncAilment(u, ail, t) {
        const best = strongestOf(u, ail);
        u.ailShown ??= {};
        const shown = u.ailShown[ail];
        if (!best) {
            if (!shown) return;
            delete u.ailShown[ail];
            timeline.push({ t: r1(t), e: 'buffEnd', u: u.key, s: shown.s, k: ail });
            return;
        }
        const until = r1(best.until);
        if (shown && shown.s === best.s && shown.v === best.v && shown.until === until) return;
        u.ailShown[ail] = { s: best.s, v: best.v, until };
        const ev = { t: r1(t), e: 'buff', u: u.key, s: best.s, k: ail, stat: best.stat, v: best.v, until };
        if (best.cut !== undefined) ev.cut = best.cut;
        timeline.push(ev);
    }

    /**
     * 소환 — **HP 를 가진 유닛**을 아군 배열에 세운다 (skill_design §12-6 프로즌월).
     * 유닛은 행동하지 않고 **대상 풀에만 들어간다** — 그래서 적의 무작위 대상 굴림의 모집단이 커지고
     *   파티 각자의 피격 확률이 내려간다. 그 희석이 이 스킬의 파워다.
     * ⚠ 라운드가 끝나면 사라진다 — 걷어내는 쪽은 battle.js 의 `beginRound` 다.
     */
    function castSummon(u, def, t) {
        const unit = ctx.makeSummon(u, def);
        if (!unit) return;
        // Party-scoped ally queries return a filtered view; summons must join the owning side's target pool.
        (u.side === 'party' ? units.party : units.enemies).push(unit);
        timeline.push({ t: r1(t), e: 'summon', u: u.key, d: unit.key, s: def.id, hpMax: unit.hpMax });
    }

    /**
     * 불러내기 — **몬스터 전용** (skill_design §12-9 · INTERFACE §2-13 · 2026-09-18). 시전자의 무리(`band`) 중
     *   서 있지 않은 것(아직 안 나왔거나 쓰러진 것)을 **한 번에 전부** 세운다 — 벽(`castSummon`)과 달리 **진짜 몬스터**다.
     *   세우는 일은 battle.js(`callBand`)가 하고 여기는 이벤트만 남긴다. 발동 조건 `band_missing` 이 빈 부름을 막는다 · rng 0
     */
    function castCall(u, def, t) {
        const { units, then } = ctx.callBand(u, t);
        if (!units.length) return;
        timeline.push({ t: r1(t), e: 'call', u: u.key, s: def.id, units });
        // 새로 선 유닛의 오오라 창 — `call` 뒤에 낸다(재생기는 카드가 서야 창을 단다 · `round` 뒤의 오오라와 같은 규칙)
        for (const ev of then) timeline.push({ t: r1(t), ...ev });
    }

    /**
     * 기본 공격 — **평타 부여 창이 여기서 읽힌다** (skill_design §12-4·§12-5 인챈트 · 관통 사격 · 독화살).
     *   `attack_splash`  단일 → 광역. 그때 배율이 창 합(비율)이다 (창이 없으면 1배 단일)
     *   `onhit_element`  때린 대상마다 원소 추가타 1회(`onhitExtra`) — **물리 스킬 시전도 같은 추가타를 낸다**(`cast` · 2026-10-02 R201)
     * ⚠ 창이 켜지면 타격 수가 늘어 rng 소비도 는다 — 창이 없을 때의 수열은 종전과 **완전히 같다**
     * @param forced 대상을 정해 준다 — **반격**이 때린 쪽을 넘긴다(battle.strikeOnce · 2026-09-18) · **스킬 차례**는 그 스킬의 기준 대상을 넘긴다(`act` · R317).
     *   주면 타겟 굴림(`pickTarget`)을 **안 쓰고** 그 대상이 쓰러져 있으면 치지 않는다 ·
     *   광역 창이 켜져 있으면 평타처럼 적 전원이다(「반격은 평타와 모든 로직이 같다」 · 사용자)
     */
    function basicAttack(u, t, foes, forced = null, scale = 1) {
        const splash = sumOf(u, 'attack_splash');
        // 체인 드로우(`chain_splash` · 2026-11-14 R471) — 주 대상은 1배 · 나머지 적 전원은 창 값 · 평타 광역(`attack_splash`)이 있으면 그쪽이 먼저다
        const chain = splash > 0 ? 0 : sumOf(u, 'chain_splash');
        // 평타 대상 — 지정(반격 · 스킬의 기준 대상)이 먼저 · 전직 장치가 고르면 그 대상(퀵 드로우 흩어짐 · 오버드로우 HP 최다 — `ctx.advBasicPick` · 창이 없으면 null) · 아니면 평소 규칙
        const lead = splash > 0 ? null : forced ?? ctx.advBasicPick?.(u, foes) ?? ctx.pickTarget(u, foes);
        const targets = splash > 0 ? foes.slice() : chain > 0 ? [lead, ...foes.filter(f => f !== lead)] : [lead];
        // 평타 피해 % [2026-10-16 · R247 · 퀵 드로우 · 오버드로우] — 평타 배율에 곱한다(원소 추가타 · 스킬은 안 받는다). 창이 없으면 곱하지 않는다 — 종전 값 그대로
        // 평타 데미지 % — 창(퀵 드로우 · 오버드로우) + 전직 공통 줄(광전사 · 보우마스터 2 · `adv.basic_dmg_pct` · R471) — 둘 다 없으면 0 이라 종전 그대로
        const bp = sumOf(u, 'basic_pct') + (u.adv?.basic_dmg_pct ?? 0);
        const mult = splash > 0 ? splash : 1;
        for (const tgt of targets) {
            if (u.hp <= 0 || tgt.hp <= 0) continue;
            // `scale` — 파리 한 마리의 몫(스웜 · 2026-10-29 R380) · 1 이면 곱하지 않는다 — 종전 값 그대로 · 평타 광역은 파리 떼를 마리마다 친다(`spread`)
            const m0 = chain > 0 && tgt !== lead ? Math.min(1, chain) : mult;
            const m = bp ? Math.max(0, m0 * (1 + bp)) : m0;
            ctx.strikeOnce(u, tgt, scale === 1 ? m : m * scale, null, undefined, null, splash > 0 || chain > 0);
        }
        // 덤 — 체인 드로우는 주 대상에만 붙고 나머지는 변형 1 의 세기로(`ctx.advChainOnhit` · 없으면 0 = 안 붙는다)
        if (chain > 0) {
            onhitExtra(u, [lead], t);
            const k = ctx.advChainOnhit?.(u) ?? 0;
            if (k > 0) onhitExtra(u, targets.slice(1), t, k);
        } else onhitExtra(u, targets, t);
        // 한 발 더(공통 줄 보우마스터 3 · `adv.extra_shot_chance` · R471 · 공세 오오라 덤 `ctx.advExtraShot`) — 반격이 아닌 평타 뒤 **rng 1회** · 한 발 더는 다시 굴리지 않는다 · 값이 없으면 굴리지 않는다
        const xs = (u.adv?.extra_shot_chance ?? 0) + (ctx.advExtraShot?.(u) ?? 0);
        if (!forced && scale === 1 && !extraShot && xs > 0 && u.hp > 0 && rng() < xs) {
            const left = alive(foesOf(u));
            if (left.length) { extraShot = true; try { basicAttack(u, t, left); } finally { extraShot = false; } }
        }
        // 평타 뒤 전직 장치 — 라그나로크 튐 · 지원 사격 · 오버드로우 관통 · 셋째 평타 (2026-11-14 R471) · 반격(`forced` + 반격 중)은 battle.js 가 거른다
        if (u.hp > 0 && scale === 1) ctx.advAfterBasic?.(u, lead ?? targets[0] ?? null, forced, t);
    }
    let extraShot = false;

    /**
     * 원소 추가타(덤) — `onhit_element` 창(인챈트 · 포이즌 애로우 · 콜드 애로우)마다 `targets` 마다 1회 [2026-10-29 · R387 · battle_design §2-1 —
     *   ~~첫 창 하나만~~ 대체 · 서로 다른 스킬의 창은 **모두** 붙는다(같은 스킬은 열쇠가 같아 창 하나 — skill_design §1-6)]. 도는 순서는 **대상 → 창(삽입 순서)**.
     *   `s` = 그 창을 건 스킬. 기본 공격(때린 대상)과 **공격 스킬 시전**(겨눈 대상 — 물리 · 원소 모두 · `cast` · 2026-10-29 — ~~물리만 · R201~~)이 같이 쓴다.
     *   스킬 타격 필드(`sk`)를 안 싣는다 — 능력치 계수는 평타 계수 · 추가 피해 · 원소 부여 없음. 창이 거는 상태이상(`hit` — 콜드 애로우의 결빙)은
     *   그 추가타가 **적중했고** 대상이 살아 있으면(소환 제외) 건다 · rng 0. 시전자나 그 대상이 쓰러졌으면 건너뛴다
     */
    function onhitExtra(u, targets, t, k = 1) {
        const wins = Object.entries(u.buffs).filter(([, b]) => b.stat === 'onhit_element');
        if (!wins.length) return;
        // 파티의 덤 데미지(공통 줄 레인저 2 · `adv.party_onhit_pct` · R471) — 같은 편 산 유닛의 값 합 · 덤 배율에 곱한다 · 없으면 1
        const po = alive(alliesOf(u)).reduce((n, x) => n + (x.adv?.party_onhit_pct ?? 0), 0);
        // 덤이 한 번 더(퀵 드로우 변형 2 · 2026-11-14 R471) — 세기 목록 · 없으면 한 번뿐(종전 그대로)
        const again = ctx.advOnhitAgain?.(u) ?? null;
        for (const tgt of targets) {
            for (const [key, win] of wins) {
                for (const a of again ? [1, ...again] : [1]) {
                    if (u.hp <= 0 || tgt.hp <= 0) break;
                    const v = win.v * k * a;
                    ctx.strikeOnce(u, tgt, po ? v * (1 + po) : v, win.element, win.s ?? key, null, false, landed => {
                        if (landed && win.hit && tgt.hp > 0 && !tgt.summon) applyStatus(u, tgt, win.hit, t);
                    });
                }
            }
        }
    }

    /**
     * 시전 하나가 **겨눈 대상** 장부 `{u, list}` [2026-10-02 · R201 · 2026-10-29 R387 — ~~물리만~~ 원소 스킬도] — `cast` 가 열고 닫는다(시전 안에서 열린 다른 시전 — 쓰러진 적의 자폭 — 은
     *   제 장부를 갈아 끼웠다 되돌린다). 적는 것은 공격 대상 표의 직격(`skillStrike`) 중 **그 시전자 것**뿐 — 반격(`basicAttack`)은 안 적힌다
     */
    let struck = null;

    /** 공격 대상 표(`skill_effects.ATTACK_TARGETS`)가 부르는 직격 — `ctx.strikeOnce` 그대로이고, 장부에 대상을 처음 겨눈 순서로 적는다(rng 0) */
    /** 한 시전이 겨누는 적 수 — 타격 줄의 대상 모양으로 시전 앞에 잰다(rng 0) · 광역 = 산 적 전원 · 열 = 그 열 · 순환 = min(타수, 전열) · 단일 = 1 (R471) */
    function castTargets(u, eff) {
        const x = eff.effects.find(e => e.effect === 'hit');
        if (!x) return 0;
        const foes = alive(foesOf(u));
        const front = foes.filter(f => (f.rank ?? 0) === 0);
        const back = foes.filter(f => (f.rank ?? 0) !== 0);
        switch (x.target) {
            case 'enemy_all': case 'enemy_chain': case 'enemy_hp_max_splash': return foes.length;
            case 'enemy_front': return (front.length || foes.length);
            case 'enemy_back': return (back.length || foes.length);
            case 'enemy_rotate': return Math.min(x.hits, front.length || foes.length);
            default: return 1;
        }
    }

    function skillStrike(u, tgt, mult, element, s, sk, afterStrike = null) {
        // 덤이 붙는 대상 장부 — 원소 스킬도 적는다(2026-10-29 · R387 — ~~원소 태그 없는 것만 · R201~~)
        if (struck?.u === u && !struck.list.includes(tgt)) struck.list.push(tgt);
        // 중첩 발동의 타격 순번은 시전 장부에서 낸다. 정상 다단/정신 집중의 관전 순번을 덮지 않는다.
        if (procDepth && struck?.u === u) sk = { ...sk, hitIndex: struck.next++ };
        // 맞힌 적 수(공통 줄 바바리안 3 · `adv.skill_dmg_per_target` · R471) — 시전이 겨누는 적 수를 그 시전의 타격마다 싣는다
        if (struck?.u === u && struck.nT > 1 && u.adv?.skill_dmg_per_target) sk = { ...sk, nT: struck.nT };
        return ctx.strikeOnce(u, tgt, mult, element, s, sk, sk?.spread ?? false, afterStrike);
    }

    /**
     * **시전 한 번** [2026-09-24 · R151 · PLAN_skill_structure 2단계] — 시전자 능력치로 한 번 민 뒤(skill_design §13 · 2026-09-10 — 전투와 설명창이 같은 함수)
     *   **하는 일 줄을 `seq` 순으로** 실행한다. 차례(`act`)와 사건(`fire`)이 같이 쓴다 — `skill` 이벤트 · 시전 수 · 쿨은 부르는 쪽 몫이다.
     *   줄마다 살아 있는 적을 **다시 본다** — 앞 줄이 쓰러뜨린 적은 뒤 줄의 대상이 아니고, 적이 없으면 적을 쓰는 줄(`foes`)은 건너뛴다(굴림도 없다).
     *   능력치 계수는 영웅 · 몬스터가 같이 탄다 (2026-09-22 — 보류 해제 · battle_design §9-2)
     *   줄을 다 돈 뒤 **원소 추가타** — 원소 태그 없는 공격 줄이 겨눈 대상마다 한 번(발마다가 아니다 · `onhitExtra` · 2026-10-02 R201). 창이 없으면 rng · 타임라인 불변
     * @returns 기준 대상 [2026-10-22 · R317] — 공격 줄(`hit`)이 처음 돌려준 적(`ATTACK_TARGETS`) · 공격 줄이 없거나 건너뛰었으면 null.
     *   에코로 한 번 더 나간 시전은 기준 대상을 안 바꾼다
     */
    function cast(u, def, t, echoing = false, one = false, spend = 0) {
        let eff = SK.scaleDef(def, u.stats ?? null, u.fx?.skillTags);
        // 쌓인 칸 전부(`spend` — 천둥신의 분노 · 2026-11-13 R471) — 타격 줄의 타수 = 쓴 칸 수(덤 「칸이 하나뿐이어도 둘」 `tg_min_two` 가 바닥)
        if (spend > 0) eff = { ...eff, effects: eff.effects.map(x => (x.effect === 'hit' ? { ...x, hits: Math.max(spend, def.tf?.tg_min_two ?? 0) } : x)) };
        // 벼락 장부 — 몇 번째 벼락인가 · 터짐이 민 세기(천둥신의 분노 변형 · 덤 — battle `advBefore`)
        if (spend > 0) u.advCast = { s: def.id, n: Math.max(spend, def.tf?.tg_min_two ?? 0), i: 0, ramp: 0 };
        const extra = !one && !echoing ? skillTagBonus(u.fx?.skillTags, def, 'extra_hit') : 0;
        if (extra > 0 && rng() < Math.min(1, extra)) {
            const first = eff.effects.find(x => x.effect === 'hit');
            if (first) first.hits += 1;
        }
        // 정신 집중의 한 방 [2026-10-22 · R318] — 그 스킬의 타수는 방 수라 한 방은 1타다(실효 타수는 연 차례에 `chanOpen` 이 쟀다)
        if (one) eff = { ...eff, effects: eff.effects.map(x => (x.effect === 'hit' ? { ...x, hits: 1 + (u.chan?.extraHit ?? 0) } : x)) };
        const outer = struck;
        const mine = struck = { u, list: [], next: 0, stunned: new Set(), nT: castTargets(u, eff) };
        let lead = null;
        for (const x of eff.effects) {
            const type = EFFECT_TYPES[x.effect];
            const foes = alive(foesOf(u));
            if (type.foes && foes.length === 0) continue;
            const got = type.run(rt, u, x, t, foes);
            if (x.effect === 'hit') lead ??= got ?? null;
        }
        // 전직 트리 장치 — 시전이 끝난 뒤(조각 · 마지막 방 · 두 번째 노바 · 겹 · 덧타격) · 전직 스킬이 아니면 아무 일도 없다 (2026-11-13 R471) —
        //   시전 장부를 닫기 **전**이라 덧타격의 스턴도 「한 시전 한 번」 장부를 탄다(2026-11-14)
        ctx.advAfterCast?.(u, def, eff, lead, one, echoing);
        struck = outer;
        onhitExtra(u, mine.list, t);
        // 에코 [2026-10-16 · R250 · skill_design §12-6] — 공격 스킬(`hit` 줄이 있다)이 창 동안 **한 번 더** — 대상은 평소 규칙대로 다시 고르고(그 스킬의 굴림이 한 번 더)
        //   쿨 · 시전 수 · `skill` 이벤트 · `cast` 훅은 없다 · 에코로 나간 시전은 다시 에코하지 않는다. 창이 없으면 아무 일도 없다(rng · 타임라인 불변)
        if (echoing || u.hp <= 0 || !def.effects.some(e => e.effect === 'hit')) return lead;
        if (!stateOf(u, 'echo') || alive(foesOf(u)).length === 0) return lead;
        timeline.push({ t: r1(t), e: 'echo', u: u.key, s: def.id });
        cast(u, def, t, true);
        return lead;
    }

    /**
     * 사건 [2026-09-24 · R151 — ~~`battle.js:blast` 전용 함수~~] — 그 유닛의 칸에서 `cast = event` · `cast_condition = name` 인 스킬을 **칸 순서대로** 쏜다.
     *   `EVENT_TRIGGERS[name].once` 면 **한 유닛 한 번** — 쏘기 **전에** `u.fired` 에 세운다(되살아나도 안 풀린다 — 보상 `rewarded` 와 같은 규칙).
     *   차례가 아니라서 `skill` 이벤트 · 시전 수 · `cast` 훅 · 쿨을 안 남긴다(종전 그대로). 부르는 자리는 사건을 아는 쪽이다 — `on_death` = battle.js `downed` 끝
     */
    function fire(u, name, t) {
        const trig = EVENT_TRIGGERS[name];
        for (const a of u.actives ?? []) {
            if (a.def.cast !== 'event' || a.def.cond !== name) continue;
            if (trig?.once) {
                u.fired ??= {};
                if (u.fired[a.def.id]) continue;
                u.fired[a.def.id] = true;
            }
            cast(u, a.def, t);
        }
    }

    // 발동 중의 직격 · 추가타 · 에코 · 반격은 다른 장비 발동을 일으키지 않는다. 전투 전체에서 공유한다.
    let procDepth = 0;

    /**
     * 장비 발동 — 타격 · 피격은 직격 후처리 뒤 battle.js, 시전은 정상 시전 효과 뒤 turn/chanOpen 이 부른다.
     * 유효한 옵션마다 확률 1회(100%도 1회). 조건 불일치 · 사망 · 적 없음 · 발동 중이면 rng 0.
     * 저장한 발동 레벨의 정의 + 현재 능력치로 즉시 시전한다(정신 집중도 전체 타수). 차례 · HP 비용 · 쿨 · 시전 칸은 안 쓴다.
     * skill 사건의 trigger만 남겨 같은 스킬의 정상 액티브 칸을 식별하고, cast 훅은 발화하지 않는다.
     */
    function procEquipment(u, t, channel, trigger) {
        if (!SK || procDepth || u.hp <= 0) return;
        for (const p of u.fx?.[channel] ?? []) {
            if (u.hp <= 0 || alive(foesOf(u)).length === 0) break;
            const level = procSkillLevel(p.level);
            const def = SK.resolve({ id: p.skill, up: level - 1 });
            if (!Number.isFinite(p.chance) || !(p.chance > 0) || !def || !CASTS[def.cast]?.picked) continue;
            if (!SK.castable(def, { self: u, allies: alive(alliesOf(u)) })) continue;
            if (rng() >= Math.min(1, p.chance)) continue;
            timeline.push({ t: r1(t), e: 'skill', u: u.key, s: def.id, trigger, level });
            out.casts[def.id] = (out.casts[def.id] ?? 0) + 1;
            procDepth += 1;
            // 정상 정신 집중의 대상 고정은 그 방에만 적용한다. 발동은 제 규칙으로 대상을 다시 고른다.
            const pick0 = rt.pickTarget;
            rt.pickTarget = ctx.pickTarget;
            try { cast(u, def, t); }
            finally { rt.pickTarget = pick0; procDepth -= 1; }
        }
    }
    const procHit = (u, t) => procEquipment(u, t, 'hitProcs', 'hit');
    const procCast = (u, t) => procEquipment(u, t, 'castProcs', 'cast');
    const procStruck = (u, t) => procEquipment(u, t, 'struckProcs', 'struck');

    /**
     * 지금 고를 액티브 — 준비됐고 발동 조건이 참인 것 중 `pickReady` 가 고른 하나 · 없으면 null. **rng 0**.
     *   차례(`act`)와 마법 무기의 기다림(battle.js 틱 루프 — 찬 채로 기다리다 준비되는 틱에 시전 · R198)이 같은 판정을 쓴다
     */
    function pick(u, t) {
        // 변신 · 파리 떼 동안은 액티브를 못 고른다 [2026-10-29 · R380 · skill_design §12-9 골드 피버 · 스웜] — 차례는 기본 공격만(스웜은 파리마다 · `turn`)
        if (u.swarm || stateOf(u, 'transform')) return null;
        // 발동 선택 — rng 를 쓰지 않는다. 조건이 거짓인 것은 준비된 것으로 치지 않는다 (skill_design §9-3)
        // `down` = 쓰러진 아군(소환 제외) — 리저렉션의 조건(`ally_down` · 2026-11-14 R471)이 읽는다
        return SK && u.actives.length
            ? SK.pickReady(u.actives, t, a => SK.castable(a.def, { self: u, allies: alive(alliesOf(u)), down: a.def.cond === 'ally_down' ? alliesOf(u).filter(x => x.hp <= 0 && !x.summon) : null }))
            : null;
    }

    /**
     * **정신 집중** [2026-10-22 · R318 · battle_design §3-2] — `cast = channel` 스킬이 열리면 `hit` 줄 실효 타수만큼 **방 사이 간격(`iv`)마다 한 방**을 친다.
     *   `u.chan = {a, def, left, single, tgt, iv, acc}` — `a` 그 칸 · `left` 남은 방 · `tgt` 기준 대상(단일 대상은 쓰러질 때까지 이 적을 친다).
     *   여는 차례가 첫 방이다 · 열린 동안 그 칸은 `readyAt = Infinity`(다시 안 골라진다 · 스턴이 밀어도 그대로) · 기본 공격 · 다른 스킬은 없다(쿨은 그대로 돈다).
     *   마법 무기는 칸 하나를 쓰고 연다(부르는 쪽 `chargeTick`) — 차던 칸은 버린다. 쓰는 스킬이 없으면 아래 넷은 안 돈다
     *   **방 사이는 초 시계다** — `iv` = [balance.csv:channel_strike_sec](끊어 치기 · 2026-10-30 R392 — ~~행동 주기~~) · [balance.csv:channel_tick_sec](계속 닳기) ·
     *   그 스킬의 `chargeSec`(모으기). 열린 동안 그 유닛은 차례 · 칸 충전을 건너뛰고 battle.js `chanTick` 이 `acc` 를 쌓아 한 방을 부른다(`chanHit`)
     */
    function chanOpen(u, sel, t) {
        const def = sel.def;
        const hit = SK.scaleDef(def, u.stats ?? null).effects.find(x => x.effect === 'hit');
        // 모으기(`burst` · 2026-10-26 R358)는 방이 둘 — 여는 순간 · 그 스킬의 모으는 시간(`chargeSec` = skill.csv:charge_sec · 2026-10-28 R371) 뒤 쏘는 순간
        const burst = CASTS[def.cast].burst === true;
        const extra = skillTagBonus(u.fx?.skillTags, def, 'extra_hit');
        const extraHit = extra > 0 && rng() < Math.min(1, extra) ? 1 : 0;
        const tf = def.tf ?? {};
        // 같은 시간에 방을 더(프로즌 오브 변형 1 · R471) — 방 수 +n · 간격은 원래 방 수 ÷ 새 방 수
        const addN = !burst && tf.orb_faster ? tf.orb_faster : 0;
        const n = (burst ? 2 : Math.max(1, hit?.hits ?? 1)) + (burst ? 0 : extraHit) + addN;
        // 모으기 속도(공통 줄 스나이퍼 2 · `adv.charge_speed_pct` · R471) — 모으는 시간에 (1 − 값)을 곱한다
        //   토르의 분노 크기 덤(`thor_quick` · 2026-11-14 R471) — 모으는 시간 × (1 − 값)
        const iv0 = burst ? def.chargeSec * Math.max(0, 1 - (u.adv?.charge_speed_pct ?? 0)) * Math.max(0, 1 - (tf.thor_quick ?? 0)) : B[CASTS[def.cast].iv];
        const iv = addN ? iv0 * (n - addN) / n : iv0;
        // 긁는 동안 받는 피해 감소(프로즌 오브 덤 · R471) — 방이 다 끝날 때까지의 조용한 창
        if (tf.orb_guard) { u.buffs['adv:orb_guard'] = { stat: 'dr_pct', v: tf.orb_guard, until: t + n * iv + EPS, element: null, by: u.key, quiet: true }; refreshDerived(u); }
        sel.readyAt = Infinity;
        // 매혹(색욕 T4 ② · R634) — 여는 순간 굴린다 · 성공하면 이 정신 집중의 방 전부가 제 편을 친다(`chanStrike`) · 걸려 있지 않으면 rng 0
        const flip = hit ? charmed(u, t) : false;
        u.chan = { a: sel, def, left: n, single: hit?.target === 'enemy_single', tgt: null, iv, acc: 0, stunned: new Set(), ...(burst && extraHit ? { extraHit } : {}), ...(flip ? { flip } : {}) };
        u.next = u.period;
        out.casts[def.id] = (out.casts[def.id] ?? 0) + 1;
        // `chan` = 방 수 · `ready` 는 없다 — 쿨은 닫힐 때 `chanEnd` 가 싣는다 · `iv` = 방 사이 간격(재생기가 게이지를 그 간격으로 닳린다)
        timeline.push({ t: r1(t), e: 'skill', u: u.key, s: def.id, chan: n, iv, ...(u.noBasic ? { ch: u.charges } : {}) });
        hooks.emit('cast', u, { t, def });
        chanStrike(u, t);
        // 정신 집중 · 모으기도 여는 시전 한 번만 판정한다 — 뒤의 방 · 에코 · 장비 발동 시전은 안 들어온다.
        procCast(u, t);
        return true;
    }

    /** 열린 동안의 방 — `chan` 이벤트(`left` = 이 방 뒤에 남는 방) 뒤 한 방 · 부르는 쪽은 battle.js `chanTick` */
    function chanHit(u, t) {
        timeline.push({ t: r1(t), e: 'chan', u: u.key, s: u.chan.def.id, left: u.chan.left - 1 });
        chanStrike(u, t);
        return true;
    }

    /**
     * 한 방 — 그 스킬을 **타수 1** 로 한 번 시전한다(원소 추가타는 방마다 · 에코 없음). 단일 대상은 기준 대상을 살아 있는 동안 다시 쓰고
     *   쓰러졌으면 평소처럼 새로 고른다(그때만 굴림) — 그 밖의 대상은 방마다 그 대상 규칙대로. 마지막 방이면 같은 틱에 닫는다.
     *   **모으기**(`burst` · 2026-10-26 R357 · R358)는 마지막 방에만 친다 — 여는 방은 모으기 시작이라 시전이 없다(rng 0 · 대상은 쏘는 순간의 규칙대로)
     */
    function chanStrike(u, t) {
        const c = u.chan;
        c.left -= 1;
        if (CASTS[c.def.cast].burst && c.left > 0) return;
        const keep = c.single ? c.tgt : null;
        rt.pickTarget = (who, foes) => (who === u && keep && keep.hp > 0 && foes.includes(keep) ? keep : ctx.pickTarget(who, foes));
        let lead = null;
        try { lead = c.flip ? flipFor(u, () => cast(u, c.def, t, true, true)) : cast(u, c.def, t, true, true); } finally { rt.pickTarget = ctx.pickTarget; }
        if (lead) c.tgt = lead;
        if (c.left <= 0 && u.chan === c) chanClose(u, t);
    }

    /**
     * 닫는다 — 마지막 방 뒤 · 라운드 종료 · 갈아입기(battle.js 가 부른다). 쿨은 **지금부터** 한 바퀴 · `chanEnd` 이벤트 ·
     *   라운드 종료로 닫힌 칸도 이 시각부터 전체 쿨이고 파티는 다음 라운드로 잇는다(2026-11-03 R429 · ~~라운드 종료 취소는 쿨 절반 환급~~ R403).
     *   `next = period` — 물리는 다음 차례 · 마법은 충전이 지금부터 다시 돈다(열린 동안 선 차례 · 경직이 민 몫은 버린다 — 틱이 이미 섰다).
     *   열린 것이 없으면 아무것도 안 한다 · rng 0
     */
    function chanClose(u, t) {
        const c = u.chan;
        if (!c) return;
        u.chan = null;
        c.a.readyAt = t + cooldownSec(B, u, c.def);
        u.next = u.period;
        timeline.push({ t: r1(t), e: 'chanEnd', u: u.key, s: c.def.id, ready: r1(c.a.readyAt), ...(u.noBasic ? { ch: u.charges } : {}) });
    }

    /**
     * 한 차례 — 준비된 액티브 하나를 쓰고 **이어서 기본 공격**, 없으면 기본 공격만 (battle_design §3).
     *   **스킬 뒤 기본 공격** [2026-10-06 · R218 · 사용자 확정 — ~~스킬이 그 차례의 기본 공격을 대체~~] — 스킬 종류(버프 · 힐 포함)와 무관하다.
     *   스킬이 끝난 뒤 **살아 있는 적을 다시 본다** — 스킬이 다 쓰러뜨렸으면 치지 않는다.
     *   대상 = **스킬의 기준 대상**(`cast` 가 돌려준 적 · 2026-10-22 R317 · battle_design §3) — 굴리지 않고, 그 적이 스킬에 쓰러졌으면 그 차례 기본 공격은 버려진다.
     *   적을 겨누지 않은 스킬(버프 · 힐 · 적 전체 창 · 소환)이면 기준이 없어 평소처럼 고른다(`basicAttack` 그대로).
     *   시전자가 스킬 도중 쓰러졌으면 `basicAttack` 이 건너뛴다(`u.hp <= 0`)
     *   **마법 무기(`noBasic`)는 기본 공격이 없다** [2026-10-02 · R198] — 준비된 것이 없으면 아무것도 안 한다. 그 차례를 세우지 않는 것
     *   (칸 충전 · R200)은 부르는 쪽(battle.js `chargeTick`)이 `pick` 으로 먼저 가른다 — 여기는 안전장치다
     *   **정신 집중**(R318) — 고른 스킬이 정신 집중이면 그 차례에 연다(`chanOpen`) · 기본 공격이 없다. 열린 동안은 차례가 안 온다(battle.js `chanTick` 이 방을 친다 · R392)
     *   **프렌지 겹 이어짐**(2026-10-28 · R372) — 창이 끝나며 남긴 겹(`fzKeep` · `expire`)은 **이 차례 한 번만** 산다 — 걸었든 안 걸었든 차례가 끝나면 지운다
     * @returns 무언가 했으면 참(시전 · 기본 공격) — 마법 무기의 칸을 되돌리는 판정이 읽는다 (R200)
     */
    function act(u, t) {
        // 덫 [2026-11-14 · R471 · advance_tree_draft §6] — 그 자리 적이 행동하려 하면 먼저 터진다(battle.js) · 쓰러지면 그 차례는 없다
        ctx.advBeforeAct?.(u, t);
        if (u.hp <= 0) return true;
        const did = turn(u, t);
        if (u.fzKeep) delete u.fzKeep;
        return did;
    }

    function turn(u, t) {
        const foes = alive(foesOf(u));
        if (foes.length === 0) return false;
        // 파리 떼 [2026-10-29 · R380 · skill_design §12-9 스웜] — 그 차례는 **산 파리마다 기본 공격 한 번**(배율 = 파리 몫 · 대상 굴림도 마리마다) · 스킬은 없다(`pick`).
        //   마법 무기는 기본 공격이 없어 파리도 안 쏜다 · 앞 파리의 타격이 반격 등으로 파리를 쓰러뜨리면 그 파리는 건너뛴다
        if (u.swarm) {
            if (u.noBasic) return false;
            for (let i = 0; u.swarm && i < u.swarm.hp.length; i++) {
                if (u.hp <= 0 || u.swarm.hp[i] <= 0) continue;
                const left = alive(foesOf(u));
                if (left.length === 0) break;
                basicAttack(u, t, left, null, u.swarm.v);
            }
            return true;
        }
        const sel = pick(u, t);
        if (!sel) {
            if (u.noBasic) return false;
            charmedBasic(u, t, foes);
            return true;
        }
        const def = sel.def;
        if (CASTS[def.cast]?.chan) return chanOpen(u, sel, t);
        const atk = def.effects.some(e => e.effect === 'hit');
        // 쿨은 실시간 초 — 시전 순간부터 (battle_design §6). 쿨감소는 **표기 쿨에 곱**한다 (combat_stat:cooldown_reduction)
        sel.readyAt = t + cooldownSec(B, u, def);
        out.casts[def.id] = (out.casts[def.id] ?? 0) + 1;
        // 쌓인 칸 전부 [2026-11-13 · R471] — 이 시전이 쓴 칸(부르는 쪽이 하나를 이미 뗐다) + 남은 칸 전부 · 물리 무기는 칸이 없어 1
        const spendN = CASTS[def.cast]?.spend ? 1 + (u.noBasic ? u.charges ?? 0 : 0) : 0;
        if (spendN && u.noBasic) u.charges = 0;
        // `ready` = 이 스킬이 다시 준비되는 시각. 재생기가 쿨을 **계산하지 않고** 그리게 하려고 함께 싣는다
        //   `ch` = 마법 무기의 남은 칸 — 부르는 쪽(battle.js chargeTick)이 칸을 먼저 쓰고 부른다 (R200)
        timeline.push({ t: r1(t), e: 'skill', u: u.key, s: def.id, ready: r1(sel.readyAt), ...(u.noBasic ? { ch: u.charges } : {}) });
        hooks.emit('cast', u, { t, def });
        // HP 소모 [2026-10-24 · R355 · skill_design §12-4 차지] — 줄을 돌기 전에 **지금 HP 의 `hpCost`** 를 낸다(내림이라 쓰러지지 않는다 · 0 이면 사건 없음).
        //   피해가 아니다 — 배리어 · 피해 감소를 안 지나고 훅 · 경직 · 반격 · 기여를 안 부른다 · rng 0 · 에코로 한 번 더 나간 시전은 안 낸다(`cast` 밖이다)
        if (def.hpCost > 0) {
            const amt = Math.floor(u.hp * def.hpCost);
            if (amt > 0) {
                u.hp -= amt;
                timeline.push({ t: r1(t), e: 'pay', u: u.key, s: def.id, amt, dhp: u.hp });
            }
        }
        // 쿨(`readyAt`)은 위에서 원값으로 이미 잡았다 — `cool_sec` 은 슬롯이 못 민다 (§13-1)
        // 매혹(색욕 T4 ② · R634) — 공격 스킬이면 이 시전이 「다음 공격 한 번」이다 · 성공하면 제 편을 치고 뒤 기본 공격의 기준 대상은 버린다(평소 규칙으로 적을 고른다)
        const flip = atk && charmed(u, t);
        u.t4Crit = false;   // 연타 — 이 시전(에코 포함)의 스킬 타격 치명(battle.strikeOnce 가 세운다)
        const lead0 = flip ? flipFor(u, () => cast(u, def, t, false, false, spendN)) : cast(u, def, t, false, false, spendN);
        const lead = flip ? null : lead0;
        // 연타(분노 T4 ① · `adv.wrath_followup` · 2026-12-02 R634 · PLAN_sin_t4 §8 D2) — 이 시전에서 스킬 타격 치명이 터졌으면 **rng 1회**(값이 있을 때만 · 다단히트도 한 시전에 한 번) —
        //   성공하면 그 스킬이 한 번 더(에코와 같은 모양 · `echo` 이벤트의 `src` = 노드 id · 차례 · 쿨 · 시전 수 · `skill` 이벤트 없음) · 한 번 더 나간 시전은 다시 굴리지 않는다 ·
        //   평타 치명은 안 센다 · 정신 집중 스킬은 위에서 `chanOpen` 으로 돌아가 여기 안 온다
        const fu = u.adv?.wrath_followup ?? 0;
        if (fu > 0 && atk && u.t4Crit && u.hp > 0 && alive(foesOf(u)).length && rng() < Math.min(1, fu)) {
            timeline.push({ t: r1(t), e: 'echo', u: u.key, s: def.id, src: 'sin_wrath_t4_followup' });
            cast(u, def, t, true);
        }
        u.t4Crit = false;
        // 그치지 않는 맹공(전사 마스터리 T4 ② · `adv.skill_repeat_chance` · 2026-11-14 R437) — 공격 스킬(`hit` 줄)이 확률로(**rng 1회** — 값이 있을 때만) 한 번 더 · 에코와 같은 모양(쿨 · 시전 수 · `skill` 이벤트 없음 · `echo` 이벤트) ·
        //   정신 집중 스킬은 위에서 `chanOpen` 으로 돌아가 여기 안 온다
        const rep = u.adv?.skill_repeat_chance ?? 0;
        if (rep > 0 && u.hp > 0 && def.effects.some(e => e.effect === 'hit') && alive(foesOf(u)).length && rng() < Math.min(1, rep)) {
            timeline.push({ t: r1(t), e: 'echo', u: u.key, s: def.id });
            cast(u, def, t, true);
        }
        procCast(u, t);
        // 스킬 뒤 기본 공격 (R218) — 적 목록은 스킬이 끝난 뒤의 것이다. 적이 없으면 굴림도 없다 · 대상은 스킬의 기준 대상(R317)
        if (!u.noBasic) {
            const left = alive(foesOf(u));
            // 공격이 아닌 스킬(버프 · 회복) 뒤의 기본 공격이 「다음 공격 한 번」이다 — 매혹 굴림은 거기서(R634)
            if (left.length > 0) { if (atk) basicAttack(u, t, left, lead); else charmedBasic(u, t, left); }
        }
        return true;
    }
    /** 기본 공격 한 번 — 매혹(색욕 T4 ② · R634)에 걸려 있으면 먼저 굴리고 성공하면 같은 편(자기 빼고)을 평소 규칙으로 친다 · 안 걸렸으면 종전 그대로(rng 0) */
    function charmedBasic(u, t, foes) {
        if (!charmed(u, t)) { basicAttack(u, t, foes); return; }
        flipFor(u, () => { const own = alive(foesOf(u)); if (own.length) basicAttack(u, t, own); });
    }

    /**
     * 등록표(`skill_effects.js`)의 핸들러가 `rt.strikeOnce`·`rt.pickTarget`·`rt.rng`·`rt.F`·`rt.dealIndirect` 를 부르므로 그것도 같이 싣는다 —
     * 표가 battle.js 를 직접 import 하지 않게 하는 이음매다(표는 상태를 모르고 런타임만 안다).
     * `rt.strikeOnce` 는 `ctx.strikeOnce` 에 시전 장부를 얹은 것이다(`skillStrike` — 원소 추가타 · R201)
     */
    const rt = {
        rng, F, strikeOnce: skillStrike, pickTarget: ctx.pickTarget, dealIndirect: ctx.dealIndirect,
        // 가이디드 애로우 방어 깎기의 겹 상한 — 무기 시기 ② 겹과 같은 값 (2026-10-29 · R383 · `skill_effects.ATTACK_TARGETS.enemy_highest_def`)
        shredMax: B.weapon_def_down_stack_max,
        // 튀김 대상의 걸린 효과 시간 배수 — 주 대상 + 나머지(`enemy_hp_max_splash` · 토르의 분노 · 2026-11-02 R423)
        splashStunMult: B.splash_stun_mult,
        // 파리 떼 여닫기 — HP · 타임라인 · 판 크기를 아는 battle.js 가 한다(`EFFECTS.swarm` · 2026-10-29 R380)
        swarmOpen: ctx.swarmOpen, swarmClose: ctx.swarmClose,
        // 전직 트리 장치 [2026-11-14 · R471] — 스나이프 후열 우선(`aimBack`) · 벗기기 · 덫(`advAttack`) · 일으키기(`castRevive`) — 전투 상태를 아는 battle.js 가 준다
        aimBack: ctx.aimBack, advAttack: ctx.advAttack, castRevive: ctx.castRevive,
        alive, alliesOf, foesOf, pick, act, cast, fire, procHit, procCast, procStruck, expire, castHeal, castCleanse, castMend, castBuff, applyStatus, castSummon, castCall, basicAttack, targetsOf, chanHit, chanClose,
        // 받는 쪽 넘친 회복 → 보호막(색욕 T3 ③ · 2026-12-01 R627) — battle.js 의 재생 · 흡혈 · 물약 · 처치 회복 · 장치 회복이 같은 판정을 쓴다
        healedOver, healedOverPut,
    };
    return rt;
}

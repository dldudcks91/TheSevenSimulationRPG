/**
 * 피해 계산 — battle_design.md §9 의 구현. **순수 함수뿐**이다.
 *
 * 이 모듈이 따로 있는 이유: 공식은 엔진 이식(Phase 2) 대조 검증의 핵이라 전투 진행(라운드·타임라인)과
 * 섞이면 안 된다. 같은 입력 → 같은 숫자인지를 여기만 떼어 시험할 수 있어야 한다.
 *
 * 계수는 전부 balance.csv — 이 파일에 숫자 리터럴을 쓰지 않는다.
 *
 * **퍼센트는 비율로 든다** [2026-09-17 · R111 · src/data/README.md 단위 규약] — 5% = `0.05` · 배율 150% = `1.5`.
 *   CSV 의 `_pct` 이름은 그대로지만 값은 비율이고, 이 파일은 `/ 100` 을 하지 않는다. 화면이 찍을 때만 100 을 곱한다.
 *
 * 직격 1회 = 적중 게이트 → 타격 피해 → 감소 (§9-2 ~ §9-5)
 *
 *   적중률   = clamp(hit_base_pct × (1 + 명중률) × (1 − 명중 감소) × 레벨 계수, hit_min_pct, 1)   (비율 · 2026-10-06 R219)
 *              레벨 계수 = max(hit_level_mult_min, 1 − 부족레벨 × hit_per_level_deficit_pct) · 회피는 없다 (§9-4)
 *              **마법 무기를 든 공격자는 굴리지 않는다** — 항상 맞는다(`sureHit`)
 *   타격피해 = 데미지 × 스킬 배율 × 능력치 계수 × 치명 배수 × 추가 피해 배수 × (1 + 피해량)      [2026-09-18 · §9-1 · §9-2]
 *              데미지 = 무기 범위 굴림 × (1 + Σ 데미지 %) — 상시 · 창 · 도감 「데미지」 · **그 타격의 조건부 %** 가 한 괄호의 덧셈
 *              능력치 계수 = (1 + attr_dmg_step_pct) ^ (능력치 − attr_dmg_pivot) — 복리 곱 · ~~능력치 항 덧셈(09-10)~~ 폐기
 *              추가 피해는 확률이 있는 스킬 타격만 치명 뒤에 한 번 더 굴린다 — 치명과 겹친다 (§9-2 · 2026-09-10)
 *              **공격력은 범위를 굴린다** — 적중하면 공격력 범위의 양끝(atkMin~atkMax) 사이를 한 번 균등 굴림 (§9-1 · R90)
 *   물리     × (1 − 방어값/(방어값 + def_curve_k))     K 는 **상수**다 — 공격자 레벨 무관 (§9-3)
 *   원소     × (1 − 적용저항)                           저항은 소재값이 아니라 **직접 비율**, 상한형 (§9-5)
 *   공통     × (1 − 피해감소)                           원천별 곱은 호출자가 reductionMult 로 합쳐 온다
 *   고정     감소 단계를 통째로 건너뛴다                  사제의 직격 — `FIXED_DMG` (2026-10-06 R221)
 *   최종피해 = max(dmg_min, round(…))
 *
 * 성장 축은 둘이다 (§9-0) — **구간 직선**(무기 피해 · 방어구 고유값 · 최대 HP)과 **곱셈 곡선**(growthMult — HP flat 접사 · HP 재생 바탕값).
 * 09-14 최대 HP · 09-15 무기 피해 · 09-16 방어구 고유값이 차례로 곱셈 축을 떠났다.
 */

/**
 * 피해 감소 — **원천별로 각각 곱한다** (§9-3). 덧셈이 아니다.
 * 몇 개를 쌓아도 0에 수렴할 뿐 닿지 않아 상한 규칙이 필요 없고, 접사 하나의 실효 체력 기여가 항상 일정하다.
 * **밸런스 값을 안 읽어 팩토리 밖에 선다** [2026-09-22] — 장비 · 마스터리 합산(`hero.computeCombat`)과 버프 창(`skill_effects.dr_pct`)이
 *   이 함수 하나를 쓴다. `createFormula(...).reductionMult` 도 같은 함수다 (INTERFACE §2-3)
 */
export const reductionMult = pcts => (pcts ?? []).reduce((m, p) => m * (1 - (p ?? 0)), 1);

/**
 * 고정 피해의 피해 종류 id [2026-10-06 · 사용자 확정 · R221 · battle_design §9] — `skill_effect.csv:element` 칸에 원소 대신 들어가는 값.
 *   그 타격은 방어 · 저항 · 피해 감소를 안 받는다(`strike`). 원소가 아니라서 원소 조건 · 저항 감소 창 · 원소 추가타 장부가 잡지 않는다
 */
export const FIXED_DMG = 'fixed';

/**
 * 시트 값 둘 중 어느 쪽이 좋은가 [신설 2026-10-14 · 착용 델타 · SCREEN_DESIGN §6 · ADR-0618] — `1` = `b` 가 좋다 · `-1` = `b` 가 나쁘다 · `0` = 같거나 섞였거나 한쪽이 없다.
 * **작을수록 좋은 축은 행동 주기 하나다**(`action_period` — 초 / 1회) — 나머지 시트 축은 클수록 좋다. 수치가 아니라 축의 뜻이라 INTERFACE §5-3 표에 안 든다.
 * 범위 `{min, max}`(데미지 두 줄)는 양끝을 따로 견줘 같은 쪽으로만 움직였을 때 답한다 — 한 끝은 오르고 한 끝은 내리면 섞였다(0).
 * **밸런스 값을 안 읽어 팩토리 밖에 선다**(`reductionMult` 와 같다) — 화면(착용 델타 · 세부 옵션 미리보기)이 `createFormula(...).statBetter` 로 부른다
 */
const LOWER_BETTER = new Set(['action_period']);
export function statBetter(id, a, b) {
    const ends = v => (typeof v === 'number' ? [v, v] : v && typeof v === 'object' ? [v.min, v.max] : null);
    const x = ends(a), y = ends(b);
    if (!x || !y) return 0;
    const dir = LOWER_BETTER.has(id) ? -1 : 1;
    const d = [Math.sign(y[0] - x[0]) * dir, Math.sign(y[1] - x[1]) * dir];
    if (d.every(s => s >= 0) && d.some(s => s > 0)) return 1;
    if (d.every(s => s <= 0) && d.some(s => s < 0)) return -1;
    return 0;
}

export function createFormula(balance) {
    const B = balance;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    /**
     * 퍼센트 반올림 [2026-09-17 · R111 · item_design §2-1] — 비율을 **1% 단위**(소수 둘째 자리)로 자른다.
     * `fine` 은 0.1% 단위다 — 오만 「레벨당 데미지」 한 행(1 보다 작은 % 가 본질 · 값 대역 대기 — GAME_DESIGN §10).
     * 장비 옵션 값과 운 계수를 먹인 드롭 보정이 쓴다 — 표기(1% 단위) = 계산이 되게 한다.
     */
    const PCT_STEP = 100;                 // 결정론 상수 — INTERFACE §5-3 (1% = 비율 0.01)
    const PCT_FINE_STEP = 1000;           // 결정론 상수 — INTERFACE §5-3 (0.1% = 비율 0.001)
    const roundPct = (v, fine = false) => {
        const k = fine ? PCT_FINE_STEP : PCT_STEP;
        return Math.round(v * k) / k;
    };
    /** 장비 옵션의 퍼센트 값 — 반올림하고 **한 칸(1% · fine 은 0.1%) 아래로는 안 내려간다**(옛 정수 규칙의 하한 1 과 같은 자리) */
    const pctOption = (v, fine = false) => Math.max(1 / (fine ? PCT_FINE_STEP : PCT_STEP), roundPct(v, fine));

    /**
     * 베이스 옵션 값의 자리 [2026-11-18 · R551 · item_design §2-1 — ~~`item.lean` 아이템 레벨 치우침~~(10-20 R291) 대체] —
     * 균등 굴림 `u` 하나 → 범위 안 자리 `t`(0 ~ 1). **잘린 정규분포** — 가운데 0.5 · 표준편차 = 범위 폭 × `[balance.csv:item_base_roll_sd]` ·
     * 범위 밖은 잘라 안에 다시 나눈다(양끝에 안 뭉친다) · **아이템 레벨과 무관**하다.
     * 역누적분포라 `u` 가 클수록 `t` 가 크고 0 → 0 · 1 → 1 이다(범위 양끝 계산이 `u` = 0 · 1 을 그대로 쓴다) · rng 를 더 안 쓴다(소비 = 부르는 쪽의 `u` 하나).
     * 누적분포 Φ = erf 근사(Abramowitz–Stegun 7.1.26) · 역은 이분법 `BELL_STEPS` 번 — 둘 다 결정론 상수(INTERFACE §5-3)
     */
    const ERF_P = 0.3275911;                                                                  // 결정론 상수 — INTERFACE §5-3
    const ERF_A = [0.254829592, -0.284496736, 1.421413741, -1.453152027, 1.061405429];        // 결정론 상수 — INTERFACE §5-3
    const BELL_STEPS = 40;                                                                    // 결정론 상수 — INTERFACE §5-3
    const erf = x => {
        const z = Math.abs(x), k = 1 / (1 + ERF_P * z);
        const poly = ((((ERF_A[4] * k + ERF_A[3]) * k + ERF_A[2]) * k + ERF_A[1]) * k + ERF_A[0]) * k;
        return Math.sign(x) * (1 - poly * Math.exp(-z * z));
    };
    const phi = z => 0.5 * (1 + erf(z / Math.SQRT2));
    const bellRoll = u => {
        if (!(u > 0)) return 0;
        if (!(u < 1)) return 1;
        const sd = B.item_base_roll_sd;
        const lo = phi(-0.5 / sd), want = lo + u * (phi(0.5 / sd) - lo);
        let a = 0, b = 1;
        for (let i = 0; i < BELL_STEPS; i++) {
            const m = (a + b) / 2;
            if (phi((m - 0.5) / sd) < want) a = m; else b = m;
        }
        return (a + b) / 2;
    };

    /**
     * 성장 축의 유일한 곡선 (§9-0) — `power_growth_per_level ^ (n − 1)`.
     * 타는 것: HP flat 접사(ilvl) · HP 재생 밑수(레벨)**뿐이다**.
     *   ~~영웅 최대 HP~~ 09-14 구간 직선으로 떠났다(R84) · ~~무기 피해 범위~~ 09-15(R105) · ~~방어구 고유값~~ 09-16(R107).
     * 타지 않는 것: 저항(비율 축) · 모든 % 접사 · 치명 · 공속 (곡선 밖).
     */
    const growthMult = n => Math.pow(B.power_growth_per_level, Math.max(1, n ?? 1) - 1);

    /**
     * 구간 직선의 누적합 표 [2026-09-16 · R107] — 레벨 1 값에서 시작해 **10레벨 구간마다 정해진 단위**를 더한다.
     * 무기 피해(09-15 확정)와 방어구 고유 방어력(09-16 확정)이 같은 모양을 쓴다 — `hero.js` 의 최대 HP(09-14)까지 셋이 한 규칙이다.
     * **생성할 때 한 번** 만든다(전투·드롭이 매번 부르는 자리라 루프를 남기지 않는다) · 구간 키가 없으면 여기서 던진다.
     * `ILVL_CAP` 을 넘는 레벨은 마지막 칸을 쓴다 — 아이템 레벨은 만렙 위로 `spawn_grade.csv:gear_ilvl_add` 만큼 더 올라간다.
     */
    const ILVL_CAP = 120;                 // 결정론 상수 — INTERFACE §5-3
    const MAX_BAND = 8;                   // 구간 키는 8 까지 발행돼 있다 · 그 위는 8 번을 계속 쓴다
    function bandTable(l1, prefix, levels) {
        if (!(levels > 0)) throw new Error(`formula: balance.csv 의 ${prefix}_levels 가 없거나 0 이하다`);
        if (typeof l1 !== 'number') throw new Error(`formula: ${prefix} 의 레벨 1 값이 없다`);
        const t = [0, l1];
        for (let n = 2; n <= ILVL_CAP; n++) {
            const b = Math.min(MAX_BAND, Math.floor((n - 1) / levels) + 1);
            const u = B[`${prefix}${b}_unit`];
            if (typeof u !== 'number') throw new Error(`formula: balance.csv 에 '${prefix}${b}_unit' 이 없다`);
            t[n] = t[n - 1] + u;
        }
        return t;
    }
    const atIlvl = (t, n) => t[Math.min(ILVL_CAP, Math.max(1, Math.round(n ?? 1)))];
    const weaponMidTable = bandTable(B.weapon_atk_base, 'weapon_atk_band', B.weapon_atk_band_levels);
    const armorDefTable = bandTable(B.armor_def_l1, 'armor_def_band', B.armor_def_band_levels);

    /**
     * 방어구 부위 고유 방어력의 **바탕값** [2026-09-16 사용자 확정 · item_design §1] — 굴림 전 값이다.
     *   부위 기준값(구간 직선) × 부위 배수(`armor_def_slot_*`) × 갑옷군 배수(`armor_group.csv:def_mult`)
     * 갑옷군은 **갑옷 칸에만** 있다(09-07) — 투구·장갑·신발은 `groupMult` 가 1 이다.
     * 개체 편차와 반올림은 부르는 쪽(`item.implicitFor`)이 한다 — 여기는 바탕만 낸다.
     */
    const armorDefense = (ilvl, slotMult, groupMult = 1) =>
        atIlvl(armorDefTable, ilvl) * (slotMult ?? 0) * (groupMult ?? 1);

    /**
     * 강화 배율 — `+`강화 단계 하나가 **방어구 고유값**에 곱하는 값 (item_design §1 · R25).
     * item.js 에 있던 식을 여기로 옮겼다 [2026-09-14 · R90] · 무기 피해는 2026-12-02 부터 배율이 아니라 아이템 레벨 칸이다(`weaponDamage` · R636)
     */
    const upgradeMult = up => 1 + (up ?? 0) * B.equip_upgrade_base_pct;
    /** 강화가 먹는 단계 수 = `up + great × (great_mult − 1)` — 대성공 한 번은 일반 성공 `[balance.csv:equip_upgrade_great_mult]` 번 몫이다 [2026-11-15 · R505 · item_design §7-2] · 무기 = 더하는 아이템 레벨 칸 수 · 방어구 = 강화 배율의 단계 수 */
    const upgradeSteps = item => (item?.up ?? 0) + (item?.great ?? 0) * (B.equip_upgrade_great_mult - 1);

    /**
     * 무기 피해 범위 [2026-09-14 · R90 · battle_design §9-1] — **굴림이 아니라 파생**이다. 같은 무기군 · 같은 ilvl · 같은 강화면 같은 범위.
     *   가운데 = weapon_atk_base + 구간 단위 누적합(ilvl) [2026-09-15 확정 · R105 — ~~× growthMult(ilvl)~~ 곱셈 축을 떠났다]
     *   **× 한 방 배율** = 무기군 `hitMult`(weapon_group.csv:hit_mult) · 무기군을 모르면 1 [2026-11-10 · R434 — 센 무기의 한 방]
     *   양끝 = 가운데 × 한 방 배율 × (1 ∓ 폭) → **반올림은 곱을 다 한 뒤 한 번**(표기 = 계산).
     *   **강화 = 아이템 레벨 칸** [2026-12-02 · R636 · PLAN_equip_upgrade 「무기 강화 = B」] — 가운데를 `ilvl + up` 에서 읽는다(50레벨 +9강 = 59레벨 무기) ·
     *     `up` 은 `upgradeSteps(item)` 이라 대성공은 두 칸 · 표가 `ILVL_CAP` 까지라 만렙 위도 선다 · ~~× 강화 배율 `upgradeMult(up)`~~ 은 방어구만 남았다
     *   폭(비율) = 무기군 `variance`(weapon_group.csv:variance_pct) · 없으면 dmg_variance_pct. 최소 ≥ 1 · 최대 ≥ 최소 (INTERFACE §5-3).
     *   범위 안의 굴림은 `strike` 가 직격마다 한다 — 여기는 양끝만 낸다.
     * @param group 무기군 정의(모르면 null — 전역 폭) · @param up 강화 단계 수(대성공 몫 포함) · @returns {{min: number, max: number}}
     */
    function weaponDamage(ilvl, group, up = 0) {
        const mid = atIlvl(weaponMidTable, (ilvl ?? 1) + (up ?? 0)) * (group?.hitMult ?? 1);
        const w = group?.variance ?? B.dmg_variance_pct;
        const min = Math.max(1, Math.round(mid * (1 - w)));
        return { min, max: Math.max(min, Math.round(mid * (1 + w))) };
    }

    /**
     * **무기 베이스 계보 배율을 먹인 무기군** [신설 2026-11-11 · R445 · item_design §1 「무기 베이스」] — 계보(빠름 · 보통 · 느림)는 공속을 조금씩 다르게 하고
     *   평균 데미지로 평타 DPS 를 맞춘다: 행동 주기와 한 방 배율에 **같은 배율** `base.periodMult` 를 곱한다(한 방 ÷ 주기가 그대로).
     *   배율이 없거나 1 이면(베이스 모름 · 옛 세이브의 퇴역 id · 몬스터 무기군 풀 밖) **무기군을 그대로** 돌려준다 — 새 객체를 안 만든다.
     *   소비자는 `hero.computeCombat`(전투) · `item.weaponDamage`(화면) 둘 — 같은 함수라 툴팁 표기 = 계산
     * @param group 무기군 정의(없으면 그대로 null) · @param base 무기 베이스 행(`weapon_base.csv` — `{periodMult}`) 또는 null
     */
    function weaponLine(group, base) {
        const m = base?.periodMult;
        if (!group || m === undefined || m === null || m === 1) return group ?? null;
        return { ...group, period: group.period * m, hitMult: (group.hitMult ?? 1) * m };
    }

    /**
     * 무기 피해의 **가운데 값**(강화 · 폭 없음 · 반올림 없음) [신설 2026-10-05 · R206] — 무기 옵션 `wdmg` 스케일(색욕 최소 · 최대 데미지)이
     * 「무기 피해와 같이 자란다」(item_design §1 · battle_design §9-0)를 지키려고 이 값에 비율을 곱한다. `weaponDamage` 와 같은 표를 읽는다
     */
    const weaponMid = ilvl => atIlvl(weaponMidTable, ilvl);

    /**
     * 물리 감쇠율 −1~1 — 롤(LoL) 방식. **`def_curve_k` 는 상수다** (§9-3, 08-26 개정).
     * 뜻은 "감쇠가 정확히 50% 가 되는 방어값". 실효 체력 = HP × (1 + 방어/K) 라 방어 1점의 가치가 항상 같다.
     * 면역 없음(1에 닿지 않는다) · 무의미 없음(0 근처가 가장 가파르다) → 상한 규칙이 필요 없다.
     * **음수 방어는 거울식** [2026-09-21 · R130 · battle_design §9-3] — `K / (K − D) − 1`(음수 깎임 = 더 받는다). 0 에서 기울기까지 이어지고
     *   −1 에 닿지 않아 **받는 배수(1 − 깎임율)가 2 에서 멈춘다**(무한 증폭 없음). 양수 식을 음수에 쓰면 `D = −K` 에서 0 으로 나눈다. NaN 은 0
     */
    function mitigation(D) {
        if (D > 0) return D / (D + B.def_curve_k);
        if (D < 0) return B.def_curve_k / (B.def_curve_k - D) - 1;
        return 0;
    }

    /**
     * 곡선에 넣을 물리 방어값 — 방어 무시는 **곡선 앞** 소재값을 비율로 깎는다 (감쇠율의 %가 아니다).
     * **무시는 양수 방어에만 건다** [2026-09-21 · R130] — 0 밑으로 끌어내리지 않고(무시 100% 넘어도 0), 방어가 0 이하면 그대로 낸다:
     *   음수에 걸면 음수가 줄어 공격자의 관통이 방어자를 돕는다. 방어 **감소**(방어자의 값을 깎는다 — 0 밑까지 간다)와는 다른 개념이다
     */
    const physicalDefense = (def, defIgnorePct = 0) => {
        const d = def ?? 0;
        return d > 0 ? Math.max(0, d * (1 - (defIgnorePct ?? 0))) : d;
    };

    /** 현재 저항 상한(비율) — 기본 상한을 뚫는 유일한 수단이 최대 저항 증가, 그 위에 절대 상한 (§9-5).
     *  `elBonus` = **그 원소의** 최대 저항 증가(투구 시기 칸 · 2026-09-18) — 네 원소 공통인 `resMaxBonus` 위에 더한다. 화면(저항 행의 상한)과 전투가 같은 식을 쓴다 */
    const resCap = (resMaxBonus = 0, elBonus = 0) => Math.min(B.res_cap_base + (resMaxBonus ?? 0) + (elBonus ?? 0), B.res_cap_absolute);

    /** 적용 저항(비율) — 상한만 있고 **하한은 없다.** 음수 저항 = 피해 증폭 (§9-5) */
    const appliedResist = (res, resMaxBonus = 0, elBonus = 0) => Math.min(res ?? 0, resCap(resMaxBonus, elBonus));

    // 피해 감소 `reductionMult` 는 모듈 위에 선다 — 밸런스 값을 안 읽어서 버프 창(`skill_effects`)도 같은 함수를 부른다. 반환 목록은 그 함수를 그대로 싣는다

    /**
     * 적중률(비율) [개정 2026-10-06 · 사용자 확정 · R219 · §9-4 — ~~레벨 차 하나로 정한다 · 명중률은 더한다~~] — **곱 넷**이다.
     *   적중률 = hit_base_pct × (1 + 명중률 − 회피) × (1 − 명중 감소) × 레벨 계수 → hit_min_pct ~ 1 로 자른다
     *   레벨 계수 = 1 − 부족레벨 × hit_per_level_deficit_pct 이고 hit_level_mult_min 아래로 안 내려간다 — **레벨만으로는 하한에 안 닿는다.**
     *   그 아래는 명중 감소가 연다 · 최종 하한 hit_min_pct 는 명중 감소를 겹쳐도 「절대 못 맞춘다」가 안 되게 막는다.
     *   오버레벨은 계수 1 에서 멈춘다(초과 이득 없음) · 100% 는 **최종 결과에서만** 자른다 — 명중을 넘치게 쌓은 만큼 레벨 부족 · 명중 감소를 메운다.
     * `bonus` = 공격자의 **명중률**(비율 — 궁수 T1-3 · 물리 무기 옵션) · `down` = 공격자에게 걸린 **명중 감소**(비율 — 걸린 것 중 가장 센 하나를 넘긴다).
     * `evasion` = 방어자의 **회피**(비율) [2026-11-24 · R569 · §9-4] — 명중률과 **같은 괄호에서 뺀다**(1 + 명중률 − 회피 · 1:1 로 지운다).
     *   출처 = **반지 분노 ③ 회피율**(`evade_pct` → `option_fx.evasion` → 유닛 `evasion` · 2026-11-30 R617) · 몬스터도 입은 반지로 든다.
     *   없으면 0 이다(`x − 0` 은 x 그대로). 마법 무기를 든 공격자는 이 함수를 안 지난다(`strike` 의 `sureHit` — 항상 맞는다)
     */
    /** 레벨 계수 — 공격자가 모자란 레벨만큼 적중을 깎는다 · 하한 `hit_level_mult_min` · 오버레벨은 1. `hitChance` 의 곱 하나이고
     *  리포트의 「레벨 차 → 명중」이 같은 식을 부른다 [2026-10-14 떼어 냄 · ADR-0623 — 값은 그대로] */
    const hitLevelMult = (attackerLevel, defenderLevel) => {
        const lack = Math.max(0, (defenderLevel ?? 1) - (attackerLevel ?? 1));
        return Math.max(B.hit_level_mult_min, 1 - lack * B.hit_per_level_deficit_pct);
    };
    const hitChance = (attackerLevel, defenderLevel, bonus = 0, down = 0, evasion = 0) =>
        clamp(B.hit_base_pct * (1 + (bonus || 0) - (evasion || 0)) * (1 - (down || 0)) * hitLevelMult(attackerLevel, defenderLevel), B.hit_min_pct, 1);

    /**
     * 능력치 계수 [2026-09-18 · 사용자 확정 · battle_design §9-2] — `(1 + attr_dmg_step_pct) ^ (능력치 − attr_dmg_pivot)`.
     *   기준 능력치에서 1 · 1점마다 **복리** — 기준 아래로 내려가도 0 에 닿지 않는다(다른 직업 스킬은 「못 쓴다」가 아니라 「덜 세다」).
     *   평타는 든 무기의 피해 종류 — 물리 = 힘 · 마법 = 지능(`hero.computeCombat:main_attr_mult` · 2026-09-27) · 스킬은 데미지 슬롯이 적은 능력치(`skill.scaleDef:statMult`)가 같은 함수를 쓴다.
     *   능력치를 모르면(수가 아니면) 1 이다
     */
    const statCoef = v => (Number.isFinite(v) ? Math.pow(1 + B.attr_dmg_step_pct, v - B.attr_dmg_pivot) : 1);
    /**
     * 스킬 효과 능력치 계수 [2026-11-30 · 사용자 「3%」 · R622 · skill_design §13-1] — `(1 + skill_attr_step_pct) ^ (능력치 − attr_dmg_pivot)`.
     *   `statCoef` 와 같은 모양이고 비율만 다르다 — 스킬의 데미지 슬롯 밖 칸(지속 · 효과 값 · 감쇠 · 추가 피해 확률 · 배수 · 타수)이 쓴다(`skill.scaleDef`). 능력치를 모르면 1
     */
    const skillAttrCoef = v => (Number.isFinite(v) ? Math.pow(1 + B.skill_attr_step_pct, v - B.attr_dmg_pivot) : 1);

    /**
     * 직격 1회. rng 는 이 순서로 쓴다 — 적중 → **피해** → 치명 → (추가 피해 확률이 있는 타격만) 추가 피해.
     * 빗나가면 한 번 · 확률이 0 인 적중은 세 번 · 확률이 있는 적중은 네 번이다 (INTERFACE §5-2 · 2026-09-10 · 피해 굴림 2026-09-14 R90).
     * **`sureHit`(마법 무기를 든 공격자)는 적중을 굴리지 않는다** — 소비가 하나씩 적다(두 번 · 세 번) [2026-10-06 · R219 · §9-4].
     * 순서를 바꾸면 같은 시드가 다른 전투가 되므로 이식 대조가 깨진다.
     *
     * @param a 공격자 {atkMin, atkMax, atkType, lvl, hitBonus?, hitDown?, sureHit?, crit, critDmg, defIgnore, resReduction, resReductionEl?, skillMult, dmgPct, condPct, statMult, bonusPct, procChance, procMult}
     *          `hitBonus` = 명중률 · `hitDown` = 걸린 명중 감소 중 가장 센 값 · `sureHit` = 마법 무기 — 적중 굴림 없음 (2026-10-06 R219)
     *          `atkMin`·`atkMax` = 데미지 범위 — 데미지 % 괄호(`dmgPct` = 그 괄호 안의 합)까지 **이미 곱해진** 값이다(시트 · 회복이 같은 값을 읽는다)
     *          `condPct` = **그 타격의** 조건부 % — 같은 괄호 안에 더한다(괄호를 `1 + dmgPct` 에서 `1 + dmgPct + condPct` 로 바꿔 끼운다 · 2026-09-18)
     *          `statMult` = 능력치 계수(`statCoef` — 평타 = 메인 스탯 · 스킬 = 슬롯의 능력치) · `bonusPct` = **피해량**(괄호와 합치지 않고 따로 곱한다)
     *          `procChance`·`procMult` 는 **스킬 타격만** 싣는다(battle.strikeOnce) — 없으면 0 이라 기본 공격은 굴림을 안 태운다
     *          `crushBase` = 강타의 소재값(맞기 직전 대상 현재 체력 × 강타 % · battle.strikeOnce 가 그 타격 동안만 얹는다) — 없으면 0 이라 종전과 같다 (2026-11-24 R570)
     * @param d 방어자 {def, res:{fire,cold,lightning,poison}, resMaxBonus, resMaxEl?, dr, drFlat?, lvl} — res 는 **항상 객체**(몬스터도)
     *          `resMaxEl` = 원소별 최대 저항 증가(투구 시기 칸 — 그 타격 원소의 값만 상한에 더한다) · `drFlat` = 절대값 피해 감소(투구 플레이트 — 모든 감소 뒤에 뺀다)
     *          [2026-09-18 · item_design §1 「투구 옵션」] — 둘 다 없으면 0 이라 종전과 같다. rng 소비는 안 바뀐다
     *          `evasion` = 회피(`hitChance` 다섯째 인자 · 2026-11-24 R569) — 반지 분노 ③ 회피율(2026-11-30 R617) · 없으면 0
     * @param attackMulBeforeMitigation 값이 있으면 공격자 최종 배수를 적용한 감소 전 피해도 함께 돌려준다.
     */
    function strike(rng, a, d, attackMulBeforeMitigation) {
        // 적중 게이트 — 마법 무기는 항상 맞는다(굴림 없음 · 2026-10-06 R219 · §9-4). 물리는 곱 넷(`hitChance`)
        if (!a.sureHit && rng() >= hitChance(a.lvl, d.lvl, a.hitBonus, a.hitDown, d.evasion)) return { hit: false, dmg: 0, crit: false, proc: false };

        // 피해 굴림 [2026-09-14 · R90 · battle_design §9-1] — 적중 뒤 · 치명 앞에 **한 번**, 데미지 범위 양끝 사이 연속 균등.
        //   양끝이 같아도 소비한다 — 소비 수가 무기에 의존하면 같은 시드가 다른 전투를 낸다
        const atk = a.atkMin + rng() * (a.atkMax - a.atkMin);
        // 능력치 계수는 **곱**이다 [2026-09-18 · battle_design §9-2] — ~~능력치 항을 더한다(곱이 아니라 합 · 09-10)~~ 폐기. 복리라 0 이 안 된다
        let v = atk * (a.skillMult ?? 1) * (a.statMult ?? 1);     // 스킬 배율 (기본 공격 = 1) × 능력치 계수
        // 조건부 % 는 **데미지 % 괄호 안의 덧셈**이다 [2026-09-18 · battle_design §9-1] — 범위에는 괄호(1 + dmgPct)가 이미 곱해져 있어 그 괄호를 바꿔 끼운다.
        //   `dmgPct` 를 안 넘기면(0) `(1 + condPct)` 곱과 같다 · 괄호가 0 이하면(창이 다 깎았다) 범위도 0 이라 끼울 것이 없다
        const bracket = 1 + (a.dmgPct ?? 0);
        if (a.condPct && bracket > 0) v *= (bracket + a.condPct) / bracket;
        v *= 1 + (a.bonusPct ?? 0);                                // 피해량(도감) — 데미지 % 괄호와 합치지 않고 따로 곱한다 (2026-09-18)
        // 치명 확률에 상한이 없다 [2026-09-25 사용자 — ~~`crit_cap_pct`~~ 삭제] — 1 이상이면 전타 치명. 굴림은 그대로 1회(rng ③)
        const crit = rng() < (a.crit ?? 0);
        // 비껴 난 칼날(기사 마스터리 T4 ③ · 맞는 쪽 `d.adv.crit_taken_cut` · 2026-11-14 R437) — 치명으로 **더** 들어오는 몫만 × (1 − 값) · 없으면 종전 그대로
        const cc = d.adv?.crit_taken_cut ?? 0;
        if (crit) v *= cc > 0 ? 1 + ((a.critDmg ?? 1) - 1) * (1 - Math.min(1, cc)) : a.critDmg ?? 1;
        // 확률로 터지는 추가 피해 — 치명과 **따로 굴려 겹친다**(§9-2). 확률이 있는 타격만 굴린다:
        //   기본 공격은 확률이 0 이라 굴림을 안 태우므로 수열이 종전과 같다 (INTERFACE §5-2)
        let proc = false;
        if ((a.procChance ?? 0) > 0) {
            proc = rng() < Math.min(a.procChance, 1);
            if (proc) v *= a.procMult ?? 1;
        }

        // 고정 피해 [2026-10-06 · 사용자 확정 · R221 · battle_design §9] — 사제의 직격(원소 칸 `fixed`). **방어 · 저항 · 피해 감소 · 절대값 감소를 하나도 안 뺀다** ·
        //   무기 피해 굴림 · 배율 · 데미지 % · 치명 · 추가 피해는 위에서 이미 받았다(사망 폭발의 고정 피해와 다른 점 — 그쪽은 굴림 · 치명이 없다). rng 소비는 같다
        if (a.atkType === FIXED_DMG) return { hit: true, dmg: Math.max(B.dmg_min, Math.round(v)), crit, proc };
        // 고정 피해 몫(`a.fixedShare` · 전직 공통 줄 크루세이더 3 · 2026-11-13 R471) — 그 몫은 아래 방어 · 저항 · 피해 감소를 안 받고 끝에 더한다 · 없으면 0 이라 종전 그대로
        const fixedPart = a.fixedShare > 0 ? v * Math.min(1, a.fixedShare) : 0;
        if (fixedPart) v -= fixedPart;
        // 물리 → 원소 전환(`a.conv` — 원소 전환 오오라 · 크루세이더 (1) · 2026-11-14 R471 · advance_tree_draft §5 「한 타격을 물리 · 원소로 나눠 따로 깎기」) —
        //   물리 타격의 몫마다 그 원소 저항(관통 `pen` 포함)으로 따로 깎는다 · 방어는 안 받는다 · 몫의 합은 1 에서 자른다 · 몫마다 증폭(`amp`) ·
        //   몫마다 터짐(`procChance` > 0 이면 **rng 1회** · `procMult`) · 피해 감소 · 절대값 감소는 아래에서 합에 한 번 · 없으면 종전 그대로
        //   **더하는 몫**(`c.add` — 정예 강화 · 2026-11-17 R528 · monster_design §6-1) — 물리 몫을 줄이지 않고 그 원소 몫을 **더한다** · 합 1 자르기 밖 · 나머지 규칙(그 원소 저항 · 방어 안 받음)은 같다
        let convPart = 0, convProc = false, unmitigatedConversion = 0;
        if (a.conv && a.atkType === 'physical') {
            let left = 1;
            const base = v;
            for (const c of a.conv) {
                const share = c.add ? Math.max(0, c.share) : Math.min(left, Math.max(0, c.share));
                if (!(share > 0)) continue;
                if (!c.add) left -= share;
                let p = base * share * (1 + (c.amp ?? 0));
                if ((c.procChance ?? 0) > 0 && rng() < Math.min(1, c.procChance)) { p *= c.procMult ?? 1; convProc = true; }
                if (attackMulBeforeMitigation !== undefined) unmitigatedConversion += p;
                const cut = (a.resReduction ?? 0) + (a.resReductionEl?.[c.el] ?? 0) + (c.pen ?? 0);
                convPart += p * (1 - appliedResist((d.res?.[c.el] ?? 0) - cut, d.resMaxBonus ?? 0, d.resMaxEl?.[c.el] ?? 0));
            }
            v = base * left;
        }
        const damageBeforeMitigation = attackMulBeforeMitigation === undefined ? undefined
            : (v + unmitigatedConversion) * attackMulBeforeMitigation + fixedPart;
        if (a.atkType === 'physical') {
            v *= 1 - mitigation(physicalDefense(d.def ?? 0, a.defIgnore ?? 0));
            if (convPart) v += convPart;
        } else {
            // 저항 감소는 관통이라는 별도 규칙이 아니라 저항값에 음수를 더하는 것이다 (§9-5)
            //   `resReductionEl` = 원소별 저항 무시(반지 시기 칸 · 2026-09-21) — **그 타격 원소의 값만** 더한다 · 없으면 0 이라 종전과 같다
            const cut = (a.resReduction ?? 0) + (a.resReductionEl?.[a.atkType] ?? 0);
            // 마법사 사냥꾼의 가죽(전사 마스터리 T4 ③ · 맞는 쪽 `d.adv.elem_to_phys` · 2026-11-14 R437) — 원소 피해의 값만큼을 물리로 바꿔 받는다(그 몫은 물리 방어로 막는다) · 없으면 종전 그대로
            const ep = d.adv?.elem_to_phys > 0 ? Math.min(1, d.adv.elem_to_phys) : 0;
            if (ep) v = v * (1 - ep) * (1 - appliedResist((d.res?.[a.atkType] ?? 0) - cut, d.resMaxBonus ?? 0, d.resMaxEl?.[a.atkType] ?? 0))
                + v * ep * (1 - mitigation(physicalDefense(d.def ?? 0, a.defIgnore ?? 0)));
            else v *= 1 - appliedResist((d.res?.[a.atkType] ?? 0) - cut, d.resMaxBonus ?? 0, d.resMaxEl?.[a.atkType] ?? 0);
        }
        // 강타는 물리 피해다 [2026-11-24 사용자 「강타는 물리피해고 물리방어력에 의해 줄어들어야해」 · R570 · battle_design §9-6 — ~~치명 · 방어 · 저항 · 피해 감소를 안 받는 고정 피해~~] —
        //   소재값(`crushBase`)을 **타격 타입과 무관하게** 물리 방어(방어 관통 포함)로 깎아 이 타격에 더한다 · 아래 받는 피해 감소 · 절대값 감소는 합에 한 번 ·
        //   치명 · 배율 · 데미지 % 괄호 · 추가 피해 · 전환 · 고정 몫은 안 받는다(위에서 이미 끝났다) · 없으면 0 이라 종전과 같다 · rng 0
        const crushPart = a.crushBase > 0 ? a.crushBase * (1 - mitigation(physicalDefense(d.def ?? 0, a.defIgnore ?? 0))) : 0;
        if (crushPart) v += crushPart;
        v *= 1 - (d.dr ?? 0);
        v -= d.drFlat ?? 0;                                        // 절대값 피해 감소 — 모든 감소 뒤 · 강타를 더한 합에서 한 번 · 하한은 아래 dmg_min (2026-09-18)
        if (fixedPart) v = Math.max(0, v) + fixedPart;
        const result = { hit: true, dmg: Math.max(B.dmg_min, Math.round(v)), crit, proc };
        // 강타 몫 — 피해 감소까지 받은 값 · 절대값 감소는 나머지 몫이 먼저 먹는다(종전 「타격 − 절대값 + 강타」와 같은 자리) · `dmg` 를 안 넘는다
        if (crushPart) result.cb = Math.min(result.dmg, Math.round(crushPart * (1 - (d.dr ?? 0))));
        if (convProc) result.convProc = true;
        if (damageBeforeMitigation !== undefined) result.damageBeforeMitigation = damageBeforeMitigation;
        return result;
    }

    /**
     * 비직격 — 반사·도트·사망 폭발 (§9-6). 적중·스킬 배율·치명·추가 피해·감소를 **받지 않고**,
     * 흡혈·반사·타격 발동 효과를 **유발하지 않는다**. 반사가 반사를 부르지 않는 것이 이 규칙의 요점.
     */
    const indirect = amount => Math.max(B.dmg_min, Math.round(amount));

    /** 흡혈 — 직격의 최종 피해에만 비례한다 (`pct` 는 비율). `recv` = 흡혈하는 쪽의 **체력 회복 +%**(갑옷 나태 · 2026-09-18) — 0 이면 종전과 같은 값 */
    const leech = (dmg, pct, recv = 0) => Math.round(dmg * (pct ?? 0) * (1 + (recv ?? 0)));

    /**
     * 실효 쿨 (battle_design §6) — 스킬은 **행동 주기에 얹혀** 나가므로 쿨이 돌아도 다음 차례까지 기다린다.
     * `ceil(쿨 / 주기) × 주기` — 쿨이 주기의 정수배면 손실 0. 엔진은 이 함수를 쓰지 않는다(틱 루프에서
     * 자연히 생긴다) — 화면 표기와 검증이 같은 규칙을 읽게 하려고 여기 둔다.
     */
    const effectiveCd = (cd, period) => Math.ceil(cd / period) * period;

    return {
        roundPct, pctOption, bellRoll, growthMult, upgradeMult, upgradeSteps, weaponDamage, weaponLine, weaponMid, armorDefense, mitigation, physicalDefense, resCap, appliedResist, reductionMult,
        hitChance, hitLevelMult, statCoef, skillAttrCoef, strike, indirect, leech, effectiveCd, statBetter,
    };
}

/**
 * 아이템 시스템 — 드롭 굴림 / 시작 장비(무기 · 갑옷) / 착용 규칙 / 분해 / 강화.
 *
 * 순수 모듈. 데이터는 생성자 주입, 난수는 rng 인자.
 *
 * 아이템 = { uid, slot, rarity, ilvl, up(강화 단계), name:{ko,en}, implicit:{stat,v}|null, affixes:[{stat,v,src,skill?,skillLv?}], sins:[sin...],
 *            words:[단 번호...](이름에 쓴 죄종 단어 — sins 와 같은 길이 · 2026-09-19),
 *            group?(무기군 id — weapon_group.csv),
 *            ~~skill?~~(무기가 담은 액티브 id — 2026-09-29 R179 삭제 · 스킬북),
 *            baseId?(베이스 id — 무기는 weapon_base.csv(그 무기군에 풀이 있을 때만 · 2026-09-10) · 방어구 · 장신구는 item_base.csv(2026-09-17)),
 *            proc?(목걸이 베이스 옵션 = 발동 스킬 `{trigger, skill, v}` — 목걸이만 · 2026-09-21 · ⚠ 전투는 안 읽는다) }
 *   표시 문자열은 name 하나뿐이다 — 접사는 stat id + 숫자로 들고 다니고 단위 붙이기는 렌더러가 한다.
 *   name 은 `sins` · `words` · 베이스로 조립한 **결과**다 — 죄종 단어의 자리는 `words` 와 naming.sinPhrase 가 다시 낸다.
 *   (CSV 로 이사할 때 stat id 가 곧 combat_stat.csv 의 키가 된다)
 *   무기의 행동 주기·공격 타입·착용 직업은 아이템에 박지 않는다 — 매번 무기군(group)에서 읽는다. SSOT 는 weapon_group.csv.
 *
 * **접사는 출처(`src`)를 든다** [2026-09-11 · R78 · item_design §1 「무기 옵션」] — `fixed`(베이스 옵션) · 죄종 id(죄종 칸) · `random`(통합옵션).
 *   **무기 · 갑옷은 죄종 계열표로 받는다** [2026-10-05 · 사용자 확정 · R206 · R208 · R209 · R210 · item_design §1 「무기 옵션 — 죄종 계열」 — ~~세 층(고정 · 죄종 칸 · 통합)~~] —
 *   베이스 옵션 1 + **메인 줄**(일반 0 · 매직 1 · 레어 이상 2 · 오만은 레어 이상에서 단독) + **랜덤 줄**(아직 안 붙은 옵션 중에서 ·
 *   같은 계열이 겹쳐도 된다). 대역은 하나 · **발동은 아이템당 하나**.
 *   **희귀도는 다섯이다** — 일반 · 매직 · 레어 · **에픽 · 레전더리** [2026-10-24 · 사용자 확정 · R342 · item_design §1 희귀도] — 위 두 등급은 몬스터 장비만 굴리고
 *   난이도가 연다(부르는 쪽이 넘기는 `rarityWeights` 의 0 — 몬스터는 등급 × 단 한 행 `gear_rarity.csv` · R350).
 *   **랜덤 줄 수는 희귀도가 정한다** — [balance.csv:item_random_lines_<rarity>] · 오만 장비는 두 번째 메인 줄 자리에 랜덤 줄 하나를 받는다.
 *   **베이스 · 특성 줄의 값은 잘린 정규분포다 — 아이템 레벨과 무관 · 범위는 그대로** [2026-11-18 · R551 · item_design §2-1 — ~~아이템 레벨 치우침 `lean`~~(10-20 R291) 대체] —
 *   가운데 = 범위 가운데(`formula.bellRoll` · [balance.csv:item_base_roll_sd]). **반지 · 목걸이는 일반이 없다**(`rollGear` 가 매직으로 올린다).
 *   **죄종 줄 · 랜덤 줄의 값은 단어 범위다** [2026-11-11 · 사용자 확정 U2 · R436 · item_design §1 「값은 단어 범위가 정한다」 · INTERFACE §2-5] —
 *   메인 줄 = 이름 단어(열린 단어 중 위 셋에서 6 : 3 : 1 · 죄종 굴림의 소수부 · rng 소비 무변경)의 범위 · 랜덤 줄 = 맨 아래 단 ~ 메인 후보 맨 아래 단 ·
 *   범위 = 옵션 표 위끝 × 단 비율(`tierBand` · [balance.csv:sin_word_band_*]) · 그 안에서 균등(치우침 없음).
 *   두 줄 모두 `src` 에 그 옵션의 죄종 id 를 든다. 무기 표 `weapon_sin_option.csv` · 갑옷 표 `armor_sin_option.csv` 의 갑옷 행. ~~`weapon_common_option.csv`~~ 퇴역.
 *   **발동 옵션**(`proc_*`)은 `affixes` 줄에 스킬 id(`skill`)와 실제 레벨(`skillLv` · 생략된 옛 줄은 Lv1)을 함께 든다 — 모든 착용 부위의 타격 · 시전 · 피격 발동을 전투에 적용한다(2026-10-30). 퇴역한 옛 목걸이 `item.proc` 은 미적용이다.
 *   **방어구 넷 모두 죄종 계열표다** [투구 2026-10-21 R299 · 장갑 · 신발 2026-10-21 R303 · item_design §1 「10-21 방어구 개정」 — ~~투구 · 장갑 · 신발 세 층 ·
 *   공통옵션 `armor_common_option.csv`~~(09-18 · 파일째 퇴역)] — 부위마다 표 하나 · 갈래가 표를 가르지 않는다.
 *   **갈래는 방어 계수 + 굴리는 베이스 특성**(`armor_group.csv:trait_*` · 투구 · 장갑 · 신발) — 특성은 베이스 「방어력 +%」 바로 뒤에 `src: 'fixed'` 줄로 박힌다(R303).
 *   **오만은 부위마다 한 칸 · 장갑 시기도 한 칸**(`singleOption`) · **특정 스킬 +n 은 장비에서 뺐다**(2026-10-21 — 표에 서면 로드가 던진다 · 옛 아이템의 줄은 `skillPlusOf` 가 그대로 읽는다).
 *   **반지도 죄종 계열표다** [2026-10-29 · 사용자 확정 · R382 · item_design §1 「반지 옵션 — 죄종 계열」] — `accessory_sin_option.csv` 의 반지 행(`option`)을
 *   무기 · 방어구와 같은 `familyOptions` 로 굴린다 · 베이스 옵션은 스킬 태그다(R321).
 *   **목걸이도 죄종 계열표다** [2026-11-11 · 사용자 확정 · R453 · item_design §1 「목걸이 옵션 — 죄종 계열」 — ~~죄종 칸 + 공통옵션 세 층~~(09-21 R127)] — `accessory_sin_option.csv` 의 목걸이 행을 반지와 같이 `familyOptions` 로 굴린다 ·
 *   ~~공통옵션 `accessory_common_option.csv`~~(2026-11-12 삭제 — 읽는 굴림이 없다),
 *   **목걸이 베이스 옵션은 특정 스킬 +n**, 반지 베이스는 태그·효과·값이다. 둘 다 `src: 'fixed'` 접사로 저장한다(R309·R321).
 *   ~~`affix.csv` 한 풀(전부 `random`)을 쓰는 것은 목걸이 · 반지뿐이다~~ — 마지막 사용자가 떠나 파일째 퇴역했다.
 *
 * **한손 개념은 없다** (2026-09-01) — 전 무기가 양손이라 `twoHanded` 플래그도 보조(offhand) 슬롯도 폐지했다.
 *   부위는 7종 · 착용 위치는 8개. 무기↔보조 배타 규칙과 양손 공격력 배율(two_hand_atk_mult)이 함께 사라졌다.
 *
 * 세트포인트는 **보류** (item_design.md §4, 2026-08-25) — `sins` 는 접사의 죄종 **목록**(접사 카테고리 · 전술카드가 세는 대상 —
 *   ~~지역 드롭 편향~~ 08-27 · ~~낙인 지정~~ 2026-09-15 에 사라졌다)일 뿐 포인트가 아니다. 양손 2포인트 · 메인 죄종 +1 도 같이 보류라 여기 없다.
 *
 * **개체 굴림은 없다** [2026-09-18 · 사용자 확정 · item_design §1 「부위 고유 방어력」] — ~~방어구 고유 방어력만 드롭 시 한 번 굴려 개체에 박는다~~.
 *   방어구 고유값은 레벨 · 부위 · 갈래가 정한 값 그대로이고 개체 사이의 차이는 베이스 옵션 「방어력 +%」 한 줄이 든다.
 *   ~~무기는 공격력(watk, 무기군 편차 폭)~~ 은 **2026-09-14 폐지**(R90 · battle_design §9-1) — 무기 피해는 **최소 ~ 최대 범위**이고
 *   무기군 × ilvl × 강화 단계가 정한다(`weaponDamage` — 박지 않고 파생). 범위 안의 굴림은 직격마다 전투(formula.strike)가 한다.
 *
 * **베이스는 티어가 고른다** [2026-09-18 · 사용자 확정 · item_design §1 「베이스」] — 무기 외 부위의 베이스 후보는 그 ilvl 에서 열린
 *   (`tierMin ≤ ilvl`) **가장 높은 티어의 행**뿐이다. 방어구는 시작 칸 → Normal → Exceptional → Elite 로 형상이 바뀌고 그 안의 갈래는 균등이다.
 *
 * **접사 ilvl 스케일링은 3분류다** (item_design §2-1) — 정의의 `scale` 이 정한다:
 *   `growth` 기하 곡선(공격력·HP flat) / `band` 완만한 가산(물리 방어 flat) / `flat` ilvl 무관(% · 저항 · 유틸 전부).
 *   무기 옵션 표에만 `fine` 이 하나 더 있다 — `flat` 과 같되 **0.1% 단위**다(레벨당 데미지처럼 1% 보다 작은 값 · 2026-09-11).
 *   **`flat` · `fine` 값은 비율이다** [2026-09-17 · R111] — 5% = `0.05`. `growth` · `band` 는 고정값이라 정수 그대로다.
 *
 * **강화** (item_design §7-2 개정 2026-09-15 · R95) — 골드를 먹고 `up` 을 올린다. **올리는 것은 베이스 능력치 하나다**:
 *   베이스(무기 피해 범위 · 방어구 implicit)는 `up` 하나로 **파생**한다 — 단계마다 반올림이 쌓이지 않고 드롭 시 굴린 개체값이 원본 그대로 남는다.
 *   ~~3강마다 접사 하나의 값을 올려 박는다~~ 는 R95 퇴역 — 강화는 접사를 **전혀** 안 건드리고 rng 를 안 쓴다.
 *   **목걸이 · 반지는 강화하지 않는다** — 베이스가 없다(`baseless`). 옛 세이브에 남은 `up` 은 그대로 두고, 파생할 것이 없어 무해하다.
 *   **단계마다 결과 확률이 있다** [2026-10-14 사용자 · R253 · **2026-11-17 구간 셋 · R530**] — 성공은 `upgradeChance`, 강등 · 파괴는 `upgradeRisk` 가
 *   `upgrade_chance.csv` 에서 답한다. 굴림은 여기가 아니라 `state.upgradeItem` 이 한다(제 스트림) — 실패하면 비용만 나가고 `up` 은 그대로다 ·
 *   강등은 `downgrade`(한 단계 · 대성공 몫은 일반 몫부터) · 파괴(그 자리 분해)는 `state` 가 한다 ·
 *   **파괴 확률은 등급 · 아이템 레벨이 키운다**(표 ÷ 등급 배수 × 레벨 몫 · 강등은 표 그대로 — 2026-11-18 · R548).
 *
 * ⚠ 접사 종류·수치 범위·희귀도 가중치는 전부 프로토타입 임시값 — balance.csv ⚠제안 키와
 *   주입된 무기 · 방어구 · 장신구 옵션 표에서 온다.
 *   ⚠ 장갑의 공통옵션 풀은 옛 `affix.csv` 장갑 풀을 옮긴 임시다(기획 미정 · 2026-09-18 사용자 보류) · 장갑 갈래 고정값도 보류다.
 *   **타격 · 시전 · 피격 발동은 전투에 적용한다** [2026-10-30] — 저장한 skillLv · 현재 능력치 · 내부 쿨 없음 · 발동으로 추가 발동 금지. 새 발동 레벨은 balance.item_proc_skill_level(현재 Lv1)이고 퇴역한 옛 목걸이 `item.proc` 은 설명에만 나온다(GAME_DESIGN §10).
 *   **무기 나태 ① 공격 발동은 확률이 고정이고 레벨을 굴린다** [2026-11-24 · R567] — 표 스케일 `level` · `v` = [balance.csv:<stat>_chance] · `skillLv` = 단어 범위 굴림(INTERFACE §2-5 「발동 레벨 줄」).
 */

import { createFormula } from './formula.js';

/**
 * @param {object} data
 *   balance      — {key: value}
 *   slots        — 부위 id 목록 (7부위). 드롭은 부위 단위 — 반지는 착용 **위치**가 2개일 뿐 부위는 하나다
 *   sins         — 죄종 id 목록
 *   weaponGroups — {id: {id, ko, en, classes:[cls...], period, variance, damageKind, release}}  ← weapon_group.csv
 *   itemBases    — {slot: [{id,ko,en,group,tierMin}...]}  무기 외 부위의 베이스 풀. 무기의 베이스는 무기군 자체다
 *                  `id` 는 `item_base.csv:base_id` — 드롭이 `item.baseId` 에 박는다 (2026-09-17)
 *   weaponBases  — {groupId: [{id, ko, en, tier, minIlvl, line, periodMult}...]}  무기군별 세부 베이스 풀(weapon_base.csv) — 본편 열 무기군마다
 *                  **기본 1 + 단 3 × 계보 3**(2026-11-11 · R445 · item_design §1 「무기 베이스」). 드롭 때 **그 아이템 레벨 단의 행**에서 하나를 굴려
 *                  이름·그림을 그 베이스로 좁힌다(`weaponBasesAt`). 풀이 없는 무기군(확장 둘)은 무기군 이름 그대로.
 *                  단 해금 레벨은 방어구 `itemBases.armor` 의 단과 같아야 하고 단 0 하나 · 단마다 계보 셋(fast · mid · slow) — 아니면 생성 때 던진다.
 *                  `periodMult` = 계보 공속 배율(`formula.weaponLine` — 주기와 한 방에 같은 배율)
 *   ~~classSkills · starterSkills~~ — 2026-09-29 R179 퇴역(무기가 스킬을 안 담는다 — skill_design §2-1 스킬북)
 *   ~~affixDefs~~ — 2026-09-21 R127 퇴역(`affix.csv` 삭제 — 마지막 사용자였던 목걸이 · 반지가 아래 세 표로 옮겼다)
 *   accessorySinOptions    — [{slot, sin, option, stat, scale, min, max, perIlvl?}] ← accessory_sin_option.csv — 반지 죄종 계열표(`option` · 2026-10-29 R382) ·
 *                            목걸이 죄종 칸 후보(2026-09-21 · 한 죄종에 행이 여럿이면 그중 하나 — 시기 둘 · 탐욕 셋) · **행 순서가 결정론 계약**
 *   amuletSkills — 모든 직업 기본 스킬 id · 행 순서가 결정론 계약
 *   ringBaseOptions — ring_base_option.csv · 태그별 효과와 범위(임시값)
 *   weaponSinOptions    — [{sin, option, appliesTo, stat, scale, min, max}] ← weapon_sin_option.csv — **죄종 계열표** (2026-09-11 · R78 · 계열표 2026-10-05 · R206).
 *                         `appliesTo` = `all` · 무기군 `damageKind`(physical/magic) · 직업 id(그 무기군의 classes 에 있으면).
 *                         옵션 = (죄종, `option`) · 같은 옵션에서 그 무기군에 붙는 행 여럿 = 변형 · **행 순서가 결정론 계약**
 *   ~~weaponCommonOptions~~ — 2026-10-05 R206 퇴역(`weapon_common_option.csv` 삭제 — 무기 옵션은 전부 죄종 계열 중 하나다)
 *   procSkillDefs — [{id, cls, tier, tags, target, …}] ← skill.csv 의 직업 스킬 — **발동 옵션**의 스킬 풀을 여기서 짓는다 (2026-10-05 · R206) · **행 순서가 결정론 계약**.
 *                  ~~특정 스킬 +n 풀(`armorPool` · `buffPool`)~~ — 2026-10-21 R303 장비에서 뺐다(유니크 논의 대기 · 안 읽는다)
 *   armorGroups  — {slot: {groupId: {defMult, trait, …}}} ← armor_group.csv — **부위 → 갈래** (갑옷군 2026-09-16 · 투구 · 장갑 · 신발 2026-09-18).
 *                  고유 방어력의 갈래 계수(`defMult`)를 여기서 읽는다 — 갈래 id 는 부위마다 겹친다(`leather`).
 *                  `trait` = `{stats:[stat…], scale, min, max}` | null — **굴리는 베이스 특성**(2026-10-21 R303) · `stats` 가 둘 이상이면 드롭 때 하나
 *   armorSinOptions    — [{slot, sin, option, stat, scale, min, max, perIlvl?}] ← armor_sin_option.csv — **방어구 넷의 죄종 계열표** (2026-09-18 · `option` 2026-10-05 ·
 *                         네 부위 2026-10-21 R303). 같은 (부위, 죄종, option) 의 행 여럿 = 변형 · **행 순서가 결정론 계약**
 *   ~~armorCommonOptions~~ — 2026-10-21 R303 퇴역(`armor_common_option.csv` 삭제 — 방어구 넷이 계열표다)
 *   naming       — game_logic/naming.js 의 조립기 — `composeName(prefixSin, base, suffixSin|null, words)` · `wordLadder(sin)`(단어 번호 → 단 · 해금 레벨 · R436 —
 *                  **죄종마다 사다리가 같아야 한다** · 아니면 생성 때 던진다)
 *   upgradeChances — [{step, chance, down, destroy}] ← upgrade_chance.csv — 강화 단계마다 성공 · 강등 · 파괴 확률(비율) (2026-10-14 · R253 · 강등 · 파괴 2026-11-17 · R530).
 *                    단계는 1 부터 이어지고 `0 < chance ≤ 1` · `down` · `destroy` 는 0 이상 · 셋의 합 ≤ 1 · 한 줄에 강등과 파괴가 함께 서지 않는다 — 어기면 생성 때 던진다
 */
/** 희귀도 — **훑는 순서 = 낮은 것부터** [2026-10-24 · R342 · item_design §1 희귀도] · 크래프트 · 유니크는 굴림 밖이라 여기 없다 */
const RARITIES = Object.freeze(['normal', 'magic', 'rare', 'epic', 'legendary']);
const RARE_AT = RARITIES.indexOf('rare');                 // 이 칸부터 매직찬스 · 등급의 레어 보너스가 곱한다
const RARE_PLUS = new Set(RARITIES.slice(RARE_AT));

/** 발동 스킬의 실제 레벨 — 옛 접사 · 잘못된 값은 기본 Lv1로 읽는다. 저장 값과 책의 추가 단계(up)는 별개다. */
export const procSkillLevel = value => Number.isSafeInteger(value) && value > 0 ? value : 1;

export function createItemSystem(data) {
    const B = data.balance;
    if (!Number.isSafeInteger(B.item_proc_skill_level) || B.item_proc_skill_level < 1)
        throw new Error(`item: balance.csv item_proc_skill_level '${B.item_proc_skill_level}' — 양의 안전한 정수여야 한다`);
    if (!(Number.isFinite(B.start_weapon_atk_pct) && B.start_weapon_atk_pct >= 0))
        throw new Error(`item: balance.csv start_weapon_atk_pct '${B.start_weapon_atk_pct}' — 0 이상 유한한 비율이어야 한다`);
    // 랜덤 줄 수 · 베이스 옵션 분포 키 (R342 · R551) — 줄 수는 희귀도마다 0 이상 정수 · 표준편차 비율 > 0 · 만렙 > 1
    for (const r of RARITIES) {
        const n = B[`item_random_lines_${r}`];
        if (!(Number.isInteger(n) && n >= 0)) throw new Error(`item: balance.csv item_random_lines_${r} '${n}' — 0 이상 정수`);
    }
    if (!(B.item_base_roll_sd > 0)) throw new Error(`item: balance.csv item_base_roll_sd '${B.item_base_roll_sd}' — 0 보다 커야 한다`);
    // 인챈트 비용 키 (R553) — 시작값 0 이상 · 가루는 정수 · 등급 배수(레어 · 에픽 · 레전더리)는 0 보다 크다
    if (!(Number.isFinite(B.enchant_gold_base) && B.enchant_gold_base >= 0) || !(Number.isInteger(B.enchant_dust_base) && B.enchant_dust_base >= 0))
        throw new Error(`item: balance.csv enchant_gold_base '${B.enchant_gold_base}' · enchant_dust_base '${B.enchant_dust_base}' — 0 이상(가루는 정수)`);
    for (const r of ['rare', 'epic', 'legendary'])
        if (!(B[`enchant_cost_mult_${r}`] > 0)) throw new Error(`item: balance.csv enchant_cost_mult_${r} '${B[`enchant_cost_mult_${r}`]}' — 0 보다 커야 한다`);
    if (!(B.hero_level_cap > 1)) throw new Error(`item: balance.csv hero_level_cap '${B.hero_level_cap}'`);
    const WG = data.weaponGroups;
    const AG = data.armorGroups ?? {};   // armor_group.csv — {slot: {groupId: def}} · 갑옷군 3 (2026-09-16 · R107) + 투구 · 장갑 · 신발 갈래 (2026-09-18)
    /** 그 부위의 갈래 정의 — 갈래가 없거나(시작 칸) 모르면 null. 갈래 id 는 부위마다 겹치므로 **부위와 함께** 찾는다 */
    const groupDef = (slot, group) => (group ? AG[slot]?.[group] ?? null : null);
    const F = createFormula(B);        // 성장 곡선(growthMult) — 시뮬·영웅과 같은 함수를 쓴다
    const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
    const N = data.naming;
    if (![B.item_drop_sin_weight_other, B.item_drop_sin_weight_pride].every(w => Number.isFinite(w) && w > 0))
        throw new Error('item: balance.csv item_drop_sin_weight_other · item_drop_sin_weight_pride — 0보다 큰 유한한 가중치여야 한다');
    const DROP_SIN_WEIGHTS = Object.fromEntries(data.sins.map(sin => [sin,
        sin === 'pride' ? B.item_drop_sin_weight_pride : B.item_drop_sin_weight_other]));
    const magicSins = data.sins.filter(sin => sin !== 'pride');

    /* ── 죄종 줄 · 랜덤 줄의 값 = 단어 범위 (2026-11-11 · 사용자 확정 U2 · R436 · item_design §1 「값은 단어 범위가 정한다」 · INTERFACE §2-5) ── */
    // 단어 확률 — 메인 후보(열린 단 중 위의 이 수만큼)의 아래 → 위 [balance.csv:sin_word_weight_low · _mid · _high] (6 : 3 : 1 · 사용자 11-10)
    const WORD_W = [B.sin_word_weight_low, B.sin_word_weight_mid, B.sin_word_weight_high];
    if (!WORD_W.every(w => Number.isFinite(w) && w >= 0) || !(WORD_W[0] > 0))
        throw new Error(`item: balance.csv sin_word_weight_* '${WORD_W}' — 0 이상 · 맨 아래(low)는 0 보다 커야 한다`);
    if (!(B.sin_word_band_step > 0) || !(Number.isInteger(B.sin_word_band_width) && B.sin_word_band_width >= 1) || !Number.isInteger(B.sin_word_band_anchor))
        throw new Error(`item: balance.csv sin_word_band_step '${B.sin_word_band_step}' · _width '${B.sin_word_band_width}' · _anchor '${B.sin_word_band_anchor}'`);
    /**
     * 단 `tier` 의 범위 — 옵션 표 위끝(`max`)에 대한 비율 `{lo, hi}` · `hi = 1 + (tier − anchor) × step` · `lo = hi − width × step`.
     * 단 하나 오르면 한 칸 위로 · 폭은 칸 `width` 개라 이웃 단과 겹친다 · 셋째 단(anchor)의 위끝 = 표 위끝 · 표 아래끝(`min`)은 안 쓴다
     */
    const tierBand = tier => {
        const hi = 1 + (tier - B.sin_word_band_anchor) * B.sin_word_band_step;
        return { lo: hi - B.sin_word_band_width * B.sin_word_band_step, hi };
    };
    // 단어 사다리 — 단 순서(아래 → 위) `{i, tier, minIlvl}` · **죄종마다 같아야 한다**(랜덤 줄 범위 · 열린 단이 죄종을 안 가린다 · 로더 검사와 같은 규칙)
    const ladderKey = l => l.map(w => `${w.tier}@${w.minIlvl}`).join(',');
    const LADDER = N.wordLadder(data.sins[0]);
    for (const s of data.sins) if (ladderKey(N.wordLadder(s)) !== ladderKey(LADDER)) throw new Error(`item: 죄종 '${s}' 의 단어 사다리 ${ladderKey(N.wordLadder(s))} ≠ ${ladderKey(LADDER)} — 죄종마다 같아야 한다`);
    if (new Set(LADDER.map(w => w.tier)).size !== LADDER.length) throw new Error(`item: 단어 사다리 ${ladderKey(LADDER)} — 한 단에 단어가 둘이다`);
    if (!(tierBand(LADDER[0].tier).lo > 0)) throw new Error(`item: 맨 아래 단의 범위 아래끝 ${tierBand(LADDER[0].tier).lo} — 0 보다 커야 한다(sin_word_band_*)`);
    /** 단어 범위가 닿는 가장 높은 비율 — 맨 위 단의 위끝(로드 검사 · 반격 확률 상한이 쓴다) */
    const TOP_BAND = tierBand(LADDER.at(-1).tier).hi;
    /** 그 아이템 레벨에서 열린 단 — 아래 → 위 · 하나도 안 열렸으면 맨 아래 단 하나 */
    const openTiers = ilvl => {
        const o = LADDER.filter(w => w.minIlvl <= ilvl).map(w => w.tier);
        return o.length ? o : [LADDER[0].tier];
    };
    /** 메인 줄 단어 후보 — 열린 단 중 **위의** `WORD_W.length` 개 · 아래 → 위 (item_design §1 「메인 줄」) */
    const mainTiers = ilvl => openTiers(ilvl).slice(-WORD_W.length);
    /** 랜덤 줄의 범위 비율 — 맨 아래 단의 아래끝 ~ 메인 후보 맨 아래 단의 위끝 (item_design §1 「랜덤 줄」) */
    const randomBand = ilvl => ({ lo: tierBand(LADDER[0].tier).lo, hi: tierBand(mainTiers(ilvl)[0]).hi });
    /** 그 죄종 칸 단어(번호)의 범위 비율 — 번호가 없거나 사다리 밖이면 번호 0(원래 죄종 이름 · `naming.wordAt` 과 같은 규칙) */
    const wordBand = (sin, word) => {
        const l = N.wordLadder(sin);
        return tierBand((l.find(w => w.i === word) ?? l.find(w => w.i === 0) ?? l[0]).tier);
    };
    /** 범위 비율 안의 굴림 — `max × (lo + u × (hi − lo))` · 균등(베이스 옵션의 정규분포 `bell` 은 안 건다 · R551) · `valueOf` 가 값으로 바꾼다 */
    const bandRoll = (d, band, u) => d.max * (band.lo + u * (band.hi - band.lo));

    /**
     * 죄종 하나를 굴린다. 선택된 죄종의 가중치 구간 안에서 상대 위치를 이름 단어 굴림에 쓴다.
     * 구간 안의 상대 위치는 균등하고 고른 죄종과 독립이다. 난수는 한 번만 소비한다(INTERFACE §5-2).
     * 단어 = 그 아이템 레벨의 메인 후보 단(`mainTiers`)에 단어 확률(`WORD_W` — 후보 수만큼 앞에서)을 놓고 `f × 합` 이 떨어지는 칸 [2026-11-11 · R436 — ~~그 죄종의 단어 중 균등~~]
     */
    const pickSin = (rng, arr, ilvl, sinWeights) => {
        const weights = arr.map(sin => sinWeights?.[sin] ?? 1);
        let roll = rng() * weights.reduce((total, weight) => total + weight, 0);
        let i = 0;
        while (i < arr.length - 1 && roll >= weights[i]) roll -= weights[i++];
        const sin = arr[i];
        const tiers = mainTiers(ilvl), w = WORD_W.slice(0, tiers.length);
        let f = (roll / weights[i]) * w.reduce((a, b) => a + b, 0), k = 0;
        while (k < tiers.length - 1 && f >= w[k]) f -= w[k++];
        return { sin, word: N.wordLadder(sin).find(e => e.tier === tiers[k]).i };
    };

    /** 베이스 능력치가 없는 부위 — 무기(피해 범위)도 방어구(고유값)도 아닌 둘. 고유값 굴림과 강화가 같은 판정을 쓴다 (R95) */
    const baseless = slot => slot === 'amulet' || slot === 'ring';
    /** 방어구 네 부위(갑옷 · 투구 · 장갑 · 신발) — 고유 방어력을 갖고 베이스 「방어력 +%」 + 죄종 계열을 받는 부위 (2026-09-18 · 계열 2026-10-21 R303) */
    const isArmor = slot => !!slot && slot !== 'weapon' && !baseless(slot);
    // ~~SIN_FROM_WEAPON = ['gloves']~~ — 2026-10-05 R206 퇴역. 무기 표가 계열표로 바뀌어 장갑은 옛 무기 행 13개를 `armor_sin_option.csv` 의 장갑 행으로 그대로 든다
    /**
     * **죄종 계열표로 굴리는 부위** [2026-10-05 · R206 · R209 · item_design §1 「무기 옵션 — 죄종 계열」 · 「갑옷 옵션 — 죄종 계열」] — 메인 줄 + 랜덤 줄(`familyOptions`).
     * **방어구 넷 전부** [투구 2026-10-21 R299 · 장갑 · 신발 R303 · item_design §1 「10-21 방어구 개정」] · **반지** [2026-10-29 · R382 · 「반지 옵션 — 죄종 계열」]. 목걸이만 장신구 세 층이다.
     * 구조 상수라 CSV 가 아니라 여기 둔다(INTERFACE §5-3)
     */
    //   **목걸이도** [2026-11-11 · 사용자 확정 · R453 · item_design §1 「목걸이 옵션 — 죄종 계열」 — ~~죄종 칸 + 공통옵션 세 층~~(09-21 R127)] — 반지와 같은 굴림 · 랜덤 줄 = 그 표 전체(오만 제외)
    const FAMILY_SLOTS = new Set(['weapon', 'armor', 'helmet', 'gloves', 'boots', 'ring', 'amulet']);
    /** 계열마다 옵션 셋 — 옵션 번호(`option`)가 1 · 2 · 3 이다. 로드 검증이 계열표 부위 · 무기군마다 이 셋을 다 요구한다(아래 한 칸 예외만 1 하나) (구조 상수 · INTERFACE §5-3) */
    const FAMILY_OPTIONS = [1, 2, 3];
    /**
     * **한 칸뿐인 계열** [2026-10-21 · 사용자 · R303 · item_design §1 「10-21 방어구 개정」 · INTERFACE §5-3] — 옵션이 1 하나다(변형은 여럿일 수 있다).
     *   오만 — 모든 부위(「오만은 1 · 2 · 3 중 하나만 남기고 모두 삭제」 · 반지는 최소 · 최대 데미지 둘) · 장갑 시기 — 다섯 변형 한 칸(「다섯 중에 1개가 나오는거야」). 구조 상수
     */
    //   마법 무기 시기도 한 칸이다 — 원소 관통(그 무기의 원소 · 2026-11-11 · R442 · 2026-11-17 R531 원소 저항 감소 겹을 걷었다) · `kind` = 무기군 `damageKind`(무기만 · 나머지 부위는 null)
    const singleOption = (slot, sin, kind = null) => sin === 'pride' || (slot === 'gloves' && sin === 'envy') || (slot === 'weapon' && kind === 'magic' && sin === 'envy');
    //   ~~두 칸뿐인 계열 `twoOptions`(반지 시기 ① ② · 10-29 R382)~~ — 2026-11-30 R617 반지 시기 ③ 명중률로 셋이 됐다(사용자 「시기에 명중률넣어주고」)
    /**
     * **빈 칸** [2026-10-30 · 사용자 「기존에 다른 죄종에 있던 경험치 증가는 모두 삭제해 다른걸로 넣을게 내가」 · R393 · item_design §1 · INTERFACE §5-3] — 경험치를 탐욕 칸에만 남기고 걷은 자리.
     *   그 옵션 번호의 행이 없다 — 사용자가 채우면 여기서 지운다. 구조 상수
     */
    //   갑옷 나태 ② · 투구 나태 ① · 신발 폭식 ① 은 2026-11-11 사용자가 채웠다(R444 · R447 · R451) · 반지 폭식 ③ 은 2026-11-30 체력 +수치로 채웠다(R621)
    //   **마법 무기 색욕 ③** [2026-11-11 · 사용자 「최소데미지/최대데미지 삭제」 · R442] — 무기는 피해 종류까지 키에 든다(`weapon/magic:…`)
    //   **물리 무기 시기 ②** [2026-11-17 · 사용자 「아이템에 관통, 스킬에 감소」 · R531] — 방어력 감소 겹을 걷은 자리 · 이미 가진 무기의 그 줄은 그대로 읽는다(`skill_effects.weaponOnHit`)
    //   **갑옷 시기 ① ② · 투구 시기 ② · 신발 시기 ①** [2026-11-25 · 사용자 「반격과 반사를 모든 장비에서 뺴고 유저 스탯에서도 뺴버리자」 · 「일단비워둬」 · R585] — 반격 · 반사를 걷은 자리
    //     이미 가진 장비의 그 줄은 불러올 때 지운다(`stripRetired`) · 갑옷 시기 ① 은 2026-11-26 사용자가 채웠다(최대 원소 저항 넷 중 하나 — 투구 시기 ① 과 같은 줄)
    //   **갑옷 분노 ②** [2026-11-26 · 사용자 「분노의 피해감소를 빼버리자 피해감소가 너무 많이 들어가면 좀 그런데」] — 피해 감소를 걷은 자리 · 이미 가진 장비의 그 줄은 그대로 읽는다(stat 은 다른 출처가 쓴다)
    const EMPTY_CELLS = new Set(['weapon/magic:lust:3', 'weapon/physical:envy:2',
        'armor:wrath:2', 'armor:envy:2', 'helmet:envy:2', 'boots:envy:1']);
    /**
     * **걷은 옵션 stat** [2026-11-25 · R585 · INTERFACE §2-5 · §4] — 어느 표에도 없고 전투 · 시트가 읽지 않는다. 이미 가진 장비의 그 줄은 불러올 때 지운다(`stripRetired`)
     */
    const RETIRED_STATS = new Set(['counter_chance', 'reflect_damage']);
    /** 걷은 stat 의 줄을 지운다 — **아이템을 고친다**(제자리) · 지운 줄 수를 돌려준다 · 이름 · 죄종 · 단어 · 다른 줄은 그대로 · 멱등 · rng 0 */
    function stripRetired(item) {
        if (!item || !Array.isArray(item.affixes)) return 0;
        const n = item.affixes.length;
        item.affixes = item.affixes.filter(a => !RETIRED_STATS.has(a?.stat));
        return n - item.affixes.length;
    }
    /**
     * **장갑 시기는 갈래 특성이 정한다** [2026-11-17 · 사용자 「장갑에 공속 붙으면 방어력…, 캐스팅속도 붙으면 원소…」 · R531 · **건틀릿 2026-11-27** · 사용자 「최대원소 저항4개중에 1개 붙거나 경직시간 증가로하자」 · R604 ·
     *   item_design §1 「10-21 방어구 개정」 · INTERFACE §5-3] — 갈래 특성 stat(없으면 `''`) → 시기 칸에 남기는 변형.
     *   가죽 공격 속도 = 방어력 관통 · 가죽 캐스팅 속도 = 원소 관통 넷 · 건틀릿(피해 감소) = 최대 원소 저항 넷 + 경직 시간 증가 · 갈래 없는 장갑 = 방어력 관통 + 원소 관통 넷(옛 다섯) ·
     *   표에 없는 특성은 거르지 않는다 · 변형만 거르므로 옵션 수 · 굴림 횟수는 그대로다(rng 소비 순서 불변 — INTERFACE §5-2). 구조 상수
     */
    const GLOVES_ENVY_BY_TRAIT = {
        aspd_pct: st => st === 'def_ignore',
        cast_speed_pct: st => String(st).startsWith('res_reduction_'),
        damage_reduction: st => String(st).startsWith('res_max_') || st === 'stagger_dur_pct',
        '': st => st === 'def_ignore' || String(st).startsWith('res_reduction_'),
    };
    /**
     * **장갑 오만도 갈래 특성이 정한다** [2026-11-27 · 사용자 「가죽장갑은 애초에 태생을 물리/마법으로 나누고 물리면 공격속도, 마법이면 캐스팅속도로」 · 「(건틀릿은) 레벨당 방어력/레벨당체력으로가자」 · R604 ·
     *   item_design §1 · INTERFACE §5-3] — 가죽은 굴린 특성이 태생이다(공격 속도 = 물리 · 캐스팅 속도 = 마법). 갈래 특성 stat(없으면 `''`) → 오만 칸에 남기는 변형.
     *   물리 가죽 = 레벨당 공격 속도 · 마법 가죽 = 레벨당 캐스팅 속도 · 건틀릿 = 레벨당 방어력 / 레벨당 체력 · 갈래 없는 장갑 = 레벨당 공격 속도(옛 한 줄) · 굴림 횟수 그대로. 구조 상수
     */
    const GLOVES_PRIDE_BY_TRAIT = {
        aspd_pct: st => st === 'aspd_per_level_pct',
        cast_speed_pct: st => st === 'cast_speed_per_level_pct',
        damage_reduction: st => st === 'def_per_level' || st === 'hp_per_level',
        '': st => st === 'aspd_per_level_pct',
    };
    /**
     * **원소 변형을 한 덩어리로 세는 장갑 특성** [2026-11-27 · 사용자 「최대원소 저항4개중에 1개 붙거나 경직시간 증가로하자」 · 반반 · R604 · INTERFACE §5-3] —
     *   건틀릿 시기 = 최대 원소 저항(넷 중 하나) 50% / 경직 시간 증가 50%. 변형 굴림이 덩어리(원소 접미를 뗀 stat)를 먼저 고르고 그 안에서 고른다 — 굴림은 같은 1회(`bundledPick`). 구조 상수
     */
    const GLOVES_ENVY_BUNDLE = new Set(['damage_reduction']);
    /** 장갑 표를 굴린 특성(`ts` · 없으면 null)으로 거른다 — 시기 · 오만 칸의 변형만 · 다른 칸은 그대로 · 순수 */
    const glovesRows = (rows, ts) => {
        const envy = GLOVES_ENVY_BY_TRAIT[ts ?? ''] ?? null, pride = GLOVES_PRIDE_BY_TRAIT[ts ?? ''] ?? null;
        return rows.filter(r => !(envy && r.sin === 'envy' && !envy(r.stat)) && !(pride && r.sin === 'pride' && !pride(r.stat)));
    };
    const optionsOf = (slot, sin, kind = null) => (singleOption(slot, sin, kind) ? [1] : FAMILY_OPTIONS)
        .filter(o => !EMPTY_CELLS.has(`${slot}:${sin}:${o}`) && !(kind && EMPTY_CELLS.has(`${slot}/${kind}:${sin}:${o}`)));
    /**
     * 원소 어휘 — 옵션 stat 이름에서 원소를 읽는다(`fire_dmg_pct` · `res_reduction_fire` · `res_down_stack_fire`) · `hero.ELEMENTS` 와 같은 어휘(구조 상수 · INTERFACE §5-3).
     * **무기 하나에 원소 하나** [2026-11-11 · 사용자 「색욕과 시기의 원소는 무조건 같은 원소로만나오도록」 · R442] — 무기에 원소 줄이 처음 붙으면 그 원소를 따르고 다음 원소 줄은 그 원소 변형에서만 고른다(`familyOptions`)
     */
    const ELEMENT_IDS = ['fire', 'cold', 'lightning', 'poison'];
    const elementOf = stat => ELEMENT_IDS.find(e => stat === `${e}_dmg_pct` || String(stat).endsWith(`_${e}`)) ?? null;
    /** 원소를 뗀 stat — 원소 변형 넷을 한 덩어리로 센다(`res_max_fire` → `res_max`) · 원소가 없으면 그대로 */
    const elementStem = stat => {
        const e = elementOf(stat);
        return !e ? stat : stat === `${e}_dmg_pct` ? 'dmg_pct' : String(stat).slice(0, -(e.length + 1));
    };
    /**
     * 덩어리 변형 굴림 [2026-11-27 · R604 · `GLOVES_ENVY_BUNDLE`] — 덩어리(`elementStem` · 표 행 순 첫 등장)를 균등하게 고르고 그 안에서 균등하게 고른다.
     * 굴림은 같은 1회 — `r × 덩어리 수` 의 소수부를 덩어리 안 굴림으로 다시 쓴다(rng 소비 수 불변 · 덩어리마다 한 행이면 `vars[⌊r × n⌋]` 와 같다)
     */
    function bundledPick(vars, r) {
        const stems = [...new Set(vars.map(v => elementStem(v.stat)))];
        const x = r * stems.length, g = Math.min(stems.length - 1, Math.floor(x));
        const inB = vars.filter(v => elementStem(v.stat) === stems[g]);
        return inB[Math.min(inB.length - 1, Math.floor((x - g) * inB.length))];
    }
    /**
     * 발동 옵션 → 스킬 풀 [2026-10-05 · R206 · R208 · R209 · INTERFACE §5-3 `PROC_POOL`] — 구조 어휘라 CSV 가 아니라 여기 둔다(`PROC_TRIGGERS` 와 같은 자리).
     * ⚠ `proc_struck_buff`(갑옷 오만 ③)는 「방어 쪽으로 한정」 목록이 미정이라 `buff` 그대로다(⚠임시)
     * `proc_struck_defense`(갑옷 나태 ② · 2026-11-11 R444) = **방어 풀**(`skill.csv:armor_pool` — skill_design §11-5 의 `defense_pool` 그대로 · 직업 무관)
     */
    const PROC_POOL = {
        proc_hit_attack: 'attack', proc_cast_attack: 'attack',
        proc_hit_buff: 'buff', proc_cast_buff: 'buff', proc_struck_buff: 'buff',
        proc_cast_debuff: 'curse', proc_struck_debuff: 'curse',
        proc_struck_defense: 'defense',
    };
    const isProc = stat => String(stat).startsWith('proc_');
    // 발동 스킬 풀 — `skill.csv` 의 직업 스킬에서 짓는다(행 순서 = CSV 순서 · 결정론 계약 · INTERFACE §2-5 「죄종 계열 옵션」).
    //   attack = 그 무기군 직업의 **1티어 · 태그 없음 · 적 대상** 스킬 / buff = **버프 풀**(`buff_pool` · 오오라 제외 — 2026-11-12) / curse = curse 태그
    const procDefs = data.procSkillDefs ?? [];
    const tagsOf = s => s.tags ?? [];
    const procAttack = cls => procDefs.filter(s => s.cls === cls && Number(s.tier) === 1 && !tagsOf(s).length && String(s.target ?? '').startsWith('enemy')).map(s => s.id);
    // buff = 버프 풀(`buffPool`) — **오오라는 뺀다**(아래 방어 풀과 같은 이유) [2026-11-12 사용자 「그렇게해」 · skill_design §11-5 · R449 — ~~태그 shout · boost · blessing · control · aura · curse 제외~~]
    const PROC_BUFF = procDefs.filter(s => s.buffPool && !tagsOf(s).includes('aura')).map(s => s.id);
    const PROC_CURSE = procDefs.filter(s => tagsOf(s).includes('curse')).map(s => s.id);
    // defense = 방어 풀(`armorPool`) — **오오라는 뺀다**: 장비 발동은 차례 시전 길로 쏘는데 오오라는 그 길이 안 받아(늘 켜짐 · 한 번에 하나) 줄이 죽는다(버프 풀의 `NOT_BUFF` 와 같은 이유 · R444)
    const PROC_DEFENSE = procDefs.filter(s => s.armorPool && !tagsOf(s).includes('aura')).map(s => s.id);
    /** 그 발동 stat 의 스킬 후보 — `classes` = 무기군 직업(공격 풀만 읽는다 · 갑옷은 []) */
    const procPool = (stat, classes = []) => {
        const kind = PROC_POOL[stat];
        return kind === 'attack' ? [...new Set(classes.flatMap(procAttack))]
            : kind === 'buff' ? PROC_BUFF : kind === 'curse' ? PROC_CURSE : kind === 'defense' ? PROC_DEFENSE : [];
    };
    /**
     * 특정 스킬 +n [2026-10-08 · R225 · item_design §1 「10-07 옵션 개정」 · INTERFACE §5-3 `SKILL_PLUS`] — 줄이 `skill` 을 박고 값은 단계 수(정수)다.
     * 전투 능력치가 아니라 스킬 레벨이다 — `skillPlusOf` 가 모아 `skill.activesFor` 의 `ctx.skillPlus` 로 넘어간다.
     * **장비 옵션 표에서 뺐다** [2026-10-21 · 사용자 「오만은 … 1개씩만 남기고 모두삭제」 · R303] — 표에 서면 로드가 던진다(풀을 안 줘서 조용히 죽은 줄이 된다).
     *   굴림(`familyOptions` 의 `plusPool`)과 합산(`skillPlusOf`)은 남는다 — 옛 아이템의 줄 · 유니크 논의(GAME_DESIGN §10 「유니크 아이템의 남은 칸」 ⑧)
     */
    const SKILL_PLUS = 'skill_plus';
    /** 랜덤 줄에 안 뜨는 죄종 — 이름에 뜰 때 메인 줄로만 붙는다 [2026-10-06 오만 규칙 · R225 · INTERFACE §5-3 `MAIN_ONLY_SINS`] (구조 상수) */
    const MAIN_ONLY_SINS = new Set(['pride']);

    /** 드롭·시작 무기에 쓰는 무기군 = 본편(release=main)뿐 — 확장 직업의 무기는 아직 아무도 못 드니 굴리지 않는다 */
    // ~~classSkills · starterSkills~~ 는 2026-09-29 걷었다(R179) — 무기가 스킬을 안 담는다
    const dropGroups = Object.values(WG).filter(g => g.release === 'main');
    /** 그 직업의 **스킬이 붙는** 무기군들 — 09-10 장착 개방 뒤로는 착용 제한이 아니라 시작 무기 선정에만 쓴다 */
    const groupsFor = cls => dropGroups.filter(g => g.classes.includes(cls));

    /* ── 무기 베이스 — 무기군당 10 = 기본 1 + 단 3 × 계보 3 (2026-11-11 · 사용자 확정 · R445 · item_design §1 「무기 베이스」) ──
       단은 **아이템 레벨이 무조건 정한다**(방어구 단과 같은 경계) — 그 단의 셋(첫 단 아래면 기본 하나)에서만 굴린다 · 단은 이름 · 그림만 바꾼다.
       계보(빠름 · 보통 · 느림)는 공속을 조금씩 다르게 하고 평균 데미지로 평타 DPS 를 맞춘다(`periodMult` → `formula.weaponLine`). */
    /** 계보 어휘 = 단 안의 행 순서 (구조 상수 — INTERFACE §5-3) */
    const WEAPON_LINES = ['fast', 'mid', 'slow'];
    const WB = data.weaponBases ?? {};
    /** 베이스 id → 행 (무기군을 넘는 유일 id) */
    const WB_BY_ID = {};
    (() => {
        const bad = why => { throw new Error(`item: weapon_base.csv — ${why}`); };
        const armorTiers = [...new Set((data.itemBases?.armor ?? []).map(b => b.tierMin ?? 1))].sort((a, b) => a - b);
        for (const [gid, rows] of Object.entries(WB)) {
            if (!WG[gid]) bad(`모르는 무기군 '${gid}'`);
            const base0 = rows.filter(r => r.tier === 0);
            if (base0.length !== 1 || base0[0].line !== null) bad(`'${gid}' — 단 0(기본)은 계보 없이 하나여야 한다`);
            // 행 순서 = 단 오름차순 · 단 안은 계보 순서 — 드롭이 CSV 순서로 후보를 쓴다(결정론 계약)
            if (rows.some((r, i) => i > 0 && r.tier < rows[i - 1].tier)) bad(`'${gid}' — 행이 단 순서가 아니다`);
            const tiers = [...new Set(rows.map(r => r.tier))];
            if (tiers.some((t, i) => t !== i)) bad(`'${gid}' — 단이 0 부터 하나씩 이어지지 않는다 (${tiers.join(',')})`);
            const mins = tiers.map(t => {
                const ls = rows.filter(r => r.tier === t);
                if (t > 0 && ls.map(r => r.line).join() !== WEAPON_LINES.join()) bad(`'${gid}' 단 ${t} — 계보가 ${WEAPON_LINES.join(' · ')} 하나씩이 아니다 (${ls.map(r => r.line).join(',')})`);
                const m = [...new Set(ls.map(r => r.minIlvl))];
                if (m.length !== 1 || !Number.isInteger(m[0])) bad(`'${gid}' 단 ${t} — 해금 레벨이 하나의 정수가 아니다 (${m.join(',')})`);
                return m[0];
            });
            if (mins[0] !== 1 || mins.some((m, i) => i > 0 && !(m > mins[i - 1]))) bad(`'${gid}' — 해금 레벨이 단 0 = 1 부터 단 따라 올라야 한다 (${mins.join(',')})`);
            if (armorTiers.length && mins.join() !== armorTiers.join()) bad(`'${gid}' — 단 해금 레벨 ${mins.join(',')} ≠ 방어구 단 ${armorTiers.join(',')}(item_base.csv:tier_min_ilvl) · 단 경계는 방어구와 같다`);
            for (const r of rows) {
                if (!(typeof r.periodMult === 'number' && r.periodMult > 0)) bad(`'${r.id}' — period_mult 는 0 보다 큰 수여야 한다 (${r.periodMult})`);
                if (WB_BY_ID[r.id]) bad(`base_id '${r.id}' 가 겹친다`);
                WB_BY_ID[r.id] = r;
            }
        }
    })();
    /** 그 무기군 · 그 아이템 레벨의 **단 행**(원본 행 · CSV 순서) — 열린(`minIlvl ≤ ilvl`) 행 중 해금 레벨이 가장 높은 행들 · 풀이 없으면 [] */
    function weaponTier(groupId, ilvl) {
        const open = (WB[groupId] ?? []).filter(r => r.minIlvl <= ilvl);
        if (!open.length) return [];
        const top = Math.max(...open.map(r => r.minIlvl));
        return open.filter(r => r.minIlvl === top);
    }
    /**
     * 그 무기군에서 그 아이템 레벨에 나오는 세부 베이스 `[{id, ko, en, tier, line}]` [신설 2026-11-11 · R445 — ~~`weaponBaseAt`(제작 레벨 사다리 · 하나)~~ 대체] —
     * 그 단의 셋(첫 단 아래면 기본 하나) · CSV 순서. **드롭(`build`) · 연구소 대장간 줄(같은 굴림 — R574)이 같은 후보를 쓴다.** rng 0 · 새 객체
     */
    const weaponBasesAt = (groupId, ilvl) => weaponTier(groupId, ilvl).map(b => ({ id: b.id, ko: b.ko, en: b.en, zh: b.zh, tier: b.tier, line: b.line }));

    /* ── 무기 옵션 표 — 죄종 계열표 (item_design §1 「무기 옵션 — 죄종 계열」 · 2026-09-11 · R78 · 계열표 2026-10-05 · R206 · R208) ── */
    const sinOpts = data.weaponSinOptions ?? [];
    // `wdmg` — 무기 피해 가운데 값에 대한 비율(정수 · 무기 피해와 같이 자란다) · `tenth` — 0.1 단위 고정값(ilvl 무관) [2026-10-05 · INTERFACE §2-5 접사 값 규칙]
    // `level` — 발동 스킬 레벨(정수 · ilvl 무관) · 확률 `v` 는 고정 [balance.csv:<stat>_chance] [2026-11-24 · R567 · INTERFACE §2-5 「발동 레벨 줄」]
    const SCALES = ['growth', 'band', 'flat', 'fine', 'wdmg', 'tenth', 'level'];
    /** 고정값(퍼센트가 아닌) 스케일 — `pctStat` 이 가른다 */
    const FIXED_SCALES = new Set(['growth', 'band', 'wdmg', 'tenth']);
    /** 그 무기군에 이 행이 붙는가 — `all` · damageKind · 직업 id 중 하나가 맞으면. 물리 / 마법 / 마법사 / 사제로 갈리는 자리다 */
    const appliesTo = (row, g) => row.appliesTo === 'all' || row.appliesTo === g.damageKind || (g.classes ?? []).includes(row.appliesTo);
    /** 발동 레벨 행(스케일 `level`)의 고정 확률 [balance.csv:<stat>_chance] (R567) */
    const levelChance = stat => B[`${stat}_chance`];
    /** 발동 레벨 행의 로드 검증 — 발동 stat · 고정 확률 0 초과 1 이하 · 맨 위 단 위끝 레벨 ≤ 책 업그레이드 상한 + 1 (R567 · INTERFACE §2-5 「발동 레벨 줄」) */
    const checkLevelRow = (r, table) => {
        if (r.scale !== 'level') return;
        if (!isProc(r.stat)) throw new Error(`item: ${table} ${r.sin} ${r.stat} — 스케일 level 은 발동 옵션에만 선다`);
        const c = levelChance(r.stat);
        if (!(Number.isFinite(c) && c > 0 && c <= 1)) throw new Error(`item: balance.csv ${r.stat}_chance '${c}' — 발동 레벨 줄 고정 확률은 0 초과 1 이하여야 한다`);
        const top = Math.max(1, Math.round(r.max * TOP_BAND));   // `valueOf` 의 level 갈래와 같은 반올림 — valueOf 는 아래에서 선언된다
        if (top > B.skillbook_upgrade_max + 1) throw new Error(`item: ${table} ${r.sin} ${r.stat} 맨 위 단 레벨 ${top} — 스킬 레벨 상한 ${B.skillbook_upgrade_max + 1} 을 넘는다`);
    };
    // 로드 검증 — 어휘 밖의 값이 조용히 새면 굴림이 빈 후보를 만들고 아무도 모른다. 즉시 던진다.
    //   **드롭 무기군마다 죄종마다 옵션 1 · 2 · 3 이 다 있어야 한다**(오만은 1 하나 — `optionsOf`) — 한 칸이 비면 메인 줄이 그 계열에서 덜 고르고(소비는 그대로) 아무도 모른다
    {
        const classIds = new Set(Object.values(WG).flatMap(g => g.classes ?? []));
        const okTarget = t => t === 'all' || t === 'physical' || t === 'magic' || classIds.has(t);
        for (const r of sinOpts) {
            if (!SCALES.includes(r.scale)) throw new Error(`item: weapon_sin_option ${r.stat} scale '${r.scale}'`);
            if (!okTarget(r.appliesTo)) throw new Error(`item: weapon_sin_option ${r.stat} applies_to '${r.appliesTo}'`);
            if (!(r.max >= r.min)) throw new Error(`item: weapon_sin_option ${r.stat} 범위 ${r.min}~${r.max}`);
            if (!data.sins.includes(r.sin)) throw new Error(`item: weapon_sin_option 죄종 '${r.sin}'`);
            // 옵션 번호는 그 행이 붙는 피해 종류마다 열린 칸이어야 한다(마법 시기 한 칸 · 마법 색욕 ③ 빈 칸 — R442)
            const kinds = r.appliesTo === 'physical' || r.appliesTo === 'magic' ? [r.appliesTo]
                : r.appliesTo === 'all' ? ['physical', 'magic'] : [...new Set(Object.values(WG).filter(g => (g.classes ?? []).includes(r.appliesTo)).map(g => g.damageKind))];
            if (kinds.some(k => !optionsOf('weapon', r.sin, k).includes(r.option))) throw new Error(`item: weapon_sin_option ${r.sin} ${r.stat} option '${r.option}' (${r.appliesTo})`);
            if (isProc(r.stat) && !PROC_POOL[r.stat]) throw new Error(`item: weapon_sin_option 발동 '${r.stat}' 의 풀이 없다 (PROC_POOL)`);
            checkLevelRow(r, 'weapon_sin_option');
            if (r.stat === SKILL_PLUS) throw new Error(`item: weapon_sin_option ${r.sin} 의 ${SKILL_PLUS} — 2026-10-21 장비에서 뺐다(R303)`);
        }
        if (sinOpts.length) for (const g of dropGroups) for (const sin of data.sins) {
            const have = new Set(sinOpts.filter(r => r.sin === sin && appliesTo(r, g)).map(r => r.option));
            for (const o of optionsOf('weapon', sin, g.damageKind)) if (!have.has(o)) throw new Error(`item: weapon_sin_option — 무기군 ${g.id} 의 ${sin} 옵션 ${o} 이 없다`);
        }
    }

    /* ── 방어구 옵션 표 (item_design §1 「갑옷 옵션」 · 「10-21 방어구 개정」 · 2026-09-18 · 네 부위 계열표 2026-10-21 R303) ── */
    const armorSinOpts = data.armorSinOptions ?? [];
    const ARMOR_SLOTS = (data.slots ?? []).filter(isArmor);
    // 로드 검증 — 무기 표와 같은 이유로 즉시 던진다. 게다가 **부위마다 일곱 죄종이 다 차 있어야 한다** — 한 칸이 비면
    //   그 죄종을 굴린 방어구의 칸이 조용히 비고(소비는 그대로) 아무도 모른다. **죄종마다 옵션 1 · 2 · 3**(한 칸 계열은 1 하나 — `optionsOf`)
    //   ~~공통옵션 행이 없어야 한다~~ — `armor_common_option.csv` 는 2026-10-21 R303 퇴역
    {
        for (const r of armorSinOpts) {
            if (!ARMOR_SLOTS.includes(r.slot)) throw new Error(`item: armor_sin_option ${r.stat} slot '${r.slot}' 은 방어구 부위가 아니다`);
            if (!SCALES.includes(r.scale)) throw new Error(`item: armor_sin_option ${r.stat} scale '${r.scale}'`);
            if (!(r.max >= r.min)) throw new Error(`item: armor_sin_option ${r.stat} 범위 ${r.min}~${r.max}`);
            if (r.scale === 'band' && typeof r.perIlvl !== 'number') throw new Error(`item: armor_sin_option ${r.stat} band 행에 per_ilvl 이 없다`);
            if (!data.sins.includes(r.sin)) throw new Error(`item: armor_sin_option 죄종 '${r.sin}'`);
            if (!optionsOf(r.slot, r.sin).includes(r.option)) throw new Error(`item: armor_sin_option ${r.slot} ${r.sin} ${r.stat} option '${r.option}'`);
            if (isProc(r.stat) && !PROC_POOL[r.stat]) throw new Error(`item: armor_sin_option 발동 '${r.stat}' 의 풀이 없다 (PROC_POOL)`);
            checkLevelRow(r, 'armor_sin_option');
            if (r.stat === SKILL_PLUS) throw new Error(`item: armor_sin_option ${r.slot} ${r.sin} 의 ${SKILL_PLUS} — 2026-10-21 장비에서 뺐다(R303)`);
            if (RETIRED_STATS.has(r.stat)) throw new Error(`item: armor_sin_option ${r.slot} ${r.sin} 의 ${r.stat} — 2026-11-25 장비에서 뺐다(R585)`);
        }
        for (const slot of ARMOR_SLOTS) {
            for (const sin of data.sins) {
                const have = new Set(armorSinOpts.filter(r => r.slot === slot && r.sin === sin).map(r => r.option));
                for (const o of optionsOf(slot, sin))
                    if (!have.has(o)) throw new Error(`item: armor_sin_option 에 ${slot} · ${sin} 옵션 ${o} 행이 없다`);
            }
        }
        // 굴리는 베이스 특성 [2026-10-21 · R303] — 어휘 · 범위 · **그 부위 표에 같은 능력치가 없다**(한 아이템에 같은 줄이 두 번 서지 않게 · item_design §1 「10-21 방어구 개정」 규칙)
        for (const [slot, groups] of Object.entries(AG)) for (const g of Object.values(groups)) {
            const tr = g.trait;
            if (!tr) continue;
            if (!ARMOR_SLOTS.includes(slot)) throw new Error(`item: armor_group ${slot}/${g.id} 특성 — 방어구 부위가 아니다`);
            if (!tr.stats?.length || !SCALES.includes(tr.scale) || tr.scale === 'band' || !(tr.max >= tr.min) || !(tr.min > 0))
                throw new Error(`item: armor_group ${slot}/${g.id} 특성 ${tr.stats} ${tr.scale} ${tr.min}~${tr.max}`);
            for (const st of tr.stats)
                if (armorSinOpts.some(r => r.slot === slot && r.stat === st)) throw new Error(`item: armor_group ${slot}/${g.id} 특성 '${st}' 이 ${slot} 표에도 있다 — 한 아이템에 두 번 선다`);
        }
    }
    /* ── 반지 · 목걸이 옵션 표 (item_design §1 「반지 · 목걸이」 · 2026-09-21 · R127) ── */
    const accSinOpts = data.accessorySinOptions ?? [];
    const amuletSkills = data.amuletSkills ?? [];
    const ringBaseOpts = data.ringBaseOptions ?? [];
    const ringTags = [...new Set(ringBaseOpts.map(r => r.tag))];
    const ringEffects = ['cooldown', 'damage', 'extra_hit', 'duration', 'value', 'heal'];
    for (const r of ringBaseOpts) {
        if (!['aoe', 'single', 'multihit', 'boost', 'blessing', 'shout', 'aura', 'restore', 'curse'].includes(r.tag)
            || !ringEffects.includes(r.effect) || !(Number.isFinite(r.min) && Number.isFinite(r.max) && r.min >= 0 && r.max >= r.min)
            || ringBaseOpts.filter(x => x.tag === r.tag && x.effect === r.effect).length !== 1)
            throw new Error(`item: ring_base_option ${r.tag}/${r.effect} — 태그·효과·범위·중복 검사 실패`);
    }
    if (!Number.isInteger(B.amulet_skill_plus_min) || !Number.isInteger(B.amulet_skill_plus_max) || B.amulet_skill_plus_min < 0 || B.amulet_skill_plus_max < B.amulet_skill_plus_min)
        throw new Error('item: 목걸이 스킬 레벨 범위가 잘못됐다');
    /** 발동 조건 어휘 — 타격 시 · 피격 시 · n초마다. 구조 어휘라 CSV 가 아니라 여기 둔다(`SCALES` 와 같은 자리) */
    const ACC_SLOTS = (data.slots ?? []).filter(baseless);
    if (ACC_SLOTS.includes('amulet') && !amuletSkills.length) throw new Error('item: 목걸이 기본 스킬 후보가 비었다');
    if (ACC_SLOTS.includes('ring')) {
        const expected = { aoe: ['cooldown', 'damage'], single: ['cooldown', 'damage'], multihit: ['damage', 'extra_hit'],
            boost: ['duration', 'value'], blessing: ['duration', 'value'], shout: ['duration', 'value'], aura: ['value'], restore: ['cooldown', 'heal'], curse: ['duration', 'value'] };
        for (const [tag, effects] of Object.entries(expected)) {
            const rows = ringBaseOpts.filter(r => r.tag === tag);
            if (rows.length !== effects.length || effects.some(effect => !rows.some(r => r.effect === effect))) throw new Error(`item: ring_base_option ${tag} 효과가 기획과 다르다`);
        }
    }
    // 로드 검증 — 방어구 표와 같은 이유로 즉시 던진다. **두 부위마다 일곱 죄종이 다 차 있어야 하고**, 목걸이 베이스마다 발동 조건이 하나 있어야 한다
    {
        for (const [name, rows] of [['accessory_sin_option', accSinOpts]]) {
            for (const r of rows) {
                if (!SCALES.includes(r.scale)) throw new Error(`item: ${name} ${r.stat} scale '${r.scale}'`);
                if (!(r.max >= r.min)) throw new Error(`item: ${name} ${r.stat} 범위 ${r.min}~${r.max}`);
                if (r.scale === 'band' && typeof r.perIlvl !== 'number') throw new Error(`item: ${name} ${r.stat} band 행에 per_ilvl 이 없다`);
            }
        }
        for (const r of accSinOpts) {
            if (!ACC_SLOTS.includes(r.slot)) throw new Error(`item: accessory_sin_option ${r.stat} slot '${r.slot}' 은 반지 · 목걸이가 아니다`);
            if (!data.sins.includes(r.sin)) throw new Error(`item: accessory_sin_option 죄종 '${r.sin}'`);
            // 반지 = 계열표(R382 — 방어구 표와 같은 옵션 번호 · 발동 · 특정 스킬 +n 금지) · 목걸이 = 죄종 칸 하나(`option` 1)
            const opts = FAMILY_SLOTS.has(r.slot) ? optionsOf(r.slot, r.sin) : [1];
            if (!opts.includes(r.option)) throw new Error(`item: accessory_sin_option ${r.slot} ${r.sin} ${r.stat} option '${r.option}'`);
            if (FAMILY_SLOTS.has(r.slot) && (isProc(r.stat) || r.stat === SKILL_PLUS)) throw new Error(`item: accessory_sin_option ${r.slot} ${r.sin} 의 ${r.stat} — 장비 발동 · 특정 스킬 +n 은 반지에 없다`);
        }
        for (const slot of ACC_SLOTS) {
            for (const sin of data.sins) {
                const have = new Set(accSinOpts.filter(r => r.slot === slot && r.sin === sin).map(r => r.option));
                for (const o of FAMILY_SLOTS.has(slot) ? optionsOf(slot, sin) : [1])
                    if (!have.has(o)) throw new Error(`item: accessory_sin_option 에 ${slot} · ${sin} 옵션 ${o} 행이 없다`);
            }
        }

    }
    const accSinRows = (slot, sin) => accSinOpts.filter(r => r.slot === slot && r.sin === sin);
    /** 계열표 부위(무기 밖)의 표 행 — 방어구 넷은 `armor_sin_option` · 반지 · 목걸이는 `accessory_sin_option` 의 그 부위 행(R382 · R453) */
    const familyRows = slot => (slot === 'ring' || slot === 'amulet' ? accSinOpts : armorSinOpts).filter(r => r.slot === slot);

    // ~~armorSinRows · armorCommonRows~~ — 2026-10-21 R303 퇴역(방어구 넷이 계열표 — `familyOptions` 가 그 부위의 행을 받는다)

    /**
     * 희귀도 — 가중치 1회. **훑는 순서는 일반 → 매직 → 레어 → 에픽 → 레전더리**다 [일반 신설 2026-09-14 · R86 · 에픽 · 레전더리 2026-10-24 · R342 · item_design §1].
     * **매직아이템 획득확률은 레어 이상 가중치에 곱한다** [2026-09-11 · R78 · item_design §1 「무기 옵션」 · 에픽 · 레전더리까지 R342 ⚠임시] — 일반·매직 가중치는 안 건드린다.
     * `magicFind` 는 파티 평균(비율)이고 0 이면 종전과 같다 — 굴림 수는 언제나 1회다
     * `weights` `{normal, magic, rare, epic?, legendary?}`(없는 칸은 0) 를 주면 드롭 가중치 대신 그것으로 굴린다 — **제작**이 제 가중치를 넘긴다 [2026-09-15 · R96 · item_design §7-1]
     *   · 몬스터는 등급 × 단 한 행(`gear_rarity.csv` · R350) — 난이도가 안 연 등급은 그 행의 0 이다(~~`max` 위 끝~~ R342 → 2026-10-24 R350 퇴역).
     *   칸이 셋뿐인 가중치는 옛 셋 갈래와 **같은 문턱 · 같은 결과**다(덧셈 순서가 같다)
     */
    const rollRarity = (rng, magicFind = 0, weights = null) => {
        const w = weights ?? { normal: B.rarity_w_normal, magic: B.rarity_w_magic, rare: B.rarity_w_rare };
        const ws = RARITIES.map((r, i) => (w[r] ?? 0) * (i >= RARE_AT ? 1 + magicFind : 1));
        const x = rng() * ws.reduce((a, b) => a + b, 0);
        let acc = 0;
        for (let i = 0; i < ws.length; i++) if (x < (acc += ws[i])) return RARITIES[i];
        return RARITIES[RARE_AT];   // 가중치가 다 0 일 때 — 옛 셋 갈래와 같이 레어
    };

    /**
     * 랜덤 줄 수 — **희귀도가 정한다** `[balance.csv:item_random_lines_<rarity>]` [2026-10-24 · 사용자 확정 · R342 · item_design §1 희귀도 · INTERFACE §2-5 —
     * ~~칸 `item_random_slots` · 칸마다 붙나(`slotChance` · `slotOn`) · 앞의 `item_random_min` 칸은 늘~~(10-20 R291 · 10-21 R297)].
     * **전 부위 같다** — 반지도 줄을 더 받지 않는다 · 굴리지 않는다 · 다섯 밖의 희귀도면 던진다
     */
    const randomLines = rarity => {
        const n = B[`item_random_lines_${rarity}`];
        if (n === undefined) throw new Error(`item: 희귀도 '${rarity}' 의 랜덤 줄 수가 없다(balance.csv item_random_lines_${rarity})`);
        return n;
    };

    /**
     * 균등 굴림 `u` → 베이스 옵션 값의 자리 [2026-11-18 · 사용자 「베이스옵션 정규분포」 · 「잘라서 써」 · R551 · item_design §2-1 · INTERFACE §2-5 —
     *   ~~아이템 레벨 치우침 `lean`(1레벨 낮은 쪽 · 만렙 높은 쪽 · `item_roll_skew`)~~(10-20 R291) 대체] — 잘린 정규분포(`formula.bellRoll`) · **아이템 레벨과 무관**.
     * 양끝은 그대로(0 → 0 · 1 → 1) · 소비는 부르는 쪽의 `u` 하나 그대로다.
     * 거는 곳 = 베이스 옵션 · 갈래 특성 · 목걸이 · 반지 베이스 — **죄종 줄 · 랜덤 줄은 균등**(단어 범위 `bandRoll` · 2026-11-11 R436)
     */
    const bell = u => F.bellRoll(u);

    /**
     * 베이스 · 특성 줄의 굴림값 `min + bell(u) × (max − min)` — 희귀도 · 아이템 레벨은 범위를 안 바꾼다 [2026-10-20 · R291 — ~~매직은 위끝 × `magic_option_max_mult`~~(10-18 R285) 퇴역 · 분포 R551].
     * `optionRange` 가 `u` = 0 · 1 로 양끝을 낸다 · 죄종 줄 · 랜덤 줄은 `bandRoll`(R436)
     */
    const rollOf = (d, u) => d.min + bell(u) * (d.max - d.min);

    /**
     * 값 하나 — 정의의 `scale` 이 정한다 (item_design §2-1):
     *   growth — 굴림 × growthMult(ilvl), 정수 [2026-09-16 사용자 지시 — 장비 옵션은 소수를 두지 않는다]
     *   band   — 굴림 + ilvl × perIlvl, 정수 (비율 축은 완만하게만 오른다)
     *   flat   — 굴림 그대로, **1% 단위**(비율 · `formula.pctOption`). **ilvl 무관** — % 접사가 곡선을 타면 곱셈층이 두 번 자라 후반이 폭주한다
     *            [2026-09-17 · R111] ~~정수~~ — 퍼센트가 비율로 옮겨 가며 「정수」가 「1% 단위」가 됐다(플레이어가 보는 눈금은 같다)
     *   fine   — flat 과 같되 **0.1% 단위**. 1% 보다 작은 값이 본질인 자리다 — 레벨당 %(오만 데미지 · 공격 속도 · 캐스팅 속도),
     *            1% 단위로 올리면 만렙 기여가 2~5배로 뛰어 값 대역부터 다시 정해야 한다 (2026-09-16 보류 · 09-17 사용자 대기 · GAME_DESIGN §10)
     *   wdmg   — 굴림 × **무기 피해 가운데 값(ilvl)**, 정수 [2026-10-05 · R206] — 색욕 최소 · 최대 데미지가 「무기 피해와 같이 자란다」(item_design §1)
     *   tenth  — 굴림을 **0.1 단위**로 자른 고정값, ilvl 무관 [2026-10-05 · R206 · R209] — 무기 오만 레벨당 최대 · 최소 데미지(× 영웅 레벨) · 체력 재생은 2026-11-25 R584 로 `growth`
     *   level  — 굴림을 반올림한 **정수 스킬 레벨**(하한 1), ilvl 무관 [2026-11-24 · R567] — 발동 줄의 `skillLv` 가 된다(`v` 는 고정 확률 — `familyOptions`)
     */
    const TENTH = 10;   // `tenth` 스케일의 눈금 — 1 / 0.1 (INTERFACE §2-5 접사 값 규칙)
    const valueOf = (d, roll, ilvl) =>
        d.scale === 'growth' ? Math.max(1, Math.round(roll * F.growthMult(ilvl)))
            : d.scale === 'band' ? Math.max(1, Math.round(roll + ilvl * (d.perIlvl ?? 0)))
                : d.scale === 'wdmg' ? Math.max(1, Math.round(roll * F.weaponMid(ilvl)))
                    : d.scale === 'tenth' ? Math.max(1, Math.round(roll * TENTH)) / TENTH
                        : d.scale === 'level' ? Math.max(1, Math.round(roll))
                            : F.pctOption(roll, d.scale === 'fine');

    /**
     * 퍼센트 채널인가 [2026-09-17 · R111] — 옵션 값이 비율인가 고정값인가를 가른다.
     * 고정값 채널 = 옵션 표의 `growth` · `band` 행 + 옛 무기의 `atk_flat`(R78 에 표에서 빠졌다). **나머지는 전부 퍼센트다**
     */
    //   ~~affixDefs~~ 는 2026-09-21 R127 로 퇴역 — 옛 `affix.csv` 의 고정값 행(`hp_flat` growth)은 장신구 · 신발 표가 같은 이름으로 이어 든다
    //   갈래 특성(R303)도 같은 규칙 — 고정값 스케일의 특성(그리브스 절대값 피해 감소 `growth`)은 고정값 채널이다
    const traitDefs = Object.values(AG).flatMap(gs => Object.values(gs)).map(g => g.trait).filter(Boolean);
    const flatStats = new Set([...sinOpts, ...armorSinOpts, ...accSinOpts].filter(d => FIXED_SCALES.has(d.scale)).map(d => d.stat)
        .concat(traitDefs.filter(t => FIXED_SCALES.has(t.scale)).flatMap(t => t.stats), 'atk_flat'));
    const pctStat = stat => !flatStats.has(stat);

    // ~~rollAffixes · affixCount~~ — 2026-09-21 R127 퇴역. 목걸이 · 반지가 마지막 사용자였다 (아래 `accessoryOptions`)

    /**
     * 목걸이 베이스 옵션 — 특정 기본 스킬 +n(R309). 후보 1회 → 값 1회.
     * 값은 잘린 정규분포(가운데 = 범위 가운데 · 아이템 레벨 무관 · R551)로 고른 정수이며 0이면 접사를 만들지 않는다.
     * `skillPlusOf`가 합산하고 고유·배운 스킬 레벨에 적용한다. 기존 장비를 재굴림하지 않는다.
     */
    function amuletBase(rng, ilvl) {
        const sr = rng(), vr = rng();
        const lo = B.amulet_skill_plus_min, hi = B.amulet_skill_plus_max;
        const v = Math.min(hi, lo + Math.floor(bell(vr) * (hi - lo + 1)));
        return v > 0 && amuletSkills.length ? [{ stat: SKILL_PLUS, v, skill: amuletSkills[Math.floor(sr * amuletSkills.length)], src: 'fixed' }] : [];
    }
    function ringBase(rng, ilvl) {
        const tr = rng(), er = rng(), vr = rng();
        if (!ringTags.length) return [];
        const tag = ringTags[Math.floor(tr * ringTags.length)];
        const rows = ringBaseOpts.filter(r => r.tag === tag), row = rows[Math.floor(er * rows.length)];
        return [{ stat: 'skill_tag', tag, effect: row.effect, v: F.pctOption(row.min + bell(vr) * (row.max - row.min)), src: 'fixed' }];
    }

    // ~~accessoryOptions(목걸이 죄종 칸 → 공통옵션 · 09-21 R127)~~ — 2026-11-11 R453 퇴역: 목걸이가 반지와 같은 계열표다(`familyOptions`). 옛 목걸이 줄은 저장된 그대로 읽는다

    /**
     * 죄종 계열 옵션 — 메인 줄 → 랜덤 줄 [2026-10-05 · 사용자 확정 · R206 · R208 · R209 · R210 · item_design §1 「무기 옵션 — 죄종 계열」 · INTERFACE §2-5].
     * 옵션 = (죄종, `option`) — `rows` 는 **그 아이템에 붙는 행만** 받는다(무기 = `appliesTo` · 갑옷 = 그 부위). 같은 옵션의 행 여럿은 변형(종족 셋 · 원소 셋)이다.
     *   메인 줄 — `sins` 마다 그 죄종의 옵션 중 아직 안 붙은 것에서 하나(**반드시**) · 랜덤 줄 — `n` 줄(희귀도가 정한다 · R342) · 계열표 옵션 중 아직 안 붙은 것에서(계열 무관 — 겹쳐도 된다)
     *   **같은 옵션은 한 번** · ~~발동은 아이템당 하나~~(2026-11-11 R442 — 표마다 발동 옵션이 하나라 「같은 옵션은 한 번」이 곧 그 규칙이다 · 분기 걷음) ·
     *   **무기 하나에 원소 하나**(`oneElement` — 무기만 · R442) — 원소 줄이 처음 붙으면 그 원소를 잡고, 다음 원소 줄은 그 원소 변형만 후보로 같은 변형 굴림을 쓴다(소비 수 그대로) ·
     *   **값은 단어 범위**(메인 = 그 칸 단어 `words[k]` 의 범위 · 랜덤 = 랜덤 줄 범위 · 희귀도 무관 · 치우침 없음 — `bandRoll` · 2026-11-11 R436)
     *   **오만(`MAIN_ONLY_SINS`)은 랜덤 줄 후보가 아니다** — 이름에 오만이 뜰 때 메인 줄 하나로만 붙는다(2026-10-06 오만 규칙 · R225)
     *   **풀이 빈 특정 스킬 +n 옵션은 후보가 아니다**(갈래 없는 시작 갑옷 · 방어 관련 스킬이 없는 갑옷군 — R225)
     *   두 줄 모두 `src` 에 그 옵션의 죄종 id 를 든다 — 메인 줄은 `sins` 순서대로 앞에 선다
     * rng 소비(계약 — INTERFACE §5-2): 메인 줄마다 **옵션 1 → 변형 1 → 값 1 → 스킬 1** · 랜덤 줄마다 같은 넷(R342 — ~~붙나 1 먼저~~ R291) —
     *   스킬은 발동 · 특정 스킬 +n 이 아니어도 소비하고, 후보가 비어도 소비 수는 그대로다
     * @param words 이름의 죄종 단어 번호 — `sins` 와 같은 길이(메인 줄의 범위 · R436)
     * @param n 랜덤 줄 수(`randomLines`)
     * @param classes 발동 공격 풀의 직업(무기 = 무기군 직업 · 갑옷 = [])
     * @param plusPool 특정 스킬 +n 의 스킬 후보 — 비면 그 옵션이 안 뜬다 · **장비는 안 준다**(2026-10-21 R303 — ~~무기 `plusPoolWeapon` · 갑옷 `plusPoolArmor` · 투구 버프 풀~~ · 유니크 논의 대기)
     * @param seed 이미 붙은 옵션 키 `used` · 잡은 원소 `element` 의 시작값 — 인챈트가 그 장비의 다른 줄을 넘긴다(R553 · `enchantSeed`) · 드롭은 안 준다(빈 시작) ·
     *   `floor` = 값 굴림의 바닥(비율 0 ~ 1 — 인챈트가 연구소 「인챈트」 지점 값을 넘긴다 · 2026-11-24 · R576 D13) — `vr` 을 `floor + vr × (1 − floor)` 로 옮긴다 · 0 이면 그대로 · 소비 수 불변
     * @param bundle 변형을 원소 덩어리로 센다(`bundledPick` — 건틀릿 시기 반반 · 2026-11-27 R604 · `GLOVES_ENVY_BUNDLE`) · 소비 수 불변
     */
    function familyOptions(rng, rows, sins, words, n, ilvl, classes, plusPool = [], oneElement = false, seed = null, bundle = false) {
        const options = [], byKey = {};
        for (const r of rows) {                                       // 첫 등장 순 = CSV 행 순서
            const key = `${r.sin}:${r.option}`;
            if (!byKey[key]) options.push(byKey[key] = { key, sin: r.sin, rows: [], proc: false, plus: false });
            byKey[key].rows.push(r);
            if (isProc(r.stat)) byKey[key].proc = true;
            if (r.stat === SKILL_PLUS) byKey[key].plus = true;
        }
        const out = [], used = new Set(seed?.used ?? []);
        let element = seed?.element ?? null;   // 이 아이템의 원소 — 무기만(`oneElement`) · 원소 줄이 처음 붙을 때 잡는다
        const floor = Math.min(1, Math.max(0, Number.isFinite(seed?.floor) ? seed.floor : 0));   // 값 굴림의 바닥 — 인챈트 지점 (R576)
        const open = o => !used.has(o.key) && !(o.plus && !plusPool.length);
        // 줄 하나 — 후보가 비어도 넷은 소비한다 · `band` = 그 줄의 범위 비율(메인 = 단어 · 랜덤 = 랜덤 줄 · R436)
        const line = (cands, band) => {
            const or = rng(), sr = rng(), vr0 = rng(), kr = rng();
            const vr = floor > 0 ? floor + vr0 * (1 - floor) : vr0;
            if (!cands.length) return;
            const o = cands[Math.floor(or * cands.length)];
            used.add(o.key);
            // 변형 — 원소를 잡은 무기면 그 원소 변형만(없으면 전부 · 굴림은 그대로 1회)
            const same = oneElement && element ? o.rows.filter(r => elementOf(r.stat) === element) : [];
            const vars = same.length ? same : o.rows;
            const d = bundle ? bundledPick(vars, sr) : vars[Math.floor(sr * vars.length)];
            if (oneElement && !element && elementOf(d.stat)) element = elementOf(d.stat);
            // 발동 레벨 줄(스케일 `level` · R567) — 확률은 고정 · 값 굴림(`vr`)이 스킬 레벨이 된다 · 소비 수 그대로
            const lvRow = d.scale === 'level';
            const rolled = valueOf(d, bandRoll(d, band, vr), ilvl);
            const a = { stat: d.stat, v: lvRow ? levelChance(d.stat) : rolled, src: o.sin };
            if (isProc(d.stat)) {
                const pool = procPool(d.stat, classes);
                a.skill = pool.length ? pool[Math.floor(kr * pool.length)] : null;
                if (a.skill) a.skillLv = lvRow ? rolled : B.item_proc_skill_level;
            }
            if (d.stat === SKILL_PLUS) a.skill = plusPool[Math.floor(kr * plusPool.length)];   // 풀이 비면 `open` 이 이미 뺐다
            out.push(a);
        };
        sins.forEach((sin, k) => line(options.filter(o => o.sin === sin && open(o)), wordBand(sin, words[k])));
        const rb = randomBand(ilvl);
        for (let i = 0; i < n; i++) line(options.filter(o => open(o) && !MAIN_ONLY_SINS.has(o.sin)), rb);
        return out;
    }

    /* ── 인챈트 (item_design §8 · 2026-11-19 · R553 · INTERFACE §2-5) — 레어 이상에 줄 하나 · 랜덤 줄 규칙 그대로 ── */

    /** 인챈트를 받는 등급 — 레어 이상(유니크 포함) · 비용 배수는 `[balance.csv:enchant_cost_mult_<rarity>]`(유니크는 레전더리 키 — 강화와 같은 규칙) */
    const ENCHANT_RARITIES = new Set(['rare', 'epic', 'legendary', 'unique']);
    const enchantMultOf = rarity => B[`enchant_cost_mult_${rarity === 'unique' ? 'legendary' : rarity}`];
    /**
     * 그 장비가 굴린 계열표 — 드롭이 `familyOptions` 에 넘긴 것과 같은 행 · `{rows, classes, oneElement}` 또는 null:
     *   무기 = 무기군 `appliesTo` · 발동 풀은 무기군 직업 · 원소 하나 / 방어구 넷 = 그 부위(장갑은 낀 특성이 시기 · 오만 변형을 거른다 — `glovesRows` · 건틀릿은 `bundle` · R604) /
     *   반지 · 목걸이 = 계열표 · 무기군 · 표가 없으면 null
     */
    function enchantTable(item) {
        const slot = item?.slot;
        if (slot === 'weapon') {
            const g = WG[item.group];
            return g ? { rows: sinOpts.filter(r => appliesTo(r, g)), classes: g.classes ?? [], oneElement: true } : null;
        }
        if (isArmor(slot)) {
            const tr = groupDef(slot, item.group)?.trait ?? null;
            const ts = tr ? (item.affixes ?? []).find(a => a.src === 'fixed' && tr.stats.includes(a.stat))?.stat ?? null : null;
            const rows = armorSinOpts.filter(r => r.slot === slot), gl = slot === 'gloves';
            return { rows: gl ? glovesRows(rows, ts) : rows, classes: [], oneElement: false, bundle: gl && GLOVES_ENVY_BUNDLE.has(ts) };
        }
        if (slot === 'ring' || slot === 'amulet') return { rows: familyRows(slot), classes: [], oneElement: false };
        return null;
    }
    /** 인챈트 대상인가 — 레어 이상이고 계열표가 있다 (일반 · 매직 · 무기군 없는 옛 무기는 아니다) */
    const enchantable = item => !!item && ENCHANT_RARITIES.has(item.rarity) && Number.isFinite(enchantMultOf(item.rarity)) && !!enchantTable(item);
    /**
     * 그 장비의 **다른 줄**(인챈트 줄 · 베이스 줄 · `src` 없는 옛 줄 제외)이 이미 든 옵션 키와 잡은 원소 — 인챈트 후보에서 뺀다.
     * 지금 인챈트 줄의 옵션은 넣지 않는다 — 같은 옵션에 새 값이 다시 나올 수 있다(값 올리기 · item_design §8)
     */
    function enchantSeed(item, tbl) {
        const used = new Set();
        let element = null;
        for (const a of item.affixes ?? []) {
            if (a.ench || a.src === 'fixed' || !a.src) continue;
            const r = tbl.rows.find(x => x.sin === a.src && x.stat === a.stat);
            if (r) used.add(`${r.sin}:${r.option}`);
            if (tbl.oneElement && !element && elementOf(a.stat)) element = elementOf(a.stat);
        }
        return { used, element };
    }
    /** 인챈트 후보 옵션 수 — 계열표의 옵션(죄종 × 번호) 중 오만 · 특정 스킬 +n · 다른 줄에 이미 붙은 옵션을 뺀 수 · rng 0 · 대상이 아니면 0 */
    function enchantCount(item) {
        const tbl = enchantable(item) ? enchantTable(item) : null;
        if (!tbl) return 0;
        const { used } = enchantSeed(item, tbl), keys = new Set();
        for (const r of tbl.rows) if (!MAIN_ONLY_SINS.has(r.sin) && r.stat !== SKILL_PLUS) keys.add(`${r.sin}:${r.option}`);
        return [...keys].filter(k => !used.has(k)).length;
    }
    /**
     * 인챈트 줄 하나 굴림 — 랜덤 줄 한 줄과 같다(`familyOptions` · 메인 줄 0 · 랜덤 줄 1 · 시작값 = `enchantSeed`) · `{…접사, ench: true}` 또는 null ·
     * **아이템을 안 바꾼다**. rng 소비(계약 — INTERFACE §5-2): 옵션 1 → 변형 1 → 값 1 → 스킬 1 · 대상이 아니거나 후보가 비어도 넷.
     * `floor` = 값 굴림의 바닥(비율 · 연구소 「대장간」 줄 「인챈트」 지점 값 — 2026-11-24 · R576 D13) — 범위 아래 끝만 그만큼 올린다 · 0 이면 지금과 같은 값
     */
    function enchantOption(rng, item, floor = 0) {
        const tbl = enchantable(item) ? enchantTable(item) : null;
        if (!tbl) { for (let i = 0; i < 4; i++) rng(); return null; }   // 소비 수는 언제나 넷 — 줄 하나의 굴림 수(`familyOptions` 의 `line`)
        const a = familyOptions(rng, tbl.rows, [], [], 1, item.ilvl, tbl.classes, [], tbl.oneElement, { ...enchantSeed(item, tbl), floor }, !!tbl.bundle)[0];
        return a ? { ...a, ench: true } : null;
    }
    /**
     * 인챈트 한 번의 비용 `{gold, dust}` 또는 null(대상이 아니다) — 골드 = round(`enchant_gold_base` × `equip_upgrade_gold_ilvl_growth`^(ilvl − 1) × 등급 배수) ·
     * 최하급 가루 = `enchant_dust_base` × 레벨 구간 수(`equip_upgrade_mat_ilvl_band` — 강화와 같은 구간) × 등급 배수 · **횟수 · 강화 단계와 무관**(item_design §8)
     */
    function enchantCost(item) {
        if (!enchantable(item)) return null;
        const m = enchantMultOf(item.rarity), bands = 1 + Math.floor((item.ilvl - 1) / B.equip_upgrade_mat_ilvl_band);
        return { gold: Math.round(B.enchant_gold_base * Math.pow(B.equip_upgrade_gold_ilvl_growth, item.ilvl - 1) * m), dust: Math.round(B.enchant_dust_base * bands * m) };
    }

    /**
     * 무기 옵션 — 베이스 옵션 1 + 죄종 계열 [2026-10-05 · R206 · R208 · R210 — ~~세 층(고정 · 죄종 칸 · 통합)~~ 2026-09-11 R78 대체] — 아이템이 드는 **순서가 곧 표시 순서**다(베이스 옵션 → 메인 → 랜덤).
     * rng 소비(계약 — INTERFACE §5-2): 베이스 옵션 값 1 → `familyOptions`.
     * ⚠ **후보가 비어도 소비 수는 같다** — 무기군 · 표 내용이 소비 수를 바꾸면 같은 시드가 다른 드롭을 낸다(베이스 굴림과 같은 규칙)
     */
    function weaponOptions(rng, g, sins, words, nRandom, ilvl) {
        const lo = B.weapon_fixed_atk_pct_min, hi = B.weapon_fixed_atk_pct_max;
        // 베이스 옵션 — 무기면 무조건 「공격력 +%」 하나. 붙는 것은 규칙이고 값만 굴린다 (item_design §1 베이스 옵션) · 값은 잘린 정규분포 · 아이템 레벨 무관(R551 — ~~레벨 치우침~~ R291)
        const out = [{ stat: 'atk_pct', v: F.pctOption(lo + bell(rng()) * (hi - lo)), src: 'fixed' }];
        // 특정 스킬 +n 풀은 안 준다 — 2026-10-21 장비에서 뺐다(R303 · 표에 서면 로드가 던진다)
        return out.concat(familyOptions(rng, sinOpts.filter(r => appliesTo(r, g)), sins, words, nRandom, ilvl, g.classes ?? [], [], true));
    }

    /**
     * 방어구 옵션 [2026-09-18 · 사용자 확정 · item_design §1 「투구 옵션」 · **네 부위 계열표 2026-10-21 R303** · 「10-21 방어구 개정」] — 순서가 곧 표시 순서.
     *   베이스 「방어력 +%」 1 → **갈래 특성** 1(굴림 · 갈래에 특성이 있을 때만 줄이 선다 — 투구 · 장갑 · 신발) → 죄종 계열(`familyOptions` — 무기와 같다)
     *   ~~장갑 · 신발 세 층(고정 → 죄종 칸 → 공통)~~ — R303 퇴역
     * rng 소비(계약 — INTERFACE §5-2): 베이스 옵션 값 1 → **특성 변형 1 → 특성 값 1**(R303) → `familyOptions`.
     * ⚠ **후보가 비어도 소비 수는 같다** — 특성이 없는 갈래(갑옷군 · 시작 칸)도 특성 둘을 소비한다. 부위 · 갈래 · 표 내용이 소비 수를 바꾸면 같은 시드가 다른 드롭을 낸다.
     *   베이스 「방어력 +%」(`armor_def_pct`)는 **그 아이템 자신의 고유 방어력에만** 곱한다 — 합산은 `hero.computeCombat` 이 아이템마다 한다.
     *   특성 줄은 다른 접사와 같은 채널이다(`src: 'fixed'` · 공속 · 쿨감 · 최대 체력 % · 명중률 · 피해 감소 · 행동 게이지 · 절대값 피해 감소)
     */
    function armorOptions(rng, slot, group, sins, words, nRandom, ilvl) {
        const lo = B.armor_fixed_def_pct_min, hi = B.armor_fixed_def_pct_max;
        const out = [{ stat: 'armor_def_pct', v: F.pctOption(lo + bell(rng()) * (hi - lo)), src: 'fixed' }];
        const tr = groupDef(slot, group)?.trait ?? null;
        const kr = rng(), vr = rng();
        const ts = tr ? tr.stats[Math.floor(kr * tr.stats.length)] : null;
        if (tr) out.push({ stat: ts, v: valueOf(tr, rollOf(tr, vr, ilvl), ilvl), src: 'fixed' });
        // 장갑 — 굴린 특성이 시기 · 오만 칸의 변형을 거른다(R531 · R604 · `glovesRows` · 굴림 횟수 그대로) · 건틀릿 시기는 덩어리 굴림(반반 · `GLOVES_ENVY_BUNDLE`)
        const slotRows = armorSinOpts.filter(r => r.slot === slot);
        const gl = slot === 'gloves';
        // 특정 스킬 +n 풀은 안 준다 — 2026-10-21 장비에서 뺐다(R303)
        return out.concat(familyOptions(rng, gl ? glovesRows(slotRows, ts) : slotRows, sins, words, nRandom, ilvl, [], [], false, null, gl && GLOVES_ENVY_BUNDLE.has(ts)));
    }

    /**
     * 부위 고유값(Implicit) — 방어구만 든다 (무기는 피해 범위 — 파생 `weaponDamage` · 목걸이·반지는 없다).
     * 방어는 **비율 축**이라 곱셈 곡선을 타지 않는다 (§9-0) — ~~ilvl 완만 가산~~ → **10레벨 구간 직선**(2026-09-16 · R107).
     * **부위 배수** [2026-09-16 사용자 확정] — 갑옷 2.0 · 투구 1.0 · 장갑 0.6 · 신발 0.6(`armor_def_slot_*`).
     * **갈래 계수는 부위마다** [개정 2026-09-18 — ~~갑옷군 배수는 갑옷 칸에만~~] — 갑옷 중갑 1.6 · 경갑 1.0 · 로브 0.5 /
     *   투구 플레이트 1 · 가죽 0.4 · 티아라 0.2 / 장갑 · 신발 1 · 가죽 1/3 (`armor_group.csv:def_mult` · 시작 칸은 갈래가 없어 1).
     * ~~개체 편차 1회~~ **2026-09-18 폐지** — 개체차는 베이스 옵션 「방어력 +%」가 든다. **rng 를 안 쓴다**.
     * 값은 **정수**다 [2026-09-16 사용자 지시] — 표기 = 계산.
     */
    function implicitFor(slot, ilvl, group = null) {
        if (!isArmor(slot)) return null;
        const slotMult = B[`armor_def_slot_${slot}`];
        if (typeof slotMult !== 'number') throw new Error(`item: balance.csv 에 'armor_def_slot_${slot}' 이 없다`);
        const gm = groupDef(slot, group)?.defMult ?? 1;
        return { stat: 'def_flat', v: Math.max(1, Math.round(F.armorDefense(ilvl, slotMult, gm))) };
    }

    /**
     * base = 무기면 무기군 정의, 아니면 {ko,en} 이름.
     * opts.weaponBase = (무기) 세부 베이스 고정 — 제작이 고른 줄의 베이스를 넘긴다(2026-09-21 · R445 `weaponBasesAt`). **베이스 굴림은 1회 그대로 소비한다**(값만 안 쓴다).
     * rng 소비 순서(계약 — INTERFACE §5-2): (매직 이상) 접두 죄종 → (레어 · 에픽 · 레전더리) 접미 죄종 →
     *   **(무기 · 방어구 넷) 베이스 옵션 1 + 죄종 계열**(`weaponOptions` · `armorOptions` → `familyOptions` — 줄마다 옵션 1 → 변형 1 → 값 1 → 스킬 1 · 2026-10-05 · 랜덤 줄 수는 희귀도가 정한다 · 붙나 굴림 없음 — 2026-10-24 R342 ·
     *   **방어구는 베이스 옵션 뒤에 갈래 특성 변형 1 → 값 1** — 2026-10-21 R303 · ~~(투구 · 장갑 · 신발) 옵션 세 층~~ R303 퇴역) /
     *   **(반지) 태그 1 → 효과 1 → 값 1 → 죄종 계열** — `ringBase` → `familyOptions` /
     *   **(목걸이) 특정 스킬 1 → 값 1 → 죄종 계열** — `amuletBase` → `familyOptions`(2026-11-11 R453 — ~~`accessoryOptions` 죄종 칸 · 공통옵션~~) →
     *   **(무기) 베이스 1회** [신설 2026-09-10] · ~~(무기) 스킬 1회~~ **2026-09-29 삭제**(R179) · ~~(방어구) 개체 굴림 1회~~ **2026-09-18 삭제** · ~~(무기) 공격력 개체 굴림~~ **2026-09-14 삭제**(R90)
     *   ~~(마법 무기) 원소~~ 는 **2026-09-11 삭제**(R80) — 마법 무기에서 소비 1회가 빠졌다
     */
    function build(rng, slot, rarity, ilvl, base, opts = {}) {
        // 죄종 굴림 수는 일반 0 · 매직 1 · 레어 이상 2다. 오만은 레어 이상의 두 굴림에서만 나온다.
        const sinWeights = opts.useDropSinWeights ? DROP_SIN_WEIGHTS : null;
        const candidates = rarity === 'magic' ? magicSins : data.sins;
        const pre = rarity === 'normal' ? null : pickSin(rng, candidates, ilvl, sinWeights);
        const suf = RARE_PLUS.has(rarity) ? pickSin(rng, candidates.filter(sin => sin !== pre.sin), ilvl, sinWeights) : null;
        const rolls = [pre, suf].filter(Boolean);
        // 어느 굴림에서 오만이 나오든 그 단어만 이름에 쓰고 나머지 메인 줄은 랜덤 줄로 바꾼다.
        const pride = rolls.find(roll => roll.sin === 'pride');
        const named = pride ? [pride] : rolls;
        const sins = named.map(roll => roll.sin);
        const [prefix = null, suffix = null] = sins;
        const words = named.map(roll => roll.word);
        const nRandom = randomLines(rarity) + rolls.length - named.length;
        // 목걸이 베이스 옵션(발동 스킬)은 **죄종 칸보다 앞**에서 굴린다 — 무기 · 방어구의 베이스 옵션이 죄종 칸 앞인 것과 같은 자리 (2026-09-21 · R127)
        const accBase = slot === 'amulet' ? amuletBase(rng, ilvl) : slot === 'ring' ? ringBase(rng, ilvl) : [];
        const item = {
            uid: null,
            slot, rarity, ilvl,
            up: 0,                             // 강화 단계 — 드롭은 굴리지 않는다. 올리는 것은 upgrade 하나뿐
            name: N.composeName(prefix, base, suffix, words),
            implicit: null,
            // 무기(R78) · 방어구(2026-09-18) · 목걸이(2026-09-21 · R127) · 반지(계열표 — 2026-10-29 R382) — 모두 베이스 굴림보다 **앞**에서 굴린다 (§5-2)
            affixes: slot === 'weapon' ? weaponOptions(rng, base, sins, words, nRandom, ilvl)
                : isArmor(slot) ? armorOptions(rng, slot, base?.group ?? null, sins, words, nRandom, ilvl)
                    : familyOptions(rng, familyRows(slot), sins, words, nRandom, ilvl, []),
            sins,
            words,                             // 이름의 죄종 단어 — sins 와 같은 길이 (2026-09-19)
        };
        if (accBase.length) item.affixes.unshift(...accBase);
        if (slot === 'weapon') {
            item.group = base.id;
            // 무기 베이스 — 이름이 실제로 갈리는 무기군만 풀이 있다(weapon_base.csv · 본편 열 전부 · 확장 둘은 없다).
            //   후보 = **그 아이템 레벨 단의 행**(그 단의 셋 · 첫 단 아래면 기본 하나 — `weaponTier` · 2026-11-11 · R445 — ~~무기군의 일곱에서 균등~~)
            // ⚠ **풀이 비어도 1회 소비한다** — 소비 수가 무기군 · 단에 의존하면 같은 시드가 다른 드롭을 낸다
            const cand = weaponTier(base.id, ilvl);
            const br = rng();
            // `opts.weaponBase` — 제작이 고른 줄의 베이스(2026-09-21 · R445). 굴림은 위에서 이미 1회 소비했다 — 소비 수가 경로에 의존하지 않게
            const wbase = opts.weaponBase ? (WB[base.id] ?? []).find(b => b.id === opts.weaponBase) ?? null
                : cand.length ? cand[Math.floor(br * cand.length)] : null;
            if (wbase) {
                item.baseId = wbase.id;
                item.name = N.composeName(prefix, wbase, suffix, words);  // 이름은 베이스 이름으로 다시 조립 — 무기군 이름을 덮는다
            }
            // ~~무기 공격력 = 밑수 × 성장 곡선 × 개체 편차~~ **2026-09-14 폐지 · R90** (battle_design §9-1) — 무기 피해는 박지 않는다.
            //   범위는 무기군 × ilvl × 강화 단계가 정하고(`weaponDamage` · formula.weaponDamage) **rng 소비 1회가 빠졌다**(INTERFACE §5-2)
            // ~~마법 무기는 개체가 원소를 든다~~ **폐기 2026-09-11 · 사용자 지시 · R80** (battle_design §2-1 · §9-5 · item_design §2)
            //   원소는 **스킬의 원소 태그만** 낸다 [2026-10-02 · R198 — ~~관련 옵션이 붙었을 때만~~] — 마법 무기는 평타가 없다(`hero.computeCombat:basic_attack`).
            //   그래서 `element` 키가 아예 없고 **마법 무기에서 rng 소비 1회가 빠졌다**(INTERFACE §5-2).
            //   ⚠ 옛 세이브의 `item.element` 는 읽는 곳이 없어져 **죽은 필드**로 남는다(세이브 버전 무변경 · R77 선례).
            // ~~무기가 담는 액티브 — 개체가 든다(`item.skill` · 그 무기군의 직업 풀에서 1회)~~ **2026-09-29 폐지 · R179** (skill_design §2-1 스킬북) —
            //   무기는 스킬을 담지 않는다. 둘째 액티브 칸은 영웅이 책으로 배운 것(`hero.bookSkill`)이고 **무기에서 rng 소비 1회가 빠졌다**(INTERFACE §5-2)
        } else {
            // 방어구 갈래 — 네 부위가 든다 (item_base.csv:group · 갑옷군 2026-09-16 · 투구 2026-09-17 · 장갑 · 신발 2026-09-18). 시작 칸은 없다.
            //   무기의 `group`(무기군)과 같은 필드를 쓴다 — 슬롯이 둘을 가른다(갈래 id 는 부위마다 겹친다 — `leather`)
            if (base?.group) item.group = base.group;
            // 베이스 id — **무기와 같은 필드**(`baseId`)다 [2026-09-17]. 베이스는 rollGear 가 이미 굴렸고(소비 불변)
            //   여기서는 이름만 쓰던 것을 id 로 같이 남긴다 — 화면이 베이스마다 다른 그림을 고를 수 있게 된다(ui/mock.js:itemArt)
            if (base?.id) item.baseId = base.id;
            item.implicit = implicitFor(slot, ilvl, base?.group ?? null);     // rng 0 — 개체 편차 폐지 (2026-09-18)
        }
        return item;
    }

    /**
     * 그 ilvl 에서 뜨는 베이스 후보 [2026-09-18 · 사용자 확정 · item_design §1 「베이스 — 시작 1 + 갈래 3 × 티어 3」] —
     * 열린(`tierMin ≤ ilvl`) 행 중 **`tierMin` 이 가장 높은 행들**만이다. 방어구는 그 티어의 갈래 셋(투구 · 갑옷) · 둘(장갑 · 신발)이고
     * 시작 칸(클로스 · 부츠)은 ilvl 이 첫 티어 아래일 때만 뜬다. 목걸이 · 반지는 전부 1 이라 전 행이다. **행 순서는 CSV 그대로**(결정론)
     */
    function tierBases(slot, ilvl) {
        const open = (data.itemBases[slot] ?? []).filter(b => (b.tierMin ?? 1) <= ilvl);
        const top = Math.max(...open.map(b => b.tierMin ?? 1));
        return open.filter(b => (b.tierMin ?? 1) === top);
    }

    /**
     * 그 부위 · 그 ilvl 에서 `rollGear` 가 베이스를 굴리는 후보 [신설 2026-09-21 · 제작의 종류 목록 · item_design §7-1] —
     * 무기 = 드롭 무기군(`{id, ko, en}` — id 는 무기군) · 무기 외 = `tierBases`(`{id, ko, en, group}`). **순서는 굴림이 인덱스를 쓰는 순서 그대로**. rng 0
     */
    function basesAt(slot, ilvl) {
        return slot === 'weapon'
            ? dropGroups.map(g => ({ id: g.id, ko: g.ko, en: g.en, zh: g.zh }))
            : tierBases(slot, ilvl).map(b => ({ id: b.id, ko: b.ko, en: b.en, zh: b.zh, group: b.group ?? null }));
    }


    /**
     * **한 벌** — 주어진 부위마다 아이템 하나 [신설 2026-09-11 · R79 · monster_design §5-1 · item_design §1].
     * 몬스터가 **입고 있는** 장비가 이것이고, 처치 드롭은 그중 하나가 **그대로** 나간다(2단계 = 입은 부위 중 하나).
     * rng 소비 순서(계약 — INTERFACE §5-2): 부위 배열 순서대로 — (`ilvlSpread > 0` 이면) 아이템 레벨 1 → 베이스(무기는 `weaponGroup` 을 주면 **0회**) → 희귀도 1 → `build`.
     *   ⚠ **부위 배열 순서가 계약이다** — 같은 부위 묶음이라도 순서가 바뀌면 같은 시드가 다른 한 벌을 낸다.
     * @param opts `{slots, ilvl, ilvlSpread?, ilvlMax?, ilvlMin?, magicFind?, weaponGroup?, itemBase?, weaponBase?, rarityWeights?}`
     *   · `ilvlSpread` 아이템 레벨의 반폭(정수) — 부위마다 `ilvl ± ilvlSpread` 에서 균등 1회 · 하한 1 [2026-10-06 · item_design §1 3단계].
     *     몬스터 장비만 넘긴다(`battle.spawnRound`) — 없거나 0 이면 굴리지 않아 제작 · 상단 · 시작 장비의 수열이 그대로다
     *   · `ilvlMax` 아이템 레벨의 위 끝 — 넘으면 이 값으로 자른다 · 소비 불변. 몬스터 장비만 넘긴다(그 몬스터의 레벨 · 2026-10-24)
     *   · `ilvlMin` 아이템 레벨의 아래 끝 — 위 끝으로 자른 뒤 모자라면 이 값으로 올린다 · 소비 불변. 몬스터 장비만 넘긴다(단이 고정하면 그 몬스터의 레벨 — 헬 · 2026-10-28 · R366)
     *   · 아이템 레벨의 천장은 언제나 만렙 `[balance.csv:hero_level_cap]` — 어느 경로(드롭 · 상단 · 제작 · 탐험 · 상자 · 결투장)든 넘치면 자른다 (2026-10-24)
     *   · `magicFind` 파티 평균(비율) — 레어 이상 가중치에 곱한다(~~`rareBonusPct` 등급이 같은 채널로 더 밀던 자리~~ 2026-10-24 R350 퇴역 — 등급 차는 희귀도 표의 행이 낸다)
     *   · `weaponGroup` 무기군 고정. 몬스터는 제 무기군(`monster.csv:weapon_group`)을 들고, 안 주면 본편 무기군에서 굴린다
     *   · `itemBase` 무기 외 베이스 고정(`itemBases` 의 id — **소비 0**). 제작이 고른 종류를 넘긴다(2026-09-21) · 후보 밖인지는 부르는 쪽이 본다
     *   · `weaponBase` 무기 세부 베이스 고정(`weaponBases` 의 id — 제작이 고른 줄) — `build` 로 넘긴다. **소비는 그대로**(베이스 굴림 1회를 하고 값만 버린다 · 2026-09-21)
     *   · `rarityWeights` 희귀도 가중치 `{normal, magic, rare, epic?, legendary?}`(없는 칸은 0) — 제작이 넘긴다 · 몬스터는 등급 × 단 한 행(`gear_rarity.csv` — 난이도가 안 연 등급은 0 · R350)
     *     없으면 드롭 가중치 · 굴림 수 불변 (R96 · R342 · ~~`rarityMax`~~ 2026-10-24 R350 퇴역)
     *   · `useDropSinWeights` 참이면 드롭의 메인 죄종 가중치를 쓴다. 생략하면 메인 죄종은 균등이다.
     */
    function rollGear(rng, opts) {
        const { slots } = opts;
        const spread = opts.ilvlSpread ?? 0;
        const magicFind = opts.magicFind ?? 0;
        const out = [];
        for (const slot of slots) {
            // 아이템 레벨 — 반폭을 받으면 **부위마다** 가운데 ± 반폭에서 균등 1회 (2026-10-06 · item_design §1 3단계).
            //   레벨 1 은 아이템 레벨의 바닥이라 그 아래로 굴러가면 1 로 세운다(INTERFACE §5-3) · 반폭이 없으면 굴리지 않는다
            //   위 끝을 넘으면 자른다 — 천장은 만렙 · 몬스터는 그 아래 제 레벨(`ilvlMax`)을 넘는 장비를 못 입는다(2026-10-24 · 굴림 수 불변)
            //   아래 끝(`ilvlMin`)을 받으면 그 뒤에 올린다 — 헬 몬스터는 굴린 값과 무관하게 제 레벨을 입는다(2026-10-28 · R366 · 굴림 수 불변)
            const raw = spread > 0 ? Math.max(1, opts.ilvl - spread + Math.floor(rng() * (2 * spread + 1))) : opts.ilvl;
            const top = Math.min(opts.ilvlMax ?? Infinity, B.hero_level_cap, raw);
            const ilvl = opts.ilvlMin !== undefined ? Math.max(opts.ilvlMin, top) : top;
            // 무기군을 지정받으면 굴리지 않는다 — 그 몬스터가 어느 무기를 드는지는 데이터가 정한다(드롭 편향의 단위)
            // 무기 외는 **그 ilvl 의 티어 행**에서 굴린다(2026-09-18) — 후보만 좁고 소비는 1회 그대로다 · `itemBase` 를 받으면 굴리지 않는다(제작 · 2026-09-21)
            const base = slot === 'weapon'
                ? (opts.weaponGroup ? WG[opts.weaponGroup] : pick(rng, dropGroups))
                : opts.itemBase ? (data.itemBases[slot] ?? []).find(b => b.id === opts.itemBase)
                    : pick(rng, tierBases(slot, ilvl));
            if (!base) throw new Error(`item: rollGear 부위 '${slot}' 의 베이스가 없다`);
            // 반지 · 목걸이는 **일반이 없다** [2026-10-18 · 사용자 확정 · R285 · item_design §1 희귀도] — 일반이 나온 자리는 매직이다(굴림 1회 그대로 · 레어 확률 불변)
            const rolled = rollRarity(rng, magicFind, opts.rarityWeights);
            const rarity = rolled === 'normal' && baseless(slot) ? 'magic' : rolled;
            out.push(build(rng, slot, rarity, ilvl, base, opts));
        }
        return out;
    }

    /**
     * 드롭 1개 — 부위 균등, 희귀도 가중치, ilvl 은 호출자가 준다.
     * `opts.magicFind` = 파티 평균 매직아이템 획득확률(비율) — 레어 가중치에 곱한다(없으면 0 · 굴림 수 불변 · 2026-09-11 R78)
     * 동굴 탐험 보상과 검증에서 쓴다. 처치 드롭은 몬스터가 스폰 때 입은 장비 중 하나를 고른다.
     */
    function rollDrop(rng, ilvl, opts = {}) {
        const slot = pick(rng, data.slots);
        // `opts.rarityWeights` — 희귀도 가중치(`rollGear` 와 같은 모양) · 안 주면 드롭 가중치 · 굴림 수 불변 (탐험 폐허 물건 · 2026-11-26 · R590)
        return rollGear(rng, { slots: [slot], ilvl, magicFind: opts.magicFind ?? 0, useDropSinWeights: true, ...(opts.rarityWeights ? { rarityWeights: opts.rarityWeights } : {}) })[0];
    }

    /** 시작 무기 — **그 직업의 무기군**에서 ilvl 1 **일반** 1개 (무기가 밑수라 빈손이면 세기가 성립하지 않는다).
     *  ~~매직~~ → 일반 [2026-09-14 사용자 확정 · R86 · hero_design §1] — 시작 장비는 일반 무기 + 일반 갑옷이다.
     *  ~~스킬은 직업 기본기 풀에서 굴린다 · `avoidSkill`~~ 은 **2026-09-29 폐지**(R179 — 무기가 스킬을 안 담는다) —
     *  첫 파티의 딜 · 힐 보장은 **고유 스킬**로 옮겨 갔다(`hero.rollStartParty` · hero_design §1).
     *  09-10 장착 개방 뒤에도 시작만은 자기 직업 무기로 준다. 갈아 끼우는 것은 자유다(`canEquip` 은 직업을 안 가린다 — 요구 레벨만 · R215).
     *  베이스 「무기 데미지 +%」는 start_weapon_atk_pct로 고정(2026-10-30 사용자 지시 · +100%). 먼저 기존 굴림을 마쳐 다른 옵션과 다음 장비의 RNG 소비를 유지한다. */
    function startingWeapon(rng, cls) {
        const gs = groupsFor(cls);
        const weapon = build(rng, 'weapon', 'normal', 1, gs.length ? pick(rng, gs) : pick(rng, dropGroups));
        weapon.affixes.find(a => a.src === 'fixed' && a.stat === 'atk_pct').v = B.start_weapon_atk_pct;
        return weapon;
    }

    /** 시작 갑옷 — ilvl 1 **일반** 1개 [신설 2026-09-14 사용자 확정 · R86]. 베이스는 **ilvl 1 의 티어 행**에서 1회 → `build`.
     *  ilvl 1 은 첫 티어 아래라 후보가 **클로스 아머 하나**다 [2026-09-18 · 티어 게이트] — 소비는 1회 그대로다.
     *  ⚠ 직업 맞춤이 없다 — 갑옷군(중갑 · 경갑 · 로브)과 직업을 잇는 데이터가 아직 없다(GAME_DESIGN §10 갑옷군) */
    function startingArmor(rng) {
        const base = pick(rng, tierBases('armor', 1));
        if (!base) throw new Error('item: startingArmor — 갑옷 베이스가 없다');
        return build(rng, 'armor', 'normal', 1, base);
    }

    /** 무기군 정의 — 무기가 아니거나 모르는 군이면 null */
    const groupOf = item => (item && item.slot === 'weapon' ? WG[item.group] : null) ?? null;

    /** 그 직업에 **어울리는** 장비인가 [2026-10-22 · R307 · item_design §6-3] — 자동 장착(`game.autoEquip`)이 거르는 데만 쓴다. 착용은 막지 않는다(`canEquip`).
     *  무기 = 무기군의 `classes` · 방어구 = 갈래의 `classes`(비었으면 누구나) · 갈래가 없으면(시작 칸 · 반지 · 목걸이) 누구나 */
    function fitsClass(item, cls) {
        const cs = (item?.slot === 'weapon' ? groupOf(item) : groupDef(item?.slot, item?.group))?.classes ?? [];
        return !cs.length || cs.includes(cls);
    }

    /** 착용 요구 레벨 = 아이템 레벨 · **만렙에서 멈춘다** [2026-10-06 사용자 확정 · R215 · item_design §2] —
     *  아이템 레벨은 등급 가산(`spawn_grade.csv:gear_ilvl_add`)만큼 만렙 위로 올라가므로, 상한이 없으면 그 드롭은 영원히 못 낀다 */
    const reqLevel = item => Math.min(item.ilvl, B.hero_level_cap);

    /** 착용 가능 판정 — **거절 사유는 요구 레벨 하나** [2026-10-06 · R215] — 영웅 레벨이 `reqLevel` 미만이면 `level`.
     *  ~~무기는 직업 전속 무기군뿐~~ 폐기(2026-09-10): 어느 직업이든 어느 무기든 낀다 — `class` 는 그때 사라졌다.
     *  **착용할 때만 본다** — 이미 낀 장비는 레벨이 모자라도 벗기지 않는다(옛 세이브 · 방치형 계약) · 몬스터 장비는 여기를 안 지난다 */
    function canEquip(hero, item) {
        return hero.level < reqLevel(item) ? 'level' : null;
    }

    // 일반의 반환량은 **기획 보류**(2026-09-14 사용자) — 키를 발행하지 않아 매직 값을 따른다(가루는 제작 재료 — item_design §7-1 · 반환량은 §5-3 미정)
    //   에픽 · 레전더리는 레어 값 ⚠임시(2026-10-24 · R342 — item_design 「남은 것」 「희귀도 개정의 남은 칸」 ③) ·
    //   **유니크도 레어 이상 묶음**(2026-11-24 사용자 「레어이상묶음에 합류시켜」 · R575 D15 — 굴림 밖 등급이라 `RARE_PLUS` 에 없다)
    const SALVAGE_HIGH = new Set([...RARE_PLUS, 'unique']);
    /** 분해량의 레벨 배수 — **아이템 레벨 구간마다 한 배** × (1 + floor((ilvl − 1) ÷ `equip_upgrade_mat_ilvl_band`)) · 강화 재료 구간과 같다 · 레벨이 없으면 1 구간
     *  (2026-11-24 사용자 「아이템레벨도 봐야되는데」 · R575 D14 · INTERFACE §2-5) */
    const salvageBands = item => 1 + Math.floor((Math.max(1, Number.isFinite(item?.ilvl) ? item.ilvl : 1) - 1) / B.equip_upgrade_mat_ilvl_band);
    const salvageDust = item => (SALVAGE_HIGH.has(item.rarity) ? B.salvage_dust_rare : B.salvage_dust_magic) * salvageBands(item);
    /** 분해가 내는 부위 재료의 개수 — 가루와 같은 희귀도 문턱 · 레벨 구간 [2026-10-29 · R373 · item_design §5-3 · R575] · 어느 재료인지는 부위가 정한다(state — `make_recipe.csv:salvage_mat`) ·
     *  연구소 「분해」 지점 몫은 `state` 가 곱한다(세이브를 모른다) */
    const salvageMatUnits = item => (SALVAGE_HIGH.has(item.rarity) ? B.salvage_mat_rare : B.salvage_mat_magic) * salvageBands(item);

    /* ── 강화 (item_design §7-2 개정 2026-09-15 · R95) ── */

    /**
     * 무기 피해 범위 `{min, max}` — **파생**이다 [신설 2026-09-14 · R90 · battle_design §9-1]. 무기가 아니면 null.
     * 강화 배율까지 든 값이다 — 식은 `formula.weaponDamage` 하나다(전투는 hero.computeCombat 이 같은 함수를 부른다).
     * 무기군을 모르면 전역 폭(`dmg_variance_pct`)으로 낸다 — 전투 쪽과 같은 규칙
     */
    //   계보 배율(그 무기의 베이스 행 — `formula.weaponLine` · 2026-11-11 · R445)을 전투(`hero.computeCombat`)와 같은 함수로 먹인다
    const weaponDamage = item => (item?.slot === 'weapon' ? F.weaponDamage(item.ilvl, F.weaponLine(WG[item.group] ?? null, WB_BY_ID[item.baseId] ?? null), F.upgradeSteps(item)) : null);

    /**
     * 무기 피해 범위에 **베이스 옵션 「무기 데미지 +%」**(`src: 'fixed'` 의 `atk_pct` — 화면 이름 2026-10-15)를 먹인 값 [2026-09-23 사용자 지시] — 아이템 툴팁 메인 옵션이 부른다.
     * 양끝마다 곱하고 한 번 반올림한다 — `hero.computeCombat` 의 괄호 곱과 같은 규칙. 다른 % (죄종 칸 · 랜덤 · 마스터리 · 도감)는 안 든다 —
     * 그 합은 영웅이 정하는 괄호라 캐릭터 시트가 든다. 베이스 줄이 없는 옛 무기는 `weaponDamage` 그대로.
     * **최소 · 최대 데미지**(`dmg_min_flat` · `dmg_max_flat` · 고정 수치)는 무기 범위 양끝에 **먼저** 더하고 그 합에 무기 % 를 같이 곱한다
     *   [2026-11-19 · R556 — 〔옛: 무기 % 를 곱한 양끝 뒤에 더한다(10-05 R206)〕] · 최소가 최대를 넘으면 최대 = 최소 + 1 이다 [2026-10-05 · R206 · item_design §1 — D2 방식].
     *   레벨당 최소 · 최대 데미지는 영웅 레벨이 정해 여기 안 든다(시트가 든다) — `hero.computeCombat` 과 같은 순서
     */
    function weaponDamageFixed(item) {
        const d = weaponDamage(item);
        if (!d) return null;
        let pct = 0, lo = 0, hi = 0;
        for (const a of item.affixes ?? []) {
            if (a.src === 'fixed' && a.stat === 'atk_pct') pct += a.v;
            else if (a.stat === 'dmg_min_flat') lo += a.v;
            else if (a.stat === 'dmg_max_flat') hi += a.v;
        }
        if (!pct && !lo && !hi) return d;
        const min = Math.round((d.min + lo) * (1 + pct));
        const max = Math.round((d.max + hi) * (1 + pct));
        return { min, max: min > max ? min + 1 : max };
    }

    /**
     * 세부 베이스 하나가 **처음 나오는 레벨**의 미리보기 [신설 2026-11-12 · R456 · SCREEN_DESIGN §9-1 도감 무기 툴팁 · ADR-1056 · INTERFACE §2-5] —
     * `ilvl` = 그 행의 해금 레벨(`minIlvl`) · `damage` = 그 레벨 · 강화 0 의 무기 피해 범위(`weaponDamage` 와 같은 식 — 계보 배율까지 · 베이스 옵션은 안 먹인다) ·
     * `period` = 무기군 주기 × 계보 배율(`formula.weaponLine` — 전투가 쓰는 주기) · `base` = 베이스 옵션 「무기 데미지 +%」의 굴림 양끝(`optionRange` 의 베이스 줄과 같다).
     * 그 무기군에 그 베이스가 없으면 null · 순수 · rng 0
     */
    function weaponBasePreview(groupId, baseId) {
        const row = (WB[groupId] ?? []).find(r => r.id === baseId);
        const g = WG[groupId];
        if (!row || !g) return null;
        const line = F.weaponLine(g, row);
        return {
            group: groupId, baseId, ilvl: row.minIlvl,
            damage: F.weaponDamage(row.minIlvl, line, 0), period: line.period, damageKind: g.damageKind,
            base: { stat: 'atk_pct', min: F.pctOption(B.weapon_fixed_atk_pct_min), max: F.pctOption(B.weapon_fixed_atk_pct_max) },
        };
    }

    /**
     * 무기 밖 베이스 하나(방어구 넷 · 반지 · 목걸이)가 **처음 나오는 레벨**의 미리보기 [신설 2026-11-14 · R498 · SCREEN_DESIGN §9-1 도감 방어구 툴팁 · ADR-1166 · INTERFACE §2-5] —
     * `ilvl` = 그 행의 해금 레벨(`tierMin`) · `def` = 그 레벨 · 강화 0 의 고유 방어력 `{stat, v}`(`implicitFor` — 드롭이 박는 `implicit` 그대로 · 베이스 옵션은 안 먹인다 · 장신구 null) ·
     * `base` = 베이스 옵션 「방어력 +%」의 굴림 양끝(`optionLine` 의 베이스 줄과 같다 · 장신구 null) ·
     * `trait` = 갈래 특성의 후보 stat 마다 그 레벨의 굴림 양끝(`optionLine` 의 특성 줄과 같은 `valueOf` · `rollOf` — 후보 둘이면 드롭은 하나 · 없으면 []).
     * 반지 · 목걸이 베이스 옵션(태그 · 발동 스킬)은 개체가 굴려 베이스마다 같아 안 든다. 그 부위에 그 베이스가 없거나 무기면 null · 순수 · rng 0
     */
    function armorBasePreview(slot, baseId) {
        if (slot === 'weapon') return null;
        const row = (data.itemBases?.[slot] ?? []).find(b => b.id === baseId);
        if (!row) return null;
        const ilvl = row.tierMin ?? 1, group = row.group ?? null;
        const imp = implicitFor(slot, ilvl, group);
        const tr = groupDef(slot, group)?.trait ?? null;
        return {
            slot, baseId, group, ilvl,
            def: imp,
            base: imp ? { stat: 'armor_def_pct', min: F.pctOption(B.armor_fixed_def_pct_min), max: F.pctOption(B.armor_fixed_def_pct_max) } : null,
            trait: tr ? tr.stats.map(stat => ({ stat, min: valueOf(tr, rollOf(tr, 0, ilvl), ilvl), max: valueOf(tr, rollOf(tr, 1, ilvl), ilvl) })) : [],
        };
    }

    /**
     * 죄종 하나의 옵션 전부와 단어별 값 범위 [신설 2026-11-18 · R547 · SCREEN_DESIGN §9-1 도감 아이템 「옵션」 탭 · ADR-1275 · INTERFACE §2-5] —
     * `words` = 그 죄종의 단어 사다리(단 아래 → 위) · `slots` = 부위(`data.slots` 순서)마다 그 부위 표의 그 죄종 행(옵션 번호 순 · 변형은 표 행 순) ·
     * `ranges[k]` = `words[k]` 단의 메인 줄 범위를 **그 단이 처음 열리는 아이템 레벨**에서 잰 양끝(`optionRange` 의 메인 줄과 같은 `valueOf(bandRoll)`).
     * `appliesTo` = 무기 행만(물리 · 마법 · 직업) · 모르는 죄종이면 null · 순수 · rng 0
     */
    function sinOptionTable(sin) {
        if (!data.sins.includes(sin)) return null;
        const words = N.wordLadder(sin);
        const rowsOf = slot => (slot === 'weapon' ? sinOpts : familyRows(slot)).filter(r => r.sin === sin);
        const slots = (data.slots ?? []).map(slot => ({
            slot,
            rows: rowsOf(slot).map((d, k) => ({ d, k })).sort((a, b) => a.d.option - b.d.option || a.k - b.k).map(({ d }) => ({
                option: d.option, stat: d.stat, appliesTo: slot === 'weapon' ? d.appliesTo : null,
                ...(d.scale === 'level' ? { level: true } : {}),   // 발동 레벨 행 — `ranges` 가 스킬 레벨 (R567)
                ranges: words.map(w => {
                    const band = tierBand(w.tier);
                    return { min: valueOf(d, bandRoll(d, band, 0), w.minIlvl), max: valueOf(d, bandRoll(d, band, 1), w.minIlvl) };
                }),
            })),
        })).filter(s => s.rows.length);
        return { sin, words, slots };
    }

    /**
     * 방어구 고유값에 **베이스 옵션 「방어력 +%」**(`armor_def_pct`)를 먹인 값 `{stat, v}` [2026-09-23 사용자 지시] — 툴팁 메인 옵션 · 대장간이 부른다.
     * 강화 배율까지 든다(`effective`). 곱한 뒤 정수 — `hero.computeCombat` 이 아이템마다 하는 곱과 **같은 판정 · 같은 반올림**이다
     * (그 아이템의 `armor_def_pct` 를 출처와 무관하게 더한다 — 이 stat 은 베이스 줄에만 선다). 고유값이 없으면(무기 · 목걸이 · 반지) null
     */
    function implicitFixed(item) {
        const imp = effective(item)?.implicit;
        if (!imp) return null;
        const pct = (item.affixes ?? []).reduce((s, a) => s + (a.stat === 'armor_def_pct' ? a.v : 0), 0);
        return pct ? { ...imp, v: Math.round(imp.v * (1 + pct)) } : imp;
    }

    /**
     * 옵션 줄의 출처 태그 — `affixes` 와 같은 길이 · 순서로 `'fixed'` · 죄종 id · `'random'` [2026-10-06 사용자 지시 · SCREEN_DESIGN §6 · ADR-0518].
     * **죄종 id 는 메인 죄종 줄만** — `src` 가 `item.sins` 의 죄종이고 그 죄종의 **첫 줄**일 때(메인 줄은 `sins` 순서대로 랜덤 줄보다 앞에 선다 — `familyOptions`).
     * 죄종 계열 굴림의 랜덤 줄도 `src` 에 계열 죄종을 들지만(메인과 같은 계열이어도) 태그는 `'random'` 이다. `src` 가 없는 옛 접사도 `'random'`.
     * 접사는 안 바꾼다 — `src` 와 `sins` 만 읽으므로 옛 세이브에도 맞는다
     */
    function optionSources(item) {
        const main = new Set(item?.sins ?? []);
        return (item?.affixes ?? []).map(a => {
            if (a.ench) return 'enchant';   // 인챈트 줄 — 죄종으로 안 센다 · 다른 판정보다 먼저 (R553 · item_design §8)
            if (a.src === 'fixed') return 'fixed';
            if (main.delete(a.src)) return a.src;
            return 'random';
        });
    }

    /**
     * 옵션 줄 하나가 **굴릴 수 있었던 범위** `{min, max}` [신설 2026-10-14 · SCREEN_DESIGN §6 「비교 툴팁 규격」 Shift 범위 · ADR-0617 · INTERFACE §2-5].
     * 그 줄의 표 행을 **굴림이 고른 것과 같은 표**에서 찾는다 — `stat` · `src`(죄종 id · `fixed` · `random`) · 부위 · 무기군(`appliesTo`) · 방어구 갈래.
     * 양끝은 굴림과 **같은 규칙**(`valueOf` — 그 아이템 레벨 · 베이스 옵션은 `pctOption` · `rollOf` 의 `u` = 0 · 1 — 분포 `bell` 은 양끝을 안 바꾼다 · R551)이라 표기 = 굴릴 수 있었던 값이다. 순수 · rng 0.
     * 행을 못 찾으면(표에서 빠진 옛 옵션 · `src` 가 없는 줄 · 옛 무기의 `random` 줄) `null`. 목걸이 `proc` 은 `affixes` 밖이라 안 든다.
     * **죄종 줄 · 랜덤 줄은 단어 범위다** [2026-11-11 · R436 · ADR-1041] — 줄 종류는 `optionSources` 가 가른다: 메인 줄 = 그 죄종 칸 단어(`words[k]` · 없으면 번호 0)의 범위 ·
     *   랜덤 줄 = 그 아이템 레벨의 랜덤 줄 범위(`bandRoll` 의 `u` = 0 · 1). 이 규칙 전에 굴린 옛 장비는 값이 범위 밖일 수 있다(`optionTableRange`)
     */
    function optionRange(item, i) {
        const line = optionLine(item, i);
        if (!line) return null;
        if (line.range) return line.range;
        const { d, band } = line;
        const r = { min: valueOf(d, bandRoll(d, band, 0), item.ilvl), max: valueOf(d, bandRoll(d, band, 1), item.ilvl) };
        return line.level ? { ...r, level: true } : r;   // 발동 레벨 줄 — 양끝이 스킬 레벨 · 비교할 값은 `skillLv` (R567)
    }

    /**
     * 옵션 표 양끝 그대로의 범위 — **단어 범위 이전(R436 전) 굴림** [신설 2026-11-11 · R436 · INTERFACE §2-5].
     * 행을 찾는 규칙은 `optionRange` 와 같고 죄종 줄 · 랜덤 줄만 표의 `min` · `max` 를 `valueOf` 로 낸다(베이스 · 특성 줄은 `optionRange` 와 같다).
     * 옛 세이브의 장비는 이 범위에서 굴렸다 — 결투장 검사가 옛 장비를 거절하지 않으려고 부른다(`arena.validateTeam`). 순수 · rng 0
     */
    function optionTableRange(item, i) {
        const line = optionLine(item, i);
        if (!line) return null;
        if (line.range) return line.range;
        const r = { min: valueOf(line.d, line.d.min, item.ilvl), max: valueOf(line.d, line.d.max, item.ilvl) };
        return line.level ? { ...r, level: true } : r;
    }

    /**
     * **범위 밖 줄을 끝값으로** [신설 2026-12-01 · 사용자 질문 창 「불러올 때 범위 끝으로 자르기」 · R624 · INTERFACE §2-5 · §4] — 값을 줄인 줄의 옛 굴림이
     *   지금 범위(`optionRange`)와 옛 표 범위(`optionTableRange`) 둘 다의 밖이면 네 끝값 중 가장 가까운 값으로 옮긴다 — 결투장 검사(`arena.validateTeam`)와 같은 기준.
     *   범위를 못 찾는 줄 · 발동 레벨 줄 · 값이 수가 아닌 줄은 그대로 · **아이템을 고친다**(제자리) · 자른 줄 수를 돌려준다 · 멱등 · rng 0
     */
    function clampOutOfRange(item) {
        if (!item || !Array.isArray(item.affixes)) return 0;
        let n = 0;
        item.affixes.forEach((a, i) => {
            if (typeof a?.v !== 'number') return;
            const r = optionRange(item, i);
            if (!r || r.level) return;
            const t = optionTableRange(item, i);
            const inside = x => !!x && a.v >= Math.min(x.min, x.max) && a.v <= Math.max(x.min, x.max);
            if (inside(r) || inside(t)) return;
            const ends = [r, t].filter(Boolean).flatMap(x => [x.min, x.max]);
            a.v = ends.reduce((best, e) => (Math.abs(e - a.v) < Math.abs(best - a.v) ? e : best));
            n++;
        });
        return n;
    }

    /**
     * 옵션 줄 하나의 표 행과 범위 비율 — `{range}`(베이스 · 특성 줄 — 범위가 이미 정해진 줄) 또는 `{d, band}`(죄종 줄 · 랜덤 줄) 또는 null.
     * 그 줄의 표 행을 **굴림이 고른 것과 같은 표**에서 찾는다 — `stat` · `src`(죄종 id · `fixed` · `random`) · 부위 · 무기군(`appliesTo`) · 방어구 갈래
     */
    function optionLine(item, i) {
        const a = item?.affixes?.[i];
        if (!a) return null;
        if (a.src === 'fixed') {
            if (a.stat === SKILL_PLUS && item.slot === 'amulet') return { range: { min: B.amulet_skill_plus_min, max: B.amulet_skill_plus_max } };
            if (a.stat === 'skill_tag' && item.slot === 'ring') {
                const row = ringBaseOpts.find(r => r.tag === a.tag && r.effect === a.effect);
                return row ? { range: { min: F.pctOption(row.min), max: F.pctOption(row.max) } } : null;
            }
            const lohi = a.stat === 'atk_pct' ? [B.weapon_fixed_atk_pct_min, B.weapon_fixed_atk_pct_max]
                : a.stat === 'armor_def_pct' ? [B.armor_fixed_def_pct_min, B.armor_fixed_def_pct_max] : null;
            if (lohi) return { range: { min: F.pctOption(lohi[0]), max: F.pctOption(lohi[1]) } };
            // 갈래 특성 줄(R303) — 그 아이템 갈래의 특성 범위 · 굴림과 같은 `valueOf`
            const tr = groupDef(item.slot, item.group)?.trait;
            return tr?.stats.includes(a.stat) ? { range: { min: valueOf(tr, rollOf(tr, 0, item.ilvl), item.ilvl), max: valueOf(tr, rollOf(tr, 1, item.ilvl), item.ilvl) } } : null;
        }
        const slot = item.slot, src = a.src;
        const g = slot === 'weapon' ? WG[item.group] ?? null : null;
        // 굴림이 읽은 표 — 무기 · 방어구 넷 · 반지는 죄종 계열표(`familyOptions` · 투구 R299 · 장갑 · 신발 R303 · 반지 R382) / 목걸이는 죄종 칸 / 공통 한 풀
        //   (그 전에 굴린 방어구 · 반지 · 목걸이의 옛 줄 — `random` 공통옵션 · 지금 표에 없는 stat — 은 null · 범위 꼬리가 안 붙는다 · 공통옵션 표는 2026-11-12 삭제)
        const rows = slot === 'weapon' ? (g ? sinOpts.filter(r => r.sin === src && appliesTo(r, g)) : [])
                : FAMILY_SLOTS.has(slot) ? familyRows(slot).filter(r => r.sin === src)
                    : baseless(slot) ? accSinRows(slot, src) : [];
        const d = rows.find(r => r.stat === a.stat);
        if (!d) return null;
        // 발동 레벨 줄(R567) — 확률이 고정값과 다르면 이 개정 전에 굴린 옛 줄이다(확률 굴림 · Lv1) — 표 행을 못 찾은 줄과 같다(전투는 그대로 읽는다)
        const level = d.scale === 'level';
        if (level && a.v !== levelChance(d.stat)) return null;
        // 줄 종류 — 메인 죄종 줄이면 그 칸 단어의 범위 · 아니면(계열 굴림의 랜덤 줄 · 공통 줄) 랜덤 줄 범위 (R436) · `main` = 메인 줄인가(`optionScore` · R514)
        const tag = optionSources(item)[i];
        const k = (item.sins ?? []).indexOf(tag);
        return { d, band: k >= 0 ? wordBand(tag, item.words?.[k]) : randomBand(item.ilvl), main: k >= 0, level };
    }

    /**
     * 옵션 줄의 스킬이 그 줄을 굴린 풀에 있나 [신설 2026-12-02 · R631 · INTERFACE §2-5] — 발동 줄(`proc_*`) = 그 부위 · 무기군의 발동 풀(`procPool` — 무기 = 무기군 직업 · 나머지 = 직업 없음 · 굴림과 같다) ·
     * 목걸이 베이스 특정 스킬 +n = 목걸이 스킬 표(`amuletSkills`). 스킬이 없는 발동 줄(풀이 비어 못 고른 줄) · 다른 줄은 true · 순수 · rng 0.
     * 결투장이 받은 팀에서 이 검사를 못 지난 줄을 뺀다(`arena.validateTeam` · `importTeam`) — 범위 검사(`optionRange`)는 스킬을 안 보기 때문이다
     */
    function lineSkillOk(item, i) {
        const a = item?.affixes?.[i];
        if (!a) return false;
        if (isProc(a.stat)) return a.skill == null || procPool(a.stat, item.slot === 'weapon' ? (groupOf(item)?.classes ?? []) : []).includes(a.skill);
        if (a.stat === SKILL_PLUS && a.src === 'fixed' && item.slot === 'amulet') return amuletSkills.includes(a.skill);
        return true;
    }

    /** 메인 줄이 그 아이템 레벨에서 나올 수 있던 범위 비율 — 메인 후보 단(`mainTiers`) 맨 아래 단의 아래끝 ~ 맨 위 단의 위끝 (R514 · 단어를 묶어 잰다) */
    const mainBand = ilvl => ({ lo: tierBand(mainTiers(ilvl)[0]).lo, hi: tierBand(mainTiers(ilvl).at(-1)).hi });

    /**
     * 옵션 점수 — 줄마다 「그 아이템 레벨에서 그 줄이 나올 수 있던 범위」 안의 자리(아래끝 0 · 위끝 1)의 평균 · 0 ~ 1 또는 null
     * [신설 2026-11-16 · R514 · base_expedition_design §2-6 · INTERFACE §2-5].
     * 범위는 `optionRange` 와 같되 **메인 줄만 단어를 묶어** 그 레벨의 메인 후보 단 전체(`mainBand`)로 잰다 — 같은 레벨이면 위 단어가 붙은 줄이 높다.
     * 범위가 없거나 폭이 0 인 줄 · 값이 수가 아닌 줄은 뺀다 · 범위 밖 값(옛 굴림)은 양끝으로 자른다 · 잴 줄이 없으면 null · 옵션은 클수록 좋다는 전제 · 순수 · rng 0.
     * 상단 구매가(`state.shopState`)가 부른다
     */
    function optionScore(item) {
        const qs = lineScores(item);
        return qs.length ? qs.reduce((s, x) => s + x.q, 0) / qs.length : null;
    }

    /** 잴 수 있는 옵션 줄마다 `{a, q}`(q = 범위 안의 자리 · 줄 순서) — `optionScore`(평균) · `autoEquipScore`(합)가 같은 범위 · 같은 규칙을 쓴다.
     *  `level` = 범위를 잴 레벨(기본 그 아이템 레벨 — 자동 장착은 영웅 레벨 · R542) · `capTop` = 위끝에서 자르나(기본 자른다 — 0 ~ 1 · 자동 장착은 안 자른다) · 아래끝 밑은 언제나 0 */
    function lineScores(item, level = item?.ilvl, capTop = true) {
        const out = [];
        const at = level === item?.ilvl ? item : { ...item, ilvl: level };
        (item?.affixes ?? []).forEach((a, i) => {
            const line = optionLine(at, i);
            if (!line || !Number.isFinite(a.v)) return;
            const band = line.main ? mainBand(level) : line.band;
            const r = line.range ?? { min: valueOf(line.d, bandRoll(line.d, band, 0), level), max: valueOf(line.d, bandRoll(line.d, band, 1), level) };
            if (!(r.max > r.min)) return;
            const x = line.level ? procSkillLevel(a.skillLv) : a.v;   // 발동 레벨 줄은 스킬 레벨로 잰다 (R567)
            const q = Math.max(0, (x - r.min) / (r.max - r.min));
            out.push({ a, q: capTop ? Math.min(1, q) : q });
        });
        return out;
    }

    /* ── 자동 장착 점수 [신설 2026-11-18 · R536 · 개정 R542 — 아이템 레벨 항 삭제 · 영웅 레벨로 잰다 · item_design §6-3 · INTERFACE §2-5 · 측정 output/2026-11-17_auto_equip_score] ── */

    // 베이스 몫의 기준값 — 그 부위 · 그 레벨에서 나올 수 있는 강화 0 의 최대 × (1 + 베이스 옵션 위끝). 데이터만 읽어 레벨마다 한 번 잰다
    //   무기 = 드롭 무기군마다 그 레벨의 단 행(`weaponTier`)의 초당 무기 데미지 × (1 + 「무기 데미지 +%」 위끝)
    //   방어구 = 그 레벨의 단 행(`tierBases`)의 고유 방어력(`implicitFor`) × (1 + 「방어력 +%」 위끝) — 1 = 그 레벨에서 강화 0 으로 나올 수 있는 최고 (R542)
    //     `cls` 를 주면 **그 직업이 입는 갈래**만(직업 칸이 빈 갈래 · 시작 베이스 포함 · 맞는 갈래가 없으면 전부) — 로브 · 티아라 · 가죽도 1 까지 받는다 (R542)
    const baseRefMemo = new Map();
    const weaponPerSec = (d, line) => (d.min + d.max) / 2 / line.period;
    function baseRef(slot, ilvl, cls = null) {
        const key = `${slot}@${ilvl}@${cls ?? ''}`;
        if (baseRefMemo.has(key)) return baseRefMemo.get(key);
        let ref = 0;
        if (slot === 'weapon') {
            for (const g of dropGroups) for (const row of weaponTier(g.id, ilvl)) {
                const line = F.weaponLine(g, row);
                ref = Math.max(ref, weaponPerSec(F.weaponDamage(ilvl, line, 0), line));
            }
            ref *= 1 + F.pctOption(B.weapon_fixed_atk_pct_max);
        } else if (isArmor(slot)) {
            const all = tierBases(slot, ilvl);
            const worn = cls ? all.filter(b => { const cs = groupDef(slot, b.group ?? null)?.classes ?? []; return !cs.length || cs.includes(cls); }) : all;
            for (const b of worn.length ? worn : all) ref = Math.max(ref, implicitFor(slot, ilvl, b.group ?? null)?.v ?? 0);
            ref *= 1 + F.pctOption(B.armor_fixed_def_pct_max);
        }
        baseRefMemo.set(key, ref);
        return ref;
    }

    // 그 영웅에게 안 먹는 줄 [2026-11-18 · 사용자 「마법사는 캐스팅점수가 점수로 들어가야지」 · 「맞는옵션만 점수에 +로 넣고」] — 전투가 그 줄을 읽는 문과 같은 어휘.
    //   무기 종류만 여는 줄 — 물리 무기 · 맨손: 공격 속도 계열(hero.computeCombat R203) · 명중(마법 무기는 항상 맞는다 — formula.strike) · 강타(마법 무기면 0 — battle)
    //                         마법 무기: 캐스팅 속도 계열(R203) · 시전 누적 · 시전 환급(쌓인 칸 — battle.chargeTick)
    const WEAPON_ONLY = {
        physical: new Set(['aspd_pct', 'aspd_per_level_pct', 'period_minus_sec', 'hit_bonus', 'crushing_blow_pct']),
        magic: new Set(['cast_speed_pct', 'cast_speed_per_level_pct', 'cast_stack_pct', 'cast_refund_chance']),
    };
    //   타격이 여는 줄 — 방어 무시 = 물리 타격(formula) · 원소 저항 감소 · 원소 % = 그 원소 타격 · 저항 감소 = 원소 타격 · 흡혈 = 물리 · 원소 타격(고정 피해는 안 빤다 — battle)
    //   스킬이 여는 줄 — 반지 태그 = 그 태그 액티브 · 특정 스킬 +n = 그 액티브. `fit` 은 `skill.equipFit` · 없으면 안 가린다
    function lineLive(a, fit) {
        if (!fit) return true;
        const st = a.stat;
        for (const [kind, set] of Object.entries(WEAPON_ONLY)) if (set.has(st)) return fit.weapon === kind;
        const hits = fit.hits ?? [], anyEl = hits.some(h => ELEMENT_IDS.includes(h));
        if (st === 'def_ignore') return hits.includes('physical');
        if (st === 'res_reduction') return anyEl;
        if (st === 'life_steal') return anyEl || hits.includes('physical');
        const el = elementOf(st);
        if (el && (st === `${el}_dmg_pct` || st === `res_reduction_${el}`)) return hits.includes(el);
        if (st === 'skill_tag') return (fit.tags ?? []).includes(a.tag);
        if (st === SKILL_PLUS) return (fit.skills ?? []).includes(a.skill);
        return true;
    }

    /**
     * 자동 장착 점수 = `auto_equip_base_weight` × 베이스 몫 + `auto_equip_option_weight` × 옵션 점수 합 — `state.autoEquip` 이 일곱 칸을 이 순으로 고른다.
     * **아이템 레벨 항은 없다** [R542 — 사용자 11-18 「아이템 레벨 개념을 없애고」] — 레벨은 베이스 몫(높은 레벨 = 높은 방어력 · 무기 데미지)으로 들어간다.
     * `level` = 그 영웅 레벨(안 주면 그 아이템 레벨) — 베이스 몫 · 옵션 자리를 둘 다 이 레벨에서 나올 수 있는 값으로 잰다(같은 선 · 낮은 레벨 장비의 줄이 부풀지 않는다).
     * `cls` = 그 영웅 직업(안 주면 모든 갈래) — 방어구 기준값을 그 직업이 입는 갈래에서만 잰다(캐스터 방어구도 1 까지 · R542).
     * 베이스 몫 — 무기 = 초당 무기 데미지(`weaponDamageFixed` — 베이스 옵션 · 강화 · 색욕 최소 · 최대 포함 ÷ 계보 주기) · 방어구 넷 = 방어력(`implicitFixed`)을 `baseRef(slot, level, cls)` 로 나눈 것 · 장신구 0.
     * 옵션 점수 합 — `lineScores(item, level, false)` 의 자리를 **더한다**(평균이 아니다 — 줄 수 = 등급이 들어간다 · 위끝을 안 자른다) · 베이스 줄 둘(무기 데미지 % · 방어력 %)은 베이스 몫에 있어 뺀다.
     * `fit`(`skill.equipFit(hero, kind)`)을 받으면 **그 영웅에게 안 먹는 줄은 0**(`lineLive`) — 안 받으면 안 가린다 · 순수 · rng 0
     * `wBase` = 베이스 몫의 무게를 덮는다 [2026-11-23 · R559] — 안 주면 `auto_equip_base_weight` · 자동 장착은 무기 칸 0(최종 데미지 몫이 따로 선다) · 갑옷 칸 `auto_equip_primary_weight`
     */
    function autoEquipScore(item, fit = null, level = item?.ilvl ?? 0, cls = null, wBase = B.auto_equip_base_weight) {
        let base = 0;
        if (wBase && item?.slot === 'weapon') {   // 무게 0 이면 베이스 몫을 안 잰다 — 옵션 점수 합만(자동 장착 무기 칸 · R559)
            const d = weaponDamageFixed(item), line = F.weaponLine(WG[item.group] ?? null, WB_BY_ID[item.baseId] ?? null), ref = baseRef('weapon', level);
            if (d && line?.period > 0 && ref > 0) base = weaponPerSec(d, line) / ref;     // 모르는 무기군(주기 없음)은 베이스 몫 0
        } else if (wBase && isArmor(item?.slot)) {
            const f = implicitFixed(item), ref = baseRef(item.slot, level, cls);
            if (f && ref > 0) base = f.v / ref;
        }
        const opt = lineScores(item, level, false).reduce((s, { a, q }) => s + ((a.src === 'fixed' && (a.stat === 'atk_pct' || a.stat === 'armor_def_pct')) || !lineLive(a, fit) ? 0 : q), 0);
        return wBase * base + B.auto_equip_option_weight * opt;
    }

    /**
     * 특정 스킬 +n 합 `{skillId: n}` [2026-10-08 · R225 · INTERFACE §2-5] — 낀 장비의 `skill_plus` 줄을 스킬별로 **더한다**(⚠ 여러 부위 더하기 — 제안).
     * `skill` 이 없는 줄은 건너뛴다 · 순수 · rng 0. 받는 쪽은 `skill.activesFor(hero, {skillPlus})`
     */
    function skillPlusOf(items) {
        const out = {};
        for (const it of items ?? []) for (const a of it?.affixes ?? [])
            if (a.stat === SKILL_PLUS && a.skill) out[a.skill] = (out[a.skill] ?? 0) + a.v;
        return out;
    }

    const upgradeMax = () => B.equip_upgrade_max;

    /** 베이스 능력치가 있는 부위인가 — 목걸이 · 반지는 강화하지 않는다 (item_design §7-2 · R95). 부위만 본다 */
    const upgradeable = item => !baseless(item?.slot);

    /** 베이스 옵션을 굴리는 부위인가 — 무기 · 방어구 넷 [2026-10-22 · R316 · INTERFACE §2-5] · 반지 · 목걸이는 베이스 옵션이 서면 바뀐다 */
    const hasBase = part => !!part && !baseless(part);
    /** 일반이 떨어지는 부위인가 — 반지 · 목걸이는 매직부터다(`rollGear` 가 일반을 매직으로 올린다 · R285) */
    const hasNormal = part => !!part && !baseless(part);
    /** 베이스 옵션의 굴린 값(비율) — 무기 「무기 데미지 +%」 · 방어구 「방어력 +%」(`src: 'fixed'`) · 줄이 없으면 null · 강화 무관 (R316 — 자동 분해 [베이스] 칸) */
    const baseRoll = item => (item?.affixes ?? []).find(a => a.src === 'fixed' && (a.stat === 'atk_pct' || a.stat === 'armor_def_pct'))?.v ?? null;
    /** 그 부위 베이스 옵션의 위끝(비율) — 자동 분해 문턱의 상한 · 베이스가 없는 부위면 null (R316) */
    const baseMax = part => (!hasBase(part) ? null : part === 'weapon' ? B.weapon_fixed_atk_pct_max : B.armor_fixed_def_pct_max);
    /**
     * 메인 줄 단어의 자리 — **위부터 센 번호**(1 = 위 · 2 = 가운데 · 3 = 아래) [2026-11-16 · R509 · item_design §6-5 「단어」 · INTERFACE §2-5].
     * 후보 = 그 아이템 레벨에서 드롭이 메인 줄 단어를 고르는 단(`mainTiers` — `pickSin` 과 같은 함수) · 번호 = 1 + 후보 중 그 단보다 높은 단의 수
     * (후보 위의 단 = 1 · 후보 아래 = 후보 수 + 1). 단어 번호가 없거나 사다리 밖이면 번호 0(원래 죄종 이름 = 맨 위 · `wordBand` 와 같은 규칙) ·
     * 죄종이 없으면(일반 · 유니크) 빈 배열 · `item.sins` 와 같은 길이 · rng 0
     */
    const wordRanks = item => {
        const tiers = mainTiers(item?.ilvl ?? 1);
        return (item?.sins ?? []).map((sin, k) => {
            const l = N.wordLadder(sin);
            const t = (l.find(w => w.i === item.words?.[k]) ?? l.find(w => w.i === 0) ?? l[0]).tier;
            return 1 + tiers.filter(x => x > t).length;
        });
    };

    /** 다음 한 단계의 골드. 상한이거나 강화 대상이 아니면 null — 비용은 단계마다 · 아이템 레벨마다 기하로 붙는다 [2026-11-02 · R419].
     *  `max` = 그 세이브의 강화 상한 — 게임은 `state.limitsOf(state).upgrade` 를 넘긴다 · 안 주면 CSV 기본값 [balance.csv:equip_upgrade_max] (2026-09-22) */
    function upgradeCost(item, max = B.equip_upgrade_max) {
        const up = item.up ?? 0;
        if (!upgradeable(item) || up >= max) return null;
        return Math.round(B.equip_upgrade_gold_base * Math.pow(B.equip_upgrade_gold_growth, up) * Math.pow(B.equip_upgrade_gold_ilvl_growth, item.ilvl - 1));
    }

    /** 강화 단계마다 성공 · 강등 · 파괴 확률 `{chance, down, destroy}` — 인덱스 = 단계 − 1 (R253 · 강등 · 파괴 R530). 단계는 1 부터 이어지고 성공은 0 초과 1 이하 ·
     *  강등 · 파괴는 0 이상(칸이 비면 0) · 셋의 합 ≤ 1 · **한 줄에 강등과 파괴가 함께 서지 않는다**(파괴 구간에는 강등이 없다 — item_design §7-2) — 어기면 생성 때 던진다 */
    const UP_CHANCE = (data.upgradeChances ?? []).map((r, i) => {
        if (r.step !== i + 1) throw new Error(`upgrade_chance: ${i + 1}번째 줄의 step 이 ${r.step} — 단계는 1 부터 이어져야 한다`);
        if (!(r.chance > 0 && r.chance <= 1)) throw new Error(`upgrade_chance: 단계 ${r.step} 의 chance ${r.chance} — 0 초과 1 이하여야 한다`);
        const down = r.down ?? 0, destroy = r.destroy ?? 0;
        for (const [k, v] of [['down', down], ['destroy', destroy]])
            if (!(Number.isFinite(v) && v >= 0)) throw new Error(`upgrade_chance: 단계 ${r.step} 의 ${k} ${v} — 0 이상이어야 한다`);
        if (down > 0 && destroy > 0) throw new Error(`upgrade_chance: 단계 ${r.step} 에 강등(${down})과 파괴(${destroy})가 함께 섰다 — 파괴 구간에는 강등이 없다`);
        if (down + destroy > 1 - r.chance) throw new Error(`upgrade_chance: 단계 ${r.step} 의 성공 ${r.chance} + 위험 ${down + destroy} — 1 이하여야 한다`);
        return { chance: r.chance, down, destroy };
    });

    /** 다음 한 단계의 성공 확률(비율) [2026-10-14 · R253]. `upgradeCost` 가 null 이면(상한 · 강화 대상 아님) null · `max` 도 같다.
     *  표에 그 단계가 없으면 **던진다** — 조용히 막으면 강화가 이유 없이 잠긴다(표가 상한을 덮는지는 단정이 본다) */
    function upgradeChance(item, max = B.equip_upgrade_max) {
        if (upgradeCost(item, max) == null) return null;
        const step = (item.up ?? 0) + 1;
        if (UP_CHANCE[step - 1] == null) throw new Error(`upgrade_chance: 단계 ${step} 줄이 없다`);
        // 등급 배수 — 좋은 장비일수록 낮다 `[balance.csv:equip_upgrade_chance_mult_<rarity>]` · 키가 없는 등급은 1 · 끝 1 [2026-11-15 · R505 · 2026-11-17 등급마다 · R530 · item_design §7-2]
        //   깎인 몫은 실패로 간다 — 강등은 `upgradeRisk` 가 표 그대로 · 파괴는 같은 배수로 나눠 키운다(R548)
        return Math.min(1, UP_CHANCE[step - 1].chance * rarityUpMult(item));
    }
    /** 강화 등급 배수 `[balance.csv:equip_upgrade_chance_mult_<rarity>]` — 키가 없거나 0 이하면 1 · 성공은 곱하고(`upgradeChance`) 파괴는 나눈다(`upgradeRisk` · R548) */
    function rarityUpMult(item) {
        const m = B[`equip_upgrade_chance_mult_${item.rarity}`];
        return Number.isFinite(m) && m > 0 ? m : 1;
    }

    /** 다음 한 단계 도전의 강등 · 파괴 확률 `{down, destroy}`(비율) [2026-11-17 · R530 · **2026-11-18 파괴 = 등급 · 아이템 레벨 · R548** · item_design §7-2] —
     *  **강등 = 표 그대로** · **파괴 = 표 ÷ 등급 배수 × 레벨 몫**(1 + `[balance.csv:equip_upgrade_destroy_ilvl_step]` × 레벨 구간 — 구간은 강화 재료 개수와 같은
     *  `[balance.csv:equip_upgrade_mat_ilvl_band]` · 끝 1) — 좋은 등급 · 높은 레벨일수록 잘 깨진다 · 둘 중 하나는 0 ·
     *  `upgradeCost` 가 null 이면 null · 표에 그 단계가 없으면 던진다(`upgradeChance` 와 같다). 성공 뒤로 자르기 · 막기는 `state.upgradeState` 가 한다 · rng 0 */
    function upgradeRisk(item, max = B.equip_upgrade_max) {
        if (upgradeCost(item, max) == null) return null;
        const row = UP_CHANCE[item.up ?? 0];
        if (row == null) throw new Error(`upgrade_chance: 단계 ${(item.up ?? 0) + 1} 줄이 없다`);
        if (!(row.destroy > 0)) return { down: row.down, destroy: row.destroy };
        const band = Math.floor((item.ilvl - 1) / B.equip_upgrade_mat_ilvl_band);
        return { down: row.down, destroy: Math.min(1, row.destroy / rarityUpMult(item) * (1 + B.equip_upgrade_destroy_ilvl_step * band)) };
    }

    /**
     * 강화 1단계 — **in-place**. 상한 · 부위 검사는 호출자(state.js)가 한다.
     * **rng 를 안 쓰고 접사를 건드리지 않는다** — 베이스는 `up` 에서 파생하므로 올릴 것이 `up` 하나뿐이다.
     * ~~3강마다 접사 하나의 값을 올린다~~ 는 2026-09-15 퇴역 (R95 — 옵션 쪽 성장은 크래프트 · item_design §7-3)
     */
    function upgrade(item, great = false) {
        item.up = (item.up ?? 0) + 1;
        if (great) item.great = (item.great ?? 0) + 1;   // 대성공 — 단계는 하나 · 베이스 몫이 크다(`formula.upgradeSteps` · 2026-11-15 · R505)
        return { up: item.up };
    }

    /**
     * 강등 1단계 — **in-place** [2026-11-17 · R530 · item_design §7-2]. `up` 을 하나 내리고(0 아래로 안 간다) **대성공 몫은 일반 몫부터 빠진다** —
     * `great` 를 `up` 이하로 자른다(대성공으로만 오른 장비면 대성공 몫이 빠진다) · 0 이 되면 키를 지운다. rng 0 · 굴림 · 거절 판정은 호출자(state.js)가 한다
     */
    function downgrade(item) {
        item.up = Math.max(0, (item.up ?? 0) - 1);
        if ((item.great ?? 0) > item.up) item.great = item.up;
        if (item.great === 0) delete item.great;
        return { up: item.up };
    }

    /**
     * 읽기용 사본 — **방어구 고유값**에 강화 배율을 먹인다. 접사는 값이 이미 박혀 있어 손대지 않는다.
     * `up` 이 0 이거나 고유값이 없으면(무기 · 목걸이 · 반지) **원본을 그대로** 돌려준다 — 전투·렌더가 매번 부르는 자리라 할당을 아낀다.
     * 무기 피해는 사본에 안 싣는다 — `weaponDamage` 가 `up` 을 받아 따로 낸다 (R90)
     * 강화까지 먹인 값도 **정수**다 [2026-09-16] — 무기 피해 양끝과 같은 규칙(곱을 다 한 뒤 한 번 반올림).
     */
    function effective(item) {
        if (!item || !(item.up > 0) || !item.implicit) return item;
        return { ...item, implicit: { ...item.implicit, v: Math.round(item.implicit.v * F.upgradeMult(F.upgradeSteps(item))) } };
    }

    /**
     * 표시 이름의 간체를 채운다 [2026-11-16 · LOCALIZATION_ZH D8 · INTERFACE §2-5] — **in-place** · rng 0.
     * `name.zh` 가 없으면 저장된 죄종 · 단어 · 베이스로 이름을 다시 조립하고, **다시 낸 ko · en 이 저장된 이름과 같을 때만** 그 zh 를 싣는다
     * (표가 바뀐 옛 이름 · 베이스를 못 찾는 칸은 그대로 — 화면은 영어)
     */
    function fillZh(item) {
        if (!item?.name || typeof item.name !== 'object' || item.name.zh) return item;
        const base = item.slot === 'weapon' ? (item.baseId ? WB_BY_ID[item.baseId] : WG[item.group]) ?? null
            : (data.itemBases?.[item.slot] ?? []).find(b => b.id === item.baseId) ?? null;
        if (!base) return item;
        const sins = item.sins ?? [];
        const again = N.composeName(sins[0] ?? null, base, sins[1] ?? null, item.words ?? []);
        if (again.zh && again.ko === item.name.ko && again.en === item.name.en) item.name = { ...item.name, zh: again.zh };
        return item;
    }

    return { fillZh, stripRetired, clampOutOfRange, retiredStats: [...RETIRED_STATS], rarities: RARITIES, rollDrop, rollGear, basesAt, weaponBasesAt, startingWeapon, startingArmor, pctStat, reqLevel, canEquip, groupOf, fitsClass, groupsFor, salvageDust, salvageMatUnits, hasBase, hasNormal, baseRoll, baseMax, wordRanks, upgradeMax, upgradeable, upgradeCost, upgradeChance, upgradeRisk, upgrade, downgrade, effective, weaponDamage, weaponDamageFixed, weaponBasePreview, armorBasePreview, sinOptionTable, implicitFixed, implicitFor, lineSkillOk, sinIds: [...data.sins], optionSources, optionRange, optionTableRange, optionScore, autoEquipScore, skillPlusOf, procSkillLevel,
        enchantable, enchantCost, enchantCount, enchantOption };
}

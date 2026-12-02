/**
 * 데이터 로더 + 시스템 조립 — CSV(SSOT)를 fetch 해서 game_logic 시스템들에 **주입**한다.
 *
 * fetch 는 브라우저 API 라 여기(ui/)에 있다. 파싱은 game_logic/csv.js (순수).
 * 이름 ko/en · 얼굴 유무 · 챕터 죄종 · 직업 · 장비 부위/위치 · 아이템 베이스 · 접사 정의 · 영웅 이름/특성 풀 ·
 *   스킬 아이콘/설명(2026-09-01) · 스킬 태그 이름(2026-09-01)이
 *   전부 CSV 다 — mock.js 에 남은 게임 데이터는 죄종(`SINS`)·정예 특성 둘뿐이고 나머지는 화면 전용 사전·자산 경로다.
 * mock.js 의 BALANCE 미러는 폐지했다 — balance.csv 를 직접 읽는다 (한 곳만 고치면 된다).
 *
 * ⚠ **CSV 행 순서가 결정론 계약이다** — `slots`(부위) · `itemBases`(부위별) · 옵션 표(무기 · 방어구 · 장신구) · `amuletSkills` · `heroNamePool` ·
 *   `heroTraitPool` 은 `rng` 가 인덱스를 굴리는 배열이다. 재정렬하면 같은 시드가 다른 게임이 된다 (INTERFACE §5-2).
 */

import * as M from './mock.js';
import { dataText } from './locales.js';
import { parseCsv, keyValue, indexBy } from '../game_logic/csv.js';
import { createHeroSystem } from '../game_logic/hero.js';
import { createNaming } from '../game_logic/naming.js';
import { createItemSystem } from '../game_logic/item.js';
import { createBattleSystem } from '../game_logic/battle.js';
import { createArenaSystem } from '../game_logic/arena.js';
/* @include hell */
import { readChapterDebuffs } from '../game_logic/chapter_debuff.js';
/* @end */
/* @include raid */
import { createRaidSystem } from '../game_logic/raid.js';
/* @end */
import { createSkillSystem } from '../game_logic/skill.js';
import { createTacticSystem } from '../game_logic/tactic.js';
import { createConstruction } from '../game_logic/construction.js';
import { createGamble } from '../game_logic/gamble.js';
import { createCommission } from '../game_logic/commission.js';
import { createFormula } from '../game_logic/formula.js';
import { createGameSystem } from '../game_logic/state.js';
import { adminOn } from './devadmin.js';   // 개발 장치 — 관리자 모드 스위치 (SCREEN_DESIGN §10-3)

/** 로드된 데이터 — 렌더러는 수치를 여기서 읽는다 (D.balance.party_size_max 처럼) */
export const D = {
    raidBosses: [], raidPatterns: [],
    balance: null, monsters: null, stages: null, stageList: [], stageOrder: [],
    places: [], placeCells: {},   // 장소 — [{key, chapter, num, cells:[stage 행]}] 표 순서 · {`chapter-stage_num`: 칸 행들} (2026-09-29 · PLAN_stage_segments D1 · D3)
    roundSets: {},            // stage_round.csv — {round_set: [{round_num, round_type}]} · 스테이지가 stage.csv:round_set 으로 하나를 고른다
    budgets: null, grades: null, eliteRounds: [], bossRound: 0,   // eliteRounds · bossRound = 첫 스테이지 세트의 배치(도움말 표기)
    balanceRows: [],          // balance.csv 원시 행 — status/knob 을 든다 (무결성 단정의 입력)
    codexLevels: [],          // codex_level.csv — 레벨순 exp_total (누적 도감 경험치 문턱 · 2026-10-10 R239)
    codexSteps: [],           // codex_level.csv — 레벨순 [{reward, value}] · 레벨 n 이 속한 구간(같은 reward 가 이어진 행 = 한 구간 · 2026-10-18 R286 · 2026-11-18 R539 · ~~bonus_pct~~)
    codexGradeMult: {},       // spawn_grade.csv — {grade: codex_exp_mult} · 처치 하나의 도감 경험치에 곱하는 등급 배율 (2026-11-18 R539)
    codexOptions: [],         // codex_option.csv — [{monsterId, stat, value, farm, farmValue, fight, fightValue}] · 도감 Lv4 몬스터다운 전투 옵션 + Lv1 · Lv2 칸(2026-10-22 R314) · 검증은 game_logic/state.js (2026-10-18 R286 · ~~codex_series.csv~~ 삭제)
    codexRaces: {},           // monster_type.csv — {type_id: {ko, en}} · 도감 Lv1 · Lv2 의 범위인 종족 이름 (2026-10-22 R314 · 2026-11-14 R494 부류 → 종족)
    chapters: null,           // chapter.csv byId — {id, sin, name:{ko,en}}
    chapterList: [],
    heroAttributes: [],       // hero_attribute.csv — [{id, ko, en, abbr, combatStat, dispatch}]
    combatStats: [],          // combat_stat.csv — [{id, ko, en, cat, attr, fmt, impl, sheetOrder}]
    armorGroups: null,        // armor_group.csv — {slot: {groupId: {id, slot, ko, en, classes, defMult, trait, release}}} · 방어구 갈래 — 갑옷군 3 (2026-09-16 · R107) + 투구 3 · 장갑 2 · 신발 2 (2026-09-18)
    armorSinOptions: [],      // armor_sin_option.csv — [{slot, sin, option, stat, scale, min, max, perIlvl?}] · 방어구 죄종 칸 후보(갑옷은 죄종 계열표 · 2026-10-05) · CSV 행 순서 (2026-09-18)
    weaponGroups: null,       // weapon_group.csv — {id: {id, ko, en, classes, period, variance, hitMult, damageKind, release, trait}} · trait = 무기군 특성(R443 · 굴림 없음)
    weaponGroupList: [],
    weaponBases: null,        // weapon_base.csv — {groupId: [{id, ko, en, tier, minIlvl, line, periodMult}...]} · CSV 행 순서(단 → 계보) · 본편 열 무기군마다 10(R445) · 확장 dagger·scythe 는 없다
    skillRows: [],            // skill.csv 원시 행 — 스킬마다 하나뿐인 것. 정규화·검증은 game_logic/skill.js
    skillEffectRows: [],      // skill_effect.csv 원시 행 — 스킬이 하는 일(한 줄에 하나 · 2026-09-22)
    skillStatusRows: [],      // skill_status.csv 원시 행 — 걸린 효과(버프 · 디버프 · 오오라가 거는 창 · 2026-09-22)
    skillTagRows: [],         // skill_tag.csv 원시 행 — 태그 어휘·대분류·표시 이름의 SSOT (skill_design §11)
    masteryNodes: [],         // mastery_node.csv 원시 행 — 정규화·검증은 game_logic/hero.js
    heroTiers: [],            // hero_tier.csv — [{id, weight, totalMin, totalMax, attrSd, color, ko, en, desc:{ko,en}}] · 굴림 SSOT + 화면 표기
    commissionKinds: null,    // commission_kind.csv — {id: {id, ridesOn, ko, en, how:{ko,en}}} · ridesOn = battle(처치) | salvage(분해) | material(재료) | upgrade(강화) | craft(제작) | yield(옛 수집 카드) (R457)
    // 의뢰 표 셋 — 원시 행 그대로 넘긴다. 검증 · 굴림 · 대조는 game_logic/commission.js (base_expedition_design §1-3 · 2026-09-24 · R153) · ⚠ 행 순서가 굴림 순서다
    commissionKindRows: [],   // commission_kind.csv 원시 행
    commissionRows: [],       // commission.csv — 의뢰의 **틀**(종류 × 대상 어휘 · 기본 수 · 기본 골드 · 가중치) ⚠제안 · ~~게시판 행(칸 수 = 행 수)~~ 은 R153 로 폐기 — 카드는 굴린다
    commissionGradeRows: [],  // commission_grade.csv — 카드 등급 일반 · 매직 · 레어(대상의 좁기 · 드물기 · 골드 배수 — R457) ⚠제안
    commissionFameRows: [],   // commission_level.csv — 의뢰 레벨 0 ~ 지점 최대(그 레벨 연구의 완료 수 문턱 · 목표 · 골드 배수) ⚠임시 (2026-11-26 · R592 — 옛 commission_fame.csv 명성 레벨 · 키 이름은 그대로)
    monsterTypeRows: [],      // monster_type.csv — 종족 표시 이름 · 행 순서가 의뢰 종족 풀의 순서
    mainMissionRows: [],      // main_mission.csv — 메인미션 줄(원시 행) · 2026-11-17 R524
    stageTacticRows: [],      // stage_tactic.csv — 장소별 적 작전 카드
    labMaterials: [],         // lab_material.csv — 연구소 「자원」 줄의 재료 셋 [{post, id, ko, en, yieldPerHour}] · 행 순서(채광 · 채집 · 벌목) ⚠임시 (2026-10-25 · R356 — ~~단계 표 셋 mine_node · gather_node · log_node~~)
    materialSynth: [],        // material_synth.csv — 위 단계 재료와 그 합성 [{id, from, need, gold, ko, en}] · 행 순서 ⚠임시 (2026-10-27 · R359 · 2026-10-29 R373 — 연구소 재료 셋이 최하급 · `from` 이 `-` 인 행 = 연구소가 안 캐는 줄의 뿌리 — 가루)
    labSeats: [],             // lab_seat.csv — 연구소 **칸** [{seat, group, line, ord, kind}] · 표 순 ⚠임시 (2026-11-30 · R615 · PLAN_lab_seats — ~~balance.csv:lab_seats~~)
    labSeatLevels: [],        // lab_seat_level.csv — 연구소 칸 레벨 n 한 칸에 드는 초 [{level, sec}] · 레벨순 ⚠임시 (2026-12-02 · R626 — ~~balance.csv:lab_seat_lv_max · sec · pow~~)
    labNodes: [],             // lab_node.csv — 연구소 **지점** [{line, node, ord, unlockRank, max, base, perLv, costGold, costMatHours, costGrowth, researchMin, researchGrowth}] · 표 순 ⚠임시 (2026-10-21 · R298)
    makeRecipes: {},          // make_recipe.csv — {part: {mat, salvageMat}} · 연구소 대장간 줄 제작 · 강화 · 분해의 부위 재료 ⚠임시 (item_design §7-1 · R96 · R373 · 골드 · 개수 열 걷음 R574)
    potions: [],              // potion.csv — [{id, kind, tier, ko, en, heal, craftGold, startOwned(시작 개수)}] · CSV 행 순서 · 물약 단계 ⚠임시값 (battle_design §7-1 · item_design §7-4 · R103) · 만들 수 있는 단계는 대장간 랭크(R137)
    shrines: [],              // shrine.csv — [{id, sin, ko, en, fx:{stat: value}}] · shrine_id 로 묶음 · 첫 줄 순서 = 뽑기 순서 ⚠임시값 (base_expedition_design §1-2 · 2026-09-29)
    tacticCards: [],          // tactic_card.csv 원시 행 — 작전 카드(태그 · 첫 카드 · 규칙 · 수치 — 죄종 없음 · R608) · 행 순서 = 굴림 순서 (정규화·검증은 game_logic/tactic.js · 2026-11-25 · R586)
    tacticOptions: [],        // tactic_option.csv 원시 행 — 1행 = 옵션 종류 하나(죄종 + 효과 + 능력치 + 기준값 + 배수 몫) · 작전 카드 옵션 줄의 풀 (tactic_card_design §5-2)
                              //   ~~tactic_slot.csv · tactic_condition.csv~~ — 2026-11-25 삭제(R586 — 칸 조건이 사라졌다)
    slots: [],                // equip_slot.csv — 장비 **부위** 8 [{id, ko, en, icon}] · part_order 순
    equipSlots: [],           // equip_slot.csv — 착용 **위치** 9 [{id, part}] · slot_order 순
    classes: [],              // class.csv — [{id, keyAttr, subAttr, attrRatio:{statId: 비율}, ko, en, role:{ko,en}, roleText:{ko,en}, stage, color}] (stage = CSV 의 release)
    sinAttrs: null,           // sin_attr.csv — {sinId: statId} · 죄종이 능력치 굴림에서 미는 칸 한 개 ⚠제안 (hero_design §4-3 · 2026-10-22 · R308)
    sinWords: null,           // sin_word.csv — {sinId: [{ko, en, tier, minIlvl}...]} **파일 순서**(번호가 세이브에 박힌다 · R433) · 아이템 이름의 죄종 단어 · 단 · 해금 아이템 레벨 (item_design §1 「이름」 · 2026-09-19 · R436)
    itemBases: null,          // item_base.csv — {slot: [{id,ko,en,group,tierMin}...]} · 부위별 CSV 행 순서 (드롭 굴림이 인덱스를 쓴다)
    // ~~affixDefs~~ (affix.csv) — 2026-09-21 R127 퇴역. 반지 · 목걸이가 아래 세 표로 옮겼다
    accessorySinOptions: [],  // accessory_sin_option.csv — [{slot, sin, option, stat, scale, min, max, perIlvl?}] · 반지 죄종 계열표(R382) · 목걸이 죄종 칸 후보 · CSV 행 순서 (2026-09-21 · R127)
    weaponSinOptions: [],     // weapon_sin_option.csv — [{sin, option, appliesTo, stat, scale, min, max}] · 무기 죄종 계열표 · CSV 행 순서 (2026-09-11 R78 · 계열표 2026-10-05 R206)
    // ~~weaponCommonOptions~~ — weapon_common_option.csv 퇴역 (2026-10-05 R206 — 무기 옵션은 전부 죄종 계열 중 하나다)
    heroNamePool: [],         // hero_name.csv — [{cls,ko,en}] · 직업 안의 CSV 행 순서
    heroTraitPool: [],        // hero_trait.csv — [{ko,en}] · CSV 행 순서
    // ~~searchStories · searchMeetings · searchAnswers~~ — search_story · search_meeting · search_answer.csv 삭제 (2026-10-19 · 수색 → 찾아온 영웅)
    heroUniqueCandidates: [], // hero_unique_candidates.csv 원시 행 — 유니크 영웅 후보 풀(hero_design §1). ⚠임시 —
                              //   `status`(confirmed/proposed) 대부분이 proposed. 아직 소비하는 화면·로직 없음(2026-09-10 논의 자료)
    // 건설 표 넷 — 원시 행 그대로 넘긴다. 검증 · 셈은 game_logic/construction.js (construction_draft §11 · 2026-09-22 · R137)
    buildingRows: [],         // building.csv — 건물마다 한 줄 (이름 · 붙는 탭 · 시작 랭크 · 순서)
    buildingRankRows: [],     // building_rank.csv — 건물 × 랭크마다 한 줄 (문턱 · 비용)
    buildingEffectRows: [],   // building_effect.csv — 여는 것 **한 줄에 하나** (켜기 · 더하기)
    levelXp: [],              // level_xp.csv — 레벨순 [{level, xpNeed, monsterXp}] · 레벨업 필요 XP · 같은 레벨 몬스터 처치 XP (2026-09-28)
    advanceNodeRows: [],      // advance_node.csv — 전직 스킬 줄 [{skill_id, slot(size · var1 · var2), fx, per_rank, arg, unit, name_*, desc_*, bonus_*}] (2026-11-13 · R471 · 이름 2026-11-14)
    advanceCommonRows: [],    // advance_common.csv — 전직 공통 줄 [{advance_id, slot, stat, tag, effect, per_rank, rank5, unit, name_*}] (2026-11-13 · R471)
    exploreGrades: [],        // explore_grade.csv 원시 행 — 탐험 표 등급(가중 · 길이 · 보상 배수 · 특별 배수). 검증은 game_logic/state.js (2026-11-26 · R590 · ~~explore_story.csv 이야기 줄~~ 걷음)
    exploreRuinsEvents: [],   // explore_ruins_event.csv 원시 행 — 폐허 이벤트 종류 가중. 검증은 game_logic/state.js (2026-11-26 · R590 · ⚠ 행 순서가 굴림 순서다)
    visitStories: [],         // visit_story.csv 원시 행 — 수색 줄 등록 영웅의 하는 일 · 한 일(죄종 × 줄기 × 단계). 검증 · 고르기는 game_logic/state.js:visitChains · visitStory (ADR-1125)
    difficultyList: [],       // difficulty_tier.csv — 순서(`order`)대로 [{id, order, name:{ko,en}, levelCol, levelAdd, codexExp, chapterGate}] · 난이도 바퀴 (base_expedition_design §1-4 · R236) · codexExp = 처치 하나의 도감 경험치(R239) · chapterGate = 장 순서 해금 1/0(R242)
    difficulties: {},         // 같은 것 byId
    ruinsTraps: [],           // 폐허의 장별 함정 효과
    /* @include hell */
    chapterDebuffs: [],       // chapter_debuff.csv — [{difficultyId, chapter, sin, effect, value, intervalSec, durationSec, cap}] · 단 · 장마다 그 장 죄종의 디버프 한 줄(헬 · R366 · base_expedition_design §1-4) · 검증은 game_logic/battle.js
    /* @end */
    gearRarity: {},           // gear_rarity.csv — {grade: {difficultyId: {normal, magic, rare, epic, legendary}}} · 몬스터 장비 희귀도 가중치(등급 × 단 · 행마다 합 100) · 검증은 game_logic/battle.js (item_design §1 희귀도 · R350)
    arenaTiers: [],           // arena_tier.csv 원시 행 — 결투장 리그의 등급 · 검증 · 정렬은 game_logic/arena.js (arena_design §8 · 2026-10-18)
    trialFloors: [],          // trial_floor.csv 원시 행 — 시련의 탑 층(한 줄 = 한 층) · 검증은 game_logic/arena.js (arena_design §7 · 2026-11-19 R552)
    endlessFloors: [],        // endless_floor.csv 원시 행 — 무한의 탑 층(한 줄 = 한 층) · 검증은 game_logic/state.js (endless_tower_design §0 · 2026-11-19 R554)
    exploreSpots: {},         // explore_spot.csv — {'장:지점': {chapter, spot, name:{ko,en}, story:{ko,en}}} · 탐험 지점 이름 · 두 줄 이야기(줄바꿈 풀어 둠) (SCREEN_DESIGN §8-4 · ADR-0563 · 화면만 읽는다)
    advanceRows: [],          // advance.csv — 전직 갈래 [{advance_id, class_id, sort_order, name_kr, name_en}] (skill_design §4-1 · R16 · 2026-09-28)
    // 도박장 표 넷 — 원시 행 그대로 넘긴다. 검증 · 굴림은 game_logic/gamble.js (base_expedition_design 「도박장」 · 2026-09-24 · R149) · ⚠ 행 순서가 굴림 순서다
    slotSymbolRows: [],       // slot_symbol.csv — 심볼(종류 · 산출 · 가중치 · 배당 · 이름)
    slotCoinRows: [],         // slot_coin.csv — 홀드 앤 스핀 코인 값 · 잭팟 4단(on_fill = 판이 다 찼을 때)
    slotLineRows: [],         // slot_line.csv — 라인(릴마다 행 번호)
    slotStakeRows: [],        // slot_stake.csv — 판돈 단계 배수
    upgradeChanceRows: [],    // upgrade_chance.csv — 강화 단계마다 성공 · 강등 · 파괴 확률 [{step, chance, down, destroy}] (2026-10-14 · R253 · 강등 · 파괴 2026-11-17 · R530)
    temperActions: [],        // temper_action.csv — 손질 셋 × 재료 단계 [{action, effect, mat, tier, value}] (2026-11-15 · R505 · item_design §7-2 · ~~temper_roll~~ 갈음)
    csvText: {},              // 파일명 → **원문 그대로**. 파싱 결과가 아니라 원문이라 어느 파일이 바뀌었는지 짚을 수 있다
                              //   (읽는 곳은 dev/golden.js:csvHash 하나 — 게임 로직은 이걸 안 본다)
};

/**
 * 이름 조립기 — 규칙은 `game_logic/naming.js`(이식 대상), 죄종 표시명만 여기서 주입한다.
 * ⚠ `SINS` 는 아직 CSV 가 아니다 (sin_mapping.md 미확정) — mock 에 남은 3항목 중 하나.
 */
const NAMING = createNaming({ sins: M.SINS });

/** 조립된 시스템 — hero / item / battle / skill / tactic / game */
export let SYS = null;

/** 로더가 읽는 CSV — **`src/data/*.csv` 전부여야 한다**(`inherited/` 제외). 읽히지 않는 SSOT 를 두지 않는다 */
const TABLE_ORDER = ['balance', 'monster', 'stage', 'stage_round', 'round_budget', 'spawn_grade',
    'codex_level', 'codex_option', 'weapon_group', 'skill', 'skill_effect', 'skill_status', 'skill_tag', 'hero_attribute', 'combat_stat', 'chapter',
    'mastery_node', 'tactic_card', 'tactic_option', 'commission_kind', 'commission',
    'item_base', 'equip_slot', 'class', 'hero_name', 'hero_trait', 'lab_material', 'hero_tier', 'monster_role', 'formation_template',
    'hero_unique_candidates', 'weapon_base', 'weapon_sin_option', 'make_recipe', 'potion', 'armor_group',
    'armor_sin_option', 'sin_word', 'accessory_sin_option',   // ~~armor_common_option~~ 2026-10-21 R303 퇴역(방어구 넷이 계열표) · ~~accessory_common_option~~ 2026-11-12 삭제(목걸이도 계열표 R453)
    'building', 'building_rank', 'building_effect',   // ~~tactic_score~~ 2026-11-11 R441 · ~~tactic_slot · tactic_condition~~ 2026-11-25 R586 삭제
    'slot_symbol', 'slot_coin', 'slot_line', 'slot_stake', 'commission_grade', 'monster_type', 'advance', 'level_xp', 'shrine', 'advance_node', 'advance_common', 'explore_spot', 'explore_grade', 'difficulty_tier', 'upgrade_chance', 'arena_tier', 'lab_node', 'sin_attr', 'gear_rarity', 'material_synth', 'chapter_debuff', 'commission_level', 'ring_base_option', 'raid_boss', 'raid_pattern', 'temper_action', 'visit_story', 'stage_tactic', 'main_mission', 'trial_floor', 'endless_floor', 'explore_ruins_event', 'explore_ruins_trap', 'lab_seat', 'lab_seat_level'];

export const FILES = TABLE_ORDER.filter(Boolean);
/** `[[파일 이름, 글]]` → 8자리 16진 FNV-1a. 파일 순서 · 이름 · `\r` 뺀 글이 다 걸린다 (R625) */
export function csvFingerprint(entries) {
    let h = 0x811c9dc5;
    for (const [f, text] of entries) {
        const s = `${f}\n${String(text).replace(/\r/g, '')}\n`;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    }
    return h.toString(16).padStart(8, '0');
}
export async function loadData(base = './data/') {
    const texts = await Promise.all(FILES.map(f => fetch(`${base}${f}.csv`).then(r => {
        if (!r.ok) throw new Error(`data: ${f}.csv ${r.status}`);
        return r.text();
    })));
    // 원문 보관 — 골든 스냅샷이 파일별 해시를 뜬다 (dev/golden.js). 파싱 전이라 컬럼 추가·행 순서도 걸린다
    FILES.forEach((f, i) => { D.csvText[f] = texts[i]; });
    // CSV 지문 — 결투 서버가 같은 판의 데이터로 판정하는지 대조한다(INTERFACE §4 「플레이 기록」 · R625). 줄바꿈 `\r` 은 뺀다(작업 폴더 CRLF · 배포 사본 LF 가 같은 값)
    D.fingerprint = csvFingerprint(FILES.map((f, i) => [f, texts[i]]));
    const [balance, monster, stage, roundRows, budget, grade, codexLevel, codexOptionRow,
        weaponGroup, skillRow, skillEffectRow, skillStatusRow, skillTagRow, heroAttr, combatStat, chapter, masteryNode,
        tacticCard, tacticOption, commissionKind, commissionRow,
        itemBaseRow, equipSlotRow, classRow, heroNameRow, heroTraitRow, labMaterialRow,
        heroTierRow, monsterRoleRow, formationTplRow,
        heroUniqueCandidateRow, weaponBaseRow, weaponSinOptionRow, makeRecipeRow, potionRow, armorGroupRow,
        armorSinOptionRow, sinWordRow, accSinOptionRow,
        buildingRow, buildingRankRow, buildingEffectRow,
        slotSymbolRow, slotCoinRow, slotLineRow, slotStakeRow, commissionGradeRow, monsterTypeRow, advanceRow, levelXpRow, shrineRow, advanceNodeRow, advanceCommonRow, exploreSpotRow, exploreGradeRow, difficultyTierRow, upgradeChanceRow, arenaTierRow, labNodeRow, sinAttrRow, gearRarityRow, materialSynthRow, /* @include hell */ chapterDebuffRow /* @end */, commissionLevelRow, ringBaseRow, raidBossRow, raidPatternRow, temperActionRow, visitStoryRow, stageTacticRow, mainMissionRow, trialFloorRow, endlessFloorRow, exploreRuinsEventRow, trapRows, labSeatRow, labSeatLevelRow] = TABLE_ORDER.map(f => f ? parseCsv(D.csvText[f]) : []);

    D.ringBaseOptions = ringBaseRow;
    D.raidBosses = raidBossRow;
    D.raidPatterns = raidPatternRow;

    D.balanceRows = balance;
    D.balance = keyValue(balance);
    D.monsters = indexBy(monster, 'monster_idx');
    D.stageList = stage.slice().sort((a, b) => a.stage_id - b.stage_id);
    D.stages = indexBy(D.stageList, 'stage_id');
    D.stageOrder = D.stageList.map(s => s.stage_id);
    // 장소 — 칸(`cell`)을 (chapter, stage_num) 으로 묶는다 · 칸 순 [2026-09-29 · PLAN_stage_segments D1 · D3].
    //   이야기는 장소의 것이라 **칸 I 에만** 적혀 있고 나머지 칸은 `-` 다 — 여기서 칸 I 의 글을 채운다(글을 칸마다 세 번 적지 않는다)
    D.placeCells = {};
    for (const s of D.stageList) (D.placeCells[placeKey(s)] ??= []).push(s);
    D.places = Object.values(D.placeCells).map(cells => ({ key: placeKey(cells[0]), chapter: cells[0].chapter, num: cells[0].stage_num, cells }));
    for (const cells of Object.values(D.placeCells)) for (const s of cells) {
        if (s.story_kr === '-') s.story_kr = cells[0].story_kr;
        if (s.story_en === '-') s.story_en = cells[0].story_en;
        if (s.story_zh === '-') s.story_zh = cells[0].story_zh;   // 간체 열도 같은 규칙 (LOCALIZATION_ZH)
    }
    // 라운드 세트 — `stage_round.csv` 는 세트(`round_set`)마다 라운드 줄을 든다. 스테이지가 `stage.csv:round_set` 으로 하나를 고르고
    //   라운드 수는 그 세트의 행 수다 (2026-09-11 — 챕터보스 스테이지는 보스 1라운드 · base_expedition_design §1-2)
    D.roundSets = {};
    for (const r of roundRows) (D.roundSets[r.round_set] ??= []).push({ round_num: r.round_num, round_type: r.round_type });
    for (const rows of Object.values(D.roundSets)) rows.sort((a, b) => a.round_num - b.round_num);
    D.budgets = indexBy(budget, 'budget_key');
    D.grades = indexBy(grade, 'grade');
    // 도움말이 적는 「보통 스테이지」의 배치 — **보스 라운드가 있는 첫 여러 라운드 세트**(칸 III)에서 읽는다. 세트 이름을 코드가 박지 않는다
    //   (~~첫 스테이지의 세트~~ — 2026-09-29 부터 첫 칸은 정예로 끝나는 칸 I 이다)
    const hasBoss = s => (D.roundSets[s.round_set] ?? []).length > 1 && D.roundSets[s.round_set].some(r => r.round_type === 'boss');
    const baseRounds = D.roundSets[(D.stageList.find(hasBoss) ?? D.stageList[0])?.round_set] ?? [];
    D.eliteRounds = baseRounds.filter(r => r.round_type === 'elite').map(r => r.round_num);
    D.bossRound = baseRounds.find(r => r.round_type === 'boss')?.round_num ?? baseRounds.length;
    const codexByLevel = codexLevel.slice().sort((a, b) => a.level - b.level);
    D.codexLevels = codexByLevel.map(r => r.exp_total);   // 누적 도감 경험치 문턱 (2026-09-21 카드 → 처치 수 · 2026-10-10 처치 수 → 도감 경험치)
    // 사다리 단계 — value 는 `-`(값은 몬스터마다라 codex_option.csv 가 든다 · 2026-10-22 R314) · 검증은 game_logic/state.js (monster_design §8 · R286)
    const dash = v => (v === '-' || v === '' || v === undefined ? null : v);
    D.codexSteps = codexByLevel.map(r => ({ reward: r.reward, value: dash(r.value) }));
    // 처치 하나의 등급 배율 — 검증은 game_logic/state.js (monster_design §8 · R539)
    D.codexGradeMult = Object.fromEntries(grade.map(r => [r.grade, r.codex_exp_mult]));
    // 몬스터마다 — Lv4 옵션 한 줄 + Lv1 · Lv2 칸(그 종족 전체에 걸리는 몫 · 보스 · VI 자리는 `-` · 2026-10-22 R314)
    D.codexOptions = codexOptionRow.map(r => ({ monsterId: String(r.monster_idx), stat: r.stat, value: r.value,
        farm: dash(r.farm), farmValue: dash(r.farm_value), fight: dash(r.fight), fightValue: dash(r.fight_value) }));
    // 종족 이름 — 도감 Lv1 · Lv2 의 범위(`monster.csv:monster_type` · 2026-10-22 R314 · 2026-11-14 R494 부류(monster_base.csv) 삭제)
    D.codexRaces = Object.fromEntries(monsterTypeRow.map(r => [r.type_id, { ko: r.name_kr, en: r.name_en, zh: r.name_zh }]));
    D.chapterList = chapter.slice().sort((a, b) => a.chapter_id - b.chapter_id)
        .map(r => ({ id: r.chapter_id, sin: r.sin, name: { ko: r.name_kr, en: r.name_en, zh: r.name_zh } }));
    D.chapters = indexBy(D.chapterList, 'id');
    // 난이도 바퀴 — 순서대로 · 첫 단이 처음부터 열린 단이다. 검증 · 해금 · 레벨은 game_logic/state.js (base_expedition_design §1-4 · R236)
    D.difficultyList = difficultyTierRow.slice().sort((a, b) => a.order - b.order)
        .map(r => ({ id: r.difficulty_id, order: r.order, name: { ko: r.name_kr, en: r.name_en, zh: r.name_zh }, lastChapter: r.last_chapter ?? Infinity, levelCol: r.level_col || 'dlvl', codexExp: r.codex_exp, /* @include hell */ levelAdd: r.level_add, chapterGate: r.chapter_gate, /* @end */   // levelCol = 그 단의 칸 레벨을 읽는 stage.csv 열 (R338)
            wearChance: r.wear_chance,       // 몬스터 선택 부위 착용 확률 — battle.js 가 읽는다 (monster_design §5-1 · R245)
            skillSlots: r.skill_slots,       // 몬스터 스킬 칸 수 — 난이도가 연다 · battle.js 가 읽는다 (monster_design §5-1 · R269)
            monsterSkillLevel: r.monster_skill_level,   // 몬스터 스킬 레벨 — 그 단의 모든 칸 · battle.js 가 읽는다 (skill_design §2-3 · R527)
            monsterDmgMult: r.monster_dmg_mult, monsterHpMult: r.monster_hp_mult,   // 몬스터 데미지 · HP 배수 — battle.js 가 읽는다 (base_expedition_design §1-4 · R301)
            eliteTraitSlots: r.elite_trait_slots,   // 정예 특성 칸 수 — 난이도가 연다 · battle.js 가 읽는다 (monster_design §6 · R344)
            /* @include hell */
            gearIlvlFixed: r.gear_ilvl_fixed,   // 몬스터 장비 아이템 레벨 고정(1 = 그 몬스터의 레벨 · 헬) — battle.js 가 읽는다 (R366)
            /* @end */
            heroResPenalty: r.hero_res_penalty }));   // 영웅 원소 저항 페널티(비율) — battle.js 가 원정 판의 파티 영웅 저항에서 뺀다 (base_expedition_design §1-4 · R535)
    D.difficulties = indexBy(D.difficultyList, 'id');
    // 몬스터 장비 희귀도 — 등급 × 단 한 장 · 행마다 합 100 · 에픽 · 레전더리를 안 여는 단은 0 (2026-10-24 · R350 — ~~spawn_grade.csv:gear_rarity_w_* · difficulty_tier.csv:rarity_max~~).
    //   빈 칸 · 음수 · 합 0 검증은 game_logic/battle.js
    D.gearRarity = {};
    for (const r of gearRarityRow) (D.gearRarity[r.grade] ??= {})[r.difficulty_id] =
        { normal: r.w_normal, magic: r.w_magic, rare: r.w_rare, epic: r.w_epic, legendary: r.w_legendary };
    // 장 디버프 — 단 · 장마다 한 줄(헬 · 2026-10-28 · R366) · 효과 어휘 · 칸 검증은 game_logic/battle.js
    D.ruinsTraps = trapRows.map(r => ({ chapter: r.chapter, sin: r.sin, effect: r.effect, value: r.value,
        intervalSec: r.interval_sec, durationSec: r.duration_sec, cap: r.cap }));
    /* @include hell */
    D.chapterDebuffs = readChapterDebuffs(chapterDebuffRow, D.ruinsTraps);
    /* @end */
    D.arenaTiers = arenaTierRow;   // 결투장 리그 등급 — 원시 행 그대로 · 정렬 · 검증은 arena.js (2026-10-17 · 레이팅 2026-10-18)
    D.trialFloors = trialFloorRow;   // 시련의 탑 층 — 원시 행 그대로 · 검증은 arena.js (2026-11-19 R552)
    D.endlessFloors = endlessFloorRow;   // 무한의 탑 층 — 원시 행 그대로 · 검증은 state.js (2026-11-19 R554)
    // 기본 능력치 7종 — hero.js 는 id 만 읽고, 화면은 ko/en/abbr 을 읽는다 (같은 한 줄이 둘을 먹인다)
    D.heroAttributes = heroAttr.map(r => ({
        id: r.attr_id, ko: r.attr_kr, en: r.attr_en, zh: r.attr_zh, abbr: r.abbr,
        combatStat: r.combat_stat, dispatch: r.dispatch,
        // 계수 = mult_base_pct + 능력치 × mult_per_point_pct (둘 다 비율 · R111) — **축마다 다르다** (2026-09-13)
        multBasePct: r.mult_base_pct, multPerPointPct: r.mult_per_point_pct,
    }));
    // 전투 능력치 25종 — `impl` 은 computeCombat 이 실제로 내는가. 시트는 impl=1 만 그린다.
    // `sheetOrder` 는 **캐릭터 시트의 행 순서**다 — CSV 행 순서가 아니라 이 값이 정한다 (SCREEN_DESIGN §6)
    D.combatStats = combatStat.map(r => ({
        id: r.stat_id, ko: r.stat_kr, en: r.stat_en, zh: r.stat_zh, cat: r.category,
        attr: r.attr === '-' ? null : r.attr, fmt: r.fmt, impl: r.impl, sheetOrder: r.sheet_order,
    }));
    // 무기군 — CSV 한 행이 곧 무기 베이스다 (이름 ko/en 도 CSV 의 _kr/_en 쌍에서 온다)
    D.weaponGroupList = weaponGroup.map(r => ({
        id: r.group_id, ko: r.group_kr, en: r.group_en, zh: r.group_zh,
        classes: String(r.classes).split('|'),
        period: r.action_period, variance: r.variance_pct, hitMult: r.hit_mult, damageKind: r.damage_kind, release: r.release,
        // 무기군 특성 [2026-11-11 · R443 · weapon_group_draft §1] — 방어구 갈래 `trait` 와 같은 모양 · **굴림 없음**(최소 = 최대) · 그 무기를 든 유닛의 전투 능력치에 더한다(`hero.computeCombat`) · `-` 면 null
        trait: r.trait_stat === '-' ? null : { stats: String(r.trait_stat).split('|'), scale: r.trait_scale, min: r.trait_min, max: r.trait_max },
    }));
    // 한 방 배율 — 무기 피해 가운데에 곱한다(R434). 빈 칸 · 0 · 음수는 무기를 조용히 0 으로 만든다 — 로드에서 멈춘다
    for (const g of D.weaponGroupList) if (!(typeof g.hitMult === 'number' && g.hitMult > 0)) throw new Error(`data: weapon_group.csv 의 '${g.id}' — hit_mult 는 0 보다 큰 수여야 한다 (${g.hitMult})`);
    D.weaponGroups = indexBy(D.weaponGroupList, 'id');
    // 방어구 갈래 — **부위 → 갈래** 두 단으로 묶는다. 방어 계수 · 굴리는 베이스 특성을 든다(~~갑옷군 고정값 공속 · 쿨감~~ 2026-11-12 칸 삭제) (2026-09-16 갑옷군 · R107 · 2026-09-18 투구 · 장갑 · 신발).
    //   **굴리는 베이스 특성** `trait` = `{stats, scale, min, max}` [2026-10-21 · R303 · item_design §1 「10-21 방어구 개정」] — 투구 · 장갑 · 신발 갈래 · 드롭이 아이템의 `[베이스]` 줄로 박는다
    //   (`stats` 가 둘 이상이면 드롭 때 하나 · `-` 면 null). 갈래 id 가 부위마다 겹친다(`leather` — 투구 · 장갑 · 신발) — 그래서 id 하나로 색인하지 않는다. 직업(`classes`) — 갑옷은 숙련 게이트 · 투구 · 장갑 · 신발은 **자동 장착의 직업 어울림**에만(`item.fitsClass` · 2026-10-22 · R307 · ⚠임시)
    D.armorGroupList = armorGroupRow.map(r => ({
        id: r.group_id, slot: r.slot, ko: r.group_kr, en: r.group_en, zh: r.group_zh,
        classes: r.classes === '-' ? [] : String(r.classes).split('|'),
        defMult: r.def_mult,
        trait: r.trait_stat === '-' ? null : { stats: String(r.trait_stat).split('|'), scale: r.trait_scale, min: r.trait_min, max: r.trait_max },
        release: r.release,
    }));
    D.armorGroups = {};
    for (const g of D.armorGroupList) (D.armorGroups[g.slot] ??= {})[g.id] = g;
    // 방어구 옵션 표 [2026-09-18 · item_design §1 「갑옷 옵션」 · 「투구 옵션」] — 방어구 네 부위의 죄종 계열표(`affix.csv` 를 안 쓴다).
    //   ~~공통옵션 `armor_common_option.csv`~~ 2026-10-21 R303 퇴역 — 네 부위가 계열표로 굴린다(item_design §1 「10-21 방어구 개정」).
    //   `perIlvl` 은 `band` 행만 든다(affix.csv 와 같은 규약) · 검증은 `item.js` 가 로드 시 한다. ⚠ 행 순서가 결정론 계약이다
    const bandIlvl = r => (r.scale === 'band' ? { perIlvl: r.per_ilvl } : {});
    D.armorSinOptions = armorSinOptionRow.map(r => ({ slot: r.slot, sin: r.sin, option: r.option, stat: r.stat, scale: r.scale, min: r.min, max: r.max, ...bandIlvl(r) }));
    // 반지 · 목걸이 옵션 표 [2026-09-21 · R127 · item_design §1 「반지 · 목걸이」] — 둘 다 죄종 계열표(`option` — 반지 2026-10-29 R382 · 목걸이 2026-11-11 R453).
    //   ~~공통옵션 `accessory_common_option.csv`~~ 2026-11-12 삭제 — 읽는 굴림이 없다(옛 `random` 줄은 값 그대로 · Shift 범위만 안 붙는다).
    //   방어구 표와 같은 규약 · 검증은 `item.js` 가 로드 시 한다. ⚠ 행 순서가 결정론 계약이다
    D.accessorySinOptions = accSinOptionRow.map(r => ({ slot: r.slot, sin: r.sin, option: r.option, stat: r.stat, scale: r.scale, min: r.min, max: r.max, ...bandIlvl(r) }));
    // 무기 베이스 — 본편 열 무기군마다 10(아래 `D.weaponBases`). 드롭은 `item.build` 가 그 아이템 레벨 단의 행에서 하나를 굴려
    //   이름 · 그림을 그 베이스로 좁힌다(풀이 없는 무기군은 무기군 이름 그대로). ⚠ 행 순서가 결정론 계약이다(단 → 계보 순 · R445)
    // 아이템 이름의 죄종 단어 [2026-09-19 · item_design §1 「이름」] — 죄종마다 **파일 순서**로 읽는다(`tier` 로 정렬하지 않는다 · 2026-11-10 R433).
    //   드롭이 단어 번호를 굴려 세이브에 박으므로(INTERFACE §2-5 `words`) **그 죄종 행의 순서가 계약**이다 — 새 단어는 죄종 행의 끝에만 붙인다.
    //   `tier_min_ilvl` = 그 단이 열리는 아이템 레벨 — 드롭이 메인 줄 단어 후보 · 단어 범위를 낸다(`naming.wordLadder` → item.js · 2026-11-11 R436).
    //   죄종마다 (단 · 해금 레벨) 배열이 같고 · 단 1 부터 하나씩 빠짐없이 · 해금 레벨은 단 따라 오르고 단 1 = 1 ·
    //   **첫 줄(번호 0) = 맨 위 단**(원래 죄종 이름 — 옛 장비의 번호 0 이 그대로 원래 이름으로 읽힌다 · R436) — 아니면 멈춘다
    D.sinWords = {};
    for (const r of sinWordRow) {
        if (!M.SINS[r.sin]) throw new Error(`data: sin_word.csv 의 '${r.word_id}' — 모르는 죄종 '${r.sin}'`);
        (D.sinWords[r.sin] ??= []).push({ ko: r.name_kr, en: r.name_en, zh: r.name_zh, tier: r.tier, minIlvl: r.tier_min_ilvl });
    }
    const wordTiers = Object.keys(M.SINS).map(k => (D.sinWords[k] ?? []).map(w => `${w.tier}@${w.minIlvl}`).join(','));
    const ws0 = D.sinWords[Object.keys(M.SINS)[0]] ?? [];
    const byTier = [...ws0].sort((a, b) => a.tier - b.tier);
    if (new Set(wordTiers).size !== 1 || !ws0.length
        || byTier.some((w, i) => w.tier !== i + 1)
        || byTier[0].minIlvl !== 1 || byTier.some((w, i) => i > 0 && !(w.minIlvl > byTier[i - 1].minIlvl))
        || ws0[0].tier !== byTier.at(-1).tier)
        throw new Error(`data: sin_word.csv — 죄종마다 (단@해금 레벨) 배열이 같고 · 단 1 부터 하나씩 · 해금 레벨이 단 따라 오르고(단 1 = 1) · 첫 줄이 맨 위 단이어야 한다 (${wordTiers.join(' / ')})`);
    D.weaponBases = {};
    // 무기군당 10 = 기본 1 + 단 3 × 계보 3 [2026-11-11 · R445 · item_design §1 「무기 베이스」 — ~~`make_level` 제작 레벨 일곱 계단~~ 대체].
    //   `tier` 0(기본) ~ 3 · `minIlvl` = 그 단이 열리는 아이템 레벨(방어구 단과 같은 값 — `item.js` 가 로드 때 대조) · `line` = fast | mid | slow(기본은 `-` → null)
    //   · `periodMult` = 계보 공속 배율(주기와 한 방에 같이 곱한다 — `formula.weaponLine`). 모양 검증(단 0 하나 · 단마다 계보 셋)도 `item.js` 가 한다
    for (const r of weaponBaseRow) (D.weaponBases[r.group_id] ??= []).push({
        id: r.base_id, ko: r.name_kr, en: r.name_en, zh: r.name_zh,
        tier: r.tier, minIlvl: r.tier_min_ilvl, line: r.line === '-' ? null : r.line, periodMult: r.period_mult,
    });
    // 무기 죄종 계열표 [2026-09-11 · R78 · 계열표 2026-10-05 · R206 · item_design §1 「무기 옵션 — 죄종 계열」] — 무기는 베이스 옵션 1 + 메인 줄 + 랜덤 줄을 받고 `affix.csv` 를 안 쓴다.
    //   `option` = 계열 안의 옵션 번호(1 · 2 · 3 — 같은 번호의 행 여럿은 변형) · `applies_to` = `all` · damage_kind · 직업 id — 검증은 `item.js` 가 로드 시 한다. ⚠ 행 순서가 결정론 계약이다
    D.weaponSinOptions = weaponSinOptionRow.map(r => ({ sin: r.sin, option: r.option, appliesTo: r.applies_to, stat: r.stat, scale: r.scale, min: r.min, max: r.max }));
    D.skillRows = skillRow;
    D.skillEffectRows = skillEffectRow;
    D.skillStatusRows = skillStatusRow;
    D.skillTagRows = skillTagRow;
    D.masteryNodes = masteryNode;
    D.tacticCards = tacticCard;      // 작전 카드 11장 — 검증은 game_logic/tactic.js (2026-11-25 · R586)
    D.tacticOptions = tacticOption;
    // 의뢰 — **유형 둘은 확정 기획**(GAME_DESIGN §9 09-07 「의뢰는 목표형」)이고, 카드는 틀(commission) · 등급(commission_grade) ·
    // 대상을 굴려 만든다(GAME_DESIGN §9 09-24 · R153 — ~~게시판 행 = CSV 행~~ 폐기). 수치는 ⚠제안.
    // ⚠ 09-07 전면 개정 — ~~4종(사냥·파견·약탈·보호)~~ 은 「전장을 여는 의뢰」를 전제한 모델이라 통째로 폐기됐다.
    //   의뢰는 열리지 않고 **받아 두는 목표**라 남는 축은 「어디에 얹히는가」 하나(`ridesOn`)이고,
    //   ~~`form`(세는 형/가는 형)~~ · ~~`channel`(실시간/오프라인)~~ 은 가는 형이 사라져 축 자체가 소멸했다.
    //   약탈·보호는 의뢰가 아니라 **탐험의 종류**로 이관됐다 (base_expedition_design §1-3 · §3-1 · DEV_PLAN R45)
    // 화면이 종류로 배지·「어떻게 도는가」를 고르므로 kind 를 id 로 색인한다 (SCREEN_DESIGN §14)
    // 영웅 등급 — **굴림 파라미터와 화면 표기를 한 표가 든다** (신설 2026-09-08 · R48).
    // ~~`ui/mock.js:HERO_TIER`~~ 를 대체한다 — 이름·색이 mock 에 있고 대역이 CSV 에 있으면 SSOT 가 둘로 갈린다.
    // 행 순서가 곧 굴림 순서라 정렬하지 않는다 (INTERFACE §5-2)
    D.heroTiers = heroTierRow.map(r => ({
        id: r.tier_id, weight: r.weight, totalMin: r.attr_total_min, totalMax: r.attr_total_max,
        attrSd: r.attr_sd,   // 칸마다 굴림의 폭 — 유니크는 `-`(hero.js 가 굴리는 첫 등급의 폭을 빌린다 · 2026-10-22 · R308)
        color: r.color_hex, ko: r.name_kr, en: r.name_en, zh: r.name_zh, desc: { ko: r.desc_kr, en: r.desc_en, zh: r.desc_zh },
    }));
    D.commissionKinds = indexBy(commissionKind.map(r => ({
        id: r.kind_id, ridesOn: r.rides_on,
        ko: r.name_kr, en: r.name_en, zh: r.name_zh, how: { ko: r.how_kr, en: r.how_en, zh: r.how_zh },
    })), 'id');
    // 틀 · 등급 · 종족은 원시 행 그대로 — 카드는 game_logic 이 굴려 세이브에 박는다(R153). 화면은 카드의 `axis`·`ref` 로 문구를 조립하고
    //   등급 · 종족 이름은 `SYS.commission.grades` · `races` 에서 읽는다(검증을 지난 정규화 표 — 두 번 풀지 않는다)
    D.commissionKindRows = commissionKind;
    D.commissionRows = commissionRow;
    D.commissionGradeRows = commissionGradeRow;
    D.commissionFameRows = commissionLevelRow;   // 의뢰 레벨 표 (R592)
    D.monsterTypeRows = monsterTypeRow;
    D.mainMissionRows = mainMissionRow;   // 메인미션 — 행 순서 = 줄 순서 · 검증 · 판정은 state.js (2026-11-17 · R524 · main_mission_design.md)
    D.stageTacticRows = stageTacticRow;
    // 연구소 「자원」 줄의 재료 셋 — 행 순서 그대로. `post` = 그 재료를 내는 지점 id(`lab_node.csv` 의 res 줄) ·
    //   재료에 단계가 없다 — 뒤로 갈수록 필요 수량이 는다 (2026-10-25 · R356 · base_expedition_design §2-1 · 검증은 state.js)
    D.labMaterials = labMaterialRow.map(r => ({ post: r.post, id: r.material_id, ko: r.name_kr, en: r.name_en, zh: r.name_zh, yieldPerHour: r.yield_per_hour }));
    // 위 단계 재료와 그 합성 — 행 순서 그대로(= 화면 순서). 연구소 재료 셋이 하급이고 `from` 사슬이 줄 · 단계를 정한다 — 검증은 state.js (2026-10-27 · R359 · item_design §5-2)
    D.materialSynth = materialSynthRow.map(r => ({ id: r.material_id, from: r.from_id, need: r.need, gold: r.gold, ko: r.name_kr, en: r.name_en, zh: r.name_zh }));
    // 연구소 지점 — 행 순서 그대로(같은 줄 안은 `ord` 가 화면 순서). 무엇을 미는가는 지점 id 가 정한다 — 검증은 state.js (2026-10-21 · R298 · INTERFACE §5-3)
    D.labNodes = labNodeRow.map(r => ({
        line: r.line, node: r.node, ord: r.ord, unlockRank: r.unlock_rank, max: r.max_lv, base: r.base, perLv: r.per_lv,
        costGold: r.cost_gold, costMatHours: r.cost_mat_hours, costGrowth: r.cost_growth,
        researchMin: r.research_min, researchGrowth: r.research_growth,
    }));
    // 연구소 칸 — 행 순서 그대로(= 화면 순서 · 행 안은 `ord`). 무엇을 하는가는 `kind` 가 정한다 — 검증은 state.js (2026-11-30 · R615 · PLAN_lab_seats §2 · INTERFACE §5-3)
    D.labSeats = labSeatRow.map(r => ({ seat: r.seat, group: r.group, line: r.line, ord: r.ord, kind: r.kind }));
    // 연구소 칸 레벨 표 — 레벨 n 한 칸에 드는 초 · 행 순서 = 레벨순 · 검증은 state.js (2026-12-02 · R626 · PLAN_lab_seat_levels D2)
    D.labSeatLevels = labSeatLevelRow.map(r => ({ level: r.level, sec: r.sec }));
    // 제작 레시피 — 부위마다 골드 · 부위 재료(줄의 뿌리 id) · 가루 · 분해가 내는 재료(item_design §5-1 · §5-3 · 2026-10-29 · R373 — ~~철광 · 목재 둘 다~~). 먹고 내는 단계는 지금 최하급
    //   골드 · 개수 열은 걷었다(2026-11-24 · R574 — 제작 비용은 연구소 대장간 줄이 분해량 · 상단 기준가로 센다 · state.js)
    D.makeRecipes = Object.fromEntries(makeRecipeRow.map(r => [r.part, { mat: r.mat, salvageMat: r.salvage_mat }]));
    // 물약 단계 — 행 순서 그대로(굴림이 없어 순서가 결정론 계약은 아니다). 검증은 state.js 가 로드 시 한다 (battle_design §7-1 · item_design §7-4 · R103)
    // 신단 [2026-09-29 · base_expedition_design §1-2] — `shrine_id` 로 묶는다(한 신단이 효과 여러 줄 · 탐욕) · 첫 줄 순서가 뽑기 순서다. 검증은 game_logic/state.js
    D.shrines = [];
    for (const r of shrineRow) {
        let s = D.shrines.find(x => x.id === r.shrine_id);
        if (!s) D.shrines.push(s = { id: r.shrine_id, sin: r.sin, ko: r.name_kr, en: r.name_en, zh: r.name_zh, fx: {} });
        s.fx[r.stat] = (s.fx[r.stat] ?? 0) + r.value;
    }
    D.potions = potionRow.map(r => ({
        id: r.potion_id, kind: r.kind, tier: r.tier, ko: r.name_kr, en: r.name_en, zh: r.name_zh,
        heal: r.heal, craftGold: r.craft_gold, craftHerb: r.craft_herb ?? 0, startOwned: r.start_owned,   // craftHerb = 제작에 드는 최하급 약초(2026-10-29 · R373)
        shopGold: typeof r.shop_gold === 'number' ? r.shop_gold : null,   // 기본상단 가격 — `-` = 안 판다 (2026-09-28 · base_expedition §2-6)   // startOwned = 시작 개수(R124 · 2026-09-21 — 전엔 0/1) · ~~craftable~~ 은 2026-09-22 삭제 — 단계는 대장간 랭크가 연다(R137)
    }));
    // 장비 — 한 표가 둘을 먹인다. 드롭·접사·필터는 **부위**(slots), 페이퍼돌·equipped 는 **위치**(equipSlots).
    // ⚠ slots 순서가 rollDrop 의 부위 굴림에 직결된다 — part_order 가 그 순서다
    D.equipSlots = equipSlotRow.slice().sort((a, b) => a.slot_order - b.slot_order)
        .map(r => ({ id: r.equip_slot_id, part: r.part }));
    D.slots = equipSlotRow.filter(r => r.part_order !== '-').sort((a, b) => a.part_order - b.part_order)
        .map(r => ({ id: r.part, ko: r.name_kr, en: r.name_en, zh: r.name_zh, icon: r.icon }));
    // 직업 — CSV 컬럼은 `release`(스테이지와 충돌하지 않는 이름), game_logic 이 읽는 필드는 `stage` 그대로
    D.classes = classRow.map(r => ({
        id: r.class_id, keyAttr: r.key_attr, ko: r.name_kr, en: r.name_en, zh: r.name_zh,
        // 보조 능력치 — `-` 면 null (2026-10-22 · R308) · 메인(`keyAttr`)과 함께 능력치 굴림에서는 안 읽는다 (2026-11-17 R529)
        subAttr: r.sub_attr && r.sub_attr !== '-' ? r.sub_attr : null,
        // 능력치 굴림의 직업 7칸 비율 — `ratio_<능력치 id>` 칸을 모은다 · 빠지거나 0 이하면 hero.js 가 생성 때 던진다 (2026-11-17 R529 · hero_design §4-3)
        attrRatio: Object.fromEntries(Object.keys(r).filter(k => k.startsWith('ratio_')).map(k => [k.slice('ratio_'.length), Number(r[k])])),
        role: { ko: r.role_kr, en: r.role_en, zh: r.role_zh }, stage: r.release, color: r.color_hex || null,
        // 싸움에서 하는 일 한 문장 — 새 게임 카드 연장 칸의 직업 줄 (2026-10-16 · app.js:startLines)
        roleText: { ko: r.role_text_kr, en: r.role_text_en, zh: r.role_text_zh },
        // 레벨 1 최대 HP — 빈 칸(확장 직업)이면 null 이고 hero.js 가 `balance.csv:hero_hp_base` 로 떨어진다 (2026-10-02)
        hpBase: r.hp_base === '' || r.hp_base == null ? null : Number(r.hp_base),
        // 새 게임 첫 진형에서 서는 열 — `front` | `back` (2026-10-21 · hero.startRankOf)
        startRow: r.start_row || null,
    }));
    // 죄종 → 능력치 한 칸 — 능력치 굴림의 죄종 비율 (2026-10-22 · R308) · 빠진 죄종 · 어휘 밖 id 는 hero.js 가 생성 때 던진다
    D.sinAttrs = Object.fromEntries(sinAttrRow.map(r => [r.sin_id, r.attr_id]));
    // ~~죄종 → 능력치 전술 짝(`tactic_attr_id`)~~ — 2026-11-25 걷었다(R586 — 파티 전술 3랭크 조건이 사라졌다)
    // 아이템 베이스 — 부위별 풀. **무기는 없다**(무기의 베이스는 무기군 자체 = weapon_group.csv)
    D.itemBases = {};
    //   갑옷은 `group`(갑옷군)과 `tierMin`(티어가 열리는 ilvl)을 같이 든다 — 나머지 부위는 group 이 null (2026-09-16 · R107)
    //   `id` 는 개체가 어느 베이스인지 박는 축이다 — 드롭이 `item.baseId` 로 들고 화면 그림도 이 id 를 본다 (2026-09-17 · INTERFACE 「item 객체」)
    for (const r of itemBaseRow) (D.itemBases[r.slot] ??= []).push({
        id: r.base_id, ko: r.name_kr, en: r.name_en, zh: r.name_zh, group: r.group || null, tierMin: Number(r.tier_min_ilvl) || 1,
    });
    D.heroNamePool = heroNameRow.map(r => ({ cls: r.class_id, ko: r.name_kr, en: r.name_en, zh: r.name_zh }));
    D.heroTraitPool = heroTraitRow.map(r => ({ ko: r.name_kr, en: r.name_en, zh: r.name_zh }));
    // 탐험 표 등급 · 폐허 이벤트 — 원시 행 그대로 넘긴다. 무결성 검증은 state.js 가 로드 시 한다 (2026-11-26 · R590 · ~~탐험 진행 문구 explore_story~~ 걷음)
    D.exploreGrades = exploreGradeRow;
    D.exploreRuinsEvents = exploreRuinsEventRow;
    D.visitStories = visitStoryRow;
    // 유니크 영웅 후보 풀 — 원시 행 그대로. ⚠임시(hero_design §1) — 개체 테이블이 없어 아직 아무도 안 읽는다.
    // status(confirmed/proposed)로 실제 채택 여부를 가른다. 2026-09-10 논의 자료 — commission.csv 와 같은 자리채움
    D.heroUniqueCandidates = heroUniqueCandidateRow;
    // 진형 — 적의 자리(`monster.csv:role` → rank)와 파티 템플릿의 정원. 둘 다 규칙이라 CSV 가 SSOT 다
    //   (2026-09-09 진형 확정 — 종전엔 `ui/battle.js:ENEMY_BACK_ROLES` 와 `app.js:FORM_TPLS` 에 박혀 있었다)
    D.monsterRoles = Object.fromEntries(monsterRoleRow.map(r => [r.role, { rank: r.rank, ko: r.name_kr, en: r.name_en, zh: r.name_zh }]));
    D.formationTemplates = Object.fromEntries(formationTplRow.map(r =>
        [r.tpl_id, { front: r.front, back: r.back, ko: r.name_kr, en: r.name_en, zh: r.name_zh }]));
    // ⚠ **행 순서는 따로 들고 간다** — `Object.keys` 는 `'3'` 같은 정수형 키를 맨 앞으로 끌어올려서
    //   CSV 의 첫 행(기본값)을 못 줄 수 있다. 「첫 행이 기본값」은 표가 정하는 규칙이라 배열로 보존한다
    D.formationTplOrder = formationTplRow.map(r => r.tpl_id);
    // 건설 — 원시 행 그대로(수색 이야기와 같은 취급). 여기서 가공하면 구조가 두 곳에 생긴다 (R137)
    D.buildingRows = buildingRow;
    D.buildingRankRows = buildingRankRow;
    D.buildingEffectRows = buildingEffectRow;
    // 전직 갈래 — 직업마다 셋(`advance.csv` · skill_design §4-1 · R16). 원시 행 그대로 — 검증은 state.js 가 로드 시 한다
    D.advanceRows = advanceRow;
    // 전직 가지 — 전직 스킬마다 ② · ③ · ④ 설명(`advance_node.csv` · 2026-10-06 · R216). 원시 행 그대로 — 검증은 state.js 가 로드 시 한다
    D.advanceNodeRows = advanceNodeRow;
    // 전직 공통 줄 — 갈래마다 칸 셋(`advance_common.csv` · 2026-11-13 · R471). 원시 행 그대로 — 검증은 skill.js 가 로드 시 한다
    D.advanceCommonRows = advanceCommonRow;
    // 레벨 표 — 레벨마다 필요 XP · 같은 레벨 몬스터 처치 XP (2026-09-28 · PLAN_early_progression D1 · D2). 레벨순 · 검증은 hero.js · battle.js 가 생성 때 한다
    D.levelXp = levelXpRow.slice().sort((a, b) => a.level - b.level).map(r => ({ level: r.level, xpNeed: r.xp_need, monsterXp: r.monster_xp }));
    // 도박장 표 넷 — 원시 행 그대로 (검증 · 굴림은 game_logic/gamble.js · R149)
    D.slotSymbolRows = slotSymbolRow;
    D.slotCoinRows = slotCoinRow;
    D.slotLineRows = slotLineRow;
    D.slotStakeRows = slotStakeRow;
    // 강화 성공 확률 — 단계마다 한 줄 (2026-10-14 · R253 · item_design §7-2). 원시 행 그대로 — 검증은 item.js 가 생성 때 한다
    D.upgradeChanceRows = upgradeChanceRow;
    // 손질 — 셋(달구기 · 덧대기 · 담금질) × 재료 단계의 몫 (2026-11-15 · R505 · item_design §7-2). 검증은 state.js 가 생성 때 한다
    D.temperActions = temperActionRow.map(r => ({ action: r.action, effect: r.effect, mat: r.mat, tier: r.tier, value: r.value }));
    // 탐험 지점 — 장 × 지점마다 이름 · 두 줄 이야기 (2026-10-09 · ADR-0563). 표시 문자열뿐이라 game_logic 에 안 넘긴다 — 빈 칸 · 줄 수는 단정이 잡는다
    //   이야기의 줄바꿈은 셀 안의 `\n` 두 글자다(스테이지 이야기와 같은 규약 — `storyLines`)
    D.exploreSpots = Object.fromEntries(exploreSpotRow.map(r => [`${r.chapter}:${r.spot}`, {
        chapter: r.chapter, spot: r.spot, name: { ko: r.name_kr, en: r.name_en, zh: r.name_zh }, story: { ko: storyLines(r.story_kr), en: storyLines(r.story_en), zh: storyLines(r.story_zh) },
    }]));

    SYS = buildSystems(D, { openAll: adminOn });
    return D;
}

/* ── 표시 헬퍼 — 이름·얼굴·배경은 CSV 가 SSOT 다. 자산 경로만 mock 에 남는다 ── */

/** {ko, en} 이름 쌍을 돌려준다 — 화면은 i18n.L() 로 푼다. 이니셜도 L() 결과의 첫 글자를 쓴다 */
export const monsterName = id => {
    const r = D.monsters?.[id];
    return r ? { ko: r.monster_name_kr, en: r.monster_name_en, zh: r.monster_name_zh } : { ko: '???', en: '???' };
};
/** 얼굴 이미지가 있는 몬스터만 경로를 돌려준다 (monster.csv:face).
 *  **정예는 제 초상을 가질 수 있다** [2026-09-17] — `monster.csv:face_elite` 가 1 이면 `<idx>_elite.webp`,
 *  아니면 기본 `<idx>.webp` 로 떨어진다. 선택한 스타일에 정예 그림이 없으면
 *  같은 스타일의 일반형을 쓴다. 다른 스타일의 그림을 대신 쓰지는 않는다. */
export const monsterFace = (id, grade = 'normal') => {
    const r = D.monsters?.[id];
    if (!r?.face) return null;
    if (grade === 'elite' && r.face_elite) {
        const elite = M.facePath(`monster/${id}_elite.webp`);
        if (elite) return elite;
    }
    return M.facePath(`monster/${id}.webp`);
};
/** 몬스터 id 앞자리 = 챕터 (1101 → 1챕터) */
export const monsterSin = id => D.chapters?.[Math.floor(id / 1000)]?.sin ?? 'wrath';
/** 챕터 행 — {id, sin, name:{ko,en}} */
export const chapterOf = ch => D.chapters?.[ch] ?? null;
/** 장소 키 — (chapter, stage_num). 칸 I · II · III 이 한 장소를 나눠 가진다 (2026-09-29 · PLAN_stage_segments D1) */
export const placeKey = row => `${row.chapter}-${row.stage_num}`;
/** 그 칸이 든 장소의 칸 행들 — 칸 순 */
export const placeCells = row => D.placeCells?.[placeKey(row)] ?? [row];
/** 장소 이름 — stage.csv 의 _kr/_en 쌍 그대로 (로마 숫자 없이 — 도감 · 목록의 장소 줄) */
export const placeName = row => ({ ko: row.stage_name_kr, en: row.stage_name_en ?? row.stage_name_kr, zh: row.stage_name_zh });
/** 스테이지(칸) 이름 — 장소 이름 뒤 **로마 숫자**, 칸이 둘 이상인 장소만: 「파멸의 진영 II」 · 챕터보스 칸은 이름 그대로 (2026-09-29 · PLAN_stage_segments D9) */
export const stageName = row => {
    const p = placeName(row);
    if (placeCells(row).length < 2) return p;
    const n = M.roman(row.cell);
    return { ko: `${p.ko} ${n}`, en: `${p.en} ${n}`, zh: p.zh ? `${p.zh} ${n}` : '' };
};
/** 스테이지 이야기 — stage.csv 의 story_kr/story_en 쌍 (출정 창 「이야기」 칸 · SCREEN_DESIGN §4-1 · ADR-0105). 영어가 비면 한국어.
 *  줄바꿈은 셀 안의 `\n` 두 글자다(CSV 는 한 행이 한 줄이다) — 여기서 실제 줄바꿈으로 바꾸고 `.dw-story-text` 의 pre-line 이 편다 */
const storyLines = s => String(s ?? '').replace(/\\n/g, '\n');
export const stageStory = row => ({ ko: storyLines(row.story_kr), en: storyLines(row.story_en || row.story_kr), zh: storyLines(row.story_zh) });
/** 몬스터 이야기 — monster.csv 의 story_kr/story_en 쌍 (도감 몬스터 툴팁 · SCREEN_DESIGN §9 · ADR-0206). 규칙은 `stageStory` 와 같다 —
 *  영어가 비면 한국어. 이야기가 없는 몬스터는 둘 다 빈 문자열이다(화면이 `—` 로 받는다).
 *  이름은 `{m:<idx>}` 자리표시자라 부르는 쪽이 `fillStory` 로 푼다 — 파티 문맥이 없어 `{leader}` 는 쓰지 않는다 */
export const monsterStory = id => {
    const r = D.monsters?.[id];
    return r ? stageStory(r) : { ko: '', en: '' };
};

/* ── 이야기 자리표시자 [2026-09-15 사용자 지시 · SCREEN_DESIGN §4-1] ──
   이름을 글에 박지 않는다 — 보스 이름의 SSOT 는 monster.csv, 영웅 이름은 세이브다.
   `{m:<monster_idx>}` = 그 몬스터 이름 · `{leader}` = 파티 리더(첫 슬롯) 이름.
   `{m:1150|이/가}` 처럼 조사 쌍(받침 있을 때/없을 때)을 붙이면 앞말 받침을 보고 고른다 — `으로/로` 는 ㄹ 받침이면 `로`.
   한국어는 이름을 「」로 감싼다. 리더가 없으면(빈 파티) 대체 문구를 괄호 없이 넣는다 */
export const STORY_TOKEN = /\{(?:m:(\d+)|(leader))(?:\|([^{}|/]+)\/([^{}|/]+))?\}/g;

/** 조사 쌍에서 앞말 받침에 맞는 쪽 — 끝 글자가 한글 음절이 아니면 받침 없음으로 친다 */
export const pickJosa = (word, withJong, withoutJong) => {
    const c = String(word).trim().slice(-1).charCodeAt(0);
    const jong = c >= 0xAC00 && c <= 0xD7A3 ? (c - 0xAC00) % 28 : 0;
    if (jong === 0) return withoutJong;
    return withJong === '으로' && jong === 8 ? withoutJong : withJong;   // ㄹ 받침(8)은 「로」
};

/** 이야기 글의 자리표시자를 푼다 — `leader` 는 {ko, en} 이름 쌍(없으면 null) · `fallback` 은 현재 언어로 풀린 대체 문구 */
export function fillStory(text, lang, { leader = null, fallback = '' } = {}) {
    return String(text).replace(STORY_TOKEN, (tok, idx, isLeader, withJong, withoutJong) => {
        let name;
        let bracket = lang === 'ko';
        // 간체 칸이 비면 영어 이름(i18n.js `L` 과 같은 규칙 · LOCALIZATION_ZH D4)
        const inLang = value => dataText(value, lang);
        if (isLeader) {
            if (leader) name = inLang(leader);
            else { name = fallback; bracket = false; }
        } else if (D.monsters?.[idx]) {
            name = inLang(monsterName(idx));
        } else return tok;                                  // 없는 번호는 그대로 드러낸다 — 단정이 잡는다
        const shown = bracket ? `「${name}」` : name;
        return withJong ? shown + pickJosa(name, withJong, withoutJong) : shown;
    });
}
/** 스테이지 배경 — `stage.csv:bg` 가 **자리를 연다**. ⚠ 그것은 스타일 폴더의 재고가 아니다 —
 *  고른 스타일에 그림이 없으면 404 가 한 번 나고 CSS 그라디언트가 보인다. 경로 조립은 mock(`bgDir`) */
//   그림은 **장소의 것**이다 — 파일 이름이 장소 번호(`chapter × 100 + stage_num` — 옛 스테이지 번호)라 칸 I · II · III 이 같은 그림을 쓴다 (2026-09-29)
export const stageBgOf = id => {
    const s = D.stages?.[id];
    return s?.bg ? M.stageBg(s.chapter * 100 + s.stage_num) : null;
};
/** 도감 스테이지 목록 — stage.csv + monster.csv 에서 만든다: 일반몹(idx 순) + 보스 1. 챕터보스 스테이지는 **보스 하나뿐**이다(2026-09-11). 표시 라벨(계열·완성 보상)은 렌더러가 mock 에서 붙인다.
 *  **장소 하나에 한 줄** — 칸 I · II · III 은 몬스터가 같다(2026-09-29 · PLAN_stage_segments D3). `id` 는 장소의 첫 칸 · 이름은 로마 숫자 없이 */
export const codexStages = () => (D.places ?? []).map(({ cells: [s] }) => {
    const normals = Object.values(D.monsters ?? {})
        .filter(m => m.chapter === s.chapter && m.stage_num === s.stage_num && m.spawn_grade === 'normal')
        .sort((a, b) => a.monster_idx - b.monster_idx)
        .map(m => ({ id: m.monster_idx }));
    return { id: s.stage_id, chapter: s.chapter, num: s.stage_num, name: placeName(s), monsters: [...normals, { id: s.boss_monster_idx, boss: true }] };
});
/** 도감 `???` 자리(VI)의 입주자 — `monster.csv` 에 그 번호로 적힌 몬스터(idx 순). 그 번호의 스테이지는 없어 **전투에 안 나온다** (ADR-0361 · 1장 = 둘라한) */
export const codexSlotMonsters = (chapter, num) => Object.values(D.monsters ?? {})
    .filter(m => m.chapter === chapter && m.stage_num === num)
    .sort((a, b) => a.monster_idx - b.monster_idx)
    .map(m => ({ id: m.monster_idx, boss: m.spawn_grade !== 'normal' }));
/**
 * 액티브 한 줄 — 이름 · 표기 쿨 · 아이콘 · 설명이 **전부 `skill.csv`** 다 (2026-09-01 mock 표시 사전 폐지).
 * 관전 카드 · 스킬 칸 · 툴팁이 같은 한 곳에서 읽는다 (SCREEN_DESIGN §4-2).
 * 없는 id 는 빈 칸이 아니라 기본 글리프로 — 스킬이 늘어도 화면이 비지 않는다.
 */
export const skillInfo = id => {
    const r = (D.skillRows ?? []).find(x => x.skill_id === id);
    // 정예 강화가 낸 피해 · 창(`elite:<원소>` · R528) — 스킬이 아니다 · 이름 = 그 강화의 긴 이름(「화염 강화」 — 누적 판 · 로그 · 영웅의 창 칩이 같은 이름을 읽는다)
    const en = r ? null : M.enchantOfSrc(id);
    return {
        id,
        name: r ? { ko: r.name_kr, en: r.name_en, zh: r.name_zh } : en ? { ...en.full } : { ko: id, en: id },
        cd: r ? Number(r.cool_sec) : 0,
        icon: r?.icon ?? '✦',
        desc: r ? { ko: r.desc_kr, en: r.desc_en, zh: r.desc_zh } : null,
    };
};
/** 스킬 그림 오른쪽 아래 `Lv.n` 을 다나 — `lv` 를 든 칸만 · **전직 스킬(`skill.csv:owner_kind=advance`)은 레벨이 없어 어느 칸에서도 안 단다**
 *  (2026-11-15 사용자 지시 · SCREEN_DESIGN §2 「스킬 그림」 · ADR-1190). 출처가 아니라 정의로 가른다 — 관전 · 몬스터 칸은 출처를 안 든다 */
export const skillShowsLv = s => Number.isFinite(s?.lv) && SYS?.skill?.defs?.[s.id]?.ownerKind !== 'advance';

/** 신단 한 줄 — 이름 · 효과가 **전부 `shrine.csv`** 다 · 그림 = `assets/art/shrines/<id>.webp`. 없는 id 는 null (2026-09-29) */
export const shrineInfo = id => {
    const s = (D.shrines ?? []).find(x => x.id === id);
    return s ? { id: s.id, sin: s.sin, name: { ko: s.ko, en: s.en, zh: s.zh }, fx: { ...s.fx }, img: `./assets/art/shrines/${s.id}.webp` } : null;
};

/** 물약 한 줄 — 이름 · 회복량 · 단계가 **전부 `potion.csv`** 다 (R103). 없는 id 는 null — 표에서 사라진 물약이 세이브에 남을 수 있다 */
export const potionInfo = id => {
    const p = (D.potions ?? []).find(x => x.id === id);
    return p ? { id, name: { ko: p.ko, en: p.en, zh: p.zh }, heal: p.heal, tier: p.tier, kind: p.kind } : null;
};

/**
 * 스킬 태그 표시 이름 — `skill_tag.csv:name_kr/name_en` 이 SSOT 다 (skill_design §11).
 * 읽는 곳 — 스킬 설명창의 태그 칩(`tip.js:skillTipCard`). 없는 id 는 id 를 그대로 보여 준다(빈 문장 방지).
 */
export const skillTagName = id => {
    const r = (D.skillTagRows ?? []).find(x => x.tag_id === id);
    return r ? { ko: r.name_kr, en: r.name_en, zh: r.name_zh } : { ko: id, en: id };
};

/**
 * 정예 이름 조립 — ko "분노의 스켈레톤 기사" / en "Wrathful Skeleton Knight".
 * **조립 규칙 자체는 `game_logic/naming.js`** (이식 대상) — 여기는 몬스터 id → 이름 조회만 맡는다
 * (`D.monsters` 는 브라우저가 fetch 한 것이라 game_logic 이 볼 수 없다).
 */
export const eliteName = (sin, baseId) => NAMING.eliteName(sin, monsterName(baseId));

/**
 * 작전 카드 시스템이 balance.csv 에서 받는 값 — 조립(`buildSystems`)과 단정(`dev/test.js` 의 임의 표 시스템)이 같이 쓴다 [2026-11-25 · R586 · INTERFACE §2-9].
 *   등급 다섯(`tactic.GRADES` 순)마다 드랍 카드 가중치 · 장착 줄 가중치 · 줄 범위 [lo, hi] · 분해 조각 + 리더 곡선 · 죄종 점수 · 줄 수 · 인챈트 · 드랍 확률. 값 검증은 tactic.js
 */
export function tacticBalance(B) {
    const byGrade = key => Object.fromEntries(['common', 'magic', 'rare', 'epic', 'legendary'].map(g => [g, B[`${key}${g}`]]));
    return {
        gearPct: B.tactic_sin_gear_pct,
        heroScore: B.tactic_sin_hero_score,      // 영웅 하나가 제 죄종에 더하는 점수 (§6-3 · R563)
        // 리더 보너스 — 리더 통솔이 옵션 줄 값에 곱하는 곡선 (tactic_card_design §6-2 · 2026-10-24 · R340)
        leader: { pivot: B.attr_dmg_pivot, min: B.hero_attr_min, max: B.hero_attr_max, multMin: B.tactic_leader_mult_min, multMax: B.tactic_leader_mult_max },
        cardWeights: byGrade('tactic_card_weight_'),     // 드랍 카드 등급 (§3-2)
        lineWeights: byGrade('tactic_line_weight_'),     // 장착 때 줄 등급 — 카드 등급 이하만 (§5-1)
        lineRange: Object.fromEntries(Object.entries(byGrade('tactic_line_lo_')).map(([g, lo]) => [g, [lo, B[`tactic_line_hi_${g}`]]])),
        lineCount: B.tactic_line_count,
        slotCount: B.tactic_slot_count,                  // 칸 수 — 칸 번호 1 ~ n · 갈래 없음 (2026-11-27 · PLAN_tactic_tags D1)
        // 인챈트 — 등급마다 오를 확률(레전더리 빼고 넷) · 내릴 확률 하나 · 카드 등급마다 골드 (§5-3 · R607 · R611)
        enchant: { up: Object.fromEntries(['common', 'magic', 'rare', 'epic'].map(g => [g, B[`tactic_enchant_up_${g}`]])), down: B.tactic_enchant_down_pct, gold: byGrade('tactic_enchant_gold_') },
        synth: { max: B.tactic_synth_max, ratio: B.tactic_synth_ratio },   // 합성 — 넣는 새 카드 수 상한 · 등급 점수 배수 (§3-4 · R611)
        drop: { elite: B.tactic_drop_elite_pct, boss: B.tactic_drop_boss_pct },   // 정예 · 스테이지보스 한 마리의 드랍 확률 (§3-2)
    };
}

/**
 * 시스템 조립 — 테스트 페이지도 같은 조립을 쓴다 (데이터만 바꿔 끼울 수 있다)
 * `dev.openAll` — 관리자 모드 스위치 `() → bool`(개발 장치 · SCREEN_DESIGN §10-3). 게임만 넘기고 테스트는 안 넘긴다(늘 꺼짐)
 * `dev.seedOf` — 굴림 시드 공급자 `(state, salt, no) → uint32`(INTERFACE §5-1 「시드 공급자」 · R580). 온라인 모드 서버만 넘긴다 — 게임 · 테스트 조립은 안 넘긴다(세이브 시드 식)
 */
export function buildSystems(d, dev = {}) {
    const sins = Object.keys(M.SINS);
    // 아이템 이름 조립기 — 죄종 표시명(mock) + 죄종 단어(`sin_word.csv`). 정예 이름(`NAMING`)과 규칙은 같은 모듈이다 (2026-09-19)
    const naming = createNaming({ sins: M.SINS, sinWords: d.sinWords ?? {} });
    // 스킬은 정의만 든다(무상태) — 실행은 battle, 배정은 state 가 partyUnits 를 만들 때 부른다.
    // **hero 보다 먼저** 만든다: 영웅이 생성 시 고유 스킬을 굴리려면 후보 id 목록이 먼저 있어야 한다
    // attributes — 스케일링 슬롯 attr 의 어휘(hero_attribute.csv). 로드 검증이 오타를 잡는다 (skill_design §13-1 · 2026-09-10 R72)
    // 스킬 표는 셋이다 — 스킬 · 하는 일 · 걸린 효과 (2026-09-22 · R136 · INTERFACE §2-8)
    const skill = createSkillSystem({
        balance: d.balance, rows: d.skillRows ?? [], effectRows: d.skillEffectRows ?? [], statusRows: d.skillStatusRows ?? [],
        tagRows: d.skillTagRows ?? [], attributes: d.heroAttributes ?? [],
        advances: d.advanceRows ?? [],   // 전직 갈래 → 직업 — 전직 스킬의 무기 판정 (2026-10-03 · R204 · skill_design §2-2)
        // 전직 트리 — 스킬 줄(`advance_node.csv`) · 공통 줄(`advance_common.csv`) (2026-11-13 · R471 · INTERFACE §2-8 「전직 트리」)
        advanceNodes: d.advanceNodeRows ?? [], advanceCommon: d.advanceCommonRows ?? [],
    });
    /**
     * 직업 풀 `{classId: [skillId...]}` — **1스킬 = 1직업** (skill_design §12-1 확정 2026-09-08).
     * 고유 굴림(hero)과 보스 셋째 칸(battle)이 **같은 표**를 본다 — ~~무기 개체 굴림(item)~~ 은 2026-09-29 R179 로 걷혔다(무기가 스킬을 안 담는다).
     * ⚠ 행 순서가 결정론 계약이다 — 풀에서 빼거나 넣으면 같은 시드가 다른 고유를 낸다 (INTERFACE §5-2)
     */
    const classSkills = Object.fromEntries((d.classes ?? []).map(c =>
        [c.id, skill.list.filter(sk => sk.innatePool && sk.ownerKind === 'job' && sk.ownerId === c.id).map(sk => sk.id)]));
    // 직업 풀 중 **1티어**(`skill.csv:tier = 1`)인 것 · **첫 파티의 고유**를 여기서 굴린다 [2026-10-16 · R271 · hero_design §1 —
    //   ~~직업 기본기 `starter_pool = 1`(딜 · 힐)~~ 2026-09-29 R179 대체] · 소환(불러내기)은 직업 풀 밖이라 저절로 빠진다 · 행 순서가 결정론 계약
    const starterSkills = Object.fromEntries(Object.entries(classSkills).map(([c, ids]) =>
        [c, ids.filter(id => skill.defs[id].tier === 1)]));
    const hero = createHeroSystem({
        balance: d.balance, stats: d.heroAttributes, sins, classes: d.classes, weaponGroups: d.weaponGroups, armorGroups: d.armorGroups,
        ringBaseOptions: d.ringBaseOptions ?? [],   // 무기군 특성 `skill_tag_value` 가 닿는 태그 = 반지 베이스 「태그 수치 증가」(`*_value` 행)의 태그 (2026-11-11 · R443)
        weaponBases: d.weaponBases,   // 든 무기의 베이스 행 — 계보 공속 배율(`formula.weaponLine` · 2026-11-11 · R445)
        sinAttrs: d.sinAttrs ?? undefined,   // 죄종 → 능력치 한 칸 — 능력치 굴림의 죄종 비율 (sin_attr.csv · 2026-10-22 · R308)
        levelXp: d.levelXp,   // 레벨업 필요 XP 표 (level_xp.csv)
        namePool: d.heroNamePool, traitPool: d.heroTraitPool, masteryNodes: d.masteryNodes ?? [],
        // 초상 장수 — 로직은 그림을 모르고 **직업별 장수 객체만** 받는다. 영웅이 태어날 때 제 직업 풀에서 굴려 세이브에 박는다
        // (2026-09-06 저장형 · 2026-09-07 직업 분류 — 풀이 0장인 직업은 face = null)
        heroFaces: M.HERO_FACES,
        // 등급 표 — **행 순서가 결정론 계약이다** (INTERFACE §5-2). weight 0(유니크)은 굴림에서 빠진다.
        // 등급이 정하는 것은 총합 대역과 굴림의 폭(`attrSd`) 둘뿐이고 상한은 전 영웅 공통이다 · 어느 칸이 크게는 직업 · 죄종(`sinAttrs`)이 정한다 (hero_design §1 · §4-3)
        heroTiers: d.heroTiers,   // 인자 `d` 에서 읽는다 — 전역 `D` 를 읽으면 테스트가 바꿔 끼운 표가 조용히 무시됐다 (2026-09-22 · 부채 #58)
        // 고유 스킬 풀 — **직업별**이다 (skill_design §12-1 규칙 1). hero 는 skill 시스템이 아니라 id 목록을 받는다
        skillPool: classSkills,
        starterPool: starterSkills,   // 첫 파티의 고유 — 직업 풀의 1티어 (2026-10-16 · R271)
        // 전직 공통 줄 — 표는 skill 이 풀었다 · 랭크 → 값도 skill 의 함수(같은 규칙 한 곳 · 2026-11-13 R471)
        advanceCommon: skill.commons, advanceCommonValue: skill.commonValue,
    });
    const item = createItemSystem({
        // ~~elements~~ 는 2026-09-11 R80 으로 주입 목록에서 빠졌다 — 마법 무기 원소 굴림이 사라져 item.js 가 원소 어휘를 안 읽는다
        balance: d.balance, slots: d.slots.map(s => s.id), sins, weaponGroups: d.weaponGroups, armorGroups: d.armorGroups,
        itemBases: d.itemBases, weaponBases: d.weaponBases,
        naming,                                     // 이름 조립기 — 죄종 단어 표까지 든다 (2026-09-19 · ~~composeName 하나~~)
        upgradeChances: d.upgradeChanceRows ?? [],  // 강화 단계마다 성공 확률 (2026-10-14 · R253)
        weaponSinOptions: d.weaponSinOptions ?? [],   // 무기 죄종 계열표 (R78 · 계열표 2026-10-05 R206 — ~~통합옵션 표~~ 퇴역)
        // 발동 옵션의 스킬 풀 재료 — 직업 스킬 전부 · 풀 규칙(1티어 공격 · 버프 · 저주)은 item.js 가 든다 (2026-10-05 · R206 · INTERFACE §2-5) · 행 순서가 결정론 계약
        procSkillDefs: skill.list.filter(sk => sk.ownerKind === 'job').map(sk => ({ id: sk.id, cls: sk.ownerId, tier: sk.tier, tags: sk.tags, target: sk.target, armorPool: sk.armorPool, buffPool: sk.buffPool })),
        armorSinOptions: d.armorSinOptions ?? [],       // 방어구 옵션 표 (2026-09-18 · ~~공통옵션~~ 2026-10-21 R303 퇴역)
        // 장신구 옵션 표와 베이스 — 목걸이는 모든 직업 기본 스킬 후보 · 반지는 태그·효과별 범위(R309·R321)
        accessorySinOptions: d.accessorySinOptions ?? [],
        amuletSkills: skill.list.filter(sk => sk.ownerKind === 'job').map(sk => sk.id), ringBaseOptions: d.ringBaseOptions ?? [],
        // ~~classSkills · starterSkills~~ — 무기가 스킬을 안 담는다 (2026-09-29 · R179 · skill_design §2-1)
    });
    // 전술은 규칙만 든다(무상태) — 가방 · 칸에 무엇이 들었는지는 세이브가 들고 state 가 묻는다
    // 표가 둘이다 — 작전 카드(태그 · 첫 카드 · 규칙 · 수치 — 죄종 없음 · R608) · 옵션 풀(죄종 × 효과 — 표 전체가 풀) · 등급 · 굴림 · 비용은 balance (tactic_card_design §3 · §5 · 2026-11-25 · R586)
    const tactic = createTacticSystem({ cards: d.tacticCards ?? [], options: d.tacticOptions ?? [], sins, ...tacticBalance(d.balance) });
    const places = new Set(Object.values(d.stages).map(s => `${s.chapter}-${s.stage_num}`));
    const stageTactics = new Map(), stagePlaces = new Set();
    for (const { chapter, stage_num, card_id } of d.stageTacticRows ?? []) {
        const place = `${chapter}-${stage_num}`;
        if (!places.has(place)) throw new Error(`stage_tactic.csv: 없는 장소 ${place}`);
        if (stagePlaces.has(place)) throw new Error(`stage_tactic.csv: 장소 ${place}에 카드가 두 번 지정됐다`);
        stagePlaces.add(place);
        if (!tactic.cardById(card_id)) throw new Error(`stage_tactic.csv: 장소 ${place}의 카드 '${card_id}'가 tactic_card.csv에 없다`);
        // 꺼진 카드(`tactic_card.csv:enabled` 0 — 기획 중)는 그 장소에 적 카드를 안 붙인다 (2026-11-30)
        const [rule] = tactic.rulesOf([card_id]);
        if (rule) stageTactics.set(place, rule);
    }
    // 정예 · 보스 라운드의 적 진형 카드 후보 — 켜진 진형 태그 카드의 규칙 · 행 순 (R629 · INTERFACE §2-6)
    const formationCards = tactic.rulesOf(tactic.cards.filter(c => c.tag === 'formation').map(c => c.id));
    const battle = createBattleSystem({
        balance: d.balance, monsters: d.monsters, stages: d.stages, roundSets: d.roundSets, stageTactics, formationCards,
        budgets: d.budgets, grades: d.grades, sins,
        levelXp: d.levelXp,                        // 처치 XP 표 (level_xp.csv:monster_xp)
        // 정예 특성 칸의 풀 (monster_design §6 · R344) — 죄종 칸 = 그 죄종 마스터리 T2 노드(CSV 행 순서 · 2026-11-13 R459 — 죄종 T1 은 일곱 공통이라
        //   그 죄종만의 칸 셋인 T2 를 본다) · 강화(원소 넷 · 2026-11-17 R528 — 옛 능력치 칸) · 방어 칸 = ⚠ mock 이름표 목록
        eliteTraits: {
            sin: Object.fromEntries(sins.map(s => [s, d.masteryNodes.filter(n => n.tree_kind === 'sin' && n.owner_id === s && Number(n.tier) === 2).map(n => n.node_id)])),
            enchant: M.ELITE_TRAIT_ENCHANT.map(x => x.el), /* @include defense */ def: M.ELITE_TRAIT_DEF.map(x => x.dt), /* @end */
        },
        itemSystem: item, skillSystem: skill,
        monsterRoles: d.monsterRoles ?? {},        // 적의 랭크 — 진형 (battle_design §3-1)
        // 종족의 몸 (monster_design §3-1) — 검증은 battle.js 가 생성 때 한다
        races: Object.fromEntries((d.monsterTypeRows ?? []).map(r => [r.type_id, { hp: r.hp_mult, regen: r.regen_mult, dmg: r.dmg_mult, def: r.def_mult, res: r.res_add, noCrush: r.crush_immune === 1, noLeech: r.leech_immune === 1, noFreeze: r.freeze_immune === 1 }])),
        // 몬스터도 영웅과 같은 경로로 전투 능력치를 얻는다 (2026-09-11 R79 · battle_design §8-1 · monster_design §5-1) —
        //   `computeCombat` 을 몬스터에도 부르므로 시스템째 넘긴다. `classSkills` 는 보스의 한 칸 더의 후보 풀(hero 와 같은 표)
        //   이고 `slots` 는 등급의 입는 부위(`spawn_grade.csv:wear_fixed` · `wear_optional`) 어휘 검증용이다 (R245)
        heroSystem: hero, classSkills, slots: d.slots.map(s => s.id),
        // 런의 단이 고르는 것 — 적 작전 카드 활성화 · 선택 부위 착용 확률 · 몬스터 스킬 칸 수 · 데미지 · HP 배수 · 정예 특성 칸 수 · 장비 아이템 레벨 고정
        difficulties: (d.difficultyList ?? []).map(x => ({ id: x.id, order: x.order, lastChapter: x.lastChapter, wearChance: x.wearChance, skillSlots: x.skillSlots, monsterSkillLevel: x.monsterSkillLevel, monsterDmgMult: x.monsterDmgMult, monsterHpMult: x.monsterHpMult, eliteTraitSlots: x.eliteTraitSlots, /* @include hell */ gearIlvlFixed: x.gearIlvlFixed, /* @end */ heroResPenalty: x.heroResPenalty })),
        gearRarity: d.gearRarity,                  // 몬스터 장비 희귀도 — 등급 × 단 한 장 (gear_rarity.csv · R350 — ~~단의 rarityMax~~ R342)
        ruinsTraps: d.ruinsTraps ?? [], /* @include hell */ chapterDebuffs: d.chapterDebuffs ?? [], /* @end */    // 장 디버프 — 단 · 장마다 한 줄 (chapter_debuff.csv · R366)
    });
    // 건설 — 표 넷이 무엇을 여는지 정하고 이 시스템은 센다 (construction_draft §11 · INTERFACE §2-14 · R137).
    //   비용이 적을 수 있는 재화 = 자원 셋 + 연구소 재료 셋(철광 · 약초 · 목재 — 공급은 연구소 「자원」 줄)
    const construction = createConstruction({
        buildings: d.buildingRows ?? [], ranks: d.buildingRankRows ?? [], effects: d.buildingEffectRows ?? [],
        stageIds: d.stageOrder ?? [], balance: d.balance,
        // 문턱 `chapter:<장>` 이 푸는 장 보스 칸(`stage.csv:boss_grade` = `chapter_boss`) · `difficulty:<id>` 가 가리킬 수 있는 단 (R362)
        chapterBosses: Object.fromEntries((d.stageOrder ?? []).filter(id => d.stages[id].boss_grade === 'chapter_boss').map(id => [d.stages[id].chapter, id])),
        difficultyIds: (d.difficultyList ?? []).map(x => x.id),
        resources: ['gold', 'stigma', ...(d.labMaterials ?? []).map(m => m.id), ...(d.materialSynth ?? []).map(m => m.id)],   // 가루는 재료 사다리(material_synth 의 뿌리 행 · R373)
    });
    // 도박장 슬롯 — 표 넷이 판을 정하고 이 시스템은 한 판을 굴린다(세이브를 모른다 · INTERFACE §2-15 · R149)
    const gamble = createGamble({
        symbols: d.slotSymbolRows ?? [], coins: d.slotCoinRows ?? [], lines: d.slotLineRows ?? [], stakes: d.slotStakeRows ?? [], balance: d.balance,
    });
    // 의뢰 — 틀 · 종류 · 등급 · 종족 표가 무엇이 서는지 정하고 이 시스템은 카드 한 장을 굴리고 처치 · 드롭을 대조한다(세이브를 모른다 · INTERFACE §2-16 · R153)
    const commission = createCommission({
        templates: d.commissionRows ?? [], kinds: d.commissionKindRows ?? [], grades: d.commissionGradeRows ?? [], races: d.monsterTypeRows ?? [],
        fame: d.commissionFameRows ?? [], monsters: d.monsters, balance: d.balance,
        // 장마다 열리는 죄종 · 재료 갈래 (R457)
        chapters: d.chapters ?? {}, labMaterials: d.labMaterials ?? [], materialSynth: d.materialSynth ?? [],
    });
    const game = createGameSystem({
        hero, item, battle, skill, tactic, construction, gamble, commission, balance: d.balance,
        equipSlots: d.equipSlots, stages: d.stages, stageOrder: d.stageOrder, monsters: d.monsters,
        difficulties: d.difficultyList ?? [],   // 난이도 바퀴 — 순서대로 · 첫 단 = 처음부터 열림 (state.js · R236)
        codex: { levels: d.codexLevels, steps: d.codexSteps, options: d.codexOptions, races: d.codexRaces, gradeMult: d.codexGradeMult ?? {} },
        // 죄종 목록 — 탐험 이야기 표의 `sin` 컬럼 검증용 (~~수색 이야기 · 만남 · 답~~ 2026-10-19 삭제)
        sins,
        exploreGrades: d.exploreGrades ?? [],             // 탐험 표 등급 — 가중 · 길이 · 배수 (state.js · R590)
        exploreRuinsEvents: d.exploreRuinsEvents ?? [],   // 폐허 이벤트 종류 가중 (state.js · R590)
        arena: () => arena,                               // 결투장 — 상단 의뢰 습격 팀(`arena.rollKit`) · 결투장은 이 시스템 뒤에 서서 늦게 읽는다 (R590)
        visitStories: d.visitStories ?? [],       // 수색 이야기 — 죄종 × 줄기 × 단계 (state.js:visitChains · ADR-1125)
        // 진형 — 템플릿의 정원. 첫 행이 기본값이다(`formation_template.csv` 행 순서가 곧 화면 순서)
        formationTemplates: d.formationTemplates ?? {},
        formationTplOrder: d.formationTplOrder ?? [],
        defaultFormationTpl: (d.formationTplOrder ?? [])[0],
        // 제작 레시피 (item_design §7-1 · R96) · 연구소 재료 셋 — 생산 · 제작 · 도박장 · 처치 재료가 같은 id 를 쓴다 (2026-10-25 · R356)
        makeRecipes: d.makeRecipes ?? {}, labMaterials: d.labMaterials ?? [],
        // 위 단계 재료 — 하급(연구소 재료 셋)을 모아 대장간에서 합성한다 (item_design §5-2 · 2026-10-27 · R359)
        materialSynth: d.materialSynth ?? [],
        // 손질 셋 × 재료 단계의 몫 (item_design §7-2 · 2026-11-15 · R505)
        temperActions: d.temperActions ?? [],
        // 연구소 지점 — 줄마다 레벨과 특징 · 연구 시간 (base_expedition_design §2-1 「지점」 · 2026-10-21 · R298)
        labNodes: d.labNodes ?? [],
        // 연구소 칸 — 영웅 한 명이 앉는 자리 · 칸마다 하는 일 (PLAN_lab_seats · 2026-11-30 · R615)
        labSeats: d.labSeats ?? [],
        // 연구소 칸 레벨 표 — 레벨 n 한 칸에 드는 초 (2026-12-02 · R626)
        labSeatLevels: d.labSeatLevels ?? [],
        // 물약 — 단계 표. 칸 수 · 마시는 HP 비율 · 쿨은 balance 가 든다 (battle_design §7-1 · R103)
        potions: d.potions ?? [],
        // 신단 — 이긴 칸 뒤 칸 I → II · II → III 에 하나가 선다 (base_expedition_design §1-2 · 2026-09-29)
        shrines: d.shrines ?? [],
        // 메인미션 — 노말 클리어까지의 길잡이 줄 · 행 순서 = 줄 순서 (main_mission_design.md · 2026-11-17 · R524)
        mainMissions: d.mainMissionRows ?? [],
        // 무한의 탑 — 층 표 · 한 줄 = 한 층 (endless_tower_design §0 · 2026-11-19 · R554)
        endlessFloors: d.endlessFloors ?? [],
        // 전직 — 갈래 표. 갈래의 스킬은 `skill.csv` 의 `owner_kind=advance` 행이다 (skill_design §4 · R16)
        advances: d.advanceRows ?? [],
        openAll: dev.openAll,   // 관리자 모드 — 켜져 있으면 모든 건물을 최대 랭크로 센다(INTERFACE §2-7)
        seedOf: dev.seedOf,     // 굴림 시드 공급자 — 온라인 모드 서버만 넘긴다 · 없으면 세이브 시드 식(INTERFACE §5-1 「시드 공급자」 · R580)
    });
    // formula 도 함께 내보낸다 — 화면의 감쇠율 표기가 시뮬과 같은 곡선을 쓰게 (battle_design §9-8)
    // naming 도 내보낸다 — 이름 규칙(`sinPhrase` · `wordCount`)을 단정이 읽고, 화면이 단어를 따로 다룰 때도 여기서 받는다 (2026-09-19)
    // 결투장 — 오프라인 등급 표 · 온라인 팀 검사기가 볼 끝값 둘을 함께 넘긴다 (INTERFACE §2-17 · 2026-10-17).
    //   강화 상한은 **건물을 다 지었을 때**다 — 남이 올린 팀이 어디까지 지었는지 모르므로 검사기는 끝을 본다 · 스킬 업그레이드는 그 상한 하나(`skillbook_upgrade_max` · R293)
    //   물약 칸 · 열린 전술 칸의 끝도 같은 이유로 다 지었을 때다 · 받은 팀의 전술 값은 전술 시스템이 다시 재고 물약 회복량은 물약 표에서 읽는다 (2026-11-13 · R460)
    //   강화 상한은 연구소 「대장간」 줄 「강화」 지점이 올리니 연구소 지점도 끝까지 올린 판이다 (2026-11-24 · R566)
    const maxLimits = game.limitsOf({ buildings: Object.fromEntries(construction.list.map(b => [b.id, b.maxRank])),
        labNodes: Object.fromEntries((d.labNodes ?? []).map(n => [`${n.line}:${n.node}`, n.max])) });
    //   **R618 연구를 걷은 뒤에도 검사기의 강화 끝은 옛 「강화」 지점 최대(기본값 + 그 최대)보다 낮아지지 않는다** — 걷기 전에 올린 장비(기본 상한 위)가 세이브 · 올린 팀에 남아 있다 (2026-11-30)
    //   대장간 r6 · r7 이 상한을 올리니(2026-12-02 · R628) 건물 끝과 옛 끝 중 큰 쪽 — 둘을 더하지 않는다
    const oldUpgradeLv = (d.labNodes ?? []).find(n => n.line === 'forge' && n.node === 'upgrade')?.max ?? 0;
    const oldUpgradeEnd = (d.balance?.equip_upgrade_max ?? 0) + oldUpgradeLv;
    const arena = createArenaSystem({
        hero, item, skill, battle, tactic, balance: d.balance, equipSlots: d.equipSlots, advances: d.advanceRows ?? [], classSkills,
        tiers: d.arenaTiers ?? [], floors: d.trialFloors ?? [], potions: d.potions ?? [],
        upgradeCeiling: Math.max(maxLimits.upgrade, oldUpgradeEnd),
        skillCapMax: game.skillCapMax(),
        potionSlotCeiling: maxLimits.potionSlots, tacticSlotCeiling: maxLimits.tacticSlots,
    });
    for (const f of game.endlessFloors) {
        if (f.type === 'rival' && arena.floors[f.no - 1]?.kit.level !== f.level)
            throw new Error(`endless_floor: ${f.no}층 라이벌 레벨이 trial_floor와 다르다`);
    }
    let raid;
    /* @include raid */
    raid = createRaidSystem({ battle, arena, game, monsters: d.monsters, chapters: d.chapters,
        bosses: d.raidBosses ?? [], patterns: d.raidPatterns ?? [], balance: d.balance });
    /* @end */
    return { hero, item, battle, arena, raid, skill, tactic, construction, gamble, commission, game, naming, formula: createFormula(d.balance) };
}

/* ── 실험실 결투 — 측정 스위치 (SCREEN_DESIGN §18 「결투 시험」 · ADR-1070) ──
   **개발 장치다 · 게임 규칙이 아니다** — 게임의 `SYS` 는 그대로 두고, 스위치가 켜진 조건의 팀 사본을 따로 낸다.
   걷어내려면 이 묶음 · app.js `renderLabDuel` · i18n `lab.duel.*` */
/** 「저항 75%」 — 팀 스냅샷(`arena.snapshotTeam` 모양) 전원의 원소 저항 넷을 저항 기본 상한(`[balance.csv:res_cap_base]`)으로 고정한 사본 · 전투는 이 칸을 그대로 받는다(`battle.makeUnit`) */
export function labFixResist(team) {
    const cap = D.balance.res_cap_base;
    return team.map(p => ({ ...p, combat: { ...p.combat, res_fire: cap, res_cold: cap, res_lightning: cap, res_poison: cap } }));
}
/** 두 팀이 같은 굴림 길(`arena.rollTierOpponent`)이라 uid(`arena-enemy-i` · `arena-gear-i-j`)가 겹친다 — 관전이 uid 로 카드 · 장비를 찾으므로 접두를 붙인 사본을 낸다 */
export function labRelabel(team, pre) {
    return team.map(p => {
        const x = JSON.parse(JSON.stringify(p));
        x.uid = `${pre}${p.uid}`;
        x.hero.uid = x.uid;
        x.gear.forEach(it => { it.uid = `${pre}${it.uid}`; });
        for (const k of Object.keys(x.hero.equipped ?? {})) if (x.hero.equipped[k]) x.hero.equipped[k] = `${pre}${x.hero.equipped[k]}`;
        return x;
    });
}

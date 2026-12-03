/** 콜로세움 · 결투장 — 저장 상태와 독립된 3인 팀 스냅샷 · 상대 셋의 출처 · `battle.simulateTeams` 단판. RNG는 상대/전투마다 주입한다.
 * 순수 — DOM · 저장소 · 시계 · `Math.random` 을 모른다 · 데이터는 생성자 주입 · 세이브를 모른다 (INTERFACE §2-17).
 * **상대는 셋에서 온다** [2026-10-17 · 탭 둘 2026-10-18 · arena_design §0 · §7 · §8] — 콜로세움 = 층마다 정해진 AI 팀(`rollFloorOpponent` —
 *   시드를 층 번호로 파서 rng 를 안 받는다) / 결투장 = 레이팅 근처 후보(`rollRatedCandidates` — 수는 `arena_pick_count` — 받은 고스트만 · AI 팀 없음 · 2026-11-11 · §9 · R452 ·
 *   고르는 것은 서버 함수 `arenaOffer` 다 — 같은 자리 규칙 `pickRated` · 콜로세움은 `pickNearest` · 2026-12-03 · R639) / 친선전 = 남이 올린 팀 그대로
 *   (`exportTeam` → 운반 → `importTeam` · 받은 팀은 `validateTeam` 을 지나야 선다 — arena_design §2).
 *   운반(문자열로 싸기 · 서버)은 이 모듈 밖이다. 어느 출처든 결과는 `snapshotTeam` 모양이라 `fight` 하나가 받는다.
 *   레이팅 · 오른 층은 세이브라 여기 없다(`state.arenaRecord` · `colosseumRecord`).
 * 개인 능력치·장비·스킬에 고른 편성의 파티 전술·물약 칸을 더한다(`loadout` = `state.arenaLoadout` · 2026-10-03) · 내 도감 옵션도 더한다(`loadout.codex` · 2026-11-19 · R554 — 남이 올린 팀 · AI 팀은 도감 없음).
 * 물약은 칸을 채운 값만 받는다 — 재고는 부르는 쪽이 안 줄인다(결투는 재고에 영향이 없다).
 * **수비 쪽도 물약 · 작전 카드를 쓴다** [2026-11-13 · R460 · arena_design §0 · **카드 2026-11-25 · R586**] — 팀 코드(판 3)가 방어 편성의 물약 칸 · 마시는 기준 · 작전 카드(카드 · 등급 · 옵션 줄)를 싣고,
 *   받는 쪽이 옵션 줄 값을 **다시 잰다**(`tactic` 시스템 · 올린 쪽 숫자를 안 믿는다) · 물약 회복량은 받는 쪽 표에서 읽는다 · `fight` 의 `oppLoadout` 이 상대 물약 · 카드 규칙이다.
 *   층 AI 팀은 차림(층 줄 — `trial_floor.csv`)의 물약 × 칸 수(`floorLoadout`) · 작전 카드(따로 판 굴림 줄 · 층 줄의 장수 · 등급)를 든다.
 *   카드 규칙은 **쪽마다** 걸린다 — 공격 쪽 카드 = `party` · 수비 쪽 카드 = `enemy` (`battle.simulateTeams` 맨 끝 인자 · PLAN_tactic_cards_impl §6).
 * **시련의 탑 층은 등급이 없다** [2026-11-19 · R552 · arena_design §7] — 한 층 = 층 표 한 줄 · 등급 표는 결투장 리그 · 레이팅 차림 몫이다.
 * ⚠ 층 표 · 등급 표 값(물약 · 전술 칸 포함) · AI 가중치는 임시(GAME_DESIGN §10 「결투장」 ⑦) ·
 *   검사기는 옵션 줄 수 · 기본 능력치 대역을 아직 안 본다(⑧)
 */
import { makeRng, deriveSeed } from './rng.js';

/** 팀 코드 판 — 모양을 바꾸면 올린다. 받는 쪽은 `TEAM_CODE_READ` 의 판만 받고 나머지는 `format` 으로 거절한다 (세이브 판과 같은 성격 · INTERFACE §2-17).
 *  판 2 [2026-11-13 · R460] = 물약 · 전술을 싣는다 · 판 1 은 물약 · 전술 없는 팀으로 받는다(올린 사람이 다시 켜면 판 3 으로 다시 올라간다)
 *  판 3 [2026-11-25 · R586] = 작전 카드 `{slots: {attack, defense, utility}}` · **판 2 는 물약만 받고 카드 없는 팀**으로 받는다(옛 전술 칸은 읽지 않는다)
 *  판 4 [2026-11-27 · PLAN_tactic_tags D9] = 작전 카드 칸 키가 칸 번호 `{slots: {'1', '2', '3'}}` · **판 3 은 옛 키를 `V3_SLOT` 짝으로 읽는다** */
const TEAM_CODE_VERSION = 4;
const TEAM_CODE_READ = [1, 2, 3, 4];
/** 판 3 의 갈래 키 → 칸 번호 (세이브 v54 → v55 이관과 같은 짝 · INTERFACE §2-17) */
const V3_SLOT = { attack: '1', defense: '2', utility: '3' };
/** 층 AI 팀 작전 카드의 굴림 줄 솔트 — `deriveSeed(colosseum_seed ^ 이것, 층)` · 영웅 · 장비 굴림 줄과 갈라 그 순서를 안 건드린다 (R460 · R586 · INTERFACE §5-3) */
const FLOOR_TACTIC_SALT = 0x7AC7;
/** 진형 랭크 — 전열 · 후열 (battle_design §3-1) */
const RANKS = [0, 1];
/** 마스터리 트리 종류 — `mastery_node.csv:tree_kind` 의 어휘 · AI 가 주력을 여기서 하나 굴린다 */
const TREES = ['class', 'sin'];
/** 팀 코드에 싣는 영웅 칸 — 전투에 드는 것만. uid · XP · 남은 포인트 · 착용 표는 안 싣는다(받는 쪽이 다시 세운다) */
//   `skillOrder` — 그 주인이 정한 시작 순서(받는 쪽도 그 순서로 싸운다 · 2026-11-16 R515 다시 싣는다 — 11-02 R427 에 뺐었다)
const HERO_KEYS = ['name', 'tier', 'sin', 'cls', 'trait', 'face', 'level', 'stats', 'mastery', 'innate', 'bookSkill', 'skillLv', 'advance', 'advanceSkill', 'advanceUp', 'advanceVar', 'advanceCommon', 'skillOrder'];
/** 받은 팀 코드의 문자열에 못 들어오는 글자 — 화면이 `innerHTML` 로 그리므로 태그 · 속성을 열 수 있는 것 (INTERFACE §2-17 `text`) */
const UNSAFE_TEXT = /[<>"`]/;

/**
 * @param deps.hero · item · skill · battle  시스템
 * @param deps.balance       balance.csv — 해금 문턱(`skillbook_learn_level` · `advance_unlock_level`) · 전직 줄 합(`advance_row_points`) · 공용 포인트(`mastery_point_per_level`) · 상한(`hero_level_cap` · `hero_attr_max`) · AI 가중치(`arena_ai_*`) ·
 *                           후보 간격(`arena_pick_spread` · `arena_pick_jitter`) · 층 시드(`colosseum_seed`)
 * @param deps.equipSlots    착용 위치 `[{id, part}]` — 위치 순서가 장비 굴림 순서다 (equip_slot.csv)
 * @param deps.advances      advance.csv 원시 행 — 전직 갈래 → 직업
 * @param deps.classSkills   직업 풀 `{classId: [skillId]}` — 고유 스킬의 후보 (hero 와 같은 표)
 * @param deps.tiers         arena_tier.csv 원시 행 — 등급(결투장 리그 · 레이팅 차림)
 * @param deps.floors        trial_floor.csv 원시 행 — 시련의 탑 층(한 줄 = 한 층 · 2026-11-19 R552)
 * @param deps.upgradeCeiling 건물을 다 지었을 때의 강화 상한 · `skillCapMax` 스킬 업그레이드 상한의 끝 — 검사기가 보는 끝값
 * @param deps.tactic        전술 시스템(`tactic.js`) — 받은 팀의 옵션 줄 값을 다시 잰다 · 없으면 카드가 든 팀은 `tactic` 으로 거절 (R460 · R586)
 * @param deps.potions       물약 표 `[{id, heal}]` — 받은 팀의 물약 회복량은 여기서 읽는다 (R460)
 * @param deps.potionSlotCeiling · tacticSlotCeiling  건물을 다 지었을 때의 물약 칸 · 열린 작전 카드 칸 — 검사기가 보는 끝값 (R460)
 */
export function createArenaSystem({ hero, item, skill, battle, tactic = null, balance = {}, equipSlots = [], advances = [], classSkills = {}, tiers = [], floors = [], potions = [], upgradeCeiling = 0, skillCapMax = 0, potionSlotCeiling = 0, tacticSlotCeiling = 0 }) {
    const B = balance;
    const teamSize = 3;
    const clone = value => JSON.parse(JSON.stringify(value));
    const POS = equipSlots.map(s => ({ id: s.id, part: s.part }));
    const potionById = Object.fromEntries((potions ?? []).map(p => [p.id, p]));
    const TC = tactic;
    /** 작전 카드 칸 — 칸 번호(`tactic.SLOTS` — 갈래 없음 · 2026-11-27) 중 앞에서부터 이만큼 (R586) */
    const SLOTS = TC ? TC.SLOTS : [];
    const tacticCap = TC ? Math.min(tacticSlotCeiling, SLOTS.length) : 0;

    /* ── 표 ── */

    // 등급 — `tier_order` 순. 표가 틀리면 생성 때 던진다 (INTERFACE §2-17)
    const TIERS = (tiers ?? []).map(r => ({
        id: r.tier_id, order: Number(r.tier_order), name: { ko: r.name_kr, en: r.name_en, zh: r.name_zh }, ratingMin: r.rating_min, level: r.hero_level,
        rarityWeights: { normal: r.rarity_w_normal, magic: r.rarity_w_magic, rare: r.rarity_w_rare }, up: r.gear_up, skillUp: r.skill_up,
        // 층 AI 팀의 물약 · 전술 [2026-11-13 · R460 · arena_design §7] — 물약 하나 × 칸 수 · 열린 전술 칸 수 · 그 칸들의 등급
        potion: r.potion_id, potionSlots: r.potion_slots, tacticSlots: r.tactic_slots, tacticGrade: r.tactic_grade,
    })).sort((a, b) => a.order - b.order);
    (() => {
        const bad = why => { throw new Error(`arena_tier: ${why}`); };
        const within = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
        if (!TIERS.length) bad('행이 없다');
        const seen = new Set();
        TIERS.forEach((t, i) => {
            if (!t.id || seen.has(t.id)) bad(`tier_id '${t.id}'`);
            seen.add(t.id);
            if (!t.name.ko || !t.name.en) bad(`${t.id} — 이름이 비었다`);
            if (!within(t.level, 1, B.hero_level_cap)) bad(`${t.id} — hero_level '${t.level}' (1 ~ hero_level_cap)`);
            // 강화 · 스킬 업그레이드는 「바라는 단계」다 — 쓸 때 끝값으로 자른다(건물 표를 바꿔 끼운 단정에서도 시스템이 선다)
            if (!within(t.up, 0, Infinity)) bad(`${t.id} — gear_up '${t.up}' (0 이상 정수)`);
            if (!within(t.skillUp, 0, Infinity)) bad(`${t.id} — skill_up '${t.skillUp}' (0 이상 정수)`);
            const w = Object.values(t.rarityWeights);
            if (w.some(x => typeof x !== 'number' || x < 0) || !(w.reduce((s, x) => s + x, 0) > 0)) bad(`${t.id} — 희귀도 가중치`);
            // 물약 · 전술 (R460) — 칸 수는 `up` · `skillUp` 처럼 **바라는 칸 수**라 쓸 때 끝값(건물을 다 지었을 때)으로 자른다 · 칸이 있으면 물약은 표에 · 등급은 전술 등급 어휘에
            if (!within(t.potionSlots, 0, Infinity)) bad(`${t.id} — potion_slots '${t.potionSlots}' (0 이상 정수)`);
            if (t.potionSlots > 0 && !potionById[t.potion]) bad(`${t.id} — potion_id '${t.potion}' (potion.csv 에 없다)`);
            if (!within(t.tacticSlots, 0, Infinity)) bad(`${t.id} — tactic_slots '${t.tacticSlots}' (0 이상 정수)`);
            if (t.tacticSlots > 0 && TC && !TC.GRADES.includes(t.tacticGrade)) bad(`${t.id} — tactic_grade '${t.tacticGrade}'`);
            // 리그 문턱은 오름차순 — 사이를 잇는 분모가 0 이 되지 않게
            if (!Number.isInteger(t.ratingMin) || (i > 0 && t.ratingMin <= TIERS[i - 1].ratingMin)) bad(`${t.id} — rating_min '${t.ratingMin}' (정수 · 앞 등급보다 크다)`);
        });
    })();

    /* ── 차림 — 등급 행 사이를 비율로 잇는다 (INTERFACE §2-17 「차림」) ── */

    const lerp = (a, b, f) => a + (b - a) * f;
    /** 등급 i 에서 다음 등급 쪽으로 f 만큼 — 레벨만 f 를 그대로(첫 등급 아래로 낮출 때 음수) · 나머지는 0 ~ 1 로 자른다 · 마지막 등급은 그대로 */
    function kitAt(i, f) {
        const T = TIERS[i], N = TIERS[i + 1] ?? T, g = Math.min(1, Math.max(0, f));
        return {
            level: Math.min(B.hero_level_cap, Math.max(1, Math.round(lerp(T.level, N.level, f)))),
            rarityWeights: Object.fromEntries(Object.keys(T.rarityWeights).map(k => [k, lerp(T.rarityWeights[k], N.rarityWeights[k], g)])),
            up: Math.round(lerp(T.up, N.up, g)), skillUp: Math.round(lerp(T.skillUp, N.skillUp, g)),
            // 물약 · 전술은 잇지 않는다 — 그 등급 행 값 그대로(칸 수 · 물약 · 등급은 계단이다) · 칸 수는 끝값으로 자른다 (R460)
            potion: T.potion, potionSlots: Math.min(T.potionSlots, potionSlotCeiling), tacticSlots: Math.min(T.tacticSlots, tacticCap), tacticGrade: T.tacticGrade,
        };
    }
    // 시련의 탑 사다리 — `trial_floor.csv` 한 줄 = 한 층 · 줄이 그대로 그 층의 차림이다(잇지 않는다 · 등급 · 승급전 없음 — 2026-11-19 R552 · arena_design §7)
    const FLOORS = (floors ?? []).map(r => ({
        no: r.floor,
        kit: {
            level: r.hero_level, rarityWeights: { normal: r.rarity_w_normal, magic: r.rarity_w_magic, rare: r.rarity_w_rare }, up: r.gear_up, skillUp: r.skill_up,
            potion: r.potion_id, potionSlots: r.potion_slots, tacticSlots: r.tactic_slots, tacticGrade: r.tactic_grade,
        },
    }));
    (() => {
        const bad = why => { throw new Error(`trial_floor: ${why}`); };
        const within = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
        if (!FLOORS.length) bad('행이 없다');
        FLOORS.forEach((f, i) => {
            const k = f.kit, at = `${i + 1}째 줄`;
            if (f.no !== i + 1) bad(`${at} — floor '${f.no}' (1 부터 빈틈없이 오름차순)`);
            if (!within(k.level, 1, B.hero_level_cap)) bad(`${f.no}층 — hero_level '${k.level}' (1 ~ hero_level_cap)`);
            if (!within(k.up, 0, Infinity)) bad(`${f.no}층 — gear_up '${k.up}' (0 이상 정수)`);
            if (!within(k.skillUp, 0, Infinity)) bad(`${f.no}층 — skill_up '${k.skillUp}' (0 이상 정수)`);
            const w = Object.values(k.rarityWeights);
            if (w.some(x => typeof x !== 'number' || x < 0) || !(w.reduce((s, x) => s + x, 0) > 0)) bad(`${f.no}층 — 희귀도 가중치`);
            if (!within(k.potionSlots, 0, Infinity)) bad(`${f.no}층 — potion_slots '${k.potionSlots}' (0 이상 정수)`);
            if (k.potionSlots > 0 && !potionById[k.potion]) bad(`${f.no}층 — potion_id '${k.potion}' (potion.csv 에 없다)`);
            if (!within(k.tacticSlots, 0, Infinity)) bad(`${f.no}층 — tactic_slots '${k.tacticSlots}' (0 이상 정수)`);
            if (k.tacticSlots > 0 && TC && !TC.GRADES.includes(k.tacticGrade)) bad(`${f.no}층 — tactic_grade '${k.tacticGrade}'`);
        });
    })();
    // 칸 수는 바라는 칸 수라 끝값(건물을 다 지었을 때)으로 자른다 — 등급 차림(`kitAt`)과 같다 (R460) · 강화 · 스킬 업그레이드는 쓸 때 자른다
    FLOORS.forEach(({ kit }) => { kit.potionSlots = Math.min(kit.potionSlots, potionSlotCeiling); kit.tacticSlots = Math.min(kit.tacticSlots, tacticCap); });
    const tierIndexOfRating = rating => TIERS.reduce((at, t, i) => (t.ratingMin <= rating ? i : at), 0);
    const tierOfRating = rating => TIERS[tierIndexOfRating(rating)].id;
    function kitOfRating(rating) {
        const i = tierIndexOfRating(rating), T = TIERS[i], N = TIERS[i + 1];
        return kitAt(i, N ? (rating - T.ratingMin) / (N.ratingMin - T.ratingMin) : 0);
    }

    // 전직 갈래 — 갈래의 스킬은 `skill.csv` 의 `owner_kind=advance` 행 · `priority` 순 (`state.advanceSkills` 와 같다)
    const ADV = (advances ?? []).map(r => ({ id: r.advance_id, cls: r.class_id, order: Number(r.sort_order) || 0 })).sort((a, b) => a.order - b.order);
    const advanceSkills = id => skill.list.filter(d => d.ownerKind === 'advance' && d.ownerId === id)
        .sort((a, b) => a.priority - b.priority).map(d => d.id);
    /** 전직 트리 한 줄의 랭크 — 칸마다 0 ~ P · 합 ≤ P (`state.advanceRank` 와 같은 규칙 · 2026-11-13 R471) · 키가 없으면 0 들 */
    const ADV_P = B.advance_row_points;
    const rowOk = (a, n) => a === undefined || (Array.isArray(a) && a.length === n && a.every(v => Number.isInteger(v) && v >= 0 && v <= ADV_P) && a.reduce((x, v) => x + v, 0) <= ADV_P);
    /** 그 레벨까지 받은 마스터리 포인트 — 태어날 때 몫(`rollHero`) + 레벨업 몫(`hero.grantXp`)과 같은 정액 (포인트 = 레벨 · R435) */
    const masteryBudget = level => B.mastery_point_start + (level - 1) * B.mastery_point_per_level;

    /* ── 스냅샷 · 단판 ── */

    /** AI 팀의 시작 순서 = 버프 · 디버프 먼저(몬스터와 같다 · 2026-11-16 R515 · battle_design §5) — 정할 사람이 없다 · rng 0 */
    const aiOrder = team => { team.forEach(p => { p.startOrder = 'buffFirst'; }); return team; };
    function snapshotTeam(heroes, items, ranks = {}, loadout = null) {
        if (heroes.length !== teamSize || new Set(heroes.map(h => h.uid)).size !== teamSize)
            throw new Error('arena: a team must contain three distinct heroes');
        return heroes.map((source, i) => {
            const h = clone(source);
            const gear = Object.values(h.equipped).filter(Boolean).map(uid => items[uid]).filter(Boolean).map(clone);
            // 도감은 `loadout.codex` 가 있을 때만 — 내 팀(시련의 탑 · 결투장 · 친선전)은 화면이 `state.arenaLoadout` 의 도감 옵션을 넘긴다 · AI 팀 · 받은 고스트는 안 넘긴다 (2026-11-19 · R554 · arena_design §0)
            const combat = hero.computeCombat(h, gear.map(item.effective), loadout?.codex ?? {}, loadout?.tactic ?? null);
            return {
                uid: h.uid, hero: h, gear, combat, stats: h.stats,
                actives: skill.activesFor(h, { skillPlus: item.skillPlusOf(gear) }), weaponGroup: gear.find(it => it.slot === 'weapon')?.group ?? null,
                rank: ranks[h.uid] ?? (i === 0 ? 0 : 1),
                // 시작 순서 — 정한 영웅은 그 칸 순서 · 안 정하면 판마다 섞는다 · AI 팀은 부른 쪽이 `buffFirst` 로 덮는다(`aiOrder`) (2026-11-16 R515 · battle_design §5)
                startOrder: Array.isArray(h.skillOrder) && h.skillOrder.length ? 'fixed' : 'random',
            };
        });
    }

    function rollOpponent(team, rng) {
        const level = Math.max(1, Math.round(team.reduce((n, p) => n + p.hero.level, 0) / teamSize));
        // 우리 팀과 같은 이름은 피한다 — rng 0 이라 뒤의 굴림이 안 밀린다 (`hero.avoidNames` · 2026-10-15 · PLAN_user_review 2-5 「노엘 → 노엘」)
        const heroes = hero.avoidNames(hero.rollCandidates(rng, teamSize), team.map(p => p.hero.name));
        const items = {};
        heroes.forEach((h, i) => {
            h.uid = `arena-enemy-${i}`;
            h.level = level;
            const groups = item.groupsFor(h.cls);
            const group = groups[Math.floor(rng() * groups.length)].id;
            const gear = item.rollGear(rng, { slots: ['weapon', 'armor'], ilvl: level, weaponGroup: group });
            gear.forEach((it, j) => {
                it.uid = `arena-gear-${i}-${j}`;
                items[it.uid] = it;
                h.equipped[it.slot] = it.uid;
            });
        });
        return aiOrder(snapshotTeam(heroes, items));
    }

    function fight(team, opponent, rng, loadout = null, oppLoadout = null) {
        if (team.length !== teamSize || opponent.length !== teamSize) throw new Error('arena: expected 3 vs 3');
        // 물약을 안 주면 칸 0 — 물약 줄이 아예 안 선다 · 마시는 HP 비율은 편성의 값(없으면 CSV 기본값 · R378)
        //   상대 물약(`oppLoadout` · R460)은 같은 모양으로 적 쪽에 건다 — 없으면 상대는 안 마신다
        const enemyPotion = oppLoadout?.potions?.some(Boolean)
            ? { potions: oppLoadout.potions, slotMax: oppLoadout.slotMax ?? oppLoadout.potions.length, potionHp: oppLoadout.potionHp ?? null } : null;
        // 카드 규칙 — 쪽마다 건다: 공격 쪽 카드 = `party` · 수비 쪽 카드 = `enemy` · 둘 다 비면 null(지금과 한 글자도 안 다르다) [2026-11-25 · R586 · PLAN §6]
        const party = (loadout?.rules ?? []).slice(), enemy = (oppLoadout?.rules ?? []).slice();
        const tactics = party.length || enemy.length ? { party, enemy } : null;
        return battle.simulateTeams(clone(team), clone(opponent), rng, loadout?.potions ?? null, loadout?.slotMax ?? 0, loadout?.potionHp ?? null, enemyPotion, tactics);
    }

    /* ── 오프라인 — 등급에 맞춰 갖춘 AI 팀 (arena_design §7) ── */

    const drawDistinct = (rng, pool, n) => {
        const rest = pool.slice(), out = [];
        for (let i = 0; i < n && rest.length; i++) out.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
        return out;
    };
    /** 가중 추첨 한 번 — 합이 0 이면 균등. 언제나 1회 소비 */
    const pickIndex = (rng, weights) => {
        const total = weights.reduce((s, w) => s + w, 0);
        const r = rng();
        if (!(total > 0)) return Math.floor(r * weights.length);
        let x = r * total;
        for (let i = 0; i < weights.length; i++) { x -= weights[i]; if (x < 0) return i; }
        return weights.length - 1;
    };
    const pickOne = (rng, list) => { const r = rng(); return list.length ? list[Math.floor(r * list.length)] : null; };
    /** 그 직업의 방어 스킬 — 고유 스킬 후보(`classSkills`) 중 `skill.csv:armor_pool` 인 것 · 표 순서 (2026-11-13 · AI 팀 방어 스킬 보장) */
    const defenseSkillsOf = cls => (classSkills[cls] ?? []).filter(id => skill.list.find(d => d.id === id)?.armorPool);

    /**
     * 마스터리 포인트를 다 쓴다 — **사람처럼**: 주력 트리 하나를 굴리고, 찍을 수 있는 노드(해금 레벨 · 랭크 상한 · 줄 합 상한(R473) · 지금 장비로 켜진 게이트) 중에서
     *   주력 트리 × `arena_ai_main_tree_weight` · 이미 찍은 노드 × `arena_ai_continue_weight` 로 한 랭크씩 가중 추첨한다 (INTERFACE §2-17) · 찍을 칸이 없으면 남긴다
     */
    function spendMastery(h, gear, rng) {
        const main = TREES[Math.floor(rng() * TREES.length)];
        const nodes = hero.masteryNodesFor(h);
        h.mastery = {};
        while ((h.masteryPoints ?? 0) > 0) {
            const open = nodes.filter(n => n.unlockLevel <= h.level && hero.masteryRowOpen(h, n) && (h.mastery[n.id] ?? 0) < n.maxRank
                && hero.masteryRowUsed(h, n) < B.mastery_row_points && !hero.masteryPickOneBlocked(h, n) && hero.gateOn(n, gear, h));
            if (!open.length) break;
            const n = open[pickIndex(rng, open.map(x => (x.treeKind === main ? B.arena_ai_main_tree_weight : 1)
                * ((h.mastery[x.id] ?? 0) > 0 ? B.arena_ai_continue_weight : 1)))];
            h.mastery[n.id] = (h.mastery[n.id] ?? 0) + 1;
            h.masteryPoints -= 1;
        }
    }

    /** 책 · 전직 · 스킬 업그레이드 — 레벨 문턱은 게임과 같다. 건물(도서관)은 안 본다 — AI 는 다른 모험가다 */
    function learnSkills(h, T, rng) {
        if (h.level >= B.skillbook_learn_level) {
            const pool = skill.list.filter(d => d.ownerKind === 'job' && d.ownerId === h.cls && d.id !== h.innate && skill.bookable(d.id)).map(d => d.id);
            const id = pickOne(rng, pool);   // 풀이 비어도 1회 소비
            if (id) h.bookSkill = id;
        }
        if (h.level >= B.advance_unlock_level) {
            const br = pickOne(rng, ADV.filter(a => a.cls === h.cls));
            const id = pickOne(rng, br ? advanceSkills(br.id) : []);   // 갈래가 없어도 1회 소비
            if (br) h.advance = br.id;
            // 전직 포인트로 배우고(무료) 크기에 공용 포인트를 넣는다 — 한 줄 합 상한까지 (2026-11-13 R471 — ~~배움 1 + 5레벨 간격 단계~~) · rng 0
            if (br && id) {
                h.advanceSkill = id;
                const up = Math.min(ADV_P, h.masteryPoints ?? 0);
                h.masteryPoints = (h.masteryPoints ?? 0) - up;
                if (up > 0) h.advanceUp = up;
            }
        }
        const lv = {};
        for (const id of [h.innate, h.bookSkill]) if (id && T.skillUp > 0) lv[id] = Math.min(T.skillUp, skillCapMax);
        if (Object.keys(lv).length) h.skillLv = lv;
    }

    /** 차림 하나로 AI 팀 하나 — 등급 · 층 · 레이팅이 같은 길을 쓴다(rng 순서는 INTERFACE §5-2 `rollTierOpponent`).
     *  `floor` = 결투장 층 AI 팀의 짜기(`rollFloorOpponent` 만 · 2026-11-13) — 없으면 옛 짜기 그대로(`rollTierOpponent` — 레이드 연습 팀 · 단정이 쓴다):
     *    · `floor.tacticRng` = 작전 카드의 굴림 줄(R460 · R586) — 차림의 `tacticSlots` 장(칸 1 → 2 → 3)을 `rollCards` 로 · 카드 등급은 차림의 `tacticGrade` ·
     *      영웅 · 장비 굴림(`rng`)과 다른 줄이라 그 순서를 안 건드린다
     *    · 직업 겹침 · 배치 셋 · 방어 스킬 보장 [2026-11-13 사용자] — 아래 */
    function rollKit(T, rng, taken = [], floor = null, party = null) {
        // 층 규칙은 직업 중복을 허용한다. 직접 고른 직업도 같은 횟수만큼 굴린 뒤 덮어쓴다.
        const picks = party?.heroes ?? [];
        const fixedClasses = Array.from({ length: teamSize }, (_, i) => hero.mainClasses.includes(picks[i]?.cls) ? picks[i].cls : null);
        const rolledClasses = floor ? Array.from({ length: teamSize }, () => hero.mainClasses[Math.floor(rng() * hero.mainClasses.length)])
            : drawDistinct(rng, hero.mainClasses, teamSize);
        const classes = rolledClasses.map((cls, i) => fixedClasses[i] ?? cls);
        // 후열 직업뿐이고 방어 스킬을 가질 직업이 없으면 마지막 무작위 칸에서 다시 고른다.
        if (floor && classes.every(c => hero.startRankOf(c) === 1) && !classes.some(c => defenseSkillsOf(c).length)) {
            const i = fixedClasses.lastIndexOf(null);
            const alt = hero.mainClasses.filter(c => hero.startRankOf(c) === 1 && defenseSkillsOf(c).length);
            if (i >= 0 && alt.length) classes[i] = alt[Math.floor(rng() * alt.length)];
        }
        const heroes = classes.map((cls, i) => hero.rollHeroOf(rng, cls, T.heroTier ?? null, picks[i]?.sin));
        // 후열 직업뿐이면 방어 스킬(`skill.csv:armor_pool` — 방어력 · 저항 · 보호막 · 받는 피해 감소 · 회피 · 적 공격 약화)을 하나는 든다
        //   [2026-11-13 사용자 「궁수, 마법사, 사제로만 배치되어있을경우 방어막또는 방어관련된 스킬들이 포함되도록」] — 이미 든 영웅이 없으면
        //   방어 스킬이 있는 첫 영웅의 고유 스킬을 그 직업의 방어 스킬 하나로(1회) · 층 AI 팀만
        if (floor && heroes.every(h => hero.startRankOf(h.cls) === 1) && !heroes.some(h => defenseSkillsOf(h.cls).includes(h.innate))) {
            const h = heroes.find(x => defenseSkillsOf(x.cls).length);
            if (h) h.innate = pickOne(rng, defenseSkillsOf(h.cls));
        }
        // 이름 — 부르는 쪽(`taken`)과도 서로도 안 겹친다. `avoidNames` 는 목록 안의 겹침을 안 보므로 한 명씩 앞사람을 더해 간다 (rng 0)
        const names = (taken ?? []).slice();
        for (const h of heroes) { hero.avoidNames([h], names); names.push(h.name); }
        const items = {};
        heroes.forEach((h, i) => {
            h.uid = `arena-enemy-${i}`;
            // 레벨 — 1 에서 그 레벨까지의 XP 를 게임과 같은 길로 받는다(마스터리 포인트도 `grantXp` 가 준다 · rng 0)
            let xp = 0;
            for (let l = 1; l < T.level; l++) xp += hero.xpNeeded(l);
            hero.grantXp(h, xp);
            // 장비 — 착용 위치를 다 채운다 · 아이템 레벨 = 영웅 레벨 · 희귀도 = 등급 가중치 · 강화 = 등급 단계(강화 대상 부위만)
            const groups = item.groupsFor(h.cls);
            const group = groups[Math.floor(rng() * groups.length)].id;
            const gear = item.rollGear(rng, { slots: POS.map(p => p.part), ilvl: h.level, weaponGroup: group, rarityWeights: T.rarityWeights });
            const up = Math.min(T.up, upgradeCeiling);
            gear.forEach((it, j) => {
                if (up > 0 && item.upgradeable(it)) it.up = up;
                it.uid = `arena-gear-${i}-${j}`;
                items[it.uid] = it;
                h.equipped[POS[j].id] = it.uid;
            });
            learnSkills(h, T, rng);
            spendMastery(h, gear, rng);
        });
        // 작전 카드 — 옵션 줄은 공격 쪽과 같은 계산(`tacticBonusOf`) · 카드 규칙은 부르는 쪽이 낸다(`floorLoadout` · 실험실은 `tactic.rulesOf`) (R460 · R586 · arena_design §7)
        const slots = party?.tactics ?? (floor?.tacticRng ? rollCards(floor.tacticRng, T) : null);
        const tactic = TC && cardIdsOf(slots).length ? tacticBonusOf(heroes, items, slots) : null;
        const team = aiOrder(snapshotTeam(heroes, items, {}, tactic ? { tactic } : null));
        // 진형 [2026-11-13 사용자 「배치는 아래의 3개중에 1개를 따르도록」] · rng 0 —
        //   전열 직업(전사 · 기사 — `class.csv:start_row`)이 있으면 **전열 직업은 전열 · 나머지는 후열**(후열 직업이 섞이면 앞에 전사 · 기사가 하나는 선다 · 전사 · 기사뿐이면 모두 전열) ·
        //   후열 직업뿐이면 최대 HP 가 가장 큰 영웅 하나가 전열 · 나머지 후열(같으면 앞 영웅 — 옛 규칙 그대로) · 옛 짜기(`floor` 없음)는 언제나 옛 규칙
        if (floor && team.some(p => hero.startRankOf(p.hero.cls) === 0)) team.forEach(p => { p.rank = RANKS[hero.startRankOf(p.hero.cls)]; });
        else {
            let front = 0;
            team.forEach((p, i) => { if (p.combat.hp_max > team[front].combat.hp_max) front = i; });
            team.forEach((p, i) => { p.rank = i === front ? RANKS[0] : RANKS[1]; });
        }
        return team;
    }

    /** `opts.floorRules` — 짜기만 층 AI 팀(`rollFloorOpponent`)과 같게(직업 겹침 · 배치 셋 · 방어 스킬 보장 · R464) · 작전 카드는 안 굴린다 ·
     *  실험실 결투가 쓴다 [2026-11-13 · R469 · INTERFACE §2-17] — 없으면 옛 짜기 그대로(레이드 연습 팀 · 레이팅 후보) ·
     *  `opts.rarityWeights` — 주면 차림의 희귀도 가중치 대신(`item.rollGear` 와 같은 모양 · 실험실 결투 = 레전더리만 · R470) ·
     *  `opts.heroTier` — 주면 세 영웅의 등급을 그것으로(`hero.rollHeroOf` 의 `tier` · 실험실 결투 = 레어 · R472)
     *  `opts.party` — 실험실 편성 설정. `heroes`는 자리 순서의 `{cls, sin}` · `tactics`는 `{'1', '2', '3'}`(Slot | null — INTERFACE §4 `presets[*].tactics` 모양 · R586) —
     *    옵션 줄을 능력치에 얹는다(앞 칸과 같은 카드 · 같은 태그인 칸은 안 센다 — `liveSlots`) · 카드 규칙은 부르는 쪽이 `tactic.rulesOf` 로 */
    function rollTierOpponent(tierId, rng, taken = [], { floorRules = false, rarityWeights = null, heroTier = null, party = null } = {}) {
        const T = TIERS.find(t => t.id === tierId);
        if (!T) throw new Error(`arena: 모르는 등급 '${tierId}'`);
        const kit = { ...T, ...(rarityWeights ? { rarityWeights: { ...rarityWeights } } : {}), ...(heroTier ? { heroTier } : {}) };
        return rollKit(kit, rng, taken, floorRules ? {} : null, party);
    }

    /* ── 콜로세움 — 층마다 정해진 AI 팀 (arena_design §7) ── */

    /** 같은 층 = 같은 팀 — 시드를 층 번호로 판다(rng 를 안 받는다). 이름만 `taken` 을 피해 바뀔 수 있다(rng 0) ·
     *  작전 카드는 따로 판 줄(`colosseum_seed ^ FLOOR_TACTIC_SALT`)로 굴린다 — 같은 층 = 같은 카드 (R460 · R586) */
    function rollFloorOpponent(no, taken = [], classes = null) {
        const F = floorAt(no);
        return rollKit(F.kit, makeRng(deriveSeed(B.colosseum_seed, no)), taken, { tacticRng: floorTacticRng(no) },
            classes ? { heroes: classes.map(cls => ({ cls })) } : null);
    }
    const floorAt = no => FLOORS.find(f => f.no === no) ?? (() => { throw new Error(`arena: 모르는 층 '${no}'`); })();
    const floorTacticRng = no => makeRng(deriveSeed(B.colosseum_seed ^ FLOOR_TACTIC_SALT, no));

    /**
     * 그 층 AI 팀의 물약 · 카드 규칙 — 물약 = 차림의 물약 하나 × 칸 수(회복량은 물약 표 · 마시는 기준은 CSV 기본값) ·
     *   `rules` = `rollFloorOpponent` 와 같은 줄로 굴린 카드의 `tactic.rulesOf`(칸 1 → 2 → 3) · 물약 칸 0 이고 카드도 없으면 null (R460 · R586 · arena_design §7) · rng 0
     */
    function floorLoadout(no) {
        const k = floorAt(no).kit;
        const rules = TC ? TC.rulesOf(cardIdsOf(rollCards(floorTacticRng(no), k))) : [];
        if (!(k.potionSlots > 0) && !rules.length) return null;
        const heal = k.potionSlots > 0 ? potionById[k.potion].heal : 0;
        return { potions: Array.from({ length: k.potionSlots }, () => ({ id: k.potion, heal })), slotMax: k.potionSlots, potionHp: null, rules };
    }

    /* ── 작전 카드 — 칸 셋 `{'1', '2', '3'}` (Slot | null · INTERFACE §4 `presets[*].tactics` 모양 · R586 · 칸 번호 2026-11-27) ── */

    /** 차림의 카드 — 앞 `tacticSlots` 칸(1 → 2 → 3)마다 ① 카드(표 전체에서 **앞 칸과 같은 카드 · 같은 태그를 뺀** 행 중 균등 1회 · `tactic.blockOf`)
     *  ② `tactic.equipLines`(줄마다 3회 · 천장 = `tacticGrade`) (INTERFACE §5-2 · PLAN_tactic_tags D9) */
    function rollCards(rng, kit) {
        const out = Object.fromEntries(SLOTS.map(s => [s, null]));
        if (!TC) return out;
        const taken = [];
        SLOTS.slice(0, Math.min(kit.tacticSlots ?? 0, tacticCap)).forEach(slot => {
            const list = TC.cards.filter(c => TC.blockOf(c.id, taken) === null);
            if (!list.length) return;
            const card = list[Math.floor(rng() * list.length)].id;
            taken.push(card);
            out[slot] = { card, grade: kit.tacticGrade, lines: TC.equipLines(rng, card, kit.tacticGrade) };
        });
        return out;
    }
    /** 칸 셋에서 **일하는 칸** — 칸 순 · 모르는 카드는 빼고 · 앞 칸과 같은 카드 · 같은 태그인 칸도 뺀다(앞 칸이 이긴다 · 실험실 편성처럼 장착 판정을 안 거친 칸 셋) */
    const liveSlots = slots => {
        if (!TC || !slots || typeof slots !== 'object') return [];
        const kept = [];
        return SLOTS.filter(s => {
            const id = slots[s]?.card;
            if (!TC.cardById(id) || TC.blockOf(id, kept) !== null) return false;
            kept.push(id);
            return true;
        });
    };
    /** 칸 셋에 든 카드 id — 칸 순 · 일하는 칸만(`liveSlots`) */
    const cardIdsOf = slots => liveSlots(slots).map(s => slots[s].card);
    /** 받은 팀의 칸 셋 — 판 3 은 갈래 키를 칸 번호로(`V3_SLOT`) · 판 4 는 그대로 · 모양이 틀리면 그대로 돌려준다(검사기가 거절한다) */
    const slotsOf = payload => {
        const raw = payload?.tactic?.slots;
        if (payload?.v !== 3 || !raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
        return Object.fromEntries(Object.entries(raw).map(([k, x]) => [V3_SLOT[k] ?? k, x]));
    };

    /* ── 콜로세움 — 레이팅 근처 다른 플레이어 후보 (arena_design §8 · §9) ── */

    /** 자리 고르기 — 내 레이팅을 가운데로 간격마다 한 자리 · 자리 수 `arena_pick_count`(다섯이면 아래2 · 아래1 · 비슷 · 위1 · 위2 · R450) ·
     *  자리마다 흔들림 1회(자리 순) → 자리와 고스트를 레이팅 차가 작은 쌍부터 짝짓는다 · **짝 없는 자리는 버린다 — AI 팀이 없다**(R452 · ADR-1045) ·
     *  짝지은 고스트(받은 객체 그대로)를 레이팅 순으로(같으면 자리 순). `ghosts` = `[{rating, …}]` — **레이팅만 본다**(팀을 안 세운다) ·
     *  고스트가 없으면 `[]`(rng 0). 서버 함수 `arenaOffer` 가 방어 편성 문서를 그대로 넘겨 후보를 고르는 길이다 (R639 · INTERFACE §2-17) */
    function pickRated(rating, rng, ghosts = []) {
        const n = B.arena_pick_count;
        if (!Number.isInteger(n) || n < 1) throw new Error(`arena: arena_pick_count ${n}`);
        const pool = (ghosts ?? []).filter(g => g && Number.isInteger(g.rating) && g.rating >= 0);
        if (!pool.length) return [];
        const steps = Array.from({ length: n }, (_, k) => k - (n - 1) / 2);   // 간격의 몇 배 — 다섯이면 −2 · −1 · 0 · +1 · +2
        const seats = steps.map(d => Math.max(0, Math.round(rating + d * B.arena_pick_spread + (rng() * 2 - 1) * B.arena_pick_jitter)));
        // 짝짓기 — (자리, 고스트) 쌍을 레이팅 차 → 자리 → 고스트 순으로 놓고 앞에서부터 둘 다 빈 쌍을 고른다 · rng 0
        const pairs = [];
        seats.forEach((r, s) => pool.forEach((g, k) => pairs.push({ s, k, gap: Math.abs(g.rating - r) })));
        pairs.sort((a, b) => a.gap - b.gap || a.s - b.s || a.k - b.k);
        const byseat = seats.map(() => null), used = new Set();
        for (const p of pairs) if (byseat[p.s] === null && !used.has(p.k)) { byseat[p.s] = p.k; used.add(p.k); }
        return byseat.map((k, s) => ({ k, s })).filter(x => x.k !== null)
            .sort((a, b) => pool[a.k].rating - pool[b.k].rating || a.s - b.s).map(x => pool[x.k]);
    }

    /** 결투장 상대 후보 — `ghosts` = 받은 방어 편성 `[{id, rating, team, loadout?}]` (arena_design §9 · 2026-11-11 · 서버가 고른 것 — R639) 중
     *  팀이 선 것을 `pickRated` 로 짝지어 후보 모양으로. `taken` 은 읽지 않는다(AI 이름 피하기였다 — 부르는 쪽 호환) (INTERFACE §2-17) */
    function rollRatedCandidates(rating, rng, taken = [], ghosts = []) {
        const pool = (ghosts ?? []).filter(g => g && Array.isArray(g.team) && g.team.length === teamSize);
        return pickRated(rating, rng, pool).map(g => ({ rating: g.rating, tier: tierOfRating(g.rating), team: clone(g.team), loadout: g.loadout ? clone(g.loadout) : null, ghost: g.id }));
    }

    /** 콜로세움 상대 후보 — 레이팅 차가 작은 순으로 많아야 `arena_pick_count` 개(같으면 받은 순서 · rng 없음) ·
     *  `ghosts` = `[{rating, …}]`(0 이상 정수만). 서버 함수 `arenaOffer` 와 화면의 후보 줄이 같이 부른다 (R639 — `app.js` 에서 옮겼다 · INTERFACE §2-17) */
    function pickNearest(rating, ghosts = []) {
        return (ghosts ?? []).filter(g => g && Number.isInteger(g.rating) && g.rating >= 0)
            .sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, B.arena_pick_count);
    }

    /* ── 온라인 — 남이 올린 팀 그대로 (arena_design §0 · §2) ── */

    /** 올릴 팀 — 영웅 순서 = 편성의 파티 순서(첫 영웅 = 전술 리더) · `extra` = `state.arenaExport` 의 물약 칸 · 마시는 기준 · 작전 카드 (판 4 · R460 · R586) */
    function exportTeam(heroes, items, ranks = {}, extra = null) {
        if (heroes.length !== teamSize || new Set(heroes.map(h => h.uid)).size !== teamSize)
            throw new Error('arena: a team must contain three distinct heroes');
        return {
            v: TEAM_CODE_VERSION,
            heroes: heroes.map((h, i) => ({
                hero: Object.fromEntries(HERO_KEYS.filter(k => h[k] !== undefined && h[k] !== null).map(k => [k, clone(h[k])])),
                gear: POS.filter(p => items[h.equipped?.[p.id]]).map(p => {
                    const it = clone(items[h.equipped[p.id]]);
                    delete it.uid;
                    return { pos: p.id, item: it };
                }),
                rank: ranks[h.uid] ?? (i === 0 ? RANKS[0] : RANKS[1]),
            })),
            potions: (extra?.potions ?? []).map(p => (p && typeof p === 'object' ? p.id : p) ?? null),
            potionHp: extra?.potionHp ?? null,
            // 작전 카드 — 칸 셋(칸 번호 키) · 카드 · 등급 · 옵션 줄 `{id, grade, m}` 만 싣는다(값은 받는 쪽이 다시 잰다 · 판 4 · R586)
            tactic: { slots: Object.fromEntries(SLOTS.map(s => {
                const x = extra?.tactic?.slots?.[s];
                return [s, x ? { card: x.card, grade: x.grade, lines: (x.lines ?? []).map(l => ({ id: l.id, grade: l.grade, m: l.m })) } : null];
            })) },
        };
    }

    /** 받은 팀의 옵션 줄 값 — **다시 잰다**(올린 쪽 숫자를 안 믿는다) · `state.tacticBonus` 와 같은 계산 (R460 · R586). 판 1 · 2 · 카드 없음 · 시스템 없음이면 null */
    function ghostTactic(payload, heroes, items) {
        if (!TC || payload.v < 3 || !cardIdsOf(slotsOf(payload)).length) return null;
        return tacticBonusOf(heroes, items, slotsOf(payload));
    }

    /** 칸 셋 → 전투 능력치에 얹는 가산치 — **`state.tacticBonus` 와 같은 계산**: 멤버 = 영웅 순서(첫 영웅 = 리더 · 통솔 · 낀 장비의 죄종) ·
     *  카드마다 옵션 줄을 `lineOf` → `measure` → 적용 값 → `bonusOf` (카드 규칙은 여기 없다 — `rulesOf`). 고스트(받은 카드) · 층 AI 팀(굴린 카드) · 실험실 편성이 같이 쓴다 (R460 · R586) · rng 0 */
    function tacticBonusOf(heroes, items, slots) {
        const members = heroes.map(h => ({ sin: h.sin, cls: h.cls, ldr: h.stats?.ldr ?? 0,
            gear: Object.values(h.equipped).map(uid => items[uid]).filter(Boolean).flatMap(it => it.sins ?? []) }));
        const ctx = TC.contextOf(members);
        const on = liveSlots(slots)
            .flatMap(s => (slots[s].lines ?? []).map(TC.lineOf).filter(Boolean))
            .map(line => ({ ...line, value: TC.measure(line, ctx).value }));
        return TC.bonusOf(on);
    }

    /** 받은 팀의 물약 · 카드 규칙 묶음 — 회복량은 이 표에서 · `rules` = 그 팀 카드의 `tactic.rulesOf`(판 3 · 4) · 찬 물약 칸도 카드도 없으면 null (판 1 도 null · R460 · R586) */
    function ghostLoadout(payload) {
        if (payload.v < 2) return null;
        const potions = payload.potions.map(id => (id ? { id, heal: potionById[id].heal } : null));
        const rules = TC && payload.v >= 3 ? TC.rulesOf(cardIdsOf(slotsOf(payload))) : [];
        return potions.some(Boolean) || rules.length ? { potions, slotMax: potions.length, potionHp: payload.potionHp ?? null, rules } : null;
    }

    /**
     * 받은 작전 카드 칸 셋이 틀렸나 (판 3 · 4 · R586 · INTERFACE §2-17 `tactic` — 판 3 은 `slotsOf` 가 칸 번호로 바꾼 뒤) — 모르는 칸 키 · 끝값(`tacticCap`) 밖 칸에 카드 · 모르는 카드 ·
     *   **앞 칸과 같은 카드 · 같은 태그**(`tactic.blockOf` · 2026-11-27) · 모르는 등급 · 줄이 `lineCount` 개가 아니다 · 줄이 `tactic.lineFits`(옵션 표의 행 · 천장 이하 · 범위 안 m · R608)가 아니다 ·
     *   같은 옵션 줄 둘 · 시스템 없이 카드가 있다
     */
    function tacticBad(slots) {
        const kept = [];
        for (const key of SLOTS.filter(s => s in slots)) if (slots[key] && TC?.cardById(slots[key].card)) kept.push(slots[key].card);   // 칸 순으로 본다(객체 키 순서를 안 믿는다)
        if (TC && Object.keys(slots).some(key => !SLOTS.includes(key))) return true;
        for (const [k, id] of kept.entries()) if (TC.blockOf(id, kept.slice(0, k)) !== null) return true;
        for (const [key, x] of Object.entries(slots)) {
            if (x === null) continue;
            if (!TC || !x || typeof x !== 'object' || SLOTS.indexOf(key) >= tacticCap) return true;
            const card = TC.cardById(x.card);
            if (!card || !TC.GRADES.includes(x.grade)) return true;
            if (!Array.isArray(x.lines) || x.lines.length !== TC.lineCount) return true;
            if (x.lines.some(l => !TC.lineFits(l, x.grade))) return true;
            if (new Set(x.lines.map(l => l.id)).size !== x.lines.length) return true;
        }
        return false;
    }

    /* ── 받은 장비의 결투 모습 [2026-12-02 · R631 · 사용자 질문 창 「그 줄만 빼고 싸운다」 · INTERFACE §2-17] ──
       굴림 규칙으로 설명이 안 되는 줄은 **거절하지 않고 결투에서 뺀다** — 범위를 못 찾는 줄(`item.optionRange` null — 지금 표에 없는 옛 줄 · 모르는 출처) ·
       스킬이 그 풀에 없는 발동 · 특정 스킬 +n 줄(`item.lineSkillOk`). 고유 방어력(`implicit`)은 부위 · 아이템 레벨 · 갈래가 정한 값으로 둔다(방어구 넷 · 나머지는 없다).
       검사(`validateTeam`)는 남는 줄만 세고 · 값 범위는 원래 자리(줄 번호)에서 본다 — 줄을 빼면 메인 줄 판정(`optionSources`)이 밀리기 때문이다 */
    const keptLine = (it, k) => !!item.optionRange(it, k) && item.lineSkillOk(it, k);
    const battleItem = it => ({
        ...it,
        affixes: (it.affixes ?? []).filter((_, k) => keptLine(it, k)),
        implicit: item.implicitFor(it.slot, it.ilvl, it.group ?? null),
    });
    /** 받는 장비 한 점의 줄 수 끝 — 메인 줄(일반 0 · 매직 1 · 그 위 2) + 랜덤 줄은 **지난 규칙까지의 끝 3**(10-24 전 칸 3 · 11-18 전 레전더리 3 — 옛 세이브 장비를 안 막는다) ·
     *  베이스 · 특성 줄 2 · 인챈트 1 · 받은 줄 자체는 `AFFIX_RAW_MAX` 까지(검사가 줄 수의 제곱으로 느려지지 않게) — 굴림 규칙의 구조 상수다(INTERFACE §2-17) */
    const MAIN_LINES = { normal: 0, magic: 1 }, MAIN_LINES_MAX = 2;
    const RANDOM_LINES_EVER = 3, FIXED_LINES = 2, ENCHANT_LINES = 1, AFFIX_RAW_MAX = 12;

    /** 적법성 검사 — 빈 배열 = 합법. 사유 코드는 INTERFACE §2-17. 순수 · rng 0 */
    function validateTeam(payload) {
        const out = [];
        const bad = (code, hero = null, extra = {}) => out.push({ code, ...(hero === null ? {} : { hero }), ...extra });
        const within = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
        if (!payload || !TEAM_CODE_READ.includes(payload.v) || !Array.isArray(payload.heroes) || payload.heroes.length !== teamSize) {
            bad('format');
            return out;
        }
        // 받은 문자열은 화면 HTML 로 들어간다 — 태그 · 속성을 열 수 있는 글자는 어디에도 못 들어온다 (이름 · 장비 이름 · 아무 칸)
        const texts = [];
        const walk = v => { if (typeof v === 'string') texts.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
        walk(payload.heroes);
        if (texts.some(s => UNSAFE_TEXT.test(s))) bad('text');
        payload.heroes.forEach((entry, i) => {
            const source = entry?.hero;
            if (!source || typeof source !== 'object' || !Array.isArray(entry.gear) || !RANKS.includes(entry.rank)) { bad('format', i); return; }
            const h = { ...source, mastery: hero.migrateMasteryRanks(source) };
            // 초상 id 는 `<직업>_<번호>` 모양뿐이다(`hero.rollFace`) — 그림 경로로 들어가는 칸이다
            if (h.face != null && !(typeof h.face === 'string' && h.face.startsWith(`${h.cls}_`) && Number.isInteger(Number(h.face.slice(h.cls.length + 1))))) bad('format', i);
            if (!hero.mainClasses.includes(h.cls)) bad('class', i);
            if (!within(h.level, 1, B.hero_level_cap)) { bad('level', i); return; }   // 아래 검사는 레벨을 믿고 본다
            if (!h.stats || typeof h.stats !== 'object' || Object.values(h.stats).some(v => !within(v, 0, B.hero_attr_max))) bad('stats', i);
            // 일곱 칸의 합 ≤ 생성 끝 × 칸 수 + 별 — 성장 고블린이 만렙 뒤 별까지 받은 끝 (R631 · 10-30 전 영웅은 칸 하나가 19 · 20 일 수 있어 칸마다는 안 본다)
            else if (hero.statIds.reduce((s, id) => s + (h.stats[id] ?? 0), 0) > hero.statIds.length * B.hero_attr_roll_max + B.hero_star_max) bad('stats', i, { detail: 'sum' });
            // 마스터리 — 그 영웅의 트리 · 랭크 상한 · 해금 레벨 · 줄 합 상한(R473) · 포인트 예산
            const nodes = new Map(hero.masteryNodesFor(h).map(n => [n.id, n]));
            let spent = 0;
            const rowSum = {};
            for (const [id, r] of Object.entries(h.mastery ?? {})) {
                const n = nodes.get(id);
                if (!n || !within(r, 0, n.maxRank) || (r > 0 && h.level < n.unlockLevel)) bad('mastery', i, { detail: id });
                else { spent += r; const k = hero.masteryRowKey(n); rowSum[k] = (rowSum[k] ?? 0) + r; }
            }
            for (const [k, s] of Object.entries(rowSum)) if (s > B.mastery_row_points) bad('mastery', i, { detail: `${k} ${s}/${B.mastery_row_points}` });
            // 셋 중 하나(4단 · R437) — 4단 줄에 두 칸 이상 찍힌 팀은 받지 않는다
            for (const [id, r] of Object.entries(h.mastery ?? {})) { const n = nodes.get(id); if (n && r > 0 && hero.masteryPickOneBlocked(h, n)) bad('mastery', i, { detail: `${id} pickOne` }); }
            // 윗줄을 다 채워야 아랫줄(R502) — 덜 찬 윗줄 아래에 찍힌 팀은 받지 않는다
            for (const [id, r] of Object.entries(h.mastery ?? {})) { const n = nodes.get(id); if (n && r > 0 && !hero.masteryRowOpen(h, n)) bad('mastery', i, { detail: `${id} prevRow` }); }
            if (spent > masteryBudget(h.level)) bad('masteryPoints', i, { detail: `${spent}/${masteryBudget(h.level)}` });
            // 스킬 — 고유는 그 직업 풀 · 책은 책이 되는 스킬이고 책 레벨 이상 · 업그레이드는 고유 · 배운 칸만
            if (!(classSkills[h.cls] ?? []).includes(h.innate)) bad('innate', i);
            if (h.bookSkill != null && (!skill.bookable(h.bookSkill) || h.level < B.skillbook_learn_level)) bad('book', i);
            for (const [id, n] of Object.entries(h.skillLv ?? {}))
                if ((id !== h.innate && id !== h.bookSkill) || !within(n, 1, skillCapMax)) bad('skillLv', i, { detail: id });
            // 전직 — 제 직업의 갈래 · 전직 레벨 · 그 갈래의 스킬 · 포인트
            //   전직 트리(R471) — 스킬 줄(크기 + 변형 둘)은 배운 스킬이 있어야 · 공통 줄은 갈래가 있어야 · 줄마다 합 ≤ P · 배움은 무료(전직 포인트)
            const advUp = h.advanceUp ?? 0;
            const row = [advUp, ...(h.advanceVar ?? [0, 0])], com = h.advanceCommon ?? [0, 0, 0];
            const spentA = row.reduce((x, v) => x + v, 0) + com.reduce((x, v) => x + v, 0);
            if (h.advance != null) {
                const br = ADV.find(a => a.id === h.advance);
                if (!br || br.cls !== h.cls || h.level < B.advance_unlock_level
                    || (h.advanceSkill != null && !advanceSkills(br.id).includes(h.advanceSkill))
                    || !rowOk(row, 3) || !rowOk(h.advanceVar, 2) || !rowOk(h.advanceCommon, 3) || ((advUp > 0 || h.advanceVar) && !h.advanceSkill)) bad('advance', i);
                if (spent + spentA > masteryBudget(h.level)) bad('masteryPoints', i, { detail: `${spent + spentA}/${masteryBudget(h.level)}` });
            } else if (h.advanceSkill != null || advUp || h.advanceVar || h.advanceCommon) bad('advance', i);
            // 장비 — 위치 · 부위 · 무기군 · 착용 요구 · 강화 · 옵션 수치 범위
            const seen = new Set();
            for (const g of entry.gear) {
                const p = POS.find(x => x.id === g?.pos), it = g?.item;
                // 아이템 레벨 끝 = 만렙 — 모든 굴림(`item.rollGear`)이 만렙에서 자른다 (R631 — ~~끝 없음~~ · 성장 옵션 범위가 끝없이 컸다)
                if (!p || seen.has(p.id) || !it || it.slot !== p.part || (it.slot === 'weapon' && !item.groupOf(it)) || !within(it.ilvl, 1, B.hero_level_cap)) {
                    bad('slot', i, { pos: g?.pos ?? null });
                    continue;
                }
                seen.add(p.id);
                if (item.canEquip(h, it)) bad('reqLevel', i, { pos: p.id });
                const up = it.up ?? 0;
                if (!within(up, 0, upgradeCeiling) || (up > 0 && !item.upgradeable(it))) bad('up', i, { pos: p.id });
                const great = it.great ?? 0;   // 대성공 횟수 — 0 이상 · 단계 이하의 정수(2026-11-15 · R505 · 코드로 몫을 부풀리지 못하게)
                if (!Number.isInteger(great) || !within(great, 0, up)) bad('up', i, { pos: p.id, detail: 'great' });
                // 희귀도 · 죄종 · 줄 구조 (R631) — 줄이 끝을 넘으면 줄마다의 검사로 안 들어간다(받은 줄 수의 제곱으로 느려지지 않게)
                const lines = it.affixes ?? [], sins = it.sins ?? [];
                const mains = MAIN_LINES[it.rarity] ?? MAIN_LINES_MAX;
                if (!item.rarities.includes(it.rarity) || !Array.isArray(lines) || lines.length > AFFIX_RAW_MAX) { bad('lines', i, { pos: p.id }); continue; }
                // 죄종은 둘까지(희귀도와 무관 — 옛 장비 · 둘 = 레어 이상의 끝) · 표에 있는 죄종 · 겹치지 않게 — 작전 카드가 장비 죄종을 센다
                if (!Array.isArray(sins) || sins.length > MAIN_LINES_MAX || new Set(sins).size !== sins.length || sins.some(s => !item.sinIds.includes(s))) bad('lines', i, { pos: p.id, detail: 'sins' });
                const kinds = { fixed: new Set(), ench: 0, family: new Set() };
                let dup = false;
                lines.forEach((a, k) => {
                    if (!a || !keptLine(it, k)) return;
                    const key = a.ench ? null : a.src === 'fixed' ? a.stat : `${a.src}:${a.stat}`;
                    const box = a.ench ? null : a.src === 'fixed' ? kinds.fixed : kinds.family;
                    if (a.ench) kinds.ench++;
                    else if (box.has(key)) dup = true;
                    else box.add(key);
                });
                if (dup || kinds.fixed.size > FIXED_LINES || kinds.ench > ENCHANT_LINES || kinds.family.size > mains + RANDOM_LINES_EVER) bad('lines', i, { pos: p.id, detail: 'count' });
                lines.forEach((a, k) => {
                    // 범위를 못 찾는 줄 · 풀에 없는 스킬 줄은 결투에서 뺀다 — 여기서 안 보고(`battleItem`) 남는 줄만 값을 본다 (R631 — ~~막지 않고 그대로 싸운다~~)
                    if (!a || !keptLine(it, k)) return;
                    const r = item.optionRange(it, k);
                    // 옛 표 범위도 받는다 — 단어 범위(R436) 전에 굴린 옛 장비는 값이 표 양끝 사이에 있다 (2026-11-11)
                    //   발동 레벨 줄(`level: true` · R567)은 스킬 레벨을 잰다 — 전투가 읽는 값(`procSkillLevel`)과 같다 · 확률이 고정값과 다른 옛 줄은 범위가 null 이라 위에서 빠졌다
                    const val = r.level ? item.procSkillLevel(a.skillLv) : a.v;
                    const inside = x => !!x && val >= Math.min(x.min, x.max) && val <= Math.max(x.min, x.max);
                    if (typeof a.v !== 'number' || !(inside(r) || inside(item.optionTableRange(it, k)))) bad('option', i, { pos: p.id, detail: a.stat });
                });
            }
        });
        // 물약 · 작전 카드 [2026-11-13 · R460 · 카드 2026-11-25 · R586] — 판 2 ~ 4 가 물약을 · **판 3 · 4 만** 카드를 싣는다(판 1 은 물약 · 전술 없는 팀 · 판 2 의 옛 전술 칸은 안 본다 · 판 3 은 칸 키를 `slotsOf` 로 바꿔 본다).
        //   칸 수의 끝은 건물을 다 지었을 때다
        if (payload.v >= 2) {
            const pots = payload.potions, hp = payload.potionHp, tc = payload.tactic;
            const slotsOk = payload.v < 3 || (!!tc && typeof tc === 'object' && !!tc.slots && typeof tc.slots === 'object' && !Array.isArray(tc.slots));
            if (!Array.isArray(pots) || !(hp === null || typeof hp === 'number') || !slotsOk) bad('format');
            else {
                if (pots.length > potionSlotCeiling || pots.some(id => id !== null && !potionById[id]) || !(hp === null || (hp > 0 && hp < 1))) bad('potion');
                if (payload.v >= 3 && tacticBad(slotsOf(payload))) bad('tactic');
            }
        }
        return out;
    }

    /** `prefix` = uid 앞머리(기본 'ghost') — 두 쪽을 다 팀 코드로 세우는 판정(`state.arenaJudge` · `tagJudge`)은 내 쪽을 'mine' 으로 들여 uid 가 안 겹친다 (2026-12-01 · R625) */
    function importTeam(payload, codex = {}, prefix = 'ghost') {
        const problems = validateTeam(payload);
        if (problems.length) return { ok: false, problems };
        const items = {}, ranks = {};
        const heroes = payload.heroes.map((entry, i) => {
            // 정해진 영웅 칸만 들인다 — 코드에 덧붙은 다른 칸은 버린다
            const src = clone(entry.hero);
            if (src.mastery) src.mastery = hero.migrateMasteryRanks(src);
            const h = { ...Object.fromEntries(HERO_KEYS.filter(k => k in src).map(k => [k, src[k]])), uid: `${prefix}-${i}`, xp: 0, masteryPoints: 0, equipped: {} };
            entry.gear.forEach((g, j) => {
                // 결투 모습 — 범위 · 풀 밖 줄은 빼고 고유 방어력은 규칙 값 (R631 · `battleItem`)
                const it = { ...battleItem(clone(g.item)), uid: `${prefix}-gear-${i}-${j}` };
                items[it.uid] = it;
                h.equipped[g.pos] = it.uid;
            });
            ranks[h.uid] = entry.rank;
            return h;
        });
        // 전투 능력치는 여기서 다시 계산한다 — payload 에는 능력치가 없다(올린 쪽 숫자를 안 믿는다) · 전술도 다시 잰다 · 물약은 표에서 (R460)
        return { ok: true, team: snapshotTeam(heroes, items, ranks, { codex, tactic: ghostTactic(payload, heroes, items) }), loadout: ghostLoadout(payload) };
    }

    function fightTagSeries(parties, opponents, rng) {
        if (parties.length !== 3 || opponents.length !== 3) throw new Error('arena: expected three parties per side');
        const rounds = [];
        let win = 0, loss = 0;
        for (let slot = 0; slot < 3 && win < 2 && loss < 2; slot++) {
            const mine = parties[slot], other = opponents[slot];
            const result = fight(mine.team, other.team, rng, mine.loadout, other.loadout);
            const outcome = result.reason === 'timeout' ? 'draw' : result.won ? 'win' : 'loss';
            if (outcome === 'win') win++;
            if (outcome === 'loss') loss++;
            rounds.push({ no: mine.no, opposingNo: other.no, team: mine.team, opponent: other.team, outcome, result });
        }
        return { rounds, win, loss, outcome: win === 2 ? 'win' : loss === 2 ? 'loss' : 'draw' };
    }

    return {
        teamSize, tiers: TIERS.map(t => clone(t)), floors: clone(FLOORS),
        snapshotTeam, rollOpponent, fight, fightTagSeries,
        rollTierOpponent, rollFloorOpponent, floorLoadout, rollRatedCandidates, pickRated, pickNearest, tierOfRating, kitOfRating: r => clone(kitOfRating(r)),
        exportTeam, validateTeam, importTeam,
        // 차림 하나로 AI 팀 하나 — 탐험 상단 의뢰의 습격 팀(state 가 그 판 차림을 넘긴다 · 2026-11-26 · R590 · INTERFACE §2-17) · rng 순서는 `rollTierOpponent` 와 같은 길
        rollKit: (T, rng, taken = []) => rollKit(T, rng, taken, null, null),
    };
}

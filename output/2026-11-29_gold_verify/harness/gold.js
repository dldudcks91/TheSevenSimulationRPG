/**
 * 골드 검증 하네스 (2026-11-29 · PLAN_gold_curve) — sim.js campaign 을 본뜬다. 저장소 밖 사본 전용.
 *   ?seeds=1-16&runs=900&until=5051
 * 장마다: 분 · 처치 골드 · 드롭 판매가치(팔았다면) · 의뢰 골드 · 미션 골드 · 물약 지출 · 드롭 수 · 처치 수 · 드롭 아이템 레벨 평균
 */
import { loadData, buildSystems, D } from '../ui/data.js';
import { makeRng } from '../game_logic/rng.js';

const NOW = 1_700_000_000_000;
const q = new URLSearchParams(location.search);
const parseList = (spec, fb) => String(spec ?? fb).split(',').flatMap(p => {
    const m = p.trim().match(/^(\d+)-(\d+)$/);
    return m ? Array.from({ length: Number(m[2]) - Number(m[1]) + 1 }, (_, i) => Number(m[1]) + i) : [Number(p)];
}).filter(Number.isFinite);
const sum = (xs, f) => xs.reduce((a, x) => a + f(x), 0);

const atkOf = c => c.atk_physical ?? c.atk_magic ?? { min: 0, max: 0 };
const scoreOf = (c, slot) => slot === 'weapon' ? (atkOf(c).min + atkOf(c).max) / 2 / (c.action_period || 1) : c.defense;
const dbg = {};
const BOT_KINDS = new Set(['kill', 'elite', 'boss', 'salvage', 'collect']);

function run(SYS, B, seed, runs, until, potionStock) {
    const G = SYS.game.newGame(seed, SYS.hero.rollStartParty(makeRng(1000 + seed), B.party_size_max), NOW);
    for (const b of SYS.construction.list) if (['tavern', 'shop'].includes(b.id)) G.buildings[b.id] = b.maxRank;
    const party = () => SYS.game.partyOf(G).map(uid => SYS.game.heroById(G, uid)).filter(Boolean);
    const ch = {};
    const C = c => (ch[c] ??= { min: 0, kill: 0, sale: 0, comm: 0, commN: 0, mission: 0, potion: 0, drops: 0, kills: 0, ilvlSum: 0, runs: 0, wins: 0, endMin: null, lvEnd: null });
    let t = 0;
    const stall = {};
    for (let n = 1; n <= runs; n++) {
        const stageId = D.stageOrder.find(id => !G.progress.cleared.includes(id)) ?? D.stageOrder.at(-1);
        const c = D.stages[stageId].chapter;
        const r = SYS.game.resolveBattle(G, stageId, NOW);
        if (!r.ok) throw new Error(`seed ${seed} run ${n} ${stageId} ${r.err}`);
        const rp = r.report, row = C(c);
        const sec = rp.durationSec + B.repeat_restart_sec;
        t += sec; row.min += sec / 60; row.runs++; if (rp.won) row.wins++;
        row.kill += rp.gold;
        row.kills += sum(rp.contrib ?? [], x => x.kills ?? 0);
        for (const uid of rp.drops) {
            const it = G.items[uid];
            if (!it || it.box) continue;
            row.drops++; row.ilvlSum += it.ilvl ?? 0;
            row.sale += SYS.game.shopSellGold(it) ?? 0;
        }
        // 메인미션
        SYS.game.mainMissionSync(G);
        let g0 = G.resources.gold;
        for (const m of SYS.game.mainMissionState(G).claimable) SYS.game.mainMissionClaim(G, m.id);
        row.mission += G.resources.gold - g0;
        // 의뢰 — 봇이 채울 수 있는 종류만 · 목표당 골드가 큰 것부터
        if (SYS.game.commissionFill(G).ok) {
            for (const card of SYS.game.commissionState(G).cards.filter(x => x.done)) {
                const res = SYS.game.commissionClaim(G, card.no);
                if (res.ok) { row.comm += res.gold; row.commN++; }
            }
            // 8판 동안 진행이 없으면 포기 — 다른 장소 · 지난 장 카드가 자리를 막지 않게
            for (const card of SYS.game.commissionState(G).cards.filter(x => x.taken && !x.done)) {
                const s = stall[card.no] ??= { have: card.have, n: 0 };
                if (card.have > s.have) { s.have = card.have; s.n = 0; } else if (++s.n >= 8) { SYS.game.commissionDrop(G, card.no); row.commDrop = (row.commDrop ?? 0) + 1; }
            }
            // 봇이 못 채우는 카드(고용 · 책 · 재료 · 강화 · 제작)는 받고 바로 포기해 그 자리를 새로 굴린다 — 사람이 하는 「무료 리롤」(GAME_DESIGN §10 「의뢰 세부」 ②)
            for (let k = 0; k < 8; k++) {
                const S1 = SYS.game.commissionState(G);
                if (S1.taken >= S1.slots) break;
                const junk = S1.cards.find(x => x.canTake && !BOT_KINDS.has(x.kind));
                if (!junk || S1.cards.some(x => x.canTake && BOT_KINDS.has(x.kind))) break;
                if (SYS.game.commissionTake(G, junk.no).ok) SYS.game.commissionDrop(G, junk.no); else break;
                row.commReroll = (row.commReroll ?? 0) + 1;
            }
            const S = SYS.game.commissionState(G);
            const pick = S.cards.filter(x => x.canTake && BOT_KINDS.has(x.kind)).sort((a, b) => b.gold / b.need - a.gold / a.need);
            for (const card of pick.slice(0, Math.max(0, S.slots - S.taken))) SYS.game.commissionTake(G, card.no);
        }
        // 상자 · 장착 · 분해
        for (const uid of G.stash.slice()) if (G.items[uid]?.box) SYS.game.moveToBag(G, uid, 1);
        const ps = party();
        for (let k = 0; ps.length && k < 200; k++) {
            const uid = G.bags.flat().find(u => G.items[u]?.box);
            if (!uid || !SYS.game.openBox(G, uid, ps[k % ps.length].uid).ok) break;
        }
        for (const uid of G.bags.flat()) {
            const it = G.items[uid];
            if (!it || SYS.game.holderOf(G, uid) !== 'bag') continue;
            let best = null;
            for (const h of party()) {
                const pos = SYS.game.equipTarget(h, it);
                if (!pos || SYS.item.canEquip(h, it)) continue;
                if (it.slot === 'weapon' && ![].concat(D.weaponGroups[it.group]?.classes ?? []).includes(h.cls)) continue;
                const now = SYS.game.heroCombat(G, h), next = SYS.game.heroCombatIf(G, h, uid);
                if (it.slot === 'weapon' && next.basic_attack !== now.basic_attack) continue;
                const gain = scoreOf(next, it.slot) - scoreOf(now, it.slot);
                if ((gain > 0 || (gain === 0 && !h.equipped[pos])) && (!best || gain > best.gain)) best = { h, gain };
            }
            if (best) SYS.game.equip(G, best.h.uid, uid);
        }
        for (const uid of G.bags.flat()) SYS.game.salvage(G, uid);
        // 마스터리
        for (const h of party()) for (;;) {
            const node = SYS.game.masteryState(G, h.uid)?.nodes.find(x => x.canLearn);
            if (!node || !SYS.game.learnMastery(G, h.uid, node.id).ok) break;
        }
        // 물약 — 살 수 있는 가장 높은 단계를 재고 potionStock 까지
        const list = (SYS.game.shopState(G, NOW)?.potions ?? []).slice().sort((a, b) => b.tier - a.tier);
        if (list.length) {
            const p = list[0];
            g0 = G.resources.gold;
            while ((G.potions?.[p.id] ?? 0) < potionStock && SYS.game.shopPotionBuy(G, p.id).ok) {}
            row.potion += g0 - G.resources.gold;
        }
        if (q.get('debug') && (row.runs === 3 || row.runs === 12)) {
            const S2 = SYS.game.commissionState(G);
            (dbg[c] ??= []).push({ run: row.runs, slots: S2.slots, taken: S2.taken, open: S2.open, cards: S2.cards.map(x => [x.kind, x.axis, x.ref, x.need, x.gold, x.taken, x.have, x.canTake]) });
        }
        if (D.stages[stageId].boss_grade === 'chapter_boss' && rp.won && row.endMin == null) {
            row.endMin = t / 60; row.lvEnd = sum(party(), h => h.level) / party().length;
        }
        if (until != null && G.progress.cleared.includes(until)) break;
    }
    return { seed, t: t / 60, reached: G.progress.cleared.length, goldLeft: G.resources.gold, ch };
}

const head = document.getElementById('head');
try {
    await loadData('../data/');
    const SYS = buildSystems(D);
    const B = D.balance;
    const seeds = parseList(q.get('seeds'), '1-8');
    const runs = Number(q.get('runs') ?? 900), until = q.get('until') ? Number(q.get('until')) : 5051;
    const stock = Number(q.get('stock') ?? 30);
    const out = seeds.map(s => run(SYS, B, s, runs, until, stock));
    document.getElementById('sim').textContent = JSON.stringify({ seeds, runs, until, stock, out, dbg });
    head.textContent = `GOLD ok ${out.length}`;
    document.title = `GOLD ok ${out.length}`;
} catch (e) {
    document.getElementById('err').textContent = String(e?.stack ?? e);
    document.title = 'GOLD FAIL';
}

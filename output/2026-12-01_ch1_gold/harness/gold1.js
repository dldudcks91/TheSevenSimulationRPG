/**
 * 1장 골드 하네스 (2026-12-01 · 골드커브 논의) — output/2026-11-29_gold_verify/harness/gold.js 를 1장용으로 고쳤다. 저장소 밖 사본 전용.
 *   ?seeds=1-24&farm=15
 * 1) 진행: 첫 미클리어 칸을 차례로 · 1장 보스(1051) 깨면 멈춘다 — 칸마다 판 · 승 · 분 · 처치 골드 · 처치 수 · 드롭 판매가치(팔았다면)
 *    의뢰 = 봇이 채울 수 있는 종류만(처치 · 정예 · 보스 · 분해 · 수집) · 받은 카드마다 종류 · 목표 · 골드
 * 2) 파밍: 1장 보스 직후 파티로 1장 칸마다 farm 판 반복 — 판당 골드 · 분 · 판매가치
 * 건물 = 1장에 서는 r1 (창고 · 선술집 · 상단 · 대장간 · 지휘 천막 · 도서관) 을 공짜로 세워 둔다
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
const BOT_KINDS = new Set(['kill', 'elite', 'boss', 'salvage', 'collect']);
const R1 = ['storage', 'tavern', 'shop', 'forge', 'command', 'library'];

function tidy(SYS, G, party, allowEquip) {
    for (const uid of G.stash.slice()) if (G.items[uid]?.box) SYS.game.moveToBag(G, uid, 1);
    const ps = party();
    for (let k = 0; ps.length && k < 200; k++) {
        const uid = G.bags.flat().find(u => G.items[u]?.box);
        if (!uid || !SYS.game.openBox(G, uid, ps[k % ps.length].uid).ok) break;
    }
    if (allowEquip) for (const uid of G.bags.flat()) {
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
    for (const h of party()) for (;;) {
        const node = SYS.game.masteryState(G, h.uid)?.nodes.find(x => x.canLearn);
        if (!node || !SYS.game.learnMastery(G, h.uid, node.id).ok) break;
    }
}

function dropSale(SYS, G, rp, row) {
    for (const uid of rp.drops) {
        const it = G.items[uid];
        if (!it) continue;
        if (it.box) { row.boxes = (row.boxes ?? 0) + 1; continue; }
        row.drops++; row.ilvlSum += it.ilvl ?? 0;
        row.sale += SYS.game.shopSellGold(it) ?? 0;
        const g = it.grade ?? it.rarity ?? '?';
        (row.saleBy ??= {})[g] = (row.saleBy[g] ?? 0) + (SYS.game.shopSellGold(it) ?? 0);
        (row.nBy ??= {})[g] = (row.nBy[g] ?? 0) + 1;
    }
}

function run(SYS, B, seed, farmN, potionStock) {
    const G = SYS.game.newGame(seed, SYS.hero.rollStartParty(makeRng(1000 + seed), B.party_size_max), NOW);
    for (const b of SYS.construction.list) if (R1.includes(b.id)) G.buildings[b.id] = Math.max(G.buildings[b.id] ?? 0, 1);
    const party = () => SYS.game.partyOf(G).map(uid => SYS.game.heroById(G, uid)).filter(Boolean);
    const ch1 = D.stageOrder.filter(id => D.stages[id].chapter === 1);
    const st = {}, farm = {}, cards = [];
    const S = id => (st[id] ??= { runs: 0, wins: 0, min: 0, kill: 0, kills: 0, sale: 0, drops: 0, ilvlSum: 0 });
    let t = 0, comm = 0, commN = 0, mission = 0, potion = 0, endMin = null, lvEnd = null;
    const stall = {};
    for (let n = 1; n <= 400; n++) {
        const stageId = ch1.find(id => !G.progress.cleared.includes(id));
        if (!stageId) break;
        const r = SYS.game.resolveBattle(G, stageId, NOW);
        if (!r.ok) throw new Error(`seed ${seed} run ${n} ${stageId} ${r.err}`);
        const rp = r.report, row = S(stageId);
        const sec = rp.durationSec + B.repeat_restart_sec;
        t += sec; row.min += sec / 60; row.runs++; if (rp.won) row.wins++;
        row.kill += rp.gold;
        row.kills += sum(rp.contrib ?? [], x => x.kills ?? 0);
        dropSale(SYS, G, rp, row);
        SYS.game.mainMissionSync(G);
        let g0 = G.resources.gold;
        for (const m of SYS.game.mainMissionState(G).claimable) SYS.game.mainMissionClaim(G, m.id);
        mission += G.resources.gold - g0;
        if (SYS.game.commissionFill(G).ok) {
            for (const card of SYS.game.commissionState(G).cards.filter(x => x.done)) {
                const res = SYS.game.commissionClaim(G, card.no);
                if (res.ok) { comm += res.gold; commN++; cards.push([card.kind, card.axis, card.ref, card.need, res.gold, Math.round(t / 60)]); }
            }
            for (const card of SYS.game.commissionState(G).cards.filter(x => x.taken && !x.done)) {
                const s = stall[card.no] ??= { have: card.have, n: 0 };
                if (card.have > s.have) { s.have = card.have; s.n = 0; } else if (++s.n >= 8) SYS.game.commissionDrop(G, card.no);
            }
            for (let k = 0; k < 8; k++) {
                const S1 = SYS.game.commissionState(G);
                if (S1.taken >= S1.slots) break;
                const junk = S1.cards.find(x => x.canTake && !BOT_KINDS.has(x.kind));
                if (!junk || S1.cards.some(x => x.canTake && BOT_KINDS.has(x.kind))) break;
                if (SYS.game.commissionTake(G, junk.no).ok) SYS.game.commissionDrop(G, junk.no); else break;
            }
            const S2 = SYS.game.commissionState(G);
            const pick = S2.cards.filter(x => x.canTake && BOT_KINDS.has(x.kind)).sort((a, b) => b.gold / b.need - a.gold / a.need);
            for (const card of pick.slice(0, Math.max(0, S2.slots - S2.taken))) SYS.game.commissionTake(G, card.no);
        }
        tidy(SYS, G, party, true);
        const list = (SYS.game.shopState(G, NOW)?.potions ?? []).slice().sort((a, b) => b.tier - a.tier);
        if (list.length) {
            const p = list[0];
            g0 = G.resources.gold;
            while ((G.potions?.[p.id] ?? 0) < potionStock && SYS.game.shopPotionBuy(G, p.id).ok) {}
            potion += g0 - G.resources.gold;
        }
        if (D.stages[stageId].boss_grade === 'chapter_boss' && rp.won && endMin == null) {
            endMin = t / 60; lvEnd = sum(party(), h => h.level) / party().length;
        }
    }
    // 파밍 — 1장 보스 직후 파티 · 장비 갱신 없이 · 물약은 그대로 둔다
    if (endMin != null) for (const id of ch1) {
        const row = (farm[id] = { runs: 0, wins: 0, min: 0, kill: 0, kills: 0, sale: 0, drops: 0, ilvlSum: 0 });
        for (let k = 0; k < farmN; k++) {
            const r = SYS.game.resolveBattle(G, id, NOW);
            if (!r.ok) { row.err = r.err; break; }
            const rp = r.report;
            row.runs++; if (rp.won) row.wins++;
            row.min += (rp.durationSec + B.repeat_restart_sec) / 60;
            row.kill += rp.gold;
            row.kills += sum(rp.contrib ?? [], x => x.kills ?? 0);
            dropSale(SYS, G, rp, row);
            for (const uid of G.bags.flat()) SYS.game.salvage(G, uid);
        }
    }
    return { seed, t: t / 60, endMin, lvEnd, comm, commN, mission, potion, goldLeft: G.resources.gold, st, farm, cards };
}

const head = document.getElementById('head');
try {
    await loadData('../data/');
    const SYS = buildSystems(D);
    const B = D.balance;
    const seeds = parseList(q.get('seeds'), '1-8');
    const farmN = Number(q.get('farm') ?? 15), stock = Number(q.get('stock') ?? 30);
    const out = [];
    for (const s of seeds) { out.push(run(SYS, B, s, farmN, stock)); document.title = `GOLD1 run ${out.length}/${seeds.length}`; await new Promise(r => setTimeout(r, 0)); }
    document.getElementById('sim').textContent = JSON.stringify({ seeds, farmN, stock, restart: B.repeat_restart_sec, out });
    head.textContent = `GOLD1 ok ${out.length}`;
    document.title = `GOLD1 ok ${out.length}`;
} catch (e) {
    document.getElementById('err').textContent = String(e?.stack ?? e);
    document.title = 'GOLD1 FAIL';
}

/**
 * 연구소 효율 측정 하네스 (2026-11-29) — 저장소 밖 사본(snap/src/dev/) 전용 · game_logic 을 읽기만 한다.
 *   ?mode=camp&seeds=1-16&runs=900&until=5051   — 원정 캠페인(gold_verify gold.js 와 같은 봇) · 장마다 분 · 골드 · 경험치 · 책 · 재료 출처별
 *   ?mode=probe                                  — 연구소 줄마다 설정(기본 · 보통 · 최고)으로 실제 labSettle 을 돌려 시간당 산출을 잰다
 *   ?mode=stats&n=20000                          — 영웅 능력치 분포(셋의 합 → 단계)
 */
import { loadData, buildSystems, D } from '../ui/data.js';
import { makeRng } from '../game_logic/rng.js';

const NOW = 1_700_000_000_000;
const HOUR = 3600 * 1000;
const q = new URLSearchParams(location.search);
const parseList = (spec, fb) => String(spec ?? fb).split(',').flatMap(p => {
    const m = p.trim().match(/^(\d+)-(\d+)$/);
    return m ? Array.from({ length: Number(m[2]) - Number(m[1]) + 1 }, (_, i) => Number(m[1]) + i) : [Number(p)];
}).filter(Number.isFinite);
const sum = (xs, f) => xs.reduce((a, x) => a + f(x), 0);

const atkOf = c => c.atk_physical ?? c.atk_magic ?? { min: 0, max: 0 };
const scoreOf = (c, slot) => slot === 'weapon' ? (atkOf(c).min + atkOf(c).max) / 2 / (c.action_period || 1) : c.defense;
const BOT_KINDS = new Set(['kill', 'elite', 'boss', 'salvage', 'collect']);
const MATS = ['iron_ore', 'timber', 'herb', 'dust'];
const snapMats = G => Object.fromEntries(MATS.map(k => [k, G.materials?.[k] ?? 0]));
const diffMats = (a, b) => Object.fromEntries(MATS.map(k => [k, b[k] - a[k]]));
const bookTotal = G => sum(Object.values(G.books ?? {}), n => n);
const addTo = (acc, d) => { for (const [k, v] of Object.entries(d)) acc[k] = (acc[k] ?? 0) + v; };

function camp(SYS, B, seed, runs, until, potionStock) {
    const G = SYS.game.newGame(seed, SYS.hero.rollStartParty(makeRng(1000 + seed), B.party_size_max), NOW);
    for (const b of SYS.construction.list) if (['tavern', 'shop'].includes(b.id)) G.buildings[b.id] = b.maxRank;
    const party = () => SYS.game.partyOf(G).map(uid => SYS.game.heroById(G, uid)).filter(Boolean);
    const SKD = SYS.skill.defs;
    const ch = {};
    const C = c => (ch[c] ??= { min: 0, kill: 0, sale: 0, comm: 0, commN: 0, mission: 0, drops: 0, kills: 0, ilvlSum: 0, runs: 0, wins: 0,
        xpSum: 0, heroN: 0, lvStart: null, lvEnd: null, endMin: null,
        bookDrop: 0, bookLevel: 0, bookMission: 0, bookComm: 0, bookInnate: 0, bookClass: 0, bookIds: {},
        matSalvage: {}, matMission: {}, matComm: {}, matBattle: {}, salvN: 0, salvRarity: {} });
    let t = 0;
    const stall = {};
    for (let n = 1; n <= runs; n++) {
        const stageId = D.stageOrder.find(id => !G.progress.cleared.includes(id)) ?? D.stageOrder.at(-1);
        const c = D.stages[stageId].chapter;
        const row = C(c);
        const ps0 = party();
        if (row.lvStart == null) row.lvStart = sum(ps0, h => h.level) / ps0.length;
        const m0 = snapMats(G);
        const r = SYS.game.resolveBattle(G, stageId, NOW);
        if (!r.ok) throw new Error(`seed ${seed} run ${n} ${stageId} ${r.err}`);
        const rp = r.report;
        addTo(row.matBattle, diffMats(m0, snapMats(G)));
        const sec = rp.durationSec + B.repeat_restart_sec;
        t += sec; row.min += sec / 60; row.runs++; if (rp.won) row.wins++;
        row.kill += rp.gold;
        row.kills += sum(rp.contrib ?? [], x => x.kills ?? 0);
        // 경험치 — 리포트 R.xp(영웅마다 받은 양) · 파티 영웅 수로 나눠 한 명 몫
        const xs = Object.values(rp.xp ?? {});
        row.xpSum += sum(xs, x => x); row.heroN += ps0.length;
        // 책 — 처치(uid 없음) · 첫 책(uid 있음)
        const innates = new Set(ps0.map(h => h.innate)), classes = new Set(ps0.map(h => h.cls));
        for (const b of rp.books ?? []) {
            if (b.uid) { row.bookLevel++; continue; }
            row.bookDrop++;
            row.bookIds[b.id] = (row.bookIds[b.id] ?? 0) + 1;
            if (innates.has(b.id)) row.bookInnate++;
            const d = SKD[b.id];
            if (d && d.ownerKind === 'job' && classes.has(d.ownerId)) row.bookClass++;
        }
        for (const uid of rp.drops) {
            const it = G.items[uid];
            if (!it || it.box) continue;
            row.drops++; row.ilvlSum += it.ilvl ?? 0;
            row.sale += SYS.game.shopSellGold(it) ?? 0;
        }
        // 메인미션
        SYS.game.mainMissionSync(G);
        let g0 = G.resources.gold, b0 = bookTotal(G), mm0 = snapMats(G);
        for (const m of SYS.game.mainMissionState(G).claimable) SYS.game.mainMissionClaim(G, m.id);
        row.mission += G.resources.gold - g0; row.bookMission += bookTotal(G) - b0; addTo(row.matMission, diffMats(mm0, snapMats(G)));
        // 의뢰 (gold.js 와 같은 봇)
        b0 = bookTotal(G); mm0 = snapMats(G);
        if (SYS.game.commissionFill(G).ok) {
            for (const card of SYS.game.commissionState(G).cards.filter(x => x.done)) {
                const res = SYS.game.commissionClaim(G, card.no);
                if (res.ok) { row.comm += res.gold; row.commN++; }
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
            const S = SYS.game.commissionState(G);
            const pick = S.cards.filter(x => x.canTake && BOT_KINDS.has(x.kind)).sort((a, b) => b.gold / b.need - a.gold / a.need);
            for (const card of pick.slice(0, Math.max(0, S.slots - S.taken))) SYS.game.commissionTake(G, card.no);
        }
        row.bookComm += bookTotal(G) - b0; addTo(row.matComm, diffMats(mm0, snapMats(G)));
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
        const ms0 = snapMats(G);
        for (const uid of G.bags.flat()) {
            const it = G.items[uid];
            if (it && !it.box) { row.salvN++; row.salvRarity[it.rarity] = (row.salvRarity[it.rarity] ?? 0) + 1; }
            SYS.game.salvage(G, uid);
        }
        addTo(row.matSalvage, diffMats(ms0, snapMats(G)));
        for (const h of party()) for (;;) {
            const node = SYS.game.masteryState(G, h.uid)?.nodes.find(x => x.canLearn);
            if (!node || !SYS.game.learnMastery(G, h.uid, node.id).ok) break;
        }
        const list = (SYS.game.shopState(G, NOW)?.potions ?? []).slice().sort((a, b) => b.tier - a.tier);
        if (list.length) {
            const p = list[0];
            while ((G.potions?.[p.id] ?? 0) < potionStock && SYS.game.shopPotionBuy(G, p.id).ok) {}
        }
        const pe = party();
        row.lvEnd = sum(pe, h => h.level) / pe.length;
        if (D.stages[stageId].boss_grade === 'chapter_boss' && rp.won && row.endMin == null) row.endMin = t / 60;
        if (until != null && G.progress.cleared.includes(until)) break;
    }
    for (const r of Object.values(ch)) r.bookDistinct = Object.keys(r.bookIds).length;
    return { seed, t: t / 60, reached: G.progress.cleared.length, ch };
}

/* ── 연구소 줄 탐침 ── 실제 labRegister · labSettle 로 잰다 */
const LINE_STATS = { res: ['vit', 'luck'], visit: ['cha', 'ldr'], train: ['ldr'], gamble: ['cha', 'luck'], lib: ['cha', 'int'], forge: ['str', 'luck'] };
function setupProbe(SYS, B, line, cfg) {
    const G = SYS.game.newGame(7, SYS.hero.rollStartParty(makeRng(1007), B.party_size_max), NOW);
    for (const b of SYS.construction.list) G.buildings[b.id] = b.maxRank;   // 문은 다 연다
    G.buildings.resource = cfg.rank;                                         // 연구소 랭크 = 지점 레벨 상한
    G.labNodes = { ...cfg.nodes };
    G.resources.gold = 0;
    G.materials = {};
    const rng = makeRng(99);
    // 등록할 영웅 — 파티 영웅(시작 장비가 있다) 먼저 · 모자라면 굴린 영웅 · 훈련은 굴린 영웅만(파티 영웅 하나는 상한을 여는 윗 레벨)
    const party = SYS.game.partyOf(G).map(uid => SYS.game.heroById(G, uid));
    const hs = [];
    for (let i = 0; i < cfg.heroes; i++) {
        let h = line !== 'train' ? party[i] : null;
        if (!h) {
            h = SYS.hero.rollHeroOf(rng, SYS.hero.mainClasses[i % SYS.hero.mainClasses.length]);
            h.uid = `probe_${line}_${i}`;
            G.heroes.push(h);
        }
        for (const s of LINE_STATS[line]) h.stats[s] = cfg.stat;
        if (line === 'train') { h.level = cfg.trainLv; h.xp = 0; }
        hs.push(h);
    }
    if (line === 'train') for (const p of party) { p.level = Math.min(B.hero_level_cap, cfg.trainLv + 10); p.xp = 0; }
    for (const h of hs) { const r = SYS.game.labRegister(G, h.uid, line, NOW); if (!r.ok) throw new Error(`register ${line} ${cfg.name} ${r.err}`); }
    return { G, hs };
}
function probe(SYS, B, line, cfg) {
    const { G, hs } = setupProbe(SYS, B, line, cfg);
    SYS.game.labSettle(G, NOW);
    const st = SYS.game.labState(G, NOW).lines.find(l => l.line === line);
    const cumXp = h => { let x = h.xp; for (let l = 1; l < h.level; l++) x += SYS.hero.xpNeeded(l); return x; };
    const xp0 = hs.map(cumXp);
    // 켜져 있을 때 — 한 시간씩 10번 정산(공백 상한 4시간에 안 걸린다)
    const out = { gold: 0, shards: 0, books: 0, mats: {}, tempers: 0 };
    const m0 = snapMats(G);
    for (let k = 1; k <= 10; k++) {
        const r = SYS.game.labSettle(G, NOW + k * HOUR);
        out.gold += r.gold; out.shards += r.shards; out.books += sum(Object.values(r.books), x => x);
        out.tempers += r.forge.tempers.length;
    }
    out.mats = diffMats(m0, snapMats(G));
    const xpPerHour = hs.map((h, i) => (cumXp(h) - xp0[i]) / 10);
    const per = { gold: out.gold / 10, shards: out.shards / 10, books: out.books / 10, tempers: out.tempers / 10,
        mats: Object.fromEntries(Object.entries(out.mats).map(([k, v]) => [k, v / 10])), xpPerHourPerHero: xpPerHour };
    // 꺼진 동안 24시간 — 새 판에서 정산 한 번
    let offline = null;
    {
        const { G: G2, hs: hs2 } = setupProbe(SYS, B, line, cfg);
        SYS.game.labSettle(G2, NOW);
        const mm = snapMats(G2), x0 = hs2.map(cumXp);
        const r = SYS.game.labSettle(G2, NOW + 24 * HOUR);
        offline = { gold: r.gold, shards: r.shards, books: sum(Object.values(r.books), x => x), tempers: r.forge.tempers.length, mats: diffMats(mm, snapMats(G2)),
            xpPerHero: hs2.map((h, i) => cumXp(h) - x0[i]), resourceOfflineHours: SYS.game.labState(G2, NOW + 24 * HOUR).resourceOfflineHours };
    }
    let visit = null, forge = null;
    if (line === 'visit') { const v = SYS.game.visitState(G, NOW); visit = { perHour: v.perHour, rarePct: v.rarePct, magicPct: v.magicPct, normalPct: v.normalPct }; }
    if (line === 'forge') { const f = SYS.game.forgeLabState(G, NOW + 10 * HOUR); forge = { hours: f.rows.map(r => r.hours), free: f.rows.map(r => r.free) }; }
    return { line, cfg, effects: st.effects, perHour: per, offline, visit, forge, libChance: st.production?.chance ?? null, libPerHour: st.production?.perHour ?? null, gamblePerHour: st.perHour ?? null };
}

function stats(SYS, B, n) {
    const rng = makeRng(4242);
    const tiers = ['normal', 'magic', 'rare'];
    const by = {};
    const all = [];
    for (const t of tiers) {
        by[t] = { n: 0, mean: {} };
        for (let i = 0; i < n; i++) {
            const h = SYS.hero.rollHeroOf(rng, SYS.hero.mainClasses[i % SYS.hero.mainClasses.length], t);
            by[t].n++;
            for (const [k, v] of Object.entries(h.stats)) by[t].mean[k] = (by[t].mean[k] ?? 0) + v / n;
            all.push({ t, s: h.stats });
        }
    }
    // 무작위 셋(명단 가중 60/30/10) · 여섯 명 명단에서 그 능력치 위 셋
    const W = { normal: 0.6, magic: 0.3, rare: 0.1 };
    const pickTier = u => (u < W.normal ? 'normal' : u < W.normal + W.magic ? 'magic' : 'rare');
    const pool = Object.fromEntries(tiers.map(t => [t, all.filter(x => x.t === t)]));
    const pickHero = () => { const t = pickTier(rng()); const p = pool[t]; return p[Math.floor(rng() * p.length)].s; };
    const thr = [B.lab_tier_sum_2, B.lab_tier_sum_3, B.lab_tier_sum_4, B.lab_tier_sum_5];
    const tierOf = s => 1 + thr.filter(x => s >= x).length;
    const keys = Object.keys(all[0].s);
    const res = {};
    for (const k of keys) {
        const rnd = [0, 0, 0, 0, 0, 0], top6 = [0, 0, 0, 0, 0, 0], top12 = [0, 0, 0, 0, 0, 0];
        let rs = 0, t6 = 0, t12 = 0;
        const M = 20000;
        for (let i = 0; i < M; i++) {
            const r3 = [pickHero(), pickHero(), pickHero()].reduce((a, s) => a + s[k], 0);
            rnd[tierOf(r3)]++; rs += r3;
            const six = Array.from({ length: 6 }, pickHero).map(s => s[k]).sort((a, b) => b - a);
            const s6 = six[0] + six[1] + six[2]; top6[tierOf(s6)]++; t6 += s6;
            const tw = Array.from({ length: 12 }, pickHero).map(s => s[k]).sort((a, b) => b - a);
            const s12 = tw[0] + tw[1] + tw[2]; top12[tierOf(s12)]++; t12 += s12;
        }
        res[k] = { rand3: { mean: rs / M, tiers: rnd.slice(1).map(x => x / M) }, top3of6: { mean: t6 / M, tiers: top6.slice(1).map(x => x / M) }, top3of12: { mean: t12 / M, tiers: top12.slice(1).map(x => x / M) } };
    }
    return { by, res };
}

const head = document.getElementById('head');
try {
    await loadData('../data/');
    const SYS = buildSystems(D);
    const B = D.balance;
    const mode = q.get('mode') ?? 'camp';
    let out;
    if (mode === 'camp') {
        const seeds = parseList(q.get('seeds'), '1-8');
        const runs = Number(q.get('runs') ?? 900), until = q.get('until') ? Number(q.get('until')) : 5051;
        const stock = Number(q.get('stock') ?? 30);
        out = { mode, seeds, runs, until, stock, out: seeds.map(s => { head.textContent = `seed ${s}`; return camp(SYS, B, s, runs, until, stock); }) };
    } else if (mode === 'probe') {
        const lineNodes = {
            res: lv => ({ 'res:mine': lv, 'res:gather': lv, 'res:log': lv, 'res:offline': lv, 'res:relief': 0 }),
            visit: lv => ({ 'visit:interval': lv, 'visit:quality': lv }),
            train: lv => ({ 'train:speed': lv, 'train:range': Math.min(lv, 4) }),
            gamble: lv => ({ 'gamble:income': lv, 'gamble:burst': lv }),
            lib: lv => ({ 'lib:interval': lv, 'lib:burst': lv }),
            forge: lv => ({}),
        };
        const cfgs = [
            { name: 'base', heroes: 1, stat: 5, rank: 1, lv: 0 },      // 1명 · 1단계 · 지점 0
            { name: 'ch1typ', heroes: 3, stat: 8, rank: 1, lv: 1 },    // 셋 · 합 24 = 2단계 · 랭크 1 · 지점 1
            { name: 'ch3typ', heroes: 3, stat: 10, rank: 3, lv: 3 },   // 셋 · 합 30 = 3단계 · 랭크 3 · 지점 3
            { name: 'ch5typ', heroes: 3, stat: 12, rank: 5, lv: 5 },   // 셋 · 합 36 = 3단계 · 랭크 5 · 지점 5
            { name: 'best4', heroes: 3, stat: 18, rank: 7, lv: 7 },    // 셋 · 합 54 = 4단계 · 지점 끝
            { name: 'best5', heroes: 3, stat: 20, rank: 7, lv: 7 },    // 셋 · 합 60 = 5단계 · 지점 끝
        ];
        const rows = [];
        // 줄이 열리는 가장 낮은 랭크 — 그 줄 지점의 unlock_rank 최소(labLineOpen)
        const minRank = l => Math.min(...D.labNodes.filter(x => x.line === l).map(x => x.unlockRank));
        for (const line of Object.keys(lineNodes)) for (const c0 of cfgs) for (const trainLv of (line === 'train' ? [5, 15, 25, 35] : [null])) {
            const c = { ...c0, rank: Math.max(c0.rank, minRank(line)) };
            head.textContent = `${line} ${c.name}`;
            const nodes = {};
            for (const [k, v] of Object.entries(lineNodes[line](c.lv))) {
                const [l, nd] = k.split(':');
                const r = D.labNodes.find(x => x.line === l && x.node === nd);
                // 지점 레벨 = 그 랭크가 연 만큼(생긴 랭크 전엔 0 · 상한 = min(max_lv, 랭크))
                nodes[k] = r && c.rank >= r.unlockRank ? Math.min(v, r.max, c.rank) : 0;
            }
            rows.push(probe(SYS, B, line, { ...c, nodes, trainLv }));
        }
        out = { mode, rows };
    } else {
        out = { mode, ...stats(SYS, B, Number(q.get('n') ?? 5000)) };
    }
    document.getElementById('sim').textContent = JSON.stringify(out);
    head.textContent = `LAB ok ${mode}`;
    document.title = `LAB ok ${mode}`;
} catch (e) {
    document.getElementById('err').textContent = String(e?.stack ?? e);
    document.title = 'LAB FAIL';
}

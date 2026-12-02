import { strongestOf } from './skill_effects.js';

// Display provenance for windows whose combat key has a different purpose
// (stacking, dispels, or looking up the caster). Never change their combat keys.
// Sin mastery T4 windows carry their node id as `s` (R634), so they need no row here.
const sources = {
    'm4:sin': 'cls_priest_t4_sin',
    mag_t4_circle: 'cls_mage_t4_circle', kni_t4_helmbreaker: 'cls_knight_t4_helmbreaker',
    'adv:orb_guard': 'mag_frozenorb', 'adv:fall_guard': 'kni_fallingstrike',
    'adv:nova_shred': 'mag_nova', 'adv:ww_shred': 'war_whirlwind', 'adv:hydra_shred': 'mag_hydra',
    'adv:bliz_vuln': 'mag_blizzard', 'adv:buff_cut': 'war_intimidate', 'adv:roar_linger': 'war_intimidate',
    'adv:cmd_haste': 'war_command', 'adv:cmd_crit': 'war_command', 'adv:cmd_cd': 'war_command', 'adv:cmd_ls': 'war_command',
    'adv:diamond_share': 'pri_diamondbody', 'adv:endure_guard': 'pri_endure', 'adv:endure_heal': 'pri_endure',
    'adv:will_share': 'kni_unbreakablewill', 'adv:ret_haste': 'kni_retribution', 'adv:rag_glow': 'war_ragnarok',
    'adv:ail_immune': 'pri_purify', 'adv:chain_full': 'arc_chaindraw', 'adv:buff_lock': 'pri_excommunication',
    'adv:res_power': 'pri_resurrection', 'adv:kill_haste': 'common:kill_party_haste',
    'adv:overheal': 'common:overheal_shield', 'codex:speed': 'codex', 'cx:cast_stack': 'weapon', leech: 'weapon',
};

function sourceOf(key, u, ctx) {
    if (key.startsWith('wx:')) return 'weapon';
    if (key.startsWith('tac:')) {
        const rule = key.startsWith('tac:turtle_') ? 'turtle' : key.slice(4);
        return 'tactic:' + (ctx.tacOf(u.side, rule)?.card ?? rule);
    }
    return sources[key.split('@')[0]] ?? key;
}

// One row per effective window, including windows deliberately silent in the
// combat log. The replay receives plain values, never references to live state.
export function unitEffects(u, ctx) {
    const rows = [];
    if (u.hp <= 0) return rows;
    const add = (id, s, stat, v, until, bad, extra) => {
        rows.push({ id, s, stat, v, until: Number.isFinite(until) ? Math.round(until * 10) / 10 : null, bad: !!bad, ...extra });
    };
    for (const [id, b] of Object.entries(u.buffs)) {
        if (b.field || b.stat === 'barrier_pct') continue;
        if (b.ail && b.quiet && strongestOf(u, b.ail) !== b) continue;
        if (b.stat === 'elem_shield' && !(u.eshield?.amt > 0)) continue;
        const s = b.by === 'curse' ? ctx.curseSource : sourceOf(b.s ?? id, u, ctx);
        const extra = {};
        if (b.ail) extra.k = b.ail;
        if (b.element) extra.element = b.element;
        if (b.cut) extra.cut = b.cut;
        if (b.n > 0) extra.n = b.n;
        if (id === 'cx:cast_stack') extra.n = u.castStacks;
        if (b.stat === 'elem_shield') extra.amt = u.eshield.amt;
        const bad = b.ail || b.foe || b.v < 0 || b.stat === 'transform' || (b.stat === 'period_fix' && b.v > 1);
        add(b.ail ?? id, s, b.stat, b.v, b.end ?? b.until, bad, extra);
        if (b.chargeAdd) add(id + ':charge', s, 'oa_cast_charge', b.chargeAdd, b.until, false);
        if (b.dshot) add(id + ':double', s, 'oa_double_shot', b.dshot, b.until, false);
    }
    for (const p of u.barrier ?? []) if (p.amt > 0) {
        add('bar:' + p.s, sourceOf(p.s, u, ctx), 'barrier', p.amt, p.until, false);
    }
    for (const d of u.advDots ?? []) add('dot:' + d.s + '@' + d.by, d.s, 'dot', d.dps, d.until, true, { element: d.el });
    for (const [by, n] of Object.entries(u.advEmber ?? {})) {
        if (n > 0) add('ember@' + by, 'mag_ember', 'ember_mark', 0, null, true, { n });
    }
    for (const by of Object.keys(u.advFull ?? {})) add('nova@' + by, 'mag_nova', 'nova_full_crit', 1, null, true);
    if (u.shredN > 0 && u.defKeep < 1) add('guided_shred', 'arc_guided', 'def_pct', u.defKeep - 1, null, true, { n: u.shredN });
    if (u.advEmp?.n > 0) add('reload', 'arc_reload', 'snipe_amp_next', u.advEmp.v, null, false, { n: u.advEmp.n });
    if (u.advWillFade?.n > 0) {
        const w = u.advWillFade;
        add('will_fade', 'kni_unbreakablewill', 'dr_pct', Math.min(.9, w.n * w.v), w.next + (w.n - 1) * w.iv, false, { n: w.n });
    }
    if (u.advStore > 0) add('struck_store', 'common:struck_dmg_store', 'dmg_max_flat', Math.round(u.advStore), null, false);
    ctx.addConditions(u, add);
    if (ctx.tacticsActive()) formationEffects(u, ctx, add);
    return rows;
}

function formationEffects(u, ctx, add) {
    const { side } = u, allies = ctx.sideList(side), other = ctx.otherSide(side);
    const show = (rule, bad = false, until = null, n = 0, team = side) => {
        const card = ctx.tacOf(team, rule);
        if (card) add('formation:' + card.card, 'tactic:' + card.card, 'formation_card', card.p1 ?? 0, until, bad, n ? { n } : {});
    };
    const mark = ctx.marks[other];
    if (mark?.unit === u && mark.until > ctx.now()) show('wedge', true, mark.until, 0, other);
    if (u.tacCurseKeep < 1) show('dying_curse', true, null, ctx.curseStacks[other], other);
    if (u.summon) return;
    const lead = ctx.leaderOf(side), front = !u.rank;
    if (!front && allies.some(x => !x.rank && !x.summon && x.hp > 0)) {
        show('shieldwall');
        if (lead?.hp > 0 && ctx.aloneInFront(lead, allies)) show('guardian');
    }
    if (lead === u && allies.some(x => x !== u && !x.summon && x.hp > 0)) show('guard');
    if (u.tacGiantBase) show('giant');
    if (u.tacHold >= ctx.now() && u.tacHold > 0) {
        for (const rule of ['trojan', 'charge']) {
            const card = ctx.tacOf(side, rule);
            if (card && ctx.roundStart() + card.p1 >= ctx.now()) show(rule, true, ctx.roundStart() + card.p1);
        }
    }
    const unity = ctx.tacOf(side, 'unity');
    if (unity && allies.filter(x => !x.summon && x.hp > 0).length >= unity.p2) show('unity');
    const card = ctx.deployed[side];
    if (card) {
        switch (card.rule) {
        case 'mutual_cover':
            if (card.front.includes(u) && card.front.some(x => x !== u && x.hp > 0)) show(card.rule);
            break;
        case 'last_stand':
            if (card.front.includes(u) && !ctx.lastStandUsed[side]) show(card.rule);
            break;
        case 'aimed_fire': case 'hammer_anvil':
            if (card.back.includes(u)) show(card.rule);
            break;
        case 'desperate_charge': case 'open_order': case 'pursuit': case 'focused_fire': case 'volley': case 'iron_line':
            show(card.rule);
            break;
        }
    }
    if (ctx.deployed[other]?.rule === 'crane_wing' && allies.some(x => x.hp > 0 && (front ? x.rank : !x.rank))) {
        show('crane_wing', !front, null, 0, other);
    }
}

// Emit only changed entries. A shield losing a point need not resend all of
// its owner's auras. Keeping state by unit object also handles reused enemy keys.
export function createEffectTracker(ctx, timeline) {
    const previous = new WeakMap();
    const empty = Object.freeze([]);
    function sync(u) {
        const before = previous.get(u) ?? empty;
        const rows = unitEffects(u, ctx);
        if (!rows.length && !before.length) return;
        const put = rows.filter((row, i) => {
            const old = before[i]?.id === row.id ? before[i] : before.find(x => x.id === row.id);
            return !old || Object.keys(row).some(k => row[k] !== old[k]) || Object.keys(old).some(k => !(k in row));
        });
        const remove = before.filter(old => !rows.some(row => row.id === old.id)).map(old => old.id);
        if (!put.length && !remove.length) return;
        previous.set(u, Object.freeze(rows.map(row => Object.freeze(row))));
        timeline.push({ t: Math.round(ctx.now() * 10) / 10, e: 'effects', u: u.key,
            ...(put.length ? { put } : {}), ...(remove.length ? { remove } : {}) });
    }
    return { sync, rows: u => previous.get(u) ?? empty };
}

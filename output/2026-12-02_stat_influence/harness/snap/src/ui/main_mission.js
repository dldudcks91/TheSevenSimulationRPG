/** Top-bar main mission menu (SCREEN_DESIGN §2 「메인미션」 · ADR-1232). Judgment, recording and claiming live in game_logic
 *  (`game.mainMissionState` · `mainMissionSync` · `mainMissionClaim`); this module only lists, opens, rings and calls back.
 *  Look and lifetime follow the bell menu (`notifications.js`) — same window, same cards, same bubble. */
import { t } from './i18n.js';
import { MISSION_ART } from './mock.js';
import { bindTipNode } from './tip.js';

const BUBBLE_MS = 3000;
const RING_MS = 650;
// One swing of the tutorial sign — set inline so a repaint can resume the swing where it was (ADR-1381)
const SWING_MS = 3200;
// Card places always laid in the list — the body height is fixed like the bell's (ADR-0984 · ADR-0988).
const SLOTS = 3;
const node = (tag, cls, text) => {
    const out = document.createElement(tag);
    if (cls) out.className = cls;
    if (text !== undefined) out.textContent = text;
    return out;
};

/**
 * read()  → `{owner, model: mainMissionState, fresh: [id]}` or null (not in a game)
 * label(m) → mission name · rewards(reward) → DOM node · claim(id) · claimAll(ids) — the caller renders after each
 * readSeen(owner) → next-mission id last seen in the panel, or null · writeSeen(owner, id) — browser-only, not the game save (ADR-1245)
 * tutorial(m) → true for a chapter-1 line — filled and not yet claimed, it hangs the panel's claim card with [Claim] under the icon (ADR-1388 · ADR-1413)
 * sign(m) → true for a sign line (the tutorial lines — the research line went with research · ADR-1478) — while the next mission is one, a sign hangs under the icon (ADR-1381 · ADR-1417)
 * guides(m) → true for a line with a tutorial guide — only its sign is pressable, and pressing it calls guide(m) to raise the guide again
 * Missions have no Go To button — the name says where (ADR-1466)
 * toggled() → after the panel opens or closes, so a guide outline pointing into the panel moves at once (ADR-1382)
 * hold() → true while the first expedition's lesson is still running — nothing hangs under the icon (no sign, no completion card) until it ends (ADR-1487)
 */
export function createMainMission({ read, label, rewards, claim, claimAll, guide, guides, hideTip, readSeen, writeSeen, tutorial, sign, toggled, hold }) {
    let owner = null, model = null, signature = '', host = null;
    let open = false, restoreFocus = null, scroll = 0, seen = null;
    let bubble = '', bubbleUntil = 0, bubbleTimer = null, ringAt = 0;

    // Opening the panel marks the next mission as seen — so does a next mission that changes while it is open.
    function markSeen() {
        const id = model?.current?.id;
        if (!open || !id || id === seen) return;
        seen = id;
        writeSeen(owner, id);
    }

    function rememberScroll() {
        const list = host?.querySelector('.mission-list');
        if (list?.getClientRects().length) scroll = list.scrollTop;
    }

    function observe() {
        const next = read();
        if (!next) {
            owner = null; model = null; signature = ''; open = false; restoreFocus = null; seen = null;
            bubble = ''; clearTimeout(bubbleTimer);
            return false;
        }
        const changedOwner = owner !== next.owner;
        if (changedOwner) {
            owner = next.owner; open = false; scroll = 0; restoreFocus = null;
            seen = readSeen(owner);
            bubble = ''; clearTimeout(bubbleTimer);
        }
        model = next.model;
        markSeen();
        // A loaded save does not replay what it had already filled — only lines filled while the game is on ring the icon.
        const fresh = changedOwner ? [] : next.fresh ?? [];
        // The lesson hold is in the signature — the one-second refresh repaints the moment it lifts (a run that ends with scenes left · ADR-1487)
        const nextSignature = JSON.stringify([model.claimable.map(m => m.id), model.current?.id, model.current?.have, model.got, seen, !!hold?.()]);
        const changed = changedOwner || signature !== nextSignature;
        signature = nextSignature;
        if (fresh.length) {
            const first = model.list.find(m => m.id === fresh[0]);
            ringAt = Date.now();
            clearTimeout(bubbleTimer);
            // A filled chapter-1 line is announced by the sign's completion card, not the bubble — the bubble would hide the sign (ADR-1388 · ADR-1413)
            if (fresh.some(id => { const m = model.list.find(x => x.id === id); return m && tutorial?.(m); })) bubble = '';
            else {
                bubble = fresh.length === 1 && first ? t('mm.bubble', { name: label(first) }) : t('mm.bubbleN', { n: fresh.length });
                bubbleUntil = ringAt + BUBBLE_MS;
                bubbleTimer = setTimeout(() => { bubble = ''; paint(); }, BUBBLE_MS);
            }
        }
        return changed || fresh.length > 0;
    }

    function close(focus = false) {
        if (!open) return;
        hideTip();
        open = false;
        paint();
        toggled?.();
        if (focus) host?.querySelector('.mission-btn')?.focus({ preventScroll: true });
    }

    function card(m, ready) {
        const name = label(m);
        const out = node('div', `notification-card mission-card ${ready ? 'mission-ready' : 'notification-guide mission-next'}`);
        const copy = node('div', 'notification-copy');
        const title = node('div', 'notification-title');
        title.appendChild(node('span', 'mission-name', name));
        copy.appendChild(title);
        const detail = node('div', 'notification-detail mission-detail');
        if (!ready && m.need > 1) detail.appendChild(node('span', 'mission-have', t('mm.have', { have: m.have, need: m.need })));
        detail.appendChild(rewards(m.reward));
        copy.appendChild(detail);
        out.appendChild(copy);
        // [Claim] stands from the start — grey and unpressable until the mission is filled · no Go To (ADR-1466 · ADR-1475)
        const actions = node('div', 'notification-actions');
        const button = node('button', `btn sm${ready ? ' primary' : ''} notification-go`, t('mail.claim'));
        button.dataset.missionAction = `claim:${m.id}`;
        button.setAttribute('aria-label', `${name} · ${button.textContent}`);
        if (ready) {
            const rowOwner = owner;
            button.onclick = () => { if (owner === rowOwner) { hideTip(); claim(m.id); } };
        } else button.disabled = true;
        actions.appendChild(button);
        out.appendChild(actions);
        return out;
    }

    function paint() {
        if (!host?.isConnected || !model) return;
        const focused = host.contains(document.activeElement) ? document.activeElement.dataset.missionAction : restoreFocus;
        restoreFocus = null;
        rememberScroll();
        // Keep the actual button in place so toggles and badge updates preserve normal hover events.
        host.querySelectorAll(':scope > :not(.mission-btn)').forEach(child => child.remove());
        const ringAge = Date.now() - ringAt, ready = model.claimable.length;
        // Red dot = a next mission not yet seen in the panel · the number badge (rewards to claim) wins (ADR-1245)
        const unseen = !ready && !!model.current && model.current.id !== seen;
        const button = host.querySelector('.mission-btn') ?? node('button');
        button.className = `mail-btn notification-btn mission-btn${ready || unseen ? ' has' : ''}${ringAge < RING_MS ? ' ringing' : ''}`;
        button.replaceChildren();
        button.dataset.missionAction = 'scroll';
        bindTipNode(button, () => {
            const tip = node('div', 'tip-card tip-mini');
            tip.appendChild(node('div', 'tip-name', t('mm.h')));
            return tip;
        });
        button.setAttribute('aria-label', ready ? t('mm.count', { n: ready }) : unseen ? t('mm.new') : t('mm.h'));
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-expanded', String(open));
        button.setAttribute('aria-controls', 'mission-panel');
        const art = node('img');
        art.src = MISSION_ART; art.alt = ''; art.draggable = false;
        if (ringAge < RING_MS) art.style.animationDelay = `-${ringAge}ms`;
        button.appendChild(art);
        if (ready) button.appendChild(node('span', 'mail-n', ready > 99 ? '99+' : ready));
        else if (unseen) button.appendChild(node('span', 'notification-dot'));
        button.onclick = () => {
            open = !open;
            markSeen();
            hideTip();
            paint();
            toggled?.();
            host.querySelector(open ? '.mission-close' : '.mission-btn')?.focus({ preventScroll: true });
        };
        if (button.parentNode !== host) host.appendChild(button);

        if (bubble && Date.now() < bubbleUntil && !open) {
            const note = node('div', 'notification-bubble', bubble);
            note.setAttribute('role', 'status');
            host.appendChild(note);
        } else if (hold?.()) {
            // First expedition's lesson still running — the completion card waits for it, and the next line's sign would skip ahead of the claim (ADR-1487)
        } else if (!open && model.claimable.some(m => tutorial?.(m))) {
            // Completion card — a filled chapter-1 line not yet claimed: the sign turns into the panel's own claim card, hung on the same strings (ADR-1388 · ADR-1413).
            // Its [Claim] keeps a marker of its own (`mission-tut-claim`) so the panel's claim path (ADR-1382) never mistakes it for the panel's button.
            const done = model.claimable.find(m => tutorial?.(m)), hang = node('div', 'mission-tut done');
            const plate = card(done, true);
            plate.classList.add('mission-tut-card');
            const take = plate.querySelector('.notification-go');
            take.className = 'btn sm primary mission-tut-claim';
            take.dataset.missionAction = `tut-claim:${done.id}`;
            hang.appendChild(plate);
            host.appendChild(hang);
        } else if (!open && model.current && sign?.(model.current)) {
            // Chapter-1 sign — hangs under the icon while the next mission is a sign line (the tutorial lines · ADR-1417 · ADR-1478) · not while the panel or the bubble is up
            // Only a tutorial line's sign is pressable — it raises that line's guide again (ADR-1466); a sign line without a guide would be a plain plate
            const next = model.current, hang = node('div', 'mission-tut'), live = !!guides?.(next);
            const plate = node(live ? 'button' : 'div', `mission-tut-card${live ? '' : ' still'}`);
            plate.dataset.missionAction = `tut:${next.id}`;
            plate.append(node('span', 'mission-tut-cap', t('mm.tut')), node('span', 'mission-tut-name', label(next)));
            plate.style.animationDuration = `${SWING_MS}ms`;
            plate.style.animationDelay = `-${Date.now() % SWING_MS}ms`;   // a repaint keeps the swing going instead of restarting it
            const signOwner = owner;
            if (live) plate.onclick = () => { if (owner === signOwner) { hideTip(); guide(next); } };
            hang.appendChild(plate);
            host.appendChild(hang);
        }
        const panel = node('div', 'notification-panel mission-panel');
        panel.id = 'mission-panel'; panel.hidden = !open;
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-labelledby', 'mission-heading');
        const head = node('div', 'modal-head plain notification-head mission-head');
        const heading = node('h2', '', t('mm.h'));
        heading.id = 'mission-heading';
        const dismiss = node('button', 'btn modal-x notification-close mission-close', '×');
        dismiss.dataset.missionAction = 'close';
        dismiss.title = t('ui.close');
        dismiss.setAttribute('aria-label', t('ui.close'));
        dismiss.onclick = () => close(true);
        head.append(heading, dismiss);
        panel.appendChild(head);
        if (ready >= 2) {
            const bar = node('div', 'mission-bar');
            const all = node('button', 'btn sm primary mission-all', t('mail.claimAll'));
            all.dataset.missionAction = 'claim-all';
            const allOwner = owner;
            all.onclick = () => { if (owner === allOwner) { hideTip(); claimAll(model.claimable.map(m => m.id)); } };
            bar.appendChild(all);
            panel.appendChild(bar);
        }
        const list = node('div', 'notification-list mission-list');
        list.dataset.folder = 'missions';
        let cards = 0;
        for (const m of model.claimable) { list.appendChild(card(m, true)); cards++; }
        if (model.current) { list.appendChild(card(model.current, false)); cards++; }
        else if (!ready) {
            list.appendChild(node('div', 'notification-card mission-done', t('mm.done')));
            cards++;
        }
        for (let i = cards; i < SLOTS; i++) {
            const slot = node('div', 'notification-card empty');
            const empty = node('img');
            empty.src = MISSION_ART; empty.alt = ''; empty.draggable = false;
            slot.appendChild(empty);
            slot.setAttribute('aria-hidden', 'true');
            list.appendChild(slot);
        }
        panel.appendChild(list);
        host.appendChild(panel);
        list.scrollTop = scroll;
        if (focused) [...host.querySelectorAll('[data-mission-action]')]
            .find(control => control.dataset.missionAction === focused)?.focus({ preventScroll: true });
    }

    // Only the small menu closes; the underlying game's controls keep their usual behavior.
    document.addEventListener('pointerdown', event => {
        if (open && !host?.contains(event.target)) close();
    }, true);
    document.addEventListener('focusin', event => {
        if (open && !host?.contains(event.target)) close();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && open) {
            event.preventDefault(); event.stopImmediatePropagation(); close(true);
        }
    });

    return {
        capture() {
            rememberScroll();
            restoreFocus = host?.contains(document.activeElement) ? document.activeElement.dataset.missionAction : null;
        },
        mount() {
            rememberScroll();
            observe();
            host = node('div', 'notification-slot mission-slot');
            // The caller attaches the host before paint so focus and positioning are measurable.
            return host;
        },
        refresh() { if (observe()) paint(); },
        paint,
        close,
        reset() { observe(); },
    };
}

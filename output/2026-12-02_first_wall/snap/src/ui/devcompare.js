/**
 * devcompare.js — 개발용 비교 버튼 (**임시** · 2026-09-21 사용자 지시 · Focus 2026-10-03)
 *
 * `⚙` 판 설정 탭 `연출` 마지막 줄 (SCREEN_DESIGN §10-2) — **게임 기능이 아니다.** 고른 쪽은 이 브라우저에만 남는다(localStorage).
 *   `연출` 은 관리자 모드(Unlock)에서만 선다 — 꺼져 있으면 저장값을 안 읽고 기본 `Stop` 이다 (ADR-1509)
 *   · `Focus [Off | Stop | Dim | Skill Stop | Skill Dim]` — 관전에서 한 유닛이 행동하면 재생을 잠깐 세워 시선을 모은다(`battle.js:focusMode`) ·
 *     Skill Dim 은 스킬 시전에만 Dim 으로 세우고 나머지는 Off 처럼 (2026-11-13 사용자 「스킬만 dim을 그러면 하나 추가해줘봐 내가 직접봐보게」) ·
 *     Skill Stop 은 그 Stop 판 — 어둡게 안 한다 (2026-11-13 사용자 「Skill Off도 넣어줘봐」 → 「Skill Stop인데 잘못침」)
 *   ~~`Skin [Now | D2 Min | 200]`~~ 는 2026-12-02 걷었다 — 겉모양은 D2 Min 하나다(ADR-1507 · `index.html` 의 `<html data-skin="d2min">` ·
 *     style.css 「겉모양 — D2 Min」 절)
 *   ~~`Frame [Now | A | B | C]`~~ 는 2026-11-30 걷었다 — 낡은 네모는 A 닳은 칠로 고정이다(ADR-1452 · style.css 「낡은 네모」 절)
 *   ~~`Card [Before | After]`~~ 는 2026-10-09 걷었다 — 관전 카드는 개편판으로 고정이다(ADR-0566 · 되돌림은 `battle.js:CARD_V2`)
 *
 * 어떻게 동작하나 — `<html data-focus="off|stop|dim|skillstop|skill">` 하나를 건다. 재생기가 사건을 적용할 때 `battle.js:focusMode()` 로
 *   이 값을 읽고, 값이 없으면 `FOCUS_DEFAULT` 기본값을 쓴다. 다시 그리지 않는다 — 다음 행동부터 먹는다.
 *
 * ⚠ 걷어내려면 이 파일과 `app.js` 의 import · 호출(`settingsBody`) 줄만 지운다. 기본값은 `FOCUS_DEFAULT` 한 줄이다.
 * ⚠ 문구는 영어 · 기호다 — 다국어 대상이 아니다(유저에게 안 보인다 · devpalette.js 와 같다).
 */
import { focusMode, FOCUS_MODES } from './battle.js';
import { adminOn, onAdminChange } from './devadmin.js';

const FOCUS_KEY = 'devFocus';
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 사생활 모드 */ } };

// 저장된 선택을 `<html>` 에 되살린다 — 불러올 때 1회(설정 탭은 판을 열어야 그려지므로 거기서 하면 늦다 — 첫 행동부터 그 모양이어야 한다) ·
//   Unlock 이 바뀔 때마다. **저장값은 관리자 모드(Unlock)일 때만 읽는다** — 꺼져 있으면(배포판은 늘) 속성을 떼어 기본값(`battle.js:FOCUS_DEFAULT`)이다 (ADR-1509)
function restoreFocus() {
    // `?focus=off|stop|dim|skillstop|skill` (개발용 URL · 헤드리스 검증) 이 저장값보다 먼저다 — 그 로드에서만 먹고 저장하지 않는다
    const q = new URLSearchParams(location.search).get('focus');
    const f = FOCUS_MODES.includes(q) ? q : adminOn() ? read(FOCUS_KEY) : null;
    if (FOCUS_MODES.includes(f)) document.documentElement.dataset.focus = f;
    else delete document.documentElement.dataset.focus;
}
restoreFocus();
onAdminChange(restoreFocus);

/** 설정 탭 마지막 줄 — 공격자 포커스. 누르면 이 줄의 켜진 버튼만 갈아 끼운다(관전은 다음 행동부터 그 방식) */
export function mountFocusCompare(container) {
    const row = document.createElement('div');
    row.className = 'set-row';
    row.title = 'Dev — battle: pause everyone else while one unit acts. Dim = pause + darken the cards not in that action · Skill Stop / Skill Dim = Stop / Dim only when a skill is cast, Off otherwise (temporary)';
    row.innerHTML = `<span class="set-k">Focus</span><div class="segmented">${[['off', 'Off'], ['stop', 'Stop'], ['dim', 'Dim'], ['skillstop', 'Skill Stop'], ['skill', 'Skill Dim']]
        .map(([v, label]) => `<button class="btn sm" data-v="${v}">${label}</button>`).join('')}</div>`;
    const paint = () => row.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === focusMode()));
    row.querySelectorAll('button').forEach(b => {
        b.onclick = () => {
            document.documentElement.dataset.focus = b.dataset.v;
            write(FOCUS_KEY, b.dataset.v);
            paint();
        };
    });
    paint();
    container.appendChild(row);
}

/**
 * devcompare.js — 개발용 비교 버튼 (**임시** · 2026-09-21 사용자 지시 · Focus 2026-10-03 · Skin 2026-10-26)
 *
 * `⚙` 판 설정 탭 마지막 줄들 (SCREEN_DESIGN §10-2 · §10-5) — **게임 기능이 아니다.** 고른 쪽은 이 브라우저에만 남는다(localStorage).
 *   · `Focus [Off | Stop | Dim | Skill Stop | Skill Dim]` — 관전에서 한 유닛이 행동하면 재생을 잠깐 세워 시선을 모은다(`battle.js:focusMode`) ·
 *     Skill Dim 은 스킬 시전에만 Dim 으로 세우고 나머지는 Off 처럼 (2026-11-13 사용자 「스킬만 dim을 그러면 하나 추가해줘봐 내가 직접봐보게」) ·
 *     Skill Stop 은 그 Stop 판 — 어둡게 안 한다 (2026-11-13 사용자 「Skill Off도 넣어줘봐」 → 「Skill Stop인데 잘못침」)
 *   · `Skin [Now | D2 Min | 200]` — 화면을 선 대신 면으로 가르는 디아블로 2 최소화 시안 · D2 Min 그림을 재질만 바꿔 다시 그린 스킨 키트와
 *     지금 화면을 견준다(ADR-0791 · 0901 · 0970 · style.css 맨 끝 두 절)
 *   ~~`Frame [Now | A | B | C]`~~ 는 2026-11-30 걷었다 — 낡은 네모는 A 닳은 칠로 고정이다(ADR-1452 · style.css 「낡은 네모」 절)
 *   ~~`Card [Before | After]`~~ 는 2026-10-09 걷었다 — 관전 카드는 개편판으로 고정이다(ADR-0566 · 되돌림은 `battle.js:CARD_V2`)
 *
 * 어떻게 동작하나 — `<html data-focus="off|stop|dim|skillstop|skill">` 하나를 건다. 재생기가 사건을 적용할 때 `battle.js:focusMode()` 로
 *   이 값을 읽고, 값이 없으면 `FOCUS_DEFAULT` 기본값을 쓴다. 다시 그리지 않는다 — 다음 행동부터 먹는다.
 *   Skin 은 `<html data-skin="d2min">` 을 걸고 떼기만 한다 — 겉모양은 CSS 가 다 들고 다시 그리지 않는다(`now` 는 속성을 뗀다).
 *   키트는 `data-skin="d2min"` 에 `data-skin-parts="<번호>"` 를 더 건다 — D2 Min 규칙이 그대로 먹고 키트 절이 내용물(메인 · 툴팁 · 창 · 플래시)의
 *   부품 변수만 덮는다 · 상단바 · 탭 열은 D2 Min 그대로다.
 *
 * ⚠ 걷어내려면 이 파일과 `app.js` 의 import · 호출(`settingsBody`) 줄만 지운다. 기본값은 `FOCUS_DEFAULT` 한 줄이다.
 *   Skin 만 걷을 때는 `mountSkinCompare` · 아래 되살림 블록 · style.css 「겉모양 비교 — D2 Min」 · 「스킨 키트」 절 · `assets/art/skins/` 를 지운다
 *   (키트만 걷을 때는 `KIT_SKINS` · 키트 절 · `skins/k*_*` · `skins/source/repaint_*`).
 * ⚠ 문구는 영어 · 기호다 — 다국어 대상이 아니다(유저에게 안 보인다 · devpalette.js 와 같다).
 */
import { focusMode, FOCUS_MODES } from './battle.js';
import { DEV_HOST } from './env.js';

const FOCUS_KEY = 'devFocus';
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 사생활 모드 */ } };

// 불러올 때 1회 — 저장된 선택을 `<html>` 에 되살린다. 설정 탭은 판을 열어야 그려지므로 거기서 하면 늦다 — 첫 행동부터 그 모양이어야 한다
{
    // `?focus=off|stop|dim|skillstop|skill` (개발용 URL · 헤드리스 검증) 이 저장값보다 먼저다 — 그 로드에서만 먹고 저장하지 않는다
    const q = new URLSearchParams(location.search).get('focus');
    const f = FOCUS_MODES.includes(q) ? q : read(FOCUS_KEY);
    if (FOCUS_MODES.includes(f)) document.documentElement.dataset.focus = f;
}

const SKIN_KEY = 'devSkin';
const SKINS = [['now', 'Now'], ['d2min', 'D2 Min']];
// 스킨 키트 — 버튼 글은 번호 · 이름은 hover (변주 한 줄은 `skins/source/run_skin_repaints.py:KITS` · ADR-0901 · 200 만 남김 ADR-0970)
const KIT_SKINS = [
    ['200', 'Keep Timber'],
];
const isSkin = v => SKINS.some(([s]) => s === v) || KIT_SKINS.some(([s]) => s === v);
const skinNow = () => document.documentElement.dataset.skinParts || document.documentElement.dataset.skin || 'now';
const setSkin = v => {
    const d = document.documentElement.dataset;
    delete d.skinParts;
    if (v === 'now') delete d.skin;
    else if (KIT_SKINS.some(([s]) => s === v)) { d.skin = 'd2min'; d.skinParts = v; }
    else d.skin = v;
};
// 저장값이 없을 때의 겉모양 — 개발 환경은 `Now` · 배포판(GitHub Pages 등 개발 환경 밖 주소)은 `D2 Min` (ADR-1038)
const SKIN_DEFAULT = DEV_HOST ? 'now' : 'd2min';
// Skin 도 불러올 때 1회 — 첫 그림부터 그 겉모양이어야 한다 · `?skin=now|d2min|<키트 번호>` 가 그 로드에서만 저장값보다 먼저다(저장 안 함)
{
    const q = new URLSearchParams(location.search).get('skin');
    const s = isSkin(q) ? q : read(SKIN_KEY);
    setSkin(isSkin(s) ? s : SKIN_DEFAULT);
}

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

/** 설정 탭 마지막 줄 — 겉모양 비교(SCREEN_DESIGN §10-5). 누르면 `<html data-skin>` 만 갈아 끼운다 — 다시 그리지 않아 배치 · 재생 위치가 그대로다 */
export function mountSkinCompare(container) {
    const row = document.createElement('div');
    row.className = 'set-row';
    row.title = 'Dev — UI skin: Now = current lines · D2 Min = Diablo II-style surfaces instead of grey lines · numbers = D2 Min repainted in other materials (temporary)';
    row.innerHTML = `<span class="set-k">Skin</span><div class="segmented">${SKINS
        .map(([v, label]) => `<button class="btn sm" data-v="${v}">${label}</button>`).join('')}${KIT_SKINS
        .map(([v, name]) => `<button class="btn sm" data-v="${v}" title="${v} ${name}">${v}</button>`).join('')}</div>`;
    const paint = () => row.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === skinNow()));
    row.querySelectorAll('button').forEach(b => {
        b.onclick = () => {
            setSkin(b.dataset.v);
            write(SKIN_KEY, b.dataset.v);
            paint();
        };
    });
    paint();
    container.appendChild(row);
}

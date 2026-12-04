/**
 * 전투 관전 화면 — **재생기**. 전투는 game_logic/battle.js 가 **라운드 단위로** 계산하고(라운드가 시작할 때 그 라운드를 끝까지),
 * 여기서는 그 타임라인을 시간에 맞춰 화면에 옮길 뿐이다 [개정 2026-09-14 · R89].
 *   · 타임라인은 라운드마다 자란다 — 시각을 밀기 전에 `opts.onTime(t)` 을 부르면 앱이 끝난 라운드를 정산하고 다음 라운드를 붙인다.
 *     재생기는 정산하지 않는다 — 배열 끝에 닿으면 다음 라운드가 붙을 때까지 기다린다
 *   · 배속·일시정지는 진행 속도의 문제지 결과의 문제가 아니다. **철수**(옛 건너뛰기)는 결과를 바꾼다 — 그래서 앱(`opts.onRetreat`)이 한다
 *   · 언어를 바꿔도 같은 타임라인을 다시 재생한다
 *
 * 배치: 적(위) / 파티(아래) 상하 대치 — 가로형 카드가 진영마다 한 줄로 나란히 + 아레나 아래 가방(app.js 가 붙인다) (2026-08-27).
 * **배치가 둘이고 컨트롤의 판 버튼 둘(로그 · 누적)이 오간다** (2026-09-03 사용자 지시 · 2026-09-30 ADR-0457 — 배치 버튼 폐기, SCREEN_DESIGN §4-2):
 *   · **넓게**(기본) — 아레나가 판 전폭이다. 로그 · 누적은 **없다** — 판 버튼을 누르면 그 판을 든 열이 선다(나눔) (ADR-0130 — 옛 로그 창 폐기)
 *   · **나눔** — 좌 아레나(열을 뺀 폭 · 넓게와 같은 카드) / 우 로그 열 · 다른 판 버튼은 판을 바꾸고 켜진 판 버튼은 열을 닫는다 (2026-09-11 · ADR-0093)
 *   판(로그·누적) DOM 은 우측 열 안에 **늘 있다** — 넓게 배치에서는 열만 숨고 줄은 계속 쌓인다(새로 만들면 쌓아 둔 로그와 스크롤이 날아간다).
 *   배치는 재생 위치(resume)가 아니라 **취향**이라 app.js 의 `state.btLayout` 이 들고 `opts.layout`/`opts.onLayout` 으로 오간다 — 런이 바뀌어도 남는다.
 * 로그는 모든 타격을 적는다(누가 → 누구 · 피해 · 쓴 스킬). 로그 판 위의 탭 셋(전체 · 우리 · 적)이 **줄의 주체**로 거른다 — 줄은 다 쌓고 CSS 가 숨긴다 (ADR-0131). 누적 데미지는 이벤트의 dmg 를 더한 표시값이다 — 정산이 아니다.
 * 재렌더에도 재생이 이어진다 — 정리 함수가 재생 위치 {t, speed, running, tab, logf, wall, auto} 를 돌려주고(tab = 우측 열에서 고른 판 · logf = 로그를 거른 주체), 다음 mount 가 opts.resume 으로 받아
 *   그 시각까지 팝업 없이 되감는다 (catchUp). **되감는 동안은 상태만 적용하고 DOM 은 끝에 한 번 그린다** (2026-09-24 · `paintCaughtUp`) —
 *   사건마다 그리던 옛 판은 관전 중 클릭(가방 칸 · 영웅 카드)마다 그 런의 사건 수만큼 카드를 다시 짓고 로그 줄마다 레이아웃을 강제해
 *   클릭 한 번에 수백 ms 멈췄다(나눔 배치 실측 300~520ms · 런이 길수록 길다).
 * **시각은 실제로 흐른 시간 × 배속이다** (2026-09-11 · ADR-0102) — 눈금 수로 밀지 않는다. 브라우저가 숨긴 탭의 눈금을 늦추기 때문이다.
 *   세움(라운드 숨 · 공격자 포커스) 동안은 안 간다 — 언제 · 얼마나 서나는 `pace.js` 의 걸음이 정하고, 앱 시계(안 보는 부대 · 숨긴 탭)도
 *   같은 걸음을 써서 보든 안 보든 원정이 같은 빠르기로 간다 (2026-10-17 · ADR-0654).
 *   시계는 `opts.now` 로 읽고(wall = 마지막으로 시각을 민 실제 시각), 공백이 `opts.frozenMs` 를 넘으면 JS 가 멈춰 있었던 것이라 밀지 않는다.
 *   auto = 결과 띠가 다음 런을 세던 중 — 그 도중에 걷히면 앱 시계가 이어서 세운다. 숨긴 탭에서는 앱이 이 재생기를 걷는다.
 * 유닛 카드 = **왼쪽 초상 + 오른쪽 수치 열**뿐이다 [개정 2026-09-03 사용자 지시] — 이름·죄종 칩·정예/보스 태그를 들던 위칸을 통째로 걷었다.
 *   등급은 **테두리 색**이 든다(정예 = 노랑 · 보스 = 빨강). 오른쪽 열은 HP(수치는 바 가운데) / 행동 게이지 / 스킬 쿨 칸.
 *   **몬스터와 영웅의 카드는 이제 같은 물건이다** — 몬스터도 쿨 칸과 창 뱃지 줄을 갖는다 — 칸은 등급이 연 만큼 차고(`round` 이벤트의 `actives` · 2026-09-11 R79 후속) 나머지는 빈 칸이다.
 *   **카드 크기는 몬스터·영웅·보스가 전부 같은 고정값**이다 (2026-08-27, SCREEN_DESIGN §4-2).
 * 스킬 쿨은 **가로 아이콘 칸**이다 — 이름도 % 도 찍지 않고 툴팁이 든다. 남은 쿨은 아이콘을 덮은 판이 걷히며 보여주고,
 *   **발동한 칸은 튀면서 스킬 이름이 초상 위로 떠오른다** (2026-08-27 — 「방금 뭘 썼나」는 게이지가 아니라 팝업이 답한다).
 * 올려놓으면 툴팁 — 영웅 카드는 착용 장비 + Alt 세부 옵션(ADR-0171), 몬스터 카드는 기본 옵션 + Alt 세부 옵션(ADR-0114), 스킬 칸은 그 스킬의 이름 · 표기/실효 쿨 · 설명 (ui/tip.js).
 * 스킬 칸은 **실제 시전을 그린다** (2026-08-30 — 목업 폐기): 켜고 끄는 것은 타임라인의 `skill` 이벤트이고, 남은 쿨은 그 이벤트가
 *   실어 온 `ready`(시뮬이 쓴 실제 쿨)로 걷힌다. 재생기는 쿨을 **계산하지 않는다**. 회복 · 창 · 재생(`heal`·`buff`·`buffEnd`·`regen`)도
 *   같이 그린다 — 무시하면 화면 HP 가 시뮬과 어긋난다. 아이콘 · 설명만 `mock.js` 표시 사전에서 온다.
 * 행동 게이지 = 마지막 행동 이후 경과 ÷ 행동 주기. 행동 이벤트가 온 틱은 **100% 를 먼저 그리고** 다음 틱에
 *   전환 없이(스냅) 비운다 (2026-09-04) — 이벤트가 게이지를 곧장 리셋하면 「꽉 참」 프레임이 화면에 안 나온다.
 *   게이지는 **빈 채로 출발한다**(시뮬이 싣는 `fillAt` 부터) · **마법 무기는 칸으로 갈린다**(`charge` · `skill` 의 `ch` 로 옮긴다 · R200 · ADR-0483).
 * **물리 경직**(`stagger` · R110 · ADR-0154) — 끝 시각까지 창 뱃지 줄 끝에 옅은 빨간 멈춤 칩이 서고, 그동안 행동 게이지가 선다
 *   (경직으로 선 시간을 경과에서 뺀다 — 시뮬이 행동 예약을 그만큼 밀었다). 로그 · 팝업은 없다 — 적이 판마다 수십 번 걸린다.
 *
 * i18n: 표시 문자열은 전부 t()/L() — 이 파일에 한국어 리터럴은 없다 (주석 제외).
 */

import * as M from './mock.js';
import { D, SYS, monsterName, monsterFace, stageName, stageBgOf, chapterOf, skillInfo, potionInfo, shrineInfo, pickJosa, skillShowsLv } from './data.js';
import { t, L, has } from './i18n.js';
import { DEV_HOST } from './env.js';
import { bindTipNode, hideTip, heroTipCard, monsterTipCard, skillTipCard, potionTipCard, withLive, refreshTip, reanchorTip, headingHelp } from './tip.js';
import { paceAt, paceStep, paceCfg, actorOf, groupEnd, isSkillAct, isSkillOnly, RISE_MS, PEAK_MS } from './pace.js';   // 박자 — 세움이 언제 · 얼마나 서나. 앱 시계와 같은 걸음이다 (ADR-0654)
import { fxPreloadSkills, fxHit, fxReflect, fxBlast, fxMiss, fxDown, fxHeal, fxBuff, fxCharge, fxChargeShot, fxAppear, fxArriveMark, fxArrive, fxRoundClear, SPEED_K, lungeFxOn } from './fx.js';   // 관전 연출 = 스킬 이펙트 + 기본 공격 이펙트 + 피격 반응 + 공격 시 흔들림(넷 다 기본 On) — 넷 다 `⚙` 판의 설정 탭이 따로 켜고 끈다 · 사건을 적용한 뒤에 부른다 (SCREEN_DESIGN §4-2 「연출」 · ADR-0409 · ADR-0410 · ADR-0413 · ADR-0414 · ADR-0468 · ADR-0501)

/** 배속 버튼 — 배포 주소는 ×2 까지 · 개발 환경은 ×4 · ×16 도(×16 은 2026-10-05 사용자 지시) (SCREEN_DESIGN §4-2 · ADR-0755).
 *  배속은 화면 상태뿐이고 바꾸는 길은 이 버튼들뿐이라 목록이 곧 상한이다 */
export const speedsFor = dev => (dev ? [1, 2, 4, 16] : [1, 2]);
const SPEEDS = speedsFor(DEV_HOST);
const TICK = 0.1;
/* 눈금 간격의 하한(ms) — 간격은 `TICK / 배속`이라 ×16 이면 6ms 마다 그린다. 시각은 실제 경과 × 배속으로 밀어(`step`) 간격은 그리는 빈도일 뿐이므로
   ×4 의 간격에서 멈춘다 — 게임 수치가 아니라 브라우저 사정이라 CSV 가 아니다 */
const STEP_MIN_MS = 25;
/* 스테이지 띠 (SCREEN_DESIGN §4-2 「스테이지 띠」 · ADR-0663) — ×1 의 길이 · 재생 위치가 이 초 안이면 「런의 처음」이다(첫 라운드 편성이 t=0 에 선다).
   연출 길이라 게임 수치가 아니다 — 배속이 오르면 `SPEED_K` 만큼 짧아진다. 그림은 모양(mask)으로만 쓴다 — 못 읽으면 곧은 띠(`si-plain`) */
const INTRO_MS = 2000;
const INTRO_FROM_T = 0.5;
const INTRO_ART = 'assets/art/fx/ui/stage_banner.webp';
let introArt = null;   // 그림을 읽었나 — null 모름 · true · false. 모를 땐 그림으로 건다(첫 런 전에 거의 다 읽힌다)
{ const img = new Image(); img.onload = () => { introArt = true; }; img.onerror = () => { introArt = false; }; img.src = INTRO_ART; }
/* 상태이상 초상 표시 (SCREEN_DESIGN §4-2 「초상 빛깔 · 스턴 별」 · ADR-0936) — 물드는 상태이상과 그 순서(결빙 › 화상 › 중독) · 스턴 별 그림.
   색은 style.css `--ail-<열쇠>` 가 든다 */
const AIL_TINTS = ['freeze', 'burn', 'poison'];
const STUN_STAR_ART = 'assets/art/fx/ui/stun_star.webp';

const kindLabel = k => t(`kind.${k}`);
/* 스킬 아이콘 그림 — `app.js:skillImg` 와 같은 규칙이다 (SCREEN_DESIGN §2). 두 파일이 서로를 import 하지
   않으므로 한 줄을 각자 든다 — 규칙은 `mock.skillIcon` 한 곳이라 갈릴 자리는 없다 */
const skillImg = s => {
    const src = M.skillIcon(s?.id);
    // 제 그림이 없는 스킬은 **검은 칸** — 남의 그림을 안 빌린다 (2026-09-18 · ADR-0162). 스킬이 없는 칸(`s` 없음)은 그대로 빈다
    return src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove()">` : s?.id ? '<i class="sk-noart"></i>' : '';
};
/* 카드의 스킬 칸 배치 — 칸 수는 `active_slots`(든 것이 더 많으면 그만큼) · 빈 칸은 null [2026-10-09 사용자 지시 · SCREEN_DESIGN §4-2 · ADR-0572].
   **전직 스킬(`skill.csv:owner_kind=advance`)은 늘 맨 오른쪽 칸이다** — 책 칸이 비어도 가운데로 당겨지지 않는다 · 나머지는 앞에서부터 찬다.
   칸 순서는 화면만의 것이다 — `u.skills` 는 시뮬이 실어 온 차례 그대로라 쿨 · 로그 · 누적 판이 읽는 차례는 안 바뀐다 */
const isAdvance = s => SYS.skill?.defs?.[s.id]?.ownerKind === 'advance';
function cdSlots(u) {
    const list = u.skills ?? [];
    const out = Array(Math.max(D.balance.active_slots, list.length)).fill(null);
    const adv = list.filter(isAdvance);
    list.filter(s => !isAdvance(s)).forEach((s, i) => { out[i] = s; });
    adv.forEach((s, i) => { out[out.length - adv.length + i] = s; });
    return out;
}
/* 칸 레벨 [2026-10-21 · R302 · SCREEN_DESIGN §4-2 · ADR-0701 · ADR-0705] — **양 진영 모든 칸**에 `up`(쌓은 단계 — 스킬 설명창이 그 레벨의 숫자를 낸다 · `tip.js:defOf`)과
   `lv`(그림 오른쪽 아래 `Lv.n`)를 단다. 값은 시뮬이 실어 온 칸 레벨 `up[i]`(`party[]` · `round` 적 · `call` · `refit` — 오른 칸이 없으면 배열이 없다 · INTERFACE §2-6) —
   몬스터는 낀 장비의 특정 스킬 +n 몫까지다(R225). 재생기는 레벨을 재지 않는다 */
const slotLv = (up, i) => ({ up: up?.[i] ?? 0, lv: 1 + (up?.[i] ?? 0) });
const clamp01 = v => Math.max(0, Math.min(1, v));
/* 물리 경직 (R110 · SCREEN_DESIGN §4-2 · ADR-0154) — 유닛은 마지막 행동 이후의 경직 창 `stalls [{from, to}]` 를 든다(`stagger` 이벤트가 쌓고 행동이 비운다).
   창은 행동을 넘지 않는다 — 시뮬이 행동 예약을 끝 시각 뒤로 밀기 때문이다(INTERFACE §2-6 「경직」). 계산이 아니라 이벤트 시각을 빼는 표시값이다 */
/** 마지막 행동 이후 경직으로 선 시간 — 행동 게이지가 그만큼 덜 찬다 */
const stalledFor = (u, now) => (u.stalls ?? []).reduce((s, w) => s + Math.max(0, Math.min(w.to, now) - Math.max(w.from, u.lastAct)), 0);
/** 빠른 연타는 공격 바를 가득 유지한다 — **끊어 치기 전부**(`cast = channel` — 러시 · 래피드 샷 · 더블스윙 · 휠윈드) (ADR-0994 · 2026-11-12 R421 — ~~id 목록 둘~~) */
const isBurstChannel = id => SYS.skill?.defs?.[id]?.cast === 'channel';
/** 모으기 — 모았다가 한 방(`cast = channel_charge` · 리프 어택 · 스나이프 …) · 스킬 id 목록이 아니라 시전 방식이 정한다 (ADR-0790 · ADR-1252) */
const isChargeCast = id => SYS.skill?.defs?.[id]?.cast === 'channel_charge';
/**
 * 정신 집중의 게이지 [R318 · ADR-0720 · ADR-0994] — 러시 · 래피드 샷은 **가득 유지**, 나머지는 **거꾸로 닳는다**:
 *   방(`skill` 의 `chan` · `chan`)마다 남은 방 ÷ (방 수 − 1) 로 맞추고 다음 방까지 시뮬이 실은 `iv` 로 닳린다.
 *   경직으로 선 시간은 뺀다 · 다음 방이 늦으면 그 칸에서 선다 · 마지막 방에 0.
 *   계산이 아니라 이벤트 시각을 그리는 표시값이다
 */
const chanFill = (u, now) => {
    const c = u.chan;
    if (isBurstChannel(c.s)) return 1;
    if (!(c.n > 1)) return 0;
    const stall = (u.stalls ?? []).reduce((s, w) => s + Math.max(0, Math.min(w.to, now) - Math.max(w.from, c.at)), 0);
    return clamp01((c.left - Math.min(1, Math.max(0, now - c.at - stall) / (c.iv ?? u.period))) / (c.n - 1));
};
/** 모은 몫 [ADR-1252] — 모으기가 쏘기 전이면 0 → 1(거꾸로 닳는 게이지의 반대 — 경직으로 선 시간도 같이 선다) · 아니면 null. 표시값이다 */
const chargeOf = (u, now) => u.hp > 0 && u.chan?.left > 0 && isChargeCast(u.chan.s) ? 1 - chanFill(u, now) : null;
/** 칸의 줄을 바꾼다 — 진형 붕괴(쇼크웨이브 · 2026-11-02 R424)가 실은 랭크 · 가로 차례(`order`)는 그대로 · 세로는 `data-rank` 를 CSS 가 */
const setRank = (u, rank) => { u.rank = rank; const cell = u.buffRow?.parentElement; if (cell) cell.dataset.rank = rank; };
/** 마지막 경직 창 — 작전 카드가 세운 후열 창(`hold` · 트로이 목마 · 기사 돌격 · ADR-1385)은 게이지만 세우고 칩은 안 세운다 */
const lastStagger = u => (u.stalls ?? []).filter(w => !w.hold).at(-1);
/** 지금 경직 중인가 — 창 뱃지 줄의 칩이 이것을 본다 */
const staggered = (u, now) => (lastStagger(u)?.to ?? -Infinity) > now;
/** 행동했다 — 게이지를 비우고 경직 창을 걷는다(skill · hit · dodge 가 부른다).
 *  **마법 무기는 안 비운다** [R200 · ADR-0483] — 칸 충전식이라 시전이 차던 칸을 안 건드린다. 칸은 `charge` · `skill` 의 `ch` 가 옮긴다(`chargeTo`) */
const markActed = (u, at) => {
    if (u.noBasic) return;
    // 같은 시각의 다단 · 장비 발동은 한 행동이다. 사이에 반격으로 받은 경직을 지우지 않는다.
    if (u.lastAct !== at) u.stalls = [];
    u.lastAct = at; u.acted = true;
};
/** 마법 무기의 칸 수 — balance.csv 가 정한다(재생기는 세지 않고 시뮬이 실어 온 `ch` 로 옮긴다) */
const chargeMax = () => D.balance.cast_charge_max;
/** 칸 줄 — 칸 하나 = 틀 하나 + 채움 하나 (SCREEN_DESIGN §4-2 · ADR-0483) */
const actSegs = () => '<span class="act-seg"><i class="act-fill k-magic"></i></span>'.repeat(chargeMax());
/**
 * 칸을 옮긴다 — `charge`(찼다) · `skill`(썼다) 의 `ch` 가 부른다. 시뮬 규칙 그대로(INTERFACE §2-6 「마법 무기 — 칸 충전」):
 *   칸이 찼으면 다음 칸이 그 시각부터 찬다 · 다 찬 채 서 있던 게이지는 칸을 쓰는 순간 다시 돈다 · 차던 칸은 시전이 안 건드린다
 */
const chargeTo = (u, ch, at, filled) => {
    if (ch === undefined) return;
    if (filled || u.charges >= chargeMax()) { u.lastAct = at; u.stalls = []; }
    u.charges = ch;
};

/** 신단 효과 한 줄 — 「데미지 +20%」 · 효과가 둘이면 「 · 」로 잇는다 · 없는 id 는 빈 글 (SCREEN_DESIGN §4-2 「신단」 · ADR-0445) */
export const shrineFxText = id => shrineFxList(id).map(f => f.text).join(' · ');
/** 신단 효과 — 효과마다 `{k: 능력치, text}` 하나(탐욕은 둘) · 적 진영의 신단 카드는 효과마다 줄 하나 · 칸 하나를 세운다 (ADR-0449 · ADR-0452) */
const shrineFxList = id => {
    const s = shrineInfo(id);
    return s ? Object.entries(s.fx).map(([k, v]) => ({ k, v, text: t(`shrine.fx.${k}`, { v: Math.round(v * 100) }) })) : [];
};
/** 신단 칩 — 그림 + 이름 · 올리면 효과만(CLAUDE.md 규칙 7) · 결과 띠 · 리포트와 버프 아이콘 없는 독립 헤드가 쓴다. */
export const shrineChip = id => {
    const s = shrineInfo(id);
    return s ? `<span class="shrine-chip" title="${shrineFxText(id)}"><img src="${s.img}" alt="">${L(s.name)}</span>` : '';
};

/** 무덤 명패의 남은 시간 — `00:ss` 에 남은 초 전부(`00:60` → `00:59` …) · 단위 글자가 없어 언어를 안 탄다 · 지났으면 `00:00` (ADR-0613) */
export const graveLeftText = ms => `00:${String(Math.max(0, Math.ceil(ms / 1000))).padStart(2, '0')}`;
/** 무덤 명패 — 죽어 있는 챕터보스의 초상 자리 [2026-10-10 사용자 지시 · SCREEN_DESIGN §4-2 「무덤 명패」 · ADR-0590].
 *  칸을 채우는 틀(`.grave-plaque`) 안에 비석 그림(`.grave-stone` — CSS 가 깐다 · ADR-0611)과 **칸 구석의 남은 초**(`.grave-left` · ADR-0614)가 선다.
 *  이름은 안 적는다(ADR-0612 · 읽는 이름 `aria-label` 에만). 툴팁이 없다.
 *  `data-respawn` = 돌아오는 시각 — 앱 시계(출정 창)와 결과 띠의 세기(관전)가 `.grave-left` 글자만 간다.
 *  관전 카드 · 출정 창 적 구성이 같이 쓴다 */
export const gravePlaque = (name, until, at) => {
    const left = graveLeftText(until - at);
    return `<span class="grave-plaque" data-respawn="${until}" role="img" aria-label="${t('exp.foe.grave', { name, t: left })}"><span class="grave-stone"></span><span class="grave-left">${left}</span></span>`;
};

/* 아레나 왼쪽 위의 지속 버프 — 신단 · 전술 · 도감 아이콘에 올리면 그 출처의 효과를 읽는다.
   합치기(같은 능력치 · 피해 감소는 따로)는 `game.runBuffs` 가 했다 — 여기는 옮겨 적을 뿐이다 */
/** 옵션 줄 사전(`AFFIX_LABELS`)에 없는 축의 이름 — 전투 능력치 표. 도감 줄도 장비 옵션 어휘라 사전이 먼저 답한다 (2026-10-18 · ADR-0667 — ~~도감 계열 라벨~~) */
const buffLabel = k => D.combatStats.find(s => s.id === k);
/** 효과 한 조각 — 옵션 줄과 같은 표기(「데미지 +2%」) */
const buffStat = (k, v) => L(M.affixText(k, v, buffLabel(k)));
const RUN_BUFF_KEYS = ['shrine', 'tactic', 'codex'];
/** 비어 있는 출처도 자리를 지킨다 — 그림만 흐리고 툴팁에는 「없음」을 적는다. */
const runBuffEntries = (key, b) => {
    if (key === 'shrine') return shrineFxList(b.shrine);
    const flat = key === 'tactic' ? b.tactics?.flat : b.codex;
    const dr = key === 'tactic' ? b.tactics?.dr ?? [] : [];
    return [...Object.entries(flat ?? {}).map(([k, v]) => ({ k, v, text: buffStat(k, v) })),
        ...dr.map((v, i) => ({ k: 'dr:' + i, v, text: buffStat('damage_reduction', v) }))];
};
const runBuffParts = (key, b) => runBuffEntries(key, b).map(f => f.text);
const runBuffName = (key, b) => {
    const shrine = key === 'shrine' ? shrineInfo(b.shrine) : null;
    return t(`bt.buff.${key}`) + (shrine ? ` · ${L(shrine.name)}` : '');
};
/** 아군 카드 칩 줄의 그 런 버프 — 출처마다 칩 하나 · 효과가 없는 출처는 안 선다 · 효과가 전부 음수일 때만 해로운 색 (ADR-1520) */
function setPartyRunEffects(party, opts) {
    if (!opts.buffsOf && !opts.shrine) return;
    const buffs = opts.buffsOf?.() ?? { shrine: opts.shrine };
    const rows = RUN_BUFF_KEYS.flatMap(key => {
        const fx = runBuffEntries(key, buffs);
        return fx.length ? [{ id: key, key, name: runBuffName(key, buffs), lines: fx.map(f => f.text), bad: fx.every(f => f.v < 0) }] : [];
    });
    for (const u of party) u.runEffects = rows;
}
/**
 * 헬 디버프 칸 [2026-11-12 · SCREEN_DESIGN §4-2 「헬 디버프」 · ADR-1061] — 그 칸 × 그 런의 단의 장 디버프(`battle.debuffOf` — 헬)와
 *   설명창의 이름(「단 이름 · 죄종 이름」) · 효과 한 줄(출정 창 머리와 같은 문구 · 같은 값 — 챕터보스 칸은 배수가 곱해진 값). 장 디버프가 없으면 null
 */
/* @include hell */
function curseOf(stageId, diff) {
    const d = stageId != null && diff != null ? SYS.battle.debuffOf(stageId, diff) : null;
    if (!d) return null;
    const pc = v => +(Math.abs(v) * 100).toFixed(1);   // 비율 → % 글자 — 출정 창 머리(`app.js:departDebuff`)와 같은 표기
    return {
        color: M.SINS[d.sin]?.color ?? 'var(--text-muted)', art: M.sinIcon(d.sin),
        name: t('bt.buff.curse', { sin: L(M.SINS[d.sin]) || d.sin }),
        lore: t(`bt.curse.lore.${d.effect}`),   // 이름 아래 장면 한 줄 글 — 효과마다 하나 (ADR-1064)
        fx: t(`exp.debuff.${d.effect}`, { v: pc(d.value), i: d.intervalSec, d: d.durationSec, c: pc(d.cap) }),
    };
}
/** 죄종 아이콘을 죄종 색으로 칠한 마스크 — 마스터리 판 머리와 같은 칠(ADR-0368) · 그림이 없으면 빈 칸 */
const curseMask = c => c.art ? `<i class="sk-icon-mask" style="background:${c.color};-webkit-mask-image:url('${c.art}');mask-image:url('${c.art}')"></i>` : '';
/* @end */
/** 버프 줄 — 신단 → 전술 → 도감 · 장 디버프가 있으면 오른쪽 끝에 붉은 테두리 칸 하나 (ADR-0992 · ADR-1061) */
const runBuffIconsHtml = (extra = '') => `<div class="run-buff-icons">${RUN_BUFF_KEYS.map(key =>
    `<span class="run-buff-icon" data-buff="${key}" role="img" tabindex="0" aria-label="${t(`bt.buff.${key}`)}"><img src="${M.RUN_BUFF_ART[key]}" alt="" draggable="false"></span>`
).join('')}${extra}</div>`;
/** 헬 디버프 칸의 설명창 — 버프 카드와 같은 틀 · 이름 「죄종의 저주」 → 흐린 장면 한 줄 글 → 선 아래 효과 한 줄 (ADR-1064) */
/* @include hell */
function runCurseIcon(stageId, diff) {
    const curse = curseOf(stageId, diff);
    return curse ? `<span class="run-buff-icon curse" role="img" tabindex="0" aria-label="${curse.name}: ${curse.fx}">${curseMask(curse)}</span>` : '';
}
function curseTipCard(curse) {
    const c = document.createElement('div');
    c.className = 'tip-card effect-tip run-buff-tip curse';
    c.innerHTML = `<div class="tip-effect-head"><div class="tip-name"><span class="tip-sk-ico">${curseMask(curse)}</span><span class="tip-name-text"></span></div></div><div class="tip-curse-lore"></div><div class="tip-effect-summary"><div class="run-buff-line"></div></div>`;
    c.querySelector('.tip-name-text').textContent = curse.name;
    c.querySelector('.tip-curse-lore').textContent = curse.lore;
    c.querySelector('.run-buff-line').textContent = curse.fx;
    return c;
}
/* @end */
/** 기존 효과 카드의 틀 — 이름 아래 효과마다 한 줄, 조건·남은 시간은 적지 않는다. 아레나 아이콘과 아군 카드 칩이 같이 쓴다 (ADR-0992 · ADR-1520) */
const runBuffTipCard = (key, b) => runBuffCard(key, runBuffName(key, b), runBuffParts(key, b));
function runBuffCard(key, name, parts) {
    const c = document.createElement('div');
    c.className = 'tip-card effect-tip run-buff-tip';
    c.innerHTML = `<div class="tip-effect-head"><div class="tip-name"><span class="tip-sk-ico"><img src="${M.RUN_BUFF_ART[key]}" alt=""></span><span class="tip-name-text"></span></div></div><div class="tip-effect-summary"></div>`;
    c.querySelector('.tip-name-text').textContent = name;
    if (parts.length > 14) {
        c.classList.add('many');
        c.style.setProperty('--buff-rows', Math.ceil(parts.length / 2));
    }
    const body = c.querySelector('.tip-effect-summary');
    for (const text of parts.length ? parts : [t('bt.buff.none')]) {
        const row = document.createElement('div');
        row.className = `run-buff-line${parts.length ? '' : ' muted'}`;
        row.textContent = text;
        body.appendChild(row);
    }
    return c;
}
/** 첫 그리기와 hover·키보드 포커스 때만 읽는다 — 재생 걸음마다 버프를 다시 계산하지 않는다. */
function bindRunBuffTips(root, opts) {
    // 헬 디버프 칸 — 값이 그 런 내내 같아 묶을 때 한 번 읽는다 (ADR-1061)
    /* @include hell */
    const curseNode = root.querySelector('.run-buff-icon.curse');
    const curse = curseNode ? curseOf(opts.stageId, opts.difficulty) : null;
    if (curse) bindTipNode(curseNode, () => curseTipCard(curse), { keyboard: true });
    /* @end */
    const icons = [...root.querySelectorAll('.run-buff-icon[data-buff]')];
    if (!icons.length) return;
    const paint = b => {
        for (const node of icons) {
            const key = node.dataset.buff;
            const parts = runBuffParts(key, b);
            node.classList.toggle('empty', !parts.length);
            node.setAttribute('aria-label', `${runBuffName(key, b)}: ${parts.length ? parts.join(' · ') : t('bt.buff.none')}`);
        }
    };
    paint(opts.buffsOf() ?? {});
    for (const node of icons) bindTipNode(node, () => {
        const b = opts.buffsOf() ?? {};
        paint(b);
        return runBuffTipCard(node.dataset.buff, b);
    }, { keyboard: true });
}

/**
 * @param container  붙일 곳
 * @param opts { result, stageId, heroes: [hero...], upNext(), onEnd(auto), onOver(), onTime(t), onRetreat(), now(), frozenMs }
 *   onOver() = 재생이 런의 끝에 닿았다(결과 띠가 선 순간 · 되감기로 선 끝은 안 부른다) — 앱이 상단 세그먼트의 관전 칸을 「전투 종료」로 바꾼다 (ADR-0147)
 *   now = 실제 시각(ms)을 읽는 시계 · frozenMs = 「멈췄다」의 문턱 — 둘 다 앱이 넘긴다 (ADR-0102)
 *   pace = 런 핸들의 박자(`pace.js` — 재생기가 그대로 밀고 앱 시계가 이어 민다 · 없으면 재생 위치에서 제 것을 연다) ·
 *   onDone(at) = 박자가 `end` 에 닿은 실제 시각 — 결과 띠가 다음 런을 세기 전에 부른다 (ADR-0654)
 *   pickedUid = 장착 대상 영웅(그 카드가 파란 겉 테두리) · onPickHero(uid) = 영웅 카드 클릭 — 고르는 것은 앱이다 (ADR-0137)
 *   onPickNone() = 아레나의 빈 곳 클릭 — 앱이 장착 대상을 비운다 (ADR-0849)
 *   result = game_logic 전투 결과 (timeline 포함). onEnd 는 [리포트 보기]를 눌렀을 때(false) / 결과 띠의 세기가 끝났을 때(true).
 *   shrine = 이 런이 입은 신단 id(없으면 null) — buffsOf 없는 독립 헤드의 칩.
 *   buffsOf() = 이 런의 신단 · 전술 · 도감 효과 — 아레나 아이콘과 hover 설명이 읽는다.
 *   teamPane = 두 팀 누적 데미지 판을 그릴 요소(결투 관전의 아레나 아래 칸) — 주면 상대 진영도 장부를 쌓고 걸음 끝마다 그 안에 두 판을 그린다 (ADR-0769)
 *   teamView = 두 팀 판의 보기 'rows'(요약) | 'cols'(스킬별) · onTeamView(v) = 판의 버튼으로 바꾼 보기 — 취향이라 앱이 든다 (ADR-0772)
 *   intro = `{ diff }` 면 재생 위치가 런의 처음일 때 스테이지 띠를 한 번 띄운다 — 「그 런에 한 번」은 앱이 정한다 · 결투장은 안 넘긴다 (ADR-0663)
 *   upNext() = 다음 런 `{stageId, difficulty, at, shrine}`(앱이 `game.nextRepeat` 로 답한다) · 멈춘 부대(철수 · 끊김 뒤)면 null — 결과 띠는 이 답이 있으면 **언제나** 센다 (ADR-0430).
 *     difficulty = 이 런의 단(앱이 넘긴다) — 다음 런의 단과 다르면 세기 글의 칸 이름 앞에 그 단 이름 (ADR-0779)
 *     `respawn` 이 지금보다 뒤면 다음 칸의 챕터보스가 죽어 있다 — 세기 글이 「보스 재등장까지」 · [건너뛰기] 없음 (ADR-0590)
 *   graveAt() = 이 런의 칸 챕터보스가 돌아오는 시각(ms) 또는 null(앱이 `game.bossRespawnAt` 로 답한다) — 이겨서 끝났고 지금보다 뒤면 쓰러진 보스 카드의 초상이 무덤 명패다 (ADR-0590)
 *     ~~onRetry()[다시 도전] · onNext()[다음 스테이지] · repeat · restartAt~~ 은 2026-09-29 삭제 — 원정이 멈추지 않아 이어 가기가 두 버튼의 일을 한다
 *   noSkip = 결과 띠가 다음 전투를 세도 [건너뛰기]를 안 세운다 — 탐험 판의 칸 사이 숨은 로직이 정한 시각이라 당기는 길이 없다 (2026-11-26 · ADR-1401)
 * @returns 정리 함수
 */
export function mountBattle(container, opts) {
    const { result, stageId, heroes, resume, form } = opts;
    const stage = D.stages[stageId] ?? {};
    const state = {
        combatOf: opts.combatOf ?? null, itemOf: opts.itemOf ?? null, itemTipOf: opts.itemTipOf ?? null,
        monsterItemTipOf: opts.monsterItemTipOf ?? null,   // 몬스터 장비 칸의 아이템 카드 — 세이브 밖 개체라 uid 가 없다 (ADR-0183)
        // 유닛 툴팁의 세부 옵션 · 착용 장비 · 장비 hover 아이템 카드 — 앱이 든다(재생기는 G 를 모른다 · ADR-0171 · ADR-0182 · ADR-0183)
        pickedUid: opts.pickedUid ?? null, onPickHero: opts.onPickHero ?? null,   // 장착 대상 고르기 — 선택은 앱의 화면 상태다 (ADR-0137)
        // 본 적 없는 레벨업 — 영웅 → 반짝이나 · 그 글자를 눌렀다. 「본 레벨」은 앱의 화면 상태다(관전을 안 보는 동안 오른 것도 든다 · ADR-0440)
        lvUnseen: opts.lvUnseen ?? null, onLvSeen: opts.onLvSeen ?? null,
        t: 0, idx: 0, speed: resume?.speed ?? 1, running: resume?.running ?? true, ended: false,
        round: 0, timer: null, timeouts: [],
        // 박자 (`pace.js` · ADR-0654) — 재생 시각 · 세움 · 지난 사건 자리. 런이면 **런 핸들의 것을 빌린다**(`opts.pace` — 앱 시계와 한 벌이라
        //   걷었다 다시 세워도 세움이 이어진다) · 결투 · 개발 재생은 제 것을 연다. 재생기는 `pace.i` 앞까지 적용한다
        pace: opts.pace ?? paceAt(result.timeline, resume?.t ?? 0),
        focusG: -1,              // 그리고 있는 세운 행동의 첫 사건 자리(-1 = 없음) — 바뀐 걸음에만 다시 그린다 (`syncFocus`)
        wake: 0,                 // 세움이 풀리는 순간의 깨우기 (`wake`)
        doneSent: false,         // 박자가 `end` 에 닿은 순간을 앱에 알렸나 (`opts.onDone`)
        // 마지막으로 시각을 민 **실제 시각**(ms) — 눈금 수가 아니라 이것과의 차이가 시각을 민다. 앱 시계와 주고받는다 (ADR-0102)
        wall: resume?.wall ?? opts.now(),
        auto: false,             // 결과 띠가 다음 런을 세는 중 — 걷히면(탭 이동 · 숨김) 앱 시계가 이어서 세운다 (ADR-0102)
        shrineCard: null,        // 이긴 끝에 적 진영에 선 신단 id — 서면 적 진영이 몬스터 대신 이 카드를 그린다 (ADR-0449)
        grave: null,             // 죽어 있는 챕터보스가 돌아오는 시각(ms) — 서면 쓰러진 보스 카드의 초상이 무덤 명패다 (ADR-0590)
        clock: opts.now,         // 명패의 남은 시간을 그리는 시계 — 재생 시각이 아니라 실제 시각이다
        units: new Map(), party: [], enemies: [],
        dmg: new Map(),          // 누적 데미지 — 이벤트의 dmg 를 더할 뿐 (표시값)
        teamPane: opts.teamPane ?? null,   // 두 팀 누적 판의 자리(결투 관전) — 있으면 상대 진영도 쌓는다 (ADR-0769)
        arrive: stageId != null,   // 새 라운드의 적이 소환되는 방식으로 떠오르며 선다 — 원정만(결투는 스테이지가 없다 · 제자리에 선다) (ADR-0948 · ADR-0951)
        // 두 팀 판의 보기 — rows(요약) | cols(스킬별) · 취향이라 앱의 화면 상태가 들고 `onTeamView` 로 돌려받는다 (ADR-0772)
        teamView: opts.teamView === 'cols' ? 'cols' : 'rows', onTeamView: opts.onTeamView ?? null,
        catchUp: false,          // 재개 되감기 중 — 팝업을 띄우지 않고 DOM 도 안 만진다(끝에 `paintCaughtUp` 이 한 번 그린다)
        // 로그 — 적은 줄 수(되감기 중 모아 둔 것 포함) · 목록에 선 주체별 줄 수 · 되감기 중 모아 둔 재료 · 목록을 맨 아래로 맞출 일이 남았나.
        //   `dmgDirty` = 누적 판을 다시 그릴 일이 남았나 — 둘 다 걸음 끝에 한 번 푼다(`step`)
        logged: 0, logN: {}, logBuf: [], logDirty: false, dmgDirty: false,
        // 우측 열에서 보고 있는 판 — 넓게 배치로 가 있어도 남는다. **둘 중 하나로 못박는다**:
        // ?dev=play&bt=<아무거나> 처럼 모르는 값이 들어오면 두 판이 다 숨어 빈 열이 선다 (2026-09-03)
        tab: resume?.tab === 'dmg' ? 'dmg' : 'log',
        logf: ['party', 'enemy'].includes(resume?.logf) ? resume.logf : 'all',   // 로그를 거른 주체 — all | party | enemy (ADR-0131)
        dmgf: resume?.dmgf === 'taken' ? 'taken' : 'dealt',   // 누적 판이 보여 주는 축 — dealt | taken (ADR-0252)
        // 배치 [2026-09-03 사용자 지시] — 'wide'(아레나 판 전폭 · 로그 · 누적 없음 · ADR-0130) / 'split'(아레나 + 우측 로그 열 · ADR-0093) · 판 버튼이 오간다(ADR-0457).
        // 재생 위치가 아니라 **취향**이라 resume 이 아니라 app.js 의 화면 상태(state.btLayout)가 든다 — 다음 원정에도 남는다
        layout: opts.layout === 'split' ? 'split' : 'wide',
        // 물약 칸 — **파티가 같이 쓰고 칸 하나에 물약 하나**. 결과가 칸 수와 찬 칸을 싣고(`result.potion`) `potion` 이벤트가 마신 칸 번호(`i`)를 준다 (R104 · ADR-0148).
        //   물약 없이 도는 런도 칸은 전부 빈 채 선다 — 값은 항상 찍는다 (SCREEN_DESIGN §4-1)
        //   칸의 `null` = 그 라운드를 물약 없이 시작한 칸(재고가 모자랐거나 비워 둔 칸 · R124 — 빨간 반투명 · ADR-0716) · 둘째 라운드부터 `round` 의 `pots` 가 갈아 끼운다(R315).
        //   `cap` = 다 지은 칸 수 — `max` 뒤는 잠긴 칸(자물쇠 · 한 줄 = 앱이 넘긴 `potionLocks`) · 물약이 없는 런(칸 0)은 잠긴 칸도 안 선다
        //   `firedAt` → `readyAt` = 파티 물약 쿨(R427 · ADR-1034) — `potion` 이벤트의 `ready` 가 싣는다 · 준비 상태로 출발(0) · 찬 칸 전부가 그 판을 든다(`refreshPotionCd`)
        potion: {
            max: result.potion?.max ?? 0, lock: opts.potionLocks ?? null,
            cap: (result.potion?.max ?? 0) > 0 ? Math.max(result.potion.max, opts.potionLocks?.cap ?? 0) : 0,
            slots: (result.potion?.slots ?? []).map(s => (s ? { id: s.id, heal: s.heal, full: true } : null)),
            firedAt: 0, readyAt: 0,
        },
        // 적 물약 칸 — 결투의 수비 쪽이 물약을 들고 왔을 때만(`result.enemyPotion` · 2026-11-13 · R460 · ADR-1067) · 파티 칸과 같은 모양 · 잠긴 칸이 없다(칸 수 = 든 칸)
        enemyPotion: result.enemyPotion ? {
            max: result.enemyPotion.max, lock: null, cap: result.enemyPotion.max,
            slots: result.enemyPotion.slots.map(s => (s ? { id: s.id, heal: s.heal, full: true } : null)),
            firedAt: 0, readyAt: 0,
        } : null,
    };

    // 파티 유닛 — 결과의 party 정보 + 로스터의 표시 정보(이름·죄종·직업)
    state.party = result.party.map(p => {
        const h = heroes.find(x => x.uid === p.uid);
        return {
            key: p.key, side: 'party', name: h?.name, sin: h?.sin, cls: h?.cls, hero: h,   // hero — 툴팁이 기본 능력치를 읽는다 (2026-08-28)
            // 카드가 마지막으로 그린 레벨 — 영웅의 지금 레벨이 이보다 높으면 레벨업을 띄운다(`levelCheck` · ADR-0435).
            //   재개로 다시 선 카드는 지금 레벨로 출발한다 — 지난 레벨업을 한꺼번에 띄우지 않는다
            shownLv: h?.level ?? 1, lvPop: null,
            // 진형의 랭크 번호 (0 = 전열) — 카드 자리에만 쓴다 (2026-09-09). 가로 차례는 `layoutRanks` 가 나중에 박는다
            rank: form?.byUid?.[p.uid] ?? 0,
            // 게이지는 **빈 채로 출발한다** — 시뮬이 실어 온 `fillAt` 부터 찬다 (R200 · ADR-0483) · 마법 무기의 칸은 0 에서
            hp: p.hpMax, hpMax: p.hpMax, period: p.period, lastAct: p.fillAt ?? 0, charges: 0, node: null,
            // 액티브 = 시뮬이 들려 보낸 그 목록(result.party[].actives). 쿨은 스테이지 시작부터 돌고 라운드를 넘어 잇는다(R427 · R429)
            atkMin: p.atkMin, atkMax: p.atkMax, matkMin: p.matkMin, matkMax: p.matkMax, atkType: p.atkType,   // 툴팁 문장의 피해·회복량(범위 · R90) — 전투에는 안 쓴다 (INTERFACE §2-6)
            noBasic: p.noBasic,   // 마법 무기(평타 없음 · R198) — 행동 게이지 색 (ADR-0476)
            // 기본 능력치 — **전투 시작 시점 복사본**(결과가 싣는다). 설명창이 스킬 계수의 식을 푼다 (SCREEN_DESIGN §2 · ADR-0089)
            stats: p.stats ?? null,
            // 첫 준비 시각은 결과가 싣는다(`party[].ready`) — 쿨은 스테이지 시작부터 돌아 칸은 덮인 채 선다 · 둘째 라운드부터는 앞 라운드의 칸을 잇는다 (R427 · R429 · ADR-1037)
            // 오오라도 제 칸에 선다 — 켜진 오오라는 준비 `0`(늘 걷힌 칸) · 안 켜진 오오라는 `null`(늘 덮인 칸) (R98 · ADR-0127)
            skills: (p.actives ?? []).map((id, i) => ({ ...skillInfo(id), ...slotLv(p.up, i), readyAt: slotReady(p.ready?.[i], 0), firedAt: 0 })),
            buffs: new Map(),   // 켜져 있는 창 {skillId: {until, stat, v}} — buff/buffEnd 이벤트가 켜고 끈다
            stalls: [],         // 마지막 행동 이후의 경직 창 — stagger 이벤트가 쌓는다 (R110 · ADR-0154)
        };
    });
    for (const u of state.party) { state.units.set(u.key, u); dmgEntry(state, u); }   // 파티는 0 이어도 누적 표에 찍는다

    const dom = buildDom(state, stage, stageId, opts.shrine ?? null, !!opts.buffsOf, opts);
    container.appendChild(dom);
    if (opts.combatLessons) {   // 첫 원정 안내 (ADR-1453) — 진행은 런 핸들의 것을 그대로 쓴다(다시 열어도 이어 간다)
        state.lesson = opts.combatLessons;
        state.lessonBox = document.createElement('aside');
        state.lessonBox.className = 'mission-coach battle-lesson';
        state.lessonBox.setAttribute('role', 'status');
        state.lessonBox.hidden = true;
        const arena = dom.querySelector('.arena');
        arena.append(state.lessonBox);
        // 선 장면은 [다음] 이나 아레나 아무 곳 누름으로 넘긴다 — 캡처라서 카드 · 버튼의 누름보다 먼저 받고, 넘긴 누름은 거기서 끝난다
        arena.addEventListener('click', e => {
            if (!passLesson(state)) return;
            e.stopPropagation();
            paintLesson(state);
            // 마지막 장면까지 넘겼다 — 앱이 미뤄 둔 첫 줄 완료 판을 세운다 (ADR-1487 · ADR-1496 · ~~관전 밖 막기를 푼다~~ ADR-1498)
            if (state.lesson.step === 'done') opts.onLessonEnd?.();
        }, true);
    }
    bindControls(state, container, opts);
    bindPotionTips(state, container);   // 첫 프레임의 칸도 카드를 든다 — 다시 칠할 때는 `paintPotion` 이 건다
    // 아레나의 빈 곳(카드 · 버튼 · 물약 칸 · 결과 띠 밖)을 누르면 장착 대상을 비운다 — 비우는 것은 앱이다 (ADR-0849)
    if (opts.onPickNone) dom.querySelector('.arena').addEventListener('click', e => {
        if (!e.target.closest('.unit, button, .p-belt, .run-buff-icons, .battle-result')) opts.onPickNone();
    });
    // t=0 의 이벤트(첫 라운드 편성)를 먼저 적용해서 첫 프레임부터 적이 서 있게 한다.
    // 재개(resume)면 그 시각까지 조용히 되감는다 — 팝업 없이. 로그·게이지·누적은 다시 쌓인다 (2026-08-27).
    //   되감는 동안은 상태만 적용하고 그리는 것은 끝에 한 번이다 (2026-09-24 · `paintCaughtUp`)
    //   지금 순간에 걸린 사건(첫 라운드 편성 · 오오라)을 박자가 먼저 지난다 — 흐른 시간 0 이라 세울 사건이면 그 자리에서 세움만 시작한다
    state.doneSent = state.pace.done;
    paceStep(state.pace, result.timeline, 0, paceOf(state.speed), s => opts.onTime?.(s, state.speed));
    state.t = state.pace.t;
    if (resume) state.catchUp = true;
    drain(state, container, opts);
    if (state.catchUp) {
        state.catchUp = false;
        paintCaughtUp(state, container);
    }
    paintClock(state, container);   // 남은 시간 — 첫 프레임 · 되감아 선 자리 (ADR-1047)
    scrollLog(state, container);
    if (!state.ended) { start(state, container, opts); wake(state, container, opts); }   // 세운 자리에 다시 섰으면 풀리는 순간에 깨운다
    renderDmg(state, container);
    renderTeams(state);   // 두 팀 판 — 0 부터 찍는다 · 재개 되감기 뒤에도 여기서 한 번 (ADR-0769)
    // 스테이지 띠 — 앱이 「그 런에 한 번」을 정하고(`opts.intro`) 여기서는 런의 처음일 때만 띄운다 · 런 도중에 들어온 관전은 안 띄운다 (ADR-0663)
    if (opts.intro && state.t <= INTRO_FROM_T) stageIntro(state, dom, stage, opts.intro);

    // 정리 함수 — 재생 위치를 돌려준다. 렌더러가 state.battle.resume 에 담아 다음 mount 에 넘기면 이어서 재생된다
    return () => {
        clearInterval(state.timer); state.timer = null;
        for (const id of state.timeouts) clearTimeout(id);
        clearTimeout(state.wake);
        passLesson(state);   // 선 안내는 본 것으로 치고 박자를 푼다 — 안 풀면 앱 시계가 이 원정을 멈춘 채 민다 (ADR-1453)
        // wall · auto (ADR-0102) — 앱 시계가 이 자리에서 이어 민다: 마지막으로 시각을 민 실제 시각 · 결과 띠가 다음 런을 세던 중이었나
        return { t: state.t, speed: state.speed, running: state.running, tab: state.tab, logf: state.logf, dmgf: state.dmgf, wall: state.wall, auto: state.auto };
    };
}

/**
 * 스테이지 띠 [2026-10-18 사용자 지시 · SCREEN_DESIGN §4-2 「스테이지 띠」 · ADR-0663] — 아레나 가운데를 붓 자국 띠가 왼쪽에서 오른쪽으로 지나가며
 * 윗줄 `[난이도] Ch1-1 · 챕터 이름` · 아랫줄 칸 이름을 든다. **덮개일 뿐이다** — 재생 · 원정 시각을 안 세우고 누름도 안 막는다(보든 안 보든 같다 · ADR-0654).
 * 띠 색 = 그 챕터의 죄종 색(어둡게 섞는 것은 CSS) · 다 지나가면 스스로 걷힌다 · 다시 그리면 재생기째 걷힌다
 * @param intro { diff } — 노말이 아닌 단의 이름(노말이면 null) · 앱이 런의 단에서 낸다
 */
function stageIntro(state, root, stage, intro) {
    const arena = root.querySelector('.arena');
    if (!arena) return;
    const ch = chapterOf(stage.chapter);
    const node = document.createElement('div');
    node.className = `stage-intro${introArt === false ? ' si-plain' : ''}`;
    node.style.setProperty('--si-sin', M.SINS[ch?.sin]?.color ?? 'var(--text-muted)');
    node.style.setProperty('--si-ms', `${Math.round(INTRO_MS * (SPEED_K[state.speed] ?? 1))}ms`);
    node.innerHTML = `<div class="si-band"></div>
        <div class="si-text">
            <div class="si-sub">${intro.diff ? `<span class="si-diff">${intro.diff}</span>` : ''}<span>Ch${stage.chapter}-${stage.stage_num}</span><span>${L(ch?.name)}</span></div>
            <div class="si-name">${L(stageName(stage))}</div>
        </div>`;
    node.addEventListener('animationend', e => { if (e.target === node) node.remove(); });
    arena.appendChild(node);
}

/* 남은 시간 [2026-11-11 사용자 지시 · SCREEN_DESIGN §4-2 「남은 시간」 · ADR-1047] — 원정 아레나 오른쪽 위에 그 스테이지의 남은 제한 시간을 **숫자만**(`m:ss`).
   제한은 스테이지 하나의 시계다(`game_logic/battle.js` — 스테이지를 열 때 0 · 라운드를 넘어 잇는다) — 재생 시각을 그대로 뺀다 · 초 올림 ·
   시각 꼬리(0.1 을 거듭 더한 부동소수)가 초 하나를 더 올리지 않게 아주 작은 여유를 뺀다 · 글자가 바뀔 때만 갈아 끼운다 · 결투 관전엔 칸이 없다 */
const clockLeftText = sec => {
    const s = Math.max(0, Math.ceil(sec - 1e-6));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
function paintClock(state, root) {
    const node = root.querySelector('.stage-clock');
    if (!node) return;
    const txt = clockLeftText(D.balance.battle_timeout_sec - state.t);
    if (node.textContent !== txt) node.textContent = txt;
}

/* ───────── 구성 ───────── */

/** 아레나 배경 — 그림 위에 어둡게 누르는 막 한 겹(카드가 배경에서 떠 보인다). 결투 판(`app.js:arenaStage`)도 같은 값을 깐다 */
export const arenaBgImage = bg => `linear-gradient(rgba(0,0,0,.42),rgba(0,0,0,.78)),url('${bg}')`;

function buildDom(state, stage, stageId, shrine, buffs, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'panel battle-panel';
    const bg = opts.background ?? stageBgOf(stageId);
    // 라운드 트랙은 **그 스테이지의 세트**를 그린다 — 챕터보스 스테이지는 보스 칸 하나다 (battle.stageRounds · 2026-09-11)
    const roundRows = opts.roundRows ?? SYS.battle.stageRounds(stage);
    const rounds = roundRows.length;
    const kindOf = n => roundRows.find(r => r.round_num === n)?.round_type ?? 'normal';
    /* 헤드는 **한 줄** [재개정 2026-09-04 사용자 지시 · SCREEN_DESIGN §4-2]
         `.bh-top` — 이름 · 라운드 트랙 ─── (밀어내기) ─── `.battle-ctrl`(배속 · 일시정지 · 건너뛰기 │ 배치 · 로그 · 누적)
       화면 전환 세그먼트는 여기 없다 — 상단바에 선다 (2026-09-11 · ADR-0094)
       「라운드 n / 총 · 종류 · 경과 시계」(`.bh-meta`)는 삭제됐고, 컨트롤 줄이 그 자리로 올라와 헤드가 2줄 → 1줄이 됐다.
       아레나와 그 아래 가방이 줄 하나만큼 위로 올라온다(가방이 화면 아래로 잘리던 것) */
    wrap.innerHTML = `
        <div class="battle-head">
            <div class="bh-top">
                <div class="bh-title">${opts.title ?? `${L(chapterOf(stage.chapter)?.name)} — ${L(stageName(stage))}`}</div>
                ${shrine && !buffs ? shrineChip(shrine) : ''}
                <div class="round-track">${
                    Array.from({ length: rounds }, (_, i) => {
                        const n = i + 1, k = kindOf(n);
                        return `<span class="rt ${k}" data-n="${n}" title="${t('bt.rTitle', { n, kind: kindLabel(k) })}">${n}</span>`;
                    }).join('')
                }</div>
                <div class="battle-ctrl">
                    ${SPEEDS.map(s => `<button class="btn sm b-speed" data-s="${s}">${t('bt.speed', { n: s })}</button>`).join('')}
                    <button class="btn sm b-pause">${t('bt.pause')}</button>
                    <button class="btn sm b-skip">${t(opts.returnLabel ?? 'bt.retreat')}</button>
                    <span class="ctrl-div"></span>
                    <button class="btn sm b-pane" data-tab="log">${t('bt.log.h')}</button>
                    <button class="btn sm b-pane" data-tab="dmg">${t('bt.tab.dmg')}</button>
                </div>
            </div>
        </div>
        <div class="battle-body">
            <div class="arena${bg ? ' has-bg' : ''}"${bg
                ? ` style="background-image:${arenaBgImage(bg)}"`
                : ''}>
                <div class="side side-enemy"></div>
                <div class="divider"><span class="muted">VS</span></div>
                <div class="side side-party"></div>
                <div class="p-belt b-belt">${potionBeltHtml(state.potion, state.t)}</div>
                ${state.enemyPotion ? `<div class="p-belt b-belt e-belt">${potionBeltHtml(state.enemyPotion, state.t)}</div>` : ''}
                ${buffs ? runBuffIconsHtml(/* @include hell */ runCurseIcon(stageId, opts.difficulty) /* @end */) : ''}
                ${stageId != null ? '<div class="stage-clock"></div>' : ''}
                <div class="battle-result"></div>
            </div>
            <div class="battle-side" hidden>
                <div class="segmented log-filter">${['all', 'party', 'enemy'].map(f => `<button class="btn sm b-logf" data-f="${f}">${t(`bt.logf.${f}`)}</button>`).join('')}</div>
                <div class="segmented dmg-filter">${['dealt', 'taken'].map(f => `<button class="btn sm b-dmgf" data-f="${f}">${t(`bt.dmgf.${f}`)}</button>`).join('')}</div>
                <div class="battle-log-wrap pane"><div class="lg-head"><span class="lg-n">${t('bt.logh.name')}</span><span class="lg-ico">${t('bt.logh.skill')}</span><span class="lg-d">${t('bt.logh.target')}</span><b class="lg-v">${t('bt.logh.val')}</b></div><div class="lg-round"></div><ul class="battle-log"></ul></div>
                <div class="battle-dmg-wrap pane" hidden></div>
            </div>
        </div>`;
    return wrap;
}

function bindControls(state, root, opts) {
    root.querySelectorAll('.b-speed').forEach(b => {
        b.onclick = () => {
            step(state, root, opts);   // 지난 눈금 이후 흐른 시간은 옛 배속으로 친다 (ADR-0102)
            state.speed = Number(b.dataset.s);
            root.querySelectorAll('.b-speed').forEach(x => x.classList.toggle('on', x === b));
            if (!state.ended) start(state, root, opts);
        };
    });
    root.querySelector(`.b-speed[data-s="${state.speed}"]`)?.classList.add('on');
    const pause = root.querySelector('.b-pause');
    pause.textContent = state.running ? t('bt.pause') : t('bt.resume');
    pause.onclick = () => {
        step(state, root, opts);       // 세우기 직전까지 흐른 시간은 친다 — 다시 틀 때는 세워 둔 시간이 안 흐른다(step 이 박자를 민다)
        state.running = !state.running;
        pause.textContent = state.running ? t('bt.pause') : t('bt.resume');
    };
    // 판 버튼 = 우측 열 여닫기 (ADR-0457 — 배치 버튼 폐기) — 닫혀 있으면 그 판을 든 열이 서고(나눔),
    //   열려 있으면 켜진 버튼은 열을 닫고(넓게) 다른 버튼은 판만 바꾼다
    root.querySelectorAll('.b-pane').forEach(b => {
        b.onclick = () => {
            if (state.layout === 'split' && state.tab === b.dataset.tab) state.layout = 'wide';
            else { state.layout = 'split'; state.tab = b.dataset.tab; }
            opts.onLayout?.(state.layout);   // 취향이라 화면 상태에 남긴다 — 다음 원정에도 이어진다
            paintLayout(state, root);
        };
    });
    // 로그 거르기 — **줄의 주체**로 전체 · 우리 · 적 (ADR-0131). 줄은 그대로 두고 목록의 `data-f` 만 바꾼다
    root.querySelectorAll('.b-logf').forEach(b => {
        b.onclick = () => { state.logf = b.dataset.f; paintPane(state, root); };
    });
    // 누적 탭 — 가한 피해 · 받은 피해 (ADR-0252). 판을 그 축으로 다시 그린다
    root.querySelectorAll('.b-dmgf').forEach(b => {
        b.onclick = () => { state.dmgf = b.dataset.f; paintPane(state, root); };
    });
    paintLayout(state, root);
    bindRunBuffTips(root, opts);
    // 철수 [개정 2026-09-14 · R89 — 옛 건너뛰기] — 진행 중이던 라운드를 버리고 원정을 끝낸다. 결과가 바뀌는 일이라 앱이 한다(`state.retreatRun`)
    root.querySelector('.b-skip').onclick = () => { clearInterval(state.timer); opts.onRetreat(); };
}

/**
 * 배치를 다시 칠한다 (2026-09-03) — 넓게 / 나눔.
 *   넓게 → 우측 열이 숨는다 · 나눔 → 우측 열이 서고 켜진 판 버튼이 그 판을 가리킨다 (ADR-0457)
 * 판(로그·누적) DOM 은 열 안에 늘 있다 — 숨어 있는 동안에도 줄은 쌓인다
 */
function paintLayout(state, root) {
    const split = state.layout === 'split';
    root.querySelector('.battle-body').classList.toggle('split', split);
    root.querySelector('.battle-side').hidden = !split;
    paintPane(state, root);
}

/** 판을 다시 칠한다 — 어느 판 · 버튼의 눌린 표시 · 로그 탭(거른 주체). 넓게 배치에서는 둘 다 숨고 눌린 표시도 없다 */
function paintPane(state, root) {
    const split = state.layout === 'split';
    root.querySelectorAll('.b-pane').forEach(b => b.classList.toggle('on', split && b.dataset.tab === state.tab));
    const log = root.querySelector('.battle-log-wrap'), dmg = root.querySelector('.battle-dmg-wrap');
    log.hidden = !(split && state.tab === 'log');
    dmg.hidden = !(split && state.tab === 'dmg');
    if (!dmg.hidden) renderDmg(state, root);
    // 판마다 제 탭 — 로그는 주체(전체 · 우리 · 적) · 누적은 축(가한 · 받은 · ADR-0252). 보이는 판의 탭만 선다
    root.querySelector('.log-filter').hidden = log.hidden;
    root.querySelector('.dmg-filter').hidden = dmg.hidden;
    root.querySelectorAll('.b-logf').forEach(b => b.classList.toggle('on', b.dataset.f === state.logf));
    root.querySelectorAll('.b-dmgf').forEach(b => b.classList.toggle('on', b.dataset.f === state.dmgf));
    root.querySelector('.battle-log').dataset.f = state.logf;
    // 숨어 있는 동안에도 줄은 쌓인다 — display:none 에서는 scrollTop 이 안 잡히므로 보일 때 맨 아래로 맞춘다.
    //   스크롤하는 것은 판이 아니라 **목록**이다 — 머리 줄은 판에 서서 안 움직인다 (ADR-0201)
    if (!log.hidden) { const ul = root.querySelector('.battle-log'); ul.scrollTop = ul.scrollHeight; }
}

/* 라운드 표시는 **트랙 하나**가 든다 [2026-09-04 사용자 지시] — 「라운드 n / 총 · 종류」 수치와 경과 시계는 삭제됐다.
   지금 몇 번째인가는 `.now` 강조가, 종류는 칸의 색(정예·보스)이 답한다 (SCREEN_DESIGN §4-2) */
/**
 * 물약 칸 한 줄 (R104 · ADR-0148) — 아레나 왼쪽 아래 구석. 찬 칸 = 그 물약 그림(`mock.potionArt`) · 빈 칸 = 점선.
 * **그림이 없는 칸은 병 실루엣이 깔린다** [2026-09-17 사용자 지시] — 칸 넷이 같은 한 장(`mock.POTION_SLOT_ART`)이고
 *   티어를 안 가린다(「여기에 물약이 들어간다」는 칸의 말이다). 찬 칸은 진하게 · 빈 칸은 옅게 — 진하기는 CSS 가 든다.
 * 재생기는 세지 않는다 — 어느 칸이 비었나는 이벤트의 `i` 가 준다.
 * **라운드를 물약 없이 시작한 칸**(칸이 `null`)은 빨간 반투명(`.none`) · 마셔서 빈 칸(`full` 이 꺼진 칸)은 빈 칸 그대로 ·
 *   열린 칸(`max`) 뒤 다 지은 칸 수(`cap`)까지는 **잠긴 칸** — 앱이 넘긴 자물쇠 그림 (2026-10-22 · R315 · ADR-0716)
 * **찬 칸은 쿨 판을 든다** [2026-11-02 · R427 · ADR-1034] — 파티 물약 쿨 동안 덮였다가 위에서부터 걷힌다 · `now` 의 남은 몫으로 선다(그린 뒤 첫 프레임에 튀지 않게) ·
 *   그 뒤로는 `refreshPotionCd` 가 프레임마다 맞춘다
 */
function potionBeltHtml(p, now = 0) {
    const mask = `<i class="cd-mask" style="transform:scaleY(${potionCdLeft(p, now)})"></i>`;
    return Array.from({ length: p.cap }, (_, i) => {
        if (i >= p.max) return `<span class="p-slot locked" data-i="${i}">${p.lock?.icon ?? ''}</span>`;
        const s = p.slots[i];
        const info = s?.full ? potionInfo(s.id) : null;
        const src = info ? M.potionArt(s.id) : null;
        const img = src ? `<img src="${src}" alt="" onerror="this.remove()">`
            : `<img class="p-bg" src="${M.POTION_SLOT_ART}" alt="" onerror="this.remove()">`;
        return `<span class="p-slot${info ? ' full' : ''}${s ? '' : ' none'}" data-i="${i}">${img}${info ? mask : ''}</span>`;
    }).join('');
}
/** 물약 쿨의 남은 몫(0 ~ 1) — 시뮬이 실은 `firedAt` → `readyAt` 로만 잰다(스킬 쿨 칸과 같은 식 · 재생기는 쿨을 계산하지 않는다) */
const potionCdLeft = (p, now) => (p.readyAt > now ? clamp01((p.readyAt - now) / Math.max(1e-6, p.readyAt - p.firedAt)) : 0);
/** 물약 쿨 판을 지금 시각으로 맞춘다 (R427 · ADR-1034) — 찬 칸 전부가 같은 높이 · 빈 칸 · 잠긴 칸 · 물약 없이 시작한 칸은 판이 없다 */
function refreshPotionCd(state, root) {
    const left = potionCdLeft(state.potion, state.t);
    for (const m of root.querySelectorAll('.b-belt:not(.e-belt) .p-slot.full > .cd-mask')) m.style.transform = `scaleY(${left})`;
    if (!state.enemyPotion) return;
    // 적 물약 쿨 — 적 쪽 하나의 쿨이다(파티와 따로 · R460 · ADR-1067)
    const eLeft = potionCdLeft(state.enemyPotion, state.t);
    for (const m of root.querySelectorAll('.e-belt .p-slot.full > .cd-mask')) m.style.transform = `scaleY(${eLeft})`;
}
/**
 * 칸마다 **물약 카드**를 건다 (SCREEN_DESIGN §2 「물약 툴팁 규격」 · ADR-0315 · ~~`title` 한 줄~~) — 칸이 문자열로 서므로
 * 그린 **뒤에** 건다. 회복량은 **그 런이 싣고 나간 값**(`slots[i].heal`)이다 — 재생기는 CSV 를 다시 읽지 않는다
 */
function bindPotionTips(state, root) {
    for (const n of root.querySelectorAll('.b-belt:not(.e-belt) .p-slot')) {
        const i = Number(n.dataset.i);
        // 잠긴 칸 — 그 칸을 여는 건물 랭크 한 줄(앱이 넘긴 `potionLocks.text` · 편성 탭과 같은 `tip-mini` · ADR-0716)
        if (i >= state.potion.max) {
            const txt = state.potion.lock?.text(i) ?? '';
            bindTipNode(n, () => { const c = document.createElement('div'); c.className = 'tip-card tip-mini'; c.innerHTML = `<div class="tip-name">${txt}</div>`; return c; });
            n.setAttribute('aria-label', txt);
            continue;
        }
        const s = state.potion.slots[i];
        bindTipNode(n, () => potionTipCard(s?.full ? s.id : null, { heal: s?.heal }));
    }
    // 적 물약 칸 — 잠긴 칸이 없다 · 물약 카드만 (R460 · ADR-1067)
    if (!state.enemyPotion) return;
    for (const n of root.querySelectorAll('.e-belt .p-slot')) {
        const s = state.enemyPotion.slots[Number(n.dataset.i)];
        bindTipNode(n, () => potionTipCard(s?.full ? s.id : null, { heal: s?.heal }));
    }
}
/** 물약 칸을 다시 칠한다 — `fired` = 방금 마신 칸이면 한 번 번쩍인다(되감기 중에는 안 번쩍인다 · 스킬 칸의 `fire` 와 같은 520ms) ·
 *  `side` = 'enemy' 면 적 물약 띠(결투 · R460) */
function paintPotion(state, root, fired = -1, side = 'party') {
    const enemy = side === 'enemy';
    if (!enemy && fired < 0 && state.enemyPotion) paintPotion(state, root, -1, 'enemy');   // 통째로 다시 칠할 때(되감기 끝 · 라운드) 적 띠도 같이
    const belt = root.querySelector(enemy ? '.e-belt' : '.b-belt:not(.e-belt)');
    if (!belt || state.catchUp) return;      // 되감는 동안은 안 칠한다 — 끝에 한 번 (`paintCaughtUp`)
    belt.innerHTML = potionBeltHtml(enemy ? state.enemyPotion : state.potion, state.t);
    bindPotionTips(state, root);
    if (fired < 0) return;
    const slot = belt.querySelector(`.p-slot[data-i="${fired}"]`);
    if (!slot) return;
    slot.classList.add('fire');
    state.timeouts.push(setTimeout(() => slot.classList.remove('fire'), 520));
}

function paintRound(state, root) {
    if (state.catchUp) return;
    root.querySelectorAll('.rt').forEach(n => {
        const v = Number(n.dataset.n);
        n.classList.toggle('done', v < state.round);
        n.classList.toggle('now', v === state.round);
    });
}

/* ───────── 렌더 ───────── */

/* 정예의 죄종 접두 이름(「나태의 고블린 전사」)은 관전에서 안 쓴다 (2026-09-03 사용자 지시) —
   정예임은 라벨·노란 테두리가 이미 말하고, 접두가 붙으면 같은 몬스터가 다른 이름으로 로그·누적에 흩어진다.
   조립 규칙(`naming.js:eliteName`)은 살아 있다 — 화면이 안 부를 뿐이다 */
const enemyName = e => e.hero?.name ?? monsterName(e.monsterId);
const enemyList = state => state.enemies.map(e => L(e.name)).join(', ');
/* 띠 왼쪽의 신원 한 조각 (2026-09-03 사용자 지시 · SCREEN_DESIGN §4-2) — 영웅은 레벨·직업, 몬스터는 정예/보스 라벨.
   일반 몬스터는 빈 채다(테두리 색이 이미 말한다). 라벨은 라운드 종류와 같은 `kind.*` 키를 재사용한다 */
const clsName = id => { const c = D.classes.find(x => x.id === id); return c ? L(c) : (id ?? ''); };
/* 직업 자리 — **전직한 영웅은 전직 이름**(`hero.advance` = 갈래 id → `advance.csv` 이름 · 결투 상대 영웅도) [2026-11-13 사용자 지시 · ADR-1076].
   전직 전 · 전직하는 중(`advance` 가 아직 빈다) · 몬스터는 기본 직업 이름 */
const advName = id => { const a = (D.advanceRows ?? []).find(r => r.advance_id === id); return a ? L({ ko: a.name_kr, en: a.name_en, zh: a.name_zh }) : ''; };
const jobName = (hero, cls) => (hero?.advance && advName(hero.advance)) || clsName(cls);
const gradeLabel = u => u.grade === 'elite' ? t('kind.elite')
    : u.grade === 'stage_boss' ? t('kind.boss')
    : u.grade === 'chapter_boss' ? t('kind.chapterBoss') : '';
/* 개편판 몬스터 카드 이름 줄의 등급 칩 [2026-10-24 사용자 지시 · ADR-0759] — 정예 「정예」 · 스테이지보스와 챕터보스는 둘 다 「보스」 · 일반은 없다.
   모양은 죄종 칩(`sin-chip`) · 색은 라운드 트랙 · 로그의 등급 칸과 같다(`.grade-chip.elite` · `.boss`) */
const gradeChip = u => u.grade === 'elite' ? `<span class="sin-chip grade-chip elite">${t('kind.elite')}</span>`
    : u.grade === 'stage_boss' || u.grade === 'chapter_boss' ? `<span class="sin-chip grade-chip boss">${t('kind.boss')}</span>` : '';
/* 정예 특성 칩 — 카드 띠 오른쪽 · 오른쪽 맞춤 [2026-10-24 사용자 지시 · ADR-0775 · 칩 모양 ADR-0768] — 칸마다 칩 하나(이름):
   죄종 칸 = 그 죄종의 형용사(「분노하는」 · 죄종 색 · ADR-1191) · 능력치 칸 = 이름(본문 색) · 방어 칸 = 이름(피해 종류 색) · 칩 모양은 죄종 칩과 같다.
   카드 크기는 그대로 · 띠가 모자라면 왼쪽 신원이 먼저 줄어든다(CSS) · 글씨는 카드 밖으로 안 나간다.
   로직이 굴려 실어 온 칸(`round` 적 항목의 `traits` = `[{slot, id}]` · R344 · INTERFACE §2-6)을 `eliteTraitView` 가 이름 · 색으로 바꾼다 —
   죄종 칸 id = 마스터리 T1 노드 · 능력치 칸 id = 능력치 · 방어 칸 id = 피해 종류. 칩 항목 = `{name:{ko,en}, color}`.
   개발용 `&traits=<단>`(normal · nightmare · hell = 칸 하나 · 둘 · 셋)은 그 런의 단과 상관없이 **고정 예시**로 덮는다:
   그 정예의 죄종 · 키에서 고른다(난수 아님) · `&traits=max` = 칸마다 **지금 언어에서 가장 긴 이름**(죄종은 일곱 죄종 전체에서) —
   띠에서 신원이 얼마나 줄어드는지 보는 자리다(ADR-0775) */
/* @include debug */
const TRAIT_Q = new URLSearchParams(location.search).get('traits');
const TRAIT_DEMO = { normal: 1, nightmare: 2, hell: 3, max: 3 }[TRAIT_Q] ?? 0;
const keyHash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const longestName = list => list.reduce((a, b) => (L(b.name).length >= L(a.name).length ? b : a));   // 같은 길이면 뒤 — Frostproof · Venomproof 중 실제로 넓은 쪽
const demoEliteTraits = e => {
    if (!TRAIT_DEMO || e.grade !== 'elite' || !M.SINS[e.sin]) return null;
    if (TRAIT_Q === 'max') return [
        longestName(Object.keys(M.ELITE_TRAIT_SIN).map(sinChip)),
        longestName(M.ELITE_TRAIT_ENCHANT.map(enchantChip)),
        longestName(M.ELITE_TRAIT_DEF.map(d => ({ name: d, color: `var(--dt-${d.dt})` }))),
    ];
    const h = keyHash(`${e.key}:${e.monsterId}`);
    const out = [sinChip(e.sin)];
    if (TRAIT_DEMO >= 2) out.push(enchantChip(M.ELITE_TRAIT_ENCHANT[(h >>> 4) % M.ELITE_TRAIT_ENCHANT.length]));
    if (TRAIT_DEMO >= 3) { const d = M.ELITE_TRAIT_DEF[(h >>> 8) % M.ELITE_TRAIT_DEF.length]; out.push({ name: d, color: `var(--dt-${d.dt})` }); }
    return out;
};
/* @end */
/* 죄종 칸 칩 = **그 죄종의 형용사**(「분노하는」) · 죄종 색 — 붙은 마스터리 칸과 상관없이 같은 글자 [2026-11-15 사용자 지시 · ADR-1191] */
const sinChip = sin => ({ name: M.ELITE_TRAIT_SIN[sin], color: M.SINS[sin]?.color ?? null });
/* 강화 칸 칩 = 강화 이름(「화염 강화」) · 피해 종류 색 [2026-11-17 · R528 · ADR-1246 — 옛 능력치 칸 대체] */
const enchantChip = x => ({ name: x, color: `var(--dt-${x.el})` });
const eliteTraitView = traits => (traits ?? []).map(({ slot, id } = {}) => {
    if (slot === 'sin') {
        const n = (D.masteryNodes ?? []).find(x => x.node_id === id);
        return n && M.ELITE_TRAIT_SIN[n.owner_id] ? sinChip(n.owner_id) : null;
    }
    if (slot === 'enchant') { const x = M.ELITE_TRAIT_ENCHANT.find(e => e.el === id); return x ? enchantChip(x) : null; }
    /* @include defense */
    if (slot === 'def') { const d = M.ELITE_TRAIT_DEF.find(x => x.dt === id); return d ? { name: d, color: `var(--dt-${d.dt})` } : null; }
    /* @end */
    return null;
}).filter(Boolean);
const traitsHtml = u => u.eliteTraits?.length
    ? `<div class="unit-traits">${u.eliteTraits.map(x => `<span class="trait-chip"${x.color ? ` style="color:${x.color}"` : ''}>${L(x.name)}</span>`).join('')}</div>`
    : '';
const identOf = (u, state) => u.hero ? `${lvSpan(state, u, u.hero.level)} · ${jobName(u.hero, u.cls)}` : gradeLabel(u);
/* 몬스터의 종족 — `monster.csv:monster_type` 의 이름(의뢰가 검증한 `SYS.commission.races`) [2026-10-03 사용자 지시 · ADR-0494].
   영웅(결투장의 적 영웅 포함)은 종족이 없다 */
const raceLabel = u => {
    const type = u.hero ? null : D.monsters?.[u.monsterId]?.monster_type;
    const r = type ? SYS.commission?.races?.find(x => x.id === type) : null;
    return r ? L(r.name) : '';
};
/* 개편판 신원 — **양 진영 같은** `Lv.n · 직업` [2026-09-21 사용자 지시 · ADR-0275] · 몬스터는 그 뒤에 `· 종족`(ADR-0494). 정예 · 보스 라벨은 띠 오른쪽(`gradeLabel`)으로 간다.
   몬스터 레벨 = 결과가 싣는 세부 능력치의 레벨(`sheet.level` — 이번 런의 스테이지 레벨 · 몬스터도 영웅과 같은 computeCombat 을 지난다) ·
   직업 = `monster.csv:cls`(영웅과 같은 다섯 직업). 값이 없으면 그 조각만 빠진다 — 지어내지 않는다 */
const identV2 = (u, state) => {
    const lv = u.side === 'party' ? (u.hero?.level ?? 1) : u.sheet?.level;
    const cls = u.hero?.cls ?? D.monsters?.[u.monsterId]?.cls;
    return [lv != null ? lvSpan(state, u, lv) : '', cls ? jobName(u.hero, cls) : '', raceLabel(u)].filter(Boolean).join(' · ');
};
/* 신원의 레벨 칸 — `Lv.n` 을 제 칸(`.unit-lv`)에 든다. **영웅이 본 적 없는 레벨업이면 반짝인다**(`lv-new` — 그 영웅 카드를 누르면 걷힌다)
   [2026-09-29 · SCREEN_DESIGN §4-2 · ADR-0440 · 누르는 자리 ADR-0463]. 본 레벨은 앱의 화면 상태다(`opts.lvUnseen` — 세이브 밖 · 새로고침하면 걷힌다) */
const lvSpan = (state, u, lv) => `<span class="unit-lv${u.hero && state?.lvUnseen?.(u.hero) ? ' lv-new' : ''}">Lv.${lv}</span>`;

/* ───────── 진형 (⚠ 목업 · SCREEN_DESIGN §4-1 · §4-2) ─────────
   두 진영이 **같은 규칙**으로 선다 (2026-09-09 사용자 지시 — 적도 파티처럼).
   랭크가 어디서 오는지만 다르다: 파티는 편성 화면이 찍어 보낸 진형, 적은 **몬스터 역할**(`monster.csv:role`). */

/** 적의 랭크 — **`monster_role.csv` 가 SSOT 다** [2026-09-09 진형 확정으로 CSV 이관].
 *  ~~화면이 `ENEMY_BACK_ROLES` 집합을 들고 있던 것~~ 은 폐기: 같은 규칙을 전투(`battle.js:rankOfRole`)도 읽으므로
 *  두 곳에 적으면 화면과 계산이 갈린다. 모르는 역할은 전열(0) — 계산 쪽과 같은 낙하 규칙이다. */
const enemyRank = id => D.monsterRoles?.[D.monsters?.[id]?.role]?.rank ?? 0;

/**
 * 진영 하나의 자리를 정한다 — 각 유닛에 **가로 차례**(`u.order`)를 박고 **깊이**(랭크 수)를 돌려준다.
 *
 * 가로 차례는 「각 랭크를 같은 너비에 고르게 편다」로 나온다 [2026-09-09 사용자 지시] — k 명짜리 랭크의 i 번째가
 * `x = (i + 0.5) / k` 에 서고, 전원을 그 x 로 줄 세운 것이 화면 차례다. **수가 적은 랭크가 저절로 가운데로 온다**:
 *   · 2·1 → 앞 0.25 · **뒤 0.5** · 앞 0.75  = 앞 둘이 양옆, 뒤 하나가 그 사이 (삼각)
 *   · 1·2 → 뒤 0.25 · **앞 0.5** · 뒤 0.75  = 그 뒤집힌 꼴
 * 랭크를 **줄이 아니라 세로 어긋남**으로 그리는 화면이라(카드가 진영마다 한 줄에 선다 — 두 줄은 1280 에서 세로가 모자란다)
 * 가로 차례까지 정해야 진형이 모양으로 읽힌다.
 *
 * ⚠ **깊이는 정원이 아니라 실제로 찬 랭크 수**다 — 한 랭크에 다 몰리면(전원 근접인 적 · 템플릿 3) 1 이 되고,
 *   그러면 CSS 규칙이 하나도 안 걸려 **아무도 안 밀린다.** 있지도 않은 후열 때문에 전열이 올라가 있는 그림을 막는다.
 */
function layoutRanks(list) {
    const byRank = new Map();
    for (const u of list) {
        const r = u.rank ?? 0;
        if (!byRank.has(r)) byRank.set(r, []);
        byRank.get(r).push(u);
    }
    if (byRank.size <= 1) { list.forEach((u, i) => { u.order = i; }); return 1; }
    const spread = [];
    for (const [r, members] of byRank) members.forEach((u, i) => spread.push({ u, r, x: (i + 0.5) / members.length }));
    // x 가 같으면 앞 랭크가 먼저다 — 결정적이어야 같은 편성이 늘 같은 그림으로 선다
    spread.sort((a, b) => a.x - b.x || a.r - b.r);
    spread.forEach((e, n) => { e.u.order = n; });
    return Math.max(...byRank.keys()) + 1;
}

/* 관전 카드 개편판 [2026-09-21 사용자 지시 · ADR-0262] — 이름 띠(신원 · 이름이 카드 맨 위 전폭 띠로)와 **뒤따르는 카드 개편 전부**가
   이 스위치 하나 아래에 선다: JS 는 `cardV2()` 로 가르고 CSS 는 `.unit.v2` 아래에만 둔다 — 그래야 한 번에 개편 전으로 돌아간다.
   **되돌림** — `CARD_V2 = false` 한 줄이면 모든 브라우저에서 개편 전 카드(ADR-0017 모양)다.
   개편판으로 고정 [2026-10-09 사용자 지시 · ADR-0566] — 개발용 전/후 버튼(`<html data-card>` 로 이 브라우저에서만 덮어쓰던 것)은 걷었다 */
const CARD_V2 = true;
const cardV2 = () => CARD_V2;

/* 공격자 포커스 [2026-10-03 사용자 지시 · 비교용 임시 — SCREEN_DESIGN §10-2] — 한 유닛이 행동하면 **재생 시각을 세우고 그 행동을 세 박자로 보인다**:
     ① 올라감 — 행동한 카드가 상대 진영 쪽으로 나간다(`fx-advance`). 그동안 그 행동의 사건은 아직 안 적용한다
     ② 타격 — 나간 채로 그 행동의 사건(시전 · 타격 · 회복 · 창 · 쓰러짐)을 적용하고 잠깐 선다 — 맞는 반응 · 숫자가 이때 뜬다
     ③ 내려옴 — 세움이 풀리면 제자리로 돌아오고 재생이 이어진다
   다른 카드의 행동 게이지 · 창 시간 · 다음 사건은 ①②동안 멈춰 시선이 행동한 카드에 모인다.
   「공격 시 흔들림」(fx.js:lungeFxOn)이 꺼져 있으면 ①③ 없이 ②의 세움만 한다.
   `stop` = 세우기만 · `dim` = 세운 동안 그 행동에 안 낀 카드를 어둡게 · `off` = 세움 없는 재생 · 기본은 `off`(ADR-0713) ·
   `skill`(Skill Dim) = 스킬 시전(`pace.js:isSkillAct`)만 `dim` 처럼 세우고 나머지 행동은 `off` 처럼 그린다 · `skillstop`(Skill Stop) = 그 `stop` 판(SCREEN_DESIGN §10-2).
   개발용 비교 버튼(devcompare.js — ⚙ 설정 탭 · 임시)이 `<html data-focus="off|stop|dim|skillstop|skill">` 로 **이 브라우저에서만** 고른다.
   **세움은 시계의 일이다** [2026-10-17 사용자 지시 · ADR-0654] — 언제 · 얼마나 서나는 `pace.js` 의 걸음이 정하고 재생기는 그 박자를 그린다.
   앱 시계(안 보는 부대 · 숨긴 탭)도 같은 걸음을 쓰므로 세운 만큼 원정이 늦게 가는 것은 **보든 안 보든 같다** */
export const FOCUS_MODES = ['off', 'stop', 'dim', 'skillstop', 'skill'];
const FOCUS_DEFAULT = 'stop';   // 2026-12-02 ADR-1509 — 관리자 모드가 꺼진 화면(배포판은 늘)도 이 값이다 (~~off~~ ADR-0713 · ~~dim~~ ADR-0621)
export const focusMode = () => { const v = document.documentElement.dataset.focus; return FOCUS_MODES.includes(v) ? v : FOCUS_DEFAULT; };
/** 지금 설정의 세움 길이 — 포커스 · 공격 시 흔들림 · 배속 배수(`SPEED_K`). 재생기와 앱 시계가 같이 읽는다 (`pace.js:paceCfg`) ·
 *  라운드 사이 숨(ADR-0500)은 포커스와 상관없이 선다 */
export const paceOf = speed => paceCfg(focusMode(), lungeFxOn(), speed, SPEED_K[speed] ?? 1, isChargeShot);
/** 세우는 정신 집중의 방 — 모으기(`cast = channel_charge` · 스나이프)의 쏘는 방뿐. 끊어 치기 · 계속 닳기의 뒤 방은 안 선다 (ADR-1124) */
const isChargeShot = ev => isChargeCast(ev.s);
/** 박자가 세운 행동을 그린다 — 세움이 바뀐 걸음에만. ① 동안은 행동한 카드가 나가 있고(그 행동은 아직 안 적용) ② 동안은 적용한 채 나가 있다 ·
 *  Dim 이면 그 행동에 안 낀 카드를 어둡게 · 세움이 풀리면 ③ 돌아온다(전환은 CSS). 라운드 숨은 그림이 없다 */
function syncFocus(state, root, opts) {
    if (state.catchUp) return;   // 되감는 동안은 카드가 없다 — 되감기 뒤 첫 걸음이 그린다
    const p = state.pace, tl = opts.result.timeline;
    const g = (p.phase === 'rise' || p.phase === 'focus') && !state.ended ? p.g0 : -1;
    if (g === state.focusG) return;
    state.focusG = g;
    root.querySelector('.arena')?.classList.remove('focus-dim');
    for (const n of root.querySelectorAll('.unit-slot.focus-in')) n.classList.remove('focus-in');
    // Off 의 나감(`.off-rise` — Skill Dim 에서 세움 밖의 행동)은 `syncOffRise` 가 걷는다.
    // 정신 집중이 열린 카드는 내리지 않고 그 표지로 넘긴다 — 방 사이에도 나간 채 서고 닫히면 `syncOffRise` 가 내린다 (Stop · Dim · ADR-1087)
    const hold = new Set();
    for (const u of state.units.values()) if (u.chan && u.hp > 0) hold.add(u.node?.parentElement);
    for (const n of root.querySelectorAll('.unit-slot.fx-advance:not(.off-rise)')) {
        if (hold.has(n)) n.classList.add('off-rise'); else n.classList.remove('fx-advance');
    }
    if (g < 0) return;
    const key = actorOf(tl[g]);
    if (focusMode() === 'dim' || focusMode() === 'skill') {
        const keys = new Set();   // 그 행동에 낀 유닛 — 행동한 쪽 · 맞은 쪽 · 창을 받은 쪽 · 불린 무리
        for (let j = g; j < p.g1; j++) {
            const ev = tl[j];
            for (const k of [ev.u, ev.a, ev.d]) if (k != null) keys.add(k);
            for (const e of ev.units ?? []) keys.add(e.key);
        }
        root.querySelector('.arena')?.classList.add('focus-dim');
        for (const k of keys) state.units.get(k)?.node?.parentElement?.classList.add('focus-in');
    }
    const slot = state.units.get(key)?.node?.parentElement;
    if (!lungeFxOn() || !slot?.isConnected) return;
    const k = SPEED_K[state.speed] ?? 1;
    slot.style.setProperty('--fx-k', k);   // 전환 길이가 세우는 길이와 같은 배수를 타게 — 연출이 아직 안 선 칸은 비어 있다
    // 사건은 눈금 사이에 나므로 그리는 순간 ① 의 앞부분이 이미 지나 있다(×1 이면 최대 0.1초) — 남은 ① 에서 선 박자(PEAK_MS)를 빼고
    // 그 안에 다 올라가게 전환을 줄인다. 안 줄이면 다 올라가기도 전에 때린다 [2026-10-21 사용자 「올라가면서 말고 올라가서」]
    const rise = p.phase === 'rise' ? Math.max(0, Math.min(RISE_MS, p.hold / k - PEAK_MS)) : RISE_MS;
    slot.style.setProperty('--rise-ms', `${Math.round(rise * k)}ms`);
    slot.classList.add('fx-advance');
    // Skill Stop · Skill Dim — 풀린 뒤 내려오는 것은 Off 의 몫(`syncOffRise` — 때린 뒤 잠깐 섬 · 정신 집중이 열린 동안 나간 채)
    if (isSkillOnly(focusMode())) slot.classList.add('off-rise');
}
/* Focus Off 의 나감 [2026-10-21 사용자 「Focus가 off일 때도 stop이나 dim일 때처럼 영웅들이 천천히 올라와서 때리고 내려가도록」 · SCREEN_DESIGN §10-2] —
   Off 는 시각을 안 세운다. 그래서 같은 세 박자를 **시각을 따라** 그린다: 행동이 `RISE_MS + PEAK_MS` 앞으로 다가오면 그 카드가 미리 올라가기 시작해
   행동하는 순간엔 다 나가 있고(① — Stop · Dim 과 같은 `.fx-advance`), 때린 뒤 `OFF_STAY_MS` 동안 나간 채 섰다가(②) 제자리로 내려온다(③ — 기본 전환).
   앞의 행동을 보려고 엔진을 그 시각까지 먼저 민다(`onTime` — 걸음의 내다보기와 같은 일이다). 원정 빠르기 · 결과는 안 바뀐다.
   어느 카드가 나가 있어야 하나는 걸음마다 타임라인에서 다시 센다 — 되감기 · 다시 그리기 뒤에도 그대로 맞는다.
   미리 못 본 행동(되감기 직후 · 한 걸음에 다가와 지나간 행동)은 옛 튀어나감(`fx.js:lunge`)으로 그린다 */
const OFF_STAY_MS = 200;   // ② 때린 뒤 나간 채 서 있는 시간(실제 ms · 배속 1) — 시각은 그대로 흐른다. 화면 연출의 길이라 CSV 가 아니다
const OFF_LOOK_SEC = 1;    // 내다보는 재생 시각의 상한(초) — 걸음의 내다보기(`pace.js:LOOK_SEC`)와 같다. 높은 배속에선 올라감이 그만큼 짧아진다
function syncOffRise(state, root, opts) {
    const want = new Map();   // 나가 있을 카드 → 그 카드의 다가오는 행동 시각(이미 때렸으면 null)
    const fm = focusMode(), tl = opts.result.timeline;
    if ((fm === 'off' || isSkillOnly(fm)) && lungeFxOn() && !state.catchUp && !state.ended) {
        const t = state.t, sp = state.speed, k = SPEED_K[sp] ?? 1;
        // 눈금 한 칸(TICK)을 더 본다 — 눈금 사이에 다가온 행동도 올라감을 다 갖게(먼저 본 만큼 선 박자가 그 눈금 몫 길어진다)
        const ahead = Math.min(OFF_LOOK_SEC, (RISE_MS + PEAK_MS) * k / 1000 * sp + TICK), stay = OFF_STAY_MS * k / 1000 * sp;
        opts.onTime?.(t + ahead, sp);
        for (let j = state.idx - 1; j >= 0 && tl[j].t >= t - stay && tl[j].e !== 'round'; j--) {
            const key = actorOf(tl[j]);
            if (key != null) want.set(key, null);
        }
        for (let j = state.idx; j < tl.length && tl[j].t <= t + ahead && tl[j].e !== 'round' && tl[j].e !== 'end'; j++) {
            const key = actorOf(tl[j]);
            if (key == null || want.has(key)) continue;
            // Skill Stop · Skill Dim — 세울 스킬 시전은 미리 안 올린다(박자가 거기서 서고 `syncFocus` 의 ①이 올린다) · 이미 나가 있으면 그대로 둔다
            want.set(key, isSkillOnly(fm) && isSkillAct(tl[j]) ? null : tl[j].t);
        }
    }
    if (lungeFxOn() && !state.catchUp && !state.ended) {
        // 정신 집중이 열린 카드는 끝날 때까지 나간 채 선다 (R318 · ADR-0720) — 방 사이(주기)가 내다보기보다 길어도 안 내려온다 ·
        // Stop · Dim 도 방마다 오르내리지 않고 뒤 방에 서지도 않는다(pace.js · ADR-1087 · ADR-1124)
        for (const [key, u] of state.units) if (u.chan && u.hp > 0 && !want.has(key)) want.set(key, null);
        // Stop · Dim — 세움 없이 지나간 마지막 방 뒤에도 Off 처럼 `OFF_STAY_MS` 섰다가 내려온다(때리면서 내려오지 않게)
        if (!(fm === 'off' || isSkillOnly(fm))) {
            const stay = OFF_STAY_MS * (SPEED_K[state.speed] ?? 1) / 1000 * state.speed;
            for (let j = state.idx - 1; j >= 0 && tl[j].t >= state.t - stay && tl[j].e !== 'round'; j--)
                if (tl[j].e === 'chan' && !want.has(tl[j].u)) want.set(tl[j].u, null);
        }
        // 지금 세운 행동의 카드는 ② 동안 그대로 — 마지막 방이 같은 순간에 닫아도(`chanEnd`) 내려오는 것은 세움이 풀린 뒤다
        const key = state.focusG >= 0 ? actorOf(tl[state.focusG]) : null;
        if (key != null && !want.has(key)) want.set(key, null);
    }
    const k = SPEED_K[state.speed] ?? 1;
    for (const [key, u] of state.units) {
        const slot = u.node?.parentElement;
        if (!slot?.isConnected) continue;
        if (!want.has(key)) { if (slot.classList.contains('off-rise')) slot.classList.remove('off-rise', 'fx-advance'); continue; }
        const at = want.get(key);
        if (at == null || slot.classList.contains('fx-advance')) continue;   // 이미 나가 있다 · 때린 뒤에 처음 보는 카드는 새로 안 올린다
        // 남은 시간에서 선 박자(PEAK_MS)를 빼고 그 안에 다 올라가게 — 늦게 본 만큼 전환이 짧아진다(`syncFocus` 와 같은 셈)
        const rise = Math.max(0, Math.min(RISE_MS * k, (at - state.t) / state.speed * 1000 - PEAK_MS * k));
        slot.style.setProperty('--fx-k', k);
        slot.style.setProperty('--rise-ms', `${Math.round(rise)}ms`);
        slot.classList.add('off-rise', 'fx-advance');
    }
}
/** 세움이 풀리는 순간에 깨운다 — 눈금(TICK)을 기다리지 않는다. 늦게 깨도 박자는 안 틀린다(걸음이 흐른 시간을 그대로 갚는다) */
function wake(state, root, opts) {
    clearTimeout(state.wake);
    // 안내 멈춤(`lesson`)은 끝이 없다 — 누름이 푼다 · 깨울 시각을 안 건다(`setTimeout(Infinity)` 는 곧바로 불린다)
    state.wake = state.pace.phase && Number.isFinite(state.pace.hold) && state.running && !state.ended ? setTimeout(() => step(state, root, opts), state.pace.hold + 1) : 0;
}

/* 신단 카드 [2026-09-29 사용자 지시 · SCREEN_DESIGN §4-2 「신단」 · ADR-0449] — 이긴 칸 뒤 적 진영에 몬스터 카드와 **같은 틀**로 선다.
   띠 오른쪽(정예 · 보스 라벨 자리) = 「신단 획득」 · 초상 = 신단 그림 · 이름 줄 = 이름뿐(이름이 죄종을 말한다) ·
   HP · 행동 게이지 자리에 효과 줄. 카드 자체에는 툴팁 · 클릭이 없다.
   **스킬 칸 `active_slots` 개** [2026-09-29 사용자 지시 · ADR-0452] — 몬스터 카드와 같은 줄 · 효과 하나 = 칸 하나(앞 칸부터 · 나머지는 빈 칸) ·
   그림 = 그 신단의 죄종 아이콘(`mock.sinIcon` · 찬 칸 전부 같다 — ADR-0455) · 덮개 없이 늘 걷힌 칸 · 칸에 올리면 그 효과 */
function paintShrineCard(side, id, v2) {
    const s = shrineInfo(id);
    if (!s) return;
    const name = L(s.name), got = t('bt.shrineGot'), fx = shrineFxList(id), ico = shrineSinImg(s.sin);
    const top = v2 ? `<div class="unit-top"><span class="unit-ident"></span><span class="unit-grade">${got}</span></div>` : '';
    const idRow = v2 ? `<div class="unit-id"><span class="unit-name">${name}</span></div>`
        : `<div class="unit-id"><span class="unit-ident">${got}</span><span class="unit-name">${name}</span></div>`;
    const slots = Array.from({ length: Math.max(D.balance.active_slots, fx.length) }, (_, i) => fx[i]
        ? `<div class="cd-slot" data-i="${i}"><span class="cd-g">${ico}</span></div>`
        : `<div class="cd-slot empty"></div>`).join('');
    side.innerHTML = `<div class="unit-slot${v2 ? ' v2' : ''}" data-rank="0"><div class="unit shrine${v2 ? ' v2' : ''}">
        ${top}
        <div class="unit-body">
            <div class="sprite has-face"><img src="${s.img}" alt="${name}" onerror="this.remove()"></div>
            <div class="unit-info">${idRow}${fx.map(f => `<div class="shrine-fx">${f.text}</div>`).join('')}<div class="cd-list">${slots}</div></div>
        </div>
    </div></div>`;
    side.querySelectorAll('.cd-slot[data-i]').forEach(n => bindTipNode(n, () => shrineTipCard(s, fx[Number(n.dataset.i)])));
}
/** 신단 효과 칸의 그림 — 그 신단의 죄종 아이콘(ADR-0455) · 스킬 아이콘과 같은 회색 실루엣이라 칠하지 않고 그대로 넣는다 · 그림이 없으면 스킬과 같은 검은 칸 (ADR-0162) */
const shrineSinImg = sin => { const src = M.sinIcon(sin); return src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove()">` : '<i class="sk-noart"></i>'; };
/** 신단 효과 칸의 툴팁 — 창 뱃지 툴팁(`effectTipCard`)과 같은 틀: 그림 + 신단 이름 · 효과 한 줄. 남은 시간은 안 적는다 (CLAUDE.md 규칙 7 · ADR-0452) */
function shrineTipCard(s, f) {
    const c = document.createElement('div');
    c.className = 'tip-card effect-tip';
    c.innerHTML = `
        <div class="tip-effect-head"><div class="tip-name"><span class="tip-sk-ico">${shrineSinImg(s.sin)}</span>${L(s.name)}</div></div>
        <div class="tip-effect-summary">${f.text}</div>`;
    return c;
}

function renderUnits(state, root) {
    if (state.catchUp) return;      // 되감는 동안은 카드를 안 짓는다 — `u.node` 가 비어 있어 `refreshUnit` 도 그냥 지나간다
    // 선 카드들의 스킬 그림만 미리 읽는다 — 첫 라운드 · 라운드마다 바뀐 적 · 불린 무리 · 갈아입기가 다 여기를 지난다.
    //   스킬 이펙트가 꺼져 있으면 안 읽는다 (ADR-0515 · ADR-0520 · DEV_PLAN §4 #86) · 종류 공통 그림은 꺼져 있다
    //   모으기 스킬이 있으면 기운 그림도 같이 (ADR-1252)
    const ids = [...state.party, ...state.enemies].flatMap(u => (u.skills ?? []).map(s => s.id));
    fxPreloadSkills(ids, ids.some(isChargeCast));
    const v2 = cardV2();
    for (const [sel, list] of [['.side-enemy', state.enemies], ['.side-party', state.party]]) {
        const side = root.querySelector(sel);
        side.innerHTML = '';
        // 이긴 끝에 신단이 섰다 — 쓰러진 몬스터 대신 그 자리에 신단 카드 한 장 (ADR-0449)
        if (sel === '.side-enemy' && state.shrineCard) { side.dataset.depth = 1; paintShrineCard(side, state.shrineCard, v2); continue; }
        // 진형 — **양 진영 같다** (2026-09-09 사용자 지시). 깊이와 랭크만 넘기고 미는 폭·방향은 CSS 가 든다
        // (수치가 스타일에 산다). 방향은 진영이 정한다 — 전열은 언제나 VS 쪽이라 위 진영과 아래 진영이 서로 뒤집힌다
        side.dataset.depth = layoutRanks(list);
        for (const u of list) {
            const n = document.createElement('div');
            const boss = u.grade === 'stage_boss' || u.grade === 'chapter_boss';
            // 등급이 카드의 색을 정한다 — 몬스터는 스폰 등급(정예·보스), 영웅은 **영웅 등급**(`hero_tier.csv:color_hex`).
            // 죄종은 색을 갖지 않는다 (2026-09-03 사용자 지시 · SCREEN_DESIGN §5) — 몬스터 등급 색은 CSS 가 클래스로 든다.
            // 영웅 등급 색은 **CSV 에서 읽어 변수(`--tier-line`)로 건다** (2026-09-15) — CSS 에 등급마다 줄을 박아 뒀더니 09-14 에 생긴 `normal`
            //   (그리고 `magic`)은 줄이 없어 진영색 파랑으로 떨어졌다. 띠 카드(app.js `tierColor`) · 유닛 툴팁(tip.js `--unit-line`)과 같은 출처다
            //   모르는 등급은 `rare` 로 — 두 곳의 `tierOf` 와 같은 폴백이다(영웅이 없는 파티 유닛도 옛 `tier-rare` 그대로)
            const tierLine = u.hero ? heroTierColor(u.hero) : null;
            // `click` = 누르면 장착 대상이 되는 영웅 카드 · `on` = 지금 장착 대상 (ADR-0137)
            const pick = u.hero && state.onPickHero ? ` click${u.hero.uid === state.pickedUid ? ' on' : ''}` : '';
            n.className = `unit ${u.side}${u.grade === 'elite' ? ' elite' : ''}${boss ? ' boss' : ''}${pick}${u.hp <= 0 ? ' dead' : ''}${v2 ? ' v2' : ''}`;
            if (tierLine) n.style.setProperty('--tier-line', tierLine);   // ⚠ 색은 데이터 값이라 인라인이다 — 규칙(어느 변을 칠하나)은 CSS 가 든다
            // ⚠ **죄종 테두리색은 걷었다** (2026-09-03 사용자 지시) — 정예의 윗변을 죄종 색으로 칠하던 인라인 스타일이다.
            // 「죄종인지 정예인지 안 보이게」와 정면으로 부딪히고, 인라인이라 정예의 노란 테두리(.unit.elite)를 **윗변에서만 이겨** 테두리가 두 색이 됐다.
            // 이제 카드의 테두리는 등급만 말한다: 일반 = 진영색 윗변 / 정예 = 노랑 / 보스 = 빨강
            const name = L(u.name);
            const face = u.hero ? M.heroFace(u.hero) : monsterFace(u.monsterId, u.grade);
            // **양쪽 다 밑에 아무것도 안 깐다** — 아트가 없거나 `onerror` 로 빠지면 빈 네모다.
            // ⚠ 영웅은 2026-09-03 (직업 글리프가 배경 투명 PNG 사이로 비쳤다), **몬스터는 2026-09-06** 사용자 지시다.
            //   몬스터에 남아 있던 것은 이름 **이니셜 글자 하나**였고, 같은 이유로 그림 위에 비쳤다.
            //   09-03 에 죄종 색 원판을 이미 걷었으므로(「카드 형태를 똑같이」·「죄종 안 보이게」) 이제 폴백은 완전히 빈 칸이다
            // ~~경험치 줄~~(ADR-0435)은 같은 날 걷었다 — 사용자 「보라색 선 필요없음」 (ADR-0439)
            // 죽어 있는 챕터보스 — 결과 띠가 재등장을 세는 동안 쓰러진 보스 카드의 초상 자리에 무덤 명패 (§4-2 · ADR-0590) · 카드는 흐려지지 않는다
            const grave = state.grave != null && u.side === 'enemy' && u.grade === 'chapter_boss' && u.hp <= 0;
            if (grave) n.classList.add('grave');
            const sprite = grave
                ? `<div class="sprite grave">${gravePlaque(name, state.grave, state.clock())}</div>`
                : face
                ? `<div class="sprite has-face"><img src="${face}" alt="${name}" loading="lazy" onerror="this.remove()"></div>`
                : `<div class="sprite"></div>`;
            // 카드 본문 — 이름 띠 · 초상 · 이름 줄 · HP · 행동 게이지 · 스킬 칸. 결투장 대기 화면의 카드(`unitPreview`)도 같은 조각이다 (ADR-0606)
            const slots = cdSlots(u);
            n.innerHTML = unitInner(u, state, v2, sprite, slots);
            // 올려놓으면 뜬다 — **양 진영이 같은 카드다**: 착용 장비 첫 장 + Alt 세부 옵션 (SCREEN_DESIGN §2 · ADR-0171 · 몬스터 ADR-0183). 스킬 칸은 그 스킬.
            // 세부 옵션은 영웅이 앱이 넘긴 전투 시트(원정 `game.runCombat` · 결투 스냅숏) · 몬스터가 `round` 이벤트의 `sheet`,
            //   한 벌은 영웅이 `itemOf` 로 푼 `equipped` · 몬스터가 같은 이벤트의 `gear` 다. 소환물(벽)은 둘 다 아니라 안 뜬다.
            // 옛 title 속성은 걷었다: 같은 자리에 브라우저 기본 툴팁이 겹쳐 뜬다
            // 카드의 툴팁은 커서가 아니라 **카드 옆**에 선다 — 크고 오래 읽는 카드라 따라다니면 흔들린다 (2026-09-15 · ADR-0120). 스킬 칸은 커서를 따른다
            // Alt 동안 카드 밖으로 나가도 유지 — 장비 칸 hover 로 아이템 카드를 여는 규칙이 양 진영 같다 (ADR-0176 · ADR-0182 · ADR-0183)
            //   세부 옵션은 **지금 값**이다 — 시트 위에 `stat` 이벤트가 쌓은 줄(`u.live`)을 덮어, 지을 때마다(Alt · 떠 있는 동안 바뀔 때) 다시 읽는다 (R305 · ADR-0707)
            if (u.hero) bindTipNode(n, () => heroTipCard(u.hero, () => withLive(state.combatOf?.(u.hero) ?? null, u.live), state.itemOf,
                it => state.itemTipOf?.(u.hero, it) ?? null), { anchor: true, holdOnAlt: true });
            // 몬스터 장비의 아이템 카드도 영웅 · 캐릭터 탭과 같다 — 스킬 칸의 숫자는 그 몬스터의 표시값이다 (ADR-0183 · ADR-0312)
            else if (u.side === 'enemy') bindTipNode(n, () => monsterTipCard(u,
                it => state.monsterItemTipOf?.(it, unitSkillCtx(u), u.sheet?.level) ?? null,
                { skills: slots }), { anchor: true, holdOnAlt: true });
            // 영웅 카드 클릭 = **장착 대상 고르기** [2026-09-15 사용자 지시 · SCREEN_DESIGN §4-2 · ADR-0137] — 아래 보관 칸이 그 영웅을 향한다. 몬스터 · 소환물은 클릭이 없다
            // 반짝이는 레벨 — **카드 어디를 눌러도** 지금 레벨을 본 것으로 친다(앱의 화면 상태) · 장착 대상 고르기보다 먼저 건다: 고르기가 화면을 다시 그려도 본 레벨이 먼저 적힌다 (ADR-0463)
            const lvNew = n.querySelector('.unit-lv.lv-new');
            if (lvNew && u.hero) n.addEventListener('click', () => { state.onLvSeen?.(u.hero.uid); lvNew.classList.remove('lv-new'); });
            if (u.hero && state.onPickHero) n.onclick = () => state.onPickHero(u.hero.uid);
            if (u.skills) n.querySelectorAll('.cd-slot').forEach((slot, i) => {
                // 문장이 「몇 초마다 얼마나」를 말하려면 주기·공격력·공격 타입이 필요하다 (SCREEN_DESIGN §4-2)
                // 회복량의 밑수 `matkMin`~`matkMax` · 벽의 `hpMax` · 스킬 계수의 `stats` 도 결과가 싣는다 (SCREEN_DESIGN §4-2 호출 · 범위 R90)
                const s = slots[i];
                if (s) bindTipNode(slot, () => skillTipCard(s, { ...unitSkillCtx(u, state.combatOf), source: s.source }));
            });
            reanchorTip(u.node, n);   // 옛 카드에 떠 있던 툴팁은 새 카드가 이어받는다 — 지금 값이 보는 동안 계속 바뀐다 (R305 · ADR-0707)
            u.node = n;
            if (u.lvPop) popLevel(state, u);   // 떠 있던 레벨업 글자는 다시 지은 카드에도 이어서 선다 — 경계의 `round` 가 카드를 새로 짓는다 (ADR-0435)
            // 창 뱃지 줄은 **카드 밖**이다 (2026-08-31 사용자 지시) — 카드 안에 두면 그만큼 박스가 커져서
            // 「몬스터·영웅·보스가 전부 같은 고정 크기」의 그 크기가 달라진다. 칸(.unit-slot)이 카드와 줄을 세로로 물고,
            // 카드는 창이 걸리든 말든 옛 크기 그대로다 (SCREEN_DESIGN §4-2)
            const cell = document.createElement('div');
            cell.className = `unit-slot${v2 ? ' v2' : ''}`;   // 개편판은 칸이 카드 폭을 넓힌다 (ADR-0265)
            // 진형의 자리는 **칸**이 든다 (2026-09-09) — 카드가 아니라 칸을 밀어야 창 뱃지 줄이 카드를 따라간다.
            // 세로(어긋남)는 `data-rank` 를 보고 CSS 가, 가로(차례)는 flex `order` 가 든다 — DOM 순서는 진영 배열 그대로 남는다
            // (로그·누적 데미지가 읽는 순서와 갈리지 않게). ⚠ `order` 는 색·크기 같은 디자인 상수가 아니라 **유닛마다 다른 값**이라 인라인이다
            cell.dataset.rank = u.rank ?? 0;
            cell.style.order = u.order ?? 0;
            cell.appendChild(n);
            cell.insertAdjacentHTML('beforeend', '<div class="buff-row"></div>');
            u.buffRow = cell.lastElementChild;
            side.appendChild(cell);
            fxArrive(state, u);   // 서는 중인 적 — 불러내기로 다시 지어도 지난 만큼에서 이어 간다 (ADR-0948 · ADR-0951)
        }
    }
    if (state.lesson) paintLesson(state);
}

/**
 * 유닛 카드 본문 — `renderUnits`(관전)와 `unitPreview`(결투장 대기 화면 · ADR-0606)가 **같은 조각**을 쓴다. 둘로 갈리면 같은 영웅이 두 얼굴로 읽힌다.
 * @param state 재생 상태 — 신원의 반짝이는 레벨(`lvUnseen`)만 읽는다 · 전투 밖은 null
 * @param ready 스킬 칸을 걷힌 채(준비 상태)로 — 전투 밖 카드는 쿨을 걷을 재생이 없다
 */
function unitInner(u, state, v2, sprite, slots, ready = false) {
    const name = L(u.name);
    // 가로형 본문 하나 — 왼쪽 초상 / 오른쪽 HP · 행동 게이지 · 스킬 쿨 칸 (2026-09-03 위칸 폐기) — SCREEN_DESIGN §4-2
    // 쿨 칸은 아이콘뿐이다 — 이름 · 표기/실효 쿨 · 설명은 툴팁이 든다. 남은 쿨은 아이콘을 덮은 판(.cd-mask)이 위에서부터 걷히며 보여준다
    // 칸 수는 언제나 active_slots — 스킬이 둘인 영웅도 셋째 칸이 **빈 채로** 남는다 (SCREEN_DESIGN §4-2 개정 2026-08-31).
    // 칸이 사라지면 카드마다 줄 길이가 달라져 같은 격자로 안 읽히고, 「스킬이 둘」과 「셋째가 미정」이 구분되지 않는다
    // [개정 2026-09-03 사용자 지시] **몬스터도 같은 줄을 그린다** — 옛 규칙(「몬스터는 액티브가 없어 쿨 칸도 없다」)을 폐기한다.
    // 진영마다 줄이 있고 없으면 카드가 다른 물건으로 읽힌다. 몬스터 칸은 그 런의 단이 연 만큼(+ 보스의 한 칸 더 — `battle.monsterSkillSlots` · R269) 차고 나머지가 빈 칸이다 [2026-09-11 R79 후속 — 그 전엔 전부 비어 있었다]
    // 칸 자리는 `cdSlots` 가 정한다 — 전직 스킬은 늘 맨 오른쪽 칸 (ADR-0572)
    // 칸이 드는 것은 **그림**이다 (2026-09-03 · SCREEN_DESIGN §2) — 어느 그림인지는 `mock.skillIcon` 이 id 에서 정한다.
    // 파일이 없으면 `onerror` 로 img 만 빠지고 칸이 빈 채 남는다(밑에 이모지를 안 깐다 — 영웅 초상과 같은 이유)
    const mask = ready ? '<i class="cd-mask" style="transform:scaleY(0)"></i>' : '<i class="cd-mask"></i>';
    // 칸은 그림 오른쪽 아래에 `Lv.n` — 쿨 판 위에 선다(DOM 이 뒤라 위에 그려진다 · `slotLv` · R302 · ADR-0701 · ADR-0705) · 양 진영 같다 · 전직 스킬은 레벨이 없다 (ADR-1190)
    const lvTag = s => (skillShowsLv(s) ? `<span class="sk-lv">${t('sk.lvTag', { n: s.lv })}</span>` : '');
    const skills = `<div class="cd-list">${slots.map(s => s
        ? `<div class="cd-slot"><span class="cd-g">${skillImg(s)}</span>${mask}${lvTag(s)}</div>`
        : `<div class="cd-slot empty"></div>`).join('')}</div>`;
    // 이름 띠 — **양 진영 같다** (2026-09-03 사용자 지시 · SCREEN_DESIGN §4-2). 같은 날 아침에 걷었던 위칸의 재도입이고,
    // 걷은 이유(이름·죄종 칩·정예 태그가 한 줄에 뒤엉킴)는 **이름만 남기는 것**으로 푼다 — 「무엇인가」는 띠 색(등급)이 든다.
    // 몬스터가 카드에서 이름을 되찾는 자리이기도 하다 — 위칸이 없던 동안은 초상으로만 어느 몬스터인지 구분해야 했다
    // 이름·신원은 **두 줄**이다 (개정 2026-09-07 사용자 지시 — 09-03 「첫 줄 하나」 폐기 · SCREEN_DESIGN §4-2) —
    // 윗줄 = 무채색 신원(`Lv.n · 직업` / 정예·보스 라벨) · 아랫줄 = 이름, 둘 다 **오른쪽 정렬**(재개정 2026-09-07 사용자 지시 — 정렬만 뒤집었다).
    // 한 줄 합침은 좁은 열(~104px)에서 신원(고정 조각)이 줄을 먼저 먹어 이름이 짜부라졌다.
    // 일반 몬스터는 윗줄이 **빈 채**로 자리만 잡는다 — 줄 위치·카드 높이가 카드마다 같아야 격자로 읽힌다
    const ident = identOf(u, state);
    // 개편판(cardV2) — 맨 위 띠가 신원을 들고, HP 바 바로 위 이름 줄이 **왼쪽 칩 · 오른쪽 이름**이다 (ADR-0262 · ADR-0270 · ADR-0274).
    //   칩은 다른 화면과 같은 `sin-chip` 모양 — **영웅 = 죄종**(죄종 색 글씨) · **몬스터 = 등급**(`gradeChip` · ADR-0759).
    //   정예 특성은 카드 위에 뜬 칩 줄이다(`traitsHtml` · ADR-0768) — 로직이 굴린 칸(R344)을 그린다
    const chip = !v2 ? '' : u.hero
        ? (u.sin && M.SINS[u.sin] ? `<span class="sin-chip" style="color:${M.SINS[u.sin].color}">${L(M.SINS[u.sin])}</span>` : '')
        : gradeChip(u);
    const hv = hpView(u);
    const traits = v2 ? traitsHtml(u) : '';   // 정예 특성 칩 — 띠 오른쪽 · 오른쪽 맞춤 (ADR-0775)
    const top = v2 ? `<div class="unit-top"><span class="unit-ident">${identV2(u, state)}</span>${traits}</div>` : '';
    const idRow = v2
        ? `<div class="unit-id">${chip}<span class="unit-name">${name}</span></div>`
        : `<div class="unit-id"><span class="unit-ident">${ident}</span><span class="unit-name">${name}</span></div>`;
    return `
        ${top}
        <div class="unit-body">
            ${sprite}
            <div class="unit-info">
                ${idRow}
                <div class="hp-row">
                    <div class="bar hp"><i style="transform:scaleX(${hv.hp})"></i><b style="transform:${shieldTf(hv)}"></b></div>
                    <span class="hp-text${hv.on ? ' shielded' : ''}">${hv.text}</span>
                </div>
                <div class="act-row${u.noBasic ? ' segs' : ''}" title="${t(u.noBasic ? 'bt.castTitle' : 'bt.actTitle', { s: u.period.toFixed(2) })}">
                    ${u.noBasic ? actSegs() : '<i class="act-fill k-phys"></i>'}
                </div>
                ${skills}
            </div>
        </div>
        <div class="pop-layer"></div>`;
}

/**
 * 전투 밖에 세우는 관전 카드 한 칸 — **결투장 대기 화면**의 두 팀 [2026-10-12 사용자 지시 · ADR-0606].
 * 관전과 같은 칸(`.unit-slot`) · 같은 카드 · 같은 툴팁(영웅 카드 · 스킬 칸)이다. 재생이 없으니 HP 는 가득 · 행동 게이지는 빈 채 · 스킬 칸은 걷힌 채로 선다.
 * 진형 자리는 관전처럼 칸의 `data-rank` 가 들고(미는 폭 · 방향은 CSS `.side-*`) 가로 차례는 부르는 쪽이 넣는 순서다.
 * **몬스터도 선다** [2026-11-19 · 무한의 탑 대기 화면 · ADR-1294] — 영웅이 없고 `monsterId` 가 있으면 관전(`renderUnits`)과 같은 몬스터 카드(등급 띠 · 초상 · 몬스터 툴팁)다.
 * @param u 관전 유닛과 같은 모양 — `{side, hero, name, sin, cls, hp, hpMax, period, noBasic, skills, atkMin…, stats, sheet, rank}` · 몬스터는 `enemyEntry` 모양(`enemyPreviews`)
 * @param opts.combatOf · itemOf · itemTipOf — 관전 `mountBattle` 의 같은 이름 손잡이 (영웅 툴팁) · `monsterItemTipOf` — 몬스터 장비 칸의 아이템 카드 (몬스터 툴팁)
 */
export function unitPreview(u, { combatOf = null, itemOf = null, itemTipOf = null, monsterItemTipOf = null } = {}) {
    const v2 = cardV2();
    const n = document.createElement('div');
    const mon = !u.hero && u.monsterId != null;
    const boss = mon && (u.grade === 'stage_boss' || u.grade === 'chapter_boss');
    n.className = `unit ${u.side}${mon && u.grade === 'elite' ? ' elite' : ''}${boss ? ' boss' : ''}${v2 ? ' v2' : ''}`;
    const tierLine = u.hero ? heroTierColor(u.hero) : null;
    if (tierLine) n.style.setProperty('--tier-line', tierLine);
    const face = u.hero ? M.heroFace(u.hero) : mon ? monsterFace(u.monsterId, u.grade) : null;
    const sprite = face ? `<div class="sprite has-face"><img src="${face}" alt="${L(u.name)}" loading="lazy" onerror="this.remove()"></div>` : '<div class="sprite"></div>';
    const slots = cdSlots(u);
    n.innerHTML = unitInner(u, null, v2, sprite, slots, true);
    if (u.hero) bindTipNode(n, () => heroTipCard(u.hero, combatOf?.(u.hero) ?? null, itemOf,
        it => itemTipOf?.(u.hero, it) ?? null), { anchor: true, holdOnAlt: true });
    // 몬스터 — 관전과 같은 툴팁(착용 장비 첫 장 + Alt 세부 옵션 · 스킬 칸 숫자는 그 몬스터의 표시값 · ADR-0183)
    else if (mon) bindTipNode(n, () => monsterTipCard(u, it => monsterItemTipOf?.(it, unitSkillCtx(u), u.sheet?.level) ?? null, { skills: slots }), { anchor: true, holdOnAlt: true });
    n.querySelectorAll('.cd-slot').forEach((slot, i) => {
        const s = slots[i];
        if (s) bindTipNode(slot, () => skillTipCard(s, { ...unitSkillCtx(u, combatOf), source: s.source }));
    });
    const cell = document.createElement('div');
    cell.className = `unit-slot${v2 ? ' v2' : ''}`;
    cell.dataset.rank = u.rank ?? 0;
    cell.appendChild(n);
    return cell;
}

/**
 * 전투 밖에 세우는 **적 진영의 몬스터 카드** [2026-11-19 · 무한의 탑 대기 화면 · ADR-1294] — 몬스터 표시값(`round` 이벤트의 `enemies` 모양 · `game.endlessPreview`)을
 *   관전과 같은 유닛(`enemyEntry`)으로 펴서 `unitPreview` 로 세운다 · 가로 차례는 관전과 같은 규칙(`layoutRanks`) · 반환 = 차례대로 놓은 칸 배열
 */
export function enemyPreviews(views, opts = {}) {
    const list = views.map(e => enemyEntry(e, 0));
    layoutRanks(list);
    return list.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map(u => unitPreview(u, opts));
}

/** HP 막대 · 글자 — 방어막이 있으면 빨강 오른쪽에 파랑 · 글자는 HP + 방어막(파랑) · 합이 최대 HP 를 넘으면 막대 전체를 그 합에 맞춘다 (§4-2 · ADR-1027).
 *  표시 변환일 뿐이다 — `u.shield` 는 시뮬이 실어 온 **보호막 조각 합**(`buff.bar` · `hit.bar` · `hit.abar` · `dot.bar` · `bar` 이벤트 — ADR-1217)이고 물약 판정은 실제 HP 를 본다 */
function hpView(u) {
    const hp = Math.max(0, u.hp);
    const shield = hp > 0 ? u.shield?.amt ?? 0 : 0;
    const whole = Math.max(u.hpMax, hp + shield);
    return { hp: hp / whole, shield: shield / whole, on: shield > 0, text: `${Math.round(hp + shield)} / ${u.hpMax}` };
}
const shieldTf = v => `translateX(${v.hp * 100}%) scaleX(${v.shield})`;
/** 방어막 합을 받는다 — 시뮬이 실은 그 순간의 조각 합 · 0 이면 걷는다 (ADR-1217) */
const setShield = (u, amt) => { u.shield = amt > 0 ? { amt } : null; };

function refreshUnit(state, u) {
    if (!u.node || state.catchUp) return;
    // 게이지 셋(HP · 행동 · 쿨)은 폭 · 높이가 아니라 늘이고 줄인다(scaleX · scaleY) — 폭 · 높이를 바꾸면 0.1초 눈금마다 카드의 배치를 다시 잰다.
    //   HP 글자도 바뀔 때만 쓴다 (DEV_PLAN §4 #86)
    const hv = hpView(u);
    u.node.querySelector('.bar.hp > i').style.transform = `scaleX(${hv.hp})`;
    u.node.querySelector('.bar.hp > b').style.transform = shieldTf(hv);
    const hpText = u.node.querySelector('.hp-text');
    if (hpText.textContent !== hv.text) hpText.textContent = hv.text;
    hpText.classList.toggle('shielded', hv.on);
    u.node.classList.toggle('dead', u.hp <= 0);
    // 정신 집중 (R318 · ADR-0720) — 쓰러지면 걷힌다 · 표시는 카드가 아니라 쓰는 스킬 칸이 든다(아래 쿨 게이지 · ADR-0723)
    if (u.hp <= 0) u.chan = null;
    // 행동 게이지 — 마지막 행동 이후 경과가 주기에 닿으면 가득 찬다 (SCREEN_DESIGN §4-2 재개정 2026-09-04).
    // 행동한 틱(u.acted — apply 의 skill/hit/dodge 가 세우고 start 의 틱 루프가 눕힌다)은 **100% 를 그린다** —
    // 이벤트가 lastAct 를 곧장 리셋하면 「꽉 참」 프레임이 화면에 한 번도 안 나온다(옛 85% 발광이 때우던 구멍).
    // 리셋(내려가는 변화)은 전환 없이 스냅 — 전환이 걸리면 「비워짐」이 「흘러내림」으로 보인다.
    // **경직된 동안은 선다** (R110 · ADR-0154) — 경직으로 선 시간을 경과에서 뺀다. 시뮬이 행동 예약을 그만큼 밀었으므로 다시 차오른 끝에 행동한다
    // **마법 무기는 칸으로 갈린다** (R200 · ADR-0483) — 찬 칸 = 가득 · 지금 차는 칸 = 마지막 칸 시작 이후 경과 ÷ 주기(경직 · 스턴으로 선 시간을 뺀다) · 나머지 빈 칸.
    //   다 찼으면 게이지가 선다. 칸이 비는 것(시전)은 스냅 — 칸마다 앞 값보다 줄면 전환을 끈다
    // **러시 · 래피드 샷은 가득 유지, 나머지 정신 집중은 거꾸로 닳는다** (ADR-0994 · ADR-0720) — 물리 = 한 줄 · 마법 = 쓴 칸 하나(남은 칸 바로 뒤)만 · 닳는 것은 전환을 둔다
    const segs = u.node.querySelectorAll('.act-seg > .act-fill');
    if (segs.length) {
        const n = u.hp <= 0 ? 0 : u.charges ?? 0;
        const part = u.chan ? chanFill(u, state.t) : n >= segs.length ? 0 : clamp01((state.t - u.lastAct - stalledFor(u, state.t)) / u.period);
        u.segFill ??= [];
        segs.forEach((el, i) => {
            const fill = u.hp <= 0 ? 0 : i < n ? 1 : i === n ? part : 0;
            el.style.transition = fill < (u.segFill[i] ?? 0) && !(u.chan && i === n) ? 'none' : '';
            el.style.transform = `scaleX(${fill})`;
            u.segFill[i] = fill;
        });
    } else {
        const act = u.node.querySelector('.act-fill');
        if (act) {
            const fill = u.hp <= 0 ? 0 : u.chan ? chanFill(u, state.t) : u.acted ? 1 : clamp01((state.t - u.lastAct - stalledFor(u, state.t)) / u.period);
            act.style.transition = fill < u.actFill && !u.chan ? 'none' : '';
            act.style.transform = `scaleX(${fill})`;
            u.actFill = fill;
        }
    }
    // 스킬 쿨 게이지 — 시뮬이 실제로 쓴 쿨(`skill` 이벤트의 firedAt → ready)로 걷는다. 재생기는 쿨을 계산하지 않는다
    const slots = u.skills?.length ? cdSlots(u) : null;
    if (slots) u.node.querySelectorAll('.cd-slot').forEach((slot, i) => {
        const s = slots[i];
        if (!s) return;                 // 빈 칸 — 걷을 쿨이 없다 (SCREEN_DESIGN §4-2)
        // 오오라 칸 (R98 · ADR-0127) — 켜진 오오라는 준비 `0` 이라 아래 식이 늘 걷힌 칸을 낸다 · 안 켜진 오오라는 `Infinity` 라 늘 덮는다
        const span = Math.max(1e-6, s.readyAt - s.firedAt);
        const pct = u.hp <= 0 || s.readyAt === Infinity ? 0 : clamp01(1 - (s.readyAt - state.t) / span);
        slot.querySelector('.cd-mask').style.transform = `scaleY(${1 - pct})`;   // 남은 쿨만큼 위에서 덮는다
        // 정신 집중 중인 칸 (ADR-0723) — 쓰는 칸은 `readyAt = Infinity` 로 덮여 있다(castSkill) · 덮개를 걷고 테두리에 불빛이 돈다(CSS `.cd-slot.chan`)
        slot.classList.toggle('chan', !!u.chan && u.hp > 0 && s.id === u.chan.s && s.readyAt === Infinity);
        // 준비 강조(`ready` 파란 테두리)는 2026-09-03 사용자 지시로 삭제 — 마스크가 다 걷힌 것 자체가 준비다
    });
    // 모으기 (ADR-1252 · ADR-1255) — 모으는 동안 기운 그림이 빨려 들며 진해진다(카드는 안 움직인다) · 쏘는 방부터(남은 방 0) · 쓰러지면 걷힌다
    fxCharge(state, u, chargeOf(u, state.t));
    // 켜져 있는 창 — 카드 전체가 「무언가 걸려 있다」를, 카드 밖 아래 뱃지 줄이 「무엇이 걸려 있나」를 든다 (SCREEN_DESIGN §4-2)
    u.node.classList.toggle('buffed', u.hp > 0 && (u.effects ?? u.buffs)?.size > 0);
    refreshBuffs(u, state.t);
    // 파리 떼 (스웜 · R380 · ADR-0944) — 창 동안 초상 아래쪽에 파리 마리마다 작은 HP 막대 한 줄 · 쓰러진 파리는 흐린 빈 칸 · 걷히면 줄째 뺀다
    const fr = u.node.querySelector('.fly-row');
    if (u.fly?.length && u.hp > 0) {
        let row = fr;
        if (!row) {
            row = document.createElement('div');
            row.className = 'fly-row';
            u.node.querySelector('.sprite')?.appendChild(row);
        }
        if (row.children.length !== u.fly.length) row.innerHTML = u.fly.map(() => '<i><b></b></i>').join('');
        [...row.children].forEach((el, i) => {
            el.firstChild.style.transform = `scaleX(${clamp01(u.fly[i] / u.flyMax)})`;
            el.classList.toggle('gone', u.fly[i] <= 0);
        });
    } else if (fr) fr.remove();
}

/** 남은 시간 표기 — 전투 시각은 0.1초 눈금이라 그 자리까지만 보인다. 12.0은 12로 접는다. */
const effectTimeText = (until, now) => t('time.s', { s: String(Number(Math.max(0, until - now).toFixed(1))) });

/** 떠 있는 창/경직 툴팁의 남은 시간을 재생 시각에 맞춰 갱신한다. */
function refreshEffectTipTime(now) {
    document.querySelectorAll('#tooltip [data-effect-until]').forEach(n => {
        n.textContent = effectTimeText(Number(n.dataset.effectUntil), now);
    });
}

/**
 * 창이 **지금 적용하는 값** 한 줄 — 스킬 설명을 재사용하지 않는다.
 * `value`는 CSV 원값이 아니라 전투가 능력치 계수까지 적용해 `buff` 이벤트에 실은 실효값이다.
 */
function effectSummaryText(stat, value = 0, element = null, cut = 0) {
    const v = Number(value) || 0;
    const pct = String(M.pctNum(Math.abs(v)));
    const key = (() => {
        switch (stat) {
            // 상태이상 셋 (2026-09-28 · R178 · ADR-0405) — 화상은 받는 회복 감소(`cut`)도 · 중독은 초당 피해(절대값) · 스턴은 값이 없다
            case 'burn': return 'bt.effect.burn';
            case 'poison': return 'bt.effect.poison';
            case 'stun': return 'bt.effect.stun';
            case 'atk_pct': return v < 0 ? 'bt.effect.atk.down' : 'bt.effect.atk.up';
            case 'period_pct': return v < 0 ? 'bt.effect.period.up' : 'bt.effect.period.down';
            case 'barrier_pct': return 'bt.effect.barrier';
            case 'guard_pct': return v < 0 ? 'bt.effect.guard.down' : 'bt.effect.guard.up';
            case 'def_pct': return v < 0 ? 'bt.effect.def.down' : 'bt.effect.def.up';
            case 'res_elem': return v < 0 ? 'bt.effect.res.down' : 'bt.effect.res.up';
            case 'res_pct': return v < 0 ? 'bt.effect.resAll.down' : 'bt.effect.resAll.up';
            case 'hp_max_pct': return v < 0 ? 'bt.effect.hp.down' : 'bt.effect.hp.up';
            case 'regen_pct': case 'regen_hp_pct': return v < 0 ? 'bt.effect.regen.down' : 'bt.effect.regen.up';
            case 'dr_pct': return v < 0 ? 'bt.effect.taken.up' : 'bt.effect.taken.down';
            case 'onhit_element': return 'bt.effect.onhit';
            case 'attack_splash': return 'bt.effect.splash';
            case 'duel': return 'bt.effect.duel';
            case 'taunt': return 'bt.effect.taunt';
            // 기본 스킬 50 의 창 (2026-10-16)
            case 'phys_pct': return v < 0 ? 'bt.effect.phys.down' : 'bt.effect.phys.up';
            // 적 데미지 감소 디버프 — 최종 피해에 곱 (2026-10-28 · R368)
            case 'final_dmg_pct': return v < 0 ? 'bt.effect.dmg.down' : 'bt.effect.dmg.up';
            case 'final_phys_pct': return v < 0 ? 'bt.effect.phys.down' : 'bt.effect.phys.up';
            case 'basic_pct': return v < 0 ? 'bt.effect.basic.down' : 'bt.effect.basic.up';
            case 'frenzy': return 'bt.effect.frenzy';
            case 'evade': return 'bt.effect.evade';
            case 'imbue': return 'bt.effect.imbue';
            case 'pulse': return 'bt.effect.pulse';
            case 'echo': return 'bt.effect.echo';
            // 장 보스 고유 넷 (2026-10-29 · R380 · ADR-0944)
            case 'maiden': return 'bt.effect.maiden';
            case 'transform': return 'bt.effect.transform';
            // 늪 (2026-11-17 · R533 · ADR-1258) — 든 쪽(양수) = 적 전원이 느려진다 · 걸린 쪽(음수) = 행동 · 스킬 쿨이 느려졌다
            case 'mire': return v < 0 ? 'bt.effect.mire.slow' : 'bt.effect.mire.aura';
            case 'swarm': return 'bt.effect.swarm';
            // 전직 트리 창 (2026-11-14 · R471) — 「효과 적용 중」 대신 그 창이 하는 일 한 줄
            case 'vs_burn_pct': return 'bt.effect.vsBurn';
            case 'snipe_amp': return 'bt.effect.snipe';
            case 'reload': return 'bt.effect.reload';
            case 'chain_splash': return 'bt.effect.splash';
            case 'support_fire': return 'bt.effect.supportFire';
            case 'atone': return 'bt.effect.atone';
            case 'ailment_cut': return 'bt.effect.ailCut';
            case 'counter_win': return 'bt.effect.counter';
            case 'ember': return 'bt.effect.ember';
            case 'elem_shield': return 'bt.effect.elemShield';
            case 'phys_conv': return 'bt.effect.conv';
            case 'conv_amp': return 'bt.effect.convAmp';
            case 'endure': return 'bt.effect.endure';
            case 'berserk': return 'bt.effect.berserk';
            case 'devotion': return 'bt.effect.devotion';
            case 'devotion_dr': return 'bt.effect.devotionDr';
            case 'will': return 'bt.effect.will';
            case 'reflect_win': return 'bt.effect.reflect';
            case 'trap': return 'bt.effect.trap';
            case 'tick_hit': return 'bt.effect.tickHit';
            // 적진에 깐 창 — 걸린 쪽(상대 편 전원)의 칩 (인페르노 · 블리자드 · 2026-11-18 R550 · ADR-1281)
            case 'field': return 'bt.effect.field';
            case 'strike_passive': return 'bt.effect.strike';
            case 'period_fix': return 'bt.effect.periodFix';
            case 'def_ignore': return 'bt.effect.defIgnore';
            case 'shatter': return 'bt.effect.shatter';
            case 'formation_break': return 'bt.effect.formation';
            // 죄종 T4 창 · 표식 · 겹 (2026-12-02 · R634 · ADR-1510) — 칩 이름 · 그림은 출처 노드 ID 가 정한다(`effectAppearance`)
            case 'brand': return 'bt.effect.brand';
            case 'charm': return 'bt.effect.charm';
            case 'intoxicate': return 'bt.effect.intoxicate';
            case 'slumber': return 'bt.effect.slumber';
            case 'hunger': return 'bt.effect.hunger';
            case 'chew': return 'bt.effect.chew';
            case 'deferred_death': return 'bt.effect.deferredDeath';
            default: return 'bt.effect.active';
        }
    })();
    const elem = element ? t(`st.atkType.${element}`) : t('bt.effect.element');
    return t(key, { v: pct, e: elem, n: String(Math.round(v)), c: String(M.pctNum(Number(cut) || 0)) });
}

/**
 * 창 뱃지 툴팁 — 이름 + **실제 적용 효과** + 남은 시간. 스킬의 대상·쿨·원문 설명은 되풀이하지 않는다.
 * `until === null`인 오오라는 상시, 경직은 스킬 그림 대신 뱃지와 같은 멈춤 표시를 쓴다.
 */
function effectTipCard({ owner, info = null, name = '', stat = null, value = 0, element = null, cut = 0, until = null, now = 0, stagger = false, active = false, iconHtml = null, summaryHtml = null }) {
    const c = document.createElement('div');
    c.className = 'tip-card effect-tip';
    c.dataset.effectOwner = String(owner ?? '');
    // `iconHtml` · `summaryHtml` — 스킬이 아닌 칩(정예 특성 · ADR-1194)이 그림 · 효과 줄을 직접 준다
    const icon = iconHtml ?? (stagger ? '<i class="tip-effect-stagger"></i>' : skillImg(info));
    const summary = summaryHtml ?? (stagger ? t('bt.effect.stagger') : effectSummaryText(stat, value, element, cut));
    c.innerHTML = `
        <div class="tip-effect-head">
            <div class="tip-name"><span class="tip-sk-ico">${icon}</span>${name}</div>
            <b class="tip-effect-duration"${until == null ? '' : ` data-effect-until="${until}"`}>${until == null ? t(active ? 'bt.effect.active' : 'bt.effect.permanent') : effectTimeText(until, now)}</b>
        </div>
        <div class="tip-effect-summary">${summary}</div>`;
    return c;
}

/**
 * 상태이상 초상 표시 (SCREEN_DESIGN §4-2 「초상 빛깔 · 스턴 별」 · ADR-0936) — 칩 줄과 같은 지문이 바뀔 때만 간다.
 * 결빙 · 화상 · 중독 = 인물 모양 색 겹(`.ail-tint` — 초상 그림이 가림막 · 원색 ↔ 색 깜빡임 · 여럿이면 번갈아 · `data-n` = 색 수).
 *   걸린 색이 바뀌면 겹을 새로 세운다 — 깜빡임이 원색부터 다시 시작한다(카드마다 걸린 순간이 달라 판 전체가 한 박자로 안 깜빡인다).
 * 스턴 = 초상 윗부분의 검은 선 + 그 선을 도는 별 셋(`.stun-mark` — 궤도 · 회전은 CSS · 관전 배속 `--fx-k`). 경직은 칩만이다.
 * 재생기는 계산하지 않는다 — 켜진 창의 상태이상 열쇠(`k`)만 읽는다. 쓰러지면 `live` 가 비어 둘 다 걷힌다
 */
function refreshAilmentLook(u, live) {
    const sprite = u.node?.querySelector('.sprite');
    if (!sprite) return;
    const keys = new Set(live.map(([, b]) => b?.k).filter(Boolean));
    const tints = AIL_TINTS.filter(k => keys.has(k));
    const img = sprite.querySelector('img');
    let tint = sprite.querySelector('.ail-tint');
    const tintSig = tints.join(',');
    if (!tints.length || !img) tint?.remove();
    else if (tint?.dataset.sig !== tintSig) {
        tint?.remove();
        tint = document.createElement('i');
        tint.className = 'ail-tint';
        tint.dataset.sig = tintSig;
        tint.dataset.n = String(tints.length);
        // 절대 주소로 건다 — 변수 속 상대 `url()` 은 변수를 쓰는 style.css 기준으로 풀려 가림막이 비고 겹이 통째로 안 보인다
        tint.style.setProperty('--face', `url("${img.src}")`);
        tints.forEach((k, i) => tint.style.setProperty(`--c${i}`, `var(--ail-${k})`));
        sprite.appendChild(tint);
    }
    const mark = sprite.querySelector('.stun-mark');
    if (!keys.has('stun')) mark?.remove();
    else if (!mark) {
        const m = document.createElement('div');
        m.className = 'stun-mark';
        m.innerHTML = '<i></i>' + `<b><img src="${STUN_STAR_ART}" alt=""></b>`.repeat(3);
        sprite.appendChild(m);
    }
}

/* ── 정예 특성 칩 — 창 뱃지 줄 맨 앞 · 칸마다 하나 · 상시 [2026-11-15 사용자 지시 · SCREEN_DESIGN §4-2 · ADR-1194 · R501] ──
   효과 값은 로직이 실어 온 `traits[].stat` · `v` 다(`round` 적 항목) — 재생기는 문장으로 바꿀 뿐이다.
   그림 = 죄종 칸은 붙은 마스터리 칸 그림(죄종 색) · 강화 · 방어 칸은 `icons/battle_buffs/elite_<원소>`(피해 종류 색 — 강화 칩은 테두리도 그 색 · ADR-1246) — 회색 · 흰 실루엣을 마스크로 칠한다
   ⚠ 강화 칸은 제 그림이 아직 없어 방어 칸과 같은 원소 그림을 쓴다(그림이 서면 `elite_enchant_<원소>` 로 바꾼다) */
const traitArt = f => f.slot === 'sin' ? M.packed(`./assets/art/icons/mastery/sin/${f.id}${M.ICON_EXT}`) : `./assets/art/icons/battle_buffs/elite_${f.id}${M.ICON_EXT}`;
const traitColor = f => f.slot === 'sin' ? (M.SINS[f.sin]?.color ?? 'var(--text-secondary)') : /* @include defense */ f.slot === 'def' || /* @end */ f.slot === 'enchant' ? `var(--dt-${f.id})` : 'var(--text-secondary)';
const traitIconHtml = f => `<i class="sk-icon-mask trait-ico" aria-hidden="true" style="background:${traitColor(f)};-webkit-mask-image:url('${traitArt(f)}');mask-image:url('${traitArt(f)}')"></i>`;
/** 칩 이름 — 띠 칩과 같은 글자(죄종 = 형용사 · ADR-1191) */
function traitName(f) {
    if (f.slot === 'sin') return M.ELITE_TRAIT_SIN[f.sin];
    if (f.slot === 'enchant') return M.ELITE_TRAIT_ENCHANT.find(x => x.el === f.id);
    /* @include defense */
    return M.ELITE_TRAIT_DEF.find(x => x.dt === f.id);
    /* @end */
}
/** 강화가 낸 창 · 피해(`elite:<원소>` · `elite:frost`)의 그림 — 그 강화 칩 그림 · 강화가 아니면 null (R528) */
const enchantSrcIcon = s => { const x = M.enchantOfSrc(s); return x ? traitIconHtml({ slot: 'enchant', id: x.el }) : null; };
/** 건 효과 한 줄 — 죄종 칸은 마스터리 툴팁과 같은 문장(`sk.masteryEffect.*`) · 몬스터에게 뜻이 바뀌는 칸(탐욕 셋 · 강화 · 방어)만 `bt.trait.*` ·
 *  강화는 **그 정예 갈래 한 줄만**(물리 무기 = `phys` · 마법 무기 = `mag` — 평타가 없으면 마법 · CLAUDE.md 규칙 7 · ADR-1246) · 값은 로드한 `balance.csv` 키 */
function traitEffectText(f, u = null) {
    const hl = s => `<span class="tip-hl">${s}</span>`;
    /* @include enchant */
    if (f.slot === 'enchant') {
        const kind = u?.noBasic ? 'mag' : 'phys';
        const Bv = D.balance ?? {};
        const v = { fire: { phys: Bv.elite_enchant_add_pct, mag: null }, poison: { phys: Bv.elite_enchant_add_pct, mag: Bv.elite_enchant_cloud_sec },
            cold: { phys: null, mag: Bv.elite_enchant_frost_pct }, lightning: { phys: Bv.elite_enchant_chain_pct, mag: Bv.elite_enchant_bolt_sec } }[f.id]?.[kind];
        const shown = v == null ? '' : kind === 'mag' && (f.id === 'poison' || f.id === 'lightning') ? hl(v) : hl(M.pctText(v));
        return t(`bt.trait.enchant.${f.id}.${kind}`, { v: shown });
    }
    /* @end */
    /* @include defense */
    if (f.slot === 'def') return f.stat === 'defense' ? t('bt.trait.defMult', { v: hl(f.v) })
        : t('bt.trait.resCap', { e: t(`st.atkType.${f.id}`), v: hl(M.pctText(f.v)) });
    /* @end */
    const fb = (D.combatStats ?? []).find(s => s.id === f.stat) ?? M.MASTERY_LABELS[f.stat];
    const v = hl(M.baseValue(f.stat, f.v, fb));
    const greed = { gold_find: 'bt.trait.gold', xp_gain_pct: 'bt.trait.xp', magic_find: 'bt.trait.magic' }[f.stat];
    if (greed) return t(greed, { v });
    const key = `sk.masteryEffect.${f.stat}`;
    return t(has(key) ? key : 'sk.masteryEffect', { stat: L(M.statLabel(f.stat, fb)), v, ...M.masteryAux(f.stat, f.v, D.balance, hl) });
}

// Keep each applied effect on its recipient, with stagger last so brief hits
// don't move the other icons. Older recordings supply their original buff map.
export function refreshBuffs(u, now) {
    const row = u.buffRow;
    if (!row) return;
    u.buffTipNow = now;
    refreshEffectTipTime(now);
    const source = u.effects ?? u.buffs;
    const alive = u.hp > 0;
    const stagger = alive && staggered(u, now) ? lastStagger(u).to : null;
    if (u.effects && row._effects === source && row._runEffects === u.runEffects && row._traits === u.traits &&
        row._stagger === stagger && row._alive === alive) return;
    Object.assign(row, { _effects: source, _runEffects: u.runEffects, _traits: u.traits, _stagger: stagger, _alive: alive });
    const live = alive ? [...(source ?? [])] : [];
    const traits = u.hp > 0 ? (u.traits ?? []).filter(f => f?.stat) : [];
    const runEffects = alive ? u.runEffects ?? [] : [];
    const sig = JSON.stringify([traits, live, runEffects, stagger]);
    if (row._signature === sig) return;
    row._signature = sig;
    refreshAilmentLook(u, live);

    // Keep focus, touch tooltips and scroll position when another effect changes.
    const chips = new Map(Array.from(row.children, chip => [chip.dataset.chip, chip]));
    let next = row.firstElementChild;
    function paint(id, cls, icon, name, summary, until, data, count, tipOf = null) {
        let chip = chips.get(id);
        if (!chip) {
            chip = document.createElement('span');
            chip.dataset.chip = id;
            chip.setAttribute('role', 'img');
            Object.assign(chip.dataset, data);
        }
        chips.delete(id);
        if (chip !== next) row.insertBefore(chip, next);
        next = chip.nextElementSibling;
        chip.className = 'buff-chip ' + cls;
        const html = icon + (count > 1 ? `<small class="buff-count">${count}</small>` : '');
        if (chip._icon !== html) { chip.innerHTML = html; chip._icon = html; }
        const label = [name, summary, count > 1 ? '×' + count : null].filter(Boolean).join(' · ');
        chip.setAttribute('aria-label', label.replace(/<[^>]+>/g, ''));
        const build = () => {
            // `tipOf` — 그 런 버프 칩은 아레나 버프 아이콘과 같은 여러 줄 설명창 (ADR-1520)
            const tip = tipOf?.() ?? effectTipCard({ owner: u.key, name, summaryHtml: summary, iconHtml: icon || null,
                until, now: u.buffTipNow, stagger: data.stagger, active: !!data.effect });
            tip.dataset.effectOwner = String(u.key);
            tip.dataset.chip = id;
            return tip;
        };
        bindTipNode(chip, build, { keyboard: true });
        const tip = document.querySelector('#tooltip .effect-tip');
        if (tip?.dataset.effectOwner === String(u.key) && tip.dataset.chip === id) {
            tip.replaceWith(build());
        }
        return chip;
    }
    for (const [i, f] of traits.entries()) {
        const chip = paint('trait:' + i, 'good trait' + (f.slot === 'enchant' ? ' enchant' : ''), traitIconHtml(f),
            L(traitName(f) ?? f.id), traitEffectText(f, u), null, { trait: i });
        if (f.slot === 'enchant') chip.style.setProperty('--chip-dt', `var(--dt-${f.id})`);
    }
    for (const [id, b] of live) {
        const { name, icon, summary } = effectAppearance(id, b);
        const bad = b.bad ?? (!!b.k || b.v < 0);
        paint('effect:' + id, bad ? 'bad' : 'good', icon, name, summary, b.until, { effect: id }, b.n);
    }
    for (const r of runEffects) paint('run:' + r.id, r.bad ? 'bad' : 'good', effectImage(M.RUN_BUFF_ART[r.key]), r.name, r.lines.join(' · '), null,
        { runEffect: r.id }, 0, () => runBuffCard(r.key, r.name, r.lines));
    if (stagger != null) paint('stagger', 'stagger', '', t('bt.stagger'), t('bt.effect.stagger'), stagger, { stagger: '1' });
    for (const [id, chip] of chips) {
        const tip = document.querySelector('#tooltip .effect-tip');
        if (tip?.dataset.effectOwner === String(u.key) && tip.dataset.chip === id) hideTip();
        chip.remove();
    }
}

/**
 * 시전 연출 — `skill` 이벤트가 왔을 때만 돈다 (2026-08-30 — 재생기가 스스로 쿨을 리셋하던 목업 폐기).
 * 쓴 칸이 한 번 튀고 스킬 이름이 초상 위로 떠오른다: 「무엇이 준비됐나」는 상태라 게이지가 답하지만
 * 「방금 뭘 썼나」는 사건이라 게이지로는 안 보인다 — 피해 숫자와 같은 팝업 층이 답한다.
 */
function castSkill(state, u, ev) {
    // 같은 스킬이 두 칸이면 **준비된 앞 칸**이 쓴 칸이다 — 시뮬의 발동 선택(칸 순서 · 준비된 것)과 같다. 칸마다 쿨 표시를 지킨다 (R130)
    const at = x => x.id === ev.s;
    let i = u.skills?.findIndex(x => at(x) && (x.readyAt ?? 0) <= ev.t + 0.05) ?? -1;
    if (i < 0) i = u.skills?.findIndex(at) ?? -1;
    if (i < 0) return;
    const s = u.skills[i];
    // 정신 집중의 방(`chan`)은 칸만 튄다 — 쿨은 여는 `skill` 이 덮고(쓰는 동안 Infinity) `chanEnd` 가 연다 (R318 · ADR-0720)
    if (ev.e === 'skill' && !ev.trigger) {
        s.firedAt = ev.t;
        s.readyAt = ev.chan ? Infinity : (ev.ready ?? ev.t);   // 준비 시각은 시뮬이 실어 보낸다 (INTERFACE §2-6)
    }
    if (!state.catchUp && u.node) {   // 되감기 중에는 연출을 태우지 않는다
        const slot = u.node.querySelectorAll('.cd-slot')[cdSlots(u).indexOf(s)];   // 화면의 칸 자리 — 전직 스킬은 맨 오른쪽 (ADR-0572)
        if (slot) {
            slot.classList.remove('fire');
            void slot.offsetWidth;    // 연속 발동에도 애니메이션이 다시 돈다
            slot.classList.add('fire');
            state.timeouts.push(setTimeout(() => slot.classList.remove('fire'), 520));
        }
    }
    // 스킬 이름 팝업은 없다 (2026-10-02 · ADR-0470) — 발동은 스킬 칸 반짝임 · 스킬 이펙트 · 로그가 말한다
    return s;
}
/** 타격 라벨(`strikeLabel`) — 이벤트가 들고 온 스킬 id(`s`) 의 이름, 없으면 기본 공격. 로그가 쓴다 — 누적 데미지는 id 로 쌓고 그릴 때 같은 이름을 붙인다 */
/** 칸의 첫 준비 시각 — 시뮬이 실은 값 그대로 · `null` 은 안 켜진 오오라라 **늘 덮는다**(Infinity) · 값이 없으면 `dflt` (INTERFACE §2-6 · R98) */
const slotReady = (r, dflt) => r === null ? Infinity : (r ?? dflt);
const strikeLabel = id => id ? L(srcInfo(id).name) : t('bt.basicAttack');
/* 작전 카드가 낸 사건의 출처 [2026-11-26 · R586 · INTERFACE §2-6 `tactic` · SCREEN_DESIGN §4-2 · ADR-1385] — `s = tactic:<카드>`(치중대 회복 · 불화살 화상 창 · 그 화상 도트).
   스킬 id 가 아니라 카드다 — 이름은 카드 이름(`tc.name.<카드>`) · 그림은 그 카드의 죄종 그림(⚠임시 — SCREEN_DESIGN §15). 로그 · 창 칩 · 누적 판이 같이 쓴다 */
/** 출처가 카드면 그 카드 id · 아니면 null */
const tacticSrc = s => (typeof s === 'string' && s.startsWith('tactic:') ? s.slice(7) : null);
/** 카드 그림 — 그 카드의 그림(`mock.js:tacticIcon`) · 그림이 없으면 ⚠임시로 전술 그림(카드는 죄종이 없다) · 모르는 카드는 빈 칸 (SCREEN_DESIGN §15 · ADR-1440) */
const tacticImg = card => { const c = SYS.tactic?.cardById?.(card); const src = c ? (M.tacticIcon(c.id) ?? M.RUN_BUFF_ART.tactic) : null; return src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove()">` : ''; };
/** 출처 풀이 — 카드면 `{id, name(현재 언어 글), card}` · 아니면 스킬(`skillInfo` — 정예 강화 포함) */
const srcInfo = id => { const c = tacticSrc(id); return c ? { id, name: t(`tc.name.${c}`), cd: 0, icon: '', desc: null, card: c } : skillInfo(id); };
/** 출처 그림 — 카드면 그 카드 그림 · 아니면 스킬 그림 */
const srcImg = info => (info?.card ? tacticImg(info.card) : skillImg(info));

const effectImage = src => `<img src="${src}" alt="" draggable="false">`;
const rowText = (r, field = 'name') => L({ ko: r[field + '_kr'], en: r[field + '_en'], zh: r[field + '_zh'] });
const effectStats = { recv_pct: 'hp_recovery_pct', crit_pct: 'crit_rate', crit_dmg_pct: 'crit_damage', lifesteal_pct: 'life_steal',
    buff_cut: 'buff_dur_pct', snipe_amp_next: 'skill_dmg_pct' };
function effectAppearance(id, b) {
    const source = b.s ?? id;
    const info = srcInfo(source);
    const skill = SYS.skill?.defs?.[source];
    const element = b.element ?? (!b.id && !b.k ? SYS.skill?.statuses?.[skill?.effects?.[0]?.status]?.element : null);
    let name = L(info.name), icon = enchantSrcIcon(source);
    let summary = effectSummaryText(b.stat, b.stat === 'evade' ? b.n ?? b.v : b.v, element, b.cut);
    const stat = effectStats[b.stat] ?? b.stat;
    if (effectStats[b.stat] || M.AFFIX_LABELS[stat] || buffLabel(stat)) {
        if (effectStats[b.stat] || summary === t('bt.effect.active')) {
            summary = buffStat(stat, b.stat === 'buff_cut' ? -b.v : b.v);
        }
    }
    if (b.stat === 'barrier' || b.amt != null) summary = t('log.v.barrier', { amt: b.amt ?? b.v });
    if (b.stat === 'dot') summary = t('bt.effect.dot', { n: Math.round(b.v) });
    if (b.stat === 'buff_lock' || b.stat === 'ail_immune') summary = t('bt.effect.' + b.stat);
    if (b.stat === 'ember_mark') summary = '×' + b.n;
    if (b.stat === 'shared_damage') summary = t('bt.effect.shared_damage', { v: M.pctText(b.v) });
    // 발목 잡기(죄종 T4 · R634) — 창 값은 밀린 초의 음수(해로운 칩) · 줄은 부호 없는 초
    if (b.stat === 'cd_push') summary = t('bt.effect.cdPush', { n: Number(Math.abs(b.v).toFixed(1)) });
    if (skill && summary === t('bt.effect.active')) {
        const node = D.advanceNodeRows.find(r => r.skill_id === source && (r.bonus_fx === b.stat || r.fx === b.stat));
        if (node) {
            const bonus = node.bonus_fx === b.stat;
            const value = (bonus ? node.bonus_unit : node.unit) === 'pct' ? M.pctText(b.v) : b.v;
            summary = rowText(node, bonus ? 'bonus' : 'desc').replace('{v}', value).replace('{a}', node.arg);
        }
    }
    if (b.stat === 'hit_stun_chance') summary = t('sk.masteryEffect.hit_stun_chance', { v: M.pctText(b.v) });
    if (info.card) {
        icon = tacticImg(info.card);
        const card = SYS.tactic?.cardById?.(info.card);
        if (card && b.stat === 'formation_card') summary = tacticEffectText(card);
    } else if (source.startsWith('sin_') || source.startsWith('cls_')) {
        const r = D.masteryNodes.find(x => x.node_id === source);
        if (r) {
            name = rowText(r);
            icon = effectImage(M.packed(`./assets/art/icons/mastery/${r.tree_kind}/${M.MASTERY_ICON_STAND_IN[source] ?? source}${M.ICON_EXT}`));
            if (summary === t('bt.effect.active') && has('sk.masteryEffect.' + r.stat)) summary = t('sk.masteryEffect.' + r.stat, { v: M.pctText(b.v), ...M.masteryAux(r.stat, b.v, D.balance) });
        }
    } else if (source.startsWith('common:')) {
        const r = D.advanceCommonRows.find(x => x.stat === source.slice(7));
        if (r) {
            name = rowText(r);
            icon = effectImage(M.packed(`./assets/art/icons/mastery/advance/${r.advance_id}_${r.slot}${M.ICON_EXT}`));
            if (b.stat === 'party_onhit_pct') summary = name + ' +' + M.pctText(b.v);
        }
    } else if (source.startsWith('curse:')) {
        const sin = source.slice(6);
        name = /* @include hell */ t('bt.buff.curse', { sin: L(M.SINS[sin]) }) || /* @end */ L(M.SINS[sin]);
        icon = effectImage(M.sinIcon(sin) ?? M.RUN_BUFF_ART.codex);
    } else if (source === 'codex' || source === 'weapon' || source === 'raid:exposed' || source === 'mastery') {
        name = t({ codex: 'bt.buff.codex', weapon: 'box.part.weapon', 'raid:exposed': 'raid.exposed', mastery: 'sk.mastery' }[source], { cls: '' }).trim();
        icon = effectImage(source === 'weapon' ? M.slotArt('weapon') : M.RUN_BUFF_ART.codex);
    }
    if (b.k) name = t('bt.ail.' + b.k);
    icon ||= effectImage(M.skillIcon(source) ?? M.RUN_BUFF_ART.tactic);
    return { name, icon, summary };
}

/** Use the same localized rule parameters on a formation card and its battle chip. */
export function tacticEffectText(card) {
    const kinds = SYS.tactic.RULE_PARAMS?.[card.rule] ?? [];
    const fmt = (v, kind) => (v == null ? '' : kind === 'frac' ? `${Math.round(v * 100)}%` : `${Math.round(v * 10) / 10}`);
    return t(`tc.desc.${card.id}`, { p1: fmt(card.p1, kinds[0]), p2: fmt(card.p2, kinds[1]), p3: fmt(card.p3, kinds[2]) });
}

/* ───────── 누적 데미지 — 이벤트가 실어 온 값을 더할 뿐이다. 재생기는 계산하지 않는다 (정산은 game_logic) ───────── */

/** 판에 더하는 값 = **실제로 깎은 값** — `dmg` 에서 넘친 몫(`ov`)을 빼고 처형으로 지운 체력(`cull`)을 넣는다. 리포트 기여 표와 같은 값이다
    (ADR-0729 · INTERFACE §2-6 · R326). 피해 숫자 · 로그 줄은 `dmg` 그대로 — 넘친 몫까지 */
const dealtOf = ev => ev.dmg - (ev.ov ?? 0) + (ev.cull ?? 0);

/** **영웅만** 쌓는다 — 판이 영웅만 든다 (SCREEN_DESIGN §4-2 · ADR-0149). 항목은 **장부 둘** — 가한 피해(`dealt`) · 받은 피해(`taken`) (ADR-0252).
    가한 피해 줄의 키는 **id** 다 — 스킬 id · 기본 공격 `basic` · 반사 `reflect`. 받은 피해 줄의 키는 **때린 몬스터 id** 다(정예도 같은 줄 — 적 이름이 등급을 안 가른다).
    이름은 그릴 때 붙인다 — 칸 순서로 줄을 세우려면 스킬 id 가 있어야 한다. 항목이 유닛을 들어 그 영웅의 스킬 칸을 읽는다(갈아입기 `refit` 는 같은 유닛에 덮어쓴다) */
const dmgLedger = () => ({ total: 0, kind: { phys: 0, magic: 0, etc: 0 }, by: new Map() });
function dmgEntry(state, u) {
    if (!state.dmg.has(u.key)) state.dmg.set(u.key, { name: u.name, unit: u, side: u.side, dealt: dmgLedger(), taken: dmgLedger() });
    return state.dmg.get(u.key);
}
/* 막대 조각 — 물리 · 마법(원소 전부 — 저항으로 깎이는 쪽) · 기타(종류를 안 싣는 반사 · 자폭 · **고정 피해** — 깎이지 않는 쪽 · R221) (ADR-0252) */
const dmgKind = ty => !ty || ty === 'fixed' ? 'etc' : ty === 'physical' ? 'phys' : 'magic';
function tally(g, key, dmg, kind) {
    g.total += dmg;
    g.kind[kind] += dmg;
    g.by.set(key, (g.by.get(key) ?? 0) + dmg);
}
/** 한 번의 피해 — 때린 쪽(`a`)이 영웅이면 가한 피해, 맞은 쪽(`d`)이 영웅이면 받은 피해에 쌓는다. `ty` = 이벤트가 실어 온 피해 종류(타격만 · 없으면 기타).
    두 팀 판이 있으면(결투 관전 · `teamPane`) **상대 진영도** 쌓는다 — 오른쪽 판은 그래도 우리 편 장부만 읽는다 (ADR-0769) */
function addDmg(state, a, d, id, dmg, ty) {
    state.dmgDirty = true;   // 판은 걸음 끝에 한 번 다시 그린다(`step`) — 타격마다 다시 짓지 않는다
    const kind = dmgKind(ty), both = !!state.teamPane;
    if (a.side === 'party' || both) tally(dmgEntry(state, a).dealt, id, dmg, kind);
    if (d.side === 'party' || both) tally(dmgEntry(state, d).taken, a.monsterId ?? a.key, dmg, kind);
}
/** 누적 데미지 판 — 영웅 한 덩어리 = 왼쪽 초상 + 오른쪽 열(ADR-0211). 열은 머리 줄(합계 · 파티 합 안 % · 막대는 파티 안 최대 기준) 아래에 한 줄씩(아이콘 · 이름 · 피해).
    탭(`state.dmgf`)이 장부를 고른다 — 덩어리 모양은 같고 값의 축만 바뀐다 (ADR-0252). 보이는 동안만 그린다 */
function renderDmg(state, root) {
    const box = root.querySelector('.battle-dmg-wrap');
    if (!box || box.hidden || state.catchUp) return;   // 되감는 동안은 안 그린다 — 되감기 뒤 `mountBattle` 이 한 번
    const f = state.dmgf;
    const rows = [...state.dmg.values()].filter(e => e.side === 'party').sort((a, b) => b[f].total - a[f].total);   // 영웅만 (ADR-0149) — 상대 장부는 두 팀 판의 몫
    const sum = rows.reduce((a, e) => a + e[f].total, 0);
    const max = rows[0]?.[f].total || 1;
    box.innerHTML = rows.length ? rows.map(e => `
        <div class="dmg-row">${dmgFace(e.unit)}<div class="dmg-body">
            <div class="dmg-head"><span class="dmg-n">${L(e.name)}</span>
                <span class="dmg-v">${e[f].total.toLocaleString()} <span class="muted">${sum ? Math.round(e[f].total / sum * 100) : 0}%</span></span></div>
            ${dmgBar(e[f], max)}
            <div class="dmg-sks">${(f === 'dealt' ? dmgLines(e) : [...e.taken.by.entries()]).map(([id, v]) => `
                <div class="dmg-sk"><i class="dmg-ico">${f === 'dealt' ? dmgIcon(id) : foeIcon(id, state.units.get(id)?.hero)}</i><span class="dmg-skn">${f === 'dealt' ? dmgName(id) : L(state.units.get(id)?.name ?? monsterName(id))}</span><span class="dmg-skv">${v.toLocaleString()}</span></div>`).join('')}</div>
        </div></div>`).join('') : `<div class="dmg-row"><span class="muted">—</span></div>`;
}
/** 두 팀 누적 데미지 판 [2026-10-24 · SCREEN_DESIGN §1 「판」 · ADR-0769] — 결투 관전 아래 칸(`teamPane`). **왼쪽 우리 팀 · 오른쪽 상대 팀**.
    판 머리 = 팀 이름(아래 선 · ADR-0771) · 오른쪽 판 머리 끝에 보기 버튼 [요약] · [스킬별] — 두 판을 함께 바꾼다(취향 — 앱의 화면 상태 · ADR-0772).
    요약 = 줄 = 유닛 하나(초상 · 이름 · 가한 피해 · 받은 피해 — 막대 + 수 · 머리에 열 이름). 막대 길이는 **두 팀 모든 유닛 중 최대**가 기준이다(팀끼리 비교된다).
    스킬별 = 유닛이 **가로로 한 명씩** · 유닛 머리(초상 · 이름 · 가한 · 받은 합) 아래에 스킬마다 가한 피해 한 줄(`teamLines`).
    순서 = 장부에 든 순서(= 카드 순서 — 숫자가 올라도 자리를 안 바꾼다) · 쓰러진 유닛은 흐리다. 되감는 동안은 안 그린다 */
function renderTeams(state) {
    const pane = state.teamPane;
    if (!pane || state.catchUp) return;
    const all = [...state.dmg.values()];
    const cols = state.teamView === 'cols';
    const max = f => Math.max(1, ...all.map(e => e[f].total));
    const mx = { dealt: max('dealt'), taken: max('taken') };
    const n = v => v.toLocaleString();
    const cell = (g, m) => `<span class="tdm-v">${dmgBar(g, m)}<b>${n(g.total)}</b></span>`;
    const views = `<span class="segmented tdm-view">${['rows', 'cols'].map(v => `<button class="btn sm${state.teamView === v ? ' on' : ''}" data-tdm="${v}">${t(`bt.tdmView.${v}`)}</button>`).join('')}</span>`;
    const row = e => `<div class="tdm-row${e.unit.hp <= 0 ? ' fallen' : ''}">${dmgFace(e.unit)}<span class="tdm-n">${L(e.name)}</span>${cell(e.dealt, mx.dealt)}${cell(e.taken, mx.taken)}</div>`;
    const hero = e => `<div class="tdm-hero${e.unit.hp <= 0 ? ' fallen' : ''}">
        <div class="tdm-hh">${dmgFace(e.unit)}<span class="tdm-hn"><span class="tdm-n">${L(e.name)}</span>
            <span class="tdm-ht">${t('bt.dmgf.dealt')} <b>${n(e.dealt.total)}</b> · ${t('bt.dmgf.taken')} <b>${n(e.taken.total)}</b></span></span></div>
        <div class="tdm-sks">${teamLines(e).map(([id, v]) => `<div class="tdm-sk"><i class="dmg-ico">${dmgIcon(id)}</i><span class="tdm-skn" title="${dmgName(id)}">${dmgName(id)}</span><b>${n(v)}</b></div>`).join('')}</div>
    </div>`;
    const team = side => {
        const rows = all.filter(e => e.side === side);
        const labels = cols ? '' : `<span class="tdm-col">${t('bt.dmgf.dealt')}</span><span class="tdm-col">${t('bt.dmgf.taken')}</span>`;
        return `<div class="panel tdm-team ${side}">
            <div class="tdm-head"><span class="tdm-name">${t(`bt.team.${side}`)}</span>${labels}${side === 'enemy' ? views : ''}</div>
            ${cols ? `<div class="tdm-cols">${rows.map(hero).join('')}</div>` : `<div class="tdm-rows">${rows.map(row).join('')}</div>`}
        </div>`;
    };
    let box = pane.querySelector(':scope > .tdm');
    if (!box) {
        box = document.createElement('div');
        box.className = 'tdm';
        pane.appendChild(box);
        // 보기 버튼 — 판은 걸음마다 새로 지어지므로 누름은 판 밖 상자가 한 번 받는다
        box.addEventListener('click', ev => {
            const b = ev.target.closest('[data-tdm]');
            if (!b || b.dataset.tdm === state.teamView) return;
            state.teamView = b.dataset.tdm;
            state.onTeamView?.(state.teamView);   // 취향이라 앱의 화면 상태에 남긴다 — 다음 결투에도 이어진다
            renderTeams(state);
        });
    }
    box.classList.toggle('cols', cols);
    box.innerHTML = team('party') + team('enemy');
    box.querySelectorAll('.tdm-head').forEach(head => headingHelp(head, () => t('hint.battle_totals'), head.querySelector('.tdm-name')));
}
/** 스킬별 보기의 줄 — 기본 공격(평타가 없는 마법 무기면 빠진다) → 카드의 스킬 칸 순 → 그 밖에 피해를 낸 것(반사 · 칸에서 빠진 스킬).
    피해를 안 낸 칸도 0 으로 선다 — 값은 늘 찍는다 (ADR-0772) */
function teamLines(e) {
    const ids = [...(e.unit.noBasic ? [] : ['basic']), ...(e.unit.skills ?? []).map(s => s.id)];
    for (const id of e.dealt.by.keys()) ids.push(id);
    return [...new Set(ids)].map(id => [id, e.dealt.by.get(id) ?? 0]);
}
/** 머리 줄 막대 — 조각 셋을 왼쪽부터 물리 → 마법 → 기타로 쌓는다. 조각 폭 = 그 값 / 파티 안 최대라 합이 곧 막대 길이다 · 올리면 세 값(기타는 있을 때만) */
function dmgBar(g, max) {
    const ks = ['phys', 'magic', 'etc'];
    const tip = ks.filter(k => k !== 'etc' || g.kind.etc).map(k => t(`bt.dmgk.${k}`, { n: g.kind[k].toLocaleString() })).join(' · ');
    return `<div class="bar dmg" title="${tip}">${ks.map(k => g.kind[k] ? `<i class="k-${k}" style="width:${g.kind[k] / max * 100}%"></i>` : '').join('')}</div>`;
}
/** 줄 순서 — 기본 공격 → 그 영웅 카드의 스킬 칸 순(칸에서 빠진 스킬은 그 뒤) → 반사. 피해 큰 순이면 숫자가 오를 때마다 줄이 자리를 바꾼다.
    받은 피해는 처음 때린 순서(Map 의 넣은 순서) 그대로다 — 같은 이유 */
function dmgLines(e) {
    const slots = (e.unit.skills ?? []).map(s => s.id);
    const rank = id => id === 'basic' ? -1 : id === 'reflect' ? Infinity : (slots.includes(id) ? slots.indexOf(id) : slots.length);
    return [...e.dealt.by.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
}
/* 기본 공격은 스킬 그림이 없어 **무기 칸 실루엣**을 든다 · 반사는 그림이 없다 */
const dmgIcon = id => id === 'reflect' ? '' : id === 'basic' ? `<img src="${M.slotArt('weapon')}" alt="">` : enchantSrcIcon(id) ?? srcImg(srcInfo(id));
const dmgName = id => id === 'basic' ? t('bt.basicAttack') : id === 'reflect' ? t('bt.reflectLabel') : L(srcInfo(id).name);
/* 받은 피해 줄의 그림 — 때린 몬스터의 초상. 없으면 빈 칸이다(초상 칸과 같다) */
const foeIcon = (id, hero) => { const src = hero ? M.heroFace(hero) : monsterFace(id); return src ? `<img src="${src}" alt="" onerror="this.remove()">` : ''; };
/* 영웅 등급 색(`hero_tier.csv:color_hex`) — 아레나 카드 윗변과 누적 판 초상 윗변이 같이 읽는다. 모르는 등급 · 영웅이 없는 파티 유닛은 `rare` */
const heroTierColor = hero => (D.heroTiers.find(r => r.id === (hero?.tier ?? 'rare')) ?? D.heroTiers.find(r => r.id === 'rare'))?.color;
/* 덩어리 왼쪽 초상 — 그 영웅 카드와 같은 얼굴 그림(공통 조각 `.hero-face`). 아트가 없으면 빈 칸이다 — 밑에 아무것도 안 깐다 (ADR-0211).
   윗변 = 영웅 등급 색 — 카드와 같은 변수(`--tier-line`)를 인라인으로 건다(색은 데이터 · 어느 변을 칠하나는 CSS) */
const dmgFace = u => {
    // 몬스터(무한의 탑 관전의 상대 판 · ADR-1294)는 관전 카드와 같은 몬스터 초상 · 영웅 등급 색 윗변이 없다
    const mon = !u.hero && u.monsterId != null;
    const src = mon ? monsterFace(u.monsterId, u.grade) : M.heroFace(u.hero), line = mon ? null : heroTierColor(u.hero);
    return `<span class="hero-face dmg-face"${line ? ` style="--tier-line:${line}"` : ''}>${src ? `<img src="${src}" alt="" onerror="this.remove()">` : ''}</span>`;
};
/* 로그의 물약 줄 그림 — 그 물약의 그림 하나. 없으면 빈 칸이다(칸의 병 실루엣은 「여기에 물약이 들어간다」는 칸의 말이라 로그에 안 빌린다) */
const potionIcon = id => { const src = id ? M.potionArt(id) : null; return src ? `<img src="${src}" alt="" onerror="this.remove()">` : ''; };

/** 피해 팝업의 클래스 — 색은 피해 종류(`ty`)가 정하고(로그와 같은 색) 치명은 크기만 다르다 · 종류가 없는 피해(반사 · 자폭)는 무채색.
    때린 쪽 · 맞은 쪽은 색으로 가르지 않는다 — 팝업이 뜨는 카드의 자리가 든다 (ADR-0408) */
const dmgPop = (ty = null, crit = false) => `dmg${crit ? ' crit' : ''}${ty ? ` dt-${ty}` : ''}`;

/**
 * 떠오르는 한 줄 — 본문은 텍스트 노드다(유닛 이름 · 수치가 마크업으로 새지 않게 한다).
 * 피해 숫자는 **스킬 아이콘을 안 단다** (2026-09-28 · ADR-0409 — 옛 ADR-0039 대체) — 「스킬이 나갔다」는 스킬 이펙트(fx.js)가 든다.
 */
/* 팝업 줄 수 — 초상 높이(101px) 안에 줄 높이(CSS `.pop` 의 18px)로 든다. 다 차면 마지막 줄에 겹친다 */
const POP_ROWS = 4;
/** 같은 차례 그 스킬의 타격 순번 — `skill` 사건이 0 으로 되돌리고 그 스킬의 `hit` · `dodge` 마다 하나씩 센다(사건을 셀 뿐이다 · ADR-0778).
 *  스킬이 아닌 타격 · 다른 차례의 타격은 0 */
function hitIndex(a, ev) {
    if (ev.i != null) return ev.i;   // 중첩 발동은 시뮬이 실어 온 제 시전의 순번을 쓴다.
    return a && ev.s && a.skillT === ev.t && a.skillS === ev.s ? a.skillN++ : 0;
}

function popup(state, u, text, cls) {
    if (!u?.node || state.catchUp) return;   // 되감기 중에는 팝업을 띄우지 않는다
    const layer = u.node.querySelector('.pop-layer');
    const p = document.createElement('span');
    p.className = `pop ${cls}`;
    // 겹치지 않게 위아래로 쌓는다 — 떠 있는 팝업이 안 쓰는 가장 위 줄을 잡는다 (2026-10-02 · ADR-0471)
    const used = new Set([...layer.querySelectorAll(':scope > .pop[data-row]')].map(x => +x.dataset.row));
    let row = 0;
    while (used.has(row) && row < POP_ROWS - 1) row++;
    p.dataset.row = row;
    p.style.setProperty('--pop-row', row);
    p.appendChild(document.createTextNode(text));
    layer.appendChild(p);
    state.timeouts.push(setTimeout(() => p.remove(), 900));
}

/* 레벨업 글자가 떠 있는 시간(ms) — CSS `.pop.lvup` 의 animation-duration 과 같은 값이다 (ADR-0435) */
const LVUP_MS = 1600;
/**
 * 레벨업 [2026-09-29 · SCREEN_DESIGN §4-2 · ADR-0435] — 재생기는 레벨을 계산하지 않는다. **카드가 마지막으로 그린 레벨(`shownLv`)과
 * 영웅 객체의 지금 레벨을 대조**한다 — 앱이 재생 시각까지만 계산하므로 영웅 레벨은 재생이 그 라운드 끝에 닿는 순간 바뀐다(ADR-0106).
 * 부르는 자리는 경계의 `refit`(레벨이 오른 영웅은 체력이 가득 차 갈아입는다 · R182)과 `end`(마지막 라운드의 레벨업 — `refit` 이 없다).
 * 오른 영웅마다 로그 한 줄 + 카드의 「레벨 업」 글자 — 글자 아래 적중 변화 줄은 두지 않는다 (2026-10-22 · ADR-0718)
 */
function levelCheck(state, root) {
    for (const u of state.party) {
        const lv = u.hero?.level;
        if (!(lv > u.shownLv)) continue;
        u.shownLv = lv;
        logLine(state, root, 'party', ['lvup', lv], L(u.name), '', '', '', t('log.v.lvup', { n: lv }));
        if (state.catchUp) continue;
        u.lvPop = { until: performance.now() + LVUP_MS };
        popLevel(state, u);
    }
}
/** 레벨업 글자를 카드에 붙인다 — 카드를 다시 지어도(`renderUnits`) 남은 시간만큼 **이어서** 선다(애니메이션을 경과만큼 앞당긴다) */
function popLevel(state, u) {
    const lp = u.lvPop;
    if (!lp || !u.node || state.catchUp) return;
    const left = lp.until - performance.now();
    if (left <= 0) { u.lvPop = null; return; }
    const p = document.createElement('span');
    p.className = 'pop lvup';
    p.style.animationDelay = `${left - LVUP_MS}ms`;
    p.appendChild(document.createTextNode(t('pop.lvup')));
    u.node.querySelector('.pop-layer').appendChild(p);
    state.timeouts.push(setTimeout(() => p.remove(), left));
}

/* 로그 한 줄 = **네 칸 격자** — 주체 이름 · 스킬 그림 · 대상 이름 · 값 (SCREEN_DESIGN §4-2 · ADR-0189). 설정이 `문장` 이면 같은 줄이 한 문장으로 선다(아래 「로그 방식」 · ADR-0459).
   칸 폭은 목록 하나의 격자가 정하고 줄이 물려받는다(CSS `subgrid`) — 그래서 모든 줄이 세로로 선다. 넘치는 이름은 `…` · 올리면 전체 이름.
   이름 · 대상 · 값은 **텍스트 노드**다 — 유닛 이름이 마크업으로 새지 않게 한다(`popup` 과 같다). 그림만 마크업이다.
   `side` = 그 줄의 **주체**(party / enemy · 라운드 시작 · 종료는 sys). 로그 탭(전체 · 우리 · 적)이 이 값으로 거른다 (ADR-0131).
   줄은 다 쌓고 목록의 `data-f` 에 따라 CSS 가 숨긴다 — 탭을 바꿔도 다시 그리지 않아 스크롤과 쌓인 줄이 남는다.
   남기는 줄 수는 **주체마다** 센다 — 한 목록에서 세면 파티 셋의 줄이 적의 줄을 밀어내 「적」 탭에 몇 줄만 남는다 */
const LOG_KEEP = 60;

/* 로그 방식 — **네 칸 격자**(기본) · **한 문장** (2026-09-30 사용자 지시 · SCREEN_DESIGN §2-2 · §4-2 · ADR-0459). `⚙` 판 설정 탭(app.js `settingsBody`)이 고른다.
   줄은 두 모양을 다 들고(격자 칸 넷 + 문장 `.lg-say`) 문서 뿌리의 `data-log-style` 에 따라 CSS 가 하나만 보인다 —
   바꾸면 **쌓인 줄까지 한꺼번에** 바뀌고 다시 그리지 않는다(스크롤 · 쌓인 줄이 남는다). 고른 값은 이 브라우저에만(fx.js 의 켜짐과 같다) */
export const LOG_STYLES = ['grid', 'text'];
export const LOG_STYLE_DEFAULT = 'grid';
const LOG_STYLE_KEY = 'thesevensim.logStyle';
let logStyleNow = (() => {
    try {
        const v = localStorage.getItem(LOG_STYLE_KEY);
        return LOG_STYLES.includes(v) ? v : LOG_STYLE_DEFAULT;
    } catch { return LOG_STYLE_DEFAULT; }   // 프라이빗 모드 등 — 기본값으로
})();
document.documentElement.dataset.logStyle = logStyleNow;
/** 고른 로그 방식 */
export const logStyle = () => logStyleNow;
/** 로그 방식을 고른다 — 뿌리 속성만 갈고, 떠 있는 로그 목록은 맨 아래로 맞춘다(줄 높이가 바뀌어 보던 자리가 흩어진다) */
export function setLogStyle(s) {
    if (!LOG_STYLES.includes(s)) return;
    logStyleNow = s;
    document.documentElement.dataset.logStyle = s;
    for (const ul of document.querySelectorAll('.battle-log')) ul.scrollTop = ul.scrollHeight;
    try { localStorage.setItem(LOG_STYLE_KEY, s); } catch { /* 저장 실패는 무해 — 이번 창에서만 먹는다 */ }
}

/** 한 줄 — 격자 칸 넷 + 문장. `form` = 문장 틀 이름(`log.say.<form>`) 또는 `[이름, 값]`(문장의 값이 격자 값과 다를 때 — 회복 `+40` → `40`).
    `ico` = 그림 마크업(`dmgIcon` — 누적 판과 같은 규칙) · `skill` = 그림에 올리면 뜨는 이름 · `vcls` = 값 칸 색(피해 종류 · 회복) */
function logRow(form, name, ico, skill, target, val, vcls = '') {
    const li = document.createElement('li');
    li.className = 'lg-row';
    const cell = (tag, cls, text) => {
        const n = document.createElement(tag);
        n.className = cls;
        if (text) { n.textContent = text; n.title = text; }
        return n;
    };
    const i = cell('i', 'lg-ico');
    i.innerHTML = ico;
    if (skill) i.title = skill;
    const v = cell('b', vcls ? `lg-v ${vcls}` : 'lg-v');
    v.textContent = val ?? '';
    const [key, sayVal = val] = Array.isArray(form) ? form : [form];
    li.append(cell('span', 'lg-n', name), i, cell('span', 'lg-d', target), v, sayLine(key, { a: name, d: target, ico, skill, v: sayVal, vcls }));
    return li;
}
/* 문장 틀의 자리 — `{a}` · `{a|이/가}` (조사 쌍 = 받침 있을 때/없을 때) */
const SAY_TOKEN = /\{(\w+)(?:\|([^{}|/]+)\/([^{}|/]+))?\}/g;
/**
 * 문장 한 줄 (ADR-0459) — 틀은 `log.say.<key>`. 이름 · 상태이상 · 값은 **텍스트 노드**라 마크업으로 새지 않고(`logRow` 와 같다) 그림만 마크업이다.
 * 이름 · 값은 `<b>` 라 밝고 나머지 글은 줄 색(한 단 흐림)이다 · 값은 격자와 같은 색 클래스를 단다.
 * 조사는 앞말 받침을 탄다 — 그림 뒤는 가려진 스킬 이름(`skill`)의 받침. 그림이 없으면 그림과 그 조사가 같이 빠진다
 */
function sayLine(key, { a, d, ico, skill, v, vcls }) {
    const box = document.createElement('span');
    box.className = 'lg-say';
    const tpl = t(`log.say.${key}`);
    const word = { a, d, ico: skill, k: skill, v: String(v ?? '') };
    let at = 0;
    for (const m of tpl.matchAll(SAY_TOKEN)) {
        box.append(tpl.slice(at, m.index));
        at = m.index + m[0].length;
        const [, slot, withJong, withoutJong] = m;
        let node;
        if (slot === 'ico') {
            if (!ico) continue;
            node = document.createElement('i');
            node.className = 'lg-ico';
            node.innerHTML = ico;
            if (skill) node.title = skill;
        } else {
            node = document.createElement('b');
            if (slot === 'v' && vcls) node.className = vcls;
            node.textContent = word[slot] ?? '';
        }
        box.append(node);
        if (withJong) box.append(pickJosa(word[slot] ?? '', withJong, withoutJong));
    }
    box.append(tpl.slice(at));
    return box;
}
/** 머리 줄 아래 고정 칸 — 지금 라운드 줄(가장 최근 `round` 의 글). 스크롤 목록 밖이라 제자리다 · 넘치면 `…` · 올리면 전체 (ADR-0204) */
function pinRound(root, html) {
    const pin = root.querySelector('.lg-round');
    if (!pin) return;
    pin.innerHTML = html;
    pin.title = pin.textContent;
}
/** 격자 밖 전폭 한 줄 — 라운드 시작 · 종료. 넘치면 `…` · 올리면 전체 */
function wideRow(html) {
    const li = document.createElement('li');
    li.className = 'lg-wide';
    li.innerHTML = html;
    li.title = li.textContent;
    return li;
}
/** 로그 한 줄 — 주체 `side` + 문장 틀 `form` + `logRow` 의 칸 그대로. 칸 재료는 **부르는 순간** 정해지고 DOM 만 미룰 수 있다(`queueLog`) */
const logLine = (state, root, side, form, ...cells) => queueLog(state, root, { side, form, cells });
/** 격자 밖 전폭 한 줄(라운드 시작 · 종료) — 주체는 `sys` */
const logWide = (state, root, html) => queueLog(state, root, { side: 'sys', html });
/** 되감는 동안은 재료만 모아 두고(`flushLog` 가 남길 줄만 짓는다) 아니면 곧장 붙인다. 목록을 맨 아래로 맞추는 것은 걸음 끝에 한 번(`scrollLog`) */
function queueLog(state, root, entry) {
    state.logged += 1;
    if (state.catchUp) { state.logBuf.push(entry); return; }
    appendLog(state, root.querySelector('.battle-log'), entry);
    state.logDirty = true;
}
/** 목록 끝에 붙이고, 그 주체의 줄이 `LOG_KEEP` 을 넘으면 그 주체의 가장 오래된 줄을 뗀다 — 셈은 `state.logN` 이 든다(줄마다 목록을 다시 훑지 않는다) */
function appendLog(state, ul, e) {
    const li = e.html != null ? wideRow(e.html) : logRow(e.form, ...e.cells);
    li.dataset.side = e.side;
    ul.appendChild(li);
    state.logN[e.side] = (state.logN[e.side] ?? 0) + 1;
    if (state.logN[e.side] > LOG_KEEP) { ul.querySelector(`li[data-side="${e.side}"]`)?.remove(); state.logN[e.side] -= 1; }
}
/** 되감기의 끝 — 주체마다 **마지막 `LOG_KEEP` 줄만** 짓는다. 어차피 잘려 나갈 줄은 만들지 않는다 */
function flushLog(state, root) {
    const buf = state.logBuf;
    state.logBuf = [];
    const seen = {}, keep = [];
    for (let i = buf.length - 1; i >= 0; i--) {
        const s = buf[i].side;
        seen[s] = (seen[s] ?? 0) + 1;
        if (seen[s] <= LOG_KEEP) keep.push(buf[i]);
    }
    const ul = root.querySelector('.battle-log');
    for (let i = keep.length - 1; i >= 0; i--) appendLog(state, ul, keep[i]);
    if (keep.length) state.logDirty = true;
}
/**
 * 목록을 맨 아래로 — **걸음마다 한 번 · 판이 보일 때만** (2026-09-24). 스크롤하는 것은 판이 아니라 목록이다 — 머리 줄은 목록 밖이다 (ADR-0201).
 * 줄마다 `scrollHeight` 를 읽으면 그때마다 레이아웃이 강제된다. 숨은 판(넓게 배치 · 누적 판)은 보일 때 `paintPane` 이 맞춘다
 */
function scrollLog(state, root) {
    if (!state.logDirty) return;
    const ul = root.querySelector('.battle-log');
    if (!ul || ul.closest('[hidden]')) return;
    state.logDirty = false;
    ul.scrollTop = ul.scrollHeight;
}
/**
 * 되감기가 끝난 자리를 **한 번에** 그린다 (2026-09-24) — 되감는 동안 건너뛴 카드 · 게이지 · 창 뱃지 · 라운드 트랙 · 물약 칸 · 로그.
 * 행동 표시(`acted`)는 눕힌다 — 되감은 동안 한 번이라도 행동한 유닛의 게이지가 첫 프레임에 100% 로 서지 않게(그 시각의 실제 경과를 그린다)
 */
function paintCaughtUp(state, root) {
    renderUnits(state, root);
    for (const u of [...state.party, ...state.enemies]) { u.acted = false; refreshUnit(state, u); }
    paintRound(state, root);
    paintPotion(state, root);
    flushLog(state, root);
}

/* ───────── 재생 ───────── */

function start(state, root, opts) {
    clearInterval(state.timer);
    state.timer = setInterval(() => step(state, root, opts), Math.max(STEP_MIN_MS, TICK * 1000 / state.speed));
}

/**
 * 한 눈금 — 지난 눈금 이후 **실제로 흐른 시간 × 배속**만큼 시각을 민다 (SCREEN_DESIGN §4 · ADR-0102).
 * 눈금 수로 밀면 브라우저가 눈금을 늦출 때 시각도 같이 느려진다 — 눈금 간격(TICK)은 그리는 빈도일 뿐이다.
 * 공백이 문턱(`opts.frozenMs`)을 넘으면 JS 가 멈춰 있었던 것이다 — 그 공백은 **밀지 않는다**.
 * 꺼진 것으로 마무리하는 판단은 앱 시계 한 곳이 한다(`app.js:closeFrozenRun`)
 */
function step(state, root, opts) {
    const at = opts.now(), prev = state.wall, gap = at - prev;
    state.wall = at;   // 세워 둔 동안에도 민다 — 다시 틀 때 세워 둔 시간이 한꺼번에 흐르지 않게
    if (!state.running || state.ended || !(gap > 0) || gap > opts.frozenMs) return;
    // 박자 (`pace.js` · ADR-0654) — 흐른 시간만큼 민다. 세움(① 올라감 · ② 타격 · 라운드 숨) 동안은 시각이 안 간다 · 앱 시계와 같은 걸음이다.
    //   앞을 내다보기 전에 `onTime` 이 엔진을 그 시각까지 민다 — 끝난 라운드를 정산하고 사건을 붙인다 (R89 · R130)
    const t0 = state.t, i0 = state.idx;
    // 첫 원정 안내 — 보이는 재생기만 멈춤 판정을 넘긴다(앱 시계는 안 넘겨 안 선다 · ADR-1453)
    const cfg = paceOf(state.speed);
    if (lessonLive(state)) cfg.lessonStop = lessonStopOf(state, opts.result.timeline);
    const shown = state.lesson && `${state.lesson.step}|${!!state.lesson.held}`;
    const left = paceStep(state.pace, opts.result.timeline, gap, cfg, s => opts.onTime?.(s, state.speed));
    // 박자가 `end` 에 닿은 순간 — 다음 런 · 챕터보스 재등장이 이 실제 시각에서 센다(결과 띠가 그 답을 읽으므로 적용보다 먼저)
    if (state.pace.done && !state.doneSent) { state.doneSent = true; opts.onDone?.(at - left); }
    state.t = state.pace.t;
    drain(state, root, opts);
    if (state.lesson && shown !== `${state.lesson.step}|${!!state.lesson.held}`) paintLesson(state);   // 장면이 바뀐 걸음만
    else if (state.lessonPlace && !state.lessonBox.hidden) { placeLesson(state.lessonBox, ...state.lessonPlace); placeLessonRings(state); }
    syncOffRise(state, root, opts);   // Focus Off — 다가오는 행동의 카드를 미리 올리고 지난 행동의 카드를 내린다
    wake(state, root, opts);
    if (state.t === t0 && state.idx === i0) return;   // 선 채 — 그릴 것이 없다(② 동안 행동한 카드의 게이지가 꽉 찬 채 남는다)
    // acted 는 이 틱의 렌더까지만 산다 — 다음 틱에 눕혀야 게이지가 100% 에서 스냅으로 비워진다 (refreshUnit)
    for (const u of [...state.party, ...state.enemies]) { if (u.hp > 0) refreshUnit(state, u); u.acted = false; }
    refreshPotionCd(state, root);   // 물약 쿨 판 — 스킬 쿨 칸과 같은 걸음에 걷는다 (R427 · ADR-1034)
    paintClock(state, root);        // 남은 시간 — 같은 걸음 (ADR-1047)
    scrollLog(state, root);   // 이 걸음에 붙은 줄이 몇이든 목록은 한 번만 맞춘다
    if (state.dmgDirty) { state.dmgDirty = false; renderDmg(state, root); renderTeams(state); }   // 누적 판도 한 번 (숨어 있으면 `renderDmg` 가 그냥 지나간다) · 두 팀 판도 (ADR-0769)
}

/** 박자가 지난 사건(`pace.i` 앞)을 전부 적용하고 세운 행동을 그린다 — 언제 서나는 박자가 정했다(라운드 숨 동안은 다음 `round` 가 안 지났고 ① 동안은 그 행동이 안 지났다) */
function drain(state, root, opts) {
    const tl = opts.result.timeline, end = Math.min(state.pace.i, tl.length);
    if (state.focusG >= 0 && state.focusG !== state.pace.g0) syncFocus(state, root, opts);   // 앞 행동의 그림을 먼저 걷는다 — 다음 행동의 팝업이 어두운 막 아래 안 뜨게
    while (state.idx < end) {
        apply(state, root, opts, tl[state.idx]);
        state.idx += 1;
        if (state.ended) break;
    }
    syncFocus(state, root, opts);   // 끝난 판이면 걷기만 한다 — 나간 카드가 남지 않게
    fxRoundClear(state, root);      // 라운드 숨 동안 적 줄을 비운다 — 다음 `round` 가 새 카드를 지은 뒤 같은 걸음에 걷힌다 (ADR-0948)
}

/* 첫 원정 안내 [2026-11-30 사용자 · SCREEN_DESIGN §4-2 「첫 원정 안내」 · ADR-1453 · 장면 둘 2026-12-01 · ADR-1496] — 장면 둘이 **그 사건의 순간**에 선다:
 *   `attack` 첫 원정 1라운드 고블린 전사의 첫 행동(준비된 스킬 배시 — 게이지가 다 차 우리 전열을 치기 **직전**에 선다 · 처음부터는 안 뜬다 — ADR-1458) — 공격 · 스킬 두 규칙 →
 *   `cast` 그 전사가 쓰러진 뒤 적 마법 유닛(고블린 주술사)이 스킬(소환)을 쓴 순간 — 마법 무기 · 차징 · 시전 규칙.
 *   ~~`skill` 아군 물리 영웅의 스킬 · `charge` 칸 하나를 모은 순간~~(ADR-1453 · 1494 — 1496 이 걷었다)
 *   선 동안 그 카드만 밝고 카드 옆에 말풍선(1장 튜토리얼 말풍선 `.mission-coach` 와 같은 판)이 선다 — [다음] · 아레나 아무 곳이나 누르면 다음 장면을 기다린다.
 *   멈춤은 박자의 `lesson` 세움(`pace.js`)이다 — 이 재생기가 떠 있고 보일 때만 건다 · 걷히면(탭 이동 · 숨긴 탭) 그 장면은 본 것으로 치고 푼다(원정은 안 선다).
 *   진행(`state.lesson`)은 런 핸들이 들고 있어 관전을 다시 열어도 이어 간다 */
const LESSON_NEXT = { attack: 'cast', cast: 'done' };

/** 안내를 걸 수 있나 — 남은 장면이 있고, 이 재생기가 실제로 보인다 */
function lessonLive(state) {
    return !!state.lesson && state.lesson.step !== 'done' && !state.ended && !document.hidden && !!state.lessonBox?.parentElement?.offsetWidth;
}

/** 사건 자리 `j` 의 유닛 — 박자는 적용보다 먼저 내다보므로 아직 안 선 라운드 · 불러내기의 적은 타임라인에서 찾는다(적 키는 라운드마다 다시 쓴다) */
function lessonUnitAt(state, tl, key, j) {
    const ours = state.party.find(u => u.key === key);
    if (ours) return ours;
    for (let k = j; k >= 0; k--) {
        const ev = tl[k], list = ev.e === 'round' ? ev.enemies : ev.e === 'call' ? ev.units : null;
        const hit = list?.find(e => e.key === key);
        if (hit) return hit;
        if (ev.e === 'round') break;
    }
    return state.units.get(key) ?? null;
}

/** 마법 장면의 주인인가 — 적 마법 유닛만(우리 마법 영웅 · 소환의 차징 · 시전은 장면 없이 지나간다 · ADR-1494 · ADR-1496) */
function lessonMage(state, tl, key, j) {
    const unit = lessonUnitAt(state, tl, key, j);
    return !!unit?.noBasic && unit.side !== 'party' && !state.party.some(u => u.key === key);
}

/** 박자에 넘기는 멈춤 판정 — 참이면 그 행동을 적용한 채 · `'before'` 면 적용하기 직전에 선다(`pace.js` 「lesson」). 선 사건을 `held` 에 받아 둔다 */
function lessonStopOf(state, tl) {
    return (ev, j) => {
        const note = state.lesson;
        if (note.held) return false;
        if (note.step === 'attack') {
            // 첫 행동이 나가기 직전 — 게이지가 꽉 찬 채 선다 (ADR-1458) · 스킬이면 그 스킬의 첫 타격이 맞을 카드를 받아 둔다(아직 적용 전이라 화면이 모른다 · ADR-1496)
            if (!ev.openingBasic) return false;
            const by = ev.a ?? ev.u;
            const to = ev.d ?? tl.slice(j + 1).find(x => x.a === by && x.s === ev.s && ['hit', 'dodge', 'evade'].includes(x.e))?.d ?? null;
            note.held = { step: 'attack', ev, to };
            return 'before';
        }
        const hit = note.step === 'cast' && ev.e === 'skill' && !ev.trigger && lessonMage(state, tl, ev.u, j);
        if (hit) note.held = { step: note.step, ev };
        return hit;
    };
}

/** 선 장면을 본 것으로 치고 다음 장면으로 — [다음] · 아레나 누름 · 재생기가 걷힐 때. 박자의 멈춤을 푼다 */
function passLesson(state) {
    const note = state.lesson, held = note?.held;
    if (!held) return false;
    note.step = LESSON_NEXT[held.step];
    note.held = null;
    if (state.pace.phase === 'lesson') state.pace.hold = 0;
    return true;
}

/** 말풍선 자리 — 밝은 카드 옆(오른쪽 → 왼쪽 → 아래 → 위) 중 아레나 안에 들고 밝은 카드를 안 가리는 쪽. 한 장 좌표(배율을 되돌린 px) */
function placeLesson(box, anchor, lit) {
    const arena = box.parentElement, a = arena.getBoundingClientRect(), k = a.width / arena.offsetWidth || 1;
    const rect = n => { const r = n.getBoundingClientRect(); return { x: (r.left - a.left) / k, y: (r.top - a.top) / k, w: r.width / k, h: r.height / k }; };
    const r = rect(anchor), W = arena.offsetWidth, H = arena.offsetHeight, bw = box.offsetWidth, bh = box.offsetHeight, gap = 12, edge = 8;
    const fitX = v => Math.min(Math.max(v, edge), W - bw - edge), fitY = v => Math.min(Math.max(v, edge), H - bh - edge);
    const spots = [
        [r.x + r.w + gap, fitY(r.y + r.h / 2 - bh / 2)],
        [r.x - gap - bw, fitY(r.y + r.h / 2 - bh / 2)],
        [fitX(r.x + r.w / 2 - bw / 2), r.y + r.h + gap],
        [fitX(r.x + r.w / 2 - bw / 2), r.y - gap - bh],
    ];
    const inside = ([x, y]) => x >= edge && y >= edge && x + bw <= W - edge && y + bh <= H - edge;
    const lits = lit.map(rect);
    const clear = ([x, y]) => lits.every(o => x + bw <= o.x || o.x + o.w <= x || y + bh <= o.y || o.y + o.h <= y);
    const [x, y] = spots.find(s => inside(s) && clear(s)) ?? spots.find(inside) ?? spots[0];
    Object.assign(box.style, { left: `${x}px`, top: `${y}px` });
}

/** 장면을 그린다 — 카드를 다시 지을 때(`renderUnits`)도 부른다(밝힘 · 테두리는 카드 노드에 붙는다) */
function paintLesson(state) {
    const note = state.lesson, box = state.lessonBox;
    if (!note || !box || state.catchUp) return;
    for (const n of state.lessonMarks ?? []) n.classList.remove('lesson-mark', 'lesson-lit');
    for (const [, ring] of state.lessonRings ?? []) ring.remove();
    state.lessonMarks = [];
    state.lessonRings = [];
    state.lessonPlace = null;
    const held = note.held, ev = held?.ev;
    const scene = held ? held.step : null;   // 선 장면만 그린다 — 첫 게이지가 차는 동안은 안 뜬다 (ADR-1458)
    const arena = box.parentElement;
    box.hidden = !scene;
    box.classList.toggle('held', !!held);
    arena.classList.toggle('lesson-dim', !!scene);
    box.replaceChildren();
    if (!scene) return;
    const U = key => state.units.get(key);
    let anchor, head, lines, lit = [], marks = [];
    if (scene === 'attack') {   // 치기 직전 — 꽉 찬 게이지 · 쓸 스킬 칸 · 맞을 우리 전열을 짚는다 · 공격 · 스킬 두 규칙 (ADR-1496)
        const to = ev.d ?? held.to;
        anchor = U(ev.a ?? ev.u);
        const sk = ev.e === 'skill' ? anchor?.skills?.find(x => x.id === ev.s) ?? null : null;
        const slot = sk ? cdSlots(anchor).indexOf(sk) : -1;
        lit = [anchor, U(to)];
        marks = [anchor?.node?.querySelector('.act-row'), slot >= 0 ? anchor?.node?.querySelectorAll('.cd-slot')[slot] : null, U(to)?.node];
        head = t('bt.lesson.physical');   // 머리 = 규칙 이름 — 스킬 이름은 짚은 칸이 보인다 (ADR-1521)
        lines = [t('bt.lesson.gauge'), ...(sk ? [t('bt.lesson.skill')] : []), t('bt.lesson.front')];
    } else {   // cast — 적 마법 유닛의 시전(소환) · 차징 칸 · 쓴 칸 · 이름 · 마법 무기 · 시전 두 규칙 (ADR-1496)
        const c = held.cast;
        anchor = U(ev.u);
        lit = [anchor, ...(c?.targets ?? []).map(x => U(x.key))];
        marks = [anchor?.node?.querySelector('.act-row'), c && c.slot >= 0 ? anchor?.node?.querySelectorAll('.cd-slot')[c.slot] : null];
        head = t('bt.lesson.magicAttack');   // 머리 = 규칙 이름 — ① 의 「물리 공격」과 짝 (ADR-1522)
        lines = [t('bt.lesson.charge'), t('bt.lesson.cast')];   // 규칙 둘 — 그 스킬의 효과는 칸 툴팁의 몫 (ADR-1460)
    }
    const b = document.createElement('b');
    b.textContent = head;
    box.append(b);
    for (const line of lines) {
        const p = document.createElement('div');
        p.innerHTML = line;
        box.append(p);
    }
    if (held) {
        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'btn sm lesson-next';
        next.textContent = t('bt.lesson.next');
        box.append(next);
    }
    const litNodes = lit.map(u => u?.node).filter(Boolean);
    for (const n of litNodes) n.classList.add('lesson-lit');
    // 짚는 자리 — 요소에는 표지(`.lesson-mark`)만 달고 선은 아레나 맨 위 층 상자(`.lesson-ring`)로 따로 긋는다:
    //   카드의 넘침 자르기 · 이웃 칸 · 말풍선에 안 가린다 (SCREEN_DESIGN §4-2 · ADR-1497 — ~~요소 outline~~ ADR-1453)
    for (const n of marks.filter(Boolean)) {
        n.classList.add('lesson-mark');
        const ring = document.createElement('div');
        ring.className = 'lesson-ring';
        ring.setAttribute('aria-hidden', 'true');
        arena.append(ring);
        state.lessonRings.push([n, ring]);
    }
    state.lessonMarks = [...litNodes, ...marks.filter(Boolean)];
    placeLessonRings(state);
    // 카드가 떠오르는 중(라운드 등장 연출)이면 자리가 바뀐다 — 재생기 걸음마다 다시 맞춘다(`step`)
    if (anchor?.node) { state.lessonPlace = [anchor.node, litNodes]; placeLesson(box, ...state.lessonPlace); }
}

/** 짚는 자리 상자를 그 요소 자리로 — 한 장 좌표(배율을 되돌린 px · `placeLesson` 과 같은 셈) · 요소가 빠졌으면 숨긴다 (ADR-1497) */
function placeLessonRings(state) {
    const arena = state.lessonBox?.parentElement;
    if (!arena || !state.lessonRings?.length) return;
    const a = arena.getBoundingClientRect(), k = a.width / arena.offsetWidth || 1;
    for (const [n, ring] of state.lessonRings) {
        const r = n.isConnected ? n.getBoundingClientRect() : null;
        ring.hidden = !r?.width;
        if (ring.hidden) continue;
        Object.assign(ring.style, { left: `${(r.left - a.left) / k}px`, top: `${(r.top - a.top) / k}px`, width: `${r.width / k}px`, height: `${r.height / k}px` });
    }
}

function skillLessonTargets(state, timeline, cast) {
    const targets = new Set();
    const end = groupEnd(timeline, state.idx);
    for (let i = state.idx + 1; i < end; i++) {
        const event = timeline[i];
        if (event.e === 'skill') break;
        if (event.s !== cast.s) continue;
        if (event.a === cast.u && ['hit', 'heal', 'dodge', 'evade'].includes(event.e)) targets.add(event.d);
        if (event.e === 'buff') targets.add(event.u);
    }
    return [...targets].map(key => state.units.get(key)).filter(Boolean)
        .map(({ key, side, name }) => ({ key, side, name }));
}

/**
 * 스킬 문장의 재료 — 그 유닛의 **표시값** (INTERFACE §2-6 · SCREEN_DESIGN §4-2).
 * 문장이 「몇 초마다 얼마나」를 말하려면 주기 · 공격력 · 공격 타입이 필요하고, 회복량의 밑수 `matkMin`~`matkMax` ·
 * 벽의 `hpMax` · 스킬 계수의 `stats` 도 결과가 싣는다(범위 R90). 카드의 스킬 칸과 **몬스터 장비의 아이템 카드**가 같이 쓴다 (ADR-0183).
 * 몬스터도 영웅과 같이 능력치 계수를 탄다 — 전투(`battle.makeEnemy`)와 같은 규칙 (SCREEN_DESIGN §2 · ADR-0298)
 */
const unitSkillCtx = (u, combatOf = null) => ({
    skillTags: (u.side === 'party' ? combatOf?.(u.hero) : u.sheet)?.option_fx?.skillTags,
    atkPct: (u.side === 'party' ? combatOf?.(u.hero) : u.sheet)?.atk_pct_sum,
    healOut: (u.side === 'party' ? combatOf?.(u.hero) : u.sheet)?.option_fx?.healOut,
    period: u.period, atkMin: u.atkMin, atkMax: u.atkMax, matkMin: u.matkMin, matkMax: u.matkMax,
    hpMax: u.hpMax, atkType: u.atkType, stats: u.stats,
    // 설명창의 실제 쿨 — 쿨감 (ADR-0703) = **그 유닛 툴팁 세부 옵션의 지금 값**(ADR-0708): 바탕(영웅 `combatOf` — 원정은 그 런의 전투 능력치 · 신단 포함 /
    //   몬스터 · 결투 상대 `sheet`) 위에 `stat` 줄(`u.live` — 나태 겹 등). 파티 카드엔 `sheet` 가 없다
    cdr: withLive(u.side === 'party' ? combatOf?.(u.hero) ?? null : u.sheet ?? null, u.live)?.cooldown_reduction ?? 0,
    coolMinus: (u.side === 'party' ? combatOf?.(u.hero) ?? null : u.sheet ?? null)?.option_fx?.coolMinus ?? 0,   // 쿨 −n초(R432)
});

/** 적 카드 한 장의 상태 — `round` 의 `enemies` 와 `call`(불러내기 · ADR-0161)의 `units` 가 **같은 모양**이라 한 곳에서 만든다 (INTERFACE §2-6).
 *  @param at 그 카드가 선 시각 — 행동 게이지의 기준 · 스킬 칸의 첫 준비 시각 */
const enemyEntry = (e, at) => ({
    // 죄종 — 몬스터는 제 칸 · 결투 상대 영웅은 영웅의 죄종(이름 줄 칩이 아군과 같다 · ADR-1078)
    key: e.key, side: 'enemy', monsterId: e.monsterId, grade: e.grade, sin: e.sin ?? e.hero?.sin, traits: e.traits,
    eliteTraits: /* @include debug */ TRAIT_DEMO ? demoEliteTraits(e) : /* @end */ eliteTraitView(e.traits),   // 카드 위 특성 칩 (ADR-0768) — 로직이 굴린 칸 · 개발용 `&traits=` 면 예시로 덮는다
    hero: e.hero ?? null, cls: e.hero?.cls,
    // 게이지는 등장 지연 뒤 빈 채로 찬다 — 시뮬이 실어 온 `fillAt` (R200 · ADR-0483) · 마법 무기의 칸은 0 에서
    name: enemyName(e), hp: e.hpMax, hpMax: e.hpMax, period: e.period, lastAct: e.fillAt ?? at, charges: 0, node: null,
    rank: e.rank ?? enemyRank(e.monsterId),
    // 영웅과 **같은 자리**를 갖는다 (2026-09-03 사용자 지시 · SCREEN_DESIGN §4-2) — 카드 형태를 진영 무관 하나로 만든 결과다.
    //   skills      → **시뮬이 실어 온 그 목록**(`round` 이벤트의 `actives` — 파티의 `result.party[].actives` 와 같은 모양) [개정 2026-09-11 R79 후속 · 사용자 지적].
    //                 ⚠ 옛 판은 `skills: []` 로 비웠다(「몬스터 액티브는 아직 없다」) — R79 로 몬스터가 스킬을 쓰게 된 뒤에도 남아 칸이 빈 채였고,
    //                 `castSkill` 이 칸에서 못 찾아 적의 `skill` 이벤트(칸 번쩍임 · 이름 팝업)를 **조용히 흘렸다**
    //   buffs: Map  → ⚠ **이게 없어서 적의 창이 화면에 안 떴다**: buff 이벤트가 `u.buffs?.set` 이라 조용히 흘렸다
    atkMin: e.atkMin, atkMax: e.atkMax, matkMin: e.matkMin, matkMax: e.matkMax, atkType: e.atkType, stats: e.stats ?? null,   // 툴팁 문장의 피해·회복량(범위 · R90) · 스킬 계수 — 파티와 같다 (INTERFACE §2-6)
    noBasic: e.noBasic,   // 행동 게이지 색 — 파티와 같은 규칙 (ADR-0476)
    sheet: e.sheet ?? null,   // 세부 능력치 — 유닛 툴팁이 Alt 로 편다 (R94 · SCREEN_DESIGN §2 「유닛 툴팁 규격」)
    gear: e.gear ?? null,     // 입고 있는 한 벌 — 유닛 툴팁의 첫 장(장비 3×3)이 읽는다 (R119 · ADR-0183)
    // 첫 준비 시각 = 등장 시각 + 쿨 — 시뮬이 실어 온다(`ready` · R89). 칸은 덮인 채로 선다
    skills: (e.actives ?? []).map((id, i) => ({ ...skillInfo(id), ...slotLv(e.up, i), readyAt: slotReady(e.ready?.[i], at), firedAt: at })),   // 칸 레벨 — 몬스터 · 결투장 상대 영웅 둘 다 (R302 · ADR-0705)
    buffs: new Map(),
    stalls: [],   // 경직 창 (R110 · ADR-0154)
});

function apply(state, root, opts, ev) {
    const U = k => state.units.get(k);
    // 첫 공격이 안내 없이 지나갔다(보이지 않던 재생 · 되감기) — 그 장면은 건너뛰고 다음 장면을 기다린다 (ADR-1453)
    if (ev.openingBasic && state.lesson?.step === 'attack' && state.lesson.held?.ev !== ev) state.lesson.step = LESSON_NEXT.attack;
    switch (ev.e) {
        case 'round': {
            state.round = ev.n;
            for (const e of state.enemies) state.units.delete(e.key);
            state.enemies = ev.enemies.map(e => enemyEntry(e, ev.t));
            for (const e of state.enemies) state.units.set(e.key, e);
            state.effectRows = !!ev.effectRows;
            if (state.effectRows) for (const u of state.units.values()) u.effects ??= new Map();
            setPartyRunEffects(state.party, opts);
            if (state.arrive) fxArriveMark(state, state.enemies);   // 원정의 새 적은 소환되는 방식으로 떠오르며 선다 — 카드를 짓기 전에 단다 (ADR-0951)
            if (state.teamPane) { for (const e of state.enemies) dmgEntry(state, e); state.dmgDirty = true; }   // 두 팀 판 — 상대도 0 부터 찍는다 (ADR-0769)
            // 전투 시작 시 행동 게이지(R303) — 원정의 라운드가 바뀌면 파티 게이지가 그 초만큼 앞당겨진다. 시뮬이 실어 온 값을 그대로 민다(계산하지 않는다)
            for (const [k, s] of Object.entries(ev.pg ?? {})) { const u = state.units.get(k); if (u) u.lastAct -= s; }
            // 파티 칸 쿨은 라운드를 넘어 잇는다 — 앞 라운드의 칸을 그대로 둔다 (R429 · ADR-1037 — ~~`round` 의 `ready` 로 다시 덮는다~~ ADR-1033)
            // 물약 칸 다시 채우기 — 시뮬이 실어 온 칸(`pots`)으로 갈아 끼운다 · 빈 칸(`null`)은 이 라운드를 물약 없이 시작한 칸이다 (R315 · ADR-0716)
            if (ev.pots) state.potion.slots = ev.pots.map(s => (s ? { id: s.id, heal: s.heal, full: true } : null));
            renderUnits(state, root);
            paintRound(state, root);
            if (ev.pots) paintPotion(state, root);
            // 라운드 줄 — 목록에는 경계로 쌓고(지난 라운드를 거슬러 읽을 때), 머리 줄 아래 고정 칸에는 「지금」으로 건다 (ADR-0204)
            //   종류는 글 왼쪽의 칩이다(라운드 트랙과 같은 색) · 첫 라운드는 목록에 안 쌓는다 — 빈 목록 맨 위에서 고정 줄과 같은 글이 두 번 섰다.
            //   목록 줄은 2라운드부터 경계로 선다 (ADR-0205)
            const roundLine = `<span class="lg-kind ${ev.kind}">${kindLabel(ev.kind)}</span>`
                + (ev.enemyCard ? `<span class="lg-kind">${t('log.enemyCard', { card: t(`tc.name.${ev.enemyCard}`) })}</span>` : '')
                + t('log.roundStart', { n: ev.n, list: enemyList(state) });
            if (state.logged) logWide(state, root, roundLine);   // 적은 줄이 있으면 = 목록이 비지 않았다(주체마다 `LOG_KEEP` 줄은 남는다)
            pinRound(root, roundLine);
            break;
        }
        case 'call': {   // 불러내기 (2026-09-18 · ADR-0161) — 처음 부른 무리는 카드로 서고, 쓰러졌던 무리는 **제 카드가 다시 산다**(새 카드 없음)
            let grew = false;
            for (const e of ev.units) {
                const old = U(e.key);
                if (!old) {
                    const u = enemyEntry(e, ev.t);
                    if (state.effectRows) u.effects = new Map();
                    state.enemies.push(u);
                    state.units.set(u.key, u);
                    grew = true;
                    continue;
                }
                // 되살아남 — 시뮬과 같다: HP 가득 · 창은 오오라(`until: null`)만 남는다 · 경직 창 비움 · 스킬은 부른 시각부터 쿨 한 바퀴(시뮬이 실은 `ready` · R427) (INTERFACE §2-6 `call`)
                Object.assign(old, {
                    hp: e.hpMax, hpMax: e.hpMax, lastAct: ev.t, stalls: [],
                    period: e.period, atkMin: e.atkMin, atkMax: e.atkMax, matkMin: e.matkMin, matkMax: e.matkMax,
                    stats: e.stats ?? old.stats, sheet: e.sheet ?? old.sheet,
                });
                for (const [id, b] of [...old.buffs]) if (b.until !== null) old.buffs.delete(id);
                old.skills = (e.actives ?? []).map((id, i) => ({ ...skillInfo(id), ...slotLv(e.up, i), readyAt: slotReady(e.ready?.[i], ev.t), firedAt: ev.t }));
                refreshUnit(state, old);
            }
            // 카드가 늘었으면 진형 줄을 다시 세운다(라운드 시작과 같은 함수) — 되살아남만이면 자리 그대로다
            if (grew) renderUnits(state, root);
            for (const e of ev.units) fxAppear(state, U(e.key), ev.s);   // 불린 무리가 떠오르며 선다 — 카드를 지은 뒤 · 부른 스킬의 생김새가 같이 선다 (ADR-0409 · ADR-0511)
            const a = U(ev.u);
            // 대상 칸 = 불린 무리(쉼표) — 처음 선 것과 되살아난 것을 가르지 않는다 · 값 칸은 빈다 (ADR-0189)
            if (a) logLine(state, root, a.side, 'call', L(a.name), ev.s ? dmgIcon(ev.s) : '', strikeLabel(ev.s), ev.units.map(e => L(U(e.key)?.name ?? enemyName(e))).join(', '), '');
            break;
        }
        case 'skill': {   // 시전 — 그 차례의 사건. 뒤따르는 hit/dodge/heal/buff 가 같은 s 를 단다
            const u = U(ev.u);
            if (u) {
                // 장비 발동은 제 차례 · 시전 칸을 쓰지 않는다. 같은 스킬을 배웠어도 그 칸의 쿨은 이어진다.
                if (!ev.trigger) { markActed(u, ev.t); chargeTo(u, ev.ch, ev.t, false); }
                const skill = castSkill(state, u, ev);
                // 첫 원정 안내가 이 시전에 섰다 — 쓴 칸 · 대상 · 이름을 받아 둔다 (ADR-1453 · ADR-1460)
                const held = state.lesson?.held;
                if (held?.ev === ev && skill) {
                    held.cast = { skill, slot: cdSlots(u).indexOf(skill), targets: skillLessonTargets(state, opts.result.timeline, ev) };
                }
                if (!ev.trigger) { u.skillT = ev.t; u.skillS = ev.s; u.skillN = 0; }
            }   // 이어지는 기본 공격은 베기를 안 띄운다 (ADR-0564) · 그 스킬의 타격 순번은 0 부터 (ADR-0778)
            // 정신 집중을 열었다 — 이 차례가 첫 방 (R318 · ADR-0720) · `iv` = 계속 닳기의 방 사이 간격(없으면 끊어 치기 — 주기)
            if (u && ev.chan) u.chan = { s: ev.s, n: ev.chan, left: ev.chan - 1, at: ev.t, iv: ev.iv ?? null };
            break;
        }
        case 'chan': {    // 정신 집중의 한 방 (R318 · ADR-0720) — 남은 방으로 게이지를 다시 맞추고 칸이 한 번 튄다(계속 닳기는 방이 잦아 칸은 안 튄다) · 타격은 뒤따르는 hit 가 그린다 · 로그 줄은 없다
            const u = U(ev.u);
            if (u?.chan) { markActed(u, ev.t); Object.assign(u.chan, { left: ev.left, at: ev.t }); if (!u.chan.iv) castSkill(state, u, ev); }
            // 모으기의 쏘는 방 — 기운이 걷히고 번쩍이며 카드가 앞으로 튄다 (ADR-1252 · ADR-1255) · 뒤따르는 hit 가 대상의 타격을 그린다
            if (u?.chan && !(ev.left > 0) && isChargeCast(u.chan.s)) fxChargeShot(state, u);
            break;
        }
        case 'chanEnd': { // 정신 집중이 끝났다 — 그 칸의 쿨은 이 시각부터(`ready`) · 마법 무기는 다음 칸이 이 시각부터 찬다 (R318 · ADR-0720)
            const u = U(ev.u);
            if (u) {
                u.chan = null;
                // 빠른 연타는 마지막 타격의 꽉 찬 프레임을 지킨다(ADR-0994). 나머지는 닫힐 때 0 에서 다시 찬다.
                u.acted = isBurstChannel(ev.s) && u.acted;
                if (!u.noBasic) { u.lastAct = ev.t; u.stalls = []; }
                const s = u.skills?.find(x => x.id === ev.s && x.readyAt === Infinity);
                if (s) { s.firedAt = ev.t; s.readyAt = ev.ready; }
                chargeTo(u, ev.ch, ev.t, true);
                refreshUnit(state, u);
            }
            break;
        }
        case 'charge': {  // 마법 무기의 칸이 하나 찼다 (R200) — 다음 칸이 이 시각부터 찬다 · 로그 · 팝업은 없다 (ADR-0483)
            const u = U(ev.u);
            if (u) { chargeTo(u, ev.ch, ev.t, true); refreshUnit(state, u); }
            break;
        }
        case 'hit': {
            const a = U(ev.a), d = U(ev.d);
            const skill = strikeLabel(ev.s);
            if (a) {
                markActed(a, ev.t);
                // 흡혈 — 물리는 HP(`ahp`) · 원소는 보호막 합(`abar` · R517 · ADR-1217)
                if (ev.ahp !== undefined) a.hp = ev.ahp;
                if (ev.abar !== undefined) setShield(a, ev.abar);
                if (ev.ahp !== undefined || ev.abar !== undefined) refreshUnit(state, a);
            }
            if (d) {
                d.hp = ev.dhp;
                if (ev.bar !== undefined) setShield(d, ev.bar);   // 흡수 후 조각 합 (ADR-1027 · ADR-1217)
                popup(state, d, `-${ev.dmg}`, dmgPop(ev.ty, ev.crit));
                refreshUnit(state, d);
            }
            // 스킬 이펙트는 스킬마다 다른 생김새(ADR-0511) · 피격 반응은 모든 타격(켜져 있을 때) · 기본 공격 · 반격은 대각선 베기 한 줄 (ADR-0409 · ADR-0410 · ADR-0505)
            //   같은 공격자가 같은 시각에 스킬을 냈으면(한 차례 = 스킬 뒤 기본 공격 · R218) 그 기본 공격은 베기를 안 띄운다 (ADR-0564)
            //   단일 다단은 타격마다 한 박자 · 한 조각 — 같은 차례 그 스킬의 타격 순번을 넘긴다(대상이 바뀌어도 이어 센다 · ADR-0778)
            fxHit(state, a, d, ev, !ev.s && a?.skillT === ev.t, hitIndex(a, ev));
            if (a && d) {
                // 모든 타격을 적는다 — 공격자 · 스킬 그림 · 대상 · 피해 (ADR-0189)
                // 피해 숫자는 **피해 종류 색**(`ty` — 시뮬이 싣는다) · 치명은 로그에 따로 표시하지 않는다 (ADR-0150)
                logLine(state, root, a.side, 'hit', L(a.name), dmgIcon(ev.s ?? 'basic'), skill, L(d.name), ev.dmg, ev.ty ? `dt-${ev.ty}` : '');
                addDmg(state, a, d, ev.s ?? 'basic', dealtOf(ev), ev.ty);
            }
            break;
        }
        case 'reflect': {
            // 반사 — 비직격. 공격자 HP 만 줄고 아무것도 유발하지 않는다 (battle_design §9-6)
            const a = U(ev.a), d = U(ev.d);
            if (d) { d.hp = ev.ahp; popup(state, d, `-${ev.dmg}`, dmgPop()); refreshUnit(state, d); }
            fxReflect(state, d);   // 피격 반응만 — 반사는 스킬이 아니다 (ADR-0410)
            // 아이언 메이든 (R380 · ADR-0944) — 저주가 되돌린 피해는 `s` 를 단다 · 줄은 「되받음」 · 그림 · 이름은 그 스킬 · 몫은 그 스킬 칸
            if (ev.s && a && d) {
                logLine(state, root, d.side, 'maiden', L(a.name), dmgIcon(ev.s), strikeLabel(ev.s), L(d.name), ev.dmg);
                addDmg(state, a, d, ev.s, dealtOf(ev));
                break;
            }
            if (a && d) {
                logLine(state, root, a.side, 'reflect', L(a.name), dmgIcon('reflect'), t('bt.reflectLabel'), L(d.name), ev.dmg);   // 반사의 주체는 되받아 친 쪽 · 그림 없음 · 칠하지 않는다(종류가 없다)
                addDmg(state, a, d, 'reflect', dealtOf(ev));
            }
            break;
        }
        case 'blast': {
            // 자폭 — 비직격 **고정 피해** (battle_design §9-6 · skill_design §12-9 · 2026-09-21). 배리어를 안 보고 HP 만 줄이며 아무것도 유발하지 않는다.
            //   적 전원이 대상이라 한 번 터질 때 이벤트가 대상 수만큼 잇따른다 — 광역 스킬의 `hit` 과 같은 모양이다
            const a = U(ev.a), d = U(ev.d);
            if (d) { d.hp = ev.dhp; popup(state, d, `-${ev.dmg}`, dmgPop()); refreshUnit(state, d); }
            fxBlast(state, d, ev);   // 자폭은 스킬이라 이펙트가 선다 · 피격 반응도 (ADR-0409 · ADR-0410)
            if (a && d) {
                logLine(state, root, a.side, 'hit', L(a.name), ev.s ? dmgIcon(ev.s) : '', strikeLabel(ev.s), L(d.name), ev.dmg);   // 주체는 터진 쪽 (반사와 같은 자리)
                addDmg(state, a, d, ev.s, dealtOf(ev));
            }
            break;
        }
        case 'counter': {   // 반격 (2026-09-18 · ADR-0158) — 맞은 쪽(u)이 때린 쪽(d)에게 되받아 친다. 뒤에 그 타격 이벤트(기본 공격)가 잇는다
            const u = U(ev.u), d = U(ev.d);
            if (u) popup(state, u, t('pop.counter'), 'counter');
            // 주체는 반격한 쪽 (반사와 같은 자리) · 반격은 기본 공격이라 무기 칸 실루엣 · 값 칸은 「반격」
            if (u && d) logLine(state, root, u.side, 'counter', L(u.name), dmgIcon('basic'), t('bt.basicAttack'), L(d.name), t('log.v.counter'));
            break;
        }
        case 'dodge': {
            const a = U(ev.a), d = U(ev.d);
            const skill = strikeLabel(ev.s);
            if (a) markActed(a, ev.t);
            if (d) popup(state, d, t('pop.dodge'), 'miss');
            hitIndex(a, ev);       // 빗나간 타격도 순번을 먹는다 — 그 조각 자리만 빈다 (ADR-0778)
            fxMiss(state, a, d);   // 피격 반응 (ADR-0410)
            if (a && d) logLine(state, root, a.side, 'miss', L(a.name), dmgIcon(ev.s ?? 'basic'), skill, L(d.name), t('log.v.miss'));
            break;
        }
        case 'evade': {   // 이베이드로 피한 직격 (2026-10-16 · R247) — 빗나감과 같은 자리 · 같은 모양 · 값 칸만 「회피」
            const a = U(ev.a), d = U(ev.d);
            if (a) markActed(a, ev.t);
            if (d) popup(state, d, t('pop.evade'), 'miss');
            fxMiss(state, a, d);
            if (a && d) logLine(state, root, a.side, 'miss', L(a.name), dmgIcon(ev.s ?? 'basic'), strikeLabel(ev.s), L(d.name), t('log.v.evade'));
            break;
        }
        case 'echo': {   // 에코 (2026-10-16 · R250) — 같은 스킬이 한 번 더 나간다. 뒤에 그 타격 이벤트가 잇는다 · 반격과 같은 자리
            const u = U(ev.u);
            if (u) {
                popup(state, u, t('pop.echo'), 'counter');
                logLine(state, root, u.side, 'counter', L(u.name), dmgIcon(ev.s), strikeLabel(ev.s), '', t('log.v.echo'));
            }
            break;
        }
        case 'stagger': {   // 물리 경직 (R110) — 끝 시각까지 창 뱃지 줄에 칩 하나 · 그동안 행동 게이지가 선다. 로그 · 팝업은 없다 (SCREEN_DESIGN §4-2 · ADR-0154)
            const u = U(ev.u);
            if (!u) break;
            // 경직 중에 또 걸리면 **끝만 새로** — 시뮬이 행동 예약을 미는 방식과 같다 (INTERFACE §2-6 「경직」)
            u.stalls = u.stalls ?? [];
            const w = u.stalls[u.stalls.length - 1];
            if (w && !w.hold && ev.t < w.to) w.to = Math.max(w.to, ev.until);   // 스턴과 겹치면 늦은 끝 (R178 — 누적하지 않는다) · 작전 카드의 후열 창(`hold`)과는 잇지 않는다
            else u.stalls.push({ from: ev.t, to: ev.until });
            refreshUnit(state, u);
            break;
        }
        case 'dot': {
            // 지속 피해 — 중독 틱 (2026-09-28 · R178 · ADR-0405). 비직격이라 행동이 아니다(`markActed` 없음) · 주체 = 그 중독을 건 쪽 · 이름 = 상태이상
            const a = U(ev.a), d = U(ev.d);
            if (d) { d.hp = ev.dhp; if (ev.bar !== undefined) setShield(d, ev.bar); popup(state, d, `-${ev.dmg}`, dmgPop(ev.ty)); refreshUnit(state, d); }
            if (a && d) {
                // 이름 = 상태이상 · 오오라 피해(`k = pulse` — 홀리 파이어 · 2026-10-16)는 상태이상이 아니라 그 스킬 이름이다
                //   정예 강화의 장치 피해(`k = adv` · `s = elite:*` — 폭발 · 튀는 번개 · 반격 냉기 · 주기 번개 · R528)도 그 강화 이름이다
                logLine(state, root, a.side, 'dot', L(a.name), ev.s ? dmgIcon(ev.s) : '', ev.k === 'pulse' || (ev.k === 'adv' && M.enchantOfSrc(ev.s)) ? strikeLabel(ev.s) : t(`bt.ail.${ev.k}`), L(d.name), ev.dmg, ev.ty ? `dt-${ev.ty}` : '');
                addDmg(state, a, d, ev.s ?? 'basic', dealtOf(ev), ev.ty);
            }
            break;
        }
        case 'down': {
            const u = U(ev.u);
            if (!u) break;
            u.hp = 0;
            u.shield = null;
            refreshUnit(state, u);
            const enemy = u.side === 'enemy';
            // 쓰러짐에는 친 쪽이 없다 — 적이 쓰러진 것은 우리 타격의 결과, 파티가 쓰러진 것은 적 타격의 결과로 거른다 (ADR-0131)
            logLine(state, root, enemy ? 'party' : 'enemy', enemy ? 'slain' : 'downed', L(u.name), '', '', '', t(enemy ? 'log.v.slain' : 'log.v.downed'));
            if (!enemy) popup(state, u, t('pop.downed'), 'dead-tag');   // 적이 쓰러질 땐 글자가 없다 — 카드가 보인다 · 로그 줄은 그대로 (ADR-0726)
            fxDown(state, u);   // 피격 반응 (ADR-0410)
            break;
        }
        case 'rise': {   // 일으키기(리저렉션 · 2026-11-14 R471) — 쓰러진 카드가 다시 산다(HP · 최대 HP 를 싣고 온다) · 팝업 · 로그 한 줄 · 창은 뒤따르는 buff 가 다시 단다
            const a = U(ev.a), u = U(ev.u);
            if (!u) break;
            u.hp = ev.dhp;
            if (ev.hpMax) u.hpMax = ev.hpMax;
            refreshUnit(state, u);
            popup(state, u, t('pop.rise'), 'heal');
            fxHeal(state, u, ev);
            if (a) logLine(state, root, a.side, 'rise', L(a.name), dmgIcon(ev.s), strikeLabel(ev.s), L(u.name), '', 'heal-t');
            break;
        }
        case 'cd': {   // 칸 하나의 준비 시각이 바뀌었다(재장전 초기화 · 일격 환급 · 정화 쿨 · 버서크 덤 · 2026-11-14 R471) — 그 스킬 칸의 쿨 덮개를 새 시각으로 · 로그 · 팝업 없음
            const u = U(ev.u);
            const s = u?.skills?.find(x => x.id === ev.s);
            if (s) s.readyAt = ev.ready;
            break;
        }
        case 'cdPush': {   // 적의 스킬 쿨이 밀렸다(천둥신의 분노 변형 2 · 2026-11-13 R471) — 아직 안 준비된 칸만 그만큼 늦춘다 · 로그 · 팝업 없음
            const u = U(ev.u);
            for (const s of u?.skills ?? []) if (Number.isFinite(s.readyAt) && s.readyAt > ev.t) s.readyAt += ev.cd;
            break;
        }
        case 'heal': {   // 회복 — 시전자(a)가 대상(d)의 HP 를 올린다. 부호가 반대일 뿐 타격과 같은 자리에 뜬다
            const a = U(ev.a), d = U(ev.d);
            if (d) { d.hp = ev.dhp; popup(state, d, `+${ev.amt}`, 'heal'); refreshUnit(state, d); }
            fxHeal(state, d, ev);   // 스킬 회복만 (ADR-0409)
            if (a && d) logLine(state, root, a.side, [a === d ? 'healSelf' : 'heal', ev.amt], L(a.name), dmgIcon(ev.s ?? 'basic'), strikeLabel(ev.s), L(d.name), `+${ev.amt}`, 'heal-t');
            break;
        }
        case 'potion': {   // 물약 — 앞의 찬 칸(`i`)이 비고 그 영웅 HP 가 오른다 (R104 · ADR-0148).
            //   **자동이라 앞에 `skill` 이벤트가 없다** — 회복과 같은 자리 · 같은 색으로 팝업을 띄우고 로그 한 줄을 남긴다
            const u = U(ev.u);
            if (u) { u.hp = ev.dhp; popup(state, u, `+${ev.amt}`, 'heal'); refreshUnit(state, u); }
            // 적이 마신 것(`side: 'enemy'` — 결투의 수비 쪽 · R460 · ADR-1067)은 적 물약 띠가 든다
            const P = ev.side === 'enemy' ? state.enemyPotion : state.potion;
            const slot = P?.slots[ev.i];
            if (slot) slot.full = false;
            // 물약 쿨 — 시뮬이 실은 다음 준비 시각(`ready`)부터 남은 찬 칸이 덮였다가 걷힌다 (R427 · ADR-1034) · 옛 타임라인(키 없음)은 판이 안 선다
            if (P) {
                P.firedAt = ev.t;
                P.readyAt = ev.ready ?? ev.t;
                paintPotion(state, root, ev.i, ev.side === 'enemy' ? 'enemy' : 'party');
            }
            // 대상 칸은 빈다 · 남은 칸 수는 안 적는다 — 아레나의 물약 칸이 든다 (ADR-0189)
            if (u) logLine(state, root, u.side, ['potion', ev.amt], L(u.name), potionIcon(slot?.id), slot ? L(potionInfo(slot.id)?.name ?? '') : '', '', `+${ev.amt}`, 'heal-t');
            break;
        }
        case 'regen': {   // HP 재생 · 처치 시 체력 회복(R299) — 조용히 오른다(팝업 없음). 재생은 정수 1 이상 쌓인 틱에만 온다
            const u = U(ev.u);
            if (u) { u.hp = ev.dhp; refreshUnit(state, u); }
            break;
        }
        case 'bar': {     // 보호막 합이 바뀌었다(조각이 서거나 시간이 다 됐다 · R517 · ADR-1217) — 파랑만 고친다 · 팝업 · 로그 없음
            const u = U(ev.u);
            if (u) { setShield(u, ev.amt); refreshUnit(state, u); }
            break;
        }
        case 'pay': {     // HP 소모 — 스킬을 쓰며 낸 HP(차지 · R355). 피해가 아니라 작고 흐린 숫자만 · 로그 · 피격 반응은 없다 (ADR-0781)
            const u = U(ev.u);
            if (u) { u.hp = ev.dhp; popup(state, u, `-${ev.amt}`, 'pay'); refreshUnit(state, u); }
            break;
        }
        case 'effects': {
            const u = U(ev.u);
            if (!u) break;
            u.effects = new Map(u.effects);
            for (const id of ev.remove ?? []) u.effects.delete(id);
            for (const b of ev.put ?? []) u.effects.set(b.id, b);
            refreshUnit(state, u);
            break;
        }
        case 'buff': {   // 창 적용 · 갱신. 배리어면 총량(amt)도, 최대 HP 를 민 창이면 새 최대치(hpMax·dhp)도 온다
            const u = U(ev.u);
            if (!u) break;
            // 상태이상은 칩을 `k`(이름)로 든다 — 한 유닛에 상태이상 하나 = 칩 하나 (R178 · ADR-0405)
            u.buffs?.set(ev.k ?? ev.s, { until: ev.until, stat: ev.stat, v: ev.v, s: ev.s, k: ev.k ?? null, cut: ev.cut ?? 0 });
            // 변신 창이 늘어났다(골드 피버 · `ext` · R380 · ADR-0944) — 칩의 남은 시간만 · 이펙트 · 로그 없음
            if (ev.ext) { refreshUnit(state, u); break; }
            // 파리 떼가 섰다(스웜 · `fly` · R380) — 마리마다 HP · 막대의 한 칸 = 연 순간의 한 마리
            if (ev.fly) { u.fly = ev.fly.slice(); u.flyMax = Math.max(1, ...ev.fly); }
            // 진형 붕괴(쇼크웨이브 · R424) — 시뮬이 실은 랭크로 칸이 줄을 바꿔 선다(세로 자리는 `data-rank` 를 CSS 가 · SCREEN_DESIGN §4-2 「진형 붕괴」)
            if (ev.rank !== undefined) setRank(u, ev.rank);
            // 스턴 — 경직과 같은 창으로 행동 게이지를 세우고(겹치면 늦은 끝) 아직 안 준비된 칸의 쿨을 시뮬이 민 만큼(`cd`) 민다. 계산이 아니라 실려 온 값이다
            if (ev.k === 'stun') {
                u.stalls = u.stalls ?? [];
                const w = u.stalls[u.stalls.length - 1];
                if (w && !w.hold && ev.t < w.to) w.to = Math.max(w.to, ev.until);
                else u.stalls.push({ from: ev.t, to: ev.until });
                if (ev.cd > 0) for (const s of u.skills ?? []) if ((s.readyAt ?? 0) > ev.t) s.readyAt += ev.cd;
            }
            // 최대 HP 를 민 창 — 시뮬이 민 값을 그대로 받는다. 재생기는 계산하지 않는다 (INTERFACE §6 · 부채 #50)
            if (ev.hpMax !== undefined) { u.hpMax = ev.hpMax; u.hp = ev.dhp; }
            // 방어막 — 건 뒤의 조각 합(`bar`)을 받는다 · 다른 출처의 보호막은 그 합에 이미 들었다 (ADR-1027 · ADR-1217)
            if (ev.stat === 'barrier_pct') setShield(u, ev.bar ?? ev.amt);
            refreshUnit(state, u);
            fxBuff(state, u, ev);   // 좋은 창 · 나쁜 창 · 방벽 — 스킬만 · 오오라 없음 (ADR-0409)
            // 팝업은 띄우지 않는다 — 시전은 `skill` 이벤트가 이미 알렸고, 파티 창이면 대상마다 같은 이름이 세 번 뜬다.
            // 「지금 걸려 있다」는 상태라 카드 테두리가 든다 (SCREEN_DESIGN §4-2)
            // 오오라(`until: null`)는 로그에 안 적는다 — 전투 시작 · 적의 라운드마다 받는 유닛 수만큼 같은 줄이 쌓인다. 뱃지가 든다 (R98 · ADR-0127)
            // 배리어인지는 `stat` 으로 가른다 [2026-09-21 · 부채 #50 곁가지] — `amt` 는 최대 HP 창(`hp_max_pct`)도 실어서
            //   `amt != null` 로 가르면 배틀오더스가 「방벽 21」로 찍혔다
            if (ev.until !== null) logLine(state, root, u.side, ev.stat === 'barrier_pct' ? ['barrier', ev.amt] : ev.k ? 'ail' : 'buff',
                L(u.name), ev.s ? dmgIcon(ev.s) : '', ev.k ? t(`bt.ail.${ev.k}`) : strikeLabel(ev.s), '',
                ev.stat === 'barrier_pct' ? t('log.v.barrier', { amt: ev.amt }) : t('log.v.up'));
            break;
        }
        // 장 보스 고유 넷 (R380 · ADR-0944) — 시뮬이 실어 온 값만 그린다 · 늪은 칩뿐이라 여기 없다(`buff` · ADR-1258)
        case 'fly': {   // 파리 HP — 마리마다 · 본체 HP 막대는 창 동안 그대로다
            const u = U(ev.u);
            if (!u) break;
            u.fly = ev.hp.slice();
            refreshUnit(state, u);
            break;
        }
        case 'swarmEnd': {   // 뭉쳤다 — 파리 막대가 걷히고 본체 HP 가 실려 온 값이 된다 · 로그 한 줄
            const u = U(ev.u);
            if (!u) break;
            u.fly = null;
            u.hp = ev.dhp;
            refreshUnit(state, u);
            logLine(state, root, u.side, 'regroup', L(u.name), dmgIcon('mon_swarm'), strikeLabel('mon_swarm'), '', ev.dhp);
            break;
        }
        case 'stat': {   // 지금 값 (R305 · ADR-0707) — 달라진 세부 옵션 줄만 온다. 쌓아 두고 그 유닛의 툴팁이 떠 있으면 세부 옵션 열을 다시 짓는다 · 로그 · 팝업 없음
            const u = U(ev.u);
            if (!u) break;
            u.live = { ...u.live, ...ev.v };
            refreshTip(u.node);
            break;
        }
        case 'buffEnd': {
            const u = U(ev.u);
            if (!u) break;
            const aura = u.buffs?.get(ev.k ?? ev.s)?.until === null;   // 오오라 창이 닫힐 때도 로그를 안 쓴다 (R98)
            u.buffs?.delete(ev.k ?? ev.s);   // 상태이상은 `k` 로 든 칩 (R178)
            // 방어막은 여기서 안 걷는다 — 보호막 조각이 끝나면 시뮬이 `bar` 로 남은 합을 싣는다 (ADR-1217)
            if (ev.rank !== undefined) setRank(u, ev.rank);   // 진형 붕괴가 풀렸다 — 원래 줄로 (R424)
            // 최대 HP 를 밀던 창이 닫혔다 — 줄어든 최대치와 **잘린** 현재 HP 를 그대로 받는다 (INTERFACE §6 · 부채 #50)
            if (ev.hpMax !== undefined) { u.hpMax = ev.hpMax; u.hp = ev.dhp; }
            refreshUnit(state, u);
            if (!aura) logLine(state, root, u.side, ev.k ? 'ailEnd' : 'buffEnd', L(u.name), ev.s ? dmgIcon(ev.s) : '', ev.k ? t(`bt.ail.${ev.k}`) : strikeLabel(ev.s), '', t('log.v.ended'));
            break;
        }
        case 'tactic': {   // 작전 카드가 일했다 [2026-11-26 · R586 · INTERFACE §2-6 「작전 카드 규칙」 · SCREEN_DESIGN §4-2 · ADR-1385]
            //   카드마다 로그 한 줄 · 나눠 받기(방패벽 · 친위대)는 받은 유닛의 HP · 팝업 · 거짓 후퇴는 칸의 자리 · 기사 돌격은 당긴 파티 전열의 게이지 ·
            //   트로이 목마 · 기사 돌격이 세운 후열은 그 끝까지 게이지가 선다(경직 칩 없음 — `hold`) · 치중대는 뒤따르는 `heal` 이 줄을 쓴다.
            //   값은 실려 온 그대로(계산하지 않는다) · 모르는 카드 · 빠진 필드는 조용히 지나간다
            const rule = SYS.tactic?.cardById?.(ev.card)?.rule ?? ev.card;
            const name = t(`tc.name.${ev.card}`), ico = tacticImg(ev.card), side = ev.side === 'enemy' ? 'enemy' : 'party';
            const hold = keys => { for (const k of keys ?? []) { const u = U(k); if (!u) continue; (u.stalls ??= []).push({ from: ev.t, to: ev.until, hold: true }); refreshUnit(state, u); } };
            const a = U(ev.a), d = U(ev.d);
            for (const [key, shift] of Object.entries(ev.pull ?? {})) {
                const u = U(key);
                if (u?.side === 'party') { u.lastAct -= shift; refreshUnit(state, u); }
            }
            if (rule === 'giant') {
                const u = U(ev.u);
                if (u) {
                    Object.assign(u, { hp: ev.dhp, hpMax: ev.hpMax, stats: ev.stats, period: ev.period });
                    refreshUnit(state, u);
                }
                if (ev.active) logLine(state, root, side, 'tacRound', name, ico, name, '', t('log.v.up'));
            } else if (rule === 'last_stand' && ev.u) {
                const unit = U(ev.u);
                if (unit) {
                    unit.hp = ev.dhp;
                    refreshUnit(state, unit);
                    logLine(state, root, side, 'tacRound', L(unit.name), ico, name, '', '');
                }
            } else if ((rule === 'crane_wing' && !ev.from) || ['unity', 'guardian', 'dying_curse', 'desperate_charge', 'open_order', 'iron_line', 'last_stand', 'pursuit',
                'hammer_anvil', 'field_medics', 'vanguard_barrier', 'aimed_fire', 'focused_fire', 'volley', 'rapid_deployment'].includes(rule)) {
                logLine(state, root, side, 'tacRound', name, ico, name, '', t('log.v.up'));
            } else if (rule === 'duel' || rule === 'wedge') {
                if (a && d) logLine(state, root, side, rule === 'duel' ? 'tacAim' : 'tacMark', L(a.name), ico, name, L(d.name), t(rule === 'duel' ? 'log.v.tacAim' : 'log.v.tacMark'));
            } else if (rule === 'trojan' || rule === 'charge' || rule === 'turtle') {
                // 기사 돌격 — 당긴 몫만큼 게이지 시작을 앞당긴다 · 파티만(적은 `round` 의 `fillAt` 에 이미 들었다)
                if (rule !== 'turtle') hold(ev.units);
                logLine(state, root, side, 'tacRound', name, ico, name, '', t('log.v.up'));
            } else if (rule === 'shieldwall' || rule === 'guard' || rule === 'mutual_cover' || rule === 'crane_wing') {
                // 나눠 받은 몫 — 받은 유닛 HP · 배리어 · 피해 팝업. 누적 판엔 안 더한다(맞은 유닛의 `hit` 이 나누기 전 합을 이미 실었다)
                const from = U(ev.from);
                if (d) {
                    if (ev.dhp !== undefined) d.hp = ev.dhp;
                    if (ev.bar !== undefined) setShield(d, ev.bar);
                    popup(state, d, `-${ev.dmg}`, dmgPop(ev.ty));
                    refreshUnit(state, d);
                    if (rule === 'crane_wing' && a) addDmg(state, a, d, ev.s, dealtOf(ev), ev.ty);
                    logLine(state, root, side, 'tacShare', L(d.name), ico, name, from ? L(from.name) : '', ev.dmg, ev.ty ? `dt-${ev.ty}` : '');
                }
            } else if (rule === 'retreat') {
                // 자리 바꿈 — 실린 랭크로 칸의 줄만(진형 붕괴와 같은 손) · 되돌림(`back`)은 로그 없이 자리만
                for (const [k, r] of Object.entries(ev.rank ?? {})) { const u = U(k); if (u) { setRank(u, r); refreshUnit(state, u); } }
                const u = U(ev.u), w = U(ev.w);
                if (!ev.back && u && w) logLine(state, root, side, 'tacSwap', L(u.name), ico, name, L(w.name), t('log.v.tacSwap'));
            } else if (rule === 'poison_arrow' || rule === 'fire_arrow') {
                if (a && d && ev.el) logLine(state, root, side, 'tacConv', L(a.name), ico, name, L(d.name), t(`st.atkType.${ev.el}`), `dt-${ev.el}`);
            }
            break;
        }
        // ~~`card`(도감 카드 팝업 · 로그)~~ 는 2026-09-14 삭제 — 카드는 라운드를 이기면 조용히 들어온다 (R89 · 사용자 지시)
        case 'refit': {   // 갈아입었다 — 라운드 경계 또는 **라운드 도중**(원정 중 교체 · R89 · R130) — 최대 HP · 스킬 칸 · 표시값을 새로 받는다. 남은 스킬은 쿨 표시를 잇는다
            const u = U(ev.u);
            if (!u) break;
            const had = u.skills ?? [];
            setPartyRunEffects(state.party, opts);
            Object.assign(u, { hp: ev.dhp, hpMax: ev.hpMax, period: ev.period, atkMin: ev.atkMin, atkMax: ev.atkMax, matkMin: ev.matkMin, matkMax: ev.matkMax, atkType: ev.atkType, noBasic: ev.noBasic, charges: ev.ch ?? u.charges, stats: ev.stats ?? null });
            // 오오라 칸(준비 `0` · `null`)은 갈아입기로 켜짐 · 꺼짐이 바뀔 수 있어 옛 칸을 잇지 않고 새로 받는다 (R98).
            //   잇는 것은 **같은 자리의 같은 스킬**뿐이다 — 같은 스킬이 고유 · 무기 두 칸에 앉아도 칸마다 제 쿨 표시를 지킨다 (R130 · 시뮬의 칸마다 쿨과 같은 규칙)
            u.skills = (ev.actives ?? []).map((id, i) => {
                const r = ev.ready?.[i];
                // 꺼져 있던 칸(무기가 안 맞는 직업 스킬 — 준비 시각 무한 · R187)은 잇지 않는다 — 다시 켜지면 새 준비 시각으로 받는다
                const old = had[i]?.id === id && had[i].readyAt !== Infinity ? had[i] : null;
                // 칸 레벨은 이은 칸도 새로 받는다 — 잇는 것은 쿨 표시뿐이다 (장비의 특정 스킬 +n 이 바뀐 갈아입기 · R302)
                const lv = slotLv(ev.up, i);
                return (r !== 0 && r !== null && old && Object.assign(old, lv)) || { ...skillInfo(id), ...lv, readyAt: slotReady(r, ev.t), firedAt: ev.t };
            });
            renderUnits(state, root);
            levelCheck(state, root);   // 경계의 갈아입기 = 레벨이 오른 영웅(체력 가득 · R182) — 도중 갈아입기면 레벨이 그대로라 아무 일 없다 (ADR-0435)
            break;
        }
        case 'end': {
            state.ended = true;
            if (state.lesson) { state.lesson.step = 'done'; state.lesson.held = null; paintLesson(state); }   // 못 본 장면은 다음 런에 안 이어 간다 (ADR-1453)
            clearInterval(state.timer);
            levelCheck(state, root);   // 마지막 라운드의 레벨업 — 런이 닫혀 `refit` 이 없다 (ADR-0435)
            // 결투는 스테이지가 아니다 — 끝 줄은 결과 띠의 판정 그대로(승리 · 패배 · 무승부) [2026-10-15 · PLAN_user_review 2-5] · 무한의 탑 단판도 같다(ADR-1294)
            const arena = duelMode(opts.result);
            logWide(state, root, t(arena ? (opts.result.reason === 'timeout' ? 'ar.draw' : ev.won ? 'bt.won' : 'bt.lost')
                : ev.won ? 'log.end.win' : 'log.end.lose'));
            showResult(state, root, opts, ev.won);
            // 재생이 끝에 닿았다고 앱에 알린다 — 상단 세그먼트의 관전 칸이 「전투 종료」로 바뀐다 (ADR-0147).
            //   되감아 선 끝(재개 mount)은 알리지 않는다 — 앱은 넘긴 재생 위치로 이미 안다
            if (!state.catchUp) opts.onOver?.();
            break;
        }
    }
}

/** 결투 단판인가 — 결투장 · 시련의 탑(`arena`) · 무한의 탑(`endless` · ADR-1294) · 시간이 다 되면 무승부로 읽는다 */
const duelMode = result => result?.mode === 'arena' || result?.mode === 'endless';

/** 재생이 끝나면 아레나 위에 결과 띠 — 판정 · 다음 런 세기 · [리포트 보기] [2026-09-29 · SCREEN_DESIGN §4-2 · ADR-0430].
 *  원정은 멈추지 않는다 — 다음 런이 있으면(`opts.upNext`) **언제나** 세고 끝나면 앱이 보낸다. 세기는 **다음 런의 칸**을 적는다:
 *  갈 칸이 바뀌면 「n초 뒤 다음 칸 — 이름」 · 같은 칸이면 「n초 뒤 다시 — 이름」. 답이 없으면(철수 · 끊김 뒤) 안 센다.
 *  ~~[다음 스테이지](ADR-0141) · [다시 도전](ADR-0138 · ADR-0212)~~ 은 같은 날 걷었다 — 이어 가기가 그 일을 한다 */
function showResult(state, root, opts, won) {
    const box = root.querySelector('.battle-result');
    // 어디로 · 언제는 앱이 답한다(`game.nextRepeat`) — 재생기는 정하지 않는다
    const nx = opts.upNext?.() ?? null;
    // 막 이긴 칸 뒤의 신단은 적 진영에 카드로 선다 — 띠에는 진 칸을 다시 돌며 이어받는 「신단 유지」만 (ADR-0449)
    //   마지막 몬스터가 쓰러지는 모습(흐려짐 .3s 뒤 .45s)이 끝난 다음에 바꿔 세운다 · 되감아 선 끝은 곧바로
    if (won && nx?.shrine?.fresh) {
        const show = () => { state.shrineCard = nx.shrine.id; renderUnits(state, root); };
        if (state.catchUp) show(); else state.timeouts.push(setTimeout(show, 800));
    }
    // 이겨서 끝난 챕터보스 칸 — 보스가 돌아올 때까지 쓰러진 보스 카드의 초상이 무덤 명패다(신단 카드와 같은 박자 뒤) (ADR-0590).
    //   돌아오는 시각은 앱이 답한다(`game.bossRespawnAt`) — 다음 런이 다른 칸으로 가도 이 보스는 죽어 있다
    const graveAt = won ? opts.graveAt?.() ?? null : null;
    if (graveAt != null && graveAt > opts.now()) {
        const show = () => { state.grave = graveAt; renderUnits(state, root); };
        if (state.catchUp) show(); else state.timeouts.push(setTimeout(show, 800));
    }
    // 다음 칸의 챕터보스가 죽어 있다 — 세기 글이 「보스 재등장까지」이고 [건너뛰기]가 안 선다(출발은 보스가 돌아오는 시각 · ADR-0590)
    const waiting = !!nx && (nx.respawn ?? -Infinity) > opts.now();
    // 챕터보스에게 졌다 — 다음 런이 앞 칸이다(`game.nextRepeat`) · 세기 글은 「앞 칸으로」 · 버튼은 [재도전]이 아니다 (ADR-0698 일부 대체)
    const back = !won && !!nx && nx.stageId !== opts.stageId;
    box.innerHTML = `
        <span class="${won ? 'up' : 'down'} verdict">${t(duelMode(opts.result) && opts.result.reason === 'timeout' ? 'ar.draw' : won ? 'bt.won' : 'bt.lost')}</span>
        ${nx ? `<span class="muted b-next"></span>` : ''}
        ${nx?.shrine && !nx.shrine.fresh ? `<span class="b-shrine">${shrineChip(nx.shrine.id)}<span class="muted">${t('bt.shrineKeep')} — ${shrineFxText(nx.shrine.id)}</span></span>` : ''}
        ${nx && !waiting && !opts.noSkip ? `<button class="btn sm b-go">${t(won || back ? 'bt.skipWait' : 'bt.skipRetry')}</button>` : ''}
        <button class="btn primary sm b-report">${t(opts.resultLabel ?? 'bt.toReport')}</button>`;
    box.classList.add('show');
    // 리포트로 간다 — 세기는 **안 끊는다**(멈추는 길은 철수 · 게임 끄기뿐이다). 걷힌 세기는 앱 시계가 잇는다
    box.querySelector('.b-report').onclick = () => opts.onEnd(false);
    // 건너뛰기 — 세기를 걷고 다음 런이 **지금** 나간다. 갈 칸 · 편성 · 신단은 같은 답이고 출발 시각만 앱이 지금으로 바꾼다 (SCREEN_DESIGN §4-2 · ADR-0453)
    //   진 런이고 다음 런이 같은 칸이면 글자가 「재도전」이다(`game.nextRepeat`) · 같은 버튼 · 같은 동작 (ADR-0698)
    const go = box.querySelector('.b-go');
    if (go) go.onclick = () => opts.onEnd(true, true);
    if (nx) {
        state.auto = true;       // 세는 중 — 여기서 걷히면(탭 이동 · 숨김 · 부대 바꿔 보기 · 리포트 보기) 앱 시계가 이어서 세운다 (ADR-0102)
        // 세는 초 = 다음 런이 나가는 시각까지 남은 초 — 그 시각(끝난 순간 + [balance.csv:repeat_restart_sec])은 앱이 준다(`game.nextRepeat` · ADR-0300).
        //   끝난 뒤에 관전을 다시 열었으면 이미 흐른 만큼 덜 센다 — 출발 시각은 세기가 아니라 그 답이 정한다
        const next = D.stages[nx.stageId];
        // 바퀴를 넘는 다음 런 — 단이 바뀌면 칸 이름 앞에 그 단 이름이 선다 · 같은 단이면 안 붙인다 (SCREEN_DESIGN §4-2 「결과 띠」 · ADR-0779)
        const climb = opts.difficulty != null && nx.difficulty != null && nx.difficulty !== opts.difficulty && D.difficulties[nx.difficulty];
        const key = waiting ? 'bt.respawnWait' : back ? 'bt.backCell' : nx.stageId === opts.stageId && !climb ? 'bt.again' : 'bt.nextCell';
        const name = next ? `${climb ? `${L(climb.name)} ` : ''}Ch${next.chapter}-${next.stage_num} ${L(stageName(next))}` : '';
        let left = Math.max(0, Math.ceil((nx.at - opts.now()) / 1000)), beat = opts.now();
        const tick = () => {
            // 멈췄다 깨어났으면 다음 런을 세우지 않는다 — 꺼져 있던 것이다. 마무리는 앱 시계가 한다 (ADR-0102)
            const at = opts.now();
            if (at - beat > opts.frozenMs) return;
            beat = at;
            box.querySelector('.b-next').textContent = t(key, { s: left, name });
            // 무덤 명패의 남은 시간 — 글자만 간다(카드를 다시 짓지 않는다 · ADR-0590)
            if (state.grave != null) for (const g of root.querySelectorAll('.grave-plaque .grave-left')) g.textContent = graveLeftText(state.grave - at);
            if (left <= 0) { opts.onEnd(true); return; }
            left -= 1;
            state.timeouts.push(setTimeout(tick, 1000));
        };
        tick();
    }
}

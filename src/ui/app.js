/**
 * 화면 렌더러 — DOM만 그린다. 규칙은 game_logic/ 에 있다.
 *
 * 2026-08-25 — 목업에서 **실동작**으로. 이 파일은 상태(G)를 읽고 시스템(SYS)을 부르고 저장(save)할 뿐,
 * 수치를 계산하거나 난수를 굴리지 않는다. 시계(Date.now)는 여기서만 읽어 로직에 `now` 로 넘긴다.
 *
 * i18n 규약 (2026-08-23): **이 파일에 한국어 리터럴을 쓰지 않는다** (주석 제외).
 *   UI 문구 → i18n.js 의 t(key) / 데이터 문자열 → mock.js 의 {ko, en} 쌍을 L() 로 푼다.
 *
 * 화면 흐름: 시작(새 게임 → 프롤로그 5씬 / 이어하기) → 원정(편성 → 관전 → 리포트) ⇄ 캐릭터(+스킬 창) / 강화 / 선술집 / 상점 / 자원 / 탐험 / 연구 / 도감 / 도움말
 *   전투 파티는 한 팀만 운용하므로 원정 탭 하나가 세 상태를 갖는다. 탭 목록·순서의 근거는 TABS 위 주석 (SCREEN_DESIGN §1).
 *
 * 2026-08-26 — **인게임 패널에는 설명 문장을 두지 않는다** (사용자 지시). 숫자·상태·오류·버튼·툴팁만 남기고
 *   규칙 문구는 전부 도움말 탭(renderHelp)으로 옮겼다. 새 안내 문장을 패널에 붙이려면 도움말에 넣는다.
 *
 * 2026-08-27 — **영웅 초상은 네모 박스** (heroFace). 관전 유닛 카드와 같은 규격 · 같은 그림(M.heroFace — 이름이 고른다, 2026-08-30).
 *   영웅의 생김새는 어디서나 같다. 원형(.face)은 몬스터 얼굴 전용으로 남는다 (SCREEN_DESIGN §5).
 *   영웅 띠 카드(heroStrip)는 초상이 카드 전체를 채우고, 글자는 위칸(상태 태그 · 이름) 하나로 초상 위에 얹는다.
 *   캐릭터 탭 4칸은 같은 폭·높이 — 장비 / 기본 옵션(+현재 스킬 정사각 카드) / 세부 옵션 1 / 세부 옵션 2.
 *   옛 핵심 전투치 4 줄은 세부 옵션이 흡수했다 (감쇠율은 물리 방어 행에 병기, SCREEN_DESIGN §6).
 *
 * 2026-09-01 — **세부 옵션의 행 순서는 `combat_stat.csv:sheet_order` 가 정한다** (사용자 지시, SCREEN_DESIGN §6).
 *   카테고리 묶음 순으로 그리던 옛 규칙(`M.COMBAT_CATS` flatMap)은 폐기했고 그 사전도 지웠다 — 카테고리 제목을
 *   안 그리는 화면에서 **순서가 유일한 구조 신호**인데 그 순서가 암묵값(CSV 행 순서)이었다.
 *   머리 4줄(물리 · 마법 데미지 · 행동 주기 · 최대 HP)이 대표값이고, 칸은 「방어 무시」 앞에서 갈린다(2026-09-22 · ADR-0294).
 *
 * 2026-08-27 — **원정 편성은 「어디를 갈지 먼저」** (사용자 지시, SCREEN_DESIGN §4-1). 행 클릭은 「지역 선택」이고,
 *   출발 버튼은 스테이지 행이 아니라 그 뒤에 열리는 편성 화면이 든다. **누를 때만** 뜬다 — 자동으로 열지 않는다.
 *
 * 2026-09-10 — **편성은 창이 됐다** (사용자 지시, SCREEN_DESIGN §4-1 · ADR-0084). 접이식 전진 패널(formPanel)이
 *   **탭 위에 겹쳐 뜨는 출정 창**(MODALS.depart · departHead/departBody)으로 옮겨 갔다. 속은 이름 붙은 칸 넷 —
 *   **캐릭터 선택**(영웅 띠가 창 안으로 들어왔다) · 적 구성 · 진형 · 출정 방식. 닫는 길은 창 공통 셋(X · 바깥 · Esc).
 *   같은 날 **탭 최상단의 띠를 걷었다**(ADR-0085) — 원정에서 로스터가 서는 자리는 창 안 하나이고, 탭은 스테이지 목록만 든다.
 *
 * 2026-09-03 — **프롤로그**(renderPrologue · SCREEN_DESIGN §3-1). 2026-11-26 부터 새 게임은 씬 1~3 → 시작 파티 고르기 → 씬 4~5 → 원정 탭이다(ADR-1389).
 *   세이브는 고르기를 확정할 때 쓰인다(startGame 이 newGame → save 를 끝낸 뒤 화면을 씬 4 로 둔다) — 씬 4~5 를 읽다 닫아도 이어하기로 돌아온다.
 *   본문은 한국어만 있다(사용자 지시) — i18n 의 pro.* 참조. 개발용 경로는 ?dev=prologue 이고 나머지 dev 경로는 프롤로그를 건너뛴다.
 *
 * 2026-09-09 — **진형이 실물이 됐다** (formPanel 안 .fm-box · SCREEN_DESIGN §4-1 · 부채 #37 해소).
 *   ~~⚠ 목업 · 값은 화면 상태(state.expForm)에만 산다~~ **폐기** — 자리는 **세이브 값**(편성마다의 진형 · `G.presets[].formation` · R122)이고
 *   **전투가 그것을 읽는다**: 「앞에 있는 유닛부터 때린다」의 「앞」이 이 자리다 (battle_design §3-1).
 *   정원·템플릿은 `formation_template.csv`, 규칙은 `game.formationState`/`setFormation`/`placeFormation` 이 든다.
 *   동사는 그대로 갈린다: **클릭은 소속**(로스터 띠 = 파티 넣고 빼기) · **드래그는 자리**(칩).
 *
 * 2026-10-16 — **플레이 기록** (SCREEN_DESIGN §2-1 · ADR-0633) — Google 로그인을 걷었다. 로컬 저장(save)은 그대로 · 다른 탭이 쓰면 멈춤 창(freeze).
 *   배포 주소에서만 익명 계정으로 진행 요약 + 세이브 사본을 모아서 한 방향으로 올린다(trackPush) — 받는 길은 없다.
 *   Firebase 는 cloud.js 만 만진다. 개발용 경로 ?dev=frozen (멈춤 창)
 *
 * 개발용 URL: ?dev=prologue (프롤로그 첫 씬) / ?dev=newgame (현재 후보로 즉시 시작) / ?dev=battle (첫 스테이지 1회 즉시 정산 → 리포트 · &runs=n 이면 n번 연달아 = 런 목록이 쌓인 상태 · &live=1 이면 그 위에 원정을 하나 더 띄운 채) / ?dev=play (첫 스테이지 관전 재생 · &bt=log|dmg 면 그 판을 고른 채(보이는 것은 나눔 배치뿐) · &lay=split 이면 옛 나눔 배치 · &rep=1 이면 반복 원정을 켠 채 · &logf=party|enemy 면 로그를 그 주체로 거른 채 · &dmgf=taken 이면 누적 판을 받은 피해로 고른 채) / ?tab=character 등 (탭 바로 열기) / ?dev=offline (반복 켠 채 껐다 켠 상황 — 원정이 멈춘 채 선다) / ?dev=form (출정 창이 열린 상태 · &open=0 이면 창을 닫은 목록) / ?dev=tactics (연구 탭 — 전술 칸이 전부 열린 상태) / ?dev=mats (연구소 대장간 줄이 도는 판 — 등록 창)
 */

import * as M from './mock.js';
import { isMobileLayout, isMobilePreview, mobileViewport, fitMobileViewport, mountMobileShell, mountMobileContent, mountMobileModal, captureMobileFocus, refreshMobileBadges, SCREEN_LAYOUTS, getScreenLayout, setScreenLayout, MOBILE_LOCKED } from './mobile.js';
import { createNotifications } from './notifications.js';
import { createMainMission } from './main_mission.js';
import { MG_SCENES, MG_SPRITES } from './minigame_art.js';
import { t, L, has, isLock, lang, setLang, applyDocumentLang } from './i18n.js';
import { createLanguagePicker } from './language-picker.js';
import { mountBattle, unitPreview, enemyPreviews, shrineChip, LOG_STYLES, logStyle, setLogStyle, gravePlaque, graveLeftText, paceOf, arenaBgImage, tacticEffectText } from './battle.js';
import { paceAt, paceStep } from './pace.js';   // 원정 박자 — 관전 재생기와 같은 걸음으로 안 보는 부대 · 숨긴 탭을 민다(세움 포함 · ADR-0654)
import { bindTipNode, helpMark, headingHelp, hideTip, isTouchInput, isAltHeld, isShiftHeld, heroTipCard, skillTipCard, skillLineHtml, skillCalcLines, skillChipsHtml, skillLevelSteps, needWeaponChip, stagePoint, stageRect, rangeText, attrRowsHtml, sheetRowsHtml, sheetDeltaRows, bindStatTips, sheetPages, codexMonsterTipCard, codexSkillTipCard, monsterSkillIcons, potionTipCard } from './tip.js';
import { D, SYS, loadData, monsterName, monsterFace, monsterSin, stageName, placeName, placeKey, placeCells, stageStory, fillStory, stageBgOf, chapterOf, codexStages, codexSlotMonsters, skillInfo, potionInfo, skillShowsLv, pickJosa } from './data.js';
import { loadSave, writeSave, clearSave, loadTrack, writeTrack, onSaveWrittenElsewhere, loadDevice, loadNotificationDismissed, writeNotificationDismissed, loadQuickSalvage, writeQuickSalvage, loadMissionDim, writeMissionDim, loadMissionSeen, writeMissionSeen } from './storage.js';
import * as CLOUD from './cloud.js';
import { makeRng, deriveSeed } from '../game_logic/rng.js';
import { labFixResist, labRelabel } from './data.js';   // 개발 장치 — 실험실 결투의 측정 스위치 · uid 접두 (§18 · ADR-1070). 걷어내려면 이 줄 · `renderLabDuel` 묶음
// 개발용 색 피커 — 게임 기능이 아니다 (SCREEN_DESIGN §10). 걷어내려면 이 줄과 devpalette.js 를 지운다
import { mountDevPalette } from './devpalette.js';
import { mountFocusCompare } from './devcompare.js';   // 임시 — 공격자 포커스 비교 버튼(⚙ 설정 탭 `연출` 마지막 줄). 걷어내려면 이 줄 · settingsBody 의 호출 · devcompare.js
import { skillFxOn, basicFxOn, hitFxOn, lungeFxOn, setFxOn, SHAKE_LEVELS, shakeLevel, setShakeLevel, previewOf, fxPreview, fxPreload, fxArtStyle, setFxArtStyle, FX_ALPHA_STEPS, fxTransparency, setFxTransparency, skillArtUrl } from './fx.js';   // ⚙ 설정 · 도감 이펙트 세그먼트
import { SKILL_ART, ART_STYLES, artDrawing } from './skill_art.js';
import { mountAdmin, adminOn } from './devadmin.js';   // 개발 장치 — 관리자 모드(고르는 판 · Unlock = 건물로 막힌 것이 열린 척 · SCREEN_DESIGN §10-3). 걷어내려면 이 줄 · 아래 호출 · devadmin.js · data.js 주입
import { saveSlotsTab } from './devsave.js';   // 개발 장치 — ⚙ 판 Save 탭 · 세이브 슬롯 셋(SCREEN_DESIGN §10-4 · ADR-0738). 걷어내려면 이 줄 · mountDevPalette 의 셋째 인자 · devsave.js · storage.js 슬롯 함수
import { startPreload, preloadState } from './preload.js';   // 켜면 기본 화면 그림을 미리 받는다 — 메뉴는 1차(첫 화면 그림)만 막대를 세우고 나머지는 뒤에서 (SCREEN_DESIGN §3 · ADR-1080 · ADR-1097)
import { DEV_HOST } from './env.js';   // 개발 환경인가 — 아니면(배포판) 개발 장치 · 개발용 URL 이 안 선다 (SCREEN_DESIGN §10 머리 · ADR-0751)
import { now as clockNow, resume as clockResume, take as clockTake, sync as clockSync, fetchServerTime } from './clock.js';   // 앱 시계 — 게임 시간 = 서버 시각 · 켜 둔 동안은 단조 시계 (INTERFACE §4 「앱 시계」 · R644 · R645)

/* @include raid */
import { createRaidSession, mountRaid } from './raid.js';
/* @end */

const $ = sel => document.querySelector(sel);
const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
};
// 제목과 보조 정보의 배치는 그대로 두고 제목 글씨 바로 뒤에 공통 도움말을 단다.
const helpHeading = (tag, cls, html, topic, params = {}) => headingHelp(el(tag, cls, html), () => t(`hint.${topic}`, params));
// ~~`bindSectionHelp`~~ — 렌더 뒤 반복 구역 제목에 도움말을 다는 자리였다. 마지막 대상(연구소 고른 지점 이름 `.dp-side-n`)을 걷어 함께 걷었다
//   (2026-11-23 사용자 「상위 카드에 물음표 있잖아」 · ADR-1305) · 도감 묶음 제목(`.ix-title` · ADR-1102 · ADR-1106) · 마스터리 판 제목(`.sk-title` · ADR-1104)도 안 단다

/* ═══════════ 게임 상태 · 저장 ═══════════ */

let G = null;                          // 세이브의 실체. null 이면 시작 화면
const now = clockNow;                  // 시계는 UI 층에서만 읽는다 — 켜 둔 동안 PC 시계를 바꿔도 게임 시간은 실제 흐른 만큼만 (clock.js · R644)
// 다른 탭이 세이브를 썼다 — 이 탭은 저장 · 원정 시계 · 기록 올리기를 멈춘다(멈춤 창 · SCREEN_DESIGN §2-1)
let frozen = false;
// 저장할 때마다 앱 시계가 센 되감기 · 어긋남을 세이브 `clockLog` 에 더한다 (R644 · INTERFACE §4)
function save(at = now()) { if (G && !frozen) { SYS.game.clockNote(G, clockTake()); writeSave(SYS.game.serialize(G, at)); trackClears(); } }
/* 서버 시각 맞추기 [2026-12-04 · R645 · INTERFACE §4 「앱 시계」] — 켤 때 한 번 · 못 받으면 `CLOCK_RETRY_MS` 마다 다시.
   판을 아직 안 열었으면 서버 시각으로 바로 맞추고(뒤로도) · 판을 연 뒤에 받았으면 앞으로만 민다 — 민 몫은 앱 시계 눈금이 큰 공백으로 받아
   꺼져 있던 시간처럼 정산한다(`expTick` → `closeFrozenRun` · 연구소 정산의 꺼진 동안 상한). 못 받은 동안 연 판은 꺼진 시간 0 으로 열린다(`clockResume`) */
const CLOCK_RETRY_MS = 60 * 1000;   // 기기 · 네트워크 사정이라 CSV 가 아니다
async function clockSyncLoop() {
    const r = await fetchServerTime();
    if (!r) { setTimeout(clockSyncLoop, CLOCK_RETRY_MS); return; }
    clockSync(r.serverMs, r.monoAt, !G);
}

// 마지막 온라인 생산까지 반영한 시각이 다음 접속의 기준이다 (ADR-1296).
function saveBeforeLeaving() {
    if (!G || frozen) return;
    const at = now();
    SYS.game.labSettle(G, at);
    save(at);
}

const heroById = uid => G?.heroes.find(h => h.uid === uid);
/* 레벨업 반짝임 [2026-09-29 · SCREEN_DESIGN §4-2 · ADR-0440 · ADR-0463] — 본 레벨(`state.lvSeen`)보다 지금 레벨이 높은가 · 그 영웅 카드를 누르면 지금 레벨을 본 것으로 친다.
   관전을 안 보는 동안(다른 탭 · 숨긴 탭) 오른 레벨도 돌아와 카드가 서면 반짝인다 — 재생기가 아니라 영웅 레벨을 대조하기 때문이다 */
const lvUnseen = h => h.level > (state.lvSeen[h.uid] ?? h.level);
const lvSee = uid => { const h = heroById(uid); if (h) state.lvSeen[uid] = h.level; };
/* 매력 — **수색이 미는 유일한 능력치**다 (base_expedition_design §2-4). 약어는 `hero_attribute.csv` 가 든다 */
const CHA = 'cha';
const chaAbbr = () => D.heroAttributes.find(a => a.id === CHA)?.abbr ?? CHA;
const itemOf = uid => (uid ? G.items[uid] : null) ?? null;
/** 재료 한 행 — 사다리(`game.materialLadder` — 하급 = 연구소 재료 표 · 위 단계 = 합성 표)가 이름 · 줄(`post`) · 단계(`tier`)를 든다 (2026-10-25 · R356 · 2026-10-27 · R359) */
const labMat = id => SYS.game.materialLadder().find(x => x.id === id) ?? null;
/** 재료의 단계 숫자 — 칸 왼쪽 위 로마 숫자(최하급 `I` → 최상급 `V` · 최하급도 단다 · 사다리 밖 재화(골드 등)는 없다 · ADR-0983) */
const TIER_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const matTier = id => { const t = labMat(id)?.tier; return t ? `<span class="mat-tier">${TIER_NUMERALS[t - 1] ?? t}</span>` : ''; };
const wornItems = h => SYS.game.heroItems(G, h);
// 전투 밖의 시트 · 스킬 · 장비 비교는 영웅의 영구 능력치만. 관전은 원정/결투의 전투 능력치를 따로 넘긴다.
const combatOf = h => SYS.game.heroCombat(G, h, []);
const combatWith = (h, item) => SYS.game.heroCombatWith(G, h, item, []);
const cycleOf = h => combatOf(h).action_period;
const xpNext = h => SYS.hero.xpNeeded(h.level);
/* ~~isOut~~ 는 2026-09-08 삭제 — 「출정 아웃」 폐기(GAME_DESIGN §9 09-08). 아웃은 런 안에서만 살고
   런은 출발 순간 통째로 정산되므로, 화면이 그리는 시점에 아웃된 영웅이 존재하지 않는다 */
/* 그 스킬의 **표기 쿨** — 스킬이 가진 값 하나다 (개정 2026-09-08 2차 · SCREEN_DESIGN §4-2).
   ~~실효 쿨(`ceil(쿨 ÷ 주기) × 주기`)~~ 은 폐기 [사용자 지시] — 그건 **주기의 함수**라 공격 속도를 올리면
   쿨 자리의 숫자가 따라 움직였다. 쿨은 주기와 무관하고(`skill_runtime.js` 의 `readyAt` 에 주기가 없다)
   움직인 것은 **다음 차례까지의 대기**였는데, 화면이 그 합을 쿨이라 부르고 있었다.
   **행동 주기를 인자로 안 받는다** — 안 보는 것이 이 개정의 요점이라 넘길 자리 자체를 없앤다 */
const coolSecOf = skillId => SYS.skill.previewOf(SYS.skill.defs[skillId])?.baseSec ?? null;
/* 초 표기 — 7.2 는 그대로, 12.0 은 12 로 (tip.js 와 같은 규칙) */
const secText = v => t('sk.cool', { s: String(Number(Number(v).toFixed(1))) });
/* 액티브 3칸의 출처 — **칸을 정하는 것은 출처다** (skill_design §2). 순서도 이 배열이 정한다 */
const ACTIVE_SOURCES = ['innate', 'book', 'advance'];
/* 그 영웅의 액티브 — 배정은 game_logic(skill.activesFor), 표시(아이콘·설명)는 skillInfo 가 붙인다.
   배정은 인스턴스 `{id, source}` 라 **출처를 화면이 다시 알아내지 않는다** — 「고유」 표시는 source 가 답이다.
   **칸은 출처 자리다** — 책을 안 배운 영웅은 「책」 칸이 비고, 전직 전이면 「전직」 칸이 빈다.
   둘째 칸은 **책으로 배운 스킬**이다(`hero.bookSkill` · 2026-09-29 R179 · ADR-0420 — ~~무기가 담은 스킬~~) */
const activeCells = h => {
    // 낀 장비의 특정 스킬 +n 까지 더한 레벨 — 전투와 같은 숫자다(§2 · ADR-0535 · 2026-10-08)
    const plus = h && G ? SYS.item.skillPlusOf(SYS.game.heroItems(G, h)) : {};
    const list = (h ? SYS.skill.activesFor(h, { skillPlus: plus }) : [])
        // 스킬 레벨 [2026-10-06 · R216 · ADR-0529] — `up`(쌓은 단계)을 실어 설명창 · 줄이 레벨을 얹은 정의를 읽게 하고(`tip.js:defOf`) · `lv` 가 그림 오른쪽 아래 `Lv.n` 이다(`skLvTag` · ADR-0576 · ADR-0701)
        .map(a => ({ ...skillInfo(a.id), ...a, up: a.up ?? 0, lv: 1 + (a.up ?? 0) }));
    return ACTIVE_SOURCES.map(src => list.find(a => a.source === src) ?? null);
};
/* 스킬 그림 오른쪽 아래의 `Lv.n` — `lv` 를 든 스킬 칸에 선다: 영웅(`activeCells` · `arenaUnit`) · 출정 창 적 구성(바탕 레벨 · `foeSeat`)
   [2026-10-21 사용자 지시 · §2 「스킬 그림」 · ADR-0701 · ADR-0705 — ADR-0576 의 글 그대로 · Lv.1 도 찍는다]. 그림 칸이 `position: relative` 여야 한다 · **전직 스킬은 레벨이 없어 안 단다** (2026-11-15 · ADR-1190) */
const skLvTag = s => (skillShowsLv(s) ? `<span class="sk-lv">${t('sk.lvTag', { n: s.lv })}</span>` : '');
/* 빈 칸의 사유 — 왜 비었는지가 칸 안에서 답해져야 한다 (「빈 칸」만 찍으면 고장으로 읽힌다).
   둘째 칸(책)은 **막힘이 사유다** — 도서관 전 · 레벨 미달 · 그 밖은 「안 배움」 (`game.bookState` 가 판정한다 · ADR-0420) */
/** 빈 칸의 사유 글 + 잠겼나 — 스킬 창 빈 줄은 잠겼으면 그림 칸에 자물쇠 · 글은 이름 자리(ADR-1126) · `emptySlotText` 가 글만 쓴다 */
const emptySlotInfo = (i, h = null) => {
    // 전직 칸 — 전직 전 = 잠김 · 「Lv.30이 되면 도서관에서 전직이 가능합니다」(레벨이 넘었으면 짧게) · 전직했는데 안 배웠으면 「배운 전직 스킬 없음」
    //   (2026-11-14 사용자 지시 · ADR-1122 — 옛 「전직 전」은 전직 후 안 배운 영웅에게도 섰다)
    if (ACTIVE_SOURCES[i] === 'advance' && h) {
        if (h.advance) return { text: t('sk.emptyAdvanceSkill'), lock: false };
        const lv = D.balance.advance_unlock_level;
        return { text: (h.level ?? 0) >= lv ? t('sk.advLockReady') : t('sk.advLock', { lv }), lock: true };
    }
    if (i !== 1) return { text: t(['sk.emptySlot', 'sk.emptyBook', 'sk.emptyAdvance'][i] ?? 'sk.emptySlot'), lock: false };
    const bs = h && G ? SYS.game.bookState(G, h.uid) : null;
    const err = bs?.hero?.err;
    // 막힘은 잠김 — 「도서관 건설」 · 「Lv.10 달성」 (§13-1 · ADR-0699)
    const why = err === 'unbuilt' ? needText('skillbook') : err === 'level' ? t('bk.err.level', { n: bs.need.need }) : null;
    return why === null ? { text: t('sk.emptyBook'), lock: false } : { text: why, lock: true };
};
/** 빈 칸 사유 한 줄 — `html` 이면 잠긴 사유 앞에 자물쇠(`title` 은 글만) */
const emptySlotText = (i, h = null, html = false) => {
    const { text, lock } = emptySlotInfo(i, h);
    return html && lock ? lockLine(text) : text;
};
/** 자물쇠만 선 빈 칸(편성 진형 칸 `lockEmpty` — 잠긴 칸 아님)의 툴팁 한 줄 — 막혔으면 그 사유(「도서관 건설」) · 아니면 배우는 곳(`sk.learnAt.*`) (§15 · ADR-1181) */
const emptySlotWhere = (i, h) => {
    const e = emptySlotInfo(i, h), src = ACTIVE_SOURCES[i];
    return e.lock || src === 'innate' ? e.text : t(`sk.learnAt.${src}`);
};
/* 빈 칸이 **잠겼나** [2026-09-29 사용자 지시 · ADR-0425] — 책 칸 = 영웅 레벨이 배울 문턱 전(`bookState.need` · 관리자 모드도 같다) ·
   전직 칸 = 전직 전(비어 있으면 곧 전직 전이다 — 전직 스킬을 안 고른 전직 영웅도 비지만 그건 잠김이 아니다: `h.advance`) */
const slotLocked = (i, h) => {
    if (!h || !G) return false;
    if (ACTIVE_SOURCES[i] === 'book') { const n = SYS.game.bookState(G, h.uid).need; return n.have < n.need; }
    if (ACTIVE_SOURCES[i] === 'advance') return !h.advance;
    return false;
};
/* 잠긴 칸이 열리는 레벨 — 책 = `skillbook_learn_level` · 전직 = `advance_unlock_level` (툴팁 한 줄 · ADR-0427) */
const slotLockLevel = i => (ACTIVE_SOURCES[i] === 'book' ? D.balance.skillbook_learn_level : D.balance.advance_unlock_level);
/* 칸 이름 = 출처 이름. 「고유」는 이미 쓰던 키를 그대로 재사용한다 */
const sourceName = i => t(i === 0 ? 'sk.innate' : `sk.src.${ACTIVE_SOURCES[i]}`);

const sinColor = id => M.SINS[id]?.color ?? 'var(--text-muted)';
const sinName = id => L(M.SINS[id]) || id;
/** 옵션 줄의 출처 태그 (SCREEN_DESIGN §6 · ADR-0100) — `fixed` · 죄종 id(그 죄종 색) · 그 밖은 랜덤(출처 없는 옛 접사 포함) */
const srcTag = src => src === 'fixed' ? `<i class="tip-src">${t('tip.src.fixed')}</i>`
    : src === 'enchant' ? `<i class="tip-src ench">${t('tip.src.enchant')}</i>`   // 인챈트 줄 (ADR-1293 · R553)
    : M.SINS[src] ? `<i class="tip-src sin" style="color:${sinColor(src)}">${sinName(src)}</i>`
        : `<i class="tip-src">${t('tip.src.random')}</i>`;
/** 「(미적용)」 표지 — 전투가 아직 안 읽는 옵션 줄 끝 (SCREEN_DESIGN §6 · ADR-0213) */
const inertTag = () => ` <i class="tip-inert">${t('tip.inert')}</i>`;
/** Shift 범위 — 옵션 줄 끝의 `(최소~최대)` (SCREEN_DESIGN §6 · ADR-0617). 값은 `item.optionRange` 가 낸다 · 행을 못 찾는 줄(옛 옵션)은 빈 문자열 */
const rangeTag = (item, i) => {
    const r = SYS.item.optionRange(item, i);
    return r ? ` <i class="tip-range">${t('tip.range', { r: optRangeText(item.affixes[i].stat, r) })}</i>` : '';
};
/** 옵션 줄 범위 글 — 발동 레벨 줄(`level` 표지 · R567)은 스킬 레벨 「Lv.5~7」 · 나머지는 `M.rangeValue`(단위는 그 파일 하나) (ADR-1368) ·
 *  무기 피해 범위 `rangeText`(tip.js)와 다른 함수다 */
const optRangeText = (stat, r) => r.level ? t('tip.lvRange', { r: r.min === r.max ? r.min : `${r.min}~${r.max}` }) : M.rangeValue(stat, r.min, r.max);
/** 범위를 다는 줄이 하나라도 있나 — 각주 「Shift 범위」 · 카드의 `data-shift` 를 이것이 정한다 */
const hasRanges = item => (item?.affixes ?? []).some((_, i) => SYS.item.optionRange(item, i));
/** 장비 발동 스킬의 실제 레벨 — 특정 스킬 +n 보너스와 별개다. 옛 접사의 레벨 누락은 Lv.1로 읽는다. */
const procSkillName = (id, level) => {
    const def = id ? SYS.skill.defs[id] : null;
    return def ? t('tip.proc.skill', { lv: SYS.item.procSkillLevel(level), skill: L(def.name) }) : '—';
};
/**
 * 목걸이 발동 스킬 줄 — `[베이스]` + 발동 조건 문장 + 「(미적용)」 (§6 · ADR-0213 · item_design §1 「목걸이 베이스 옵션」).
 * `item.proc` 이 없으면(목걸이가 아니다) 빈 문자열. 스킬이 없으면(`null` — 후보 풀이 빈 데이터) 「—」 로 찍는다
 */
const procLine = item => {
    const p = item?.proc;
    if (!p) return '';
    const skill = procSkillName(p.skill, p.skillLv);
    const text = p.trigger === 'interval'
        ? t('tip.proc.interval', { sec: SYS.skill.procIntervalSec(p.skill, p.v) ?? '—', skill })
        : t(`tip.proc.${p.trigger}`, { p: M.pctText(p.v), skill });
    return `<li>${srcTag('fixed')}${text}${inertTag()}</li>`;
};
const rarity = r => M.RARITY[r] ?? M.RARITY.magic;
// 등급 표기 — SSOT 는 `hero_tier.csv` 다 (2026-09-08 R48 · ~~mock.js:HERO_TIER~~ 대체).
// 3층(매직/레어/유니크) 중 모르는 값이 오면 레어로 떨어뜨린다 — 옛 세이브의 안전망
const tierOf = h => D.heroTiers.find(t => t.id === h.tier) ?? D.heroTiers.find(t => t.id === 'rare') ?? D.heroTiers[0];
// 등급 글자 칩은 없다 — 등급은 윗변 · 막대 색으로만 읽힌다 (2026-11-14 사용자 지시 · ADR-1143)
//   **성장 등급만** 칩 줄 맨 앞(죄종 왼쪽)에 등급 칩이 선다 — 레벨마다 자란다는 다른 규칙이라 색만으로 안 읽힌다 (2026-11-17 사용자 지시 · ADR-1223)
const growthChip = h => h.tier === 'growth' ? `<span class="tier-chip" style="color:${tierOf(h).color}" title="${L(tierOf(h).desc)}">${L(tierOf(h))}</span>` : '';
/* 영웅의 정체성 색 = **등급** (2026-09-03 사용자 지시 · SCREEN_DESIGN §5). 죄종 색이 앉아 있던 자리를 전부 이것이 받는다 —
   죄종은 일곱 갈래라 색이 일곱이고 그 일곱이 화면마다 다른 뜻(챕터의 죄종 · 접사의 죄종 · 영웅의 죄종)으로 읽혔다.
   ⚠ `sinColor` 는 남는다 — 챕터·정예 몬스터·장비 접사의 죄종은 **다른 축**이라 그대로 색을 쓴다 */
const tierColor = h => tierOf(h).color;

/** 남은 시간 표기 — 시/분/초 */
function fmtDuration(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (h > 0) return t('time.hm', { h, m });
    if (m > 0) return sec > 0 && m < 10 ? t('time.ms', { m, s: sec }) : t('time.m', { m });
    return t('time.s', { s: sec });
}
/** 긴 시간 표기 — 하루가 넘으면 일(열흘이 넘으면 일만) · 그 아래는 `fmtDuration` (연구소 고른 칸 — 칸 레벨 누적 · 남은 시간 · ADR-1502) */
function fmtSpan(ms) {
    const H = 3600000, D1 = 24 * H, d = Math.floor(Math.max(0, ms) / D1);
    if (d >= 10) return t('time.d', { d: Math.round(ms / D1) });
    if (d >= 1) { const h = Math.floor((ms - d * D1) / H); return h ? t('time.dh', { d, h }) : t('time.d', { d }); }
    return fmtDuration(ms);
}
/** 원정 플레이 시간 `H:MM:SS` — 시는 24를 넘어도 일로 안 접는다 (SCREEN_DESIGN §2 · ADR-0356 · ADR-0514) */
function fmtExpTime(ms) {
    const s = Math.floor(Math.max(0, ms ?? 0) / 1000);
    const pad = n => String(n).padStart(2, '0');
    return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}
/* 직업 7종 — id 로 참조, 표시는 L() (hero_design §2). 무기군 목록은 weapon_group.csv(D.weaponGroupList)에서 파생 */
const classDef = id => D.classes.find(c => c.id === id);
const className = id => L(classDef(id)) || id;
const classColor = id => classDef(id)?.color ?? null;
/** 직업 칩 — 후보 카드 칩 줄의 셋째(죄종 오른쪽) · 그 직업 색 (SCREEN_DESIGN §3 · ADR-0724) */
const clsChip = id => `<span class="cls-chip"${classColor(id) ? ` style="color:${classColor(id)}"` : ''}>${className(id)}</span>`;
const classWeapons =id => D.weaponGroupList.filter(g => g.classes.includes(id)).map(g => L(g)).join(' / ');
const slotDef = id => D.slots.find(s => s.id === id);                                   // 부위
const posDef = pos => slotDef(D.equipSlots.find(s => s.id === pos)?.part);             // 착용 위치 → 부위 정의
/** 옵션 한 줄 — **발동 옵션**(`AFFIX_LABELS[..].proc` · 2026-10-05 R206)은 목걸이 발동 줄과 같은 문장(`tip.proc.<조건>` · 확률 + 스킬 이름)이다.
 *  이름은 부위가 바꿀 수 있다 — 무기 칸의 데미지 % 는 「무기 데미지」(`M.itemAffixText` · ADR-0628 · 2026-10-15)
 *  `level` = 카드가 가리키는 유닛의 레벨 — 레벨당 옵션은 그 레벨의 합계가 앞에 선다 「데미지 +40% (레벨당 데미지 +1%)」(`hero.levelScaled` · §6 · ADR-0954) */
const affixText = (a, slot, level = null) => {
    if (a.stat === 'skill_tag') {
        const tag = D.skillTagRows.find(r => r.tag_id === a.tag);
        return t(`tip.ring.${a.effect}`, { tag: tag ? L({ ko: tag.name_kr, en: tag.name_en, zh: tag.name_zh }) : a.tag, p: M.pctText(a.v) });
    }
    const lab = M.statLabel(a.stat);
    const def = a.skill ? SYS.skill.defs[a.skill] : null;
    // 특정 스킬 +n — 「파이어볼 +1」 (§6 · ADR-0535 · 2026-10-08)
    if (lab.skill) return t('tip.skillPlus', { skill: def ? L(def.name) : '—', v: a.v });
    // 합계의 이름은 부위가 안 바꾼다 — 레벨당 데미지는 데미지 % 괄호에 든다(무기 데미지가 아니다)
    const sum = SYS.hero.levelScaled(a.stat, a.v, level);
    if (sum) return t('tip.perLevel', { total: L(M.affixText(sum.stat, sum.v)), per: L(M.itemAffixText(slot, a.stat, a.v)) });
    if (!lab.proc) return L(M.itemAffixText(slot, a.stat, a.v));
    return t(`tip.proc.${lab.proc}`, { p: M.pctText(a.v), skill: procSkillName(a.skill, a.skillLv) });
};

/* 스테이지 표시 — 수치도 이름도 D.stages(stage.csv) · 조립은 data.js:stageName */
const stageTitle = row => `${L(chapterOf(row.chapter)?.name)} — ${L(stageName(row))}`;
/** 두 칸이 **같은 장소**인가 — 장소 = (chapter, stage_num) · 반복 스위치는 장소에 딸린다 (2026-09-29 · SCREEN_DESIGN §4-1 · ADR-0432 · PLAN_stage_segments D8) */
const samePlace = (a, b) => !!D.stages[a] && !!D.stages[b] && placeKey(D.stages[a]) === placeKey(D.stages[b]);
/** 장소 줄의 몬스터 이름 — 일반 풀(`battle.stagePool` — 칸 셋이 같다) 순서 + 그 장소에 보스 라운드가 있으면 **보스 이름을 끝에**(색은 안 바꾼다).
 *  챕터보스 장소는 풀이 비어 보스 하나고, 이름 앞에 죄종이 붙는다(「분노의 사탄」 · `exp.sinBoss`) (SCREEN_DESIGN §4-1 · ADR-0649 — ~~레벨 · 예상 소요 · 원소~~) */
function placeFoes(place) {
    const head = place.cells[0];
    const names = SYS.battle.stagePool(head).map(id => L(monsterName(id)));
    if (place.cells.some(z => SYS.battle.stageRounds(z).some(r => r.round_type === 'boss'))) {
        const id = head.boss_monster_idx, name = L(monsterName(id));
        names.push(head.boss_grade === 'chapter_boss' ? t('exp.sinBoss', { sin: sinName(monsterSin(id)), name }) : name);
    }
    return names.join(' · ');
}
/** 장소 줄 잔글씨 맨 앞의 레벨 — **숫자 하나** = 칸 I 의 **고른 단의** 몬스터 레벨(`stageLv` · `Lv23`) (SCREEN_DESIGN §4-1 · ADR-0711 — ~~칸 셋의 범위 `Lv1~3`~~(ADR-0710) ·
 *  1장은 칸마다 레벨이 오르고 2~5장은 칸 셋이 같아 두 모양이 섞였다). 칸 I = 처음 들어가는 레벨 · 칸마다의 레벨은 출정 창 머리(`departHead`) */
const placeLvText = place => t('exp.placeLv', { lv: stageLv(place.cells[0]) });

/**
 * 몬스터 얼굴 (src/assets/art/faces/<스타일>/). 아트가 없으면 **빈 원**이다 — 죄종 색 원판만 남고 글자는 없다.
 *
 * **밑에 아무것도 깔지 않는다** (2026-09-06 사용자 지시) — 옛 판은 이름 이니셜을 초상 밑에 깔고 그림을 위에 덮어,
 *   고른 스타일에 그 그림이 없으면 `onerror` 로 img 만 빠지고 글자가 드러나게 했다. 몬스터 그림도 **배경 투명 PNG** 라
 *   그림이 **있어도** 여백 사이로 글자와 색이 비쳐 보였다 — 영웅 초상이 2026-09-03 에 같은 이유로 글리프를 걷은 것과 같다.
 *   이름은 `title` 이 계속 든다(칩에는 글씨가 없으므로 호버가 유일한 길이다).
 */
const faceChip = (id, extraCls = '') => {
    const src = monsterFace(id);
    const name = L(monsterName(id));
    const c = sinColor(monsterSin(id));
    if (src) return `<span class="face ${extraCls}" title="${name}"><img src="${src}" alt="${name}" loading="lazy" onerror="this.remove()"></span>`;
    return `<span class="face none ${extraCls}" title="${t('face.noArt', { name })}"
        style="background:${c}22;border-color:${c}66"></span>`;
};
/**
 * 적 칸 — **정사각**. 전진 패널의 적 구성이 쓴다 (§4-1 · 2026-09-10 사용자 지시).
 * 원형(`faceChip`)이 아닌 이유는 **오른쪽 진형 칸과 같은 크기·같은 모양으로 마주 놓기** 위해서다 —
 * 몬스터를 정사각으로 그리는 자리는 이미 있다(관전 유닛 카드 · ADR-0022 「몬스터 카드 = 영웅 카드」).
 * 원형은 도감·접이식이 계속 쓴다.
 * 이름은 **초상 위 띠**가 든다 [2026-10-09 사용자 지시 · §4-1 · ADR-0568 — ~~칸에는 글씨가 없다~~(2026-09-10 · ADR-0078)] —
 *   편성 초상의 위칸과 같은 조각(`.hs-band` · 이름은 오른쪽)이고 칸 폭에서 말줄임된다. 전체 이름은 `title` 이 계속 든다.
 */
const foeCell = (id, extraCls = '') => {
    const src = monsterFace(id);
    const name = L(monsterName(id));
    const c = sinColor(monsterSin(id));
    return `<span class="foe-cell ${extraCls}" title="${src ? name : t('face.noArt', { name })}"
        ${src ? '' : `style="background:${c}22"`}
        ><span class="hs-band"><b class="hs-name">${name}</b></span>${src ? `<img src="${src}" alt="${name}" loading="lazy" onerror="this.remove()">` : ''}</span>`;
};
/** 죽어 있는 챕터보스의 적 칸 — `foeCell` 과 같은 정사각 · 이름 띠이고 초상 자리만 **무덤 명패**다 (§4-1 · §4-2 「무덤 명패」 · ADR-0590) */
const foeGraveCell = (id, extraCls, until) => {
    const name = L(monsterName(id));
    return `<span class="foe-cell grave ${extraCls}"><span class="hs-band"><b class="hs-name">${name}</b></span>${gravePlaque(name, until, now())}</span>`;
};
/**
 * 영웅 초상 — 네모 박스. 관전 유닛 카드의 스프라이트와 같은 규격이다: **영웅의 생김새는 어디서나 같다**
 * (2026-08-27, SCREEN_DESIGN §5). 어느 그림인지는 영웅이 **태어날 때 굴려 세이브에 박은 `face`** 가 정한다
 * (2026-09-06 — 옛 판은 이름 해시였다. `mock.heroFace` · DEV_PLAN 부채 #36).
 * 죄종 색은 카드 상단 테두리가 들고 초상은 색을 갖지 않는다. 크기는 담는 카드의 CSS 가 정한다.
 *
 * 글리프를 **밑에 깔고 그림을 그 위에 덮는다** — 고른 얼굴 스타일에 영웅 그림이 없으면 `onerror` 로 img 만
 *   사라지고 밑의 글리프가 드러난다 (몬스터 얼굴과 같은 규칙 · mock.js FACE_STYLES).
 */
// 밑에 아무것도 깔지 않는다 (2026-09-03 사용자 지시) — 옛 판은 직업 글리프를 깔고 그림을 위에 덮었는데,
//   그림이 배경 투명 PNG 라 여백 사이로 이모지가 비쳤다. 그림이 없거나 `onerror` 로 빠지면 **빈 칸**이다
const heroFace = h => {
    const src = M.heroFace(h);
    const name = L(h.name);
    return `<span class="hero-face">${src
        ? `<img src="${src}" alt="${name}" loading="lazy" onerror="this.remove()">` : ''}</span>`;
};
/* 스킬 아이콘 그림 — 어느 그림인지는 `mock.skillIcon` 이 id 에서 정한다 (SCREEN_DESIGN §2 · heroFace 와 같은 문법).
   파일이 없으면 `onerror` 로 img 만 빠지고 칸이 빈다 — 밑에 이모지를 안 깐다(영웅 초상과 같은 이유 · 2026-09-03) */
const skillImg = s => {
    const src = M.skillIcon(s?.id);
    // 제 그림이 없는 스킬은 **검은 칸** — 남의 그림을 안 빌린다 (2026-09-18 · ADR-0162). 스킬이 없는 칸(`s` 없음)은 그대로 빈다
    return src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove()">` : s?.id ? '<i class="sk-noart"></i>' : '';
};
/* 아이템 그림 — 무기 · 방어구 둘 다 **개체가 든 `baseId` 의 그림**이다 (SCREEN_DESIGN §2 · 규칙은 `mock.itemArt` 한 곳 · 방어구 2026-09-17).
   개체가 `weapon_base.csv` 로 실제 그 베이스를
   굴렸으면(`item.baseId` · 2026-09-10 · game_logic/item.js) **그 그림**이고, 이름도 같은 베이스로 이미 붙어 있다 —
   그림과 이름이 어긋나지 않는다. `baseId` 가 없는 옛 무기(이 기능 전에 드롭된 것)만 `uid` 해시로 예전처럼 고른다.
   **그림이 없으면 검은 칸**이다 — 부위 이모지 · 남의 그림으로 안 떨어진다(스킬 아이콘의 `.sk-noart` 와 같은 칸 · 2026-11-12 사용자 「없으면 검정화면」) */
const itemImg = it => {
    const src = M.itemArt(it?.slot, it?.group, it?.uid, it?.baseId);
    return src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove()">` : it ? '<i class="it-noart"></i>' : '';
};

/* ═══════════ 화면 상태 ═══════════ */

// 탭 10 — **이미지 도감이 도감 안으로 들어갔다** (SCREEN_DESIGN §1 개정 2026-09-08 사용자 지시 · §9 · §9-1).
// 탭 둘이 도감 하나가 되고 그 안에서 세그먼트로 갈린다 — 현재 몬스터 · 캐릭터 · 아이템 · 스킬 · 마스터리 다섯이다.
// 그 앞은 탭 11(09-06 이미지 도감 신설) · 탭 10 — 마을이 자원·탐험으로 갈렸다 (§1 개정 2026-09-04). 순서는 그 지도와 같다:
// 원정 → 캐릭터 → 강화가 코어 루프의 **한 동작**이라 앞에 붙어 서고(줍고 → 배분하고 → 올린다 — GAME_DESIGN §3),
// 보충(선술집 · 상점)이 그 뒤, 맡기고 나가는 둘(자원 · 탐험)이 그 뒤, 그 산출을 먹는 연구가 이어지고, 참조 둘(도감 · 도움말)이 끝이다.
// 09-03 순서에서 실제로 움직인 것은 **캐릭터 하나(6번 → 2번)** 다 — 나머지는 상대 순서가 유지된 채 마을 자리에 자원·탐험이 들어갔다.
// 탭 이름은 활동(강화 · 상점)이고 패널 머리는 장소(대장간 · 상단 — `dp.post.*`)로 남는다 (§8-2 · §8-3).
// 의뢰 탭은 폐지 — 게시판은 선술집 탭 안이다(§8-1). 스킬은 캐릭터 안의 **창**(§7).
// 참조는 다시 둘이다 — 도감과 이미지 도감이 둘 다 「결정을 안 받는 조회 화면」이라 탭을 나눌 갈림이 아니었다 (§9).
// `?tab=` 이 죽은 이름(`town` · `commission` · `skill` · `base` · `imagedex`)을 받으면 조용히 무시된다(아래 TABS.includes) — 탭으로는 도달할 자리가 없기 때문
// **편성**이 원정 바로 뒤에 선다 [2026-09-21 사용자 지시 · SCREEN_DESIGN §15 · ADR-0192] — 탭 10 → 11.
//   전투 준비(파티 · 진형 · 물약 칸 · 파티 전술)가 여기 하나로 모인다 — 출정 창은 만들어 둔 편성을 고르기만 한다(ADR-0193)
// **건설**(옛 연구)이 캐릭터 바로 뒤로 왔다 [2026-09-21 사용자 지시 · SCREEN_DESIGN §13 · ADR-0253] — 위 「산출을 먹는 연구가 이어진다」는 이로써 버려졌다.
//   바뀐 것은 화면 이름과 자리뿐이다 — id `research`(`?tab=research`) · `nav.research` · `rs.*` 키 · `mock.js:RESEARCH` 는 옛 이름 그대로
// **훈련장**이 선다 [2026-09-22 사용자 지시 · SCREEN_DESIGN §16 · ADR-0297] — 탭 11 → 12
// 건설 뒤는 **선술집 · 상점 · 대장간 · 훈련장** 순이다 [2026-09-24 사용자 지시 · ADR-0348] — 건설 부지도 이 순서를 따라간다(`renderResearch`)
// **도서관**가 훈련장 바로 뒤에 선다 [2026-09-29 사용자 지시 · SCREEN_DESIGN §17 · ADR-0422] — 탭 12 → 13. 둘 다 영웅을 키우는 자리다
// **훈련장 탭을 걷는다** [2026-10-09 사용자 지시 「훈련장 없애고 전직 -> 서고」 · ADR-0567] — 탭 14 → 13 · 전직 패널은 도서관 탭 오른쪽으로 갔다
// **결투장**은 도감 바로 앞에 선다 [2026-10-02 사용자 지시] — 처음엔 원정 바로 뒤였다
// 탭은 **묶음**으로 선다 [2026-10-09 사용자 지시 · SCREEN_DESIGN §1 · ADR-0554] — 묶음 머리(`nav.grp.*`)가 순서를 끊어 읽게 할 뿐이다.
//   순서의 SSOT 는 이 표 하나 — `TABS` 는 펴낸 것이라 부지 순서 · crumb · `?tab=` 은 그대로 돈다. 탭이 새로 서면 묶음도 같이 정한다
// **실험실**이 기타 묶음 끝에 선다 [2026-10-10 사용자 지시 · SCREEN_DESIGN §18 · ADR-0580] — 탭 13 → 14 · 개발 장치(건물 없음 · 늘 열림) · 화면 코드는 2026-10-12 에 섰다
// 묶음 넷 → **셋** [2026-10-18 사용자 지시 · ADR-0660] — 탐험은 원정 바로 아래 · 자원은 마을 맨 아래 · 파견 묶음은 걷혔다(부지 순서도 따라간다)
// **콜로세움**이 결투장 바로 앞에 선다 [2026-10-18 사용자 지시 · SCREEN_DESIGN §1 · ADR-0670] — 탭 14 → 15 · 옛 결투장의 오프라인 갈래가 제 탭이 됐다(층 사다리) · 결투장은 온라인 ELO
// 특수전장 카드 순서와 그림. 화면 ID는 기존 개발 주소와 도움말에서도 쓴다.
const SPECIAL_BATTLES = { colosseum: 'endless', arena: 'duel', tagMatch: 'colosseum' };
const NAV_GROUPS = [
    ['battle', ['expedition', 'explore', 'party', 'character']],
    ['town', ['research', 'tavern', 'shop', 'forge', 'library', 'resource']],
    ['etc', ['battlefields', 'codex', 'help', ...(DEV_HOST ? ['lab'] : [])]],   // 실험실은 개발 환경에서만 (§18 · ADR-0751)
];
const TABS = NAV_GROUPS.flatMap(([, ids]) =>
    ids.flatMap(id => id === 'battlefields' ? [id, ...Object.keys(SPECIAL_BATTLES)] : [id]));

/* 미니게임의 줄 — 채광 · 채집 · 벌목(판 하나 = 재료 하나 — `lab_material.csv` 의 `post` · SCREEN_DESIGN §8) [2026-10-25 · ADR-0788 · R356 — ~~단계 줄 `POSTS` · 단계 표 셋~~].
   연구소 트리에서 이 셋은 「자원」 줄의 지점이다(`LAB_RES`). 영웅은 앉지 않는다 [2026-10-18 · ADR-0665] */
const MG_POSTS = [
    { id: 'mine', label: 'dp.post.mine' },
    { id: 'gather', label: 'dp.post.gather' },
    { id: 'log', label: 'dp.post.log' },
];
/* 연구소의 줄 — **연구 하나 = 줄 하나**(SCREEN_DESIGN §8 · ADR-0669). 줄 목록은 `LAB_LINES` 를 읽는다(순서 = `game` 의 `LAB_LINES` — INTERFACE §5-3).
   「자원」 줄 = 재료 셋을 낸다(`res` · 지점 채광 · 채집 · 벌목 — 2026-10-25 ADR-0788) · 「수색」 · 「훈련」 · 「도박장」(2026-10-19 · 2026-10-21 · ADR-0684).
   줄 그림 = 그 줄을 여는 건물(`bld`)의 건설 그림 — 자원 창고 · 수색 선술집 · 훈련 연구소 · 도박장 선술집 · 도서관 도서관 · 지점 실루엣과 갈라 읽힌다 ·
   작은 자리라 미리 줄인 사본을 읽는다(`M.buildingThumb` — 카드 `sq` · 머리 `wide`) (2026-11-14 · ADR-1114) */
const LAB_RES = { id: 'res', label: 'dp.post.res', res: true, bld: 'storage' };
const LAB_VISIT = { id: 'visit', label: 'dp.post.visit', visit: true, bld: 'tavern' };
const LAB_TRAIN = { id: 'train', label: 'dp.post.train', bld: 'resource' };
const LAB_GAMBLE = { id: 'gamble', label: 'dp.post.gamble', bld: 'tavern' };
const LAB_LIBRARY = { id: 'lib', label: 'dp.post.lib', bld: 'library' };
/** 대장간 줄 — 「제작」 지점 하나 · 쌓는 것이 없어 속도 줄이 없다(`make`) (2026-11-24 · R565) */
const LAB_FORGE = { id: 'forge', label: 'dp.post.forge', bld: 'forge', make: true };
const LAB_LINES = [LAB_RES, LAB_VISIT, LAB_TRAIN, LAB_GAMBLE, LAB_LIBRARY, LAB_FORGE];
const labLineIcon = (post, kind = 'sq') => M.buildingThumb(post.bld, kind);

/* 시작 파티 후보의 기준 시드 — 고정값이라 같은 리롤 횟수면 언제나 같은 3명 (결정론 확인용).
   마스터 시드(전투·드롭)는 확정 시각으로 찍는다 — 플레이마다 다른 전투, 같은 세이브 안에선 같은 전투. */
const ROLL_SEED = 20260824;

/* 진형 템플릿 (⚠ 목업 · SCREEN_DESIGN §4-1) — 키 = 버튼 글자, 값 = 랭크별 정원.
   정원 합은 전부 3(= balance.csv:party_size_max)이라 파티 전원이 언제나 들어간다.
   기획 미확정이라 CSV(SSOT)로 안 간다 — 여기 값이 굳으면 확정으로 읽힌다 */
/* ⚠ Map 이다 — 평범한 객체면 `'3'` 이 **배열 인덱스꼴 키**라 순서가 맨 앞으로 튄다(JS 키 순서 규칙).
   화면의 아이콘 순서가 곧 이 순서라 삽입 순서를 그대로 지키는 그릇이 필요하다 */
// ~~FORM_TPLS~~ 는 2026-09-09 삭제 — 정원은 `formation_template.csv` 가 들고 `game.formationState` 가 준다.
//   진형이 실물이 되면서(battle_design §3-1) 화면이 규칙을 들고 있을 이유가 없어졌다
/* ~~`FORM_RANK_LABELS`(진형 칸마다 전열 · 후열 이름)~~ — 2026-11-14 걷었다(SCREEN_DESIGN §15 · ADR-1132): 앞뒤는 한 단 어긋남과 모양 아이콘이 말한다 */

const state = {
    screen: 'menu',         // menu | start | prologue | game — 켜면 메뉴 (SCREEN_DESIGN §3 · ADR-0641)
    tab: 'expedition',
    // `unfold` = Party 버튼을 누른 직후 첫 그리기에만 우리 팀 아래 진형 · 물약 · 전술이 차례로 내려오는 연출을 단다(그 그리기가 끈다 · ADR-0497)
    //   콜로세움(`arena`) — `cands` = 상대 후보(`arena.rollRatedCandidates` — 수는 `arena_pick_count`) · `pick` = 고른 칸(0 ~ 후보 수 − 1 · 'friend') · `friend` = 친구와 전투 목록에서 고른 친선전 상대 ·
    //   `reg` · `forceReg` = 등록 판 · `users` = 친구와 전투 창 · `fresh` = 결투 뒤 돌아오면 후보를 새로 굴린다 · `toast` = 돌아오면 띄울 플래시 —
    //   전부 화면 상태다(세이브 아님 — 레이팅 · 방어 편성만 세이브 · ADR-0670 · ADR-1042) · 칸 목록은 `arenaReset`
    arena: { owner: null, match: null, last: null, unfold: false, cands: null, pick: 1, friend: null, reg: null, forceReg: false, users: null, fresh: false, toast: null },
    colosseum: { owner: null, match: null, last: null, unfold: false, floor: null, toast: null },
    // 도박장 창 (SCREEN_DESIGN §8-1 · ADR-0331) — 고른 판돈 단계 · 마지막 결과 · 재생 위치. 세이브 아님 —
    //   결과는 이미 세이브에 들어가 있고(`gambleSpin`) 이것은 **다시 보여 줄 거리**다
    gb: { step: 1, last: null, anim: null },
    exp: 'idle',            // idle | battle | report
    btLayout: 'wide',       // 관전 배치 — wide | split (2026-09-03 사용자 지시). 세이브 아님
    btMax: false,           // 관전 최대화 — 관전 판이 위 줄 아래 한 장 폭을 채운다(SCREEN_DESIGN §4-2 「최대화」 · ADR-1060) · 세이브 아님 · 다음 런에도 남고 관전을 떠나면 풀린다
    mobileBattleDetails: false, // 모바일 관전의 가방 펼침 — 세이브와 무관하며 관전을 떠나면 접는다
    tdmView: 'rows',        // 결투 관전 아래 두 팀 판의 보기 — rows(요약) | cols(스킬별) (ADR-0772). 세이브 아님 · 다음 결투에도 남는다
    // 레벨업 반짝임의 「본 레벨」 {uid: level} [2026-09-29 · SCREEN_DESIGN §4-2 · ADR-0440] — 지금 레벨이 이보다 높으면 관전 카드의 `Lv` 가 반짝인다.
    //   세이브 아님 — 새로고침하면 걷힌다(사용자 선택) · `lvSeenOf` = 이 표를 연 게임(G) — 새 게임 · 불러오기면 새로 연다(`render`)
    lvSeen: {}, lvSeenOf: null,
    heroUid: null,
    btNoPick: false,        // 관전에서 아레나 빈 곳을 눌러 장착 대상을 비웠다 — 관전 화면에 있는 동안만 · `heroUid` 는 그대로 (ADR-0849)
    labSeat: null,          // 연구소 고른 칸 — 칸 id · null 이면 오른쪽은 고른 줄(`state.post`) (SCREEN_DESIGN §8 「고른 칸」 · ADR-1502) · 세이브 아님
    codexChapter: 1,
    helpQuery: '',          // 도움말 검색 — 화면 상태이며 세이브에 넣지 않는다 (ADR-0947)
    helpFolder: 'expedition', // 주제별 폴더 — 고른 폴더와 스크롤은 화면 상태다 (ADR-0964)
    helpScroll: {},
    expChapter: null,       // 원정에서 보고 있는 챕터 — `null` 이면 「다음에 갈 곳」으로 자동 (ADR-0067)
    // 도감 세그먼트 (SCREEN_DESIGN §9) — monster | character | item | skill | fx | mastery.
    // 얼굴 스타일은 여기 안 둔다 — 전역이다(`?face=` · localStorage · mock.js:setFaceStyle)
    codexSeg: 'monster',
    // 도감 몬스터 세그먼트가 그리는 초상의 등급 (SCREEN_DESIGN §9 · ADR-0167) — normal | elite.
    // 고르개 하나가 **전 카드를 한 번에** 뒤집는다 · 정예 전용 초상이 있는 몬스터만 얼굴이 갈린다(`monster.csv:face_elite`) · 세이브 아님
    codexGrade: 'normal',
    // 아이템 세그먼트의 안쪽 분류 (SCREEN_DESIGN §9-1 · ADR-0179) — weapon | armor. 장신구는 armor 쪽 부위 묶음에 든다 · 세이브 아님
    codexItemSeg: 'weapon',
    // 아이템 옵션 탭이 펴는 부위 (SCREEN_DESIGN §9-1 「옵션 탭」 · ADR-1278) — `equip_slot.csv` 부위 id · 처음엔 무기 · 세이브 아님
    codexOptSlot: 'weapon',
    // 스킬 세그먼트의 안쪽 분류 (SCREEN_DESIGN §9-1 · ADR-0335) — basic | adv. 직업은 탭이 아니라 묶음이다 · 세이브 아님
    codexSkillSeg: 'basic',
    // 이펙트 세그먼트의 그림체 탭 (SCREEN_DESIGN §9-1 · ADR-0559) — skill_art.js:ART_STYLES · 처음엔 설정이 고른 관전 그림체(ADR-0561) · 세이브 아님
    codexFxStyle: fxArtStyle(),
    // 마스터리 세그먼트의 안쪽 분류 — 죄종 | 직업 | 전직. 각 분류의 판은 가로 세 개씩 선다 · 세이브 아님
    codexMasterySeg: 'sin',
    // 도감 전직 판마다 아래 스킬 줄에 편 스킬 — { [advance_id]: skill_id } · 없으면 그 갈래 첫 스킬 (SCREEN_DESIGN §9-1 · ADR-1085) · 세이브 아님
    cxAdvPick: {},
    // 실험실 아이템 생성기 (SCREEN_DESIGN §18 · ADR-0580 · ADR-0610) — 고른 챕터 · 몬스터(null = 그 챕터 첫 몬스터) · 등급 · 단(null = 첫 단) ·
    //   스테이지 레벨(null = 그 장소 첫 칸의 그 단 레벨 — `game.stageLevel`) · 굴린 드롭(최신순 · `LAB_KEEP` 개까지). **세이브 아님** — 다른 탭에 다녀와도 남고 새로고침이면 빈다
    lab: { tool: 'item', chapter: 1, monster: null, grade: 'normal', diff: null, level: null, rolls: [] },
    roll: 1, candidates: [],
    // 보관의 분해함 [2026-09-21 · ADR-0184 · 함 2026-10-20 ADR-0673] — [분해]로 띄우고 [취소] · `Esc` · [분해]로 닫는다.
    // 떠 있는 동안 칸 클릭은 **함에 올릴 뿐**이라 오클릭이 파괴가 되지 않는다 — 옛 `salvageMode` 는 클릭이 곧 분해였다.
    // 도구 줄 [잠금] · 「잠그는 중」은 2026-09-29 걷었다 — 잠금은 우클릭 메뉴가 든다 (ADR-0454).
    // 탭을 떠나면 풀린다(`setTab`) — 모드 상태가 화면 밖으로 새지 않는다 · 세이브 아님
    // 「정렬 펼침」 [ADR-0242 · ADR-0247] — 기준 셋을 펼친 칸('stash' · 'bag') · null 이면 안 펼쳤다.
    //   `bagSortAnim` = 펼친 직후 첫 그리기에만 미끄러지는 움직임을 단다(그 그리기가 끈다)
    bagSelMode: false, bagSel: new Set(), bagSortMode: null, bagSortAnim: false,
    // 스킬 우선순위 판 [2026-11-16 · ADR-1215] — 펼친 영웅 uid · null 이면 접혔다 · 탭을 떠나면 접힌다(`render`) · 세이브 아님
    skOrderOpen: null,
    potCfgOpen: false,      // 편성 탭 물약 설정 판이 펼쳐졌나 — 톱니가 여닫는다 (SCREEN_DESIGN §15 · ADR-1346)
    // 분해함 [2026-10-20 · ADR-0673] — `bagSelMode` = 함이 떠 있다 · `bagSel` = 함에 오른 uid(넣은 순서) ·
    //   `cubeF` = 필터 세 열에서 고른 묶음(등급 id · 레벨 구간 번호 · 베이스 구간 번호) — 닫으면 비운다 · 세이브 아님
    cubeF: { rarity: new Set(), ilvl: new Set(), fixed: new Set() },
    //   `cubeAuto` = 함에 오른 것 중 **필터가 올린 것** — 필터를 누를 때마다 이것만 내리고 다시 고른다(손으로 올린 것은 남는다 · 2026-10-21 · ADR-0695)
    cubeAuto: new Set(),
    stashTab: 'equip',           // 창고 칸의 탭 — 'equip' | 'mat' | 'book' (SCREEN_DESIGN §6 · ADR-0379 · 자리 ADR-0524 · 스킬북 ADR-0616) · 인벤토리 칸은 안 갈린다
    invNo: 1,                    // 보고 있는 인벤토리의 부대 번호 — 부대 버튼이 고른다 · 해제 · 꺼내기 · 구매 · 제작이 여기로 간다 (§6 · ADR-0521) · 세이브 아님
    invWatch: 0,                 // 관전이 마지막으로 맞춘 부대 — 보는 부대가 바뀌면 `invNo` 를 그 부대로 옮긴다 (§4-2 · ADR-0521)
    autoArm: false,              // 자동 분해 창 — [지금 인벤토리에도 적용]을 한 번 눌러 확인 줄이 선 상태 (ADR-0203) · 창을 닫으면 풀린다
    bookCls: 'all',              // 도서관 탭 — 보유 스킬북 직업 줄에서 고른 칸(`all` | 직업 id · §17 · ADR-1206 · ADR-1291) · 영웅을 바꿔도 남는다 · 세이브 아님
    bookSel: null,               // 도서관 탭 — 보유 스킬북 칸에서 고른 책 id — **스킬정보 습득 줄**이 새 책으로 받는다(그 영웅이 가진 스킬의 책이면 그 칸 줄 테두리만) (§17 · ADR-0573 · ADR-1308 — ~~스킬 업그레이드 패널~~ ADR-1304 · ~~스킬 북 분해와 같이~~ ADR-1291) · 영웅을 바꿔도 남는다(버튼이 그 영웅 기준으로 바뀐다) · 세이브 아님
    // 도서관 아랫줄 폴더 탭 [2026-11-23 · §17 · ADR-1326] — `bookTab` = 'own'(보유 스킬북 · 기본) | 'salvage'(분해) | 'craft'(스킬 북 제작) · 영웅을 바꿔도 남는다 ·
    // bookCube = 분해함에 올린 책별 권수. 확정 전에는 재고와 별도로 둔다.
    bookTab: 'own', bookCube: new Map(),
    bookCraftCls: null,          // 도서관 탭 — 스킬 북 제작 직업 줄에서 고른 직업 id · `null` = 안 골랐다 → 띠에서 고른 영웅의 직업(「전체」 없음 · §17 · ADR-1291) · 영웅을 바꿔도 남는다 · 세이브 아님
    bookCraftSel: null,          // 도서관 탭 — 스킬 북 제작 칸에서 고른 책 id (§17 · R540 · ADR-1262) · 만들어도 고른 채 남는다 · 영웅과 무관 · 세이브 아님
    bookStashSel: null,          // 창고 스킬북 탭에서 고른 책 id — [분해] 가 그 책 1권을 가루로 (§6 · ADR-1199) · 탭을 바꾸면 풀린다 · 세이브 아님
    bookMore: null,              // 창고 스킬북 탭 격자 아래에 칸이 더 있나 — 지난 그림에서 잰 값(다시 그릴 때 주황 `»` 가 깜빡이지 않게 · ADR-1283) · 세이브 아님
    repSel: null,                // 리포트에서 고른 런 — null 이면 맨 위를 따라간다 (SCREEN_DESIGN §4-3 · ADR-0063 · ADR-0123)
    repNo: null,                 // 리포트가 보는 부대 — null 이면 고른 편성 · 탭이 바꾸고 관전 · 철수에서 넘어오면 그 부대 (§4-3 · ADR-0622)
    joinCard: null,              // 선술집 셋째 칸이 카드를 든 수색의 줄 번호(`joins[].no`) — 얼굴을 누를 때마다 켜고 끈다 (SCREEN_DESIGN §8-1 · ADR-0671 · 세이브 아님)
    heldCard: null,              // 그 칸이 카드를 든 「찾았다!」 수색 영웅의 uid — 밖에서 기다리는 찾은 영웅 (§8-1 · ADR-1201 · 세이브 아님 · joinCard 와 함께 서지 않는다)
    joinSeen: {},                // 수색 얼굴을 처음 본 때 `{줄 번호: at}` — 스며 나오기를 한 번만 (ADR-0671 · 세이브 아님)
    exSel: null,                 // 탐험 — 고른 지점 {chapter, spot} = **열린 지점 창** · 없으면 창 없이 지도만 · 탭에 들어올 때 · ✕ 로 비운다 (SCREEN_DESIGN §8-4 · ADR-0585 · 세이브 아님)
    exArm: null,                 // 탐험 — 불러들이기 첫 누름이 걸린 지점 키(`장:지점`) · 두 번 누르기 (§3)
    // 탐험 판 (SCREEN_DESIGN §8-4 · 2026-11-26 R590 · ADR-1400 ~ ADR-1404) — 전부 세이브 아님
    exTk: null,                  // 지점 창에서 고른 표 키(`지점|장|단|등급`) — 그 창에 없는 키면 첫 표가 골라진다
    exRepeat: false,             // 지점 창의 [이어 돌기] — 보낼 때 넘긴다(판 중엔 못 바꾼다 · 10-22)
    exStopLoss: false,           // 지점 창의 [지면 멈춤] — 이어 돌기가 켜졌을 때만 뜻이 있다
    exWatch: null,               // 보고 있는 탐험 판의 편성 번호 — 서 있으면 탐험 탭이 지도 대신 그 판의 관전을 편다 (ADR-1401)
    exBattles: {},               // 편성 번호 → 탐험 전투 핸들 `{run, result, stageId, form, resume, pace, endedAt, fkey, spot, alertUntil, backAt}` — 원정 핸들(`battles`)과 따로 든다 (ADR-1401)
    exRecallNo: null,            // [부르기] 확인 창의 편성 번호
    exResultNo: null,            // 결과 카드의 편성 번호 (ADR-1404)
    cmArm: null,                 // 의뢰 [포기]를 한 번 누른 카드 번호 — 두 번째 누름이 버린다(§3 · ADR-0352) · 탭을 떠나면 풀린다 · 세이브 아님
    tcSlot: null,                // 작전 카드 가방 창이 넣을 칸 번호(`'1'` · `'2'` · `'3'` — 갈래 없음 · 2026-11-27) — 편성 탭 카드를 누르면 선다 (SCREEN_DESIGN §15 · ADR-1384 · 세이브 아님)
    tcSynth: [],                 // 합성 창의 넣을 카드 — 가방 키 배열(같은 키 여러 번 = 여러 장 · 최대 `tacticState.synthMax`) · 세이브 아님 (SCREEN_DESIGN §15 · ADR-1443)
    tcRoll: null,                // 합성 룰렛 — `{card, grade, t0, n}`(에픽 이상 결과 · `t0` = 띠가 돌기 시작한 시각 — 다시 그려도 이어 간다) · 세이브 아님 (ADR-1443)
    tcArm: null,                 // 가방 창의 첫 누름 — `equip|<키>`(칸을 바꾸는 장착) · `discard|<자리>`(사용한 카드 버리기 · R611) · 두 번째 누름이 한다(§3) · 창을 닫으면 풀린다 · 세이브 아님
    forgeItem: null,             // 대장간에서 직접 고른 장비 uid — 진입 시 비운다
    temperAct: null,             // 손질 — 고른 손질 id(없으면 첫 손질) · 세이브 아님 (SCREEN_DESIGN §8-2 · ADR-1200)
    // ~~makePart · makeLevel · makeLine~~ — 대장간 제작 탭과 함께 걷었다(2026-11-24 · R574 · ADR-1374 — 제작은 연구소 대장간 줄)
    // ~~lfPick · lfStash~~ — 대장간 줄 장비 칸 · 창고 판과 함께 걷었다(2026-11-29 · R612 · ADR-1446)
    forgeTab: 'up',              // 대장간의 작업 탭 — 'up' | 'ench' | 'synth' | 'craft' (ADR-0142 · 합성 ADR-0856 · 인챈트 ADR-1293 · 제작 탭 걷음 ADR-1374 · `?fg=` 로도 연다) · 탭 버튼은 언제나 강화 (ADR-0962)
    synthPick: null,             // 합성 칸에서 고른 위 단계 재료 id — 없거나 합성 대상이 아니면 첫 줄 II (ADR-1309)
    synthQty: 1,                 // 합성 칸에서 고른 개수 — 그릴 때 1 ~ 지금 최대로 맞춘다 · 재료를 바꾸면 1 (ADR-1318)
    cnPick: null,                // 건설 탭에서 고른 건물 id — null 이면 지금 지을 수 있는 첫 건물 (SCREEN_DESIGN §13-1 · ADR-0304)
    shopPotionN: 1,              // 상단 물약을 한 번에 살 수 — 사기 줄 ×n 이 고른다 (§8-3 · 2026-10-23)
    shopSel: null,               // 상점에서 고른 칸 {src, i, cycle} · 일반 목록 번호가 바뀌면 풀린다
    shopTrade: null,             // 교역소에서 받을 재료 id · 일반 상품·방문 회차와 무관한 UI 선택
    shopTradePay: null,          // 교역소에서 낼 것(재료 id 또는 'gold') — 지불 다섯 칸에서 고른다 · 저장 안 함 (ADR-1310)
    shopSell: new Set(),         // 상단 판매 목록 — 실제 장비는 [판매]까지 보관 칸에 남는다 · 탭을 떠나면 비운다 · 세이브 아님
advSel: null,                // 전직의 방 창에서 고른 갈래 {uid, branch} — 없으면 맨 위 갈래 · 띠에서 다른 영웅을 고르면 안 먹는다 (§17 · ADR-1189 · ADR-1262)
    advPreview: {},              // 전직의 방 옆 마스터리 판에서 보는 갈래별 스킬 {갈래: 스킬 id} — 조회 전용 · [입장]이 비운다 · 세이브 아님 (ADR-1187)
    shopShown: null,             // 상점이 마지막으로 그린 방문 `{cycle, here}` — 앱 시계가 이것과 달라지는 순간 다시 그린다(`shopTick`)
    battle: null,           // {result, stageId} — **보는 부대**의 핸들 (아래 `battles` 의 한 칸을 가리키는 이름이다)
    /* 부대마다 한 핸들 [2026-09-24 · ADR-0316 · 다부대] — 편성 번호 → `{run, result, stageId, form, resume}`.
       `game.departRun` 이 돌려주는 핸들은 **메모리에만** 산다(세이브 칸 `G.runs` 와 다른 물건이다 — 엔진 · rng 를 클로저에 든다).
       자리가 하나면 둘째 부대를 보낼 때 첫째 핸들이 버려져 그 부대가 멈춘다. 보는 부대 하나만 재생기가 몰고 나머지는 앱 시계가 민다(`expTick`) */
    battles: {},
    // 편성 패널이 연 스테이지 (SCREEN_DESIGN §4-1) — null 이면 패널이 없다. 지역을 눌러야 열린다(자동으로 열지 않는다)
    expStage: null,
    // 반복 의사 — G.run.repeat 은 「진행 중인 런」의 값이라 출발 **전에는** 쓸 곳이 없다. 화면이 들고 있다가 출발할 때 런에 옮긴다
    expRepeat: false,
    // 진형 목업 (SCREEN_DESIGN §4-1) — 템플릿 + 랭크별 uid. 기획 미확정이라 세이브·전투에 안 실린다 (화면 상태뿐)
    // 탭 위에 겹쳐 뜨는 창 (SCREEN_DESIGN §2 창 레이어) — null | 'skill'. 한 번에 한 장만 뜬다
    modal: null,
    // 프롤로그가 보여 주는 씬 번호 (SCREEN_DESIGN §3-1) — 0 부터. 세이브에 안 들어간다
    proScene: 0,
    // 다음 렌더의 메인 판을 **암전에서 띄울지** — 새 게임 · 프롤로그를 오가는 넘김마다 켠다. 한 번 쓰고 `render()` 가 끈다 (ADR-1396)
    proFade: false,
    // 다음 시작 파티 고르기 그리기에서 후보 카드를 차례로 띄울지 — [리롤]이 켜고 `renderStart` 가 한 번 쓰고 끈다 (ADR-1408)
    ngRollAnim: false,
    // 연구소 탭에서 골라 둔 줄 (§8) — 들어오면 첫 행 첫 줄(자원)이 골라져 있다 · 오른쪽은 늘 그 줄의 고른 줄 (ADR-1478 — ~~`labNode` 고른 지점 · `labLineView` 두 판~~ 연구와 함께 걷음)
    post: 'res',
    // 연구소 확인 창이 기다리는 끌기 `{uid, seat}`(seat = 칸 id · null = 위 띠로 빼기) — 수색 칸이 잃는 것이 있을 때만 선다 (§8 · ADR-1456). 세이브에 안 들어간다
    labMove: null,
    itemMenu: null,         // 보관 칸 우클릭 메뉴 — `{uid, hero, x, y}` (x · y = 한 장 좌표) (SCREEN_DESIGN §6 · ADR-0451) · 세이브 아님
    itemPick: null,         // 클릭으로 고른 장비 uid — 보관 칸 · 착용 칸의 파란 표시뿐 · 장착은 우클릭 메뉴의 [착용] (SCREEN_DESIGN §6 「고르기 · 장착」 · ADR-1306 · ADR-1324) · 세이브 아님
};
let stopBattle = null;
// 탐험 판 관전의 정리 함수 — 전투 재생기면 재생 위치를 돌려주고(`exMount` 핸들의 `resume` 에 받는다) · 지도면 눈금만 걷는다 (§8-4 · ADR-1401)
let stopExplore = null, exMount = null;
let raidSession = null, stopRaid = null;
let stopArena = null;
let stopForgeSelection = null;
let arenaWatching = null;   // 관전 중인 결투의 화면 상태(`state.arena` · `state.colosseum`) — 다시 그릴 때 재생 위치를 그 `match` 에 받아 둔다
let battleBag = null;       // 관전 아래 보관 칸 — 라운드 정산 때 이것만 갈아 끼운다 (R89 · `refreshBattleBag` · ADR-0341)
let invWatchPrev = 0;       // 바로 앞 그리기가 관전 보관 칸을 그린 부대 번호(아니면 0) — 관전에 들어오거나 보는 부대가 바뀔 때만 부대 버튼을 옮긴다 (ADR-0521)
/**
 * 그 부대의 세이브 칸 [v38 · 2026-09-23 다부대] — `G.runs` 는 편성 번호로 색인된다(자리 + 1 = 번호).
 * 번호를 안 주면 **지금 관전 중인 런의 편성**, 그것도 없으면 고른 편성이다 — 화면이 부대 하나만 보던 때의 `G.run` 자리를 그대로 메운다.
 * 부대 탭(여러 부대를 오가며 본다)은 2단계다
 */
const runSlot = (no = state.battle?.run?.preset ?? G?.preset) => (Number.isInteger(no) ? G?.runs?.[no - 1] ?? null : null);

const rollCandidates = () => SYS.hero.rollStartParty(makeRng(ROLL_SEED + state.roll), D.balance.party_size_max);
/* 플래시 — 한 장 오른쪽 아래에서 튀어나왔다가 제 시간에 다시 들어가는 카드 (SCREEN_DESIGN §2 · ADR-0692).
   render() 를 기다리지 않고 한 장 직속 `#toast` 에 **곧장** 선다 — 탭 내용 밖이라 박스를 밀지 않고, 다시 그려도 안 지워지고, 창 위에 보인다.
   **쌓인다** — 새 카드는 맨 아래(모서리)에 붙고 카드마다 수명을 센다 · `TOAST_MAX` 장이 차 있으면 가장 오래된(맨 위) 카드를 곧바로 걷는다 ·
   **같은 문구가 떠 있으면 그 카드를 걷고 새로** 튀어나온다(같은 오류를 거푸 눌러도 눌렸다는 게 보인다). 문자열을 직접 받지 않는다 — i18n 키 + 파라미터 */
const TOAST_MS = 3000;   // 튀어나와서 다시 들어갈 때까지 — 화면 연출의 길이라 CSV 가 아니다(FROZEN_GAP_MS 와 같은 선례). 들고 나기의 몫은 style.css `@keyframes toast-pop`
const TOAST_MAX = 3;     // 한 번에 떠 있는 카드 수 — 화면 연출의 한도라 CSV 가 아니다 (ADR-0692)
const toastTimers = new WeakMap();   // 카드 → 수명 타이머 — 일찍 걷는 카드 · `?flash=` 의 멈춰 서기가 끈다
const dropToast = node => { clearTimeout(toastTimers.get(node)); node.remove(); };
function flash(key, params) {
    const box = $('#toast');
    const node = el('div', 'toast', tLock(key, params));   // 잠김 문구(`lock: true`)는 글 앞에 자물쇠 (§13-1 · ADR-0699)
    [...box.children].filter(n => n.textContent === node.textContent).forEach(dropToast);
    while (box.children.length >= TOAST_MAX) dropToast(box.firstElementChild);
    node.style.animationDuration = `${TOAST_MS}ms`;
    box.appendChild(node);
    toastTimers.set(node, setTimeout(() => node.remove(), TOAST_MS));
}

/* ═══════════ 셸 ═══════════ */

function openTab(id) {
    // 화면을 옮기면 분해함과 탐험 지점 창을 닫는다 (ADR-0184 · ADR-0585 · ADR-0673).
    state.tab = id; clearBagSel(); clearBookCube(); state.cmArm = null; state.exSel = null; state.exArm = null;
    state.exWatch = null;   // 탐험 탭 버튼은 언제나 지도 — 판 관전은 부대 칸 · 지점 창 [보기]가 연다 (ADR-1401)
    // 원정은 스테이지, 대장간은 강화에서 연다 (ADR-0661 · ADR-0962).
    if (id === 'expedition') state.exp = 'idle';
    if (id === 'forge') { state.forgeTab = 'up'; state.forgeItem = null; }
    mmGuideEnter(id);   // 첫 장 메인미션 길 안내의 탭 단계 — 그 탭이면 보기를 맞추고 다음 테두리로 (ADR-1378)
    render();
    // 결투장에 들어오면 남의 방어 편성을 받는다 (SCREEN_DESIGN §1 「온라인 데모」 · ADR-1042).
    if (id === 'arena') arenaPull(false, true);
    if (id === 'tagMatch' && G && SYS.game.limitsOf(G).presets >= 3) { tagSync(); tagPull(); }
}

const languagePicker = createLanguagePicker(async code => {
    try { await setLang(code); }
    catch { flash('ui.langError'); return; }
    render();
});

function renderShell() {
    const languageFocus = languagePicker.element.contains(document.activeElement) ? document.activeElement : null;
    // 프롤로그도 시작 화면과 같은 셸이다 (§3-1) — 탭 바도 자원 띠도 없다. 게임 화면은 'game' 하나뿐
    const pre = state.screen !== 'game';
    $('#app').classList.toggle('pregame', pre);
    // 프롤로그는 위 줄(브랜드 · 상단바)도 없다 — 장면 그림이 한 장 전체를 쓴다 (§3-1 · style.css `#app.pregame.prologue` · ADR-1398)
    $('#app').classList.toggle('prologue', state.screen === 'prologue');
    $('#app').classList.toggle('bt-max', !pre && state.btMax && onBattleScreen());   // 관전 최대화 — 탭 열을 접는다 · 위 줄은 남는다 (style.css `#app.bt-max` · ADR-1060)
    $('#app').classList.remove('booting');   // 첫 그리기 전의 셸 — 빈 브랜드 · 상단바 · 내비가 안 비친다 (index.html · ADR-0349)

    const nav = $('.nav');
    nav.innerHTML = '';
    // 안 지은 건물의 탭은 흐리고 **눌러도 안 들어간다** [2026-09-23 · SCREEN_DESIGN §1 · ADR-0311] — 누르면 지을 건물을 플래시로 말한다 · 판정은 `constructionState`
    const cs = !pre && G ? SYS.game.constructionState(G) : null;
    const tabOpen = cs ? cs.tabs : {};
    // 할 일 점 [2026-10-16 · §1 · ADR-0637] — 하면 꺼지는 일이 기다리는 탭 · 흐린 탭엔 안 단다(그 자리는 자물쇠) · 그리기 사이는 `refreshNavTodo`
    const todo = !pre && G ? SYS.game.navTodo(G, now()) : {};
    // 묶음마다 누를 수 없는 머리 한 줄이 먼저 선다 [2026-10-09 · §1 · ADR-0554] — 묶음 사이 간격은 머리의 윗여백(style.css `.nav-grp`)
    if (!pre) for (const [grp, ids] of NAV_GROUPS) {
        nav.appendChild(el('div', 'nav-grp', t(`nav.grp.${grp}`)));
        for (const id of ids) {
            const shut = tabOpen[id] === false;
            // 흐린 탭은 오른쪽 끝에 닫힌 자물쇠(잠김 베일과 같은 그림 · 이름과 같은 회색으로 같이 흐린다) [2026-09-28 사용자 지시 · §1]
            // 이름 왼쪽에 아이콘 — 백색 실루엣을 이름 글자색 마스크로 칠한다 · 이름과 한 칸이라 같이 흐린다 [2026-11-02 사용자 지시 · §1 · ADR-1028]
            const src = M.NAV_ICON(id === 'battlefields' ? 'arena' : id);
            const lbl = `<span class="nav-lbl"><i class="nav-ic" aria-hidden="true" style="-webkit-mask-image:url('${src}');mask-image:url('${src}')"></i><span class="nav-text">${t(`nav.${id}`)}</span></span>`;
            const active = id === state.tab || (id === 'battlefields' && Object.hasOwn(SPECIAL_BATTLES, state.tab));
            const b = el('button', `${active ? 'on' : ''}${shut ? ' dim' : ''}${!shut && todo[id] ? ' todo' : ''}`,
                shut ? `${lbl}<span class="nav-lock">${lockIcon(true)}</span>` : lbl);
            b.dataset.tab = id;
            b.setAttribute('aria-label', t(`nav.${id}`));
            b.setAttribute('aria-disabled', String(shut));
            // 흐린 탭에 올리면 누를 때의 플래시와 같은 한 줄 (§1 · ADR-1181)
            if (shut) { const a = unbuiltArgs(cs, id); if (a) lockTip(b, t(...a)); }
            if (active) b.setAttribute('aria-current', id === state.tab ? 'page' : 'location');
            b.onclick = shut ? () => flashUnbuilt(cs, id) : () => {
                openTab(id);
                if (id === 'battlefields') $('.battlefield-card')?.focus({ preventScroll: true });
            };
            nav.appendChild(b);
        }
    }
    if (!pre) {
        // 세이브가 있으면 부팅이 곷장 게임으로 들어오므로, 시작 화면(새 게임·덮어쓰기)으로 돌아가는 문은 여기 하나다
        const nb = el('button', 'b-newgame', t('ng.h'));
        nb.onclick = beginNewGame;
        nav.appendChild(nb);
    }

    const r = G?.resources;
    // `data-res` — 관전이 떠 있는 동안 라운드 정산이 **이 숫자만** 갈아 끼운다(재생기를 걷지 않는다 · R89 · `refreshGold`)
    // 자원은 **골드 하나** — 가루 · 낙인은 상단바에 안 선다 (2026-09-24 사용자 지시 · ADR-0319)
    // 골드 = **주화 그림 + 수량** · 「골드」 글자는 안 쓴다 — 올리면 「골드」 한 줄 (우편함과 같은 작은 툴팁 · ADR-1202)
    $('.resources').innerHTML = pre || !r ? '' : `
        <span><i class="res-top-ico res-gold">${M.RES_ART.gold}</i><b data-res="gold">${r.gold.toLocaleString()}</b></span>`;
    const goldTop = $('.resources [data-res="gold"]')?.parentElement;
    if (goldTop) {
        goldTop.setAttribute('aria-label', t('res.gold'));
        bindTipNode(goldTop, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${t('res.gold')}</div>`));
    }

    // 메인미션 — 골드 바로 오른쪽 두루마리 (§2 「메인미션」 · ADR-1232) · 종 — 그 오른쪽 · 우편함 — 종 오른쪽 (두루마리 · 종 · 편지봉투 · ADR-1427) ·
    //   게임 화면이면 늘 선다 · 우편이 있으면 개수 배지 (§2 「상단바」 · ADR-0732)
    if (!pre && G) {
        $('.resources').appendChild(mainMission.mount());
        mainMission.paint();
        $('.resources').appendChild(notifications.mount());
        notifications.paint();
        $('.resources').appendChild(mailButton());
    } else { notifications.reset(); mainMission.reset(); }
    languagePicker.paint();
    $('.resources').appendChild(languagePicker.element);
    // Admin — 누르면 아래에 판이 열린다 · 누르기만으론 안 넣는다 (devadmin.js · SCREEN_DESIGN §10-3 · 2026-10-23 · R332). Unlock(건물로 막힌 것이 열린 척)은 devadmin 이 든다.
    //   [Add] 줄은 세이브를 만진다 — 모자란 만큼 채운다: 골드 `admin_gold` · 재료 `admin_materials`(파견처 산출물 전 단계 + 가루 · 낙인) · 책 `admin_books`(책이 되는 스킬 전부 · ADR-1198)
    //   · 영웅 1명(메인 직업 랜덤 · `admin_hero_level` · Unlock 과 무관 — 로스터 자리만 본다). 판이 없으면 흐린다 · 배포 주소에는 안 선다(ADR-0751)
    const top = (bag, k, n) => { if ((bag[k] ?? 0) < n) bag[k] = n; };
    const add = f => G ? () => { f(); save(); } : null;
    const AB = D.balance;
    if (DEV_HOST) mountAdmin($('.resources'), render, {
        gold: { n: AB.admin_gold, run: add(() => top(G.resources, 'gold', AB.admin_gold)) },
        materials: { n: AB.admin_materials, run: add(() => {
            G.materials ??= {};
            for (const { id } of SYS.game.materialsState(G).items) top(G.materials, id, AB.admin_materials);
            top(G.resources, 'stigma', AB.admin_materials);   // 가루는 재료 사다리(위 줄 · v43 · R373)
        }) },
        books: { n: AB.admin_books, run: add(() => {
            G.books ??= {};
            for (const { id } of SYS.skill.list) if (SYS.skill.bookable(id)) top(G.books, id, AB.admin_books);
        }) },
        // 작전 카드 — 카드마다 · 등급마다 가방(새 카드)에 `admin_tactic_cards` 장까지 [2026-11-26 사용자 「Admin에서 전술카드 추가하는기능도 넣어줘봐」 · SCREEN_DESIGN §10-3]
        tactics: { n: AB.admin_tactic_cards, run: add(() => {
            G.tacticBag ??= {};
            for (const c of SYS.tactic.cards) for (const g of SYS.tactic.GRADES) top(G.tacticBag, SYS.tactic.keyOf(c.id, g), AB.admin_tactic_cards);
        }) },
        hero: { n: AB.admin_hero_level, full: !!G && G.heroes.length >= SYS.game.limitsOf(G).roster, run: add(() => SYS.game.adminHero(G, null, AB.admin_hero_level)) },
        // 만렙 영웅 — 별 시험용(별 0개 · 경험치 0 으로 선다) [2026-11-11 사용자 「50레벨 영웅 주는 기능 넣어봐 Hero Random Lv30 아래에」 · SCREEN_DESIGN §10-3]
        heroCap: { n: AB.hero_level_cap, full: !!G && G.heroes.length >= SYS.game.limitsOf(G).roster, run: add(() => SYS.game.adminHero(G, null, AB.hero_level_cap)) },
    });
    // 아트 스타일 고르개는 상단바에 안 선다 — ⚙ 설정 첫 줄 · 도감에 있다 [2026-10-06 사용자 지시 · SCREEN_DESIGN §2-2]
    // 원정 플레이 시간 — ⚙ 바로 왼쪽 · 게임 화면에서만 [2026-09-25 · SCREEN_DESIGN §2 · ADR-0356 · 2026-10-05 · ADR-0514]. `data-exp-time` — 앱 시계가 눈금마다 이 숫자만 갈아 끼운다(`refreshExpTime`)
    if (!pre && G) $('.resources').appendChild(el('span', 'exp-time', `${t('ui.expTime')}<b data-exp-time>${fmtExpTime(G.expMs)}</b>`));
    // ⚙ — 판의 탭 셋: 설정(스킬 이펙트 · 피격 반응 — 속은 여기 `settingsBody`) · Palette(배경 · 글자 색을 눈으로 맞추는 개발 장치)
    //   [2026-09-28 사용자 지시 · SCREEN_DESIGN §2-2 · ADR-0414] · Save(세이브 슬롯 셋 — 개발 장치 · 2026-10-23 · §10-4 · ADR-0738)
    //   Save 의 불러오기 = 이어 하기와 같은 길 + 자동 저장을 그 내용으로 덮는다(거기서부터 자동 저장이 다시 갱신된다) · 못 열면 지금 판을 그대로 둔다
    //   배포 주소는 설정 탭 하나뿐이다 — Palette · Save 는 개발 환경에서만 (§2-2 · ADR-0751)
    mountDevPalette($('.resources'), { label: t('set.h'), body: settingsBody }, !DEV_HOST ? [] : [saveSlotsTab({
        hasGame: () => !!G,
        snapshot: () => SYS.game.serialize(G, now()),
        canLoad: s => SYS.game.canLoad(s),
        restore: s => {
            const prev = G;
            if (!continueGame(s)) { G = prev; return false; }
            save(); render();
            return true;
        },
    })], { palette: DEV_HOST });

    // crumb — 게임 밖 화면 이름만 선다 · 게임 화면엔 없다(지금 탭은 탭 내비의 고른 칸이 든다) — 비면 자리를 안 잡아 원정 세그먼트가 왼쪽 끝에 붙는다
    //   [2026-10-21 사용자 지시 · SCREEN_DESIGN §2 · ADR-0686 — 0353 의 「가장 긴 탭 이름만큼 폭」을 대체 · style.css `.crumb:empty`]
    $('.crumb').textContent = !pre || state.screen === 'menu' ? '' : state.screen === 'prologue' ? t('pro.h') : t('ng.h');
    // 원정 세그먼트 — **모든 탭에 선다** [2026-09-24 사용자 지시 · SCREEN_DESIGN §2 · §4 · ADR-0353] — 다른 일을 하다가도 부대 상태 · 끝난 원정이 보이고 누르면 그리로 간다.
    //   원정 탭이 닫혀 있으면(건물 표) 안 선다 — 갈 곳이 없다
    const seg = $('.tab-seg');
    seg.innerHTML = '';
    if (!pre && G && tabOpen.expedition !== false) seg.appendChild(expNavBox());
    mountMobileShell({ pre, tab: state.tab });
    if (languageFocus && languageFocus.getClientRects().length) languageFocus.focus({ preventScroll: true });
}

/* ── 첫 클리어 상자 · 우편함 (SCREEN_DESIGN §2 「상단바」 · §6 · ADR-0731 · ADR-0732 · ADR-0742 · ADR-0743 · R328 · R333) ── */

/** 우편함 카드 자리 — 늘 깔리는 칸 수 · 한 줄의 카드 수(한 줄에 한 장). 빈 자리는 흐린 편지봉투 · 넘치면 판 안에서 스크롤 (ADR-0743 · ADR-0748 · ADR-0989) */
const MAIL_SLOTS = 5, MAIL_COLS = 1;

/** 상자가 어느 칸 · 어느 단의 것인가 — 「1-2 II · 노말」(칸이 하나인 장소는 칸 번호를 안 단다) */
function boxFrom(b) {
    const z = D.stages[b.stageId];
    const one = z && D.stageList.filter(s => s.chapter === z.chapter && s.stage_num === z.stage_num).length === 1;
    const stage = z ? `${z.chapter}-${z.stage_num}${one ? '' : ` ${M.roman(z.cell)}`}` : String(b.stageId);
    return { stage, diff: L(D.difficulties[b.difficulty]?.name ?? D.difficultyList[0]?.name) };
}
/** 상자 그림 — 상자 + 왼쪽 위 부위 표식(무기 · 갑옷 빈 칸 실루엣 — `mock.slotArt` · ADR-0742) */
const boxImg = kind => `<img src="${M.CLEAR_BOX_ART}" alt="" draggable="false">`
    + (M.slotArt(kind) ? `<img class="box-kind" src="${M.slotArt(kind)}" alt="" draggable="false">` : '');
/** 상자 이름 — 등급 낱말 + 종류 「하급 무기 상자」 · 칸 툴팁 · 우편함 카드 · 리포트가 같이 쓴다 · 등급이 없는 옛 리포트는 하급 (ADR-0776) */
const boxName = b => t('box.named', { tier: t(`box.tier.${b.tier ?? 'low'}`), box: t(`box.${b.kind ?? 'weapon'}`) });

/** 상자 하나를 깐다 — **보고 있는 영웅**에게 맞는 장비 하나가 그 영웅의 레벨로 나온다 · 플래시가 장비 이름을 등급 색으로 (ADR-0742) */
function openBoxCell(h, it) {
    const r = SYS.game.openBox(G, it.uid, h?.uid);
    if (!r.ok) { flash(`ch.err.${r.err}`); return; }
    save();
    const got = itemOf(r.item);
    flash('box.opened', { name: `<span style="color:${rarity(got.rarity).color}">${L(got.name)}</span>` });
}

/** 보관 칸의 상자 한 칸 — 상자 그림 + 왼쪽 위 부위 표식 + 오른쪽 아래 `×n`(등급 테두리 · 레벨 · 강화 배지 없음) ·
 *  **까는 길은 우클릭 [사용] 하나** — 칸 클릭은 안 깐다 (§6 · ADR-0731 · ADR-0733 · ADR-0742) */
function boxCell(cell, it, h, where, moding, onPick) {
    const { kind, tier, n } = it.box;
    cell.classList.add('box');
    cell.innerHTML = `<span class="inv-icon">${boxImg(kind)}</span><span class="inv-lv">×${n}</span>`;
    // 툴팁 = 이름 / 선 아래 「{보고 있는 영웅}에게 맞는 Lv {레벨} 무기」 + 나오는 희귀도 「매직 ~ 레어」 — 까면 무엇이 나오나만 ·
    //   물약 카드와 같은 모양 · 같은 폭 (ADR-0742 · ADR-0776 · 툴팁은 효과만 · §6)
    const pair = SYS.game.boxRarities(tier);
    const word = r => `<span style="color:${rarity(r).color}">${L(rarity(r))}</span>`;
    const tip = () => {
        const lines = (h ? `<div class="muted">${t('box.for', { hero: L(h.name), lv: h.level, part: t(`box.part.${kind}`) })}</div>` : '')
            + (pair ? `<div class="muted">${t('box.rarity', { lo: word(pair[0]), hi: word(pair[1]) })}</div>` : '');
        return el('div', 'tip-card box-tip', `<div class="tip-effect-head"><div class="tip-name">${boxName(it.box)}</div></div>`
            + (lines ? `<div class="tip-effect-summary">${lines}</div>` : ''));
    };
    bindTipNode(cell, tip, { actions: moding ? null : () => itemActions(h, it), side: where === 'bag' ? 'left' : null });
    if (!moding) bindStoreDrag(cell, where, it);
    cell.onclick = (e) => {
        if (formDragEnded) return;
        hideTip();
        if (state.bagSelMode) cubeToggle(it);                   // 분해함엔 안 오른다 — 거절 플래시
        else if (e.ctrlKey || e.metaKey) sendAcross(where, it);
        else if (onPick) { flash('ch.err.sealed'); return; }    // 대장간 고르기 — 까기 전엔 장비가 아니다
        else return;                                            // 그냥 클릭은 아무 일도 없다 — 우클릭 [사용]으로 깐다 (ADR-0733)
        render();
    };
    cell.oncontextmenu = e => {
        e.preventDefault();
        if (moding || isTouchInput()) return;
        hideTip();
        const pt = stagePoint(e);
        state.itemMenu = { uid: it.uid, hero: h?.uid ?? null, x: pt.x, y: pt.y };
        render();
    };
    return cell;
}

/** 상단바 편지봉투 — 우편이 있으면 오른쪽 위 개수 배지 · 누르면 우편함 창 (ADR-0732) */
function mailButton() {
    const n = (G.mail ?? []).length;
    const b = el('button', `mail-btn${n ? ' has' : ''}`, `<img src="${M.MAIL_ART}" alt="" draggable="false">${n ? `<span class="mail-n">${n}</span>` : ''}`);
    bindTipNode(b, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${t('mail.h')}</div>`));
    b.setAttribute('aria-label', t('mail.h'));
    b.onclick = () => openModal('mail');
    return b;
}

// 알림은 우편과 다른 버튼이다. 순수 상태 판정은 game.notificationState, 펼침·반짝임만 UI에 산다 (ADR-0969).
const notifications = createNotifications({
    read: () => G && state.screen === 'game' && !frozen
        ? { owner: G, model: SYS.game.notificationState(G, now()) } : null,
    describe: item => {
        if (item.kind === 'offline') {
            const { gained, gold, shards, books, tempers = 0, awayMs, productionMs, materialProductionMs = productionMs } = item.receipt;
            const materials = Object.entries(gained);
            const amounts = materials.map(([id, n]) => [resName(id), n]);
            amounts.push([t('res.gold'), gold], [t('dp.out.shard'), shards], [t('ch.bag.book'), books]);
            // 대장간 줄 — 붙인 담금질 수 (R612 · §2 「재접속 생산 안내」 · ~~장비 · 물약~~ R574 — 옛 내역의 두 칸은 안 읽는다)
            amounts.push([t('lf.tempers'), tempers]);
            const detail = amounts.filter(([, n]) => n > 0)
                .map(([name, n]) => t('nt.offline.gain', { name, n: n.toLocaleString() })).join(' · ');
            const away = fmtDuration(awayMs);
            const limit = materials.length ? materialProductionMs : productionMs;
            // 담금질만 들어왔으면 시간 상한 줄을 안 쓴다 — 대장간 줄은 붙일 칸 수가 상한이다 (R612)
            const timed = materials.length || gold || shards || books;
            let meta = timed && awayMs > limit ? t('nt.offline.capped', { away, time: fmtDuration(limit) }) : t('nt.offline.away', { away });
            if (materials.length && (gold || shards || books) && materialProductionMs !== productionMs) {
                meta = t('nt.offline.split', { away, material: fmtDuration(materialProductionMs), time: fmtDuration(productionMs) });
            }
            return { title: t('nt.kind.offline'), detail, meta };
        }
        if (item.id === 'retryPreparation') return {
            title: t('nt.guide.retryPreparation'),
            detail: t('nt.retry.detail', { party: M.roman(item.target.preset),
                stage: D.stages[item.target.stageId] ? stageTitle(D.stages[item.target.stageId]) : item.target.stageId,
                n: item.target.attempts }),
        };
        if (!item.kind) return { title: t(`nt.guide.${item.id}`) };
        let detail = '';
        if (item.kind === 'commission') {
            const card = SYS.game.commissionState(G).cards.find(c => c.no === item.target.commission);
            if (card) detail = commissionGoal(card);
        } else if (item.kind === 'explore') detail = `${exSpotName(item.target.chapter, item.target.spot)} · ${t(`ex.res.${item.target.outcome}`)}`;   // 지점 · 판정 (ADR-1404)
        else if (item.kind === 'join') {
            const join = SYS.game.joinState(G, now()).list.find(j => j.no === item.target.join);
            if (join) detail = L(join.hero.name);
        } else if (item.kind === 'mastery') {
            const hero = heroById(item.target.hero);
            if (hero) detail = t('nt.mastery.detail', { hero: L(hero.name), level: hero.level, n: item.points });
        }
        return { title: t(`nt.kind.${item.kind}`), detail };
    },
    navigate: item => {
        if (item.kind === 'mastery') {
            const fresh = SYS.game.notificationState(G, now()).items.find(current => current.id === item.id);
            if (!fresh) { render(); return; }
            item = fresh;
            state.heroUid = item.target.hero;
            state.btNoPick = false;
        }
        if (item.id === 'retryPreparation') {
            const fresh = SYS.game.notificationState(G, now()).guide;
            if (fresh?.id !== item.id || fresh.target.preset !== item.target.preset
                || fresh.target.stageId !== item.target.stageId || fresh.target.difficulty !== item.target.difficulty) {
                render(); return;
            }
            item = fresh;
            state.heroUid = item.target.hero;
            state.invNo = item.target.preset;
            state.btNoPick = false;
        }
        state.tab = item.tab; clearBagSel(); state.cmArm = null; state.exArm = null; state.exSel = null;
        state.modal = null; state.modalBack = null; state.autoArm = false;
        if (item.tab === 'expedition') state.exp = 'idle';
        if (item.target?.building) state.cnPick = item.target.building;
        if (item.target?.join) state.joinCard = item.target.join;
        if (item.target?.chapter) state.exSel = { chapter: item.target.chapter, spot: item.target.spot };
        // 탐험 판 결과 — 그 편성의 결과 카드를 연 채 · 열면 본 것 (§8-4 · ADR-1404)
        if (item.kind === 'explore' && item.target?.preset) { state.exWatch = null; exResultOpen(item.target.preset, false); }
        if (item.kind === 'mastery') state.modal = 'skill';
        render();
        const target = item.target?.commission
            ? document.querySelector(`.cm-card[data-commission="${item.target.commission}"]`)
            : item.target?.building ? document.querySelector('.cn-side')
            : item.target?.join ? document.querySelector('.tv-join-card')
            : item.tab === 'tavern' ? document.querySelector('.cm-board') : null;
        if (target) {
            target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            target.classList.remove('notification-target');
            void target.offsetWidth;
            target.classList.add('notification-target');
            target.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
        }
    },
    hideTip,
    lockIcon: () => lockIcon(true),
    readDismissed: owner => loadNotificationDismissed(`${owner.seed}:${owner.createdAt}`),
    writeDismissed: (owner, ids) => writeNotificationDismissed(`${owner.seed}:${owner.createdAt}`, ids),
});
/* 메인미션 [2026-11-17 · R524 · SCREEN_DESIGN §2 「메인미션」 · ADR-1232] — 판정 · 기록 · 받기는 game_logic(`mainMissionState` · `mainMissionSync` · `mainMissionClaim`).
   화면은 이름 · 보상 칩 · 튜토리얼 세 줄의 길 안내만 정한다 (미션에 [바로가기]는 없다 · ADR-1466) */
/** 미션 이름 — 「{어디}에서 {무엇을} 하기」 · 어디 = 그 미션을 하는 탭의 메뉴 이름(`mmTabOf` · 튜토리얼 길 안내가 가는 탭과 같다 · ADR-1420) ·
 *  무엇은 조건이 정한다(장소 보스 = 장소 이름 · 건물 = 건물 이름 · 연구소 줄 = 줄 이름) */
function mmLabel(m) {
    const where = t(`nav.${mmTabOf(m)}`);
    if (m.cond === 'clear') { const row = D.stages[m.target]; return t('mm.c.clear', { where, place: row ? L(placeName(row)) : String(m.target) }); }
    if (m.cond === 'build') return t(m.need > 1 ? 'mm.c.buildRank' : 'mm.c.build', { where, building: buildingName(m.target), n: m.need });
    if (m.cond === 'count' || m.cond === 'event' || m.cond === 'spot') return t(`mm.c.${m.cond}.${m.target}`, { where });
    if (m.cond === 'reg') { const p = labPostOf(m.target); return t('mm.c.reg', { where, line: p ? t(p.label) : m.target }); }
    return t(`mm.c.${m.cond}`, { where, n: m.need });
}
const mmPotionName = id => { const p = (D.potions ?? []).find(x => x.id === id); return p ? L({ ko: p.ko, en: p.en, zh: p.zh }) : id; };
/** 보상 줄 — 그림 + 수 · 그림에 올리면 이름 (상단바 골드 · 재료 칸과 같은 작은 툴팁 · ADR-1202 · 1205) */
function mmRewards(rw) {
    const box = el('span', 'mission-rewards');
    const img = src => (src ? `<img src="${src}" alt="" draggable="false">` : '');
    const chip = (art, n, name) => {
        const c = el('span', 'mission-rw', `${art}<b>${n.toLocaleString()}</b>`);
        c.setAttribute('aria-label', `${name} ${n}`);
        bindTipNode(c, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${name}</div>`));
        box.appendChild(c);
    };
    if (rw.gold) chip(`<i class="res-top-ico res-gold">${M.RES_ART.gold}</i>`, rw.gold, t('res.gold'));
    for (const [id, n] of Object.entries(rw.materials)) chip(img(M.materialIcon(id)) || (M.RES_ART[resKind(id)] ?? ''), n, resName(id));
    for (const [id, n] of Object.entries(rw.potions)) chip(potionImg(id), n, mmPotionName(id));
    for (const kind of ['weapon', 'armor']) if (rw.boxes[kind]) chip(boxImg(kind), rw.boxes[kind], boxName({ kind, tier: 'low' }));
    if (rw.books) chip(img(M.buildingThumb('library', 'sq')), rw.books, t('mm.book'));
    if (!box.childNodes.length) box.appendChild(el('span', 'mission-none', t('mm.none')));
    return box;
}
/** 미션에 [바로가기]는 없다 [2026-11-30 사용자 「바로가기 걷자 극초반 강제 튜토리얼만 넣고」 · SCREEN_DESIGN §2 「메인미션」 · ADR-1466] —
 *  미션 이름이 「어디(탭)에서 무엇을 하기」라 자리는 이름이 말한다. 길 안내는 1장 튜토리얼 세 줄(`MM_TUTORIAL`)만 — 첫 줄은 새 게임 첫 화면에서 저절로 서고(`mmAutoTutorial`),
 *  둘째 · 셋째 줄과 놓친 안내는 두루마리 아래 팻말이 세운다(이 함수 · ADR-1490 · ADR-1491) */
function mmTutorialGo(m) {
    if (MM_TUTORIAL[m.id] && !m.met) mmGuideMenu(m);
}
/** 원정 미션의 단 · 편성 — 노말 단(메인미션 판정이 노말 기록만 본다) · 두 부대면 안 나간 편성 · 단을 못 바꾸면 false */
function mmDepartBase(m) {
    const base = D.difficultyList[0].id;
    if (G.difficulty !== base && !SYS.game.selectDifficulty(G, base).ok) return false;
    if (m.cond === 'runs' && state.battles[G.preset]) {
        const idle = Array.from({ length: SYS.game.limitsOf(G).expeditions }, (_, i) => i + 1).find(no => !state.battles[no]);
        if (idle) SYS.game.selectPreset(G, idle);
    }
    return true;
}
/** 원정 미션의 장소 — 장소 보스면 그 장소(열렸으면) · 아니면 지금 갈 수 있는 맨 앞 장소(안 깬 칸이 있는 첫 열린 장소 · 다 깼으면 마지막 열린 장소) · 없으면 null */
function mmPlace(m) {
    const open = p => SYS.game.stageUnlocked(G, p.cells[0].stage_id);
    let place = m.cond === 'clear' ? D.places.find(p => p.cells.some(z => z.stage_id === m.target)) : null;
    if (!place || !open(place)) {
        const reach = D.places.filter(open);
        place = reach.find(p => p.cells.some(z => SYS.game.stageUnlocked(G, z.stage_id) && !SYS.game.stageCleared(G, z.stage_id))) ?? reach.at(-1);
    }
    return place ?? null;
}
/** 미션을 하는 탭 — 조건(과 대상)이 정한다 */
function mmTabOf(m) {
    const byTarget = { count: { upgrade: 'forge', gamble: 'tavern', explore: 'explore', tacticEquip: 'party' },
        event: { hire: 'tavern', book: 'library', equip: 'character', mastery: 'character', take: 'tavern', sell: 'shop', potion: 'shop', salvage: 'character' } };
    return byTarget[m.cond]?.[m.target]
        ?? { battle: 'expedition', runs: 'expedition', clear: 'expedition', build: 'research', fame: 'tavern', reg: 'resource', spot: 'explore' }[m.cond]   // ~~research~~ — 연구 미션째 걷음 (R618 · ADR-1478)
        ?? 'expedition';
}
/* 첫 장 길 안내 [2026-11-25 · SCREEN_DESIGN §2 「메인미션」 · ADR-1378] — 화면을 옮겨 주지 않는다.
   탭 내비의 그 탭에 테두리(탭 단계 — 설정이 켜져 있으면 화면이 어둡고 테두리 자리만 밝다 · 어둠은 탭 안의 단계까지 따라간다 · ADR-1380) → 그 탭을 누르면 보기만 맞추고 고르는 것은 유저가 누른다.
   튜토리얼 세 줄만 선다 — 저절로(`mmAutoTutorial`) · 팻말(`mmTutorialGo`) (ADR-1466 — 미션 [바로가기]를 걷었다) · `mmMenuFirst` 는 완료 판(첫 장 줄)의 판정에 남는다 */
const mmMenuFirst = m => m.chapter === SYS.game.mainMissionState(G).list[0]?.chapter;
/* 1장 튜토리얼 [2026-11-25 사용자 「원정, 건설, 연구소를 먼저해 나머지는 자유로」 · SCREEN_DESIGN §2 「메인미션」 · ADR-1381] — 메인미션 1장의 첫 셋(원정 · 건설 · 연구소 등록).
   ~~넷째 줄 「연구」~~ — 연구 미션째 걷었다 (2026-11-30 · R618 · ADR-1478)
   길 안내에 어둠 · 설명 말풍선이 같이 서고, 다음 미션이면 두루마리 아래에 팻말이 걸린다(`main_mission.js`).
   값 = 단계 — [밝은 자리가 든 판, 말풍선 문구 `mm.tut.<미션>.<단계>`(`mm.` 으로 시작하면 그 키 그대로), 머리 키(없으면 그 탭 이름)] · 앞에서부터 처음 맞는 것 */
const MM_TUTORIAL = {
    c1_depart: [['.nav', 'tab'], ['.fp-side', 'send'], ['.zone', 'place']],
    c1_storage: [['.nav', 'tab'], ['.cn-go', 'build'], ['.cn-lot', 'lot']],
    c1_reg: [['.nav', 'tab'], ['.lab-strip', 'hero'], ['.dp-card', 'line']],   // 띠의 영웅 → 자원 행의 빈 칸으로 끈다 (ADR-1456 — ~~등록 창 [적용]~~)
};
// 두루마리 아래 팻말이 걸리는 줄 — 튜토리얼 셋 · 그 뒤 첫 장 줄은 팻말 없이 채우면 완료 판만 (2026-11-26 · ADR-1417 · ~~넷째 줄 「연구」~~ 미션째 걷음 — R618 · ADR-1478)
const MM_SIGN = new Set(Object.keys(MM_TUTORIAL));
function mmGuideMenu(m) {
    mmGuideStart(m);
    render();
    document.querySelector('.mission-guide')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
/** 첫 장 길 안내를 세운다 — 그리기는 부르는 쪽이 한다(팻말 · 새 게임의 첫 화면) */
function mmGuideStart(m) {
    const tab = mmTabOf(m);
    state.modal = null; state.modalBack = null; state.autoArm = false;
    state.btMax = false;   // 관전 최대화가 탭 열을 접어 두었으면 편다 — 누를 탭이 보여야 한다
    const menu = state.tab !== tab;
    // 어둠 · 말풍선(`coach`)은 튜토리얼 줄만 — 탭 안의 단계까지 테두리를 따라간다 (ADR-1380 · ADR-1381) · 어둠은 설정이 끌 수 있고 말풍선은 남는다
    const coach = !!MM_TUTORIAL[m.id];
    mmGuide = { owner: G, id: m.id, tab, first: true, menu, from: state.tab, coach, dim: coach && missionDim };
    if (!menu) mmArrive(m);
}
/** 다음 미션이 튜토리얼 줄이면 그 길 안내를 저절로 세운다 — 새 게임의 첫 화면(첫 줄 · ADR-1462)에서만.
 *  둘째 · 셋째 줄은 앞 줄을 받아도 팻말만 걸리고 팻말을 눌러야 선다 [2026-12-01 사용자 「받기 누르면 건설에서 창고짓기가 또 바로 시작하는데?」 · 「연구소도 팻말 눌러야 뜨게 해」 · ADR-1490 · ADR-1491] */
function mmAutoTutorial() {
    const m = SYS.game.mainMissionState(G).current;
    if (m && !m.met && MM_TUTORIAL[m.id]) mmGuideStart(m);
}
/** 첫 장 길 안내 — 그 탭에 들어설 때 **탭의 보기만** 맞춘다(원정 = 노말 단 · 그 장소의 챕터 · 대장간 = 강화 · 캐릭터 = 창고 장비 칸 · 연구소 = 줄 보기).
 *  고르는 것(건물 · 줄 · 출정 창)은 유저가 누른다 */
function mmArrive(m) {
    mmGuide.menu = false;
    const tab = mmGuide.tab;
    if (tab === 'expedition') {
        state.exp = 'idle';
        if (mmDepartBase(m)) { const place = mmPlace(m); if (place) state.expChapter = place.chapter; }
        save();   // 단 · 편성을 골랐으면 그 선택이 세이브 값이다 (`idlePartyGo` 와 같다)
    }
    if (tab === 'forge') state.forgeTab = 'up';
    if (tab === 'character') state.stashTab = 'equip';
    // ~~연구소 = 줄 보기 / 지점 보기~~ — 오른쪽은 늘 고른 줄이다 (ADR-1478)
}
/** 탭을 눌러 옮길 때(`openTab`) — 탭 단계의 그 탭이면 들어선 것 · 다른 탭이면 안내를 걷는다 */
function mmGuideEnter(id) {
    if (!mmGuide?.menu || mmGuide.owner !== G) return;
    const m = id === mmGuide.tab ? SYS.game.mainMissionState(G).list.find(x => x.id === mmGuide.id) : null;
    if (m && !m.met) mmArrive(m); else mmGuide = null;
}
/* 길 안내 테두리 [2026-11-17 · ADR-1251 · 튜토리얼 세 줄만 — ADR-1466] — 화면 상태(세이브 아님). 그리기 끝 · 1초 눈금마다 다시 붙인다(그리기가 DOM 을 갈아 끼운다).
   그 미션을 채우거나 · 다른 탭으로 가거나 · 다른 게임이 되면 걷힌다. 여러 번 눌러야 하는 미션은 앞 단계가 끝나면 다음 것을 찾는다(행동 버튼 → 고르는 칸)
   `first` · 탭 단계 `menu`(누른 자리 `from` 에 머무는 동안) · 어둠 `dim` · 말풍선 `coach` 를 든다 (ADR-1378) */
let mmGuide = null;   // {owner, id, tab, first?, menu?, from?, coach?(튜토리얼 말풍선), dim?, sel?(말풍선이 보던 단계의 선택자 — 바뀌면 스크롤)}
/* 첫 원정 안내가 남은 동안 [2026-12-01 사용자 「원정쪽 설명 얼추 다 끝나고 떠야해」 · SCREEN_DESIGN §4-2 「첫 원정 안내」 · §2 「메인미션」 · ADR-1487] —
   첫 줄 완료 판이 안 선다(`lessonHold` → 메인미션 `hold`) · ~~새 게임으로 들어온 판이면 관전 화면 밖이 안 눌린다(`lessonLock`)~~ — 걷었다 (2026-12-01 사용자 「일단 … 삭제해봐」 · ADR-1498).
   끝 = 마지막 장면의 [다음](재생기 `onLessonEnd` · ADR-1496) · 장면이 남은 채 런이 끝나면 그때(못 본 장면은 버린다 — 1초 눈금이 완료 판을 세운다) */
const lessonLeft = B => !!B?.combatLessons && B.combatLessons.step !== 'done' && B.endedAt == null;
const lessonHold = () => !!G && Object.values(state.battles).some(lessonLeft);
/** 길 안내가 짚을 자리 — 튜토리얼 세 줄(`MM_TUTORIAL`)의 조건만 · 앞에서부터 처음 보이는 것 (ADR-1466 — 다른 조건의 자리는 [바로가기]와 같이 걷었다) */
function mmGuideSelectors(m) {
    switch (m.cond) {
        case 'battle': {   // 출정 창이 열렸으면 [보내기] · 아니면 그 장소 줄
            const place = mmPlace(m);
            return ['.fp-side .form-actions .btn.primary', ...(place ? [`.zone[data-place="${place.cells[0].stage_id}"]`] : [])];
        }
        case 'build': {    // 그 건물 부지 → 골랐으면 [건설]
            const lot = `.cn-lot[data-building="${m.target}"]`;
            return document.querySelector(`${lot}.pick`) ? ['.cn-go', lot] : [lot];
        }
        // 위 띠의 안 앉은 영웅 카드 → (다 앉았으면) 그 줄의 빈 칸 → 그 행 카드 — 끌어 앉히는 것은 유저 (ADR-1456)
        case 'reg': return ['.lab-strip .hs-card[data-uid]:not(.seated)', `.dp-seat.empty:not(.locked)[data-line="${m.target}"]`, `.dp-card[data-lines~="${m.target}"]`];
    }
    return [];
}
function applyMissionGuide() {
    let target = null;
    if (mmGuide && (mmGuide.owner !== G || state.screen !== 'game')) mmGuide = null;
    // 채웠고 아직 안 받은 튜토리얼 줄 — 다음 자리는 팻말 완료 판의 [받기] · 그 줄의 행동 자리는 끝났으니 탭을 옮겨도 남는다 (ADR-1388)
    const m = mmGuide ? SYS.game.mainMissionState(G).list.find(x => x.id === mmGuide.id) : null;
    const done = !!(m?.met && !m.got && mmMenuFirst(m));   // 첫 장 줄 전부 — 완료 판이 선다 (ADR-1413)
    // 탭 단계 — 누른 자리(`from`)를 떠나 그 탭에 다른 길로 들어섰으면 들어선 것(보기는 안 맞춘다) · 다른 탭이면 걷는다
    if (!done && mmGuide?.menu && state.tab !== mmGuide.from) {
        if (state.tab === mmGuide.tab) mmGuide.menu = false; else mmGuide = null;
    }
    if (!done && mmGuide && !mmGuide.menu && state.tab !== mmGuide.tab) mmGuide = null;
    let hit = null;
    if (mmGuide) {
        if (!m || (m.met && !done)) mmGuide = null;
        else for (const sel of done ? ['.mission-tut-claim'] : mmGuide.menu ? [`.nav button[data-tab="${mmGuide.tab}"]`] : mmGuideSelectors(m)) {
            target = [...document.querySelectorAll(sel)].find(n => n.getClientRects().length) ?? null;
            if (target) { hit = sel; break; }
        }
    }
    for (const n of document.querySelectorAll('.mission-guide')) if (n !== target) n.classList.remove('mission-guide');
    target?.classList.add('mission-guide');
    // 튜토리얼의 어둠 · 말풍선은 테두리를 따라간다 — 누를 것이 화면에서 사라지면 끝 · 단계가 바뀌면 그 자리가 보이게 끌어온다 (ADR-1380 · ADR-1381)
    //   줄을 채워 완료 판 [받기]로 넘어가면 어둠 · 말풍선은 끝난다 — 받기 단계는 테두리만 (ADR-1429)
    if (mmGuide?.coach) {
        if (!target || done) { mmGuide.coach = false; mmGuide.dim = false; }
        else if (hit !== mmGuide.sel) { mmGuide.sel = hit; target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    }
    paintMissionDim(mmGuide?.dim ? target : null);
    paintMissionCoach(mmGuide?.coach ? target : null);
    paintMissionRing(target);
}
/* 길 안내 테두리 [ADR-1434] — 누를 것에는 표지(`.mission-guide`)만 달고 선은 한 장(#stage) 직속 맨 위 층에 따로 긋는다(style.css `.mission-ring`) —
   부모의 넘침 자르기 · 이웃 칸 · 창 · 툴팁에 안 가린다 · 입력은 지나간다. 매 프레임 누를 것의 사각형을 읽어 바뀐 때만 옮기고 어둠 · 말풍선도 같이 맞춘다 ·
   누를 것이 스크롤 판 밖으로 다 나가면 숨긴다(걸쳐 있으면 자르지 않고 다 그린다 — 대장간 선택선과 같은 규칙) · 문서에서 빠지면 다음 그리기가 새 자리를 잡을 때까지 숨긴다 */
let mmRingNode = null, mmRingTarget = null, mmRingClips = [], mmRingKey = '', mmRingFrame = 0;
function paintMissionRing(target) {
    const st = $('#stage');
    if (!target || !st) {
        cancelAnimationFrame(mmRingFrame); mmRingFrame = 0;
        mmRingNode?.remove(); mmRingNode = null; mmRingTarget = null; mmRingClips = []; mmRingKey = '';
        return;
    }
    if (target !== mmRingTarget) {
        mmRingTarget = target; mmRingKey = '';
        // 자를 수 있는 조상(스크롤 판)만 미리 모은다 — 매 프레임 조상 전부의 계산된 스타일을 읽지 않게
        mmRingClips = [];
        for (let p = target.parentElement; p && p !== st; p = p.parentElement) {
            const cs = getComputedStyle(p), x = /auto|scroll|hidden|clip/.test(cs.overflowX), y = /auto|scroll|hidden|clip/.test(cs.overflowY);
            if (x || y) mmRingClips.push([p, x, y]);
        }
    }
    mmRingNode ??= el('div', 'mission-ring');
    mmRingNode.setAttribute('aria-hidden', 'true');
    if (mmRingNode.parentNode !== st) st.appendChild(mmRingNode);
    if (!mmRingFrame) syncMissionRing();
}
/** 길 안내 테두리가 누를 것 바깥으로 벌어지는 가장 큰 몫(px) — style.css `.mission-ring` 의 숨 쉬기 `border-image-outset` 끝값(10px)과 같아야 한다 (ADR-1497) */
const MM_RING_REACH = 10;
function syncMissionRing() {
    mmRingFrame = 0;
    const g = mmRingTarget;
    if (!g || !mmRingNode) return;
    if (!g.isConnected) { mmRingNode.hidden = true; mmRingKey = ''; }
    else {
        const b = g.getBoundingClientRect(), key = `${b.left} ${b.top} ${b.width} ${b.height}`;
        if (key !== mmRingKey) {
            mmRingKey = key;
            let { left, right, top, bottom } = b;
            for (const [p, x, y] of mmRingClips) {
                const c = p.getBoundingClientRect();
                if (x) { left = Math.max(left, c.left); right = Math.min(right, c.right); }
                if (y) { top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); }
            }
            mmRingNode.hidden = right <= left || bottom <= top;
            if (!mmRingNode.hidden) {
                const r = stageRect(g), st = $('#stage');
                // 한 장 가장자리에 붙은 누를 것(왼쪽 탭 열 등) — 바깥으로 벌어지는 몫이 한 장 밖으로 안 나가게 안쪽으로 들인다 (ADR-1497)
                const E = MM_RING_REACH, W = st?.offsetWidth ?? Infinity, H = st?.offsetHeight ?? Infinity;
                const L = Math.max(r.left, E), T = Math.max(r.top, E), R = Math.max(L + 1, Math.min(r.right, W - E)), Bt = Math.max(T + 1, Math.min(r.bottom, H - E));
                Object.assign(mmRingNode.style, { left: `${L}px`, top: `${T}px`, width: `${R - L}px`, height: `${Bt - T}px` });
            }
            if (mmDimNode) paintMissionDim(g);
            if (mmCoachNode) paintMissionCoach(g);
        }
    }
    mmRingFrame = requestAnimationFrame(syncMissionRing);
}
/* 첫 장 길 안내의 어둠 [ADR-1378 · ADR-1380] — 한 장(#stage) 직속 구멍 하나가 테두리 자리에 서고 둘레를 큰 그림자로 덮는다(style.css `.mission-dim`).
   입력은 그대로 지나간다 · 테두리 밖을 누르거나 `Esc` 면 그 미션 안내 동안 어둠만 걷힌다(테두리는 남는다) */
let mmDimNode = null;
function paintMissionDim(target) {
    const st = $('#stage');
    if (!target || !st) { mmDimNode?.remove(); mmDimNode = null; return; }
    mmDimNode ??= el('div', 'mission-dim');
    mmDimNode.setAttribute('aria-hidden', 'true');
    if (mmDimNode.parentNode !== st) st.appendChild(mmDimNode);
    mmDimNode.classList.toggle('over', !!target.closest('#modal'));   // 창 안의 버튼이면 창 위로 — 창도 같이 어둡다 (ADR-1380)
    const s = st.getBoundingClientRect(), r = target.getBoundingClientRect(), k = s.width / st.offsetWidth || 1;
    Object.assign(mmDimNode.style, { left: `${(r.left - s.left) / k}px`, top: `${(r.top - s.top) / k}px`, width: `${r.width / k}px`, height: `${r.height / k}px` });
}
/* 1장 튜토리얼 설명 말풍선 [ADR-1381] — 한 장(#stage) 직속 · 밝은 자리 옆(아래 → 위 → 오른쪽 → 왼쪽 중 한 장 안에 드는 쪽 · 탭 내비면 오른쪽 먼저) ·
   머리 = 그 탭 이름 · 본문 = 그 단계의 문구 · 입력은 그대로 지나간다(style.css `.mission-coach`) */
let mmCoachNode = null;
function paintMissionCoach(target) {
    const st = $('#stage');
    const steps = target && mmGuide && MM_TUTORIAL[mmGuide.id] ? MM_TUTORIAL[mmGuide.id] : [];
    const [, step, head] = steps.find(([sel]) => target.closest(sel)) ?? [];
    if (!step || !st) { mmCoachNode?.remove(); mmCoachNode = null; return; }
    const key = step.startsWith('mm.') ? step : `mm.tut.${mmGuide.id}.${step}`;
    mmCoachNode ??= el('div', 'mission-coach');
    mmCoachNode.setAttribute('role', 'status');
    if (mmCoachNode.dataset.key !== key || mmCoachNode.dataset.lang !== lang()) {
        mmCoachNode.dataset.key = key; mmCoachNode.dataset.lang = lang();
        mmCoachNode.replaceChildren(el('b', '', t(head ?? `nav.${mmGuide.tab}`)), el('div', '', t(key)));
    }
    if (mmCoachNode.parentNode !== st) st.appendChild(mmCoachNode);
    // 두루마리 · 미션 판 단계 — 판(상단바 안 · z 49)이 말풍선보다 위라 판 위로 올린다 (ADR-1382)
    const slot = !!target.closest('.mission-slot');
    mmCoachNode.classList.toggle('over', slot);
    // 자리는 한 장 좌표(배율을 되돌린 px) — 테두리가 벌어지는 몫 + 어둠 구멍 여백만큼 띄운다
    const s = st.getBoundingClientRect(), k = s.width / st.offsetWidth || 1, r = target.getBoundingClientRect();
    const x = (r.left - s.left) / k, y = (r.top - s.top) / k, w = r.width / k, h = r.height / k;
    const W = st.offsetWidth, H = st.offsetHeight, bw = mmCoachNode.offsetWidth, bh = mmCoachNode.offsetHeight, gap = 14, edge = 8;
    const fitX = v => Math.min(Math.max(v, edge), W - bw - edge), fitY = v => Math.min(Math.max(v, edge), H - bh - edge);
    const spots = {
        below: [fitX(x + w / 2 - bw / 2), y + h + gap, y + h + gap + bh <= H - edge],
        above: [fitX(x + w / 2 - bw / 2), y - gap - bh, y - gap - bh >= edge],
        right: [x + w + gap, fitY(y + h / 2 - bh / 2), x + w + gap + bw <= W - edge],
        left: [x - gap - bw, fitY(y + h / 2 - bh / 2), x - gap - bw >= edge],
    };
    // 탭 내비 · 두루마리 · 미션 판이면 오른쪽 먼저 — 두루마리 아래엔 팻말이 걸리고 판 아래엔 받을 카드가 있다 (ADR-1382)
    const order = slot || target.closest('.nav') ? ['right', 'below', 'above', 'left'] : ['below', 'above', 'right', 'left'];
    const [left, top] = spots[order.find(o => spots[o][2]) ?? order[0]];
    Object.assign(mmCoachNode.style, { left: `${left}px`, top: `${top}px` });
}
function dropMissionDim(e) {
    if (!mmGuide?.coach) return;
    if (e.type === 'keydown' ? e.key !== 'Escape' : e.target instanceof Element && e.target.closest('.mission-guide')) return;   // 테두리를 누르면 어둠 · 말풍선은 다음 자리로 (ADR-1380)
    mmGuide.coach = false; mmGuide.dim = false;
    paintMissionDim(null); paintMissionCoach(null);
}
document.addEventListener('pointerdown', dropMissionDim, true);
document.addEventListener('keydown', dropMissionDim, true);
// 판을 스크롤하면 밝은 자리 · 말풍선을 다시 맞추는 것은 테두리의 프레임 따라가기(`syncMissionRing`)가 같이 한다 (ADR-1434)
/** 받기 — 받은 뒤 저장 · 상자가 창고에 못 들어가 우편함으로 갔으면 그렇게 말한다 */
function mmClaim(ids) {
    let n = 0, mail = false, err = null;
    for (const id of ids) {
        const r = SYS.game.mainMissionClaim(G, id);
        if (r.ok) { n++; mail ||= r.reward.boxes.some(b => b.mail); } else err ??= r.err;
    }
    if (n) save();
    flash(n ? (mail ? 'mm.claimedMail' : 'mm.claimed') : `mm.err.${err}`);
    // 받아도 다음 줄 길 안내는 저절로 안 선다 — 두루마리 아래 팻말을 누르면 선다 (ADR-1490 · ADR-1491)
    render();
}
const mainMission = createMainMission({
    read: () => {
        if (!(G && state.screen === 'game' && !frozen)) return null;
        const fresh = SYS.game.mainMissionSync(G);   // 한 번 채운 줄은 남긴다 — 조건이 꺼질 수 있는 줄(등록 · 동시 원정)이 있어 새로 채우면 곧바로 저장
        if (fresh.length) save();
        return { owner: G, model: SYS.game.mainMissionState(G), fresh };
    },
    label: mmLabel,
    rewards: mmRewards,
    claim: id => mmClaim([id]),
    claimAll: ids => mmClaim(ids),
    guide: mmTutorialGo,   // 팻말 누름 — 튜토리얼 줄의 길 안내를 다시 세운다 (ADR-1466)
    guides: m => !!MM_TUTORIAL[m.id],
    hideTip,
    // 판을 열어 본 다음 미션 — 빨간 점을 지운다 · 브라우저에 게임별로 (종의 확인 기록과 같은 자리 · ADR-1245)
    readSeen: owner => loadMissionSeen(`${owner.seed}:${owner.createdAt}`),
    writeSeen: (owner, id) => writeMissionSeen(`${owner.seed}:${owner.createdAt}`, id),
    tutorial: mmMenuFirst,   // 첫 장 줄이면 채웠을 때 완료 판 — 첫 장을 다 받을 때까지 (ADR-1413 · 어둠 · 말풍선은 `MM_TUTORIAL` 줄만)
    sign: m => MM_SIGN.has(m.id),   // 팻말은 튜토리얼 셋 (ADR-1381 · ADR-1417 · ~~「연구」~~ ADR-1478)
    toggled: applyMissionGuide,   // 판을 열고 닫으면 테두리 · 어둠 · 말풍선을 바로 옮긴다 — 판 안의 [모두 받기]를 가리키는 연구 길 (ADR-1382)
    hold: lessonHold,             // 첫 원정 안내가 남은 동안 두루마리 아래엔 아무것도 안 걸린다 (ADR-1487)
});

/**
 * 우편함 창 [ADR-0748] — **우편 한 통 = 카드 한 장**: 왼쪽 첨부 칸(인벤토리 칸과 같은 상자 칸 · ×1) · 가운데 상자 이름(굵게) + 「칸 · 난이도 첫 클리어」 ·
 * 오른쪽 받을 부대 + [받기]. 카드 자리는 `MAIL_SLOTS` 칸이 `MAIL_COLS` 줄로 늘 깔리고(빈 자리 = 흐린 편지봉투 · 오래된 우편이 앞 · ADR-0743)
 * 넘치면 판 안에서 스크롤. 맨 아래 띠 = 왼쪽 「우편 n통」 · 오른쪽 [모두 받기](우편이 없으면 흐리다)
 */
function mailBody() {
    const body = el('div', 'mail-body');
    const list = G.mail ?? [];
    const grid = el('div', 'mail-grid');
    grid.style.setProperty('--mail-cols', MAIL_COLS);
    grid.style.setProperty('--mail-rows', Math.ceil(MAIL_SLOTS / MAIL_COLS));
    for (const m of list) {
        const card = el('div', 'mail-card');
        card.appendChild(el('div', 'inv-cell filled box mail-att', `<span class="inv-icon">${boxImg(m.kind)}</span><span class="inv-lv">×1</span>`));
        card.appendChild(el('div', 'mail-info', `<div class="mail-title">${boxName(m)}</div><div class="mail-from">${m.mission ? t('mail.fromMission') : t('mail.from', boxFrom(m))}</div>`));
        const side = el('div', 'mail-side', `<span class="mail-to">${t('pt.preset', { n: M.roman(m.no) })}</span>`);
        const b = el('button', 'btn sm', t('mail.claim'));
        b.onclick = () => {
            const r = SYS.game.claimMail(G, m.id);
            if (!r.ok) flash(`ch.err.${r.err}`); else save();
            render();
        };
        side.appendChild(b);
        card.appendChild(side);
        grid.appendChild(card);
    }
    for (let i = list.length; i < MAIL_SLOTS; i++) grid.appendChild(el('div', 'mail-card empty', `<img src="${M.MAIL_ART}" alt="" draggable="false">`));
    body.appendChild(grid);
    const foot = el('div', 'mail-foot', `<span class="mail-count">${t('mail.count', { n: list.length })}</span>`);
    const all = el('button', 'btn primary mail-all', t('mail.claimAll'));
    all.disabled = !list.length;
    all.onclick = () => {
        const r = SYS.game.claimAllMail(G);
        if (r.n) { save(); flash('mail.claimed', { n: r.n }); }
        if (r.left) flash('ch.err.bagFull');
        render();
    };
    foot.appendChild(all);
    body.appendChild(foot);
    return body;
}

function render() {
    // 숨긴 탭은 그리지 않는다 — 보는 사람이 없다. 시계는 앱이 계속 밀고, 돌아오는 순간 한 번 그린다(`onVisibility` · ADR-0102)
    if (document.hidden) return;
    captureMobileFocus();
    if (stopForgeSelection) { stopForgeSelection(); stopForgeSelection = null; }
    if (state.tab !== 'shop' || state.screen !== 'game' || state.bagSelMode) state.shopSell.clear();
    if (state.tab !== 'character' || state.screen !== 'game') state.skOrderOpen = null;   // 스킬 우선순위 판은 캐릭터 탭을 떠나면 접힌다 (ADR-1215)
    if (state.tab !== 'party' || state.screen !== 'game') state.potCfgOpen = false;      // 물약 설정 판은 편성 탭을 떠나면 접힌다 (ADR-1346)
    if (stopRaid) { stopRaid(); stopRaid = null; }
    notifications.capture(); mainMission.capture();
    clockRender = false;      // 무엇 때문에 그리든 지금 상태를 그린다 — 미뤄 둔 앱 시계 그리기는 여기서 풀린다 (ADR-0338)
    bagStale = false;         // 관전 보관 칸도 새로 선다 (ADR-0341)
    invWatchPrev = state.invWatch; state.invWatch = 0;   // 이번 그리기가 관전 보관 칸을 그리면 다시 선다 (ADR-0521)
    // 보관 칸 우클릭 메뉴는 탭 본문 밖(한 장 바로 아래)에 선다 — 본문과 함께 안 지워지므로 여기서 걷는다 (`itemMenuPanel` · ADR-0451)
    document.querySelectorAll('#stage > .item-menu, #stage > .item-menu-back').forEach(n => n.remove());
    // 관전 중 재렌더(가방 클릭 · 언어 전환 · 세그먼트 이동)면 재생 위치를 받아 뒀다가 다음 mount 에 넘긴다 — 처음부터 다시 틀지 않는다 (2026-08-27)
    if (stopArena) { const pos = stopArena(); if (arenaWatching) arenaWatching.resume = pos; stopArena = null; arenaWatching = null; }
    if (stopBattle) { const pos = stopBattle(); if (state.battle) state.battle.resume = pos; stopBattle = null; }
    stopExploreWatch();       // 탐험 판 관전도 같은 길 — 재생 위치는 그 판의 핸들이 받는다 (ADR-1401)
    applyDocumentLang();
    M.applyDocumentFace();
    M.applyDocumentBg();
    if (G) {
        if (!heroById(state.heroUid)) state.heroUid = G.heroes[0]?.uid ?? null;
        if (!(state.tab === 'expedition' && expScreen() === 'battle')) state.btNoPick = false;   // 비운 장착 대상은 관전을 떠나면 풀린다 (ADR-0849)
        // 레벨업 반짝임의 본 레벨 — 처음 보는 영웅은 지금 레벨을 본 것으로 친다 · 게임이 바뀌면 새로 연다 (ADR-0440).
        //   영웅은 그리기를 거친 뒤에야 파티에 들어 레벨이 오르므로(고용 · 편성은 클릭 → 그리기) 첫 레벨업 전에 여기서 적힌다
        if (state.lvSeenOf !== G) { state.lvSeenOf = G; state.lvSeen = {}; }
        for (const h of G.heroes) state.lvSeen[h.uid] ??= h.level;
    }
    if (state.btMax && !onBattleScreen()) state.btMax = false;   // 최대화는 관전을 떠나면 풀린다 — 탭 열이 걷힌 채 다른 화면이 서지 않게 (ADR-1059)
    $('#app').classList.toggle('mobile-battle-details', state.mobileBattleDetails);
    renderShell();
    const main = $('.main');
    // 박스 안 스크롤 위치 — 다시 그려도 남는다 (SCREEN_DESIGN §2 「박스」 · ADR-0097). 박스는 매번 새로 서므로 `data-keep` 이름으로 되찾는다
    const kept = new Map([...main.querySelectorAll('[data-keep]')].map(n => [n.dataset.keep, n.scrollTop]));
    const helpInput = main.querySelector('.help-search-input');
    const helpFocus = helpInput && document.activeElement === helpInput
        ? { start: helpInput.selectionStart, end: helpInput.selectionEnd } : null;
    const helpControl = main.querySelector('.help-tab:focus, .help-body:focus')?.id;
    const helpTabsLeft = main.querySelector('.help-tabs')?.scrollLeft;
    main.innerHTML = '';
    // 씬 1~3 은 게임 없이 선다 — 시작 파티 고르기 앞이다 (§3-1 · ADR-1389)
    if (state.screen === 'prologue' && (G || state.proScene < PRO_CHAPTER_AT)) renderPrologue(main);
    else if (state.screen === 'menu') renderMenu(main);
    else if (state.screen === 'start' || !G) renderStart(main);
    // 안 지은 건물의 탭도 **제 화면**을 편다 — 건설 화면은 건설 탭에만 선다 (§1 · ADR-0308)
    else ({
        // 키 순서 = 탭 바 순서 (TABS) — 읽는 사람이 화면과 대조할 수 있게 맞춰 둔다
        expedition: renderExpedition,
        explore: renderExplore,
        party: renderParty,
        character: renderCharacter,
        research: renderResearch,
        tavern: renderTavern,
        shop: renderShop,
        forge: renderForge,
        library: renderLibrary,
        resource: renderResource,
        battlefields: renderBattlefields,
        colosseum: renderColosseum,
        arena: renderArena,
        tagMatch: renderTagMatch,
        codex: renderCodex,
        help: renderHelp,
        lab: renderLab,
    })[state.tab](main);
    mountMobileContent(main);
    // 암전에서 떠오르기 — 새 게임 · 프롤로그를 오가는 넘김마다 새로 선 판(장면 · 고르기 · 게임 화면)이 어둠에서 떠오른다 · 한 번 쓰고 끈다 (§3-1 · ADR-1396)
    if (state.proFade) { for (const n of main.children) n.classList.add('pro-in'); state.proFade = false; }
    for (const n of main.querySelectorAll('[data-keep]')) if (kept.has(n.dataset.keep)) n.scrollTop = kept.get(n.dataset.keep);
    const helpTabs = main.querySelector('.help-tabs');
    if (helpTabs && helpTabsLeft !== undefined) helpTabs.scrollLeft = helpTabsLeft;
    if (helpFocus) {
        const input = main.querySelector('.help-search-input');
        if (input) { input.focus({ preventScroll: true }); input.setSelectionRange(helpFocus.start, helpFocus.end); }
    } else if (helpControl) {
        const control = document.getElementById(helpControl);
        if (control && !control.hidden && !control.disabled) control.focus({ preventScroll: true });
    }
    // 관전 최대화는 판 안 크기를 재서 메인 배율을 잡는다 — 켜고 끌 때 · 판이 다시 설 때(로그 열 · 언어) 한 장을 다시 맞춘다 (ADR-1066)
    const mobileCombat = !!main.querySelector('.bt-page > .battle-panel');
    $('#app').classList.toggle('mobile-combat', mobileCombat);
    if (!mobileCombat) {
        state.mobileBattleDetails = false;
        $('#app').classList.remove('mobile-battle-details');
    }
    if (isMobileLayout() || $('#app').classList.contains('bt-max') || $('#stage')?.style.width) fitStage();
    if (state.itemMenu && G) itemMenuPanel();   // 보관 칸 우클릭 메뉴 — 본문 뒤에 선다 (ADR-0451)
    renderModal();
    mountMobileModal();
    hideTip();
    applyMissionGuide();   // 튜토리얼 길 안내의 테두리 — 새로 선 DOM 에 다시 붙인다 (ADR-1251 · ADR-1466)
    stopForgeSelection = mountForgeSelection();
}

/**
 * 창 레이어 (SCREEN_DESIGN §2 · §7) — 탭 위에 겹쳐 뜨는 판 하나. 한 번에 한 장만 뜬다.
 * **닫는 길이 셋**인 이유는 창이 화면을 덮기 때문이다: 닫기 버튼 · 판 바깥 클릭 · `Esc`(bindEsc).
 * 창 안에서 랭크를 찍으면 render() 가 통째로 다시 돌지만 `state.modal` 이 남아 있어 **창은 열린 채**다 (§7).
 */
const MODALS = {
    skill: { title: 'nav.skill', body: skillTreeBody },
    // 전직의 방 — 도서관 전직의 방 칸의 [입장]이 연다 · `side` = 누른 갈래의 마스터리 판이 창 오른쪽에 붙는 카드 (SCREEN_DESIGN §17 · ADR-1187 · 되살림 ADR-1262)
    advance: { title: 'tr.room.title', body: advanceRoomBody, side: advanceRoomSide, cls: 'advance-room-modal', gone: () => !G || !heroById(state.heroUid) },
    // 해고 — 되돌릴 수 없어서 두 번 누르게 한다 (SCREEN_DESIGN §3 · §6). 대상 영웅은 캐릭터 탭이 이미 골랐다
    dismiss: { title: 'ch.dismiss', body: dismissBody },
    // 스킬 덮어쓰기 확인 — 도서관 읽기 줄의 [덮어쓰기]가 연다 · 머리 줄 없이 문장 + 답 둘(출정 확인 창과 같다) · 그새 덮어쓰기가 아니게 되면 닫힌다 (SCREEN_DESIGN §17 · ADR-1020)
    bookOverwrite: { bare: true, body: bookOverwriteBody, gone: () => !G || !bookOverwriteOf() },
    // 별 넣기 확인 — 능력치 줄의 [+] 가 연다 · 되돌릴 수 없어서 두 번 누르게 한다 · 그새 쓸 별 · 줄이 사라지면 닫힌다 (SCREEN_DESIGN §6 · ADR-1043)
    starSpend: { bare: true, body: starSpendBody, gone: () => !G || !starSpendOf() },
    // 새 게임 덮어쓰기 확인 — 시작 파티 고르기의 [게임 시작]이 연다 · 머리 줄 없이 문장 + 답 둘 · 고르기 화면을 떠나면 닫힌다 (SCREEN_DESIGN §3 · ADR-1437)
    ngOverwrite: { bare: true, body: ngOverwriteBody, gone: () => state.screen !== 'start' },
    // ~~스킬 우선순위 창 `skillOrder`~~ — 같은 날 [우선순위] 바로 아래 작은 판으로 옮겼다(SCREEN_DESIGN §6 · ADR-1215 — `skillOrderPop`)
    /* 출정 — 스테이지를 누르면 뜨는 창 [2026-09-10 사용자 지시 · ADR-0084 · SCREEN_DESIGN §4-1].
       옛 접이식 전진 패널이 통째로 이 창이 됐다. `head` 를 주는 첫 창이다 — 제목이 i18n 키 하나가 아니라
       **고른 스테이지의 신원**(죄종 · Ch-스테이지 이름 · 레벨)이기 때문이다:
       접이식이 바로 위 행에 붙어 말하던 「어느 지역의 편성인가」를 창에서는 머리가 든다 */
    //   고른 칸이 사라지면 닫힌다(`gone`) — 다른 부대의 런이 바퀴를 넘어 `runBattle` 이 고른 칸을 걷는다(R354 · DEV_PLAN §4 #90)
    //   `vars` = 판에 거는 CSS 변수 — 고른 칸의 장 색 · 장소 그림(겉모양 `D2 Min` 의 머리 띠가 읽는다 · §10-5 · ADR-0902)
    // `wf-sin-*` = 머리 띠 아랫줄 낡은 선의 장 색 그림 (D2 Min · ADR-1479)
    depart: { head: departHead, body: departBody, cls: () => `depart-box wf-sin-${chapterOf(D.stages[state.expStage].chapter)?.sin ?? 'wrath'}`, vars: departVars, gone: () => !D.stages[state.expStage] },
    // 출정 확인 — 다른 일을 하던 영웅이 낀 편성을 [보내기] 했을 때만 뜬다 · [취소]는 출정 창으로 돌아간다 (SCREEN_DESIGN §4-1 · ADR-0467)
    //   **머리 줄이 없다**(`bare`) [2026-09-30 사용자 지시 「보내기 글자는 지워」 · 「x버튼삭제」] — 제목도 닫기 X 도 없이 문장과 버튼 둘만 선다 · 바깥 · `Esc` 는 닫는다
    departConfirm: { bare: true, body: departConfirmBody, gone: () => !D.stages[state.expStage] },
    // 탐험 [부르기] 확인 — 모은 것 · 표를 잃는다(되돌릴 수 없다 · §3) · 출정 확인 창과 같은 상자 · 그 판이 그새 끝났으면 닫힌다 (§8-4 · ADR-1400)
    exRecall: { bare: true, body: exRecallBody, gone: () => !G || !exRunOf(state.exRecallNo) },
    // 탐험 결과 카드 — 그 편성의 마지막 판 결과 · 열면 본 것(`exploreSeen`) (§8-4 · ADR-1404)
    exResult: { head: exResultHead, body: exResultBody, cls: 'exr-modal', gone: () => !G || !G.exploreResults?.[state.exResultNo - 1] },
    // 멈춤 창 — 다른 탭이 세이브를 썼다 (SCREEN_DESIGN §2-1). `lock` 인 창은 닫는 길이 없다 — 이것 하나뿐인 의도된 예외다:
    //   닫을 수 있으면 멈춘 탭이 다시 저장해 다른 탭의 진행을 덮는다
    frozen: { title: 'cl.frozen.h', body: frozenBody, lock: true },
    // 계정 멈춤 창 — 다른 브라우저 · PC 가 같은 계정으로 게임을 열었다(늦게 연 쪽이 이긴다 · SCREEN_DESIGN §2-1 「계정」 · ADR-1263) · 위 멈춤 창과 같은 손
    frozenAcct: { title: 'cl.frozen.acctH', body: frozenBody, lock: true },
    // 계정 만들기 · 계정으로 불러오기 — 설정 계정 줄 · 메뉴 셋째 버튼이 연다 (§2-1 「계정」 · ADR-1263)
    acctNew: { title: 'acct.newH', body: acctNewBody, cls: 'acct-modal' },
    acctLogin: { title: 'acct.loginH', body: acctLoginBody, cls: 'acct-modal' },
    // 자동 분해 — 인벤토리 도구 줄 [자동 분해] · 출정 창 자동 분해 칸 [바꾸기]가 연다 (SCREEN_DESIGN §6 · ADR-0717 · item_design §6-5)
    //   머리 = 「자동 분해 · Party I」(부대 하나의 규칙) · `cls` 는 머리 글씨를 줄인다(2026-09-21 사용자 지시) · 출정 창에서 열었으면 닫을 때 돌아간다(`modalBack`)
    autoSalvage: { head: autoSalvageHead, body: autoSalvageBody, cls: 'auto-modal' },
    // 도박장 — 선술집 의뢰 오른쪽 칸의 [입장]이 연다 (SCREEN_DESIGN §8-1 · ADR-0322) · 속은 3×3 슬롯(ADR-0331)
    gamble: { title: 'gb.h', body: gambleBody, cls: 'gb-modal' },
    // ~~가입 희망 창(`join`)~~ — 2026-10-19 걷었다: 수색 얼굴은 출처와 무관하게 선술집 셋째 칸을 그 영웅의 카드로 켠다 (ADR-0671)
    // ~~파견 관전(`dpWatch`)~~ — 2026-10-18 연구소에서 영웅 배치를 걷어 창째 없앴다 (ADR-0665)
    // 자원 미니게임 — 연구소 단의 [미니게임]이 연다 (SCREEN_DESIGN §8 · ADR-0532) · 머리 = 열린 단계마다 탭 · 열린 단계가 없으면 닫힌다(`gone`)
    mg: { head: mgHead, body: mgBody, cls: 'mg-modal', gone: () => !mgCur() },
    // ~~연구소 줄 등록 창(`labReg`)~~ — 2026-11-30 걷었다: 위 띠에서 칸으로 끌어 바로 앉힌다 (ADR-1456 — ~~ADR-1154 고르고 [적용]~~)
    // 연구소 수색 손실 확인 — 끌어 놓은 순간 수색 칸의 시계 · 찾아 든 영웅을 잃으면 한 번 묻는다 · 새 게임 덮어쓰기 확인 창과 같은 상자 (SCREEN_DESIGN §8 · §3 · ADR-1456)
    labLoss: { bare: true, body: labLossBody, gone: () => !G || !state.labMove || state.tab !== 'resource' },
    labDuelParty: { title: 'lab.duel.party.title', body: labDuelPartyBody, cls: 'lab-duel-party-modal', gone: () => !G || state.tab !== 'lab' || state.lab.tool !== 'duel' },
    // 작전 카드 가방 — 편성 탭 카드(든 칸 · 빈 칸)를 누르면 그 칸에 넣을 가방이 뜬다(어느 칸이든 같은 가방 · 2026-11-27) · 장착 · 분해 (SCREEN_DESIGN §15 · ADR-1384) · 편성 탭을 떠나면 닫힌다
    tacticBag: { head: tacticBagHead, body: tacticBagBody, cls: 'tcb-modal', gone: () => !G || state.tab !== 'party' || !state.tcSlot },
    // 작전 카드 합성 — 가방 창 「새 카드」 머리의 [합성]이 연다 · 닫으면 가방 창으로 돌아간다(`modalBack`) · 에픽 이상은 룰렛 (SCREEN_DESIGN §15 · ADR-1443 · R611)
    tacticSynth: { head: tacticSynthHead, body: tacticSynthBody, cls: 'tcb-modal tcs-modal', gone: () => !G || state.tab !== 'party' },
    // 친구와 전투 목록 — 콜로세움 레일의 [친구와 전투]가 연다 · 찾기 줄 + 목록(SCREEN_DESIGN §1 · ADR-1042) · 한 사람을 고르면 닫힌다(친선전 상대)
    arenaUsers: { title: 'ar.users', body: arenaUsersBody, cls: 'ar-users-modal' },
    // 리그 창 — 콜로세움 리그 카드의 [전체 리그]가 연다 · 보기 전용 (SCREEN_DESIGN §1 「리그 창」 · ADR-1046)
    arenaLeagues: { title: 'ar.leagues', body: arenaLeaguesBody, cls: 'ar-leagues-modal', gone: () => !G },
    // 우편함 — 상단바 골드 오른쪽 편지봉투가 연다 (SCREEN_DESIGN §2 「상단바」 · ADR-0732 · R328)
    mail: { title: 'mail.h', body: mailBody, cls: 'mail-modal' },
    // 도감 전체 버프 — 도감 몬스터 챕터 줄 오른쪽 [전체 버프]가 연다 · 보기 전용 (SCREEN_DESIGN §9 · ADR-1279)
    codexBuffs: { title: 'cx.buff.btn', body: codexBuffsBody, cls: 'cx-buff-modal', gone: () => !G },
};

function renderModal() {
    const layer = $('#modal');
    let m = MODALS[state.modal];
    // 속이 사라진 창은 닫는다 — 파견 관전 창의 앉은 자리가 전부 빈 경우 (ADR-0415)
    if (m?.gone?.()) { state.modal = null; m = null; }
    layer.hidden = !m;
    layer.innerHTML = '';
    if (!m) return;
    // `cls` — 판 크기를 창이 정한다(안 주면 내용 폭). 로그 창(.bw-box)이 같은 자리에서 쓰던 장치다
    const cls = typeof m.cls === 'function' ? m.cls() : m.cls;   // 함수면 창을 열 때 정한다 — 출정 창의 장 색 (ADR-1479)
    const box = el('div', `modal-box${cls ? ` ${cls}` : ''}`);
    if (m.vars) for (const [k, v] of Object.entries(m.vars())) box.style.setProperty(k, v);
    const head = el('div', 'modal-head');
    // `head` 를 주면 제목 줄을 통째로 갈아 끼운다 — 안 주면 i18n 키 하나가 든다(창 대부분이 이쪽이다)
    const modalHints = { skill: 'skills', advance: 'advance', dismiss: 'dismiss', frozen: 'frozen', frozenAcct: 'frozen', gamble: 'gamble', arenaUsers: 'users', mail: 'mail' };
    if (!m.bare) head.appendChild(m.head ? m.head() : helpHeading('h2', '', t(m.title), modalHints[state.modal] ?? 'help'));
    // 이름 하나뿐인 머리 = 패널 제목 크기 + 머리 아래 판 전폭 선 (§2 창 레이어 · ADR-0744) — 갈아 끼우는 머리는 제 규칙을 든다
    if (!m.head) head.classList.add('plain');
    // 닫기는 **정사각 X 하나**다 — 모든 창에 같은 모양·같은 자리 (2026-09-01 사용자 지시 · SCREEN_DESIGN §2).
    // 글리프는 언어를 안 타므로 `ui.close` 는 title 로 간다 — 문구가 사라진 게 아니라 자리를 옮겼다
    if (!m.lock && !m.bare && !m.noCloseButton) {
        const x = el('button', 'btn modal-x', '×');
        x.title = t('ui.close');
        x.setAttribute('aria-label', t('ui.close'));
        x.onclick = closeModal;
        head.appendChild(x);
    }
    if (!m.bare) box.appendChild(head);   // `bare` — 머리 줄째 없는 창(출정 확인 창 · ADR-0467)
    box.appendChild(m.body());
    // `side` — 창 오른쪽에 붙는 카드(없으면 null) · 창과 한 줄(`.modal-pair`)로 서고 높이가 같다 · 닫는 길은 창과 같다 (ADR-1187)
    const side = m.side?.();
    if (side) {
        const pair = el('div', 'modal-pair');
        pair.appendChild(box);
        pair.appendChild(side);
        layer.appendChild(pair);
    } else layer.appendChild(box);
    /* 판 **바깥**을 눌렀을 때만 닫는다 — 판 안의 클릭이 올라와도 닫히면 랭크 한 번 찍고 창이 사라진다.
       ⚠ **누른 자리와 뗀 자리가 둘 다 바깥**이어야 한다 [2026-09-10] — 클릭 하나만 보면 **판 안에서 시작한 드래그**가
       바깥에서 끝났을 때 창이 닫힌다(진형 드래그가 빗나가면 창째 사라졌다). 시작점을 기억해 두고 둘을 맞춰 본다 */
    let downOnLayer = false;
    layer.onpointerdown = e => { downOnLayer = e.target === layer; };
    layer.onclick = e => { if (e.target === layer && downOnLayer && !m.lock) closeModal(); };
}

// 창을 닫으면 자동 분해 창의 [지금 적용] 확인도 풀린다 — 닫았다 열면 처음부터 두 번 눌러야 한다 (ADR-0203)
//   `modalBack` = 닫으면 돌아갈 창 — 출정 창이 자동 분해 창을 열었을 때 출정 창으로 돌아온다 (ADR-0717) · 한 번 쓰면 비운다
const closeModal = () => { const back = state.modalBack ?? null; state.modalBack = null; state.modal = back; state.autoArm = false; state.tcArm = null; render(); };
const openModal = id => { state.modal = id; render(); };

/** 세그먼트 버튼 묶음 — items: {id, label, disabled?, color?, cls?} · `cls` = 그 칸의 상태 클래스(원정 관전 칸의 `seg-live` 등 · ADR-0147) */
function segmented(items, current, onPick) {
    const box = el('div', 'segmented');
    for (const it of items) {
        const b = el('button', `btn sm${it.id === current ? ' on' : ''}${it.cls ? ` ${it.cls}` : ''}`, it.label);
        if (it.disabled) b.disabled = true;
        lockTip(b, it.tip);   // 자물쇠 칸 — 올리면 여는 곳 한 줄 (§13-1 · ADR-1181)
        // `color` 를 준 항목만 무채색 기본을 덮는다 [2026-09-09 사용자 지시] — 지금 주는 곳은 **챕터 세그먼트** 둘뿐이고,
        //   「기본은 무채색이되 **챕터 줄**은 죄종 색으로 덮는다」(style.css `.sin-chip` 주 · 2026-09-03)를 그대로 따른 것이다.
        //   고른 칸은 **테두리까지** 그 색이라 「어느 죄종인가」와 「어디를 보고 있나」가 한 칸에서 같이 읽힌다
        if (it.color) {
            b.style.color = it.color;
            if (it.id === current) b.style.borderColor = it.color;
        }
        b.onclick = () => onPick(it.id);
        box.appendChild(b);
    }
    return box;
}

/** 설정 탭의 하위 탭 셋 — 열면 첫째(`게임`) · 페이지를 연 동안은 마지막에 고른 하위 탭(판의 탭과 같은 규칙 · 브라우저 저장 없음 · ADR-1050) */
const SET_PANES = ['game', 'screen', 'fx'];
let setPane = SET_PANES[0];
/**
 * `⚙` 판 설정 탭의 속 — 맨 위 하위 탭 `게임` · `화면` · `연출`(SCREEN_DESIGN §2-2 · ADR-1050)이 줄을 가른다:
 *   게임 = 닉네임 · 우클릭 분해 · 튜토리얼 어둡게 / 화면 = 아트 스타일(초상 스타일이 둘 이상일 때만) · 로그 /
 *   연출 = 스킬 이펙트 · 이펙트 그림체 · 이펙트 투명도 · 기본 공격 이펙트 · 피격 반응 · 피격 시 흔들림 · 공격 시 흔들림 · Focus(개발용 임시 — devcompare.js).
 *   **`연출` 은 관리자 모드(Unlock)일 때만 선다** — 꺼져 있으면(배포판은 늘) 하위 탭이 둘이고 연출은 기본값으로 돈다(`fx.js:loadPrefs` · ADR-1509).
 * 누르면 **이 속만** 갈아 끼운다 — 연출은 사건마다 켜짐을 읽으므로 화면(도는 관전)은 그대로다. 값은 이 브라우저에만(`fx.js:setFxOn`)
 * 로그 방식은 문서 뿌리 속성 하나라 쌓인 줄까지 한꺼번에 바뀐다(`battle.js:setLogStyle`). 아트 스타일은 전체 렌더로 그림을 갈아 끼운다.
 */
function settingsBody() {
    const box = el('div', 'set-box');
    const panes = el('div', 'set-panes');
    const shown = SET_PANES.filter(id => id !== 'fx' || adminOn());   // `연출` 은 관리자 모드에서만 (ADR-1509)
    if (!shown.includes(setPane)) setPane = SET_PANES[0];             // 보던 중 Unlock 이 꺼지면 `게임`
    panes.appendChild(segmented(shown.map(id => ({ id, label: t(`set.pane.${id}`) })), setPane,
        id => { setPane = id; acct.out = false; box.replaceWith(settingsBody()); }));
    box.appendChild(panes);
    if (setPane === 'game') settingsGame(box);
    else if (setPane === 'screen') settingsScreen(box);
    else settingsFx(box);
    return box;
}

/** 우클릭 분해 — 켜져 있으면 보관 칸 장비 우클릭이 바로 분해 · 메뉴는 `Shift`+우클릭 (§2-2 · §6 · ADR-1188) · 이 브라우저에만(`storage.js`) */
let quickSalvage = loadQuickSalvage();
/** 튜토리얼 어둡게 — 1장 튜토리얼 세 줄의 길 안내 동안 화면을 어둡게 하나 (§2-2 · ADR-1378 · 이름 ADR-1466) · 기본 On · 이 브라우저에만(`storage.js`) */
let missionDim = loadMissionDim();

/** `게임` 하위 탭 — 닉네임 · 계정(배포 주소만) · 우클릭 분해 · 튜토리얼 어둡게 */
function settingsGame(box) {
    // 닉네임 — 콜로세움의 이름(뒤에 태그)이자 퍼널 페이지가 유저를 알아보는 이름 · 이 브라우저에만 (§2-1 · §2-2 · ADR-0633 · ADR-1042).
    //   칸을 떠나거나 Enter 로 정한다 — 다시 그리지 않는다 · `#` 는 안 들어간다(태그 자리) · 이미 이름이 있으면 비워서 정할 수 없다(앞 이름으로 돌아간다) ·
    //   정하면 곧바로 올린다(콜로세움 방어 편성의 이름이 바뀐다)
    const nickRow = el('div', 'set-row');
    nickRow.appendChild(el('span', 'set-k', t('set.nick')));
    const nickCell = el('span', 'set-nick-cell');
    const nick = el('input', 'set-nick');
    nick.maxLength = NICK_MAX;
    nick.spellcheck = false;
    nick.value = loadTrack().nick;
    nick.oninput = () => { if (nick.value.includes('#')) nick.value = cleanNick(nick.value, false); };
    nick.onchange = () => {
        const rec = loadTrack(), v = cleanNick(nick.value);
        if (v || !rec.nick) rec.nick = v;
        writeTrack(rec);
        nick.value = rec.nick;
        trackPush();
    };
    nick.onkeydown = e => { if (e.key === 'Enter') nick.blur(); };
    nickCell.appendChild(nick);
    if (arenaNet.me) nickCell.appendChild(el('small', 'ar-tag', tagText(arenaNet.me)));
    nickRow.appendChild(nickCell);
    box.appendChild(nickRow);
    // 계정 — 익명이면 [계정 만들기] · 계정이면 아이디 + [로그아웃](두 번 누른다) (§2-1 「계정」 · §2-2 · ADR-1263) · 배포 주소에서만
    if (acctOn()) {
        const acRow = el('div', 'set-row');
        acRow.appendChild(el('span', 'set-k', t('set.acct')));
        const acCell = el('span', 'set-nick-cell acct-cell');
        if (acct.id) {
            acCell.appendChild(el('b', 'acct-id', escHtml(acct.id)));
            const out = el('button', `btn sm${acct.out ? ' danger' : ''}`, t(acct.out ? 'set.acctOutConfirm' : 'set.acctOut'));
            out.onclick = () => { if (acct.out) acctLogout(); else { acct.out = true; box.replaceWith(settingsBody()); } };
            acCell.appendChild(out);
        } else {
            const mk = el('button', 'btn sm', t('set.acctNew'));
            mk.onclick = () => openAcct('acctNew');
            acCell.appendChild(mk);
        }
        acRow.appendChild(acCell);
        box.appendChild(acRow);
    }
    // 우클릭 분해 [Off] [On] — 누른 순간부터 먹는다 · 판 속만 다시 그린다(연출 줄들과 같은 틀 · ADR-1188)
    const qsRow = el('div', 'set-row');
    qsRow.appendChild(el('span', 'set-k', t('set.rclickSalvage')));
    qsRow.appendChild(segmented([{ id: 'off', label: t('set.off') }, { id: 'on', label: t('set.on') }],
        quickSalvage ? 'on' : 'off', id => { quickSalvage = id === 'on'; writeQuickSalvage(quickSalvage); box.replaceWith(settingsBody()); }));
    box.appendChild(qsRow);
    // 튜토리얼 어둡게 [Off] [On] — 1장 튜토리얼 길 안내의 어둠(§2 「메인미션」 · ADR-1378 · ADR-1466) · 다음 길 안내부터 먹는다
    const dimRow = el('div', 'set-row');
    dimRow.appendChild(el('span', 'set-k', t('set.mmDim')));
    dimRow.appendChild(segmented([{ id: 'off', label: t('set.off') }, { id: 'on', label: t('set.on') }],
        missionDim ? 'on' : 'off', id => { missionDim = id === 'on'; writeMissionDim(missionDim); box.replaceWith(settingsBody()); }));
    box.appendChild(dimRow);
}

/** 화면 배치 [자동] [PC] [모바일] (ADR-1090) */
function settingsLayoutRow(box) {
    const layoutRow = el('div', 'set-row set-layout');
    layoutRow.appendChild(el('span', 'set-k', t('set.layout')));
    const layouts = segmented(SCREEN_LAYOUTS.map(id => ({ id, label: t(`set.layout.${id}`) })), getScreenLayout(), id => {
        setScreenLayout(id);
        fitStage(false);
        render();
        document.querySelector(`.set-layout [data-layout="${id}"]`)?.focus({ preventScroll: true });
    });
    layouts.setAttribute('aria-label', t('set.layout'));
    layouts.setAttribute('role', 'group');
    layouts.querySelectorAll('button').forEach((b, i) => {
        b.dataset.layout = SCREEN_LAYOUTS[i];
        b.setAttribute('aria-pressed', String(SCREEN_LAYOUTS[i] === getScreenLayout()));
    });
    layoutRow.appendChild(layouts);
    box.appendChild(layoutRow);
    if (isMobilePreview()) box.appendChild(el('p', 'set-preview-note', t('set.layout.preview')));
}

/** `화면` 하위 탭 — 화면 배치 · 아트 스타일(고를 것이 있을 때만) · 로그 (겉모양은 D2 Min 하나라 줄이 없다 · ADR-1507) */
function settingsScreen(box) {
    if (!MOBILE_LOCKED) settingsLayoutRow(box);   // 모바일 잠금 동안은 줄을 걷는다 (ADR-1195)
    // 고를 것이 있을 때만 선다 — 도감 고르개(`faceStylePicker`)와 같은 규칙 (ADR-0986)
    if (M.FACE_STYLES.length > 1) {
        const artRow = el('div', 'set-row');
        artRow.appendChild(el('span', 'set-k', t('set.artStyle')));
        artRow.appendChild(faceStyleButtons());
        box.appendChild(artRow);
    }
    // 로그 [칸] [문장] — 관전 로그 한 줄을 네 칸 격자로 찍나 한 문장으로 찍나 (ADR-0459) · 이 줄의 버튼 글은 언어를 따른다
    const logSet = el('div', 'set-row');
    logSet.appendChild(el('span', 'set-k', t('set.log')));
    logSet.appendChild(segmented(LOG_STYLES.map(s => ({ id: s, label: t(s === 'grid' ? 'set.logGrid' : 'set.logText') })),
        logStyle(), id => { setLogStyle(id); box.replaceWith(settingsBody()); }));
    box.appendChild(logSet);
}

/** `연출` 하위 탭 — 스킬 이펙트 · 이펙트 그림체 · 이펙트 투명도 · 기본 공격 이펙트 · 피격 반응 · 피격 시 흔들림 · 공격 시 흔들림 · Focus(임시) */
function settingsFx(box) {
    // [Off] [On] 한 줄 — 스킬 이펙트 · 기본 공격 이펙트 · 피격 반응 · 공격 시 흔들림이 같은 틀이다 (`k` = fx.js:setFxOn 의 키)
    const onOffRow = (k, label, isOn) => {
        const row = el('div', 'set-row');
        row.appendChild(el('span', 'set-k', t(label)));
        row.appendChild(segmented([{ id: 'off', label: t('set.off') }, { id: 'on', label: t('set.on') }],
            isOn() ? 'on' : 'off', id => { setFxOn(k, id === 'on'); box.replaceWith(settingsBody()); }));
        box.appendChild(row);
    };
    onOffRow('skill', 'set.skillFx', skillFxOn);
    // 이펙트 그림체 — 관전의 스킬 이펙트 그림을 어느 그림체로 그리나(ADR-0561) · 스킬 이펙트가 꺼져 있으면 먹지 않으므로 흐려져 안 눌린다(값은 남는다)
    const artSet = el('div', 'set-row');
    artSet.appendChild(el('span', 'set-k', t('set.fxArt')));
    artSet.appendChild(segmented(ART_STYLES.map(s => ({ id: s, label: t(`ix.fxs.${s}`), disabled: !skillFxOn() })),
        fxArtStyle(), id => { setFxArtStyle(id); box.replaceWith(settingsBody()); }));
    box.appendChild(artSet);
    // 이펙트 투명도(%) [0] [25] [50] [75] — 스킬 조각만 옅게(ADR-0562) · 단위는 줄 이름이 든다(버튼이 한 줄에 서게) · 스킬 이펙트가 꺼져 있으면 흐린다(값은 남는다)
    const alphaSet = el('div', 'set-row');
    alphaSet.appendChild(el('span', 'set-k', t('set.fxAlpha')));
    alphaSet.appendChild(segmented(FX_ALPHA_STEPS.map(n => ({ id: n, label: String(n), disabled: !skillFxOn() })),
        fxTransparency(), id => { setFxTransparency(id); box.replaceWith(settingsBody()); }));
    box.appendChild(alphaSet);
    onOffRow('basic', 'set.basicFx', basicFxOn);   // 기본 공격 · 반격의 무기 모양 — 스킬 이펙트와 따로 (ADR-0501)
    onOffRow('hit', 'set.hitFx', hitFxOn);
    // 피격 시 흔들림 [0] [1] [2] [3](0 = 번쩍임만) —피격 반응이 꺼져 있으면 먹지 않으므로 흐려져 안 눌린다(값은 남는다 · ADR-0454)
    const row = el('div', 'set-row');
    row.appendChild(el('span', 'set-k', t('set.shake')));
    row.appendChild(segmented(SHAKE_LEVELS.map(n => ({ id: n, label: String(n), disabled: !hitFxOn() })),
        shakeLevel(), id => { setShakeLevel(id); box.replaceWith(settingsBody()); }));
    box.appendChild(row);
    // 공격 시 흔들림 — 때린 카드 튀어나감 · 피격 반응과 따로 켜고 끈다(흐리지 않는다 · ADR-0468)
    onOffRow('lunge', 'set.lunge', lungeFxOn);
    mountFocusCompare(box);   // 임시 — `연출` 마지막 줄 Focus [Off | Stop | Dim | Skill Stop | Skill Dim] (devcompare.js · SCREEN_DESIGN §10-2) · Card [Before | After] 는 걷었다(ADR-0566)
}

/* ═══════════ 새 게임 · 이어하기 ═══════════
   랜덤 영웅 3명 + 무제한 리롤 → 확정하면 그 셋이 곧 로스터·파티. 세이브가 있으면 이어하기가 먼저 보인다. */

/**
 * 새 게임으로 들어오는 문 — 메뉴 [새 게임] · 게임 안 탭 내비 「새 게임」 · 계정으로 불러오기에서 열 세이브가 없을 때.
 * 셋 다 **프롤로그 씬 1** 에서 시작한다 — 씬 1~3 → 시작 파티 고르기 → 씬 4~5(꺼 두면 원정 탭 · `PRO_CHAPTER_ON`) (SCREEN_DESIGN §3 · §3-1 · ADR-1389 · ADR-1495).
 * 아직 게임을 안 만든다 — 세이브는 고르기를 확정할 때 쓴다(`startGame`)
 */
function openNewGame() {
    state.screen = 'prologue';
    state.proScene = 0;
    state.proFade = true;   // 씬 1 은 어둠에서 떠오른다 — 불쑥 뜨지 않는다 (ADR-1393)
    warmPrologueArt();
}
/** 프롤로그 장면 그림을 미리 받아 풀어 둔다 — 넘길 때 처음 보는 그림을 떠오르는 도중에 푸느라 프레임이 끊기지 않게.
 *  게임에서 서는 씬만 — 씬 4~5 를 꺼 두면 셋(`PRO_CHAPTER_ON` · ADR-1495).
 *  풀린 그림을 쥐고 있어야 브라우저가 버리지 않는다 · 한 번만 (§3-1 · 2026-11-26 「렉걸리는것처럼 넘어간다」) */
let prologueArtWarm = null;
function warmPrologueArt() {
    if (prologueArtWarm) return;
    prologueArtWarm = PRO_SCENES.slice(0, PRO_CHAPTER_ON ? PRO_SCENES.length : PRO_CHAPTER_AT).map((_, k) => {
        const img = new Image();
        img.src = M.prologueArt(k + 1);
        img.decode().catch(() => { /* 못 받은 그림은 화면이 쓸 때 다시 받는다 */ });
        return img;
    });
}
/** 메뉴 · 게임 안 「새 게임」 — 지금 화면을 어둠에 묻은 뒤 씬 1 을 연다 (§3-1 · ADR-1393) */
const beginNewGame = () => { warmPrologueArt(); fadeOutThen($('.main'), () => { openNewGame(); render(); }); };

/**
 * 새 게임 — 세이브를 먼저 쓰고, `prologue` 를 주면 화면만 프롤로그 **Chapter 1 씬(씬 4)** 에 세운다 —
 * 씬 1~3 은 고르기 앞에서 이미 지났다 · 씬 4 는 고르기의 암전에서 떠오른다 (SCREEN_DESIGN §3-1 · ADR-1389).
 * 씬 4~5 를 꺼 두면(`PRO_CHAPTER_ON`) 씬 4 대신 **원정 탭**이 그 암전에서 떠오른다 (ADR-1495).
 * 기본값이 꺼짐인 이유는 **개발용 경로**다 — ?dev=battle 같은 길이 프롤로그에서 멈추면 헤드리스 검증이 막힌다.
 */
function startGame({ prologue = false } = {}) {
    clearSave();
    G = SYS.game.newGame(now() >>> 0, state.candidates, now());
    save();
    acctOpen();   // 계정이면 이 탭이 주인이다 — 새 판으로 사본을 덮는다 (§2-1 「계정」 · ADR-1263)
    state.screen = prologue ? 'prologue' : 'game';
    state.proScene = PRO_CHAPTER_AT;
    state.proFade = prologue;
    state.tab = 'expedition'; state.exp = 'idle'; state.expStage = null;
    dropBattles();
    // 씬 4~5 를 꺼 두면 씬 5 의 [시작]과 같은 문(`toGame` — 첫 줄 길 안내 · 첫 원정 안내의 판 묶음)을 곧장 지난다 (ADR-1495)
    if (prologue && !PRO_CHAPTER_ON) toGame();
    render();
}

/** 부대 핸들을 전부 놓는다 — 다른 세이브로 갈아타는 자리에서 부른다. 안 놓으면 앱 시계가 **새 판을 옛 런으로** 민다 (ADR-0316) */
function dropBattles() {
    if (stopBattle) { stopBattle(); stopBattle = null; }
    state.battles = {};
    state.battle = null;
    stopExploreWatch();
    state.exBattles = {};     // 탐험 전투 핸들도 그 세이브의 것이다 (ADR-1401)
    state.exWatch = null;
}

/** 이어 하기 — 자동 저장을 연다. `saved` 를 주면 그 세이브로(⚙ Save 탭의 슬롯 · SCREEN_DESIGN §10-4) */
function continueGame(saved = loadSave()) {
    if (!saved) return false;
    try { G = SYS.game.deserialize(saved); }
    catch (e) { console.warn(e); G = null; return false; }
    // 반복 원정은 게임이 켜져 있는 동안만 — 꺼진 사이의 런은 마무리하고, 그것이 곧 귀환이라 전원 회복한다 (08-25 · 09-03)
    //   꺼진 시간은 서버 시각으로 잰다 — 아직 못 받았으면 저장 시각에서 이어 간다(꺼진 시간 0 · 받는 순간 민다) · 게임 시간은 저장 시각보다 앞이 아니다 (clock.js · R644 · R645)
    const at = clockResume(G.savedAt);
    // 탐험 판 — 원정을 끊기 **직전**에 하던 판을 화면 없이 끝까지 계산해 결과만 준다(하던 전투는 처음부터 · 이어 돌기 없음 · R590 D17 · INTERFACE §2-7)
    const exEnded = SYS.game.exploreFinish(G, at);
    SYS.game.closeRun(G, at);
    const { receipt } = SYS.game.labResume(G, at);   // ~~done 연구 끝 플래시~~ (R618 · ADR-1478)
    save(at);
    state.screen = 'game'; state.tab = 'expedition'; state.exp = 'idle'; state.expStage = null;
    dropBattles();
    exEndedFlash(exEnded);    // 끝난 판마다 오른쪽 아래 알림 (ADR-0692 · ADR-1404)
    if (receipt) notifications.showOfflineReceipt(G);
    return true;
}

/** 후보 한 장 — 이 카드가 곧 선택의 전부라 능력치 7종까지 다 편다. */
function candidateCard(h, extra = '') {
    const c = el('div', 'ng-card');
    c.style.borderTopColor = tierColor(h);
    // 액티브 3칸 중 **고유 하나만** 싣는다 (§3) — 2·3번 칸은 직업이 정하므로 직업 줄이 이미 답한다.
    //   어느 칸이 고유인지는 인스턴스의 `source` 가 말한다 — 화면이 「1번 칸」이라고 판정하지 않는다
    const innate = activeCells(h).find(a => a?.source === 'innate') ?? null;
    // 카드는 능력치 막대에서 끝난다 — 최대 HP · 능력치 합 줄을 걷었다 (2026-11-14 사용자 지시 · SCREEN_DESIGN §3 · ADR-1135)
    // 죄종 칩은 그 죄종 색 · 직업 칩은 그 직업 색이다 (SCREEN_DESIGN §3 · ADR-0155 · ADR-0724) — 윗변 · 막대는 등급 색 그대로(ADR-0023)
    //   직업은 칩 줄 셋째(죄종 오른쪽)로 올라가고(ADR-0724) 레벨은 이름 오른쪽에 선다 (ADR-0727).
    //   이름 아래 줄은 그 직업의 무기군만 — 역할 이름(「근접 물리」)은 안 적는다 (ADR-0730)
    c.innerHTML = `
        <div class="ng-head">
            ${heroFace(h)}
            <div class="ng-id">
                <div class="ng-chips">${growthChip(h)}<span class="sin-chip" style="color:${sinColor(h.sin)}">${sinName(h.sin)}</span>${clsChip(h.cls)}</div>
                <div class="ng-name"><b>${L(h.name)}</b><span class="ng-lv">Lv.${h.level}</span></div>
                <div class="ng-role muted">${classDef(h.cls) ? classWeapons(h.cls) : t('class.unassigned')}</div>
                ${innate ? `<div class="ng-skill">
                    <span class="ico">${skillImg(innate)}${skLvTag(innate)}</span>
                    <span class="txt"><b>${L(innate.name)}</b></span>
                </div>` : ''}
            </div>
        </div>
        <div class="attr-list">${attrRowsHtml(h.stats, tierColor(h))}</div>
        ${extra}`;
    // 툴팁은 관전·캐릭터 탭과 **같은 카드**다 (이름 · 칩 · 문장) — 카드 본문은 아이콘과 이름만 든다.
    //   `source` 는 안 넘긴다 — 후보 카드는 출처를 글자로도 칩으로도 안 적는다(카드에 서는 스킬은 고유 하나뿐이라
    //   영웅 스킬로 읽힌다 · ADR-0159 — ADR-0121 의 「글자로 안 선 자리엔 칩」의 예외).
    //   행동 주기는 안 넘긴다 — 후보는 아직 무기가 없어(시작 무기는 `newGame` 이 준다) 실효 쿨이 뜻을 못 가진다.
    //   시작 화면은 `G` 자체가 없어 `cycleOf` 를 부를 수도 없다 (`heroCombat(G, h)`)
    const skillNode = c.querySelector('.ng-skill');
    // 후보는 아직 무기가 없어 주기도 공격력도 모른다 — 피해 자리가 **식**으로 접힌다. 능력치는 안다 — 슬롯이 미는
    //   나머지 숫자(타수 · 효과값 · 지속 …)는 값을 찍는다 (SCREEN_DESIGN §2 「스킬 설명창 규격」 · ADR-0089)
    if (skillNode) bindTipNode(skillNode, () => skillTipCard(innate, { stats: h.stats }));
    // 능력치 줄에 올리면 설명 카드 — 캐릭터 탭과 같은 줄 조립 · 같은 카드 (SCREEN_DESIGN §2 「능력치 설명 툴팁 규격」 · ADR-0581)
    bindStatTips(c);
    return c;
}

/** 카드 연장 칸 — **그 카드 영웅의** 직업 · 죄종을 한 줄씩, 어떤 역할을 하나 한 문장 (SCREEN_DESIGN §3 · ADR-0675 ·
 *  사용자 「각 카드 아래로 연장해서 기사 / 분노 이런식으로」 — 카드 밖 안내 띠(ADR-0642)를 대체). 새 게임 카드만 `candidateCard` 의
 *  꼬리 자리로 싣는다 — 선술집 · 수색 카드엔 없다.
 *  직업 = `class.csv:role_text` · 죄종 = `mock.js:SINS.line`. 카드 머리는 역할 이름(「근접 물리」)을 안 적는다 — 역할은 이 문장이 든다 (ADR-0730).
 *  이름은 **칩**이다 [2026-10-21 사용자 「전사 적에게 붙어 … 이게 뭐야」] — 맨 글자로 서면 이름이 문장의 주어로 붙어 읽혔다 */
function startLines(h) {
    const cls = classDef(h.cls);
    const row = (name, color, text) => `<span class="ng-tag"${color ? ` style="color:${color}"` : ''}>${name}</span><span class="ng-tx">${text}</span>`;
    return `<div class="ng-ext">${
        row(className(h.cls), classColor(h.cls), cls ? L(cls.roleText) || L(cls.role) : t('class.unassigned'))
        }${row(sinName(h.sin), sinColor(h.sin), L(M.SINS[h.sin]?.line) || '')}</div>`;
}

/** 메뉴 — 켜면 먼저 선다 · 새 게임이 위 · 불러오기가 아래 (SCREEN_DESIGN §3 · ADR-0641 · 사용자 「처음 시작 화면이 메뉴 느낌으로」).
 *  불러오기는 **열 수 있는 세이브가 있을 때만** 눌린다 — 없으면 흐리고, 못 여는 옛 세이브면 흐린 채 사유를 단다(판정은 `game.canLoad` · ADR-0303).
 *  세이브 요약(저장 시각 · 영웅 · 클리어 · 골드)은 불러오기 아래 — 옛 시작 화면의 이어하기 칸이 이리 왔다 */
/** 뒤로가기 화살표 — 촉 + 몸통 · 색은 버튼 글자색(currentColor)을 따른다 (자물쇠 `lockIcon` 과 같은 그리기) */
const backIcon = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">'
    + '<path d="M13 8H3.5M7.5 4L3.5 8l4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* 그림 받기 막대 (§3 · ADR-1080 · ADR-1097) — 메뉴가 서 있고 잠긴 동안만 다시 그린다: 막대 값(1차 몫)은 0.1초에 한 번 · 풀리는 순간 한 번 더.
   메뉴 밖(게임 · 시작 파티)에서는 받기(남은 1차 · 2차)가 뒤에서 계속 돌아도 화면을 안 건드린다 */
let preloadTimer = null, preloadGateDrawn = false;
function preloadTick() {
    if (state.screen !== 'menu') return;
    if (preloadState().open) {
        if (preloadGateDrawn) { clearTimeout(preloadTimer); preloadTimer = null; render(); }
        return;
    }
    if (!preloadTimer) preloadTimer = setTimeout(() => { preloadTimer = null; if (state.screen === 'menu') render(); }, 100);
}
/* 아이콘 묶음을 하나 다 받으면(배포판 `--pack-icons` · ITCH_BUILD.md §6) 메뉴 밖에서만 한 번 다시 그린다 — 받기 전에 그린 칸은 빈 그림이었다.
   메뉴엔 묶음 그림이 없다 · 보통은 메뉴에 있는 동안 다 받아 이 길을 안 탄다(느린 회선 · 1차 제한 시간이 지난 뒤에만) */
function preloadArt() { if (state.screen !== 'menu') render(); }

function renderMenu(main) {
    const saved = loadSave();
    const live = !!saved && SYS.game.canLoad(saved);
    // 1차 그림을 받는 동안 두 버튼을 잠근다 — 1차를 다 받거나 제한 시간이 지나면 같이 풀린다 (§3 「그림 받기 막대」 · ADR-1080 · ADR-1097)
    const pre = preloadState();
    const gate = !pre.open;
    preloadGateDrawn = gate;
    const wrap = el('div', 'mn-wrap');
    // 워드마크는 브랜드 칸의 것을 그대로 든다 — 화면이 게임 이름을 따로 안 갖는다
    wrap.appendChild(el('div', 'mn-logo', $('.brand').innerHTML));
    const nb = el('button', 'btn lg mn-btn', t('ng.h'));
    nb.disabled = gate;
    nb.onclick = beginNewGame;
    // 계정이 묶였으면 누를 때 사본을 먼저 본다 — 보는 동안 「확인 중…」으로 잠근다 (§3 · ADR-1263)
    const lb = el('button', 'btn lg mn-btn', t(acct.busy ? 'mn.checking' : 'mn.load'));
    lb.disabled = gate || !live || acct.busy;
    lb.onclick = () => openSave();
    wrap.append(nb, lb);
    // 계정 — 안 묶였으면 셋째 버튼 [계정으로 불러오기](세이브가 없어도 눌린다) · 묶였으면 요약 아래 아이디 한 줄 · 배포 주소에서만 (§3 · ADR-1263)
    if (acctOn() && !acct.id) {
        const ab = el('button', 'btn lg mn-btn', t('mn.acctLoad'));
        ab.disabled = gate || acct.busy;
        ab.onclick = () => openAcct('acctLogin');
        wrap.appendChild(ab);
    }
    if (saved) wrap.appendChild(el('div', `mn-save${live ? '' : ' down'}`, live
        ? `${t('ng.hasSave', { t: new Date(saved.savedAt).toLocaleString() })}<small>${t('ng.saveLine', {
            h: saved.heroes.length, c: saved.progress.cleared.length, g: saved.resources.gold.toLocaleString() })}</small>`
        : t('ng.oldSave', { v: saved.version })));
    if (acctOn() && acct.id) wrap.appendChild(el('div', 'mn-acct', t('mn.acctOn', { id: escHtml(acct.id) })));
    if (gate) {
        const pct = pre.total ? Math.floor(pre.done / pre.total * 100) : 0;
        wrap.appendChild(el('div', 'mn-load', `<div class="mn-bar"><i style="width:${pct}%"></i></div><small>${t('mn.loading', { p: pct })}</small>`));
    }
    main.appendChild(wrap);
}

// 시작 파티 고르기의 Tip 목록(i18n 키) — 굴림 횟수 차례로 하나씩 돈다 · 초반에 쓸모 있는 문장만 (SCREEN_DESIGN §3 · ADR-1237)
const NG_TIPS = ['ng.tip.tavern'];

function renderStart(main) {
    const wrap = el('div', 'ng-wrap');
    const saved = loadSave();
    // 열 수 있는 세이브인가 — 판정은 `deserialize` 가 한다(화면이 버전 숫자를 안 본다). v37 전 세이브는 못 연다 (INTERFACE §4 · ADR-0303)
    const live = !!saved && SYS.game.canLoad(saved);

    // 제목 그림 「FIRST PARTY」 — 판(`.ng-wrap`) 밖 위 가운데 · 워드마크와 같은 결의 그림 한 장이라 언어를 안 탄다 ·
    //   못 뜨면 대체 글 `ng.title` (SCREEN_DESIGN §3 · ADR-1237 · ADR-1241)
    main.appendChild(el('div', 'ng-title', `<h1><img src="assets/art/logo/first_party.webp" alt="${t('ng.title')}"></h1>`));
    // Tip 줄 — 판 안 맨 위 한 줄 · 굴릴 때마다 다음 팁(굴림 횟수 차례 — 화면은 난수를 안 쓴다)
    const tipKey = NG_TIPS[(Math.max(1, state.roll) - 1) % NG_TIPS.length];
    wrap.appendChild(el('div', 'ng-tip', `<b>${t('ng.tipLabel')}</b><span>${t(tipKey)}</span>`));
    const row = el('div', 'ng-row');
    // 리롤한 그리기만 새 카드가 왼쪽부터 차례로 떠오른다 — 한 번 쓰고 끈다(덮어쓰기 확인 같은 다른 다시 그리기에선 안 돈다 · §3 · ADR-1408)
    const rollAnim = state.ngRollAnim; state.ngRollAnim = false;
    state.candidates.forEach((h, i) => {
        const slot = el('div', 'ng-slot');
        const card = candidateCard(h, startLines(h));
        if (rollAnim) { card.classList.add('ng-in'); card.style.setProperty('--i', i); }
        slot.appendChild(card);
        row.appendChild(slot);
    });
    // 범례는 움직이지 않는 슬롯에서 첫 카드의 능력치 행을 공유한다 — 카드 밖이라 리롤 연출을 타지 않는다.
    const firstSlot = row.querySelector('.ng-slot');
    if (firstSlot) {
        const legend = el('div', 'ng-legend', `<div class="ng-lg-h">${t('ng.attrHead')}</div>` + D.heroAttributes.map(s =>
            `<div class="ng-lg-r"><b data-stat="${s.id}">${L(s)}</b><span data-stat="${s.id}">${t(`ng.attr.${s.id}`)}</span></div>`).join(''));
        headingHelp(legend.querySelector('.ng-lg-h'), () => t('hint.attributes'));
        firstSlot.appendChild(legend);
        bindStatTips(legend);   // 범례 줄에 올려도 카드 줄과 같은 설명 카드 (§2 「능력치 설명 툴팁 규격」)
    }
    wrap.appendChild(row);

    const actions = el('div', 'ng-actions');
    const reroll = el('button', 'btn', t('ng.reroll'));
    // 연출 도중에 다시 눌러도 막지 않는다 — 통째로 다시 그리므로 다음 판이 처음부터 떠오른다 (ADR-1408)
    reroll.onclick = () => { state.roll++; state.candidates = rollCandidates(); state.ngRollAnim = true; render(); };
    // 열 수 있는 세이브가 있으면 확인 창(`ngOverwrite`)이 한 번 묻는다 — 되돌릴 수 없는 행동은 한 번의 오클릭으로 일어나면 안 된다 (ADR-1437).
    //   열 수 없는 세이브만 있으면 한 번에 — 지워서 잃을 것이 없다 (SCREEN_DESIGN §3 · ADR-0303)
    const start = el('button', `btn lg ${live ? 'danger' : 'primary'}`, t(live ? 'ng.overwrite' : 'ng.start'));
    start.onclick = () => {
        if (live) { openModal('ngOverwrite'); return; }
        // 파티 확정 = 캐릭터 생성 — 이 판이 어둠에 묻힌 끝에 게임을 만들고 원정 탭(켜 두면 프롤로그 씬 4)이 떠오른다 (§3-1 · ADR-1389 · ADR-1495)
        fadeToChapter(main);
    };
    // 뒤로가기 = 메뉴 — 화면 왼쪽 위 · 아이콘 + 글 (ADR-0643 · 사용자 지시). 새 게임을 잘못 눌렀으면 여기서 불러오기로 돌아간다.
    //   버튼 줄에서 뺐다 — 되돌릴 수 없는 [세이브를 지우고 시작] 옆에 서 있었다
    const back = el('button', 'ng-back', `${backIcon}<span>${t('ng.back')}</span>`);
    back.onclick = () => { state.screen = 'menu'; render(); };
    main.appendChild(back);
    actions.appendChild(el('span', 'ng-count muted', t('ng.roll', { n: state.roll })));
    actions.appendChild(reroll);
    actions.appendChild(start);
    wrap.appendChild(actions);
    main.appendChild(wrap);
}

/** 새 게임 덮어쓰기 확인 창 — 시작 파티 고르기의 [게임 시작]이 열 수 있는 세이브가 있을 때 연다 · 문장 한 줄 + [확인] [취소] ·
 *  상자는 해고 · 스킬 덮어쓰기 확인 창과 같다 (SCREEN_DESIGN §3 · ADR-1437) */
function ngOverwriteBody() {
    const box = el('div', 'dismiss-box');
    box.appendChild(el('div', '', t('ng.overwriteAsk')));
    const actions = el('div', 'dismiss-actions');
    const ok = el('button', 'btn danger', t('ui.ok'));
    // 창을 걷고 다시 그린 고르기 판을 어둠에 묻는다 — 그 끝에 게임을 만든다(시작 버튼의 한 번 누름과 같은 길 · §3-1)
    ok.onclick = () => { state.modal = null; render(); fadeToChapter($('.main')); };
    const no = el('button', 'btn', t('ui.cancel'));
    no.onclick = closeModal;
    actions.appendChild(ok);
    actions.appendChild(no);
    box.appendChild(actions);
    return box;
}

/* ═══════════ 플레이 기록 (SCREEN_DESIGN §2-1 · ADR-0633) ═══════════
   로그인이 없다. 배포 주소에서 켠 게임만 익명 계정으로 **진행 요약 + 세이브 사본**을 한 방향으로 올린다 — 받는 길은 없다(세이브의 주인은 이 브라우저다).
   개발 환경 · `?dev=` 주소는 안 올린다 — 개발자의 시험 플레이 · 헤드리스 검증이 퍼널(`dev/funnel.html`)을 더럽히지 않게.
   **간격마다는 안 올린다** — 켤 때 · 깬 칸이 늘었을 때(`trackClears`) · 탭을 숨길 때(아래 간격) · 닫을 때 · 이름 · 방어 편성 · 로그아웃 (R579 · ADR-1377).
   실패는 조용하다 — 게임은 그대로 돌고 다음에 올릴 때 다시 올린다 */

// 탭을 숨길 때 올리는 최소 간격 — 마지막으로 올리기 시작한 뒤 이만큼 지났을 때만. 무료 한도는 **쓰기 횟수**라서다 (R579 · ADR-1377).
//   닫을 때(`pagehide`)는 간격 없이 올린다. 게임 수치가 아니라 저장소 사정이라 CSV 가 아니다 (ADR-0102 선례)
const TRACK_HIDE_MS = 10 * 60 * 1000;
// 닉네임 글자 수 상한 — 퍼널 페이지 표의 한 칸이다. 같은 이유로 CSV 가 아니다
const NICK_MAX = 16;
// 개발 환경은 안 올린다 — 판정은 개발 장치와 같은 `env.js:DEV_HOST` 하나 (ADR-0751) · 개발 주소의 `?emu=1` 은 Firebase 에뮬레이터에 붙어 배포판처럼 올리고 받는다
//   (`cloud.js:EMU` · `?dev=` 판과 같이 써도 에뮬레이터로만 간다 — 결투 서버 판정 검증 · R625)
const TRACK_ON = CLOUD.EMU || (!DEV_HOST && !new URLSearchParams(location.search).has('dev'));
// 이 탭이 마지막으로 올린 것(세이브 저장 시각 + 닉네임) — 같으면 안 올린다 · `at` = 마지막으로 올리기 시작한 시각(숨길 때 간격) ·
//   `cleared` = 마지막으로 대조한 깬 칸 수(`trackClears` — -1 = 아직 안 봤다). 화면 상태가 아니라서 `state` 밖에 둔다
const track = { sent: null, busy: false, at: 0, cleared: -1 };
// 결투장 · 콜로세움 받기 간격 — 탭에 들어올 때(콜로세움은 [다시 받기]도)는 마지막 시도에서 이만큼 지났을 때만 받는다.
//   켤 때 · 결투장 [새 상대] · 레이팅 결투 뒤는 늘 받는다 — 후보를 서버가 고르고(R639) 연타는 서버의 요청 제한이 묶는다.
//   탭 오가기를 막는 간격이다 — 무료 한도(하루 읽기) 사정이라 CSV 가 아니다 (위와 같은 선례 · arena_design §9 · ADR-1042)
const ARENA_PULL_MS = 60 * 1000;
/* 콜로세움 데모 (SCREEN_DESIGN §1 「온라인 데모」 · ADR-1040 · ADR-1042 · arena_design §9) — 받은 고스트 · 방어 기록 · 마지막으로 올린 방어 편성.
   `pool` = 검사를 지난 고스트 `[{id, nick, rating, team}]`(null = 아직 못 받음) · `log` = 방어 기록 · `nicks` = 고스트 id → 닉네임(후보가 든 id 를 푼다) ·
   `at` = 마지막 받기 **시도** 시각(실패해도 간격을 지킨다) · `me` = 내 계정 id(태그 — 모르면 null) ·
   `sent` = 마지막으로 올린 방어 편성 묶음(같으면 안 올린다) · `drop` = 해제했고 아직 못 지웠다(화면에 해제가 없다 — 어댑터의 길만 남았다) · `fake` = `?dev=arena&ghosts=1` 의 가짜 ·
   `err` = 마지막 받기의 실패 이름(받았으면 null — [새 상대]가 요청 제한 · 차단 · 판이 다름을 알린다 · R639).
   **`pool` 은 서버가 고른 후보다**(`arenaOffer` · R639) — 결투는 그 안의 상대하고만 선다(가짜는 가짜 고스트 전부) */
const arenaNet = { pool: null, log: null, nicks: new Map(), at: 0, busy: false, sent: null, drop: false, fake: false, me: null, err: null };
const ARENA_DEF_RESULT = { win: 'loss', draw: 'draw', loss: 'win' };   // 공격자의 결과 → 방어자 쪽 결과
/** 남이 정한 문자열을 화면 HTML 에 넣기 전에 — 닉네임 · 지난 기록 (받은 팀은 `validateTeam` 의 `text` 사유가 거른다) */
const escHtml = s => String(s ?? '').replace(/[&<>"'`]/g, c => `&#${c.charCodeAt(0)};`);
const arenaNick = nick => (typeof nick === 'string' && nick.trim() ? escHtml(nick.trim().slice(0, NICK_MAX)) : t('ar.noName'));
/** 이름 칸에 친 글 → 이름 — `#` 는 태그 자리라 빼고(ADR-1042) · `trim` 이면 앞뒤 공백을 자르고 상한까지 */
const cleanNick = (v, trim = true) => { const s = String(v ?? '').replace(/#/g, ''); return trim ? s.trim().slice(0, NICK_MAX) : s; };
/** 계정 id → `#0427` (태그 — `cloud.js:tagOf`) */
const tagText = uid => `#${String(CLOUD.tagOf(uid)).padStart(4, '0')}`;
/** 이름 + 태그 HTML — 계정을 모르면 이름만 */
const arenaWho = (nick, uid) => `${arenaNick(nick)}${uid ? `<small class="ar-tag">${tagText(uid)}</small>` : ''}`;
/** 받은 방어 편성 한 줄 → 쓸 수 있는 팀(`importTeam` 을 지난 것) · 못 쓰면 null — 후보 고스트 · 친구와 전투 목록이 같이 쓴다 */
function arenaGhostOf(x) {
    let payload = null;
    try { payload = JSON.parse(x.team); } catch { return null; }
    const r = SYS.arena.importTeam(payload);
    if (!r.ok || !Number.isInteger(x.rating) || x.rating < 0) return null;
    return { id: x.id, nick: x.nick, rating: x.rating, team: r.team, loadout: r.loadout, code: x.team };   // loadout = 그 사람 방어 편성의 물약 (R460 · 전술은 team 의 능력치에 들었다) · code = 받은 문자열(가짜 판정이 그대로 판정한다 · R625)
}

/** 진행 요약 — 세이브에서 칸을 **고르기만** 한다. 칸의 뜻은 INTERFACE §4 「플레이 기록」 */
// ⚠ 칸을 더하면 `firestore.rules` 의 `playerOk` 목록도 같이 고친다 — 규칙이 정해진 칸만 받는다(R631 · 안 고치면 기록이 조용히 안 올라간다)
function trackSummary(local, rec) {
    const head = { nick: rec.nick, lang: lang(), sessions: rec.sessions, reach: rec.reach, started: !!local };
    if (!local) return head;
    return {
        ...head, version: local.version, createdAt: local.createdAt, savedAt: local.savedAt, expMs: local.expMs ?? 0,
        difficulty: local.difficulty, cleared: local.progress.cleared, clearedIn: local.progress.clearedIn ?? {},
        peakTotal: local.progress.peakTotal ?? 0, heroes: local.heroes.length,
        maxLevel: Math.max(0, ...local.heroes.map(h => h.level)), counters: local.counters,
    };
}

/** 노말 깬 칸마다 처음 본 순간의 원정 플레이 시간(`at`)을 적는다 — 적힌 칸은 안 바뀐다. 적은 것이 있으면 true */
function noteReach(local, rec, at) {
    let added = false;
    for (const id of local?.progress.cleared ?? []) if (!(id in rec.reach)) { rec.reach[id] = at; added = true; }
    return added;
}

/** 저장할 때마다 — 깬 칸 수만 대조하고, 늘었으면 새로 깬 칸에 지금 원정 플레이 시간을 적고 한 번 올린다(첫 클리어 · R579 · ADR-1377) */
function trackClears() {
    if (!TRACK_ON || !G) return;
    const n = G.progress.cleared.length;
    if (n === track.cleared) return;
    track.cleared = n;
    const rec = loadTrack();
    if (!noteReach(G, rec, G.expMs ?? 0)) return;
    writeTrack(rec);
    trackPush();
}

/** 켤 때 — 켠 횟수를 하나 올린다. 이 브라우저의 첫 기록이면 이미 깬 칸은 「언제 깼는지 모름」(null)으로 둔다 —
 *  지금 시간을 적으면 퍼널의 걸린 시간이 거짓이 된다 */
function trackSession() {
    if (!TRACK_ON) return;
    const rec = loadTrack();
    if (rec.sessions === 0) noteReach(loadSave(), rec, null);
    rec.sessions++;
    writeTrack(rec);
}

/** 올리기 — 마지막으로 올린 뒤 세이브나 닉네임이 바뀌었을 때만(계정은 이 탭이 게임을 연 뒤부터 사본을 — `acct.held`).
 *  결과를 돌려준다(로그아웃이 성공을 본다) · 안 올렸으면(환경 · 멈춤 · 올리는 중) `{ok: false, err: 'skip'}` · 바뀐 게 없으면 `{ok: true}` ·
 *  다른 곳이 이 계정을 열었으면 멈춘다(`taken` · ADR-1263) */
async function trackPush() {
    if (!TRACK_ON || frozen || track.busy) return { ok: false, err: 'skip' };
    if (G?.tagDefense) tagSync();
    const local = loadSave();
    const rec = loadTrack();
    if (noteReach(local, rec, local?.expMs ?? 0)) writeTrack(rec);
    const sent = `${local?.savedAt ?? ''}|${rec.nick}|${acct.held ? 1 : 0}`;
    if (sent === track.sent) return { ok: true };
    track.busy = true;
    track.at = now();
    const r = await CLOUD.pushTrack(trackSummary(local, rec), local, { nick: rec.nick, device: loadDevice(), held: acct.held });
    if (r.err === 'taken') { track.busy = false; freeze('account'); return r; }
    // 결투장 방어 편성은 따로 보낸다 — 서버 함수가 검사해 쓴다 · 실패해도 플레이 기록은 올라간다 (cloud.js `pushArenaTeam` · arena_design §9 · R625)
    const arena = arenaUpload(rec.nick);
    const a = arena ? await CLOUD.pushArenaTeam(arena.doc) : null;
    track.busy = false;
    if (r.ok) { track.sent = sent; acctLearn(r.account); }
    if (a?.ok) Object.assign(arenaNet, { sent: arena.key, drop: arena.doc === 'drop' ? false : arenaNet.drop });
    if (a?.ok && arena.doc !== 'drop') takeRating('arena', a.stats);
    return r;
}

/** 서버 레이팅을 세이브 사본에 받는다 — 서버에 없으면(null) 시작값 · 옛 로컬 값은 안 이어진다 · 바뀌었을 때만 저장 (R625 · INTERFACE §2-7 `setRatingCopy`) */
function takeRating(key, stats) {
    if (!G || stats === undefined) return;
    const before = JSON.stringify(G[key]);
    if (SYS.game.setRatingCopy(G, key, stats).ok && JSON.stringify(G[key]) !== before) save();
}

/** 콜로세움 방어 편성 묶음 — 등록했고 세 명이 찼으면 그 편성의 지금 모습 · 해제했으면 'drop' · 지난번과 같거나 올릴 것이 없으면 null (arena_design §9) */
function arenaUpload(nick) {
    if (!G) return null;
    if (arenaNet.drop) return { doc: 'drop', key: null };
    const no = SYS.game.arenaDefense(G);
    if (no === null) return null;
    const heroes = SYS.game.partyOf(G, no).map(heroById).filter(Boolean);
    if (heroes.length !== SYS.arena.teamSize) return null;
    // 물약 칸 · 마시는 기준 · 전술 칸도 싣는다 — 바뀌면 묶음 키가 달라져 다시 올라간다 (arena_design §9 · R460)
    const team = JSON.stringify(SYS.arena.exportTeam(heroes, G.items, SYS.game.formationState(G, no).byUid, SYS.game.arenaExport(G, no)));
    // 레이팅은 안 보낸다 — 서버 값이다 · fp = 서버가 같은 판의 데이터로 검사하게 (R625)
    const doc = { nick, team, fp: D.fingerprint };
    const key = JSON.stringify(doc);
    return key === arenaNet.sent ? null : { doc, key };
}

/** 받기 — 서버가 고른 상대 후보 · 내 방어 기록 · 레이팅(R639). 켤 때 · [새 상대] · 결투 뒤(`force` — 늘) · 결투장 탭에 들어올 때(마지막 시도에서 간격이 지났을 때만).
 *  개발 환경은 안 받는다 (SCREEN_DESIGN §1 「온라인 데모」 · ADR-1042).
 *  `reroll` = 받으면 후보를 새로 굴린다(탭 진입 · [새 상대] · 결투 뒤). 받았으면 true — 안 받았거나(간격 · 환경) 실패면 false(실패 이름은 `arenaNet.err`) */
async function arenaPull(force = false, reroll = false) {
    if (!TRACK_ON || frozen || arenaNet.busy) return false;
    if (!force && now() - arenaNet.at < ARENA_PULL_MS) return false;
    arenaNet.busy = true;
    arenaNet.at = now();   // 시도 시각 — 실패해도 간격을 지킨다(규칙 게시 전 · 끊긴 동안 탭을 오갈 때마다 다시 부르지 않게)
    const [r, mine] = await Promise.all([CLOUD.pullArena('arena', D.fingerprint), CLOUD.pullRatings()]);
    arenaNet.busy = false;
    // 레이팅 숫자는 서버 값의 사본 — 받기와 함께 내 레이팅 문서를 덮는다 (R625 · SCREEN_DESIGN §1 「온라인 데모」)
    if (mine.ok) { takeRating('arena', mine.arena); takeRating('tagLeague', mine.tag); }
    arenaNet.err = r.ok ? null : r.err;
    if (!r.ok) return false;
    arenaNet.me = r.me;
    arenaTake(r.teams.filter(x => x.id !== r.me), r.log, false, reroll);
    return true;
}

/**
 * 레이팅 결투를 묻는다 (R625 · ADR-1499) — 배포판(`TRACK_ON`)은 서버 함수 `arenaFight`. `?dev=arena&ghosts=1`(`arenaNet.fake`)은 **가짜 판정** —
 * 같은 판정 함수를 브라우저 난수로 돌리고 레이팅은 `ratingAfter` 로 세이브 값에서 잇는다(서버 자리를 대신하는 개발 장치 · `?dev=account` 와 같은 결).
 * → `{ok, seed, outcome, rating, stats, theirs}` / `{ok: false, err}`
 */
async function askJudge(mode, target, mine) {
    if (!arenaNet.fake || mode !== 'arena') return CLOUD.fightArena(mode, target, mine, D.fingerprint);
    const ghost = arenaNet.pool?.find(g => g.id === target);
    if (!ghost?.code) return { ok: false, err: 'network' };
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const j = SYS.game.arenaJudge(mine, JSON.parse(ghost.code), seed);
    if (!j.ok) return { ok: false, err: 'network' };
    const r = SYS.game.ratingAfter(G.arena, ghost.rating, j.outcome);
    return { ok: true, seed, outcome: j.outcome, rating: { before: r.before, after: r.after, delta: r.delta }, stats: r.stats, theirs: ghost.code };
}

/** 서버 거절 → 실패 알림 문구 — 판이 다름 · 차단 · 요청 제한은 제 문장 · 나머지(끊김 등)는 「다시 눌러 주세요」 (R625 · R630 · SCREEN_DESIGN §1) */
const JUDGE_FAIL = { version: 'ar.judgeVersion', banned: 'ar.judgeBanned', rate: 'ar.judgeRate' };
const judgeFailKey = err => JUDGE_FAIL[err] ?? 'ar.judgeFail';

/** 받은 판정 → 같은 판정 함수를 `seed` · `theirs` 로 다시 돌린 관전 판. 못 세우면 null (서버 판정이 레이팅을 이미 적었으면 숫자는 그대로 받는다) */
function replayJudged(mode, mine, r) {
    let theirs = null;
    try { theirs = JSON.parse(r.theirs); } catch { return null; }
    const j = mode === 'tag' ? SYS.game.tagJudge(mine, theirs, r.seed) : SYS.game.arenaJudge(mine, theirs, r.seed);
    return j.ok ? j : null;
}

/** 결투장 레이팅 결투 한 판 — 서버 판정 → 레이팅 사본 · 지난 결과 · 토스트 → 관전 판 `{team, opponent, result}` · 못 닿으면 실패 알림 한 줄 · null (R625 · SCREEN_DESIGN §1) */
async function arenaJudgeRated(A, cand) {
    const mine = SYS.game.arenaPayload(G);
    if (!mine || !cand?.ghost) return null;
    const owner = G;
    const r = await askJudge('arena', cand.ghost, mine);
    if (G !== owner || frozen) return null;
    // 받은 후보 밖의 상대(`offer` — 다른 탭이 후보를 새로 받았다 등 · R639)면 후보를 다시 받는다 · 알림은 「다시 눌러 주세요」
    if (!r.ok) { if (r.err === 'offer') arenaPull(true, true); flash(judgeFailKey(r.err)); return null; }
    takeRating('arena', r.stats);
    A.last = { outcome: r.outcome, rated: true, after: r.rating.after, delta: r.rating.delta };
    A.fresh = true;
    // 같은 상대와 24시간 안에 다시 싸우면 서버가 레이팅을 안 움직인다(`repeat` · R631) — 숫자 대신 그 까닭 한 줄
    A.toast = r.repeat ? { key: 'ar.ratingRepeat', params: {} } : { key: 'ar.ratingFlash', params: { after: r.rating.after, delta: signed(r.rating.delta) } };
    // 결투 뒤 후보는 서버에 새로 묻는다 — 받은 다섯 안에서 다시 굴리면 같은 다섯이다(ADR-0670 · R639)
    if (!arenaNet.fake) arenaPull(true, true);
    const j = replayJudged('arena', mine, r);
    if (!j) { flash('ar.judgeFail'); return null; }
    return { team: j.team, opponent: j.opponent, result: j.result };
}

/** 받은 것을 화면 상태로 — 팀은 `importTeam` 을 지난 것만 · 처음 받으면(또는 `reroll`) 후보를 새로 굴린다(관전 중이면 돌아올 때) */
function arenaTake(teams, log, quiet = false, reroll = false) {
    const first = arenaNet.pool === null;
    arenaNet.pool = teams.map(arenaGhostOf).filter(Boolean).map(g => {
        arenaNet.nicks.set(g.id, g.nick);
        return { id: g.id, rating: g.rating, team: g.team, loadout: g.loadout, code: g.code };
    });
    arenaNet.log = log.filter(x => x && x.result in ARENA_DEF_RESULT && Number.isInteger(x.rating)).map(x => ({ ...x, friendly: x.friendly === true }));
    if (reroll || (first && arenaNet.pool.length)) state.arena.fresh = true;
    // 글 칸을 치는 중(친구와 전투 창 · 등록 판)이면 다시 그리지 않는다 — 커서를 잃는다
    if (!quiet && state.tab === 'arena' && !state.modal && !arenaGateOpen(state.arena)) render();
}

/** 다른 탭이 세이브를 썼다 — 이 탭은 저장 · 원정 시계 · 올리기를 멈추고 멈춤 창만 남긴다. 먼저 쓴 쪽이 남는다 (§2-1).
 *  `why === 'account'` = 다른 브라우저 · PC 가 같은 계정으로 게임을 열었다 — 같은 멈춤 · 제목만 다른 창 (§2-1 「계정」 · ADR-1263) */
function freeze(why = 'tab') {
    if (frozen) return;
    frozen = true;
    if (stopBattle) { stopBattle(); stopBattle = null; }
    state.battle = null;
    state.battles = {};          // 부대 핸들도 전부 놓는다 — 이 탭은 더 이상 원정을 안 민다 (ADR-0316)
    if (state.exp === 'battle') state.exp = 'idle';
    state.modal = why === 'account' ? 'frozenAcct' : 'frozen';
    render();
}

/** 멈춤 창 — 닫는 길이 없다(`lock`). 새로고침이 이 탭을 다른 탭이 쓴 세이브 위에 다시 세운다 */
function frozenBody() {
    const box = el('div', 'cl-frozen');
    const b = el('button', 'btn primary', t('cl.frozen.reload'));
    b.onclick = () => location.reload();
    box.appendChild(b);
    return box;
}

/* ═══════════ 계정 (SCREEN_DESIGN §2-1 「계정」 · §2-2 · §3 · ADR-1263) ═══════════
   처음엔 누구나 익명 계정이다. 원하는 사람만 아이디 · 비밀번호를 붙이고(설정 계정 줄) · 다른 브라우저에서 그 계정으로 불러온다(메뉴 셋째 버튼).
   **늦게 연 쪽이 이긴다** — 계정이 묶인 탭은 게임을 연 순간 사본의 주인 표식을 제 것으로 쓰고(`acctOpen`), 그때부터만 사본을 올린다(`trackPush`).
   올릴 때 주인이 다른 곳이면 멈춘다(`freeze('account')`). 배포 주소에서만 선다 — 개발 환경은 `?dev=account` 의 가짜(어댑터를 안 부른다) */

// 아이디 글자 · 길이와 비밀번호 최소 길이(Firebase 의 기본 최소와 같다) — 게임 수치가 아니라 저장소 사정이라 CSV 가 아니다 (ADR-0102 선례)
const ACCOUNT_ID_RE = /^[a-z0-9_]{3,16}$/;
const ACCOUNT_PW_MIN = 6;
// [불러오기]가 계정의 사본을 기다리는 상한 — 넘으면 이 브라우저 세이브를 연다. 같은 이유로 CSV 가 아니다
const CLOUD_WAIT_MS = 8000;
/* `id` = 아이디(익명 · 아직 모르면 null) · `known` = 어댑터에게 들었다(익명인 줄 알면 [불러오기]가 네트워크를 안 기다린다) ·
   `held` = 이 탭이 게임을 열었다(계정이면 그때부터 사본을 올린다) · `busy` = [불러오기]가 사본을 보는 중 ·
   `out` = [로그아웃] 첫 누름 · `form` = 계정 창의 칸 · 오류 · 덮어쓰기 첫 누름 · 보내는 중 · `fake` = `?dev=account`(어댑터를 안 부른다) */
const acct = { id: null, known: false, held: false, busy: false, out: false, form: null, fake: false };
/** 익명인 줄 안다 — 주인 표식 · 사본 받기가 필요 없다 */
const acctAnon = () => acct.known && !acct.id;
const acctOn = () => TRACK_ON || acct.fake;
const acctForm = () => (acct.form ??= { id: '', pw: '', pw2: '', err: null, busy: false, arm: false });
/** 사본에 싣는 닉네임 · 이 브라우저 표식 */
const acctTag = () => ({ nick: loadTrack().nick, device: loadDevice() });
/** 상한 안에서 기다린다 — 넘으면 연결 실패로 친다 */
const withinWait = p => Promise.race([p, new Promise(res => setTimeout(() => res({ ok: false, err: 'network' }), CLOUD_WAIT_MS))]);

/** 올리기 결과로 계정을 안다 — 아이디가 바뀌면 메뉴를 다시 그린다(셋째 버튼 ↔ 아이디 줄) */
function acctLearn(id) {
    if (id === undefined || acct.fake) return;
    acct.known = true;
    if (id === acct.id) return;
    acct.id = id;
    if (state.screen === 'menu' && !state.modal) render();
}

/** 계정 창을 연다 — 칸은 빈 채로 · 첫 칸에 커서 */
function openAcct(id) {
    acct.form = null;
    openModal(id);
    $('#modal .acct-in')?.focus();
}

/** 이 탭이 게임을 열었다 — 계정이면 주인 표식을 쓰고(묻지 않는다 · 늦게 연 쪽이 이긴다) 그 뒤부터 사본을 올린다.
 *  표식을 쓰기 **전에** 올리면 앞 주인을 보고 멈추므로 다 쓴 뒤에 `held` 를 세운다. 익명이면 어댑터가 안 쓰고 돌려보낸다 */
async function acctOpen() {
    track.sent = null;
    if (acctOn() && !acct.fake && !acctAnon()) await CLOUD.claimSave(loadSave(), acctTag());
    acct.held = true;
}

/** 받은 사본을 이 브라우저 것으로 — 닉네임은 사본의 것(계정을 따라간다) · 이미 깬 칸은 「언제 깼는지 모름」(퍼널의 걸린 시간이 거짓이 안 되게 · `trackSession` 과 같은 규칙) */
function acctAdopt(save, nick) {
    writeSave(save);
    const rec = loadTrack();
    if (cleanNick(nick)) rec.nick = cleanNick(nick);
    noteReach(save, rec, null);
    writeTrack(rec);
}

/** 메뉴 [불러오기] — 계정이 묶였으면 사본을 먼저 본다: 다른 곳이 마지막 주인이었으면 사본을 연다 · 이 브라우저였거나 연결이 안 되면 이 브라우저 세이브 (§3) */
async function openSave() {
    if (acct.busy) return;
    if (acctOn() && !acct.fake && !acctAnon()) {
        acct.busy = true; render();
        const who = await withinWait(CLOUD.accountOf());
        if (who.ok) acctLearn(who.id);
        if (who.ok && who.id) {
            const r = await withinWait(CLOUD.pullSave());
            if (r.ok && r.save && r.device && r.device !== loadDevice() && SYS.game.canLoad(r.save)) acctAdopt(r.save, r.nick);
        }
        await withinWait(acctOpen());
        acct.held = true;   // 표식 쓰기가 상한을 넘어도 연 것이다 — 다음 올리기가 주인을 본다
        acct.busy = false;
    } else { acct.held = true; track.sent = null; }
    continueGame();
    render();
}

/** 계정 만들기 [만들기] — 칸을 먼저 거르고(아이디 · 길이 · 두 칸 같음) 익명 계정에 붙인다. 만든 순간 이 탭이 주인이다 */
async function acctCreate() {
    const F = acctForm();
    if (F.busy) return;
    F.id = F.id.trim().toLowerCase();
    const err = !ACCOUNT_ID_RE.test(F.id) ? 'badId' : F.pw.length < ACCOUNT_PW_MIN ? 'weak' : F.pw !== F.pw2 ? 'mismatch' : acct.fake ? 'dev' : null;
    if (err) { F.err = err; render(); return; }
    F.busy = true; F.err = null; render();
    const r = await CLOUD.createAccount(F.id, F.pw);
    F.busy = false;
    if (!r.ok) { F.err = r.err; render(); return; }
    acctLearn(r.id); acct.form = null;
    if (state.modal === 'acctNew') state.modal = null;
    await acctOpen();
    flash('acct.made', { id: escHtml(r.id) });
    render();
}

/** 계정으로 불러오기 [불러오기] — 이 브라우저에 열 수 있는 세이브가 있으면 두 번 누른다(덮어쓰기). 로그인 → 사본으로 갈아 끼우고 게임을 연다 ·
 *  사본이 없으면 이 브라우저 세이브(없으면 시작 파티 고르기)로 그 계정을 시작한다 */
async function acctLogin() {
    const F = acctForm();
    if (F.busy) return;
    F.id = F.id.trim().toLowerCase();
    const err = !ACCOUNT_ID_RE.test(F.id) || !F.pw ? 'wrong' : acct.fake ? 'dev' : null;
    if (err) { F.err = err; render(); return; }
    const saved = loadSave();
    if (saved && SYS.game.canLoad(saved) && !F.arm) { F.arm = true; F.err = null; render(); return; }
    F.busy = true; F.err = null; render();
    const r = await CLOUD.signInAccount(F.id, F.pw);
    F.busy = false;
    if (r.ok) acctLearn(r.id);
    if (!r.ok || (r.save && !SYS.game.canLoad(r.save))) { F.err = r.ok ? 'read' : r.err; F.arm = false; render(); return; }
    if (r.save) acctAdopt(r.save, r.nick);
    acct.form = null;
    if (state.modal === 'acctLogin') state.modal = null;
    await acctOpen();
    if (!continueGame()) openNewGame();
    render();
}

/** 로그아웃 둘째 누름 — 게임을 연 탭이면 진행을 한 번 올리고(실패하면 멈춘다) · 이 브라우저의 세이브 · 닉네임을 지우고 새로고침(새 익명 계정 · §2-1 「로그아웃」) */
async function acctLogout() {
    acct.out = false;
    if (acct.fake) { flash('acct.err.dev'); render(); return; }
    if (acct.held && !frozen && G) {
        saveBeforeLeaving();
        track.sent = null;
        const r = await trackPush();
        if (!r.ok) { flash('acct.err.network'); render(); return; }
    }
    frozen = true;   // 더는 저장 · 원정 · 올리기를 안 한다 — 지운 세이브를 시계가 다시 쓰지 않게
    // 로그아웃이 안 되면 아무것도 안 지운다 — 계정에 묶인 채 세이브만 비면 새 게임이 계정의 사본을 덮는다
    const r = await CLOUD.signOutAccount();
    if (!r.ok) { frozen = false; flash('acct.err.network'); render(); return; }
    clearSave();
    const rec = loadTrack();
    rec.nick = '';
    writeTrack(rec);
    location.reload();
}

/** 계정 창 한 칸 — 이름 + 글 칸. 값은 화면 상태(`acct.form`)에 담는다 — 다시 그려도 안 잃는다(치는 동안은 `handBusy` 가 시계 그리기를 미룬다) */
function acctField(F, key, label, { type = 'text', ph = null, max, auto, go }) {
    const row = el('label', 'acct-row');
    row.appendChild(el('span', 'acct-k', t(label)));
    const inp = el('input', 'set-nick acct-in');
    inp.type = type;
    inp.spellcheck = false;
    inp.maxLength = max;
    inp.autocomplete = auto;
    inp.value = F[key];
    if (ph) inp.placeholder = t(ph);
    inp.oninput = () => { F[key] = inp.value; };
    inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    row.appendChild(inp);
    return row;
}

/** 오류 한 줄 · 보내는 버튼 — 두 창이 같이 쓴다 */
function acctFoot(box, F, label, cls, go) {
    if (F.err) box.appendChild(el('div', 'acct-err', t(`acct.err.${F.err}`)));
    const b = el('button', `btn ${cls} acct-go`, t(F.busy ? 'acct.busy' : label));
    b.disabled = F.busy;
    b.onclick = go;
    box.appendChild(b);
}

/** 계정 만들기 창 — 아이디 · 비밀번호 · 비밀번호 확인 · 「잊으면 못 찾는다」 한 줄 (§2-1 「계정」) */
function acctNewBody() {
    const F = acctForm();
    const box = el('div', 'acct-box');
    box.appendChild(acctField(F, 'id', 'acct.id', { ph: 'acct.idPh', max: 16, auto: 'username', go: acctCreate }));
    box.appendChild(acctField(F, 'pw', 'acct.pw', { type: 'password', max: 64, auto: 'new-password', go: acctCreate }));
    box.appendChild(acctField(F, 'pw2', 'acct.pw2', { type: 'password', max: 64, auto: 'new-password', go: acctCreate }));
    // 되돌릴 수 없는 선택의 경고 한 줄 — 「설명 문구는 도움말 탭 전용」(§12)의 의도된 예외
    box.appendChild(el('div', 'acct-note', t('acct.note')));
    acctFoot(box, F, 'acct.create', 'primary', acctCreate);
    return box;
}

/** 계정으로 불러오기 창 — 아이디 · 비밀번호 · 이 브라우저에 열 수 있는 세이브가 있으면 덮어쓰기 버튼(두 번 누른다 — §3 새 게임과 같은 손) */
function acctLoginBody() {
    const F = acctForm();
    const saved = loadSave();
    const live = !!saved && SYS.game.canLoad(saved);
    const box = el('div', 'acct-box');
    box.appendChild(acctField(F, 'id', 'acct.id', { max: 16, auto: 'username', go: acctLogin }));
    box.appendChild(acctField(F, 'pw', 'acct.pw', { type: 'password', max: 64, auto: 'current-password', go: acctLogin }));
    acctFoot(box, F, live ? (F.arm ? 'ng.overwriteConfirm' : 'acct.loadOver') : 'acct.load', live ? 'danger' : 'primary', acctLogin);
    return box;
}

/* ═══════════ 원정 (편성 · 전투 · 리포트) ═══════════ */

/**
 * 출발 — **라운드 단위로 진행한다** [2026-09-14 · R89 · SCREEN_DESIGN §4]. `departRun` 이 첫 라운드를 계산하고 보상은 아직 없다 —
 * 라운드가 끝나는 시각에 시각을 미는 쪽(관전 재생기 · 앱 시계)이 `advanceBattle` 로 정산한다. instant(개발용)는 재생 없이 끝까지 계산하고 리포트로.
 * `at` 은 출발 시각(기본 지금), `resume` 은 새 런의 재생 위치.
 * 앱 시계가 반복을 한 눈금 안에서 이어 세울 때 둘을 넘긴다 — 앞 런이 끝난 순간에 출발했고, 배속 · 판을 잇는다 (ADR-0102)
 */
function runBattle(stageId, { instant = false, tab = null, logf = null, dmgf = null, at = null, resume = null, preset = undefined, focus = true, defer = false, repeat = null, from = null, diff = undefined } = {}) {
    // preset — 나갈 편성 번호. 안 주면 **고른 편성**이고, 이어 달리기는 **도는 원정의 편성**을 넘긴다 (R122)
    // from — 이어 가는 런이면 **앞 런의 핸들**. 그 부대는 처음 나간 편성 그대로 나간다 — 그새 편성을 고쳐도 안 먹는다(철수하고 다시 보내야 먹는다 · 2026-09-29) ·
    //   **진 런의 재도전만** 고친 편성으로 나간다(로직이 가른다 · 지금 편성으로 못 나가면 굳힌 편성 · 2026-10-24)
    // focus — 이 런을 **보는 부대의 런으로 삼을까**. 안 보는 부대의 다음 런일 때만 false 다 (화면을 뺏지 않는다 · ADR-0316)
    // repeat — 출정 창의 반복 스위치(true/false). **창의 보내기로 나갈 때만** 넘긴다 — 이어 가는 런은 부대가 든 값 그대로다
    //   (로직이 같은 장소 동안 잇는다 · 2026-09-29 ADR-0432 — ~~고른 칸과 같은 스테이지면 창의 값을 옮긴다~~: 이어 가는 런이 고른 칸에 닿으면
    //   창을 마지막으로 열었던 값(다른 편성의 것일 수도 있다)이 덮어썼다)
    // diff — 이어 가는 런의 단(`game.nextRepeat` 의 답). 바퀴를 넘는 런이면 다음 단이다 — 안 주면 앞 런의 단 (2026-10-24 · R354)
    const was = G.difficulty;
    const r = instant ? SYS.game.resolveBattle(G, stageId, at ?? now(), preset) : SYS.game.departRun(G, stageId, at ?? now(), preset, from, diff);
    if (!r.ok) {
        // 도는 원정은 거절 사유가 아니다 — `departRun` 이 끊고 나간다 (R92). 거절이면 도는 원정도 그대로다
        // 이어 가는 런이 거절됐다 — 그 부대를 **멈춘다**(나가 있던 영웅이 풀린다). 서 있기만 하면 칸 사이에 붙잡힌 채 남는다 (2026-09-29).
        //   `stopped`(이미 철수 · 끊김 · 새 런이 섰다)면 멈출 것이 없다 — 철수가 `done` 으로 거절될 뿐이다
        if (from) {
            SYS.game.retreatRun(G, from, now()); save();
            if (r.err === 'stopped') { if (focus && !defer) render(); return; }   // 알릴 것이 없다 — 걷힌 재생기 자리만 다시 세운다
        }
        if (!focus) return;                 // 안 보는 부대의 다음 런이 거절됐다 — 보던 화면에 플래시를 얹지 않는다
        if (r.err === 'locked') flashStageLock(D.stages[stageId]);
        else flash({ noParty: 'exp.noParty', exploring: 'exp.departExploring', advancing: 'exp.departAdvancing', respawn: 'exp.departRespawn', bagFull: 'exp.departBagFull' }[r.err] ?? 'exp.cantDepart');
        if (defer) { clockRender = true; return; }   // 앱 시계가 낸 다음 런이 거절됐다 — 알리기만 하고 보던 화면은 그대로다 (ADR-0431)
        state.exp = 'idle';
        render(); return;
    }
    // 창의 반복 스위치를 이번 런에 옮긴다 — `departRun` 은 같은 장소를 돌던 부대의 값을 잇는다(v39). 창에서 보낸 출발만 창의 값으로 덮는다 (ADR-0432)
    const slot = runSlot(r.run?.preset ?? preset ?? G.preset);
    if (slot && repeat != null) slot.repeat = repeat === true;
    // 바퀴를 넘은 런이 고른 단을 밀었다 — 단 탭을 누른 것과 같이 보던 장을 걷는다(그 단의 다음에 갈 곳에 선다 · ADR-0586)
    if (G.difficulty !== was) { state.expChapter = null; state.expStage = null; }
    save();
    if (instant) { delete state.battles[r.run?.preset ?? preset ?? G.preset]; state.battle = null; toReport(r.run?.preset ?? preset ?? G.preset); render(); return; }
    // tab — 개발용 ?dev=play&bt=dmg: 우측 열의 판을 누적 데미지로 **골라** 헤드리스가 클릭 없이 닿게 한다(보이는 것은 `&lay=split` 일 때 · ADR-0130)
    // form — 진형을 **출발 순간에 찍는다** (2026-09-09). 관전 아레나가 이 값으로 파티 카드를 위아래로 민다
    // 옛 런의 재생기는 여기서 걷는다 — 두면 다음 render() 첫 줄이 **그 재생 위치를 새 런에 덮어써** 새 런이 옛 런이 끝난 시각부터
    //   재생됐다(2026-09-11 실측 — 앞 194초를 건너뛰었다 · ADR-0102). 이어 받을 것(배속 · 판)은 부르는 쪽이 `resume` 으로 넘긴다
    //   ⚠ 걷는 것은 **보는 부대로 옮겨 갈 때만**이다 — 안 보는 부대의 반복이 남의 재생기를 걷으면 보던 관전이 끊긴다 (ADR-0316)
    if (focus && stopBattle) { stopBattle(); stopBattle = null; }
    const no = r.run.preset;
    // 진형은 **그 부대가 굳힌 것**으로 찍는다 — 안 보는 부대의 반복이 고른 편성의 진형을 쓰면 아레나 줄이 남의 것이 된다 (ADR-0316) ·
    //   이어 가는 런은 처음 나간 편성의 자리 · 재도전은 새로 굳힌 자리다 — 어느 쪽이든 아레나 줄이 전투와 안 어긋난다 (2026-09-29 · 2026-10-24)
    const H = { run: r.run, result: r.run.result, stageId, form: formSnapshot(r.run),
        combatLessons: r.run.openingLesson ? { step: 'attack' } : null,   // 첫 원정 안내의 진행 — 이 핸들이 들고 관전을 다시 열어도 잇는다 (SCREEN_DESIGN §4-2 · ADR-1453)
        resume: resume ?? (tab || logf || dmgf ? { t: 0, speed: 1, running: true, tab, logf, dmgf } : undefined) };
    state.battles[no] = H;          // 부대마다 한 핸들 — 안 보는 부대도 앱 시계가 민다
    // 보는 부대의 런으로 삼는다. **화면을 관전으로 옮기는 것은 유저가 보낸 출발 · 떠 있는 띠의 세기뿐이다** — 앱 시계가 낸 다음 런(`defer`)은
    //   보던 화면을 안 뺏는다: 관전을 보고 있었으면 그대로 관전이 새 런이고, 리포트 · 스테이지를 보고 있었으면 남는다 (2026-09-29 · ADR-0431)
    if (focus) { state.battle = H; if (!defer) state.exp = 'battle'; }
    // 새 게임의 첫 원정 — 관전이 열릴 때 고른 영웅이 없다(아레나 빈 곳을 누른 것과 같은 상태 · ADR-0849) · 카드를 누르면 그때 고른다 (ADR-1476)
    if (focus && !defer && r.run.openingLesson) state.btNoPick = true;
    // defer — 앱 시계가 세운 다음 런(`tickBattle`)이다: 그리는 것은 다음 눈금 · 조작이 끝난 뒤 (ADR-0338). 유저가 보낸 런은 곧바로 그린다
    if (defer) clockRender = true;
    else render();
}

/** 보는 부대의 편성 번호 — 관전이 없으면 null */
const watchNo = () => state.battle?.run?.preset ?? null;
/**
 * 그 부대를 본다 [2026-09-24 · ADR-0316] — 재생기를 걷어 **보던 부대의 재생 위치를 받아 두고**(안 그러면 돌아왔을 때 처음부터 선다)
 * 관전을 그 핸들로 옮긴다. 핸들이 없는 칸은 세그먼트가 이미 막아 둔다
 */
function watchBattle(no) {
    const H = state.battles[no];
    if (!H) return;
    // 세던 세기(`auto`)는 **안 끈다** — 다음 런을 세던 부대를 두고 다른 부대로 옮겨 봐도 그 부대는 이어 간다(앱 시계가 세운다).
    //   ~~`auto: false`~~ 는 2026-09-29 걷었다 — 원정이 멈추지 않는데 바꿔 보기만으로 그 부대가 조용히 섰다 (ADR-0430)
    if (stopBattle) { const pos = stopBattle(); if (state.battle) state.battle.resume = pos; stopBattle = null; }
    state.battle = H;
    state.exp = 'battle';
    render();
}

/**
 * 원정 세그먼트 — 화면 전환(스테이지 / 관전 / 리포트). **상단바** crumb 오른쪽에 선다 [2026-09-11 사용자 지시 · ADR-0094 가 ADR-0016 을 대체].
 * **관전 칸은 부대 수의 끝(`balance.csv:concurrent_expedition_parties`)만큼 늘 선다** [2026-09-24 사용자 지시 · ADR-0316 · 2026-10-21 ADR-0691] — 아직 안 열린 부대(`limitsOf.expeditions` 너머)는 자물쇠 + 회색 · 이름만이다.
 *   칸 하나가 부대 하나(「Party I」 … — ko 에서도 영어 · 로마 숫자)이고
 *   글자는 부대 이름 · 상태는 색만 든다(없음 회색 · 도는 중 파랑 · 끝남 빨강 — ADR-0147). **부대가 하나뿐이어도 「Party I」 칸이다** [2026-09-25 사용자 지시 · ADR-0360].
 * `phase` 는 보통 재생 위치로 정한다(`battlePhase`) — 관전이 떠 있는 동안의 위치는 재생기가 들고 있어서, 끝나는 순간만 `onOver` 가 'over' 를 넘긴다.
 *   그 `phase` 는 **보는 부대의 것**이고 다른 칸은 제 핸들에서 읽는다.
 * **모든 탭에 선다** [2026-09-24 사용자 지시 · ADR-0353] — 채우는 것은 셸(`renderShell`)이다. 원정 탭 밖에서는 고른 칸이 없고 누르면 원정 탭의 그 관전으로 간다
 * **부대 칸만 선다** [2026-10-18 사용자 지시 · ADR-0661] — ~~Stages · Report 칸~~ 은 걷혔다: 스테이지는 원정 탭 버튼 · 리포트는 스테이지 화면 오른쪽 위의 [Report](`renderExpIdle`)
 */
function expNavBox(phase = battlePhase(state.battle)) {
    const n = SYS.game.limitsOf(G).expeditions;
    const watching = watchNo();
    const cells = Array.from({ length: D.balance.concurrent_expedition_parties }, (_, i) => {
        const no = i + 1, H = state.battles[no] ?? null;
        // 탐험 판에 나간 부대 — 지점 아이콘 + 지점 이름 · 그 장의 죄종 색 ▶ · 누르면 탐험 탭의 그 판 관전 (§4 · §8-4 · ADR-1401)
        const xr = H ? null : exRunOf(no);
        if (xr) return { id: `battle${no}`, label: t('exp.seg.partyAt', { n: M.roman(no),
            where: `<span class="seg-where"><img class="seg-ex-ico" src="${M.exploreIcon(xr.spot)}" alt="" draggable="false" onerror="this.remove()">${diffTag(xr.diff)}${exSpotName(xr.chapter, xr.spot)}</span>` }),
            cls: `seg-party seg-live seg-ex wf-sin-${chapterOf(xr.chapter)?.sin ?? 'wrath'}`, color: sinColor(chapterOf(xr.chapter)?.sin ?? 'wrath') };   // `wf-sin-*` = 고른 칸 낡은 네모의 죄종 색 그림 (ADR-1455)
        // 아직 안 열린 부대 — 자물쇠 + 회색 · 부대 이름만 · 안 눌린다(잠긴 챕터 칸과 같은 `seg-lock` · ADR-0691) · 올리면 그 편성을 여는 건물 랭크 (ADR-1181)
        if (no > n && !H) return { id: `battle${no}`, label: `<span class="lock-ico">${lockIcon(true)}</span>${t('exp.seg.party', { n: M.roman(no) })}`,
            disabled: true, cls: 'seg-party seg-none seg-lock', tip: presetLockText(no) };
        // 원정이 있는 부대는 이름 뒤에 **그 부대가 있는 스테이지**를 단다(「Party I - Ch1-1 파멸의 진영 II」 · ADR-0517) — 안 나간 부대는 흰 글씨 「Party I - 대기 중」(`seg-idle` · ADR-0912).
        //   스테이지 앞에 **챕터 · 장소 번호**(출정 창 · 리포트와 같은 「Ch장-장소」 · 말줄임이 끝부터 깎아 번호는 남는다 · ADR-1032)
        //   상단바가 모자라면 **스테이지 글자만** 줄여 「…」로 끝난다 — 부대 이름은 안 줄인다(style.css `.seg-where`)
        //   **도는 중의 색은 파랑이 아니라 그 스테이지의 챕터 죄종 색**이다 — 글자 · 고른 칸 테두리 전부(스테이지 목록 줄 · 출정 창과 같은 색 · ADR-0519) · 이름 앞에 ▶(`partyGo` · ADR-0689).
        //   **끝나도(져도) 그 색 그대로다** — 빨강으로 안 바뀐다(ADR-0522) · 없음 회색만 갈린다
        const at = H ? D.stages[H.stageId] : null;
        const ph = H && H === state.battle ? phase : battlePhase(H);
        //   **노말이 아닌 단을 도는 부대는 스테이지 앞에 난이도 이름**(`diffTag` — 같은 줄임 안에 든다 · ADR-0586)
        const label = at ? t('exp.seg.partyAt', { n: M.roman(no), where: `<span class="seg-where">${diffTag(runSlot(no)?.difficulty)}Ch${at.chapter}-${at.stage_num} ${L(stageName(at))}</span>` })
            : t('exp.seg.partyIdle', { n: M.roman(no) });
        return { id: `battle${no}`, label, cls: `seg-party seg-${H ? ph : 'idle'}${at ? ` wf-sin-${chapterOf(at.chapter)?.sin ?? 'wrath'}` : ''}`,
            color: at ? sinColor(chapterOf(at.chapter)?.sin ?? 'wrath') : undefined };
    });
    // 고른 칸 — **원정 탭에서 관전을 볼 때만** 선다(밖에서는 보고 있는 원정 화면이 없다 · ADR-0353) · **보는 부대의** 칸이다
    //   탐험 판의 칸은 **탐험 탭에서 그 판을 볼 때** 고른 칸이다 (ADR-1401)
    const cur = state.tab === 'expedition' && expScreen() === 'battle' ? `battle${watching}`
        : state.tab === 'explore' && state.exWatch && exRunOrHeld(state.exWatch) ? `battle${state.exWatch}` : null;
    const box = segmented(cells, cur, id => { const no = Number(id.slice(6)); if (state.battles[no]) watchParty(no); else if (exRunOf(no)) watchExplore(no); else idlePartyGo(no); });
    cells.forEach((c, i) => c.color && partyGo(box.children[i], c.color));
    return box;
}

/** 대기 중인 부대 칸 — 그 편성을 고른 채 **마지막으로 나간 곳의 출발 앞 화면**으로 (§4 · ADR-1024 · `game.lastGoOf`).
 *  원정 = 그 칸 · 그 단의 출정 창 · 탐험 = 그 지점 창(못 여는 지점이면 `exploreSel` 이 지도만 세운다) · 기록이 없거나 그 단이 잠겼으면 스테이지 화면 */
function idlePartyGo(no) {
    SYS.game.selectPreset(G, no);
    const last = SYS.game.lastGoOf(G, no);
    clearBagSel(); state.cmArm = null; state.exArm = null; state.exSel = null; state.exWatch = null;
    if (last?.kind === 'explore') {
        state.tab = 'explore';
        state.exSel = { chapter: last.chapter, spot: last.spot };
    } else {
        state.tab = 'expedition'; state.exp = 'idle';
        const stage = last ? D.stages[last.stageId] : null;
        if (stage && SYS.game.selectDifficulty(G, last.difficulty).ok) {
            state.expChapter = stage.chapter;
            state.expStage = last.stageId;
            state.expRepeat = false;
            state.modal = 'depart';
        }
    }
    save();
    render();
}

/** 관전으로 가는 버튼 — 칸 모양은 세그먼트 칸 그대로(챕터 죄종 색 글자 · 얇은 테두리) · **이름 앞에 같은 색 ▶ 하나** [2026-10-21 사용자 지시 · SCREEN_DESIGN §4 · ADR-0689 가 0688 의 채운 모양을 대체].
 *  ▶ 가 「누르면 본다」를 든다(style.css `.party-go`) — 상단바 부대 칸과 스테이지 목록 줄의 ▶ 부대 버튼이 같이 쓴다 */
const partyGo = (b, color) => { b.classList.add('party-go'); b.style.color = color; return b; };

/** 그 부대의 관전으로 간다 — 상단바 부대 칸 · 스테이지 목록 줄의 ▶ 부대 버튼 (ADR-0353 · ADR-0688).
 *  다른 탭에서 눌렀으면 원정 탭으로 — 탭 버튼과 같이 분해함이 닫힌다 (ADR-0184 · ADR-0673) ·
 *  그 편성이 고른 편성이 된다 — 다음에 여는 출정 창이 처음부터 이 파티로 선다 (ADR-1026) */
function watchParty(no) {
    // 관전을 보다가 **다른 부대**의 관전으로 넘어가면 장착 대상을 비운다 [2026-11-18 사용자 지시 · §4-2 · ADR-1272] —
    //   보던 부대에서 고른 영웅은 넘어간 판에 없다 · 빈 곳을 누른 것과 같은 상태(ADR-0849) · 다른 탭에서 들어오는 길은 그대로
    if (onBattleScreen() && no !== watchNo()) state.btNoPick = true;
    SYS.game.selectPreset(G, no); save();
    if (state.tab !== 'expedition') { state.tab = 'expedition'; clearBagSel(); }
    if (no === watchNo()) { state.exp = 'battle'; render(); return; }   // 보던 부대 — 관전 그대로 (재생기를 걷지 않는다)
    watchBattle(no);
}

/** 원정 세 화면 중 **지금 설 수 있는 것** — 관전은 볼 핸들이 있을 때 · 리포트는 끝난 리포트가 있을 때 · 아니면 스테이지.
 *  셸의 세그먼트(고른 칸)와 `renderExpedition`(서는 화면)이 같은 답을 쓴다 — 셸이 먼저 그려도 둘이 안 어긋난다 (ADR-0353) */
const expScreen = () => (state.exp === 'battle' && state.battle ? 'battle' : state.exp === 'report' && doneReports().length ? 'report' : 'idle');

/* ═══════════ 결투장(`colosseum` · 층 사다리) · 콜로세움(`arena` · ELO) (SCREEN_DESIGN §1 · ADR-0670 · 이름 맞바꿈 ADR-0760) ═══════════
   두 탭은 뼈대가 같다 — 왼쪽 레일(상대의 출처 · 결과가 움직이는 것)만 다르고 오른쪽 판은 `arenaStage` 하나가 그린다 */

/** 콜로세움(`arena`) 화면 상태를 그 세이브의 처음으로 — 후보는 처음 그릴 때 굴린다.
 *  `friend` = 친구와 전투 목록에서 고른 친선전 상대 `{id, nick, rating, team}` · `pick` = 고른 칸(0 ~ 후보 수 − 1 · 'friend') ·
 *  `reg` = 등록 판에 친 것 `{nick, no}` · `forceReg` = 등록했어도 등록 판을 세운다(`?dev=arena&reg=1`) · `users` = 친구와 전투 창 `{q, rows, cursor, busy}` (ADR-1042) */
const arenaReset = A => Object.assign(A, {
    owner: G, match: null, last: null, unfold: false, cands: null, pick: 1, friend: null, reg: null, forceReg: false, users: null, fresh: false, toast: null,
});
/** 등록 판이 서나 — 이름이 비었거나 방어 편성이 없다 (SCREEN_DESIGN §1 「등록 판」 · ADR-1042) */
const arenaGateOpen = A => !!G && (A.forceReg || !cleanNick(loadTrack().nick) || SYS.game.arenaDefense(G) === null);
/** 시련의 탑 화면은 세이브를 바꾸면 다음 도전 층에서 시작한다. */
const colosseumReset = C => Object.assign(C, { owner: G, match: null, last: null, unfold: false, floor: null, toast: null });
/** 고른 편성의 영웅 — 판 · 후보 이름 피하기가 같이 쓴다 */
const arenaPicked = () => SYS.game.partyOf(G).map(heroById).filter(Boolean);
/** 결과 한 단어 — 시간이 다 되면 무승부 (`arenaRecord` 의 outcome 어휘) */
const arenaOutcome = result => (result.reason === 'timeout' ? 'draw' : result.won ? 'win' : 'loss');
const ARENA_OUTCOME_KEY = { win: 'bt.won', draw: 'ar.draw', loss: 'bt.lost' };
/** 레이팅 변화 표기 — `+16` · `−8` · `±0` */
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
/** 콜로세움 상대 후보를 새로 굴린다 — 내 레이팅 근처 · 받은 고스트가 먼저(arena_design §9) · 이름은 고른 편성과 안 겹친다 · 가운데(비슷)가 골라진다 */
function arenaRollCands(A) {
    A.cands = SYS.arena.rollRatedCandidates(SYS.game.arenaState(G).rating, makeRng(crypto.getRandomValues(new Uint32Array(1))[0]), arenaPicked().map(h => h.name), arenaNet.pool ?? []);
    A.pick = A.pick === 'friend' && A.friend ? 'friend' : Math.floor(A.cands.length / 2);
}

/** 방어 편성 바꾸기 — 세이브에 적고 바로 올린다 (SCREEN_DESIGN §1 「온라인 데모」 · 해제는 화면에 없다 — ADR-1042) */
function arenaSetDefense(no) {
    if (!SYS.game.setArenaDefense(G, no).ok) return;
    Object.assign(arenaNet, { drop: no === null, sent: null });
    save();
    render();
    trackPush();
}

/** 방어 편성 상태 줄의 문구 키 — 세 명이 안 찼다 / 배포판에서만 / 올라감 (등록 전은 등록 판이 선다) */
function arenaDefStatus(no) {
    if (no === null || SYS.game.partyOf(G, no).length !== SYS.arena.teamSize) return 'ar.def.need';
    return TRACK_ON || arenaNet.fake ? 'ar.def.up' : 'ar.def.local';
}

/**
 * 등록 판 (SCREEN_DESIGN §1 「등록 판」 · ADR-1042) — 이름이 비었거나 방어 편성이 없으면 레일 · 판 대신 이것만 선다. 건너뛰는 길이 없다(다른 탭으로는 간다).
 * 이름 글 칸(+ 내 태그) · 열린 편성마다 한 줄(세 명이 찬 줄만 눌린다) · [등록]. 이름을 치는 동안은 다시 그리지 않는다 — [등록]의 눌림만 따라간다
 */
function arenaRegPage(main, A) {
    const ps = SYS.game.presetState(G), size = SYS.arena.teamSize;
    const full = no => SYS.game.partyOf(G, no).length === size;
    // 처음 채움 — 이미 정한 이름 · 방어 편성 · 아니면 고른 편성(세 명이 찼으면)
    A.reg ??= { nick: loadTrack().nick, no: SYS.game.arenaDefense(G) ?? (full(ps.activeNo) ? ps.activeNo : null) };
    const R = A.reg;
    const page = el('div', 'panel page arena-page');
    main.appendChild(page);
    page.appendChild(helpHeading('h2', 'arena-h', `${M.arenaArt('duel', 'arena-h-ico')}${t('nav.arena')}`, 'arena'));
    const card = el('div', 'ar-reg');
    card.appendChild(helpHeading('h3', 'sub-h', t('ar.reg.name'), 'reg_name'));
    const nameRow = el('div', 'ar-reg-name');
    const inp = el('input', 'set-nick ar-reg-input');
    inp.maxLength = NICK_MAX;
    inp.spellcheck = false;
    inp.value = R.nick;
    inp.placeholder = t('ar.reg.namePh');
    nameRow.appendChild(inp);
    if (arenaNet.me) nameRow.appendChild(el('small', 'ar-tag', tagText(arenaNet.me)));
    card.appendChild(nameRow);
    card.appendChild(helpHeading('h3', 'sub-h', t('ar.def'), 'defense'));
    const list = el('div', 'ar-reg-parties');
    for (let no = 1; no <= ps.count; no++) {
        const heroes = SYS.game.partyOf(G, no).map(heroById).filter(Boolean);
        const b = el('button', `ar-reg-party${R.no === no ? ' on' : ''}`,
            `<b>${M.roman(no)}</b><span class="ar-reg-faces">${heroes.map(heroFace).join('')}</span><small>${heroes.length} / ${size}</small>`);
        b.disabled = !full(no);
        b.onclick = () => { if (R.no !== no) { R.no = no; render(); } };
        list.appendChild(b);
    }
    card.appendChild(list);
    // 세 명이 찬 편성이 하나도 없다 — 편성 탭으로 가는 길
    if (!Array.from({ length: ps.count }, (_, i) => i + 1).some(full)) {
        const need = el('div', 'ar-reg-need');
        need.appendChild(el('span', 'muted', tLock('ar.reg.noParty', { n: size })));
        const edit = el('button', 'btn sm', t('ar.edit'));
        edit.onclick = () => { state.tab = 'party'; clearBagSel(); render(); };
        need.appendChild(edit);
        card.appendChild(need);
    }
    const go = el('button', 'btn primary ar-reg-go', t('ar.reg.go'));
    const ready = () => !!cleanNick(R.nick) && R.no !== null && full(R.no);
    go.disabled = !ready();
    inp.oninput = () => {
        if (inp.value.includes('#')) inp.value = cleanNick(inp.value, false);
        R.nick = inp.value;
        go.disabled = !ready();
    };
    inp.onkeydown = e => { if (e.key === 'Enter' && ready()) go.click(); };
    go.onclick = () => { if (ready()) arenaRegister(A); };
    card.appendChild(go);
    page.appendChild(card);
}

/** 등록 — 이름을 이 브라우저에(설정 닉네임과 같은 칸) · 방어 편성을 세이브에 적고 **곧바로 올린다** (ADR-1042) */
function arenaRegister(A) {
    const R = A.reg, nick = cleanNick(R.nick);
    if (!nick || !SYS.game.setArenaDefense(G, R.no).ok) return;
    const rec = loadTrack();
    rec.nick = nick;
    writeTrack(rec);
    Object.assign(arenaNet, { drop: false, sent: null });
    Object.assign(A, { reg: null, forceReg: false, fresh: true });
    save();
    render();
    trackPush();
}

/**
 * 친구와 전투 창 (SCREEN_DESIGN §1 「친구와 전투 창」 · ADR-1042) — 찾기 줄(글 칸 + [찾기]) · 목록(휘장 · 이름#태그 · 레이팅) · [더 보기].
 * 고르면 창이 닫히고 그 팀이 친선전 카드로 골라진 채 판에 선다(레이팅 변동 없음). 글 칸은 화면 상태에만 담는다(치는 동안 커서를 안 잃는다)
 */
function arenaUsersBody() {
    const A = state.arena;
    const U = A.users ??= { q: '', rows: null, cursor: null, busy: false };
    const box = el('div', 'ar-users');
    const bar = el('div', 'ar-users-bar');
    const inp = el('input', 'set-nick ar-users-q');
    inp.spellcheck = false;
    inp.maxLength = NICK_MAX + 5;   // 이름 + `#` + 태그 넷
    inp.value = U.q;
    inp.placeholder = t('ar.users.ph');
    inp.oninput = () => { U.q = inp.value; };
    inp.onkeydown = e => { if (e.key === 'Enter') arenaUsersFind(); };
    const find = el('button', 'btn sm', t('ar.users.find'));
    find.onclick = () => arenaUsersFind();
    bar.append(inp, find);
    box.appendChild(bar);
    const list = el('div', 'ar-users-list');
    const live = TRACK_ON || arenaNet.fake;
    if (!live) list.appendChild(el('div', 'ar-users-none muted', t('ar.users.local')));
    else if (U.rows === null) list.appendChild(el('div', 'ar-users-none muted', t('ar.users.loading')));
    else if (!U.rows.length) list.appendChild(el('div', 'ar-users-none muted', t('ar.users.none')));
    for (const x of (live ? U.rows : null) ?? []) {
        const row = el('button', 'ar-user', `${M.arenaArt(SYS.arena.tierOfRating(x.rating))}<b>${arenaWho(x.nick, x.id)}</b><em>${x.rating}</em>`);
        row.onclick = () => { Object.assign(A, { friend: x, pick: 'friend' }); state.modal = null; render(); };
        list.appendChild(row);
    }
    box.appendChild(list);
    if (live && U.cursor && !U.busy) {
        const more = el('button', 'btn sm ar-users-more', t('ar.users.more'));
        more.onclick = () => arenaUsersFind(true);
        box.appendChild(more);
    }
    return box;
}

/** 찾기 글 → `{name, tag}` — `#1234` = 태그 · `이름#1234` = 이름 + 태그 · 아니면 이름 앞 글자(빈 글 = 최근 순) */
function arenaUserQuery(text) {
    const m = String(text ?? '').trim().match(/^(.*?)#([0-9]{1,4})$/);
    return m ? { name: cleanNick(m[1]), tag: Number(m[2]) } : { name: cleanNick(text), tag: null };
}

/** 친구와 전투 목록 한 쪽을 받는다 — `more` 면 앞 쪽 뒤에 잇는다. 내 팀 · 검사를 못 지난 팀은 뺀다 · 가짜 고스트(`?dev=arena&ghosts=1`)는 받은 것에서 거른다
 *  (`quiet` = 가짜를 채우고 다시 그리지 않는다 — 부팅 중의 개발 장치) */
async function arenaUsersFind(more = false, quiet = false) {
    const U = state.arena.users;
    if (!U || U.busy) return;
    const q = arenaUserQuery(U.q);
    if (arenaNet.fake) {
        U.rows = (arenaNet.pool ?? []).map(p => ({ ...p, nick: arenaNet.nicks.get(p.id) ?? '' }))
            .filter(x => (q.tag === null || CLOUD.tagOf(x.id) === q.tag) && (q.tag === null ? x.nick.startsWith(q.name) : !q.name || x.nick === q.name));
        U.cursor = null;
        if (!quiet && state.modal === 'arenaUsers') render();
        return;
    }
    if (!TRACK_ON) return;
    U.busy = true;
    if (!more) Object.assign(U, { rows: null, cursor: null });
    if (state.modal === 'arenaUsers') render();
    const r = await CLOUD.listArena({ ...q, cursor: more ? U.cursor : null });
    U.busy = false;
    if (r.ok) {
        arenaNet.me = r.me;
        const rows = r.teams.filter(x => x.id !== r.me).map(arenaGhostOf).filter(Boolean);
        U.rows = more ? [...(U.rows ?? []), ...rows] : rows;
        U.cursor = r.cursor;
    } else if (!more) U.rows = [];
    if (state.arena.users === U && state.modal === 'arenaUsers') render();
}

/** 결투 관전 — 세 탭이 같은 재생기를 쓴다. 돌아오는 버튼 · 제목 · 배경(싸운 순간 판의 배경 — `match.bg`)만 다르다 · 재생 위치는 `arenaWatching` 이 받아 둔다.
 *  무한의 탑(ADR-1294)은 상대가 몬스터다 — `match.opponent` 가 비고 적은 런 결과의 `round` 이벤트가 세운다 · `match.stageId` 가 있어 몬스터가 원정처럼 떠오르며 서고
 *  남은 시간 칸이 선다 · 라운드 칸은 그 층의 종류(`match.rounds`) */
function arenaWatchPage(main, A, title, backLabel, onBack = null) {
    const page = el('div', 'bt-page page arena-watch');
    main.appendChild(page);
    const all = [...A.match.team, ...A.match.opponent];
    const items = Object.fromEntries(all.flatMap(p => p.gear.map(it => [it.uid, it])));
    const back = () => { A.match = null; if (onBack) onBack(); else render(); };
    arenaWatching = A.match;
    /* 아레나 아래 = 원정 관전이라면 보관 줄이 설 자리 — 같은 높이로 **두 팀 누적 데미지 판**이 선다 [2026-10-24 사용자 지시 · ADR-0766 · ADR-0769].
       보관 줄 높이는 칸 상한 ÷ 3 열로 정해져 상수가 아니다 — 같은 줄을 안 보이고 안 눌리게 세워 높이만 빌리고, 판은 재생기가 그 위에 그린다(`teamPane` · style.css `.arena-floor`) */
    const floor = el('div', 'arena-floor');
    const ghost = itemsPanel(heroById(state.heroUid));
    ghost.setAttribute('aria-hidden', 'true');
    floor.appendChild(ghost);
    const stop = mountBattle(page, {
        result: A.match.result, heroes: A.match.team.map(p => p.hero), resume: A.match.resume,
        potionLocks: potionLocksOpt(),   // 물약 칸의 잠긴 자리 — 원정 관전과 같다 (§4-2 · ADR-0716)
        title, background: A.match.bg, roundRows: A.match.rounds ?? [{ round_num: 1, round_type: 'normal' }],
        ...(A.match.stageId != null ? { stageId: A.match.stageId } : {}),
        // 몬스터 툴팁의 장비 칸 — 원정 관전과 같은 「착용 중」 카드 (ADR-0183 · 무한의 탑)
        monsterItemTipOf: (item, ctx, level) => tipCard(item, t('tip.equipped'), [], ctx, { level }),
        form: { byUid: Object.fromEntries(A.match.team.map(p => [p.uid, p.rank])) },
        combatOf: h => all.find(p => p.uid === h.uid)?.combat,
        itemOf: uid => items[uid] ?? null,
        itemTipOf: (h, it) => tipCard(it, t('tip.equipped'), [], all.find(p => p.uid === h.uid)?.combat, { level: h.level }),
        resultLabel: backLabel, returnLabel: backLabel,
        // 로그 · 누적 열은 닫은 채 시작 — 버튼으로 연 상태는 그 판(`match.layout`)에만 남는다 (ADR-1075)
        layout: A.match.layout ?? 'wide', onLayout: v => { A.match.layout = v; },
        now, frozenMs: FROZEN_GAP_MS, onEnd: back, onRetreat: back, teamPane: floor,
        teamView: state.tdmView, onTeamView: v => { state.tdmView = v; },   // 두 팀 판의 보기 — 취향 (ADR-0772)
    });
    // 세우는 도중 결과가 끝나 돌아갔다(`back` 이 안에서 다시 그렸다) — 덮어쓰지 않고 옛 재생기만 걷는다 (원정 관전과 같다 · #91)
    if (!page.isConnected) { stop(); return; }
    stopArena = stop;
    page.appendChild(floor);   // 전투 판 아래 — 재생기가 그 안에 두 팀 판을 그렸다
    if (isMobileLayout()) page.querySelector('.arena')?.appendChild(btMaxButton(state.tab === 'lab' ? 'mobile.battleTools' : 'mobile.battleDetails'));
}

/** 관전에서 돌아온 첫 그리기 — 결과를 미리 흘리지 않게 미뤄 둔 플래시를 여기서 띄운다 */
const arenaToast = A => { if (A.toast) { flash(A.toast.key, A.toast.params); A.toast = null; } };

function renderBattlefields(main) {
    const page = el('section', 'panel page battlefields-page');
    page.appendChild(el('h2', '', t('nav.battlefields')));
    const grid = el('div', 'battlefield-grid');
    for (const [id, art] of Object.entries(SPECIAL_BATTLES)) {
        const card = el('button', 'btn battlefield-card', `${M.arenaArt(art)}<span>${t(`nav.${id}`)}</span>`);
        card.type = 'button';
        card.dataset.battlefield = id;
        card.onclick = () => {
            openTab(id);
            main.tabIndex = -1;
            main.focus({ preventScroll: true });
        };
        grid.appendChild(card);
    }
    page.appendChild(grid);
    main.appendChild(page);
}

/** 머리 물음표의 안내(`hint.<id>`) — 탭 이름 키 → 안내 id · 없으면 결투장 */
const ARENA_HINT = { 'nav.colosseum': 'colosseum', 'nav.tagMatch': 'tagMatch' };
/** 박스 — 머리(탭 그림 + 탭 이름) + 왼쪽 레일 | 오른쪽 판 · `art` = `icons/arena/` 의 장식 그림 — 탭 이름을 따른다(콜로세움 = `colosseum` 건물 · 결투장 = `duel` 칼) */
function arenaShell(main, titleKey, art, rail, stage) {
    const page = el('div', 'panel page arena-page');
    main.appendChild(page);
    page.appendChild(helpHeading('h2', 'arena-h', `${M.arenaArt(art, 'arena-h-ico')}${t(titleKey)}`, ARENA_HINT[titleKey] ?? 'arena'));
    const wrap = el('div', 'arena-wrap');
    wrap.append(rail, stage);
    page.appendChild(wrap);
}

function renderColosseum(main) {
    const C = state.colosseum;
    if (C.owner !== G) colosseumReset(C);
    if (C.match) { arenaWatchPage(main, C, t('nav.colosseum'), 'cs.back'); return; }
    arenaToast(C);
    const floors = SYS.game.endlessFloors, cs = SYS.game.colosseumState(G), top = floors.length;
    const highest = Math.min(cs.next, top);
    if (!(C.floor >= 1 && C.floor <= highest)) C.floor = highest;
    const F = floors[C.floor - 1];
    const preview = SYS.game.endlessPreview(G, F.no);
    const rival = F.type === 'rival';
    const diff = !rival && F.difficulty !== D.difficultyList[0]?.id ? D.difficulties[F.difficulty] : null;
    const kind = t(rival ? 'cs.rival' : `kind.${F.type}`);
    const last = C.last;
    arenaShell(main, 'nav.colosseum', 'endless', ladderRail(C, floors, cs), arenaStage(C, {
        bg: stageBgOf(F.stageId),
        monsters: preview.enemies,
        opponent: preview.opponent,
        from: t(diff ? 'et.fromDiff' : 'et.from', { n: F.no, lv: F.level, kind, diff: diff ? L(diff.name) : '' }),
        fightLabel: t('cs.fight'),
        run: () => {
            const r = SYS.game.endlessFight(G, F.no, makeRng(crypto.getRandomValues(new Uint32Array(1))[0]));
            if (!r.ok) return null;
            if (rival) return { team: r.team, opponent: r.opponent, result: r.result };
            const team = r.units.map(u => {
                const h = heroById(u.uid);
                return { uid: u.uid, hero: structuredClone(h), gear: structuredClone(SYS.game.heroItems(G, h)), combat: u.combat, rank: u.rank };
            });
            return { team, opponent: [], result: r.result, stageId: F.stageId, rounds: [{ round_num: 1, round_type: F.type }] };
        },
        onFight: result => {
            const outcome = arenaOutcome(result);
            const r = SYS.game.colosseumRecord(G, F.no, outcome === 'win');
            save();
            C.last = { outcome, sec: result.durationSec, opened: r.advanced && F.no < top ? F.no + 1 : null };
            if (r.advanced) C.floor = Math.min(F.no + 1, top);
        },
        last: last ? t(last.opened ? 'cs.last.open' : 'cs.last', { result: t(ARENA_OUTCOME_KEY[last.outcome]), sec: last.sec, n: last.opened }) : null,
    }));
}

/** 사다리 한 줄의 층 수 · 줄 안 한 단의 층 수 — 화면 묶음이라 CSV 가 아니다 (ADR-1292) */
const CS_ROW_FLOORS = 10;
const CS_LINE_FLOORS = CS_ROW_FLOORS / 2;
/**
 * 층 사다리 레일 — 시련의 탑 · 무한의 탑이 같이 쓴다(ADR-1292 · ADR-1294). **10층씩 한 줄 · 맨 위 = 가장 높은 층의 줄**(올라가는 모양) · 줄 = 줄 머리 「41–50층」 + 층 칸 다섯씩 두 단(아랫단 = 앞 다섯 · 윗단 = 뒤 다섯).
 * 층 칸: 깬 층 `clear`(채움) · 다음 층 `next`(강조) · 안 열린 층 `locked`(못 누름) · 고른 층 `on`. 등급 · 휘장 · 승급전은 없다 (arena_design §7)
 * @param C 그 탭의 화면 상태(`floor` = 고른 층) · `floors` = 층 목록 `[{no}]` · `cs` = 오른 층 `{cleared, next}`
 */
function ladderRail(C, floors, cs) {
    const top = floors.length;
    const rail = el('div', 'arena-rail cs-rail');
    rail.appendChild(el('div', 'cs-progress', cs.cleared >= top ? t('cs.progressDone', { total: top }) : t('cs.progress', { n: cs.cleared, total: top })));
    const ladder = el('div', 'cs-ladder');
    const cell = x => {
        const st = x.no <= cs.cleared ? 'clear' : x.no === cs.next ? 'next' : 'locked';
        const b = el('button', `cs-floor ${st}${x.no === C.floor ? ' on' : ''}`, `<b>${x.no}</b>`);
        b.disabled = st === 'locked';
        b.onclick = () => { if (C.floor !== x.no) { C.floor = x.no; render(); } };
        return b;
    };
    const rows = [];
    for (let i = 0; i < top; i += CS_ROW_FLOORS) rows.push(floors.slice(i, i + CS_ROW_FLOORS));
    for (const mine of rows.reverse()) {
        const lo = mine[0].no, hi = mine.at(-1).no;
        const row = el('div', `cs-band${cs.cleared >= hi ? ' done' : ''}${mine.some(x => x.no === cs.next) ? ' current' : ''}`);
        row.appendChild(el('div', 'cs-band-name', t('cs.row', { a: lo, b: hi })));
        const steps = el('div', 'cs-floors');
        steps.style.setProperty('--cs-cols', CS_LINE_FLOORS);
        // 윗단(뒤 다섯)을 먼저 놓는다 — 줄 안에서도 위가 높은 층이다
        for (let j = Math.ceil(mine.length / CS_LINE_FLOORS) - 1; j >= 0; j--) {
            const line = el('div', 'cs-line');
            for (const x of mine.slice(j * CS_LINE_FLOORS, (j + 1) * CS_LINE_FLOORS)) line.appendChild(cell(x));
            steps.appendChild(line);
        }
        row.appendChild(steps);
        ladder.appendChild(row);
    }
    rail.appendChild(ladder);
    return rail;
}

let tagView = null;
function tagSession() {
    if (tagView?.owner !== G) tagView = { owner: G, order: (G.tagDefense ?? [1, 2, 3]).slice(),
        edit: null, match: null, series: null, pool: [], log: [], pick: null, pulled: 0, read: 'idle', published: null };
    return tagView;
}
function tagRedraw(view) {
    if (view === tagView && view.owner === G && state.tab === 'tagMatch' && !view.match && !view.edit && !state.modal) render();
}
// Publish the current registered presets. Serialize writes so that an older
// response cannot overwrite a newly registered order or rating.
async function tagSync() {
    if (!TRACK_ON || frozen || !G?.tagDefense) return;
    const view = tagSession();
    if (view.writing) { view.writeAgain = true; return; }
    const nick = cleanNick(loadTrack().nick);
    const roster = nick && SYS.game.tagExport(G);
    // 레이팅은 안 보낸다 — 서버 값이다 · fp = 서버가 같은 판의 데이터로 검사하게 (R625)
    const doc = roster ? { nick, team: JSON.stringify(roster), fp: D.fingerprint } : 'drop';
    const key = doc === 'drop' ? 'drop' : JSON.stringify(doc);
    if (key === view.published) {
        if (view.writeFailed) { view.writeFailed = false; tagRedraw(view); }
        return;
    }
    view.writing = true;
    try {
        const result = await CLOUD.pushArenaTeam(doc, 'tag');
        view.writeFailed = !result.ok;
        if (result.ok) view.published = key;
        if (result.ok && doc !== 'drop') takeRating('tagLeague', result.stats);
    } finally {
        view.writing = false;
        if (view.writeAgain && view.owner === G) { view.writeAgain = false; tagSync(); }
        tagRedraw(view);
    }
}
async function tagPull() {
    if (!TRACK_ON || frozen || !G) return;
    const view = tagSession();
    if (view.read === 'loading' || (view.read === 'ready' && now() - view.pulled < ARENA_PULL_MS)) return;
    view.read = 'loading';
    tagRedraw(view);
    const [response, mine] = await Promise.all([CLOUD.pullArena('tag', D.fingerprint), CLOUD.pullRatings()]);
    if (view.owner !== G) return;
    // 레이팅 숫자는 서버 값의 사본 — 받기와 함께 덮는다 (R625)
    if (mine.ok) { takeRating('tagLeague', mine.tag); takeRating('arena', mine.arena); }
    if (response.ok) {
        view.pool = [];
        for (const row of response.teams) {
            if (!row || row.id === response.me || !Number.isSafeInteger(row.rating) || row.rating < 0) continue;
            try {
                const parties = SYS.game.importTag(JSON.parse(row.team));
                if (parties) view.pool.push({ id: row.id, nick: row.nick, rating: row.rating, parties });
            } catch { /* Ignore an unreadable defense without dropping the other players. */ }
        }
        view.log = response.log.filter(x => x && Object.hasOwn(ARENA_DEF_RESULT, x.result));
        view.read = 'ready';
        view.pulled = now();
    } else view.read = 'failed';
    tagRedraw(view);
}

function tagButton(label, action, classes = '') {
    const button = el('button', 'btn sm ' + classes, label);
    button.type = 'button';
    button.onclick = action;
    return button;
}
const tagPartyLabel = no => t('pt.preset', { n: M.roman(no) });
function tagOrderSelect(order, slot) {
    const select = el('select', 'tag-order');
    select.setAttribute('aria-label', t('tag.orderSlot', { n: slot + 1 }));
    for (const no of [1, 2, 3]) select.add(new Option(tagPartyLabel(no), String(no)));
    select.value = String(order[slot]);
    select.onchange = () => {
        const other = order.indexOf(Number(select.value));
        [order[slot], order[other]] = [order[other], order[slot]];
        render();
    };
    return select;
}
function tagOwnParty(no) {
    const ranks = SYS.game.formationState(G, no).byUid;
    const team = SYS.game.partyOf(G, no).map(heroById).filter(Boolean).map(hero => ({
        hero, rank: ranks[hero.uid] ?? 0,
        actives: SYS.skill.activesFor(hero, { skillPlus: SYS.item.skillPlusOf(SYS.game.heroItems(G, hero)) }),
    }));
    return { no, team, loadout: SYS.game.arenaLoadout(G, no) };
}
function tagPartyCard(party) {
    const box = el('div', 'tag-party');
    const members = el('div', 'tag-members');
    for (const [i, p] of party.team.entries()) {
        const h = p.hero, line = el('div', 'tag-hero');
        const skills = p.actives.map(a => L(skillInfo(a.id).name)).join(' · ');
        const role = [i === 0 ? t('exp.leader') : '', t(p.rank ? 'exp.form.back' : 'exp.form.front'), className(h.cls)].filter(Boolean).join(' · ');
        line.innerHTML = heroFace(h) + '<div><b>' + escHtml(L(h.name)) + ' <small>Lv.' + h.level + '</small></b><small>' + role + '</small><small>' + skills + '</small></div>';
        members.appendChild(line);
    }
    box.appendChild(members);
    const cards = (party.loadout?.rules ?? []).map(r => t('tc.name.' + r.card));
    box.appendChild(el('small', 'tag-cards muted', cards.join(' · ') || t('ar.noTactic')));
    return box;
}
function tagRegistration(main, view) {
    const edit = view.edit ??= { order: (G.tagDefense ?? [1, 2, 3]).slice(), nick: cleanNick(loadTrack().nick) };
    const page = el('section', 'panel page tag-registration');
    page.appendChild(helpHeading('h2', 'arena-h', `${M.arenaArt(SPECIAL_BATTLES.tagMatch, 'arena-h-ico')}${t('nav.tagMatch')}`, 'tagMatch'));
    page.appendChild(el('h3', 'sub-h', t('tag.defOrder')));
    const count = SYS.game.presetState(G).count;
    const ready = SYS.game.tagReady(G, edit.order);
    if (!ready) page.appendChild(el('p', 'muted', t(count < 3 ? 'tag.locked' : 'tag.needNine')));
    for (const [slot, no] of edit.order.entries()) {
        const row = el('div', 'tag-reg-row');
        row.append(el('b', '', t('tag.round', { n: slot + 1 })), tagOrderSelect(edit.order, slot));
        const heroes = SYS.game.partyOf(G, no).map(heroById).filter(Boolean);
        row.append(el('span', 'ar-reg-faces', heroes.map(heroFace).join('')), el('small', 'muted', heroes.length + ' / 3'));
        page.appendChild(row);
    }
    const field = el('input', 'set-nick ar-reg-input');
    field.maxLength = NICK_MAX; field.value = edit.nick; field.placeholder = t('ar.reg.namePh');
    field.setAttribute('aria-label', t('ar.reg.name'));
    const actions = el('div', 'tag-actions');
    const register = tagButton(t('ar.reg.go'), () => {
        const nick = cleanNick(edit.nick);
        if (!nick || !SYS.game.setTagDefense(G, edit.order)) return;
        const rec = loadTrack(); rec.nick = nick; writeTrack(rec);
        view.order = edit.order.slice(); view.edit = null;
        save(); render(); tagSync(); tagPull();
    }, 'primary tag-register');
    register.disabled = !ready || !cleanNick(edit.nick);
    field.oninput = () => { edit.nick = field.value; register.disabled = !ready || !cleanNick(edit.nick); };
    actions.append(field, register, tagButton(t('ar.edit'), () => openTab('party')));
    if (G.tagDefense && ready) actions.append(tagButton(t('tag.back'), () => { view.edit = null; render(); }));
    page.appendChild(actions);
    main.appendChild(page);
}
function tagReplay(view, slot, sequential) {
    view.round = slot; view.sequential = sequential;
    view.match = { ...view.series.rounds[slot], bg: M.COLOSSEUM_BG, resume: null };
    render();
}
function renderTagMatch(main) {
    const view = tagSession();
    if (view.match) {
        const next = view.sequential && view.round + 1 < view.series.rounds.length;
        arenaWatchPage(main, view, t('nav.tagMatch') + ' · ' + t('tag.round', { n: view.round + 1 }),
            next ? 'tag.next' : 'tag.result', () => next ? tagReplay(view, view.round + 1, true) : render());
        return;
    }
    if (view.series) {
        const s = view.series, page = el('section', 'panel page tag-result');
        page.append(el('h2', '', t('nav.tagMatch')), el('h3', '', t(ARENA_OUTCOME_KEY[s.outcome]) + ' · ' + s.win + ' – ' + s.loss),
            el('div', 'ar-rating', t('ar.ratingFlash', { after: s.rating.after, delta: signed(s.rating.delta) })));
        for (const [i, r] of s.rounds.entries()) {
            const row = el('div', 'tag-reg-row');
            row.append(el('b', '', t('tag.round', { n: i + 1 })), el('span', '', tagPartyLabel(r.no) + ' / ' + tagPartyLabel(r.opposingNo)),
                el('span', '', t(ARENA_OUTCOME_KEY[r.outcome])), tagButton(t('tag.replay'), () => tagReplay(view, i, false)));
            page.appendChild(row);
        }
        page.appendChild(tagButton(t('tag.back'), () => { view.series = null; render(); tagPull(); }));
        main.appendChild(page);
        return;
    }
    if (view.edit || !G.tagDefense || !SYS.game.tagReady(G, view.order) || !cleanNick(loadTrack().nick)) {
        tagRegistration(main, view); return;
    }
    const s = G.tagLeague;
    const rail = el('aside', 'arena-rail tag-rail');
    rail.append(el('h3', 'sub-h', t('ar.rating')), el('b', 'ar-rating', String(s.rating)),
        el('small', 'muted', t('ar.record', { w: s.win, d: s.draw, l: s.loss }) + ' · ' + t('ar.peak', { n: s.peak })),
        tagButton(t('tag.defOrder') + ' · ' + G.tagDefense.map(M.roman).join(' / '), () => {
            view.edit = { order: G.tagDefense.slice(), nick: cleanNick(loadTrack().nick) }; render();
        }));
    let published = 'tag.pending';
    if (!TRACK_ON) published = 'ar.def.local';
    else if (!view.writing && view.writeFailed) published = 'tag.writeFail';
    else if (!view.writing && view.published && view.published !== 'drop') published = 'ar.def.up';
    rail.append(el('small', 'muted', t(published)), el('h3', 'sub-h', t('ar.cands')));
    // 후보 = 서버가 같은 규칙(`arena.pickNearest`)으로 고른 것 — 여기서는 레이팅 차 순으로 놓기만 한다 (R639)
    const candidates = SYS.arena.pickNearest(s.rating, view.pool);
    const rival = candidates.find(g => g.id === view.pick) ?? candidates[0];
    view.pick = rival?.id ?? null;
    for (const g of candidates) rail.appendChild(tagButton(arenaWho(g.nick, g.id) + ' · ' + g.rating, () => { view.pick = g.id; render(); }, g === rival ? 'on' : ''));
    if (!rival || view.read === 'failed') rail.appendChild(el('small', 'muted', t(view.read === 'failed' ? 'tag.readFail' : view.read === 'loading' ? 'ar.users.loading' : 'ar.cands.none')));
    if (TRACK_ON) rail.appendChild(tagButton(t('tag.refresh'), () => { tagSync(); tagPull(); }));
    rail.appendChild(el('h3', 'sub-h', t('ar.log')));
    if (!view.log.length) rail.appendChild(el('small', 'muted', t('ar.log.none')));
    for (const x of view.log) rail.appendChild(el('div', 'ar-log-row', arenaWho(x.nick, x.by) + ' · ' + t('ar.log.' + x.result)));
    const stage = el('div', 'tag-stage');
    stage.dataset.keep = 'tag-match';
    const head = el('div', 'tag-actions');
    // 태그매치는 서버가 판정한다(R625 · ADR-1499) — 답이 올 때까지 버튼이 잠기고(`view.judging`) · 못 닿으면 실패 알림 한 줄 · 레이팅은 서버 값의 사본
    const fight = tagButton(t('tag.fight'), async () => {
        if (!rival || view.series || frozen || view.judging) return;
        const mine = SYS.game.tagExport(G, view.order);
        if (!mine) return;
        view.judging = true; fight.disabled = true;
        const owner = G;
        const r = await CLOUD.fightArena('tag', rival.id, mine, D.fingerprint);
        view.judging = false;
        if (G !== owner || view.owner !== G || frozen) return;
        // 받은 후보 밖의 상대(`offer` · R639)면 간격을 무시하고 후보를 다시 받는다
        if (!r.ok) { flash(judgeFailKey(r.err)); render(); if (r.err === 'offer') { view.pulled = 0; tagPull(); } return; }
        takeRating('tagLeague', r.stats);
        const j = replayJudged('tag', mine, r);
        if (!j) { flash('ar.judgeFail'); render(); return; }
        view.series = { ...j.series, outcome: r.outcome, rating: { ok: true, ...r.rating } };
        if (r.repeat) flash('ar.ratingRepeat');   // 같은 상대 24시간 — 레이팅 그대로 (R631)
        tagReplay(view, 0, true); tagSync();
    }, 'primary tag-fight');
    fight.disabled = !rival || !!view.judging || !TRACK_ON;
    head.append(el('h3', 'sub-h', t('tag.attackOrder')), fight);
    stage.appendChild(head);
    for (const [slot, no] of view.order.entries()) {
        const row = el('section', 'tag-pair');
        const title = el('div', 'tag-pair-title');
        title.append(el('b', '', t('tag.round', { n: slot + 1 })), tagOrderSelect(view.order, slot));
        row.appendChild(title);
        const sides = el('div', 'tag-sides');
        const own = tagPartyCard(tagOwnParty(no));
        own.prepend(el('b', 'tag-side-name', t('tag.mine') + ' · ' + tagPartyLabel(no)));
        sides.appendChild(own);
        if (rival) {
            const other = rival.parties[slot], enemy = tagPartyCard(other);
            enemy.prepend(el('b', 'tag-side-name', arenaNick(rival.nick) + ' · ' + tagPartyLabel(other.no)));
            sides.appendChild(enemy);
        }
        row.appendChild(sides); stage.appendChild(row);
    }
    arenaShell(main, 'nav.tagMatch', 'colosseum', rail, stage);
}

function renderArena(main) {
    const A = state.arena;
    if (A.owner !== G) arenaReset(A);
    if (A.match) { arenaWatchPage(main, A, t('nav.arena'), 'ar.back'); return; }
    // 이름이 비었거나 방어 편성이 없으면 등록 판만 선다 (ADR-1042)
    if (arenaGateOpen(A)) { arenaRegPage(main, A); return; }
    arenaToast(A);
    // 결투 뒤 돌아오면 후보를 새로 굴린다 — 같은 상대를 되풀이 고르지 않게 (ADR-0670)
    if (!A.cands || A.fresh) { arenaRollCands(A); A.fresh = false; }
    if (A.pick === 'friend' && !A.friend) A.pick = Math.floor(A.cands.length / 2);
    const friend = A.pick === 'friend' ? A.friend : null;
    const cand = friend ? null : A.cands[A.pick] ?? null;
    const tierName = id => L(SYS.arena.tiers.find(x => x.id === id)?.name ?? { ko: id, en: id });
    const last = A.last;
    arenaShell(main, 'nav.arena', 'duel', arenaRail(A), arenaStage(A, {
        bg: M.COLOSSEUM_BG,
        opponent: friend ? friend.team : cand?.team ?? null,
        oppLoadout: friend ? friend.loadout ?? null : cand?.loadout ?? null,
        from: friend ? t('ar.fromFriend', { name: arenaWho(friend.nick, friend.id), rating: friend.rating })
            : cand ? t('ar.fromGhost', { name: arenaWho(arenaNet.nicks.get(cand.ghost), cand.ghost), tier: tierName(cand.tier), rating: cand.rating }) : null,
        fightLabel: t('ar.fight'),
        // 레이팅 결투는 서버가 판정하고 적는다 — 관전 중에 창을 닫아도 이미 적혔다 (arena_design §8 · R625 · ADR-1499)
        judge: friend ? null : () => arenaJudgeRated(A, cand),
        // 친선전(친구와 전투 목록)은 게임이 싸우고 레이팅 · 전적을 안 움직인다 — 방어자의 기록함에 「친선전」 한 줄은 서버 함수가 쓴다 (ADR-1042 · R625)
        onFight: result => {
            const outcome = arenaOutcome(result);
            if (TRACK_ON && friend.id !== arenaNet.me) CLOUD.pushFriendly(friend.id, outcome);
            A.last = { outcome, sec: result.durationSec, rated: false };
        },
        last: !last ? null : last.rated
            ? t('ar.last.rated', { result: t(ARENA_OUTCOME_KEY[last.outcome]), after: last.after, delta: signed(last.delta) })
            : t('ar.last', { result: t(ARENA_OUTCOME_KEY[last.outcome]), sec: last.sec }),
    }));
}

/**
 * 콜로세움 레일 — 리그 카드(휘장 · 리그 · 레이팅 · 다음 리그까지 막대 · 최고 · 전적 · 내 이름#태그) + 방어 편성 + 상대 후보(± 레이팅) + [새 상대] · [친구와 전투] + 방어 기록.
 * 후보 카드의 + / − 는 `arenaStakes` 그대로 — 고르기 전에 보여야 고르기가 판단이 된다 (arena_design §8)
 */
function arenaRail(A) {
    const s = SYS.game.arenaState(G), tiers = SYS.arena.tiers;
    const i = tiers.findIndex(x => x.id === SYS.arena.tierOfRating(s.rating)), T = tiers[i], N = tiers[i + 1];
    const rail = el('div', 'arena-rail ar-rail');
    const card = el('div', 'ar-league');
    card.appendChild(el('span', 'ar-league-ico', M.arenaArt(T.id)));
    const info = el('div', 'ar-league-info');
    // 리그 이름 + 바로 오른쪽 [전체 리그] — 리그 표는 레일에 없고 이 버튼이 여는 창에 있다 (ADR-1046)
    const nameRow = el('div', 'ar-league-name', `<span>${L(T.name)}</span>`);
    const allLeagues = el('button', 'btn sm ar-league-all', t('ar.leagues'));
    allLeagues.onclick = () => openModal('arenaLeagues');
    nameRow.appendChild(allLeagues);
    info.appendChild(nameRow);
    info.appendChild(el('div', 'ar-rating', `<b>${s.rating}</b><small>${t('ar.rating')}</small>`));
    // 막대 — 지금 리그 문턱에서 다음 문턱까지 어디쯤인가(마지막 리그면 가득 · 첫 문턱 아래면 빈 채)
    const pct = N ? Math.max(0, Math.min(1, (s.rating - T.ratingMin) / (N.ratingMin - T.ratingMin))) : 1;
    info.appendChild(el('div', 'ar-bar', `<i style="width:${(pct * 100).toFixed(1)}%"></i>`));
    info.appendChild(el('div', 'ar-next muted', N ? t('ar.toNext', { tier: L(N.name), n: N.ratingMin - s.rating }) : t('ar.topLeague')));
    card.appendChild(info);
    rail.appendChild(card);
    rail.appendChild(el('div', 'ar-record muted', `${t('ar.peak', { n: s.peak })} · ${t('ar.record', { w: s.win, d: s.draw, l: s.loss })}`));
    // 내 이름#태그 — 다른 플레이어에게 보이는 그대로 (ADR-1042 · 이름은 설정에서 바꾼다)
    rail.appendChild(el('div', 'ar-me', arenaWho(loadTrack().nick, arenaNet.me)));
    // 방어 편성 — 열린 편성 번호 · 아래 상태 한 줄 · 해제는 없다 (ADR-1040 · ADR-1042 · arena_design §9)
    rail.appendChild(helpHeading('h3', 'sub-h ar-def-h', t('ar.def'), 'defense'));
    const def = SYS.game.arenaDefense(G);
    const defRow = el('div', 'ar-def');
    const defBtn = (no, label) => {
        const b = el('button', `btn sm${def === no ? ' on' : ''}`, label);
        b.onclick = () => { if (def !== no) arenaSetDefense(no); };
        defRow.appendChild(b);
    };
    for (let no = 1; no <= SYS.game.presetState(G).count; no++) defBtn(no, M.roman(no));
    rail.appendChild(defRow);
    rail.appendChild(el('div', 'ar-def-st muted', t(arenaDefStatus(def))));
    rail.appendChild(helpHeading('h3', 'sub-h ar-cands-h', t('ar.cands'), 'opponents'));
    const list = el('div', 'ar-cands');
    A.cands.forEach((c, k) => {
        const st = SYS.game.arenaStakes(G, c.rating);
        const who = arenaWho(arenaNet.nicks.get(c.ghost), c.ghost);
        const b = el('button', `ar-cand player${A.pick === k ? ' on' : ''}`,
            `${M.arenaArt(c.tier)}<span class="ar-cand-r"><b>${c.rating}</b><small>${who}</small></span>`
            + `<span class="ar-cand-stake"><em class="up">${signed(st.win)}</em><em class="down">${signed(st.loss)}</em></span>`);
        b.onclick = () => { if (A.pick !== k) { A.pick = k; render(); } };
        list.appendChild(b);
    });
    // 후보는 다른 플레이어뿐 — 없으면 한 줄(받기를 안 하는 환경 · 받는 중 · 아무도 없음 · ADR-1045)
    if (!A.cands.length) list.appendChild(el('div', 'ar-cands-none muted', t(!(TRACK_ON || arenaNet.fake) ? 'ar.users.local' : arenaNet.pool === null ? 'ar.users.loading' : 'ar.cands.none')));
    // [친구와 전투]에서 고른 친선전 상대 — 후보 아래 한 장 · 레이팅 변동 없음 (ADR-1042 · ADR-1045)
    if (A.friend) {
        const F = A.friend;
        const b = el('button', `ar-cand friend player${A.pick === 'friend' ? ' on' : ''}`,
            `${M.arenaArt(SYS.arena.tierOfRating(F.rating))}<span class="ar-cand-r"><b>${arenaWho(F.nick, F.id)}</b><small>${t('ar.friendly')} · ${F.rating}</small></span><span class="ar-cand-stake muted">${t('ar.unrated')}</span>`);
        b.onclick = () => { if (A.pick !== 'friend') { A.pick = 'friend'; render(); } };
        list.appendChild(b);
    }
    rail.appendChild(list);
    const btns = el('div', 'ar-rail-btns');
    // [새 상대] — 서버에 새 후보를 묻는다(간격 없음 · `arenaTake` 가 굴리고 그린다 · R639) · 못 받으면 받아 둔 것으로 다시 굴리고 ·
    //   요청 제한 · 차단 · 판이 다름이면 그 알림 한 줄 (ADR-1042)
    const fresh = el('button', 'btn sm', t('ar.newCands'));
    fresh.onclick = async () => {
        if (await arenaPull(true, true)) return;
        if (Object.hasOwn(JUDGE_FAIL, arenaNet.err ?? '')) flash(judgeFailKey(arenaNet.err));
        arenaRollCands(A); render();
    };
    const users = el('button', 'btn sm', t('ar.users'));
    users.onclick = () => { A.users = { q: '', rows: null, cursor: null, busy: false }; openModal('arenaUsers'); arenaUsersFind(); };
    btns.append(fresh, users);
    rail.appendChild(btns);
    // 방어 기록 — 받기를 하는 환경에만 선다 · 보기 전용(레이팅 무관 · arena_design §9)
    if (TRACK_ON || arenaNet.fake) {
        rail.appendChild(helpHeading('h3', 'sub-h ar-log-h', t('ar.log'), 'defense'));
        const box = el('div', 'ar-log');
        const rows = arenaNet.log ?? [];
        if (!rows.length) box.appendChild(el('div', 'ar-log-none muted', t('ar.log.none')));
        for (const x of rows) {
            const tone = x.result === 'win' ? 'up' : x.result === 'loss' ? 'down' : '';
            box.appendChild(el('div', 'ar-log-row', `<span class="ar-log-at muted">${x.at ? agoText(x.at) : ''}</span><b>${arenaWho(x.nick, x.by)}</b><small>${x.friendly ? `${t('ar.friendly')} · ` : ''}${x.rating}</small><em class="${tone}">${t(`ar.log.${x.result}`)}</em>`));
        }
        rail.appendChild(box);
    }
    return rail;
}

/** 리그 창 (SCREEN_DESIGN §1 「리그 창」 · ADR-1046) — 리그마다 한 줄(휘장 · 이름 · 문턱 레이팅) · 맨 위 = 가장 높은 리그 · 내 리그 강조 · 위 리그는 흐린 휘장 */
function arenaLeaguesBody() {
    const tiers = SYS.arena.tiers, mine = SYS.arena.tierOfRating(SYS.game.arenaState(G).rating);
    const i = tiers.findIndex(x => x.id === mine);
    const lgs = el('div', 'ar-leagues');
    tiers.forEach((x, k) => lgs.prepend(el('div', `ar-lg${k === i ? ' on' : k > i ? ' above' : ''}`, `${M.arenaArt(x.id)}<span>${L(x.name)}</span><em>${x.ratingMin}</em>`)));
    return lgs;
}

/**
 * 오른쪽 판 — 세 탭이 같다 (SCREEN_DESIGN §1 「판」 · ADR-0670 · ADR-0606 · 0497 · 0490 · ADR-1294).
 * @param o.opponent 선 상대(`snapshotTeam` 모양) · null 이면 점선 카드 · `o.from` = 고르개 줄 오른쪽 끝의 출처 글 · `o.fightLabel` ·
 *        `o.onFight(result)` = 결과를 적는 쪽(세이브 · 결과 줄) · `o.last` = 결과 줄 글 ·
 *        `o.monsters` = 몬스터 상대(무한의 탑 — `round` 이벤트의 `enemies` 모양 · 관전의 몬스터 카드로 선다) · `o.run()` = 그 판의 단판을 돌려
 *        `{team, opponent, result, …관전에 넘길 것}` 을 낸다(무한의 탑 — 결투 대신 원정 라운드 · 없으면 `arena.fight`)
 */
function arenaStage(A, o) {
    const ps = SYS.game.presetState(G);
    const picked = arenaPicked();
    const f = formState(), ranks = f.byUid;
    const page = el('div', 'arena-main');
    const selection = el('div', 'arena-selection');
    // Party 버튼 = 우리 팀을 그 편성으로 바꾼다 — 아래 물약 · 전술이 위에서 아래로 다시 내려온다 (ADR-0497)
    selection.appendChild(presetSeg(ps, no => {
        if (no !== ps.activeNo) { SYS.game.selectPreset(G, no); save(); }
        A.unfold = true;
        render();
    }));
    selection.appendChild(helpHeading('h3', 'sub-h', t('ar.select', { n: picked.length }), 'team'));
    const edit = el('button', 'btn sm', t('ar.edit'));
    edit.onclick = () => { state.tab = 'party'; clearBagSel(); render(); };
    selection.appendChild(edit);
    if (picked.length !== SYS.arena.teamSize) selection.appendChild(el('span', 'muted', tLock('ar.needTeam', { n: SYS.arena.teamSize })));
    // 상대의 출처 — AI 는 AI 라고 적는다(사람인 척하지 않는다 · arena_design §7)
    if (o.from) selection.appendChild(el('span', 'arena-from', o.from));
    page.appendChild(selection);
    const opponent = o.opponent;
    /* 두 팀 = **관전 판 그대로** [2026-10-12 사용자 지시 · ADR-0606] — 위 상대 · VS · 아래 우리 팀, 카드도 관전 카드(`battle.js:unitPreview`).
       진형도 관전과 같다 — 후열만 VS 반대쪽으로 물러서고(칸의 `data-rank` · CSS `.side-*`) 가로 차례는 편성 보드와 같은 식(`formSeats`)이다.
       카드 값은 결투가 쓰는 스냅샷이다(내 도감 옵션 · 고른 편성의 전술 — ADR-0495 · 도감 2026-11-19 R554). 3명이 안 차면 스냅샷을 못 찍어 그 영웅의 지금 값으로 선다 */
    const snap = picked.length === SYS.arena.teamSize ? SYS.arena.snapshotTeam(picked, G.items, ranks, SYS.game.arenaLoadout(G)) : null;
    const all = [...(snap ?? []), ...(opponent ?? [])];
    const gear = Object.fromEntries((opponent ?? []).flatMap(p => p.gear.map(it => [it.uid, it])));
    const tips = {
        combatOf: h => all.find(p => p.uid === h.uid)?.combat ?? SYS.game.heroCombat(G, h),
        itemOf: uid => gear[uid] ?? itemOf(uid),
        itemTipOf: (h, it) => tipCard(it, t('tip.equipped'), [], tips.combatOf(h), { level: h.level }),
        // 몬스터 카드의 장비 칸 — 원정 관전과 같은 「착용 중」 카드 (ADR-0183 · 무한의 탑)
        monsterItemTipOf: (item, ctx, level) => tipCard(item, t('tip.equipped'), [], ctx, { level }),
    };
    // 배경은 관전 판과 같은 한 장이다 — 싸우는 순간 결투에 실어 관전이 그대로 깐다(이긴 뒤 고른 층이 다음 등급으로 옮아도 관전 배경은 안 바뀐다 · ADR-0761)
    const board = el('div', 'arena arena-prep has-bg');
    board.style.backgroundImage = arenaBgImage(o.bg);
    const enemySide = el('div', 'side side-enemy');
    // 무한의 탑 — 그 층의 무리가 관전의 몬스터 카드로 선다 · 자리는 몬스터 역할의 줄(관전과 같은 규칙 · ADR-1294)
    if (o.monsters) for (const cell of enemyPreviews(o.monsters, tips)) enemySide.appendChild(cell);
    else if (opponent) {
        const byRank = [];
        for (const p of opponent) (byRank[p.rank] ??= []).push(p);
        for (const { r, i } of formSeats(Array.from(byRank, m => m?.length ?? 0))) enemySide.appendChild(unitPreview(arenaUnit(byRank[r][i], 'enemy'), tips));
    } else enemySide.appendChild(arenaVacant('enemy', t('ar.noOpponent')));
    // 우리 팀은 고른 편성의 진형 칸 그대로라 빈자리도 제 칸에 선다
    const partySide = el('div', 'side side-party');
    for (const { r, i } of formSeats(f.caps)) {
        const uid = f.ranks[r][i], h = uid ? heroById(uid) : null;
        partySide.appendChild(h ? unitPreview(arenaUnit(snap?.find(p => p.uid === uid) ?? arenaSolo(h, r), 'party'), tips) : arenaVacant('party', t('ar.empty'), r));
    }
    board.append(enemySide, el('div', 'divider', '<span class="muted">VS</span>'), partySide);
    page.appendChild(board);
    page.appendChild(arenaLoadPanel(A.unfold));
    A.unfold = false;
    const controls = el('div', 'arena-actions');
    const fight = el('button', 'btn primary arena-fight', o.fightLabel);
    fight.disabled = !(opponent || o.monsters?.length) || picked.length !== SYS.arena.teamSize || !!A.judging;
    fight.onclick = () => {
        // 레이팅 결투 — 서버가 판정한다(R625 · ADR-1499): 답이 올 때까지 버튼이 잠기고(다시 그려도 `A.judging`) · 못 닿으면 결투가 안 선다(실패 알림은 `o.judge` 가)
        if (o.judge) {
            if (A.judging) return;
            A.judging = true;
            fight.disabled = true;
            o.judge().then(m => { if (m) A.match = { ...m, resume: null, bg: o.bg }; })
                .finally(() => { A.judging = false; render(); });
            return;
        }
        // 무한의 탑 — 상대가 몬스터라 원정 라운드 하나를 돈다(`o.run` · 우리 팀 · 결과 · 관전에 넘길 것을 낸다 · ADR-1294) · 결과는 관전 전에 적힌다
        if (o.run) {
            const m = o.run();
            if (!m) return;
            o.onFight(m.result);
            A.match = { ...m, resume: null, bg: o.bg };
            render();
            return;
        }
        // 고른 뒤 장비 · 전술 · 물약을 바꿨을 수 있어 출전 순간 다시 찍는다. 상대는 확인한 그대로다.
        //   전술 · 물약은 고른 편성의 것이다 — 물약은 재고에서 채우지만 결투는 재고를 안 줄인다 (ADR-0495)
        const loadout = SYS.game.arenaLoadout(G);
        const team = SYS.arena.snapshotTeam(picked, G.items, ranks, loadout);
        //   상대도 제 물약을 마신다 — 고스트는 받은 방어 편성의 칸(`o.oppLoadout` · arena_design §0 · R460)
        const result = SYS.arena.fight(team, opponent, makeRng(crypto.getRandomValues(new Uint32Array(1))[0]), loadout, o.oppLoadout ?? null);
        o.onFight(result);   // 결과는 관전 전에 적힌다 — 레이팅 · 오른 층 (arena_design §7 · §8)
        A.match = { team, opponent, result, resume: null, bg: o.bg };
        render();
    };
    controls.appendChild(fight);
    if (o.last) controls.appendChild(el('span', 'arena-last muted', o.last));
    page.appendChild(controls);
    return page;
}

/** 결투장 스냅샷 한 명(`arena.snapshotTeam`) → **관전 유닛 모양** (`battle.js:unitPreview` · ADR-0606).
 *  관전이 `result.party` 에서 읽는 자리를 스냅샷의 세부 능력치(`combat`)가 채운다 · 스킬 칸은 캐릭터 탭과 같은 레벨을 싣는다(`activeCells`) */
function arenaUnit(p, side) {
    const h = p.hero, cb = p.combat, hpMax = Math.round(cb.hp_max);
    return {
        side, hero: h, name: h.name, sin: h.sin, cls: h.cls, rank: p.rank,
        hp: hpMax, hpMax, period: cb.action_period, noBasic: cb.basic_attack === false,
        ...rangeCtx(cb), atkType: cb.attack_type, stats: h.stats, sheet: cb,
        skills: p.actives.map(a => ({ ...skillInfo(a.id), source: a.source, up: a.up ?? 0, lv: 1 + (a.up ?? 0) })),
    };
}

/** 3명이 안 찬 우리 팀의 한 명 — 스냅샷을 못 찍으니 그 영웅의 지금 값으로 같은 모양을 채운다(결투 시작은 어차피 잠겨 있다) */
const arenaSolo = (h, rank) => ({
    uid: h.uid, hero: h, rank, combat: SYS.game.heroCombat(G, h),
    actives: SYS.skill.activesFor(h, { skillPlus: SYS.item.skillPlusOf(SYS.game.heroItems(G, h)) }),
});

/** 비어 있는 자리 — 관전 카드와 같은 크기의 점선 카드 (우리 팀 빈자리 · 상대를 아직 안 찾음) */
function arenaVacant(side, text, rank = 0) {
    const cell = el('div', 'unit-slot v2');
    cell.dataset.rank = rank;
    cell.appendChild(el('div', `unit ${side} v2 vacant`,
        `<div class="unit-top"><span class="unit-ident"></span></div><div class="unit-body"><span class="muted">${text}</span></div>`));
    return cell;
}

/**
 * 우리 팀 카드 **아래에 늘 서는** 고른 편성의 **물약 → 파티 전술** [2026-10-03 사용자 지시 · ADR-0497 — ~~Party 버튼 아래 겹쳐 뜨는 판~~ ADR-0495].
 * **읽는 자리다** — 고치는 자리는 편성 탭이고, 둘 다 출정 창의 「들고 가는 것」과 같은 그림이다(`potionReadBlock` · `tacticReadBlock`).
 * 진형을 글로 적던 칸은 걷었다 — 위 카드 자리가 진형을 말한다 (ADR-0602)
 * @param unfold Party 버튼을 누른 직후 첫 그리기 — 칸마다 차례로 내려오는 연출을 단다
 */
function arenaLoadPanel(unfold) {
    const panel = el('div', `arena-load${unfold ? ' unfold' : ''}`);
    panel.appendChild(potionReadBlock(SYS.game.presetState(G)));
    panel.appendChild(tacticReadBlock('ar.noTactic'));
    return panel;
}

/* ═══════════ 관전 최대화 [2026-11-12 사용자 지시 · SCREEN_DESIGN §4-2 「최대화」 · ADR-1060] ═══════════
   원정 아레나 오른쪽 아래 버튼 — 탭 열 · 보관 칸을 걷고 관전 판이 위 줄(브랜드 · 상단바) 아래 한 장 폭 전체를 채운다(배율은 CSS `#app.bt-max`).
   브라우저 전체 화면은 안 켠다 — 한 장이 창에 맞춰 서므로(`fitStage`) 창을 줄이면 그 창 안에서 꽉 찬다.
   되돌리는 길 = 같은 버튼 · Esc · 관전을 떠남(`render`). 화면 상태라 세이브에 안 든다 */

/** 원정 관전 화면이 서 있나 — 최대화가 걸리는 화면은 이것 하나다(결투 · 콜로세움 관전엔 없다) */
function onBattleScreen() {
    return state.screen === 'game' && !!G && state.tab === 'expedition' && expScreen() === 'battle';
}

/** 최대화 버튼 — 그림은 선 SVG: 네 모서리(최대화) · 안쪽 모서리(원래 크기) · 툴팁은 이름 한 줄 */
const BT_MAX_PATH = {
    max: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
    unmax: 'M9 3v6H3M21 9h-6V3M15 21v-6h6M3 15h6v6',
};
function btMaxButton(mobileDetailsKey = 'mobile.inventory') {
    const mobile = isMobileLayout();
    const expanded = mobile ? !state.mobileBattleDetails : state.btMax;
    const key = mobile ? expanded ? mobileDetailsKey : 'mobile.battle' : state.btMax ? 'bt.unmax' : 'bt.max';
    const mobilePath = !expanded ? 'M15 5l-7 7 7 7M8 12h12'
        : mobileDetailsKey === 'mobile.inventory' ? 'M8 6V4h8v2M6 6h12l2 4v11H4V10zM8 13h8v5H8z'
        : mobileDetailsKey === 'mobile.battleTools' ? 'M4 7h16M4 17h16M8 4v6M16 14v6'
        : 'M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7';
    const b = el('button', 'bt-max-btn', `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${mobile ? mobilePath : BT_MAX_PATH[expanded ? 'unmax' : 'max']}"/></svg>`);
    b.type = 'button';
    b.setAttribute('aria-label', t(key));
    bindTipNode(b, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${t(key)}</div>`));
    b.setAttribute('aria-pressed', String(expanded));
    b.onclick = () => {
        if (isMobileLayout()) state.mobileBattleDetails = !state.mobileBattleDetails;
        else state.btMax = !state.btMax;
        render();
    };
    return b;
}

function renderExpedition(main) {
    // 세 화면이 같은 자리를 쓴다 — 세그먼트는 셸이 이미 세웠다(모든 탭 · ADR-0353). 서는 화면은 셸의 고른 칸과 같은 답이다
    state.exp = expScreen();

    if (state.exp === 'battle') {
        const { result, stageId } = state.battle;
        /* 관전 화면 한 장 [2026-09-11 사용자 지시 · ADR-0095 · ADR-0097] — 전투 판 + 가방이 박스(`.page`) 세로를 채운다.
           두 배치 다 아레나가 남는 세로를 먹고 가방 아랫변이 박스 끝(탭 내비 「새 게임」 줄 아랫변)에 붙는다 (style.css `.bt-page`) */
        const page = el('div', 'bt-page page');
        main.appendChild(page);
        const stop = mountBattle(page, {
            result, stageId, heroes: G.heroes, resume: state.battle.resume,
            combatLessons: state.battle.combatLessons,
            // 마지막 장면까지 넘겼다 — 미뤄 둔 첫 줄 완료 판을 세우고 길 안내 테두리를 그 [받기]로 (ADR-1487)
            onLessonEnd: () => { mainMission.refresh(); applyMissionGuide(); },
            potionLocks: potionLocksOpt(),   // 물약 칸의 잠긴 자리 — 다 지은 칸 수 · 자물쇠 · 여는 건물 랭크 (§4-2 · ADR-0716)
            shrine: state.battle.run?.report?.shrine ?? null,   // 이 런이 입은 신단 — 독립 헤드용 폴백.
            // 스테이지 띠 — **그 런에 한 번**(핸들에 적는다 · 다시 그려도 안 뜬다) · 재생기는 런의 처음일 때만 띄운다 · 노말이 아닌 단은 이름을 단다 (§4-2 · ADR-0663)
            intro: state.battle.introShown ? null : { diff: introDiff(state.battle.run?.difficulty) },
            // 지속 버프 아이콘 — 신단 · 전술 · 도감 각각에 올리면 그 런의 현재 효과를 묻는다.
            buffsOf: () => SYS.game.runBuffs(G, state.battle?.run),
            // 다음 런 — 어디로(칸) · 언제. 결과 띠가 남은 초와 그 칸 이름을 센다. 출발은 세기가 아니라 이 답이 정한다 (ADR-0300 · ADR-0430) · 부대마다 따로 묻는다 (v38).
            //   원정은 멈추지 않는다 — 이기든 지든 답이 있고, 철수 · 끊김 뒤에만 null 이다 (v39 · PLAN_stage_segments D7)
            upNext: () => SYS.game.nextRepeat(G, state.battle?.endedAt ?? now(), state.battle?.run?.preset ?? G.preset),
            // 이 런의 단 — 다음 런이 바퀴를 넘어 단이 바뀌면 결과 띠가 칸 이름 앞에 그 단 이름을 단다(옛 핸들 = 첫 단 · §4-2 「결과 띠」 · ADR-0779)
            difficulty: state.battle.run?.difficulty ?? D.difficultyList[0]?.id,
            // 이 런의 칸 챕터보스가 돌아오는 시각 — 이겨서 끝났으면 쓰러진 보스 카드의 초상이 무덤 명패다 (SCREEN_DESIGN §4-2 「무덤 명패」 · ADR-0590)
            graveAt: () => { const r = state.battle?.run; return r ? SYS.game.bossRespawnAt(G, r.stageId, r.difficulty) : null; },
            // 영웅 세부 옵션의 바탕 = **그 런의 전투 능력치**(신단 · 출발 때 전술 — 전투가 쓰는 값) · 캐릭터 탭은 영웅이 가진 값만 (SCREEN_DESIGN §2 · ADR-0708)
            combatOf: h => SYS.game.runCombat(G, state.battle?.run, h), itemOf, itemTipOf: (h, it) => equippedItemTipCard(h, it),
            // 몬스터 툴팁의 장비 칸 — 영웅 · 캐릭터 탭과 같은 「착용 중」 카드다 (ADR-0183 · ADR-0312). 스킬 숫자는 그 몬스터의 표시값(`ctx` — 재생기가 싣는다).
            //   세이브 밖 개체(`round` 이벤트의 `gear`)라 uid 로 못 찾는다 — 개체를 그대로 받는다
            monsterItemTipOf: (item, ctx, level) => tipCard(item, t('tip.equipped'), [], ctx, { level }),   // 레벨당 옵션 합계 = 그 몬스터 레벨(ADR-0954)
            // 유닛 툴팁 — 현재 착용 장비 + 캐릭터 탭과 같은 세부 옵션 + Alt 장비 hover의 기존 「착용 중」 아이템 카드 (ADR-0171 · ADR-0182 · ADR-0183)
            // 장착 대상 — 영웅 카드를 누르면 그 영웅으로 바뀐다 [2026-09-15 사용자 지시 · SCREEN_DESIGN §4-2 · ADR-0137].
            //   아래 보관 칸의 장착 · 비교가 그 영웅을 향한다. 다시 그려도 재생은 resume 으로 이어진다(가방 칸 클릭과 같은 길)
            pickedUid: state.btNoPick ? null : state.heroUid, onPickHero: uid => { state.heroUid = uid; state.btNoPick = false; render(); },
            // 아레나 빈 곳 클릭 — 장착 대상을 비운다: 테두리가 걷히고 카드를 다시 누를 때까지 보관 칸이 아무도 안 향한다 (§4-2 · ADR-0849)
            onPickNone: () => { if (state.btNoPick) return; state.btNoPick = true; render(); },
            // 본 적 없는 레벨업 — 카드 신원의 `Lv` 가 반짝이고 그 글자를 누르면 걷힌다 (SCREEN_DESIGN §4-2 · ADR-0440)
            lvUnseen, onLvSeen: lvSee,
            // 진형 (⚠ 목업 · SCREEN_DESIGN §4-1) — 출발 순간에 찍은 스냅샷이다. 재생기는 이 값으로 **자리만** 민다
            form: state.battle.form,
            // 관전 배치 — 'wide'(아레나 전폭 · 로그 · 누적 없음) / 'split'(아레나 + 우측 딜미터 열 · ADR-0130).
            // 재생 위치(resume)가 아니라 **취향**이라 화면 상태가 든다 — 런이 바뀌어도 남고, 세이브에는 안 들어간다
            // 최대화 중이면 로그 열이 아레나 폭을 바꾸므로 메인 배율을 다시 잡는다 — 재생기가 배치를 그린 뒤에 돈다(마이크로태스크 · ADR-1066)
            layout: state.btLayout, onLayout: v => { state.btLayout = v; if (state.btMax) queueMicrotask(fitStage); },
            now, frozenMs: FROZEN_GAP_MS,   // 시각은 실제로 흐른 시간이 민다 · 문턱을 넘은 공백은 밀지 않는다 (ADR-0102)
            // 라운드 넘기기 — 재생기가 시각을 밀기 **전에** 부른다: 그 시각까지 끝난 라운드를 정산하고 다음 라운드를 붙인다 (R89)
            onTime: (tNow, speed) => advanceBattle(state.battle, tNow, now(), speed),
            // 박자 — 런 핸들의 것을 빌려 준다: 앱 시계와 한 벌이라 걷었다 다시 세워도 세움이 이어지고, 보든 안 보든 같은 빠르기다 (ADR-0654) ·
            //   `end` 에 닿은 실제 시각은 결과 띠가 다음 런을 세기 전에 받는다
            pace: paceOfRun(state.battle), onDone: at => noteEnded(state.battle, at),
            // 재생이 런의 끝에 닿았다 — 상단 세그먼트만 갈아 끼워 관전 칸을 「전투 종료」로 (ADR-0147). 재생기를 걷지 않는다 —
            //   다시 그리면 아레나 · 로그 · 결과 띠가 통째로 다시 선다(라운드 정산이 보관 칸만 갈아 끼우는 `refreshBattleBag` 와 같은 길)
            onOver: () => $('.tab-seg')?.replaceChildren(expNavBox('over')),
            // 철수 — 옛 「건너뛰기」 자리 (R89) · **원정을 멈추는 길**이다(나머지 하나는 게임 끄기 · PLAN_stage_segments D7).
            //   도는 런 = 진행 중이던 라운드를 버리고 끝낸다 · **끝나 다음 런을 세던 런 = 이어 가기만 끈다**(리포트는 그대로 · v39 · ADR-0430). 둘 다 리포트로 간다
            onRetreat: () => {
                const B = state.battle;
                if (stopBattle) { const pos = stopBattle(); if (B) B.resume = { ...pos, auto: false }; stopBattle = null; }
                if (B) {
                    const done = B.run.done;
                    noteEnded(B, now());   // 엔진은 끝났는데 박자가 마지막 세움에 서 있던 런 — 끝난 순간을 비워 두지 않는다(챕터보스 재등장 · ADR-0654)
                    SYS.game.retreatRun(G, B.run, now());   // 끝난 런이 이어 가는 중이 아니면(이미 멈췄다) 거절될 뿐이다 — 리포트로 가는 것은 같다
                    if (samePlace(runSlot(B.run.preset)?.stageId, state.expStage)) state.expRepeat = false;   // 철수는 반복도 끈다 — 출정 창의 버튼과 어긋나지 않게
                    if (!done) {
                        delete state.battles[B.run.preset];   // **그 부대만** 놓는다 — 다른 부대는 그대로 돈다 (ADR-0316)
                        state.battle = null;       // 버린 라운드는 다시 볼 것이 없다 · 끝난 런은 결과 띠째 관전에 남는다 (ADR-0140)
                    }
                }
                save(); toReport(B?.run.preset); render();
            },
            onEnd: (auto, skip = false) => {
                // 재생기를 먼저 걷는다 — 이어지는 런은 배속 · 판을 잇고 시각만 0 에서 시작한다 (§4 · ADR-0102)
                const pos = stopBattle ? stopBattle() : state.battle?.resume;
                stopBattle = null;
                // 다음 출발은 `game.nextRepeat` 가 정한다 — 어디로(다음 칸 · 같은 칸) · 끝난 순간 + [balance.csv:repeat_restart_sec] (ADR-0300 · ADR-0430). 세기가 끝나 부른 것(`auto`)일 때만 나간다
                const nx = auto ? SYS.game.nextRepeat(G, state.battle?.endedAt ?? now(), state.battle?.run?.preset ?? G.preset) : null;
                // `skip` = 결과 띠의 [건너뛰기] — 같은 답을 **지금** 내보낸다(출발 시각만 앞당긴다 · SCREEN_DESIGN §4-2 · ADR-0453)
                const at = nx && skip ? Math.min(nx.at, now()) : nx?.at;
                // 챕터보스가 죽어 있는 동안의 [건너뛰기]는 아무것도 안 한다 — 당겨 보내면 출발이 `respawn` 으로 거절돼 그 부대가 멈춘다.
                //   띠가 버튼을 안 세우지만(SCREEN_DESIGN §4-2) 눌린 채 들어오면 세기를 이어 간다 (R240)
                if (nx && at < (nx.respawn ?? -Infinity)) { if (state.battle) state.battle.resume = { ...pos }; save(); render(); return; }
                if (nx) runBattle(nx.stageId, { at, resume: { ...pos, t: 0, wall: at, auto: false }, preset: nx.preset, from: state.battle?.run, diff: nx.difficulty });   // 처음 나간 편성 그대로 · 진 런의 재도전은 고친 편성 (2026-09-29 · 2026-10-24)
                // [리포트 보기](`auto` 가 아니다) — 리포트로 가되 **세기는 안 끊는다**: 세던 것(`pos.auto`)을 앱 시계가 이어 세운다.
                //   멈추는 길은 철수 · 게임 끄기뿐이다 (2026-09-29 · ADR-0430 — ~~[리포트 보기]가 세기를 끊었다~~)
                else {
                    if (state.battle) state.battle.resume = { ...pos };
                    save();
                    if (!auto) toReport(state.battle?.run?.preset);
                    render();
                }
            },
            // ~~onNext [다음 스테이지](ADR-0141) · onRetry [다시 도전](ADR-0138 · ADR-0212)~~ 은 2026-09-29 삭제 — 원정이 멈추지 않아
            //   이긴 런은 다음 칸 · 진 런은 같은 칸으로 저절로 이어진다 (SCREEN_DESIGN §4-2 · ADR-0430)
        });
        // 세우는 도중에 판이 갈렸다 — 결과 띠가 이미 다 센 런을 되살리면 띠가 곧바로 다음 런을 내보내고(`onEnd`) 그 안에서 다시 그린다.
        //   안쪽 그리기가 새 판 · 새 재생기를 세웠으니 바깥은 덮어쓰지 않고 옛 재생기만 걷는다 — 덮으면 보이는 재생기가 고아가 되고
        //   다음 런이 옛 재생 위치(멈춤)를 이어받아 멈춘 채 섰다 · 보관 칸도 떨어진 판에 붙었다 (DEV_PLAN §4 #91)
        if (!page.isConnected) { stop(); return; }
        stopBattle = stop;
        state.battle.introShown = true;
        // 최대화 버튼 — 아레나 오른쪽 아래 구석 (§4-2 「최대화」 · ADR-1059). 아레나 빈 곳 누름(장착 대상 비우기)은 버튼을 안 센다
        page.querySelector('.arena')?.appendChild(btMaxButton());
        // 아레나 아래 가방 — 접속 중 = 원정 전투 + 아이템 정리 (GAME_DESIGN §3). 라운드를 이길 때마다 드롭이 들어오고(`refreshBattleBag`)
        //   여기서 바꾼 장비는 보스전에서도 **그 순간** 먹는다. 칸 · 그림 크기는 캐릭터 탭 가방과 같다 (`.bag` · ADR-0097)
        //   인벤토리는 **보는 부대의 것**으로 연다 — 관전에 들어오거나 보는 부대가 바뀔 때만 부대 버튼을 그 부대로 옮긴다.
        //   보는 동안 버튼으로 고른 것은 다시 그려도 그대로다 (§4-2 · ADR-0521)
        const wn = watchNo() ?? 0;
        if (wn && wn !== invWatchPrev) state.invNo = wn;
        state.invWatch = wn;
        battleBag = itemsPanel(bagHero());
        page.appendChild(battleBag);
        return;
    }
    if (state.exp === 'report') return renderExpReport(main);
    renderExpIdle(main);
}

/** 파티에 넣고 뺀다 — 편성 탭 영웅 띠의 클릭 (2026-08-27, 옛 파티·벤치 행을 띠가 대신한다) · **고른 편성**에 작용한다 · 오류는 `pt.err.<코드>` (§15 · R122) */
const toggleParty = h => {
    const r = SYS.game.toggleParty(G, h.uid, now());
    if (!r.ok) flash(`pt.err.${r.err}`);
    else save();
    render();
};

/** 원정에서 볼 챕터 — 고른 것이 있으면 그것, 없으면 **다음에 갈 곳**(해금됐고 안 깬 첫 스테이지)의 챕터.
 *  그것도 없으면(전부 깼다) **마지막 해금 챕터**다. 탭을 열면 지금 하는 자리에 선다 (ADR-0067) */
function expChapter() {
    const ids = D.chapterList.filter(c => c.id <= D.difficulties[curDiff()].lastChapter).map(c => c.id);
    if (ids.includes(state.expChapter)) return state.expChapter;
    // 해금 · 깬 기록은 **고른 난이도의 것** — 단을 바꾸면 그 단의 다음에 갈 곳에 선다 (ADR-0586)
    const unlocked = D.stageList.filter(s => SYS.game.stageUnlocked(G, s.stage_id));
    const next = unlocked.find(s => !SYS.game.stageCleared(G, s.stage_id));
    return (next ?? unlocked[unlocked.length - 1])?.chapter ?? ids[0];
}

/** 고른 난이도 단 — 안 열린 단을 든 세이브면 첫 단이다(`game.difficultyState`) · 목록 · 출정 창의 칸 레벨이 이 단을 읽는다 (ADR-0586) */
const curDiff = () => SYS.game.difficultyState(G).cur;
/** 칸 레벨 — **고른 단의** 몬스터 레벨(`game.stageLevel` · 노말은 `stage.csv:dlvl`) */
const stageLv = z => SYS.game.stageLevel(z.stage_id, curDiff());
/** 난이도 이름 조각 — **첫 단(노말)이면 빈 글자**다 · 부대 칸 · 리포트 머리의 스테이지 앞에 선다(옛 리포트 = 단 없음 = 노말 · ADR-0586) */
const diffTag = id => (id && id !== D.difficultyList[0]?.id && D.difficulties[id] ? `<span class="diff-tag">${L(D.difficulties[id].name)}</span> ` : '');
/** 스테이지 띠의 난이도 이름 — 노말이 아닌 단만(노말은 null · `diffTag` 와 같은 규칙 · §4-2 · ADR-0663) */
const introDiff = id => (id && id !== D.difficultyList[0]?.id && D.difficulties[id] ? L(D.difficulties[id].name) : null);

/** 잠긴 장의 한 줄 — 「1장 보스 클리어」(그 장을 여는 앞 장 보스 · `game.chapterGate`) · 여는 칸이 없는 장(`chapter_open_max` 뒤)은 「준비 중」
 *  (SCREEN_DESIGN §4-1 · §8-4 · ADR-0719 — 장은 앞 장 보스를 깨면 저절로 열린다 · R319) */
const chapterNeedArgs = ch => { const g = SYS.game.chapterGate(ch); return g ? ['exp.chNeed', { ch: D.stages[g].chapter }] : ['cn.pending', {}]; };
const chapterNeedText = ch => t(...chapterNeedArgs(ch));
const flashChapterNeed = ch => flash(...chapterNeedArgs(ch));
/** 잠긴 스테이지가 왜 잠겼나 — 그 장이 안 열렸으면 「1장 보스 클리어」 · 장은 열렸으면 「이전 스테이지 클리어」 */
const stageLockText = z => (SYS.game.chapterOpen(G, z.chapter) ? t('exp.locked') : chapterNeedText(z.chapter));
/** 잠긴 난이도 단의 한 줄 — 「노말 5장 보스 클리어」(`difficultyState` 의 `gate` — 앞 단 · 여는 칸) · 탭 옆 다음 단 글과 잠긴 탭 툴팁이 같이 쓴다 (§4-1 · ADR-1181) */
const diffNeedText = g => t('exp.diff.need', { d: L(D.difficulties[g.from].name), ch: D.stages[g.stageId].chapter });
const flashStageLock = z => (SYS.game.chapterOpen(G, z.chapter) ? flash('exp.locked') : flashChapterNeed(z.chapter));
/** 부서진 글자 — 한 자씩 `<i>` 로 감싼다 · 끝 글자들이 무너지는 모양은 CSS(`.seg-crumble`)와 필터(`index.html #fx-crumble`)가 든다 (§4-1 · ADR-0739) */
const crumbleLabel = s => `<span class="crumble">${[...s].map(c => `<i>${c}</i>`).join('')}</span>`;

function renderExpIdle(main) {
    // 재접속 알림(「부재 중」 · `G.notice`)은 그리지 않는다 [2026-11-15 사용자 지시 · ADR-1178] — 끊긴 원정의 결과는 마지막 리포트가 든다

    /* ⚠ **영웅 띠는 여기 없다** [2026-09-10 사용자 지시 · SCREEN_DESIGN §4-1 · ADR-0085 가 ADR-0055 를 대체].
       원정에서 로스터가 서는 자리는 **출정 창 안** 하나다(`departBody`). 탭 최상단에 두던 판을 걷은 이유는
       거기서 **아무 결정도 안 끝나기 때문**이다 — 갈 곳이 안 정해진 편성은 결정이 아니고, 창이 그 둘(누구를 · 어디로)을
       한 판에서 받는다. 걷힌 만큼 이 화면은 **스테이지 목록 하나**가 된다 — 「어디를 갈지 먼저」(2026-08-27)의 원형이다.
       ⚠ 관전·리포트에 안 세우던 옛 규칙은 그대로다 — 그 둘은 전투 화면만 본다.
       스테이지 — **고른 챕터 하나**만 (ADR-0067). 그 안의 잠긴 스테이지도 그린다 */
    // 제목 줄이 없다 [2026-09-11 사용자 지시 · ADR-0094] — 화면 전환은 상단바로 올라갔고, 「원정 지역」은 crumb · 챕터 줄 · 행이 이미 말한다.
    // 패널 윗변에 난이도 탭이 붙고 · 패널의 첫 줄이 챕터 세그먼트다 (ADR-0596 · `exp.zones.h` 는 도움말이 계속 부른다)
    const zp = el('div', 'panel');
    /* 챕터 세그먼트 — **한 챕터가 한 화면**이다 [2026-09-09 사용자 지시 · ADR-0067 · 도감 몬스터 세그먼트와 같은 문법(§9)].
       **전 챕터가 선다**(숨기지 않는다) — 단 **고른 단에서 칸이 하나도 안 열린 장은 꺼진 버튼**이다 [2026-10-23 사용자 지시 · ADR-0740 이 ADR-0067 의 「잠긴 챕터도 눌러 본다」를 대체].
       판정은 `stageUnlocked`(고른 단) 하나라 노말 · 나이트메어(그 단의 앞 장 보스) · 헬(열린 장마다 첫 칸) · 관리자 모드가 한 줄로 맞는다.
       넘기면 **전진 패널을 닫는다** — 패널은 스테이지 행에 딸려 있어서, 안 닫으면 영웅 띠만 흐린 채 보드가 사라진다.
       꺼진 모양은 둘 — 열릴 장은 자물쇠(ADR-0531 · 기준 ADR-0719) · **그 장을 여는 보스 칸이 없는 장**(`chapterGate(n)` 이 null — `chapter_open_max` 뒤의 장)은
       자물쇠 없이 **글자가 부서져 흩어진다** [2026-10-23 사용자 지시 · ADR-0739 · `crumbleLabel`]. 번호를 박지 않고 `chapter_open_max` 를 읽으므로 그 값을 올리면 저절로 풀린다.
       관리자 모드(`openAll`)도 그 장을 못 열어서 **켜 둬도 부서진 채다** [2026-10-09 사용자 지시 · ADR-0552] */
    /* 난이도 탭 — **패널 윗변에 붙은 폴더 탭 · 챕터 줄 위** [2026-10-12 사용자 「버튼 UI가 구리다」 · SCREEN_DESIGN §4-1 · ADR-0596 이 ADR-0586 의 세그먼트 줄을 대체].
       고른 단이 목록 · 출정 창 · 보내기를 전부 정한다(잠김 · 칸 레벨 · 나가는 단 — `game.stageUnlocked` · `canDepart` · `departRun` 의 기본값이 고른 단이다).
       **패널의 윗선은 이 줄이 긋는다** — 틈(`.dt-gap`) · 남은 자리(`.dt-fill`) · 안 고른 탭의 아랫변이 한 선을 잇고 고른 탭 자리에서만 끊겨 탭 안과 패널 안이 이어진다
       (패널은 `.diff-panel` — 테두리가 없다 · ADR-0785 · 둘 사이에 다른 것을 끼우면 이음이 끊긴다). 안 열린 단은 자물쇠 + 꺼진 탭이고,
       **다음에 열릴 단 하나의 조건**이 탭 바로 옆 글자로 선다 · 잠긴 탭마다 올리면 그 단의 조건 한 줄(꺼진 버튼도 받는다 · ADR-1181). 바꾸면 고른 챕터 · 칸이 풀린다 · 고른 탭은 클릭이 없다 */
    const ds = SYS.game.difficultyState(G);
    const tabs = el('div', 'diff-tabs');
    tabs.appendChild(el('span', 'dt-gap'));
    ds.list.forEach((d, i) => {
        if (i) tabs.appendChild(el('span', 'dt-gap'));
        const on = d.id === ds.cur;
        // 이름 앞 단 아이콘 — 실루엣을 마스크로 써 글자색으로 칠한다 · 잠긴 단은 자물쇠 + 아이콘 + 이름 · 그림이 없는 단은 글자만 (§4-1 · ADR-1264)
        const ico = M.difficultyIcon(d.id);
        const b = el('button', `diff-tab${on ? ' on' : ''}${d.open ? '' : ' locked'}`,
            `<span>${d.open ? '' : `<span class="lock-ico">${lockIcon(true)}</span>`}${ico ? `<i class="diff-ic" aria-hidden="true" style="-webkit-mask-image:url('${ico}');mask-image:url('${ico}')"></i>` : ''}${L(D.difficulties[d.id].name)}</span>`);
        // 잠긴 단 — 꺼진 탭 · 올리면 그 단의 조건 한 줄(꺼진 버튼도 받는다 · ADR-1181)
        if (!d.open) { b.disabled = true; if (d.gate) lockTip(b, diffNeedText(d.gate)); }
        else if (!on) b.onclick = () => {
            if (!SYS.game.selectDifficulty(G, d.id).ok) return;
            save(); state.expChapter = null; state.expStage = null; render();
        };
        tabs.appendChild(b);
    });
    const fill = el('span', 'dt-fill');
    const shut = ds.list.find(d => !d.open);
    if (shut?.gate) {
        const need = el('span', 'zone-lock');
        need.innerHTML = `<span class="lock-ico">${lockIcon(true)}</span>${diffNeedText(shut.gate)}`;
        fill.appendChild(need);
    }
    // [Report] — 스테이지 화면 오른쪽 위 · 난이도 탭 줄 끝 [2026-10-18 사용자 지시 · §4-1 · ADR-0661] — 상단바에서 옮겨 왔다.
    //   끝난 리포트가 없으면 꺼진 채 자리를 잡는다 · 고른 부대 탭 · 줄은 그대로 연다
    const rep = el('button', 'btn sm dt-report', t('exp.seg.report'));
    if (!doneReports().length) rep.disabled = true;
    else rep.onclick = () => { state.exp = 'report'; render(); };
    fill.appendChild(rep);
    tabs.appendChild(fill);
    main.appendChild(tabs);
    zp.classList.add('diff-panel');
    const curCh = expChapter();
    // 고른 장의 죄종 색 — 겉모양(`D2 Min`)이 목록 판 · 챕터 탭 · 장소 줄에 장 색을 입힐 때 읽는다(§10-5 · ADR-0902)
    zp.style.setProperty('--ch', sinColor(chapterOf(curCh)?.sin ?? 'wrath'));
    const cb = el('div', 'sub-bar');
    // 잠김 = 고른 단에서 그 장의 칸이 하나도 안 열렸다(ADR-0740) · 그중 여는 칸이 없는 장(`chapterGate` null)은 자물쇠 대신 부서진 글자다(ADR-0739)
    const chShut = id => !D.stageList.some(s => s.chapter === id && SYS.game.stageUnlocked(G, s.stage_id));
    cb.appendChild(segmented(D.chapterList.filter(c => c.id <= D.difficulties[ds.cur].lastChapter).map(c => {
        const label = `Ch${c.id} ${L(c.name)}`;
        if (!chShut(c.id)) return { id: c.id, label, color: sinColor(c.sin) };
        return SYS.game.chapterGate(c.id)
            ? { id: c.id, label: `<span class="lock-ico">${lockIcon(true)}</span>${label}`, color: sinColor(c.sin), disabled: true, cls: 'seg-lock', tip: stageLockText({ chapter: c.id }) }   // 올리면 장소 줄 이유와 같은 한 줄 (ADR-1181)
            : { id: c.id, label: crumbleLabel(label), color: sinColor(c.sin), disabled: true, cls: 'seg-crumble' };
    }), curCh,
        id => { state.expChapter = id; state.expStage = null; render(); }));
    zp.appendChild(cb);
    /* **장소 한 줄 = 버튼 하나** [2026-09-29 사용자 지시 「원정 스테이지는 기존처럼 1-1 1개만 클릭할 수 있게하고 안에서 조정할 수 있게」 ·
       SCREEN_DESIGN §4-1 · ADR-0436 — 같은 날의 칸 버튼 셋(ADR-0429)을 걷었다]. 스테이지는 장소 × 칸(I · II · III)이고,
       목록은 **장소**를 고르고 **칸은 출정 창의 출발 칸 버튼**(`cellRow`)이 고른다. 잠긴 장소도 보인다 — 어디까지 가야 하는지가 보여야 한다 */
    for (const place of D.places.filter(p => p.chapter === curCh)) {
        const head = place.cells[0];
        // 줄의 잠김 = **칸 I** 의 잠김 — 칸 I 이 열리면 그 장소에 들어갈 길이 있다(II · III 의 잠김은 창의 출발 칸 버튼이 든다)
        const unlocked = SYS.game.stageUnlocked(G, head.stage_id);
        const chapterBoss = head.boss_grade === 'chapter_boss';
        const sin = chapterOf(head.chapter)?.sin ?? 'wrath';
        const bg = stageBgOf(head.stage_id);   // 장소 그림 — 칸 셋이 같은 그림이다 (data.js)
        // 고른 줄 = 고른 칸이 이 장소의 칸이고 **출정 창(· 확인 창)이 열린 동안** — 창을 닫으면 테두리가 걷힌다.
        //   `state.expStage` 는 남는다 — 다음에 그 줄을 누르면 그 칸으로 창이 열린다(`placeStartCell` ①) [2026-11-30 사용자 지시 · ADR-1454]
        const on = (state.modal === 'depart' || state.modal === 'departConfirm') && place.cells.some(z => z.stage_id === state.expStage);
        // `wf-sin-*` = 올린 줄 · 고른 줄 낡은 네모의 죄종 색 그림 (style.css 「낡은 네모」 · ADR-1454)
        const row = el('div', `zone wf-sin-${sin}${unlocked ? '' : ' locked'}${chapterBoss ? ' boss' : ''}${on ? ' on' : ''}`);
        row.dataset.place = head.stage_id;   // 첫 장 메인미션 길 안내가 테두리를 세울 자리 (ADR-1378)
        row.style.borderLeftColor = unlocked ? sinColor(sin) : '';
        if (bg) {
            row.style.backgroundImage = `linear-gradient(90deg, var(--bg-tertiary) 34%, rgba(4,4,4,.55) 68%, rgba(4,4,4,.30)), url('${bg}')`;
            row.classList.add('has-bg');
        }
        /* ⚠ **접이식 「구성 보기」는 없다** [2026-09-10 사용자 지시 · ADR-0080] — 줄 높이는 못박혀 있고(`style.css .zone`) 골라도 안 바뀐다.
           등장 몬스터는 출정 창의 적 구성 칸이 든다 (ADR-0078).
           줄 = 죄종 · `Ch1-1 장소 이름`(로마 숫자 없이) · 잔글씨로 맨 앞에 레벨 범위(`placeLvText` · ADR-0710) + 나오는 몬스터 이름(`placeFoes` · ADR-0649) */
        row.innerHTML = `
            <div>
                <div class="title">
                    <span class="sin-chip" style="color:${sinColor(sin)}">${sinName(sin)}</span>
                    <span>Ch${head.chapter}-${head.stage_num} ${L(placeName(head))}</span>
                </div>
                <div class="meta">${placeLvText(place)} · ${placeFoes(place)}</div>
            </div>
            <div>${unlocked ? '' : `<span class="zone-lock"><span class="lock-ico">${lockIcon(true)}</span>${stageLockText(head)}</span>`}</div>`;
        // ⚠ 클리어 표시 · 「원정」 칩은 없다 [2026-09-15 사용자 지시 · ADR-0151] — 고른 줄의 표시는 테두리(`.zone.on`)가 혼자 든다.
        /* 오른쪽 끝 = 잠긴 줄의 이유 · **부대가 도는 줄의 ▶ 부대 버튼** [2026-10-21 사용자 지시 · SCREEN_DESIGN §4-1 · ADR-0688] —
           원정 탭 버튼은 늘 이 목록이라(ADR-0661) 도는 전투로 돌아가는 길을 도착한 화면에도 둔다. 상단바 부대 칸과 같은 모양 · 같은 동작(`watchParty`)이고
           장소 이름은 줄이 말해 부대 이름만 단다. 그 부대의 원정(도는 · 끝나 띠가 선)이 **고른 단에서 이 장소의 칸**에 있을 때만 · 줄 클릭(출정 창)으로 안 번진다 */
        const goes = Array.from({ length: SYS.game.limitsOf(G).expeditions }, (_, i) => i + 1).filter(no => {
            const H = state.battles[no];
            return H && samePlace(H.stageId, head.stage_id) && (H.run?.difficulty ?? D.difficultyList[0].id) === ds.cur;
        });
        if (goes.length) {
            const side = row.lastElementChild;
            side.classList.add('zone-go');
            for (const no of goes) {
                const b = partyGo(el('button', 'btn sm', t('exp.seg.party', { n: M.roman(no) })), sinColor(sin));
                b.onclick = e => { e.stopPropagation(); watchParty(no); };
                side.appendChild(b);
            }
        }
        /* 줄 클릭 = **그 장소의 출정 창을 연다** [2026-09-10 사용자 지시 · ADR-0084 · 2026-09-29 장소 줄 · ADR-0436]. 창의 **닫는 길 셋**(X · 바깥 · Esc · §2)이 닫는다.
           처음 골라진 칸은 `placeStartCell` 이 정한다 · `state.expStage` 는 남는다 — 다음에 열 때의 칸 기억이다(고른 줄 표시는 창이 열린 동안만 · ADR-1454) */
        row.onclick = () => {
            if (!unlocked) { flashStageLock(head); return; }
            state.expStage = placeStartCell(place);
            // 반복 스위치는 **같은 장소**를 도는 부대(고른 편성)에서 읽어 온다 — 스위치는 장소에 딸린다(v39 · ADR-0432). 런이 없거나 다른 장소면 꺼진 채로 시작
            state.expRepeat = samePlace(runSlot()?.stageId, head.stage_id) && runSlot().repeat === true;
            state.modal = 'depart';
            render();
        };
        zp.appendChild(row);
    }
    main.appendChild(zp);
}

/** 장소 줄을 눌렀을 때 **처음 골라진 칸** [2026-09-29 · SCREEN_DESIGN §4-1 · ADR-0436 · PLAN_expedition_window D5] —
 *  ① 그 장소에서 마지막으로 고른 칸(`state.expStage` 가 그 장소의 칸이면) → ② 열렸고 안 깬 첫 칸 → ③ 다 깼으면 칸 I.
 *  ① 은 되돌아온 사람의 자리 · ② 는 진행의 자리 · ③ 은 반복 순환의 처음이다 */
function placeStartCell(place) {
    if (place.cells.some(z => z.stage_id === state.expStage)) return state.expStage;
    const next = place.cells.find(z => SYS.game.stageUnlocked(G, z.stage_id) && !SYS.game.stageCleared(G, z.stage_id));   // 고른 단의 기록 (ADR-0586)
    return (next ?? place.cells[0]).stage_id;
}

/* ═══════════ 진형 (SCREEN_DESIGN §4-1) ═══════════
   ~~⚠ 목업 — 값이 화면 상태에만 산다~~ **폐기 2026-09-09** (부채 #37 해소) — 진형이 확정되면서
   자리는 **세이브 값**(편성마다의 진형 · R122)이 됐고 **전투가 그것을 읽는다**: 「앞에 있는 유닛부터 때린다」의
   「앞」이 이 자리다 (battle_design §3-1). 화면은 이제 규칙을 안 든다 — 고르고 그리기만 한다 */

/** 진형 읽기 — **규칙은 game_logic 이 든다** (`state.js:formationState` · 진형 확정 2026-09-09).
 *  종전의 `reconcileForm` 은 화면이 배치를 계산하던 함수였고, 진형이 세이브 값이 되면서 통째로 옮겨 갔다.
 *  정규화는 상태를 바꾸는 쪽(`toggleParty`·`setFormation`·`placeFormation`)이 하므로 읽기는 순수하다 */
const formState = (no = undefined) => SYS.game.formationState(G, no);   // `no` 를 주면 그 편성의 진형 (다부대 · ADR-0316)

/** 진형의 **자리 차례** — 랭크마다 정원(`caps[r]`)만큼의 칸을 같은 너비에 고르게 펴고(`x = (i + 0.5) / k`) x 로 줄 세운다.
 *  x 가 같으면 앞 랭크가 먼저다 · 정원 0 인 랭크는 자리가 없다(「모두 전열」의 후열). 관전의 `battle.js:layoutRanks` 와 같은 식이다.
 *  편성 보드(`formBox`)와 결투장 두 팀(ADR-0602)이 같이 쓴다 — 둘로 갈리면 같은 편성이 두 모양으로 선다
 *  @returns {{r: number, i: number}[]} 화면 차례대로 */
function formSeats(caps) {
    const seats = [];
    caps.forEach((cap, r) => { for (let i = 0; i < cap; i++) seats.push({ r, i, x: (i + 0.5) / cap }); });
    return seats.sort((a, b) => a.x - b.x || a.r - b.r);
}

/** 진형을 관전에 넘길 꼴로 굳힌다 (2026-09-09) — `{byUid: {uid: 랭크 번호}}` 하나뿐이다.
 *  **출발 순간에 한 번** 찍는다: 관전 중에 편성으로 돌아가 템플릿을 바꿔도 재생 중인 전투의 줄은 안 흔들린다
 *  (전투 결과가 출발 순간의 파티를 담은 것과 같은 이유).
 *  ⚠ **자리 계산(가로 차례 · 깊이)은 여기서 안 한다** — 재생기의 `layoutRanks` 가 든다 (2026-09-09 적 진형이 붙으며 합쳤다).
 *    적은 진형을 몬스터 역할에서 뽑으므로 편성 화면이 관여할 수 없고, 규칙이 둘로 갈리면 두 진영이 다른 모양으로 선다.
 *  ⚠ 여전히 화면 상태뿐이다 — 세이브(G)에도 전투 계산(SYS.*)에도 안 실린다. 재생기는 이 값으로 **카드 자리만** 정한다 */
function formSnapshot(run) {
    return { byUid: { ...run.fixed.byUid } };   // 출발이 굳힌 자리 — 전투(`partyUnits`)가 읽은 그 값이다 (2026-09-29 · ~~그 편성의 지금 진형~~)
}

/** 어느 자리에 있나 — `[랭크, 칸]` 또는 못 찾으면 null */
function formSlotOf(uid) {
    const ranks = formState().ranks;
    for (let r = 0; r < ranks.length; r++) { const i = ranks[r].indexOf(uid); if (i >= 0) return [r, i]; }
    return null;
}

/**
 * 놓았다 — 출발지가 둘이라 규칙도 둘이다. 바뀐 게 있으면 true. **목적지는 놓은 그 칸이다** [2026-09-11 사용자 지시 · §4-1 · ADR-0096]
 *   ① **이미 파티인 영웅**(자리 → 자리 · 띠에서 끌어도 같다) — 빈 칸이면 그 랭크로 이동, 주인이 있으면 **그 주인과** 자리 맞바꿈(같은 랭크 안에서도)
 *   ② **벤치 영웅**(띠 → 자리) — 주인이 있으면 그 영웅이 **파티에서 나가고**(교체) 그 칸을 차지한다
 * 소속도 자리도 **세이브 값**이라(진형 확정 2026-09-09) 둘 다 `SYS.game` 을 부르고 `save()` 한다 —
 * 종전엔 자리가 화면 상태라 여기서 배열을 직접 splice 했다. 맞바꿈 규칙은 `placeFormation` 이 든다.
 * ⚠ 칸 번호(`ti`)를 안 넘기던 판(~2026-09-11)은 랭크만 넘겨서, 후열을 전열 첫 칸에 끌어도 전열 **마지막**과 바뀌었고
 *   같은 랭크 안의 드래그는 아무 일도 안 했다
 */
function formDrop(src, tr, ti) {
    const ranks = formState().ranks;
    const target = ranks[tr]?.[ti];                  // undefined = 빈 칸
    if (target === src.uid) return false;
    if (SYS.game.partyOf(G).includes(src.uid)) {
        if (!SYS.game.placeFormation(G, src.uid, tr, ti).ok) return false;
        save();
        return true;
    }
    // 벤치에서 왔다 — 자리 주인을 먼저 내보내야 정원이 빈다 · 거절(원정 · 탐험 중인 편성 — 명단이 잠긴다 · R491)은 이유를 플래시로
    if (target !== undefined) {
        const out = SYS.game.toggleParty(G, target, now());
        if (!out.ok) { flash(`pt.err.${out.err}`); return true; }
    }
    const r = SYS.game.toggleParty(G, src.uid, now());
    if (!r.ok) { flash(`pt.err.${r.err}`); return true; }
    // 넣은 다음 **놓은 칸**으로 옮긴다 — 주인이 빠지며 같은 랭크의 뒤가 당겨졌으므로, 칸을 안 주면 새 영웅이 랭크 끝에 앉는다
    SYS.game.placeFormation(G, src.uid, tr, ti);
    save();
    return true;
}

/** 드래그가 방금 끝났나 — 띠 카드와 보드 칸은 클릭(소속)도 겸하므로 드래그 뒤의 클릭 한 번을 삼킨다 */
let formDragEnded = false;

/** 끄는 동안 **놓일 칸에 테두리를 살짝** 두른다 [2026-11-14 사용자 지시 「바꾸려는 상대의 초상화에 테두리를 살짝 쳐서 걔인지 인식되도록」 · §15] —
 *  잡은 칸이 포인터를 붙들어 다른 칸의 hover 가 안 먹으므로 커서 아래 칸을 직접 찾는다(놓을 때와 같은 elementFromPoint).
 *  잡은 칸 자신은 안 두른다 · `null` 이면 걷는다. 놓으면 어차피 다시 그려 표시가 사라진다.
 *  보관 칸 끌기도 같은 손이다 — 두르는 칸은 커서 아래가 아니라 **들어갈 칸**이고 색은 CSS 가 가른다(`.inv-cell.drop-on` 하늘색 · ADR-1340) */
let dropOn = null;
function dropMark(next) {
    if (next === dropOn) return;
    dropOn?.classList.remove('drop-on');
    next?.classList.add('drop-on');
    dropOn = next;
}
/** 커서 아래의 `sel` — 잡은 칸 자신은 뺀다 · `e = null`(끝) 이면 null */
function dropUnder(e, node, sel) {
    const tgt = e ? document.elementFromPoint(e.clientX, e.clientY)?.closest(sel) : null;
    return tgt && tgt !== node ? tgt : null;
}

/** 진형 드래그 = **자리**를 정한다. 잡는 곳이 둘이다 — 로스터 띠 카드(`rank: null`) · 보드에 놓인 영웅. 놓을 곳은 보드 칸이다 */
function bindFormDrag(node, src) {
    bindCardDrag(node, '.fm-cell', tgt => formDrop(src, Number(tgt.dataset.rank), Number(tgt.dataset.idx)), e => dropMark(dropUnder(e, node, '.fm-cell')));
}

/** 보관 칸 끌기 — 반대편 패널에 놓으면 `Ctrl`+클릭과 같은 `sendAcross` (ADR-0187).
 *  커서가 반대편 패널 위에 있는 동안 **아이템이 들어갈 그 칸**을 하늘색으로 두른다 [2026-11-24 사용자 지시 · ADR-1340] —
 *  칸은 `game.moveSpot` 이 정한다(줄 끝 · 같은 상자 칸 · 끄기 한 번에 한 번 묻는다) · 격자의 칸 차례 = 줄 차례(`storagePanel`).
 *  받는 쪽이 차 있으면 아무 칸도 안 두른다(놓으면 거절 플래시) · 창고가 재료 · 스킬북 탭이면 들어갈 칸이 안 보여 패널을 두른다 */
function bindStoreDrag(cell, where, it) {
    const sel = where === 'stash' ? '.store-bag' : '.store-stash';
    let spot = null;
    bindCardDrag(cell, sel, () => { sendAcross(where, it); return true; }, e => {
        if (!e) { spot = null; dropMark(null); return; }
        spot ??= SYS.game.moveSpot(G, it.uid, invNo());
        const panel = dropUnder(e, cell, sel);
        if (!panel || !spot.ok) { dropMark(null); return; }
        const hidden = spot.to === 'stash' && (state.stashTab === 'mat' || state.stashTab === 'book');
        dropMark(hidden ? panel : panel.querySelector(':scope > .inv-cells')?.children[spot.index] ?? null);
    });
}

/**
 * 카드 드래그 — 진형(위)과 캐릭터 탭 띠의 순서 옮기기(ADR-0571)가 **같은 손**을 쓴다. `sel` = 놓을 수 있는 칸 · `onDrop(칸, 놓은 포인터)` 이 true 면 다시 그린다.
 * `onMove(포인터)` — 끄는 동안 매번 부른다(띠의 삽입선 · ADR-0571). 끝나면 `onMove(null)` 한 번 — 그 표시를 걷는다.
 * 4px 를 넘어야 드래그로 친다 — 임계 미만이면 **클릭(파티 넣고 빼기 · 영웅 고르기)이 그대로 산다.**
 * **카드 안의 버튼(해고)에서 누른 것은 드래그로 잡지 않는다** — 버튼의 클릭은 버튼의 것이다 (2026-09-15).
 * 고스트는 **감싸개 + 클론 하나**(원본은 자리에 남고 `.drag` 로 흐려진다 · 왜 감싸개인지는 아래 ①②) · 놓을 자리는 elementFromPoint 로 찾는다.
 * **고스트는 한 장(`#stage`) 안에 선다** (ADR-0087) — 크기 · 위치 · 잡은 점 오프셋은 **한 장 단위**(`stagePoint`)다.
 * 4px 임계와 elementFromPoint 는 **창 좌표 그대로**다 — 손이 움직인 거리와 브라우저의 판정이라 배율로 바꾸지 않는다.
 */
function bindCardDrag(node, sel, onDrop, onMove = null) {
    node.onpointerdown = ev => {
        const button = ev.target.closest('button');
        if (ev.button || (button && button !== node)) return;
        const x0 = ev.clientX, y0 = ev.clientY;
        // 카드 사각형(한 장 단위) — 툴팁 자리와 같은 함수다: 한 장의 transform · 옛 `zoom` 방식(Chrome 127 이하)을 거기서 푼다
        const r0 = stageRect(node);
        const n0 = { x: r0.left, y: r0.top }, nw = r0.right - r0.left;
        const p0 = stagePoint(ev);
        const dx = p0.x - n0.x, dy = p0.y - n0.y;       // 잡은 점 − 카드 왼쪽 위 (한 장 단위)
        let ghost = null;
        const move = e => {
            if (!ghost) {
                if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) < 4) return;
                // 드래그가 시작되면 툴팁을 접는다 [2026-09-10] — 포인터 캡처가 걸린 동안에도 `onmousemove`(moveTip)가
                // 캡처 노드로 되돌아와 카드가 끌리는 내내 툴팁이 커서를 따라다녔다. 끄는 손이 읽을 것을 달고 다닐 이유가 없다
                hideTip();
                /* 고스트 = **감싸개 하나 + 그 안의 클론** [2026-09-11 · ADR-0099]
                   ① 위치는 규칙이 없는 감싸개(`.fm-ghost`)가 든다 — 클론에 직접 달면 클론이 원래 입은 규칙과 싸운다:
                      뒤에 선언된 `.hs-card { position: relative }` 가 `fixed` 를 이겨 **띠에서 끈 고스트가 한 장 아래(+800)로 떨어져 안 보였다**
                      (진형 칸 `.fm-cell` 은 앞에 선언돼 멀쩡했다 · DEV_PLAN §4 #41)
                   ② 크기는 클론이 **레이아웃 크기 그대로 · 보이는 폭 ÷ 레이아웃 폭만큼 zoom** 으로 든다 — 출정 창은 배율이 걸려
                      (`.depart-box` zoom) `offsetWidth` 가 보이는 폭보다 크다. 한 장 직속인 고스트가 그 폭으로 서면 원본보다 커진다 */
                const face = node.cloneNode(true);
                face.style.width = `${node.offsetWidth}px`;
                face.style.height = `${node.offsetHeight}px`;
                face.style.zoom = nw / node.offsetWidth;
                ghost = el('div', 'fm-ghost');
                ghost.appendChild(face);
                $('#stage').appendChild(ghost);
                node.classList.add('drag');
            }
            const p = stagePoint(e);
            ghost.style.left = `${p.x - dx}px`;
            ghost.style.top = `${p.y - dy}px`;
            onMove?.(e);
        };
        const up = e => {
            node.onpointermove = null; node.onpointerup = null; node.onpointercancel = null;
            if (node.hasPointerCapture(e.pointerId)) node.releasePointerCapture(e.pointerId);
            if (!ghost) return;                       // 임계 미만 — 누르기만 했다(띠면 클릭이 이어받는다)
            ghost.remove();
            node.classList.remove('drag');
            onMove?.(null);                           // 끄는 동안의 표시(삽입선)를 걷는다 — 띠 밖에 놓아 다시 안 그려도 남지 않게
            formDragEnded = true;                     // 뒤따라 오는 클릭 한 번을 삼킨다
            setTimeout(() => { formDragEnded = false; }, 0);
            if (e.type === 'pointercancel') return;
            const tgt = document.elementFromPoint(e.clientX, e.clientY)?.closest(sel);
            if (!tgt || tgt === node) return;
            if (onDrop(tgt, e)) render();
        };
        node.setPointerCapture(ev.pointerId);
        node.onpointermove = move;
        node.onpointerup = up;
        node.onpointercancel = up;
        ev.preventDefault();
    };
}

/** 소제목 + `?` 표시 — 글씨 바로 오른쪽에 서고 **올리면** 설명 툴팁이 선다 (SCREEN_DESIGN §15 · ADR-0464). 누르는 자리가 아니다.
 *  카드는 물약 카드와 같은 모양이다 — 첫 줄 그 칸 이름 · 선 아래 설명 한두 문장 (`tip.js:potionTipCard` 의 클래스 그대로)
 *  폭은 **오른쪽 구분선(파티 전술의 왼쪽 선)까지** 편다 [2026-10-03 사용자 지시] — 커서 옆 16px 에서 시작하므로 `?` 오른변부터 선까지에서 그만큼 뺀다.
 *  선을 못 찾으면(전술 칸이 없는 배치) CSS 의 기본 폭(`.q-tip` max-width)에 맡긴다
 *  @param text () => string — 설명 문장 (올릴 때 짓는다) */
function subHelp(key, text) {
    return headingHelp(el('div', 'sub-h', t(key)), text);
}

/**
 * 진형 박스 — 이름 줄 아래 **모양 아이콘 가로 한 줄**(점 여섯에 자리 셋을 칠한다 — 글자가 없다 · 이름은 올리면 · ADR-1119),
 * 그 아래 **보드**(칸 한 줄 — 자리마다 초상 + 오른쪽 스킬 셋 · 초상 아래 체력 · 그 아래 랭크 이름).
 * 높이가 `칸 + 단 + 체력 + 라벨` 로 고정이라 템플릿을 바꿔도 패널이 안 흔들린다.
 */
/** 모양 아이콘의 점 여섯 — 두 줄(위 = 전열 · 아래 = 후열) × 자리 수. 열 차례는 **보드와 같은 식**(`formSeats`)이라
 *  아이콘이 바로 아래 보드의 축소판이다 — 2·1 이면 위 ●○● · 아래 ○●○ (ADR-1119). `caps` = `formationState.shapes[템플릿]` */
const formShapeHtml = caps => {
    const seats = formSeats(caps);
    const dots = [0, 1].flatMap(r => seats.map(s => `<i${s.r === r ? ' class="on"' : ''}></i>`));
    return `<span class="fm-dots" style="--fm-cols:${seats.length}">${dots.join('')}</span>`;
};
function formBox() {
    const f = formState();
    const caps = f.caps;
    /* 머리(「진형」)가 **돌아왔다** [2026-09-10 사용자 지시 · ADR-0079 가 ADR-0060 을 대체].
       걷었던 근거(「아이콘과 전열/후열 라벨이 이미 말한다」)는 이 상자가 패널의 유일한 내용이던 시절 것이다 —
       패널이 세 칸(적 구성 · 진형 · 출발)이 된 지금은 **칸마다 이름이 서야 어디까지가 무엇인지** 읽힌다.
       ⚠ 이름은 **제 줄에 서고 밑줄을 단다** [2026-09-21 사용자 지시 · ADR-0240 — ~~왼쪽 열 맨 위~~ ADR-0080 폐기].
         옛 자리는 이 상자가 **출정 창** 안에 있어 세로가 빠듯하던 시절 것이다(이름 줄이 창 높이에 그대로 더해졌다).
         편성 탭으로 옮겨 오고 보드가 한 줄이 된 지금은(ADR-0192 · ADR-0234) 세로가 남고,
         같은 줄에 서면 **보드의 전열 칸이 이름 줄을 침범한 것처럼** 보였다. 밑줄이 「여기부터 진형이다」를 말한다 */
    const box = el('div', 'fm-box');
    box.appendChild(subHelp('exp.form.h', () => t('pt.help.form')));       // 이름 + 밑줄 — 상자의 첫 줄 (ADR-0240) · 소제목 모양 (ADR-0256) · 옆에 `?` (ADR-0464)
    const main = el('div', 'fm-main');

    /* 모양 고르개 — **보드 위 가로 한 줄의 아이콘** [2026-11-14 사용자 지시 「열 누르는걸 위로 · 아이콘으로 · 6개 점찍어놓고 3개씩 색칠」 · ADR-1119 — 세로 글 버튼(ADR-0267)을 걷었다].
       글자가 없다 — 이름은 표(`formation_template.csv` 의 name_kr · name_en)가 들고 **올리면 한 줄**로 선다(새 문구 없음). 순서는 표의 행 순서이고 첫 행이 새 편성의 기본값이다.
       셋 중 하나를 고르는 것이라 .toggle(초록 ON/OFF)이 아니라 .on(고른 것)을 쓴다 · 감싸개(`.fm-side`)는 모바일 배치가 잡는 자리라 남긴다 */
    const side = el('div', 'fm-side');
    const tpls = el('div', 'fm-tpls');
    for (const key of f.templates) {
        const name = L(D.formationTemplates?.[key]) || key;
        const b = el('button', `btn fm-tpl${key === f.tpl ? ' on' : ''}`, formShapeHtml(f.shapes[key]));
        b.setAttribute('aria-label', name);
        bindTipNode(b, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${name}</div>`));
        b.onclick = () => { SYS.game.setFormation(G, key); save(); render(); };   // 자리는 세이브 값이다 (2026-09-09) · 원정 중에도 바꾼다 (R92)
        tpls.appendChild(b);
    }
    side.appendChild(tpls);
    main.appendChild(side);

    /* 보드 — **칸 하나 높이의 한 줄**이다 [2026-09-21 사용자 지시 · ADR-0234]. 랭크는 줄이 아니라 **한 단 어긋남**이 말한다:
       관전 아레나와 같은 그림이라(`ui/battle.js:layoutRanks` · ADR-0053 · ADR-0045) 편성이 전투의 예고편으로 읽힌다.
       가로 차례도 같은 식 — k 칸짜리 랭크의 i 번째가 `x = (i + 0.5) / k` 이고 x 가 같으면 앞 랭크가 먼저다.
       2·1 이면 **앞 · 뒤 · 앞** 차례라 뒤 칸이 저절로 가운데에 서고, 칸끼리는 가로로 안 겹쳐 초상이 다 보인다(끌어다 놓는 자리다).
       빈 칸은 영웅 얼굴과 같은 크기라 「여기에 끌어다 놓는다」가 크기로 읽힌다. 내려가는 단은 CSS 가 `data-rank` 로 준다.
       **랭크 이름(전열 · 후열)은 안 단다** [2026-11-14 사용자 지시 · ADR-1132 — ~~칸마다 이름(ADR-0269 · 1122 · 1130)~~] — 앞뒤는 한 단 어긋남과 위 모양 아이콘이 말한다.
       칸 · 스킬 열 · 체력 · 리더 버튼을 자리 감싸개(`.fm-seat`) 하나에 넣어 뒤 랭크가 한 단 내려가면 다 같이 내려간다.
       드래그 목적지는 여전히 칸(`.fm-cell` · rank/idx)이다 */
    const board = el('div', 'fm-board');
    const leaderUid = SYS.game.partyOf(G)[0];
    const line = el('div', 'fm-line');
    const seats = formSeats(caps);
    {
        for (const { r, i } of seats) {
            const uid = f.ranks[r][i];
            const h = uid ? heroById(uid) : null;
            const seat = el('div', 'fm-seat');
            seat.dataset.rank = r;
            const cell = el('div', `fm-cell${h ? ' filled' : ''}`);
            cell.dataset.rank = r;
            cell.dataset.idx = i;
            if (h) {
                /* 칸은 **띠 카드와 같은 얼굴**이다 [2026-09-21 사용자 지시 · ADR-0280] — 위칸(왼쪽 하는 일 · 오른쪽 이름) + 오른쪽 아래 레벨.
                   조각도 띠 카드의 것을 그대로 쓴다 — 같은 크기의 카드가 드래그로 오가므로 같은 영웅이 두 얼굴로 읽히면 안 된다.
                   리더 태그는 띠와 같은 키를 쓴다 — 리더는 파티의 첫 영웅(`partyOf(G)[0]`)이지 진형의 자리가 아니다 */
                cell.innerHTML = heroCardHtml(h, { leader: uid === leaderUid });
                cell.style.borderTopColor = tierColor(h);
                // 툴팁 = 편성 띠와 같은 카드 — 첫 장은 스위치(`PARTY_TIP_STATS`)가 정한다 (ADR-0284 · ADR-0318). 끌기 시작하면 `bindFormDrag` 가 닫는다
                bindTipNode(cell, () => heroTipCard(h, combatOf(h), itemOf, it => equippedItemTipCard(h, it), partyTipOpts(h)), { anchor: true, holdOnAlt: true });
                bindFormDrag(cell, { uid });
                /* 클릭 = **파티에서 뺀다** [2026-09-11 사용자 지시 · §4-1 · ADR-0096] — 띠 카드를 다시 누른 것과 같은 문(`toggleParty`)이다.
                   빼는 길이 띠에만 있던 판은 **교체가 막혔다** — 파티가 차 있으면 새 영웅의 클릭은 「파티 정원」으로 거절되는데,
                   보드의 영웅을 눌러도 아무 일이 없었다. 끈 뒤의 클릭은 띠와 같이 삼킨다 */
                cell.onclick = () => { if (!formDragEnded) toggleParty(h); };
            }
            seat.appendChild(cell);
            /* 초상 오른쪽 = **액티브 스킬 셋을 위에서 아래로** · 초상 바로 아래 = **체력** [2026-11-14 사용자 지시 · ADR-1119].
               스킬 칸은 **캐릭터 탭 액티브 칸 그대로**(`skillCardGrid` — 같은 회색 네모 · 고유 · 책 · 전직 차례라 전직은 맨 아래 · 꺼진 칸 흑백 · 같은 설명창)이고
               출처 글자만 뺀다 · **빈 칸은 전부 자물쇠** [2026-11-14 사용자 「스킬이 없으면 잠금표시로 · 안 보여 하나도」 · ADR-1122].
               체력은 영웅 툴팁과 같은 시트의 최대 HP(`combatOf`) · 관전 체력 막대와 같은 모양.
               빈 자리는 둘 다 비운 채 폭 · 높이만 잡는다(격자 열이 폭을 든다) — 템플릿을 바꿔도 축이 안 흔들린다. 둘 다 읽는 자리라 드래그 목적지가 아니다(목적지는 `.fm-cell`) */
            if (h) seat.appendChild(skillCardGrid(h, heroSkillCtx(h), { lockEmpty: true, caption: false }));
            const hp = el('div', 'fm-hp');
            if (h) {
                hp.classList.add('hp-row');
                // 글은 「HP n」(사용자 지시 2026-11-14) · 안쪽 칸이 글자를 대문자 높이로 잘라 막대 가운데에 세운다(`.fm-hp-v` — 글꼴 여백에 숫자가 위로 떴다)
                hp.innerHTML = `<div class="bar hp"><i></i></div><span class="hp-text"><span class="fm-hp-v">${t('pt.form.hp', { n: Math.round(combatOf(h).hp_max).toLocaleString() })}</span></span>`;
            }
            seat.appendChild(hp);
            /* 체력 오른쪽(스킬 열 아래) = **리더 버튼** [2026-11-14 사용자 지시 「HP 옆에 버튼 하나 만들어서 Leader 설정 · 리더용 아이콘」 · ADR-1132].
               글자가 안 들어가는 폭이라 왕관 그림 하나(`M.LEADER_ART` — 흰 실루엣을 색 마스크로) · 리더면 금색(`.on`) · 아니면 흐린 회색 ·
               올리면 한 줄(리더 = 「리더」 · 아니면 「리더로 지정」) · 누르면 그 영웅이 리더(`game.setLeader` — 파티 맨 앞으로 · 진형 자리는 그대로).
               거절은 탐험 중인 편성뿐이라 `pt.err.<code>` 플래시로 말한다 */
            if (h) {
                const isLead = uid === leaderUid;
                const lead = el('button', `fm-lead${isLead ? ' on' : ''}`,
                    `<i aria-hidden="true" style="-webkit-mask-image:url('${M.LEADER_ART}');mask-image:url('${M.LEADER_ART}')"></i>`);
                const txt = t(isLead ? 'exp.leader' : 'pt.leader.set');
                lead.setAttribute('aria-label', txt);
                lead.setAttribute('aria-pressed', String(isLead));
                bindTipNode(lead, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${txt}</div>`));
                lead.onclick = () => {
                    if (isLead) return;
                    const r = SYS.game.setLeader(G, uid);
                    if (!r.ok) { flash(`pt.err.${r.err}`); return; }
                    save(); render();
                };
                seat.appendChild(lead);
            }
            line.appendChild(seat);
        }
    }
    board.appendChild(line);
    main.appendChild(board);
    box.appendChild(main);
    return box;
}

/* ═══════════ 편성 탭 (SCREEN_DESIGN §15 · ADR-0192 ~ 0195) ═══════════
   전투에 나가기 전에 정하는 넷이 한 탭에 있다 — 누구(파티) · 어디에(진형) · 무엇을 들고(물약 칸) · 어떤 조건으로(파티 전술).
   편성은 늘 `limitsOf(G).presets` 개가 서 있고(탐험 r1 · r5 가 연다 · 2026-10-30) **박스 맨 위의 고르개**가 어느 편성을 펼지 정한다(출정 창과 같은 값 · ADR-0251).
   파티 · 진형 · 물약 칸 · 파티 전술 칸이 전부 **고른 편성의 것**이다(ADR-0250) — 열린 전술 칸 수만 계정이라 모든 편성이 같다.
   **판정은 전부 game_logic 이 낸다** — 모자람(`presetState`) · 카운터 · 켜짐(`tacticState`). 화면은 고르고 그리기만 한다 */

/** 편성 고르개 — **박스 맨 위 한 줄**이다 [2026-09-21 사용자 지시 · ADR-0251 — 진형 칸 안(ADR-0229)에서 올렸다].
 *  전술 칸까지 편성마다가 되어(ADR-0250) 아래 셋(진형 · 물약 · 전술)을 전부 가르므로 셋 모두의 위에 선다. 도는 원정의 편성은 「원정 중」을 단다 */
//   `onPick` 을 주면 누름을 그쪽이 받는다 — 결투장은 고르면서 판을 펼친다 (ADR-0495)
//   `locked` 면 다 열렸을 때의 편성 수(`presetFull`)까지 **안 열린 편성도 자물쇠 + 회색 · 이름만** 세운다 — 안 눌린다 ·
//     상단바 부대 칸과 같은 `seg-lock` · 올리면 그 편성을 여는 건물 랭크 한 줄(ADR-1181) · 편성 탭만 켠다 (ADR-0868)
function presetSeg(ps, onPick = no => { SYS.game.selectPreset(G, no); save(); render(); }, { locked = false } = {}) {
    const cells = ps.presets.map(p => ({ id: p.no, label: presetLabel(p.no, ps) }));
    if (locked) for (let no = cells.length + 1; no <= presetFull(); no++)
        cells.push({ id: no, label: `<span class="lock-ico">${lockIcon(true)}</span>${t('pt.preset', { n: M.roman(no) })}`, disabled: true, cls: 'seg-lock', tip: presetLockText(no) });
    const seg = segmented(cells, ps.activeNo, onPick);
    seg.classList.add('pt-pick');
    return seg;
}

function renderParty(main) {
    const ps = SYS.game.presetState(G);
    // 캐릭터 탭과 같은 짜임 [2026-09-21 사용자 지시 · §15 · ADR-0221] — 띠 패널이 박스 밖 맨 위에 따로 서고, 박스가 남는 세로를 받는다
    const page = el('div', 'page page-stack');
    // 띠 — 캐릭터 탭과 같은 패널(칸 이름 없음). `deployed` — 아래에 진형 보드가 늘 있으므로 파티 카드의 반투명(「보드에 들어가 있다」 · ADR-0056 · 0058)이 늘 참이다
    //   리더 표시는 안 단다 [2026-11-14 사용자 지시 「위의 캐릭터 상태창에 리더 — 필요 없으니 삭제」 · ADR-1132] — 아래 진형 칸의 왕관 버튼이 든다
    page.appendChild(heroStrip(toggleParty, { partyMode: true, deployed: true }));
    const body = el('div', 'panel fill pt-body');
    body.dataset.keep = 'party';
    body.appendChild(presetSeg(ps, undefined, { locked: true }));   // 편성 고르개 — 박스의 첫 줄 (ADR-0251) · 안 열린 편성도 자물쇠로 (ADR-0868)
    // 두 열 [2026-09-21 사용자 지시 · ADR-0260] — 왼쪽 열(내용 폭) = 진형 · 그 아래 물약 · 오른쪽 열(남는 폭 전부) = 파티 전술(칸이 세로 목록)
    const mid = el('div', 'pt-mid');
    const left = el('div', 'pt-left');
    left.appendChild(formBox());
    left.appendChild(potionBox(ps));
    mid.appendChild(left);
    mid.appendChild(tacticsBlock());
    body.appendChild(mid);
    page.appendChild(body);
    main.appendChild(page);
    // 진형 칸 = 위 띠 카드와 같은 폭 · 높이 [2026-11-26 사용자 「진형칸의 초상화 크기를 위 영웅들 칸이랑 똑같이」 · §15 · ADR-1426] —
    //   띠 카드 폭은 띠 폭을 칸 수로 나눈 몫(flex)이라 그린 뒤에 재서 건다 · 테두리가 같아 초상도 같은 크기 · 같은 정사각이다. 폰은 mobile*.css 가 칸을 따로 잡는다
    if (!document.documentElement.hasAttribute('data-mobile')) {
        const hs = page.querySelector('.hero-strip .hs-card');
        const cs = hs && getComputedStyle(hs);
        if (cs?.width.endsWith('px') && cs.height.endsWith('px')) { left.style.setProperty('--fm-slot', cs.width); left.style.setProperty('--fm-cell-h', cs.height); }
    }
}

/** 물약 한 칸의 그림 — 관전 아레나 칸과 같은 그림 · 없으면 병 실루엣 (`battle.js:potionBeltHtml` 과 같은 규칙) */
const potionImg = id => {
    const src = id ? M.potionArt(id) : null;
    return src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove()">`
        : `<img class="p-bg" src="${M.POTION_SLOT_ART}" alt="" loading="lazy" onerror="this.remove()">`;
};
/** 안 열린 물약 칸의 한 줄 — 그 칸을 여는 건물 랭크(「창고 2랭크」 · ADR-0699). `i` = 칸 자리(0 부터) · 기본 칸 수 위로 몇째 칸인가를 묻는다 (§15 · ADR-0716) */
const potionLockText = i => needText('potionSlots', i + 1 - D.balance.potion_slot_max);
/** 안 열린 물약 칸 — 칸 안에 닫힌 자물쇠 · 올리면 여는 건물 랭크 한 줄(잠긴 스킬 칸과 같은 `tip-mini`) · 편성 탭 · 출정 창이 같이 쓴다 (§15 · §4-1 · ADR-0716) */
function potionLockSlot(cls, i) {
    const txt = potionLockText(i);
    const c = el('span', `${cls} locked`, lockIcon(true));
    bindTipNode(c, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${txt}</div>`));
    c.setAttribute('aria-label', txt);
    return c;
}
/** 관전 물약 칸의 잠긴 자리 — 재생기는 G 를 모르므로 앱이 다 지은 칸 수 · 자물쇠 그림 · 한 줄을 넘긴다 (§4-2 · ADR-0716) */
const potionLocksOpt = () => ({ cap: SYS.game.presetState(G).slotCap, icon: lockIcon(true), text: potionLockText });

/**
 * 물약 — 위에서 아래로 **소제목 줄**(오른쪽 끝 톱니) · **칸 줄**(이 편성의 구성) · **가진 물약 줄**(인벤토리 칸 — 그림 + 칸 오른쪽 아래 개수)
 * [2026-09-21 · §15 · ADR-0195 · 2026-11-24 ADR-1346 — ~~칸 오른쪽 그림 옆 `×n`~~].
 * 손 — **가진 물약 클릭 = 앞의 빈 칸에** · **칸 클릭 = 비우기** · **드래그**: 가진 물약 → 칸(그 칸에 넣는다) · 칸 → 칸(맞바꾼다 — 앞 칸부터 마시므로 순서가 결정이다).
 * 진형과 같은 손(`bindCardDrag`)이라 끈 뒤의 클릭 한 번은 삼킨다. **재고보다 많이 넣어도 막지 않는다** — 모자란 칸은 흐리게 선다(`short` · 런에서 빈다).
 * **톱니를 누르면 칸 줄 · 가진 물약 자리가 설정 판으로 바뀐다**(`state.potCfgOpen` — 스킬 우선순위 판과 같은 손 · ADR-1225 · ADR-1346)
 */
function potionBox(ps) {
    const cur = ps.presets[ps.activeNo - 1];
    const box = el('div', 'pt-potion');
    // 소제목 모양 (ADR-0256) · 옆에 `?` (ADR-0464) — 문턱은 **이 편성의 기준**(`potionUse.hpPct`)을 % 로만 바꿔 찍는다 (R378)
    const usePct = Math.round(cur.potionUse.hpPct * 100);
    const head = subHelp('pt.potion.h', () => t('pt.help.potion', { n: usePct }));
    head.classList.add('pt-pot-head');
    // ⚠ 톱니 버튼은 잠시 걷었다 [2026-11-24 사용자 「물약 설정버튼 잠깐 없애봐 나중에 넣을게」 · §15] — 설정 판(`potionCfgPane`)은 남아
    //   `?dev=tactics&pcfg=1` 로만 열린다. 되살릴 때는 소제목 줄 오른쪽 끝에 `btn sm pt-cfg-btn`(⚙ · `pt.potion.cfg` · `state.potCfgOpen` 토글 · ADR-1346)을 다시 붙인다
    box.appendChild(head);
    const act = r => { if (!r.ok) flash(`pt.err.${r.err}`); else save(); return true; };
    // 본문 — 칸 줄 · 가진 물약(`.pt-pot-main`)과 설정 판이 **한 자리에 겹쳐** 선다: 설정을 펼쳐도 본문이 숨은 채 자리를 지켜 판 높이가 안 변한다 (ADR-1346)
    const body = el('div', `pt-pot-body${state.potCfgOpen ? ' cfg-on' : ''}`);
    const main = el('div', 'pt-pot-main');
    const belt = el('div', 'p-belt');
    cur.potionSlots.forEach((s, i) => {
        const c = el('span', `p-slot pt-slot${s ? ' full' : ''}${s?.short ? ' short' : ''}`, s ? potionImg(s.id) : potionImg(null));
        c.dataset.slot = i;
        // 올리면 **물약 카드**(이름 + 효과) — 빈 칸도 제 카드를 세운다 · 모자란 칸은 칸이 흐린 점선으로 말한다 (§2 「물약 툴팁 규격」 · ADR-0315)
        bindTipNode(c, () => potionTipCard(s?.id));
        if (s) {
            c.onclick = () => { if (formDragEnded) return; act(SYS.game.setPotionSlot(G, i, null)); render(); };
            bindCardDrag(c, '.pt-slot', tgt => act(SYS.game.swapPotionSlot(G, i, Number(tgt.dataset.slot))));
        }
        belt.appendChild(c);
    });
    // 안 열린 칸 — 다 지은 칸 수까지 자물쇠로 선다 · 누르면 여는 건물 랭크를 플래시로(전술 잠긴 칸과 같다) · 넣기 · 드래그는 안 받는다 (`.pt-slot` 이 아니다 · ADR-0716)
    for (let i = cur.potionSlots.length; i < ps.slotCap; i++) {
        const c = potionLockSlot('p-slot pt-lock', i);
        c.onclick = () => { if (formDragEnded) return; flashNeed('potionSlots', i + 1 - D.balance.potion_slot_max); };
        belt.appendChild(c);
    }
    // 칸 줄도 이름 한 줄을 단다 — 아래 「가진 물약」과 짝 (§15 · 2026-11-24 사용자 「위에는 전투물약이라던지 알맞는 이름」)
    const beltSec = el('div', 'pt-pot-sec');
    beltSec.append(el('div', 'pt-sec-h', t('pt.potion.belt')), belt);
    main.appendChild(beltSec);
    // 가진 물약 — **인벤토리 칸 줄**: 물약 **종류마다 한 칸**(표 순서 · 지금 다섯) · 칸 오른쪽 아래 `×n`(0 도 찍는다 · 0 은 흐린 글씨) ·
    //   **그림은 개수와 상관없이 제 그림 그대로** [2026-11-24 사용자 「실루엣 말고 그냥 보여줘도될거같은데 이미지」 · ADR-1353 — ~~0 개는 실루엣~~ ADR-1348 · ~~남는 칸은 빈 칸~~ ADR-1346] ·
    //   넣기 · 끌기는 **가진 것과 상단이 파는 것만**(`potionState.list[].buyable` — 그 밖은 올리면 카드만 · R612 — ~~만들 수 있는 단계~~)
    const stock = el('div', 'pt-pot-sec pt-stock');
    stock.appendChild(el('div', 'pt-sec-h', t('pt.potion.stock')));
    const inv = el('div', 'pt-inv-row');
    for (const r of SYS.game.potionState(G).list) {
        const usable = r.have > 0 || r.buyable;
        const c = el('span', `p-slot full p-stock pt-inv${r.have ? '' : ' zero'}${usable ? '' : ' off'}`, `${potionImg(r.id)}<b class="p-cnt">×${r.have.toLocaleString()}</b>`);
        bindTipNode(c, () => potionTipCard(r.id, { heal: r.heal }));
        if (usable) {
            c.onclick = () => { if (formDragEnded) return; act(SYS.game.setPotionSlot(G, null, r.id)); render(); };
            bindCardDrag(c, '.pt-slot', tgt => act(SYS.game.setPotionSlot(G, Number(tgt.dataset.slot), r.id)));
        }
        inv.appendChild(c);
    }
    stock.appendChild(inv);
    main.appendChild(stock);
    body.appendChild(main);
    if (state.potCfgOpen) body.appendChild(potionCfgPane(cur, usePct, act));
    box.appendChild(body);
    return box;
}

/** 물약 설정 판 — 톱니를 누르면 칸 줄 · 가진 물약 자리에 선다 (§15 · ADR-1346). 지금 줄은 **기준 줄** 하나:
 *  `−` · 「HP n% 미만에서 마심」 · `+` · 끝이면 그쪽 버튼이 꺼진다(`potionUse.down` · `up` — 칸 셈은 state 가 한다 · ADR-0942) */
function potionCfgPane(cur, usePct, act) {
    const pane = el('div', 'pt-pot-cfg');
    const use = el('div', 'pt-use');
    const mk = (dir, can, key) => {
        const b = el('button', 'btn sm pt-use-btn', dir > 0 ? '+' : '−');
        b.disabled = !can;
        b.title = t(key);
        b.onclick = () => { act(SYS.game.stepPotionHp(G, dir)); render(); };
        return b;
    };
    use.append(mk(-1, cur.potionUse.down, 'pt.potion.useDown'), el('span', 'pt-use-val', t('pt.potion.use', { n: usePct })), mk(1, cur.potionUse.up, 'pt.potion.useUp'));
    pane.appendChild(use);
    return pane;
}

/** 파티 전술 — 칸 이름 · 진척 줄 · 열 이름 줄 · 카드 행 셋 · 카드 아래 판 [2026-11-26 · R586 · §15 · ADR-1383].
 *  칸은 **고른 편성의 것**이고 적용 값 · 버프 몫 · 인챈트 가능은 그 편성의 파티로 잰다(`tacticState` 기본값 · ADR-0250) — 판정은 game_logic 이 냈다.
 *  행 = 왼쪽 카드(누르면 가방 창 — 그 칸에 넣는다 · ADR-1384) + 오른쪽 옵션 줄 둘(등급 · 효과 · 버프 몫 · [인챈트]) —
 *  줄의 네 칸이 세 행에서 같은 세로줄에 서는 것은 목록 격자(`.tc-list` · subgrid)가 준다 */
function tacticsBlock() {
    const ts = SYS.game.tacticState(G);
    const next = ts.slots.findIndex(s => !s.open);
    const box = el('div', 'pt-tactics');     // 오른쪽 열 — 왼쪽 열과는 세로 가림선 하나 (ADR-0260)
    box.appendChild(helpHeading('div', 'sub-h', t('rs.h'), 'tactics'));
    // 진척 줄 — 열린 칸 n / 3 · 다음 칸을 여는 지휘 천막 랭크 (ADR-1383 · ~~합산 레벨 · 잠근 칸 · 전체 리롤~~ · ~~카드 조각~~ ADR-1443)
    box.appendChild(el('div', 'rs-head', `
        <span>${t('rs.open')} <b>${ts.open}</b> <span class="muted">/ ${ts.count}</span></span>
        <span class="muted">${next >= 0 ? lockLine(needText('tactic_slots', next + 1)) : t('rs.allOpen')}</span>`));
    const list = el('div', 'tc-list');
    // 열 이름 줄 — 행과 같은 격자라 글자가 각 세로줄의 왼쪽 끝에 맞는다 · 「옵션」은 등급 · 죄종 · 효과 세 칸 위에 걸친다 · [인챈트]는 행 오른쪽 아래라 열 이름이 없다 · 버프 몫 열은 없다 (ADR-1485)
    list.appendChild(el('div', 'tc-colh', `<span class="c-card">${t('rs.col.card')}</span><span class="c-opt">${t('rs.col.opt')}</span>`));
    ts.slots.forEach((slot, k) => list.appendChild(tacticRow(ts, slot, k + 1)));
    box.appendChild(list);
    box.appendChild(tacticBoard(ts));        // 카드 아래 판 — 리더 통솔 · 죄종 일곱의 점수 (ADR-1339 · 그대로)
    return box;
}

/* ═══════════ 출정 창 (SCREEN_DESIGN §4-1 · ADR-0084 · ADR-0088) ═══════════
   스테이지 행을 누르면 **탭 위에 겹쳐 뜨는 창**이다 — 옛 접이식 전진 패널(2026-08-28~2026-09-10)이 통째로 옮겨 왔다.
   속은 **이름 붙은 칸 넷이 2×2** 로 선다 (ADR-0088):
     위 줄   = **적 구성 ↔ 이야기** — 어떤 곳인가. **읽는 자리 둘**이라 클릭이 없다
     아래 줄 = **편성 ↔ 출정 방식** — 누구를 보내나 ↔ 갈까. **누르는 자리 둘** (창은 편성을 **고르기만** 한다 — ADR-0193 · 진형은 편성 탭 — ADR-0192)
   **줄이 곧 동사다** [2026-09-21 사용자 지시 · ADR-0214] — 왼쪽 열은 초상(몬스터 넷 ↔ 영웅 셋이 위아래로 마주 선다) · 오른쪽 열은 글과 버튼이다.
   **크기는 상태에 흔들리지 않는다** — 넷이 전부 항상 있는 부품이고, 판 폭은 `.depart-box` 가 못박는다. */

/** 창 머리 — **고른 칸의 신원**. 접이식이던 시절엔 바로 위 행이 말하던 것이라 패널에 머리가 없었는데
 *  (2026-08-28 「머리 통째로 삭제」), 창은 목록에서 떨어져 뜨므로 **여기가 그 자리를 이어받는다** (ADR-0084).
 *  줄 하나에 죄종 칩 · Ch-칸 이름 · 잔글씨로 레벨(소요 · 원소는 걷었다 · 몬스터는 아래 적 구성이 든다 — ADR-0649). 레벨은 **고른 난이도의 몬스터 레벨**(`game.stageLevel` · ADR-0586 — 보기만) —
 *  위험도가 폐지돼 바꾸는 조작이 없다 [2026-09-29 사용자 「위험도 없어 이제」 · ADR-0437 · ~~`stageLevelState` 의 지금 레벨~~] */
function departHead() {
    const z = D.stages[state.expStage];
    const sin = chapterOf(z.chapter)?.sin ?? 'wrath';
    const h = el('h2', 'dw-title');
    h.innerHTML = `
        <span class="sin-chip" style="color:${sinColor(sin)}">${sinName(sin)}</span>
        <span>Ch${z.chapter}-${z.stage_num} ${L(stageName(z))}</span>
        <small>${t('exp.stageMeta', { lv: stageLv(z) })}</small>` /* @include hell */ + departDebuff(z) /* @end */;
    headingHelp(h, () => t('hint.depart'), h.querySelectorAll('span')[1]);
    // ~~난이도 배수 잔글씨 「몬스터 체력 ×n · 데미지 ×n」(`.dw-difficulty`)~~ — 2026-11-17 사용자 지시로 걷었다(§4-1 · ADR-1231)
    return h;
}
/** 머리의 장 디버프 한 줄 — 그 단 · 그 칸의 `battle.debuffOf`(챕터보스 칸은 배수가 곱해진 값) · 그 장 죄종 색 · 없는 단은 빈 글자 [2026-10-28 · ADR-0935] */
/* @include hell */
function departDebuff(z) {
    const d = SYS.battle.debuffOf(z.stage_id, curDiff());
    if (!d) return '';
    const pc = v => +(Math.abs(v) * 100).toFixed(1);   // 비율 → % 글자(부동소수 꼬리를 자른다)
    const fx = t(`exp.debuff.${d.effect}`, { v: pc(d.value), i: d.intervalSec, d: d.durationSec, c: pc(d.cap) });
    return `<small style="color:${sinColor(d.sin)}">${t('exp.debuffLine', { sin: sinName(d.sin), fx })}</small>`;
}
/** 창 판에 거는 변수 — `--ch` 장 색 · `--dw-bg` 장소 그림(목록 줄과 같은 그림 · 없으면 안 건다). `D2 Min` 의 머리 띠가 읽는다 (§10-5 · ADR-0902) */
/* @end */
function departVars() {
    const z = D.stages[state.expStage];
    const bg = stageBgOf(z.stage_id);
    // 그림 주소는 문서 기준 절대 주소로 — 변수 안의 상대 주소는 그 변수를 쓰는 style.css 기준으로 풀릴 수 있다
    return { '--ch': sinColor(chapterOf(z.chapter)?.sin ?? 'wrath'), ...(bg ? { '--dw-bg': `url('${new URL(bg, document.baseURI).href}')` } : {}) };
}

/** 출발 칸 줄 — **출정 방식 칸의 맨 위** [2026-09-29 사용자 지시 「위험도를 삭제하고 버튼 3개 넣어서 어디에서 출발할지 정하도록」 ·
 *  SCREEN_DESIGN §4-1 · ADR-0437 — 위험도 줄(ADR-0104)을 걷은 자리]. 윗줄 = 글자 「스테이지」(`exp.cell.h` · 본문 크기 · `?` 없음 · ADR-1470 · ADR-1472) · 아랫줄 = 칸 버튼 셋 `I` `II` `III`(같은 폭).
 *  고른 칸은 `on` · 잠긴 칸은 흐리고 자물쇠 + 이유 툴팁 한 줄(목록의 잠긴 줄과 같은 문장 · 잠긴 스킬 칸 툴팁과 같은 모양 · ADR-0427).
 *  칸이 하나인 장소(챕터보스)는 첫 자리에 「챕터보스」 하나 + 빈 자리 둘 — 자리를 늘 셋 잡아 버튼 폭이 장소마다 안 흔들린다(ADR-0098 과 같은 규칙).
 *  누르면 **창이 그 칸으로 바뀐다** — 고른 칸(`state.expStage`)만 바꾸고 다시 그린다. 반복 스위치는 장소에 딸려 그대로다 (ADR-0432) */
function cellRow(z) {
    const cells = placeCells(z);
    const box = el('div', 'cp-box');
    box.appendChild(el('div', 'cp-h', t('exp.cell.h')));   // 칸 이름에 `?` 를 안 단다 [2026-11-30 사용자 「오른쪽에 물음표 없애」 · ADR-1472]
    const row = el('div', `cp-row wf-sin-${chapterOf(z.chapter)?.sin ?? 'wrath'}`);   // `wf-sin-*` = 고른 칸 낡은 네모의 장 색 그림 (ADR-1459)
    for (let i = 0; i < 3; i++) {
        const c = cells[i];
        if (!c) { row.appendChild(el('span', 'cp-void')); continue; }   // 칸이 하나인 장소의 빈 자리 — 자리만 잡는다
        const open = SYS.game.stageUnlocked(G, c.stage_id);
        const label = cells.length > 1 ? M.roman(c.cell) : t('kind.chapterBoss');
        const b = el('button', `btn sm cp-btn${c.stage_id === z.stage_id ? ' on' : ''}${open ? '' : ' locked'}`,
            open ? label : `<span class="lock-ico">${lockIcon(true)}</span>${label}`);
        if (!open) {
            const txt = stageLockText(c);
            bindTipNode(b, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${txt}</div>`));
            b.setAttribute('aria-label', txt);
        }
        b.onclick = () => {
            if (!open) { flashStageLock(c); return; }
            if (c.stage_id === state.expStage) return;
            state.expStage = c.stage_id;
            render();
        };
        row.appendChild(b);
    }
    box.appendChild(row);
    return box;
}

/** 출정 방식 — **출발 칸 줄**(`cellRow` · 2026-09-29 · ADR-0437) + 경고 줄 + 같은 크기 버튼 둘. 반복 원정은 별도 줄이 아니라 **버튼**이다 (2026-08-28 사용자 지시):
 *  옛 줄은 「런의 스테이지일 때만」 붙어서 칸 크기가 흔들렸다. 버튼은 항상 있으므로 크기가 고정된다. */
function goBox(z) {
    const side = el('div', 'fp-side');
    side.appendChild(helpHeading('div', 'sub-h', t('exp.go.h'), 'departure'));
    side.appendChild(cellRow(z));   // 출발 칸 — 칸 이름 바로 아래 · 보내기보다 위 (위험도 줄이 서던 자리 · ADR-0437)
    // 경고는 있을 때만 글자가 뜨지만 **줄은 항상 잡는다** — 안 그러면 칸이 상태에 따라 커졌다 작아진다 (2026-08-28)
    // 상태 경고는 없다 [2026-09-03] — 전투 밖에 쓰러져 있는 영웅이 없으므로 막히는 경우가 파티 0 하나뿐이다
    //   고른 편성으로 나가므로 판정도 그 편성의 것이다 — 빈 파티 · 수색 나간 영웅(`presetState` 의 `err` · 2026-09-21 · R122)
    const pst = SYS.game.presetState(G), perr = pst.presets[pst.activeNo - 1]?.err;
    //   챕터보스가 죽어 있는 칸이면 그 줄이 먼저다 — 편성과 무관하게 아무도 못 나간다 (ADR-0590)
    const waiting = (SYS.game.bossRespawnAt(G, z.stage_id) ?? -Infinity) > now();
    //   끝난 탐험의 결과가 인벤토리에 다 안 들면 그 줄 — 편성 판정을 다 지난 뒤의 거절이라 `presetState` 가 안 든다 (`canDepart` 의 `bagFull` · ADR-1182)
    const full = !waiting && !perr && SYS.game.canDepart(G, z.stage_id, now()) === 'bagFull';
    side.appendChild(el('div', 'down exp-warn', waiting ? t('exp.departRespawn') : full ? t('exp.departBagFull') : { noParty: tLock('exp.noParty'), exploring: t('exp.departExploring'), advancing: t('exp.departAdvancing') }[perr] ?? ''));

    const actions = el('div', 'form-actions');
    // 반복 원정은 처음부터 열려 있다 (2026-09-24 · R152 · ~~원정 건물 랭크가 연다 — 흐린 버튼~~)
    // 뜻 [개정 2026-09-29 · ADR-0432 — PLAN_stage_segments D8] = **켬 · 장소 안 순환(I → II → III → I) / 끔 · 이길 때마다 다음 칸** — 어느 쪽이든 멈추지 않는다.
    //   글자는 기획 용어 그대로 · 뜻 한 줄은 툴팁이 든다
    const rep = el('button', `btn lg toggle${state.expRepeat ? ' on' : ''}`, t('exp.repeat'));
    // 뜻 = 게임 툴팁(`tip-mini` — 잠긴 칸 · 자원 아이콘과 같은 카드) · 브라우저 `title` 을 안 쓴다 [2026-11-30 사용자 「hover뜨는거 기존 UI에 맞춰」 · ADR-1474]
    //   두 줄 On · Off [2026-11-30 사용자 문장] — On 의 이름은 **장 번호 + 장소**(「Ch1 파멸의 진영」 · 사용자 「Ch1 파멸의 진영을 계속 반복합니다 형태로」 ·
    //   켬 = 장소 안 순환이라 로마 숫자 없는 `placeName`) · 한국어 `{name|을/를}` = 이름 + 받침에 맞는 조사(`pickJosa`) — 조사 쌍은 문구가 든다
    const repName = `Ch${z.chapter} ${L(placeName(z))}`;
    const repOn = t('exp.repeat.tipOn', { name: repName }).replace(/\{name\|([^{}|/]+)\/([^{}|/]+)\}/g, (_, withJong, withoutJong) => repName + pickJosa(repName, withJong, withoutJong));
    bindTipNode(rep, () => el('div', 'tip-card tip-mini rep-tip', `<div class="tip-name">${repOn}</div><div class="tip-name">${t('exp.repeat.tipOff')}</div>`));
    rep.onclick = () => {
        state.expRepeat = !state.expRepeat;
        // 고른 편성의 부대가 **이 장소**를 돌고 있으면 곧바로 그 부대에도 옮긴다 — 다음 런의 칸(`game.nextRepeat`)이 이 값을 읽는다
        { const s = runSlot(); if (samePlace(s?.stageId, z.stage_id)) { s.repeat = state.expRepeat; save(); } }
        render();
    };
    const go = el('button', 'btn lg primary', t('exp.deploy'));
    // 출발하면 창은 할 일이 끝났다 — 안 닫으면 관전 화면 위에 편성 창이 그대로 떠 있는다 · 창의 반복 스위치를 새 런에 싣는다 (ADR-0432)
    //   **다른 일을 하던 영웅이 끼어 있으면 먼저 묻는다** [2026-09-30 사용자 지시 · ADR-0467] — 나갈 수 있는 편성일 때만이다(거절될 출발은 묻지 않고 지금처럼 플래시)
    //   **원정 중인 제 부대를 끊을 때도 묻는다** [2026-10-15 · ADR-0629 — ~~묻지 않고 끊는다~~(ADR-0111)]
    go.onclick = () => {
        //   **파티 평균 레벨과 칸 레벨 차이가 크면 묻는다** [2026-11-02 사용자 지시 · ADR-1025]
        //   **탐험에 나가 있는 제 편성도 묻는다** [2026-11-15 사용자 지시 · ADR-1182] — 확인하면 출발이 그 탐험을 걷는다
        if (departPulls(z.stage_id) || departCuts(z.stage_id) || departAway(z.stage_id) || departGap(z.stage_id)) { openModal('departConfirm'); return; }
        state.modal = null; runBattle(z.stage_id, { repeat: state.expRepeat });
    };
    actions.appendChild(rep);
    actions.appendChild(go);
    side.appendChild(actions);
    return side;
}
/** 적 구성 — 창의 **위 줄 왼쪽 · 편성 초상 위** [2026-09-21 사용자 지시 · §4-1 · ADR-0214 · 옛 자리는 ADR-0088].
 *  이 스테이지에서 기다리는 것들을 **정사각 칸으로 가로 한 줄** 편다 — 칸 크기는 **진형 칸과 같은 `--fm-slot`** 이고,
 *  이름은 칸 위 띠가 들고(`foeCell` · ADR-0568) · 칸 아래에 **스킬 칸 줄**이 선다(`seatSkills` — 몬스터는 고른 단의 칸 · 보스의 굴리는 칸은 「?」 · ADR-0664).
 *  **클릭이 없는 읽는 자리**다 — 고르는 것은 목록의 장소 줄과 출발 칸 버튼이 이미 했다.
 *  「이건 적이다」를 글자로 안 써도 되는 것은 **원형이 몬스터**이기 때문이지만(§5), 칸 이름 한 줄은 둔다:
 *  진형 상자가 제목을 안 다는 근거(아이콘·전열/후열 라벨이 이미 말한다 · ADR-0060)가 여기엔 없다.
 *  ⚠ 칸 **수**는 칸마다 같지 않다 — 칸 III 은 일반 셋 + 보스 하나, **칸 I · II 는 일반 셋뿐**(마지막 라운드가 정예라 보스가 안 나온다 · 2026-09-29 · ADR-0432),
 *  **챕터보스 칸은 보스 하나뿐**이다(2026-09-11). 보스가 나오나는 그 칸의 라운드 세트(`battle.stageRounds`)가 말한다 — `boss_monster_idx` 는 칸 I · II 도 장소의 보스를 든다.
 *  칸은 늘 같은 정사각이고 자리는 넷만큼 잡으므로(`.foe-list` · ADR-0098) **크기는 안 흔들린다** — 보스 없는 칸은 넷째 자리가 빈다 */
function foeBox(z) {
    const box = el('div', 'foe-box');
    const hasBoss = SYS.battle.stageRounds(z).some(r => r.round_type === 'boss');
    box.appendChild(helpHeading('div', 'sub-h', t('exp.foes'), 'foes'));
    const list = el('div', 'foe-list');
    // 칸은 **고른 난이도로 설 때의 칸**이다 — 칸 규칙은 전투와 같은 `battle.monsterSkillSlots` 가 답한다(나이트메어부터 2칸 · 보스의 한 칸 더 = 「?」 · ADR-0664)
    const diff = curDiff();
    for (const id of SYS.battle.stagePool(z)) list.appendChild(foeSeat(id, 'normal', diff));
    //   챕터보스가 죽어 있으면 그 칸의 초상이 무덤 명패다 — 그 칸 × 고른 난이도 · 돌아오는 순간 앱 시계가 다시 그린다(`respawnTick` · ADR-0590)
    const back = hasBoss ? SYS.game.bossRespawnAt(G, z.stage_id) : null;
    if (hasBoss) list.appendChild(foeSeat(z.boss_monster_idx, z.boss_grade, diff, 'boss', back != null && back > now() ? back : null));
    box.appendChild(list);
    return box;
}

/** 적 칸 하나 = 초상(이름 띠) + 스킬 칸 줄 [2026-10-09 사용자 지시 · §4-1 · ADR-0568].
 *  스킬은 **그 등급 · 그 단으로 설 때의 칸**이다 — `battle.monsterSkillSlots`(정해진 칸 · `rolled` = 보스의 굴리는 칸 「?」 · ADR-0664) */
const foeSeat = (id, grade, diff, cls = '', grave = null) => {
    // `grave` = 죽어 있는 챕터보스가 돌아오는 시각 — 있으면 초상 대신 무덤 명패(이름 띠 · 스킬 칸 줄은 그대로 · ADR-0590)
    const seat = el('div', 'dw-seat', grave != null ? foeGraveCell(id, cls, grave) : foeCell(id, cls));
    const sl = SYS.battle.monsterSkillSlots(id, grade, diff) ?? { fixed: [], rolled: false };
    // 칸마다 고른 단의 몬스터 스킬 레벨 `Lv.n`(칸의 `up` — R527) — 장비 몫(특정 스킬 +n)은 스폰 때 굴려져 여기서는 모른다 (§4-1 · ADR-0705 · ADR-1236)
    const fixed = sl.fixed.map(a => ({ ...a, lv: 1 + (a.up ?? 0) }));
    seat.appendChild(seatSkills(sl.rolled ? [...fixed, 'rolled'] : fixed));
    return seat;
};

/**
 * 초상 아래 **스킬 칸 줄** — 출정 창의 적 구성 · 편성 초상마다 선다 [2026-10-09 사용자 지시 · SCREEN_DESIGN §4-1 · ADR-0568].
 * 관전 유닛 카드의 쿨 칸 줄과 같은 문법이다 — 칸 수는 `active_slots` · **받은 차례대로** 차고(출처 자리가 아니다) 남는 칸 · null 칸은 점선 빈 칸.
 * 영웅은 `seatOrder` 가 전직 스킬을 맨 오른쪽으로 보내 넘긴다 (ADR-0591).
 * 칸에 올리면 스킬 카드 · 「?」 칸은 한 줄. **읽는 자리다 — 클릭이 없다**
 * @param skills 칸에 앉을 것 — 스킬 인스턴스(`{id, source, up}`) 또는 `'rolled'`(보스가 스폰 때 굴리는 칸)
 * @param ctx    스킬 카드의 숫자 재료(`skillTipCard` 의 ctx) — 몬스터는 비운다(레벨 · 장비가 판마다 굴려져 숫자 자리가 식으로 접힌다)
 * @param ghost  빈 편성 자리 — 칸을 안 보이게 세워 **높이만** 잡는다(창이 편성마다 안 흔들린다)
 */
function seatSkills(skills, ctx = {}, ghost = false) {
    const row = el('div', `dw-sk${ghost ? ' ghost' : ''}`);
    for (let i = 0; i < Math.max(D.balance.active_slots, skills.length); i++) {
        const s = skills[i];
        // 칸은 그림 오른쪽 아래에 `Lv.n` — 편성 = 영웅의 레벨 · 적 구성 = 바탕 레벨(`foeSeat` 가 싣는다) · 「?」 칸은 안 선다 (ADR-0701 · ADR-0705)
        const c = el('span', `dw-sk-cell${s ? '' : ' empty'}${s === 'rolled' ? ' rolled' : ''}`, s === 'rolled' ? '?' : s ? skillImg(s) + skLvTag(s) : '');
        if (s === 'rolled') {
            const txt = t('exp.foe.rolled');
            bindTipNode(c, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${txt}</div>`));
            c.setAttribute('aria-label', txt);
        } else if (s) bindTipNode(c, () => skillTipCard(s, { ...ctx, source: s.source }));
        row.appendChild(c);
    }
    return row;
}
/** 영웅 스킬 칸 줄의 배치 — 전직 스킬(`source = advance`)은 늘 맨 오른쪽 칸 · 나머지는 앞에서부터 · 사이 빈 칸은 null
 *  [2026-10-12 사용자 지시 · §4-1 · ADR-0591 — 관전 카드 `battle.js:cdSlots`(ADR-0572)와 같은 배치] */
const seatOrder = list => {
    const adv = list.filter(s => s.source === 'advance');
    const rest = list.filter(s => s.source !== 'advance');
    return [...rest, ...Array(Math.max(0, D.balance.active_slots - list.length)).fill(null), ...adv];
};

/** 이야기 — 창의 **위 줄 오른쪽 · 적 구성 옆** [2026-09-21 사용자 지시 · §4-1 · ADR-0214 · 칸의 속은 ADR-0105].
 *  이 스테이지의 **이야기 글**(`stage.csv:story_kr/_en`)을 찍는 **읽는 자리**다 — 클릭이 없다.
 *  **글이 열을 안 넓힌다** — 칸이 **가로만** 크기 격리(`.dw-story`)라 폭은 왼쪽 열이 쓰고 남는 폭이고, **줄 높이는 글이 정한다**(ADR-0214).
 *  글은 데이터라 `textContent` 로 넣는다. 이름 자리(`{m:…}` · `{leader}`)는 `data.js:fillStory` 가 푼다 — 리더 = 파티 첫 슬롯 [2026-09-15] */
function storyBox(z) {
    const box = el('div', 'dw-story');
    box.appendChild(helpHeading('div', 'sub-h', t('exp.story.h'), 'story'));
    const p = el('p', 'dw-story-text');
    const leader = heroById(SYS.game.partyOf(G)[0]);   // 고른 편성의 리더 — 편성 고르개를 바꾸면 따라 바뀐다 (§4-1 · R122)
    p.textContent = fillStory(L(stageStory(z)), lang(), { leader: leader ? leader.name : null, fallback: t('exp.story.noLeader') });
    box.appendChild(p);
    return box;
}

/** 편성 번호의 이름 — 도는 원정의 편성이면 「원정 중」을 붙인다(영웅 띠의 「원정 중」과 같은 말 · 색) (§15 · §4-1) */
const presetLabel = (no, ps) => t('pt.preset', { n: M.roman(no) })
    + (ps.runNos.includes(no) ? `<span class="pt-run">${t('hs.doing.expedition')}</span>`
        : ps.presets[no - 1]?.exploring ? `<span class="pt-run">${t('hs.doing.explore')}</span>` : '');   // 탐험에 나간 편성 — 명단이 잠긴다 (2026-10-10 · ADR-0582)

/** 편성이 **다 열렸을 때의 개수** — `presetState.full`(편성은 진행이 연다 · 렌더러가 따로 셈하지 않는다). 출정 창 편성 버튼의 높이가 이 수로 나뉜다 (§4-1 · ADR-0442 · R571) */
const presetFull = () => SYS.game.presetState(G).full;
/** 안 열린 편성(= 부대) n 의 한 줄 — 그 편성을 여는 진행 문턱(「챕터 2 클리어」 · 「챕터 5 클리어」 — `presetState.locks` 의 못 채운 첫 조건 · 조건 문장은 건설과 같은 `reqText`) (§4 · §15 · ADR-1181 · ADR-1372) */
const presetLockText = no => {
    const req = SYS.game.presetState(G).locks.find(l => l.no === no)?.require ?? [];
    const c = req.find(x => !x.ok) ?? req[0];
    return c ? reqText(c) : t('cn.pending');
};

/**
 * 창의 **편성** 칸 — 아래 줄 왼쪽 · 적 구성 아래 [2026-09-21 사용자 지시 · SCREEN_DESIGN §4-1 · ADR-0193 · 자리는 ADR-0214].
 * 왼쪽에 편성 버튼이 세로로 · 오른쪽에 **고른 편성의 영웅 셋이 초상으로**. 초상은 **읽기 전용**이다 — 고치려면 편성 탭으로 간다.
 * 초상은 **셋만큼 자리를 늘 잡는다**(덜 찬 자리는 점선 빈 칸) — 편성마다 인원이 달라도 창이 안 흔들린다(적 구성이 넷을 잡는 것과 같다).
 * 고른 값은 편성 탭 고르개와 **하나다**(`selectPreset`).
 */
function presetPick() {
    const ps = SYS.game.presetState(G);
    const cur = ps.presets[ps.activeNo - 1];
    const hb = el('div', 'dw-block');
    hb.appendChild(helpHeading('div', 'sub-h', t('nav.party'), 'team'));
    const row = el('div', 'pk-row');
    // `wf-sin-*` = 고른 부대 버튼 낡은 네모의 장 색 그림 — 출정 창의 장소 장 (ADR-1459)
    const btns = el('div', `pk-btns wf-sin-${chapterOf(D.stages[state.expStage]?.chapter)?.sin ?? 'wrath'}`);
    btns.style.setProperty('--pk-n', presetFull());   // 버튼 높이 = 기둥 ÷ 다 열렸을 때의 개수 — 덜 열렸으면 위에서부터 서고 아래가 빈다 (ADR-0442)
    for (const p of ps.presets) {
        const b = el('button', `btn sm${p.no === ps.activeNo ? ' on' : ''}`, presetLabel(p.no, ps));
        b.onclick = () => { SYS.game.selectPreset(G, p.no); save(); render(); };
        btns.appendChild(b);
    }
    // 안 열린 편성 — 자물쇠 + 이름 · 흐리고 안 눌린다 · 올리면 여는 문턱 한 줄(상단바 잠긴 부대 칸과 같은 문장) [2026-11-30 사용자 지시 · ADR-1461]
    for (const l of ps.locks) {
        const b = el('button', 'btn sm pk-lock', `<span class="lock-ico">${lockIcon(true)}</span>${t('pt.preset', { n: M.roman(l.no) })}`);
        b.disabled = true;
        lockTip(b, presetLockText(l.no));
        btns.appendChild(b);
    }
    row.appendChild(btns);
    const faces = el('div', 'pk-faces');
    for (let i = 0; i < SYS.game.limitsOf(G).party; i++) {
        const h = heroById(cur.party[i]);
        const c = el('div', `pk-face${h ? '' : ' empty'}`);
        if (h) {
            c.style.borderTopColor = tierColor(h);
            // 띠 카드와 같은 얼굴 — 위칸(지금 하는 일 · 이름) · 오른쪽 아래 레벨 · 첫 자리는 리더 [2026-09-24 사용자 지시 · ADR-0317].
            //   보내기 직전이라 「이 영웅이 지금 다른 부대로 나가 있나 · 수색 중인가」를 여기서 읽는다
            c.innerHTML = heroCardHtml(h, { leader: i === 0 });
            bindTipNode(c, () => heroTipCard(h, combatOf(h), itemOf, it => equippedItemTipCard(h, it)), { anchor: true, holdOnAlt: true });
        }
        // 초상 아래 스킬 칸 줄 [2026-10-09 사용자 지시 · ADR-0568] — 그 영웅의 액티브를 **앞에서부터** ·
        //   **전직 스킬은 늘 맨 오른쪽 칸**(책 칸이 비어도 안 당겨진다 — 관전 카드 `battle.js:cdSlots` 와 같은 배치 · ADR-0591) ·
        //   카드의 숫자 재료는 캐릭터 탭 스킬 칸과 같다(밑수 셋 + 능력치) · 빈 자리는 높이만 잡는다
        const cb = h ? combatOf(h) : null;
        const seat = el('div', 'dw-seat');
        seat.append(c, h
            ? seatSkills(seatOrder(activeCells(h).filter(Boolean)), { period: cycleOf(h), ...rangeCtx(cb), hpMax: cb.hp_max, atkType: cb.attack_type, stats: h.stats, cdr: cb.cooldown_reduction, coolMinus: cb.option_fx?.coolMinus ?? 0, skillTags: cb.option_fx?.skillTags, atkPct: cb.atk_pct_sum, healOut: cb.option_fx?.healOut })
            : seatSkills([], {}, true));
        faces.appendChild(seat);
    }
    row.appendChild(faces);
    hb.appendChild(row);
    return hb;
}

/**
 * 창의 **들고 가는 것** — 아래 줄 오른쪽 칸의 **왼쪽 묶음** [2026-09-21 사용자 지시 · §4-1 · ADR-0216].
 * 고른 편성이 **무엇을 들고 가는지**(물약 칸)와 **어떤 조건이 켜져 있는지**(파티 전술)를 보내기 바로 옆에서 읽는다 —
 * 출발은 되돌릴 수 없고(ADR-0111) 둘 다 **파티에 따라 달라지는 값**이라, 확인할 마지막 지점이 여기다.
 * **읽는 자리다 — 클릭도 드래그도 없다.** 고치는 자리는 편성 탭(§15) 하나다 (ADR-0193 · ADR-0192).
 * 문구는 **편성 탭이 쓰던 키를 그대로** 부른다 — 새 i18n 키가 없다.
 */
function loadBox() {
    const box = el('div', 'dw-load');
    const ps = SYS.game.presetState(G);
    // 위 = 파티 전술 박스 셋 · 아래 = 물약 · 자동 분해(고른 편성의 격자 + [바꾸기] · ADR-0717)가 나란히 — 단은 칸 이름 띠로만 가른다 [2026-11-30 사용자 지시 · ADR-1463 · ADR-1465]
    const col = el('div', 'dw-col');
    col.append(potionReadBlock(ps), salvReadBlock(ps.activeNo));
    box.append(tacticBoxBlock(), col);
    return box;
}

/** 출정 창의 파티 전술 — 작전 카드 칸 셋을 **박스 셋**으로 한 줄 · 들고 가는 것의 위 단 [2026-11-30 사용자 「박스 3개」 · 「파티전술을 위로」 · §4-1 · ADR-1463 · ADR-1465].
 *  편성 탭 카드 칸(`tacticRow`)과 같은 모양 — 든 칸 = 그림 한 장 · 네 변 등급 색 / 빈 칸 = 점선 / 잠긴 칸 = 자물쇠 + 여는 지휘 천막 랭크.
 *  **읽는 자리**다 — 누름이 없다(`.read` — 올려도 테두리가 안 밝아진다) · 든 칸은 올리면 카드 툴팁. 칸 · 파티는 고른 편성의 것(`tacticState` 기본값) */
function tacticBoxBlock() {
    const ts = SYS.game.tacticState(G);
    const tac = el('div', 'dw-block dw-tac');
    tac.appendChild(helpHeading('div', 'sub-h', t('rs.h'), 'tactics'));
    const row = el('div', 'dw-tac-boxes');
    ts.slots.forEach((s, k) => {
        const filled = s.open && s.card;
        const b = el('div', `tc-card read${filled ? ` art g-${s.grade}` : s.open ? ' empty' : ' locked'}`);
        if (!s.open) b.innerHTML = `<span class="tc-lock">${lockLine(needText('tactic_slots', k + 1))}</span>`;
        else if (filled) {
            b.innerHTML = `<span class="tc-art">${tacticImg(s.card)}</span>`;
            bindTipNode(b, () => tacticTipCard(s.card, s.grade));
        }
        row.appendChild(b);
    });
    tac.appendChild(row);
    return tac;
}

/** 전술 읽기 칸 — 열린 칸에 든 **작전 카드마다** 카드 줄(죄종 그림 + 이름 · 등급 색 · 올리면 카드 툴팁) + 그 아래 옵션 줄 효과(적용 값) [2026-11-26 · R586 · §4-1 · §15].
 *  값은 `tacticState` 가 **고른 편성의 칸 · 파티**로 잰다 (§15 · ADR-0250). 결투장 판(ADR-0495)이 쓴다 — 출정 창은 박스 셋(`tacticBoxBlock` · ADR-1463)
 *  @param emptyKey 든 카드가 없을 때 찍을 문구 키 — 없으면 아무것도 안 찍는다(출정 창) */
function tacticReadBlock(emptyKey = null) {
    const tac = el('div', 'dw-block dw-tac');
    tac.appendChild(helpHeading('div', 'sub-h', t('rs.h'), 'tactics'));
    for (const s of SYS.game.tacticState(G).slots) {
        if (!s.open || !s.card) continue;
        const card = el('div', `dw-tac-card tc-g-${s.grade}`, `<span class="tc-ico">${tacticImg(s.card)}</span><span class="tc-name">${tacticCardName(s.card.id)}</span>`);
        bindTipNode(card, () => tacticTipCard(s.card, s.grade));
        tac.appendChild(card);
        for (const l of s.lines) tac.appendChild(el('div', 'dw-tac-row on', `<span class="rs-eff">${optionEffect(l.option, l.value)}</span>`));
    }
    if (emptyKey && tac.childElementCount === 1) tac.appendChild(el('span', 'muted', t(emptyKey)));
    return tac;
}

/** 물약 읽기 칸 — 고른 편성의 칸. 편성 탭과 같은 칸이고 **모자란 칸은 흐린 점선**이다(그 칸은 빈 채로 나간다) · 출정 창과 결투장 판이 같이 쓴다 */
function potionReadBlock(ps) {
    const pot = el('div', 'dw-block dw-pot');
    pot.appendChild(helpHeading('div', 'sub-h', t('pt.potion.h'), 'potions'));
    const belt = el('div', 'p-belt');
    const slots = ps.presets[ps.activeNo - 1].potionSlots;
    for (const s of slots) {
        const c = el('span', `p-slot${s ? ' full' : ''}${s?.short ? ' short' : ''}`, s ? potionImg(s.id) : potionImg(null));
        // 읽는 자리라 손은 없지만 카드는 편성 탭과 같은 것이 선다 (§2 「물약 툴팁 규격」 · ADR-0315)
        bindTipNode(c, () => potionTipCard(s?.id));
        belt.appendChild(c);
    }
    // 안 열린 칸 — 편성 탭과 같은 자물쇠 칸 (ADR-0716)
    for (let i = slots.length; i < ps.slotCap; i++) belt.appendChild(potionLockSlot('p-slot', i));
    pot.appendChild(belt);
    return pot;
}

/**
 * 창의 속 — **이름 붙은 칸 넷이 격자 하나에 2×2** 로 선다 (ADR-0088). 갈 곳은 위 목록에서 이미 골랐고, 여기서 **어느 편성을** 보낼지 고른다.
 *   위 줄   ① **적 구성** ↔ ② **이야기** — 어떤 곳인가. **읽는 자리 둘**(클릭 없음)
 *   아래 줄 ③ **편성** ↔ ④ **들고 가는 것(전술 · 물약) + 출정 방식** — 누구를 보내나 ↔ 무엇을 들고 · 갈까. **누르는 자리 둘**
 *   [2026-09-21 사용자 지시 · ADR-0216] ④ 는 한 칸에 셋이다 — 왼쪽에 전술 효과 · 물약 칸(읽기 전용), **칸 오른쪽 끝**에 출정 방식.
 *   [2026-09-21 사용자 지시 · ADR-0214] **줄이 곧 동사다** — 왼쪽 열은 초상끼리(적 넷 ↔ 영웅 셋) 위아래로 마주 서고, 오른쪽 열은 글(이야기)과 버튼(출정 방식)이다.
 *   [2026-09-21 사용자 지시 · ADR-0193] 창은 **편성을 짜지 않는다** — 영웅 띠와 진형 보드는 편성 탭(§15)으로 갔고, ③은 편성 고르개 + 초상 셋이다.
 *   칸 넷이 **격자의 직접 자식**이다 — 줄마다 감싸면 두 줄의 열 폭이 따로 잡혀 파티 전술이 이야기와 같은 세로줄에 안 선다.
 *   가림막은 클래스가 세운다 — 오른쪽 열 `dw-c2` · 아래 줄 `dw-r2` (style.css `.dw-body`).
 *   [2026-09-22 사용자 지시 · ADR-0292] 세로 구분선은 **줄마다 하나** — 위 줄은 이야기 왼쪽, 아래 줄은 **출정 방식 왼쪽**(`.fp-side`)이다.
 */
function departBody() {
    const z = D.stages[state.expStage];
    const body = el('div', 'dw-body');
    const story = storyBox(z), pick = presetPick(), prep = el('div', 'dw-prep');
    body.appendChild(foeBox(z));              // ① 적 구성 — 위 줄 왼쪽 · 읽는 자리다(클릭 없음)
    story.classList.add('dw-c2');             // ② 이야기 — 위 줄 오른쪽 · 남는 열 폭을 받는다 · 읽는 자리다(클릭 없음)
    pick.classList.add('dw-r2');              // ③ 편성 — 아래 줄 왼쪽 · 적 구성 아래 · 고르개 + 초상 셋(읽기 전용)
    prep.classList.add('dw-c2', 'dw-r2');     // ④ 아래 줄 오른쪽 — 칸(가림막)은 열 폭 전체이고 속이 양끝으로 갈린다(`.dw-prep` 의 space-between) · 칸 왼쪽 선은 없다(ADR-0292)
    prep.appendChild(loadBox());              //    왼쪽 — 전술 효과 + 물약 칸(읽기 전용 · ADR-0216)
    prep.appendChild(goBox(z));               //    오른쪽 끝 — 출발 칸 + 경고 + 반복 원정 + 보내기(제 폭을 든다 · 왼쪽에 이 줄의 세로선 · `.fp-side`)
    body.appendChild(story);
    body.appendChild(pick);
    body.appendChild(prep);
    return body;
}

/** 이 출발이 **다른 일을 하던 영웅을 데려가나** — 고른 편성이 나갈 수 있고(`game.canDepart`) 그 안에 하던 일이 있는 영웅이 있을 때 참이다.
 *  판정은 `game.heroBusy` 가 낸다 · `'run'` · `'explore'` 는 여기서 안 센다 — 나갈 수 있는 편성에서 그것은 **제 부대 · 제 편성의 탐험**이고
 *  끊는 일은 `departCuts`(ADR-0629) · `departAway`(ADR-1182)가 따로 묻는다 */
const departPulls = stageId => SYS.game.canDepart(G, stageId, now()) === null
    && SYS.game.partyOf(G).some(uid => { const busy = SYS.game.heroBusy(G, uid); return busy !== null && busy !== 'run' && busy !== 'explore'; });
/** 이 출발이 **제 편성의 탐험 판을 걷나** — 고른 편성이 나갈 수 있고 그 편성이 탐험 판에 나가 있으면 `'drop'` · 아니면 null
 *  [2026-11-15 사용자 지시 · ADR-1182 · R590 — ~~끝난 탐험 = 결과를 받는다(`'take'`)~~ 이긴 판은 끝나는 순간 받는다 · ADR-1400]. 걷는 일은 `game.departRun` 이 한다 — 모은 것 · 표 없이 부른다 */
const departAway = stageId => {
    if (SYS.game.canDepart(G, stageId, now()) !== null) return null;
    return SYS.game.exploreState(G, now()).runs.some(r => r.no === SYS.game.presetState(G).activeNo) ? 'drop' : null;
};
/** 이 출발이 **원정 중인 제 부대를 끊나** — 고른 편성이 나갈 수 있고 그 안에 지금 원정에서 싸우는 영웅이 있을 때 참이다
 *  [2026-10-15 · PLAN_user_review 2-5 · ADR-0629 — ~~묻지 않고 끊는다~~(ADR-0111)]. 끊는 일 자체는 그대로다(철수와 같다) */
const departCuts = stageId => SYS.game.canDepart(G, stageId, now()) === null
    && SYS.game.partyOf(G).some(uid => SYS.game.heroBusy(G, uid) === 'run');

/** 이 출발의 레벨 차이 — 고른 편성이 나갈 수 있고 문턱 이상일 때만 `{avg, level, gap}` · 아니면 null (ADR-1025 · 판정은 `game.departLevelGap`) */
const departGap = stageId => {
    if (SYS.game.canDepart(G, stageId, now()) !== null) return null;
    const g = SYS.game.departLevelGap(G, stageId);
    return g?.warn ? g : null;
};

/** 출정 확인 창 — 문장 하나 + [확인] · [취소] [2026-09-30 사용자 지시 · SCREEN_DESIGN §4-1 · ADR-0467]. 해고 창과 같은 상자다(`.dismiss-box`).
 *  [확인] = 출정 창의 [보내기]가 하던 일 그대로 · [취소] = 출정 창으로 돌아간다(고른 칸 · 편성 · 반복 스위치는 화면 상태라 그대로다) */
function departConfirmBody() {
    const box = el('div', 'dismiss-box');
    // 창이 섰을 때의 칸 — [확인]이 이 칸으로 보낸다(출정 창의 [보내기]와 같다). 그새 바퀴를 넘어 고른 칸이 걷혀도 빈 칸으로 출발하지 않는다 (#90)
    const sid = state.expStage;
    // 문장은 까닭마다 한 줄 — 제 부대를 끊는다(ADR-0629) · 제 편성의 탐험을 걷는다(ADR-1182) · 다른 일을 하던 영웅을 데려간다(ADR-0467). 여럿이면 다 선다
    if (departCuts(sid)) box.appendChild(el('div', '', t('exp.departCut')));
    const away = departAway(sid);
    if (away) box.appendChild(el('div', '', t('exp.departRecall')));
    if (departPulls(sid)) box.appendChild(el('div', '', t('exp.departBusy')));
    const gap = departGap(sid);
    if (gap) box.appendChild(el('div', '', t('exp.departLevelGap', gap)));
    const actions = el('div', 'dismiss-actions');
    const ok = el('button', 'btn primary', t('ui.ok'));
    ok.onclick = () => { state.modal = null; runBattle(sid, { repeat: state.expRepeat }); };
    const no = el('button', 'btn', t('ui.cancel'));
    no.onclick = () => openModal('depart');
    actions.appendChild(ok);
    actions.appendChild(no);
    box.appendChild(actions);
    return box;
}

/* ═══════════ 리포트 — 왼쪽 런 목록 · 오른쪽 상세 (SCREEN_DESIGN §4-3 · ADR-0063) ═══════════
   반복 원정은 이기는 동안 런을 잇고, 끝난 런은 `G.reports` 맨 앞에 쌓인다(세이브 v21 · 상한 balance:report_keep).
   왼쪽은 **고르는 자리**(한 줄 = 한 런) · 오른쪽은 **읽는 자리**다. 고른 줄은 `state.repSel`(화면 상태 — `null` 이면 맨 위를 따라간다). */

/** 리포트 목록은 **끝난 원정만** 든다 (§4-3 · ADR-0123) — 도는 원정의 리포트도 `G.reports` 맨 앞에 서서 라운드마다 차지만
 *  (끊기면 그 값으로 선다 · INTERFACE §2-7) 목록에는 안 선다. 지금 도는 것은 관전이 든다 */
const runningReport = R => { const s = G.runs?.[(R.preset ?? 0) - 1]; return R.reason == null && s?.active === true && R.at === s.lastAt; };
const doneReports = () => G.reports.filter(R => !runningReport(R));
/** 리포트가 보는 부대 — 부대 탭이 고른 것 · 아직 안 골랐으면 고른 편성 · 열린 편성 수 안으로 자른다 (§4-3 · ADR-0622) */
const repNo = () => Math.min(Math.max(1, state.repNo ?? G.preset ?? 1), G.presets.length);
/** 그 리포트의 부대 — 부대 번호가 없는 옛 리포트(v38 전)는 1부대 (INTERFACE §2-7) */
const repPresetOf = R => R.preset ?? 1;
/** 리포트로 간다 — 맨 위를 따라간다 · `no` 를 주면 그 부대의 탭을 연다(관전 · 철수에서 넘어온 부대) · 안 주면 마지막으로 본 부대 (ADR-0622) */
const toReport = no => { if (no) state.repNo = no; state.repSel = null; state.exp = 'report'; };

/** 지난 시간 — 분 · 시간 · 일 중 **하나로만**. 줄이 좁아 두 단위를 못 쓴다 */
function agoText(at) {
    const m = Math.max(0, Math.floor((now() - at) / 60000));
    if (m < 1) return t('rep.ago.now');
    if (m < 60) return t('rep.ago.m', { n: m });
    const h = Math.floor(m / 60);
    return h < 24 ? t('rep.ago.h', { n: h }) : t('rep.ago.d', { n: Math.floor(h / 24) });
}

/** 판정 — 철수(시간 초과 · 철수 버튼 · 게임이 꺼져 끊김)는 패배(전멸)와 **색을 가른다**. 이긴 라운드의 보상이 남으므로 실패가 아니다 (§4-3) */
const verdictOf = R => {
    const withdrew = R.reason === 'timeout' || R.reason === 'retreat' || R.reason === 'closed';
    return {
        cls: R.won ? 'clear' : withdrew ? 'retreat' : 'lose',
        text: R.won ? t('rep.clear') : withdrew ? t('rep.retreat') : t('rep.defeat'),
    };
};

/** 런 목록 — 최신이 맨 위. 줄 클릭이 오른쪽 상세를 바꾼다. 화면 전환 세그먼트는 상단바에 선다 (ADR-0094) ·
 *  맨 위에 부대 탭 — `list` 는 이미 그 부대(`no`)의 런만이다 (§4-3 · ADR-0622) */
function runListPanel(list, idx, no) {
    const p = el('div', 'panel rep-runs');     // 높이는 박스가 정한다 — 목록은 받은 높이를 채우고 안에서 스크롤 (ADR-0097)
    p.appendChild(helpHeading('h2', '', `${t('rep.list.h')} <small>${t('rep.list.sub', { n: list.length })}</small>`, 'reports'));
    // 부대 탭 — 이름은 인벤토리 부대 버튼과 같다 · 「전체」는 없다 · 누르면 그 부대의 맨 위를 따라간다 (ADR-0622)
    const tabs = segmented(G.presets.map((_, i) => ({ id: i + 1, label: t('pt.preset', { n: M.roman(i + 1) }) })), no,
        n => { state.repNo = n; state.repSel = null; render(); });
    tabs.classList.add('rep-party');
    p.appendChild(tabs);
    const box = el('div', 'rep-list');
    box.dataset.keep = `rep-list-${no}`;     // 줄을 눌러 다시 그려도 목록 스크롤이 남는다 (ADR-0097) · 부대마다 따로
    if (!list.length) box.appendChild(el('div', 'rep-empty muted', t('rep.list.empty')));
    list.forEach((R, i) => {
        const v = verdictOf(R);
        const stage = D.stages[R.stageId];
        const row = el('div', `rep-run${i === idx ? ' on' : ''}`);
        row.innerHTML = `
            <span class="dot ${v.cls}"></span>
            <div class="m">
                <div class="n">${stage ? `Ch${stage.chapter}-${stage.stage_num} ${L(stageName(stage))}` : R.stageId}</div>
                <div class="s muted">${fmtDuration(R.durationSec * 1000)} · ${agoText(R.at)}</div>
            </div>
            <div class="r">
                <div class="g">${R.gold.toLocaleString()}</div>
                <div class="s muted">${t('rep.drops.sub', { n: dropCount(R) })}</div>
            </div>`;
        row.onclick = () => { state.repSel = i === 0 ? null : R; render(); };   // 맨 위를 고르면 따라가기로 돌아간다 (ADR-0123)
        box.appendChild(row);
    });
    p.appendChild(box);
    return p;
}

/** 처치 재료 칸 — 재료 하나가 칸 하나 · 광석 → 목재 → 약초 순 (§4-3 · ADR-0530 · 옛 리포트는 `materials` 가 없다) */
const DROP_KIND_ORDER = ['ore', 'wood', 'herb'];
const dropMats = R => Object.entries(R.materials ?? {}).filter(([, n]) => n > 0)
    .sort(([a], [b]) => DROP_KIND_ORDER.indexOf(resKind(a)) - DROP_KIND_ORDER.indexOf(resKind(b)));
/** 그 런에 떨어진 작전 카드 `[{card, grade}]` — 정의가 사라진 카드는 뺀다(옛 리포트 · CSV 에서 걷힌 카드 · R586) */
const dropTactics = R => (R.tacticCards ?? []).map(x => ({ card: SYS.tactic.cardById(x.card), grade: x.grade })).filter(x => x.card);
/** 획득 아이템 수 = 격자의 칸 수(장비 + 스킬북 + 재료 + 작전 카드 · ADR-1386). 상세와 원정 기록이 같은 셈을 쓴다. */
const dropCount = R => R.drops.length + (R.books ?? []).length + dropMats(R).length + dropTactics(R).length;
/** 스킬북 칸의 왼쪽 위 배지 — 리포트 획득 격자 · 탐험 결과가 같은 것을 단다(장비 칸 사이의 스킬 그림이 책이라는 것 · ADR-1012 · ADR-1198) · 상단 책 칸은 안 단다(ADR-1250) */
const bookTag = () => `<span class="inv-check book-tag">${t('rep.book')}</span>`;
/** 들어온 책 칸 하나 — 스킬 그림 + 「스킬북」 배지 · 흐려지지 않는다(얻은 책은 전부 재고에 쌓인다) · 올리면 주인 없는 설명창(식만) · 보기 전용 (§4-3 · §8-4) */
function bookDropCell(id) {
    const cell = el('div', 'inv-cell filled book-cell', `<span class="inv-icon">${skillImg(skillInfo(id))}</span>${bookTag()}`);
    bindTipNode(cell, () => skillTipCard({ id }, {}));
    return cell;
}

/** 획득 아이템 — **가방 칸과 같은 그림 · 같은 테두리 · 같은 비교 툴팁**(§6).
 *  **리포트는 보기 전용이다** [2026-09-21 · ADR-0186] — 분해 · 장착 · 이동은 전부 캐릭터 탭(§6)이 든다.
 *  **자리가 런마다 같다** (ADR-0086) — 격자는 한 줄 높이로 못박히고 「없음」도 그 안에 선다. 넘쳐 분해한 수는 머리 줄 안으로 (ADR-0625) */
function dropSection(p, R) {
    // 스킬북도 이 격자에 선다 — 장비 칸 뒤에 이어서(처치 책 · 첫 책 보상이 한 목록 `books` · 옛 리포트의 도안 목록은 로드가 책으로 옮긴다 · §4-3 · ADR-1198)
    const books = R.books ?? [];
    const mats = dropMats(R);
    const cards = dropTactics(R);
    const head = helpHeading('h2', '', `<span>${t('rep.drops.h')} <small>${t('rep.drops.sub', { n: dropCount(R) })}</small></span>`, 'drops');
    p.appendChild(head);
    const tail = el('span', 'rep-h-tail');
    if (R.discarded) tail.appendChild(el('small', 'down', t('rep.discarded', { n: R.discarded })));
    head.appendChild(tail);
    const box = el('div', 'rep-drops rep-cut');
    p.appendChild(box);
    if (!R.drops.length && !books.length && !mats.length && !cards.length) { box.appendChild(el('div', 'muted rep-note', t('rep.drops.none'))); return; }
    const grid = el('div', 'inv-cells wide');
    for (const uid of R.drops) {
        const d = itemOf(uid);
        // 가방을 떠난 것은 **흐리게** 남는다 — 분해했으면 빈 칸(정의가 사라졌다) · 착용 중이면 그림째 흐리게.
        // 「그 런이 준 것」은 지난 사실이라 목록에서 빼지 않는다 (§4-3)
        if (!d) { grid.appendChild(el('div', 'inv-cell gone')); continue; }
        // 창고도 「가지고 있다」다 [2026-09-11 v24] — 옮겼을 뿐인 것을 흐린 칸으로 찍으면 거짓말이 된다
        const inBag = !!SYS.game.holderOf(G, uid);
        const cell = el('div', `inv-cell filled${inBag ? '' : ' gone'}`);
        cell.style.borderColor = rarity(d.rarity).color;
        const us = SYS.game.upgradeState(G, uid);
        cell.innerHTML = `<span class="inv-icon">${itemImg(d)}</span>`
            + (us && us.up > 0 ? `<span class="inv-up">+${us.up}</span>` : '')
            + `<span class="inv-lv">${t('ch.itemLv', { n: d.ilvl })}</span>`;   // 가방 칸과 같은 배지 (§4-3 · ADR-0168)
        if (d.rarity === 'unique') cell.classList.add('shine');
        bindTip(cell, d);                        // 방금 주운 것 = 「이 아이템」(기본값). ⚠ 「착용 중」이 아니다 (§6 머리글) · 맥락을 안 넘긴다 — 주인이 없어 스킬 숫자가 식으로 선다 (ADR-0139)
        grid.appendChild(cell);                  // 클릭은 안 건다 — 보기 전용이다 (ADR-0186)
    }
    for (const b of books) grid.appendChild(bookDropCell(b.id));
    // 처치 재료 칸 — 창고 재료 탭(§6)과 같은 그림 · 같은 오른쪽 아래 숫자(이 런이 준 수) · 흐려지지 않는다(전부 재고에 든다) · 올리면 이름 + 획득 수 (ADR-0530)
    for (const [id, n] of mats) {
        const icon = M.materialIcon(id);
        const kind = resKind(id);
        const cell = el('div', 'inv-cell filled mat-cell');
        cell.innerHTML = `<span class="inv-icon res-${kind}">${icon ? `<img src="${icon}" alt="" draggable="false">` : M.RES_ART[kind] ?? ''}</span>`
            + `<span class="inv-lv">${n.toLocaleString()}</span>`;
        bindTipNode(cell, () => el('div', 'tip-card', `<div class="tip-name">${resName(id)}</div><div class="tip-sub">${t('rep.matGot', { n: n.toLocaleString() })}</div>`));
        grid.appendChild(cell);
    }
    // 작전 카드 칸 — 재료 뒤 · 한 장이 한 칸 · 죄종 그림(⚠임시) + 왼쪽 위 「카드」 배지 · 테두리 = 등급 색 · 올리면 카드 툴팁 · 흐려지지 않는다(가방에 든다) (§4-3 · ADR-1386)
    for (const { card, grade } of cards) {
        const cell = el('div', `inv-cell filled tc-drop tc-g-${grade}`, `<span class="inv-icon">${tacticImg(card)}</span><span class="inv-check book-tag">${t('rep.tactic')}</span>`);
        bindTipNode(cell, () => tacticTipCard(card, grade));
        grid.appendChild(cell);
    }
    box.appendChild(grid);
}

/**
 * 기여 표 한 판의 마크업 — **정산본이든 재생 중 누계든 같은 함수가 그린다** (숫자의 출처만 다르다).
 * 영웅 한 줄에 다섯 칸(`영웅 / 가한 / 받은 / 처치 / 쓰러짐`) — **견주는 값이라 칸으로 세운다.** 쓰러짐은 진 런의 사실이다(`report.fall` · ADR-0623)
 * 왼쪽 칸은 **초상 + 이름** — 상세가 넓어 이름만 두면 칸이 빈다(영웅의 생김새는 어디서나 같다 · §5).
 * 「가한」·「받은」은 **같은 폭 · 같은 모양**이고, **막대 폭이 곧 점유율**이다 — 칸 전체가 100%(= 파티 합계).
 *   최대값을 기준으로 그리면 1등이 언제나 꽉 차서 **막대와 옆의 숫자가 서로 다른 말을 한다**(41%인데 가득 찬 막대).
 * 정렬은 가한 피해 내림차순 — 재생 중에는 앞서는 순서가 그대로 뒤바뀐다(누가 앞서나가 보인다).
 * **영웅에게 일어난 일도 이름 칸이 든다** (ADR-0086) — 이름 아래 레벨업 `▲ Lv.a → b` · 쓰러졌으면 초상이 회색.
 *   줄 높이는 초상이 정하므로 표시가 붙어도 표가 안 자란다. `marks` = `{ up: Map(uid → {from, to}), down: Set(uid), xp: Map(uid → 받은 경험치) }`
 *   **받은 경험치도 이름 아래**다 (R89) — 쓰러진 영웅은 그 뒤 라운드 몫이 없어 영웅마다 다르다.
 *   레벨업 · 경험치는 **한 줄씩 쌓는다**(위 레벨업 · 아래 경험치) — 한 줄에 이으면 이름 칸이 좁아 레벨업이 잘렸다 [2026-10-17 · ADR-0653]
 */
function contribRowsHtml(list, marks) {
    const rows = [...list].sort((a, b) => b.dealt - a.dealt);
    const sum = k => rows.reduce((a, c) => a + Math.round(c[k]), 0);
    const sumD = sum('dealt'), sumT = sum('taken');
    /** 값 한 칸 — **칸 전체가 100%(파티 합계)** 이고 막대 폭이 곧 점유율이다. 그래서 막대와 숫자가 같은 말을 한다 */
    const cell = (cls, v, total) => {
        const pct = total ? v / total * 100 : 0;
        return `<span class="d ${cls}"><i style="width:${pct}%"></i>`
            + `<b>${v.toLocaleString()}</b><em>${Math.round(pct)}%</em></span>`;
    };
    const head = `<div class="ct-row head">
        <span>${t('rep.contrib.hero')}</span>
        <span>${t('rep.contrib.dealt')}</span>
        <span>${t('rep.contrib.taken')}</span>
        <span>${t('rep.contrib.kills')}</span>
        <span>${t('rep.fall.h')}</span></div>`;
    const body = rows.map(c => {
        const h = heroById(c.uid);
        const lu = marks.up.get(c.uid), down = marks.down.has(c.uid), xp = marks.xp?.get(c.uid);
        const up = lu ? t('rep.contrib.levelUp', { a: lu.from, b: lu.to }) : '';
        // 이름 아래 — 레벨업 한 줄(오른 영웅만) · 그 아래 받은 경험치 한 줄. 경험치가 없는 옛 표시(`xp` 없음)는 레벨업만 (ADR-0086 · ADR-0653)
        const sub = (up ? `<em class="up">${up}</em>` : '')
            + (xp != null ? `<em class="xp">${t('rep.contrib.xp', { n: xp.toLocaleString() })}</em>` : '');
        return `<div class="ct-row">
            <span class="n${down ? ' dead' : ''}"${down ? ` title="${t('rep.downed')}"` : ''}>${h ? heroFace(h) : ''}<span class="nm"><b>${h ? L(h.name) : '—'}</b>${sub}</span></span>
            ${cell('dealt', Math.round(c.dealt), sumD)}
            ${cell('taken', Math.round(c.taken), sumT)}
            <span class="v">${c.kills}</span>
            <span class="f">${fallText(marks.fall?.get(c.uid))}</span></div>`;
    }).join('');
    // 합계 — 「이 파티가 이 판에서 몇을 때렸고 몇을 맞았나」. 다음 판과 견주는 기준선이라 눈이 더하게 두지 않는다
    const total = `<div class="ct-row total">
        <span class="n"><b>${t('rep.contrib.total')}</b></span>
        <span class="d"><b>${sumD.toLocaleString()}</b></span>
        <span class="d"><b>${sumT.toLocaleString()}</b></span>
        <span class="v">${sum('kills')}</span>
        <span></span></div>`;
    // 빈자리 — 파티 정원까지 **줄만 잡는다**. 인원이 적은 런만 표가 짧아지면 상세가 런마다 흔들린다 (ADR-0086)
    const pad = `<div class="ct-row pad"><span class="n"><span class="hero-face"></span></span><span></span><span></span><span></span><span></span></div>`
        .repeat(Math.max(0, SYS.game.limitsOf(G).party - rows.length));
    return head + body + pad + total;
}

/** 영웅 줄에 붙는 표시 — 정산본에서 읽는다. 레벨업은 uid → {from, to} · 전투불능은 uid 집합 (ADR-0086) */
const marksOf = R => ({
    up: new Map((R.levelUps ?? []).map(lu => [lu.uid, lu])),
    down: new Set(R.downed ?? []),
    xp: new Map(Object.entries(R.xp ?? {})),     // 영웅별 받은 경험치 (R89)
    // 쓰러짐 — uid → 쓰러진 기록(다시 쓰러졌으면 마지막 것) · 진 런의 `fall.downs` (ADR-0623) · 클리어 · 옛 리포트는 비어 `—`
    fall: new Map((R.fall?.downs ?? []).map(f => [f.uid, f])),
});
/** 런 시각 `m:ss` — 쓰러진 순간 (리포트 쓰러짐 칸 · ADR-0623) */
const clockText = sec => { const s = Math.max(0, Math.round(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** 쓰러짐 칸 — `시각 ← 가장 많이 때린 몬스터 그 몫 %` · 기록이 없으면 `—` (§4-3 · ADR-0623) */
const fallText = f => (!f ? '—' : f.by
    ? t('rep.fall.cell', { t: clockText(f.t), who: L(monsterName(f.by)), p: f.taken ? Math.round(100 * f.dmg / f.taken) : 0 })
    : clockText(f.t));
/**
 * 남은 적 줄 — 기여 표 아래 · **모든 런이 자리를 잡는다**(클리어 · 철수 · 옛 리포트는 `—`) (§4-3 · ADR-0623).
 * 끝난 순간 서 있던 적 `이름 HP%` — 같은 몬스터 · 같은 % 는 `×n` 으로 묶는다(서 있던 순서) · 레벨 차가 있으면 `레벨 차 n → 명중 −p%`(p = `formula.hitLevelMult`)
 */
function foesLine(R) {
    const f = R.fall;
    const groups = [];
    for (const e of f?.foes ?? []) {
        const p = e.max ? Math.round(100 * e.hp / e.max) : 0;
        const g = groups.find(x => x.id === e.id && x.p === p);
        if (g) g.n += 1; else groups.push({ id: e.id, p, n: 1 });
    }
    const parts = groups.map(g => t(g.n > 1 ? 'rep.foes.many' : 'rep.foes.one', { name: L(monsterName(g.id)), p: g.p, n: g.n }));
    if (f?.gap > 0) parts.push(t('rep.gap', { n: f.gap, p: M.pctNum(1 - SYS.formula.hitLevelMult(1, 1 + f.gap)) }));
    return el('div', 'rep-foes', `<span>${t('rep.foes')}</span><b>${parts.length ? parts.join(' · ') : '—'}</b>`);
}
/** 리포트 윗줄의 경험치 = 파티가 받은 **합** — 영웅마다 다르므로(쓰러진 영웅은 그 뒤 라운드 몫이 없다) 각자 몫은 기여 표가 든다 (R89) */
const xpSum = R => Object.values(R.xp ?? {}).reduce((a, b) => a + b, 0);

/** 기여 — 끝난 원정의 집계(`report.contrib`)를 그린다. 도는 원정의 누계는 관전의 누적 데미지 판이 든다 (§4-2 · ADR-0123)
 *  집계가 아예 없는 옛 리포트(v20 이하 이관본)는 **자리만 잡고 안 그린다** — 0 을 지어내면 「못 때렸다」로 읽히고,
 *  상자를 빼면 그 런만 상세가 짧아진다 (ADR-0086) */
function contribSection(p, R) {
    const has = !!R.contrib?.length;
    p.appendChild(helpHeading('h2', has ? '' : 'void', `<span>${t('rep.contrib.h')}</span>`, 'contribution'));
    const box = el('div', `rep-ct rep-cut${has ? '' : ' void'}`);
    box.innerHTML = contribRowsHtml(R.contrib ?? [], marksOf(R));
    p.appendChild(box);
}

/* ═══ 원정 시계 — **화면이 아니라 앱이 든다** (SCREEN_DESIGN §4 · ADR-0074 · ADR-0102) ═══
   출발한 런은 어느 탭에 있든 — 브라우저 탭을 숨겨 둬도 — 계속 간다. 옛 구조는 시계를 관전 재생기가 들고 있어서 `render()` 가 재생기를
   걷으면(다른 탭으로 이동) 시각도 같이 멈췄다 — 캐릭터 탭에서 장비를 갈아입히는 동안 원정이 얼었다.
   정산은 출발 순간 끝났으므로(resolveBattle) 여기서 흐르는 것은 **연출의 시각**뿐이다 — 결과는 안 바뀐다.
   시각은 **실제로 흐른 시간 × 배속**이다 (ADR-0102) — 눈금 수로 밀면 브라우저가 숨긴 탭의 눈금을 늦출 때(1분에 한 번까지) 원정도 같이 멎는다. */
const EXP_TICK_MS = 200;      // 5fps — 백그라운드에서 미는 것은 숫자 하나(재생 시각)뿐이다. 간격은 그리는 빈도지 시각의 단위가 아니다
/* 「멈췄다」의 문턱 — 앱 시계가 이만큼 넘게 한 번도 안 불렸으면 그 사이 JS 가 통째로 멈춰 있었다(PC 절전 · 브라우저 절전 탭).
   크롬이 숨긴 탭의 눈금을 늦추는 최대 간격이 1분이라 그 두 배를 둔다 — **게임 수치가 아니라 브라우저 사정**이라 CSV 가 아니다 (ADR-0102) */
const FROZEN_GAP_MS = 2 * 60 * 1000;
let beatAt = null;            // 앱 시계가 마지막으로 불린 실제 시각 — 멈춤은 이 박동의 공백으로 잰다
let clocksOn = false;         // 부팅 꼬리(`startClocks`)를 이미 걸었나 — 출구가 여럿이라 두 번 걸리지 않게 막는다 (부채 #51)
/* 앱 시계가 부른 그리기 [2026-09-24 · SCREEN_DESIGN §4 · ADR-0338] — 관전 밖의 라운드 정산 · 런 끝 · 앱 시계가 세운 다음 런은 곧바로 안 그리고
   **다음 눈금에 한 번** 그린다(같은 눈금의 여럿은 한 번). 툴팁이 떠 있거나 누르고 있으면(카드를 끄는 중) 풀릴 때까지 미룬다 —
   곧바로 그리면 정산마다 떠 있던 툴팁이 꺼지고, 끌던 카드가 DOM 에서 빠져 고스트가 한 장 위에 남았다.
   다른 까닭(클릭 · 탭 이동)으로 그렸으면 `render()` 가 이 표시를 지운다 — 그 그리기가 이미 지금 상태를 그렸다 */
let clockRender = false;
/* 관전 화면의 보관 칸 갈아 끼우기도 같은 길이다 [ADR-0341] — 관전이 떠 있으면 전체를 다시 그리지 않고(재생기를 안 걷는다) 보관 칸만 바꾸는데,
   그것도 다음 눈금 · 손이 빈 뒤다. 곧바로 바꾸면 칸 위의 툴팁이 주인을 잃어 접혔다(4배속이면 몇 초마다) */
let bagStale = false;
let pointerHeld = false;      // 누르고 있는 중 — `startClocks` 가 창 전체에서 잰다
// 자원 미니게임이 도는 동안도 손이 바쁘다 — 미뤄 둔 그리기가 판 도중에 창을 다시 세우지 않게 (§8 · ADR-0532)
const handBusy = () => pointerHeld || !!$('#tooltip')?.classList.contains('show') || mgRun?.phase === 'play'
    || !!$('.help-search-input:focus, .acct-in:focus, .bk-cube input:focus');   // 입력 중에는 시계 갱신을 미룬다.

/** 런이 끝나는 시각 — **마지막 라운드가 계산되기 전엔 모른다**(무한대). 계산되면 결과의 `reason` 이 서고 그 끝이 곧 런의 끝이다 (R89) */
const runEnd = B => (B.result.reason != null ? B.result.durationSec : Infinity);
/** 원정 세그먼트의 관전 칸 상태 — 'none'(관전할 원정 없음) · 'live'(도는 중) · 'over'(**재생 위치가 런의 끝에 닿았다** — 결과 띠가 서는 순간) (ADR-0147).
 *  관전이 떠 있으면 위치는 재생기가 들고, `render()` 첫 줄이 `resume` 에 받아 둔 뒤 이것을 읽는다 */
const battlePhase = B => (!B ? 'none' : (B.resume?.t ?? 0) + 1e-9 >= runEnd(B) ? 'over' : 'live');

/* ═══ 원정 중 교체 [2026-09-21 · R130 · SCREEN_DESIGN §4 · ADR-0272] ═══
   바꾼 장비 · 스킬 트리는 보스전에서도 그 순간 전투에 먹는다(다음 눈금의 `game.stepRun` 첫머리).
   교체가 전술을 끄는 일은 없다 — 작전 카드는 조건이 없다(바뀌는 것은 옵션 줄의 버프 몫뿐 · ADR-1387 — ~~꺼진 전술 플래시 · 가방 툴팁 줄 · `liveRun`~~) */

/**
 * 걸음 [2026-09-14 · R89 · **2026-09-21 · R130** · SCREEN_DESIGN §4] — 원정을 진행 시각까지 계산한다(`game.stepRun`). 끝난 라운드는
 * 정산하고(이긴 라운드만 보상) 다음 라운드를 연다 · 원정 중 바꾼 장비 · 스킬 트리는 이 걸음의 첫머리에 먹는다. 한 번에 여러 라운드를 넘을 수 있다(숨긴 탭).
 * **시각을 미는 쪽 둘**(관전 재생기의 `onTime` · 앱 시계 `expTick`)이 시각을 밀기 전에 부른다 — 정산을 부르는 곳은 여기 한 곳이다
 * @returns 정산한 라운드 수
 */
function advanceBattle(B, tNow, at, speed = 1) {
    if (!B?.run || B.run.done) return 0;
    // 걸음 — 엔진을 이 시각까지만 민다. 첫머리가 그 순간의 장비 · 스킬 트리로 갈아입히므로 원정 중 교체가 **바꾼 시각에** 먹는다 (R130)
    const n = SYS.game.stepRun(G, B.run, tNow).rounds ?? 0;
    // 원정 플레이 시간 — 이 걸음에 재생 시각이 나아간 만큼을 부대별로 모은다(런의 끝에서 자른다 · 되감기는 안 나아간다) · 더하는 것은 `expTimeTick` (ADR-0514)
    const reach = Math.min(tNow, runEnd(B)), from = B.expT ?? B.resume?.t ?? 0;
    if (reach > from) { const k = B.run.preset ?? 0; expPend[k] = (expPend[k] ?? 0) + (reach - from); B.expT = reach; }
    if (n) { save(); onRoundsSettled(); }
    return n;
}

/**
 * 런이 끝난 순간 [2026-09-22 · ADR-0300 · **개정 2026-10-17 · ADR-0654**] — 박자(`pace.js`)가 `end` 에 닿은 실제 시각을 적는다.
 * 엔진이 끝난 순간이 아니다 — 엔진은 박자가 내다보는 만큼 앞서 가고, 그 사이 세움(마지막 행동의 ①)이 남아 있을 수 있다.
 * 반복의 다음 출발(`game.nextRepeat`) · 챕터보스 재등장(`noteRunEnd` · R240)이 이 값에서 센다 — 관전 재생기(`onDone`)와 앱 시계(`tickBattle`)가 같이 부른다
 */
function noteEnded(B, at) {
    if (!B?.run?.done || B.endedAt != null) return;
    B.endedAt = at;
    SYS.game.noteRunEnd(G, B.run, B.endedAt);
}

/** 그 부대의 박자 — 런 핸들이 든다(새 런 = 새 핸들 = 새 박자). 없으면 재생 위치에서 연다 */
const paceOfRun = B => (B.pace ??= paceAt(B.result.timeline, B.resume?.t ?? 0));

/** 라운드가 정산됐다 — 가방 · 골드 · 레벨 · 리포트가 바뀌었다. 관전이 떠 있으면 재생기를 걷지 않고 **골드는 곧바로 · 보관 칸은 다음 눈금에**,
 *  아니면 보던 화면을 **다음 앱 시계 눈금에** 다시 그린다 — 둘 다 조작(툴팁 · 누름) 중이면 끝날 때까지 미룬다 (ADR-0338 · ADR-0341) */
function onRoundsSettled() {
    if (document.hidden || !G || state.screen !== 'game') return;
    if (stopBattle) { refreshGold(); bagStale = true; return; }
    clockRender = true;
}

/** 자원 띠의 골드 숫자만 — 글자 하나를 바꿀 뿐 아무것도 걷지 않아 미룰 까닭이 없다 (R89 · ADR-0341) */
function refreshGold() {
    const gold = $('.resources [data-res="gold"]');
    if (gold) gold.textContent = G.resources.gold.toLocaleString();
    // 들어온 골드가 전직을 열 수 있다 — 칸 상태 줄 · 창의 [전직] · 비용 칸만 (ADR-1189)
    if (state.tab === 'library' || state.modal === 'advance') refreshAdvanceAvailability();
}

/* 원정 플레이 시간 [2026-10-05 · SCREEN_DESIGN §2 · ADR-0514] — 원정이 전투를 진행한 **게임 속 시간**이다(배속을 탄다).
   시각을 미는 두 쪽(관전 재생기 · 앱 시계)이 함께 지나는 `advanceBattle` 이 부대마다 나아간 재생 시각을 모으고, 앱 시계 눈금 끝에
   **가장 많이 나아간 부대**의 몫을 더한다 — 부대를 합치지 않는다. 일시정지 · 다음 런 대기 · 라운드 사이 섬 · 절전 공백은 재생 시각이 안 나아가 저절로 빠진다.
   **저장은 따로 안 건다** — 다른 저장(정산 · 조작)에 실려 간다. 세이브를 한 번 더 쓰면 같은 게임을 연 다른 탭이 멈춘다(`freeze` · §2-1 · ADR-0356). 마지막 저장 뒤의 몫은 버려진다 */
let expPend = {};             // 이 눈금에 부대(편성 번호)마다 나아간 재생 시각(초) — `advanceBattle` 이 모은다
function expTimeTick() {
    const sec = Math.max(0, ...Object.values(expPend));
    expPend = {};
    if (sec > 0) SYS.game.addExpTime(G, sec * 1000);
    if (!document.hidden) refreshExpTime();
}

/* 탭 할 일 점 [2026-10-16 · SCREEN_DESIGN §1 · ADR-0637] — 탭 바는 그리기 때 서고, 그 사이 상태가 바뀌면(탐험이 끝났다 · 상인이 왔다)
   앱 시계가 **점만** 갈아 끼운다 — 골드 숫자(`refreshGold`)와 같은 길이라 관전 재생기를 안 걷는다. 판정이 상태 함수 넷을 부르므로 1초에 한 번 */
const NAV_TODO_MS = 1000;
let navTodoAt = 0;
function refreshNavTodo(at) {
    if (at - navTodoAt < NAV_TODO_MS) return;
    navTodoAt = at;
    const todo = SYS.game.navTodo(G, at);
    notifications.refresh();
    mainMission.refresh();
    applyMissionGuide();   // 부분 갱신(탭 눈금)이 갈아 끼운 칸에도 · 채우면 걷는다 (ADR-1251)
    for (const b of document.querySelectorAll('.nav button[data-tab]'))
        b.classList.toggle('todo', !b.classList.contains('dim') && !!todo[b.dataset.tab]);
    refreshMobileBadges();
}

/** 상단바의 원정 플레이 시간 숫자만 — 글자가 바뀔 때만 쓴다(1초에 한 번) · 골드(`refreshGold`)와 같은 길 */
function refreshExpTime() {
    const n = $('.resources [data-exp-time]');
    if (!n) return;
    const txt = fmtExpTime(G.expMs);
    if (n.textContent !== txt) n.textContent = txt;
}

/** 관전이 떠 있을 때 아레나 아래 보관 칸만 갈아 끼운다(재생기 · 로그 · 스크롤은 그대로) — 앱 시계가 손이 빈 눈금에 부른다 (ADR-0341) */
function refreshBattleBag() {
    bagStale = false;
    if (!battleBag?.isConnected) return;
    hideTip();                        // 갈아 끼울 칸 위에 떠 있던 툴팁이 주인을 잃는다 — 손이 빈 눈금에만 오므로 대개 빈 손이다
    // 칸 안 스크롤 위치(`data-keep` — 창고 스킬북 탭 · ADR-1283)는 갈아 끼워도 남는다 — 전체 다시 그림(`render`)과 같은 규칙
    const kept = new Map([...battleBag.querySelectorAll('[data-keep]')].map(n => [n.dataset.keep, n.scrollTop]));
    const fresh = itemsPanel(bagHero());
    battleBag.replaceWith(fresh);
    battleBag = fresh;
    for (const n of fresh.querySelectorAll('[data-keep]')) if (kept.has(n.dataset.keep)) n.scrollTop = kept.get(n.dataset.keep);
}

// Background settlements must not tear down an unrelated live raid battlefield.
function renderClock() {
    const keepRaid = stopRaid && raidSession?.owner === G && raidSession.run && !raidSession.run.ended
        && state.screen === 'game' && state.tab === 'lab' && state.lab.tool === 'raid' && !state.modal && !frozen;
    if (!keepRaid) { render(); return; }
    if (document.hidden) return;
    notifications.capture(); mainMission.capture(); clockRender = false; bagStale = false;
    renderShell(); hideTip();
}

function expTick() {
    if (frozen) return;          // 다른 탭이 세이브를 썼다 — 이 탭의 원정은 더 흐르지 않는다 (SCREEN_DESIGN §2-1)
    const at = now();
    const gap = beatAt == null ? 0 : at - beatAt;
    beatAt = at;
    // 멈췄다 깨어났다 — 게임을 껐다 켠 것과 같이 본다 (ADR-0102). 재생기가 먼저 깨어나도 그쪽은 공백을 밀지 않고 여기로 미룬다
    if (gap > FROZEN_GAP_MS) { closeFrozenRun(at); return; }
    if (!G || state.screen !== 'game') return;
    // 수색 [2026-10-19 · base_expedition §2-4] — 시계가 지난 사람을 칸에 세운다(꺼져 있던 시간도 · 칸이 차면 멈춘다).
    //   누가 오면 선술집 칸 · 탭 할 일 점이 바뀌므로 다시 그린다(손이 바쁘면 다음 빈 눈금) · 연구소 정산보다 먼저 — 정산 안에서 오면 이 신호를 못 받는다
    //   대기소가 다 차 찾은 영웅을 들고 서기 시작해도(`held`) 다시 그린다 — 「찾았다!」가 바로 선다 (ADR-1201 · R508)
    //   거르기로 버리고 다시 나서도(`skipped`) 다시 그린다 — 이야기가 첫 줄부터 (R534)
    const vs = SYS.game.visitSettle(G, at);
    if (vs.arrived.length || vs.held.length || vs.skipped?.length) { save(); if (handBusy()) clockRender = true; else renderClock(); }
    // 연구소 [2026-09-27 · base_expedition §3-3 · 2026-10-21 R298 — 도박장 · 훈련] — 켜 둔 동안 눈금마다 정산한다(재료 · 골드 · 경험치).
    //   껐다 켠 첫 정산만 오프라인 상한에 걸린다 · 레벨이 오르면 화면이 바뀌므로 다시 그린다 (~~연구 끝 `done` 플래시~~ — R618 · ADR-1478)
    const lab = SYS.game.labSettle(G, at);
    // 도서관 줄 조각(R546)도 다시 그린다 — 도서관 제작 · 창고 스킬북 탭의 조각 수가 그 자리에서 바뀐다 (한 시간에 한 번꼴)
    // 대장간 줄도 — 담금질이 붙으면 그 장비의 강화 칸 · 툴팁이 바뀐다 (R612 — 정산 결과 `forge = {tempers}` · ~~`items` · `potions`~~ R574 — 옛 조건이 눈금마다 TypeError 를 냈다)
    // 칸 레벨이 오르거나(`seatUps` — 칸 배지 · 칸 레벨 줄 · 효과 값) 의뢰 레벨이 올라 게시판을 다시 굴렸어도(`rerolled`) 다시 그린다 (R626 · ADR-1500)
    if (lab.xp.length || Object.keys(lab.books ?? {}).length || lab.shards || lab.forge?.tempers?.length || lab.seatUps?.length || lab.rerolled) { save(); if (handBusy()) clockRender = true; else renderClock(); }
    else if (lab.gold || Object.keys(lab.gained).length) save();
    if (lab.gold) refreshGold();      // 도박장 골드 — 자원 띠의 숫자만 곧바로 (원정 골드와 같은 길 · R89)
    // 전직 — 끝난 것을 확정한다 (2026-09-28 · R16 · SCREEN_DESIGN §16). 끝나면 카드 · 띠가 바뀌므로 다시 그린다
    if (SYS.game.advanceSettle(G, at).done.length) { save(); renderClock(); }
    else if (state.tab === 'library' && !document.hidden) refreshAdvanceBars(at);
    if (state.tab === 'resource' && !document.hidden) refreshDispatchBars(at);
    // 상점 탭 — 상인이 오고 가는 순간을 화면이 따라간다 (SCREEN_DESIGN §8-3 · ADR-0223)
    if (state.tab === 'shop' && !document.hidden) shopTick(at);
    // 선술집 탭 — 무료까지 남은 시간 글자만 갈고, 무료가 열리는 순간 다시 그린다 (SCREEN_DESIGN §8-1 · 2026-09-30)
    if (state.tab === 'tavern' && !document.hidden) tavernTick(at);
    // 탐험 판 — 판이 있는 편성마다 이 시각까지 민다(이동 · 이벤트 · 전투 — 숨긴 탭도 · 안 보는 판도) (SCREEN_DESIGN §8-4 · R590 · ADR-1401)
    exploreClock(at);
    // 탐험 탭 — 진행 테두리 · 남은 시간 글자만 갈고, 판의 모양이 바뀌는 순간 다시 그린다 (SCREEN_DESIGN §8-4)
    if (state.tab === 'explore' && !document.hidden) exploreTick(at);
    // 원정 탭 — 출정 창 적 구성의 무덤 명패: 남은 시간 글자만 갈고 보스가 돌아오는 순간 다시 그린다 (SCREEN_DESIGN §4-1 · ADR-0590)
    if (state.tab === 'expedition' && !document.hidden) respawnTick(at);
    // 탭 할 일 점 — 다른 탭에서 탐험이 끝나거나 상인이 온 순간을 탭 바가 따라간다 (SCREEN_DESIGN §1 · ADR-0637)
    if (!document.hidden) refreshNavTodo(at);
    /* **부대마다 민다** [2026-09-24 · ADR-0316] — 보는 부대는 관전이 떠 있으면 **재생기가 시계다**(애니메이션이 그 눈금 위에 산다 ·
       브라우저 탭이 숨으면 재생기를 걷으므로(`onVisibility`) 숨긴 탭의 시계는 언제나 이쪽이다) — 그 하나만 건너뛰고,
       안 보는 부대는 여기서 배속 1 로 실제 흐른 시간만큼 간다. 목록을 먼저 뜬다 — `tickBattle` 이 반복으로 핸들을 갈아 끼운다 */
    for (const H of Object.values(state.battles)) {
        if (H === state.battle && stopBattle) continue;
        tickBattle(H, at);
    }
    expTimeTick();               // 원정 플레이 시간 — 이 눈금까지 나아간 몫(관전 재생기가 민 것 포함)을 더한다 (ADR-0514)
    // 앱 시계가 미뤄 둔 그리기 — 손이 빈 첫 눈금에 한 번 (SCREEN_DESIGN §4 · ADR-0338) · 관전 화면이면 보관 칸만 (ADR-0341)
    if ((clockRender || bagStale) && !document.hidden && !handBusy()) {
        if (clockRender) renderClock();
        else if (stopBattle) refreshBattleBag();
        else bagStale = false;        // 관전이 걷혔다 — 다음 그리기가 보관 칸을 새로 세운다
    }
}

/**
 * 한 부대를 이 시각까지 민다 [2026-09-24 · ADR-0316 — `expTick` 의 옛 본문] — 한 눈금에 런이 끝나면 **남은 시간을 다음 런으로 넘긴다**
 * (숨긴 탭은 1분에 한 번 깨므로 안 넘기면 런마다 그만큼 샌다). 다음 런은 앞 런이 끝난 순간에 출발한 것으로 친다(`runBattle` 의 `at`)
 */
function tickBattle(H, at) {
    const watching = H === state.battle;   // 보는 부대의 다음 런만 관전 핸들을 이어 간다 — 화면은 둘 다 안 뺏는다 (ADR-0316 · ADR-0431)
    for (;;) {
        const B = H;
        if (!B) return;
        const r = B.resume ?? { t: 0, speed: 1, running: true, tab: 'log' };
        // 유저가 세워 둔 것 — 시계를 멈추는 것은 이것 하나다. 세워 둔 동안에도 박자는 민다(다시 틀 때 그 시간이 한꺼번에 흐르지 않게)
        if (r.running === false) { B.resume = { ...r, wall: at }; return; }
        const p = paceOfRun(B);
        if (p.done && !r.auto) return;   // 끝난 런. `auto` = 결과 띠가 다음 런을 세던 도중에 걷혔다 — 이어서 세운다
        const speed = r.speed ?? 1;
        if (!p.done) {
            // 박자로 민다 — 관전 재생기와 **같은 걸음**이라 세움(라운드 숨 · Focus 의 행동 세움)이 여기서도 먹는다 [2026-10-17 사용자 지시 · ADR-0654].
            //   내다보는 시각까지 엔진을 먼저 민다 — 끝난 라운드를 정산하고 다음 라운드를 붙인다 · 한 눈금에 여러 라운드를 넘을 수 있다(숨긴 탭은 1분에 한 번 깬다 · R89)
            const left = paceStep(p, B.result.timeline, Math.max(0, at - (r.wall ?? at)), paceOf(speed), s => advanceBattle(B, s, at, speed));
            B.resume = { ...r, t: p.t, wall: at, auto: false };
            if (!p.done) return;
            noteEnded(B, at - left);   // 끝난 순간 = 이 눈금에서 박자가 쓰고 남긴 시간만큼 앞
        } else B.resume = { ...r, wall: at, auto: false };
        // 끝 — 다음 런은 `game.nextRepeat` 가 정한 칸 · 시각(끝난 순간 + [balance.csv:repeat_restart_sec])에 나간다 — 멈춘 부대(철수 · 끊김)만 null 이다 (v39 · ADR-0430).
        //   관전 결과 띠의 세기와 **같은 답**이다 — 어느 탭에서 끝났든 같은 시각이다 (ADR-0300)
        const nx = SYS.game.nextRepeat(G, B.endedAt ?? at, B.run?.preset ?? G.preset);
        if (nx) {
            // 그 시각 전이면 끝난 런을 붙든 채 기다린다 — `auto` 가 다음 눈금에 이 자리로 다시 데려온다. 기다리는 동안 멈춤이 오면 `closeFrozenRun` 이 반복만 끈다
            if (at < nx.at) { B.resume = { ...B.resume, auto: true }; return; }
            runBattle(nx.stageId, { at: nx.at, resume: { ...r, t: 0, wall: nx.at, auto: false }, preset: nx.preset, focus: watching, defer: true, from: B.run, diff: nx.difficulty });   // 처음 나간 편성 그대로 · 진 런의 재도전은 고친 편성 (2026-09-29 · 2026-10-24)
            // 관전이 섰으면 재생기가 시계다 · 출발이 거절됐으면 멈춘다. 새 런은 라운드마다 시각을 먹으므로(한 틱 이상) 이어 돌아도 끝없이 돌지 않는다 (R89)
            if (watching && stopBattle) return;
            const next = state.battles[nx.preset];
            if (!next || next === B) return;      // 출발이 거절됐다 — 핸들이 안 바뀐다
            H = next;                             // 이 부대의 새 런으로 이어 민다 (ADR-0316)
            continue;
        }
        save();
        // 보고 있던 화면을 뺏지 않는다 — 끝나도 원정 세그먼트는 **안 바뀐다** [2026-09-15 사용자 지시 · ADR-0140].
        //   관전을 보다 떠났으면 원정 탭으로 돌아올 때 결과 띠가 선 그 관전이, 편성을 열어 뒀으면 편성이 서 있다. 리포트는 띠의 [리포트 보기]로 간다
        clockRender = true;     // 그리는 것은 다음 눈금 · 조작이 끝난 뒤다 (ADR-0338)
        return;
    }
}

/**
 * 멈췄다 깨어났다 — 앱 시계가 `FROZEN_GAP_MS` 넘게 안 불렸다. 그 사이 JS 가 통째로 멈춰 있었다(PC 절전 · 브라우저 절전 탭).
 * **게임을 껐다 켠 것과 같이 본다** [2026-09-11 사용자 승인 · ADR-0102] — 진행 중이던 원정은 **끊고**(진행 중 라운드를 버린다 · R89) 반복을 끈다
 * (`closeRun` · 재접속 알림). 공백을 따라잡아 런을 몰아 돌리지 않는다. 진행 중인 런이 없으면 할 일이 없다
 */
function closeFrozenRun(at) {
    if (!G || state.screen !== 'game') return;
    // 탐험 판 — 원정을 끊기(`closeRun`) 전에 하던 판을 화면 없이 끝까지 계산해 결과만 준다 · 탐험 전투 핸들은 걷는다(하던 전투는 처음부터 다시 계산됐다 · R590 D17)
    //   원정 부대가 없어도 돈다 — 아래 이른 돌아가기보다 먼저다
    //   결과는 바로 계산하되 끝 시각은 유지한다 — 끝 시각이 남은 판은 기다림으로 남아 편성이 탐험 중이다(11-26 「끝 시각 유지」 · 앱 시계의 `exploreAdvance` 가 그 시각에 끝낸다)
    if (G.exploreRuns?.some(Boolean)) {
        const exEnded = SYS.game.exploreFinish(G, at);
        stopExploreWatch();
        state.exBattles = {};
        save();
        exEndedFlash(exEnded);
        // 보던 판이 끝났으면 결과 카드 — 앱 시계가 끝낸 판과 같다(`exAfterEnded` · ADR-1404)
        const seen = exEnded.find(r => r.preset === state.exWatch && r.outcome !== 'recalled');
        if (seen && state.tab === 'explore') { state.exWatch = null; exResultOpen(seen.preset, false); }
        if (state.tab === 'explore') render();
    }
    const all = Object.values(state.battles);
    if (!all.length) return;
    const mounted = !!stopBattle;
    // 관전이 떠 있었으면 그 자리가 곧 멈춘 자리다 — 받아 두는 것은 **보던 부대** 하나다
    if (mounted) { const pos = stopBattle(); if (state.battle) state.battle.resume = pos; stopBattle = null; }
    // 이미 다 끝난 판 — 걷은 관전만 다시 세운다 (끝난 런이 다음 런을 세던 중(`auto`)이면 아래에서 반복만 끈다)
    if (all.every(H => H.run.done && !(H.resume?.auto))) { if (mounted) render(); return; }
    // 진행 중이던 원정은 **끊는다** [개정 2026-09-14 · R89] — 멈춘 공백을 따라잡아 마무리하지 않는다(진행 중 라운드는 버린다).
    //   **도는 부대를 전부** 끊는다(`closeRun`) — 핸들도 부대마다 정리한다 (2026-09-24 · ADR-0316)
    SYS.game.closeRun(G, at);
    for (const [no, H] of Object.entries(state.battles)) {
        if (H.run.done) {
            H.resume = { ...(H.resume ?? { t: 0, speed: 1 }), t: H.result.durationSec, wall: at, auto: false };
            // 박자도 끝에 세운다 — 마지막 세움에 서 있던 런이 깨어난 뒤 남은 세움을 마저 돌지 않게 (ADR-0654)
            H.pace = { ...paceAt(H.result.timeline, H.result.durationSec), i: H.result.timeline.length, done: true };
            noteEnded(H, at);
        }
        else {
            delete state.battles[no];                              // 버린 라운드는 다시 볼 것이 없다
            if (H === state.battle) state.battle = null;
        }
        if (samePlace(runSlot(H.run?.preset)?.stageId, state.expStage)) state.expRepeat = false;   // 출정 창의 반복 버튼과 어긋나지 않게 — 스위치는 장소에 딸린다 (ADR-0432)
    }
    save();
    // 관전을 보고 있었으면 재접속처럼 **스테이지 목록**으로 — 보던 런이 걷혔다. 다른 화면은 뺏지 않는다
    if (state.exp === 'battle') state.exp = 'idle';
    render();
}

/* 브라우저 탭을 숨기고 돌아올 때 (SCREEN_DESIGN §4 · ADR-0102) — 숨으면 관전 재생기를 걷어 앱 시계에 넘기고, 돌아오면 시계를 먼저
   따라잡힌 뒤 한 번 그린다. 따라잡은 뒤에 그려야 관전이 그 시각까지 **조용히** 되감아 선다 — 먼저 그리면 첫 눈금이 밀린 사건을 팝업째 쏟는다 */
function onVisibility() {
    if (document.hidden) {
        if (stopBattle) { const pos = stopBattle(); if (state.battle) state.battle.resume = pos; stopBattle = null; }
        stopExploreWatch();   // 탐험 판 관전도 걷어 앱 시계에 넘긴다 (ADR-1401)
        if (now() - track.at >= TRACK_HIDE_MS) trackPush();   // 숨길 때 올린다 — 이대로 닫힐 수도 있다 · 마지막으로 올린 뒤 간격이 지났을 때만 (SCREEN_DESIGN §2-1 · R579)
        return;
    }
    expTick();
    render();
}

/** 상세 — 고른 런 하나를 편다 */
function reportDetail(R) {
    const stage = D.stages[R.stageId];
    const v = verdictOf(R);
    // 깬 라운드 수는 정산이 실어 보낸다 — 옛 리포트(v4 이전)에는 없어서 그때만 짐작한다
    const roundsDone = R.roundsCleared ?? (R.won ? R.rounds.length : Math.max(0, R.rounds.length - 1));
    // 빗나감 — 파티 기준. 옛 리포트(v2 이관본)에는 strikes 가 없다
    const ms = R.strikes?.party;
    // 0 이어도 숫자를 찍는다 — 칸이 비면 "안 재고 있다"로 읽힌다 (SCREEN_DESIGN §4-3). "없음"은 strikes 가 아예 없는 옛 리포트뿐
    const missText = ms
        ? t('rep.missN', { m: ms.miss, n: ms.n, p: ms.n ? Math.round(100 * ms.miss / ms.n) : 0 })
        : t('rep.none');

    const p = el('div', 'panel rep-detail');
    p.dataset.keep = 'rep-detail';      // 박스 끝까지 서고 넘치면 상세 안에서 스크롤한다 (ADR-0097)
    p.innerHTML = `
        <div class="report-head">
            <span class="verdict ${v.cls}">${v.text}</span>
            <span>${diffTag(R.difficulty)}${stage ? stageTitle(stage) : R.stageId}</span>
            <span class="muted">${fmtDuration(R.durationSec * 1000)}${R.won || R.reason == null ? '' : ` · ${t(`rep.reason.${R.reason}`)}`}</span>
        </div>
        <div class="gain-row rep-cut">
            <div><span>${t('res.gold')}</span>${R.gold.toLocaleString()}</div>
            <div><span>${t('rep.xp')}</span>${xpSum(R).toLocaleString()}</div>
            <div><span>${t('rep.rounds')}</span>${t('rep.roundsCleared', { n: roundsDone, total: stage ? SYS.battle.stageRounds(stage).length : R.rounds.length })}</div>
            <div><span>${t('rep.downed')}</span>${R.downed.length ? `<span class="down">${t('rep.downedN', { n: R.downed.length })}</span>` : t('rep.none')}</div>
            <div><span>${t('rep.miss')}</span>${missText}</div>
            ${R.shrine ? `<div><span>${t('rep.shrine')}</span>${shrineChip(R.shrine)}</div>` : ''}
        </div>`;

    dropSection(p, R);
    // 기여 — 레벨업 · 전투불능도 **이 표의 영웅 줄**이 든다 (ADR-0086). 상세 아래에 따로 서던 줄과 상자는
    //   런마다 상세 높이를 흔들었다. 레벨업은 **레벨만** 적는다(ADR-0073 — 오른 능력치는 체감이 없어 보상으로 읽히면 안 된다)
    contribSection(p, R);
    p.appendChild(foesLine(R));   // 남은 적 — 진 런의 「왜 졌나」 · 모든 런이 자리를 잡는다 (§4-3 · ADR-0623)
    // ~~도감 카드 줄~~ 은 2026-09-21 삭제 — 도감 카드를 걷었다(레벨은 처치 수 · monster_design §8 · SCREEN_DESIGN §4-3)
    // 버튼은 없다 — 리포트는 확인용이다 (ADR-0210). 다시 보내기는 출정 창 · 결과 띠, 반복은 출정 창이 든다
    return p;
}

function renderExpReport(main) {
    // 부대마다 탭 — 그 부대의 런만 (§4-3 · ADR-0622)
    const no = repNo();
    const list = doneReports().filter(R => repPresetOf(R) === no);
    // 고른 줄 — `null` 이면 맨 위를 따라간다. 옛 줄을 골라 뒀으면 끝난 원정이 위에 들어와도 그 줄에 남는다(보던 것을 뺏지 않는다 · ADR-0123).
    //   그 줄이 상한에 밀려 나갔거나 세이브를 다시 불러와 없어졌으면 맨 위로
    const idx = Math.max(0, list.indexOf(state.repSel));
    const R = list[idx];
    const cols = el('div', 'cols c-side page');
    cols.appendChild(runListPanel(list, idx, no));
    // 런이 없는 부대는 상세가 빈 칸이다 — 자리는 그대로 잡는다
    cols.appendChild(R ? reportDetail(R) : el('div', 'panel rep-detail'));
    main.appendChild(cols);
}
/* ═══════════ 프롤로그 (SCREEN_DESIGN §3-1) ═══════════
   새 게임 한 번에 한 바퀴 — 씬 1~3 → 시작 파티 고르기 → (암전) → 씬 4~5 → 원정 탭 (ADR-1389).
   이 화면은 SYS 를 부르지 않는다 — 상태는 state.proScene 하나뿐이고 세이브에 안 들어간다.
   본문 줄바꿈은 문자열이 들고 CSS(.pro-body { white-space: pre-line })가 편다. */

const PRO_SCENES = ['s1', 's2', 's3', 's4', 's5'];
/** **Chapter 1 이 열리는 씬** (0부터 · 지금은 씬 4 「마을」) — 여기서부터 맨 윗줄이 챕터 이름이고 쪽 번호를 새로 센다.
 *  **시작 파티 고르기가 이 씬 앞에 선다** — 앞 씬의 [다음] · 건너뛰기는 고르기로 간다.
 *  이 값 하나가 프롤로그와 챕터의 경계다 — 옮기면 제목 줄 · 진행 표시 · 고르기 자리가 같이 따라온다 (§3-1 · ADR-1389) */
const PRO_CHAPTER_AT = 3;
/** **Chapter 1 씬(씬 4~5)을 게임에서 세우나** — 꺼 두면 고르기를 확정한 암전에서 곧장 원정 탭이 떠오른다(`startGame`).
 *  지우지 않고 끈 것이다 — 글 · 그림 · 그리기는 그대로이고 `?dev=prologue&s=4` 로는 선다 (§3-1 · ADR-1495 「일단」 2026-12-01) */
const PRO_CHAPTER_ON = false;
/** 암전이 꺼지는 시간 — `style.css` 의 `pro-out` 과 **같은 값이어야 한다** (여기가 끝나야 다음 판을 그린다) */
const PRO_FADE_MS = 450;

/** 프롤로그를 닫고 게임으로 — Chapter 1 씬의 건너뛰기와 마지막 씬이 같은 문을 쓴다 */
const toGame = () => { state.screen = 'game'; mmAutoTutorial(); };   // 들어서자마자 첫 줄 길 안내 (ADR-1462) · ~~첫 원정 안내 동안 관전에 묶는 판~~ (ADR-1498 — 걷었다)
/** 프롤로그 씬 1~3 에서 시작 파티 고르기로 — 씬 3 의 [다음]과 건너뛰기가 같은 문을 쓴다 (ADR-1389) */
const toStart = () => { state.screen = 'start'; };
/**
 * 프롤로그의 넘김 — **모두 암전을 지난다** (§3-1 · ADR-1396): 지금 판이 어둠에 묻힌 끝에 `go` 가 다음 자리를 정하고,
 * 새로 선 판(다음 씬 · 고르기 · 원정 탭)이 어둠에서 떠오른다(`render()` 의 `proFade`). 다음 · 뒤로 · 건너뛰기 · 시작 모두 이 길이다.
 * 어둠이 걷히기 전에 프롤로그를 떠났으면 아무것도 하지 않는다.
 */
function proGo(go) {
    fadeOutThen($('.main'), () => {
        if (state.screen !== 'prologue') return;
        go();
        state.proFade = true;
        render();
    });
}

/**
 * 확정한 시작 파티 고르기를 어둠에 묻고 챕터를 연다 (§3-1 · ADR-1389) — 판(제목 · 뒤로가기 · 카드 판)이 꺼진 끝에
 * 게임을 만들어 세이브를 쓰고(`startGame`) 씬 4 가 그 어둠에서 떠오른다. 암전 동안 버튼은 안 눌린다(CSS `.pro-out`).
 * 어둠이 걷히기 전에 고르기를 떠났으면 아무것도 하지 않는다 — 늦게 오는 타이머가 다른 화면을 뺏지 않는다.
 */
function fadeToChapter(main) {
    fadeOutThen(main, () => { if (state.screen === 'start') startGame({ prologue: true }); });
}
/** 메인의 판 전부를 어둠에 묻고(CSS `.main > .pro-out`) 그 끝에 `then` — 새 게임의 시작 · 프롤로그의 넘김 · 고르기 → 씬 4 가 같은 손을 쓴다 (§3-1 · ADR-1393 · ADR-1396).
 *  이미 어두워지는 중이면 아무것도 안 한다 — 키보드로 두 번 눌러도 넘김이 겹치지 않는다(마우스는 CSS 가 막는다) */
function fadeOutThen(main, then) {
    if (main.querySelector(':scope > .pro-out')) return;
    // 떠오른 판은 `pro-in` 을 들고 있다 — 그대로 두면 CSS 에서 뒤에 선 `pro-in` 규칙이 `animation` 을 가져가 어두워지기가 안 돌았다
    //   (0.45초 멈춘 뒤 한 번에 검게 끊겨 「렉걸리는 것처럼」 보였다 · 2026-11-26). 떠오르는 도중이면 지금 투명도에서 어두워진다
    for (const n of main.children) {
        if (n.classList.contains('pro-in')) { n.style.opacity = getComputedStyle(n).opacity; n.classList.remove('pro-in'); }
        n.classList.add('pro-out');
    }
    setTimeout(then, PRO_FADE_MS);
}

function renderPrologue(main) {
    const i = Math.min(Math.max(state.proScene, 0), PRO_SCENES.length - 1);
    const key = PRO_SCENES[i];
    const last = i === PRO_SCENES.length - 1;
    const chapter = i >= PRO_CHAPTER_AT;        // Chapter 1 에 속한 씬인가 — 맨 윗줄 · 쪽 번호 · 건너뛰기 · 다음 끝이 이것 하나로 갈린다

    // 장면 그림 — 메인 전면에 깔리고 글 칸은 그 위에 선다 · 씬마다 한 장 (§3-1 · ADR-1393)
    const art = el('div', 'pro-art');
    art.style.backgroundImage = `url('${M.prologueArt(i + 1)}')`;
    main.appendChild(art);
    // 글이 위에 붙으면 아래가 빈다 — 다섯 씬 모두 제목 + 본문(+ 인용)을 맨 윗줄과 쪽 번호 사이 가운데에 둔다(CSS `.pro-h` 위 여백 auto · §3-1 · ADR-1418 · ADR-1492)
    const wrap = el('div', 'pro-wrap');
    // 암전에서 떠오르기는 `render()` 가 메인의 판 전부에 건다 — 그림과 글이 같이 떠오른다(새로고침 · `?dev=prologue&s=n` 은 그냥 선다)
    // 맨 윗줄이 **지금 어디인지**를 든다 — 프롤로그 씬은 제목, 챕터 씬은 챕터 이름이다.
    //   인용은 마지막 씬에만 선다 — 본문과 층이 다르다 (§3-1)
    wrap.innerHTML = `
        <div class="pro-top">${t(chapter ? 'pro.end' : 'pro.title')}</div>
        <h1 class="pro-h">${t(`pro.${key}.h`)}</h1>
        <div class="pro-body">${t(`pro.${key}.b`).split('\n\n').map(p => `<p>${p}</p>`).join('')}</div>
        ${last ? `<div class="pro-q">${t('pro.s5.q')}</div>` : ''}`;

    // 버튼 셋 — 뒤로 · 건너뛰기 · 다음, **크기가 같다** [2026-09-24 사용자 지시]. **묶음마다 첫 씬**(씬 1 · 씬 4)의 뒤로는 자리를 지키고
    //   흐리게 선다(버튼이 안 밀린다) — 씬 4 에서 고르기로 돌아가지 않는다: 게임이 이미 만들어졌다 (ADR-1389)
    const actions = el('div', 'pro-actions');
    const back = el('button', 'btn lg', t('pro.back'));
    back.disabled = i === 0 || i === PRO_CHAPTER_AT;
    // 넘김은 모두 암전을 지난다 — 뒤로 · 건너뛰기 · 다음 · 시작 (`proGo` · ADR-1396)
    back.onclick = () => proGo(() => { state.proScene = i - 1; });
    // 건너뛰기 — 씬 1~3 은 시작 파티 고르기로 · 씬 4~5 는 원정 탭으로 (ADR-1389)
    const skip = el('button', 'btn lg', t('pro.skip'));
    skip.onclick = () => proGo(chapter ? toGame : toStart);
    const next = el('button', 'btn lg primary', t(last ? 'pro.begin' : 'pro.next'));
    // 씬 3 의 [다음]은 고르기로 · 마지막 씬의 [시작]은 원정 탭으로
    next.onclick = () => proGo(last ? toGame : i + 1 === PRO_CHAPTER_AT ? toStart : () => { state.proScene = i + 1; });
    actions.appendChild(back);
    actions.appendChild(skip);
    actions.appendChild(next);
    // 쪽 번호는 **제 묶음 안에서** 센다 [2026-09-24 사용자 지시] — 프롤로그 1~3 / 3 · Chapter 1 은 1~2 / 2
    const [n, m] = chapter ? [i - PRO_CHAPTER_AT + 1, PRO_SCENES.length - PRO_CHAPTER_AT] : [i + 1, PRO_CHAPTER_AT];
    wrap.appendChild(el('div', 'pro-step muted', t('pro.step', { n, m })));
    wrap.appendChild(actions);
    main.appendChild(wrap);
}

/* ═══════════ 공통: 영웅 띠 (캐릭터 · 스킬 · 선술집 상단) ═══════════
   초상화가 주인공 — 그 아래 이름과 "지금 뭘 하는가"만 적는다. 직업·레벨·죄종은 마우스를 올리면 나온다(캐릭터 탭 띠는 안 뜬다 · ADR-0116).
   세 탭이 같은 띠를 쓰므로 어느 탭에서든 로스터가 같은 자리, 같은 순서로 보인다. */

/**
 * 영웅이 지금 하는 일 — **원정 중 / 대기** 둘 [개정 2026-09-08 사용자 지시 · SCREEN_DESIGN §5].
 * 「원정 중」은 **지금 싸우는 영웅**이다 — 도는 원정이 나갈 때의 인원(`game.runParty`) · 파티에 편성만 해 둔 상태는 대기다.
 * 원정 중에도 편성을 바꾸므로(R92) 편성이 아니라 원정을 읽는다 — 파티에서 뺀 영웅도 그 원정이 끝날 때까지 원정 중이다.
 * 어느 탭 · 어느 원정 화면(편성 · 관전 · 리포트)에서든 같은 답이다.
 * 파견은 미구현이라 아직 대기로 뭉뚱그린다. ~~출정 아웃~~ 은 2026-09-08 폐기(아웃이 런을 넘지 않는다).
 */
function heroDoing(h) {
    // 판정은 `game.heroBusy` 하나다 — 편성 · 해고 · 출발이 막는 판정과 같은 답이다 (2026-09-22 · ~~수색~~ 2026-10-19 삭제)
    const busy = SYS.game.heroBusy(G, h.uid);
    if (busy === 'advance') return { cls: 'exp', text: t('hs.doing.advance') };   // 도서관에서 전직하는 중 (2026-09-28 · R16 · 도서관 2026-10-09)
    if (busy === 'explore') return { cls: 'exp', text: t('hs.doing.explore') };   // 탐험 나감 — 받을 때까지 (2026-10-09 · SCREEN_DESIGN §8-4)
    // ~~자원 자리 「채광 2」~~ — 2026-10-18 연구소에 영웅이 안 앉는다 (ADR-0665)
    return busy === 'run' ? { cls: 'exp', text: t('hs.doing.expedition') } : { cls: 'idle', text: t('hs.doing.idle') };
}

/**
 * 영웅 카드 위칸 왼쪽 — **속한 파티** [2026-10-27 사용자 지시 · SCREEN_DESIGN §5 · ADR-0907 — 연구소 밖 모든 카드의 기본 2026-10-30 · ADR-0956].
 * 나가 있는 부대가 먼저(`runOf` — 원정 도중 편성에서 뺀 영웅은 그 원정이 끝날 때까지 그 부대다) · 아니면 든 편성(한 영웅은 한 편성에만).
 * 색은 「지금 하는 일」과 같다 — 나가 있으면 주황 · 마을이면 회색. 어느 파티에도 없으면 「지금 하는 일」 그대로
 */
function partyDoing(h) {
    // **지금 든 편성이 먼저** [2026-11-14 사용자 지시 「Party2 에 속해 있으면 Party2 로」 · SCREEN_DESIGN §5 · ADR-1137 — ~~나가 있는 부대 먼저~~ ADR-0907] —
    //   원정 도중 다른 편성으로 옮긴 영웅은 옛 부대 런에 남아 있어도 새 편성 이름이다 · 어느 편성에도 없을 때만 아직 싸우는 부대(`runOf`) ·
    //   색(하는 중 = 주황)은 그대로 `heroBusy` 가 정한다
    const no = (G.presets.findIndex(p => p.party.includes(h.uid)) + 1 || null) ?? SYS.game.runOf(G, h.uid);
    if (!no) return heroDoing(h);
    return { cls: SYS.game.heroBusy(G, h.uid) ? 'exp' : 'idle', text: t('pt.preset', { n: M.roman(no) }) };
}

/**
 * 편성 탭(띠 카드 · 진형 칸) 영웅 툴팁의 첫 장 — **스위치 하나** [2026-09-24 사용자 지시 · ADR-0318].
 * `false` = 관전 · 출정 창과 같은 카드(착용 장비 첫 장 · Alt 세부 옵션 — ADR-0171) ·
 * `true` = 기본 옵션 첫 장(능력치 막대 + 액티브 스킬 그림) · Alt 동안 옆에 장비 + 세부 옵션(ADR-0287).
 * 끄고 켜는 것은 이 한 줄이다 — 기본 옵션 카드(`tip.js:statsFirstCard`)와 그 CSS(`.stats-first`)는 지우지 않고 둔다
 */
const PARTY_TIP_STATS = false;
const partyTipOpts = h => (PARTY_TIP_STATS ? { statsFirst: true, skills: activeCells(h) } : {});

/**
 * 영웅 카드의 얼굴 — **위칸**(왼쪽 속한 파티 · 오른쪽 이름) + 초상 + 오른쪽 아래 **레벨** + (리더면) 왼쪽 아래 **리더** (SCREEN_DESIGN §5).
 * 같은 크기의 같은 영웅은 어디서나 같은 얼굴이다 — 캐릭터 · 편성 탭 띠(`heroStrip`) · 진형 보드 칸(`formBox` · ADR-0280) ·
 * 출정 창 초상(`presetPick` · ADR-0317)이 이 한 벌을 쓴다. 자리 규칙(위칸 한 줄 · 레벨 오른쪽 아래 · 리더 왼쪽 아래)은 CSS 조각이 든다(ADR-0197 · ADR-0278)
 */
function heroCardHtml(h, { leader = false, doing = partyDoing(h) } = {}) {
    // `doing` — 위칸 왼쪽을 그 탭의 말로 갈아 끼운다(연구소 띠 = 앉은 칸 이름 · ADR-0677 · ADR-1456) · 안 주면 속한 파티(ADR-0956)
    return `<div class="hs-band"><span class="hs-doing ${doing.cls}">${doing.text}</span><b class="hs-name">${L(h.name)}</b></div>`
        + heroFace(h)
        + `<span class="hs-lv">${t('ch.lv', { n: h.level })}</span>`
        + (leader ? `<span class="hs-leader">${t('exp.leader')}</span>` : '');
}

/**
 * 영웅 띠 패널 — 편성 · 캐릭터 · 상점 공통 (SCREEN_DESIGN §5). onPick(hero) 가 카드 클릭.
 * **파란 겉 테두리는 띠마다 뜻이 다르다** [개정 2026-09-09 사용자 지시 · SCREEN_DESIGN §5]:
 *   편성 띠(`partyMode`)에서는 **파티에 든 영웅**(`party`) · 그 밖의 띠에서는 **지금 클릭한 영웅**(`on`).
 *   한 띠에 한 뜻만 선다 — 편성에서는 클릭이 곧 편성이라 「본 영웅」 표시가 설 자리가 없고,
 *   09-08 판은 그 자리에 `heroUid` 를 그려서 **눌러도 아무 변화가 없는 화면**이 돼 있었다.
 * 카드 = 초상(카드 전체) + 위칸(왼쪽 지금 하는 일 · 오른쪽 이름) — SCREEN_DESIGN §5 (2026-08-27)
 * 올려놓으면 기본 옵션 + 장비 툴팁(원정과 같은 카드), Alt 동안 세부 옵션 (ui/tip.js heroTipCard · ADR-0498) — `tip: false` 면 안 뜬다(캐릭터 탭 · 2026-09-15 · ADR-0116)
 * leaderUid — 편성 화면만 준다. 파티 첫 슬롯 = 리더 (옛 파티 행의 리더 표시를 띠가 이어받았다)
 * flat — 편성 패널처럼 이미 패널 안에 들어갈 때. 패널 껍데기(테두리·배경·여백)를 벗는다
 * reorder — 카드를 끌어 카드 사이 틈에 놓으면 그 영웅이 그리로 들어간다 · 사이는 한 칸씩 밀리고 당겨진다 (캐릭터 탭 · 2026-10-09 · ADR-0571)
 */
function heroStrip(onPick, { leaderUid = null, flat = false, partyMode = false, dismissable = false, deployed = false, tip = true, reorder = false, view = false, doing = null, lab = false } = {}) {
    // `lab` — 연구소 띠 [2026-11-30 사용자 「드래그해서 위에 영웅을 각 칸에 넣는 방식으로 … 반투명처리되도록」 · ADR-1456] —
    //   카드를 아래 칸으로 끈다(`bindLabDrag`) · 칸에 앉은 영웅은 **반투명**(`seated` — 편성 띠의 「진형 보드에 내려가 있다」와 같은 값) ·
    //   패널(`lab-strip`)이 칸 얼굴을 놓으면 빼는 곳이다. 클릭 · 고른 표시는 없다(`view` 와 같이 준다)
    const p = el('div', `${flat ? 'hs-panel flat' : 'panel hs-panel'}${lab ? ' lab-strip' : ''}`);
    // `doing(h)` — 카드 위칸 왼쪽을 그 탭의 말로(연구소 띠 = 등록한 줄 · ADR-0677) · 안 주면 「지금 하는 일」(`heroBusy`)
    // `view` — **보기 전용** 띠(자원 탭 · ADR-0369). 카드는 「지금 하는 일」만 보여 주고 클릭도 고른 표시도 없다 —
    //   누른 뒤 일어날 일(배치)이 아직 없다. 배치가 서면 그때 클릭을 붙인다
    // partyMode — 클릭이 파티 넣고 빼기인 띠(편성). ~~출정 아웃인 카드는 안 눌리는 티를 낸다~~ 는 2026-09-08 폐기(못 넣는 영웅이 없다)
    // `deployed` — **아래에 전진 패널이 열려 있나** (2026-09-09 사용자 지시 · ADR-0058). 파티 카드의 반투명은
    //   「이 영웅은 아래 진형 보드에 내려가 있다」는 뜻이라, 패널이 닫혀 내려갈 곳이 없으면 흐림도 걷힌다
    const strip = el('div', `hero-strip${partyMode ? ' party-mode' : ''}${deployed ? ' deployed' : ''}${view ? ' view-only' : ''}${lab ? ' lab-mode' : ''}`);
    for (const h of G.heroes) {
        // 편성 띠면 **파티 소속**이, 아니면 **클릭한 영웅**이 파란 테두리를 든다 (2026-09-09 · SCREEN_DESIGN §5).
        //   둘을 한 띠에 같이 걸지 않는다 — 같은 표시가 두 뜻을 겸하면 무엇을 골랐는지 못 읽는다 · 연구소 띠는 칸에 앉은 영웅이 반투명(ADR-1456)
        const mark = view ? (lab && SYS.game.labSeatOf(G, h.uid) ? ' seated' : '')
            : partyMode
            ? (SYS.game.partyOf(G).includes(h.uid) ? ' party' : '')
            : (h.uid === state.heroUid ? ' on' : '');
        const c = el('div', `hs-card${mark}${h.tier === 'unique' ? ' unique' : ''}`);
        c.style.borderTopColor = tierColor(h);
        c.dataset.uid = h.uid;   // 순서 옮기기가 틈을 재는 카드 — 빈 칸(+)은 uid 가 없어 안 잰다(그 쪽에 놓으면 맨 뒤 · ADR-0571)
        // 옛 title 한 줄(직업·Lv·죄종·등급)을 툴팁 카드가 대신한다 (2026-08-28) — 영웅 툴팁: 착용 장비 · Alt 로 세부 옵션 (ADR-0171)
        //   `tip: false` 면 안 건다 — 캐릭터 탭은 같은 값이 바로 아래 네 칸에 있고 뜬 카드가 그 칸을 덮는다 (2026-09-15 사용자 지시 · ADR-0116)
        //   유닛 툴팁은 **카드 옆**에 선다 — 관전 카드와 같은 규칙 (2026-09-15 · ADR-0120)
        //   편성 띠(`partyMode`)의 첫 장은 스위치(`PARTY_TIP_STATS`)가 정한다 — 꺼져 있으면 관전 · 출정 창과 같은 카드다 (2026-09-24 사용자 지시 · ADR-0318)
        if (tip) bindTipNode(c, () => heroTipCard(h, combatOf(h), itemOf, it => equippedItemTipCard(h, it), partyMode ? partyTipOpts(h) : {}), { anchor: true, holdOnAlt: true });
        // 위칸 오른쪽은 **이름 하나**다 — 카드 오른쪽 끝에 붙는다 [2026-09-21 사용자 지시 · ADR-0197 — 0165 의 이름 뒤 `Lv.n` 을 걷었다].
        //   줄어드는 쪽은 여전히 「하는 일」 하나다
        // 레벨은 초상 **오른쪽 아래**(아이템 칸과 같은 구석) · 리더는 왼쪽 아래 [2026-09-21 사용자 지시 · ADR-0278 — 0202 와 구석을 맞바꿨다].
        //   왼쪽 아래는 해고(캐릭터 탭 띠)와 리더(편성 띠)가 나눠 쓰고, 레벨은 어느 카드에서도 안 가린다
        c.innerHTML = heroCardHtml(h, { leader: h.uid === leaderUid, doing: doing ? doing(h) : undefined });   // 얼굴 한 벌 — 진형 칸 · 출정 창 초상과 같다 (ADR-0317)
        /* 해고 — **고른 카드에만** 왼쪽 아래에 뜬다 [2026-09-09 사용자 지시 · SCREEN_DESIGN §5 · §6 · 자리는 ADR-0278].
           `dismissable` 을 준 띠(캐릭터 탭)에서만이다 — 편성 띠는 클릭이 파티 넣고 빼기라 여기에 파괴적 버튼을
           같이 두면 파티 빼려다 해고하는 사고가 난다. 리더 뱃지도 왼쪽 아래지만 편성 띠에만 서서 한 카드에서 안 만난다.
           카드 클릭(선택)까지 올라가지 않게 전파를 끊는다 */
        if (dismissable && h.uid === state.heroUid) {
            const out = el('button', 'btn hs-dismiss', t('ch.dismiss'));
            out.onclick = ev => { ev.stopPropagation(); openModal('dismiss'); };
            c.appendChild(out);
        }
        // 편성 띠에서는 카드를 **진형 보드로 끌어다 놓을 수 있다** (2026-09-09 · SCREEN_DESIGN §4-1).
        //   동사가 갈린다: 클릭은 소속(넣고 빼기) · 드래그는 자리. 끌면 그 뒤의 클릭 한 번을 삼켜 둘이 겹치지 않는다
        if (partyMode) bindFormDrag(c, { uid: h.uid });
        // 캐릭터 탭 띠는 끌어서 **카드 사이 틈에 끼워 넣는다** [2026-10-09 사용자 지시 · SCREEN_DESIGN §5 · ADR-0571 — 0136 의 맞바꾸기를 대체].
        //   순서는 세이브 값(`G.heroes`)이라 출정 창 띠도 같은 순서로 선다. 동사는 편성 띠와 같게 갈린다 — 클릭은 고르기 · 드래그는 자리
        else if (reorder) bindRosterDrag(c, strip, h.uid);
        // 연구소 띠는 끌어서 **칸에 앉힌다** — 앉은 영웅도 끌어 다른 칸으로 옮긴다 (2026-11-30 · SCREEN_DESIGN §8 · ADR-1456)
        else if (lab) bindLabDrag(c, h.uid);
        if (!view) c.onclick = () => { if (!formDragEnded) onPick(h); };
        strip.appendChild(c);
    }
    // 빈 칸은 지금 상한까지 `+` · 그 뒤는 선술집에서 구매할 수 있는 최대 한도까지 자물쇠가 선다.
    const { cap, max } = SYS.game.rosterState(G);
    for (let i = G.heroes.length; i < cap; i++) strip.appendChild(el('div', 'hs-card empty', '<span>+</span>'));
    // 안 열린 칸 — 선술집에서 살 수 있는 칸 전부가 자물쇠 카드로 선다 · 진행이 여는 무료 칸은 없다 (2026-11-24 · R578 · ADR-1376 — ~~무료 칸 셋~~ R571)
    for (let i = Math.max(cap, G.heroes.length); i < max; i++) strip.appendChild(rosterLockCard());
    p.appendChild(strip);
    return p;
}
/** 미구매 영웅 칸 — 자물쇠와 구매 위치를 보여준다. */
function rosterLockCard() {
    const txt = t('tv.roster.lock');
    const c = el('div', 'hs-card empty lock', lockIcon(true));
    bindTipNode(c, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${txt}</div>`));
    c.setAttribute('aria-label', txt);
    return c;
}
const pickHero = h => { state.heroUid = h.uid; render(); };
/**
 * 띠 순서 옮기기 — 캐릭터 탭 띠의 드래그 [2026-10-09 사용자 지시 · SCREEN_DESIGN §5 · ADR-0571 — 0136 의 맞바꾸기를 대체].
 * 놓을 곳은 카드가 아니라 **틈**이다 — 커서에 가장 가까운 카드의 왼쪽 반이면 그 앞 틈, 오른쪽 반이면 그 뒤 틈.
 * 끄는 동안 그 틈에 **삽입선**(`.hs-insert`)이 서고, 놓으면 그 영웅이 그리로 들어가 사이가 한 칸씩 밀리거나 당겨진다.
 * 제 양옆 틈은 놓아도 그대로라 선을 안 세운다 · 띠 패널 밖이면 선도 놓기도 없다.
 * 틈 → 옮긴 뒤 자리(`to`)는 화면이 바꿔 넘긴다 — 계약(`game.moveHero`)은 「몇 번째에 서나」만 받는다.
 * 고른 영웅은 uid 로 들고 있어 자리가 바뀌어도 그대로 따라간다
 */
function bindRosterDrag(node, strip, uid) {
    const cards = () => [...strip.querySelectorAll('.hs-card[data-uid]')];   // 띠 카드 순서 = `G.heroes` 순서
    /** 포인터 아래의 틈 번호(0 = 맨 앞 … n = 맨 뒤) — 띠 패널 밖이거나 제 양옆 틈이면 -1 */
    const gapAt = e => {
        const panel = strip.closest('.hs-panel');
        if (document.elementFromPoint(e.clientX, e.clientY)?.closest('.hs-panel') !== panel) return -1;
        const cs = cards();
        let near = 0, best = Infinity;
        cs.forEach((c, k) => {
            const r = c.getBoundingClientRect();
            const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
            if (d < best) { best = d; near = k; }
        });
        const r = cs[near].getBoundingClientRect();
        const gap = near + (e.clientX > (r.left + r.right) / 2 ? 1 : 0);
        const from = cs.indexOf(node);
        return gap === from || gap === from + 1 ? -1 : gap;
    };
    // 삽입선 — 틈 한가운데 · 카드 높이. 고스트와 같은 부모(`#stage` 직속 · 한 장 단위)에 두되
    //   CSS 쌓임 순서로 고스트 뒤에 표시하여 드래그 중인 영웅 이미지가 선을 덮는다.
    const showLine = e => {
        const gap = e ? gapAt(e) : -1;
        let line = $('#stage > .hs-insert');
        if (gap < 0) { line?.remove(); return; }
        const cs = cards(), half = (parseFloat(getComputedStyle(strip).columnGap) || 0) / 2;
        const r = stageRect(cs[Math.min(gap, cs.length - 1)]);
        if (!line) line = $('#stage').appendChild(el('div', 'hs-insert'));
        line.style.left = `${gap < cs.length ? r.left - half : r.right + half}px`;
        line.style.top = `${r.top}px`;
        line.style.height = `${r.bottom - r.top}px`;
    };
    bindCardDrag(node, '.hs-panel', (_, e) => {
        const gap = gapAt(e);
        if (gap < 0) return false;
        const from = G.heroes.findIndex(x => x.uid === uid);
        return moveRoster(uid, gap > from ? gap - 1 : gap);   // 뒤로 가면 제가 빠진 한 칸만큼 당겨진다
    }, showLine);
}
const moveRoster = (uid, to) => {
    const r = SYS.game.moveHero(G, uid, to);
    if (!r.ok) flash(`ch.err.${r.err}`); else save();
    return true;
};

/* ═══════════ 캐릭터 ═══════════
   세로 3단: ① 영웅 띠 ② 같은 폭·높이의 4칸 — 장비 / 기본 옵션(+현재 스킬 카드) / 세부 옵션 1 / 세부 옵션 2 (2026-08-27) ③ 아이템(가로 전폭).
   장착·해제·분해가 여기서 실제로 일어난다. */

/** 페이퍼돌 — 신체 위치대로 착용 위치 8개(부위 7종, 반지 ×2). 착용 칸을 누르면 벗는다.
 *  잠기는 착용 칸은 없다 — 보조 슬롯 폐지(2026-09-01)로 양손 배타가 사라졌다.
 *  **왼쪽 위 빈자리는 잠긴 「죄종 인장」 칸**이다 [2026-11-12 · ADR-1058] — 가운데 자물쇠 · 툴팁 한 줄 · 누를 수 없다 · 착용 위치가 아니다(화면에만 있다)
 *  빈 칸은 **부위 실루엣**을 배경으로 깔고 이모지를 안 그린다 — 둘을 겹치면 투명 PNG 사이로 비친다.
 *  2026-09-17 로 **부위 7종이 다 찼다** — 빈 칸이 이모지로 떨어지는 일은 이제 없다 (SCREEN_DESIGN §6 · 규칙은 `mock.slotArt` 한 곳)
 *  `onPick` 을 주면 찬 칸 클릭이 벗기기가 아니라 **고르기**다 — 대장간 강화 (§8-2 · ADR-0364) · `selUid` 칸은 강조 테두리 */
/** 잠긴 「죄종 인장」 칸 [2026-11-12 · ADR-1058] — 액티브 잠긴 칸과 같은 문법(가운데 자물쇠 ADR-0425 · 툴팁 카드 한 줄 ADR-0427) · 누를 수 없다 */
function sealCell() {
    const c = el('div', 'pd-cell locked', `<span class="pd-lock">${lockIcon(true)}</span>`);
    const txt = t('ch.seal.lock');
    bindTipNode(c, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${txt}</div>`));
    c.setAttribute('aria-label', `${t('ch.seal')} — ${txt}`);
    return c;
}
function paperdoll(h, { onPick = null, selUid = null } = {}) {
    const box = el('div', 'paperdoll');
    for (const [ri, row] of M.PAPERDOLL.entries()) {
        for (const [ci, pos] of row.entries()) {
            if (!pos) { box.appendChild(ri === M.PAPERDOLL_SEAL[0] && ci === M.PAPERDOLL_SEAL[1] ? sealCell() : el('div', 'pd-gap')); continue; }
            const def = posDef(pos);
            const it = itemOf(h.equipped[pos]);
            const art = it ? null : M.slotArt(def.id);
            const cell = el('div', `pd-cell${it ? ' filled' : ''}${art ? ' art' : ''}${it && it.uid === selUid ? ' sel' : ''}${it && !onPick && it.uid === state.itemPick ? ' pick' : ''}`);
            if (it) cell.style.borderColor = rarity(it.rarity).color;
            // 칸에는 글자가 없다 [2026-09-15 사용자 지시 · ADR-0122] — 부위는 실루엣이, 찬 칸은 그림과 툴팁이 말한다.
            //   부위 이름은 **빈 칸만** `title` 로 든다 — 찬 칸에 달면 아이템 툴팁 위에 브라우저 기본 툴팁이 겹친다
            //   **예외 — 찬 칸은 가방 칸과 같은 모서리 배지 둘**을 든다 [2026-09-18 사용자 지시]: 오른쪽 위 강화 `+n`(ADR-0169 · 0 이면 안 선다) ·
            //   오른쪽 아래 아이템 레벨(ADR-0168). 둘 다 그림도 칸 자리도 대신 말해 주지 못하는 개체값이라, 가방 칸과 견주려면 여기도 들어야 한다
            const us = it ? { up: upShown(it) } : null;
            cell.innerHTML = (art ? `<span class="pd-art"><img src="${art}" alt="" loading="lazy" onerror="this.remove()"></span>`
                : `<div class="pd-icon">${it ? itemImg(it) : def.icon}</div>`)
                + (us && us.up > 0 ? `<span class="pd-up">+${us.up}</span>` : '')
                + (it ? `<span class="pd-lv">${t('ch.itemLv', { n: it.ilvl })}</span>` : '');
            cell.setAttribute('aria-label', L(def));
            if (!it) cell.title = L(def);
            if (it) {
                // 실제로 착용 중이라 담은 스킬 줄도 **h 의 실제 능력치 기준**으로 낸다 (2026-09-11 사용자 지시)
                //   손가락 툴팁의 버튼 줄 = [해제] — 우클릭과 같은 일 (ADR-0374 · ADR-1306)
                bindTip(cell, it, { head: 'tip.equipped', ctx: heroSkillCtx(h), level: h.level,   // 이 칸의 것은 실제로 착용 중이다 (§6 머리글)
                    actions: () => [{ label: t('ch.menu.unequip'), run: () => { unequipWorn(h, pos); render(); } }] });
                // **클릭 = 고르기 · 우클릭 = 해제** [2026-11-23 사용자 지시 · §6 「고르기 · 장착」 · ADR-1306] — 대장간은 클릭이 강화 대상 고르기(ADR-0364) · 우클릭 해제는 같다
                cell.onclick = () => {
                    if (onPick) { onPick(it); return; }
                    state.itemPick = state.itemPick === it.uid ? null : it.uid;
                    render();
                };
                cell.oncontextmenu = e => { e.preventDefault(); if (isTouchInput()) return; hideTip(); unequipWorn(h, pos); render(); };   // 손가락이 낸 contextmenu 는 길게 누르기(툴팁)다
            }
            box.appendChild(cell);
        }
    }
    return box;
}

/** 장비 패널 — 캐릭터 탭 · 상점 · 대장간이 같이 쓴다. `pick` 은 페이퍼돌로 넘긴다(대장간 — 칸 클릭 = 고르기 · ADR-0366)
 *  제목은 이름뿐 — [자동 장착]은 인벤토리 도구 줄에 선다 (§6 · ADR-0041 · ADR-0721) */
function gearPanel(h, pick = {}) {
    const p = el('div', 'panel');
    const worn = wornItems(h);
    p.appendChild(helpHeading('h2', '', t('ch.gear.h'), 'equipment'));
    p.appendChild(paperdoll(h, pick));

    // 접사 죄종 — 세트포인트가 아니라 **태그**다 (세트효과 보류, item_design §4). 수는 "죄종 접사 수" — 접사 시너지 노드의 축
    const counts = {};
    for (const it of worn) for (const s of it.sins ?? []) counts[s] = (counts[s] ?? 0) + 1;
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    p.appendChild(helpHeading('div', 'sub-h sins-h', t('eq.sins.h'), 'sins'));
    const chips = el('div', 'sin-tags');
    if (!entries.length) chips.appendChild(el('span', 'muted', t('eq.sins.none')));
    for (const [sin, n] of entries) {
        const chip = el('span', 'sin-tag');
        chip.style.color = sinColor(sin);
        chip.innerHTML = `${sinName(sin)}${n > 1 ? ` <b>×${n}</b>` : ''}`;
        chips.appendChild(chip);
    }
    p.appendChild(chips);
    return p;
}

/** [자동 장착] — 고른 영웅에게 보고 있는 인벤토리에서 (`game.autoEquip` 이 고른다 · 화면은 결과만 · §6 · ADR-0712 · 자리 ADR-0721) */
function autoEquipHero(h) {
    const r = SYS.game.autoEquip(G, h.uid, invNo());
    if (!r.ok) flash(`ch.err.${r.err}`);
    else if (!r.changes.length) flash('ch.autoEq.none');
    else { save(); flash('ch.autoEq.done', { n: r.changes.length }); }
    render();
}

/** ②-2 기본 옵션 — 맨 위 레벨 · 경험치 + 기본 능력치 7 막대 + 그 아래 현재 스킬(액티브 3, 정사각 카드). 옛 핵심 전투치 4 줄은 세부 옵션이 흡수했다 (2026-08-27) */
function attrPanel(h) {
    const p = el('div', 'panel');
    // 제목은 이름뿐 · `?` 없음(ADR-1365) — 죄종 → 직업 칩은 바로 아래 레벨 줄 오른쪽 끝(`xpBlock` · 2026-11-24 ADR-1354 — ~~제목 아래 칩 줄~~ ADR-1345)
    p.appendChild(el('h2', '', t('ch.attr.h')));
    p.appendChild(xpBlock(h));
    const box = el('div', 'attr-list');
    // 줄 조립은 유닛 툴팁과 같은 함수다 — 두 자리가 따로 짜면 한쪽만 고쳐진다 (tip.js · SCREEN_DESIGN §2 「유닛 툴팁 규격」 · ADR-0114)
    box.innerHTML = attrRowsHtml(h.stats, tierColor(h));
    bindStatTips(box);   // 줄에 올리면 설명 카드 (SCREEN_DESIGN §2 「능력치 설명 툴팁 규격」 · ADR-0581)
    // 만렙 뒤 별 [2026-11-11 · SCREEN_DESIGN §6 · ADR-1043] — 쓸 별이 남으면 줄마다 값 오른쪽에 [+] 열 · 최종 상한 줄은 빈 칸 · 누르면 확인 창.
    //   줄 조립(`attrRowsHtml`)은 유닛 툴팁과 같이 쓰므로 열은 여기서만 붙인다
    if ((h.stars ?? 0) - (h.starSpent ?? 0) > 0) {
        box.classList.add('star-open');
        box.querySelectorAll('.attr-row').forEach(row => {
            const id = row.querySelector('.attr-v')?.dataset.stat;
            const attr = D.heroAttributes.find(a => a.id === id);
            if (!attr || (h.stats[id] ?? 0) >= D.balance.hero_attr_max) { row.appendChild(el('span', 'attr-add-gap')); return; }
            const b = el('button', 'attr-add', '+');
            b.setAttribute('aria-label', t('ch.star.add', { stat: L(attr) }));
            b.onclick = () => { state.starStat = { uid: h.uid, id }; openModal('starSpend'); };
            row.appendChild(b);
        });
    }
    p.appendChild(box);
    p.appendChild(skillCards(h));
    return p;
}

/**
 * 레벨 · 경험치 — 기본 옵션 칸 맨 위, 능력치 막대 위 (2026-09-15 · SCREEN_DESIGN §6 · ADR-0129).
 * 막대 폭은 `현재 / 필요` 의 표시 비율이다(능력치 막대와 같은 종류 — 전투 계산이 아니다).
 * **만렙이면 `Lv.n` 오른쪽에 별 칸 · 숫자와 막대는 다음 별까지**(2026-11-11 · ADR-1043) · **별이 다 차면 숫자 대신 MAX · 막대는 가득** —
 *   줄을 걷으면 만렙 영웅을 고를 때만 아래 막대 · 스킬이 한 줄 올라가 칸이 흔들린다
 */
function xpBlock(h) {
    const atCap = h.level >= D.balance.hero_level_cap;
    const stars = h.stars ?? 0, max = D.balance.hero_star_max;
    const need = atCap ? SYS.hero.starXpNeeded(stars) : xpNext(h);   // 만렙 = 다음 별 · `null` = 별이 다 찼다
    const full = need === null;
    const pct = full ? 100 : Math.max(0, Math.min(100, h.xp / need * 100));
    const text = full ? t('ch.xp.max') : t('ch.xp', { a: h.xp.toLocaleString(), b: need.toLocaleString() });
    const starRow = atCap && max > 0 ? `<span class="ch-stars">${Array.from({ length: max }, (_, i) => starSvg(i < stars)).join('')}</span>` : '';
    // 줄 = 왼쪽 영웅 이름(굵게) + 바로 오른쪽 `Lv.n` · 오른쪽 끝 **죄종 → 직업 칩** — 모자라면 이름만 말줄임 (2026-11-24 사용자 지시 · ADR-1351 · ADR-1354)
    //   칩은 후보 카드 칩 줄과 같은 순서 · 색(ADR-0750 · ADR-0724) · 등급 칩은 없다(막대 색 · ADR-1143) — 성장 등급만 맨 앞에 등급 칩(ADR-1223)
    //   경험치 숫자(`XP a / b` · `MAX`)는 줄이 아니라 **막대 가운데**에 선다 (ADR-1354)
    const ids = `${growthChip(h)}<span class="sin-chip" style="color:${sinColor(h.sin)}">${sinName(h.sin)}</span>${clsChip(h.cls)}`;
    const box = el('div', 'ch-xp');
    box.innerHTML = `<div class="ch-xp-line"><b class="ch-nm" title="${L(h.name)}">${L(h.name)}</b><span class="ch-lv">${t('ch.lv', { n: h.level })}${starRow}</span><span class="attr-ids">${ids}</span></div>`
        + `<div class="bar xp"><i style="width:${pct}%"></i><span class="ch-xp-n">${text}</span></div>`;
    const st = box.querySelector('.ch-stars');
    // 올리면 능력치 줄과 같은 설명 카드 — 이름 / 선 아래 효과 · 값은 안 든다(별 칸이 이미 든다) (SCREEN_DESIGN §2 「능력치 설명 툴팁 규격」 · `tip.js:bindStatTips`)
    if (st) bindTipNode(st, () => el('div', 'tip-card stat-tip',
        `<div class="tip-effect-head"><div class="tip-name">${t('ch.star.name')}</div></div><div class="tip-effect-summary">${t('ch.star.desc')}</div>`));
    return box;
}

/** 별 한 칸 (ADR-1043) — 같은 별 둘을 겹친다: 아래 장(`st-rim`)이 아래 오른쪽으로 한 칸 밀린 가장자리다.
 *  빈 별 = 돌에 판 홈(어두운 속 + 빛을 받는 아래 오른쪽 벽) · 찬 별 = 금빛(가장자리는 그림자) — 색은 style.css `.ch-star` */
const STAR_PATH = 'M12 2.6L14.53 9.12L21.51 9.51L16.09 13.93L17.88 20.69L12 16.9L6.12 20.69L7.91 13.93L2.49 9.51L9.47 9.12Z';
const starSvg = on => `<svg class="ch-star${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true">`
    + `<path class="st-rim" d="${STAR_PATH}" transform="translate(.9 .9)"/><path class="st-face" d="${STAR_PATH}"/></svg>`;

/** 별 넣기 확인 창의 대상 — 고른 영웅 · 고른 줄 · 쓸 별이 다 있어야 선다(그새 사라지면 창이 닫힌다 — `MODALS.starSpend.gone`) */
function starSpendOf() {
    const s = state.starStat, h = s && heroById(s.uid), attr = s && D.heroAttributes.find(a => a.id === s.id);
    if (!h || !attr || (h.stars ?? 0) - (h.starSpent ?? 0) < 1 || (h.stats[attr.id] ?? 0) >= D.balance.hero_attr_max) return null;
    return { h, attr };
}
/** 별 넣기 확인 창 [2026-11-11 · SCREEN_DESIGN §6 · ADR-1043] — 「능력치 a → b」 + 되돌릴 수 없다는 한 줄 + [확인] · [취소] (해고 창과 같은 상자 · §3) */
function starSpendBody() {
    const box = el('div', 'dismiss-box');
    const o = starSpendOf();
    if (!o) return box;
    const v = o.h.stats[o.attr.id];
    box.appendChild(el('div', '', t('ch.star.what', { stat: L(o.attr), a: v, b: v + 1 })));
    box.appendChild(el('div', 'down', t('ch.star.warn')));
    const actions = el('div', 'dismiss-actions');
    const ok = el('button', 'btn primary', t('ui.ok'));
    ok.onclick = () => {
        // 거절은 화면이 [+] 를 안 띄우는 경우뿐이라 문구가 없다(INTERFACE §3 `maxStat` · `points`) — 창만 닫는다
        const r = SYS.game.spendStar(G, o.h.uid, o.attr.id);
        state.modal = null; state.starStat = null;
        if (r.ok) save();
        render();
    };
    const no = el('button', 'btn', t('ui.cancel'));
    no.onclick = closeModal;
    actions.appendChild(ok);
    actions.appendChild(no);
    box.appendChild(actions);
    return box;
}

/**
 * 현재 스킬 — 액티브 3 을 정사각 카드로. 행동 주기는 소제목 오른쪽. 슬롯 데이터를 읽는 법은 activeSlots 와 같다.
 * **찬 칸은 그림 하나뿐**이다 (2026-09-08 사용자 지시 · SCREEN_DESIGN §6) — 이름 · 초 · 효과 문장은 툴팁이 든다.
 * 출처는 **칸 아래 글자**다 (2026-09-15 사용자 지시 · ADR-0121) — 그래서 이 칸의 툴팁은 출처 칩을 안 단다.
 * 칸 순서는 여전히 ACTIVE_SOURCES 가 정한다(화면이 판정하지 않는다) — 보이지 않을 뿐 자리는 출처가 든 그대로다.
 */
function skillCards(h) {
    const cycle = cycleOf(h);
    const cb = combatOf(h);
    // 설명창의 숫자 자리 재료 — 밑수 셋(공격 · 회복 · 벽)과 **능력치**(스킬 계수 · ADR-0089). 전투가 시전 순간 읽는 것과 같은 `h.stats` 다
    const tipCtx = { period: cycle, ...rangeCtx(cb), hpMax: cb.hp_max, atkType: cb.attack_type, stats: h.stats, cdr: cb.cooldown_reduction, coolMinus: cb.option_fx?.coolMinus ?? 0, skillTags: cb.option_fx?.skillTags, atkPct: cb.atk_pct_sum, healOut: cb.option_fx?.healOut };
    const wrap = el('div', 'sk-cards-wrap');
    // 소제목은 이름뿐이다 (2026-09-08 사용자 지시) — 공격 속도는 **세부 옵션 1 의 제 행**이 든다
    // (`combat_stat.csv:action_period` — 세부 옵션 1 대표값). §4-1 「값은 항상 찍는다」는 그 행이 지킨다
    // 소제목 오른쪽 끝 [우선순위] — 누르면 **소제목 아래 자리(칸 줄 · [마스터리 열기])가 우선순위 판으로 바뀐다** · 다시 누르면 칸 줄로 돌아온다
    //   (2026-11-16 · §6 · ADR-1213 · R515 · 2026-11-17 ADR-1225 — ~~버튼 아래 떠 있는 작은 판~~ ADR-1215) ·
    //   스킬이 하나여도 누른다(ADR-1225 — ~~찬 칸 둘 미만이면 흐림~~ ADR-1213) · 다른 영웅을 고르면 접힌다(펼친 영웅 uid 를 든다)
    const head = helpHeading('div', 'sub-h sk-head', `<span>${t('ch.skill.h')}</span>`, 'skills');
    const order = el('button', 'btn sm sk-order-btn', t('ch.skill.order'));
    if (state.skOrderOpen && state.skOrderOpen !== h.uid) state.skOrderOpen = null;
    const open = state.skOrderOpen === h.uid;
    order.classList.toggle('on', open);
    order.onclick = () => { state.skOrderOpen = open ? null : h.uid; render(); };
    head.appendChild(order);
    wrap.appendChild(head);
    if (open) { wrap.appendChild(skillOrderPop(h, tipCtx)); return wrap; }
    wrap.appendChild(skillCardGrid(h, tipCtx));
    const go = el('button', 'btn sm go-tree', t('ch.skill.go'));
    go.classList.toggle('has-points', (h.masteryPoints ?? 0) > 0);
    // 탭 이동이 아니라 **창**이다 (SCREEN_DESIGN §7 개정 2026-09-01) — 대상 영웅은 이 탭이 이미 골랐다
    // ~~해고 버튼~~ 은 2026-09-09 에 **영웅 띠의 고른 카드**로 옮겼다(사용자 지시 · §5) — 이 줄은 다시 버튼 하나다
    go.onclick = () => openModal('skill');
    wrap.appendChild(go);
    return wrap;
}

/** 액티브 셋 카드 줄 — 캐릭터 탭 「액티브 스킬」(§6)과 도서관 배우기 머리(§17 · ADR-0578)가 **같은 함수**를 그린다 —
 *  고유 · 습득 · 전직 칸이 늘 셋 · 찬 칸은 그림 · 빈 칸은 점선 · 잠긴 칸은 자물쇠 · 칸 아래 출처 글자 · 꺼진 칸은 흑백.
 *  찬 칸 그림 오른쪽 아래에 `Lv.n` — 캐릭터 탭 · 도서관 머리 둘 다 (ADR-0576 · 2026-10-21 ADR-0701 — ~~캐릭터 탭은 그림 하나뿐이라 안 단다~~)
 *  편성 탭 진형 칸의 스킬 열도 이 함수다 [2026-11-14 · §15 · ADR-1122] — `lockEmpty` = 잠긴 칸이 아니어도 빈 칸은 자물쇠(초상 옆 작은 칸에서 점선은 안 보였다) ·
 *  `caption: false` = 칸 아래 출처 글자를 뺀다 ·
 *  `order` = 칸을 세울 출처 자리 번호 순서(안 주면 0 · 1 · 2) — 캐릭터 탭 스킬 우선순위 판이 시작 순서대로 세운다(§6 · ADR-1225) · 칸 묶음마다 `data-slot` = 출처 자리 번호 */
function skillCardGrid(h, tipCtx, { lockEmpty = false, caption = true, order = null } = {}) {
    // 꺼진 칸 [2026-09-29 · R187 · §6 · ADR-0446] — **무기가 필요한 스킬**(타격 · 회복 · 소환)이 든 무기의 무기군과 안 맞으면 전투에서 안 나간다 ·
    //   칸을 가리지 않는다(2026-10-03 · R204 — ~~배운 칸만~~ R197). 판정은 `skill.fitsWeapon`(맨손 = 무기군 없음) 하나 — 전투(`battle.slotOf`)와 같다
    const worn = G?.items?.[h.equipped?.weapon] ?? null;
    const classes = worn ? D.weaponGroups[worn.group]?.classes ?? null : null;
    const isOff = a => !SYS.skill.fitsWeapon(SYS.skill.resolve(a), classes);
    // 꺼진 칸의 설명창 — 이름 줄 맨 오른쪽의 필요 무기 칩이 위험색이 된다(`ctx.off` · 2026-10-03 · ADR-0496 — ~~맨 위 한 줄 `.tip-need`~~ ADR-0446)
    const needTip = a => skillTipCard(a, { ...tipCtx, off: true });
    const grid = el('div', 'sk-cards');
    const cells = activeCells(h);
    (order ?? cells.map((_, i) => i)).forEach(i => {
        const a = cells[i];
        const off = !!a && isOff(a);
        const c = el('div', `sk-card${a ? '' : ' vacant'}${off ? ' off' : ''}`);
        // 찬 칸은 **그림 하나** — 이름 · 초 · 효과 문장은 툴팁이 말한다 (화면에 두면 툴팁과 두 번 찍힌다).
        // 빈 칸 안은 **글자를 안 넣는다**: 칸이 아이콘 크기라 `Not advanced` 가 물리적으로 안 들어간다
        // (9px 로 낮추고 여백을 걷어도 잘렸다 — ko 만 통과하는 칸은 통과가 아니다). 사유는 `title` 이 든다.
        // ⚠ 사유를 **찍는** 자리는 스킬 트리 창 목록(activeSlots)이다 — 거기는 가로줄이라 글자 자리가 있다
        // 잠긴 빈 칸은 가운데에 닫힌 자물쇠 [2026-09-29 사용자 지시 · §6 · ADR-0425] — 둘째 칸 = 배울 레벨 전 · 셋째 칸 = 전직 전
        const locked = !a && slotLocked(i, h);
        c.innerHTML = a ? `<span class="ico">${skillImg(a)}</span>${skLvTag(a)}` : locked || lockEmpty ? `<span class="sk-lock">${lockIcon(true)}</span>` : '';
        if (locked || (!a && lockEmpty)) c.classList.add('locked');
        // 출처는 **칸 아래 글자**가 말한다 [2026-09-15 사용자 지시 · ADR-0121] — 그래서 툴팁에 `source` 를 안 넘긴다(출처 칩이 안 선다)
        if (a) bindTipNode(c, () => (off ? needTip(a) : skillTipCard(a, tipCtx)));
        // 잠긴 칸의 툴팁은 **한 줄** — 칸마다의 문장(책 = 도서관에서 · 전직 = 전직 후) [2026-09-30 사용자 지시 · ADR-0466] · 값은 표(`skillbook_learn_level` · `advance_unlock_level`)
        else if (locked) { const txt = t(`sk.lock.${ACTIVE_SOURCES[i]}`, { n: slotLockLevel(i) }); bindTipNode(c, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${txt}</div>`)); c.setAttribute('aria-label', txt); }
        // 잠긴 칸이 아닌데 자물쇠가 선 빈 칸(편성 진형 칸 · `lockEmpty`) — 올리면 배우는 곳 한 줄 · 같은 `tip-mini` (§15 · ADR-1181 — 옛 `title` 「배운 스킬 없음」)
        else if (lockEmpty) { const txt = emptySlotWhere(i, h); lockTip(c, txt); c.setAttribute('aria-label', txt); }
        else { c.title = emptySlotText(i, h); c.setAttribute('aria-label', emptySlotText(i, h)); }
        // ~~둘째 칸을 누르면 스킬북 창~~ — 2026-09-29 사용자 지시로 걷었다(ADR-0426). 칸은 누를 수 없고 배우기 · 만들기는 도서관 탭(§17)에만 선다
        const slot = el('div', 'sk-slot');
        slot.dataset.slot = i;
        slot.appendChild(c);
        if (caption) slot.appendChild(el('span', 'sk-src', sourceName(i)));
        grid.appendChild(slot);
    });
    return grid;
}

/**
 * 스킬 우선순위 판 [2026-11-16 · SCREEN_DESIGN §6 · ADR-1213 · R515] — [우선순위]를 누르면 **소제목 아래 자리가 이 판으로 바뀐다**
 * (떠 있는 상자가 아니다 · 바탕 · 테두리 · 그림자 없음 · 2026-11-17 ADR-1225 — ~~버튼 바로 아래에 붙는 작은 판~~ ADR-1215).
 * 맨 위 설명 한 줄(`ch.skill.orderDesc` · ADR-1221) · 그 아래 한 줄 = **칸 셋** + 줄 오른쪽 끝 버튼 하나.
 * 칸은 **바깥 칸 줄과 같은 함수**(`skillCardGrid` — 그림 · `Lv.n` · 툴팁 · 꺼진 칸 · 빈 칸 점선 · 잠긴 칸 자물쇠 · 출처 글자 · ADR-1225 — ~~찬 칸만~~ ADR-1224) ·
 *   찬 칸이 시작 순서대로 왼쪽부터(`skill.activesFor` 의 배열 순서) · 그 뒤 빈 칸 · 잠긴 칸이 출처 자리 순 · 순번은 찬 칸 위에만.
 * **정한 영웅** — 순번 1 · 2 · 3 · 찬 칸을 끌어 다른 찬 칸에 놓으면 두 칸이 자리를 바꾼다 · 버튼 [랜덤 적용] = 정한 순서를 지운다.
 * **정하지 않은 영웅** — 순번 「–」(판마다 섞인다) · 칸은 안 끌린다 · 버튼 [순위 적용] = 지금 칸 순서를 정한 순서로 (ADR-1224).
 * 닫기는 버튼 다시 누르기 · 판 바깥 누르기 · `Esc` · 탭 바꾸기(`state.skOrderOpen`)
 */
function skillOrderPop(h, tipCtx) {
    const box = el('div', 'sk-order-pop');
    box.appendChild(el('div', 'sk-order-desc', t('ch.skill.orderDesc')));
    const plus = SYS.item.skillPlusOf(SYS.game.heroItems(G, h));
    const actives = SYS.skill.activesFor(h, { skillPlus: plus });
    const ids = actives.map(a => a.id);
    const fixed = Array.isArray(h.skillOrder) && h.skillOrder.length > 0;
    box.classList.toggle('fixed', fixed);
    // 칸 순서 — 찬 칸(시작 순서) → 빈 칸 · 잠긴 칸(출처 자리 순)
    const filled = actives.map(a => ACTIVE_SOURCES.indexOf(a.source));
    const grid = skillCardGrid(h, tipCtx, { order: [...filled, ...ACTIVE_SOURCES.map((_, i) => i).filter(i => !filled.includes(i))] });
    [...grid.children].forEach((slot, k) => {
        const has = k < ids.length;
        // 빈 칸 · 잠긴 칸 위는 순번 자리만 비운다 — 칸 셋의 윗선이 한 줄로 선다
        slot.prepend(el('span', 'sk-order-no', has ? (fixed ? String(k + 1) : '–') : ' '));
        slot.classList.toggle('filled', has);
        if (has && fixed) bindSkillOrderDrag(slot, grid, h.uid, ids);
    });
    const line = el('div', 'sk-order-line');
    line.appendChild(grid);
    const act = el('button', 'btn sm sk-order-act', t(fixed ? 'ch.skill.orderRandom' : 'ch.skill.orderFix'));
    act.onclick = () => { if (SYS.game.setSkillOrder(G, h.uid, fixed ? null : ids).ok) { save(); render(); } };
    line.appendChild(act);
    box.appendChild(line);
    return box;
}

/**
 * 우선순위 칸 바꾸기 — **편성 진형 칸과 같은 손**이다(`dropMark` · 2026-11-17 ADR-1224 — ~~영웅 띠식 틈에 끼우기 · 세로 삽입선~~ ADR-1221).
 * 놓을 곳은 **찬 칸 묶음**(`.sk-slot.filled`) · 잡는 곳은 그 안의 **그림 칸**(`.sk-card`) — 고스트가 순번 · 출처 글자까지 끌고 다니면 놓일 칸의 글자와 겹친다 ·
 * 끄는 동안 놓일 칸에 회색 바깥 테두리(`.drop-on`) · 놓으면 **두 칸이 자리를 바꾼** 순서 전체를 `game.setSkillOrder` 에 넘긴다(계약은 순열을 받는다)
 */
function bindSkillOrderDrag(node, list, uid, ids) {
    let on = null;
    const mark = e => {
        const tgt = e ? document.elementFromPoint(e.clientX, e.clientY)?.closest('.sk-slot.filled') : null;
        const next = tgt && tgt !== node && tgt.parentNode === list ? tgt : null;
        if (next === on) return;
        on?.classList.remove('drop-on');
        next?.classList.add('drop-on');
        on = next;
    };
    bindCardDrag(node.querySelector('.sk-card'), '.sk-slot.filled', tgt => {
        if (tgt === node || tgt.parentNode !== list) return false;
        const rows = [...list.children], a = rows.indexOf(node), b = rows.indexOf(tgt);
        const next = ids.slice();
        [next[a], next[b]] = [next[b], next[a]];
        if (SYS.game.setSkillOrder(G, uid, next).ok) save();
        return true;
    }, mark);
}

/**
 * 해고 창의 속 — 상태 셋을 한 창이 든다 (SCREEN_DESIGN §6).
 * **버튼이 상태를 말한다** [개정 2026-09-09 사용자 지시] — 문장은 한 줄, 답하는 길은 버튼이다:
 *   ① 장비를 걸치고 있다 → 「모든 장비를 해제해야 합니다」 + **[확인] 하나** (할 수 있는 게 닫는 것뿐이라 고를 것이 없다)
 *   ② 마지막 한 명이다 → 같은 꼴(막힘 + [확인] 하나) — 0명이 되면 복구가 막힌다 (INTERFACE §2-7)
 *   ③ 다 벗었다 → 「영웅을 해고합니다」 + **[확인] [취소]** (되돌릴 수 없어서 취소가 눈에 보여야 한다 — §3)
 * ⚠ 옛 판은 막힘 상태에 **버튼이 아예 없어** 창을 X 로만 닫을 수 있었고, 확인 상태에도 취소가 없었다.
 * **판정은 `game.dismissState` 가 낸다** [2026-09-22 · 부채 #56] — 화면이 규칙을 다시 쓰지 않는다. 막힘은 ①② 말고도
 *   원정에서 싸우는 중 · 수색 나가 있음 둘이 더 있고, 문장은 결과 코드의 키(`ch.err.<코드>`)다. 옛 판은 장비 · 마지막 한 명만 직접 세어
 *   원정 · 수색 중인 영웅에게 ③ 을 띄웠고 [확인] 을 누른 뒤에야 거절 플래시가 떴다
 */
function dismissBody() {
    const h = heroById(state.heroUid);
    const box = el('div', 'dismiss-box');
    if (!h) return box;
    const { err } = SYS.game.dismissState(G, h.uid);
    const actions = el('div', 'dismiss-actions');
    if (err) {
        // 막힘 — 문장 하나 + 닫는 버튼 하나. 장비만 사용자 지시 문구(`ch.dismiss.blocked`)이고 나머지는 플래시와 같은 키를 그대로 쓴다(같은 말을 두 키에 두지 않는다)
        box.appendChild(el('div', 'down', err === 'equipped' ? t('ch.dismiss.blocked') : tLock(`ch.err.${err}`)));
        const ok = el('button', 'btn', t('ui.ok'));
        ok.onclick = closeModal;
        actions.appendChild(ok);
    } else {
        box.appendChild(el('div', '', t('ch.dismiss.confirm')));
        // 확인이 파괴적인 쪽이라 위험 색은 여기 남는다 — 취소는 평범한 버튼이다
        const ok = el('button', 'btn danger', t('ui.ok'));
        ok.onclick = () => {
            const name = L(h.name);
            const r = SYS.game.dismiss(G, h.uid, now());
            if (!r.ok) { flash(`ch.err.${r.err}`); render(); return; }
            // 지운 영웅이 이 탭의 선택이었으므로 선택을 비운다 — 다음 render 가 첫 영웅으로 되돌린다
            state.heroUid = null;
            state.modal = null;
            save();
            flash('ch.dismissed', { name });
            render();
        };
        const no = el('button', 'btn', t('ui.cancel'));
        no.onclick = closeModal;
        actions.appendChild(ok);
        actions.appendChild(no);
    }
    box.appendChild(actions);
    return box;
}

/* 스킬북 — 도서관 탭(§17) 오른쪽 스킬 업그레이드 카드의 속. ~~캐릭터 탭 스킬북 창(`bookBody`)~~ 은 2026-09-29 사용자 지시로 걷었다(ADR-0426).
   **판정은 `game.bookState` 가 낸다** — 화면이 규칙을 다시 쓰지 않는다. 카드는 **아이콘 칸 + 위 줄**이다(ADR-0573 · ~~스킬 북 제작 카드~~ ADR-1198):
   칸을 눌러 고르고(파란 겉 테두리 — 상단의 `.td-picked`) 위 줄의 버튼을 누른다 — 고르기 + 누르기가 두 번 누름이다(§3).
   덮어쓰기는 고를 때 버튼이 이미 [덮어쓰기](위험 색)로 서 있고, 누르면 확인 창이 한 번 더 묻는다(ADR-1020) — ~~첫 누름이 `state.bookArm` 으로 무장~~(ADR-0420 · 2026-10-09 걷음) */

/** 책 아이콘 칸 하나 — 스킬 그림 · (있으면) 오른쪽 아래 글자 · 고르면 파란 겉 테두리 · 올리면 설명창 · 누르면 고르기 / 풀기 */
function bookCell(id, picked, tip, onPick, corner = '', tag = 'div') {
    const cell = el(tag, `inv-cell filled${picked ? ' td-picked' : ''}`, `<span class="inv-icon">${skillImg(skillInfo(id))}</span>${corner}`);
    bindTipNode(cell, tip);
    cell.onclick = onPick;
    return cell;
}

/** 책 읽기 한 번 + 결과 플래시 — 읽기 줄 버튼과 덮어쓰기 창의 [덮어쓰기]가 같이 부른다 */
function bookLearnGo(h, id) {
    const res = SYS.game.learnBook(G, h.uid, id, now());
    if (!res.ok) flashErr('bk', res.err, 'skillbook', { n: D.balance.skillbook_learn_level });
    else { save(); flash(res.upgraded ? 'bk.upgraded' : 'bk.learned', { name: L(h.name), skill: L(skillInfo(id).name), n: (res.lv ?? 0) + 1 }); }
}

/** 덮어쓰기 창의 대상 — 고른 영웅 · 고른 책이 지금도 막힘 없는 덮어쓰기일 때만. 판정은 `game.bookState` (ADR-1020) */
function bookOverwriteOf() {
    const h = heroById(state.heroUid);
    const bs = h ? SYS.game.bookState(G, h.uid) : null;
    const book = bs?.books.find(b => b.id === state.bookSel);
    if (!book || book.plan?.act !== 'learn' || book.plan.err || !bs.hero.skill || bs.hero.err) return null;
    return { h, id: book.id, old: bs.hero.skill, lv: bs.hero.lv[bs.hero.skill] ?? 0 };
}

/** 덮어쓰기 확인 창 — 무엇이 무엇으로 바뀌나 · 잃는 것 · [덮어쓰기] [취소] (§17 · ADR-1020). 상자는 해고 · 출정 확인 창과 같다 */
function bookOverwriteBody() {
    const box = el('div', 'dismiss-box');
    const o = bookOverwriteOf();
    box.appendChild(el('div', '', t('bk.overwrite.what', { name: L(o.h.name), old: L(skillInfo(o.old).name), n: o.lv + 1, skill: L(skillInfo(o.id).name) })));
    box.appendChild(el('div', 'down', t('bk.overwrite.warn')));
    const actions = el('div', 'dismiss-actions');
    const ok = el('button', 'btn danger', t('bk.overwrite'));
    ok.onclick = () => { state.modal = null; bookLearnGo(o.h, o.id); render(); };
    const no = el('button', 'btn', t('ui.cancel'));
    no.onclick = closeModal;
    actions.appendChild(ok);
    actions.appendChild(no);
    box.appendChild(actions);
    return box;
}

/** 책의 직업 — `skill.defs[id].classId`(직업 스킬은 그 직업 · 전직 스킬은 갈래의 직업) · 없으면 null(「전체」에만 선다 · ADR-1206) */
const bookClassOf = id => SYS.skill.defs[id]?.classId ?? null;
/** 책의 티어 — `skill.csv:tier`(직업 스킬은 1 · 2) · 스킬 북 제작 칸의 줄을 가른다 (ADR-1291) */
const bookTierOf = id => SYS.skill.defs[id]?.tier ?? 1;
/** 직업 줄에 서는 직업 — 책이 되는 직업 스킬이 있는 직업 · `class.csv` 행 순(확장 직업은 스킬이 없어 안 선다 · ADR-1206) */
const bookClasses = () => (D.classes ?? []).filter(c => SYS.skill.list.some(d => d.ownerKind === 'job' && d.ownerId === c.id && SYS.skill.bookable(d.id)));

/** 직업 줄 — 칸 폭이 같은 한 줄 · 고른 칸만 켜진다 · 직업 칸은 늘 서고(자리가 안 움직인다) 그 직업 것이 없으면 흐려 못 누른다 —
 *  보유 스킬북(「전체」 + 직업 · ADR-1206)과 스킬 북 제작(직업만 · ADR-1291)이 같이 쓴다. `onPick` 이 상태를 바꾸고 다시 그린다 */
function bookClassRow(ids, fil, has, onPick) {
    const row = el('div', 'segmented bk-cls');
    row.style.setProperty('--n', ids.length);
    for (const id of ids) {
        const b = el('button', `btn sm${fil === id ? ' on' : ''}`, id === 'all' ? t('bk.cls.all') : className(id));
        b.type = 'button';
        b.disabled = !has(id) && fil !== id;
        b.onclick = () => { onPick(id); render(); };
        row.appendChild(b);
    }
    return row;
}

/** 스킬정보 칸 줄 하나 (§17 · ADR-1308 · ADR-1312 — ~~가운데 글 두 줄 · 오른쪽 끝 버튼~~ ADR-1308 · ~~아랫줄 스킬 업그레이드 패널의 읽기 줄~~ ADR-1208 · 1291) — 위아래 넷:
 *  **맨 위** = 제목 띠(출처 이름 영웅 · 습득 · 전직 — ADR-1328) /
 *  **위** = 스킬 카드(`skillCardGrid` 의 그 칸 · 출처 글자 없음) + 오른쪽 이름 · 설명(카드 설명창과 같은 효과 문장 — `skillLineHtml` · 그 영웅 기준 · 지금 레벨) /
 *  **레벨 줄**(업그레이드 줄만) = 머리 `Lv.a → Lv.b`(책 레벨) + 레벨 칸마다 `이름 지금 → 다음`(`tip.js:skillLevelSteps` — 도감 레벨별 옵션과 같은 이름 · 값 · 같은 책 레벨에서 읽는다) ·
 *    상한이면 `Lv.n · 최대 레벨` 하나 (ADR-1317 — ~~「레벨이 오르면」 머리~~ ADR-1312) /
 *  **바닥** = 글 한 줄(`책 가진/드는` · 막힘 한 줄) + 오른쪽 끝 버튼. 고유(0) · 습득(1) = 그 칸의 업그레이드(`bookState.hero.up` — 가진 책이 0 권이어도 선다) ·
 *  **습득 줄은 보유 스킬북에서 고른 새 책**(`plan.act = learn`)을 받아 설명이 새 책(Lv.1) 것 · 레벨 줄 없음(처음 배우는 것이라 오르는 값이 없다) · [배우기](빈 칸) · [덮어쓰기](위험 색 · 확인 창 ADR-1020) · 파란 테두리 ·
 *  전직(2) · 책이 안 되는 고유 = 카드 · 이름 · 설명뿐(전직 스킬은 마스터리 창이 올린다). 막힘(레벨 미달 · 안 열림)은 바닥 글 한 줄 + 흐린 버튼. 판정은 `game.bookState` — 화면은 세지 않는다.
 *  **이름 줄 오른쪽 끝 = 필요 무기 칩**(설명창과 같은 `needWeaponChip` · 낀 무기가 안 맞으면 위험색) · **새 책이면 카드가 새 책 그림** ·
 *  **습득 줄의 스킬과 고유 칸 스킬이 둘 다 무기가 필요한데 맞는 무기군이 없으면 붉은 한 줄**(`bk.weaponClash` · 무기군마다 `skill.fitsWeapon`) (ADR-1319) */
/** 낀 무기의 무기군이 받는 직업 — 맨손이면 null (`skill.fitsWeapon` 의 둘째 인자 · `skillCardGrid` 와 같은 읽기) */
const wornWeaponClasses = h => {
    const worn = G?.items?.[h?.equipped?.weapon] ?? null;
    return worn ? D.weaponGroups[worn.group]?.classes ?? null : null;
};
function librarySkillCalc(skill, ctx, lvLine = null) {
    const rows = skillCalcLines(skill, ctx).map(x => `<span class="calc-row">${x}</span>`);
    if (lvLine) rows.push(`<span class="calc-row calc-lv"><span class="calc-k">${t('bk.calc.lvUp')}</span><span class="calc-lvx">${lvLine}</span></span>`);
    const calc = el('div', 'lib-slot-calc', rows.join(''));
    for (const chip of calc.querySelectorAll('[data-calc-tip]'))
        bindTipNode(chip, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${chip.dataset.calcTip}</div>`));
    return calc;
}
function libSlotRow(h, bs, i, slot, tipCtx) {
    const row = el('div', 'td-buy bk-buy lib-slot');
    // 맨 위 제목 띠 — 그 칸의 출처 이름(영웅 · 습득 · 전직 · 캐릭터 탭 카드 아래 글자와 같은 말) · 줄 폭 전체 (ADR-1328)
    const band = el('div', 'lib-slot-band', `<span class="lib-slot-src">${sourceName(i)}</span>`);
    row.appendChild(band);
    // 책 밖 막힘 — 새로 배우기 = 레벨 미달(`level`) · 책 배우기가 안 열림(`unbuilt`) / 업그레이드 = 안 열림만(영웅 레벨을 안 본다 — `upErr` · 2026-11-24 · R564)
    const gateTextOf = g => (g === 'unbuilt' ? lockLine(needText('skillbook')) : g ? tLock(`bk.err.${g}`, { n: bs.need.need }) : '');
    const gate = bs.hero.err, gateText = gateTextOf(gate);
    const upGate = bs.hero.upErr, upGateText = gateTextOf(upGate);
    const nameOf = id => L(skillInfo(id).name);
    const sel = bs.books.find(b => b.id === state.bookSel) ?? null;
    const learn = i === 1 && sel?.plan?.act === 'learn' ? sel : null;   // 습득 줄이 받는 새 책
    const up = i === 0 ? bs.hero.up?.innate : i === 1 ? bs.hero.up?.book : null;
    const cells = activeCells(h);
    const cell = cells[i];   // 그 칸의 스킬 — 낀 장비의 스킬 +n 까지 얹은 레벨(카드의 `Lv.n` 과 같다)
    // 설명 · 필요 무기가 읽는 스킬 — 새 책이면 그 책 Lv.1 · 아니면 그 칸 스킬 (ADR-1312 · 1319)
    const shown = learn ? { id: learn.id, up: 0 } : cell;
    const shownDef = shown ? SYS.skill.resolve(shown) : null;
    // 띠 오른쪽 = 그 스킬의 칩 한 줄 — 태그 → 종류 → 능력치(설명창과 같은 칩 · `skillChipsHtml`) · 새 책이면 새 책 것 · 빈 칸은 없다 (ADR-1360)
    if (shown) band.insertAdjacentHTML('beforeend', `<span class="lib-slot-chips">${skillChipsHtml(shown, tipCtx)}</span>`);
    const classes = wornWeaponClasses(h);
    const off = !!shownDef && !SYS.skill.fitsWeapon(shownDef, classes);   // 낀 무기로 못 쓴다 — 칩 위험색 · 새 책 카드 흑백
    // 레벨 줄 — 업그레이드 줄에만 선다(새 책 줄은 처음 배우는 것이라 없다) · 머리와 값은 같은 책 레벨(`up.lv`) · 상한이면 `Lv.n · 최대 레벨` 하나 (ADR-1317)
    let lvLine = null;
    let top = '<span class="muted">—</span>', sub = '', btn = null;
    if (learn) {
        // 새 책 — 배운 칸이 차 있으면 `앞 스킬 Lv.n → 새 책`(덮어쓰기) · 비었으면 새 책 이름만
        const cur = bs.hero.skill;
        top = cur ? t('bk.swap', { a: `${nameOf(cur)} Lv.${(bs.hero.lv[cur] ?? 0) + 1}`, b: nameOf(learn.id) }) : nameOf(learn.id);
        sub = gateText || `<span class="bk-need${learn.plan.err ? ' no' : ''}">${t('bk.books', { have: learn.n.toLocaleString(), need: learn.plan.need })}</span>`;
        btn = el('button', `btn sm ${cur ? 'danger' : 'primary'}`, t(cur ? 'bk.overwrite' : 'bk.learn'));
        btn.disabled = !!gate || !!learn.plan.err;
        btn.onclick = () => {
            if (cur) { openModal('bookOverwrite'); return; }   // 앞의 스킬과 그 레벨이 사라진다 — 확인 창 (ADR-1020)
            bookLearnGo(h, learn.id);
            render();
        };
        row.classList.add('picked');
    } else if (up) {
        // 그 칸의 업그레이드 — 레벨 줄 `Lv.2 → Lv.3  피해 배율 a → b` · 바닥 `책 7/10`(모자라면 붉다) · 상한이면 레벨 줄 `Lv.n · 최대 레벨` · 바닥 글 없음 (ADR-1317)
        const maxed = up.err === 'maxUp';
        top = nameOf(up.id);
        if (maxed) lvLine = `<span class="lib-slot-lv-h">${t('bk.lvMax', { n: up.lv + 1 })}</span>`;
        else {
            const pairs = skillLevelSteps(up.id, up.lv).map(s => `<span class="lib-slot-step">${s.label} <b>${t('bk.swap', { a: s.from, b: s.to })}</b></span>`).join('');
            lvLine = `<span class="lib-slot-lv-h">${t('bk.lvUp', { a: up.lv + 1, b: up.lv + 2 })}</span>${pairs || '<span class="muted">—</span>'}`;
        }
        sub = upGateText || (maxed ? ''
            : `<span class="bk-need${up.err ? ' no' : ''}">${t('bk.books', { have: up.have.toLocaleString(), need: up.need.toLocaleString() })}</span>`);
        btn = el('button', 'btn sm primary', t(maxed ? 'bk.max' : 'bk.upgrade'));
        btn.disabled = !!upGate || !!up.err;
        btn.onclick = () => { bookLearnGo(h, up.id); render(); };   // 한 번 누름 — 고를 것이 없다(줄이 대상) · 오른 레벨이 남는다 (ADR-1308)
        if (sel?.id === up.id) row.classList.add('picked');   // 보유 스킬북에서 이 칸의 책을 골랐다
    } else if (i === 1) {
        // 빈 습득 칸 — 고른 새 책이 없다 · [배우기] 흐림
        sub = gateText;
        btn = el('button', 'btn sm primary', t('bk.learn'));
        btn.disabled = true;
    } else if (cell) {
        top = L(cell.name);   // 전직 칸 · 책이 안 되는 고유 — 이름 · 설명뿐
    }
    // 새 책 — 카드를 그 책 그림으로 바꾼다(`Lv.n` 없음 · 아직 안 배웠다 · 올리면 새 책 설명창 · 낀 무기가 안 맞으면 흑백) (ADR-1319)
    if (learn) {
        const c = el('div', `sk-card${off ? ' off' : ''}`, `<span class="ico">${skillImg({ id: learn.id })}</span>`);
        bindTipNode(c, () => skillTipCard({ id: learn.id }, { ...tipCtx, off }));
        slot.querySelector('.sk-card')?.replaceWith(c);
    }
    // 위 — 카드 + 이름 줄(이름 · 오른쪽 끝 필요 무기 칩) · 설명
    const head = el('div', 'lib-slot-top');
    head.appendChild(slot);
    const desc = shown ? skillLineHtml(shown, tipCtx) : '';
    // 칩은 스킬이 있는 줄마다 — 무기가 필요 없는 스킬은 「자유」(보통 색 · 늘 맞는다) · 빈 칸은 없다 (ADR-1321)
    const need = shownDef ? needWeaponChip(shownDef, off) ?? `<i class="tip-chip need">${t('bk.weaponAny')}</i>` : null;
    head.appendChild(el('div', 'lib-slot-tx', `<span class="lib-slot-nmrow"><span class="lib-slot-nm">${top}</span>${need ?? ''}</span>${desc ? `<span class="lib-slot-desc">${desc}</span>` : ''}`));
    // 설명은 세 줄에서 자른다(칸 줄 높이 고정) — 올리면 카드와 같은 설명창이 문장 전체를 든다 (ADR-1357)
    const descEl = head.querySelector('.lib-slot-desc');
    if (descEl) bindTipNode(descEl, () => (learn ? skillTipCard({ id: learn.id }, { ...tipCtx, off }) : skillTipCard(shown, tipCtx)));
    row.appendChild(head);
    // 계산 줄 — 설명의 숫자마다 `이름 값 = 식`(밑수 · 배율 · 능력치 값과 계수 · 쿨감 · 태그 몫) · 같은 스킬 · 같은 맥락이라 설명의 숫자와 같다 (§17 · ADR-1338)
    //   레벨 줄 = 계산 줄 격자의 마지막 줄 — 업그레이드 줄만 선다(ADR-1317) · 이름 칸 「레벨업」 · 내용은 값 칸부터 줄 끝까지(위 줄의 칸 폭을 안 바꾼다 · ADR-1506).
    //   스킬이 있는 줄은 격자가 세 줄 자리(계산 둘 + 레벨 하나)를 늘 잡는다(비어도) — 영웅마다 칸 줄 높이가 같다 (ADR-1357)
    if (shown) row.appendChild(librarySkillCalc(shown, tipCtx, lvLine));
    // 고유 스킬과 무기가 다르면 붉은 한 줄 — 습득 줄(새 책 · 배운 스킬)만 · 둘 다 무기가 필요한데 둘 다 맞는 무기군이 없다 (ADR-1319)
    const innate = cells[0];
    const innDef = i === 1 && innate ? SYS.skill.resolve(innate) : null;
    if (innDef && shownDef?.needsWeapon && innDef.needsWeapon
        && !(D.weaponGroupList ?? []).some(g => SYS.skill.fitsWeapon(shownDef, g.classes) && SYS.skill.fitsWeapon(innDef, g.classes))) {
        row.appendChild(el('div', 'lib-slot-warn', t('bk.weaponClash', { name: L(innate.name) })));
    }
    // 바닥 — 글 한 줄 + 오른쪽 끝 버튼 (세 줄의 바닥이 한 높이 · 전직 줄은 없다)
    if (btn) {
        const foot = el('div', 'lib-slot-foot', `<span class="bk-buy-sub">${sub}</span>`);
        foot.appendChild(btn);
        row.appendChild(foot);
    }
    return row;
}

/** 보유 스킬북 탭 · 분해 탭의 몸 — **직업 줄**(「전체」 + 직업 · 고른 직업의 책만 · ADR-1206 · 두 탭이 같은 고른 직업) · **가진 책 칸**(그림 + 오른쪽 아래 권수 `×n` —
 *  1권도 찍는다 · 한 줄 23칸 · 순서는 창고 스킬북 탭과 같다 · 두 탭이 같은 자리 · ADR-1326). 보유 탭 칸 누르기 = 고르기(`bookSel`) — **스킬정보 습득 줄**이 새 책으로 받는다(ADR-1308).
 *  분해 탭은 직업 줄과 재고 사이에 분해함을 둔다. 책을 끌어 놓거나 누르면 한 권씩 오른다. */
function bookOwnInto(box, h, bs, cubing = false) {
    const tipCtx = h ? heroSkillCtx(h) : {};
    const ids = ['all', ...bookClasses().map(c => c.id)];
    const fil = ids.includes(state.bookCls) ? state.bookCls : 'all';
    // 직업을 바꾸면 그 직업에 없는 고른 책은 풀린다 — 안 보이는 책이 행동 줄에 남지 않게
    box.appendChild(bookClassRow(ids, fil, id => id === 'all' || bs.books.some(b => bookClassOf(b.id) === id), id => {
        state.bookCls = id;
        if (state.bookSel && id !== 'all' && bookClassOf(state.bookSel) !== id) state.bookSel = null;
    }));
    if (cubing) bookCubeInto(box, bs, tipCtx);
    const shown = fil === 'all' ? bs.books : bs.books.filter(b => bookClassOf(b.id) === fil);
    if (!shown.length) { box.appendChild(el('div', 'muted bk-empty', t('bk.none'))); return; }   // 책이 없다 · 고른 직업의 책이 없다
    const grid = el('div', `bk-grid bk-own-grid${cubing ? ' picking' : ''}`);
    for (const b of shown) {
        const bu = b.plan?.act === 'upgrade' ? b.plan.lv : null;   // 이미 가진 스킬이면 지금 레벨의 설명창 (R216) · 영웅이 없으면 `plan` 이 없다
        const tip = () => skillTipCard(bu === null ? { id: b.id } : { id: b.id, up: bu, lv: bu + 1 }, tipCtx);
        if (cubing) {
            const left = b.n - (state.bookCube.get(b.id) ?? 0);
            const add = () => {
                const count = state.bookCube.get(b.id) ?? 0;
                if (count >= b.n) return false;
                if (!count && state.bookCube.size >= BOOK_CUBE_LIMIT) { flash('ch.sel.full'); return false; }
                state.bookCube.set(b.id, count + 1);
                hideTip();
                return true;
            };
            const cell = bookCell(b.id, false, tip, () => { if (!formDragEnded && add()) render(); }, `<span class="inv-lv">×${left}</span>`, 'button');
            cell.type = 'button';
            cell.dataset.book = b.id;
            cell.setAttribute('aria-label', L(skillInfo(b.id).name));
            cell.disabled = !left;
            // 책을 끄는 손짓을 브라우저의 관성 스크롤로 처리하면 다음 버튼 탭이 소모된다.
            cell.addEventListener('touchmove', ev => ev.preventDefault(), { passive: false });
            bindCardDrag(cell, '.bk-cube', (_target, ev) => {
                if (!add()) return false;
                if (ev.pointerType !== 'touch') return true;
                // touchend가 원래 책 칸에 도착한 뒤 목록을 교체한다.
                requestAnimationFrame(render);
                return false;
            }, ev => dropMark(dropUnder(ev, cell, '.bk-cube')));
            grid.appendChild(cell);
            continue;
        }
        grid.appendChild(bookCell(b.id, state.bookSel === b.id, tip,
            () => { state.bookSel = state.bookSel === b.id ? null : b.id; render(); },
            `<span class="inv-lv">×${b.n}</span>`));
    }
    if (cubing) grid.dataset.keep = 'library-salvage-stock';
    box.appendChild(grid);
}

/** 도서관 분해 탭의 함을 비운다 — 아랫줄 탭을 옮길 때 · 도서관을 떠날 때 · [취소]. 함에 오른 책은 제자리(아무것도 안 사라졌다) (§17 · ADR-1304 · ADR-1326) */
function clearBookCube() {
    state.bookCube.clear();
}

const BOOK_CUBE_LIMIT = 20;   // 한 번에 올릴 수 있는 책 종류 수

function bookCubeRow(id, have, tipCtx, onEdit) {
    const name = L(skillInfo(id).name);
    const row = el('div', 'bk-cube-row');
    const icon = el('span', 'inv-cell filled bk-buy-ico', `<span class="inv-icon">${skillImg(skillInfo(id))}</span>`);
    bindTipNode(icon, () => skillTipCard({ id }, tipCtx));
    const label = el('span', 'bk-cube-name');
    label.textContent = name;
    label.title = name;
    const qty = el('div', 'fg-sy-qty');
    const input = el('input', 'set-nick fg-sy-n');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = '1';
    input.max = String(have);
    input.required = true;
    input.value = String(state.bookCube.get(id));
    input.setAttribute('aria-label', `${name} · ${t('fg.synth.qty')}`);

    const step = (text, value) => {
        const button = el('button', 'btn sm fg-sy-step', text);
        button.onclick = () => { input.value = String(value()); edit(); };
        return button;
    };
    const minus = step('−', () => state.bookCube.get(id) - 1);
    const plus = step('+', () => state.bookCube.get(id) + 1);
    const max = step(t('fg.synth.all'), () => have);
    const remove = el('button', 'btn sm bk-cube-remove', '×');
    remove.title = t('bk.cube.remove', { name });
    remove.setAttribute('aria-label', remove.title);
    remove.onclick = () => { state.bookCube.delete(id); render(); };

    // 숫자를 편집하는 중에는 화면을 다시 그리지 않아 포커스와 캐럿을 지킨다.
    function syncSteps() {
        const n = state.bookCube.get(id);
        minus.disabled = n <= 1;
        plus.disabled = max.disabled = n >= have;
    }
    function edit() {
        if (input.validity.valid) state.bookCube.set(id, input.valueAsNumber);
        syncSteps();
        onEdit(id, have - state.bookCube.get(id));
    }
    input.oninput = edit;
    input.onblur = () => {
        if (!input.validity.valid) { input.value = String(state.bookCube.get(id)); edit(); }
    };
    input.onkeydown = ev => { if (ev.key === 'Enter') input.blur(); };
    syncSteps();
    const total = el('span', 'bk-cube-total', `/ ${have.toLocaleString()}`);
    total.title = t('cn.owned', { n: have.toLocaleString() });
    qty.append(minus, input, total, plus, max);
    row.append(icon, label, qty, remove);
    return row;
}

/** 직업 필터 아래의 분해함. 올린 권수만 미리 보고, 확정할 때 재고와 조각을 한 번에 정산한다. */
function bookCubeInto(body, bs, tipCtx) {
    const owned = new Map(bs.books.map(b => [b.id, b.n]));
    for (const [id, n] of state.bookCube) {
        const have = owned.get(id) ?? 0;
        if (!have) state.bookCube.delete(id);
        else if (n > have) state.bookCube.set(id, have);
    }

    const box = el('div', 'td-buy bk-buy bk-cube');
    const rows = el('div', 'bk-cube-list');
    rows.dataset.keep = 'library-salvage-rows';
    const foot = el('div', 'bk-cube-foot');
    const gain = el('span', 'bk-cube-gain');
    const go = el('button', 'btn sm primary');
    const clear = el('button', 'btn sm', t('ch.sel.cancel'));
    function preview() {
        const pv = SYS.game.bookSalvagePreview(G, Object.fromEntries(state.bookCube));
        gain.textContent = t('bk.salv.gain', { n: pv.shards.toLocaleString() });
        go.textContent = pv.n ? t('bk.cube.go', { n: pv.n.toLocaleString() }) : t('ch.sel.go');
        go.disabled = !!pv.err || !!rows.querySelector('input:invalid');
        clear.disabled = !state.bookCube.size;
    }
    const onEdit = (id, left) => {
        const cell = body.querySelector(`.bk-own-grid [data-book="${CSS.escape(id)}"]`);
        if (cell) { cell.disabled = !left; cell.querySelector('.inv-lv').textContent = `×${left}`; }
        preview();
    };
    if (!state.bookCube.size) {
        const empty = el('div', 'bk-cube-empty');
        empty.append(el('span', 'inv-cell bk-buy-ico'), el('span', '', t('bk.cube.drop')));
        rows.appendChild(empty);
    }
    for (const id of [...state.bookCube.keys()].reverse()) rows.appendChild(bookCubeRow(id, owned.get(id), tipCtx, onEdit));
    go.onclick = () => {
        const r = SYS.game.salvageBooks(G, Object.fromEntries(state.bookCube));
        if (!r.ok) flashErr('bk', r.err, 'book_salvage');
        else {
            clearBookCube();
            save();
            flash('bk.cube.done', { n: r.n.toLocaleString(), s: r.shards.toLocaleString() });
        }
        hideTip(); render();
    };
    clear.onclick = () => { clearBookCube(); hideTip(); render(); };
    const actions = el('div', 'bk-cube-btns');
    actions.append(clear, go);
    foot.append(gain, actions);
    box.append(rows, foot);
    body.appendChild(box);
    preview();
}

/* 세부 옵션의 표기 규칙(감쇠율 · 저항 상한 · 단위 · 대표 3줄)과 줄 조립은 `tip.js` 에 산다 [2026-09-14] — 유닛 툴팁도 같은 행을 그리게 되어
   한 곳으로 모았다 (`sheetPages` · `sheetRowsHtml` · SCREEN_DESIGN §2 「유닛 툴팁 규격」 · ADR-0114) */

/** 설명창 맥락의 밑수 범위 — 공격력은 무기군이 정한 채널 하나 · 회복 밑수는 마법 공격력 (R90 — 둘 다 `{min, max}` · INTERFACE §2-8) */
const rangeCtx = cb => {
    const atk = cb.atk_physical ?? cb.atk_magic;
    return { atkMin: atk?.min, atkMax: atk?.max, matkMin: cb.atk_magic?.min, matkMax: cb.atk_magic?.max };
};

/** 「착용 중」 카드의 스킬 칸 맥락 — 그 영웅의 **지금 값** (§6 · ADR-0139). 페이퍼돌 · 가방 비교 · 유닛 툴팁 장비 hover 가 같이 쓴다 */
const heroSkillCtx = h => {
    const cb = combatOf(h);
    return { period: cycleOf(h), ...rangeCtx(cb), hpMax: cb.hp_max, atkType: cb.attack_type, stats: h.stats, cdr: cb.cooldown_reduction, coolMinus: cb.option_fx?.coolMinus ?? 0, skillTags: cb.option_fx?.skillTags, atkPct: cb.atk_pct_sum, healOut: cb.option_fx?.healOut };
};

/**
 * 영웅 툴팁 장비 hover도 캐릭터 탭 페이퍼돌과 **같은** 「착용 중」 아이템 카드 한 장이다 (ADR-0182) — 스킬 칸까지 같다 [2026-09-23 사용자 지시 · ADR-0312].
 * 이 카드는 Alt 를 누른 채로만 뜨므로 스킬 칸은 식이 선 모양으로 선다 — 캐릭터 탭에서 Alt 를 누른 것과 같다. 몬스터 장비 카드(`monsterItemTipOf`)도 같다
 */
function equippedItemTipCard(h, item) {
    if (!h || !item) return null;
    return tipCard(item, t('tip.equipped'), [], heroSkillCtx(h), { level: h.level });
}

/** ②-3·4 세부 옵션 1·2 — 1 = 늘 먹는 것 · 2 = 조건부, 묶음 사이 간격 · 스크롤 없이 (2026-09-27 · ADR-0381). 물리 방어 행은 감쇠율을 병기한다 */
function detailPanels(h) {
    const c = combatOf(h);
    // 두 쪽 · 묶음 · 행 목록 · 줄 조립은 유닛 툴팁의 두 열과 같은 함수다 (tip.js:sheetPages · SCREEN_DESIGN §2 「유닛 툴팁 규격」 · ADR-0115)
    return sheetPages().map((rows, pi) => {
        const p = el('div', 'panel');
        p.appendChild(el('h2', '', t('ch.detail.hn', { n: pi + 1 })));   // 제목은 이름뿐 · `?` 없음 (ADR-1365)
        const list = el('div', 'cs-scroll');
        list.dataset.sheet = String(pi);   // 보관 칸 미리보기가 이 목록을 그 자리에서 다시 쓴다 (ADR-0619)
        list.innerHTML = sheetRowsHtml(rows, c);
        bindStatTips(list);   // 값이 `—` 인 줄도 — 비어 있는 축이 다음 장비의 자리다 (ADR-0581)
        p.appendChild(list);
        return p;
    });
}

/**
 * 세부 옵션 미리보기 [2026-10-14 · SCREEN_DESIGN §6 「세부 옵션 1 · 2」 · ADR-0619] — 보관 칸에 올린 동안 두 목록을 「끼면」 시트로 **그 자리에서** 다시 쓴다.
 * 바뀐 줄은 방향 색(`sheetRowsHtml` 의 견줄 시트 · `formula.statBetter`) · `it` 이 없으면 지금 값으로 되돌린다.
 * 「통째로 다시 그린다」의 예외다 — 올린 동안의 표시라 상태가 아니고(Alt 카드를 그 자리에서 다시 짓는 것과 같은 종류) 다음 `render()` 가 지운다.
 * 목록(`.cs-scroll[data-sheet]`)이 없는 화면은 할 일이 없다
 */
function previewSheet(h, it) {
    const lists = document.querySelectorAll('.cs-scroll[data-sheet]');
    if (!lists.length || !h) return;
    const now = combatOf(h);
    const shown = it ? combatWith(h, it) : now;
    const pages = sheetPages();
    lists.forEach(list => {
        list.innerHTML = sheetRowsHtml(pages[+list.dataset.sheet], shown, it ? now : null);
        bindStatTips(list);
    });
}

/* ── 보관 (③ 아이템) ── */

/** 보고 있는 인벤토리의 부대 번호 — 부대 버튼이 고른 것(ADR-0521) · 열린 편성 수 안으로 자른다 */
const invNo = () => Math.min(Math.max(1, state.invNo), G.presets.length);
/** 보고 있는 인벤토리 — 읽기만 한다 */
const invBag = () => SYS.game.bagOf(G, invNo()) ?? [];

/** 분해함을 닫는다 [ADR-0184 · ADR-0673] — 탭을 떠날 때와 [취소] · `Esc` 뒤에 부른다. 함에 오른 것은 제자리(아무것도 안 사라졌다) · 필터도 비운다 */
function clearBagSel() {
    state.bagSelMode = false;
    state.bagSortMode = null;
    state.bagSel.clear();
    state.cubeAuto.clear();
    for (const s of Object.values(state.cubeF)) s.clear();
    state.itemMenu = null;   // 우클릭 메뉴도 탭 밖으로 안 샌다 (ADR-0451)
    state.itemPick = null;   // 고른 칸도 탭 밖으로 안 샌다 · 분해함을 열 때도 걷힌다 (ADR-1306)
}

/** 보관 칸이 향하는 영웅 — 관전에서 아레나 빈 곳을 눌러 비웠으면 없다(카드를 다시 누를 때까지 · ADR-0849) · 그 밖은 고른 영웅 */
const bagHero = () => (state.btNoPick ? null : heroById(state.heroUid));

const BAG_ROWS = 3;   // 보관 격자의 줄 수 — 가방 높이가 원정 화면과 같고 안 줄어든다(ADR-0384)
/** 보관 — **왼쪽 창고 / 오른쪽 인벤토리 두 칸** [2026-09-11 사용자 확정 · SCREEN_DESIGN §6 · item_design §1].
 *  **갈래 탭은 없다 — 장비만 든다** [2026-09-21 · ADR-0188]. 재료(가루 · 낙인)는 셸 머리의 자원 줄이 이미 찍고 있어
 *  같은 값을 두 번 보여주던 칸이었다. 드롭이 쌓이는 곳은 인벤토리 하나뿐이고(압력은 그쪽이 든다) 창고는 **유저가 옮긴 것만** 든다 */
function itemsPanel(h, { onPick = null, selUid = null, selUids = null } = {}) {
    const row = el('div', 'bag-row');
    // **줄은 3 으로 박고 열은 칸 수가 정한다** — 열 = 상한 ÷ 3 · 두 칸이 열 수만큼 폭을 나눠 가져 칸 크기가 같다(style.css `.bag-row`)
    const lim = SYS.game.limitsOf(G);
    for (const where of ['stash', 'bag']) {
        const p = storagePanel(h, where, { onPick, selUid, selUids });
        p.style.setProperty('--cols', String(Math.ceil(lim[where] / BAG_ROWS)));
        row.appendChild(p);
    }
    // 분해함은 보관 줄 바로 위 가운데에 뜬다 — 보관 칸을 안 덮는다(칸을 눌러 올리는 손짓이 본체다 · ADR-0673)
    if (state.bagSelMode) row.appendChild(salvageCube(h));
    return row;
}

const CUBE_COLS = 10, CUBE_ROWS = 4;   // 분해함 격자 — 가로 10 × 세로 4 [2026-11-12 사용자 지시 · ADR-1063 — 옛 6 × 4 ADR-0934 · 4 × 4 ADR-0673] · 한 번에 이만큼만 오른다(통째 정리는 자동 분해의 몫) · 열 수는 style.css `.salv-grid` 와 같이 고친다
const cubeCap = () => CUBE_COLS * CUBE_ROWS;

/** 베이스 옵션의 굴린 값(비율) — 무기 「무기 데미지 +%」 · 방어구 「방어력 +%」 줄. 베이스 줄이 없으면(반지 · 목걸이) null */
const fixedOf = it => (it.affixes ?? []).find(a => a.src === 'fixed' && (a.stat === 'atk_pct' || a.stat === 'armor_def_pct'))?.v ?? null;

/**
 * 분해함 필터 세 열 — **등급 · 레벨 · 베이스** [2026-10-20 · SCREEN_DESIGN §6 · ADR-0673]. 묶음 하나 = `{key, label, has}`.
 * 레벨 = 아이템 구간 폭(무기 피해 · 방어구 방어력이 오르는 구간)으로 만렙까지 · 그 위(등급 보정으로 넘는 ilvl)는 하나로 (ADR-0447 의 구간 그대로).
 * 베이스 = 베이스 옵션 값을 `salvage_pick_fixed_step` 폭으로 두 베이스 옵션의 위끝까지 — 베이스 줄이 없는 것은 어느 구간에도 안 든다
 */
function cubeCols() {
    const B = D.balance;
    const lv = [];
    for (let lo = 1; lo <= B.hero_level_cap; lo += B.weapon_atk_band_levels) {
        const hi = Math.min(lo + B.weapon_atk_band_levels - 1, B.hero_level_cap);
        lv.push({ label: `${lo}~${hi}`, has: it => it.ilvl >= lo && it.ilvl <= hi });
    }
    lv.push({ label: `${B.hero_level_cap + 1}+`, has: it => it.ilvl > B.hero_level_cap });
    const top = Math.max(B.weapon_fixed_atk_pct_max, B.armor_fixed_def_pct_max), step = B.salvage_pick_fixed_step;
    const fx = [];
    for (let k = 0; k * step < top - 1e-9; k++) {
        const lo = k * step, hi = Math.min(lo + step, top), last = hi >= top - 1e-9;
        fx.push({ label: `~${Math.round(hi * 100)}%`, has: it => { const v = fixedOf(it); return v != null && (k === 0 || v > lo + 1e-9) && (last || v <= hi + 1e-9); } });
    }
    return [
        { id: 'rarity', head: t('ch.sel.byRarity'), opts: Object.entries(M.RARITY).map(([id, r]) => ({ key: id, label: L(r), color: r.color, has: it => it.rarity === id })) },
        { id: 'ilvl', head: t('ch.sel.byLevel'), opts: lv.map((o, i) => ({ key: i, ...o })) },
        { id: 'fixed', head: t('ch.sel.byFixed'), opts: fx.map((o, i) => ({ key: i, ...o })) },
    ];
}

/** 필터가 함에 올릴 것(`cubeSync` · ~~[올리기]~~ ADR-0695) — 보고 있는 인벤토리(창고는 안 건드린다 · ADR-0521)의 잠기지 않은 것 중 필터에 맞고 아직 함에 없는 것을 **낮은 것부터**.
 *  열 안은 「또는」 · 열끼리는 「그리고」 · 안 고른 열은 조건 없음. 낮은 것 = 등급(`mock.js:RARITY` 순서) → 아이템 레벨 → 베이스 옵션 값 */
function cubeCandidates(cols) {
    const order = Object.keys(M.RARITY);
    const hit = it => cols.every(c => {
        const on = state.cubeF[c.id];
        return !on.size || c.opts.some(o => on.has(o.key) && o.has(it));
    });
    return invBag().map(itemOf).filter(it => it && !it.locked && !it.box && !state.bagSel.has(it.uid) && hit(it))
        .sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity) || a.ilvl - b.ilvl || (fixedOf(a) ?? -1) - (fixedOf(b) ?? -1));
}

/**
 * 필터를 누르면 함이 바로 따라온다 [2026-10-21 사용자 「일반/매직 이런거 클릭하면 거기에 해당하는 아이템들이 위 상자에 보이도록」 · SCREEN_DESIGN §6 · ADR-0695] —
 * 필터가 올렸던 것(`cubeAuto`)을 내리고 지금 필터에 맞는 것을 낮은 것부터 남은 칸만큼 올린다. 매번 처음부터 고르므로 **누른 순서와 무관**하다.
 * 손으로 올린 것은 그대로 · 고른 묶음이 하나도 없으면 아무것도 안 올린다(안 고른 열 = 조건 없음이라 그대로면 인벤토리 전부가 걸린다)
 */
function cubeSync(cols) {
    for (const uid of state.cubeAuto) state.bagSel.delete(uid);
    state.cubeAuto.clear();
    if (!Object.values(state.cubeF).some(s => s.size)) return;
    for (const it of cubeCandidates(cols).slice(0, cubeCap() - state.bagSel.size)) {
        state.bagSel.add(it.uid);
        state.cubeAuto.add(it.uid);
    }
}

/** 함에서 내린다 — 제자리로 돌아간다. 필터가 올린 것이었으면 그 표시도 뗀다 */
function cubeDrop(uid) {
    state.bagSel.delete(uid);
    state.cubeAuto.delete(uid);
}

/** 함에 올린다 · 이미 올라 있으면 내린다 — 보관 칸 클릭이 부른다. 잠긴 것 · 찬 함은 플래시만 (ADR-0673) */
function cubeToggle(it) {
    if (state.bagSel.has(it.uid)) { cubeDrop(it.uid); return; }
    if (it.box) { flash('ch.err.sealed'); return; }   // 열지 않은 상자는 분해함에 안 오른다 (ADR-0731)
    if (it.locked) { flash('ch.sel.lockedNo'); return; }
    if (state.bagSel.size >= cubeCap()) { flash('ch.sel.full'); return; }
    state.bagSel.add(it.uid);
}

/**
 * 분해함 [2026-10-20 사용자 지시 「호라드림함같은 창 · 4x4 · 화면 가운데 · 아이템창 방해 x · 고정수치가 높은 값들을 살리는 로직」 · SCREEN_DESIGN §6 · ADR-0673].
 * 왼쪽 = 필터 세 열 · 오른쪽 = 6×4 격자(ADR-0934) · [분해하기] · [취소].
 * 필터 버튼은 체크 토글이고 **누르면 함이 바로 따라온다**(`cubeSync` · 2026-10-21 · ADR-0695 — ~~함을 바로 안 바꾸고 [올리기]가 적용~~ ADR-0673).
 * [분해하기] 뒤에는 함이 비고 **필터도 풀린다** — 켜 두면 다음 한 함이 저절로 차 [분해하기] 두 번 누름에 안 본 묶음이 녹는다. 잠긴 것은 처음부터 안 오른다(건너뛸 일이 없다)
 */
const salvageMaterialText = mats => Object.entries(mats ?? {}).filter(([, n]) => n > 0).map(([id, n]) => `${resName(id)} +${n.toLocaleString()}`).join(' · ');
function salvageCube(h) {
    const box = el('div', 'salv-cube');
    box.appendChild(helpHeading('div', 'salv-title', t('ch.sel.title'), 'salvage'));
    const body = el('div', 'salv-body');

    const left = el('div', 'salv-left');
    const cols = cubeCols();
    const open = invBag().map(itemOf).filter(it => it && !it.locked && !it.box);   // 꺼진 채 서는 판정 — 그 묶음에 올릴 것이 하나도 없나 · 열지 않은 상자는 안 센다
    const fl = el('div', 'salv-filters');
    for (const c of cols) {
        const col = el('div', 'salv-col');
        col.appendChild(el('span', 'salv-k', c.head));
        for (const o of c.opts) {
            const on = state.cubeF[c.id].has(o.key);
            const b = el('button', `btn sm toggle${on ? ' on' : ''}`, o.label);
            b.disabled = !on && !open.some(o.has);
            // 등급 색 — 크래프트엔 `--rarity-*` 토큰이 없어 인라인이다 · 꺼진 버튼엔 안 칠한다(밝은 등급 색이 흐림을 덮어 켜진 것처럼 읽혔다)
            if (o.color && !b.disabled) b.style.color = o.color;
            b.onclick = () => {
                if (on) state.cubeF[c.id].delete(o.key); else state.cubeF[c.id].add(o.key);
                cubeSync(cols);   // 함이 바로 따라온다 (ADR-0695)
                render();
            };
            col.appendChild(b);
        }
        fl.appendChild(col);
    }
    left.appendChild(fl);
    body.appendChild(left);

    const right = el('div', 'salv-right');
    const grid = el('div', 'salv-grid');
    const inCube = [...state.bagSel].map(itemOf).filter(Boolean);
    for (let i = 0; i < cubeCap(); i++) {
        const it = inCube[i];
        const cell = el('div', `inv-cell${it ? ' filled' : ''}`);
        if (it) {
            cell.style.borderColor = rarity(it.rarity).color;
            const up = upShown(it);
            cell.innerHTML = `<span class="inv-icon">${itemImg(it)}</span>`
                + (up > 0 ? `<span class="inv-up">+${up}</span>` : '')
                + `<span class="inv-lv">${t('ch.itemLv', { n: it.ilvl })}</span>`;
            if (it.rarity === 'unique') cell.classList.add('shine');
            // 장착 대상이 없으면(관전에서 비웠다 · ADR-0849) 비교 없이 그 아이템 카드만 — 보관 칸과 같다
            bindTip(cell, it, h ? { compare: itemOf(h.equipped[SYS.game.equipTarget(h, it)]), hero: h } : {});
            cell.onclick = () => { hideTip(); cubeDrop(it.uid); render(); };   // 제자리로 돌아간다
        }
        grid.appendChild(cell);
    }
    right.appendChild(grid);

    const foot = el('div', 'salv-foot');
    const go = el('button', 'btn sm primary', t('ch.sel.go'));
    go.disabled = !inCube.length;
    go.onclick = () => {
        const preview = SYS.game.salvagePreview(G, inCube.map(it => it.uid));
        let n = 0;
        for (const it of inCube) {
            const r = SYS.game.salvage(G, it.uid);
            if (r.ok) n++;
        }
        if (n) { flash('ch.sel.salvagedMats', { n, mats: salvageMaterialText(preview.mats) }); save(); }
        // 함은 열린 채 비고 **필터도 풀린다** — 다음 묶음은 필터를 다시 누른다(두 번째 [분해하기]는 빈 함이다 · ADR-0695)
        state.bagSel.clear();
        state.cubeAuto.clear();
        for (const s of Object.values(state.cubeF)) s.clear();
        render();
    };
    const cx = el('button', 'btn sm', t('ch.sel.cancel'));
    cx.onclick = () => { clearBagSel(); render(); };
    foot.appendChild(go);
    foot.appendChild(cx);
    right.appendChild(foot);
    body.appendChild(right);
    box.appendChild(body);
    return box;
}

/**
 * 자동 분해 창 [2026-09-21 · SCREEN_DESIGN §6 · **2026-10-22 개편 ADR-0717** · **2026-11-16 등급 줄 ADR-1207** · item_design §6-5 · R316 · R509] — **부대 하나의 규칙**.
 * 속은 넷 — ① 프리셋 줄(칸 고르개 · [불러오기] · [저장] — 둘 다 복사) ② 레벨 조건([안 봄] · 단계 버튼 · 지금 기준 레벨)
 * ③ 등급 줄(다섯 칸 — 일반 보존 · 베이스 · 분해 / 매직 ~ 레전더리 보존 · 단어 · 분해) + 문턱 줄(베이스 · 단어 고르개 둘 — ADR-1207) ④ 미리보기(걸리는 장비 그림 · [지금 인벤토리에 적용] 두 번) · 최근 분해.
 * 전부 **누르는 즉시 먹는다**(저장 버튼 없음 · 인벤토리의 것은 그대로 · 다음 드롭부터). 부대 = `state.salvNo`(여는 쪽이 정한다 — 인벤토리 = 보고 있는 부대 · 출정 창 = 고른 편성).
 * 규칙 문장(「모두 만족해야 보존」 · 「유니크 · 크래프트는 언제나 보존」)은 창에 없다 — 도움말(`ch.salvageHint`)이 든다.
 * 인벤토리 칸을 흐리게 하는 미리보기는 없다 — 창 바탕이 인벤토리를 덮는다. 걸리는 것은 창 안 그림 줄이 보여 준다
 */
const SALV_TH_STEP = 0.1;   // 베이스 문턱 −/+ 한 번 = 10%p (ADR-0717 · ADR-1207)
const SALV_SHOW = 12;       // 미리보기 그림 줄에 세우는 수 — 넘치면 끝에 `+k` (창 폭 소관)
const salvNoOf = () => state.salvNo ?? invNo();
const salvGapText = g => (g === 0 ? t('ch.auto.lvGap0') : t('ch.auto.lvGap', { g: -g }));

/** 창 머리 — 「자동 분해 · Party I」 (§6 · ADR-0717) */
function autoSalvageHead() {
    return helpHeading('h2', '', t('ch.auto.hNo', { p: t('pt.preset', { n: M.roman(salvNoOf()) }) }), 'auto_salvage');
}

/** 장비 그림 칸 — 가방 칸과 같은 그림 · 테두리 · 레벨 배지 · 툴팁(탐험 결과 카드 칸과 같은 조립 · `exResultBody`) */
function salvItemCell(it) {
    const cell = el('div', 'inv-cell filled');
    cell.style.borderColor = rarity(it.rarity).color;
    cell.innerHTML = `<span class="inv-icon">${itemImg(it)}</span><span class="inv-lv">${t('ch.itemLv', { n: it.ilvl })}</span>`;
    if (it.rarity === 'unique') cell.classList.add('shine');
    bindTip(cell, it);
    return cell;
}

function autoSalvageBody() {
    const no = salvNoOf();
    const v = SYS.game.salvageView(G, no);
    const box = el('div', 'asv-box');
    if (!v) return box;
    // 알아서 분해가 안 열렸으면(창고 r3 · `auto_salvage`) 창 몸을 잠김 베일로 덮는다 — 창은 도구 줄 버튼이 안 열어 `?dev=salv` 밖에선 안 선다 (R571 · ADR-1370)
    if (!SYS.game.hasFeature(G, 'auto_salvage')) { box.classList.add('lock-host'); box.appendChild(lockVeil('auto_salvage')); }
    const done = () => { state.autoArm = false; save(); render(); };

    // ① 프리셋 — 칸 고르개(빈 칸은 흐리다) + [불러오기](빈 칸이면 꺼짐) · [저장] — 결과는 플래시
    const pRow = el('div', 'asv-row');
    pRow.appendChild(el('span', 'auto-k', t('ch.auto.preset')));
    const cur = Math.min(Math.max(1, state.salvSlot ?? 1), v.slots.length);
    pRow.appendChild(segmented(v.slots.map(s => ({ id: s.slot, label: String(s.slot), cls: s.empty ? 'asv-empty' : '' })), cur,
        id => { state.salvSlot = id; render(); }));
    const ld = el('button', 'btn sm', t('ch.auto.load'));
    ld.disabled = !!v.slots[cur - 1]?.empty;
    ld.onclick = () => { if (SYS.game.loadSalvageSlot(G, no, cur).ok) flash('ch.auto.loaded', { n: cur }); done(); };
    const sv = el('button', 'btn sm', t('ch.auto.save'));
    sv.onclick = () => { if (SYS.game.saveSalvageSlot(G, no, cur).ok) flash('ch.auto.saved', { n: cur }); done(); };
    pRow.append(el('span', 'tools-push'), ld, sv);   // 버튼 둘은 줄 오른쪽 끝 — 빈 칸이 민다(보관 도구 줄과 같은 장치)
    box.appendChild(pRow);

    // ② 레벨 조건 — [안 봄] + `−5` `−1` 값 `+1` `+5` + 지금 기준 레벨. 안 봄일 때 단계 버튼은 첫 값(CSV)으로 켠다
    const lRow = el('div', 'asv-row');
    lRow.appendChild(el('span', 'auto-k', t('ch.auto.lv')));
    const lv = el('div', 'lv-row');
    const off = el('button', `btn sm toggle${v.lvGap === null ? ' on' : ''}`, t('ch.auto.lvOff'));
    off.onclick = () => { SYS.game.setSalvageLevel(G, no, null); done(); };
    lv.appendChild(off);
    const step = d => {
        const b = el('button', 'btn sm lv-btn', d > 0 ? `+${d}` : `−${-d}`);
        const next = v.lvGap === null ? D.balance.auto_salvage_lv_gap_default : Math.max(-D.balance.hero_level_cap, Math.min(0, v.lvGap + d));
        b.disabled = v.lvGap !== null && next === v.lvGap;
        b.onclick = () => { SYS.game.setSalvageLevel(G, no, next); done(); };
        return b;
    };
    lv.append(step(-5), step(-1));
    lv.appendChild(el('span', `lv-val auto-val${v.lvGap !== null ? ' up' : ''}`, v.lvGap === null ? t('ch.auto.lvOff') : salvGapText(v.lvGap)));
    lv.append(step(1), step(5));
    if (v.lvGap !== null) lv.appendChild(el('span', 'asv-at', v.keepFrom === null ? '—' : t('ch.itemLv', { n: Math.max(1, v.keepFrom) })));
    lRow.appendChild(lv);
    box.appendChild(lRow);

    // ③ 등급 줄 — 머리 = 등급 이름(등급 색) · 칸 = 모드 글자(누를 때마다 그 칸의 모드 순서로 돈다 — 일반 보존 → 베이스 → 분해 ·
    //   매직 ~ 레전더리 보존 → 단어 → 분해) · 부위 열 · 일괄 머리는 없다 (§6 · ADR-1207 — ADR-0717 의 격자를 대체)
    const grid = el('div', 'asv-grid');
    grid.style.setProperty('--asv-cols', v.rows.length);
    for (const r of v.rows) {
        const h = el('span', 'asv-head', L(rarity(r.rarity)));
        h.style.color = rarity(r.rarity).color;
        grid.appendChild(h);
    }
    for (const r of v.rows) {
        const b = el('button', `btn sm asv-cell ${r.mode}`, t(`ch.auto.m.${r.mode}`));
        b.onclick = () => { SYS.game.setSalvageCell(G, no, r.rarity, r.modes[(r.modes.indexOf(r.mode) + 1) % r.modes.length]); done(); };
        grid.appendChild(b);
    }
    box.appendChild(grid);

    // 문턱 줄 — 「베이스」 `−` 150% `+`(일반 칸의 조건 · 부대에 하나) · 「단어」 고르개 둘 [위 | 가운데 이상] · [하나라도 | 모두](매직 ~ 레전더리 칸의 조건)
    const tRow = el('div', 'asv-row');
    tRow.appendChild(el('span', 'auto-k', t('ch.auto.m.base')));
    const th = el('div', 'asv-th');
    const mk = d => {
        const b = el('button', 'btn sm asv-th-btn', d > 0 ? '+' : '−');
        const next = Math.max(0, Math.min(v.baseMax, v.base + d * SALV_TH_STEP));
        b.disabled = Math.abs(next - v.base) < SALV_TH_STEP / 2;
        b.onclick = () => { SYS.game.setSalvageBase(G, no, next); done(); };
        return b;
    };
    th.append(mk(-1), el('span', 'asv-th-val', `${Math.round(v.base * 100)}%`), mk(1));
    tRow.appendChild(th);
    tRow.appendChild(el('span', 'auto-k', t('ch.auto.m.word')));
    tRow.appendChild(segmented([{ id: 1, label: t('ch.auto.wTop') }, { id: 2, label: t('ch.auto.wMid') }], v.word.rank,
        id => { SYS.game.setSalvageWord(G, no, id, v.word.all); done(); }));
    tRow.appendChild(segmented([{ id: 0, label: t('ch.auto.wAny') }, { id: 1, label: t('ch.auto.wAll') }], v.word.all ? 1 : 0,
        id => { SYS.game.setSalvageWord(G, no, v.word.rank, id === 1); done(); }));
    box.appendChild(tRow);

    // ④ 미리보기 — 걸리는 장비 그림 줄 + [지금 인벤토리에 적용]. 첫 누름이 그 자리를 확인 줄로 바꾼다 · 걸리는 것이 없으면 꺼진다 · 이 부대만 · 잠근 것 제외
    const pv = SYS.game.autoSalvagePreview(G, no);
    const prev = el('div', 'asv-sec');
    prev.appendChild(el('div', 'asv-sub', t('ch.auto.previewMats', { n: pv.n, mats: salvageMaterialText(pv.mats) })));
    const strip = el('div', 'inv-cells asv-strip');
    for (const uid of pv.uids.slice(0, SALV_SHOW)) strip.appendChild(salvItemCell(G.items[uid]));
    if (pv.uids.length > SALV_SHOW) strip.appendChild(el('span', 'asv-more', `+${pv.uids.length - SALV_SHOW}`));
    if (pv.uids.length) prev.appendChild(strip);
    const act = el('div', 'auto-act');
    if (state.autoArm && pv.n > 0) {
        act.appendChild(el('span', 'auto-confirm', t('ch.auto.confirm', { n: pv.n })));
        const ok = el('button', 'btn sm primary', t('ch.auto.ok'));
        ok.onclick = () => {
            const r = SYS.game.applyAutoSalvage(G, no);
            if (r.n) { flash('ch.sel.salvagedMats', { n: r.n, mats: salvageMaterialText(r.mats) }); save(); }
            state.autoArm = false;
            render();
        };
        const cx = el('button', 'btn sm', t('ch.sel.cancel'));
        cx.onclick = () => { state.autoArm = false; render(); };
        act.append(ok, cx);
    } else {
        const ap = el('button', 'btn sm', t('ch.auto.apply'));
        ap.disabled = pv.n === 0;
        ap.onclick = () => { state.autoArm = true; render(); };
        act.appendChild(ap);
    }
    prev.appendChild(act);
    box.appendChild(prev);

    // 최근 분해 — 이 부대에서 드롭 순간에 녹은 것의 사본 · 최신이 왼쪽 · 읽는 자리
    const log = el('div', 'asv-sec');
    log.appendChild(el('div', 'asv-sub', t('ch.auto.log')));
    if (!v.log.length) log.appendChild(el('span', 'muted', t('ch.auto.logNone')));
    else {
        const ls = el('div', 'inv-cells asv-strip');
        for (const it of v.log) ls.appendChild(salvItemCell(it));
        log.appendChild(ls);
    }
    box.appendChild(log);
    return box;
}

/**
 * 출정 창 「들고 가는 것」의 자동 분해 칸 [2026-10-22 · §4-1 · ADR-0717 · **등급 다섯 칸 한 줄 ADR-1207**] — 고른 편성의 등급 줄을 **작은 칸 색**으로(창의 칸과 같은 색)
 * + 레벨 조건이 섰으면 짧은 글 + **[바꾸기]** — 그 편성의 자동 분해 창을 열고, 닫으면 출정 창으로 돌아온다(`state.modalBack`).
 * 「들고 가는 것」에서 누를 수 있는 것은 이것 하나다(ADR-0216 의 「클릭도 드래그도 없다」를 이 버튼만 대체)
 */
function salvReadBlock(no) {
    const v = SYS.game.salvageView(G, no);
    const b = el('div', 'dw-block dw-salv');
    b.appendChild(helpHeading('div', 'sub-h', t('ch.auto.h'), 'auto_salvage'));
    if (!v) return b;
    const row = el('div', 'asv-read');
    const mini = el('div', 'asv-mini');
    mini.style.setProperty('--asv-cols', v.rows.length);
    for (const r of v.rows) mini.appendChild(el('span', `asv-dot ${r.mode}`));
    const ed = el('button', 'btn sm', t('ex.salvEdit'));
    ed.onclick = () => { state.salvNo = no; state.modalBack = state.modal; state.autoArm = false; openModal('autoSalvage'); };
    row.append(mini, ed);
    // 창고 r3(`auto_salvage`) 전이면 줄을 잠김 베일로 덮는다 — 제목 · `?` 는 베일 밖 (R571 · ADR-1370)
    if (!SYS.game.hasFeature(G, 'auto_salvage')) { row.classList.add('lock-host'); row.appendChild(lockVeil('auto_salvage')); }
    b.appendChild(row);
    // 레벨 조건은 그 아래 줄 — 칸은 물약 칸 오른쪽에서 남는 폭을 받는다(`.dw-col > .dw-salv` · ADR-1463) · 넘치면 줄을 바꾼다
    if (v.lvGap !== null) b.appendChild(el('div', 'asv-mini-lv', salvGapText(v.lvGap)));
    return b;
}

/**
 * [정렬] + 펼친 기준 셋 — 칸마다 제 것 [2026-09-21 · ADR-0242 · ADR-0247]. 누르면 **[정렬] 오른쪽으로 [등급순] · [레벨순] · [부위순]이
 * 차례로 미끄러져 나오고**, [정렬]을 다시 누르면 접힌다. 기준을 고르면 그 칸을 **한 번** 줄 세우고 접힌다.
 * 펼치면 한 번에 한 모드라 다른 칸의 펼침 · 분해함은 닫힌다.
 * 움직임은 **펼친 직후 한 번만** 단다(`bagSortAnim`) — 통째로 다시 그리는 화면이라 그냥 두면 관전 갱신마다 다시 미끄러진다.
 * **창고는 탭마다 기준이 다르다** [2026-10-14 사용자 지시 · ADR-0620] — 장비 = 등급 · 레벨 · 부위 / 스킬북 = 개수 · 직업 · 티어(`game.sortBooks`) /
 * 재료 = **꺼진 채 선다**(줄 세울 것이 없다 — 숨기지 않아 탭을 바꿔도 버튼이 같은 자리다)
 */
function sortTools(where, tab = 'equip') {
    const off = tab === 'mat';
    const open = state.bagSortMode === where && !off;
    const wrap = el('div', 'sort-tools');
    const b = el('button', `btn sm toggle${open ? ' on' : ''}`, t('ch.sort.start'));
    b.disabled = off;
    b.onclick = () => {
        clearBagSel();
        if (!open) { state.bagSortMode = where; state.bagSortAnim = true; }
        render();
    };
    wrap.appendChild(b);
    if (open) {
        const fold = el('div', `sort-fold${state.bagSortAnim ? ' anim' : ''}`);
        state.bagSortAnim = false;
        const book = tab === 'book';
        for (const key of book ? ['count', 'class', 'tier'] : ['rarity', 'ilvl', 'slot']) {
            const k = el('button', 'btn sm', t(`ch.sort.${key}`));
            k.onclick = () => {
                if ((book ? SYS.game.sortBooks(G, key) : SYS.game.sortStorage(G, where, key, invNo())).ok) save();
                clearBagSel();
                render();
            };
            fold.appendChild(k);
        }
        wrap.appendChild(fold);
    }
    return wrap;
}

/** 도구 줄 — 이름 + (인벤토리 쪽에만) 부대 버튼 ─ 오른쪽 끝으로 창고는 [장비|재료|스킬북] · [정렬] / 인벤토리는 ([자동 장착] — 캐릭터 탭 · 원정 관전만 · ADR-0721 · ADR-0722) · [분해] · [자동 분해] 또는 그 모드의 줄 + [정렬].
 *  장착 대상 글자는 없다 — 아레나에서 고른 카드가 든다 (§6 · §4-2 · ADR-0523 · ADR-0524 · ADR-0616) */
function storageTools(where) {
    const tools = el('div', 'items-tools');
    tools.appendChild(helpHeading('span', 'items-name', t(where === 'stash' ? 'ch.bag.stash' : 'ch.bag.inv'), where === 'stash' ? 'stash' : 'inventory'));
    // 분해 · 자동 분해는 **한 벌만** 둔다 — 두 칸에 같이 걸리는 축이라 칸마다 두면 어느 쪽 것인지 읽을 수 없다 (ADR-0184).
    //   [정렬]만 칸마다다 — 누른 칸 하나만 줄 세운다 (ADR-0242). 분해함이 떠 있는 동안 두 칸 다 안 선다
    // 창고 칸에만 장비 · 재료 · 스킬북 탭 [2026-09-27 · ADR-0379 · 자리 2026-10-06 ADR-0524 · 스킬북 2026-10-14 ADR-0616] — 재료 · 책은 부대가 나눠 갖지 않는다(창고처럼 하나다).
    //   [정렬]은 세 탭 모두 맨 오른쪽 같은 자리 — 기준은 탭이 정하고 재료 탭에서는 꺼진 채다(ADR-0620) · 탭을 바꾸면 분해함 · 정렬 펼침이 풀린다
    const tab = where === 'stash' && ['mat', 'book'].includes(state.stashTab) ? state.stashTab : 'equip';
    // 부대 버튼은 인벤토리 이름 바로 오른쪽 · 버튼은 둘 다 오른쪽 끝으로 — 빈 칸(`.tools-push`)이 민다 [2026-10-06 사용자 지시 · ADR-0523 · ADR-0524]
    if (where === 'bag') tools.appendChild(bagPartyTools());
    tools.appendChild(el('span', 'tools-push'));
    if (where === 'stash') {
        const seg = segmented([{ id: 'equip', label: t('ch.bag.equip') }, { id: 'mat', label: t('ch.bag.mat') }, { id: 'book', label: t('ch.bag.book') }], tab,
            id => { clearBagSel(); state.stashTab = id; state.bookStashSel = null; render(); });
        seg.classList.add('bag-tabs');
        tools.appendChild(seg);
        if (tab === 'book') {   // 스킬북 탭 — [정렬] 바로 왼쪽 [분해] · 그 왼쪽에 가진 스킬 조각 수 (ADR-1199 · ADR-1262)
            tools.appendChild(el('span', 'muted bk-shard-have', t('bk.shardHave', { n: SYS.game.bookState(G).shards.toLocaleString() })));
            tools.appendChild(bookSalvageBtn());
        }
        if (!state.bagSelMode) tools.appendChild(sortTools('stash', tab));
    } else {
        // 도구 줄 [잠금]은 없다 — 잠금은 우클릭 메뉴가 든다 [2026-09-29 사용자 지시 · ADR-0454]
        // [분해]는 건물이 막지 않는다 — 처음부터 열려 있다 (R140) · [자동 분해]는 창고 r3(`auto_salvage`)이 연다 (2026-11-24 · R571 · ADR-1370)
        // [분해] = 분해함을 띄운다 · 떠 있으면 켜진 모양이고 다시 누르면 [취소]와 같다 — 함이 떠 있는 동안 줄엔 이것 하나만 선다 (ADR-0673)
        const open = state.bagSelMode;
        // [자동 장착] — **캐릭터 탭 · 원정 관전**에서 [분해] 바로 왼쪽 · 분해함이 떠 있는 동안은 안 선다 [2026-10-22 사용자 지시 · §6 · ADR-0721 · ADR-0722].
        //   대상은 칸 클릭이 끼우는 영웅과 같다 — 캐릭터 탭 = 영웅 띠 · 원정 = 아레나의 고른 카드(둘 다 `state.heroUid`)
        if (!open && (state.tab === 'character' || state.tab === 'expedition')) {
            const ae = el('button', 'btn sm', t('ch.autoEq'));
            const ah = bagHero();   // 관전에서 대상을 비웠으면 꺼진 버튼 (ADR-0849)
            if (!ah) ae.disabled = true;
            else ae.onclick = () => autoEquipHero(ah);
            tools.appendChild(ae);
        }
        const sv = el('button', `btn sm toggle salv-start${open ? ' on' : ''}`, t('ch.sel.start'));   // `salv-start` = 메인미션 길 안내 자리 (R583)
        sv.onclick = () => { clearBagSel(); if (!open) state.bagSelMode = true; render(); };
        tools.appendChild(sv);
        if (!open) {
            // 자동 분해 — **보고 있는 부대의 규칙**이 무엇이든 녹일 수 있으면 **켜진 모양**이다: 인벤토리가 왜 덜 차는지가 같은 줄에서 읽힌다 (ADR-0203 · ADR-0717)
            //   창고 r3 전이면 흐린 버튼(`.dim` — 눌린다) + 자물쇠 · 올리면 · 누르면 지을 랭크 한 줄 (§13-1 · ADR-1181 · R571 · ADR-1370)
            const auOpen = SYS.game.hasFeature(G, 'auto_salvage');
            const au = el('button', `btn sm toggle${!auOpen ? ' dim' : SYS.game.salvageView(G, invNo())?.on ? ' on' : ''}`, auOpen ? t('ch.auto.btn') : lockLine(t('ch.auto.btn')));
            if (auOpen) au.onclick = () => { state.salvNo = invNo(); state.modalBack = null; state.autoArm = false; openModal('autoSalvage'); };
            else { lockTip(au, needText('auto_salvage')); au.onclick = () => flashNeed('auto_salvage'); }
            tools.appendChild(au);
            tools.appendChild(sortTools('bag'));           // 맨 오른쪽 — 펼치면 그 위로 기준이 뜬다 (ADR-0242 · ADR-0247 · ADR-0523)
        }
    }
    // 칸 수 글자 · 장착 대상 글자는 없다 — 빈 칸까지 격자가 상한만큼 그리고, 장착 대상은 아레나의 고른 카드가 든다 [2026-10-06 사용자 지시 · ADR-0521 · ADR-0523]
    return tools;
}

/**
 * 부대 버튼 — 인벤토리 도구 줄의 이름 바로 오른쪽 [2026-10-06 사용자 지시 · ADR-0521 · 자리 ADR-0523]. 인벤토리는 부대마다 하나고 누른 부대의 것이 격자에 선다.
 * 열린 편성 수만큼 선다(이름은 편성 탭 · 관전 칸과 같은 「Party n」). 분해함이 떠 있는 동안 꺼진다 — 함에 오른 것이 안 보이는 인벤토리로 숨지 않게
 */
function bagPartyTools() {
    const items = G.presets.map((_, i) => ({ id: i + 1, label: t('pt.preset', { n: M.roman(i + 1) }), disabled: state.bagSelMode }));
    const seg = segmented(items, invNo(), no => { clearBagSel(); state.invNo = no; render(); });
    seg.classList.add('bag-party');
    return seg;
}

/** 재료 칸 하나 — 창고 재료 탭 · 대장간 합성 사다리가 같이 쓴다. 그림(없으면 종류 실루엣) + 왼쪽 위 단계 숫자(ADR-0983) + 오른쪽 아래 보유 수량 · 올리면 이름 · 보유 (ADR-0857 · ADR-0856) */
const matCell = x => {
    const icon = M.materialIcon(x.id), kind = resKind(x.id);
    const cell = el('div', `inv-cell filled mat-cell${x.have ? '' : ' zero'}`);
    cell.innerHTML = `<span class="inv-icon res-${kind}">${icon ? `<img src="${icon}" alt="" draggable="false">` : M.RES_ART[kind] ?? ''}</span>${matTier(x.id)}`
        + `<span class="inv-lv">${x.have.toLocaleString()}</span>`;
    bindTipNode(cell, () => el('div', 'tip-card', `<div class="tip-name">${resName(x.id)}</div><div class="tip-sub">${t('cn.owned', { n: x.have.toLocaleString() })}</div>`));
    return cell;
};

/**
 * 창고 재료 탭 — 줄(철광석 · 약초 · 목재 · 가루)마다 단계 칸이 이어진 묶음 · **한 행에 묶음을 열 수가 담는 만큼 나란히** (SCREEN_DESIGN §6 · ADR-0982 · 단계 숫자 ADR-0983 · 자리 ADR-0524).
 * 어느 칸이 서는지는 `materialsState` 가 정한다(줄 × 단계 · 0 개여도). 칸 = `matCell` · 조회만.
 * 칸 자리는 격자 행 · 열을 박는다(`--r` · `--c`) — 묶음 수 = 열 수 ÷ 단계 수라 행이 보관 격자 줄 수(`BAG_ROWS`)를 안 넘는다(넘으면 아이템창이 위로 커진다 · 2026-10-30 사용자 「양옆으로」).
 * 남는 빈 칸이 그 뒤 구멍을 앞에서부터 메운다.
 * **장비 격자와 같은 격자 · 같은 칸 수다** [2026-09-27 사용자 지시 「아이템 아이콘과 같은 크기 · 인벤토리나 창고 크기가 바뀌면 안 돼」] —
 * 줄 머리 글자는 없다(사용자 지시 「왼쪽에 채광 채집 벌목 글씨 삭제」) — 재료 칸은 첫 칸부터 선다. 남는 칸은 빈 칸으로 메워 탭을 바꿔도 패널 높이가 같다
 */
function materialGrid() {
    const grid = el('div', 'inv-cells wide mat-grid');
    const cap = SYS.game.limitsOf(G).stash;
    const total = Math.max(cap, (G.stash ?? []).length);   // 창고 장비 격자와 같은 칸 수 (storagePanel · ADR-0524)
    const items = SYS.game.materialsState(G).items;
    const tiers = Math.max(1, ...items.map(x => x.tier));
    const perRow = Math.max(1, Math.floor(Math.ceil(cap / BAG_ROWS) / tiers));   // 한 행의 묶음 수 — 열 수는 itemsPanel 의 `--cols` 와 같은 식 (ADR-0982)
    let used = 0, line = -1, post = null;
    for (const x of items) {
        if (x.post !== post) { post = x.post; line++; }
        const cell = matCell(x);
        cell.style.setProperty('--r', Math.floor(line / perRow) + 1);
        cell.style.setProperty('--c', (line % perRow) * tiers + x.tier);
        grid.appendChild(cell);
        used++;
    }
    // 스킬북은 여기 안 선다 — 제 탭(`bookStashGrid`)이 있다 [2026-09-30 사용자 지시 · ADR-0460 · 2026-10-14 ADR-0616]
    // 빈 칸 — 자리가 정해진 칸들 사이의 구멍을 앞에서부터 메운다(격자 자동 배치)
    for (let i = used; i < total; i++) grid.appendChild(el('div', 'inv-cell'));
    return grid;
}

/**
 * 창고 스킬북 탭 — **가진 책만** [2026-10-14 사용자 지시 「창고의 재료 오른쪽에 스킬북 탭 만들고 거기에 내가 보유한 스킬북 나오도록」 · SCREEN_DESIGN §6 · ADR-0616].
 * 격자는 재료 탭과 같다(장비 격자 · 창고 칸 수) · 순서는 도서관 스킬 업그레이드 칸과 같다(`game.bookState` — 영웅 없이 부르면 `books` 만 읽힌다).
 * 칸 = 스킬 그림 + 오른쪽 아래 `×n`(도서관 칸과 같은 글자) · 올리면 주인 없는 설명창(리포트 책 칸과 같다) · 배우기는 도서관(§17).
 * **칸 누르기 = 고르기**(파란 겉 테두리 · 하나만 · 다시 누르면 풀린다) — 도구 줄 [분해] 가 그 책 1권을 가루로 만든다 (2026-11-15 · ADR-1199 — ~~조회만~~ ADR-0616)
 * **격자는 3줄(`BAG_ROWS`)에서 멈춘다** — 넘친 줄은 격자 안에서 내린다(휠 · 마우스 끌기 `dragScrollY` · 손가락) · 아래에 더 있으면 아랫변 가운데 주황 `»` ·
 * 내린 자리는 다시 그려도 남는다(`data-keep`) [2026-11-18 사용자 지시 · ADR-1283]
 */
function bookStashGrid() {
    const grid = el('div', 'inv-cells wide stash-books bk-scroll');
    grid.dataset.keep = 'stashBooks';
    grid.style.setProperty('--rows', String(BAG_ROWS));   // 높이 상한 = 칸 3줄 (style.css `.bk-scroll`)
    const books = SYS.game.bookState(G).books;
    const sel = books.find(b => b.id === state.bookStashSel) ?? null;
    for (const b of books) {
        const cell = el('div', `inv-cell filled book-cell${sel === b ? ' td-picked' : ''}`, `<span class="inv-icon">${skillImg(skillInfo(b.id))}</span><span class="inv-lv">×${b.n}</span>`);
        bindTipNode(cell, () => skillTipCard({ id: b.id }, {}));
        cell.onclick = () => { if (formDragEnded) return; state.bookStashSel = sel === b ? null : b.id; render(); };   // 끌어 내린 손짓의 클릭은 삼킨다
        grid.appendChild(cell);
    }
    // 빈 칸 — 창고 장비 격자와 같은 칸 수 · 넘친 책도 그린다(장비 격자의 넘침과 같다 · 다만 높이는 3줄에서 멈춘다)
    const cap = SYS.game.limitsOf(G).stash;
    const total = Math.max(cap, (G.stash ?? []).length);
    for (let i = books.length; i < total; i++) grid.appendChild(el('div', 'inv-cell'));
    // 아래에 더 있나 — 처음은 지난 그림의 값(없으면 줄 수로 짐작) · 스크롤 · 다음 프레임에 실제 크기로 고친다(다시 그릴 때 깜빡이지 않게)
    const wrap = el('div', 'bk-scroll-wrap');
    // 겹꺾쇠 `»` 를 아래로 — 글꼴 글자를 돌리면 작고 흐려 그림으로 긋는다
    wrap.append(grid, el('span', 'more-down', '<svg viewBox="0 0 20 18" aria-hidden="true"><path d="M3 3l7 5.5L17 3M3 9.5l7 5.5 7-5.5"/></svg>'));
    const rows = Math.ceil(Math.max(total, books.length) / Math.max(1, Math.ceil(cap / BAG_ROWS)));
    wrap.classList.toggle('has-more', state.bookMore ?? rows > BAG_ROWS);
    const sync = () => {
        if (!grid.isConnected) return;
        state.bookMore = grid.scrollTop + grid.clientHeight < grid.scrollHeight - 1;
        wrap.classList.toggle('has-more', state.bookMore);
    };
    grid.addEventListener('scroll', sync, { passive: true });
    requestAnimationFrame(sync);
    dragScrollY(grid);
    return wrap;
}

/** 마우스로 끌어 세로로 내린다 — 스크롤바를 숨긴 판(ADR-0097)의 손잡이 · 창고 스킬북 탭(ADR-1283).
 *  4px 넘게 움직여야 끌기다(그 전엔 누르기 — 칸 클릭이 그대로 산다) · 끌었으면 뒤따르는 클릭 한 번을 삼킨다(`formDragEnded` — 진형 끌기와 같은 길).
 *  손가락은 브라우저가 이미 내린다 — 마우스만 · 안 넘치는 판은 손대지 않는다 */
function dragScrollY(box) {
    box.ondragstart = e => e.preventDefault();   // 칸 그림을 끌면 브라우저의 그림 끌기가 손짓을 가져간다
    box.onpointerdown = ev => {
        if (ev.pointerType !== 'mouse' || ev.button || box.scrollHeight <= box.clientHeight) return;
        const y0 = ev.clientY, top0 = box.scrollTop;
        let dragging = false;
        const move = e => {
            if (!dragging) {
                if (Math.abs(e.clientY - y0) < 4) return;
                dragging = true;
                hideTip();
                box.setPointerCapture(e.pointerId);   // 판 밖으로 나가도 계속 끈다 — 끌기가 시작된 뒤에만(누르기의 클릭 대상이 칸으로 남게)
            }
            box.scrollTop = top0 - (e.clientY - y0);
        };
        const up = e => {
            box.onpointermove = null; box.onpointerup = null; box.onpointercancel = null;
            if (box.hasPointerCapture(e.pointerId)) box.releasePointerCapture(e.pointerId);
            if (!dragging) return;
            formDragEnded = true;
            setTimeout(() => { formDragEnded = false; }, 0);
        };
        box.onpointermove = move;
        box.onpointerup = up;
        box.onpointercancel = up;
    };
}

/** 책 [분해] — 고른 책 1권 → 스킬 조각(`game.salvageBook` · `[balance.csv:book_salvage_shard]` · R540 · ADR-1262) · 고르고 누른다(§3 두 번 누름 · 확인 창 없음 · ADR-1199).
 *  창고 스킬북 탭 도구 줄이 쓴다(`pick` = 창고에서 고른 책). 도서관의 책별 수량은 분해함에서 정한다.
 *  그 책이 남아 있으면 고른 채 · 다 쓰면 칸이 빠져 저절로 풀린다(`bookStashGrid`) */
function bookSalvageBtn(pick = state.bookStashSel) {
    const id = SYS.game.bookState(G).books.some(b => b.id === pick) ? pick : null;
    // 책 분해는 도서관 r4(`book_salvage`)가 연다 — 그 전엔 흐린 버튼(`.dim` — 눌린다) · 누르면 지을 랭크를 말한다 (§13-1 · R571 · ADR-1371)
    const open = SYS.game.hasFeature(G, 'book_salvage');
    const b = el('button', `btn sm${open ? '' : ' dim'}`, t('bk.salvage'));
    b.disabled = open && !id;
    b.onclick = () => {
        if (!open) { flashNeed('book_salvage'); return; }
        const r = SYS.game.salvageBook(G, id);
        if (!r.ok) { flashErr('bk', r.err, 'book_salvage'); render(); return; }
        save();
        flash('bk.salvaged', { skill: L(skillInfo(id).name), n: r.shards });
        render();
    };
    return b;
}

/** 반대편으로 보낸다 — `Ctrl`+클릭 · 끌어 놓기가 같이 쓴다(같은 함수라 거절 코드도 같다 · ADR-0187). 인벤토리로는 보고 있는 부대의 것으로(ADR-0521).
 *  창고로 보냈는데 창고가 재료 · 스킬북 탭이면 **장비 탭으로 돌려** 들어간 것을 보인다 (ADR-0524 · ADR-0616) */
function sendAcross(where, it) {
    const r = where === 'stash' ? SYS.game.moveToBag(G, it.uid, invNo()) : SYS.game.moveToStash(G, it.uid);
    if (!r.ok) { flash(`ch.err.${r.err}`); return; }   // 창고 칸은 건물이 막지 않는다 — `unbuilt` 가 없다 (R361)
    if (where !== 'stash') state.stashTab = 'equip';
    save();
}

/** 보관 한 칸 — `where` 가 'stash' 면 창고, 'bag' 이면 인벤토리. 칸 수는 그 칸의 상한이 정한다.
 *  칸 클릭은 고르기 · 우클릭은 [착용] · [잠금] 메뉴다(ADR-1306 · ADR-1324). `onPick` 을 주면 모드 밖의 칸 클릭이 **그 화면의 고르기**다 — 대장간 강화 (§8-2 · ADR-0364) · 상점 판매 목록 · `selUid` 칸은 강조 테두리 */
function storagePanel(h, where, { onPick = null, selUid = null, selUids = null } = {}) {
    const p = el('div', `panel bag ${where === 'stash' ? 'store-stash' : 'store-bag'}`);
    p.appendChild(storageTools(where));
    if (where === 'stash' && state.stashTab === 'mat') { p.appendChild(materialGrid()); return p; }   // 재료 탭은 창고 칸 (ADR-0524)
    if (where === 'stash' && state.stashTab === 'book') { p.appendChild(bookStashGrid()); return p; }   // 스킬북 탭도 창고 칸 (ADR-0616)
    const uids = where === 'stash' ? (G.stash ?? []) : invBag();   // 인벤토리는 부대 버튼이 고른 부대의 것 (ADR-0521)
    const items = uids.map(itemOf).filter(Boolean);
    const cap = SYS.game.limitsOf(G)[where === 'stash' ? 'stash' : 'bag'];
    // 분해함이 떠 있으면 파선 테두리 — 「지금 칸을 누르면 장착이 아니다」 (ADR-0184 · ADR-0673)
    const moding = state.bagSelMode;
    const grid = el('div', `inv-cells wide${moding ? ' picking' : ''}`);
    // 상한보다 많이 들고 있으면(상한이 줄어든 옛 세이브) **넘친 것도 그린다** — 가방 · 창고는 넘친 채 둔다 (R137 · 새 드롭만 막힌다)
    for (let i = 0; i < Math.max(cap, items.length); i++) {
        const it = items[i];
        if (it && moding && state.bagSel.has(it.uid)) {
            // 함에 오른 것 — 흐린 빈 칸으로 자리만 남는다 · 누르면 돌아온다 (ADR-0673)
            const out = el('div', 'inv-cell gone cube-out');
            out.onclick = () => { cubeDrop(it.uid); render(); };
            grid.appendChild(out);
            continue;
        }
        const cell = el('div', `inv-cell${it ? ' filled' : ''}${it && it.uid === selUid ? ' sel' : ''}${it && selUids?.has(it.uid) ? ' td-picked' : ''}${it && !onPick && it.uid === state.itemPick ? ' pick' : ''}`);
        // 첫 클리어 상자 — 종류마다 한 칸 · 우클릭 [사용]이 보고 있는 영웅의 장비를 깐다 (§6 · ADR-0742)
        if (it?.box) { grid.appendChild(boxCell(cell, it, h, where, moding, onPick)); continue; }
        if (it) {
            cell.style.borderColor = rarity(it.rarity).color;
            const us = { up: upShown(it) };
            // 모서리 배지 셋 [2026-09-21 · ADR-0168 · ADR-0185 · 왼쪽 위 체크는 2026-10-20 걷음 — 분해함 ADR-0673] —
            //   오른쪽 위 = 유저가 쌓은 강화(0 이면 안 선다) · 왼쪽 아래 = 자물쇠(잠근 것만) · 오른쪽 아래 = 태어날 때 박힌 ilvl(언제나 선다)
            //   ilvl 배지는 **장착 대상이 못 끼면 빨강**(요구 레벨 미달 · R215 · ADR-0525) — 칸 클릭이 장착인 자리에서만(대장간 고르기는 그대로)
            const noLv = !onPick && h && SYS.item.canEquip(h, it) === 'level';
            cell.innerHTML = `<span class="inv-icon">${itemImg(it)}</span>`
                + (us && us.up > 0 ? `<span class="inv-up">+${us.up}</span>` : '')
                + (it.locked ? '<span class="inv-lock">🔒</span>' : '')
                + `<span class="inv-lv${noLv ? ' no' : ''}">${t('ch.itemLv', { n: it.ilvl })}</span>`;
            if (it.rarity === 'unique') cell.classList.add('shine');
            // 비교 상대 = 실제로 교체될 위치의 착용품 (반지는 빈 칸 우선, 없으면 1번 칸) · 장착 대상이 없으면(관전에서 비웠다 · ADR-0849) 비교 없이 그 아이템 카드만
            const target = h ? SYS.game.equipTarget(h, it) : null;
            const selling = state.tab === 'shop';
            const ringHint = !selling && h && it.slot === 'ring' ? t('tip.ringSlot', { n: target === 'ring2' ? 2 : 1 }) : '';
            const vs = h ? { compare: itemOf(h.equipped[target]), compareHints: [ringHint], hero: h } : {};
            // ~~원정 중 「끼우면 꺼지는 전술」 줄~~ — 2026-11-26 걷었다(작전 카드는 조건이 없다 · ADR-1387) · 반지 칸 줄은 비교의 줄이다 (ADR-0658)
            //   ~~스킬 칸의 맥락(`heroCombatIf`)~~ 은 2026-09-29 걷었다 — 아이템 툴팁에 스킬 칸이 없다(ADR-0421)
            //   손가락 툴팁의 버튼 줄 = 우클릭 메뉴와 같은 둘 (ADR-0374 · ADR-0451) — 분해함이 떠 있는 동안 안 선다
            //   인벤토리 칸은 툴팁이 커서 왼쪽에 먼저 선다 — 화면 오른쪽 절반이라 칸마다 쪽이 안 갈린다 (§6 · ADR-0693) · 창고는 기본(오른쪽)
            bindTip(cell, it, { ...vs, hints: [],
                actions: moding ? null : () => itemActions(h, it), side: where === 'bag' ? 'left' : null });
            // 캐릭터 탭이면 세부 옵션 1 · 2 가 「끼면」 값을 미리 보인다 — 올린 동안만 (§6 · ADR-0619). 목록이 없는 화면(관전 · 대장간)은 할 일이 없다
            cell.addEventListener('mouseenter', () => { if (!isTouchInput()) previewSheet(h, it); });
            cell.addEventListener('mouseleave', () => previewSheet(h, null));
            // **끌어서 반대편 격자에 놓아도 옮겨진다** [2026-09-21 · ADR-0187] — `Ctrl`+클릭과 **같은 함수**라 거절 코드도 같다.
            //   분해함이 떠 있는 동안 안 건다 — 함에 올리는 손짓과 끄는 손짓이 같은 칸에서 싸운다 (ADR-0184 · ADR-0673)
            if (!moding) bindStoreDrag(cell, where, it);
            cell.onclick = (e) => {
                if (formDragEnded) return;              // 방금 끌어 놓은 손짓의 클릭 한 번은 삼킨다
                if (state.bagSelMode) {
                    // 분해함이 떠 있다 — **함에 올릴 뿐** 아무것도 사라지지 않는다 (ADR-0184 · ADR-0673)
                    hideTip();
                    cubeToggle(it);
                } else if (e.ctrlKey || e.metaKey) {
                    // **Ctrl + 클릭 = 반대편으로** [2026-09-11 사용자 확정] — 창고 ↔ 인벤토리. Mac 은 Cmd 가 같은 자리다
                    sendAcross(where, it);
                } else if (onPick) {
                    onPick(it);   // 대장간 — 고르기만 한다 (ADR-0364) · 다시 그리기는 onPick 이 한다
                    return;
                } else {
                    // **클릭 = 고르기** [2026-11-23 사용자 지시 · ADR-1306] — 파란 표시만 선다 · 장착은 우클릭 메뉴의 [착용](창고에서도 바로 — item_design §1 · ADR-1324) · 같은 칸을 다시 누르면 걷힌다
                    state.itemPick = state.itemPick === it.uid ? null : it.uid;
                }
                render();
            };
            // **우클릭 = [착용] · [잠금] 메뉴** [2026-11-23 사용자 지시 · §6 「우클릭 메뉴」 · ADR-1324] — 바로 끼지 않는다 · 커서 자리(한 장 좌표)에 선다 · `Shift`+우클릭도 같다.
            //   상점 · 상자 · 장착 대상 없음(관전에서 비웠다)은 메뉴의 버튼이 갈린다(`itemActions`) · 분해함이 떠 있는 동안 안 뜬다(칸 누르기가 함에 올리기다)
            //   손가락이 낸 contextmenu 는 길게 누르기(툴팁)라 무시한다 (ADR-0374)
            //   설정 「우클릭 분해」가 켜져 있으면 메뉴 없이 **그 자리에서 분해** — `Shift`+우클릭 · 잠긴 것 · 상점은 메뉴 그대로 (§6 · ADR-1188)
            cell.oncontextmenu = e => {
                e.preventDefault();
                if (moding || isTouchInput()) return;
                hideTip();
                if (quickSalvage && !e.shiftKey && state.tab !== 'shop' && !it.locked) { salvageOne(it); render(); return; }   // 잠긴 것은 메뉴 — [잠금 해제]가 거기 있다
                const pt = stagePoint(e);
                state.itemMenu = { uid: it.uid, hero: h?.uid ?? null, x: pt.x, y: pt.y };
                render();
            };
        }
        grid.appendChild(cell);
    }
    p.appendChild(grid);
    return p;
}

/** 착용 칸을 벗긴다 — 착용 칸 우클릭 · 손가락 버튼 줄 [해제]가 같이 부른다(ADR-1306). 벗긴 것은 보고 있는 인벤토리로(ADR-0521) */
function unequipWorn(h, pos) {
    const r = SYS.game.unequip(G, h.uid, pos, invNo());
    if (!r.ok) flash(`ch.err.${r.err}`); else save();
}

/** 보관 칸 장비를 장착한다 — 우클릭 메뉴 [착용] · 손가락 버튼 줄이 같이 부른다(ADR-1324) */
function equipFromStorage(h, it) {
    const r = SYS.game.equip(G, h.uid, it.uid);
    if (!r.ok) flash(`ch.err.${r.err}`); else save();
}

/** 한 개를 바로 분해한다 — 설정 「우클릭 분해」가 켜졌을 때 보관 칸 우클릭이 부른다. 플래시는 분해함 [분해하기]와 같다 (§6 · ADR-1188) */
function salvageOne(it) {
    const preview = SYS.game.salvagePreview(G, [it.uid]);
    const r = SYS.game.salvage(G, it.uid);
    if (!r.ok) { flash(`ch.err.${r.err}`); return; }
    flash('ch.sel.salvagedMats', { n: 1, mats: salvageMaterialText(preview.mats) });
    save();
}

/** 자물쇠 하나를 켜고 끈다 — 우클릭 메뉴 · 손가락 버튼 줄의 [잠금] 이 부른다. 결과는 칸의 배지가 든다 · 플래시 없음 (ADR-0207) */
function toggleItemLock(it) {
    if (SYS.game.setItemLock(G, it.uid, !it.locked).ok) save();
}

/** 우클릭 메뉴 · 손가락 버튼 줄의 행동 — [착용] · [잠금]/[잠금 해제] (§6 「우클릭 메뉴」 · ADR-0451). `run` 이 다시 그리기까지 한다 */
function itemActions(h, it) {
    // 상자 칸은 [사용] 하나 — 보고 있는 영웅의 장비를 하나 깐다 · 상자를 까는 유일한 길이다(칸 클릭은 안 깐다 · ADR-0733 · ADR-0742)
    //   장착 대상이 없으면(관전에서 비웠다 · ADR-0849) 상자는 행동이 없고 장비는 [잠금] 하나
    if (it.box) return h ? [{ label: t('ch.menu.open'), run: () => { openBoxCell(h, it); render(); } }] : [];
    const lock = { label: t(it.locked ? 'ch.menu.unlock' : 'ch.menu.lock'), run: () => { toggleItemLock(it); render(); } };
    if (state.tab === 'shop') return [{ label: t(state.shopSell.has(it.uid) ? 'td.sell.remove' : 'td.sell.add'), run: () => toggleShopSell(it) }, lock];
    return h ? [{ label: t('ch.menu.equip'), run: () => { equipFromStorage(h, it); render(); } }, lock] : [lock];
}

/**
 * 보관 칸 우클릭 메뉴 (§6 「우클릭 메뉴」 · ADR-0451) — 옛 자원 자리의 선택 창(ADR-0373 · 2026-10-18 걷음)과 같은 틀:
 * 상태(`state.itemMenu`)가 들고 그리기마다 **한 장 바로 아래**에 다시 선다 · 깔개가 바깥 클릭 · 우클릭을 받아 닫기만 한다 · `Esc` 도 닫는다.
 * 자리는 커서(한 장 좌표) — 왼쪽 위를 대고, 한 장 밖으로 넘치면 커서 반대쪽으로 접는다.
 * 장비가 보관 칸에 없으면(장착 · 분해로 사라졌다) 조용히 닫힌다
 */
function itemMenuPanel() {
    const { uid, hero, x, y } = state.itemMenu;
    // 영웅 없이 연 메뉴(관전에서 장착 대상을 비웠다 · ADR-0849)는 [잠금] 하나 · 상자는 행동이 없어 안 선다
    const it = itemOf(uid), h = hero == null ? null : heroById(hero);
    const acts = it && (hero == null || h) && SYS.game.holderOf(G, uid) ? itemActions(h, it) : [];
    if (!acts.length) { state.itemMenu = null; return; }
    const close = () => { state.itemMenu = null; render(); };
    const back = el('div', 'item-menu-back');
    back.onclick = close;
    back.oncontextmenu = e => { e.preventDefault(); close(); };
    const box = el('div', 'item-menu');
    for (const a of acts) {
        const b = el('button', 'btn sm', a.label);
        b.onclick = () => { state.itemMenu = null; a.run(); };
        box.appendChild(b);
    }
    const st = document.querySelector('#stage');
    st.append(back, box);
    const bw = box.offsetWidth, bh = box.offsetHeight, W = st.offsetWidth, H = st.offsetHeight;
    box.style.left = `${Math.max(8, x + bw > W - 8 ? x - bw : x)}px`;
    box.style.top = `${Math.max(8, y + bh > H - 8 ? y - bh : y)}px`;
}

function renderCharacter(main) {
    const h = heroById(state.heroUid);
    const stack = el('div', 'char-stack page');
    // 해고 버튼은 이 띠에만 뜬다 — 고른 카드의 오른쪽 아래 (SCREEN_DESIGN §5 · 2026-09-09 사용자 지시)
    // 툴팁은 안 건다 — 고른 영웅의 값은 바로 아래 네 칸이 든다 (2026-09-15 사용자 지시 · ADR-0116)
    // 끌어서 카드 사이 틈에 놓으면 그리로 들어간다 — 사이는 한 칸씩 밀리고 당겨진다 (2026-10-09 사용자 지시 · ADR-0571)
    // 위칸 왼쪽은 속한 파티다 — 연구소 밖 모든 카드의 기본이라 따로 안 넘긴다 (ADR-0907 · ADR-0956)
    stack.appendChild(heroStrip(pickHero, { dismissable: true, tip: false, reorder: true }));
    const band = el('div', 'cols c-char');
    band.appendChild(gearPanel(h));
    band.appendChild(attrPanel(h));
    for (const p of detailPanels(h)) band.appendChild(p);
    stack.appendChild(band);
    stack.appendChild(itemsPanel(h));
    main.appendChild(stack);
}

/* ── 비교 툴팁 ── */

/**
 * 아이템 카드 한 장 — 줄 순서는 **머리글(오른쪽 끝 Lv) / 이름 / 메인 옵션 / 옵션 / 힌트**
 * (SCREEN_DESIGN §6 · ADR-0081 · 소속 줄은 머리글로 올라갔다 — ADR-0473).
 * @param hints 하단 힌트. 문자열 하나든 배열이든 받는다 — 반지 칸 · 「착용 중 없음」이 함께 설 수 있다
 * @param skCtx 스킬 칸의 계산 맥락(`{period,atkMin,atkMax,matkMin,matkMax,hpMax,atkType,stats}`) — 착용 중 카드 = 그 영웅의 `game.heroCombat` ·
 *   「이 아이템」 카드 = `game.heroCombatIf`(장착 대상 영웅이 그 무기를 낀 것으로 · ADR-0139) · 몬스터 장비 카드 = 그 몬스터의 표시값(ADR-0312).
 *   생략하면 식이 접힌 채 나온다.
 * @param opts.ranges Shift 동안 옵션 줄 끝에 굴림 범위(ADR-0617) · `opts.delta` = 착용 델타 블록 HTML — 옵션 아래 · 힌트 위에 선다(ADR-0618)
 */
/**
 * 아이템 카드 머리글의 **종류 글** — 무기 밖 부위 (ADR-0526) · 무기는 `tipCard` 가 무기군 이름을 먼저 쓴다.
 *   갑옷 = 갑옷군 · 투구 · 장갑 · 신발 = 갈래 + 부위(갈래 id 가 부위마다 겹친다 — `leather`) · 갈래가 없으면(목걸이 · 반지 · 시작 장비) 부위 이름.
 *   도감 방어구 카드도 같은 글을 쓴다(SCREEN_DESIGN §9-1 · ADR-1166)
 */
function armorKindText(slot, group) {
    const part = slotDef(slot);
    const ag = group ? D.armorGroups?.[slot]?.[group] : null;
    return !ag ? (part ? L(part) : '') : slot === 'armor' ? L(ag) : t('tip.kindPart', { group: L(ag), part: L(part) });
}

function tipCard(item, headText, hints = [], skCtx, { ranges = false, delta = '', level = null } = {}) {
    if (!item) return null;                      // 빈 카드는 안 세운다 (§6 개정 2026-09-08 — 아래 bindTip)
    const c = el('div', 'tip-card');
    // 죄종은 **이름이 든다** — `composeName` 이 「격노와 찬탈의 둔기」로 죄종 단어를 다 싣는다. 이름은 희귀도 한 색이고 죄종 색은 옵션 줄 태그가 든다 (2026-09-08 사용자 지시 · 2026-09-19 ADR-0175).
    // 하단 죄종 칩은 같은 값을 카드 안에서 두 번 찍던 자리라 걷었다 (SCREEN_DESIGN §6). 장비 패널의 죄종 집계는 별개다
    const g = SYS.item.groupOf(item);            // 무기군 — 직업 전속·행동 주기·공격 타입의 출처 (weapon_group.csv)
    // 머리글 오른쪽 끝 = 종류 + 아이템 레벨 [2026-10-02 · ADR-0473 자리 · 2026-10-06 사용자 지시 · ADR-0526 종류] — 레벨은 가방 칸 배지와 같은 글(`ch.itemLv`)이다.
    //   종류 = 무기군 · 갑옷군 · 투구 · 장갑 · 신발은 갈래 + 부위(갈래 id 가 부위마다 겹친다 — `leather`) · 갈래가 없으면(목걸이 · 반지 · 시작 장비) 부위 이름
    const kind = g ? L(g) : armorKindText(item.slot, item.slot === 'weapon' ? null : item.group);
    const meta = `${kind ? `<span class="tip-kind">${kind}</span>` : ''}${t('ch.itemLv', { n: item.ilvl })}`;
    // **강화 줄은 없다** (2026-09-08 사용자 지시 · §6) — 단계는 이름 앞의 `+n` 이 이미 들고, 비용·상한은 대장간(§8-2)의 값이다.
    // 그래서 여기서 `game.upgradeState` 를 안 부른다 — 가방 칸의 `+n` 배지와 대장간은 그대로 부른다
    // ~~스킬 칸~~ — 2026-09-29 걷었다(R179 · ADR-0421): 무기가 스킬을 안 담는다(skill_design §2-1). 카드는 다섯 줄이다
    const hintTags = [].concat(hints).filter(Boolean).map(x => `<span class="muted">${x}</span>`).join('');
    // 「착용 중」은 배지다 — 좌우가 뒤집히는 두 장(ADR-0337)에서 착용품을 가르는 표지가 머리글 하나라서 (§6 · ADR-0659). 그 글이 서는 카드 전부 같다
    const worn = headText === t('tip.equipped');
    c.innerHTML = `
        <div class="tip-head tip-head-row"><span${worn ? ' class="tip-worn"' : ''}>${headText}</span><span class="tip-meta">${meta}</span></div>
        <div class="tip-name" style="color:${rarity(item.rarity).color}">${item.up > 0 ? `+${item.up} ` : ''}${L(item.name)}</div>
        ${itemBodyHtml(item, { ranges, level })}
        ${delta}
        ${hintTags ? `<div class="tip-sins">${hintTags}</div>` : ''}`;
    return c;
}

/**
 * 아이템 카드의 **몸** — 메인 옵션 행 + 옵션 줄(출처 태그 · 목걸이 발동 줄 · 「(미적용)」).
 * 툴팁 카드(`tipCard`)와 대장간 강화 칸의 옵션 열(SCREEN_DESIGN §8-2 · ADR-0605)이 **같은 함수**를 부른다 — 두 자리의 옵션 표기가 갈리면 안 된다.
 * 클래스는 `.tip-card` 안의 규칙을 탄다 — 강화 칸은 열에 `tip-card` 를 같이 단다
 * @param opts.ranges Shift 동안 — 옵션 줄 끝에 굴림 범위 `(최소~최대)`(`item.optionRange` · ADR-0617). 강화 칸은 안 넘긴다(툴팁이 아니다)
 * @param opts.level  카드가 가리키는 유닛의 레벨 — 레벨당 옵션 줄 앞에 그 레벨의 합계(ADR-0954) · 없으면 옵션 그대로
 */
/** 무기군 특성 줄 `<li>` 목록 — `[베이스]` 태그 · 굴림 없음 · 성경의 태그 수치(`skill_tag` 다섯 줄)는 태그마다 같은 값이라 한 줄로 접는다
 *  (§6 · ADR-1052 · R443). 아이템 카드 몸(`itemBodyHtml`)과 도감 무기 카드(`codexWeaponTipCard` · ADR-1056)가 같이 부른다 */
function weaponTraitLines(group) {
    const wt = SYS.hero.weaponTrait(group);
    return wt.some(l => l.stat === 'skill_tag')
        ? [`<li>${srcTag('fixed')}${t('tip.weaponTrait.tagValue', { p: M.pctText(wt.find(l => l.stat === 'skill_tag').v) })}</li>`]
        : wt.map(l => `<li>${srcTag('fixed')}${L(M.itemAffixText('weapon', l.stat, l.v))}</li>`);
}

function itemBodyHtml(item, { ranges = false, level = null } = {}) {
    const g = SYS.item.groupOf(item);            // 무기군 — 직업 전속·행동 주기·공격 타입의 출처 (weapon_group.csv)
    // 메인 옵션은 **먹인 값**을 찍는다 — 강화 배율 · 그 아이템의 베이스 옵션까지. 툴팁 숫자가 캐릭터 시트와 갈리면 안 된다 (SCREEN_DESIGN §6 · ADR-0309)
    const imp = SYS.item.implicitFixed(item);
    // **메인 옵션 — 밑수 하나가 한 행이다** [개정 2026-09-10 사용자 지시 · ADR-0081].
    //   이름 왼쪽 · 값 오른쪽이라 두 카드(이 아이템 ↔ 착용 중)의 값이 **같은 x 에 선다** — 비교가 이 툴팁의 일이다.
    //   부호는 안 붙인다(`M.baseValue`) — 접사의 `+` 는 「얼마를 더한다」지만 밑수는 더할 대상이 없다.
    const baseRow = (name, value, note) =>
        `<div class="r"><span class="n">${name}${note ? `<i>${note}</i>` : ''}</span><b>${value}</b></div>`;
    const baseRows = [];
    if (g) {
        // 공격력의 **이름은 무기군이 정한다**(물리 ↔ 마법) — 그 이름의 SSOT 는 `combat_stat.csv` 다.
        // 원소는 마법 무기 **개체**가 든 값이라 이름 옆 주석으로 붙인다 — 「마법 공격력 (마법)」은 같은 말을 두 번 한다
        const atkStat = statRow(g.damageKind === 'physical' ? 'atk_physical' : 'atk_magic');
        // 값은 **피해 범위** `최소~최대` — 강화 배율 · **베이스 옵션 「무기 데미지 +%」**까지 든 파생값이다(`item.weaponDamageFixed` · ADR-0108 · ADR-0307)
        baseRows.push(baseRow(atkStat ? L(atkStat) : t('st.atk'), rangeText(SYS.item.weaponDamageFixed(item)),
            item.element ? t(`st.atkType.${item.element}`) : ''));
        // 속도 줄 = **공격 속도**, 값은 초 / 1회 [2026-09-25 사용자 지시 · ADR-0357 초 · ADR-0358 이름 — 초당 공격속도(ADR-0081)를 걷었다].
        //   이름 · 값 꼴이 세부 옵션 머리의 그 행과 같다(`combat_stat.csv:action_period` · `sk.cycleSec`) — 값은 무기군 밑수(민첩 · 공격 속도 % 전)
        //   마법 무기는 이름이 「캐스팅 속도」다 — 같은 주기 · 이름만 [2026-10-03 · R202 · ADR-0492]
        const cycleStat = statRow('action_period');
        const cycleName = g.damageKind === 'magic' ? t('sk.castSpeed') : cycleStat ? L(cycleStat) : t('sk.cycle');
        baseRows.push(baseRow(cycleName, t('sk.cycleSec', { s: g.period.toFixed(2) })));
    }
    // 방어구 고유값 — 베이스 옵션 「방어력 +%」를 먹인 값(`item.implicitFixed` · ADR-0309)
    if (imp) baseRows.push(baseRow(L(M.statLabel(imp.stat)), M.baseValue(imp.stat, imp.v)));
    const srcs = SYS.item.optionSources(item);   // 옵션 줄 출처 태그 — 죄종은 메인 죄종 줄만 (ADR-0518)
    const lines = (item.affixes ?? []).map((a, i) => `<li>${srcTag(srcs[i])}${affixText(a, item.slot, level)}${ranges ? rangeTag(item, i) : ''}${M.statInert(a.stat) ? inertTag() : ''}</li>`);
    // 방어구 갈래 특성은 **아이템의 `[베이스]` 줄**이라 위 접사 목록에 이미 선다(굴림 · Shift 범위 있음 · R303 · 갑옷 R446) — 갈래가 든 고정값 줄은
    //   2026-11-12 칸째 걷었다(§6 · ADR-1057 — ~~ADR-0685~~). 아래 무기군 특성 줄의 자리는 앞에서부터 이어진 베이스 줄의 끝 — 정렬하지 않는다
    // 무기군 특성 — 같은 자리 · 같은 태그(무기군이 든 값 · 굴림 없음 · Shift 범위 없음 · §6 · ADR-1052 · R443).
    //   성경의 태그 수치(`skill_tag` 다섯 줄)는 한 줄로 접는다 — 태그마다 같은 값이다
    const wtLines = item.slot === 'weapon' ? weaponTraitLines(item.group) : [];
    if (wtLines.length) {
        let at = 0;
        while (srcs[at] === 'fixed') at++;
        lines.splice(at, 0, ...wtLines);
    }
    return `
        ${baseRows.length ? `<div class="tip-base">${baseRows.join('')}</div>` : ''}
        ${/* 출처 태그 셋 — 베이스 옵션 · 죄종 이름(그 죄종 색) · 랜덤 (SCREEN_DESIGN §6 · ADR-0100). **죄종 이름은 메인 죄종 줄만** — 계열 굴림의 랜덤 줄도
              `src` 에 계열 죄종을 들지만 태그는 랜덤이다. 어느 줄이 메인인지는 `item.optionSources` 가 낸다 — 줄 자리로 세지 않는다 (2026-10-06 사용자 지시 · ADR-0518).
              순서도 아이템이 든 순서 그대로다 — 렌더러가 정렬하지 않는다. 출처가 없는 옛 접사는 랜덤으로 찍는다 */''}
        ${/* 목걸이는 **첫 줄이 발동 스킬**이다 — 베이스 옵션 자리(`[베이스]`) · 문장은 발동 조건마다 하나 · 간격 초는 `skill.procIntervalSec` 가 낸다.
              전투가 아직 안 읽는 줄은 끝에 「(미적용)」 — 발동 줄과 `inert` 표지가 붙은 stat (SCREEN_DESIGN §6 · ADR-0213) */''}
        <ul>${procLine(item)}${lines.join('') || `<li class="tip-empty">${t('tip.noAffix')}</li>`}</ul>`;
}

/**
 * 표시·위치·넘침 보정은 tip.js 가 든다 (2026-08-28). 여기 남은 건 아이템 카드의 **내용**뿐이다.
 *
 * **머리글은 부르는 자리가 정한다** (§6 개정 2026-09-08) — 종전엔 「비교 상대가 없으면 착용 중」으로 **추론**해서,
 * 리포트의 획득 장비 줄(방금 주운 드롭)에 「착용 중」이 붙어 있었다.
 * @param opts.head    머리글 키. 기본은 「이 아이템」 — 「착용 중」은 페이퍼돌만 넘긴다
 * @param opts.compare 비교 상대. **`null`(교체될 자리가 빔)이면 둘째 카드를 안 세우고** 하단 힌트 한 줄로 접는다 —
 *                     「비어 있음」 넉 자에 툴팁 폭의 절반이 빈 상자로 서 있었다. `undefined` 면 비교 자체를 안 한다
 * @param opts.hints   하단 힌트 — 두 상태 모두 선다(끼우면 꺼지는 전술 — 클릭이 곧 장착이라 누르기 전에 봐야 한다)
 * @param opts.compareHints 비교의 힌트 — 비교 상대가 있는 자리에만 · 전술 줄 아래(반지 칸 · ADR-0658)
 * @param opts.ctx        `item` 카드의 스킬 칸 계산 맥락 — 페이퍼돌은 그 영웅의 `heroCombat` · 가방 · 창고는 `heroCombatIf`(그 무기를 낀 것으로 · ADR-0139)
 * @param opts.compareCtx `compare` 카드의 계산 맥락 — `compare` 는 언제나 착용 중인 것이라(§6) 있으면 준다(itemsPanel)
 * @param opts.actions    손가락 툴팁 버튼 줄의 행동(`tip.js:bindTipNode` 그대로) — 보관 칸의 [착용] · [잠금] (ADR-0451)
 * @param opts.hero       장착 대상 영웅 — 주면 Alt 동안 「이 아이템」 카드 옵션 아래에 착용 델타 「{영웅} 착용 시」가 선다(§6 · ADR-0618 · ADR-0658)
 * @param opts.side       툴팁의 먼저 쪽(`tip.js:bindTipNode` 그대로) — 인벤토리 칸만 `'left'`(커서 왼쪽 먼저 · §6 · ADR-0693)
 *
 * **Shift 범위** [2026-10-14 · §6 · ADR-0617] — 범위를 다는 줄이 있는 카드만 `data-shift` 를 달아 `tip.js:setShift` 가 다시 짓고, 각주에 「Shift 범위」가 더해진다
 *
 * **두 장이면 사이에 `VS`** — 원정 관전의 두 진영 사이와 같은 글자다. DOM 은 늘 `[착용 중, VS, 이 아이템]` 이고
 * 툴팁이 커서 오른쪽에 서면 CSS 가 뒤집는다(`tip.js:moveTip` 의 `at-right`) — 「착용 중」은 툴팁이 선 쪽의 바깥 · 「이 아이템」이 커서 옆(2026-11-23 · §6 · ADR-1329 — ~~언제나 왼쪽~~ ADR-0690)
 *
 * **비교 두 장이 기본 · Alt 동안 착용 델타** [2026-10-18 사용자 지시 · §6 · ADR-0658] — 비교 상대가 있는 자리(`compare !== undefined`)는
 * 묶음(`.tip-compare`) 하나를 세운다 · 델타가 서는 자리면 `data-alt` 를 달아 `tip.js:setAlt` 가 그 묶음을 `_rebuild` 로 다시 짓는다.
 * 묶음은 `display: contents` 라 두 장 · VS 는 여전히 툴팁 줄의 항목이다(style.css).
 * **Alt 로 툴팁이 안 뛴다** — 기본 상태엔 Alt 때 모양의 「이 아이템」 카드를 숨은 사본(`.tip-ghost` · 툴팁 줄 밖)으로 같이 짓고,
 * 아래 넘침 보정(`moveTip`)이 그 키까지 잰다. 카드 바닥은 전술 · 비교 줄 위 · **각주 「Alt 변화」** 맨 아래 — 각주는 Alt 동안에도 선다(ADR-0456)
 */
function bindTip(node, item, { head = 'tip.this', compare, hints = [], compareHints = [], ctx, compareCtx, actions = null, hero = null, side = null, level = hero?.level ?? null } = {}) {
    // 「이 아이템」 카드 — Shift 동안 옵션 줄 범위(ADR-0617) · `withDelta` 면 옵션 아래에 착용 델타(ADR-0618 · Alt 동안만 — ADR-0658)
    //   `level` = 레벨당 옵션 합계의 레벨(ADR-0954) — 장착 대상(`hero`)이 있으면 그 영웅 · 비교 카드도 같은 영웅이 낀 것이라 같은 레벨
    const ranged = hasRanges(item);
    const card = (lines, withDelta = false) => tipCard(item, t(head), lines, ctx, { ranges: ranged && isShiftHeld(), delta: withDelta ? deltaHtml(hero, item) : '', level });
    if (compare === undefined) {
        // 비교가 없는 자리(리포트 드롭 · 페이퍼돌 · 탐험 결과) — 범위를 다는 줄이 있으면 각주 「Shift 범위」 한 줄
        const one = () => {
            const c = card(hints);
            if (c && ranged) {
                c.appendChild(el('div', 'tip-foot', t('tip.item.shiftHint')));
                c.dataset.shift = '1';
                c._rebuild = one;
            }
            return c;
        };
        bindTipNode(node, one, { actions, side });
        return;
    }
    // 비교 줄(반지 칸 · 착용 중 없음)은 기본 상태의 줄이다 — 전술 줄 아래 (ADR-0658)
    const lines = [].concat(hints, compareHints, compare === null ? t('tip.noneEquipped') : []);
    const shiftable = ranged || hasRanges(compare);
    // 각주 — Alt 가 할 일(착용 델타)이 있을 때만 「Alt 변화」 · 범위를 다는 줄이 있으면 「Shift 범위」
    const keys = hero ? (shiftable ? 'tip.item.keysHint' : 'tip.item.altHint') : shiftable ? 'tip.item.shiftHint' : null;
    const thisCard = withDelta => {
        const c = card(lines, withDelta);
        if (keys) c.appendChild(el('div', 'tip-foot', t(keys)));
        return c;
    };
    const build = () => {
        const w = el('div', 'tip-compare');
        if (hero) w.dataset.alt = '1';
        if (shiftable) w.dataset.shift = '1';
        w._rebuild = build;
        const alt = !!hero && isAltHeld();
        // DOM 은 `착용 중 | VS | 이 아이템` — 툴팁이 커서 오른쪽에 서면 CSS(`at-right`)가 뒤집어 「착용 중」이 바깥에 선다 (2026-11-23 · §6 · ADR-1329)
        if (compare) {
            w.appendChild(tipCard(compare, t('tip.equipped'), [], compareCtx, { ranges: isShiftHeld(), level }));
            w.appendChild(el('div', 'tip-vs', '<span>VS</span>'));
        }
        w.appendChild(thisCard(alt));
        // Alt 때 모양의 「이 아이템」 카드 — 안 보이고 툴팁 줄에도 안 낀다. 아래 넘침 보정(`tip.js:moveTip`)이 이 키까지 재서
        //   Alt 로 델타가 서도 툴팁이 위로 안 뛴다 (ADR-0658 · 취지는 ADR-0450). Alt 동안엔 실제 카드가 그 키라 안 짓는다
        if (hero && !alt) w.appendChild(thisCard(true)).classList.add('tip-ghost');
        return w;
    };
    bindTipNode(node, build, { actions, side });
}

/**
 * 착용 델타 블록 — 머리 「{영웅} 착용 시」 + **바뀌는 세부 옵션 줄만** `이름 · 지금 → 낀 뒤 · ▲/▼` [2026-10-14 · SCREEN_DESIGN §6 · ADR-0618].
 * 값은 `game.heroCombat` ↔ `game.heroCombatWith`(가방에 없는 상점 물건도) · 줄 조립 · 방향은 `tip.js:sheetDeltaRows`(세부 옵션 1 · 2 와 같은 글자 · `formula.statBetter`).
 * 화살표는 좋아짐 ▲ · 나빠짐 ▼ — 섞인 줄은 비운다 · 바뀌는 줄이 없으면 「변화 없음」. 「총합 더 좋음」은 없다(item_design §6-3)
 */
function deltaHtml(h, item) {
    // 켜지고 꺼지는 스킬 줄이 맨 위 [2026-10-16 · §6 · ADR-0639] — 세부 옵션 줄과 같은 꼴이라 한 목록으로 잇는다
    const rows = [...skillFlipRows(h, item), ...sheetDeltaRows(combatOf(h), combatWith(h, item))];
    const arrow = d => (d > 0 ? '<b class="up">▲</b>' : d < 0 ? '<b class="down">▼</b>' : '<b></b>');
    const body = rows.length
        ? rows.map(r => `<div class="r"><span class="n">${r.name}</span><span class="v">${r.from} → ${r.to}</span>${arrow(r.dir)}</div>`).join('')
        : `<div class="r none">${t('tip.delta.none')}</div>`;
    return `<div class="tip-delta"><div class="tip-delta-h">${t('tip.delta.h', { name: L(h.name) })}</div>${body}</div>`;
}

/**
 * 착용 델타의 스킬 줄 [2026-10-16 · SCREEN_DESIGN §6 · ADR-0639] — 그 영웅의 액티브 칸 셋 가운데 **이 물건을 끼면 켜짐 ↔ 꺼짐이 바뀌는 스킬**만
 * `{name, from, to, dir}`(`sheetDeltaRows` 와 같은 꼴). 판정은 액티브 칸 흑백(`skillCardGrid` · ADR-0446)과 같은 `skill.fitsWeapon` 을
 * 지금 든 무기군 · 낀 뒤 무기군으로 두 번 부를 뿐이다. 무기가 아닌 물건은 무기군이 안 바뀌어 빈 목록이다
 */
function skillFlipRows(h, item) {
    if (item?.slot !== 'weapon') return [];
    const classesOf = it => (it ? D.weaponGroups[it.group]?.classes ?? null : null);
    const now = classesOf(G?.items?.[h.equipped?.weapon] ?? null), next = classesOf(item);
    const word = on => t(on ? 'tip.delta.on' : 'tip.delta.off');
    return activeCells(h).filter(Boolean).flatMap(a => {
        const def = SYS.skill.resolve(a);
        const was = SYS.skill.fitsWeapon(def, now), will = SYS.skill.fitsWeapon(def, next);
        return was === will ? [] : [{ name: L(a.name), from: word(was), to: word(will), dir: will ? 1 : -1 }];
    });
}

/* ═══════════ 스킬 ═══════════ */

/**
 * 액티브 슬롯 3개 (skill_design §3 / battle_design §5).
 * **고유 스킬**(`source === 'innate'`)만 따로 표시한다 — 나머지 칸은 직업 액티브가 임시로 메운 것이라 이름표가 없다 (§9-0).
 */
function activeSlots(h, title) {
    const cycle = cycleOf(h);
    // 툴팁 문장이 「몇 초마다 얼마나」를 말하려면 주기·공격력·공격 타입이 필요하다 (SCREEN_DESIGN §4-2).
    // 공격력 키는 무기군이 정한다(물리 ↔ 마법) — 둘 중 있는 쪽을 그대로 넘긴다
    const cb = combatOf(h);
    // 밑수 셋 + 능력치 — 캐릭터 탭 카드와 같은 맥락이다 (SCREEN_DESIGN §2 「스킬 설명창 규격」 · ADR-0089)
    const tipCtx = { period: cycle, ...rangeCtx(cb), hpMax: cb.hp_max, atkType: cb.attack_type, stats: h.stats, cdr: cb.cooldown_reduction, coolMinus: cb.option_fx?.coolMinus ?? 0, skillTags: cb.option_fx?.skillTags, atkPct: cb.atk_pct_sum, healOut: cb.option_fx?.healOut };
    const p = el('div', 'panel');
    // 공격 주기는 **제목 줄 오른쪽**에 선다 [2026-09-27 사용자 지시 「탭 높이를 줄여」] — 옛 자리(제목 아래 한 줄)가 창 높이를 먹었다
    p.appendChild(helpHeading('h2', '', `<span>${title ?? t('sk.slots.h')}</span>
        <small class="cycle-line">${t(cb.basic_attack === false ? 'sk.castSpeed' : 'sk.cycle')} <b>${t('sk.cycleSec', { s: cycle.toFixed(2) })}</b></small>`, 'skill_slots'));
    const box = el('div', 'slot-list');
    activeCells(h).forEach((a, i) => {
        const innate = ACTIVE_SOURCES[i] === 'innate';
        const row = el('div', `act-slot${a ? '' : ' empty'}${innate ? ' innate' : ''}`);
        // 칸 이름 = **출처 하나**다 [2026-09-08 사용자 지시] — ~~`1 · 영웅`~~ 의 번호를 뺐다.
        // 순서는 이미 ACTIVE_SOURCES 가 정하고 줄이 위에서 아래로 서므로 번호가 더 말해 주는 것이 없다
        const no = sourceName(i);
        // 빈 칸은 **사유 한 줄**뿐 — 스킬이 없으니 설명도 없다 (SCREEN_DESIGN §7) · 채워진 줄과 같은 세 칸 — 잠겼으면 그림 칸 가운데 자물쇠 ·
        //   사유는 스킬 이름 자리 · 같은 글씨 (2026-11-14 사용자 지시 · ADR-1126)
        if (!a) {
            const e = emptySlotInfo(i, h);
            row.innerHTML = `<span class="no">${no}</span><span class="ico">${e.lock ? `<span class="lock-ico" aria-hidden="true">${lockIcon(true)}</span>` : ''}</span>`
                + `<span class="nm muted">${e.text}</span>`;
        }
        else {
            // 셋째 열은 **두 줄**이다 (개정 2026-09-08 5차 사용자 지시 · SCREEN_DESIGN §7):
            //   이름 + 표기 쿨 / **문장**(hover 와 같은 것 — `tip.js:skillLineHtml` 이 툴팁과 같은 함수로 낸다).
            // ⚠ `skill.csv:desc_*` 고정 설명 줄은 **뺐다** — 문장이 이미 같은 말을 더 정확히 한다(그건 툴팁만 든다)
            const line = skillLineHtml(a, { ...tipCtx, source: ACTIVE_SOURCES[i] });
            row.innerHTML = `
                <span class="no">${no}</span><span class="ico">${skillImg(a)}${skLvTag(a)}</span>
                <span class="nm"><span class="t">${L(a.name)}</span>
                    <span class="cd">${secText(SYS.skill.resolve(a)?.cool ?? coolSecOf(a.id))}</span>
                    ${line ? `<span class="ln">${line}</span>` : ''}
                </span>`;
        }
        // 2026-09-08 — 이 목록에는 툴팁이 없었다. 관전·후보 카드와 **같은 카드**를 붙인다 (SCREEN_DESIGN §4-2)
        //   `source` 는 안 넘긴다 — 줄 첫 열이 출처를 글자로 이미 든다(출처 칩이 같은 말을 두 번 한다 · ADR-0121)
        if (a) bindTipNode(row, () => skillTipCard(a, tipCtx));
        box.appendChild(row);
    });
    p.appendChild(box);
    return p;
}

/**
 * 마스터리 노드 이름은 CSV 의 name_kr/name_en(직업 공통 무기 노드의 {group}은 직업별 무기군),
 * 효과의 축 이름·단위는 **`stat` 에서 파생**한다 (SCREEN_DESIGN §7).
 * 접사와 같은 채널이면 접사 이름이 그대로 맞고(공격 속도 · 최대 HP · 모든 원소 저항),
 *   접사 풀 밖(HP 재생 · 쿨타임 감소 · 최대 저항 증가)이면 `combat_stat.csv` 행이 이름과 단위를 든다.
 * 화면이 노드 이름 사전을 따로 갖지 않는다 — 가지면 CSV 와 갈린다.
 */
const statRow = stat => D.combatStats.find(s => s.id === stat);
const masteryAccent = ({ sin, cls }) => sin ? sinColor(sin) : cls ? classColor(cls) : null;
// 죄종 · 직업 판은 노드 ID의 회색 실루엣을 판 색으로 칠한다 (SCREEN_DESIGN §7 · ADR-0555).
const masteryIconPath = (id, owner = {}) => {
    const row = D.masteryNodes.find(r => r.node_id === id);
    // 제 그림이 아직 없는 칸은 같은 죄종의 걷은 칸 그림을 빌린다 (죄종 T3 · R627 · ADR-1501)
    if (row?.tree_kind !== 'class') return M.packed(`./assets/art/icons/mastery/sin/${M.MASTERY_ICON_STAND_IN[id] ?? id}${M.ICON_EXT}`);
    const stem = row.owner_id === '*' && owner.cls ? `${id}_${owner.cls}` : id;
    return M.packed(`./assets/art/icons/mastery/class/${stem}${M.ICON_EXT}`);
};
// 전직 트리 가지 칸 그림 — `icons/mastery/advance/<skill_id>_<slot>.webp` · 전직 스킬 그림과 같은 투톤(회백 실루엣 + 강조색 하나)이라 **칠하지 않는다** ·
//   보류 칸(`advance_node.csv:hold = 1`)은 그림이 없다 (2026-10-08 · ADR-0547)
/** 칸 · 툴팁의 노드 그림 — 회색 실루엣을 **판 색 마스크**로 칠한다. 판 주인이 없는 자리(색을 못 정함)는 회색 그대로 */
const masteryIconHtml = (id, owner, cls) => {
    const src = masteryIconPath(id, owner);
    const color = masteryAccent(owner);
    return color
        ? `<i class="${cls} sk-icon-mask" aria-hidden="true" style="background:${color};-webkit-mask-image:url('${src}');mask-image:url('${src}')"></i>`
        : `<img class="${cls}" src="${src}" alt="" aria-hidden="true">`;
};

/** T2 장비 조건 — 공통 무기 노드는 현재 직업이 실제로 들 수 있는 무기군만 보여준다. */
function masteryGateGroups(gate, cls) {
    if (!gate || gate.slot === 'sin_gear') return [];   // 죄종 T2-1 은 갈래가 아니라 장비 수가 켠다 (2026-10-05)
    const table = gate.slot === 'weapon' ? D.weaponGroups : D.armorGroups?.armor;
    const usable = gate.slot === 'weapon' && cls
        ? gate.groups.filter(id => table?.[id]?.classes.includes(cls))
        : gate.groups;
    return (usable.length ? usable : gate.groups).map(id => table?.[id] ?? id);
}

function masteryGateText(gate, cls, owner = {}) {
    if (!gate) return '';
    // 죄종 T2 — 「분노 장비 6개 이상일 때 (2/6)」 · 지금 낀 수는 masteryState.sinGear · 문턱은 칸마다(3 · 6 · 9 — 2026-11-12)
    if (gate.slot === 'sin_gear')
        return t('sk.gate.sin_gear', { sin: owner.sin ? sinName(owner.sin) : '', n: owner.sinGear ?? 0, need: gate.need });
    const groups = masteryGateGroups(gate, cls).map(L).join(' · ');
    return t(`sk.gate.${gate.slot}`, { groups });
}

/** 죄종 T3 조건 한 줄 — 지금 랭크(안 찍었으면 1랭크)의 문턱만 적는다 · 문턱은 로직이 낸다 · 랭크당 폭 · 다음 랭크 값은 안 적는다(ADR-1337).
 *  (2026-10-05 · 2026-11-13 R468 — 죄종마다 조건 하나 · 랭크가 조건을 넓힌다). 문턱이 끝(차이 0 · 가득)에 닿으면 짧은 문장(`_any` · `_full`) */
function masteryCondText(cond, rank) {
    const w = cond ? SYS.hero.masteryWiden(cond, Math.max(1, rank)) : null;
    if (!w) return '';
    const pct = v => `${Math.round((v ?? 0) * 1000) / 10}%`;
    const edge = (cond === 'higher' || cond === 'lower') && !(w.thr > 0) ? '_any' : cond === 'fresh' && w.thr >= 1 ? '_full' : '';
    return t(`sk.cond.${cond}${edge}`, { pct: pct(w.thr), sec: w.sec });
}

function masteryDisplayName(node, cls) {
    const name = L(node.name);
    if (!name.includes('{group}')) return name;
    const groups = masteryGateGroups(node.gate, cls).map(L).join(' · ');
    return name.replace('{group}', groups);
}

/**
 * 영웅 레벨로 크는 칸(죄종 T3 · R627) — 칸 값은 계수라 그대로는 안 읽힌다. **그 레벨에서 더하는 값**(정수)으로 바꿔 찍는다 [2026-12-02 · SCREEN_DESIGN §7 · ADR-1501].
 *   곱하는 곡선은 전투 시트(`hero.computeCombat`)와 같은 `SYS.formula` 함수다 — 계수 × growthMult(레벨) · × weaponMid(레벨). 그 밖의 축은 값 그대로
 */
const MASTERY_LEVEL_CURVE = { hp_flat_growth: 'growthMult', dr_flat_growth: 'growthMult', dmg_max_weapon_pct: 'weaponMid' };
const masteryShownValue = (stat, v, level) => MASTERY_LEVEL_CURVE[stat] ? Math.round(v * SYS.formula[MASTERY_LEVEL_CURVE[stat]](level)) : v;

function masteryTipCard(node, rankLabel = t('sk.tip.rank', { n: node.rank, max: node.maxRank }), owner = {}) {
    const fb = statRow(node.stat) ?? M.MASTERY_LABELS[node.stat];   // 마스터리에만 있는 축(탐욕 T3)은 mock 이 단위를 든다
    const name = masteryDisplayName(node, owner.cls);
    // 효과 = 「무엇이 n 증가한다」 — 축마다 통째인 문장 · 값은 부호 없이(동사가 방향을 든다 · SCREEN_DESIGN §7 · ADR-0332)
    const key = `sk.masteryEffect.${node.stat}`;
    // 값 = 지금 랭크의 합(`hero.masteryRankValue` — 죄종 T3 는 5랭크가 두 배 · R627) · 안 찍은 칸(0랭크)은 1랭크 값 · 랭크당 값은 안 적는다(ADR-1337) — 조건부 칸(R343)은 값이 하나다.
    //   `masteryState.total` 은 소수 셋째 자리에서 잘려(0.0072 → 0.007) 색욕 ① 같은 잔 값이 틀어진다 — 노드 정의로 다시 받는다
    const one = node.rank === 0 || SYS.hero.masteryWiden(node.cond, 1);
    const def = SYS.hero.masteryById[node.id];
    const total = def ? SYS.hero.masteryRankValue(def, node.rank) : node.total;
    // 레벨로 크는 칸의 레벨 = 판 주인 영웅 · 영웅이 없는 도감 예시는 그 칸이 열리는 레벨 (ADR-1501)
    const shown = masteryShownValue(node.stat, one ? node.value : total, owner.level ?? node.unlockLevel ?? 1);
    // 끝 랭크에서 문장이 바뀌는 칸은 `<key>_max`(죄종 T4 전리품 5랭크 = 그 라운드 끝까지 · R634 · ADR-1510) — 사전에 `_max` 가 없는 칸은 그대로
    const atMax = node.rank > 0 && node.rank >= node.maxRank && has(`${key}_max`);
    // 죄종 T4 칸은 고정 몫(초 · 겹 · 상한 · 몫)도 숫자로 채운다 — `balance.csv` 키 · 칸이 아니면 빈 객체 (R641 · ADR-1514)
    const hl = s => `<span class="tip-hl">${s}</span>`;
    const effect = t(atMax ? `${key}_max` : has(key) ? key : 'sk.masteryEffect', {
        stat: L(M.statLabel(node.stat, fb)),
        v: hl(M.baseValue(node.stat, shown, fb)),
        ...M.masteryAux(node.stat, shown, D.balance, hl),
    });
    const card = el('div', 'tip-card skill mastery');
    const color = masteryAccent(owner);
    if (color) card.style.borderTopColor = color;
    const gate = masteryGateText(node.gate, owner.cls, owner);
    // 「지금 장비로는 꺼짐」 꼬리는 뺐다 [2026-09-27 사용자 지시] · 꺼진 칸도 흐리지 않는다 [2026-10-06 · ADR-0516]
    const gateLine = gate ? `<div class="tip-line tip-gate">${gate}</div>` : '';
    // 조건부 칸(죄종 T3 · R468)은 조건이 효과의 일부다 — 장비 조건과 같은 자리 · 같은 모양 한 줄 (2026-10-05)
    const cond = masteryCondText(node.cond, node.rank);
    const condLine = cond ? `<div class="tip-line tip-gate">${cond}</div>` : '';
    card.innerHTML = `<div class="tip-name">
            <span class="tip-title"><span class="tip-sk-ico">${masteryIconHtml(node.id, owner, 'tip-sk-img')}</span>${name}</span>
            <span class="tip-rank">${rankLabel}</span>
        </div>
        <div class="tip-line">${effect}</div>${condLine}${gateLine}`;
    return card;
}

/**
 * 확정된 모든 마스터리 칸은 노드 ID별 아이콘을 표시한다. 세부 정보는 hover 툴팁이 보여준다.
 * 잠긴 칸은 필요 레벨, 모든 칸은 현재 랭크를 그림 위에 별도로 표시한다.
 * 낀 장비가 안 켠 칸(`on === false`)은 그림이 흐리다(2026-10-30 복원 · ADR-0972) — 찍기는 그대로 된다(랭크는 캐릭터에 쌓인다 · skill_design §3-5) ·
 * 전투가 판정하는 조건 칸(`cond`)은 그릴 때 켜졌는지 몰라 흐리지 않는다
 */
function masteryCell(node, owner = {}) {
    if (!node) return `<div class="sk-cell empty"></div>`;
    const taken = node.rank > 0;
    const cls = `sk-cell icon-only${taken ? ' taken' : ''}${node.rank >= node.maxRank ? ' full' : ''}`
        + `${node.unlocked ? '' : ' locked'}${node.canLearn ? ' can' : ' dim'}${node.gate && node.on === false ? ' off' : ''}`;
    const label = masteryDisplayName(node, owner.cls);
    const gate = masteryGateText(node.gate, owner.cls, owner);
    return `<div class="${cls}" data-node="${node.id}"
                 aria-label="${label} ${node.rank}/${node.maxRank}${gate ? `, ${gate}` : ''}">
                ${masteryIconHtml(node.id, owner, 'sk-icon-art')}
                ${node.unlocked ? '' : `<span class="sk-icon-lock" aria-hidden="true">${t('sk.needLv', { lv: node.unlockLevel })}</span>`}
                <span class="sk-icon-rank" aria-hidden="true">${node.rank}/${node.maxRank}</span>
            </div>`;
}

/**
 * 마스터리 판 하나 — **위에서 아래로 쌓는다** (2026-08-28 사용자 지시 · SCREEN_DESIGN §7).
 * 마스터리는 가지가 갈리는 트리가 아니라 쌓는 구조라(skill_design §3-4) **줄 하나가 한 단계**다.
 * 윗줄이 먼저 열리고 아랫줄일수록 늦게 열린다 — 스킬 창 판만 줄 머리 띠에 `Tier I ~ IV` 를 적는다(2026-11-14 · ADR-1082 · 도감 판은 안 단다).
 *   잠금은 칸이 필요 레벨로 말하고, 빈 줄은 점선 프레임이 말한다(설명 문구는 도움말 탭 — ui 원칙 4).
 * 프레임(3줄 × 3칸)은 CSV 행 수와 무관하게 고정 — 비어 있어도 그려야 어디까지 갈 수 있는지가 보인다.
 * 죄종·직업 판은 프레임 아래에 빈 칸 하나를 더 둔다.
 */
function masteryBox({ tag, title, sub, nodes, onLearn, onUnlearn, locked, preview = false, bands = false, sin = null, cls = null, sinGear = null, level = null }) {
    // sinGear = 낀 죄종 장비 수 — 죄종 T2-1 의 「2/3」 (2026-10-05) · level = 판 주인 영웅 레벨 — 레벨로 크는 칸의 값(죄종 T3 · ADR-1501 · 도감 판은 없다)
    const owner = { sin, cls, sinGear, level };
    const color = masteryAccent(owner);
    // `locked` — true = 흐린 판(도감의 미기획 판) · 문자열 = 격자 위 잠김 베일 + 그 한 줄(스킬 창의 전직 판)
    const box = el('div', `sk-box${locked === true ? ' locked' : ''}${color ? ' mastery-colored' : ''}`);
    if (color) box.style.setProperty('--mastery-color', color);
    const { tiers, nodes: perTier } = M.MASTERY_GRID;
    const rows = [];
    // 줄 머리 띠 [R473 · 2026-11-14 ADR-1082] — 스킬 창(찍는 판) · 도감 판(`bands` — 숫자 0 · ADR-1116)의 각 줄 위에 `Tier n` · 구분선 · 「쓴 / 상한」.
    //   값은 `masteryState` 의 칸이 든다(rowUsed · rowCap)
    const rowCap = ((onLearn && !preview) || bands) && nodes.length ? D.balance.mastery_row_points : 0;
    for (let ti = 1; ti <= tiers; ti++) {
        const mine = nodes.filter(n => n.tier === ti);
        const cells = [];
        for (let i = 0; i < perTier; i++) cells.push(masteryCell(mine[i] ?? null, owner));
        const used = mine[0]?.rowUsed ?? 0, cap = mine[0]?.rowCap ?? rowCap;
        // 줄 점수가 차면 그 줄의 안 찍은 칸이 어둡다 — 찍은 칸은 밝게 남는다 (2026-11-15 사용자 지시 · ADR-1194)
        const rowFull = used >= cap ? ' full' : '';
        rows.push(rowCap
            ? `<div class="sk-tier"><div class="sk-row-cap${rowFull}"><span class="sk-tier-n">${t('sk.tier', { n: M.roman(ti) })}</span>`
                + `<i class="sk-row-cap-line" aria-hidden="true"></i><span class="sk-row-cap-v">${used}/${cap}</span></div><div class="sk-row${rowFull ? ' row-full' : ''}">${cells.join('')}</div></div>`
            : `<div class="sk-row">${cells.join('')}</div>`);
    }
    // 넷째 줄(T4)도 세 칸 — 칸이 없는 자리는 빈 프레임 (SCREEN_DESIGN §7 · ADR-1039)
    // 죄종 판은 죄종 아이콘 · 직업 판은 직업 아이콘을 제목 앞에 — 판 색으로 칠한 마스크다 (SCREEN_DESIGN §7 · ADR-0368 · ADR-0375)
    const headArt = sin ? M.sinIcon(sin) : cls ? M.classIcon(cls) : null;
    box.innerHTML = `
        <div class="sk-box-head">
            ${tag ? `<span class="sk-tag">${tag}</span>` : ''}${headArt ? `<i class="sk-head-icon" aria-hidden="true" style="-webkit-mask-image:url('${headArt}');mask-image:url('${headArt}')"></i>` : ''}<span class="sk-title">${title}</span>
            ${sub ? `<span class="muted sk-sub">${sub}</span>` : ''}
        </div>
        <div class="sk-grid">${rows.join('')}</div>`;
    // 잠긴 판은 격자 위에 잠김 베일 (§7 · §13-1) — 한 줄은 부르는 쪽이 준다(전직 판 = 「전직 필요」)
    if (typeof locked === 'string') { const g = box.querySelector('.sk-grid'); g.classList.add('lock-host'); g.appendChild(lockVeilText(locked)); }
    const nodeById = new Map(nodes.map(n => [n.id, n]));
    box.querySelectorAll('.sk-cell[data-node]').forEach(c =>
        bindTipNode(c, () => {
            const node = nodeById.get(c.dataset.node);
            return preview
                ? masteryTipCard({ ...node, rank: 1, total: node.value }, t('ix.mastery.previewRank', { max: node.maxRank }), owner)
                : masteryTipCard(node, undefined, owner);
        }, {
            // 손가락은 우클릭이 없다 — 길게 눌러 뜬 툴팁 아래 [되돌리기] 가 1랭크를 되돌린다 (SCREEN_DESIGN §2 「터치 조작」 · ADR-0374)
            actions: onUnlearn && !preview
                ? () => (nodeById.get(c.dataset.node)?.rank > 0 ? [{ label: t('sk.unlearn'), run: () => onUnlearn(c.dataset.node) }] : [])
                : null,
        }));
    // 좌클릭 = 1랭크 · 우클릭 = 1랭크 되돌리기 (SCREEN_DESIGN §7 개정 2026-09-08 사용자 지시).
    // 브라우저 메뉴는 막는다 — 뜨면 되돌린 칸을 메뉴가 가려 결과가 안 보인다.
    // 손가락이 낸 contextmenu(안드로이드 길게 누르기)는 되돌리지 않는다 — 길게 누르기는 툴팁이다 (ADR-0374)
    if (onLearn) box.querySelectorAll('.sk-cell[data-node]').forEach(c => {
        c.onclick = () => onLearn(c.dataset.node);
        c.oncontextmenu = e => { e.preventDefault(); if (!isTouchInput()) onUnlearn?.(c.dataset.node); };
    });
    return box;
}

/**
 * 스킬 창 전직 판 — **세 줄** [2026-11-14 사용자 지시 · SCREEN_DESIGN §7 · ADR-1085 — 다섯 줄 · 스킬마다 제 열(ADR-1081)을 대체]:
 *   맨 위 = 전직 스킬 셋 · 아래 **가로 두 줄** = 공통 줄(갈래 칸 셋 · 스킬 없이도 찍힌다) · 스킬 줄(배운 스킬 하나의 크기 · 변형 1 · 변형 2 · 안 배웠으면 빈 프레임).
 *   안 배운 스킬 칸 누르기 = 배우기(전직 포인트 · 무료 · `game.advanceLearn`) · 배운 것이 있으면 **갈아끼기**(`game.advanceForget` → `advanceLearn`) ·
 *   배운 스킬 칸은 눌러도 아무 일 없다(크기는 스킬 줄 크기 칸 · ADR-1113) · 우클릭 = 되돌리기(`game.advanceForget`).
 *   공통 줄 · 스킬 줄 칸 = 누르기 +1 · 우클릭 −1(`game.advanceRank` · 손가락은 툴팁의 [되돌리기]). 판정(포인트 · 칸 상한 · 줄 합)은 `game.advanceState` 가 낸다 — 화면은 그리기만 한다
 */
const ADV_SLOTS = ['size', 'var1', 'var2'];
/** 전직 칸 값의 글 — 단위(`unit`)대로 · `pct` = %(소수 한 자리까지) · `x` = 배 · `sec` · `n` = 숫자 그대로 · `-` = 값 없음.
 *  초는 **틀이 쓴다**(「{v}초 · {v}s · {v}秒」 — `advance_node.csv` 의 `sec` 행 전부) — 값에도 붙이면 「1초초」가 된다 (2026-11-17) */
const advVal = (v, unit) => {
    if (!Number.isFinite(v)) return '';
    const r = x => (Math.round(x * 10) / 10).toString();
    return unit === 'pct' ? `${r(v * 100)}%` : unit === 'x' ? `×${r(v)}` : r(v);
};
/** 칸 설명 한 줄 — `{v}` = 지금 랭크 값(0 이면 1랭크 값) · `{a}` = 고정 인자 `arg` — **늘 숫자 그대로**(개수 · 초 · 겹 · 배수 — 단위는 틀이 쓴다 ·
 *  칸의 `unit` 은 `{v}` 의 것이라 `{a}` 에 빌리면 「0.5초」가 「50%초」로 찍혔다 · 2026-11-17) */
const advDesc = (desc, v, unit, a) => L(desc).replace(/\{v\}/g, `<span class="tip-hl">${advVal(v, unit)}</span>`).replace(/\{a\}/g, advVal(a, 'n'));
/** 전직 판 칸 그림 — `icons/mastery/advance/<stem>` · 공통 줄 = `<advance_id>_<slot>` · 스킬 줄 = `<skill_id>_<size|var1|var2>` ·
 *  전직 스킬 그림과 같은 투톤이라 칠하지 않는다 · 그림이 없는 칸은 img 만 빠져 빈 칸이 된다 (ADR-1092) */
const advCellArt = stem => `<img class="sk-icon-art adv-cell-art" src="${M.packed(`./assets/art/icons/mastery/advance/${stem}${M.ICON_EXT}`)}" alt="" aria-hidden="true" onerror="this.remove()">`;
/** 공통 줄 칸 — 칸 그림 + 랭크 `n/5` · 이름은 툴팁 머리 · `adv` = 갈래 id · `on` = 누를 수 있는 판(스킬 창) (ADR-1092) */
const advCommonCell = (c, i, on, adv) => `<div class="sk-cell icon-only adv-cell${c.rank > 0 ? ' taken' : ''}${c.rank >= c.max ? ' full' : ''}${on ? (c.canUp ? ' can' : ' dim') : ' locked'}" data-advcommon="${i}" aria-label="${L(c.name)} ${c.rank}/${c.max}">`
    + `${advCellArt(`${adv}_${c.slot ?? i + 1}`)}<span class="sk-icon-rank" aria-hidden="true">${c.rank}/${c.max}</span></div>`;
/** 스킬 줄 칸 — 스킬 하나의 크기 · 변형 1 · 변형 2 가 가로 한 줄 · 칸마다 제 그림이라 갈아끼면 그 스킬의 칸 그림으로 바뀐다 (ADR-1085 · 1092) ·
 *  `on` = 누를 수 있는 판(스킬 창) · 도감은 `on` 없이 흐리다 */
const advRowCell = (id, i, rank, on, can, max) => `<div class="sk-cell icon-only adv-cell${rank > 0 ? ' taken' : ''}${rank >= max ? ' full' : ''}${on ? (can ? ' can' : ' dim') : ' locked'}" data-advtail="${id}" data-slot="${i}" aria-label="${L(skillInfo(id).name)} ${t(`sk.adv.slot.${ADV_SLOTS[i]}`)} ${rank}/${max}">`
    + `${advCellArt(`${id}_${ADV_SLOTS[i]}`)}<span class="sk-icon-rank" aria-hidden="true">${rank}/${max}</span></div>`;
/** 스킬 줄 빈 프레임 — 아직 안 배웠다 */
const ADV_ROW_EMPTY = '<div class="sk-cell empty"></div>'.repeat(3);
/** 줄 위 띠(스킬 창) — 줄 이름 · 선 · 「쓴 / 상한」 · 마스터리 판의 띠(`Tier n`)와 같은 모양 · 같은 높이라 세 판의 줄이 나란하다 ·
 *  이름 = 「전직 스킬」 · 「전직 스킬 강화」 · 「공통 마스터리」 · 첫 줄(스킬 셋)은 전직 포인트 쓴 / 전체(`learnPts`) (§7 · ADR-1109 · ADR-1112) */
/** 전직 판 머리 — 「<전직 이름> 마스터리」 + 제목 앞 전직 아이콘 · 판 색 = 전직 색(`advance.csv:color_hex` — 아이콘 · 머리 아래 줄 · 찬 줄 띠)을 `box` 에 건다 ·
 *  아이콘 그림은 `advance.csv:icon` · 비면 직업 아이콘 · 스킬 창 · 도감이 같이 쓴다 (2026-11-14 사용자 지시 · ADR-1107 · ADR-1116) */
/** 갈래 그림 — `advance.csv:icon` · 비면 직업 아이콘 · 판 머리 아이콘이 쓴다 (ADR-1107) */
const advArtUrl = (row, cls) => (row?.icon ? `./assets/art/icons/advances/${row.icon}${M.ICON_EXT}` : M.classIcon(cls));
function advHead(box, advanceId, cls, name) {
    const row = D.advanceRows.find(r => r.advance_id === advanceId);
    if (row?.color_hex) box.style.setProperty('--mastery-color', row.color_hex);
    const art = advArtUrl(row, cls);
    const icon = art ? `<i class="sk-head-icon" aria-hidden="true" style="-webkit-mask-image:url('${art}');mask-image:url('${art}')"></i>` : '';
    return `<div class="sk-box-head">${icon}<span class="sk-title">${name ? t('sk.mastery', { cls: name }) : t('sk.advTree')}</span></div>`;
}
const advBand = (key, used, cap) => `<div class="sk-row-cap${used >= cap ? ' full' : ''}"><span class="sk-tier-n">${t(`sk.adv.band.${key}`)}</span>`
    + `<i class="sk-row-cap-line" aria-hidden="true"></i><span class="sk-row-cap-v">${used}/${cap}</span></div>`;
/** 공통 줄 칸 툴팁 — 이름 · 지금 값(0 이면 1랭크 값) · 5랭크 값 */
const advCommonTip = c => el('div', 'tip-card skill mastery',
    `<div class="tip-name"><span class="tip-title">${L(c.name)}</span><span class="tip-rank">${t('sk.tip.rank', { n: c.rank, max: c.max })}</span></div>`
    + `<div class="tip-line">${t('sk.adv.commonNow', { v: `<span class="tip-hl">${advVal(c.rank > 0 ? c.value : c.per, c.unit)}</span>` })}</div>`
    + `<div class="tip-line muted">${t('sk.adv.bonusAt', { max: c.max, b: t('sk.adv.commonFull', { v: advVal(c.rank5, c.unit) }) })}</div>`);
/** 스킬 줄 칸 툴팁 — 칸 이름(`advance_node.csv:name_*`) · 효과(지금 랭크 · 0 이면 1랭크) · 5랭크 덤 */
const advTailTip = (n, i, rank, max) => {
    const isSize = i === 0;
    const body = isSize ? L(n.desc) : advDesc(n.desc, n.per * Math.max(1, rank), n.unit, n.arg);
    return el('div', 'tip-card skill mastery',
        `<div class="tip-name"><span class="tip-title">${L(n.name)}</span><span class="tip-rank">${t('sk.tip.rank', { n: rank, max })}</span></div>`
        + `<div class="tip-line">${body}</div>`
        + `<div class="tip-line${rank >= max ? '' : ' muted'}">${t('sk.adv.bonusAt', { max, b: advDesc(n.bonus.desc, n.bonus.v, n.bonus.unit, 0) })}</div>`);
};
function advanceBoard(h, adv) {
    const learned = adv.hero.skill;
    const lv = adv.hero.lv;
    const max = adv.hero.rowMax;
    const branch = adv.branches.find(b => b.id === adv.hero.advance);
    const skills = branch?.skills ?? [];
    const common = adv.hero.common.map(c => ({ ...c, max, per: branch?.common?.[c.slot - 1]?.per ?? c.value,
        rank5: branch?.common?.[c.slot - 1]?.rank5 ?? c.value }));
    const box = el('div', 'sk-box adv-board adv-tree');
    // 칸이 눌리나 — 배운 칸은 안 눌린다(전직 스킬은 하나 · 크기는 둘째 줄 크기 칸 · ADR-1113) · 아직 하나도 안 배웠으면 배우기(전직 포인트) ·
    //   배운 것이 있으면 나머지 둘은 **갈아끼기**(`swap` — 그림은 흐리고 눌린다 · ADR-1085) · 전직 스킬은 레벨이 없어 `Lv.n` 을 안 단다 (ADR-1190)
    const cell = id => {
        const mine = id === learned;
        const how = mine ? ' dim' : learned ? ' swap' : adv.hero.canLearn ? ' can' : ' dim';
        return `<div class="sk-cell icon-only${mine ? ' taken' : ''}${how}" data-advskill="${id}" aria-label="${L(skillInfo(id).name)}">`
            + `<span class="adv-ico" aria-hidden="true">${skillImg({ id })}</span></div>`;
    };
    // 스킬 줄 = 배운 스킬 하나의 칸 셋(`advanceState.hero.row` · 칸 정의는 `nodes`) — 갈아끼면 이 줄이 그 스킬로 바뀐다
    const tails = learned ? adv.nodes[learned] ?? [] : [];
    const rankOf = i => adv.hero.row[i]?.rank ?? 0;
    const sum = a => a.reduce((s, x) => s + (x.rank ?? 0), 0);
    // 안 배웠으면 스킬 줄은 회색 자물쇠 칸 셋 — 전직 스킬을 하나 배우면 열린다 (2026-11-14 사용자 지시 · SCREEN_DESIGN §7)
    const lockedRow = `<div class="sk-cell empty adv-lock"><span class="lock-ico" aria-hidden="true">${M.lockIcon(true)}</span></div>`.repeat(3);
    const line = tails.length ? ADV_SLOTS.map((_, i) => advRowCell(learned, i, rankOf(i), true, !!adv.hero.row[i]?.canUp, max)).join('') : lockedRow;
    box.innerHTML = `
        ${advHead(box, adv.hero.advance, h.cls, branch ? L(branch.name) : null)}
        <div class="sk-grid">
            <div class="sk-tier">${advBand('skill', adv.hero.learnPts.have - adv.hero.learnPts.free, adv.hero.learnPts.have)}<div class="sk-row adv-skill-row">${skills.map(cell).join('')}</div></div>
            <div class="sk-tier">${advBand('line', sum(adv.hero.row), max)}<div class="sk-row adv-line-row">${line}</div></div>
            <div class="sk-tier">${advBand('common', sum(common), max)}<div class="sk-row adv-common-row">${common.map((c, i) => advCommonCell(c, i, true, adv.hero.advance)).join('')}</div></div>
        </div>`;
    // 스킬 줄 자물쇠 칸 — 올리면 「전직 스킬 습득」 (§7 · ADR-1181)
    box.querySelectorAll('.adv-lock').forEach(x => lockTip(x, t('sk.adv.lineNeed')));
    const cb = combatOf(h);
    const tipCtx = { period: cycleOf(h), ...rangeCtx(cb), hpMax: cb.hp_max, atkType: cb.attack_type, stats: h.stats, cdr: cb.cooldown_reduction, coolMinus: cb.option_fx?.coolMinus ?? 0, skillTags: cb.option_fx?.skillTags, atkPct: cb.atk_pct_sum, healOut: cb.option_fx?.healOut };
    const done = r => { if (r.ok) save(); else if (r.err === 'points') flash('sk.err.points'); else flashErr('tr', r.err, 'advance'); render(); };
    /** 되돌리기 — 무료 · 스킬 줄 전부 환급이라 확인을 묻지 않는다(마스터리 우클릭과 같은 문법 · §7) */
    const forget = () => done(SYS.game.advanceForget(G, h.uid));
    box.querySelectorAll('[data-advskill]').forEach(sc => {
        const id = sc.dataset.advskill;
        const mine = id === learned;
        // 설명창 — 배운 것은 크기를 얹은 숫자다(`up` = 크기 랭크 · tip.js `defOf`) · 안 배운 것은 Lv.1 · 맥락은 액티브 줄과 같다
        bindTipNode(sc, () => skillTipCard(mine ? { id, up: lv - 1, lv } : { id }, tipCtx),
            { actions: () => (mine ? [{ label: t('sk.unlearn'), run: forget }] : []) });   // 손가락은 우클릭이 없다 (ADR-0374)
        sc.onclick = () => {
            if (!mine) {
                // 갈아끼기 — 배운 것이 있으면 먼저 되돌린다(스킬 줄 전액 환급 · 무료라 확인을 묻지 않는다 · §3 · ADR-1085)
                if (learned) { const f = SYS.game.advanceForget(G, h.uid); if (!f.ok) { done(f); return; } }
                const r = SYS.game.advanceLearn(G, h.uid, id);   // 전직 포인트
                if (r.ok) flash('sk.adv.leveled', { skill: L(skillInfo(id).name), n: 1 });
                else if (learned) save();   // 되돌리기는 이미 됐다 — 그 상태를 남긴다
                done(r);
            }
            // 배운 칸은 눌러도 아무 일 없다 — 크기 +1 은 둘째 줄(전직 스킬 강화) 크기 칸의 몫 (2026-11-14 사용자 지시 · ADR-1113)
        };
        sc.oncontextmenu = e => { e.preventDefault(); if (mine && !isTouchInput()) forget(); };
    });
    const rank = (line, i, d) => done(SYS.game.advanceRank(G, h.uid, line, i, d));
    box.querySelectorAll('[data-advcommon]').forEach(c => {
        const i = Number(c.dataset.advcommon);
        bindTipNode(c, () => advCommonTip(common[i]), { actions: () => (common[i].rank > 0 ? [{ label: t('sk.unlearn'), run: () => rank('common', i, -1) }] : []) });
        c.onclick = () => rank('common', i, 1);
        c.oncontextmenu = e => { e.preventDefault(); if (!isTouchInput() && common[i].rank > 0) rank('common', i, -1); };
    });
    box.querySelectorAll('[data-advtail]').forEach(c => {
        const i = Number(c.dataset.slot);
        bindTipNode(c, () => advTailTip(tails[i], i, rankOf(i), max),
            { actions: () => (rankOf(i) > 0 ? [{ label: t('sk.unlearn'), run: () => rank('skill', i, -1) }] : []) });
        c.onclick = () => rank('skill', i, 1);
        c.oncontextmenu = e => { e.preventDefault(); if (!isTouchInput() && rankOf(i) > 0) rank('skill', i, -1); };
    });
    return box;
}

/**
 * 스킬 트리 — **창 본문**이다 (SCREEN_DESIGN §7 개정 2026-09-01 사용자 지시).
 * 옛 스킬 탭에서 옮겨 왔고, 옮기며 **영웅 띠 한 벌이 사라졌다** — 대상 영웅은 캐릭터 탭이 이미 골랐다.
 * 배치·규칙(판 셋이 나란히 · 판 안에서 단계가 세로)은 탭이던 시절 그대로다.
 */
function skillTreeBody() {
    const h = heroById(state.heroUid);
    const wrap = el('div', 'cols c-skill');

    // 판정(해금·상한·포인트)은 전부 여기서 온다 — 렌더러는 그리기만 한다 (SCREEN_DESIGN §7)
    const ms = SYS.game.masteryState(G, h.uid);
    const adv = SYS.game.advanceState(G, h.uid, now());
    const spent = ms.nodes.reduce((a, n) => a + n.rank, 0);

    /** 1랭크 찍기 — 거절 사유는 state 가 코드로 낸다 (INTERFACE §3) */
    const learn = id => {
        const r = SYS.game.learnMastery(G, h.uid, id);
        if (r.ok) save();           // 쓰러진 영웅도 받는다 (R300)
        else if (r.err === 'locked') flash('sk.err.locked', { lv: ms.nodes.find(n => n.id === id)?.unlockLevel ?? 0 });
        else if (r.err === 'maxRank') flash('sk.err.maxRank');
        else if (r.err === 'points') flash('sk.err.points');
        else if (r.err === 'rowFull') flash('sk.err.rowFull', { n: D.balance.mastery_row_points });   // 줄마다 점수 합 (R473)
        else if (r.err === 'pickOne') flash('sk.err.pickOne');   // 4단 셋 중 하나 (R437)
        else if (r.err === 'prevRow') flash('sk.err.prevRow', { tier: t('sk.tier', { n: M.roman(r.tier) }), n: D.balance.mastery_row_points });   // 윗줄부터 (R502)
        render();
    };

    /** 1랭크 무르기 — 우클릭. 무료·수시라 확인을 묻지 않는다 (SCREEN_DESIGN §7) */
    const unlearn = id => {
        const r = SYS.game.unlearnMastery(G, h.uid, id);
        if (r.ok) save();
        else if (r.err === 'noRank') flash('sk.err.noRank');
        else if (r.err === 'nextRow') flash('sk.err.nextRow', { tier: t('sk.tier', { n: M.roman(r.tier) }) });   // 아랫줄부터 무른다 (R502)
        render();
    };

    const c1 = el('div');
    const pp = el('div', 'panel');
    // 초기화 버튼은 **제목 줄 오른쪽**에 선다 [2026-09-27 사용자 지시 「높이를 줄여」] — 옛 자리(숫자 아래 한 줄)가 창 높이를 정하고 있었다
    const ph = helpHeading('h2', '', `<span>${t('sk.points.h')}</span>`, 'skill_points');
    pp.appendChild(ph);
    // 스킬 포인트 오른쪽에 전직 포인트(전직 스킬 배우기 몫 · 전직한 영웅만) — 같은 「남은 / 전체」 모양 (2026-11-14 · ADR-1104)
    const ptsGroup = (free, have, label) => `<div class="sk-pts">${free}
            <span class="muted" style="font-size:var(--fs-sm)">/ ${have}</span>
            <span class="muted" style="font-size:var(--fs-xs);margin-left:6px">${label}</span></div>`;
    const lp = adv.hero.learnPts;
    pp.appendChild(el('div', 'sk-pts-row', ptsGroup(ms.points, adv.hero.points.have, t('sk.points.left'))
        + (lp.have > 0 ? ptsGroup(lp.free, lp.have, t('sk.points.adv')) : '')));
    // 죄종 · 직업 · 전직 모두 위의 같은 스킬 포인트 지갑을 쓴다.
    // 초기화는 **한 번 클릭** — 무료·수시이고 전액 환급이라 되돌릴 수 없는 행동이 아니다 (SCREEN_DESIGN §7)
    const reset = el('button', 'btn sm', t('sk.reset'));
    reset.disabled = spent === 0;
    reset.onclick = () => {
        const r = SYS.game.resetMastery(G, h.uid);
        if (r.ok) { save(); flash('sk.reset.done', { n: r.refunded }); }
        render();
    };
    ph.appendChild(reset);
    c1.appendChild(pp);
    c1.appendChild(activeSlots(h));
    wrap.appendChild(c1);

    const sin = sinName(h.sin);
    const cls = className(h.cls);
    // 판 셋이 나란히 — 옛 화면은 셋을 세로로 쌓아 한 화면에 안 들어왔다 (2026-08-28, SCREEN_DESIGN §7)
    // 판 머리는 **제목 한 줄**이다 — 부제(공유 · 직업 줄 · 전직 해금)는 뺐다 [2026-09-27 사용자 지시]
    wrap.appendChild(masteryBox({
        title: t('sk.sinTree', { sin }),
        nodes: ms.nodes.filter(n => n.treeKind === 'sin'), onLearn: learn, onUnlearn: unlearn, sin: h.sin, sinGear: ms.sinGear, level: h.level,
    }));
    wrap.appendChild(masteryBox({
        title: t('sk.mastery', { cls }),
        nodes: ms.nodes.filter(n => n.treeKind === 'class'), onLearn: learn, onUnlearn: unlearn, cls: h.cls,
    }));
    // 전직 판 [2026-10-06 · R216 · 개정 2026-10-08 · SCREEN_DESIGN §7 · ADR-0542] — 전직 전이면 **같은 프레임의 빈 판 + 잠김 베일** ·
    //   **전직하면 열린다** — 갈래의 전직 스킬 셋을 여기서 배운다(스킬을 안 배운 채로도 판이 선다)
    wrap.appendChild(h.advance ? advanceBoard(h, adv) : masteryBox({
        title: t('sk.advTree'),
        nodes: [], locked: t('sk.advNeed'),
    }));
    return wrap;
}

/* ═══════════ 파티 전술 — 작전 카드 (SCREEN_DESIGN §15 · R586 · ADR-1383 · ADR-1384) ═══════════
   칸은 지휘 천막 랭크가 열고(R137) 칸에 드는 것은 **드랍으로 얻는 소모품 카드**다 — 장착할 때 옵션 줄 둘을 굴리고 카드 인챈트로 줄 둘을 함께 다시 굴린다 (tactic_card_design §3 · §5 · R605).
   판정(열림 · 적용 값 · 버프 몫 · 인챈트 가능 · 가방)은 전부 `game.tacticState` 가 실어 온다 — 렌더러는 세지 않는다. */

/** 카드 이름 — `tc.name.<카드>`(영어가 원본 · 한글은 직역 — CLAUDE.md 규칙 6) */
const tacticCardName = id => t(`tc.name.${id}`);
/** 카드 그림 — 가로 3:2 원화. 그림 없는 카드는 공통 전술 문양. */
function tacticImg(card) {
    if (!card) return '';
    const art = M.tacticIcon(card.id);
    return `<span class="tc-badge${art ? '' : ' tc-badge-generic'}"><img src="${art ?? M.RUN_BUFF_ART.tactic}" alt="" loading="lazy" onerror="this.parentElement.remove()"></span>`;
}
/** 등급 칩 — 다섯 색(아이템 희귀도의 색을 빌린다 · 축은 별개 — §15) */
const tacticGradeChip = g => `<span class="rs-grade ${g}">${t(`rs.grade.${g}`)}</span>`;
/** 카드 효과 한 문장 — 규칙의 수치 p1 ~ p3 를 채운다: 초는 수(「4」 · 「1.5」) · 몫은 「30%」(`tactic.RULE_PARAMS` — 칸마다 `sec` · `frac`) · 효과만(CLAUDE.md 규칙 7) */
/** 카드 툴팁 — 이름 줄(그림 · 이름 = 등급 색 · **오른쪽 끝에 태그만**) · 효과 한 문장 (§15 · ADR-1440). 편성 탭 · 가방 창 · 출정 창 · 결투장 판 · 리포트가 같이 쓴다.
 *  `lines` 를 주면(가방 창의 사용한 카드 · ADR-1399) 아래에 옵션 줄 둘 — 줄 등급 칩 + 적용 값 */
function tacticTipCard(card, grade, lines = null) {
    const opt = lines?.length ? `<div class="tc-tip-lines">${lines.map(l => `<div class="tc-tip-line">${tacticGradeChip(l.grade)}<span class="rs-eff">${optionEffect(l.option, l.value)}</span></div>`).join('')}</div>` : '';
    return el('div', 'tip-card tc-tip', `<div class="tip-name tc-g-${grade}"><span class="tc-ico">${tacticImg(card)}</span><span class="tc-tip-nm">${tacticCardName(card.id)}</span><span class="tc-tip-tag">${t(`tc.tag.${card.tag}`)}</span></div>`
        + `<div class="tip-effect-summary">${tacticEffectText(card)}</div>${opt}`);
}
/** 카드 행 — 왼쪽 카드(누르면 가방 창 — 어느 칸이든 같은 가방 · 그 칸에 넣는다 · ADR-1384 · 2026-11-27) + 오른쪽 옵션 줄 둘 (§15 · ADR-1383) — 카드가 든 행은 줄 위에 효과 한 문장(ADR-1431).
 *  카드가 든 칸 = **그림 한 장만**(이름 · 등급 칩 · 가방 n 없음 · 등급은 왼쪽 변 색 · 이름 · 효과는 툴팁 · ADR-1392) ·
 *  빈 칸 = 점선 카드만(칸 이름 없음 — 갈래가 없다 · 2026-11-27) · 잠긴 칸 = 자물쇠 + 여는 지휘 천막 랭크 — 줄 자리가 빈다 · 가방 수 글자는 없다(ADR-1412) ·
 *  **잠긴 칸은 안 눌린다**(가방 창이 안 뜬다 · ADR-1415). `no` = 칸 순번(1 부터 · `needOf` 가 받는다) */
function tacticRow(ts, slot, no) {
    const filled = slot.open && slot.card;
    const row = el('div', `tc-row${slot.open ? '' : ' locked'}${filled ? ' has-desc' : ''}`);
    row.dataset.slot = slot.slot;
    const inBag = slot.bag.filter(b => !b.block).length + slot.used.filter(u => !u.block).length;   // 이 칸에 넣을 수 있는 카드가 있나(다른 칸이 막는 카드는 안 센다) — 길 안내(`.tc-card.bag`)만 쓴다 · 글자로는 안 찍는다 (ADR-1412)
    const card = el('button', `tc-card${slot.card && slot.open ? ` art g-${slot.grade}` : slot.open ? ' empty' : ' locked'}${inBag ? ' bag' : ''}`);
    card.type = 'button';
    if (!slot.open) card.innerHTML = `<span class="tc-lock">${lockLine(needText('tactic_slots', no))}</span>`;
    else if (!slot.card) card.setAttribute('aria-label', t('rs.slotNo', { n: no }));   // 빈 칸 — 점선만(글자 없음 · ADR-1410 · ADR-1412 · 2026-11-27)
    else {
        card.innerHTML = `<span class="tc-art">${tacticImg(slot.card)}</span>`;   // 그림만 (ADR-1392)
        card.setAttribute('aria-label', tacticCardName(slot.card.id));
        bindTipNode(card, () => tacticTipCard(slot.card, slot.grade));   // 올리면 이름 · 태그 · 등급 · 효과 한 문장 (규칙 7)
    }
    if (slot.open) card.onclick = () => openTacticBag(slot.slot);
    else card.disabled = true;   // 잠긴 칸 — 눌러도 가방 창이 안 뜬다 (ADR-1415)
    row.appendChild(card);
    // 옵션 줄 위 = 카드 등급 칩 · 태그 칩(옵션 줄 등급 · 죄종 칩과 같은 세로줄 · ADR-1442) + 카드 효과 한 문장(툴팁과 같은 글 · 행 오른쪽 끝까지 · ADR-1431 · ADR-1485)
    if (filled) {
        const top = el('div', 'tc-top', `${tacticGradeChip(slot.grade)}<span class="tc-tag">${t(`tc.tag.${slot.card.tag}`)}</span>`);
        const right = el('div', 'tc-top-r');
        right.appendChild(el('div', 'tc-desc', tacticEffectText(slot.card)));
        top.appendChild(right);
        row.appendChild(top);
    }
    // 옵션 줄 — [인챈트]는 마지막 줄의 오른쪽 끝 = 행 오른쪽 아래 (ADR-1485)
    if (slot.open) slot.lines.forEach((line, k) => {
        const ln = tacticLine(line);
        if (filled && k === slot.lines.length - 1) ln.appendChild(tacticEnchantBtn(ts, slot));
        row.appendChild(ln);
    });
    return row;
}
/** 죄종 칩 — 옵션 줄의 죄종(그 옵션 행의 `sin` · R608) · 글자 · 테두리 = 그 죄종 색(카드 아래 판의 죄종 줄과 같은 색) · 등급 칩과 같은 크기 (ADR-1441) */
const tacticSinChip = sin => (sin ? `<span class="tc-sin" style="color:${sinColor(sin)}">${sinName(sin)}</span>` : '<span></span>');
/** 옵션 줄 한 줄 — 등급 칩 · 죄종 칩 · 효과(적용 값 — 버프 몫을 탄 값 · ADR-0753) · 버프 몫 %는 안 적는다(아래 판이 적는다 · ADR-1485) (ADR-1441) */
function tacticLine(line) {
    return el('div', 'tc-line', `${tacticGradeChip(line.grade)}${tacticSinChip(line.option?.sin)}<span class="rs-eff">${optionEffect(line.option, line.value)}</span>`);
}
/** [인챈트 {골드}G] — **카드마다 하나** · 행 오른쪽 아래(마지막 옵션 줄의 오른쪽 끝 · ADR-1485) · 값 = 그 카드 등급의 한 번 값(`enchantGold` · 골드만 · ADR-1443) ·
 *  모자라면 꺼진다(`canEnchant`) · 누르면 그 카드의 줄 둘이 함께 바로 바뀐다 (§15 · ADR-1439) */
function tacticEnchantBtn(ts, slot) {
    const b = el('button', 'btn sm tc-ench', t('rs.enchant', { g: (slot.enchantGold ?? 0).toLocaleString() }));
    b.disabled = !slot.canEnchant;
    b.onclick = () => enchantTacticCard(slot.slot);
    return b;
}
/** 카드 인챈트 — 그 카드의 줄을 모두 다시 굴려 그 자리에서 바뀐다(`game.enchantTactic` · 고르기 없음 · D4 · R605). 플래시 = 새 줄들(등급 · 적용 값 — 다시 읽은 `tacticState` · 줄 자리 순) */
function enchantTacticCard(slot) {
    const r = SYS.game.enchantTactic(G, slot);
    if (!r.ok) { flash(`pt.err.${r.err}`); render(); return; }
    save();
    const now = (SYS.game.tacticState(G).slots.find(s => s.slot === slot)?.lines ?? []).filter(l => r.at.includes(l.i));
    if (now.length) flash('rs.ench.done', { lines: now.map(l => `${t(`rs.grade.${l.grade}`)} ${optionEffect(l.option, l.value)}`).join(' · ') });
    render();
}
/** 가방 창을 연다 — 넣을 칸 · 첫 누름 · 고른 카드를 걷고 등급 탭은 「전체」로 (§15 · ADR-1384 · ADR-1399) */
function openTacticBag(slot) { state.tcSlot = slot; state.tcArm = null; state.tcPick = null; state.tcGrade = 'all'; openModal('tacticBag'); }
/** 가방 창 머리 — 「작전 카드」 (어느 칸을 눌러도 같은 가방 · 2026-11-27 · ~~카드 조각~~ ADR-1443) */
function tacticBagHead() {
    const head = document.createDocumentFragment();
    head.appendChild(helpHeading('h2', '', t('rs.bag.h'), 'tactics'));
    return head;
}
/** 가방 창 본문 — 위 = **사용 중인 카드**(편성마다 칸 셋 · 넣을 칸 = 하늘색 · 고른 카드를 막는 칸 = 빨간 테두리 · 나가 있는 편성이면 자물쇠 한 줄) · **등급 탭**(전체 · 일반 ~ 레전더리 — 아래 두 덩어리를 같이 거른다) ·
 *  가운데 = **사용한 카드** · 아래 = **새 카드** — 셋 다 인벤토리 같은 그림 칸 격자(테두리 = 등급 색 · 새 카드는 ×n · 올리면 툴팁 · 사용한 카드는 옵션 줄 둘도) ·
 *  칸을 누르면 고른다(`state.tcPick` · 하늘색) · 맨 아래 줄 = 고른 카드 + [장착] · 사용한 카드면 [버리기] (§15 · ADR-1399 · ADR-1390 · R589 · ADR-1443).
 *  장착은 한 번(칸의 카드는 사용한 카드로 간다) · 버리기는 두 번(§3 — 첫 누름은 `state.tcArm` 에 그 버튼을 걸고 글만 바꾼다) · 장착하면 창이 닫힌다 · 「새 카드」 머리의 [합성] = 합성 창.
 *  꺼짐 판정은 `tacticState` 가 낸 것만 읽는다 — 칸의 `open` · `lock` · 카드의 `block`(같은 카드 · 같은 태그가 든 다른 칸 · 2026-11-27) · 판의 `usedFull` */
function tacticBagBody() {
    const ts = SYS.game.tacticState(G);
    const k = ts.slots.findIndex(s => s.slot === state.tcSlot);
    const slot = ts.slots[k];
    const body = el('div', 'tcb-body');
    // [장착] — 한 번 · 거절은 플래시(`pt.err.<code>`) · 성공하면 창을 닫는다
    const equipBtn = (disabled, run) => {
        const b = el('button', 'btn sm primary tcb-equip', t('rs.bag.equip'));
        b.disabled = disabled;
        b.onclick = () => {
            state.tcArm = null;
            const r = run();
            if (!r.ok) { flash(`pt.err.${r.err}`); render(); return; }
            save();
            flash('rs.equip.done', { card: tacticCardName(r.card) });
            closeModal();
        };
        return b;
    };
    // [버리기] — 사용한 카드만 · 언제나 두 번 · 돌려받는 것 없음 · 창은 그대로 (R611 · ADR-1443 — 옛 [분해])
    const discardBtn = u => {
        const arm = `discard|${u.i}`, armD = state.tcArm === arm;
        const b = el('button', `btn sm tcb-dis${armD ? ' danger' : ''}`, t(armD ? 'rs.bag.discardConfirm' : 'rs.bag.discard'));
        b.onclick = () => {
            if (!armD) { state.tcArm = arm; render(); return; }
            state.tcArm = null;
            const r = SYS.game.discardUsedTactic(G, u.i);
            if (!r.ok) { flash(`pt.err.${r.err}`); render(); return; }
            save();
            state.tcPick = null;   // 자리 번호가 밀린다
            flash('rs.discard.done', { card: tacticCardName(r.card) });
            render();
        };
        return b;
    };
    const section = (name, right) => {
        const sec = el('div', 'tcb-sec');
        const h = el('div', 'tcb-sec-h', `<span class="tcb-sec-name">${name}</span>`);
        if (right) h.appendChild(right);
        sec.appendChild(h);
        body.appendChild(sec);
        return sec;
    };
    const pick = state.tcPick;
    const isPick = (kind, id) => pick?.kind === kind && pick.id === id;
    // 그림 칸 — 인벤토리 칸(`.inv-cell.filled`) · 테두리 = 등급 색(리포트 카드 칸 `.tc-drop` 을 빌린다) · 새 카드는 오른쪽 아래 ×n · 누르면 고르기(다시 누르면 풀림)
    const cell = (kind, id, card, g, n, tip) => {
        const c = el('div', `inv-cell filled tc-drop tcb-cell ${kind} tc-g-${g}${isPick(kind, id) ? ' pick' : ''}`,
            `<span class="inv-icon">${tacticImg(card)}</span>${n ? `<span class="inv-lv">×${n.toLocaleString()}</span>` : ''}`);
        c.setAttribute('aria-label', tacticCardName(card.id));
        bindTipNode(c, tip);
        c.onclick = () => { state.tcPick = isPick(kind, id) ? null : { kind, id }; state.tcArm = null; render(); };
        return c;
    };
    // 격자 — 칸이 없으면 안 세운다(머리만 남는다 · 빈 상태 문구 없음 · ADR-1410)
    const grid = (sec, cells) => {
        if (!cells.length) return;
        const g = el('div', 'inv-cells wide tcb-cells');
        g.append(...cells);
        sec.appendChild(g);
    };
    // 위 = 사용 중인 카드 — **편성마다 칸 셋**(Party I · II · III 의 칸 1 · 2 · 3 · 같은 그림 칸 · 올리면 툴팁 + 그 편성 파티로 잰 옵션 줄 둘) · 고르지 않는다 (ADR-1428 · ADR-1430 · 2026-11-27)
    //   고른 편성의 **넣을 칸 = 하늘색**(`target`) · 고른 카드를 **막는 칸 = 빨간 테두리**(`block` — 같은 카드 · 같은 태그 · 글자 없음 · PLAN_tactic_tags D11)
    //   이름 = 편성 고르개와 같은 「Party n」 · 가방 창이 장착하는 편성(고른 편성)은 이름이 밝다 · 빈 칸 = 빈 그림 칸 · 안 열린 편성 = 자물쇠 칸(올리면 여는 진행 문턱 — 편성 고르개와 같은 줄)
    //   고른 편성이 나가 있으면 그 아래 자물쇠 한 줄(`lock` · R589) · 등급 탭은 이 덩어리를 안 거른다(가방 밖의 카드다)
    const inUse = section(t('rs.bag.inUse'));
    inUse.classList.add('tcb-in');
    const ps = SYS.game.presetState(G);
    const u = pick?.kind === 'used' ? slot.used.find(x => x.i === pick.id) : null;
    const b = pick?.kind === 'new' ? slot.bag.find(x => x.key === pick.id) : null;
    const sel = u ?? b;
    const blockAt = sel?.block ?? null;
    const parties = el('div', 'tcb-parties');
    for (let no = 1; no <= presetFull(); no++) {
        const open = no <= ps.presets.length;
        const col = el('div', `tcb-party${no === ps.activeNo ? ' on' : ''}${open ? '' : ' locked'}`);
        col.appendChild(el('span', 'tcb-party-name', (open ? '' : `<span class="lock-ico">${lockIcon(true)}</span>`) + t('pt.preset', { n: M.roman(no) })));
        if (!open) {
            // 안 열린 편성 — 칸 셋 자리에 자물쇠 칸 셋(열린 편성과 같은 칸 크기 · 올리면 여는 진행 문턱)
            const row = el('div', 'tcb-party-cells');
            for (const _ of SYS.tactic.SLOTS) {
                const c = el('div', 'inv-cell tcb-cell locked', lockIcon(true));
                bindTipNode(c, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${presetLockText(no)}</div>`));
                row.appendChild(c);
            }
            col.appendChild(row);
        } else {
            const row = el('div', 'tcb-party-cells');
            const on = no === ps.activeNo;
            for (const s of on ? ts.slots : SYS.game.tacticState(G, undefined, no).slots) {
                const mark = on && s.slot === state.tcSlot ? ' target' : on && s.slot === blockAt ? ' block' : '';
                let c;
                if (s.open && s.card) {
                    c = cell('cur', `cur${no}|${s.slot}`, s.card, s.grade, 0, () => tacticTipCard(s.card, s.grade, s.lines));
                    c.onclick = null;
                } else c = el('div', `inv-cell tcb-cell ${s.open ? 'vacant' : 'locked'}`, s.open ? '' : lockIcon(true));
                if (mark) c.classList.add(mark.trim());
                row.appendChild(c);
            }
            col.appendChild(row);
        }
        parties.appendChild(col);
    }
    inUse.appendChild(parties);
    if (slot.lock) inUse.appendChild(el('div', 'tcb-lock muted', lockLine(t(`rs.bag.lock.${slot.lock}`))));
    const canOut = slot.open && !slot.lock;   // 칸을 건드려도 되나 — 잠긴 칸 · 나가 있는 편성의 든 칸이면 [장착]이 꺼진다
    // 등급 탭 — 전체 · 일반 ~ 레전더리 · 바꾸면 고른 카드 · 첫 누름이 풀린다 (ADR-1399)
    const grade = SYS.tactic.GRADES.includes(state.tcGrade) ? state.tcGrade : 'all';
    body.appendChild(segmented([{ id: 'all', label: t('rs.bag.all') }, ...SYS.tactic.GRADES.map(g => ({ id: g, label: t(`rs.grade.${g}`) }))], grade,
        id => { state.tcGrade = id; state.tcPick = null; state.tcArm = null; render(); }));
    const pass = g => grade === 'all' || g === grade;
    // 가운데 = 사용한 카드 — 보관 수 · 가득 참 글자는 없다(가득 차면 새 카드의 [장착]이 꺼질 뿐 · ADR-1412)
    grid(section(t('rs.bag.used')), slot.used.filter(u => pass(u.grade)).map(u => cell('used', u.i, u.card, u.grade, 0, () => tacticTipCard(u.card, u.grade, u.lines))));
    // 아래 = 새 카드 — 머리 오른쪽 [합성](합성 창 · 새 카드가 없으면 꺼진다 · ADR-1443)
    const synthBtn = el('button', 'btn sm tcb-synth', t('rs.bag.synth'));
    synthBtn.disabled = !ts.bag.length;
    synthBtn.onclick = openTacticSynth;
    grid(section(t('rs.bag.new'), synthBtn), slot.bag.filter(b => pass(b.grade)).map(b => cell('new', b.key, b.card, b.grade, b.n, () => tacticTipCard(b.card, b.grade))));
    // 맨 아래 줄 = 고른 카드 + [장착] · 사용한 카드면 [버리기] — 고른 카드가 있을 때만 선다(ADR-1410 · ADR-1443) · 새 카드는 칸에 카드가 있고 보관이 가득 찼으면 [장착]이 꺼진다(빠질 카드를 둘 자리가 없다) ·
    //   다른 칸이 막는 카드(`block` — 같은 카드 · 같은 태그)면 [장착]이 꺼진다 — 까닭은 위 사용 중인 카드의 빨간 테두리(글자 없음 · 2026-11-27)
    if (sel && pass(sel.grade)) {
        const bar = el('div', 'tcb-pick');
        const v = el('span', `tcb-cur-v tc-g-${sel.grade}`, `<span class="tc-ico">${tacticImg(sel.card)}</span><span class="tc-name">${tacticCardName(sel.card.id)}</span>${tacticGradeChip(sel.grade)}`);
        bindTipNode(v, () => tacticTipCard(sel.card, sel.grade, u?.lines));
        const blocked = !canOut || !!sel.block || (!u && !!slot.card && ts.usedFull);
        bar.append(v, equipBtn(blocked, () => (u ? SYS.game.equipUsedTactic(G, slot.slot, u.i) : SYS.game.equipTactic(G, slot.slot, b.key))));
        if (u) bar.appendChild(discardBtn(u));
        body.appendChild(bar);
    }
    return body;
}
/* ── 작전 카드 합성 창 · 룰렛 (SCREEN_DESIGN §15 「합성 창」 · 「룰렛」 · ADR-1443 · R611) ── */

/** 룰렛을 띄우는 결과 등급의 바닥 — 이 등급 이상이면 띠가 돈다(사용자 「에픽이상이 뜨면」) · 화면 규칙이라 CSV 가 아니다 */
const TC_ROLL_FROM = 'epic';
/** 룰렛 띠가 도는 시간(ms) · 칸 수 · 처음 창 안 칸 · 결과 칸 자리 — 연출 값(게임 결과와 무관 · CSS `.tcr-*` 와 짝) ·
 *  지나가는 칸 = AT − START · 처음부터 창 왼쪽이 차도록 START 칸에서 시작 · 결과 오른쪽도 창 끝까지 칸이 찬다 (ADR-1449) */
const TC_ROLL_MS = 10000, TC_ROLL_CELLS = 40, TC_ROLL_START = 5, TC_ROLL_AT = 35;
/** 합성 창을 연다 — 넣을 칸 · 룰렛을 비우고 가방 창으로 돌아올 자리를 건다 */
function openTacticSynth() { state.tcSynth = []; state.tcRoll = null; state.tcArm = null; state.modalBack = 'tacticBag'; openModal('tacticSynth'); }
/** 넣을 카드 — 가방에 실제로 있는 만큼만 남긴다(다른 곳에서 쓴 카드 · 상한 · 순서는 넣은 순) */
function tacticSynthPicks(ts) {
    const have = Object.fromEntries(ts.bag.map(b => [b.key, b.n])), used = {};
    state.tcSynth = (state.tcSynth ?? []).filter(k => (used[k] = (used[k] ?? 0) + 1) <= (have[k] ?? 0)).slice(0, ts.synthMax);
    return state.tcSynth;
}
/** 합성 창 머리 — 「카드 합성」 */
function tacticSynthHead() {
    const head = document.createDocumentFragment();
    head.appendChild(helpHeading('h2', '', t('rs.synth.h'), 'tactics'));
    return head;
}
/** 확률 한 칸 — 1% 밑은 소수 한 자리 */
const tacticPct = p => `${p >= 0.01 ? Math.round(p * 100) : Math.round(p * 1000) / 10}%`;
/** 합성 창 본문 — 룰렛이 돌고 있으면 룰렛 · 아니면 위 넣을 칸 · 가운데 새 카드 격자 · 아래 결과 확률 + [합성 {골드}G] (ADR-1443) */
function tacticSynthBody() {
    if (state.tcRoll) return tacticRoulette(state.tcRoll);
    const ts = SYS.game.tacticState(G);
    const picks = tacticSynthPicks(ts);
    const byKey = Object.fromEntries(ts.bag.map(b => [b.key, b]));
    const body = el('div', 'tcb-body tcs-body');
    const sec = (name) => { const x = el('div', 'tcb-sec'); x.appendChild(el('div', 'tcb-sec-h', `<span class="tcb-sec-name">${name}</span>`)); body.appendChild(x); return x; };
    // 위 = 넣을 칸 — 상한만큼 한 줄 · 넣은 칸을 누르면 뺀다
    const inRow = el('div', 'tcs-in');
    for (let i = 0; i < ts.synthMax; i++) {
        const b = byKey[picks[i]];
        if (!b) { inRow.appendChild(el('div', 'inv-cell tcb-cell tcs-empty')); continue; }
        const c = el('div', `inv-cell filled tc-drop tcb-cell tc-g-${b.grade}`, `<span class="inv-icon">${tacticImg(b.card)}</span>`);
        c.setAttribute('aria-label', tacticCardName(b.card.id));
        bindTipNode(c, () => tacticTipCard(b.card, b.grade));
        c.onclick = () => { state.tcSynth.splice(i, 1); render(); };
        inRow.appendChild(c);
    }
    sec(`${t('rs.synth.in')} <b>${picks.length}</b> <span class="muted">/ ${ts.synthMax}</span>`).appendChild(inRow);
    // 가운데 = 새 카드 — ×n = 가방 수 − 넣은 수 · 0 이면 흐리고 안 눌린다 · 칸이 다 찼으면 안 넣는다
    const cells = ts.bag.map(b => {
        const left = b.n - picks.filter(k => k === b.key).length;
        const c = el('div', `inv-cell filled tc-drop tcb-cell tc-g-${b.grade}${left > 0 ? '' : ' tcs-out'}`,
            `<span class="inv-icon">${tacticImg(b.card)}</span><span class="inv-lv">×${left.toLocaleString()}</span>`);
        c.setAttribute('aria-label', tacticCardName(b.card.id));
        bindTipNode(c, () => tacticTipCard(b.card, b.grade));
        if (left > 0) c.onclick = () => { if (picks.length < ts.synthMax) { state.tcSynth.push(b.key); render(); } };
        return c;
    });
    if (cells.length) { const g = el('div', 'inv-cells wide tcb-cells'); g.append(...cells); sec(t('rs.bag.new')).appendChild(g); }
    // 아래 줄 = 결과 확률(등급 칩 + % · 아래 등급부터) + [합성 {골드}G]
    const grades = picks.map(k => byKey[k].grade);
    const odds = grades.length ? SYS.tactic.synthOdds(grades)?.odds : null;
    const gold = SYS.tactic.synthGold(grades);
    const foot = el('div', 'tcb-pick tcs-foot');
    foot.appendChild(el('span', 'tcs-odds-name muted', t('rs.synth.odds')));
    foot.appendChild(el('span', 'tcs-odds', odds ? Object.entries(odds).map(([g, p]) => `<span class="tcs-odd">${tacticGradeChip(g)}<b>${tacticPct(p)}</b></span>`).join('') : '—'));
    const go = el('button', 'btn sm primary tcs-go', t('rs.synth.go', { g: gold.toLocaleString() }));
    go.disabled = !grades.length || ts.gold < gold;
    go.onclick = runTacticSynth;
    foot.appendChild(go);
    body.appendChild(foot);
    return body;
}
/** 합성 — `game.synthTactic` 한 번 · 에픽 이상이면 룰렛(`state.tcRoll`) · 아니면 플래시 · 넣을 칸을 비운다 */
function runTacticSynth() {
    const r = SYS.game.synthTactic(G, state.tcSynth);
    if (!r.ok) { flash(`pt.err.${r.err}`); render(); return; }
    save();
    state.tcSynth = [];
    if (SYS.tactic.GRADES.indexOf(r.grade) >= SYS.tactic.GRADES.indexOf(TC_ROLL_FROM)) state.tcRoll = { card: r.card, grade: r.grade, pool: Object.keys(r.odds ?? {}), t0: now(), n: G.counters.tacticSynth ?? 0 };
    else flash('rs.synth.done', { grade: t(`rs.grade.${r.grade}`), card: tacticCardName(r.card) });
    render();
}
/** 룰렛 — 폭을 채운 카드 그림 칸 띠가 가로로 흘러 가운데 카드 한 장 크기 네모 창을 지나가다 느려지며 결과 카드가 창에 꼭 맞게 멈춘다 · 창 밖 좌우는 흐리게 ·
 *  띠 아래 글 = 도는 동안 「합성 중…」 · 멈추면 결과 이름 · 등급 칩 + [확인] · 지나가는 칸 = 이 합성에서 나올 수 있던 등급(`roll.pool`)의 카드(장식 — 결과는 로직이 이미 정했다) ·
 *  다시 그려도 처음부터 안 돈다 — 지난 시간을 음수 지연으로 넘겨 이어 간다 (ADR-1443 · ADR-1447 · ADR-1449) */
function tacticRoulette(roll) {
    const cards = SYS.tactic.cards;
    const pool = roll.pool?.length ? roll.pool : [roll.grade];
    const deco = [0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0];   // 장식 칸의 등급 순환 — 나올 수 있던 등급 중 낮은 쪽이 많고 높은 쪽이 가끔 스친다
    const spent = roll.hold ?? Math.max(0, now() - roll.t0), done = spent >= TC_ROLL_MS;   // `hold` = 개발용 정지(`&rollhold`)
    const box = el('div', 'tcb-body tcr-box');
    const view = el('div', `tcr-view${done ? ' done' : ''}`);
    const strip = el('div', 'tcr-strip');
    for (let i = 0; i < TC_ROLL_CELLS; i++) {
        const hit = i === TC_ROLL_AT;
        const card = hit ? SYS.tactic.cardById(roll.card) : cards[(i * 7 + roll.n) % cards.length];
        const g = hit ? roll.grade : pool[Math.min(pool.length - 1, deco[(i + roll.n) % deco.length])];
        strip.appendChild(el('div', `inv-cell filled tc-drop tcr-cell tc-g-${g}`, `<span class="inv-icon">${tacticImg(card)}</span>`));
    }
    strip.style.setProperty('--tcr-from', TC_ROLL_START);
    strip.style.setProperty('--tcr-at', TC_ROLL_AT);
    strip.style.animationDuration = `${TC_ROLL_MS}ms`;
    strip.style.animationDelay = `-${Math.min(spent, TC_ROLL_MS)}ms`;
    if (roll.hold != null) strip.style.animationPlayState = 'paused';
    view.append(strip, el('div', 'tcr-mark'));
    const msg = el('div', 'tcr-msg');
    if (done) {
        const card = SYS.tactic.cardById(roll.card);
        const v = el('span', `tcb-cur-v tc-g-${roll.grade}`, `<span class="tc-name">${tacticCardName(card.id)}</span>${tacticGradeChip(roll.grade)}`);
        bindTipNode(v, () => tacticTipCard(card, roll.grade));
        const ok = el('button', 'btn sm primary', t('ui.ok'));
        ok.onclick = () => { state.tcRoll = null; render(); };
        msg.append(v, ok);
    } else {
        msg.appendChild(el('span', 'tcr-rolling', t('rs.synth.rolling')));
        if (roll.hold == null) setTimeout(() => { if (state.tcRoll === roll && state.modal === 'tacticSynth') render(); }, TC_ROLL_MS - spent + 40);
    }
    box.append(view, msg);
    return box;
}

/** 소수 한 자리 — 전술 값은 찍을 때만 한 자리로 반올림한다(정수는 그대로 · §15 · 2026-11-17 사용자 지시) */
const oneDp = v => Math.round(v * 10) / 10;
/** 효과 값을 한 자리로 — % 축은 **% 의 한 자리**(0.1059 → 10.6%) · 그 밖은 값의 한 자리. 전투가 쓰는 값은 `tacticState` 그대로다 */
const tacticShown = (stat, v) => (M.statLabel(stat, statRow(stat)).fmt === 'pct' ? Math.round(v * 1000) / 1000 : oneDp(v));
/** 효과 한 줄 — 축 이름·단위는 `stat` 에서 파생한다 (마스터리 칸과 같은 규칙 · §13). **시기 둘만 대상 쪽 이름**(`rs.eff.<stat>` — 「적 방어력 감소」 · §15 · ADR-1048)
 *  `v` = 찍을 값 — 칸 · 잰 결과의 **적용 값**(`value` · §15 · ADR-0753)을 넘긴다. 안 주면 단계 1 등급 값 */
const optionEffect = (o, v = o.value) => {
    const w = tacticShown(o.stat, v);
    return has(`rs.eff.${o.stat}`)
        ? t(`rs.eff.${o.stat}`, { v: M.statValue(o.stat, w, statRow(o.stat)) })
        : L(M.affixText(o.stat, w, statRow(o.stat)));
};

/** 자물쇠 — 닫힘 · 열림 두 모양(몸통은 같고 고리만 다르다) · 색은 버튼 글자색(currentColor)을 따른다 (§15 · 2026-09-27) */
const lockIcon = M.lockIcon;
/** 잠김 한 줄 — 자물쇠 + 여는 조건 한 토막(「도서관 건설」) · 글 줄 안에 서는 자물쇠라 `.lock-inl` (§13-1 · ADR-0699) ·
 *  `.lock-line` = 빨간 막힘 줄 안에서도 회색 (ADR-0925) */
const lockLine = text => `<span class="lock-line"><span class="lock-inl">${lockIcon(true)}</span>${text}</span>`;
/** 키를 푼다 — 잠김 문구(i18n `lock: true`)면 앞에 자물쇠 */
const tLock = (key, params) => (isLock(key) ? lockLine(t(key, params)) : t(key, params));

/** 버프 몫 % — 비율 하나를 부호 붙인 정수 % 로(1배면 「±0%」 · ADR-0938 의 문구 규칙). 카드 아래 판 · 행의 버프 몫 칸이 같이 쓴다 */
const buffPct = v => `${signed(Math.round(v * 100))}%`;

/** 판 막대 칸 수 — 리더 통솔 · 죄종 장비 수 둘 다 20칸 [2026-11-24 사용자 「각각 20칸씩」 · §15 · ADR-1334 · ADR-1339] — 그리는 눈금이지 게임 값이 아니다.
 *  통솔은 1 ~ 20 이 한 칸에 1 · 죄종 점수도 한 칸에 1점(20 을 넘으면 가득 · 수는 옆 칸이 그대로 적는다) */
const BOARD_CELLS = 20;
// 칸 = SVG 사각형 — 한 장 배율 × 메인 배율(.9)의 소수 px 에서도 칸 · 틈이 같은 크기로 그려진다
//   (칸을 상자로 세우면 칸마다 반올림돼 틈이 1 · 2px 로 갈렸다 — src/ui/README 「작은 반복 칸」 · 연구소 게이지 `dpSeg` 와 같은 방식 · ADR-1416)
const BOARD_W = 1000, BOARD_GAP = 8;   // viewBox 너비 · 칸 사이 틈(같은 단위 — 막대 폭 약 240px 에서 약 2px) — 화면 모양
const BOARD_P = (BOARD_W + BOARD_GAP) / BOARD_CELLS, BOARD_CW = BOARD_P - BOARD_GAP;   // 칸 걸음 · 칸 폭 — 마지막 칸 뒤 틈은 그림 밖
/** 20칸 막대 — 앞 n칸을 채운다 · `color` = 채운 칸 색(죄종 색 · 없으면 줄의 부호 색을 CSS 가 준다) */
const boardBar = (n, color) => `<div class="rs-bd-bar"><svg viewBox="0 0 ${BOARD_W} 10" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: BOARD_CELLS }, (_, i) =>
    `<rect${i < n ? ` class="on"${color ? ` style="fill:${color}"` : ''}` : ''} x="${(i * BOARD_P).toFixed(2)}" y="0" width="${BOARD_CW.toFixed(2)}" height="10"/>`).join('')}</svg></div>`;
/** 부호 색 — 더하면 `.up` · 빼면 `.down` · 0 이면 흐림 (행의 버프 몫 칸과 같은 규칙) */
const signCls = v => { const p = Math.round(v * 100); return p > 0 ? 'up' : p < 0 ? 'down' : 'muted'; };

/** 카드 아래 판 — 두 열 넷씩(§15 · ADR-1339): 왼쪽 = 리더 통솔 · 분노 · 시기 · 탐욕 / 오른쪽 = 나태 · 폭식 · 색욕 · 오만. 줄 = 이름 · 수 · 20칸 막대 · 버프 몫 %.
 *  리더 = 통솔 n 칸 · `tacticState.leader.pct` · 죄종 = **죄종 점수**(`tacticState.score` — 고른 편성 파티 셋 중 그 죄종 영웅 하나마다 `heroScore` + 낀 장비의 그 죄종 수 · R563) × `gearPct` — 그 죄종 칸의 버프 몫.
 *  줄 목록의 뒤 절반이 오른쪽 열(`.r`)이다 — 자리는 CSS 격자가 잡는다 */
function tacticBoard(ts) {
    const row = (cls, name, n, bar, val, valCls) =>
        `<div class="rs-bd-row${cls}"><span class="rs-bd-name">${name}</span><span class="rs-bd-n">${n}</span>${bar}<span class="rs-bd-val ${valCls}">${val}</span></div>`;
    const ld = ts.leader;
    const lead = ld
        ? row(` rs-bd-lead s-${signCls(ld.pct)}`, t('rs.board.leadName'), ld.ldr, boardBar(ld.ldr), buffPct(ld.pct), signCls(ld.pct))
        : row(' rs-bd-lead muted', t('rs.board.leadName'), '—', boardBar(0), t('rs.board.noLead'), 'muted');
    const sinRow = (sin, right) => {
        const n = ts.score?.[sin] ?? 0;
        const v = n * (ts.gearPct ?? 0);
        return row(`${right ? ' r' : ''}${n > 0 ? '' : ' muted'}`, `<span style="color:${sinColor(sin)}">${sinName(sin)}</span>`, n, boardBar(n, sinColor(sin)), buffPct(v), signCls(v));
    };
    const sins = Object.keys(M.SINS);
    const half = Math.ceil((sins.length + 1) / 2);      // 리더 줄까지 센 절반 — 왼쪽 넷 · 오른쪽 넷
    return el('div', 'rs-board', lead + sins.map((sin, i) => sinRow(sin, i + 1 >= half)).join(''));
}

/**
 * 미착수 탭 — 기획이 확정한 화면인데 아직 안 만든 자리 (SCREEN_DESIGN §1 탭 10).
 * **안내가 유일한 내용인 탭**이라 §12「설명 문구는 도움말 탭 전용」의 의도된 예외다 — 여기서 안내를 빼면 빈 화면만 남는다.
 * 같은 문구를 도움말도 쓴다(키를 재사용한다 — 도움말은 문구를 새로 쓰지 않는다).
 */
function todoPanel(titleKey, noteKey) {
    const p = el('div', 'panel todo');
    p.appendChild(helpHeading('h2', '', `${t(titleKey)} <small class="todo-badge">${t('todo.badge')}</small>`, 'construction'));
    p.appendChild(el('div', 'note-body muted', t('todo.lead')));
    p.appendChild(el('div', 'note-body', t(noteKey)));
    return p;
}
const renderTodo = (main, titleKey, noteKey) => main.appendChild(todoPanel(titleKey, noteKey));

/**
 * 건설 — **부지 격자 | 상세** [2026-09-23 사용자 지시 · ADR-0304 — ADR-0302 의 가로 카드 줄을 대체] (SCREEN_DESIGN §13-1).
 * 왼쪽 = 건물 하나가 **큰 네모 하나**(부지) · 누르면 오른쪽 상세가 그 건물의 랭크를 위에서 아래로 편다. 고른 건물은 `state.cnPick`(세이브 아님).
 * 판정(조건 · 비용 · 지을 수 있나)은 전부 `game.constructionState` 가 낸다 — 렌더러는 고르고 적기만 한다. 짓기는 `game.construct`
 * **영웅은 안 쓴다** — 띠도 건설 인력 칸도 없고 박스가 한 장을 다 쓴다 · 짓기는 즉시 [2026-09-24 사용자 지시 · ADR-0354]
 */
const CN_LOT_SLOTS = 12;   // 부지 격자 칸 수 — 3열 × 4줄 · 네모 148 · 칸 사이 · 줄 사이 22(style.css `.cn-box` 의 `--cn-gap` · ADR-0745 · ADR-0747)
function renderResearch(main) {
    const cs = SYS.game.constructionState(G);
    // 부지 순서 = **표 순서**(`building.csv:sort_order` — `constructionState` 가 그 순서로 낸다 · 2026-10-29 사용자 지시 「창고를 3번쨰칸으로」 · ADR-0941)
    //   탭에 붙었든 안 붙었든 같다 · 탭 바를 옮겨도 부지는 저절로 안 따라간다 (~~왼쪽 탭 바 순서 · 탭 없는 건물은 맨 뒤~~ 2026-09-23)
    const order = [...cs.buildings];
    // 안 골랐으면 지금 지을 수 있는 첫 건물 · 없으면 첫 부지 — 지으면 그 건물에 고정된다(`rankCell`)
    const pick = order.find(b => b.id === state.cnPick) ?? order.find(b => !b.next.err) ?? order[0];
    // 박스 하나가 한 장을 다 쓴다 — 영웅 띠는 없다 (ADR-0354)
    const page = el('div', 'page page-stack');
    // 진척 줄(「지은 랭크 n / 전체」)은 없다 — 박스가 곧바로 두 열이다 (2026-09-24 사용자 지시 · ADR-0345)
    const p = el('div', 'panel fill cn-box');
    const work = el('div', 'cn-work');
    // 부지 판 — 맨 위 제목 띠 「건설」 + 격자(제 안에서 스크롤) · 상세 판 띠와 높이 · 아래 틈이 같다 (SCREEN_DESIGN §13-1 · ADR-0919)
    const lotBox = el('div', 'cn-lotbox');
    lotBox.appendChild(helpHeading('div', 'sub-h cn-title', `<span class="cn-title-name">${t('nav.research')}</span>`, 'construction'));
    const lots = el('div', 'cn-lots');
    lots.dataset.keep = 'cn-lots';
    for (const b of order) lots.appendChild(buildingLot(b, b === pick));
    // 빈 부지 — 격자는 늘 3 × 4 = 12칸(2026-10-24 사용자 지시 · SCREEN_DESIGN §13-1 · ADR-0745). 건물이 넘치면 줄 끝까지만 채운다
    for (let i = order.length; i < Math.max(CN_LOT_SLOTS, Math.ceil(order.length / 3) * 3); i++) lots.appendChild(el('div', 'cn-lot empty'));
    lotBox.appendChild(lots);
    work.appendChild(lotBox);
    if (pick) work.appendChild(buildingSide(pick));
    p.appendChild(work);
    page.appendChild(p);
    main.appendChild(page);
}


/** 부지 한 칸 — 그림 · 이름 · 진행 막대(랭크 눈금 — 숫자 n / 최대는 안 찍는다 · 막대가 대신한다 · 2026-09-23 사용자 지시).
 *  **그림이 네모를 꽉 채우고**(`M.buildingImg` — 없으면 단색 실루엣) 이름 · 막대는 아래 어두운 띠 위에 선다 (2026-09-23 사용자 지시).
 *  지었나(실선 · 그림 그대로) · 안 지었나(점선 · 그림이 어둡다) · 지금 지을 수 있나(모서리 점) · 준비 중(흐림) — 글 없이 모양이 말한다 */
function buildingLot(b, picked) {
    const img = M.buildingImg(b.id);
    const cls = [b.rank > 0 ? 'on' : '', !b.next.err ? 'ready' : '', b.rank === 0 && b.next.err === 'pending' ? 'locked' : '', picked ? 'pick' : '', img ? 'has-img' : ''];
    const lot = el('button', `cn-lot ${cls.filter(Boolean).join(' ')}`);
    lot.dataset.building = b.id;   // 첫 장 메인미션 길 안내가 테두리를 세울 자리 (ADR-1378)
    // 변수에 담긴 상대 url() 은 **스타일시트(ui/) 기준**으로 풀린다 — 페이지 기준 절대 경로로 넘긴다
    if (img) lot.style.setProperty('--lot-img', `url("${new URL(img, location.href).href}")`);
    else lot.appendChild(el('div', 'rs-art', M.BUILDING_ART[b.id] ?? ''));   // 그림이 없는 건물 — 단색 실루엣
    const foot = el('div', 'cn-lot-foot');
    foot.appendChild(el('div', 'cn-lot-name', L(b.name)));
    foot.appendChild(rankPips(b));
    lot.appendChild(foot);
    lot.onclick = () => { state.cnPick = b.id; render(); };   // 고르기만 한다 — 되돌릴 수 있어 한 번 누름
    return lot;
}

/** 랭크 눈금 — 최대 랭크만큼 칸 · 지은 만큼 찬다 */
function rankPips(b) {
    const row = el('div', 'cn-pips');
    for (let i = 1; i <= b.maxRank; i++) row.appendChild(el('span', i <= b.rank ? 'on' : ''));
    return row;
}

/**
 * 상세 — 고른 건물 하나 (ADR-0326). 머리(그림 + 아래 눈금 | 이름 · 상태 + 기능 목록 — ADR-0383 · ADR-0386)가 폭 전체에 서고 그 아래가 **반으로 갈린다** —
 * **왼쪽 = 「다음 랭크」**(여는 것 · 조건 전부 · 재료 칸 · [건설]) · **오른쪽 = 「{건물} 랭크」 목록**. 반쪽마다 제 안에서 스크롤한다.
 * 건설 탭에만 선다 — 흐린 탭은 제 화면을 편다(§1 · ADR-0308)
 */
function buildingSide(b) {
    const side = el('div', 'cn-side');
    // 맨 위 제목 띠 — 건물 이름 · 오른쪽 끝 상태(미건설 · n랭크 · 최대 랭크) (ADR-0919 — 머리의 이름 줄이 여기로 올라왔다)
    const status = b.rank === 0 ? t('cn.state.none') : b.rank >= b.maxRank ? t('cn.state.max') : t('cn.rank.no', { n: M.roman(b.rank) });
    side.appendChild(helpHeading('div', `sub-h cn-title${b.rank > 0 ? ' on' : ''}`, `<span class="cn-title-name">${L(b.name)}</span><small class="cn-title-state">${status}</small>`, 'building'));
    const img = M.buildingImg(b.id);
    const head = el('div', `cn-head${b.rank > 0 ? ' on' : ''}`);
    const pic = el('div', 'cn-thumb');
    if (img) pic.style.backgroundImage = `url("${img}")`;
    else pic.appendChild(el('div', 'rs-art', M.BUILDING_ART[b.id] ?? ''));
    const picCol = el('div', 'cn-thumb-col');   // 눈금은 그림 바로 아래 (ADR-0383)
    picCol.appendChild(pic);
    picCol.appendChild(rankPips(b));
    head.appendChild(picCol);
    // 그림 오른쪽은 기능 목록 (ADR-0386 · 이름 · 상태는 위 띠 — ADR-0919)
    const info = el('div', 'cn-head-info');
    info.appendChild(nowBox(b));
    head.appendChild(info);
    side.appendChild(head);
    // 머리 아래는 한 열 — 「다음 랭크」 위 · 랭크 목록 아래(남은 세로를 채우고 제 안에서 스크롤) (ADR-0388)
    side.appendChild(nextRankBox(b));
    side.appendChild(helpHeading('div', 'sub-h cn-sub', t('cn.ranks.h', { b: L(b.name) }), 'building_ranks'));
    const ranks = el('div', 'cn-ranks');
    ranks.dataset.keep = `cn-ranks-${b.id}`;    // 건물마다 자리가 따로다 — 다른 건물을 골랐다가 돌아와도 제자리
    for (const r of b.ranks) ranks.appendChild(rankCell(b, r));
    side.appendChild(ranks);
    return side;
}

/**
 * 기능 목록 — 머리의 이름 줄 아래 · 소제목 · 테두리 없이 두 단 (ADR-0383 · ADR-0386). 지은 랭크까지 연 것 전부를 설명 문장으로 (ADR-0326). 순서는 표 순서(처음 연 랭크) · **더하기는 합친 값** —
 * 합은 `construction.opened`(그 건물 하나의 지은 랭크까지)가 내고 렌더러는 적기만 한다. 안 지었으면 「아직 지은 랭크가 없다」
 */
function nowBox(b) {
    const box = el('div', 'cn-cur');
    box.dataset.keep = `cn-cur-${b.id}`;   // 넘치면 제 안에서 스크롤한다 — 다시 그려도 제자리
    const got = SYS.construction.opened({ [b.id]: b.rank });
    const seen = new Set(), list = [];
    for (const r of b.ranks.filter(x => x.built)) for (const e of r.effects) {
        if (seen.has(e.target)) continue;
        seen.add(e.target);
        list.push(e.kind === 'add' ? { ...e, value: got.adds[e.target], total: got.adds[e.target] } : e);
    }
    box.appendChild(el('div', 'cn-eff-t', list.length ? effectText(list, false) : `<div class="cn-desc soon">${t('cn.now.none')}</div>`));
    return box;
}

/**
 * 「다음 랭크」 — 짓는 결정에 필요한 것이 한 자리에 모인다 (ADR-0323): 「n랭크」 + 여는 것 글 · 조건 전부(선 것 ✓ 초록 · 모자란 것 ✗ 경고색) ·
 * 재료 칸(필요 수량 · 보유 — 머리글 없이 조건 아래에 바로 선다) · 폭을 꽉 채운 [건설]. 다 지었으면 「최대 랭크」 · 여는 것이 전부 준비 중이면 재료 칸 · 버튼 대신 「준비 중」.
 * 글은 상자에 가두지 않는다 — 버튼 모양은 [건설] 하나뿐이다 (ADR-0324)
 */
function nextRankBox(b) {
    const box = el('div', 'cn-next');
    box.appendChild(helpHeading('div', 'sub-h cn-sub', t('cn.next.h'), 'next_rank'));
    const r = b.next.rank ? b.ranks[b.next.rank - 1] : null;
    if (!r) { box.appendChild(el('div', 'cn-next-end', t('cn.state.max'))); return box; }
    const pending = r.pending;
    // 두 열 — 왼쪽 여는 것 · 조건 글 · 오른쪽 재료 칸 + [건설] (ADR-0391)
    const body = el('div', 'cn-next-body');
    const main = el('div', 'cn-next-main');
    const top = el('div', `cn-next-top${pending ? ' pending' : ''}`);
    top.appendChild(rankLabel(r));
    top.appendChild(el('div', 'cn-eff-t', effectText(r.effects, pending)));
    main.appendChild(top);
    if (r.require.length) main.appendChild(el('div', 'cn-reqs',
        r.require.map(x => `<span class="cn-req ${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '✗'} ${reqText(x)}</span>`).join('')));
    body.appendChild(main);
    box.appendChild(body);
    if (pending) { main.appendChild(el('div', 'cn-next-end', t('cn.pending'))); return box; }
    // 재료 칸 줄 — 글 오른쪽 · 오른쪽 끝에 [건설] (ADR-0388 · ADR-0391)
    const act = el('div', 'cn-act');
    act.appendChild(bindMatTips(el('div', 'cn-mats', b.next.cost.map(matTile).join('') || `<span class="cn-next-end">${t('cn.free')}</span>`)));
    // 한 번 누름 — 사는 일이라 고용 · 강화와 같다(되돌릴 수 없는 파괴가 아니다 · §3) · 모양은 [만들기] · [고용]과 같은 주 버튼 · 안 맞으면 흐린 채 선다
    const go = el('button', 'btn primary cn-go', t('rs.rs.go'));
    go.disabled = !!b.next.err;
    go.onclick = () => {
        const res = SYS.game.construct(G, b.id, now());
        state.cnPick = b.id;    // 지은 건물에 머문다 — 안 고른 채 지으면 기본 고르기가 다음 건물로 넘어간다
        if (res.ok) { flash('cn.built', { b: L(b.name), n: res.rank }); save(); }
        else flash(`cn.err.${res.err}`);
        render();
    };
    act.appendChild(go);
    body.appendChild(act);
    return box;
}

/** 「랭크 I」 — 글자다(상자 없음 · ADR-0324). 상태는 묶음의 글자색이 말한다. 번호는 로마 숫자이고 제 자리(`.cn-rn`)에 서서 폭이 줄끼리 같다 (SCREEN_DESIGN §13-1) */
const rankLabel = r => el('span', 'cn-rno', t('cn.rank.no', { n: `<span class="cn-rn">${M.roman(r.rank)}</span>` }));

/**
 * 랭크 목록 한 묶음 (ADR-0323 · ADR-0324). 왼쪽 「n랭크」 · 가운데 여는 것 글 · 오른쪽 끝 「✓」 / 「준비 중」 글자 — **효과만 적는다.**
 * 조건은 안 지은 랭크(준비 중 제외)에 **올리면 뜨는 툴팁**이 든다 — 「다음 랭크」 와 같은 ✓ / ✗ 표기 (2026-09-24 사용자 지시 · ADR-0347 — ~~아랫줄 주황 글씨 · ADR-0328~~).
 * **상자 없이 글이다.** **[건설]과 비용은 「다음 랭크」 가 든다** — 목록에 또 두면 같은 버튼이 두 곳에 선다.
 * 여는 것이 전부 준비 중이면 「준비 중」(지을 수 없다 · construction_draft §11-5). 여는 것 문장은 표의 줄에서 만든다(§11-6)
 */
function rankCell(b, r) {
    const next = r.rank === b.rank + 1;
    const pending = r.pending;
    const c = el('div', `cn-rank ${r.built ? 'on' : pending ? 'pending' : next ? 'next' : 'later'}`);
    c.appendChild(rankLabel(r));
    c.appendChild(el('div', 'cn-eff-t', effectText(r.effects, pending)));
    c.appendChild(el('div', 'cn-state', r.built ? '✓' : pending ? t('cn.pending') : ''));   // 지음은 ✓ 하나 — 「완료」 글자는 뺐다 (2026-09-27 사용자 지시)
    if (!r.built && !pending && r.require.length) bindTipNode(c, () => rankReqTipCard(r));
    return c;
}
/** 랭크 조건 툴팁 — 조건 줄뿐이다(제목 · 설명 없음 · CLAUDE.md 규칙 7). 표기는 「다음 랭크」 의 `.cn-req` 그대로 — 선 것 초록 ✓ · 모자란 것 경고색 ✗ (ADR-0347) */
const rankReqTipCard = r => el('div', 'tip-card cn-req-tip',
    r.require.map(x => `<span class="cn-req ${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '✗'} ${reqText(x)}</span>`).join(''));

/** 재료 칸 — 재화 그림 칸 · 오른쪽 아래 **골드는 필요 수량 · 다른 재료는 「필요/보유」** · 모자라면 칸 테 · 수량이 붉다
 *  (ADR-0323 · 보유 줄은 ADR-0397 이 구석으로 당겼다 — 골드 보유는 상단바가 든다).
 *  **칸 아래 이름이 없다** — 그림 칸만 · 이름은 올리면 뜬다(`bindMatTips` — 칸 줄을 붙이는 자리가 부른다 · ADR-1202 · 1205).
 *  그림은 제작 재료면 그 단계의 재료 아이콘(`mock.js:materialIcon` — 재료 탭과 같은 그림) · 재화는 `mock.js:RES_ART` */
const matTile = c => {
    const no = c.have < c.need;
    const n = c.res === 'gold' ? c.need.toLocaleString() : `${c.need.toLocaleString()}/${c.have.toLocaleString()}`;
    const icon = M.materialIcon(c.res);
    return `<span class="cn-matw${no ? ' no' : ''}" data-mat="${c.res}"><span class="cn-mat res-${resKind(c.res)}">${icon ? `<img src="${icon}" alt="" draggable="false">` : M.RES_ART[resKind(c.res)] ?? ''}${matTier(c.res)}<b class="cn-mat-n">${n}</b></span></span>`;
};
/** 재료 칸 줄(`matTile` 을 든 노드)의 칸마다 이름 툴팁 — 칸 아래 이름이 없으니 올리면 이름 한 줄(상단바 골드 · 우편함과 같은 작은 툴팁 · ADR-1205). 받은 노드를 그대로 돌려준다 */
const bindMatTips = node => {
    for (const w of node.querySelectorAll('.cn-matw[data-mat]')) {
        const name = resName(w.dataset.mat);
        w.setAttribute('aria-label', name);
        bindTipNode(w, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${name}</div>`));
    }
    return node;
};
/** 재화 종류 — 그림 · 색을 가른다. 자원 셋은 제 이름 · 연구소 재료는 그 재료를 내는 지점(채광 ore · 벌목 wood · 채집 herb — `lab_material.csv:post`) */
const RES_KIND_OF_POST = { mine: 'ore', log: 'wood', gather: 'herb', dust: 'dust' };   // 가루 줄의 열쇠는 뿌리 id(`dust` · R373)
const resKind = id => (['gold', 'dust', 'stigma'].includes(id) ? id : RES_KIND_OF_POST[labMat(id)?.post] ?? 'ore');

/** 여는 것 설명 — 여는 것 하나마다 「무엇을 할 수 있게 되나」 한 문장을 한 줄에 하나씩(`cn.t.<대상>` — 대상마다 한 키 · ADR-0325). 더하기는 문장이 아니라 「대상 +{n}」(ADR-0329 · 「증가」 꼬리는 ADR-0351 이 걷음).
 *  준비 중인 것은 흐린 문장 + 꼬리표(랭크 전체가 준비 중이면 꼬리 없이 — 오른쪽 끝 글자가 말한다) */
const effectText = (effects, whole) => effects.map(e => {
    // `{n}` = 그 줄의 값 · `{total}` = 그 랭크까지의 합(「파티 전술 레벨 n 해금」 — `constructionState` 가 싣는다)
    // 연구소 랭크 I 은 줄을 안 연다 — 「연구소 개방」(누적 1 · 2026-10-27 사용자 지시 · R361) · II 부터는 누적 번호 문장 그대로
    const key = e.target === 'resource_tier' && e.total === 1 ? 'cn.t.lab_open' : `cn.t.${e.target}`;
    // 도감은 표가 **연 구간 수**를 센다 — 문장은 그 구간의 끝 레벨(「도감 Lv40 해금」 · `game.codexCapOf` · ADR-1261)
    const total = e.target === 'codex_level' ? SYS.game.codexCapOf(e.total ?? e.value) : e.total ?? e.value;
    const s = t(key, { n: e.value, total });
    return e.live || whole ? `<div class="cn-desc">${s}</div>` : `<div class="cn-desc soon">${s} ${t('cn.soon')}</div>`;
}).join('');
/** 조건 한 줄 — 스테이지 「1-5 클리어」 · 장 「챕터 1 클리어」 · 단을 적은 장 「나이트메어 챕터 1 클리어」(R363) · 난이도 「노말 클리어」(ADR-0909) · 영웅 ·
 *  다른 건물 랭크(첫 랭크는 「상단 건설」 · R363). 지금 값은 `constructionState` 가 실어 온다 */
const reqText = x => x.kind === 'stage' ? t('cn.req.stage', { s: stageTag(x.ref) })
    : x.kind === 'chapter' ? (x.diff ? t('cn.req.chapterIn', { d: L(D.difficulties[x.diff].name), n: x.ref }) : t('cn.req.chapter', { n: x.ref }))
    : x.kind === 'difficulty' ? t('cn.req.difficulty', { d: L(D.difficulties[x.ref].name) })
    : x.kind === 'hero' ? t('cn.req.hero', { have: x.have, need: x.need })
    : t(x.need > 1 ? 'cn.req.building' : 'cn.req.built', { b: buildingName(x.ref), n: x.need });
const stageTag = id => { const z = D.stages[id]; return z ? `${z.chapter}-${z.stage_num}` : String(id); };
const buildingName = id => { const b = SYS.construction.list.find(x => x.id === id); return b ? L(b.name) : id; };
/** 비용 한 칸 — 모자란 재화는 붉다. 재화 이름 = 자원 셋 또는 제작 재료(파견처 산출물) */
const costText = c => `<span class="${c.have < c.need ? 'no' : ''}">${resName(c.res)} ${c.need.toLocaleString()}</span>`;
const resName = id => ({ gold: t('res.gold'), stigma: t('res.stigma') })[id]   // 가루는 사다리 이름(최하급 가루 · R373)
    ?? (() => { const m = labMat(id); return m ? L({ ko: m.ko, en: m.en, zh: m.zh }) : id; })();

/** 무엇을 지어야 열리나 — `{b, n}`(건물 이름 · 랭크) · 표에 없으면 null. 판정은 `game.needOf` (§13 · R137) */
const needArgs = (target, n) => { const w = SYS.game.needOf(target, n); return w && { b: L(w.name), n: w.rank }; };
/** 잠긴 자리의 한 줄 — 첫 랭크 「선술집 건설」 · 뒤 랭크 「선술집 2랭크」 · 표에 없는 대상은 「준비 중」 (자물쇠는 그리는 쪽 · ADR-0699) */
const needKey = a => (!a ? 'cn.pending' : a.n > 1 ? 'cn.need' : 'cn.needBuild');
const needText = (target, n) => { const a = needArgs(target, n); return t(needKey(a), a ?? {}); };
/** 통째로 잠긴 칸의 베일 — 내용물 위에 검은 반투명 막 + 자물쇠(`lockIcon` 닫힘) + 한 줄. 부모가 `.lock-host`(기준 상자)여야 한다 (§13-1) */
const lockVeilText = text => el('div', 'lock-veil', `<span class="lock-ico">${lockIcon(true)}</span><span>${text}</span>`);
/** 건물 랭크가 여는 자리 — 한 줄은 「선술집 n랭크」 */
const lockVeil = (target, n) => lockVeilText(needText(target, n));
/** 잠긴 버튼을 누르면 — 같은 문장을 플래시로 */
const flashNeed = (target, n) => { const a = needArgs(target, n); flash(needKey(a), a ?? {}); };
// ~~flashMakeNeed~~ — 대장간 제작 탭의 잠긴 레벨과 함께 걷었다 (2026-11-24 · R574 · ADR-1374)
/** 연구소 「대장간」 줄의 그 지점 레벨이 여는 자리 — 줄이 닫혔으면 그 줄을 여는 대장간 랭크 · 열렸으면 「연구소 · {지점} Lv n」 · [키, 값] (R565 · R566) */
const labForgeNeed = (node, n) => (!SYS.game.hasFeature(G, 'lab_forge') ? [needKey(needArgs('lab_forge')), needArgs('lab_forge') ?? {}] : ['fg.needLab', { b: t('nav.resource'), node: labNodeName(node), n }]);
const labForgeNeedText = (node, n) => t(...labForgeNeed(node, n));
// ~~potionNeed · potionNeedText 못 만드는 물약 단계~~ — 물약을 안 만든다(2026-11-29 · R612)
/** 거절 플래시 — 건물이 안 열어 막힌 것(`unbuilt`)은 그 기능을 여는 건물 · 랭크를 말한다(상단 · 도박장과 같다) · 나머지는 `<탭>.err.<코드>` (ADR-0699) */
const flashErr = (pre, err, target, params) => (err === 'unbuilt' ? flashNeed(target) : flash(`${pre}.err.${err}`, params));
/** 흐린 탭의 한 줄 — 그 탭에 붙은 건물 중 표 순서가 앞인 것을 말한다. 첫 랭크가 전부 준비 중이면 지을 수 없으니 「준비 중」 · 누르면 플래시 · 올리면 툴팁 (§1 · ADR-0311 · ADR-1181) */
const unbuiltArgs = (cs, tab) => {
    const b = cs.buildings.find(x => x.tabIds.includes(tab));   // 한 건물이 탭 여럿을 연다 — 도서관 = 도서관 · 도감 (ADR-0762)
    return b ? [b.next.err === 'pending' ? 'nav.pending' : 'cn.needBuild', { b: L(b.name) }] : null;
};
const flashUnbuilt = (cs, tab) => { const a = unbuiltArgs(cs, tab); if (a) flash(...a); };
/** 자물쇠만 선 자리의 툴팁 — 올리면(손가락은 길게 누르면) 여는 곳 한 줄 · 물약 칸 · 영웅 띠 잠긴 칸과 같은 `tip-mini` · 꺼진 버튼도 받는다 (§13-1 · ADR-1181) */
const lockTip = (node, text) => { if (text) bindTipNode(node, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${text}</div>`)); return node; };

/* ═══════════ 도서관 — 스킬정보 | 전직의 방 칸 · 본판 스킬 업그레이드 | 스킬 북 제작 · 전직의 방 창 (SCREEN_DESIGN §17 · ADR-1179 · ADR-1262) ═══════════ */

/** 영웅 띠 아래 위아래 둘 — 윗줄 기본 옵션 | 스킬정보(1 : 5) · 아랫줄 폴더 탭 패널 | 전직의 방 칸(3 : 1 · 남는 세로를 다 받는다 · ADR-1327 · ADR-1330 — ~~윗줄 스킬정보 | 전직의 방~~ ADR-1179).
 *  전직은 전직의 방 칸의 [입장]이 여는 창(`MODALS.advance`)에서 한다 — 도박장 칸 → 도박장 창과 같은 길.
 *  책 판정은 game.bookState, 전직 판정은 game.advanceState가 맡는다.
 *  [2026-11-18 사용자 지시 「전직은 전직의방만들어서 클릭하면 탭이켜지는형태로 다시 빼보자」 · R540 · ADR-1262 — ~~왼쪽 전직 패널 · 오른쪽 스킬 업그레이드 카드 하나~~ ADR-1197] */
function renderLibrary(main) {
    const page = el('div', 'char-stack page c-lib');
    // 고른 책(`bookSel` · `bookCraftSel`)은 영웅을 바꿔도 남는다 · 고른 갈래(`advSel`)는 영웅을 들고 있어 다른 영웅에겐 안 먹는다
    page.appendChild(heroStrip(pickHero));
    const h = heroById(state.heroUid);
    const col = el('div', 'page-stack c-lib-col');
    // 윗줄 = 기본 옵션 | 스킬정보 (1 : 5 — ADR-1330) · 아랫줄 = 폴더 탭 패널 | 전직의 방 (2 : 1 · 전직의 방은 탭이 아니라 제 자리 — ADR-1327 · 1332)
    const top = el('div', 'lib-top');
    top.appendChild(libStatPanel(h));
    top.appendChild(libInfoPanel(h));
    col.appendChild(top);
    const low = bookSections(h);   // 폴더 탭 셋(보유 스킬북 · 분해 · 스킬 북 제작) + 고른 탭의 패널 하나 (ADR-1326) · 업그레이드는 윗줄 스킬정보 칸 줄
    low.appendChild(libRoomPanel(h));   // 오른쪽 아래 — 탭 패널과 같은 높이(탭 줄 아래부터)
    col.appendChild(low);
    page.appendChild(col);
    main.appendChild(page);
}

/** 전직의 방 상태 한 줄 — 칸 바닥 · 창 진행 막대 머리. 잠겨도 목표와 갈래를 볼 수 있다 */
function advanceStatus(A) {
    if (A.hero.advance) return t('tr.room.done', { name: L(A.branches.find(b => b.id === A.hero.advance).name) });
    if (A.hero.working) return t('tr.err.working');
    if (!A.open) return needText('advance');
    if (A.err === 'level') return t('tr.room.level', { n: A.need.need });
    return A.err ? t(`tr.err.${A.err}`) : t('tr.room.ready');
}
/** 칸 바닥의 상태 줄 — 건물이 안 열었으면 자물쇠 줄(§2 「잠긴 자리의 한 줄」) */
const advanceStatusHtml = A => (!A.hero.advance && !A.hero.working && !A.open ? lockLine(advanceStatus(A)) : advanceStatus(A));
/** 창 계기판에 안 서는 막힘(탐험 중 등) — 레벨 · 건물 · 골드는 계기판 칸이 붉어 말한다 */
const advanceRoomBlock = A => (A.err && !['unbuilt', 'level', 'gold', 'working', 'done'].includes(A.err) ? t(`tr.err.${A.err}`) : null);

/** 골드 · 레벨이 렌더 없이 바뀔 때(골드 눈금) — 칸의 상태 줄 · 창의 [전직] · 비용 칸 · 막힘 줄만 갈아 끼운다 */
function refreshAdvanceAvailability() {
    const h = heroById(state.heroUid);
    if (!h) return;
    const A = SYS.game.advanceState(G, h.uid, now());
    const status = document.querySelector('.lib-room-st');
    if (status) { status.innerHTML = advanceStatusHtml(A); status.classList.toggle('ready', !A.err); }
    const go = document.querySelector('.advance-room .tr-adv-go');
    if (!go) return;
    go.disabled = !advanceRoomPick(h, A).selected || !!A.err;
    document.querySelector('.adv-room-m.gold')?.classList.toggle('no', A.gold.have < A.gold.need);
    const note = document.querySelector('.adv-room-note');
    if (note) {
        const block = advanceRoomBlock(A);
        note.classList.toggle('no', !!block);
        note.textContent = block ?? t('tr.room.irreversible');
    }
}

/** 전직 뒤 [마스터리 열기] — 스킬 창을 열고, 닫으면 `back` 창(전직의 방)으로 돌아온다(`modalBack`) */
function openAdvanceMastery(back = null) {
    state.modalBack = back;
    openModal('skill');
}

/** 기본 옵션 (윗줄 왼쪽 패널 · §17 · ADR-1330) — 제목 아래 **신원 한 줄**(이름 · 오른쪽 끝 죄종 → 직업 칩 — 캐릭터 탭 기본 옵션 제목 줄의 그 칩 · ADR-1332) ·
 *  그 아래 띠에서 고른 영웅의 **기본 능력치 일곱 줄**(이름 + 약어 · 막대 · 값) — 캐릭터 탭 기본 옵션과 같은 줄(`attrRowsHtml`) ·
 *  막대 색 = 성장 등급 색 · 줄에 올리면 능력치 설명 카드(`bindStatTips`) · 제목 옆 `?` 는 캐릭터 탭과 같은 설명. **보기 전용** — 경험치 · 성장 등급 칩 · 별 [+] 는 캐릭터 탭에만 */
function libStatPanel(h) {
    const p = el('div', 'panel lib-stat');
    p.appendChild(helpHeading('h2', '', t('ch.attr.h'), 'attributes', { max: D.balance.hero_attr_roll_max }));
    if (!h) return p;
    // 신원 한 줄 = 캐릭터 탭 레벨 줄과 같은 줄 — 이름(굵게 · 모자라면 말줄임) + 바로 오른쪽 `Lv.n` · 오른쪽 끝 죄종 → 직업 칩 (ADR-1358 — 캐릭터 탭 `xpBlock` · ADR-1351)
    p.appendChild(el('div', 'lib-stat-id', `<b class="ch-nm lib-stat-nm" title="${L(h.name)}">${L(h.name)}</b><span class="ch-lv">${t('ch.lv', { n: h.level })}</span><span class="attr-ids"><span class="sin-chip" style="color:${sinColor(h.sin)}">${sinName(h.sin)}</span>${clsChip(h.cls)}</span>`));
    const box = el('div', 'attr-list');
    box.innerHTML = attrRowsHtml(h.stats, tierColor(h));
    bindStatTips(box);
    p.appendChild(box);
    return p;
}

/** 스킬정보 (윗줄 오른쪽 패널 · §17) — **칸 줄 셋**(고유 · 습득 · 전직 — 한 줄에 같은 폭 · `libSlotRow` · ADR-1308 — ~~보기 전용 카드 셋~~ ADR-0578 · 0595):
 *  카드는 캐릭터 탭 「액티브 스킬」과 **같은 카드**(`skillCardGrid` 의 칸을 줄마다 옮긴다 · 찬 칸 그림 오른쪽 아래 `Lv.n` · 출처 글자) · 줄마다 업그레이드 · 습득 줄은 새 책.
 *  제목 옆 `?` = 업그레이드 한 문장(`bk.up.help` · ADR-0603) · 전직한 영웅이면 제목 줄 오른쪽 끝에 공용 스킬 포인트. 잠김 베일은 안 덮는다(막힘은 줄이 말한다) ·
 *  아랫줄이 어느 탭이든 그대로 선다(분해는 아랫줄 탭 안의 함이라 이 패널을 덮지 않는다 · ADR-1326) */
function libInfoPanel(h) {
    const p = el('div', 'panel lib-info');
    const head = headingHelp(el('h2', '', `<span>${t('bk.hero.h')}</span>`), () => t('bk.up.help'));
    p.appendChild(head);
    if (!h) return p;
    const A = SYS.game.advanceState(G, h.uid, now());
    if (A.hero.advance) head.appendChild(el('span', 'tr-adv-pts', t('tr.adv.points', A.hero.points)));
    const bs = SYS.game.bookState(G, h.uid);
    const tipCtx = heroSkillCtx(h);
    const cards = skillCardGrid(h, tipCtx, { caption: false });   // 출처는 칸 줄 맨 위 제목 띠가 말한다 — 카드 아래 글자를 뺀다 (ADR-1328)
    const rows = el('div', 'lib-slots');
    [...cards.children].forEach((slot, i) => rows.appendChild(libSlotRow(h, bs, i, slot, tipCtx)));
    p.appendChild(rows);
    return p;
}

/** 전직의 방 칸 (아랫줄 오른쪽 패널 · 탭 패널과 같은 높이 · §17 · ADR-1179 · 자리 ADR-1327) — 도박장 칸(`gamblePanel`)과 같은 짜임: 가운데 고른 영웅 직업의 갈래 문장 셋 띠
 *  (갈래 색 · 전직한 영웅은 그 갈래만 색) · 바닥 상태 한 줄 + [입장]. **잠겨도 베일을 안 덮는다** — 갈래 · 마스터리는 해금 전에도 미리 본다
 *  (막힘은 상태 줄과 창 계기판이 말한다). [입장]은 조회만 한다 */
function libRoomPanel(h) {
    const A = h ? SYS.game.advanceState(G, h.uid, now()) : null;
    const p = el('div', 'panel lib-room');
    p.appendChild(helpHeading('h2', '', t('tr.room.title'), 'advance'));
    // 잠김 = 아직 전직 전인데 건물(도서관 r3)이 안 열었거나 영웅 레벨이 모자라다 — 도박장 칸처럼 칸을 통째로 베일로 덮고 가운데 자물쇠 + 사유 (ADR-1355)
    const locked = !!A && !A.hero.advance && !A.hero.working && (!A.open || A.err === 'level');
    const cell = el('div', `gb-cell lib-room-cell${locked ? ' lock-host' : ''}`);
    // 갈래 셋 — 칸마다 문장(갈래 색) + 그 아래 갈래 이름(갈래 색) · 전직한 영웅은 그 갈래만 색이고 나머지는 흐리다 (ADR-1355 — ~~작은 문장 셋 띠~~ ADR-1179)
    const arts = el('div', 'lib-room-arts');
    for (const br of A?.branches ?? []) {
        const row = D.advanceRows.find(a => a.advance_id === br.id);
        const path = el('div', `lib-room-path${A.hero.advance && A.hero.advance !== br.id ? ' off' : ''}`);
        if (row?.color_hex) path.style.setProperty('--path-color', row.color_hex);
        const art = el('i', 'lib-room-art');
        const url = advArtUrl(row, h.cls);
        if (url) { art.style.webkitMaskImage = `url('${url}')`; art.style.maskImage = `url('${url}')`; }
        art.setAttribute('aria-hidden', 'true');
        path.appendChild(art);
        path.appendChild(el('span', 'lib-room-pn', L(br.name)));
        arts.appendChild(path);
    }
    cell.appendChild(arts);
    cell.appendChild(el('div', `lib-room-st${A && !A.err ? ' ready' : ''}`, A ? advanceStatusHtml(A) : '—'));
    const go = el('button', 'btn sm lib-advance-open', t('tr.room.enter'));
    go.disabled = !h;
    go.onclick = () => { state.advSel = null; state.advPreview = {}; state.modalBack = null; openModal('advance'); };
    cell.appendChild(go);
    if (locked) cell.appendChild(lockVeilText(!A.open ? needText('advance') : t('tr.room.level', { n: A.need.need })));
    p.appendChild(cell);
    return p;
}

/** 아랫줄 폴더 탭 — 탭 이름 키 · 탭 패널의 이름(`lib-own` = 메인미션 손가락이 찾는 이름 · `mmGuideSelectors`) (§17 · ADR-1326) */
const BOOK_TABS = [['own', 'bk.owned.h', 'lib-own'], ['salvage', 'bk.salvage', 'lib-salv'], ['craft', 'bk.craft.h', 'lib-craft']];
/** 탭마다 그 탭을 여는 켜기 — 분해 = 책 분해(도서관 r4) · 제작 = 스킬북 제작(도서관 r3) · 보유는 책 배우기와 같은 문 (2026-11-24 · R571 · ADR-1371) */
const BOOK_TAB_DOOR = { salvage: 'book_salvage', craft: 'skill_craft' };

/** 아랫줄 — **폴더 탭 셋 + 고른 탭의 패널 하나** [2026-11-23 사용자 「폴더 탭으로 구분」 → 「ㅇㅇ탭으로 나눠봐」 · §17 · ADR-1326 — ~~패널 둘 · [분해] → 떠 있는 함~~ ADR-1308 · 1304]:
 *  탭 = 보유 스킬북(기본 · 가진 책 칸 — 스킬정보 습득 줄에 넣을 새 책을 고른다) · 분해(책 칸에서 위 분해함에 올린다) · 스킬 북 제작.
 *  탭 줄은 대장간 작업 탭과 같은 폴더 탭(`.fg-tabs` · ADR-0963) · 패널은 아랫줄 왼쪽 2 / 3 폭이고(ADR-1332) 남는 세로를 다 받는다 · 패널 제목 = 고른 탭 이름(대장간과 같다 · 제작만 `?` — ADR-0600).
 *  줄(`lib-books`)은 격자라 `renderLibrary` 가 오른쪽 칸에 전직의 방 패널을 더 넣는다(탭 줄 아래 · 탭 패널과 같은 높이 · ADR-1327).
 *  업그레이드는 윗줄 스킬정보 칸 줄이 한다(`libSlotRow`). 탭을 옮기면 함이 빈다(아무것도 안 사라진다).
 *  줄(`lib-books`)이 옛 본판 이름 `lib-panel` 을 이어 받아 윗줄 아래 여백 규칙을 쓴다 · 본문이 스크롤한다(탭마다 스크롤 자리를 따로 든다).
 *  책 배우기(도서관 r1 · R398)가 안 열렸으면 패널 몸을 잠김 베일로 덮는다 — 같은 문(`skillbook` · R540) · 탭 · 제목 · `?` 는 베일 밖 · 함 줄은 안 선다(ADR-0928 · 열렸나는 `hasFeature` 하나) */
function bookSections(h) {
    const wrap = el('div', 'lib-books lib-panel');
    const bs = SYS.game.bookState(G, h?.uid ?? null);   // 영웅이 없어도 — 보유 · 분해 · 제작은 영웅과 무관하다 (R540)
    const [tab, title, cls] = BOOK_TABS.find(([id]) => id === state.bookTab) ?? BOOK_TABS[0];
    // 잠김 — 책 배우기(도서관 r1 · `skillbook`)가 안 열렸으면 세 탭 모두 · 열렸으면 제작 탭은 스킬북 제작(r3) · 분해 탭은 책 분해(r4)의 켜기 (R571 · ADR-1371)
    const door = !SYS.game.hasFeature(G, 'skillbook') ? 'skillbook' : BOOK_TAB_DOOR[tab] ?? null;
    const locked = !!door && !SYS.game.hasFeature(G, door);
    if (locked) clearBookCube();   // 안 열렸으면 함도 안 선다
    // 탭 줄 — 틈(`.fg-gap`) · 남은 자리 · 안 고른 탭의 아랫변이 패널 윗선을 잇고 고른 탭 자리에서만 끊긴다 · 고른 탭은 클릭이 없다 (대장간과 같다)
    const tabs = el('div', 'fg-tabs lib-tabs');
    tabs.appendChild(el('span', 'fg-gap'));
    BOOK_TABS.forEach(([id, key], i) => {
        if (i) tabs.appendChild(el('span', 'fg-gap'));
        const b = el('button', `fg-tab${id === tab ? ' on' : ''}`, t(key));
        b.type = 'button';
        if (id !== tab) b.onclick = () => { state.bookTab = id; clearBookCube(); hideTip(); render(); };
        tabs.appendChild(b);
    });
    tabs.appendChild(el('span', 'fg-gap fg-fill'));
    wrap.appendChild(tabs);
    const p = el('div', `panel fg-panel lib-sec ${cls}`);
    const head = el('div', 'sub-h', t(title));
    p.appendChild(tab === 'craft' ? headingHelp(head, () => t('bk.craft.help')) : head);
    const body = el('div', 'box-body bk-box lib-body');
    body.dataset.keep = `library-${tab}`;
    if (tab === 'craft') bookCraftInto(body, h, bs);
    else bookOwnInto(body, h, bs, tab === 'salvage' && !locked);
    if (locked) { body.classList.add('lock-host'); body.appendChild(lockVeil(door)); }
    p.appendChild(body);
    wrap.appendChild(p);
    return wrap;
}

/** 스킬 북 제작 = 아랫줄 셋째 탭(전폭 · §17 · R540 · ADR-1262 · ADR-1291 · ADR-1326) — 옛 제작 카드(ADR-0597 이름 · 0600 `?` · 1021 직업 탭)를 스킬 조각으로.
 *  위에서 아래로 = **직업 줄**(직업만 — 「전체」 없음 · 안 골랐으면 띠에서 고른 영웅의 직업 · ADR-1291) · **만들기 줄**(왼쪽 고른 책 그림 칸 ·
 *  윗줄 이름 / 아랫줄 비용 `스킬 조각 가진/필요 · n G` — 필요 = 고른 책의 값(티어마다 · 안 골랐으면 가진 수만 · ADR-1265) · [만들기]) ·
 *  **칸**(`bookState.craft` — 직업 스킬 전부 · 그림만 · 권수 배지 없음 · **티어마다 한 줄** — 줄 머리 「n티어」 · ADR-1291 · 줄 = 이름 칸 + 칸 22 — 보유 칸과 같은 크기 · ADR-1326).
 *  영웅과 무관 — 설명창 숫자와 처음 보이는 직업만 띠에서 고른 영웅 기준. 판정(목록 · 비용 거절)은 `game.bookState` · `game.craftBook` */
function bookCraftInto(box, h, bs) {
    const tipCtx = h ? heroSkillCtx(h) : {};
    const ids = bookClasses().map(c => c.id);
    const has = id => bs.craft.some(c => bookClassOf(c.id) === id);
    // 안 골랐으면(`null`) 영웅 직업 — 그 직업 제작 칸이 없거나 영웅이 없으면 칸이 있는 첫 직업 · 직업 칸을 누르면 그 직업이 남는다
    const fil = ids.includes(state.bookCraftCls) ? state.bookCraftCls
        : h && ids.includes(h.cls) && has(h.cls) ? h.cls : ids.find(has) ?? ids[0];
    box.appendChild(bookClassRow(ids, fil, has, id => {
        state.bookCraftCls = id;
        if (state.bookCraftSel && bookClassOf(state.bookCraftSel) !== id) state.bookCraftSel = null;
    }));
    const shown = bs.craft.filter(c => bookClassOf(c.id) === fil);
    const sel = shown.find(c => c.id === state.bookCraftSel) ?? null;   // 영웅 직업을 따라 보이는 직업이 바뀌면 그 직업에 없는 고른 책은 안 선다
    const gold = bs.craftCost.gold;
    const shortShard = !!sel && bs.shards < sel.shards, shortGold = G.resources.gold < gold;
    const own = el('div', 'bk-sec');
    const ico = sel
        ? `<span class="inv-cell filled bk-buy-ico"><span class="inv-icon">${skillImg(skillInfo(sel.id))}</span></span>`
        : '<span class="inv-cell bk-buy-ico"></span>';
    // 조각 — 고른 책의 값(티어마다)이 필요 수 · 안 골랐으면 가진 수만(창고 도구 줄과 같은 글 · ADR-1265)
    const shardTxt = sel ? t('bk.shards', { have: bs.shards.toLocaleString(), need: sel.shards.toLocaleString() }) : t('bk.shardHave', { n: bs.shards.toLocaleString() });
    const costHtml = `<span class="bk-need${shortShard ? ' no' : ''}">${shardTxt}</span>`
        + `<span class="bk-sep"> · </span><span class="bk-need${shortGold ? ' no' : ''}">${t('bk.gold', { g: gold.toLocaleString() })}</span>`;
    const bar = el('div', 'td-buy bk-buy bk-make', ico + `<span class="td-buy-n">`
        + (sel ? `<span class="bk-buy-name">${L(skillInfo(sel.id).name)}</span>` : '<span class="bk-buy-name muted">—</span>')
        + `<span class="bk-buy-sub">${costHtml}</span></span>`);
    const btn = el('button', 'btn sm primary', t('bk.make'));
    btn.disabled = !sel || !!sel.err;
    btn.onclick = () => {
        const r = SYS.game.craftBook(G, sel.id);
        if (!r.ok) flashErr('bk', r.err, 'skill_craft');   // 스킬북 제작 — 도서관 r3 (R571)
        else { save(); flash('bk.crafted', { skill: L(skillInfo(sel.id).name) }); }
        render();
    };
    bar.appendChild(btn);
    own.appendChild(bar);
    if (sel) own.appendChild(librarySkillCalc({ id: sel.id }, tipCtx));
    if (!shown.length) { own.appendChild(el('div', 'muted bk-empty', t('bk.craft.none'))); box.appendChild(own); return; }
    // 칸 — 티어마다 한 줄(1티어 → 2티어 · 줄 머리 「n티어」 · 그 직업에 없는 티어는 줄이 안 선다 · 줄 안은 `skill.csv` 행 순 · ADR-1291) ·
    //   그림만(재고 `×n` 은 보유 스킬북 칸이 든다) · 올리면 스킬 설명창 · 누르면 고르기(다시 누르면 풀린다) · 만들어도 고른 채 남는다
    const tiers = el('div', 'bk-tiers');
    for (const tier of [...new Set(shown.map(c => bookTierOf(c.id)))].sort((a, b) => a - b)) {
        const row = el('div', 'bk-tier');
        row.appendChild(el('div', 'bk-tier-h', t('bk.tier', { n: tier })));
        const grid = el('div', 'bk-grid');
        for (const c of shown.filter(x => bookTierOf(x.id) === tier)) grid.appendChild(bookCell(c.id, sel === c, () => skillTipCard({ id: c.id }, tipCtx),
            () => { state.bookCraftSel = sel === c ? null : c.id; render(); }));
        row.appendChild(grid);
        tiers.appendChild(row);
    }
    own.appendChild(tiers);
    box.appendChild(own);
}

/** 전직의 방 — 굳은 갈래(전직 중 · 전직 뒤) · 고른 갈래(그 영웅에게 고른 것 · **없으면 맨 위 갈래** — 창은 맨 위 갈래가 골라진 채 열린다 · ADR-1189) */
const advanceRoomPick = (h, A) => {
    const fixed = A.hero.advance ?? A.hero.working?.branch ?? null;
    const mine = state.advSel?.uid === h.uid ? A.branches.find(b => b.id === state.advSel.branch) : null;
    const selected = fixed ? null : mine ?? A.branches[0] ?? null;
    return { fixed, selected };
};

/** 전직의 방 창 (§17 · ADR-1187) — 본문 = **갈래 카드 세 줄**(옛 도서관 전직 패널 카드 그대로 · ADR-0402 · ADR-0852):
 *  왼쪽 칸 = 갈래 이름(갈래 색) + 역할 설명 · 오른쪽 칸 = 그 갈래의 전직 스킬 셋이 한 줄씩(그림 · 이름 · 효과 한 줄 · 올리면 스킬 설명창).
 *  줄 누르기 = 갈래 고르기(줄 안쪽 파란 테두리 · 늘 하나가 골라져 있다 · 세이브 아님) + 창 오른쪽에 마스터리 판 카드(`advanceRoomSide`) ·
 *  전직 중 · 전직 뒤에는 그 갈래 줄만 주황 테두리이고 나머지는 흐려 못 누른다(ADR-0592). 모바일은 옆 카드 대신 판이 본문 맨 아래에 선다.
 *  바닥 = 계기판 + [<갈래> 전직]. 비교는 조회만 — 확정만 advanceStart 를 부른다 */
function advanceRoomBody() {
    const h = heroById(state.heroUid);
    const A = SYS.game.advanceState(G, h.uid, now());
    const { fixed, selected } = advanceRoomPick(h, A);
    const wrap = el('div', 'advance-room');
    const body = el('div', 'adv-room-main');
    const rows = el('div', 'tr-adv-row adv-room-paths');
    rows.setAttribute('role', 'radiogroup');
    rows.setAttribute('aria-label', t('tr.room.paths'));
    // 스킬 한 줄 — 그림 · 이름 · 효과 한 줄(`skillLineHtml` — 캐릭터 탭 액티브 줄과 같은 글) · 올리면 스킬 설명창 · 배운 스킬이면 줄 끝 「배움」(전직 스킬은 레벨이 없어 `Lv.n` 을 안 단다 · ADR-1190)
    const tipCtx = { ...heroSkillCtx(h), source: 'advance' };
    const skillRow = (id, learned) => {
        const r = el('div', 'tr-adv-sk');
        const s = { id, up: learned ? Math.max(0, (A.hero.lv ?? 1) - 1) : 0 };
        r.innerHTML = `<span class="tr-adv-ico">${skillImg({ id })}</span>`
            + `<span class="tr-adv-tx"><b class="tr-adv-nm">${L(skillInfo(id).name)}</b><span class="tr-adv-desc">${skillLineHtml(s, tipCtx, ' · ')}</span></span>`;
        if (learned) r.appendChild(el('span', 'tr-adv-act', `<span class="tr-adv-got">${t('tr.adv.learned')}</span>`));
        bindTipNode(r, () => skillTipCard(s, tipCtx));
        return r;
    };
    for (const br of A.branches) {
        const on = br.id === (fixed ?? selected?.id);
        const card = el('div', `advance-path tr-adv-branch${fixed ? '' : ' can-pick'}${on ? (fixed ? ' done' : ' on pick') : ''}${fixed && !on ? ' off' : ''}`);
        card.dataset.branch = br.id;
        card.setAttribute('role', 'radio');
        card.setAttribute('aria-checked', String(on));
        if (fixed) card.setAttribute('aria-disabled', 'true');
        else card.tabIndex = 0;
        const color = D.advanceRows.find(a => a.advance_id === br.id)?.color_hex;
        if (color) card.style.setProperty('--path-color', color);
        const head = el('div', 'tr-adv-bh');
        head.appendChild(el('b')).textContent = L(br.name);
        head.appendChild(el('span', 'tr-adv-bdesc')).textContent = L(br.desc);
        card.appendChild(head);
        const list = el('div', 'tr-adv-sks');
        for (const id of br.skills) list.appendChild(skillRow(id, br.id === A.hero.advance && A.hero.skill === id));
        card.appendChild(list);
        // 누르기 = 그 갈래로 바꾸기(옆 카드도) · 늘 하나가 골라져 있어 다시 눌러도 안 풀린다 (ADR-1189)
        const choose = () => {
            if (fixed) return;
            state.advSel = { uid: h.uid, branch: br.id };
            render();
            document.querySelector(`.advance-path[data-branch="${br.id}"]`)?.focus({ preventScroll: true });
        };
        card.onclick = choose;
        card.onkeydown = e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(); } };
        rows.appendChild(card);
    }
    body.appendChild(rows);
    if (isMobileLayout()) { const board = advanceRoomBoard(h, A); if (board) body.appendChild(board); }   // 모바일은 옆 카드 대신 본문 맨 아래
    wrap.appendChild(body);
    wrap.appendChild(advanceRoomFoot(h, A, selected, fixed));
    return wrap;
}

/** 누른 갈래의 마스터리 판 — 도감 · 스킬 창의 전직 판(`codexAdvanceBoard` · 0 랭크 미리보기 · 갈래 색 윗줄) · 안 골랐으면 null.
 *  판 규칙(칸 · 띠 · 겉모양 스킨)은 도감 마스터리 판 것을 그대로 탄다 — 폭 · 배율 되돌림만 `.adv-room-board` 가 정한다 */
function advanceRoomBoard(h, A) {
    const { fixed, selected } = advanceRoomPick(h, A);
    const br = A.branches.find(b => b.id === (fixed ?? selected?.id));
    if (!br) return null;
    const pick = br.skills.includes(state.advPreview[br.id]) ? state.advPreview[br.id]
        : (br.id === A.hero.advance && br.skills.includes(A.hero.skill) ? A.hero.skill : br.skills[0]);
    const board = codexAdvanceBoard(D.advanceRows.find(a => a.advance_id === br.id), { id: h.cls }, br.skills, {
        pick,
        onPick: id => {
            state.advPreview[br.id] = id;
            render();
            document.querySelector(`.adv-room-board [data-advskill="${id}"]`)?.focus({ preventScroll: true });
        },
    });
    board.classList.add('mastery-colored');
    const box = el('div', 'codex-mastery-grid adv-room-board');
    box.appendChild(board);
    return box;
}

/** 옆 카드 (`MODALS.advance.side` · ADR-1187) — 창 오른쪽에 붙는 마스터리 판 카드 · 안 골랐거나 모바일이면 없다 */
function advanceRoomSide() {
    if (isMobileLayout()) return null;
    const h = heroById(state.heroUid);
    if (!h) return null;
    const board = advanceRoomBoard(h, SYS.game.advanceState(G, h.uid, now()));
    board?.classList.add('adv-room-side');
    return board;
}

/** 창 바닥 — **계기판**(도박장 계기판과 같은 꼴 — 칸마다 위 작은 이름 · 아래 큰 값) + 오른쪽 끝 버튼 자리.
 *  전직 전 = 영웅 · 스킬 · 필요 레벨 · (해금) · 비용 · 소요 시간 + 작은 글(되돌릴 수 없음 / 막힘) + [<갈래> 전직] ·
 *  전직 중 = 영웅 · 스킬 · 전직(갈래) + 진행 막대 · 전직 뒤 = 영웅 · 스킬 · 전직(갈래) + [마스터리 열기] */
function advanceRoomFoot(h, A, selected, fixed) {
    const foot = el('div', 'adv-room-foot');
    const meter = el('div', 'adv-room-meter');
    const cell = (key, cls = '') => {
        const m = el('div', `adv-room-m${cls ? ` ${cls}` : ''}`, `<span class="adv-room-m-k">${t(`tr.room.m.${key}`)}</span>`);
        const v = el('span', 'adv-room-m-v');
        m.appendChild(v);
        meter.appendChild(m);
        return v;
    };
    const hero = cell('hero');
    hero.textContent = L(h.name);
    hero.appendChild(el('small', '', `Lv.${h.level}`));
    // 그 영웅의 지금 가진 스킬 — 캐릭터 탭 액티브 카드 셋 그대로(작게 · 출처 글자 없음 · 올리면 스킬 설명창 · 비어 있는 전직 칸이 보인다 · ADR-1189)
    cell('skills', 'skills').appendChild(skillCardGrid(h, heroSkillCtx(h), { caption: false }));
    const act = el('div', 'adv-room-act');
    if (fixed) {
        const br = A.branches.find(b => b.id === fixed);
        const v = cell('path', 'path');
        v.textContent = br ? L(br.name) : '—';
        const color = D.advanceRows.find(a => a.advance_id === fixed)?.color_hex;
        if (color) v.parentElement.style.setProperty('--path-color', color);
        if (A.hero.advance) {
            const go = el('button', 'btn primary advance-mastery-open', t('ch.skill.go'));
            go.onclick = () => openAdvanceMastery('advance');
            act.appendChild(go);
        } else {
            // 전직하는 중 — 상태 · 막대 · 남은 시간 (앱 시계가 폭 · 글자만 갈아 끼운다 — `refreshAdvanceBars`)
            const w = A.hero.working;
            const progress = el('div', 'tr-adv-work');
            progress.innerHTML = `<b>${advanceStatus(A)}</b><i class="tr-adv-bar"><b data-advbar="${h.uid}" style="width:${(w.frac * 100).toFixed(1)}%"></b></i>`
                + `<span data-advleft="${h.uid}">${t('tr.adv.left', { t: fmtDuration(Math.max(0, w.until - now())) })}</span>`;
            act.appendChild(progress);
        }
    } else {
        cell('level', A.need.have < A.need.need ? 'no' : '').textContent = `Lv.${A.need.need}`;
        if (!A.open) cell('unlock', 'no').innerHTML = lockLine(needText('advance'));
        cell('gold', `gold${A.gold.have < A.gold.need ? ' no' : ''}`).textContent = t('tr.room.gold', { g: A.gold.need.toLocaleString() });
        cell('time').textContent = D.balance.advance_hours > 0 ? fmtDuration(D.balance.advance_hours * 3600000) : t('tr.room.instant');
        const block = advanceRoomBlock(A);
        act.appendChild(el('span', `adv-room-note${block ? ' no' : ''}`, block ?? t('tr.room.irreversible')));
        // [<갈래> 전직] — **한 번 누른다**(§3 의 예외 · 창이 맨 위 갈래가 골라진 채 열리고 버튼이 갈래 이름을 든다 · ADR-1189) ·
        //   걸리는 시간이 없으면(`advance_hours` 0) 그 자리에서 끝난다 — 플래시도 「완료」(ADR-1197 의 `tr.adv.done`)
        const go = el('button', 'btn primary tr-adv-go', selected ? t('tr.room.go', { b: L(selected.name) }) : t('tr.adv.go'));
        go.disabled = !selected || !!A.err;
        go.onclick = () => {
            const result = SYS.game.advanceStart(G, h.uid, selected.id, now());
            if (!result.ok) { flashErr('tr', result.err, 'advance'); render(); return; }
            state.advSel = null;
            const completed = !!SYS.game.advanceState(G, h.uid, now()).hero.advance;
            flash(completed ? 'tr.adv.done' : 'tr.adv.started', { name: L(h.name), b: L(selected.name) });
            save();
            render();
        };
        act.appendChild(go);
    }
    foot.appendChild(meter);
    foot.appendChild(act);
    return foot;
}

/** 전직 막대 · 남은 시간만 — 앱 시계가 도서관 탭이 보일 때 눈금마다 부른다(자원 게이지와 같은 길 · 전체 다시 그림이 아니다) */
function refreshAdvanceBars(at) {
    for (const n of document.querySelectorAll('[data-advbar]')) {
        const w = SYS.game.advanceState(G, n.dataset.advbar, at).hero.working;
        if (w) n.style.width = `${(w.frac * 100).toFixed(1)}%`;
    }
    for (const n of document.querySelectorAll('[data-advleft]')) {
        const w = SYS.game.advanceState(G, n.dataset.advleft, at).hero.working;
        if (w) n.textContent = t('tr.adv.left', { t: fmtDuration(Math.max(0, w.until - at)) });
    }
}

/* ═══════════ 선술집 ═══════════ */

/* ═══════════ 연구소 — 건물 열 · 칸 · 고른 줄 (SCREEN_DESIGN §8 · ADR-1478 · 묶음 = 건물 ADR-1457 · 열 ADR-1488 · 칸 끌기 ADR-1456) ═══════════
   왼쪽 = 트리(행 = 건물 하나: 행 카드 + 칸) · 오른쪽 = 고른 줄(하는 일 · 지금 내는 것) — 늘 선다(들어오면 첫 행 첫 줄).
   **연구는 없다**(R618 · PLAN_lab_seats §5-1) — 지점(`lab_node.csv`)은 기본값(레벨 0)으로 줄을 돌리기만 해 화면에 안 선다
   (~~지점 노드 · 고른 지점 · [연구] / [그만두기] · 레벨 목록~~ ADR-0684 · 1054 · 1356 · 1362 — ADR-1478 이 걷음).
   값 · 거절은 `game.labState` · `dispatchProgress` 가 낸다(화면은 계산하지 않는다 — 찍는 모양만 고른다).
   `dp.*` 키 · `.dp-*` 클래스 · 탭 id `resource` 는 옛 이름 그대로 둔다 */

/** 다음 1개 게이지 — 칸 `DP_STEPS` 개(칸 하나 = 100% ÷ 칸 수)로 나눈 막대가 찬 비율만큼 **1% 단위로 왼쪽부터 차오른다** [base_expedition §3-3 · ADR-1127 · ADR-1142].
 *  앱 시계가 채움 폭만 갈아 끼운다(`refreshDispatchBars`) · 재료 · 수색 · 도서관이 같이 쓴다 */
const DP_STEPS = 10;   // 칸 수 — 화면 모양이다(값이 아니다 · ADR-1127)
/** 칸 i 가 찬 몫(0 ~ 1) — 찬 비율을 1% 로 내린 값에서 잰다(가운데 숫자와 같은 걸음 · ADR-1142) */
const dpSegFill = frac => { const pct = Math.max(0, Math.floor(frac * 100 + 1e-9)); return i => Math.max(0, Math.min(1, pct * DP_STEPS / 100 - i)); };
// 칸 = SVG 사각형 — 면적으로 앤티에일리어싱돼 화면 배율의 소수 자리에서도 칸 · 틈 · 높이가 같은 크기로 그려진다
//   (칸을 상자로 세우거나 그라데이션 마스크로 자르면 픽셀마다 반올림 · 표본이 갈려 틈이 1 · 2px · 줄 높이가 4 · 5px 로 갈렸다)
const DP_SEG_W = 1000, DP_SEG_GAP = 6;   // viewBox 너비 · 칸 사이 틈(같은 단위 — 게이지 폭 345px 에서 약 2px) — 화면 모양
const DP_SEG_P = (DP_SEG_W + DP_SEG_GAP) / DP_STEPS, DP_SEG_CW = DP_SEG_P - DP_SEG_GAP;   // 칸 걸음 · 칸 폭 — 마지막 칸 뒤 틈은 그림 밖(끝 칸이 오른쪽 끝에 닿는다)
/** 칸마다 홈 사각형 + 그 위 채움 사각형(`.on` · 폭 = 칸 폭 × 찬 몫) */
const dpSeg = (frac, attr) => {
    const f = dpSegFill(frac), xs = Array.from({ length: DP_STEPS }, (_, i) => (i * DP_SEG_P).toFixed(2));
    const trk = xs.map(x => `<rect x="${x}" y="0" width="${DP_SEG_CW.toFixed(2)}" height="10"/>`).join('');
    const fil = xs.map((x, i) => `<rect class="on" x="${x}" y="0" width="${(DP_SEG_CW * f(i)).toFixed(2)}" height="10"/>`).join('');
    return `<i class="dp-gauge seg" ${attr}><svg viewBox="0 0 ${DP_SEG_W} 10" preserveAspectRatio="none" aria-hidden="true">${trk}<g class="fil">${fil}</g></svg><span class="dp-gauge-pct">${dpSegPct(frac)}</span></i>`;
};
/** 가운데 숫자 — 찬 비율 정수 %(내림 — 다 차기 전엔 100% 가 안 선다 · ADR-1133) */
const dpSegPct = frac => `${Math.max(0, Math.floor(frac * 100 + 1e-9))}%`;
const dpSegSet = (g, frac) => {
    const f = dpSegFill(frac);
    g.querySelectorAll('.fil rect').forEach((r, i) => r.setAttribute('width', (DP_SEG_CW * f(i)).toFixed(2)));
    const pct = g.querySelector('.dp-gauge-pct');
    if (pct) pct.textContent = dpSegPct(frac);
};
/** 시간당 · 시간 값을 찍는 모양 — 1 아래(수색 0.25/시간 · 도서관)는 소수 둘째 자리 · 그 위는 첫째 자리 (ADR-1121) */
const dpRateNumber = n => String(n < 1 ? Math.round(n * 100) / 100 : Math.round(n * 10) / 10);
const dpRate = n => t('dp.perHour', { n: dpRateNumber(n) });
// ~~dpResourceRate~~ — 비상 보급 덤 「(+n%)」 (R618 D17 — 지점째 삭제)
/** 시간당 수량 · 게이지를 앱 시계에 맞춘다 (~~연구 막대 · 남은 시간~~ — R618 · ADR-1478) */
function refreshDispatchBars(at) {
    for (const g of document.querySelectorAll('[data-dpbar]')) {
        const p = SYS.game.dispatchProgress(G, g.dataset.dpbar, at);
        if (!p) continue;
        dpSegSet(g, p.frac);
        g.parentElement.querySelector('[data-dp-rate]').textContent = dpRate(p.perHour);
    }
    const vb = document.querySelectorAll('[data-visitbar]');   // 수색 다음 1명 (ADR-1121)
    if (vb.length) { const f = SYS.game.visitState(G, at).frac; for (const g of vb) dpSegSet(g, f); }
    const libBars = document.querySelectorAll('[data-libbar]');   // 도서관 조각 다음 1개 — 줄 하나 (R546 · ADR-1273)
    if (libBars.length) {
        const p = SYS.game.labState(G, at).lines.find(l => l.line === 'lib')?.production;
        if (p) for (const g of libBars) dpSegSet(g, p.frac);
    }
    // ~~대장간 줄 등록 창의 영웅마다 게이지(`data-lfbar`)~~ — 등록 창째 걷었다 (2026-11-30 · ADR-1456)
    const seatBars = document.querySelectorAll('[data-seatbar]');   // 칸 레벨 다음 레벨까지 (R626 · ADR-1500) — 레벨이 오르면 정산이 다시 그린다
    const seatLeft = document.querySelectorAll('[data-seatleft]');   // 고른 칸의 다음 레벨까지 남은 시간 (ADR-1502)
    if (seatBars.length || seatLeft.length) {
        const seats = SYS.game.labState(G, at).seats;
        for (const g of seatBars) { const s = seats.find(x => x.seat === g.dataset.seatbar); if (s) dpSegSet(g, s.frac); }
        for (const g of seatLeft) { const s = seats.find(x => x.seat === g.dataset.seatleft); if (s?.remainMs != null) g.textContent = dpSeatLeft(s); }
    }
}

/** 지점 이름 — 선술집 잠긴 대기 칸 툴팁 · 훈련 줄 「범위」 · 대장간 탭 잠긴 강화 눈금이 쓴다 (`dp.node.<지점>`) */
const labNodeName = node => t(`dp.node.${node}`);
const labPostOf = id => LAB_LINES.find(p => p.id === id);
// ~~labNodeLabel · labValText · labWhat · labWhatVal · dpRateHtml · dpPickNode · dpPips~~ — 지점 노드 · 고른 지점 판과 함께 걷었다 (R618 · ADR-1478)
/** 그 줄의 화면 덩어리(`labState.lines`) */
const labLineOf = (S, post) => S.lines.find(l => l.line === post.id);
/** 연구소 랭크 말고 다른 건물이 여는 줄 — 그 켜기 대상(`game` 의 `labLineOpen` · 도박장 = 선술집 r4 · 자원 = 창고 r1 · R361 · 수색 = 선술집 r3 · 2026-11-16 R516) */
const DP_LINE_GATE = { gamble: 'gamble', res: 'lab_res', visit: 'lab_visit', lib: 'lab_library', forge: 'lab_forge' };   // 도서관 줄 = 도서관 r2 (R504 — 옛 기능 「책 제작」) · 대장간 줄 = 대장간 r3 (R565)
/** 생산하는 칸 — 그 줄의 이 칸이 다 비면 고른 줄 「지금 내는 것」에 「생산하려면 영웅을 등록해야 합니다」 (R574 D16 · ADR-1375 · R615 — 칸 기준: 재료 셋 · 도박장 · 필사 · 담금질 · 수색 · 훈련은 영웅마다라 늘 그랬다) */
const DP_NEED_HERO = { res: ['mine', 'gather', 'log'], gamble: ['gamble'], lib: ['copy'], forge: ['temper'] };
/** 그 줄의 생산하는 칸에 아무도 없다 — `labState.seats` 를 읽기만 한다 */
const dpIdle = (S, line) => !!DP_NEED_HERO[line] && !S.seats.some(s => s.line === line && s.uid && DP_NEED_HERO[line].includes(s.kind));
/** 그 줄이 연구소가 선 뒤에도 닫혀 있다 — 다른 건물을 기다린다(그 켜기 대상 · 아니면 null) */
const dpGateWait = line => (DP_LINE_GATE[line.line] && !line.open && SYS.game.limitsOf(G).resourceTiers >= 1 && !SYS.game.hasFeature(G, DP_LINE_GATE[line.line]) ? DP_LINE_GATE[line.line] : null);   // 건물을 지었으면 연구소 랭크를 말한다(대장간 줄 — 지점이 연구소 r3 부터 · R566)
/** 잠긴 지점이 무엇을 기다리나 — 「선술집 n랭크 필요」(도박장 줄) · 「창고 건설」(자원 줄) · 「연구소 n랭크 필요」 */
const dpNeedFull = (line, n) => { const g = dpGateWait(line); return g ? needText(g) : needText('resource_tier', n.unlockRank); };
/** 같은 판정을 플래시로 — 막힌 연구 · 등록을 눌렀을 때 (ADR-0699) */
const flashDpNeed = (line, n) => { const g = dpGateWait(line); return g ? flashNeed(g) : flashNeed('resource_tier', n.unlockRank); };
// ~~dpNeedShort~~ — 노드 아래 「n랭크」 · 「닫힘」 (2026-10-21 ADR-0696 — 노드 아래 글을 걷었다 · `title` 과 고른 지점이 든다)

/** 왼쪽 판의 행 = 건물(`lab_seat.csv:group` 표 순 — 자원 · 선술집 · 훈련 · 도서관 · 대장간 · PLAN_lab_seats §4 · ADR-1457) —
 *  행마다 줄(칸 순서대로 처음 나온 줄 · `LAB_LINES` 의 항목 — 선술집 = 수색 → 도박장) · 칸(`labState.seats` 그대로). 표를 묶기만 한다 */
function labGroups(S) {
    const out = [];
    for (const s of S.seats) {
        let g = out.find(x => x.id === s.group);
        if (!g) out.push(g = { id: s.group, posts: [], seats: [] });
        const post = labPostOf(s.line);
        if (post && !g.posts.includes(post)) g.posts.push(post);
        g.seats.push(s);
    }
    return out;
}
/**
 * 트리 (ADR-0681 · 묶음 = 건물 ADR-1457 · 칸만 ADR-1478 · 열 ADR-1488) — 건물 하나 = 카드 하나(그림 · 이름 · 칸).
 * 데스크톱은 건물마다 한 열(가로로 나란히 · 칸은 위 → 아래 · 칸 92 — 전부 CSS) · 모바일은 건물마다 한 행.
 * 카드마다 격자 행 번호를 박는다(모바일이 그 번호로 행을 묶는다 — `mobile-pages.js` · 데스크톱 열은 flex 라 이 번호를 안 쓴다).
 * 머리(`h2`) = 연구소 이름 · 오른쪽에 지금 랭크 · 오프라인 최대 (~~연구 중 · 남은 시간~~ R618)
 */
function dpTree(S) {
    const tree = el('div', 'panel dp-tree');
    const b = SYS.game.constructionState(G).buildings.find(x => x.id === 'resource');
    tree.appendChild(helpHeading('h2', '', `<span>${b ? L(b.name) : t('nav.resource')}</span><small>${b?.rank ? t('cn.rank', { n: b.rank }) : lockLine(needText('resource_tier', 1))} · ${t('dp.offline', { h: S.resourceOfflineHours })}</small>`, 'resource'));
    const grid = el('div', 'dp-tree-grid');
    // 행 = 건물 — 행 카드 하나 (~~그 행 줄들의 지점 노드를 줄 순서대로 일자로~~ ADR-1478)
    labGroups(S).forEach((g, i) => { const row = dpTreeRow(S, g); row.style.gridRow = i + 1; grid.appendChild(row); });
    tree.appendChild(grid);
    return tree;
}
/** 행 카드 (ADR-0681 · ADR-0788 · 행 = 건물 ADR-1457) — 그 행 첫 줄의 건설 그림 · 행 이름(`dp.group.<group>`) · 오른쪽 끝 칸(표 순 · `dpSeat`) ·
 *  행의 줄이 다 닫혔으면 칸 대신 자물쇠 + 첫 줄의 여는 조건(「선술집 3랭크」 · ADR-0959). 클릭 = 그 행 첫 줄의 「고른 줄」 ·
 *  고른 줄이 이 행에 있으면 왼쪽 강조선(`on`) + 파란 겉 테두리(`pick` — 오른쪽이 늘 고른 줄이다 · ADR-1478). ~~[미니게임]~~ — 2026-10-21 숨김(ADR-0682) · 창(`mgOpen`)은 남아 개발용 `?dev=mg` 만 연다 */
function dpTreeRow(S, g) {
    const cell = el('div', 'dp-tree-line');
    const first = g.posts[0], lines = g.posts.map(p => labLineOf(S, p)).filter(Boolean);
    const open = lines.some(l => l.open), mine = g.posts.includes(labPost());
    const card = el('div', `dp-card${open ? ' open' : ''}${mine ? ' on pick' : ''}`);
    card.dataset.group = g.id;
    card.dataset.lines = g.posts.map(p => p.id).join(' ');   // 튜토리얼 길 안내(자원 줄 등록)가 그 줄의 행을 찾는다 (ADR-1251 · ADR-1466)
    // 머리 그림 = 건설 부지 카드(`.cn-lot` — 그림이 꽉 찬다 · 닫힌 건물은 베일 · 고르면 부지의 고른 표시 · ADR-1493 — ~~그림 96 × 64 + 아래 이름~~ ADR-1488) · 이름은 그 아래 소제목(ADR-1505)
    const head = el('div', 'dp-card-h');
    // 머리의 고른 표시 = 오른쪽이 이 열의 고른 줄일 때만 — 고른 칸이 있으면 그 칸이 든다(한 번에 하나 · ADR-1502)
    const lot = el('div', `cn-lot has-img dp-card-lot${open ? ' on' : ''}${mine && !labSeatPick(S) ? ' pick' : ''}`);
    lot.style.setProperty('--lot-img', `url("${new URL(M.buildingImg(first.bld) ?? labLineIcon(first, 'wide'), location.href).href}")`);   // 부지와 같은 원본 그림(작은 정사각 썸네일은 늘리면 지붕만 남는다) · 변수 속 상대 url() 은 스타일시트 기준으로 풀린다 — 절대 경로로 (`buildingLot` 과 같다)
    head.appendChild(lot);
    // 이름 = 그림 아래 소제목(밑줄 — 오른쪽 판 소제목과 같은 선) · 닫힌 열은 흐린 글 (ADR-1505 — ~~그림 아래 어두운 띠 위 `.cn-lot-foot`~~ ADR-1493) ·
    //   `.dp-card-n` — 모바일이 행 이름을 읽는다(`mobile-pages.js`)
    head.appendChild(el('div', `sub-h dp-card-n dp-col-name${open ? '' : ' muted'}`, t(`dp.group.${g.id}`)));
    card.appendChild(head);
    if (!open) card.firstElementChild.appendChild(el('span', 'dp-card-lv', lockLine(dpNeedFull(lines[0], lines[0].nodes[0]))));
    else {
        // 칸 — 이름 다음(데스크톱 = 이름 아래 위 → 아래 · ADR-1488 / 모바일 = 이름 오른쪽 같은 줄 · ADR-0683 · ADR-1457)
        const row = el('div', 'dp-reg-row');
        for (const s of g.seats) row.appendChild(dpSeat(S, s));
        card.firstElementChild.appendChild(row);
    }
    card.onclick = () => { if (formDragEnded) return; state.post = first.id; state.labSeat = null; render(); };   // 머리 = 고른 줄로(고른 칸을 푼다 · ADR-1502)
    cell.appendChild(card);
    return cell;
}
/** 칸 (ADR-1457 · 끌기 ADR-1456) — 빈 칸 = 그 칸이 하는 일의 그림(회색 실루엣 · `mock.js:labSeatIcon`) · 앉은 칸 = 얼굴(띠와 같은 그림) + 칸 그림 작은 표식(오른쪽 아래) ·
 *  잠긴 칸(그 칸의 줄이 닫혔다) = 자물쇠 · `title` = 칸 이름(+ 앉은 영웅 이름 · 잠겼으면 여는 조건).
 *  누르기(끌지 않고) = 그 칸 줄의 「고른 줄」 · 앉은 얼굴은 끌어 다른 칸 · 위 띠로 옮긴다 · 모든 칸이 놓을 곳이다(`.dp-seat` · 잠긴 칸은 놓으면 그 잠김 글) */
function dpSeat(S, s) {
    const h = s.uid ? heroById(s.uid) : null;
    const name = t(`dp.seat.${s.kind}`), art = M.labSeatIcon(s.kind);
    const c = el('div', `dp-reg-face dp-seat${h ? ' filled' : ' empty'}${s.open ? '' : ' locked'}${state.labSeat === s.seat ? ' pick' : ''}`);   // `pick` = 고른 칸(낡은 네모 · ADR-1502)
    Object.assign(c.dataset, { seat: s.seat, line: s.line, kind: s.kind });
    // 칸 레벨 — 오른쪽 아래 `Lv.n`(스킬 · 아이템 칸의 레벨 배지와 같은 모양) · Lv1 부터 · 빈 칸도(레벨은 칸에 남는다) (R626 · ADR-1500)
    const lvTag = s.lv >= 1 ? `<span class="dp-seat-lv">${t('sk.lvTag', { n: s.lv })}</span>` : '';
    if (!s.open) {
        const line = S.lines.find(l => l.line === s.line);
        c.innerHTML = `<span class="lock-ico">${lockIcon(true)}</span>`;
        c.title = line ? `${name} — ${dpNeedFull(line, line.nodes[0])}` : name;
    } else if (h) {
        // 칸 그림 표식은 왼쪽 아래 — 오른쪽 아래는 칸 레벨 배지 (ADR-1500 — ~~오른쪽 아래~~ ADR-1457)
        c.innerHTML = heroFace(h) + `<img class="dp-seat-mark" src="${art}" alt="" draggable="false">` + lvTag;
        c.title = `${name} · ${L(h.name)}`;
        c.dataset.uid = h.uid;   // 앉은 영웅 — 띠 카드(`data-uid`)와 같은 키 (메인미션 · 검증이 집는다)
        bindLabDrag(c, h.uid, s.seat);
    } else {
        c.innerHTML = `<img class="dp-seat-art" src="${art}" alt="" draggable="false">` + lvTag;
        c.title = name;
    }
    // 카드 클릭(행 첫 줄)으로 새지 않는다 · 끈 뒤의 클릭 한 번은 삼킨다(`bindCardDrag`)
    c.onclick = e => { e.stopPropagation(); if (formDragEnded) return; state.post = s.line; state.labSeat = s.seat; render(); };   // 누르기 = 그 칸의 고른 칸 (ADR-1502 — ~~그 칸 줄의 고른 줄~~ ADR-1478)
    return c;
}
/** 고른 칸 — `state.labSeat` 의 `labState.seats` 한 덩어리 · 표에 없는 칸이면 null(고른 줄이 선다) */
const labSeatPick = S => (state.labSeat && S.seats.find(s => s.seat === state.labSeat)) || null;
// ~~dpTreeNode(지점 노드) · dpSideHead · dpResearchDone · dpSide(고른 지점 — 다음 레벨 · 비용 · [연구] / [그만두기]) · dpLvList(레벨 목록)~~ —
//   연구와 함께 걷었다 (2026-11-30 · R618 · ADR-1478 — ~~ADR-0684 · 0696 · 1054 · 1305 · 1331 · 1341 · 1343 · 1350 · 1356 · 1362~~)
/** 이름 | (출처) | 값 한 줄 — 고른 줄의 「지금 내는 것」 · 효과 표 (ADR-0971) · `dim` = 흐림(0 인 효과) */
const dpKv = (name, val, src = '', dim = false, cls = '') => `<div class="dp-kv${dim ? ' dim' : ''}${cls ? ` ${cls}` : ''}"><span class="dp-kv-n">${name}</span><span class="dp-kv-s">${src}</span><b class="dp-kv-v">${val}</b></div>`;
/** 지금 내는 것 (ADR-0684 · ADR-0788 · ADR-0971 — ~~소제목 「이 줄」~~) — 소제목 = 그 내용의 이름(`dp.out.h.<줄>`) ·
 *  자원 = 재료 셋마다 그림 · 이름 · 시간당 + 다음 1개 게이지 / 수색 = 같은 모양의 영웅 한 줄 + 레어 확률 · 대기 칸(ADR-1121) / 훈련 = 상한 레벨 / 도박장 = 골드.
 *  **고른 줄에만 선다**(행 카드 · 칸을 눌렀을 때 · 2026-10-27 · ADR-0889) */
function dpSideLine(post, line, S) {
    const box = el('div', 'dp-side-line');
    // 위 영역 = 소제목 + 지금 내는 것 — 줄마다 높이가 같다(아래 「칸 레벨」이 줄을 바꿔도 같은 자리 · ADR-1515 · 높이는 CSS `.dp-side-out`)
    const out = el('div', 'dp-side-out');
    box.appendChild(out);
    out.appendChild(helpHeading('div', 'sub-h dp-side-sub', t(`dp.out.h.${post.id}`), 'resource_lines'));
    // 생산하는 칸(재료 셋 · 도박장 · 필사 · 담금질)에 아무도 없다 — 소제목 아래 한 줄 · 시간당 값은 「—」 · 게이지 없음 (R574 D16 · ADR-1375 · R615 칸 기준)
    const idle = dpIdle(S, post.id);
    if (idle) out.appendChild(el('div', 'dp-side-idle muted', t('dp.out.needHero')));
    if (post.res) {
        const list = el('div', 'dp-tiers');
        for (const m of D.labMaterials ?? []) {
            const p = idle ? null : SYS.game.dispatchProgress(G, m.post, now());
            const gauge = p ? dpSeg(p.frac, `data-dpbar="${m.post}"`) : '';
            list.appendChild(el('div', 'dp-tier', `<img src="${M.materialIcon(m.id)}" alt="" draggable="false"><span class="dp-tier-n">${L({ ko: m.ko, en: m.en, zh: m.zh })}</span><b data-dp-rate>${p ? dpRate(p.perHour) : '—'}</b>${gauge}`));
        }
        out.appendChild(list);
    } else if (post.visit) {
        const v = SYS.game.visitState(G, now());
        // 줄이 열리면 「간격」 레벨과 무관하게 돈다 — 자물쇠 줄 없음 (ADR-1115) · 맨 위 = 자원 줄과 같은 모양의 영웅 한 줄(시간당 + 다음 1명 게이지 · ADR-1121)
        const list = el('div', 'dp-tiers');
        list.appendChild(el('div', 'dp-tier', `<img src="${M.NAV_ICON('character')}" alt="" draggable="false"><span class="dp-tier-n">${t('dp.out.hero')}</span><b>${v.open ? dpRate(v.perHour) : '—'}</b>`
            + (v.open ? dpSeg(v.frac, 'data-visitbar="1"') : '')));
        out.appendChild(list);
        out.insertAdjacentHTML('beforeend', dpKv(t('dp.out.rare'), `${M.pctNum(v.rarePct)}%`) + dpKv(t('dp.out.waiting'), `${v.used} / ${v.slots}`));
    } else if (post.id === 'train') {
        // 상한 = 로스터 최고 레벨 − 「범위」 — 1 아래면 아무도 못 받는다(「—」 · 음수 레벨을 안 찍는다) · 아래 줄이 그 차이
        const range = line.nodes.find(n => n.node === 'range');
        out.insertAdjacentHTML('beforeend', dpKv(t('dp.out.cap'), line.cap >= 1 ? t('dp.lv', { n: line.cap }) : '—')
            + (range ? dpKv(labNodeName('range'), t('dp.val.range', { n: range.value })) : ''));
    }
    else if (post.id === 'gamble') out.insertAdjacentHTML('beforeend', dpKv(t('dp.out.gold'), idle ? '—' : dpRate(line.perHour)));
    else if (post.id === 'lib') {
        // 스킬 조각 한 줄(수색 줄과 같은 모양 — 필사 칸이 있어야 돈다 · R574 D16 · R615) · 스킬북 확률 · 후보 스킬(서재 칸 영웅의 고유 · 배운 칸) (R546 · ADR-1273)
        const p = line.production ?? { perHour: 0, frac: 0, chance: 0, skills: [] };
        const live = line.open && !idle;
        const list = el('div', 'dp-tiers');
        // 그림 = 도서관 메뉴 그림(조각 그림은 아직 없다 — 수색 줄이 캐릭터 메뉴 그림을 쓰는 것과 같은 자리)
        list.appendChild(el('div', 'dp-tier', `<img src="${M.NAV_ICON('library')}" alt="" draggable="false"><span class="dp-tier-n">${t('dp.out.shard')}</span><b>${live ? dpRate(p.perHour) : '—'}</b>`
            + (live ? dpSeg(p.frac, 'data-libbar="1"') : '')));
        out.appendChild(list);
        // 후보 스킬 — ~~스킬북 확률~~(R626 D9 — 책은 서재 칸마다 자기 시계 · 속도는 아래 「칸 레벨」 · ADR-1500)
        out.insertAdjacentHTML('beforeend', dpKv(t('dp.out.cand'), p.skills.length ? p.skills.map(id => L(SYS.skill.defs[id].name)).join(' · ') : '—'));
    }
    else if (post.make) {
        // 대장간 = 담금질 — 담금질 칸 영웅마다 이름 | 붙일 곳 n(가운데 흐린 칸) | 간격 · 붙일 곳이 없어 쉬면 「붙일 곳 없음」 · 강화 상한(「강화」 지점 값과 같은 꼴) (R612 · ADR-1446)
        const F = SYS.game.forgeLabState(G, now());
        const rows = F.rows.map(r => dpKv(L(heroById(r.uid)?.name ?? { ko: r.uid, en: r.uid }),
            r.clock.rest ? t('lf.rest.nowhere') : t('lf.every', { h: dpRateNumber(r.hours) }), t('lf.free', { n: r.free })));
        out.insertAdjacentHTML('beforeend', rows.join('') + dpKv(t('dp.out.upMax'), t('dp.val.upgrade', { n: SYS.game.limitsOf(G).upgrade })));
    }
    // 칸 레벨 (R626 · ADR-1500) — 그 줄의 열린 칸마다 한 줄(재료 줄과 같은 모양): 칸 그림 · 이름(+ 번호) · Lv · 지금 효과 + 다음 레벨까지 게이지
    const seats = S.seats.filter(s => s.line === post.id && s.open);
    if (seats.length) {
        box.appendChild(helpHeading('div', 'sub-h dp-side-sub', t('dp.seats.h'), 'resource_lines'));
        const list = el('div', 'dp-tiers dp-seat-lvs');
        for (const s of seats) list.appendChild(el('div', 'dp-tier', dpSeatLvRow(S, s)));
        box.appendChild(list);
    }
    return box;
}
/** 칸 이름 — 같은 일의 칸이 여럿이면 뒤에 로마 숫자 번호(표 순 · 수색 · 훈련 · 서재) (ADR-1500 · ADR-1519 — ~~아라비아 숫자~~) */
const dpSeatLabel = (S, s) => {
    const same = S.seats.filter(x => x.kind === s.kind);
    return same.length > 1 ? `${t(`dp.seat.${s.kind}`)} ${M.roman(same.findIndex(x => x.seat === s.seat) + 1)}` : t(`dp.seat.${s.kind}`);   // 번호는 로마 숫자 — 파티 I · II · III 와 같은 꼴 (ADR-1519)
};
/** 배수(1 + n) → `+n%` 의 n · 비율 → % 의 수 — 찍는 모양만 (값은 `labState.seats[].fx` · ADR-1302 와 같은 꼴) */
const dpUp = v => M.pctNum(v - 1);
/** 칸이 하는 일마다 지금 효과 한 줄 — `fx`(지점 → 값)를 그 일의 문구에 넣는다 (`dp.seat.fx.*` · ADR-1500) */
const DP_SEAT_FX = {
    mine: f => t('dp.seat.fx.prod', { p: dpUp(f.mine) }), gather: f => t('dp.seat.fx.prod', { p: dpUp(f.gather) }), log: f => t('dp.seat.fx.prod', { p: dpUp(f.log) }),
    expand: f => t('dp.seat.fx.expand', { h: dpRateNumber(f.offline) }),
    visit: f => t('dp.seat.fx.visit', { p: dpUp(f.interval), q: M.pctNum(f.quality) }),
    commission: f => t('dp.seat.fx.commission', { n: f.commission }),
    gamble: f => t('dp.seat.fx.gamble', { p: dpUp(f.income), q: M.pctNum(f.burst) }),
    train: f => t('dp.seat.fx.train', { p: dpUp(f.speed), n: f.range }),
    mentor: f => t('dp.seat.fx.mentor', { p: M.pctNum(f.mentor) }),
    study: f => t('dp.seat.fx.speed', { p: dpUp(f.study) }),
    copy: f => t('dp.seat.fx.speed', { p: dpUp(f.interval) }),
    archive: f => t('dp.seat.fx.archive', { p: M.pctNum(f.archive) }),
    temper: f => t('dp.seat.fx.speed', { p: dpUp(f.temper) }),
};
const dpSeatFx = s => { const f = Object.fromEntries((s.fx ?? []).map(x => [x.node, x.value])); return DP_SEAT_FX[s.kind]?.(f) ?? '—'; };
/** 「칸 레벨」 한 줄 — 그림 · 이름 + `Lv n` · 지금 효과 + 다음 레벨까지 10칸 게이지(앱 시계가 `data-seatbar` 를 갈아 끼운다) */
const dpSeatLvRow = (S, s) => `<img src="${M.labSeatIcon(s.kind)}" alt="" draggable="false"><span class="dp-tier-n">${dpSeatLabel(S, s)} <span class="dp-seat-lvn">${t('dp.lv', { n: s.lv })}</span></span>`
    + `<b data-seatfx="${s.seat}">${dpSeatFx(s)}</b>${dpSeg(s.frac, `data-seatbar="${s.seat}"`)}`;
/** 「레벨별」 표의 고비 간격 — 1 · 이 간격의 배수 · 끝 레벨 + 지금 레벨 (화면이 고르는 행 · 값은 `labSeatLevels` · ADR-1502) */
const DP_SEAT_LV_STEP = 10;
/** 다음 레벨까지 남은 시간 한 줄(앱 시계가 `data-seatleft` 를 갈아 끼운다) */
const dpSeatLeft = s => t('dp.seat.left', { t: fmtSpan(s.remainMs) });
/**
 * 고른 칸 (SCREEN_DESIGN §8 「고른 칸」 · ADR-1502) — 오른쪽 판 · 위에서부터: 머리(칸 그림 네모 · 하는 일 한 줄) → 앉은 영웅(큰 얼굴 네모 + 이름 · Lv · 빈 칸이면 빈 네모만 · ADR-1518) →
 * 칸 레벨 한 줄(고른 줄의 그 줄 그대로 · 소제목 띠 없음 · ADR-1519) + 앉아 있으면 다음 레벨까지 남은 시간(아니면 자리만) → 「레벨별」 표(1 · 10 단위 · 끝 + 지금 레벨 — 레벨 | 효과 · ADR-1512 — ~~누적 앉은 시간 열~~ · 데스크톱은 판 아래에 붙는다 · ADR-1518).
 * 잠긴 칸은 머리 아래 무엇이 여는지만. 판 제목(칸 이름)은 `renderResource` 가 단다. 능력치 보너스는 꺼 둔 동안 자리가 없다(PLAN_lab_seats D9)
 */
function dpSeatSide(S, s) {
    const box = el('div', 'dp-side');
    box.appendChild(el('div', `dp-side-h${s.open ? '' : ' locked'}`,
        `<span class="dp-side-orb dp-seat-orb"><img src="${M.labSeatIcon(s.kind)}" alt="" draggable="false"></span>
        <span class="dp-side-t"><span class="dp-line-desc">${t(`dp.seat.desc.${s.kind}`)}</span></span>`));
    if (!s.open) {
        const line = S.lines.find(l => l.line === s.line);
        if (line) box.insertAdjacentHTML('beforeend', `<span class="dp-side-end"><span class="lock-ico">${lockIcon(true)}</span><span>${dpNeedFull(line, line.nodes[0])}</span></span>`);
        return box;
    }
    const body = el('div', 'dp-side-line dp-seat-body');
    // 앉은 영웅 — 큰 얼굴 네모 + 오른쪽에 이름 · Lv · 빈 칸이면 빈 네모만(글 없음 · 아래 칸 레벨 줄이 칸마다 같은 자리) (ADR-1518 — ~~재료 줄 모양 한 줄 · 빈 칸이면 자리만~~ ADR-1515)
    const h = s.uid ? heroById(s.uid) : null;
    body.appendChild(el('div', 'dp-side-h dp-seat-hero', h
        ? `<span class="dp-seat-big">${heroFace(h)}</span><span class="dp-side-t"><span class="dp-seat-hero-n">${L(h.name)}</span><span class="dp-seat-hero-lv">${t('dp.lv', { n: h.level })}</span></span>`
        : '<span class="dp-seat-big"><span class="hero-face"></span></span>'));
    // 칸 레벨 — 고른 줄의 「칸 레벨」 줄 그대로 + 남은 시간 · 소제목 띠 없이 줄만 (ADR-1519 — ~~「칸 레벨」 소제목~~ ADR-1502)
    body.appendChild(el('div', 'dp-tiers dp-seat-lvs', `<div class="dp-tier">${dpSeatLvRow(S, s)}</div>`));
    // 다음 레벨까지 — 비었거나 끝 레벨이면 자리만(안 보인다 · ADR-1515)
    body.appendChild(s.remainMs != null ? el('div', 'dp-side-idle muted', `<span data-seatleft="${s.seat}">${dpSeatLeft(s)}</span>`) : el('div', 'dp-side-idle muted dp-slot-off', '&nbsp;'));
    // 레벨별 — 1 · 10 · 20 … 끝 + 지금 레벨(Lv0 은 안 낀다) · 지금 행 강조
    const T = SYS.game.labSeatLevels(G, s.seat);
    if (T) {
        const lvs = new Set([1]);
        for (let n = DP_SEAT_LV_STEP; n < T.max; n += DP_SEAT_LV_STEP) lvs.add(n);
        lvs.add(T.max);
        if (s.lv >= 1) lvs.add(s.lv);
        body.appendChild(helpHeading('div', 'sub-h dp-side-sub dp-seatlv-h', t('dp.seatlv.h'), 'resource_lines'));   // 데스크톱은 이 소제목부터 판 아래에 붙는다(ADR-1518)
        const tbl = el('div', 'dp-lvt');
        for (const n of [...lvs].sort((a, b) => a - b)) {
            const r = T.rows[n];
            // 의뢰 칸 = 그 칸 레벨이 여는 의뢰 레벨 상한(수령 수는 안 본다 — 「까지」 · 실제 레벨은 위 「칸 레벨」 줄)
            const fx = s.kind === 'commission' ? t('dp.seat.fx.commissionCap', { n: r.fx.find(f => f.node === 'commission')?.value ?? 0 }) : dpSeatFx({ kind: s.kind, fx: r.fx });
            tbl.insertAdjacentHTML('beforeend', `<div class="dp-lvt-r${n === s.lv ? ' cur' : ''}"><span>${t('dp.lv', { n })}</span><span>${fx}</span></div>`);
        }
        body.appendChild(tbl);
    }
    box.appendChild(body);
    return box;
}

/**
 * 고른 줄 (ADR-0700 · ADR-0971 · ADR-1478) — 오른쪽 열 · **늘 선다**(들어오면 첫 행 첫 줄 · 행 카드 · 칸을 누르면 그 줄) · 위에서부터: 머리(큰 줄 그림 · **하는 일 한 줄**) → 지금 내는 것.
 * ~~「등록 효과」(등록한 영웅 카드 + 빈 칸 `+` · 효과 표)~~ — 2026-11-30 걷었다(능력치 단계 효과 꺼 둠 · 누가 앉았나는 칸 · 위 띠가 든다 · ADR-1456).
 * 닫힌 줄은 하는 일 아래 무엇이 여는지(`dpNeedFull` — 그 줄의 첫 지점)
 */
function dpLineSide(post, line, S) {
    const box = el('div', 'dp-side');
    if (!line) { box.appendChild(el('span', 'muted', '—')); return box; }
    // 머리 — 큰 줄 그림 + 하는 일 한 줄 · 줄 이름은 판 제목(`renderResource` 의 h2)이 든다 · 상태 글은 없다(잠겼으면 아래 자물쇠 + 여는 조건 한 줄 · ADR-0959)
    box.appendChild(el('div', `dp-side-h${line.open ? '' : ' locked'}`,
        `<span class="dp-side-orb dp-line-orb"><img src="${labLineIcon(post, 'wide')}" alt="" draggable="false"></span>
        <span class="dp-side-t"><span class="dp-line-desc">${t(`dp.line.desc.${post.id}`)}</span></span>`));
    if (!line.open) {
        box.insertAdjacentHTML('beforeend', `<span class="dp-side-end"><span class="lock-ico">${lockIcon(true)}</span><span>${dpNeedFull(line, line.nodes[0])}</span></span>`);
        return box;
    }
    box.appendChild(dpSideLine(post, line, S));
    return box;
}
// ~~dpFxBox · labFxRows · labFxVal~~ — 고른 줄의 「등록 효과」(영웅 카드 · 효과 표 · 인원 줄)를 걷었다 (2026-11-30 · ADR-1456 — 능력치 단계 효과 꺼 둠 · PLAN_lab_seats D9)

function renderResource(main) {
    const S = SYS.game.labState(G, now());
    const post = labPost();
    const page = el('div', 'page page-stack');
    // 영웅 띠 [2026-10-21 사용자 「일단 연구소 위에 영웅 얼굴 좀 넣어봐」 · ADR-0676] — **칸으로 끄는 곳**(클릭 · 고른 표시는 없다 · ADR-1456 — ~~보기 전용~~) ·
    //   위칸 왼쪽은 **연구소 안에서 하는 일**(앉은 칸 이름 · ADR-0677) · 칸에 앉은 영웅은 반투명 · 칸 얼굴을 여기 놓으면 뺀다
    page.appendChild(heroStrip(() => {}, { view: true, doing: labDoing, lab: true }));
    const wrap = el('div', 'dp-wrap fill');
    // 왼쪽 — 건물마다 한 행(행 카드 + 칸) (ADR-0681 · ADR-1457 · ADR-1478)
    wrap.appendChild(dpTree(S));
    // 오른쪽 — 고른 칸(칸을 눌렀을 때 · 판 제목 = 칸 이름 · ADR-1502) 아니면 고른 줄(들어오면 첫 행 첫 줄 · ADR-1478 — ~~고른 지점~~) · 머리 위에 줄 이름
    const seat = labSeatPick(S);
    const side = seat ? dpSeatSide(S, seat) : dpLineSide(post, labLineOf(S, post), S);
    side.classList.add('panel');
    side.prepend(helpHeading('h2', '', seat ? dpSeatLabel(S, seat) : t(post.label), 'resource'));
    wrap.appendChild(side);
    page.appendChild(wrap);
    main.appendChild(page);
}

/* ── 연구소 칸 앉히기 (SCREEN_DESIGN §8 · ADR-1456 · PLAN_lab_seats D4 · D5) — 칸 하나에 영웅 한 명 · 한 영웅은 한 칸 · 편성 · 원정과 겸직.
   위 띠 카드 → 칸 = 앉힌다(찬 칸이면 그 칸 영웅이 빠진다) · 칸 얼굴 → 다른 칸 = 옮긴다(찬 칸이면 맞바꾼다) · 칸 얼굴 → 위 띠 = 뺀다.
   **놓는 순간 바뀐다** — 수색 칸에서 1분 넘게 흐른 시계 · 찾아 든 영웅을 잃을 때만 확인 창 한 번(§3).
   손은 편성 진형 드래그 그대로다(`bindCardDrag` · `dropMark`). 판정 · 옮기기 · 맞바꾸기 · 빠짐은 `game.labRegister` · `labUnregister` 가 한다(화면은 결과만 그린다)
   ~~등록 창(`openLabReg` · `labRegBody` · [적용]) · 등록 효과 미리보기 · 대장간 줄 담금질 판~~ — 2026-11-30 걷었다 (ADR-1456 — ~~ADR-1154 · 1162 · 1173 · 1446 의 창 아래 판~~) */
/** 고른 줄 — 행 카드 · 칸에서 고른 것(`state.post`) · 처음엔 첫 행 첫 줄(자원) */
const labPost = () => LAB_LINES.find(p => p.id === state.post) ?? LAB_LINES[0];
/** 칸 표의 한 행(`lab_seat.csv`) — 칸 id → {seat, group, line, ord, kind} */
const labSeatRow = seat => (seat ? D.labSeats.find(x => x.seat === seat) ?? null : null);
/** 칸 이름 — `dp.seat.<kind>` · 칸이 없으면 「미등록」 */
const labSeatName = seat => { const r = labSeatRow(seat); return t(r ? `dp.seat.${r.kind}` : 'dp.reg.none'); };
/** 연구소 띠의 위칸 왼쪽 — 앉은 칸 이름(주황) / 미등록(회색). 원정 · 탐험은 안 센다(겸직 — 다른 탭이 말한다) (ADR-0677 · ADR-1456) */
function labDoing(h) {
    const seat = SYS.game.labSeatOf(G, h.uid);
    return seat ? { cls: 'exp', text: labSeatName(seat) } : { cls: 'idle', text: t('dp.reg.none') };
}
/** 사라지는 것을 묻는 문턱 — 수색 시계는 흐른 시간(ms). 이 아래면 「막 넣은 영웅」이라 안 묻는다 (ADR-1154 · ADR-1456) */
const LAB_LOSS_VISIT_MS = 60000;
/** 끌기 — 띠 카드(`from` 없음 — 놓을 곳 = 칸) · 칸 얼굴(`from` = 그 칸 — 놓을 곳 = 다른 칸 · 위 띠 패널). 끄는 동안 놓일 칸에 옅은 테두리(편성 진형과 같은 손 · 잠긴 칸은 안 두른다) */
function bindLabDrag(node, uid, from = null) {
    const sel = from ? '.dp-seat, .lab-strip' : '.dp-seat';
    bindCardDrag(node, sel, tgt => labDrop(uid, tgt.dataset.seat ?? null), e => {
        const tg = dropUnder(e, node, sel);
        dropMark(tg && !tg.classList.contains('locked') ? tg : null);
    });
}
/** 이 끌기로 칸을 떠나는 영웅 중 **잃는 것이 있는** 영웅 — [{h, from, to, loss}] (`to` = 옮겨 갈 칸 | null(빠짐 · 빼기)) ·
 *  끌린 영웅(칸에서 떠난다) · 놓은 칸의 영웅(띠에서 왔으면 빠지고 · 칸에서 왔으면 끌린 영웅의 옛 칸으로 맞바꾼다 — `game.labRegister` 와 같은 갈래) ·
 *  잃는 것 = `game.labRegLoss` 의 수색 시계(1분 이상) · 찾아 든 영웅 */
function labMoveLoss(uid, from, dst, at) {
    const moves = [];
    if (from) moves.push({ uid, from, to: dst?.seat ?? null });
    if (dst?.uid && dst.uid !== uid) moves.push({ uid: dst.uid, from: dst.seat, to: from });
    return moves.map(m => ({ ...m, h: heroById(m.uid), loss: SYS.game.labRegLoss(G, m.uid, at) }))
        .filter(m => m.h && m.loss && (m.loss.visitMs >= LAB_LOSS_VISIT_MS || m.loss.held));
}
/** 놓았다 — `seat` = 칸 id(앉히기 · 옮기기 · 맞바꾸기) / null(위 띠 = 빼기). 같은 자리면 아무 일도 없다 · 잠긴 칸이면 그 줄의 잠김 글 ·
 *  잃는 것이 있으면 확인 창(`labLoss`)이 묻는다 · true 면 끌기가 다시 그린다 */
function labDrop(uid, seat) {
    const at = now(), from = SYS.game.labSeatOf(G, uid);
    if (seat === from || (!seat && !from)) return false;
    const S = SYS.game.labState(G, at), dst = seat ? S.seats.find(s => s.seat === seat) : null;
    if (seat && !dst) return false;
    if (dst && !dst.open) { labFlashErr('locked', seat); return true; }
    if (labMoveLoss(uid, from, dst, at).length) { state.labMove = { uid, seat }; openModal('labLoss'); return false; }
    return labApply(uid, seat, at);
}
/** 바꾼다 — 칸 = `game.labRegister`(빈 칸 · 찬 칸 · 맞바꾸기 · 상한은 로직이 가른다) / null = `game.labUnregister` · 거절은 플래시 · 됐으면 저장 */
function labApply(uid, seat, at = now()) {
    const r = seat ? SYS.game.labRegister(G, uid, seat, at) : SYS.game.labUnregister(G, uid, at);
    if (!r.ok) { labFlashErr(r.err, seat); return true; }
    save();
    return true;
}
/** 거절 플래시 — 인원 상한(`cap`) = 다음 연구소 랭크가 한 명 더 연다(마지막 랭크면 「연구소 인원 가득 참」 · D3 · D5) ·
 *  잠긴 칸(`locked`) = 그 줄의 잠김 글(ADR-0699) · 나머지 = `dp.err.<코드>` */
function labFlashErr(err, seat) {
    if (err === 'cap') {
        const b = SYS.game.constructionState(G).buildings.find(x => x.id === 'resource');
        if (b && b.rank < b.maxRank) flashNeed('resource_tier', b.rank + 1); else flash('dp.err.cap');
        return;
    }
    if (err === 'locked') {
        const S = SYS.game.labState(G, now()), s = S.seats.find(x => x.seat === seat), ln = s && S.lines.find(l => l.line === s.line);
        if (ln) { flashDpNeed(ln, ln.nodes[0]); return; }
    }
    flash(`dp.err.${err}`);
}
/** 수색 손실 확인 창 (§3 · ADR-1456) — 끌어 놓은 순간 잃는 것이 있으면 한 번 묻는다 · 바뀌는 것 한 줄씩(「이름 · 수색 → 훈련」 · 「이름 · 수색 등록 해제」) +
 *  잃는 것(빨강 — 「수색 시계 n 처음부터」 · 「찾아 둔 이름 잃음」) · [확인](위험 색) [취소] — 상자는 새 게임 덮어쓰기 · 탐험 부르기 확인 창과 같다 */
function labLossBody() {
    const { uid, seat } = state.labMove;
    const at = now(), S = SYS.game.labState(G, at), dst = seat ? S.seats.find(s => s.seat === seat) : null;
    const box = el('div', 'dismiss-box lab-loss');
    for (const m of labMoveLoss(uid, SYS.game.labSeatOf(G, uid), dst, at)) {
        const name = L(m.h.name), row = el('div', 'lab-loss-row');
        row.appendChild(el('span', '', m.to ? t('dp.reg.lose.move', { name, from: labSeatName(m.from), to: labSeatName(m.to) })
            : t('dp.reg.lose.out', { name, from: labSeatName(m.from) })));
        if (m.loss.visitMs >= LAB_LOSS_VISIT_MS) row.appendChild(el('span', 'down', t('dp.reg.lose.reset', { what: t('dp.reg.lose.visit', { t: fmtDuration(m.loss.visitMs) }) })));
        if (m.loss.held) row.appendChild(el('span', 'down', t('dp.reg.lose.held', { name: L(m.loss.held.name) })));
        box.appendChild(row);
    }
    const actions = el('div', 'dismiss-actions');
    const ok = el('button', 'btn danger', t('ui.ok'));
    ok.onclick = () => { state.modal = null; state.labMove = null; labApply(uid, seat); render(); };
    const no = el('button', 'btn', t('ui.cancel'));
    no.onclick = () => { state.labMove = null; closeModal(); };
    actions.append(ok, no);
    box.appendChild(actions);
    return box;
}

/* ═══════════ 자원 미니게임 — 2026-10-16 전면 개편 ═══════════
   규칙·채점·보상은 game_logic. 화면은 활성 플레이 시간과 입력만 모은다. */
const MG_STEP_MS = 100;
const MG_TRUNK_SHOW = 6;
let mgRun = null;
// 판 하나 = 재료 하나 — 그 줄(채광 · 채집 · 벌목)의 재료(`lab_material.csv` · 2026-10-25 ADR-0788 — ~~고른 단계~~)
const mgMatOf = post => (D.labMaterials ?? []).find(m => m.post === post) ?? null;
const mgCur = () => {
    if (!G || !state.mg) return null;
    const mat = mgMatOf(state.mg.post);
    return mat ? { post: state.mg.post, mat } : null;
};
const mgItem = mat => L({ ko: mat.ko, en: mat.en, zh: mat.zh });
const mgArt = (post, rare = false) => MG_SPRITES[post === 'mine' ? (rare ? 'rare' : 'ore') : post === 'gather' ? (rare ? 'herb_rare' : 'herb') : 'jack'];
function mgOpen(post) {
    if (mgRun?.phase !== 'play') mgRun = null;
    state.mg = { post };
    openModal('mg');
}
function mgHead() {
    const cur = mgCur();
    const wrap = el('div', 'mg-head');
    wrap.appendChild(helpHeading('h2', '', t('mg.title', { post: t(MG_POSTS.find(p => p.id === cur.post).label) }), 'minigame'));
    return wrap;
}
function mgBody() {
    const cur = mgCur(), field = el('div', `mg-field mg-${cur.post}`);
    field.dataset.mg = cur.post;
    field.style.setProperty('--mg-scene', `url("${new URL(MG_SCENES[cur.post], document.baseURI).href}")`);
    const run = mgRun?.post === cur.post ? mgRun : null;
    if (run?.phase === 'play') { mgBind(field, run); return field; }
    const res = run?.result, icon = M.materialIcon(cur.mat.id);
    field.classList.add('mg-cover');
    const card = el('div', 'mg-card', `<div class="mg-eyebrow">${t(res ? 'mg.finished' : 'mg.eyebrow')}</div>`
        + `<div class="mg-cover-art">${mgArt(cur.post, !!res && res.items > 0)}</div>`
        + `<h3>${res ? t('mg.result') : t(`mg.name.${cur.post}`)}</h3>`
        + (res ? `<div class="mg-got">${icon ? `<img src="${icon}" alt="">` : ''}<b>+${res.items}</b><span>${mgItem(cur.mat)}</span></div><div class="mg-sub">${t(`mg.why.${res.why}`)}</div><div class="mg-best">${t('mg.best', { n: res.best })}</div>`
            : `<div class="mg-sub">${t(`mg.hint.${cur.post}`)}</div><div class="mg-rule-badges"><span>${t(`mg.rule.${cur.post}`)}</span><span>${t('mg.direct')}</span></div>`));
    const go = el('button', 'btn mg-go', `${t(res ? 'mg.again' : 'mg.start')} <span aria-hidden="true">↗</span>`);
    go.onclick = () => mgStart(cur.post);
    card.appendChild(go);
    field.append(card, el('div', 'mg-reward-line', `${t('mg.reward')} <b>${mgItem(cur.mat)}</b>`));
    return field;
}
function mgStart(post) {
    const r = SYS.game.mgRound(G, post);
    // 막힌 판 = 연구소가 안 섰다(연구소 1랭크 — ADR-0699 의 문법) · 그 밖은 결과 코드 문구
    if (!r.ok) { if (r.err === 'locked') flashNeed('resource_tier', 1); else flash(`mg.err.${r.err}`); render(); return; }
    save();
    mgRun = { key: post, post, round: r.round, input: [], t: -2400, at: null, raf: 0, phase: 'play', snap: null, field: null, hold: null, result: null };
    render();
    mgRun.raf = requestAnimationFrame(mgFrame);
}
function mgActivePlant(run) {
    return run.round.plants.findIndex((p, i) => p.at <= run.t && run.t < p.at + p.life && !run.snap?.plants[i]);
}
function mgHoldStart(run, source) {
    if (run.phase !== 'play' || run.t < 0 || run.hold) return;
    const i = mgActivePlant(run);
    if (i < 0) return;
    if (run.round.plants[i].kind === 'bad') { run.input.push({ t: run.t, plant: i, held: 0 }); return; }
    run.hold = { plant: i, t: run.t, source };
}
function mgHoldEnd(run, source, cancel = false) {
    if (!run.hold || run.hold.source !== source) return;
    if (!cancel && run.phase === 'play') run.input.push({ t: run.t, plant: run.hold.plant, held: Math.max(0, run.t - run.hold.t) });
    run.hold = null;
}
function mgBind(field, run) {
    field.oncontextmenu = ev => ev.preventDefault();
    field.onpointerdown = ev => {
        if (ev.button !== 0 || run.phase !== 'play' || run.t < 0) return;
        if (run.round.kind === 'tap' && ev.target.closest('.mg-wall')) {
            ev.preventDefault();
            const cell = ev.target.closest('[data-cell]');
            run.input.push({ t: run.t, cell: cell ? Number(cell.dataset.cell) : -1 });
        }
        if (run.round.kind === 'pluck' && ev.target.closest('.mg-pluck-action')) {
            ev.preventDefault();
            field.setPointerCapture(ev.pointerId);
            mgHoldStart(run, ev.pointerId);
        }
        if (run.round.kind === 'chop' && ev.target.closest('.mg-chop-area, .mg-chop-control')) {
            ev.preventDefault();
            const box = field.getBoundingClientRect();
            mgChop(run, ev.clientX - box.left < box.width / 2 ? 'L' : 'R');
        }
    };
    field.onpointerup = ev => mgHoldEnd(run, ev.pointerId);
    field.onpointercancel = ev => mgHoldEnd(run, ev.pointerId, true);
    field.onlostpointercapture = ev => mgHoldEnd(run, ev.pointerId, true);
}
// 브라우저 밖에서 뗀 키·취소된 터치는 수확 입력으로 만들지 않는다.
window.addEventListener('blur', () => { if (mgRun) mgRun.hold = null; });
document.addEventListener('visibilitychange', () => {
    if (mgRun && document.hidden) { mgRun.hold = null; mgRun.at = null; }
});
const mgChop = (run, side) => { if (run.phase === 'play' && run.t >= 0) run.input.push({ t: run.t, side }); };
function mgKey(e, down) {
    const run = mgRun;
    if (run?.phase !== 'play' || state.modal !== 'mg') return;
    if (run.round.kind === 'pluck' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        if (down && !e.repeat) mgHoldStart(run, 'key');
        if (!down) mgHoldEnd(run, 'key');
        return;
    }
    const side = { ArrowLeft: 'L', ArrowRight: 'R', a: 'L', d: 'R', A: 'L', D: 'R' }[e.key];
    if (side && run.round.kind === 'chop') { e.preventDefault(); if (down && !e.repeat) mgChop(run, side); }
}
function mgFrame(ts) {
    const run = mgRun;
    if (!run || run.phase !== 'play') return;
    const field = document.querySelector('.mg-field');
    if (!field || state.modal !== 'mg' || field.dataset.mg !== run.key) { mgFinish(run, false); return; }
    const dt = run.at == null || document.hidden ? 0 : Math.min(MG_STEP_MS, Math.max(0, ts - run.at));
    run.at = document.hidden ? null : ts;
    run.t += dt;
    if (run.hold) {
        const h = run.hold, p = run.round.plants[h.plant];
        if (run.t >= p.at + p.life) run.hold = null;
        else if (run.t - h.t > p.power) mgHoldEnd(run, h.source);
    }
    const snap = SYS.game.mgJudge(run.round, run.input, Math.max(0, run.t));
    if (field !== run.field) mgBuild(field, run);
    mgDraw(field, run, snap);
    run.snap = snap;
    if (snap.over) { mgFinish(run, true); return; }
    run.raf = requestAnimationFrame(mgFrame);
}
function mgFinish(run, shown) {
    if (run.phase !== 'play') return;
    cancelAnimationFrame(run.raf);
    run.phase = 'done';
    run.hold = null;
    const res = SYS.game.mgClaim(G, run.input);
    if (res.ok) save();
    const items = res.ok ? res.items : 0;
    run.result = { items, best: run.snap?.best ?? 0, why: run.snap?.over ? run.snap.why : 'quit' };
    if (shown) { render(); return; }
    mgRun = null;
    const mat = mgMatOf(run.post);
    if (items > 0 && mat) flash('dp.watch.gain', { n: items, item: mgItem(mat) });
}
function mgBuild(field, run) {
    const r = run.round, icon = M.materialIcon(mgMatOf(run.post)?.id);
    run.field = field;
    field.innerHTML = `<div class="mg-hud"><div class="mg-hud-title"><small>${t(`mg.name.${run.post}`)}</small><span class="mg-lives"></span></div><div class="mg-combo"></div><div class="mg-items">${icon ? `<img src="${icon}" alt="">` : ''}<b>0</b><small>${t('mg.harvest')}</small></div><div class="mg-clock"></div></div><div class="mg-time"><b></b></div>`;
    if (r.kind === 'tap') {
        const wall = el('div', 'mg-wall');
        wall.style.gridTemplateColumns = `repeat(${r.cols}, 1fr)`;
        wall.style.gridTemplateRows = `repeat(${r.rows}, 1fr)`;
        for (let i = 0; i < r.cols * r.rows; i++) {
            const c = el('button', 'mg-cell');
            c.type = 'button'; c.dataset.cell = i;
            c.setAttribute('aria-label', t('mg.cell', { n: i + 1 }));
            wall.appendChild(c);
        }
        field.appendChild(wall);
    }
    if (r.kind === 'pluck') {
        field.appendChild(el('div', 'mg-pluck-stage', `<div class="mg-plant-halo"></div><button class="mg-pluck-action" type="button" aria-label="${t('mg.hold')}"><span class="mg-plant-art"></span></button><div class="mg-plant-label"></div><div class="mg-pull-panel"><div class="mg-pull-label"><span>${t('mg.power')}</span><b>${t('mg.hold')}</b></div><div class="mg-pull-track"><i class="mg-pull-zone"></i><i class="mg-pull-perfect"></i><b class="mg-pull-needle"></b></div><div class="mg-plant-life"><b></b></div></div>`));
    }
    if (r.kind === 'chop') {
        field.appendChild(el('div', 'mg-chop-area', '<div class="mg-tree"></div><div class="mg-jack L">' + MG_SPRITES.jack + '</div>'));
        for (const side of ['L', 'R']) field.appendChild(el('button', `mg-chop-control ${side}`, `<kbd>${side === 'L' ? '← / A' : 'D / →'}</kbd><span>${t(side === 'L' ? 'mg.left' : 'mg.right')}</span>`));
    }
    field.append(el('div', 'mg-instruction', t(`mg.controls.${run.post}`)), el('div', 'mg-fx'), el('div', 'mg-ready', '<b></b><span>' + t('mg.ready') + '</span>'));
}
const mgReplay = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };
function mgPopAt(field, x, y, cls, text) {
    const f = el('span', `mg-pop ${cls}`, text);
    f.style.left = `${x * 100}%`; f.style.top = `${y * 100}%`;
    f.onanimationend = () => f.remove();
    field.querySelector('.mg-fx')?.appendChild(f);
}
const mgPop = (field, node, cls, text) => {
    const a = field.getBoundingClientRect(), b = node.getBoundingClientRect();
    mgPopAt(field, (b.left + b.width / 2 - a.left) / a.width, (b.top + b.height / 2 - a.top) / a.height, cls, text);
};
function mgDraw(field, run, snap) {
    const r = run.round, prev = run.snap;
    field.querySelector('.mg-lives').textContent = r.kind === 'tap' ? t('mg.onechance') : '♥ '.repeat(Math.max(0, snap.lives)) + '♡ '.repeat(Math.max(0, r.lives - snap.lives));
    field.querySelector('.mg-combo').innerHTML = snap.combo ? `<b>×${snap.mult.toFixed(1)}</b><small>${t('mg.comboCount', { n: snap.combo })}</small>` : `<small>${t('mg.comboWait')}</small>`;
    field.querySelector('.mg-items b').textContent = snap.items;
    const left = r.kind === 'chop' ? snap.bar : Math.max(0, 1 - Math.max(0, run.t) / r.ms);
    field.querySelector('.mg-time b').style.width = `${left * 100}%`;
    field.querySelector('.mg-clock').textContent = r.kind === 'chop' ? `${snap.cut} / ${r.segs.length}` : `${Math.ceil(Math.max(0, r.ms - Math.max(0, run.t)) / 1000)}s`;
    field.classList.toggle('mg-urgent', left < 0.2);
    const ready = field.querySelector('.mg-ready');
    ready.hidden = run.t >= 0;
    if (run.t < 0) ready.querySelector('b').textContent = Math.ceil(-run.t / 800);
    if (r.kind === 'tap') mgDrawTap(field, run, snap, prev);
    if (r.kind === 'pluck') mgDrawPluck(field, run, snap, prev);
    if (r.kind === 'chop') mgDrawChop(field, run, snap, prev);
}
function mgDrawTap(field, run, snap, prev) {
    const r = run.round, cells = field.querySelectorAll('.mg-cell'), live = new Map();
    r.spawns.forEach((s, i) => { if (!snap.spawns[i].done && s.at <= run.t && run.t < s.at + s.life) live.set(s.cell, i); });
    cells.forEach((c, k) => {
        const i = live.get(k), key = i == null ? '' : String(i);
        if (c.dataset.on !== key) {
            c.dataset.on = key;
            const s = i == null ? null : r.spawns[i];
            c.className = `mg-cell${s ? ` on ${s.kind}` : ''}`;
            c.innerHTML = s ? `<span class="mg-vein">${MG_SPRITES[s.kind === 'bad' ? 'hazard' : s.kind === 'rare' ? 'rare' : 'ore']}</span><span class="mg-target-tag">${t(`mg.target.${s.kind}`)}</span><i class="mg-left"></i>` : '<i class="mg-empty-mark"></i>';
            c.setAttribute('aria-label', s ? t(`mg.target.${s.kind}`) : t('mg.empty'));
        }
        if (i != null) c.style.setProperty('--left', 1 - (run.t - r.spawns[i].at) / r.spawns[i].life);
    });
    snap.spawns.forEach((x, i) => {
        if (!x.done || x.done === prev?.spawns[i].done) return;
        if (x.done === 'broke') {
            const cell = cells[r.spawns[i].cell];
            mgPop(field, cell, 'good', `+${r.spawns[i].kind === 'rare' ? r.score.rare : 1}`);
            mgReplay(cell, 'collected');
        }
    });
}
function mgDrawPluck(field, run, snap, prev) {
    const r = run.round, stage = field.querySelector('.mg-pluck-stage'), i = mgActivePlant({ ...run, snap }), p = r.plants[i];
    const key = String(i);
    if (stage.dataset.plant !== key) {
        stage.dataset.plant = key;
        stage.className = `mg-pluck-stage${p ? ` ${p.kind}` : ' waiting'}`;
        stage.querySelector('.mg-plant-art').innerHTML = p ? MG_SPRITES[p.kind === 'bad' ? 'poison' : p.kind === 'rare' ? 'herb_rare' : 'herb'] : '';
        stage.querySelector('.mg-plant-label').textContent = p ? t(`mg.plant.${p.kind}`) : t('mg.next');
        stage.querySelector('.mg-pluck-action').disabled = !p;
        if (p) for (const [cls, left, width] of [['.mg-pull-zone', p.from, p.to - p.from], ['.mg-pull-perfect', (p.from + p.to - r.perfect) / 2, r.perfect]]) {
            const zone = stage.querySelector(cls); zone.style.left = `${left * 100}%`; zone.style.width = `${width * 100}%`;
        }
    }
    const holding = !!run.hold && run.hold.plant === i;
    const power = holding && p ? Math.min(1, (run.t - run.hold.t) / p.power) : 0;
    stage.classList.toggle('holding', holding);
    stage.classList.toggle('sweet', !!p && power >= p.from && power <= p.to);
    stage.style.setProperty('--pull', power);
    stage.querySelector('.mg-pull-needle').style.left = `${power * 100}%`;
    stage.querySelector('.mg-pull-label b').textContent = p?.kind === 'bad' ? t('mg.leave') : holding ? t(power >= p.from && power <= p.to ? 'mg.release' : 'mg.keepHolding') : t('mg.hold');
    stage.querySelector('.mg-plant-life b').style.width = `${p ? Math.max(0, 1 - (run.t - p.at) / p.life) * 100 : 0}%`;
    snap.plants.forEach((x, k) => {
        if (!x || x === prev?.plants[k]) return;
        if (x === 'got' || x === 'perfect') mgPopAt(field, 0.5, 0.43, 'good', x === 'perfect' ? t('mg.perfect') : `+${r.plants[k].kind === 'rare' ? r.score.rare : 1}`);
        if (x === 'hit') { mgPopAt(field, 0.5, 0.43, 'bad', t('mg.failed')); mgReplay(field, 'shake'); }
    });
}
function mgDrawChop(field, run, snap, prev) {
    const r = run.round, tree = field.querySelector('.mg-tree'), key = `${snap.cut}:${snap.hit.length}`;
    if (tree.dataset.k !== key) {
        tree.dataset.k = key;
        const broke = new Set(snap.hit);
        tree.innerHTML = Array.from({ length: MG_TRUNK_SHOW }, (_, k) => {
            const i = snap.cut + k, s = r.segs[i];
            if (!s) return '<div class="mg-seg gone"></div>';
            const b = broke.has(i) ? null : s.b;
            return `<div class="mg-seg${s.rare ? ' rare' : ''}">${MG_SPRITES.trunk}${s.rare ? '<i class="mg-amber-knot">✦</i>' : ''}${b ? `<i class="mg-branch ${b}">${MG_SPRITES.branch}</i>` : ''}</div>`;
        }).join('');
    }
    const jack = field.querySelector('.mg-jack');
    jack.classList.toggle('L', snap.side === 'L'); jack.classList.toggle('R', snap.side === 'R');
    if (prev && snap.cut > prev.cut) { mgReplay(jack, 'swing'); mgPopAt(field, snap.side === 'L' ? 0.6 : 0.4, 0.75, 'good', `+${r.segs[snap.cut - 1].rare ? r.score.rare : 1}`); }
    if (prev && snap.hit.length > prev.hit.length) { mgPopAt(field, snap.side === 'L' ? 0.3 : 0.7, 0.65, 'bad', '−♥'); mgReplay(field, 'shake'); }
}


/* ═══════════ 탐험 — 지도 위 지점 아이콘 → 지점 창 · 판 관전 · 결과 카드 (SCREEN_DESIGN §8-4 · 2026-11-26 R590 · ADR-1400 ~ ADR-1404) ═══════════
   2026-09-04 사용자 지시 — 마을의 마지막 칸에서 자기 탭이 됐다. 가르는 것은 **인원**이다: 자원 탭은 1인 배치, 여기는 파티.
   **표 한 장 + 편성 하나 = 끝이 있는 전투 판** [R590 · PLAN_explore_rework · INTERFACE §2-7 「탐험 판」] — 옛 시간제(대기 · 나가 있음 · 완료 · 수령 · 이야기 줄)는 걷었다.

   **세계지도 한 장 + 잠긴 챕터 구간**(ADR-0537) 위에 **지점 아이콘**이 선다(ADR-0553) — 열린 장마다 그림 속 동굴 · 폐허 · 마차 자리 · 지은 지점만.
   아이콘을 누르면 **아이콘 옆 지점 창**이 그 장의 공통 탐험권 줄 · 편성 · 이어 돌기 · 지면 멈춤 · [보내기] · 나가 있는 판 · 결과 줄을 편다 (ADR-1400).
   **판 관전**(`state.exWatch`)은 이 탭에 선다 — 동굴 = 원정 관전 화면 그대로 · 상단 의뢰 = 확대한 세계지도 위 마차 · 폐허 = 안개 덮인 폐허 지도 · 싸울 때만 전투 화면 (ADR-1401 ~ ADR-1403).
   **시계는 앱이 든다**(`exploreClock` — 앱 시계 눈금마다 판마다 `exploreAdvance` → 전투면 `exploreFight` 핸들을 박자로 민다 → 끝 박자에 `exploreFightEnd`).
   판정은 전부 `game.exploreState` · `exploreErr` 가 낸다 — 렌더러는 고르고 그리고 부르기만 한다 (ui 원칙 2) · **앞으로의 습격 · 이벤트 자리는 화면에 오지 않는다**(`RunView.marks` · D9).
   잠긴 장은 빛 바랜 막 + 자물쇠 + 한 줄(`chapterNeedText(n)` — ADR-0719)이고 아이콘이 안 선다 */
const exKey = (ch, spot) => `${ch}:${spot}`;
/** 지점 이름 · 두 줄 이야기 — 장마다 다르다(`explore_spot.csv` · ADR-0563). 표가 모든 장 × 지점을 덮는 것은 단정이 지킨다 */
const exSpotRow = (ch, spot) => D.exploreSpots?.[exKey(ch, spot)] ?? null;
const exSpotName = (ch, spot) => { const r = exSpotRow(ch, spot); return r ? L(r.name) : spot; };
/** 그 편성이 나가 있는 탐험 판(세이브 칸 — 지점 · 장 · 단 · 판 번호 `no`) · 없으면 null */
const exRunOf = no => (G && Number.isInteger(no) && no >= 1 ? G.exploreRuns?.[no - 1] ?? null : null);
/** 볼 것이 있나 — 도는 판 · 또는 보던 판의 마지막 전투(결과 띠째 남은 핸들) */
const exRunOrHeld = no => !!(exRunOf(no) || state.exBattles[no]?.held);
/** 땅 색 — 지점 아이콘 테두리 · 마차 테두리 (`EXPLORE_REGIONS[장].ring`) */
const exRing = ch => M.EXPLORE_REGIONS[ch]?.ring ?? '#888';
/** 표 이름 — 난이도 · 등급(아이템 희귀도 이름 · 색 — PLAN §2-1 「희귀도 문구 재사용」) */
const exChapter = ch => t('ex.map.chapter', { n: ch });
const exTkName = tk => exChapter(tk.chapter) + ' · ' + t('ex.tk', { diff: L(D.difficulties[tk.diff]?.name ?? { ko: tk.diff, en: tk.diff }),
    grade: `<b class="ex-grade" style="color:${rarity(tk.grade).color}">${L(M.RARITY[tk.grade] ?? { ko: tk.grade, en: tk.grade })}</b>` });
/** 판의 진행 몫(0 ~ 1) — 상단 · 폐허 = 지나온 길 · 동굴 = 지난 전투 칸 (아이콘 진행 테두리) */
const exFrac = r => (r.route ? r.route.frac : r.count.total ? r.count.done / r.count.total : 0);

const exMarkerId = s => exKey(s.offer?.hour ?? 'base', s.spot);
const exMarkerName = s => s.offer
    ? t('ex.map.special', { name: exChapter(s.chapter) + ' · ' + exSpotName(s.chapter, s.spot) })
    : t(`ex.map.${s.spot}`);
const exploreSel = S => state.exSel && S.spots.find(s => s.spot === state.exSel.spot && s.offer?.hour === state.exSel.offerHour);
const exRefreshText = (S, at) => t('ex.map.refresh', { n: Math.max(0, Math.ceil((S.nextRefreshAt - at) / 60000)) });
function exMapPosition(s) {
    const region = M.EXPLORE_REGIONS[s.chapter];
    return s.offer ? (region.specialAt ?? region.at) : region.spots[s.spot];
}

/** 지점 창 닫기 — 머리 ✕ · 지도의 빈 자리 클릭이 같이 쓴다 · **고른 것을 비운다**(아이콘을 누르면 다시 연다 · 세이브 아님 · ADR-0558 · ADR-0574 · ADR-0585) */
const exploreShut = () => { state.exSel = null; state.exArm = null; render(); };

function renderExplore(main) {
    const at = now();
    if (SYS.game.exploreRefresh(G, at)) save(at);
    const S = SYS.game.exploreState(G, at);
    // 판 관전 — 부대 칸 · 지점 창 [보기]가 연다 · 볼 것이 없어졌으면 지도로 (ADR-1401)
    if (state.exWatch && exRunOrHeld(state.exWatch)) { renderExploreWatch(main, S); return; }
    state.exWatch = null;
    exSig = exSigOf(S, now());
    const sel = exploreSel(S);
    // 박스 (ADR-0097) — 지도 칸이 남는 세로를 다 받고(.fill) 지도는 그 칸 안에서 제 비로 가장 크게 선다 · 영웅 띠는 제 높이 · 지점 창은 지도 위에 뜬다
    const page = el('div', 'page page-stack');
    // 영웅 띠 — 자원 탭과 같은 **보기 전용** 띠 [2026-10-09 · ADR-0556] · 보낼 사람은 지점 창의 편성이 정한다 (ADR-0582)
    page.appendChild(heroStrip(() => {}, { view: true }));
    const wrap = el('div', 'ex-map-wrap fill');
    const map = el('div', 'ex-map');
    const [w, h] = M.EXPLORE_WORLD_SIZE;
    map.style.backgroundImage = `url('${M.EXPLORE_WORLD_MAP}')`;
    map.style.setProperty('--ex-ar', w / h);
    // 지점 아이콘 — 열린 장 · 지은 지점만 · 그림 속 자리 그대로 (§8-4)
    for (const s of S.spots) {
        const r = M.EXPLORE_REGIONS[s.chapter];
        if (r?.spots?.[s.spot]) map.appendChild(exploreSpotBtn(S, s, r, sel));
    }
    if (S.open) map.appendChild(el('div', 'ex-refresh', exRefreshText(S, at)));
    // 잠긴 구간 막 — 장마다 **미리 구운 「빛 바랜 땅」 조각 한 장**을 제자리(`tile`)에 얹는다(`scripts/build_explore_locked.py`).
    //   실행 중에 필터 · 마스크를 안 돌린다 [2026-10-09 실측 — 지도 전체에 거는 필터 + 1536×714 마스크 여러 장은 탭을 열 때마다 큰 층을 다시 구워 늦게 켜졌다]
    const locked = Object.keys(M.EXPLORE_REGIONS).map(Number).filter(ch => !SYS.game.chapterOpen(G, ch));
    for (const ch of locked) {
        const r = M.EXPLORE_REGIONS[ch];
        if (r.tile) {
            const [tx, ty, tw, th] = r.tile;
            const veil = el('img', 'ex-veil');
            veil.src = M.exploreLocked(ch);
            veil.alt = '';
            veil.draggable = false;
            Object.assign(veil.style, { left: `${tx}%`, top: `${ty}%`, width: `${tw}%`, height: `${th}%` });
            map.appendChild(veil);
        }
        const lock = el('div', 'ex-lock', `<span class="lock-ico">${lockIcon(true)}</span><span>${chapterNeedText(ch)}</span>`);
        lock.style.left = `${r.at[0]}%`;
        lock.style.top = `${r.at[1]}%`;
        map.appendChild(lock);
    }
    // 지점 창 — 고른 아이콘 바로 옆에 뜬다 · 고른 것이 없으면 안 선다 (ADR-0558 · ADR-0585)
    if (sel && M.EXPLORE_REGIONS[sel.chapter]?.spots?.[sel.spot]) {
        map.appendChild(explorePop(S, sel));
        // 지도의 빈 자리 클릭도 닫는다 (ADR-0574) — 누른 자리 · 뗀 자리가 **둘 다** 창 · 지점 아이콘 밖이어야 한다(창 레이어와 같은 드래그 가드)
        const outside = e => !e.target.closest('.ex-pop, .ex-spot');
        let downOut = false;
        wrap.onpointerdown = e => { downOut = outside(e); };
        wrap.onclick = e => { if (downOut && outside(e)) exploreShut(); };
    }
    wrap.appendChild(map);
    page.appendChild(wrap);
    main.appendChild(page);
}

const exSpotState = (S, marker) => {
    const matches = r => r?.spot === marker.spot && (!marker.offer || marker.offer.hour === r.offer?.hour);
    return {
        tickets: marker.offer ? S.tickets.filter(tk => tk.chapter === marker.chapter) : S.tickets,
        runs: S.runs.filter(matches),
        results: S.results.filter(r => matches(r) && !r.seen),
    };
};

function exploreSpotBtn(S, s, r, sel) {
    const on = s === sel, st = exSpotState(S, s);
    const b = el('button', `ex-spot${s.offer ? ' special' : ''}${st.results.length ? ' done' : st.runs.length ? ' out' : ''}${on ? ' on' : ''}`,
        `<img src="${M.exploreIcon(s.spot)}" alt="" draggable="false" onerror="this.remove()">${s.offer ? '<i class="ex-star" aria-hidden="true">★</i>' : ''}`);
    const [x, y] = exMapPosition(s);
    b.style.left = `${x}%`;
    b.style.top = `${y}%`;
    b.style.setProperty('--ring', r.ring);
    if (st.runs.length) b.style.setProperty('--p', exFrac(st.runs[0]).toFixed(4));
    b.dataset.exspot = exMarkerId(s);
    b.title = exMarkerName(s);
    b.setAttribute('aria-label', b.title);
    b.onclick = () => {
        if (!on) { state.exSel = { spot: s.spot, offerHour: s.offer?.hour }; state.exArm = null; }   // 고르면 창이 열린다 · 닫힌 창도 아이콘으로 다시 연다
        render();
    };
    return b;
}

/**
 * 지점 창 — 고른 아이콘 바로 옆에 지도 위로 뜬다(ADR-0558). 자리 = 아이콘 오른쪽(지도 오른쪽 40% 안의 아이콘이면 왼쪽) · 위아래는 지도 안.
 * 머리(지점 · ✕) + 두 줄 이야기 + 줄 다섯 — ① 표 ② 편성 ③ 이어 돌기 · 지면 멈춤 · [보내기] ④ 나가 있는 판 ⑤ 안 본 결과 (§8-4 · ADR-1400) · **설명 글줄은 없다**(ADR-0560)
 */
function explorePop(S, sel) {
    const r = M.EXPLORE_REGIONS[sel.chapter];
    const [x, y] = exMapPosition(sel);
    const pop = el('div', 'ex-pop');
    // 가로 = 아이콘 반폭(지도 폭의 2.1% — `.ex-spot`) + 틈 · 세로는 지도 밖으로 안 나가게 위 · 가운데 · 아래로 붙인다
    if (x > 60) pop.style.right = `${(100 - x + 3.2).toFixed(1)}%`; else pop.style.left = `${(x + 3.2).toFixed(1)}%`;
    if (y < 35) pop.style.top = `${Math.max(2, y - 8).toFixed(1)}%`;
    else if (y > 65) pop.style.bottom = `${Math.max(2, 100 - y - 8).toFixed(1)}%`;
    else { pop.style.top = `${y}%`; pop.classList.add('mid'); }
    const head = el('div', 'ex-head');
    head.innerHTML = `<span class="ex-head-ico" style="--ring:${r.ring}"><img src="${M.exploreIcon(sel.spot)}" alt="" onerror="this.remove()"></span>`
        + `<b class="ex-head-name">${exMarkerName(sel)}</b>`;
    headingHelp(head.querySelector('.ex-head-name'), () => t('hint.explore'));
    // 닫기 = 창들과 같은 정사각 ×(`.modal-x`)
    const shut = el('button', 'btn modal-x', '×');
    shut.title = t('ui.close');
    shut.setAttribute('aria-label', t('ui.close'));
    shut.onclick = exploreShut;
    head.appendChild(shut);
    pop.appendChild(head);
    // 두 줄 이야기 — 그 자리의 사연(값이 아니다) · 줄은 표가 끊는다 (ADR-0563)
    const st = exSpotState(S, sel);
    const tk = st.tickets.find(item => item.key === state.exTk) ?? st.tickets[0];
    const chapter = sel.offer?.chapter ?? tk?.chapter;
    const story = chapter ? L(exSpotRow(chapter, sel.spot)?.story) : '';
    if (sel.offer) pop.appendChild(el('div', 'ex-bonus', t(`ex.map.bonus.${sel.spot}`, { mult: sel.offer.mult })));
    if (story) { const p = el('div', 'ex-story'); p.textContent = story; pop.appendChild(p); }
    const body = el('div', 'ex-body');
    pop.appendChild(body);
    if (!S.open) { body.appendChild(el('div', 'ex-note muted', lockLine(needText('explore')))); return pop; }
    exTicketRow(body, st.tickets);
    exSendRows(body, S, sel);
    for (const run of st.runs) body.appendChild(exRunRow(run));
    for (const res of st.results) body.appendChild(exResultRow(res));
    return pop;
}

/** ① 표 줄 — 상시는 모든 공통 탐험권 · 특별 지점은 그 장의 탐험권 · 칸 하나 = 표 한 종류(난이도 · 등급 · ×n) · 고른 표는 하늘색 3px 겉 테두리 · 없으면 「표 없음」 (ADR-1400) */
function exTicketRow(body, tickets) {
    if (!tickets.some(tk => tk.key === state.exTk)) state.exTk = tickets[0]?.key ?? null;   // 그 창에 없는 표를 들고 있으면 첫 표 (화면 상태)
    const row = el('div', 'ex-tix');
    row.appendChild(el('span', 'ex-lbl muted', t('ex.tickets')));
    if (!tickets.length) row.appendChild(el('span', 'ex-none muted', t('ex.noTicket')));
    for (const tk of tickets) {
        const b = el('button', `ex-tk${tk.key === state.exTk ? ' on' : ''}`, `<img class="ex-tk-img" src="${M.EXPLORE_TICKET_ICON}" alt="" draggable="false"><span>${exTkName(tk)}</span><b class="ex-tk-n">${t('ex.tkN', { n: tk.n })}</b>`);
        b.style.setProperty('--tk', rarity(tk.grade).color);
        b.dataset.extk = tk.key;
        b.onclick = () => { state.exTk = tk.key; render(); };
        row.appendChild(b);
    }
    body.appendChild(row);
}

/**
 * ② 편성 줄 + ③ 보내기 줄 — **편성 버튼**(출정 창 편성 칸과 같은 이름 · 「원정 중」 · 「탐험 중」 꼬리표 · 고른 값은 `selectPreset` 하나 · ADR-0582) + 고른 편성의 얼굴(읽기 전용) ·
 * [이어 돌기] · [지면 멈춤](이어 돌기가 켜져야 눌린다) · [보내기](못 보내면 흐리고 누르면 사유 — `exploreErr`) (ADR-1400)
 */
function exSendRows(body, S, sel) {
    const ps = SYS.game.presetState(G);
    const no = ps.activeNo;
    const pick = el('div', 'ex-squads');
    for (const p of ps.presets) {
        const b = el('button', `btn sm${p.no === no ? ' on' : ''}`, presetLabel(p.no, ps));
        b.onclick = () => { SYS.game.selectPreset(G, p.no); save(); render(); };
        pick.appendChild(b);
    }
    body.appendChild(pick);
    const party = S.squads[no - 1]?.party ?? [];
    const seats = el('div', 'ex-faces');
    for (let i = 0; i < S.partyMax; i++) {
        const h = heroById(party[i]);
        const seat = el('span', `ex-face${h ? '' : ' empty'}`, h ? heroFace(h) : '');
        if (h) seat.style.borderColor = tierColor(h);
        seats.appendChild(seat);
    }
    body.appendChild(seats);
    const foot = el('div', 'ex-foot ex-send');
    const rep = el('button', `btn sm ex-repeat${state.exRepeat ? ' on' : ''}`, t('ex.repeat'));
    rep.onclick = () => { state.exRepeat = !state.exRepeat; render(); };
    const stop = el('button', `btn sm ex-stoploss${state.exRepeat && state.exStopLoss ? ' on' : ''}`, t('ex.stopLoss'));
    stop.disabled = !state.exRepeat;
    stop.onclick = () => { state.exStopLoss = !state.exStopLoss; render(); };
    const err = state.exTk ? SYS.game.exploreErr(G, state.exTk, sel.spot, no, now(), sel.offer?.hour) : 'noTicket';
    // 못 보내면 흐리지만 눌리면 사유를 말한다(흐린 버튼 규약)
    const go = el('button', `btn primary ex-go${err ? ' dim' : ''}`, t('ex.go'));
    go.onclick = () => {
        if (!state.exTk) { flash('ex.err.noTicket'); return; }
        const r = SYS.game.exploreSend(G, state.exTk, sel.spot, no, now(), { offerHour: sel.offer?.hour, repeat: state.exRepeat, stopOnLoss: state.exRepeat && state.exStopLoss });
        if (!r.ok) { flashErr('ex', r.err, 'explore'); return; }
        flash('ex.sent', { spot: exSpotName(exRunOf(no).chapter, sel.spot) });
        save();
        exploreClock(now());            // 첫 단계가 전투(동굴)면 핸들을 곧바로 연다 — 관전이 첫 라운드부터 선다
        state.exWatch = no;             // 보낸 판의 관전으로 — 원정 [보내기]가 관전으로 가는 것과 같다 (ADR-1401)
        render();
    };
    foot.append(rep, stop, go);
    body.appendChild(foot);
}

/** 얼굴 줄 — 나가 있는 판 · 결과 카드 · 정보 카드가 같이 쓴다 · `sm` 이면 작은 얼굴 */
const exploreFaces = (uids, sm = false) => el('div', `ex-faces${sm ? ' sm' : ''}`, uids.map(heroById).filter(Boolean)
    .map(h => `<span class="ex-face" style="border-color:${tierColor(h)}">${heroFace(h)}</span>`).join(''));

/** ④ 나가 있는 판 한 줄 — 편성 · 얼굴 · 표 · n / 전체 · 남은 시간 · [보기] · [부르기](확인 창 · 모은 것 · 표를 잃는다) (ADR-1400) */
function exRunRow(run) {
    const row = el('div', 'ex-run');
    row.appendChild(el('b', 'ex-run-no', t('exp.seg.party', { n: M.roman(run.no) })));
    row.appendChild(exploreFaces(run.party, true));
    const mid = el('div', 'ex-run-mid');
    mid.appendChild(el('span', 'ex-sub', `${exTkName(run)} · ${t('ex.step', { n: run.count.done, total: run.count.total })}`));
    const left = el('span', 'ex-sub muted', t('ex.left', { t: fmtDuration(run.remainMs) }));
    left.dataset.exleft = run.no;
    mid.appendChild(left);
    row.appendChild(mid);
    const watch = el('button', 'btn sm ex-watch', t('ex.watch'));
    watch.onclick = () => watchExplore(run.no);
    const recall = el('button', 'btn sm ex-recall', t('ex.recall'));
    recall.onclick = () => exRecallOpen(run.no);
    row.append(watch, recall);
    return row;
}

/** ⑤ 안 본 결과 한 줄 — 편성 · 판정 · [결과 보기] (ADR-1404) */
function exResultRow(res) {
    const row = el('div', 'ex-run ex-res');
    row.appendChild(el('b', 'ex-run-no', t('exp.seg.party', { n: M.roman(res.preset) })));
    row.appendChild(el('span', `exr-verdict ${res.outcome}`, t(`ex.res.${res.outcome}`)));
    row.appendChild(el('span', 'ex-sub muted', exTkName(res)));
    const open = el('button', 'btn sm primary ex-res-open', t('ex.res.open'));
    open.onclick = () => exResultOpen(res.preset);
    row.appendChild(open);
    return row;
}

/* ─── 탐험 판 시계 [R590 · SCREEN_DESIGN §8-4 · ADR-1401] ───
   판이 있는 편성마다 앱 시계 눈금에 `exploreAdvance` → 전투 단계면 `exploreFight` 로 엔진 핸들을 열어(`state.exBattles[편성]`) 원정 부대처럼 박자로 민다(`stepRun`)
   → 박자가 끝난 순간 `exploreFightEnd` → 다시 `exploreAdvance`. 보는 판이 재생기에 떠 있으면 재생기가 그 판의 시계다(끝 박자는 재생기의 `onDone` 이 적는다).
   핸들은 세이브에 안 든다 — 다시 켜면 `exploreFinish` 가 하던 판을 끝까지 계산한다(`continueGame` · `closeFrozenRun`) */
const EX_ALERT_MS = 1200;   // 습격 번쩍임 · 이벤트 표지가 드러난 채 서 있는 시간 — **연출 길이**(게임 수치가 아니다 · 그동안에도 전투는 시계가 민다 · ADR-1402 · ADR-1403)
const EX_BACK_MS = 2500;    // 상단 · 폐허 전투를 이긴 뒤 결과 띠를 두고 지도로 돌아가기까지 — 연출 길이

/** 탐험 관전의 재생기 · 지도 눈금을 걷는다 — 재생 위치는 그 판의 핸들이 받는다(다음 mount 가 이어 재생 · ADR-1401) */
function stopExploreWatch() {
    if (!stopExplore) return;
    const pos = stopExplore();
    stopExplore = null;
    if (exMount && pos) exMount.resume = pos;
    exMount = null;
    exPaint = null;
}

function exploreClock(at) {
    if (!G || state.screen !== 'game') return;
    const runs = G.exploreRuns ?? [];
    // 걷힌 판의 핸들은 놓는다 — 부름 · 원정 출발이 판을 걷었다 · 이어 돌기가 새 판을 열었다. **보던 판의 마지막 전투만** 결과 띠째 남는다(관전을 떠나면 놓는다)
    for (const k of Object.keys(state.exBattles)) {
        const no = Number(k), XH = state.exBattles[k], x = runs[no - 1];
        if (x && x.no === XH.run.explore.runNo) continue;
        if (!x && XH.held && state.exWatch === no && state.tab === 'explore') continue;
        delete state.exBattles[k];
    }
    for (let i = 0; i < runs.length; i++) if (runs[i]) exTick(i + 1, at);
}

/** 한 판을 이 시각까지 민다 — 이동 · 이벤트는 로직이 넘기고 전투에서 선다 · 한 눈금에 전투 여럿을 넘을 수 있다(숨긴 탭) */
function exTick(no, at) {
    const ended = [];
    for (let guard = 0; guard < 64; guard++) {
        const adv = SYS.game.exploreAdvance(G, no, at);
        ended.push(...adv.ended);
        if (adv.phase !== 'fight') break;
        const x = exRunOf(no);
        if (!x) break;
        const fkey = `${x.no}:${adv.step}`;
        let XH = state.exBattles[no];
        if (XH?.fkey !== fkey) {
            if (!adv.ready) break;                    // 칸 사이 숨 — 다음 전투의 시각 전
            const r = SYS.game.exploreFight(G, no, adv.at, at);
            if (!r.ok) { if (r.ended) ended.push(r.ended); if (r.err === 'noParty') continue; break; }
            const prev = XH?.resume;                  // 배속 · 판은 그 편성의 앞 전투를 잇는다(원정의 다음 런과 같다)
            XH = state.exBattles[no] = { run: r.run, result: r.run.result, stageId: r.run.stageId, form: formSnapshot(r.run), fkey, spot: x.spot,
                resume: { t: 0, speed: prev?.speed ?? 1, running: true, tab: prev?.tab ?? 'log', logf: prev?.logf, dmgf: prev?.dmgf, wall: adv.at },
                alertUntil: x.spot === 'cave' ? 0 : at + EX_ALERT_MS };
        }
        if (XH.run.committed) break;
        // 보는 판이 재생기에 떠 있으면 재생기가 시계다 — 박자 끝(`onDone`)이 넣는다. 아니면 앱 시계가 박자로 민다
        if (exMount === XH && stopExplore) break;
        if (!exPaceFight(XH, at)) break;
        const fe = exCommitFight(no, XH);
        if (fe?.ended) ended.push(fe.ended);
        if (!fe?.ok) break;
    }
    if (ended.length) exAfterEnded(no, ended);
}

/** 안 보는 탐험 전투를 박자로 민다 — 원정 `tickBattle` 과 같은 걸음(세움 포함 · ADR-0654) · 끝 박자에 닿았으면 true(`endedAt` = 그 실제 시각) */
function exPaceFight(XH, at) {
    const r = XH.resume ?? { t: 0, speed: 1, running: true, tab: 'log' };
    if (r.running === false) { XH.resume = { ...r, wall: at }; return false; }   // 유저가 세워 둔 판 — 세워 둔 동안에도 박자는 민다
    const p = paceOfRun(XH);
    if (!p.done) {
        const left = paceStep(p, XH.result.timeline, Math.max(0, at - (r.wall ?? at)), paceOf(r.speed ?? 1), s => { if (!XH.run.done) SYS.game.stepRun(G, XH.run, s); });
        XH.resume = { ...r, t: p.t, wall: at, auto: false };
        if (!p.done) return false;
        XH.endedAt ??= at - left;
    }
    XH.endedAt ??= at;
    return true;
}

/** 끝난 전투를 판에 넣는다(`exploreFightEnd` — 한 핸들은 한 번) · 그 전투로 판이 끝났으면 핸들에 `held`(보던 관전은 결과 띠째 남는다) */
function exCommitFight(no, XH) {
    if (XH.run.committed) return null;
    const fe = SYS.game.exploreFightEnd(G, XH.run, XH.endedAt, now());
    if (!fe.ok) return fe;
    save();
    XH.backAt = now() + EX_BACK_MS;
    if (fe.ended) XH.held = true;
    return fe;
}

/** 끝난 판 — 저장 · 오른쪽 아래 알림 · 보던 판이면 결과 카드(결과 띠가 서 있으면 띠의 [결과 보기]가 연다) · 탭을 다시 그린다 (ADR-1404) */
function exAfterEnded(no, ended) {
    save();
    exEndedFlash(ended);
    const held = state.exBattles[no]?.held && exMount === state.exBattles[no];
    if (state.exWatch === no && state.tab === 'explore' && !exRunOf(no) && !held) { state.exWatch = null; exResultOpen(no, false); }
    if (state.tab === 'explore' && !held) clockRender = true;
    // 결과 띠째 남은 관전 — 재생기는 그대로 두고 상단바 부대 칸만 갈아 끼운다(그 편성은 이제 대기 · 원정 `onOver` 와 같은 길)
    else if (held && !document.hidden) $('.tab-seg')?.replaceChildren(expNavBox());
}
/** 끝난 판마다 오른쪽 아래 알림 — 완수 · 실패 · 부름은 유저가 누른 일이라 안 띄운다 (ADR-0692 · ADR-1404) */
function exEndedFlash(list) {
    for (const r of list ?? []) if (r && r.outcome !== 'recalled') flash(`ex.end.${r.outcome}`, { spot: exSpotName(r.chapter, r.spot) });
}

/** 그 판을 본다 — 부대 칸 · 지점 창 [보기] (ADR-1401) · 그 편성이 고른 편성이 된다(부대 칸 규칙 · ADR-1026) */
function watchExplore(no) {
    SYS.game.selectPreset(G, no); save();
    if (state.tab !== 'explore') { state.tab = 'explore'; clearBagSel(); }
    state.exWatch = no; state.exSel = null; state.modal = null;
    render();
}

/* ─── 탐험 판 관전 [§8-4 · ADR-1401 ~ ADR-1403] ─── */
/**
 * 보는 판의 화면 — `fight`(전투 화면) · `alert`(지도 + 습격 번쩍임 · 이벤트 표지) · `map`(상단 · 폐허 지도) · `wait`(동굴 — 전투 핸들이 아직 없다)
 *   동굴은 전투 칸 사이에도 끝난 전투가 결과 띠째 선다(다음 칸을 센다) · 상단 · 폐허는 이긴 뒤 `EX_BACK_MS` 동안 결과 띠 → 지도
 */
function exWatchMode(no, v, XH, at) {
    if (!v) return XH?.held ? 'fight' : 'gone';
    // 기다림 — 다시 켰을 때 결과를 계산해 두고 끝 시각을 기다리는 판(11-26 「끝 시각 유지」) · 동굴 = 기다림 판 · 상단 · 폐허 = 지도(표지가 시간에 따라 끝까지 간다)
    if (v.phase === 'wait') return v.spot === 'cave' ? 'wait' : 'map';
    if (XH && XH.run.explore.runNo === v.runNo) {
        if (!XH.run.committed && XH.fkey === `${v.runNo}:${v.step}`) return v.spot !== 'cave' && at < XH.alertUntil ? 'alert' : 'fight';
        if (XH.run.committed) return v.spot === 'cave' || at < XH.backAt ? 'fight' : 'map';
    }
    return v.spot === 'cave' ? 'wait' : 'map';
}
/** 그리기를 다시 해야 하나 — 탐험 시계가 눈금마다 견준다(같으면 글자 · 자리만 갈아 끼운다) */
let exSig = '';
/** 관전 지도의 눈금 — 마차 · 표지 자리 · 지나온 길 · 안개 · 정보 카드 글자만 (`exploreTick`) */
let exPaint = null;
function exSigOf(S, at) {
    if (state.exWatch && state.tab === 'explore') {
        const no = state.exWatch, v = S.runs.find(r => r.no === no) ?? null, XH = state.exBattles[no] ?? null;
        const mode = exWatchMode(no, v, XH, at);
        return `w:${no}:${mode}:${XH?.fkey ?? ''}:${mode === 'fight' ? '' : `${v?.runNo}:${v?.step}:${(v?.marks ?? []).map(m => `${m.kind}${m.current ? '*' : ''}${m.won ? '+' : ''}`).join(',')}`}`;
    }
    return `m:${S.nextRefreshAt}:${S.spots.map(exMarkerId).join(',')}|${S.runs.map(r => `${r.no}.${r.runNo}.${r.spot}.${r.chapter}.${r.count.done}`).join(',')}|${S.results.map(r => (r && !r.seen ? `${r.preset}.${r.no}` : '')).join(',')}|${S.tickets.map(tk => `${tk.key}.${tk.n}`).join(',')}|${S.used}`;
}

function renderExploreWatch(main, S) {
    const no = state.exWatch, at = now();
    const v = S.runs.find(r => r.no === no) ?? null, XH = state.exBattles[no] ?? null;
    const mode = exWatchMode(no, v, XH, at);
    exSig = exSigOf(S, at);
    if (mode === 'fight') { renderExploreFight(main, no, XH, v); return; }
    const page = el('div', 'page page-stack ex-watch');
    // 영웅 띠 — 탐험 탭과 같은 보기 전용 띠(ADR-0556) · 지도가 그 아래 남는 세로를 받는다(전투 화면은 원정 관전처럼 띠가 없다)
    page.appendChild(heroStrip(() => {}, { view: true }));
    const wrap = el('div', 'ex-map-wrap exw-wrap fill');
    page.appendChild(wrap);
    main.appendChild(page);
    if (v.spot === 'cave') exWaitPanel(wrap, v);
    else exWatchMap(wrap, v, mode, XH);
}

/** 판 관전 머리의 이름 — 동굴 = 지점 — 칸(정예 · ??? 꼬리) · 습격 = 「습격 n / 전체」 · 폐허 = 이벤트 이름 · 핸들에 한 번 적어 둔다(판이 끝난 뒤의 결과 띠도 같은 이름) */
function exFightTitle(XH, v) {
    if (XH.title) return XH.title;
    const run = XH.run, f = run.explore.fight, x = exRunOf(run.explore.preset);
    const spot = exSpotName(x?.chapter ?? v?.chapter, XH.spot);
    let title;
    if (f === 'raid') title = t('ex.w.raidN', { n: (v?.count.done ?? 0) + 1, total: v?.count.total ?? 1 });
    else if (XH.spot === 'ruins') title = `${spot} — ${t(`ex.w.ev.${f}`)}`;
    else {
        const st = D.stages[run.stageId];
        const cell = st ? L(stageName(st)) : '';
        title = t('ex.w.cell', { spot, cell: f === 'elite' ? `${cell} · ${t('ex.w.elite')}` : v?.fight?.unknown ? `${cell} · ${t('ex.w.unknown')}` : cell });
    }
    return (XH.title = title);
}

/**
 * 탐험 전투 화면 — **원정 관전 화면 그대로**(§4-2 · 아레나 상하 대치 · 컨트롤 · 아래 보관 칸) · 라벨만 탐험 (ADR-1401).
 * [철수] 자리 = [부르기](확인 창) · 결과 띠 = 동굴은 다음 칸까지 센다(건너뛰기 없음) · 상단 · 폐허는 [지도로] · 판이 끝났으면 [결과 보기]
 */
function renderExploreFight(main, no, XH, v) {
    const run = XH.run, f = run.explore.fight;
    const page = el('div', 'bt-page page ex-fight');
    main.appendChild(page);
    // 라운드 트랙 — 동굴 칸이면 그 칸의 세트 · 덧붙은 정예 · 습격 · 폐허 전투는 한 라운드(그 종류)
    const roundRows = f === 'stage' ? undefined : [{ round_num: 1, round_type: f === 'rare' ? 'boss' : f === 'raid' || f === 'elite' ? 'elite' : 'normal' }];
    // 배경 — 폐허 전투 = 폐허 지도 · 습격 = 그 장 첫 장소 그림 · 동굴 = 그 칸 그림(기본)
    const raidBg = () => { const p = D.places.find(pl => pl.chapter === (exRunOf(no)?.chapter ?? v?.chapter)); return p ? stageBgOf(p.cells[0].stage_id) : null; };
    const background = XH.spot === 'ruins' ? M.EXPLORE_RUINS_MAP : run.stageId == null ? raidBg() : undefined;
    const over = () => { const x = exRunOf(no); return !x || x.no !== run.explore.runNo; };
    const foes = run.enemies ?? [];
    const foeOf = uid => foes.find(p => p.uid === uid) ?? null;
    const foeItems = Object.fromEntries(foes.flatMap(p => (p.gear ?? []).map(it => [it.uid, it])));
    const stop = mountBattle(page, {
        result: XH.result, stageId: run.stageId, heroes: G.heroes, resume: XH.resume,
        title: exFightTitle(XH, v), roundRows, ...(background ? { background } : {}),
        potionLocks: potionLocksOpt(),
        // 헬 디버프 칸 — 함정은 바퀴의 마지막 단 디버프를 입는다(`rules.curseDiff`) · 그 밖은 그 판의 단
        difficulty: /* @include hell */ run.rules?.curseDiff ?? /* @end */ run.difficulty,
        // 스테이지 띠 — 동굴 칸 전투의 처음에만 한 번(원정과 같다 · ADR-0663)
        intro: XH.introShown || f !== 'stage' ? null : { diff: introDiff(run.difficulty) },
        buffsOf: () => SYS.game.runBuffs(G, XH.run),
        // 습격의 적 영웅 — 세이브 밖 개체(`run.enemies` · `snapshotTeam` 모양)라 능력치 · 장비는 그 팀에서 읽는다(결투 관전과 같다)
        combatOf: h => foeOf(h.uid)?.combat ?? SYS.game.runCombat(G, XH.run, h),
        itemOf: uid => itemOf(uid) ?? foeItems[uid] ?? null,
        itemTipOf: (h, it) => (foeOf(h.uid) ? tipCard(it, t('tip.equipped'), [], foeOf(h.uid).combat, { level: h.level }) : equippedItemTipCard(h, it)),
        monsterItemTipOf: (item, ctx, level) => tipCard(item, t('tip.equipped'), [], ctx, { level }),
        pickedUid: state.heroUid, onPickHero: uid => { state.heroUid = uid; render(); },
        lvUnseen, onLvSeen: lvSee,
        form: XH.form,
        layout: state.btLayout, onLayout: v2 => { state.btLayout = v2; },
        now, frozenMs: FROZEN_GAP_MS,
        onTime: tNow => { if (!XH.run.done) SYS.game.stepRun(G, XH.run, tNow); },
        // 박자 — 핸들의 것을 빌린다(앱 시계와 한 벌 · ADR-0654) · 끝 박자에 곧바로 판에 넣는다 — 결과 띠(다음 칸 · 버튼 이름)가 넣은 뒤의 판을 읽는다
        pace: paceOfRun(XH), onDone: at => { XH.endedAt ??= at; const fe = exCommitFight(no, XH); if (fe?.ended) exAfterEnded(no, [fe.ended]); },
        // 다음 전투 — 동굴만 센다(칸 사이 숨 · `repeat_restart_sec` 은 로직이 다음 단계의 시각에 넣었다) · 건너뛰기는 없다(시각을 당기는 길이 없다)
        upNext: () => {
            if (XH.spot !== 'cave' || over()) return null;
            const nv = SYS.game.exploreState(G, now()).runs.find(r => r.no === no);
            return nv?.phase === 'fight' && nv.fight && nv.stepAt > now() ? { stageId: nv.fight.stageId, difficulty: nv.diff, at: nv.stepAt } : null;
        },
        noSkip: true,
        // 결과 띠의 버튼 — 판이 끝났으면 [결과 보기] · 동굴은 [탐험 지도](관전을 떠난다) · 상단 · 폐허는 [지도로]
        get resultLabel() { return over() ? 'ex.res.open' : XH.spot === 'cave' ? 'ex.w.back' : 'ex.w.toMap'; },
        returnLabel: 'ex.recall',
        onRetreat: () => { if (over()) render(); else exRecallOpen(no); },
        onEnd: auto => {
            if (auto) { exTick(no, now()); render(); return; }   // 다음 칸까지 다 셌다 — 시계가 아직 안 열었으면 여기서 연다
            if (over()) { state.exWatch = null; exResultOpen(no); return; }
            if (XH.spot === 'cave') { state.exWatch = null; render(); return; }
            XH.backAt = 0; render();
        },
    });
    // 세우는 도중에 판이 갈렸다(결과 띠가 다 센 전투를 되살리면 그 안에서 다시 그린다) — 옛 재생기만 걷는다 (원정 관전과 같다 · #91)
    if (!page.isConnected) { stop(); return; }
    stopExplore = stop;
    exMount = XH;
    XH.introShown = true;
    // 아레나 아래 가방 — 판 중에도 장비를 바꾼다(다음 라운드부터 · §8-4) · 보는 편성의 인벤토리로 연다 (원정 관전과 같은 규칙 · ADR-0521)
    if (no !== invWatchPrev) state.invNo = no;
    state.invWatch = no;
    battleBag = itemsPanel(bagHero());
    page.appendChild(battleBag);
}

/** 길 — 그림 좌표 목록의 누적 길이 · 몫 `f` 자리 · 처음부터 그 자리까지의 점 목록 (마차 · 표지 · 지나온 길 · 안개 — 그리기 기하일 뿐 판정이 아니다) */
function exRouteGeo(route) {
    const cum = [0];
    for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]));
    return { route, cum, len: cum.at(-1) || 1 };
}
function exRouteAt(g, f) {
    const d = Math.max(0, Math.min(1, f)) * g.len;
    let i = 1;
    while (i < g.cum.length - 1 && g.cum[i] < d) i++;
    const a = g.route[i - 1], b = g.route[i] ?? a, k = (d - g.cum[i - 1]) / ((g.cum[i] - g.cum[i - 1]) || 1);
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, i };
}
const exRouteTo = (g, f) => { const p = exRouteAt(g, f); return [...g.route.slice(0, p.i).map(q => q.join(',')), `${p.x.toFixed(1)},${p.y.toFixed(1)}`].join(' '); };
/** 상단 의뢰의 길 — 그 장의 길(`EXPLORE_CARAVAN_ROUTES`) · 없는 장(6 · 7 — 기획 제외)은 마차 자리 → 구간 가운데 직선 */
function exCaravanRoute(ch) {
    if (M.EXPLORE_CARAVAN_ROUTES[ch]?.length > 1) return M.EXPLORE_CARAVAN_ROUTES[ch];
    const [W, H] = M.EXPLORE_WORLD_SIZE, r = M.EXPLORE_REGIONS[ch];
    const px = p => [p[0] / 100 * W, p[1] / 100 * H];
    return r ? [px(r.spots.caravan), px(r.at)] : [[0, 0], [W, H]];
}
/** 칼 · 체크 · 깃발 — 표지 모양(목업 그대로 · 글자가 아니라 그림이다) */
const EXW_SWORD = '<svg class="exw-sw" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4L14 14M11 17L17 11M15.5 15.5L19 19M20 4L10 14M7 11L13 17M8.5 15.5L5 19"/></svg>';
const EXW_CHECK = '<svg class="exw-chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4 4 10-10"/></svg>';
const EXW_FLAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 4h11l-3 4 3 4H6"/></svg>';

/**
 * 상단 의뢰 · 폐허 지도 (ADR-1402 · ADR-1403) — 그림 한 장을 판(`.exw-layer`)으로 깔고 보는 창에 맞춘다(상단 = 길을 둘러싼 2배 확대 · 폐허 = 전체).
 * 길 · 표지 · 마차는 판 위 그림 좌표(%)에 선다 — 판과 같이 줄고 는다. 정보 카드 · 뒤로 버튼 · 번쩍임은 보는 창에 붙는다.
 * 움직임(마차 · 표지 자리 · 지나온 길 · 안개 · 남은 시간)은 탐험 시계가 `exPaint` 로 갈아 끼운다 — 다시 그리는 것은 판의 모양이 바뀔 때뿐
 */
function exWatchMap(wrap, v, mode, XH) {
    const caravan = v.spot === 'caravan';
    const [W, H] = caravan ? M.EXPLORE_WORLD_SIZE : M.EXPLORE_RUINS_SIZE;
    const geo = exRouteGeo(caravan ? exCaravanRoute(v.chapter) : M.EXPLORE_RUINS_ROUTE);
    let vw = W, vh = H, ox = 0, oy = 0;
    if (caravan) {   // 그 장 구간 — 길을 가운데 두고 2배로 (목업 `viewTarget`)
        vw = W / 2; vh = H / 2;
        const xs = geo.route.map(p => p[0]), ys = geo.route.map(p => p[1]);
        ox = Math.max(0, Math.min(W - vw, (Math.min(...xs) + Math.max(...xs)) / 2 - vw / 2));
        oy = Math.max(0, Math.min(H - vh, (Math.min(...ys) + Math.max(...ys)) / 2 - vh / 2));
    }
    const map = el('div', `ex-map exw-map exw-${v.spot}${mode === 'alert' ? ' alert' : ''}`);
    map.style.setProperty('--ex-ar', vw / vh);
    map.style.setProperty('--ring', exRing(v.chapter));
    const layer = el('div', 'exw-layer');
    layer.style.cssText = `width:${(W / vw * 100).toFixed(3)}%;height:${(H / vh * 100).toFixed(3)}%;left:${(-ox / vw * 100).toFixed(3)}%;top:${(-oy / vh * 100).toFixed(3)}%;`
        + `background-image:url('${caravan ? M.EXPLORE_WORLD_MAP : M.EXPLORE_RUINS_MAP}')`;
    const pts = geo.route.map(p => p.join(',')).join(' ');
    layer.innerHTML = caravan
        ? `<svg class="exw-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline class="exw-route" points="${pts}"/><polyline class="exw-done" points=""/></svg>`
        // 안개 — 어두운 판에 지나간 길(굵은 선)과 표지 둘레(원)를 흐리게 뚫는다 (ADR-1403)
        : `<svg class="exw-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs>`
            + `<filter id="exw-blur" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="22"/></filter>`
            + `<mask id="exw-fogm" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>`
            + `<g filter="url(#exw-blur)"><polyline class="exw-clear" points="" fill="none" stroke="#000" stroke-width="150" stroke-linecap="round" stroke-linejoin="round"/>`
            + `<circle class="exw-clear-at" r="125" fill="#000"/></g></mask></defs>`
            + `<rect class="exw-fog" width="${W}" height="${H}" mask="url(#exw-fogm)"/></svg>`;
    const place = (node, f) => { const p = exRouteAt(geo, f); node.style.left = `${(p.x / W * 100).toFixed(3)}%`; node.style.top = `${(p.y / H * 100).toFixed(3)}%`; return p; };
    // 지난 · 지금 단계의 표지 — 앞으로의 자리는 로직이 안 준다(D9)
    for (const m of v.marks) {
        if (caravan && m.kind !== 'raid') continue;
        const art = M.EXPLORE_MARK_ART[m.kind];
        const won = m.won === true && m.kind !== 'item' && m.kind !== 'empty';
        const node = el('div', `exw-mark k-${m.kind}${m.current ? ' now' : ''}${won ? ' won' : ''}`,
            caravan ? `${EXW_SWORD}${EXW_CHECK}` : `${art ? `<img src="${art}" alt="" draggable="false" onerror="this.remove()">` : '<i class="exw-empty"></i>'}${won ? EXW_CHECK : ''}`);
        node.title = caravan ? t('ex.w.raids') : t(`ex.w.ev.${m.kind}`);
        place(node, m.frac);
        layer.appendChild(node);
    }
    if (caravan) { const goal = el('div', 'exw-goal', EXW_FLAG); place(goal, 1); layer.appendChild(goal); }
    // 표지 — 상단 = 마차 아이콘(땅 색 테두리) · 폐허 = 리더 초상
    const lead = heroById(v.party[0]);
    const token = el('div', `exw-token${caravan ? ' wagon' : ''}`, caravan
        ? `<span class="exw-f"><img src="${M.exploreIcon('caravan')}" alt="" draggable="false"></span>` : lead ? heroFace(lead) : '');
    layer.appendChild(token);
    let bubble = null;
    if (mode === 'alert' && caravan) { bubble = el('div', 'exw-bubble', t('ex.w.ambush')); layer.appendChild(bubble); }
    map.appendChild(layer);
    if (mode === 'alert' && caravan) map.appendChild(el('div', 'exw-flash'));
    // 뒤로 — 탐험 지도(관전을 떠난다)
    const back = el('button', 'btn sm exw-back', `${backIcon}<span>${t('ex.w.back')}</span>`);
    back.onclick = () => { state.exWatch = null; render(); };
    map.appendChild(back);
    const card = exInfoCard(v);
    map.appendChild(card);
    wrap.appendChild(map);
    // 눈금 — 마차 · 표지 자리 · 지나온 길 · 안개 · 정보 카드 글자 (탐험 시계가 부른다)
    const done = layer.querySelector('.exw-done'), clear = layer.querySelector('.exw-clear'), clearAt = layer.querySelector('.exw-clear-at');
    const paint = nv => {
        const f = nv.route?.frac ?? 0;
        const p = place(token, f), ahead = exRouteAt(geo, Math.min(1, f + 0.01));
        token.classList.toggle('moving', nv.phase === 'move' || nv.phase === 'wait');   // 기다림도 길을 간다(가상 시각 · 11-26)
        token.classList.toggle('flip', caravan && ahead.x - p.x > 0.3);
        token.classList.toggle('shake', mode === 'alert');
        if (bubble) place(bubble, f);
        if (done) done.setAttribute('points', exRouteTo(geo, f));
        if (clear) { clear.setAttribute('points', exRouteTo(geo, f)); clearAt.setAttribute('cx', p.x.toFixed(1)); clearAt.setAttribute('cy', p.y.toFixed(1)); }
        exInfoPaint(card, nv);
    };
    paint(v);
    stopExplore = () => null;
    exMount = null;
    exPaint = S2 => { const nv = S2.runs.find(r => r.no === v.no); if (nv && nv.runNo === v.runNo) paint(nv); };
}

/** 정보 카드 (오른쪽 위) — 지점 · 편성 초상 · 습격 칸 / 이벤트 n / 전체 · 남은 시간 · (폐허) 모은 것 · [부르기] (ADR-1402 · ADR-1403) */
function exInfoCard(v) {
    const card = el('div', 'exw-card');
    card.innerHTML = `<div class="exw-card-h"><span class="ex-head-ico" style="--ring:${exRing(v.chapter)}"><img src="${M.exploreIcon(v.spot)}" alt="" onerror="this.remove()"></span>`
        + `<b>${exSpotName(v.chapter, v.spot)}</b></div>`
        + `<div class="exw-row"><span>${t('exp.seg.party', { n: M.roman(v.no) })}</span><span class="exw-v">${exTkName(v)}</span></div>`;
    card.appendChild(exploreFaces(v.party, true));
    const count = el('div', 'exw-row');
    if (v.spot === 'caravan') count.innerHTML = `<span>${t('ex.w.raids')}</span><span class="exw-pips">${Array.from({ length: v.count.total }, (_, i) => `<i class="exw-pip${i < v.count.done ? ' done' : ''}">${EXW_SWORD}</i>`).join('')}</span>`;
    else count.innerHTML = `<span>${t(v.spot === 'ruins' ? 'ex.w.events' : 'ex.w.fights')}</span><b class="exw-v">${t('ex.step', { n: v.count.done, total: v.count.total })}</b>`;
    card.appendChild(count);
    card.appendChild(el('div', 'exw-row', `<span>${t('ex.w.leftH')}</span><b class="exw-v" data-exw-left></b>`));
    if (v.spot === 'ruins') card.appendChild(el('div', 'exw-row exw-bank', `<span>${t('ex.w.bank')}</span><b class="exw-v" data-exw-bank></b>`));
    const recall = el('button', 'btn sm exw-recall', t('ex.recall'));
    recall.onclick = () => exRecallOpen(v.no);
    card.appendChild(recall);
    exInfoPaint(card, v);
    return card;
}
function exInfoPaint(card, v) {
    const left = card.querySelector('[data-exw-left]');
    if (left) { const s = fmtDuration(v.remainMs); if (left.textContent !== s) left.textContent = s; }
    const bank = card.querySelector('[data-exw-bank]');
    // 기다림(다시 켜서 결과를 계산해 둔 판)이면 가린다 — 판 전체 몫이 미리 보이지 않게 · 끝 시각에 결과 카드로 한 번에 (11-26 사용자 「기다리는 동안 가린다」)
    if (bank) { const s = v.phase === 'wait' ? '—' : t('ex.w.bankV', { g: v.bank.gold.toLocaleString(), i: v.bank.items, b: v.bank.books, c: v.bank.cards }); if (bank.textContent !== s) bank.textContent = s; }
}

/** 동굴 — 전투 핸들이 아직 없을 때(칸 사이 숨에 들어와 끝난 전투가 없다) · 다음 칸 그림 위에 정보 카드 + 다음 전투까지 남은 시간 ·
 *  **기다림**(다시 켰을 때 결과를 계산해 둔 판 · 11-26 「끝 시각 유지」)이면 같은 판에 판이 끝날 때까지 남은 시간 + 정보 카드의 [부르기] */
function exWaitPanel(wrap, v) {
    const map = el('div', 'ex-map exw-map exw-cave');
    const [w, h] = M.EXPLORE_WORLD_SIZE;
    map.style.setProperty('--ex-ar', w / h);
    const first = D.places.find(pl => pl.chapter === v.chapter)?.cells[0]?.stage_id;   // 기다림은 지금 칸이 없다 — 그 장 첫 장소 그림
    const bg = v.fight?.stageId != null ? stageBgOf(v.fight.stageId) : first != null ? stageBgOf(first) : null;
    if (bg) map.style.backgroundImage = arenaBgImage(bg);
    const wait = el('div', 'exw-wait', `<span data-exw-next></span>`);
    map.appendChild(wait);
    const back = el('button', 'btn sm exw-back', `${backIcon}<span>${t('ex.w.back')}</span>`);
    back.onclick = () => { state.exWatch = null; render(); };
    map.appendChild(back);
    const card = exInfoCard(v);
    map.appendChild(card);
    wrap.appendChild(map);
    const paint = nv => {
        exInfoPaint(card, nv);
        wait.firstChild.textContent = nv.phase === 'wait' ? t('ex.w.waitEnd', { t: fmtDuration(nv.remainMs) }) : t('ex.w.next', { t: fmtDuration(Math.max(0, nv.stepAt - now())) });
    };
    paint(v);
    stopExplore = () => null;
    exMount = null;
    exPaint = S2 => { const nv = S2.runs.find(r => r.no === v.no); if (nv && nv.runNo === v.runNo) paint(nv); };
}

/** 탐험 시계 (탐험 탭 · 보이는 동안) — 판의 모양이 바뀌면 다시 그리고(손이 바쁘면 다음 빈 눈금) · 아니면 진행 테두리 · 남은 시간 · 관전 지도만 갈아 끼운다 (`tavernTick` 과 같은 장치) */
function exploreTick(at) {
    if (!G || state.screen !== 'game') return;
    const S = SYS.game.exploreState(G, at);
    if (exSigOf(S, at) !== exSig) { if (handBusy()) clockRender = true; else renderClock(); return; }
    exPaint?.(S, at);
    const countdown = document.querySelector('.ex-refresh');
    if (countdown && countdown.textContent !== exRefreshText(S, at)) countdown.textContent = exRefreshText(S, at);
    for (const n of document.querySelectorAll('[data-exleft]')) {
        const r = S.runs.find(x => x.no === Number(n.dataset.exleft));
        if (r) { const s = t('ex.left', { t: fmtDuration(r.remainMs) }); if (n.textContent !== s) n.textContent = s; }
    }
    for (const n of document.querySelectorAll('.ex-spot.out[data-exspot]')) {
        const marker = S.spots.find(s => exMarkerId(s) === n.dataset.exspot);
        const r = marker && exSpotState(S, marker).runs[0];
        if (r) n.style.setProperty('--p', exFrac(r).toFixed(4));
    }
}

/* ─── [부르기] 확인 창 · 결과 카드 [§8-4 · ADR-1400 · ADR-1404] ─── */
function exRecallOpen(no) { state.exRecallNo = no; openModal('exRecall'); }
/** 부르기 확인 — 문장 하나 + [확인] · [취소](출정 확인 창과 같은 상자 · 머리 줄 없음) · 모은 것 · 표를 잃는다(D16) */
function exRecallBody() {
    const no = state.exRecallNo;
    const box = el('div', 'dismiss-box');
    box.appendChild(el('div', '', t('ex.recallAsk')));
    const actions = el('div', 'dismiss-actions');
    const ok = el('button', 'btn primary', t('ui.ok'));
    ok.onclick = () => {
        state.modal = null;
        const r = SYS.game.exploreRecall(G, no, now());
        if (r.ok) {
            // 부른 판의 결과는 로직이 본 것으로 둔다(`seen` — 지점 창 [부르기] · 원정 출발로 부르기 둘 다 · 11-26) — 화면이 따로 `exploreSeen` 을 안 부른다
            delete state.exBattles[no];
            if (state.exWatch === no) state.exWatch = null;
            flash('ex.recalled');
            save();
        }
        render();
    };
    const cancel = el('button', 'btn', t('ui.cancel'));
    cancel.onclick = closeModal;
    actions.append(ok, cancel);
    box.appendChild(actions);
    return box;
}

/** 결과 카드를 연다 — **열면 본 것**(`exploreSeen` · 할 일 점 · 종 알림이 꺼진다 · ADR-1404) · `draw` 가 거짓이면 그리기는 부른 쪽이 한다 */
function exResultOpen(no, draw = true) {
    state.exResultNo = no;
    state.modal = 'exResult';
    if (SYS.game.exploreSeen(G, no).ok) save();
    if (draw) render();
}
const exResultOf = () => G.exploreResults?.[state.exResultNo - 1] ?? null;
/** 결과 카드 머리 — 지점 아이콘 · 지점 이름 · 판정 · 표(난이도 · 등급) */
function exResultHead() {
    const r = exResultOf();
    const head = el('div', 'exr-head');
    head.innerHTML = `<span class="ex-head-ico" style="--ring:${exRing(r.chapter)}"><img src="${M.exploreIcon(r.spot)}" alt="" onerror="this.remove()"></span>`
        + `<b class="exr-name">${exSpotName(r.chapter, r.spot)}</b><span class="exr-verdict ${r.outcome}">${t(`ex.res.${r.outcome}`)}</span>`
        + `<span class="ex-sub muted">${t('exp.seg.party', { n: M.roman(r.preset) })} · ${exTkName(r)}</span>`;
    return head;
}
/** 결과 카드 속 — 이긴 판 = 받은 것(골드 · 영웅별 경험치 · 레벨업 · 장비 · 책 · 작전 카드 · 감사인사 재료 · 가입 희망) · 진 · 부른 판 = 「잃음」 한 줄 · [확인] */
function exResultBody() {
    const r = exResultOf(), g = r.got;
    const body = el('div', 'exr-body');
    if (r.outcome !== 'won') body.appendChild(el('div', 'exr-lost', t('ex.res.lostAll')));
    else {
        const xpSum = Object.values(g.xp ?? {}).reduce((a, n) => a + n, 0);
        body.appendChild(el('div', 'gain-row exr-gain', `<div><span>${t('res.gold')}</span>${g.gold.toLocaleString()}</div><div><span>${t('rep.xp')}</span>${xpSum.toLocaleString()}</div>`));
        // 영웅마다 — 초상 · 받은 경험치 · 레벨업 (리포트 기여 표의 이름 칸과 같은 말)
        const heroes = el('div', 'exr-heroes');
        for (const [uid, n] of Object.entries(g.xp ?? {})) {
            const h = heroById(uid);
            if (!h) continue;
            const lu = (g.levelUps ?? []).find(x => x.uid === uid);
            heroes.appendChild(el('div', 'exr-hero', `<span class="ex-face" style="border-color:${tierColor(h)}">${heroFace(h)}</span>`
                + `<span class="nm"><b>${L(h.name)}</b><em class="xp">${t('rep.contrib.xp', { n: n.toLocaleString() })}</em>`
                + `${lu ? `<em class="up">${t('rep.contrib.levelUp', { a: lu.from, b: lu.to })}</em>` : ''}</span>`));
        }
        body.appendChild(heroes);
        // 받은 것 격자 — 장비(그 편성 인벤토리에 든 것 · 가방 칸과 같은 그림 · 툴팁) · 책 · 작전 카드 · 감사인사 재료 (리포트 획득 격자와 같은 칸)
        const grid = el('div', 'inv-cells exr-loot');
        for (const uid of g.items ?? []) {
            const d = itemOf(uid);
            if (!d) { grid.appendChild(el('div', 'inv-cell gone')); continue; }
            const cell = el('div', 'inv-cell filled');
            cell.style.borderColor = rarity(d.rarity).color;
            cell.innerHTML = `<span class="inv-icon">${itemImg(d)}</span><span class="inv-lv">${t('ch.itemLv', { n: d.ilvl })}</span>`;
            if (d.rarity === 'unique') cell.classList.add('shine');
            bindTip(cell, d);
            grid.appendChild(cell);
        }
        for (const id of g.books ?? []) grid.appendChild(bookDropCell(id));
        for (const { card: id, grade } of g.cards ?? []) {
            const card = SYS.tactic.cardById(id);
            if (!card) continue;
            const cell = el('div', `inv-cell filled tc-drop tc-g-${grade}`, `<span class="inv-icon">${tacticImg(card)}</span><span class="inv-check book-tag">${t('rep.tactic')}</span>`);
            bindTipNode(cell, () => tacticTipCard(card, grade));
            grid.appendChild(cell);
        }
        for (const [id, n] of Object.entries(g.materials ?? {})) {
            const icon = M.materialIcon(id), kind = resKind(id);
            const cell = el('div', 'inv-cell filled mat-cell', `<span class="inv-icon res-${kind}">${icon ? `<img src="${icon}" alt="" draggable="false">` : M.RES_ART[kind] ?? ''}</span><span class="inv-lv">${n.toLocaleString()}</span>`);
            bindTipNode(cell, () => el('div', 'tip-card', `<div class="tip-name">${resName(id)}</div><div class="tip-sub">${t('ex.res.thanks')} · ${t('rep.matGot', { n: n.toLocaleString() })}</div>`));
            grid.appendChild(cell);
        }
        if (grid.children.length) {
            body.appendChild(el('div', 'exr-sub muted', t('ex.res.got')));
            body.appendChild(grid);
        }
        // 가입 희망 — 그 적의 초상 · 이름 · 직업 · 자리가 차 있으면 흐리게 「자리 없음」 (D10)
        if (g.join) {
            const j = g.join;
            const face = M.heroFace({ face: j.face, sin: j.sin, cls: j.cls, name: j.name });
            body.appendChild(el('div', `exr-join${j.full ? ' full' : ''}`, `<span class="exr-sub muted">${t('ex.res.join')}</span>`
                + `<span class="ex-face"><span class="hero-face">${face ? `<img src="${face}" alt="" onerror="this.remove()">` : ''}</span></span>`
                + `<span class="nm"><b>${L(j.name)}</b><em>${className(j.cls)}</em>${j.full ? `<em class="down">${t('ex.res.joinFull')}</em>` : ''}</span>`));
        }
    }
    const actions = el('div', 'dismiss-actions');
    const ok = el('button', 'btn primary', t('ui.ok'));
    ok.onclick = closeModal;
    actions.appendChild(ok);
    body.appendChild(actions);
    return body;
}

/* ═══════════ 선술집 탭 — 명단 · 고용 · 의뢰 게시판 (SCREEN_DESIGN §8-1) ═══════════
   2026-09-03 사용자 지시 — 마을의 첫 칸에서 자기 탭이 됐다. 09-01 「선술집을 접는 대가」(고용이 한 단계
   깊어진다)가 이 승격으로 청산됐다. 판정은 전부 game_logic 이 낸다 */
/** 다음 교체까지 남은 시간 — 시:분:초 두 자리씩 · 앱 시계가 글자만 갱신한다(`tavernTick`) */
function tavernWaitText(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const p = n => String(n).padStart(2, '0');
    return t('tv.reroll.wait', { t: `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}` });
}
/** 선술집 시계 — 교체가 열리면 다시 그려 버튼을 켠다 · 그 밖에는 남은 시간만 갱신 (`shopTick` 과 같은 장치) */
/** 출정 창 적 구성의 무덤 명패 — 남은 시간 글자만 간다 · 보스가 돌아오는 순간 다시 그린다(초상으로 돌아온다 · 경고 줄이 걷힌다) (ADR-0590).
 *  관전 카드의 명패는 결과 띠의 세기가 간다 — 여기는 적 칸(`.foe-cell.grave`)만 본다 */
function respawnTick(at) {
    for (const n of document.querySelectorAll('.foe-cell.grave [data-respawn]')) {
        const left = Number(n.dataset.respawn) - at;
        if (left <= 0) { if (handBusy()) clockRender = true; else render(); return; }
        const s = graveLeftText(left), g = n.querySelector('.grave-left');
        if (g && g.textContent !== s) g.textContent = s;
    }
}

function tavernTick(at) {
    const buySlot = document.querySelector('.tv-roster .b-roster');
    if (buySlot) buySlot.disabled = !!SYS.game.rosterState(G).err;
    // 수색 — 다음 도착까지는 안 적는다(ADR-1139). 도착은 앱 시계의 `visitSettle` 이 세우고 다시 그린다 (SCREEN_DESIGN §8-1 · ADR-0671)
    // 수색 이야기 — 다음 단계가 서는 순간 다시 그린다(줄이 하나 는다 · 「하는 중」이 「했다」로) (ADR-1125 · `visitStory.nextAt`)
    const storyAt = Number(document.querySelector('[data-visitstory]')?.dataset.visitstory);
    if (storyAt && at >= storyAt) { if (handBusy()) clockRender = true; else render(); return; }
    // 무료 시각은 리롤로만 바뀌고 리롤은 다시 그린다 — 그린 순간 받아 둔 값을 쓴다(`tavernState` 는 명단을 굴려 눈금마다 부르기엔 무겁다)
    const { freeAt, free } = state.tavernShown ?? {};
    if (freeAt == null) return;
    if ((at >= freeAt) !== free) { if (handBusy()) clockRender = true; else render(); return; }
    const txt = tavernWaitText(freeAt - at);
    for (const n of document.querySelectorAll('.tv-wait')) if (n.textContent !== txt) n.textContent = txt;
}

/* ═══ 수색 — 명단 셋째 칸(안내 · 고른 얼굴의 카드) + 오른쪽 열 2×2 (SCREEN_DESIGN §8-1 · ADR-0671 · base_expedition §2-4) ═══
   판정은 전부 `game.visitState` · `joinState` · `joinHire` · `joinDrop` 이 낸다 — 화면은 안내 · 초상 · 출처를 그리고 카드를 켜고 끌 뿐이다.
   출처(시간 · 마차)를 가리지 않고 같은 길로 고른다 — 마차에서 오는 길(탐험 마차의 승리)은 아직 없다(`?dev=join` 이 채운다) */
/** 얼굴이 스며 나오는 시간 (ms) — `.tv-join-slot.fresh` 의 애니메이션 길이와 같다 */
const JOIN_FRESH_MS = 900;
/** 이보다 먼저 와 있던 얼굴은 처음 그려도 스며 나오지 않는다 (ms) — 꺼져 있던 동안 · 탭 밖에서 온 사람. 앱 시계 눈금(1초)보다 넉넉하다 */
const JOIN_FRESH_WINDOW_MS = 5000;
/**
 * 수색 패널의 칸 — 열린 칸 `slots` 개(찬 칸 = 초상 + 출처 띠 · 빈 칸 = 슬롯 테두리) 뒤에 안 열린 칸(`locked` — 자물쇠) · 도착 순 (ADR-0671 · ADR-0976 · ADR-0978 — 제목은 패널 머리).
 * 얼굴을 누르면 셋째 칸이 그 영웅의 카드가 됐다 돌아왔다 한다(켜진 동안 `.on` · 줄 번호로 가른다).
 * **막 온 얼굴만 처음 보일 때 한 번** 스며 나온다: 처음 본 시각을 받아 두고 흐른 만큼 애니메이션을 당겨(음수 지연) 다시 그려도 되풀이하지 않는다
 */
function joinColumn(J, links = null) {
    const col = el('div', 'tv-join');
    // 칸 줄 = 수색 자리 — 줄마다 안내 칸의 그 자리 몫 오른쪽에 선다(같은 높이로 나눈 줄 · 칸은 몫의 세로 가운데 · 이름 띠 없음) (§8-1 · ADR-1222 · ADR-1238 · ~~「대기소」 띠~~ ADR-1249)
    const grid = el('div', 'tv-join-grid');
    grid.style.setProperty('--tv-rows', J.rows);
    for (let s = 0; s < J.rows; s++) {
        // 한 줄 = 그 줄에 선 영웅(도착 순) → 빈 칸(열린 칸 수까지) → 안 열린 칸(자물쇠) — 줄마다 상자 하나(`.tv-join-line`)
        const row = el('div', 'tv-join-line');
        grid.appendChild(row);
        // 순서 표지 `»` — 안내 몫과 이 줄 사이(대장간 판 사이 표지와 같은 겹갈매기) · 등록 영웅 = 주황 · 빈 자리 = 회색 · 몫이 안 보이면 없다 (§8-1 · ADR-1230 — ~~이음선~~ ADR-1229)
        if (links?.[s]) row.appendChild(el('span', `tv-join-flow${links[s] === 'empty' ? ' empty' : ''}`));
        const here = J.list.filter(j => j.seat === s);
        for (const j of here) {
            const shown = state.joinCard === j.no;
            const b = el('button', `tv-join-slot${shown ? ' on' : ''}`, `${heroFace(j.hero)}<span class="tv-join-left">${t(`tv.visit.src.${j.src}`)}</span>`);
            b.style.borderColor = tierColor(j.hero);
            b.title = L(j.hero.name);
            state.joinSeen[j.no] ??= now() - j.arrivedAt > JOIN_FRESH_WINDOW_MS ? 0 : now();
            const age = now() - state.joinSeen[j.no];
            if (age < JOIN_FRESH_MS) { b.classList.add('fresh'); b.style.animationDelay = `${-age}ms`; }
            b.onclick = () => { state.joinCard = shown ? null : j.no; state.heldCard = null; render(); };
            row.appendChild(b);
        }
        for (let i = here.length; i < J.seatCap[s]; i++) row.appendChild(el('div', 'tv-join-slot empty'));
        // 안 열린 칸 — 칸 가운데 자물쇠만 · 누르지 않는다 · 올리면 그 칸을 여는 연구소 지점 레벨 「연구소 수색 · 대기 칸 Lv.2」 (ADR-0976 · ADR-1181)
        for (const lv of J.seatLocked[s]) row.appendChild(lockTip(el('div', 'tv-join-slot locked', `<span class="lock-ico">${lockIcon(true)}</span>`),
            t('tv.join.need', { b: buildingName('resource'), line: t(LAB_VISIT.label), node: labNodeName('waiting'), n: lv })));
    }
    col.appendChild(grid);
    return col;
}
/**
 * 수색 패널 첫 칸 — **안내**(얼굴을 안 켰을 때) · 후보 카드와 같은 크기(숨긴 카드 위에 선다 — `renderTavern`)라 윗줄이 안 흔들린다.
 * 칸 = 수색 줄 등록 칸 수로 똑같이 나눈 고정 몫 — 몫마다 등록 영웅의 하는 일 · 한 일(`visitLog` · ADR-1125) 또는 빈 칸 (ADR-1139).
 * 줄이 닫혔다 = 지을 랭크 한 줄(연구소 · 선술집 영웅 고용 — 열리면 바로 돈다 · ADR-1115). 다음 도착까지는 안 적고 칸이 다 찬 것은 수색 제목 줄 끝이 든다 (ADR-1139).
 * 사양(간격 · 칸 수) · 레어 확률은 연구소 「수색」 줄이 든다(ADR-1121 · ADR-1125)
 */
function visitCell(V) {
    const c = el('div', 'ng-card tv-visit');
    // 수색 줄이 닫혔다 — 연구소가 섰으면 선술집 영웅 고용을 기다린다(2026-10-30) · 아니면 연구소
    if (!V.labOpen) { c.appendChild(el('div', 'tv-visit-state muted', lockLine(SYS.game.limitsOf(G).resourceTiers >= 1 ? needText('lab_visit') : needText('resource_tier', 1)))); return c; }
    // 등록 영웅 몫만 든다 — 다음 도착까지는 안 적고 칸이 다 찬 것은 수색 제목 줄 끝이 말한다 (ADR-1139)
    const log = visitLog(now());
    if (log) c.appendChild(log);
    return c;
}
/** 전직 중이면 지금 줄을 그 일로 바꾼다. 원정 · 탐험 중에는 수색 이야기를 그대로 든다 (2026-11-15 사용자 지시). */
function visitAwayText(h) {
    return SYS.game.heroBusy(G, h.uid) === 'advance' ? t('tv.visit.away.advance') : null;
}
/** 안내 칸 위쪽 — 수색 칸(`labState.seats` 의 kind `visit`)만큼 묶음: 「얼굴 이름 ───」 머리 + 이야기(`game.visitStory` — 지난 단계 「했다」 · 마지막 줄 「하는 중...」 ·
 *  이번 수색을 나선 뒤 지난 만큼만 위에서 아래로 쌓인다(데려오고 다시 나서면 첫 줄부터 · ADR-1203) · 전직 중이면 마지막 줄이 실제 자리) / 빈 등록 칸 = 점선 줄 「+ 연구소에서 등록」.
 *  **영웅 묶음은 누르지 않는다**(hover 도 없다 · ADR-1204) — 빈 칸만 누르면 연구소 탭 선술집 행(고른 줄 = 수색 · ADR-1456). 줄이 안 열렸으면 없다. 다음 단계 시각 중 가장 이른 것을 `data-visitstory` 에 둔다(앱 시계가 그때 다시 그린다).
 *  그 영웅이 찾은 영웅을 들고 밖에서 기다리면(`visitState.clocks[].hero`) 마지막 줄 = 「찾았다! 이름」 · **그 줄만** 누르면 그 영웅 카드(`state.heldCard` · ADR-1201 · ADR-1204) */
function visitLog(at) {
    const line = SYS.game.labState(G, at).lines.find(l => l.line === LAB_VISIT.id);
    if (!line?.open) return null;
    const clocks = SYS.game.visitState(G, at).clocks;
    const found = Object.fromEntries(clocks.filter(c => c.hero).map(c => [c.uid, c.hero]));
    const box = el('div', 'tv-visit-log');
    // 칸을 **수색 칸** 수로 똑같이 나눈다(`labState.seats` 의 kind `visit` — 의뢰 칸은 자리만이라 안 든다 · R615) — 한 몫 = 수색 자리 하나(영웅 · 빈 칸) ·
    //   높이는 이야기 줄 수와 무관하게 고정 (ADR-1139) · 몫은 **자리 순서**다 — 그 몫 오른쪽에 그 자리의 칸 줄이 선다(`clocks[].seat` · ADR-1222)
    const cap = SYS.game.labState(G, at).seats.filter(s => s.kind === 'visit').length;
    box.style.gridTemplateRows = `repeat(${Math.max(1, cap)}, minmax(0, 1fr))`;
    // 빈 칸 = 연구소 탭 · 선술집 행(고른 줄 = 수색) — 영웅은 거기서 위 띠에서 칸으로 끌어 앉힌다 (ADR-1456 — ~~수색 줄의 등록 창~~ ADR-1204)
    const go = () => { state.post = LAB_VISIT.id; openTab('resource'); };
    let soonest = Infinity;
    for (let seat = 0; seat < cap; seat++) {
        const uid = clocks.find(c => c.seat === seat)?.uid;
        const h = uid && G.heroes.find(x => x.uid === uid);
        if (!h) {   // 빈 자리 = 점선 몫 「+ 연구소에서 등록」
            const e = el('button', 'tv-visit-hero empty', `<span class="tv-visit-add">+ ${t('tv.visit.reg.add')}</span>`);
            e.onclick = go;
            box.appendChild(e);
            continue;
        }
        const S = SYS.game.visitStory(G, uid, at);
        if (S.nextAt) soonest = Math.min(soonest, S.nextAt);
        const away = visitAwayText(h);
        // 머리 = 얼굴 + 얼굴 아랫변에 맞춘 이름 + 오른쪽 가로줄 · 이야기는 얼굴 아래에서 칸 폭을 다 쓴다 (style.css `.tv-visit-hero` · ADR-1139)
        //   묶음은 누르지 않는다 — 버튼이 아니다 · hover 도 없다 (2026-11-16 사용자 · ADR-1204)
        const b = el('div', 'tv-visit-hero', `<span class="tv-visit-hero-n">${heroFace(h)}<span class="tv-visit-hero-name">${L(h.name)}</span></span>`);
        // 그 줄이 꽉 차 선술집에서 쉬면 이야기 대신 한 줄 — 전직 중이면 전직 줄 (ADR-1256)
        if (clocks.find(c => c.uid === uid)?.rest) {
            b.appendChild(el('span', `tv-visit-do now${away ? ' away' : ''}`, away ?? t('tv.visit.rest')));
            box.appendChild(b);
            continue;
        }
        // 찾은 영웅이 밖에서 기다리면 마지막 줄이 「찾았다! 이름」 — 전직 줄보다 앞선다 · 그 줄만 누르면 그 영웅 카드 (ADR-1201 · ADR-1204)
        const hit = found[uid];
        const foundEl = () => {
            const f = el('span', 'tv-visit-do now found', t('tv.visit.found', { name: `<b style="color:${tierColor(hit)}">${L(hit.name)}</b>` }));
            f.onclick = () => { state.heldCard = uid; state.joinCard = null; render(); };
            return f;
        };
        S.lines.forEach((ln, k) => {
            const last = k === S.lines.length - 1;
            if (last && hit) { b.appendChild(foundEl()); return; }
            const real = last && away;   // 지금 줄 = 전직 중이면 실제 자리
            const txt = real ? away : L(ln.done ? { ko: ln.row.done_kr, en: ln.row.done_en, zh: ln.row.done_zh } : { ko: ln.row.doing_kr, en: ln.row.doing_en, zh: ln.row.doing_zh });
            b.appendChild(el('span', `tv-visit-do${last ? ' now' : ''}${real ? ' away' : ''}`, txt));
        });
        if (hit && !S.lines.length) b.appendChild(foundEl());
        box.appendChild(b);
    }
    if (Number.isFinite(soonest)) box.dataset.visitstory = soonest;
    return box;
}
/**
 * 수색 패널 첫 칸 — **고른 얼굴의 카드**: 명단과 같은 후보 카드 + [고용](명단과 같은 값) · [돌려보내기]가 한 줄 (ADR-0624 모양 · ADR-0671 — 출처 무관).
 * 고용이 안 열렸으면 패널 본문이 잠김 베일이라 여기까지 손이 안 닿는다 (ADR-0953) · 버튼은 **그 줄에만** 걸린다(줄 번호로 집는다)
 */
function joinCardBox(J, j) {
    const card = candidateCard(j.hero, `<div class="tv-res-btns">
        <button class="btn primary sm b-take"${J.err ? ' disabled' : ''}>${t('tv.hire', { g: J.cost.toLocaleString() })}</button>
        <button class="btn sm b-drop">${t('tv.visit.drop')}</button>
    </div>`);
    card.classList.add('tv-join-card');
    card.querySelector('.b-take').onclick = () => {
        const r = SYS.game.joinHire(G, j.no, now());
        if (r.ok) { flash('tv.hired', { name: L(r.hero.name) }); state.joinCard = null; save(); }
        else flash({ roster: 'tv.err.roster', gold: 'tv.err.gold' }[r.err] ?? 'tv.visit.gone', { cap: SYS.game.limitsOf(G).roster });
        render();
    };
    card.querySelector('.b-drop').onclick = () => {
        const name = L(j.hero.name);
        if (SYS.game.joinDrop(G, j.no, now()).ok) { flash('tv.visit.dropped', { name }); state.joinCard = null; save(); }
        render();
    };
    return card;
}
/**
 * 수색 패널 첫 칸 — **밖에서 기다리는 찾은 영웅의 카드**(「찾았다!」 몫을 눌렀을 때 · ADR-1201): 같은 후보 카드 + [고용](같은 값 · 대기소를 안 거친다) · [무시] 한 줄.
 * 카드(버튼 밖)를 다시 누르면 안내로 · 고용하거나 무시하면 안내로. 판정은 `game.visitHire` · `game.visitDrop` 이 낸다 — 둘 다 그 수색 영웅을 지금 다시 내보낸다
 */
function heldCardBox(J, c) {
    const card = candidateCard(c.hero, `<div class="tv-res-btns">
        <button class="btn primary sm b-take"${J.err ? ' disabled' : ''}>${t('tv.hire', { g: J.cost.toLocaleString() })}</button>
        <button class="btn sm b-drop">${t('tv.visit.ignore')}</button>
    </div>`);
    card.classList.add('tv-join-card', 'tv-held-card');
    card.onclick = e => { if (e.target.closest('button')) return; state.heldCard = null; render(); };
    card.querySelector('.b-take').onclick = () => {
        const r = SYS.game.visitHire(G, c.uid, now());
        if (r.ok) { flash('tv.hired', { name: L(r.hero.name) }); state.heldCard = null; save(); }
        else flash({ roster: 'tv.err.roster', gold: 'tv.err.gold' }[r.err] ?? 'tv.visit.gone', { cap: SYS.game.limitsOf(G).roster });
        render();
    };
    card.querySelector('.b-drop').onclick = () => {
        const name = L(c.hero.name);
        if (SYS.game.visitDrop(G, c.uid, now()).ok) { flash('tv.visit.ignored', { name }); state.heldCard = null; save(); }
        render();
    };
    return card;
}
function renderTavern(main) {
    const B = D.balance;
    const roster = SYS.game.rosterState(G);
    const full = roster.used >= roster.cap;
    // 줄 둘이 위아래로 쌓인다 — 윗줄 영웅 고용 | 수색(제 높이) · 아랫줄 의뢰 | 도박장(남는 세로) (SCREEN_DESIGN §2 박스 규격 · ADR-0248 · ADR-0978)
    const page = el('div', 'page page-stack c-tavern');
    // 영웅 띠 — 탐험 · 연구소와 같은 **보기 전용** 띠(툴팁만 · 클릭 없음) · 그만큼의 세로는 아랫줄(의뢰 · 도박장)이 낮아져 낸다 (§8-1 · §5 · ADR-1149)
    page.appendChild(heroStrip(() => {}, { view: true }));
    const top = el('div', 'tv-top');
    const p = el('div', 'panel tv-hire');
    const head = helpHeading('h2', '', t('tv.h'), 'recruit');
    p.appendChild(head);
    // 박스 (ADR-0097) — 제목은 서 있고 명단이 본문으로 스크롤한다(박스가 모자랄 때만 — 의뢰는 안 줄어든다)
    const body = el('div', 'box-body');
    body.dataset.keep = 'tavern';
    p.appendChild(body);

    // 명단 판정은 전부 game_logic 이 낸다 (SCREEN_DESIGN §8) — 화면은 빈 칸과 쿨다운을 그리기만 한다
    const T = SYS.game.tavernState(G, now());
    // 보유 칸 줄 — [보유 칸 +1] 버튼만 · 보유 인원 글자는 없고(남은 자리는 영웅 띠의 빈 칸 `+`) 살 칸이 없으면 줄째 안 선다 (§8-1 · ADR-1467)
    if (T.open && roster.cost !== null) {
        const slots = el('div', 'tv-roster');
        const buy = el('button', 'btn sm b-roster', t('tv.roster.buy', { g: roster.cost.toLocaleString() }));
        buy.disabled = !!roster.err;
        buy.onclick = () => {
            const r = SYS.game.buyRosterSlot(G, roster.cap);
            if (r.ok) { save(); flash('tv.roster.bought', { cap: r.cap }); }
            else if (r.err === 'gold') flash('tv.err.gold');
            render();
        };
        slots.appendChild(buy);
        body.appendChild(slots);
    }
    // 수색 칸 — 수색 패널의 첫 칸 · 칸 줄이 그린다 (§8-1 · ADR-1222)
    const V = SYS.game.visitState(G, now());
    const J = SYS.game.joinState(G, now());
    // 후보 카드 바닥 줄 — [고용] 하나 (2026-11-16 사용자 「영웅고용에 나온 영웅들은 보관이 불가능하도록」 · ADR-1222 — ~~[보관]~~ ADR-0897)
    const candBtns = (hireAttr = '') => `<div class="tv-res-btns">
        <button class="btn primary sm b-hire"${hireAttr}>${t('tv.hire', { g: B.tavern_hire_cost.toLocaleString() })}</button>
    </div>`;
    const grid = el('div', 'tv-cands');
    T.candidates.forEach((c, i) => {
        // 고용한 칸은 빈 채로 남는다 — 다음 리롤에 채워진다 (base_expedition_design §2-4)
        //   빈 칸은 **후보 카드와 같은 높이**다 — 카드 한 장을 숨긴 채 깔아 자리를 잡는다. 글자 높이로 두면 후보가 다 고용됐을 때
        //   줄 높이를 수색 칸이 정해 영웅 고용 패널이 줄고 의뢰 줄이 늘어난다 (SCREEN_DESIGN §8-1). 로스터가 비면 깔 카드가 없다
        if (!c) {
            const ghost = G.heroes[0];
            const cell = ghost ? candidateCard(ghost, candBtns()) : el('div', 'ng-card');
            cell.classList.add('tv-empty');
            cell.style.borderTopColor = '';
            cell.appendChild(el('div', 'tv-empty-l', t(T.kept.includes(i) ? 'tv.empty.kept' : 'tv.empty')));   // 보관한 칸은 「보관함」 (ADR-0897)
            grid.appendChild(cell);
            return;
        }
        const card = candidateCard(c, candBtns(full || G.resources.gold < B.tavern_hire_cost ? ' disabled' : ''));
        card.querySelector('.b-hire').onclick = () => {
            const r = SYS.game.hire(G, i);
            if (r.ok) { flash('tv.hired', { name: L(r.hero.name) }); save(); }
            else flash(r.err === 'roster' ? 'tv.err.roster' : 'tv.err.gold', { cap: SYS.game.limitsOf(G).roster });
            render();
        };
        grid.appendChild(card);
    });
    const row = el('div', 'tv-row');
    row.appendChild(grid);
    body.appendChild(row);

    // 제목 줄 오른쪽 끝 [후보 교체 (무료)] — 상점 구매 머리의 [교체 (무료)]와 같은 자리 · 같은 짜임(`.td-roll`) · 남은 시간은 버튼 바로 왼쪽 (SCREEN_DESIGN §8-1 · ADR-1016 · ADR-1131)
    //   고용이 안 열렸으면 꺼진 채 선다 — 제목 줄은 베일 밖이고 까닭은 바로 아래 베일이 말한다(흐린 버튼 + 지을 랭크 플래시로 돌아가지 않는다 · ADR-0953)
    const roll = el('span', 'td-roll tv-roll');
    if (T.open && !T.free) roll.appendChild(el('span', 'tv-wait', tavernWaitText(T.freeAt - now())));
    const rr = el('button', 'btn sm', t('tv.reroll.free'));
    rr.disabled = !T.open || !T.free;
    rr.onclick = () => {
        const r = SYS.game.tavernReroll(G, now());
        if (r.ok) save();
        else if (r.err === 'unbuilt') flashNeed('hire');
        else flash('tv.err.' + r.err);
        render();
    };
    roll.appendChild(rr);
    state.tavernShown = { freeAt: T.freeAt, free: T.free };
    head.appendChild(roll);
    // 고용이 안 열렸으면(선술집 랭크 · `hire`) 본문을 잠김 베일로 덮는다 — 제목은 베일 밖 · 뒤의 명단 · 수색은 그대로 서 높이가 안 바뀐다 (§8-1 · §13-1 · ADR-0953)
    if (!T.open) { body.classList.add('lock-host'); body.appendChild(lockVeil('hire')); }
    top.appendChild(p);

    // 수색 — 영웅 고용 옆에 따로 선 패널 · 칸 크기 = 명단 초상(같은 식 · `.tv-top` 의 `--tv-face`) · 고용이 안 열렸으면 본문을 잠김 베일 (SCREEN_DESIGN §8-1 · ADR-0978)
    const sp = el('div', 'panel tv-search');
    const sHead = helpHeading('h2', '', t('tv.visit.h'), 'visitors');
    // 제목 줄 오른쪽 — 거르기 세그먼트(대기소가 열었을 때 · 고른 칸 = 데려올 최저 등급 · ADR-1257) · 칸이 다 찼을 때만 그 오른쪽 끝에 그 사실(영웅 고용 제목 줄의 후보 교체와 같은 끝 · §8-1 · ADR-1139)
    if (V.labOpen && (V.filterOpen || V.full)) {
        const tools = el('span', 'td-roll tv-visit-tools');
        if (V.filterOpen) {
            const f = el('span', 'tv-visit-filter');
            f.appendChild(el('small', 'tv-visit-filter-l', t('tv.visit.filter')));
            f.appendChild(segmented(['normal', 'magic', 'rare'].map(id => ({ id, label: t(`tv.visit.filter.${id}`) })), V.filter, id => {
                if (SYS.game.visitFilterSet(G, id).ok) save();
                render();
            }));
            tools.appendChild(f);
        }
        if (V.full) tools.appendChild(el('small', 'tv-visit-full', t('tv.visit.full')));
        sHead.appendChild(tools);
    }
    sp.appendChild(sHead);
    const sBody = el('div', 'box-body');
    // 첫 칸 — 얼굴을 켰으면 그 영웅의 카드 · 아니면 안내(켠 줄이 고용 · 돌려보내기로 사라졌으면 안내로) · 오른쪽 = 얼굴 칸 (§8-1 · ADR-0671 · ADR-0981)
    const picked = J.list.find(j => j.no === state.joinCard) ?? null;
    if (!picked) state.joinCard = null;
    // 「찾았다!」 몫을 눌렀으면 밖에서 기다리는 그 영웅의 카드 — 고용 · 무시로 사라졌으면 안내로 (ADR-1201)
    const heldPick = !picked && state.heldCard ? V.clocks.find(c => c.uid === state.heldCard && c.hero) ?? null : null;
    if (!heldPick) state.heldCard = null;
    const sRow = el('div', 'tv-search-row');
    const sCell = el('div', 'tv-search-cell');
    // 안내는 후보 카드와 같은 높이 — 숨긴 후보 카드 한 장이 자리를 잡고 안내가 그 위에 선다(명단 빈 칸과 같은 수) · 로스터가 비면 깔 카드가 없다
    if (!picked && !heldPick && G.heroes[0]) { const ghost = candidateCard(G.heroes[0], candBtns()); ghost.classList.add('tv-ghost'); sCell.appendChild(ghost); }
    sCell.appendChild(picked ? joinCardBox(J, picked) : heldPick ? heldCardBox(J, heldPick) : visitCell(V));
    sRow.appendChild(sCell);
    // 순서 표지 `»` — 안내 몫이 보일 때만(카드로 바뀌었거나 수색 줄이 닫혔으면 몫이 없다) · 자리마다 등록 영웅이 서 있으면 주황 · 아니면 회색 (§8-1 · ADR-1230)
    const seated = new Set(V.clocks.filter(c => G.heroes.some(h => h.uid === c.uid)).map(c => c.seat));
    const links = !picked && !heldPick && V.labOpen ? Array.from({ length: J.rows }, (_, s) => (seated.has(s) ? 'on' : 'empty')) : null;
    sRow.appendChild(joinColumn(J, links));
    sBody.appendChild(sRow);
    if (!J.open) { sBody.classList.add('lock-host'); sBody.appendChild(lockVeil('lab_visit')); }   // 칸 · 수색 줄은 선술집 r3 이 연다 (R516 · R519)
    sp.appendChild(sBody);
    top.appendChild(sp);
    page.appendChild(top);

    /* 의뢰 게시판 — **영웅 고용 아래 따로 선 패널**이다 (SCREEN_DESIGN §8-1 · 규격은 §14 · ADR-0248).
       후보 카드와 다른 일이라 같은 패널에 두면 영입의 한 칸으로 읽힌다(명단 격자 밖에 두던 이유를 패널 단위로 민 것).
       제목은 옛 탭 라벨(`nav.commission`)이 패널 제목으로 내려온 것뿐이라 문구를 새로 쓰지 않는다.
       **아랫줄은 의뢰 | 도박장 나란히** [2026-09-24 사용자 지시 · ADR-0322] — 게시판은 `commission_board_cards` 자리다.
       **그릴 때 채운다** — 빈 자리만 굴리고(차 있으면 아무것도 안 바뀐다) 굴렸으면 저장한다. 판정은 전부 `commissionState` (§14 · ADR-0352) */
    const low = el('div', 'tv-low');
    const cm = el('div', 'panel tv-cm');
    if (SYS.game.commissionFill(G).rolled) save();
    const CS = SYS.game.commissionState(G);
    const cmHead = helpHeading('h2', '', `${t('nav.commission')} <small class="cm-slots">${t('cm.slots', { n: CS.taken, max: CS.slots })}</small>`, 'commissions');
    cm.appendChild(cmHead);
    // 몸 = 게시판 — 안 열렸으면 잠김 베일 아래 (§14 · §13-1 · ADR-0958)
    const cmBody = el('div', `cm-body${CS.open ? '' : ' lock-host'}`);
    // 의뢰 레벨은 여기 안 적는다 — 연구소 수색 줄 「의뢰」 지점에서만 읽는다 · 카드는 제목 바로 아래 (§14 · ADR-1435)
    const board = el('div', 'cm-board');
    for (const c of CS.cards) board.appendChild(commissionCard(c, CS));
    // 안 열렸으면 빈 카드 틀을 깔고 그 위에 잠김 베일 (§14 · §13-1)
    if (!CS.open) {
        for (let i = CS.cards.length; i < D.balance.commission_board_cards; i++) board.appendChild(el('div', 'cm-card ghost'));
        cmBody.appendChild(lockVeil('commission_board'));
    }
    cmBody.appendChild(board);
    cm.appendChild(cmBody);
    low.appendChild(cm);
    low.appendChild(gamblePanel());
    page.appendChild(low);

    main.appendChild(page);
}

/* ═══ 도박장 — 3×3 슬롯 (SCREEN_DESIGN §8-1 · ADR-0322 자리 · ADR-0331 슬롯) ═══
   **판정은 하나도 안 한다** — 판 · 홀드 · 지급은 `gambleSpin` 이 누르는 순간 다 정하고 저장한다. 여기는 그 결과를 **재생**할 뿐이다:
   릴마다 한 줄 띠가 흘러 왼쪽부터 멈춤(띠의 끝이 결과 · ADR-0333) → 멈춘 판(맞은 라인이 밝아진다) → 홀드면 리스핀 한 걸음씩 → 결과 줄.
   「n판 돌리기」는 그 재생을 판마다 이어 돈다(판 사이에 결과를 잠깐 세운다 · ADR-1147).
   재생 도중 창을 닫아도 결과는 이미 들어가 있다. 재생 상태는 `state.gb` 하나다(세이브 아님) */

/** 재생 박자 — 연출 전용이라 결과를 안 바꾼다. 첫 릴이 도는 시간 · 다음 릴마다 더 도는 시간 · 마지막 릴이 멈춘 뒤 숨 · 리스핀 한 걸음 ·
 *  n판 돌리기의 판 사이(멈춘 판을 세워 두는 시간) (ms) */
const GB_REEL_MS = 1000, GB_REEL_STAGGER_MS = 380, GB_SETTLE_MS = 150, GB_STEP_MS = 450, GB_REST_MS = 700;
/** 띠의 채움 칸 수 — 첫 릴 · 다음 릴마다 더하는 칸(뒤 릴일수록 길게 돈다 — 속도는 비슷하다) */
const GB_FILL = 16, GB_FILL_STEP = 7;
const gbReelMs = reel => GB_REEL_MS + reel * GB_REEL_STAGGER_MS;
let gbAnimSeq = 0;

/**
 * 도박장 칸 (SCREEN_DESIGN §8-1 · ADR-0322) — 의뢰 오른쪽에 따로 선 패널 하나. 할 일은 창(`MODALS.gamble`)이 든다.
 * 가운데 심볼 일곱(= 죄종 일곱) 띠 · 바닥은 [입장] 하나 — 판돈 글은 안 적는다(창이 든다 · ADR-1438).
 * 안 열렸어도 칸은 열린 모양 그대로 서고 잠김 베일(`lockVeil`)이 덮는다
 */
function gamblePanel() {
    const S = SYS.game.gambleState(G, state.gb.step);
    const p = el('div', 'panel tv-gb');
    p.appendChild(helpHeading('h2', '', t('gb.h'), 'gamble'));
    // 안 열렸어도 칸은 열린 모양 그대로 그리고 그 위에 잠김 베일을 덮는다 (§8-1 · §13-1)
    const cell = el('div', `gb-cell${S.open ? '' : ' lock-host'}`);
    cell.appendChild(el('div', 'gb-sins', SYS.gamble.symbols.map(s => `<span class="gb-art">${M.gambleArt(s.id)}</span>`).join('')));
    const b = el('button', 'btn sm gb-go', t('gb.enter'));
    b.onclick = () => openModal('gamble');
    cell.appendChild(b);
    if (!S.open) cell.appendChild(lockVeil('gamble'));
    p.appendChild(cell);
    return p;
}

/** 거절 코드 → 플래시 — 안 열린 것은 「무엇을 지어야 하나」, 골드는 판돈과 함께 (INTERFACE §3) */
function gambleErr(err, S) {
    if (err === 'unbuilt') return flashNeed('gamble');
    if (err === 'locked') return flashNeed('gambleStakes', S.stakes.findIndex(s => s.step === S.step) + 1 - D.balance.gamble_stake_steps);
    if (err === 'gold') return flash('gb.err.gold', { g: S.stake.toLocaleString() });
}

/** [스핀] · [n판 돌리기] — 로직이 먼저 다 정하고 저장한다. 그다음 재생한다 — n판 돌리기는 판마다 이어서(`at` = 재생 중인 판 · ADR-0331 · ADR-1147) */
function gambleGo(all) {
    if (state.gb.anim) return;   // 재생 중 — 다음 판은 멈춘 뒤에
    const S = SYS.game.gambleState(G, state.gb.step);
    const r = all ? SYS.game.gambleSpinBatch(G, S.step) : SYS.game.gambleSpin(G, S.step);
    if (!r.ok) { gambleErr(r.err, S); render(); return; }
    save();
    state.gb.last = all ? { kind: 'all', ...r, at: 0 } : { kind: 'one', spin: r.spin };
    gamblePlay();
}

/** 재생 — 판마다 도는 판 → 멈춘 판 → (홀드면) 리스핀 한 걸음씩. n판 돌리기는 판 사이에 멈춘 판을 세워 두고(`rest`) 다음 판을 돌린다.
 *  창을 닫거나 [건너뛰기]면 멈춘다(결과는 이미 들어가 있다 — 재생이 끝난 모습 = 합계로 간다) */
function gamblePlay() {
    const id = ++gbAnimSeq, L0 = state.gb.last;
    const later = (fn, ms) => setTimeout(() => {
        if (state.gb.anim?.id !== id) return;
        if (state.modal !== 'gamble') { state.gb.anim = null; return; }
        fn();
    }, ms);
    // 한 판의 재생이 끝났다 — n판 돌리기에 남은 판이 있으면 결과를 세운 채 숨을 두고 다음 판
    const next = () => {
        const more = L0.kind === 'all' && L0.at < L0.spins.length - 1;
        state.gb.anim = more ? { id, phase: 'rest' } : null;
        render();
        if (more) later(() => { L0.at += 1; play(); }, GB_REST_MS);
    };
    const play = () => {
        // 재생할 판 — `gbShown` 은 재생 전(anim 없음)엔 마지막 판을 가리키므로 여기서는 `at` 를 직접 읽는다
        const sp = L0.kind === 'all' ? L0.spins[L0.at] : L0.spin;
        const steps = sp.hold?.steps.length ?? 0;
        const hold = k => {
            if (k >= steps) return next();
            state.gb.anim = { id, phase: 'hold', k: k + 1 };
            render();
            later(() => hold(k + 1), GB_STEP_MS);
        };
        // `t0` — 도는 도중에 다시 그려져도 흐른 시간만큼 이어서 돌게(음수 지연 · ADR-0333)
        state.gb.anim = { id, phase: 'spin', t0: now() };
        render();
        later(() => {
            if (!steps) return next();
            // 멈춘 판을 먼저 보인다 — 홀드면 선 코인이 보인 뒤에 리스핀이 돈다
            state.gb.anim = { id, phase: 'stop' };
            render();
            later(() => hold(0), GB_STEP_MS * 2);
        }, gbReelMs(SYS.gamble.reels - 1) + GB_SETTLE_MS);
    };
    play();
}

/** 보여 줄 판 — 한 판이면 그 판 · n판 돌리기면 재생 중인 판(`at`) · 재생이 끝났으면 마지막 판 */
const gbShown = () => {
    const L0 = state.gb.last;
    return !L0 ? null : L0.kind === 'one' ? L0.spin : L0.spins[state.gb.anim ? L0.at : L0.spins.length - 1];
};
/** n판 돌리기를 재생하는 중인가 */
const gbBatchPlaying = () => state.gb.last?.kind === 'all' && !!state.gb.anim;

/** 한 판에서 **받은** 잭팟 id — 홀드 앤 스핀에 붙은 잭팟 코인(붙은 수만큼) + 판이 다 차면 그 행.
 *  홀드가 안 선 판의 코인은 값을 버리므로(`gamble.js` `spin`) 판에 잭팟 코인이 서 있어도 없다 (ADR-0609) */
function gbJackpotsOf(sp) {
    const GB = SYS.gamble;
    if (!sp?.hold) return [];
    const isJp = id => GB.coins.find(c => c.id === id)?.kind === 'jackpot';
    return [...sp.hold.held.filter(id => id && isJp(id)), ...(sp.hold.full ? [GB.fill] : [])];
}

/** 받은 잭팟 → 표지 조각 — 잭팟 띠 순서 · 같은 것이 둘 이상이면 「이름 ×n」 (§8-1 「계기판」 · ADR-0609) */
const gbJackpotTags = ids => SYS.gamble.coins.filter(c => c.kind === 'jackpot')
    .map(c => ({ c, n: ids.filter(id => id === c.id).length })).filter(x => x.n)
    .map(({ c, n }) => n > 1 ? t('gb.jpN', { name: L(c.name), n }) : L(c.name));

/** 심볼 칸의 속 — **그림만** (이름은 배당표가 든다 · ADR-0601) */
const gbSymHtml = s => `<span class="gb-art">${M.gambleArt(s.id)}</span>`;

/** 결과 칸 하나의 모양 — `{cls, html}`. 멈춘 판과 도는 띠의 끝이 **같은 칸**을 그려야 멈추는 순간 그림이 안 튄다 (ADR-0333).
 *  코인 칸만 글을 든다 — 값(골드) · 잭팟이면 그 위에 이름 */
function gbCell(spin, i, held) {
    const GB = SYS.gamble;
    const coinId = held ? held[i] : spin.coinAt[i];
    if (coinId) {
        const coin = GB.coins.find(c => c.id === coinId);
        return {
            cls: ['coin', `k-${coin.kind}`],
            html: `<span class="gb-art">${M.gambleArt(coin.kind === 'jackpot' ? 'jackpot' : 'coin')}</span>${coin.name ? `<span class="gb-cname">${L(coin.name)}</span>` : ''}<span class="gb-cval">${(spin.coinGold[coinId] ?? 0).toLocaleString()} G</span>`,
        };
    }
    const s = GB.symbols.find(x => x.id === spin.cells[i]);
    return { cls: [`s-${s.id}`], html: gbSymHtml(s) };
}

/**
 * 도는 릴 하나 — **한 줄 띠**가 아래로 흐르다 멈춘다 (ADR-0333). 띠 = [결과 칸(행 수) · 채움 칸] 위에서 아래 순이고,
 * 채움 끝을 창에 걸고 시작해 결과 칸이 창에 닿으면 멈춘다 — **멈추는 곳이 결과**다. 채움은 심볼 표를 도는 **고정 순서**(난수 없음).
 * 뒤 릴일수록 띠가 길고 오래 돈다(왼쪽부터 멈춘다). `--delay` 는 흐른 시간 — 도는 도중에 다시 그려져도 이어서 돈다
 */
function gbReel(spin, reel, elapsed) {
    const GB = SYS.gamble;
    const fill = GB_FILL + reel * GB_FILL_STEP;
    const cells = [];
    for (let row = 0; row < GB.rows; row++) {
        const c = gbCell(spin, reel * GB.rows + row, null);
        cells.push(`<div class="gb-c ${c.cls.join(' ')}">${c.html}</div>`);
    }
    for (let k = 0; k < fill; k++) {
        const s = GB.symbols[(k * 3 + reel * 2 + 1) % GB.symbols.length];
        cells.push(`<div class="gb-c s-${s.id}">${gbSymHtml(s)}</div>`);
    }
    const col = el('div', 'gb-reel', `<div class="gb-reel-strip">${cells.join('')}</div>`);
    col.style.gridColumn = reel + 1;
    col.style.gridRow = `1 / span ${GB.rows}`;
    col.style.setProperty('--n', fill);
    col.style.setProperty('--dur', `${gbReelMs(reel)}ms`);
    col.style.setProperty('--delay', `${-Math.max(0, elapsed)}ms`);
    return col;
}

/** 홀드 걸음 — 재생 중이면 그 걸음(0 = 선 코인만) · 그 판의 재생이 끝났으면(n판의 판 사이 `rest` 포함) 마지막 걸음까지 · 홀드가 아니거나 아직 돌거나 멈춘 판을 보이는 중이면 null */
const gbHoldK = (spin, anim) => !spin?.hold ? null : anim?.phase === 'hold' ? anim.k : anim && anim.phase !== 'rest' ? null : spin.hold.steps.length;

/**
 * 판 — 칸 번호 = 릴 × 행 + 행(릴 먼저 · INTERFACE §2-15). 도는 동안은 **릴마다 띠 한 줄**(`gbReel` · ADR-0333).
 * 멈추면 맞은 라인의 칸이 밝아지고(나머지는 그림이 흐려진다) 칸 중심을 잇는 선이 그어진다 · 홀드면 코인 아닌 칸이 흐려지고 그 걸음까지 선 코인만 선다.
 * 양옆은 라인 표지 — 왼쪽 = 라인의 시작 행 · 오른쪽 = 끝 행(`slot_line.csv`) · 맞은 라인은 금색으로 찬다 (§8-1 「판」 · ADR-0601)
 */
function gambleBoard() {
    const GB = SYS.gamble, spin = gbShown(), anim = state.gb.anim;
    const rolling = anim?.phase === 'spin';
    const holdK = gbHoldK(spin, anim);
    const held = holdK == null ? null : spin.hold.steps.slice(0, holdK).reduce((acc, st) => { for (const x of st.landed) acc[x.i] = x.coin; return acc; }, spin.coinAt.slice());
    // 새로 선 코인 — 리스핀을 재생하는 동안만 튀어 오른다(끝난 판을 다시 그릴 때는 안 튄다)
    const fresh = anim?.phase === 'hold' && holdK ? new Set(spin.hold.steps[holdK - 1].landed.map(x => x.i)) : new Set();
    const won = !spin || rolling || held ? [] : spin.lines.map(h => GB.lines.find(l => l.id === h.line)).filter(Boolean);
    const winCells = new Set(won.flatMap(l => l.cells));

    const board = el('div', `gb-board${rolling ? ' rolling' : ''}${held ? ' holding' : ''}${spin ? '' : ' idle'}${winCells.size ? ' has-win' : ''}${anim?.freeze ? ' freeze' : ''}`);
    board.style.setProperty('--reels', GB.reels);
    board.style.setProperty('--rows', GB.rows);
    if (rolling) {
        for (let reel = 0; reel < GB.reels; reel++) board.appendChild(gbReel(spin, reel, now() - anim.t0));
    } else for (let i = 0; i < GB.reels * GB.rows; i++) {
        const reel = Math.floor(i / GB.rows), row = i % GB.rows;
        const c = el('div', 'gb-c');
        c.style.gridColumn = reel + 1;
        c.style.gridRow = row + 1;
        if (!spin) {
            // 아직 안 돌린 판 — 심볼 표를 차례로 늘어놓는다(흐리게 · 결과가 아니다)
            c.innerHTML = gbSymHtml(GB.symbols[i % GB.symbols.length]);
        } else {
            const cell = gbCell(spin, i, held);
            c.classList.add(...cell.cls);
            c.innerHTML = cell.html;
            if (winCells.has(i)) c.classList.add('win');
            if (fresh.has(i)) c.classList.add('fresh');
        }
        board.appendChild(c);
    }
    // 판 + 맞은 라인 선 — 선의 좌표는 칸 단위(릴 · 행)라 판 크기를 몰라도 칸 중심을 지난다 · 양 끝은 판 가장자리(표지 쪽)까지
    const reels = el('div', 'gb-reels');
    reels.appendChild(board);
    if (won.length) {
        const mid = r => r + .5;
        const lines = won.map(l => `<polyline points="0,${mid(l.rows[0])} ${l.rows.map((r, k) => `${mid(k)},${mid(r)}`).join(' ')} ${GB.reels},${mid(l.rows[l.rows.length - 1])}"/>`).join('');
        reels.insertAdjacentHTML('beforeend', `<svg class="gb-lines" viewBox="0 0 ${GB.reels} ${GB.rows}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>`);
    }
    // 라인 표지 — 행마다 그 행에서 시작(왼쪽) · 끝나는(오른쪽) 라인의 번호
    const winIds = new Set(won.map(l => l.id));
    const gutter = side => {
        const g = el('div', `gb-gut ${side}`);
        for (let row = 0; row < GB.rows; row++) {
            const at = GB.lines.filter(l => (side === 'l' ? l.rows[0] : l.rows[l.rows.length - 1]) === row);
            g.appendChild(el('div', 'gb-gut-row', at.map(l => `<span class="gb-mk${winIds.has(l.id) ? ' on' : ''}">${l.id}</span>`).join('')));
        }
        return g;
    };
    const win = el('div', 'gb-window');
    win.appendChild(gutter('l'));
    win.appendChild(reels);
    win.appendChild(gutter('r'));
    return win;
}

/** 잭팟 띠 (§8-1 「잭팟 띠」 · ADR-0601) — 잭팟 넷의 **지금 판돈** 골드. 판이 다 차야 주는 것(그랜드)은 칸이 넓고 그 말을 함께 든다.
 *  재생이 끝난 한 판에서 **받은** 잭팟만 그 칸이 금빛으로 찬다 — 홀드가 안 선 판의 코인은 값을 버리므로 안 켠다 (ADR-0609).
 *  n판 돌리기는 판 사이(`rest`)에 그 판 것 · 재생이 끝나면 그 판들 것 — 계기판이 드는 결과와 같은 판들이다 (ADR-1147) */
function gambleJackpots(S) {
    const GB = SYS.gamble, L0 = state.gb.last, anim = state.gb.anim;
    const done = !L0 ? [] : anim ? (anim.phase === 'rest' ? [gbShown()] : []) : L0.kind === 'all' ? L0.spins : [L0.spin];
    const hit = new Set(done.flatMap(gbJackpotsOf));
    const box = el('div', 'gb-jp');
    for (const c of GB.coins.filter(x => x.kind === 'jackpot')) {
        const gold = S.pays.coins.find(x => x.id === c.id).gold;
        box.appendChild(el('div', `gb-jp-c${c.onFill ? ' fill' : ''}${hit.has(c.id) ? ' hit' : ''}`,
            `<span class="gb-jp-k">${L(c.name)}${c.onFill ? `<small>${t('gb.pay.fill')}</small>` : ''}</span><b class="gb-jp-v">${gold.toLocaleString()} G</b>`));
    }
    return box;
}

/**
 * 계기판 (§8-1 「계기판」 · ADR-0601) — 왼쪽 표지 + 판돈 · 받음 · 순손익(위 라벨 · 아래 큰 숫자). 칸은 늘 서고,
 * 아직 안 돌렸거나 도는 중이면 받음 · 순손익이 「—」다. 받음이 금색으로 밝아지는 것은 순손익이 + 일 때뿐 — 판돈보다 적게 받은 판을 당첨처럼 꾸미지 않는다 (ADR-0331).
 * n판 돌리기를 재생하는 동안은 표지 앞에 「k / n판」이 서고 칸은 **그 판 하나**의 결과(판 사이 `rest`) · 재생이 끝나면 합계 (ADR-1147)
 */
function gambleMeter() {
    const L0 = state.gb.last, anim = state.gb.anim, batch = L0?.kind === 'all';
    const spin = gbShown();
    // 합계(n판)든 한 판이든 gold · mats · stake · net 이 같은 모양이다 — 재생 중엔 n판의 판 사이에 선 그 판만 결과다
    const res = !L0 ? null : !anim ? (batch ? L0 : L0.spin) : anim.phase === 'rest' ? spin : null;
    const head = batch && anim ? [t('gb.spinOf', { k: L0.at + 1, n: L0.spins.length })] : [];
    let parts = [];
    if (anim && spin?.hold && anim.phase !== 'spin' && anim.phase !== 'rest') {
        // 홀드를 재생하는 동안 — 남은 리스핀 (멈춘 판을 보이는 걸음은 처음 값)
        const k = gbHoldK(spin, anim);
        parts = [t('gb.hold'), t('gb.respins', { n: k ? spin.hold.steps[k - 1].left : D.balance.gamble_hold_respins })];
    } else if (res && batch && !anim) {
        // n판 — 판 수 뒤에 그 판들에서 받은 잭팟 (ADR-0609)
        parts = [t('gb.spins', { n: L0.spins.length }), ...gbJackpotTags(L0.spins.flatMap(gbJackpotsOf))];
    } else if (res) {
        parts = [...res.lines.map(h => t('gb.line', { n: h.line })), ...(res.hold ? [t('gb.hold')] : []),
            ...gbJackpotTags(gbJackpotsOf(res))];
    }
    const tag = [...head, ...parts].join(' · ');
    const stake = res ? res.stake : anim && spin ? spin.stake : null;
    const g = n => `${n.toLocaleString()} G`;
    const mats = res ? Object.entries(res.mats).map(([id, n]) => `${resName(id)} +${n.toLocaleString()}`).join(' · ') : '';
    const net = res?.net ?? null;
    const cell = (k, v, cls = '', sub = null) => `<div class="gb-m${cls}"><span class="gb-m-k">${t(k)}</span><b class="gb-m-v">${v}</b>${sub == null ? '' : `<span class="gb-m-sub">${sub || '&nbsp;'}</span>`}</div>`;
    return el('div', `gb-meter${net > 0 ? ' won' : ''}`,
        `<div class="gb-tag">${tag}</div>`
        + cell('gb.stake', stake == null ? '—' : g(stake))
        + cell('gb.won', res ? g(res.gold) : '—', ' got', mats)
        + cell('gb.net', net == null ? '—' : `${net > 0 ? '+' : net < 0 ? '−' : ''}${g(Math.abs(net))}`, net > 0 ? ' up' : net < 0 ? ' down' : ''));
}

/** 배당표 — **지금 판돈에서** 받는 것(`gambleState.pays`) · 코인 줄 (§8-1 「배당표」). 잭팟은 잭팟 띠가 든다 · 규칙 문장은 도움말이 든다 */
function gamblePaytable(S) {
    const GB = SYS.gamble;
    const box = el('div', 'gb-pay');
    box.appendChild(helpHeading('div', 'gb-pay-h', t('gb.pay.h'), 'payouts'));
    for (const p of S.pays.symbols) {
        const s = GB.symbols.find(x => x.id === p.id);
        const got = p.mat ? `${resName(p.mat.id)} ${p.mat.n.toLocaleString()}` : `<span class="gb-gold">${p.gold.toLocaleString()} G</span>`;
        box.appendChild(el('div', `gb-pay-row s-${s.id}`, `<span class="gb-art">${M.gambleArt(s.id)}</span><span class="gb-pname">${L(s.name)}<small>×${GB.reels}</small></span><b>${got}</b>`));
    }
    box.appendChild(el('div', 'gb-pay-row coin', `<span class="gb-art">${M.gambleArt('coin')}</span><span class="gb-pname">${t('gb.pay.hold', { n: GB.trigger })}</span>`));
    return box;
}

/** 도박장 창의 속 — 왼쪽 기계(잭팟 띠 · 판 · 계기판) + 조작 줄(판돈 · 버튼) | 오른쪽 배당표 (§8-1 · ADR-0601) */
function gambleBody() {
    const S = SYS.game.gambleState(G, state.gb.step);
    const box = el('div', 'gb-box');
    const main = el('div', 'gb-main');
    const machine = el('div', 'gb-machine');
    machine.appendChild(gambleJackpots(S));
    machine.appendChild(gambleBoard());
    machine.appendChild(gambleMeter());
    main.appendChild(machine);
    const ctl = el('div', 'gb-ctl');
    // 판돈 — 안 열린 단계는 흐리고 누르면 「선술집 n랭크 필요」
    const stakes = el('div', 'gb-stakes');
    stakes.appendChild(el('span', 'gb-k', t('gb.stake')));
    S.stakes.forEach((s, i) => {
        const b = el('button', `btn sm gb-stake${s.step === S.step ? ' on' : ''}${s.open ? '' : ' dim'}`, `<small>×${s.mult}</small>${s.gold.toLocaleString()} G`);
        b.onclick = () => {
            if (!s.open) { flashNeed('gambleStakes', i + 1 - D.balance.gamble_stake_steps); return; }
            if (state.gb.anim) return;
            state.gb.step = s.step;
            render();
        };
        stakes.appendChild(b);
    });
    ctl.appendChild(stakes);
    // 버튼 — 못 돌리면 흐리지만 눌리면 사유를 말한다(흐린 버튼 규약) · 횟수 제한은 없다 — 막는 것은 판돈뿐 (ADR-0334) · 주 버튼([스핀])이 줄 끝
    const can = S.open && G.resources.gold >= S.stake && !state.gb.anim;
    const acts = el('div', 'gb-acts');
    // n판 돌리기를 재생하는 동안 그 자리는 [건너뛰기] — 남은 재생을 걷고 합계로 간다(결과는 이미 들어가 있다 · ADR-1147)
    const skip = gbBatchPlaying();
    const all = el('button', `btn gb-all${can || skip ? '' : ' dim'}`, skip ? t('gb.skip') : t('gb.spinN', { n: S.batch }));
    all.onclick = skip ? () => { state.gb.anim = null; render(); } : () => gambleGo(true);
    const one = el('button', `btn primary gb-spin${can ? '' : ' dim'}`, t('gb.spin', { g: S.stake.toLocaleString() }));
    one.onclick = () => gambleGo(false);
    acts.appendChild(all);
    acts.appendChild(one);
    ctl.appendChild(acts);
    main.appendChild(ctl);
    box.appendChild(main);
    box.appendChild(gamblePaytable(S));
    return box;
}

/**
 * 대장간 탭 — 강화 · 인챈트 · 합성 · 크래프트 (SCREEN_DESIGN §8-2 · 기획 item_design §7 · base_expedition_design §2-5).
 * 2026-09-03 사용자 지시로 마을의 칸에서 자기 탭이 됐다. **탭 이름이 장소 「대장간」이다**(`nav.forge` · ADR-0190) —
 * 패널 제목은 고른 작업 이름이다. 작업 탭은 **패널 박스 바로 위**에 서고(ADR-0281 — 상단바에서 내려왔다 · 도감과 같은 자리) 고른 하나만 편다(ADR-0142).
 * **장비 · 물약 제작 탭은 없다** — 연구소 「대장간」 줄 등록 창이 만든다(2026-11-24 · R574 · ADR-1374) · 크래프트(R97)는 `game_logic` 에 없어 미착수 안내를 띄운다.
 * 배치 줄은 없다(ADR-0191) — 영웅은 작업할 때 배치되는 쪽으로 간다. 없는 기능에 가짜 수치를 그리지 않는다.
 */
function renderForge(main) {
    // 상점과 같은 세로 3단 [2026-09-27 사용자 지시 「상점처럼」 · §8-2 · ADR-0366] — 띠 / 왼쪽 영웅 장비 · 오른쪽 대장간 열(작업 탭 + 패널) / 아이템창.
    //   장비 · 아이템창은 세 작업 탭 모두에 서고, 칸 클릭은 장착이 아니라 강화 대상 고르기다(ADR-0364)
    const h = heroById(state.heroUid);
    forgeTarget();   // 고른 대상을 먼저 맞춘다 — 장비 · 아이템창의 강조 테두리가 같은 값을 본다
    const page = el('div', 'char-stack page c-forge');
    // 영웅 띠 (ADR-0363) — 상점 띠와 같은 옵션 · 같은 「고른 영웅」(`pickHero`)
    page.appendChild(heroStrip(pickHero));
    const band = el('div', 'cols c-forge-band');
    band.appendChild(gearPanel(h, { onPick: forgePick, selUid: state.forgeItem }));
    const col = el('div', 'page-stack c-forge-col');
    /* 작업 탭 — **패널 박스 바로 위**다 [사용자 지시 2026-09-21 · ADR-0281 — ~~상단바의 탭 세그먼트 자리(ADR-0190)~~]. 박스 밖이라 스크롤하지 않는다.
       세 작업을 한 화면에 나란히 두지 않는다 — 고른 하나가 박스 끝까지 편다 (ADR-0142)
       **패널 윗변에 붙은 폴더 탭 · 강화가 맨 왼쪽** [2026-10-30 사용자 「폴더에서 선택하듯이」 · §8-2 · ADR-0963] — 원정 난이도 탭과 같은 길:
       틈(`.fg-gap`) · 남은 자리 · 안 고른 탭의 아랫변이 패널 윗선을 잇고 고른 탭 자리에서만 끊긴다(패널 `.fg-panel` 은 윗변이 없다) · 고른 탭은 클릭이 없다 */
    const TABS = [['up', 'fg.seg.up'], ['ench', 'fg.seg.ench'], ['synth', 'fg.seg.synth'], ['craft', 'fg.seg.craft']];   // 합성 2026-10-27 · ADR-0856 · 인챈트 = 강화 바로 옆 2026-11-19 · ADR-1293 · ~~제작~~ 2026-11-24 걷음(연구소 대장간 줄 · ADR-1374)
    const tab = TABS.some(([id]) => id === state.forgeTab) ? state.forgeTab : 'up';
    const tabs = el('div', 'fg-tabs');
    tabs.appendChild(el('span', 'fg-gap'));
    TABS.forEach(([id, key], i) => {
        if (i) tabs.appendChild(el('span', 'fg-gap'));
        const b = el('button', `fg-tab${id === tab ? ' on' : ''}`, t(key));
        if (id !== tab) b.onclick = () => { state.forgeTab = id; render(); };
        tabs.appendChild(b);
    });
    tabs.appendChild(el('span', 'fg-gap fg-fill'));
    col.appendChild(tabs);

    const p = el('div', 'panel page fill fg-panel');
    // 제목 = 고른 작업 이름 — 다른 탭과 같은 패널 제목(`.panel > h2`)이라 서 있고 본문만 스크롤한다
    p.appendChild(helpHeading('h2', '', tab === 'craft'
        ? `${t('fg.seg.craft')} <small class="todo-badge">${t('todo.badge')}</small>`
        : t(`fg.seg.${tab}`), `forge_${tab}`));

    // 박스 (ADR-0097) — 고른 작업이 박스 끝까지 서며 넘치면 스크롤한다
    const body = el('div', 'fg-split box-body');
    body.dataset.keep = `forge-${tab}`;   // 탭마다 따로 되찾는다 — 강화 목록 스크롤이 제작 탭에 묻어가지 않게

    const box = el('div', 'fg-box');
    if (tab === 'up') forgeUpgrade(box);
    else if (tab === 'ench') forgeEnchant(box);   // 인챈트 — 강화와 같은 판 셋 (ADR-1293 · R553)
    else if (tab === 'synth') forgeSynth(box);   // 합성 — 재료 판 › 합성 판 (ADR-1309 · R359)
    else box.appendChild(el('div', 'note-body muted', t('todo.lead')));   // 크래프트 — 로직이 없다 (R97)
    body.appendChild(box);

    p.appendChild(body);
    col.appendChild(p);
    band.appendChild(col);
    page.appendChild(band);
    // 아이템창 — 캐릭터 탭 것 그대로(도구 줄까지) · 칸 클릭만 고르기다 (ADR-0364 · ADR-0366)
    page.appendChild(itemsPanel(h, { onPick: forgePick, selUid: state.forgeItem }));
    main.appendChild(page);
}

/**
 * 합성 — 판 둘: 왼쪽 **재료** 판 › 오른쪽 **합성** 판 (SCREEN_DESIGN §8-2 · ADR-1309 · 기획 item_design §5-2 · R359) — 강화 칸과 같은 돌판 · 판 사이 `»`.
 * 재료 판 = 줄(`materialsState` 순서) × 단계 격자 · 칸 = `matCell` · 칸 사이 작은 `›` · **II 이상 칸을 누르면 고른다**(I 은 합성 대상이 아니라 눌러도 아무 일이 없다).
 * 합성 판 = 판 가운데 **식 한 줄** — 낼 재료 칸 `+` 골드 칸(`matTile` — **고른 개수 n 개 몫**) `›` 만들 재료 칸(보유) + 그 아래 `이름 ×n` ·
 *   **판 바닥 줄 오른쪽 끝** 개수 고르기 `[−] [n] [+] [최대]` · [합성] — 강화 [강화]와 같은 자리 · 같은 보통 버튼 · 판 아랫선에서 판 옆 여백만큼 띄운다 (ADR-1318 · 1316 · 1313).
 *   제목 줄에는 버튼이 없다 · 모바일도 같은 바닥 줄이다(제목 줄이 안 선다).
 * 판정 · 최대 개수 · n 개 몫은 `game.synthState(G, n)` 이 낸다 — 렌더러는 세지 않는다(개수를 1 ~ 최대로 맞추는 것만 화면 상태다).
 * 대장간을 안 지었으면 버튼이 흐리고 누르면 지을 랭크를 말한다(제작 레벨과 같다)
 */
function forgeSynth(p) {
    const list0 = SYS.game.synthState(G).list;
    const pick0 = list0.find(x => x.id === state.synthPick) ?? list0[0];   // 처음 고른 칸 = 첫 줄 II · 화면 상태라 저장 안 함
    if (!pick0) return;
    const n = Math.min(Math.max(1, Math.floor(state.synthQty) || 1), Math.max(1, pick0.max));   // 고른 개수 — 1 ~ 지금 최대 (ADR-1318)
    const list = SYS.game.synthState(G, n).list;
    const by = Object.fromEntries(list.map(r => [r.id, r]));
    const r = by[pick0.id];
    const wrap = el('div', 'fg-up fg-sy');
    // 왼쪽 — 재료 판
    const mats = el('div', 'fg-board fg-sy-mats');
    mats.appendChild(el('div', 'fg-board-hd', t('fg.board.mats')));
    const grid = el('div', 'fg-sy-grid');
    let row = null, post = null;
    for (const x of SYS.game.materialsState(G).items) {
        if (x.post !== post) { post = x.post; row = el('div', 'fg-sy-row'); grid.appendChild(row); }
        else row.appendChild(el('span', 'fg-sy-sep', '›'));
        const cell = matCell(x);
        if (by[x.id]) {
            cell.classList.add('click');
            if (x.id === r.id) cell.classList.add('sel');
            cell.onclick = () => { if (state.synthPick !== x.id) state.synthQty = 1; state.synthPick = x.id; render(); };   // 재료를 바꾸면 개수는 1
        }
        row.appendChild(cell);
    }
    mats.appendChild(grid);
    // 오른쪽 — 합성 판: 가운데 식 한 줄(낼 재료 › 만들 재료) · 바닥 줄 오른쪽 끝 버튼 (ADR-1316)
    const work = el('div', 'fg-up-work fg-board fg-sy-work');
    work.appendChild(el('div', 'fg-board-hd', t('fg.board.synth')));
    // 식 한 줄 — 낼 재료 칸 + 골드 칸(n 개 몫 · `synthState` 의 needN · goldN) › 만들 재료 칸 + `이름 ×n` (ADR-1316 · 1318)
    const recipe = el('div', 'fg-sy-recipe');
    const sign = (s, cls = '') => { const x = el('span', `fg-sy-op${cls}`, s); x.setAttribute('aria-hidden', 'true'); return x; };
    const tile = c => bindMatTips(el('div', 'cn-mats', matTile(c)));
    recipe.appendChild(tile({ res: r.from, need: r.needN, have: r.have }));
    if (r.gold) recipe.append(sign('+'), tile({ res: 'gold', need: r.goldN, have: G.resources.gold }));
    const out = el('div', 'fg-sy-out');
    out.append(matCell({ id: r.id, have: r.own }), el('div', 'fg-sy-name', t('fg.synth.out', { name: resName(r.id), n })));
    recipe.append(sign('›', ' to'), out);
    work.appendChild(recipe);
    // 바닥 줄 오른쪽 끝 — 개수 고르기 [−] [n] [+] [최대] · [합성](주 행동이 맨 오른쪽 끝 · 강화 [강화]와 같은 자리 · ADR-1313 · 1316 · 1318)
    const shut = r.err === 'unbuilt';
    const setQty = v => { state.synthQty = v; render(); };
    const step = (label, v, off) => { const b = el('button', 'btn fg-sy-step', label); b.disabled = off; b.onclick = () => setQty(v); return b; };
    const qty = el('div', 'fg-sy-qty');
    const inp = el('input', 'set-nick fg-sy-n');
    inp.value = String(n);
    inp.inputMode = 'numeric';
    inp.spellcheck = false;
    inp.title = t('fg.synth.qty');
    inp.setAttribute('aria-label', t('fg.synth.qty'));
    inp.onchange = () => setQty(parseInt(inp.value, 10));   // 그릴 때 1 ~ 최대로 맞춘다
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
    qty.append(step('−', n - 1, n <= 1), inp, step('+', n + 1, n >= r.max), step(t('fg.synth.all'), r.max, r.max <= 1 || n === r.max));
    const go = el('button', `btn primary${shut ? ' dim' : ''}`, t('fg.synth.go'));
    go.disabled = !shut && r.errN !== null;
    go.onclick = () => {
        if (shut) { flashNeed('synth', 1); return; }
        const res = SYS.game.synthesize(G, r.id, n);
        if (!res.ok) flashErr('fg', res.err, 'synth');
        else { flash('fg.synthed', { name: resName(r.id), n: res.n }); save(); }
        render();
    };
    const foot = el('div', 'fg-sy-go');
    foot.append(qty, go);
    work.appendChild(foot);
    wrap.append(mats, work);
    // 판 사이 순서 표지 — 재료 › 합성 · 강화 칸과 같은 겹갈매기 하나 (ADR-1156)
    const flow = el('span', 'fg-up-flow c2');
    flow.setAttribute('aria-hidden', 'true');
    wrap.appendChild(flow);
    p.appendChild(wrap);
}

/** 강화 대상 고르기 — 대장간의 장비 · 아이템창이 같이 쓴다 (ADR-0364). 다른 작업 탭에서 눌렀으면 강화 탭으로 넘어간다 (ADR-0366) ·
 *  **인챈트 탭이면 그 탭에 머문다** — 인챈트 대상도 같은 `forgeItem` 이다 (ADR-1293) */
const forgePick = it => { state.forgeItem = it.uid; if (state.forgeTab !== 'ench') state.forgeTab = 'up'; render(); };

/** 선택선을 인벤토리 위의 별도 층에 그린다 — 칸 밖의 선도 보이며 클릭은 원래 UI가 받는다. */
function mountForgeSelection() {
    const cell = $('.c-forge .pd-cell.sel, .c-forge .inv-cell.sel');
    if (!cell || !$('#modal').hidden) return null;
    const stage = $('#stage'), main = cell.closest('.main');
    const outline = el('div', 'forge-selection-outline');
    outline.setAttribute('aria-hidden', 'true');
    stage.appendChild(outline);
    let frame = 0;
    const sync = () => {
        frame = 0;
        if (!cell.isConnected) { outline.hidden = true; return; }
        let { left, right, top, bottom } = cell.getBoundingClientRect();
        // 칸 자체가 스크롤 밖으로 완전히 나가면 숨긴다. 칸 바깥 선택선은 자르지 않는다.
        for (let p = cell.parentElement; p && p !== stage; p = p.parentElement) {
            const style = getComputedStyle(p), box = p.getBoundingClientRect();
            if (/auto|scroll|hidden|clip/.test(style.overflowX)) {
                left = Math.max(left, box.left); right = Math.min(right, box.right);
            }
            if (/auto|scroll|hidden|clip/.test(style.overflowY)) {
                top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom);
            }
        }
        outline.hidden = right <= left || bottom <= top;
        if (outline.hidden) return;
        const r = stageRect(cell), zoom = parseFloat(getComputedStyle(main).zoom) || 1;
        // 한 장 좌표에는 이미 메인 zoom이 반영됐다. 같은 zoom으로 기존 선 굵기도 유지한다.
        Object.assign(outline.style, { zoom: String(zoom), left: `${r.left / zoom}px`, top: `${r.top / zoom}px`,
            width: `${(r.right - r.left) / zoom}px`, height: `${(r.bottom - r.top) / zoom}px` });
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(sync); };
    const resize = new ResizeObserver(queue);
    resize.observe(cell);
    document.addEventListener('scroll', queue, { capture: true, passive: true });
    window.addEventListener('resize', queue);
    sync();
    return () => {
        cancelAnimationFrame(frame);
        resize.disconnect();
        document.removeEventListener('scroll', queue, true);
        window.removeEventListener('resize', queue);
        outline.remove();
    };
}

/** 강화 대상 맞추기 — 누구의 것이든 된다(착용품 · 인벤토리 · 창고). 직접 고른 장비만 유지하고, 사라졌으면 비운다 */
function forgeTarget() {
    const owned = new Set([...G.bags.flat(), ...(G.stash ?? [])]);   // 부대 인벤토리 전부 (v40)
    for (const x of G.heroes) for (const uid of Object.values(x.equipped ?? {})) if (uid) owned.add(uid);
    if (!owned.has(state.forgeItem)) state.forgeItem = null;
}

// ~~slotPickHtml · forgeMake~~ — 대장간 제작 탭과 함께 걷었다(2026-11-24 · R574 · ADR-1374). 부위 실루엣 고르개도 없다(연구소 대장간 줄 등록 창 · `lfRow` 는 2026-11-30 걷었다 · ADR-1456)

// ~~forgePotion~~ — 같은 날 걷었다(ADR-1374). 물약은 연구소 대장간 줄이 만든다 · 재고 숫자는 편성 탭 물약 칸이 든다

/** 칸 배지에 찍을 강화 단계 — 장비칸 · 아이템창의 `+n` */
function upShown(it) { return SYS.game.upgradeState(G, it.uid)?.up ?? 0; }

/** [강화] — 굴려 저장하고 그 자리에서 결과를 말한다. 연출 · 기다림이 없다 (SCREEN_DESIGN §8-2 · ADR-0737) */
function forgeUpgradeGo(it) {
    const r = SYS.game.upgradeItem(G, it.uid);
    if (!r.ok) { flashErr('ch', r.err, 'upgrade_item'); render(); return; }
    save();
    // 결과 — 대성공 · 성공 · 실패 · 강등 · 파괴(받은 분해 산출 — 분해함과 같은 꼴) · 담금질이 막은 실패 (ADR-0737 · 1200 · 1254 · R505 · R530)
    //   파괴되면 그 장비가 없어져 판이 「장비 선택」으로 다시 그려진다
    if (r.destroyed) flash('fg.upBroken', { loot: salvageMaterialText({ dust: r.salvage?.dust, ...(r.salvage?.mat ? { [r.salvage.mat.id]: r.salvage.mat.n } : {}) }), g: r.cost });
    else flash(r.great ? 'fg.upGreat' : r.success ? 'ch.upgraded' : r.down ? 'fg.upDown' : r.guarded ? 'fg.upGuarded' : 'fg.upFail', { n: r.up, g: r.cost });
    render();
}

/** 손질 효과 한 줄 — 몫(비율)을 정수 % 로 · 문구는 효과마다 (`fg.eff.chance` · `great` · `guard` · ui 원칙 3) */
const temperEffText = (effect, v) => t(`fg.eff.${effect}`, { n: Math.round(v * 100) });

/** [손질] — 장비가 정한 단계의 재료를 내고 손질을 붙여 저장한다. 굴림이 없어 연출 없이 바로 결과 플래시 (SCREEN_DESIGN §8-2 · ADR-1200 · 1209) */
function forgeTemperGo(it, act, door = 'temper') {
    const r = SYS.game.temperItem(G, it.uid, act);
    if (!r.ok) { flashErr(['tempered', 'action', 'noRisk', 'tier', 'materials'].includes(r.err) ? 'fg' : 'ch', r.err, door); render(); return; }   // `unbuilt` = 그 담금질을 여는 대장간 랭크 (R571)
    save();
    flash('fg.tempered', { name: t(`fg.act.${r.act}`), eff: temperEffText(r.effect, r.v) });
    render();
}

/**
 * 강화 칸 가운데 — 손질 (SCREEN_DESIGN §8-2 · ADR-1200 · 기획 item_design §7-2 · R505).
 * 위에서 아래로: 머리([손질] = 고른 손질 이름) · **손질 카드 셋**(그림 · 재료 그림 + 이름 · 장비가 정한 단계의 몫) · 바닥 줄 = 고른 손질의 재료 칸 하나.
 * **강화 확률은 이 칸에 안 적는다** — 붙은 손질이 미는 값은 오른쪽 작업 판의 줄(성공 확률 · 대성공 · 강등 · 파괴)이 든다(ADR-1148 · 1200 · 1254).
 * **다음 도전이 안전 구간이면 담금질 카드는 흐리고 못 고른다**(`actions[].noRisk` · 올리면 `fg.noRisk` · ADR-1254 · R530).
 *   개수 · 보유 · 잠김 · 몫은 `upgradeState.temper` 가 낸다(ui 원칙 2).
 * 고른 손질은 화면 상태(`state.temperAct`) — 다시 불러오면 첫 손질 · 붙은 손질이 있으면 그 카드가 고른 카드다 ·
 * **재료 단계는 고르지 않는다** — 장비 레벨 · 등급이 정한다(`temper.actions[].stake` · R511 · ADR-1209)
 */
function forgeTemper(it, us) {
    // 판 — 위에 제목 띠(도움말 `?`) · 손질을 못 하면 띠만 선 빈 판 (ADR-1140)
    const mid = el('div', 'fg-up-mid fg-board');
    const hd = helpHeading('div', 'fg-board-hd', t('fg.temper'), 'temper');
    mid.appendChild(hd);
    const tp = us.temper, acts = (tp?.actions ?? []).filter(a => a.stake);
    if (!us.upgradeable || !tp || !acts.length) return mid;   // 상한 · 목걸이 · 반지 · 판돈 줄이 없다 — 빈 판
    mid.classList.add('fg-tp');
    const pend = tp.pending;
    // 손으로 붙인 것만 잠근다 — 연구소 대장간 줄이 붙인 것(`pending.lab`)은 카드 위 한 줄로 알리고 덮어쓴다 (2026-11-29 · R612 · ADR-1446)
    const hand = pend && !pend.lab ? pend : null;
    // 고른 카드 — 붙은 손질이 있으면 그것 · 아니면 고른 것(안전 구간에서 못 고르는 담금질이면 고를 수 있는 첫 카드 · ADR-1254)
    const act = (hand ? acts.find(a => a.id === hand.act) : acts.find(a => a.id === state.temperAct && !a.noRisk && !a.locked)) ?? acts.find(a => !a.noRisk && !a.locked) ?? acts[0];
    const pick = act.stake;
    // ① 손질 카드 셋 — 작은 그림 · 이름 · 장비가 정한 단계의 몫(초록) · 누르면 고른다 (이름 앞 재료 그림은 걷었다 — 낼 재료는 바닥 줄 재료 칸이 말한다 · ADR-1322) ·
    //   붙은 손질이 있으면 그 카드에 `적용됨`(몫 = 붙은 값) · 나머지는 흐리고 고르기가 잠긴다 — 강화 한 번에 손질 하나
    const cards = el('div', 'fg-tp-cards');
    for (const a of acts) {
        const v = hand?.act === a.id ? hand.v : a.stake.v, shut = !hand && (a.noRisk || a.locked);   // 안전 구간의 막기 — 막을 것이 없다 (ADR-1254) · 대장간 r4 전의 담금질 셋 (R571 · ADR-1369)
        //   잠긴 카드는 고른 테두리를 안 단다 — 셋이 다 잠기면 고른 카드(첫 카드)도 잠긴 꼴 그대로
        const c = el('button', `fg-tp-card${a === act && !shut ? ' on' : ''}${hand ? (hand.act === a.id ? ' done' : ' off') : shut ? ' off' : ''}`,
            `<img class="fg-tp-art" src="${M.forgeArt(a.id)}" alt="" draggable="false">`
            + `<span class="fg-tp-name">${t(`fg.act.${a.id}`)}</span>`
            + `<span class="fg-tp-eff">${temperEffText(a.effect, v)}</span>`
            + (hand?.act === a.id ? `<span class="fg-tp-badge">${t('fg.applied')}</span>` : ''));
        c.type = 'button';
        c.disabled = !!hand;
        //   못 고르는 카드는 `disabled` 대신 누름만 막는다 — 꺼진 버튼은 올림을 안 받아 이유 한 줄(`fg.noRisk`)이 안 뜬다
        if (shut) { c.setAttribute('aria-disabled', 'true'); lockTip(c, a.locked ? needText(a.door) : t('fg.noRisk')); if (a.locked) c.onclick = () => flashNeed(a.door); }   // 잠김 = 그 카드를 여는 대장간 랭크 (`actions[].door` · R571)
        else c.onclick = () => { state.temperAct = a.id; render(); };
        cards.appendChild(c);
    }
    // 연구소 대장간 줄이 붙인 담금질 — 카드 셋 위 흐린 한 줄(지금 걸린 몫 · 오른쪽 확률 줄에 이미 든다 · 손 담금질이 덮어쓴다 · ADR-1446)
    if (pend?.lab) mid.appendChild(el('div', 'fg-tp-lab', t('fg.tp.lab', { name: t(`fg.act.${pend.act}`), eff: temperEffText(pend.effect, pend.v) })));
    mid.appendChild(cards);
    // ② 판 바닥 줄 = 고른 손질의 재료 칸 하나 — 장비가 정한 단계(칸 왼쪽 위 글자) · 작업 판 · 건설과 같은 `matTile` 그림 칸 (데스크톱 · ADR-1177 · 1180 · 1209) ·
    //   위 한 줄(`.fg-tp-mat`)은 모바일만 · 붙은 손질이 있으면 낼 것이 없어 재료 칸이 빠진다(모자람 빨강이 오류로 읽히지 않게 · ADR-1200) —
    //   데스크톱은 자리를 남겨(`.gone` = 안 보임) 카드 셋이 내려앉지 않게 한다
    if (!hand) {
        const icon = M.materialIcon(pick.id);
        mid.appendChild(el('div', `fg-tp-mat${pick.have < pick.need ? ' no' : ''}`,
            `${icon ? `<img src="${icon}" alt="" draggable="false">` : ''}<span>${resName(pick.id)}</span><b>${pick.need.toLocaleString()}/${pick.have.toLocaleString()}</b>`));
    }
    mid.appendChild(bindMatTips(el('div', `fg-up-act fg-tp-cost${hand ? ' gone' : ''}`, `<div class="cn-mats">${matTile({ res: pick.id, need: pick.need, have: pick.have })}</div>`)));
    // ③ [담금질] — 버튼 글 = 고른 담금질 이름 · 고른 카드가 잠겼으면(대장간 r4 전) 흐리고 누르면 지을 랭크를 말한다 · 붙은 담금질이 있으면 「담금질됨」으로 잠긴다
    //   자리 = 판 바닥 줄 오른쪽 끝(재료 칸과 같은 줄 · ADR-1313 · ~~제목 줄 ADR-1163~~) · 모바일은 판 맨 아래
    const shutGo = !tp.open || act.locked;
    const go = el('button', `btn primary fg-go-foot${shutGo ? ' dim' : ''}`, hand ? t('fg.temper.done') : t(`fg.act.${act.id}`));
    go.disabled = !shutGo && (!tp.canTemper || pick.have < pick.need);
    go.onclick = () => {
        if (shutGo) { flashNeed(act.door ?? 'temper'); return; }   // 담금질 — 대장간 r4 (R571 · 옛 강화 문 `upgrade_item`)
        forgeTemperGo(it, act.id, act.door);
    };
    mid.appendChild(go);
    return mid;
}

/**
 * 강화 칸 — 고른 대상의 작업 패널 (SCREEN_DESIGN §8-2). 대상은 왼쪽 장비 패널 · 아래 아이템창에서 고른다(`forgePick` · ADR-0364 · ADR-0366)
 * 세 칸이다 — 왼쪽 **아이템 칸**(작은 그림 + hover 툴팁 꼴의 옵션 나열 — `tipCard` 의 내용 · 툴팁과 같은 폭 · ADR-0979) | 가운데 **담금질**(`forgeTemper` · ADR-1134) |
 * 오른쪽 **작업**(단계 눈금 · 「지금 › 다음」 · 성공 확률 · 재료 칸 + [강화] · ADR-0973).
 * 다음 값은 `upgradeState.next` 가 낸다 — 렌더러는 강화 배율 · 반올림을 모른다 (ui 원칙 2)
 */
function forgeUpgrade(p) {
    const it = itemOf(state.forgeItem);
    if (!it) {
        // 고른 장비가 없어도 판 셋 · 순서 표지는 선다 — 장비 판 제목이 「장비 선택」 · 판 안은 비고 담금질 · 강화 판도 제목만 선 빈 판 (ADR-1168 · 1171)
        //   모바일은 제목 줄이 안 서니 판 안에 같은 글(`.fg-up-pick` — 데스크톱은 숨는다)
        const wrap = el('div', 'fg-up');
        const col = el('div', 'fg-up-tipcol fg-board');
        col.append(el('div', 'fg-board-hd', t('fg.pick')), el('div', 'fg-up-pick', t('fg.pick')));
        const mid = el('div', 'fg-up-mid fg-board');
        mid.appendChild(helpHeading('div', 'fg-board-hd', t('fg.temper'), 'temper'));
        const work = el('div', 'fg-up-work fg-board');
        work.append(el('div', 'fg-board-hd', t('fg.board.up')), el('div', 'fg-up-pick', t('fg.pick')));
        wrap.append(col, mid, work);
        fgFlows(wrap);
        p.appendChild(wrap);
        return;
    }
    const us = SYS.game.upgradeState(G, it.uid);
    const wrap = el('div', 'fg-up');
    wrap.appendChild(forgeItemBoard(it));
    // 가운데 = 담금질 [2026-11-14 사용자 지시 · ADR-1134] — 상한 · 목걸이 · 반지면 빈 칸
    wrap.appendChild(forgeTemper(it, us));

    const work = el('div', 'fg-up-work fg-board');
    const whd = el('div', 'fg-board-hd', t('fg.board.up'));
    work.appendChild(whd);
    // 목걸이 · 반지 — 눈금 · 값 · 버튼 대신 한 줄 (ADR-0125)
    if (!us.upgradeable) work.appendChild(el('div', 'fg-up-none', t('fg.noBase')));
    else {
        // ① 단계 눈금 — 찬 칸 = 지금 · 다음 칸은 테두리만 밝다(누르면 찰 칸) · 칸은 `slots` 개를 언제나 그리고 지금 상한(`max`) 너머는 잠긴 칸이다 — 회색 자물쇠 (ADR-0968 · ADR-0925)
        //   눈금 위 줄은 없다 — 강화 횟수가 없다 (R530 · ADR-1254 · ~~남은 횟수 ADR-1184~~)
        const can = us.cost != null;   // 올릴 수 있나 — 상한이면 다음 열 · 확률 · 재료가 빠진다
        const pips = Array.from({ length: us.slots }, (_, i) => i >= us.max ? `<i class="lock">${lockIcon(true)}</i>`
            : `<i class="${i < us.up ? 'on' : i === us.up && can ? 'next' : ''}"></i>`).join('');
        const track = el('div', 'fg-up-track', `<div class="fg-up-pips">${pips}</div>`);
        // 잠긴 칸에 올리면 그 칸을 여는 건물 랭크 「대장간 5랭크」 · 여는 랭크가 없으면 「준비 중」 — 기본 상한 위로 몇째 칸인가를 묻는다 (§8-2 · ADR-1181)
        track.querySelectorAll('.fg-up-pips > i').forEach((p, i) => { if (i >= us.max) lockTip(p, labForgeNeedText('upgrade', i + 1 - D.balance.equip_upgrade_max)); });   // 기본 상한 위는 연구소 「강화」 지점 (R566)
        work.appendChild(track);
        // ② 지금 › 다음 — 먹인 값(강화 · 베이스 옵션)이라 툴팁·캐릭터 시트와 같은 숫자다 (§6 · ADR-0309) · 상한이면 다음 열이 빈다
        //   이름은 가운데 옵션 열의 메인 옵션 행과 같다(물리 ↔ 마법 데미지 — `combat_stat.csv` · `itemBodyHtml`)
        const n = can ? us.next : null, imp = SYS.item.implicitFixed(it), grp = SYS.item.groupOf(it);
        const atkStat = grp && statRow(grp.damageKind === 'physical' ? 'atk_physical' : 'atk_magic');
        const [lab, now, next] = grp
            ? [atkStat ? L(atkStat) : t('st.atk'), rangeText(SYS.item.weaponDamageFixed(it)), n?.dmg && rangeText(n.dmg)]
            : [imp ? L(M.statLabel(imp.stat)) : t('fg.base'), imp ? M.statValue(imp.stat, imp.v) : '—', n?.imp && M.statValue(n.imp.stat, n.imp.v)];
        //   다음이 지금과 같으면(작은 값에서 반올림이 한 단계를 먹는다) 초록이 아니라 흐리게 — 오른다고 읽히면 거짓 신호다
        const rows = el('div', 'fg-up-rows');
        rows.appendChild(el('div', 'fg-up-cmp', `<span class="lab">${lab}</span><b>${now}</b>${next ? `<i>›</i><b class="nx${next === now ? ' same' : ''}">${next}</b>` : ''}`));
        // ③ 성공 확률 — 비교 줄 아래 같은 「이름 · 값」 줄(칩이 아니다 — 누를 수 있는 것만 버튼 꼴 · ADR-0973) · `upgradeState.chance`(비율)를 정수 % 로 찍기만 한다 (R253)
        //   담금질로 오른 몫이 있으면 「본 확률 + 오른 몫」 — 오른 몫 = 찍힌 두 정수 % 의 차(100% 에 잘리면 잘린 만큼 · 0 이면 흐리게) (ADR-1148 · `baseChance` · R486)
        const pctN = v => Math.round(v * 100), pct = v => `${pctN(v)}%`;
        const pend = us.temper?.pending ?? null;
        //   본 + 오른 몫 줄 하나 — 이름 · 본 값 · (손질이 그 값을 밀면) `+ 오른 몫`(초록 · 0 이면 흐리게)
        const oddsRow = (lab, base, gain) => el('div', 'fg-up-cmp', gain != null
            ? `<span class="lab">${lab}</span><b>${pct(base)}</b><i>+</i><b class="nx${gain ? '' : ' same'}">${gain}%</b>`
            : `<span class="lab">${lab}</span><b>${pct(base)}</b>`);
        if (can && us.chance != null) rows.appendChild(oddsRow(t('fg.chanceLab'), pend?.effect === 'chance' ? us.baseChance : us.chance,
            pend?.effect === 'chance' ? pctN(us.chance) - pctN(us.baseChance) : null));
        // 대성공 — 같은 「이름 · 값」 꼴 · 덧대기가 붙으면 `본 + 오른 몫` · 줄에 올리면 대성공일 때의 값 한 줄 (ADR-1200 · R505 · 값은 `upgradeState.greatChance`)
        if (can && us.greatChance != null) {
            const g0 = D.balance.equip_upgrade_great_chance;
            const gr = rows.appendChild(oddsRow(t('fg.greatLab'), pend?.effect === 'great' ? g0 : us.greatChance,
                pend?.effect === 'great' ? pctN(us.greatChance) - pctN(g0) : null));
            const gv = grp ? (n?.greatDmg && rangeText(n.greatDmg)) : (n?.greatImp && M.statValue(n.greatImp.stat, n.greatImp.v));
            if (gv) lockTip(gr, t('fg.greatTip', { v: gv }));
        }
        // 강등 · 파괴 — 다음 도전에 그 위험이 있을 때만 · 한 단계에 둘이 함께 서지 않는다 · 값만 경고 색 · 실패 줄은 없다(나머지다) ·
        //   담금질이 붙으면 「본 − 막은 몫」(본 = `baseDown` · `baseDestroy` · 막은 몫 = 찍힌 두 정수 % 의 차 · 초록 · 0 이면 흐리게) (R530 · ADR-1254)
        for (const [lab, base, net] of [[t('fg.downLab'), us.baseDown, us.downChance], [t('fg.breakLab'), us.baseDestroy, us.destroyChance]]) {
            if (!can || !(base > 0)) continue;
            const cut = pend?.effect === 'guard' ? pctN(base) - pctN(net) : null;
            rows.appendChild(el('div', 'fg-up-cmp', `<span class="lab">${lab}</span><b class="risk">${pct(cut != null ? base : net)}</b>`
                + (cut != null ? `<i>−</i><b class="nx${cut ? '' : ' same'}">${cut}%</b>` : '')));
        }
        work.appendChild(rows);
        // ④ 비용 = 건설 · 연구소와 같은 재료 칸(`matTile` — 골드는 필요 수 · 재료는 필요/보유 · 모자라면 붉다) · 줄 오른쪽 끝 [강화] (ADR-0973)
        //   상한이면 칸이 빠지고 버튼이 상한 문구로 잠긴다
        const act = el('div', 'fg-up-act');
        if (can) act.appendChild(bindMatTips(el('div', 'cn-mats', [{ res: 'gold', need: us.cost, have: us.gold },
            ...us.mats.map(m => ({ res: m.id, need: m.need, have: m.have }))].map(matTile).join(''))));
        // 대장간을 안 지었으면 흐리고(눌린다) 누르면 지을 랭크를 말한다 (§13-1 잠긴 자리 · ADR-0308)
        //   자리 = 재료 칸 줄 오른쪽 끝(ADR-1313 · ~~제목 줄 ADR-1163~~) — 데스크톱 · 모바일 같은 버튼 하나
        const go = el('button', `btn primary lg fg-go-foot${us.open ? '' : ' dim'}`, us.cost == null ? t('fg.upMax', { up: us.up }) : t('fg.go'));
        go.disabled = us.open && !us.canUpgrade;
        go.onclick = () => {
            if (!us.open) { flashNeed('upgrade_item'); return; }
            forgeUpgradeGo(it);
        };
        act.appendChild(go);
        work.appendChild(act);
    }
    wrap.appendChild(work);
    fgFlows(wrap);
    p.appendChild(wrap);
}

/** 강화 칸 판 사이 순서 표지 — 장비 › 담금질 › 강화 · 겹갈매기 · 판 경계 위에 떠 있다(판 폭은 그대로 · 모바일은 안 선다) (ADR-1152 · 1156) ·
 *  인챈트 칸은 판 둘이라 표지 하나(`n = 1` · ADR-1314) */
function fgFlows(wrap, n = 2) {
    for (const c of ['c2', 'c3'].slice(0, n)) { const f = el('span', `fg-up-flow ${c}`); f.setAttribute('aria-hidden', 'true'); wrap.appendChild(f); }
}

/** 대장간 판에서 옵션 줄 글의 레벨 — 낀 영웅(없으면 고른 영웅)의 레벨 · 레벨당 옵션 합계가 이 레벨로 선다 (ADR-0954) */
const forgeLevelOf = it => (G.heroes.find(x => Object.values(x.equipped ?? {}).includes(it.uid)) ?? heroById(state.heroUid))?.level ?? null;

/**
 * 대장간 왼쪽 장비 판 — 강화 · 인챈트가 같이 쓴다 (ADR-0979 · ADR-1140 · ADR-1293).
 * 아이템 칸 — 옵션을 hover 툴팁과 **같은 꼴로 나열**한다(같은 함수 `tipCard` 의 내용 · 툴팁 창의 테두리 · 그림자는 안 입는다) · 툴팁과 같은 폭 ·
 *   그림은 왼쪽 위에 작게(희귀도 색 테두리) — 머리글 · 이름이 그 오른쪽 [2026-10-30 사용자 지시 · ADR-0979].
 *   머리글 줄은 종류 · 레벨만 — 「착용 중」 · 「이 아이템」 글은 안 단다(2026-10-30 사용자 「착용중표시를 빼버려」) · 레벨당 옵션 합계 = 낀 영웅(없으면 고른 영웅)의 레벨(ADR-0954)
 */
function forgeItemBoard(it) {
    const card = tipCard(it, '', [], null, { level: forgeLevelOf(it) });
    card.classList.add('fg-up-card');
    const hd = el('div', 'fg-up-hd');
    // 그림 오른쪽 아래 = 아이템 레벨 — 가방 칸과 같은 배지(`.inv-lv`) [2026-10-30 사용자 「그림에 레벨 넣어줘」]
    const ic = el('span', 'fg-up-ic', `${itemImg(it)}<span class="inv-lv">${t('ch.itemLv', { n: it.ilvl })}</span>`);
    ic.style.borderColor = rarity(it.rarity).color;
    const tx = el('div', 'fg-up-hdtx');
    // 그림 오른쪽 = 위에 종류 · 레벨(오른쪽 위) · 아래에 이름(그림 아랫변에 맞춘다) [2026-10-30 사용자 지시]
    tx.append(card.querySelector('.tip-head'), card.querySelector('.tip-name'));
    hd.append(ic, tx);
    card.prepend(hd);
    // 판 셋 — 같은 폭 · 판마다 위에 제목 띠 (마스터리 판과 같은 돌판 · ADR-1140)
    const col = el('div', 'fg-up-tipcol fg-board');
    col.appendChild(el('div', 'fg-board-hd', t('fg.board.gear')));
    col.appendChild(card);
    return col;
}

/** [인챈트] — 굴려 저장한다. 첫 인챈트는 붙은 줄을 플래시로 말하고, 다시 굴리면 카드 줄에 `»` + 새 옵션 카드가 뜬다(플래시 없음) (SCREEN_DESIGN §8-2 · ADR-1293 · 1314) */
function forgeEnchantGo(it) {
    const r = SYS.game.enchantItem(G, it.uid);
    if (!r.ok) { flashErr('fg', r.err, 'enchant'); render(); return; }
    save();
    if (r.applied) flash('fg.ench.added', { line: affixText(r.line, it.slot, forgeLevelOf(it)) });
    render();
}
/** [선택] — 원래 줄 · 새 줄 중 하나를 남긴다 · 비용 없음 */
function forgeEnchantPick(it, takeNew) {
    const r = SYS.game.enchantPick(G, it.uid, takeNew);
    if (!r.ok) { flashErr('fg', r.err); render(); return; }
    save();
    flash(takeNew ? 'fg.ench.took' : 'fg.ench.kept');
    render();
}

/**
 * 인챈트 칸 — 판 둘 (SCREEN_DESIGN §8-2 · ADR-1314 · ~~판 셋 ADR-1293~~ · 기획 item_design §8 · R553).
 * 왼쪽 장비 판(`forgeItemBoard` · 강화 탭과 같은 1/3) | 오른쪽 **인챈트**(2/3 — 옛 옵션 판 + 작업 판):
 *   ① 옵션 카드 줄 — 평소엔 `현재 옵션` 카드 하나 · 고르기 대기면 그 오른쪽에 `»` + `새 옵션` 카드(카드마다 [유지] · [선택])
 *   ② `후보 옵션` n ③ 바닥 줄 = 재료 칸(골드 · 최하급 가루) + 오른쪽 끝 [인챈트](ADR-1313). 일반 · 매직이면 「레어 이상만」 한 줄.
 * 판정 · 비용 · 후보 수는 `game.enchantState` 가 낸다 — 렌더러는 세지 않는다 (ui 원칙 2)
 */
function forgeEnchant(p) {
    const it = itemOf(state.forgeItem), es = it ? SYS.game.enchantState(G, it.uid) : null;
    const wrap = el('div', 'fg-up fg-en-up');
    if (!it || !es) {
        // 고른 장비가 없으면 판 둘이 제목만 선다 — 강화와 같다 (ADR-1168 · 1171)
        const col = el('div', 'fg-up-tipcol fg-board');
        col.append(el('div', 'fg-board-hd', t('fg.pick')), el('div', 'fg-up-pick', t('fg.pick')));
        const work = el('div', 'fg-up-work fg-board fg-en');
        work.append(el('div', 'fg-board-hd', t('fg.board.ench')), el('div', 'fg-up-pick', t('fg.pick')));
        wrap.append(col, work);
        fgFlows(wrap, 1);
        p.appendChild(wrap);
        return;
    }
    wrap.appendChild(forgeItemBoard(it));
    const lv = forgeLevelOf(it), lineText = a => affixText(a, it.slot, lv);
    const work = el('div', 'fg-up-work fg-board fg-en');
    work.appendChild(el('div', 'fg-board-hd', t('fg.board.ench')));
    if (!es.eligible) work.appendChild(el('div', 'fg-up-none', t('fg.ench.rareOnly')));
    else {
        // ① 옵션 카드 줄 — 현재 옵션 · (고르기 대기면) » 새 옵션 — 같은 꼴 · 같은 폭 · 카드 아래 [유지] · [선택] (ADR-1314 · 카드 제목은 ADR-1301)
        const cards = el('div', `fg-en-cards${es.pending ? '' : ' one'}`);
        const optCard = (affix, takeNew) => {
            const card = el('div', 'fg-en-card');
            card.appendChild(el('span', 'fg-en-hd', t(takeNew ? 'fg.ench.new' : 'fg.ench.current')));
            card.appendChild(el('span', `fg-en-txt${affix ? '' : ' none'}`, affix ? lineText(affix) : t('fg.ench.none')));
            if (es.pending) {
                const pick = el('button', `btn sm${takeNew ? ' primary' : ''}`, t(takeNew ? 'fg.ench.pick' : 'fg.ench.keep'));
                pick.onclick = () => forgeEnchantPick(it, takeNew);
                card.appendChild(pick);
            }
            return card;
        };
        cards.appendChild(optCard(es.line?.a, false));
        if (es.pending) {
            const arrow = el('span', 'fg-en-arrow');   // 판 사이 순서 표지와 같은 주황 겹갈매기 `»`
            arrow.setAttribute('aria-hidden', 'true');
            cards.append(arrow, optCard(es.pending, true));
        }
        work.appendChild(cards);
        // ② 후보 옵션 수 — 강화의 확률 줄과 같은 「이름 · 값」 꼴
        const rows = el('div', 'fg-up-rows');
        rows.appendChild(el('div', 'fg-up-cmp', `<span class="lab">${t('fg.ench.options')}</span><b>${es.options}</b>`));
        work.appendChild(rows);
        // ③ 바닥 줄 = 강화와 같은 재료 칸(`matTile` — 골드는 필요 수 · 가루는 필요/보유 · 모자라면 붉다) + 오른쪽 끝 [인챈트] (ADR-0973 · 1313)
        const act = el('div', 'fg-up-act');
        act.appendChild(bindMatTips(el('div', 'cn-mats', [{ res: 'gold', need: es.cost.gold, have: es.gold }, { res: 'dust', need: es.cost.dust, have: es.dust }].map(matTile).join(''))));
        //   대장간을 안 지었으면 흐리고(눌린다) 누르면 지을 랭크를 말한다 · 고르기 대기면 「선택 대기」로 잠긴다
        const go = el('button', `btn primary lg fg-go-foot${es.open ? '' : ' dim'}`, es.pending ? t('fg.ench.wait') : t('fg.ench.go'));
        go.disabled = es.open && !es.can;
        go.onclick = () => {
            if (!es.open) { flashNeed('enchant'); return; }   // 인챈트 = 대장간 r6 (R566)
            forgeEnchantGo(it);
        };
        act.appendChild(go);
        work.appendChild(act);
    }
    wrap.appendChild(work);
    fgFlows(wrap, 1);
    p.appendChild(wrap);
}

/**
 * 상점 탭 — 상단 · 교역소 · 특수상단 (SCREEN_DESIGN §8-3 · 기획 base_expedition_design §2-6).
 * **탭 이름은 「상점」(활동), 패널 머리는 「상단」(장소 — `dp.post.trade`)** 으로 갈린다 — 대장간(§8-2)는 탭 이름도 장소다(ADR-0190).
 * **맨 위에 영웅 띠**(캐릭터 탭과 같은 패널 · 같은 「고른 영웅」 — ADR-0359) · 가운데 단 = 구매 | 판매 | 교역소 위 · 특수상단 아래 · 맨 아래 아이템창.
 * 방문 시계 · 장비 목록 · 무엇이 열렸나는 `game.shopState` 가 낸다 — 화면은 판정을 하나도 안 한다(ui 원칙 2).
 * 교역소는 `shopTradeState`·`shopTradeBuy`를 쓴다. 특수상단 물건은 미정이라 `?` 칸 셋만 선다(ADR-0782).
 */
/** 판매 목록에 올리고 내린다 — 선택만 바꾸며 골드·재고는 [판매]에서 정산한다. */
function toggleShopSell(it) {
    hideTip();
    if (state.shopSell.has(it.uid)) state.shopSell.delete(it.uid);
    else {
        const v = SYS.game.shopSellPreview(G, [it.uid]);
        if (v.err === 'unbuilt') { flashNeed('shop'); return; }
        if (v.err) { flash(`td.sell.err.${v.err}`); return; }
        state.shopSell.add(it.uid);
    }
    render();
}

/** 구매 오른쪽 판매 패널 — 선택한 장비·개별 가격, 총액과 실행 버튼. */
function shopSellPanel() {
    const p = el('div', 'panel td-sale');
    const head = helpHeading('h2', '', t('td.sell'), 'shop_sell', { n: D.balance.shop_sell_divisor });
    const clear = el('button', 'btn sm', t('td.sell.clear'));
    clear.disabled = !state.shopSell.size;
    clear.onclick = () => { state.shopSell.clear(); render(); };
    head.appendChild(clear);
    p.appendChild(head);
    const v = SYS.game.shopSellPreview(G, [...state.shopSell]);
    const body = el('div', 'box-body td-sale-body');
    body.dataset.keep = 'shop-sell';
    if (!v.n) body.appendChild(el('div', 'td-sale-empty muted', t('td.sell.empty')));
    else {
        const grid = el('div', 'td-sale-grid');
        for (const x of v.items) {
            const it = itemOf(x.uid);
            const slot = el('div', 'td-slot');
            const cell = el('button', 'inv-cell filled');
            cell.type = 'button';
            cell.dataset.sellUid = it.uid;
            cell.style.borderColor = rarity(it.rarity).color;
            cell.setAttribute('aria-label', `${t('td.sell.remove')}: ${L(it.name)}`);
            const up = upShown(it);
            cell.innerHTML = `<span class="inv-icon">${itemImg(it)}</span>`
                + (up ? `<span class="inv-up">+${up}</span>` : '')
                + `<span class="inv-lv">${t('ch.itemLv', { n: it.ilvl })}</span>`;
            bindTip(cell, it);
            cell.onclick = () => toggleShopSell(it);
            slot.append(cell, el('div', 'td-price', `${x.gold.toLocaleString()} G`));
            grid.appendChild(slot);
        }
        body.appendChild(grid);
    }
    p.appendChild(body);
    const bar = el('div', 'td-buy td-sale-total', `<span class="td-buy-n">${t('td.sell.count', { n: v.n })}</span><span class="td-price">${v.gold.toLocaleString()} G</span>`);
    const open = SYS.game.hasFeature(G, 'shop');
    const sell = el('button', `btn sm primary${open ? '' : ' dim'}`, t('td.sell'));
    sell.disabled = !v.n;
    sell.onclick = () => {
        const r = SYS.game.shopSell(G, [...state.shopSell]);
        if (r.ok) { state.shopSell.clear(); save(); flash('td.sell.done', { n: r.n, g: r.gold.toLocaleString() }); }
        else if (r.err === 'unbuilt') flashNeed('shop');
        else flash(`td.sell.err.${r.err}`);
        render();
    };
    bar.appendChild(sell);
    p.appendChild(bar);
    return p;
}

/* 판매 줄을 왼쪽 구매 사기 줄과 같은 높이에 세운다 [2026-11-24 사용자 지시 · §8-3 · ADR-1366] — 사기 줄은 목록과 함께 패널 가운데에 서서
   자리가 패널 높이를 따라 간다. 그린 뒤 두 줄의 아랫변 차이만큼 판매 줄 아래를 띄우고, 구매 패널 크기가 바뀌면(글꼴 · 창) 다시 잰다.
   두 패널이 나란하지 않은 모바일 배치는 그대로 둔다 */
let shopSaleWatch = null;
function alignShopSale(page) {
    shopSaleWatch?.disconnect();
    shopSaleWatch = null;
    const stock = page.querySelector('.td-stock'), buy = stock?.querySelector('.td-goods > .td-buy'), sale = page.querySelector('.td-sale-total');
    if (!buy || !sale || isMobileLayout()) return;
    const fit = () => {
        if (!sale.isConnected) return;
        sale.style.marginBottom = '';
        const b = buy.getBoundingClientRect(), s = sale.getBoundingClientRect();
        const k = s.height / sale.offsetHeight || 1;   // 보이는 px ÷ 설계 px — 메인 `zoom` 아래 (src/ui/README 「메인은 한 번 더 줄인다」)
        const gap = (s.bottom - b.bottom) / k;
        if (gap > 0) sale.style.marginBottom = `${gap}px`;
    };
    shopSaleWatch = new ResizeObserver(fit);
    shopSaleWatch.observe(stock);
    shopSaleWatch.observe(buy.parentNode);
}

function renderShop(main) {
    const S = SYS.game.shopState(G, now());
    // 앱 시계가 이것과 비교해 다시 그릴 순간을 잰다(`shopTick`) — 특수상단이 오고 가는 순간 · 상단 무료 교체가 열리는 순간
    state.shopShown = { cycle: S.cycle, here: S.here, freeAt: S.freeAt, free: S.free };
    // 고른 칸은 **그 목록의 것**이다 — 목록 번호(`list` — [교체]마다 바뀐다 · ADR-0648)가 바뀌면 풀린다 (§8-3)
    if (state.shopSel && state.shopSel.cycle !== S.list) state.shopSel = null;
    // 원정 정산·분해·잠금 뒤에도 실제로 보관 중이며 팔 수 있는 장비만 목록에 남긴다.
    const stored = new Set([...(G.stash ?? []), ...G.bags.flat()]);
    for (const uid of state.shopSell) {
        const it = itemOf(uid);
        if (!stored.has(uid) || !it || it.locked || SYS.game.shopSellGold(it) === null) state.shopSell.delete(uid);
    }

    // 세로 3단 — 영웅 띠 / 구매 · 판매 · 교역소와 특수상단 / 아이템창 (§8-3).
    const h = heroById(state.heroUid);
    const page = el('div', 'char-stack page c-shop');
    // 영웅 띠 [2026-09-25 사용자 지시 · §8-3 · §5 · ADR-0359] — 클릭은 캐릭터 탭과 같은 「고른 영웅」이고, 그 영웅이 상단 장비 칸 툴팁의 비교 상대다.
    //   툴팁은 켠다 — 캐릭터 탭 띠가 끈 이유(아래 칸이 같은 값을 든다 · ADR-0116)가 여기엔 없다. 해고 · 순서 바꾸기는 캐릭터 탭 띠에만(§5)
    page.appendChild(heroStrip(pickHero));
    const band = el('div', 'cols c-shop-band');
    const p = el('div', 'panel td-stock');
    // 제목 「구매」 바로 오른쪽 `?` — 교체 규칙 두 문장(편성 탭 소제목 `?` 와 같은 표시 · ADR-0464 · ADR-0648)
    const head = el('h2', '', `<span>${t('td.buy')}</span>`);
    head.firstChild.appendChild(helpMark('td.buy', () => t('td.reroll.help', { h: D.balance.shop_refresh_hours })));
    // 제목 줄 오른쪽 끝 [교체] — 고른 영웅의 레벨로 무료 교체 · 쿨다운 동안 비활성 (§8-3 · ADR-1016).
    //   버튼은 행동과 값만 · 바로 왼쪽에 고른 영웅의 이름 · 레벨 글자(ADR-0965) · 무료가 닫혀 있으면 그 왼쪽에 남은 시간 — 앱 시계가 글자만 간다(`shopTick` · 선술집 `tv-wait` 와 같은 글자)
    const roll = el('span', 'td-roll');
    if (!S.free) roll.appendChild(el('span', 'tv-wait', tavernWaitText(S.freeAt - now())));
    if (h) roll.appendChild(el('span', 'td-roll-who', t('td.reroll.who', { name: L(h.name), lv: h.level })));
    const rr = el('button', `btn sm${S.open ? '' : ' dim'}`, t('td.reroll.free'));
    rr.disabled = S.open && !S.free;
    rr.onclick = () => {
        if (!S.open) { flashNeed('shop'); return; }
        const r = SYS.game.shopReroll(G, S.list, now(), h?.uid);
        if (r.ok) { state.shopSel = null; save(); } else flash('td.err.' + (r.err === 'missing' ? 'stale' : r.err));
        render();
    };
    roll.appendChild(rr);
    head.appendChild(roll);
    p.appendChild(head);
    // 박스 (ADR-0097) — 제목은 서 있고 본문이 스크롤한다. 두 패널이 스크롤 자리를 따로 든다
    const body = el('div', 'box-body td-body');   // 목록이 패널 가운데에 선다 (§8-3 · 2026-09-30)
    body.dataset.keep = 'shop';

    // 탭 없이 장비 목록 하나 [2026-09-30 사용자 지시 「장비와 재료 탭 삭제」] — 오른쪽 열 맨 위에 정해진 물약 셋(2026-09-28) ·
    //   그 아래 스킬북 셋 [2026-09-29 사용자 지시 · §8-3 · 물약 ↔ 책 줄 2026-10-30 · ADR-0952 · 2026-11-15 ~~도안~~ → 책 · ADR-1198]
    body.appendChild(shopGoods(S.equip.map(equipGood), 'equip', S.list, S.potions.map(potionGood), S.books.map(bookGood)));

    p.appendChild(body);
    band.append(p, shopSellPanel());

    // 상점 열 오른쪽 반 — 위 교역소 · 아래 특수상단이 높이를 반씩 나눈다 (2026-10-30 사용자 「특수상단자리를 위아래 반으로 나눠서 위에다가 교역소」 · §8-3 · ADR-0960)
    const side = el('div', 'c-shop-stack');
    // 교역소 — 받을 재료를 고른 뒤 다른 재료의 구매 줄로 지불한다(ADR-1017) · 재료 칸 아래에 값이 늘 선다(가격표 · ADR-1303).
    const tp = el('div', 'panel td-trade');
    const tpHead = helpHeading('h2', '', t('td.trade'), 'trade');
    tp.appendChild(tpHead);
    const tpBody = el('div', 'box-body td-body');
    tpBody.dataset.keep = 'shop-tr';
    if (!S.trade) {
        tpBody.classList.add('lock-host');
        tpBody.appendChild(lockVeil('shop_trade'));
    } else tpBody.appendChild(shopTradeGoods(tpHead));
    tp.appendChild(tpBody);
    side.appendChild(tp);

    /* 특수상단 — **따로 선 패널**이다(ADR-0243) · 상점 열 오른쪽 반의 아래(ADR-0960). 상인이 **와 있을 때만** 카드가 선다. 없으면 「다음 상인까지」 한 줄이
       자리를 지킨다(§4-1 「값은 항상 찍는다」). ⚠ 남은 시간은 정보다 — 빨강 · 깜빡임 같은 재촉 연출을 안 붙이고
       지나간 상인도 세지 않는다 (기획 §2-6 의 방치형 계약) */
    const sp = el('div', 'panel');
    sp.appendChild(helpHeading('h2', '', `${t('td.special')} <small class="todo-badge">${t('todo.badge')}</small>`, 'special'));
    const spBody = el('div', 'box-body');
    spBody.dataset.keep = 'shop-sp';
    // 특수상단 방문은 상단 랭크가 연다 — 안 열렸으면 본문 위에 잠김 베일(자물쇠 + 「상단 n랭크 필요」) · 선술집 의뢰 · 도박장과 같다 (R137 · §13-1)
    if (!S.special) {
        spBody.classList.add('lock-host');
        spBody.appendChild(lockVeil('shop_special'));
    }
    else if (S.here) {
        const card = el('div', 'td-card');
        // 상인 이름 — 한 명(⚠임시 · ADR-1303)
        card.appendChild(el('div', 'td-card-h', `<b>${L(M.TRADE.special.who)}</b>${shopClock(S)}`));
        // 물건 칸 — 물건이 정해지지 않아 `?` 만 든 빈 네모다 · 고를 수 없고 가격 · 툴팁 · 사기 줄이 없다 (§8-3 · ADR-0782)
        const unk = el('div', 'td-grid');
        for (let i = 0; i < M.TRADE.special.slots; i++) unk.appendChild(el('div', 'td-slot', '<div class="inv-cell td-unknown">?</div>'));
        card.appendChild(unk);
        spBody.appendChild(card);
    } else spBody.appendChild(el('div', 'td-away', shopClock(S)));
    sp.appendChild(spBody);
    side.appendChild(sp);
    band.appendChild(side);
    page.appendChild(band);
    // 상단의 보관 칸은 클릭하면 판매 목록에 올린다. Ctrl 이동·분해함은 공통 조작을 따른다.
    page.appendChild(itemsPanel(h, { onPick: toggleShopSell, selUids: state.shopSell }));
    main.appendChild(page);
    alignShopSale(page);
}

/**
 * 교역소 재료 칸과 지불 줄 — 가격·보유·가능 여부는 게임 시스템이 낸다.
 * 칸 아래 **가격** — 한 번 구매의 골드 값 `n G` 하나(`items[].gold` — 받을 재료마다 하나 · 재료로 낼 수는 고른 뒤 지불 칸 · ADR-1310).
 * 고르기 전부터 서고 부족 빨강은 안 쓴다(지불 칸의 몫) · 넷이 패널 폭을 고르게 나눈다 (ADR-1303 · R557)
 * **지불 줄은 늘 다섯 칸**(재료 넷 + 골드) — 칸을 눌러 낼 것을 고르고 지불 줄 오른쪽 끝 [구매] 하나로 산다 · 칸 수가 늘 같아 재료 칸이 안 움직인다 (ADR-1310 · R558)
 * **싼 재료**(`items[].deal` — 회차마다 하나)는 따로 표시하지 않는다 — 칸 아래 · 지불 칸에 그 회차의 값이 그대로 찍힐 뿐(색 · ▼ · 글자 없음 · ADR-1310)
 * 고른 재료 × 받는 수는 **제목 줄 오른쪽**(`head`) — 패널이 높이 반 칸(ADR-0960)이라 본문에 두면 값 줄만큼 [구매]가 밀려난다
 */
function shopTradeGoods(head) {
    const S = SYS.game.shopTradeState(G, state.shopTrade, now());
    state.shopTrade = S.id;
    const goods = el('div', 'td-goods td-trade-goods');
    const grid = el('div', 'td-grid td-post');
    for (const x of S.items) {
        const col = el('div', 'td-trade-col');
        const cell = matCell(x);
        cell.classList.add('td-trade-item');
        if (x.id === S.id) cell.classList.add('td-picked');
        cell.dataset.tradeId = x.id;
        cell.setAttribute('role', 'button');
        cell.setAttribute('tabindex', '0');
        cell.setAttribute('aria-label', resName(x.id));
        cell.setAttribute('aria-pressed', String(x.id === S.id));
        cell.onclick = () => { state.shopTrade = S.id === x.id ? null : x.id; render(); };
        cell.onkeydown = e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cell.click(); }
        };
        col.append(cell, el('div', 'td-price td-trade-price', `${x.gold.toLocaleString()} G`));
        grid.appendChild(col);
    }
    goods.appendChild(grid);
    // 지불 줄 — **늘 다섯 칸**: 재료 넷(위 줄과 같은 순서) + 골드 [2026-11-23 사용자 「5개로 만들어서 갯수정하게하고 구매버튼은 1개로」 · ADR-1310]
    //   고르기 전에는 그림 + `—` · 고른 재료 자기 칸은 흐린 그림 + `—`(같은 재료로는 못 산다) · 낼 수 있는 칸을 누르면 낼 것을 고른다(파란 테두리)
    //   칸 수 · 자리가 늘 같아 고르기 전 · 뒤 재료 칸이 안 움직인다 · 고른 지불은 다른 재료로 바꿔 골라도 남는다(그 재료 자신이 되면 풀린다)
    if (state.shopTradePay === S.id) state.shopTradePay = null;
    const byPay = Object.fromEntries(S.offers.map(o => [o.pay, o]));
    const offers = el('div', 'td-trade-offers');
    for (const pay of [...S.items.map(x => x.id), 'gold']) {
        const o = byPay[pay] ?? null, gold = pay === 'gold', icon = M.materialIcon(pay);
        const row = el('div', `td-trade-offer${o ? '' : ' off'}${pay === S.id ? ' self' : ''}${o && state.shopTradePay === pay ? ' td-picked' : ''}`);
        row.dataset.tradePay = pay;
        row.title = resName(pay);
        if (gold) row.appendChild(el('span', 'td-trade-icon res-gold', M.RES_ART.gold));
        else if (icon) {
            const img = el('img', 'td-trade-icon');
            img.src = icon; img.alt = '';
            row.appendChild(img);
        }
        const price = el('span', `td-price${!o ? ' muted' : o.canBuy ? '' : ' no'}`,
            !o ? '—' : gold ? `${o.cost.toLocaleString()} G` : `${o.cost.toLocaleString()} / ${o.have.toLocaleString()}`);
        if (o) price.title = t('td.trade.cost', { cost: o.cost.toLocaleString(), have: o.have.toLocaleString() });
        row.appendChild(price);
        if (o) {
            row.setAttribute('role', 'button');
            row.setAttribute('tabindex', '0');
            row.setAttribute('aria-pressed', String(state.shopTradePay === pay));
            row.onclick = () => { state.shopTradePay = state.shopTradePay === pay ? null : pay; render(); };
            row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); } };
        }
        offers.appendChild(row);
    }
    // 지불 줄 오른쪽 끝 [구매] 하나 [2026-11-23 사용자 「구매버튼을 아래로 내려줘도」] — 낼 칸 바로 옆 · 받을 재료와 낼 것을 둘 다 골라야 켜진다
    //   지불 칸 밑에 따로 줄을 두지 않는다 — 패널이 높이 반 칸(ADR-0960)이라 본문 세로 여유가 거의 없어 버튼이 잘린다(ADR-1210 의 그 문제)
    const pay = el('div', 'td-trade-pay');
    pay.appendChild(offers);
    goods.appendChild(pay);
    // 제목 줄 오른쪽 — 받을 재료 × 받는 수(무엇을 사는지)
    if (S.id) head.appendChild(el('span', 'td-trade-target', `${resName(S.id)} ×${S.n.toLocaleString()}`));
    const chosen = S.id && state.shopTradePay ? byPay[state.shopTradePay] ?? null : null;
    const buy = el('button', 'btn sm primary td-trade-go', t('td.buy'));
    buy.disabled = !chosen?.canBuy;
    if (chosen) buy.setAttribute('aria-label', t('td.trade.buy', { name: resName(S.id), pay: resName(chosen.pay) }));
    buy.onclick = () => {
        if (!chosen) return;
        const r = SYS.game.shopTradeBuy(G, S.id, chosen.pay, now());
        if (r.ok) {
            save();
            flash(r.pay === 'gold' ? 'td.trade.boughtGold' : 'td.trade.bought', { name: resName(r.id), n: r.n, pay: resName(r.pay), cost: r.cost.toLocaleString() });
        }
        else if (r.err === 'unbuilt') flashNeed('shop_trade');
        else flash(`td.trade.err.${r.err}`);
        render();
    };
    pay.appendChild(buy);
    return goods;
}

/**
 * 상점 탭의 시계 (SCREEN_DESIGN §8-3 · ADR-0223) — 앱 시계(`expTick`)가 이 탭을 보는 동안 부른다.
 * 방문이 바뀌는 순간(상인이 오거나 떠남 — 회차가 넘어가면 장비 목록도 갈린다) **다시 그리고**, 그 밖에는
 * 남은 시간 **글자만** 갈아 끼운다 — 계정 버튼 · 관전 중 자원 숫자와 같은 장치다(통째로 다시 그리면 올려 둔 툴팁이 걷힌다)
 */
function shopTick(at) {
    const v = SYS.game.shopVisit(G, at);
    const shown = state.shopShown;
    if (!shown || shown.cycle !== v.cycle || shown.here !== v.here) { render(); return; }
    // 교체 쿨다운이 끝나면 다시 그려 버튼을 켠다(손이 바쁘면 다음 빈 눈금 · `tavernTick` 과 같다 · ADR-1016)
    if ((at >= shown.freeAt) !== shown.free) { if (handBusy()) clockRender = true; else render(); return; }
    const txt = shopClockText(v);
    for (const n of document.querySelectorAll('.td-clock')) if (n.textContent !== txt) n.textContent = txt;
    const wait = tavernWaitText(shown.freeAt - at);
    for (const n of document.querySelectorAll('.td-roll .tv-wait')) if (n.textContent !== wait) n.textContent = wait;
}

/** 남은 시간 글자 — 와 있으면 떠나기까지, 없으면 다음 상인까지. 앱 시계가 **이 글자만** 갈아 끼운다(`shopTick`) */
const shopClockText = v => t(v.here ? 'td.leave' : 'td.next', { t: fmtDuration(v.remainMs) });
const shopClock = v => `<span class="td-clock">${shopClockText(v)}</span>`;

/** 칸 하나가 드는 것 — 장비는 굴린 아이템(`shopState.equip`) · `locked` = 안 열린 줄의 칸(상단 랭크 · ADR-0952) */
const equipGood = ({ item, gold, sold, locked }) => ({ item, gold, sold, locked, name: L(item.name), color: rarity(item.rarity).color });
/** 물약 칸 — `shopState.potions`(정해진 셋 · 매진 없음) · 이름은 `potion.csv` */
const potionGood = x => { const p = D.potions.find(r => r.id === x.id); return { potion: x, gold: x.gold, name: p ? L({ ko: p.ko, en: p.en, zh: p.zh }) : x.id, color: null }; };
/** 스킬북 칸 — `shopState.books`(목록마다 굴린 책 · 한 권씩 매진 · 가진 책도 산다 — 쌓인다 · ADR-0460 · ADR-1198) · 이름은 스킬 이름 (ADR-0423) */
const bookGood = x => ({ book: x, gold: x.gold, sold: x.sold, locked: x.locked, name: L(skillInfo(x.id).name), color: null });
/** 안 열린 줄의 칸 — 빈 칸 + 회색 닫힌 자물쇠 · 올리면 그 칸을 여는 건물 랭크 한 줄(영웅 띠 잠긴 칸과 같은 `tip-mini` · ADR-0913) · 고를 수 없다 ·
 *  그림 · ilvl · 가격은 안 선다 — 가격 자리는 비워 줄 높이를 지킨다 (§8-3 · ADR-0952) */
function shopLockSlot() {
    const txt = needText('shop_rows');
    const slot = el('div', 'td-slot');
    const c = el('div', 'inv-cell td-lock', lockIcon(true));
    bindTipNode(c, () => el('div', 'tip-card tip-mini', `<div class="tip-name">${txt}</div>`));
    c.setAttribute('aria-label', txt);
    slot.appendChild(c);
    slot.appendChild(el('div', 'td-price', '&nbsp;'));
    return slot;
}

/**
 * 의뢰 목표 한 줄 — **종류 × 어휘마다 틀 하나**(`cm.goal.<kind>.<axis>` · 옛 몬스터 등급 카드는 `cm.goal.kill.grade.<ref>`)에 대상 이름과 수를 채운다 (§14 · ADR-1068 · R457).
 * 대상 이름은 데이터다 — 장(`chapter.csv`) · 종족(`monster_type.csv` — 검증을 지난 `SYS.commission.races`) · 장소(`placeName` — 그 장소의 첫 칸 행) ·
 *   몬스터 · 희귀도(`M.RARITY`) · 재료(`D.labMaterials`) · 부위 갈래(`cm.part.*`) · 강화 단계(수 그대로)
 */
function commissionGoal(c) {
    const name = c.axis === 'chapter' ? chapterOf(c.ref)?.name
        : c.axis === 'race' ? SYS.commission.races.find(r => r.id === c.ref)?.name
        : c.axis === 'place' ? (D.placeCells?.[c.ref]?.[0] ? placeName(D.placeCells[c.ref][0]) : null)
        : c.axis === 'monster' ? monsterName(c.ref)
        : c.axis === 'rarity' || c.axis === 'rarity_min' ? M.RARITY[c.ref]
        : c.axis === 'mat' ? D.labMaterials.find(m => m.id === c.ref)
        : null;
    const label = name ? L(name) : c.axis === 'part' ? t(`cm.part.${c.ref}`) : c.axis === 'up_min' ? String(c.ref) : '';
    const key = c.axis === 'grade' ? `cm.goal.${c.kind}.grade.${c.ref}` : `cm.goal.${c.kind}.${c.axis}`;
    return t(key, { t: label, n: c.need.toLocaleString() });
}

/**
 * 의뢰 카드 — 죄종 칩이 첫인상이고 옆이 **의뢰 등급 칩**(일반 · 매직 · 레어 — 아이템 희귀도 색), 그 아래가 목표 문장(미션이 동사로 든다) · 골드다.
 * 설명 줄은 달지 않는다 — 무엇이 목표를 채우는지는 도움말(`exp.commission.note`)이 든다 (§14 · ADR-0225).
 * **받은 카드는 제자리에서 진행 중이 된다** [2026-09-24 · ADR-0352] — 진행 막대 + 센 수 / 목표 · 다 채웠으면 [수령] · 아니면 [포기](두 번 — §3).
 * 판정(받을 수 있나 · 다 채웠나)은 `commissionState` 가 낸다 — 카드는 `canTake` · `done` 을 읽기만 한다. 명성은 안 찍는다(보류).
 * **종류 · 등급 이름은 CSV 의 `_kr`/`_en` 쌍**이라 `L()` 로 푼다
 */
function commissionCard(c, CS) {
    // 등급은 **윗변 색으로만** 읽힌다 — 글자 칩을 안 단다(영웅 등급과 같은 말투 · ADR-1143) (§14 · ADR-1161)
    const card = el('div', `cm-card k-${c.kind} g-${c.grade}${c.taken ? ' taken' : ''}${c.done ? ' done' : ''}`);
    card.dataset.commission = c.no;
    // 첫 줄 = 죄종 칩(관전 유닛 카드와 같은 생김새) · 등급 칩 (§14 · ADR-1068 · R457) — 미션 이름은 안 단다 · 미션은 목표 문장의 동사가 든다 (ADR-1083)
    const sin = M.SINS[c.sin];
    const sinChip = sin ? `<span class="sin-chip cm-sin" style="color:${sin.color}">${L(sin)}</span>` : '';
    //   골드는 **첫 줄 오른쪽 끝** — 바닥 보상 줄을 걷고 올렸다 (§14 · ADR-1153)
    card.appendChild(el('div', 'cm-kind', `${sinChip}<span class="cm-gold">${c.gold.toLocaleString()} G</span>`));
    const goal = commissionGoal(c);
    // 목표는 한 줄 — 넘치면 말줄임이고 올리면 전문 (§14 · ADR-1169)
    const goalEl = el('div', 'cm-goal', goal);
    goalEl.title = goalEl.textContent;
    card.appendChild(goalEl);
    // 진행 막대는 **받기 전에도 선다**(0 / 목표 수) — 카드마다 같은 줄이라 받으면 막대만 차오른다 (§14 · ADR-1169)
    const have = c.taken ? c.have : 0;
    const pct = Math.min(100, Math.round((have / c.need) * 100));
    card.appendChild(el('div', 'cm-prog', `<div class="bar"><i style="width:${pct}%"></i></div><span>${have.toLocaleString()} / ${c.need.toLocaleString()}</span>`));

    const done = () => { state.cmArm = null; save(); render(); };
    if (!c.taken) {
        // 받을 칸이 없으면 흐리고(눌린다) 누르면 사유 — 안 열렸으면 지을 랭크 (§13-1 잠긴 자리 · 도박장 칸과 같은 문법)
        const b = el('button', `btn sm cm-go${c.canTake ? '' : ' dim'}`, t('cm.accept'));
        b.onclick = () => {
            if (!CS.open) { flashNeed('commission_board'); return; }
            const r = SYS.game.commissionTake(G, c.no);
            if (r.ok) { flash('cm.taken', { goal }); done(); }
            else flash(r.err === 'full' ? 'cm.err.full' : 'todo.lead', { n: CS.slots });
        };
        card.appendChild(b);
    } else if (c.done) {
        const b = el('button', 'btn sm primary cm-go', t('cm.claim'));
        b.onclick = () => {
            const r = SYS.game.commissionClaim(G, c.no);
            if (r.ok) { flash('cm.claimed', { g: r.gold.toLocaleString() }); done(); }   // 수령은 레벨을 안 올린다 — ~~명성 Lv 플래시~~ (R592)
            else flash(r.err === 'notDone' ? 'cm.err.notDone' : 'todo.lead');
        };
        card.appendChild(b);
    } else {
        // [포기] — 쌓인 진행도를 버리므로 두 번 누른다(§3). 첫 누름은 「정말 포기」로 바꾸기만 한다
        const armed = state.cmArm === c.no;
        const b = el('button', `btn sm cm-go cm-drop${armed ? ' danger armed' : ''}`, t(armed ? 'cm.dropConfirm' : 'cm.drop'));
        b.onclick = () => {
            if (!armed) { state.cmArm = c.no; render(); return; }
            if (SYS.game.commissionDrop(G, c.no).ok) flash('cm.dropped');
            done();
        };
        card.appendChild(b);
    }
    return card;
}

/**
 * 아이콘 칸 격자 + 사기 줄 (SCREEN_DESIGN §8-3 · ADR-0223) — 칸은 인벤토리 칸(`.inv-cell`)과 같은 모양이고 **아래에 가격**이 선다.
 * **칸 누르기 = 고르기**(다시 누르면 풀림) · 사는 것은 사기 줄의 [사기] — 골드를 내는 되돌릴 수 없는 일이라 두 번 누른다(§3).
 * 고른 것은 상점 전체에서 하나다(`state.shopSel` — `src` 가 어느 격자인지 가른다).
 * @param src 'equip' — 특수상단 물건 칸은 이 격자를 안 쓴다(`?` 칸 · ADR-0782)
 */
function shopGoods(list, src, cycle, potions = [], books = []) {
    const box = el('div', 'td-goods');
    const grid = el('div', `td-grid${src === 'equip' ? ' grouped' : ''}`);
    // 고른 것 — 물약 · 책은 따로 든 목록이라 `src` 가 'potion' · 'book' 이다 (2026-09-28 · 09-29)
    const sel = state.shopSel?.src === src ? list[state.shopSel.i] ?? null
        : state.shopSel?.src === 'potion' && src === 'equip' ? potions[state.shopSel.i] ?? null
        : state.shopSel?.src === 'book' && src === 'equip' ? books[state.shopSel.i] ?? null : null;
    // 장비 탭은 두 열 — 왼쪽 장비 3 × 3(무기 줄 + 방어구 두 줄) · 오른쪽 열 맨 위 물약 셋 · 그 아래 스킬북 셋
    //   [2026-09-29 사용자 지시 · ADR-0424 · 2026-10-30 사용자 「맨윗줄 … 무기3종이랑 물약 3종」 · §8-3 · ADR-0952] — 맨 윗줄(무기 · 물약)이 상단 r1 의 줄이다
    const side = src === 'equip' ? el('div', 'td-side') : null;
    const poor = g => G.resources.gold < g.gold;
    const h = heroById(state.heroUid);   // 띠에서 고른 영웅 — 장비 칸의 비교 상대 (ADR-0359)
    let group = null;
    list.forEach((g, i) => {
        // 장비는 **같은 부위끼리 붙여** 한 묶음으로 세운다 [사용자 지시] — 목록이 부위 순서로 오므로 부위가 바뀌는 자리에서 새 묶음을 연다 (§8-3).
        //   부위 하나가 묶음 하나다 — 무기 묶음은 맨 윗줄을 혼자 쓴다(CSS · ADR-0362)
        if (src === 'equip' && group?.dataset.part !== g.item.slot) {
            group = el('div', 'td-group');
            group.dataset.part = g.item.slot;
            grid.appendChild(group);
        }
        const host = src === 'equip' ? group : grid;
        // 안 열린 줄의 칸 — 자물쇠 칸이 제자리를 지킨다(묶음 · 격자는 열렸을 때와 같다 · ADR-0952)
        if (g.locked) { host.appendChild(shopLockSlot()); return; }
        const slot = el('div', 'td-slot');
        // 팔린 칸 — 그 자리에 흐리게 남고 가격 자리에 `팔림` · 고를 수 없다 (§8-3 · 2026-09-27)
        const cell = el('div', `inv-cell filled${sel === g ? ' td-picked' : ''}${g.sold ? ' gone' : ''}`);
        // 장비 — 인벤토리 칸과 같은 그림 · 희귀도 테두리 · 오른쪽 아래 ilvl.
        //   툴팁은 캐릭터 탭 가방 칸과 같은 VS 카드 — 상대는 **고른 영웅이 그 아이템을 끼울 자리**의 착용품이다 (§8-3 · ADR-0359).
        //   「이 아이템」 카드는 맥락이 없다(식으로 선다) — `heroCombatIf` 가 가진 아이템의 uid 만 받는다.
        //   착용 델타는 선다 — `heroCombatWith` 가 가방에 없는 물건도 받는다 (§6 · ADR-0618)
        //   반지 칸 힌트 · 「끼우면 꺼지는 전술」 줄은 안 단다 — 사는 것은 끼우는 것이 아니다
        cell.style.borderColor = g.color;
        cell.innerHTML = `<span class="inv-icon">${itemImg(g.item)}</span><span class="inv-lv">${t('ch.itemLv', { n: g.item.ilvl })}</span>`;
        bindTip(cell, g.item, h ? { compare: itemOf(h.equipped[SYS.game.equipTarget(h, g.item)]), compareCtx: heroSkillCtx(h), hero: h } : {});
        if (!g.sold) cell.onclick = () => { state.shopSel = sel === g ? null : { src, i, cycle }; render(); };
        slot.appendChild(cell);
        slot.appendChild(g.sold ? el('div', 'td-price muted', t('td.sold'))
            : el('div', `td-price${poor(g) ? ' no' : ''}`, `${g.gold.toLocaleString()} G`));
        host.appendChild(slot);
    });
    // 물약 묶음 — 오른쪽 열 맨 위(무기 줄 옆 · 상단 r1 의 줄) · 그림 · 오른쪽 아래 가진 개수 · 아래 가격 · 매진 없음 (§8-3 · ADR-0952)
    if (side && potions.length) {
        const pg = el('div', 'td-group td-potions');
        potions.forEach((g, i) => {
            const slot = el('div', 'td-slot');
            const cell = el('div', `inv-cell filled${sel === g ? ' td-picked' : ''}`);
            cell.innerHTML = `<span class="inv-icon">${potionImg(g.potion.id)}</span><span class="inv-lv">×${g.potion.have}</span>`;
            bindTipNode(cell, () => potionTipCard(g.potion.id, { heal: g.potion.heal }));
            cell.onclick = () => { state.shopSel = sel === g ? null : { src: 'potion', i, cycle }; render(); };
            slot.appendChild(cell);
            slot.appendChild(el('div', `td-price${poor(g) ? ' no' : ''}`, `${g.gold.toLocaleString()} G`));
            pg.appendChild(slot);
        });
        side.appendChild(pg);
    }
    // 스킬북 묶음 — 오른쪽 열 물약 아래 · 스킬 그림만(배지 없음 — 줄이 책만 든다 · ADR-1250) · 아래 가격 · 산 칸은 「팔림」 · 안 열렸으면 자물쇠 칸 ·
    //   가진 책도 고른다(쌓인다 · 권수는 안 단다 — ADR-0460) (§8-3 · ADR-0424 · ADR-0952 · ADR-1198)
    if (side && books.length) {
        const bg = el('div', 'td-group td-books');
        books.forEach((g, i) => {
            if (g.locked) { bg.appendChild(shopLockSlot()); return; }
            const slot = el('div', 'td-slot');
            const cell = el('div', `inv-cell filled${sel === g ? ' td-picked' : ''}${g.sold ? ' gone' : ''}`);
            cell.innerHTML = `<span class="inv-icon">${skillImg(skillInfo(g.book.id))}</span>`;
            bindTipNode(cell, () => skillTipCard({ id: g.book.id }, h ? heroSkillCtx(h) : {}));
            if (!g.sold) cell.onclick = () => { state.shopSel = sel === g ? null : { src: 'book', i, cycle }; render(); };
            slot.appendChild(cell);
            slot.appendChild(g.sold ? el('div', 'td-price muted', t('td.sold'))
                : el('div', `td-price${poor(g) ? ' no' : ''}`, `${g.gold.toLocaleString()} G`));
            bg.appendChild(slot);
        });
        side.appendChild(bg);
    }
    if (side) {
        const split = el('div', 'td-split');
        split.appendChild(grid);
        split.appendChild(side);
        box.appendChild(split);
    } else box.appendChild(grid);

    // 물약 수 — 사기 줄의 ×n 이 고른다(`state.shopPotionN` · 기본 1) · 가격은 그 수의 값이다 (§8-3 · 2026-10-23 사용자 「클릭하면 가격이 바뀌고 buy를 눌러야 사지도록」)
    const pn = sel?.potion ? state.shopPotionN ?? 1 : 1;
    const cost = sel?.potion ? SYS.game.shopPotionGold(sel.potion.id, pn) : sel?.gold;
    // 사기 줄 — 고른 것의 이름(희귀도 색) · 가격 · [사기]. 고른 것이 없으면 `—` 와 꺼진 [사기] (§8-3)
    const bar = el('div', 'td-buy', sel
        ? `<span class="td-buy-n"${sel.color ? ` style="color:${sel.color}"` : ''}>${sel.name}</span>
           <span class="td-price${poor({ gold: cost }) ? ' no' : ''}">${cost.toLocaleString()} G</span>`
        : '<span class="td-buy-n muted">—</span>');
    // 상단을 안 지었으면 흐리고 누르면 지을 랭크를 말한다 (§13-1 잠긴 자리 · ADR-0308)
    const open = SYS.game.hasFeature(G, 'shop');
    // 물약을 골랐으면 [구매] 왼쪽에 수 고르기 셋 — 누르면 그 수를 고른다(가격이 바뀐다) · 고른 것을 다시 누르면 1개로 · 사는 것은 [구매]
    //   수는 `[balance.csv:shop_potion_bulk_*]` · 사도 · 다른 물약을 골라도 고른 수는 남는다
    if (sel?.potion) for (const n of [1, 2, 3].map(k => D.balance[`shop_potion_bulk_${k}`])) {
        const m = el('button', `btn sm${pn === n ? ' on' : ''}`, `×${n}`);
        m.onclick = () => { state.shopPotionN = pn === n ? 1 : n; render(); };
        bar.appendChild(m);
    }
    const b = el('button', `btn sm primary${open ? '' : ' dim'}`, t('td.buy'));
    b.disabled = !sel;
    // 장비는 `game.shopBuy` 가 정산한다 — 골드를 내고 인벤토리 끝에 넣는다 (§8-3 · 2026-09-27)
    b.onclick = () => {
        if (!open) { flashNeed('shop'); return; }
        // 물약 — `game.shopPotionBuy` · 고른 수만큼(골드가 모자라면 하나도 안 산다) · 사도 고른 채 둔다(거듭 산다 · 매진 없음)
        if (sel?.potion) {
            const r = SYS.game.shopPotionBuy(G, sel.potion.id, pn);
            if (r.ok) { flash(pn > 1 ? 'td.boughtN' : 'td.bought', { name: sel.name, n: pn, g: r.gold.toLocaleString() }); save(); }
            else if (r.err === 'unbuilt') { flashNeed('shop'); return; }
            else flash(`td.err.${r.err === 'missing' ? 'stale' : r.err}`);
            render();
            return;
        }
        // 스킬북 — `game.shopBookBuy` · 사면 바로 책 재고 · 고른 칸이 풀린다(한 권씩 매진) · 골드가 모자라면 고른 채 둔다 (ADR-0423 · ADR-1198)
        if (sel?.book) {
            const r = SYS.game.shopBookBuy(G, state.shopSel.i, state.shopSel.cycle, now());
            if (r.ok) { flash('td.bought', { name: sel.name, g: r.gold.toLocaleString() }); save(); }
            else if (r.err === 'unbuilt') { flashNeed('shop'); return; }
            else flash(`td.err.${r.err === 'missing' ? 'stale' : r.err}`);
            if (r.ok || r.err !== 'gold') state.shopSel = null;
            render();
            return;
        }
        const r = SYS.game.shopBuy(G, state.shopSel.i, state.shopSel.cycle, now(), invNo());   // 산 것은 보고 있는 인벤토리로 (ADR-0521)
        if (r.ok) { flash('td.bought', { name: sel.name, g: r.gold.toLocaleString() }); save(); }
        else if (r.err === 'unbuilt') { flashNeed('shop'); return; }
        else flash(`td.err.${r.err === 'missing' ? 'stale' : r.err}`);
        // 고른 칸은 사고 나면 풀린다 — 골드 · 인벤토리가 모자란 거절은 채우고 다시 누르도록 고른 채 둔다
        if (r.ok || !['gold', 'bagFull'].includes(r.err)) state.shopSel = null;
        render();
    };
    bar.appendChild(b);
    box.appendChild(bar);
    return box;
}

/* ═══════════ 도감 — 도감 경험치 모델 (monster_design §8 · 2026-10-10 처치 수 → 도감 경험치 · ADR-0587) ═══════════
   레벨 계산은 SYS.game(codex_level.csv). 여기는 누적 도감 경험치를 읽어 그리기만 한다 */

const codexLv = exp => SYS.game.codexLevel(exp);
/** 도서관이 안 연 도감 구간의 잠금 글 `{구간 순번(1부터): 「도서관 n랭크」}` — 연 레벨 위의 구간만 선다 · 핍 작은 툴팁 · 몬스터 툴팁 구간 줄이 읽는다 (§9 · ADR-0762 · R339 · ADR-1261) */
const codexLocks = () => {
    const cap = SYS.game.limitsOf(G).codexLevel;
    return Object.fromEntries(SYS.game.codexSegments().map((s, i) => [i + 1, s]).filter(([, s]) => s.to > cap).map(([no]) => [no, needText('codex_level', no)]));
};
/** 카드 · 툴팁이 읽는 한 마리 — 누적 도감 경험치 · **먹는 레벨**(도서관이 연 단계에서 자른다 — `game.codexLevelOf`) · 잠금 글 */
const codexEntry = (m, locks) => ({
    ...m, exp: G.codexExp[m.id] ?? 0, lv: SYS.game.codexLevelOf(G, m.id), locks,
    lockHtml: Object.fromEntries(Object.entries(locks).map(([no, text]) => [no, lockLine(text)])),   // 몬스터 툴팁의 구간 줄 — tip.js 는 자물쇠 그림을 모른다
});

/**
 * 「전체 버프」 창 — 도감이 지금 주는 보너스의 합 [2026-11-18 사용자 지시 · §9 · ADR-1279]. 합은 로직이 낸다(레벨 = 먹는 레벨 — 전투 · 파밍 합산과 같은 값):
 *   파밍 · 전투 = 종족마다 `game.codexLadder`(그 종족 몬스터 하나로 물으면 종족 전체의 합이 돌아온다) · 옵션 = `game.codexOptions`(파티 전원).
 *   왼쪽 표 = 열은 종족(종족 색) · 줄은 파밍 다섯 + 전투 줄 전부(데이터에 처음 나온 차례) · 0 칸은 `—` / 오른쪽 = 얻은 옵션만 · 묶음 차례 · 머리 구간은 `game.codexSegments`
 */
function codexBuffsBody() {
    const DIGITS = 3;   // 도감 몬스터 툴팁 값과 같은 자리 (ADR-1268)
    const rep = {}, fightStats = [], optStats = [];
    for (const o of D.codexOptions) {
        if (!optStats.includes(o.stat)) optStats.push(o.stat);
        const line = SYS.game.codexLineOf(o.monsterId);
        if (!line) continue;
        rep[line.race] ??= o.monsterId;
        if (!fightStats.includes(line.fight.stat)) fightStats.push(line.fight.stat);
    }
    const races = D.monsterTypeRows.filter(r => rep[r.type_id] !== undefined);
    const ladder = Object.fromEntries(races.map(r => [r.type_id, SYS.game.codexLadder(G, rep[r.type_id])]));
    const farmKinds = races.length ? Object.keys(ladder[races[0].type_id].farm) : [];
    const cell = (stat, v, fallback) => (v > 0 ? `<td>${M.statValue(stat, v, fallback, DIGITS)}</td>` : '<td class="zero">—</td>');
    const head = (key, s) => `${t(key)} <span class="muted">${t('cx.tip.seg', { a: s.from, b: s.to })}</span>`;
    let rows = '', opt = '';
    for (const s of SYS.game.codexSegments()) {
        if (s.reward === 'farm') {
            rows += `<tr class="cx-buff-sec"><th colspan="${races.length + 1}">${head('cx.buff.farm', s)}</th></tr>`;
            for (const k of farmKinds) rows += `<tr><th>${t(`cx.rw.${k}`)}</th>${races.map(r => cell(k, ladder[r.type_id].farm[k], { fmt: 'pct' })).join('')}</tr>`;
        } else if (s.reward === 'fight') {
            rows += `<tr class="cx-buff-sec"><th colspan="${races.length + 1}">${head('cx.buff.fight', s)}</th></tr>`;
            for (const st of fightStats) {
                const fb = M.CODEX_FIGHT_LABELS[st];
                rows += `<tr><th>${L(M.statLabel(st, fb))}</th>${races.map(r => cell(st, ladder[r.type_id].fight[st] ?? 0, fb)).join('')}</tr>`;
            }
        } else if (s.reward === 'option') {
            const flat = SYS.game.codexOptions(G).flat;
            const got = optStats.filter(st => (flat[st] ?? 0) > 0);
            opt = `<div class="cx-buff-sec">${head('cx.buff.option', s)}</div>${got.length
                ? got.map(st => `<div class="cx-buff-row"><span>${L(M.statLabel(st))}</span><span>${M.statValue(st, flat[st], undefined, DIGITS)}</span></div>`).join('')
                : '<div class="cx-buff-row zero">—</div>'}`;
        }
    }
    return el('div', 'cx-buff', `
        <table class="cx-buff-tbl">
            <thead><tr><th></th>${races.map(r => `<th style="color:${r.color_hex}">${L(D.codexRaces[r.type_id])}</th>`).join('')}</tr></thead>
            <tbody>${rows}</tbody>
        </table>
        <div class="cx-buff-opt">${opt}</div>`);
}

/** 카드 하나 — `grade` 는 초상만 가른다(수치는 몬스터 하나의 집계다 · ADR-0167) */
function monsterCard(m, grade) {
    const cum = D.codexLevels;                 // 레벨별 **누적 도감 경험치 문턱** 그대로 (codex_level.csv:exp_total)
    const lv = m.lv ?? codexLv(m.exp);         // 먹는 레벨 — 다 채운 구간의 핍은 테두리도 죄종 색 (ADR-0762 · ADR-0931 · ADR-1261)
    const maxLv = cum.length;
    const segs = SYS.game.codexSegments();
    const src = monsterFace(m.id, grade);
    const name = L(monsterName(m.id));
    const c = sinColor(monsterSin(m.id));
    // 초상 밑에 아무것도 깔지 않는다 — 아트가 없으면 빈 원이다 (2026-09-06 사용자 지시 · faceChip 과 같은 규칙).
    // **툴팁은 파일명**이다 (2026-09-08 · §9) — 옛 이미지 도감의 「몬스터 초상」 타일이 들고 있던 한 줄이 여기로 왔다.
    // 같은 그림을 한 탭에서 두 번 그리지 않으면서 「어느 파일이 안 들어왔나」는 남긴다
    const faceHtml = src
        ? `<span class="face${m.boss ? ' boss' : ''}" title="${src.split('/').pop()}"><img src="${src}" alt="${name}" loading="lazy" onerror="this.remove()"></span>`
        : `<span class="face none${m.boss ? ' boss' : ''}" style="background:${c}22;border-color:${c}66" title="${t('face.noArt', { name })}"></span>`;
    // 핍 하나 = **구간 하나**(앞 구간 끝 문턱 → 그 구간 끝 문턱)의 경험치가 차는 칸 — 카드 맨 아래 진행 막대는 없다 (§9 · ADR-0931 · 구간 ADR-1261)
    // 채움 색 = 그 구간이 열렸나 — 연 구간은 그 몬스터의 죄종 색(`--sin` · ADR-0932) · 안 연 구간은 회색으로 찬다 · 그 핍의 작은 툴팁 끝에 「도서관 n랭크」 (ADR-0762 · ADR-0925)
    const pips = segs.map((s, i) => {
        const lo = s.from > 1 ? cum[s.from - 2] : 0, hi = cum[s.to - 1];
        const pct = Math.max(0, Math.min(100, (m.exp - lo) / (hi - lo) * 100));
        const lock = m.locks?.[i + 1] ? ` · ${m.locks[i + 1]}` : '';
        return `<span class="pip${lv >= s.to ? ' on' : lock ? ' locked' : ''}" title="${t('cx.segTitle', { a: s.from, b: s.to })} · ${t('cx.exp', { n: hi.toLocaleString() })}${lock}"><i style="width:${pct}%"></i></span>`;
    }).join('');
    // 분류 둘 `종족 · 직업` 칩 = 본문 위끝 오른쪽(`.mon-kinds`) — 윗줄 칸(`.mon-top`)은 빈 칸으로 남아 이름 · 핍 자리를 지킨다 (ADR-0932 · 0929 · 0922 · ADR-0615 · 0588 이 비워 둔 줄)
    //   이름은 표 그대로 · 종족 칩은 그 종족 색(`monster_type.csv:color_hex` · ADR-0933) · 직업 칩은 그 직업 색 · 부류 칩은 없다(ADR-1151)
    // 이름 · 핍 두 줄 오른쪽 = 스킬 아이콘 — 두 줄 높이로 크게 · 올리지 않아도 늘 보인다 · 카드엔 보상 글자가 없다
    // (ADR-0668 · 0666 — 칸은 `tip.js:monsterSkillIcons` 가 로직에 묻는다)
    const row = D.monsters[m.id];
    const cls = row?.cls;
    const race = SYS.commission?.races?.find(x => x.id === row?.monster_type);   // 종족 — `monster_type.csv`(관전 신원 · 툴팁 칩과 같은 이름)
    const raceHex = D.monsterTypeRows.find(r => r.type_id === row?.monster_type)?.color_hex;
    const kinds = [
        race ? `<span class="base-chip"${raceHex ? ` style="color:${raceHex}"` : ''}>${L(race.name)}</span>` : '',
    ];
    const clsHtml = cls ? `<span class="cls-chip"${classColor(cls) ? ` style="color:${classColor(cls)}"` : ''}>${className(cls)}</span>` : '';
    // `data-mid` — 그린 뒤 몬스터 툴팁을 거는 손잡이 (`codexMonster` · ADR-0206)
    return `
        <div class="mon-card${m.boss ? ' boss' : ''}${lv === maxLv ? ' maxed' : ''}" data-mid="${m.id}">
            ${faceHtml}
            <div class="mon-body">
                <span class="mon-top"><span class="mon-kinds">${[...kinds, clsHtml].join('')}</span></span>
                <div class="mon-main">
                    <span class="mon-name">${name}${m.boss ? `<span class="b-tag">${t('kind.boss')}</span>` : ''}</span>
                    <span class="pips" style="--sin:${c}">${pips}</span>
                    ${monsterSkillIcons(m.id, 'mon-sk', 'sk-ico')}
                </div>
            </div>
        </div>`;
}

/* 세그먼트 다섯 — 몬스터는 수집 카드, 마스터리는 인게임 판, 나머지는 자산 목록이다(§9-1) */
const CODEX_SEGS = ['monster', 'character', 'item', 'skill', 'fx', 'mastery', 'sin'];   // fx = 이펙트 (§9-1 · ADR-0559 — 0513 의 스킬 안쪽 탭에서 올라왔다) · sin = 의뢰 죄종 칸 (§9 · ADR-1069 · R457)
/** 몬스터 카드의 초상 등급 — 라벨은 관전 카드가 쓰는 `kind.*` 를 그대로 부른다 (ADR-0167 · 문구를 새로 안 쓴다) */
const CODEX_GRADES = ['normal', 'elite'];
/** 아이템 안쪽 분류 — 무기와 비무기 장비(방어구 · 장신구)를 가르고, 소모품인 물약이 셋째다 (ADR-0179 · 물약 ADR-0314) */
const CODEX_ITEM_SEGS = ['weapon', 'armor', 'potion', 'option'];   // option = 부위 하나의 옵션 표 (§9-1 · ADR-1275 · 1278 · R547)
const CODEX_SKILL_SEGS = ['basic', 'adv'];
const CODEX_MASTERY_SEGS = ['sin', 'class', 'adv'];
/** 챕터보스 카드가 차지하는 격자 칸 수 — 보스라서 두 칸이다 (ADR-0257). 남은 칸은 `???` 자리가 채운다 */
const CX_BOSS_SPAN = 2;

/**
 * 도감 (SCREEN_DESIGN §9 · 개정 2026-09-08 사용자 지시 — 「이미지 도감」 탭 흡수).
 * 세그먼트는 원정과 같은 **상단바**의 crumb 오른쪽에 선다(ADR-0174). 패널 안에는 중복 제목 줄이 없고,
 * 몬스터의 챕터 세그먼트부터 각 화면의 도구 줄이 시작한다.
 */
function renderCodex(main) {
    // 세그먼트는 패널 박스 바로 위에 선다 — 상단바가 아니다 (ADR-0273 · 0174 대체)
    const tabs = segmented(CODEX_SEGS.map(id => ({ id, label: t(`cx.seg.${id}`) })), state.codexSeg,
        id => { state.codexSeg = id; render(); });
    tabs.classList.add('cx-tabs');
    main.appendChild(tabs);
    // 박스 (ADR-0097) — 도구 줄은 서 있고 목록 · 묶음이 본문으로 스크롤한다 · `cx-box` = `D2 Min` 이 도구 줄을 판 위 폴더 탭으로 올리는 손잡이(§10-5 · ADR-0904)
    const p = el('div', 'panel page cx-box');
    ({ monster: codexMonster, character: codexCharacter, item: codexItem, skill: codexSkill, fx: codexFx, mastery: codexMastery, sin: codexSin })[state.codexSeg](p);
    main.appendChild(p);
}

/**
 * 잠긴 죄종 칸의 한 줄 — 그 죄종 틀의 닫힌 문턱 중 첫 토큰(`commissionState.sins[].needs`)을 여는 곳 (§9 · ADR-1212 · R513).
 *   건물 켜기는 건설 문장(「대장간 건설」 · 「선술집 2랭크」) · `learn` 은 도서관 전 「도서관 건설」 · 뒤 「Lv.n 달성」 · 틀이 없으면 「준비 중」
 */
const sinNeedText = needs => {
    const tok = needs[0];
    if (!tok) return t('cn.pending');
    if (tok === 'learn') return SYS.game.hasFeature(G, 'skillbook') ? t('bk.err.level', { n: D.balance.skillbook_learn_level }) : needText('skillbook');
    return needText(tok);
};
/**
 * 죄종 세그먼트 — 의뢰의 죄종별 수령 횟수 (§9 · ADR-1069 · R457). 칸 일곱이 장 순서로 가로 한 줄 · 칸마다 죄종 이름(죄종 색)과 수령 횟수 ·
 * 안 열린 죄종(그 죄종 카드가 아직 안 섞인다 — ADR-1212)은 이름이 흐리고 횟수 자리에 자물쇠 · 보상 자리는 없다(기획 미정). 차례 · 열림 · 횟수 · 닫힌 문턱은 `commissionState.sins` 가 낸다
 */
function codexSin(p) {
    const CS = SYS.game.commissionState(G);
    const row = el('div', 'cx-sin-row box-body');
    for (const s of CS.sins) {
        const sin = M.SINS[s.id];
        const cell = el('div', `cx-sin${s.open ? '' : ' locked'}`);
        cell.dataset.sin = s.id;
        cell.appendChild(el('div', 'cx-sin-name', `<span style="color:${sin ? sin.color : 'inherit'}">${sin ? L(sin) : s.id}</span>`));
        cell.appendChild(el('div', 'cx-sin-n', s.open ? t('cx.sin.n', { n: s.n.toLocaleString() }) : `<span class="lock-ico">${lockIcon(true)}</span>`));
        if (!s.open) lockTip(cell, sinNeedText(s.needs));   // 올리면 그 죄종을 여는 곳 한 줄 「대장간 건설」 · 틀이 없으면 「준비 중」 (§9 · ADR-1212 · ADR-1181)
        row.appendChild(cell);
    }
    p.appendChild(row);
}

/** 얼굴 스타일 고르개 — 몬스터 · 캐릭터 세그먼트가 같이 쓴다. 전환은 **전역**이다(`?face=` · localStorage 와 같은 자리 — §9-1).
 *  스타일이 하나면 고르개를 생략한다. 설정 판과 같은 고르개를 쓴다. */
function faceStylePicker(box) {
    if (M.FACE_STYLES.length < 2) return box;
    box.appendChild(el('span', 'muted', t('ix.style')));
    box.appendChild(faceStyleButtons());
    return box;
}

/** 설정 · 도감이 같은 아트 묶음(초상·스테이지 배경)과 저장값을 공유한다. */
function faceStyleButtons() {
    const buttons = segmented(M.FACE_STYLES.map(id => ({ id, label: id })), M.faceStyle(),
        id => { M.setFaceStyle(id); render(); });
    for (const [i, button] of [...buttons.children].entries()) {
        button.setAttribute('aria-pressed', String(M.FACE_STYLES[i] === M.faceStyle()));
    }
    return buttons;
}

/** 몬스터 세그먼트 — 도감 경험치 (§9). 레벨의 출처는 누적 도감 경험치(G.codexExp · 2026-10-10 처치 수 → 도감 경험치 · ADR-0587) */
function codexMonster(p) {
    // 장은 **이번 버전이 여는 장까지만** — 그 뒤(6 · 7장)는 버튼도 행도 없다 (§9 · ADR-0741) · 고른 장이 그 밖이면 첫 장
    const chs = D.chapterList.filter(c => c.id <= D.balance.chapter_open_max);
    const ch = chs.find(c => c.id === state.codexChapter) ?? chs[0];
    // **스테이지 해금은 안 본다** — 그 안의 전 챕터 · 전 스테이지 행을 그린다 · 몬스터 카드는 본 몬스터만 열린다(`codexCardOrBlank` · SCREEN_DESIGN §9 · ADR-1504)
    const locks = codexLocks();   // 도서관이 안 연 단계 — 카드 · 툴팁이 같은 한 벌을 읽는다 (ADR-0762)
    const stages = codexStages().filter(st => st.chapter === ch.id).map(st => ({
        ...st, monsters: st.monsters.map(m => codexEntry(m, locks)),
    }));

    const bar = el('div', 'sub-bar');
    // 챕터 버튼은 상단바 탭 세그먼트와 같은 크기다 — `.cx-ch-seg` 가 메인 배율을 되돌린다 (§9 · 2026-09-21 사용자 지시)
    const chSeg = segmented(chs.map(c => ({ id: c.id, label: `Ch${c.id} ${L(c.name)}`, color: sinColor(c.sin) })), ch.id,
        id => { state.codexChapter = id; render(); });
    chSeg.classList.add('cx-ch-seg');
    bar.appendChild(chSeg);
    // 챕터 줄 오른쪽 = [전체 버프] — 도감이 지금 주는 보너스의 합 창(`codexBuffs`) [2026-11-18 사용자 지시 · §9 · ADR-1279]
    const buffBtn = el('button', 'btn sm cx-buff-btn', t('cx.buff.btn'));
    buffBtn.onclick = () => openModal('codexBuffs');
    bar.appendChild(buffBtn);
    p.appendChild(bar);
    // 박스 안 첫 줄 오른쪽 = 죄종 + 일반 / 정예 + 얼굴 스타일 — 옛 자리(챕터 줄 오른쪽)에서 내려왔다 (ADR-1279) ·
    //   첫 스테이지 이름 띠의 오른쪽 빈자리에 얹는다 — 줄을 따로 세우면 행 높이가 줄어 마지막 행이 잘린다(실측) · 아래 루프 뒤에 붙인다
    //   여기가 몬스터 초상을 가장 크게 그리는 화면이라 스타일 고르개가 같이 선다 (§9)
    const right = el('div', 'ix-style cx-mon-tools');
    right.appendChild(el('span', 'muted', `${t('cx.sinLabel')} <b style="color:${sinColor(ch.sin)}">${sinName(ch.sin)}</b>`));
    // 일반 / 정예 — **전 카드가 한 번에** 갈리고, 바뀌는 것은 초상뿐이다 (ADR-0167).
    //   전용 초상이 없는 몬스터 · 보스는 두 쪽이 같은 얼굴이다(`monsterFace` 가 기본으로 떨어뜨린다)
    right.appendChild(segmented(CODEX_GRADES.map(id => ({ id, label: t(`kind.${id}`) })), state.codexGrade,
        id => { state.codexGrade = id; render(); }));
    faceStylePicker(right);
    // 스테이지 행이 본문 높이를 똑같이 나눠 갖는다 — 늘어난 세로는 초상이 먹는다 (§9) · 마지막 행은 새 게임 줄 윗선 바로 위에서 끝난다 (ADR-0264)
    const body = el('div', 'box-body cx-mon');
    body.dataset.keep = 'codex:monster';
    // 카드 칸 격자 — 열 수는 그 챕터 스테이지의 최대 몬스터 수다. 모든 행의 카드 폭이 이 격자 하나를 따른다 (ADR-0255)
    const cols = Math.max(...stages.map(st => st.monsters.length));
    body.style.setProperty('--cx-cols', cols);
    p.appendChild(body);

    const last = stages.at(-1);
    for (const stage of stages) {
        const row = codexStageRow(stage);
        if (stage !== last || stage.monsters.length >= cols) { body.appendChild(row); continue; }
        // 마지막 행 — 챕터보스 스테이지 옆에 다음 번호의 `???` 자리가 남은 칸을 채운다 (ADR-0255 · 데이터가 없는 화면 자리).
        //   챕터보스 카드는 격자 두 칸이다(ADR-0257) — 몬스터가 칸보다 많으면 제 수만큼
        const span = Math.min(cols - 1, Math.max(CX_BOSS_SPAN, stage.monsters.length));
        const pair = el('div', 'cs-pair');
        row.style.setProperty('--k', span);
        pair.append(row, codexUnknownRow(ch.id, stage.num + 1, cols - span));
        body.appendChild(pair);
    }
    body.querySelector('.cs-head')?.appendChild(right);   // 첫 스테이지 이름 띠 오른쪽 (ADR-1279)
}

/** 스테이지 한 행 — 이름 줄은 상자 밖 위, 상자는 몬스터 카드 줄만 감싼다 (ADR-0254) · 이름 줄은 번호 · 이름만이다 — 보상이 몬스터마다라 장소 합이 없다 (ADR-0667) */
function codexStageRow(stage) {
    const row = el('div', 'codex-stage');
    row.innerHTML = `
        <div class="cs-head">
            <div class="cs-title"><span class="muted">${M.roman(stage.num)}</span> ${L(stage.name)}</div>
        </div>
        <div class="mon-strip">${stage.monsters.map(codexCardOrBlank).join('')}</div>`;
    // 몬스터 툴팁 — 초상 옆 이야기 · 아래 처치 단계 · **카드 옆에 붙는다**(읽는 카드라 커서를 따라가면 흔들린다 · ADR-0206 · ADR-0120).
    //   초상 · 핍의 작은 툴팁(파일명 · 문턱)은 그대로 둔다 — 사용자 지시 「나중에 수정」
    for (const node of row.querySelectorAll('.mon-card[data-mid]')) {
        const m = stage.monsters.find(x => String(x.id) === node.dataset.mid);
        if (m) bindTipNode(node, () => codexMonsterTipCard(m, state.codexGrade), { anchor: true });
    }
    bindMonSkillTips(row);
    return row;
}

/** 카드 안 스킬 아이콘마다 스킬 설명창 — 바탕 레벨의 숫자 · 출처 칩 없음 · 올린 동안 몬스터 툴팁 대신 선다(카드로 돌아오면 `bindTipNode` 가 되살린다)
 *  · 이름 한 줄(`title`)은 걷는다 (SCREEN_DESIGN §9 · ADR-0709 — 출정 창 적 구성 칸과 같은 레벨 · ADR-0705) */
function bindMonSkillTips(row) {
    for (const c of row.querySelectorAll('.mon-card .mon-sk [data-sk]')) {
        const up = Number(c.dataset.up) || 0;
        c.removeAttribute('title');
        bindTipNode(c, () => skillTipCard({ id: c.dataset.sk, up, lv: 1 + up }));
    }
}

/** 이름 · 초상 없는 `???` 빈 칸 — VI 자리의 남은 칸 · 안 본 몬스터가 같이 쓴다(`data-mid` 가 없어 툴팁도 없다 · ADR-0255 · ADR-1504) */
function codexBlankCard() {
    return `
        <div class="mon-card unknown">
            <span class="face none"></span>
            <div class="mon-body">
                <span class="mon-top"></span>
                <div class="mon-main">
                    <span class="mon-name">???</span>
                    <span class="pips">${'<span class="pip"></span>'.repeat(SYS.game.codexSegments().length)}</span>
                </div>
            </div>
        </div>`;
}
/** 본 몬스터면 카드 · 아니면 빈 칸 — 도감은 전투에서 마주친 몬스터만 연다(`game.codexKnown` · §9 · ADR-1504) */
const codexCardOrBlank = m => (SYS.game.codexKnown(G, m.id) ? monsterCard(m, state.codexGrade) : codexBlankCard());

/** `???` 자리 — 스테이지 표에 없는 다음 번호의 행 (ADR-0255). 앞 카드는 그 번호로 적힌 몬스터가 채우고(전투에 안 나온다 · ADR-0361)
 *  남은 칸은 이름 · 초상 없는 `???` 카드다 — 그 칸엔 툴팁이 없다 · 앞 카드도 안 본 몬스터면 빈 칸이다(ADR-1504) */
function codexUnknownRow(chapter, num, n) {
    const row = el('div', 'codex-stage unknown');
    const found = codexSlotMonsters(chapter, num).slice(0, n).map(m => codexEntry(m, codexLocks()));
    row.innerHTML = `
        <div class="cs-head">
            <div class="cs-title"><span class="muted">${M.roman(num)}</span> ???</div>
        </div>
        <div class="mon-strip">${found.map(codexCardOrBlank).join('')}${codexBlankCard().repeat(n - found.length)}</div>`;
    for (const node of row.querySelectorAll('.mon-card[data-mid]')) {
        const m = found.find(x => String(x.id) === node.dataset.mid);
        if (m) bindTipNode(node, () => codexMonsterTipCard(m, state.codexGrade), { anchor: true });
    }
    bindMonSkillTips(row);
    return row;
}

/* ═══════════ 도감의 자산 세그먼트 — 캐릭터 · 아이템 · 스킬 · 마스터리 (SCREEN_DESIGN §9-1) ═══════════
   신설 2026-09-06 「이미지 도감」 탭 · 도감으로 흡수 2026-09-08 (둘 다 사용자 지시).
   게임이 부르는 그림을 묶음별로 전부 펼친다. 아트를 넣고 확인하려면 그 그림이 나오는 화면까지 가야 하기 때문이다 —
   영웅 초상은 제 직업 풀이 뽑혀야 하고, 아이템은 그 부위가 드롭돼야 보고, 스킬 아이콘은 그 스킬을 배워야 뜬다.

   ⚠ **폴더를 읽는 화면이 아니다.** 목록의 SSOT 는 `mock.js` 의 경로 조립 상수(HERO_FACES ·
   ITEM_BASE_ART_IDS · SKILL_ICON_FILES)와 `skill.csv` · `weapon_base.csv`(무기 탭 · ADR-1055) 다 — 렌더는 동기라
   파일 유무를 물을 수 없다(`skillIcon` 주석과 같은 이유). 코드가 안 부르는 파일(`faces/source/` · 아이콘 원본 폴더 `icons_source/` 전체 — 원본 PNG · 시트 · 여분)은 게임이 안 쓰므로 여기에도 안 뜬다. 파일이 없으면 `onerror` 로 img 만 빠져
   **빈 칸 + 파일명**이 남고, 그 빈 칸이 「이 자산이 비었다」는 신호다 (스타일마다 갖춘 장수가 다르다).

   ⚠ **몬스터 초상 묶음은 09-08 삭제** — 몬스터 세그먼트의 카드가 전 챕터·전 몬스터를 큰 초상으로 그린다(§9).
   타일이 들고 있던 파일명 한 줄만 그 카드 초상의 툴팁으로 옮겼다. */

/**
 * 타일 하나 — 그림 · 쓰임 이름 · 파일명. 게임에서 쓰는 그림을 그대로 넣는다(마스터리의 원형 문양도 PNG 자체에 든다).
 * `attr` 은 타일에 얹을 여분 속성(`data-skill` · `data-potion` · `data-mastery`). 격자를 문자열로 짓기 때문에 노드가 없어서,
 * 툴팁은 DOM 이 선 뒤에 이 속성을 찾아 건다.
 * `file` 은 파일명 줄 — `'stem'` 이면 확장자를 뗀다 — **조밀 격자(스킬)만 쓴다**(ADR-0075). 칸이 좁아 `.webp` 가 두 줄을 만들고,
 * 전부 webp 라 그 다섯 자가 말해 주는 것이 없다. 비교 대상은 어차피 스킬 id 와 **줄기**다.
 * `'none'` 이면 줄이 없다 — 캐릭터 세그먼트 (ADR-1091)
 */
const artTile = (src, name, shape, attr = '', file = 'full') => `
    <div class="ix-tile" ${attr}>
        <span class="ix-art ${shape}">${src ? `<img src="${src}" alt="${name}" loading="lazy" onerror="this.remove()">` : ''}</span>
        <span class="ix-name">${name}</span>
        ${file === 'none' ? '' : `<span class="ix-file muted">${src ? (f => file === 'stem' ? f.replace(/\.[^.]+$/, '') : f)(src.split('/').pop()) : '—'}</span>`}
    </div>`;

/**
 * 아이템 타일 — 그림 칸이 **인벤토리 칸 그대로**다(`.inv-cell` · 가방 칸 크기 · 같은 그림 크기 · §9-1 · ADR-1055).
 * 그림이 없으면 가방 칸과 같은 **검은 칸**(`itemImg` 와 같다 · ADR-1051) — 그 검은 칸이 「그림이 비었다」는 신호다.
 * 타일 = 그림 · 이름 둘뿐이다 — 파일명 줄은 없다 (ADR-1086)
 * `lv` = 그 베이스의 **기준 레벨**(처음 나오는 레벨 — `tier_min_ilvl`) — 그림 칸 오른쪽 아래에 가방 칸과 같은 배지로 선다(ADR-0168 · ADR-1157) ·
 * 물약은 아이템 레벨이 없어 안 넘긴다(배지 없음)
 */
const itemTile = (src, name, attr = '', lv = null) => `
    <div class="ix-tile" ${attr}>
        <span class="inv-cell filled ix-inv"><span class="inv-icon">${src ? `<img src="${src}" alt="${name}" loading="lazy" onerror="this.remove()">` : '<i class="it-noart"></i>'}</span>${lv ? `<span class="inv-lv">${t('ch.itemLv', { n: lv })}</span>` : ''}</span>
        <span class="ix-name">${name}</span>
    </div>`;

/** 그룹 하나 — 머리(이름 · 폴더 경로 · 장수) + 타일 격자. `body` 를 주면 격자 대신 그것을 편다(일반 스킬의 티어 칸 · ADR-0475) — 장수는 `tiles` 가 센다.
 *  `dir` 이 비면 폴더 경로를 안 적는다 — 아이템 세그먼트 (ADR-1086) · `count` 가 거짓이면 장수를 안 적는다 — 캐릭터 세그먼트 (ADR-1100) */
const artGroup = (title, dir, tiles, body = null, count = true) => `
    <div class="ix-group">
        <div class="ix-head">
            <span class="ix-title">${title}</span>
            ${dir ? `<span class="ix-dir muted">${dir}</span>` : ''}
            ${count ? `<span class="muted">${t('ix.count', { n: tiles.length })}</span>` : ''}
        </div>
        ${body ?? `<div class="ix-grid">${tiles.join('')}</div>`}
    </div>`;

/** 도감 표시 순서만 바꾼다. `HERO_FACES` 는 영웅 얼굴 추첨에도 쓰이므로 그 배열 순서는 유지한다. */
const CODEX_HERO_ORDER = {
    mage: [4, 2, 5, 3, 1],       // 제우스 · 포세이돈 · 하데스 · 오딘 · 1
    priest: [5, 4, 3, 2, 1],     // 노스트라다무스 · 닥터 슈나벨 · 잔 다르크 · 멀린 · 베네딕토
};

/** 캐릭터 세그먼트 — 영웅 초상. 얼굴 스타일 고르개가 여기와 몬스터 세그먼트에 선다 (§9-1) */
function codexCharacter(p) {
    // 고르개가 비면 줄을 아예 안 세운다 [2026-09-17] — `.sub-bar` 는 비어 있어도 `margin-bottom` 을 먹는다
    const styleBox = faceStylePicker(el('div', 'ix-style'));
    if (styleBox.childNodes.length) {
        const bar = el('div', 'sub-bar');
        bar.appendChild(styleBox);
        p.appendChild(bar);
    }
    // 영웅 초상은 **직업 풀**이다 (2026-09-07) — 목록의 SSOT 는 `mock.js:HERO_FACES`.
    // **직업 하나가 묶음 하나**다 (ADR-0066) — 순서는 `class.csv` 행 순이고 **빈 묶음은 안 그린다**.
    //   타일 이름은 **초상 이름**(`mock.js:HERO_FACE_NAMES`)이고, 이름이 안 붙은 초상만 **풀 번호**로 남는다
    //   (ADR-0081). 직업은 어느 쪽이든 안 적는다 — 그룹 머리가 이미 말한다(스킬 타일이 출처 칩을 뗀 것과 같은 이유).
    // 묶음 머리 = 아이템과 같은 직업 이름 제목 띠(ADR-1172) · 폴더 경로 · 파일명 줄 없음 · **묶음 둘이 한 줄**(`ix-chars` · ADR-1091)
    const box = el('div', 'ix-body ix-chars box-body');
    box.dataset.keep = 'codex:character';
    box.innerHTML = (D.classes ?? []).map(c => {
        // 목록에서 뺀 번호(기사 2 · 3 · 4 — 2026-11-14)는 파일이 있어도 안 선다 — 게임이 안 부르는 그림이다
        const pool = M.HERO_FACES[c.id] ?? [];
        const order = CODEX_HERO_ORDER[c.id] ?? [];
        const faces = [...order.filter(k => pool.includes(k)), ...pool.filter(k => !order.includes(k))];
        const tiles = faces.map(k =>
            artTile(M.facePath(`hero/${c.id}_${k}.webp`), L(M.HERO_FACE_NAMES[`${c.id}_${k}`]) || `${k}`, 'box', '', 'none'));
        return tiles.length ? artGroup(className(c.id), null, tiles, null, false) : '';
    }).join('');
    p.appendChild(box);
}

/** 베이스 id → 이름 — `item_base.csv` 행에서 찾는다 (도감 방어구 묶음 · 2026-09-17) */
const itemBaseName = id => {
    for (const rows of Object.values(D.itemBases ?? {})) {
        const row = rows.find(b => b.id === id);
        if (row) return L(row);
    }
    return id;
};

/**
 * 도감 무기 툴팁 — 그 베이스가 **처음 나오는 레벨**(`weapon_base.csv:tier_min_ilvl`)의 베이스 옵션 카드 (SCREEN_DESIGN §9-1 · ADR-1056 · R456).
 * 아이템 카드(`tipCard`)와 같은 줄 모양 · 같은 클래스 — 머리글 오른쪽 `무기군 · Lv n` / 이름(일반 색) / 데미지 · 공격 속도 / `[베이스]` 무기 데미지 범위 · 무기군 특성.
 * 값은 `item.weaponBasePreview` 가 낸다(데미지 = 베이스 옵션 전 · 공격 속도 = 계보 배율까지) — 죄종 · 랜덤 줄은 굴림이라 안 싣는다.
 * **왼쪽 위 = 그 베이스 그림**(가방 칸 모양 · 크기 · 없으면 검은 칸 — 타일과 같다) · 머리글 · 이름은 그 오른쪽 (ADR-1160) — 게임 아이템 카드엔 없다
 */
function codexWeaponTipCard(group, baseId) {
    const pv = SYS.item.weaponBasePreview(group, baseId);
    const row = (D.weaponBases?.[group] ?? []).find(b => b.id === baseId);
    if (!pv || !row) return null;
    // 행 이름은 아이템 카드와 같다 — 데미지는 무기군이 정한 이름(물리 · 마법) · 속도는 마법 무기면 「캐스팅 속도」 (itemBodyHtml)
    const atkStat = statRow(pv.damageKind === 'physical' ? 'atk_physical' : 'atk_magic');
    const cycleStat = statRow('action_period');
    const cycleName = pv.damageKind === 'magic' ? t('sk.castSpeed') : cycleStat ? L(cycleStat) : t('sk.cycle');
    const c = el('div', 'tip-card');
    c.innerHTML = `
        ${codexTipTop(M.itemArt('weapon', group, null, baseId), L(row), L(D.weaponGroups[group]), pv.ilvl)}
        <div class="tip-base">${codexTipRow(atkStat ? L(atkStat) : t('st.atk'), rangeText(pv.damage))}${codexTipRow(cycleName, t('sk.cycleSec', { s: pv.period.toFixed(2) }))}</div>
        <ul><li>${srcTag('fixed')}${L(M.itemAffixRangeText('weapon', pv.base.stat, pv.base.min, pv.base.max))}</li>${weaponTraitLines(group).join('')}</ul>`;
    return c;
}

/** 도감 베이스 카드 메인 옵션 한 행 — 이름 왼쪽 · 값 오른쪽(아이템 카드 `itemBodyHtml` 의 `baseRow` 와 같은 모양) */
const codexTipRow = (name, value) => `<div class="r"><span class="n">${name}</span><b>${value}</b></div>`;

/**
 * 도감 베이스 카드의 머리 — **왼쪽 위 그림**(가방 칸 모양 · 크기 · 없으면 검은 칸 — 타일과 같다 · ADR-1160) + 그 오른쪽에 머리글(`종류 · Lv n`) · 이름(일반 색).
 * 무기 카드(ADR-1056) · 방어구 카드(ADR-1166)가 같이 쓴다 — 게임 아이템 카드엔 그림이 없다
 */
const codexTipTop = (src, name, kind, ilvl) => `
    <div class="tip-art-top">
        <span class="inv-cell filled tip-art-cell"><span class="inv-icon">${src ? `<img src="${src}" alt="${name}" onerror="this.remove()">` : '<i class="it-noart"></i>'}</span></span>
        <div class="tip-art-text">
            <div class="tip-head tip-head-row"><span></span><span class="tip-meta">${kind ? `<span class="tip-kind">${kind}</span>` : ''}${t('ch.itemLv', { n: ilvl })}</span></div>
            <div class="tip-name" style="color:${rarity('normal').color}">${name}</div>
        </div>
    </div>`;

/**
 * 도감 방어구 툴팁 — 그 베이스가 **처음 나오는 레벨**(`item_base.csv:tier_min_ilvl`)의 베이스 옵션 카드 (SCREEN_DESIGN §9-1 「방어구 툴팁」 · ADR-1166 · R498).
 * 무기 카드와 같은 머리(`codexTipTop` — 종류 글은 아이템 카드와 같은 `armorKindText`) / 방어력(강화 0 · 베이스 옵션 전) /
 * `[베이스]` 방어력 범위 · `[베이스]` 갈래 특성 범위(후보 둘이면 한 줄에 ` / ` — 드롭은 하나).
 * 반지 · 목걸이는 머리 · 이름만이다 — 베이스 옵션(태그 · 발동 스킬)은 개체가 굴려 베이스마다 같다. 값은 `item.armorBasePreview` 가 낸다
 */
function codexArmorTipCard(slot, baseId) {
    const pv = SYS.item.armorBasePreview(slot, baseId);
    if (!pv) return null;
    const name = itemBaseName(baseId);
    const range = x => L(M.itemAffixRangeText(slot, x.stat, x.min, x.max));
    const lines = [
        pv.base ? `<li>${srcTag('fixed')}${range(pv.base)}</li>` : '',
        pv.trait.length ? `<li>${srcTag('fixed')}${pv.trait.map(range).join(' / ')}</li>` : '',
    ].join('');
    const c = el('div', 'tip-card');
    c.innerHTML = `
        ${codexTipTop(M.itemArt(slot, null, null, baseId), name, armorKindText(slot, pv.group), pv.ilvl)}
        ${pv.def ? `<div class="tip-base">${codexTipRow(L(M.statLabel(pv.def.stat)), M.baseValue(pv.def.stat, pv.def.v))}</div>` : ''}
        ${lines ? `<ul>${lines}</ul>` : ''}`;
    return c;
}

/**
 * 옵션 탭의 표 — 고른 장비(부위) 하나에 붙을 수 있는 옵션 전부 · 죄종 일곱이 차례로 (§9-1 「옵션 탭」 · ADR-1275 · 부위 고르개 ADR-1278 · R547).
 * 단어 · 줄 순서 · 범위는 죄종마다 `item.sinOptionTable` 이 낸다(범위 = 그 단이 처음 열리는 아이템 레벨의 메인 줄) — 여기는 고른 부위의 줄만 골라 잇고 이름 · 색 · 범위 글만 붙인다.
 * 열 = 단 다섯(단은 일곱 죄종이 같다 — `item.js` 로드 검사 · 머리는 비운다 — ADR-1286) · 죄종 하나가 `<tbody>` 하나(죄종 사이 선) · **묶음 첫 줄 = 그 죄종 단어 다섯**(제 레벨 열 아래) ·
 * 죄종 칸 · 칸 번호 칸은 `rowspan` 으로 세로로 묶는다(같은 번호의 변형 = 그중 하나가 붙는다)
 */
function codexOptionTable(slot) {
    const tables = Object.keys(M.SINS).map(sin => SYS.item.sinOptionTable(sin)).filter(Boolean);
    if (!tables.length) return '';
    const kindChip = k => (k === 'physical' || k === 'magic' ? `<span class="ix-opt-kind">${t(`st.atkType.${k}`)}</span>`
        : k && k !== 'all' ? `<span class="ix-opt-kind">${className(k)}</span>` : '');
    // 머리 = 죄종 · 칸 · 옵션만 — 값 다섯 열의 머리는 비운다(레벨 숫자는 헷갈린다 · 열 이름은 죄종 묶음 첫 줄의 단어 · ADR-1286)
    const head = `<thead><tr><th>${t('cx.sinLabel')}</th><th>${t('ix.opt.no')}</th><th>${t('ix.opt.name')}</th>${tables[0].words.map(() =>
        '<th class="ix-opt-word"></th>').join('')}</tr></thead>`;
    // 같은 칸 · 같은 갈래(물리 / 마법) · 레벨 다섯 칸 값이 모두 같은 변형은 한 줄 — 이름을 ` / ` 로 잇는다 (ADR-1282) · 값이 다르면 줄을 나눈다
    const sameLine = (a, b) => a.option === b.option && a.appliesTo === b.appliesTo
        && a.ranges.every((x, k) => x.min === b.ranges[k].min && x.max === b.ranges[k].max);
    const merge = rows => rows.reduce((out, r) => {
        const hit = out.find(x => sameLine(x, r));
        if (hit) hit.stats.push(r.stat); else out.push({ ...r, stats: [r.stat] });
        return out;
    }, []);
    const body = tables.map(tb => {
        const rows = merge(tb.slots.find(s => s.slot === slot)?.rows ?? []);
        if (!rows.length) return '';
        const color = sinColor(tb.sin);
        // 묶음 첫 줄 — 죄종 이름 칸(묶음 전체를 세로로) + 그 죄종 단어 다섯이 제 단의 열 위(= 그 열의 이름)
        const words = `<tr class="ix-opt-words"><th class="ix-opt-sin" rowspan="${rows.length + 1}" style="color:${color}">${sinName(tb.sin)}</th><td colspan="2"></td>`
            + tb.words.map(w => `<td class="ix-opt-w" style="color:${color}">${L(D.sinWords?.[tb.sin]?.[w.i]) || ''}</td>`).join('') + '</tr>';
        return `<tbody>${words}${rows.map((r, k) => {
            const optFirst = k === 0 || rows[k - 1].option !== r.option;
            const span = rows.filter(x => x.option === r.option).length;
            return `<tr${optFirst && k ? ' class="ix-opt-next"' : ''}>`
                + (optFirst ? `<td class="ix-opt-no" rowspan="${span}">${r.option}</td>` : '')
                + `<td class="ix-opt-name">${kindChip(r.appliesTo)}${r.stats.map(st => L(M.statLabel(st))).join(' / ')}</td>`
                + r.ranges.map(x => `<td class="ix-opt-val">${optRangeText(r.stat, { ...x, level: r.level })}</td>`).join('')   // 발동 레벨 행은 Lv.1~3 (ADR-1368)
                + '</tr>';
        }).join('')}</tbody>`;
    }).join('');
    return `<table class="ix-opt-table">${head}${body}</table>`;
}

/** 아이템 세그먼트 — 무기/방어구/물약/옵션을 한 번 더 가르고, 방어구는 장비 부위별로 · 물약은 종류별로 묶고 · 옵션은 부위 하나의 표다 (§9-1 · ADR-0179 · 0314 · 1278) */
function codexItem(p) {
    const bar = el('div', 'sub-bar');
    bar.appendChild(segmented(CODEX_ITEM_SEGS.map(id => ({ id, label: t(`ix.seg.${id}`) })), state.codexItemSeg,
        id => { state.codexItemSeg = id; render(); }));
    p.appendChild(bar);

    if (state.codexItemSeg === 'option') {
        // 부위 고르개 = **판 안 왼쪽 위 · 표 바로 위** (ADR-1285 — 1278 의 탭 줄 오른쪽 대체) · 옵션 탭에서만 서는 도구라 그 탭의 판 안에 둔다 ·
        //   표만 스크롤하고 고르개는 제자리 · 모르는 부위면 첫 부위
        const optSlots = D.slots.map(s => s.id);
        const optSlot = optSlots.includes(state.codexOptSlot) ? state.codexOptSlot : optSlots[0];
        const pick = el('div', 'ix-opt-bar');
        pick.appendChild(segmented(D.slots.map(s => ({ id: s.id, label: L(s) })), optSlot,
            id => { state.codexOptSlot = id; render(); }));
        p.appendChild(pick);
        // 표는 본문에서 스크롤하고 머리 줄은 위에 붙는다(`.ix-opt-table thead` sticky) · 부위마다 스크롤 자리를 따로 둔다
        const box = el('div', 'ix-body ix-opts box-body', codexOptionTable(optSlot));
        box.dataset.keep = `codex:item:option:${optSlot}`;
        p.appendChild(box);
        return;
    }
    // `ix-items` — 아이템 격자는 칸 폭 · 틈이 좁다(타일이 그림 · 이름뿐 · 묶음 머리에 폴더 경로 없음 · ADR-1086)
    const box = el('div', 'ix-body ix-items box-body');
    box.dataset.keep = `codex:item:${state.codexItemSeg}`;
    if (state.codexItemSeg === 'weapon') {
        // 무기 베이스 — **`weapon_base.csv` 전 행**을 편다(그림 묶음과 상관없다 · §9-1 · ADR-1055 — ADR-1051 의 「고른 묶음의 재고」 대체).
        //   무기군 하나 = 묶음 하나 · 묶음 안은 CSV 행 순(기본 → 단 1 · 2 · 3 · 단 안은 빠름 → 보통 → 느림) · 이름 = CSV 행.
        //   그림은 `itemArt` 가 찾고(uid 가 없으니 `baseId` 로) 없으면 검은 칸 — 퇴역 베이스는 CSV 에 없어 안 뜬다.
        //   묶음 순서는 `WEAPON_BASE_STEMS` 키 순(활 다음 석궁 · ADR-0180) · 거기 없는 CSV 무기군은 그 뒤에 CSV 순
        const groups = [...new Set([...Object.keys(M.WEAPON_BASE_STEMS), ...Object.keys(D.weaponBases ?? {})])]
            .filter(g => D.weaponBases?.[g]?.length);
        box.innerHTML = groups.map(g =>
            // 묶음 머리 = 무기군 이름 하나 — 「베이스」 · 장수 없음 · 제목 띠(ADR-1155)
            artGroup(L(D.weaponGroups?.[g] ?? g), null,
                //    `data-wbase` — 처음 나오는 레벨의 베이스 옵션 카드를 거는 손잡이(아래 · ADR-1056)
                //    오른쪽 아래 = 기준 레벨 `minIlvl`(무기 툴팁 머리글과 같은 값 · ADR-1157)
                D.weaponBases[g].map(b => itemTile(M.itemArt('weapon', g, null, b.id), L(b), `data-wgroup="${g}" data-wbase="${b.id}"`, b.minIlvl)), null, false)
        ).join('');
    } else if (state.codexItemSeg === 'potion') {
        // 물약 — **종류 하나가 묶음 하나**(`potion.csv:kind`)고 묶음 안의 순서는 CSV 행 순(= 단계 순)이다 (§9-1 · ADR-0314).
        // 이름은 **CSV 가 든다**(`L(row)`) — 무기 베이스처럼 i18n 에 같은 이름을 두 벌 두지 않는다.
        // 그림이 등록된 id 만 편다(방어구 베이스와 같은 규칙) · 칸 배경 `slot.webp` 는 어느 물약도 아니라 안 싣는다(ADR-0181 과 같은 이유)
        const rows = (D.potions ?? []).filter(row => M.POTION_ART_IDS.includes(row.id));
        box.innerHTML = [...new Set(rows.map(row => row.kind))].map(kind =>
            artGroup(t('ix.g.potion', { kind: t(`ix.pk.${kind}`) }), null,
                rows.filter(row => row.kind === kind).map(row => itemTile(M.potionArt(row.id), L(row), `data-potion="${row.id}"`)), null, false)
        ).join('');
    } else {
        // 비무기 베이스 — `equip_slot.csv` 의 부위 순서를 따르고, 각 부위가 소유한 `item_base.csv` id 로 그림 목록을 나눈다.
        // `ITEM_BASE_ART_IDS` 에 실제로 등록된 그림만 편다는 기존 규칙은 그대로다.
        box.innerHTML = D.slots.filter(slot => slot.id !== 'weapon').map(slot => {
            const bases = new Map((D.itemBases?.[slot.id] ?? []).map(base => [base.id, base]));
            const artIds = M.ITEM_BASE_ART_IDS.filter(id => bases.has(id));
            return artIds.length ? artGroup(L(slot), null,
                // 그림은 고른 묶음을 따른다 — Codex 는 방어구 · 장신구 그림이 없어 검은 칸이다 (§9-1 · ADR-1051)
                //   오른쪽 아래 = 기준 레벨 `tierMin`(`item_base.csv:tier_min_ilvl` · ADR-1157)
                //   `data-abase` — 처음 나오는 레벨의 베이스 옵션 카드를 거는 손잡이(아래 · ADR-1166)
                artIds.map(id => itemTile(M.itemArt(slot.id, null, null, id), itemBaseName(id), `data-aslot="${slot.id}" data-abase="${id}"`, bases.get(id).tierMin)), null, false) : '';
        }).join('');
    }
    p.appendChild(box);
    // 툴팁은 DOM 이 선 **뒤에** 건다 — 격자가 문자열이라 노드가 없다(스킬 세그먼트와 같은 문법 · `codexSkill`).
    //   카드는 게임이 쓰는 그것 그대로다 — 도감 전용 문구를 새로 쓰지 않는다 (§12 · tip.js:potionTipCard)
    for (const n of box.querySelectorAll('[data-potion]')) bindTipNode(n, () => potionTipCard(n.dataset.potion));
    for (const n of box.querySelectorAll('[data-wbase]')) bindTipNode(n, () => codexWeaponTipCard(n.dataset.wgroup, n.dataset.wbase));
    for (const n of box.querySelectorAll('[data-abase]')) bindTipNode(n, () => codexArmorTipCard(n.dataset.aslot, n.dataset.abase));
}

/**
 * 스킬 세그먼트 — `skill.csv` 전 행을 **직업으로 묶는다** (§9-1 개정 2026-09-08 사용자 지시).
 * **[개정 2026-09-09 — 1스킬 = 1직업]** 묶는 일이 `owner_id` 하나로 끝난다. ~~무기군 액티브를 그 직업 그룹에
 * 함께 세우던 갈래~~ 는 무기군 고정 폐기(skill_design §12-1 규칙 2)로 사라졌다 — 무기는 이제 **직업 풀의 스킬을
 * 담는 그릇**이라 도감에 따로 설 것이 없다(어느 스킬이 어느 무기에 붙었는지는 그 무기의 툴팁이 답한다).
 * 행이 0개인 직업은 그룹째 안 선다 — 「0장인 직업은 타일이 없다」(영웅 초상)와 같은 규칙이다.
 *
 * 아이콘은 **게임이 부르는 그림 그대로**다: `skillIcon` 은 제 파일이 없으면 해시 폴백으로 남의 그림을 잡는다
 * (`slotArt`·`itemArt` 와 다르다 — 스킬은 「제 그림은 아니어도 늘 같은 그림」이면 되기 때문).
 * 묶음 머리는 직업·전직 이름의 제목 띠이며 폴더 경로·장수·파일명은 표시하지 않는다.
 *
 * **일반 스킬 탭은 스킬 도감이다** [2026-10-20 · ADR-0680 — ~~레벨 핍 · 진행 막대~~ ADR-0650] — 레벨 없는 목록이다. 타일 = 그림 · 이름
 * 툴팁은 설명 아래 획득처 + 오른쪽 Lv.1~9 옵션 두 장이다(`tip.js:codexSkillTipCard`).
 */
function codexSkill(p) {
    const rows = D.skillRows ?? [];
    // 출처 칩은 안 단다 — 그룹 머리가 이미 직업을 말하고, `owner_kind` 는 이제 전부 `job` 이라 더 말해 주는 것이 없다
    // 일반 스킬 타일 = 그림 · 이름. 책이 안 되는 스킬(`skill.bookable` — 사제 소환)은 획득처가 없어 툴팁이 스킬 카드 한 장이다 ·
    //   `data-codex` = 두 장 툴팁을 거는 손잡이
    const tile = r => {
        const id = r.skill_id, src = M.skillIcon(id), name = L(skillInfo(id).name);
        const art = `<span class="ix-art box">${src ? `<img src="${src}" alt="${name}" loading="lazy" onerror="this.remove()">` : ''}</span>`;
        return `<div class="ix-tile ix-codex" data-skill="${id}"${SYS.skill.bookable(id) ? ' data-codex="1"' : ''}>${art}<span class="ix-name">${name}</span></div>`;
    };

    // 안쪽 탭 — **일반 스킬 · 전직 스킬** (ADR-0335 — ADR-0299 의 직업 탭 다섯 대체). 직업은 탭이 아니라 묶음이다.
    //   아이템 안쪽 세그먼트(ADR-0179)와 같은 자리 · 같은 모양
    const bar = el('div', 'sub-bar');
    bar.appendChild(segmented(CODEX_SKILL_SEGS.map(id => ({ id, label: t(`ix.seg.${id}`) })), state.codexSkillSeg,
        id => { state.codexSkillSeg = id; render(); }));
    p.appendChild(bar);

    // **조밀 격자** (ADR-0075) — 그림만 작아지고 묶는 문법 · 타일이 든 것은 그대로다
    const box = el('div', 'ix-body ix-skills dense box-body');
    box.dataset.keep = `codex:skill:${state.codexSkillSeg}`;
    const classes = D.classes ?? [];
    if (state.codexSkillSeg === 'adv') {
        // 전직 스킬 — **전직 하나가 묶음 하나**(ADR-0299)이고 순서는 직업(`class.csv` 행) 순 → `advance.csv:sort_order` 순이다.
        //   묶음 안은 `skill.csv` 의 `owner_kind=advance` 행(CSV 순) — 일반 탭과 같은 타일 · 같은 툴팁이다 [2026-10-02 · ADR-0472].
        //   그림 칸만 `adv` — 바탕이 전직 색이다(§2 「스킬 그림」 · ADR-0301)
        //   **직업 하나가 한 줄**이고 그 직업의 전직 박스가 줄에 나란히 선다(ADR-0336) — 줄 머리는 없다(전직 이름이 직업을 말한다)
        const advTile = r => artTile(M.skillIcon(r.skill_id), L(skillInfo(r.skill_id).name), 'box adv', `data-skill="${r.skill_id}"`, 'none');
        const advs = D.advanceRows ?? [];
        box.innerHTML = classes.map(c => advs.filter(a => a.class_id === c.id)
            .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
            .map(a => [a, rows.filter(r => r.owner_kind === 'advance' && r.owner_id === a.advance_id)])
            .filter(([, rs]) => rs.length))
            .filter(groups => groups.length)
            .map(groups => `<div class="ix-row">${groups.map(([a, rs]) =>
                artGroup(L({ ko: a.name_kr, en: a.name_en, zh: a.name_zh }), null, rs.map(advTile), null, false)).join('')}</div>`).join('');
    } else {
        // 일반 스킬 — **직업 하나가 묶음 하나**로 다섯 직업이 한 화면에 선다(ADR-0075 · 0335). 그룹 안의 순서는 CSV 순(= priority 순).
        //   **스킬이 0개인 직업은 묶음이 안 선다** — 확장 직업(`release=expansion`)은 `class.csv` 에 행만 있고 스킬이 없다
        //   카드 안은 **칸 없이 같은 간격**(ADR-0478 — 0475 의 티어 칸 셋 대체) — 1 → 2 → 3티어(`skill.csv:tier`) · 티어 안은 CSV 순.
        //   열 폭은 **고정**(조밀 격자 칸 폭)이고 왼쪽부터 붙여 선다 — 그림이 직업 사이에서도 세로로 줄을 맞춘다.
        //   티어 이름은 각 티어 묶음 왼쪽에 둬 별도의 머리 행 높이를 쓰지 않는다.
        const ownOf = c => rows.filter(r => r.owner_kind === 'job' && r.owner_id === c.id)
            .sort((a, b) => a.tier - b.tier);   // 안정 정렬 — 티어 안은 CSV 순 그대로
        box.innerHTML = classes.map(c => {
            const own = ownOf(c);
            const cells = own.map(tile);
            const tiers = [...new Set(own.map(r => r.tier))];
            const body = `<div class="ix-flat">${tiers.map(tier => `<div class="ix-tier-group"><div class="ix-tier-side muted">${t('ix.tier', { n: tier })}</div><div class="ix-tier-skills">${own.filter(r => r.tier === tier).map(tile).join('')}</div></div>`).join('')}</div>`;
            return own.length ? artGroup(t('ix.g.skillCls', { cls: className(c.id) }), null, cells, body, false) : '';
        }).join('');
    }
    p.appendChild(box);

    // 툴팁은 DOM 이 선 **뒤에** 건다 (격자가 문자열이라 노드가 없다). 카드는 캐릭터 탭 · 관전과 같은 것을 그대로 부른다 —
    // 화면 전용 문구를 새로 쓰지 않는다 (§12 · tip.js:skillTipCard). 전투 맥락(주기 · 공격력)은 없으므로 문장이 그 조각을 접는다
    //   책이 되는 일반 스킬은 **두 장 · 카드 옆에 붙는다**(설명 아래 획득처 + 오른쪽 레벨별 옵션 — 2026-11-15 · 몬스터 툴팁과 같은 이유 · ADR-0206)
    for (const n of box.querySelectorAll('[data-skill]')) {
        const id = n.dataset.skill;
        if (n.dataset.codex) bindTipNode(n, () => codexSkillTipCard(id), { anchor: true });
        else bindTipNode(n, () => skillTipCard({ id }, { source: n.dataset.src }));
    }
}

/**
 * **이펙트 세그먼트** [2026-10-05 사용자 지시 · §9-1 · ADR-0513 · 세그먼트로 올라옴 ADR-0559] — 관전의 유닛 카드와 같은 카드를 스킬 하나에 한 장씩 깔고,
 * 카드를 누르면 그 스킬의 관전 이펙트가 그 카드에 선다(연출은 fx.js 가 관전 그대로 그린다 · 설정의 켜고 끄기와 상관없이 선다).
 * 첫 줄 = **그림체 탭**(`ART_STYLES`) + [▶ 전부 재생] — 탭은 그림 파일 하나만 바꾼다(관전은 늘 실전 그림체 · ADR-0559).
 * 묶음 = 기본 공격 → 직업(`class.csv` 행 순 · 안은 티어 → CSV 순 — 일반 탭과 같다) → 전직(직업 순 → `advance.csv:sort_order`) → 몬스터.
 * 그림이 준비된 오오라는 도감에서만 미리 본다(전투의 상시 오오라 제외는 유지). 사건이 둘인 스킬은 한 박자씩 차례로 선다
 */
let fxPreviewN = 0;   // 몇 번째 재생인가 — 흩어짐이 매번 달라진다(관전에서 사건마다 다른 것과 같다)
function codexFx(p) {
    const style = state.codexFxStyle;
    const comparing = style === 'compare';
    if (!comparing) fxPreload(style);
    // 그림체 탭 — 아이템 · 스킬 안쪽 세그먼트와 같은 자리 · 같은 모양. 실전 그림체에는 「실전」이 붙는다
    const bar = el('div', 'sub-bar');
    const tabs = ART_STYLES.map(id => ({ id, label: id === fxArtStyle() ? t('ix.fxs.live', { name: t(`ix.fxs.${id}`) }) : t(`ix.fxs.${id}`) }));
    tabs.push({ id: 'compare', label: t('ix.fx.compare') });
    bar.appendChild(segmented(tabs, style,
        id => { state.codexFxStyle = id; render(); }));
    p.appendChild(bar);
    const rows = (D.skillRows ?? []).filter(r => r.cast !== 'aura' || SKILL_ART[r.skill_id]), effs = D.skillEffectRows ?? [];
    const groups = [{ title: t('bt.basicAttack'), cards: [{ id: null, kinds: ['basic'], ty: 'physical' }] }];
    const add = (title, rs) => {
        if (rs.length) groups.push({ title, cards: rs.map(r => ({ id: r.skill_id, ...previewOf(r.skill_id, effs.filter(e => e.skill_id === r.skill_id), r.target) })) });
    };
    const classes = D.classes ?? [], advs = D.advanceRows ?? [];
    for (const c of classes) add(t('ix.g.skillCls', { cls: className(c.id) }),
        rows.filter(r => r.owner_kind === 'job' && r.owner_id === c.id).sort((a, b) => a.tier - b.tier));
    for (const c of classes) for (const a of advs.filter(a => a.class_id === c.id).sort((x, y) => Number(x.sort_order) - Number(y.sort_order)))
        add(L({ ko: a.name_kr, en: a.name_en, zh: a.name_zh }), rows.filter(r => r.owner_kind === 'advance' && r.owner_id === a.advance_id));
    add(t('cx.seg.monster'), rows.filter(r => r.owner_kind === 'monster'));

    // 카드 = 관전 카드(`.unit` — 초상 칸 + 오른쪽 칸 · 팝업 층)를 그대로 쓰고 오른쪽 칸만 스킬 그림 · 이름이다. 맞는 쪽은 몬스터 카드
    const card = (c, gi, ci, compareStyle = null) => {
        const icon = c.id ? M.skillIcon(c.id) : null, name = c.id ? L(skillInfo(c.id).name) : t('bt.basicAttack');
        const face = compareStyle && M.facePath('hero/knight_1.webp');
        const label = compareStyle ? t(`ix.fxs.${compareStyle}`) : name;
        return `<div class="unit-slot cx-fx-card"><div class="unit enemy" data-g="${gi}" data-c="${ci}"${c.id ? ` data-skill="${c.id}"` : ''}>` +
            `<div class="unit-body"><div class="sprite${face ? ' has-face' : ''}">${face ? `<img src="${face}" alt="">` : ''}</div><div class="cx-fx-info">` +
            `${icon ? `<img src="${icon}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span>${label}</span></div></div>` +
            `<div class="pop-layer"></div></div></div>`;
    };
    const box = el('div', 'ix-body box-body cx-fx');
    if (comparing) {
        box.classList.add('cx-fx-comparison');
        const select = el('select', 'cx-fx-select');
        select.setAttribute('aria-label', t('cx.seg.skill'));
        for (const g of groups.slice(1)) {
            const options = document.createElement('optgroup');
            options.label = g.title;
            for (const c of g.cards.filter(c => SKILL_ART[c.id])) options.appendChild(new Option(L(skillInfo(c.id).name), c.id));
            select.appendChild(options);
        }
        select.value = state.codexFxPick ?? 'mag_meteor';
        select.onchange = () => { state.codexFxPick = select.value; render(); };
        const c = groups.flatMap(g => g.cards).find(c => c.id === select.value);
        const replay = el('button', 'btn sm', t('ix.fx.replay'));
        const controls = el('div', 'sub-bar cx-fx-controls');
        controls.append(select, replay);
        const grid = el('div', 'cx-fx-grid cx-fx-compare');
        // 큰 그림 = 그 그림체 표의 첫 그림 — 다크 카툰 · 금속박 · 거친 잉크에 그림이 없는 스킬은 빈 칸이다(카드는 코드 조합 · ADR-1448)
        grid.innerHTML = ART_STYLES.map((s, i) => {
            const drawing = artDrawing(c.id, s);
            return `<div class="cx-fx-study">${drawing ? `<img class="cx-fx-drawing" src="${skillArtUrl(drawing)}" alt="" onerror="this.style.visibility='hidden'">` : '<div class="cx-fx-drawing"></div>'}${card(c, 0, i, s)}</div>`;
        }).join('');
        box.append(controls, grid);
        p.appendChild(box);
        const units = [...grid.querySelectorAll('.unit')].map(node => ({ key: c.id, side: 'enemy', node }));
        const ready = Promise.all(ART_STYLES.map(s => fxPreload(s, [c.id])));
        let sequence = 0;
        const playTogether = async () => {
            const ticket = ++sequence;
            await ready;
            if (!box.isConnected || ticket !== sequence) return;
            for (const u of units) u.node.querySelector('.fx-layer')?.remove();
            const seed = ++fxPreviewN;
            c.kinds.forEach((k, i) => setTimeout(() => {
                if (!box.isConnected || ticket !== sequence) return;
                units.forEach((u, j) => fxPreview(seed, u, c.id, k, c.ty, ART_STYLES[j]));
            }, i * 650));
        };
        replay.onclick = playTogether;
        grid.onclick = playTogether;
        playTogether();
        return;
    }
    box.dataset.keep = 'codex:fx';   // 그림체가 바뀌어도 스크롤은 그 자리 — 같은 스킬을 견준다
    box.innerHTML = groups.map((g, gi) => `<div class="ix-group"><div class="ix-head"><span class="ix-title">${g.title}</span>` +
        `<button class="btn sm cx-fx-play" data-g="${gi}">▶</button></div>` +
        `<div class="cx-fx-grid">${g.cards.map((c, ci) => card(c, gi, ci)).join('')}</div></div>`).join('');
    p.appendChild(box);

    // 카드 하나 재생 — 다시 그리지 않는다(카드 안에 조각만 붙었다 스스로 걷힌다)
    const play = async c => {
        if (c.id) await fxPreload(style, [c.id]);
        c.kinds.forEach((k, i) => setTimeout(() => fxPreview(++fxPreviewN, c.u, c.id, k, c.ty, style), i * 600));
    };
    for (const n of box.querySelectorAll('.unit[data-g]')) {
        const c = groups[+n.dataset.g].cards[+n.dataset.c];
        c.u = { key: c.id ?? 'basic', side: 'enemy', node: n };
        n.onclick = () => play(c);
        if (c.id) bindTipNode(n, () => skillTipCard({ id: c.id }, {}));
    }
    for (const b of box.querySelectorAll('.cx-fx-play')) b.onclick = () => groups[+b.dataset.g].cards.forEach(play);
    const all = el('button', 'btn sm cx-fx-all', t('ix.fx.playAll'));
    all.onclick = () => groups.forEach(g => g.cards.forEach(play));
    bar.appendChild(all);
}

/** 마스터리 세그먼트 — 죄종 · 직업 · 전직별로 인게임 판을 세 개씩 편다. 실제 랭크·영웅 소속은 읽지 않는다. */
function codexMastery(p) {
    const rows = D.masteryNodes ?? [];
    const bar = el('div', 'sub-bar');
    bar.appendChild(segmented(CODEX_MASTERY_SEGS.map(id => ({ id, label: t(`ix.mastery.${id}`) })), state.codexMasterySeg,
        id => { state.codexMasterySeg = id; render(); }));
    p.appendChild(bar);

    const previewNode = row => {
        const unlockLevel = row.unlock_key === '-' ? 1 : D.balance[row.unlock_key];
        const gate = SYS.hero.masteryById[row.node_id]?.gate ?? null;
        return {
            id: row.node_id, stat: row.stat, name: { ko: row.name_kr, en: row.name_en, zh: row.name_zh }, tier: row.tier,
            value: D.balance[row.value_key], maxRank: D.balance[row.max_rank_key],
            rank: 0, total: 0, unlockLevel, unlocked: unlockLevel <= 1,
            canLearn: false, gate, on: true,
            cond: SYS.hero.masteryById[row.node_id]?.cond ?? null,   // 조건부 칸의 조건 한 줄 (2026-10-05)
        };
    };
    const nodesFor = (tree, owner) => rows
        .filter(row => row.tree_kind === tree && (row.owner_id === '*' || row.owner_id === owner))
        .map(previewNode);
    const classes = (D.classes ?? []).filter(c => rows.some(row => row.tree_kind === 'class' && row.owner_id === c.id));
    const box = el('div', 'codex-mastery-grid box-body');
    box.dataset.keep = `codex:mastery:${state.codexMasterySeg}`;
    if (state.codexMasterySeg === 'sin') {
        for (const id of Object.keys(M.SINS)) box.appendChild(masteryBox({
            title: t('sk.sinTree', { sin: sinName(id) }),   // 스킬 창 판과 똑같이 — 층 태그 없이 · 띠는 숫자 0 (ADR-1116)
            nodes: nodesFor('sin', id), preview: true, bands: true, sin: id,
        }));
    } else if (state.codexMasterySeg === 'class') {
        for (const c of classes) box.appendChild(masteryBox({
            title: t('sk.mastery', { cls: className(c.id) }),
            nodes: nodesFor('class', c.id), preview: true, bands: true, cls: c.id,
        }));
    } else {
        // 전직 — **갈래 하나가 판 하나** · **직업 하나가 한 줄**(갈래 셋 · `class.csv` 행 → `advance.csv:sort_order`) ·
        //   줄마다 위에 직업 이름 + 선 머리(캐릭터 세그먼트 묶음 머리와 같은 꼴 · 판 머리에 직업 부제가 없다) (§9-1 · ADR-0557 · ADR-1117)
        box.classList.add('adv');
        const skillsOf = a => (D.skillRows ?? []).filter(r => r.owner_kind === 'advance' && r.owner_id === a.advance_id)
            .sort((x, y) => Number(x.priority) - Number(y.priority)).map(r => r.skill_id);
        for (const c of D.classes ?? []) {
            const boards = (D.advanceRows ?? []).filter(a => a.class_id === c.id).sort((x, y) => Number(x.sort_order) - Number(y.sort_order))
                .map(a => [a, skillsOf(a)]).filter(([, skills]) => skills.length);
            if (!boards.length) continue;
            box.appendChild(el('div', 'cx-adv-cls', `<span>${className(c.id)}</span>`));
            for (const [a, skills] of boards) box.appendChild(codexAdvanceBoard(a, c, skills));
        }
    }
    p.appendChild(box);
}

/**
 * 도감 전직 판 — 스킬 창의 전직 판(`advanceBoard`)과 똑같은 판(머리 · 띠 · 세 줄)을 **읽기 전용 · 0 랭크**로 편다 (§9-1 · ADR-0557 · ADR-1085 · ADR-1116).
 * 맨 위 = 갈래의 전직 스킬 셋(툴팁 = 스킬 카드 Lv.1) · 아래 가로 두 줄 = 고른 스킬 하나의 크기 · 변형 1 · 변형 2 · 공통 줄(순서 ADR-1112).
 * 스킬 칸을 누르면 아래 스킬 줄이 그 스킬로 바뀐다(`state.cxAdvPick` · 처음 = 첫 스킬 · 세이브 아님) — 다른 칸은 누를 수 없다
 */
function codexAdvanceBoard(a, c, skills, options = {}) {
    const max = D.balance.advance_row_points;
    const common = (SYS.skill.commons.get(a.advance_id) ?? []).map(x => ({ ...x, rank: 0, max, value: x.per }));
    const requested = options.pick ?? state.cxAdvPick[a.advance_id];
    const pick = skills.includes(requested) ? requested : skills[0];
    const tails = SYS.skill.tails.get(pick);
    const box = el('div', 'sk-box adv-board adv-tree');
    const cell = id => `<div class="sk-cell icon-only${id === pick ? ' taken' : ' swap'}" role="button" tabindex="0" aria-pressed="${id === pick}" data-advskill="${id}" aria-label="${L(skillInfo(id).name)}"><span class="adv-ico" aria-hidden="true">${skillImg({ id })}</span></div>`;
    // 스킬 창 전직 판과 똑같이 — 머리 = 전직 아이콘 + 「<전직 이름> 마스터리」 · 전직 색 · 줄 위 띠 = 줄 이름 · 선 · 「0 / 상한」(전직 스킬은 하나 · ADR-1113) (ADR-1116)
    box.innerHTML = `
        ${advHead(box, a.advance_id, c.id, L({ ko: a.name_kr, en: a.name_en, zh: a.name_zh }))}
        <div class="sk-grid">
            <div class="sk-tier">${advBand('skill', 0, 1)}<div class="sk-row adv-skill-row">${skills.map(cell).join('')}</div></div>
            <div class="sk-tier">${advBand('line', 0, max)}<div class="sk-row adv-line-row">${tails ? ADV_SLOTS.map((_, i) => advRowCell(pick, i, 0, false, false, max)).join('') : ADV_ROW_EMPTY}</div></div>
            <div class="sk-tier">${advBand('common', 0, max)}<div class="sk-row adv-common-row">${common.map((x, i) => advCommonCell(x, i, false, a.advance_id)).join('')}</div></div>
        </div>`;
    box.querySelectorAll('[data-advskill]').forEach(sc => {
        bindTipNode(sc, () => skillTipCard({ id: sc.dataset.advskill }, {}));
        sc.onclick = () => {
            if (options.onPick) options.onPick(sc.dataset.advskill);
            else { state.cxAdvPick[a.advance_id] = sc.dataset.advskill; render(); }
        };
        sc.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sc.click(); } };
    });
    box.querySelectorAll('[data-advcommon]').forEach(x => bindTipNode(x, () => advCommonTip(common[Number(x.dataset.advcommon)])));
    box.querySelectorAll('[data-advtail]').forEach(x => bindTipNode(x, () => advTailTip(tails[ADV_SLOTS[Number(x.dataset.slot)]], Number(x.dataset.slot), 0, max)));
    return box;
}

/* ═══════════ 도움말 ═══════════
   2026-08-26 사용자 지시 — 인게임 패널에는 설명 문장을 두지 않는다. 규칙·근거·미구현 안내는 전부 이 탭으로 모았다.
   실제 탭의 사용법과 규칙을 한/영 문구로 정리하고, 수치는 같은 시스템과 CSV에서 조회한다 (SCREEN_DESIGN §12 · ADR-0946).
   주제마다 독립된 폴더 탭을 두고, 고른 폴더 본문만 박스 안에서 스크롤한다 (ADR-0964). */

/** 왼쪽 탭 순서와 같은 목차. 잠긴 탭도 안내하며, 개발 전용 탭은 NAV_GROUPS가 가릅니다.
 * 문구는 i18n의 help.<tab>.<topic>에, 값은 실제 시스템/CSV 조회 결과에 둡니다 (ADR-0946). */
function helpSections() {
    const B = D.balance;
    const limits = SYS.game.limitsOf(G);
    const topics = {
        expedition: ['first_steps', 'start', 'rounds', 'stages', 'repeat', 'farming', 'spectate', 'controls', 'rewards', 'firstclear', 'review', 'shrines', 'difficulty', /* @include hell */ 'hell_debuffs', /* @end */ 'offline'],
        explore: ['map', 'tickets', 'depart', 'run', 'rewards', 'recall'],   // 탐험 판 (R590 — ~~purpose · time · claim~~ 옛 시간제)
        party: ['members', 'leader', 'formation', 'potions', 'threshold', 'tactics', 'tactic_choices', 'changes'],
        character: ['identity', 'stats', 'growth', 'goblin', 'equipment', 'equipment_slots', 'rarity', 'sins', 'inventory', 'salvage', 'skills', 'weapon_skills', 'speed', 'defenses', 'penetration', 'damage_kinds', 'critical_effects', 'farming_stats', 'ailments', 'channeling', 'mastery', 'dismiss'],
        research: ['build', 'first_steps', 'requirements', 'unlocks', 'locked'],
        tavern: ['hire', 'choosing', 'reroll', 'visitors', 'commissions', 'fame', 'gambling'],   // ~~keep~~ 2026-11-16 보관 삭제 (R519)
        shop: ['buy', 'restock', 'consumables', 'books', 'trade', 'special'],
        forge: ['overview', 'smith', 'potions', 'upgrade', 'temper', 'enchant', 'combine', 'craft'],
        library: ['basics', 'sources', 'craft', 'learn', 'upgrade', 'advance', 'points'],
        resource: ['lines', 'production', 'materials', 'assignment', 'jobs'],   // ~~research~~ — 연구째 걷음(R618 · ADR-1478) · ~~hero_effects~~ — 능력치 단계 효과를 꺼 둔 동안 안 세운다(2026-11-30 · PLAN_lab_seats D9 · 문구 `help.resource.hero_effects.*` 는 남긴다)
        colosseum: ['prepare', 'floors', 'retry', 'rules'],
        arena: ['rating', 'opponents', 'defense', 'friendly', 'results'],
        codex: ['monsters', 'classification', 'race_traits', 'milestones', 'library_unlocks', 'art', 'skills', 'effects'],
        help: ['browse', 'common_terms', 'controls', 'when_stuck', 'settings', 'newgame', 'saving', 'away', 'credits'],
        lab: ['generator', 'rolling', 'results', /* @include raid */ 'raid_overview', 'raid_patterns', 'raid_trial', /* @end */ 'duel'],
    };
    const harderFloor = SYS.game.endlessFloors.find(f => f.type !== 'rival' && f.difficulty !== D.difficultyList[0].id);
    const common = {
        party: limits.party, expeditions: limits.expeditions, restart: B.repeat_restart_sec,
        cooldown: B.potion_cooldown_sec, duelSize: SYS.arena.teamSize,
        starterCount: B.party_size_max,
        levelCap: B.hero_level_cap, castCharges: B.cast_charge_max, offlineHours: B.dispatch_offline_cap_hours,
    };
    const args = {
        'party.tactics': { usedCap: B.tactic_used_cap },
        'character.mastery': { sinGear: B.mastery_t3_sin_gear_min },
        'tavern.hire': { hire: B.tavern_hire_cost.toLocaleString() },
        'tavern.reroll': { refresh: B.tavern_refresh_hours * 60 },   // 분 단위로 찍는다 (ADR-1110)
        'tavern.commissions': { slots: limits.commissionSlots },
        'tavern.gambling': {
            lines: SYS.gamble.lines.length, trigger: B.gamble_hold_trigger,
            respins: B.gamble_hold_respins, batch: B.gamble_batch_spins,
        },
        // 탐험 표 — 정예 · 스테이지보스 처치 한 번의 표 확률(%) · 지점이 열릴 때 주는 표 수 (R590 · help.explore.tickets)
        'explore.tickets': { elite: +(B.explore_ticket_drop_elite * 100).toFixed(1), boss: +(B.explore_ticket_drop_boss * 100).toFixed(1), first: B.explore_first_ticket_n },
        'shop.restock': { refresh: B.shop_refresh_hours },
        'shop.trade': { receive: B.shop_trade_receive, hours: B.trade_visit_hours },
        'library.sources': { shard: B.book_salvage_shard },
        'library.craft': { shards: B.skill_craft_shards, shards2: B.skill_craft_shards_t2, gold: B.skill_craft_gold.toLocaleString() },
        'library.learn': { level: B.skillbook_learn_level },
        'library.advance': { level: B.advance_unlock_level, gold: B.advance_gold.toLocaleString() },
        'library.points': { row: B.advance_row_points },
        'resource.production': { hours: B.dispatch_offline_cap_hours },
        'colosseum.floors': { total: SYS.game.endlessFloors.length,
            difficulty: harderFloor ? t('cs.monsterDifficulty', { n: harderFloor.no, diff: L(D.difficulties[harderFloor.difficulty].name) }) : '' },
        // 처치 하나 = 단 몫 × 등급 배율 — 배율 1 인 등급(일반)은 안 적는다 (monster_design §8 · R539)
        'codex.monsters': { per: D.difficultyList.map(d => `${L(d.name)} ${d.codexExp}`).join(' · '),
            grade: Object.entries(D.codexGradeMult).filter(([, v]) => v !== 1)
                .map(([g, v]) => `${L({ ko: D.grades[g]?.grade_kr, en: D.grades[g]?.grade_en, zh: D.grades[g]?.grade_zh })} ×${v}`).join(' · ') },
        // 구간마다 「Lv.1 ~ 20 = 50,000」 — 구간 끝의 누적 문턱 (ADR-1261)
        'codex.milestones': { list: SYS.game.codexSegments().map(s => `Lv.${s.from} ~ ${s.to} ${D.codexLevels[s.to - 1].toLocaleString()}`).join(' · '),
            seg: SYS.game.codexSegments()[0] ? SYS.game.codexSegments()[0].to - SYS.game.codexSegments()[0].from + 1 : 0 },
    };
    return TABS.filter(id => Object.hasOwn(topics, id)).map(id => ({
        id,
        title: t(`nav.${id}`),
        groups: topics[id].map(topic => {
            const raidTopic = id === 'lab' && topic.startsWith('raid_');
            const key = raidTopic ? `help.raid.${topic.slice(5)}` : `help.${id}.${topic}`;
            const body = [t(`${key}.body`, { ...common, ...args[`${id}.${topic}`] })];
            // 기본 능력치 설명은 카드와 같은 사전 — 도움말에서도 일곱 효과를 바로 읽습니다.
            if (id === 'character' && topic === 'stats') {
                body.push(...D.heroAttributes.map(a => `<b>${L(a)}</b> — ${t(`st.desc.${a.id}`).replaceAll('<br>', ' · ')}`));
            }
            return { id: topic, h: raidTopic ? `${t('lab.tool.raid')} · ${t(`${key}.title`)}` : t(`${key}.title`), body };
        }),
    }));
}

/* ═══════════ 실험실 (SCREEN_DESIGN §18 · ADR-0580 · ADR-0610) ═══════════
   **개발 장치다** — 게임의 굴림을 손으로 돌려 본다. 굴림은 로직이 한다(`battle.rollMonsterDrop` — 스폰 · 처치와 같은 함수) ·
   조건 줄도 로직이 낸다(`battle.monsterGearSpec` · `game.stageLevel`). 렌더러는 고른 값과 씨앗만 넘긴다.
   **세이브와 무관하다** — 굴린 것은 `state.lab.rolls` 에만 산다(인벤토리에 안 들어간다).
   걷어내려면 `NAV_GROUPS` 의 `lab` · 이 묶음 · `?lab=` 분기 · style.css 「실험실」 섹션 · i18n `nav.lab` · `lab.*` (§18) */

/** 도구 순서 — 아이템 생성기 오른쪽에 레이드 연습 · 그 오른쪽에 결투 시험(ADR-1070)을 둔다. */
const LAB_TOOLS = ['item', /* @include raid */ 'raid', /* @end */ 'duel'];
/** 기록 칸 상한 — 넘치면 오래된 것부터 빠진다 · 화면 상수다(CSV 가 아니다 · §18) */
const LAB_KEEP = 60;

/** 지금 고른 것 — 챕터 · 그 챕터 장소들 · 몬스터 · 등급 · 단 · 스테이지 레벨. 고른 값이 사라졌으면 첫 것으로 떨어진다 */
function labPick() {
    const L0 = state.lab;
    const ch = chapterOf(L0.chapter) ?? D.chapterList[0];
    // 장소마다 일반몹(idx 순) + 보스 — 도감 몬스터 목록과 같은 몬스터 · 전투에 안 나오는 `???` 자리는 없다 (§18)
    const places = codexStages().filter(st => st.chapter === ch.id);
    const all = places.flatMap(st => st.monsters.map(m => ({ ...m, place: st })));
    const pick = all.find(m => m.id === L0.monster) ?? all[0];
    // 보스는 제 등급 하나(누를 수 없다) · 일반몹은 일반 · 정예
    const grade = pick.boss ? D.monsters[pick.id].spawn_grade : L0.grade === 'elite' ? 'elite' : 'normal';
    const diff = ch.id <= (D.difficulties[L0.diff]?.lastChapter ?? 0) ? L0.diff : D.difficultyList[0].id;
    // 스테이지 레벨 — 안 정했으면 그 장소 첫 칸의 그 단 레벨이다 (§18 · ADR-0610)
    const level = L0.level ?? SYS.game.stageLevel(pick.place.id, diff);
    return { ch, places, pick, grade, diff, level };
}

/** n 번 굴린다 — 한 번 = 그 몬스터 한 마리에 차림을 입히고 하나를 떨어뜨린다. 씨앗은 결투장과 같은 무작위 · 파티가 없어 매직찬스 0 */
function labRoll(n) {
    const { pick, grade, level, diff } = labPick();
    for (let i = 0; i < n; i++) {
        const r = SYS.battle.rollMonsterDrop(makeRng(crypto.getRandomValues(new Uint32Array(1))[0]), pick.id, grade, level, 0, diff);
        if (r?.drop) state.lab.rolls.unshift(r.drop);
    }
    state.lab.rolls.length = Math.min(state.lab.rolls.length, LAB_KEEP);
}

function renderLab(main) {
    // 도구 탭 줄 — 도감 세그먼트와 같은 자리(박스 바로 위 · ADR-0580)
    const selected = LAB_TOOLS.includes(state.lab.tool) ? state.lab.tool : LAB_TOOLS[0];
    const tabs = segmented(LAB_TOOLS.map(id => ({ id, label: t(`lab.tool.${id}`) })), selected,
        id => { state.lab.tool = id; render(); });
    tabs.classList.add('cx-tabs');
    tabs.dataset.labTools = '';
    main.appendChild(tabs);
    /* @include raid */
    if (selected === 'raid') { renderRaid(main); return; }
    /* @end */
    if (selected === 'duel') { renderLabDuel(main); return; }
    const p = el('div', 'panel page lab');
    labItem(p);
    main.appendChild(p);
}

/** 아이템 생성기 — 왼쪽 조건 · 오른쪽 결과 (§18) */
function labItem(p) {
    const cur = labPick();
    const body = el('div', 'box-body lab-item');
    body.appendChild(labCond(cur));
    body.appendChild(labOut());
    p.appendChild(body);
}

/** 조건 패널 — 챕터 · 몬스터 · 등급 · 난이도 · 스테이지 레벨 · 조건 줄 · [굴리기] [×10] */
function labCond({ ch, places, pick, grade, diff, level }) {
    const col = el('div', 'lab-cond');
    col.dataset.keep = 'lab:cond';
    const row = (key, node) => {
        const r = el('div', 'lab-row');
        r.appendChild(el('span', 'lab-h', t(key)));
        r.appendChild(node);
        col.appendChild(r);
        return r;
    };
    // 챕터 — 도감 몬스터와 같은 줄 · 죄종 색 · 표에 있는 전부(6 · 7장도 · §18)
    const chSeg = segmented(D.chapterList.map(c => ({ id: c.id, label: `Ch${c.id} ${L(c.name)}`, color: sinColor(c.sin) })), ch.id,
        id => { Object.assign(state.lab, { chapter: id, monster: null, level: null }); render(); });
    row('lab.h.chapter', chSeg);
    // 몬스터 — 장소마다 한 줄: 장소 이름 + 칩(얼굴 + 이름 · 일반몹 뒤에 보스). 고르면 레벨은 그 장소 첫 칸으로 돌아간다
    const mons = el('div', 'lab-places');
    for (const st of places) {
        const line = el('div', 'lab-place');
        line.appendChild(el('span', 'lab-place-name', `<span class="muted">${M.roman(st.num)}</span> ${L(st.name)}`));
        const chips = el('div', 'lab-chips');
        for (const m of st.monsters) {
            const b = el('button', `lab-mon${m.id === pick.id ? ' on' : ''}${m.boss ? ' boss' : ''}`,
                `${faceChip(m.id)}<span class="lab-mon-name">${L(monsterName(m.id))}</span>`);
            b.onclick = () => { Object.assign(state.lab, { monster: m.id, level: null }); render(); };
            chips.appendChild(b);
        }
        line.appendChild(chips);
        mons.appendChild(line);
    }
    row('lab.h.monster', mons).classList.add('top');
    // 등급 — 보스는 제 등급 하나(누를 수 없다) · 등급을 바꿔도 레벨은 그대로다
    const grades = pick.boss ? [{ id: grade, label: t('kind.boss'), disabled: true }]
        : ['normal', 'elite'].map(id => ({ id, label: t(`kind.${id}`) }));
    row('lab.h.grade', segmented(grades, grade, id => { state.lab.grade = id; render(); }));
    // 난이도 — 원정 난이도 탭과 같은 이름 · 바꾸면 레벨이 그 단으로 돌아간다 (ADR-0610)
    row('lab.h.diff', segmented(D.difficultyList.filter(d => ch.id <= d.lastChapter).map(d => ({ id: d.id, label: L(d.name) })), diff,
        id => { Object.assign(state.lab, { diff: id, level: null }); render(); }));
    // 스테이지 레벨 — `−` 숫자 `+` · 1 ~ 만렙
    const lv = el('div', 'lab-lv');
    const step = d => { state.lab.level = Math.max(1, Math.min(D.balance.hero_level_cap, level + d)); render(); };
    const minus = el('button', 'btn sm', '−'); minus.onclick = () => step(-1); minus.disabled = level <= 1;
    const plus = el('button', 'btn sm', '+'); plus.onclick = () => step(1); plus.disabled = level >= D.balance.hero_level_cap;
    lv.append(minus, el('b', 'lab-lv-n', String(level)), plus);
    row('lab.h.level', lv);

    // 조건 줄 — 로직이 낸 값 그대로 (`monsterGearSpec`) · 언제나 입는 부위는 밝게 · 확률로 입는 부위는 흐리게 + 그 단의 확률 (ADR-0610)
    const sp = SYS.battle.monsterGearSpec(pick.id, grade, level, diff);
    const cond = el('div', 'lab-spec');
    const part = (id, opt) => {
        const def = slotDef(id), art = M.slotArt(id);
        return `<span class="lab-part${opt ? ' opt' : ''}" title="${L(def)}">${art ? `<img src="${art}" alt="" loading="lazy" onerror="this.remove()">` : def?.icon ?? ''}</span>`;
    };
    const chance = sp.optional.length ? `<span class="lab-chance">${Math.round(sp.wearChance * 100)}%</span>` : '';
    cond.innerHTML = `
        <div class="lab-row"><span class="lab-h">${t('lab.h.slots')}</span><span class="lab-parts">${sp.fixed.map(id => part(id, false)).join('')}${sp.optional.map(id => part(id, true)).join('')}${chance}</span></div>
        <div class="lab-row"><span class="lab-h">${t('lab.h.ilvl')}</span><b>${sp.ilvlMin} ~ ${sp.ilvlMax}</b></div>
        <div class="lab-row"><span class="lab-h">${t('lab.h.weights')}</span><span>${SYS.item.rarities.slice(0, SYS.item.rarities.indexOf(sp.rarityMax) + 1)   // 그 단이 여는 위 끝까지만 (R342 · ADR-0767)
            .map(r => `<span style="color:${rarity(r).color}">${L(rarity(r))} ${sp.rarityWeights[r]}</span>`).join(' · ')}</span></div>`;
    col.appendChild(cond);

    // [굴리기] · [×10]
    const foot = el('div', 'lab-foot');
    for (const [key, n] of [['lab.roll', 1], ['lab.roll10', 10]]) {
        const b = el('button', `btn${n === 1 ? ' primary' : ''}`, t(key));
        b.onclick = () => { labRoll(n); render(); };
        foot.appendChild(b);
    }
    col.appendChild(foot);
    return col;
}

/** 결과 패널 — 마지막 드롭의 아이템 카드(펼친 채) · 기록 칸(최신순 · 인벤토리 칸 모양 · 올리면 카드) · 머리 줄 개수 · [비우기] */
function labOut() {
    const col = el('div', 'lab-out');
    col.dataset.keep = 'lab:out';         // 다시 그려도 스크롤을 되찾는다 (ADR-0097) — 열이 따로 스크롤한다
    const rolls = state.lab.rolls;
    const card = el('div', 'lab-card');
    const last = tipCard(rolls[0], t('tip.this'));
    if (last) card.appendChild(last); else card.appendChild(el('span', 'muted', '—'));
    col.appendChild(card);

    const head = el('div', 'lab-log-head');
    const by = Object.keys(M.RARITY).map(r => [r, rolls.filter(it => it.rarity === r).length]).filter(([, n]) => n);
    head.appendChild(el('span', 'lab-log-count', `${t('lab.count', { n: rolls.length })}${by.length ? ` · ${by
        .map(([r, n]) => `<span style="color:${rarity(r).color}">${L(rarity(r))} ${n}</span>`).join(' · ')}` : ''}`));
    // 비우기 — 한 번 누름(화면 상태뿐이라 잃는 것이 없다 · §18)
    const clear = el('button', 'btn sm', t('lab.clear'));
    clear.disabled = !rolls.length;
    clear.onclick = () => { state.lab.rolls = []; render(); };
    head.appendChild(clear);
    col.appendChild(head);

    const grid = el('div', 'inv-cells lab-log');
    for (const it of rolls) {
        const cell = el('div', 'inv-cell filled');
        cell.style.borderColor = rarity(it.rarity).color;
        cell.innerHTML = `<span class="inv-icon">${itemImg(it)}</span><span class="inv-lv">${t('ch.itemLv', { n: it.ilvl })}</span>`;
        if (it.rarity === 'unique') cell.classList.add('shine');
        bindTip(cell, it);                 // 가방에 없는 것 = 「이 아이템」(탐험 결과 칸과 같다)
        grid.appendChild(cell);
    }
    col.appendChild(grid);
    return col;
}

/* @include raid */
function renderRaid(main) {
    if (!raidSession || raidSession.owner !== G) raidSession = createRaidSession(G);
    if (!raidSession.run && raidSession.source === 'own') raidSession.teams = null;
    stopRaid = mountRaid(main, { session: raidSession, system: SYS.raid, game: G, canPlay: () => !frozen && !state.modal,
        onHelp: () => {
            state.tab = 'help'; state.helpFolder = 'lab'; state.helpQuery = ''; render();
            $('#help-lab-raid_overview')?.scrollIntoView({ block: 'start' });
        } });
}
/* @end */

/* ═══════════ 실험실 — 결투 시험 (SCREEN_DESIGN §18 「결투 시험」 · ADR-1070) ═══════════
   콜로세움 챔피언 AI 팀 둘을 결투 관전 그대로 붙인다(위 = 팀 B · 아래 = 팀 A). 두 팀 · 판은 로직이 굴린다(`arena.rollTierOpponent` · `arena.fight`) ·
   저항 고정 · uid 접두는 `ui/data.js` 가 낸다 · 렌더러는 씨앗만 준다. **세이브와 무관하다** —
   걷어내려면 이 묶음 · `LAB_TOOLS` 의 `duel` · `?lab=duel` 분기 · data.js 「실험실 결투」 묶음 · i18n `lab.duel.*` · style.css `.lab-duel-*` */
const LAB_DUEL_TIER = 'champion';
const LAB_DUEL_RARITY = { legendary: 1 };   // 두 팀 장비 희귀도 — 레전더리만(ADR-1077 · 개발 장치라 CSV 가 아니다)
const LAB_DUEL_HERO_TIER = 'rare';          // 두 팀 영웅 등급 — 전부 레어(ADR-1079 · R472)
let labDuel = null;   // 화면 상태(다른 게임이면 새로)
const labSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
function labDuelState() {
    if (!labDuel || labDuel.owner !== G) labDuel = {
        owner: G, seed: labSeed(), round: 0, res: false, match: null, shown: null, last: null, party: null, draft: null,
    };
    return labDuel;
}

/** 결투 편성 초안 — 영웅 `{cls, sin}` · 작전 카드 칸마다 `{slot, card, grade, lines: [옵션 id × 줄 수]}` (`party.tactics` = `{'1', '2', '3'}` 의 Slot 에서 · R586 · 칸 번호 2026-11-27) */
function labDuelPartyDraft(party) {
    const heroes = Array.from({ length: SYS.arena.teamSize }, (_, i) => ({ cls: '', sin: '', ...party?.heroes[i] }));
    const tactics = SYS.tactic.SLOTS.map(slot => {
        const s = party?.tactics?.[slot];
        return { slot, card: s?.card ?? '', grade: s?.grade ?? SYS.tactic.GRADES[0], lines: Array.from({ length: SYS.tactic.lineCount }, (_, i) => s?.lines?.[i]?.id ?? '') };
    });
    return { heroes, tactics };
}
/** 초안 칸 → 결투 팀의 Slot — 줄 등급 = 카드 등급 · 줄 값 m = 그 등급 범위의 가운데(굴림이 아니다 · §18) · 카드가 없으면 null */
function labDuelSlot(d) {
    if (!d.card) return null;
    const [lo, hi] = SYS.tactic.rangeOf(d.grade) ?? [1, 1];
    const m = Math.round((lo + hi) / 2 * 1e4) / 1e4;
    return { card: d.card, grade: d.grade, lines: d.lines.filter(Boolean).map(id => ({ id, grade: d.grade, m })) };
}

function labDuelPartyBody() {
    const S = labDuelState(), draft = S.draft;
    const form = el('form', 'lab-duel-party-form');
    const blank = ['', t('lab.duel.party.random')];
    const classes = [blank, ...SYS.hero.mainClasses.map(id => [id, className(id)])];
    const sins = [blank, ...SYS.tactic.sinList.map(id => [id, sinName(id)])];
    const none = ['', t('lab.duel.party.empty')];
    /** 옵션 줄의 풀 — 줄 고르개의 선택지 · 옵션 표 전체(`tactic.familyIds` — 카드는 죄종이 없다 · R608) */
    const poolOf = cardId => (SYS.tactic.cardById(cardId) ? SYS.tactic.familyIds.slice() : []);
    const optionName = id => { const f = SYS.tactic.families.find(x => x.id === id); return f ? L(M.statLabel(f.stat, statRow(f.stat))) : id; };
    const grades = SYS.tactic.GRADES.map(id => [id, t(`rs.grade.${id}`)]);
    const field = (name, label, choices, value, change) => {
        const input = el('select');
        input.name = name;
        input.setAttribute('aria-label', label);
        input.append(...choices.map(([id, label]) => new Option(label, id)));
        input.value = value;
        input.onchange = () => change(input.value);
        return input;
    };
    const group = (name, columns, type) => {
        const section = el('fieldset', `lab-duel-fields ${type}`);
        const head = el('div', 'lab-duel-edit-row lab-duel-edit-head');
        head.setAttribute('aria-hidden', 'true');
        head.append(el('span'), ...columns.map(label => el('span', '', label)));
        section.append(el('legend', '', name), head);
        form.appendChild(section);
        return section;
    };

    const classLabel = t('lab.duel.party.class'), sinLabel = t('rs.col.sin');
    const heroes = group(t('lab.duel.party.heroes'), [classLabel, sinLabel], 'heroes');
    draft.heroes.forEach((pick, i) => {
        const name = t(i === 0 ? 'lab.duel.party.leader' : 'lab.duel.party.hero', { n: i + 1 });
        const row = el('div', 'lab-duel-edit-row');
        row.append(el('span', '', name),
            field(`hero-${i + 1}-class`, `${name} · ${classLabel}`, classes, pick.cls, id => { pick.cls = id; }),
            field(`hero-${i + 1}-sin`, `${name} · ${sinLabel}`, sins, pick.sin, id => { pick.sin = id; }));
        heroes.appendChild(row);
    });

    // 작전 카드 — 칸마다 카드 · 등급 · 옵션 줄(옵션 표 전체 · R608) · 아래에 카드 효과 한 문장 (§18 · R586 — 줄 값은 그 등급 범위의 가운데 · `labDuelSlot`)
    const cardLabel = t('lab.duel.party.card'), gradeLabel = t('lab.duel.party.grade');
    const lineLabels = Array.from({ length: SYS.tactic.lineCount }, (_, i) => t('lab.duel.party.line', { n: i + 1 }));
    const tactics = group(t('rs.h'), [cardLabel, gradeLabel, ...lineLabels], 'tactics');
    draft.tactics.forEach(slot => {
        const name = t('rs.slotNo', { n: slot.slot });
        const row = el('div', 'lab-duel-edit-row');
        const note = el('small', 'lab-duel-option-note');
        const cards = [none, ...SYS.tactic.cards.map(c => [c.id, tacticCardName(c.id)])];   // 표 전체 — 갈래 없음 · 같은 카드 · 같은 태그는 앞 칸만 일한다(arena `liveSlots` · 2026-11-27)
        const lineFields = [];
        const sync = () => {
            const card = SYS.tactic.cardById(slot.card);
            grade.disabled = !card;
            lineFields.forEach(f => { f.disabled = !card; });
            note.hidden = !card;
            if (card) note.textContent = tacticEffectText(card);
        };
        // 카드를 바꾸면 줄은 새 풀의 앞에서부터(서로 다른 행) — 고르개를 다시 세운다
        const pick = field(`tactic-${slot.slot}`, `${name} · ${cardLabel}`, cards, slot.card, id => {
            slot.card = id;
            const pool = poolOf(id);
            slot.lines = slot.lines.map((_, i) => pool[i] ?? '');
            renderModal();
        });
        const grade = field(`tactic-${slot.slot}-grade`, `${name} · ${gradeLabel}`, grades, slot.grade, id => { slot.grade = id; sync(); });
        const pool = poolOf(slot.card);
        slot.lines.forEach((cur, i) => {
            const f = field(`tactic-${slot.slot}-line-${i + 1}`, `${name} · ${lineLabels[i]}`, [none, ...pool.map(id => [id, optionName(id)])], cur, id => { slot.lines[i] = id; });
            lineFields.push(f);
        });
        row.append(el('span', '', name), pick, grade, ...lineFields, note);
        tactics.appendChild(row);
        sync();
    });
    const actions = el('div', 'lab-duel-party-actions');
    const reset = el('button', 'btn', t('lab.duel.party.reset'));
    reset.type = 'button';
    reset.onclick = () => {
        S.draft = labDuelPartyDraft(null);
        renderModal();
        $('.lab-duel-party-form select')?.focus();
    };
    const apply = el('button', 'btn primary', t('lab.duel.party.fight'));
    apply.type = 'submit';
    actions.append(reset, apply);
    form.appendChild(actions);
    form.onsubmit = event => {
        event.preventDefault();
        S.party = { heroes: draft.heroes, tactics: Object.fromEntries(draft.tactics.map(d => [d.slot, labDuelSlot(d)])) };
        S.match = null;
        state.mobileBattleDetails = false;
        closeModal();
    };
    return form;
}

/** 지금 조건으로 새 판 하나 — 직전 판의 결과를 `last` 로 옮기고 새 `match` 를 세운다 · 조합 = 씨앗 줄 1 · 2 · 판 = 1000 + 판 번호 */
function labDuelFight(S) {
    if (S.shown) S.last = S.shown.result;
    // 짜기 = 시련의 탑 층 AI 팀과 같게(직업 겹침 · 전사 · 기사 전열 · 후열뿐이면 방어 스킬 — ADR-1074 · R469) · 장비 = 전부 레전더리(ADR-1077 · R470) · 영웅 = 전부 레어(ADR-1079 · R472)
    const opts = { floorRules: true, rarityWeights: LAB_DUEL_RARITY, heroTier: LAB_DUEL_HERO_TIER };
    const a = SYS.arena.rollTierOpponent(LAB_DUEL_TIER, makeRng(deriveSeed(S.seed, 1)), [], { ...opts, party: S.party });
    const b = SYS.arena.rollTierOpponent(LAB_DUEL_TIER, makeRng(deriveSeed(S.seed, 2)), a.map(p => p.hero.name), opts);
    let team = labRelabel(a, 'lab-a-'), opponent = labRelabel(b, 'lab-b-');
    if (S.res) { team = labFixResist(team); opponent = labFixResist(opponent); }
    // 물약 — 두 팀 모두 만렙 첫 층의 물약(층 AI 팀과 같은 차림 · R460 · 층에 등급이 없어 옛 「챔피언 층」 대신 — R552)
    const floor = SYS.arena.floors.find(f => f.kit.level >= D.balance.hero_level_cap);
    const potions = floor ? SYS.arena.floorLoadout(floor.no) : null;
    // 작전 카드 규칙 — 팀 A 만 [편성 수정]의 카드(`tactic.rulesOf` · 공격 → 방어 → 유틸) · 층의 카드 규칙은 걷고 물약만 쓴다 · 팀 B 는 카드가 없다 (§18 · R586)
    const rulesA = SYS.tactic.rulesOf(SYS.tactic.SLOTS.map(s => S.party?.tactics?.[s]?.card).filter(Boolean));
    const kit = rules => (potions || rules.length ? { ...(potions ?? { potions: null, slotMax: 0, potionHp: null }), rules } : null);
    S.round += 1;
    const result = SYS.arena.fight(team, opponent, makeRng(deriveSeed(S.seed, 1000 + S.round)), kit(rulesA), kit([]));
    S.match = { team, opponent, result, resume: null, bg: M.duelBg(LAB_DUEL_TIER) };
    S.shown = S.match;
}
function renderLabDuel(main) {
    const S = labDuelState();
    if (!S.match) labDuelFight(S);
    const tier = SYS.arena.tiers.find(x => x.id === LAB_DUEL_TIER);
    const bar = el('div', 'lab-duel-bar');
    bar.appendChild(el('span', 'lab-duel-kit', t('lab.duel.kit', { tier: L(tier.name), lv: tier.level })));
    const edit = el('button', 'btn sm', t('lab.duel.party.edit'));
    edit.onclick = () => {
        S.draft = labDuelPartyDraft(S.party);
        openModal('labDuelParty');
    };
    bar.appendChild(edit);
    // 버튼 · 스위치 — 누르면 지금 판을 걷고 그 조건으로 새 판(`renderLabDuel` 이 다시 세운다)
    const btn = (key, fn, on = null, params = {}) => {
        const b = el('button', `btn sm${on ? ' on' : ''}`, t(key, params));
        if (on !== null) b.setAttribute('aria-pressed', String(on));
        b.onclick = () => { fn(); S.match = null; render(); };
        bar.appendChild(b);
    };
    btn('lab.duel.reroll', () => { S.seed = labSeed(); });
    btn('lab.duel.again', () => {});
    btn('lab.duel.res', () => { S.res = !S.res; }, S.res, { v: Math.round(D.balance.res_cap_base * 100) });
    // 직전 판 — 아래 = 팀 A(파티 쪽) · 위 = 팀 B
    const last = S.last;
    const lastKey = !last ? null : last.reason === 'timeout' ? 'lab.duel.timeout' : last.won ? 'lab.duel.win.bottom' : 'lab.duel.win.top';
    bar.appendChild(el('span', 'lab-duel-last', lastKey ? t(lastKey, { sec: last.durationSec }) : '—'));
    main.appendChild(bar);
    arenaWatchPage(main, S, t('lab.tool.duel'), 'lab.duel.again');
}

function renderHelp(main) {
    const secs = helpSections();
    // 대장간과 같은 공용 폴더 탭 + 패널. 스킨별 모양도 같은 규칙을 따른다 (ADR-0967).
    const wrap = el('div', 'page-stack page help');
    const panel = el('div', 'panel page fill fg-panel help-panel');
    const heading = el('h2', '', t('help.title'));
    panel.appendChild(heading);
    const search = el('div', 'help-search');
    const label = el('label', '', t('help.search.label'));
    label.htmlFor = 'help-search';
    const input = el('input', 'help-search-input');
    input.id = 'help-search';
    input.type = 'search';
    input.placeholder = t('help.search.placeholder');
    input.value = state.helpQuery;
    input.autocomplete = 'off';
    input.spellcheck = false;
    const clear = el('button', 'btn sm', t('help.search.clear'));
    const count = el('span', 'help-search-count');
    count.id = 'help-search-count';
    count.setAttribute('role', 'status');
    count.setAttribute('aria-live', 'polite');
    input.setAttribute('aria-describedby', count.id);
    input.setAttribute('aria-controls', 'help-content');
    search.append(label, input, clear, count);
    panel.appendChild(search);
    const sections = [];
    const contents = el('div', 'fg-tabs help-tabs');
    contents.setAttribute('role', 'tablist');
    contents.setAttribute('aria-label', t('help.contents'));
    contents.appendChild(el('span', 'fg-gap'));
    const content = el('div', 'help-content');
    content.id = 'help-content';
    panel.appendChild(content);
    wrap.append(contents, panel);
    const select = id => {
        const previous = sections.find(s => !s.body.hidden);
        if (previous) state.helpScroll[previous.id] = previous.body.scrollTop;
        if (id) state.helpFolder = id;
        heading.textContent = sections.find(s => s.id === id)?.button.textContent ?? t('help.title');
        headingHelp(heading, () => t('hint.help'));
        for (const s of sections) {
            const on = s.id === id;
            s.button.classList.toggle('on', on);
            s.button.setAttribute('aria-selected', String(on));
            s.button.tabIndex = on ? 0 : -1;
            s.body.hidden = !on;
            if (on) s.body.scrollTop = state.helpScroll[id] ?? 0;
        }
    };
    for (const s of secs) {
        if (sections.length) contents.appendChild(el('span', 'fg-gap'));
        const button = el('button', 'fg-tab help-tab', s.title);
        button.id = `help-tab-${s.id}`;
        button.type = 'button';
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-controls', `help-${s.id}`);
        button.onclick = () => { if (state.helpFolder !== s.id) select(s.id); };
        contents.appendChild(button);
        // 폴더마다 독립된 본문과 복원 키를 둔다. 다른 폴더의 스크롤이 넘어오지 않는다.
        const body = el('div', 'box-body help-body');
        body.id = `help-${s.id}`;
        body.dataset.keep = `help:${s.id}`;
        body.tabIndex = 0;
        body.hidden = true;
        body.setAttribute('role', 'tabpanel');
        body.setAttribute('aria-labelledby', button.id);
        body.addEventListener('scroll', () => {
            if (!body.hidden) state.helpScroll[s.id] = body.scrollTop;
        }, { passive: true });
        content.appendChild(body);
        const section = { id: s.id, body, button, groups: [] };
        sections.push(section);
        for (const g of s.groups) {
            const title = el('h3', '', g.h);
            title.id = `help-${s.id}-${g.id}`;
            const nodes = [title, ...g.body.map(line => el('div', 'note-body', line))];
            body.append(...nodes);
            const text = `${s.title} ${nodes.map(n => n.textContent).join(' ')}`.normalize('NFKC').toLocaleLowerCase();
            section.groups.push({ nodes, text, compact: text.replace(/\s+/g, '') });
        }
    }
    contents.appendChild(el('span', 'fg-gap fg-fill'));
    const empty = el('div', 'note-body help-empty', t('help.search.empty'));
    content.appendChild(empty);
    contents.onkeydown = e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        const available = sections.filter(s => !s.button.disabled);
        if (!available.length) return;
        const current = available.findIndex(s => s.button === document.activeElement);
        if (current < 0) return;
        e.preventDefault();
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? available.length - 1
            : (current + (e.key === 'ArrowRight' ? 1 : -1) + available.length) % available.length;
        const folder = available[next];
        select(folder.id);
        folder.button.focus({ preventScroll: true });
        folder.button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    const filter = (reset = false) => {
        const words = state.helpQuery.normalize('NFKC').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
        let found = 0;
        sections.forEach(s => {
            let visible = 0;
            for (const g of s.groups) {
                const show = words.every(word => g.text.includes(word) || g.compact.includes(word));
                for (const n of g.nodes) n.hidden = !show;
                if (show) visible++;
            }
            s.button.disabled = !visible;
            found += visible;
        });
        empty.hidden = found !== 0;
        clear.disabled = !state.helpQuery;
        count.textContent = t(words.length ? 'help.search.count' : 'help.search.all', { n: found });
        if (reset) {
            state.helpScroll = {};
            for (const s of sections) s.body.scrollTop = 0;
        }
        const current = sections.find(s => s.id === state.helpFolder && !s.button.disabled)
            ?? sections.find(s => !s.button.disabled);
        // 결과가 없어도 선택은 기억해, 검색을 지우면 마지막 폴더를 다시 연다.
        select(current?.id ?? null);
    };
    input.oninput = () => { state.helpQuery = input.value; filter(true); };
    clear.onclick = () => { state.helpQuery = ''; input.value = ''; filter(true); input.focus(); };
    main.appendChild(wrap);
    filter();
}

/* ═══════════ 한 장 ═══════════ */

/** 데스크톱은 1600×800 한 장이다 — 창에 맞춰 **통째로** 줄이고 늘린다 (SCREEN_DESIGN §2 · ADR-0087).
 *  모바일은 실제 뷰포트, PC의 수동 모바일 미리보기는 고정 논리 크기를 쓴다 (ADR-1089 · ADR-1111). 회전 안내막은 없다.
 *  한 장의 크기는 CSS(`#stage`)가 든다 — 여기는 읽기만 한다.
 *  **터치 기기에서 창이 세로로 길면 「가로로 돌려 주세요」 막을 세운다** (ADR-0371) — 한 장은 눕히지 않는다. PC 는 창을 세로로 좁혀도 안 선다.
 *  **창은 보이는 만큼이다** (ADR-0153) — 모바일 브라우저 바가 덮은 자리를 뺀 `visualViewport` 로 잰다. 배율도 막 판정도 그 값 하나다.
 *  좌표를 되돌리는 쪽(`tip.js:stagePoint`)은 여기서 건 행렬을 그대로 뒤집는다 — 공식을 두 벌 두지 않는다
 *  **예외 하나 — 관전 최대화(`#app.bt-max`)는 한 장을 창 크기 그대로 편다** (ADR-1066) — 배율 `s` 는 같고(위 줄은 평소 크기) 한 장의 가로세로만 창 비를 따른다 · 메인 배율은 `fitBtMaxZoom` */
let stageBase = null;   // 한 장의 CSS 크기(1600×800) — 최대화가 인라인 크기를 덮기 전에 한 번 잰다
function fitStage(redrawOnChange = true) {
    const st = document.getElementById('stage');
    if (!st) return;
    // 맞추기 전엔 숨어 있다(style.css `#stage:not(.fit)` · ADR-0349) — transform 도 이 태스크 안에서 서므로 원배율이 그려질 틈이 없다
    st.classList.add('fit');
    // 창은 **보이는 만큼**이다 (ADR-0153) — `innerWidth/Height` 는 모바일 브라우저 바가 덮어도 안 줄고 창 resize 도 안 온다
    const vv = window.visualViewport;
    if (!stageBase) { st.style.width = st.style.height = ''; stageBase = { w: st.offsetWidth, h: st.offsetHeight }; }
    const layoutChanged = fitMobileViewport();
    if (redrawOnChange && layoutChanged && !document.getElementById('app')?.classList.contains('booting')) requestAnimationFrame(render);
    if (isMobileLayout()) {
        if (isMobilePreview()) {
            const { width, height } = mobileViewport();
            const W = vv?.width ?? innerWidth, H = vv?.height ?? innerHeight;
            const scale = Math.min(1, W / width, H / height);
            st.style.width = `${width}px`; st.style.height = `${height}px`;
            st.style.transform = `translate(${(W - width * scale) / 2}px, ${(H - height * scale) / 2}px) scale(${scale})`;
            document.getElementById('app')?.style.removeProperty('--bt-max-zoom');
            renderTurnGate(false);
            return;
        }
        // Pinch zoom magnifies the layout; it must not resize the UI underneath the gesture.
        if (!vv || vv.scale === 1) {
            st.style.width = `${window.innerWidth}px`;
            st.style.height = `${vv?.height ?? window.innerHeight}px`;
        }
        st.style.transform = 'none';
        document.getElementById('app')?.style.removeProperty('--bt-max-zoom');
        renderTurnGate(false);
        return;
    }
    const { w, h } = stageBase;
    const W = vv ? vv.width : window.innerWidth, H = vv ? vv.height : window.innerHeight;
    const portrait = getScreenLayout() === 'auto' && H > W && matchMedia('(pointer: coarse)').matches;
    // 가로가 되면 걷은 기억을 잊는다 — 다시 세로가 되면 막이 또 선다
    if (!portrait) turnSkipped = false;
    renderTurnGate(portrait && !turnSkipped);
    const s = Math.min(W / w, H / h);
    const app = document.getElementById('app');
    if (app?.classList.contains('bt-max')) {
        st.style.width = `${W / s}px`; st.style.height = `${H / s}px`;
        st.style.transform = `translate(0px, 0px) scale(${s})`;
        fitBtMaxZoom(app, s);
        return;
    }
    st.style.width = st.style.height = '';
    app?.style.removeProperty('--bt-max-zoom');
    const x = Math.round((W - w * s) / 2), y = Math.round((H - h * s) / 2);
    st.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}

/** 관전 최대화의 메인 배율 (SCREEN_DESIGN §4-2 「최대화」 · ADR-1066) — 카드의 화면 크기를 상한(`--bt-max-card` · 화면 px ÷ 설계 px)에 두고
 *  창이 줄어 **카드 세 장 줄이 아레나 좌우에 닿거나 · 아레나가 최소 높이(`--bt-max-arena` 설계 px)에 닿으면** 그때부터 같이 줄인다.
 *  줄 폭은 한 진영 최대 장수(`party_size_max` · `wave_monster_max`)로 잡는다 — 웨이브마다 적 수가 달라도 카드 크기가 안 흔들린다.
 *  잴 것(아레나 밖 여백 · 칸 폭)은 지금 배율에서 재 설계 px 로 되돌린다 — 판 안은 배율에 정비례라 한 번이면 맞고, 헤드가 접히는 경우만 한 번 더 돈다 */
function fitBtMaxZoom(app, s) {
    const css = getComputedStyle(app);
    const cap = parseFloat(css.getPropertyValue('--bt-max-card')) / s;
    const arenaMin = parseFloat(css.getPropertyValue('--bt-max-arena'));
    const main = app.querySelector(':scope > .main');
    for (let i = 0; i < 3; i++) {
        const arena = main?.querySelector('.arena'), side = arena?.querySelector(':scope > .side'), slot = arena?.querySelector('.unit-slot');
        if (!arena || !side || !slot || !D?.balance) { app.style.setProperty('--bt-max-zoom', String(cap)); return; }
        const z0 = parseFloat(getComputedStyle(main).zoom) || 1;
        const mr = stageRect(main), ar = stageRect(arena), sr = stageRect(side), slr = stageRect(slot);
        const n = Math.max(D.balance.party_size_max, D.balance.wave_monster_max);
        const gap = parseFloat(getComputedStyle(side).columnGap) || 0;
        const mw = mr.right - mr.left, mh = mr.bottom - mr.top;
        const needW = (mw - (sr.right - sr.left)) / z0 + n * (slr.right - slr.left) / z0 + (n - 1) * gap;
        const needH = (mh - (ar.bottom - ar.top)) / z0 + arenaMin;
        const z = Math.min(cap, mw / needW, mh / needH);
        app.style.setProperty('--bt-max-zoom', String(z));
        if (Math.abs(z - z0) < 1e-3) return;
    }
}

/** 세로 창 막을 걷었나 (ADR-0371) — 「이대로 계속하기」 · 「전체 화면」을 누르면 선다. 세이브에 안 든다 */
let turnSkipped = false;

/** 세로 창 막 (SCREEN_DESIGN §2 · ADR-0371) — `#turn` 은 한 장 밖이라 배율을 안 탄다.
 *  전체 화면 · 방향 고정은 사용자 입력 안에서만 허락된다 — 그래서 버튼이다. 전체 화면 API 가 없는 브라우저(아이폰 사파리)엔 그 버튼을 안 그린다 */
function renderTurnGate(show) {
    const gate = document.getElementById('turn');
    if (!gate) return;
    gate.hidden = !show;
    if (!show) { gate.replaceChildren(); return; }
    // 이미 서 있다 — 브라우저 바가 오르내릴 때마다 다시 그리지 않는다
    if (gate.childElementCount) return;
    gate.appendChild(el('div', 'turn-icon', '⟳'));
    gate.appendChild(el('div', 'turn-title', t('app.turn.title')));
    const root = document.documentElement;
    if (root.requestFullscreen) {
        const full = el('button', 'turn-full', t('app.turn.full'));
        full.onclick = async () => {
            try {
                await root.requestFullscreen({ navigationUI: 'hide' });
                await screen.orientation?.lock?.('landscape');
            } catch { /* 거절 · 미지원 — 막만 걷는다 */ }
            turnSkipped = true;
            fitStage();
        };
        gate.appendChild(full);
    }
    const skip = el('button', 'turn-skip', t('app.turn.skip'));
    skip.onclick = () => { turnSkipped = true; fitStage(); };
    gate.appendChild(skip);
}

/* ═══════════ 부팅 ═══════════ */

/** 브라우저 확대/축소 단축키 (ADR-0344) — 글자(`key`)와 자리(`code`) 둘 다 본다: 한글 입력 상태 · 숫자 패드에서도 걸린다. `0` 은 안 넣는다 */
const ZOOM_KEYS = new Set(['+', '-', '=', '_']);
const ZOOM_CODES = new Set(['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract']);

async function boot() {
    // 한 장을 창에 맞춘다 — **G 가 없어도** 먼저(시작 화면도 한 장이다) · 창 크기가 바뀔 때마다 다시 (ADR-0087)
    fitStage();
    window.addEventListener('resize', fitStage);
    // 브라우저 바가 오르내리면 보이는 창만 바뀌고 창 resize 는 안 온다 (ADR-0153)
    window.visualViewport?.addEventListener('resize', fitStage);
    // 브라우저 확대/축소 입력을 삼킨다 — 한 장이 창을 채워 화면은 그대로고 테두리만 굵어진다 (ADR-0344).
    // 휠은 `passive: false` 여야 취소된다(문서의 wheel 은 기본 passive) · Ctrl + 0 은 메뉴 · 저장된 배율을 되돌리는 길이라 둔다
    window.addEventListener('wheel', e => { if (!isMobileLayout() && e.ctrlKey) e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', e => {
        if (!isMobileLayout() && (e.ctrlKey || e.metaKey) && (ZOOM_KEYS.has(e.key) || ZOOM_CODES.has(e.code))) e.preventDefault();
    });
    // 그림 미리 받기 — CSV 와 같이 출발하고, 목록을 읽은 뒤에 첫 화면을 그린다(잠기지 않은 버튼이 한 번 비치지 않게 · §3 · ADR-1080 · ADR-1097)
    const preloading = startPreload(preloadTick, preloadArt);
    await loadData();
    await preloading;
    state.candidates = rollCandidates();
    // 켜면 메뉴가 선다 — 세이브는 [불러오기]를 눌러야 연다 (`renderMenu` · ADR-0641). 플레이 기록은 네트워크를 기다리지 않는다(`startClocks` · SCREEN_DESIGN §2-1 · ADR-0633).
    //   개발용 경로(`?dev=` · `?tab=`)만 예전처럼 세이브가 있으면 곧장 이어 하고 없으면 시작 화면이다 — 헤드리스 검증이 메뉴에서 멈추지 않게
    const boot = new URLSearchParams(location.search);
    if (DEV_HOST && (boot.has('dev') || boot.has('tab'))) { state.screen = 'start'; if (loadSave()) continueGame(); }
    // 같은 브라우저의 다른 탭이 세이브를 쓰면 이 탭은 멈춘다 (§2-1)
    onSaveWrittenElsewhere(freeze);
    // 방문 집계 — 플레이 기록과 같은 주소에서만 Analytics 를 켠다 · 안 기다린다 (§2-1 · ADR-1049) · 에뮬레이터 판(`?emu=1`)은 안 켠다(진짜 집계로 간다)
    if (TRACK_ON && !CLOUD.EMU) CLOUD.startAnalytics();
    // 관전 최대화를 Esc 로 되돌린다 (§4-2 「최대화」 · ADR-1059) — 창 · 우클릭 메뉴 · 분해함이 떠 있으면 그것이 먼저 닫힌다(그래서 그 셋의 Esc 보다 **먼저** 건다 —
    //   뒤에 걸면 창을 닫은 같은 Esc 가 최대화까지 푼다)
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && state.btMax && !state.modal && !state.itemMenu && !state.bagSelMode && !state.itemPick) { state.btMax = false; render(); }
    });
    // 창을 닫는 셋째 길 — 닫기 버튼 · 판 바깥 클릭 · 여기 (SCREEN_DESIGN §2 창 레이어). 한 번만 건다 · 닫는 길이 없는 창(`lock`)은 뺀다
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.modal && !MODALS[state.modal]?.lock) closeModal(); });
    // 자원 미니게임의 방향키 (§8 · ADR-0532) — 판이 도는 동안만 먹는다
    document.addEventListener('keydown', e => mgKey(e, true));
    document.addEventListener('keyup', e => mgKey(e, false));
    // 스킬 우선순위 판 — 판 바깥을 누르면 · Esc 면 접는다 (SCREEN_DESIGN §6 · ADR-1215). 바깥 누름은 **클릭이 끝난 뒤** 접는다 — 누른 곳의 클릭이
    //   제 일을 먼저 하게 둔다(탐험 팝업 `.ex-pop` 과 같은 손). 판 안에서 눌러 바깥에서 뗀 끌기는 접지 않는다
    let skOrderDownOut = false;
    document.addEventListener('pointerdown', e => { skOrderDownOut = !e.target.closest?.('.sk-order-pop, .sk-order-btn'); }, true);
    document.addEventListener('click', e => {
        if (state.skOrderOpen && skOrderDownOut && !e.target.closest?.('.sk-order-pop, .sk-order-btn')) { state.skOrderOpen = null; render(); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.skOrderOpen && !state.modal) { state.skOrderOpen = null; render(); } });
    // 물약 설정 판 — 같은 손: 판 바깥을 누르면 · Esc 면 접는다 (SCREEN_DESIGN §15 · ADR-1346)
    let potCfgDownOut = false;
    document.addEventListener('pointerdown', e => { potCfgDownOut = !e.target.closest?.('.pt-pot-cfg, .pt-cfg-btn'); }, true);
    document.addEventListener('click', e => {
        if (state.potCfgOpen && potCfgDownOut && !e.target.closest?.('.pt-pot-cfg, .pt-cfg-btn')) { state.potCfgOpen = false; render(); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.potCfgOpen && !state.modal) { state.potCfgOpen = false; render(); } });
    // 보관 칸 우클릭 메뉴도 Esc 로 닫는다 (ADR-0451)
    // 고른 칸을 Esc 로 걷는다 (§6 「고르기 · 장착」 · ADR-1306) — 메뉴 · 분해함이 떠 있으면 그것이 먼저라 그 둘의 Esc 보다 **먼저** 건다
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.itemPick && !state.modal && !state.itemMenu && !state.bagSelMode) { state.itemPick = null; render(); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.itemMenu && !state.modal) { state.itemMenu = null; render(); } });
    // 분해함도 Esc 로 닫는다 — 함에 오른 것은 제자리로 (ADR-0673)
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.bagSelMode && !state.modal && !state.itemMenu) { clearBagSel(); render(); } });
    // 도서관 분해는 아랫줄 탭 안의 함이라 Esc 로 닫을 것이 없다 — 탭을 옮기면 빈다 (§17 · ADR-1326)
    // 브라우저 메뉴를 안 띄운다 — 우클릭 · 길게 누르기 둘 다 (style.css 게임 화면 기본기 ⑤ · SCREEN_DESIGN §2). 우클릭을 쓰는 칸(스킬 창)은 제 핸들러가 먼저 돈다
    document.addEventListener('contextmenu', e => e.preventDefault());

    // 배포 주소는 여기서 끝난다 — 아래는 전부 개발용 URL(§10 표)이라 배포판에서는 안 먹는다(아무것도 없는 주소와 같다 · ADR-0751)
    if (!DEV_HOST) { render(); startClocks(); return; }

    // 개발용 — 헤드리스 검증에서 클릭 없이 흐름을 태운다
    const dev = new URLSearchParams(location.search).get('dev');
    const rawTab = new URLSearchParams(location.search).get('tab');
    const tab = rawTab === 'raid' ? 'lab' : rawTab === 'endless' ? 'colosseum' : rawTab;
    if (rawTab === 'raid') state.lab.tool = 'raid';
    if (new URLSearchParams(location.search).get('screen') === 'start') state.screen = 'start';
    // 관전 배치 — 버튼으로만 바뀌므로 헤드리스가 닿을 길을 따로 낸다 (2026-09-03 · SCREEN_DESIGN §10)
    if (new URLSearchParams(location.search).get('lay') === 'split') state.btLayout = 'split';
    if (new URLSearchParams(location.search).get('tdm') === 'cols') state.tdmView = 'cols';   // 두 팀 판 스킬별 보기로 연다 (ADR-0772)
    // 도감 세그먼트 — 세그먼트는 클릭으로만 바뀌므로 헤드리스가 닿을 길을 따로 낸다 (SCREEN_DESIGN §9 · §10).
    // 옛 이름 `?ix=character|item` 은 이미지 도감 탭과 함께 죽었다 (2026-09-08)
    const cx = new URLSearchParams(location.search).get('cx');
    if (CODEX_SEGS.includes(cx)) state.codexSeg = cx;
    // 초상 등급도 고르개(클릭)로만 바뀐다 — 같은 이유로 길을 낸다 (ADR-0167)
    const cxg = new URLSearchParams(location.search).get('cxg');
    if (CODEX_GRADES.includes(cxg)) state.codexGrade = cxg;
    // 아이템 안쪽 분류도 클릭으로만 바뀌므로 점검용 진입로를 둔다 (SCREEN_DESIGN §9-1 · ADR-0179)
    const cxi = new URLSearchParams(location.search).get('cxi');
    if (CODEX_ITEM_SEGS.includes(cxi)) state.codexItemSeg = cxi;
    // 옵션 탭의 부위 고르개도 같다 (SCREEN_DESIGN §9-1 · §10 · ADR-1278) — 모르는 id 는 그리는 쪽(`codexItem`)이 첫 부위로 떨어뜨린다
    const cxo = new URLSearchParams(location.search).get('cxo');
    if (cxo) state.codexOptSlot = cxo;
    // 스킬 안쪽 분류(일반 · 전직)도 같다 (SCREEN_DESIGN §9-1 · ADR-0335)
    const cxs = new URLSearchParams(location.search).get('cxs');
    if (CODEX_SKILL_SEGS.includes(cxs)) state.codexSkillSeg = cxs;
    // 이펙트 세그먼트의 그림체 탭도 같다 (SCREEN_DESIGN §9-1 · §10 · ADR-0559)
    const cxf = new URLSearchParams(location.search).get('cxf');
    if (ART_STYLES.includes(cxf) || cxf === 'compare') state.codexFxStyle = cxf;
    const cxm = new URLSearchParams(location.search).get('cxm');
    if (CODEX_MASTERY_SEGS.includes(cxm)) state.codexMasterySeg = cxm;
    // 프롤로그는 새 게임 확정 버튼으로만 닿는 화면이라 헤드리스가 들어올 길을 따로 낸다 (SCREEN_DESIGN §10).
    //   `&s=n` 은 n번째 씬 — 마지막 씬에만 인용·챕터 줄이 서므로 그 상태에도 길이 있어야 한다
    if (dev === 'prologue') {
        if (!G) startGame();
        state.screen = 'prologue';
        state.proScene = Math.max(0, (Number(new URLSearchParams(location.search).get('s')) || 1) - 1);
    }
    if (dev === 'newgame' || (!G && (dev === 'battle' || dev === 'fx'))) startGame();
    if (dev === 'raid') {
        if (!G) startGame();
        state.screen = 'game'; state.tab = 'lab'; state.lab.tool = 'raid';
    }
    // 새 게임은 **파티가 비어 있다** [2026-09-09 사용자 지시 · SCREEN_DESIGN §5] — 전투를 바로 도는 개발용 경로는
    //   편성을 대신 해 준다. 유저 흐름에서는 편성 패널이 그 일을 한다(§4-1). 로스터 순서라 리더도 첫 영웅이다
    // `&ps=n` 을 먼저 고른다 — 채우는 것은 **고른 편성**이다(`toggleParty` · R122) · `?dev=form&party=full&ps=2` 가 편성 2 를 채운다
    const wantPs = Number(new URLSearchParams(location.search).get('ps'));
    /* 건물을 끝까지 지은 채로 — 문턱 · 비용을 건너뛴다(개발용 · R137). 물약 칸 수가 같이 늘도록 세이브를 한 번 돌려 불러온다(`deserialize` 가 상한에 맞춘다) */
    const devBuild = (...ids) => {
        if (!G) return;
        for (const b of SYS.construction.list) if (!ids.length || ids.includes(b.id)) G.buildings[b.id] = b.maxRank;
        G = SYS.game.deserialize(JSON.parse(JSON.stringify(SYS.game.serialize(G, now()))));
    };
    /* 장을 n장까지 연 채로 — 앞 장 보스 칸(`game.chapterGate`)을 첫 단 기록에 넣는다 (장은 앞 장 보스가 연다 — 건물을 지어도 안 열린다 · R319) */
    const devOpenChapters = (n = D.balance.chapter_open_max) => {
        if (!G) return;
        for (let ch = 2; ch <= n; ch++) { const s = SYS.game.chapterGate(ch); if (s != null && !G.progress.cleared.includes(s)) G.progress.cleared.push(s); }
    };
    /* 편성을 n 개까지 연 채로 — 편성은 건물이 아니라 진행이 연다(`balance.csv:preset_unlock_n` · R571) · 안 열린 편성의 문턱(`presetState.locks`)이 가리키는 칸을
       그 단의 기록에 넣고 다시 불러온다(불러오기가 편성 · 부대 자리를 상한에 맞춘다 — 기록을 손으로 넣은 판은 깬 순간의 자리 붙이기를 안 지난다) */
    const devOpenPresets = n => {
        if (!G) return;
        for (const l of SYS.game.presetState(G).locks) if (l.no <= n) for (const c of l.require) if (!c.ok) {
            const id = c.kind === 'chapter' ? c.stage : c.kind === 'stage' ? c.ref : null;
            const rec = c.diff ? (G.progress.clearedIn[c.diff] ??= []) : G.progress.cleared;
            if (id != null && !rec.includes(id)) rec.push(id);
        }
        G = SYS.game.deserialize(JSON.parse(JSON.stringify(SYS.game.serialize(G, now()))));
    };
    // `&cn=max` — **모든 건물을 끝까지 지은** 판 [2026-09-22 · R137 · SCREEN_DESIGN §10] — 새 게임은 대장간 · 선술집이 안 지어져 있어 그 탭들에 곧장 못 닿는다
    if (new URLSearchParams(location.search).get('cn') === 'max') { if (!G) startGame(); devBuild(); }
    // `&cn=<건물>:<랭크>` — 그 건물 하나를 그 랭크로 두고 건설 탭에서 고른 채 (2026-09-28 — 「다음 랭크」 높이를 건물 · 랭크마다 잰다)
    {
        const m = /^(\w+):(\d+)$/.exec(new URLSearchParams(location.search).get('cn') ?? '');
        if (m && SYS.construction.list.some(b => b.id === m[1])) {
            if (!G) startGame();
            G.buildings[m[1]] = +m[2];
            G = SYS.game.deserialize(JSON.parse(JSON.stringify(SYS.game.serialize(G, now()))));
            state.cnPick = m[1];
        }
    }
    // `&diff=<단>` — **그 난이도를 연 채 고른** 판 [2026-10-10 · R236 · ADR-0586] — 앞 단마다 여는 칸(`gate`)을 그 단의 기록에 넣고 고른다.
    //   다음 단은 5장 보스를 깨야 열려서 새 게임으로는 난이도 줄의 열린 모습 · 다른 단을 도는 부대 칸 · 리포트 머리에 못 닿는다
    {
        const want = new URLSearchParams(location.search).get('diff');
        if (want && D.difficulties[want]) {
            if (!G) startGame();
            const list = SYS.game.difficultyState(G).list;
            for (const d of list) {
                if (d.gate) {
                    const rec = d.gate.from === list[0].id ? G.progress.cleared : (G.progress.clearedIn[d.gate.from] ??= []);
                    if (!rec.includes(d.gate.stageId)) rec.push(d.gate.stageId);
                }
                if (d.id === want) break;
            }
            SYS.game.selectDifficulty(G, want);
        }
    }
    // `&ps=n` — 편성 수는 기본값에 진행이 더 연다(노말 2장 · 5장 클리어 · 2026-11-24 · R571) — 지금 편성보다 크면 **편성 n 을 여는 칸까지 깬 기록**으로 둔다(`devOpenPresets`)
    const pickPs = () => {
        if (!G || !wantPs) return;
        if (wantPs > SYS.game.limitsOf(G).presets) devOpenPresets(wantPs);
        SYS.game.selectPreset(G, wantPs);
    };
    const devParty = () => { pickPs(); if (G && SYS.game.partyOf(G).length === 0) for (const h of G.heroes) SYS.game.toggleParty(G, h.uid, now()); };
    // `&runs=n` 이면 **연달아 n번** 정산한다 [2026-09-09] — 리포트의 런 목록(§4-3)은 줄이 하나면 고르는 결정이 없다.
    //   반복 원정이 만드는 상태(줄이 여럿 쌓인 목록)에 클릭 없이 닿는 유일한 길이다. 상한은 balance:report_keep
    if (dev === 'battle') {
        devParty();
        const runs = Math.min(Math.max(1, Number(new URLSearchParams(location.search).get('runs')) || 1), D.balance.report_keep);
        for (let i = 0; i < runs; i++) runBattle(D.stageOrder[0], { instant: true });
        // `&live=1` — 끝난 런 위에 **원정을 하나 더 띄운 채** 리포트에 선다 [2026-09-15 · ADR-0123]. 도는 원정의 줄이
        //   목록에 안 서는지는 이 상태로만 본다(클릭으로는 출발 → 세그먼트 이동). 아레나는 걷고 런은 앱 시계가 민다 (ADR-0074)
        if (new URLSearchParams(location.search).get('live') === '1') {
            runBattle(D.stageOrder[0]);
            if (stopBattle) { stopBattle(); stopBattle = null; }
            state.exp = 'report';
        }
    }
    // `&tab=` 을 같이 주면 **관전을 켠 채 그 탭**을 연다 [2026-09-08] — 런이 도는 동안의 다른 탭 화면(예: 영웅 띠의
    // 「원정 중」 라벨 · SCREEN_DESIGN §5)은 이 길이 없으면 헤드리스가 못 닿는다.
    // 아레나는 안 뜨지만 **런은 계속 간다** — 시계를 앱이 들기 때문이다 (ADR-0074)
    if (dev === 'play') {
        if (!G) startGame();
        devParty();
        // `&rep=1` — **반복 원정(장소 안 순환)을 켠 채** 출발한다 [2026-09-10 · 뜻은 2026-09-29 ADR-0432]. 반복은 출정 창의 토글로만 켜진다
        //   (§10 · ?dev=form 과 같은 장치) · 반복은 처음부터 열려 있다(R152) · 런이 끝나면 반복을 안 켜도 다음 런이 선다(v39)
        if (new URLSearchParams(location.search).get('rep') === '1') state.expRepeat = true;
        // `&lv=n` — 파티 영웅을 레벨 n 으로(만렙에서 자른다) — 시작 파티로는 챕터보스를 못 이겨 이긴 끝의 화면(무덤 명패 · ADR-0590)에 못 닿는다
        const wantLv = Number(new URLSearchParams(location.search).get('lv'));
        if (wantLv > 0) for (const uid of SYS.game.partyOf(G)) { const h = SYS.game.heroById(G, uid); if (h) h.level = Math.min(wantLv, D.balance.hero_level_cap); }
        // `&stage=<id>` — **그 스테이지의 관전** [2026-09-15 · §10] — 오오라를 든 기사 몬스터는 2장부터라(ADR-0127) 첫 스테이지로는 못 본다.
        //   후반 스테이지는 해금 전이라 출발이 거절되므로 앞 스테이지를 순서대로 클리어 처리하고 보낸다
        const wantPlay = Number(new URLSearchParams(location.search).get('stage'));
        const playId = D.stages[wantPlay] ? wantPlay : D.stageOrder[0];
        //   장은 앞 장 보스가 연다 — 앞 칸을 다 깬 것으로 두면 그 장도 열린다 (R319)
        //   `&diff=` 로 고른 단이면 **그 단의 기록**에 넣는다 — 헬 정예 특성 셋 · 창 뱃지 줄 특성 칩(ADR-1194)을 챕터보스 칸 첫 라운드에서 본다
        const ds = SYS.game.difficultyState(G);
        const rec = ds.cur === ds.list[0].id ? G.progress.cleared : (G.progress.clearedIn[ds.cur] ??= []);
        for (const id of D.stageOrder) { if (id === playId) break; if (!rec.includes(id)) rec.push(id); }
        // 고른 칸을 그 칸으로 채운다 — 목록 · 창이 그 칸을 고른 채 선다(유저 흐름은 칸 클릭이 채운다) · 반복 스위치는 `repeat` 옵션이 싣는다 (ADR-0432)
        state.expStage = playId;
        const playOpts = { tab: new URLSearchParams(location.search).get('bt'), logf: new URLSearchParams(location.search).get('logf'), dmgf: new URLSearchParams(location.search).get('dmgf') };
        /* `&parties=n` — **부대 n 개가 동시에 도는 관전** [2026-09-24 · ADR-0316 · §10] — 부대마다 선 관전 칸과 「안 보는 부대도 앱 시계가 민다」는
           클릭으로는 편성마다 영웅을 넣고 하나씩 보내야 닿는다. **부대마다 다른 영웅 한 명씩** 넣는다 — 한 영웅은 한 편성에만 들고(v38),
           다른 부대에서 싸우는 영웅이 든 편성은 `busy` 로 막히므로 나눠 담지 않으면 둘째 부대가 안 나간다.
           보는 부대는 **1부대로 되돌린다**(안 보는 부대가 도는 화면이 기본값이라야 그 규칙에 닿는다). 상한은 `limitsOf.expeditions` · 로스터 */
        //   편성은 진행이 연다(R571) — 모자라면 그 편성을 여는 칸까지 깬 기록으로 둔다(`devOpenPresets`)
        const askParties = Math.max(1, Number(new URLSearchParams(location.search).get('parties')) || 1);
        if (askParties > SYS.game.limitsOf(G).presets) devOpenPresets(askParties);
        const wantParties = Math.min(askParties, SYS.game.limitsOf(G).expeditions, G.heroes.length);
        if (wantParties > 1) {
            const uids = G.heroes.map(h => h.uid).slice(0, wantParties);
            for (let no = 1; no <= wantParties; no++) {
                SYS.game.selectPreset(G, no);
                for (const uid of SYS.game.partyOf(G, no)) SYS.game.toggleParty(G, uid, now());   // 비우고
                SYS.game.toggleParty(G, uids[no - 1], now());                                     // 한 명만 넣는다
            }
            for (let no = 1; no <= wantParties; no++) runBattle(playId, { ...playOpts, preset: no, repeat: state.expRepeat });
            SYS.game.selectPreset(G, 1);
            watchBattle(1);
        } else runBattle(playId, { ...playOpts, repeat: state.expRepeat });   // `&rep=1` — 창의 보내기와 같이 반복 스위치를 싣는다 (ADR-0432)
        // `&tip=e|p` — **첫 적 카드 / 첫 영웅 카드의 툴팁**이 뜬 관전 [2026-09-14 · SCREEN_DESIGN §2 「유닛 툴팁 규격」 · §10]. 툴팁은 hover 로만 뜨고,
        //   적 카드는 `round` 이벤트가 재생기에 들어간 뒤에 서므로 여기서는 아직 없다 — 설 때까지 기다렸다 한 번 올린다.
        //   `&alt=1` 이면 올린 뒤 **Alt 를 누른 채**로 둔다 — 세부 옵션 열도 누르는 동안만 서서 헤드리스가 못 닿는다(tip.js 의 keydown 을 그대로 탄다)
        const tipSide = { e: 'enemy', p: 'party' }[new URLSearchParams(location.search).get('tip')];
        // `&tip=trait&n=k` — **k번째 정예 특성 칩**(창 뱃지 줄 맨 앞 · ADR-1194)의 툴팁 — 칩도 hover 로만 뜬다 · 헬 정예는 `&stage=1051&diff=hell`
        if (new URLSearchParams(location.search).get('tip') === 'trait') {
            const k = Math.max(1, Number(new URLSearchParams(location.search).get('n')) || 1);
            const wait = setInterval(() => {
                const node = document.querySelectorAll('.buff-chip.trait')[k - 1];
                if (!node) return;
                clearInterval(wait);
                const r = node.getBoundingClientRect();
                node.onmouseenter?.(new MouseEvent('mouseenter', { clientX: r.right, clientY: r.bottom }));
            }, 100);
        }
        if (tipSide) {
            const wait = setInterval(() => {
                const node = document.querySelector(`.unit.${tipSide}[data-tip]`);
                if (!node) return;
                clearInterval(wait);
                node.onmouseenter(new MouseEvent('mouseenter', { clientX: 40, clientY: 40 }));
                if (new URLSearchParams(location.search).get('alt') === '1') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt' }));
                // `&eq=n` — Alt 로 붙든 툴팁의 **n번째 찬 장비 칸**에 올린 채 — 「착용 중」 아이템 카드가 선다(ADR-0182). 칸 hover 도 Alt 동안만이라 헤드리스가 못 닿았다
                const eq = +new URLSearchParams(location.search).get('eq');
                if (eq > 0) document.querySelectorAll('#tooltip [data-equip-i]')[eq - 1]?.onmouseenter?.();
            }, 100);
        }
        // 꼬리를 건너뛰되 **시계는 건다** [2026-09-21 · 부채 #51] — 여기서 그냥 나가면 `expTick` 이 안 돌아
        //   멈춤 문턱(ADR-0102)을 재는 자리가 사라진다. `?dev=` 가 일반 주소와 다르게 굴면 QA 가 못 믿는다
        if (!TABS.includes(tab)) { startClocks(); return; }
    }
    if (dev === 'form') {   // **출정 창**이 열린 상태 — 창은 클릭으로만 열리므로 헤드리스가 닿을 길을 따로 낸다 (2026-09-10 · ADR-0084)
        if (!G) startGame();
        state.expStage = D.stageOrder[0];
        state.modal = 'depart';
        /* `&stage=<id>` — **다른 챕터의 패널**에 닿는 길 (2026-09-10 · §10). 후반 스테이지는 해금 전이라
           클릭이 거절되는데, 적 구성 칸(ADR-0078)의 몬스터 이름은 챕터마다 길어져
           **폭이 넘치는지는 그 화면에서만 보인다**(가장 긴 이름은 Ch7-4). 챕터도 같이 옮겨야 그 행이 그려진다 */
        const want = Number(new URLSearchParams(location.search).get('stage'));
        if (D.stages[want]) { state.expStage = want; state.expChapter = D.stages[want].chapter; }
        // `&open=0` — **창을 닫은 채** 목록만 본다. 창이 화면을 덮으므로 뒤의 스테이지 목록(§4-1)에 닿을 길이 따로 필요하다
        if (new URLSearchParams(location.search).get('open') === '0') state.modal = null;
        // 파티는 **기본으로 안 채운다** — 새 게임은 빈 편성이고 그것이 이 화면의 첫 상태다 (2026-09-09).
        //   `&party=full` 이면 채운다: 파티 테두리·리더 표시는 **클릭으로만** 만들어져 헤드리스가 못 닿는다 (§10)
        if (new URLSearchParams(location.search).get('party') === 'full') devParty();
        // `&grave=1` — 고른 칸의 챕터보스가 **막 죽은** 상태 — 적 구성의 무덤 명패 · 경고 줄 · 보내기 거절에 닿는 길 (ADR-0590).
        //   보스는 이겨서 끝난 런만 죽이므로 클릭으로는 그 런을 이겨야 닿는다 · 기록의 키 모양은 INTERFACE §4 `bossDown`
        if (new URLSearchParams(location.search).get('grave') === '1') G.bossDown = { ...G.bossDown, [`${G.difficulty}|${state.expStage}`]: now() };
        // ~~`&busy=1` 자원 자리에 앉힌 영웅의 출정 확인 창~~ — 2026-10-18 연구소 자리가 걷혀 데려갈 「하던 일」이 없다 (ADR-0665)
        // `&adv=1` — 편성 첫 영웅을 전직시키고 전직 스킬만 배운 채(책은 안 배움) — 스킬 칸 줄의 맨 오른쪽 전직 칸에 닿는 길 (ADR-0591).
        //   전직은 시간이 걸려 헤드리스가 못 닿는다 · 전직시키는 방식은 `?dev=tree&adv=1` 과 같다
        if (new URLSearchParams(location.search).get('adv') === '1') {
            const h = heroById(SYS.game.partyOf(G)[0]);
            if (h) {
                h.level = Math.max(h.level, Math.min(D.balance.hero_level_cap, D.balance.advance_unlock_level + 5));
                const br = SYS.game.advanceState(G, h.uid, now()).branches[0];
                if (br) { h.masteryPoints = Math.max(h.masteryPoints ?? 0, 1); h.advance = br.id; SYS.game.advanceLearn(G, h.uid, br.skills[0]); }
            }
        }
        // `&explore=1` — 고른 편성을 1장 동굴 탐험 판에 보내 둔 채 **출정 확인 창**을 연다 (ADR-1182 · R590 — 표 한 장을 넣고 보낸다 · ~~`&explore=done` 끝난 탐험~~ 이긴 판은 끝나는 순간 받는다).
        //   확인 창은 클릭으로만 열려 헤드리스가 못 닿는다
        if (new URLSearchParams(location.search).get('explore') === '1') {
            devBuild(); devParty();
            const key = SYS.game.exploreTicketKey(1, D.difficultyList[0].id, D.exploreGrades[0].grade_id);
            SYS.game.exploreAddTickets(G, key, 1);
            SYS.game.exploreSend(G, key, 'cave', G.preset, now());
            state.modal = 'departConfirm';
        }
    }
    if (dev === 'tree') {   // 스킬 창이 열린 캐릭터 탭 — 창은 버튼으로만 열린다 (SCREEN_DESIGN §7 · §10)
        if (!G) startGame();
        state.tab = 'character';
        state.modal = 'skill';
        // 새 게임의 영웅은 포인트가 0 이라 **창의 결정 둘 다**(찍기 · 우클릭 되돌리기)에 못 닿는다 — 칸이 전부 0/최대로 선다.
        // 한 칸을 상한까지 채울 만큼 주고 하나를 미리 찍어 둔다: 찍힌 칸과 안 찍힌 칸이 같이 보여야 화면을 읽을 수 있다
        const h0 = G.heroes[0];
        h0.masteryPoints = D.balance.mastery_t1_max_rank;
        const first = SYS.game.masteryState(G, h0.uid).nodes.find(n => n.canLearn);
        if (first) SYS.game.learnMastery(G, h0.uid, first.id);
        // `&adv=1` — 전직 판이 서게 영웅 0 을 전직시키고 스킬을 배워 한 단계 올려 둔다 · 공용 포인트와 메인 레벨 조건을 확인한다 (2026-10-06 · R216 · ADR-0529)
        if (new URLSearchParams(location.search).get('adv') === '1') {
            h0.level = Math.max(h0.level, Math.min(D.balance.hero_level_cap, D.balance.advance_unlock_level + 10));
            const br = SYS.game.advanceState(G, h0.uid, now()).branches[0];
            // 공통 줄 한 칸 · 크기 한 칸을 찍어 둔다 — 찍힌 칸과 안 찍힌 칸이 같이 보이게 (R471 · ADR-1081)
            //   `&learn=0` 이면 전직만 하고 스킬은 안 배운 채 — 스킬 줄 자물쇠 칸 · 전직 포인트 `0/1` 을 본다 (2026-11-14)
            const learnSkill = new URLSearchParams(location.search).get('learn') !== '0';
            if (br) { h0.masteryPoints = Math.max(h0.masteryPoints ?? 0, 4); h0.advance = br.id; if (learnSkill) { SYS.game.advanceLearn(G, h0.uid, br.skills[0]); SYS.game.advanceLevelUp(G, h0.uid); SYS.game.advanceRank(G, h0.uid, 'skill', 1, 1); } SYS.game.advanceRank(G, h0.uid, 'common', 0, 1); }
        }
    }
    if (dev === 'book') {   // 책을 쥔 **도서관 탭** (§17 · §10 · ADR-0422 · ADR-0426) — 도서관 · 레벨 10 · 책이 있어야 버튼이 산다.
        if (!G) startGame();
        devBuild('library');             // 도서관 끝까지 — 책 배우기(r1) · 연구소 도서관 줄(r2) · 전직(r3)이 함께 열린다 · 문턱을 건너뛴다 (ADR-0567 · R504)
        const h0 = G.heroes[0];
        h0.level = Math.max(h0.level, D.balance.skillbook_learn_level);
        // 책 셋 — 제 직업 기본기 둘 · 남의 직업 하나 · 그중 하나를 이미 배운 채로(덮어쓰기 줄이 보이게)
        //   제 직업 책은 두 권씩 — 배운 책은 한 권이 남아 「배움」 줄에도 권수가 서고 둘째 책은 `×2` (책은 쌓인다 · ADR-0460)
        //   고유와 같은 책은 업그레이드라(R216) 배우기 표본에서 빼고 **고유 책 한 권**을 따로 쥐여 업그레이드 줄이 둘 서게 한다(배운 책 남은 한 권 · 고유 책 · ADR-0529)
        const own = SYS.skill.list.filter(d => d.ownerKind === 'job' && d.ownerId === h0.cls).map(d => d.id).filter(id => id !== h0.innate);
        const other = SYS.skill.list.find(d => d.ownerKind === 'job' && d.ownerId !== h0.cls)?.id;
        for (const [id, n] of [[own[0], 2], [own[1], 2], [other, 1], [h0.innate, 1]]) if (id) G.books[id] = n;
        SYS.game.learnBook(G, h0.uid, own[0]);
        G.resources.gold = Math.max(G.resources.gold, D.balance.advance_gold + D.balance.skill_craft_gold * 3);   // 전직 비용 칸 · 제작 비용이 붉지 않게
        // 스킬 북 제작 — 조각 1티어 한 권 몫(제작 칸은 직업 스킬 전부 · R543) · `&shards=n` 이면 n 개(모자란 비용 줄)
        const shq = Number(new URLSearchParams(location.search).get('shards'));
        G.skillShards = Number.isInteger(shq) && shq >= 0 && new URLSearchParams(location.search).has('shards') ? shq : Math.max(G.skillShards ?? 0, D.balance.skill_craft_shards);
        state.heroUid = h0.uid;
        // 가진 책 둘째 책(배운 칸이 차 있어 [덮어쓰기]가 선다) · 제작은 영웅 직업의 첫 칸을 고른 채 — 읽기 줄 · 분해 줄 · 만들기 줄이 서게
        //   (제작 직업 줄은 안 골랐으면 영웅 직업이라 다른 직업 책을 고르면 안 보인다 · ADR-0573 · ADR-1262 · ADR-1291)
        state.bookSel = own[1] ?? null;
        state.bookCraftSel = SYS.game.bookState(G).craft.find(c => bookClassOf(c.id) === h0.cls)?.id ?? null;
        // `&bkup=1` — 배운 책(남은 한 권 · 업그레이드 줄)을 고른 채 · `&bkup=max` 면 그 스킬을 상한 레벨로 둔 채(「최대 레벨」 줄 · ADR-1208)
        const bkup = new URLSearchParams(location.search).get('bkup');
        if (bkup && own[0]) { state.bookSel = own[0]; if (bkup === 'max') h0.skillLv = { ...(h0.skillLv ?? {}), [own[0]]: D.balance.skillbook_upgrade_max }; }
        // `&bkcls=<class_id>` — 보유 스킬북 직업 줄의 그 직업을 고른 채(ADR-1206 · ADR-1291)
        const bkcls = new URLSearchParams(location.search).get('bkcls');
        if (bkcls) { state.bookCls = bkcls; if (bookClassOf(state.bookSel) !== bkcls) state.bookSel = null; }
        // `&overwrite=1` — 덮어쓰기 확인 창을 연 채(ADR-1020)
        if (new URLSearchParams(location.search).get('overwrite') === '1') state.modal = 'bookOverwrite';
        // `&bkcube=1` — 아랫줄 분해 탭을 고르고 남의 직업 책(통째로)을 함에 올린 채(ADR-1304 · ADR-1326)
        if (new URLSearchParams(location.search).get('bkcube') === '1') { state.bookTab = 'salvage'; if (other) state.bookCube.set(other, G.books[other]); }
        // `&adv=1` — 영웅 0 을 첫 갈래로 전직시키고 첫 전직 스킬을 배운 채 — 전직 후 갈래 셋 · 주황 테두리에 닿는 길 (ADR-0592).
        //   전직은 시간이 걸려 헤드리스가 못 닿는다 · 전직시키는 방식은 `?dev=tree&adv=1` 과 같다
        if (new URLSearchParams(location.search).get('adv') === '1') {
            h0.level = Math.max(h0.level, Math.min(D.balance.hero_level_cap, D.balance.advance_unlock_level + 5));
            const br = SYS.game.advanceState(G, h0.uid, now()).branches[0];
            if (br) { h0.masteryPoints = Math.max(h0.masteryPoints ?? 0, 2); h0.advance = br.id; SYS.game.advanceLearn(G, h0.uid, br.skills[0]); }
        }
        // 책은 도서관 탭에서만 보인다(ADR-0426 · ADR-0460) — 옛 `&lib=1` · `&mat=1` 은 읽지 않는다
        state.tab = 'library';
    }
    if (dev === 'arena' || dev === 'colosseum' || dev === 'endless') {   // 콜로세움(`arena`) · 결투장(`colosseum`) · 무한의 탑(`endless`) — 레이팅 · 오른 층을 꽂은 채 (ADR-0602 · ADR-0670 · ADR-1294)
        if (!G) startGame();
        const q = new URLSearchParams(location.search);
        // `&tpl=<formation_template.csv:tpl_id>` — 고른 편성의 진형 (`2-1` · `1-2` · `0-3`)
        if (q.get('tpl')) SYS.game.setFormation(G, q.get('tpl'));
        state.tab = dev === 'endless' ? 'colosseum' : dev;
        const picked = SYS.game.partyOf(G).map(heroById).filter(Boolean), ranks = formState().byUid;
        // `&lv=n` — 고른 편성 영웅을 레벨 n 까지(XP 를 게임 길로 받는다 · 이긴 쪽 화면을 헤드리스로 보는 개발 장치)
        if (Number(q.get('lv')) > 1) for (const h of picked) {
            let xp = 0;
            for (let l = h.level; l < Math.min(Number(q.get('lv')), D.balance.hero_level_cap); l++) xp += SYS.hero.xpNeeded(l);
            SYS.hero.grantXp(h, xp);
        }
        if (dev !== 'arena') {
            const C = colosseumReset(state.colosseum);
            if (q.has('cleared')) G.colosseum = { cleared: Math.max(0, Math.min(SYS.game.endlessFloors.length, Number(q.get('cleared')) || 0)) };
            if (q.has('floor')) C.floor = Number(q.get('floor')) || null;
            if (q.get('fight') === '1') setTimeout(() => $('.arena-fight')?.click());
        } else {
            // `&rating=n` 레이팅(세이브에 적는다 · 개발 장치) · 후보는 시드 1 로 굴린다(헤드리스 재현)
            const A = arenaReset(state.arena);
            if (q.has('rating') && Number.isFinite(Number(q.get('rating')))) G.arena = { ...SYS.game.arenaState(G), rating: Number(q.get('rating')), peak: Math.max(SYS.game.arenaState(G).peak, Number(q.get('rating'))) };
            // `&def=n` 방어 편성 등록(세이브에 적는다) · `&ghosts=1` 가짜 고스트 넷 · 방어 기록 셋(하나는 친선전) — AI 팀을 팀 코드로 싸서 받기와 같은 길(`arenaTake`)로 넣는다
            //   (닉네임 하나는 태그 글자를 품는다 — 화면이 글자를 거르는지 본다 · ADR-1040)
            if (q.has('def')) SYS.game.setArenaDefense(G, Number(q.get('def')) || null);
            // 등록 판(ADR-1042) — `&reg=1` 이면 이름 · 방어 편성을 비운 채 그 판이 선다 · 아니면 헤드리스가 본 화면에 닿게 비어 있는 쪽을 채운다
            //   (이름 = 「Tester」 · 방어 편성 = 고른 편성 — 이 브라우저 · 세이브에 적는다 · 개발 장치)
            if (q.get('reg') === '1') {
                SYS.game.setArenaDefense(G, null);
                Object.assign(A, { forceReg: true, reg: { nick: '', no: null } });
            } else {
                if (!cleanNick(loadTrack().nick)) { const rec = loadTrack(); rec.nick = 'Tester'; writeTrack(rec); }
                if (SYS.game.arenaDefense(G) === null) SYS.game.setArenaDefense(G, G.preset ?? 1);
            }
            if (q.get('ghosts') === '1') {
                arenaNet.fake = true;
                arenaNet.me ??= 'dev-me';   // 내 태그가 서는 자리를 본다(계정 없이)
                const at = SYS.game.arenaState(G).rating, rng = makeRng(2);
                const teams = [-150, 40, 120, 400].map((d, k) => {
                    const r = Math.max(0, at + d), team = SYS.arena.rollTierOpponent(SYS.arena.tierOfRating(r), rng);
                    const items = Object.fromEntries(team.flatMap(p => p.gear).map(it => [it.uid, it]));
                    // 물약도 든다 — 진짜 고스트처럼 수비 쪽이 마신다(앞 물약 두 칸 · R460 · ADR-1067)
                    const payload = SYS.arena.exportTeam(team.map(p => p.hero), items, Object.fromEntries(team.map(p => [p.uid, p.rank])),
                        { potions: D.potions.slice(0, 2).map(p => p.id) });
                    return { id: `dev-ghost-${k}`, nick: k === 1 ? '<b>Ghost</b>' : `Ghost ${k + 1}`, rating: r, team: JSON.stringify(payload) };
                });
                arenaTake(teams, [
                    { by: 'dev', nick: 'Ghost 2', rating: at + 40, result: 'loss', at: now() - 3 * 3600 * 1000 },
                    { by: 'dev', nick: '', rating: at - 150, result: 'win', at: now() - 26 * 3600 * 1000 },
                    { by: 'dev-ghost-2', nick: 'Ghost 3', rating: at + 120, result: 'draw', friendly: true, at: now() - 50 * 3600 * 1000 },   // 친선전 줄(ADR-1042)
                ], true);
            }
            A.cands = SYS.arena.rollRatedCandidates(SYS.game.arenaState(G).rating, makeRng(1), picked.map(h => h.name), arenaNet.pool ?? []);
            A.pick = Math.floor(A.cands.length / 2);   // 가운데(비슷)가 골라진 채
            A.fresh = false;   // 가짜 고스트를 받으며 켜진 「새로 굴림」을 끈다 — 후보는 시드 1 그대로
            // `&friendly=1` 친선전 카드가 골라진 채 — 가짜 고스트가 있으면 그 첫째 · 없으면 내 고른 편성을 받은 팀처럼 세운다(자기 팀과 붙는다 · ADR-1042)
            if (q.get('friendly') === '1') {
                const p = arenaNet.pool?.[0];
                const own = !p && picked.length === SYS.arena.teamSize ? SYS.arena.importTeam(SYS.arena.exportTeam(picked, G.items, ranks)) : null;
                const friend = p ? { id: p.id, nick: arenaNet.nicks.get(p.id) ?? '', rating: p.rating, team: p.team, loadout: p.loadout }
                    : own?.ok ? { id: 'dev-self', nick: loadTrack().nick, rating: SYS.game.arenaState(G).rating, team: own.team } : null;
                if (friend) Object.assign(A, { friend, pick: 'friend' });
            }
            // `&users=1` 친구와 전투 창을 연 채 · `&q=` 찾기 글 — 가짜 고스트(`&ghosts=1`)가 목록을 채운다
            if (q.get('users') === '1') {
                A.users = { q: q.get('q') ?? '', rows: null, cursor: null, busy: false };
                state.modal = 'arenaUsers';
                arenaUsersFind(false, true);
            }
        }
    }
    if (dev === 'tactics') {   // 전술 칸이 전부 열린 상태 — 칸은 지휘 천막 랭크로만 열리므로 헤드리스가 닿을 길을 따로 낸다
        if (!G) startGame();
        devBuild('command');             // 지휘 천막을 끝까지 — 문턱(합산 레벨)을 건너뛴다 (R137)
        state.tab = 'party';             // 전술 칸은 편성 탭에 선다 (§15 · ADR-0194)
        // `&pcfg=1` — 물약 설정 판을 펼친 채(톱니 클릭으로만 열린다 · §15 · ADR-1346)
        const tq = new URLSearchParams(location.search);
        if (tq.get('pcfg') === '1') state.potCfgOpen = true;
        // `&cards=1` — 작전 카드를 갖춘 채(카드는 정예 · 보스 드랍으로만 들어온다 · §15 · R586): 가방에 카드마다 두 장(행 순으로 등급을 돌려 가며) ·
        //   골드 · 칸마다 그 갈래 가방 첫 카드를 장착(`game.equipTactic` — 장착 굴림은 로직이 한다)
        if (tq.get('cards') === '1') {
            SYS.tactic.cards.forEach((c, i) => {
                const key = SYS.tactic.keyOf(c.id, SYS.tactic.GRADES[i % SYS.tactic.GRADES.length]);
                G.tacticBag[key] = (G.tacticBag[key] ?? 0) + 2;
            });
            G.resources.gold = Math.max(G.resources.gold, 99999);
            // 칸마다 그 칸에 넣을 수 있는(다른 칸이 막지 않는) 첫 카드 — 칸을 채울 때마다 막힘이 바뀌어 칸마다 다시 읽는다 (2026-11-27)
            for (const slot of SYS.tactic.SLOTS) {
                const s = SYS.game.tacticState(G).slots.find(x => x.slot === slot);
                const b = s?.open ? s.bag.find(x => !x.block) : null;
                if (b) SYS.game.equipTactic(G, slot, b.key);
            }
            // `&used=<n>` — 사용한 카드 보관을 n 장까지(칸 수에서 자른다) 채운 채 · 칸을 돌려 가며 카드를 한 장 넣고 바꿔 끼운다(빠진 카드가 보관으로 · 같은 카드 · 같은 태그로 막히면 건너뛴다 · R589 · ADR-1390)
            const want = Math.min(Math.max(0, Math.floor(Number(tq.get('used')) || 0)), SYS.game.tacticState(G).usedCap);
            for (let k = 0; SYS.game.tacticState(G).usedN < want && k < want * 6; k++) {
                const slot = SYS.tactic.SLOTS[k % SYS.tactic.SLOTS.length];
                const pool = SYS.tactic.cards;
                const key = SYS.tactic.keyOf(pool[k % pool.length].id, SYS.tactic.GRADES[k % SYS.tactic.GRADES.length]);
                G.tacticBag[key] = (G.tacticBag[key] ?? 0) + 1;
                if (!SYS.game.equipTactic(G, slot, key).ok && --G.tacticBag[key] <= 0) delete G.tacticBag[key];
            }
        }
        // `&out=1` — 편성 1 을 첫 스테이지로 보낸 채(나가 있는 편성의 칸 잠금을 본다 · R589)
        if (tq.get('out') === '1') SYS.game.departRun(G, D.stageList[0].stage_id, now(), 1);
        // `&bag=<칸>` — 그 칸의 가방 창을 연 채(카드 클릭으로만 열린다 · §15 · ADR-1384)
        if (SYS.tactic.SLOTS.includes(tq.get('bag'))) { state.tcSlot = tq.get('bag'); state.modal = 'tacticBag'; }
        // `&synth=n` — 합성 창을 연 채 가방 앞 n 장을 넣어 둔다(합성 창은 가방 창의 [합성]으로만 열린다 · ADR-1443) ·
        //   `&roll=<등급>` — 그 등급의 결과로 룰렛이 멈춘 채(`&rollms=<ms>` 면 그만큼 돈 순간 — 헤드리스가 띠를 본다 · `&rollhold` 면 그 순간에 띠를 세운다)
        if (tq.has('synth') || tq.has('roll')) {
            state.tcSlot = state.tcSlot ?? SYS.tactic.SLOTS[0];
            state.modal = 'tacticSynth'; state.modalBack = 'tacticBag';
            state.tcSynth = SYS.game.tacticState(G).bag.flatMap(b => Array(b.n).fill(b.key)).slice(0, Math.max(0, Math.floor(Number(tq.get('synth')) || 0)));
            const rg = tq.get('roll');
            const ms = tq.has('rollms') ? Number(tq.get('rollms')) || 0 : TC_ROLL_MS;
            const gi = SYS.tactic.GRADES.indexOf(rg);   // 지나가는 칸 = 결과 등급과 그 아래 등급(합성 확률의 두 등급 흉내)
            if (gi >= 0) state.tcRoll = { card: SYS.tactic.cards[0].id, grade: rg, pool: SYS.tactic.GRADES.slice(Math.max(0, gi - 1), gi + 1), t0: now() - ms, n: 0, ...(tq.has('rollhold') ? { hold: ms } : {}) };
        }
    }
    if (dev === 'mats') {   // 연구소 대장간 줄이 도는 판 — 칸은 끌어야만 앉아 헤드리스가 못 닿는다 (SCREEN_DESIGN §8 · §10 · ADR-1446 · R612 · ADR-1456)
        if (!G) startGame();
        devBuild('forge', 'resource');   // 대장간 · 연구소를 끝까지 — 대장간 줄이 열린다 (R137 · R612)
        for (const m of SYS.game.materialsState(G).items) G.materials[m.id] = Math.max(G.materials[m.id] ?? 0, 9999);   // 줄 × 단계 전부 (R359)
        G.resources.gold = Math.max(G.resources.gold, 9999999);
        const mq = new URLSearchParams(location.search);
        // `&hrs=n` — n시간 전에 앉힌 채 정산한다(줄 담금질이 붙은 판 · R612) · 없으면 지금
        const hrs = Math.max(0, Number(mq.get('hrs')) || 0), at = now() - hrs * 3600000;
        // 로스터 앞 영웅부터 담금질 칸마다 한 명 (R615 — ~~줄의 등록 칸 수만큼~~)
        const seats = SYS.game.labState(G, at).seats.filter(s => s.kind === 'temper');
        G.heroes.slice(0, seats.length).forEach((h, i) => SYS.game.labRegister(G, h.uid, seats[i].seat, at));
        SYS.game.labSettle(G, now());
        // 연구소 탭 · 고른 줄 = 대장간 (~~등록 창 · `&open=0`~~ — 등록 창을 걷었다 · ADR-1456)
        state.tab = 'resource'; state.post = LAB_FORGE.id;
        save();
    }
    if (dev === 'labseat') {   // 연구소 칸 레벨 (SCREEN_DESIGN §8 · R626 · ADR-1500) — 칸은 끌어야만 앉고 레벨은 앉은 시간이 올려 헤드리스가 못 닿는다
        if (!G) startGame();
        devBuild();   // 건물 전부 끝까지 — 연구소 줄이 다 열리고 인원 상한도 끝
        G.labSeatAt = null;   // 칸 시간은 첫 앉힘에서 센다
        // 시각을 달리해 앉힌다 — 앉힐 때마다 정산이 먼저 앉은 칸에 그 사이 시간을 더한다(레벨은 로직이 올린다) · 30일 · 3일 · 6시간 전 · 모자란 영웅은 관리자 영웅(로스터 상한까지)
        const plan = [[30 * 24, ['res_mine', 'visit_1']], [3 * 24, ['train_1', 'lib_study_1']], [6, ['res_gather', 'visit_commission']]];
        let i = 0;
        for (const [h, seats] of plan) for (const seat of seats) {
            if (!G.heroes[i]) SYS.game.adminHero(G, null, 10);
            const hero = G.heroes[i++];
            if (hero) SYS.game.labRegister(G, hero.uid, seat, now() - h * 3600000);
        }
        SYS.game.labSettle(G, now());
        // 빈 칸도 레벨이 남는다 — 서재 첫 칸 영웅을 뺀다(ADR-1500)
        const st = SYS.game.labState(G, now()).seats.find(s => s.seat === 'lib_study_1');
        if (st?.uid) SYS.game.labUnregister(G, st.uid, now());
        // `&post=<줄>` — 고른 줄(없으면 수색)
        const lq = new URLSearchParams(location.search).get('post');
        state.tab = 'resource'; state.post = LAB_LINES.some(p => p.id === lq) ? lq : LAB_VISIT.id;
        // `&seat=<칸>` — 그 칸을 고른 채(오른쪽 = 고른 칸 · 칸 클릭으로만 서서 헤드리스가 못 닿는다 · ADR-1502)
        const sq = new URLSearchParams(location.search).get('seat');
        const sp = sq && SYS.game.labState(G, now()).seats.find(s => s.seat === sq);
        if (sp) { state.labSeat = sp.seat; state.post = sp.line; }
        save();
    }
    // ~~`?dev=watch` 파견 관전 창~~ — 2026-10-18 창째 걷었다 (ADR-0665)
    if (dev === 'mg') {   // 자원 미니게임 창 (§8 · §10 · ADR-0532) — 판은 연구소가 서면 연다 · `&mg=<줄>` · `&go=1` 이면 판을 연 채 · `&open=0` 이면 창 없이
        if (!G) startGame();
        devBuild('resource');
        const q = new URLSearchParams(location.search);
        const post = MG_POSTS.some(p => p.id === q.get('mg')) ? q.get('mg') : MG_POSTS[0].id;
        state.mg = { post };
        state.post = LAB_RES.id;   // 연구소 트리는 「자원」 줄을 고른 채
        // `&line=<줄>` — 창고 · 선술집 · 도서관 · 대장간도 지어 줄을 다 열고 그 줄을 고른 채(오른쪽 고른 줄 · ADR-0971 · 대장간 줄 R565 · ADR-1478)
        if (LAB_LINES.some(p => p.id === q.get('line'))) { devBuild('storage', 'tavern', 'library', 'forge'); state.post = q.get('line'); }
        // `&tv=n` — 선술집을 n랭크로(3 이면 수색 칸은 열리고 도박장 칸은 잠긴 선술집 행 — 잠긴 칸을 본다 · ADR-1457)
        const tvr = Number(q.get('tv'));
        if (Number.isInteger(tvr) && tvr >= 1) { G.buildings.tavern = tvr; G = SYS.game.deserialize(JSON.parse(JSON.stringify(SYS.game.serialize(G, now())))); }
        state.tab = 'resource';
        // `&heroes=n` — 로스터를 n 명까지 채운 채(보유 칸을 사 두고 골드를 채워 선술집 명단에서 고용 · 명단이 비면 다음 명단) —
        //   인원 상한(`cap` 플래시)을 보려면 `&rk=1` 과 함께 (§8 · §10 · ADR-1456)
        const want = Math.max(0, Math.floor(Number(q.get('heroes')) || 0));
        if (want > G.heroes.length) {
            if (!SYS.game.hasFeature(G, 'hire')) devBuild('tavern');   // 고용이 안 열렸을 때만 — `&tv=` 랭크를 안 덮는다
            G.resources.gold = Math.max(G.resources.gold, 99999999);
            for (let k = 0; SYS.game.limitsOf(G).roster < want && k < 12; k++) if (!SYS.game.buyRosterSlot(G, SYS.game.limitsOf(G).roster).ok) break;
            for (let k = 0; G.heroes.length < want && k < want * 4; k++) {
                if (SYS.game.hire(G, k % D.balance.tavern_candidates).ok) continue;
                G.tavern = { rerolledAt: null, hired: [] };   // 명단이 다 비었다 — 다음 명단(무료 교체와 같은 걸음 · 개발 장치)
                G.counters.tavern += 1;
            }
        }
        // `&rk=n` — 연구소를 n랭크로(끝까지 지은 판 대신 · 잠긴 행 · 칸이 섞인 트리 · 인원 상한) ·
        //   ~~`&lv=n` 지점 레벨 · `&node=` 고른 지점 · `&res=1` 연구 중 · `&lview=1` 고른 줄 보기~~ — 연구와 함께 걷었다 (R618 · ADR-1478 — 오른쪽은 늘 고른 줄)
        const rk = Number(q.get('rk'));
        if (Number.isInteger(rk) && rk >= 1) { G.buildings.resource = rk; G = SYS.game.deserialize(JSON.parse(JSON.stringify(SYS.game.serialize(G, now())))); }
        // `&reg=1` — 로스터 앞 영웅들을 행마다 첫 칸에 하나씩 앉힌 채(남은 영웅은 미등록) · `&reg=<칸>,<칸>…` — 로스터 앞 영웅부터 그 칸들에 하나씩
        //   (§8 · ADR-1456 — 칸은 끌어야만 앉아 헤드리스가 띠 반투명 · 칸 얼굴에 못 닿는다 · ~~`&lr=1` 등록 창~~ 걷음)
        const regQ = q.get('reg');
        if (regQ) {
            const seats = SYS.game.labState(G, now()).seats;
            const ids = regQ === '1' ? seats.filter((s, i) => seats.findIndex(x => x.group === s.group) === i).map(s => s.seat) : regQ.split(',');
            G.heroes.slice(0, ids.length).forEach((h, i) => SYS.game.labRegister(G, h.uid, ids[i], now()));
        }
        // `&open=0` — 창을 닫은 채 연구소 탭만(단계가 다 열린 판 · 옛 `?dev=watch&open=0` 의 자리 · ADR-0665)
        if (q.get('open') !== '0') state.modal = 'mg';
        save();
        if (q.get('go') === '1') setTimeout(() => { if (state.modal === 'mg') mgStart(post, 1); }, 0);
    }
    // `&fg=` — 대장간의 작업 탭을 고른 채 연다 (§10 · ADR-0142). 탭은 클릭으로만 바뀌어 헤드리스가 못 닿는다
    const fg = new URLSearchParams(location.search).get('fg');
    if (['up', 'ench', 'synth', 'craft'].includes(fg)) state.forgeTab = fg;   // ~~make~~ — 제작 탭은 걷었다(ADR-1374) · 모르는 값은 강화
    // `&lib=adv` — 전직의 방 창을 연 채(창은 전직의 방 칸의 [입장]으로만 열린다 · §17 · ADR-1179 · ADR-1262)
    if (new URLSearchParams(location.search).get('lib') === 'adv') state.modal = 'advance';
    // `&ipk=<부위>` — 고른 영웅(없으면 로스터 첫 영웅)이 낀 그 부위 장비를 클릭으로 고른 채 · `&ipk=bag` 이면 보고 있는 인벤토리의 첫 장비
    //   (§6 「고르기 · 장착」 · ADR-1306 — 고른 표시는 클릭으로만 서서 헤드리스가 못 닿는다)
    const ipk = new URLSearchParams(location.search).get('ipk');
    if (ipk && G) state.itemPick = ipk === 'bag' ? (invBag()[0] ?? null) : ((heroById(state.heroUid) ?? G.heroes[0])?.equipped?.[ipk] ?? null);
    // `&sko=1` — 고른 영웅(없으면 로스터 첫 영웅)의 스킬 우선순위 판을 펼친 채 (§6 · ADR-1225 — 판은 [우선순위] 클릭으로만 펼쳐 헤드리스가 못 닿는다)
    if (new URLSearchParams(location.search).get('sko') === '1' && G) state.skOrderOpen = (heroById(state.heroUid) ?? G.heroes[0])?.uid ?? null;
    // `&fgi=<부위>` — 고른 영웅(없으면 로스터 첫 영웅)이 낀 그 부위 장비를 강화 대상으로 고른 채 · `&tp=1` 이면 그 장비를 최하급 판돈으로 한 번 담금질한 채(릴은 멈춘 그림)
    //   (§10 · ADR-1134 — 대상 고르기 · 담금질은 클릭으로만 서서 헤드리스가 강화 칸 가운데에 못 닿는다)
    const fgq = new URLSearchParams(location.search), fgi = fgq.get('fgi');
    const fgUid = fgi && G ? (heroById(state.heroUid) ?? G.heroes[0])?.equipped?.[fgi] : null;
    if (fgUid) {
        state.forgeItem = fgUid;
        const fgu = Number(fgq.get('fgu'));   // `&fgu=n` — 그 장비를 +n 강화 단계로 놓고 연다 (확률 줄 `본 + 오른 몫` 확인 · ADR-1148)
        if (Number.isInteger(fgu) && fgu > 0 && G.items[fgUid]) G.items[fgUid].up = fgu;
        // `&tp=1` 이면 첫 손질 · `&tp=<손질 id>` 면 그 손질을 장비가 정한 단계로 붙인 채 (ADR-1200 · 1209) · `&tpa=<손질 id>` 는 붙이지 않고 그 카드만 고른 채
        const acts = SYS.game.upgradeState(G, fgUid)?.temper?.actions ?? [], tpq = fgq.get('tp');
        const ta = tpq ? (tpq === '1' ? acts[0] : acts.find(a => a.id === tpq)) : null, st = ta?.stake;
        if (st) {
            G.materials[st.id] = Math.max(G.materials[st.id] ?? 0, st.need);
            SYS.game.temperItem(G, fgUid, ta.id);
        }
        if (fgq.get('tpa')) state.temperAct = fgq.get('tpa');
        // `&fgr=<등급>` — 그 장비의 등급을 바꿔 연다 · `&en=n` — 인챈트를 n 번 눌러 둔 채(비용은 채워 준다 · 2 면 고르기 대기) (§8-2 · ADR-1293 —
        //   대상 고르기 · 인챈트 · 고르기 대기는 클릭으로만 서서 헤드리스가 인챈트 칸에 못 닿는다)
        const fgr = fgq.get('fgr'), en = Number(fgq.get('en'));
        if (fgr && G.items[fgUid]) G.items[fgUid].rarity = fgr;
        for (let k = 0; Number.isInteger(en) && k < en; k++) {
            const c = SYS.item.enchantCost(G.items[fgUid]);
            if (!c) break;
            G.resources.gold += c.gold;
            G.materials.dust = (G.materials.dust ?? 0) + c.dust;
            SYS.game.enchantItem(G, fgUid);
        }
    }
    // `&hero=n` — 로스터 n 번째 영웅(1 부터)을 고른 채 연다 (§10 · 2026-09-28). 띠의 고르기는 클릭으로만 바뀌어 헤드리스가 못 닿는다
    const heroNo = Number(new URLSearchParams(location.search).get('hero'));
    if (Number.isInteger(heroNo) && G?.heroes?.[heroNo - 1]) state.heroUid = G.heroes[heroNo - 1].uid;
    // 인벤토리 칸의 탭 — 탭은 클릭으로만 바뀐다(SCREEN_DESIGN §10 · §6 · ADR-0379)
    const bg = new URLSearchParams(location.search).get('bag');
    if (['equip', 'mat', 'book'].includes(bg)) state.stashTab = bg;   // 창고 칸의 탭 (ADR-0524 · 스킬북 ADR-0616)
    // `&bag=sort` · `sort:stash` — 인벤토리 · 창고 [정렬]을 펼친 채 · `&bag=sel` · `sel:fill` — 분해함을 띄운 채(`fill` = 보고 있는 인벤토리의 낮은 것부터 함을 채운 채) (§10 · ADR-0523 · ADR-0673 — 클릭으로만 열려 헤드리스가 못 닿는다)
    if (bg?.startsWith('sort')) state.bagSortMode = bg === 'sort:stash' ? 'stash' : 'bag';
    if (bg?.startsWith('sel')) {
        state.bagSelMode = true;
        if (bg === 'sel:fill') for (const it of cubeCandidates(cubeCols()).slice(0, cubeCap())) state.bagSel.add(it.uid);
    }
    // `&inv=n` — 부대 n 의 인벤토리를 본 채 (§10 · ADR-0521)
    const invQ = Number(new URLSearchParams(location.search).get('inv'));
    if (Number.isInteger(invQ) && invQ >= 1) state.invNo = invQ;
    // `&bld=<건물 id>` — 건설 탭에서 그 건물을 고른 채 연다 (§10 · §13-1 · ADR-0354). 부지는 클릭으로만 골라져 헤드리스가 못 닿는다
    const bld = new URLSearchParams(location.search).get('bld');
    if (bld) state.cnPick = bld;
    // `&td=away` — 특수상단이 **떠나 있는** 상점 (§10 · §8-3). 방문은 시간으로만 갈리고 새 게임은 상인이 와 있는 채로 시작하므로
    //   게임을 만든 시각을 체류 시간(+1분)만큼 과거로 당긴다 — `?dev=visit` 이 줄을 연 시각을 당기는 것과 같은 장치
    if (G && new URLSearchParams(location.search).get('td') === 'away')
        G.createdAt = now() - D.balance.trade_stay_hours * 3600000 - 60000;
    // `&trd=<재료>` — 교역소에서 그 재료를 고른 채. 고르기는 클릭으로만 갈려 헤드리스가 못 닿는다 (`&tdc=` 시세 회차는 ADR-1303 에 걷었다)
    const trd = new URLSearchParams(location.search).get('trd');
    if (trd) state.shopTrade = trd;
    // `&ps=n` — 편성 n 을 고른 채 연다 (§10 · §15). 고르개는 클릭으로만 바뀌어 헤드리스가 못 닿는다 — 편성 탭 · 출정 창이 같은 값을 든다
    pickPs();
    // `?dev=forge` · `?dev=trade` 는 삭제됐다 (2026-09-03 · SCREEN_DESIGN §10) — 강화·상점이 탭이 되어
    // `?tab=forge` · `?tab=shop` 이 바로 닿는다. `?dev=*` 는 클릭으로만 만들어지는 상태에 길을 내는 장치다
    /* 수색 칸의 마차 영웅 — 영웅이 오는 길(탐험 마차의 승리)이 아직 없어 헤드리스가 닿을 길을 낸다 (SCREEN_DESIGN §8-1 · §10 · ADR-0671).
       선술집만 지은 판에 `&n=`(기본 3 · 칸 수까지) 명이 와 있다 — 영웅은 명단 후보와 같은 굴림(`hero.rollCandidates`)이고 시드가 고정이라 매번 같은 사람이다 */
    if (dev === 'join') {
        if (!G) startGame();
        devBuild('tavern');
        const n = Math.max(0, Math.min(D.balance.tavern_join_slots, Number(new URLSearchParams(location.search).get('n') ?? 3)));
        SYS.hero.rollCandidates(makeRng(0x4A01), n).forEach((h, i) => SYS.game.joinAdd(G, h, now() - (n - i) * 60000, 'caravan'));
        state.tab = 'tavern'; save();
    }
    /* 수색 — 시간으로만 오므로 헤드리스가 닿을 길을 낸다 (SCREEN_DESIGN §8-1 · §10 · ADR-0671).
       선술집 · 연구소를 지은 판에 수색 줄 첫 영웅의 등록을 그 시계 간격 × n(+1분) 전으로 당기고 지금까지 정산한다 —
       **수색은 등록한 영웅이 데려온다**(2026-11-15 — 아무도 없으면 안 돈다) · `&n=`(기본 2 · 칸 수까지 · 칸 수면 다 찬 상태 · 0 이면 등록도 안 한다) */
    if (dev === 'visit') {
        if (!G) startGame();
        devBuild('tavern', 'resource');
        const vq = new URLSearchParams(location.search);
        // ~~`&wait=n` 연구소 「대기소」 레벨~~ — 지점 레벨은 늘 0 이라 걷었다 (R618 · ADR-1478)
        // 상한 = 칸 수 + 1 — 첫 영웅 줄의 칸 수보다 크면 「찾았다!」(아래 · ADR-1201)
        const n = Math.max(0, Math.min(D.balance.tavern_join_slots + 1, Number(vq.get('n') ?? 2)));
        // `&reg=n` 로스터 앞 n 명을 수색 칸에 앉힌다(첫 수색 칸부터 · 의뢰 칸은 안 쓴다 — R615 · n 명이 와 있으려면 하나는 있어야 한다) · `&away=1` 첫 영웅만 편성 I 에 남겨 1-1 원정을 내보낸다 — 안내 칸의 등록 영웅 줄(ADR-1125)
        const visitSeats = SYS.game.labState(G, now()).seats.filter(s => s.kind === 'visit');
        G.heroes.slice(0, Math.min(visitSeats.length, Math.max(n > 0 ? 1 : 0, Number(vq.get('reg') ?? 0)))).forEach((h, i) => SYS.game.labRegister(G, h.uid, visitSeats[i].seat, now()));
        const first = SYS.game.labRegList(G, LAB_VISIT.id)[0];
        if (first && n > 0) {
            const ms = SYS.game.visitState(G, now()).clocks.find(c => c.uid === first).hours * 3600000;
            G.labSince[first] = now() - n * ms - 60000;
            G.visitHeroes = {};               // 다음 정산이 당긴 등록 시각부터 시계를 다시 세운다
        }
        SYS.game.visitSettle(G, now());
        // n 이 첫 영웅 줄의 칸 수보다 크면 — 칸이 찬 뒤에도 나가 있던 것으로 돌려 찾은 영웅을 들고 밖에서 기다리게 한다(마차 영웅이 그 줄을 채운 모습 · 칸 수면 쉰다 — ADR-1256)
        const fc = first && G.visitHeroes[first];
        if (fc?.rest && n > SYS.game.joinState(G, now()).seatCap[fc.seat]) {
            const { rest, ...out } = fc;
            G.visitHeroes[first] = { ...out, nextAt: now() - 60000 };
            SYS.game.visitSettle(G, now());
        }
        // `&card=1` 첫 영웅이 찾은 영웅을 들고 있으면 그 카드를 연 채 (ADR-1201)
        if (vq.get('card') === '1' && first && G.visitHeroes[first]?.held) state.heldCard = first;
        // `&ago=m` 첫 영웅을 m 분 전에 등록한 것으로 · 다음 영웅마다 한 구간(`visit_do_minutes`)씩 늦게 — 이야기가 1 · 2 · 3줄로 쌓인 모습 (ADR-1125)
        const ago = Number(vq.get('ago') ?? 0) * 60000, span = D.balance.visit_do_minutes * 60000;
        if (ago) SYS.game.labRegList(G, LAB_VISIT.id).forEach((uid, i) => { G.labSince[uid] = now() - Math.max(0, ago - i * span); });
        if (vq.get('away') === '1' && G.heroes[0]) {
            SYS.game.selectPreset(G, 1);
            for (const h of G.heroes.slice(1)) if (G.presets[0].party.includes(h.uid)) SYS.game.toggleParty(G, h.uid, now());
            SYS.game.departRun(G, D.stageList[0].stage_id, now(), 1);
        }
        state.tab = 'tavern'; save();
    }
    /* 탐험 판 — 표는 원정 드롭으로만 들어오고 판은 시간이 걸려 헤드리스가 못 닿는다 (SCREEN_DESIGN §8-4 · §10 · R590 · PLAN_explore_rework §9-4).
       다 지은 판(지점 셋이 열린다 — 첫 표도 그때 들어온다) · 장을 다 연 판 · 편성 III 까지.
       `&tk=0` 이 아니면 **표 넣기** — 1장 등급별 일반 3 · 매직 2 · 레어 1 · 2장 일반 2 (`exploreAddTickets`).
       `&send=cave,caravan,ruins`(기본 셋) — 편성 1 · 2 · 3 을 그 지점 1장 일반 표로 보낸다(영웅을 한 명씩 나눈다 · 하나면 편성 1 에 전원) · `&s=idle` 이면 안 보낸다.
       `&jump=<편성>:<단계>[:<초 전>]` — 그 판을 그 단계의 시작으로(`exploreJump` · 초를 주면 그만큼 앞에 시작한 것으로 — 이동 중간 · 습격 직전).
       `&watch=<편성>` 그 판의 관전 · `&sel=<장>:<지점>` 그 지점 창(기본 `1:cave`) · `&recall=<편성>` 그 판을 부른 채 · `&res=<편성>` 판을 다 끝까지 계산하고 그 편성의 결과 카드 */
    if (dev === 'explore') {
        if (!G) startGame();
        devBuild();
        devOpenChapters();   // 지도의 장이 다 열린 판 (R319)
        devOpenPresets(3);   // 편성 III 까지 — 편성은 진행이 연다(노말 5장 클리어 · R571)
        const q = new URLSearchParams(location.search);
        // `&lv=<n>` — 영웅 전원을 n 레벨까지(게임과 같은 `grantXp` 길 · `?dev=lab` 의 `&lv` 와 같다) — 판을 이겨 보는 길
        const lv = Number(q.get('lv'));
        if (lv > 1) for (const h of G.heroes) {
            let xp = 0;
            for (let l = h.level; l < Math.min(lv, D.balance.hero_level_cap); l++) xp += SYS.hero.xpNeeded(l);
            SYS.hero.grantXp(h, xp);
        }
        const base = D.difficultyList[0].id, grades = D.exploreGrades.map(g => g.grade_id);
        const key = (ch = 1, g = grades[0]) => SYS.game.exploreTicketKey(ch, base, g);
        if (q.get('tk') !== '0') {
            grades.forEach((g, i) => SYS.game.exploreAddTickets(G, key(1, g), Math.max(1, 3 - i)));
            SYS.game.exploreAddTickets(G, key(2), 2);
        }
        if (q.get('s') !== 'idle') {
            const spots = (q.get('send') ?? 'cave,caravan,ruins').split(',').filter(s => ['cave', 'caravan', 'ruins'].includes(s)).slice(0, 3);
            spots.forEach((spot, i) => {
                const no = i + 1;
                if (!SYS.game.selectPreset(G, no).ok) return;
                const want = spots.length === 1 ? G.heroes.map(h => h.uid) : [G.heroes[i]?.uid].filter(Boolean);
                for (const uid of want) if (!SYS.game.partyOf(G).includes(uid)) SYS.game.toggleParty(G, uid, now());
                SYS.game.exploreSend(G, key(), spot, no, now());
            });
            SYS.game.selectPreset(G, 1);
            const jm = /^(\d+):(\d+)(?::(\d+))?$/.exec(q.get('jump') ?? '');
            if (jm) SYS.game.exploreJump(G, +jm[1], +jm[2], now() - Number(jm[3] ?? 0) * 1000);
            exploreClock(now());
        }
        const rc = Number(q.get('recall'));
        if (rc && SYS.game.exploreRecall(G, rc, now()).ok) delete state.exBattles[rc];
        const m = /^(\d+):(\w+)$/.exec(q.get('sel') ?? '');
        state.exSel = m ? { chapter: +m[1], spot: m[2] } : { chapter: 1, spot: 'cave' };
        const w = Number(q.get('watch'));
        if (w) { state.exWatch = w; state.exSel = null; }
        // `&wait=1` — 다시 켠 것처럼 하던 판을 계산해 기다림으로 둔다(끝 시각 유지 · 11-26) · `&res` 는 끝 시각이 지난 뒤에 켠 것으로 — 그 자리에서 끝낸다
        if (q.get('wait') === '1') { SYS.game.exploreFinish(G, now()); state.exBattles = {}; }
        const res = Number(q.get('res'));
        if (res) { SYS.game.exploreFinish(G, now() + 1e10); state.exBattles = {}; state.exWatch = null; exResultOpen(res, false); }
        state.tab = 'explore'; save();
    }
    if (dev === 'gamble') {   // 도박장 창이 열린 선술집 (§8-1 · §10 · ADR-0322 · ADR-0331) — 창은 클릭으로만 열리고 도박장은 선술집 랭크가 연다
        if (!G) startGame();
        devBuild('tavern');
        state.tab = 'tavern';
        const q = new URLSearchParams(location.search);
        // 판을 돌리는 길은 판돈이 있어야 한다 — n판 돌리기를 다 돌 만큼 준다
        if (q.get('spin') === '1' || q.get('hold') === '1' || q.get('all') === '1') {
            const S = SYS.game.gambleState(G, 1);
            G.resources.gold = Math.max(G.resources.gold, S.stake * S.batch);
        }
        // `&hold=1` — **홀드가 서는 판까지 판 번호를 민다**. 같은 번호면 같은 판이라(INTERFACE §5-1) 사본에서 굴려 보고 본판의 번호를 맞춘다.
        //   사본은 판이 바꾸는 칸(자원 · 재료 · 판 수)만 떼어 낸다 — 나머지는 읽기만 한다
        if (q.get('hold') === '1') {
            for (let k = 0; k < 5000; k++) {
                const trial = { ...G, counters: { ...G.counters }, resources: { ...G.resources }, materials: { ...G.materials } };
                if (SYS.game.gambleSpin(trial, 1).spin?.hold) break;
                G.counters.gamble += 1;
            }
        }
        // `&spin=1` · `&hold=1` — 한 판을 돌려 **멈춘 판**을 낸다(재생 없이) · `&all=1` — 「n판 돌리기」의 합계
        if (q.get('spin') === '1' || q.get('hold') === '1') {
            const r = SYS.game.gambleSpin(G, 1);
            if (r.ok) state.gb.last = { kind: 'one', spin: r.spin };
        } else if (q.get('all') === '1') {
            const r = SYS.game.gambleSpinBatch(G, 1);
            if (r.ok) state.gb.last = { kind: 'all', ...r, at: 0 };
        }
        // `&roll=ms` — **도는 판을 그 순간에 세운 채**(`&spin=1` · `&hold=1` · `&all=1&at=k` 와 겹쳐 쓴다 · ADR-0333). 재생은 클릭으로만 서고
        //   헤드리스는 흐르는 순간을 못 잡는다 — 흐른 시간만큼 음수 지연을 주고 애니메이션을 멈춰 그 한 장면을 낸다
        // `&all=1&at=k` — **n판 돌리기를 재생하는 도중**(k 번째 판이 멈춘 판 사이 · `&roll=` 이면 k 번째 판이 도는 중 · ADR-1147)
        const roll = Number(q.get('roll')), at = Number(q.get('at'));
        const L0 = state.gb.last;
        if (L0?.kind === 'all' && at > 0) L0.at = Math.min(at, L0.spins.length) - 1;
        if (roll > 0 && (L0?.kind === 'one' || (L0?.kind === 'all' && at > 0))) state.gb.anim = { id: 0, phase: 'spin', t0: now() - roll, freeze: true };
        else if (L0?.kind === 'all' && at > 0) state.gb.anim = { id: 0, phase: 'rest' };
        // `&open=0` — 창을 닫은 채 **열린 칸**을 본다 (새 게임의 `?tab=tavern` 은 잠긴 칸이다)
        if (q.get('open') !== '0') state.modal = 'gamble';
        save();
    }
    /* 의뢰 게시판 — **받아 둔 카드가 선** 선술집 (§14 · §10 · ADR-0352). 받기는 클릭 · 진행은 전투로만 서서 헤드리스가 못 닿는다.
       선술집을 끝까지 짓고 받을 수만큼 앞 카드를 받는다 — 첫 장은 반쯤 · 둘째 장은 다 채운 채([수령]). `&arm=1` 이면 첫 장의 [포기]를 한 번 누른 채 */
    if (dev === 'commission') {
        if (!G) startGame();
        devBuild('tavern');
        state.tab = 'tavern';
        // `&ch=n` — 앞 장 보스를 깬 기록으로 n장까지 연 판 · 장 · 종족 · 장소 풀이 넓어진다(죄종은 장이 아니라 문턱이 연다 — 선술집을 지어 시기 「영웅 고용」 · `&cn=max` 면 폭식 · 나태까지 · R513)
        const chN = Number(new URLSearchParams(location.search).get('ch'));
        if (chN > 1) devOpenChapters(chN);
        SYS.game.commissionFill(G);
        const S = SYS.game.commissionState(G);
        // 둘째 장은 다 채운 채([수령]) — 받을 수가 하나뿐이면 둘째 장이 없으니 `&done=1` 이 첫 장을 채운다 (R162 — 선술집이 받을 수를 안 늘린다)
        const done = new URLSearchParams(location.search).get('done') === '1';
        S.cards.slice(0, S.slots).forEach((c, i) => {
            if (!SYS.game.commissionTake(G, c.no).ok) return;
            const held = G.commissions.cards.find(x => x.no === c.no);
            held.have = i === 1 || (done && i === 0) ? held.need : Math.floor(held.need / 2);
        });
        if (new URLSearchParams(location.search).get('arm') === '1') state.cmArm = G.commissions.cards[0]?.no ?? null;
        save();
    }
    /* 툴팁 확인용 — **가방도 몸도 찬 캐릭터 탭**. 새 게임은 가방이 비어 있고 몸에는 무기 하나뿐이라
       이 툴팁의 가장 넓은 모양(**비교 두 장**)에 닿을 수가 없다 — 교체될 자리가 비면 둘째 카드를 안 세운다 (§6).
       한 런을 정산해 **주운 것을 다 입히고**, 한 번 더 정산해 **가방에 비교 상대가 있는 물건**을 남긴다.
       카드를 실제로 띄우는 것은 render() 뒤다 — 툴팁은 hover 로만 뜬다 */
    if (dev === 'tip') {
        if (!G) startGame();
        devParty();
        const uid0 = G.heroes[0].uid;
        runBattle(D.stageOrder[0], { instant: true });
        for (const iuid of G.bags.flat()) SYS.game.equip(G, uid0, iuid);   // 거절되는 것(요구 레벨 미달 · R215)은 가방에 남는다
        runBattle(D.stageOrder[0], { instant: true });
        // `&t=potion` 은 **물약 카드**를 본다 — 칸이 편성 탭에 있으므로 이 길만 탭이 갈린다 (§2 「물약 툴팁 규격」 · ADR-0315)
        //   `&t=hero` 는 **편성 띠의 영웅 툴팁** — 관전 밖 영웅 카드도 관전과 같은 카드인지 본다 (§2 「유닛 툴팁 규격」 · ADR-0498)
        state.tab = ['potion', 'hero'].includes(new URLSearchParams(location.search).get('t')) ? 'party' : 'character';
    }
    if (dev === 'offline') {   // 반복을 켠 채 게임을 껐다 다시 켠 것처럼 — 원정이 멈춘 채 서는 화면 확인용(알림은 없다 · ADR-1178)
        if (!G) startGame();
        devParty();
        if (!runSlot(G.preset)) SYS.game.resolveBattle(G, D.stageOrder[0], now() - 31 * 60000);
        runSlot(G.preset).repeat = true;
        runSlot(G.preset).auto = true;   // v39 — 「이어 가던 부대」는 `auto` 가 가른다(`closeRun`) · repeat 만으로는 알림이 안 섰다 (ADR-0881)
        SYS.game.closeRun(G, now()); save();
    }
    // 멈춤 창 — 다른 탭이 세이브를 써야만 닿는 화면이라 길을 따로 낸다 (SCREEN_DESIGN §2-1 · §10)
    if (dev === 'frozen') {
        if (!G) startGame();
        frozen = true;
        state.modal = new URLSearchParams(location.search).get('why') === 'account' ? 'frozenAcct' : 'frozen';   // 계정 멈춤 창 (ADR-1263)
    }
    // 계정 화면의 가짜 — 배포 주소 · 네트워크 · 클릭으로만 닿는다 (SCREEN_DESIGN §2-1 「계정」 · §10 · ADR-1263). 어댑터를 안 부른다 ·
    //   기본 = 게임 화면에 ⚙ 판 설정 `게임` · `&in=<아이디>` 묶인 채 · `&open=new|login` 창 · `&err=<코드>` 오류 줄 · `&menu=1` 메뉴
    if (dev === 'account') {
        const q = new URLSearchParams(location.search);
        if (!G) startGame();
        Object.assign(acct, { fake: true, known: true, id: q.get('in') || null });
        if (q.get('menu') === '1') { state.screen = 'menu'; dropBattles(); }
        const open = { new: 'acctNew', login: 'acctLogin' }[q.get('open')];
        if (open) { state.modal = open; acctForm().err = q.get('err'); }
        else if (state.screen !== 'menu') { setPane = 'game'; requestAnimationFrame(() => document.querySelector('.dp-btn')?.click()); }
    }
    // 자동 분해 창 — 창은 클릭으로만 열려 헤드리스가 못 닿는다 (SCREEN_DESIGN §6 「자동 분해 창」 · ADR-1207 · R509).
    //   캐릭터 탭 · 부대 1 의 창 · 예시 규칙(일반 베이스 · 매직 분해 · 레어 단어) — 모르는 값이 없다
    if (dev === 'salv') {
        if (!G) startGame();
        // 알아서 분해는 창고 r3 가 연다(R571) — 그 랭크까지 지어 창이 잠김 베일 없이 선다
        const sw = SYS.game.needOf('auto_salvage');
        if (sw && (G.buildings[sw.id] ?? 0) < sw.rank) { G.buildings[sw.id] = sw.rank; G = SYS.game.deserialize(JSON.parse(JSON.stringify(SYS.game.serialize(G, now())))); }
        SYS.game.setSalvageCell(G, 1, 'normal', 'base'); SYS.game.setSalvageCell(G, 1, 'magic', 'salvage'); SYS.game.setSalvageCell(G, 1, 'rare', 'word');
        state.tab = 'character'; state.salvNo = 1; state.modal = 'autoSalvage';
    }
    // 첫 클리어 상자 · 우편함 — 상자는 처음 깬 칸에서만 와 헤드리스가 못 닿는다 (SCREEN_DESIGN §2 · §6 · §10 · ADR-0742 · ADR-0743).
    //   인벤토리 1 앞에 무기 상자 ×3 · 방어구 상자 ×1 · 우편 셋 · `&open=mail` 이면 우편함 창 · `&t=box` 면 첫 상자 칸 툴팁(아래 render 뒤)
    if (dev === 'box') {
        if (!G) startGame();
        // `&tier=mid|high` 면 그 등급 상자 — 첫 클리어 상자는 하급만 와 다른 등급에 닿을 길이 없다 (ADR-0776 · R349)
        const qt = new URLSearchParams(location.search).get('tier'), tier = SYS.game.boxRarities(qt) ? qt : 'low';
        const put = (kind, n) => { const uid = `i${++G.counters.item}`; G.items[uid] = { uid, box: { kind, tier, n } }; G.bags[0].unshift(uid); };
        put('armor', 1); put('weapon', 3);
        G.mail = [1011, 1012, 1021].map((stageId, i) => ({ id: ++G.counters.mail, kind: i % 2 ? 'armor' : 'weapon', tier, no: 1, stageId, difficulty: G.difficulty }));
        state.tab = 'character';
        if (new URLSearchParams(location.search).get('open') === 'mail') state.modal = 'mail';
    }
    // ?tab= 은 dev 분기 **뒤에** 건다 — startGame() 이 탭을 원정으로 되돌리므로 앞에 두면 먹히지 않는다
    if (TABS.includes(tab)) state.tab = tab;
    // 실험실 — 고르기 · 굴리기는 클릭으로만 돼 헤드리스가 못 닿는다 (SCREEN_DESIGN §10 · §18 · ADR-0580 · ADR-0610).
    //   `&lab=<monster_idx>` 그 몬스터(챕터도 옮긴다 · 레벨은 그 장소 첫 칸) · `&labg=elite` · `&labd=<단 id>` · `&labn=n` n 번 굴린 채 · 모르는 값이면 무시
    const lq = new URLSearchParams(location.search);
    if (LAB_TOOLS.includes(lq.get('lab'))) state.lab.tool = lq.get('lab');
    // 결투 시험 — `&res=1` 「저항 75%」 · `&seed=n` 그 조합 씨앗(스크린샷이 늘 같은 조합) (§10 · §18 · ADR-1070 · ADR-1072)
    if (lq.get('lab') === 'duel' && G) {
        const S = labDuelState();
        if (lq.get('res') === '1') S.res = true;
        const sd = Number(lq.get('seed'));
        if (lq.get('seed') !== null && Number.isInteger(sd) && sd >= 0) S.seed = sd >>> 0;
    }
    const labId = Number(lq.get('lab'));
    if (D.monsters[labId]) Object.assign(state.lab, { chapter: D.monsters[labId].chapter, monster: labId, level: null });
    if (lq.get('labg') === 'elite') state.lab.grade = 'elite';
    if (D.difficulties[lq.get('labd')]) state.lab.diff = lq.get('labd');
    const labN = Number(lq.get('labn'));
    if (labN > 0) labRoll(Math.min(labN, LAB_KEEP));
    // `&cxlv=<n>` — 모든 몬스터의 도감이 n 레벨에 닿은 채 (SCREEN_DESIGN §10 · ADR-0667) — 켜진 단계 · 켜진 추가옵션을 보는 길이다
    //   (도감 경험치는 이긴 라운드의 처치로만 쌓여 헤드리스가 못 닿는다) · 세이브하지 않는다 · 모르는 값이면 무시
    const cxlv = Math.min(Number(lq.get('cxlv')) || 0, D.codexLevels.length);
    if (G && cxlv > 0) {
        for (const id of Object.keys(D.monsters)) G.codexExp[id] = D.codexLevels[cxlv - 1];
        // 도감 구간은 도서관이 연다(ADR-0762) — `&cn=` 이 없으면 그 레벨의 구간을 여는 랭크까지 도서관을 둔다 · `&cn=library:1` 과 겹치면 막힌 구간(회색으로 찬 핍 · 자물쇠 줄)을 본다 · 표는 구간 수를 센다(ADR-1261)
        const need = SYS.game.needOf('codex_level', SYS.game.codexSegmentNo(cxlv) ?? 1);
        if (need && !lq.get('cn') && (G.buildings[need.id] ?? 0) < need.rank) G.buildings[need.id] = need.rank;
    }
    render();
    /* 플래시 — 클릭으로만 뜨고 제 시간에 다시 들어가 헤드리스가 못 닿는다 (SCREEN_DESIGN §2 · §10 · ADR-0692).
       `?flash=<i18n 키>` 는 `?dev=` · `?tab=` 에 겹쳐 쓴다 — 창 위에 서는지는 `?dev=tree&flash=sk.err.points`. `{name}` 에는 로스터 첫 영웅.
       **쉼표로 키를 여럿 주면 그 차례대로 쌓인다**(`?flash=tv.hired,ch.err.bagFull`).
       기본은 **튀어나온 자리에 멈춰 선다**(수명 타이머와 움직임을 걷는다 — 스크린샷용) · `&hold=0` 이면 제 시간에 다시 들어간다(덤프로 걷힘 확인) */
    const flashKeys = new URLSearchParams(location.search).get('flash');
    if (flashKeys) {
        for (const k of flashKeys.split(',')) flash(k, { name: G?.heroes[0] ? L(G.heroes[0].name) : '' });
        if (new URLSearchParams(location.search).get('hold') !== '0') {
            for (const n of $('#toast').children) { clearTimeout(toastTimers.get(n)); n.style.animation = 'none'; }
        }
    }
    /* 툴팁은 **hover 로만** 뜬다 — 헤드리스가 못 닿는 상태라 길을 따로 낸다 (SCREEN_DESIGN §10 · §6 툴팁 규격).
       `render()` **뒤에** 걸린다: 카드는 `bindTipNode` 가 붙인 `mouseenter` 가 만들고, 그 핸들러는 render 마다 새로 붙는다.
       기본은 **가방 첫 칸**(비교 두 장 — 이 툴팁의 가장 넓은 모양) · `&t=doll` 이면 페이퍼돌 무기 칸(한 장) ·
       `&t=skill` 이면 **액티브 카드의 스킬 설명창**(출처 · 태그 · 능력치 칩 — ADR-0118) ·
       `&t=potion` 이면 **편성 탭 물약 칸의 물약 카드**(위 setup 이 탭을 편성으로 돌린다 · ADR-0315) ·
       `&t=hero` 면 **편성 띠 첫 영웅의 유닛 툴팁**(ADR-0498) */
    if (dev === 'box' && new URLSearchParams(location.search).get('t') === 'box')
        document.querySelector('.inv-cell.box')?.onmouseenter?.(new MouseEvent('mouseenter', { clientX: 40, clientY: 40 }));
    if (dev === 'tip') {
        const q = new URLSearchParams(location.search);
        // `&i=n` — n번째 찬 칸(1부터). 가방에 무엇이 떨어질지는 시드가 정하므로 **무기 칸을 골라 잡는 유일한 길**이다
        const cell = { doll: '.pd-cell.filled', skill: '.sk-card', potion: '.pt-slot', hero: '.hs-card' }[q.get('t')] ?? '.inv-cell.filled';
        const list = document.querySelectorAll(`${cell}[data-tip]`);
        const node = list[Math.max(1, Number(q.get('i')) || 1) - 1];
        // 커서 자리는 왼쪽 위 — 카드 두 장(최대 640px)이 접힘 보정 없이 그대로 펴진다
        node?.onmouseenter?.(new MouseEvent('mouseenter', { clientX: 40, clientY: 40 }));
        // `&alt=1` — 올린 뒤 **Alt 를 누른 채** — 아이템 툴팁의 착용 델타도 누르는 동안만 선다(ADR-0658 · `?dev=play` 의 `&alt=1` 과 같다)
        if (q.get('alt') === '1') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt' }));
        // `&shift=1` — 올린 뒤 **Shift 를 누른 채** — 옵션 줄 끝의 굴림 범위(ADR-0617 · 줄 종류 · 단어마다 다른 범위 ADR-1041)
        if (q.get('shift') === '1') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
    }
    // `&cxtip=<skill_id>` — 도감 스킬 타일의 툴팁이 뜬 채 (§9-1 · §10 · ADR-0650) · 카드 옆에 붙는 툴팁이라 커서 자리는 상관없다
    //   숫자면 몬스터 idx — 도감 몬스터 카드의 툴팁(§9 · 2칸 줄을 보는 길 · ADR-0664)
    const cxtip = new URLSearchParams(location.search).get('cxtip');
    const cxSel = /^\d+$/.test(cxtip ?? '') ? `.mon-card[data-mid="${cxtip}"]` : `.ix-tile[data-skill="${CSS.escape(cxtip ?? '')}"]`;
    if (cxtip) document.querySelector(cxSel)?.onmouseenter?.(new MouseEvent('mouseenter', { clientX: 40, clientY: 40 }));
    startClocks();
}

/**
 * 부팅의 마지막 — **화면과 무관하게 도는 것들**. `boot()` 의 어느 출구로 나가든 반드시 걸려야 한다 [2026-09-21 · 부채 #51].
 * 특히 **앱 시계가 멈춤 문턱을 재는 유일한 자리다**(`expTick` → `closeFrozenRun` · ADR-0102) — 재생기는 문턱을 넘은 공백을
 *   **밀지 않을 뿐** 런을 끊지 않는다(끊는 판단은 앱 시계 한 곳). 그래서 이것을 건너뛴 경로에서는 절전에서 깨어난 원정이
 *   판정도 알림도 없이 그 자리에서 이어졌다 — `?dev=play` 가 꼬리 앞에서 `return` 하고 있었다
 */
function startClocks() {
    if (clocksOn) return;
    clocksOn = true;
    // 원정 시계 — 화면과 무관하게 앱이 든다 (ADR-0074). render() 가 걷는 것들과 달리 **끄지 않는다**
    setInterval(expTick, EXP_TICK_MS);
    // 누르고 있는 동안은 앱 시계가 그리지 않는다 — 끄는 카드가 DOM 에서 빠지지 않게 (ADR-0338).
    //   캡처 단계라 포인터 캡처가 걸린 노드(카드 드래그)의 손짓도 여기를 지난다 · 창을 떠나면(blur) 뗀 것으로 친다
    window.addEventListener('pointerdown', () => { pointerHeld = true; }, true);
    for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, () => { pointerHeld = false; }, true);
    // 브라우저 탭을 숨기고 돌아올 때 — 숨긴 탭의 시계는 앱 시계 하나다 (ADR-0102)
    document.addEventListener('visibilitychange', onVisibility);
    // 앱 시계 — 서버 시각을 받아 맞춘다(꺼진 시간은 서버 시각으로 잰다 · R645)
    clockSyncLoop();
    // 플레이 기록 — 켠 횟수를 세고 · 켤 때 · 닫힐 때 올린다 · 간격마다는 안 올린다 (SCREEN_DESIGN §2-1 · ADR-0633 · ADR-1377)
    trackSession();
    window.addEventListener('pagehide', event => {
        if (!event.persisted && state.screen === 'game') saveBeforeLeaving();
        trackPush();
    });
    trackPush();
    // 콜로세움 데모 — 켤 때 한 번 받아 둔다(남의 방어 편성 · 내 방어 기록 · SCREEN_DESIGN §1 「온라인 데모」)
    arenaPull(true);
    // 내 태그 — 받기가 규칙에 막혀도 설정 · 등록 판에 선다(계정 id 만 · ADR-1042) · 아이디 계정인가도 같이 듣는다(메뉴 셋째 버튼 ↔ 아이디 줄 · ADR-1263)
    if (TRACK_ON) CLOUD.accountOf().then(r => { if (!r.ok) return; if (!arenaNet.me) arenaNet.me = r.uid; acctLearn(r.id); });
}

boot().catch(e => {
    console.error(e);
    $('.main').innerHTML = `<div class="panel"><div class="down">${String(e)}</div></div>`;
});

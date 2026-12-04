/**
 * 앱 시계 — `game_logic` 에 넘기는 `now` 를 내는 **유일한** 곳 (INTERFACE §4 「앱 시계」 · 2026-12-04 · R644 · R645).
 *
 * **게임 시간 = 서버 시각** (R645 · 사용자 「시계를 바꿔 다시켜는데 하루치를 다받게 하면안되지」) — PC 시계(`Date.now`)는 믿지 않는다.
 *   켤 때 게임 파일을 준 서버의 응답 `Date` 머리(`fetchServerTime`)로 시각을 받아 맞춘다(`sync`). 꺼져 있던 시간은 이 시각으로 잰다 — PC 시계를 당겨 다시 켜도 꺼진 시간이 안 생긴다.
 *   **서버 시각을 못 받았으면 꺼진 시간은 0** — 세이브를 열 때(`resume`) 저장 시각에서 이어 간다. 받는 순간 그 시각까지 앞으로 민다(밀린 몫은 앱 시계가 꺼져 있던 시간으로 정산한다 — 미뤄질 뿐 사라지지 않는다).
 * 켜 둔 동안 흐른 시간은 **단조 시계**(`performance.now` — PC 시계를 바꿔도 안 움직인다)로 잰다 (R644 · 사용자 질문 창 「단조 시계로 (Melvor)」) —
 *   부를 때마다 PC 시계가 흐른 몫과 단조 시계가 흐른 몫을 견주어 `SLACK_MS` 안이면 같은 흐름(PC 시계 몫 · 절전 · 숨긴 탭도 둘이 같이 흐른다),
 *   넘게 어긋나면 켜 둔 채 PC 시계를 바꾼 것이라 **단조 시계 몫만** 넣는다.
 * 게임 시간은 판을 연 뒤로 뒤로 가지 않는다 — 저장 시각이 게임 시간보다 뒤면(그 판이 앞선 시계로 돌았다) 저장 시각에서 이어 간다.
 * 센 몫(`take`) — `skip` · `skipMs` = PC 시계를 안 믿은 횟수 · 몫(켜 둔 동안 단조 시계와 어긋남 · 서버 시각과 어긋남) · `back` · `backMs` = 저장 시각이 게임 시간보다 뒤였던 횟수 · 몫.
 *   저장할 때 `game.clockNote` 로 세이브 `clockLog` 에 더한다(app.js `save`).
 * (Melvor Idle 1 — 켜 둔 동안의 틱은 `performance.now` · 꺼진 시간은 PC 시계라 시계 조작이 통한다 · 2026-12-04 조사)
 */

// PC 시계와 단조 시계(또는 서버 시각)가 이만큼까지 어긋나도 같은 흐름으로 본다(ms) — 시계 동기화가 조금씩 고치는 몫 · `Date` 머리의 초 단위 ·
//   게임 수치가 아니라 기기 사정이라 CSV 가 아니다(app.js `FROZEN_GAP_MS` 선례)
export const SLACK_MS = 2000;
// 서버 시각 한 번 받기를 기다리는 시간(ms) — 저장소 사정이라 CSV 가 아니다
const FETCH_MS = 5000;

/** 시계 하나 — 두 시계를 읽는 함수를 받는다(단정이 가짜 시계로 부른다) · `{now, sync, resume, take, trusted}` */
export function makeClock(readWall = () => Date.now(), readMono = () => performance.now()) {
    let wall = readWall();
    let mono = readMono();
    let at = wall;
    let synced = false;
    const seen = { back: 0, backMs: 0, skip: 0, skipMs: 0 };
    const skipped = off => { seen.skip += 1; seen.skipMs += Math.round(off); };

    /** 게임 시간(정수 ms — `Date.now` 와 같은 모양 · 단조 시계의 소수 몫은 안에 남긴다) */
    function now() {
        const w = readWall(), m = readMono();
        const dw = w - wall, dm = Math.max(0, m - mono);
        wall = w; mono = m;
        const off = Math.abs(dw - dm);
        if (off > SLACK_MS) { skipped(off); at += dm; }
        else at += Math.max(0, dw);
        return Math.floor(at);
    }

    /**
     * 서버 시각을 받았다 — `serverMs` = 단조 시각 `monoAt` 때의 서버 시각. 그때부터 흐른 단조 몫을 더해 게임 시간을 맞춘다.
     * `rewind` = 아직 판을 안 열었다(뒤로도 맞춘다) · 아니면 앞으로만 민다 · PC 시계가 서버 시각과 `SLACK_MS` 넘게 어긋났으면 센다 ·
     * 반환 `{jump}` = 게임 시간을 민 몫(ms · 음수면 뒤로)
     */
    function sync(serverMs, monoAt, rewind = false) {
        if (!Number.isFinite(serverMs) || !Number.isFinite(monoAt)) return { jump: 0 };
        now();
        const target = serverMs + Math.max(0, mono - monoAt);
        const off = Math.abs(wall - target);
        if (off > SLACK_MS) skipped(off);
        const was = at;
        at = rewind ? target : Math.max(at, target);
        synced = true;
        return { jump: Math.floor(at) - Math.floor(was) };
    }

    /**
     * 세이브를 연다 — 반환 = 이어 갈 게임 시간. 서버 시각을 받았으면 지금(서버 시각) · 못 받았으면 **저장 시각**(꺼진 시간 0 — 받는 순간 앞으로 민다).
     * 어느 쪽이든 저장 시각보다 앞이 아니다 — 저장 시각이 게임 시간보다 `SLACK_MS` 넘게 뒤였으면 센다(`back`)
     */
    function resume(savedAt) {
        const t = now();
        if (!Number.isFinite(savedAt)) return t;
        if (savedAt - t > SLACK_MS) { seen.back += 1; seen.backMs += Math.round(savedAt - t); }
        at = synced ? Math.max(at, savedAt) : savedAt;
        return Math.floor(at);
    }

    /** 지난 `take` 뒤로 센 몫 `{back, backMs, skip, skipMs}` — 넘기고 비운다 */
    function take() {
        const out = { ...seen };
        seen.back = 0; seen.backMs = 0; seen.skip = 0; seen.skipMs = 0;
        return out;
    }

    return { now, sync, resume, take, trusted: () => synced };
}

/**
 * 서버 시각 한 번 — 이 페이지를 준 서버에 `HEAD`(캐시 안 쓰게 주소에 일회 값)를 보내 응답의 `Date` 머리(+ `Age`)를 읽는다.
 * 같은 출처라 머리를 읽을 수 있다(itch.io · Pages · 로컬 서버). 반환 `{serverMs, monoAt}`(요청 왕복의 가운데 시각) · 못 받으면 null — 던지지 않는다
 */
export async function fetchServerTime(timeoutMs = FETCH_MS) {
    if (typeof fetch !== 'function' || typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return null;
    const url = new URL(location.href);
    url.hash = '';
    url.searchParams.set('clock', Math.random().toString(36).slice(2));
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
        const m0 = performance.now();
        const res = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: ctl.signal });
        const m1 = performance.now();
        const d = Date.parse(res.headers.get('Date') ?? '');
        if (!Number.isFinite(d)) return null;
        const age = Math.max(0, Number(res.headers.get('Age')) || 0);
        // `Date` 는 초 단위로 잘린다 — 가운데(+0.5초)로 친다
        return { serverMs: d + 500 + age * 1000, monoAt: (m0 + m1) / 2 };
    } catch { return null; }
    finally { clearTimeout(timer); }
}

/** 게임이 쓰는 시계 — 이 모듈을 불러온 순간 PC 시계에서 시작하고(`sync` 전 · 믿지 않는다) 서버 시각을 받으면 맞춘다 */
const app = makeClock();
export const now = app.now;
export const resume = app.resume;
export const take = app.take;
export const trusted = app.trusted;
export const sync = app.sync;

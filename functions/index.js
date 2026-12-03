/**
 * 결투장 · 콜로세움 판정 서버 함수 (2026-12-01 · R625 · INTERFACE §4 「플레이 기록」 · arena_design §9 · ADR-1499)
 *
 * **게임 계산을 다시 짜지 않는다** — `scripts/build_server.py` 가 `game/<판>/src/` 에 게임 파일(game_logic · data · 조립층 ui)을 그대로 복사하고,
 *   여기서는 화면과 같은 조립(`ui/data.js` → `buildSystems`)으로 판마다 시스템을 세운다.
 * **판 = CSV 지문**(`D.fingerprint`) — 게임이 보낸 지문과 같은 판으로 판정한다 · 맞는 판이 없으면 `version` 으로 거절한다
 *   (옛 규칙으로 판정하고 새 규칙으로 재생하는 어긋남을 막는다 · 정식판과 itch 데모가 각자 제 데이터로 판정받는다).
 * 함수 넷 — `arenaDefend`(방어 편성 검사 · 올리기) · `arenaOffer`(상대 후보 고르기 · R639) · `arenaFight`(판정 · 레이팅 · 방어 기록) · `arenaFriendly`(친선전 기록).
 * 문서는 이 함수만 쓴다 — 브라우저 직접 쓰기는 보안 규칙(`firestore.rules`)이 막는다.
 * 문지기(R630) — 모두 먼저 차단 목록(`bans/{uid}` → `banned`)과 계정마다 요청 제한(`gates/{uid}` → `rate`)을 지난다 ·
 *   관리자가 콘솔에서 `bans/{uid}` 를 만들면 `arenaBanned` 가 그 계정의 방어 편성 둘 · 레이팅을 지운다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { webcrypto } from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.join(HERE, 'game');
/** 정식판 묶음 — 지역 · 태그 식은 이 판의 `ui/` 에서 읽는다(게임과 한 곳) */
const LIVE = 'live';

/* 화면 모듈이 불러올 때 닿는 브라우저 전역에 가짜를 넣는다 — 게임 계산은 이것을 안 쓴다.
   주소는 개발 주소가 아니다(`env.js:DEV_HOST` 거짓 — 배포판과 같은 조립 · 관리자 스위치 꺼짐) */
{
    const store = {};
    globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const fakeEl = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {}, querySelector: () => null });
    globalThis.document = { documentElement: fakeEl(), head: fakeEl(), body: fakeEl(), createElement: fakeEl, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.location = { search: '', href: 'https://server.invalid/', hash: '', hostname: 'server.invalid' };
    globalThis.window = globalThis;
    // `loadData(base)` 가 `${base}${파일}.csv` 를 부른다 — base 는 파일 경로다
    globalThis.fetch = async url => {
        try { const text = fs.readFileSync(String(url), 'utf8'); return { ok: true, status: 200, text: async () => text }; }
        catch { return { ok: false, status: 404, text: async () => '' }; }
    };
}

if (!fs.existsSync(path.join(GAME, LIVE, 'src', 'ui', 'data.js'))) throw new Error('functions: game/ 이 없다 — 먼저 python scripts/build_server.py');
const fileUrl = (...parts) => pathToFileURL(path.join(...parts)).href;
/* 지역은 게임과 같은 설정 파일에서 — 글로 읽는다(Firebase 도구가 이 파일을 require() 로 불러 최상위 await 를 못 쓴다) */
const FUNCTIONS_REGION = (() => {
    const m = fs.readFileSync(path.join(GAME, LIVE, 'src', 'ui', 'firebase_config.js'), 'utf8').match(/export const FUNCTIONS_REGION = '([a-z0-9-]+)'/);
    if (!m) throw new Error('functions: firebase_config.js 에 FUNCTIONS_REGION 이 없다');
    return m[1];
})();
/** 태그 식 — 게임의 `ui/cloud.js:tagOf` 그대로(처음 부를 때 판 묶음과 같이 불러온다) */
let tagOf = null;

// 데모 규모 — 인스턴스 상한이 요청 폭탄의 요금도 묶는다(예산 알림과 함께 · arena_design 「남은 것」 요청 제한은 따로)
setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 10, memory: '512MiB', timeoutSeconds: 60 });
initializeApp();
const db = getFirestore();

/** 판 묶음 — 처음 부를 때 한 번 세운다 `[{name, fp, SYS, B}]` (정식판이 맨 앞) */
let sets = null;
function loadSets() {
    sets ??= (async () => {
        tagOf ??= (await import(fileUrl(GAME, LIVE, 'src', 'ui', 'cloud.js'))).tagOf;
        const names = fs.readdirSync(GAME).filter(n => fs.existsSync(path.join(GAME, n, 'src', 'ui', 'data.js')))
            .sort((a, b) => (a === LIVE ? -1 : b === LIVE ? 1 : a.localeCompare(b)));
        const out = [];
        for (const name of names) {
            const src = path.join(GAME, name, 'src');
            const data = await import(fileUrl(src, 'ui', 'data.js'));
            await data.loadData(path.join(src, 'data') + path.sep);
            const { makeRng } = await import(fileUrl(src, 'game_logic', 'rng.js'));
            out.push({ name, fp: data.D.fingerprint, SYS: data.buildSystems(data.D), B: data.D.balance, makeRng });
        }
        return out;
    })().catch(e => { sets = null; throw e; });
    return sets;
}

const MODES = {
    arena: { teams: 'arenaTeams', log: 'arenaLog', key: 'arena' },
    tag: { teams: 'tagTeams', log: 'tagLog', key: 'tag' },
};
/** 공격자의 결과 → 방어자 쪽 결과 (`app.js:ARENA_DEF_RESULT` 와 같다) */
const DEF_RESULT = { win: 'loss', draw: 'draw', loss: 'win' };
/** 이름 · 팀 글 상한 — 저장소 · 서버 보호 값이라 CSV 가 아니다(ADR-0112 선례).
 *  팀 글 = 결투장 팀 코드(또는 공격 묶음 `{team, codex}` 의 JSON) · 콜로세움 묶음(팀 코드 셋). 결투장 팀 코드 실측 ≈ 12.5KB(12-02 · 최상위 AI 팀) — 넉넉히 다섯 배 ·
 *  콜로세움은 셋 + 여유 (R631 — ~~200000 하나~~ · 공격 묶음은 크기를 안 봐서 검사가 줄 수의 제곱으로 느려졌다) */
const NICK_MAX = 16;
const TEAM_MAX = { arena: 60000, tag: 200000 };
/** 같은 상대와 다시 싸워도 레이팅이 안 움직이는 시간 — 레이팅 농사(같은 상대 되풀이 · 번갈아 져 주기)를 묶는다 · ⚠임시 (R631) */
const REPEAT_MS = 24 * 3600 * 1000;
/** 요청 제한 — 계정마다 · 갈래마다(결투 = 레이팅 결투 + 친선전 기록 · 방어 = 올리기 + 지우기) 창 안에서 받는 횟수.
 *  게임 규칙이 아니라 서버 보호 값이라 CSV 가 아니다(위 상한과 같은 결 · ADR-0112 선례) · ⚠임시 (R630) */
const GATES = {
    fight: [{ ms: 60 * 1000, max: 10 }, { ms: 24 * 3600 * 1000, max: 500 }],
    defend: [{ ms: 60 * 1000, max: 10 }, { ms: 24 * 3600 * 1000, max: 300 }],
    offer: [{ ms: 60 * 1000, max: 10 }, { ms: 24 * 3600 * 1000, max: 300 }],
};
/** 후보 — 내 레이팅 아래 · 위로 한 번에 읽는 방어 편성 수(R639 · 옛 게임 받기 30장과 같은 읽기) · 정렬 키 `mk` = 레이팅 × `MK_SPAN` + 무작위 —
 *  같은 레이팅끼리 무작위 순서로 서서, 같은 레이팅이 몰린 구간(시작 레이팅)에서도 읽는 창이 매번 다르다 · 저장소 사정이라 CSV 가 아니다(위와 같은 결) */
const OFFER_READ = 15;
const MK_SPAN = 1000000;
const mkOf = rating => rating * MK_SPAN + webcrypto.getRandomValues(new Uint32Array(1))[0] % MK_SPAN;

const need = (cond, code, msg) => { if (!cond) throw new HttpsError(code, msg); };
const uidOf = req => { need(req.auth?.uid, 'unauthenticated', 'signIn'); return req.auth.uid; };
const modeOf = m => { need(Object.hasOwn(MODES, m), 'invalid-argument', 'mode'); return MODES[m]; };

/**
 * 문지기 — 차단 목록에 있으면 `permission-denied` · `banned` · 갈래의 창마다 상한에 닿았으면 `resource-exhausted` · `rate`.
 * 지나가면 그 갈래의 창마다 한 번을 센다(트랜잭션 — 동시에 몰아 보내도 상한을 못 넘는다) · 창은 그 창의 첫 요청에서 시작한다.
 * 판정 계산보다 먼저 돈다 — 거절된 요청은 읽기 둘만 쓴다
 */
async function admit(uid, kind) {
    const banRef = db.collection('bans').doc(uid), gateRef = db.collection('gates').doc(uid);
    await db.runTransaction(async tx => {
        const [ban, gate] = await tx.getAll(banRef, gateRef);
        need(!ban.exists, 'permission-denied', 'banned');
        const t = Date.now(), cur = gate.data()?.[kind] ?? [];
        const next = GATES[kind].map((g, i) => {
            const w = cur[i] && t - cur[i].t < g.ms ? cur[i] : { t, n: 0 };
            need(w.n < g.max, 'resource-exhausted', 'rate');
            return { t: w.t, n: w.n + 1 };
        });
        tx.set(gateRef, { [kind]: next }, { merge: true });
    });
}
async function setOf(fp) {
    const all = await loadSets();
    const s = all.find(x => x.fp === fp);
    need(s, 'failed-precondition', 'version');
    return s;
}
const ratingOf = (stats, B) => (Number.isFinite(stats?.rating) ? stats.rating : B.arena_elo_start);

/**
 * 방어 편성 올리기 · 지우기 — `{mode, drop: true}` 이면 지운다 · 아니면 `{mode, nick, team, fp}`(team = 팀 코드 JSON 문자열)를
 * 그 판의 검사기(결투장 `arena.validateTeam` · 콜로세움 `game.importTag`)에 통과시켜 `{nick, rating, tag, team, at, mk}` 로 쓴다 · 레이팅은 서버 값 · `mk` = 후보 정렬 키(R639)
 */
export const arenaDefend = onCall(async req => {
    const uid = uidOf(req), d = req.data ?? {}, M = modeOf(d.mode);
    await admit(uid, 'defend');
    const ref = db.collection(M.teams).doc(uid);
    if (d.drop === true) { await ref.delete(); return { ok: true }; }
    const S = await setOf(d.fp);
    need(typeof d.nick === 'string' && d.nick.trim().length <= NICK_MAX && !d.nick.includes('#'), 'invalid-argument', 'nick');
    need(typeof d.team === 'string' && d.team.length <= TEAM_MAX[d.mode], 'invalid-argument', 'team');
    let payload = null;
    try { payload = JSON.parse(d.team); } catch { /* 아래에서 거절 */ }
    const ok = d.mode === 'tag' ? !!S.SYS.game.importTag(payload) : !!payload && S.SYS.arena.validateTeam(payload).length === 0;
    need(ok, 'invalid-argument', 'team');
    const stats = (await db.collection('ratings').doc(uid).get()).data()?.[M.key] ?? null;
    const rating = ratingOf(stats, S.B);
    await ref.set({ nick: d.nick.trim(), rating, tag: tagOf(uid), team: d.team, at: FieldValue.serverTimestamp(), mk: mkOf(rating) });
    return { ok: true, stats };
});

/**
 * 상대 후보 (R639 · arena_design §9 · §10) — `{mode, fp}` → 내 레이팅(`ratings` · 없으면 시작값)을 가운데로 방어 편성을 정렬 키 `mk` 순으로
 * 아래 · 위 `OFFER_READ` 장씩 읽어(내 것 빼고 · 정렬 키 없는 옛 문서는 안 읽힌다) 결투장 = `arena.pickRated`(서버 난수 시드) · 콜로세움 = `arena.pickNearest` 로 고르고
 * 고른 id 를 `offers/{uid}` 의 그 갈래에 적는다 → `{teams: [{id, nick, rating, team}]}`. 결투(`arenaFight`)는 이 목록 안의 상대만 받는다 —
 * 최근 순 목록을 계정 여럿으로 채우거나 게임을 고쳐 아무 상대나 골라 치지 못하게(보안 점검 9)
 */
export const arenaOffer = onCall(async req => {
    const uid = uidOf(req), d = req.data ?? {}, M = modeOf(d.mode);
    await admit(uid, 'offer');
    const S = await setOf(d.fp);
    const rating = ratingOf((await db.collection('ratings').doc(uid).get()).data()?.[M.key], S.B);
    const pivot = mkOf(rating), teams = db.collection(M.teams);
    const [below, above] = await Promise.all([
        teams.orderBy('mk', 'desc').startAt(pivot).limit(OFFER_READ).get(),
        teams.orderBy('mk').startAfter(pivot).limit(OFFER_READ).get(),
    ]);
    const ghosts = [...below.docs, ...above.docs].filter(x => x.id !== uid).map(x => ({ id: x.id, ...x.data() }))
        .filter(g => typeof g.team === 'string');
    const picked = d.mode === 'tag' ? S.SYS.arena.pickNearest(rating, ghosts)
        : S.SYS.arena.pickRated(rating, S.makeRng(webcrypto.getRandomValues(new Uint32Array(1))[0]), ghosts);
    await db.collection('offers').doc(uid).set({ [M.key]: picked.map(g => g.id) }, { merge: true });
    return { teams: picked.map(g => ({ id: g.id, nick: typeof g.nick === 'string' ? g.nick : '', rating: g.rating, team: g.team })) };
});

/**
 * 레이팅 결투 — `{mode, target, mine, fp}`(mine = 결투장 `game.arenaPayload` · 콜로세움 `game.tagExport(공격 순서)`).
 * **상대는 마지막으로 받은 후보(`offers/{uid}` 의 그 갈래) 안이어야 한다** — 아니면 `offer` 로 거절(R639 · 게임은 후보를 다시 받는다).
 * 상대 방어 편성을 읽어 **판마다 새 시드**(서버 난수 uint32)로 판정 → 내 레이팅(트랜잭션 · 상대 레이팅 = 상대 문서의 서버 값) · 상대 기록함 한 줄 →
 * `{seed, outcome, rating: {before, after, delta}, stats, theirs, repeat}` — 게임은 같은 판정 함수를 `seed` · `theirs` 로 돌려 관전한다.
 * **같은 상대는 24시간에 한 번만 레이팅이 움직인다**(R631 · `REPEAT_MS`) — 그 안의 다시 싸움은 판정 · 관전 · 상대 기록함은 그대로 · 레이팅 · 전적은 그대로(`repeat: true` · `delta` 0) ·
 *   레이팅을 움직인 상대와 시각은 `ratings/{uid}.seen.<갈래>` 에 적고 지난 것은 걷는다. 공격 묶음이 `TEAM_MAX` 를 넘으면 판정 전에 거절한다
 */
export const arenaFight = onCall(async req => {
    const uid = uidOf(req), d = req.data ?? {}, M = modeOf(d.mode);
    await admit(uid, 'fight');
    let size = Infinity;
    try { size = JSON.stringify(d.mine ?? null).length; } catch { /* 아래에서 거절 */ }
    need(size <= TEAM_MAX[d.mode], 'invalid-argument', 'mine');
    const S = await setOf(d.fp);
    need(typeof d.target === 'string' && d.target && d.target !== uid, 'invalid-argument', 'target');
    const teams = db.collection(M.teams);
    const [theirsDoc, mineDoc, offerDoc] = await Promise.all([teams.doc(d.target).get(), teams.doc(uid).get(), db.collection('offers').doc(uid).get()]);
    const offered = offerDoc.data()?.[M.key];
    need(Array.isArray(offered) && offered.includes(d.target), 'failed-precondition', 'offer');
    need(theirsDoc.exists, 'not-found', 'target');
    const t = theirsDoc.data();
    let theirs = null;
    try { theirs = JSON.parse(t.team); } catch { /* 아래 판정이 거절한다 */ }
    const seed = webcrypto.getRandomValues(new Uint32Array(1))[0];
    const judged = d.mode === 'tag' ? S.SYS.game.tagJudge(d.mine, theirs, seed) : S.SYS.game.arenaJudge(d.mine, theirs, seed);
    if (!judged.ok) throw new HttpsError(judged.err === 'theirs' ? 'failed-precondition' : 'invalid-argument', judged.err);
    const opp = ratingOf(t, S.B);
    const nick = typeof mineDoc.data()?.nick === 'string' ? mineDoc.data().nick : '';
    const ratingRef = db.collection('ratings').doc(uid);
    const hitRef = db.collection(M.log).doc(d.target).collection('hits').doc();
    const r = await db.runTransaction(async tx => {
        const doc = (await tx.get(ratingRef)).data() ?? {};
        const cur = doc[M.key] ?? null, now = Date.now();
        // 24시간 안에 레이팅을 움직인 상대 — 지난 것은 걷는다(문서가 자라지 않게 · 하루 상한이 개수를 묶는다)
        const seen = Object.fromEntries(Object.entries(doc.seen?.[M.key] ?? {}).filter(([, at]) => Number.isFinite(at) && now - at < REPEAT_MS));
        const repeat = Object.hasOwn(seen, d.target);
        const rated = S.SYS.game.ratingAfter(cur, opp, judged.outcome);
        const after = repeat ? { stats: cur, before: rated.before, after: rated.before, delta: 0 } : rated;
        if (!repeat) seen[d.target] = now;
        // `mergeFields` — 고친 칸만 통째로 바꾼다(`merge` 는 지도 안을 합쳐 걷은 상대가 안 지워진다)
        const fields = repeat ? [`seen.${M.key}`] : [M.key, `seen.${M.key}`];
        tx.set(ratingRef, { ...(repeat ? {} : { [M.key]: after.stats }), seen: { [M.key]: seen } }, { mergeFields: fields });
        tx.create(hitRef, { by: uid, nick, rating: after.before, result: DEF_RESULT[judged.outcome], at: FieldValue.serverTimestamp() });
        return { ...after, repeat };
    });
    // 내 방어 편성 문서의 레이팅 · 정렬 키를 맞춘다 — 남의 후보 자리가 이 값을 본다 · 판정 · 레이팅은 이미 적혔다
    if (mineDoc.exists && !r.repeat) await teams.doc(uid).update({ rating: r.after, mk: mkOf(r.after) }).catch(() => {});
    return { seed, outcome: judged.outcome, rating: { before: r.before, after: r.after, delta: r.delta }, stats: r.stats, theirs: t.team, repeat: r.repeat };
});

/** 친선전 기록 — `{target, result}`(result = 공격자 쪽 · 게임이 싸워 알린다) → 상대 결투장 기록함에 `friendly: true` 한 줄 · 레이팅 무관 ·
 *  **공격자마다 한 줄을 덮어쓴다**(`f_<uid>` · R631 — ~~줄마다 새 문서~~ · 친선전을 몰아 넣어 레이팅 기록을 밀어내지 못하게) */
export const arenaFriendly = onCall(async req => {
    const uid = uidOf(req), d = req.data ?? {};
    await admit(uid, 'fight');
    need(typeof d.target === 'string' && d.target && d.target !== uid, 'invalid-argument', 'target');
    need(Object.hasOwn(DEF_RESULT, d.result), 'invalid-argument', 'result');
    const teams = db.collection(MODES.arena.teams);
    const [mine, theirs, rated, all] = await Promise.all([teams.doc(uid).get(), teams.doc(d.target).get(), db.collection('ratings').doc(uid).get(), loadSets()]);
    need(theirs.exists, 'not-found', 'target');
    await db.collection(MODES.arena.log).doc(d.target).collection('hits').doc(`f_${uid}`).set({
        by: uid, nick: typeof mine.data()?.nick === 'string' ? mine.data().nick : '', rating: ratingOf(rated.data()?.arena, all[0].B),
        result: DEF_RESULT[d.result], friendly: true, at: FieldValue.serverTimestamp(),
    });
    return { ok: true };
});

/**
 * 차단 — 관리자가 콘솔에서 `bans/{uid}`(필드 자유 · 예 `why`)를 만들면 그 계정의 방어 편성 둘 · 레이팅 문서를 지운다(남의 후보 자리에서 빠진다) ·
 * 이후 요청은 문지기가 `banned` 로 거절한다 · 풀기 = `bans/{uid}` 를 지운다(레이팅은 시작값부터) (R630)
 */
export const arenaBanned = onDocumentCreated('bans/{uid}', async ev => {
    const uid = ev.params.uid;
    await Promise.all(['arenaTeams', 'tagTeams', 'ratings'].map(c => db.collection(c).doc(uid).delete()));
});

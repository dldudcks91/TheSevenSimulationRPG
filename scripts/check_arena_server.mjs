/**
 * 결투 서버 함수 검사 — Firebase 에뮬레이터에 붙어 함수 셋 · 보안 규칙을 실제로 부른다 (R625 · src/dev/README 「서버 함수」).
 *
 *   python scripts/build_server.py [--src <폴더>/src]    → functions/game/ · _firebase/firestore.rules
 *   firebase emulators:start --only auth,firestore,functions   (Node 24 · Java 21)
 *   node scripts/check_arena_server.mjs                   (Node 22 이상 — fetch)
 *
 * 팀은 서버가 실은 정식판(`functions/game/live/src`)의 시스템으로 짓는다 — 서버와 같은 판이라 지문도 같다.
 * 실패하면 사유를 찍고 1 로 끝난다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'functions', 'game', 'live', 'src');
const PROJECT = 'thesevensimulationrpg-922aa';
const HOST = { auth: 'http://127.0.0.1:9099', fn: 'http://127.0.0.1:5001', db: 'http://127.0.0.1:8085' };

/* 서버와 같은 가짜 브라우저 전역 — 게임 계산은 안 쓴다 */
{
    const store = {};
    globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const el = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {}, querySelector: () => null });
    globalThis.document = { documentElement: el(), head: el(), body: el(), createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.location = { search: '', href: 'https://server.invalid/', hash: '', hostname: 'server.invalid' };
    globalThis.window = globalThis;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
        if (/^https?:/.test(String(url))) return realFetch(url, init);
        try { const t = fs.readFileSync(String(url), 'utf8'); return { ok: true, status: 200, text: async () => t }; }
        catch { return { ok: false, status: 404, text: async () => '' }; }
    };
}
const imp = rel => import(pathToFileURL(path.join(SRC, rel)).href);
const data = await imp('ui/data.js');
const { makeRng } = await imp('game_logic/rng.js');
const { FUNCTIONS_REGION } = await imp('ui/firebase_config.js');
await data.loadData(path.join(SRC, 'data') + path.sep);
const SYS = data.buildSystems(data.D), B = data.D.balance, FP = data.D.fingerprint;

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) failed++; };

async function signUp() {
    const r = await fetch(`${HOST.auth}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
    const j = await r.json();
    return { uid: j.localId, token: j.idToken };
}
async function call(name, user, payload) {
    const headers = { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${user.token}` } : {}) };
    const r = await fetch(`${HOST.fn}/${PROJECT}/${FUNCTIONS_REGION}/${name}`, { method: 'POST', headers, body: JSON.stringify({ data: payload }) });
    const j = await r.json();
    return j.error ? { error: j.error.status, message: j.error.message } : j.result;
}
const docUrl = p => `${HOST.db}/v1/projects/${PROJECT}/databases/(default)/documents/${p}`;
async function dbGet(p, user) {
    const r = await fetch(docUrl(p), { headers: user ? { Authorization: `Bearer ${user.token}` } : {} });
    return { status: r.status, body: await r.json().catch(() => null) };
}
async function dbWrite(p, user, fields) {
    const r = await fetch(docUrl(p), { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify({ fields }) });
    return r.status;
}
const num = v => Number(v?.integerValue ?? v?.doubleValue);

const parts = team => ({
    heroes: team.map(p => p.hero),
    items: Object.fromEntries(team.flatMap(p => p.gear.map(it => [it.uid, it]))),
    ranks: Object.fromEntries(team.map(p => [p.uid, p.rank])),
});
const codeOf = seed => JSON.parse(JSON.stringify(SYS.arena.exportTeam(...Object.values(parts(SYS.arena.rollTierOpponent(SYS.arena.tiers.at(-1).id, makeRng(seed)))))));
const tagOf = (seed, pre) => ({ v: 1, codex: {}, parties: [1, 2, 3].map(no => ({ no, ids: [1, 2, 3].map(i => `${pre}${no}${i}`), code: codeOf(seed * 10 + no) })) });

const [A, Bu, C] = [await signUp(), await signUp(), await signUp()];
ok(A.uid && Bu.uid && C.uid, '익명 계정 셋');
const codeA = codeOf(11), codeB = codeOf(12);

// 방어 편성
let r = await call('arenaDefend', A, { mode: 'arena', nick: 'Alpha', team: JSON.stringify(codeA), fp: FP });
ok(r?.ok === true && r.stats === null, `A 등록 — 서버 레이팅 문서 없음 ${JSON.stringify(r)}`);
r = await call('arenaDefend', Bu, { mode: 'arena', nick: 'Beta', team: JSON.stringify(codeB), fp: FP });
ok(r?.ok === true, 'B 등록');
const bDoc = await dbGet(`arenaTeams/${Bu.uid}`, A);
ok(bDoc.status === 200 && num(bDoc.body.fields.rating) === B.arena_elo_start && num(bDoc.body.fields.tag) >= 0, `B 방어 편성 = 시작 레이팅 ${bDoc.status}`);
r = await call('arenaDefend', C, { mode: 'arena', nick: 'Gamma', team: JSON.stringify({ ...codeA, v: 999 }), fp: FP });
ok(r?.error === 'INVALID_ARGUMENT', `검사에 걸리는 팀 거절 ${JSON.stringify(r)}`);
r = await call('arenaDefend', C, { mode: 'arena', nick: 'Gamma', team: JSON.stringify(codeA), fp: 'deadbeef' });
ok(r?.error === 'FAILED_PRECONDITION' && r.message === 'version', `지문이 다르면 version ${JSON.stringify(r)}`);
r = await call('arenaDefend', null, { mode: 'arena', nick: 'X', team: JSON.stringify(codeA), fp: FP });
ok(r?.error === 'UNAUTHENTICATED', '로그인 없이 거절');
const mkOk = (doc, rating) => Math.floor(num(doc.body?.fields?.mk) / 1000000) === rating;
ok(mkOk(bDoc, B.arena_elo_start), 'B 방어 편성에 정렬 키 — 레이팅 × 1000000 + 무작위 (R639)');

// 상대 후보 — 결투는 서버가 준 후보 안의 상대만 (R639)
const mine = { team: codeA, codex: {} };
r = await call('arenaFight', A, { mode: 'arena', target: Bu.uid, mine, fp: FP });
ok(r?.error === 'FAILED_PRECONDITION' && r.message === 'offer', `후보를 받기 전 결투 거절 ${JSON.stringify(r)}`);
r = await call('arenaOffer', A, { mode: 'arena', fp: FP });
ok(Array.isArray(r?.teams) && r.teams.some(x => x.id === Bu.uid && x.nick === 'Beta' && typeof x.team === 'string') && !r.teams.some(x => x.id === A.uid), `후보 = B(팀 글째) · 내 팀은 빠진다 ${JSON.stringify(r?.teams?.map(x => x.id))}`);
r = await call('arenaOffer', A, { mode: 'arena', fp: 'deadbeef' });
ok(r?.message === 'version', '후보도 지문이 다르면 version');
ok((await dbGet(`offers/${A.uid}`, A)).status === 403 && await dbWrite(`offers/${A.uid}`, A, { arena: { arrayValue: { values: [{ stringValue: 'x' }] } } }) === 403, '후보 문서는 본인도 못 읽고 못 쓴다');

// 레이팅 결투
r = await call('arenaFight', A, { mode: 'arena', target: Bu.uid, mine, fp: FP });
ok(Number.isInteger(r?.seed) && ['win', 'draw', 'loss'].includes(r.outcome) && r.rating?.before === B.arena_elo_start, `판정 ${JSON.stringify({ seed: r?.seed, outcome: r?.outcome, rating: r?.rating })}`);
const replay = SYS.game.arenaJudge(mine, JSON.parse(r.theirs), r.seed);
ok(replay.ok && replay.outcome === r.outcome, `받은 시드로 다시 돈 판 = 서버 판정 (${replay.outcome})`);
const want = SYS.game.ratingAfter(null, B.arena_elo_start, r.outcome);
ok(r.rating.after === want.after && r.stats?.[r.outcome] === 1, `레이팅 ${r.rating.after} = ratingAfter ${want.after}`);
const ra = await dbGet(`ratings/${A.uid}`, A);
ok(ra.status === 200 && num(ra.body.fields.arena.mapValue.fields.rating) === r.rating.after, 'ratings 문서 = 판정 뒤 레이팅');
const aDoc = await dbGet(`arenaTeams/${A.uid}`, Bu);
ok(num(aDoc.body.fields.rating) === r.rating.after && mkOk(aDoc, r.rating.after), '내 방어 편성 문서의 레이팅 · 정렬 키도 맞췄다');
const hits = await dbGet(`arenaLog/${Bu.uid}/hits`, Bu);
const hit = hits.body?.documents?.[0]?.fields;
ok(hits.status === 200 && hits.body.documents.length === 1 && hit.by.stringValue === A.uid && hit.nick.stringValue === 'Alpha' && hit.result.stringValue === { win: 'loss', draw: 'draw', loss: 'win' }[r.outcome], '상대 기록함 한 줄(방어자 쪽 결과)');
r = await call('arenaFight', A, { mode: 'arena', target: A.uid, mine, fp: FP });
ok(r?.error === 'INVALID_ARGUMENT', '나를 공격 거절');
r = await call('arenaFight', A, { mode: 'arena', target: Bu.uid, mine: { team: { ...codeA, v: 999 }, codex: {} }, fp: FP });
ok(r?.error === 'INVALID_ARGUMENT' && r.message === 'mine', `검사에 걸리는 내 팀 거절 ${JSON.stringify(r)}`);
r = await call('arenaFight', A, { mode: 'arena', target: Bu.uid, mine, fp: 'deadbeef' });
ok(r?.message === 'version', '판정도 지문이 다르면 version');
// 같은 상대 24시간 — 판정 · 기록함은 그대로 · 레이팅 · 전적은 안 움직인다 (R631)
const before2 = await dbGet(`ratings/${A.uid}`, A);
r = await call('arenaFight', A, { mode: 'arena', target: Bu.uid, mine, fp: FP });
const after2 = await dbGet(`ratings/${A.uid}`, A);
ok(r?.repeat === true && r.rating?.delta === 0 && Number.isInteger(r.seed), `같은 상대 다시 — repeat · delta 0 ${JSON.stringify(r?.rating)}`);
ok(JSON.stringify(before2.body.fields.arena) === JSON.stringify(after2.body.fields.arena), '같은 상대 다시 — ratings 의 결투장 칸 그대로');
ok(after2.body.fields.seen?.mapValue?.fields?.arena?.mapValue?.fields?.[Bu.uid] !== undefined, '레이팅을 움직인 상대가 seen 에 적혔다');
ok((await dbGet(`arenaLog/${Bu.uid}/hits`, Bu)).body?.documents?.length === 2, '같은 상대 다시 — 상대 기록함엔 한 줄 더');
// 공격 묶음 크기 — 판정 전에 거절 (R631)
r = await call('arenaFight', C, { mode: 'arena', target: Bu.uid, mine: { ...mine, pad: 'x'.repeat(70000) }, fp: FP });
ok(r?.error === 'INVALID_ARGUMENT' && r.message === 'mine', `큰 공격 묶음 거절 ${JSON.stringify(r)}`);

// 친선전 기록
r = await call('arenaFriendly', A, { target: Bu.uid, result: 'win' });
ok(r?.ok === true, '친선전 기록');
const hits2 = await dbGet(`arenaLog/${Bu.uid}/hits`, Bu);
ok(hits2.body.documents.some(d => d.fields.friendly?.booleanValue === true && d.fields.result.stringValue === 'loss'), '친선전 줄 = friendly · 방어자 쪽 결과');
r = await call('arenaFriendly', A, { target: Bu.uid, result: 'loss' });
const hits3 = await dbGet(`arenaLog/${Bu.uid}/hits`, Bu);
const mineFriendly = hits3.body.documents.filter(d => d.fields.friendly?.booleanValue === true && d.fields.by.stringValue === A.uid);
ok(r?.ok === true && mineFriendly.length === 1 && mineFriendly[0].fields.result.stringValue === 'win', '친선전은 공격자마다 한 줄을 덮어쓴다 (R631)');

// 보안 규칙 — 직접 쓰기 · 남의 것 읽기
ok(await dbWrite(`arenaTeams/${A.uid}`, A, { nick: { stringValue: 'hack' } }) === 403, '방어 편성 직접 쓰기 거절');
ok(await dbWrite(`ratings/${A.uid}`, A, { arena: { mapValue: { fields: { rating: { integerValue: '9999' } } } } }) === 403, '레이팅 직접 쓰기 거절');
ok(await dbWrite(`arenaLog/${Bu.uid}/hits/fake`, A, { result: { stringValue: 'loss' } }) === 403, '남의 기록함 직접 쓰기 거절');
ok((await dbGet(`ratings/${A.uid}`, Bu)).status === 403, '남의 레이팅 읽기 거절');
ok((await dbGet(`arenaLog/${Bu.uid}/hits`, A)).status === 403, '남의 기록함 읽기 거절');
ok((await dbGet(`arenaTeams/${Bu.uid}`, null)).status === 403, '로그인 없이 방어 편성 읽기 거절');
// 목록 읽기는 한 번에 30장까지 (R631)
const listQ = async (user, limit) => {
    const q = { structuredQuery: { from: [{ collectionId: 'arenaTeams' }], ...(limit ? { limit } : {}) } };
    const res = await fetch(`${HOST.db}/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify(q) });
    return res.status;
};
ok(await listQ(A, 30) === 200, '방어 편성 목록 30장 읽기');
ok(await listQ(A, 31) === 403 && await listQ(A, 0) === 403, '방어 편성 목록 — 30장 넘게 · 상한 없이 읽기 거절');
// 퍼널 요약 · 세이브 사본은 정해진 칸만 (R631)
ok(await dbWrite(`players/${A.uid}`, A, { nick: { stringValue: 'Alpha' }, sessions: { integerValue: '1' }, started: { booleanValue: true }, cleared: { arrayValue: { values: [{ stringValue: '1011' }] } } }) === 200, '퍼널 요약 쓰기');
ok(await dbWrite(`players/${A.uid}`, A, { nick: { stringValue: 'Alpha' }, junk: { stringValue: 'x' } }) === 403, '퍼널 요약 — 모르는 칸 거절');
ok(await dbWrite(`saves/${A.uid}`, A, { savedAt: { integerValue: '1' }, version: { integerValue: '59' }, data: { stringValue: '{}' }, nick: { stringValue: 'Alpha' }, device: { stringValue: 'dev-1' } }) === 200, '세이브 사본 쓰기');
ok(await dbWrite(`saves/${A.uid}`, A, { data: { stringValue: '{}' }, junk: { stringValue: 'x' } }) === 403, '세이브 사본 — 모르는 칸 거절');

// 콜로세움
const tagA = tagOf(21, 'a'), tagB = tagOf(22, 'b');
r = await call('arenaDefend', A, { mode: 'tag', nick: 'Alpha', team: JSON.stringify(tagA), fp: FP });
ok(r?.ok === true, '콜로세움 A 등록');
r = await call('arenaDefend', Bu, { mode: 'tag', nick: 'Beta', team: JSON.stringify(tagB), fp: FP });
ok(r?.ok === true, '콜로세움 B 등록');
r = await call('arenaFight', A, { mode: 'tag', target: Bu.uid, mine: tagA, fp: FP });
ok(r?.message === 'offer', '콜로세움도 후보를 받기 전 결투 거절 — 결투장 후보와 따로 센다');
r = await call('arenaOffer', A, { mode: 'tag', fp: FP });
ok(r?.teams?.length === 1 && r.teams[0].id === Bu.uid, `콜로세움 후보 = B ${JSON.stringify(r?.teams?.map(x => x.id))}`);
r = await call('arenaFight', A, { mode: 'tag', target: Bu.uid, mine: tagA, fp: FP });
const tagReplay = r?.seed !== undefined ? SYS.game.tagJudge(tagA, JSON.parse(r.theirs), r.seed) : null;
ok(tagReplay?.ok && tagReplay.outcome === r.outcome && r.rating.before === B.arena_elo_start, `콜로세움 판정 = 다시 돈 판 (${r?.outcome})`);
const ra2 = await dbGet(`ratings/${A.uid}`, A);
ok(ra2.body.fields.tag && ra2.body.fields.arena, '결투장 · 콜로세움 레이팅이 따로 선다');
const tagHits = await dbGet(`tagLog/${Bu.uid}/hits`, Bu);
ok(tagHits.body?.documents?.length === 1, '콜로세움 기록함 한 줄');

// 지우기
r = await call('arenaDefend', A, { mode: 'arena', drop: true });
ok(r?.ok === true && (await dbGet(`arenaTeams/${A.uid}`, Bu)).status === 404, '방어 편성 지우기');

// 문지기 — 요청 제한 (R630) · 갈래마다 따로 센다
const [Dn, En] = [await signUp(), await signUp()];
const fightMin = 10;   // functions/index.js:GATES.fight 첫 창(1분) 상한
let passed = 0;
for (let i = 0; i < fightMin; i++) if ((await call('arenaFriendly', Dn, { target: Bu.uid, result: 'win' }))?.ok === true) passed++;
ok(passed === fightMin, `1분 상한까지는 받는다 (${passed}/${fightMin})`);
r = await call('arenaFriendly', Dn, { target: Bu.uid, result: 'win' });
ok(r?.error === 'RESOURCE_EXHAUSTED' && r.message === 'rate', `상한을 넘으면 rate ${JSON.stringify(r)}`);
r = await call('arenaFight', Dn, { mode: 'arena', target: Bu.uid, mine, fp: FP });
ok(r?.message === 'rate', '레이팅 결투도 같은 갈래(fight)라 막힌다');
r = await call('arenaDefend', Dn, { mode: 'arena', nick: 'Delta', team: JSON.stringify(codeB), fp: FP });
ok(r?.ok === true, '방어 올리기는 다른 갈래(defend)라 그대로 받는다');
ok((await dbGet(`gates/${Dn.uid}`, Dn)).status === 403, '요청 횟수 문서는 본인도 못 읽는다');

// 문지기 — 차단 (R630) · 관리자가 콘솔에서 bans/{uid} 를 만든다(에뮬레이터는 `Bearer owner` 가 규칙을 건너뛴다)
r = await call('arenaDefend', En, { mode: 'arena', nick: 'Echo', team: JSON.stringify(codeA), fp: FP });
const r2 = await call('arenaDefend', En, { mode: 'tag', nick: 'Echo', team: JSON.stringify(tagA), fp: FP });
await call('arenaOffer', En, { mode: 'arena', fp: FP });
const r3 = await call('arenaFight', En, { mode: 'arena', target: Bu.uid, mine, fp: FP });
ok(r?.ok && r2?.ok && Number.isInteger(r3?.seed), 'E 방어 편성 둘 · 레이팅 결투 한 판');
ok(await dbWrite(`bans/${Dn.uid}`, Dn, { why: { stringValue: 'x' } }) === 403, '게임은 차단 목록을 못 쓴다');
const banned = await fetch(docUrl(`bans/${En.uid}`), { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields: { why: { stringValue: 'test' } } }) });
ok(banned.status === 200, `관리자 차단 문서 ${banned.status}`);
ok((await dbGet(`bans/${En.uid}`, En)).status === 403, '차단된 본인도 차단 문서를 못 읽는다');
let gone = false;
for (let i = 0; i < 40 && !gone; i++) {
    const st = await Promise.all([`arenaTeams/${En.uid}`, `tagTeams/${En.uid}`, `ratings/${En.uid}`].map(p => dbGet(p, En).then(x => x.status)));
    gone = st.every(s => s === 404);
    if (!gone) await new Promise(res => setTimeout(res, 250));
}
ok(gone, '차단 트리거가 방어 편성 둘 · 레이팅을 지웠다');
r = await call('arenaFight', En, { mode: 'arena', target: Bu.uid, mine, fp: FP });
ok(r?.error === 'PERMISSION_DENIED' && r.message === 'banned', `차단 — 레이팅 결투 거절 ${JSON.stringify(r)}`);
r = await call('arenaDefend', En, { mode: 'arena', nick: 'Echo', team: JSON.stringify(codeA), fp: FP });
ok(r?.message === 'banned' && (await dbGet(`arenaTeams/${En.uid}`, A)).status === 404, '차단 — 방어 편성 다시 올리기 거절');
r = await call('arenaFriendly', En, { target: Bu.uid, result: 'win' });
ok(r?.message === 'banned', '차단 — 친선전 기록 거절');
r = await call('arenaOffer', En, { mode: 'arena', fp: FP });
ok(r?.message === 'banned', '차단 — 후보 받기 거절');

// 후보 고르기 — 내 레이팅 근처만 · 정렬 키 없는 옛 문서는 안 선다 · 받은 후보 밖은 거절 · 요청 제한은 따로 센다 (R639)
const owner = (p, fields) => fetch(docUrl(p), { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }) });
const ghostDoc = (rating, mk) => ({ nick: { stringValue: 'g' }, rating: { integerValue: String(rating) }, tag: { integerValue: '1' }, team: { stringValue: JSON.stringify(codeB) }, ...(mk === null ? {} : { mk: { integerValue: String(mk) } }) });
const S0 = B.arena_elo_start;
for (const [id, rating] of [['near1', S0 - 60], ['near2', S0 + 40], ['near3', S0 + 120], ['near4', S0 - 150], ['far1', S0 + 4000], ['far2', S0 + 4500], ['far3', S0 + 5000]])
    await owner(`arenaTeams/${id}`, ghostDoc(rating, rating * 1000000 + 7));
await owner(`arenaTeams/old`, ghostDoc(S0, null));
const Fu = await signUp();
r = await call('arenaOffer', Fu, { mode: 'arena', fp: FP });
const ids = r?.teams?.map(x => x.id) ?? [];
ok(ids.length === B.arena_pick_count && !ids.some(id => id.startsWith('far')) && !ids.includes('old'), `후보 = 레이팅 근처 ${B.arena_pick_count} 장 · 먼 팀 · 정렬 키 없는 팀 빠짐 ${JSON.stringify(ids)}`);
const ratings = r?.teams?.map(x => x.rating) ?? [];
ok(ratings.every((x, i) => i === 0 || ratings[i - 1] <= x), `후보는 레이팅 순 ${ratings}`);
r = await call('arenaFight', Fu, { mode: 'arena', target: 'far1', mine, fp: FP });
ok(r?.error === 'FAILED_PRECONDITION' && r.message === 'offer', '받은 후보 밖의 상대 거절');
let offered = 1;
for (let i = 1; i < 10; i++) if (Array.isArray((await call('arenaOffer', Fu, { mode: 'arena', fp: FP }))?.teams)) offered++;
r = await call('arenaOffer', Fu, { mode: 'arena', fp: FP });
ok(offered === 10 && r?.message === 'rate', `후보 받기 1분 상한 ${offered}/10 → rate`);
r = await call('arenaFriendly', Fu, { target: Bu.uid, result: 'win' });
ok(r?.ok === true, '후보 받기 상한은 결투 갈래와 따로 센다');

console.log(failed ? `\n${failed} 실패` : '\n전부 통과');
process.exit(failed ? 1 : 0);

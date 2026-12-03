# 결투 서버 판정 — 구현 계획 (R625)

2026-12-01 문서 · 2026-12-02 구현. **§2 는 다 했다**(11 CLAUDE.md 는 사용자 확인 뒤 R631 때) — 검증 결과는 DEV_PLAN R625. 확정 · 논의할 것 요약은 [PLAN_arena_server_summary.md](PLAN_arena_server_summary.md). **남은 것은 §4 사용자 몫(배포 전)이다.** 결정(§0)은 다시 묻지 않는다. 12-02 R630 — 차단 목록 · 요청 제한을 더했고, 보안 점검에서 나온 구멍은 §5 — R631 로 1 ~ 8 · 11 · 12 를 막았다 · 12-03 R639 — 9 = 서버가 후보를 고른다 · 10 = 감수(사용자 「그냥 다 보이게하자」).

⚠ 서버를 배포하기 전에 이 코드를 푸시하면 배포판 결투장 · 콜로세움이 전부 실패 알림으로 막힌다(§4-4).

12-02 구현하며 더한 것 — 서버가 **판을 CSV 지문으로 고른다**(정식판 · itch 데모 ZIP 을 같이 싣는다 · `build_server.py --demo`) · 지문은 `\r` 을 뺀다(작업 폴더 CRLF = 배포 LF) · `build_server.py` 는 작업 폴더가 아니라 커밋에서 짓는다(`--ref` · 시험용 `--src`) · `?emu=1` 은 `?dev=` 와 겹쳐 쓴다 · 익명 로그인 한 번만(받기의 두 요청이 계정을 둘 만들던 경쟁).

## 0. 결정

| | 내용 | 근거 |
|---|---|---|
| D1 | **웹 데모는 결투만 서버가 판정한다** — 방어 편성 검사 · 결투 · 레이팅 · 방어 기록은 서버 함수 · 세이브 · 굴림은 브라우저 그대로(온라인 모드 전체는 데모 뒤) | 사용자 「결투는 서버가 판정하는걸로 수정해봐」 |
| D2 | 옛 레이팅은 이어지지 않는다 — 서버 레이팅은 모두 시작값 | 질문 창 「모두 시작값으로」 |
| D3 | 서버에 못 닿으면 결투가 안 선다 — 실패 토스트 한 줄 · 레이팅 그대로 · 다시 누르면 다시 시도 | 질문 창 「막고 실패 알림」 |
| D4 | 친선전은 브라우저가 싸우고 기록 한 줄은 서버 함수가 쓴다 | 질문 창 「서버 함수로 남긴다」 |
| D5 | 바뀌는 것 넷 OK — 세이브 레이팅 = 서버 값의 사본 · Firestore 쓰기 주인 = 서버 함수만 · 저장소에 `functions/` · `firebase.json` · `firestore.rules` 신설 · 이 PC 도구 설치 | 질문 창 multiSelect 넷 다 |
| D6 | 서버 런타임 = **Node 24** — 같은 시드 결투 93판이 Edge 158 과 끝자리까지 같다 · Node 18 은 45판에서 거듭제곱 끝자리가 갈린다 | Claude · 측정(PLAN_server_seed §5) |
| D7 | 관전 = 서버가 준 시드로 브라우저가 같은 판정 함수를 다시 돈다 · **두 팀 다 팀 코드에서 세운다**(서버는 팀 코드밖에 모른다) · 내 쪽 uid 앞머리 `mine`(둘 다 `ghost-0..2` 로 겹치지 않게) | Claude · INTERFACE §2-7 · §2-17 |
| D8 | 게임과 서버의 **CSV 지문**(`D.fingerprint`)이 다르면 서버가 거절(`version`) — 실패 토스트는 새로고침 안내 | Claude · ARCHITECTURE §11 |
| D9 | 개발 장치 — `?dev=arena&ghosts=1` = 가짜 판정(같은 함수 · 브라우저 난수 · 세이브 레이팅) · `?emu=1` = 개발 주소에서 Firebase 에뮬레이터에 붙어 배포판처럼 | Claude · SCREEN_DESIGN §1 |
| — | 범위 밖 · 미정 — 데모 상한 검사(레벨 · 등급 · 강화를 노말 최대로) · Firefox · Safari 끝자리 · 순위표 | arena_design 「남은 것」 |

## 1. 한 것

- **측정** — `_scratch/duel_probe/`(git 무시) · `probe.js` = 층 AI 팀끼리 75판 + 팀 코드 왕복 18판의 결과 해시 · `node_run.mjs`(Node) · `probe.html`(Edge — 8813 포트에 `python -m http.server` 로 띄워 헤드리스 dump-dom)
- **도구** — `%USERPROFILE%\tools\node24`(Node v24.23.0 + `firebase-tools` 15.37.0 · `npm` 의 install-scripts 경고로 protobufjs · re2 설치 스크립트는 건너뜀) · `%USERPROFILE%\tools\jdk21`(Temurin 21.0.13.1) · 둘 다 해시 확인 · 기본 PATH 의 Node 18 · Java 8 은 그대로
- **문서** — INTERFACE §2-7(`ratingAfter` · `setRatingCopy` · `arenaPayload` · `arenaJudge` · `tagExport(order)` · `tagJudge` 행 · `arenaRecord` 「화면은 안 부른다」) · §2-17(머리 · `importTeam` 앞머리) · §4(`arena` · `tagLeague` · `tagDefense` · 「플레이 기록」 결투장 · 콜로세움 ③ ~ ⑤ · 서버 함수 셋) · arena_design §0 · §5 · §8 · §9 · §10 · 「남은 것」 · GAME_DESIGN §8 · §9(12-01 행) · §10(결투장 ①) · PLAN_server_seed(§0 D9 · D10 · §3 · §5) · ONLINE_MODE §11 · 준비물 · ARCHITECTURE §8 · §11 · SCREEN_DESIGN §1(결투장 줄 · 「온라인 데모」 · 판 · 결정 기록) · ADR-1499 · SCREEN_CHANGELOG · adr 인덱스
- **코드** — `arena.js` `importTeam(payload, codex = {}, prefix = 'ghost')`(기본값이라 지금 동작 그대로)
- DEV_PLAN R625 ⏳

## 2. 남은 구현 — 이 순서로

| # | 파일 | 할 일 |
|---|---|---|
| 1 | `src/game_logic/state.js` | INTERFACE §2-7 새 행 그대로 — `ratingAfter(stats, opp, outcome)`(순수 · `recordRating` 이 이것을 부르게 고친다 · 값 무변동) · `setRatingCopy(state, key, stats)` · `arenaPayload(state, no)` = `{team: exportTeam(...arenaExport), codex: codexOptionLevels(state)}` · `arenaJudge(mine, theirs, seed)` = `importTeam(mine.team, codexOptionsFromLevels(mine.codex), 'mine')` + `importTeam(theirs)` + `fight(…, makeRng(seed), loadout, oppLoadout)` · `tagExport(state, order = state.tagDefense)` · `importTag(payload, prefix)` · `tagJudge(mine, theirs, seed)` · 반환 목록(지금 7829 ~ 7830 행)에 더한다 |
| 2 | `src/ui/data.js` | `loadData` 가 읽은 CSV 글을 `FILES` 순으로 이어 FNV-1a → `D.fingerprint`(서버도 같은 파일로 같은 값) |
| 3 | `src/dev/test.js` | 단정 — ① `arenaJudge` 같은 시드 = 같은 결과 · `fight(import…)` 와 같다 ② **세이브에서 바로 세운 내 팀(`snapshotTeam` + `arenaLoadout`) = `arenaPayload` 왕복**(능력치 · 스킬 · 랭크 · 물약 · 카드 규칙 — 도감 · 작전 카드 · 물약을 든 상태로) ③ `ratingAfter` = `arenaRecord` 값 · 받은 객체 불변 ④ `setRatingCopy` 맞추기 · `null` → 시작값 ⑤ `tagJudge` 결정론 · uid 안 겹침 ⑥ `importTeam` 앞머리 |
| 4 | `functions/package.json` · `functions/index.js` | `"type": "module"` · `engines.node: "24"` · `firebase-functions` · `firebase-admin` · 부팅 = `_scratch/duel_probe/node_run.mjs` 와 같은 가짜 전역 + `./game/src/ui/data.js` 로 SYS 한 번 · callable(v2 `onCall` · 로그인 필수 · 지역 상수 — **Firestore 위치와 맞춘다**, 배포 전 `firebase firestore:databases:get` 으로 확인) · 함수 셋은 INTERFACE §4 「플레이 기록」 그대로: `arenaDefend`(검사 → ③ · 이름 ≤ 16 · `<>"` 백틱 거절 · `tag` = `tagOf(uid)` 같은 식) · `arenaFight`(`fp` 대조 → 상대 ③ → 시드 = 서버 난수 uint32 → 판정 → ⑤ 트랜잭션 → 내 ③ `rating` → 상대 ④ → `{seed, outcome, rating, stats, theirs}`) · `arenaFriendly` |
| 5 | `firebase.json` · `.firebaserc` · `firestore.rules` | 프로젝트 `thesevensimulationrpg-922aa` · functions 런타임 `nodejs24` · 에뮬레이터 auth · functions · firestore(포트는 비었는지 먼저 본다) · 규칙 = src/dev/README 250 ~ 301 행 본문에서 `arenaTeams` · `tagTeams` · `arenaLog` · `tagLog` 쓰기를 `false` 로 · `ratings/{uid}` 본인 읽기만 · **관리자 uid 는 저장소에 안 넣는다** — 규칙은 `<ADMIN_UID>` 자리표시 원본, 짓는 스크립트가 git 무시 파일(`firebase_admin.local.txt` — `*.local.*`)에서 채운 사본을 쓴다 |
| 6 | `scripts/build_server.py` · `.gitignore` | `functions/game/src/` 에 `game_logic` · `data` · `ui`(`data.js` 가 불러오는 것 — mock · preload · locales · env · devadmin 등) · `assets/art/faces/portrait_files.js` 를 복사 · 규칙 사본 · `.gitignore` 에 `functions/game/` · 규칙 사본 폴더 |
| 7 | `src/ui/cloud.js` | `${SDK}/firebase-functions.js` 를 처음 부를 때 불러온다 · `?emu=1`(개발 주소일 때만)이면 auth · firestore · functions 에뮬레이터에 붙는다 · `pushArenaTeam` → `arenaDefend` · `pushArenaHit` → 친선전만 `arenaFriendly` · 새 `fightArena(mode, target, mine, fp)` · `pullRatings()`(`ratings/<uid>` 읽기 — 없으면 null) · 머리 주석 고치기 |
| 8 | `src/ui/app.js` | `TRACK_ON` 에 `?emu=1` 길 · `arenaUpload` · `tagSync` 가 `arenaDefend` 로(레이팅 칸은 안 보낸다) · `arenaTake` 가 고스트의 **팀 문자열을 그대로 들고 있게**(판정 재생에 쓴다) · `arenaStage` [결투 시작] — 친선전이 아니면 버튼 잠금 → 서버 → 받은 `seed` · `theirs` 로 `arenaJudge` → `A.match` · `setRatingCopy` · 토스트 / 실패면 `flash('ar.judgeFail' \| 'ar.judgeVersion')` · 친선전은 지금처럼 싸우고 `arenaFriendly` · 콜로세움 [태그매치 시작](지금 3033 행 근처 `tagFight`)도 같은 길(`tagExport(G, view.order)` → `tagJudge`) · `arenaPull` · `tagPull` 이 `pullRatings` 도 받아 `setRatingCopy` · `arenaNet.fake` 면 가짜 판정(같은 함수 · `crypto` 시드 · `ratingAfter` 를 세이브에) |
| 9 | `src/ui/i18n.js` | `ar.judgeFail` — ko 「결투 서버에 연결하지 못했습니다. 다시 눌러 주세요.」 en "Could not reach the duel server. Press again to retry." · `ar.judgeVersion` — ko 「게임과 서버의 판이 달라 결투할 수 없습니다. 새로고침한 뒤 다시 시도하세요.」 en "The game and the duel server are on different versions. Reload and try again." (zh 는 빠진 목록으로) |
| 10 | `src/dev/README.md` | 「처음 한 번 — Firebase 콘솔」의 규칙 본문 → `firestore.rules` 를 가리키게 · 「서버 함수」 절 신설(도구 경로 · `build_server.py` · 에뮬레이터 명령 · 배포 명령 · 관리자 uid 파일) · 개발용 URL 표에 `?emu=1` · `?dev=arena&ghosts=1` 가짜 판정 |
| 11 | `CLAUDE.md` | 폴더 구조에 `functions/` 한 줄 — **사용자 확인 뒤** |
| 12 | DEV_PLAN R625 | ✅ · 단정 수 · `PASS n/n` 원문 |

## 3. 검증

1. `dev/test.html` — 이 작업 전부터 실패 7(raid 둘 · 결투장 등급 상대 강화 · csv chapter · mastery_node · golden 둘) 밖에 새 실패가 없어야 한다
2. 에뮬레이터 — PATH 앞에 `%USERPROFILE%\tools\node24` · `JAVA_HOME=%USERPROFILE%\tools\jdk21` · `python scripts/build_server.py` → `firebase emulators:start --only auth,firestore,functions` → Node 스크립트로: 익명 계정 둘(auth 에뮬레이터 REST) → 둘 다 `arenaDefend` → `arenaFight` → ⑤ · ④ 문서 확인 · 직접 쓰기 거절(Firestore 에뮬레이터 REST + idToken) · `fp` 다르면 `version` · 콜로세움 한 판
3. 브라우저 — 세션 포트의 `serve.py` 로 `?emu=1` 결투장 · 콜로세움 한 판씩 · `?dev=arena&ghosts=1` 가짜 판정 · 실패 토스트 ko/en 스크린샷(서버를 끈 채 누른다)

## 4. 사용자 몫 — 배포 전

1. Firebase 콘솔에서 **Blaze 로 올리기 + 예산 알림**
2. `firebase login` 승인(`%USERPROFILE%\tools\node24\firebase.cmd`)
3. 관리자 uid 를 `firebase_admin.local.txt` 에(src/dev/README 「퍼널」의 uid)
4. ⚠ **서버를 배포하기 전에 2-7 · 2-8 클라이언트 변경을 푸시하지 않는다** — 함수가 없으면 배포판 결투장 · 콜로세움 레이팅 결투가 전부 실패 토스트로 막힌다(병렬 세션 커밋에 섞여 나가지 않게)
5. 그 뒤로는 **CSV 가 바뀐 푸시마다 서버도 다시 배포**한다 — 안 하면 `version` 으로 거절된다(자동 배포는 GitHub Actions 에 Firebase 토큰을 넣는 일 — 따로 정한다)

## 5. 보안 점검 (12-02 · R630 뒤) — 1 ~ 8 · 11 · 12 는 R631 · 9 는 R639 로 막았다 · 10 은 감수

**R631 (12-02 · 사용자 질문 창 — 네 묶음 모두 · 1 은 「그 줄만 빼고 싸운다」)** — 1 · 풀 밖 스킬 줄 = 거절하지 않고 결투에서 뺀다(`arena.importTeam` 의 결투 모습) · 2 = 고유 방어력은 받은 값 대신 규칙 값(`item.implicitFor`) · 3 = 아이템 레벨 ≤ 만렙 · 4 = `lines` 검사(희귀도 · 죄종 둘까지 · 줄 수 끝 · 같은 줄 둘 · 받은 줄 12 초과) · 5 = 팀 글 상한(결투장 60000 · 콜로세움 200000 자 — `mine` 도) · 6 = 같은 상대 24시간 한 번만 레이팅 · 7 = 능력치 합 ≤ 7 × 18 + 5(칸마다 18 · 등급 대역 · `tier` 는 안 본다 — 10-30 전 영웅 · 전투가 `tier` 를 안 읽는다) · 8 = 목록 읽기 `limit ≤ 30` 규칙(받은 글 다시 직렬화는 안 했다 — 크기 상한이 묶는다) · 11 = 친선전 공격자마다 한 줄 · 12 = `players` · `saves` 정해진 칸. 남은 것 — 기본 능력치 등급 대역 검사(GAME_DESIGN §10 결투장 ⑧). **R639 (12-03 · 사용자 질문 창 「진행」 · 콜로세움 「같이 바꾼다」 · 「그냥 다 보이게하자 어차피 명예의전당같은것도 있어야해」)** — 9 = 서버 함수 `arenaOffer` 가 후보를 고르고 결투는 그 안의 상대만(ADR-1513) · 10 = 상대 팀 공개 그대로 · 감수.

독립 에이전트가 서버에 실릴 사본으로 조작 팀을 만들어 `arenaJudge` 로 최상위 AI 팀과 40판씩 돌렸다(기준 팀 30/40). 1 · 2 · 7 은 메인이 다시 돌려 같은 값을 봤다(측정 스크립트는 세션 스크래치 — 저장소 밖). **1 ~ 5 는 「범위 안 조작(출처)」과 다른 문제다 — 세이브를 안 고치고 요청 하나로 범위 밖 팀이 검사를 지난다.**

| # | 구멍 | 막는 법(가장 작게) | 무게 |
|---|---|---|---|
| 1 | 범위를 못 찾는 옵션 줄은 값을 안 본다(`arena.js` `if (!r) return;`) — 아무 `src` 의 줄 하나로 40/40 | 서버 판정에선 그 줄을 거절 · 또는 `importTeam` 이 빼고 싸운다(⚠ 옛 장비 줄의 뜻이 바뀐다 — 결정) | 높음 |
| 2 | `implicit` 을 안 본다 — 투구 `hp_flat` 1e6 으로 40/40 | stat = 부위 · 갈래 · ilvl 이 정한 것 · v = 굴림 범위 | 높음 |
| 3 | ilvl 상한이 없다(`within(ilvl, 1, Infinity)`) — 성장 옵션 범위가 끝없이 커진다 | ilvl ≤ 영웅 상한 + 등급 덤 최대 | 높음 |
| 4 | 줄 수 · 같은 stat 중복 · `sins` 개수를 안 본다 | 희귀도마다 줄 수 상한 · 중복 금지 · `sins` ≤ 2 | 높음 |
| 5 | `arenaFight` 의 `mine` 크기 무제한 + 검사가 줄 수의 제곱 — 큰 요청 열 개로 인스턴스 10개가 60초씩 묶인다(결투 전체 멈춤) · 200KB 방어 문서는 받는 화면을 멈춘다 | `mine` 길이 ≤ 상한 · 4 의 줄 수 상한 · 검사 안 반복 계산 걷기 | 높음 |
| 6 | 레이팅 농사 — 서버는 `target` 이 있는지만 본다 · 같은 상대 반복 · 방어 팀만 약하게 바꾼 높은 레이팅 계정(친구끼리 번갈아) | 같은 상대는 24시간에 한 번만 레이팅이 움직인다 · 근본은 서버가 후보를 정한다 · ⚠ 방어자 레이팅을 움직이는 안은 arena_design §9 확정과 부딪힌다 | 중간 |
| 7 | 능력치 합을 안 본다(칸마다 0 ~ 20 만) · `tier` 안 봄 | 18 넘는 몫의 합 ≤ 별 상한 · `tier` 는 표에 있는 값 | 중간 |
| 8 | `arenaTeams` · `tagTeams` 목록 읽기에 상한이 없다(쿼리 하나로 전부 읽어 과금) · 받은 글을 그대로 저장 | 규칙 `allow list: if … request.query.limit <= 30` · 검사 통과한 payload 를 다시 직렬화해 저장 · `TEAM_MAX` 를 실측(결투장 팀 ≈ 12.5KB)에 맞게 | 중간 |
| 9 | 후보 창 = 최신 30장 — 익명 계정 30개가 계속 올리면 모든 사람의 후보를 차지 | 레이팅 구간으로 받기 · 또는 6 의 서버 후보 | 중간 |
| 10 | 남의 공개 팀 코드를 그대로 내 공격 팀으로 · 도감 레벨은 자가 신고 | (출처 문제의 싼 판) 목록엔 요약만 · 싸운 뒤에 전체 — 한 번 싸우면 결국 복사된다 | 중간 |
| 11 | 친선전 줄이 `add()` 로 쌓인다 — 하루 상한만큼 넣어 진짜 기록을 밀어낸다 | 공격자마다 한 줄을 덮어쓴다 | 낮음 |
| 12 | `players` · `saves` 모양 검사가 없다 — 익명 계정 대량으로 퍼널 오염 · 관리자 페이지가 무거워진다 | 규칙에 `keys().hasOnly` · 길이 상한 | 낮음 |

뚫리지 않은 것 — XSS(닉네임 `escHtml` · 팀 글 `UNSAFE_TEXT` · 퍼널 `textContent`) · 남의 `ratings` · `saves` · 기록 읽기 · `target` 경로 조작. 1 ~ 5 를 고치면 이미 올라간 조작 팀도 싸울 때 다시 걸린다 — 배포 전에 고치는 것이 순서다. 검사기 수정은 `game_logic` 만 바뀌어 CSV 지문이 그대로다(서버 · 화면을 같이 올린다).

---
*마지막 업데이트: 2026-12-03*

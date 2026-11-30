# Melvor Idle 2 — 방치형 구조 분석

> 상태: **작성** (2026-11-30) · 앞서 해보기 v0.11.x 기준(2026-11-17 출시 · 조사 시점 13일째)
> 목적: Melvor Idle 2(「Melvor Idle 2: A RuneScape Adventure」)가 방치형으로서 어떻게 도는지 축마다 1편과 나란히 놓는다
> 짝 문서: 1편 조사 [../melvoridle/11_synthesis.md](../melvoridle/11_synthesis.md) (축별 근거는 00 ~ 10)
> ⚠ 수치는 전부 Melvor 의 것이다. 줄마다 **사실**(출처 있음) · **[리뷰]**(이용자 말) · **[해석]**(내 읽기)을 가른다. 직접 플레이 확인은 없다 — §5 가 그 빈칸이다

---

## 0. 한 줄

「한 번에 행동 하나 · 켜 둔 것 = 꺼 둔 것 · 끝이 있는 레벨 · 환생 없음」이라는 1편 골격을 그대로 두고, 그 위에 **이야기(퀘스트 막) · 과제형 길드 · 무기 빌드**를 얹었다. 이용자는 이것을 「진짜 방치형」으로 받는다 — 영어 리뷰 96% 긍정 · 방치성 키워드 리뷰 245건 중 비추천 11건.

---

## 1. 기본 사실

| 항목 | 값 |
|---|---|
| 이름 | Melvor Idle 2: A RuneScape Adventure — 2026-10-29 Jagex 배급 합류 · RuneScape 브랜딩 라이선스. 세계는 Gielinor 가 아니라 Melvor [N-OCT29] [SITE] |
| 개발 | Games by Malcs · 풀타임 5명(2026-03) · Patreon 알파 [N-MAR26] |
| 출시 | 2026-11-17 스팀 앞서 해보기 · 완성판(v1.0) 2027 4분기 목표 [N-NOV12] [N-ROAD] |
| 가격 | $14.99 · 한국 17,000원 · 완성판까지 같은 값 · 소액결제 없음 [API] [N-NOV12] |
| 엔진 | Godot + C# (1편은 HTML5 / TypeScript) [N-APR25] |
| 플랫폼 | 스팀만 · 모바일 2027 1분기 · 웹판 v1.0 [N-ROAD] |
| 확장 | v1.0 뒤 레벨 상한을 올리는 대형 확장 · 가격 미정 [N-APR25] |
| 평판 | Overwhelmingly Positive 96%(영어 1,825) · 수집 2,916건 95.9% · 플레이 시간 중앙값 84h(13일 만) [STORE] [REV] |

---

## 2. 축마다 — 1편 → 2편

| 축 | 1편 | 2편 |
|---|---|---|
| 행동 모델 | 활동 하나 + 상시 패시브(밭 · 마을 · 광맥) | 같은 골격으로 읽힌다 — 행동 하나 + 패시브(목장 · 방앗간 · 농사 자동화) · **행동 큐 없음**. 개발사 명시 글은 없다 — 근거는 패치 노트의 「passive page」 · 현재 행동 하나 기준 시간당 수치 · 리뷰의 큐 · 병렬 불만 [N-PATCH] [API] [REV] |
| 켜 둔 동안 | 산출이 같다 · 지켜볼 것은 안전 · 정리 | 같다 + 이벤트 로그(놓친 것 · 열린 것 · 오프라인 내역) · 현재 행동 시간당 수치 · 목표 레벨 도달 시 정지 · 장비 세트 비교 · 슬레이어 자동 [API] [N-NOV25] [N-PATCH] |
| 오프라인 | 접속 중과 같은 속도 · 24h 상한 · 복귀 때 일괄 계산 · 전투는 옵션 | **접속 중과 같은 속도**(공식) · 기본 24h(리뷰 · 포럼 — 공식 글로는 미확인) · 짧은 절전 뒤 따라잡기 [API] [N-PATCH] [REV] |
| 성장 곡선 | 99(확장 120) · 7레벨마다 2배 · 마스터리 행동별 · 환생 없음 | EA 99 · 완성판 120 · 확장팩마다 상한을 더 올린다 · 마스터리 → **과제형 길드**(전투 포함) · 환생 없음(「레벨 60으로 되돌리기」 예고만) [N-APR25] [N-JUN26] [N-NOV12] |
| 스킬 연결 | 본편 24 · 채집 → 가공 → 전투 소모 | EA 25 → 완성 29 · 새 스킬 Ranching · Hunting · Beastcrafting · 튜토리얼 과제로 하나씩 해금 · Astrology · Herblore · Agility 는 전 스킬 보조 [N-NOV25] [N-NOV12] [TGW] |
| 전투 | 자동 · 개입은 선택(먹기 · 도망 · 세트) · 죽으면 장비 하나 | 자동으로 읽힌다 · **무기 선택 비중 ↑**(「최고 무기 하나」 메타 탈피 — 도전 난도를 올리려고) · 스탠스 · 특수 공격 · 방어구 파손 · 죽음 페널티 미확인 [N-JUN26] [N-PATCH] |
| 목표 | 완료 기록 100% · 펫 · 던전 사슬 · 게임 모드 — 「튜토리얼 뒤 목표 없음」 불만 | **퀘스트 이야기 1 ~ 120**(대화 위주 · EA 1 · 2막 17퀘스트 · 레벨 70 안팎까지) · 펫 25 · 던전 12 · 업적 v1.0 · 낮밤은 보기만(규칙 영향 없음) · 날씨 2027 3분기 [N-MAR26] [N-OCT29] [N-APR25] [N-ROAD] |
| 세션 | 「잠깐 확인 → 판매 → 다음 걸기」 · 하루 한두 번 | 「바쁜 생활에 맞는 모험」 · [리뷰] 두 번째 모니터 · 출퇴근 · 취침 중 · RuneScape 와 동시 가동 · 액티브 보너스 유무 미확인 [API] [REV] |
| 경제 | GP 고정가 · 은행 칸 · 안전은 돈으로 산다 | GP 초반 수급 상향 · 드롭률 공개 · 세트 효과 툴팁 · 장비 = 제작 + 드롭 + 상점 + 퀘스트 [N-PATCH] [API] [N-0117] |
| 사업 | $9.99 + 확장 $4.99 × 3 · 웹 · 모바일 무료 체험 | $14.99 · 완성판까지 같은 값 · 멀티플레이 폐기(수익 모델과 안 맞음) · 소셜은 친구 목록 · 프레즌스 [N-APR25] [N-0117] |

「offline by default」는 **인터넷이 필요 없다**는 뜻이다(1편의 온라인 요구를 처음부터 없앰) — 오프라인 진행과는 별개 항목이다 [N-APR25] [N-NOV12].

---

## 3. 방치형 구조로 읽기 [해석]

1. **Melvor 가 파는 「Idle」 = 켜 둔 것과 꺼 둔 것이 같다.** 이용자 칭찬도 이 축 하나에 모인다 — "It's like doing the afk stuff in Runescape, but it's actually afk." · "24 hours of offline progress by default, which is what an idle game should do." [REV]
2. **끝없는 숫자 · 환생은 조건이 아니다.** 레벨 상한이 있고 환생이 없는데도 「the ultimate idle RPG」로 팔고, 이용자도 그렇게 받는다. 끝은 확장팩이 상한을 올려 판다
3. **방치의 단위는 「행동 하나」.** 병렬이 없어 플레이어의 결정은 「지금 무엇을 걸어 둘까」 하나로 모인다. 대가는 재료가 떨어지면 멈춰 노는 것 — 행동 큐 요청이 리뷰 · 토론에 되풀이된다 [REV]
4. **2편이 더한 것은 방치 바깥이다.** 이야기(퀘스트 막) · 과제(길드) · 빌드(무기)는 1편의 「튜토리얼 뒤 목표 없음」 · 「최고 무기 하나」를 겨냥한다. 방치 골격 자체는 건드리지 않았다
5. **방치형의 실제 약속은 「다른 것과 같이 켜 두기」다.** 그래서 백그라운드 자원 소모가 그 약속을 깨는 지점이 된다 — GPU 40% · 다른 게임과 같이 켜면 멈춤 · 최소화하면 소리 정지 [REV]
6. **깊이와 방치는 부딪힌다.** "Less of an idle game and more of a micromanagement game." · 능동으로 바꾸려 하면 수 시간 방치가 선행 조건이 된다 — 소수지만 비추천의 이유다 [REV]

---

## 4. 평판 요지 [REV]

| 주제 | 흐름 |
|---|---|
| 방치성 | 칭찬 압도적(AFK · 백그라운드 · 오프라인) · 불만은 「방치형 아님」이 아니라 큐 없음 · 자원 소모 |
| 1편 비교 | 「모든 면에서 개선」 다수 · 비추천의 약 1/4 은 「더 커진 1편일 뿐」 |
| 반복 · 느림 | 같은 낱말로 칭찬과 불만이 갈린다 · 「6시간 갈아 +2%」 |
| 전투 | 「전투 레벨업이 더 지루해졌다」가 불만의 중심 |
| 마스터리 → 길드 | 갈린다 · 데모 때 불만이 출시판에도 그대로라는 지적 |
| EA 분량 · 가격 | 「EA 치곤 많다」 · 「$15 값어치」 압도적 · 불만은 빈 아이콘 |
| RuneScape 브랜딩 | RS 팬의 보완재 · 불만은 「RS 느낌이 약하다」 정도 |
| 모바일 · 웹 없음 | 「출근해서 확인하던 용도」를 못 쓴다 · 빨리 내 달라 |
| 번역 | 중국어 리뷰 345건 중 약 81건이 번역 부재 · 비추천의 15% |

비추천 영어 72건의 이유(손 집계 ±): 1편과 같다 · 새로울 게 없다 약 17 · 느림 · 하찮은 업그레이드 약 17 · EA 미완성 약 9 · UI · 아트 약 8 · 성능 약 7 · 큐 · 병렬 없음 약 5.

---

## 5. 미확인 — 직접 플레이로만 풀린다

- 행동 모델(한 번에 하나)의 개발사 명시
- 오프라인 상한의 공식 값 · 계산 방식 · 오프라인 전투 기본값
- 죽음 페널티 · 경험치 곡선 수치 · 액티브 보너스 유무
- massivelyop · automaton · timeextension 기사는 열리지 않아 쓰지 않았다

---

## 출처

- [API] https://store.steampowered.com/api/appdetails?appids=3218350&l=english
- [STORE] https://store.steampowered.com/app/3218350/
- [SITE] https://melvoridle2.runescape.com/
- [N-APR25] https://news.melvoridle.com/melvor-idle-2-coming-soon/
- [N-NOV25] https://news.melvoridle.com/what-weve-been-up-to-with-melvor-idle-2/
- [N-MAR26] https://news.melvoridle.com/melvor-idle-2-development-progress-update-march-2026/
- [N-JUN26] https://news.melvoridle.com/melvor-idle-2-development-progress-update-june-2026/
- [N-SEP26] https://news.melvoridle.com/melvor-idle-2-development-progress-update-september-2026/
- [N-OCT29] https://news.melvoridle.com/melvor-idle-2-a-runescape-adventure-releases-17-november-2026-into-steam-early-access-next-fest-roundup/
- [N-NOV12] https://news.melvoridle.com/steam-early-access-launch-what-you-need-to-know/
- [N-PATCH] https://news.melvoridle.com/early-access-patch-notes/
- [N-0117] https://news.melvoridle.com/game-update-v0-11-7-alpha/
- [N-ROAD] https://news.melvoridle.com/early-access-roadmap/
- [TGW] https://thegameswiki.com/melvor-idle-2/wiki/ (팬 위키 · 공식 글과 대조된 것만)
- [REV] 스팀 커뮤니티 리뷰 전수(https://steamcommunity.com/app/3218350/reviews/ · 2026-11-30 수집 2,916건 · 리뷰 API 는 이 네트워크에서 리다이렉트돼 허브 HTML 로 받음) · 토론 https://steamcommunity.com/app/3218350/discussions/
- 기사: https://mein-mmo.de/steam-next-fest-oktober-2026-top-10/4/ · https://www.invenglobal.com/articles/28722/melvor-idle-2-a-runescape-adventure-launches-in-steam-early-access-with-five-new-skills · https://www.gamingonlinux.com/2026/10/jagex-are-now-publishing-melvor-idle-2-as-an-official-runescape-game/

---
*마지막 업데이트: 2026-11-30*

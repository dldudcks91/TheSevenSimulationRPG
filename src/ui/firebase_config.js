/**
 * Firebase 웹 앱 설정 — `ui/cloud.js` 와 개발용 `dev/funnel.js` · 결투 서버 함수(`functions/index.js` — 복사본)가 읽는다 (ADR-0633 · R625).
 * **공개돼도 되는 값이다** — 이 키는 프로젝트를 가리킬 뿐 권한이 아니다. 누가 무엇을 읽고 쓰나는 Firestore 보안 규칙이 정한다
 *   (저장소 루트 `firestore.rules` — 본인 문서만 쓴다 · 결투장 문서는 서버 함수만 쓴다 · 남의 기록은 관리자 uid 만 읽는다).
 *   `measurementId` 는 방문 집계(Analytics — `cloud.js:startAnalytics` · ADR-1049)가 읽는다.
 */

/** 결투 서버 함수의 지역 — 서버(`functions/index.js`)와 게임(`cloud.js`)이 같이 읽는다 · **Firestore 데이터베이스 위치와 맞춘다**(배포 전에 확인 — src/dev/README 「서버 함수」 · R625) */
export const FUNCTIONS_REGION = 'asia-northeast3';
export const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDIE0_kSbg4fBuODy8l-8gag8zWL7UeEAU',
    authDomain: 'thesevensimulationrpg-922aa.firebaseapp.com',
    projectId: 'thesevensimulationrpg-922aa',
    storageBucket: 'thesevensimulationrpg-922aa.firebasestorage.app',
    messagingSenderId: '451879607648',
    appId: '1:451879607648:web:43e6c85c5a1b603e229205',
    measurementId: 'G-HX4MLZ23ZN',
};

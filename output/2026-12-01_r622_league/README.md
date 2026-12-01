# 2026-12-01 리그 — R622 전후 · 밸런스 표준(PLAN_balance_qa C5 ~ C7) 첫 측정

- 사본: HEAD `00da20c1` 을 `git archive` 로 떴다(작업 폴더 미커밋분 제외) → `harness/snap.py <사본 폴더>` 가 `harness/snap/src` 로 옮기고 arena.js 차림 덮어쓰기 하나만 얹는다 · 사본(14MB)은 지웠다 — 다시 돌리려면 `git archive 00da20c1 src/data src/dev src/game_logic src/index.html src/ui src/assets/art/faces/portrait_files.js` 를 풀어 snap.py 에 넘기고 `priest_lv_pot.html` · `dump.html` 을 `harness/snap/src/dev/` 에 복사
- 하네스: `output/2026-11-30_priest_level` 을 옮겼다 · `priest_lv.html part=league`(물약 없음 · 11-30 과 같은 조건) · `priest_lv_pot.html`(양쪽 모두 그 레벨 차림의 물약 · `pot=1`) · `dump.html part=dump`(팀 차림 예시)
- 실행 (PowerShell · anaconda python · headless Edge)
  - 물약 없음: `python run_all.py 12 3 5,10,...,50 50 lg "part=league&k=60"`
  - 물약: `python run_all_page.py 12 3 5,10,...,50 50 lp "part=league&k=60&pot=1" priest_lv_pot.html`
  - 예시: `python dump_one.py 50 12 50 dump "part=dump&comps=warrior%2Barcher%2Bpriest,knight%2Bmage%2Barcher" dump.html` → `python fmt_dump.py`
- 요약: `analyze_league.py` → `out/league_summary.json`(lg) · `analyze_league_pot.py` → `out/league_summary_pot.json`(lp) · 예시 `out/dump50.md`
- 레벨마다 30조합 × 12팀 · 팀마다 상대 60팀 × 양쪽 자리 = 43,200판 · Tier 1 고정(t1max 50)
- 원인 분해(12-01 「마법사가 높고 궁수가 낮은 이유」): `dmg.html part=dmg`(피해 쪼개기 + 맞은 줄 · 맞은 쪽 방어 · 첫 대상 밖 피해 · 물약) — `dm*` 원래 · `mz*` 방어 · 저항 0 · 승률 실험 `xm*` 방어 · 저항 0 · `xn*` 마법도 빗나감 · `xb*` 둘 다 → `python analyze_why.py` → `out/why_summary.json` · 사본에 `dmg.html` 도 복사
- 저항 고정(12-01 「마법 저항 기본 50~75」): `priest_lv_pot.html part=league&pot=1&resval=0.NN` — 모든 영웅의 화염 · 냉기 · 전기 저항을 그 값으로(옵션 저항 무시) · 태그 `rNN` · Lv50 = 50 ~ 75 다섯 걸음 · Lv25 · 35 = 50 · 60 · 75 → `python analyze_res.py` → `out/res_sweep.json`
- 저항을 얼마나 모을 수 있나(12-01 「죄종2개씩 얻으면되서 괜찮지않나」): `resmax.html part=resmax`(전투 없음 · 부위마다 후보 10 · 표준 / 저항만 / 저항 + 자기 죄종 6) · 태그 `rm` · `python run_all_page.py 4 3 15,25,35,50 50 rm "part=resmax" resmax.html` · 사본에 `resmax.html` 도 복사
- 궁수 · 사제(12-01 「둘다봐봐」): 사제 진단 `dmg2.html part=dmg&pot=1`(회복 실제 · 넘침 · 팀 받은 피해 · 물약 · 쓰러진 시점) 태그 `d2` · 궁수 방어 관통 `league_x.html part=league&pot=1&arcdi=0.25|0.5` 태그 `a25` · `a50` → `python analyze_pa.py` → `out/pa_summary.json` · 사본에 `dmg2.html` · `league_x.html` 도 복사

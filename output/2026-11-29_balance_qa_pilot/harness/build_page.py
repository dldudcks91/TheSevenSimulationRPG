"""밸런스 검수 설계도 페이지 — summary.json · cards_summary.json 을 읽어 HTML 하나로. 사용: python build_page.py"""
import json, html
from pathlib import Path

B = Path(__file__).resolve().parent.parent
S = json.loads((B / 'out' / 'summary.json').read_text(encoding='utf-8'))
CP = B / 'out' / 'cards_summary.json'
CS = json.loads(CP.read_text(encoding='utf-8')) if CP.exists() else {}
SNAP = (B / 'snap' / 'SNAP_AT.txt').read_text(encoding='utf-8').splitlines()[0]

TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion']
TLV = {'bronze': 5, 'silver': 15, 'gold': 25, 'platinum': 35, 'diamond': 45, 'champion': 50}
TKO = {'bronze': '브론즈', 'silver': '실버', 'gold': '골드', 'platinum': '플래티넘', 'diamond': '다이아', 'champion': '챔피언'}
TPH = {'bronze': 1, 'silver': 1, 'gold': 1, 'platinum': 2, 'diamond': 2, 'champion': 3}
CLS = ['warrior', 'knight', 'mage', 'archer', 'priest']
CKO = {'warrior': '전사', 'knight': '기사', 'mage': '마법사', 'archer': '궁수', 'priest': '사제'}
CVAR = {c: f'var(--c{i + 1})' for i, c in enumerate(CLS)}
FRONT = {'warrior', 'knight'}
BR = [('warrior', [('berserker', '광전사'), ('barbarian', '바바리안'), ('vanguard', '선봉장')]),
      ('knight', [('guardian', '가디언'), ('paladin', '팔라딘'), ('crusader', '크루세이더')]),
      ('mage', [('fire_mage', '파이어 메이지'), ('frost_mage', '프로스트 메이지'), ('thunder_mage', '썬더 메이지')]),
      ('archer', [('sniper', '스나이퍼'), ('bowmaster', '보우마스터'), ('ranger', '레인저')]),
      ('priest', [('bishop', '비숍'), ('black_priest', '검은사제'), ('monk', '몽크')])]
CARD_KO = {'duel': '일기토', 'wedge': '쐐기진', 'trojan': '트로이 목마', 'charge': '기사 돌격', 'shieldwall': '방패벽', 'guard': '친위대', 'turtle': '거북 진형',
           'retreat': '거짓 후퇴', 'poison_arrow': '독화살 ⚠', 'fire_arrow': '불화살 ⚠', 'baggage': '치중대 ⚠', 'guardian': '수호자', 'unity': '일치단결',
           'dying_curse': '최후의 저주', 'giant': '거인', 'desperate_charge': '결사돌진', 'mutual_cover': '방패진', 'open_order': '산개 대형', 'iron_line': '배수진',
           'pursuit': '추격진', 'hammer_anvil': '학익진', 'field_medics': '후방 의무대', 'vanguard_barrier': '선봉 방벽', 'aimed_fire': '정밀 사격',
           'volley': '집중포화', 'rapid_deployment': '신속 전개'}
CARD_TAG = [('공격', ['duel', 'charge', 'poison_arrow', 'fire_arrow']), ('계략', ['trojan', 'retreat', 'dying_curse']), ('사기', ['unity', 'giant']),
            ('지원', ['baggage']), ('진형 · 조건 없음', ['wedge', 'shieldwall', 'guard', 'turtle']),
            ('진형 · 전원 전열', ['desperate_charge', 'iron_line', 'pursuit']), ('진형 · 전열 둘 후열 하나', ['mutual_cover', 'hammer_anvil', 'field_medics']),
            ('진형 · 전열 하나 후열 둘', ['vanguard_barrier', 'aimed_fire', 'guardian']), ('진형 · 전원 후열', ['open_order', 'volley', 'rapid_deployment'])]
FORM = [(3, '3'), (2, '2-1'), (1, '1-2'), (0, '0-3')]
e = html.escape


def pct(v, d=0):
    return f'{v * 100:.{d}f}'


def comp_ko(c):
    return ' · '.join(CKO[x] for x in c.split('+'))


# ───────────────────────── 그림 1 — 구간 지도 ─────────────────────────
def fig_timeline():
    X0, X1, XS = 170, 850, 960
    x = lambda L: X0 + (L - 1) / 49 * (X1 - X0)
    o = [f'<svg viewBox="0 0 980 410" role="img" aria-label="영웅 레벨 1에서 50과 별 다섯까지, 초반 중반 후반 세 구간과 그 안에서 열리는 칸, 측정 지점 일곱 곳">']
    # 구간 띠
    bands = [(1, 29.5, '초반 · 전직 전 · Lv1~29', 1), (29.5, 49.5, '중반 · 전직 후 · Lv30~49', 2), (49.5, None, '후반 · Lv50 + 별', 3)]
    for a, b, lab, ph in bands:
        xa = x(a); xb = x(b) if b else XS
        o.append(f'<rect x="{xa:.1f}" y="14" width="{xb - xa:.1f}" height="28" rx="4" class="ph{ph}"/>')
        o.append(f'<text x="{(xa + xb) / 2:.1f}" y="33" text-anchor="middle" class="t12 b pht{ph}">{e(lab)}</text>')
    # 눈금
    o.append(f'<line x1="{X0}" y1="62" x2="{XS}" y2="62" class="axis"/>')
    for L in [1, 10, 20, 30, 40, 50]:
        o.append(f'<line x1="{x(L):.1f}" y1="58" x2="{x(L):.1f}" y2="66" class="axis"/><text x="{x(L):.1f}" y="80" text-anchor="middle" class="t11 mut">Lv{L}</text>')
    o.append(f'<text x="{(X1 + XS) / 2 + 14:.1f}" y="80" text-anchor="middle" class="t11 mut">★1~5</text>')
    lanes = ['도착 레벨 (측정)', '액티브 스킬 칸', '마스터리 단', '작전 카드 칸', '측정 지점']
    Y = [118, 178, 232, 286, 352]
    for lab, y in zip(lanes, Y):
        o.append(f'<text x="{X0 - 14}" y="{y + 4}" text-anchor="end" class="t12 b">{e(lab)}</text>')
        o.append(f'<line x1="{X0}" y1="{y}" x2="{XS}" y2="{y}" class="lane"/>')
    # 도착 (11-04 노말 600시드 · 10-28 나이트메어)
    y = Y[0]
    for L, lab, up in [(11, '1장 끝', 0), (16, '2장', 1), (19, '3장', 0), (22, '4장', 1), (27.5, '노말 끝', 0)]:
        o.append(f'<circle cx="{x(L):.1f}" cy="{y}" r="5" class="dot-ink"/>')
        o.append(f'<text x="{x(L):.1f}" y="{y - 12 if up == 0 else y + 20}" text-anchor="middle" class="t11">{e(lab)}</text>')
    o.append(f'<rect x="{x(46.7):.1f}" y="{y - 5}" width="{x(48.3) - x(46.7):.1f}" height="10" rx="5" class="dot-ink"/>')
    o.append(f'<text x="{x(47.5):.1f}" y="{y - 12}" text-anchor="middle" class="t11">나이트메어 끝 46.7~48.3</text>')
    o.append(f'<text x="{x(49.5):.1f}" y="{y + 20}" text-anchor="middle" class="t11 mut">헬 입구 47~50</text>')
    # 액티브 칸
    y = Y[1]
    for a, b, lab in [(1, 10, '고유'), (10, 30, '고유 + 배운 칸 (스킬북)'), (30, None, '고유 + 배운 칸 + 전직 칸')]:
        xa = x(a); xb = x(b) if b else XS
        o.append(f'<rect x="{xa + 1:.1f}" y="{y - 11}" width="{xb - xa - 2:.1f}" height="22" rx="3" class="seg"/>')
        o.append(f'<text x="{(xa + xb) / 2:.1f}" y="{y + 4}" text-anchor="middle" class="t11">{e(lab)}</text>')
    # 마스터리
    y = Y[2]
    for L, lab in [(1, 'T1'), (10, 'T2'), (20, 'T3'), (30, 'T4 · 셋 중 하나')]:
        o.append(f'<rect x="{x(L) - 4:.1f}" y="{y - 9}" width="8" height="18" rx="2" class="dot-acc"/>')
        o.append(f'<text x="{x(L) + 10:.1f}" y="{y + 4}" class="t11">{e(lab)}</text>')
    o.append(f'<text x="{x(40):.1f}" y="{y + 4}" class="t11 mut">공용 포인트 = 레벨 (Lv50 = 50점)</text>')
    # 작전 카드 칸
    y = Y[3]
    for L, lab in [(4, '칸1 · 지휘 천막 1랭크'), (11, '칸2 · 1장 끝'), (16, '칸3 · 2장 끝')]:
        o.append(f'<rect x="{x(L) - 4:.1f}" y="{y - 9}" width="8" height="18" rx="2" class="dot-acc"/>')
    o.append(f'<text x="{x(4):.1f}" y="{y + 24}" text-anchor="middle" class="t11">칸1 · 천막</text>')
    o.append(f'<text x="{x(11):.1f}" y="{y - 14}" text-anchor="middle" class="t11">칸2 · 1장 끝</text>')
    o.append(f'<text x="{x(16):.1f}" y="{y + 24}" text-anchor="middle" class="t11">칸3 · 2장 끝</text>')
    o.append(f'<text x="{x(30):.1f}" y="{y + 4}" class="t11 mut">세 칸 · 같은 카드 · 같은 태그는 한 장</text>')
    # 측정 지점
    y = Y[4]
    pts = [(5, 'C1', '브론즈'), (15, 'C2', '실버'), (25, 'C3', '골드'), (35, 'C4', '플래티넘'), (45, 'C5', '다이아'), (50, 'C6', '챔피언')]
    for L, c, t in pts:
        o.append(f'<circle cx="{x(L):.1f}" cy="{y}" r="11" class="cp"/><text x="{x(L):.1f}" y="{y + 4}" text-anchor="middle" class="t11 b cpt">{c}</text>')
        o.append(f'<text x="{x(L):.1f}" y="{y + 28}" text-anchor="middle" class="t11 mut">Lv{L}</text><text x="{x(L):.1f}" y="{y + 42}" text-anchor="middle" class="t11 mut">{t}</text>')
    xs = X1 + 5 * (XS - X1) / 5.6
    o.append(f'<circle cx="{xs:.1f}" cy="{y}" r="11" class="cp-dash"/><text x="{xs:.1f}" y="{y + 4}" text-anchor="middle" class="t11 b">C7</text>')
    o.append(f'<text x="{xs:.1f}" y="{y + 28}" text-anchor="middle" class="t11 mut">★5</text><text x="{xs:.1f}" y="{y + 42}" text-anchor="middle" class="t11 mut">도구 필요</text>')
    o.append('</svg>')
    return '\n'.join(o)


# ───────────────────────── 그림 2 — 실험 넷 ─────────────────────────
MARK = '<defs><marker id="ah{n}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ahead"/></marker></defs>'


def box(x, y, w, h, t1, t2=None, cls='bx'):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" class="{cls}"/>'
    if t2:
        s += f'<text x="{x + w / 2}" y="{y + h / 2 - 3}" text-anchor="middle" class="t12 b">{e(t1)}</text><text x="{x + w / 2}" y="{y + h / 2 + 13}" text-anchor="middle" class="t11 mut">{e(t2)}</text>'
    else:
        s += f'<text x="{x + w / 2}" y="{y + h / 2 + 4}" text-anchor="middle" class="t12 b">{e(t1)}</text>'
    return s


def arrow(x1, y1, x2, y2, n, lab=None, ly=None, cls='arr'):
    s = f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" class="{cls}" marker-end="url(#ah{n})"/>'
    if lab:
        s += f'<text x="{(x1 + x2) / 2}" y="{ly if ly is not None else (y1 + y2) / 2 - 6}" text-anchor="middle" class="t10 mut">{e(lab)}</text>'
    return s


def fig_league():
    o = ['<svg viewBox="0 0 480 236" role="img" aria-label="실험 A 리그: 조합마다 여러 번 굴린 팀을 모아 서로 양쪽 자리로 붙이고, 팀 승률에서 조합 승률과 직업 몫을 읽는다">', MARK.format(n='A')]
    o.append(box(10, 30, 96, 48, '조합 35', '직업 셋 · 중복 허용'))
    o.append(arrow(106, 54, 150, 54, 'A', '굴림 R', 44))
    # 팀 풀 — 점 격자
    for r in range(5):
        for c in range(8):
            o.append(f'<circle cx="{164 + c * 13}" cy="{34 + r * 10}" r="3.2" class="dot-mut"/>')
    o.append(f'<circle cx="{164 + 3 * 13}" cy="{34 + 2 * 10}" r="4.6" class="dot-acc"/>')
    o.append('<text x="209" y="98" text-anchor="middle" class="t11 mut">팀 35 × R</text>')
    o.append(arrow(268, 54, 318, 54, 'A', '다음 K팀', 44))
    o.append(box(320, 30, 150, 48, '양쪽 자리로 한 번씩', '공격 · 수비 바꿔 2판'))
    o.append(arrow(395, 78, 395, 118, 'A'))
    o.append(box(300, 120, 170, 44, '팀 승률 (시간 초과 0.5)'))
    o.append(arrow(300, 142, 250, 142, 'A'))
    o.append(box(10, 120, 238, 44, '조합 승률 · 직업 몫 β · 있음/없음'))
    o.append('<text x="10" y="196" class="t11">읽는 것 — 판에 실제로 섞인 굴림(등급 · 장비 · 스킬 · 마스터리)째로</text>')
    o.append('<text x="10" y="214" class="t11">조합 · 직업 · 갈래가 얼마나 이기나</text>')
    o.append('</svg>')
    return ''.join(o)


def fig_swap():
    o = ['<svg viewBox="0 0 480 236" role="img" aria-label="실험 B 한 칸 바꾸기: 팀 하나에서 한 칸만 후보마다 바꿔 같은 기준 상대와 같은 시드로 붙이고 차이를 읽는다">', MARK.format(n='B')]
    for i, lab in enumerate(['영웅', '바꿀 칸', '영웅']):
        cls = 'bx-acc' if i == 1 else 'bx'
        o.append(f'<rect x="{14 + i * 62}" y="28" width="54" height="54" rx="8" class="{cls}"/><text x="{41 + i * 62}" y="60" text-anchor="middle" class="t11 b">{lab}</text>')
    for k, lab in enumerate(['빈 칸 · 기준', '후보 1', '후보 2', '…', '후보 n']):
        o.append(f'<rect x="80" y="{92 + k * 24}" width="58" height="20" rx="4" class="chip{"-base" if k == 0 else ""}"/><text x="109" y="{106 + k * 24}" text-anchor="middle" class="t10">{lab}</text>')
    o.append('<line x1="103" y1="82" x2="103" y2="92" class="arr"/>')
    o.append(arrow(200, 56, 300, 56, 'B', '같은 시드 · 양쪽 자리', 46))
    o.append(box(302, 30, 168, 52, '기준 상대 16팀', '고정 · 전열 수 넷에서 넷씩'))
    o.append(arrow(386, 82, 386, 130, 'B'))
    o.append(box(250, 132, 220, 52, 'Δ 승률 · Δ HP 마진', '후보 − 기준 (짝 비교)'))
    o.append('<text x="160" y="206" class="t11">나머지 두 영웅 · 장비 · 시드를 그대로 두고</text>')
    o.append('<text x="160" y="224" class="t11">칸 하나만 바꾼다 — 인과를 그 칸에 묶는다</text>')
    o.append('</svg>')
    return ''.join(o)


def fig_matrix():
    o = ['<svg viewBox="0 0 480 236" role="img" aria-label="실험 C 상성 판: 조합 대 조합 승률 판으로 한 조합이 모두를 이기는지 가위바위보인지 본다">']
    vals = [[50, 62, 71, 58, 66, 74], [38, 50, 57, 61, 52, 69], [29, 43, 50, 64, 38, 55], [42, 39, 36, 50, 61, 47], [34, 48, 62, 39, 50, 58], [26, 31, 45, 53, 42, 50]]
    x0, y0, cw = 70, 34, 26
    for i in range(6):
        o.append(f'<text x="{x0 - 8}" y="{y0 + i * cw + 17}" text-anchor="end" class="t10 mut">조합 {"ABCDEF"[i]}</text>')
        o.append(f'<text x="{x0 + i * cw + 13}" y="{y0 - 8}" text-anchor="middle" class="t10 mut">{"ABCDEF"[i]}</text>')
        for j in range(6):
            v = vals[i][j]; d = (v - 50) / 50
            fill = 'var(--pos)' if d > 0 else 'var(--neg)'
            op = 0 if v == 50 else min(0.9, 0.15 + abs(d) * 1.8)
            o.append(f'<rect x="{x0 + j * cw}" y="{y0 + i * cw}" width="{cw - 2}" height="{cw - 2}" rx="2" fill="{fill}" fill-opacity="{op:.2f}" class="cellb"/>')
    o.append(f'<rect x="{x0 - 2}" y="{y0 - 2}" width="{6 * cw + 2}" height="{cw + 2}" rx="3" class="hl"/>')
    o.append('<text x="250" y="52" class="t11 b">한 줄이 전부 파랑 = 지배</text>')
    o.append('<text x="250" y="70" class="t11 mut">A 가 누구에게나 이긴다 → 결함 후보</text>')
    o.append('<text x="250" y="104" class="t11 b">파랑 · 빨강이 돌아가며 = 상성</text>')
    o.append('<text x="250" y="122" class="t11 mut">B &gt; D &gt; E &gt; B 처럼 고리가 서면 건강</text>')
    o.append('<text x="250" y="156" class="t11 b">칸 = 두 조합 굴림 짝 × 양쪽</text>')
    o.append('<text x="250" y="174" class="t11 mut">35 × 35 (자기 포함 630쌍)</text>')
    o.append('<text x="10" y="214" class="t11">예시 값 — 그림 설명용이다 (측정값 아님)</text>')
    o.append('</svg>')
    return ''.join(o)


def form_glyph(x, y, nf, label):
    s = f'<text x="{x + 30}" y="{y - 6}" text-anchor="middle" class="t11 b">{label}</text>'
    front = list(range(nf)); back = list(range(3 - nf))
    # 위 줄 = 전열(상대 쪽) · 아래 줄 = 후열
    for i, _ in enumerate(front):
        cx = x + 30 + (i - (nf - 1) / 2) * 18
        s += f'<circle cx="{cx:.1f}" cy="{y + 10}" r="6" class="dot-ink"/>'
    for i, _ in enumerate(back):
        cx = x + 30 + (i - (len(back) - 1) / 2) * 18
        s += f'<circle cx="{cx:.1f}" cy="{y + 32}" r="6" class="dot-ring"/>'
    return s


def fig_formcard():
    o = ['<svg viewBox="0 0 480 236" role="img" aria-label="실험 D 진형 곱하기 카드: 진형 넷마다 그 진형에서 걸리는 카드가 다르니 진형과 카드를 한 쌍으로 재고 같은 진형의 빈 칸과 비교한다">']
    o.append('<text x="10" y="18" class="t10 mut">● 전열   ○ 후열   (위 = 상대 쪽)</text>')
    xs = [10, 128, 246, 364]
    labs = [(3, '3'), (2, '2-1'), (1, '1-2'), (0, '0-3')]
    cards = [['결사돌진', '배수진', '추격진'], ['방패진', '학익진', '후방 의무대'], ['선봉 방벽', '정밀 사격', '수호자'], ['산개 대형', '집중포화', '신속 전개']]
    for (nf, lab), x, cs in zip(labs, xs, cards):
        o.append(form_glyph(x + 20, 46, nf, lab))
        for k, c in enumerate(cs):
            o.append(f'<rect x="{x + 6}" y="{98 + k * 22}" width="94" height="18" rx="4" class="chip"/><text x="{x + 53}" y="{111 + k * 22}" text-anchor="middle" class="t10">{c}</text>')
    o.append('<rect x="10" y="170" width="460" height="26" rx="5" class="seg"/>')
    o.append('<text x="240" y="187" text-anchor="middle" class="t11">어느 진형이든 — 공격 4 · 계략 3 · 사기 2 · 지원 1 · 진형(조건 없음) 4</text>')
    o.append('<text x="10" y="220" class="t11">한 단위 = (진형, 카드) · 비교 기준 = 같은 진형의 빈 칸</text>')
    o.append('</svg>')
    return ''.join(o)


# ───────────────────────── 그림 3 — 조합 35 × 지점 여섯 ─────────────────────────
def hm_cell(x, y, w, h, v, tip, scale=0.5):
    d = v - 0.5
    a = abs(d) / scale
    op = 0 if a < 0.1 else 0.22 if a < 0.2 else 0.42 if a < 0.4 else 0.66 if a < 0.6 else 0.88
    fill = 'var(--pos)' if d > 0 else 'var(--neg)'
    strong = ' strong' if op >= 0.66 else ''
    return (f'<g class="hmc{strong}"><title>{e(tip)}</title><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="2" class="cellb"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="2" fill="{fill}" fill-opacity="{op}"/>'
            f'<text x="{x + w / 2}" y="{y + h / 2 + 4}" text-anchor="middle" class="t11 num">{pct(v)}</text></g>')


def fig_comps():
    comps = list(S['bronze']['compAll'].keys())
    groups = [(3, '전열 직업 셋 — 4'), (2, '전열 둘 · 후열 하나 — 9'), (1, '전열 하나 · 후열 둘 — 12'), (0, '후열 직업만 — 10 (AI 짜기는 HP 가 가장 큰 하나를 전열로)')]
    LX, CX, CW, RH = 12, 236, 64, 22
    rows = []
    y = 74
    for nf, lab in groups:
        rows.append(('g', lab, y)); y += 26
        for c in comps:
            if sum(1 for x in c.split('+') if x in FRONT) == nf:
                rows.append(('c', c, y)); y += RH
        y += 6
    H = y + 10
    o = [f'<svg viewBox="0 0 640 {H}" role="img" aria-label="직업 조합 35개를 전열 직업 수로 묶고, 측정 지점 여섯에서의 결투 승률을 칸마다 적었다">']
    # 머리 — 구간 띠 + 지점
    for ph, a, b, lab in [(1, 0, 3, '초반'), (2, 3, 5, '중반'), (3, 5, 6, '후반')]:
        o.append(f'<rect x="{CX + a * CW}" y="10" width="{(b - a) * CW - 2}" height="20" rx="3" class="ph{ph}"/><text x="{CX + (a + b) * CW / 2 - 1}" y="24" text-anchor="middle" class="t11 b pht{ph}">{lab}</text>')
    for k, t in enumerate(TIERS):
        o.append(f'<text x="{CX + k * CW + CW / 2 - 1}" y="48" text-anchor="middle" class="t11 b">Lv{TLV[t]}</text><text x="{CX + k * CW + CW / 2 - 1}" y="62" text-anchor="middle" class="t10 mut">{TKO[t]}</text>')
    for kind, val, y in rows:
        if kind == 'g':
            o.append(f'<text x="{LX}" y="{y + 16}" class="t11 b acc">{e(val)}</text><line x1="{LX}" y1="{y + 22}" x2="{CX + 6 * CW - 2}" y2="{y + 22}" class="lane"/>')
            continue
        cs = val.split('+')
        for i, c in enumerate(cs):
            o.append(f'<circle cx="{LX + 6 + i * 15}" cy="{y + 11}" r="5.5" fill="{CVAR[c]}"/>')
        o.append(f'<text x="{LX + 52}" y="{y + 15}" class="t11">{e(comp_ko(val))}</text>')
        for k, t in enumerate(TIERS):
            v = S[t]['compAll'][val]
            o.append(hm_cell(CX + k * CW, y + 1, CW - 2, RH - 3, v, f'{comp_ko(val)} · Lv{TLV[t]} {TKO[t]} · 승률 {pct(v, 1)}%'))
    o.append('</svg>')
    return '\n'.join(o)


# ───────────────────────── 그림 4 — 직업 몫 β 선 ─────────────────────────
def fig_beta():
    W, H = 660, 300
    X0, X1, Y0, Y1 = 64, 540, 26, 250
    xs = [X0 + i * (X1 - X0) / 5 for i in range(6)]
    ymax = 0.30
    y = lambda v: Y1 - v / ymax * (Y1 - Y0)
    o = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="직업마다 영웅 하나의 몫이 측정 지점 여섯에서 어떻게 움직이는지. 마법사는 전직 뒤 오르고 사제는 내내 바닥이다">']
    for ph, a, b in [(1, 0, 2), (2, 3, 4), (3, 5, 5)]:
        xa = (xs[a] + xs[a - 1]) / 2 if a > 0 else X0 - 20
        xb = (xs[b] + xs[b + 1]) / 2 if b < 5 else X1 + 20
        o.append(f'<rect x="{xa:.1f}" y="{Y0 - 6}" width="{xb - xa:.1f}" height="{Y1 - Y0 + 6}" class="phbg{ph}"/>')
    for v in [0, 0.1, 0.2, 0.3]:
        o.append(f'<line x1="{X0 - 20}" y1="{y(v):.1f}" x2="{X1 + 20}" y2="{y(v):.1f}" class="grid"/><text x="{X0 - 26}" y="{y(v) + 4:.1f}" text-anchor="end" class="t11 mut num">{v:.1f}</text>')
    fair = 1 / 6
    o.append(f'<line x1="{X0 - 20}" y1="{y(fair):.1f}" x2="{X1 + 20}" y2="{y(fair):.1f}" class="ref"/><text x="{X0 - 16}" y="{y(fair) - 5:.1f}" class="t10 mut">고른 몫 1/6</text>')
    for i, t in enumerate(TIERS):
        o.append(f'<text x="{xs[i]:.1f}" y="{Y1 + 20}" text-anchor="middle" class="t11 b">Lv{TLV[t]}</text><text x="{xs[i]:.1f}" y="{Y1 + 34}" text-anchor="middle" class="t10 mut">{TKO[t]}</text>')
    ends = []
    for c in CLS:
        vals = [S[t]['beta'][c] for t in TIERS]
        pts = ' '.join(f'{xs[i]:.1f},{y(v):.1f}' for i, v in enumerate(vals))
        o.append(f'<polyline points="{pts}" fill="none" stroke="{CVAR[c]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>')
        for i, v in enumerate(vals):
            o.append(f'<g class="pt"><title>{CKO[c]} · Lv{TLV[TIERS[i]]} · 영웅 하나의 몫 {v:.3f}</title><circle cx="{xs[i]:.1f}" cy="{y(v):.1f}" r="9" fill="transparent"/><circle cx="{xs[i]:.1f}" cy="{y(v):.1f}" r="4" fill="{CVAR[c]}" class="ring"/></g>')
        ends.append([y(vals[-1]), c, vals[-1]])
    ends.sort()
    for k in range(1, len(ends)):
        if ends[k][0] - ends[k - 1][0] < 14:
            ends[k][0] = ends[k - 1][0] + 14
    for yy, c, v in ends:
        o.append(f'<text x="{X1 + 28}" y="{yy + 4:.1f}" class="t12 b">{CKO[c]} <tspan class="mut num">{v:.2f}</tspan></text>')
    o.append('</svg>')
    return '\n'.join(o)


# ───────────────────────── 그림 5 — 전직 갈래 몫 ─────────────────────────
def fig_branch():
    TT = ['platinum', 'diamond', 'champion']
    LX, BX, BW = 12, 200, 340
    vmax = 0.35
    bx = lambda v: BX + max(0, v) / vmax * BW
    y = 46; rows = []
    for cls, brs in BR:
        rows.append(('g', cls, y)); y += 22
        for bid, bko in brs:
            rows.append(('b', (bid, bko), y)); y += 30
        y += 4
    H = y + 30
    o = [f'<svg viewBox="0 0 640 {H}" role="img" aria-label="전직 갈래 열다섯의 영웅 하나 몫을 Lv35, Lv45, Lv50 에서 막대로. 썬더 메이지가 가장 크고 몽크가 가장 작다">']
    for k, (t, lab) in enumerate([('platinum', 'Lv35'), ('diamond', 'Lv45'), ('champion', 'Lv50')]):
        o.append(f'<rect x="{BX + k * 92}" y="10" width="14" height="10" rx="2" class="br{k + 1}"/><text x="{BX + k * 92 + 20}" y="19" class="t11">{lab}</text>')
    for v in [0, 0.1, 0.2, 0.3]:
        o.append(f'<line x1="{bx(v):.1f}" y1="34" x2="{bx(v):.1f}" y2="{H - 24}" class="grid"/><text x="{bx(v):.1f}" y="{H - 8}" text-anchor="middle" class="t10 mut num">{v:.1f}</text>')
    o.append(f'<line x1="{bx(1 / 6):.1f}" y1="34" x2="{bx(1 / 6):.1f}" y2="{H - 24}" class="ref"/><text x="{bx(1 / 6) + 4:.1f}" y="42" class="t10 mut">고른 몫 1/6</text>')
    for kind, val, yy in rows:
        if kind == 'g':
            o.append(f'<circle cx="{LX + 5}" cy="{yy + 10}" r="5" fill="{CVAR[val]}"/><text x="{LX + 16}" y="{yy + 15}" class="t11 b">{CKO[val]}</text>')
            continue
        bid, bko = val
        o.append(f'<text x="{LX + 16}" y="{yy + 15}" class="t11">{e(bko)}</text>')
        for k, t in enumerate(TT):
            v = S[t]['adv'][bid]['beta']; n = S[t]['adv'][bid]['n']
            o.append(f'<g><title>{bko} · Lv{TLV[t]} · 몫 {v:.3f} · 영웅 {n}명</title><rect x="{BX}" y="{yy + 2 + k * 8}" width="{max(1.5, bx(v) - BX):.1f}" height="6" rx="2" class="br{k + 1}"/></g>')
        last = S['champion']['adv'][bid]['beta']
        o.append(f'<text x="{bx(max(S[t]["adv"][bid]["beta"] for t in TT)) + 6:.1f}" y="{yy + 15}" class="t10 mut num">{last:.2f}</text>')
    o.append('</svg>')
    return '\n'.join(o)


# ───────────────────────── 그림 6 — 스킬 칸 사다리 ─────────────────────────
def fig_slots():
    o = ['<svg viewBox="0 0 900 300" role="img" aria-label="영웅 하나의 스킬 칸이 구간마다 어떻게 열리고, 칸마다 바꿔 볼 후보가 몇 개인지">']
    cols = [(150, '초반 · Lv1~29', 1), (400, '중반 · Lv30~49', 2), (650, '후반 · Lv50 + 별', 3)]
    for x, lab, ph in cols:
        o.append(f'<rect x="{x}" y="10" width="230" height="26" rx="4" class="ph{ph}"/><text x="{x + 115}" y="28" text-anchor="middle" class="t12 b pht{ph}">{lab}</text>')
    rowsY = [(56, '고유 칸'), (118, '배운 칸'), (180, '전직 칸'), (242, '패시브')]
    for y, lab in rowsY:
        o.append(f'<text x="136" y="{y + 30}" text-anchor="end" class="t12 b">{lab}</text>')
    cells = {
        (0, 0): ('직업 풀에서 하나 (굴림)', '후보 45 · 직업마다 6~10'),
        (1, 0): ('그대로 · 책으로 레벨', '같은 후보 · 단계 (책 겹치기)'),
        (2, 0): ('그대로 · 끝 단계', '책 단계 9 까지'),
        (0, 1): ('Lv10 부터 · 아무 직업의 책', '제 직업 9 + 남의 직업 25~27 = 34~36'),
        (1, 1): ('그대로', '타격 · 회복 · 소환은 제 무기라야 나간다'),
        (2, 1): ('그대로', ''),
        (0, 2): ('잠김', 'Lv30 · 도서관 5랭크 · 50000골드'),
        (1, 2): ('갈래 3 중 하나 → 스킬 3 중 하나', '트리 한 줄 5점 = 21가지 · 공통 줄 5점 = 21가지'),
        (2, 2): ('같은 칸 · 포인트 50점', '마스터리와 한 지갑 — 다 못 채운다'),
        (0, 3): ('마스터리 T1~T3', '죄종 탭 · 직업 탭 · 줄마다 5점'),
        (1, 3): ('+ T4 셋 중 하나', '직업 5 × 3 · 죄종 7 × 3'),
        (2, 3): ('+ 별 ★1~5 (능력치 +1씩)', 'AI 차림에 없다 — 도구 필요'),
    }
    for (ci, ri), (a, b) in cells.items():
        x = cols[ci][0]; y = rowsY[ri][0]
        locked = a == '잠김'
        o.append(f'<rect x="{x}" y="{y}" width="230" height="52" rx="6" class="{"bx-lock" if locked else "bx"}"/>')
        o.append(f'<text x="{x + 10}" y="{y + 21}" class="t12 b">{e(a)}</text><text x="{x + 10}" y="{y + 40}" class="t10 mut">{e(b)}</text>')
    o.append('</svg>')
    return '\n'.join(o)


# ───────────────────────── 그림 7 — 카드 × 진형 Δ ─────────────────────────
def fig_cards():
    if not CS:
        return '<p class="note">카드 예비 측정이 아직 없다.</p>'
    tiers = [t for t in ['gold', 'champion'] if t in CS]
    LX, CX, CW, RH, GAP = 12, 190, 54, 20, 24
    y = 82; rows = []
    for tag, ids in CARD_TAG:
        rows.append(('g', tag, y)); y += 22
        for c in ids:
            rows.append(('c', c, y)); y += RH
        y += 4
    H = y + 12
    W = CX + len(tiers) * (4 * CW + GAP) + 10
    o = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="작전 카드 스물여섯 장을 진형 넷에서 한 장씩 들었을 때 빈 칸 대비 승률 차이. 점은 카드가 걸리지 않아 결과가 같았던 칸">']
    for ti, t in enumerate(tiers):
        x0 = CX + ti * (4 * CW + GAP)
        ph = TPH[t]
        o.append(f'<rect x="{x0}" y="10" width="{4 * CW - 2}" height="20" rx="3" class="ph{ph}"/><text x="{x0 + 2 * CW}" y="24" text-anchor="middle" class="t11 b pht{ph}">Lv{TLV[t]} · {TKO[t]}</text>')
        for k, (nf, lab) in enumerate(FORM):
            o.append(f'<text x="{x0 + k * CW + CW / 2 - 1}" y="50" text-anchor="middle" class="t11 b">{lab}</text>')
            o.append(f'<text x="{x0 + k * CW + CW / 2 - 1}" y="66" text-anchor="middle" class="t10 mut num">기준 {pct(CS[t]["formBase"][str(nf)])}</text>')
    for kind, val, yy in rows:
        if kind == 'g':
            o.append(f'<text x="{LX}" y="{yy + 15}" class="t11 b acc">{e(val)}</text>')
            continue
        o.append(f'<text x="{LX + 8}" y="{yy + 14}" class="t11">{e(CARD_KO[val])}</text>')
        for ti, t in enumerate(tiers):
            x0 = CX + ti * (4 * CW + GAP)
            for k, (nf, lab) in enumerate(FORM):
                d = CS[t]['delta'][val][str(nf)]; same = CS[t]['sameAsBase'][val][str(nf)]
                xx = x0 + k * CW
                if same >= 0.999:
                    o.append(f'<g><title>{CARD_KO[val]} · 진형 {lab} · Lv{TLV[t]} · 안 걸림 (빈 칸과 결과가 같다)</title><rect x="{xx}" y="{yy + 1}" width="{CW - 2}" height="{RH - 3}" rx="2" class="cellb"/><circle cx="{xx + CW / 2 - 1}" cy="{yy + RH / 2 - 0.5}" r="2" class="dot-mut"/></g>')
                    continue
                a = abs(d) / 0.15
                op = 0 if a < 0.1 else 0.22 if a < 0.2 else 0.42 if a < 0.4 else 0.66 if a < 0.7 else 0.88
                fill = 'var(--pos)' if d > 0 else 'var(--neg)'
                strong = ' strong' if op >= 0.66 else ''
                o.append(f'<g class="hmc{strong}"><title>{CARD_KO[val]} · 진형 {lab} · Lv{TLV[t]} · 빈 칸 대비 {d * 100:+.1f}%p</title><rect x="{xx}" y="{yy + 1}" width="{CW - 2}" height="{RH - 3}" rx="2" class="cellb"/>'
                         f'<rect x="{xx}" y="{yy + 1}" width="{CW - 2}" height="{RH - 3}" rx="2" fill="{fill}" fill-opacity="{op}"/>'
                         f'<text x="{xx + CW / 2 - 1}" y="{yy + RH / 2 + 3.5}" text-anchor="middle" class="t10 num">{d * 100:+.0f}</text></g>')
    o.append('</svg>')
    return '\n'.join(o)


# ───────────────────────── 표 ─────────────────────────
def tier_table():
    h = ['<table class="dt"><thead><tr><th>지점</th><th>판 수</th><th>초당 판<br><span class="mut">페이지 하나</span></th><th>판 길이<br><span class="mut">중앙 · 90%</span></th><th>시간 초과</th>'
         '<th>공격 쪽 승률</th><th>자리 바꿔도<br>같은 승자</th><th>조합이 정하는 몫</th><th>반쪽 일치 r<br><span class="mut">굴림 4 대 4</span></th><th>조합 승률 폭</th></tr></thead><tbody>']
    for t in TIERS:
        s = S[t]
        h.append(f'<tr><td><b>Lv{s["lv"]}</b> {TKO[t]}</td><td class="num">{s["nFights"]:,}</td><td class="num">{s["fps"]:.0f}</td><td class="num">{s["secMed"]:.1f}초 · {s["secP90"]:.1f}초</td>'
                 f'<td class="num">{s["timeout"] * 100:.1f}%</td><td class="num">{s["attackerWin"] * 100:.1f}%</td><td class="num">{s["sideIndependent"] * 100:.0f}%</td>'
                 f'<td class="num">{s["compShare"] * 100:.0f}%</td><td class="num">{s["splitHalfR"]:.2f}</td><td class="num">{pct(s["compSpread"][0])} ~ {pct(s["compSpread"][1])}%</td></tr>')
    h.append('</tbody></table>')
    return ''.join(h)


def presence_table():
    h = ['<table class="dt"><thead><tr><th>직업</th>' + ''.join(f'<th>Lv{TLV[t]}</th>' for t in TIERS) + '</tr></thead><tbody>']
    for c in CLS:
        cells = []
        for t in TIERS:
            a, b = S[t]['presence'][c]
            d = (a - b) * 100
            cls = 'pos' if d >= 5 else 'neg' if d <= -5 else ''
            cells.append(f'<td class="num {cls}">{d:+.0f}<span class="mut sm"> · 몫 {S[t]["dealtShare"][c] * 100:.0f}%</span></td>')
        h.append(f'<tr><td><span class="sw" style="background:{CVAR[c]}"></span>{CKO[c]}</td>{"".join(cells)}</tr>')
    h.append('</tbody></table>')
    return ''.join(h)


def rank_line():
    r = S['_rankStability']
    seq = ' · '.join(f'{TLV[a]}→{TLV[b]} <b class="num">{r[f"{a}->{b}"]:.2f}</b>' for a, b in zip(TIERS, TIERS[1:]))
    return seq + f' · <b>5→50 <span class="num">{r["bronze->champion"]:.2f}</span></b>'


# ───────────────────────── 페이지 ─────────────────────────
TOTAL = sum(S[t]['nFights'] for t in TIERS) + sum(v['n'] * 16 for v in CS.values())
TPL = (Path(__file__).resolve().parent / 'page_tpl.html').read_text(encoding='utf-8')
out = (TPL.replace('%%TIMELINE%%', fig_timeline()).replace('%%LEAGUE%%', fig_league()).replace('%%SWAP%%', fig_swap())
       .replace('%%MATRIX%%', fig_matrix()).replace('%%FORMCARD%%', fig_formcard()).replace('%%COMPS%%', fig_comps())
       .replace('%%BETA%%', fig_beta()).replace('%%BRANCH%%', fig_branch()).replace('%%SLOTS%%', fig_slots()).replace('%%CARDS%%', fig_cards())
       .replace('%%TIERTABLE%%', tier_table()).replace('%%PRESENCE%%', presence_table()).replace('%%RANK%%', rank_line())
       .replace('%%SNAP%%', e(SNAP)).replace('%%TOTAL%%', f"{TOTAL:,}"))
dst = B / 'page' / 'balance_qa.html'
dst.parent.mkdir(exist_ok=True)
dst.write_text(out, encoding='utf-8')
print('wrote', dst, len(out))

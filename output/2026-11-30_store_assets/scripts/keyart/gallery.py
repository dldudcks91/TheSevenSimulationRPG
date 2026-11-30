# -*- coding: utf-8 -*-
"""Write preview.html into the delivery folder (relative links)."""
import os, sys, glob, html
root = sys.argv[1]
def rel(p): return os.path.relpath(p, root).replace('\\', '/')
groups = [('Steam — 상점 캡슐', 'covers/steam'), ('Steam — 라이브러리', 'covers/steam_library'), ('itch.io — 커버 630×500', 'covers/itchio'), ('CrazyGames — 가로 · 세로 · 정사각', 'covers/crazygames'), ('키아트 원본 (Codex · 글자 없음)', 'keyart')]
out = ['<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>THE SEVEN — 스토어 에셋 미리보기</title><style>',
       'body{background:#14171c;color:#ddd;font:14px/1.5 "Malgun Gothic",sans-serif;margin:24px}h1{font-size:22px}h2{margin-top:36px;border-bottom:1px solid #333;padding-bottom:6px}',
       '.g{display:flex;flex-wrap:wrap;gap:22px;align-items:flex-end}.c{display:flex;flex-direction:column;gap:6px}.c img{display:block;max-width:100%;background:#000}',
       '.n{color:#9aa;font-size:12px}.thumbs{display:flex;gap:14px;align-items:flex-end;background:#1b2838;padding:12px}video{max-width:100%;background:#000}</style></head><body>',
       '<h1>THE SEVEN — 스토어 에셋 미리보기</h1><p class="n">이미지는 실제 픽셀 크기로 보인다(큰 것은 폭에 맞춰 줄임). 스팀 작은 캡슐은 상점에서 184×69 · 120×45 로 줄어 뜬다 — 아래 줄에 그 크기로 같이 놓았다.</p>']
vids = sorted(glob.glob(os.path.join(root, 'video', '*.mp4')))
if vids:
    out.append('<h2>영상</h2><div class="g">')
    for v in vids:
        out.append(f'<div class="c" style="width:{"360px" if "port" in v else "960px"}"><video src="{rel(v)}" controls preload="metadata"></video><span class="n">{html.escape(os.path.basename(v))}</span></div>')
    out.append('</div>')
for title, sub in groups:
    fs = sorted(glob.glob(os.path.join(root, sub, '*.png')) + glob.glob(os.path.join(root, sub, '*.jpg')))
    if not fs: continue
    out.append(f'<h2>{html.escape(title)}</h2><div class="g">')
    for f in fs:
        from PIL import Image
        w, h = Image.open(f).size
        disp = min(w, 1400)
        out.append(f'<div class="c" style="width:{disp}px"><img src="{rel(f)}" width="{disp}"><span class="n">{html.escape(os.path.basename(f))} · {w}×{h}</span></div>')
        if 'small_capsule' in f:
            out.append(f'<div class="c"><div class="thumbs"><img src="{rel(f)}" width="184" height="69"><img src="{rel(f)}" width="120" height="45"></div><span class="n">상점 축소 크기 184×69 · 120×45</span></div>')
    out.append('</div>')
out.append('</body></html>')
open(os.path.join(root, 'preview.html'), 'w', encoding='utf-8').write('\n'.join(out))
print('ok')

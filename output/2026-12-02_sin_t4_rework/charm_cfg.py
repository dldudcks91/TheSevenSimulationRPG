# 매혹 가르기 — 다른 시드 묶음(seed=1)에서 확률 ~0 · 2% · 4% · 6%(5랭크) · 「~0 판」이 시드 탓인지 매혹이 디버프로 걸린 탓인지 본다
import json, urllib.parse
C = [{'id': f'lust_t4_charm:{tag}', 'cell': 'sin_lust_t4_charm', 'over': {'mastery_lust_t4_charm': v}}
     for tag, v in (('cm0000', 0.00001), ('cm004', 0.004), ('cm008', 0.008), ('cm012', 0.012))]
print('n=500&seed=1&cfg=' + urllib.parse.quote(json.dumps(C, separators=(',', ':'))))

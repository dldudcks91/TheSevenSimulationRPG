# 3차 맞추기 후보 — 2차(fit.json)에서 목표(+8%)에 못 닿은 칸 · 매혹은 확률을 거의 0 으로 둔 판(부작용 가르기)도 같이
import json, urllib.parse
C = []
def c(cell, tag, **over):
    C.append({'id': f'{cell}:{tag}', 'cell': f'sin_{cell}', 'over': over})
c('envy_t4_covet', 'cv040', mastery_envy_t4_covet=0.04)
c('sloth_t4_slumber', 'sl008', mastery_sloth_t4_slumber=0.008)
c('sloth_t4_deferdeath', 'dd06s30', mastery_sloth_t4_deferdeath=0.06, mastery_t4_deferdeath_start_pct=0.3)
c('sloth_t4_deferdeath', 'dd04s30', mastery_sloth_t4_deferdeath=0.04, mastery_t4_deferdeath_start_pct=0.3)
c('sloth_t4_deferdeath', 'dd06s20', mastery_sloth_t4_deferdeath=0.06, mastery_t4_deferdeath_start_pct=0.2)
c('sloth_t4_deferdeath', 'dd10s20', mastery_sloth_t4_deferdeath=0.1, mastery_t4_deferdeath_start_pct=0.2)
c('lust_t4_charm', 'cm0000', mastery_lust_t4_charm=0.00001)
c('lust_t4_charm', 'cm004', mastery_lust_t4_charm=0.004)
c('lust_t4_charm', 'cm008', mastery_lust_t4_charm=0.008)
c('lust_t4_intoxicate', 'ix24', mastery_lust_t4_intoxicate=0.24)
c('pride_t4_laststand', 'ls15', mastery_pride_t4_laststand=0.15)
print('n=500&cfg=' + urllib.parse.quote(json.dumps(C, separators=(',', ':'))))

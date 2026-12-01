# tools/capital.py render가 블렌더 안에서 부르는 스크립트: 원본 .blend의 카메라 그대로 해상도만 4배로 렌더한다.
# 원본은 EEVEE로 렌더했지만 화면 장치가 없는 곳에서도 돌도록 Cycles(CPU)로. 색이 달라지는 것은 capital.py가 원본 그림 색으로 되돌린다.
import sys
import bpy

s = bpy.context.scene
s.render.resolution_percentage = 400
s.render.film_transparent = True
s.render.engine = 'CYCLES'
s.cycles.device = 'CPU'
s.cycles.samples = 96
s.view_settings.view_transform = 'Filmic' if 'Filmic' in [i.identifier for i in type(s.view_settings).bl_rna.properties['view_transform'].enum_items] else 'AgX'
s.render.filepath = sys.argv[-1]
bpy.ops.render.render(write_still=True)

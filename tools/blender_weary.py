# Blender 안에서 돈다(tools/weary_walk.py가 부른다): blender -b <FLARE 부위>.blend --python tools/blender_weary.py -- OUT DIRS SHADOW
# 역병 엔딩의 「짐을 진 걸음」 8장(설계: docs/superpowers/specs/2026-12-11-plague-ending-void-design.md, 처음: 2026-12-09-plague-ending-walk-design.md):
#   다리 = 원본 달리기(프레임 5~12)를 STRIDE만큼 섞은 걸음, 상체 = 허리를 축으로 짐에 눌린 듯 크게 숙이고 고개는 들어 앞을 본다,
#   두 팔 = 조금 앞으로 무겁게 늘어져 거의 흔들리지 않는다. 무기는 들지 않는다(사용자 2026-12-09).
#   예전 「지친 걸음」(고개를 떨군 종종걸음)은 LEAN=24 HEAD=30 STRIDE=0.42 ARMSW=0.22 ARMF=0 — 혼나고 집 가는 아이 같다는 의견(사용자 2026-12-11)으로 바꿨다.
# DENOISE=0: OpenImageDenoise가 없는 Blender(우분투 패키지 등)에서 — 그만큼 SAMPLES를 올린다.
# 원본 렌더 무대(FLARE art_src: 카메라·해 셋·RenderPlatform)를 그대로 쓰고 Cycles로 굽는다(이 PC의 Blender 5.3은 배경 모드 EEVEE가 죽는다).
# 방향 d = FLARE 방향 번호(시트 줄): 받침대를 +45°×(d+1) 돌린다(원본 render8dirs.py와 반대로 돌아야 원본 그림과 맞는다 — 확인함).
# 발이 땅에 닿게 할 때 뼈대를 옮기면 묶이지 않은 정점이 늘어나므로 카메라·그림자판을 내린다.
import bpy, sys, os
from math import radians
from mathutils import Quaternion, Vector, Matrix

out, dirs, shadow = sys.argv[-3], [int(x) for x in sys.argv[-2].split(',')], sys.argv[-1] == '1'
E = lambda k, v: float(os.environ.get(k, v))
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.cycles.samples = int(E('SAMPLES', 24))
s.cycles.device = 'CPU'
s.cycles.use_denoising = os.environ.get('DENOISE', '1') != '0'
s.render.film_transparent = True
s.render.resolution_percentage = 100
s.render.resolution_x = s.render.resolution_y = 700  # 원본 그림 크기의 2배(합성 때 반으로)

# 재질: 옛 재질은 색만 남아 있다 — 몸(Invis)은 가림막, 쇠는 반짝이게. 밝기 분포는 합성 때 원본 그림에 맞춘다
for m in bpy.data.materials:
    nt = m.node_tree
    if nt is None:
        continue
    outs = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL']
    if m.name == 'Invis':
        h = nt.nodes.new('ShaderNodeHoldout')
        for o in outs: nt.links.new(h.outputs[0], o.inputs[0])
        continue
    p = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if p is None:
        continue
    for o in outs: nt.links.new(p.outputs[0], o.inputs[0])
    c = m.diffuse_color
    steel = 'Steel' in m.name or 'Chain' in m.name or 'Plate' in m.name
    k = 5.0 if steel else 0.8
    p.inputs['Base Color'].default_value = (min(c[0] * k, 1), min(c[1] * k, 1), min(c[2] * k, 1), 1)
    p.inputs['Metallic'].default_value = 0.0
    p.inputs['Roughness'].default_value = 0.1 if steel else 0.6
    p.inputs['Specular IOR Level'].default_value = 1.0 if steel else 0.3
w = bpy.data.worlds[0] if bpy.data.worlds else bpy.data.worlds.new('W')
s.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.2, 0.2, 0.22, 1)
for o in bpy.data.objects:
    if o.type == 'LIGHT':
        o.data.energy *= 2.3
    if o.name == 'ShadowPlane':
        o.hide_render = not shadow
        o.is_shadow_catcher = True
    if o.parent_type == 'BONE':  # 손에 붙은 무기·방패
        o.hide_render = True

arm = bpy.data.objects['MaleArm']
pb = arm.pose.bones
names = [b.name for b in pb]
LEG = ('Thigh', 'Shin', 'Foot', 'Toes')
STRIDE = E('STRIDE', 0.62)
run = []
for f in range(5, 13):
    s.frame_set(f)
    run.append({n: pb[n].rotation_quaternion.copy() for n in names})
s.frame_set(1)
stance1 = {n: (pb[n].location.copy(), pb[n].rotation_quaternion.copy()) for n in names}
arm.animation_data.action = None
ID = Quaternion()
AW = arm.matrix_world.to_3x3().normalized().copy()  # 받침대를 돌리기 전 아마추어 방향: 앞(-Y)·위(+Z)는 이 틀(캐릭터 기준)로 말한다


def mix(a, b, t):  # 가까운 쪽으로 섞는다(q와 -q는 같은 회전)
    return a.slerp(b if a.dot(b) >= 0 else -b, t)


def wdir(v):  # 세계 방향 → 아마추어 공간
    return (AW.inverted() @ Vector(v)).normalized()


def upd():
    bpy.context.view_layer.update()


def turn(n, axis_world, deg, pivot=None):  # 뼈를 pivot(기본 머리) 둘레로 세계 축 기준 회전 — 아이들도 따라간다
    p = pb[n]
    M = p.matrix.copy()
    h = M.translation.copy() if pivot is None else pivot.copy()
    R = Matrix.Rotation(radians(deg), 4, wdir(axis_world))
    p.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ M
    upd()


def aim(n, dir_world):  # 뼈(머리→꼬리 = 로컬 Y)가 세계 방향을 가리키게
    p = pb[n]
    M = p.matrix.copy()
    h = M.translation.copy()
    cur = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    q = cur.rotation_difference(wdir(dir_world))
    p.matrix = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ M
    upd()


def foot_z():
    mw = arm.matrix_world
    return min((mw @ pb[n].tail).z for n in names if n.startswith(('Foot', 'Toes')))


def nrm(*v):
    return Vector(v).normalized()


for n in names:  # 대기 자세 1장의 땅 높이 = 원본 그림과 같은 발 기준
    pb[n].location, pb[n].rotation_quaternion = stance1[n]
upd()
GROUND = foot_z()


def pose(k):
    for n in names:
        pb[n].location = (0, 0, 0)
        pb[n].rotation_quaternion = ID
    for n in names:
        if n == 'Hip' or n.startswith(LEG):
            pb[n].rotation_quaternion = mix(ID, run[k][n], STRIDE)
    upd()
    # 오른다리가 앞일수록 +(앞 = 세계 -Y)
    tr = AW @ (pb['Thigh.Right'].matrix.to_3x3() @ Vector((0, 1, 0)))
    tl = AW @ (pb['Thigh.Left'].matrix.to_3x3() @ Vector((0, 1, 0)))
    sw = max(-1, min(1, (tl.y - tr.y) / 2 * 3))
    # 상체: 허리(Back 꼬리)를 축으로 숙이고 걸음마다 살짝 기우뚱 — 골반은 되돌려 다리는 곧게
    waist = pb['Back'].tail.copy()
    for ax, deg in (((1, 0, 0), E('LEAN', 30)), ((0, 1, 0), 3 * sw)):
        turn('Back', ax, deg, waist)
        turn('Hip', ax, -deg, waist)
    turn('Head', (1, 0, 0), E('HEAD', -26))  # 숙인 상체를 되받아 얼굴이 앞을 본다
    # 두 팔: 조금 앞으로 무겁게 늘어져, 반대쪽 다리와 함께 아주 조금만 흔들린다
    A, F = E('ARMSW', 0.06), E('ARMF', 0.12)
    aim('Upperarm.Left', nrm(0.12, -A * sw - F, -1))
    aim('Forearm.Left', nrm(0.06, -A * sw - 0.15 - F, -1))
    aim('Hand.Left', nrm(0.03, -0.1, -1))
    aim('Upperarm.Right', nrm(-0.12, A * sw - F, -1))
    aim('Forearm.Right', nrm(-0.06, A * sw - 0.15 - F, -1))
    aim('Hand.Right', nrm(-0.03, -0.1, -1))


# 무릎 꿇고 기도(POSE=pray, 빛 루트 엔딩): 0 = 대기 첫 장 → 두 무릎을 꿇으며 손을 모은다 → PRAY_N-1 = 꿇은 채 멈춤(흔들리지 않는다)
PRAY_N = 5


def two_bone(up, lo, target, pole):  # 어깨→팔꿈치→손목이 target(아마추어 공간)에 닿게, 팔꿈치는 pole 쪽으로
    S0 = pb[up].head.copy()
    a, b = pb[up].length, pb[lo].length
    d = min((target - S0).length, (a + b) * 0.999)
    u = (target - S0).normalized()
    v = (pole - pole.dot(u) * u).normalized()
    ca = max(-1, min(1, (a * a + d * d - b * b) / (2 * a * d)))
    sa = (1 - ca * ca) ** 0.5
    E1 = S0 + a * (ca * u + sa * v)
    aim(up, AW @ (E1 - S0))
    aim(lo, AW @ (S0 + d * u - pb[lo].head))


def kneel_pose():
    for n in names:
        pb[n].location = (0, 0, 0)
        pb[n].rotation_quaternion = ID
    upd()
    waist = pb['Back'].tail.copy()
    turn('Back', (1, 0, 0), E('BOW', 8), waist)
    turn('Hip', (1, 0, 0), -E('BOW', 8), waist)
    for sd, x in (('Left', 1), ('Right', -1)):  # 두 무릎: 허벅지는 거의 수직(살짝 앞), 정강이는 뒤로 눕고, 발끝은 세운다
        aim(f'Thigh.{sd}', nrm(0.06 * x, -0.1, -1))
        aim(f'Shin.{sd}', nrm(0.02 * x, 1, -0.12))
        aim(f'Foot.{sd}', nrm(0, 0.35, -1))
        aim(f'Toes.{sd}', nrm(0, -0.6, -1))
    turn('Head', (1, 0, 0), E('HEAD', 26))
    fwd, up = wdir((0, -1, 0)), wdir((0, 0, 1))
    chest = (pb['Upperarm.Left'].head + pb['Upperarm.Right'].head) / 2
    clasp = chest + fwd * E('CLASP_F', 0.24) - up * E('CLASP_D', 0.16)  # 모은 손(가슴 앞)
    for sd in ('Left', 'Right'):
        side = (pb[f'Upperarm.{sd}'].head - chest).normalized()  # 그 팔 어깨 쪽
        two_bone(f'Upperarm.{sd}', f'Forearm.{sd}', clasp + side * 0.03 - up * 0.05, -up + side * 0.6 + fwd * -0.3)
        aim(f'Hand.{sd}', AW @ (up * 1.0 + fwd * 0.35 - side * 0.25))
    return {n: pb[n].rotation_quaternion.copy() for n in names}


if os.environ.get('POSE') == 'pray':
    KNEEL = kneel_pose()

    def pose(k):
        t = k / (PRAY_N - 1)
        t = t * t * (3 - 2 * t)
        for n in names:
            loc, rot = stance1[n]
            pb[n].location = loc * (1 - t)
            pb[n].rotation_quaternion = mix(rot, KNEEL[n], t)
        upd()

    def foot_z():  # 꿇으면 무릎·발끝이 땅에 닿는다
        mw = arm.matrix_world
        pts = [pb[n].tail for n in names if n.startswith(('Foot', 'Toes'))] + [pb[n].head for n in names if n.startswith('Shin')]
        return min((mw @ p).z for p in pts)

N = PRAY_N if os.environ.get('POSE') == 'pray' else 8

cam = s.camera
shadow_plane = bpy.data.objects.get('ShadowPlane') or bpy.data.objects.new('ShadowPlaneDummy', None)
platform = bpy.data.objects['RenderPlatform']
base = platform.rotation_euler[2]
cam_basis = cam.matrix_basis.copy()
for d in dirs:
    platform.rotation_euler[2] = base + radians(45) * (d + 1)
    cam.matrix_basis = cam_basis
    upd()
    cam_m, sp_m = cam.matrix_world.copy(), shadow_plane.matrix_world.copy()
    for k in range(N):
        cam.matrix_world, shadow_plane.matrix_world = cam_m, sp_m
        pose(k)
        dz = GROUND - foot_z()
        for o in (cam, shadow_plane):
            m = o.matrix_world.copy()
            m.translation.z -= dz
            o.matrix_world = m
        upd()
        s.render.filepath = f'{out}_{d}_{k}.png'
        bpy.ops.render.render(write_still=True)

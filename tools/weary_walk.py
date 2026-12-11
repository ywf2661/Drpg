"""역병 엔딩의 「짐을 진 걸음」 시트(직업별): black_<직업>_walk.png/.json — 역병의 왕 모습으로 등은 짐에 눌려 굽고 고개는 들어 앞을 보며 걷는다. 무기 없음.
설계: docs/superpowers/specs/2026-12-11-plague-ending-void-design.md(처음: 2026-12-09-plague-ending-walk-design.md)

FLARE 원본 그림에는 걷기가 없어서(달리기만) 원본 3D 파일(flare-game art_src/characters/hero/*.blend, CC-BY-SA 3.0 / GPL — 원본 그림과 같은 출처)을
받아 Blender로 직접 굽는다(tools/blender_weary.py). 부위(발·다리·손·몸통·머리)마다 따로 굽고 원본 그림처럼 겹친다.
옛 재질은 색만 남아 질감이 다르므로, 부위마다 밝기 분포를 그 부위의 원본 그림(대기·달리기)에 맞춘 뒤 역병 물들이기(guard_knight.plague)를 한다.

    python tools/weary_walk.py render [직업…]   # Blender로 굽기(오래 걸린다: 부위 하나 64장). 이미 구운 장은 건너뛴다
    python tools/weary_walk.py bake [직업…]     # 겹치기·물들이기·시트로 묶기
    python tools/weary_walk.py pray-bake         # 구운 기도 장을 주인공 레이어 시트(hit 줄 빈 칸)와 hero.json(pray)에 넣는다
    python tools/weary_walk.py pray-render       # 빛 루트 엔딩의 무릎 꿇고 기도: 모든 직업·장비 단계의 몸 부위(27개)를 굽는다(blender_weary.py POSE=pray)
직업: hero(기사) wizard ranger necromancer. Blender 경로는 BLENDER 환경 변수(기본: Program Files의 최신 Blender).
리눅스 우분투 패키지 Blender(노이즈 제거 없음): BLENDER=/usr/bin/blender DENOISE=0 SAMPLES=40 python tools/weary_walk.py render
"""
import glob
import json
import os
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

import sprites as S
from guard_knight import plague

GEAR = 4  # 역병의 왕 변신 그림(black_forms)과 같은 옷 단계
SLOTS = ('feet', 'legs', 'hands', 'chest', 'head')
SRC = S.CACHE / 'flare_src'  # 받은 .blend
OUT = S.CACHE / 'weary'      # 구운 장(부위_방향_프레임.png, 700px)
PRAY_DIR = S.CACHE / 'pray'  # 무릎 꿇고 기도하는 장(부위_방향_프레임.png, 5장: 대기 → 꿇음)
ART = f'https://raw.githubusercontent.com/flareteam/flare-game/{S.COMMIT}/art_src/characters/hero/'
WALK_MS = 1500  # 8장 한 바퀴(달리기 533ms의 세 배쯤 — 짐이 무거워 느리다)
PLACE = (78, 114)  # 700px 렌더를 반으로 줄여 FLARE 합성 캔버스(512, 발 = FOOT)에 놓는 자리(원본 대기 그림과 맞춰 잰 값)


def parts(cls):
    """게임 슬롯 → FLARE 원본 이름(@물들이기 포함): 몸통·머리·발은 한 장, 아래(lower)는 다리+손"""
    table = S.CLASS_SHEETS[cls][0]
    legs, hands = table['lower'][GEAR - 1]
    return {'feet': table['feet'][GEAR - 1][0], 'legs': legs, 'hands': hands, 'chest': table['chest'][GEAR - 1][0], 'head': table['head'][GEAR - 1][0]}


def blend_of(name):
    """원본 그림 이름 → 3D 파일 이름: 물들이기(@necro)·다른 색(_alt1/_alt2)은 같은 모형"""
    b = name.split('@')[0].replace('_alt1', '').replace('_alt2', '')
    return {'head_short': 'male_head1', 'head_bald': 'male_head2'}.get(b, b)  # 맨머리는 3D 원본 이름이 다르다(머리카락 있는 쪽이 head1)


def blender():
    if os.environ.get('BLENDER'):
        return os.environ['BLENDER']
    found = sorted(glob.glob(r'C:\Program Files\Blender Foundation\Blender *\blender.exe'))
    assert found, 'Blender를 찾지 못했다 — BLENDER 환경 변수로 경로를 준다'
    return found[-1]


def fetch_blend(b):
    path = SRC / f'{b}.blend'
    if not path.exists():
        SRC.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(ART + f'{b}.blend', path)
    return path


def render(classes):
    blends = {blend_of(n) for cls in classes for n in parts(cls).values()}
    feet = {blend_of(parts(cls)['feet']) for cls in classes}  # 그림자는 발 부위에만(원본도 발 그림에 그림자가 있다)
    bake_all(blends, feet, OUT, 8, {})


def all_tiers():
    """모든 직업·모든 장비 단계의 몸 부위 3D 파일(무기·방패 제외)과 그중 발"""
    blends, feet = set(), set()
    for table, _ in S.CLASS_SHEETS.values():
        for slot in ('feet', 'lower', 'chest', 'head'):
            for names in table[slot]:
                blends |= {blend_of(n) for n in names}
                if slot == 'feet':
                    feet |= {blend_of(n) for n in names}
    return blends, feet


def bake_all(blends, feet, out, n, env):
    exe = blender()
    jobs = []
    for b in sorted(blends):
        for dirs in ('0,1', '2,3', '4,5', '6,7'):
            if all((out / f'{b}_{d}_{k}.png').exists() for d in map(int, dirs.split(',')) for k in range(n)):
                continue
            jobs.append((b, dirs, b in feet))
    out.mkdir(parents=True, exist_ok=True)
    print(f'{len(jobs)}개 일감', flush=True)

    def run(job):
        b, dirs, shadow = job
        r = subprocess.run([exe, '-b', str(fetch_blend(b)), '--python', str(S.ROOT / 'tools' / 'blender_weary.py'), '--', str(out / b), dirs, '1' if shadow else '0'],
                           capture_output=True, text=True, encoding='utf-8', errors='replace', env={**os.environ, **env})
        ok = r.returncode == 0 and 'Traceback' not in r.stdout + r.stderr
        print(b, dirs, 'ok' if ok else 'FAIL\n' + (r.stdout + r.stderr)[-1500:], flush=True)

    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(run, jobs))


REF = {}


def ref(name):
    """원본 부위 그림(대기·달리기, 8방향)의 밝기 분포(불투명한 곳)"""
    if name not in REF:
        sh, L = S.sheet(f'avatar/male/{name}'), []
        for d in range(8):
            for anim, n in (('stance', 4), ('run', 8)):
                for k in range(0, n, 2):
                    c = Image.new('RGBA', (S.CANVAS, S.CANVAS))
                    sh.draw(c, anim, k, d)
                    a = np.asarray(c).astype(np.float32) / 255
                    L.append((0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2])[a[..., 3] > 0.8])
        REF[name] = np.sort(np.concatenate(L))
    return REF[name]


def match(im, name):
    """밝기 순위를 원본 분포에 맞춘다(색은 비율로 따라간다). 반투명(그림자)은 그대로"""
    a = np.asarray(im).astype(np.float32) / 255
    m = a[..., 3] > 0.8
    if not m.any():
        return im
    L = 0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2]
    r = ref(name)
    order = np.argsort(np.argsort(L[m]))
    tgt = r[(order * (len(r) - 1) / max(len(order) - 1, 1)).astype(int)]
    k = np.ones_like(L)
    k[m] = tgt / np.maximum(L[m], 1e-3)
    a[..., :3] = np.clip(a[..., :3] * k[..., None], 0, 1)
    return Image.fromarray((a * 255).astype(np.uint8), 'RGBA')


def placed(b, d, k, out=OUT):
    im = Image.open(out / f'{b}_{d}_{k}.png').convert('RGBA')
    im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
    c = Image.new('RGBA', (S.CANVAS, S.CANVAS))
    c.alpha_composite(im, PLACE)
    return c


def match_rgb(im, name):
    """match의 색 판: R·G·B를 따로 원본 분포에 맞춘다 — 다른 색(_alt)·물들이기(@necro)도 원본 색을 따라간다"""
    if name not in REF_RGB:
        sh, L = S.sheet(f'avatar/male/{name}'), []
        for d in range(8):
            for anim, n in (('stance', 4), ('run', 8)):
                for k in range(0, n, 2):
                    c = Image.new('RGBA', (S.CANVAS, S.CANVAS))
                    sh.draw(c, anim, k, d)
                    a = np.asarray(c).astype(np.float32) / 255
                    L.append(a[..., :3][a[..., 3] > 0.8])
        REF_RGB[name] = np.sort(np.concatenate(L), axis=0)
    a = np.asarray(im).astype(np.float32) / 255
    m = a[..., 3] > 0.8
    if not m.any():
        return im
    r = REF_RGB[name]
    for ch in range(3):
        v = a[..., ch][m]
        order = np.argsort(np.argsort(v))
        a[..., ch][m] = r[(order * (len(r) - 1) / max(len(order) - 1, 1)).astype(int), ch]
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGBA')


REF_RGB = {}
PRAY_N, PRAY_MS = 5, 2000  # 대기 → 꿇음 5장, 천천히(급하게 꿇지 않게)


def pray_bake():
    """무릎 꿇고 기도를 직업·몸 부위·장비 단계마다 주인공 레이어 시트(<직업>_<부위>_<단계>.png)의 hit 줄 빈 칸에 넣고
    hero.json에 pray(col = hit 프레임 수)를 더한다. 시트가 이미 4096px 높이라 줄을 더할 수 없다.
    무기·방패 레이어는 그 칸이 비어 있어 꿇으면 무기가 사라진다(내려놓은 것으로)."""
    info = json.loads((S.SHEETS / 'hero.json').read_text(encoding='utf-8'))
    x0, y0, x1, y1 = S.hero_bbox(S.hero_layers())
    cw, ch = info['cell']
    hit = info['anims']['hit']
    col = hit['frames']
    assert col + PRAY_N <= info['cols']
    for cls, (table, _) in S.CLASS_SHEETS.items():
        for slot in ('feet', 'lower', 'chest', 'head'):
            for t, names in enumerate(table[slot]):
                path = S.SHEETS / f'{cls}_{slot}_{t + 1}.png'
                sheet = Image.open(path).convert('RGBA')
                slots = ['body'] if len(names) == 1 else S.LOWER_SLOTS
                for d, dname in enumerate(S.DIRS):
                    order = ['body'] if len(names) == 1 else [x for x in S.LAYER_ORDER[dname].split() if x in slots]
                    for k in range(PRAY_N):
                        c = Image.new('RGBA', (S.CANVAS, S.CANVAS))
                        for x in order:
                            n = names[slots.index(x)]
                            c.alpha_composite(match_rgb(placed(blend_of(n), d, k, PRAY_DIR), n))
                        cell = c.crop((x0, y0, x1, y1)).resize((cw, ch), Image.LANCZOS)
                        cell.putalpha(cell.getchannel('A').point(lambda v: 255 if v > S.ALPHA_CUT else 0))
                        sheet.paste(cell, ((col + k) * cw, (hit['row'] + d) * ch))
                sheet.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(path, optimize=True)
                print(path.name, flush=True)
    info['anims']['pray'] = {'row': hit['row'], 'col': col, 'frames': PRAY_N, 'ms': PRAY_MS, 'loop': 'play_once'}
    (S.SHEETS / 'hero.json').write_text(json.dumps(info, indent=2) + '\n', encoding='utf-8')


def bake(cls):
    names = parts(cls)
    frames = {}
    for d, dname in enumerate(S.DIRS):
        order = [s for s in S.LAYER_ORDER[dname].split() if s in SLOTS]
        for k in range(8):
            c = Image.new('RGBA', (S.CANVAS, S.CANVAS))
            for slot in order:
                c.alpha_composite(plague(match(placed(blend_of(names[slot]), d, k), names[slot])))
            bb = c.getbbox() or (S.FOOT[0], S.FOOT[1], S.FOOT[0] + 1, S.FOOT[1] + 1)
            frames[('move', d, k)] = (c.crop(bb), bb[:2])
            if k == 0:
                frames[('stance', d, 0)] = frames[('move', d, 0)]
    meta = {'stance': (1, 800, 'looped'), 'move': (8, WALK_MS, 'looped')}
    S.pack(f'black_{cls}_walk', frames, meta, S.SCALE, 8)


def main():
    cmd, classes = sys.argv[1], sys.argv[2:] or list(S.CLASS_SHEETS)
    if cmd == 'pray-bake':
        pray_bake()
    if cmd == 'pray-render':  # 무릎 꿇고 기도(빛 루트 엔딩): 모든 장비 단계의 몸 부위를 PRAY_DIR에 굽는다
        bake_all(*all_tiers(), PRAY_DIR, 5, {'POSE': 'pray'})
    if cmd in ('render', 'all'):
        render(classes)
    if cmd in ('bake', 'all'):
        for cls in classes:
            bake(cls)


if __name__ == '__main__':
    main()

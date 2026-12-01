# 3막 왕도 그림: 건물 카드 시트(건물마다 capital_<이름>.png/json, 4방향 = 4줄)와 바닥 돌 질감(tiles/floor_capital.png).
# 원본은 tools/art/capital/<이름>_<방향 0~3>.png (`python tools/capital.py import`가 ~/Downloads의 받은 묶음에서 꺼내 온다):
#   Isometric Building Pack(성당·대장간·병영 — CC-BY-SA 3.0, 각 LICENSE), isometric_buildings(집 셋 — CC-BY-SA 3.0, CREDITS),
#   building_pack_03(키 큰 집·저택·헛간 — OpenGameArt CC0), FLARE_Bridge(돌바닥 — OpenGameArt CC0).
# `python tools/capital.py render`: 작은 렌더(128~192px)라 키우면 흐린 성당·대장간·병영을 원본 .blend(tools/art/capital/*.blend)로 4배 다시 렌더해
#   <이름>_0_hd.png로 둔다(블렌더 필요, capital_blend.py). 색·명암은 원본 그림에서, 잔 디테일만 새 렌더에서 가져와 합친다(Cycles 색이 쨍해서).
# 크기: 건물이 차지하는 n×n 칸의 마름모 가로(n × 42.43px, tools/sprites.py TILE_SCALE)에 그림 가로를 맞춘다.
# 기준점 = 그림 아래 끝에서 가로/4 위(바닥 마름모의 가운데). 게임은 그 점을 건물 칸들의 가운데에 세운다.
import glob
import json
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'tools/art/capital'
OUT = ROOT / 'src/assets/sprites'
TILES = ROOT / 'src/assets/tiles'
TILE = 42.43  # 1칸 마름모 가로(px)
ALPHA_CUT = 96
# 이름: 칸 수(n×n). sim/capitalmap.ts BUILDINGS와 같아야 한다
SIZE = {'church': 11, 'smith': 6, 'barracks': 7, 'house1': 5, 'house2': 5, 'house3': 5, 'tall': 5, 'manor': 6, 'shed': 3}
DIRS = ['45', '135', '225', '315']
SOURCES = {  # 이름: (zip, 방향별 경로 틀)
    'church': ('church.zip', 'church/renders/idle/{}/000.png', DIRS),
    'smith': ('weaponsmith.zip', 'weaponsmith/renders/idle/{}/000.png', DIRS),
    'barracks': ('barracks.zip', 'barracks/renders/idle/{}/000.png', DIRS),
    'house1': ('isometric_buildings.zip', 'render/house_1_{}_cloudy.png', 'abcd'),
    'house2': ('isometric_buildings.zip', 'render/house_2_{}_cloudy.png', 'abcd'),
    'house3': ('isometric_buildings.zip', 'render/house_3_{}_cloudy.png', 'abcd'),
    'tall': ('building_pack_03_single.zip', 'building_1/128x64_cloudy/b1_128x64_cloudy_0{}.png', '0123'),
    'manor': ('building_pack_03_single.zip', 'building_2/128x64_cloudy/b2_128x64_cloudy_0{}.png', '0123'),
    'shed': ('building_pack_03_single.zip', 'building_3/128x64_cloudy/b3_128x64_cloudy_0{}.png', '0123'),
}
BLENDS = {'church': ('church.zip', 'church/church.blend'), 'smith': ('weaponsmith.zip', 'weaponsmith/weaponsmith.blend'), 'barracks': ('barracks.zip', 'barracks/barracks.blend')}  # 0번 방향(45°)만 — 맵이 쓰는 방향
BLUR = 6  # 합칠 때 원본 색을 쓰는 덩어리 크기(새 렌더 px)
LICENSES = [('church.zip', 'church/LICENSE.txt', 'LICENSE_church.txt'), ('weaponsmith.zip', 'weaponsmith/LICENSE.txt', 'LICENSE_weaponsmith.txt'), ('weaponsmith.zip', 'weaponsmith/FORGE CREDITS.txt', 'CREDITS_forge.txt'), ('barracks.zip', 'barracks/LICENSE.txt', 'LICENSE_barracks.txt'), ('isometric_buildings.zip', 'CREDITS.txt', 'CREDITS_isometric_buildings.txt')]


def grab(dl: Path):
    ART.mkdir(parents=True, exist_ok=True)
    for name, (zf, pat, ds) in SOURCES.items():
        z = zipfile.ZipFile(dl / zf)
        for k, d in enumerate(ds):
            (ART / f'{name}_{k}.png').write_bytes(z.read(pat.format(d)))
    for zf, src, dst in LICENSES:
        (ART / dst).write_bytes(zipfile.ZipFile(dl / zf).read(src))
    for name, (zf, src) in BLENDS.items():
        (ART / f'{name}.blend').write_bytes(zipfile.ZipFile(dl / zf).read(src))
    (ART / 'floor_stone.png').write_bytes(zipfile.ZipFile(dl / 'FLARE_Bridge.zip').read('sf_cleanstone_floor.png'))
    print('가져옴:', ART)


def render():
    blender = next(iter(sorted(glob.glob('C:/Program Files/Blender Foundation/Blender*/blender.exe'))), 'blender')
    for name in BLENDS:
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'r.png'
            subprocess.run([blender, '-b', str(ART / f'{name}.blend'), '--python', str(ROOT / 'tools/capital_blend.py'), '--', str(out)], check=True, capture_output=True)
            new = Image.open(out).convert('RGBA')
        old = Image.open(ART / f'{name}_0.png').convert('RGBA').resize(new.size, Image.LANCZOS)
        n = np.asarray(new.convert('RGB'), dtype=np.float32)
        detail = n - np.asarray(new.convert('RGB').filter(ImageFilter.GaussianBlur(BLUR)), dtype=np.float32)
        base = np.asarray(old.convert('RGB').filter(ImageFilter.GaussianBlur(BLUR / 2)), dtype=np.float32)
        hd = Image.fromarray(np.clip(base + detail * 0.9, 0, 255).astype(np.uint8)).convert('RGBA')
        hd.putalpha(old.getchannel('A'))  # 모양은 원본 그대로(새 렌더는 바닥판까지 그린다)
        hd.save(ART / f'{name}_0_hd.png')
        print(f'{name}: {new.size} 다시 렌더')


def building(name: str):
    frames = []
    for k in range(4):
        hd = ART / f'{name}_{k}_hd.png'
        im = Image.open(hd if hd.exists() else ART / f'{name}_{k}.png').convert('RGBA')
        im = im.crop(im.getbbox())
        s = SIZE[name] * TILE / im.width
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        im.putalpha(im.getchannel('A').point(lambda v: 255 if v > ALPHA_CUT else 0))
        frames.append((im, (im.width / 2, im.height - im.width / 4)))
    left = max(a[0] for _, a in frames)
    right = max(im.width - a[0] for im, a in frames)
    up = max(a[1] for _, a in frames)
    down = max(im.height - a[1] for im, a in frames)
    cw, ch = round(left + right), round(up + down)
    sheet = Image.new('RGBA', (cw, ch * 4))
    for row, (im, (ax, ay)) in enumerate(frames):
        sheet.alpha_composite(im, (round(left - ax), row * ch + round(up - ay)))
    sheet.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(OUT / f'capital_{name}.png', optimize=True)
    info = {'cell': [cw, ch], 'anchor': [round(left), round(up)], 'ppm': 30, 'cols': 1, 'rows': 4, 'anims': {f'd{k}': {'row': k, 'frames': 1, 'ms': 1000, 'loop': 'play_once'} for k in range(4)}}
    (OUT / f'capital_{name}.json').write_text(json.dumps(info, indent=2) + '\n', encoding='utf-8')
    print(f'{name}: cell {cw}x{ch}')


def floor():
    # 512px 돌바닥 = 4m(4×4칸). 칸 (x, z)는 (x&3) + 4(z&3)번 조각을 써서 벽돌이 칸 사이로 이어진다(render.ts). 16칸 띠
    im = Image.open(ART / 'floor_stone.png').convert('RGB')
    h = im.width // 4
    strip = Image.new('RGB', (32 * 16, 32))
    for k in range(16):
        x, z = k % 4, k // 4
        strip.paste(im.crop((x * h, z * h, x * h + h, z * h + h)).resize((32, 32), Image.LANCZOS), (32 * k, 0))
    strip.save(TILES / 'floor_capital.png', optimize=True)
    print('floor_capital.png')


if __name__ == '__main__':
    if sys.argv[1:2] == ['render']:
        render()
    elif sys.argv[1:2] == ['import']:
        grab(Path(sys.argv[2]) if len(sys.argv) > 2 else Path.home() / 'Downloads')
    else:
        for n in SIZE:
            building(n)
        floor()

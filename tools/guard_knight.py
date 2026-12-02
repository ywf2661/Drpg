"""3막 근위대장 그림: 주인공 기사 레이어(hero_<레이어>_<단계>.png)를 게임과 같은 순서(hero_layers.json)로 겹쳐 raid_guard 시트를 굽는다.
사용자 2026-12-02: 도형으로 만든 3D 근위대장은 움직임이 어색하다 → 기사 외형에 근위대장다운 옷(왕실 파랑 판금·방패)을 입힌다.
물들이기는 src/render/sprites.ts tinted()와 같다: 'color' 합성(명암은 그대로, 색상·채도만) → 같은 색으로 TINT_LIFT만큼 screen → 원래 투명도.

    python tools/guard_knight.py
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SP = ROOT / 'src' / 'assets' / 'sprites'
TINT_LIFT = 0.3
GEAR = {'feet': 4, 'lower': 4, 'chest': 4, 'off': 4, 'head': 4, 'main': 3}  # 판금 4단계, 장검
COLOR = {'chest': (34, 52, 128), 'off': (34, 52, 128)}  # 왕실 남색 겉옷·방패(투구·다리 판금·장화·칼은 쇠빛 그대로)


def lum(c):
    return 0.3 * c[..., 0] + 0.59 * c[..., 1] + 0.11 * c[..., 2]


def set_lum(c, l):  # W3C 합성 SetLum + ClipColor
    c = c + (l - lum(c))[..., None]
    L = lum(c)[..., None]
    n, x = c.min(-1, keepdims=True), c.max(-1, keepdims=True)
    c = np.where(n < 0, L + (c - L) * L / np.maximum(L - n, 1e-6), c)
    c = np.where(x > 1, L + (c - L) * (1 - L) / np.maximum(x - L, 1e-6), c)
    return c


def tint(im, rgb):
    a = np.asarray(im.convert('RGBA')).astype(np.float32) / 255
    src = np.broadcast_to(np.array(rgb, np.float32) / 255, a[..., :3].shape)
    out = set_lum(src.copy(), lum(a[..., :3]))  # 'color': 색상·채도는 칠한 색, 명암은 그림
    out = 1 - (1 - out) * (1 - src * TINT_LIFT)  # screen을 TINT_LIFT만큼
    return Image.fromarray((np.concatenate([np.clip(out, 0, 1), a[..., 3:]], -1) * 255).astype(np.uint8), 'RGBA')


def main():
    info = json.loads((SP / 'hero.json').read_text(encoding='utf-8'))
    order = json.loads((SP / 'hero_layers.json').read_text(encoding='utf-8'))
    layers = {l: Image.open(SP / f'hero_{l}_{n}.png').convert('RGBA') for l, n in GEAR.items()}
    layers = {l: tint(im, COLOR[l]) if l in COLOR else im for l, im in layers.items()}
    w, ch = info['cols'] * info['cell'][0], info['cell'][1]
    out = Image.new('RGBA', (w, info['rows'] * ch))
    for r in range(info['rows']):
        for l in order[r % 8]:
            strip = layers[l].crop((0, r * ch, w, (r + 1) * ch))
            out.alpha_composite(strip, (0, r * ch))
    out.save(SP / 'raid_guard.png', optimize=True)
    (SP / 'raid_guard.json').write_text(json.dumps(info, indent=2) + '\n', encoding='utf-8')
    print('raid_guard:', out.size)


if __name__ == '__main__':
    main()

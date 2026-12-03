"""3막 근위대장 그림: 주인공 기사 레이어(hero_<레이어>_<단계>.png)를 게임과 같은 순서(hero_layers.json)로 겹쳐 시트 둘을 굽는다.
  npc_guard  — 사람일 때(퍼레이드·잔치·도망 행렬·웨이브 3): 남색 겉옷·방패, 쇠빛 판금, 장검.
  raid_guard — 역병에 꺾인 뒤(레이드 보스): 검게 썩은 판금, 이음매·날이 핏빛으로 달아오른다, 큰 도끼.
  black_knight — 2회차 역병 루트의 「역병의 왕」 변신(sim/blight.ts): 같은 썩은 판금에 방패 없이 길다란 검은 검(날은 검고 날끝만 붉게).
    양손으로 쥐는 동작은 아직 없다(주인공 동작은 한 손 검) — 손이 비는 쪽은 그대로 둔다.
사용자 2026-12-02: 도형으로 만든 3D 근위대장은 움직임이 어색하다 → 기사 외형에 옷을 입힌다. 변한 뒤엔 전과 확 달라 보이게.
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
LOOKS = {
    'npc_guard': ({'feet': 4, 'lower': 4, 'chest': 4, 'off': 4, 'head': 4, 'main': 3},  # 판금 4단계, 장검
                  {'chest': (34, 52, 128), 'off': (34, 52, 128)}),  # 왕실 남색 겉옷·방패(투구·다리 판금·장화·칼은 쇠빛 그대로)
    'raid_guard': ({'feet': 4, 'lower': 4, 'chest': 4, 'off': 4, 'head': 4, 'main': 'axe'}, 'plague'),
    'black_knight': ({'feet': 4, 'lower': 4, 'chest': 4, 'head': 4, 'main': 'caliburx'}, 'black'),  # 방패 없음
}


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


def plague(im):
    """역병: 검보랏빛으로 썩은 쇠 — 어두운 데는 더 검게, 밝은 이음매·날은 핏빛으로 달아오른다"""
    a = np.asarray(im.convert('RGBA')).astype(np.float32) / 255
    L = lum(a[..., :3])[..., None]
    rot = np.array([0.16, 0.1, 0.17], np.float32) * (0.3 + L * 1.4)  # 썩은 쇠
    hot = np.clip((L - 0.55) / 0.3, 0, 1)  # 밝던 곳일수록 붉게
    out = rot * (1 - hot) + np.array([0.95, 0.18, 0.1], np.float32) * hot
    return Image.fromarray((np.concatenate([np.clip(out, 0, 1), a[..., 3:]], -1) * 255).astype(np.uint8), 'RGBA')


def blade(im):
    """검은 검: 날은 검은 쇠, 가장 밝던 날끝·홈만 붉게"""
    a = np.asarray(im.convert('RGBA')).astype(np.float32) / 255
    L = lum(a[..., :3])[..., None]
    steel = np.array([0.07, 0.06, 0.08], np.float32) * (0.6 + L * 1.6)
    hot = np.clip((L - 0.72) / 0.2, 0, 1)
    out = steel * (1 - hot) + np.array([0.92, 0.16, 0.12], np.float32) * hot
    return Image.fromarray((np.concatenate([np.clip(out, 0, 1), a[..., 3:]], -1) * 255).astype(np.uint8), 'RGBA')


def paint(l, im, color):
    if color == 'black':
        return blade(im) if l == 'main' else plague(im)
    if color == 'plague':
        return plague(im)
    return tint(im, color[l]) if l in color else im


def bake(name, gear, color, info, order):
    layers = {l: Image.open(SP / f'hero_{l}_{n}.png').convert('RGBA') for l, n in gear.items()}
    layers = {l: paint(l, im, color) for l, im in layers.items()}
    w, ch = info['cols'] * info['cell'][0], info['cell'][1]
    out = Image.new('RGBA', (w, info['rows'] * ch))
    for r in range(info['rows']):
        for l in (l for l in order[r % 8] if l in layers):  # 빠진 레이어(방패)는 건너뛴다
            strip = layers[l].crop((0, r * ch, w, (r + 1) * ch))
            out.alpha_composite(strip, (0, r * ch))
    out.save(SP / f'{name}.png', optimize=True)
    (SP / f'{name}.json').write_text(json.dumps(info, indent=2) + '\n', encoding='utf-8')
    print(name, out.size)


def main():
    info = json.loads((SP / 'hero.json').read_text(encoding='utf-8'))
    order = json.loads((SP / 'hero_layers.json').read_text(encoding='utf-8'))
    for name, (gear, color) in LOOKS.items():
        bake(name, gear, color, info, order)


if __name__ == '__main__':
    main()

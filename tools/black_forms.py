"""역병의 왕 변신 그림(직업별): 마법사·궁수·강령술사의 검은 기사 시트 black_<직업>.png.
기사는 tools/guard_knight.py의 black_knight(검은 판금 + 긴 검).

변신 중 평타는 긴 검 베기라, 시전·활쏘기 대신 FLARE의 '휘두르기'(swing)로 다시 뽑는다(옷은 그 직업의 4단계 그대로).
  black_wizard      — 로브·두건, 검은 큰 지팡이(붉은 보석)
  black_ranger      — 사슬 갑옷·두건, 칼처럼 휘두르는 검은 장궁
  black_necromancer — 판금·긴 치마, 큰 지팡이 끝에 낫날을 덧그린 큰 낫
물들이기는 guard_knight.py와 같다: 몸은 plague(검보랏빛 썩은 쇠, 밝던 곳은 핏빛), 무기는 blade(검은 쇠, 날끝만 붉게).
칸 배치·기준점은 주인공 레이어와 같아(hero_bbox, hero.json) 게임은 주인공 시트와 같은 UV로 읽는다(render/blightfx.ts).
사용자 2026-12-08: 역병의 왕 외형이 직업마다 같다 → 직업별로.

    python tools/black_forms.py [직업…]   (FLARE 원본은 tools/.cache에 받아 둔 것을 쓴다 — tools/sprites.py)
"""
import json
import math
import sys

import numpy as np

from PIL import Image, ImageDraw

import sprites as S
from guard_knight import blade, plague

GEAR = 4  # 옷 단계
WEAPON = {'wizard': 'greatstaff', 'ranger': 'greatbow', 'necromancer': 'greatstaff'}
SCYTHE = {'L': 84, 'curl': 30, 'W': 18}  # 낫날 길이·휘어 들어오는 깊이·밑동 너비(원본 px, SCALE 전)
GEM_RED = (235, 40, 30)


def blueish(px):
    r, g, b, a = px
    return a > 60 and b > r + 30 and b > g + 30


def scythe(c):
    """큰 지팡이 머리(파란 보석 쪽)에서 몸 바깥쪽으로 휘어 나온 낫날. 날 안쪽(베는 쪽)은 밝게 — blade가 붉게 칠한다"""
    a = c.getchannel('A')
    pts = [(x, y) for y in range(0, c.height, 2) for x in range(0, c.width, 2) if a.getpixel((x, y)) > 60]
    if len(pts) < 2:
        return c
    px = c.load()
    gem = [p for p in pts if blueish(px[p])]
    if gem:
        hx, hy = sum(p[0] for p in gem) / len(gem), sum(p[1] for p in gem) / len(gem)
    else:
        hx, hy = max(pts, key=lambda p: (p[0] - S.TORSO[0]) ** 2 + (p[1] - S.TORSO[1]) ** 2)
    bx, by = max(pts, key=lambda p: (p[0] - hx) ** 2 + (p[1] - hy) ** 2)  # 자루 끝
    ln = math.hypot(hx - bx, hy - by) or 1
    ux, uy = (hx - bx) / ln, (hy - by) / ln  # 자루 → 머리
    nx, ny = -uy, ux
    if nx * (S.TORSO[0] - hx) + ny * (S.TORSO[1] - hy) > 0:  # 날은 몸 바깥쪽으로
        nx, ny = -nx, -ny
    L, C, W = SCYTHE['L'], SCYTHE['curl'], SCYTHE['W']
    back, edge = [], []
    for k in range(13):
        t = k / 12
        x, y = hx + nx * L * t - ux * C * t * t, hy + ny * L * t - uy * C * t * t  # 날등: 바깥으로 뻗다 자루 쪽으로 휜다
        w = W * (1 - t)
        back.append((x, y))
        edge.append((x - ux * w, y - uy * w))  # 날: 자루 쪽(아래)
    d = ImageDraw.Draw(c)
    d.polygon(back + edge[::-1], fill=(84, 86, 96, 255))
    d.line(edge, fill=(240, 240, 244, 255), width=3)
    return c


def weapon(im):
    """무기: 검은 쇠(blade) — 파랗던 보석은 붉게 달아오른다"""
    a = np.asarray(im.convert('RGBA')).astype(np.int16)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    gem = (al > 60) & (b > r + 30) & (b > g + 30)
    out = np.asarray(blade(im)).copy()
    out[gem, :3] = GEM_RED
    return Image.fromarray(out, 'RGBA')


def layer_frames(cls):
    """게임 레이어 이름 → frames_of 결과(휘두르기). main = 무기(강령술사는 낫날을 덧그린다)"""
    table = S.CLASS_SHEETS[cls][0]
    out = {slot: S.frames_of(S.hero_layer(table[slot][GEAR - 1]), S.ANIMS) for slot in ('feet', 'lower', 'chest', 'head')}
    out['main'] = S.frames_of(S.hero_layer([WEAPON[cls]]), S.ANIMS)
    return out


def bake(cls, bbox, order):
    layers = layer_frames(cls)
    meta = layers['main'][1]
    frames = {}
    for key in layers['main'][0]:
        _, d, _ = key
        c = Image.new('RGBA', (S.CANVAS, S.CANVAS))
        for l in order[d]:
            if l not in layers:
                continue
            im, (x, y) = layers[l][0][key]
            part = Image.new('RGBA', (S.CANVAS, S.CANVAS))
            part.alpha_composite(im, (x, y))
            if l == 'main':
                part = weapon(scythe(part) if cls == 'necromancer' else part)
            else:
                part = plague(part)
            c.alpha_composite(part)
        bb = c.getbbox() or (S.FOOT[0], S.FOOT[1], S.FOOT[0] + 1, S.FOOT[1] + 1)
        frames[key] = (c.crop(bb), bb[:2])
    S.pack(f'black_{cls}', frames, meta, S.SCALE, 8, bbox=bbox, json_name='hero')  # 칸이 같아 hero.json 그대로


def main():
    bbox = S.hero_bbox(S.hero_layers())
    order = json.loads((S.SHEETS / 'hero_layers.json').read_text(encoding='utf-8'))
    for cls in sys.argv[1:] or WEAPON:  # 직업 이름을 주면 그것만
        bake(cls, bbox, order)


if __name__ == '__main__':
    main()

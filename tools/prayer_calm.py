"""싸우지 않는 기도하는 자(src/assets/sprites/prayer_calm.png): 원본(Hormelz 대검 기사, tools/sprites.py KNIGHT)은 늘 대검을 치켜든
전투 자세뿐이라, 검날·자루 색으로 검만 떼어 내고 같은 색·굵기의 검을 다시 얹는다.
  stance — 두 손으로 검을 땅에 짚고 고개 숙여 선 모습(1장. 건들거리지 않게 멈춘 그림)
  belt   — 검을 칼집에 넣어 왼 허리에 차고 선 모습(1장)
  move   — 허리에 차고 천천히 걷기(9장)
설계: docs/superpowers/specs/2026-12-11-light-ending-design.md. 쓰는 곳: 빛 루트 엔딩, 천막의 기도하는 자(render/props.ts)

    python tools/prayer_calm.py   (원본 zip은 tools/.cache/local/greatsword_knight — sprites.py KNIGHT 참고)
"""
import functools
import json
import math
import random

from PIL import Image, ImageChops, ImageDraw

import sprites as S

WALK_MS = 2300  # 걷기 한 바퀴(원본은 1278 — 퇴장은 차분하게)
OUTLINE = (0, 0, 2)
BLADE, HILT, CREST = (set(S.KNIGHT['palette'][k][0]) for k in (6, 4, 3))
PAL = S.knight_palette()
# 검 색은 원본 배색에서: 날(밝은·어두운), 자루(밝은·어두운), 칼집은 갑옷색
BLADE_LIGHT, BLADE_DARK = (255, 230, 140, 255), (255, 200, 96, 255)
GRIP_LIGHT, GRIP_DARK = (255, 140, 20, 255), (178, 82, 8, 255)
SHEATH_DARK, SHEATH_LIGHT = (62, 22, 24, 255), (92, 34, 32, 255)
BLACK = (*OUTLINE, 255)
# 시트 방향(0=W 1=NW 2=N 3=NE 4=E 5=SE 6=S 7=SW) → 바라보는 쪽(x 화면 오른쪽, y 화면 앞)
FACE = [(-1, 0), (-.71, -.71), (0, -1), (.71, -.71), (1, 0), (.71, .71), (0, 1), (-.71, .71)]
NEAR8 = [(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]
GROUND = (256, 262)  # 두 발 사이 땅(원본 512 칸)


@functools.lru_cache(maxsize=None)
def cells(src, d):
    base = next((S.CACHE / 'local' / S.KNIGHT['dir']).glob(f'**/GreatSwordKnight_{src}_dir{(d + 1) % 8 + 1}.png'))
    im = Image.open(base).convert('RGBA')
    return [im.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h'])) for f in (k['frame'] for k in json.loads(base.with_suffix('.json').read_text(encoding='utf-8'))['frames'])]


def recolor(im):
    im = im.copy()
    px = im.load()
    x0, y0, x1, y1 = im.getbbox()
    for y in range(y0, y1):
        for x in range(x0, x1):
            p = px[x, y]
            if p[3] and p[:3] in PAL:
                px[x, y] = PAL[p[:3]] + (p[3],)
    return im


def disarm(im):
    """원본 칸에서 검만 지운다 → (맨손 그림(원본 색), 자루를 쥔 손 자리 또는 None)"""
    im = im.copy()
    px = im.load()
    x0, y0, x1, y1 = im.getbbox()
    pts = [(x, y) for y in range(y0, y1) for x in range(x0, x1) if px[x, y][3]]
    crest = [p for p in pts if px[p][:3] in CREST]
    hx, hy = sum(p[0] for p in crest) / len(crest), min(p[1] for p in crest)
    eye = lambda p: abs(p[0] - hx) < 12 and hy <= p[1] < hy + 26  # 눈구멍이 자루와 같은 색이다
    steel = [p for p in pts if px[p][:3] in BLADE or (px[p][:3] in HILT and not eye(p))]
    # 검 축: 검날·자루 색이 가장 많이 놓이는 직선
    rnd, best = random.Random(1), (0, None)
    for _ in range(3000):
        a, b = rnd.sample(steel, 2)
        n = math.dist(a, b)
        if n < 12:
            continue
        u = ((b[0] - a[0]) / n, (b[1] - a[1]) / n)
        hit = sum(abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]) < 3.2 for p in steel)
        if hit > best[0]:
            best = (hit, (a, u))
    a, u = best[1]
    off = lambda p: abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0])
    at = lambda p: (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]
    gone = {p for p in steel if off(p) < 5}
    blade = sorted((p for p in gone if px[p][:3] in BLADE), key=at)
    if blade:  # 축을 따라 이어진 가장 긴 토막만 검날이다(허리의 밝은 장식은 남긴다)
        runs = [[blade[0]]]
        for p, q in zip(blade, blade[1:]):
            runs.append([q]) if at(q) - at(p) > 5 else runs[-1].append(q)
        blade = max(runs, key=len)
        lo, hi = at(blade[0]) - 34, at(blade[-1]) + 34
        gone = set(blade) | {p for p in gone if px[p][:3] in HILT and lo < at(p) < hi}
    grip = [p for p in gone if px[p][:3] in HILT]
    guard, hand = None, None
    if len(blade) > 25 and grip:
        s = 1 if sum(map(at, blade)) / len(blade) > sum(map(at, grip)) / len(grip) else -1
        t = min(at(p) * s for p in blade) * s
        guard, hand = ((a[0] + u[0] * k, a[1] + u[1] * k) for k in (t, t - s * 9))
    elif grip:
        hand = tuple(sum(p[k] for p in grip) / len(grip) for k in (0, 1))
    lo, hi = min(map(at, gone)), max(map(at, gone))
    clear = lambda ps: [px.__setitem__(p, (0, 0, 0, 0)) for p in ps]
    clear(gone)
    body = lambda x, y: px[x, y][3] and px[x, y][:3] != OUTLINE
    touch = lambda p, r=1: sum(1 for i in range(-r, r + 1) for j in range(-r, r + 1) if body(p[0] + i, p[1] + j))
    dark = lambda: [p for p in pts if px[p][3] and px[p][:3] == OUTLINE]
    # 검 외곽선: 축 가까이 있고 몸 색에 닿지 않는 검은 점
    for _ in range(2):
        clear([p for p in dark() if off(p) < 13 and lo - 4 < at(p) < hi + 4 and not touch(p) and touch(p, 3) < 7])
    if guard:  # 코등이: 자루와 날 사이 둘레에서 몸에 제대로 붙지 않은 검은 점
        while k := [p for p in dark() if math.dist(p, guard) < 13 and touch(p) < 2]:
            clear(k)
        clear([p for p in pts if px[p][3] and math.dist(p, guard) < 13 and sum(1 for i, j in NEAR8 if px[p[0] + i, p[1] + j][3]) < 3])
    # 검이 몸 위를 지나던 자리: 둘레가 몸이면 이웃 색으로 메운다
    for _ in range(14):
        add = []
        for x, y in pts:
            if px[x, y][3]:
                continue
            around = [px[x + i, y + j] for i, j in NEAR8 if px[x + i, y + j][3]]
            if len(around) >= 5:
                c = [k for k in around if k[:3] != OUTLINE] or around
                add.append(((x, y), max(set(c), key=c.count)))
        if not add:
            break
        for p, c in add:
            px[p] = c
    # 떨어져 나간 조각은 버린다
    left, parts = {p for p in pts if px[p][3]}, []
    while left:
        todo = [left.pop()]
        part = set(todo)
        while todo:
            x, y = todo.pop()
            for i, j in NEAR8:
                p = (x + i, y + j)
                if p in left:
                    left.remove(p)
                    part.add(p)
                    todo.append(p)
        parts.append(part)
    body_part = max(parts, key=len)
    for part in parts:
        if part is not body_part:
            clear(part)
    return im, hand


def sword(a, b, grip, sheath):
    """a 자루 끝 → b 칼끝. 검은 외곽선·날 폭 5·검은 코등이(원본 검과 같다). sheath = 갑옷색 칼집에 주황 끝장식"""
    im = Image.new('RGBA', (512, 512))
    d = ImageDraw.Draw(im)
    n = math.dist(a, b) or 1
    u = ((b[0] - a[0]) / n, (b[1] - a[1]) / n)
    at = lambda t, s: (a[0] + u[0] * t - u[1] * s, a[1] + u[1] * t + u[0] * s)
    w = 3.2 if sheath else 2.4
    dark, light = (SHEATH_DARK, SHEATH_LIGHT) if sheath else (BLADE_LIGHT, BLADE_DARK)
    d.polygon([at(grip, -w - 1.2), at(grip, w + 1.2), at(n - 7, w + .9), at(n + 1.5, 0), at(n - 7, -w - .9)], fill=BLACK)
    d.polygon([at(grip, -w), at(grip, w), at(n - 7, w - .5), at(n, 0), at(n - 7, -w + .5)], fill=dark)
    d.line([at(grip + 1, w - 1), at(n - 7, w - 1.2)], fill=light, width=1)
    if sheath:
        d.polygon([at(n - 9, -w), at(n - 9, w), at(n, 0)], fill=GRIP_DARK)
    d.line([at(-1, 0), at(grip, 0)], fill=BLACK, width=6)
    d.line([at(0, 0), at(grip, 0)], fill=GRIP_DARK, width=4)
    d.line([at(0, -.6), at(grip, -.6)], fill=GRIP_LIGHT, width=2)
    d.line([at(grip, -8), at(grip, 8)], fill=BLACK, width=4)
    return im


def stack(*layers):
    out = Image.new('RGBA', (512, 512))
    for im in layers:
        out.alpha_composite(im)
    return out


def middle(im, y0, y1):  # 몸통 가운데가 발 가운데에서 얼마나 비껴 있나
    px = im.load()
    xs = [x for y in range(y0, y1) for x in range(200, 312) if px[x, y][3]]
    return sum(xs) / len(xs) - GROUND[0] if xs else 0


def planted(d):
    bare, hand = disarm(cells('2hIdle5', d)[0])
    body, (fx, fy) = recolor(bare), FACE[d]
    if d in (1, 2) or not hand:  # 등을 보인다: 손이 몸에 가려 있다
        hand = (256 + fx * 16 + middle(bare, 200, 220) * .5, 212 + fy * 6)
    blade = sword((hand[0], hand[1] - 4), (hand[0] + fx * 2, GROUND[1] + fy * 13 + abs(fx) * 3), 15, False)
    if d in (1, 2, 3):
        return stack(blade, body)
    out = stack(body, blade)
    fist = Image.new('L', (512, 512))  # 손은 자루 위에
    ImageDraw.Draw(fist).ellipse([hand[0] - 7, hand[1] - 7, hand[0] + 7, hand[1] + 5], fill=255)
    out.paste(body, (0, 0), ImageChops.darker(fist, body.getchannel('A').point(lambda v: 255 if v else 0)))
    return out


def belted(src, d, i):
    bare, _ = disarm(cells(src, d)[i])
    fx, fy = FACE[d]
    lx, ly = fy, -fx  # 왼쪽
    hip = (middle(bare, 196, 214) + lx * 13, ly * 13, 58)
    screen = lambda x, y, z: (GROUND[0] + x, GROUND[1] + y * .5 - z * .87)
    a, b = screen(hip[0] + fx * 17, hip[1] + fy * 17, hip[2] + 13), screen(hip[0] - fx * 44, hip[1] - fy * 44, hip[2] - 36)
    blade, body = sword(a, b, math.dist(a, b) * .27, True), recolor(bare)
    return stack(blade, body) if d in (3, 4, 5) else stack(body, blade)


def main():
    fx, fy = S.KNIGHT['foot']
    crest = {PAL[c] for c in CREST}
    k = S.KNIGHT['scale'] / S.PPM
    walk = len(cells('2hWalk', 0))
    meta = {'stance': (1, 1000, 'play_once'), 'belt': (1, 1000, 'play_once'), 'move': (walk, WALK_MS, 'looped')}
    frames, heads = {}, {a: [[None] * n for _ in range(8)] for a, (n, _, _) in meta.items()}
    for d in range(8):
        for anim, (n, _, _) in meta.items():
            for i in range(n):
                im = planted(d) if anim == 'stance' else belted('2hIdle5' if anim == 'belt' else '2hWalk', d, i)
                bb = im.getbbox()
                frames[(anim, d, i)] = (im.crop(bb), (S.FOOT[0] - fx + bb[0], S.FOOT[1] - fy + bb[1]))
                px = im.load()
                top = [(x, y) for y in range(bb[1], bb[3]) for x in range(bb[0], bb[2]) if px[x, y][3] and px[x, y][:3] in crest]
                heads[anim][d][i] = [round((sum(p[0] for p in top) / len(top) - fx) * k, 3), round((fy - min(p[1] for p in top)) * k, 3)]  # 고리 자리(발 기준 m)
    S.pack('prayer_calm', frames, meta, S.KNIGHT['scale'], 8)
    (S.SHEETS / 'prayer_calm_heads.json').write_text(json.dumps(heads) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()

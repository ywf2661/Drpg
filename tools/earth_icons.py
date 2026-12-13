"""대지 탭 스킬 아이콘 넷(바위 가시·가시 길·무른 땅·땅굴벌레)을 skill_icons.png 끝에 새 줄(80~83번 칸)로 붙인다.
다른 아이콘처럼 회색 돌판(빈 칸 71번을 그대로 쓴다) 위 흰 그림 + 검은 외곽선 + 안쪽 선(면 나눔) + 그림자. 4배로 그려 줄인다.
실행: python tools/earth_icons.py (이미 붙었으면 그 줄을 다시 그린다)"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).parent.parent / 'src/assets/sprites/skill_icons.png'
PX, K, ROW = 64, 4, 10
S = PX * K
LINE = 9  # 외곽선 굵기(4배 그림에서 MaxFilter 크기, 64px로 줄이면 약 1px — 다른 아이콘과 같게)
INK = (22, 22, 22)


def spike(f, k, x, base, w, h, lean=0.0):
    # 바닥 base에서 솟은 뾰족한 바위(옆에 작은 뿔 하나). f = 흰 면, k = 안쪽 선
    top = (x + lean, base - h)
    f.polygon([(x - w, base), (x - w * 0.35, base - h * 0.55), top, (x + w * 0.45, base - h * 0.5), (x + w, base)], fill=255)
    f.polygon([(x + w * 0.5, base), (x + w * 0.95, base - h * 0.45), (x + w * 1.35, base)], fill=255)
    k.line([(x + lean * 0.8, base - h * 0.85), (x + w * 0.1, base - h * 0.45), (x - w * 0.05, base)], fill=255, width=5)  # 가운데 모서리(끝은 비워 뭉치지 않게)
    k.line([(x - w * 0.35, base - h * 0.55), (x - w * 0.45, base - h * 0.2)], fill=255, width=4)
    k.line([(x + w * 0.95, base - h * 0.45), (x + w * 0.9, base)], fill=255, width=5)


def rock_spike(f, k):
    f.rectangle((38, 196, 218, 214), fill=255)  # 땅
    spike(f, k, 122, 198, 50, 158, 8)
    for x0, x1 in [(52, 90), (160, 204)]:  # 땅이 갈라진 금
        k.line((x0, 205, (x0 + x1) // 2, 212, x1, 204), fill=255, width=4)
    for x, y, r in [(58, 150, 12), (196, 132, 11), (66, 96, 8), (206, 76, 8)]:  # 튀는 돌 조각
        f.polygon([(x - r, y), (x, y - r), (x + r, y + 3), (x - 2, y + r)], fill=255)


def spike_line(f, k):
    f.rectangle((28, 204, 228, 216), fill=255)
    for x, h, w in [(50, 58, 16), (94, 88, 21), (142, 120, 26), (194, 156, 28)]:
        spike(f, k, x, 206, w, h)


def soft_ground(f, k):
    # 무른 흙에 빠져드는 장화: 장화 아랫부분이 출렁이는 흙에 묻힌다
    f.polygon([(98, 34), (152, 34), (152, 146), (196, 158), (200, 190), (90, 190)], fill=255)
    f.rectangle((30, 160, 226, 256), fill=0)  # 흙에 묻힌 아랫부분은 지운다
    k.line([(94, 60), (156, 60)], fill=255, width=5)  # 장화 목 테
    k.line([(152, 112), (124, 112), (124, 150)], fill=255, width=4)  # 발등 주름
    for y, amp in [(172, 9), (202, 11), (230, 8)]:  # 출렁이는 흙
        pts = [(x, y + amp * math.sin(x / 18)) for x in range(36, 222, 4)]
        f.line(pts, fill=255, width=14, joint='curve')
    for x, y, r in [(58, 128, 10), (204, 118, 12), (190, 76, 7)]:  # 거품
        f.ellipse((x - r, y - r, x + r, y + r), outline=255, width=7)


def worm(f, k):
    # 땅 위 선 아래를 마디진 벌레가 기어가고, 머리 위로 가시가 땅을 뚫고 솟는다
    f.rectangle((30, 108, 226, 120), fill=255)
    pts = [(40 + t * 1.35, 178 + 30 * math.sin(t / 20 + 0.6)) for t in range(0, 92, 13)]
    for i, (x, y) in enumerate(pts):  # 꼬리에서 머리로 커지는 마디
        r = 10 + i * 2.4
        f.ellipse((x - r, y - r * 0.8, x + r, y + r * 0.8), fill=255)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):  # 마디 사이 금
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        nx, ny = -(y1 - y0), x1 - x0
        n = math.hypot(nx, ny) or 1
        k.line([(mx + nx / n * 14, my + ny / n * 14), (mx - nx / n * 14, my - ny / n * 14)], fill=255, width=4)
    hx, hy = pts[-1]
    spike(f, k, hx + 8, 110, 30, 78, 4)


def icon(plate, draw):
    fill, ink = Image.new('L', (S, S)), Image.new('L', (S, S))
    draw(ImageDraw.Draw(fill), ImageDraw.Draw(ink))
    edge = fill.filter(ImageFilter.MaxFilter(LINE))
    big = plate.resize((S, S), Image.NEAREST)
    big.paste((25, 25, 25), (8, 8), edge.filter(ImageFilter.GaussianBlur(6)).point(lambda v: int(v * 0.7)))  # 그림자
    big.paste(INK, (0, 0), edge)
    big.paste((245, 245, 245), (0, 0), fill)
    big.paste(INK, (0, 0), Image.composite(ink, Image.new('L', (S, S)), fill))  # 안쪽 선은 흰 면 안에만
    return big.resize((PX, PX), Image.BOX)  # 돌판은 4배로 늘렸다 줄이니 그대로 돌아온다


def main():
    sheet = Image.open(OUT).convert('RGB')
    if sheet.height < (ROW + 1) * PX:
        bigger = Image.new('RGB', (sheet.width, (ROW + 1) * PX))
        bigger.paste(sheet, (0, 0))
        sheet = bigger
    plate = sheet.crop((7 * PX, 8 * PX, 8 * PX, 9 * PX))  # 71번: 빈 돌판
    for c in range(8):
        sheet.paste(plate, (c * PX, ROW * PX))
    for c, draw in enumerate([rock_spike, spike_line, soft_ground, worm]):
        sheet.paste(icon(plate, draw), (c * PX, ROW * PX))
    sheet.save(OUT)
    print('->', OUT, sheet.size)


if __name__ == '__main__':
    main()

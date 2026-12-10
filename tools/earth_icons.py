"""대지 탭 스킬 아이콘 넷(바위 가시·가시 길·무른 땅·땅굴벌레)을 skill_icons.png 끝에 새 줄(80~83번 칸)로 붙인다.
다른 아이콘처럼 회색 돌판(빈 칸 71번을 그대로 쓴다) 위 흰 실루엣 + 어두운 그림자. 4배로 그려 줄인다.
실행: python tools/earth_icons.py (이미 붙었으면 그 줄을 다시 그린다)"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).parent.parent / 'src/assets/sprites/skill_icons.png'
PX, K, ROW = 64, 4, 10
S = PX * K


def spike(d, x, base, w, h, lean=0.0):
    # 바닥 base에서 솟은 뾰족한 바위(옆에 작은 뿔 하나)
    d.polygon([(x - w, base), (x - w * 0.35, base - h * 0.55), (x + lean, base - h), (x + w * 0.45, base - h * 0.5), (x + w, base)], fill=255)
    d.polygon([(x + w * 0.5, base), (x + w * 0.95, base - h * 0.45), (x + w * 1.35, base)], fill=255)


def rock_spike(d):
    spike(d, 128, 200, 52, 150, 6)
    d.rectangle((40, 200, 216, 212), fill=255)  # 땅
    for x, y, r in [(70, 150, 9), (192, 140, 8), (60, 110, 6), (205, 100, 6)]:  # 튀는 돌 조각
        d.polygon([(x - r, y), (x, y - r), (x + r, y + 2), (x - 2, y + r)], fill=255)
    for x0, x1 in [(52, 84), (172, 206)]:  # 갈라진 금
        d.line((x0, 222, (x0 + x1) // 2, 232, x1, 224), fill=255, width=6)


def spike_line(d):
    for i, (x, h, w) in enumerate([(52, 56, 18), (98, 84, 24), (150, 116, 30), (206, 152, 36)]):
        spike(d, x, 206, w, h)
    d.rectangle((24, 206, 236, 216), fill=255)


def soft_ground(d):
    # 무른 흙에 빠져드는 장화: 장화 아랫부분이 출렁이는 흙에 묻힌다
    d.polygon([(100, 30), (150, 30), (150, 150), (196, 160), (200, 190), (92, 190)], fill=255)
    d.rectangle((40, 168, 220, 256), fill=0)  # 흙에 묻힌 아랫부분은 지운다
    for y, amp in [(170, 10), (204, 12), (236, 9)]:
        pts = [(x, y + amp * math.sin(x / 20)) for x in range(26, 232, 4)]
        d.line(pts, fill=255, width=13, joint='curve')
    for x, y, r in [(60, 130, 9), (214, 120, 11), (196, 86, 6)]:  # 거품
        d.ellipse((x - r, y - r, x + r, y + r), outline=255, width=6)


def worm(d):
    # 땅 위 선 아래로 땅속을 기는 굵은 점선 길 → 끝에서 가시가 땅을 뚫고 솟는다
    d.rectangle((16, 110, 240, 122), fill=255)
    pts = [(28 + t * 1.6, 180 + 46 * math.sin(t / 24)) for t in range(0, 104)]
    for i in range(0, len(pts) - 8, 16):
        d.line(pts[i:i + 9], fill=255, width=22, joint='curve')
    spike(d, 192, 112, 40, 104, 4)


def icon(plate, draw):
    mask = Image.new('L', (S, S))
    draw(ImageDraw.Draw(mask))
    mask = mask.resize((PX, PX), Image.LANCZOS)
    out = plate.copy()
    shadow = mask.filter(ImageFilter.GaussianBlur(1.5))
    out.paste((25, 25, 25), (2, 2), shadow.point(lambda v: int(v * 0.8)))
    out.paste((245, 245, 245), (0, 0), mask)
    return out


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

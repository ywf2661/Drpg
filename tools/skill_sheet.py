"""skilliconset.png(생성 그림, 8×10 칸, 칸 크기가 고르지 않다)를 64px 정사각형 8×10 격자 skill_icons.png로 다시 짠다.
칸 안쪽을 정사각형으로 채워 줄이고, 돌판 테두리는 모든 칸에 똑같이 다시 그린다.
실행: python tools/skill_sheet.py"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

SRC = Path(__file__).parent.parent / 'src/assets/sprites/skilliconset.png'
OUT = SRC.with_name('skill_icons.png')
COLS, ROWS, PX = 8, 10, 64


def cuts(profile, n):
    """밝기 곡선에서 칸 사이 어두운 틈 n-1개를 가장 어두운 곳부터 고른다(이미 고른 틈 둘레와 가장자리는 건너뛴다)."""
    size = len(profile)
    p = np.convolve(profile, np.ones(9) / 9, 'same')
    p[:40] = p[-40:] = np.inf
    out = []
    for _ in range(n - 1):
        i = int(np.argmin(p))
        out.append(i)
        p[max(0, i - 70):i + 70] = np.inf
    return [0] + sorted(out) + [size]


def main():
    im = Image.open(SRC).convert('RGB')
    a = np.asarray(im.convert('L')).astype(float)  # 틈 찾기용 밝기
    xs, ys = cuts(a.mean(0), COLS), cuts(a.mean(1), ROWS)
    sheet = Image.new('RGB', (COLS * PX, ROWS * PX))
    for r in range(ROWS):
        for c in range(COLS):
            x0, x1, y0, y1 = xs[c] + 10, xs[c + 1] - 10, ys[r] + 10, ys[r + 1] - 10
            cell = np.asarray(im)[y0:y1, x0:x1]
            h, w = cell.shape[:2]  # 칸 안쪽을 통째로 쓰고, 짧은 쪽은 그 칸 돌판 색으로 채워 정사각형으로
            plate = np.median(cell[cell.mean(2) < 190], 0).astype(np.uint8)
            s = max(h, w)
            sq = np.empty((s, s, 3), np.uint8); sq[:] = plate
            sq[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = cell
            cell = sq
            icon = Image.fromarray(cell).resize((PX, PX), Image.LANCZOS)
            d = ImageDraw.Draw(icon)  # 돌판 테두리: 바깥 검은 줄, 위·왼쪽 밝게, 아래·오른쪽 어둡게
            d.rectangle((0, 0, PX - 1, PX - 1), outline=(28, 28, 28))
            d.line((1, 1, PX - 2, 1), fill=(170, 170, 170)); d.line((1, 1, 1, PX - 2), fill=(170, 170, 170))
            d.line((1, PX - 2, PX - 2, PX - 2), fill=(60, 60, 60)); d.line((PX - 2, 1, PX - 2, PX - 2), fill=(60, 60, 60))
            sheet.paste(icon, (c * PX, r * PX))
    sheet.save(OUT)
    print('cols', xs, 'rows', ys, '->', OUT)


if __name__ == '__main__':
    main()

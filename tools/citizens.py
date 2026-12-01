# 3막 왕도 사람들(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 1절): 걷는 사람(가마꾼·군악대)은 Flare 남자 아바타 레이어(CC-BY-SA 3.0)를
# 옷·머리 조합과 옷 색으로 바꿔 굽고(서기·걷기, 8방향, src/assets/sprites/citizen_<이름>.png/json), 서 있는 구경꾼은 Flare NPC를 더 받아 굽는다(npc_*).
#   python tools/citizens.py
# 옷 색: 회색으로 섞는 정도 + RGB 배율(tools/sprites.py witch_tint와 같은 방식). 머리·맨손은 칠하지 않는다.
import sys
from pathlib import Path
from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sprites as S  # noqa: E402

DYES = {
    'cream': (0.7, (1.15, 1.08, 0.92)), 'rose': (0.6, (1.3, 0.72, 0.78)), 'ochre': (0.55, (1.2, 0.98, 0.55)), 'teal': (0.6, (0.6, 1.05, 1.05)),
    'plum': (0.6, (0.98, 0.66, 1.15)), 'forest': (0.6, (0.66, 1.0, 0.62)), 'navy': (0.65, (0.55, 0.64, 1.12)), 'crimson': (0.5, (1.3, 0.45, 0.45)),
    'sky': (0.65, (0.78, 0.95, 1.25)), 'umber': (0.5, (0.9, 0.7, 0.55)),
}


def dye(key):
    gray, mult = DYES[key]

    def f(im, _name):
        rgb = Image.blend(im.convert('RGB'), ImageOps.grayscale(im).convert('RGB'), gray)
        rgb = Image.merge('RGB', [ch.point(lambda v, m=m: min(255, round(v * m))) for ch, m in zip(rgb.split(), mult)])
        rgb.putalpha(im.getchannel('A'))
        return rgb

    return f


S.RECOLOR.update({k: dye(k) for k in DYES})

# 이름: (몸, {슬롯: 원본[@색]}). 슬롯 = feet legs hands chest head(tools/sprites.py LAYER_ORDER)
PEOPLE = {
    # Flare 아바타의 '서기'는 전투 자세라 서 있는 구경꾼은 Flare NPC(편한 자세)로 — main()의 npc_*. 아바타는 걷는 사람만
    # 성당으로 피신하는 주민(웨이브 시작 장면 — 달리기 동작만 쓴다)
    'farmer': ('male', {'head': 'head_short', 'chest': 'cloth_shirt@cream', 'legs': 'cloth_pants@ochre', 'hands': 'default_hands', 'feet': 'cloth_sandals'}),
    'baker': ('male', {'head': 'head_bald', 'chest': 'leather_chest', 'legs': 'leather_pants', 'hands': 'default_hands', 'feet': 'leather_boots'}),
    'maid': ('female', {'head': 'head_long', 'chest': 'cloth_shirt@teal', 'legs': 'mage_skirt@sky', 'hands': 'default_hands', 'feet': 'cloth_sandals'}),
    'lady_rose': ('female', {'head': 'head_long', 'chest': 'mage_vest@rose', 'legs': 'mage_skirt@rose', 'hands': 'mage_sleeves@cream', 'feet': 'mage_boots'}),
    'widow': ('female', {'head': 'mage_hood@plum', 'chest': 'mage_vest@plum', 'legs': 'mage_skirt@plum', 'hands': 'mage_sleeves@plum', 'feet': 'mage_boots'}),
    'porter': ('male', {'head': 'head_short', 'chest': 'default_chest', 'legs': 'cloth_pants@umber', 'hands': 'default_hands', 'feet': 'cloth_sandals'}),  # 가마꾼
    'bandsman': ('male', {'head': 'plate_helm', 'chest': 'cloth_shirt@crimson', 'legs': 'cloth_pants@navy', 'hands': 'cloth_gloves@cream', 'feet': 'leather_boots'}),  # 군악대
}
WALK = 1.8  # Flare 달리기를 이만큼 느리게 돌려 걷는 것처럼


def main(only=''):
    for name, src in S.NPCS.items():
        if name in ('npc_villager3', 'npc_villager4', 'npc_guild') and only in name:
            S.pack(name, *S.frames_of({'body': src}, {'stance': 'stance'}), S.SCALE, 8)
    for name, (body, layers) in PEOPLE.items():
        if only not in name:
            continue
        frames, meta = S.frames_of({slot: f'avatar/{body}/{src}' for slot, src in layers.items()}, {'stance': 'stance', 'move': 'run'})
        n, ms, loop = meta['move']
        meta['move'] = (n, round(ms * WALK), loop)
        S.pack(f'citizen_{name}', frames, meta, S.SCALE, 8)


if __name__ == '__main__':
    main((sys.argv[1:] or [''])[0])

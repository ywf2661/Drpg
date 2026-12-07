// 2회차 국왕의 새 패턴 그림(sim/kingraid2.ts, 설계 §5-1·§7-1):
//   손아귀 — 바닥에 손바닥 그림자(예고)가 주인공을 쫓고, 국왕 손에서 검은 팔이 뻗어 그 위에 떠 있다 → 움켜쥐면 주인공이 들렸다 내리꽂힌다(흙먼지·충격파·히트스톱)
//   검은 해일 — 출발 줄에 붉은 예고선(틈 자리는 비운다) → 검은 물결 판자가 줄지어 밀려오며 물마루에서 검붉은 물보라
//   행렬 삼키기 — 쓰러진 행렬 사람(야영지 사람 그림을 눕힌다), 국왕 손에서 검은 팔이 뻗어 사람을 움켜쥐고 끌어온다. 놓치면 사람이 일어나 달아난다
// 단색 도형은 예고에만 쓴다(규칙 1). 팔은 검은 관(TubeGeometry) + 붉은 핏줄 결.
import * as THREE from 'three';
import { kingState } from '../sim/kingraid';
import { royal2, ROYAL2, type Folk } from '../sim/kingraid2';
import type { World } from '../sim/rules';
import { burst, glowAt, rnd, shockwave } from './fxkit';
import { impact, pause, rumble } from './feel';
import { scenePerson, type Person, type PersonLook } from './props';
import { KLIGHT, lightKing } from '../sim/kinglight';
import { KING_POSES, makeKingRig, mix, poseKing, REST, type KingRig } from './kingmodel';
import { streakTexture } from './fxkit';
import { plaguePhase } from './kingfx3';

export const king2Group = new THREE.Group();
export const canvasTex = (w: number, h: number, paint: (x: CanvasRenderingContext2D) => void) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
let texs: { hand: THREE.Texture; wave: THREE.Texture; vein: THREE.Texture } | null = null;
export function textures() {
  if (texs) return texs;
  // 손바닥 그림자(예고): 손바닥 + 손가락 다섯, 가장자리 붉게
  const hand = canvasTex(128, 128, (x) => {
    const draw = (fill: string, grow: number) => {
      x.fillStyle = fill;
      x.beginPath();
      x.ellipse(64, 78, 26 + grow, 30 + grow, 0, 0, Math.PI * 2);
      x.fill();
      for (const [a, len] of [[-1.15, 30], [-0.45, 44], [-0.1, 48], [0.25, 44], [0.62, 36]] as const) {
        x.save();
        x.translate(64 + Math.sin(a) * 22, 66 - Math.cos(a) * 18);
        x.rotate(a);
        x.beginPath();
        x.ellipse(0, -len / 2, 6 + grow * 0.6, len / 2 + grow * 0.5, 0, 0, Math.PI * 2);
        x.fill();
        x.restore();
      }
    };
    draw('rgba(200,20,40,0.9)', 3);
    draw('rgba(6,2,4,0.95)', 0);
  });
  // 검은 물결: 아래는 검고 짙게, 위는 말려 올라간 물마루(검붉은 거품)
  const wave = canvasTex(128, 128, (x) => {
    const g = x.createLinearGradient(0, 128, 0, 20);
    g.addColorStop(0, 'rgba(4,1,3,0.95)');
    g.addColorStop(0.7, 'rgba(12,3,8,0.9)');
    g.addColorStop(1, 'rgba(40,6,14,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(0, 128);
    for (let i = 0; i <= 16; i++) x.lineTo(i * 8, 34 + Math.sin(i * 1.7) * 10 + (i % 3) * 4);
    x.lineTo(128, 128);
    x.fill();
    x.strokeStyle = 'rgba(200,30,50,0.85)';
    x.lineWidth = 3;
    x.beginPath();
    for (let i = 0; i <= 16; i++) x[i ? 'lineTo' : 'moveTo'](i * 8, 34 + Math.sin(i * 1.7) * 10 + (i % 3) * 4);
    x.stroke();
  });
  // 팔의 결: 검은 바탕에 팔을 따라 흐르는 붉은 핏줄(가로 = 팔 길이, 세로 = 둘레)
  const vein = canvasTex(256, 64, (x) => {
    x.fillStyle = '#0a0508';
    x.fillRect(0, 0, 256, 64);
    x.strokeStyle = 'rgba(190,24,40,0.85)';
    x.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) {
      x.beginPath();
      let py = 10 + k * 20;
      x.moveTo(0, py);
      for (let px = 0; px <= 256; px += 16) x.lineTo(px, (py += Math.sin(px * 0.09 + k * 2) * 3));
      x.stroke();
    }
  });
  vein.wrapS = vein.wrapT = THREE.RepeatWrapping;
  return (texs = { hand, wave, vein });
}

const handMat = () => new THREE.MeshBasicMaterial({ map: textures().hand, transparent: true, depthWrite: false, toneMapped: false });
const warnMat = () => new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
let shadow: THREE.Mesh | null = null;
const warnLines: THREE.Mesh[] = [];
const waves: THREE.Mesh[] = [];
const arms = new Map<string, THREE.Mesh>();
const folk = new Map<number, { p: Person; f: Folk; last: Folk['state']; fade: number }>();
let seen = 0;
let lastWorld: World | null = null;

// 국왕 손(어깨 위 높이)에서 to까지 위로 휘는 검은 팔
export function arm(key: string, from: THREE.Vector3, to: THREE.Vector3, thick: number) {
  let m = arms.get(key);
  if (!m) {
    const mat = new THREE.MeshBasicMaterial({ map: textures().vein, toneMapped: false });
    arms.set(key, (m = new THREE.Mesh(new THREE.BufferGeometry(), mat)));
    king2Group.add(m);
  }
  m.visible = true;
  const mid = from.clone().lerp(to, 0.5);
  mid.y += 1.2 + from.distanceTo(to) * 0.12;
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
  m.geometry.dispose();
  m.geometry = new THREE.TubeGeometry(curve, 24, thick, 7, false);
  (m.material as THREE.MeshBasicMaterial).map!.repeat.set(from.distanceTo(to) / 2, 1);
  return m;
}

const LOOKS: PersonLook[] = ['ferryman', 'chief', 'foreman', 'priest', 'smith'];
// 사람 하나: 쓰러져 누움(down·drag — 끌려가면 버둥거린다) → 일어나 달아남(free) → 사라짐(gone)
function syncFolk(list: Folk[], time: number, dt: number) {
  list.forEach((f, i) => {
    let o = folk.get(i);
    if (!o || o.f !== f) {
      o?.p.remove();
      if (f.state === 'gone') return;
      o = { p: scenePerson(LOOKS[i % LOOKS.length], f.x, f.z), f, last: 'down', fade: 1 };
      folk.set(i, o);
    }
    if (f.state === 'gone') {
      if ((o.fade -= dt * 2) <= 0) return o.p.remove(), folk.delete(i);
      o.p.set({ alpha: o.fade });
      return;
    }
    const wiggle = f.state === 'drag' ? 0.12 * Math.sin(time * 18) : 0;
    o.p.set({ x: f.x + wiggle, z: f.z, lie: f.state === 'free' ? 0 : 1, anim: f.state === 'free' ? 'walk' : 'stance' });
    if (o.last !== 'free' && f.state === 'free') burst(f.x, 0.6, f.z, 14, 2.5, [0xfff0c0, 0xffd070], 5, 0.6); // 풀려났다
    o.last = f.state;
  });
}

// ── 빛 2단계 ──
// 왕의 역병: 국왕 모형을 하나 더 만들어 검은 반투명으로 칠하고(눈·입의 붉은 빛은 그대로) 떠 있게 한다
const SHADE_MAT = new THREE.MeshBasicMaterial({ color: 0x0a040c, transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false });
const GOLD_MAT = () => new THREE.MeshBasicMaterial({ color: 0xffd070, map: streakTexture(), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
let shade: { id: number; rig: KingRig; yaw: number; fade: number; seen: number } | null = null;
const threads: THREE.Mesh[] = [];
let guardP: Person | null = null;
let guardSwings = 0;
function shadeRig(): KingRig {
  const rig = makeKingRig();
  const keep = new Set<THREE.Object3D>([...rig.halos, rig.mouth, ...rig.arms.map((a) => a.palm)]);
  rig.g.traverse((o) => { if (o instanceof THREE.Mesh && !keep.has(o)) o.material = SHADE_MAT; });
  rig.g.scale.setScalar(0.8);
  king2Group.add(rig.g);
  return rig;
}
function lightPhase(world: World, time: number, dt: number) {
  const L = lightKing(world);
  const king = world.entities.find((x) => x.skin === 'raid_king');
  for (const m of threads) m.visible = false;
  if (!L || !king) {
    if (shade) king2Group.remove(shade.rig.g), shade.rig.trails.forEach((t) => king2Group.remove(t.mesh)), (shade = null);
    guardP?.remove(), (guardP = null);
    return;
  }
  // 하늘에서 국왕을 꿰뚫은 금빛 실(풀려날 때까지): 비스듬히 내려꽂힌 가는 빛 다섯 가닥이 숨 쉬듯
  if (!L.free) {
    const on = Math.min(1, L.t / 0.6);
    for (let i = 0; i < 5; i++) {
      const m = (threads[i] ??= (() => { const g = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1).translate(0, 0.5, 0), GOLD_MAT()); g.renderOrder = 5; king2Group.add(g); return g; })());
      m.visible = true;
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const top = new THREE.Vector3(king.x + Math.sin(a) * 3, 14, king.z + Math.cos(a) * 3);
      const hit = new THREE.Vector3(king.x + Math.sin(a) * 0.4, 1.4 + (i % 3) * 0.4, king.z + Math.cos(a) * 0.4);
      const len = top.distanceTo(hit);
      m.position.copy(hit);
      m.lookAt(top);
      m.rotateX(Math.PI / 2);
      m.scale.set(1 + 0.3 * Math.sin(time * 5 + i), len * on, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.3 * Math.sin(time * 3 + i * 1.3);
    }
  }
  // 왕의 역병
  const sh = world.entities[L.shade];
  if (sh && (!shade || shade.id !== sh.id)) {
    if (shade) king2Group.remove(shade.rig.g);
    shade = { id: sh.id, rig: shadeRig(), yaw: sh.facing, fade: 1, seen: 0 };
    shockwave(king.x, king.z, 4, 0xffd070, 0.7); // 뜯겨 나온다
    burst(king.x, 2.2, king.z, 40, 4, [0x0a0204, 0x300810, 0xffd070], 2, 0.8, true, 1.8);
    glowAt(king.x, king.z, 0xffe0a0, 6, 0.8, 12);
    impact(4);
    pause(0.1);
  }
  if (shade && sh) {
    const R = shade.rig;
    const tear = Math.min(1, L.t / KLIGHT.split); // 국왕 등에서 떠올라 제자리로
    const from = new THREE.Vector3(king.x, 0.4, king.z);
    const to = new THREE.Vector3(sh.x, KLIGHT.fly + 0.15 * Math.sin(time * 2.2), sh.z);
    R.g.position.copy(from.lerp(to, tear * tear * (3 - 2 * tear)));
    let d = sh.facing - shade.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    shade.yaw += d * Math.min(1, dt * 8);
    R.g.rotation.y = shade.yaw;
    if (L.free) shade.fade = Math.max(0, shade.fade - dt / 1.5);
    SHADE_MAT.opacity = 0.78 * shade.fade;
    R.g.visible = shade.fade > 0;
    const idle = (i: number) => ({ ...REST, lift: REST.lift + Math.sin(time * 2 + i * 2) * 0.12, curl: REST.curl + Math.sin(time * 4 + i) * 0.15 });
    const swipe = L.swipeT > 0 ? 1 - L.swipeT / KLIGHT.swipe.wind : 0;
    const arms: [typeof REST, typeof REST] = [swipe ? mix(idle(0), KING_POSES.WIND_H, swipe) : idle(0), L.link !== null ? mix(idle(1), KING_POSES.PULL, 0.8) : idle(1)];
    poseKing(R, { lean: L.link !== null ? 0.4 : 0.1, twist: 0.3 * swipe, look: 0, jaw: 0.4 + 0.6 * swipe, arms, trail: [swipe > 0.9, false], palm: [0, 0], rage: 0.6 + swipe }, time);
    if (!L.free && rnd() < 0.5) burst(sh.x + (rnd() - 0.5) * 1.6, KLIGHT.fly + rnd() * 1.5, sh.z + (rnd() - 0.5) * 1.6, 1, 0.6, [0x0a0204, 0x200610], -0.8, 1, true, 2); // 몸에서 피어오르는 검은 안개
    if (L.free && shade.fade > 0 && rnd() < 0.7) burst(sh.x + (rnd() - 0.5) * 2, 1 + rnd() * 2.5, sh.z + (rnd() - 0.5) * 2, 2, 1, [0xffe0a0, 0xffd070], -2, 1); // 빛 속에 흩어진다
    // 스며드는 줄: 검은 실 + 붉은 맥박(끊으라는 예고)
    if (L.link !== null && !L.free) {
      const pulse = Math.abs(Math.sin(time * 9));
      const m = arm('link', new THREE.Vector3(sh.x, KLIGHT.fly + 1.2, sh.z), new THREE.Vector3(king.x, 1.8, king.z), 0.18 + 0.07 * pulse);
      const mat = m.material as THREE.MeshBasicMaterial;
      Object.assign(mat, { depthTest: false, transparent: true }), (m.renderOrder = 20); // 두 몸에 가려지지 않게 위에 그린다
      mat.color.setRGB(1 + pulse * 2, 1, 1);
      const lk = world.entities[L.link];
      if (lk && rnd() < 0.5) burst(lk.x, 1.4 + rnd() * 1.4, lk.z, 2, 0.8, [0xff3040, 0x601020], 1.5, 1); // 끊을 자리에 붉은 불티
    }
  }
  // 근위대장: 국왕 곁에 서서 다가온 왕의 역병을 벤다
  if (!guardP) guardP = scenePerson('guard', L.guard.x, L.guard.z), (guardSwings = L.guard.swings);
  guardP.set({ x: L.guard.x, z: L.guard.z, anim: L.guard.swings > guardSwings || (L.guard.cd > KLIGHT.guard.every - 0.4) ? 'attack' : 'stance' });
  if (L.guard.swings > guardSwings && sh) burst(sh.x, 1.2, sh.z, 8, 2, [0xfff0d0, 0xa0b0c0], 6, 0.4);
  guardSwings = L.guard.swings;
}

export function king2Fx(world: World, time: number, dt: number) {
  const two = royal2(world);
  const s = kingState(world);
  const e = world.entities.find((x) => x.skin === 'raid_king');
  if (world !== lastWorld) {
    for (const o of folk.values()) o.p.remove();
    folk.clear();
    lastWorld = world;
    seen = s?.events.length ?? 0;
  }
  if (shadow) shadow.visible = false;
  for (const m of [...warnLines, ...waves, ...arms.values()]) m.visible = false;
  lightPhase(world, time, dt); // 숨긴 뒤에 그린다(스며드는 줄도 arm이다)
  plaguePhase(world, time, dt); // 역병 2단계(kingfx3.ts)
  if (!two || !s || !e) return;
  const hero = world.entities[0];
  const palm = (side: number) => new THREE.Vector3(e.x + Math.sin(e.facing + side * 0.9) * 1.4, 2.6, e.z + Math.cos(e.facing + side * 0.9) * 1.4);
  syncFolk(two.folk, time, dt);
  // 손아귀
  const g = two.grab;
  if (g && e.state !== 'dead') {
    if (g.held <= 0) {
      shadow ??= Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), handMat()), { renderOrder: 2 });
      if (!shadow.parent) king2Group.add(shadow);
      shadow.visible = true;
      const k = Math.min(1, g.t / ROYAL2.grab.chase);
      shadow.position.set(g.x, 0.07, g.z);
      shadow.rotation.y = Math.atan2(g.x - e.x, g.z - e.z) + Math.PI;
      shadow.scale.setScalar(0.7 + 0.5 * k);
      (shadow.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.5 * k;
      arm('grab', palm(1), new THREE.Vector3(g.x, 2.4 - 1.6 * k * k, g.z), 0.34);
    } else arm('grab', palm(1), new THREE.Vector3(hero.x, 0.9 + grabLift(world), hero.z), 0.38);
  }
  // 검은 해일: 예고선(틈은 비운다) → 밀려오는 물결 판자
  const T = ROYAL2.tide;
  let wi = 0, li = 0;
  for (const t of two.tides) {
    const perp = [-t.dz, t.dx];
    const front = (t.t - T.warn) * T.speed;
    for (let side = -T.half; side <= T.half; side += 1.2) {
      if (Math.abs(side - t.gap) <= T.gap) continue;
      if (front < 0) {
        const m = (warnLines[li++] ??= (() => { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.35).rotateX(-Math.PI / 2), warnMat()); king2Group.add(w); return w; })());
        m.visible = true;
        m.position.set(t.x + perp[0] * side, 0.07, t.z + perp[1] * side);
        m.rotation.y = Math.atan2(perp[0], perp[1]) - Math.PI / 2;
        (m.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.35 * Math.abs(Math.sin(time * 10));
        continue;
      }
      const m = (waves[wi++] ??= (() => { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.6).translate(0, 0.8, 0), new THREE.MeshBasicMaterial({ map: textures().wave, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); w.renderOrder = 3; king2Group.add(w); return w; })());
      m.visible = true;
      const bob = Math.sin(time * 6 + side * 1.3) * 0.15;
      m.position.set(t.x + t.dx * front + perp[0] * side, 0, t.z + t.dz * front + perp[1] * side);
      m.rotation.y = Math.atan2(t.dx, t.dz);
      m.scale.set(1, 1 + bob, 1);
      if (rnd() < 0.08) burst(m.position.x, 1.4, m.position.z, 2, 1.6, [0x0a0204, 0xc01830], 6, 0.8, true, 1.5); // 물마루 물보라
    }
  }
  // 행렬 삼키기: 팔이 사람을 움켜쥐고 끌어온다
  const dv = two.devour;
  if (dv && e.state !== 'dead') {
    const f = two.folk[dv.folk];
    const reach = Math.min(1, (dv.t + ROYAL2.devour.cast) / ROYAL2.devour.cast); // 팔이 뻗어 나간다
    const from = palm(-1);
    arm('devour', from, from.clone().lerp(new THREE.Vector3(f.x, 0.5, f.z), reach), 0.34);
  }
  // 사건
  for (; seen < s.events.length; seen++) {
    const ev = s.events[seen];
    if (ev === 'grabbed') rumble(0.2), burst(hero.x, 0.4, hero.z, 18, 3, [0x0a0204, 0x601018], 6, 0.6, true, 1.6);
    if (ev === 'smash') {
      shockwave(hero.x, hero.z, 3.2, 0xc01830, 0.6);
      burst(hero.x, 0.2, hero.z, 34, 6, [0x7a6448, 0x201018, 0xff3040], 9, 0.7);
      glowAt(hero.x, hero.z, 0xff2030, 4, 0.4);
      impact(4);
      pause(0.08);
    }
    if (ev === 'grabMiss' && two) burst(hero.x, 0.2, hero.z, 10, 2, [0x201018], 5, 0.4, true, 1.4);
    if (ev === 'swallow') glowAt(e.x, e.z, 0x40ff60, 3, 0.6), burst(e.x, 2.4, e.z, 20, 2, [0x0a0204, 0x40a050], 4, 0.6, true, 1.5), rumble(0.25);
    if (ev === 'freed') shockwave(hero.x, hero.z, 1.5, 0xffe0a0, 0.4);
    if (ev === 'absorb') burst(hero.x, 1, hero.z, 20, 2.5, [0x0a0204, 0xff3040], -2, 0.6, true, 1.6), glowAt(hero.x, hero.z, 0xff2030, 3, 0.5);
    if (ev === 'tide') rumble(0.3);
    if (ev === 'cut') burst(e.x, 1.6, e.z, 16, 3, [0xffd070, 0x0a0204], 6, 0.6), impact(2);
    if (ev === 'seep') glowAt(e.x, e.z, 0x601018, 4, 0.6), rumble(0.3);
    if (ev === 'lake') rumble(0.5), glowAt(e.x, e.z, 0x601018, 6, 1.2, 14), burst(e.x, 1, e.z, 40, 6, [0x0a0204, 0x401018, 0xe02838], 3, 1, true, 1.8);
    if (ev === 'drained') glowAt(e.x, e.z, 0xff2030, 6, 0.8), burst(e.x, 3, e.z, 30, 3, [0x0a0204, 0xff3040], -1, 0.8, true, 1.6), rumble(0.3);
    if (ev === 'webbed') burst(hero.x, 0.9, hero.z, 16, 2, [0x0a0204, 0x601018], 3, 0.5, true, 1.3), impact(2);
    if (ev === 'webCut') burst(hero.x, 0.9, hero.z, 10, 3, [0x0a0204, 0xe02838], 6, 0.5, true, 1.2);
    if (ev === 'unbound') glowAt(e.x, e.z, 0xffe0a0, 8, 1.2, 14), shockwave(e.x, e.z, 7, 0xffe0a0, 1), impact(5), pause(0.15);
  }
}

// 손아귀에 들린 주인공의 높이(m): 들어 올렸다가 마지막 순간 내리꽂는다(render.ts가 주인공 판자에 더한다)
export function grabLift(world: World): number {
  const g = royal2(world)?.grab;
  if (!g || g.held <= 0) return 0;
  const k = 1 - g.held / ROYAL2.grab.hold;
  return k < 0.8 ? 2.2 * Math.sin((k / 0.8) * Math.PI * 0.5) : 2.2 * (1 - (k - 0.8) / 0.2);
}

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

export const king2Group = new THREE.Group();
const canvasTex = (w: number, h: number, paint: (x: CanvasRenderingContext2D) => void) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
let texs: { hand: THREE.Texture; wave: THREE.Texture; vein: THREE.Texture } | null = null;
function textures() {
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
function arm(key: string, from: THREE.Vector3, to: THREE.Vector3, thick: number) {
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
  }
}

// 손아귀에 들린 주인공의 높이(m): 들어 올렸다가 마지막 순간 내리꽂는다(render.ts가 주인공 판자에 더한다)
export function grabLift(world: World): number {
  const g = royal2(world)?.grab;
  if (!g || g.held <= 0) return 0;
  const k = 1 - g.held / ROYAL2.grab.hold;
  return k < 0.8 ? 2.2 * Math.sin((k / 0.8) * Math.PI * 0.5) : 2.2 * (1 - (k - 0.8) / 0.2);
}

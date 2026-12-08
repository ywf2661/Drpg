// 역병 루트(sim/blight.ts) 그림(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §7-3):
// - 처치 흡수: 쓰러진 자리에서 오므라드는 붉은 고리
// - 변신(약 1.5초 — main.ts가 시간을 0.3배로): 화면이 어두워지고 → 발밑에서 검은 안개가 솟고 땅이 둥글게 갈라져 붉은 빛이 샌다 →
//   검은 갑주가 발끝에서 머리까지 칠해 올라간다(주인공 판자의 셰이더: 아래부터 검은 기사 시트로, 칠해지는 줄은 붉게) → 포효(충격파·불티·큰 흔들림, 화면 가장자리 붉은 테)
// - 변신 중 몸: 검은 안개가 은은히 흐르고 발자국마다 검붉은 불씨
// - 몸의 붉은 줄: 2막 보스(와 3막 둘)를 하나 삼킬 때마다 한 가닥(같은 셰이더, 몸 위에만)
// - 역병의 군주: 검은 웅덩이·가시 고리·갈라짐. 검은 실은 world.threads(legends3fx)
import * as THREE from 'three';
import bkUrl from '../assets/sprites/black_knight.png';
import bwUrl from '../assets/sprites/black_wizard.png';
import brUrl from '../assets/sprites/black_ranger.png';
import bnUrl from '../assets/sprites/black_necromancer.png';
import { BLIGHT, KING_FX_AGE, BLIGHT_FX_AGE, kingRise, kingRising } from '../sim/blight';
import { hasGift } from '../sim/loop2';
import type { HeroClass, World } from '../sim/rules';
import { impact, rumble } from './feel';
import { burst, crackTexture, glowAt, holdGlow, rnd, shockwave, spikeTexture } from './fxkit';
import { loadSheet, type Sprite } from './sprites';

export const blightGroup = new THREE.Group();
const mat = (color: number, opacity: number, additive = false, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
const DISC = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
const RING = new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2);
const FLAT = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const STAND = new THREE.PlaneGeometry(0.7, 1.05).translate(0, 0.52, 0); // 세운 가시 판자(아래가 바닥)

function pool(make: () => THREE.Mesh) {
  const list: THREE.Mesh[] = [];
  let used = 0;
  return {
    begin: () => void (used = 0),
    next: () => {
      if (used === list.length) blightGroup.add(list[list.length] = make());
      const o = list[used++];
      o.visible = true;
      return o;
    },
    end: () => list.slice(used).forEach((o) => (o.visible = false)),
  };
}
const mists = pool(() => Object.assign(new THREE.Mesh(DISC, mat(0x120608, 0.5)), { renderOrder: 2 }));
const rings = pool(() => Object.assign(new THREE.Mesh(RING, mat(0xd0203a, 0.8, true)), { renderOrder: 2 }));
const cracks = pool(() => Object.assign(new THREE.Mesh(FLAT, mat(0xffffff, 1, false, crackTexture())), { renderOrder: 2 }));
const spikes = pool(() => Object.assign(new THREE.Mesh(STAND, mat(0xffffff, 1, false, spikeTexture())), { renderOrder: 3 }));
const opacity = (o: THREE.Mesh, v: number) => ((o.material as THREE.MeshBasicMaterial).opacity = v);
const ALL = [mists, rings, cracks, spikes];
const seen = new Set<number>(); // 한 번만 터뜨린 fx(포효·군주)
let puffT = 0;
let stepT = 0;

// 화면 덮개: 변신 장면 동안 어둡게, 포효 순간 붉게 번쩍, 변신 중엔 가장자리 붉은 테
let veil: HTMLDivElement | null = null;
let flashK = 0;
function veilOf() {
  if (veil || typeof document === 'undefined') return veil;
  veil = document.createElement('div');
  veil.className = 'redeem-fx';
  Object.assign(veil.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '5', opacity: '0' });
  document.body.appendChild(veil);
  return veil;
}

export function blightFx(world: World, _time: number, dt: number) {
  const B = world.blight;
  const hero = world.entities[0];
  for (const p of ALL) p.begin();
  const plague = world.route === 'plague';
  if (B && plague) {
    for (const f of B.fx) {
      const life = f.kind === 'leech' ? BLIGHT_FX_AGE : KING_FX_AGE;
      const k = Math.min(1, f.age / life);
      if (f.kind === 'leech') {
        const o = rings.next(); // 처치 흡수: 쓰러진 자리의 붉은 고리가 오므라든다
        o.position.set(f.x, 0.06, f.z);
        o.scale.setScalar(Math.max(0.05, 0.9 * (1 - k)));
        opacity(o, 0.9 * (1 - k));
        continue;
      }
      if (f.kind === 'rise') continue; // 변신 장면은 아래 kingScene이 진행도(kingRise)로
      if (!seen.has(f.id)) {
        seen.add(f.id);
        if (f.kind === 'roar') {
          // 포효: 붉은·검은 충격파 두 겹, 검붉은 불티, 큰 흔들림
          shockwave(f.x, f.z, f.n * 1.2, 0xd0203a, 0.7);
          shockwave(f.x, f.z, f.n * 0.8, 0x601020, 0.9, 0.08);
          burst(f.x, 1.2, f.z, 26, 4.5, [0xff3040, 0xffa080, 0x801018], 6, 0.5);
          burst(f.x, 0.4, f.z, 14, 2.5, [0x0a0204, 0x1a0608], -1.5, 0.6, true, 3);
          glowAt(f.x, f.z, 0xff2030, 6, 0.7, 9);
          impact(5);
          rumble(0.7);
          flashK = 1;
        } else {
          // 역병의 군주: 가시 고리가 퍼져 솟고 땅이 갈라진다
          shockwave(f.x, f.z, f.n * 1.1, 0xd0203a, 0.6);
          burst(f.x, 0.6, f.z, 20, 3.5, [0xff3040, 0x801018], 7, 0.6);
          glowAt(f.x, f.z, 0xff2030, 5, 0.6, 8);
          impact(4);
        }
      }
      // 검은 웅덩이(군주)·안개(포효)가 퍼졌다 잦아든다 + 땅 갈라짐
      const r = f.kind === 'pool' ? f.n : f.n * 0.7;
      const d = mists.next();
      d.position.set(f.x, 0.05, f.z);
      d.scale.setScalar(r * Math.min(1, 0.3 + 1.5 * k));
      opacity(d, 0.7 * (1 - k * k));
      const c = cracks.next();
      c.position.set(f.x, 0.07, f.z);
      c.scale.setScalar(r * 0.6 * Math.min(1, 0.4 + 2 * k));
      opacity(c, 1 - k * k);
      if (f.kind === 'pool') {
        // 가시 고리: 둘레에 가시가 솟았다 가라앉는다
        const n = 12;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + f.id;
          const rr = r * (0.55 + 0.4 * ((i * 7) % 3) / 2) * Math.min(1, 0.2 + 2 * k);
          const s = spikes.next();
          s.position.set(f.x + Math.sin(a) * rr, 0, f.z + Math.cos(a) * rr);
          s.rotation.y = Math.PI / 4;
          s.scale.set(1.2, Math.max(0.01, 1.4 * Math.sin(Math.PI * Math.min(1, k * 1.6))), 1.2);
          opacity(s, 1 - k * k);
        }
      }
    }
    if (B.king && hero.state !== 'dead') kingScene(world, hero, dt);
  }
  for (const p of ALL) p.end();
  // 화면 덮개
  const v = veilOf();
  if (v) {
    const rising = plague && kingRising(world);
    const on = plague && !!B?.king?.on && hero.state !== 'dead';
    flashK = Math.max(0, flashK - dt * 2.5);
    const dark = rising ? Math.min(1, kingRise(world) * 3) : 0;
    v.style.opacity = on || flashK > 0 ? '1' : '0';
    v.style.background = `radial-gradient(ellipse at center, rgba(0,0,0,${0.45 * dark}) 0%, rgba(0,0,0,${0.75 * dark}) 70%), radial-gradient(ellipse at center, transparent 55%, rgba(150,10,25,${on ? 0.32 + 0.4 * flashK : 0}) 100%), rgba(200,20,30,${0.22 * flashK * flashK})`;
  }
}

// 변신 장면(진행도 p 0→1)과 변신 중 몸
function kingScene(world: World, hero: { x: number; z: number; state: string }, dt: number) {
  const p = kingRise(world);
  const rising = kingRising(world);
  if (rising) {
    // 땅이 둥글게 갈라져 붉은 빛이 샌다(진행도만큼 넓게), 검은 안개가 발밑에서 솟는다
    const c = cracks.next();
    c.position.set(hero.x, 0.06, hero.z);
    c.scale.setScalar(0.4 + 1.6 * p);
    opacity(c, Math.min(1, p * 3));
    const d = mists.next();
    d.position.set(hero.x, 0.05, hero.z);
    d.scale.setScalar(0.6 + 1.6 * p);
    opacity(d, 0.55);
    holdGlow(hero.x, hero.z, 0xff2030, 1 + 4 * p, 6);
    if ((puffT -= dt) <= 0) {
      puffT = 0.04;
      const a = rnd() * Math.PI * 2, r = 0.2 + rnd() * 0.6;
      burst(hero.x + Math.sin(a) * r, 0.1, hero.z + Math.cos(a) * r, 2, 0.6, [0x0a0204, 0x180508], -2.2, 1, true, 3.5);
      burst(hero.x, 0.2 + 2.2 * p, hero.z, 1, 1.2, [0xff3040, 0xffa080], 2, 0.4); // 칠해지는 줄에서 튀는 붉은 불티
    }
    return;
  }
  // 변신 중: 몸 둘레에 검은 안개가 은은히 흐르고, 걸을 때 발자국마다 검붉은 불씨
  if ((puffT -= dt) <= 0) {
    puffT = 0.12;
    const a = rnd() * Math.PI * 2;
    burst(hero.x + Math.sin(a) * 0.35, 0.3 + rnd() * 1.2, hero.z + Math.cos(a) * 0.35, 1, 0.3, [0x0a0204, 0x1a0608], -0.8, 1, true, 3);
  }
  if (hero.state === 'move' && (stepT -= dt) <= 0) {
    stepT = 0.26;
    burst(hero.x, 0.08, hero.z, 4, 0.9, [0xff3040, 0x601018, 0x0a0204], 5, 0.5);
  }
  holdGlow(hero.x, hero.z, 0xa01020, 1.2, 4);
}

// ── 주인공 판자의 셰이더: 검은 갑주(아래부터 칠해 올라간다)·몸의 붉은 줄 ──
// 검은 기사 시트(기사 tools/guard_knight.py, 나머지 직업 tools/black_forms.py — 직업 옷에 휘두르기 동작)는 주인공 시트와 칸 배치가 같아 같은 UV로 읽는다
const BK_URL: Record<HeroClass, string> = { knight: bkUrl, wizard: bwUrl, ranger: brUrl, necromancer: bnUrl };
const bkTex = new Map<string, THREE.Texture>();
const bkLoading = new Set<string>();
const U = { bkMap: { value: null as THREE.Texture | null }, kCut: { value: 0 }, veinMap: { value: null as THREE.Texture | null }, kVein: { value: 0 } };
const patched = new WeakSet<THREE.Material>();
function patch(m: THREE.MeshBasicMaterial) {
  if (patched.has(m)) return;
  patched.add(m);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCard;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvCard = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCard;\nuniform sampler2D bkMap;\nuniform sampler2D veinMap;\nuniform float kCut;\nuniform float kVein;').replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        if ( vCard.y < kCut ) sampledDiffuseColor = texture2D( bkMap, vMapUv );
        diffuseColor *= sampledDiffuseColor;
        float body = step( 0.5, sampledDiffuseColor.a );
        float edge = kCut > 0.0 && kCut < 1.0 ? smoothstep( 0.05, 0.0, abs( vCard.y - kCut ) ) : 0.0;
        diffuseColor.rgb += vec3( 1.0, 0.18, 0.12 ) * edge * body * 1.6;
        float vein = texture2D( veinMap, vCard ).r * kVein * body;
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.95, 0.06, 0.12 ), vein );
      #endif`,
    );
  };
  m.customProgramCacheKey = () => 'blight-hero';
  m.needsUpdate = true;
}

// 몸의 붉은 줄: 가슴에서 팔다리로 뻗는 가는 핏줄 n가닥. 주인공 칸(116×100px, 발 기준 55·74)의 픽셀 좌표(위 0)로 한 픽셀 굵기 — 몸이 작아 굵으면 덩어리가 된다
const CELL = [116, 100];
const VEINS: [number, number][][] = [
  [[56, 52], [54, 55], [52, 58], [51, 62]],
  [[58, 51], [60, 48], [62, 46]],
  [[57, 53], [58, 57], [60, 60], [60, 64]],
  [[55, 50], [53, 47], [51, 45]],
  [[57, 50], [56, 47], [57, 44]],
  [[56, 54], [55, 59], [54, 63], [55, 67]],
];
const veinTex = new Map<number, THREE.Texture>();
function veinsOf(n: number): THREE.Texture | null {
  if (!n || typeof document === 'undefined') return null;
  let t = veinTex.get(n);
  if (t) return t;
  const c = document.createElement('canvas');
  [c.width, c.height] = CELL;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  // 선분을 한 픽셀씩 찍는다(안티에일리어싱 없이)
  for (const line of VEINS.slice(0, n))
    for (let i = 1; i < line.length; i++) {
      const [[x0, y0], [x1, y1]] = [line[i - 1], line[i]];
      const k = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let s = 0; s <= k; s++) g.fillRect(Math.round(x0 + ((x1 - x0) * s) / k), Math.round(y0 + ((y1 - y0) * s) / k), 1, 1);
    }
  t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  veinTex.set(n, t);
  return t;
}
// 삼킨 보스 수(2막 넷 + 3막 둘)
const SWALLOWED = [0, 1, 2, 3, 5, 6];
export const veinCount = (gifts: number | undefined) => SWALLOWED.filter((b) => hasGift(gifts, b)).length;

// render.ts가 주인공 updateSprite 뒤에 부른다
export function kingLook(world: World, s: Sprite) {
  const plague = world.route === 'plague';
  const king = plague && !!world.blight?.king && world.entities[0].state !== 'dead';
  if (plague) patch(s.mat);
  const url = BK_URL[world.cls];
  if (king && !bkLoading.has(url)) bkLoading.add(url), void loadSheet(url).then((t) => bkTex.set(url, t));
  const tex = bkTex.get(url);
  const p = king ? (world.blight!.king!.on ? kingRise(world) : 0) : 0;
  U.bkMap.value = tex ?? s.mat.map;
  U.kCut.value = king && tex ? (p >= 1 ? 2 : 0.02 + 1.05 * p) : 0;
  const n = plague ? veinCount(world.gifts) : 0;
  U.veinMap.value = veinsOf(n) ?? s.mat.map;
  U.kVein.value = n ? 0.6 + 0.25 * Math.sin(performance.now() / 380) : 0; // 숨 쉬듯 맥박
  if (king) s.mesh.scale.setScalar((lastLook = 1 + (BLIGHT.king.look - 1) * Math.min(1, p * 1.2)));
  else if (lastLook && s.mesh.scale.x === lastLook) (s.mesh.scale.setScalar(1), (lastLook = 0));
}
let lastLook = 0;
if (import.meta.env?.DEV && typeof window !== 'undefined') Object.assign(window, { __blightU: U });

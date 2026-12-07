// 이펙트 바탕(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §7-1). 두 루트·레이드가 함께 쓴다.
// - burst(불티)·shockwave(퍼지는 고리): raidfx.ts에서 꺼냈다. 월드 좌표, tickKit이 늙힌다
// - glowAt: 빛(PointLight)은 하나만 두고 옮겨 쓴다(개수가 바뀌면 셰이더가 다시 엮여 끊긴다 — 광산 결정과 같은 방식)
// - tinted: 손그림 효과 시트(FLARE)를 금빛(빛 루트)·검붉은(역병: 검은 바탕에 붉은 테 빛)으로 물들인 질감. 한 번 만들어 두고 같이 쓴다
// - 새 질감(캔버스로 한 번 굽는다): 사슬 고리 띠, 가장자리가 부드러운 빛기둥, 성역 바닥 문양, 검붉은 가시, 땅 갈라짐
// 단색 도형은 예고 표시에만 쓴다(규칙 1).
import * as THREE from 'three';

export const kitGroup = new THREE.Group();
let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ── 불티 ──
type Bit = { m: THREE.Mesh; v: THREE.Vector3; life: number; age: number; grav: number };
let bits: Bit[] = [];
const BIT_GEO = new THREE.BoxGeometry(0.06, 0.06, 0.06);
const sparkMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
const darkMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, toneMapped: false, depthWrite: false });
// (x, y, z)에서 n개가 사방·위로 튄다. grav < 0이면 피어오른다. dark: 더하지 않고 덮는다(검은 불티·안개 조각)
export function burst(x: number, y: number, z: number, n: number, speed: number, colors: number[], grav = 9, up = 0.6, dark = false, size = 1) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(BIT_GEO, (dark ? darkMat : sparkMat)(colors[i % colors.length]));
    m.position.set(x, y, z);
    if (size !== 1) m.scale.setScalar(size * (0.6 + rnd() * 0.8));
    const a = rnd() * Math.PI * 2, sp = speed * (0.4 + rnd() * 0.8);
    kitGroup.add(m);
    bits.push({ m, v: V(Math.cos(a) * sp, speed * (up + rnd() * 0.8), Math.sin(a) * sp), life: 0.5 + rnd() * 0.7, age: 0, grav });
  }
}

// ── 퍼지는 고리 ──
type Wave = { m: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; age: number; life: number; r: number };
let waves: Wave[] = [];
export function shockwave(x: number, z: number, r: number, color = 0xffa040, life = 0.6, y = 0.06) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), sparkMat(color));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  kitGroup.add(m);
  waves.push({ m, age: 0, life, r });
}

// ── 옮겨 쓰는 빛 하나 ──
export const kitLight = new THREE.PointLight(0xffd98a, 0, 7, 1.6);
kitGroup.add(kitLight);
let glow = { t: 0, life: 1, power: 0 };
// (x, z) 위로 color 빛을 power만큼 켜고 life초에 걸쳐 끈다. 더 센 빛이 켜져 있으면 무시
export function glowAt(x: number, z: number, color: number, power: number, life = 0.5, range = 7) {
  const now = glow.life > 0 ? glow.power * Math.max(0, 1 - glow.t / glow.life) : 0;
  if (now > power) return;
  kitLight.position.set(x, 1.6, z);
  kitLight.color.setHex(color);
  kitLight.distance = range;
  glow = { t: 0, life, power };
}
// 계속 켜 두는 빛(성역 원·변신 중 몸): 한 번짜리가 없을 때만
export function holdGlow(x: number, z: number, color: number, power: number, range = 6) {
  if (glow.t < glow.life) return;
  kitLight.position.set(x, 1.4, z);
  kitLight.color.setHex(color);
  kitLight.distance = range;
  kitLight.intensity = power;
  held = true;
}
let held = false;

export function tickKit(dt: number) {
  for (const p of bits) {
    p.age += dt;
    p.v.y -= p.grav * dt;
    p.m.position.addScaledVector(p.v, dt);
    if (p.m.position.y < 0.05) (p.m.position.y = 0.05), p.v.multiplyScalar(0.4);
    (p.m.material as THREE.MeshBasicMaterial).opacity = 1 - p.age / p.life;
  }
  for (const p of bits.filter((p) => p.age >= p.life)) kitGroup.remove(p.m), (p.m.material as THREE.Material).dispose();
  bits = bits.filter((p) => p.age < p.life);
  for (const w of waves) {
    w.age += dt;
    const k = w.age / w.life;
    w.m.scale.setScalar(0.5 + k * w.r);
    w.m.material.opacity = 1 - k;
  }
  for (const w of waves.filter((w) => w.age >= w.life)) kitGroup.remove(w.m), w.m.geometry.dispose(), w.m.material.dispose();
  waves = waves.filter((w) => w.age < w.life);
  glow.t += dt;
  if (glow.t < glow.life) kitLight.intensity = glow.power * (1 - glow.t / glow.life);
  else if (!held) kitLight.intensity = 0;
  held = false;
}

// ── 물들이기 ──
// gold: 밝기를 금빛 사다리로(어두운 곳은 호박색, 밝은 곳은 흰 금빛)
// plague: 몸은 검게(밝기를 낮춘 검붉은 빛), 투명한 곳과 맞닿은 테(1~2px)와 아주 밝은 심은 붉게 빛난다
export type Tint = 'gold' | 'plague';
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function ramp(stops: [number, number, number, number][], l: number): [number, number, number] {
  for (let i = 1; i < stops.length; i++)
    if (l <= stops[i][0]) {
      const [a, b] = [stops[i - 1], stops[i]];
      const k = (l - a[0]) / (b[0] - a[0] || 1);
      return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)];
    }
  const s = stops[stops.length - 1];
  return [s[1], s[2], s[3]];
}
const GOLD: [number, number, number, number][] = [[0, 70, 34, 4], [0.35, 200, 120, 30], [0.7, 255, 214, 110], [1, 255, 250, 228]];
const PLAGUE_BODY: [number, number, number, number][] = [[0, 8, 2, 4], [0.5, 34, 6, 12], [0.8, 90, 10, 22], [1, 255, 70, 70]];
// 픽셀 배열을 제자리에서 물들인다(테스트가 직접 부른다)
export function tintPixels(px: Uint8ClampedArray, w: number, h: number, mode: Tint) {
  const src = new Uint8ClampedArray(px);
  const A = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[(y * w + x) * 4 + 3]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!src[i + 3]) continue;
      const l = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;
      let c: [number, number, number];
      if (mode === 'gold') c = ramp(GOLD, Math.min(1, l * 1.15));
      else {
        let rim = 0; // 가장 가까운 투명 칸까지(1 → 테, 2 → 테 안쪽)
        for (let r = 1; r <= 2 && !rim; r++) if (A(x - r, y) < 40 || A(x + r, y) < 40 || A(x, y - r) < 40 || A(x, y + r) < 40) rim = r;
        c = rim === 1 ? [255, 46, 52] : rim === 2 ? [176, 18, 34] : ramp(PLAGUE_BODY, l);
      }
      [px[i], px[i + 1], px[i + 2]] = c;
      if (mode === 'plague' && src[i + 3] >= 90) px[i + 3] = Math.max(px[i + 3], 200); // 반투명 연기도 검게 덮이도록(옅은 빛 번짐은 그대로 — 올리면 칸 전체가 네모로 보인다)
    }
}
const tinted = new Map<string, THREE.Texture>();
// 불러 둔 시트 질감(loadSheet)을 물들인 새 질감. 그림이 아직 없으면(테스트·node) 원래 것을 돌려준다
export function tintTexture(tex: THREE.Texture, mode: Tint): THREE.Texture {
  const img = tex.image as HTMLImageElement | ImageBitmap | undefined;
  if (!img || typeof document === 'undefined') return tex;
  const key = `${(img as HTMLImageElement).src ?? tex.uuid}|${mode}`;
  const had = tinted.get(key);
  if (had) return had;
  const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  tintPixels(d.data, c.width, c.height, mode);
  g.putImageData(d, 0, 0);
  const out = new THREE.CanvasTexture(c);
  Object.assign(out, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false, colorSpace: THREE.SRGBColorSpace });
  tinted.set(key, out);
  return out;
}

// ── 새 질감 ──
function canvasTex(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, wrap = false): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = THREE.RepeatWrapping;
  return t;
}
const memo = <T>(f: () => T) => {
  let v: T | undefined;
  return () => (v ??= f());
};
// 사슬 고리 띠(가로로 되풀이 — 한 칸에 고리 둘: 누운 것, 세운 것). 금빛 쇠, 밝은 테
export const chainTexture = memo(() =>
  canvasTex(64, 32, (g) => {
    const link = (cx: number, rw: number, rh: number, lw: number) => {
      g.lineWidth = lw + 3;
      g.strokeStyle = 'rgba(120,70,10,0.9)';
      g.beginPath();
      g.ellipse(cx, 16, rw, rh, 0, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = lw;
      const gr = g.createLinearGradient(0, 16 - rh, 0, 16 + rh);
      gr.addColorStop(0, '#fff6d0');
      gr.addColorStop(0.5, '#ffd25a');
      gr.addColorStop(1, '#b8781c');
      g.strokeStyle = gr;
      g.stroke();
    };
    link(16, 13, 8, 4); // 누운 고리
    g.fillStyle = '#ffe9a0';
    g.fillRect(44, 9, 4, 14); // 세운 고리(옆에서 본 막대)
    g.fillStyle = '#fff8e0';
    g.fillRect(45, 10, 1, 12);
    g.strokeStyle = '#b8781c';
    g.lineWidth = 1;
    g.strokeRect(43.5, 8.5, 5, 15);
    // 이음(세운 고리 양쪽 끝이 누운 고리에 걸린다)
    g.fillStyle = '#e0a53a';
    g.fillRect(28, 14, 16, 4);
    g.fillRect(48, 14, 16, 4);
  }, true),
);
// 빛기둥: 세로 그라데이션(아래가 짙고 위로 흐려진다) × 가로 가장자리가 부드럽게 사라진다
export const pillarTexture = memo(() =>
  canvasTex(64, 128, (g) => {
    const d = g.createImageData(64, 128);
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 64; x++) {
        const u = Math.abs(x - 31.5) / 32;
        const core = Math.exp(-u * u * 18), edge = Math.max(0, 1 - u) ** 2;
        const v = 1 - y / 127; // 0 = 위, 1 = 아래
        const a = (0.35 * edge + 0.65 * core) * (0.25 + 0.75 * v ** 0.7) * Math.min(1, (y / 127) * 6 + 0.2);
        const i = (y * 64 + x) * 4;
        [d.data[i], d.data[i + 1], d.data[i + 2], d.data[i + 3]] = [255, lerp(214, 250, core), lerp(120, 230, core), Math.round(255 * Math.min(1, a))];
      }
    g.putImageData(d, 0, 0);
  }),
);
// 성역 바닥 문양: 두 겹 고리 사이에 룬 글자, 안쪽 별꼴, 바깥 고리에 작은 마름모
export const sigilTexture = memo(() =>
  canvasTex(256, 256, (g) => {
    g.translate(128, 128);
    g.shadowColor = '#ffcf60';
    g.shadowBlur = 8;
    const ring = (r: number, w: number, a: number) => {
      g.lineWidth = w;
      g.strokeStyle = `rgba(255,224,140,${a})`;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    };
    ring(122, 4, 0.95);
    ring(108, 2, 0.8);
    ring(72, 2.5, 0.85);
    ring(40, 1.5, 0.7);
    // 룬 글자: 고리 사이 띠에 24개, 획 셋씩(자리마다 고정된 모양)
    g.strokeStyle = 'rgba(255,236,170,0.9)';
    g.lineWidth = 2.2;
    for (let i = 0; i < 24; i++) {
      g.save();
      g.rotate((i / 24) * Math.PI * 2);
      g.translate(0, -90);
      const s = (i * 7919) % 97;
      g.beginPath();
      g.moveTo(-5, -8);
      g.lineTo(s % 3 === 0 ? 5 : 0, 8);
      g.moveTo(5, -8);
      g.lineTo(s % 2 ? -5 : 5, s % 5 === 0 ? 0 : 6);
      if (s % 4) (g.moveTo(-6, (s % 7) - 3), g.lineTo(6, (s % 7) - 3));
      g.stroke();
      g.restore();
    }
    // 별꼴(두 겹 사각형)
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(255,230,150,0.85)';
    for (const r0 of [0, Math.PI / 4]) {
      g.beginPath();
      for (let k = 0; k <= 4; k++) g.lineTo(Math.cos(r0 + (k * Math.PI) / 2) * 70, Math.sin(r0 + (k * Math.PI) / 2) * 70);
      g.stroke();
    }
    // 바깥 고리의 마름모 여덟
    g.fillStyle = 'rgba(255,244,200,0.95)';
    for (let i = 0; i < 8; i++) {
      g.save();
      g.rotate((i / 8) * Math.PI * 2);
      g.translate(0, -115);
      g.beginPath();
      g.moveTo(0, -7), g.lineTo(5, 0), g.lineTo(0, 7), g.lineTo(-5, 0);
      g.fill();
      g.restore();
    }
    // 가운데 은은한 빛
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 120);
    gr.addColorStop(0, 'rgba(255,220,130,0.28)');
    gr.addColorStop(1, 'rgba(255,220,130,0)');
    g.fillStyle = gr;
    g.shadowBlur = 0;
    g.fillRect(-128, -128, 256, 256);
  }),
);
// 검붉은 가시(세워 쓰는 판자): 검은 가시 셋이 땅에서 솟고 붉은 테. 아래가 바닥
export const spikeTexture = memo(() =>
  canvasTex(64, 96, (g) => {
    const spike = (x: number, w: number, h: number, lean: number) => {
      g.beginPath();
      g.moveTo(x - w, 96);
      g.quadraticCurveTo(x - w * 0.3 + lean * 0.5, 96 - h * 0.5, x + lean, 96 - h);
      g.quadraticCurveTo(x + w * 0.3 + lean * 0.5, 96 - h * 0.5, x + w, 96);
      g.closePath();
      g.fillStyle = '#0c0306';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = '#e02838';
      g.stroke();
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(255,120,110,0.8)';
      g.beginPath();
      g.moveTo(x + lean * 0.9, 96 - h * 0.92);
      g.lineTo(x + lean * 0.3 - w * 0.2, 96 - h * 0.35);
      g.stroke();
    };
    spike(18, 7, 60, -6);
    spike(44, 6, 50, 7);
    spike(31, 9, 90, 1);
  }),
);
// 땅 갈라짐(눕혀 쓴다): 가운데에서 뻗는 금, 금 속은 붉게 빛난다
export const crackTexture = memo(() =>
  canvasTex(256, 256, (g) => {
    g.translate(128, 128);
    let s = 11;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const lines: [number, number][][] = [];
    for (let i = 0; i < 9; i++) {
      let a = (i / 9) * Math.PI * 2 + r() * 0.4, [x, y] = [0, 0];
      const pts: [number, number][] = [[0, 0]];
      for (let k = 0; k < 7; k++) {
        a += (r() - 0.5) * 0.7;
        const len = 10 + r() * 10;
        (x += Math.cos(a) * len), (y += Math.sin(a) * len);
        pts.push([x, y]);
        if (r() < 0.3) lines.push([[x, y], [x + Math.cos(a + 1) * 14, y + Math.sin(a + 1) * 14]]);
      }
      lines.push(pts);
    }
    g.lineCap = 'round';
    for (const [w, c, blur] of [[9, 'rgba(10,2,4,0.85)', 0], [3.5, '#ff3a3a', 10], [1.2, '#ffc0a0', 0]] as const) {
      g.lineWidth = w;
      g.strokeStyle = c;
      g.shadowColor = '#ff2020';
      g.shadowBlur = blur;
      for (const p of lines) {
        g.beginPath();
        p.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      }
    }
  }),
);
// 부드러운 빛 점(불씨·빛 알갱이 판자)
export const dotTexture = memo(() =>
  canvasTex(32, 32, (g) => {
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.6)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
  }),
);
// 칼빛 한 줄: 가운데가 하얗고 양끝으로 가늘어지는 금빛 획(빛벼림 X자, 기도하는 자의 빛줄)
export const streakTexture = memo(() =>
  canvasTex(128, 32, (g) => {
    const d = g.createImageData(128, 32);
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 128; x++) {
        const u = x / 127, v = Math.abs(y - 15.5) / 16;
        const taper = Math.sin(Math.PI * u) ** 0.6; // 양끝이 가늘다
        const w = 0.08 + 0.9 * taper;
        const core = Math.exp(-((v / (0.18 * w)) ** 2)), glow = Math.exp(-((v / (0.6 * w)) ** 2)) * 0.55;
        const a = Math.min(1, (core + glow) * taper);
        const i = (y * 128 + x) * 4;
        [d.data[i], d.data[i + 1], d.data[i + 2], d.data[i + 3]] = [255, lerp(205, 255, core), lerp(110, 240, core), Math.round(255 * a)];
      }
    g.putImageData(d, 0, 0);
  }),
);

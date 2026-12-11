// 역병 엔딩의 닫히는 어둠(#iris, 설계: docs/superpowers/specs/2026-12-11-plague-ending-void-design.md): 걷는 사람 둘레만 남기고 화면 가장자리부터 칠흑으로.
// 시체 둘레 색 빠짐(#still, render/ending.ts)처럼 카메라 투영으로 화면 자리를 잡는다
import * as THREE from 'three';

const v = new THREE.Vector3();
// at = 가운데(바닥 m), r0 = 맑은 둘레·r1 = 칠흑이 되는 반지름(m). null = 걷는다
export function setIris(camera: THREE.Camera, canvas: HTMLCanvasElement, at: { x: number; z: number } | null, r0 = 0, r1 = 0) {
  const el = document.getElementById('iris')!;
  if (!at) return void ((el.style.opacity = '0'), (el.style.background = ''));
  const rect = canvas.getBoundingClientRect();
  const cam = camera as THREE.OrthographicCamera;
  const px = (rect.height * cam.zoom) / (cam.top - cam.bottom); // 1m가 화면에서 몇 px
  v.set(at.x, 0.8, at.z).project(camera); // 허리께
  const [x, y] = [rect.left + ((v.x + 1) / 2) * rect.width, rect.top + ((1 - v.y) / 2) * rect.height];
  const [a, b] = [Math.max(0, r0 * px), Math.max(0.5, r1 * px)];
  el.style.background = `radial-gradient(circle at ${x}px ${y}px, transparent ${Math.min(a, b - 0.5)}px, #000 ${b}px)`;
  el.style.opacity = '1';
}

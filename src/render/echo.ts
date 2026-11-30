// 칼의 여운 칸: 기사 머리 위에 ◆◇(HTML, 이름표 층). 가득 차면 빛난다
// 기사의 검식: 그 위에 연계 단(▰▱)과 이어 쓸 남은 시간 막대
import * as THREE from 'three';
import { ECHO, FORM, rank, type World } from '../sim/world';

let div: HTMLDivElement | null = null;
let form: HTMLDivElement | null = null;
let bar: HTMLDivElement | null = null;
const v = new THREE.Vector3();

// 보일 글자. 칼의 여운을 안 배웠거나 죽었으면 null
export function echoPips(w: World): { text: string; full: boolean } | null {
  if (!rank(w, 'echo') || w.entities[0].state === 'dead') return null;
  const n = Math.min(w.echo, ECHO.need);
  return { text: '◆'.repeat(n) + '◇'.repeat(ECHO.need - n), full: n >= ECHO.need };
}

// 연계 표시. 기사의 검식을 안 배웠거나, 이어 쓸 시간이 끝났거나, 죽었으면 null. left = 남은 시간 비율(0~1)
export function formPips(w: World): { text: string; left: number; n: number } | null {
  if (!rank(w, 'form') || w.form.t <= 0 || w.entities[0].state === 'dead') return null;
  return { text: '▰'.repeat(w.form.n) + '▱'.repeat(FORM.max - w.form.n), left: w.form.t / FORM.window, n: w.form.n };
}

export function initEcho(layer: HTMLElement) {
  div = layer.appendChild(document.createElement('div'));
  div.hidden = true;
  form = layer.appendChild(document.createElement('div'));
  form.className = 'pips form';
  form.hidden = true;
  form.append(document.createElement('span'));
  bar = form.appendChild(document.createElement('div'));
  bar.className = 'form-bar';
}

// head: render.headOf를 main이 넘긴다(render.ts는 WebGL을 바로 만들어 테스트에서 못 불러온다)
export function drawEcho(world: World, camera: THREE.Camera, canvas: HTMLCanvasElement, head: (id: number) => THREE.Vector3 | null) {
  if (!div || !form || !bar) return;
  const p = echoPips(world);
  const f = formPips(world);
  const top = (p || f) && head(0);
  div.hidden = !p || !top;
  form.hidden = !f || !top;
  if (!top) return;
  const r = canvas.getBoundingClientRect();
  v.copy(top).project(camera);
  const at = `translate(${r.left + ((v.x + 1) / 2) * r.width}px, ${r.top + ((1 - v.y) / 2) * r.height}px)`;
  if (p) {
    div.className = 'pips' + (p.full ? ' full' : '');
    div.textContent = p.text;
    div.style.transform = `${at} translate(-50%, -150%)`;
  }
  if (f) {
    form.classList.toggle('max', f.n >= FORM.max);
    form.firstElementChild!.textContent = f.text;
    bar.style.width = `${Math.round(f.left * 100)}%`;
    form.style.transform = `${at} translate(-50%, ${p ? -260 : -150}%)`; // 칼의 여운 칸이 있으면 그 위
  }
}

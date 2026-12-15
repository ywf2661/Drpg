// 효과음 재생(Web Audio). 첫 사용자 입력에서 AudioContext를 만들고 파일을 받아 디코드한다.
// 파일은 ogg(FLARE 원본)와 m4a(AAC, 같은 소리를 ffmpeg로 옮긴 것) 둘. AAC를 읽는 브라우저(아이폰 사파리 포함)는 m4a를 먼저,
// 못 읽거나 디코드에 실패하면 다른 쪽으로 다시 받는다
import { FLOORS } from '../sim/dungeon';
import type { SoundEvent, SoundName } from './events';

const URLS = import.meta.glob('../assets/sounds/*.{ogg,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const MUSIC = import.meta.glob('../assets/music/*.{ogg,m4a,mp3}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
type Ext = 'm4a' | 'ogg';
// 먼저 쓸 형식: AAC를 재생할 수 있으면 m4a(아이폰 사파리는 ogg를 못 읽는 버전이 있다)
const formats = (): Ext[] => (new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"') ? ['m4a', 'ogg'] : ['ogg', 'm4a']);
const urlOf = (dir: 'sounds' | 'music', name: string, ext: Ext) => (dir === 'sounds' ? URLS : MUSIC)[`../assets/${dir}/${name}.${ext}`] ?? MUSIC[`../assets/music/${name}.mp3`]; // mp3 하나뿐인 곡(시간의 파수꾼)은 어느 브라우저든 그대로
const MUSIC_VOLUME = 0.3;
let music: HTMLAudioElement | null = null; // 스트리밍 재생(곡당 약 3MB). 처음 재생할 때 만든다
let musicGain: GainNode | null = null;
let track = ''; // 지금 층의 곡
let loaded = ''; // music에 실제로 넣은 곡
let musicRetry = 0; // 음악을 받다 끊겨 다시 받은 횟수
let musicExt = 0; // formats()에서 지금 음악에 쓰는 형식의 순번(재생 오류가 나면 다음 형식으로 한 번 바꾼다)
const FILES: Record<SoundName, string[]> = {
  swing: ['melee_attack', 'melee_attack_2', 'melee_attack_3'],
  hero_hit: ['male_hit'],
  hero_die: ['male_die'],
  skel_attack: ['skeleton_phys'],
  skel_hit: ['skeleton_hit'],
  skel_die: ['skeleton_die'],
  boss_attack: ['minotaur_phys'],
  boss_hit: ['minotaur_hit'],
  boss_die: ['minotaur_die'],
  shoot: ['shoot'],
  fireball: ['fireball'],
  freeze: ['freeze'],
  blast: ['burn'],
  cleave: ['melee_attack_2'],
  dash: ['melee_attack_3'],
  shout: ['warcry'],
  throw: ['melee_attack'],
  summon: ['teleport'],
  chest: ['wood_open'],
  potion: ['inventory_potion'],
  gold: ['inventory_coins'],
  loot: ['flying_loot'],
  equip_weapon: ['inventory_metal'],
  equip_armor: ['inventory_maille'],
  level_up: ['level_up'],
  anvil: ['anvil'], // 담금질(tools/forge_art.py가 FLARE anvil_loop에서 한 번 치는 소리만 잘랐다)
  fire_strike: ['pact_fire_strike'], // 마법사 화염 셋: 예전 게임(dungeon-crawler audio/sfx)에서 가져와 음량을 맞췄다
  fire_wave: ['pact_fire_wave'],
  fire_storm: ['pact_fire_storm'],
};
const VOLUME = 0.5;
const HEAR = 12; // 이 거리(m) 밖의 소리는 들리지 않는다
const GAP = 0.05; // 같은 소리는 이 간격(초) 안에 한 번만
const SETTINGS_KEY = 'drpg-sound';
let ctx: AudioContext | null = null;
const buffers = new Map<string, AudioBuffer>();
const lastAt = new Map<SoundName, number>();
export type SoundSettings = { sfx: number; music: number; muted: boolean }; // 음량 0~1
export let settings = loadSettings();
export let played = 0; // 헤드리스 확인용 재생 횟수

// 저장된 소리 설정. 없거나 이상하면 기본값, 음량은 0~1로 자른다
export function parseSound(text: string | null): SoundSettings {
  const def: SoundSettings = { sfx: 1, music: 1, muted: false };
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(text ?? 'null');
  } catch {
    return def;
  }
  if (!d || typeof d !== 'object') return def;
  const vol = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
  return { sfx: vol(d.sfx, 1), music: vol(d.music, 1), muted: d.muted === true };
}

function loadSettings(): SoundSettings {
  try {
    return parseSound(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return parseSound(null);
  }
}

// 층 → 배경 음악 이름(마지막 층은 보스)
export function musicFor(floor: number) {
  return floor === FLOORS ? 'boss_theme' : 'dungeon_theme';
}

export const nowPlaying = () => track; // 지금 정해 둔 곡(역병의 왕이 끝나면 되돌린다)
// 곡을 정한다. 소리를 켠 뒤(첫 입력 이후)에만 실제로 재생
export function playMusic(name: string) {
  track = name;
  if (!name) return void music?.pause(); // '' = 고요하게(곡을 멈춘다)
  if (!ctx || document.hidden || settings.muted || settings.music === 0) return music?.pause();
  if (!music) {
    // 음량은 Web Audio로(아이폰은 audio.volume을 무시한다)
    music = Object.assign(new Audio(), { loop: true, preload: 'auto' });
    const el = music;
    el.addEventListener('error', () => {
      // 이 형식을 못 읽었다 → 다른 형식으로, 받다가 끊겼다 → 같은 파일을 다시(세 번까지). 둘 다 듣던 곳부터
      if (el !== music) return;
      const network = el.error?.code === MediaError.MEDIA_ERR_NETWORK;
      if (network ? ++musicRetry > 3 : musicExt >= 1) return;
      if (!network) musicExt++;
      const at = el.currentTime;
      el.src = urlOf('music', loaded, formats()[musicExt]);
      el.currentTime = at;
      if (!document.hidden && !settings.muted && settings.music > 0) el.play().catch(() => {});
    });
    musicGain = ctx.createGain();
    ctx.createMediaElementSource(music).connect(musicGain).connect(ctx.destination);
  }
  musicGain!.gain.value = MUSIC_VOLUME * settings.music;
  if (loaded !== name) {
    loaded = name;
    music.src = urlOf('music', name, formats()[musicExt]);
  }
  music.play().catch(() => {}); // 재생 못 하면(형식·정책) 조용히
}

// 설정 일부를 바꾸고 바로 적용·저장
export function setSound(patch: Partial<SoundSettings>) {
  settings = { ...settings, ...patch };
  playMusic(track);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 저장 못 해도 이번 세션에는 적용된다
  }
}

// 브라우저는 사용자 입력 전에는 소리를 막는다. 첫 입력에서 시작
export function initSound() {
  // 게임 소리는 배경 소리: 음악 앱을 끊지 않고 섞인다(무음 스위치를 따른다). iOS 사파리 16.4+
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'ambient';
  // 사파리를 나가거나 화면이 가려지면 음악·효과음을 멈춘다. 돌아온 뒤 첫 입력에서 소리를 새로 만든다:
  // 아이폰은 한 번 끊긴 AudioContext를 resume해도 소리가 안 나는 일이 있어서(WebKit), 되살리지 않고 바꾼다
  let stale = false;
  const away = () => {
    music?.pause();
    void ctx?.suspend();
    if (ctx) stale = true;
  };
  addEventListener('pagehide', away);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) away();
  });
  const start = () => {
    if (document.hidden) return;
    // 아이폰은 터치의 pointerdown을 소리 허락으로 치지 않는 일이 있어 만든 엔진이 멈춘 채 남는다(그러다 어느 순간 켜졌다).
    // 그래서 한 번으로 끝내지 않고, 소리가 실제로 날 때까지 입력마다 다시 깨운다
    if (ctx && !stale) {
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      if (track && music?.paused) playMusic(track);
      return;
    }
    const at = music?.currentTime ?? 0;
    if (ctx) {
      void ctx.close().catch(() => {});
      music?.removeAttribute('src');
      music = musicGain = wind = null;
      loaded = '';
      lastAt.clear(); // 새 엔진의 시계는 0부터: 옛 시계로 적어 둔 시각이 남으면 효과음이 그 시간만큼 막힌다
    }
    ctx = new AudioContext();
    playMusic(track);
    if (stale && music) music.currentTime = at; // 듣던 곳부터
    if (stale) return void (stale = false); // 효과음 버퍼는 그대로 다시 쓴다
    const [first, second] = formats();
    const load = (name: string, ext: Ext) =>
      fetch(urlOf('sounds', name, ext))
        .then((r) => r.arrayBuffer())
        .then((b) => ctx!.decodeAudioData(b));
    for (const path of Object.keys(URLS)) {
      if (!path.endsWith(`.${first}`)) continue;
      const name = path.split('/').pop()!.replace(`.${first}`, '');
      load(name, first)
        .catch(() => load(name, second)) // 이 형식을 못 읽으면 다른 형식으로
        .then((buf) => buffers.set(name, buf))
        .catch(() => {}); // 둘 다 실패 = 그 소리만 무음
    }
  };
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, start);
}

export function play(events: SoundEvent[], hx: number, hz: number) {
  if (!ctx || settings.muted || settings.sfx === 0) return;
  for (const e of events) {
    const gain = Math.max(0, 1 - Math.hypot(e.x - hx, e.z - hz) / HEAR);
    if (gain <= 0 || ctx.currentTime - (lastAt.get(e.name) ?? -1) < GAP) continue;
    const files = FILES[e.name];
    const buf = buffers.get(files[Math.floor(Math.random() * files.length)]);
    if (!buf) continue;
    lastAt.set(e.name, ctx.currentTime);
    const src = ctx.createBufferSource();
    const vol = ctx.createGain();
    vol.gain.value = VOLUME * settings.sfx * gain;
    src.buffer = buf;
    src.playbackRate.value = stretch;
    src.connect(vol).connect(ctx.destination);
    src.start();
    played++;
  }
}

// 소리가 늘어진다(「멈칫하는 시계」로 시간이 느려진 동안): 음악·효과음을 r배 빠르기로(음높이도 함께 내려간다). 1 = 원래대로
let stretch = 1;
export function setStretch(r: number) {
  if (r === stretch) return;
  stretch = r;
  if (music) Object.assign(music, { preservesPitch: r === 1, playbackRate: r });
}

// 바람(2막 엔딩 — 틈이 빨아들이는 소리): 걸러 낸 노이즈를 돌린다(파일 없음). k = 세기 0~1, 0이면 잦아든다
let wind: { gain: GainNode; filter: BiquadFilterNode } | null = null;
export function setWind(k: number) {
  if (!ctx || (!wind && k <= 0)) return;
  if (!wind) {
    const n = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < n; i++) d[i] = (b = 0.97 * b + 0.03 * (Math.random() * 2 - 1)) * 6; // 낮게 웅웅대는 갈색 노이즈
    const src = Object.assign(ctx.createBufferSource(), { buffer: buf, loop: true });
    const filter = Object.assign(ctx.createBiquadFilter(), { type: 'bandpass' as BiquadFilterType });
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    wind = { gain, filter };
  }
  const t = ctx.currentTime;
  wind.gain.gain.setTargetAtTime(settings.muted ? 0 : k * 0.45 * settings.sfx, t, k > 0 ? 0.4 : 0.15);
  wind.filter.frequency.setTargetAtTime(260 + k * 520 + Math.sin(t * 0.8) * 140 * k, t, 0.5); // 셀수록 높고 일렁인다
}

// 엔딩 연출 효과음(합성, 파일 없음): thread = 실이 꽂히는 '탁', tick = 땀이 조이는·시곗바늘 '째깍', swell = 메아리가 스며들 때 차오르는 소리, sealed = 닫히는 '쿵'
// 3막 퍼레이드 군악대: drum = 큰북 '둥', snare = 작은북 '착', fanfare = 나팔 네 음(도·미·솔·도)
// bell = 종탑 종 '데엥'(잔치 자정)
// inhale = 국왕이 울부짖기 전 숨을 들이켜는 소리, roar = 울부짖음(낮게 갈라지는 울음 + 터지는 바람)
export function synth(kind: 'thread' | 'tick' | 'swell' | 'sealed' | 'drum' | 'snare' | 'fanfare' | 'bell' | 'inhale' | 'roar' | 'wail' | 'static' | 'untick' | 'shell' | 'clang' | 'heartRise' | 'beat' | 'heartBreak' | 'shellBreak' | 'sink') {
  if (!ctx || settings.muted || settings.sfx === 0) return;
  const t = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = 0.5 * settings.sfx;
  out.connect(ctx.destination);
  const tone = (type: OscillatorType, f0: number, f1: number, dur: number, peak: number, attack = 0.005, at = 0) => {
    const o = Object.assign(ctx!.createOscillator(), { type });
    const g = ctx!.createGain();
    const s = t + at;
    o.frequency.setValueAtTime(f0, s);
    o.frequency.exponentialRampToValueAtTime(f1, s + dur);
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(peak, s + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
    o.connect(g).connect(out);
    o.start(s);
    o.stop(s + dur + 0.05);
  };
  const noise = (dur: number, freq: number, peak: number) => {
    const n = Math.ceil(ctx!.sampleRate * dur);
    const b = ctx!.createBuffer(1, n, ctx!.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const src = Object.assign(ctx!.createBufferSource(), { buffer: b });
    const f = Object.assign(ctx!.createBiquadFilter(), { type: 'bandpass' as BiquadFilterType });
    f.frequency.value = freq;
    const g = ctx!.createGain();
    g.gain.value = peak;
    src.connect(f).connect(g).connect(out);
    src.start(t);
  };
  if (kind === 'thread') (tone('triangle', 1400, 380, 0.12, 0.5), noise(0.06, 2400, 0.8));
  else if (kind === 'tick') (tone('square', 2600, 2400, 0.035, 0.18), noise(0.02, 5000, 0.5));
  else if (kind === 'inhale') (tone('sine', 70, 160, 0.75, 0.25, 0.6), noise(0.75, 700, 0.5));
  else if (kind === 'roar') (tone('sawtooth', 150, 52, 1.3, 0.55, 0.02), tone('square', 76, 40, 1.2, 0.25, 0.02), tone('sawtooth', 157, 60, 1.1, 0.3, 0.03), noise(0.9, 220, 1.6), noise(0.4, 1200, 0.6));
  else if (kind === 'wail') (tone('sine', 380, 250, 3.2, 0.14, 1.1), tone('triangle', 392, 262, 3.0, 0.06, 1.2, 0.15), tone('sine', 300, 190, 2.6, 0.08, 0.9, 1.4), noise(2.6, 420, 0.25)); // 멀리서 괴물 하나가 슬피 우는 소리
  else if (kind === 'static') (noise(1.4, 3200, 1.1), noise(0.5, 900, 0.6), tone('square', 120, 60, 0.6, 0.06)); // 지직: 패트롤 신호가 흔들린다
  else if (kind === 'untick') (tone('square', 1900, 2700, 0.045, 0.22), noise(0.03, 4200, 0.7), tone('sine', 240, 80, 0.35, 0.35, 0.004, 0.02)); // 띡: 초침이 거꾸로 한 칸(째깍보다 높게 치켜 올리고 낮게 울린다)
  else if (kind === 'bell') (tone('sine', 392, 390, 3.2, 0.45, 0.004), tone('sine', 784, 780, 2.2, 0.18, 0.004), tone('sine', 1176, 1170, 1.4, 0.1, 0.004), tone('triangle', 196, 195, 3.6, 0.12, 0.01));
  // 호수의 심장(국왕 역병 2단계)
  else if (kind === 'shell') (noise(0.85, 480, 0.8), tone('sine', 48, 95, 0.85, 0.32, 0.35)); // 검은 물이 휘감아 오른다
  else if (kind === 'clang') (tone('square', 900, 700, 0.07, 0.1), tone('triangle', 430, 380, 0.25, 0.22), noise(0.12, 1400, 0.45)); // 막힘: 둔탁한 쇠 + 물
  else if (kind === 'heartRise') (noise(0.55, 650, 1.1), tone('sine', 95, 38, 0.55, 0.45)); // 물이 터지며 솟는다
  else if (kind === 'beat') (tone('sine', 62, 44, 0.16, 0.6, 0.004), tone('sine', 58, 40, 0.14, 0.45, 0.004, 0.18)); // 쿵-쿵
  else if (kind === 'heartBreak') (tone('sawtooth', 120, 38, 0.5, 0.4, 0.004), tone('sine', 70, 28, 0.6, 0.6), noise(0.4, 900, 1.3)); // 심장이 터진다
  else if (kind === 'shellBreak') (noise(0.35, 4200, 0.9), tone('triangle', 2400, 1500, 0.25, 0.14), tone('triangle', 3100, 1900, 0.2, 0.1, 0.005, 0.06)); // 막이 유리처럼 깨진다
  else if (kind === 'sink') (noise(1.0, 340, 0.65), tone('sine', 120, 38, 1.0, 0.25, 0.2)); // 거품을 내며 가라앉는다
  else if (kind === 'drum') (tone('sine', 110, 48, 0.28, 0.7, 0.004), noise(0.05, 400, 0.4));
  else if (kind === 'snare') (noise(0.14, 1900, 0.9), tone('triangle', 240, 180, 0.08, 0.15));
  else if (kind === 'fanfare') [262, 330, 392, 523].forEach((f, i) => (tone('sawtooth', f, f, i === 3 ? 0.7 : 0.2, 0.07, 0.02, i * 0.2), tone('square', f * 2, f * 2, i === 3 ? 0.7 : 0.2, 0.025, 0.02, i * 0.2)));
  else if (kind === 'swell') (tone('sine', 220, 880, 1.2, 0.35, 0.9), tone('sine', 330, 1320, 1.2, 0.15, 0.9));
  else (tone('sine', 90, 38, 1.1, 0.9, 0.01), noise(0.35, 300, 1.2), tone('triangle', 660, 640, 1.6, 0.12, 0.02));
}

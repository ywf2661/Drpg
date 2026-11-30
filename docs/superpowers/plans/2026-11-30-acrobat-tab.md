# 궁수 곡예 탭 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 궁수 사냥 탭(덫·밀쳐내기 사격·덫 숙련·사냥터)을 곡예 탭(갈고리 화살·공중제비 사격·기세·숨 멈춤)으로 통째로 바꾼다.

**Architecture:** 새 스킬은 `src/sim/ranger.ts`에 두고, 이동은 기존 구르기 phase(`'roll'`)에 속도·착지 후처리를 얹어 다시 쓴다. 갈고리는 `w.shots`가 아니라 자기 칸(`w.grapple`)에서 날아, 숨 멈춤 동안에도 제 속도로 난다. 숨 멈춤은 `step()`에서 "세상 차례"를 `BREATH.scale` 비율로만 돌리는 방식(누적기 `w.slowAcc`)이다. 주인공 몫(쿨다운·입력·주인공 행동·갈고리)은 매 틱 돈다.

**Tech Stack:** TypeScript, vitest(`npm test`, 파일 하나는 `npx vitest run <파일>`), three.js 화면(`src/render/*`), HUD(`src/hud.ts`).

**Spec:** `docs/superpowers/specs/2026-11-27-acrobat-tab-design.md`

## Global Constraints

- 사격·하늘·매 탭은 건드리지 않는다. 화살비 수치도 그대로.
- 갈고리로 벽을 넘지 않는다. 붙는 데서 끝난다.
- 회수(꽂힌 화살 되돌리기)는 넣지 않는다.
- 탭 이름 `사냥` → `곡예`. 코드 이름 `trap→grapple`, `push→flip`, `snare→momentum`, `hunt→breath`. 옛 저장의 단계·칸·장비 옵션·룬 이름을 그대로 옮긴다.
- 시작 수치: 갈고리(재사용 5초, 사거리 9m, 끌려가는 속도 18m/s, 걷어차기 배율 1.2, 기절 1초, 5단계 충전 2), 공중제비(3m 물러남, 반경 1.8m, 화살 5발, 배율 1.0, 재사용 6초), 기세(`0.8 + 0.1 × (단계 − 1)`초, 치명 2배, 화살 속도 1.3배), 숨 멈춤(3초, 5단계 3.5초, 재사용 18초, 배율 0.04).
- 스킬 설명은 자연스러운 한국어로, 실제 동작 그대로.
- 옆 세션(뱃사공 4층)이 `ferryman.ts`·4구역 생성을 고친다. `ferryman.ts`는 건드리지 않는다. `world.ts`의 보스 분기 줄(`think`/`act` 안의 skin 분기)은 고치지 않는다. main 머지 전에 main을 다시 받아 맞춘다.

## 이 계획에서 정한 것(설계서가 열어 둔 것)

- 갈고리 투사체는 사슬 가르기 `hook`의 날기·되감기 모양을 따르되, 자기 칸 `w.grapple`에서 `tickGrapple`이 돌린다(숨 멈춤 동안 제 속도로 나야 해서 `fly`에 넣지 않는다). 갈고리 날아가는 속도 32m/s(사슬과 같음), 졸개 되감기 24m/s, 앞에 놓는 거리 1m.
- "큰 적" = `heavy(e) || e.kind === 'warrior' || e.elite`. 나머지는 작은 적.
- 큰 적을 걷어찬 뒤 튕겨 나오는 거리 1.5m.
- 빗나가면 그 칸의 재사용 대기를 절반으로 줄인다(`tickGrapple`이 갈고리가 돌아올 때 고친다).
- 5단계 충전: `w.grappleSpare`(남은 한 번)와 `w.grappleRefill`(다시 채우기까지 초). 쓰면 칸 대기를 0으로 두고 여분을 쓴다.
- 공중제비 화살: `w.volleys`에 떠난 자리 하나(r 1.8, 0.15초 뒤, blast `'rain'`). "5발"은 그림이다.
- 기세 착지 = 주인공 `'roll'` phase가 끝나는 순간(구르기·갈고리·공중제비 모두). 배운 궁수에게만.
- 숨 멈춤은 dt를 곱하지 않고 세상 차례를 건너뛴다. `DT`가 상수로 수백 곳에 박혀 있어서다. 0.04면 25틱에 한 번 세상이 한 틱 돈다.
- 봇은 새 빌드 `acrobat`(`['pierce', 'grapple', 'flip', 'breath']`)으로 곡예를 잰다. 기본 궁수 빌드는 덫 자리가 갈고리가 된다.

## Review Focus

1. 숨 멈춤 중에 층이 바뀌거나(계단·출구) 주인공이 죽는다 → 다음 층은 평소 속도. `createWorld`가 새로 만들고, 죽으면 `slowT = 0`. (Task 5 테스트)
2. 숨 멈춤 중 갈고리로 큰 적을 걷어찬다 → 걷어차기 피해·기절은 바로 들어가고(주인공 행동), 적 움직임만 느리다. (Task 5 테스트)
3. 갈고리가 사슬 문·닫힌 문·물에 맞는다 → 물 위는 날아가고(seeThrough), 막힌 칸 앞 걸을 수 있는 칸에서 멈춘다. 맵 가장자리에서 맵 밖으로 나가지 않는다. (Task 2 테스트)
4. 공중제비를 벽에 등을 대고 쓴다 → 제자리에서 돌고(구르기와 같다) 화살은 떠난 자리에 떨어진다. (Task 3 테스트)
5. 기세와 치명 패시브가 같이 있다 → 착지 직후 화살 피해는 정확히 2배(4배 아님). (Task 4 테스트)

---

### Task 1: 이름 바꾸기 · 저장 옮기기 · 덫 코드 지우기

**Files:**
- Modify: `src/sim/rules.ts` (SkillId 줄 13, TREES 궁수 줄 37, `World.traps` 줄 457, `PUSH`·`TRAP`·`SNARE`·`HUNT` 줄 1023-1031, `Blast.kind`의 `'trap'`)
- Modify: `src/sim/ranger.ts` (trapStat·pushStat·snareStat·huntStat, `pushShot`·`trap`·`hunt`·`tickTraps`, `arrowHit`의 `s.push` 줄)
- Modify: `src/sim/world.ts` (줄 6 import, 줄 35 export, 줄 43 BASIC, 줄 146 createWorld의 `traps`, 줄 230 tickTraps, 줄 486 CASTS)
- Modify: `src/save.ts:135` (이름 바꾸기 줄)
- Modify: `src/hud.ts` (줄 33 import, SKILL_INFO 줄 377-380, ICON 줄 415, ORIGINAL 줄 424)
- Modify: `src/main.ts:620-628` (조준 모양), `src/render/props.ts` (덫 카드·`trapCards`·`'trap'` 폭발 그림), `src/audio/events.ts:83` (`trap` 소리)
- Modify: `src/sim/bot.ts:20` (`HAWK_BUILD`의 `'trap'` → `'grapple'`)
- Test: `src/save.test.ts`, `src/sim/tree.test.ts`, `src/sim/ranger.test.ts`

**Interfaces:**
- Produces: SkillId `'grapple' | 'flip' | 'momentum' | 'breath'`. TREES ranger 1번 탭 `{ name: '곡예', skills: ['grapple', 'flip', 'momentum', 'breath'] }`. `BASIC.ranger = ['pierce', 'grapple', 'rain', 'focus']`. 상수 `GRAPPLE`, `FLIP`, `MOMENTUM`, `BREATH`(값은 아래). 이 Task에서 `CASTS`에는 아직 새 스킬이 없다(Task 2·3·5가 넣는다).

```ts
// rules.ts — 사냥 상수 자리에
export const GRAPPLE = { cd: 5, range: 9, hook: 32, speed: 18, back: 24, hold: 1, mult: 1.2, stun: 1, bounce: 1.5 }; // 갈고리 화살(곡예 1)
export const FLIP = { cd: 6, dist: 3, radius: 1.8, mult: 1, arrows: 5, delay: 0.15 }; // 공중제비 사격(곡예 2)
export const MOMENTUM = { time: 0.8, step: 0.1, speed: 1.3 }; // 기세(곡예 패시브)
export const BREATH = { cd: 18, time: 3, master: 0.5, scale: 0.04 }; // 숨 멈춤(곡예 궁극)
```

- [ ] **Step 1: 실패하는 저장 테스트를 쓴다** (`src/save.test.ts`)

```ts
test('사냥 탭을 배운 옛 저장은 곡예 탭으로 옮겨진다', () => {
  // 기존 ranger 저장 픽스처(줄 116)를 옛 이름으로 만들어 encode → 문자열에서 새 이름을 옛 이름으로 되돌려 decode
  const old = { ...ranger, ranks: { pierce: 2, trap: 3, push: 1, snare: 2, hunt: 1 }, keys: { cleave: 'pierce', dash: 'trap', shout: 'push', throw: 'hunt' } };
  const r = decodeSave(JSON.stringify({ ...encodedBase, ...old }))!; // 파일의 기존 encode 도우미를 쓴다
  expect(r.ranks).toMatchObject({ grapple: 3, flip: 1, momentum: 2, breath: 1 });
  expect(r.keys).toEqual({ cleave: 'pierce', dash: 'grapple', shout: 'flip', throw: 'breath' });
});
test('이름 바꾸기가 정예 사냥꾼(hunter…) 장비 이름을 건드리지 않는다', () => {
  // mods에 { kind: 'unique', u: 'hunterBoots' }가 든 저장을 decode → u가 그대로 'hunterBoots'
});
```

줄 116의 기존 테스트는 `trap` → `grapple`로 바꾼다.

- [ ] **Step 2: 실패를 확인한다**

Run: `npx vitest run src/save.test.ts`
Expected: FAIL (`grapple`이 SkillId에 없어 tsc/검사에서 거부되거나 ranks가 옮겨지지 않음)

- [ ] **Step 3: 이름 바꾸기 + 덫 코드 지우기**

- `save.ts:135`의 replace 줄 끝에 `"trap|push|snare|hunt"`를 `(?=["+])` 앞보기로 각각 `"grapple|flip|momentum|breath`로 바꾸는 replace 넷을 더한다. 앞보기 때문에 `"hunterBoots"`는 안 걸린다. 주석에 옛→새를 적는다.
- `rules.ts`: SkillId·TREES·위 상수로 바꾸고 `World.traps`, `Blast.kind`의 `'trap'`, `Shot.push`를 지운다.
- `ranger.ts`: 덫·밀쳐내기·사냥터 함수와 stat을 지운다. `arrowHit`은 `knock(..., KNOCK.axe)`만 남긴다. 파일 머리 주석의 탭 이름을 곡예로.
- `world.ts`: import·export·CASTS·tickTraps 줄·createWorld의 `traps: []`를 지운다. BASIC ranger를 바꾼다.
- `hud.ts`: SKILL_INFO 넷을 새 이름으로(이 Task에서는 `stat` 없이 이름·`desc`만, Task 6에서 완성). ICON `grapple: 1, flip: 0, momentum: 1, breath: 1`. ORIGINAL에서 `'trap'`을 뺀다(갈고리는 덫 그림을 빌리니 이름 글자를 얹는다).
- `main.ts`: `push`·`trap`·`hunt` 조준 줄을 지운다(새 조준은 Task 2).
- `render/props.ts`·`audio/events.ts`: 덫 카드·덫 폭발 그림·덫 소리를 지운다. 덫 그림 import가 안 쓰이게 되면 지운다(그림 파일은 둔다).
- `bot.ts:20`: `HAWK_BUILD`의 `'trap'` → `'grapple'`.

- [ ] **Step 4: 덫·밀쳐내기 테스트를 정리한다**

`ranger.test.ts`의 덫 테스트 6개(줄 86-137, 221)와 밀쳐내기 테스트(줄 55), `tree.test.ts`의 push·snare·hunt 테스트(줄 259-290)를 지운다. 파일 머리 주석을 고친다.

- [ ] **Step 5: 통과를 확인한다**

Run: `npx tsc --noEmit && npx vitest run src/save.test.ts src/sim/tree.test.ts src/sim/ranger.test.ts src/sim/legend.test.ts`
Expected: PASS, 타입 오류 0

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "궁수 사냥 탭 → 곡예 탭 이름 바꾸기: 덫·밀쳐내기·덫 숙련·사냥터 코드를 지우고 옛 저장을 갈고리·공중제비·기세·숨 멈춤으로 옮긴다"
```

---

### Task 2: 갈고리 화살 `grapple`

**Files:**
- Modify: `src/sim/rules.ts` (World에 `grapple`, `grappleSpare`, `grappleRefill`, `kick`, `rollSpeed` 필드)
- Modify: `src/sim/ranger.ts` (`grappleStat`, `grapple`, `tickGrapple`)
- Modify: `src/sim/abilities.ts:471-482` (`rollStep`: 속도 덮어쓰기·착지 후처리)
- Modify: `src/sim/world.ts` (createWorld 초기값, CASTS, step에서 `tickGrapple`·여분 채우기, `cast`의 충전 처리)
- Modify: `src/main.ts` (조준: 관통 사격과 같은 `ARROW` 모양, 사거리 `GRAPPLE.range`)
- Test: `src/sim/acrobat.test.ts` (새 파일, `ranger.test.ts`의 `ranger()`·`run()` 도우미를 같은 모양으로 둔다)

**Interfaces:**
- Consumes: `GRAPPLE`(Task 1), `heavy`·`stun`·`skillHit`·`roll`·`keyOf`·`KEY_CD`.
- Produces:
  - `World.grapple: { x: number; z: number; dx: number; dz: number; left: number; drag?: number; back?: boolean } | null`
  - `World.grappleSpare: boolean`, `World.grappleRefill: number`
  - `World.kick: number | null` — 끌려가서 걷어찰 적 id
  - `World.rollSpeed: number` — 0이면 `ROLL.speed`, 아니면 이 속도로 구른다(끝나면 0으로)
  - `grappleStat(w): { cd: number; mult: number }` = `{ cd: GRAPPLE.cd - 0.3 * cdExt(w, 'grapple'), mult: (GRAPPLE.mult + 0.2 * ext(w, 'grapple')) * syn(w, 'grapple') }`
  - `grapple(w, hero, x?, z?): number` — 조준점(없으면 `aimDir`로 가까운 적 → 바라보는 쪽)으로 갈고리를 쏘고 cd를 돌려준다. 이미 날고 있으면 0.
  - `tickGrapple(w, hero): void` — 매 틱(숨 멈춤과 무관하게) 갈고리를 돌린다
  - `export function landed(w, hero): void` (ranger.ts) — `rollStep`이 구르기가 끝날 때 부른다. 이 Task에서는 `w.kick` 걷어차기만, Task 3·4가 더한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`src/sim/acrobat.test.ts`)

```ts
test('갈고리: 벽에 쏘면 벽 앞 걸을 수 있는 칸까지 끌려가고, 가는 동안 맞지 않는다', () => {
  const w = ranger(['H.......#']); // 주인공 (0.5, 0.5), 벽 칸 x=8
  grappleReady(w); // ranks grapple 1, keys.dash = 'grapple'
  run(w, 1, [{ type: 'dash', x: 8.5, z: 0.5 }]);
  run(w, 5);
  expect(w.entities[0].phase).toBe('roll'); // 끌려가는 중(무적)
  run(w, 60);
  expect(Math.floor(w.entities[0].x)).toBe(7);
  expect(walkable(w.grid, Math.floor(w.entities[0].x), 0)).toBe(true);
});
test('갈고리: 맵 가장자리로 쏴도 맵 밖·벽 안에 끼이지 않는다', () => { /* 열린 맵 끝 쪽으로, 끝난 뒤 칸이 walkable */ });
test('갈고리: 물 위로는 날아가 건너편 벽 앞까지 끌려가지만 물 칸에서 멈춘다', () => { /* 'u' 칸을 둔 맵: 끝난 칸이 walkable */ });
test('갈고리: 작은 적은 내 앞(1m)으로 끌려온다', () => {
  // 'H.....s' 졸개: 끝난 뒤 dist(hero, m) ≈ GRAPPLE.hold (±0.3), 주인공 자리는 그대로
});
test('갈고리: 보스는 내가 날아가 걷어차고, 보스는 기절하며 나는 1.5m 튕겨 나온다', () => {
  // 보스까지 날아간 뒤: boss.hp < maxHp, boss.stunT > 0.5, 끝난 주인공-보스 거리 ≈ GRAPPLE.hold + GRAPPLE.bounce (±0.4)
});
test('갈고리: 아무것도 안 맞으면 재사용 대기가 절반만 든다', () => {
  // 넓은 빈 맵: 끝난 뒤 w.dashCd ≈ grappleStat(w).cd / 2 - 흐른 시간 (±0.1)
});
test('갈고리 5단계: 연달아 두 번 쓸 수 있고, 여분은 재사용 시간 뒤 다시 찬다', () => {
  // rank 5: 첫 사용 뒤 dashCd === 0, 두 번째 뒤 dashCd > 0, grappleRefill 뒤 grappleSpare === true
});
```

- [ ] **Step 2: 실패를 확인한다**

Run: `npx vitest run src/sim/acrobat.test.ts`
Expected: FAIL (`grapple` 시전이 없음)

- [ ] **Step 3: 구현**

- `grapple`: `w.grapple`을 놓고 `w.casts++`, cd를 돌려준다. 바라보는 쪽을 조준 쪽으로.
- `tickGrapple`(날기): 걸음 `GRAPPLE.hook * DT`. 다음 칸이 `seeThrough`가 아니면 벽에 맞은 것이다. 지금 자리에서 주인공 쪽으로 0.25m씩 당기며 `walkable`인 첫 점(칸 가운데 아님, 그 점)을 찾아 그쪽으로 구른다(`phase 'roll'`, `phaseT` = 그 점까지 거리, `w.rollSpeed = GRAPPLE.speed`, `dx/dz` = 그쪽 단위벡터). 못 찾으면 빗나감으로. 사슬 문이면 `openGate`(관통 사격과 같다).
- 적에 맞음(`AXE.hit` 반경): 작은 적이면 `back`·`drag`로 사슬 되감기와 같이 `GRAPPLE.back`으로 끌어와 주인공 앞 `GRAPPLE.hold`에 놓는다(끌려오는 동안 적은 아무것도 못 한다: 사슬과 같은 줄). 큰 적이면 `w.kick = id`로 두고, 적 앞 `GRAPPLE.hold`까지의 거리로 구른다(`rollSpeed = GRAPPLE.speed`).
- `left <= 0`: 빗나감. `keyOf(w, 'grapple')` 칸의 대기를 `min(지금, cd / 2)`로 줄인다(5단계에서 여분을 썼다면 그 여분을 돌려준다).
- `rollStep`: `w.rollSpeed || ROLL.speed`(활강이 아니면). 구르기가 끝나면 `w.rollSpeed = 0`, `landed(w, hero)`.
- `landed`: `w.kick`이 산 적이면 `skillHit(roll × grappleStat.mult)`, `stun(GRAPPLE.stun)`, `w.kick = null`, 그 적 반대쪽으로 `GRAPPLE.bounce` 구르기(기본 속도).
- `world.ts` `cast`: 칸 대기를 적은 다음 `id === 'grapple'`이면 `mastered && w.grappleSpare` → 칸 대기 0, `grappleSpare = false`, `grappleRefill = cd`. `step`: 대기가 도는 곳에서 `mastered(w,'grapple') && !w.grappleSpare && (w.grappleRefill -= DT) <= 0` → `grappleSpare = true`.
- `step`: `tickGrapple`은 `advance` 뒤, 엔티티 반복 앞에 둔다.

- [ ] **Step 4: 통과를 확인한다**

Run: `npx vitest run src/sim/acrobat.test.ts src/sim/ranger.test.ts`
Expected: PASS

- [ ] **Step 5: Commit** — `git commit -m "갈고리 화살: 벽엔 그 앞까지 끌려가고, 작은 적은 끌어오고, 큰 적은 날아가 걷어차고 튕겨 나온다. 빗나가면 대기 절반, 5단계 충전 2"`

---

### Task 3: 공중제비 사격 `flip`

**Files:**
- Modify: `src/sim/ranger.ts` (`flipStat`, `flip`, `landed`에 5단계 화살)
- Modify: `src/sim/rules.ts` (World에 `flipFrom: [number, number] | null`)
- Modify: `src/sim/world.ts` (createWorld, CASTS)
- Test: `src/sim/acrobat.test.ts`

**Interfaces:**
- Consumes: `FLIP`, `landed`, `w.rollSpeed`(Task 2), `aimDir`, `volley`(ranger.ts 안).
- Produces: `flipStat(w): { cd: number; mult: number }` = `{ cd: FLIP.cd - 0.3 * cdExt(w, 'flip'), mult: (FLIP.mult + 0.2 * ext(w, 'flip')) * syn(w, 'flip') }`, `flip(w, hero, x?, z?): number`.

- [ ] **Step 1: 실패하는 테스트**

```ts
test('공중제비: 바라보는 반대쪽으로 3m 물러나고, 떠난 자리 1.8m 안의 적이 맞는다', () => {
  // 'H.s' 맵을 넓게: 주인공이 졸개를 보고 쓴다 → 끝난 뒤 주인공은 졸개 반대쪽으로 ≈3m(±0.3), 졸개 hp 감소, 3m 밖 적은 그대로
});
test('공중제비: 도는 동안 맞지 않는다', () => { /* 도는 중 phase === 'roll' */ });
test('공중제비: 벽에 등을 대고 쓰면 제자리에서 돌고 화살은 떠난 자리에 떨어진다', () => { /* 끝난 자리 walkable, 졸개 hp 감소 */ });
test('공중제비 5단계: 착지하며 떠난 자리 쪽으로 관통 화살을 한 발 더 쏜다', () => {
  // rank 5: 착지 틱 뒤 w.shots에 kind 'pierce' 하나, 방향이 떠난 자리 쪽
});
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/sim/acrobat.test.ts` → FAIL

- [ ] **Step 3: 구현**

- `flip`: `aimDir(w, hero, PIERCE.aim, x, z)`로 앞쪽을 정하고, 그 반대쪽으로 `phase 'roll'`, `phaseT = FLIP.dist`(구르기와 같은 벽 처리), 바라보는 쪽은 앞쪽 그대로. 떠난 자리에 `w.volleys.push({ x, z, r: FLIP.radius, t: FLIP.delay, left: 1, mult: st.mult, later: st.mult, blast: 'rain' })`. 5단계면 `w.flipFrom = [x, z]`. `w.casts++`, cd를 돌려준다. 구르기 대기(`rollCd`)는 건드리지 않는다.
- `landed`: `w.flipFrom`이 있으면 그쪽으로 관통 화살 한 발(`volley`와 같은 모양, 배율 `pierceStat(w).mult`), `flipFrom = null`.

- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS

- [ ] **Step 5: Commit** — `"공중제비 사격: 뒤로 3m 돌며 물러나고 떠난 자리에 화살이 쏟아진다. 5단계는 착지하며 관통 화살 한 발"`

---

### Task 4: 기세 `momentum`

**Files:**
- Modify: `src/sim/ranger.ts` (`momentumStat`, `crit`, `shaft`·`volley`의 속도, `landed`)
- Modify: `src/sim/rules.ts` (World `momentumT: number`, Shot `fast?: number`)
- Modify: `src/sim/abilities.ts` `fly`(줄 637-638: 걸음에 `s.fast ?? 1` 곱하기)
- Modify: `src/sim/world.ts` (createWorld, step에서 `momentumT` 줄이기)
- Test: `src/sim/acrobat.test.ts`

**Interfaces:**
- Produces: `momentumStat(w): { time: number }` = `{ time: MOMENTUM.time + MOMENTUM.step * ext(w, 'momentum') }`. 착지하면 `rank(w, 'momentum')`일 때 `w.momentumT = time`, `w.combos.push({ ..., kind: 'momentum' })`(글자 "기세"는 Task 6 화면).

- [ ] **Step 1: 실패하는 테스트**

```ts
test('기세: 구르기로 착지한 직후 화살은 반드시 치명타이고 1.3배 빠르다', () => {
  // momentum 1, crit 0: 구르기 → 착지 직후 평타 화살 dmg === 2 × roll 값(난수 고정 world), shot.fast === MOMENTUM.speed
});
test('기세: 시간이 지나면 보통 화살이다', () => { /* 착지 + 0.9초 뒤 화살: fast 없음, 치명 아님 */ });
test('기세와 치명 패시브가 겹쳐도 2배를 두 번 곱하지 않는다', () => { /* crit 5(확률 30%)와 함께: 착지 직후 화살 dmg ≤ 2 × 기본 */ });
test('기세: 갈고리·공중제비 착지도 기세를 준다', () => { /* 각각 끝난 뒤 momentumT > 0 */ });
```

- [ ] **Step 2: 실패 확인** — FAIL

- [ ] **Step 3: 구현** — `crit(w)`는 `w.momentumT > 0`이면 난수를 쓰지 않고 2. `shaft`·`volley`가 만드는 화살에 기세 중이면 `fast: MOMENTUM.speed`. `landed` 맨 앞에서 기세를 건다.

- [ ] **Step 4: 통과 확인** — PASS

- [ ] **Step 5: Commit** — `"기세: 구르기·갈고리·공중제비로 착지한 직후 화살은 반드시 치명타, 1.3배 빠르게"`

---

### Task 5: 숨 멈춤 `breath`

**Files:**
- Modify: `src/sim/rules.ts` (World `slowT: number`, `slowAcc: number`, `breathFlash: number`)
- Modify: `src/sim/ranger.ts` (`breathStat`, `breath`, `releaseBreath`)
- Modify: `src/sim/world.ts` (`step`의 세상 차례, `cast`의 다시 누르기·갈고리 대기 없음, CASTS, 죽으면 풀기)
- Test: `src/sim/acrobat.test.ts`

**Interfaces:**
- Produces:
  - `breathStat(w): { cd: number; time: number }` = `{ cd: BREATH.cd - cdExt(w, 'breath'), time: BREATH.time + (mastered(w, 'breath') ? BREATH.master : 0) }`
  - `breath(w, hero): number` — `w.slowT = time`, `w.slowAcc = 0`, cd를 돌려준다
  - `releaseBreath(w, key: SkillName): void` — 그 칸 대기를 `max(0, 대기 − w.slowT)`, `slowT = 0`, `breathFlash = 0.3`(화면 번쩍임, 매 틱 줄어든다)
  - `export const worldTurn = (w: World): boolean` (world.ts) — 숨 멈춤이 아니면 true. 숨 멈춤이면 `slowAcc += BREATH.scale`, 1을 넘으면 1을 빼고 true

- [ ] **Step 1: 실패하는 테스트**

```ts
test('숨 멈춤: 동안 적은 거의 안 움직이고 주인공은 제 속도로 걷는다', () => {
  // 1초(60틱) 동안 적이 걸은 거리 < 평소의 0.1, 주인공이 걸은 거리 ≈ 평소(±10%)
});
test('숨 멈춤: 쏜 화살은 풀린 뒤에야 맞는다', () => {
  // 숨 멈춤 중 관통 사격 → 3초 동안 적 hp 그대로 → 풀린 뒤 1초 안에 hp 감소
});
test('숨 멈춤: 화살비는 하늘에 멈춰 있다가 풀린 뒤 떨어진다', () => { /* 위와 같은 꼴, rain */ });
test('숨 멈춤: 다시 누르면 바로 풀리고 남은 시간만큼 재사용 대기가 준다', () => {
  // 1초 뒤 다시 누름 → slowT === 0, 칸 대기 ≈ breathStat.cd − 1 − 2(남은 시간) (±0.1)
});
test('숨 멈춤: 안 누르면 3초 뒤 저절로 풀린다(5단계 3.5초)', () => {});
test('숨 멈춤: 갈고리 화살은 재사용 대기 없이 쓴다', () => { /* 숨 멈춤 중 갈고리 두 번 연속 나간다 */ });
test('숨 멈춤: 주인공의 쿨다운은 제 속도로 돈다', () => { /* 관통 사격 대기가 1초에 1초 준다 */ });
test('숨 멈춤 중 갈고리로 보스를 걷어차면 피해·기절은 바로 들어간다', () => {});
test('숨 멈춤 중 주인공이 죽으면 풀린다, 새 층은 평소 속도', () => { /* hp 0 → slowT === 0, createWorld → slowT === 0 */ });
test('숨 멈춤: 세상 차례 목록 — 적·적 화살·주인공 화살·화살비·매·불길·구역은 느리고, 입력·구르기·갈고리·쿨다운은 1배', () => {
  // 각 항목 하나씩 1초 뒤 변화량을 평소와 비교하는 표 테스트
});
```

- [ ] **Step 2: 실패 확인** — FAIL

- [ ] **Step 3: 구현**

- `step` 맨 앞에서 `const turn = worldTurn(w)`. 이미 있는 순서를 그대로 두고 아래 줄들만 `if (turn)`으로 감싼다: `tickWard`, `tickStorm`, `tickAura`, `tickGhosts`, `tickVolleys`, `tickTwin`, `tickGales`, `pools`, `tickCurses`, `tickCuts`, `tickEdge`, `tickAllies`, `bindLife`, `fly`, `tickHawks`, `tickZones`, `tickFires`, `separate`, `unseal`, `tickGimmicks`. 엔티티 반복은 `if (e !== hero && !turn) continue;`를 맨 앞에. 그 밖(대기·버프 시간·`regen`·자원·`command`·`advance`·주인공 `act`·`tickGrapple`·`reachChest`·`pickup`)은 매 틱.
- `slowT`·`breathFlash`는 대기와 같은 곳에서 `DT`씩 줄인다. 주인공이 죽으면 `slowT = 0`.
- `cast`: 칸 확인보다 먼저 `id === 'breath' && w.slowT > 0`이면 `releaseBreath(w, key)` 하고 끝. 칸 대기를 적은 뒤 `id === 'grapple' && w.slowT > 0`이면 칸 대기 0(Task 2의 충전보다 앞).

- [ ] **Step 4: 통과 확인** — `npx vitest run src/sim/acrobat.test.ts src/sim/world.test.ts src/sim/ranger.test.ts` → PASS(세상 차례 감싸기가 기존 world 테스트를 바꾸지 않는다)

- [ ] **Step 5: Commit** — `"숨 멈춤: 세상이 0.04배로 흐르고 주인공만 제 속도. 다시 누르면 풀리고 남은 시간만큼 대기가 준다, 그동안 갈고리는 대기 없음"`

---

### Task 6: 봇 · 설명 · 화면, 전체 테스트

**Files:**
- Modify: `src/sim/bot.ts` (궁수 분기 줄 104-115, `Build`·`SLOTS`에 `acrobat`)
- Modify: `src/hud.ts` (SKILL_INFO 넷의 `desc`·`cap`·`stat`, 숨 멈춤 게이지·푸른 막)
- Modify: `src/render/*` (갈고리 줄, 기세 고리·글자, 숨 멈춤 번쩍임·주인공 초록 잔상, 화살 갈 길 점선, 멈춘 화살비 그림자, 적 그림 애니메이션 느리게)
- Test: `src/sim/playthrough.test.ts`, `src/sim/acrobat.test.ts`

**Interfaces:**
- Consumes: 앞 Task의 World 필드(`grapple`, `momentumT`, `slowT`, `breathFlash`)와 stat 함수들.

- [ ] **Step 1: 봇 테스트를 쓴다**

```ts
// acrobat.test.ts
test('봇(궁수 기본): 붙은 적이 있으면 그 반대쪽으로 갈고리를 쏜다', () => { /* 봇 한 번 판단: dash 명령의 x,z가 적의 반대쪽 */ });
// playthrough.test.ts
test('궁수 곡예 빌드도 5층까지 깬다', { timeout: 300_000 }, () => {
  // playthrough(i + 1, true, true, 'ranger', 'dungeon', 'acrobat') 30판 → 깬 판 수 ≥ (잰 값 − 3). 잰 값은 주석에 적는다
});
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/sim/acrobat.test.ts` → FAIL

- [ ] **Step 3: 봇** — 궁수 분기: `ready('dash')`이고 4m 안에 적이 있으면 그 적 반대쪽 9m 지점으로 `dash`(갈고리). `acrobat` 빌드면 `shout`(공중제비)는 2m 안에 적이 있을 때, `throw`(숨 멈춤)는 8m 안에 보스·해골 왕이 있을 때. 줄 104 주석을 고친다.

- [ ] **Step 4: 설명(hud.ts)** — 실제 동작 그대로. 예:
  - 갈고리 화살: "겨눈 쪽으로 갈고리를 쏜다. 벽에 걸리면 그 앞까지 날아가고, 작은 적은 끌어오고, 큰 적에겐 날아가 걷어찬다" / cap "연달아 두 번 쓸 수 있다" / stat `사거리 9m · 걷어차기 ${wd(mult)}, 1초 기절 · 빗나가면 대기 절반${cd}`
  - 공중제비 사격: "뒤로 공중제비를 돌며 물러나고, 방금 서 있던 자리에 화살을 쏟아붓는다. 도는 동안 맞지 않는다" / cap "착지하며 그 자리로 관통 화살을 한 발 더 쏜다"
  - 기세: "패시브 — 구르기·갈고리·공중제비로 내려선 직후 쏜 화살은 반드시 치명타가 되고 더 빨리 난다" / stat `착지 뒤 ${sec(time)}`
  - 숨 멈춤: "세상이 거의 멈추고 나만 움직인다. 그동안 쏜 화살은 떠 있다가 풀리는 순간 한꺼번에 날아간다. 갈고리는 대기 없이 쓴다. 다시 누르면 바로 풀리고, 남은 시간만큼 대기가 준다" / cap "0.5초 더 길다"
  - 탭 머리 "곡예"가 360px 폭 한 줄에 들어가는지 본다(두 글자라 같다).

- [ ] **Step 5: 화면** — 갈고리 줄(주인공 → `w.grapple` 선), 기세(`combos` kind `'momentum'`: 발밑 금색 고리 + "기세" 글자, `momentumT` 동안 활에 금빛), 숨 멈춤(`slowT > 0`: 푸른 막·가장자리 그늘·위쪽 가운데 남은 시간 게이지, 주인공 초록 잔상 꼬리, 주인공 화살 갈 길 점선, 떠 있는 화살비는 땅 그림자만, 적·투사체 그림 애니메이션 시계에 `BREATH.scale` 곱하기, 풀릴 때 `breathFlash`로 하얀 번쩍임). `npm run dev` 화면을 헤드리스 Chrome으로 PC·모바일(360px) 캡처해 본다.

- [ ] **Step 6: 전체 테스트**

Run: `npx tsc --noEmit && npm test`
Expected: 모두 PASS. 궁수 기본 playthrough의 기준(깬 판 ≥ 14, 사망 60~130)이 그대로 지켜진다. 깨지면 수치를 바꾸지 말고 봇의 갈고리 판단부터 본다. 그래도 크게 나빠지면 사용자에게 수치를 알린다.

- [ ] **Step 7: 설계서 상태 줄을 "구현됨(2026-11-30)"으로, 잰 판 수를 적는다. Commit** — `"곡예 탭 봇·설명·화면: 봇 갈고리 판단·곡예 빌드, 스킬 설명, 갈고리 줄·기세 고리·숨 멈춤 막과 게이지"`

- [ ] **Step 8: 옆 세션 확인 후 머지 준비** — `git fetch origin main && git merge --no-edit origin/main`, 다시 `npm test`, 브랜치 `claude/tender-einstein-05raci`에 푸시.

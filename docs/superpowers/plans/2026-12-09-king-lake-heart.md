# 호수의 심장 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 2회차 국왕의 추가 패턴을 해일 하나(공통)와 호수의 심장 하나(역병 2단계)로 줄인다.

**Architecture:**
- 지울 패턴(손아귀·행렬 삼키기·빨기·검은 비·거미줄·왕관)을 시뮬·그림·봇에서 먼저 걷어낸다.
- 그 뒤 `kingplague.ts`에 심장 상태 하나(`Heart`)를 두고, `kingraid.ts`의 `royal`/`kingTake`가 그 상태를 읽는다.
- 심장은 숨은 적(새 skin `lake_heart`)이다. 탭·자동 조준·피해 숫자는 기존 흐름을 그대로 탄다. 그림은 three.js로 직접 그린다.

**Tech Stack:** TypeScript, three.js 0.186, vitest(`npm test -- <파일>`), 확인 스크린샷은 playwright

**Spec:** [docs/superpowers/specs/2026-12-09-king-lake-heart-design.md](../specs/2026-12-09-king-lake-heart-design.md)

## Global Constraints

- 시뮬(`src/sim`)에 three.js·`Math.random` 금지. 난수는 `rand(w)`.
- 단색 도형은 예고 표시에만 쓴다. 연출은 높이를 쓰고, 예고 → 터짐 두 박자(`impact`·`burst`·`shockwave`)로 간다. PointLight는 하나를 옮겨 쓴다(기존 설계 §7-1).
- 게임 문구는 자연스러운 한국어로 쓴다. 대사는 스펙 그대로:
  - `KING_LAKE` = `…너도 왕이구나." 들판이 검은 호수로 변한다.`
  - 첫 심장 안내 = `국왕이 검은 물로 몸을 감쌌다. 호수에 떠오른 심장을 쳐라.`
- 수치는 스펙 §5 그대로 시작한다: `first 3, every 18, cast 0.8, rise 0.6, up 5, dist [8,10], away 6, hp 0.015, burst 0.03, kneel 4, take 1.5`.
- 테스트는 조각마다 관련 파일만 `npm test -- src/sim/<파일>.test.ts`로 돌린다. 전체 `npm test`(약 11분)는 마지막 커밋 직전에 한 번만.
  - `npx vitest`는 c: 소문자 경로에서 깨지니 쓰지 않는다.
- 타입 검사: `npx tsc --noEmit`.
- 커밋한 뒤 바로 `git push origin main`.
- **다른 세션이 같은 파일을 고치는 중이다**(`bot.ts`·`rules.ts`·`core.ts`·`hud.ts`·`skills.test.ts`에 커밋 안 된 변경이 있다).
  - 이 파일들은 커밋 직전에 `git show HEAD:<파일>`을 꺼내 내 변경만 얹은 판을 만들어 커밋한다. 작업 트리에는 두 변경이 함께 남게 한다.
  - `dps.test.ts`·`raiddps.test.ts`·`characters.zip`·`resource.test.ts`는 절대 stage하지 않는다.
- 그림 확인은 확대 스크린샷으로, PC(1280×800)와 모바일 세로(390×844) 둘 다 본다.

## Review Focus

1. **심장이 깨지는 틱에 국왕 체력이 burst 몫보다 적다** → 국왕이 그 자리에서 쓰러지고, 보상은 한 번만 나와야 한다.
   - `e.hp -= ...`로 직접 깎지 말고 `hurt`를 거친다.
   - 테스트: Task 2 `'깨는 순간 국왕 체력이 모자라면 그 자리에서 쓰러진다'`.
2. **심장이 떠 있는 동안 주인공이 변신한다**(검은 판 스킬·잔상 등) → 잔상의 주인공 사본이나 소환수가 친 것도 심장에는 제 피해, 막에는 0이어야 한다.
   - 테스트: Task 2 `'소환수가 막을 친 것도 0'`.
3. **심장 자리를 못 찾는다**(좁은 들판 가장자리) → 패턴을 쓰지 않고 쉬는 차례를 넘긴다. 국왕이 막만 두르고 심장이 없는 상태는 없어야 한다.
   - 테스트: Task 2 `'심장 자리가 없으면 막도 두르지 않는다'`.
4. **무릎 꿇은 동안 울부짖음 누적이 남아 있다** → 일어서자마자 울부짖으면 안 된다. 무릎 동안 `took`은 쌓이지 않고, 막을 두를 때 0으로 비운다.
   - 테스트: Task 2 `'무릎·막 동안 울부짖음이 쌓이지 않는다'`.
5. **빛 루트 왕의 역병이 쓰던 `pickRoyal2(['grab','tide'])`** → 손아귀가 빠진 뒤에도 해일은 그대로 나가야 한다.
   - 테스트: Task 1 `'빛 2단계: 왕의 역병도 검은 해일을 쓴다(손아귀는 없다)'`.

---

### Task 1: 빼기 — 손아귀·행렬 삼키기·빨기·검은 비·거미줄·왕관

이 조각만 끝나도 게임이 돌아야 한다. 국왕전은 1회차 패턴, 해일, 호수(커지기만)만 남는다.

**Files:**
- Modify:
  - `src/sim/kingraid2.ts` — `grab`·`devour` 타입·상수·틱·고르기를 지우고 `royalHeld`도 지운다. `folk`는 풍경으로 남긴다(`state: 'down'`만, 달아나기 코드는 `main.ts:1595` 역병 엔딩이 쓰면 남긴다).
  - `src/sim/kingplague.ts` — 빨기·비·거미줄·왕관을 지운다. `KPLAGUE`는 `at`·`grow`·`growT`만 남긴다. `PlagueKingdom = { t: number }`. `kingDraining`·`kingdomTake`·`pickPlague`·`plagueDone`은 지운다(Task 2가 새로 만든다).
  - `src/sim/kingraid.ts` — `KingPhase`에서 `grab`·`devour`·`rain`·`web`·`crown`을, `events`에서 그 패턴들의 이벤트를 뺀다. `royal`의 해당 `case`와 `pickPlague` 호출도 뺀다. `kingTake`에서 `kingdomTake`를 뺀다.
  - `src/sim/kinglight.ts:60-64`(devour 정리)를 지우고, `:151`은 `pickRoyal2(w, sh)`로 바꾼다.
  - `src/sim/world.ts:26,283` — `royalHeld`를 뺀다.
  - `src/sim/blight.ts:12,106-109` — `kingNeed`를 지우고 `PLAGUE_MAX`를 쓴다. `src/hud.ts:1563`, `src/main.ts:819`도 함께 바꾼다.
  - `src/sim/act3.ts:119-120` — `KING_LAKE`를 위 문구로 바꾸고 `KING_DRAINED`를 지운다. `src/main.ts:1964` 목록에서 `drained`도 뺀다.
  - `src/sim/bot.ts`
    - `:14` import를 정리한다.
    - `:111` 빨기 변신을 지운다.
    - `:286-287` 검은 비 표식과 `:317-340` 손아귀·왕관 회피를 지운다.
    - `:595` `probeKing` 반환에서 `grabbed`·`smash`·`webbed`·`drained`를 뺀다.
  - `src/render/kingfx2.ts:256-257,285-313` — 손아귀·삼키기 그림과 그 이벤트 연출, `grabLift`를 지운다.
  - `src/render/kingfx3.ts` — 빨기 실·비·거미줄·왕관을 지운다. 호수 번짐은 남긴다.
  - `src/render/kingmodel.ts:621-640` — `rain`·`crown`·`web` 자세를 지운다.
- Test:
  - `src/sim/kingraid2.test.ts` — 손아귀 두 개와 삼키기 세 개를 지운다.
  - `src/sim/kingplague.test.ts` — 빨기·변신 ×take·비·거미줄·왕관·덜 찬 변신 테스트를 지운다. 호수 테스트만 남긴다.
  - `src/sim/kingbot.test.ts`

**Interfaces:**
- Produces:
  - `pickRoyal2(w: World, e: Entity): 'tide' | null`
  - `royal2Done(w: World, phase: 'tide', t: number): boolean`
  - `Royal2 = { cd: { tide: number }; tides: Tide[]; folk: Folk[] }`
  - `PlagueKingdom = { t: number }`
  - `plagueKingdom`·`kingGrown`는 그대로 둔다.
  - `probeKing(...)`의 반환은 `{ won, dead, time, second, kingHp, taken, healed, kings, maxHp, cut, seep }`.

- [ ] **Step 1: 빛 루트 해일 테스트를 `kingraid2.test.ts`에 더한다(실패 확인용)**

```ts
test('빛 2단계: 왕의 역병도 검은 해일을 쓴다(손아귀는 없다)', () => {
  // 기존 '빛 2단계: 체력 50%…' 테스트의 준비를 그대로 쓴다: 2단계로 넘긴 뒤 two.cd.tide = 0
  // 왕의 역병(skin king_plague)이 쉬는 차례를 넘기도록 4초 돌린다
  expect(two.tides.length).toBeGreaterThan(0);
  expect('grab' in two).toBe(false);
});
```

- [ ] **Step 2: 돌려서 실패를 본다**

`npm test -- src/sim/kingraid2.test.ts` → FAIL(`'grab' in two`가 true).

- [ ] **Step 3: 위 Files 목록대로 지운다**

`kingbot.test.ts`는 이렇게 고친다.
- 빛: `expect(sum(light, (r) => r.cut)).toBeGreaterThanOrEqual(5)`는 그대로 둔다. `webbed + drained` 줄은 지운다.
- 역병: `drained` 줄은 지운다. `kings`(20)·`cut + seep`(0) 줄은 그대로 둔다.
- 승리 수 기대치는 Task 6에서 다시 잰다. 여기서는 손대지 않는다.

- [ ] **Step 4: 관련 테스트와 타입 검사를 통과시킨다**

```
npx tsc --noEmit
npm test -- src/sim/kingraid2.test.ts src/sim/kingplague.test.ts src/sim/kingraid.test.ts src/sim/blight.test.ts
```

둘 다 PASS여야 한다. `kingbot.test.ts`는 2분 걸리니 Task 6에서 돌린다.

- [ ] **Step 5: 게임에서 한 번 본다**

- `npm run dev`로 띄우고 `window.__game`(main.ts:1254)으로 2회차 역병 국왕전에 들어간다.
- 50% 아래로 깎아 호수가 번지는지, 해일이 나가는지, 콘솔에 오류가 없는지 본다.

- [ ] **Step 6: 커밋·푸시**

- `bot.ts`·`hud.ts`는 Global Constraints의 섞인 파일 절차를 따른다.
- 메시지: `국왕 2회차 패턴 정리 1: 손아귀·행렬 삼키기·역병 빨기·검은 비·거미줄·왕관 낙하 빼기(해일만 남김), 덜 찬 게이지 변신·변신 중 ×1.5 빼기`

---

### Task 2: 심장 규칙(시뮬)

**Files:**
- Modify:
  - `src/sim/kingplague.ts` — `KPLAGUE.heart`, `Heart`, 상태 진행, 고르기.
  - `src/sim/kingraid2.ts` — `tideAt`을 꺼내 해일 만들기를 함께 쓴다.
  - `src/sim/kingraid.ts` — 단계 `shell`, 무릎 동안 멈춤, `kingTake` 막·무릎 처리.
  - `src/sim/rules.ts`:
    - `Skin`에 `'lake_heart'`를 더한다.
    - `SKINS.lake_heart = { name: '호수의 심장', hp: 1, speed: 0 }`.
  - `src/render/sprites.ts:128` — `lake_heart`를 `king_arm`과 같은 줄로 둔다(그림은 render가 숨긴다).
  - `src/sim/core.ts:674` — `lake_heart`도 보상 없음.
  - `src/sim/world.ts:735` — `lake_heart`도 멈춰 있다.
- Test: `src/sim/kingplague.test.ts`

**Interfaces:**
- Consumes: Task 1의 `PlagueKingdom`·`Royal2`·`pickRoyal2`.
- Produces:

```ts
// kingplague.ts
export const KPLAGUE = { at, grow, growT, heart: { first: 3, every: 18, cast: 0.8, rise: 0.6, up: 5, sink: 0.6, dist: [8, 10], away: 6, hp: 0.015, burst: 0.03, kneel: 4, take: 1.5 } };
export type Heart = { stage: 'cast' | 'rise' | 'up' | 'kneel' | 'sink'; t: number; x: number; z: number; id: number | null };
export type PlagueKingdom = { t: number; cd: number; heart: Heart | null; blocked: number }; // blocked = 이번 막에서 주인공이 막힌 횟수
export const heartOf: (w: World) => Heart | null;
export const kingShelled: (w: World) => boolean;  // stage cast·rise·up
export const kingKneeling: (w: World) => boolean; // stage kneel
export function pickPlague(w: World, e: Entity, two: Royal2): 'shell' | null;
export const plagueDone: (t: number) => boolean;  // t >= heart.cast
// kingraid2.ts
export function tideAt(w: World, two: Royal2, ox: number, oz: number): void; // (ox,oz)→주인공 방향 해일 하나(기존 pickRoyal2 해일과 같은 모양)
// kingraid.ts
KingPhase에 'shell' 추가
events에 'shell' | 'heart' | 'blocked' | 'heartCue' | 'heartBreak' | 'kneel' | 'stand' | 'heartSink' 추가
```

`sink: 0.6`은 스펙 §5에 없던 값이다(가라앉는 그림 시간). 만드는 쪽이 정했다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`field()` 준비는 기존 것을 쓴다. 다만 `two.cd = { tide: 99 }`로 두고, `K.cd = 99`로 시험할 때만 연다. 테스트 이름과 확인할 것:

```ts
test('막을 두르면 국왕은 피해 0·막힘, 심장이 국왕에게서 dist m(옆쪽), 주인공에게서 away m 넘게 솟는다', () => {
  // K.cd = 0 → 다음 쉬는 차례에 s.phase === 'shell', s.events에 'shell'
  // kingTake(w, king, 1000, hero) === 0, w.combos 마지막 kind === 'ward', s.took 그대로
  // cast + rise 지나면 heart.id !== null, 그 개체 skin === 'lake_heart', hp === Math.round(king.maxHp * 0.015)
  // 국왕과 거리 8~10(± 칸 보정 1), 주인공과 거리 > 6
});
test('세 번째 막힘에 heartCue가 한 번 난다', () => { /* kingTake 세 번 → events.filter(heartCue).length === 1, 네 번째에도 1 */ });
test('소환수가 막을 친 것도 0', () => { /* from = 소환수 개체로 kingTake → 0, 'ward' 글자는 주인공 타격에만 */ });
test('깨면: 국왕이 burst 몫을 잃고 kneel초 무릎 — 어디를 쳐도 ×take, 치지 않는다, 지나면 일어선다', () => {
  // 심장 hp 0 → 다음 틱: 'heartBreak','kneel', king.hp ≈ 이전 − maxHp*0.03
  // 등 뒤에서 kingTake(1000) === 1500, s.phase === 'idle' 유지(공격 고르기 없음), 주인공 무피해
  // 4초 뒤 'stand', heartOf(w) === null, K.cd === 18
});
test('깨는 순간 국왕 체력이 모자라면 그 자리에서 쓰러진다', () => { /* king.hp = 10 → 깨면 king.state === 'dead' */ });
test('못 깨면: up초 뒤 가라앉고 그 자리에서 해일 하나, 국왕 회복 없음', () => {
  // cast+rise+up+sink 지나면 'heartSink', two.tides.length === 1, 심장 개체 dead, king.hp 그대로, 막 풀림
});
test('주인공이 죽으면 심장이 조용히 사라진다(해일 없음)', () => {});
test('심장이 있는 동안 새 해일·새 심장은 없다', () => { /* two.cd.tide = 0 이어도 tides 0, phase가 tide로 안 간다 */ });
test('심장 자리가 없으면 막도 두르지 않는다', () => { /* 국왕 둘레 12m 칸을 모두 벽으로(w.grid) → pickPlague === null, heart === null */ });
test('무릎·막 동안 울부짖음이 쌓이지 않는다', () => { /* s.took = 0 확인, 막 두를 때 s.took을 0으로 비운다 */ });
```

- [ ] **Step 2: 돌려서 실패를 본다**

`npm test -- src/sim/kingplague.test.ts` → FAIL(`heartOf` 없음).

- [ ] **Step 3: 구현한다**

**`pickPlague`**
- `!K.cd && !K.heart`일 때 심장 자리를 찾는다. 찾으면 `K.heart = { stage: 'cast', t: 0, x, z, id: null }`, `K.blocked = 0`으로 두고, `KingState.took = 0`으로 비우고 `'shell'`을 돌려준다.
- 자리 찾기(규칙이 하나로 정해지지 않으니 여기 둔다):

```ts
// 국왕→주인공 방향을 0으로, 옆쪽 ±(90°±40°)를 고르고 dist[1]부터 0.5m씩 줄여 dist[0]−3까지 찾는다
for (let r = H.dist[1]; r >= H.dist[0] - 3; r -= 0.5)
  for (let k = 0; k < 8; k++) {
    const a = toward + (k % 2 ? 1 : -1) * (Math.PI / 2 + (rand(w) - 0.5) * 2 * 0.7);
    const [x, z] = [e.x + Math.sin(a) * r, e.z + Math.cos(a) * r];
    if (walkable(w.grid, Math.floor(x), Math.floor(z)) && Math.hypot(x - hero.x, z - hero.z) > H.away) return [x, z];
  }
return null;
```

**`tickPlague` 단계** (`stage`별 `t`가 다 차면 다음으로)
- `cast` → `rise`: `spawnNear(w, 'minion', x, z, 0.01, -1, 'lake_heart')`로 심장을 세운다. 체력을 정하고 `'heart'` 이벤트.
- `rise` → `up`.
- `rise`·`up`에서 심장 개체가 죽으면:
  - `'heartBreak'`·`'kneel'` 이벤트.
  - 먼저 `stage = 'kneel'`로 바꾼다.
  - 그다음 `hurt(w, e, Math.round(e.maxHp * H.burst), heartEntity)`로 깎는다. 직접 빼지 말고 `hurt`를 거쳐야 쓰러짐과 보상이 한 번만 처리된다.
  - `from`이 심장 개체이므로 `kingTake` 맨 앞에서 `if (from?.skin === 'lake_heart') return raw;`로 막·무릎 배율·울부짖음을 모두 건너뛴다. 그래서 3%가 그대로 들어간다.
- `up`이 다 차면 심장 개체를 조용히 없애고(`hp 0`, `state 'dead'`) `sink`로 간다.
- `sink`가 다 차면 `tideAt(w, two, x, z)`로 해일을 내고 `'heartSink'`, `heart = null`, `cd = every`.
- `kneel`이 다 차면 `'stand'`, `heart = null`, `cd = every`.
- 주인공이 죽었으면 단계와 상관없이 개체를 없애고 `heart = null`, `cd = every`.

**`kingTake`**
- 맨 앞의 `kingSpared` 분기를 `kingSpared(w) || kingShelled(w)`로 넓힌다.
- 막이고 주인공의 타격이면 `K.blocked++`. 3이 되는 순간 `'heartCue'`.
- `kingKneeling`이면 `Math.round(raw * H.take)`를 돌려준다. 이때 combo는 `'stunned'`이고 `took`에는 쌓지 않는다.

**`royal`**
- `kingSpared(w)` 줄을 `kingSpared(w) || kingKneeling(w)`로 넓힌다.
- `pickRoyal2`는 `heartOf(w)`가 없을 때만 부른다.
- `case 'shell'`: 주인공 쪽으로 돌다가 `plagueDone(s.t)`이면 idle.

- [ ] **Step 4: 통과시킨다**

`npm test -- src/sim/kingplague.test.ts src/sim/kingraid2.test.ts` → PASS. `npx tsc --noEmit` → 오류 0.

- [ ] **Step 5: 커밋·푸시**

- `rules.ts`·`core.ts`는 섞인 파일 절차를 따른다.
- 메시지: `국왕 2회차 패턴 정리 2: 역병 2단계 호수의 심장(시뮬) — 막 두른 국왕은 막힘, 깨면 무릎(어디든 ×1.5·3% 한 번에), 못 깨면 그 자리에서 해일`

---

### Task 3: 조준 — 심장 우선

**Files:**
- Modify:
  - `src/sim/wizard.ts:40` `nearest`
  - `src/sim/world.ts:626` `advance`
- Test: `src/sim/kingplague.test.ts`

**Interfaces:**
- Consumes: Task 2의 `lake_heart` skin.
- Produces: `nearest(w, hero, r)`는 `r` 안에 `lake_heart`가 있으면 그것을 돌려준다. `advance`도 `AMOVE` 안에 있으면 심장을 먼저 잡는다. 둘 다 시그니처는 그대로다.

- [ ] **Step 1: 실패하는 테스트**

```ts
test('조준: 사거리 안의 심장이 국왕보다 먼저, 멀면 가까운 국왕', () => {
  // 심장을 세운 뒤 주인공을 국왕 곁(2m), 심장 9m
  // nearest(w, hero, 12)?.skin === 'lake_heart'
  // nearest(w, hero, 6)?.skin === 'raid_king'
});
test('조준: 국왕을 탭(attack targetId=king)하면 국왕을 친다 — 심장으로 바꾸지 않는다', () => {
  // step(w, [{ type: 'attack', targetId: king.id }]) 뒤 hero.target === king.id
});
test('공격 이동: 대상이 없으면 AMOVE 안의 심장부터', () => {});
```

- [ ] **Step 2: 실패를 본다**

`npm test -- src/sim/kingplague.test.ts` → 첫 번째와 세 번째가 FAIL.

- [ ] **Step 3: 구현**

두 함수의 정렬 열쇠를 `dist(e, hero) - (e.skin === 'lake_heart' ? 1e3 : 0)`으로 바꾼다. 함수당 한 줄이고, 스킬마다 따로 고치지 않는다.

- [ ] **Step 4: 통과 + 스킬 조준 테스트 회귀**

`npm test -- src/sim/kingplague.test.ts src/sim/wizard.test.ts src/sim/skills.test.ts` → PASS.

- [ ] **Step 5: 커밋·푸시**

메시지: `국왕 2회차 패턴 정리 3: 자동 조준·공격 이동은 사거리 안의 호수의 심장을 먼저(국왕 탭은 그대로 국왕)`

---

### Task 4: 국왕 모형 — 끌어안기·검은 막·무릎

**Files:**
- Modify: `src/render/kingmodel.ts`
  - `KING_POSES`에 `HUG`를 더한다.
  - `kingLive`에 막 덮개와 무릎을 넣는다.
  - `spared` 분기의 무릎 자세를 함수로 꺼낸다.

**Interfaces:**
- Consumes: `kingShelled`·`kingKneeling`·`heartOf`(Task 2), `KingState.phase === 'shell'`, events `'blocked'`의 자리(`w.combos` ward).
- Produces:
  - `kneelPose(k: KingRig, time: number): void`
  - 막 재질 uniform `{ cover: 0..1, ripple: Vector3, rippleT: number, crack: 0..1 }`. 이것은 `kingmodel` 안에서만 쓴다.

**`HUG` 자세**
- 두 팔을 가슴 앞에서 엇갈리게 하고, 손은 반대쪽 어깨와 옆구리를 움켜쥔다.
- 어깨는 안쪽으로 모으고, 고개는 숙인다(`look < 0`), `lean`은 앞으로 조금.
- 시간 흐름:
  - `shell` 단계 동안 `REST`에서 `HUG`로 간다(`cast` 0.8초).
  - 막이 유지되는 동안 idle에서는 `HUG`를 60% 섞어 반쯤 끌어안고 있는다.
  - 채찍·불꽃놀이를 쓸 때는 그 자세가 앞선다.

**막 덮개**
- 국왕 메시를 같은 뼈대로 한 겹 더 두르고 1.04배 크게 한다.
- `MeshStandardMaterial`에 `onBeforeCompile`을 쓴다:
  - 거의 검은 바탕에 metalness 0.2, roughness 0.15.
  - 화면 공간에서 아래로 흐르는 반사광 띠.
  - 프레넬 테(0x5a7896).
  - 붉은 눈·입 빛은 막 너머로 흐리게 비친다(투명도 0.9).
- `cover`는 높이로 덮는 비율이다. `shell` 동안 발→머리로 0→1, 깨지면 0.15초에 0, 가라앉으면 0.6초에 위에서 아래로 0.
- `ripple`: ward 글자가 날 때 맞은 자리에서 0.4초 동안 고리가 퍼진다(fragment에서 거리로 띠를 만든다). 검은 물방울 `burst`(8개, 0x05070a)도 함께 튄다.

**깨짐**
- `'heartBreak'` 이벤트에서:
  - `impact(3)`, 히트스톱.
  - 검은 막 조각 `burst`(조각 40개, 0x05070a·0x5a7896, 위로).
  - `shockwave`, `rumble(0.5)`.
- 그다음 `kneelPose`로 넘어간다.
- 무릎 동안:
  - 가슴이 금빛으로 맥박친다(기존 가슴 표식 색 0xffd070).
  - 국왕에게 들어가는 피해 숫자를 금빛으로 1.3배 크게 띄운다. 피해 숫자를 그리는 곳에서 `kingKneeling(world)`이고 대상이 `raid_king`일 때 적용한다.
  - 바닥에 옅은 금빛 고리를 둔다. 예고 표시이므로 평면이 허용된다.

- [ ] **Step 1: 확인 장면을 만든다**

- `npm run dev`로 띄운다.
- playwright 스크립트를 scratchpad에 두고, `__game`으로 역병 2단계 국왕을 세운 뒤 `K.cd = 0`으로 둔다.
- 박자별로 시간을 멈추고 국왕을 확대해 찍는다: 끌어안기 0.4초, 막 유지, 막힘 물결, 깨짐, 무릎.

- [ ] **Step 2: 그림을 구현한다**(위 설계)

- [ ] **Step 3: 스크린샷을 확인한다**

- 막을 두른 국왕과 평소 국왕을 나란히 놓았을 때 한눈에 달라야 한다(스펙 품질 기준 1).
- 끌어안는 자세가 실루엣만으로 읽혀야 한다(기준 7).
- PC와 모바일 둘 다 본다.

- [ ] **Step 4: 커밋·푸시**

메시지: `국왕 2회차 패턴 정리 4: 막을 두를 때 제 몸을 끌어안는 자세, 검은 물 막(흐르는 반사·물결), 깨질 때 막 조각, 무릎 꿇은 국왕 금빛 가슴`

---

### Task 5: 심장 그림·핏줄·화살표

**Files:**
- Create: `src/render/heartfx.ts` — 심장 메시, 핏줄, 솟음·맞음·깨짐·가라앉음, 화살표. 이 파일 하나만 맡는다.
- Modify:
  - `src/render/kingfx3.ts` `plaguePhase`에서 `heartFx(world, time, dt)`를 부른다.
  - `src/render/render.ts:396` — 숨길 skin에 `lake_heart`를 더한다.

**Interfaces:**
- Consumes: `heartOf`, `KPLAGUE.heart`, 심장 개체(`w.entities[heart.id]`의 hp·maxHp), events `heart`·`heartBreak`·`heartSink`·`heartCue`.
- Produces: `export function heartFx(world: World, time: number, dt: number): void`, `export const heartGroup: THREE.Group`

**심장 메시**(스펙 §4 '심장 모양'을 그대로 따른다. 지름 약 1.2m)
- **몸통:** `LatheGeometry` 윤곽(위가 넓고 아래가 뾰족하다)을 정점별로 비튼다.
  - 끝은 −x, −y 쪽으로 비스듬히 기운다.
  - 왼쪽(+x)을 1.15배로 부풀린다.
- **혈관:** `TubeGeometry` 다섯 가닥.
  - 대동맥 아치: 굵기 0.13, 위로 솟아 뒤로 휜다. 위로 가지 셋.
  - 폐동맥: 0.11.
  - 대정맥 둘: 0.09.
  - 관 끝은 열어 두고 안쪽은 검게 칠한다.
- **겉 텍스처:** `canvasTex`(kingfx2.ts:19)로 그린다.
  - 적갈색 바탕(0x5a1418)에 비튼 세로 근육 결.
  - 앞면 관상동맥(0xc02030) 한 줄이 갈라져 내려간다.
  - 검은 역병 얼룩.
  - 노멀 맵은 같은 결로 그리고, roughness는 0.25.
- **고동:** 정점 셰이더에서 `y`에 따라 위상을 늦춘 두 박자(쿵-쿵, 0.18초 간격, 박자 사이 0.9초).
  - 남은 시간이 1.5초 아래면 간격을 반으로 줄인다.
  - 오므라들 때 emissive가 붉게 샌다.
- **금:** 체력 2/3, 1/3에서 균열 텍스처를 켠다(빛나는 붉은 선, emissive).
- **반쯤 잠기기:** 심장 가운데를 수면(y 0.05) 높이에 둔다. 고동마다 수면 잔물결 고리를 띄운다. 고리는 예고가 아니니 납작한 원이 아니라 높이가 있는 얇은 토러스로 만든다.

**핏줄**
- 대동맥 아치 끝에서 국왕 가슴 뼈(`KingRig` 가슴 위치)까지 `CatmullRomCurve3`로 잇는다. 수면 위 0.3m에서 처진다.
- `TubeGeometry`(굵기 0.07)에 붉은 emissive를 준다.
- 고동마다 밝은 띠가 심장에서 국왕 쪽으로 흐른다(uv.x 기준 셰이더).

**솟음**(`'heart'` 이벤트)
- 0.3초 동안 수면 원이 부풀었다가(예고), 물기둥 `burst`(0x0a0204·0x401018, 높이 3m)와 `shockwave`가 터진다.
- 심장이 −1m에서 수면까지 `rise` 동안 떠오른다.
- PointLight를 심장 위 1.5m로 옮긴다(붉은빛, 세기 고동에 맞춰).
- 남은 시간 고리는 심장 위 2.2m에 흰 호(arc)로 띄운다. 예고 표시이므로 허용된다.

**맞음**
- 심장 hp가 줄어든 틱에 검붉은 즙 `burst`(작게)를 낸다.
- 0.12초 동안 0.9배로 움찔한다.

**깨짐**(`'heartBreak'`)
- 안에서 터진다: 살점 `burst`(0x5a1418·0xe02838, 30개), 불티, 수면 `shockwave`.
- 핏줄은 0.25초 동안 국왕 쪽으로 감겨 들어가며 사라진다.

**가라앉음**(`'heartSink'` 전 `sink` 단계)
- 거품 `burst`가 계속 나고, 고동이 느려지며, 심장이 −1m로 가라앉는다.
- 끝나면 그 자리 수면이 솟았다 터진다. 해일 그림은 기존 것이 맡는다.

**화살표**
- 심장이 화면 밖이면 `#heartArrow` DOM 요소를 화면 가장자리에 둔다. 붉은 쐐기 모양이고, 카메라로 투영한 방향을 가리킨다.
- 화면 안이면 심장 위에 고동치는 붉은 조준 표식을 둔다. 3D 스프라이트이고 예고 표시다.
- `'heartCue'`가 나면 둘 다 0.4초 동안 1.6배로 크게 고동친다.
- 모바일에서는 스킬 버튼 영역(`#skills`의 rect)과 겹치지 않게 가장자리 위치를 비킨다.

- [ ] **Step 1: 확인 장면**

Task 4의 스크립트를 넓힌다.
- 심장만 확대한 사진을 앞·옆·위에서 찍는다. 맵과 HUD는 끈다(`__game`으로 카메라를 고정).
- 전투 거리 쿼터뷰에서 솟음, 유지, 금 1·2단계, 깨짐, 가라앉음을 찍는다.
- 화면 밖 화살표를 PC와 모바일에서 찍는다.

- [ ] **Step 2: 그림을 구현한다**(위 설계)

- [ ] **Step 3: 스크린샷을 확인한다**

- 설명 없이 봐도 심장으로 읽혀야 한다(품질 기준 6).
- 2초 안에 찾을 수 있어야 한다(기준 2).
- 핏줄이 보여야 한다(기준 3).
- 모바일에서 겹치는 것이 없어야 한다(기준 5).
- 하나라도 어긋나면 고치고 다시 찍는다.

- [ ] **Step 4: 커밋·푸시**

메시지: `국왕 2회차 패턴 정리 5: 호수의 심장 그림 — 해부학 심장(대동맥 아치·관상동맥·두 박자 고동·금), 국왕 가슴까지 핏줄, 솟음·깨짐·가라앉음, 화면 밖 화살표`

---

### Task 6: 소리·안내·봇

**Files:**
- Modify:
  - `src/audio/sound.ts:233` — `synth` 종류에 `'shell' | 'clang' | 'heartRise' | 'beat' | 'heartBreak' | 'shellBreak' | 'sink'`를 더한다(`'wail'`은 있는 것을 쓴다).
  - `src/main.ts:1961-1964` — 이벤트별 소리, 첫 `'shell'`에 `KING_HEART` 안내, 심장이 있는 동안 고동 박자.
  - `src/sim/act3.ts` — `export const KING_HEART = '국왕이 검은 물로 몸을 감쌌다. 호수에 떠오른 심장을 쳐라.'`
  - `src/sim/bot.ts`
    - `prio`에 `lake_heart`를 넣는다(거리 14 안이면 −30).
    - 심장이 떠 있으면 그쪽으로 공격 이동한다.
    - `probeKing` 반환에 `hearts: count('heartBreak')`, `sunk: count('heartSink')`를 더한다.
- Test: `src/sim/kingbot.test.ts`

**Interfaces:**
- Consumes: Task 2의 이벤트, Task 3의 우선 조준.

**소리**
- `'shell'`: 물이 휘감아 오르는 소리. 낮은 noise sweep, 0.8초.
- `'blocked'`: `'clang'`. 쇠 tone에 물 noise를 짧게 섞는다. 같은 0.15초 안에 여러 번이면 한 번만 낸다.
- `'heart'`: `'heartRise'`(물 터짐)를 내고 첫 `'beat'`.
- 심장이 있는 동안: `'beat'`를 쿵-쿵으로 낸다. 남은 시간 1.5초 아래에서는 빨라진다(그림과 같은 박자).
- `'heartBreak'`: `'heartBreak'` → 0.1초 뒤 `'shellBreak'` → 0.25초 뒤 `'wail'`.
- `'heartSink'`: `'sink'`.

**봇과 기대치**
- `kingbot.test.ts`를 돌려 지금 값을 잰 뒤 주석의 "지금 n/20"을 고친다. 기대치는:
  - 역병: `hearts`의 합 ≥ 10. 봇이 심장을 깨러 가는지 본다.
  - 역병: `won` ≥ 지금 값 − 2.
  - 빛: `hearts + sunk` === 0.
- 심장 체력 맞추기:
  - 봇이 이동 시간을 빼고 5초 안에 못 깨는 직업이 둘 이상이면 `hp`를 0.012로 낮추고 다시 잰다.
  - 숫자와 판단은 커밋 메시지에 남긴다.

- [ ] **Step 1: 테스트 기대치를 먼저 쓴다**(`hearts` ≥ 10, 빛 `hearts + sunk` 0) → `npm test -- src/sim/kingbot.test.ts` FAIL.
- [ ] **Step 2: 봇·소리·안내를 구현한다**
- [ ] **Step 3: `npm test -- src/sim/kingbot.test.ts`** → PASS. 승리 수 주석을 갱신한다.
- [ ] **Step 4: 게임에서 소리와 안내를 한 번 듣고 본다**(첫 심장 안내 한 줄, 고동이 빨라지는지)
- [ ] **Step 5: 전체 `npm test`** → 모두 PASS(11분, 이번 계획에서 한 번만).
- [ ] **Step 6: 커밋·푸시**

- `bot.ts`는 섞인 파일 절차를 따른다.
- 메시지: `국왕 2회차 패턴 정리 6: 호수의 심장 소리(막·막힘·고동·깨짐·비명)·첫 안내, 봇은 심장부터 — 측정 …`
- 그다음 메모리 `plague-king-slots.md` 옆에 새 메모리(호수의 심장, 게임 확인 대기)를 남긴다.

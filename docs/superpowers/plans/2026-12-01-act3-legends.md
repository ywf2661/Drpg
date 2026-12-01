# 3막 전설 아홉 개 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 레이드 보스(지금은 대장장이)를 쓰러뜨리면 3막 전용 풀에서 전설을 확정으로 주고, 그 풀의 전설 아홉 개를 동작하게 한다.

**Architecture:** 데이터는 `rules.ts`의 `UNIQUES`에 `act3`·`boss`를 붙여 넣고, 수치는 `LEGEND3` 한 곳에 모은다. 효과 sim은 새 파일 두 개로 나눈다: 대장간 진열대(`sim/rack.ts`)와 나머지 여덟(`sim/legends3.ts`, 틱 함수 `tickLegends3` 하나 + `core.ts`·`world.ts`·`ranger.ts`·`necro.ts`의 몇 줄 걸이). 그림은 `render/legends3fx.ts` 하나.

**Tech Stack:** TypeScript, three.js, vitest(`npm test -- <파일>`).

**Spec:** `docs/superpowers/specs/2026-12-01-act3-legends-design.md`

## Global Constraints

- sim은 결정적이다. 새 굴림은 모두 `rand(w)`. `Math.random` 금지.
- 수치는 모두 `LEGEND3`(rules.ts)에 두고 코드에 숫자를 박지 않는다.
- 주석·문구는 한국어, 번역투 금지(사용자 규칙). 커밋 메시지도 이 저장소처럼 한국어 한 줄 요약.
- 1·2막 풀은 바뀌지 않는다. `act2Land`는 그대로 둔다(왕도의 광석 드롭·HUD가 그것을 쓴다).
- 아이템 그림(인벤토리 그림)은 사용자가 GPT로 만든다. 이 계획에서 만들지 않는다.

## Review Focus

1. 「무너진 왕의 예복」과 「금 간 빛 고리」를 함께 입고 쓰러질 피해 → 고리가 먼저, 고리 쿨이면 예복. 예복이 버티는 5초 동안 여러 번 맞아도 체력 1에서 멈춘다 (Task 3 테스트).
2. 진열대 무기가 바뀌는 순간 가르기·평타가 진행 중이면 → 이미 나간 휘두름은 그 무기로 끝나고 다음부터 새 무기 (Task 2 테스트).
3. 검은 실타래가 번지며 같은 적 발밑에 구역을 계속 만들어 무한히 늘어나지 않는다 (Task 5 테스트).
4. 피난민의 등불: 물약이 가득(`POTION.max`)일 때 물약을 계속 주워 와 발밑에 쌓지 않는다. 장비는 줍지 않는다 (Task 6 테스트).
5. 저장 → 불러오기 뒤 등불 시민의 그림 번호가 같다. `save.ts`가 고유 옵션 값 0만 받던 검사에 걸려 아이템이 버려지지 않는다 (Task 1 테스트).

---

### Task 1: 3막 풀 데이터와 보스 확정 드롭

**Files:**
- Modify: `src/sim/rules.ts` (`UniqueId`, `UNIQUES`, `LEGEND3` 새로, `act3Land` 새로)
- Modify: `src/sim/core.ts:422-452` (`rollUnique`, 보스 사망 분기 `core.ts:~664`)
- Modify: `src/save.ts:71-72` (등불만 고유 옵션 값 0~4 허용)
- Modify: `src/main.ts:~951` (테스트 「전설 입기」 목록)
- Test: `src/sim/legends3.test.ts` (새로)

**Interfaces:**
- Produces:
  - `type UniqueId` += `'rack' | 'moltenMail' | 'wallBow' | 'lantern' | 'loyalFlag' | 'sheath' | 'fireworks' | 'blackThread' | 'kingRobe'`
  - `UNIQUES[u].act3?: true`, `UNIQUES[u].boss?: RaidOwner`, `type RaidOwner = 'smith' | 'guard' | 'king'`
  - `RAID_OWNER: Partial<Record<Skin, RaidOwner>> = { raid_smith: 'smith' }` (근위대장·국왕 스킨은 그 보스를 만들 때 넣는다)
  - `act3Land(land: Land): boolean` (`land === 'capital'`)
  - `rollAct3(w: World, owner: RaidOwner | null, x: number, z: number): Item` (core.ts, export)
  - `LEGEND3` (아래 모든 Task가 읽는 수치)

- [ ] **Step 1: 실패하는 테스트**

```ts
test('3막 땅은 3막 전설만', () => { /* 시드 1..200, land='capital', cls 넷 다 → rollUnique 결과 UNIQUES[u].act3 === true, cls 없음 또는 같은 직업 */ });
test('1·2막 땅에는 3막 전설이 안 나온다', () => { /* land='ruins'·'lake' 각각 200번 → act3 없음 */ });
test('대장장이를 쓰러뜨리면 3막 전설이 반드시 하나', () => { /* createWorld(s, ['H.M']), land='capital', 보스 skin='raid_smith', hp 1 → hurt 999 → 가방+바닥의 act3 전설 개수 === 1, 시드 1..40 모두 */ });
test('대장장이 몫이 절반쯤', () => { /* 기사 400판: boss==='smith'인 것 비율이 0.5 + 0.5×(smith 몫 수 / 기사 풀 수) ± 0.08 */ });
test('직업 무기는 그 직업에게만', () => { /* 마법사로 대장장이 400판 → 'rack'·'wallBow'·'blackThread' 0번 */ });
test('등불 시민 번호는 저장을 지나도 같다', () => { /* makeUnique(w,'lantern') → affixes[0].value ∈ 0..4, save→load 왕복 뒤 같은 값, 아이템이 버려지지 않음 */ });
```

- [ ] **Step 2: 돌려서 실패 확인** — `npm test -- src/sim/legends3.test.ts` → FAIL(`rollAct3`·`'lantern'` 없음).

- [ ] **Step 3: 데이터 넣기** — `UNIQUES`에 아홉 개. 이름·부위·직업·주인·고정 옵션은 설계서 2절 표 그대로:

| id | name | slot | cls | boss | fixed |
|---|---|---|---|---|---|
| rack | 대장간 진열대 | weapon | knight | smith | `{ kind: 'speed', value: 10 }` |
| moltenMail | 달아오르는 쇳물 갑옷 | armor | — | smith | `{ kind: 'life', value: 25 }` |
| wallBow | 성벽 사수의 석궁 | weapon | ranger | guard | `{ kind: 'tab', value: 1, tab: 0 }` |
| lantern | 피난민의 등불 | helm | — | guard | `{ kind: 'life', value: 20 }` |
| loyalFlag | 충성의 깃발 | helm | — | guard | `'tab'` |
| sheath | 베지 못한 칼집 | armor | — | guard | `{ kind: 'life', value: 25 }` |
| fireworks | 잔치의 불꽃 지팡이 | weapon | wizard | king | `{ kind: 'skill', value: 2, skill: 'fireball' }` |
| blackThread | 검은 실타래 | weapon | necromancer | king | `{ kind: 'skill', value: 2, skill: 'curse' }` |
| kingRobe | 무너진 왕의 예복 | armor | — | king | `{ kind: 'life', value: 20 }` |

모두 `act3: true`. `desc`는 설계서 각 항목의 첫 줄을 한 문장으로. `look` 색은 만드는 쪽이 고른다.

`LEGEND3`:
```ts
export const LEGEND3 = {
  own: 0.5,
  rack: { swap: 5, spin: 0.8, gsSweep: 2.5, gsMult: 1.3, gsSpeed: 0.8, spearLen: 3, spearW: 1, spearMult: 1, axeR: 1.8, axeArc: 150, axeCrit: 25, hamR: 1.5, hamMult: 1.6, hamSpeed: 0.7, hamStun: 0.5,
          cleaveGsR: 1.4, cleaveGsKnock: 2, cleaveSpearStep: 1, cleaveAxeMult: 0.6, cleaveAxeGap: 0.15, cleaveHamMult: 1.3, cleaveHamStun: 1, cleaveHamMaster: 1.3 },
  molten: { heatFull: 0.5, cool: 0.05, fuse: 1, boomR: 3, boomMult: 4 },
  wallBow: { plant: 2, dmg: 0.3 },
  lantern: { follow: 1.2, reach: 5, warp: 10, speed: 5 },
  flag: { per: 3, max: 3, life: 20 },
  sheath: { hold: 5, perSec: 0.4 },
  fireworks: { rise: 0.6, r: 2.5, mult: 0.5 },
  thread: { r: 4, n: 2, zoneR: 1.5 },
  robe: { hold: 5, leech: 0.2, cd: 90 },
};
```

- [ ] **Step 4: 굴림** — `rollUnique`: `act3Land(w.land)`이면 풀 = `act3`인 것(세트 분기 없음), 아니면 지금처럼 2막/1막(2막·1막 풀에서 `act3` 제외). `rollAct3(w, owner, x, z)`: `owner && rand(w) < LEGEND3.own`이면 `boss === owner`인 것 중, 아니면 3막 풀 전체 중, 둘 다 `!cls || cls === w.cls`. 보스 사망 분기(`else if (t.kind === 'boss') dropUnique(...)`) 앞에: `RAID_OWNER[t.skin]`가 있으면 `prize(rollAct3(...))`로 주고 `dropUnique`는 건너뛴다. `makeUnique(w, 'lantern', …)`는 고유 옵션 `value`에 `Math.floor(rand(w) * 5)`(왕도 시민 그림 다섯 벌 번호).

- [ ] **Step 5: 저장·테스트 목록** — `save.ts:72`의 `v[0].value !== 0` 검사를 `u === 'lantern' ? !int(value, 0, 4) : value !== 0`으로. `main.ts` 「전설 입기」 필터를 `slot === 'weapon' || UNIQUES[u].act3`(세트 제외, 직업 맞는 것)로 넓힌다. `wearLegend`는 부위를 이미 `it.kind`로 다루므로 그대로.

- [ ] **Step 6: 통과 확인** — `npm test -- src/sim/legends3.test.ts src/sim/legends2.test.ts src/save.test.ts` → PASS.

- [ ] **Step 7: 커밋** — `3막 전설 풀: 아홉 개 데이터, 왕도에서는 3막 풀만, 레이드 보스는 주인 몫 절반으로 확정 드롭`

---

### Task 2: 대장간 진열대

**Files:**
- Create: `src/sim/rack.ts`
- Modify: `src/sim/rules.ts` (`World.rack`), `src/sim/world.ts` (`createWorld` 초기값, `swing` 평타 분기 `world.ts:~785`, 틱에서 `tickRack`), `src/sim/abilities.ts:274` (`cleave` 첫 줄)
- Test: `src/sim/rack.test.ts`

**Interfaces:**
- Consumes: `LEGEND3.rack`, `hasUnique(w, 'rack')`
- Produces:
  - `type RackWeapon = 'greatsword' | 'spear' | 'axe' | 'hammer'`
  - `World.rack: { weapon: RackWeapon; t: number; spin: number; next: RackWeapon | null }` (`spin` > 0 = 룰렛이 도는 남은 초, `next` = 룰렛 뒤 무기. 렌더가 읽는다)
  - `tickRack(w: World): void`, `rackSwing(w: World, hero: Entity, t: Entity): void`, `rackCleave(w: World, hero: Entity): void`

- [ ] **Step 1: 실패하는 테스트**

```ts
test('5초 유지 → 0.8초 룰렛 → 다른 무기', () => { /* 입고 step 5초: weapon 그대로, spin>0, next !== weapon; 0.8초 더: weapon === 앞의 next, spin === 0 */ });
test('룰렛 동안은 지금 무기로 친다', () => { /* spin 중 rackSwing → 지금 무기 판정으로 맞음 */ });
test('대검 평타: 앞 반원 2.5m 모두, 뒤는 안 맞음', () => {});
test('창 평타: 앞 3m 일직선 관통, 옆 1m 밖은 안 맞음', () => {});
test('도끼 평타: 치명 +25%가 굴림에 붙는다', () => { /* 같은 시드 평타 400번 치명(×2) 비율이 옵션 없을 때보다 0.2 이상 높다 */ });
test('쇠망치 평타: 둘레 1.5m 원 모두 + stunT ≥ 0.5', () => {});
test('가르기: 대검 반경 ×1.4·밀쳐냄 ×2 / 창 1m 전진·길이 반경×2 / 도끼 두 번(0.15초 사이) 각 ×0.6 / 쇠망치 둘레 원·기절 1초·밀쳐냄 없음', () => {});
test('가르기 5단계: 대검 한 바퀴 / 창 앞뒤 / 도끼 세 번 / 쇠망치 반경 ×1.3', () => {});
test('진열대 가르기도 벼림·칼의 여운이 붙는다', () => { /* flameEdge 켠 상태로 rackCleave → temper가 맞은 적에 적용(temper.test.ts의 확인 방식 그대로) */ });
test('진열대를 벗으면 평타·가르기가 원래대로', () => {});
```

- [ ] **Step 2: 실패 확인** — `npm test -- src/sim/rack.test.ts` → FAIL.

- [ ] **Step 3: 구현** — `tickRack`: 입고 있을 때만. `t += DT`; `t >= swap`이면 `spin` 시작(`next` = 지금과 다른 셋 중 `rand(w)`), `spin`이 0이 되는 틱에 `weapon = next`, `t = 0`. `swing`의 기사 평타(`damage` + `temper`) 자리에서 `hasUnique(w,'rack')`이면 `rackSwing`. 공격 간격은 `attackInterval`에서 대검 `gsSpeed`, 쇠망치 `hamSpeed`를 곱한다. `cleave` 첫 줄: `if (hasUnique(w, 'rack')) return rackCleave(w, hero);`. `rackCleave`는 `cleaveStat(w)`의 반경·배율을 받아 무기별 모양으로 맞히고, 맞은 적 목록으로 `temper(w, hero, hit)`, `echoCut(w, 'cleave', 모양 선분, hit)`, `w.cleaves++`. 대검 판정은 `bigSwing`/`knock`, 창은 `THRUST` 판정(폭·길이만 바꿔서), 도끼 두 번째·세 번째 베기는 `LEGEND3.rack.cleaveAxeGap` 뒤에 나가도록 `w.rack`에 예약 칸(`queued: number[]`)을 두고 `tickRack`이 쏜다.

- [ ] **Step 4: 통과 확인** — `npm test -- src/sim/rack.test.ts src/sim/temper.test.ts src/sim/greatsword.test.ts` → PASS.

- [ ] **Step 5: 커밋** — `대장간 진열대: 5초마다 룰렛으로 무기가 바뀌고 평타·가르기 모양이 무기를 따른다`

---

### Task 3: 쇳물 갑옷 · 무너진 왕의 예복

**Files:**
- Create: `src/sim/legends3.ts`
- Modify: `src/sim/rules.ts` (`World.molten`, `World.robe`), `src/sim/world.ts` (초기값, 틱에서 `tickLegends3`), `src/sim/core.ts:~625` (`hurt`: 주인공 피해 뒤, `rewind` 다음 줄), `core.ts:~628` 흡혈 계산
- Test: `src/sim/legends3.test.ts`

**Interfaces:**
- Produces:
  - `World.molten: { heat: number; fuse: number }` (`heat` 0~1, `fuse` > 0 = 터지기까지 남은 초)
  - `World.robe: { t: number; cd: number }` (`t` > 0 = 버티는 중)
  - `tickLegends3(w: World, hero: Entity): void` (뒤 Task들이 이 함수 안에 자기 몫을 더한다)
  - `heroHurt3(w: World, hero: Entity, dealt: number): void` (core.hurt가 주인공 피해 뒤 부른다)
  - `robeSave(w: World, hero: Entity): boolean` (쓰러질 피해에서 true면 쓰러지지 않음)

- [ ] **Step 1: 실패하는 테스트**

```ts
test('쇳물: 최대 체력 50%만큼 맞으면 1초 뒤 3m 안 적에게 무기 피해 ×4, 주인공은 안 다침', () => {});
test('쇳물: 안 맞으면 초당 5%씩 식는다', () => {});
test('예복: 쓰러질 피해 → 체력 1, 5초 동안 더 맞아도 1, 끝나면 그 체력 그대로, 90초 쿨', () => {});
test('예복이 버티는 동안 흡혈 +20%', () => {});
test('빛 고리와 함께: 고리가 먼저, 고리 쿨이면 예복', () => {});
```

- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현** — `hurt`에서 `t.kind === 'hero' && dealt > 0`이면 `heroHurt3`(열 += dealt / 최대 체력 / heatFull, 1 넘으면 `fuse = LEGEND3.molten.fuse`). `!t.hp && rewind(...)` 다음에 `!t.hp && robeSave(w, t)`. 예복이 버티는 동안 `hurt`가 주인공 체력을 1 밑으로 내리지 않는다. `tickLegends3`: 열 식기, `fuse`가 0이 되면 폭발(`hurt(w, e, roll(w, hero) * boomMult, hero)` + `knock`) 후 `heat = 0`, `robe.t`·`robe.cd` 줄이기.
- [ ] **Step 4: 통과 확인** — `npm test -- src/sim/legends3.test.ts src/sim/legend.test.ts` → PASS.
- [ ] **Step 5: 커밋** — `쇳물 갑옷(맞을수록 달아올라 터진다)·무너진 왕의 예복(쓰러질 피해를 5초 버틴다)`

---

### Task 4: 성벽 사수의 석궁 · 충성의 깃발 · 베지 못한 칼집

**Files:**
- Modify: `src/sim/legends3.ts`, `src/sim/rules.ts` (`World.plant`, `World.flagKills`, `World.sheath`), `src/sim/world.ts` (초기값), `src/sim/ranger.ts:33` (`shaft`), `src/sim/core.ts` (`hurt` 사망 분기의 주인공 처치, 주인공이 준 피해 배율)
- Test: `src/sim/legends3.test.ts`

**Interfaces:**
- Produces:
  - `World.plant: { x: number; z: number; t: number }` (같은 자리에 선 초. 렌더가 `t >= LEGEND3.wallBow.plant`로 표시)
  - `planted(w: World): boolean`
  - `World.flagKills: number`
  - `World.sheath: { t: number; boost: number }` (`t` 쌓인 초, `boost` > 0 = 이번 틱 주인공 피해 배율 추가분)

- [ ] **Step 1: 실패하는 테스트**

```ts
test('석궁: 2초 서 있으면 평타 화살이 관통(kind pierce)하고 피해 ×1.3, 움직이면 풀린다', () => {});
test('석궁: 구르기도 움직임이다', () => {});
test('깃발: 적 3마리마다 근위병 유령 하나, 최대 3, 넷째는 가장 오래된 것의 수명을 새로', () => {});
test('칼집: 공격 안 한 3초 → 다음 공격 피해 ×(1+0.4×3), 5초 넘게 쉬어도 ×3, 쓰면 0', () => {});
test('칼집: 걷기·구르기는 쌓기를 끊지 않는다', () => {});
test('칼집: 가르기처럼 여러 적을 맞히는 스킬이면 그 틱 맞은 적 모두에 붙는다', () => {});
```

- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현** — 석궁: `tickLegends3`가 주인공 자리를 재서(0.05m 넘게 바뀌거나 `phase === 'roll'`) `plant.t`를 0으로. `shaft`: `hasUnique(w,'wallBow') && planted(w)`이면 화살 `kind: 'pierce'`, `dmg × (1 + LEGEND3.wallBow.dmg)`. 깃발: 주인공 처치마다 `flagKills++`, `per`의 배수가 되면 `w.allies`에 유령(정예 사냥꾼 분열 해골과 같은 수치, `life: LEGEND3.flag.life`, `from` 없이 `flag: true` 표시를 `Ally`에 더함). 최대 넘으면 가장 오래된 `flag` 유령의 `life = lifeMax`. 칼집: 주인공이 공격을 시작한 틱(`hero.state`가 `'attack'`이 되거나 `w.cleaves`·`w.casts`가 늘어난 틱)에 `t > 0`이면 `boost = min(t, hold) × perSec`, `t = 0`. 아니면 `t += DT`. `hurt`에서 `from`이 주인공이면 `× (1 + w.sheath.boost)`. 틱 끝에 `boost = 0`.
- [ ] **Step 4: 통과 확인** — `npm test -- src/sim/legends3.test.ts src/sim/ranger.test.ts src/sim/necro.test.ts` → PASS.
- [ ] **Step 5: 커밋** — `성벽 사수의 석궁(서 있으면 관통)·충성의 깃발(근위병 유령)·베지 못한 칼집(쉰 만큼 다음 한 방)`

---

### Task 5: 잔치의 불꽃 지팡이 · 검은 실타래

**Files:**
- Modify: `src/sim/legends3.ts`, `src/sim/rules.ts` (`World.fireworks`, `World.threaded`), `src/sim/world.ts`, `src/sim/core.ts:135` (`skillHit`), `src/sim/necro.ts:280` (`tickCurses`)
- Test: `src/sim/legends3.test.ts`

**Interfaces:**
- Produces:
  - `World.fireworks: { id: number; x: number; z: number; t: number; dmg: number }[]` (`t` 터지기까지 남은 초, 렌더가 솟는 높이로 쓴다)
  - `World.threaded: number[]` (실이 이미 번진 시체 id)
  - `World.threads: { x0: number; z0: number; x1: number; z1: number; age: number }[]` (렌더용 검은 실)

- [ ] **Step 1: 실패하는 테스트**

```ts
test('불꽃: 스킬로 잡은 적이 0.6초 뒤 2.5m 안에 그 스킬 피해 ×0.5', () => {});
test('불꽃: 평타(마력탄)로 잡은 적은 안 솟는다, 불꽃으로 죽은 적도 안 솟는다', () => {});
test('실타래: 저주 구역에서 죽으면 4m 안 가까운 적 둘 발밑에 반경 1.5m 구역(남은 시간·amp 그대로)', () => {});
test('실타래: 옮은 구역에서 죽어도 또 번진다', () => {});
test('실타래: 한 시체는 한 번만, 발밑에 이미 옮은 구역이 있는 적에게는 새로 안 만든다', () => {});
test('실타래 없이는 지금과 같다', () => {});
```

- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현** — `skillHit`: `hurt` 뒤 `e`가 막 죽었고 `hasUnique(w,'fireworks')`이면 `fireworks`에 `{ t: rise, dmg: round(raw × mult) }`. `tickLegends3`이 `t`를 줄이고 0이면 `r` 안 적에게 `hurt`(skillHit 아님 → 연쇄 없음). `tickCurses`: `amp > 0` 구역 안 시체 중 `threaded`에 없는 것 → 넣고, `foes` 중 `thread.r` 안 가까운 `n`마리 각각 발밑 `zoneR` 안에 이미 `thread` 표시 구역이 없으면 `w.curses.push({ ..., r: zoneR, t: c.t, amp: c.amp, plague: 0, thread: true })`, `threads`에 선 하나.
- [ ] **Step 4: 통과 확인** — `npm test -- src/sim/legends3.test.ts src/sim/necro.test.ts src/sim/legends2.test.ts` → PASS.
- [ ] **Step 5: 커밋** — `잔치의 불꽃 지팡이(스킬로 잡은 적이 불꽃놀이로 터진다)·검은 실타래(저주가 번진다)`

---

### Task 6: 피난민의 등불

**Files:**
- Modify: `src/sim/legends3.ts`, `src/sim/rules.ts` (`World.lantern`), `src/sim/world.ts`
- Test: `src/sim/legends3.test.ts`

**Interfaces:**
- Produces: `World.lantern: { x: number; z: number; skin: number; carry: number | null; crouch: boolean } | null` (`skin` = 고유 옵션 값 0~4, `carry` = 들고 오는 바닥 아이템 id)

- [ ] **Step 1: 실패하는 테스트**

```ts
test('등불: 입으면 시민이 주인공 뒤 1.2m에 선다, 벗으면 사라진다', () => {});
test('등불: 5m 안 물약·금화·룬을 하나씩 들고 와 주인공 발밑에 놓아 주워진다', () => {});
test('등불: 장비는 안 줍는다, 물약이 가득이면 물약은 안 줍는다', () => {});
test('등불: 적의 대상이 아니고 맞지 않는다(friends에 없음)', () => {});
test('등불: 10m 넘게 떨어지면 주인공 곁에 나타난다', () => {});
```

- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현** — `tickLegends3`: 투구가 `lantern`이면 없을 때 만들고(`skin`은 고유 옵션 값), 아니면 `null`. 할 일이 없으면 주인공 뒤 `follow`로, 둘레 4m에 적이 있으면 `crouch = true`. 할 일: `reach` 안 대상 아이템 중 가장 가까운 것 → `speed`로 걸어가 `carry`, 그다음 주인공 발밑으로 와서 아이템 좌표를 주인공 자리로 옮긴다(기존 `pickup`이 줍는다). 길찾기 없이 직선, 벽은 그대로 뚫는다(충돌 없음 — 설계서 "길을 막지 않는다"). `friends`·`separate`에 넣지 않는다.
- [ ] **Step 4: 통과 확인** — `npm test -- src/sim/legends3.test.ts` → PASS.
- [ ] **Step 5: 커밋** — `피난민의 등불: 시민 하나가 따라와 물약·금화·룬을 주워 준다`

---

### Task 7: 그림

**Files:**
- Create: `src/render/legends3fx.ts` (`legends3Fx(world, dt, time)`, `resetLegends3Fx(world)`)
- Modify: `src/render/render.ts` (부르기), `src/render/sprites.ts` 또는 기사 무기 레이어를 그리는 곳(진열대 무기 네 벌)

**Interfaces:**
- Consumes: Task 2~6의 `World` 필드(`rack`, `molten`, `robe`, `plant`, `sheath`, `fireworks`, `threads`, `lantern`), 깃발 유령은 `Ally.flag`.

그릴 것(설계서 2·3절):
- 진열대: 손에 든 무기 레이어 네 벌, 바뀔 때 불꽃. `spin` 동안 머리 위(이름표보다 조금 위)에 작은 아이콘 넷이 빠르게 돌고 `next`에서 멈춘다.
- 쇳물: 레이드 대장장이 주황 맥박(`raidfx.ts`)을 주인공 몸에, `heat`만큼 붉게, `fuse` 동안 깜박.
- 석궁: 자리 잡은 동안 발밑에 작은 돌 성벽 고리.
- 등불: 왕도 시민 스프라이트(`citizen_*`, `skin` 번호 순서는 `props.ts`의 시민 순서), 손에 등불 빛, `crouch`면 웅크림.
- 깃발: 유령은 근위대장 그림(강철빛)을 반투명하게.
- 칼집: 허리에서 새는 빛, `t / hold`만큼 밝게.
- 불꽃: 솟는 불씨 → 터지면 잔치 꽃잎 색(`parade.ts` 꽃잎 색) 불꽃.
- 실타래: `threads` 선을 검은 실로 0.4초.
- 예복: 버티는 동안 몸에 검은 실 감김.

- [ ] **Step 1: 그리기** — 위 목록. sim은 읽기만 한다.
- [ ] **Step 2: 눈으로 확인** — `run` 스킬로 앱을 띄우고 테스트 모드 「전설 입기」로 아홉 개를 하나씩 입어 왕도에서 스크린샷(진열대는 룰렛이 도는 순간 포함). 스크린샷을 보고 위 목록이 다 보이는지 확인.
- [ ] **Step 3: 빌드·전체 테스트** — `npm run build && npm test` → 오류 없음, 전부 PASS.
- [ ] **Step 4: 커밋** — `3막 전설 그림: 진열대 무기·룰렛, 쇳물 맥박, 성벽 고리, 등불 시민, 근위병 유령, 칼집 빛, 불꽃, 검은 실`

# 대장장이 개편 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 대장장이 공략을 물통 깨기에서 "화덕 불덩이로 칼 달구기 · 쇳물 붓기 · 물 뒤집어쓰기"로 바꾸고, 기술을 빠르고 넓게, 근위대장 감지 범위를 14m로.

**Architecture:** 규칙은 `src/sim/blacksmith.ts`(상태 `SmithState`)에 모은다. 불덩이·물통은 상자(`Chest`). 불덩이는 sim이 웨이브 2 첫 틱에 만들고, 그림·연출은 `src/render/raidfx.ts`, 연출 흐름은 `src/main.ts`(bIntro 앞에 화덕 폭발 컷).

**Tech Stack:** TypeScript, three.js, vitest, Playwright(확인용 캡처).

**Spec:** `docs/superpowers/specs/2026-12-12-smith-rework-design.md`

## Global Constraints

- sim(`src/sim/*`)은 three.js·Math.random 금지(`rand(w)`만).
- 불덩이 **셋**(하나는 모루), 물통 **넷**. 불덩이는 물통과 3m 넘게 떨어지고, 성당 광장 어디서든 가장 가까운 불덩이가 11m 안.
- 달구기: 불덩이(또는 쇳물 웅덩이) 곁 `CHEST.reach + 0.5` 안에서 2초 가만히 → 8초. 성소 바치기와 같이 움직이거나 맞거나 멀어지면 끊긴다.
- 피해: 달궈진 동안 배율 1, 아니면 0(주인공이 친 것이면 'ward' 표시).
- 쇳물 붓기: 첫 회 10초, 그 뒤 20초마다. 예고 3초, 반경 10m, 1.5초 남음, 젖지 않은 주인공 최대 체력 50%(구르기·무적 무시, 한 판에 한 번), 원 안 감염자는 죽는다.
- 물통: 깨지지 않는다. 누르면 젖음 6초(바로 젖는다 — 0.4초 동작은 생략, 내 결정). 젖어도 달굼은 그대로.
- 쇳물 웅덩이: 쇳물이 빠진 뒤 둘, 10초, 대장장이에게서 2~5m, 서로 2m 넘게.
- 기술 새 값: 설계 6절 표 그대로. 모루 불 금 2초, 초당 최대 체력 6%.
- 안내 글은 자연스러운 한국어로(사용자: 어색한 표현 조심).

## Review Focus

1. 쇳물이 터지는 순간 구르고 있던 주인공 — 젖지 않았으면 맞아야 한다(Task 3 테스트).
2. 소환수(해골·근위병 유령 등)의 피해 — 달궈지지 않았으면 0, 달궈졌으면 들어간다(Task 2 테스트).
3. 다시 온 판(웨이브 2부터) — 불덩이가 두 번 생기지 않는다(Task 2 테스트: 상태를 다시 만들어도 상자 수 그대로).
4. 대장장이가 쓰러진 뒤 — 불덩이에서 달궈지지 않는다, 쇳물 예고가 진행 중이면 사라진다(Task 3 테스트).
5. 불덩이 칸 위에 누가 서 있을 때 생기는 경우 — 웨이브 2 첫 틱에 감염자·주인공이 그 칸에 있으면 가까운 빈 칸으로 비켜 준다(Task 2 테스트).

---

### Task 1: 왕도 지도 — 물통 넷·남쪽 골목 대장간·불덩이 자리

**Files:**
- Modify: `src/sim/capitalmap.ts` (`TUBS`, `OLD`의 `{ kind: 'house1', x: 37, z: 34, dir: 1 }` → `{ kind: 'smith', x: 37, z: 34, dir: 3 }`)
- Test: `src/sim/capitalmap.test.ts`(없으면 새로)

**Interfaces:**
- Produces: `TUBS: [number, number][]`(넷, 절대 칸), `EMBERS: [number, number][]`(셋, 절대 칸, 첫째가 모루), `FORGE_MOUTH: [number, number]`(폭발이 터지는 자리 — 남쪽 골목 대장간 문 앞, m)

- [ ] **Step 1: 테스트** — `'물통 넷·불덩이 셋: 걸을 수 있고, 서로 3m 넘게, 광장 어디서든 불덩이 11m 안'`: `TUBS.length === 4`, `EMBERS.length === 3`, 생성 지도에서 `TUBS` 칸은 `'Θ'`, `EMBERS` 칸은 `'='`, 모든 물통-불덩이 거리 > 3, 성당 광장(`CX+24..CX+42`, z `14..31`)의 걸을 수 있는 칸마다 가장 가까운 불덩이 ≤ 11.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/sim/capitalmap.test.ts`
- [ ] **Step 3: 구현** — 시작 값: `TUBS` = `[33,16],[26,22],[40,22],[33,29]`(+CX), `EMBERS` = `[33,25],[29,19],[37,19]`(+CX, 모루가 첫째), `FORGE_MOUTH` = 대장간 그림이 골목을 보는 쪽. 테스트를 통과하도록 다듬는다.
- [ ] **Step 4: 통과 확인** — 같은 명령 + `npx vitest run src/sim/siege.test.ts`
- [ ] **Step 5: 커밋**

### Task 2: 달구기 — 불덩이 상자, 피해 규칙, 물통 깨기 걷어 내기

**Files:**
- Modify: `src/sim/blacksmith.ts`, `src/sim/rules.ts`(Chest kind에 `'ember'`), `src/sim/gimmicks.ts:68`, `src/sim/core.ts:599`(smithTake 부르는 곳)
- Test: `src/sim/blacksmith.test.ts`(물통 깨기 테스트 넷을 새 규칙으로 바꾼다)

**Interfaces:**
- Consumes: `EMBERS`
- Produces: `SMITH.heat = { stand: 2, time: 8 }`; `SmithState`에 `heatT: number`(남은 달굼), `heating: { id: number; t: number } | null`(불덩이 chest id 또는 웅덩이 -1-k), `embers: number[]`(chest id), `wetT`, `pour`, `slag`, `cracks`(Task 3·4); 사건에 `'heat' | 'heated' | 'cool'`; `smithTake(w, e, raw, hero): number`

- [ ] **Step 1: 테스트**
  - `'달구지 않은 칼은 튕긴다(피해 0, ward)'` — `hurt(w, boss, 1000, hero)` 뒤 체력 그대로, ward 있음.
  - `'불덩이 곁에서 2초 서 있으면 8초 달궈지고, 그동안 제 피해'` — 주인공을 불덩이 곁에 두고 2.05초 step → `heatT > 7.9`, 피해 1000 그대로 들어감; 8초 뒤 `heatT === 0`.
  - `'움직이거나 맞으면 달구기가 끊긴다'` — 1초 뒤 move 명령 → `heating === null`, `heatT === 0`.
  - `'소환수 피해도 달궈진 동안만'` — ally 출처 `hurt`가 달굼 전 0, 뒤 그대로.
  - `'웨이브 2 첫 틱에 불덩이 셋이 생기고 다시 만들어도 늘지 않는다'` — `w.chests.filter(c => c.kind === 'ember').length === 3`, 칸 막힘 1; 그 칸에 서 있던 감염자는 비켜 있다.
  - `'대장장이가 쓰러지면 불덩이가 꺼져 달궈지지 않는다'`.
  - `'물통은 모루에 깨지지 않는다'`.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/sim/blacksmith.test.ts`
- [ ] **Step 3: 구현** — `stateOf`가 처음 불릴 때 `EMBERS`에 `kind: 'ember'` 상자를 만들고(이미 있으면 그대로), `tickSmith`가 달구기를 성소 바치기(`gimmicks.ts:250-262`)와 같은 조건으로 진행. `smithTake`: `heatT > 0 ? raw : 0`, 0이면 주인공 출처에만 ward. 쓰러지면 불덩이 상자 `open = true`(꺼짐). `coolT`·`refill`·`quenched`·`SMITH.cold/cool/hot/tub`·`'quench'|'reheat'` 사건을 지운다(쓰는 곳: `raidfx.ts`, `main.ts:2340`, props 물통 숨김 — 같이 정리).
- [ ] **Step 4: 통과 확인** — `npx vitest run src/sim/blacksmith.test.ts src/sim/siege.test.ts && npx tsc --noEmit`
- [ ] **Step 5: 커밋**

### Task 3: 쇳물 붓기 · 물 뒤집어쓰기 · 쇳물 웅덩이

**Files:**
- Modify: `src/sim/blacksmith.ts`, `src/sim/gimmicks.ts`(tub 누르기)
- Test: `src/sim/blacksmith.test.ts`

**Interfaces:**
- Produces: `SMITH.pour = { first: 10, cd: 20, wind: 3, stay: 1.5, r: 10, hurt: 0.5 }`, `SMITH.wet = 6`, `SMITH.slag = { n: 2, time: 10, near: 2, far: 5, gap: 2 }`; 단계 `'pourWind' | 'pour'`; `SmithState.pourCd`, `pourAt: [number, number]`, `wetT`, `slag: { x: number; z: number; t: number }[]`, `burned: boolean`(이번 쇳물에 맞았나); 사건 `'pour' | 'douse' | 'steam' | 'slag'`

- [ ] **Step 1: 테스트**
  - `'10초 뒤 쇳물 예고, 3초 뒤 원 안의 젖지 않은 주인공은 최대 체력 50%를 한 번 잃는다'` — 1.5초 남는 동안 한 번만.
  - `'구르는 중이어도 젖지 않았으면 맞는다'` — `phase: 'roll'`로 두고 확인.
  - `'물통을 누르면 6초 젖고, 젖은 채면 쇳물을 버틴다(김 사건)'` — `touchChest`로 tub → `wetT ≈ 6`, 쇳물에 체력 그대로, `'steam'`.
  - `'원 안의 감염자는 쇳물에 죽는다'`.
  - `'쇳물이 빠지면 웅덩이 둘이 10초 남고, 곁에 2초 서 있으면 달궈진다'` — 거리 2~5m, 서로 > 2m, 걸을 수 있는 칸.
  - `'젖어도 달굼은 그대로'`.
  - `'대장장이가 쓰러지면 예고 중인 쇳물은 사라진다'`.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — 쇳물 판정은 `hurt(w, hero, Math.round(hero.maxHp * SMITH.pour.hurt), e, true)`(sand = 갑옷·무적을 거치지 않는다). 쇳물 붓기는 다른 기술 중이 아닐 때 `pourCd`가 다 되면 시작(쉬는 중이어도). 웅덩이 자리는 `rand(w)`로 각을 굴려 조건을 맞는 칸.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/sim/blacksmith.test.ts && npx tsc --noEmit`
- [ ] **Step 5: 커밋**

### Task 4: 망치·모루 — 빠르고 넓게, 불 금

**Files:**
- Modify: `src/sim/blacksmith.ts`(`SMITH.rest/sweep/slam`), `src/sim/rules.ts:722`(`raid_smith` speed 1.0)
- Test: `src/sim/blacksmith.test.ts`

**Interfaces:**
- Produces: `SMITH.crack = { time: 2, dps: 0.06 }`, `SmithState.cracks: { x: number; z: number; f: number; t: number }[]`(띠 가운데·방향·남은 초)

- [ ] **Step 1: 테스트** — `'모루 띠는 앞으로 1.2~6.2m·폭 2m, 휘두르기 부채꼴 3.2m'`(띠 끝 6m 지점 주인공 맞음, 7m 안 맞음; 부채꼴 3m 맞음), `'모루 자리에 불 금이 2초, 위에 서면 초당 최대 체력 6%'`, `'기술 사이 쉼 0.9초'`.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — 설계 6절 표 값. `slam.side`는 0으로(띠를 몸 앞 가운데로 — 넓어졌으니), `inStrip`이 `SMITH.slam.from/to/half`를 그대로 쓴다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋**

### Task 5: 체력 다시 잡기

**Files:** Modify `src/sim/blacksmith.ts`(`SMITH.hp`), `src/sim/rules.ts:722`(같은 값). Test: `src/sim/blacksmith.test.ts`

- [ ] **Step 1: 테스트** — `'레벨 50·4단계 기사가 평타만으로 달굼 5~6번에 쓰러뜨린다'`: 기사 레벨 50·4단계 무기, 대장장이 곁, `heatT`를 8로 채우고 8초 평타(attack 명령) → 줄어든 체력 d. `5 <= maxHp / d <= 6.5`.
- [ ] **Step 2~4:** 실패 확인 → `SMITH.hp`를 맞춘다(체력 줄 수도 이 값을 따른다) → 통과.
- [ ] **Step 5: 커밋**

### Task 6: 그림·연출·안내

**Files:**
- Modify: `src/render/raidfx.ts`(불덩이 3D·불꼬리 비행·착지, 달군 칼 빛·남은 시간 고리, 젖음 물방울·김, 쇳물 예고 원·쇳물·웅덩이·불 금, 새 크기 예고), `src/main.ts`(화덕 폭발 컷: bIntro 앞 레터박스, 화면 누르면 건너뜀; 안내 한 줄들; `SMITH_QUENCH` 지움), `src/sim/act3.ts`(글), `src/hud.ts`(보스 이름 줄 "칼을 달구는 중 n%" · "칼이 달궈졌다 n초"), `src/render/props.ts`(물통 숨김 줄 지움, 불덩이 상자는 카드 없음)

- [ ] **Step 1:** 화덕 폭발 컷 — 설계 1절 1~5 순서·시간. 덩이는 sim의 `EMBERS` 칸으로 포물선(정점 6~8m), 돌며 불꼬리(`smokePuff`·`burst`), 착지 0.15초씩 엇갈림(`shockwave`·`burst`·`rumble`), 박힌 덩이는 계속 탄다(`holdGlow` 빛).
- [ ] **Step 2:** 안내 글(act3.ts) — `WAVE2_START` 그대로, `SMITH_WARD` = "칼이 시뻘건 몸에 튕겨 나온다. 광장에 박힌 화덕 불덩이 곁에 서서 칼을 달궈라!", `SMITH_POUR` = "대장장이가 쇳물 도가니를 치켜든다! 물통으로 달려가 물을 뒤집어써라!", `SMITH_HEATED` = "칼이 시뻘겋게 달아올랐다. 지금이다!"(처음 한 번), `SMITH_SLAG` = "쇳물이 식기 전에, 그 위에서도 칼을 달굴 수 있다."(처음 웅덩이 때 한 번).
- [ ] **Step 3:** `npx tsc --noEmit && npm test`
- [ ] **Step 4:** Playwright로 `?test` → 「대장장이」 버튼 → 연출·싸움 캡처, GIF로 만들어 사용자에게 보여 준다(`SendUserFile`). 어색하면 고친다.
- [ ] **Step 5: 커밋**

### Task 7: 근위대장 감지 14m

**Files:** Modify `src/sim/guardcap.ts`(`GUARD.sense = 14`, `guardCaptain` 첫머리에서 `!t`이고 주인공이 살아 14m 안이면 대상으로). Test: `src/sim/guardcap.test.ts`(있는 파일에 추가)

- [ ] **Step 1: 테스트** — `'근위대장은 14m 안의 주인공을 노린다(8m 밖이어도)'`: 12m 떨어뜨려 step → `boss.target === 0`; 16m면 아님.
- [ ] **Step 2~4:** 실패 → 구현 → `npx vitest run src/sim/guardcap.test.ts` 통과.
- [ ] **Step 5: 커밋**, 마지막에 `npm test` 전체.

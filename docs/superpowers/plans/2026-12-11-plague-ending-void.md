# 역병 엔딩 — 허무 속으로 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 역병 엔딩의 걸어 나가는 부분을 바꾼다. 들판·호숫가·설원·성소 입구 네 장면 몽타주를 끊김 없는 한 장면으로 바꾸고, 걸음 그림을 짐을 진 걸음(1-나)으로 바꾼다.

**Architecture:**
- 그림은 기존 도구(`tools/weary_walk.py` → `blender_weary.py`)의 기본값만 바꿔 다시 굽는다.
- 장면은 `main.ts` plagueEnding 안에서 한 번의 `tween`으로 움직인다. 매 프레임 걷는 사람·카메라 시선·연기·붉은 빛·캔버스 필터·`#iris` 덮개를 갱신한다.

**Tech Stack:** TypeScript, three.js, Vite, Blender 4.0(Cycles)

**Spec:** `docs/superpowers/specs/2026-12-11-plague-ending-void-design.md`

## Global Constraints

- 장면 사이 글 없음, 마녀 목소리 없음.
- 삼킴 대사·달아남·「4막 / 기도하지 않는 자」·패트롤·크레딧은 바꾸지 않는다.
- 빛 엔딩(lightEnding·followLight)은 건드리지 않는다.
- 엔딩이 끝나면(routeEnding finally) 캔버스 필터와 `#iris`를 원래대로 돌린다.
- 걸음 수치: LEAN 30, HEAD −26, STRIDE 0.62, ARMSW 0.06, ARMF 0.12, WALK_MS 1500. 속도 1.03칸/초.

## Review Focus

- **좁은 곳에 남은 경우**: 국왕이 쓰러진 자리가 벽 가까이라 멀어지는 쪽으로 트인 길이 짧을 수 있다. 그래도 어둠이 닫힐 때까지 땅 위를 걸어야 한다. 트인 칸 수가 가장 긴 쪽을 고르고, 땅을 벗어나면 sim 주인공 자리는 마지막 걸을 수 있는 칸에 둔다.
- **엔딩 도중 새로고침**: routeEnding이 처음부터 다시 돈다. 필터와 덮개가 남지 않아야 한다(finally에서 지운다).
- **직업 넷**: `walk_<cls>` 그림이 네 직업 모두 새 시트로 바뀌어야 한다.
- **연출 화면(body.cine)**: `#iris`가 cine 규칙에 숨겨지지 않아야 한다.
- **패트롤 자리**: voidPatrol은 주인공 자리를 쓴다. 주인공이 벽 속에 있지 않아야 한다.

---

### Task 1: 짐을 진 걸음 그림

**Files:**
- Modify: `tools/blender_weary.py`(기본값·DENOISE), `tools/weary_walk.py`(WALK_MS, 설명)
- Output: `src/assets/sprites/black_{hero,wizard,ranger,necromancer}_walk.{png,json}`

- [ ] `BLENDER=/usr/bin/blender DENOISE=0 SAMPLES=40 python3 weary_walk.py all`(tools에서). 기대: FAIL 없음, 시트 넷이 갱신되고 json의 move ms가 1500.
- [ ] 직업마다 한 장씩 눈으로 확인한다: 등이 굽고, 고개는 들고, 무기가 없다.

### Task 2: 한 장면 롱테이크

**Files:**
- Modify: `src/main.ts`(plagueEnding, WEARY, 몽타주 함수 삭제, routeEnding finally), `index.html`(#iris 요소·CSS·cine 예외), `src/sim/routeend.ts`(주석)

**Interfaces:**
- `awayPath(w: World, len: number): [Pt, Pt]`: 카메라에서 멀어지는 방향([-1,-1], [-1,0], [0,-1]) 가운데 트인 칸이 가장 긴 곧은 길. 반환은 [출발점, 그 방향으로 len칸 간 점]이다.
- `setIris(at: Pt | null, r0: number, r1: number, k: number)`: `#iris`를 걷는 사람 자리 둘레로 잡는다. 반지름은 화면 높이에 대한 비율이고, k는 덮개 진하기다. null이면 숨긴다.
- `VOID = { walk, drain: [a,b], close: [a,b], gone: [a,b], zoom: [0.55, 0.45] }`: 걷기 시작부터 잰 초 단위 시간표.

- [ ] plagueEnding: 삼킴·달아남은 그대로 둔다. 그다음 방향 0.6초(옆 → 등) → VOID.walk초 동안 tween으로 걷는다.
  - 매 프레임 `me.set({x,z,dir,anim:'move'})`.
  - setGaze를 출발점과 걷는 사람 사이(0.55)로.
  - setOverview를 0.55→0.45로.
  - canvas.style.filter를 saturate·brightness로.
  - setIris.
  - 0.12초마다 `burst(..., dark=true)`.
  - holdGlow 붉은 빛.
  - 끝 무렵 me alpha 0.
  - sim 주인공은 걸을 수 있는 칸일 때만 따라간다.
- [ ] 끝: `#ending` on → 1초 → actCard(PLAGUE_TITLE) → voidPatrol(PLAGUE_PATROL).
- [ ] walkShot·MONTAGE·crossing·approach·trudge 가운데 쓰는 곳이 없어진 것은 지운다.
- [ ] `npx tsc --noEmit`, `npm test`가 통과해야 한다.
- [ ] 브라우저에서 ?test → 엔딩 보기 → 역병 엔딩을 1초 간격으로 찍는다. 확인할 것: 걸음이 끊기지 않는지, 색이 빠지는지, 어둠이 닫히는지, 검은 화면이 1초인지, 제목·패트롤이 나오는지. 기사 말고 다른 직업도 한 번.
- [ ] 커밋

import { describe, expect, it } from 'vitest';
import {
  createRunner,
  GROUND_Y,
  OBSTACLE_SIZE,
  RUN_SPEED,
  stepRunner,
  tapRunner,
  WOLF_HEIGHT,
  WOLF_WIDTH,
  WOLF_X,
  type RunnerState,
} from '../../client/src/game/wolfRunner';

const DT = 1 / 60;
const WIDTH = 330;

function run(state: RunnerState, seconds: number, rng: () => number, autoJump: boolean) {
  let s = state;
  for (let t = 0; t < seconds && s.status === 'running'; t += DT) {
    const next = s.obstacles.find((o) => o.x + OBSTACLE_SIZE[o.kind].width > WOLF_X);
    if (autoJump && next && next.x - (WOLF_X + WOLF_WIDTH) < RUN_SPEED * 0.12) s = tapRunner(s);
    s = stepRunner(s, DT, WIDTH, rng);
  }
  return s;
}

describe('wolf runner', () => {
  it('waits for a tap, then crashes into the first obstacle if the player never jumps', () => {
    const ready = createRunner();
    expect(stepRunner(ready, DT, WIDTH)).toBe(ready);
    expect(run(tapRunner(ready), 10, () => 0, false).status).toBe('over');
  });

  it('jumps once per landing and returns to the ground', () => {
    let s = stepRunner(tapRunner(createRunner('running')), DT, WIDTH, () => 0);
    expect(s.altitude).toBeGreaterThan(0);
    expect(tapRunner(s)).toBe(s);
    for (let i = 0; i < 40; i += 1) s = stepRunner(s, DT, WIDTH, () => 0);
    expect(s.altitude).toBe(0);
  });

  it('keeps the whole wolf inside the box at the top of a jump', () => {
    let s = tapRunner(createRunner('running'));
    let peak = 0;
    for (let i = 0; i < 40; i += 1) {
      s = stepRunner(s, DT, WIDTH, () => 0);
      peak = Math.max(peak, s.altitude);
    }
    expect(GROUND_Y - WOLF_HEIGHT - peak).toBeGreaterThan(15);
  });

  it.each([
    ['tightest gaps, graves', () => 0],
    ['widest obstacles', () => 0.99],
    ['stakes', () => 0.5],
  ])('stays beatable for a full night: %s', (_name, rng) => {
    expect(run(createRunner('running'), 150, rng, true).status).toBe('running');
  });

  it('restarts from zero after a crash', () => {
    expect(tapRunner({ ...createRunner('over'), distance: 900 })).toEqual(createRunner('running'));
  });
});

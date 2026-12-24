/** Pure rules for the wait-screen runner: no DOM, time in seconds, distance in CSS pixels. */

export const RUNNER_HEIGHT = 150;
export const GROUND_Y = 126;
export const WOLF_X = 28;
export const WOLF_WIDTH = 36;
export const WOLF_HEIGHT = 40;

/** Together these peak at about 64px, which keeps the whole wolf inside the box. */
const GRAVITY = 1575;
const JUMP_SPEED = 450;
/** Constant on purpose: this is for relaxing between turns, not a challenge that ramps up. */
export const RUN_SPEED = 190;
/** Shrinks both hitboxes so near misses feel fair. */
const HIT_MARGIN = 4;

export type ObstacleKind = 'grave' | 'stake' | 'graves';

export const OBSTACLE_SIZE: Record<ObstacleKind, { width: number; height: number }> = {
  grave: { width: 18, height: 24 },
  stake: { width: 10, height: 34 },
  graves: { width: 38, height: 24 },
};

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
}

export interface RunnerState {
  status: 'ready' | 'running' | 'over';
  /** Height of the wolf's feet above the ground. */
  altitude: number;
  velocity: number;
  distance: number;
  obstacles: Obstacle[];
  /** Distance left to run before the next obstacle appears. */
  nextObstacleIn: number;
}

export function createRunner(status: RunnerState['status'] = 'ready'): RunnerState {
  return {
    status,
    altitude: 0,
    velocity: 0,
    distance: 0,
    obstacles: [],
    nextObstacleIn: 120,
  };
}

/** One tap: starts, jumps, or restarts. Taps in mid-air do nothing. */
export function tapRunner(state: RunnerState): RunnerState {
  if (state.status !== 'running') return createRunner('running');
  if (state.altitude > 0) return state;
  return { ...state, velocity: JUMP_SPEED, altitude: 0.01 };
}

export function stepRunner(
  state: RunnerState,
  dt: number,
  width: number,
  rng: () => number = Math.random,
): RunnerState {
  if (state.status !== 'running') return state;

  const moved = RUN_SPEED * dt;

  let { altitude, velocity } = state;
  if (altitude > 0) {
    altitude += velocity * dt - (GRAVITY * dt * dt) / 2;
    velocity -= GRAVITY * dt;
    if (altitude <= 0) {
      altitude = 0;
      velocity = 0;
    }
  }

  const obstacles = state.obstacles
    .map((o) => ({ ...o, x: o.x - moved }))
    .filter((o) => o.x + OBSTACLE_SIZE[o.kind].width > 0);

  let nextObstacleIn = state.nextObstacleIn - moved;
  if (nextObstacleIn <= 0) {
    const kinds: ObstacleKind[] = ['grave', 'stake', 'graves'];
    obstacles.push({ kind: kinds[Math.min(2, Math.floor(rng() * 3))], x: width });
    // Always leaves a full jump plus time to react
    const jumpDistance = (RUN_SPEED * 2 * JUMP_SPEED) / GRAVITY;
    nextObstacleIn = jumpDistance + RUN_SPEED * (0.45 + rng() * 0.9);
  }

  const crashed = obstacles.some((o) => {
    const size = OBSTACLE_SIZE[o.kind];
    return (
      o.x + HIT_MARGIN < WOLF_X + WOLF_WIDTH - HIT_MARGIN &&
      o.x + size.width - HIT_MARGIN > WOLF_X + HIT_MARGIN &&
      altitude < size.height - HIT_MARGIN
    );
  });

  return {
    status: crashed ? 'over' : 'running',
    altitude,
    velocity,
    distance: state.distance + moved,
    obstacles,
    nextObstacleIn,
  };
}

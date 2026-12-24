import { memo, useEffect, useRef, useState } from 'react';
import {
  createRunner,
  GROUND_Y,
  OBSTACLE_SIZE,
  RUNNER_HEIGHT,
  stepRunner,
  tapRunner,
  WOLF_HEIGHT,
  WOLF_WIDTH,
  WOLF_X,
  type Obstacle,
  type RunnerState,
} from '@/game/wolfRunner';
import { useLanguage } from '@/hooks/useLanguage';

const PIXEL = 2;
/** Overlaps neighbouring pixels slightly so no seams show when the scene is scaled down. */
const PIXEL_FILL = PIXEL + 0.4;
const MAX_FRAME_SECONDS = 0.032;
/** Stops a late jump tap from instantly restarting after a crash. */
const RESTART_DELAY_MS = 400;

// 18 x 20 pixels, upright and facing right. `#` body, `o` eye.
const WOLF_BODY = [
  '.........#..#.....',
  '.........##.##....',
  '.........######...',
  '........###o####..',
  '........#########.',
  '........######....',
  '.....#########....',
  '....#########.....',
  '...###########....',
  '...########.###...',
  '...#######...##...',
  '...######.....#...',
  '#..######.........',
  '##.#######........',
  '.#########........',
  '..########........',
  '...###.###........',
];
const WOLF_LEGS = [
  ['...##...##........', '...#.....##.......', '...##.....##......'],
  ['....##.##.........', '.....###..........', '....##.##.........'],
];

interface Palette {
  wolf: string;
  eye: string;
  background: string;
  obstacle: string;
  ground: string;
}

function readPalette(): Palette {
  const styles = getComputedStyle(document.documentElement);
  const read = (name: string) => styles.getPropertyValue(name).trim();
  return {
    wolf: read('--color-role-silhouette'),
    eye: read('--color-contents-accent'),
    background: read('--color-background-primary'),
    obstacle: read('--color-role-inner'),
    ground: read('--color-border-primary'),
  };
}

function drawWolf(ctx: CanvasRenderingContext2D, state: RunnerState, palette: Palette) {
  const running = state.status === 'running' && state.altitude === 0;
  const frame = running ? Math.floor(state.distance / 22) % 2 : 0;
  const top = Math.round(GROUND_Y - WOLF_HEIGHT - state.altitude);
  [...WOLF_BODY, ...WOLF_LEGS[frame]].forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] === '.') continue;
      ctx.fillStyle = row[x] === 'o' ? palette.eye : palette.wolf;
      ctx.fillRect(WOLF_X + x * PIXEL, top + y * PIXEL, PIXEL_FILL, PIXEL_FILL);
    }
  });
}

function drawGrave(ctx: CanvasRenderingContext2D, x: number, palette: Palette) {
  const { width, height } = OBSTACLE_SIZE.grave;
  const top = GROUND_Y - height;
  ctx.fillStyle = palette.obstacle;
  ctx.beginPath();
  ctx.roundRect(x, top, width, height, [width / 2, width / 2, 0, 0]);
  ctx.fill();
  ctx.fillStyle = palette.background;
  ctx.fillRect(x + width / 2 - 1, top + 6, 2, 10);
  ctx.fillRect(x + width / 2 - 4, top + 9, 8, 2);
}

function drawObstacle(ctx: CanvasRenderingContext2D, obstacle: Obstacle, palette: Palette) {
  if (obstacle.kind !== 'stake') {
    drawGrave(ctx, obstacle.x, palette);
    if (obstacle.kind === 'graves') drawGrave(ctx, obstacle.x + 20, palette);
    return;
  }
  const { width, height } = OBSTACLE_SIZE.stake;
  const top = GROUND_Y - height;
  ctx.fillStyle = palette.obstacle;
  ctx.beginPath();
  ctx.moveTo(obstacle.x, top + 10);
  ctx.lineTo(obstacle.x + width / 2, top);
  ctx.lineTo(obstacle.x + width, top + 10);
  ctx.lineTo(obstacle.x + width, GROUND_Y);
  ctx.lineTo(obstacle.x, GROUND_Y);
  ctx.fill();
}

function draw(
  ctx: CanvasRenderingContext2D,
  width: number,
  state: RunnerState,
  palette: Palette,
) {
  ctx.clearRect(0, 0, width, RUNNER_HEIGHT);
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, GROUND_Y, width, 1);
  for (let i = 0; i < 9; i += 1) {
    const x = (((i * 61 - state.distance) % (width + 30)) + width + 30) % (width + 30);
    ctx.fillRect(Math.round(x), GROUND_Y + 5 + (i % 3) * 4, 6 + (i % 2) * 5, 1);
  }
  for (const obstacle of state.obstacles) drawObstacle(ctx, obstacle, palette);
  drawWolf(ctx, state, palette);
}

/**
 * Endless runner filling the Night wait screen: gives waiting players a reason to keep looking
 * at, and tapping, their phone. Purely local; it never touches game state or the server.
 */
export const WolfRunner = memo(function WolfRunner() {
  const { t } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<RunnerState>(createRunner());
  const crashedAtRef = useRef(0);
  const [status, setStatus] = useState<RunnerState['status']>('ready');

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const palette = readPalette();
    let width = 0;
    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      // The box is kept small so it stays in the background: scale the scene to fit it
      const scale = canvas.clientHeight / RUNNER_HEIGHT;
      width = canvas.clientWidth / scale;
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);
      draw(ctx, width, stateRef.current, palette);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    if (status !== 'running') return () => observer.disconnect();

    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const dt = Math.min(MAX_FRAME_SECONDS, Math.max(0, (now - last) / 1000));
      last = now;
      stateRef.current = stepRunner(stateRef.current, dt, width);
      if (stateRef.current.status === 'over') {
        crashedAtRef.current = now;
        setStatus('over');
      } else {
        frame = requestAnimationFrame(tick);
      }
      draw(ctx, width, stateRef.current, palette);
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [status]);

  const handleTap = () => {
    if (
      stateRef.current.status === 'over' &&
      performance.now() - crashedAtRef.current < RESTART_DELAY_MS
    ) {
      return;
    }
    stateRef.current = tapRunner(stateRef.current);
    setStatus(stateRef.current.status);
  };

  return (
    <button
      type="button"
      aria-label={t('night.runner.label')}
      onPointerDown={handleTap}
      onKeyDown={(event) => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
          event.preventDefault();
          handleTap();
        }
      }}
      onContextMenu={(event) => event.preventDefault()}
      className="relative w-full max-w-[330px] h-[96px] shrink-0 rounded-[20px] border border-[var(--color-border-primary)] overflow-hidden cursor-pointer select-none touch-manipulation [-webkit-touch-callout:none]"
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 block w-full h-full" />
      {status !== 'running' && (
        <span className="absolute inset-x-[12px] top-[24%] text-center text-[14px] leading-[21px] font-medium text-[var(--color-contents-secondary)]">
          {t(status === 'ready' ? 'night.runner.start' : 'night.runner.over')}
        </span>
      )}
    </button>
  );
});

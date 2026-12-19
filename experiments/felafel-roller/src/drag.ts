import type { Point } from './outline';

export interface Sample extends Point {
  /** In milliseconds. */
  time: number;
}

const WINDOW = 100;
/** In px. A finger is never completely still. */
const TAP_TRAVEL = 10;

/** The mean velocity of the pointer in the last 100 ms before the release, in px/s. */
export function throwVelocity(trail: Sample[], releaseTime: number): Point {
  const windowStart = releaseTime - WINDOW;
  const firstIndex = trail.findIndex(({ time }) => time >= windowStart);
  const first = trail[firstIndex];
  const last = trail[trail.length - 1];
  if (!first || !last) return { x: 0, y: 0 };
  // On a busy page, the window can hold only one sample.
  const before = trail[firstIndex - 1];
  const start = before && first.time === last.time ? between(before, first, windowStart) : first;
  if (start.time >= releaseTime) return { x: 0, y: 0 };
  const seconds = (releaseTime - start.time) / 1000;
  return { x: (last.x - start.x) / seconds, y: (last.y - start.y) / seconds };
}

function between(a: Sample, b: Sample, time: number): Sample {
  const part = (time - a.time) / (b.time - a.time);
  return { time, x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
}

/** Whether the pointer stayed near the place where it went down. */
export function isTap(trail: Sample[]): boolean {
  const [start] = trail;
  return !!start && trail.every(({ x, y }) => Math.hypot(x - start.x, y - start.y) <= TAP_TRAVEL);
}

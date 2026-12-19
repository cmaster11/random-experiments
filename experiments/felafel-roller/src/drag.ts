import type { Point } from './outline';

export interface Sample extends Point {
  /** In milliseconds. */
  time: number;
}

const WINDOW = 100;
/** In px. A finger is never completely still. */
const TAP_TRAVEL = 10;

/** The mean velocity of the pointer just before the release, in px/s. */
export function throwVelocity(trail: Sample[], releaseTime: number): Point {
  const recent = trail.filter(({ time }) => time >= releaseTime - WINDOW);
  const first = recent[0];
  const last = recent.at(-1);
  if (!first || !last || first.time >= releaseTime) return { x: 0, y: 0 };
  const seconds = (releaseTime - first.time) / 1000;
  return { x: (last.x - first.x) / seconds, y: (last.y - first.y) / seconds };
}

/** Whether the pointer stayed near the place where it went down. */
export function isTap(trail: Sample[]): boolean {
  const [start] = trail;
  return !!start && trail.every(({ x, y }) => Math.hypot(x - start.x, y - start.y) <= TAP_TRAVEL);
}

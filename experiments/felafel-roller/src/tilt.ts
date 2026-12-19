import type { Point } from './outline';

const DEGREE = Math.PI / 180;

/**
 * The direction of gravity on the screen, with the y axis down. The length is 1 when the screen is
 * upright and 0 when it lies flat. The angles are in degrees.
 */
export function gravityFromOrientation(
  beta: number | null,
  gamma: number | null,
  screenAngle: number,
): Point | null {
  if (beta === null || gamma === null) return null;
  const x = Math.cos(beta * DEGREE) * Math.sin(gamma * DEGREE);
  const y = Math.sin(beta * DEGREE);
  const cos = Math.cos(screenAngle * DEGREE);
  const sin = Math.sin(screenAngle * DEGREE);
  return { x: x * cos + y * sin, y: y * cos - x * sin };
}

/** The parts of the browser API that some browsers do not have. */
interface PartialBrowser {
  DeviceOrientationEvent?: { requestPermission?: () => Promise<string> };
  screen: { orientation?: { angle: number } };
  orientation?: number;
}

const browser = globalThis as unknown as PartialBrowser;

/** In degrees. Safari has `screen.orientation` only since iOS 16.4. */
export function screenAngle(): number {
  return browser.screen.orientation?.angle ?? browser.orientation ?? 0;
}

/** A laptop can have the tilt API, or even a sensor, but nobody tilts it. */
export function hasTouchscreen(): boolean {
  return navigator.maxTouchPoints > 0;
}

/** Only iOS asks the visitor, and only after a tap. */
export function needsPermission(): boolean {
  return typeof browser.DeviceOrientationEvent?.requestPermission === 'function';
}

/** Resolves to false when the visitor denies the permission or the request fails. */
export async function requestPermission(): Promise<boolean> {
  try {
    return (await browser.DeviceOrientationEvent?.requestPermission?.()) === 'granted';
  } catch {
    return false;
  }
}

/**
 * Reports each real reading. A computer without a sensor sends an event without angles, or none.
 * `devicemotion` has the gravity itself, but its signs differ between iOS and Android.
 */
export function watchGravity(report: (gravity: Point) => void): () => void {
  const listener = ({ beta, gamma }: DeviceOrientationEvent) => {
    const gravity = gravityFromOrientation(beta, gamma, screenAngle());
    if (gravity) report(gravity);
  };
  addEventListener('deviceorientation', listener);
  return () => {
    removeEventListener('deviceorientation', listener);
  };
}

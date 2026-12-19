import type { Point } from './outline';

/** Position in px, angle in radians, velocity per second. The y axis points down. */
export interface Body {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  spin: number;
}

export interface Shape {
  outline: Point[];
  /** The moment of inertia per unit of mass, in px². */
  inertia: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Acceleration at full tilt, in px/s². */
export const GRAVITY = 2600;
/** In px/s. */
export const MAX_SPEED = 4000;
/** In seconds. */
export const STEP = 1 / 240;

const MAX_ADVANCE = 0.1;
const ITERATIONS = 8;
/** The part of the velocity that the air takes away, per second. */
const DRAG = 0.1;
const SPIN_DRAG = 0.3;
const FRICTION = 0.9;
const RESTITUTION = 0.35;
/** Slower hits do not bounce, or the body would never come to rest. In px/s. */
const BOUNCE_SPEED = 120;
/**
 * A vertex this close to a wall, in px, already touches it. Without this margin, the push out of
 * the floor lifts one of the two vertices that carry the body. In weak gravity, the body then rocks
 * for a long time.
 */
const TOUCH_DISTANCE = 0.1;

/** The normal points into the room. A point is inside when `normal · point >= offset`. */
interface Wall {
  normal: Point;
  offset: number;
}

interface Contact {
  /** From the center of the body to the vertex. */
  arm: Point;
  normal: Point;
  bounce: number;
  push: number;
  grip: number;
}

/** Advances one `STEP`. `gravity` is in units of `GRAVITY`. */
export function stepBody(body: Body, shape: Shape, size: Size, gravity: Point): Body {
  const next = moveFreely(body, gravity);
  const arms = rotate(shape.outline, next.angle);
  const contacts: Contact[] = [];
  let shiftX = 0;
  let shiftY = 0;

  for (const { normal, offset } of wallsOf(size)) {
    const touching: Point[] = [];
    let deepest = 0;
    for (const arm of arms) {
      const depth = offset - dot(normal, { x: next.x + arm.x, y: next.y + arm.y });
      if (depth < -TOUCH_DISTANCE) continue;
      deepest = Math.max(deepest, depth);
      touching.push(arm);
    }
    for (const arm of outermost(touching, tangentOf(normal))) {
      const approach = -dot(normal, velocityAt(next, arm));
      const bounce = approach > BOUNCE_SPEED ? RESTITUTION * approach : 0;
      contacts.push({ arm, normal, bounce, push: 0, grip: 0 });
    }
    shiftX += normal.x * deepest;
    shiftY += normal.y * deepest;
  }

  const support = supportOf(next, contacts, shape.inertia);
  if (support) {
    // A body at rest moves only straight out of the wall. Gravity also moved it along the wall in
    // this step, and on a tilted floor that would add up to a creep.
    const rise = dot(support, { x: next.x + shiftX - body.x, y: next.y + shiftY - body.y });
    const x = body.x + support.x * rise;
    const y = body.y + support.y * rise;
    return { x, y, angle: next.angle, vx: 0, vy: 0, spin: 0 };
  }

  for (let i = 0; i < ITERATIONS; i++) {
    for (const contact of contacts) resolve(next, contact, shape.inertia);
  }
  next.x += shiftX;
  next.y += shiftY;
  return next;
}

/** Runs the physics in whole steps, at any frame rate. */
export class Simulation {
  body: Body;
  readonly #shape: Shape;
  #pending = 0;

  constructor(shape: Shape, body: Body) {
    this.#shape = shape;
    this.body = body;
  }

  advance(seconds: number, size: Size, gravity: Point): void {
    this.#pending += Math.min(seconds, MAX_ADVANCE);
    while (this.#pending >= STEP) {
      this.body = stepBody(this.body, this.#shape, size, gravity);
      this.#pending -= STEP;
    }
  }
}

function moveFreely(body: Body, gravity: Point): Body {
  const keep = 1 - DRAG * STEP;
  const vx = (body.vx + gravity.x * GRAVITY * STEP) * keep;
  const vy = (body.vy + gravity.y * GRAVITY * STEP) * keep;
  const limit = Math.min(1, MAX_SPEED / Math.hypot(vx, vy));
  const spin = body.spin * (1 - SPIN_DRAG * STEP);
  return {
    x: body.x + vx * limit * STEP,
    y: body.y + vy * limit * STEP,
    angle: body.angle + spin * STEP,
    vx: vx * limit,
    vy: vy * limit,
    spin,
  };
}

function wallsOf({ width, height }: Size): Wall[] {
  return [
    { normal: { x: 1, y: 0 }, offset: 0 },
    { normal: { x: -1, y: 0 }, offset: -width },
    { normal: { x: 0, y: 1 }, offset: 0 },
    { normal: { x: 0, y: -1 }, offset: -height },
  ];
}

/**
 * The one or two arms that reach farthest along a wall, in the order of the tangent. The speed
 * toward a straight wall is linear along it, so the vertices between them add no constraint.
 */
function outermost(arms: Point[], tangent: Point): Point[] {
  const [first, ...others] = arms;
  if (!first) return [];
  let low = first;
  let high = first;
  for (const arm of others) {
    if (dot(tangent, arm) < dot(tangent, low)) low = arm;
    if (dot(tangent, arm) > dot(tangent, high)) high = arm;
  }
  return low === high ? [low] : [low, high];
}

function tangentOf(normal: Point): Point {
  return { x: -normal.y, y: normal.x };
}

/**
 * The normal of the wall that stops the body completely on one flat side, if there is one. The
 * wall has to push, the friction has to suffice, and the center of pressure has to lie between the
 * two vertices. The impulse iterations only come near this result, and the body would tremble.
 */
function supportOf(body: Body, contacts: Contact[], inertia: number): Point | undefined {
  const [a, b] = contacts;
  if (!a || !b || contacts.length > 2 || a.normal !== b.normal) return undefined;
  if (a.bounce > 0 || b.bounce > 0) return undefined;
  const { normal } = a;
  const tangent = tangentOf(normal);
  const velocity = { x: body.vx, y: body.vy };
  const push = -dot(normal, velocity);
  const grip = -dot(tangent, velocity);
  if (push <= 0 || Math.abs(grip) > FRICTION * push) return undefined;
  const pressure = (dot(normal, a.arm) * grip + inertia * body.spin) / push;
  const between = dot(tangent, a.arm) <= pressure && pressure <= dot(tangent, b.arm);
  return between ? normal : undefined;
}

/** One pass of sequential impulses: it changes the velocity and the spin of the body. */
function resolve(body: Body, contact: Contact, inertia: number): void {
  const { arm, normal } = contact;
  const tangent = tangentOf(normal);

  const push = Math.max(
    0,
    contact.push + impulseToReach(contact.bounce, body, arm, normal, inertia),
  );
  applyImpulse(body, arm, normal, push - contact.push, inertia);
  contact.push = push;

  const limit = FRICTION * push;
  const grip = contact.grip + impulseToReach(0, body, arm, tangent, inertia);
  const clamped = Math.max(-limit, Math.min(limit, grip));
  applyImpulse(body, arm, tangent, clamped - contact.grip, inertia);
  contact.grip = clamped;
}

/** The impulse along `direction` that gives the vertex this speed in that direction. */
function impulseToReach(
  speed: number,
  body: Body,
  arm: Point,
  direction: Point,
  inertia: number,
): number {
  const lever = cross(arm, direction);
  return (speed - dot(direction, velocityAt(body, arm))) / (1 + lever ** 2 / inertia);
}

function applyImpulse(
  body: Body,
  arm: Point,
  direction: Point,
  impulse: number,
  inertia: number,
): void {
  body.vx += direction.x * impulse;
  body.vy += direction.y * impulse;
  body.spin += (cross(arm, direction) * impulse) / inertia;
}

function velocityAt(body: Body, arm: Point): Point {
  return { x: body.vx - body.spin * arm.y, y: body.vy + body.spin * arm.x };
}

function rotate(outline: Point[], angle: number): Point[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return outline.map(({ x, y }) => ({ x: x * cos - y * sin, y: x * sin + y * cos }));
}

function dot(a: Point, b: Point): number {
  return a.x * b.x + a.y * b.y;
}

function cross(a: Point, b: Point): number {
  return a.x * b.y - a.y * b.x;
}

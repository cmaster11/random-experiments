import { isTap, type Sample, throwVelocity } from './drag';
import { drawFelafel } from './draw';
import { createOutline, inertiaPerMass, type Point } from './outline';
import { type Body, type Shape, Simulation, type Size, STEP, stepBody } from './physics';
import { hasTouchscreen, needsPermission, requestPermission, watchGravity } from './tilt';
import { Tooltip } from './tooltip';

const SEED = 7;
const MAX_RADIUS = 24;
const MAX_VIEWPORT_PART = 0.075;
/** Enough for the felafel to come to rest from just above the floor. */
const SETTLE_STEPS = 5 / STEP;
const GREETING = "Felafel! Rollin', vibin'!";
/** In milliseconds. */
const GREETING_TIME = 2000;
const PRESS_EVENTS = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'touchstart',
  'touchend',
  'click',
  'dblclick',
];
const DOWN: Point = { x: 0, y: 1 };
const WEIGHTLESS: Point = { x: 0, y: 0 };

/** Adds the felafel to the page, but only on a device that supports tilt. */
export function mountRoller(): void {
  if (!hasTouchscreen()) return;
  if (needsPermission()) {
    addFelafel(DOWN);
    return;
  }
  const stopWatching = watchGravity((gravity) => {
    stopWatching();
    addFelafel(gravity);
  });
}

function addFelafel(gravity: Point): void {
  // A second script tag on the same page gets here too.
  const existing = document.querySelector('[data-felafel-roller]');
  if (existing?.shadowRoot) return;
  // Some sites restore a copy of an old body, and a copy has no shadow root.
  existing?.remove();
  const host = createHost();
  const root = host.attachShadow({ mode: 'open' });
  document.body.append(host);

  let roller: Roller | undefined;
  const observer = new ResizeObserver(() => {
    const size = { width: host.clientWidth, height: host.clientHeight };
    // The observer also reports that the page removed the host.
    if (!host.isConnected) roller?.dispose();
    else if (roller) roller.resize(size);
    // A page in a hidden frame has no size yet.
    else if (size.width > 0 && size.height > 0) {
      roller = new Roller(root, size, gravity, observer);
    }
  });
  observer.observe(host);
}

function createHost(): HTMLElement {
  const host = document.createElement('div');
  host.dataset.felafelRoller = '';
  host.setAttribute('aria-hidden', 'true');
  // A strict CSP blocks `<style>` and style attributes, but not `element.style`.
  Object.assign(host.style, {
    // Rules of the page, such as `body > div { margin: auto }`, must not move the walls.
    all: 'initial',
    position: 'fixed',
    inset: '0',
    // Code can still scroll a `hidden` box, and that lifts the felafel off the floor.
    overflow: 'clip',
    pointerEvents: 'none',
    zIndex: '2147483647',
  });
  return host;
}

interface Grab {
  pointerId: number;
  /** From the pointer to the center of the felafel. */
  offset: Point;
}

class Roller {
  readonly #radius: number;
  readonly #shape: Shape;
  readonly #simulation: Simulation;
  readonly #canvas: HTMLCanvasElement;
  readonly #host: Element;
  readonly #observer: ResizeObserver;
  readonly #tooltip: Tooltip;
  #size: Size;
  #gravity: Point;
  #stopWatching: () => void;
  #needsPermission = needsPermission();
  #grab: Grab | undefined;
  /** Where the pointer was since the last grab started. */
  #trail: Sample[] = [];
  #greetingEnd = 0;
  /** The ID of the next animation frame, or 0 while the felafel waits for the first touch. */
  #nextFrame = 0;
  #lastFrame = 0;

  constructor(root: ShadowRoot, size: Size, gravity: Point, observer: ResizeObserver) {
    this.#size = size;
    this.#gravity = gravity;
    this.#host = root.host;
    this.#observer = observer;
    this.#radius = Math.min(MAX_RADIUS, MAX_VIEWPORT_PART * Math.min(size.width, size.height));
    const outline = createOutline(this.#radius, SEED);
    this.#shape = { outline, inertia: inertiaPerMass(outline) };
    this.#simulation = new Simulation(this.#shape, still(size.width / 2, this.#radius));
    this.#canvas = this.#createCanvas();
    this.#listen();
    root.append(this.#canvas);
    this.#tooltip = new Tooltip(root);
    this.#stopWatching = this.#watch();

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.#placeAtRest();
    else this.#run();
  }

  resize(size: Size): void {
    this.#size = size;
    if (!this.#nextFrame) this.#placeAtRest();
  }

  dispose(): void {
    this.#stopWatching();
    cancelAnimationFrame(this.#nextFrame);
    this.#observer.disconnect();
    // The page can put a detached body back, and a dead host would block a new felafel.
    this.#host.remove();
  }

  #createCanvas(): HTMLCanvasElement {
    // At least 2, because the browser blurs the canvas when it rotates it.
    const pixelRatio = Math.max(2, devicePixelRatio);
    const canvas = drawFelafel(this.#shape.outline, this.#radius, pixelRatio);
    Object.assign(canvas.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: `${String(2 * this.#radius)}px`,
      height: `${String(2 * this.#radius)}px`,
      borderRadius: '50%',
      cursor: 'grab',
      pointerEvents: 'auto',
      touchAction: 'none',
      willChange: 'transform',
    });
    return canvas;
  }

  #listen(): void {
    const canvas = this.#canvas;
    canvas.addEventListener('pointerdown', (event) => {
      if (this.#grab || event.button !== 0) return;
      const { x, y } = this.#simulation.body;
      const offset = { x: x - event.clientX, y: y - event.clientY };
      this.#grab = { pointerId: event.pointerId, offset };
      this.#trail = [sample(event)];
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
      this.#run();
    });
    canvas.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.#grab?.pointerId) this.#carry(this.#grab, event);
    });
    // This event also follows a `pointercancel`.
    canvas.addEventListener('lostpointercapture', (event) => {
      if (event.pointerId === this.#grab?.pointerId) this.#release(event.timeStamp);
    });
    canvas.addEventListener('click', () => {
      // A mouse also clicks at the end of a drag.
      if (!isTap(this.#trail)) return;
      if (this.#needsPermission) void this.#askPermission();
      else this.#greet();
    });
    // Else a tap closes an open menu of the page, or its analytics count a click.
    for (const type of PRESS_EVENTS) {
      canvas.addEventListener(
        type,
        (event) => {
          event.stopPropagation();
        },
        { passive: true },
      );
    }
    // The focus and the text selection of the page stay as they are.
    canvas.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
  }

  #watch(): () => void {
    return watchGravity((gravity) => {
      this.#gravity = gravity;
      // The visitor can have granted the permission on an earlier page.
      this.#needsPermission = false;
    });
  }

  async #askPermission(): Promise<void> {
    const granted = await requestPermission();
    if (granted && this.#host.isConnected) {
      this.#needsPermission = false;
      // A listener from before the grant can stay silent.
      this.#stopWatching();
      this.#stopWatching = this.#watch();
      this.#greet();
    } else {
      this.dispose();
    }
  }

  #greet(): void {
    this.#greetingEnd = performance.now() + GREETING_TIME;
  }

  #carry({ offset }: Grab, event: PointerEvent): void {
    this.#trail.push(sample(event));
    const { angle } = this.#simulation.body;
    const held = { ...still(event.clientX + offset.x, event.clientY + offset.y), angle };
    // A step without gravity only pushes the felafel back inside the walls.
    this.#simulation.body = stepBody(held, this.#shape, this.#size, WEIGHTLESS);
  }

  #release(time: number): void {
    const { x: vx, y: vy } = throwVelocity(this.#trail, time);
    this.#simulation.body = { ...this.#simulation.body, vx, vy, spin: 0 };
    this.#grab = undefined;
    this.#canvas.style.cursor = 'grab';
  }

  #run(): void {
    if (this.#nextFrame) return;
    this.#lastFrame = performance.now();
    this.#nextFrame = requestAnimationFrame(this.#advance);
  }

  readonly #advance = (now: number): void => {
    if (!this.#host.isConnected) {
      this.dispose();
      return;
    }
    const seconds = (now - this.#lastFrame) / 1000;
    this.#lastFrame = now;
    if (!this.#grab) this.#simulation.advance(seconds, this.#size, this.#gravity);
    this.#render();
    this.#nextFrame = requestAnimationFrame(this.#advance);
  };

  #placeAtRest(): void {
    const { width, height } = this.#size;
    this.#simulation.body = still(width / 2, height - this.#radius);
    for (let i = 0; i < SETTLE_STEPS; i++) this.#simulation.advance(STEP, this.#size, DOWN);
    this.#simulation.body.x = width / 2;
    this.#render();
  }

  #render(): void {
    const { body } = this.#simulation;
    const left = body.x - this.#radius;
    const top = body.y - this.#radius;
    this.#canvas.style.transform = `translate(${String(left)}px, ${String(top)}px) rotate(${String(body.angle)}rad)`;

    const text = this.#tooltipText();
    if (text) this.#tooltip.show(text, body, this.#radius, this.#size);
    else this.#tooltip.hide();
  }

  #tooltipText(): string | undefined {
    if (this.#needsPermission || !this.#nextFrame) return 'tap me';
    return performance.now() < this.#greetingEnd ? GREETING : undefined;
  }
}

function sample({ timeStamp, clientX, clientY }: PointerEvent): Sample {
  return { time: timeStamp, x: clientX, y: clientY };
}

function still(x: number, y: number): Body {
  return { x, y, angle: 0, vx: 0, vy: 0, spin: 0 };
}

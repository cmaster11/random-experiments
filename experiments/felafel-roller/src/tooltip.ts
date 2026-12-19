import type { Point } from './outline';
import type { Size } from './physics';

/** In px, from the felafel and from the sides of the viewport. */
const GAP = 6;

export class Tooltip {
  readonly #root: ShadowRoot;
  readonly #element = createElement();
  #size: Size = { width: 0, height: 0 };

  constructor(root: ShadowRoot) {
    this.#root = root;
  }

  show(text: string, felafel: Point, radius: number, viewport: Size): void {
    const element = this.#element;
    if (!element.isConnected || element.textContent !== text) {
      element.textContent = text;
      this.#root.append(element);
      this.#size = { width: element.offsetWidth, height: element.offsetHeight };
    }
    const { x, y } = placeTooltip(felafel, radius, this.#size, viewport);
    element.style.transform = `translate(${String(x)}px, ${String(y)}px)`;
  }

  hide(): void {
    this.#element.remove();
  }
}

function createElement(): HTMLElement {
  const element = document.createElement('div');
  Object.assign(element.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    boxSizing: 'border-box',
    width: 'max-content',
    maxWidth: `calc(100% - ${String(2 * GAP)}px)`,
    padding: '3px 9px 4px',
    border: '2px solid #5b2c0e',
    borderRadius: '99px',
    background: '#fff3d6',
    color: '#5b2c0e',
    font: '700 12px/1 ui-rounded, system-ui, sans-serif',
    textAlign: 'center',
    // `all: initial` on the host does not reset it.
    direction: 'ltr',
    willChange: 'transform',
  });
  return element;
}

/** The top left corner of the tooltip: above the felafel, or below it when there is no space. */
export function placeTooltip(felafel: Point, radius: number, tooltip: Size, viewport: Size): Point {
  const farthest = viewport.width - tooltip.width - GAP;
  const above = felafel.y - radius - GAP - tooltip.height;
  return {
    x: Math.max(GAP, Math.min(farthest, felafel.x - tooltip.width / 2)),
    y: above >= 0 ? above : felafel.y + radius + GAP,
  };
}

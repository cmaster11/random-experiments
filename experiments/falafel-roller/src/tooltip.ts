import type { Point } from './outline';
import type { Size } from './physics';

/** In px, from the falafel and from the sides of the viewport. */
const GAP = 6;

export function createTooltip(): HTMLElement {
  const tooltip = document.createElement('div');
  tooltip.textContent = 'tap me';
  Object.assign(tooltip.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    padding: '3px 9px 4px',
    border: '2px solid #5b2c0e',
    borderRadius: '99px',
    background: '#fff3d6',
    color: '#5b2c0e',
    font: '700 12px/1 ui-rounded, system-ui, sans-serif',
    whiteSpace: 'nowrap',
    willChange: 'transform',
  });
  return tooltip;
}

/** The top left corner of the tooltip: above the falafel, or below it when there is no space. */
export function placeTooltip(falafel: Point, radius: number, tooltip: Size, viewport: Size): Point {
  const farthest = viewport.width - tooltip.width - GAP;
  const above = falafel.y - radius - GAP - tooltip.height;
  return {
    x: Math.max(GAP, Math.min(farthest, falafel.x - tooltip.width / 2)),
    y: above >= 0 ? above : falafel.y + radius + GAP,
  };
}

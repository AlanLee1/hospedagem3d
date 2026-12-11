/**
 * Bars stuck to the top or bottom of what scrolls must not hide keyboard focus (WCAG 2.2 AA 2.4.11,
 * S3-QA-D11, S3-QA-D18). Their height varies (breakpoint, tray, wrapping, fonts), so each bar publishes it on
 * the scroll container (<html> for window bars) and app.css turns it into `scroll-padding`. Ref callbacks:
 * pass them to the bar's element.
 */
function publishHeight(
  property: '--r3d-clear-top' | '--r3d-clear-bottom' | '--r3d-clear-foot',
  scroller: (bar: HTMLElement) => HTMLElement = () => document.documentElement,
) {
  return (node: HTMLElement | null) => {
    if (!node) return;
    const root = scroller(node).style;
    const apply = () => root.setProperty(property, `${node.offsetHeight}px`);
    apply();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
    observer?.observe(node, { box: 'border-box' });
    return () => {
      observer?.disconnect();
      root.removeProperty(property);
    };
  };
}

export const clearTop = publishHeight('--r3d-clear-top');
export const clearBottom = publishHeight('--r3d-clear-bottom');
/** Footer stuck inside a scrolling panel: the panel is its parent. */
export const clearFoot = publishHeight('--r3d-clear-foot', (bar) => bar.parentElement!);

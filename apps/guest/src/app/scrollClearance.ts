/**
 * Bars stuck to the top or bottom of the window must not hide keyboard focus (WCAG 2.2 AA 2.4.11,
 * S3-QA-D11). Their height varies (breakpoint, tray, wrapping, fonts), so each bar publishes it on <html>
 * and app.css turns it into `scroll-padding`. Ref callbacks: pass them to the bar's element.
 */
function publishHeight(property: '--r3d-clear-top' | '--r3d-clear-bottom') {
  return (node: HTMLElement | null) => {
    if (!node) return;
    const root = document.documentElement.style;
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

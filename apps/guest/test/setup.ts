import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '/');
  document.documentElement.removeAttribute('style');
});

// jsdom lacks these browser APIs used by the page.
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
})) as unknown as typeof window.matchMedia;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
// Brazilian browser by default (jsdom reports en-US); tests that need another language say so.
Object.defineProperty(navigator, 'languages', { value: ['pt-BR'], configurable: true });

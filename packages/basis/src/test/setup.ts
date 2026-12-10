import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

/** findBy* / waitFor wait up to 5 s: page tests share CPU with the whole suite, and the 1 s default made them flaky. */
configure({ asyncUtilTimeout: 5000 });

/** matchMedia that evaluates (min-width)/(max-width) against window.innerWidth, so antd breakpoints work in jsdom. */
function matches(query: string): boolean {
  const w = window.innerWidth;
  return query.split(' and ').every((part) => {
    const min = /min-width:\s*(\d+)px/.exec(part);
    const max = /max-width:\s*(\d+)px/.exec(part);
    if (min) return w >= Number(min[1]);
    if (max) return w <= Number(max[1]);
    return true;
  });
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  configurable: true,
  value: (query: string) => ({
    matches: matches(query),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

/** Sets the jsdom viewport width before rendering. */
export function setViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
}

/** jsdom has no ResizeObserver; antd Tabs, Grid and Typography ellipsis observe sizes. */
if (!('ResizeObserver' in window)) {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.defineProperty(window, 'ResizeObserver', { writable: true, configurable: true, value: ResizeObserverStub });
  Object.defineProperty(globalThis, 'ResizeObserver', { writable: true, configurable: true, value: ResizeObserverStub });
}

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setViewport } from '../test/setup';
import { deviceFromBreakpoints, useDevice } from './useDevice';

function Probe() {
  return <span data-testid="kind">{useDevice().kind}</span>;
}

describe('useDevice (R3)', () => {
  it.each([
    [390, 'mobile'],
    [900, 'tablet'],
    [1280, 'desktop'],
  ])('width %i → %s', (width, kind) => {
    setViewport(width);
    render(<Probe />);
    expect(screen.getByTestId('kind')).toHaveTextContent(kind);
  });

  it('maps breakpoints', () => {
    expect(deviceFromBreakpoints({}).kind).toBe('mobile');
    expect(deviceFromBreakpoints({ xs: true, sm: true, md: true }).kind).toBe('tablet');
    expect(deviceFromBreakpoints({ md: true, lg: true, xl: true }).kind).toBe('desktop');
  });
});

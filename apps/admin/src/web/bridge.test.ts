import { afterEach, describe, expect, it, vi } from 'vitest';
import { appFlag, closeWebView, detectInApp, phoneLink, reportPayment } from './bridge';

afterEach(() => {
  delete window.StaxiBridge;
});

describe('bridge', () => {
  it('R3: reads only ?app=driver|customer', () => {
    expect(appFlag('?app=driver')).toBe('driver');
    expect(appFlag('?app=customer')).toBe('customer');
    expect(appFlag('?app=admin')).toBeUndefined();
    expect(appFlag('')).toBeUndefined();
  });

  it('R3: in-app only when the query flag and window.StaxiBridge both exist', () => {
    expect(detectInApp('?app=driver').inApp).toBe(false);
    window.StaxiBridge = {};
    expect(detectInApp('?app=driver')).toEqual({ inApp: true, app: 'driver' });
    expect(detectInApp('').inApp).toBe(false);
  });

  it('bridge calls are feature-detected; web fallbacks otherwise', () => {
    expect(closeWebView()).toBe(false);
    const close = vi.fn();
    const openPhone = vi.fn();
    const paymentResult = vi.fn();
    window.StaxiBridge = { close, openPhone, paymentResult };
    expect(closeWebView()).toBe(true);
    expect(close).toHaveBeenCalledOnce();

    const link = phoneLink('0912000666', true);
    expect(link.href).toBe('tel:0912000666');
    const e = { preventDefault: vi.fn() } as unknown as Parameters<typeof link.onClick>[0];
    link.onClick(e);
    expect(openPhone).toHaveBeenCalledWith('0912000666');
    expect(e.preventDefault).toHaveBeenCalled();

    const web = phoneLink('0912000666', false);
    const e2 = { preventDefault: vi.fn() } as unknown as Parameters<typeof web.onClick>[0];
    web.onClick(e2);
    expect(e2.preventDefault).not.toHaveBeenCalled();

    reportPayment({ invoiceId: 'inv-h9', status: 'paid' }, false);
    expect(paymentResult).not.toHaveBeenCalled();
    reportPayment({ invoiceId: 'inv-h9', status: 'paid' }, true);
    expect(paymentResult).toHaveBeenCalledWith({ invoiceId: 'inv-h9', status: 'paid' });
  });
});

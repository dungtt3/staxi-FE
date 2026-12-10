import { describe, expect, it } from 'vitest';
import { NAV, parentKeyOf, selectedKeyOf } from './nav';

describe('nav', () => {
  it('keeps "Chuyến hàng" selected on a shipment detail page', () => {
    expect(selectedKeyOf('/shipments/s12')).toBe('/shipments');
    expect(selectedKeyOf('/shipments')).toBe('/shipments');
    expect(selectedKeyOf('/catalog/drivers')).toBe('/catalog/drivers');
  });
  it('opens "Danh mục" for catalog pages', () => {
    expect(parentKeyOf('/catalog/customers')).toEqual(['catalog']);
    expect(parentKeyOf('/dashboard')).toEqual([]);
  });
  it('R10: an invoice detail opens "Kế toán" and selects "Hoá đơn"', () => {
    expect(parentKeyOf('/accounting/invoices/inv-h9')).toEqual(['accounting']);
    expect(selectedKeyOf('/accounting/invoices/inv-h9')).toBe('/accounting/invoices');
    expect(parentKeyOf('/accounting/receivables')).toEqual(['accounting']);
    expect(selectedKeyOf('/accounting/receivables')).toBe('/accounting/receivables');
  });
  it('"Ví" is enabled and selects itself', () => {
    expect(NAV.find((i) => i?.key === '/wallet')).not.toHaveProperty('disabled');
    expect(selectedKeyOf('/wallet')).toBe('/wallet');
    expect(parentKeyOf('/wallet')).toEqual([]);
  });
  it('"Báo cáo" and "Cấu hình" are enabled and select themselves', () => {
    for (const key of ['/reports', '/settings']) {
      expect(NAV.find((i) => i?.key === key)).not.toHaveProperty('disabled');
      expect(selectedKeyOf(key)).toBe(key);
      expect(parentKeyOf(key)).toEqual([]);
    }
  });
});

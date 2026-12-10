import { describe, expect, it } from 'vitest';
import { parentKeyOf, selectedKeyOf } from './nav';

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
});

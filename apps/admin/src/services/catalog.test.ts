import { describe, expect, it, vi } from 'vitest';

vi.mock('./common', async (importOriginal) => ({ ...(await importOriginal<typeof import('./common')>()), wait: () => Promise.resolve() }));

const { saveDriver } = await import('./drivers');
const { saveCustomer } = await import('./customers');

describe('catalog services', () => {
  it('R6: a driver phone already used by another driver is rejected with 409', async () => {
    await expect(
      saveDriver({ tenantId: 'hn', name: 'Người mới', phone: '0912000111', licenseNo: '010999999999', licenseClass: 'C', licenseExpiry: '2030-01-01', status: 'available' }),
    ).rejects.toMatchObject({ code: 409 });
  });

  it('R6: a tax code already used in the tenant is rejected with 409', async () => {
    await expect(
      saveCustomer({ tenantId: 'hn', name: 'Công ty trùng', taxCode: '0101234567', contact: 'A', phone: '0900000000', address: 'Hà Nội', active: true }),
    ).rejects.toMatchObject({ code: 409 });
  });
});

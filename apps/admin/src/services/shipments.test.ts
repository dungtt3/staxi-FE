import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./common', async (importOriginal) => ({ ...(await importOriginal<typeof import('./common')>()), wait: () => Promise.resolve() }));

const { assignVehicle, cancelShipment, dashboardStats, getDeliveryTask, getShipment, listShipments, markDelivered, resetShipments, trackShipment } = await import('./shipments');

describe('shipments service', () => {
  beforeAll(() => vi.useRealTimers());

  it('R2: filters by status and code prefix together', async () => {
    const rows = await listShipments({ tenantId: 'hn', status: 'inTransit', search: 'SHP-2026-0003' });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((s) => s.status === 'inTransit' && s.code.startsWith('SHP-2026-0003') && s.tenantId === 'hn')).toBe(true);
    expect(await listShipments({ tenantId: 'hn', status: 'inTransit', search: 'không có' })).toEqual([]);
  });

  it('R2: filters by planned date range (inclusive)', async () => {
    const rows = await listShipments({ tenantId: 'hn', from: '2026-12-08', to: '2026-12-08' });
    expect(rows.map((s) => s.code).sort()).toEqual(['SHP-2026-000312', 'SHP-2026-000313']);
  });

  it('search "loi" fails with 503', async () => {
    await expect(listShipments({ tenantId: 'hn', search: 'loi' })).rejects.toMatchObject({ code: 503 });
  });

  it('R3: another tenant or an unknown id is not found', async () => {
    expect(await getShipment('hn', 's12')).toMatchObject({ code: 'SHP-2026-000318' });
    expect(await getShipment('hcm', 's12')).toBeUndefined();
    expect(await getShipment('hn', 'nope')).toBeUndefined();
  });

  it('R4: assigns an active vehicle of the tenant to a pending shipment', async () => {
    await expect(assignVehicle('s14', 'v6')).rejects.toMatchObject({ code: 422 }); // maintenance
    await expect(assignVehicle('s14', 'v9')).rejects.toMatchObject({ code: 422 }); // other tenant
    const s = await assignVehicle('s14', 'v4');
    expect(s).toMatchObject({ status: 'assigned', plate: '29H-246.80', driverName: 'Phạm Minh Đức' });
    expect(s.events.at(-1)).toMatchObject({ status: 'assigned', title: 'Gán xe 29H-246.80' });
    await expect(assignVehicle('s14', 'v4')).rejects.toMatchObject({ code: 409 });
  });

  it('R5: cancels with the reason on the timeline; delivered/cancelled cannot be cancelled', async () => {
    const s = await cancelShipment('s15', 'Khác', 'Khách đổi ngày');
    expect(s.status).toBe('cancelled');
    expect(s.events.at(-1)).toMatchObject({ status: 'cancelled', description: 'Khác · Khách đổi ngày' });
    await expect(cancelShipment('s15', 'Khách huỷ đơn')).rejects.toMatchObject({ code: 409 });
    await expect(cancelShipment('s1', 'Khách huỷ đơn')).rejects.toMatchObject({ code: 409 });
  });

  it('R1: dashboard counts come from the tenant data', async () => {
    const hn = await dashboardStats('hn');
    const hcm = await dashboardStats('hcm');
    expect(hn.vehicles).toBe(8);
    expect(hcm.vehicles).toBe(2);
    expect(hn.last7Days).toHaveLength(7);
    expect(hn.last7Days.reduce((n, d) => n + d.count, 0)).toBeGreaterThan(hcm.last7Days.reduce((n, d) => n + d.count, 0));
    expect(hn.incidents).toBe(1);
    expect(hn.onTimeRate).not.toBeNull();
    expect(hn.recent).toHaveLength(5);
  });
});

describe('public WebView lookups', () => {
  beforeEach(() => resetShipments());

  it('R4: tracking by code shows only this shipment, driver first name and plate while assigned', async () => {
    const t = await trackShipment('SHP-2026-000318');
    expect(t).toMatchObject({ status: 'inTransit', plate: '29H-975.31', driverFirstName: 'Giang', driverPhone: '0912000666', carrier: 'Chi nhánh Hà Nội' });
    const text = JSON.stringify(t);
    expect(text).not.toContain('Vũ Thị Giang');
    expect(text).not.toContain('Hà Thành'); // customer name
    expect(await trackShipment('SHP-2026-000320')).toMatchObject({ status: 'pending', plate: undefined, driverFirstName: undefined, driverPhone: undefined });
    expect(await trackShipment('SHP-0000-000000')).toBeUndefined();
  });

  it('R4: a delivered shipment exposes no plate or driver, not even in the timeline', async () => {
    const t = (await trackShipment('SHP-2026-000307'))!;
    expect(t).toMatchObject({ status: 'delivered', plate: undefined, driverFirstName: undefined, driverPhone: undefined });
    expect(t.events.map((e) => e.title)).toContain('Đã gán xe');
    const text = JSON.stringify(t);
    for (const secret of ['29H-123.45', 'Nguyễn Văn An', 'Gán xe']) expect(text).not.toContain(secret);
  });

  it('R5: markDelivered needs a receiver and 1–3 photos; records POD and the timeline', async () => {
    await expect(markDelivered('s12', { receiverName: ' ', photos: ['a'] })).rejects.toMatchObject({ code: 422 });
    await expect(markDelivered('s12', { receiverName: 'Lan', photos: [] })).rejects.toMatchObject({ code: 422 });
    await expect(markDelivered('s12', { receiverName: 'Lan', photos: ['a', 'b', 'c', 'd'] })).rejects.toMatchObject({ code: 422 });
    await expect(markDelivered('s12', { receiverName: 'loi', photos: ['a'] })).rejects.toMatchObject({ code: 503 });
    const done = await markDelivered('s12', { receiverName: ' Lan ', photos: ['a'], note: 'Bảo vệ ký' });
    expect(done.status).toBe('delivered');
    const s = (await getShipment('hn', 's12'))!;
    expect(s.pod).toEqual({ receiverName: 'Lan', photos: ['a'], note: 'Bảo vệ ký' });
    expect(s.events.at(-1)).toMatchObject({ status: 'delivered', title: 'Giao hàng thành công' });
    await expect(markDelivered('s12', { receiverName: 'Lan', photos: ['a'] })).rejects.toMatchObject({ code: 409 });
    expect(await getDeliveryTask('nope')).toBeUndefined();
  });
});

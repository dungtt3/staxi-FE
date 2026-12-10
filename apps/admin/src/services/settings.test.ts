import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./common', async (importOriginal) => ({ ...(await importOriginal<typeof import('./common')>()), wait: () => Promise.resolve() }));

const { getSettings, listSettingsHistory, resetSettings, saveSettings, settingsErrors } = await import('./settings');

beforeEach(() => resetSettings());

describe('settings service', () => {
  it('R5: saving logs one entry per changed field (old → new, who, when) and stores the values', async () => {
    const before = await getSettings('hn');
    const changes = await saveSettings('hn', 'operations', { ...before.operations, speedLimitKmh: 70, autoAssign: true });
    expect(changes.map((c) => [c.label, c.from, c.to])).toEqual([
      ['Ngưỡng cảnh báo tốc độ', '80 km/h', '70 km/h'],
      ['Tự động gán xe', 'Tắt', 'Bật'],
    ]);
    expect(changes.every((c) => c.actor === 'Nguyễn Thị Vân' && c.at.startsWith('2026-12-10T') && c.tenantId === 'hn' && c.group === 'operations')).toBe(true);
    expect((await getSettings('hn')).operations).toMatchObject({ speedLimitKmh: 70, autoAssign: true });
    const history = await listSettingsHistory('hn');
    expect(history.slice(0, 2).map((h) => h.id)).toEqual(changes.map((c) => c.id));
    expect(history.every((h) => h.tenantId === 'hn')).toBe(true);
  });

  it('R5: saving unchanged values logs nothing; text is stored trimmed', async () => {
    const before = await getSettings('hn');
    expect(await saveSettings('hn', 'branch', before.branch)).toEqual([]);
    const changes = await saveSettings('hn', 'branch', { ...before.branch, name: '  Chi nhánh Hà Nội 2 ' });
    expect(changes.map((c) => c.to)).toEqual(['Chi nhánh Hà Nội 2']);
    expect((await getSettings('hn')).branch.name).toBe('Chi nhánh Hà Nội 2');
  });

  it('R7: range, VAT set, due days and email rules', async () => {
    expect(settingsErrors('operations', { speedLimitKmh: 29 }).speedLimitKmh).toBe('Ngưỡng tốc độ từ 30 đến 150 km/h');
    expect(settingsErrors('operations', { speedLimitKmh: 151 }).speedLimitKmh).toBeDefined();
    expect(settingsErrors('operations', { speedLimitKmh: 150 })).toEqual({});
    expect(settingsErrors('accounting', { vatRate: 7, dueDays: 121, invoiceSeries: '1C26TAA' })).toEqual({ vatRate: 'Thuế suất chỉ nhận 0, 5, 8, 10%', dueDays: 'Hạn thanh toán từ 0 đến 120 ngày' });
    expect(settingsErrors('accounting', { vatRate: 0, dueDays: 0, invoiceSeries: '1C26TAA' })).toEqual({});
    expect(settingsErrors('notifications', { email: 'abc@' }).email).toBe('Email không hợp lệ');
    const before = await getSettings('hn');
    await expect(saveSettings('hn', 'accounting', { ...before.accounting, vatRate: 7 })).rejects.toMatchObject({ code: 422 });
    expect((await getSettings('hn')).accounting.vatRate).toBe(8);
  });
});

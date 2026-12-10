import { describe, expect, it, vi } from 'vitest';

vi.mock('./common', async (importOriginal) => ({ ...(await importOriginal<typeof import('./common')>()), wait: () => Promise.resolve() }));

const { addMonths, defaultReportPeriod, monthSpan, operationsReport, reportCsv, reportFileName, reportQueryErrors } = await import('./reports');

describe('reports service', () => {
  it('R1: default period is the last three months up to the current month', () => {
    expect(defaultReportPeriod()).toEqual({ from: '2026-10', to: '2026-12' });
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-11', 2)).toBe('2027-01');
    expect(monthSpan('2026-10', '2026-12')).toBe(3);
  });

  it('R1: KPIs for hn — shipments not cancelled, delivered, on-time rate, issued revenue', async () => {
    const r = await operationsReport({ tenantIds: ['hn'], from: '2026-10', to: '2026-12' });
    expect(r.rows).toHaveLength(1);
    expect(r.totals).toMatchObject({ shipments: 14, delivered: 7, onTime: 5, revenue: 223_966_000, vehicles: 8 });
    expect(r.totals.onTimeRate).toBeCloseTo(71.43, 2);
    expect(r.trend.map((m) => m.month)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(r.trend.reduce((s, m) => s + m.revenue, 0)).toBe(r.totals.revenue);
    expect(r.trend.reduce((s, m) => s + m.shipments, 0)).toBe(r.totals.shipments);
  });

  it('R2: one row per branch; totals and trend sum both branches', async () => {
    const hn = await operationsReport({ tenantIds: ['hn'], from: '2026-10', to: '2026-12' });
    const hcm = await operationsReport({ tenantIds: ['hcm'], from: '2026-10', to: '2026-12' });
    const both = await operationsReport({ tenantIds: ['hn', 'hcm'], from: '2026-10', to: '2026-12' });
    expect(both.rows.map((r) => r.tenantId)).toEqual(['hn', 'hcm']);
    for (const k of ['vehicles', 'shipments', 'delivered', 'onTime', 'revenue'] as const) {
      expect(both.totals[k]).toBe(both.rows.reduce((s, r) => s + r[k], 0));
    }
    expect(both.totals.onTimeRate).toBe(75);
    both.trend.forEach((m, i) => expect(m.revenue).toBe(hn.trend[i].revenue + hcm.trend[i].revenue));
  });

  it('R2/R3: invalid queries are rejected without computing', async () => {
    expect(reportQueryErrors({ tenantIds: [], from: '2026-10', to: '2026-12' })).toEqual({ tenantIds: 'Chọn ít nhất một chi nhánh' });
    expect(reportQueryErrors({ tenantIds: ['hn'], from: '2026-12', to: '2026-10' }).period).toMatch(/trước hoặc bằng/);
    expect(reportQueryErrors({ tenantIds: ['hn'], from: '2025-12', to: '2026-12' }).period).toBe('Khoảng thời gian tối đa 12 tháng');
    expect(reportQueryErrors({ tenantIds: ['hn'], from: '2026-01', to: '2026-12' })).toEqual({});
    await expect(operationsReport({ tenantIds: [], from: '2026-10', to: '2026-12' })).rejects.toMatchObject({ code: 422 });
  });

  it('R4: CSV has a header, one row per branch and the totals row', async () => {
    const r = await operationsReport({ tenantIds: ['hn', 'hcm'], from: '2026-10', to: '2026-12' });
    expect(reportCsv(r).split('\r\n')).toEqual([
      'Chi nhánh,Số xe,Chuyến,Đã giao,Đúng hạn,Tỷ lệ đúng hạn (%),Doanh thu (₫)',
      'Chi nhánh Hà Nội,8,14,7,5,"71,4",223.966.000',
      'Chi nhánh TP.HCM,2,3,1,1,"100,0",46.036.000',
      'Tổng cộng,10,17,8,6,"75,0",270.002.000',
    ]);
    expect(reportFileName(r)).toBe('bao-cao-2026-10-2026-12.csv');
  });
});

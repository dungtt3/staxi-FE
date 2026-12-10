import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./common', async (importOriginal) => ({ ...(await importOriginal<typeof import('./common')>()), wait: () => Promise.resolve() }));

const { getTransaction, getWallet, listTransactions, MOCK_OTP, OTP_ERROR_CODE, requestWithdrawal, resetWallet, settlePending, statementCsv, withdrawError, withdrawFee, withdrawQuote } = await import('./wallet');

beforeEach(() => resetWallet());

describe('wallet service', () => {
  it('R1: available = settled − on hold; credit line separate', async () => {
    const w = await getWallet('hn');
    expect(w.settled).toBe(74_898_300);
    expect(w.onHold).toBe(3_000_000);
    expect(w.available).toBe(71_898_300);
    expect(w.creditLine).toBe(30_000_000);
    expect(w.pending).toEqual([]);
  });

  it('R2: each row\'s balance = previous + signed amount; failed and processing rows change nothing', async () => {
    const rows = (await listTransactions({ tenantId: 'hn' })).reverse();
    let prev = 12_500_000;
    for (const r of rows) {
      expect(r.balanceAfter).toBe(prev + (r.status === 'success' ? r.amount : 0));
      prev = r.balanceAfter;
    }
    const failed = rows.find((r) => r.status === 'failed')!;
    expect(failed.balanceAfter).toBe(rows[rows.indexOf(failed) - 1].balanceAfter);
    expect(prev).toBe((await getWallet('hn')).settled);
  });

  it('R3: amount limits and fee', () => {
    expect(withdrawError(null, 1_000_000)).toBe('Nhập số tiền');
    expect(withdrawError(0, 1_000_000)).toBe('Số tiền phải lớn hơn 0');
    expect(withdrawError(-5, 1_000_000)).toBe('Số tiền phải lớn hơn 0');
    expect(withdrawError(99_999, 1_000_000)).toMatch(/tối thiểu 100\.000 ₫/);
    expect(withdrawError(1_000_001, 1_000_000)).toMatch(/số dư khả dụng 1\.000\.000 ₫/);
    expect(withdrawError(100_000, 1_000_000)).toBeUndefined();
    expect(withdrawFee(100_000)).toBe(5_500);
    expect(withdrawFee(10_000_000)).toBe(5_500);
    expect(withdrawFee(20_000_000)).toBe(10_000);
    expect(withdrawFee(30_000_000)).toBe(15_000);
    const q = withdrawQuote('hn', 30_000_000, '2026-12-10T14:59:00+07:00');
    expect(q).toMatchObject({ fee: 15_000, net: 29_985_000, eta: 'Trong ngày làm việc' });
    expect(q.destination.bank).toBe('Techcombank');
    expect(withdrawQuote('hn', 30_000_000, '2026-12-10T15:00:00+07:00').eta).toBe('Ngày làm việc tiếp theo');
  });

  it('R4: a wrong OTP changes nothing', async () => {
    const before = await getWallet('hn');
    const count = (await listTransactions({ tenantId: 'hn' })).length;
    await expect(requestWithdrawal('hn', 5_000_000, '000000')).rejects.toMatchObject({ code: OTP_ERROR_CODE });
    expect(await getWallet('hn')).toEqual(before);
    expect(await listTransactions({ tenantId: 'hn' })).toHaveLength(count);
  });

  it('R4: an amount over the available balance is refused', async () => {
    await expect(requestWithdrawal('hn', 80_000_000, MOCK_OTP)).rejects.toMatchObject({ code: 422 });
  });

  it('R4: a withdrawal is held while processing (settled unchanged) and settles later', async () => {
    const before = await getWallet('hn');
    const t = await requestWithdrawal('hn', 5_000_000, MOCK_OTP);
    expect(t).toMatchObject({ status: 'processing', amount: -5_000_000, fee: 5_500, type: 'charge' });
    const held = await getWallet('hn');
    expect(held.settled).toBe(before.settled);
    expect(held.onHold).toBe(before.onHold + 5_000_000);
    expect(held.available).toBe(before.available - 5_000_000);
    expect(held.pending.map((p) => p.code)).toEqual([t.code]);
    const row = (await listTransactions({ tenantId: 'hn', search: t.code }))[0];
    expect(row.status).toBe('processing');

    expect(settlePending('hn')).toBe(1);
    const settled = await getWallet('hn');
    expect(settled.settled).toBe(before.settled - 5_000_000);
    expect(settled.onHold).toBe(before.onHold);
    expect(settled.available).toBe(held.available);
    expect(settled.pending).toEqual([]);
    expect((await listTransactions({ tenantId: 'hn', search: t.code }))[0].status).toBe('success');
  });

  it('R4: a failed withdrawal releases the hold and leaves the settled balance', async () => {
    const before = await getWallet('hn');
    const t = await requestWithdrawal('hn', 5_000_000, MOCK_OTP);
    expect(settlePending('hn', 'failed')).toBe(1);
    expect(await getWallet('hn')).toMatchObject({ settled: before.settled, onHold: before.onHold, available: before.available, pending: [] });
    expect((await getTransaction('hn', t.code))?.status).toBe('failed');
  });

  it('R2: a withdrawal early in the day is never dated before the latest transaction', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-10T00:30:00Z')); // 07:30 tenant time, before GD-88231 at 08:41:16
      const t = await requestWithdrawal('hn', 1_000_000, MOCK_OTP);
      expect(t.at).toBe('2026-12-10T08:42:16+07:00');
      const rows = await listTransactions({ tenantId: 'hn' });
      expect(rows[0].code).toBe(t.code);
      expect(rows[0].balanceAfter).toBe(rows[1].balanceAfter);
    } finally {
      vi.useRealTimers();
    }
  });

  it('R4: the mock bank settles a withdrawal after a delay', async () => {
    vi.useFakeTimers();
    try {
      await requestWithdrawal('hn', 1_000_000, MOCK_OTP);
      expect((await getWallet('hn')).pending).toHaveLength(1);
      vi.advanceTimersByTime(8_000);
      expect((await getWallet('hn')).pending).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('R6: filters by type and month; search; "loi" fails', async () => {
    const refunds = await listTransactions({ tenantId: 'hn', type: 'refund', month: '2026-11' });
    expect(refunds.map((r) => r.code)).toEqual(['GD-88128', 'GD-88047']);
    expect(await listTransactions({ tenantId: 'hn', type: 'topup', month: '2026-09' })).toEqual([]);
    expect((await listTransactions({ tenantId: 'hn', search: 'gd-88231' })).map((r) => r.code)).toEqual(['GD-88231']);
    expect((await listTransactions({ tenantId: 'hn', search: 'sms' })).length).toBe(3);
    await expect(listTransactions({ tenantId: 'hn', search: 'loi' })).rejects.toMatchObject({ code: 503 });
  });

  it('R7: the statement has a header and the filtered rows with vi-VN amounts', async () => {
    const rows = await listTransactions({ tenantId: 'hn', type: 'refund', month: '2026-11' });
    const lines = statementCsv(rows).split('\r\n');
    expect(lines[0]).toBe('Thời gian,Mã GD,Loại,Nội dung,Số tiền (₫),Số dư sau (₫),Trạng thái');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe('22/11/2026 09:10,GD-88128,Hoàn,Hoàn ký quỹ bảo hiểm chuyến SHP-2026-000287,2.500.000,64.694.000,Thành công');
    const charge = statementCsv((await listTransactions({ tenantId: 'hn', search: 'GD-88204' })));
    expect(charge.split('\r\n')[1]).toContain(',−230.000,');
  });

  it('R8: each tenant has its own wallet and history', async () => {
    const hcm = await getWallet('hcm');
    expect(hcm.settled).toBe(8_200_000 + 30_000_000 - 2_160_000 * 3 + 195_000 - 195_000);
    expect(hcm.onHold).toBe(0);
    expect((await listTransactions({ tenantId: 'hcm' })).every((r) => r.tenantId === 'hcm')).toBe(true);
    expect((await getWallet('hp')).onHold).toBe(1_500_000);
  });
});

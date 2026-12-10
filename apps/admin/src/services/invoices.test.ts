import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelInvoice, canCancel, getInvoice, getPublicInvoice, listInvoices, ONLINE_PAYER, payInvoiceOnline, receivablesLedger, reconcile, recordPayment, resetInvoices } from './invoices';

vi.mock('./common', async (importOriginal) => ({ ...(await importOriginal<typeof import('./common')>()), wait: () => Promise.resolve() }));

beforeEach(() => resetInvoices());

describe('receivables ledger', () => {
  it('R1: Cuối kỳ = Đầu kỳ + Nợ − Có per customer; totals are column sums', async () => {
    const l = await receivablesLedger('hn', '2026-12');
    expect(l.rows.length).toBe(5);
    for (const r of l.rows) expect(r.closing).toBe(r.opening + r.debit - r.credit);
    for (const k of ['opening', 'debit', 'credit', 'closing', 'overdue'] as const) expect(l.totals[k]).toBe(l.rows.reduce((s, r) => s + r[k], 0));
    const c1 = l.rows.find((r) => r.customerId === 'c1')!;
    expect(c1).toMatchObject({ opening: 44_820_000, debit: 27_324_000, credit: 44_820_000, closing: 27_324_000, overdue: 0 });
    expect(l.totals.closing).toBe(27_324_000 + 25_230_000 + 48_232_000 - 2_000_000 + 20_240_000);
  });

  it('R1: the next month opens with the previous closing balance', async () => {
    const nov = await receivablesLedger('hn', '2026-11');
    const dec = await receivablesLedger('hn', '2026-12');
    for (const r of dec.rows) expect(r.opening).toBe(nov.rows.find((x) => x.customerId === r.customerId)?.closing ?? 0);
  });

  it('R2: a credit balance is a negative closing with zero movements', async () => {
    const c4 = (await receivablesLedger('hn', '2026-12')).rows.find((r) => r.customerId === 'c4')!;
    expect(c4).toMatchObject({ opening: -2_000_000, debit: 0, credit: 0, closing: -2_000_000 });
  });

  it('R3: ageing buckets sum to the overdue total; not-yet-due amounts are excluded', async () => {
    const l = await receivablesLedger('hn', '2026-12');
    expect(l.asOf).toBe('2026-12-10');
    expect(l.ageing.map((b) => b.amount)).toEqual([27_648_000, 14_750_000, 10_000_000, 20_240_000]);
    expect(l.ageing.reduce((s, b) => s + b.amount, 0)).toBe(l.totals.overdue);
    expect(l.overdueCustomers).toBe(3);
    // c1's open invoice is due in January: owed, but not overdue.
    expect(l.rows.find((r) => r.customerId === 'c1')).toMatchObject({ closing: 27_324_000, overdue: 0, nextDue: '2027-01-07' });
  });

  it('R3: an invoice due today is not overdue', async () => {
    const l = await receivablesLedger('hcm', '2026-12');
    expect(l.rows.find((r) => r.customerId === 'c6')?.overdue).toBe(0);
    expect(l.ageing.reduce((s, b) => s + b.amount, 0)).toBe(l.totals.overdue);
  });

  it('R3: a month without data has no rows', async () => {
    expect((await receivablesLedger('hp', '2026-09')).rows).toEqual([]);
    expect((await receivablesLedger('hn', '2026-07')).rows).toEqual([]);
  });

  it('R4: reconcile marks the period once and adds an audit entry', async () => {
    expect((await receivablesLedger('hn', '2026-12')).reconciled).toBeUndefined();
    const l = await reconcile('hn', '2026-12');
    expect(l.reconciled?.action).toBe('Đối soát công nợ kỳ 12/2026');
    expect(l.audit[0].action).toBe('Đối soát công nợ kỳ 12/2026');
    await expect(reconcile('hn', '2026-12')).rejects.toMatchObject({ code: 409 });
    expect((await receivablesLedger('hn', '2026-11')).reconciled).toBeDefined();
  });

  it('R5: search filters the rows and totals; "loi" fails', async () => {
    const l = await receivablesLedger('hn', '2026-12', 'minh phát');
    expect(l.rows.map((r) => r.customerId)).toEqual(['c2']);
    expect(l.totals.closing).toBe(25_230_000);
    await expect(receivablesLedger('hn', '2026-12', 'loi')).rejects.toMatchObject({ code: 503 });
  });
});

describe('invoices', () => {
  it('R5: filters by status, month and number/customer/tax code', async () => {
    expect((await listInvoices({ tenantId: 'hn', status: 'overdue' })).map((i) => i.id).sort()).toEqual(['inv-h1', 'inv-h2', 'inv-h4', 'inv-h7']);
    expect((await listInvoices({ tenantId: 'hn', month: '2026-12' })).length).toBe(5);
    expect((await listInvoices({ tenantId: 'hn', search: '0001221' })).map((i) => i.id)).toEqual(['inv-h9']);
    expect((await listInvoices({ tenantId: 'hn', search: '0102345678' })).every((i) => i.customerId === 'c2')).toBe(true);
    expect(await listInvoices({ tenantId: 'hn', search: 'khong-co' })).toEqual([]);
    await expect(listInvoices({ tenantId: 'hn', search: 'loi' })).rejects.toMatchObject({ code: 503 });
  });

  it('R6: another tenant’s invoice is not found', async () => {
    expect(await getInvoice('hcm', 'inv-h9')).toBeUndefined();
    expect(await getInvoice('hn', 'khong-co')).toBeUndefined();
    expect((await getInvoice('hn', 'inv-h9'))?.total).toBe(27_324_000);
  });

  it('R7: rejects amounts ≤ 0 or above the amount due', async () => {
    await expect(recordPayment('inv-h9', { amount: 0, method: 'Chuyển khoản' })).rejects.toMatchObject({ code: 422 });
    await expect(recordPayment('inv-h9', { amount: 27_324_001, method: 'Chuyển khoản' })).rejects.toMatchObject({ code: 422 });
    await expect(recordPayment('inv-h3', { amount: 1, method: 'Chuyển khoản' })).rejects.toMatchObject({ code: 409 });
  });

  it('R7: a partial payment → partial, the rest → paid; history and ledger follow', async () => {
    const partial = await recordPayment('inv-h9', { amount: 10_000_000, method: 'Chuyển khoản', reference: 'UNC 1210-001' });
    expect(partial).toMatchObject({ status: 'partial', paid: 10_000_000, due: 17_324_000 });
    expect(partial.events.at(-1)?.action).toBe('Ghi nhận thanh toán 10.000.000 ₫');
    const paid = await recordPayment('inv-h9', { amount: 17_324_000, method: 'Tiền mặt' });
    expect(paid).toMatchObject({ status: 'paid', due: 0 });
    const l = await receivablesLedger('hn', '2026-12');
    expect(l.rows.find((r) => r.customerId === 'c1')).toMatchObject({ credit: 44_820_000 + 27_324_000, closing: 0 });
    expect(l.audit.filter((e) => e.invoiceId === 'inv-h9').length).toBe(2);
  });

  it('R7: paying an overdue invoice in full clears its overdue status', async () => {
    const paid = await recordPayment('inv-h7', { amount: 27_648_000, method: 'Chuyển khoản' });
    expect(paid.status).toBe('paid');
  });

  it('R8: only drafts and unpaid invoices without payments can be cancelled', async () => {
    const all = await listInvoices({ tenantId: 'hn' });
    expect(all.filter(canCancel).map((i) => i.id).sort()).toEqual(['inv-h11', 'inv-h12', 'inv-h9']);
    await expect(cancelInvoice('inv-h4', 'Khác')).rejects.toMatchObject({ code: 409 });
    const v = await cancelInvoice('inv-h11', 'Sai thông tin người mua', 'MST sai');
    expect(v).toMatchObject({ status: 'void', due: 0, voidReason: 'Sai thông tin người mua · MST sai' });
    expect(v.events.at(-1)?.action).toBe('Huỷ hoá đơn');
    await expect(cancelInvoice('inv-h11', 'Khác')).rejects.toMatchObject({ code: 409 });
    const c3 = (await receivablesLedger('hn', '2026-12')).rows.find((r) => r.customerId === 'c3')!;
    expect(c3.debit).toBe(0);
  });

  it('R8: an invoice issued in a reconciled period cannot be cancelled', async () => {
    const h7 = (await getInvoice('hn', 'inv-h7'))!;
    expect(h7).toMatchObject({ storedStatus: 'unpaid', periodReconciled: true });
    expect(canCancel(h7)).toBe(false);
    await expect(cancelInvoice('inv-h7', 'Khác')).rejects.toMatchObject({ code: 409, message: 'Kỳ 11/2026 đã đối soát, không huỷ được hoá đơn 0001217 · 1C26TAA' });
    const nov = (await receivablesLedger('hn', '2026-11')).rows.find((r) => r.customerId === 'c3')!;
    expect(nov.debit).toBe(27_648_000);
    // Reconciling December locks December's unpaid invoices too.
    await reconcile('hn', '2026-12');
    expect(canCancel((await getInvoice('hn', 'inv-h9'))!)).toBe(false);
  });

  it('R5: KPI totals ignore the ledger search', async () => {
    const all = await receivablesLedger('hn', '2026-12');
    const one = await receivablesLedger('hn', '2026-12', 'minh phát');
    expect(one.kpis).toEqual(all.kpis);
    expect(one.kpis).toMatchObject({ customers: 5, overdue: all.totals.overdue });
    expect(one.totals.closing).toBe(25_230_000);
  });
});

describe('public payment', () => {
  it('R7: finds an issued invoice across tenants; drafts and unknown ids are not found', async () => {
    expect(await getPublicInvoice('inv-m2')).toMatchObject({ number: '0000418', status: 'unpaid' });
    expect(await getPublicInvoice('inv-h12')).toBeUndefined();
    expect(await getPublicInvoice('nope')).toBeUndefined();
  });

  it('R7: the public invoice carries only what the page shows (no audit, payments or internal flags)', async () => {
    const p = (await getPublicInvoice('inv-h13'))!;
    expect(Object.keys(p).sort()).toEqual(['customerName', 'date', 'due', 'dueDate', 'id', 'number', 'paid', 'sellerName', 'series', 'status', 'total']);
    for (const key of ['events', 'payments', 'voidReason', 'periodReconciled', 'storedStatus', 'seller', 'tenantId', 'customerTaxCode', 'lines']) expect(p).not.toHaveProperty(key);
  });

  it('R7: online payment records the full amount due as the customer; paid or void invoices refuse', async () => {
    const before = (await getPublicInvoice('inv-h9'))!;
    const after = await payInvoiceOnline('inv-h9', 'GW-1');
    expect(after).toMatchObject({ status: 'paid', due: 0, paid: before.due });
    const full = (await getInvoice('hn', 'inv-h9'))!;
    expect(full.payments.at(-1)?.reference).toBe('Cổng thanh toán GW-1');
    expect(full.events.at(-1)?.actor).toBe(ONLINE_PAYER);
    await expect(payInvoiceOnline('inv-h9', 'GW-2')).rejects.toMatchObject({ code: 409 });
    await expect(payInvoiceOnline('inv-h13', 'GW-3')).rejects.toMatchObject({ code: 409 });
  });

  it('R7: the amount due is read when the payment is recorded (a payment landing meanwhile is accounted for)', async () => {
    const before = (await getPublicInvoice('inv-h9'))!;
    const partial = recordPayment('inv-h9', { amount: 1_000_000, method: 'Tiền mặt' });
    const online = payInvoiceOnline('inv-h9', 'GW-4');
    await partial;
    expect(await online).toMatchObject({ status: 'paid', due: 0, paid: before.due });
  });
});

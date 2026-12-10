import type { InvoiceStatus } from '@staxi/basis';
import { CUSTOMERS } from '../mock/customers';
import { CURRENT_USER, INVOICES, LEDGER_START, OPENING_BALANCES, RECONCILED, SELLERS, type AuditEntry, type Invoice, type Payment, type PaymentMethod, type Seller } from '../mock/invoices';
import { MOCK_TODAY, tenantDay, tenantIso } from '../mock/shipments';
import { failOnSearch, requestId, ServiceError, wait } from './common';

/**
 * Invoices and receivables. In-memory mock with latency; replace the bodies with API calls later and keep the signatures.
 * Dates are tenant-zone strings (`YYYY-MM-DD`, `…+07:00`) compared as text, independent of the machine time zone.
 * Searching for "loi" simulates a server error.
 */

/** An invoice as shown: `status` includes the derived `overdue`; amounts in đồng. */
export interface InvoiceView extends Omit<Invoice, 'status'> {
  status: InvoiceStatus;
  /** Status as stored (`overdue` is never stored). */
  storedStatus: Invoice['status'];
  paid: number;
  /** Amount still to collect (0 for draft and void). */
  due: number;
  /** Days past the due date (0 when not overdue). */
  overdueDays: number;
  seller: Seller;
  /** The month the invoice was issued in is reconciled for its tenant (its ledger figures are locked). */
  periodReconciled: boolean;
}

export interface InvoiceQuery {
  tenantId: string;
  /** Number, customer or tax code. */
  search?: string;
  status?: InvoiceStatus | 'all';
  /** `YYYY-MM` of the invoice date. */
  month?: string;
}

export interface NewPayment {
  amount: number;
  method: PaymentMethod;
  reference?: string;
}

const today = () => tenantDay(MOCK_TODAY);
/** "Now" of the mock world: the mock day at the current time of day, so new entries sort after the seed data. */
const nowIso = () => `${today()}${tenantIso(Date.now()).slice(10)}`;
/** Whole days from `from` to `to` (`YYYY-MM-DD`). */
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const money = (n: number) => `${new Intl.NumberFormat('vi-VN').format(n)} ₫`;

let store: Invoice[] = INVOICES.map(clone);
let reconciled: Record<string, AuditEntry> = { ...RECONCILED };

function clone(i: Invoice): Invoice {
  return { ...i, lines: [...i.lines], payments: [...i.payments], events: [...i.events] };
}

/** Test helper: restores the seed data. */
export function resetInvoices(): void {
  store = INVOICES.map(clone);
  reconciled = { ...RECONCILED };
}

const isIssued = (i: Invoice) => i.status !== 'draft' && i.status !== 'void';
const paidOf = (i: Invoice, until?: string) => i.payments.filter((p) => !until || tenantDay(p.at) <= until).reduce((s, p) => s + p.amount, 0);

/** Overdue when issued, money still due and the due date is before `asOf` (default: the mock today). */
export function view(i: Invoice, asOf = today()): InvoiceView {
  const paid = paidOf(i);
  const due = isIssued(i) ? Math.max(0, i.total - paid) : 0;
  const late = due > 0 && i.dueDate < asOf;
  return {
    ...clone(i),
    status: late ? 'overdue' : i.status,
    storedStatus: i.status,
    paid,
    due,
    overdueDays: late ? daysBetween(i.dueDate, asOf) : 0,
    seller: SELLERS[i.tenantId],
    periodReconciled: !!reconciled[`${i.tenantId}:${i.date.slice(0, 7)}`],
  };
}

const byDateDesc = (a: Invoice, b: Invoice) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number);

export async function listInvoices(q: InvoiceQuery): Promise<InvoiceView[]> {
  await wait(500);
  failOnSearch(q.search);
  const search = q.search?.trim().toLowerCase() ?? '';
  return store
    .filter((i) => i.tenantId === q.tenantId && (!q.month || i.date.startsWith(q.month)))
    .sort(byDateDesc)
    .map((i) => view(i))
    .filter(
      (i) =>
        (!q.status || q.status === 'all' || i.status === q.status) &&
        (!search || [i.number, `${i.number} · ${i.series}`, i.customerName, i.customerTaxCode].some((f) => f.toLowerCase().includes(search))),
    );
}

/** Issued invoices (not draft or void) of a tenant, without latency (for other mock services, e.g. reports). */
export function issuedInvoicesOf(tenantId: string): Invoice[] {
  return store.filter((i) => i.tenantId === tenantId && isIssued(i)).map(clone);
}

/** An invoice of the tenant, or `undefined` for an unknown id or another tenant's invoice. */
export async function getInvoice(tenantId: string, id: string): Promise<InvoiceView | undefined> {
  await wait(400);
  const i = store.find((x) => x.id === id && x.tenantId === tenantId);
  return i && view(i);
}

/** What the public payment page may show of one invoice (no audit, payments, references or internal flags). */
export interface PublicInvoice {
  id: string;
  number: string;
  series: string;
  sellerName: string;
  customerName: string;
  /** Ngày lập, `YYYY-MM-DD`. */
  date: string;
  dueDate: string;
  total: number;
  paid: number;
  due: number;
  status: InvoiceStatus;
}

function publicView(i: Invoice): PublicInvoice {
  const v = view(i);
  return { id: v.id, number: v.number, series: v.series, sellerName: v.seller.name, customerName: v.customerName, date: v.date, dueDate: v.dueDate, total: v.total, paid: v.paid, due: v.due, status: v.status };
}

/**
 * An invoice by id across tenants for the public payment page (the link is the credential in this mock),
 * or `undefined` for an unknown id or a draft (not issued yet).
 */
export async function getPublicInvoice(id: string): Promise<PublicInvoice | undefined> {
  await wait(400);
  const i = store.find((x) => x.id === id && x.status !== 'draft');
  return i && publicView(i);
}

/** Actor of payments made by the customer through the payment gateway. */
export const ONLINE_PAYER = 'Khách hàng (thanh toán trực tuyến)';

/** Pays the amount due at the moment of recording, through the (mock) payment gateway. */
export async function payInvoiceOnline(id: string, gatewayRef: string): Promise<PublicInvoice> {
  await wait(400);
  const due = view(find(id)).due;
  applyPayment(id, { amount: due, method: 'Chuyển khoản', reference: `Cổng thanh toán ${gatewayRef}` }, ONLINE_PAYER);
  return publicView(find(id));
}

/** Statuses (as shown) in which a payment can be recorded. */
export const PAYABLE: InvoiceStatus[] = ['unpaid', 'partial', 'overdue'];
/** Draft, or issued and unpaid with no payment yet in a period that is not reconciled. */
export const canCancel = (i: InvoiceView) => i.storedStatus === 'draft' || (i.storedStatus === 'unpaid' && i.payments.length === 0 && !i.periodReconciled);

function find(id: string): Invoice {
  const i = store.find((x) => x.id === id);
  if (!i) throw new ServiceError('Không tìm thấy hoá đơn', 404, requestId());
  return i;
}

function replace(next: Invoice): InvoiceView {
  store = store.map((i) => (i.id === next.id ? next : i));
  return view(next);
}

function audit(i: Invoice, action: string, detail?: string, actor = CURRENT_USER): AuditEntry {
  return { id: `${i.id}-a${i.events.length + 1}-${Date.now()}`, at: nowIso(), actor, action, detail, invoiceId: i.id };
}

export const invoiceTitle = (i: Pick<Invoice, 'number' | 'series'>) => (i.number ? `${i.number} · ${i.series}` : 'Hoá đơn nháp');

/** Records a payment of 0 < amount ≤ due: `partial` when money is still due, else `paid`. */
export async function recordPayment(id: string, input: NewPayment): Promise<InvoiceView> {
  await wait(400);
  return applyPayment(id, input, CURRENT_USER);
}

function applyPayment(id: string, input: NewPayment, actor: string): InvoiceView {
  const i = find(id);
  const v = view(i);
  if (!PAYABLE.includes(v.status)) throw new ServiceError(`Hoá đơn ${invoiceTitle(i)} không còn khoản phải thu`, 409, requestId());
  const amount = Math.round(input.amount);
  if (!(amount > 0) || amount > v.due) throw new ServiceError(`Số tiền phải lớn hơn 0 và không vượt quá ${money(v.due)}`, 422, requestId());
  const payment: Payment = { id: `${i.id}-p${i.payments.length + 1}-${Date.now()}`, at: nowIso(), amount, method: input.method, reference: input.reference?.trim() || undefined };
  const next: Invoice = { ...i, payments: [...i.payments, payment], status: amount === v.due ? 'paid' : 'partial' };
  next.events = [...i.events, audit(i, `Ghi nhận thanh toán ${money(amount)}`, [payment.method, payment.reference].filter(Boolean).join(' · '), actor)];
  return replace(next);
}

/** Cancels a draft, or an issued invoice that has no payment; the reason goes to the audit history. */
export async function cancelInvoice(id: string, reason: string, note?: string): Promise<InvoiceView> {
  await wait(400);
  const i = find(id);
  const v = view(i);
  if (v.storedStatus === 'unpaid' && v.periodReconciled) throw new ServiceError(`Kỳ ${monthLabel(i.date.slice(0, 7))} đã đối soát, không huỷ được hoá đơn ${invoiceTitle(i)}`, 409, requestId());
  if (!canCancel(v)) throw new ServiceError(`Không huỷ được hoá đơn ${invoiceTitle(i)} đã có thanh toán hoặc đã huỷ`, 409, requestId());
  const text = note ? `${reason} · ${note}` : reason;
  const next: Invoice = { ...i, status: 'void', voidReason: text };
  next.events = [...i.events, audit(i, 'Huỷ hoá đơn', text)];
  return replace(next);
}

// ——— Receivables ledger ———

export interface LedgerRow {
  customerId: string;
  customerName: string;
  taxCode: string;
  /** Đầu kỳ. */
  opening: number;
  /** Phát sinh Nợ: invoices issued in the month. */
  debit: number;
  /** Phát sinh Có: payments received in the month. */
  credit: number;
  /** Cuối kỳ = Đầu kỳ + Nợ − Có; negative = credit balance. */
  closing: number;
  /** Open amounts past their due date at `asOf`. */
  overdue: number;
  /** Earliest due date of the open invoices (`YYYY-MM-DD`). */
  nextDue?: string;
}

export type LedgerTotals = Omit<LedgerRow, 'customerId' | 'customerName' | 'taxCode' | 'nextDue'>;

export type AgeingKey = 'd30' | 'd60' | 'd90' | 'over90';
export interface AgeingBucket {
  key: AgeingKey;
  label: string;
  amount: number;
  /** Open invoices in the bucket. */
  count: number;
}

export interface Ledger {
  /** `YYYY-MM`. */
  month: string;
  /** Day the balances and ageing are measured at: the period end, or today for the running month. */
  asOf: string;
  rows: LedgerRow[];
  /** Totals of `rows` (the table's totals row; follows the search). */
  totals: LedgerTotals;
  /** Totals and customer count over all customers of the period, for the KPI tiles (ignore the search). */
  kpis: LedgerTotals & { customers: number };
  ageing: AgeingBucket[];
  /** Customers with an overdue amount. */
  overdueCustomers: number;
  reconciled?: AuditEntry;
  /** Posting history of the period, newest first. */
  audit: AuditEntry[];
}

const BUCKETS: { key: AgeingKey; label: string; max: number }[] = [
  { key: 'd30', label: '0–30 ngày', max: 30 },
  { key: 'd60', label: '31–60 ngày', max: 60 },
  { key: 'd90', label: '61–90 ngày', max: 90 },
  { key: 'over90', label: '> 90 ngày', max: Infinity },
];

/** Last day of a `YYYY-MM` month. */
export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
/** `2026-12` → `12/2026`. */
export const monthLabel = (month: string) => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

function computeLedger(tenantId: string, month: string, search?: string): Ledger {
  const start = `${month}-01`;
  const end = monthEnd(month);
  const asOf = end < today() ? end : today();
  const key = `${tenantId}:${month}`;
  const invoices = store.filter((i) => i.tenantId === tenantId && isIssued(i));
  const customers = CUSTOMERS.filter((c) => c.tenantId === tenantId).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const ageing = BUCKETS.map((b) => ({ key: b.key, label: b.label, amount: 0, count: 0 }));

  const all: LedgerRow[] = month < LEDGER_START || month > today().slice(0, 7) ? [] : customers.map((c) => {
    const own = invoices.filter((i) => i.customerId === c.id);
    const payments = own.flatMap((i) => i.payments);
    const before = (day: string) => day < start;
    const within = (day: string) => day >= start && day <= end;
    const opening = (OPENING_BALANCES[c.id] ?? 0) + own.filter((i) => before(i.date)).reduce((s, i) => s + i.total, 0) - payments.filter((p) => before(tenantDay(p.at))).reduce((s, p) => s + p.amount, 0);
    const debit = own.filter((i) => within(i.date)).reduce((s, i) => s + i.total, 0);
    const credit = payments.filter((p) => within(tenantDay(p.at))).reduce((s, p) => s + p.amount, 0);
    let overdue = 0;
    let nextDue: string | undefined;
    for (const i of own) {
      if (i.date > asOf) continue;
      const open = i.total - paidOf(i, asOf);
      if (open <= 0) continue;
      if (!nextDue || i.dueDate < nextDue) nextDue = i.dueDate;
      if (i.dueDate >= asOf) continue;
      overdue += open;
      const days = daysBetween(i.dueDate, asOf);
      const bucket = ageing[BUCKETS.findIndex((b) => days <= b.max)];
      bucket.amount += open;
      bucket.count += 1;
    }
    return { customerId: c.id, customerName: c.name, taxCode: c.taxCode, opening, debit, credit, closing: opening + debit - credit, overdue, nextDue };
  }).filter((r) => r.opening || r.debit || r.credit || r.closing);

  const q = search?.trim().toLowerCase() ?? '';
  const rows = q ? all.filter((r) => r.customerName.toLowerCase().includes(q) || r.taxCode.includes(q)) : all;
  const totalsOf = (list: LedgerRow[]): LedgerTotals => {
    const sum = (f: (r: LedgerRow) => number) => list.reduce((s, r) => s + f(r), 0);
    return { opening: sum((r) => r.opening), debit: sum((r) => r.debit), credit: sum((r) => r.credit), closing: sum((r) => r.closing), overdue: sum((r) => r.overdue) };
  };
  const audit = [
    ...store.filter((i) => i.tenantId === tenantId).flatMap((i) => i.events.filter((e) => /^(Ghi nhận thanh toán|Huỷ hoá đơn)/.test(e.action) && tenantDay(e.at) >= start && tenantDay(e.at) <= end).map((e) => ({ ...e, detail: [invoiceTitle(i), e.detail].filter(Boolean).join(' · ') }))),
    ...(reconciled[key] ? [reconciled[key]] : []),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return {
    month,
    asOf,
    rows,
    totals: totalsOf(rows),
    kpis: { ...totalsOf(all), customers: all.length },
    ageing,
    overdueCustomers: all.filter((r) => r.overdue > 0).length,
    reconciled: reconciled[key],
    audit,
  };
}

/**
 * Receivables per customer for a month: Đầu kỳ from the stored opening balances plus earlier movements,
 * Phát sinh Nợ = invoices issued in the month (not draft/void), Phát sinh Có = payments in the month.
 * `search` filters the rows and their totals row; `kpis` and ageing always cover all customers.
 */
export async function receivablesLedger(tenantId: string, month: string, search?: string): Promise<Ledger> {
  await wait(500);
  failOnSearch(search);
  return computeLedger(tenantId, month, search);
}

/** Marks a period as reconciled (once). */
export async function reconcile(tenantId: string, month: string): Promise<Ledger> {
  await wait(400);
  const key = `${tenantId}:${month}`;
  if (reconciled[key]) throw new ServiceError(`Kỳ ${monthLabel(month)} đã được đối soát`, 409, requestId());
  const ledger = computeLedger(tenantId, month);
  if (!ledger.rows.length) throw new ServiceError(`Kỳ ${monthLabel(month)} chưa có công nợ để đối soát`, 422, requestId());
  reconciled = {
    ...reconciled,
    [key]: { id: `rec-${tenantId}-${month}-${Date.now()}`, at: nowIso(), actor: CURRENT_USER, action: `Đối soát công nợ kỳ ${monthLabel(month)}`, detail: `${ledger.rows.length} khách hàng · cuối kỳ ${money(ledger.totals.closing)}` },
  };
  return computeLedger(tenantId, month);
}

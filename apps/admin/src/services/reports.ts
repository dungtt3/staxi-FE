import { formatNumber } from '@staxi/basis';
import dayjs from 'dayjs';
import { MOCK_TODAY, tenantDay } from '../mock/shipments';
import { TENANTS } from '../mock/tenants';
import { requestId, ServiceError, toCsv, wait } from './common';
import { issuedInvoicesOf, monthLabel } from './invoices';
import { shipmentsOf } from './shipments';
import { vehiclesOf } from './vehicles';

/**
 * Operations report over several branches and months, computed from the shipments, invoices and vehicles mocks.
 * Months are `YYYY-MM` in the tenant zone; dates are compared as text, independent of the machine time zone.
 */
export interface ReportQuery {
  /** Branches (tenants) to include; at least one. */
  tenantIds: string[];
  /** First and last month, inclusive (`YYYY-MM`). */
  from: string;
  to: string;
}

export interface ReportFigures {
  /** Shipments planned in the period, not cancelled. */
  shipments: number;
  /** Of those, delivered. */
  delivered: number;
  /** Delivered on or before the promised time. */
  onTime: number;
  /** `onTime / delivered` × 100, or `null` when nothing was delivered. */
  onTimeRate: number | null;
  /** Issued invoices (not draft or void) by issue date, total incl. VAT, in đồng. */
  revenue: number;
}

export interface ReportRow extends ReportFigures {
  tenantId: string;
  tenantName: string;
  /** Vehicles of the branch (current fleet). */
  vehicles: number;
}

export interface ReportMonth {
  /** `YYYY-MM`. */
  month: string;
  shipments: number;
  delivered: number;
  revenue: number;
}

export interface OperationsReport {
  from: string;
  to: string;
  /** One row per selected branch, in the order of the branch list. */
  rows: ReportRow[];
  /** Column sums of `rows`; the rate is recomputed from the summed counts. */
  totals: ReportFigures & { vehicles: number };
  /** Every month of the period, oldest first, summed over the branches. */
  trend: ReportMonth[];
}

/** Longest period a report may cover. */
export const MAX_REPORT_MONTHS = 12;

/** The current month of the mock world. */
export const REPORT_CURRENT_MONTH = tenantDay(MOCK_TODAY).slice(0, 7);

/** Default period: the last three months up to the current month. */
export function defaultReportPeriod(current = REPORT_CURRENT_MONTH): { from: string; to: string } {
  return { from: addMonths(current, -2), to: current };
}

/** `YYYY-MM` plus `n` months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** Months from `from` to `to` inclusive (0 or negative when `from` is after `to`). */
export function monthSpan(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return ty * 12 + tm - (fy * 12 + fm) + 1;
}

/** Field errors of a query, or `{}` when it can be run. */
export function reportQueryErrors(q: ReportQuery): { tenantIds?: string; period?: string } {
  const errors: { tenantIds?: string; period?: string } = {};
  if (!q.tenantIds.length) errors.tenantIds = 'Chọn ít nhất một chi nhánh';
  if (!/^\d{4}-\d{2}$/.test(q.from) || !/^\d{4}-\d{2}$/.test(q.to)) errors.period = 'Chọn khoảng thời gian';
  else if (q.from > q.to) errors.period = 'Tháng bắt đầu phải trước hoặc bằng tháng kết thúc';
  else if (monthSpan(q.from, q.to) > MAX_REPORT_MONTHS) errors.period = `Khoảng thời gian tối đa ${MAX_REPORT_MONTHS} tháng`;
  return errors;
}

const rate = (onTime: number, delivered: number) => (delivered ? (onTime / delivered) * 100 : null);

function compute(q: ReportQuery): OperationsReport {
  const months = Array.from({ length: monthSpan(q.from, q.to) }, (_, i) => addMonths(q.from, i));
  const trend: ReportMonth[] = months.map((month) => ({ month, shipments: 0, delivered: 0, revenue: 0 }));
  const inPeriod = (day: string) => day.slice(0, 7) >= q.from && day.slice(0, 7) <= q.to;
  const bucket = (day: string) => trend[monthSpan(q.from, day.slice(0, 7)) - 1];

  const tenants = TENANTS.filter((t) => q.tenantIds.includes(t.id));
  const rows: ReportRow[] = tenants.map((t) => {
    const ships = shipmentsOf(t.id).filter((s) => s.status !== 'cancelled' && inPeriod(tenantDay(s.plannedAt)));
    const delivered = ships.filter((s) => s.status === 'delivered' && s.deliveredAt);
    const onTime = delivered.filter((s) => !dayjs(s.deliveredAt).isAfter(dayjs(s.dueAt))).length;
    const invoices = issuedInvoicesOf(t.id).filter((i) => inPeriod(i.date));
    for (const s of ships) bucket(tenantDay(s.plannedAt)).shipments += 1;
    for (const s of delivered) bucket(tenantDay(s.plannedAt)).delivered += 1;
    for (const i of invoices) bucket(i.date).revenue += i.total;
    return {
      tenantId: t.id,
      tenantName: t.name,
      vehicles: vehiclesOf(t.id).length,
      shipments: ships.length,
      delivered: delivered.length,
      onTime,
      onTimeRate: rate(onTime, delivered.length),
      revenue: invoices.reduce((s, i) => s + i.total, 0),
    };
  });

  const sum = (f: (r: ReportRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const delivered = sum((r) => r.delivered);
  const onTime = sum((r) => r.onTime);
  return {
    from: q.from,
    to: q.to,
    rows,
    totals: { vehicles: sum((r) => r.vehicles), shipments: sum((r) => r.shipments), delivered, onTime, onTimeRate: rate(onTime, delivered), revenue: sum((r) => r.revenue) },
    trend,
  };
}

/**
 * Operations report: KPIs, a monthly trend and a summary per branch.
 * Rejects an invalid query (no branch, reversed or too long period) with a 422.
 */
export async function operationsReport(q: ReportQuery): Promise<OperationsReport> {
  await wait(500);
  const errors = reportQueryErrors(q);
  const first = errors.tenantIds ?? errors.period;
  if (first) throw new ServiceError(first, 422, requestId());
  return compute(q);
}

/** `bao-cao-2026-10-2026-12.csv`. */
export const reportFileName = (r: Pick<OperationsReport, 'from' | 'to'>) => `bao-cao-${r.from}-${r.to}.csv`;

/** Period label: `10/2026 – 12/2026`, or one month. */
export const periodLabel = (from: string, to: string) => (from === to ? monthLabel(from) : `${monthLabel(from)} – ${monthLabel(to)}`);

/** Summary of the report as CSV: header, one row per branch, then the totals row (vi-VN numbers). */
export function reportCsv(r: OperationsReport): string {
  const header = ['Chi nhánh', 'Số xe', 'Chuyến', 'Đã giao', 'Đúng hạn', 'Tỷ lệ đúng hạn (%)', 'Doanh thu (₫)'];
  const line = (name: string, f: ReportFigures & { vehicles: number }) => [
    name,
    formatNumber(f.vehicles),
    formatNumber(f.shipments),
    formatNumber(f.delivered),
    formatNumber(f.onTime),
    f.onTimeRate === null ? '' : formatNumber(f.onTimeRate, 1),
    formatNumber(f.revenue),
  ];
  return toCsv([header, ...r.rows.map((row) => line(row.tenantName, row)), line('Tổng cộng', r.totals)]);
}

import { formatNumber } from '@staxi/basis';
import { CURRENT_USER } from '../mock/invoices';
import { SETTINGS, SETTINGS_HISTORY, type SettingsChange, type SettingsGroup, type TenantSettings } from '../mock/settings';
import { MOCK_TODAY, tenantDay, tenantIso } from '../mock/shipments';
import { requestId, ServiceError, wait } from './common';

/**
 * Tenant settings. In-memory mock with latency; replace the bodies with API calls later and keep the signatures.
 * Every saved change is logged per field (who, old → new, when).
 */

export type GroupValues<G extends SettingsGroup = SettingsGroup> = TenantSettings[G];

export const SETTINGS_GROUPS: { key: SettingsGroup; label: string; description: string }[] = [
  { key: 'branch', label: 'Thông tin chi nhánh', description: 'Tên, địa chỉ và liên hệ của chi nhánh.' },
  { key: 'operations', label: 'Vận hành', description: 'Cảnh báo tốc độ, gán xe và bằng chứng giao hàng.' },
  { key: 'accounting', label: 'Kế toán', description: 'Thuế suất, hạn thanh toán và ký hiệu hoá đơn mặc định.' },
  { key: 'notifications', label: 'Thông báo', description: 'Nơi nhận và loại cảnh báo được gửi.' },
];

export const groupLabel = (g: SettingsGroup) => SETTINGS_GROUPS.find((x) => x.key === g)!.label;

/** VAT rates allowed by law (percent). */
export const VAT_RATES = [0, 5, 8, 10];
export const SPEED_LIMIT = { min: 30, max: 150 };
export const DUE_DAYS = { min: 0, max: 120 };

type Value = string | number | boolean | null | undefined;
const onOff = (v: Value) => (v ? 'Bật' : 'Tắt');
const text = (v: Value) => (v === null || v === undefined || v === '' ? '—' : String(v));

/** Field labels and how values read in the history. */
export const SETTINGS_FIELDS: Record<SettingsGroup, Record<string, { label: string; format: (v: Value) => string }>> = {
  branch: {
    name: { label: 'Tên chi nhánh', format: text },
    address: { label: 'Địa chỉ', format: text },
    phone: { label: 'Điện thoại', format: text },
    email: { label: 'Email liên hệ', format: text },
  },
  operations: {
    speedLimitKmh: { label: 'Ngưỡng cảnh báo tốc độ', format: (v) => (typeof v === 'number' ? `${formatNumber(v)} km/h` : text(v)) },
    autoAssign: { label: 'Tự động gán xe', format: onOff },
    requireProofPhoto: { label: 'Bắt buộc ảnh giao hàng', format: onOff },
  },
  accounting: {
    vatRate: { label: 'Thuế suất GTGT mặc định', format: (v) => (typeof v === 'number' ? `${formatNumber(v)}%` : text(v)) },
    dueDays: { label: 'Hạn thanh toán mặc định', format: (v) => (typeof v === 'number' ? `${formatNumber(v)} ngày` : text(v)) },
    invoiceSeries: { label: 'Ký hiệu hoá đơn', format: text },
  },
  notifications: {
    email: { label: 'Email nhận thông báo', format: text },
    notifyIncident: { label: 'Báo sự cố chuyến hàng', format: onOff },
    notifyOverdue: { label: 'Báo công nợ quá hạn', format: onOff },
    dailyDigest: { label: 'Bản tin hằng ngày', format: onOff },
  },
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^0\d{9,10}$/;
const SERIES = /^[12][CK]\d{2}[A-Z]{3}$/;
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Field errors of a group's values (`{}` when valid). The form shows the same messages under each field. */
export function settingsErrors(group: SettingsGroup, values: Record<string, unknown>): Record<string, string> {
  const e: Record<string, string> = {};
  const str = (k: string) => (typeof values[k] === 'string' ? (values[k] as string).trim() : '');
  if (group === 'branch') {
    if (!str('name')) e.name = 'Nhập tên chi nhánh';
    if (!str('address')) e.address = 'Nhập địa chỉ';
    if (str('phone') && !PHONE.test(str('phone'))) e.phone = 'Số điện thoại gồm 10–11 chữ số, bắt đầu bằng 0';
    if (!str('email')) e.email = 'Nhập email liên hệ';
    else if (!EMAIL.test(str('email'))) e.email = 'Email không hợp lệ';
  }
  if (group === 'operations') {
    const v = values.speedLimitKmh;
    if (v === null || v === undefined) e.speedLimitKmh = 'Nhập ngưỡng tốc độ';
    else if (!isInt(v) || v < SPEED_LIMIT.min || v > SPEED_LIMIT.max) e.speedLimitKmh = `Ngưỡng tốc độ từ ${SPEED_LIMIT.min} đến ${SPEED_LIMIT.max} km/h`;
  }
  if (group === 'accounting') {
    const vat = values.vatRate;
    if (vat === null || vat === undefined) e.vatRate = 'Nhập thuế suất';
    else if (typeof vat !== 'number' || !VAT_RATES.includes(vat)) e.vatRate = `Thuế suất chỉ nhận ${VAT_RATES.join(', ')}%`;
    const due = values.dueDays;
    if (due === null || due === undefined) e.dueDays = 'Nhập số ngày';
    else if (!isInt(due) || due < DUE_DAYS.min || due > DUE_DAYS.max) e.dueDays = `Hạn thanh toán từ ${DUE_DAYS.min} đến ${DUE_DAYS.max} ngày`;
    if (!str('invoiceSeries')) e.invoiceSeries = 'Nhập ký hiệu hoá đơn';
    else if (!SERIES.test(str('invoiceSeries'))) e.invoiceSeries = 'Ký hiệu gồm 7 ký tự, ví dụ 1C26TAA';
  }
  if (group === 'notifications') {
    if (!str('email')) e.email = 'Nhập email nhận thông báo';
    else if (!EMAIL.test(str('email'))) e.email = 'Email không hợp lệ';
  }
  return e;
}

const clone = (s: TenantSettings): TenantSettings => ({ branch: { ...s.branch }, operations: { ...s.operations }, accounting: { ...s.accounting }, notifications: { ...s.notifications } });

let store: Record<string, TenantSettings> = Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, clone(v)]));
let history: SettingsChange[] = [...SETTINGS_HISTORY];

/** Test helper: restores the seed data. */
export function resetSettings(): void {
  store = Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, clone(v)]));
  history = [...SETTINGS_HISTORY];
}

function find(tenantId: string): TenantSettings {
  const s = store[tenantId];
  if (!s) throw new ServiceError('Không tìm thấy cấu hình chi nhánh', 404, requestId());
  return s;
}

/** "Now" of the mock world: the mock day at the current time of day, so new entries sort after the seed data. */
const nowIso = () => `${tenantDay(MOCK_TODAY)}${tenantIso(Date.now()).slice(10)}`;

export async function getSettings(tenantId: string): Promise<TenantSettings> {
  await wait(400);
  return clone(find(tenantId));
}

/** Change history of a tenant, newest first. */
export async function listSettingsHistory(tenantId: string): Promise<SettingsChange[]> {
  await wait(300);
  return history.filter((h) => h.tenantId === tenantId).sort((a, b) => b.at.localeCompare(a.at));
}

/** Text fields are stored trimmed. */
function normalise(v: unknown): unknown {
  return typeof v === 'string' ? v.trim() : v;
}

/**
 * Saves one group: validates (422 with the first message), stores the values and logs one history entry
 * per changed field. Returns the new entries, newest first (empty when nothing changed).
 */
export async function saveSettings<G extends SettingsGroup>(tenantId: string, group: G, values: GroupValues<G>): Promise<SettingsChange[]> {
  await wait(400);
  const current = find(tenantId);
  const errors = settingsErrors(group, values as unknown as Record<string, unknown>);
  const first = Object.values(errors)[0];
  if (first) throw new ServiceError(first, 422, requestId());
  const before = current[group] as unknown as Record<string, Value>;
  const fields = SETTINGS_FIELDS[group];
  const next: Record<string, Value> = { ...before };
  const at = nowIso();
  const changes: SettingsChange[] = [];
  for (const [field, meta] of Object.entries(fields)) {
    const value = normalise((values as unknown as Record<string, unknown>)[field]) as Value;
    if (value === undefined || Object.is(value, before[field])) continue;
    next[field] = value;
    changes.push({ id: `sc-${tenantId}-${Date.now()}-${changes.length}`, tenantId, group, field, label: meta.label, from: meta.format(before[field]), to: meta.format(value), at, actor: CURRENT_USER });
  }
  store = { ...store, [tenantId]: { ...current, [group]: next } };
  history = [...changes, ...history];
  return changes;
}

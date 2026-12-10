import { formatMoney, formatNumber, WALLET_TX_STATUS } from '@staxi/basis';
import { WALLET_TXS, WALLETS, type BankAccount, type WalletAccount, type WalletTx, type WalletTxType } from '../mock/wallet';
import { MOCK_TODAY, tenantDay, tenantIso } from '../mock/shipments';
import { failOnSearch, requestId, ServiceError, wait } from './common';

/**
 * The tenant's wallet with the platform. In-memory mock with latency; replace the bodies with API calls later and keep the signatures.
 * Balance model: `settled` (ledger) = opening + successful transactions; `onHold` = money out still processing
 * (pending withdrawals, active holds); `available = settled − onHold`. Nothing changes a balance before the service records it.
 * Searching for "loi" simulates a server error.
 */

export type { WalletTx, WalletTxType } from '../mock/wallet';

export const WALLET_TX_TYPE: Record<WalletTxType, { label: string; color?: string }> = {
  topup: { label: 'Nạp', color: 'blue' },
  charge: { label: 'Chi' },
  hold: { label: 'Tạm giữ', color: 'gold' },
  refund: { label: 'Hoàn', color: 'green' },
};

/** Minimum withdrawal (đồng). */
export const WITHDRAW_MIN = 100_000;
/** Mock OTP of the test environment. */
export const MOCK_OTP = '123456';
/** `ServiceError.code` for a wrong OTP (the page shows it as a field error). */
export const OTP_ERROR_CODE = 401;
/** A requested withdrawal settles this long after it is accepted (mock bank). */
export const SETTLE_DELAY_MS = 8_000;

export interface WalletSummary {
  tenantId: string;
  walletNo: string;
  /** Ledger balance: opening + successful transactions. */
  settled: number;
  /** Money out still processing (pending withdrawals and holds). */
  onHold: number;
  /** `settled − onHold`. */
  available: number;
  creditLine: number;
  topUp: BankAccount & { bankBin: string; note: string; qr: string };
  payout: BankAccount;
  /** Withdrawals still processing, newest first. */
  pending: WalletTx[];
}

/** A transaction as listed, with the settled balance after it. */
export interface WalletTxView extends WalletTx {
  /** Previous row's balance plus the amount when the transaction succeeded (failed and processing rows change nothing). */
  balanceAfter: number;
}

export interface WalletTxQuery {
  tenantId: string;
  type?: WalletTxType | 'all';
  /** `YYYY-MM` (tenant zone). */
  month?: string;
  /** Mã GD or content. */
  search?: string;
}

export interface WithdrawQuote {
  amount: number;
  fee: number;
  net: number;
  eta: string;
  destination: BankAccount;
}

let store: WalletTx[] = WALLET_TXS.map((t) => ({ ...t }));
let nextCode = 88232;
const timers = new Set<ReturnType<typeof setTimeout>>();

/** Test helper: restores the seed data and cancels scheduled settlements. */
export function resetWallet(): void {
  store = WALLET_TXS.map((t) => ({ ...t }));
  nextCode = 88232;
  timers.forEach(clearTimeout);
  timers.clear();
}

/** "Now" of the mock world: the mock day at the current time of day. */
const nowIso = () => `${tenantDay(MOCK_TODAY)}${tenantIso(Date.now()).slice(10)}`;

function account(tenantId: string): WalletAccount {
  const w = WALLETS.find((x) => x.tenantId === tenantId);
  if (!w) throw new ServiceError('Không tìm thấy ví', 404, requestId());
  return w;
}

const byTimeAsc = (a: WalletTx, b: WalletTx) => a.at.localeCompare(b.at) || a.code.localeCompare(b.code);

/** All transactions of a tenant, oldest first, with the running balance. */
function withBalances(tenantId: string): WalletTxView[] {
  let balance = account(tenantId).openingBalance;
  return store
    .filter((t) => t.tenantId === tenantId)
    .sort(byTimeAsc)
    .map((t) => {
      if (t.status === 'success') balance += t.amount;
      return { ...t, balanceAfter: balance };
    });
}

/** Transfer note for a top-up: `NAP <TENANT> <CODE>`. */
export const topUpNote = (w: WalletAccount) => `NAP ${w.tenantId.toUpperCase()} ${w.topUpCode}`;
const last4 = (accountNo: string) => `****${accountNo.slice(-4)}`;

function summary(tenantId: string): WalletSummary {
  const w = account(tenantId);
  const rows = withBalances(tenantId);
  const settled = rows.length ? rows[rows.length - 1].balanceAfter : w.openingBalance;
  const onHold = rows.filter((t) => t.status === 'processing' && t.amount < 0).reduce((s, t) => s - t.amount, 0);
  const note = topUpNote(w);
  return {
    tenantId,
    walletNo: w.walletNo,
    settled,
    onHold,
    available: settled - onHold,
    creditLine: w.creditLine,
    // Mock VietQR payload text (not a real EMVCo string).
    topUp: { ...w.topUp, note, qr: `VIETQR|${w.topUp.bankBin}|${w.topUp.accountNo}|${note}` },
    payout: { ...w.payout },
    pending: rows.filter((t) => t.withdrawal && t.status === 'processing').reverse(),
  };
}

export async function getWallet(tenantId: string): Promise<WalletSummary> {
  await wait(400);
  return summary(tenantId);
}

/** Transactions of the tenant, newest first, filtered by type, month and search. */
export async function listTransactions(q: WalletTxQuery): Promise<WalletTxView[]> {
  await wait(500);
  failOnSearch(q.search);
  const search = q.search?.trim().toLowerCase() ?? '';
  return withBalances(q.tenantId)
    .reverse()
    .filter(
      (t) =>
        (!q.type || q.type === 'all' || t.type === q.type) &&
        (!q.month || t.at.startsWith(q.month)) &&
        (!search || t.code.toLowerCase().includes(search) || t.description.toLowerCase().includes(search)),
    );
}

/** Fee 0,05% of the amount, at least 5.500 ₫. */
export const withdrawFee = (amount: number) => Math.max(5_500, Math.round(amount * 0.0005));

/** Field error for a withdrawal amount, or `undefined` when it is valid. */
export function withdrawError(amount: number | null | undefined, available: number): string | undefined {
  if (amount === null || amount === undefined) return 'Nhập số tiền';
  if (!(amount > 0)) return 'Số tiền phải lớn hơn 0';
  if (amount < WITHDRAW_MIN) return `Số tiền rút tối thiểu ${formatMoney(WITHDRAW_MIN)}`;
  if (amount > available) return `Không vượt quá số dư khả dụng ${formatMoney(available)}`;
  return undefined;
}

/** Fee, net amount, destination and ETA (before 15:00 tenant time: same working day). `at` is a tenant-zone ISO time. */
export function withdrawQuote(tenantId: string, amount: number, at: string = nowIso()): WithdrawQuote {
  const fee = withdrawFee(amount);
  const hour = Number(at.slice(11, 13));
  return { amount, fee, net: amount - fee, eta: hour < 15 ? 'Trong ngày làm việc' : 'Ngày làm việc tiếp theo', destination: { ...account(tenantId).payout } };
}

/**
 * Requests a withdrawal: checks the OTP and the amount, then records a `processing` transaction whose amount is held
 * (available drops, settled does not). It settles after `SETTLE_DELAY_MS` (or `settlePending`).
 * A wrong OTP throws `OTP_ERROR_CODE` and changes nothing.
 */
export async function requestWithdrawal(tenantId: string, amount: number, otp: string): Promise<WalletTx> {
  await wait(600);
  if (otp.trim() !== MOCK_OTP) throw new ServiceError('Mã OTP không đúng', OTP_ERROR_CODE, requestId());
  const rounded = Math.round(amount);
  const invalid = withdrawError(rounded, summary(tenantId).available);
  if (invalid) throw new ServiceError(invalid, 422, requestId());
  const w = account(tenantId);
  const fee = withdrawFee(rounded);
  // Never earlier than the wallet's latest transaction, so history order and running balances stay right.
  const latest = store.filter((x) => x.tenantId === tenantId).reduce((m, x) => (x.at > m ? x.at : m), '');
  const now = nowIso();
  const t: WalletTx = {
    id: `wt-${tenantId}-w${Date.now()}`,
    tenantId,
    code: `GD-${nextCode++}`,
    at: latest && now <= latest ? tenantIso(Date.parse(latest) + 60_000) : now,
    type: 'charge',
    description: `Rút tiền về ${w.payout.bank} ${last4(w.payout.accountNo)} · phí ${formatMoney(fee)}`,
    amount: -rounded,
    status: 'processing',
    withdrawal: true,
    fee,
  };
  store = [...store, t];
  const timer = setTimeout(() => { timers.delete(timer); settlePending(tenantId); }, SETTLE_DELAY_MS);
  timers.add(timer);
  return { ...t };
}

/**
 * Mock bank callback: marks the tenant's processing withdrawals `success` (settled drops, hold released)
 * or `failed` (hold released, money back in the available balance). Returns how many changed.
 */
export function settlePending(tenantId: string, outcome: 'success' | 'failed' = 'success'): number {
  let count = 0;
  store = store.map((t) => {
    if (t.tenantId !== tenantId || !t.withdrawal || t.status !== 'processing') return t;
    count += 1;
    return { ...t, status: outcome };
  });
  return count;
}

/** One transaction of the tenant by its code (`GD-88232`), or `undefined`. */
export async function getTransaction(tenantId: string, code: string): Promise<WalletTx | undefined> {
  await wait(200);
  const t = store.find((x) => x.tenantId === tenantId && x.code === code);
  return t && { ...t };
}

/** `2026-12-10T08:41:16+07:00` → `10/12/2026 08:41`, read in the tenant zone (independent of the machine zone). */
export const tenantDateTime = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 16)}`;

/** Text cells that a spreadsheet would read as a formula get a leading apostrophe. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Statement of the given rows as CSV: header row, vi-VN amounts (real minus sign for money out). */
export function statementCsv(rows: WalletTxView[]): string {
  const header = ['Thời gian', 'Mã GD', 'Loại', 'Nội dung', 'Số tiền (₫)', 'Số dư sau (₫)', 'Trạng thái'];
  const lines = rows.map((t) => [tenantDateTime(t.at), t.code, WALLET_TX_TYPE[t.type].label, t.description, formatNumber(t.amount), formatNumber(t.balanceAfter), WALLET_TX_STATUS[t.status].label]);
  return [header, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n');
}

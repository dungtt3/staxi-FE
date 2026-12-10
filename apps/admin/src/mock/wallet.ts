import type { WalletTxStatus } from '@staxi/basis';

/** Loại giao dịch: Nạp, Chi (phí, cước, rút tiền), Tạm giữ, Hoàn. */
export type WalletTxType = 'topup' | 'charge' | 'hold' | 'refund';

export interface BankAccount {
  bank: string;
  accountNo: string;
  accountName: string;
}

/** The branch's wallet with the platform (one per tenant). */
export interface WalletAccount {
  tenantId: string;
  /** Wallet number shown in the subtitle. */
  walletNo: string;
  /** Settled balance before the first transaction of the mock history. */
  openingBalance: number;
  /** Credit line granted by the platform (shown separately, never added to the available balance). */
  creditLine: number;
  /** Platform account the tenant transfers to when topping up. */
  topUp: BankAccount & { bankBin: string };
  /** Code in the transfer note `NAP <tenant> <code>`. */
  topUpCode: string;
  /** The tenant's own account that withdrawals go to. */
  payout: BankAccount;
}

export interface WalletTx {
  id: string;
  tenantId: string;
  /** `GD-88231`. */
  code: string;
  /** Tenant-zone ISO time (`…+07:00`). */
  at: string;
  type: WalletTxType;
  description: string;
  /** Signed amount in đồng: `+` money in, `−` money out. */
  amount: number;
  status: WalletTxStatus;
  /** A withdrawal to the payout account (settles through the service). */
  withdrawal?: boolean;
  /** Withdrawal fee included in `amount`. */
  fee?: number;
}

const PLATFORM = { bank: 'Vietcombank – CN Hà Nội', bankBin: '970436', accountName: 'CONG TY CP CONG NGHE BASIS LOGISTICS' };

export const WALLETS: WalletAccount[] = [
  {
    tenantId: 'hn',
    walletNo: 'VI-0101-2026',
    openingBalance: 12_500_000,
    creditLine: 30_000_000,
    topUp: { ...PLATFORM, accountNo: '0011004398217' },
    topUpCode: '7K2Q',
    payout: { bank: 'Techcombank', accountNo: '19036612848011', accountName: 'CN HA NOI - CONG TY CP VAN TAI BASIS' },
  },
  {
    tenantId: 'hcm',
    walletNo: 'VI-0102-2026',
    openingBalance: 8_200_000,
    creditLine: 20_000_000,
    topUp: { ...PLATFORM, accountNo: '0011004398217' },
    topUpCode: '3M8D',
    payout: { bank: 'ACB', accountNo: '20481937', accountName: 'CN TP HCM - CONG TY CP VAN TAI BASIS' },
  },
  {
    tenantId: 'hp',
    walletNo: 'VI-0103-2026',
    openingBalance: 3_000_000,
    creditLine: 10_000_000,
    topUp: { ...PLATFORM, accountNo: '0011004398217' },
    topUpCode: '9P4H',
    payout: { bank: 'BIDV', accountNo: '32110001877265', accountName: 'KHO DINH VU - CONG TY CP VAN TAI BASIS' },
  },
];

let n = 0;
function tx(tenantId: string, code: number, at: string, type: WalletTxType, description: string, amount: number, status: WalletTxStatus = 'success', extra: Partial<WalletTx> = {}): WalletTx {
  n += 1;
  return { id: `wt-${tenantId}-${n}`, tenantId, code: `GD-${code}`, at: `${at}+07:00`, type, description, amount, status, ...extra };
}

/** Wallet history Oct–Dec 2026; the mock "today" is 10/12/2026. */
export const WALLET_TXS: WalletTx[] = [
  // Hà Nội
  tx('hn', 87412, '2026-10-02T09:15:22', 'topup', 'Nạp tiền qua chuyển khoản Vietcombank', 50_000_000),
  tx('hn', 87455, '2026-10-03T08:00:00', 'charge', 'Phí dịch vụ định vị GPS tháng 10/2026 · 18 xe', -3_240_000),
  tx('hn', 87531, '2026-10-08T16:42:10', 'hold', 'Tạm giữ ký quỹ bảo hiểm hàng hoá chuyến SHP-2026-000201', -2_000_000),
  tx('hn', 87602, '2026-10-12T10:05:31', 'charge', 'Phí nền tảng chuyến SHP-2026-000201', -185_000),
  tx('hn', 87688, '2026-10-15T11:20:45', 'refund', 'Hoàn ký quỹ bảo hiểm chuyến SHP-2026-000201', 2_000_000),
  tx('hn', 87750, '2026-10-21T14:31:02', 'charge', 'Phí gửi SMS thông báo giao hàng tháng 10/2026 · 1.240 tin', -1_116_000),
  tx('hn', 87823, '2026-10-28T09:48:17', 'charge', 'Rút tiền về Techcombank ****8011 · phí 5.500 ₫', -10_000_000, 'success', { withdrawal: true, fee: 5_500 }),
  tx('hn', 87905, '2026-11-01T08:00:00', 'charge', 'Phí dịch vụ định vị GPS tháng 11/2026 · 18 xe', -3_240_000),
  tx('hn', 87961, '2026-11-04T13:12:40', 'topup', 'Nạp tiền qua VNPAY-QR · ngân hàng từ chối giao dịch', 20_000_000, 'failed'),
  tx('hn', 87974, '2026-11-04T13:26:05', 'topup', 'Nạp tiền qua chuyển khoản Vietcombank', 20_000_000),
  tx('hn', 88012, '2026-11-09T17:03:58', 'charge', 'Phí nền tảng chuyến SHP-2026-000255', -210_000),
  tx('hn', 88047, '2026-11-12T10:44:21', 'refund', 'Hoàn phí nền tảng chuyến huỷ SHP-2026-000262', 185_000),
  tx('hn', 88093, '2026-11-18T15:27:36', 'hold', 'Tạm giữ ký quỹ bảo hiểm hàng hoá chuyến SHP-2026-000287', -2_500_000),
  tx('hn', 88128, '2026-11-22T09:10:12', 'refund', 'Hoàn ký quỹ bảo hiểm chuyến SHP-2026-000287', 2_500_000),
  tx('hn', 88150, '2026-11-25T14:02:49', 'charge', 'Phí gửi SMS thông báo giao hàng tháng 11/2026 · 1.315 tin', -1_183_500),
  tx('hn', 88176, '2026-12-01T08:00:00', 'charge', 'Phí dịch vụ định vị GPS tháng 12/2026 · 19 xe', -3_420_000),
  tx('hn', 88190, '2026-12-03T10:18:33', 'topup', 'Nạp tiền qua chuyển khoản Vietcombank', 15_000_000),
  tx('hn', 88204, '2026-12-06T16:55:07', 'charge', 'Phí nền tảng chuyến SHP-2026-000309', -230_000),
  tx('hn', 88219, '2026-12-08T11:37:50', 'refund', 'Hoàn phí SMS gửi lỗi tháng 11/2026 · 42 tin', 37_800),
  tx('hn', 88231, '2026-12-10T08:41:16', 'hold', 'Tạm giữ ký quỹ bảo hiểm hàng hoá chuyến SHP-2026-000318', -3_000_000, 'processing'),
  // TP.HCM
  tx('hcm', 87420, '2026-10-02T10:30:00', 'topup', 'Nạp tiền qua chuyển khoản ACB', 30_000_000),
  tx('hcm', 87460, '2026-10-03T08:00:00', 'charge', 'Phí dịch vụ định vị GPS tháng 10/2026 · 12 xe', -2_160_000),
  tx('hcm', 87910, '2026-11-01T08:00:00', 'charge', 'Phí dịch vụ định vị GPS tháng 11/2026 · 12 xe', -2_160_000),
  tx('hcm', 88060, '2026-11-14T15:48:12', 'refund', 'Hoàn phí nền tảng chuyến huỷ SHP-2026-000271', 195_000),
  tx('hcm', 88180, '2026-12-01T08:00:00', 'charge', 'Phí dịch vụ định vị GPS tháng 12/2026 · 12 xe', -2_160_000),
  tx('hcm', 88212, '2026-12-07T09:22:41', 'charge', 'Phí nền tảng chuyến SHP-2026-000312', -195_000),
  // Hải Phòng
  tx('hp', 87470, '2026-10-05T09:00:00', 'topup', 'Nạp tiền qua chuyển khoản BIDV', 10_000_000),
  tx('hp', 87915, '2026-11-01T08:00:00', 'charge', 'Phí dịch vụ định vị GPS tháng 11/2026 · 6 xe', -1_080_000),
  tx('hp', 88185, '2026-12-01T08:00:00', 'charge', 'Phí dịch vụ định vị GPS tháng 12/2026 · 6 xe', -1_080_000),
  tx('hp', 88215, '2026-12-07T14:10:05', 'hold', 'Tạm giữ ký quỹ lưu kho container TGHU 882134-7', -1_500_000, 'processing'),
];

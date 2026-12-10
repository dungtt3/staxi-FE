import type { InvoiceStatus } from '@staxi/basis';
import { CUSTOMERS } from './customers';
import { addDays, SHIPMENTS } from './shipments';

/** Status as stored; `overdue` is derived from the due date (see `services/invoices`). */
export type StoredInvoiceStatus = Exclude<InvoiceStatus, 'overdue'>;

export interface Seller {
  name: string;
  taxCode: string;
  address: string;
  /** Ký hiệu hoá đơn, e.g. `1C26TAA`. */
  series: string;
}

export interface InvoiceLine {
  id: string;
  /** Dịch vụ. */
  service: string;
  /** Đơn vị tính. */
  unit: string;
  qty: number;
  unitPrice: number;
  shipmentId?: string;
}

export type PaymentMethod = 'Chuyển khoản' | 'Tiền mặt';

export interface Payment {
  id: string;
  /** Tenant-zone ISO time. */
  at: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
}

/** One entry of an audit history (invoice or ledger period). */
export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  detail?: string;
  /** Invoice the entry belongs to, for ledger history links. */
  invoiceId?: string;
}

export interface Invoice {
  id: string;
  tenantId: string;
  /** 7 digits; empty for a draft (a number is given when the invoice is issued). */
  number: string;
  series: string;
  customerId: string;
  customerName: string;
  customerTaxCode: string;
  customerAddress: string;
  /** Ngày lập, `YYYY-MM-DD` (tenant zone). */
  date: string;
  /** Hạn thanh toán, `YYYY-MM-DD`. */
  dueDate: string;
  /** 0.08 or 0.1. */
  vatRate: number;
  lines: InvoiceLine[];
  /** Integers in đồng: `vat = round(subtotal × rate)`. */
  subtotal: number;
  vat: number;
  total: number;
  payments: Payment[];
  status: StoredInvoiceStatus;
  voidReason?: string;
  events: AuditEntry[];
}

export const SELLERS: Record<string, Seller> = {
  hn: { name: 'Công ty CP Vận tải Basis – Chi nhánh Hà Nội', taxCode: '0109876543-001', address: '18 Phạm Hùng, Nam Từ Liêm, Hà Nội', series: '1C26TAA' },
  hcm: { name: 'Công ty CP Vận tải Basis – Chi nhánh TP.HCM', taxCode: '0109876543-002', address: '25 Nguyễn Văn Linh, Quận 7, TP.HCM', series: '1C26TBB' },
  hp: { name: 'Công ty CP Vận tải Basis – Kho Đình Vũ', taxCode: '0109876543-003', address: 'KCN Đình Vũ, Hải An, Hải Phòng', series: '1C26TCC' },
};

/** The signed-in accountant (header avatar "NV"). */
export const CURRENT_USER = 'Nguyễn Thị Vân';
const ACCOUNTANT_2 = 'Trần Minh Đức';

/** First month with data; earlier months have no ledger. */
export const LEDGER_START = '2026-08';

/** Receivable balance per customer at the start of `LEDGER_START` (before any invoice here); negative = customer paid in advance. */
export const OPENING_BALANCES: Record<string, number> = { c4: -2_000_000 };

/** Periods already reconciled: `tenantId:YYYY-MM`. */
export const RECONCILED: Record<string, AuditEntry> = {
  'hn:2026-10': { id: 'rec-hn-2026-10', at: '2026-11-04T09:15:00+07:00', actor: ACCOUNTANT_2, action: 'Đối soát công nợ kỳ 10/2026', detail: '5 khách hàng' },
  'hn:2026-11': { id: 'rec-hn-2026-11', at: '2026-12-03T10:30:00+07:00', actor: CURRENT_USER, action: 'Đối soát công nợ kỳ 11/2026', detail: '5 khách hàng' },
  'hcm:2026-11': { id: 'rec-hcm-2026-11', at: '2026-12-04T08:45:00+07:00', actor: CURRENT_USER, action: 'Đối soát công nợ kỳ 11/2026', detail: '2 khách hàng' },
};

interface LineSeed {
  service: string;
  unit?: string;
  qty: number;
  unitPrice: number;
  shipmentId?: string;
}

interface Seed {
  id: string;
  tenantId: string;
  number?: string;
  customerId: string;
  date: string;
  /** Payment term in days. */
  term: number;
  vatRate: number;
  lines: LineSeed[];
  payments?: Omit<Payment, 'id'>[];
  status: StoredInvoiceStatus;
  voidReason?: string;
  voidedAt?: string;
}

/** A transport line for a shipment of the mock data set. */
function trip(shipmentId: string, unitPrice: number): LineSeed {
  const s = SHIPMENTS.find((x) => x.id === shipmentId)!;
  return { service: `Vận chuyển ${s.code} · ${s.cargo}`, unit: 'Chuyến', qty: 1, unitPrice, shipmentId };
}
const loading = (qty: number, unitPrice: number): LineSeed => ({ service: 'Phí bốc xếp', unit: 'Lần', qty, unitPrice });

const fmt = (n: number) => `${new Intl.NumberFormat('vi-VN').format(n)} ₫`;

function build(s: Seed): Invoice {
  const customer = CUSTOMERS.find((c) => c.id === s.customerId)!;
  const series = SELLERS[s.tenantId].series;
  const lines = s.lines.map((l, i) => ({ id: `${s.id}-l${i + 1}`, service: l.service, unit: l.unit ?? 'Chuyến', qty: l.qty, unitPrice: l.unitPrice, shipmentId: l.shipmentId }));
  const subtotal = lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
  const vat = Math.round(subtotal * s.vatRate);
  const payments = (s.payments ?? []).map((p, i) => ({ ...p, id: `${s.id}-p${i + 1}` }));
  const events: AuditEntry[] = [];
  const add = (at: string, actor: string, action: string, detail?: string) => events.push({ id: `${s.id}-a${events.length + 1}`, at, actor, action, detail, invoiceId: s.id });
  add(`${s.date}T08:30:00+07:00`, ACCOUNTANT_2, 'Lập hoá đơn nháp', `${customer.name} · ${fmt(subtotal + vat)}`);
  if (s.number) add(`${s.date}T09:00:00+07:00`, CURRENT_USER, `Phát hành hoá đơn ${s.number} · ${series}`);
  for (const p of payments) add(p.at, CURRENT_USER, `Ghi nhận thanh toán ${fmt(p.amount)}`, [p.method, p.reference].filter(Boolean).join(' · '));
  if (s.status === 'void') add(s.voidedAt ?? `${s.date}T16:00:00+07:00`, CURRENT_USER, 'Huỷ hoá đơn', s.voidReason);
  return {
    id: s.id,
    tenantId: s.tenantId,
    number: s.number ?? '',
    series,
    customerId: customer.id,
    customerName: customer.name,
    customerTaxCode: customer.taxCode,
    customerAddress: customer.address,
    date: s.date,
    dueDate: addDays(s.date, s.term),
    vatRate: s.vatRate,
    lines,
    subtotal,
    vat,
    total: subtotal + vat,
    payments,
    status: s.status,
    voidReason: s.voidReason,
    events,
  };
}

const at = (day: string, time = '10:00') => `${day}T${time}:00+07:00`;

const SEEDS: Seed[] = [
  // Hà Nội
  { id: 'inv-h1', tenantId: 'hn', number: '0001198', customerId: 'c5', date: '2026-08-09', term: 30, vatRate: 0.08, status: 'partial',
    lines: [{ service: 'Vận chuyển xi măng bao Kim Bảng – Hà Nội', qty: 4, unitPrice: 6_500_000 }, loading(4, 500_000)],
    payments: [{ at: at('2026-09-20'), amount: 10_000_000, method: 'Chuyển khoản', reference: 'UNC 0920-118' }] },
  { id: 'inv-h2', tenantId: 'hn', number: '0001201', customerId: 'c3', date: '2026-09-15', term: 15, vatRate: 0.08, status: 'partial',
    lines: [{ service: 'Vận chuyển thực phẩm Hà Nội – Thanh Hoá', qty: 3, unitPrice: 5_000_000 }],
    payments: [{ at: at('2026-10-15'), amount: 6_200_000, method: 'Chuyển khoản', reference: 'UNC 1015-042' }] },
  { id: 'inv-h3', tenantId: 'hn', number: '0001205', customerId: 'c1', date: '2026-10-05', term: 30, vatRate: 0.08, status: 'paid',
    lines: [{ service: 'Vận chuyển thép Phố Nối – Cảng Hải Phòng', qty: 6, unitPrice: 7_200_000 }, loading(6, 800_000)],
    payments: [{ at: at('2026-11-03'), amount: 51_840_000, method: 'Chuyển khoản', reference: 'UNC 1103-007' }] },
  { id: 'inv-h4', tenantId: 'hn', number: '0001208', customerId: 'c2', date: '2026-10-12', term: 15, vatRate: 0.1, status: 'partial',
    lines: [{ service: 'Vận chuyển linh kiện Thăng Long – Bắc Ninh', qty: 5, unitPrice: 4_500_000 }],
    payments: [{ at: at('2026-11-20'), amount: 10_000_000, method: 'Chuyển khoản', reference: 'UNC 1120-031' }] },
  { id: 'inv-h5', tenantId: 'hn', number: '0001210', customerId: 'c4', date: '2026-10-20', term: 30, vatRate: 0.08, status: 'paid',
    lines: [{ service: 'Vận chuyển bao bì Quang Minh – Long Biên', qty: 3, unitPrice: 3_000_000 }],
    payments: [{ at: at('2026-10-28'), amount: 9_720_000, method: 'Tiền mặt', reference: 'PT 1028-005' }] },
  { id: 'inv-h6', tenantId: 'hn', number: '0001214', customerId: 'c1', date: '2026-11-06', term: 30, vatRate: 0.08, status: 'paid',
    lines: [{ service: 'Vận chuyển thép Phố Nối – Cảng Hải Phòng', qty: 5, unitPrice: 7_500_000 }, loading(5, 800_000)],
    payments: [{ at: at('2026-12-05', '15:20'), amount: 44_820_000, method: 'Chuyển khoản', reference: 'UNC 1205-012' }] },
  { id: 'inv-h7', tenantId: 'hn', number: '0001217', customerId: 'c3', date: '2026-11-18', term: 15, vatRate: 0.08, status: 'unpaid',
    lines: [{ service: 'Vận chuyển thực phẩm Long Biên – Thanh Hoá', qty: 4, unitPrice: 5_800_000 }, loading(4, 600_000)] },
  { id: 'inv-h8', tenantId: 'hn', number: '0001219', customerId: 'c2', date: '2026-11-25', term: 30, vatRate: 0.1, status: 'partial',
    lines: [{ service: 'Vận chuyển linh kiện Thăng Long – Bắc Ninh', qty: 4, unitPrice: 4_200_000 }],
    payments: [{ at: at('2026-12-08', '11:05'), amount: 8_000_000, method: 'Chuyển khoản', reference: 'UNC 1208-020' }] },
  { id: 'inv-h13', tenantId: 'hn', number: '0001220', customerId: 'c1', date: '2026-12-01', term: 30, vatRate: 0.08, status: 'void',
    lines: [{ service: 'Vận chuyển thép Phố Nối – Long Biên', qty: 1, unitPrice: 7_000_000 }],
    voidReason: 'Sai thông tin người mua', voidedAt: at('2026-12-02', '09:40') },
  { id: 'inv-h9', tenantId: 'hn', number: '0001221', customerId: 'c1', date: '2026-12-08', term: 30, vatRate: 0.08, status: 'unpaid',
    lines: [trip('s1', 7_800_000), trip('s4', 12_500_000), trip('s7', 2_600_000), loading(3, 800_000)] },
  { id: 'inv-h10', tenantId: 'hn', number: '0001222', customerId: 'c2', date: '2026-12-08', term: 15, vatRate: 0.1, status: 'paid',
    lines: [trip('s2', 5_600_000), trip('s6', 2_400_000)],
    payments: [{ at: at('2026-12-09', '16:30'), amount: 8_800_000, method: 'Chuyển khoản', reference: 'UNC 1209-044' }] },
  { id: 'inv-h11', tenantId: 'hn', number: '0001223', customerId: 'c3', date: '2026-12-09', term: 15, vatRate: 0.08, status: 'unpaid',
    lines: [trip('s3', 9_200_000), loading(1, 600_000)] },
  { id: 'inv-h12', tenantId: 'hn', customerId: 'c4', date: '2026-12-10', term: 30, vatRate: 0.08, status: 'draft',
    lines: [trip('s9', 4_200_000), loading(1, 500_000)] },
  // TP.HCM
  { id: 'inv-m1', tenantId: 'hcm', number: '0000412', customerId: 'c7', date: '2026-10-15', term: 30, vatRate: 0.1, status: 'paid',
    lines: [{ service: 'Vận chuyển hạt nhựa Vĩnh Lộc – Sóng Thần', qty: 2, unitPrice: 6_000_000 }],
    payments: [{ at: at('2026-11-10'), amount: 13_200_000, method: 'Chuyển khoản', reference: 'UNC 1110-009' }] },
  { id: 'inv-m2', tenantId: 'hcm', number: '0000418', customerId: 'c6', date: '2026-11-10', term: 30, vatRate: 0.08, status: 'unpaid',
    lines: [{ service: 'Vận chuyển cà phê Tân Tạo – Cát Lái', qty: 3, unitPrice: 4_800_000 }] },
  { id: 'inv-m3', tenantId: 'hcm', number: '0000421', customerId: 'c7', date: '2026-11-20', term: 15, vatRate: 0.1, status: 'partial',
    lines: [{ service: 'Vận chuyển hạt nhựa Vĩnh Lộc – Sóng Thần', qty: 2, unitPrice: 5_500_000 }],
    payments: [{ at: at('2026-12-06', '14:00'), amount: 5_000_000, method: 'Chuyển khoản', reference: 'UNC 1206-017' }] },
  { id: 'inv-m4', tenantId: 'hcm', number: '0000425', customerId: 'c6', date: '2026-12-08', term: 30, vatRate: 0.08, status: 'unpaid',
    lines: [trip('s21', 4_800_000)] },
  // Hải Phòng
  { id: 'inv-p1', tenantId: 'hp', number: '0000058', customerId: 'c8', date: '2026-11-28', term: 30, vatRate: 0.08, status: 'unpaid',
    lines: [{ service: 'Vận chuyển container Đình Vũ – VSIP', unit: 'Container', qty: 1, unitPrice: 9_500_000 }] },
];

export const INVOICES: Invoice[] = SEEDS.map(build);

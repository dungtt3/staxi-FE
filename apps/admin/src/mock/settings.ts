/** Tenant settings, one form per group. */
export type SettingsGroup = 'branch' | 'operations' | 'accounting' | 'notifications';

export interface BranchSettings {
  name: string;
  address: string;
  phone: string;
  email: string;
}

export interface OperationsSettings {
  /** Speed alert threshold, 30–150 km/h. */
  speedLimitKmh: number;
  /** Assign the nearest free vehicle to new shipments. */
  autoAssign: boolean;
  /** Drivers must attach a delivery photo. */
  requireProofPhoto: boolean;
}

export interface AccountingSettings {
  /** Default VAT rate in percent: 0, 5, 8 or 10. */
  vatRate: number;
  /** Default payment term in days, 0–120. */
  dueDays: number;
  /** Ký hiệu hoá đơn, e.g. `1C26TAA`. */
  invoiceSeries: string;
}

export interface NotificationSettings {
  /** Address that receives the alerts. */
  email: string;
  notifyIncident: boolean;
  notifyOverdue: boolean;
  dailyDigest: boolean;
}

export interface TenantSettings {
  branch: BranchSettings;
  operations: OperationsSettings;
  accounting: AccountingSettings;
  notifications: NotificationSettings;
}

/** One saved field change: who, which field, old → new, when (tenant-zone ISO). */
export interface SettingsChange {
  id: string;
  tenantId: string;
  group: SettingsGroup;
  field: string;
  /** Field label at the time of the change. */
  label: string;
  /** Values as shown (formatted). */
  from: string;
  to: string;
  at: string;
  actor: string;
}

export const SETTINGS: Record<string, TenantSettings> = {
  hn: {
    branch: { name: 'Chi nhánh Hà Nội', address: '18 Phạm Hùng, Nam Từ Liêm, Hà Nội', phone: '02437771234', email: 'hanoi@basis.vn' },
    operations: { speedLimitKmh: 80, autoAssign: false, requireProofPhoto: true },
    accounting: { vatRate: 8, dueDays: 30, invoiceSeries: '1C26TAA' },
    notifications: { email: 'dieuphoi.hn@basis.vn', notifyIncident: true, notifyOverdue: true, dailyDigest: false },
  },
  hcm: {
    branch: { name: 'Chi nhánh TP.HCM', address: '25 Nguyễn Văn Linh, Quận 7, TP.HCM', phone: '02837775678', email: 'hcm@basis.vn' },
    operations: { speedLimitKmh: 70, autoAssign: true, requireProofPhoto: true },
    accounting: { vatRate: 8, dueDays: 30, invoiceSeries: '1C26TBB' },
    notifications: { email: 'dieuphoi.hcm@basis.vn', notifyIncident: true, notifyOverdue: false, dailyDigest: true },
  },
  hp: {
    branch: { name: 'Kho Đình Vũ – Hải Phòng', address: 'KCN Đình Vũ, Hải An, Hải Phòng', phone: '02253779012', email: 'dinhvu@basis.vn' },
    operations: { speedLimitKmh: 60, autoAssign: false, requireProofPhoto: false },
    accounting: { vatRate: 10, dueDays: 15, invoiceSeries: '1C26TCC' },
    notifications: { email: 'kho.dinhvu@basis.vn', notifyIncident: true, notifyOverdue: true, dailyDigest: false },
  },
};

export const SETTINGS_HISTORY: SettingsChange[] = [
  { id: 'sc-hn-1', tenantId: 'hn', group: 'operations', field: 'speedLimitKmh', label: 'Ngưỡng cảnh báo tốc độ', from: '90 km/h', to: '80 km/h', at: '2026-11-20T09:12:00+07:00', actor: 'Trần Minh Đức' },
  { id: 'sc-hn-2', tenantId: 'hn', group: 'accounting', field: 'dueDays', label: 'Hạn thanh toán mặc định', from: '15 ngày', to: '30 ngày', at: '2026-12-02T16:40:00+07:00', actor: 'Nguyễn Thị Vân' },
  { id: 'sc-hcm-1', tenantId: 'hcm', group: 'notifications', field: 'dailyDigest', label: 'Bản tin hằng ngày', from: 'Tắt', to: 'Bật', at: '2026-12-01T08:05:00+07:00', actor: 'Nguyễn Thị Vân' },
];

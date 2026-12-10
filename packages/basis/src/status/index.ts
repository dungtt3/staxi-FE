import type { BadgeProps } from 'antd';

/** One status of a domain object: always shown as a word plus a colour, never colour alone. */
export interface StatusDef {
  label: string;
  /** antd Badge `status`. */
  badge: NonNullable<BadgeProps['status']>;
  /** Marker / dot colour (antd default palette). */
  color: string;
}

export type LiveStatus = 'running' | 'idle' | 'parked' | 'speeding' | 'offline';
/** Live state of a vehicle on the map. `offline` is drawn as a hollow marker. */
export const LIVE_STATUS: Record<LiveStatus, StatusDef> = {
  running: { label: 'Đang chạy', badge: 'success', color: '#52c41a' },
  idle: { label: 'Dừng nổ máy', badge: 'warning', color: '#faad14' },
  parked: { label: 'Đỗ', badge: 'default', color: '#8c8c8c' },
  speeding: { label: 'Quá tốc độ', badge: 'error', color: '#ff4d4f' },
  offline: { label: 'Mất tín hiệu', badge: 'default', color: '#bfbfbf' },
};

export type AssetStatus = 'active' | 'maintenance' | 'inactive';
/** Vehicle as an asset in the catalog. */
export const ASSET_STATUS: Record<AssetStatus, StatusDef> = {
  active: { label: 'Hoạt động', badge: 'success', color: '#52c41a' },
  maintenance: { label: 'Bảo dưỡng', badge: 'warning', color: '#faad14' },
  inactive: { label: 'Ngừng', badge: 'default', color: '#8c8c8c' },
};

export type DriverStatus = 'available' | 'onTrip' | 'off';
/** Driver availability in the catalog and on shipments. */
export const DRIVER_STATUS: Record<DriverStatus, StatusDef> = {
  available: { label: 'Sẵn sàng', badge: 'success', color: '#52c41a' },
  onTrip: { label: 'Đang chạy', badge: 'processing', color: '#1677ff' },
  off: { label: 'Nghỉ', badge: 'default', color: '#8c8c8c' },
};

export type ShipmentStatus = 'pending' | 'assigned' | 'inTransit' | 'delivered' | 'incident' | 'cancelled';
export const SHIPMENT_STATUS: Record<ShipmentStatus, StatusDef> = {
  pending: { label: 'Chờ xử lý', badge: 'default', color: '#8c8c8c' },
  assigned: { label: 'Đã gán xe', badge: 'processing', color: '#1677ff' },
  inTransit: { label: 'Đang vận chuyển', badge: 'processing', color: '#1677ff' },
  delivered: { label: 'Đã giao', badge: 'success', color: '#52c41a' },
  incident: { label: 'Sự cố', badge: 'error', color: '#ff4d4f' },
  cancelled: { label: 'Đã huỷ', badge: 'default', color: '#8c8c8c' },
};

export type InvoiceStatus = 'draft' | 'unpaid' | 'partial' | 'paid' | 'overdue' | 'void';
export const INVOICE_STATUS: Record<InvoiceStatus, StatusDef> = {
  draft: { label: 'Nháp', badge: 'default', color: '#8c8c8c' },
  unpaid: { label: 'Chưa thanh toán', badge: 'warning', color: '#faad14' },
  partial: { label: 'Thanh toán một phần', badge: 'warning', color: '#faad14' },
  paid: { label: 'Đã thanh toán', badge: 'success', color: '#52c41a' },
  overdue: { label: 'Quá hạn', badge: 'error', color: '#ff4d4f' },
  void: { label: 'Đã huỷ', badge: 'default', color: '#8c8c8c' },
};

export type WalletTxStatus = 'success' | 'processing' | 'failed';
export const WALLET_TX_STATUS: Record<WalletTxStatus, StatusDef> = {
  success: { label: 'Thành công', badge: 'success', color: '#52c41a' },
  processing: { label: 'Đang xử lý', badge: 'processing', color: '#1677ff' },
  failed: { label: 'Thất bại', badge: 'error', color: '#ff4d4f' },
};

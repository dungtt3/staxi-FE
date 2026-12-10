import type { DriverStatus } from '@staxi/basis';

export interface Driver {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  /** Số giấy phép lái xe (12 digits). */
  licenseNo: string;
  licenseClass: string;
  /** ISO date the licence expires. */
  licenseExpiry: string;
  /** Default vehicle (id from `mock/vehicles`). */
  vehicleId?: string;
  status: DriverStatus;
  updatedAt: string;
}

export const LICENSE_CLASSES = ['B2', 'C', 'D', 'E', 'FC'];

const now = '2026-12-10T14:05:12+07:00';
export const DRIVERS: Driver[] = [
  { id: 'd1', tenantId: 'hn', name: 'Nguyễn Văn An', phone: '0912000111', licenseNo: '010123456789', licenseClass: 'C', licenseExpiry: '2029-05-20', vehicleId: 'v1', status: 'onTrip', updatedAt: now },
  { id: 'd2', tenantId: 'hn', name: 'Trần Văn Bình', phone: '0912000222', licenseNo: '010123456790', licenseClass: 'FC', licenseExpiry: '2027-01-15', vehicleId: 'v2', status: 'onTrip', updatedAt: now },
  { id: 'd3', tenantId: 'hn', name: 'Lê Thị Cúc', phone: '0912000333', licenseNo: '010123456791', licenseClass: 'B2', licenseExpiry: '2030-09-01', vehicleId: 'v3', status: 'available', updatedAt: now },
  { id: 'd4', tenantId: 'hn', name: 'Phạm Minh Đức', phone: '0912000444', licenseNo: '010123456792', licenseClass: 'C', licenseExpiry: '2028-03-12', vehicleId: 'v4', status: 'available', updatedAt: now },
  { id: 'd5', tenantId: 'hn', name: 'Hoàng Văn Em', phone: '0912000555', licenseNo: '010123456793', licenseClass: 'FC', licenseExpiry: '2026-12-31', vehicleId: 'v5', status: 'onTrip', updatedAt: now },
  { id: 'd6', tenantId: 'hn', name: 'Vũ Thị Giang', phone: '0912000666', licenseNo: '010123456794', licenseClass: 'B2', licenseExpiry: '2031-07-07', vehicleId: 'v7', status: 'onTrip', updatedAt: now },
  { id: 'd7', tenantId: 'hn', name: 'Đỗ Văn Hải', phone: '0912000777', licenseNo: '010123456795', licenseClass: 'E', licenseExpiry: '2028-11-30', vehicleId: 'v8', status: 'off', updatedAt: now },
  { id: 'd8', tenantId: 'hcm', name: 'Ngô Thanh Phong', phone: '0903000111', licenseNo: '790123456789', licenseClass: 'C', licenseExpiry: '2029-02-28', vehicleId: 'v9', status: 'onTrip', updatedAt: now },
  { id: 'd9', tenantId: 'hcm', name: 'Lâm Văn Quý', phone: '0903000222', licenseNo: '790123456790', licenseClass: 'FC', licenseExpiry: '2027-08-15', vehicleId: 'v10', status: 'off', updatedAt: now },
];

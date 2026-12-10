import type { AssetStatus, LiveStatus } from '@staxi/basis';

export interface Vehicle {
  id: string;
  tenantId: string;
  plate: string;
  type: string;
  capacityKg: number;
  driver?: string;
  status: AssetStatus;
  gpsImei?: string;
  updatedAt: string;
}

export interface LivePosition {
  id: string;
  plate: string;
  driver?: string;
  lat: number;
  lng: number;
  status: LiveStatus;
  speedKmh: number;
  place: string;
  updatedAt: string;
}

export const VEHICLE_TYPES = ['Van 1,5 tấn', 'Tải 3,5 tấn', 'Tải 8 tấn', 'Tải 15 tấn', 'Container 40ft'];

const now = '2026-12-10T14:05:12+07:00';
export const VEHICLES: Vehicle[] = [
  { id: 'v1', tenantId: 'hn', plate: '29H-123.45', type: 'Tải 8 tấn', capacityKg: 8000, driver: 'Nguyễn Văn An', status: 'active', gpsImei: '356938035643809', updatedAt: now },
  { id: 'v2', tenantId: 'hn', plate: '29C-678.90', type: 'Tải 15 tấn', capacityKg: 15000, driver: 'Trần Văn Bình', status: 'active', updatedAt: now },
  { id: 'v3', tenantId: 'hn', plate: '30F-456.12', type: 'Van 1,5 tấn', capacityKg: 1500, driver: 'Lê Thị Cúc', status: 'active', updatedAt: now },
  { id: 'v4', tenantId: 'hn', plate: '29H-246.80', type: 'Tải 8 tấn', capacityKg: 8000, driver: 'Phạm Minh Đức', status: 'active', updatedAt: now },
  { id: 'v5', tenantId: 'hn', plate: '29C-135.79', type: 'Container 40ft', capacityKg: 30000, driver: 'Hoàng Văn Em', status: 'active', updatedAt: now },
  { id: 'v6', tenantId: 'hn', plate: '30E-864.20', type: 'Tải 3,5 tấn', capacityKg: 3500, status: 'maintenance', updatedAt: now },
  { id: 'v7', tenantId: 'hn', plate: '29H-975.31', type: 'Van 1,5 tấn', capacityKg: 1500, driver: 'Vũ Thị Giang', status: 'active', updatedAt: now },
  { id: 'v8', tenantId: 'hn', plate: '29C-112.23', type: 'Tải 15 tấn', capacityKg: 15000, driver: 'Đỗ Văn Hải', status: 'inactive', updatedAt: now },
  { id: 'v9', tenantId: 'hcm', plate: '51D-246.13', type: 'Tải 8 tấn', capacityKg: 8000, driver: 'Ngô Thanh Phong', status: 'active', updatedAt: now },
  { id: 'v10', tenantId: 'hcm', plate: '51C-777.02', type: 'Container 40ft', capacityKg: 30000, driver: 'Lâm Văn Quý', status: 'maintenance', updatedAt: now },
];

const live: Record<string, Pick<LivePosition, 'lat' | 'lng' | 'status' | 'speedKmh' | 'place'>> = {
  v1: { lat: 21.0461, lng: 105.9446, status: 'running', speedKmh: 52, place: 'QL5, Gia Lâm' },
  v2: { lat: 20.9741, lng: 106.0702, status: 'speeding', speedKmh: 86, place: 'Cao tốc HN–HP km 22' },
  v3: { lat: 21.0432, lng: 105.8721, status: 'idle', speedKmh: 0, place: 'Kho Long Biên' },
  v4: { lat: 21.0285, lng: 105.7781, status: 'parked', speedKmh: 0, place: 'Bãi Mỹ Đình' },
  v5: { lat: 20.8648, lng: 106.6177, status: 'running', speedKmh: 64, place: 'QL10, An Dương' },
  v6: { lat: 20.9442, lng: 105.8457, status: 'offline', speedKmh: 0, place: 'Xưởng Thanh Trì' },
  v7: { lat: 21.0476, lng: 105.7845, status: 'running', speedKmh: 38, place: 'Phạm Văn Đồng' },
  v8: { lat: 20.9714, lng: 105.7788, status: 'parked', speedKmh: 0, place: 'Bãi Hà Đông' },
  v9: { lat: 10.8231, lng: 106.6297, status: 'running', speedKmh: 41, place: 'Quận Tân Bình' },
  v10: { lat: 10.7626, lng: 106.6602, status: 'offline', speedKmh: 0, place: 'Cảng Cát Lái' },
};

export const LIVE_POSITIONS: LivePosition[] = VEHICLES.map((v) => ({ id: v.id, plate: v.plate, driver: v.driver, updatedAt: now, ...live[v.id] }));

import type { ShipmentStatus } from '@staxi/basis';
import dayjs from 'dayjs';
import { CUSTOMERS } from './customers';
import { VEHICLES } from './vehicles';

/** One step in a shipment's journey; `status` is the state the shipment entered (colour of the Timeline dot). */
export interface ShipmentEvent {
  id: string;
  at: string;
  status: ShipmentStatus;
  title: string;
  description?: string;
}

export interface Shipment {
  id: string;
  tenantId: string;
  /** `SHP-2026-000318`. */
  code: string;
  customerId: string;
  customerName: string;
  cargo: string;
  weightKg: number;
  pickup: string;
  dropoff: string;
  /** Planned pick-up time. */
  plannedAt: string;
  /** Promised delivery time (on-time rate is measured against it). */
  dueAt: string;
  status: ShipmentStatus;
  vehicleId?: string;
  plate?: string;
  driverName?: string;
  deliveredAt?: string;
  /** Incident or cancellation note. */
  note?: string;
  /** Proof of delivery recorded by the driver app. */
  pod?: ProofOfDelivery;
  createdAt: string;
  events: ShipmentEvent[];
}

/** Proof of delivery: who received the goods, photos (data URLs) and a note. */
export interface ProofOfDelivery {
  receiverName: string;
  photos: string[];
  note?: string;
}

/** "Today" of the mock data set (matches the vehicles' last update). */
export const MOCK_TODAY = '2026-12-10T14:05:12+07:00';

interface Seed {
  id: string;
  tenantId: string;
  code: string;
  customerId: string;
  cargo: string;
  weightKg: number;
  pickup: string;
  dropoff: string;
  plannedAt: string;
  hours: number;
  status: ShipmentStatus;
  vehicleId?: string;
  deliveredAt?: string;
  note?: string;
}

const TENANT_OFFSET_MS = 7 * 3_600_000;
/** ISO time in the tenants' zone (UTC+7), independent of the machine's time zone. */
export function tenantIso(value: dayjs.ConfigType): string {
  return `${new Date(dayjs(value).valueOf() + TENANT_OFFSET_MS).toISOString().slice(0, 19)}+07:00`;
}
/** Calendar day `YYYY-MM-DD` of a tenant-zone ISO string (no local-zone conversion). */
export const tenantDay = (iso: string) => iso.slice(0, 10);
/** `2026-12-10T08:41:16+07:00` → `10/12/2026 08:41`, read in the tenant zone (independent of the machine zone). */
export const tenantDateTime = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 16)}`;
/** `YYYY-MM-DD` plus `n` days, computed on the date string alone. */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

const t = tenantIso;

function build(s: Seed): Shipment {
  const customer = CUSTOMERS.find((c) => c.id === s.customerId)!;
  const vehicle = s.vehicleId ? VEHICLES.find((v) => v.id === s.vehicleId) : undefined;
  const planned = dayjs(s.plannedAt);
  const createdAt = t(planned.subtract(18, 'hour').toISOString());
  const events: ShipmentEvent[] = [{ id: `${s.id}-e1`, at: createdAt, status: 'pending', title: 'Tạo chuyến', description: `${customer.name} · ${s.cargo}` }];
  const add = (at: string, status: ShipmentStatus, title: string, description?: string) => events.push({ id: `${s.id}-e${events.length + 1}`, at, status, title, description });
  if (s.status === 'cancelled') add(t(planned.subtract(3, 'hour').toISOString()), 'cancelled', 'Huỷ chuyến', s.note);
  if (vehicle && s.status !== 'pending' && s.status !== 'cancelled') add(t(planned.subtract(2, 'hour').toISOString()), 'assigned', `Gán xe ${vehicle.plate}`, vehicle.driver && `Tài xế ${vehicle.driver}`);
  if (['inTransit', 'delivered', 'incident'].includes(s.status)) add(t(s.plannedAt), 'inTransit', 'Đã lấy hàng', s.pickup);
  if (s.status === 'incident') add(t(planned.add(3, 'hour').toISOString()), 'incident', 'Báo sự cố', s.note);
  if (s.status === 'delivered' && s.deliveredAt) add(t(s.deliveredAt), 'delivered', 'Đã giao hàng', s.dropoff);
  return {
    id: s.id,
    tenantId: s.tenantId,
    code: s.code,
    customerId: customer.id,
    customerName: customer.name,
    cargo: s.cargo,
    weightKg: s.weightKg,
    pickup: s.pickup,
    dropoff: s.dropoff,
    plannedAt: t(s.plannedAt),
    dueAt: t(planned.add(s.hours, 'hour').toISOString()),
    status: s.status,
    vehicleId: s.status === 'pending' || s.status === 'cancelled' ? undefined : vehicle?.id,
    plate: s.status === 'pending' || s.status === 'cancelled' ? undefined : vehicle?.plate,
    driverName: s.status === 'pending' || s.status === 'cancelled' ? undefined : vehicle?.driver,
    deliveredAt: s.deliveredAt && t(s.deliveredAt),
    note: s.note,
    createdAt,
    events,
  };
}

const KHO_LB = 'Kho Long Biên, 2 Nguyễn Văn Linh, Hà Nội';
const KCN_TL = 'KCN Thăng Long, Đông Anh, Hà Nội';
const CANG_HP = 'Cảng Hải Phòng, Lê Thánh Tông, Ngô Quyền';
const KCN_PN = 'KCN Phố Nối A, Văn Lâm, Hưng Yên';
const BN = 'KCN Yên Phong, Bắc Ninh';
const KCN_QM = 'KCN Quang Minh, Mê Linh, Hà Nội';

const SEEDS: Seed[] = [
  { id: 's1', tenantId: 'hn', code: 'SHP-2026-000307', customerId: 'c1', cargo: 'Thép cuộn', weightKg: 7800, pickup: KCN_PN, dropoff: CANG_HP, plannedAt: '2026-12-04T08:00:00+07:00', hours: 9, status: 'delivered', vehicleId: 'v1', deliveredAt: '2026-12-04T15:10:00+07:00' },
  { id: 's2', tenantId: 'hn', code: 'SHP-2026-000308', customerId: 'c2', cargo: 'Linh kiện điện tử', weightKg: 12500, pickup: KCN_TL, dropoff: BN, plannedAt: '2026-12-05T07:30:00+07:00', hours: 4, status: 'delivered', vehicleId: 'v2', deliveredAt: '2026-12-05T13:20:00+07:00' },
  { id: 's3', tenantId: 'hn', code: 'SHP-2026-000309', customerId: 'c3', cargo: 'Thực phẩm đóng hộp', weightKg: 6200, pickup: KHO_LB, dropoff: '58 Lê Lợi, TP. Thanh Hoá', plannedAt: '2026-12-06T09:00:00+07:00', hours: 8, status: 'delivered', vehicleId: 'v4', deliveredAt: '2026-12-06T16:05:00+07:00' },
  { id: 's4', tenantId: 'hn', code: 'SHP-2026-000310', customerId: 'c1', cargo: 'Thép tấm', weightKg: 26000, pickup: KCN_PN, dropoff: CANG_HP, plannedAt: '2026-12-07T08:00:00+07:00', hours: 8, status: 'delivered', vehicleId: 'v5', deliveredAt: '2026-12-07T14:40:00+07:00' },
  { id: 's5', tenantId: 'hn', code: 'SHP-2026-000311', customerId: 'c4', cargo: 'Thùng carton', weightKg: 2800, pickup: KCN_QM, dropoff: KHO_LB, plannedAt: '2026-12-07T13:00:00+07:00', hours: 3, status: 'cancelled', note: 'Khách huỷ đơn' },
  { id: 's6', tenantId: 'hn', code: 'SHP-2026-000312', customerId: 'c2', cargo: 'Màn hình LCD', weightKg: 1200, pickup: KCN_TL, dropoff: '12 Trần Phú, Hà Đông, Hà Nội', plannedAt: '2026-12-08T07:00:00+07:00', hours: 3, status: 'delivered', vehicleId: 'v3', deliveredAt: '2026-12-08T09:35:00+07:00' },
  { id: 's7', tenantId: 'hn', code: 'SHP-2026-000313', customerId: 'c1', cargo: 'Thép hình', weightKg: 1400, pickup: KCN_PN, dropoff: KHO_LB, plannedAt: '2026-12-08T10:00:00+07:00', hours: 2, status: 'delivered', vehicleId: 'v7', deliveredAt: '2026-12-08T12:45:00+07:00' },
  { id: 's8', tenantId: 'hn', code: 'SHP-2026-000314', customerId: 'c3', cargo: 'Gạo bao 50 kg', weightKg: 14000, pickup: KHO_LB, dropoff: 'Chợ đầu mối Hoà Khánh, Đà Nẵng', plannedAt: '2026-12-09T06:30:00+07:00', hours: 20, status: 'incident', vehicleId: 'v2', note: 'Nổ lốp tại QL1A km 312, đang chờ cứu hộ' },
  { id: 's9', tenantId: 'hn', code: 'SHP-2026-000315', customerId: 'c4', cargo: 'Bao bì nhựa', weightKg: 5400, pickup: KCN_QM, dropoff: BN, plannedAt: '2026-12-09T09:00:00+07:00', hours: 4, status: 'delivered', vehicleId: 'v4', deliveredAt: '2026-12-09T12:20:00+07:00' },
  { id: 's10', tenantId: 'hn', code: 'SHP-2026-000316', customerId: 'c1', cargo: 'Phôi thép', weightKg: 28000, pickup: KCN_PN, dropoff: 'Cảng Cái Lân, Hạ Long, Quảng Ninh', plannedAt: '2026-12-09T14:00:00+07:00', hours: 30, status: 'inTransit', vehicleId: 'v5' },
  { id: 's11', tenantId: 'hn', code: 'SHP-2026-000317', customerId: 'c2', cargo: 'Bo mạch', weightKg: 3100, pickup: KCN_TL, dropoff: CANG_HP, plannedAt: '2026-12-10T07:00:00+07:00', hours: 9, status: 'inTransit', vehicleId: 'v1' },
  { id: 's12', tenantId: 'hn', code: 'SHP-2026-000318', customerId: 'c3', cargo: 'Nước giải khát', weightKg: 1300, pickup: KHO_LB, dropoff: '45 Phạm Văn Đồng, Bắc Từ Liêm, Hà Nội', plannedAt: '2026-12-10T08:30:00+07:00', hours: 6, status: 'inTransit', vehicleId: 'v7' },
  { id: 's13', tenantId: 'hn', code: 'SHP-2026-000319', customerId: 'c4', cargo: 'Thùng carton', weightKg: 1100, pickup: KCN_QM, dropoff: KCN_TL, plannedAt: '2026-12-10T13:00:00+07:00', hours: 4, status: 'assigned', vehicleId: 'v3' },
  { id: 's14', tenantId: 'hn', code: 'SHP-2026-000320', customerId: 'c1', cargo: 'Thép cuộn', weightKg: 7500, pickup: KCN_PN, dropoff: BN, plannedAt: '2026-12-10T15:30:00+07:00', hours: 5, status: 'pending' },
  { id: 's15', tenantId: 'hn', code: 'SHP-2026-000321', customerId: 'c2', cargo: 'Linh kiện điện tử', weightKg: 900, pickup: KCN_TL, dropoff: '88 Láng Hạ, Đống Đa, Hà Nội', plannedAt: '2026-12-10T16:00:00+07:00', hours: 3, status: 'pending' },
  { id: 's21', tenantId: 'hcm', code: 'SHP-2026-000205', customerId: 'c6', cargo: 'Cà phê nhân', weightKg: 7200, pickup: 'KCN Tân Tạo, Bình Tân, TP.HCM', dropoff: 'Cảng Cát Lái, TP. Thủ Đức', plannedAt: '2026-12-08T08:00:00+07:00', hours: 4, status: 'delivered', vehicleId: 'v9', deliveredAt: '2026-12-08T11:30:00+07:00' },
  { id: 's22', tenantId: 'hcm', code: 'SHP-2026-000206', customerId: 'c7', cargo: 'Hạt nhựa', weightKg: 6800, pickup: 'KCN Vĩnh Lộc, Bình Chánh, TP.HCM', dropoff: 'KCN Sóng Thần, Dĩ An, Bình Dương', plannedAt: '2026-12-10T09:00:00+07:00', hours: 4, status: 'inTransit', vehicleId: 'v9' },
  { id: 's23', tenantId: 'hcm', code: 'SHP-2026-000207', customerId: 'c6', cargo: 'Hạt điều', weightKg: 4000, pickup: 'KCN Tân Tạo, Bình Tân, TP.HCM', dropoff: 'Cảng Cát Lái, TP. Thủ Đức', plannedAt: '2026-12-11T08:00:00+07:00', hours: 4, status: 'pending' },
  { id: 's31', tenantId: 'hp', code: 'SHP-2026-000102', customerId: 'c8', cargo: 'Container hàng khô', weightKg: 22000, pickup: 'Cảng Đình Vũ, Hải An, Hải Phòng', dropoff: 'KCN VSIP, Thuỷ Nguyên, Hải Phòng', plannedAt: '2026-12-10T10:00:00+07:00', hours: 3, status: 'pending' },
];

export const SHIPMENTS: Shipment[] = SEEDS.map(build);

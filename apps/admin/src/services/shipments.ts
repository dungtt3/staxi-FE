import type { AssetStatus, ShipmentStatus } from '@staxi/basis';
import dayjs from 'dayjs';
import { DRIVERS } from '../mock/drivers';
import { TENANTS } from '../mock/tenants';
import { addDays, MOCK_TODAY, SHIPMENTS, tenantDay, tenantIso, type ProofOfDelivery, type Shipment, type ShipmentEvent } from '../mock/shipments';
import { failOnSearch, requestId, ServiceError, wait } from './common';
import { findCustomer } from './customers';
import { findVehicle, vehiclesOf } from './vehicles';

/**
 * Shipment service. In-memory mock with latency; replace the bodies with API calls later and keep the signatures.
 * Searching for "loi" simulates a server error.
 */
export interface ShipmentQuery {
  tenantId: string;
  /** Code, customer, plate or driver. */
  search?: string;
  status?: ShipmentStatus | 'all';
  /** Planned pick-up date range, inclusive, `YYYY-MM-DD`. */
  from?: string;
  to?: string;
}

export interface NewShipment {
  tenantId: string;
  customerId: string;
  cargo: string;
  weightKg: number;
  pickup: string;
  dropoff: string;
  plannedAt: string;
  /** Hours from pick-up to the promised delivery. */
  hours: number;
}

/** Statuses in which a shipment can still be cancelled. */
export const CANCELLABLE: ShipmentStatus[] = ['pending', 'assigned', 'inTransit', 'incident'];

let store: Shipment[] = SHIPMENTS.map((s) => ({ ...s, events: [...s.events] }));

/** Test helper: restores the seed data. */
export function resetShipments(): void {
  store = SHIPMENTS.map((s) => ({ ...s, events: [...s.events] }));
}

const byPlannedDesc = (a: Shipment, b: Shipment) => b.plannedAt.localeCompare(a.plannedAt);

export async function listShipments(q: ShipmentQuery): Promise<Shipment[]> {
  await wait(500);
  failOnSearch(q.search);
  const search = q.search?.trim().toLowerCase() ?? '';
  return store
    .filter(
      (s) =>
        s.tenantId === q.tenantId &&
        (!q.status || q.status === 'all' || s.status === q.status) &&
        (!q.from || tenantDay(s.plannedAt) >= q.from) &&
        (!q.to || tenantDay(s.plannedAt) <= q.to) &&
        (!search || [s.code, s.customerName, s.plate ?? '', s.driverName ?? ''].some((f) => f.toLowerCase().includes(search))),
    )
    .sort(byPlannedDesc);
}

/** Current shipments of a tenant, without latency (for other mock services, e.g. reports). */
export function shipmentsOf(tenantId: string): Shipment[] {
  return store.filter((s) => s.tenantId === tenantId);
}

/** A shipment of the tenant, or `undefined` for an unknown id or another tenant's shipment. */
export async function getShipment(tenantId: string, id: string): Promise<Shipment | undefined> {
  await wait(400);
  const s = store.find((x) => x.id === id && x.tenantId === tenantId);
  return s && { ...s, events: [...s.events] };
}

function event(s: Shipment, status: ShipmentStatus, title: string, description?: string): ShipmentEvent {
  return { id: `${s.id}-e${s.events.length + 1}-${Date.now()}`, at: tenantIso(Date.now()), status, title, description };
}

function replace(next: Shipment): Shipment {
  store = store.map((s) => (s.id === next.id ? next : s));
  return next;
}

function nextCode(): string {
  const max = Math.max(0, ...store.map((s) => Number(s.code.slice(-6)) || 0));
  return `SHP-${MOCK_TODAY.slice(0, 4)}-${String(max + 1).padStart(6, '0')}`;
}

export async function createShipment(input: NewShipment): Promise<Shipment> {
  await wait(400);
  const customer = findCustomer(input.customerId);
  if (!customer || customer.tenantId !== input.tenantId) throw new ServiceError('Khách hàng không thuộc chi nhánh này', 422, requestId());
  const id = `s${Date.now()}`;
  const createdAt = tenantIso(Date.now());
  const created: Shipment = {
    id,
    tenantId: input.tenantId,
    code: nextCode(),
    customerId: customer.id,
    customerName: customer.name,
    cargo: input.cargo,
    weightKg: input.weightKg,
    pickup: input.pickup,
    dropoff: input.dropoff,
    plannedAt: tenantIso(input.plannedAt),
    dueAt: tenantIso(dayjs(input.plannedAt).add(input.hours, 'hour')),
    status: 'pending',
    createdAt,
    events: [{ id: `${id}-e1`, at: createdAt, status: 'pending', title: 'Tạo chuyến', description: `${customer.name} · ${input.cargo}` }],
  };
  store = [created, ...store];
  return created;
}

/** Assigns an active vehicle of the same tenant to a pending shipment. */
export async function assignVehicle(id: string, vehicleId: string): Promise<Shipment> {
  await wait(400);
  const s = store.find((x) => x.id === id);
  if (!s) throw new ServiceError('Không tìm thấy chuyến hàng', 404, requestId());
  if (s.status !== 'pending') throw new ServiceError(`Chuyến ${s.code} không còn chờ xử lý`, 409, requestId());
  const v = findVehicle(vehicleId);
  if (!v || v.tenantId !== s.tenantId || v.status !== 'active') throw new ServiceError('Xe không hoạt động hoặc không thuộc chi nhánh này', 422, requestId());
  const next: Shipment = { ...s, status: 'assigned', vehicleId: v.id, plate: v.plate, driverName: v.driver };
  next.events = [...s.events, event(s, 'assigned', `Gán xe ${v.plate}`, v.driver && `Tài xế ${v.driver}`)];
  return replace(next);
}

/** Cancels a shipment that is not delivered or already cancelled; the reason goes to the timeline. */
export async function cancelShipment(id: string, reason: string, note?: string): Promise<Shipment> {
  await wait(400);
  const s = store.find((x) => x.id === id);
  if (!s) throw new ServiceError('Không tìm thấy chuyến hàng', 404, requestId());
  if (!CANCELLABLE.includes(s.status)) throw new ServiceError(`Không huỷ được chuyến ${s.code} đã ${s.status === 'delivered' ? 'giao' : 'huỷ'}`, 409, requestId());
  const text = note ? `${reason} · ${note}` : reason;
  const next: Shipment = { ...s, status: 'cancelled', note: text, vehicleId: undefined, plate: undefined, driverName: undefined };
  next.events = [...s.events, event(s, 'cancelled', 'Huỷ chuyến', text)];
  return replace(next);
}

export interface DashboardStats {
  /** Shipments planned today. */
  today: number;
  inTransit: number;
  incidents: number;
  pending: number;
  activeVehicles: number;
  vehicles: number;
  /** Last 7 days ending today, oldest first. */
  last7Days: { date: string; count: number }[];
  delivered: number;
  onTime: number;
  /** 0–100, or `null` when nothing was delivered. */
  onTimeRate: number | null;
  vehiclesByStatus: Record<AssetStatus, number>;
  /** Latest five shipments by planned time. */
  recent: Shipment[];
}

/** Counts computed from the tenant's shipments and vehicles. */
export async function dashboardStats(tenantId: string): Promise<DashboardStats> {
  await wait(500);
  const today = tenantDay(MOCK_TODAY);
  const ships = store.filter((s) => s.tenantId === tenantId).sort(byPlannedDesc);
  const vehicles = vehiclesOf(tenantId);
  const day = (s: Shipment) => tenantDay(s.plannedAt);
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return { date, count: ships.filter((s) => day(s) === date).length };
  });
  const delivered = ships.filter((s) => s.status === 'delivered' && s.deliveredAt);
  const onTime = delivered.filter((s) => !dayjs(s.deliveredAt).isAfter(dayjs(s.dueAt))).length;
  return {
    today: ships.filter((s) => day(s) === today).length,
    inTransit: ships.filter((s) => s.status === 'inTransit').length,
    incidents: ships.filter((s) => s.status === 'incident').length,
    pending: ships.filter((s) => s.status === 'pending').length,
    activeVehicles: vehicles.filter((v) => v.status === 'active').length,
    vehicles: vehicles.length,
    last7Days,
    delivered: delivered.length,
    onTime,
    onTimeRate: delivered.length ? (onTime / delivered.length) * 100 : null,
    vehiclesByStatus: {
      active: vehicles.filter((v) => v.status === 'active').length,
      maintenance: vehicles.filter((v) => v.status === 'maintenance').length,
      inactive: vehicles.filter((v) => v.status === 'inactive').length,
    },
    recent: ships.slice(0, 5),
  };
}

// ——— Public WebView lookups (the link itself is the credential in this mock; no tenant switcher) ———

/** Statuses in which a vehicle and driver are on the job (driver and plate are shown to the customer). */
const ON_JOB: ShipmentStatus[] = ['assigned', 'inTransit', 'incident'];
/** Statuses in which the driver can confirm delivery. */
export const DELIVERABLE: ShipmentStatus[] = ['assigned', 'inTransit', 'incident'];

/** What a customer may see of one shipment: no customer names, no event details, driver first name only. */
export interface PublicTracking {
  code: string;
  status: ShipmentStatus;
  /** Carrier (tenant) name, taken from the shipment. */
  carrier: string;
  cargo: string;
  dropoff: string;
  dueAt: string;
  deliveredAt?: string;
  /** Only while a vehicle is assigned. */
  driverFirstName?: string;
  plate?: string;
  driverPhone?: string;
  events: { id: string; at: string; status: ShipmentStatus; title: string }[];
}

/** Public timeline text per status: internal titles carry plates and names ("Gán xe 29H-…"), so they are never copied. */
const PUBLIC_EVENT_TITLE: Record<ShipmentStatus, string> = {
  pending: 'Đã tạo đơn',
  assigned: 'Đã gán xe',
  inTransit: 'Đã lấy hàng',
  incident: 'Gặp sự cố',
  delivered: 'Đã giao hàng',
  cancelled: 'Đã huỷ',
};

/** Vietnamese given name: the last word of the full name. */
export const firstName = (fullName: string) => fullName.trim().split(/\s+/).pop() ?? '';

/** Public tracking by shipment code across tenants, or `undefined` for an unknown code. */
export async function trackShipment(code: string): Promise<PublicTracking | undefined> {
  await wait(400);
  const s = store.find((x) => x.code.toLowerCase() === code.trim().toLowerCase());
  if (!s) return undefined;
  const onJob = ON_JOB.includes(s.status) && !!s.plate;
  const driver = onJob && s.vehicleId ? DRIVERS.find((d) => d.vehicleId === s.vehicleId && d.tenantId === s.tenantId) : undefined;
  return {
    code: s.code,
    status: s.status,
    carrier: TENANTS.find((t) => t.id === s.tenantId)?.name ?? '',
    cargo: s.cargo,
    dropoff: s.dropoff,
    dueAt: s.dueAt,
    deliveredAt: s.deliveredAt,
    driverFirstName: onJob && s.driverName ? firstName(s.driverName) : undefined,
    plate: onJob ? s.plate : undefined,
    driverPhone: driver?.phone,
    events: s.events.map((e) => ({ id: e.id, at: e.at, status: e.status, title: PUBLIC_EVENT_TITLE[e.status] })),
  };
}

/** What the driver app needs to confirm a delivery. */
export interface DeliveryTask {
  id: string;
  code: string;
  status: ShipmentStatus;
  customerName: string;
  cargo: string;
  dropoff: string;
  dueAt: string;
  deliveredAt?: string;
}

/** A shipment for proof of delivery by id across tenants, or `undefined` for an unknown id. */
export async function getDeliveryTask(id: string): Promise<DeliveryTask | undefined> {
  await wait(400);
  const s = store.find((x) => x.id === id);
  return s && { id: s.id, code: s.code, status: s.status, customerName: s.customerName, cargo: s.cargo, dropoff: s.dropoff, dueAt: s.dueAt, deliveredAt: s.deliveredAt };
}

export const MAX_POD_PHOTOS = 3;

/**
 * Records proof of delivery and marks the shipment delivered.
 * A receiver name of "loi" simulates a server error (503).
 */
export async function markDelivered(id: string, pod: ProofOfDelivery): Promise<DeliveryTask> {
  await wait(600);
  failOnSearch(pod.receiverName);
  const s = store.find((x) => x.id === id);
  if (!s) throw new ServiceError('Không tìm thấy chuyến hàng', 404, requestId());
  if (!DELIVERABLE.includes(s.status)) throw new ServiceError(`Chuyến ${s.code} không còn chờ giao`, 409, requestId());
  const receiverName = pod.receiverName.trim();
  if (!receiverName) throw new ServiceError('Thiếu tên người nhận', 422, requestId());
  if (!pod.photos.length || pod.photos.length > MAX_POD_PHOTOS) throw new ServiceError(`Cần từ 1 đến ${MAX_POD_PHOTOS} ảnh giao hàng`, 422, requestId());
  const note = pod.note?.trim() || undefined;
  const deliveredAt = tenantIso(Date.now());
  const next: Shipment = { ...s, status: 'delivered', deliveredAt, pod: { receiverName, photos: [...pod.photos], note } };
  next.events = [...s.events, event(s, 'delivered', 'Giao hàng thành công', [`Người nhận ${receiverName}`, `${pod.photos.length} ảnh`, note].filter(Boolean).join(' · '))];
  replace(next);
  return { id: next.id, code: next.code, status: next.status, customerName: next.customerName, cargo: next.cargo, dropoff: next.dropoff, dueAt: next.dueAt, deliveredAt };
}

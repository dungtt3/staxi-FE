import { LIVE_POSITIONS, VEHICLES, type LivePosition, type Vehicle } from '../mock/vehicles';
import { failOnSearch, requestId, ServiceError, wait } from './common';

/**
 * Vehicle service. In-memory mock with latency; replace the bodies with API calls later and keep the signatures.
 * Searching for "loi" simulates a server error so the error state can be seen.
 */
export interface VehicleQuery {
  tenantId: string;
  search?: string;
  status?: Vehicle['status'] | 'all';
}

let store: Vehicle[] = [...VEHICLES];

export async function listVehicles(q: VehicleQuery): Promise<Vehicle[]> {
  await wait(500);
  failOnSearch(q.search);
  const search = q.search?.trim().toLowerCase() ?? '';
  return store.filter(
    (v) =>
      v.tenantId === q.tenantId &&
      (!q.status || q.status === 'all' || v.status === q.status) &&
      (!search || v.plate.toLowerCase().includes(search) || (v.driver ?? '').toLowerCase().includes(search)),
  );
}

export async function saveVehicle(input: Omit<Vehicle, 'id' | 'updatedAt'> & { id?: string }): Promise<Vehicle> {
  await wait(400);
  if (store.some((v) => v.plate === input.plate && v.id !== input.id)) throw new ServiceError(`Biển số ${input.plate} đã tồn tại`, 409, requestId());
  const saved: Vehicle = { ...input, id: input.id ?? `v${Date.now()}`, updatedAt: new Date().toISOString() };
  store = input.id ? store.map((v) => (v.id === input.id ? saved : v)) : [saved, ...store];
  return saved;
}

/** Active vehicles of a tenant (for assigning to shipments). */
export async function activeVehicles(tenantId: string): Promise<Vehicle[]> {
  await wait(300);
  return store.filter((v) => v.tenantId === tenantId && v.status === 'active');
}

/** Current vehicles of a tenant, without latency (for other mock services). */
export function vehiclesOf(tenantId: string): Vehicle[] {
  return store.filter((v) => v.tenantId === tenantId);
}

/** One vehicle by id, or `undefined`. */
export function findVehicle(id: string): Vehicle | undefined {
  return store.find((v) => v.id === id);
}

export async function deleteVehicle(id: string): Promise<void> {
  await wait(300);
  store = store.filter((v) => v.id !== id);
}

export async function livePositions(tenantId: string): Promise<LivePosition[]> {
  await wait(400);
  const ids = new Set(store.filter((v) => v.tenantId === tenantId).map((v) => v.id));
  return LIVE_POSITIONS.filter((p) => ids.has(p.id));
}

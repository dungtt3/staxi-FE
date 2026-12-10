import { LIVE_POSITIONS, VEHICLES, type LivePosition, type Vehicle } from '../mock/vehicles';

/**
 * Vehicle service. In-memory mock with latency; replace the bodies with API calls later and keep the signatures.
 * Searching for "loi" simulates a server error so the error state can be seen.
 */
export interface VehicleQuery {
  tenantId: string;
  search?: string;
  status?: Vehicle['status'] | 'all';
}

export class ServiceError extends Error {
  constructor(message: string, readonly code: number, readonly requestId: string) {
    super(message);
  }
}

let store: Vehicle[] = [...VEHICLES];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const requestId = () => Math.random().toString(16).slice(2, 8);

export async function listVehicles(q: VehicleQuery): Promise<Vehicle[]> {
  await wait(500);
  const search = q.search?.trim().toLowerCase() ?? '';
  if (search === 'loi') throw new ServiceError('Service unavailable', 503, requestId());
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

export async function deleteVehicle(id: string): Promise<void> {
  await wait(300);
  store = store.filter((v) => v.id !== id);
}

export async function livePositions(tenantId: string): Promise<LivePosition[]> {
  await wait(400);
  const ids = new Set(store.filter((v) => v.tenantId === tenantId).map((v) => v.id));
  return LIVE_POSITIONS.filter((p) => ids.has(p.id));
}

import type { DriverStatus } from '@staxi/basis';
import { DRIVERS, type Driver } from '../mock/drivers';
import { failOnSearch, requestId, ServiceError, wait } from './common';

/**
 * Driver service. In-memory mock with latency; replace the bodies with API calls later and keep the signatures.
 * Searching for "loi" simulates a server error.
 */
export interface DriverQuery {
  tenantId: string;
  /** Name, phone or licence number. */
  search?: string;
  status?: DriverStatus | 'all';
}

let store: Driver[] = [...DRIVERS];

export async function listDrivers(q: DriverQuery): Promise<Driver[]> {
  await wait(500);
  failOnSearch(q.search);
  const search = q.search?.trim().toLowerCase() ?? '';
  return store.filter(
    (d) =>
      d.tenantId === q.tenantId &&
      (!q.status || q.status === 'all' || d.status === q.status) &&
      (!search || [d.name, d.phone, d.licenseNo].some((f) => f.toLowerCase().includes(search))),
  );
}

/** Phone numbers are unique across drivers (409 otherwise). */
export async function saveDriver(input: Omit<Driver, 'id' | 'updatedAt'> & { id?: string }): Promise<Driver> {
  await wait(400);
  if (store.some((d) => d.phone === input.phone && d.id !== input.id)) throw new ServiceError(`Số điện thoại ${input.phone} đã thuộc tài xế khác`, 409, requestId());
  const saved: Driver = { ...input, id: input.id ?? `d${Date.now()}`, updatedAt: new Date().toISOString() };
  store = input.id ? store.map((d) => (d.id === input.id ? saved : d)) : [saved, ...store];
  return saved;
}

export async function deleteDriver(id: string): Promise<void> {
  await wait(300);
  store = store.filter((d) => d.id !== id);
}

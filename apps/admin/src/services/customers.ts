import { CUSTOMERS, type Customer } from '../mock/customers';
import { failOnSearch, requestId, ServiceError, wait } from './common';

/**
 * Customer service. In-memory mock with latency; replace the bodies with API calls later and keep the signatures.
 * Searching for "loi" simulates a server error.
 */
export interface CustomerQuery {
  tenantId: string;
  /** Name, tax code, contact or phone. */
  search?: string;
  status?: 'active' | 'inactive' | 'all';
}

let store: Customer[] = [...CUSTOMERS];

export async function listCustomers(q: CustomerQuery): Promise<Customer[]> {
  await wait(500);
  failOnSearch(q.search);
  const search = q.search?.trim().toLowerCase() ?? '';
  return store.filter(
    (c) =>
      c.tenantId === q.tenantId &&
      (!q.status || q.status === 'all' || (q.status === 'active') === c.active) &&
      (!search || [c.name, c.taxCode, c.contact, c.phone].some((f) => f.toLowerCase().includes(search))),
  );
}

/** Tax codes are unique within a tenant (409 otherwise). */
export async function saveCustomer(input: Omit<Customer, 'id' | 'updatedAt'> & { id?: string }): Promise<Customer> {
  await wait(400);
  if (store.some((c) => c.tenantId === input.tenantId && c.taxCode === input.taxCode && c.id !== input.id)) throw new ServiceError(`Mã số thuế ${input.taxCode} đã tồn tại`, 409, requestId());
  const saved: Customer = { ...input, id: input.id ?? `c${Date.now()}`, updatedAt: new Date().toISOString() };
  store = input.id ? store.map((c) => (c.id === input.id ? saved : c)) : [saved, ...store];
  return saved;
}

/** One customer by id, without latency (for other mock services). */
export function findCustomer(id: string): Customer | undefined {
  return store.find((c) => c.id === id);
}

export async function deleteCustomer(id: string): Promise<void> {
  await wait(300);
  store = store.filter((c) => c.id !== id);
}

/**
 * Shared mock-service contract: every service waits a little (latency), throws `ServiceError`
 * with an HTTP-like code, and treats the search text "loi" as a simulated 503 so the error state can be seen.
 */
export class ServiceError extends Error {
  constructor(message: string, readonly code: number, readonly requestId: string) {
    super(message);
  }
}

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const requestId = () => Math.random().toString(16).slice(2, 8);

/** True for the search text that simulates a server error ("loi"). */
export function isFailSearch(search?: string): boolean {
  return search?.trim().toLowerCase() === 'loi';
}

/** Throws the simulated 503 when `search` is "loi". */
export function failOnSearch(search?: string): void {
  if (isFailSearch(search)) throw new ServiceError('Service unavailable', 503, requestId());
}

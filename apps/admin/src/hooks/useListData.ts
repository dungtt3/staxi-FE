import type { DataStatus } from '@staxi/basis';
import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { ServiceError } from '../services/common';

export interface ListError {
  code?: number;
  requestId?: string;
  at?: Date;
}

export interface ListData<T> {
  rows: T[];
  status: DataStatus;
  error?: ListError;
  /** Loads again; shows `refreshing` when data is already on screen. */
  reload: () => Promise<void>;
}

/** The status for a finished load: `ready`, or `noResults` when filtered, else `empty`. */
export function statusFor(count: number, isFiltered: boolean): DataStatus {
  return count ? 'ready' : isFiltered ? 'noResults' : 'empty';
}

/**
 * Loads a list and maps the outcome to a `DataStatus` (loading → ready / empty / noResults / error,
 * ready → refreshing on reload). Reloads whenever `deps` change; responses of superseded loads are ignored.
 */
export function useListData<T>(fetch: () => Promise<T[]>, deps: DependencyList, isFiltered: boolean): ListData<T> {
  const [rows, setRows] = useState<T[]>([]);
  const [status, setStatus] = useState<DataStatus>('loading');
  const [error, setError] = useState<ListError>();
  const latest = useRef({ fetch, isFiltered });
  latest.current = { fetch, isFiltered };
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const id = ++seq.current;
    setStatus((s) => (s === 'ready' || s === 'refreshing' ? 'refreshing' : 'loading'));
    try {
      const data = await latest.current.fetch();
      if (id !== seq.current) return;
      setRows(data);
      setStatus(statusFor(data.length, latest.current.isFiltered));
    } catch (e) {
      if (id !== seq.current) return;
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, []);

  // The caller lists what `fetch` depends on.
  useEffect(() => { void reload(); }, deps);

  return { rows, status, error, reload };
}

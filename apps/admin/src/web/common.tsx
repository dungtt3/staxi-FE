import { DataState, PageContainer, Section } from '@staxi/basis';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ServiceError } from '../services/common';

/** Brand shown in the WebView top bar (normal browser only). */
export const WEB_BRAND = 'Basis';
/** Content column of WebView pages on wide screens (one column everywhere). */
export const WEB_WIDTH = 640;
/** Touch targets of at least 44 px. */
export const TOUCH: CSSProperties = { minHeight: 48 };

/** Loading / error body of a WebView page (no title row, no Breadcrumb). */
export function WebLoadState({ status, objectName, error, onRetry }: { status: 'loading' | 'error'; objectName: string; error?: { code?: number; requestId?: string; at?: Date }; onRetry: () => void }) {
  return (
    <PageContainer>
      <Section>
        <DataState status={status} objectName={objectName} error={error} onRetry={onRetry}>
          {null}
        </DataState>
      </Section>
    </PageContainer>
  );
}

export type WebLoadStatus = 'loading' | 'ready' | 'notFound' | 'error';
export interface LoadError {
  code?: number;
  requestId?: string;
  at?: Date;
}

/** Loads one object for a WebView page; `undefined` from `fetch` means "not found". Stale responses are dropped. */
export function useWebLoad<T>(fetch: () => Promise<T | undefined>) {
  const [data, setData] = useState<T>();
  const [status, setStatus] = useState<WebLoadStatus>('loading');
  const [error, setError] = useState<LoadError>();
  const seq = useRef(0);
  const load = useCallback(async () => {
    const n = ++seq.current;
    setStatus('loading');
    try {
      const value = await fetch();
      if (n !== seq.current) return;
      setData(value);
      setStatus(value === undefined ? 'notFound' : 'ready');
    } catch (e) {
      if (n !== seq.current) return;
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, [fetch]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, setData, status, error, reload: load };
}

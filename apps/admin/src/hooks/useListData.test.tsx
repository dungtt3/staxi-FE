import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ServiceError } from '../services/common';
import { statusFor, useListData } from './useListData';

describe('useListData', () => {
  it('maps counts to ready / noResults / empty', () => {
    expect(statusFor(3, false)).toBe('ready');
    expect(statusFor(0, true)).toBe('noResults');
    expect(statusFor(0, false)).toBe('empty');
  });

  it('starts loading, then shows ready with rows', async () => {
    const { result } = renderHook(() => useListData(() => Promise.resolve([1, 2]), [], false));
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.rows).toEqual([1, 2]);
  });

  it('shows empty without filters and noResults with filters', async () => {
    const empty = renderHook(() => useListData(() => Promise.resolve([]), [], false));
    await waitFor(() => expect(empty.result.current.status).toBe('empty'));
    const filtered = renderHook(() => useListData(() => Promise.resolve([]), [], true));
    await waitFor(() => expect(filtered.result.current.status).toBe('noResults'));
  });

  it('shows error with the service code and request id', async () => {
    const { result } = renderHook(() => useListData(() => Promise.reject(new ServiceError('down', 503, 'abc123')), [], false));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toMatchObject({ code: 503, requestId: 'abc123' });
  });

  it('refreshes (keeping rows) when reloading after ready', async () => {
    let resolve!: (v: number[]) => void;
    let calls = 0;
    const fetch = () => (++calls === 1 ? Promise.resolve([1]) : new Promise<number[]>((r) => { resolve = r; }));
    const { result } = renderHook(() => useListData(fetch, [], false));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => { void result.current.reload(); });
    expect(result.current.status).toBe('refreshing');
    expect(result.current.rows).toEqual([1]);
    await act(async () => resolve([1, 2]));
    expect(result.current.status).toBe('ready');
    expect(result.current.rows).toEqual([1, 2]);
  });

  it('shows loading (not refreshing) when deps change and ignores the superseded response', async () => {
    const pending: Record<string, (v: string[]) => void> = {};
    const { result, rerender } = renderHook(({ tenant }) => useListData(() => new Promise<string[]>((r) => { pending[tenant] = r; }), [tenant], false), { initialProps: { tenant: 'hn' } });
    await act(async () => pending.hn(['hn-1']));
    expect(result.current.status).toBe('ready');
    rerender({ tenant: 'hcm' });
    expect(result.current.status).toBe('loading');
    rerender({ tenant: 'hp' });
    await act(async () => pending.hp(['hp-1']));
    await act(async () => pending.hcm(['hcm-1']));
    expect(result.current.status).toBe('ready');
    expect(result.current.rows).toEqual(['hp-1']);
  });
});

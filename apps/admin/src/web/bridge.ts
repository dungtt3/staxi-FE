import type { InvoiceStatus } from '@staxi/basis';
import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { useLocation } from 'react-router';

/**
 * The native app's JavaScript bridge (`window.StaxiBridge`). Every method is optional and feature-detected;
 * each helper below has a web fallback so the pages also work in a normal browser.
 */
export interface StaxiBridge {
  /** Closes the WebView. */
  close?: () => void;
  /** Starts a phone call from the app. */
  openPhone?: (phone: string) => void;
  /** Opens the app camera/gallery; resolves with image data URLs (empty when the user cancels). */
  pickImage?: (options: { max: number }) => Promise<string[]>;
  /** Reports a payment outcome to the app. */
  paymentResult?: (result: PaymentResult) => void;
}

export interface PaymentResult {
  invoiceId: string;
  /** The invoice status returned by the service after paying (`paid`, `partial`, …), or `cancelled` / `failed` at the gateway. */
  status: InvoiceStatus | 'cancelled' | 'failed';
  /** Amount paid in đồng (after a recorded payment). */
  amount?: number;
}

declare global {
  interface Window {
    StaxiBridge?: StaxiBridge;
  }
}

export type AppKind = 'driver' | 'customer';
const APPS: AppKind[] = ['driver', 'customer'];

/** `?app=driver|customer` from a query string; other values are ignored. */
export function appFlag(search: string): AppKind | undefined {
  const value = new URLSearchParams(search).get('app');
  return APPS.find((a) => a === value);
}

export function getBridge(): StaxiBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const bridge = window.StaxiBridge;
  return bridge && typeof bridge === 'object' ? bridge : undefined;
}

/** In the app only when the query flag **and** the bridge object both exist. */
export function detectInApp(search: string): { inApp: boolean; app?: AppKind } {
  const app = appFlag(search);
  return { inApp: !!app && !!getBridge(), app };
}

/** In-app state of the current page (from the router location). */
export function useInApp(): { inApp: boolean; app?: AppKind } {
  const { search } = useLocation();
  return useMemo(() => detectInApp(search), [search]);
}

/** Closes the WebView through the bridge; `false` when there is no bridge `close`. */
export function closeWebView(): boolean {
  const close = getBridge()?.close;
  if (typeof close !== 'function') return false;
  close.call(getBridge());
  return true;
}

/**
 * Props for a "call" link: always a `tel:` href (web fallback); in the app with `openPhone`
 * the click is handed to the bridge instead.
 */
export function phoneLink(phone: string, inApp: boolean): { href: string; onClick: (e: MouseEvent) => void } {
  return {
    href: `tel:${phone}`,
    onClick: (e) => {
      const bridge = getBridge();
      if (inApp && typeof bridge?.openPhone === 'function') {
        e.preventDefault();
        bridge.openPhone(phone);
      }
    },
  };
}

/** True when the app can pick images itself (otherwise use `<input type="file" capture>`). */
export function canPickImage(inApp: boolean): boolean {
  return inApp && typeof getBridge()?.pickImage === 'function';
}

export async function pickImages(max: number): Promise<string[]> {
  const bridge = getBridge();
  if (typeof bridge?.pickImage !== 'function') return [];
  const result = await bridge.pickImage({ max });
  return (Array.isArray(result) ? result : []).filter((x) => typeof x === 'string').slice(0, max);
}

/** Reports a payment outcome to the app; no-op outside the app. */
export function reportPayment(result: PaymentResult, inApp: boolean): void {
  const bridge = getBridge();
  if (inApp && typeof bridge?.paymentResult === 'function') bridge.paymentResult(result);
}

/** `navigator.onLine`, kept in sync with the `online` / `offline` events. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

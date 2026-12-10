import { App, Button } from 'antd';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

export interface Tenant {
  id: string;
  name: string;
  /** Shown in the mobile header. */
  shortName: string;
  /** Tenant colour (a preset palette step 6), used for the header strip and dot. */
  color: string;
}

interface TenantState {
  tenants: Tenant[];
  tenant: Tenant;
  /** Switch immediately (no confirmation). Prefer `useTenantSwitch` in UI. */
  setTenantId: (id: string) => void;
  /** True while the current page holds unsaved edits. */
  dirty: boolean;
  /** Marks the page dirty; `onSave` (optional) lets the tenant switch offer "Lưu và đổi". */
  setDirty: (dirty: boolean, options?: DirtyOptions) => void;
  /** The save handler registered with the dirty flag, if any. */
  getSaveHandler: () => SaveHandler | undefined;
}

/** Saves the page's edits; resolves `true` when saved. */
export type SaveHandler = () => Promise<boolean>;

export interface DirtyOptions {
  onSave?: SaveHandler;
}

const TenantContext = createContext<TenantState | null>(null);

export interface TenantProviderProps {
  tenants: Tenant[];
  initialTenantId?: string;
  onTenantChange?: (tenant: Tenant) => void;
  children: ReactNode;
}

export function TenantProvider({ tenants, initialTenantId, onTenantChange, children }: TenantProviderProps) {
  if (tenants.length === 0) throw new Error('TenantProvider needs at least one tenant');
  const [tenantId, setId] = useState(initialTenantId ?? tenants[0].id);
  const [dirty, setDirtyState] = useState(false);
  const saveRef = useRef<SaveHandler | undefined>(undefined);
  const setDirty = useCallback((next: boolean, options?: DirtyOptions) => {
    saveRef.current = next ? options?.onSave : undefined;
    setDirtyState(next);
  }, []);
  const getSaveHandler = useCallback(() => saveRef.current, []);
  const tenant = tenants.find((t) => t.id === tenantId) ?? tenants[0];
  const setTenantId = useCallback(
    (id: string) => {
      const next = tenants.find((t) => t.id === id);
      if (!next) return;
      setId(id);
      setDirty(false);
      onTenantChange?.(next);
    },
    [tenants, onTenantChange, setDirty],
  );
  const value = useMemo(() => ({ tenants, tenant, setTenantId, dirty, setDirty, getSaveHandler }), [tenants, tenant, setTenantId, dirty, setDirty, getSaveHandler]);
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant(): TenantState {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used inside <TenantProvider>');
  return ctx;
}

/**
 * Returns `switchTenant(id)`: switches at once, or asks first when the page has unsaved edits
 * (Ở lại / Bỏ thay đổi và đổi, plus "Lưu và đổi" when the page registered a save handler).
 * Resolves to `true` when the tenant changed.
 */
export function useTenantSwitch() {
  const { tenant, tenants, dirty, setTenantId, getSaveHandler } = useTenant();
  const { modal } = App.useApp();
  return useCallback(
    (id: string): Promise<boolean> => {
      if (id === tenant.id) return Promise.resolve(false);
      if (!dirty) {
        setTenantId(id);
        return Promise.resolve(true);
      }
      const next = tenants.find((t) => t.id === id);
      const title = `Đổi sang ${next?.name ?? 'chi nhánh khác'}?`;
      const onSave = getSaveHandler();
      if (onSave) {
        return new Promise((resolve) => {
          const instance = modal.confirm({
            title,
            content: 'Các thay đổi chưa lưu trên trang này sẽ bị mất nếu không lưu.',
            footer: () => (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
                <Button type="text" autoFocus onClick={() => { instance.destroy(); resolve(false); }}>Ở lại</Button>
                <Button danger onClick={() => { instance.destroy(); setTenantId(id); resolve(true); }}>Bỏ thay đổi và đổi</Button>
                <Button
                  type="primary"
                  onClick={async () => {
                    instance.destroy();
                    const saved = await onSave().catch(() => false);
                    if (saved) setTenantId(id);
                    resolve(saved);
                  }}
                >
                  Lưu và đổi
                </Button>
              </div>
            ),
          });
        });
      }
      return new Promise((resolve) => {
        modal.confirm({
          title,
          content: 'Đổi chi nhánh sẽ bỏ các thay đổi chưa lưu trên trang này.',
          okText: 'Bỏ thay đổi và đổi',
          okButtonProps: { danger: true },
          cancelText: 'Ở lại',
          autoFocusButton: 'cancel',
          onOk: () => {
            setTenantId(id);
            resolve(true);
          },
          onCancel: () => resolve(false),
        });
      });
    },
    [tenant.id, tenants, dirty, setTenantId, getSaveHandler, modal],
  );
}

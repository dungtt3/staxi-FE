import { App } from 'antd';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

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
  setDirty: (dirty: boolean) => void;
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
  const [dirty, setDirty] = useState(false);
  const tenant = tenants.find((t) => t.id === tenantId) ?? tenants[0];
  const setTenantId = useCallback(
    (id: string) => {
      const next = tenants.find((t) => t.id === id);
      if (!next) return;
      setId(id);
      setDirty(false);
      onTenantChange?.(next);
    },
    [tenants, onTenantChange],
  );
  const value = useMemo(() => ({ tenants, tenant, setTenantId, dirty, setDirty }), [tenants, tenant, setTenantId, dirty]);
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant(): TenantState {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used inside <TenantProvider>');
  return ctx;
}

/**
 * Returns `switchTenant(id)`: switches at once, or asks first when the page has unsaved edits.
 * Resolves to `true` when the tenant changed.
 */
export function useTenantSwitch() {
  const { tenant, tenants, dirty, setTenantId } = useTenant();
  const { modal } = App.useApp();
  return useCallback(
    (id: string): Promise<boolean> => {
      if (id === tenant.id) return Promise.resolve(false);
      if (!dirty) {
        setTenantId(id);
        return Promise.resolve(true);
      }
      const next = tenants.find((t) => t.id === id);
      return new Promise((resolve) => {
        modal.confirm({
          title: `Đổi sang ${next?.name ?? 'chi nhánh khác'}?`,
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
    [tenant.id, tenants, dirty, setTenantId, modal],
  );
}

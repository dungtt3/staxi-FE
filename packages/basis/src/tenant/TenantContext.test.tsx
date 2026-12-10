import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { AppRoot } from '../theme/AppRoot';
import { TenantProvider, useTenant, useTenantSwitch, type Tenant } from './TenantContext';

const tenants: Tenant[] = [
  { id: 'hn', name: 'Chi nhánh Hà Nội', shortName: 'Hà Nội', color: '#1677ff' },
  { id: 'hcm', name: 'Chi nhánh TP.HCM', shortName: 'TP.HCM', color: '#52c41a' },
];

function Probe({ dirty }: { dirty: boolean }) {
  const { tenant, setDirty } = useTenant();
  const switchTenant = useTenantSwitch();
  useEffect(() => setDirty(dirty), [dirty, setDirty]);
  return (
    <>
      <span data-testid="tenant">{tenant.id}</span>
      <button onClick={() => void switchTenant('hcm')}>switch</button>
    </>
  );
}

function setup(dirty: boolean) {
  return render(
    <AppRoot>
      <TenantProvider tenants={tenants}>
        <Probe dirty={dirty} />
      </TenantProvider>
    </AppRoot>,
  );
}

describe('tenant switch (R4)', () => {
  it('switches at once when nothing is unsaved', async () => {
    setup(false);
    await userEvent.click(screen.getByText('switch'));
    expect(screen.getByTestId('tenant')).toHaveTextContent('hcm');
  });

  it('asks first when the page is dirty; "Ở lại" keeps the tenant', async () => {
    setup(true);
    await userEvent.click(screen.getByText('switch'));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Đổi sang Chi nhánh TP.HCM?');
    await userEvent.click(screen.getByRole('button', { name: 'Ở lại' }));
    await waitFor(() => expect(screen.getByTestId('tenant')).toHaveTextContent('hn'));
  });

  it('switches after confirming', async () => {
    setup(true);
    await userEvent.click(screen.getByText('switch'));
    await userEvent.click(await screen.findByRole('button', { name: 'Bỏ thay đổi và đổi' }));
    await waitFor(() => expect(screen.getByTestId('tenant')).toHaveTextContent('hcm'));
  });
});

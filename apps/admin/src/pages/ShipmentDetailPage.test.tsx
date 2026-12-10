import { AppRoot, TenantProvider } from '@staxi/basis';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { TENANTS } from '../mock/tenants';
import { ShipmentDetailPage } from './ShipmentDetailPage';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));

function renderAt(path: string, tenantId = 'hn') {
  const router = createMemoryRouter(
    [
      { path: '/shipments/:id', element: <ShipmentDetailPage /> },
      { path: '/shipments', element: <div>Danh sách chuyến</div> },
    ],
    { initialEntries: [path] },
  );
  return render(
    <AppRoot>
      <TenantProvider tenants={TENANTS} initialTenantId={tenantId}>
        <RouterProvider router={router} />
      </TenantProvider>
    </AppRoot>,
  );
}

describe('ShipmentDetailPage', () => {
  it('R3: shows the code and status in the title row', async () => {
    renderAt('/shipments/s12');
    expect(await screen.findByRole('heading', { name: 'SHP-2026-000318' })).toBeInTheDocument();
    expect(screen.getAllByText('Đang vận chuyển').length).toBeGreaterThan(0);
    expect(screen.getByRole('tab', { name: 'Hành trình' })).toBeInTheDocument();
  });

  it('R3: an unknown id shows "not found" with a way back', async () => {
    renderAt('/shipments/khong-co');
    expect(await screen.findByText('Không tìm thấy chuyến hàng')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Về danh sách chuyến' })).toBeInTheDocument();
  });

  it("R3: another tenant's shipment is not found", async () => {
    renderAt('/shipments/s12', 'hcm');
    expect(await screen.findByText('Không tìm thấy chuyến hàng')).toBeInTheDocument();
  });

  it('R5: a delivered shipment offers no cancel action', async () => {
    renderAt('/shipments/s1');
    expect(await screen.findByRole('heading', { name: 'SHP-2026-000307' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Huỷ chuyến' })).not.toBeInTheDocument();
  });

  it('R4: a tenant without active vehicles gets a hint in "Gán xe"', async () => {
    renderAt('/shipments/s31', 'hp');
    expect(await screen.findByRole('heading', { name: 'SHP-2026-000102' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Gán xe/ })[0]);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Chi nhánh chưa có xe đang hoạt động.')).toBeInTheDocument();
  });

});

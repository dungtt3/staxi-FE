import { AppRoot, TenantProvider } from '@staxi/basis';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { TENANTS } from '../mock/tenants';
import { ServiceError } from '../services/common';
import { DashboardPage } from './DashboardPage';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));
vi.mock('../services/shipments', async (importOriginal) => {
  const real = await importOriginal<typeof import('../services/shipments')>();
  return { ...real, dashboardStats: vi.fn(real.dashboardStats) };
});

const { dashboardStats } = await import('../services/shipments');

describe('DashboardPage', () => {
  it('R1: a service error shows the error state per Section; "Thử lại" loads the KPIs', async () => {
    vi.mocked(dashboardStats).mockRejectedValueOnce(new ServiceError('Service unavailable', 503, 'abc123'));
    render(
      <AppRoot>
        <TenantProvider tenants={TENANTS}>
          <MemoryRouter>
            <DashboardPage />
          </MemoryRouter>
        </TenantProvider>
      </AppRoot>,
    );
    await waitFor(() => expect(screen.getAllByText('Thử lại').length).toBeGreaterThan(1));
    expect(screen.getByText('Không tải được số chuyến')).toBeInTheDocument();
    expect(screen.queryByText('Chuyến hôm nay', { selector: '.ant-statistic-title' })).toBeNull();

    fireEvent.click(screen.getAllByText('Thử lại')[0].closest('button')!);
    await waitFor(() => expect(screen.getByText('Chuyến hôm nay', { selector: '.ant-statistic-title' })).toBeInTheDocument());
    expect(screen.queryByText('Thử lại')).toBeNull();
    expect(screen.getByText('Xe hoạt động', { selector: '.ant-statistic-title' })).toBeInTheDocument();
    expect(dashboardStats).toHaveBeenCalledTimes(2);
  });
});

import { AppRoot, TenantProvider } from '@staxi/basis';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TENANTS } from '../mock/tenants';
import { ServiceError } from '../services/common';
import { ReportsPage } from './ReportsPage';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));
vi.mock('../services/reports', async (importOriginal) => {
  const real = await importOriginal<typeof import('../services/reports')>();
  return { ...real, operationsReport: vi.fn(real.operationsReport) };
});
vi.mock('../download', () => ({ download: vi.fn() }));

const { operationsReport } = await import('../services/reports');
const { download } = await import('../download');

function renderPage(width = 1280) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
  return render(
    <AppRoot>
      <TenantProvider tenants={TENANTS}>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </TenantProvider>
    </AppRoot>,
  );
}

const totalsRow = async () => (await screen.findByText(/^Tổng cộng · \d+ chi nhánh/)).closest('tr') as HTMLElement;

beforeEach(() => {
  vi.mocked(operationsReport).mockClear();
  vi.mocked(download).mockClear();
});
afterEach(() => Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1024 }));

describe('ReportsPage', () => {
  it('R1: defaults to 10/2026–12/2026 for the current branch, with KPIs, trend and totals', async () => {
    renderPage();
    expect(await screen.findByText('10/2026 – 12/2026 · Chi nhánh Hà Nội')).toBeInTheDocument();
    expect(operationsReport).toHaveBeenCalledWith({ tenantIds: ['hn'], from: '2026-10', to: '2026-12' });
    const row = await totalsRow();
    expect(within(row).getByText('223.966.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('71,4%', { selector: '.ant-statistic-content-value, .ant-statistic-content-value *' })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: '12/2026: 14 chuyến' })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: '10/2026: 0 chuyến' })).toBeInTheDocument();
  });

  it('R1: a service error shows the error state with retry', async () => {
    vi.mocked(operationsReport).mockRejectedValueOnce(new ServiceError('Service unavailable', 503, 'abc123'));
    renderPage();
    await waitFor(() => expect(screen.getAllByText('Thử lại').length).toBeGreaterThan(1));
    fireEvent.click(screen.getAllByText('Thử lại')[0].closest('button')!);
    expect(await totalsRow()).toBeInTheDocument();
    expect(screen.queryByText('Thử lại')).toBeNull();
  });

  it('R2: removing every branch shows "Chọn ít nhất một chi nhánh" and sends no request', async () => {
    renderPage();
    await totalsRow();
    const calls = vi.mocked(operationsReport).mock.calls.length;
    fireEvent.click(document.querySelector('.ant-select-selection-item-remove')!);
    expect((await screen.findAllByText('Chọn ít nhất một chi nhánh')).length).toBeGreaterThan(0);
    expect(operationsReport).toHaveBeenCalledTimes(calls);
    expect(screen.queryByText(/^Tổng cộng/)).toBeNull();
    fireEvent.click(screen.getByText('Đặt lại bộ lọc').closest('button')!);
    expect(await totalsRow()).toBeInTheDocument();
  });

  it('R3: a period longer than 12 months is a field error and sends no request', async () => {
    renderPage();
    await totalsRow();
    const calls = vi.mocked(operationsReport).mock.calls.length;
    const [start, end] = Array.from(document.querySelectorAll<HTMLInputElement>('.ant-picker-input input'));
    fireEvent.mouseDown(start);
    fireEvent.focus(start);
    fireEvent.change(start, { target: { value: '11/2025' } });
    fireEvent.keyDown(start, { key: 'Enter', code: 'Enter', keyCode: 13 });
    fireEvent.change(end, { target: { value: '12/2026' } });
    fireEvent.keyDown(end, { key: 'Enter', code: 'Enter', keyCode: 13 });
    expect((await screen.findAllByText('Khoảng thời gian tối đa 12 tháng')).length).toBeGreaterThan(0);
    expect(operationsReport).toHaveBeenCalledTimes(calls);
  });

  it('R4: "Xuất Excel" downloads the CSV of the current filters', async () => {
    renderPage();
    await totalsRow();
    fireEvent.click(screen.getByText('Xuất Excel').closest('button')!);
    expect(download).toHaveBeenCalledTimes(1);
    const [name, text] = vi.mocked(download).mock.calls[0];
    expect(name).toBe('bao-cao-2026-10-2026-12.csv');
    expect(text.split('\r\n')).toEqual([
      'Chi nhánh,Số xe,Chuyến,Đã giao,Đúng hạn,Tỷ lệ đúng hạn (%),Doanh thu (₫)',
      'Chi nhánh Hà Nội,8,14,7,5,"71,4",223.966.000',
      'Tổng cộng,8,14,7,5,"71,4",223.966.000',
    ]);
  });

  it('"In / PDF" opens the print dialog', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderPage();
    await totalsRow();
    fireEvent.click(screen.getByText('In / PDF').closest('button')!);
    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });

  it('mobile: filters open in a bottom Drawer; the summary shows cards and a totals card', async () => {
    renderPage(390);
    expect(await screen.findByLabelText('Tổng cộng')).toBeInTheDocument();
    expect(document.querySelector('.ant-table')).toBeNull();
    expect(document.querySelector('.ant-picker-range')).toBeNull();
    await act(async () => { fireEvent.click(screen.getByText('Bộ lọc').closest('button')!); });
    const drawer = await screen.findByRole('dialog');
    expect(drawer.closest('.ant-drawer')?.className).toMatch(/ant-drawer-bottom/);
    expect(within(drawer).getByText('Kỳ báo cáo')).toBeInTheDocument();
    expect(within(drawer).getByText('Chi nhánh')).toBeInTheDocument();
  });
});

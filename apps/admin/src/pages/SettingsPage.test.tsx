import { AppRoot, TenantProvider, useTenant, useTenantSwitch } from '@staxi/basis';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TENANTS } from '../mock/tenants';
import { ServiceError } from '../services/common';
import { SettingsPage } from './SettingsPage';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));
vi.mock('../services/settings', async (importOriginal) => {
  const real = await importOriginal<typeof import('../services/settings')>();
  return { ...real, saveSettings: vi.fn(real.saveSettings) };
});

const { resetSettings, saveSettings } = await import('../services/settings');

/** Every value of the tenant `dirty` flag seen while rendering, and a tenant-switch trigger like the header's. */
const dirtySeen: boolean[] = [];
function TenantProbe() {
  const { tenant, dirty } = useTenant();
  const switchTenant = useTenantSwitch();
  dirtySeen.push(dirty);
  return <button data-testid="switch" data-tenant={tenant.id} onClick={() => void switchTenant('hcm')}>Đổi chi nhánh</button>;
}

function renderPage(width = 1280) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
  const router = createMemoryRouter(
    [
      { path: '/settings', element: <SettingsPage /> },
      { path: '/dashboard', element: <h1>Trang tổng quan</h1> },
    ],
    { initialEntries: ['/settings'] },
  );
  render(
    <AppRoot>
      <TenantProvider tenants={TENANTS}>
        <TenantProbe />
        <RouterProvider router={router} />
      </TenantProvider>
    </AppRoot>,
  );
  return router;
}

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const bar = () => screen.queryByRole('region', { name: 'Thay đổi chưa lưu' });
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
/** Clicks a button of the `nth` leave confirmation (closed confirmations stay in the DOM in jsdom). */
async function choose(button: string, nth: number) {
  await waitFor(() => expect(screen.getAllByText(button).length).toBe(nth));
  fireEvent.click(screen.getAllByText(button)[nth - 1]);
}

beforeEach(() => {
  resetSettings();
  dirtySeen.length = 0;
  vi.mocked(saveSettings).mockClear();
});
afterEach(() => Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1024 }));

describe('SettingsPage', () => {
  it('R5: an edit raises the bar; "Huỷ thay đổi" restores the saved value', async () => {
    renderPage();
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    expect(bar()).toBeNull();
    type('Tên chi nhánh', 'Chi nhánh Hà Nội mới');
    expect(await screen.findByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    fireEvent.click(within(bar()!).getByText('Huỷ thay đổi').closest('button')!);
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    expect(bar()).toBeNull();
  });

  it('R5: "Lưu" saves, hides the bar and adds the change to the history', async () => {
    renderPage();
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    type('Tên chi nhánh', 'Chi nhánh Hà Nội mới');
    fireEvent.click(within(await screen.findByRole('region', { name: 'Thay đổi chưa lưu' })).getByText('Lưu').closest('button')!);
    await waitFor(() => expect(bar()).toBeNull());
    expect(saveSettings).toHaveBeenCalledTimes(1);
    const row = screen.getByText('Chi nhánh Hà Nội mới', { selector: 'td *' }).closest('tr') as HTMLElement;
    expect(within(row).getByText('Tên chi nhánh')).toBeInTheDocument();
    expect(within(row).getByText('Chi nhánh Hà Nội')).toBeInTheDocument();
    expect(within(row).getByText('Nguyễn Thị Vân')).toBeInTheDocument();
    expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội mới');
  });

  it('R5: a service error keeps the changes and the bar', async () => {
    vi.mocked(saveSettings).mockRejectedValueOnce(new ServiceError('Service unavailable', 503, 'abc123'));
    renderPage();
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    type('Tên chi nhánh', 'Chi nhánh Hà Nội mới');
    fireEvent.click(within(await screen.findByRole('region', { name: 'Thay đổi chưa lưu' })).getByText('Lưu').closest('button')!);
    expect(await screen.findByText('Service unavailable')).toBeInTheDocument();
    expect(bar()).not.toBeNull();
    expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội mới');
  });

  it('R7: out-of-range values show field errors and nothing is saved', async () => {
    renderPage();
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Kế toán' }));
    await waitFor(() => expect(field('Thuế suất GTGT mặc định').value).toBe('8'));
    type('Thuế suất GTGT mặc định', '7');
    type('Hạn thanh toán mặc định', '121');
    fireEvent.click(within(await screen.findByRole('region', { name: 'Thay đổi chưa lưu' })).getByText('Lưu').closest('button')!);
    expect(await screen.findByText('Thuế suất chỉ nhận 0, 5, 8, 10%')).toBeInTheDocument();
    expect(screen.getByText('Hạn thanh toán từ 0 đến 120 ngày')).toBeInTheDocument();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(bar()).not.toBeNull();
  });

  it('R7: speed limit range and email format', async () => {
    renderPage();
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    type('Email liên hệ', 'hanoi@');
    expect(await screen.findByText('Email không hợp lệ')).toBeInTheDocument();
    fireEvent.click(within(bar()!).getByText('Huỷ thay đổi').closest('button')!);
    await waitFor(() => expect(bar()).toBeNull());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Vận hành' }));
    await waitFor(() => expect(field('Ngưỡng cảnh báo tốc độ').value).toBe('80'));
    type('Ngưỡng cảnh báo tốc độ', '160');
    expect(await screen.findByText('Ngưỡng tốc độ từ 30 đến 150 km/h')).toBeInTheDocument();
  });

  it('R6: switching group with changes asks first; "Ở lại" keeps them, "Bỏ thay đổi" switches', async () => {
    renderPage();
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    type('Tên chi nhánh', 'Chi nhánh Hà Nội mới');
    await screen.findByText('Có thay đổi chưa lưu');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Vận hành' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText('Lưu thay đổi trước khi rời trang?').length).toBeGreaterThan(0);
    await choose('Ở lại', 1);
    expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội mới');
    expect(screen.getByRole('menuitem', { name: 'Thông tin chi nhánh' }).className).toMatch(/selected/);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Vận hành' }));
    await choose('Bỏ thay đổi', 2);
    await waitFor(() => expect(field('Ngưỡng cảnh báo tốc độ').value).toBe('80'));
    expect(bar()).toBeNull();
    expect(saveSettings).not.toHaveBeenCalled();
  });

  it('R6: leaving the route with changes asks first; "Lưu và rời đi" saves then leaves', async () => {
    const router = renderPage();
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    type('Tên chi nhánh', 'Chi nhánh Hà Nội mới');
    await screen.findByText('Có thay đổi chưa lưu');
    await act(async () => { void router.navigate('/dashboard'); });
    await choose('Ở lại', 1);
    expect(router.state.location.pathname).toBe('/settings');
    expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội mới');

    await waitFor(() => expect([...router.state.blockers.values()].map((b) => b.state)).toEqual(['unblocked']));
    await act(async () => { void router.navigate('/dashboard'); });
    await choose('Lưu và rời đi', 2);
    expect(await screen.findByRole('heading', { name: 'Trang tổng quan' })).toBeInTheDocument();
    expect(saveSettings).toHaveBeenCalledTimes(1);
  });

  it('switching group without edits never raises the bar or the dirty flag', async () => {
    renderPage();
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    let barSeen = false;
    const observer = new MutationObserver(() => { if (bar()) barSeen = true; });
    observer.observe(document.body, { childList: true, subtree: true });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Thông báo' }));
    await waitFor(() => expect(field('Email nhận thông báo').value).toBe('dieuphoi.hn@basis.vn'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Thông tin chi nhánh' }));
    await waitFor(() => expect(field('Email liên hệ').value).toBe('hanoi@basis.vn'));
    observer.disconnect();
    expect(barSeen).toBe(false);
    expect(bar()).toBeNull();
    expect(dirtySeen).not.toContain(true);
  });

  it('R6: switching tenant with changes offers "Lưu và đổi": saves, then shows the other branch', async () => {
    renderPage();
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    type('Tên chi nhánh', 'Chi nhánh Hà Nội mới');
    await screen.findByText('Có thay đổi chưa lưu');
    fireEvent.click(screen.getByTestId('switch'));
    expect((await screen.findAllByText('Đổi sang Chi nhánh TP.HCM?')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Ở lại' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bỏ thay đổi và đổi' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu và đổi' }));
    await waitFor(() => expect(screen.getByTestId('switch').dataset.tenant).toBe('hcm'));
    expect(saveSettings).toHaveBeenCalledWith('hn', 'branch', expect.objectContaining({ name: 'Chi nhánh Hà Nội mới' }));
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh TP.HCM'));
    expect(bar()).toBeNull();
  });

  it('mobile: the group menu is a Select; history shows cards', async () => {
    renderPage(390);
    await waitFor(() => expect(field('Tên chi nhánh').value).toBe('Chi nhánh Hà Nội'));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Nhóm cấu hình' })).toBeInTheDocument();
    expect(document.querySelector('.ant-table')).toBeNull();
    expect(screen.getByLabelText('Hạn thanh toán mặc định 02/12/2026 16:40')).toBeInTheDocument();
  });
});

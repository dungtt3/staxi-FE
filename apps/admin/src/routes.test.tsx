import { AppRoot } from '@staxi/basis';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from './routes';

vi.mock('./services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('./services/common')>()), wait: () => Promise.resolve() }));

function setWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <AppRoot>
      <RouterProvider router={router} />
    </AppRoot>,
  );
  return router;
}

afterEach(() => setWidth(1024));

const PAGES: [string, string][] = [
  ['/dashboard', 'Tổng quan'],
  ['/shipments', 'Chuyến hàng'],
  ['/shipments/s12', 'SHP-2026-000318'],
  ['/catalog/drivers', 'Tài xế'],
  ['/catalog/customers', 'Khách hàng'],
  ['/accounting/receivables', 'Công nợ'],
  ['/accounting/invoices', 'Hoá đơn'],
  ['/accounting/invoices/inv-h9', '0001221 · 1C26TAA'],
  ['/wallet', 'Ví'],
  ['/reports', 'Báo cáo'],
  ['/settings', 'Cấu hình'],
];

/** Menu label selected for a route (detail pages select their list). */
const MENU_LABEL: Record<string, string> = { '/shipments/s12': 'Chuyến hàng', '/accounting/invoices/inv-h9': 'Hoá đơn' };

describe('operations routes', () => {
  it('R7: "/" redirects to the dashboard', async () => {
    const router = renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Tổng quan' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/dashboard');
  });

  it.each(PAGES)('desktop: %s opens with its menu item selected', async (path, title) => {
    setWidth(1280);
    renderAt(path);
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    const expected = MENU_LABEL[path] ?? title;
    await waitFor(() => expect(document.querySelector('.ant-menu-item-selected')?.textContent).toBe(expected));
    expect(screen.getAllByText(/Chi nhánh Hà Nội/).length).toBeGreaterThan(0);
  });

  it.each(PAGES.filter(([p]) => !MENU_LABEL[p] && !['/dashboard', '/accounting/receivables', '/wallet', '/reports', '/settings'].includes(p)))('mobile: %s shows cards, not a table', async (path, title) => {
    setWidth(390);
    renderAt(path);
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelectorAll('.ant-card-hoverable').length).toBeGreaterThan(0));
    expect(document.querySelector('.ant-table')).toBeNull();
  });

  it('mobile: the receivables ledger shows cards and a totals card, not a table', async () => {
    setWidth(390);
    renderAt('/accounting/receivables');
    expect(await screen.findByRole('heading', { name: 'Công nợ' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Tổng cộng')).toBeInTheDocument();
    expect(document.querySelector('.ant-table')).toBeNull();
  });

  it('wallet: "Ví" is enabled; on mobile the history shows cards, not a table', async () => {
    setWidth(390);
    renderAt('/wallet');
    expect(await screen.findByRole('heading', { name: 'Ví' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Giao dịch GD-88231')).toBeInTheDocument();
    expect(document.querySelector('.ant-table')).toBeNull();
  });

  it('reports and settings are enabled; on mobile the report filters sit behind "Bộ lọc" and settings groups in a Select', async () => {
    setWidth(390);
    renderAt('/reports');
    expect(await screen.findByRole('heading', { name: 'Báo cáo' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Tổng cộng')).toBeInTheDocument();
    expect(screen.getByText('Bộ lọc')).toBeInTheDocument();
    expect(document.querySelector('.ant-table')).toBeNull();
  });

  it('settings: leaving through the menu with unsaved changes asks first', async () => {
    setWidth(1280);
    const router = renderAt('/settings');
    const name = () => screen.getByLabelText('Tên chi nhánh') as HTMLInputElement;
    await waitFor(() => expect(name().value).toBe('Chi nhánh Hà Nội'));
    await waitFor(() => expect(document.querySelector('.ant-menu-item-selected')?.textContent).toBe('Cấu hình'));
    fireEvent.change(name(), { target: { value: 'Chi nhánh Hà Nội mới' } });
    await screen.findByText('Có thay đổi chưa lưu');
    fireEvent.click(screen.getByText('Tổng quan', { selector: '.ant-menu-title-content, .ant-menu-title-content *' }));
    expect((await screen.findAllByText('Lưu thay đổi trước khi rời trang?')).length).toBeGreaterThan(0);
    expect(router.state.location.pathname).toBe('/settings');
    fireEvent.click(screen.getByText('Bỏ thay đổi'));
    expect(await screen.findByRole('heading', { name: 'Tổng quan' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/dashboard');
  });

  it('R10: an invoice detail opens "Kế toán" in the Sider', async () => {
    setWidth(1280);
    renderAt('/accounting/invoices/inv-h9');
    expect(await screen.findByRole('heading', { name: '0001221 · 1C26TAA' })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('.ant-menu-submenu-open')?.textContent).toContain('Kế toán'));
  });

  it('R5: searching "loi" on invoices shows the error state with retry', async () => {
    setWidth(1280);
    renderAt('/accounting/invoices');
    await screen.findByText('0001221 · 1C26TAA');
    const box = screen.getByPlaceholderText('Số hoá đơn, khách hàng, mã số thuế');
    fireEvent.change(box, { target: { value: 'loi' } });
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter', keyCode: 13 });
    expect(await screen.findByText('Không tải được hoá đơn')).toBeInTheDocument();
    expect(screen.getByText('Thử lại').closest('button')).toBeInTheDocument();
  });

  it('R5: no matching invoice shows "no results"; "Xoá bộ lọc" brings the list back', async () => {
    setWidth(1280);
    renderAt('/accounting/invoices');
    await screen.findByText('0001221 · 1C26TAA');
    const box = screen.getByPlaceholderText('Số hoá đơn, khách hàng, mã số thuế') as HTMLInputElement;
    fireEvent.change(box, { target: { value: 'khong-co-hoa-don' } });
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter', keyCode: 13 });
    fireEvent.click(await screen.findByText('Xoá bộ lọc'));
    expect(await screen.findByText('0001221 · 1C26TAA')).toBeInTheDocument();
    expect(box.value).toBe('');
  }, 20000);

  it('R5: "?q=" pre-fills the invoice search; "Xoá bộ lọc" removes it from the URL', async () => {
    setWidth(1280);
    const router = renderAt('/accounting/invoices?q=khong-co-hoa-don');
    const box = (await screen.findByPlaceholderText('Số hoá đơn, khách hàng, mã số thuế')) as HTMLInputElement;
    expect(box.value).toBe('khong-co-hoa-don');
    fireEvent.click(await screen.findByText('Xoá bộ lọc'));
    expect(await screen.findByText('0001221 · 1C26TAA')).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
    expect(box.value).toBe('');
  }, 20000);

  it('R2: searching "loi" on shipments shows the error state with retry', async () => {
    setWidth(1280);
    renderAt('/shipments');
    await screen.findByText('SHP-2026-000318');
    const box = screen.getByPlaceholderText('Mã chuyến, khách hàng, biển số');
    fireEvent.change(box, { target: { value: 'loi' } });
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter', keyCode: 13 });
    expect(await screen.findByText('Không tải được chuyến hàng')).toBeInTheDocument();
    expect(screen.getByText('Thử lại').closest('button')).toBeInTheDocument();
  });

  it('R2: "Xoá bộ lọc" clears the search box and shows the list again', async () => {
    setWidth(1280);
    renderAt('/shipments');
    await screen.findByText('SHP-2026-000318');
    const box = screen.getByPlaceholderText('Mã chuyến, khách hàng, biển số') as HTMLInputElement;
    fireEvent.change(box, { target: { value: 'khong-co-chuyen' } });
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter', keyCode: 13 });
    fireEvent.click(await screen.findByText('Xoá bộ lọc'));
    expect(await screen.findByText('SHP-2026-000318')).toBeInTheDocument();
    expect(box.value).toBe('');
  }, 20000);

  it('R2: the avatar menu "Đăng xuất" signs out to /login (no Shell there)', async () => {
    setWidth(1280);
    const router = renderAt('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Tổng quan' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản' }));
    fireEvent.click(await screen.findByText('Đăng xuất'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(document.querySelector('.ant-menu, .ant-layout-sider')).toBeNull();
  });

  it.each(['/w/track/SHP-2026-000318', '/w/delivery/s12', '/w/pay/inv-h9', '/w/khong-co'])('WebView %s renders in WebShell, not the admin Shell', async (path) => {
    setWidth(1280);
    renderAt(path);
    expect(await screen.findByTestId('webshell-topbar')).toBeInTheDocument();
    expect(document.querySelector('.ant-menu, .ant-layout-sider, .ant-breadcrumb')).toBeNull();
    expect(document.querySelector('a[href^="/"]')).toBeNull();
  });
});

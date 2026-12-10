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
];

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
    const expected = path.startsWith('/shipments') ? 'Chuyến hàng' : title;
    await waitFor(() => expect(document.querySelector('.ant-menu-item-selected')?.textContent).toBe(expected));
    expect(screen.getAllByText(/Chi nhánh Hà Nội/).length).toBeGreaterThan(0);
  });

  it.each(PAGES.filter(([p]) => p !== '/shipments/s12' && p !== '/dashboard'))('mobile: %s shows cards, not a table', async (path, title) => {
    setWidth(390);
    renderAt(path);
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelectorAll('.ant-card-hoverable').length).toBeGreaterThan(0));
    expect(document.querySelector('.ant-table')).toBeNull();
  });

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
});

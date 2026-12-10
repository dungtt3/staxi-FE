import { AppRoot } from '@staxi/basis';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentSession } from '../services/auth';
import { LoginPage } from './LoginPage';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));

function renderLogin(width: number) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
  const router = createMemoryRouter(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '/dashboard', element: <h1>Tổng quan</h1> },
    ],
    { initialEntries: ['/login'] },
  );
  render(
    <AppRoot>
      <RouterProvider router={router} />
    </AppRoot>,
  );
  return router;
}

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

beforeEach(() => sessionStorage.clear());

describe('LoginPage', () => {
  it('R1: empty fields show field errors and stay on /login', async () => {
    const router = renderLogin(390);
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Nhập tên đăng nhập')).toBeInTheDocument();
    expect(screen.getByText('Nhập mật khẩu')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('R1: password "sai" shows the form error and clears the password', async () => {
    const router = renderLogin(390);
    fireEvent.change(field('Tên đăng nhập'), { target: { value: 'van.nt' } });
    fireEvent.change(field('Mật khẩu'), { target: { value: 'sai' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Sai tên đăng nhập hoặc mật khẩu')).toBeInTheDocument();
    await waitFor(() => expect(field('Mật khẩu').value).toBe(''));
    expect(field('Tên đăng nhập').value).toBe('van.nt');
    expect(router.state.location.pathname).toBe('/login');
    expect(currentSession()).toBeUndefined();
  });

  it('R1: a valid pair signs in to /dashboard without storing the password', async () => {
    const router = renderLogin(1280);
    fireEvent.change(field('Tên đăng nhập'), { target: { value: 'van.nt' } });
    fireEvent.change(field('Mật khẩu'), { target: { value: 'matkhau' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByRole('heading', { name: 'Tổng quan' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/dashboard');
    expect(currentSession()).toEqual({ username: 'van.nt' });
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('matkhau');
  });

  it('brand panel only from xl; large controls and a block submit on every device', async () => {
    renderLogin(1280);
    expect(screen.getByLabelText('Giới thiệu')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toHaveClass('ant-btn-block', 'ant-btn-lg');
  });

  it('below xl the brand panel is hidden', async () => {
    renderLogin(1024);
    expect(screen.queryByLabelText('Giới thiệu')).toBeNull();
    expect(field('Tên đăng nhập').closest('.ant-input-affix-wrapper')).toHaveClass('ant-input-affix-wrapper-lg');
  });
});

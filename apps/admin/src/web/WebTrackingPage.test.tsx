import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWeb } from './renderWeb';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));

afterEach(() => {
  delete window.StaxiBridge;
});

describe('WebTrackingPage', () => {
  it('R4: shows status, timeline, driver first name and plate; no admin Shell', async () => {
    renderWeb('/w/track/SHP-2026-000318');
    expect(await screen.findByRole('heading', { name: 'Trạng thái: Đang vận chuyển' })).toBeInTheDocument();
    expect(screen.getByText('29H-975.31')).toBeInTheDocument();
    expect(screen.getByText('Giang')).toBeInTheDocument();
    expect(screen.queryByText(/Vũ Thị Giang/)).toBeNull();
    expect(document.querySelector('.ant-timeline')).not.toBeNull();
    expect(screen.getByText(/Dự kiến giao trước/)).toBeInTheDocument();
    // Minimal top bar in a normal browser; no Sider, Header menu, tenant switcher or Breadcrumb.
    expect(screen.getByTestId('webshell-topbar')).toHaveTextContent('Theo dõi đơn');
    expect(document.querySelector('.ant-menu, .ant-layout-sider, .ant-breadcrumb')).toBeNull();
    expect(screen.queryByText(/Chi nhánh Hà Nội/)).toBeInTheDocument(); // carrier from the shipment, not a switcher
    const call = screen.getByRole('link', { name: /Gọi tài xế/ });
    expect(call).toHaveAttribute('href', 'tel:0912000666');
    expect(screen.getByTestId('webshell-footer')).toContainElement(call);
  });

  it('R4: an unknown code shows "Không tìm thấy đơn hàng"', async () => {
    renderWeb('/w/track/SHP-0000-000000');
    expect(await screen.findByText('Không tìm thấy đơn hàng')).toBeInTheDocument();
    expect(screen.queryByText('Gọi tài xế')).toBeNull();
  });

  it('a pending shipment shows no driver or plate', async () => {
    renderWeb('/w/track/SHP-2026-000320');
    expect(await screen.findByRole('heading', { name: 'Trạng thái: Chờ xử lý' })).toBeInTheDocument();
    expect(screen.queryByText('Tài xế')).toBeNull();
    expect(screen.queryByText('Gọi tài xế')).toBeNull();
  });

  it('R3: ?app=driver without the bridge keeps the top bar', async () => {
    renderWeb('/w/track/SHP-2026-000318?app=driver');
    await screen.findByRole('heading', { name: 'Trạng thái: Đang vận chuyển' });
    expect(screen.getByTestId('webshell-topbar')).toBeInTheDocument();
  });

  it('R3: in the app (flag + bridge) the top bar is hidden and "Gọi tài xế" uses the bridge', async () => {
    const openPhone = vi.fn();
    window.StaxiBridge = { openPhone };
    renderWeb('/w/track/SHP-2026-000318?app=customer');
    await screen.findByRole('heading', { name: 'Trạng thái: Đang vận chuyển' });
    expect(screen.queryByTestId('webshell-topbar')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: /Gọi tài xế/ }));
    expect(openPhone).toHaveBeenCalledWith('0912000666');
  });
});

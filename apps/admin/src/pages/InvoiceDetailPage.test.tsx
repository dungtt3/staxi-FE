import { AppRoot, TenantProvider } from '@staxi/basis';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TENANTS } from '../mock/tenants';
import { ServiceError } from '../services/common';
import { InvoiceDetailPage } from './InvoiceDetailPage';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));
vi.mock('../services/invoices', async (importOriginal) => {
  const real = await importOriginal<typeof import('../services/invoices')>();
  return { ...real, recordPayment: vi.fn(real.recordPayment) };
});

const { recordPayment, resetInvoices } = await import('../services/invoices');

function renderAt(path: string, tenantId = 'hn') {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
  const router = createMemoryRouter(
    [
      { path: '/accounting/invoices/:id', element: <InvoiceDetailPage /> },
      { path: '/accounting/invoices', element: <div>Danh sách hoá đơn</div> },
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

beforeEach(() => {
  resetInvoices();
  vi.mocked(recordPayment).mockClear();
});

describe('InvoiceDetailPage', () => {
  it('shows the document: parties with tax codes, lines, VAT, total and amount in words', async () => {
    renderAt('/accounting/invoices/inv-h9');
    expect(await screen.findByRole('heading', { name: '0001221 · 1C26TAA' })).toBeInTheDocument();
    expect(screen.getByText('Mã số thuế: 0109876543-001')).toBeInTheDocument();
    expect(screen.getByText('Mã số thuế: 0101234567')).toBeInTheDocument();
    expect(screen.getByText('Thuế GTGT (8%)')).toBeInTheDocument();
    expect(screen.getByText('Hai mươi bảy triệu ba trăm hai mươi tư nghìn đồng')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sửa/ })).toBeNull();
  });

  it('R6: an unknown id shows "not found" with a way back', async () => {
    renderAt('/accounting/invoices/khong-co');
    expect(await screen.findByText('Không tìm thấy hoá đơn')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Về danh sách hoá đơn' }));
    expect(await screen.findByText('Danh sách hoá đơn')).toBeInTheDocument();
  });

  it("R6: another tenant's invoice is not found", async () => {
    renderAt('/accounting/invoices/inv-h9', 'hcm');
    expect(await screen.findByText('Không tìm thấy hoá đơn')).toBeInTheDocument();
  });

  it('R7: amount above the amount due is a field error', async () => {
    renderAt('/accounting/invoices/inv-h9');
    fireEvent.click(await screen.findByRole('button', { name: /Ghi nhận thanh toán/ }));
    const dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText('Số tiền') as HTMLInputElement;
    await waitFor(() => expect(amount.value).toBe('27.324.000'));
    fireEvent.change(amount, { target: { value: '30000000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận' }));
    expect(await within(dialog).findByText('Không vượt quá số còn phải thu 27.324.000 ₫')).toBeInTheDocument();
    expect(recordPayment).not.toHaveBeenCalled();
  });

  it('R7: an empty amount is a required-field error', async () => {
    renderAt('/accounting/invoices/inv-h9');
    fireEvent.click(await screen.findByRole('button', { name: /Ghi nhận thanh toán/ }));
    const dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText('Số tiền') as HTMLInputElement;
    await waitFor(() => expect(amount.value).toBe('27.324.000'));
    fireEvent.change(amount, { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận' }));
    expect(await within(dialog).findByText('Nhập số tiền')).toBeInTheDocument();
    expect(recordPayment).not.toHaveBeenCalled();
  });

  it('R7: a partial payment → "Thanh toán một phần" and a history entry', async () => {
    renderAt('/accounting/invoices/inv-h9');
    fireEvent.click(await screen.findByRole('button', { name: /Ghi nhận thanh toán/ }));
    const dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText('Số tiền') as HTMLInputElement;
    await waitFor(() => expect(amount.value).toBe('27.324.000'));
    fireEvent.change(amount, { target: { value: '10000000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận' }));
    expect(await screen.findByText('Ghi nhận thanh toán 10.000.000 ₫')).toBeInTheDocument();
    expect(screen.getAllByText('Thanh toán một phần').length).toBeGreaterThan(0);
  });

  it('R7: a service error keeps the Modal open with its values', async () => {
    vi.mocked(recordPayment).mockRejectedValueOnce(new ServiceError('Service unavailable', 503, 'abc123'));
    renderAt('/accounting/invoices/inv-h9');
    fireEvent.click(await screen.findByRole('button', { name: /Ghi nhận thanh toán/ }));
    const dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText('Số tiền') as HTMLInputElement;
    await waitFor(() => expect(amount.value).toBe('27.324.000'));
    fireEvent.change(amount, { target: { value: '5000000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận' }));
    expect(await screen.findByText('Service unavailable')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(amount.value).toBe('5.000.000');
  });

  it('R8: a paid invoice offers neither payment nor cancel', async () => {
    renderAt('/accounting/invoices/inv-h3');
    expect(await screen.findByRole('heading', { name: '0001205 · 1C26TAA' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ghi nhận thanh toán/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Huỷ hoá đơn' })).toBeNull();
  });

  it('R8: cancelling needs a reason and adds an audit entry', async () => {
    renderAt('/accounting/invoices/inv-h11');
    fireEvent.click(await screen.findByRole('button', { name: 'Huỷ hoá đơn' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ hoá đơn' }));
    expect(await within(dialog).findByText('Chọn lý do', { selector: '.ant-form-item-explain-error' })).toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByRole('combobox'));
    fireEvent.click(await screen.findByTitle('Khách huỷ dịch vụ'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ hoá đơn' }));
    expect(await screen.findByText('Lý do huỷ: Khách huỷ dịch vụ')).toBeInTheDocument();
    expect(screen.getByText('Huỷ hoá đơn', { selector: '.ant-timeline *' })).toBeInTheDocument();
    expect(screen.getAllByText('Đã huỷ').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Ghi nhận thanh toán/ })).toBeNull();
  });
});

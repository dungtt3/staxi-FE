import { formatMoney } from '@staxi/basis';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWeb } from './renderWeb';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));

vi.mock('../services/invoices', async (importOriginal) => {
  const real = await importOriginal<typeof import('../services/invoices')>();
  return { ...real, payInvoiceOnline: vi.fn(real.payInvoiceOnline) };
});

const { getPublicInvoice, payInvoiceOnline, resetInvoices } = await import('../services/invoices');

beforeEach(() => resetInvoices());
afterEach(() => {
  delete window.StaxiBridge;
});

describe('WebPaymentPage', () => {
  it('R7: unpaid invoice → gateway step → service records the payment → success; bridge told in-app', async () => {
    const paymentResult = vi.fn();
    window.StaxiBridge = { paymentResult };
    const before = (await getPublicInvoice('inv-h9'))!;
    renderWeb('/w/pay/inv-h9?app=customer');
    expect(await screen.findByText(formatMoney(before.due), { selector: 'h2' })).toBeInTheDocument();
    expect(screen.getByText('0001221 · 1C26TAA')).toBeInTheDocument();
    expect(screen.queryByTestId('webshell-topbar')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `Thanh toán ${formatMoney(before.due)}` }));
    expect(await screen.findByText('Cổng thanh toán (mô phỏng)')).toBeInTheDocument();
    expect(document.querySelector('input')).toBeNull(); // no card fields on our page
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận thanh toán' }));
    expect(await screen.findByText('Thanh toán thành công')).toBeInTheDocument();
    expect(screen.getByText(/Trạng thái: Đã thanh toán/)).toBeInTheDocument();
    expect((await getPublicInvoice('inv-h9'))!.status).toBe('paid');
    expect(paymentResult).toHaveBeenCalledWith({ invoiceId: 'inv-h9', status: 'paid', amount: before.due });
  });

  it('R7: the Result follows the returned status; a partial payment shows what is still due and is reported as such', async () => {
    const paymentResult = vi.fn();
    window.StaxiBridge = { paymentResult };
    const before = (await getPublicInvoice('inv-h9'))!;
    vi.mocked(payInvoiceOnline).mockResolvedValueOnce({ ...before, status: 'partial', paid: 1_000_000, due: before.due - 1_000_000 });
    renderWeb('/w/pay/inv-h9?app=customer');
    fireEvent.click(await screen.findByRole('button', { name: /^Thanh toán / }));
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận thanh toán' }));
    expect(await screen.findByText('Thanh toán chưa hoàn tất')).toBeInTheDocument();
    expect(screen.queryByText('Thanh toán thành công')).toBeNull();
    expect(screen.getByText(new RegExp(`Còn phải thanh toán ${formatMoney(before.due - 1_000_000)}`))).toBeInTheDocument();
    expect(paymentResult).toHaveBeenCalledWith({ invoiceId: 'inv-h9', status: 'partial', amount: 1_000_000 });
  });

  it('R7: cancelling at the gateway goes back with "Đã huỷ thanh toán"', async () => {
    renderWeb('/w/pay/inv-h9');
    fireEvent.click(await screen.findByRole('button', { name: /^Thanh toán / }));
    fireEvent.click(await screen.findByRole('button', { name: 'Huỷ' }));
    expect(await screen.findByText('Đã huỷ thanh toán')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Thanh toán / })).toBeInTheDocument();
    expect((await getPublicInvoice('inv-h9'))!.paid).toBe(0);
    expect(screen.getByTestId('webshell-topbar')).toHaveTextContent('Thanh toán');
  });

  it.each([
    ['inv-h3', 'Hoá đơn đã được thanh toán'],
    ['inv-h13', 'Hoá đơn đã huỷ'],
  ])('R7: %s shows a Result without a pay button', async (id, title) => {
    renderWeb(`/w/pay/${id}`);
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thanh toán/ })).toBeNull();
    expect(screen.queryByTestId('webshell-footer')).toBeNull();
  });

  it('an unknown or draft invoice is not found', async () => {
    renderWeb('/w/pay/inv-h12');
    expect(await screen.findByText('Không tìm thấy hoá đơn')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: /Thanh toán/ })).toBeNull());
  });
});

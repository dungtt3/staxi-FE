import { AMOUNT_NEGATIVE, AppRoot, TenantProvider } from '@staxi/basis';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TENANTS } from '../mock/tenants';
import { ServiceError } from '../services/common';
import { ReceivablesPage } from './ReceivablesPage';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));
vi.mock('../services/invoices', async (importOriginal) => {
  const real = await importOriginal<typeof import('../services/invoices')>();
  return { ...real, reconcile: vi.fn(real.reconcile) };
});

const { reconcile, resetInvoices } = await import('../services/invoices');

function renderPage() {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
  return render(
    <AppRoot>
      <TenantProvider tenants={TENANTS}>
        <MemoryRouter>
          <ReceivablesPage />
        </MemoryRouter>
      </TenantProvider>
    </AppRoot>,
  );
}

const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement;

beforeEach(() => {
  resetInvoices();
  vi.mocked(reconcile).mockClear();
});

describe('ReceivablesPage', () => {
  it('R2: zero movements show "—"; a credit balance is red with a real minus sign', async () => {
    renderPage();
    await screen.findByText('Công ty TNHH Bao bì Đông Á');
    const cells = within(rowOf('Công ty TNHH Bao bì Đông Á')).getAllByRole('cell').map((c) => c.textContent);
    expect(cells.slice(1)).toEqual(['\u22122.000.000 ₫', '—', '—', '\u22122.000.000 ₫', '—', '—']);
    const closing = within(rowOf('Công ty TNHH Bao bì Đông Á')).getAllByText('\u22122.000.000 ₫')[1];
    expect(closing).toHaveStyle({ color: AMOUNT_NEGATIVE });
  });

  it('R1: the totals row sums the columns', async () => {
    renderPage();
    const total = (await screen.findByText(/^Tổng cộng · 5 khách hàng/)).closest('tr') as HTMLElement;
    expect(within(total).getByText('119.026.000 ₫')).toBeInTheDocument();
  });

  it('R3: ageing shows each bucket with label and amount', async () => {
    renderPage();
    expect(await screen.findByText('Quá hạn > 90 ngày')).toBeInTheDocument();
    expect(screen.getAllByText('20.240.000 ₫').length).toBeGreaterThan(0);
  });

  it('R4: "Đối soát" confirms, marks the period and adds an audit entry', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Đối soát/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Đối soát công nợ kỳ 12/2026?')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đối soát' }));
    expect(await screen.findByText('Đã đối soát', { selector: '.ant-tag *, .ant-tag' })).toBeInTheDocument();
    expect(screen.getByText('Đối soát công nợ kỳ 12/2026')).toBeInTheDocument();
    // The header action is gone (the closing Modal may still be animating out).
    expect(screen.queryAllByRole('button', { name: /Đối soát/ }).filter((b) => !b.closest('.ant-modal'))).toEqual([]);
  });

  it('R4: a service error keeps the period unreconciled', async () => {
    vi.mocked(reconcile).mockRejectedValueOnce(new ServiceError('Service unavailable', 503, 'abc123'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Đối soát/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đối soát' }));
    expect(await screen.findByText('Service unavailable')).toBeInTheDocument();
    await waitFor(() => expect(reconcile).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Chưa đối soát')).toBeInTheDocument();
  });
});

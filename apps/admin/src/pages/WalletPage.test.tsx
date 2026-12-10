import { AMOUNT_NEGATIVE, AMOUNT_POSITIVE, AppRoot, TenantProvider } from '@staxi/basis';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TENANTS } from '../mock/tenants';
import { WalletPage } from './WalletPage';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));

const { resetWallet, settlePending } = await import('../services/wallet');

function renderPage(width = 1280) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
  return render(
    <AppRoot>
      <TenantProvider tenants={TENANTS}>
        <MemoryRouter>
          <WalletPage />
        </MemoryRouter>
      </TenantProvider>
    </AppRoot>,
  );
}

const value = (label: string) => screen.getByLabelText(label).textContent;

async function withdraw(amount: string, otp: string) {
  fireEvent.click(await screen.findByRole('button', { name: /Rút tiền/ }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Số tiền rút'), { target: { value: amount } });
  expect(await within(dialog).findByText('5.500 ₫')).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }));
  expect(await within(dialog).findByText('Thực nhận')).toBeInTheDocument();
  expect(within(dialog).getByText(/^(Trong ngày làm việc|Ngày làm việc tiếp theo)$/)).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận' }));
  expect(await within(dialog).findByText('Môi trường thử: mã OTP 123456')).toBeInTheDocument();
  const cells = dialog.querySelectorAll<HTMLInputElement>('.ant-otp input');
  otp.split('').forEach((d, i) => fireEvent.input(cells[i], { target: { value: d } }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Rút tiền' }));
  return dialog;
}

const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

beforeEach(() => resetWallet());
afterEach(() => {
  vi.restoreAllMocks();
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
  else delete (navigator as { clipboard?: unknown }).clipboard;
});

describe('WalletPage', () => {
  it('R1: the balance section leads with available, on hold and credit line', async () => {
    renderPage();
    await screen.findByLabelText('Số dư khả dụng');
    expect(value('Số dư khả dụng')).toBe('71.898.300 ₫');
    expect(value('Tạm giữ')).toBe('3.000.000 ₫');
    expect(value('Hạn mức tín dụng')).toBe('30.000.000 ₫');
    expect(value('Số dư ghi sổ')).toBe('74.898.300 ₫');
  });

  it('history: signed amounts in green/red, type tag and status', async () => {
    renderPage();
    const row = (await screen.findByText('GD-88190')).closest('tr') as HTMLElement;
    expect(within(row).getByText('+15.000.000 ₫')).toHaveStyle({ color: AMOUNT_POSITIVE });
    expect(within(row).getByText('Nạp')).toBeInTheDocument();
    const charge = screen.getByText('GD-88204').closest('tr') as HTMLElement;
    expect(within(charge).getByText('−230.000 ₫')).toHaveStyle({ color: AMOUNT_NEGATIVE });
    expect(within(screen.getByText('GD-88231').closest('tr') as HTMLElement).getByText('Đang xử lý')).toBeInTheDocument();
  });

  it('R4: withdrawal shows "Đang xử lý", holds the amount and changes the settled balance only when it settles', async () => {
    renderPage();
    await screen.findByLabelText('Số dư khả dụng');
    await withdraw('5000000', '123456');
    await waitFor(() => expect(value('Tạm giữ')).toBe('8.000.000 ₫'));
    expect(value('Số dư khả dụng')).toBe('66.898.300 ₫');
    expect(value('Số dư ghi sổ')).toBe('74.898.300 ₫');
    expect(screen.getByText(/Lệnh rút GD-88232 đang xử lý/)).toBeInTheDocument();
    const row = (await screen.findByText('GD-88232')).closest('tr') as HTMLElement;
    expect(within(row).getByText('Đang xử lý')).toBeInTheDocument();

    settlePending('hn');
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới số dư' }));
    await waitFor(() => expect(value('Số dư ghi sổ')).toBe('69.898.300 ₫'));
    expect(value('Số dư khả dụng')).toBe('66.898.300 ₫');
    expect(value('Tạm giữ')).toBe('3.000.000 ₫');
    expect(await screen.findByText('Lệnh rút GD-88232 đã hoàn tất')).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByText('GD-88232').closest('tr') as HTMLElement).getByText('Thành công')).toBeInTheDocument());
  }, 20000);

  it('R4: a failed withdrawal is reported as an error and the hold returns to the available balance', async () => {
    renderPage();
    await screen.findByLabelText('Số dư khả dụng');
    await withdraw('5000000', '123456');
    await waitFor(() => expect(value('Tạm giữ')).toBe('8.000.000 ₫'));
    settlePending('hn', 'failed');
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới số dư' }));
    expect(await screen.findByText('Lệnh rút GD-88232 thất bại, tiền đã hoàn về số dư khả dụng')).toBeInTheDocument();
    expect(value('Số dư khả dụng')).toBe('71.898.300 ₫');
    expect(value('Số dư ghi sổ')).toBe('74.898.300 ₫');
    expect(screen.queryByText('Lệnh rút GD-88232 đã hoàn tất')).toBeNull();
    await waitFor(() => expect(within(screen.getByText('GD-88232').closest('tr') as HTMLElement).getByText('Thất bại')).toBeInTheDocument());
  }, 20000);

  it('R4: a wrong OTP is a field error and changes nothing', async () => {
    renderPage();
    await screen.findByLabelText('Số dư khả dụng');
    const dialog = await withdraw('5000000', '000000');
    expect(await within(dialog).findByText('Mã OTP không đúng')).toBeInTheDocument();
    expect(value('Số dư khả dụng')).toBe('71.898.300 ₫');
    expect(value('Tạm giữ')).toBe('3.000.000 ₫');
    expect(screen.queryByText('GD-88232')).toBeNull();
  }, 20000);

  it('R3: amounts below the minimum or above the available balance are field errors', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Rút tiền/ }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText('Số tiền rút');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }));
    expect(await within(dialog).findByText('Nhập số tiền rút')).toBeInTheDocument();
    expect(dialog.querySelector('.ant-form-item-optional')).toBeNull();
    fireEvent.change(input, { target: { value: '50000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }));
    expect(await within(dialog).findByText('Số tiền rút tối thiểu 100.000 ₫')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '80000000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }));
    expect(await within(dialog).findByText('Không vượt quá số dư khả dụng 71.898.300 ₫')).toBeInTheDocument();
  });

  it('R5: top-up shows the transfer details with copy buttons and a QR code', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Nạp tiền/ }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('NAP HN 7K2Q')).toBeInTheDocument();
    expect(within(drawer).getByText('0011004398217')).toBeInTheDocument();
    expect(drawer.querySelector('.ant-qrcode')).not.toBeNull();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Sao chép nội dung chuyển khoản' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('NAP HN 7K2Q'));
    expect(await screen.findByText('Đã sao chép nội dung chuyển khoản')).toBeInTheDocument();

    writeText.mockRejectedValueOnce(new Error('denied'));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Sao chép số tài khoản' }));
    expect(await screen.findByText('Không sao chép được số tài khoản, hãy chọn và sao chép thủ công')).toBeInTheDocument();
  });

  it('R6: searching "loi" shows the history error state; no match shows "Xoá bộ lọc"', async () => {
    renderPage();
    await screen.findByText('GD-88231');
    const box = screen.getByPlaceholderText('Mã GD, nội dung') as HTMLInputElement;
    fireEvent.change(box, { target: { value: 'loi' } });
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter', keyCode: 13 });
    fireEvent.keyUp(box, { key: 'Enter', code: 'Enter', keyCode: 13 });
    expect(await screen.findByText('Không tải được giao dịch')).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'khong-co' } });
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter', keyCode: 13 });
    fireEvent.click(await screen.findByText('Xoá bộ lọc'));
    expect(await screen.findByText('GD-88231')).toBeInTheDocument();
    expect(box.value).toBe('');
  });

  it('mobile: history renders cards, not a table', async () => {
    renderPage(390);
    expect(await screen.findByLabelText('Giao dịch GD-88231')).toBeInTheDocument();
    expect(document.querySelector('.ant-table')).toBeNull();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppRoot } from '../theme/AppRoot';
import { ReasonConfirmModal, TypedConfirmModal } from './confirm';

describe('TypedConfirmModal (R7)', () => {
  it('keeps the danger button disabled until the code matches exactly', async () => {
    const onConfirm = vi.fn();
    render(
      <AppRoot>
        <TypedConfirmModal open title="Xoá vĩnh viễn chi nhánh Hải Phòng?" description="Không thể hoàn tác." code="HAIPHONG" okText="Xoá vĩnh viễn" onConfirm={onConfirm} onCancel={() => {}} />
      </AppRoot>,
    );
    const ok = await screen.findByRole('button', { name: 'Xoá vĩnh viễn' });
    expect(ok).toBeDisabled();
    const input = screen.getByLabelText('Gõ HAIPHONG để xác nhận');
    await userEvent.type(input, 'haiphong');
    expect(ok).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, 'HAIPHONG');
    expect(ok).toBeEnabled();
    await userEvent.click(ok);
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

describe('ReasonConfirmModal', () => {
  it('requires a note when the reason is the one marked "note required"', async () => {
    const onConfirm = vi.fn();
    render(
      <AppRoot>
        <ReasonConfirmModal open title="Huỷ chuyến?" reasons={[{ value: 'a', label: 'Khách huỷ đơn' }, { value: 'other', label: 'Khác' }]} noteRequiredFor="other" okText="Huỷ chuyến" cancelText="Không huỷ" onConfirm={onConfirm} onCancel={() => {}} />
      </AppRoot>,
    );
    fireEvent.mouseDown(await screen.findByRole('combobox'));
    await waitFor(() => expect(document.querySelector('.ant-select-item-option[title="Khác"]')).not.toBeNull());
    fireEvent.click(document.querySelector('.ant-select-item-option[title="Khác"]')!);
    await userEvent.click(screen.getByRole('button', { name: 'Huỷ chuyến' }));
    expect(await screen.findByText('Nhập ghi chú')).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Ghi chú'), 'Khách đổi ngày');
    await userEvent.click(screen.getByRole('button', { name: 'Huỷ chuyến' }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ reason: 'other', note: 'Khách đổi ngày' }));
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppRoot } from '../theme/AppRoot';
import { TypedConfirmModal } from './confirm';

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

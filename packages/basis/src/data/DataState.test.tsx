import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataState } from './DataState';

describe('DataState (R5)', () => {
  it('shows content when ready', () => {
    render(<DataState status="ready" objectName="xe">rows</DataState>);
    expect(screen.getByText('rows')).toBeInTheDocument();
  });

  it('shows a skeleton while loading, not the content', () => {
    const { container } = render(<DataState status="loading" objectName="xe">rows</DataState>);
    expect(screen.queryByText('rows')).not.toBeInTheDocument();
    expect(container.querySelector('.ant-skeleton')).not.toBeNull();
  });

  it('first-use empty state shows its action', () => {
    render(<DataState status="empty" objectName="xe" emptyActions={<button>Thêm xe</button>}>rows</DataState>);
    expect(screen.getByText('Chưa có xe nào')).toBeInTheDocument();
    expect(screen.getByText('Thêm xe')).toBeInTheDocument();
  });

  it('no results offers to clear filters', async () => {
    const clear = vi.fn();
    render(<DataState status="noResults" objectName="xe" query="29K" onClearFilters={clear}>rows</DataState>);
    expect(screen.getByText('Không tìm thấy xe khớp "29K"')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Xoá bộ lọc' }));
    expect(clear).toHaveBeenCalledOnce();
  });

  it('error shows code and request id and retries', async () => {
    const retry = vi.fn();
    render(<DataState status="error" objectName="xe" onRetry={retry} error={{ code: 503, requestId: 'a81f2c' }}>rows</DataState>);
    expect(screen.getByText('Không tải được xe')).toBeInTheDocument();
    expect(screen.getByText(/Mã lỗi 503/)).toHaveTextContent('req a81f2c');
    await userEvent.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('stale data keeps the content under a warning', () => {
    render(<DataState status="stale" objectName="xe" staleAt={new Date(2026, 11, 9, 14, 0, 5)}>rows</DataState>);
    expect(screen.getByText('rows')).toBeInTheDocument();
    expect(screen.getByText(/14:00:05/)).toBeInTheDocument();
  });
});

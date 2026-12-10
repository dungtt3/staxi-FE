import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppRoot } from '../theme/AppRoot';
import { MapView } from './MapView';

describe('MapView without an API key (R6)', () => {
  it('shows the failed state with a list fallback instead of crashing', async () => {
    const showList = vi.fn();
    render(
      <AppRoot>
        <MapView vehicles={[{ id: '1', plate: '29H-123.45', lat: 21, lng: 105.8, status: 'running' }]} onShowList={showList} />
      </AppRoot>,
    );
    expect(screen.getByText('Không tải được Google Maps')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Xem dạng danh sách/ }));
    expect(showList).toHaveBeenCalledOnce();
  });
});

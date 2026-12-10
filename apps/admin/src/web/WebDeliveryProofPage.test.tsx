import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { podKey } from './photos';
import { renderWeb } from './renderWeb';

vi.mock('../services/common', async (importOriginal) => ({ ...(await importOriginal<typeof import('../services/common')>()), wait: () => Promise.resolve() }));

const { getDeliveryTask, resetShipments } = await import('../services/shipments');

const KEY = podKey('s12');
let online = true;
const createObjectURL = vi.fn(() => `blob:mock/${Math.random().toString(36).slice(2)}`);
const revokeObjectURL = vi.fn();

beforeEach(() => {
  resetShipments();
  localStorage.clear();
  online = true;
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectURL });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectURL });
  // jsdom has no canvas: photos keep their original data URL.
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
});
afterEach(() => {
  delete window.StaxiBridge;
});

const photo = (name = 'giao.jpg') => new File(['img'], name, { type: 'image/jpeg' });
const receiver = () => screen.getByLabelText('Người nhận') as HTMLInputElement;
const submitButton = () => screen.getByRole('button', { name: /Xác nhận giao hàng|Chờ có mạng/ });
const addFiles = (...files: File[]) => fireEvent.change(screen.getByTestId('pod-file'), { target: { files } });
const setOnline = (value: boolean) =>
  act(() => {
    online = value;
    window.dispatchEvent(new Event(value ? 'online' : 'offline'));
  });

async function open(path = '/w/delivery/s12') {
  renderWeb(path);
  await screen.findByText('SHP-2026-000318');
}

describe('WebDeliveryProofPage', () => {
  it('R5: receiver and at least one photo are required; submit disabled until valid', async () => {
    await open();
    expect(submitButton()).toBeDisabled();
    fireEvent.change(receiver(), { target: { value: 'Chị Lan' } });
    fireEvent.change(receiver(), { target: { value: '' } });
    expect(await screen.findByText('Nhập tên người nhận')).toBeInTheDocument();
    expect(screen.getByText('Chụp ít nhất 1 ảnh giao hàng')).toBeInTheDocument();
    fireEvent.change(receiver(), { target: { value: 'Chị Lan' } });
    expect(submitButton()).toBeDisabled();
    addFiles(photo());
    expect(await screen.findByAltText('Ảnh giao hàng 1')).toBeInTheDocument();
    await waitFor(() => expect(submitButton()).toBeEnabled());
  });

  it('R5: at most 3 photos, previewed; removing one revokes its object URL', async () => {
    await open();
    addFiles(photo('1.jpg'), photo('2.jpg'), photo('3.jpg'), photo('4.jpg'));
    expect(await screen.findByAltText('Ảnh giao hàng 3')).toBeInTheDocument();
    expect(screen.queryByAltText('Ảnh giao hàng 4')).toBeNull();
    expect(screen.queryByRole('button', { name: /Chụp ảnh/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xoá ảnh 1' }));
    await waitFor(() => expect(screen.queryByAltText('Ảnh giao hàng 3')).toBeNull());
    expect(revokeObjectURL).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Chụp ảnh/ })).toBeInTheDocument();
  });

  it('online submit marks the shipment delivered and closes the WebView in the app', async () => {
    const close = vi.fn();
    window.StaxiBridge = { close };
    await open('/w/delivery/s12?app=driver');
    expect(screen.queryByTestId('webshell-topbar')).toBeNull();
    fireEvent.change(receiver(), { target: { value: 'Chị Lan' } });
    addFiles(photo());
    await waitFor(() => expect(submitButton()).toBeEnabled());
    fireEvent.click(submitButton());
    expect(await screen.findByText('Đã xác nhận giao hàng')).toBeInTheDocument();
    expect(close).toHaveBeenCalled();
    expect((await getDeliveryTask('s12'))!.status).toBe('delivered');
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('R6: offline keeps the data in localStorage, queues the submit and sends it on "online"', async () => {
    online = false;
    await open();
    expect(screen.getByText(/Không có kết nối mạng/)).toBeInTheDocument();
    fireEvent.change(receiver(), { target: { value: 'Chị Lan' } });
    addFiles(photo());
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      expect(saved).toMatchObject({ receiverName: 'Chị Lan', queued: false });
      expect(saved.photos).toHaveLength(1);
      expect(saved.photos[0]).toMatch(/^data:image\/jpeg/);
    });
    await waitFor(() => expect(submitButton()).toBeEnabled());
    fireEvent.click(submitButton());
    expect(await screen.findByText('Đã lưu trên máy. Xác nhận sẽ tự gửi khi có mạng.')).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)!).queued).toBe(true));
    expect((await getDeliveryTask('s12'))!.status).toBe('inTransit');

    setOnline(true);
    expect(await screen.findByText('Đã xác nhận giao hàng')).toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect((await getDeliveryTask('s12'))!.status).toBe('delivered');
  });

  it('R6: going offline mid-form saves what was typed; a reload restores it', async () => {
    await open();
    fireEvent.change(receiver(), { target: { value: 'Anh Tú' } });
    expect(localStorage.getItem(KEY)).toBeNull(); // online: nothing stored
    setOnline(false);
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY) ?? '{}').receiverName).toBe('Anh Tú'));
    cleanup();
    await open();
    await waitFor(() => expect(receiver().value).toBe('Anh Tú'));
    expect(screen.getByText(/Không có kết nối mạng/)).toBeInTheDocument();
  });

  it('R6: a queued draft is restored and sent when the page opens online', async () => {
    localStorage.setItem(KEY, JSON.stringify({ receiverName: 'Anh Tú', note: 'Để ở bảo vệ', photos: ['data:image/jpeg;base64,aW1n'], queued: true }));
    await open();
    expect(await screen.findByText('Đã xác nhận giao hàng')).toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('R6: a failed submit shows a message and keeps the data', async () => {
    online = false;
    await open();
    fireEvent.change(receiver(), { target: { value: 'loi' } });
    addFiles(photo());
    await waitFor(() => expect(submitButton()).toBeEnabled());
    fireEvent.click(submitButton());
    await screen.findByText('Đã lưu trên máy. Xác nhận sẽ tự gửi khi có mạng.');
    setOnline(true);
    expect(await screen.findByText('Service unavailable')).toBeInTheDocument();
    expect(receiver().value).toBe('loi');
    expect(screen.getByAltText('Ảnh giao hàng 1')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({ receiverName: 'loi', queued: false });
    expect(submitButton()).toBeEnabled();
  });

  it('a delivered shipment shows a Result without the form and drops its stored draft', async () => {
    localStorage.setItem(podKey('s1'), JSON.stringify({ receiverName: 'Anh Tú', photos: ['data:image/jpeg;base64,aW1n'], queued: true }));
    renderWeb('/w/delivery/s1');
    await waitFor(() => expect(document.querySelector('.ant-result')).not.toBeNull());
    expect(screen.queryByLabelText('Người nhận')).toBeNull();
    await waitFor(() => expect(localStorage.getItem(podKey('s1'))).toBeNull());
  });

  it('R6: reopening offline restores the draft without ever overwriting it with an empty one', async () => {
    const stored = { receiverName: 'Anh Tú', note: 'Để ở bảo vệ', photos: ['data:image/jpeg;base64,aW1n'], queued: true };
    localStorage.setItem(KEY, JSON.stringify(stored));
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    online = false;
    await open();
    await waitFor(() => expect(receiver().value).toBe('Anh Tú'));
    expect(screen.getByAltText('Ảnh giao hàng 1')).toBeInTheDocument();
    expect(await screen.findByText('Đã lưu trên máy. Xác nhận sẽ tự gửi khi có mạng.')).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(stored));
    for (const [key, value] of setItem.mock.calls.filter(([k]) => k === KEY)) {
      const draft = JSON.parse(value);
      expect(draft.photos, key).toHaveLength(1);
      expect(draft.queued).toBe(true);
    }
    setItem.mockRestore();
  });

  it('R6: "Huỷ gửi" leaves the queued state so the driver can edit; the draft stays, not queued', async () => {
    online = false;
    await open();
    fireEvent.change(receiver(), { target: { value: 'Chị Lan' } });
    addFiles(photo());
    await waitFor(() => expect(submitButton()).toBeEnabled());
    fireEvent.click(submitButton());
    await screen.findByText('Đã lưu trên máy. Xác nhận sẽ tự gửi khi có mạng.');
    expect(receiver()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ gửi' }));
    await waitFor(() => expect(receiver()).toBeEnabled());
    expect(screen.queryByText('Đã lưu trên máy. Xác nhận sẽ tự gửi khi có mạng.')).toBeNull();
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({ receiverName: 'Chị Lan', queued: false }));
    expect(JSON.parse(localStorage.getItem(KEY)!).photos).toHaveLength(1);
    setOnline(true);
    expect((await getDeliveryTask('s12'))!.status).toBe('inTransit'); // not sent automatically any more
  });
});

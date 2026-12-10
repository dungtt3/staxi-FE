/**
 * Photos for proof of delivery: previews use object URLs (revoked by the page); photos are turned into
 * data URLs, downscaled to ≤ 1280 px, only to submit them or to keep them in `localStorage` while offline.
 */
export interface PodPhoto {
  id: string;
  /** Preview source: an object URL (`file`) or a data URL (restored or from the app bridge). */
  url: string;
  file?: Blob;
}

export const MAX_PHOTO_SIDE = 1280;

let counter = 0;
const nextId = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

export function photoFromFile(file: Blob): PodPhoto {
  return { id: nextId(), url: URL.createObjectURL(file), file };
}

export function photoFromDataUrl(dataUrl: string): PodPhoto {
  return { id: nextId(), url: dataUrl };
}

/** Revokes the object URL of a file photo (data URLs need nothing). */
export function releasePhoto(photo: PodPhoto): void {
  if (photo.file && photo.url.startsWith('blob:')) URL.revokeObjectURL(photo.url);
}

export function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Không đọc được ảnh'));
    reader.readAsDataURL(file);
  });
}

/** Downscales an image data URL so its longer side is ≤ `max`; returns the original when the browser cannot. */
export function downscale(dataUrl: string, max = MAX_PHOTO_SIDE): Promise<string> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(dataUrl), 3000);
    img.onload = () => {
      clearTimeout(timer);
      const scale = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      if (scale === 1) return resolve(dataUrl);
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      try {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(dataUrl);
    };
    img.src = dataUrl;
  });
}

/** The photo as a (downscaled) data URL, cached per photo id. */
export async function photoDataUrl(photo: PodPhoto, cache: Map<string, string>): Promise<string> {
  const hit = cache.get(photo.id);
  if (hit) return hit;
  const value = await downscale(photo.file ? await readAsDataUrl(photo.file) : photo.url);
  cache.set(photo.id, value);
  return value;
}

// ——— Offline draft (per shipment) ———

export interface PodDraft {
  receiverName: string;
  note?: string;
  photos: string[];
  /** Submit was pressed while offline: send as soon as the device is back online. */
  queued: boolean;
}

export const podKey = (shipmentId: string) => `staxi:pod:${shipmentId}`;

export function loadDraft(shipmentId: string): PodDraft | undefined {
  try {
    const raw = localStorage.getItem(podKey(shipmentId));
    if (!raw) return undefined;
    const d = JSON.parse(raw) as Partial<PodDraft>;
    return { receiverName: String(d.receiverName ?? ''), note: d.note ? String(d.note) : undefined, photos: Array.isArray(d.photos) ? d.photos.filter((p) => typeof p === 'string').slice(0, 3) : [], queued: !!d.queued };
  } catch {
    return undefined;
  }
}

/** `false` when storage is unavailable or full. */
export function saveDraft(shipmentId: string, draft: PodDraft): boolean {
  try {
    localStorage.setItem(podKey(shipmentId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(shipmentId: string): void {
  try {
    localStorage.removeItem(podKey(shipmentId));
  } catch {
    // ignore
  }
}

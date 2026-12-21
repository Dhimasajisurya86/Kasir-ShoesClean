export const MAX_SHOE_PHOTOS = 8;

function encodeCanvasCompact(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): string | null {
  const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
  const targetW = Math.max(1, Math.round(img.width * ratio));
  const targetH = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Prefer WebP when supported by the browser for ~30-40% smaller uploads; otherwise JPEG
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Resize and adaptively compress a shoe photo in the browser (WebP/JPEG, ~25-95 KB)
 * so multi-photo uploads stay crisp and gentle on server/database bandwidth.
 */
export async function compressShoePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Gagal membaca file gambar.'));
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Gambar tidak valid atau rusak.'));
    image.src = dataUrl;
  });

  let encoded = encodeCanvasCompact(img, 720, 0.62);
  if (!encoded) return dataUrl;

  if (encoded.length > 130_000) {
    encoded = encodeCanvasCompact(img, 720, 0.45) || encoded;
  }
  if (encoded.length > 180_000) {
    encoded = encodeCanvasCompact(img, 560, 0.42) || encoded;
  }
  return encoded;
}

/**
 * Sequentially compress multiple selected image files while enforcing per-item photo caps.
 */
export async function compressShoePhotos(
  files: FileList | File[],
  existingCount = 0,
  maxCount = MAX_SHOE_PHOTOS
): Promise<{ photos: string[]; truncated: number }> {
  const allFiles = Array.from(files);
  const remainingSlots = Math.max(0, maxCount - existingCount);
  const allowedFiles = allFiles.slice(0, remainingSlots);
  const truncated = Math.max(0, allFiles.length - allowedFiles.length);

  const photos: string[] = [];
  for (const file of allowedFiles) {
    photos.push(await compressShoePhoto(file));
  }
  return { photos, truncated };
}

/**
 * Parse stored `OrderItem.shoePhoto` (supports "", single data URL, or JSON array of data URLs).
 */
export function parseShoePhotos(raw?: string | null): string[] {
  const val = String(raw || '').trim();
  if (!val) return [];
  if (val.startsWith('[')) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v || '').trim()).filter((v) => v.startsWith('data:image/'));
      }
    } catch {
      return [];
    }
  }
  return val.startsWith('data:image/') ? [val] : [];
}

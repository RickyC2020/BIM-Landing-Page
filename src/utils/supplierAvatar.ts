export const SUPPLIER_COLOR_PALETTE = [
  '#1D4ED8', // Royal Blue
  '#0F766E', // Deep Teal
  '#B45309', // Warm Amber
  '#7C3AED', // Vivid Violet
  '#BE123C', // Crimson Rose
  '#0369A1', // Ocean Blue
  '#15803D', // Forest Green
  '#C2410C', // Burnt Orange
  '#4338CA', // Indigo
  '#9333EA', // Purple
  '#047857', // Emerald
  '#334155', // Slate
] as const;

export function getSupplierColorCode(name: string, storedColor?: string): string {
  const trimmed = String(storedColor || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed;
  }
  const normalized = String(name || '').trim().toLowerCase();
  if (!normalized) {
    return SUPPLIER_COLOR_PALETTE[0];
  }
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = (hash >>> 0) % SUPPLIER_COLOR_PALETTE.length;
  return SUPPLIER_COLOR_PALETTE[idx];
}

export function getSupplierInitials(name: string): string {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'S';

  const words = cleaned
    .split(/[\s\-_/&.,()]+/)
    .map((w) => w.trim())
    .filter(Boolean);

  if (words.length >= 2) {
    const first = words[0].charAt(0).toUpperCase();
    const second = words[1].charAt(0).toUpperCase();
    return `${first}${second}`;
  }

  const single = words[0] || cleaned;
  if (/[\u4e00-\u9fff]/.test(single.charAt(0))) {
    return single.charAt(0);
  }
  return single.slice(0, 2).toUpperCase();
}

export async function resizeSupplierLogoFile(
  file: File,
  maxDim = 256,
): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load selected image.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || maxDim) * scale));
    const height = Math.max(1, Math.round((img.height || maxDim) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return file;
    }
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (result) => resolve(result),
        'image/webp',
        0.88,
      );
    });

    return blob || file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

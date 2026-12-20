import {
  maxImageBytes,
  maxImageDimension,
  maxImagePixels,
  maxPostLength,
} from '../../../../shared/inputPolicy.js';
export { maxImageBytes, maxPostLength };

export function avatarInitial(name) {
  const initial = Array.from(name?.trim() ?? '')[0]?.toLowerCase() || '?';
  return `${initial}.`;
}

const validMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function validateImageFile(file) {
  if (!file || file.size < 1) return 'Choose a valid image.';
  if (file.size > maxImageBytes) return 'Images may be at most 3 MB.';
  if (!validMimeTypes.has(file.type) && (file.type || !/\.(jpe?g|png|webp)$/i.test(file.name))) {
    return 'Choose a JPEG, PNG, or WebP image.';
  }
  return null;
}

// Decode before changing the user's draft; MIME and file size alone cannot
// guarantee the attachment is readable. The server still performs its own decode.
export async function inspectImageFile(file) {
  const issue = validateImageFile(file);
  if (issue) return { error: issue };
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    if (
      bitmap.width > maxImageDimension ||
      bitmap.height > maxImageDimension ||
      bitmap.width * bitmap.height > maxImagePixels
    ) {
      return { error: 'Choose an image no larger than 24 megapixels or 12,000 pixels per side.' };
    }
    return { width: bitmap.width, height: bitmap.height };
  } catch {
    return { error: 'This image could not be read. Choose a valid JPEG, PNG, or WebP.' };
  } finally {
    bitmap?.close();
  }
}

export function timeLabel(date) {
  const value = new Date(date);
  const seconds = Math.max(0, Math.floor((Date.now() - value.getTime()) / 1000));
  if (seconds < 60) return 'Just now';

  const units = [
    ['year', 365 * 24 * 3600],
    ['month', 30 * 24 * 3600],
    ['day', 24 * 3600],
    ['hour', 3600],
    ['minute', 60],
  ];
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'always', style: 'short' });

  for (const [unit, divisor] of units) {
    if (seconds >= divisor) return formatter.format(-Math.floor(seconds / divisor), unit);
  }
  return 'Just now';
}

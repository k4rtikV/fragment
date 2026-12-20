export const maxPostLength = 1000;
export const maxImageBytes = 3 * 1024 * 1024;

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

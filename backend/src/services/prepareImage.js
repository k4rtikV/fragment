import sharp from 'sharp';
import { maxImageDimension, maxImagePixels } from '../../../shared/inputPolicy.js';
import { ApiError } from '../utils/apiError.js';

let activeDecodes = 0;

export async function prepareImage(buffer, mime) {
  if (activeDecodes >= 2) {
    throw new ApiError(503, 'MEDIA_BUSY', 'Image processing is busy. Please try again shortly.');
  }
  activeDecodes++;
  try {
    const input = sharp(buffer, {
      limitInputPixels: maxImagePixels,
      failOn: 'warning',
      autoOrient: true,
    });
    const metadata = await input.metadata();
    const expectedFormat = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' }[mime];
    if (metadata.format !== expectedFormat || !metadata.width || !metadata.height) {
      throw new ApiError(400, 'INVALID_IMAGE', 'The selected image is invalid.');
    }
    if (
      metadata.width > maxImageDimension ||
      metadata.height > maxImageDimension ||
      metadata.width * metadata.height > maxImagePixels
    ) {
      throw new ApiError(
        400,
        'IMAGE_DIMENSIONS',
        'Choose an image up to 24 megapixels and 12,000 pixels per side.',
      );
    }
    if (metadata.pages > 1) {
      throw new ApiError(400, 'ANIMATED_IMAGE', 'Choose a static JPEG, PNG, or WebP image.');
    }
    // Decode pixels, correct orientation, bound output dimensions and strip metadata.
    const { data, info } = await input
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { buffer: data, mime: 'image/webp', width: info.width, height: info.height };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      400,
      'INVALID_IMAGE',
      'This image could not be read or exceeds the image dimension limit.',
    );
  } finally {
    activeDecodes--;
  }
}

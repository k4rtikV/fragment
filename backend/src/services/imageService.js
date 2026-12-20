import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { createAdmission } from '../utils/admission.js';
import { ApiError } from '../utils/apiError.js';

export function createImageService(credentials, provider = cloudinary) {
  const configured = Boolean(credentials);
  const admitProvider = createAdmission(
    4,
    'MEDIA_BUSY',
    'Image processing is busy. Please try again shortly.',
  );
  if (configured) {
    provider.config({
      cloud_name: credentials.cloudName,
      api_key: credentials.apiKey,
      api_secret: credentials.apiSecret,
      secure: true,
    });
  }

  async function removeImage(publicId) {
    if (!configured) return false;

    try {
      const result = await provider.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
        timeout: 10_000,
      });
      return result.result === 'ok' || result.result === 'not found';
    } catch {
      return false;
    }
  }

  async function storeImage(file) {
    if (!configured) {
      throw new ApiError(503, 'MEDIA_UNAVAILABLE', 'Image storage is not configured.');
    }

    const publicId = `fragment/posts/${randomUUID()}`;

    let phase = 'provider upload';
    try {
      const result = await new Promise((resolve, reject) => {
        const stream = provider.uploader.upload_stream(
          {
            resource_type: 'image',
            public_id: publicId,
            overwrite: false,
            unique_filename: false,
            timeout: 30_000,
            // The server has already decoded, resized and stripped metadata.
            format: 'webp',
          },
          (error, response) => (error ? reject(error) : resolve(response)),
        );
        stream.on('error', reject);
        stream.end(file.buffer);
      });

      phase = 'response validation';
      const url = new URL(result.secure_url);
      if (
        result.public_id !== publicId ||
        result.format !== 'webp' ||
        url.protocol !== 'https:' ||
        url.hostname !== 'res.cloudinary.com' ||
        url.username ||
        url.password ||
        url.port ||
        url.search ||
        url.hash ||
        !url.pathname.endsWith('/' + publicId + '.webp') ||
        !Number.isInteger(result.width) ||
        !Number.isInteger(result.height) ||
        result.width < 1 ||
        result.height < 1 ||
        result.width > 1600 ||
        result.height > 1600
      ) {
        throw new Error('Unexpected media response.');
      }

      return {
        publicId,
        url: url.href,
        width: result.width,
        height: result.height,
        format: result.format,
      };
    } catch (error) {
      // Only log known diagnostic categories and numeric HTTP status. The SDK's
      // raw message may include signatures, credentials or remote request details.
      const status = error?.http_code;
      const httpStatus =
        Number.isInteger(status) && status >= 100 && status <= 599 ? status : 'unknown';
      console.warn('Cloudinary upload failed:', phase, 'HTTP status:', httpStatus);
      if (!(await removeImage(publicId))) {
        console.warn('Media cleanup may be required for:', publicId);
      }
      throw new ApiError(
        502,
        'IMAGE_UPLOAD_FAILED',
        'Unable to upload the image. Please try again.',
      );
    }
  }

  return { uploadImage: (file) => admitProvider(() => storeImage(file)), removeImage };
}

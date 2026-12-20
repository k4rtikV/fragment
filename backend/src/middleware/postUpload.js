import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';
import { ApiError } from '../utils/apiError.js';

import { maxImageBytes } from '../../../shared/inputPolicy.js';
import { prepareImage } from '../services/prepareImage.js';
export { maxImageBytes };
// Protect the small free-tier process before Multer buffers a multipart body.
let activeUploads = 0;
export function admitUpload(request, response, next) {
  if (!request.is('multipart/form-data')) return next();
  if (activeUploads >= 4) {
    return next(
      new ApiError(503, 'MEDIA_BUSY', 'Image processing is busy. Please try again shortly.'),
    );
  }
  activeUploads++;
  let released = false;
  function release() {
    if (released) return;
    released = true;
    activeUploads--;
  }
  response.once('finish', release);
  response.once('close', release);
  next();
}

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxImageBytes + 1, files: 1, fields: 3, parts: 5, fieldSize: 8192 },
});

export function parsePostUpload(request, response, next) {
  if (request.is('multipart/form-data')) {
    return upload.single('image')(request, response, (error) => {
      if (!error || error instanceof multer.MulterError) return next(error);
      return next(new ApiError(400, 'INVALID_UPLOAD', 'Invalid or incomplete image attachment.'));
    });
  }

  if (!request.is('application/json')) {
    return next(
      new ApiError(415, 'UNSUPPORTED_CONTENT_TYPE', 'Send JSON or a form with an image.'),
    );
  }

  next();
}

export async function validateImage(request, _response, next) {
  const file = request.file;
  if (!file) return next();
  if (file.size > maxImageBytes)
    return next(new ApiError(413, 'IMAGE_TOO_LARGE', 'Images may be at most 3 MB.'));

  let type;
  try {
    type = await fileTypeFromBuffer(file.buffer);
  } catch {
    return next(new ApiError(400, 'INVALID_IMAGE', 'The selected image is invalid.'));
  }

  if (!type || !imageTypes.has(type.mime)) {
    return next(new ApiError(400, 'INVALID_IMAGE', 'Choose a JPEG, PNG, or WebP image.'));
  }

  if (file.mimetype !== type.mime && file.mimetype !== 'application/octet-stream') {
    return next(
      new ApiError(400, 'INVALID_IMAGE', 'The image file type does not match its content.'),
    );
  }

  try {
    request.validatedImage = await prepareImage(file.buffer, type.mime);
    next();
  } catch (error) {
    next(error);
  }
}

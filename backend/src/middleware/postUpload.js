import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';
import { ApiError } from '../utils/apiError.js';

export const maxImageBytes = 3 * 1024 * 1024;
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxImageBytes, files: 1, fields: 3, parts: 5, fieldSize: 8192 },
});

export function parsePostUpload(request, response, next) {
  if (request.is('multipart/form-data')) {
    return upload.single('image')(request, response, next);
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

  request.validatedImage = { buffer: file.buffer, mime: type.mime };
  next();
}

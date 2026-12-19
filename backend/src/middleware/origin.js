import { ApiError } from '../utils/apiError.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function verifyOrigin(frontendOrigin) {
  return (request, _response, next) => {
    if (safeMethods.has(request.method)) return next();

    if (request.get('Origin') !== frontendOrigin) {
      return next(new ApiError(403, 'INVALID_ORIGIN', 'This request is not allowed.'));
    }

    next();
  };
}

import { ApiError } from '../utils/apiError.js';

export function validateBody(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      const fields = {};
      for (const issue of result.error.issues) {
        const field = issue.path.join('.');
        if (field && !fields[field]) fields[field] = issue.message;
      }
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Check the information provided.', fields));
    }

    request.validatedBody = result.data;
    next();
  };
}

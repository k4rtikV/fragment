import { ApiError } from './apiError.js';

// Bound active expensive jobs rather than building an unbounded promise queue.
export function createAdmission(limit, code, message) {
  let active = 0;
  return async function admit(work) {
    if (active >= limit) throw new ApiError(503, code, message);
    active++;
    try {
      return await work();
    } finally {
      active--;
    }
  };
}

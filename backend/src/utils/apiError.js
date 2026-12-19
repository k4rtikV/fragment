export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function errorBody(code, message, fields) {
  return { error: { code, message, ...(fields && Object.keys(fields).length ? { fields } : {}) } };
}

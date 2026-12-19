import { api } from '../../lib/api.js';

export const authKey = ['auth', 'me'];

export async function getCurrentUser({ signal }) {
  try {
    const response = await api.get('/auth/me', { signal });
    return response.data.user;
  } catch (error) {
    if (error.response?.status === 401) return null;
    throw error;
  }
}

export async function createAccount(values) {
  const response = await api.post('/auth/signup', values);
  return response.data;
}

export async function signIn(values) {
  const response = await api.post('/auth/login', values);
  return response.data.user;
}

export async function signOut() {
  await api.post('/auth/logout');
}

export function readAuthError(error) {
  return {
    message: error.response?.data?.error?.message ?? 'Unable to reach Fragment. Please try again.',
    fields: error.response?.data?.error?.fields ?? {},
  };
}

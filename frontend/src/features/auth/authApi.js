import { api, viewerRequest } from '../../lib/api.js';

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

export async function signOut(viewerId) {
  await api.post('/auth/logout', undefined, viewerRequest(viewerId));
}

export function readAuthError(error) {
  return {
    message:
      error.response?.data?.error?.message ??
      (!error.isAxiosError ? error.message : 'Unable to reach Fragment. Please try again.'),
    fields: error.response?.data?.error?.fields ?? {},
  };
}

export const authTransitionKey = ['auth-transition'];
export const authChangeEvent = 'fragment-auth-change';

export function announceAuthChange() {
  try {
    localStorage.setItem(authChangeEvent, crypto.randomUUID());
  } catch {
    // Storage may be disabled; focus revalidation and the server viewer check remain.
  }
}

// Serialize cookie-changing operations across cooperating tabs if Web Locks is available.
export function withAuthLock(work) {
  if (!navigator.locks) return work();
  return navigator.locks.request('fragment-auth-transition', { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('Another tab is changing your session. Please try again.');
    return work();
  });
}

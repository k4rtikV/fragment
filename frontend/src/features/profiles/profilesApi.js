import { api } from '../../lib/api.js';

export const profileKeys = {
  all: ['profiles'],
  detail: (username) => ['profiles', username],
};

export async function fetchProfile(username, signal) {
  const response = await api.get(`/users/${encodeURIComponent(username)}`, { signal });
  return response.data.profile;
}

export async function fetchProfilePosts(username, { pageParam, signal }) {
  const response = await api.get(`/users/${encodeURIComponent(username)}/posts`, {
    params: { limit: 10, ...(pageParam && { cursor: pageParam }) },
    signal,
  });
  return response.data;
}

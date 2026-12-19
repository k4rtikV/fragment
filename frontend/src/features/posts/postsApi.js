import { api } from '../../lib/api.js';

export const postKeys = {
  feed: ['posts', 'feed'],
  detail: (id) => ['posts', 'detail', id],
};

export async function fetchFeed({ pageParam, signal }) {
  const response = await api.get('/posts', {
    params: { limit: 10, ...(pageParam && { cursor: pageParam }) },
    signal,
  });
  return response.data;
}

export async function fetchPost(id, signal) {
  const response = await api.get(`/posts/${id}`, { signal });
  return response.data.post;
}

function formData(text, image) {
  const body = new FormData();
  body.append('text', text);
  if (image) body.append('image', image);
  return body;
}

export async function createPost({ text, image }) {
  const response = await api.post('/posts', formData(text, image));
  return response.data.post;
}

export async function updatePost({ id, text, image, imageAction, version }) {
  const body = formData(text, image);
  body.append('imageAction', imageAction);
  body.append('version', String(version));
  const response = await api.patch(`/posts/${id}`, body);
  return response.data.post;
}

export async function deletePost(id) {
  await api.delete(`/posts/${id}`);
}

export function postError(error) {
  return (
    error.response?.data?.error?.message ?? 'Unable to complete your request. Please try again.'
  );
}

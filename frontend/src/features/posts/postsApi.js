import { api } from '../../lib/api.js';

export const postKeys = {
  feed: ['posts', 'feed'],
  feedFor: (viewerId, sort = 'latest') => ['posts', 'feed', 'timeline', viewerId ?? 'guest', sort],
  profileFor: (username, viewerId) => ['posts', 'feed', 'profile', username, viewerId ?? 'guest'],
  bookmarksFor: (viewerId) => ['posts', 'feed', 'bookmarks', viewerId],
  likes: (id) => ['posts', 'likes', id],
  detail: (id) => ['posts', 'detail', id],
  detailFor: (id, viewerId) => ['posts', 'detail', id, viewerId ?? 'guest'],
};

export function isViewerPostQuery({ queryKey: key }, viewerId) {
  if (!viewerId || key[0] !== 'posts') return false;
  if (key[1] === 'detail') return key[3] === viewerId;
  if (key[1] !== 'feed') return false;
  return key[2] === 'profile' ? key[4] === viewerId : key[3] === viewerId;
}

export async function fetchFeed({ pageParam, signal }, sort = 'latest') {
  const response = await api.get('/posts', {
    params: { limit: 10, sort, ...(pageParam && { cursor: pageParam }) },
    signal,
  });
  return response.data;
}

export async function fetchBookmarks({ pageParam, signal }) {
  const response = await api.get('/users/me/bookmarks', {
    params: { limit: 10, ...(pageParam && { cursor: pageParam }) },
    signal,
  });
  return response.data;
}

export async function setPostBookmark({ id, bookmarked }) {
  const url = `/posts/${id}/bookmark`;
  const response = bookmarked ? await api.put(url) : await api.delete(url);
  return response.data;
}

export async function fetchPostLikes(id, { pageParam, signal }) {
  const response = await api.get(`/posts/${id}/likes`, {
    params: { limit: 20, ...(pageParam && { cursor: pageParam }) },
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

export async function setPostLike({ id, liked }) {
  const url = `/posts/${id}/like`;
  const response = liked ? await api.put(url) : await api.delete(url);
  return response.data;
}

// Stale inactive identity caches too, but never merge one viewer's liked state into another.
export async function refreshPostQueries(queryClient, id) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: postKeys.feed }),
    queryClient.invalidateQueries({ queryKey: postKeys.detail(id) }),
  ]);
}

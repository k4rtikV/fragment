import { api, viewerRequest } from '../../lib/api.js';
import { refreshPostQueries } from '../posts/postsApi.js';

export const commentKeys = { list: (id) => ['comments', id] };

export async function fetchComments(id, { pageParam, signal }) {
  const response = await api.get(`/posts/${id}/comments`, {
    params: { limit: 20, ...(pageParam && { cursor: pageParam }) },
    signal,
  });
  return response.data;
}

export async function createComment({ id, text, viewerId }) {
  const response = await api.post(`/posts/${id}/comments`, { text }, viewerRequest(viewerId));
  return response.data.comment;
}

export async function deleteComment({ id, commentId, viewerId }) {
  await api.delete(`/posts/${id}/comments/${commentId}`, viewerRequest(viewerId));
}

export async function refreshComments(queryClient, id) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: commentKeys.list(id) }),
    refreshPostQueries(queryClient, id),
  ]);
}

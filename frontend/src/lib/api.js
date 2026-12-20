import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  timeout: 65_000,
  withCredentials: true,
});

export const viewerRequest = (viewerId) => ({
  headers: { 'X-Fragment-Viewer': viewerId ?? 'guest' },
});

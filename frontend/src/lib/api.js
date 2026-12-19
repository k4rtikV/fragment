import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  timeout: 65_000,
  withCredentials: true,
});

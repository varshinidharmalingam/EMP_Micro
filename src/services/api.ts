import axios from 'axios';

// Token is held strictly in JS memory (never localStorage/sessionStorage).
// Session persistence across reloads is handled by the HttpOnly session cookie.
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && !error.config?.url?.includes('/auth/login') && !error.config?.url?.includes('/auth/me')) {
      inMemoryToken = null;
      window.dispatchEvent(new CustomEvent('ems:unauthorized'));
    }
    return Promise.reject(error);
  }
);

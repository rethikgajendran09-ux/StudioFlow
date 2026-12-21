import { apiClient } from './client';

export async function loginRequest(credentials) {
  const { data } = await apiClient.post('/auth/login', credentials);
  return data.data;
}

export async function logoutRequest() {
  const { data } = await apiClient.post('/auth/logout');
  return data.data;
}

export async function getMeRequest() {
  const { data } = await apiClient.get('/auth/me');
  return data.data;
}


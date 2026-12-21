import { apiClient } from './client';

export async function listInstruments(params = {}) {
  const { data } = await apiClient.get('/instruments', { params });
  return data.data.instruments;
}

export async function createInstrument(payload) {
  const { data } = await apiClient.post('/instruments', payload);
  return data.data.instrument;
}

export async function updateInstrument(id, payload) {
  const { data } = await apiClient.patch(`/instruments/${id}`, payload);
  return data.data.instrument;
}

export async function toggleInstrumentStatus(id, isActive) {
  const { data } = await apiClient.patch(`/instruments/${id}/status`, { isActive });
  return data.data.instrument;
}

export async function deleteInstrument(id) {
  const { data } = await apiClient.delete(`/instruments/${id}`);
  return data.data;
}


import { apiClient } from './client';

export async function listBatches(params = {}) {
  const { data } = await apiClient.get('/batches', { params });
  return data.data.batches;
}

export async function createBatch(payload) {
  const { data } = await apiClient.post('/batches', payload);
  return data.data.batch;
}

export async function updateBatch(id, payload) {
  const { data } = await apiClient.patch(`/batches/${id}`, payload);
  return data.data.batch;
}

export async function cancelBatch(id, reason = '') {
  const { data } = await apiClient.patch(`/batches/${id}/cancel`, { reason });
  return data.data.batch;
}

// Teacher portal
export async function listMyTeacherBatches(params = {}) {
  const { data } = await apiClient.get('/portal/teacher/batches', { params });
  return data.data.batches;
}

export async function getMyTeacherAvailability() {
  const { data } = await apiClient.get('/portal/teacher/availability');
  return data.data.availability;
}

// Student portal
export async function listMyStudentBatches(params = {}) {
  const { data } = await apiClient.get('/portal/student/batches', { params });
  return data.data.batches;
}


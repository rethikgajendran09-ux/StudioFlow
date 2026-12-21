import { apiClient } from './client';

export async function listTeachers(params = {}) {
  const { data } = await apiClient.get('/teachers', { params });
  return data.data.teachers;
}

export async function createTeacher(payload) {
  const { data } = await apiClient.post('/teachers', payload);
  return data.data.teacher;
}

export async function updateTeacher(id, payload) {
  const { data } = await apiClient.patch(`/teachers/${id}`, payload);
  return data.data.teacher;
}

export async function toggleTeacherStatus(id, isActive) {
  const { data } = await apiClient.patch(`/teachers/${id}/status`, { isActive });
  return data.data.teacher;
}


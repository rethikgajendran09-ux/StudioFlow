import { apiClient } from './client';

export async function listStudents(params = {}) {
  const { data } = await apiClient.get('/students', { params });
  return data.data.students;
}

export async function createStudent(payload) {
  const { data } = await apiClient.post('/students', payload);
  return data.data.student;
}

export async function updateStudent(id, payload) {
  const { data } = await apiClient.patch(`/students/${id}`, payload);
  return data.data.student;
}

export async function toggleStudentStatus(id, isActive) {
  const { data } = await apiClient.patch(`/students/${id}/status`, { isActive });
  return data.data.student;
}


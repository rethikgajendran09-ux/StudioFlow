import { apiClient } from './client';

export async function getHealthStatus() {
  const { data } = await apiClient.get('/health');
  return data.data;
}

export async function getAdminOverview() {
  const { data } = await apiClient.get('/overview/admin');
  return data.data;
}

export async function getTeacherOverview() {
  const { data } = await apiClient.get('/overview/teacher');
  return data.data;
}

export async function getStudentOverview() {
  const { data } = await apiClient.get('/overview/student');
  return data.data;
}


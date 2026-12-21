import { apiClient } from './client';

export async function getStudentAvailabilityAdmin(studentProfileId) {
  const { data } = await apiClient.get(`/student-availability/${studentProfileId}`);
  return data.data.availability;
}

export async function saveStudentAvailabilityAdmin(studentProfileId, payload) {
  const { data } = await apiClient.put(`/student-availability/${studentProfileId}`, payload);
  return data.data.availability;
}

export async function getMyStudentAvailability() {
  const { data } = await apiClient.get('/portal/student/availability');
  return data.data.availability;
}

export async function saveMyStudentAvailability(payload) {
  const { data } = await apiClient.put('/portal/student/availability', payload);
  return data.data.availability;
}


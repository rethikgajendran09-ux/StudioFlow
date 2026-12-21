import { apiClient } from './client';

// Teacher portal
export async function getTeacherBatchAttendance(batchId) {
  const { data } = await apiClient.get(`/portal/teacher/attendance/batch/${batchId}`);
  return data.data;
}

export async function saveTeacherBatchAttendance(batchId, records) {
  const { data } = await apiClient.put(`/portal/teacher/attendance/batch/${batchId}`, { records });
  return data.data;
}

export async function listTeacherAttendanceHistory(params = {}) {
  const { data } = await apiClient.get('/portal/teacher/attendance/history', { params });
  return data.data.records;
}

// Admin portal
export async function listAdminAttendance(params = {}) {
  const { data } = await apiClient.get('/attendance', { params });
  return data.data.records;
}

export async function getAdminAttendanceSummary(params = {}) {
  const { data } = await apiClient.get('/attendance/summary', { params });
  return data.data;
}

export async function getAdminStudentAttendance(studentId, params = {}) {
  const { data } = await apiClient.get(`/attendance/student/${studentId}`, { params });
  return data.data;
}

export async function correctAdminAttendance(attendanceId, payload) {
  const { data } = await apiClient.patch(`/attendance/${attendanceId}`, payload);
  return data.data.record;
}

// Student portal
export async function listMyStudentAttendance(params = {}) {
  const { data } = await apiClient.get('/portal/student/attendance', { params });
  return data.data.records;
}

export async function getMyStudentAttendanceSummary(params = {}) {
  const { data } = await apiClient.get('/portal/student/attendance/summary', { params });
  return data.data;
}


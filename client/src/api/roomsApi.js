import { apiClient } from './client';

export async function listRooms(params = {}) {
  const { data } = await apiClient.get('/rooms', { params });
  return data.data.rooms;
}

export async function createRoom(payload) {
  const { data } = await apiClient.post('/rooms', payload);
  return data.data.room;
}

export async function updateRoom(id, payload) {
  const { data } = await apiClient.patch(`/rooms/${id}`, payload);
  return data.data.room;
}

export async function toggleRoomStatus(id, isActive) {
  const { data } = await apiClient.patch(`/rooms/${id}/status`, { isActive });
  return data.data.room;
}


export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;

  if (error.response?.data?.error?.message) {
    return error.response.data.error.message;
  }

  if (error.code === 'ECONNABORTED') {
    return 'Request timed out. Please verify the API server is running.';
  }

  if (!error.response && error.message === 'Network Error') {
    return 'Unable to reach the StudioFlow backend server. Please make sure the server is running.';
  }

  return error.message || fallback;
}

export function getApiFieldErrors(error) {
  const details = error?.response?.data?.error?.details;
  if (!Array.isArray(details)) return {};

  const map = {};
  for (const item of details) {
    if (item?.path && item?.message && !map[item.path]) {
      map[item.path] = item.message;
    }
  }
  return map;
}


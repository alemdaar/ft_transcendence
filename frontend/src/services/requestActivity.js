import { normalizeSession } from '../utils/sessionProfiles.js';
import { apiErrorMessage } from '../utils/apiError.js';
import { studyFetch } from './studyFetch';
import { validateRequestText } from '../utils/requestText.js';

async function request(path, { method = 'GET', body, signal } = {}) {
  const response = await studyFetch(path, {
    method, signal,
    headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(apiErrorMessage(data, 'Could not complete this request.'));
    error.status = response.status;
    if (response.status === 429) error.retryAfter = Number(response.headers.get("Retry-After"));
    throw error;
  }
  return data;
}

export async function getActivity(scope, signal) {
  const data = await request('/peer-request/myactivity/' + scope, { signal });
  if (Array.isArray(data?.succes)) {
    if (scope === 'mine') data.succes.sort((first, second) => second.id - first.id);
    return data.succes;
  }
  const empty = scope === 'mine' ? 'No requests Posted From You!' : 'No Post are Claimed From You!';
  if (data?.message === empty || data?.error === empty) return [];
  throw new Error('Unexpected activity response.');
}
export async function editRequest(id, body) {
  return request('/peer-request/myactivity/' + id, { method: 'PATCH', body: validateRequestText(body) });
}
export const deleteRequest = id => request('/peer-request/myactivity/' + id, { method: 'DELETE' });
export async function getSession(id, signal) {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) throw new Error('Invalid session ID.');
  const data = await request('/sessions/' + id, { signal });
  return normalizeSession(data);
}

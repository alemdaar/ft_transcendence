import { studyFetch } from './studyFetch';
import { apiErrorMessage } from '../utils/apiError.js';
import { cleanText } from '../utils/textInput.js';

async function request(id, action, { method = 'POST', body, signal } = {}) {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) throw new Error('Invalid session ID.');
  const response = await studyFetch(`/sessions/${id}/${action}`, {
    method, signal,
    headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.error) {
    const error = new Error(apiErrorMessage(data, 'Could not complete this session action.'));
    error.status = response.status;
    if (response.status === 429) error.retryAfter = Number(response.headers.get("Retry-After"));
    throw error;
  }
  if (!data && response.status !== 204) throw new Error('Unexpected session response.');
  return data;
}

export const acceptMeetup = id => request(id, 'accept');
export const markOnTheWay = id => request(id, 'on-the-way');
export const markArrived = id => request(id, 'arrived');
export const completeSession = id => request(id, 'completed');
export const leaveSession = id => request(id, 'leaveit');

export async function getSessionMessages(id, signal) {
  const data = await request(id, 'messages', { method: 'GET', signal });
  const messages = Array.isArray(data?.succes) ? data.succes : data?.succes?.messages;
  if (!Array.isArray(messages)) throw new Error('Unexpected messages response.');
  if (messages.some(message => !message || !Number.isSafeInteger(Number(message.id)) || typeof message.text !== 'string')) {
    throw new Error('Unexpected message data.');
  }
  return [...messages].sort((a, b) => (Date.parse(a.created_at) - Date.parse(b.created_at) || Number(a.id) - Number(b.id)));
}

export function sendSessionMessage(id, value) {
  const msg = cleanText(value);
  if (!msg || msg.length > 500) throw new Error('Write a message between 1 and 500 characters.');
  return request(id, 'messages', { body: { msg } });
}

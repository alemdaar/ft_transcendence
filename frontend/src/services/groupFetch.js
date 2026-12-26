import { authorizedFetch } from './authorizedFetch';
import { apiErrorMessage } from '../utils/apiError.js';

export function groupFetch(path, options) {
  return authorizedFetch('/api' + path, options);
}

export async function readGroupResponse(response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.error) {
    throw new Error(apiErrorMessage(data, 'Could not complete the group request.'));
  }
  if (!data) throw new Error('The server returned an unexpected group response.');
  return data;
}

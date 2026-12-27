import { authorizedFetch } from './authorizedFetch';

export function studyFetch(path, options = {}) {
  return authorizedFetch('/api/study' + path, options);
}

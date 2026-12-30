import { groupFetch, readGroupResponse } from './groupFetch';
import { normalizeGroupPeople } from '../utils/groupPeople.js';
import { groupReads } from './readCache.js';

function validId(value, label) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid ' + label + ' ID.');
  return id;
}

async function request(groupId, suffix, { method = 'GET', body, signal } = {}) {
  const id = validId(groupId, 'group');
  const response = await groupFetch(`/groups/${id}${suffix}`, {
    method, signal,
    headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return readGroupResponse(response);
}

export async function getGroupMembers(groupId, signal) {
  return normalizeGroupPeople(await request(groupId, '/members', { signal }), 'members');
}

// Cards, incoming requests and the detail screen all use the same directory.
let activeLookups = 0;
const waiting = [];

export function readGroupMembers(groupId, signal) {
  return groupReads.read(`group:${groupId}:members`, signal, async sharedSignal => {
    if (activeLookups >= 3) await new Promise(resolve => waiting.push(resolve));
    else activeLookups++;
    try {
      sharedSignal.throwIfAborted();
      return await getGroupMembers(groupId, sharedSignal);
    } finally {
      if (waiting.length) waiting.shift()();
      else activeLookups--;
    }
  });
}

export function readGroupRole(groupId, userId, signal) {
  const id = validId(userId, 'user');
  // B3 prevents an owner from leaving or being demoted. Only reuse a confirmed
  // owner beyond the directory TTL. Admin/member roles follow the directory.
  return groupReads.read(`group:${groupId}:role:${id}`, signal, async sharedSignal => {
    const { data } = await readGroupMembers(groupId, sharedSignal);
    return data.find(member => member.userID === id)?.role ?? null;
  }, role => role === 'OWNER' ? 300_000 : 0);
}

export async function getGroupJoinRequests(groupId, signal) {
  return normalizeGroupPeople(await request(groupId, '/join-request', { signal }), 'requests');
}

export function readGroupJoinRequests(groupId, signal, refresh = false) {
  const key = `group:${groupId}:join-requests`;
  if (refresh) groupReads.invalidate(key);
  return groupReads.read(key, signal, sharedSignal => getGroupJoinRequests(groupId, sharedSignal));
}

export function changeGroupMemberRole(groupId, memberId, role) {
  if (!['ADMIN', 'MEMBER'].includes(role)) throw new Error('Choose ADMIN or MEMBER.');
  const id = validId(memberId, 'membership');
  return request(groupId, `/members/${id}/role`, { method: 'PATCH', body: { role } });
}

export function removeGroupMember(groupId, memberId) {
  const id = validId(memberId, 'membership');
  return request(groupId, `/members/${id}`, { method: 'DELETE' });
}

export function approveGroupJoinRequest(groupId, requestId) {
  return request(groupId, `/join-request/${validId(requestId, 'join request')}/approve`, { method: 'PATCH' });
}

export function rejectGroupJoinRequest(groupId, requestId) {
  return request(groupId, `/join-request/${validId(requestId, 'join request')}/reject`, { method: 'PATCH' });
}

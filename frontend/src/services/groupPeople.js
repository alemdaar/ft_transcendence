import { groupFetch, readGroupResponse } from './groupFetch';
import { normalizeGroupPeople } from '../utils/groupPeople.js';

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

export async function getGroupMemberRole(groupId, userId, signal) {
  const { data: members } = await getGroupMembers(groupId, signal);
  const id = Number(userId);
  return members.find(member => member.userID === id)?.role ?? null;
}

export async function getGroupJoinRequests(groupId, signal) {
  return normalizeGroupPeople(await request(groupId, '/join-request', { signal }), 'requests');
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

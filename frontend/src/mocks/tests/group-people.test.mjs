import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { normalizeGroupPeople, isGroupOwner } from '../../utils/groupPeople.js';

const fetchSource = (await readFile(new URL('../../services/groupFetch.js', import.meta.url), 'utf8'))
  .replace(/import \{ authorizedFetch \} from [^;]+;/, 'const authorizedFetch = (...args) => globalThis.groupTestFetch(...args);')
  .replace('../utils/apiError.js', new URL('../../utils/apiError.js', import.meta.url).href);
const fetchModule = 'data:text/javascript,' + encodeURIComponent(fetchSource);
const source = (await readFile(new URL('../../services/groupPeople.js', import.meta.url), 'utf8'))
  .replace("'./groupFetch'", JSON.stringify(fetchModule))
  .replace('../utils/groupPeople.js', new URL('../../utils/groupPeople.js', import.meta.url).href);
const api = await import('data:text/javascript,' + encodeURIComponent(source));
const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const member = { id: 9, userID: 89, role: 'MEMBER', joinedAt: '2026-11-18T10:55:05.657Z', profile: { id: 89, username: 'user_89', avatarUrl: '/avatar.png' } };

test('members and join requests use GET without a body and support profile fallbacks', async () => {
  const controller = new AbortController();
  for (const [method, suffix, row] of [['getGroupMembers', 'members', member], ['getGroupJoinRequests', 'join-request', { id: 45, userID: 89, requestedAt: member.joinedAt, profile: member.profile }]]) {
    for (const profilesLoaded of [true, false]) {
      globalThis.groupTestFetch = async (path, options) => {
        assert.equal(path, '/api/groups/7/' + suffix);
        assert.equal(options.method, 'GET');
        assert.equal(options.body, undefined);
        assert.equal(options.signal, controller.signal);
        return reply({ ProfilesLoaded: profilesLoaded, data: [{ ...row, profile: profilesLoaded ? row.profile : undefined }] });
      };
      const result = await api[method](7, controller.signal);
      assert.equal(result.profilesLoaded, profilesLoaded);
      assert.equal(result.data[0].profile.name, profilesLoaded ? 'user_89' : 'Unknown user');
      assert.equal(result.data[0].id, row.id);
      assert.equal(result.data[0].userID, 89);
    }
  }
});

test('promotion and demotion use membership row ID and the exact PATCH body', async () => {
  for (const role of ['ADMIN', 'MEMBER']) {
    globalThis.groupTestFetch = async (path, options) => {
      assert.equal(path, '/api/groups/7/members/9/role');
      assert.equal(options.method, 'PATCH');
      assert.equal(options.headers['Content-Type'], 'application/json');
      assert.deepEqual(JSON.parse(options.body), { role });
      return reply({ message: 'User is now ' + role });
    };
    assert.equal((await api.changeGroupMemberRole(7, member.id, role)).message, 'User is now ' + role);
  }
  assert.throws(() => api.changeGroupMemberRole(7, 9, 'OWNER'), /ADMIN or MEMBER/);
  assert.throws(() => api.changeGroupMemberRole(7, 0, 'ADMIN'), /membership ID/);
});

test('approval and rejection use the join request ID, PATCH, and no request body', async () => {
  for (const [method, action] of [['approveGroupJoinRequest', 'approve'], ['rejectGroupJoinRequest', 'reject']]) {
    globalThis.groupTestFetch = async (path, options) => {
      assert.equal(path, '/api/groups/7/join-request/45/' + action);
      assert.equal(options.method, 'PATCH');
      assert.equal(options.body, undefined);
      assert.equal(options.headers['Content-Type'], undefined);
      return reply({ message: 'Join request ' + action + 'd.' }, 201);
    };
    await api[method](7, 45);
  }
});

test('API errors remain readable and invalid data does not grant ownership', async () => {
  for (const status of [400, 403, 404, 409, 500]) {
    globalThis.groupTestFetch = async () => reply({ error: 'Failure ' + status }, status);
    await assert.rejects(api.changeGroupMemberRole(7, 9, 'ADMIN'), new RegExp('Failure ' + status));
    await assert.rejects(api.getGroupJoinRequests(7), new RegExp('Failure ' + status));
  }
  globalThis.groupTestFetch = async () => new Response('<html>Wrong route</html>', { status: 200 });
  await assert.rejects(api.getGroupMembers(7), /unexpected group response/);
  await assert.rejects(api.getGroupMembers('wrong'), /Invalid group ID/);
  const fallback = normalizeGroupPeople({ ProfilesLoaded: true, data: [{ ...member, profile: { id: '89', username: 'Unknown user', avatarUrl: null } }] }, 'members');
  assert.equal(fallback.data[0].profile.name, 'Unknown user');
  assert.equal(fallback.data[0].profile.avatar, null);
  assert.throws(() => normalizeGroupPeople({ data: [{ ...member, role: 'INVALID' }] }, 'members'), /invalid member role/);
  const members = normalizeGroupPeople({ ProfilesLoaded: false, data: [{ ...member, id: 1, userID: 65, role: 'OWNER', profile: undefined }, member] }, 'members').data;
  assert.equal(isGroupOwner(members, '65'), true);
  for (const id of [89, 9, null, undefined, 'bad']) assert.equal(isGroupOwner(members, id), false);
});

test('member list shows owner-only controls, protects OWNER, and renders missing profiles', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: Members } = await vite.ssrLoadModule('/components/groups/GroupMembersSection.jsx');
    const members = normalizeGroupPeople({ ProfilesLoaded: false, data: [
      { ...member, id: 1, userID: 65, role: 'OWNER', profile: undefined },
      member,
      { ...member, id: 10, userID: 90, role: 'ADMIN', profile: undefined },
    ] }, 'members').data;
    const props = { groupId: 7, members, profilesLoaded: false, loading: false, error: '', onReload() {}, onRoleChanged() {} };
    const html = renderToStaticMarkup(createElement(Members, { ...props, isOwner: true }));
    assert.match(html, /Unknown user/);
    assert.match(html, /Make admin/);
    assert.match(html, /Make member/);
    assert.match(html, /Promote member 9/);
    assert.doesNotMatch(html, /Promote member 1"/);
    const readonly = renderToStaticMarkup(createElement(Members, { ...props, isOwner: false }));
    assert.doesNotMatch(readonly, /Make admin|Make member/);
    assert.match(readonly, /Memberships and roles are still shown/);
  } finally { await vite.close(); }
});

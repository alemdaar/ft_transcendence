import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { normalizeGroupPeople, isGroupOwner } from '../utils/groupPeople.js';

const fetchSource = (await readFile(new URL('../services/groupFetch.js', import.meta.url), 'utf8'))
  .replace(/import \{ authorizedFetch \} from [^;]+;/, 'const authorizedFetch = (...args) => globalThis.groupTestFetch(...args);')
  .replace('../utils/apiError.js', new URL('../utils/apiError.js', import.meta.url).href);
const fetchModule = 'data:text/javascript,' + encodeURIComponent(fetchSource);
const source = (await readFile(new URL('../services/groupPeople.js', import.meta.url), 'utf8'))
  .replace('./readCache.js', new URL('../services/readCache.js', import.meta.url).href)
  .replace("'./groupFetch'", JSON.stringify(fetchModule))
  .replace('../utils/groupPeople.js', new URL('../utils/groupPeople.js', import.meta.url).href);
const api = await import('data:text/javascript,' + encodeURIComponent(source));
const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const member = { id: 9, userID: 89, role: 'MEMBER', joinedAt: '2026-11-18T10:55:05.657Z', profile: { id: 89, username: 'user_89', avatarUrl: '/avatar.png' } };

test('creating a group validates visible content and team size before fetching', async () => {
  const groupSource = (await readFile(new URL('../services/groups.js', import.meta.url), 'utf8'))
    .replace('../utils/groupForm.js', new URL('../utils/groupForm.js', import.meta.url).href)
    .replace('../utils/search.js', new URL('../utils/search.js', import.meta.url).href)
    .replace('./readCache.js', new URL('../services/readCache.js', import.meta.url).href)
    .replace("'./groupFetch'", JSON.stringify(fetchModule));
  const { createGroup } = await import('data:text/javascript,' + encodeURIComponent(groupSource));
  const fields = { name: '  C practice  ', type: 'team', description: '  Review C together.\n', memberLimit: 3 };
  globalThis.groupTestFetch = async () => assert.fail('Invalid text must not be sent');
  for (const name of ['   \t  ', 'A   B', '\u200bمُ  \u200e', '👩‍💻  a']) {
    await assert.rejects(createGroup({ ...fields, name }), /group name.*3 characters/);
  }
  for (const description of ['   \n  \t  ', '\u200b\u200e', '\u2800']) {
    await assert.rejects(createGroup({ ...fields, description }), /description for the group/);
  }
  for (const memberLimit of [1, 2.5, 7, undefined]) {
    await assert.rejects(createGroup({ ...fields, memberLimit }), /2 to 6/);
  }
  await assert.rejects(createGroup({ ...fields, name: 'x'.repeat(31) }), /30 characters/);
  await assert.rejects(createGroup({ ...fields, description: 'x'.repeat(301) }), /300 characters/);
  globalThis.groupTestFetch = async (path, options) => {
    assert.equal(path, '/api/groups');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), {
      name: 'C practice', type: 'team', description: 'Review C together.', memberLimit: 3,
    });
    return reply({ message: 'Created' }, 201);
  };
  await createGroup(fields);
  globalThis.groupTestFetch = async (_, options) => {
    assert.deepEqual(JSON.parse(options.body), { name: 'C++', type: 'general', description: 'جبر' });
    return reply({ message: 'Created' }, 201);
  };
  await createGroup({ ...fields, type: 'general', name: '\u200b C++  ', description: ' جبر  ' });
});

test('a full team prevents new requests and approvals while keeping rejection available', async t => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  t.after(() => vite.close());
  const { default: Actions } = await vite.ssrLoadModule('/components/groups/GroupActions.jsx');
  const render = members => renderToStaticMarkup(createElement(Actions, {
    group: { type: 'team', memberLimit: 3, _count: { members } },
  }));
  assert.match(render(3), /disabled.*Team full/);
  assert.match(render(2), /Request to Join/);
  assert.doesNotMatch(render(2), /disabled=/);
  const { default: Requests } = await vite.ssrLoadModule('/components/groups/GroupJoinRequestsSection.jsx');
  const panel = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Requests, {
    groupId: 4, teamFull: true, joinRequests: { requests: [{ id: 9, userID: 8 }] },
  })));
  assert.match(panel, /This team is full/);
  assert.match(panel, /<button[^>]*disabled=""[^>]*>Approve/);
  assert.doesNotMatch(panel, /<button[^>]*disabled=""[^>]*>Reject/);
});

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

test('group cards read the signed-in user’s role by user ID from the member list', async () => {
  const { signal } = new AbortController();
  let reads = 0;
  globalThis.groupTestFetch = async (path, options) => {
    reads++;
    assert.equal(path, '/api/groups/7/members');
    assert.equal(options.signal.aborted, false);
    return reply({ ProfilesLoaded: false, data: [
      { id: 65, userID: 90, role: 'OWNER' },
      { id: 89, userID: 65, role: 'ADMIN' },
      { id: 9, userID: 89, role: 'MEMBER' },
    ] });
  };
  for (const [userId, role] of [['90', 'OWNER'], [65, 'ADMIN'], [89, 'MEMBER'], [9, null]]) {
    assert.equal(await api.readGroupRole(7, userId, signal), role);
  }
  assert.equal(reads, 1);
  globalThis.groupTestFetch = async () => reply({ error: 'Unavailable' }, 500);
  await assert.rejects(api.readGroupRole(8, 90, signal), /Unavailable/);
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

test('removing or leaving uses the membership row ID and DELETE without a body', async () => {
  globalThis.groupTestFetch = async (path, options) => {
    assert.equal(path, '/api/groups/7/members/9');
    assert.equal(options.method, 'DELETE');
    assert.equal(options.body, undefined);
    assert.equal(options.headers['Content-Type'], undefined);
    return reply({ message: 'Member removed successfully.' });
  };
  assert.equal((await api.removeGroupMember(7, member.id)).message, 'Member removed successfully.');
  assert.throws(() => api.removeGroupMember(7, 0), /membership ID/);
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
    await assert.rejects(api.removeGroupMember(7, 9), new RegExp('Failure ' + status));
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

test('incoming requests cover all group pages and only load requests for owned teams', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const originalFetch = globalThis.fetch;
  try {
    const { getIncomingGroupRequests } = await vite.ssrLoadModule('/services/incomingGroupRequests.js');
    const paths = [];
    const owner = { id: 10, userID: 65, role: 'OWNER' };
    const older = { id: 70, userID: 89, requestedAt: '2026-11-18T08:00:00Z' };
    const newer = { id: 71, userID: 90, requestedAt: '2026-11-18T09:00:00Z' };
    const responses = {
      '/auth/token': { accessToken: 'test-token', expiresIn: 120 },
      '/api/groups?scope=mine&page=1': { data: [
        { id: 7, name: 'Team A', type: 'team' },
        { id: 8, name: 'General', type: 'general' },
        { id: 9, name: 'Admin team', type: 'team' },
      ], pagination: { totalPages: 2 } },
      '/api/groups?scope=mine&page=2': { data: [
        { id: 10, name: 'Team B', type: 'team' },
        { id: 11, name: 'Unavailable', type: 'team' },
      ], pagination: { totalPages: 2 } },
      '/api/groups/7/members': { data: [owner] },
      '/api/groups/9/members': { data: [{ ...owner, role: 'ADMIN' }] },
      '/api/groups/10/members': { data: [owner] },
      '/api/groups/7/join-request': { data: [older] },
      '/api/groups/10/join-request': { data: [newer] },
    };
    globalThis.fetch = async (path) => {
      paths.push(path);
      if (path === '/api/groups/11/members') return reply({ error: 'Unavailable' }, 500);
      assert.ok(path in responses, `Unexpected request to ${path}`);
      return reply(responses[path]);
    };

    const result = await getIncomingGroupRequests('65', new AbortController().signal);
    assert.equal(result.incomplete, true);
    assert.deepEqual(result.requests.map(({ id, group }) => [id, group.id]), [[71, 10], [70, 7]]);
    assert.deepEqual(paths.filter(path => path.endsWith('/join-request')).sort(), [
      '/api/groups/10/join-request',
      '/api/groups/7/join-request',
    ]);
    assert.ok(!paths.includes('/api/groups/8/members'));
  } finally {
    globalThis.fetch = originalFetch;
    await vite.close();
  }
});

test('member list shows owner-only controls, protects OWNER, and renders missing profiles', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: Members } = await vite.ssrLoadModule('/components/groups/GroupMembersSection.jsx');
    const members = normalizeGroupPeople({ ProfilesLoaded: false, data: [
      { ...member, id: 1, userID: 65, role: 'OWNER', profile: undefined },
      member,
      { ...member, id: 10, userID: 90, role: 'ADMIN', profile: { username: 'admin_90' } },
      { ...member, id: 11, userID: 91, role: 'ADMIN', profile: { username: 'admin_91' } },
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
    const ownRow = renderToStaticMarkup(createElement(Members, {
      ...props,
      members: [members[0]],
      currentUser: { id: '65', username: 'smart', avatarUrl: '/auth/avatars/test.png' },
    }));
    assert.match(ownRow, />smart<\/p>/);
    assert.match(ownRow, /src="\/auth\/avatars\/test\.png"/);
    assert.match(ownRow, /\(You\)/);
    assert.doesNotMatch(ownRow, /Unknown user|Some profile information is unavailable/);

    const ownerActions = renderToStaticMarkup(createElement(Members, { ...props, isOwner: true, currentUser: { id: 65 } }));
    assert.match(ownerActions, /Remove user_89 from group/);
    assert.match(ownerActions, /Remove admin_90 from group/);
    assert.doesNotMatch(ownerActions, /Leave group|Remove Unknown user from group/);

    const adminActions = renderToStaticMarkup(createElement(Members, { ...props, currentUser: { id: '90' } }));
    assert.match(adminActions, /Leave group/);
    assert.match(adminActions, /Remove user_89 from group/);
    assert.doesNotMatch(adminActions, /Remove admin_|Remove Unknown user from group/);

    const memberActions = renderToStaticMarkup(createElement(Members, { ...props, currentUser: { id: 89 } }));
    assert.match(memberActions, /Leave group/);
    assert.doesNotMatch(memberActions, /Remove member|Remove .* from group/);
  } finally { await vite.close(); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeSession, normalizeProfile } from '../utils/sessionProfiles.js';
import { apiErrorMessage } from '../utils/apiError.js';
import { sortStudyRequests } from '../utils/studyRequestOrder.js';

async function loadService(name) {
  let code = await readFile(new URL('../services/' + name + '.js', import.meta.url), 'utf8');
  code = code.replace(/import \{ studyFetch \} from [^;]+;/, 'const studyFetch = (...args) => globalThis.studyTestFetch(...args);');
  for (const path of ['../utils/sessionProfiles.js', '../utils/apiError.js', '../utils/studyRequestOrder.js', '../utils/requestText.js']) {
    code = code.replace(path, new URL(path, new URL('../services/', import.meta.url)).href);
  }
  return import('data:text/javascript,' + encodeURIComponent(code));
}

const session = (mode = 'online') => ({
  succes: { id: 66, request_id: 42, helper_id: 625, request: { id: 42, asker_id: 65, topic: 'Web security', description: 'Help with web security', status: mode === 'online' ? 'claimed' : 'pending', mode, campus: 'Rabat' }, meetup: mode === 'insite' ? { specificSpot: 'In library', meetTime: '1970-01-01T12:00:00.000Z' } : null },
  profiles: { asker: { id: '65', name: 'Asker', avatar: '/asker.png' }, helper: { id: '625', name: 'Helper', avatar: '/helper.png' } },
});

function reply(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

test('session normalizes new online and on-site responses', () => {
  for (const mode of ['online', 'insite']) {
    const result = normalizeSession(session(mode));
    assert.equal(result.succes.mode, mode);
    assert.equal(result.succes.id, 42);
    assert.equal(result.succes.session_id, 66);
    assert.equal(result.profiles.asker.name, 'Asker');
    assert.equal(result.profiles.helper.avatar, '/helper.png');
    assert.equal(result.succes.meetup === null, mode === 'online');
  }
});

test('deleted or unavailable users do not hide session information', () => {
  const data = session('insite');
  data.profiles = { asker: { id: null, username: 'Unknown user', avatarUrl: null }, helper: null };
  const result = normalizeSession(data);
  assert.equal(result.succes.meetup.specificSpot, 'In library');
  assert.deepEqual(result.profiles.asker, { id: null, name: 'Unknown user', avatar: null });
  assert.deepEqual(result.profiles.helper, { id: null, name: 'Unknown user', avatar: null });
  delete data.profiles;
  assert.equal(normalizeSession(data).profiles.asker.name, 'Unknown user');
});

test('session supports the profile names returned by the current backend', () => {
  const data = session();
  delete data.profiles;
  data.Profiles = {
    askerOne: { id: '65', name: 'Asker', avatar: '/asker.png' },
    helperOne: { id: '625', name: 'Helper', avatar: '/helper.png' },
  };
  assert.equal(normalizeSession(data).profiles.asker.name, 'Asker');
  assert.equal(normalizeSession(data).profiles.helper.avatar, '/helper.png');
  data.profiles = { asker: { username: 'New profile' } };
  assert.equal(normalizeSession(data).profiles.asker.name, 'New profile');
});

test('profile variants, missing images and invalid profiles', () => {
  assert.equal(normalizeProfile({ username: 'Student', avatarUrl: '/photo.png' }).avatar, '/photo.png');
  assert.equal(normalizeProfile({ name: ' ', username: 'Student' }).name, 'Student');
  assert.equal(normalizeProfile({ name: 123 }).name, 'Unknown user');
  assert.equal(normalizeProfile({ avatar: 'javascript:alert(1)' }).avatar, null);
  assert.throws(() => normalizeSession({ succes: {} }), /Unexpected session/);
});

test('GET session uses the sessions endpoint and propagates cancellation/errors', async () => {
  const api = await loadService('requestActivity');
  const controller = new AbortController();
  globalThis.studyTestFetch = async (path, options) => {
    assert.equal(path, '/sessions/66');
    assert.equal(options.method, 'GET');
    assert.equal(options.signal, controller.signal);
    return reply(session());
  };
  assert.equal((await api.getSession(66, controller.signal)).profiles.helper.name, 'Helper');
  for (const status of [400, 401, 403, 404, 500]) {
    globalThis.studyTestFetch = async () => reply({ error: 'failure-' + status }, status);
    await assert.rejects(api.getSession(66), new RegExp('failure-' + status));
  }
  for (const id of [0, -1, 'bad', 1.5]) await assert.rejects(api.getSession(id), /Invalid session/);
  globalThis.studyTestFetch = async () => { throw new DOMException('Aborted', 'AbortError'); };
  await assert.rejects(api.getSession(66), { name: 'AbortError' });
});

test('activity handles both empty-response shapes and preserves mutation contracts', async () => {
  const api = await loadService('requestActivity');
  for (const scope of ['mine', 'iclaimed']) {
    const message = scope === 'mine' ? 'No requests Posted From You!' : 'No Post are Claimed From You!';
    for (const field of ['message', 'error']) {
      globalThis.studyTestFetch = async () => reply({ [field]: message });
      assert.deepEqual(await api.getActivity(scope), []);
    }
    globalThis.studyTestFetch = async () => reply({ succes: [{ id: 36 }] });
    assert.equal((await api.getActivity(scope))[0].id, 36);
  }
  globalThis.studyTestFetch = async (path, options) => {
    assert.equal(path, '/peer-request/myactivity/36');
    assert.equal(options.method, 'PATCH');
    assert.deepEqual(JSON.parse(options.body), { topic: 'Updated topic', description: 'Updated description' });
    return reply({ succes: { id: 36 } });
  };
  await api.editRequest(36, { topic: 'Updated topic', description: 'Updated description' });
  globalThis.studyTestFetch = async (path, options) => {
    assert.equal(options.method, 'DELETE');
    assert.equal('body' in options, false);
    return reply({ succes: { id: 36 } });
  };
  await api.deleteRequest(36);
});

test('My Requests shows the newest request first', async () => {
  const api = await loadService('requestActivity');
  globalThis.studyTestFetch = async () => reply({ succes: [{ id: 2 }, { id: 11 }, { id: 5 }] });
  assert.deepEqual((await api.getActivity('mine')).map(({ id }) => id), [11, 5, 2]);
  assert.deepEqual((await api.getActivity('iclaimed')).map(({ id }) => id), [2, 11, 5]);
});

test('feed supports documented and current list shapes and server errors', async () => {
  const api = await loadService('studyRequests');
  for (const field of ['allPost', 'succes', 'success']) {
    globalThis.studyTestFetch = async () => reply({ [field]: [] });
    assert.deepEqual(await api.getStudyRequests(), []);
    globalThis.studyTestFetch = async () => reply({ [field]: [{ id: 8 }, { id: 2 }, { id: 5 }] });
    assert.deepEqual((await api.getStudyRequests()).map(request => request.id), [2, 5, 8]);
  }
  globalThis.studyTestFetch = async () => reply({ allPost: [
    { id: 1, created_at: '2026-12-15T12:00:00Z' },
    { id: 2, created_at: '2026-12-14T12:00:00Z' },
  ] });
  assert.deepEqual((await api.getStudyRequests()).map(request => request.id), [2, 1]);
  globalThis.studyTestFetch = async () => reply({ message: 'No Posts Created Yet' });
  assert.deepEqual(await api.getStudyRequests(), []);
  globalThis.studyTestFetch = async () => reply({ error: 'Database unavailable' }, 500);
  await assert.rejects(api.getStudyRequests(), /Database unavailable/);
});

test('study requests sort by creation date, breaking ties by ID without changing the input', () => {
  const requests = [
    { id: 4, created_at: '2026-12-14T12:00:00Z' },
    { id: 1, created_at: '2026-12-15T12:00:00Z' },
    { id: 3, created_at: '2026-12-15T12:00:00Z' },
  ];
  assert.deepEqual(sortStudyRequests(requests).map(({ id }) => id), [3, 1, 4]);
  assert.deepEqual(sortStudyRequests(requests, 'oldest').map(({ id }) => id), [4, 1, 3]);
  assert.deepEqual(sortStudyRequests([...requests, { id: 2 }]).map(({ id }) => id), [4, 3, 2, 1]);
  assert.deepEqual(requests.map(({ id }) => id), [4, 1, 3]);
});

test('claims send meetup data only for on-site requests', async () => {
  const api = await loadService('studyRequests');
  globalThis.studyTestFetch = async (path, options) => {
    assert.equal(path, '/peer-request/7/claim');
    assert.equal(options.method, 'POST');
    assert.equal('body' in options, false);
    return reply({ succes: 'claimed' });
  };
  await api.claimRequest(7);
  const meetup = { specificSpot: 'In library', meetTime: '12:00' };
  globalThis.studyTestFetch = async (path, options) => {
    assert.deepEqual(JSON.parse(options.body), meetup);
    return reply({ succes: 'pending' });
  };
  await api.claimRequest(7, meetup);
});

test('posting a study request validates trimmed text before fetching', async () => {
  const { createStudyRequest } = await loadService('studyRequests');
  const fields = { topic: '  C pointers  ', mode: 'online', description: '\nReview pointers together.\n' };
  globalThis.studyTestFetch = async () => assert.fail('Invalid text must not be sent');
  await assert.rejects(createStudyRequest({ ...fields, topic: '   \t  ' }), /topic.*5 characters/);
  await assert.rejects(createStudyRequest({ ...fields, topic: '    C ' }), /topic.*5 characters/);
  await assert.rejects(createStudyRequest({ ...fields, description: '   \n  \t  ' }), /description.*10 characters/);
  globalThis.studyTestFetch = async (path, options) => {
    assert.equal(path, '/peer-request');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), {
      topic: 'C pointers', mode: 'online', description: 'Review pointers together.',
    });
    return reply({ message: 'Created' }, 201);
  };
  await createStudyRequest(fields);
});

test('editing and proposing a meetup validate before sending', async () => {
  const { editRequest } = await loadService('requestActivity');
  const { claimRequest } = await loadService('studyRequests');
  globalThis.studyTestFetch = async () => assert.fail('Invalid data must not be sent');
  await assert.rejects(editRequest(2, { topic: '   ', description: 'Description' }), /topic/);
  await assert.rejects(editRequest(2, { topic: 'Algebra', description: '   ' }), /description/);
  await assert.rejects(claimRequest(2, { specificSpot: '      ', meetTime: '17:00' }), /meeting spot/);
  await assert.rejects(claimRequest(2, { specificSpot: 'Library', meetTime: '25:00' }), /meeting time/);
});

test('request minimums count visible characters and reject hidden padding without any API calls', async () => {
  const { createStudyRequest, claimRequest } = await loadService('studyRequests');
  const { editRequest } = await loadService('requestActivity');
  const valid = { topic: 'React', description: 'Learn React', mode: 'online' };
  let calls = 0;
  globalThis.studyTestFetch = async () => { calls++; return reply({}); };
  for (const topic of ['A   B', '\u200bA\u200d\u200b\u200f', ' a \n\t b c d ', 'عَ لَ مَ', '👨‍👩‍👧‍👦', 'a'.repeat(101)]) {
    await assert.rejects(createStudyRequest({ ...valid, topic }), /topic/);
    await assert.rejects(editRequest(2, { ...valid, topic }), /topic/);
    await assert.rejects(claimRequest(2, { specificSpot: topic, meetTime: '17:00' }), /meeting spot/);
  }
  for (const description of ['1    23\n4    5678\t9', '\u200b'.repeat(12), 'x'.repeat(256)]) {
    await assert.rejects(createStudyRequest({ ...valid, description }), /description/);
    await assert.rejects(editRequest(2, { ...valid, description }), /description/);
  }
  await assert.rejects(createStudyRequest({ ...valid, mode: 'invalid' }), /study mode/);
  assert.equal(calls, 0);
});

test('request, edit and meetup preserve meaningful Arabic and line breaks at the minimum', async () => {
  const { createStudyRequest, claimRequest } = await loadService('studyRequests');
  const { editRequest } = await loadService('requestActivity');
  const text = { topic: '  مرحبا\u200b ', description: '\u200f Learn\nReact  ' };
  const payloads = [];
  globalThis.studyTestFetch = async (_, options) => { payloads.push(JSON.parse(options.body)); return reply({}); };
  await createStudyRequest({ ...text, mode: 'insite' });
  await editRequest(2, text);
  await claimRequest(2, { specificSpot: ' \u200bRoom 1  ', meetTime: '09:45' });
  assert.deepEqual(payloads, [
    { topic: 'مرحبا', description: 'Learn\nReact', mode: 'insite' },
    { topic: 'مرحبا', description: 'Learn\nReact' },
    { specificSpot: 'Room 1', meetTime: '09:45' },
  ]);
});

test('validation errors are readable text rather than object strings', () => {
  assert.equal(apiErrorMessage({ error: [{ field: 'topic', message: 'Topic too short' }] }, 'Failed'), 'Topic too short');
  assert.equal(apiErrorMessage(null, 'Failed'), 'Failed');
});

test('authenticated fetch permits study API paths and includes bearer token', async () => {
  let source = await readFile(new URL('../services/authorizedFetch.js', import.meta.url), 'utf8');
  source = source.replace('./readCache', new URL('../services/readCache.js', import.meta.url).href);
  source = source.replace('../utils/apiError.js', new URL('../utils/apiError.js', import.meta.url).href);
  source = source.replace(/import \{ getAccessToken, invalidateAccessToken \} from [^;]+;/, "const getAccessToken = async () => 'test-token'; const invalidateAccessToken = () => {};");
  const { authorizedFetch } = await import('data:text/javascript,' + encodeURIComponent(source));
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (path, options) => {
      assert.equal(path, '/api/study/sessions/66');
      assert.equal(options.headers.get('Authorization'), 'Bearer test-token');
      return reply(session());
    };
    assert.equal((await authorizedFetch('/api/study/sessions/66')).status, 200);
    await assert.rejects(authorizedFetch('https://example.com/session/66'), /Unsupported/);
  } finally { globalThis.fetch = original; }
});

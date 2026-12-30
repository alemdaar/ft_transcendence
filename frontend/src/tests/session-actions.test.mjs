import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sessionPermissions } from '../utils/sessionPermissions.js';

const source = (await readFile(new URL('../services/studySessions.js', import.meta.url), 'utf8'))
  .replace(/import \{ studyFetch \} from [^;]+;/, 'const studyFetch = (...args) => globalThis.sessionActionFetch(...args);')
  .replace('../utils/apiError.js', new URL('../utils/apiError.js', import.meta.url).href)
  .replace('../utils/textInput.js', new URL('../utils/textInput.js', import.meta.url).href);
const api = await import('data:text/javascript,' + encodeURIComponent(source));
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
test('session mutations use the documented POST endpoints without a body', async () => {
  for (const [name, action] of [['acceptMeetup', 'accept'], ['markOnTheWay', 'on-the-way'], ['markArrived', 'arrived'], ['completeSession', 'completed'], ['leaveSession', 'leaveit']]) {
    globalThis.sessionActionFetch = async (path, options) => {
      assert.equal(path, '/sessions/66/' + action);
      assert.equal(options.method, 'POST');
      assert.equal(options.body, undefined);
      return reply({ succes: { id: 66 } });
    };
    await api[name](66);
  }
  globalThis.sessionActionFetch = async () => reply({ error: 'CANNOT_ACCES' }, 403);
  await assert.rejects(api.acceptMeetup(66), /CANNOT_ACCES/);
  await assert.rejects(api.markArrived(-1), /Invalid session ID/);
  globalThis.sessionActionFetch = async () => new Response('<html>Wrong route</html>', { status: 200 });
  await assert.rejects(api.acceptMeetup(66), /Unexpected session response/);
});

test('message loading is ordered, abortable, and rejects unexpected payloads', async () => {
  const controller = new AbortController();
  const messages = [{ id: 2, text: 'Second', created_at: '2026-12-01T12:01:00Z' }, { id: 1, text: 'First', created_at: '2026-12-01T12:00:00Z' }];
  globalThis.sessionActionFetch = async (path, options) => {
    assert.equal(path, '/sessions/66/messages');
    assert.equal(options.method, 'GET');
    assert.equal(options.signal, controller.signal);
    return reply({ succes: messages });
  };
  assert.deepEqual((await api.getSessionMessages(66, controller.signal)).map(message => message.id), [1, 2]);
  globalThis.sessionActionFetch = async () => reply({ succes: { messages: [] } });
  assert.deepEqual(await api.getSessionMessages(66), []);
  globalThis.sessionActionFetch = async () => reply({ succes: {} });
  await assert.rejects(api.getSessionMessages(66), /Unexpected messages/);
  globalThis.sessionActionFetch = async () => { throw new DOMException('Aborted', 'AbortError'); };
  await assert.rejects(api.getSessionMessages(66), { name: 'AbortError' });
});

test('sending messages keeps the msg contract and validates the 1–500 character limit', async () => {
  let calls = 0;
  globalThis.sessionActionFetch = async (path, options) => {
    calls++;
    assert.equal(path, '/sessions/66/messages');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.deepEqual(Object.keys(JSON.parse(options.body)), ['msg']);
    return reply({ succes: { id: 1 } });
  };
  await api.sendSessionMessage(66, ' hi ');
  await api.sendSessionMessage(66, 'a'.repeat(500));
  for (const value of ['', '   ', '\u200B\u200D\u2060', '\n\t\u2800', 'a'.repeat(501), null]) assert.throws(() => api.sendSessionMessage(66, value), /1 and 500/);
  assert.equal(calls, 2);
  globalThis.sessionActionFetch = async () => reply({ error: 'ACTION_FAILED' }, 409);
  await assert.rejects(api.sendSessionMessage(66, 'Keep my draft'), /ACTION_FAILED/);
});

test('permissions enforce roles, cancellation states, and travel order', () => {
  const pending = { asker_id: 1, helper_id: 2, mode: 'insite', status: 'pending', meetup: { asker_on_way: false, asker_arrived: false } };
  assert.equal(sessionPermissions(pending, 1).canAccept, true);
  assert.equal(sessionPermissions(pending, 1).canLeave, true);
  assert.equal(sessionPermissions(pending, 2).canLeave, false);
  assert.equal(sessionPermissions(pending, 2).waitingForAcceptance, true);
  assert.equal(sessionPermissions(pending, 1).canTravel, false);
  const claimed = { ...pending, status: 'claimed' };
  assert.equal(sessionPermissions(claimed, 1).canComplete, false);
  assert.equal(sessionPermissions({ ...claimed, meetup: { asker_on_way: true, asker_arrived: false } }, 1).canComplete, false);
  assert.equal(sessionPermissions({ ...claimed, meetup: { asker_arrived: true } }, 1).canComplete, false);
  assert.equal(sessionPermissions({ ...claimed, meetup: { helper_arrived: true } }, 1).canComplete, false);
  const bothArrived = { ...claimed, meetup: { asker_arrived: true, helper_arrived: true } };
  assert.equal(sessionPermissions(bothArrived, 1).canComplete, true);
  assert.equal(sessionPermissions(bothArrived, 2).canComplete, false);
  assert.equal(sessionPermissions({ ...claimed, mode: 'online', meetup: null }, 1).canComplete, true);
  assert.equal(sessionPermissions(claimed, 2).canComplete, false);
  assert.equal(sessionPermissions(claimed, 2).canLeave, true);
  assert.equal(sessionPermissions(claimed, 2).canTravel, true);
  for (const id of [null, undefined, 'bad', 3]) assert.equal(sessionPermissions(claimed, id).participant, false);
  assert.equal(sessionPermissions({ ...claimed, mode: 'online' }, 2).canChat, true);
  assert.equal(sessionPermissions({ ...claimed, status: 'completed' }, 1).canComplete, false);
});

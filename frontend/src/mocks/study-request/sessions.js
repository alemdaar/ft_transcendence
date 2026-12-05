import { readStudyData, saveStudyData, readStudyMessages, saveStudyMessages, studyUserId } from './store.js';

const respond = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const fail = (error, status) => respond({ error }, status);

export function mockSessionAction(path, options = {}) {
  const match = path.match(/^\/sessions\/(\d+)\/(accept|on-the-way|arrived|messages|completed|leaveit)$/);
  if (!match) return fail('Unknown session endpoint.', 404);
  const method = options.method || 'GET';
  const action = match[2];
  const requests = readStudyData();
  const post = requests.find(post => post.id === Number(match[1]));
  const user = studyUserId();
  if (!post) return fail('NOT_FOUND', 404);
  const asker = post.asker_id === user;
  const helper = post.helper_id === user;
  if (!asker && !helper) return fail('CANNOT_ACCES', 403);
  if (action === 'messages') {
    if (post.status !== 'claimed' || post.mode !== 'online') return fail('ACTION_FAILED', 409);
    const messages = readStudyMessages();
    if (method === 'GET') return respond({ succes: messages.filter(message => message.request_id === post.id) });
    if (method !== 'POST') return fail('Unsupported method.', 405);
    const body = options.body ? JSON.parse(options.body) : {};
    if (typeof body.msg !== 'string' || !body.msg.trim() || body.msg.length > 500) return fail('Message must contain 1 to 500 characters.', 400);
    const message = { id: Math.max(0, ...messages.map(message => message.id)) + 1, request_id: post.id, sender_id: user, text: body.msg, created_at: new Date().toISOString() };
    messages.push(message);
    saveStudyMessages(messages);
    return respond({ succes: message });
  }
  if (method !== 'POST') return fail('Unsupported method.', 405);
  if (action === 'accept') {
    if (!asker) return fail('CANNOT_ACCES', 403);
    if (post.status !== 'pending' || post.mode !== 'insite' || !post.meetup) return fail('ACTION_FAILED', 409);
    post.status = 'claimed';
  } else if (action === 'leaveit') {
    if (!['pending', 'claimed'].includes(post.status)) return fail('NOT_CLAIMED', 409);
    if (helper && post.status === 'pending') return fail('CANNOT_CANCEL', 403);
    post.status = 'open';
    post.helper_id = null;
    post.meetup = null;
  } else if (action === 'completed') {
    if (!asker) return fail('CANNOT_ACCES', 403);
    if (post.status !== 'claimed') return fail('NOT_CLAIMED', 409);
    post.status = 'completed';
  } else {
    if (post.status !== 'claimed' || post.mode !== 'insite' || !post.meetup) return fail('ACTION_FAILED', 409);
    const role = asker ? 'asker' : 'helper';
    if (action === 'arrived' && !post.meetup[role + '_on_way']) return fail('CANNOT_ACCES', 403);
    post.meetup[role + (action === 'arrived' ? '_arrived' : '_on_way')] = true;
  }
  post.updated_at = new Date().toISOString();
  saveStudyData(requests);
  return respond({ succes: ['arrived', 'on-the-way'].includes(action) ? post.meetup : post });
}

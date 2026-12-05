import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { MemoryRouter } from 'react-router-dom';

test('participant and meetup components render API data and fallback users', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: Participants } = await server.ssrLoadModule('/components/sessions/SessionParticipants.jsx');
    let html = renderToStaticMarkup(createElement(Participants, { profiles: {
      asker: { name: 'Asker', avatar: '/photo.png' }, helper: { name: 'Unknown user', avatar: null },
    } }));
    assert.match(html, /photo.png/);
    assert.match(html, /Unknown user/);
    assert.match(html, /Asker/);
    html = renderToStaticMarkup(createElement(Participants, { profiles: null }));
    assert.equal((html.match(/Unknown user/g) || []).length, 4);
    assert.doesNotMatch(html, /<img/);
    const { default: Meetup } = await server.ssrLoadModule('/components/sessions/SessionMeetup.jsx');
    html = renderToStaticMarkup(createElement(Meetup, { meetup: {
      specificSpot: 'In library', meetTime: '1970-01-01T12:00:00.000Z', asker_arrived: true, helper_on_way: true,
    } }));
    assert.match(html, /12:00/);
    assert.match(html, /Arrived/);
    assert.match(html, /On the way/);
  } finally { await server.close(); }
});

test('pending meetup UI offers the asker acceptance and decline while the helper waits', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: Proposal } = await server.ssrLoadModule('/components/sessions/SessionProposal.jsx');
    const request = { id: 103, asker_id: 2, helper_id: 1, mode: 'insite', status: 'pending', meetup: { specificSpot: 'In library', meetTime: '1970-01-01T14:30:00.000Z' } };
    const render = userId => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Proposal, { request, userId, profiles: { helper: { name: 'Student One' } }, onUpdated() {} })));
    const asker = render(2);
    assert.match(asker, /Student One proposed/);
    assert.match(asker, /In library/);
    assert.match(asker, /14:30|02:30 PM/);
    assert.match(asker, /Accept proposal/);
    assert.match(asker, /Decline proposal/);
    assert.doesNotMatch(asker, /I’m on the way|I’ve arrived|Mark completed|Asker status/);
    const helper = render(1);
    assert.match(helper, /Waiting for the asker to accept/);
    assert.doesNotMatch(helper, /Accept proposal|Decline proposal|Cancel session|I’m on the way/);
  } finally { await server.close(); }
});

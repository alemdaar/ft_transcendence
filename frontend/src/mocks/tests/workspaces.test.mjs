import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('future group/session features render disabled actions without fake forms', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: GroupUpcoming } = await vite.ssrLoadModule('/components/groups/GroupUpcomingPanel.jsx');
    const { default: Video } = await vite.ssrLoadModule('/components/sessions/SessionVideoPanel.jsx');
    const elements = ['announcements', 'chat', 'resources'].map(feature => createElement(GroupUpcoming, { feature }));
    elements.push(createElement(Video));
    for (const element of elements) {
      const html = renderToStaticMarkup(element);
      assert.match(html, /Coming soon/);
      assert.doesNotMatch(html, /<form|<iframe|<a /);
      for (const button of html.match(/<button\b[^>]*>/g) || []) assert(button.includes('disabled'), 'future action must be disabled');
    }
  } finally { await vite.close(); }
});

test('workspace tabs keep member roles and owner-only requests separate from future features', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: Tabs } = await vite.ssrLoadModule('/components/groups/GroupWorkspaceTabs.jsx');
    const owner = renderToStaticMarkup(createElement(Tabs, { id: 'group', value: 'members', memberCount: 3, showRequests: true, onChange() {} }));
    assert.match(owner, /Join requests/);
    assert.match(owner, /role="tablist"/);
    assert.match(owner, /id="group-members-tab"[^>]*aria-controls="group-members-panel"[^>]*aria-selected="true"/);
    const member = renderToStaticMarkup(createElement(Tabs, { id: 'group', value: 'members', memberCount: 3, showRequests: false, onChange() {} }));
    assert.doesNotMatch(member, /Join requests/);
    for (const label of ['Announcements', 'Resources', 'Chat', 'Members']) assert(member.includes(label));
  } finally { await vite.close(); }
});

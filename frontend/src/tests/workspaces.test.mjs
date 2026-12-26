import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { MemoryRouter } from 'react-router-dom';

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
    const owner = renderToStaticMarkup(createElement(Tabs, { id: 'group', value: 'members', requestCount: 100, showRequests: true, onChange() {} }));
    assert.match(owner, /Join requests/);
    assert.match(owner, /role="tablist"/);
    assert.match(owner, /id="group-members-tab"[^>]*aria-controls="group-members-panel"[^>]*aria-selected="true"/);
    assert.match(owner, /99\+/);
    assert.match(owner, /100 incoming requests/);
    assert.match(owner, /Resources[\s\S]*id="group-requests-tab"/);
    assert.equal((owner.match(/role="tab"/g) || []).length, 2);
    const member = renderToStaticMarkup(createElement(Tabs, { id: 'group', value: 'members', requestCount: 100, showRequests: false, onChange() {} }));
    assert.doesNotMatch(member, /Join requests/);
    assert.doesNotMatch(member, /99\+|incoming requests/);
    assert.equal((member.match(/role="tab"/g) || []).length, 1);
    assert.match(member, /aria-haspopup="dialog"/);
    assert.equal((member.match(/<button\b[^>]*\sdisabled=""/g) || []).length, 6);
    for (const label of ['Announcements', 'Resources', 'Chat']) assert.equal(member.split(label).length - 1, 2);
    assert.match(member, /Members/);
  } finally { await vite.close(); }
});

test('legacy study request links select the corresponding primary tab and status', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: Page } = await vite.ssrLoadModule('/pages/StudyRequests.jsx');
    function render(search) {
      return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/study-request' + search] }, createElement(Page)));
    }
    const claims = render('?tab=activity&scope=iclaimed&status=pending');
    assert.match(claims, /id="[^"]+-iclaimed-tab"[^>]*aria-selected="true"/);
    assert.match(claims, /aria-pressed="true"[^>]*>Pending/);
    assert.doesNotMatch(claims, />Completed</);
    const mine = render('?tab=activity&status=completed');
    assert.match(mine, /id="[^"]+-mine-tab"[^>]*aria-selected="true"/);
    assert.match(mine, /aria-pressed="true"[^>]*>Completed/);
    const feed = render('?mode=insite');
    assert.match(feed, /id="[^"]+-feed-tab"[^>]*aria-selected="true"/);
    assert.match(feed, /aria-pressed="true"[^>]*>On site/);
  } finally { await vite.close(); }
});

test('study request cards keep management and session actions in the appropriate views', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: Activity } = await vite.ssrLoadModule('/components/study-requests/RequestActivityList.jsx');
    const open = { id: 1, topic: 'Practice French', description: 'Prepare an oral presentation.', mode: 'insite', status: 'open' };
    function render(request, scope) {
      return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Activity, {
        requests: [request], status: request.status, scope,
      })));
    }
    assert.match(render(open, 'mine'), /Actions for Practice French[\s\S]*Edit[\s\S]*Delete/);
    const pending = { ...open, status: 'pending', session: { id: 62 } };
    assert.match(render(pending, 'mine'), /href="\/sessions\/62"[^>]*>[\s\S]*Review proposal/);
    assert.match(render(pending, 'iclaimed'), /href="\/sessions\/62"[^>]*>[\s\S]*Open session/);
    assert.doesNotMatch(render(pending, 'iclaimed'), /Actions for Practice French|Review proposal/);
  } finally { await vite.close(); }
});

test('study request lists paginate after six cards and support bidirectional request text', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: Feed } = await vite.ssrLoadModule('/components/study-requests/StudyRequestFeed.jsx');
    const { default: Activity } = await vite.ssrLoadModule('/components/study-requests/RequestActivityList.jsx');
    const topic = 'مراجعة الجبر الخطي';
    const requests = Array.from({ length: 7 }, (_, index) => ({
      id: index + 1,
      topic: `${topic} ${index + 1}`,
      description: 'بغيت نراجع مع شي زميل '.repeat(12),
      mode: 'online',
      status: 'open',
    }));
    for (const sort of ['', 'oldest']) {
      const views = [
        createElement(Feed, { requests }),
        createElement(Activity, { requests, sort, scope: 'mine', status: 'open' }),
        createElement(Activity, {
          requests: requests.map(request => ({ ...request, status: 'claimed' })), sort, scope: 'iclaimed', status: 'claimed',
        }),
      ];
      const firstId = sort === 'oldest' ? 1 : 7;
      const secondPageId = sort === 'oldest' ? 7 : 1;
      for (const view of views) {
        const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/study-request?sort=' + sort] }, view));
        assert.equal((html.match(/<article\b/g) || []).length, 6);
        assert.match(html, /aria-label="Page 2"/);
        assert.equal(html.match(/<h3 dir="auto"[^>]*>([^<]+)/)?.[1], `${topic} ${firstId}`);
        assert.match(html, /<p[^>]*dir="auto"[^>]*line-clamp-2[^>]*>بغيت نراجع/);
        assert.ok(!html.includes(`${topic} ${secondPageId}`));
      }
    }
  } finally { await vite.close(); }
});

test('Live Feed always offers Tétouan and treats old Med links as all campuses', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { default: Feed } = await vite.ssrLoadModule('/components/study-requests/StudyRequestFeed.jsx');
    const requests = [
      { id: 1, topic: 'Algebra questions', campus: 'Med', mode: 'online', status: 'open' },
      { id: 2, topic: 'Physics review', campus: 'Tétouan', mode: 'online', status: 'open' },
      { id: 3, topic: 'Geometry review', campus: 'Tetouan', mode: 'online', status: 'open' },
    ];
    function render(url, props) {
      return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [url] }, createElement(Feed, props)));
    }
    const unavailable = render('/study-request', { requests: [], error: 'Failed to fetch' });
    assert.match(unavailable, /<option value="Tétouan">Tétouan<\/option>/);

    const html = render('/study-request?campus=%20MED%20', { requests });
    assert.doesNotMatch(html, /<option[^>]*>\s*med\s*<\/option>/i);
    assert.match(html, /<option value="" selected="">All campuses<\/option>/);
    assert.match(html, /<option[^>]*>Tétouan<\/option>/);
    assert.match(html, />Algebra questions<\/h3>/);
    assert.match(html, />Physics review<\/h3>/);

    const selected = render('/study-request?campus=Tetouan', { requests });
    assert.match(selected, /<option value="Tétouan" selected="">Tétouan<\/option>/);
    assert.doesNotMatch(selected, /<option[^>]*>Tetouan<\/option>|>Algebra questions<\/h3>/);
    assert.match(selected, />Physics review<\/h3>/);
    assert.match(selected, />Geometry review<\/h3>/);
  } finally { await vite.close(); }
});

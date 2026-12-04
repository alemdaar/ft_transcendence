import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer as createHttpServer } from 'node:http';
import { once } from 'node:events';
import { createServer } from 'vite';
import defineViteConfig from '../vite.config.js';

test('group API reaches the group service and group pages remain React routes', async () => {
  const seen = [];
  const upstream = createHttpServer((request, response) => {
    seen.push({ path: request.url, method: request.method, token: request.headers.authorization });
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ message: 'Success', ProfilesLoaded: false, data: [] }));
  });
  let vite;
  upstream.listen(0, '127.0.0.1');
  try {
    await once(upstream, 'listening');
    const config = defineViteConfig({ mode: 'test', command: 'serve' });
    vite = await createServer({ ...config, configFile: false, server: {
      host: '127.0.0.1', port: 0, open: false,
      proxy: { '/api/groups': { ...config.server.proxy['/api/groups'], target: 'http://127.0.0.1:' + upstream.address().port } },
    } });
    await vite.listen();
    const base = 'http://127.0.0.1:' + vite.httpServer.address().port;
    for (const [path, method] of [['/groups/7/members', 'GET'], ['/groups/7/join-request', 'GET'], ['/groups/7/members/9/role', 'PATCH'], ['/groups/7/join-request/45/approve', 'PATCH'], ['/groups/7/join-request/45/reject', 'PATCH']]) {
      assert.equal((await fetch(base + '/api' + path, { method, headers: { Authorization: 'Bearer test-placeholder' } })).status, 200);
      assert.deepEqual(seen.at(-1), { path, method, token: 'Bearer test-placeholder' });
    }
    for (const path of ['/groups', '/groups/7']) {
      const page = await fetch(base + path, { headers: { Accept: 'text/html' } });
      assert.match(page.headers.get('Content-Type'), /text\/html/);
      assert.match(await page.text(), /id="root"/);
    }
    assert.equal(seen.length, 5);
  } finally {
    if (vite) await vite.close();
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
  }
});

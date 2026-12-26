import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer as createHttpServer } from 'node:http';
import { once } from 'node:events';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import config from '../vite.config.js';

test('only a conflicting 42 callback redirects to the login error page', async () => {
  const upstream = createHttpServer((request, response) => {
    if (request.url === '/auth/42/callback?code=success') {
      response.writeHead(302, { Location: '/', 'Set-Cookie': 'ft.sid=test-session; HttpOnly' }).end();
      return;
    }
    response.writeHead(409, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'Account already exists' }));
  });

  let vite;
  upstream.listen(0, '127.0.0.1');
  try {
    await once(upstream, 'listening');
    vite = await createServer({ ...config, configFile: false, server: {
      host: '127.0.0.1', port: 0, open: false,
      proxy: { '/auth': { ...config.server.proxy['/auth'], target: 'http://127.0.0.1:' + upstream.address().port } },
    } });
    await vite.listen();
    const base = 'http://127.0.0.1:' + vite.httpServer.address().port;

    const conflict = await fetch(base + '/auth/42/callback?code=duplicate', { redirect: 'manual' });
    assert.equal(conflict.status, 303);
    assert.equal(conflict.headers.get('location'), '/login?authError=account-exists');

    const { default: Login } = await vite.ssrLoadModule('/pages/Login.jsx');
    const { default: AuthProvider } = await vite.ssrLoadModule('/context/AuthProvider.jsx');
    const renderLogin = (url) => renderToStaticMarkup(createElement(
      MemoryRouter, { initialEntries: [url] }, createElement(AuthProvider, null, createElement(Login)),
    ));
    assert.match(renderLogin(conflict.headers.get('location')), /role="alert"[^>]*>Account already exists\./);
    assert.doesNotMatch(renderLogin('/login'), /Account already exists\./);

    const registration = await fetch(base + '/auth/register', { method: 'POST' });
    assert.equal(registration.status, 409);
    assert.equal((await registration.json()).error, 'Account already exists');

    const success = await fetch(base + '/auth/42/callback?code=success', { redirect: 'manual' });
    assert.equal(success.status, 302);
    assert.equal(success.headers.get('location'), '/');
    assert.match(success.headers.get('set-cookie'), /^ft\.sid=/);
  } finally {
    if (vite) await vite.close();
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
  }
});

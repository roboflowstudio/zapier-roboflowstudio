'use strict';

const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const nock = require('nock');
const zapier = require('zapier-platform-core');

const App = require('../index');
const appTester = zapier.createAppTester(App);

// Synthetic values only
const KEY = `rf_live_${'ab12'.repeat(16)}`;
const API = 'https://roboflows.studio';
const ME = {
  api_version: 1,
  project: { id: '00000000-0000-4000-8000-00000000000a', name: 'Sample Shop' },
  key: { id: '00000000-0000-4000-8000-00000000000b', name: 'Zapier', prefix: 'rf_live_ab12', scopes: ['read', 'webhooks:write'] },
};
const bundle = (apiKey = KEY) => ({ authData: { apiKey } });

/** Zapier's own errors carry { message, code, status } as JSON in error.message. */
const details = (error) => {
  try {
    return JSON.parse(error.message);
  } catch {
    return { message: error.message };
  }
};

afterEach(() => {
  assert.ok(nock.isDone(), `unused mocks: ${nock.pendingMocks().join(', ')}`);
  nock.cleanAll();
});

describe('sign-in with an API key (plan 2.3)', () => {
  it('has one required password field for the key', () => {
    assert.equal(App.authentication.type, 'custom');
    assert.deepEqual(
      App.authentication.fields.map((f) => [f.key, f.type, f.required]),
      [['apiKey', 'password', true]],
    );
    assert.match(App.authentication.fields[0].helpText, /Integrations → API keys/);
    assert.equal(App.authentication.connectionLabel, '{{project.name}}');
  });

  it('checks the key with GET /v1/me and returns the project for the label', async () => {
    nock(API, { reqheaders: { authorization: `Bearer ${KEY}` } }).get('/api/engine/v1/me').reply(200, ME);
    const result = await appTester(App.authentication.test, bundle());
    assert.equal(result.project.name, 'Sample Shop');
  });

  it('ignores spaces pasted around the key', async () => {
    nock(API, { reqheaders: { authorization: `Bearer ${KEY}` } }).get('/api/engine/v1/me').reply(200, ME);
    await appTester(App.authentication.test, bundle(`  ${KEY}\n`));
  });

  it('asks the user to reconnect when the key is not valid or was revoked', async () => {
    nock(API)
      .get('/api/engine/v1/me')
      .reply(401, { error: 'INVALID_API_KEY', message: 'The API key is not valid or was revoked.' });
    await assert.rejects(appTester(App.authentication.test, bundle()), (error) => {
      assert.equal(error.name, 'ExpiredAuthError');
      assert.match(error.message, /The API key is not valid or was revoked\./);
      return true;
    });
  });

  it('shows RoboFlow’s own reason for other refusals', async () => {
    const message = 'This API key needs the "orders:write" scope. In RoboFlow Studio → Integrations → API keys, create a key that has it and use that key.';
    nock(API).get('/api/engine/v1/me').reply(403, { error: 'INSUFFICIENT_SCOPE', message });
    await assert.rejects(appTester(App.authentication.test, bundle()), (error) => {
      assert.deepEqual(details(error), { message, code: 'INSUFFICIENT_SCOPE', status: 403 });
      return true;
    });
  });

  it('waits as long as RoboFlow asks when the rate limit is reached', async () => {
    nock(API)
      .get('/api/engine/v1/me')
      .reply(429, { error: 'RATE_LIMITED', message: 'Too many calls.' }, { 'Retry-After': '17' });
    await assert.rejects(appTester(App.authentication.test, bundle()), (error) => {
      assert.equal(error.name, 'ThrottledError');
      assert.deepEqual(details(error), { message: 'Too many calls.', delay: 17 });
      return true;
    });
  });

  it('gives a plain message when the answer is not RoboFlow JSON', async () => {
    nock(API).get('/api/engine/v1/me').reply(502, '<html>Bad gateway</html>');
    await assert.rejects(appTester(App.authentication.test, bundle()), (error) => {
      const d = details(error);
      assert.equal(d.code, 'HTTP_502');
      assert.match(d.message, /RoboFlow Studio answered with HTTP 502/);
      assert.doesNotMatch(d.message, /html/i);
      return true;
    });
  });

  it('never sends the key to any other address', async () => {
    nock('https://example.com', { badheaders: ['authorization'] }).get('/elsewhere').reply(200, {});
    nock('https://roboflows.studio.example.com', { badheaders: ['authorization'] }).get('/api/engine/v1/me').reply(200, {});
    nock(API, { badheaders: ['authorization'] }).get('/docs').reply(200, {});
    const call = (url) => (z) => z.request({ url }).then((r) => r.status);
    assert.equal(await appTester(call('https://example.com/elsewhere'), bundle()), 200);
    assert.equal(await appTester(call('https://roboflows.studio.example.com/api/engine/v1/me'), bundle()), 200);
    assert.equal(await appTester(call(`${API}/docs`), bundle()), 200);
  });
});

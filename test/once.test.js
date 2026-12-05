'use strict';

const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const nock = require('nock');
const zapier = require('zapier-platform-core');

const App = require('../index');
const { onceHeaders, RUN_ONCE_FIELD } = require('../lib/once');
const appTester = zapier.createAppTester(App);

// Synthetic values only
const KEY = `rf_live_${'ab12'.repeat(16)}`;
const API = 'https://roboflows.studio';
const V1 = '/api/engine/v1';
const CHAT = '00000000-0000-4000-8000-000000000002';
const EVENT = '00000000-0000-4000-8000-0000000000e1';
const authData = { apiKey: KEY };
// RoboFlow's rule for Idempotency-Key (server/src/routes/v1ActionsRoutes.ts)
const SERVER_KEY_RE = /^[A-Za-z0-9_.:-]{1,100}$/;

afterEach(() => {
  assert.ok(nock.isDone(), `unused mocks: ${nock.pendingMocks().join(', ')}`);
  nock.cleanAll();
});

describe('repeat protection: Run Once Per', () => {
  it('is an optional field on the three actions that create something, and only there', () => {
    const withField = Object.values(App.creates)
      .filter((c) => c.operation.inputFields.some((f) => f === RUN_ONCE_FIELD))
      .map((c) => c.key)
      .sort();
    assert.deepEqual(withField, ['create_order', 'create_ticket', 'send_message']);
    assert.equal(RUN_ONCE_FIELD.required, false);
  });

  it('makes a key RoboFlow accepts, the same for a replay and different for another step', () => {
    const bundle = (value) => ({ inputData: { run_once_per: value } });
    const a = onceHeaders(bundle(EVENT), 'send_message', { text: 'Thanks' })['Idempotency-Key'];
    assert.match(a, SERVER_KEY_RE);
    assert.equal(onceHeaders(bundle(` ${EVENT} `), 'send_message', { text: 'Thanks' })['Idempotency-Key'], a);
    assert.notEqual(onceHeaders(bundle(EVENT), 'send_message', { text: 'Shipped' })['Idempotency-Key'], a);
    assert.notEqual(onceHeaders(bundle(EVENT), 'create_order', { text: 'Thanks' })['Idempotency-Key'], a);
    assert.match(onceHeaders(bundle('any value: with spaces / and ü'), 'create_ticket', {})['Idempotency-Key'], SERVER_KEY_RE);
    assert.deepEqual(onceHeaders(bundle(''), 'send_message', {}), {});
    assert.deepEqual(onceHeaders({ inputData: {} }, 'send_message', {}), {});
  });

  it('Send Message sends the key only when Run Once Per is filled', async () => {
    let seen;
    nock(API).post(`${V1}/conversations/${CHAT}/messages`).reply(function reply() {
      seen = this.req.headers['idempotency-key'];
      return [202, { status: 'queued' }];
    });
    await appTester(App.creates.send_message.operation.perform, { authData, inputData: { conversation_id: CHAT, text: 'Hi', run_once_per: EVENT } });
    assert.match(seen, /^zapier:send_message:[0-9a-f]{40}$/);

    nock(API).post(`${V1}/conversations/${CHAT}/messages`).reply(function reply() {
      seen = this.req.headers['idempotency-key'];
      return [202, { status: 'queued' }];
    });
    await appTester(App.creates.send_message.operation.perform, { authData, inputData: { conversation_id: CHAT, text: 'Hi' } });
    assert.equal(seen, undefined);
  });

  it('Create Order sends the key, and a replay gets RoboFlow’s first answer back', async () => {
    const keys = [];
    const first = { id: 'r1', number: 'O1', status: 'PENDING', data: {} };
    nock(API).get(`${V1}/sheets`).times(2).reply(200, { sheets: [{ slug: 'orders', columns: [{ key: 'phone', type: 'phone' }] }] });
    nock(API).post(`${V1}/orders`).times(2).reply(function reply() {
      keys.push(this.req.headers['idempotency-key']);
      return [201, first]; // RoboFlow returns the stored answer for a repeated key
    });
    const inputData = { field__phone: '15550000000', run_once_per: EVENT };
    const a = await appTester(App.creates.create_order.operation.perform, { authData, inputData });
    const b = await appTester(App.creates.create_order.operation.perform, { authData, inputData });
    assert.deepEqual(a, b);
    assert.equal(keys.length, 2);
    assert.equal(keys[0], keys[1]);
    assert.match(keys[0], /^zapier:create_order:[0-9a-f]{40}$/);
  });

  it('shows RoboFlow’s message while the first run is still going', async () => {
    nock(API).post(`${V1}/conversations/${CHAT}/messages`)
      .reply(409, { error: 'REQUEST_IN_PROGRESS', message: 'A request with this Idempotency-Key is still running.' });
    await assert.rejects(
      appTester(App.creates.send_message.operation.perform, { authData, inputData: { conversation_id: CHAT, text: 'Hi', run_once_per: EVENT } }),
      (e) => JSON.parse(e.message).code === 'REQUEST_IN_PROGRESS',
    );
  });
});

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
const V1 = '/api/engine/v1';
const CHAT = '00000000-0000-4000-8000-000000000002';
const authData = { apiKey: KEY };
const op = (key) => App.searches[key].operation;
const ORDER = {
  id: '00000000-0000-4000-8000-000000000001',
  number: 'O20260115001',
  status: 'PENDING',
  conversation_id: CHAT,
  data: { order_number: 'O20260115001', status: 'PENDING', phone: '15550000000' },
  created_at: '2026-01-15T10:30:00.000Z',
  updated_at: '2026-01-15T10:30:00.000Z',
};

afterEach(() => {
  assert.ok(nock.isDone(), `unused mocks: ${nock.pendingMocks().join(', ')}`);
  nock.cleanAll();
});

describe('searches (plan 2.6)', () => {
  it('has Find Order, Find Ticket and Find Chat, and find-or-create for orders and tickets', () => {
    assert.deepEqual(Object.keys(App.searches).sort(), ['find_conversation', 'find_order', 'find_ticket']);
    assert.deepEqual(
      Object.values(App.searchOrCreates).map((s) => [s.search, s.create]),
      [['find_order', 'create_order'], ['find_ticket', 'create_ticket']],
    );
    for (const s of Object.values(App.searches)) assert.ok(s.operation.sample && s.display.description.length > 20);
  });

  it('Find Order returns the order by number', async () => {
    nock(API).get(`${V1}/orders/O20260115001`).matchHeader('authorization', `Bearer ${KEY}`).reply(200, ORDER);
    assert.deepEqual(await appTester(op('find_order').perform, { authData, inputData: { number: ' O20260115001 ' } }), [ORDER]);
  });

  it('finds nothing, without failing the Zap, when the order, ticket or chat is not there', async () => {
    nock(API).get(`${V1}/orders/O404`).reply(404, { error: 'NOT_FOUND', message: 'No such order.' });
    assert.deepEqual(await appTester(op('find_order').perform, { authData, inputData: { number: 'O404' } }), []);
    nock(API).get(`${V1}/tickets/T404`).reply(404, { error: 'NOT_FOUND', message: 'No such ticket.' });
    assert.deepEqual(await appTester(op('find_ticket').perform, { authData, inputData: { number: 'T404' } }), []);
    nock(API).get(`${V1}/conversations/${CHAT}`).reply(404, { error: 'CONVERSATION_NOT_FOUND', message: 'No such conversation in this project.' });
    assert.deepEqual(await appTester(op('find_conversation').perform, { authData, inputData: { conversation_id: CHAT } }), []);
    assert.deepEqual(await appTester(op('find_order').perform, { authData, inputData: { number: '  ' } }), []);
  });

  it('still fails with RoboFlow’s message for other problems', async () => {
    nock(API).get(`${V1}/tickets/T1`).reply(404, { error: 'SHEET_NOT_FOUND', message: 'This project has no tickets sheet.' });
    await assert.rejects(appTester(op('find_ticket').perform, { authData, inputData: { number: 'T1' } }), (e) => {
      const d = JSON.parse(e.message);
      return d.code === 'SHEET_NOT_FOUND' && d.message === 'This project has no tickets sheet.';
    });
    nock(API).get(`${V1}/orders/O1`).reply(503, { error: 'UNAVAILABLE', message: 'Please try again in a moment.' });
    await assert.rejects(appTester(op('find_order').perform, { authData, inputData: { number: 'O1' } }), (e) => JSON.parse(e.message).status === 503);
    nock(API).get(`${V1}/orders/O1`).reply(401, { error: 'INVALID_API_KEY', message: 'The API key is not valid or was revoked.' });
    await assert.rejects(appTester(op('find_order').perform, { authData, inputData: { number: 'O1' } }), (e) => e.name === 'ExpiredAuthError');
  });

  it('Find Chat returns the chat with its customer and mode', async () => {
    const chat = { id: CHAT, channel: 'whatsapp', type: 'chat', contact: { id: '15550000000', name: 'Sample' }, mode: 'human_takeover' };
    nock(API).get(`${V1}/conversations/${CHAT}`).reply(200, chat);
    assert.deepEqual(await appTester(op('find_conversation').perform, { authData, inputData: { conversation_id: CHAT } }), [chat]);
  });

  it('labels the found order’s columns with the project’s own names', async () => {
    nock(API).get(`${V1}/sheets`).reply(200, {
      sheets: [{ slug: 'orders', columns: [{ key: 'order_number', name: 'Order number' }, { key: 'phone', name: 'Phone' }] }],
    });
    const labels = op('find_order').outputFields.find((f) => typeof f === 'function');
    assert.deepEqual(await appTester(labels, { authData }), [
      { key: 'data__order_number', label: 'Order number' },
      { key: 'data__phone', label: 'Phone' },
    ]);
  });
});

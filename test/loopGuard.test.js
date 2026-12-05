'use strict';

const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const nock = require('nock');
const zapier = require('zapier-platform-core');

const App = require('../index');
const { madeByConnection } = require('../lib/loopGuard');
const { sampleEvent } = require('../lib/samples');
const appTester = zapier.createAppTester(App);

// Synthetic values only
const KEY = `rf_live_${'ab12'.repeat(16)}`;
const API = 'https://roboflows.studio';
const SECRET = `whsec_${'cd34'.repeat(16)}`;
const authData = { apiKey: KEY };

const order = (type, fields, changed) => {
  const e = sampleEvent(type);
  const kind = type.split('.')[0];
  return { ...e, data: { ...e.data, [kind]: { ...e.data[kind], fields }, ...(changed ? { changed } : {}) } };
};
const message = (sender, staffName) => {
  const e = sampleEvent('message.sent');
  return { ...e, data: { ...e.data, message: { ...e.data.message, sender, staff_name: staffName } } };
};
const deliver = (key, envelope, subscribeData = {}) => {
  const body = JSON.stringify(envelope);
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac('sha256', SECRET).update(`${t}.${body}`).digest('hex');
  return appTester(App.triggers[key].operation.perform, {
    authData,
    subscribeData: { id: 'w1', signing_secret: SECRET, ...subscribeData },
    rawRequest: { content: body, headers: { 'X-RoboFlow-Signature': `t=${t},v1=${v1}` } },
  });
};

afterEach(() => {
  assert.ok(nock.isDone(), `unused mocks: ${nock.pendingMocks().join(', ')}`);
  nock.cleanAll();
});

describe('loop guard: a Zap never starts from what its own connection made', () => {
  it('knows which orders and tickets this connection made', () => {
    const mine = { platform: 'API', handled_by: 'Zapier' };
    assert.equal(madeByConnection(order('order.created', mine), 'Zapier'), true);
    assert.equal(madeByConnection(order('ticket.created', { platform: 'api', handled_by: ' Zapier ' }), 'Zapier'), true);
    // another key, the dashboard, the AI
    assert.equal(madeByConnection(order('order.created', { platform: 'API', handled_by: 'Shopify sync' }), 'Zapier'), false);
    assert.equal(madeByConnection(order('order.created', { platform: 'DIRECT', handled_by: 'Zapier' }), 'Zapier'), false);
    assert.equal(madeByConnection(order('order.created', { platform: 'WHATSAPP', handled_by: 'AI' }), 'Zapier'), false);
    // no key name known: never skip
    assert.equal(madeByConnection(order('order.created', mine), ''), false);
  });

  it('skips a status change this connection made, but not your team’s edits', () => {
    const mine = { platform: 'API', handled_by: 'Zapier' };
    assert.equal(madeByConnection(order('order.updated', mine, ['handled_by', 'status']), 'Zapier'), true);
    assert.equal(madeByConnection(order('ticket.updated', mine, ['status']), 'Zapier'), true);
    // your team edits the address of an order a Zap made: the Zap still runs
    assert.equal(madeByConnection(order('order.updated', mine, ['address']), 'Zapier'), false);
    // your team changes the status: Handled By becomes their name
    assert.equal(madeByConnection(order('order.updated', { platform: 'API', handled_by: 'Sara' }, ['handled_by', 'status']), 'Zapier'), false);
  });

  it('knows which replies this connection sent', () => {
    assert.equal(madeByConnection(message('api', 'Zapier'), 'Zapier'), true);
    assert.equal(madeByConnection(message('api', 'Other key'), 'Zapier'), false);
    assert.equal(madeByConnection(message('staff', 'Zapier'), 'Zapier'), false);
    assert.equal(madeByConnection(message('ai', undefined), 'Zapier'), false);
    assert.equal(madeByConnection(sampleEvent('credits.low'), 'Zapier'), false);
    assert.equal(madeByConnection(null, 'Zapier'), false);
  });

  it('New Order drops an order its own connection made, and passes others on', async () => {
    const mine = order('order.created', { platform: 'API', handled_by: 'Zapier' });
    assert.deepEqual(await deliver('new_order', mine, { key_name: 'Zapier' }), []);
    const team = order('order.created', { platform: 'DIRECT', handled_by: 'Sara' });
    assert.deepEqual(await deliver('new_order', team, { key_name: 'Zapier' }), [team]);
  });

  it('a Zap turned on before the guard looks its key name up', async () => {
    nock(API).get('/api/engine/v1/me').reply(200, { key: { name: 'Zapier' } });
    const reply = message('api', 'Zapier');
    assert.deepEqual(await deliver('new_reply_sent', reply), []);
  });

  it('other triggers never look anything up', async () => {
    const e = sampleEvent('credits.low');
    assert.deepEqual(await deliver('credits_low', e), [e]);
  });
});

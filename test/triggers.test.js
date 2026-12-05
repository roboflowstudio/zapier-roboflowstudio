'use strict';

const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const nock = require('nock');
const zapier = require('zapier-platform-core');

const App = require('../index');
const { sampleEvent } = require('../lib/samples');
const { verifySignature, readHeader } = require('../lib/signature');
const appTester = zapier.createAppTester(App);

// Synthetic values only
const KEY = `rf_live_${'ab12'.repeat(16)}`;
const API = 'https://roboflows.studio';
const SECRET = `whsec_${'cd34'.repeat(16)}`;
const HOOK_ID = '00000000-0000-4000-8000-0000000000c1';
const TARGET = 'https://hooks.zapier.com/hooks/standard/000000/sample/';
const EVENTS = {
  new_order: 'order.created',
  updated_order: 'order.updated',
  new_ticket: 'ticket.created',
  updated_ticket: 'ticket.updated',
  new_customer_message: 'message.received',
  new_reply_sent: 'message.sent',
  customer_reply_needed: 'message.reply_needed',
  chat_taken_over: 'conversation.taken_over',
  chat_handed_back: 'conversation.handed_back',
  bot_flagged: 'conversation.bot_flagged',
  new_comment: 'comment.received',
  credits_low: 'credits.low',
};

const authData = { apiKey: KEY };
const op = (key) => App.triggers[key].operation;
const sign = (body, secret = SECRET, t = Math.floor(Date.now() / 1000)) =>
  `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
const delivery = (body, headers) => ({
  authData,
  subscribeData: { id: HOOK_ID, signing_secret: SECRET, key_name: 'Zapier' },
  rawRequest: { content: body, headers },
});

afterEach(() => {
  assert.ok(nock.isDone(), `unused mocks: ${nock.pendingMocks().join(', ')}`);
  nock.cleanAll();
});

describe('instant triggers (plan 2.4)', () => {
  it('has one instant trigger for each RoboFlow event', () => {
    const instant = Object.entries(App.triggers).filter(([, t]) => !t.display.hidden);
    assert.deepEqual(instant.map(([key]) => key).sort(), Object.keys(EVENTS).sort());
    for (const [key, trigger] of instant) {
      assert.equal(trigger.key, key);
      assert.equal(trigger.operation.type, 'hook');
      assert.match(trigger.display.description, /^Triggers when /, key);
      const sample = trigger.operation.sample;
      assert.equal(sample.type, EVENTS[key], key);
      assert.equal(sample.version, 1);
      assert.ok(sample.id && sample.created_at && sample.project_id && sample.data, key);
    }
  });

  it('samples carry the same data keys as RoboFlow deliveries', () => {
    assert.deepEqual(Object.keys(sampleEvent('order.created').data.order).sort(),
      ['archived', 'conversation_id', 'created_at', 'fields', 'id', 'labels', 'number', 'status', 'updated_at']);
    assert.ok(Array.isArray(sampleEvent('ticket.updated').data.changed));
    assert.deepEqual(Object.keys(sampleEvent('message.received').data).sort(), ['contact', 'message']);
    assert.deepEqual(Object.keys(sampleEvent('message.reply_needed').data).sort(), ['contact', 'conversation', 'message']);
    assert.equal(sampleEvent('conversation.bot_flagged').data.conversation.mode, 'blocked_bot');
    assert.deepEqual(Object.keys(sampleEvent('credits.low').data).sort(), ['available', 'kind', 'monthly', 'project_can_reply']);
  });

  it('turning a Zap on adds a RoboFlow webhook marked as made by Zapier', async () => {
    let sent;
    nock(API)
      .post('/api/engine/v1/webhooks', (body) => {
        sent = body;
        return true;
      })
      .matchHeader('authorization', `Bearer ${KEY}`)
      .reply(201, { id: HOOK_ID, signing_secret: SECRET, source: 'zapier', status: 'active' });
    nock(API).get('/api/engine/v1/me').reply(200, { key: { name: ' Zapier ' } });
    const result = await appTester(op('new_order').performSubscribe, { authData, targetUrl: TARGET });
    assert.deepEqual(sent, { url: TARGET, events: ['order.created'], name: 'Zapier: New Order', source: 'zapier' });
    assert.deepEqual(result, { id: HOOK_ID, signing_secret: SECRET, key_name: 'Zapier' });
    // events the loop guard does not look at need no key name
    nock(API).post('/api/engine/v1/webhooks').reply(201, { id: HOOK_ID, signing_secret: SECRET });
    assert.deepEqual(await appTester(op('credits_low').performSubscribe, { authData, targetUrl: TARGET }), { id: HOOK_ID, signing_secret: SECRET });
  });

  it('shows RoboFlow’s own message when the plan has no room for another connection', async () => {
    nock(API).post('/api/engine/v1/webhooks').reply(409, { error: 'INTEGRATION_LIMIT', message: 'Your plan allows 1 connection.' });
    await assert.rejects(appTester(op('new_order').performSubscribe, { authData, targetUrl: TARGET }), (e) => {
      const d = JSON.parse(e.message);
      return d.message === 'Your plan allows 1 connection.' && d.code === 'INTEGRATION_LIMIT' && d.status === 409;
    });
  });

  it('turning a Zap off removes its webhook, and an already removed one is fine', async () => {
    nock(API).delete(`/api/engine/v1/webhooks/${HOOK_ID}`).reply(204);
    assert.deepEqual(await appTester(op('new_order').performUnsubscribe, { authData, subscribeData: { id: HOOK_ID } }), {});
    nock(API).delete(`/api/engine/v1/webhooks/${HOOK_ID}`).reply(404, { error: 'NOT_FOUND', message: 'No such webhook.' });
    assert.deepEqual(await appTester(op('new_order').performUnsubscribe, { authData, subscribeData: { id: HOOK_ID } }), {});
  });

  it('turning a Zap off still reports a RoboFlow outage', async () => {
    nock(API).delete(`/api/engine/v1/webhooks/${HOOK_ID}`).reply(503, { error: 'UNAVAILABLE', message: 'Please try again in a moment.' });
    await assert.rejects(appTester(op('new_order').performUnsubscribe, { authData, subscribeData: { id: HOOK_ID } }));
  });

  it('passes on a delivery signed by RoboFlow', async () => {
    const body = JSON.stringify(sampleEvent('order.created'));
    const out = await appTester(op('new_order').perform, delivery(body, { 'Http-X-Roboflow-Signature': sign(body) }));
    assert.deepEqual(out, [JSON.parse(body)]);
  });

  it('drops calls that RoboFlow did not sign, or that are old or tampered with', async () => {
    const body = JSON.stringify(sampleEvent('order.created'));
    const cases = [
      {},
      { 'x-roboflow-signature': sign(body, `whsec_${'ef56'.repeat(16)}`) },
      { 'x-roboflow-signature': sign(body, SECRET, Math.floor(Date.now() / 1000) - 301) },
      { 'x-roboflow-signature': 't=1,v1=zz' },
    ];
    for (const headers of cases) assert.deepEqual(await appTester(op('new_order').perform, delivery(body, headers)), []);
    const tampered = body.replace('order.created', 'order.created ');
    assert.deepEqual(await appTester(op('new_order').perform, delivery(tampered, { 'x-roboflow-signature': sign(body) })), []);
  });

  it('drops other event types, such as Send test event', async () => {
    const ping = JSON.stringify({ ...sampleEvent('order.created'), type: 'test.ping' });
    assert.deepEqual(await appTester(op('new_order').perform, delivery(ping, { 'x-roboflow-signature': sign(ping) })), []);
    const notJson = 'hello';
    assert.deepEqual(await appTester(op('new_order').perform, delivery(notJson, { 'x-roboflow-signature': sign(notJson) })), []);
  });

  it('reads headers in any case and with Zapier’s Http- prefix', () => {
    assert.equal(readHeader({ 'Http-X-Roboflow-Signature': 'a' }, 'x-roboflow-signature'), 'a');
    assert.equal(readHeader({ HTTP_X_ROBOFLOW_SIGNATURE: 'b' }, 'x-roboflow-signature'), 'b');
    assert.equal(readHeader({ 'X-RoboFlow-Signature': ['c'] }, 'x-roboflow-signature'), 'c');
    assert.equal(readHeader(undefined, 'x-roboflow-signature'), undefined);
    assert.equal(verifySignature(SECRET, sign('x'), ''), false);
  });

  it('loads a sample from RoboFlow when the user tests the trigger', async () => {
    const event = { ...sampleEvent('ticket.created'), id: '00000000-0000-4000-8000-0000000000d1' };
    nock(API).get('/api/engine/v1/webhooks/sample').query({ event: 'ticket.created' }).reply(200, event);
    assert.deepEqual(await appTester(op('new_ticket').performList, { authData }), [event]);
  });

  it('labels order fields with the project’s own column names', async () => {
    nock(API).get('/api/engine/v1/sheets').reply(200, {
      sheets: [
        { slug: 'orders', columns: [{ key: 'order_number', name: 'Order number' }, { key: 'city', name: 'City' }] },
        { slug: 'tickets', columns: [{ key: 'subject', name: 'Subject' }] },
      ],
    });
    const dynamic = op('updated_order').outputFields.find((f) => typeof f === 'function');
    assert.deepEqual(await appTester(dynamic, { authData }), [
      { key: 'data__order__fields__order_number', label: 'Order number' },
      { key: 'data__order__fields__city', label: 'City' },
    ]);
    assert.ok(op('updated_order').outputFields.some((f) => f.key === 'data__changed'));
    assert.ok(!op('new_order').outputFields.some((f) => f.key === 'data__changed'));
  });

  it('still opens the Zap editor when the column names cannot be loaded', async () => {
    nock(API).get('/api/engine/v1/sheets').reply(503, { error: 'UNAVAILABLE', message: 'Please try again in a moment.' });
    const dynamic = op('new_ticket').outputFields.find((f) => typeof f === 'function');
    assert.deepEqual(await appTester(dynamic, { authData }), []);
  });
});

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
const op = (key) => App.creates[key].operation;
const dynamic = (key, i = 0) => op(key).inputFields.filter((f) => typeof f === 'function')[i];
const fail = (code, status) => (e) => {
  const d = JSON.parse(e.message);
  return d.code === code && d.status === status;
};

const SHEETS = {
  sheets: [
    {
      slug: 'orders', name: 'Orders', bulk_writable: false,
      columns: [
        { key: 'order_number', name: 'Order number', type: 'text', required: false, read_only: true },
        { key: 'customer_name', name: 'Customer name', type: 'text', required: false, read_only: false },
        { key: 'phone', name: 'Phone', type: 'phone', required: true, read_only: false },
        { key: 'platform', name: 'Platform', type: 'select', required: false, read_only: false, options: ['DIRECT', 'API'] },
        { key: 'total_amount', name: 'Total', type: 'currency', required: true, read_only: false },
        { key: 'status', name: 'Status', type: 'select', required: false, read_only: false, options: ['PENDING', 'SHIPPED'] },
        { key: 'gift', name: 'Gift', type: 'checkbox', required: false, read_only: false },
        { key: 'handled_by', name: 'Handled by', type: 'text', required: false, read_only: false },
        { key: 'created_at', name: 'Created', type: 'date', required: false, read_only: true },
      ],
    },
    {
      slug: 'tickets', name: 'Tickets', bulk_writable: false,
      columns: [
        { key: 'ticket_number', name: 'Ticket number', type: 'text', required: false, read_only: true },
        { key: 'subject', name: 'Subject', type: 'text', required: true, read_only: false },
        { key: 'priority', name: 'Priority', type: 'select', required: false, read_only: false, options: ['LOW', 'HIGH'] },
        { key: 'status', name: 'Status', type: 'select', required: false, read_only: false, options: ['OPEN', 'CLOSED'] },
      ],
    },
    {
      slug: 'catalog', name: 'Catalog', bulk_writable: true,
      columns: [
        { key: 'name', name: 'Name', type: 'text', required: true, read_only: false },
        { key: 'price', name: 'Price', type: 'currency', required: false, read_only: false },
        { key: 'is_available', name: 'Available', type: 'checkbox', required: false, read_only: false },
        { key: 'created_at', name: 'Created', type: 'date', required: false, read_only: true },
      ],
    },
    { slug: 'who_we_are', name: 'Who We Are', bulk_writable: false, columns: [] },
  ],
};
const sheets = () => nock(API).get(`${V1}/sheets`).reply(200, SHEETS);
const capture = () => {
  const box = {};
  box.match = (body) => {
    box.body = body;
    return true;
  };
  return box;
};

afterEach(() => {
  assert.ok(nock.isDone(), `unused mocks: ${nock.pendingMocks().join(', ')}`);
  nock.cleanAll();
});

describe('actions (plan 2.5)', () => {
  it('has the eight actions with a label, description and sample', () => {
    assert.deepEqual(Object.keys(App.creates).sort(), [
      'create_order', 'create_ticket', 'hand_back_chat', 'send_message', 'take_over_chat', 'update_order', 'update_ticket', 'upsert_sheet_rows',
    ]);
    for (const [key, c] of Object.entries(App.creates)) {
      assert.equal(c.key, key);
      assert.ok(c.display.label && c.display.description.length > 20, key);
      assert.ok(c.operation.sample && Array.isArray(c.operation.outputFields), key);
    }
  });

  it('Send Message posts the text to the chat', async () => {
    const box = capture();
    nock(API).post(`${V1}/conversations/${CHAT}/messages`, box.match).matchHeader('authorization', `Bearer ${KEY}`)
      .reply(202, { status: 'queued', message_id: 'm1', created_at: '2026-01-15T10:30:00.000Z', conversation_id: CHAT });
    const out = await appTester(op('send_message').perform, { authData, inputData: { conversation_id: ` ${CHAT} `, text: 'Hello' } });
    assert.deepEqual(box.body, { text: 'Hello' });
    assert.equal(out.status, 'queued');
  });

  it('Send Message refuses a too-long text before calling RoboFlow, and shows RoboFlow’s reasons', async () => {
    await assert.rejects(
      appTester(op('send_message').perform, { authData, inputData: { conversation_id: CHAT, text: 'x'.repeat(4097) } }),
      fail('INVALID_MESSAGE', 400),
    );
    nock(API).post(`${V1}/conversations/${CHAT}/messages`).reply(404, { error: 'CONVERSATION_NOT_FOUND', message: 'No such conversation in this project.' });
    await assert.rejects(appTester(op('send_message').perform, { authData, inputData: { conversation_id: CHAT, text: 'Hi' } }), (e) =>
      JSON.parse(e.message).message === 'No such conversation in this project.');
    nock(API).post(`${V1}/conversations/${CHAT}/messages`).reply(403, { error: 'INSUFFICIENT_SCOPE', message: 'This key cannot send messages.' });
    await assert.rejects(appTester(op('send_message').perform, { authData, inputData: { conversation_id: CHAT, text: 'Hi' } }), fail('INSUFFICIENT_SCOPE', 403));
  });

  it('Take Over Chat sends minutes only when set, and checks them first', async () => {
    const box = capture();
    nock(API).post(`${V1}/conversations/${CHAT}/takeover`, box.match).reply(200, { conversation_id: CHAT, mode: 'human_takeover' });
    await appTester(op('take_over_chat').perform, { authData, inputData: { conversation_id: CHAT, minutes: '30' } });
    assert.deepEqual(box.body, { minutes: 30 });
    const empty = capture();
    nock(API).post(`${V1}/conversations/${CHAT}/takeover`, empty.match).reply(200, { conversation_id: CHAT, mode: 'human_takeover' });
    await appTester(op('take_over_chat').perform, { authData, inputData: { conversation_id: CHAT, minutes: '' } });
    assert.deepEqual(empty.body, {});
    for (const minutes of ['4', '1441', '7.5', 'soon']) {
      await assert.rejects(appTester(op('take_over_chat').perform, { authData, inputData: { conversation_id: CHAT, minutes } }), fail('INVALID_MINUTES', 400));
    }
  });

  it('Hand Back Chat gives the chat back to the AI', async () => {
    nock(API).post(`${V1}/conversations/${CHAT}/handback`).reply(200, { conversation_id: CHAT, mode: 'ai_active', unchanged: false });
    const out = await appTester(op('hand_back_chat').perform, { authData, inputData: { conversation_id: CHAT } });
    assert.equal(out.mode, 'ai_active');
  });

  it('order fields come from the project’s columns, without the ones RoboFlow fills', async () => {
    sheets();
    const fields = await appTester(dynamic('create_order'), { authData, inputData: {} });
    assert.deepEqual(fields.map((f) => [f.key, f.required]), [
      ['status', false],
      ['field__customer_name', false],
      ['field__phone', true],
      ['field__total_amount', true],
      ['field__gift', false],
    ]);
    assert.deepEqual(fields[0].choices, ['PENDING', 'SHIPPED']);
    assert.equal(fields.find((f) => f.key === 'field__total_amount').type, 'number');
    assert.equal(fields.find((f) => f.key === 'field__gift').type, 'boolean');
    sheets();
    const update = await appTester(dynamic('update_order'), { authData, inputData: {} });
    assert.ok(update.every((f) => f.required === false));
  });

  it('ticket fields offer the priority options', async () => {
    sheets();
    const fields = await appTester(dynamic('create_ticket'), { authData, inputData: {} });
    assert.deepEqual(fields.find((f) => f.key === 'field__priority').choices, ['LOW', 'HIGH']);
    assert.equal(fields.find((f) => f.key === 'field__subject').required, true);
  });

  it('Create Order sends the filled columns, status and chat, and leaves empty ones out', async () => {
    sheets();
    const box = capture();
    nock(API).post(`${V1}/orders`, box.match).reply(201, { id: 'r1', number: 'O1', status: 'PENDING', data: {} });
    await appTester(op('create_order').perform, {
      authData,
      inputData: { conversation_id: CHAT, status: 'PENDING', field__phone: ' 15550000000 ', field__total_amount: '25', field__customer_name: '', field__gift: 'yes' },
    });
    assert.deepEqual(box.body, { data: { phone: '15550000000', total_amount: '25', gift: true }, status: 'PENDING', conversation_id: CHAT });
  });

  it('Create Ticket shows which required columns are missing', async () => {
    sheets();
    nock(API).post(`${V1}/tickets`).reply(400, { error: 'MISSING_REQUIRED_FIELDS', message: 'Fill in: Subject.', fields: ['subject'] });
    await assert.rejects(appTester(op('create_ticket').perform, { authData, inputData: {} }), fail('MISSING_REQUIRED_FIELDS', 400));
  });

  it('Update Order changes the order by number and needs something to change', async () => {
    sheets();
    const box = capture();
    nock(API).patch(`${V1}/orders/O%201`, box.match).reply(200, { id: 'r1', number: 'O 1', status: 'SHIPPED', data: {} });
    await appTester(op('update_order').perform, { authData, inputData: { number: ' O 1 ', status: 'SHIPPED', field__customer_name: '' } });
    assert.deepEqual(box.body, { status: 'SHIPPED' });
    sheets();
    await assert.rejects(appTester(op('update_order').perform, { authData, inputData: { number: 'O1' } }), fail('NOTHING_TO_UPDATE', 400));
    sheets();
    nock(API).patch(`${V1}/tickets/T9`).reply(404, { error: 'NOT_FOUND', message: 'No such ticket.' });
    await assert.rejects(appTester(op('update_ticket').perform, { authData, inputData: { number: 'T9', status: 'CLOSED' } }), fail('NOT_FOUND', 404));
  });

  it('the Sheet dropdown lists only sheets the action can write', async () => {
    sheets();
    const out = await appTester(App.triggers.sheet_list.operation.perform, { authData });
    assert.deepEqual(out, [{ id: 'catalog', name: 'Catalog' }]);
    assert.equal(App.triggers.sheet_list.display.hidden, true);
  });

  it('sheet row fields follow the chosen sheet', async () => {
    assert.deepEqual(await appTester(dynamic('upsert_sheet_rows'), { authData, inputData: {} }), []);
    sheets();
    const [key, rows] = await appTester(dynamic('upsert_sheet_rows'), { authData, inputData: { sheet: 'catalog' } });
    assert.deepEqual(key.choices, { name: 'Name', price: 'Price' });
    assert.deepEqual(rows.children.map((c) => [c.key, c.type]), [['name', 'string'], ['price', 'number'], ['is_available', 'boolean']]);
  });

  it('Create or Update Sheet Rows sends all line items in one call', async () => {
    sheets();
    const box = capture();
    nock(API).post(`${V1}/sheets/catalog/rows:upsert`, box.match).reply(200, { sheet: 'catalog', key: 'name', created: 1, updated: 1, unchanged: 0, missing_count: 0, missing: [] });
    const out = await appTester(op('upsert_sheet_rows').perform, {
      authData,
      inputData: {
        sheet: 'catalog', key: 'name', create_missing: 'no',
        rows: [{ name: 'Tea', price: '2', is_available: 'true' }, { name: 'Cake', price: '', is_available: 'false', unknown: 'x' }, { name: '' }],
      },
    });
    assert.deepEqual(box.body, {
      key: 'name',
      rows: [{ name: 'Tea', price: '2', is_available: true }, { name: 'Cake', is_available: false }],
      create_missing: false,
    });
    assert.equal(out.created, 1);
  });

  it('a single row of values works too, and adding rows is the default', async () => {
    sheets();
    const box = capture();
    nock(API).post(`${V1}/sheets/catalog/rows:upsert`, box.match).reply(200, { created: 1 });
    await appTester(op('upsert_sheet_rows').perform, { authData, inputData: { sheet: 'catalog', key: 'name', rows: { name: 'Tea' } } });
    assert.deepEqual(box.body, { key: 'name', rows: [{ name: 'Tea' }], create_missing: true });
  });

  it('refuses more than 500 rows before calling RoboFlow, and shows row problems', async () => {
    sheets();
    const many = Array.from({ length: 501 }, (_, i) => ({ name: `Item ${i}` }));
    await assert.rejects(appTester(op('upsert_sheet_rows').perform, { authData, inputData: { sheet: 'catalog', key: 'name', rows: many } }), fail('TOO_MANY_ROWS', 400));
    sheets();
    nock(API).post(`${V1}/sheets/catalog/rows:upsert`).reply(400, {
      error: 'INVALID_ROWS', message: 'Some rows do not fit the sheet; nothing was written.', errors: [{ row: 2, field: 'price', message: 'Price must be a number of 0 or more' }],
    });
    await assert.rejects(appTester(op('upsert_sheet_rows').perform, { authData, inputData: { sheet: 'catalog', key: 'name', rows: [{ name: 'A' }, { name: 'B', price: '-1' }] } }), (e) =>
      JSON.parse(e.message).message === 'Some rows do not fit the sheet; nothing was written. Row 2: Price must be a number of 0 or more');
  });
});
